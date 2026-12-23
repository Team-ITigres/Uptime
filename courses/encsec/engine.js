/* Uptime — cours ENCSEC : interpréteur IOS XE 17.12, postes Debian (curl, jq, base64, tcpdump…), serveurs d'API simulés
   (Catalyst Center, ISE, passerelle Kong, serveur OAuth 2.0), topologie SVG et window.ENGINE. Les commandes IOS sont décrites
   par des motifs : abréviations, ambiguïtés, position du marqueur « ^ », aide « ? » et complétion en découlent toutes. */
(function (G) {
'use strict';
const X = G.SCX;
if (!X) throw new Error('ENCSEC : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, isMask, normIf, longIf, show } = X;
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
const PM = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', ctsm: '(config-if-cts-manual)#', rb: '(config-rb-acl)#', kc: '(config-keychain-macsec)#', kck: '(config-keychain-macsec-key)#', mka: '(config-mka-policy)#', rad: '(config-radius-server)#', sgr: '(config-sg-radius)#' };
const isCfg = m => m !== 'exec' && m !== 'priv', PARENT = { ctsm: 'if', kck: 'kc' };
const DV = S => S.L.D[S.rn], IFC = S => DV(S).ifs[S.ifn];
const INC = '% Incomplete command.\n', INV = { inv: 1 }, at = k => ({ inv: 1, k });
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


// ================================================================ configuration : interfaces
function doInterface(S, a, neg) {
  const d = DV(S), n = a.i; if (neg) { if (/^(Vl|Lo)/.test(n)) { delete d.ifs[n]; return ''; } return INV; }
  if (!d.ifs[n]) { if (/^(Vl|Lo)/.test(n)) d.ifs[n] = X.mkIf(); else return at(1); } S.mode = 'if'; S.ifn = n; S.x = null; return '';
}
const I = f => (S, a, n) => f(IFC(S), a, n, S) || '';
const phys = S => /^(Gi|Te)/.test(S.ifn);
const ipAddress = I((i, a, n, S) => { if (phys(S)) return INV; if (n) { i.ip = i.mask = null; return; } if (!isMask(a.m)) return `Bad mask 0x${a.m.toString(16).toUpperCase()} for address ${n2ip(a.ip)}`; i.ip = a.ip; i.mask = a.m; });
const ctsManual = I((i, a, n, S) => { if (!phys(S)) return INV; if (n) { i.cts = null; return; } i.cts = i.cts || { prop: true, sgt: null, trust: false, sap: null }; S.mode = 'ctsm'; });
const CT = f => (S, a, n) => { const i = IFC(S); return f(i.cts, a, n, S) || ''; };
const MODES = ['gcm-encrypt', 'gmac', 'no-encap', 'null'];
const sap = CT((c, a, n) => { if (n) { c.sap = null; return; } if (!/^[0-9a-f]{1,64}$/i.test(a.k)) return '% Invalid PMK. It must be a hexadecimal string of at most 64 digits.'; const m = a.m ? a.m.trim().toLowerCase().split(/\s+/).map(x => MODES.find(y => y.startsWith(x))) : ['gcm-encrypt']; if (m.some(x => !x)) return at(4); c.sap = { pmk: a.k.toUpperCase().padStart(64, '0'), modes: m }; });

// ================================================================ configuration : TrustSec
const vlans = s => { if (/^all$/i.test(s)) return [1, 10, 20, 30, 40, 50, 60, 70, 99]; const o = []; for (const p of String(s).split(',')) { const m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m || +m[1] < 1 || +(m[2] || m[1]) > 4094) return null; for (let v = +m[1]; v <= +(m[2] || m[1]) && o.length < 200; v++) o.push(v); } return o; };
function enfVlan(S, a, n) { const v = vlans(a.v), d = DV(S); if (!v) return at(4); d.enfV = n ? d.enfV.filter(x => !v.includes(x)) : [...new Set(d.enfV.concat(v))].sort((p, q) => p - q); return ''; }
function sgtMap(S, a, n) {
  const d = DV(S); if (a.vl != null) { const v = vlans(a.vl); if (!v) return at(4); d.maps = d.maps.filter(m => m.k !== 'vlan' || !v.includes(m.vlan)); if (!n) v.forEach(x => d.maps.push({ k: 'vlan', vlan: x, sgt: a.g })); return ''; }
  const [ip, l] = String(a.p).split('/'), len = l == null ? 32 : +l, x = ip2n(ip); if (x == null || !(len >= 0 && len < 33)) return at(3); if (X.netOf(x, X.maskOf(len)) !== x) return '% Prefix is inconsistent with its length'; d.maps = d.maps.filter(m => !(m.k === 'ip' && m.ip === ip && m.len === len)); if (!n) d.maps.push({ k: 'ip', ip, len, sgt: a.g }); return '';
}
function perms(S, a, n) { const d = DV(S), k = a.s + '|' + a.d; if (n) { delete d.perms[k]; return ''; } d.perms[k] = String(a.l).trim().split(/\s+/); return ''; }
function rbAcl(S, a, n) { const d = DV(S); if (n) { delete d.racl[a.n]; return ''; } d.racl[a.n] ||= []; S.mode = 'rb'; S.x = a.n; S.ifn = null; return ''; }
function rbAce(S, a, n) { const l = DV(S).racl[S.x]; if (n && a.r == null) { if (l[a.q / 10 - 1]) l.splice(a.q / 10 - 1, 1); return ''; } const e = X.parseAce(a.act + ' ' + a.r); if (e.err) return at(e.at + (a.q ? 1 : 0)); const t = X.aceTxt(e), i = l.findIndex(x => X.aceTxt(x) === t); if (n) { if (i >= 0) l.splice(i, 1); return ''; } if (i >= 0) return ''; if (a.q) l.splice(Math.max(0, Math.ceil(a.q / 10) - 1), 0, e); else l.push(e); return ''; }
function sxpPeer(S, a, n) {
  const d = DV(S), ip = n2ip(a.ip); if (n) { d.sxp.peers = d.sxp.peers.filter(p => p.ip !== ip); return ''; } const lm = a.w === 'local' ? a.r : a.r === 'both' ? 'both' : a.r === 'speaker' ? 'listener' : 'speaker';
  d.sxp.peers = d.sxp.peers.filter(p => p.ip !== ip); d.sxp.peers.push({ ip, src: a.src != null ? n2ip(a.src) : null, pw: a.pw, lm }); return '';
}
const need = f => (S, a, n) => DV(S).nm ? f(S, a, n) || '' : INV;

// ================================================================ configuration : MKA
function keyChain(S, a, n) { const d = DV(S); if (n) { delete d.kc[a.n]; return ''; } d.kc[a.n] ||= {}; S.mode = 'kc'; S.x = [a.n]; S.ifn = null; return ''; }
function kcKey(S, a, n) { const k = DV(S).kc[S.x[0]]; if (!/^[0-9a-f]+$/i.test(a.k) || a.k.length % 2 || a.k.length > 64) return '% Invalid key identifier: an even number of hexadecimal digits is expected'; if (n) { delete k[a.k]; return ''; } k[a.k] ||= { alg: null, str: null }; S.mode = 'kck'; S.x = [S.x[0], a.k]; return ''; }
const KK = f => (S, a, n) => f(DV(S).kc[S.x[0]][S.x[1]], a, n) || '';
const keyStr = KK((k, a, n) => { if (n) { k.str = null; return; } const w = k.alg === 'aes-256-cmac' ? 64 : 32; if (!/^[0-9a-f]+$/i.test(a.s) || a.s.length !== w) return `% Key-string must be ${w} hexadecimal characters for ${k.alg || 'aes-128-cmac'}`; k.str = a.s; });
function mkaPolicy(S, a, n) { const d = DV(S); if (n) { delete d.mka[a.n]; return ''; } d.mka[a.n] ||= {}; S.mode = 'mka'; S.x = a.n; S.ifn = null; return ''; }
const MP = f => (S, a, n) => { f(DV(S).mka[S.x], a, n); return ''; };

// ================================================================ commandes d'exécution
const seen = (k, f) => (S, a) => { X.ev(S.L, 'show', { d: S.rn, w: k, i: a.i || null }); return f(S.L, DV(S), a, S) || ''; };
function doPing(S, a) {
  const L = S.L, ip = n2ip(a.ip), o = X.ownerOf(L, ip), ok = !!o && !!o.sw && X.path(L, S.rn, o.sw) != null && !(L.D[o.n] && L.D[o.n].off); X.ev(L, 'ping', { d: S.rn, dst: ip, ok }); const m = 1 + X.hash(ip) % 3;
  return ['Type escape sequence to abort.', `Sending 5, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:`, ok ? '!!!!!' : '.....', `Success rate is ${ok ? 100 : 0} percent (${ok ? 5 : 0}/5)${ok ? `, round-trip min/avg/max = ${m}/${m}/${m + 1} ms` : ''}`].join('\n');
}
const cfgMsg = S => { if (!S.L.boot) X.emit(S.L, S.rn, '%SYS-5-CONFIG_I: Configured from console by console'); };
const leave = S => { if (S.mode === 'exec' || S.mode === 'priv') { S.mode = 'exec'; return `\n${DV(S).host} con0 is now available\n\nPress RETURN to get started.`; } const m = S.mode; S.mode = PARENT[m] || (m === 'conf' ? 'priv' : 'conf'); if (S.mode === 'priv') cfgMsg(S); if (S.mode === 'conf') { S.ifn = null; S.x = null; } if (m === 'kck') S.x = [S.x[0]]; return ''; };
const save = (S, cp) => { const go = () => { DV(S).saved = true; return 'Building configuration...\n[OK]'; }; return cp ? { ask: 'Destination filename [startup-config]? ', then: go } : go(); };
const cfgOut = t => `Building configuration...\n\nCurrent configuration : ${t.length + 1180} bytes\n!\n${t}`;
const orInv = v => v == null ? INV : v;
function refresh(S, a) {
  const L = S.L, d = DV(S); if (a.w === 'environment-data') { const ok = X.pullEnv(L, d); if (ok) X.emit(L, S.rn, '%CTS-6-ENV_DATA_COMPLETED: Environment data download completed'); else X.emit(L, S.rn, '%CTS-3-AAA_NO_RADIUS_SERVER: No RADIUS servers available for CTS AAA request for CTS env-data SM'); X.ev(L, 'refresh', { d: S.rn, w: 'env', ok }); return 'Environment data download in progress'; }
  const ok = X.pullPol(L, d); X.ev(L, 'refresh', { d: S.rn, w: 'pol', ok }); return ok ? 'Policy refresh in progress' : '% Environment data is not available';
}

let CM = null;
function build() {
  const RB = 'show cts role-based', SHOW = [
    ...C('show running-config', seen('run', (L, d) => cfgOut(X.runCfg(L, d.name)))), ...C('show running-config interface IF:i', seen('run', (L, d, a) => d.ifs[a.i] ? cfgOut(X.runIf(L, d, a.i) + '\nend') : INV)), ...C('show version', seen('version', show.version)), ...C('show clock', seen('clock', L => { const t = new Date(X.nowMs(L)); return `${t.toISOString().slice(11, 23)} CET Mon Mar 8 2027`; })), ...C('show logging', seen('log', (L, d) => show.log(d))),
    ...C('show ip interface brief', seen('ipb', show.ipBrief)), ...C('show interfaces status', seen('ifst', show.ifStatus)), ...C('show cdp neighbors', seen('cdp', show.cdp)), ...C('show [ip] access-lists [WORD:n]', seen('racl', (L, d, a) => show.racl(d, a.n))),
    ...C('show cts', seen('cts', show.cts)), ...C('show cts credentials', seen('cred', show.cred)), ...C('show cts environment-data', seen('env', show.envData)), ...C('show cts pacs', seen('pacs', show.pacs)), ...C('show cts interface IF:i', seen('ctsif', (L, d, a) => orInv(show.ctsIf(L, d, a.i)))), ...C('show cts interface', seen('ctsif', (L, d) => { const l = Object.keys(d.ifs).filter(n => d.ifs[n].cts); return l.length ? l.map(n => show.ctsIf(L, d, n)).join('\n\n').replace(/\n\nGlobal Dot1x feature is Enabled/g, '\n') : 'Global Dot1x feature is Enabled'; })),
    ...C(RB + ' sgt-map all', seen('map', show.sgtMap)), ...C(RB + ' sgt-map IP:ip', seen('map', (L, d, a) => { const ip = n2ip(a.ip), g = L.c.bind[d.name].find(b => b.ip === ip && b.len === 32); return ['Active IPv4-SGT Bindings Information', '', 'IP Address              SGT     Source', '============================================', ...(g ? [X.pad(ip, 24) + X.pad(g.sgt, 8) + g.s] : [])].join('\n'); })),
    ...C(RB + ' permissions', seen('perm', show.perms)), ...C(RB + ' permissions default', seen('perm', (L, d) => show.perms(L, d, { from: -1, to: -1, def: 1 }))), ...C(RB + ' permissions from <0-65519:from> [to <0-65519:to>]', seen('perm', show.perms)), ...C(RB + ' permissions to <0-65519:to>', seen('perm', show.perms)), ...C(RB + ' counters', seen('cnt', show.counters)),
    ...C('show cts sxp connections', seen('sxp', (L, d) => show.sxp(L, d))), ...C('show cts sxp connections brief', seen('sxp', (L, d) => show.sxp(L, d, true))), ...C('show cts sxp sgt-map', seen('sxpmap', show.sxpMap)),
    ...C('show macsec summary', seen('mssum', show.msSum)), ...C('show macsec interface IF:i', seen('msif', (L, d, a) => orInv(show.msIf(L, d, a.i)))), ...C('show mka sessions', seen('mka', (L, d) => show.mkaSess(L, d))), ...C('show mka sessions interface IF:i', seen('mka', (L, d, a) => show.mkaSess(L, d, a.i))), ...C('show mka sessions interface IF:i detail', seen('mkadet', (L, d, a) => show.mkaDet(L, d, a.i))), ...C('show mka policy', seen('mkapol', show.mkaPol)), ...C('show mka keychains', seen('mkakc', show.mkaKc)), ...C('show mka summary', seen('mkast', show.mkaSum)), ...C('show mka statistics', seen('mkast', show.mkaGlob)), ...C('show mka statistics interface IF:i', seen('mkast', (L, d, a) => show.mkaStat(L, d, a.i))),
  ];
  const PING = C('ping [ip] IP:ip', doPing), TERM = C('terminal (length <0-512:n>|width <0-512:n>|monitor)', () => ''), EN = C('enable [<0-15:n>]', S => { S.mode = 'priv'; return ''; }), OUT = [...C('exit', leave), ...C('logout', leave)];
  const exec = [...SHOW.filter(c => !/^(running|logging)/.test(c.els[1].w)), ...PING, ...TERM, ...EN, ...OUT];
  const priv = [...SHOW, ...PING, ...TERM, ...EN, ...OUT, ...C('disable', S => { S.mode = 'exec'; return ''; }), ...C('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }), ...C('write [memory]', S => save(S)), ...C('copy running-config startup-config', S => save(S, true)),
    ...C('cts credentials id WORD:i password WORD:p', (S, a) => { const d = DV(S); d.cid = a.i; d.cpw = a.p; X.ev(S.L, 'cred', { d: S.rn }); if (!S.L.boot) { X.pullEnv(S.L, d); X.pullPol(S.L, d); } return 'CTS device ID and password have been inserted in the local keystore. Please make\nsure that the same ID and password are configured in the server database.'; }), ...C('cts refresh {environment-data|policy:w}', refresh),
    ...C('clear cts role-based counters', S => { DV(S).cnt = {}; X.ev(S.L, 'clrcnt', { d: S.rn }); return ''; }), ...C('clear mka sessions', S => ({ ask: '% Delete all MKA sessions? [confirm]', then: () => '' })), ...C('clear logging', S => ({ ask: 'Clear logging buffer [confirm]', then: () => { DV(S).log = []; return ''; } }))];
  const end = C('end', S => { S.mode = 'priv'; S.ifn = S.x = null; cfgMsg(S); return ''; }), EX = C('exit', leave), set = (k, v0, f) => (S, a, n) => { DV(S)[k] = n ? v0 : f(a); return ''; };
  const conf = [...end, ...EX, ...C('hostname WORD:n', set('host', 'Switch', a => a.n)), ...C('interface IF:i', doInterface), ...C('aaa new-model', set('nm', false, () => true)), ...C('aaa group server radius WORD:n', need((S, a, n) => { const d = DV(S); if (n) { delete d.grp[a.n]; return; } d.grp[a.n] ||= []; S.mode = 'sgr'; S.x = a.n; })), ...C('aaa authorization network WORD:n group WORD:g', need((S, a, n) => { if (n) delete DV(S).author[a.n]; else DV(S).author[a.n] = a.g; }), { no: 4 }),
    ...C('radius server WORD:n', (S, a, n) => { const d = DV(S); if (n) { delete d.rad[a.n]; return ''; } d.rad[a.n] ||= {}; S.mode = 'rad'; S.x = a.n; S.ifn = null; return ''; }), ...C('cts authorization list WORD:n', set('ctsList', null, a => a.n), { no: 3 }),
    ...C('cts role-based enforcement', set('enf', false, () => true)), ...C('cts role-based enforcement vlan-list WORD:v', enfVlan), ...C('cts role-based sgt-map vlan-list WORD:vl sgt <2-65519:g>', sgtMap, { no: 5 }), ...C('cts role-based sgt-map WORD:p sgt <2-65519:g>', sgtMap, { no: 4 }), ...C('cts role-based monitor all', set('mon', false, () => true)),
    ...C('cts role-based permissions default WORD:n', set('dperm', null, a => a.n), { no: 4 }), ...C('cts role-based permissions from <0-65519:s> to <0-65519:d> [ipv4] LINE:l', perms, { no: 7 }), ...C('ip access-list role-based WORD:n', rbAcl),
    ...C('cts sxp enable', (S, a, n) => { DV(S).sxp.en = !n; return ''; }), ...C('cts sxp default password WORD:p', (S, a, n) => { DV(S).sxp.pw = n ? null : a.p; return ''; }, { no: 4 }), ...C('cts sxp default source-ip IP:ip', (S, a, n) => { DV(S).sxp.src = n ? null : n2ip(a.ip); return ''; }, { no: 4 }), ...C('cts sxp connection peer IP:ip [source IP:src] password {default|none:pw} mode {local|peer:w} {speaker|listener|both:r} [hold-time <0-65535:h1> [<0-65535:h2>]]', sxpPeer, { no: 5 }),
    ...C('key chain WORD:n macsec', keyChain), ...C('mka policy WORD:n', mkaPolicy), ...C('ip http secure-server', () => ''), ...C('logging buffered <4096-2147483647:n>', () => ''), ...C('vlan <1-4094:n>', () => '')];
  const iff = [...EX, ...C('description LINE:l', I((i, a, n) => { i.desc = n ? '' : a.l; }), { no: 1 }), ...C('shutdown', I((i, a, n) => { i.shut = !n; })), ...C('ip address IP:ip IP:m', ipAddress, { no: 2 }), ...C('switchport mode {access|trunk:m}', I((i, a, n, S) => { if (!phys(S)) return INV; i.mode = n ? 'access' : a.m; }), { no: 2 }), ...C('switchport access vlan <1-4094:v>', I((i, a, n) => { i.vlan = n ? 1 : a.v; }), { no: 3 }),
    ...C('cts manual', ctsManual), ...C('macsec network-link', I((i, a, n, S) => { if (!phys(S)) return INV; i.mnl = !n; })), ...C('mka policy WORD:n', I((i, a, n, S) => { if (!n && !DV(S).mka[a.n]) return `% MKA policy "${a.n}" has not been configured`; i.mpol = n ? null : a.n; }), { no: 2 }), ...C('mka pre-shared-key key-chain WORD:n', I((i, a, n) => { i.mkc = n ? null : a.n; }), { no: 3 })];
  const ctsm = [...EX, ...C('policy static sgt <2-65519:g>', CT((c, a, n) => { c.sgt = n ? null : a.g; c.trust = false; }), { no: 2 }), ...C('policy static sgt <2-65519:g> trusted', CT((c, a, n) => { c.sgt = n ? null : a.g; c.trust = !n; }), { no: 2 }), ...C('propagate sgt', CT((c, a, n) => { c.prop = !n; })), ...C('sap pmk WORD:k', sap, { no: 1 }), ...C('sap pmk WORD:k mode-list LINE:m', sap, { no: 1 })];
  const rb = [...EX, ...C('[<1-2147483647:q>] {permit|deny:act} LINE:r', rbAce), ...C('<1-2147483647:q>', rbAce, { noOnly: true })], kc = [...EX, ...C('key WORD:k', kcKey)];
  const kck = [...EX, ...C('cryptographic-algorithm {aes-128-cmac|aes-256-cmac:a}', KK((k, a, n) => { k.alg = n ? null : a.a; }), { no: 1 }), ...C('key-string [{0|7:t}] WORD:s', keyStr, { no: 1 }), ...C('lifetime local LINE:l', () => '')];
  const mka = [...EX, ...C('key-server priority <0-255:p>', MP((m, a, n) => { m.prio = n ? 0 : a.p; }), { no: 2 }), ...C('macsec-cipher-suite {gcm-aes-128|gcm-aes-256:c} [{gcm-aes-128|gcm-aes-256:c2}]', MP((m, a, n) => { m.ciph = n ? ['gcm-aes-128'] : [...new Set([a.c, a.c2].filter(Boolean))]; }), { no: 1 }), ...C('confidentiality-offset <0-50:o>', MP((m, a, n) => { m.co = n ? 0 : a.o; }), { no: 1 })];
  const R = f => (S, a, n) => { f(DV(S).rad[S.x], a, n); return ''; };
  const rad = [...EX, ...C('address ipv4 IP:ip [auth-port <0-65535:au>] [acct-port <0-65535:ac>]', R((r, a, n) => { r.ip = n ? null : n2ip(a.ip); r.auth = a.au || 1812; r.acct = a.ac || 1813; })), ...C('pac key [{0|6|7:t}] WORD:k', R((r, a, n) => { r.key = n ? null : a.k; }), { no: 2 }), ...C('key [{0|6|7:t}] WORD:k', R((r, a, n) => { r.key = n ? null : a.k; }), { no: 1 })];
  const sgr = [...EX, ...C('server name WORD:n', (S, a, n) => { const g = DV(S).grp; g[S.x] = g[S.x].filter(x => x !== a.n); if (!n) g[S.x].push(a.n); return ''; })];
  return { exec, priv, conf, if: iff, ctsm, rb, kc, kck, mka, rad, sgr };
}
const list = m => (CM ||= build())[m] || [];

// ================================================================ exécution d'une ligne
const norm = o => o == null ? { out: '' } : typeof o === 'string' ? { out: o } : o;
function iosExec(S, line) {
  const L = S.L; line = String(line || ''); if (S.pending) { const f = S.pending; S.pending = null; return finish(S, norm(f(line.trim()))); }
  const cut = /^\s*(show|do)/i.test(line.trim().slice(0, 4)) || /^\s*sh/i.test(line) ? line.split('|') : [line], [cmd, ...ps] = cut; let t = tokenize(cmd); if (!t.length || t[0][0] === '!') return { out: '' }; const mode = S.mode, d = DV(S);
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = [S.mode, S.ifn, S.x]; S.mode = 'priv'; const r = iosExec(S, line.replace(/^\s*do\s+/i, '')); if (S.mode === 'priv') [S.mode, S.ifn, S.x] = sv; return r; }
  let neg = false, off = 0; if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); off = 1; if (!t.length) return { out: INC }; }
  let m = match(list(mode), t, neg), M = mode;
  while (m.err && isCfg(M) && M !== 'conf') { const up = PARENT[M] || 'conf', r = match(list(up), t, neg); M = up; if (!r.err) { S.mode = up; if (up === 'conf') { S.ifn = null; S.x = null; } else if (up === 'kc') S.x = [S.x[0]]; m = r; break; } if (r.err !== 'inv' || (r.pos || 0) > (m.pos || 0)) { if (m.err === 'inv') m = r; } }
  if (m.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (m.err === 'inc') return { out: INC }; if (m.err) return { out: caret(S, cmd, m.pos + off) };
  if (!L.boot) X.ev(L, 'cmd', { d: S.rn, cmd: (neg ? 'no ' : '') + m.w.join(' ') });
  let o = m.c.f(S, m.a, neg); if (o && o.inv) o = caret(S, cmd, Math.min(t.length - 1, o.k || 1) + off); o = norm(o); if (ps.length && o.out) o.out = pipes(o.out, ps);
  const w = m.c.els[0].w; if (!L.boot && (isCfg(mode) || /^(clear|cts|write|copy)$/.test(w))) { if (isCfg(mode) && w !== 'exit' && w !== 'end') d.saved = false; X.compute(L); } else if (L.boot) X.compute(L);
  return finish(S, o);
}
function finish(S, o) { if (o.then) S.pending = o.then; const r = { out: o.out || '' }; if (o.ask) r.ask = o.ask; if (o.secret) r.secret = true; return r; }

// ================================================================ aide « ? » et complétion
const DESC = { show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', exit: 'Exit from the current mode', end: 'Exit from configure mode', ping: 'Send echo messages', clear: 'Reset functions', write: 'Write running configuration to memory', copy: 'Copy from one file to another', logout: 'Exit from the EXEC', interface: 'Select an interface to configure', hostname: 'Set system\'s network name', ip: 'Global IP configuration subcommands', logging: 'Modify message logging facilities', aaa: 'Authentication, Authorization and Accounting.', radius: 'RADIUS server configuration command', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults',
  cts: 'Cisco Trusted Security commands', 'show>cts': 'Show CTS information', credentials: 'CTS credentials', 'environment-data': 'CTS environment data', pacs: 'CTS PACs', 'role-based': 'Role-based Access Control', 'sgt-map': 'IP-SGT mappings', permissions: 'Role-based permission list', counters: 'Role-based access control counters', enforcement: 'Role-based Access Control enforcement', 'vlan-list': 'VLANs on which Role-based ACLs are enforced', monitor: 'Role-based monitoring', from: 'Source Group Tag (SGT) for which permissions are configured', to: 'Destination Group Tag (DGT)', sgt: 'Security Group Tag', all: 'All', default: 'Default', refresh: 'CTS refresh peer authorization/policy/environment data', policy: 'Policy', manual: 'Supply local configuration for CTS parameters', propagate: 'CTS SGT Propagation configuration for MACSec', static: 'Static policy', trusted: 'Trusted peer', sap: 'CTS SAP configuration for manual mode', pmk: 'Configure Pairwise Master Key', 'mode-list': 'List of advertised modes (prioritized from highest to lowest)', authorization: 'CTS authorization',
  sxp: 'CTS SXP configuration', connections: 'CTS SXP connections', brief: 'Show brief information', connection: 'SXP connection', peer: 'Peer IP address', source: 'Source IP address', password: 'Password type', mode: 'Mode of connection', local: 'Mode refers to the local device', speaker: 'Speaker', listener: 'Listener', both: 'Both speaker and listener', 'source-ip': 'Default source IP address', 'hold-time': 'Hold-time period', none: 'No password',
  macsec: 'Enable MACsec', 'network-link': 'Enable MACsec on a network link', mka: 'MACsec Key Agreement (MKA) configuration', 'pre-shared-key': 'MKA pre-shared key', 'key-chain': 'Key chain', 'key-server': 'Key server configuration', priority: 'Set the key server priority', 'macsec-cipher-suite': 'Cipher suite(s) for secure data path', 'confidentiality-offset': 'Confidentiality offset for MACsec operation', key: 'Key management', chain: 'Key-chain management', 'key-string': 'Set key string', 'cryptographic-algorithm': 'Set cryptographic authentication algorithm', lifetime: 'Set lifetime of the key', sessions: 'MKA sessions', statistics: 'MKA statistics', keychains: 'MKA pre-shared-key keychains', summary: 'MACsec summary', detail: 'Detailed information',
  description: 'Interface specific description', shutdown: 'Shutdown the selected interface', switchport: 'Set switching mode characteristics', 'access-list': 'Named access-list', 'access-lists': 'List access lists', permit: 'Specify packets to forward', deny: 'Specify packets to reject', address: 'Specify the server address', ipv4: 'IPv4 address', pac: 'Protected Access Credential key', server: 'Server configuration', group: 'Server-group', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', version: 'System hardware and software status', cdp: 'CDP information', interfaces: 'Interface status and configuration', status: 'Show interface line status', neighbors: 'CDP neighbor entries' };
function options(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tokenize(line), l = list(S.mode); const o = new Map();
  if (isCfg(S.mode) && t[0] && /^do$/i.test(t[0]) && (t.length > 1 || ends)) { t = t.slice(1); l = list('priv'); } if (t[0] && /^no$/i.test(t[0]) && (t.length > 1 || ends)) t = t.slice(1);
  const pre = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); let st = l.map(c => ({ c, i: 0, sk: 0 }));
  for (let k = 0; k < pre.length; k++) { const nx = []; let ex = false; for (const s of st) { if (s.sk) { nx.push({ c: s.c, i: s.i, sk: 0 }); continue; } const e = s.c.els[s.i]; const r = e && test(e, pre[k], pre[k + 1]); if (!r) continue; if (r.ex) ex = true; nx.push({ c: s.c, i: r.line ? s.i : s.i + 1, sk: r.two ? 1 : 0, ex: r.ex }); } st = ex ? nx.filter(s => s.ex) : nx; }
  for (const s of st) { const e = s.c.els[s.i]; if (!e) { if (!part && !s.c.noOnly) o.set('<cr>', ''); continue; } if (e.t === 'kw') { if (e.w.startsWith(part)) o.set(e.w, DESC[(pre[0] ? s.c.els[0].w + '>' : '') + e.w] || DESC[e.w] || ''); } else if (e.t === 'alt') e.o.forEach(w => { if (w.startsWith(part)) o.set(w, DESC[w] || ''); }); else if (!part) { if (e.t === 'IF') ['GigabitEthernet', 'TenGigabitEthernet', 'Vlan', 'Loopback'].forEach(w => o.set(w, w + ' interface')); else o.set(e.h, e.t === 'IP' ? 'IP address' : e.t === 'num' ? 'Value' : ''); } }
  if (!pre.length && isCfg(S.mode)) for (const w of ['do', 'no']) if (w.startsWith(part)) o.set(w, DESC[w]); return o;
}
function iosHelp(S, line) { const o = options(S, line); if (!o.size) return '% Unrecognized command'; const k = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)), w = Math.max(...k.map(x => x.length)) + 2; return (/\s$/.test(line) || line === '') ? k.map(x => '  ' + x.padEnd(w) + (o.get(x) || '')).join('\n') : k.join('  '); }
const common = l => l.reduce((a, x) => { let k = 0; while (k < a.length && a[k] === x[k]) k++; return a.slice(0, k); });
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null; const t = tokenize(line), last = t[t.length - 1], head = line.slice(0, line.length - last.length), o = [...options(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  if (o.length === 1) return head + o[0] + ' '; const n = normIf(last); if (n && /\d/.test(last) && DV(S).ifs[n]) return head + longIf(n) + ' '; if (o.length > 1) { const c = common(o); if (c.length > last.length) return head + c; } return null;
}

// ================================================================ serveurs d'API : jetons, rôles, quotas
const B6 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const b64 = s => { let o = ''; for (let i = 0; i < s.length; i += 3) { const n = (s.charCodeAt(i) & 255) << 16 | (s.charCodeAt(i + 1) & 255 || 0) << 8 | (s.charCodeAt(i + 2) & 255 || 0), k = s.length - i; o += B6[n >> 18 & 63] + B6[n >> 12 & 63] + (k > 1 ? B6[n >> 6 & 63] : '=') + (k > 2 ? B6[n & 63] : '='); } return o; };
const unb64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/').replace(/[\s=]+/g, ''); if (/[^A-Za-z0-9+/]/.test(s)) return null; let o = '', b = 0, n = 0; for (const c of s) { b = b << 6 | B6.indexOf(c); n += 6; if (n >= 8) { n -= 8; o += String.fromCharCode(b >> n & 255); } } return o; };
const b64u = s => b64(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), J = o => JSON.stringify(o);
// jeton JWT : trois parties lisibles par tous ; seule la signature prouve qui l'a écrit
const jwt = (pl, alg = 'RS256') => { const h = b64u(J({ alg, typ: 'JWT' })), p = b64u(J(pl)); return `${h}.${p}.${b64u(X.hex('sig' + h + p, 43))}`; };
const jwtRead = t => { const p = String(t || '').split('.'); if (p.length !== 3) return null; try { return { pl: JSON.parse(unb64(p[1])), ok: p[2] === b64u(X.hex('sig' + p[0] + p[1], 43)) }; } catch (e) { return null; } };
const ROLES = { 'SUPER-ADMIN-ROLE': X.hex('sup', 24), 'NETWORK-ADMIN-ROLE': X.hex('net', 24), 'OBSERVER-ROLE': X.hex('obs', 24) }, roleN = id => Object.keys(ROLES).find(k => ROLES[k] === id);
const DEVN = [['sw-acces01', '10.10.255.21', 'C9300-24UX', 'ACCESS'], ['sw-coeur01', '10.10.255.1', 'C9500-24Y4C', 'CORE'], ['sw-stade01', '10.20.255.1', 'C9300-24T', 'ACCESS']];
X.mkApi = o => Object.assign({ catc: { users: { 'svc-inventaire': { pw: 'Inv-Aurora-27', role: 'SUPER-ADMIN-ROLE' }, karim: { pw: 'Dir-Aurora-27', role: 'SUPER-ADMIN-ROLE' } }, gone: [] }, ers: { users: { 'ers-lecture': { pw: 'Lect-27', role: 'ERS Operator' }, 'ers-admin': { pw: 'Ers-Aurora-27', role: 'ERS Admin' } } },
  kong: { svcs: [{ name: 'billetterie', host: '10.10.20.61', port: 8080, protocol: 'http' }], routes: [{ name: 'billets-lecture', paths: ['/v1/billets'], methods: ['GET'], protocols: ['http', 'https'] }, { name: 'billets-annulation', paths: ['/v1/billets'], methods: ['DELETE'], protocols: ['http', 'https'] }], plugins: [], users: [], n: 1 },
  oauth: { clients: { 'app-stadium': { sec: 'k7Qp-Stadium', scopes: ['ventes.lire'] }, 'app-caisse': { sec: 'k2Zt-Caisse', scopes: ['ventes.lire', 'ventes.ecrire'] } }, ttl: 300 }, wire: [], rl: {} }, X.clone(o === true ? {} : o));
const R = (code, body, hdr = []) => ({ code, body: body == null ? '' : typeof body === 'string' ? body : J(body), hdr });
const REASON = { 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 301: 'Moved Permanently', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 415: 'Unsupported Media Type', 426: 'Upgrade Required', 429: 'Too Many Requests', 500: 'Internal Server Error' };
const HOSTN = { 'catc01.aurora.local': { ip: '10.10.20.50', ca: 'aurora' }, 'ise01.aurora.local': { ip: '10.10.20.41', ca: 'aurora' }, 'api.aurora-sport.fr': { ip: '203.0.113.18', ca: 'public' }, 'auth.aurora-sport.fr': { ip: '203.0.113.19', ca: 'public' }, localhost: { ip: '127.0.0.1' } };
const basic = q => { const m = /^Basic (.+)$/i.exec(q.h.authorization || ''), t = m && unb64(m[1]); if (!t) return null; const i = t.indexOf(':'); return { u: t.slice(0, i), p: t.slice(i + 1) }; };
const form = s => { const o = {}; for (const p of String(s || '').split('&')) { if (!p) continue; const i = p.indexOf('='), k = decodeURIComponent((i < 0 ? p : p.slice(0, i)).replace(/\+/g, ' ')).replace(/\[\d*\]$/, ''), v = i < 0 ? '' : decodeURIComponent(p.slice(i + 1).replace(/\+/g, ' ')); o[k] = o[k] == null ? v : [].concat(o[k], v); } return o; };

// ---------------------------------------------------------------- Catalyst Center : jeton, puis API Intent
function apiCatc(L, q) {
  const C = L.api.catc, T = '/dna/system/api/v1/auth/token', now = Math.floor(X.nowMs(L) / 1000), P = q.path.split('?')[0];
  if (P === T) { if (q.m !== 'POST') return R(405, { message: 'Method Not Allowed' }); const b = basic(q), u = b && C.users[b.u]; if (!u || u.pw !== b.p) return R(401, { error: 'Authentication has failed. Please provide valid credentials.' }); X.ev(L, 'token', { srv: 'catc', user: b.u, tls: q.tls, ok: q.sec }); return R(200, { Token: jwt({ sub: X.hex('u' + b.u, 24), authSource: 'internal', tenantName: 'TNT0', roles: [ROLES[u.role]], username: b.u, iat: now, exp: now + 3600 }) }); }
  const j = jwtRead(q.h['x-auth-token']); if (!q.h['x-auth-token']) return R(401, { message: 'Unauthorized' }); if (!j || !j.ok) return R(401, { message: 'Invalid signature' }); if (j.pl.exp <= now) return R(401, { exp: 'token expired' });
  const u = C.users[j.pl.username], rw = u && u.role !== 'OBSERVER-ROLE', adm = u && u.role === 'SUPER-ADMIN-ROLE', no = R(403, { message: 'Role does not have valid permissions to access the API' }); if (!u) return R(401, { message: 'Unauthorized' });
  X.ev(L, 'api', { srv: 'catc', user: j.pl.username, m: q.m, p: P, role: u.role }); const N = '/dna/intent/api/v1/network-device', devs = DEVN.filter(d => !C.gone.includes(d[0])).map(([hostname, managementIpAddress, platformId, role]) => ({ id: X.hex('id' + hostname, 32), hostname, managementIpAddress, platformId, role, softwareVersion: '17.12.4', reachabilityStatus: 'Reachable' }));
  if (P === N && q.m === 'GET') return R(200, { response: devs, version: '1.0' }); if (P === N + '/count' && q.m === 'GET') return R(200, { response: devs.length, version: '1.0' });
  if (P.startsWith(N + '/')) { const d = devs.find(x => x.id === P.slice(N.length + 1)); if (q.m === 'DELETE') { if (!rw) return no; if (!d) return R(404, { response: { errorCode: 'NCND00050', message: 'Device not found' }, version: '1.0' }); C.gone.push(d.hostname); return R(202, { response: { taskId: X.hex('task' + L.t, 32), url: '/api/v1/task/' + X.hex('task' + L.t, 32) }, version: '1.0' }); } return d ? R(200, { response: d, version: '1.0' }) : R(404, { response: { errorCode: 'NCND00050', message: 'Device not found' }, version: '1.0' }); }
  if (P === '/dna/system/api/v1/role') return adm ? R(200, { response: { roles: Object.entries(ROLES).map(([name, roleId]) => ({ roleId, name, type: 'DEFAULT' })) } }) : no;
  if (P === '/dna/system/api/v1/user') { if (!adm) return no; if (q.m === 'GET') return R(200, { response: { users: Object.entries(C.users).map(([username, x]) => ({ userId: X.hex('u' + username, 24), username, roleList: [ROLES[x.role]] })) } }); if (q.m === 'PUT') { let b; try { b = JSON.parse(q.data); } catch (e) { return R(400, { response: { errorCode: 'Bad request', message: 'Malformed JSON' } }); } const n = Object.keys(C.users).find(k => X.hex('u' + k, 24) === b.userId), r = roleN([].concat(b.roleList || [])[0]); if (!n || !r) return R(400, { response: { errorCode: 'Bad request', message: 'Unknown userId or roleId' } }); C.users[n].role = r; X.ev(L, 'role', { user: n, r }); return R(200, { message: 'User is updated successfully.' }); } }
  return R(404, { message: 'no Route matched with those values' });
}

// ---------------------------------------------------------------- ISE : External RESTful Services (ERS)
function apiErs(L, q) {
  const S = L.api.ers, I = L.ise || { groups: X.TAGS.map(([tag, n, desc]) => ({ tag, n, desc })), acls: [], ers: true }; const P = q.path.split('?')[0]; if (!I.ers) return R(401, ''); const b = basic(q), u = b && S.users[b.u]; if (!u || u.pw !== b.p) return R(401, '', [['WWW-Authenticate', 'Basic realm="ERS"']]);
  if (!/^application\/(json|xml)/.test(q.h.accept || 'application/json')) return R(415, { ERSResponse: { operation: q.m, messages: [{ title: 'Illegal Accept header', type: 'ERROR' }] } }); X.ev(L, 'api', { srv: 'ise', user: b.u, m: q.m, p: P, role: u.role });
  const LS = (t, l) => ({ SearchResult: { total: l.length, resources: l.map(([id, name, d]) => ({ id: X.hex(t + id, 32), name, description: d })) } });
  if (q.m !== 'GET' && u.role === 'ERS Operator') return R(403, { ERSResponse: { operation: q.m, messages: [{ title: 'Operation not permitted', type: 'ERROR', code: 'CRUD operation exception' }] } });
  if (P === '/ers/config/sgt') { if (q.m === 'GET') return R(200, LS('sgt', I.groups.map(g => [g.tag, g.n, g.desc]))); if (q.m === 'POST') { let x; try { x = JSON.parse(q.data).Sgt; } catch (e) { x = null; } if (!x || !x.name) return R(400, { ERSResponse: { operation: 'POST', messages: [{ title: 'Validation Error', type: 'ERROR' }] } }); const tag = x.value > 1 ? x.value : Math.max(...I.groups.map(g => g.tag)) + 1; if (I.groups.some(g => g.tag === tag || g.n === x.name)) return R(400, { ERSResponse: { operation: 'POST', messages: [{ title: 'SGT already exists', type: 'ERROR' }] } }); I.groups.push({ tag, n: x.name, desc: x.description || '' }); if (I.rev) I.rev++; return R(201, '', [['Location', `https://ise01.aurora.local/ers/config/sgt/${X.hex('sgt' + tag, 32)}`]]); } }
  if (P === '/ers/config/sgacl' && q.m === 'GET') return R(200, LS('sgacl', I.acls.map(a => [a.n, a.n, a.text.replace(/\n/g, ' ; ')]))); return R(404, { ERSResponse: { operation: q.m, messages: [{ title: 'Resource not found', type: 'ERROR' }] } });
}

// ---------------------------------------------------------------- passerelle Kong : API d'administration
const PLUG = { 'key-auth': { key_names: ['apikey'] }, acl: { allow: null }, 'rate-limiting': { minute: null, policy: 'local', limit_by: 'consumer' } };
function apiKongAdm(L, q) {
  const K = L.api.kong, P = q.path.replace(/\?.*$/, '').split('/').filter(Boolean), json = /json/.test(q.h['content-type'] || ''); let b; try { b = json ? JSON.parse(q.data || '{}') : form(q.data); } catch (e) { return R(400, { message: 'Cannot parse JSON body' }); }
  const nf = R(404, { message: 'Not found' }), pv = p => ({ id: p.id, name: p.name, enabled: true, config: p.config, service: p.svc ? { name: p.svc } : null, route: p.route ? { name: p.route } : null }), arr = v => v == null ? null : [].concat(v).flatMap(x => String(x).split(',')).filter(Boolean); X.ev(L, 'kong', { m: q.m, p: q.path });
  const cfgOf = (name, o) => { const c = X.clone(PLUG[name]); for (const [k, v] of Object.entries(o)) { const f = k.replace(/^config\./, ''); if (!k.startsWith('config.')) continue; if (!(f in c) && !/^(second|hour|day|deny|hide_credentials|fault_tolerant)$/.test(f)) return { err: f }; c[f] = /^(second|minute|hour|day)$/.test(f) ? +v : /^(allow|deny|key_names)$/.test(f) ? arr(v) : v === 'true' ? true : v === 'false' ? false : v; } if (json && o.config) Object.assign(c, o.config); return c; };
  const add = tgt => { const name = b.name; if (!PLUG[name]) return R(400, { message: `schema violation (name: plugin '${name}' not enabled; add it to the 'plugins' configuration property)`, name: 'schema violation' }); const c = cfgOf(name, b); if (c.err) return R(400, { message: `schema violation (config.${c.err}: unknown field)`, name: 'schema violation', code: 2 }); if (name === 'acl' && !c.allow && !c.deny) return R(400, { message: 'schema violation (config: at least one of these fields must be non-empty: \'allow\', \'deny\')', name: 'schema violation' }); if (name === 'rate-limiting' && !['second', 'minute', 'hour', 'day'].some(x => c[x] > 0)) return R(400, { message: 'schema violation (config: at least one of these fields must be non-empty: \'config.second\', \'config.minute\', \'config.hour\', \'config.day\')', name: 'schema violation' }); if (K.plugins.some(p => p.name === name && p.svc === (tgt.svc || null) && p.route === (tgt.route || null))) return R(409, { message: `UNIQUE violation detected on '{name="${name}"}'`, name: 'unique constraint violation', code: 5 }); const p = { id: X.hex('pl' + K.n++, 32), name, svc: tgt.svc || null, route: tgt.route || null, config: c }; K.plugins.push(p); return R(201, pv(p)); };
  if (!P.length) return R(200, { version: '3.9.1', tagline: 'Welcome to kong' });
  if (P[0] === 'services') { if (P.length === 1) return R(200, { data: K.svcs.map(s => Object.assign({ id: X.hex('sv' + s.name, 32) }, s)) }); const s = K.svcs.find(x => x.name === P[1]); if (!s) return nf; if (P[2] === 'plugins') return q.m === 'POST' ? add({ svc: s.name }) : R(200, { data: K.plugins.filter(p => p.svc === s.name).map(pv) }); if (P[2] === 'routes') return R(200, { data: K.routes }); return R(200, s); }
  if (P[0] === 'routes') { if (P.length === 1) return R(200, { data: K.routes.map(r => Object.assign({ id: X.hex('rt' + r.name, 32) }, r)) }); const r = K.routes.find(x => x.name === P[1]); if (!r) return nf; if (P[2] === 'plugins') return q.m === 'POST' ? add({ route: r.name }) : R(200, { data: K.plugins.filter(p => p.route === r.name).map(pv) }); if (q.m === 'PATCH') { const pr = arr(b.protocols); if (pr) { if (pr.some(x => !/^https?$/.test(x))) return R(400, { message: 'schema violation (protocols: expected one of: grpc, grpcs, http, https, tcp, tls)', name: 'schema violation' }); r.protocols = pr; } const me = arr(b.methods); if (me) r.methods = me; return R(200, r); } return R(200, r); }
  if (P[0] === 'plugins') { if (P.length === 1) return q.m === 'POST' ? add({}) : R(200, { data: K.plugins.map(pv) }); const p = K.plugins.find(x => x.id === P[1]); if (!p) return nf; if (q.m === 'DELETE') { K.plugins.splice(K.plugins.indexOf(p), 1); return R(204, ''); } if (q.m === 'PATCH') { const c = cfgOf(p.name, b); if (c.err) return R(400, { message: `schema violation (config.${c.err}: unknown field)` }); for (const k of Object.keys(b)) { const f = k.replace(/^config\./, ''); if (f in c) p.config[f] = c[f]; } return R(200, pv(p)); } return R(200, pv(p)); }
  if (P[0] === 'consumers') {
    if (P.length === 1) { if (q.m !== 'POST') return R(200, { data: K.users.map(u => ({ username: u.u, id: X.hex('co' + u.u, 32) })) }); if (!b.username) return R(400, { message: 'schema violation (at least one of these fields must be non-empty: \'custom_id\', \'username\')' }); if (K.users.some(u => u.u === b.username)) return R(409, { message: `UNIQUE violation detected on '{username="${b.username}"}'`, code: 5 }); K.users.push({ u: b.username, keys: [], groups: [] }); return R(201, { username: b.username, id: X.hex('co' + b.username, 32) }); }
    const u = K.users.find(x => x.u === P[1]); if (!u) return nf; if (P.length === 2) { if (q.m === 'DELETE') { K.users.splice(K.users.indexOf(u), 1); return R(204, ''); } return R(200, { username: u.u }); }
    if (P[2] === 'key-auth') { if (P[3]) { const k = u.keys.find(x => x.id === P[3]); if (!k) return nf; if (q.m === 'DELETE') { u.keys.splice(u.keys.indexOf(k), 1); return R(204, ''); } return R(200, k); } if (q.m === 'POST') { const k = { id: X.hex('ka' + K.n++, 32), key: b.key || X.hex('key' + u.u + K.n, 32) }; if (K.users.some(x => x.keys.some(z => z.key === k.key))) return R(409, { message: 'UNIQUE violation detected on \'{key}\'', code: 5 }); u.keys.push(k); return R(201, Object.assign({ consumer: { username: u.u } }, k)); } return R(200, { data: u.keys }); }
    if (P[2] === 'acls') { if (q.m === 'POST') { if (!b.group) return R(400, { message: 'schema violation (group: required field missing)' }); if (!u.groups.includes(b.group)) u.groups.push(b.group); return R(201, { group: b.group, consumer: { username: u.u } }); } if (P[3] && q.m === 'DELETE') { u.groups = u.groups.filter(g => g !== P[3]); return R(204, ''); } return R(200, { data: u.groups.map(g => ({ group: g })) }); }
  } return nf;
}
// ---------------------------------------------------------------- passerelle Kong : trafic public, dans l'ordre des contrôles
function apiProxy(L, q) {
  const K = L.api.kong, P = q.path.split('?')[0], now = Math.floor(X.nowMs(L) / 1000), via = ['Via', '1.1 kong/3.9.1'];
  if (P === '/v2/ventes') { // API protégée par OAuth 2.0 : le jeton porte lui-même ses droits
    if (!q.tls) return R(426, { message: 'Please use HTTPS protocol' }, [['Upgrade', 'TLS/1.2, HTTP/1.1']]); const m = /^Bearer (.+)$/i.exec(q.h.authorization || ''); if (!m) return R(401, { message: 'Unauthorized' }, [['WWW-Authenticate', 'Bearer realm="ventes"']]); const j = jwtRead(m[1]), sc = q.m === 'GET' ? 'ventes.lire' : 'ventes.ecrire';
    if (!j || !j.ok) return R(401, { message: 'Unauthorized' }, [['WWW-Authenticate', 'Bearer realm="ventes", error="invalid_token", error_description="The signature is invalid"']]); if (j.pl.exp <= now) return R(401, { message: 'Unauthorized' }, [['WWW-Authenticate', 'Bearer realm="ventes", error="invalid_token", error_description="The access token expired"']]); if (!String(j.pl.scope).split(' ').includes(sc)) return R(403, { message: 'Forbidden' }, [['WWW-Authenticate', `Bearer realm="ventes", error="insufficient_scope", scope="${sc}"`]]);
    X.ev(L, 'oauth', { cl: j.pl.client_id, m: q.m }); return q.m === 'GET' ? R(200, { ventes: [{ match: 'Aurora - Lyon', billets: 8412 }, { match: 'Aurora - Metz', billets: 3120 }] }) : R(201, { cree: true });
  }
  const r = K.routes.find(x => x.paths.some(p => P === p || P.startsWith(p + '/')) && x.methods.includes(q.m)); if (!r) return R(404, { message: 'no Route matched with those values' }); if (!r.protocols.includes(q.tls ? 'https' : 'http')) return R(426, { message: 'Please use HTTPS protocol' }, [['Upgrade', 'TLS/1.2, HTTP/1.1'], ['Connection', 'Upgrade']]);
  const pl = n => K.plugins.find(p => p.name === n && p.route === r.name) || K.plugins.find(p => p.name === n && p.svc) || K.plugins.find(p => p.name === n && !p.svc && !p.route), ka = pl('key-auth'), ac = pl('acl'), rl = pl('rate-limiting'), H = []; let who = null;
  if (ka) { const n = ka.config.key_names.find(x => q.h[x.toLowerCase()] || new RegExp('[?&]' + x + '=').test(q.path)); if (!n) return R(401, { message: 'No API key found in request' }, [['WWW-Authenticate', 'Key realm="kong"']]); const v = q.h[n.toLowerCase()] || (new RegExp('[?&]' + n + '=([^&]*)').exec(q.path) || [])[1]; who = K.users.find(u => u.keys.some(k => k.key === v)); if (!who) return R(401, { message: 'Unauthorized' }, [['WWW-Authenticate', 'Key realm="kong"']]); }
  if (ac && !(who && (ac.config.allow || []).some(g => who.groups.includes(g)))) return who ? R(403, { message: 'You cannot consume this service' }) : R(401, { message: 'Unauthorized' });
  if (rl) { const M = Math.floor(now / 60), c = rl.config, id = (who ? who.u : q.from) + '|' + M, lim = c.minute || c.second * 60 || c.hour, n = L.api.rl[id] = (L.api.rl[id] || 0) + 1, rs = 60 - now % 60; H.push(['RateLimit-Limit', lim], ['RateLimit-Remaining', Math.max(0, lim - n)], ['RateLimit-Reset', rs], ['X-RateLimit-Limit-Minute', lim], ['X-RateLimit-Remaining-Minute', Math.max(0, lim - n)]); for (const k of Object.keys(L.api.rl)) if (!k.endsWith('|' + M)) delete L.api.rl[k]; if (n > lim) { X.ev(L, 'limited', { who: who ? who.u : q.from }); return R(429, { message: 'API rate limit exceeded' }, [['Retry-After', rs], ...H]); } }
  X.ev(L, 'proxy', { who: who && who.u, m: q.m, tls: q.tls, r: r.name }); const id = P.split('/')[3]; if (q.m === 'DELETE') return R(200, { billet: id || null, annule: true }, [...H, via]);
  return R(200, id ? { billet: id, titulaire: 'Client de démonstration', place: 'B-114' } : { match: 'Aurora - Lyon', disponibles: 1588, tribunes: ['A', 'B', 'C'] }, [...H, via]);
}
// ---------------------------------------------------------------- serveur d'autorisation OAuth 2.0
function apiOauth(L, q) {
  const O = L.api.oauth, now = Math.floor(X.nowMs(L) / 1000); if (q.path !== '/oauth2/token') return R(404, { error: 'not_found' }); if (q.m !== 'POST') return R(405, { error: 'invalid_request' }); const f = form(q.data), b = basic(q) || { u: f.client_id, p: f.client_secret }, c = O.clients[b.u];
  if (f.grant_type !== 'client_credentials') return R(400, { error: f.grant_type ? 'unsupported_grant_type' : 'invalid_request' }); if (!c || c.sec !== b.p) return R(401, { error: 'invalid_client' }, [['WWW-Authenticate', 'Basic realm="oauth"']]); const sc = f.scope ? String(f.scope).split(' ') : c.scopes; if (sc.some(s => !c.scopes.includes(s))) return R(400, { error: 'invalid_scope' });
  X.ev(L, 'token', { srv: 'oauth', user: b.u, scope: sc.join(' '), tls: q.tls }); return R(200, { access_token: jwt({ iss: 'https://auth.aurora-sport.fr', client_id: b.u, aud: 'ventes', scope: sc.join(' '), iat: now, exp: now + O.ttl }), token_type: 'Bearer', expires_in: O.ttl, scope: sc.join(' ') }, [['Cache-Control', 'no-store']]);
}
function http(L, from, q) {
  const h = q.host, S = L.api, me = HOSTN[h]; if (!me) return { err: 6, msg: `Could not resolve host: ${h}` }; if (!S) return { err: 7, msg: `Failed to connect to ${h} port ${q.port}: Connection refused` };
  const adm = h === 'localhost' && q.port === 8001 && from === 'api01'; if (h === 'localhost' && !adm) return { err: 7, msg: `Failed to connect to localhost port ${q.port} after 0 ms: Could not connect to server` }; if (!adm && ![80, 443].includes(q.port)) return { err: 28, msg: `Failed to connect to ${h} port ${q.port} after 5002 ms: Timeout was reached` };
  q.sec = q.tls && !q.k && (me.ca === 'public' || q.trust); if (q.tls && !q.k && me.ca === 'aurora' && !q.trust) return { err: 60, msg: 'SSL certificate problem: self-signed certificate in certificate chain' }; q.from = from;
  if (!q.tls && /aurora\.local$/.test(h)) X.ev(L, 'http', { from, host: h, m: q.m, p: q.path, code: 301, tls: false }); if (!q.tls && /aurora\.local$/.test(h)) return R(301, '', [['Location', `https://${h}${q.path}`]]); const r = adm ? apiKongAdm(L, q) : h.startsWith('catc') ? apiCatc(L, q) : h.startsWith('ise') ? apiErs(L, q) : h.startsWith('auth') ? (q.tls ? apiOauth(L, q) : R(301, '', [['Location', 'https://auth.aurora-sport.fr' + q.path]])) : apiProxy(L, q);
  if (!q.tls && h.startsWith('api')) { S.wire.push({ m: q.m, p: q.path, h: q.h, c: r.code, b: r.body.slice(0, 140) }); if (S.wire.length > 6) S.wire.shift(); } X.ev(L, 'http', { from, host: h, m: q.m, p: q.path, code: r.code, tls: q.tls, sec: !!q.sec, nov: !!q.k }); return r;
}

// ================================================================ petit shell Bash : guillemets, $VAR, $(…), tubes, for
const HCMD = ['curl', 'jq', 'base64', 'cut', 'tr', 'grep', 'head', 'tail', 'wc', 'echo', 'cat', 'ls', 'ping', 'nc', 'date', 'sleep', 'seq', 'openssl', 'tcpdump', 'chmod', 'rm', 'clear', 'help', 'hostname', 'exit', 'for', 'sudo'];
function hostSession(L, n) { L.R[n] = L.R[n] || { out: [] }; return { L, rn: n, kind: 'sh', noHelpKey: true, v: {}, code: 0 }; }
function cutTop(s, seps) { const o = []; let q = '', c = '', d = 0; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (q) { if (ch === '\\' && q === '"') { c += ch + (s[++i] || ''); continue; } if (ch === q) q = ''; c += ch; continue; } if (ch === '\'' || ch === '"') { q = ch; c += ch; continue; } if (ch === '(') d++; if (ch === ')') d--; const m = !d && seps.find(x => s.startsWith(x, i)); if (m) { o.push([c, m]); c = ''; i += m.length - 1; } else c += ch; } o.push([c, '']); return o; }
function words(S, s) {
  const o = []; let c = '', has = false, q = ''; const push = () => { if (has) o.push(c); c = ''; has = false; };
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]; if (q === '\'') { if (ch === '\'') q = ''; else c += ch; continue; }
    if (ch === '$' && s[i + 1] === '(') { let d = 0, j = i + 1; for (; j < s.length; j++) { if (s[j] === '(') d++; if (s[j] === ')' && !--d) break; } const v = run(S, s.slice(i + 2, j)).out.replace(/\n+$/, ''); if (q) c += v; else v.split(/\s+/).filter(Boolean).forEach((x, k) => { if (k) push(); c += x; has = true; }); has = has || !!q; i = j; continue; }
    const m = ch === '$' && /^\$(?:\{(\w+)\}|(\w+|\?))/.exec(s.slice(i)); if (m) { const k = m[1] || m[2], v = k === '?' ? String(S.code) : S.v[k] || ''; c += v; if (v || q) has = true; i += m[0].length - 1; continue; }
    if (ch === '\\' && s[i + 1] != null) { if (q === '"' && !'"\\$`'.includes(s[i + 1])) c += ch; else { c += s[++i]; has = true; continue; } continue; }
    if (q) { if (ch === q) q = ''; else c += ch; continue; } if (ch === '\'' || ch === '"') { q = ch; has = true; continue; } if (/\s/.test(ch)) { push(); continue; } c += ch; has = true;
  } push(); return o;
}
const okR = (out = '') => ({ out, code: 0 }), koR = (out, code = 1) => ({ out, code, err: true });
function run(S, line) {
  let out = '', last = okR(), skip = false; const f = /^\s*for\s+(\w+)\s+in\s+(.+?)\s*;\s*do\s+(.+?)\s*;?\s*done\s*$/.exec(line); if (f) { for (const v of words(S, f[2]).slice(0, 60)) { S.v[f[1]] = v; const r = run(S, f[3]); out += r.out + (r.out && !/\n$/.test(r.out) ? '\n' : ''); } return okR(out); }
  let prev = ''; for (const [p, sep] of cutTop(line, ['&&', '||', ';'])) { if (prev === '&&') skip = last.code !== 0; else if (prev === '||') skip = last.code === 0; else skip = false; prev = sep; if (!p.trim() || skip) continue; last = pipe(S, p); S.code = last.code; out += (out && !/\n$/.test(out) ? '\n' : '') + last.out; } return { out, code: last.code, clear: last.clear };
}
function pipe(S, s) {
  let inp = null, r = okR(), err = ''; for (const [p] of cutTop(s, ['|'])) { let c = p, to = null, app = false; const m = /(^|[^0-9&>])(>>?)\s*([\w./~-]+)\s*$/.exec(c); if (m && cutTop(c, ['>']).length > 1) { to = m[3]; app = m[2] === '>>'; c = c.slice(0, m.index) + m[1]; } c = c.replace(/\s2>(&1|\s*\/dev\/null)/, ''); const a = /^\s*(?:export\s+)?([A-Za-z_]\w*)=(.*)$/s.exec(c); if (a) { S.v[a[1]] = words(S, a[2]).join(' '); r = okR(); continue; } r = cmd(S, words(S, c), inp); if (r.err) { err += r.out; r = { out: '', code: r.code }; } inp = r.out; if (to && to !== '/dev/null') { const F = S.L.D[S.rn].files; F[to] = (app ? F[to] || '' : '') + r.out; r = okR(); } else if (to) r = okR(); } return { out: err + (err && r.out ? '\n' : '') + r.out, code: err ? r.code || 1 : r.code, clear: r.clear };
}
// jq : le sous-ensemble utile ici (.a.b, .[n], .[], |, length, keys, select(.x=="y"), -r)
function jqRun(expr, v) {
  let cur = [v]; for (const st of cutTop(expr, ['|']).map(x => x[0].trim())) { let s = st; if (s === '.') continue; if (s === 'length') { cur = cur.map(x => x == null ? 0 : typeof x === 'object' ? Object.keys(x).length : typeof x === 'number' ? x : String(x).length); continue; } if (s === 'keys') { cur = cur.map(x => Object.keys(x).sort()); continue; } const sel = /^select\(\s*(\..+?)\s*==\s*"(.*)"\s*\)$/.exec(s); if (sel) { cur = cur.filter(x => String(jqRun(sel[1], x)[0]) === sel[2]); continue; }
    if (s[0] !== '.') throw new Error('syntax error'); while (s) { let m; if ((m = /^\.?\[\]/.exec(s))) cur = cur.flatMap(x => { if (x == null || typeof x !== 'object') throw new Error(`Cannot iterate over ${x == null ? 'null' : typeof x}`); return Object.values(x); }); else if ((m = /^\.?\[(\d+)\]/.exec(s))) cur = cur.map(x => x == null ? null : x[+m[1]] === undefined ? null : x[+m[1]]); else if ((m = /^\.(?:"([^"]+)"|([A-Za-z_]\w*))/.exec(s))) cur = cur.map(x => { const k = m[1] || m[2]; if (x != null && (typeof x !== 'object' || Array.isArray(x))) throw new Error(`Cannot index ${Array.isArray(x) ? 'array' : typeof x} with "${k}"`); return x == null || x[k] === undefined ? null : x[k]; }); else throw new Error('syntax error'); s = s.slice(m[0].length); } } return cur;
}
const pickN = (t, d) => { const i = t.indexOf('-n'), m = t.find(x => /^-\d+$/.test(x)); return i > 0 ? +t[i + 1] : m ? -m : d; };
function cmd(S, t, inp) {
  const L = S.L, H = L.D[S.rn]; if (!t.length) return okR(); if (t[0] === 'sudo') t = t.slice(1); const c = t[0], F = H.files, name = x => String(x).replace(/^(\.\/|~\/|\/home\/quentin\/)/, ''), text = f => f ? F[name(f)] : inp, args = t.slice(1).filter(x => !/^-/.test(x));
  if (c === 'clear') return { out: '', code: 0, clear: true }; if (c === 'hostname') return okR(S.rn); if (c === 'exit') return okR('logout'); if (c === 'echo') return okR((t[1] === '-n' ? t.slice(2) : t.slice(1)).join(' ')); if (c === 'sleep') { L.t += Math.min(3700, +String(t[1]).replace('m', '') * (/m$/.test(t[1]) ? 60 : 1) || 0); return okR(); } if (c === 'seq') { const a = args.length > 1 ? +args[0] : 1, b = +args[args.length - 1]; return okR(Array.from({ length: Math.max(0, Math.min(200, b - a + 1)) }, (_, i) => a + i).join('\n')); }
  if (c === 'date') return okR(t[1] === '+%s' ? String(Math.floor(X.nowMs(L) / 1000)) : /^-d$/.test(t[1]) && /^@\d+$/.test(t[2]) ? new Date(+t[2].slice(1) * 1000).toISOString().replace('T', ' ').slice(0, 19) : new Date(X.nowMs(L)).toUTCString().replace('GMT', 'CET'));
  if (c === 'help') return okR('Outils disponibles sur ce poste :\n  curl [-s] [-i] [-v] [-X MÉTHODE] [-H "En-tête: valeur"] [-u compte:secret] [-d données] [--cacert fichier] URL\n  jq [-r] .chemin        lire une réponse JSON\n  base64 -d · cut -d. -f2 · grep · head · wc -l · cat · ls\n  ping ADRESSE · nc -zv ADRESSE PORT · sleep N · date\n  VAR=$(commande) garde un résultat ; "$VAR" le réutilise.\n  for i in $(seq 1 12); do commande; done' + (H.tap != null ? '\n  sudo tcpdump -nn -c 4 -i eth1     écouter la fibre' : '')); if (c === 'ls') return okR(Object.keys(F).sort().join('  ')); if (c === 'chmod') return okR(); if (c === 'rm') { args.forEach(x => delete F[name(x)]); return okR(); }
  if (c === 'cat') { const x = args.map(f => [f, text(f)]), b = x.find(y => y[1] == null); if (b) return koR(`cat: ${b[0]}: No such file or directory`); return okR(args.length ? x.map(y => y[1]).join('') : inp || ''); }
  if (c === 'grep') { const s = text(args[1]); if (s == null) return koR(`grep: ${args[1] || ''}: No such file or directory`, 2); let re; try { re = new RegExp(args[0], t.some(x => /^-\w*i/.test(x)) ? 'i' : ''); } catch (e) { return koR('grep: Invalid regular expression', 2); } const v = t.some(x => /^-\w*v/.test(x)), l = s.split('\n').filter(x => x && re.test(x) !== v); return l.length ? okR(t.some(x => /^-\w*c/.test(x)) ? String(l.length) : l.join('\n')) : { out: '', code: 1 }; }
  if (c === 'head' || c === 'tail') { const l = (inp || text(args[args.length - 1]) || '').replace(/\n$/, '').split('\n'), n = pickN(t, 10); return okR((c === 'head' ? l.slice(0, n) : l.slice(-n)).join('\n')); } if (c === 'wc') { const s = (inp || text(args[0]) || '').replace(/\n$/, ''); return okR(String(t.includes('-c') ? s.length : s ? s.split('\n').length : 0)); } if (c === 'tr') return okR(t[1] === '-d' ? (inp || '').split('').filter(x => !t[2].replace('\\n', '\n').includes(x)).join('') : (inp || '').split('').map(x => { const i = t[1].indexOf(x); return i < 0 ? x : t[2][i] || t[2].slice(-1); }).join(''));
  if (c === 'cut') { const j = t.slice(1).join(' '), d = /-d\s?(.)/.exec(j), f = /-f\s?(\d+)/.exec(j); if (!d || !f) return koR('cut: you must specify a list of bytes, characters, or fields'); return okR((inp || '').split('\n').map(x => { const p = x.split(d[1]); return p.length < 2 ? x : p[+f[1] - 1] || ''; }).join('\n')); }
  if (c === 'base64') { const s = inp != null ? inp : text(args[0]) || ''; if (t.some(x => /^(-d|-D|--decode)$/.test(x))) { const o = unb64(s); if (o == null) return koR('base64: invalid input'); X.ev(L, 'b64', { d: S.rn }); let u = o; try { u = decodeURIComponent(o.split('').map(x => '%' + x.charCodeAt(0).toString(16).padStart(2, '0')).join('')); } catch (e) { /* octets bruts */ } return okR(u); } return okR(b64(s)); }
  if (c === 'jq') { const e = t.slice(1).find(x => !/^-/.test(x)) || '.', raw = t.some(x => /^-\w*r/.test(x)), s = inp != null ? inp : text(args[1]); if (s == null || !s.trim()) return okR(); let v; try { v = JSON.parse(s); } catch (x) { return koR('jq: parse error: Invalid numeric literal at line 1, column 5', 5); } try { return okR(jqRun(e, v).map(x => raw && typeof x === 'string' ? x : JSON.stringify(x, null, t.includes('-c') ? 0 : 2)).join('\n')); } catch (x) { return koR(/syntax/.test(x.message) ? `jq: error: syntax error, unexpected INVALID_CHARACTER\n${e}\njq: 1 compile error` : `jq: error (at <stdin>:0): ${x.message}`, 5); } }
  if (c === 'openssl') { if (t[1] === 'rand') return okR(X.hex('rnd' + L.t + L.ev.length, 2 * (+t[t.length - 1] || 32))); return koR('openssl: seule la commande « openssl rand -hex N » est disponible ici'); }
  if (c === 'ping' || c === 'nc') {
    const a = args[0], port = c === 'nc' ? +args[1] : 0, ip = HOSTN[a] ? HOSTN[a].ip : a, d = X.hostOf(L, a) || X.hostOf(L, ip); if (!a || (c === 'nc' && !port)) return koR(c === 'nc' ? 'usage: nc -zv ADRESSE PORT' : 'ping: usage error: Destination address required'); if (!d) return koR(c === 'nc' ? `nc: connect to ${a} port ${port} (tcp) failed: Connection timed out` : `ping: ${a}: Name or service not known`); const D = L.D[d], r = X.conn(L, S.rn, d, c === 'nc' ? 'tcp' : 'icmp', port); X.ev(L, 'test', { s: S.rn, d, pr: c === 'nc' ? 'tcp' : 'icmp', dp: port, ok: r.ok, why: r.why });
    if (c === 'nc') return r.ok ? okR(`Connection to ${a} (${D.ip}) ${port} port [tcp/*] succeeded!`) : koR(`nc: connect to ${a} (${D.ip}) port ${port} (tcp) failed: ${r.why === 'closed' ? 'Connection refused' : 'Connection timed out'}`); const n = Math.min(10, +(t[t.indexOf('-c') + 1]) || 3), o = [`PING ${a} (${D.ip}) 56(84) bytes of data.`]; if (r.ok) for (let i = 1; i <= n; i++) o.push(`64 bytes from ${D.ip}: icmp_seq=${i} ttl=62 time=${(0.5 + (X.hash(D.ip + i) % 40) / 100).toFixed(2)} ms`); return { out: o.concat('', `--- ${a} ping statistics ---`, `${n} packets transmitted, ${r.ok ? n : 0} received, ${r.ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001}ms`).join('\n'), code: r.ok ? 0 : 1 };
  }
  if (c === 'tcpdump') {
    const i = t.indexOf('-i'), n = Math.min(8, +(t[t.indexOf('-c') + 1]) || 4), tm = k => new Date(X.nowMs(L) + k * 11).toISOString().slice(11, 23) + '421'; if (H.tap != null && (i < 0 || t[i + 1] === 'eth1')) { const l = L.c.link[H.tap], o = ['listening on eth1, link-type EN10MB (Ethernet), snapshot length 262144 bytes']; const enc = l.sec && l.sec.ok && !/no-encap|null|gmac/.test(l.sec.cipher), au = l.sec && l.sec.ok && l.sec.cipher === 'gmac'; X.ev(L, 'tap', { enc, fwd: l.fwd }); if (!l.phy) return okR(o.concat('0 packets captured').join('\n'));
      const mk = l.sec && l.sec.k === 'mka', f = Object.values(L.D).filter(x => x.kind === 'host' && x.svc.length)[0]; for (let k = 0; k < n; k++) o.push(!l.fwd ? (mk ? `${tm(k)} EAPOL-MKA (5), length 96` : `${tm(k)} STP 802.1w, Rapid STP, Flags [Learn, Forward], length 42`) : enc ? `${tm(k)} MACsec, an 0, pn ${4100 + k + Math.floor(L.t)}, flags [encrypted, changed], sci ${X.sci(L, l.a).replace(/[./]/g, '')}, length ${112 + X.hash('l' + k) % 900}` : `${tm(k)} ${au ? `MACsec, an 0, pn ${4100 + k + Math.floor(L.t)}, flags [none], sci ${X.sci(L, l.a).replace(/[./]/g, '')}, length ${126 + k}: ` : ''}IP ${k % 2 ? '10.10.50.61.8080 > 10.10.60.16.51514' : '10.10.60.16.51514 > 10.10.50.61.8080'}: Flags [P.], length ${98 + k}: HTTP: ${k % 2 ? 'HTTP/1.1 200 OK' : 'POST /vente?carte=4970********1184 HTTP/1.1'}`); return okR(o.concat(`${n} packets captured`).join('\n')); }
    if (S.rn === 'api01' && L.api) { const w = L.api.wire.slice(-1)[0], o = ['listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes']; X.ev(L, 'sniff', { ok: !!w }); return okR(w ? o.concat(`${tm(0)} IP 203.0.113.140.50112 > 203.0.113.18.80: Flags [P.], length 214: HTTP: ${w.m} ${w.p} HTTP/1.1`, `${w.m} ${w.p} HTTP/1.1`, 'Host: api.aurora-sport.fr', ...Object.entries(w.h).map(([k, v]) => `${k}: ${v}`), '', w.b).join('\n') : o.concat('0 packets captured').join('\n')); } return koR(`tcpdump: ${t[i + 1] || 'eth0'}: No such device exists`);
  }
  if (c === 'curl') return curl(S, t.slice(1)); return koR(`-bash: ${c}: command not found`, 127);
}
function curl(S, a) {
  const o = { h: {}, m: null, data: null, url: null }; const V = { '-X': 'm', '--request': 'm', '-u': 'u', '--user': 'u', '-o': 'o', '--output': 'o', '-w': 'w', '--write-out': 'w', '--cacert': 'ca', '-m': 'x', '--max-time': 'x', '-A': 'x' };
  for (let i = 0; i < a.length; i++) { let x = a[i]; if (x === '-H' || x === '--header') { const s = a[++i] || '', k = s.indexOf(':'); if (k > 0) o.h[s.slice(0, k).trim().toLowerCase()] = s.slice(k + 1).trim(); continue; } if (/^(-d|--data|--data-raw|--data-urlencode|--data-binary)$/.test(x)) { const v = a[++i] || ''; o.data = o.data == null ? v : o.data + '&' + v; continue; } if (V[x]) { o[V[x]] = a[++i]; continue; } if (/^-X[A-Z]+$/.test(x)) { o.m = x.slice(2); continue; } if (/^--/.test(x)) { if (x === '--insecure') o.k = true; else if (x === '--silent') o.s = true; else if (x === '--include') o.i = true; else if (x === '--verbose') o.v = true; else if (x === '--head') o.I = true; else if (!/^--(show-error|location|fail|compressed)$/.test(x)) return koR(`curl: option ${x}: is unknown\ncurl: try 'curl --help' for more information`, 2); continue; } if (/^-[a-zA-Z]+$/.test(x)) { const bad = [...x.slice(1)].find(y => !'skiIvSLf'.includes(y)); if (bad) return koR(`curl: option ${x}: is unknown\ncurl: try 'curl --help' for more information`, 2); [...x.slice(1)].forEach(y => { o[y] = true; }); continue; } o.url = x; }
  if (!o.url) return koR('curl: (2) no URL specified', 2); const m = /^(?:(https?):\/\/)?([^/:?]+)(?::(\d+))?([^\s]*)$/.exec(o.url); if (!m) return koR('curl: (3) URL rejected: Malformed input to a URL function', 3); const tls = m[1] === 'https', port = m[3] ? +m[3] : tls ? 443 : 80; let trust = false;
  if (o.ca) { const f = S.L.D[S.rn].files[o.ca.replace(/^(\.\/|~\/)/, '')]; if (f == null) return koR(`curl: (77) error setting certificate file: ${o.ca}`, 77); trust = /Aurora Root CA|BEGIN CERTIFICATE/.test(f); }
  if (o.u) o.h.authorization = 'Basic ' + b64(o.u); if (o.data != null && !o.h['content-type']) o.h['content-type'] = 'application/x-www-form-urlencoded'; const q = { m: (o.m || (o.I ? 'HEAD' : o.data != null ? 'POST' : 'GET')).toUpperCase(), host: m[2], port, path: m[4] || '/', tls, h: o.h, data: o.data, k: o.k, trust }; if (q.m === 'HEAD') q.m = 'GET';
  const r = http(S.L, S.rn, q); if (r.err) return o.s && !o.S ? { out: o.w ? '000' : '', code: r.err } : koR(`curl: (${r.err}) ${r.msg}${r.err === 60 ? '\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the webpage mentioned above.' : ''}`, r.err);
  const CT = r.body ? [['Content-Type', 'application/json; charset=utf-8']] : [], cap = s => s.replace(/(^|-)[a-z]/g, x => x.toUpperCase()), H = [`HTTP/1.1 ${r.code} ${REASON[r.code] || ''}`, ...CT.concat(r.hdr, [['Content-Length', r.body.length]]).map(([k, v]) => `${k}: ${v}`)], out = [];
  if (o.v) out.push(`* Connected to ${q.host} port ${port}`, ...(tls ? ['* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384', o.k ? '*  SSL certificate verify result: self-signed certificate in certificate chain (19), continuing anyway.' : '*  SSL certificate verify ok.'] : []), `> ${o.I ? 'HEAD' : q.m} ${q.path} HTTP/1.1`, `> Host: ${q.host}`, ...Object.entries(q.h).map(([k, v]) => `> ${cap(k)}: ${v}`), '>', ...H.map(x => '< ' + x), '<'); if (o.i || o.I) out.push(...H, ''); if (!o.I && !o.o) out.push(r.body); if (o.o && o.o !== '/dev/null') S.L.D[S.rn].files[o.o] = r.body;
  let s = out.join('\n'); if (o.w) s += o.w.replace(/%\{(http_code|response_code)\}/g, r.code).replace(/\\n/g, '\n'); return { out: s, code: 0 };
}

// ================================================================ adaptateur commun aux terminaux
const session = (L, n) => X.isDev(L.D[n]) ? iosSession(L, n) : hostSession(L, n);
const prompt = S => S.kind === 'ios' ? iosPrompt(S) : `quentin@${S.rn}:~$ `;
const exec = (S, l) => { if (S.kind === 'ios') return iosExec(S, l); const r = run(S, String(l || '')); return r.clear ? { clear: true } : { out: r.out.replace(/\n+$/, '') }; };
function complete(S, l) {
  if (S.kind === 'ios') return iosComplete(S, l); if (/\s$/.test(l) || !l.trim()) return null; const w = l.split(/[\s|(]+/).pop(), head = l.slice(0, l.length - w.length), first = !head.trim() || /[|(]\s*$/.test(head); if (!w) return null; const o = (first ? HCMD : Object.keys(S.L.D[S.rn].files).concat(['https://catc01.aurora.local/', 'https://ise01.aurora.local/', 'https://api.aurora-sport.fr/', 'https://auth.aurora-sport.fr/', 'http://localhost:8001/', '/dev/null', '--cacert'])).filter(x => x.startsWith(w)); if (o.length === 1) return head + o[0] + (/\/$/.test(o[0]) ? '' : ' '); if (o.length > 1) { const c = common(o); if (c.length > w.length) return head + c; } return null;
}
const help = (S, l) => S.kind === 'ios' ? iosHelp(S, l) : '';
function classify(t) {
  if (/^\w{3} +\d+ [\d:.]+: %(MKA-4|LINEPROTO.*down|TCP-6|CTS-3|LINK.*down)/.test(t)) return 'err'; if (/^\w{3} +\d+ [\d:.]+: %/.test(t)) return 'log';
  if (/^!{5}$|100 percent|succeeded!$|^<? ?HTTP\/1\.1 2|, 0% packet loss|^Status: SECURED|Conn status +: On|Current state = COMPLETE/.test(t)) return 'okk'; if (/^\.{5}$|0 percent|100% packet loss|^curl: |failed: |^<? ?HTTP\/1\.1 [45]|INITIALIZING|Conn status +: (Off|Pending)|Last status = Failed|SAP Status: +FAILED|command not found|: No such/.test(t)) return 'err'; return null;
}

// ================================================================ onglets et topologie
const lit = l => !l.phy ? 'down' : !l.fwd ? 'stuck' : 'full';
function sub(L, n) {
  const d = L.D[n], v = L.spec.view; if (!d) return ''; if (d.kind === 'host') { if (/tag/.test(v) && d.sw && L.D[d.sw]) { const g = X.sgtOf(L, d.sw, d.ip); return `${d.ip} · ${g ? 'SGT ' + g : 'sans SGT'}`; } return d.ip; }
  const o = []; if (/tag/.test(v)) o.push(/sec/.test(v) ? (d.enf && d.enfV.length ? 'SGACL' : 'sans SGACL') : d.enf && d.enfV.length ? 'SGACL actives' : 'SGACL inactives'); if (/sxp/.test(v) && d.sxp.peers.length) { const c = L.c.sxp.filter(x => x.n === n); o.push(`SXP ${c.filter(x => x.st === 'On').length}/${c.length}`); } if (/sec/.test(v)) { const l = L.c.link.filter(x => [x.a.d, x.b.d].includes(n)), k = l.filter(x => x.sec && x.sec.ok).length; o.push(`MACsec ${k}/${l.length}`); } return o.join(' · ') || X.loIp(d) || '';
}
function tabInfo(L, n) { const d = L.D[n], v = L.spec.view; if (!X.isDev(d)) return { ok: true, label: sub(L, n) }; let ok = L.c.link.filter(l => [l.a.d, l.b.d].includes(n)).every(l => l.fwd); if (/tag/.test(v)) ok = ok && d.enf; if (/sxp/.test(v)) ok = ok && L.c.sxp.filter(x => x.n === n).every(x => x.st === 'On'); return { ok, label: sub(L, n) }; }
const legend = '<span class="full">lien actif</span><span class="down">interface coupée</span><span class="stuck">câblé, mais rien ne passe</span>';
const swIcon = (x, y) => `<g class="xsc-swi"><rect x="${x - 30}" y="${y - 14}" width="60" height="28" rx="6"/><path d="M${x - 18},${y - 4}h30l-5,-4M${x + 18},${y + 5}h-30l5,4"/></g>`;
const hostIcon = (x, y, c) => `<g class="xsc-hst ${c || ''}"><rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y + 10}v5"/></g>`;
const srvIcon = (x, y, c) => `<g class="xsc-hst ${c || ''}"><rect x="${x - 15}" y="${y - 16}" width="30" height="32" rx="3"/><path d="M${x - 9},${y - 7}h18M${x - 9},${y + 1}h18M${x - 9},${y + 9}h9"/></g>`;
const isSrv = n => /^(srv|api|ise|catc|fw)/.test(n);
function drawTopo(svg, lab, L, sel, RT, esc) {
  esc = esc || esc0; const VB = '0 0 760 340'; if (svg.getAttribute && svg.getAttribute('viewBox') !== VB) svg.setAttribute('viewBox', VB); const P = lab.pos || {}; let s = '', lb = '';
  const tag = (x, y, t, c) => { const w = t.length * 6.7 / 2 + 5; lb += `<rect x="${(x - w).toFixed(1)}" y="${(y - 11).toFixed(1)}" width="${(2 * w).toFixed(1)}" height="16" rx="4" class="xsc-tbg ${c ? c + '-b' : ''}"/><text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="tif ${c || ''}">${esc(t)}</text>`; };
  for (const l of L.c.link) {
    if (!P[l.a.d] || !P[l.b.d]) continue; const [x1, y1] = P[l.a.d], [x2, y2] = P[l.b.d], len = Math.hypot(x2 - x1, y2 - y1) || 1, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, ok = l.sec && l.sec.ok; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${lit(l)} ${ok ? 'xsc-crypt' : ''}"/>`;
    [[l.a, x1, y1, 1], [l.b, x2, y2, -1]].forEach(([e, x, y, k]) => { const dy = Math.abs(y2 - y1) > 40, dd = dy ? ((y2 - y1) * k > 0 ? 70 : 36) : 62; tag(x + (x2 - x1) / len * dd * k, y + (y2 - y1) / len * dd * k + (dy ? 4 : -8), e.i); }); const b = [l.wan ? 'opérateur' : '', l.tag ? 'SGT' : '', l.sec ? (ok ? (l.sec.k === 'sap' ? 'SAP ' + l.sec.cipher : 'MACsec') : 'MACsec en échec') : ''].filter(Boolean).join(' + '); const dyb = Math.abs(y2 - y1) > 40; if (b) tag(mx + (dyb ? b.length * 3.4 + 14 : 0), my + (dyb ? 22 : -26), b, l.sec && !ok ? 'xsc-bad' : ok || l.tag ? 'xsc-good' : '');
  }
  for (const h of Object.values(L.D)) if (h.kind === 'host' && P[h.name] && P[h.sw]) { const [x1, y1] = P[h.name], [x2, y2] = P[h.sw]; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${h.off ? 'down' : 'full'} xsc-edge"/>`; }
  for (const [n, sw] of Object.entries(lab.deco || {})) if (P[n] && P[sw]) s += `<line x1="${P[n][0]}" y1="${P[n][1]}" x2="${P[sw][0]}" y2="${P[sw][1]}" class="lk full xsc-edge"/>`; s += lb;
  for (const [n, [x, y]] of Object.entries(P)) {
    const d = L.D[n], sw = X.isDev(d), term = !!(lab.routers || {})[n], t2 = d ? sub(L, n) : (lab.notes || {})[n] || '', w = Math.max(n.length * 8.4, t2.length * 6.5) / 2 + 4, dy = sw ? 22 : 18;
    s += `<g class="tnode ${sel === n ? 'sel' : ''} ${term ? '' : 'xsc-passive'}" ${term ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}, ${esc(t2)}"` : ''}><circle cx="${x}" cy="${y + 6}" r="${sw ? 36 : 26}" fill="transparent"/><rect x="${x - w}" y="${y + dy}" width="${2 * w}" height="${t2 ? 30 : 16}" rx="4" class="xsc-tbg"/>${sw ? swIcon(x, y) : (isSrv(n) ? srvIcon : hostIcon)(x, y, d && (d.off || d.cls === 'Prestataires') ? 'bad' : '')}<text x="${x}" y="${y + dy + 13}" class="tnm ${sw ? '' : 'sm'}">${esc(n)}</text><text x="${x}" y="${y + dy + 26}" class="trid">${esc(t2)}</text></g>`;
  } svg.innerHTML = s;
}
// joue des lignes sur un terminal et rend les sorties (solutions des missions, leçons)
X.play = (L, n, txt) => { const S = session(L, n), o = []; for (const l of String(txt).split('\n')) o.push(exec(S, l).out || ''); return o; };
Object.assign(X, { iosSession, iosExec, http, jwt, jwtRead, b64, unb64, ROLES });
Object.assign(X.api, { http: (L, from, q) => http(X.fork(L), from, Object.assign({ m: 'GET', port: q.tls === false ? 80 : 443, tls: true, h: {}, data: null, trust: true }, q)), play: X.play });
const consoles = L => X.consoles ? X.consoles(L) : [];
G.ENGINE = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api, session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo, consoles };
X.E = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

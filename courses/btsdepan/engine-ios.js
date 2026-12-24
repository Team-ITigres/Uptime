/* Uptime · Dépanner (BTS SIO SISR) — terminal des équipements Cisco (IOS XE 17.12) : analyse des commandes, modes, configuration,
   sorties « show », ping et traceroute, aide « ? » et complétion. L'analyseur vient du cours « btsroutage » ; les commandes portent sur
   trois commutateurs et un routeur dont le modèle est dans sim-ios.js. */
(function (G) {
'use strict';
const X = G.BDP, N = X.net;
const { ip2n, n2ip, isMask, maskOf, netOf, same, normIf, longIf, cdpIf, ifSort, pad, lpad, lenOf, hash, base, peer, ifUp, portUp, isTrunk, carries, emit, macDot, macAdd, PORTN, portNum, fmtVlans, parseVlans } = N;
const { ev } = X; const { fmt, MON, DAY, loc, p2 } = X._;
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
  if (e.t === 'kw') { const w = e.w.toLowerCase(); return w.startsWith(l) ? { lit: e.w, ex: w === l } : null; }
  if (e.t === 'alt') { const c = e.o.filter(x => x.startsWith(l)); if (!c.length) return null; const ex = c.find(x => x === l); return { lits: ex ? [ex] : c, ex: !!ex, v: ex || c[0] }; }
  if (e.t === 'num') return /^\d+$/.test(tk) && +tk >= e.lo && +tk <= e.hi ? { v: +tk } : null;
  if (e.t === 'IP') { const v = ip2n(tk); return v == null ? null : { v }; }
  if (e.t === 'PORT') return /^\d+$/.test(tk) && +tk < 65536 ? { v: +tk } : PORTN[l] != null ? { v: l } : null;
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
const PM = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', sub: '(config-subif)#', vlan: '(config-vlan)#', std: '(config-std-nacl)#', ext: '(config-ext-nacl)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const DV = S => S.L.N.D[S.rn], IFC = S => DV(S).ifs[S.ifn];
const INC = '% Incomplete command.\n', INV = { inv: 1 };
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, name: rn, kind: 'ios', mode: 'exec', ifn: null, x: null, pending: null, hist: [] }; }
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
function acl(S, name, std, neg) { const d = DV(S); name = String(name); if (neg) { delete d.acl[name]; return ''; } const o = d.acl[name]; if (o && o.std !== std) return '% A named access list with this name already exists'; d.acl[name] ||= { std, ent: [] }; S.mode = std ? 'std' : 'ext'; S.x = name; return ''; }
const aArg = (a, k) => a[k + 'h'] != null ? [a[k + 'h'], 0] : a[k] != null ? [netOf(a[k], ~(a[k + 'w'] || 0) >>> 0), a[k + 'w'] || 0] : 'any';
function putAce(d, name, std, a, neg) {
  const l = d.acl[name] ||= { std, ent: [] }, e = a.rem != null ? { rem: a.rem } : { act: a.act, s: aArg(a, 's') }; if (!std && !e.rem) Object.assign(e, { pr: String(a.pr), d: aArg(a, 'd'), sp: a.sp, dp: a.dp, est: !!a.est, ic: a.ic, log: !!a.log });
  const eq = x => JSON.stringify([x.rem, x.act, x.pr, x.s, x.d, x.sp, x.dp, !!x.est, x.ic]) === JSON.stringify([e.rem, e.act, e.pr, e.s, e.d, e.sp, e.dp, !!e.est, e.ic]);
  if (neg) { l.ent = l.ent.filter(x => a.seq != null && !a.act ? x.seq !== a.seq : !eq(x)); return ''; } const dup = l.ent.find(eq); if (dup) return a.seq != null && a.seq !== dup.seq ? `%Duplicate ${e.act || 'remark'} statement ignored.` : ''; if (a.seq != null && l.ent.some(x => x.seq === a.seq)) return '% Duplicate sequence number';
  e.seq = a.seq != null ? a.seq : (l.ent.length ? Math.max(...l.ent.map(x => x.seq)) + 10 : 10); l.ent.push(e); l.ent.sort((x, y) => x.seq - y.seq); return '';
}
const ACE = p => (S, a, neg) => putAce(DV(S), S.x, p, a, neg);
// ================================================================ exécution d'une ligne
function ansOf(S, r) { if (r && r.ask) { S.pending = r.then; return { out: '', ask: r.ask }; } return { out: r || '' }; }
function iosExec(S, line) {
  const L = S.L; line = String(line || '');
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); return ansOf(S, o); }
  const [cmd, ...ps] = /^\s*(do\s+)?sh/i.test(line) ? line.split('|') : [line]; let t = tokenize(cmd); if (!t.length || t[0][0] === '!') return { out: '' }; const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = [S.mode, S.ifn, S.x]; S.mode = 'priv'; const r = iosExec(S, line.replace(/^\s*do\s+/i, '')); if (S.mode === 'priv') [S.mode, S.ifn, S.x] = sv; return r; }
  let neg = false, off = 0; if (t[0].toLowerCase() === 'no' && (isCfg(mode) || (t[1] && /^deb/i.test(t[1])))) { neg = true; t = t.slice(1); off = 1; if (!t.length) return { out: INC }; }
  if (/^un(d|de|deb|debu|debug)$/i.test(t[0]) && t.length > 1 && !/^al/i.test(t[1])) { neg = true; t = ['debug', ...t.slice(1)]; }
  let m = match(list(mode), t, neg);
  if (m.err && isCfg(mode) && mode !== 'conf') { const r = match(list('conf'), t, neg); if (!r.err) { S.mode = 'conf'; S.ifn = S.x = null; m = r; } else if (m.err === 'inv' && (r.err !== 'inv' || (r.pos || 0) > (m.pos || 0))) m = r; }
  if (m.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (m.err === 'inc') return { out: INC }; if (m.err) return { out: caret(S, cmd, m.pos + off) };
  const av = isCfg(mode) && !L.N.quiet ? N.upMap(L) : null;
  let o = m.c.f(S, m.a, neg), ask = null;
  if (o === INV) o = caret(S, cmd, Math.min(t.length - 1, 1) + off); else if (o && o.ask) { ask = o.ask; S.pending = o.then; o = ''; }
  if (ps.length && o) o = pipes(o, ps);
  if (av) N.suivi(L, av);
  return ask ? { out: o || '', ask } : { out: o || '' };
}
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
// une liste de commandes par sorte d'équipement ; KIND est fixé à l'entrée de chaque appel (fonctions en fin de fichier)
let KIND = 'sw'; const CMS = {};
const list = m => (CMS[KIND] ||= build(KIND))[m] || [];
const DESC = { show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', exit: 'Exit from the current mode', end: 'Exit from configure mode', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', write: 'Write running configuration to memory', copy: 'Copy from one file to another', logout: 'Exit from the EXEC',
  interface: 'Select an interface to configure', interfaces: 'Interface status and configuration', hostname: 'Set system\'s network name', ip: 'Global IP configuration subcommands', vlan: 'VLAN commands', name: 'Ascii name of the VLAN', switchport: 'Set switching mode characteristics', access: 'Set access mode characteristics of the interface', trunk: 'Set trunking characteristics of the interface', mode: 'Set trunking mode of the interface', allowed: 'Set allowed VLAN characteristics', add: 'add VLANs to the current list', remove: 'remove VLANs from the current list', native: 'Set trunking native characteristics',
  mac: 'MAC configuration', 'address-table': 'MAC forwarding table', address: 'Address', dynamic: 'dynamic entry type', status: 'Show interface line status', counters: 'Show interface counters', errors: 'Show interface error counters', cdp: 'CDP information', neighbors: 'CDP neighbor entries', logging: 'Show the contents of logging buffers', clock: 'Display the system clock', version: 'System hardware and software status', arp: 'ARP table', brief: 'Brief summary of status and configuration', description: 'Interface specific description', 'access-list': 'Add an access list entry', 'access-group': 'Specify access control for packets', 'access-lists': 'List access lists', shutdown: 'Shutdown the selected interface', route: 'Establish static routes', 'helper-address': 'Specify a destination address for UDP broadcasts', encapsulation: 'Set encapsulation type for an interface', dot1Q: 'IEEE 802.1Q Virtual LAN',
  permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', any: 'Any host', host: 'A single host', eq: 'Match only packets on a given port number', established: 'Match established connections', log: 'Log matches against this entry', standard: 'Standard Access List', extended: 'Extended Access List', tcp: 'Transmission Control Protocol', udp: 'User Datagram Protocol', icmp: 'Internet Control Message Protocol', in: 'inbound packets', out: 'outbound packets', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', 'spanning-tree': 'Spanning Tree Subsystem', nat: 'NAT configuration commands' };

// ================================================================ états et sorties « show »
const vlTxt = (D, i) => isTrunk(i) ? 'trunk' : String(i.acc);
function etat(L, D, n) { // [état court, interface, protocole]
  const i = D.ifs[n]; if (i.shut || (n.includes('.') && D.ifs[base(n)].shut)) return ['disabled', 'administratively down', 'down']; if (i.err) return ['err-disabled', 'down', 'down'];
  if (n.startsWith('Vl')) return ifUp(L, D.name, n) ? ['connected', 'up', 'up'] : ['notconnect', 'up', 'down']; if (!ifUp(L, D.name, n)) return ['notconnect', 'down', 'down'];
  return D.kind === 'sw' && !isTrunk(i) && !D.vlans[i.acc] ? ['inactive', 'up', 'up'] : ['connected', 'up', 'up'];
}
const phys = D => Object.keys(D.ifs).filter(n => n.startsWith('Gi') && !n.includes('.')).sort(ifSort);
const swOnly = f => (L, D, a, S) => D.kind === 'sw' ? f(L, D, a, S) : INV;
const showStatus = (L, D) => ['', 'Port         Name               Status       Vlan       Duplex  Speed Type'].concat(phys(D).map(n => { const i = D.ifs[n], [s] = etat(L, D, n), up = s === 'connected' || s === 'inactive'; return `${pad(n, 12)} ${pad(i.desc.slice(0, 18), 18)} ${pad(s, 12)} ${pad(vlTxt(D, i), 10)} ${lpad(up ? 'a-full' : 'auto', 6)} ${lpad(up ? 'a-1000' : 'auto', 6)} 10/100/1000BaseTX`; })).join('\n');
const showErrDis = (L, D) => ['', 'Port         Name               Status       Reason               Err-disabled Vlans'].concat(phys(D).filter(n => D.ifs[n].err).map(n => `${pad(n, 12)} ${pad(D.ifs[n].desc.slice(0, 18), 18)} err-disabled ${D.ifs[n].err}`)).join('\n');
function showVlan(L, D) {
  const o = ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'];
  for (const v of Object.keys(D.vlans).map(Number).sort((a, b) => a - b)) { const ps = phys(D).filter(p => !(isTrunk(D.ifs[p]) && portUp(L, D.name, p)) && D.ifs[p].acc === v), r = []; for (let k = 0; k < ps.length; k += 4) r.push(ps.slice(k, k + 4).join(', ')); o.push(`${pad(v, 4)} ${pad(D.vlans[v], 32)} ${pad('active', 9)} ${r[0] || ''}`.trimEnd()); r.slice(1).forEach(x => o.push(' '.repeat(48) + x)); }
  for (const [v, n] of [[1002, 'fddi-default'], [1003, 'token-ring-default'], [1004, 'fddinet-default'], [1005, 'trnet-default']]) o.push(`${v} ${pad(n, 32)} act/unsup`); return o.join('\n');
}
function showTrunk(L, D) {
  const T = phys(D).filter(p => isTrunk(D.ifs[p]) && portUp(L, D.name, p)); if (!T.length) return ''; const act = p => Object.keys(D.vlans).map(Number).filter(v => carries(D, p, v)), al = p => D.ifs[p].allowed ? fmtVlans(D.ifs[p].allowed) : '1-4094';
  return ['', 'Port        Mode             Encapsulation  Status        Native vlan', ...T.map(p => `${pad(p, 11)} ${pad('on', 16)} 802.1q         trunking      ${D.ifs[p].native}`), '', 'Port        Vlans allowed on trunk', ...T.map(p => `${pad(p, 11)} ${al(p)}`), '', 'Port        Vlans allowed and active in management domain', ...T.map(p => `${pad(p, 11)} ${fmtVlans(act(p))}`), '', 'Port        Vlans in spanning tree forwarding state and not pruned', ...T.map(p => `${pad(p, 11)} ${fmtVlans(act(p))}`)].join('\n');
}
// table MAC : pour chaque VLAN, ce qui se trouve derrière chaque port
function macs(L, D) {
  const R = []; for (const v of Object.keys(D.vlans).map(Number)) for (const p of phys(D)) { if (!portUp(L, D.name, p) || !carries(D, p, v)) continue; const o = peer(L, D.name, p), P = L.N.D[o[0]]; let E = []; if (!P) { const h = X.devOf(L, o[0]); if (h && (!isTrunk(D.ifs[p]) || D.ifs[p].native === v)) E = [{ k: 'host', h }]; } else if (P.kind === 'sw') { if (carries(P, o[1], v)) E = N.flood(L, o[0], v, o[1], [], new Set([D.name])); } else E = Object.keys(P.ifs).filter(n => P.ifs[n].v === v && ifUp(L, P.name, n)).map(() => ({ k: 'rt', mac: macAdd(P.mac, 1) }));
    for (const e of E) { const mac = N.macOf(e); if (!R.some(r => r.v === v && r.mac === mac)) R.push({ v, mac, p }); } }
  return R.sort((a, b) => a.v - b.v || (a.mac < b.mac ? -1 : 1));
}
function showMac(L, D, a) { let R = macs(L, D); if (a.mac) R = R.filter(r => r.mac === macDot(a.mac)); if (a.i) R = R.filter(r => r.p === a.i); if (a.v) R = R.filter(r => r.v === a.v); return ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----', ...R.map(r => `${lpad(r.v, 4)}    ${r.mac}    DYNAMIC     ${r.p}`), `Total Mac Addresses for this criterion: ${R.length}`].join('\n'); }
function showInt(L, D, n) {
  const i = D.ifs[n], [s, l1, l2] = etat(L, D, n), up = l2 === 'up', sw = D.kind === 'sw', k = hash(D.name + n) % 9000, pk = up ? 1840000 + k * 311 : 0, mac = macAdd(D.mac, 1 + (+(/(\d+)$/.exec(base(n)) || [0, 0])[1]));
  const o = [`${longIf(n)} is ${l1}, line protocol is ${l2} ${sw && !n.startsWith('Vl') ? `(${s === 'inactive' ? 'connected' : s})` : ''}`.trimEnd() + ' ', `  Hardware is ${n.startsWith('Vl') ? 'Ethernet SVI' : sw ? 'Gigabit Ethernet' : D.model}, address is ${mac} (bia ${mac})`]; if (i.desc) o.push('  Description: ' + i.desc); if (i.ip != null) o.push(`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`);
  o.push('  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec, ', '     reliability 255/255, txload 1/255, rxload 1/255', i.v ? `  Encapsulation 802.1Q Virtual LAN, Vlan ID  ${i.v}.` : '  Encapsulation ARPA, loopback not set'); if (!n.includes('.') && !n.startsWith('Vl')) o.push('  Keepalive set (10 sec)', up ? '  Full-duplex, 1000Mb/s, media type is ' + (n === 'Gi0/0/1' ? 'LX' : '10/100/1000BaseTX') : '  Auto-duplex, Auto-speed, media type is 10/100/1000BaseTX');
  const mute = n === 'Gi0/0/1' && L.N.wan !== 'ok'; return o.concat('  ARP type: ARPA, ARP Timeout 04:00:00', `  Last input ${mute ? (L.N.wanDepuis || '00:21:07') : up ? '00:00:00' : 'never'}, output ${up ? '00:00:00' : 'never'}, output hang never`, '  Last clearing of "show interface" counters never', `  5 minute input rate ${up && !mute ? 18000 + k * 7 : 0} bits/sec, ${up && !mute ? 12 + k % 40 : 0} packets/sec`, `  5 minute output rate ${up ? 21000 + k * 9 : 0} bits/sec, ${up ? 14 + k % 40 : 0} packets/sec`, `     ${pk} packets input, ${pk * 287} bytes, 0 no buffer`, '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored', `     ${Math.round(pk * 1.2)} packets output, ${Math.round(pk * 1.2) * 301} bytes, 0 underruns`, '     0 output errors, 0 collisions, 1 interface resets').join('\n');
}
const showErrs = (L, D) => ['', 'Port        Align-Err     FCS-Err    Xmit-Err     Rcv-Err  UnderSize  OutDiscards'].concat(phys(D).map(n => `${pad(n, 10)}${[0, 0, 0, 0, 0, 0].map((x, k) => lpad(x, k === 0 ? 11 : k === 4 ? 11 : k === 5 ? 13 : 12)).join('')}`)).join('\n');
const showBrief = (L, D) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(D.ifs).sort(ifSort).map(n => { const i = D.ifs[n], s = etat(L, D, n); return `${pad(n.includes('.') ? n : longIf(n), 23)}${pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16)}YES ${pad(i.ip != null ? 'NVRAM' : 'unset', 7)}${pad(s[1], 22)}${s[2]}`; })).join('\n');
const showDesc = (L, D) => ['Interface                      Status         Protocol Description'].concat(Object.keys(D.ifs).sort(ifSort).map(n => { const s = etat(L, D, n); return `${pad(n, 31)}${pad(s[1] === 'administratively down' ? 'admin down' : s[1], 15)}${pad(s[2], 9)}${D.ifs[n].desc}`.trimEnd(); })).join('\n');
const showIpInt = (L, D, n) => { const i = D.ifs[n], s = etat(L, D, n), o = [`${longIf(n)} is ${s[1]}, line protocol is ${s[2]}`]; if (i.ip == null) return o.concat('  Internet protocol processing disabled').join('\n'); return o.concat(`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`, '  Broadcast address is 255.255.255.255', '  Address determined by non-volatile memory', '  MTU is 1500 bytes', `  Helper address is ${(i.helper || []).join(', ') || 'not set'}`, '  Directed broadcast forwarding is disabled', `  Outgoing access list is ${i.agOut || 'not set'}`, `  Inbound  access list is ${i.agIn || 'not set'}`, '  Proxy ARP is enabled', '  ICMP unreachables are always sent').join('\n'); };
const CODES = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2', '       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP', '       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2', '       ia - IS-IS inter area, * - candidate default, U - per-user static route', ''];
function showRoute(L, D) {
  const R = N.routes(L, D), df = R.find(r => r.m === 0), o = [...CODES, df ? `Gateway of last resort is ${n2ip(df.nh)} to network 0.0.0.0` : 'Gateway of last resort is not set', '']; if (df) o.push(`S*    0.0.0.0/0 [${df.ad}/0] via ${n2ip(df.nh)}`); const by = {}; for (const r of R) if (r.m) { const c = r.p >>> 24 < 128 ? 8 : r.p >>> 24 < 192 ? 16 : 24, k = netOf(r.p, maskOf(c)) + '/' + c; (by[k] ||= []).push(r); }
  for (const k of Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b))) { const l = by[k].sort((a, b) => a.p - b.p || lenOf(a.m) - lenOf(b.m)), [p, c] = k.split('/'); o.push(`      ${n2ip(+p)}/${c} is variably subnetted, ${l.length} subnets, ${new Set(l.map(r => r.m)).size} masks`); for (const r of l) o.push(`${pad(r.code, 9)}${n2ip(r.p)}/${lenOf(r.m)} ${r.nh != null ? `[${r.ad}/0] via ${n2ip(r.nh)}` : `is directly connected, ${longIf(r.ifn)}`}`); } return o.join('\n');
}
function showArp(L, D) {
  const o = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'], add = (ip, age, mac, n) => o.push(`Internet  ${pad(ip, 17)}${lpad(age, 8)}   ${mac}  ARPA   ${longIf(n)}`);
  for (const n of Object.keys(D.ifs).sort(ifSort)) { const i = D.ifs[n]; if (i.ip == null || !ifUp(L, D.name, n)) continue; add(n2ip(i.ip), '-', macAdd(D.mac, D.kind === 'rt' ? 1 : 0x40 + (+n.replace(/\D/g, '') % 64)), n); const E = D.kind === 'rt' ? N.segRt(L, D.name, n) : N.flood(L, D.name, +n.slice(2), null, [], new Set()).filter(e => e.d !== D.name); for (const e of E) { const ip = N.ipOf(L, e); if (ip && ip !== n2ip(i.ip) && same(ip2n(ip), i.ip, i.mask)) add(ip, 1 + hash(D.name + ip) % 40, N.macOf(e), n); } if (n === 'Gi0/0/1') add(N.FAI, L.N.wan === 'ok' ? 3 : 0, L.N.wan === 'ok' ? '00a7.4205.1c10' : 'Incomplete    ', n); }
  return o.join('\n');
}
function showCdp(L, D) { const o = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone, ', '                  D - Remote, C - CVTA, M - Two-port Mac Relay ', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID']; let k = 0; for (const p of phys(D)) { const q = peer(L, D.name, p), P = q && L.N.D[q[0]]; if (!P || !portUp(L, D.name, p)) continue; k++; o.push(`${pad(P.host, 17)}${pad(cdpIf(p), 18)}${pad(120 + hash(D.name + p) % 58, 11)}${lpad(P.kind === 'rt' ? 'R S I' : 'S I', 9)}   ${pad(P.model.split('-').slice(0, 2).join('-').slice(0, 9), 10)}${cdpIf(q[1])}`); } return o.concat('', `Total cdp entries displayed : ${k}`).join('\n'); }
const adTxt = a => a === 'any' ? 'any' : a[1] === 0 ? 'host ' + n2ip(a[0]) : n2ip(a[0]) + ' ' + n2ip(a[1]);
const PNAME = { tcp: { 80: 'www', 53: 'domain', 25: 'smtp', 23: 'telnet', 21: 'ftp' }, udp: { 53: 'domain', 67: 'bootps', 68: 'bootpc', 123: 'ntp', 161: 'snmp', 514: 'syslog' } }, pTxt = (pr, v) => ' eq ' + ((PNAME[pr] || {})[portNum(v)] || v);
const aceTxt = (e, std, show) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act} ${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : show ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : adTxt(e.s)}` : `${e.act} ${e.pr} ${adTxt(e.s)}${e.sp != null ? pTxt(e.pr, e.sp) : ''} ${adTxt(e.d)}${e.dp != null ? pTxt(e.pr, e.dp) : ''}${e.ic ? ' ' + e.ic : ''}${e.est ? ' established' : ''}${e.log ? ' log' : ''}`;
const showAcl = (D, only) => Object.entries(D.acl).filter(([n]) => !only || n === only).map(([n, a]) => [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, a.std, true)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`)).join('\n')).join('\n');
const showLog = D => ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', '    Console logging: disabled', `    Monitor logging: level debugging, ${D.log.length} messages logged`, `    Buffer logging:  level debugging, ${D.log.length} messages logged`, '', 'Log Buffer (102400 bytes):', ''].concat(D.log).join('\n');
const showVersion = D => D.kind === 'rt' ? ['Cisco IOS XE Software, Version 17.12.04', 'Cisco IOS Software [Dublin], c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc3)', '', `${D.host} uptime is 11 weeks, 3 days, 2 hours, 40 minutes`, 'System returned to ROM by Reload Command', '', `cisco ${D.model} (1RU) processor with 3758592K/6147K bytes of memory.`, `Processor board ID ${N.HW[D.name].sn}`, '4 Gigabit Ethernet interfaces', '', 'Configuration register is 0x2102'].join('\n')
  : ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], Catalyst L3 Switch Software (${/9200/.test(D.model) ? 'CAT9K_LITE_IOSXE' : 'CAT9K_IOSXE'}), Version 17.12.4, RELEASE SOFTWARE (fc3)`, '', `${D.host} uptime is 11 weeks, 3 days, 2 hours, 36 minutes`, 'System returned to ROM by Reload Command', '', `Model Number                       : ${D.model}`, `System Serial Number               : ${N.HW[D.name].sn}`, '', 'Configuration register is 0x102'].join('\n');

// ================================================================ configuration en texte
function runIf(D, n) {
  const i = D.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc);
  if (D.kind === 'sw' && !n.startsWith('Vl')) { if (i.acc !== 1) o.push(' switchport access vlan ' + i.acc); if (i.native !== 1) o.push(' switchport trunk native vlan ' + i.native); if (i.allowed) o.push(' switchport trunk allowed vlan ' + fmtVlans(i.allowed)); if (i.mode !== 'dyn') o.push(' switchport mode ' + i.mode); if (i.shut) o.push(' shutdown'); if (i.pf) o.push(' spanning-tree portfast'); if (i.bg) o.push(' spanning-tree bpduguard enable'); return o.join('\n'); }
  if (i.v) o.push(' encapsulation dot1Q ' + i.v); o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); for (const h of i.helper || []) o.push(' ip helper-address ' + h); if (i.nat) o.push(' ip nat ' + i.nat); if (i.agIn) o.push(` ip access-group ${i.agIn} in`); if (i.agOut) o.push(` ip access-group ${i.agOut} out`); if (i.shut) o.push(' shutdown'); if (!n.startsWith('Vl') && !n.includes('.')) o.push(' negotiation auto'); return o.join('\n');
}
function runCfg(D) {
  const o = ['version 17.12', 'service timestamps log datetime msec localtime show-timezone', '!', 'hostname ' + D.host, '!', 'clock timezone CET 1 0', 'clock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00', '!']; if (D.kind === 'sw') for (const v of Object.keys(D.vlans)) if (+v !== 1) o.push('vlan ' + v, ' name ' + D.vlans[v], '!');
  for (const n of Object.keys(D.ifs).sort((a, b) => (a.startsWith('Vl') - b.startsWith('Vl')) || ifSort(a, b))) o.push(runIf(D, n), '!'); if (D.dgw) o.push('ip default-gateway ' + D.dgw); if (D.nat) o.push(`ip nat inside source list ${D.nat.acl} interface ${longIf(D.nat.ifn)} overload`); for (const r of D.routes) o.push(`ip route ${n2ip(r.p)} ${n2ip(r.m)} ${n2ip(r.nh)}${r.ad > 1 ? ' ' + r.ad : ''}`);
  for (const [n, a] of Object.entries(D.acl)) o.push('!', `ip access-list ${a.std ? 'standard' : 'extended'} ${n}`, ...a.ent.map(e => ` ${e.seq} ${aceTxt(e, a.std)}`)); return o.concat('!', 'end').join('\n');
}
X.runCfg = runCfg;

// ================================================================ commandes d'exécution
const SH = f => (S, a) => f(S.L, DV(S), a, S) || '';
const vu = (k, f) => SH((L, D, a, S) => { ev(L, 'show', { d: S.rn, w: k, i: a.i || null, n: a.n || null }); return f(L, D, a, S); });
const cfgOut = t => `Building configuration...\n\nCurrent configuration : ${t.length + 1180} bytes\n!\n${t}`;
const cfgMsg = S => { if (!S.L.N.quiet) emit(S.L, S.rn, '%SYS-5-CONFIG_I: Configured from console by console'); };
const leave = S => { if (!isCfg(S.mode)) { S.mode = 'exec'; return ''; } S.mode = S.mode === 'conf' ? 'priv' : 'conf'; if (S.mode === 'priv') cfgMsg(S); S.ifn = S.x = null; return ''; };
const saveNow = S => { const D = DV(S); D.start = runCfg(D); ev(S.L, 'save', { d: S.rn }); return 'Building configuration...\n[OK]'; };
function doPing(S, a) {
  const L = S.L, ip = n2ip(a.ip); if (a.i && (!DV(S).ifs[a.i] || DV(S).ifs[a.i].ip == null)) return '% Invalid source interface - IP not enabled or interface is down'; const n = a.r || 5, r = N.pingFrom(L, S.rn, ip, a.i); ev(L, 'ping', { h: S.rn, ip, ok: r.ok }); const m = 1 + hash(ip) % 3;
  const o = ['Type escape sequence to abort.', `Sending ${n}, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:`, ...(a.i ? [`Packet sent with a source address of ${n2ip(DV(S).ifs[a.i].ip)} `] : []), (r.ok ? '!' : '.').repeat(n), `Success rate is ${r.ok ? 100 : 0} percent (${r.ok ? n : 0}/${n})${r.ok ? `, round-trip min/avg/max = ${m}/${m}/${m + 1} ms` : ''}`].join('\n'); return r.ok ? o : o + aide('un point : aucune réponse dans le délai. Le paquet s\'est perdu à l\'aller, ou la réponse au retour.');
}
function doTrace(S, a) { const ip = n2ip(a.ip), r = N.pingFrom(S.L, S.rn, ip), o = ['Type escape sequence to abort.', `Tracing the route to ${ip}`, 'VRF info: (vrf in name/id, vrf out name/id)'], H = (r.hops || []).slice(); ev(S.L, 'trace', { h: S.rn, ip, ok: r.ok }); if (r.ok && H[H.length - 1] !== ip) H.push(ip); H.forEach((h, k) => o.push(`${lpad(k + 1, 3)} ${h} ${k + 1} msec ${k + 1} msec ${k + 2} msec`)); if (!r.ok) o.push(`${lpad(H.length + 1, 3)}  *  *  * `, `${lpad(H.length + 2, 3)}  *  *  * `); return o.join('\n'); }
const chkIp = (ip, m) => !isMask(m) || (netOf(ip, m) === ip && m !== 0xffffffff) ? `Bad mask /${lenOf(m)} for address ${n2ip(ip)}` : null;
function doRoute(S, a, neg) {
  const d = DV(S), p = netOf(a.p, a.m); if (!isMask(a.m)) return '%Inconsistent address and mask'; if (p !== a.p) return '%Inconsistent address and mask'; const eq = r => r.p === p && r.m === a.m && (a.nh == null || r.nh === a.nh) && (!a.i || r.ifn === a.i);
  if (neg) { const k = d.routes.length; d.routes = d.routes.filter(r => !eq(r)); return k === d.routes.length ? '%No matching route to delete' : ''; } if (a.nh == null && !a.i) return INC;
  d.routes = d.routes.filter(r => !(r.p === p && r.m === a.m && r.nh === (a.nh == null ? null : a.nh) && r.ifn === (a.i || null))); d.routes.push({ p, m: a.m, nh: a.nh == null ? null : a.nh, ifn: a.i || null, ad: a.ad || 1, track: a.trk == null ? null : a.trk, name: a.name || null }); return '';
}
function doInterface(S, a, neg) {
  const D = DV(S), n = a.i; if (neg) { if (/^Vl|\./.test(n) && D.ifs[n]) { delete D.ifs[n]; return ''; } return INV; }
  if (!D.ifs[n]) { if (D.kind === 'sw' && n.startsWith('Vl')) D.ifs[n] = Object.assign(N.mkPort(false), { shut: false }); else if (D.kind === 'rt' && n.includes('.') && D.ifs[base(n)]) D.ifs[n] = Object.assign(N.mkPort(false), { shut: false }); else return INV; } S.mode = n.includes('.') ? 'sub' : 'if'; S.ifn = n; S.x = null; return '';
}
const allowed = (S, a, how) => { const i = IFC(S), l = parseVlans(a.l); if (!l) return `Command rejected: Bad VLAN allowed list.`; const cur = i.allowed || parseVlans('1-4094'); i.allowed = how === 'add' ? [...new Set([...cur, ...l])].sort((x, y) => x - y) : how === 'remove' ? cur.filter(v => !l.includes(v)) : l; if (i.allowed.length === 4094) i.allowed = null; return ''; };
function build(kind) {
  const sw = kind === 'sw', only = (c, ...l) => c ? l.flat() : [];
  const SHOW = [
    ...C('show running-config', vu('run', (L, D) => cfgOut(runCfg(D)))), ...C('show running-config interface IF:i', vu('run', (L, D, a) => D.ifs[a.i] ? cfgOut(runIf(D, a.i) + '\nend') : INV)), ...C('show startup-config', vu('start', (L, D) => D.start || 'startup-config is not present')), ...C('show version', SH((L, D) => showVersion(D))), ...C('show clock', SH(L => { const d = loc(L.now); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}.412 CEST ${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${d.getUTCFullYear()}`; })),
    ...C('show interfaces', vu('int', (L, D) => phys(D).filter(n => etat(L, D, n)[0] === 'connected').map(n => showInt(L, D, n)).join('\n'))), ...C('show interfaces IF:i', vu('int', (L, D, a) => D.ifs[a.i] ? showInt(L, D, a.i) : INV)), ...C('show interfaces description', vu('desc', showDesc)), ...C('show ip interface brief', vu('brief', showBrief)), ...C('show logging', vu('log', (L, D) => showLog(D))), ...C('show cdp neighbors', vu('cdp', showCdp)), ...C('show (ip arp|arp)', vu('arp', showArp)),
    ...only(sw, C('show interfaces status', vu('status', showStatus)), C('show interfaces status err-disabled', vu('status', showErrDis)), C('show interfaces trunk', vu('trunk', showTrunk)), C('show interfaces counters errors', vu('errs', showErrs)), C('show vlan', vu('vlan', showVlan)), C('show vlan brief', vu('vlan', showVlan)), C('show mac address-table [dynamic]', vu('mac', showMac)), C('show mac address-table [dynamic] address WORD:mac', vu('mac', showMac)), C('show mac address-table [dynamic] interface IF:i', vu('mac', showMac)), C('show mac address-table [dynamic] vlan <1-4094:v>', vu('mac', showMac))),
    ...only(sw, C('show ip route', SH((L, D) => `Default gateway is ${D.dgw || 'not set'}\n\nHost               Gateway           Last Use    Total Uses  Interface\nICMP redirect cache is empty`))), ...C('show [ip] access-lists [WORD:n]', vu('acl', (L, D, a) => showAcl(D, a.n))),
    ...only(!sw, C('show ip route', vu('route', showRoute)), C('show ip interface IF:i', vu('ipint', (L, D, a) => D.ifs[a.i] ? showIpInt(L, D, a.i) : INV))),
  ];
  const PING = [...C('ping [ip] IP:ip [source IF:i] [repeat <1-100:r>]', doPing), ...C('traceroute IP:ip', doTrace)], TERM = C('terminal (length <0-512:n>|width <0-512:n>|monitor)', () => '');
  const exec = [...SHOW.filter(c => !/^(running|startup)/.test(c.els[1].w)), ...PING, ...TERM, ...C('enable', S => { S.mode = 'priv'; return ''; }), ...C('exit', leave), ...C('logout', leave)];
  const priv = [...SHOW, ...PING, ...TERM, ...C('enable', () => ''), ...C('disable', S => { S.mode = 'exec'; return ''; }), ...C('exit', leave), ...C('logout', leave), ...C('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }), ...C('write [memory]', saveNow), ...C('copy running-config startup-config', S => ({ ask: 'Destination filename [startup-config]? ', then: () => saveNow(S) })),
    ...C('clear mac address-table dynamic', () => ''), ...C('clear (ip arp|arp-cache)', () => ''), ...C('clear access-list counters [WORD:n]', (S, a) => { for (const [k, l] of Object.entries(DV(S).acl)) if (!a.n || a.n === k) l.ent.forEach(e => { delete e.hits; }); return ''; }), ...C('reload', () => '(simulation) un redémarrage n\'est pas utile ici, et il couperait tout le monde.')];
  const END = [...C('end', S => { S.mode = 'priv'; S.ifn = S.x = null; cfgMsg(S); return ''; }), ...C('exit', leave)], I = f => (S, a, n) => f(IFC(S), a, n, S) || '';
  const conf = [...END, ...C('hostname WORD:n', (S, a, n) => { DV(S).host = n ? (sw ? 'Switch' : 'Router') : a.n; return ''; }), ...C('interface IF:i', doInterface),
    ...only(sw, C('vlan <1-4094:v>', (S, a, n) => { const D = DV(S); if (n) { if (a.v === 1) return 'Default VLAN 1 may not be deleted.'; delete D.vlans[a.v]; return ''; } D.vlans[a.v] ||= 'VLAN' + String(a.v).padStart(4, '0'); S.mode = 'vlan'; S.x = a.v; return ''; }), C('ip default-gateway IP:ip', (S, a, n) => { DV(S).dgw = n ? null : n2ip(a.ip); return ''; })),
    ...only(!sw, C('ip route IP:p IP:m IP:nh [<1-255:ad>] [name WORD:name]', doRoute, { no: 4 }), C('ip access-list standard WORD:n', (S, a, n) => acl(S, a.n, true, n)), C('ip access-list extended WORD:n', (S, a, n) => acl(S, a.n, false, n)), C('ip nat inside source list WORD:acl interface IF:i overload', (S, a, n) => { DV(S).nat = n ? null : { acl: a.acl, ifn: a.i }; return ''; }))];
  const iff = [...END, ...C('description LINE:l', I((i, a, n) => { i.desc = n ? '' : a.l; }), { no: 1 }), ...C('shutdown', I((i, a, n) => { i.shut = !n; if (!n) i.err = null; })), ...C('ip address IP:ip IP:m', (S, a, n) => { const i = IFC(S); if (sw && !S.ifn.startsWith('Vl')) return INV; if (n) { i.ip = i.mask = null; return ''; } if (S.ifn.includes('.') && !i.v) return '\n% Configuring IP routing on a LAN subinterface is only allowed if that\nsubinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,\nor ISL vLAN.\n'; const e = chkIp(a.ip, a.m); if (e) return e; for (const [k, o] of Object.entries(DV(S).ifs)) if (k !== S.ifn && o.ip != null && same(o.ip, a.ip, o.mask & a.m)) return `% ${n2ip(netOf(a.ip, a.m))} overlaps with ${longIf(k)}`; i.ip = a.ip; i.mask = a.m; return ''; }, { no: 2 }),
    ...only(sw, C('switchport', () => ''), C('switchport mode {access|trunk:m}', I((i, a, n) => { i.mode = n ? 'dyn' : a.m; }), { no: 2 }), C('switchport access vlan <1-4094:v>', (S, a, n) => { const D = DV(S); IFC(S).acc = n ? 1 : a.v; if (!n && !D.vlans[a.v]) { D.vlans[a.v] = 'VLAN' + String(a.v).padStart(4, '0'); return `% Access VLAN does not exist. Creating vlan ${a.v}`; } return ''; }, { no: 3 }), C('switchport trunk native vlan <1-4094:v>', I((i, a, n) => { i.native = n ? 1 : a.v; }), { no: 4 }), C('switchport trunk allowed vlan LINE:l', (S, a, n) => { const m = /^(add|remove|except)\s+(\S+)$/i.exec(a.l || ''); if (m && !/^e/i.test(m[1])) return allowed(S, { l: m[2] }, m[1].toLowerCase()); if (n || /^all$/i.test(a.l)) { IFC(S).allowed = null; return ''; } if (/^none$/i.test(a.l)) { IFC(S).allowed = []; return ''; } return allowed(S, a); }, { no: 4 }), C('switchport trunk allowed vlan add WORD:l', (S, a) => allowed(S, a, 'add')), C('switchport trunk allowed vlan remove WORD:l', (S, a) => allowed(S, a, 'remove')), C('switchport nonegotiate', () => ''), C('spanning-tree portfast', I((i, a, n) => { i.pf = !n; })), C('spanning-tree bpduguard enable', I((i, a, n) => { i.bg = !n; }))),
    ...only(!sw, C('encapsulation dot1Q <1-4094:v>', (S, a, n) => { if (!S.ifn.includes('.')) return INV; IFC(S).v = n ? null : a.v; return ''; }), C('ip access-group WORD:n {in|out:w}', I((i, a, n) => { i[a.w === 'in' ? 'agIn' : 'agOut'] = n ? null : a.n; })), C('ip helper-address IP:ip', I((i, a, n) => { const h = n2ip(a.ip); i.helper = i.helper.filter(x => x !== h); if (!n) i.helper.push(h); })), C('ip nat {inside|outside:s}', I((i, a, n) => { i.nat = n ? null : a.s; })))];
  const vlan = [...END, ...C('name WORD:n', (S, a, n) => { DV(S).vlans[S.x] = n ? 'VLAN' + String(S.x).padStart(4, '0') : a.n; return ''; }, { no: 1 })];
  const SA = '(any|host IP:sh|IP:s [IP:sw])', XS = '(any|host IP:sh|IP:s IP:sw)', XD = '(any|host IP:dh|IP:d IP:dw)', flags = (p, f, o) => [...C(p, f, o), ...C(p + ' log', (S, a, n) => { a.log = true; return f(S, a, n); }, o)];
  const SEQ = '[<1-2147483647:seq>] ', ext = [...END, ...flags(`${SEQ}{permit|deny:act} {ip|udp|tcp|icmp:pr} ${XS} [eq PORT:sp] ${XD} [eq PORT:dp]`, ACE(false)), ...flags(`${SEQ}{permit|deny:act} {tcp:pr} ${XS} [eq PORT:sp] ${XD} [eq PORT:dp] established`, (S, a, n) => { a.est = true; return ACE(false)(S, a, n); }), ...flags(`${SEQ}{permit|deny:act} {icmp:pr} ${XS} ${XD} {echo|echo-reply:ic}`, ACE(false)), ...C('<1-2147483647:seq>', ACE(false), { noOnly: true }), ...C(SEQ + 'remark LINE:rem', ACE(false))];
  const std = [...END, ...C(`${SEQ}{permit|deny:act} ${SA}`, ACE(true)), ...C('<1-2147483647:seq>', ACE(true), { noOnly: true }), ...C(SEQ + 'remark LINE:rem', ACE(true))];
  return { exec, priv, conf, if: iff, sub: iff, vlan, ext, std };
}
// ================================================================ explication en français d'un refus d'IOS, sous le message d'origine
const MODEN = { exec: '>', priv: '# (tape enable)', conf: '(config)# (tape configure terminal)', if: '(config-if)# (entre d\'abord dans une interface)', vlan: '(config-vlan)#', std: '(config-std-nacl)#', ext: '(config-ext-nacl)# (tape d\'abord ip access-list extended NOM)' };
function iosAide(S, line, out, mode0) {
  if (!/^\s*(%|Bad mask|Command rejected|\s*\^)/.test(out) && !/\n\s*\^\n/.test('\n' + out)) return ''; if (/^% Ambiguous/.test(out)) return aide('plusieurs commandes commencent ainsi. Tape quelques lettres de plus, ou « ? » juste après le mot.'); if (/Incomplete/.test(out)) return aide('il manque la suite. Remets la commande, ajoute une espace puis « ? » : IOS montre ce qu\'il attend.');
  if (/^Bad mask|Inconsistent/.test(out)) return aide('cette adresse et ce masque ne vont pas ensemble.'); if (/overlaps/.test(out)) return aide('une autre interface de ce routeur a déjà une adresse dans ce réseau.'); if (/No matching route/.test(out)) return aide('aucune route ne correspond exactement. Relis-la avec show running-config | include ip route.');
  if (/^%Duplicate/.test(out)) return aide('la même ligne existe déjà à un autre numéro. Pour la déplacer, retire d\'abord l\'ancienne : no, puis son numéro.'); if (/Duplicate sequence/.test(out)) return aide('ce numéro de ligne est déjà pris. Choisis un numéro libre entre deux lignes.'); if (/Access VLAN does not exist/.test(out)) return aide('ce VLAN n\'existait pas sur ce switch, il vient d\'être créé. Est-ce bien le numéro voulu ?'); if (!/Invalid input/.test(out)) return '';
  const t = tokenize(line.replace(/^\s*(do|no)\s+/i, '')); if (/^(ipconfig|tracert|nslookup|Test-NetConnection|curl|sudo|systemctl|cat|ls)/i.test(t[0] || '')) return aide('cette commande n\'est pas une commande Cisco. Regarde l\'onglet : tu es sur un ' + (DV(S).kind === 'sw' ? 'switch.' : 'routeur.'));
  const k = ['priv', 'conf', 'if', 'ext'].find(x => !(isCfg(mode0) && (x === mode0 || x === 'conf')) && x !== mode0 && !match(list(x), t, false).err); if (k) return aide(isCfg(mode0) && k === 'priv' ? 'cette commande s\'utilise hors du mode configuration. Tape end, ou mets do devant.' : `cette commande existe, mais à l'étage ${MODEN[k]}.`);
  return aide('le signe ^ montre l\'endroit où IOS ne comprend plus. Vérifie l\'orthographe, ou tape « ? » à cet endroit.');
}
// ================================================================ points d'entrée
const en = f => (S, ...a) => { KIND = DV(S).kind; return f(S, ...a); };
X.iosSession = iosSession; X.iosPrompt = iosPrompt; X.iosHelp = en(iosHelp); X.iosComplete = en(iosComplete);
X.iosExec = en((S, l) => { const L = S.L, m = S.mode; if (!S.pending) { L.now += 2000; S.hist.push(l); if (String(l).trim()) L.st.lines = (L.st.lines || []).concat({ h: S.rn, u: 'ios', l: String(l), c: 0 }).slice(-300); } L.R[S.rn].out = []; const r = iosExec(S, l); if (r.out) r.out += iosAide(S, String(l), r.out, m); return r; });
// charge des lignes de configuration sans laisser de trace (état de départ d'une mission)
X.iosLoad = (L, n, txt) => { const q = L.N.quiet; L.N.quiet = true; const R = L.R[n]; const S = iosSession(L, n); if (!R) delete L.R[n]; S.mode = 'conf'; KIND = DV(S).kind; for (const l of String(txt).split('\n')) { if (!l.trim()) continue; const r = iosExec(S, l); if (r.out && !/^% Access VLAN/.test(r.out)) throw new Error(`btsdepan : configuration de ${n} refusée : « ${l} » → ${r.out}`); } L.N.quiet = q; };
})(typeof window !== 'undefined' ? window : globalThis);

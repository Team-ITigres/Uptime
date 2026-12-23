/* Uptime — cours Multicast : interpréteur Cisco IOS XE 17 simulé (modes, abréviations, « ? », Tab, filtres « | », sorties au format réel),
   petit shell Debian pour les émetteurs et récepteurs, topologie SVG et adaptateur G.ENGINE.
   Le modèle (RPF, IGMP, PIM, SSM, bidir, MSDP, snooping) vit dans sim.js (G.ENMC). */
(function (G) {
'use strict';
const NS = G.ENMC;
if (!NS) throw new Error('encmcast : sim.js doit être chargé avant engine.js');
const { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hms, isMc, two, MON, normIf, longIf, mcMac, mkIf, routers, hostsOf, up, act, segKey, owner, lpm, walk, rpf, rpFor, modeOf, ownsRp, isSsm, compute, runText, api } = NS;

// ---------------------------------------------------------------- modes et outils
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', rtr: '(config-router)#', acl: '(config-std-nacl)#' };
const isCfg = m => !['exec', 'priv'].includes(m);
const R_ = S => S.L.R[S.rn];
const INV = '__INV__', INC = '% Incomplete command.';
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null, cr: !!o.cr });
const pIf = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
const is = (s, w, min = 1) => !!s && s.length >= min && w.startsWith(s.toLowerCase());
const since = t => (Date.now() - (t || Date.now())) / 1000;
const age = t => { const s = since(t); return s < 86400 ? hms(s) : `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h`; };
// Compte à rebours réaliste d'une minuterie rafraîchie périodiquement
const left = (t, hold, every) => hms(hold - (since(t) % every));
const tOf = (S, k) => S.L.st.t[k];
function session(L, rn) { const r = L.R[rn] = L.R[rn] || { out: [], kind: 'router', ifs: {} }; return { L, rn, mode: 'exec', ctx: {}, pending: null, noHelpKey: r.kind === 'host', hostSh: r.kind === 'host' }; }
const notMc = S => R_(S).mc ? null : 'IP Multicast Forwarding is not enabled.\n';

// ---------------------------------------------------------------- show ip mroute
const LEG = `IP Multicast Routing Table
Flags: D - Dense, S - Sparse, B - Bidir Group, s - SSM Group, C - Connected,
       L - Local, P - Pruned, R - RP-bit set, F - Register flag,
       T - SPT-bit set, J - Join SPT, M - MSDP created entry, E - Extranet,
       X - Proxy Join Timer Running, A - Candidate for MSDP Advertisement,
       U - URD, I - Received Source Specific Host Report,
       Z - Multicast Tunnel, z - MDT-data group sender,
       Y - Joined MDT-data group, y - Sending to MDT-data group,
       G - Received BGP C-Mroute, g - Sent BGP C-Mroute,
       N - Received BGP Shared-Tree Prune, n - BGP C-Mroute suppressed,
       Q - Received BGP S-A Route, q - Sent BGP S-A Route,
       V - RD & Vector, v - Vector, p - PIM Joins on route,
       x - VxLAN group, c - PFP-SA cache created entry,
       * - determined by Assert, # - iif-starg configured on rpf intf,
       e - encap-helper tunnel flag, l - LISP decap ref count contributor
Outgoing interface flags: H - Hardware switched, A - Assert winner, p - PIM Join
                          t - LISP transit group
 Timers: Uptime/Expires
 Interface state: Interface, Next-Hop or VCD, State/Mode
`;
const pmode = i => i && i.pim === 'sparse-dense-mode' ? 'Sparse-Dense' : i && i.pim === 'dense-mode' ? 'Dense' : 'Sparse';
function mrHead(e) {
  const g = n2ip(e.g), exp = e.wide ? '-' : e.s == null ? (e.stop ? 'stopped' : left(e.t, 210, 60)) : left(e.t, 210, 60);
  return e.wide ? `(*,${g}/${e.len}), ${age(e.t)}/-, RP ${n2ip(e.rp)}, flags: ${e.flags}` : `(${e.s == null ? '*' : n2ip(e.s)}, ${g}), ${age(e.t)}/${exp}${e.s == null ? ', RP ' + n2ip(e.rp) : ''}, flags: ${e.flags}`;
}
function mrText(S, e) {
  const r = R_(S), o = [mrHead(e)];
  if (e.wide) { o.push(`  Bidir-Upstream: ${e.iif ? longIf(e.iif) : 'Null'}, RPF nbr: ${n2ip(e.nbr)}`, '  Incoming interface list:', ...e.iifs.map(i => `    ${longIf(i)}, Accepting/${pmode(r.ifs[i])}`)); return o.join('\n') + '\n'; }
  o.push(e.bidir ? `  Bidir-Upstream: ${e.iif ? longIf(e.iif) : 'Null'}, RPF nbr ${n2ip(e.nbr)}` : `  Incoming interface: ${e.iif ? longIf(e.iif) : 'Null'}, RPF nbr ${n2ip(e.nbr)}${e.reg ? ', Registering' : ''}`);
  if (!e.oil.length) o.push('  Outgoing interface list: Null');
  else { o.push('  Outgoing interface list:'); for (const x of e.oil) o.push(`    ${longIf(x.ifn)}, ${x.bidir ? 'Bidir-Upstream' : 'Forward'}/${pmode(r.ifs[x.ifn])}, ${age(x.t)}/${x.bidir || x.kind === 'static' ? 'stopped' : left(x.t, x.kind === 'pim' ? 210 : 180, 60)}, flags:`); }
  return o.join('\n') + '\n';
}
const mrows = S => (S.L.c.mr[S.rn] || []);
function showMroute(S, a) {
  const no = notMc(S); if (no) return no; let l = mrows(S), rest = a.slice(), k = null; const f = [];
  for (const w of rest) { const n = ip2n(w); if (n != null) { f.push(n); continue; } k = ['summary', 'count', 'active', 'sparse', 'ssm', 'bidirectional'].find(x => is(w, x, 2)); if (!k) return INV; }
  for (const n of f) l = isMc(n) ? l.filter(e => e.g === n) : l.filter(e => e.s === n);
  if (f.length && !l.length) return `Group ${n2ip(f[0])} not found`;
  if (k === 'ssm') l = l.filter(e => e.flags.includes('s')); if (k === 'sparse') l = l.filter(e => /^S/.test(e.flags)); if (k === 'bidirectional') l = l.filter(e => e.bidir);
  if (k === 'count') return mrCount(S, l); if (k === 'active') return mrActive(S, l);
  if (k === 'summary') return LEG + '\n' + l.map(e => mrHead(e).replace(/^(.*?), (\S+), (RP|flags)/, '$1, $2, $3') + (e.wide ? '' : `, OIF count: ${e.oil.length}`)).join('\n');
  return LEG + '\n' + l.map(e => mrText(S, e)).join('\n');
}
const pps = e => Math.round((e.kbps || 0) * 1000 / 8 / (e.size || 1356)), pkts = e => Math.min(99999999, Math.round(since(e.t) * Math.max(pps(e), .02)));
function mrCount(S, l) {
  const gs = [...new Set(l.filter(e => !e.wide).map(e => e.g))], sg = l.filter(e => e.s != null), o = ['Use "show ip mfib count" to get better response time for a large number of mroutes.', '', 'IP Multicast Statistics', `${l.length} routes using ${l.length * 852} bytes of memory`, `${gs.length} groups, ${(sg.length / Math.max(1, gs.length)).toFixed(2)} average sources per group`, 'Forwarding Counts: Pkt Count/Pkts(neg(-) = Drops) per second/Avg Pkt Size/Kilobits per second', 'Other counts: Total/RPF failed/Other drops(OIF-null, rate-limit etc)', ''];
  for (const g of gs) {
    const w = sg.filter(e => e.g === g), fw = w.reduce((n, e) => n + (e.flow && e.oil.length ? pkts(e) : 0), 0), rc = w.reduce((n, e) => n + (e.flow ? pkts(e) : 0), 0), st = l.find(e => e.g === g && e.s == null);
    o.push(`Group: ${n2ip(g)}, Source count: ${w.length}, Packets forwarded: ${fw}, Packets received: ${rc}`);
    if (st) o.push('  RP-tree: Forwarding: 0/0/0/0, Other: 0/0/0');
    for (const e of w) { const n = e.flow ? pkts(e) : 0, fo = e.oil.length && e.flow; o.push(`  Source: ${n2ip(e.s)}/32, Forwarding: ${fo ? n : 0}/${fo ? pps(e) : 0}/${fo ? e.size : 0}/${fo ? e.kbps : 0}, Other: ${n}/0/${fo ? 0 : n}`); }
    o.push('');
  }
  return o.join('\n');
}
function mrActive(S, l) {
  const o = ['Use "show ip mfib active" to get better response time for a large number of mroutes.', '', 'Active IP Multicast Sources - sending >= 4 kbps', ''];
  for (const e of l) if (e.s != null && e.flow && e.kbps >= 4) o.push(`Group: ${n2ip(e.g)}, (?)`, `   Source: ${n2ip(e.s)} (?)`, `     Rate: ${pps(e)} pps/${e.kbps} kbps(1sec), ${e.kbps} kbps(last 40 secs), ${e.kbps} kbps(life avg)`, '');
  return o.join('\n');
}

// ---------------------------------------------------------------- show ip pim …
function showNbr(S, a) {
  const p = pIf(a), o = ['PIM Neighbor Table', 'Mode: B - Bidir Capable, DR - Designated Router, N - Default DR Priority,', '      P - Proxy Capable, S - State Refresh Capable, G - GenID Capable,', '      L - DR Load-balancing Capable', 'Neighbor          Interface                Uptime/Expires    Ver   DR', 'Address                                                            Prio/Mode'];
  const r = R_(S);
  for (const [ifn, l] of Object.entries(S.L.c.nbr[S.rn])) { if (p && p.ifn !== ifn) continue; const d = S.L.c.dr[segKey(r.ifs[ifn])]; for (const n of l) { const t = tOf(S, `n|${S.rn}|${ifn}|${n.ip}`); o.push(pad(n2ip(n.ip), 18) + pad(longIf(ifn), 25) + pad(age(t) + '/' + left(t, 105, 30), 18) + 'v2    ' + n.drp + ' / ' + (d && d.i.ip === n.ip ? 'DR ' : '') + (n.bidir ? 'B ' : '') + 'S P G'); } }
  return o.join('\n');
}
function showPimIf(S, a) {
  const r = R_(S); if (is(a[0], 'df', 2)) return showDf(S, a.slice(1));
  const p = pIf(a); if (a[0] && !p && !is(a[0], 'detail', 2)) return INV; if (a.some(x => is(x, 'detail', 2) && !normIf(x))) return pimDetail(S, p);
  const o = ['', 'Address          Interface                Ver/   Nbr    Query  DR         DR', '                                          Mode   Count  Intvl  Prior'];
  for (const i of Object.values(r.ifs)) if (i.pim && act(S.L, r, i) && (!p || p.ifn === i.name)) o.push(pad(n2ip(i.ip), 17) + pad(longIf(i.name), 25) + pad('v2/' + (i.pim === 'sparse-dense-mode' ? 'SD' : i.pim === 'dense-mode' ? 'D' : 'S'), 7) + pad((S.L.c.nbr[S.rn][i.name] || []).length, 7) + pad('30', 7) + pad(i.drp, 11) + n2ip(S.L.c.dr[segKey(i)].i.ip));
  return o.join('\n');
}
function pimDetail(S, p) {
  const r = R_(S), o = [];
  for (const i of Object.values(r.ifs)) if (i.pim && act(S.L, r, i) && (!p || p.ifn === i.name)) { const d = S.L.c.dr[segKey(i)], n = (S.L.c.nbr[S.rn][i.name] || []).length, x = mrows(S).filter(e => e.s != null && e.flow), rin = x.filter(e => e.iif === i.name).reduce((a, e) => a + pkts(e), 0), rout = x.filter(e => e.oil.some(z => z.ifn === i.name)).reduce((a, e) => a + pkts(e), 0); o.push(`${longIf(i.name)} is up, line protocol is up`, `  Internet address is ${n2ip(i.ip)}/${bits(i.mask)}`, '  Multicast switching: fast', `  Multicast packets in/out: ${rin}/${rout}`, '  Multicast TTL threshold: 0', '  PIM: enabled', `    PIM version: 2, mode: ${i.pim.replace('-mode', '')}`, `    PIM DR: ${n2ip(d.i.ip)}${d.r === r ? ' (this system)' : ''}`, `    PIM neighbor count: ${n}`, '    PIM Hello/Query interval: 30 seconds', `    PIM Hello packets in/out: ${n ? 188 * n : 0}/${191}`, '    PIM J/P interval: 60 seconds', '    PIM State-Refresh processing: enabled', '    PIM State-Refresh origination: disabled', '    PIM NBMA mode: disabled', '    PIM ATM multipoint signalling: disabled', '    PIM domain border: disabled', '    PIM neighbors rpf proxy capable: ' + (n ? 'TRUE' : 'FALSE'), '  Multicast Tagswitching: disabled'); }
  return o.join('\n');
}
function showDf(S) {
  const r = R_(S), o = ['* implies this system is the DF', 'Interface                RP               DF Winner        Metric     Uptime'];
  for (const [k, d] of Object.entries(S.L.c.df)) { const [rp, seg] = k.split('|'), i = Object.values(r.ifs).find(x => x.pim && act(S.L, r, x) && segKey(x) === seg); if (i && r.bidir) o.push(pad(longIf(i.name), 25) + pad(n2ip(+rp), 17) + pad((d.r === r ? '*' : '') + n2ip(d.i.ip), 17) + pad(d.met, 11) + age(tOf(S, `r|${S.rn}|${rp}|static`))); }
  return o.join('\n');
}
function showRpMap(S) {
  const r = R_(S), b = S.L.c.bsr[S.rn], o = ['PIM Group-to-RP Mappings'];
  if (r.rpC.length) o.push('This system is a candidate RP (v2)'); if (b && b.self) o.push('This system is the Bootstrap Router (v2)'); if (r.arA.length) o.push('This system is an RP (Auto-RP)'); if (r.arD) o.push(`This system is an RP-mapping agent (${longIf(r.arD)})`); o.push('');
  for (const m of (b || {}).rps || []) { const t = tOf(S, `r|${S.rn}|${m.rp}|bsr`), l = m.acl ? (m.own.acl[m.acl] || []).filter(e => e.act === 'permit') : [{ p: ip2n('224.0.0.0'), w: 0x0FFFFFFF }]; for (const e of l) o.push(`Group(s) ${n2ip(e.p)}/${32 - bits(e.w)}${m.bidir ? ', bidir' : ''}`, `  RP ${n2ip(m.rp)} (?), v2${m.bidir ? ', bidir' : ''}`, `    Info source: ${n2ip(m.src)} (?), via bootstrap, priority ${m.prio}, holdtime 150`, `         Uptime: ${age(t)}, expires: ${left(t, 150, 60)}`); }
  for (const m of (S.L.c.auto[S.rn] || {}).rps || []) { const t = tOf(S, `r|${S.rn}|${m.rp}|auto`), l = m.acl ? (m.own.acl[m.acl] || []).filter(e => e.act === 'permit') : [{ p: ip2n('224.0.0.0'), w: 0x0FFFFFFF }]; for (const e of l) o.push(`Group(s) ${n2ip(e.p)}/${32 - bits(e.w)}`, `  RP ${n2ip(m.rp)} (?), v2v1${m.bidir ? ', bidir' : ''}`, `    Info source: ${n2ip(m.src)} (?), elected via Auto-RP`, `         Uptime: ${age(t)}, expires: ${left(t, 180, 60)}`); }
  for (const m of r.rps) o.push(m.acl ? `Acl: ${m.acl}, Static${m.ovr ? '-Override' : ''}${m.bidir ? ', Bidir Mode' : ''}` : `Group(s): 224.0.0.0/4, Static${m.ovr ? '-Override' : ''}${m.bidir ? ', Bidir Mode' : ''}`, `    RP: ${n2ip(m.rp)} (?)`);
  if (r.bidir === false && [...r.rps, ...NS.dyn(S.L, S.rn)].some(m => m.bidir)) o.push('', '(simulateur) Un RP bidir est connu, mais « ip pim bidir-enable » manque sur ce routeur.');
  return o.join('\n');
}
function showRp(S, a) {
  const r = R_(S); if (is(a[0], 'mapping', 1)) return showRpMap(S);
  const g = a[0] ? ip2n(a[0]) : null; if (a[0] && !isMc(g)) return INV;
  const gs = g != null ? [g] : [...new Set(mrows(S).filter(e => !e.wide && e.s == null).map(e => e.g))], o = [];
  for (const x of gs) { const m = modeOf(S.L, r, x); if (m.rp) o.push(`Group: ${n2ip(x)}, RP: ${n2ip(m.rp)}, ${ownsRp(S.L, r, m.rp) ? 'next RP-reachable in 00:01:12' : `uptime ${age(tOf(S, `r|${S.rn}|${m.rp}|${m.m.how}`))}, expires ${m.m.how === 'static' ? 'never' : '00:02:04'}`}`); else if (g != null) o.push(m.k === 'M' ? `Group ${n2ip(x)} is in SSM range` : 'No RP mapping for group ' + n2ip(x)); }
  return o.join('\n');
}
function showBsr(S) {
  const b = S.L.c.bsr[S.rn], r = R_(S), o = ['PIMv2 Bootstrap information']; if (!b) return o.join('\n');
  if (b.self) o.push('This system is the Bootstrap Router (BSR)');
  const t = tOf(S, `r|${S.rn}|${(b.rps[0] || {}).rp}|bsr`);
  o.push(`  BSR address: ${n2ip(b.bsr)} (?)`, `  Uptime:      ${age(t)}, BSR Priority: ${b.prio}, Hash mask length: 0`, b.self ? `  Next bootstrap message in 00:00:${two(60 - (since(t) % 60 | 0) - 1)}` : `  Expires:     ${left(t, 130, 60)}`);
  for (const c of r.rpC) o.push(`  Candidate RP: ${n2ip((r.ifs[c.ifn] || {}).ip || 0)}(${longIf(c.ifn)})`, '    Holdtime 150 seconds', '    Advertisement interval 60 seconds', `    Candidate RP priority : ${c.prio}`);
  return o.join('\n');
}
function showTunnel(S) {
  const r = R_(S), o = []; let n = 0; const seen = new Set();
  for (const m of [...r.rps, ...NS.dyn(S.L, S.rn)]) { if (m.bidir || seen.has(m.rp)) continue; seen.add(m.rp); const me = ownsRp(S.L, r, m.rp), e = lpm(S.L.c.rib[S.rn], m.rp), src = me ? m.rp : e ? r.ifs[e.nhs[0].ifn].ip : 0, t = tOf(S, `r|${S.rn}|${m.rp}|${m.how || 'static'}`); o.push(`Tunnel${n++}`, '  Type       : PIM Encap', `  RP         : ${n2ip(m.rp)}${me ? '*' : ''}`, `  Source     : ${n2ip(src)}`, `  State      : ${e ? 'UP' : 'DOWN'}`, `  Last event : Created (${age(t)})`); if (me && me.pim) o.push(`Tunnel${n++}*`, '  Type       : PIM Decap', `  RP         : ${n2ip(m.rp)}*`, '  Source     : -', '  State      : UP', `  Last event : Created (${age(t)})`); }
  return o.join('\n');
}

// ---------------------------------------------------------------- show ip igmp …
function igRows(S) {
  const r = R_(S), o = [], first = Object.values(r.ifs).find(i => i.pim && act(S.L, r, i));
  for (const [ifn, l] of Object.entries(S.L.c.memb[S.rn])) { const by = {}; for (const e of l) (by[e.g] ||= []).push(e); for (const [g, es] of Object.entries(by)) o.push({ ifn, g: +g, es, last: Math.max(...es.map(e => e.by)), t: tOf(S, `g|${S.rn}|${g}|${es[0].s}`) }); }
  if (first && r.mc) { const n = S.L.c.nbr[S.rn][first.name] || []; o.push({ ifn: first.name, g: ip2n('224.0.1.40'), es: [{ s: null, v: 2, kind: 'local', by: first.ip }], last: Math.max(first.ip, ...n.map(x => x.ip)), t: tOf(S, S.rn + '|*|40') }); }
  return o;
}
function showGroups(S, a) {
  let l = igRows(S); const det = a.some(x => is(x, 'detail', 3)), w = a.filter(x => !is(x, 'detail', 3)); if (w[0]) { const g = ip2n(w[0]), p = pIf(w); if (g != null) l = l.filter(e => e.g === g); else if (p) l = l.filter(e => e.ifn === p.ifn); else return INV; }
  if (det) {
    const o = ['', 'Flags: L - Local, U - User, SG - Static Group, VG - Virtual Group,', '       SS - Static Source, VS - Virtual Source,', '       Ac - Group accounted towards access control limit'];
    for (const e of l) {
      const src = e.es.filter(x => x.s != null), v3 = (R_(S).ifs[e.ifn] || {}).igv === 3, ssm = isSsm(R_(S), e.g);
      o.push('', `Interface:\t${longIf(e.ifn)}`, `Group:\t\t${n2ip(e.g)}`, `Flags:\t\t${[e.es.some(x => x.kind === 'local') ? 'L' : '', e.es.some(x => x.kind === 'static') ? 'SG' : '', ssm ? 'SSM' : ''].filter(Boolean).join(' ')}`, `Uptime:\t\t${age(e.t)}`);
      if (v3) o.push(`Group mode:\t${src.length === e.es.length ? 'INCLUDE' : 'EXCLUDE (Expires: ' + left(e.t, 180, 60) + ')'}`);
      o.push(`Last reporter:\t${n2ip(e.last)}`);
      if (src.length) { o.push('Group source list: (C - Cisco Src Report, U - URD, R - Remote, S - Static,', '                    V - Virtual, M - SSM Mapping, L - Local,', '                    Ac - Channel accounted towards access control limit)', '  Source Address   Uptime    v3 Exp   CSR Exp   Fwd  Flags'); for (const x of src) o.push('  ' + pad(n2ip(x.s), 17) + pad(age(e.t), 10) + pad(x.kind === 'static' ? 'stopped' : left(e.t, 180, 60), 9) + pad('stopped', 10) + pad('Yes', 5) + (x.kind === 'local' ? 'L' : x.kind === 'static' ? 'S' : 'R')); }
      else if (v3) o.push('Source list is empty');
    }
    return o.join('\n');
  }
  return ['IGMP Connected Group Membership', 'Group Address    Interface                Uptime    Expires   Last Reporter   Group Accounted', ...l.map(e => pad(n2ip(e.g), 17) + pad(longIf(e.ifn), 25) + pad(age(e.t), 10) + pad(e.es.every(x => x.s != null) ? 'stopped' : e.es.some(x => x.kind === 'static') ? 'never' : left(e.t, 180, 60), 10) + n2ip(e.last))].join('\n');
}
function showIgIf(S, a) {
  const r = R_(S), p = pIf(a); if (a[0] && !p) return INV; const o = [];
  for (const i of Object.values(r.ifs)) {
    if (p ? p.ifn !== i.name : !i.pim) continue; const u = up(S.L, r, i), k = i.ip != null ? segKey(i) : '', q = S.L.c.qr[k], d = S.L.c.dr[k];
    o.push(`${longIf(i.name)} is ${i.shut ? 'administratively down' : u ? 'up' : 'down'}, line protocol is ${u ? 'up' : 'down'}`, `  Internet address is ${i.ip != null ? n2ip(i.ip) + '/' + bits(i.mask) : 'unassigned'}`);
    if (!i.pim || !u) { o.push('  IGMP is disabled on interface', '  Multicast routing is disabled on interface', '  Multicast TTL threshold is 0', '  No multicast groups joined by this system'); continue; }
    const n = igRows(S).filter(e => e.ifn === i.name), loc = n.filter(e => e.es.some(x => x.kind === 'local'));
    o.push('  IGMP is enabled on interface', `  Current IGMP host version is ${i.igv}`, `  Current IGMP router version is ${i.igv}`, `  IGMP query interval is ${q.i.qint} seconds`, `  IGMP configured query interval is ${i.qint} seconds`, `  IGMP querier timeout is ${q.i.qint * 2} seconds`, `  IGMP configured querier timeout is ${i.qint * 2} seconds`, '  IGMP max query response time is 10 seconds', '  Last member query count is 2', '  Last member query response interval is 1000 ms', i.acg ? `  Inbound IGMP access group is ${i.acg}` : '  Inbound IGMP access group is not set', `  IGMP activity: ${n.length} joins, 0 leaves`, `  Multicast routing is ${r.mc ? 'enabled' : 'disabled'} on interface`, '  Multicast TTL threshold is 0', `  Multicast designated router (DR) is ${n2ip(d.i.ip)}${d.r === r ? ' (this system)' : ''}`, `  IGMP querying router is ${n2ip(q.i.ip)}${q.r === r ? ' (this system)' : ''}`);
    if (loc.length) o.push('  Multicast groups joined by this system (number of users):', '      ' + loc.map(e => n2ip(e.g) + '(1)').join('  ')); else o.push('  No multicast groups joined by this system');
  }
  return o.join('\n');
}

// ---------------------------------------------------------------- show ip rpf, mtrace
function showRpf(S, a) {
  if (!a[0]) return INC; const ip = ip2n(a[0]); if (ip == null) return INV; const f = rpf(S.L, R_(S), ip), h = `RPF information for ? (${n2ip(ip)})`;
  if (!f.ok && f.why !== 'nonbr') return `${h} failed, no route exists`;
  return [h, `  RPF interface: ${longIf(f.ifn)}`, `  RPF neighbor: ? (${n2ip(f.direct || f.self ? ip : f.nbr)})${f.direct || f.self ? ' - directly connected' : ''}`, `  RPF route/mask: ${n2ip(f.p)}/${bits(f.m)}`, `  RPF type: ${f.type}`, '  Doing distance-preferred lookups across tables', `  RPF topology: ipv4 multicast base${/^unicast/.test(f.type) ? ', originated from ipv4 unicast base' : ''}`].join('\n');
}
function doMtrace(S, a) {
  const s = ip2n(a[0]), g = a.length > 1 && isMc(ip2n(a[a.length - 1])) ? ip2n(a[a.length - 1]) : null, d = a[1] && !isMc(ip2n(a[1])) ? ip2n(a[1]) : Object.values(R_(S).ifs).find(i => act(S.L, R_(S), i)).ip;
  if (s == null || d == null) return a[0] ? INV : INC; const o = ['Type escape sequence to abort.', `Mtrace from ${n2ip(s)} to ${n2ip(d)} via ${g ? 'group ' + n2ip(g) : 'RPF'}`, 'From source (?) to destination (?)', 'Querying full reverse path...', ` 0  ${n2ip(d)}`];
  let w = owner(S.L, d), r = w ? w.r : null, out = w ? w.i.ip : null; if (!r) { const h = hostsOf(S.L).find(x => x.ip === d), k = h && pk(netOf(h.ip, h.mask), h.mask), dr = k && S.L.c.dr[k]; if (dr) { r = dr.r; out = dr.i.ip; } }
  for (let t = 1; r && t < 12; t++) {
    const f = rpf(S.L, r, s), i = f.ifn && r.ifs[f.ifn], net = f.p != null ? `[${pk(f.p, f.m)}]` : '[default]';
    if (!r.mc) { o.push(`-${t}  ${n2ip(out)} None Multicast disabled ${net}`); return o.join('\n'); } if (!f.ok) { o.push(`-${t}  ${n2ip(out)} None ${f.why === 'noroute' ? 'No route' : 'No route [' + longIf(f.ifn) + ' : pas de voisin PIM]'}`); return o.join('\n'); }
    o.push(`-${t}  ${f.self ? n2ip(out) : n2ip(i.ip) + ' ==> ' + n2ip(out)} PIM  ${net}`); if (f.self) return o.join('\n'); if (f.direct) { o.push(`-${t + 1}  ${n2ip(s)}`); return o.join('\n'); } const u = owner(S.L, f.nbr); r = u && u.r; out = f.nbr;
  }
  o.push(' * * *  Timed out receiving responses'); return o.join('\n');
}

// ---------------------------------------------------------------- show ip msdp …
const mPeers = S => Object.entries(S.L.c.msdp[S.rn] || {});
const saN = (S, ip) => (S.L.c.sa[S.rn] || []).filter(x => !ip || x.peer === ip);
function showMsdpSum(S) { return ['MSDP Peer Status Summary', 'Peer Address     AS    State    Uptime/  Reset SA    Peer Name', '                                Downtime Count Count', ...mPeers(S).map(([ip, e]) => pad(ip, 17) + pad('?', 6) + pad(e.st, 9) + pad(age(tOf(S, `m|${S.rn}|${ip}|${e.st}`)), 9) + pad('0', 6) + pad(saN(S, ip).length, 6) + '?')].join('\n'); }
function showSa(S, a) {
  const f = a.map(ip2n), l = saN(S).filter(x => f.every(n => n == null || n === x.s || n === x.g)), own = mrows(S).filter(e => e.s != null && /A/.test(e.flags));
  if (is(a[0], 'rejected-sa', 3)) return 'MSDP Rejected SA Cache is not enabled';
  return [`MSDP Source-Active Cache - ${l.length} entries`, ...l.map(x => `(${n2ip(x.s)}, ${n2ip(x.g)}), RP ${n2ip(x.rp)}, AS ?,${age(tOf(S, `a|${S.rn}|${x.s}|${x.g}`))}/00:05:${two(20 + (x.s % 39))}, Peer ${x.peer}`), ...(l.length || !own.length ? [] : [])].join('\n');
}
function showMsdpPeer(S, a) {
  const r = R_(S), o = []; if (a[0] && !r.msdp.peers[a[0]]) return ip2n(a[0]) == null ? INV : `MSDP Peer ${a[0]} not found`;
  for (const [ip, e] of mPeers(S)) {
    if (a[0] && a[0] !== ip) continue; const p = r.msdp.peers[ip], mg = NS.meshOf(r, ip), bad = (S.L.c.saBad || {})[S.rn] || 0;
    o.push(`MSDP Peer ${ip} (?), AS ?`, ...(p.desc ? ['  Description: ' + p.desc] : []), '  Connection status:', `    State: ${e.st}, Resets: 0, Connection source: ${p.cs ? `${longIf(p.cs)} (${e.src != null ? n2ip(e.src) : 'down'})` : 'none configured'}`, `    Uptime(Downtime): ${age(tOf(S, `m|${S.rn}|${ip}|${e.st}`))}, Messages sent/received: ${e.st === 'Up' ? '94/95' : '0/0'}`, '    Output messages discarded: 0', '    Connection and counters cleared 01:34:10 ago', ...(mg ? [`    Peer is member of mesh-group ${mg}`] : []),
      '  SA Filtering:', '    Input (S,G) filter: none, route-map: none', '    Input RP filter: none, route-map: none', '    Output (S,G) filter: none, route-map: none', '    Output RP filter: none, route-map: none', '  SA-Requests:', '    Input filter: none', '  Peer ttl threshold: 0', `  SAs learned from this peer: ${saN(S, ip).length}`, `  Number of connection transitions to Established state: ${e.st === 'Up' ? 1 : 0}`, '    Input queue size: 0, Output queue size: 0', `  MD5 signature protection on MSDP TCP connection: ${p.pw ? 'enabled' : 'not enabled'}`, '  Message counters:', `    RPF Failure count: ${bad}`, `    SA Messages in/out: ${saN(S, ip).length ? 61 : 0}/${e.st === 'Up' ? 61 : 0}`, '    SA Requests in: 0', '    SA Responses out: 0', '    Data Packets in/out: 0/0', '');
  }
  return o.join('\n');
}

// ---------------------------------------------------------------- unicast et généralités
const CODES = `Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area
       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2
       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP
       n - NAT, Ni - NAT inside, No - NAT outside, Nd - NAT DIA
       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2
       ia - IS-IS inter area, * - candidate default, U - per-user static route
       H - NHRP, G - NHRP registered, g - NHRP registration summary
       o - ODR, P - periodic downloaded static route, l - LISP
       a - application route
       + - replicated route, % - next hop override, p - overrides from PfR
       & - replicated local route overrides by connected

Gateway of last resort is not set
`;
function showRoute(S, a) {
  const rib = S.L.c.rib[S.rn], k = (a[0] || '').toLowerCase(), ip = ip2n(a[0] || '');
  if (ip != null) {
    const e = lpm(rib, ip); if (!e) return '% Network not in table'; const nm = { C: 'connected', L: 'connected', S: 'static', O: 'ospf 1' }[e.code], via = e.nhs[0];
    return [`Routing entry for ${pk(e.p, e.m)}`, `  Known via "${nm}", distance ${e.ad}, metric ${e.met}${e.code === 'O' ? ', type intra area' : e.code === 'C' ? ' (connected, via interface)' : ''}`, ...(e.code === 'O' ? [`  Last update from ${n2ip(via.nh)} on ${longIf(via.ifn)}, 01:20:14 ago`] : []), '  Routing Descriptor Blocks:', ...e.nhs.flatMap((h, i) => [`  ${i ? ' ' : '*'} ${h.nh == null ? 'directly connected, via ' + longIf(h.ifn) : n2ip(h.nh) + (e.code === 'O' ? `, from ${n2ip(h.nh)}, 01:20:14 ago, via ${longIf(h.ifn)}` : '')}`, `      Route metric is ${e.met}, traffic share count is 1`])].join('\n');
  }
  const want = is(k, 'ospf') ? 'O' : is(k, 'static', 2) ? 'S' : is(k, 'connected') ? 'C' : null; if (k && !want) return INV; const o = [CODES], maj = {};
  for (const e of rib) { if (want && e.code !== want) continue; const f = e.p >>> 24, cl = f < 128 ? 8 : f < 192 ? 16 : 24; (maj[pk(netOf(e.p, len2mask(cl)), len2mask(cl))] ||= []).push(e); }
  for (const [net, es] of Object.entries(maj)) { const masks = new Set(es.map(e => e.m)).size, ind = '      '; o.push(`${ind}${net} is ${masks > 1 ? 'variably subnetted' : 'subnetted'}, ${es.length} subnets${masks > 1 ? `, ${masks} masks` : ''}`); for (const e of es) e.nhs.forEach((h, i) => o.push(i ? `${' '.repeat(18)}[${e.ad}/${e.met}] via ${n2ip(h.nh)}, 01:20:14, ${longIf(h.ifn)}` : `${pad(e.code, 9)}${pk(e.p, e.m)} ${h.nh == null ? 'is directly connected, ' + longIf(h.ifn) : `[${e.ad}/${e.met}] via ${n2ip(h.nh)}${e.code === 'O' ? ', 01:20:14, ' + longIf(h.ifn) : ''}`}`)); }
  return o.join('\n');
}
function showOspfNbr(S) {
  const r = R_(S), o = ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'];
  for (const sg of Object.values(S.L.c.segs)) { const me = sg.rt.find(x => x.r === r && x.i.ospf && !r.ospf.pass.includes(x.i.name)); if (me) for (const x of sg.rt) if (x.r !== r && x.i.ospf && !x.r.ospf.pass.includes(x.i.name)) { const lo = Object.values(x.r.ifs).find(i => i.name === 'Lo0'), dr = sg.rt.length > 1 && x.i.ip > me.i.ip; o.push(pad(n2ip(x.r.ospf.rid ?? (lo ? lo.ip : x.i.ip)), 16) + pad('  1', 6) + pad('FULL/' + (dr ? 'DR' : 'BDR'), 16) + pad('00:00:3' + (x.i.ip % 10), 12) + pad(n2ip(x.i.ip), 16) + longIf(me.i.name)); } }
  return o.join('\n');
}
const showAcl = (S, a) => Object.entries(R_(S).acl).filter(([n]) => !a[0] || n === a[0]).map(([n, l]) => `Standard IP access list ${n}\n` + l.map((e, i) => `    ${(i + 1) * 10} ${e.act} ${e.w === 0xFFFFFFFF ? 'any' : n2ip(e.p) + (e.w ? ', wildcard bits ' + n2ip(e.w) : '')}`).join('\n')).join('\n');
const brief = S => ['Interface              IP-Address      OK? Method Status                Protocol', ...Object.values(R_(S).ifs).map(i => { const u = R_(S).kind === 'switch' ? !i.shut : up(S.L, R_(S), i); return pad(longIf(i.name), 23) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + 'YES ' + pad(i.ip != null ? 'manual' : 'unset', 7) + pad(i.shut ? 'administratively down' : u ? 'up' : 'down', 22) + (u ? 'up' : 'down'); }), ...(R_(S).ports || []).map(p => pad(longIf(p.p), 23) + pad('unassigned', 16) + 'YES unset  ' + pad(p.to ? 'up' : 'down', 22) + (p.to ? 'up' : 'down'))].join('\n');
function showRun(S, a) {
  const t = runText(R_(S)); if (is(a[0], 'interface', 3)) { const p = pIf(a.slice(1)); if (!p) return a[1] ? INV : INC; const l = t.split('\n'), i = l.indexOf('interface ' + longIf(p.ifn)); if (i < 0) return INV; const e = l.indexOf('!', i), b = l.slice(i, e); return `Building configuration...\n\nCurrent configuration : ${b.join('\n').length} bytes\n!\n${b.join('\n')}\nend`; }
  if (a[0] && !is(a[0], 'all', 2)) return INV; return 'Building configuration...\n\nCurrent configuration : ' + t.length + ' bytes\n' + t;
}
function showMcast(S) { const r = R_(S); return `  Multicast Routing: ${r.mc ? 'enabled' : 'disabled'}\n  Multicast Multipath: disabled\n  Multicast Route limit: No limit\n  Multicast Triggered RPF check: enabled\n  Multicast Fallback group mode: Sparse`; }
const showVer = S => R_(S).kind === 'switch' ? `Cisco IOS XE Software, Version 17.12.04\nCisco IOS Software [Dublin], Catalyst L3 Switch Software (CAT9K_IOSXE), Version 17.12.4, RELEASE SOFTWARE (fc3)\n\n${R_(S).host} uptime is 12 weeks, 3 days, 4 hours, 11 minutes\n\ncisco C9300-24T (X86) processor with 1338934K/6147K bytes of memory.` : `Cisco IOS XE Software, Version 17.12.04\nCisco IOS Software [Dublin], Virtual XE Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc3)\n\n${R_(S).host} uptime is 6 weeks, 2 days, 7 hours, 42 minutes\n\ncisco C8000V (VXE) processor (revision VXE) with 2028465K/3075K bytes of memory.`;
const showDbg = S => { const d = R_(S).dbg, o = []; if (d.pim) o.push('IP multicast:', '  PIM debugging is on'); if (d.igmp) o.push(...(d.pim ? [] : ['IP multicast:']), '  IGMP debugging is on'); return o.join('\n'); };
const clock = () => { const d = new Date(); return `*${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')} CET ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()} ${d.getFullYear()}`; };
const showLog = S => ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'Log Buffer (8192 bytes):', '', ...R_(S).log].join('\n');

function doPing(S, a) {
  const r = R_(S), dst = ip2n(a[0]); if (dst == null) return a[0] ? INV : INC; let src = null, n = isMc(dst) ? 1 : 5, size = 100;
  for (let i = 1; i < a.length; i++) { if (is(a[i], 'source', 2)) { const p = pIf(a.slice(i + 1)); if (p) { const f = r.ifs[p.ifn]; if (!f || f.ip == null) return '% Invalid source interface - Interface does not exist or IP not enabled'; src = f.ip; i += p.used; } else { src = ip2n(a[i + 1]); if (src == null) return INV; if (!Object.values(r.ifs).some(f => f.ip === src)) return '% Invalid source address- IP address not on any of our up interfaces'; i++; } } else if (is(a[i], 'repeat')) { n = Math.min(20, +a[++i] || 1); } else if (is(a[i], 'size', 2)) size = +a[++i] || 100; else return INV; }
  const o = ['Type escape sequence to abort.', `Sending ${n}, ${size}-byte ICMP Echos to ${n2ip(dst)}, timeout is 2 seconds:`]; if (src != null) o.push(`Packet sent with a source address of ${n2ip(src)} `);
  if (isMc(dst)) {
    const f = src ?? (Object.values(r.ifs).find(i => i.pim && act(S.L, r, i)) || {}).ip; const got = f == null || !r.mc ? [] : NS.pingMc(S.L, S.rn, f, dst); o.push('');
    for (let k = 0; k < n; k++) o.push(got.length ? got.map((ip, j) => `Reply to request ${k} from ${n2ip(ip)}, ${2 + j + k % 2} ms`).join('\n') : '.'); return o.join('\n');
  }
  const w = walk(S.L, S.rn, dst); let ok = w.ok; if (ok && w.at.kind === 'router' && src != null) ok = walk(S.L, w.at.name, src).ok; const c = ok ? '!' : w.why === 'U' ? 'U.' : '.';
  o.push(c.repeat(n).slice(0, n), `Success rate is ${ok ? 100 : 0} percent (${ok ? n : 0}/${n})${ok ? ', round-trip min/avg/max = 1/2/4 ms' : ''}`); return o.join('\n');
}
function doTrace(S, a) { const d = ip2n(a[0]); if (d == null) return a[0] ? INV : INC; const w = walk(S.L, S.rn, d), o = ['Type escape sequence to abort.', `Tracing the route to ${n2ip(d)}`, 'VRF info: (vrf in name/id, vrf out name/id)']; w.hops.forEach((h, i) => o.push(`  ${i + 1} ${n2ip(h.ip)} ${i + 1} msec ${i + 1} msec ${i + 2} msec`)); if (!w.ok) o.push(`  ${w.hops.length + 1}  *  *  * `); return o.join('\n'); }

// ---------------------------------------------------------------- plan de données (MFIB) et inventaire
const MFLEG = `Entry Flags:    C - Directly Connected, S - Signal, IA - Inherit A flag,
                ET - Data Rate Exceeds Threshold, K - Keepalive
                DDE - Data Driven Event, HW - Hardware Installed
                ME - MoFRR ECMP entry, MNE - MoFRR Non-ECMP entry, MP - MFIB
                MoFRR Primary, RP - MRIB MoFRR Primary, P - MoFRR Primary
                MS  - MoFRR  Entry in Sync, MC - MoFRR entry in MoFRR Client.
I/O Item Flags: IC - Internal Copy, NP - Not platform switched,
                NS - Negate Signalling, SP - Signal Present,
                A - Accept, F - Forward, RA - MRIB Accept, RF - MRIB Forward,
                MA - MFIB Accept, A2 - Accept backup,
                RA2 - MRIB Accept backup, MA2 - MFIB Accept backup

Forwarding Counts: Pkt Count/Pkts per second/Avg Pkt Size/Kbits per second
Other counts:      Total/RPF failed/Other drops
I/O Item Counts:   HW Pkt Count/FS Pkt Count/PS Pkt Count   Egress Rate in pps
Default`;
// La MFIB est ce que le plan de données applique : une interface d'entrée (A, accept) et des sorties (F, forward)
function showMfib(S, a) {
  const no = notMc(S); if (no) return no; const g = a[0] ? ip2n(a[0]) : null; if (a[0] && g == null) return INV; const l = mrows(S).filter(e => g == null || e.g === g || e.s === g); if (g != null && !l.length) return `Group ${n2ip(g)} not found`; const o = [MFLEG];
  for (const e of l) {
    const n = e.flow && e.oil.length ? pkts(e) : 0, rate = n ? pps(e) : 0, sg = e.s != null; o.push(` (${sg ? n2ip(e.s) : '*'},${n2ip(e.g)}${e.wide ? '/' + e.len : ''}) Flags: ${sg || e.wide ? '' : 'C '}HW`, '   SW Forwarding: 0/0/0/0, Other: 0/0/0', `   HW Forwarding:   ${n}/${rate}/${n ? e.size : 0}/${n ? e.kbps : 0}, Other: 0/0/0`);
    for (const i of e.wide ? e.iifs : e.iif ? [e.iif] : []) o.push(`   ${longIf(i)} Flags: A${!sg && !e.bidir ? ' NS' : ''}${e.bidir && i === e.iif ? ' F' : ''}`); if (!e.iif && !sg && !e.bidir) o.push('   Tunnel0 Flags: A');
    for (const x of e.oil || []) if (!x.bidir) o.push(`   ${longIf(x.ifn)} Flags: F${x.kind === 'pim' && sg ? '' : ' NS'}`, `     Pkts: ${n}/0/0    Rate: ${rate} pps`);
  }
  return o.join('\n');
}
function showMemb(S, a) {
  const g = a[0] ? ip2n(a[0]) : null; if (a[0] && g == null) return INV; const o = ['Flags: A  - aggregate, T - tracked', '       L  - Local, S - static, V - virtual, R - Reported through v3', '       I - v3lite, U - Urd, M - SSM (S,G) channel', '       1,2,3 - The version of IGMP, the group is in', 'Channel/Group-Flags:', '       / - Filtering entry (Exclude mode (S,G), Include mode (G))', 'Reporter:', '       <mac-or-ip-address> - last reporter if group is not explicitly tracked', '       <n>/<m>      - <n> reporter in include mode, <m> reporter in exclude', '', ' Channel/Group                  Reporter        Uptime   Exp.  Flags  Interface'];
  for (const e of igRows(S)) { if (g != null && e.g !== g) continue; const src = e.es.filter(x => x.s != null), v = (R_(S).ifs[e.ifn] || {}).igv, l = e.es.some(x => x.kind === 'local'), st = e.es.some(x => x.kind === 'static'), row = (c, f, x) => o.push(' ' + pad(c, 31) + pad(n2ip(e.last), 16) + pad(age(e.t), 9) + pad(x ? 'stop' : left(e.t, 180, 60).slice(3), 6) + pad(f, 7) + e.ifn); row((src.length === e.es.length ? '/*,' : '*,') + n2ip(e.g), (e.es.some(x => x.v === 3) ? 3 : Math.min(2, v)) + (l ? 'L' : '') + (st ? 'S' : '') + 'A', src.length === e.es.length); for (const x of src) row(n2ip(x.s) + ',' + n2ip(e.g), 'RA' + (isSsm(R_(S), e.g) ? 'M' : '')); }
  return o.join('\n');
}
const rid = r => n2ip(r.ospf.rid ?? ((r.ifs.Lo0 || Object.values(r.ifs)[0]).ip || 0));
function showProt(S) { const r = R_(S), l = Object.values(r.ifs).filter(i => i.ospf && i.ip != null); return ['*** IP Routing is NSF aware ***', '', 'Routing Protocol is "ospf 1"', '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', '  Router ID ' + rid(r), '  Number of areas in this router is 1. 1 normal 0 stub 0 nssa', '  Maximum path: 4', '  Routing for Networks:', '  Routing on Interfaces Configured Explicitly (Area 0):', ...l.map(i => '    ' + longIf(i.name)), ...(r.ospf.pass.length ? ['  Passive Interface(s):', ...r.ospf.pass.map(p => '    ' + longIf(p))] : []), '  Routing Information Sources:', '    Gateway         Distance      Last Update', ...routers(S.L).filter(x => x !== r).map(x => '    ' + pad(rid(x), 16) + '     110      01:20:14'), '  Distance: (default is 110)'].join('\n'); }
function showCdp(S) { const r = R_(S), o = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone,', '                  D - Remote, C - CVTA, M - Two-port Mac Relay', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID']; let n = 0; for (const sg of Object.values(S.L.c.segs)) { const me = sg.rt.find(x => x.r === r && !x.i.name.startsWith('Lo')); if (me) for (const x of sg.rt) if (x.r !== r) { n++; o.push(pad(x.r.host, 17) + pad('Gig ' + me.i.name.slice(2), 18) + pad(130 + x.i.ip % 40, 11) + pad('R I', 12) + pad('C8000V', 10) + 'Gig ' + x.i.name.slice(2)); } } return [...o, '', 'Total cdp entries displayed : ' + n].join('\n'); }
function showOspfIf(S) { const r = R_(S); return ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C', ...Object.values(r.ifs).filter(i => i.ospf && act(S.L, r, i)).map(i => { const o = ((S.L.c.segs[segKey(i)] || {}).rt || []).filter(x => x.r !== r && x.i.ospf), n = i.name.startsWith('Lo') || r.ospf.pass.includes(i.name) ? 0 : o.length; return pad(i.name, 13) + pad('1', 6) + pad('0', 16) + pad(`${n2ip(i.ip)}/${bits(i.mask)}`, 19) + pad(i.cost ?? 1, 6) + pad(i.name.startsWith('Lo') ? 'LOOP' : !n ? 'DR' : i.ip > Math.max(...o.map(x => x.i.ip)) ? 'DR' : 'BDR', 6) + `${n}/${n}`; })].join('\n'); }
function showIfs(S, a) {
  const r = R_(S), p = pIf(a); if (a[0] && !p) return INV; if (p && !r.ifs[p.ifn]) return INV; const o = [], x = mrows(S).filter(e => e.s != null && e.flow);
  for (const i of Object.values(r.ifs)) { if (p && p.ifn !== i.name) continue; const u = up(S.L, r, i), lo = i.name.startsWith('Lo'), inn = x.filter(e => e.iif === i.name && u), out = x.filter(e => u && e.oil.some(z => z.ifn === i.name)), kb = l => l.reduce((n, e) => n + e.kbps, 0), pp = l => l.reduce((n, e) => n + pps(e), 0); o.push(`${longIf(i.name)} is ${i.shut ? 'administratively down' : u ? 'up' : 'down'}, line protocol is ${u ? 'up' : 'down'}`, `  Hardware is ${lo ? 'Loopback' : 'vNIC, address is 5254.00' + (i.ip % 256).toString(16).padStart(2, '0') + '.' + ((i.ip >>> 8) % 65536).toString(16).padStart(4, '0')}`, ...(i.desc ? ['  Description: ' + i.desc] : []), ...(i.ip != null ? [`  Internet address is ${n2ip(i.ip)}/${bits(i.mask)}`] : []), `  MTU ${lo ? 1514 : 1500} bytes, BW ${lo ? 8000000 : 1000000} Kbit/sec, DLY ${lo ? 5000 : 10} usec,`, '     reliability 255/255, txload 1/255, rxload 1/255', ...(lo ? [] : [`  5 minute input rate ${kb(inn) * 1000} bits/sec, ${pp(inn)} packets/sec`, `  5 minute output rate ${kb(out) * 1000} bits/sec, ${pp(out)} packets/sec`])); }
  return o.join('\n');
}

// ---------------------------------------------------------------- commutateur : show ip igmp snooping …
function showSnoop(S, a) {
  const w = R_(S), o = S.L.c.snoop[S.rn], v = w.vlan; let k = a[0] ? ['groups', 'querier', 'mrouter', 'vlan'].find(x => is(a[0], x)) : null; if (a[0] && !k) return INV;
  if (k === 'groups') return ['Vlan      Group                    Type        Version     Port List', '-----------------------------------------------------------------------', ...(o.on ? Object.entries(o.gr) : []).map(([g, e]) => pad(v, 10) + pad(g, 25) + pad(e.how, 12) + pad(e.v ? 'v' + e.v : '', 12) + e.ports.join(', '))].join('\n');
  if (k === 'mrouter') return ['Vlan    ports', '----    -----', ...(o.mr.length ? [lpad(v, 4) + '    ' + o.mr.map(m => `${m.p}(${m.how})`).join(', ')] : [])].join('\n');
  if (k === 'querier') { const q = o.q; if (a.slice(1).some(x => is(x, 'detail'))) return ['', 'Vlan      IP Address               IGMP Version   Port             ', '-------------------------------------------------------------', ...(q ? [pad(v, 10) + pad(n2ip(q.ip), 25) + pad('v' + q.v, 15) + q.port] : []), '', 'Global IGMP switch querier status', '--------------------------------------------------------', `admin state                    : ${w.sn.q.on ? 'Enabled' : 'Disabled'}`, `admin version                  : ${w.sn.q.ver}`, `source IP address              : ${n2ip(w.sn.q.addr || 0)}`, `query-interval (sec)           : ${w.sn.q.int}`, 'max-response-time (sec)        : 10', 'querier-timeout (sec)          : 120', 'tcn query count                : 2', 'tcn query interval (sec)       : 10'].join('\n'); return ['Vlan      IP Address               IGMP Version   Port             ', '-------------------------------------------------------------', ...(q ? [pad(v, 10) + pad(n2ip(q.ip), 25) + pad('v' + q.v, 15) + q.port] : [])].join('\n'); }
  const vl = w.sn.vl[v] || {}, G_ = ['Global IGMP Snooping configuration:', '-------------------------------------------', `IGMP snooping                : ${w.sn.on ? 'Enabled' : 'Disabled'}`, 'Global PIM Snooping          : Disabled', 'IGMPv3 snooping              : Enabled', 'Report suppression           : Enabled', 'TCN solicit query            : Disabled', 'TCN flood query count        : 2', 'Robustness variable          : 2', 'Last member query count      : 2', 'Last member query interval   : 1000', ''];
  return [...G_, `Vlan ${v}:`, '--------', `IGMP snooping                       : ${vl.off ? 'Disabled' : 'Enabled'}`, 'Pim Snooping                        : Disabled', `IGMPv2 immediate leave              : ${vl.imm ? 'Enabled' : 'Disabled'}`, 'Explicit host tracking              : Enabled', 'Multicast router learning mode      : pim-dvmrp', 'CGMP interoperability mode          : IGMP_ONLY', 'Robustness variable                 : 2', 'Last member query count             : 2', 'Last member query interval          : 1000'].join('\n');
}
const showVlan = S => { const w = R_(S); return ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------', '1    default                          active    ', pad(w.vlan, 5) + pad('ECRANS-STADE', 33) + pad('active', 10) + w.ports.map(p => p.p).join(', ')].join('\n'); };
const showStat = S => ['', 'Port         Name               Status       Vlan       Duplex  Speed Type', ...R_(S).ports.map(p => pad(p.p, 13) + pad((p.desc || '').slice(0, 18), 19) + pad(p.to ? 'connected' : 'notconnect', 13) + pad(R_(S).vlan, 11) + 'a-full a-1000 10/100/1000BaseTX')].join('\n');

// ---------------------------------------------------------------- tables de commandes par mode
const CMD = {}, SW = {};
const COMMON = [
  C_('show running-config', showRun, { rest: 1, cr: 1, sub: [['interface', 'Show interface configuration']] }),
  C_('show startup-config', S => R_(S).startup ? `Using ${R_(S).startup.length} out of 33554432 bytes\n${R_(S).startup}` : 'startup-config is not present'),
  C_('show ip interface brief', brief), C_('show version', showVer), C_('show clock', clock), C_('show logging', showLog), C_('show debugging', showDbg),
  C_('terminal length', () => '', { rest: 1 }), C_('exit', S => { S.mode = 'exec'; return ''; }), C_('ping', doPing, { rest: 1, ph: 'A.B.C.D [source <interface>] [repeat N]' }),
];
const EXECC = [...COMMON,
  C_('show ip mroute', showMroute, { rest: 1, cr: 1, ph: 'A.B.C.D', sub: [['active', 'Active multicast sources'], ['bidirectional', 'Show bidirectional multicast routes'], ['count', 'Route and packet count data'], ['sparse', 'Show sparse multicast routes'], ['ssm', 'Show SSM multicast routes'], ['summary', 'Provide abbreviated display']] }),
  C_('show ip pim neighbor', showNbr, { rest: 1, cr: 1, ph: '<interface>' }),
  C_('show ip pim interface', showPimIf, { rest: 1, cr: 1, ph: '<interface>', sub: [['df', 'Show Bidir Designated Forwarder'], ['detail', 'Show detailed information']] }),
  C_('show ip pim rp', showRp, { rest: 1, cr: 1, ph: 'A.B.C.D', sub: [['mapping', 'Show group-to-RP mappings']] }),
  C_('show ip pim rp-hash', (S, a) => { const g = ip2n(a[0]); if (!isMc(g)) return a[0] ? INV : INC; const b = S.L.c.bsr[S.rn], m = b && b.rps.length ? rpFor({ ...S.L, R: S.L.R }, { ...R_(S), rps: [] }, g) : null; return m ? `  RP ${n2ip(m.rp)} (?), v2\n    Info source: ${n2ip(m.src)} (?), via bootstrap, priority ${m.prio}, holdtime 150\n  PIMv2 Hash Value (mask 0.0.0.0)` : 'No RP for group ' + n2ip(g); }, { rest: 1, ph: 'A.B.C.D' }),
  C_('show ip pim bsr-router', showBsr), C_('show ip pim tunnel', showTunnel),
  C_('show ip igmp groups', showGroups, { rest: 1, cr: 1, ph: 'A.B.C.D', sub: [['detail', 'Show detailed group information']] }),
  C_('show ip igmp interface', showIgIf, { rest: 1, cr: 1, ph: '<interface>' }),
  C_('show ip rpf', showRpf, { rest: 1, ph: 'A.B.C.D' }),
  C_('show ip msdp summary', showMsdpSum), C_('show ip msdp peer', showMsdpPeer, { rest: 1, cr: 1, ph: 'A.B.C.D' }), C_('show ip msdp sa-cache', showSa, { rest: 1, cr: 1, ph: 'A.B.C.D' }),
  C_('show ip msdp count', S => { const o = {}; saN(S).forEach(x => { o[x.peer] = (o[x.peer] || 0) + 1; }); return ['SA State per Peer Counters, <Peer>: <# SA learned>', ...mPeers(S).map(([ip]) => `    ${ip}: ${o[ip] || 0}`), '', `SA State per ASN Counters, <asn>: <# sources>/<# groups>`, `    Total entries: ${saN(S).length}`].join('\n'); }),
  C_('show ip multicast', showMcast), C_('show ip mfib', showMfib, { rest: 1, cr: 1, ph: 'A.B.C.D' }),
  C_('show ip igmp membership', showMemb, { rest: 1, cr: 1, ph: 'A.B.C.D' }), C_('show ip protocols', showProt), C_('show cdp neighbors', showCdp), C_('show interfaces', showIfs, { rest: 1, cr: 1, ph: '<interface>' }), C_('show ip ospf interface brief', showOspfIf),
  C_('show ip route', showRoute, { rest: 1, cr: 1, ph: 'A.B.C.D', sub: [['connected', 'Connected'], ['ospf', 'Open Shortest Path First (OSPF)'], ['static', 'Static routes']] }),
  C_('show ip ospf neighbor', showOspfNbr), C_('show ip access-lists', showAcl, { rest: 1, cr: 1, ph: 'WORD' }), C_('show access-lists', showAcl, { rest: 1, cr: 1, ph: 'WORD' }),
  C_('traceroute', doTrace, { rest: 1, ph: 'A.B.C.D' }), C_('mtrace', doMtrace, { rest: 1, ph: 'A.B.C.D (source) [A.B.C.D (destination)] [A.B.C.D (group)]' }),
];
const saveCfg = S => { const r = R_(S); r.startup = runText(r); return 'Building configuration...\n[OK]'; };
const toConfT = S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; };
const PRIV = [C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('configure terminal', toConfT), C_('write memory', saveCfg), C_('copy running-config startup-config', S => { S.pending = 'copy'; return { ask: 'Destination filename [startup-config]? ' }; })];
const dbg = (k, t) => S => { R_(S).dbg[k] = true; return `${t} debugging is on`; };
CMD.exec = [...EXECC, C_('enable', S => { S.mode = 'priv'; return ''; })];
CMD.priv = [...EXECC, ...PRIV,
  C_('clear ip mroute', (S, a) => { if (!a[0]) return INC; const g = a[0] === '*' ? null : ip2n(a[0]); if (a[0] !== '*' && g == null) return INV; for (const k of Object.keys(S.L.st.t)) { const p = k.split('|'); if (p[0] === S.rn && (g == null || +p[2] === g)) delete S.L.st.t[k]; } S.L.st.pings = S.L.st.pings.filter(p => g != null && p.g !== g); compute(S.L); return ''; }, { rest: 1, ph: '*|A.B.C.D' }),
  C_('clear ip igmp group', S => { for (const k of Object.keys(S.L.st.t)) if (k.startsWith('g|' + S.rn + '|')) delete S.L.st.t[k]; compute(S.L); return ''; }, { rest: 1, cr: 1 }),
  C_('clear ip msdp peer', (S, a) => a[0] ? (R_(S).msdp.peers[a[0]] ? '' : 'Peer not found') : INC, { rest: 1, ph: 'A.B.C.D' }), C_('clear ip msdp sa-cache', () => '', { rest: 1, cr: 1 }),
  C_('debug ip pim', dbg('pim', 'PIM'), { rest: 1, cr: 1 }), C_('debug ip igmp', dbg('igmp', 'IGMP'), { rest: 1, cr: 1 }), C_('undebug all', S => { R_(S).dbg = {}; return 'All possible debugging has been turned off'; }),
];
const ENDC = [C_('end', S => { S.mode = 'priv'; return ''; })], back = S => { S.mode = 'conf'; return ''; };
const cur = S => R_(S).ifs[S.ctx.ifn];
const aclName = (a, k) => a[k] && !['override', 'bidir'].some(w => is(a[k], w, 2)) ? a[k] : null;
const WARN = 'WARNING: "ip multicast-routing" is not configured,\n         IP Multicast packets will not be forwarded.';
function rpAddr(S, a, n) {
  const r = R_(S), ip = ip2n(a[0]); if (ip == null) return a[0] ? INV : INC; if (isMc(ip)) return INV; const acl = aclName(a, 1), rest = a.slice(acl ? 2 : 1); let ovr = false, bidir = false;
  for (const w of rest) { if (is(w, 'override')) ovr = true; else if (is(w, 'bidir')) bidir = true; else return INV; }
  if (n) { r.rps = r.rps.filter(x => x.rp !== ip); return ''; }
  if (bidir && !r.bidir) { r.rps = r.rps.filter(x => x.rp !== ip); r.rps.push({ rp: ip, acl, ovr, bidir }); return S.L.quiet ? '' : 'NOTE : « ip pim bidir-enable » n\'est pas configuré sur ce routeur : il ne participe pas à l\'élection du DF.'; }
  r.rps = r.rps.filter(x => x.rp !== ip); r.rps.push({ rp: ip, acl, ovr, bidir }); return ''; // une même adresse ne porte qu'un seul mode : la dernière commande remplace la précédente
}
const pimMode = m => (S, a, n) => { const i = cur(S); if (n) { i.pim = null; return ''; } if (i.ip == null) return '% PIM requires an IP address on the interface'; i.pim = m; return R_(S).mc || S.L.quiet ? '' : WARN; };
const joinCmd = f => (S, a, n) => { const i = cur(S), g = ip2n(a[0]); if (g == null) return a[0] ? INV : INC; if (!isMc(g)) return '% Invalid multicast group address'; let s = null; if (a[1]) { if (!is(a[1], 'source')) return INV; s = ip2n(a[2]); if (s == null) return a[2] ? INV : INC; } i[f] = i[f].filter(x => !(x.g === g && x.s === s)); if (!n) i[f].push({ g, s }); return ''; };
function aclLine(S, l, a, n) {
  let k = 0; if (/^\d+$/.test(a[0] || '')) { if (n && a.length === 1) { l.splice(+a[0] / 10 - 1, 1); return ''; } k = 1; } const ac = ['permit', 'deny'].find(w => is(a[k], w)); if (!ac) return a[k] ? INV : INC; let p, w;
  if (is(a[k + 1], 'any')) { p = 0; w = 0xFFFFFFFF; } else if (is(a[k + 1], 'host')) { p = ip2n(a[k + 2]); w = 0; } else { p = ip2n(a[k + 1]); w = a[k + 2] ? ip2n(a[k + 2]) : 0; } if (p == null || w == null) return a[k + 1] ? INV : INC;
  p = (p & ~w) >>> 0; const j = l.findIndex(e => e.p === p && e.w === w); if (j >= 0) l.splice(j, 1); if (!n) l.push({ act: ac, p, w }); return '';
}
function msdpCmd(S, a, n) {
  const M = R_(S).msdp, k = ['peer', 'mesh-group', 'originator-id', 'description', 'password', 'shutdown', 'cache-sa-state'].find(w => is(a[0], w, 1)); if (!k) return a[0] ? INV : INC;
  if (k === 'cache-sa-state') return '';
  if (k === 'peer') { const ip = a[1]; if (ip2n(ip) == null) return ip ? INV : INC; if (n) { delete M.peers[ip]; for (const g of Object.keys(M.mesh)) { M.mesh[g] = M.mesh[g].filter(x => x !== ip); if (!M.mesh[g].length) delete M.mesh[g]; } return ''; } let cs = null, i = 2; if (is(a[2], 'connect-source')) { const p = pIf(a.slice(3)); if (!p) return a[3] ? INV : INC; if (!R_(S).ifs[p.ifn]) return INV; cs = p.ifn; i = 3 + p.used; } if (a[i] && !is(a[i], 'remote-as')) return INV; M.peers[ip] = { ...(M.peers[ip] || {}), cs }; return ''; }
  if (k === 'mesh-group') { const g = a[1], ip = a[2]; if (!g || !ip) return INC; if (ip2n(ip) == null) return INV; if (n) { M.mesh[g] = (M.mesh[g] || []).filter(x => x !== ip); if (!M.mesh[g].length) delete M.mesh[g]; return ''; } if (!M.peers[ip]) return `% ${ip} is not configured as an MSDP peer`; (M.mesh[g] ||= []).includes(ip) || M.mesh[g].push(ip); return ''; }
  if (k === 'originator-id') { if (n) { M.orig = null; return ''; } const p = pIf(a.slice(1)); if (!p || !R_(S).ifs[p.ifn]) return a[1] ? INV : INC; M.orig = p.ifn; return ''; }
  const ip = k === 'password' ? a[2] : a[1], P = M.peers[ip]; if (ip2n(ip) == null) return ip ? INV : INC; if (!P) return `% ${ip} is not configured as an MSDP peer`;
  if (k === 'description') P.desc = n ? '' : a.slice(2).join(' '); else if (k === 'shutdown') P.shut = !n; else P.pw = n ? '' : a.slice(/^[07]$/.test(a[3] || '') && a[4] ? 4 : 3).join(' '); return '';
}
const statRoute = (f, d) => (S, a, n) => { const r = R_(S), p = ip2n(a[0]), m = ip2n(a[1]); if (p == null || m == null) return a[1] ? INV : INC; if (!validMask(m)) return INV; const pp = netOf(p, m); if (pp !== p) return '%Inconsistent address and mask'; if (n) { const nh = ip2n(a[2] || ''); r[f] = r[f].filter(x => !(x.p === p && x.m === m && (nh == null || x.nh === nh))); return ''; } const nh = ip2n(a[2]); if (nh == null) return a[2] ? (normIf(a[2]) ? '% (simulateur) Indique l\'adresse du prochain saut plutôt que l\'interface.' : INV) : INC; const ad = a[3] ? +a[3] : d; if (!(ad >= 0 && ad <= 255)) return INV; r[f] = r[f].filter(x => !(x.p === p && x.m === m && (f === 'mroutes' || x.nh === nh))); r[f].push({ p, m, nh, ad }); return ''; };
const hostn = C_('hostname', (S, a, n) => { if (!n && !a[0]) return INC; R_(S).host = n ? R_(S).name : a[0]; return ''; }, { rest: 1, ph: 'WORD' });
CMD.conf = [hostn,
  C_('interface', (S, a, n) => { const p = pIf(a), r = R_(S); if (!p) return a[0] ? INV : INC; if (n) { if (!p.ifn.startsWith('Lo') || !r.ifs[p.ifn]) return INV; delete r.ifs[p.ifn]; return ''; } if (!r.ifs[p.ifn]) { if (!p.ifn.startsWith('Lo')) return INV; r.ifs[p.ifn] = mkIf(p.ifn); } S.mode = 'if'; S.ctx.ifn = p.ifn; return ''; }, { rest: 1, ph: '<interface>' }),
  C_('ip multicast-routing', (S, a, n) => { if (a[0] && !is(a[0], 'distributed')) return INV; R_(S).mc = !n; return ''; }, { rest: 1, cr: 1, sub: [['distributed', 'Distributed multicast switching']] }),
  C_('ip pim rp-address', rpAddr, { rest: 1, ph: 'A.B.C.D [ACL] [override] [bidir]' }),
  C_('ip pim ssm', (S, a, n) => { const r = R_(S); if (n) { r.ssm = null; return ''; } if (is(a[0], 'default')) r.ssm = 'default'; else if (is(a[0], 'range')) { if (!a[1]) return INC; r.ssm = a[1]; } else return a[0] ? INV : INC; return ''; }, { rest: 1, sub: [['default', 'Use 232/8 group range for SSM'], ['range', 'ACL for group range to be used for SSM']] }),
  C_('ip pim bidir-enable', (S, a, n) => { R_(S).bidir = !n; return ''; }),
  C_('ip pim spt-threshold', (S, a, n) => { if (n || a[0] === '0') { R_(S).spt = null; return ''; } if (!is(a[0], 'infinity')) return a[0] ? INV : INC; R_(S).spt = 'infinity'; return ''; }, { rest: 1, sub: [['0', 'Traffic rate in kilobits per second'], ['infinity', 'Never switch to source-tree']] }),
  C_('ip pim bsr-candidate', (S, a, n) => { const r = R_(S); if (n) { r.bsrC = null; return ''; } const p = pIf(a); if (!p) return a[0] ? INV : INC; const f = r.ifs[p.ifn]; if (!f || f.ip == null) return INV; r.bsrC = { ifn: p.ifn, prio: +(a[p.used + 1] || 0) }; return f.pim ? '' : `(simulateur) PIM n'est pas activé sur ${longIf(p.ifn)} : la candidature reste sans effet.`; }, { rest: 1, ph: '<interface> [hash-mask-length] [priority]' }),
  C_('ip pim rp-candidate', (S, a, n) => { const r = R_(S), p = pIf(a); if (!p) return a[0] ? INV : INC; r.rpC = r.rpC.filter(c => c.ifn !== p.ifn); if (n) return ''; const f = r.ifs[p.ifn]; if (!f || f.ip == null) return INV; const c = { ifn: p.ifn, acl: null, prio: 0, bidir: false }; for (let i = p.used; i < a.length; i++) { if (is(a[i], 'group-list')) c.acl = a[++i]; else if (is(a[i], 'priority')) c.prio = +a[++i]; else if (is(a[i], 'interval')) i++; else if (is(a[i], 'bidir')) c.bidir = true; else return INV; } r.rpC.push(c); return f.pim ? '' : `(simulateur) PIM n'est pas activé sur ${longIf(p.ifn)} : la candidature reste sans effet.`; }, { rest: 1, ph: '<interface> [group-list ACL] [priority N] [bidir]' }),
  C_('ip pim send-rp-announce', (S, a, n) => { const r = R_(S), p = pIf(a); if (!p) return a[0] ? INV : INC; r.arA = r.arA.filter(c => c.ifn !== p.ifn); if (n) return ''; const c = { ifn: p.ifn, scope: 16, acl: null, bidir: false }; if (!is(a[p.used], 'scope')) return a[p.used] ? INV : INC; for (let i = p.used; i < a.length; i++) { if (is(a[i], 'scope')) c.scope = +a[++i]; else if (is(a[i], 'group-list')) c.acl = a[++i]; else if (is(a[i], 'interval')) i++; else if (is(a[i], 'bidir')) c.bidir = true; else return INV; } if (!(c.scope >= 1 && c.scope <= 255)) return INC; if (!r.ifs[p.ifn] || r.ifs[p.ifn].ip == null) return INV; r.arA.push(c); return r.ifs[p.ifn].pim ? '' : `(simulateur) PIM n'est pas activé sur ${longIf(p.ifn)} : l'annonce reste sans effet.`; }, { rest: 1, ph: '<interface> scope <1-255> [group-list ACL]' }),
  C_('ip pim send-rp-discovery', (S, a, n) => { const r = R_(S); if (n) { r.arD = null; return ''; } const p = pIf(a), k = p ? p.used : 0; if (!is(a[k], 'scope') || !(+a[k + 1] >= 1)) return a[k] && !is(a[k], 'scope') ? INV : INC; const f = p ? p.ifn : 'Lo0'; if (!r.ifs[f]) return INV; r.arD = f; return ''; }, { rest: 1, ph: '<interface> scope <1-255>' }),
  C_('ip pim autorp listener', (S, a, n) => { R_(S).arL = !n; return ''; }),
  C_('ip msdp', msdpCmd, { rest: 1, sub: [['description', 'Peer specific description'], ['mesh-group', 'Configure an MSDP mesh-group'], ['originator-id', 'Configure MSDP Originator ID'], ['password', 'MSDP peer on which the password is to be set'], ['peer', 'Configure an MSDP peer'], ['shutdown', 'Administratively shutdown MSDP peer']] }),
  C_('ip mroute', statRoute('mroutes', 0), { rest: 1, ph: 'A.B.C.D (source) A.B.C.D (masque) A.B.C.D (voisin RPF) [distance]' }), C_('ip route', statRoute('routes', 1), { rest: 1, ph: 'A.B.C.D A.B.C.D A.B.C.D [distance]' }),
  C_('ip access-list standard', (S, a, n) => { if (!a[0]) return INC; if (n) { delete R_(S).acl[a[0]]; return ''; } R_(S).acl[a[0]] ||= []; S.mode = 'acl'; S.ctx.acl = a[0]; return ''; }, { rest: 1, ph: '<1-99>|WORD' }),
  C_('access-list', (S, a, n) => { if (!(+a[0] >= 1 && +a[0] <= 99)) return a[0] ? INV : INC; if (n) { delete R_(S).acl[a[0]]; return ''; } return aclLine(S, R_(S).acl[a[0]] ||= [], a.slice(1), false); }, { rest: 1, ph: '<1-99> permit|deny A.B.C.D [A.B.C.D]' }),
  C_('router ospf', (S, a, n) => { if (a[0] !== '1') return a[0] ? '% (simulateur) Ce réseau utilise le processus OSPF 1.' : INC; if (n) return '% (simulateur) OSPF porte le réseau d\'Aurora : on n\'y touche pas dans ce cours.'; S.mode = 'rtr'; return ''; }, { rest: 1, ph: '<1-65535>' }),
  C_('exit', S => { S.mode = 'priv'; return ''; }), ...ENDC];
CMD.if = [
  C_('ip address', (S, a, n) => { const i = cur(S); if (n) { i.ip = i.mask = null; i.pim = null; return ''; } const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null || m == null || !validMask(m)) return a[1] ? INV : INC; i.ip = ip; i.mask = m; return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
  C_('ip pim sparse-mode', pimMode('sparse-mode')), C_('ip pim sparse-dense-mode', pimMode('sparse-dense-mode')), C_('ip pim dense-mode', pimMode('dense-mode')),
  C_('ip pim dr-priority', (S, a, n) => { if (n) { cur(S).drp = 1; return ''; } const v = +a[0]; if (!a[0]) return INC; if (!(v >= 0 && v <= 4294967294)) return INV; cur(S).drp = v; return ''; }, { rest: 1, ph: '<0-4294967294>' }),
  C_('ip igmp version', (S, a, n) => { const v = n ? 2 : +a[0]; if (![1, 2, 3].includes(v)) return a[0] ? INV : INC; cur(S).igv = v; return ''; }, { rest: 1, ph: '<1-3>' }),
  C_('ip igmp join-group', joinCmd('joins'), { rest: 1, ph: 'A.B.C.D [source A.B.C.D]' }), C_('ip igmp static-group', joinCmd('stat'), { rest: 1, ph: 'A.B.C.D [source A.B.C.D]' }),
  C_('ip igmp access-group', (S, a, n) => { if (!n && !a[0]) return INC; cur(S).acg = n ? null : a[0]; return ''; }, { rest: 1, ph: '<1-99>|WORD' }),
  C_('ip igmp query-interval', (S, a, n) => { const v = n ? 60 : +a[0]; if (!(v >= 1 && v <= 18000)) return a[0] ? INV : INC; cur(S).qint = v; return ''; }, { rest: 1, ph: '<1-18000>' }),
  C_('ip ospf cost', (S, a, n) => { const v = n ? null : +a[0]; if (!n && !(v >= 1 && v <= 65535)) return a[0] ? INV : INC; cur(S).cost = v; return ''; }, { rest: 1, ph: '<1-65535>' }),
  C_('ip ospf 1 area 0', (S, a, n) => { cur(S).ospf = !n; return ''; }),
  C_('shutdown', (S, a, n) => { cur(S).shut = !n; return ''; }), C_('description', (S, a, n) => { cur(S).desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }), C_('exit', back), ...ENDC];
CMD.rtr = [C_('router-id', (S, a, n) => { const v = n ? null : ip2n(a[0]); if (!n && v == null) return a[0] ? INV : INC; R_(S).ospf.rid = v; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('passive-interface', (S, a, n) => { const p = pIf(a), o = R_(S).ospf; if (!p || !R_(S).ifs[p.ifn]) return a[0] ? INV : INC; o.pass = o.pass.filter(x => x !== p.ifn); if (!n) o.pass.push(p.ifn); return ''; }, { rest: 1, ph: '<interface>' }), C_('exit', back), ...ENDC];
CMD.acl = [...['permit', 'deny'].map(w => C_(w, (S, a, n) => aclLine(S, R_(S).acl[S.ctx.acl], [w, ...a], n), { rest: 1, ph: 'A.B.C.D [A.B.C.D (masque générique)] | any | host A.B.C.D' })), C_('exit', back), ...ENDC];
// Commutateur Catalyst
const SHOWSW = [...COMMON, C_('show ip igmp snooping', showSnoop, { rest: 1, cr: 1, sub: [['groups', 'IGMP snooping group information'], ['mrouter', 'IGMP snooping mrouter information'], ['querier', 'IGMP snooping querier information'], ['vlan', 'IGMP snooping VLAN information']] }), C_('show vlan brief', showVlan), C_('show interfaces status', showStat)];
SW.exec = [...SHOWSW, C_('enable', S => { S.mode = 'priv'; return ''; })]; SW.priv = [...SHOWSW, ...PRIV];
function snCmd(S, a, n) {
  const w = R_(S), q = w.sn.q; if (!a.length) { w.sn.on = !n; return ''; }
  if (is(a[0], 'querier')) { const b = a.slice(1); if (!b.length) { q.on = !n; return ''; } if (is(b[0], 'address')) { const ip = n ? null : ip2n(b[1]); if (!n && ip == null) return b[1] ? INV : INC; q.addr = ip; return ''; } if (is(b[0], 'version')) { const v = n ? 2 : +b[1]; if (![1, 2, 3].includes(v)) return INV; q.ver = v; return ''; } if (is(b[0], 'query-interval')) { const v = n ? 60 : +b[1]; if (!(v >= 1 && v <= 18000)) return INV; q.int = v; return ''; } return INV; }
  if (!is(a[0], 'vlan')) return INV; const v = +a[1]; if (!v) return a[1] ? INV : INC; if (v !== w.vlan) return `% (simulateur) Seul le VLAN ${w.vlan} existe sur ce commutateur.`; const x = w.sn.vl[v] ||= {}, b = a.slice(2);
  if (!b.length) { x.off = n; return ''; } if (is(b[0], 'immediate-leave')) { x.imm = !n; return ''; } if (is(b[0], 'querier')) { if (is(b[1], 'address')) { const ip = n ? null : ip2n(b[2]); if (!n && ip == null) return INV; x.qaddr = ip; return ''; } x.q = !n; return ''; }
  if (is(b[0], 'mrouter')) { const p = pIf(b.slice(2)); if (!is(b[1], 'interface') || !p) return b[2] ? INV : INC; x.mr = (x.mr || []).filter(z => z !== p.ifn); if (!n) x.mr.push(p.ifn); return ''; }
  if (is(b[0], 'static')) { const g = ip2n(b[1]), p = pIf(b.slice(3)); if (!isMc(g) || !is(b[2], 'interface') || !p) return b[3] ? INV : INC; const s = x.stat ||= {}; s[b[1]] = (s[b[1]] || []).filter(z => z !== p.ifn); if (!n) s[b[1]].push(p.ifn); if (!s[b[1]].length) delete s[b[1]]; return ''; }
  return INV;
}
SW.conf = [hostn, C_('ip igmp snooping', snCmd, { rest: 1, cr: 1, sub: [['querier', 'IGMP querier configuration'], ['vlan', 'IGMP Snooping enable for vlan']] }),
  C_('interface', (S, a) => { const p = pIf(a), w = R_(S); if (!p) return a[0] ? INV : INC; if (p.ifn.startsWith('Vl')) { if (p.ifn !== 'Vl' + w.vlan) return `% (simulateur) Seule l'interface Vlan${w.vlan} est utile ici.`; w.ifs[p.ifn] ||= mkIf(p.ifn); } else if (!w.ports.some(x => x.p === p.ifn)) return INV; S.mode = 'if'; S.ctx.ifn = p.ifn; return ''; }, { rest: 1, ph: '<interface>' }), C_('exit', S => { S.mode = 'priv'; return ''; }), ...ENDC];
const swIf = f => (S, a, n) => cur(S) ? f(cur(S), a, n) : INV;
SW.if = [C_('ip address', swIf((i, a, n) => { if (n) { i.ip = i.mask = null; return ''; } const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null || m == null || !validMask(m)) return a[1] ? INV : INC; i.ip = ip; i.mask = m; return ''; }), { rest: 1, ph: 'A.B.C.D A.B.C.D' }), C_('shutdown', swIf((i, a, n) => { i.shut = !n; return ''; })), C_('description', (S, a, n) => { const t = cur(S) || R_(S).ports.find(p => p.p === S.ctx.ifn); t.desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }), C_('exit', back), ...ENDC];
const cmds = S => (R_(S).kind === 'switch' ? SW : CMD)[S.mode] || [];

const HELP = { show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', mtrace: 'Trace reverse multicast path from destination to source', clear: 'Reset functions', debug: 'Debugging functions (see also \'undebug\')', undebug: 'Disable debugging functions (see also \'debug\')', write: 'Write running configuration to memory, network, or terminal', memory: 'Write to NV memory', copy: 'Copy from one file to another', terminal: 'Set terminal line parameters', exit: 'Exit from the EXEC', end: 'Exit from configure mode', no: 'Negate a command or set its defaults', hostname: 'Set system\'s network name', interface: 'Select an interface to configure', router: 'Enable a routing process', description: 'Interface specific description', shutdown: 'Shutdown the selected interface', 'access-list': 'Add an access list entry', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', version: 'System hardware and software status', logging: 'Show the contents of logging buffers', clock: 'Display the system clock', debugging: 'State of each debugging option', permit: 'Specify packets to forward', deny: 'Specify packets to reject', 'router-id': 'router-id for this OSPF process (in IP address format)', 'passive-interface': 'Suppress routing updates on an interface', vlan: 'VTP VLAN status', interfaces: 'Interface status and configuration',
  'show ip': 'IP information', 'clear ip': 'IP', 'debug ip': 'IP information', 'conf ip': 'Global IP configuration subcommands', 'if ip': 'Interface Internet Protocol config commands', 'show ip mroute': 'IP multicast routing table', 'show ip pim': 'PIM information', 'show ip igmp': 'IGMP information', 'show ip msdp': 'Multicast Source Discovery Protocol (MSDP)', 'show ip rpf': 'Display RPF information for multicast source', 'show ip route': 'IP routing table', 'show ip multicast': 'Multicast global information', 'show ip interface': 'IP interface status and configuration', 'show ip ospf': 'OSPF information', 'show ip access-lists': 'List IP access lists', 'show access-lists': 'List access lists',
  'show ip pim neighbor': 'PIM neighbor information', 'show ip pim interface': 'PIM interface information', 'show ip pim rp': 'PIM Rendezvous Point (RP) information', 'show ip pim rp-hash': 'RP to be chosen based on group selected', 'show ip pim bsr-router': 'Bootstrap router (v2)', 'show ip pim tunnel': 'Register tunnels', 'show ip igmp groups': 'IGMP group membership information', 'show ip igmp interface': 'IGMP interface information', 'show ip igmp snooping': 'Snooping info on Catalyst Vlans', 'show ip msdp summary': 'MSDP Peer Summary', 'show ip msdp peer': 'MSDP Peer Status', 'show ip msdp sa-cache': 'MSDP Source-Active Cache', 'show ip msdp count': 'SA count per AS', 'show ip mfib': 'IP multicast forwarding information base', 'show ip igmp membership': 'IGMP membership information for forwarding', 'show ip protocols': 'IP routing protocol process parameters and statistics', 'show cdp': 'CDP information', 'if ip igmp access-group': 'IGMP group access group',
  'conf ip multicast-routing': 'Enable IP multicast forwarding', 'conf ip pim': 'PIM global commands', 'conf ip msdp': 'MSDP global commands', 'conf ip mroute': 'Configure static multicast routes', 'conf ip route': 'Establish static routes', 'conf ip access-list': 'Named access-list', 'conf ip igmp': 'IGMP global configuration', 'conf ip pim rp-address': 'PIM RP-address (Rendezvous Point)', 'conf ip pim ssm': 'Configure Source Specific Multicast', 'conf ip pim bidir-enable': 'Enable Bidir-PIM', 'conf ip pim spt-threshold': 'Source-tree switching threshold', 'conf ip pim bsr-candidate': 'Candidate bootstrap router (candidate BSR)', 'conf ip pim rp-candidate': 'To be a PIMv2 RP candidate', 'conf ip pim send-rp-announce': 'Auto-RP send RP announcement', 'conf ip pim send-rp-discovery': 'Auto-RP send RP discovery message (as RP-mapping agent)', 'conf ip pim autorp': 'Configure AutoRP global operations', standard: 'Standard Access List', listener: 'Allow AutoRP packets across sparse mode interface',
  'if ip address': 'Set the IP address of an interface', 'if ip pim': 'PIM interface commands', 'if ip igmp': 'IGMP interface commands', 'if ip ospf': 'OSPF interface commands', 'if ip pim sparse-mode': 'Enable PIM sparse-mode operation', 'if ip pim sparse-dense-mode': 'Enable PIM sparse-dense-mode operation', 'if ip pim dense-mode': 'Enable PIM dense-mode operation', 'if ip pim dr-priority': 'PIM router DR priority', 'if ip igmp version': 'IGMP version', 'if ip igmp join-group': 'IGMP join multicast group', 'if ip igmp static-group': 'IGMP static multicast group', 'if ip igmp query-interval': 'IGMP host query interval', 'if ip ospf cost': 'Interface cost', 'debug ip pim': 'PIM protocol activity', 'debug ip igmp': 'IGMP protocol activity', 'clear ip mroute': 'Delete multicast route table entries', 'clear ip igmp': 'IGMP clear commands', 'clear ip msdp': 'Clear MSDP', all: 'Enable all debugging', brief: 'Brief summary of IP status and configuration', status: 'Show interface line status' };

// ---------------------------------------------------------------- analyse de la ligne
function prompt(S) { if (S.hostSh) return `quentin@${R_(S).host}:~$ `; return S.pending === 'copy' ? 'Destination filename [startup-config]? ' : R_(S).host + MODES[S.mode]; }
const tok = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); let best = null;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i === c.w.length && (!best || c.w.length > best.w.length || (c.w.length === best.w.length && c.w.every((w, j) => w === lt[j])))) best = c; }
  if (best) { for (let i = 0; i < best.w.length; i++) { if (best.w[i] === lt[i]) continue; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i])); if (alts.size > 1) return { err: 'amb' }; } if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length }; return { c: best, args: toks.slice(best.w.length) }; }
  let maxI = 0, partial = false; for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) { const i = lt.length - 1, alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))).map(c => c.w.slice(0, i + 1).join(' '))); if (alts.size > 1 && ![...alts].some(a => a.split(' ')[i] === lt[i])) return { err: 'amb' }; return { err: 'inc' }; }
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) { const t = tok(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat(prompt(S).length + idx) + '^\n% Invalid input detected at \'^\' marker.'; }
function pipes(text, ps) {
  let l = text.split('\n');
  for (const p of ps) {
    const t = tok(p); if (!t.length) continue; const k = t[0]; let re; try { re = new RegExp(t.slice(1).join(' ')); } catch (e) { re = new RegExp(t.slice(1).join(' ').replace(/[+?^${}()|[\]\\*]/g, '\\$&')); }
    if (is(k, 'include')) l = l.filter(x => re.test(x)); else if (is(k, 'exclude')) l = l.filter(x => !re.test(x)); else if (is(k, 'begin')) { const i = l.findIndex(x => re.test(x)); l = i < 0 ? [] : l.slice(i); }
    else if (is(k, 'section')) { const o = []; let on = false; for (const x of l) { if (!/^\s/.test(x)) on = re.test(x); if (on) o.push(x); } l = o; } else if (is(k, 'count')) l = ['Number of lines which match regexp = ' + l.filter(x => re.test(x)).length]; else return '% Invalid input detected at \'^\' marker.';
  }
  return l.join('\n');
}
const NEEDEN = '% Commande disponible en mode privilégié — tape « enable » d\'abord.';
function exec(S, line) {
  const L = S.L; if (S.hostSh) return shExec(S, line);
  if (S.pending === 'copy') { S.pending = null; const a = line.trim(); return { out: a && !/^startup-config$/i.test(a) ? `%Error opening ${a} (Permission denied)` : saveCfg(S) }; }
  if (/^\s*!/.test(line)) return { out: '' };
  const [cmd, ...pp] = line.split('|'), mode = S.mode; let t = tok(cmd); if (!t.length) return { out: '' };
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const ctx = S.ctx; S.mode = 'priv'; const r = exec(S, t.slice(1).join(' ') + (pp.length ? '|' + pp.join('|') : '')); if (S.mode === 'priv') { S.mode = mode; S.ctx = ctx; } return r; }
  let neg = false; if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); if (!t.length) return { out: INC }; }
  if (mode === 'priv' && t[0].toLowerCase() === 'no' && is(t[1], 'debug', 3)) { R_(S).dbg = {}; return { out: 'All possible debugging has been turned off' }; }
  if (!isCfg(mode) && /^wr(i(te?)?)?$/i.test(t[0]) && t.length === 1) return { out: mode === 'priv' ? saveCfg(S) : NEEDEN };
  let res = resolveCmd(cmds(S), t);
  if (!res.c && isCfg(mode) && mode !== 'conf') { const r2 = resolveCmd((R_(S).kind === 'switch' ? SW : CMD).conf, t); if (r2.c && !['exit', 'end'].includes(r2.c.w[0])) { S.mode = 'conf'; res = r2; } }
  if (!res.c && mode === 'exec' && resolveCmd((R_(S).kind === 'switch' ? SW : CMD).priv, t).c) return { out: NEEDEN };
  if (!res.c) return { out: res.err === 'amb' ? `% Ambiguous command:  "${line.trim()}"` : res.err === 'inc' ? INC : caret(S, (neg ? 'no ' : '') + cmd.trimStart(), res.pos + (neg ? 1 : 0)) };
  if (neg && res.c.w[0] === 'exit') return { out: INC };
  let o = res.c.f(S, res.args, neg); if (o && typeof o === 'object') return o;
  if (o === INV) o = caret(S, cmd.trimStart(), tok(cmd).length - 1);
  if (pp.length && o) o = pipes(o, pp); if (isCfg(mode) && !L.quiet) compute(L);
  return { out: o || '' };
}
function words(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tok(line), list = cmds(S), md = S.mode; const lead = w => isCfg(S.mode) && t[0] && t[0].toLowerCase() === w && (t.length > 1 || ends);
  if (lead('do')) { t = t.slice(1); list = CMD.priv; md = 'priv'; } if (lead('no')) t = t.slice(1);
  const prev = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(), o = new Map();
  for (const c of list) {
    const n = Math.min(prev.length, c.w.length); let ok = true; for (let i = 0; i < n; i++) if (!c.w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; } if (!ok) continue;
    if (prev.length < c.w.length) { if (c.w[prev.length].startsWith(part)) { const w = c.w[prev.length], ctx = c.w.slice(0, prev.length + 1).join(' '); o.set(w, HELP[md + ' ' + ctx] || HELP[ctx] || HELP[w] || ''); } }
    else if (c.rest && prev.length === c.w.length) { (c.sub || []).forEach(([s, d]) => { if (s.startsWith(part)) o.set(s, d); }); if (c.ph && !part) o.set(c.ph, ''); }
    if (prev.length === c.w.length && !part && (!c.rest || c.cr)) o.set('<cr>', '');
  }
  return o;
}
function help(S, line) { if (S.hostSh || S.pending) return ''; const o = words(S, line); if (!o.size) return '% Unrecognized command'; const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)), w = Math.max(...ks.map(k => k.length)) + 2; return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n'); }
function complete(S, line) { if (S.hostSh) return shComplete(S, line); if (S.pending || /\s$/.test(line) || !line.trim()) return null; const o = [...words(S, line).keys()].filter(k => !/^[<A-Z[*]/.test(k)), t = tok(line), last = t[t.length - 1]; return o.length === 1 ? line.slice(0, line.length - last.length) + o[0] + ' ' : null; }

// ---------------------------------------------------------------- hôtes Debian 13 : émetteurs et récepteurs
const SHC = ['cat', 'clear', 'exit', 'help', 'hostname', 'ip', 'iperf', 'ping', 'pkill', 'sudo', 'sysctl', 'tcpdump', 'whoami'];
const qOf = (S, h) => S.L.c.qr[pk(netOf(h.ip, h.mask), h.mask)];
const hv = (S, h, w) => { const q = qOf(S, h); return Math.min(h.force || 3, q ? q.i.igv : 3, w && w.v || 3); };
const snQ = S => { const h = R_(S); for (const [w, o] of Object.entries(S.L.c.snoop)) if (o.portOf(h.name)) return o.q; return null; };
const joined = h => [...new Set(h.want.map(w => w.g))];
const ts = k => { const d = new Date(Date.now() + k * 1000); return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(104233 + k * 3571 % 890000).padStart(6, '0')}`; };
function shIperf(S, a) {
  const h = R_(S), o = {}; for (let i = 0; i < a.length; i++) { const w = a[i]; if (/^-[su]+$/.test(w)) { if (w.includes('s')) o.s = 1; if (w.includes('u')) o.u = 1; } else if (w === '-D') o.D = 1; else if (/^-(c|B|H|T|t|b|i|p|l)$/.test(w)) { if (a[i + 1] == null) return `iperf: option requires an argument -- '${w[1]}'`; o[w[1]] = a[++i]; } else if (w === '--ssm-host') o.H = a[++i]; else return `iperf: ignoring extra argument -- ${w}\nUsage: iperf [-s|-c host] [options]`; }
  if (!o.s && !o.c) return 'Usage: iperf [-s|-c host] [options]\nTry `iperf --help\' for more information.';
  if (!o.u) return '(simulateur) Le multicast ne fonctionne qu\'en UDP : ajoute l\'option -u.';
  const num = b => { const m = /^([\d.]+)([kKmM]?)$/.exec(b || '1M'); return m ? Math.round(+m[1] * (/m/i.test(m[2]) ? 1000 : m[2] ? 1 : .001)) : 1000; }, dur = Math.min(10, +(o.t || 5) || 5);
  if (o.c) {
    const g = ip2n(o.c); if (!isMc(g)) return '(simulateur) Donne une adresse de groupe multicast, par exemple 239.10.1.9.'; const ttl = +(o.T || 1), k = num(o.b);
    S.L.st.pings = S.L.st.pings.filter(p => !(p.ip === h.ip && p.g === g)); if (ttl > 1) S.L.st.pings.push({ ip: h.ip, g, until: Date.now() + 180000, kbps: k, host: true }); compute(S.L);
    return ['------------------------------------------------------------', `Client connecting to ${o.c}, UDP port ${o.p || 5001}`, 'Sending 1470 byte datagrams, IPG target: ' + (1470 * 8 / k * 1000).toFixed(2) + ' us (kalman adjust)', `Setting multicast TTL to ${ttl}`, 'UDP buffer size:  208 KByte (default)', '------------------------------------------------------------', `[  1] local ${n2ip(h.ip)} port 41622 connected with ${o.c} port ${o.p || 5001}`, '[ ID] Interval       Transfer     Bandwidth', `[  1] 0.0000-${dur}.0000 sec  ${(k * dur / 8 / 1024).toFixed(2)} MBytes  ${(k / 1000).toFixed(2)} Mbits/sec`, `[  1] Sent ${Math.round(k * 1000 * dur / 8 / 1470)} datagrams`].join('\n');
  }
  const g = ip2n((o.B || '').split('%')[0]); if (!isMc(g)) return '(simulateur) En réception, donne le groupe à rejoindre : iperf -s -u -B 239.10.1.9 -i 1'; const gs = n2ip(g), src = o.H && ip2n(o.H) != null ? o.H : null, w = { g: gs, src, v: 3, by: 'iperf' };
  if (o.D) { h.want = h.want.filter(x => !(x.g === gs && x.by === 'iperf')); h.want.push(w); compute(S.L); return `Running Iperf Server as a daemon\nThe Iperf daemon process ID : 2417`; }
  h.want.push(w); compute(S.L); const got = S.L.c.rx[h.name + '|' + gs] || [], st = S.L.c.src.filter(x => x.g === g && got.includes(x.s) && (!src || n2ip(x.s) === src)); h.want.splice(h.want.indexOf(w), 1); compute(S.L);
  const O = ['------------------------------------------------------------', `Server listening on UDP port ${o.p || 5001}`, src ? `Joining multicast (S,G)=${src},${gs} w/iface eth0` : `Joining multicast group  ${gs}`, 'Server set to single client traffic mode (per multicast receive)', 'UDP buffer size:  208 KByte (default)', '------------------------------------------------------------'];
  if (!st.length) { O.push(`^C  (${dur} s d'écoute : aucun datagramme reçu)`); return O.join('\n'); }
  st.forEach((x, i) => { O.push(`[  ${i + 1}] local ${gs} port ${o.p || 5001} connected with ${n2ip(x.s)} port 41622`, ...(i ? [] : ['[ ID] Interval       Transfer     Bandwidth        Jitter   Lost/Total Datagrams'])); for (let k = 0; k < Math.min(3, dur); k++) O.push(`[  ${i + 1}] ${k}.0000-${k + 1}.0000 sec  ${(x.kbps / 8).toFixed(0)} KBytes  ${(x.kbps / 1000).toFixed(2)} Mbits/sec   0.0${21 + k} ms 0/${Math.max(1, Math.round(x.kbps * 125 / x.size))} (0%)`); }); return O.join('\n');
}
function shDump(S, a) {
  const h = R_(S), v = a.some(x => /^-\w*v/.test(x)), e = a.some(x => /^-\w*e/.test(x)); let n = 6; const w = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-c') n = Math.min(12, +a[++i] || 6); else if (a[i] === '-i') i++; else if (!a[i].startsWith('-')) w.push(a[i]); }
  const f = w.join(' ').replace(/['"]/g, ''), all = !f, q = qOf(S, h), sq = q ? { ip: q.i.ip, v: q.i.igv } : snQ(S), o = [], me = n2ip(h.ip), mac = (d, l) => e ? `${h.mac} > ${d}, ethertype IPv4 (0x0800), length ${l}: ` : '', from = (d, l) => e ? `00:1e:7a:3c:0a:01 > ${d}, ethertype IPv4 (0x0800), length ${l}: ` : ''; let k = 0;
  const L0 = [`tcpdump: ${v ? '' : 'verbose output suppressed, use -v[v]... for full protocol decode\n'}listening on eth0, link-type EN10MB (Ethernet), snapshot length 262144 bytes`];
  if (all || /igmp/.test(f)) {
    if (sq) o.push(`${ts(k)} ${from('01:00:5e:00:00:01', 60)}IP ${n2ip(sq.ip || sq.i)} > 224.0.0.1: igmp query v${sq.v}`);
    for (const x of h.want) { const vv = q ? hv(S, h, x) : Math.min(x.v || 3, sq ? sq.v : 3), t = ts(k += 2); if (!sq) continue; if (vv === 3) o.push(`${t} ${mac('01:00:5e:00:00:16', 54)}IP ${me} > 224.0.0.22: igmp v3 report, 1 group record(s)${v ? ` [gaddr ${x.g} ${x.src ? `is_in { ${x.src} }` : 'is_ex { }'}]` : ''}`); else o.push(`${t} ${mac(mcMac(ip2n(x.g)), 46)}IP ${me} > ${x.g}: igmp v2 report ${x.g}`); }
  }
  if ((all || /pim/.test(f)) && q) for (const x of S.L.c.segs[pk(netOf(h.ip, h.mask), h.mask)].rt) if (x.i.pim) o.push(`${ts(k += 3)} ${from('01:00:5e:00:00:0d', 72)}IP ${n2ip(x.i.ip)} > 224.0.0.13: PIMv2, Hello, length 38`);
  const gf = (/(?:host|dst|net)\s+(\d+\.\d+\.\d+\.\d+)/.exec(f) || [])[1];
  if (all || /udp|multicast|host|dst/.test(f)) { const fl = []; for (const s of h.send) fl.push([me, s.g, h.mac]); for (const g of joined(h)) for (const s of S.L.c.rx[h.name + '|' + g] || []) fl.push([n2ip(s), g, '00:1e:7a:3c:0a:01']); for (const [s, g, m] of fl) if (!gf || gf === g || gf === s) for (let i = 0; i < 3; i++) o.push(`${ts(k)} ${e ? `${m} > ${mcMac(ip2n(g))}, ethertype IPv4 (0x0800), length 1370: ` : ''}IP ${s}.40112 > ${g}.5004: UDP, length 1328`); }
  const O = o.slice(0, n); return [...L0, ...O, O.length < n ? '^C' : '', `${O.length} packets captured`, `${O.length} packets received by filter`, '0 packets dropped by kernel'].filter((x, i) => x !== '').join('\n');
}
function shExec(S, line) {
  let t = tok(line); const h = R_(S), root = t[0] === 'sudo'; if (root) t = t.slice(1); if (!t.length) return { out: '' }; const [c, ...a] = t, ok = out => ({ out });
  switch (c) {
    case 'help': return ok('Hôte Debian 13. Commandes simulées :\n  ip -br addr | ip route | ip maddr show dev eth0      adresses, route, groupes rejoints\n  sudo tcpdump -ni eth0 [-e] [-v] [-c N] igmp|pim|udp   écouter le réseau\n  iperf -s -u -B GROUPE [-H SOURCE] [-D]                 rejoindre un groupe et mesurer (-D : en arrière-plan)\n  iperf -c GROUPE -u -T TTL [-b 2M]                      émettre vers un groupe\n  pkill iperf                                            quitter le groupe\n  sudo sysctl -w net.ipv4.conf.eth0.force_igmp_version=2 (0 = automatique)');
    case 'clear': return { clear: true }; case 'exit': return ok('(simulateur) Ferme plutôt l\'onglet du terminal.'); case 'whoami': return ok(root ? 'root' : 'quentin'); case 'hostname': return ok(h.host);
    case 'ip': {
      const w = a.filter(x => !x.startsWith('-')), br = a.includes('-br') || a.includes('-brief'); const k = w[0] || '';
      if (k && 'maddress'.startsWith(k) && k.startsWith('m')) return ok(['2:\teth0', ...['01:00:5e:00:00:01', ...joined(h).map(g => mcMac(ip2n(g)))].map(m => '\tlink  ' + m), ...joined(h).map(g => '\tinet  ' + g), '\tinet  224.0.0.1'].join('\n'));
      if (k && 'address'.startsWith(k)) return ok(br ? `lo               UNKNOWN        127.0.0.1/8 \neth0             UP             ${n2ip(h.ip)}/${bits(h.mask)} ` : `2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    link/ether ${h.mac} brd ff:ff:ff:ff:ff:ff\n    inet ${n2ip(h.ip)}/${bits(h.mask)} brd ${n2ip((h.ip | ~h.mask) >>> 0)} scope global eth0\n       valid_lft forever preferred_lft forever`);
      if (k && 'route'.startsWith(k)) return ok((h.gw != null ? `default via ${n2ip(h.gw)} dev eth0 onlink \n` : '') + `${pk(netOf(h.ip, h.mask), h.mask)} dev eth0 proto kernel scope link src ${n2ip(h.ip)} `); return ok(`Object "${k}" is unknown, try "ip help".`);
    }
    case 'cat': { if (/^\/proc\/net\/igmp$/.test(a[0] || '')) { const rev = g => { const n = ip2n(g); return [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24].map(x => x.toString(16).toUpperCase().padStart(2, '0')).join(''); }, v = Math.min(...(h.want.length ? h.want.map(w => hv(S, h, w)) : [hv(S, h)])); return ok([`Idx\tDevice    : Count Querier\tGroup    Users Timer\tReporter`, `2\teth0      : ${lpad(joined(h).length + 1, 5)}      V${v}`, ...[...joined(h), '224.0.0.1'].map(g => `\t\t\t\t${rev(g)}     1 0:00000000\t\t${g === '224.0.0.1' ? 0 : 1}`)].join('\n')); } const f = h.files[a[0]]; return ok(f != null ? f : a[0] ? `cat: ${a[0]}: No such file or directory` : ''); }
    case 'sysctl': { const x = a.filter(z => z !== '-w').join(' ').replace(/\s*=\s*/, '='), m = /^net\.ipv4\.conf\.(eth0|all)\.force_igmp_version(?:=(\d))?$/.exec(x); if (!m) return ok(x ? `sysctl: cannot stat /proc/sys/${x.split('=')[0].replace(/\./g, '/')}: No such file or directory` : 'usage: sysctl [options] [variable[=value] ...]'); if (m[2] != null) { if (!root) return ok(`sysctl: permission denied on key "${x.split('=')[0]}"`); if (+m[2] > 3) return ok('sysctl: setting key: Invalid argument'); h.force = +m[2]; compute(S.L); } return ok(`net.ipv4.conf.${m[1]}.force_igmp_version = ${h.force}`); }
    case 'iperf': return ok(shIperf(S, a)); case 'pkill': if (a[0] !== 'iperf') return ok(''); h.want = h.want.filter(w => w.by !== 'iperf'); compute(S.L); return ok('');
    case 'tcpdump': return ok(root ? shDump(S, a) : 'tcpdump: eth0: You don\'t have permission to perform this capture on that device\n(socket: Operation not permitted)');
    case 'ping': { const d = ip2n(a.filter((x, i) => !x.startsWith('-') && !/^-[cItWw]$/.test(a[i - 1] || ''))[0]); if (d == null) return ok('ping: usage error: Destination address required'); if (isMc(d)) return ok(`PING ${n2ip(d)} (${n2ip(d)}) 56(84) bytes of data.\n^C\n--- ${n2ip(d)} ping statistics ---\n4 packets transmitted, 0 received, 100% packet loss, time 3061ms\n(simulateur) Un hôte Linux ne répond pas à un ping multicast par défaut : utilise iperf.`); const g = h.gw != null && owner(S.L, h.gw), wk = g && walk(S.L, g.r.name, d), y = !!(wk && wk.ok) || netOf(d, h.mask) === netOf(h.ip, h.mask); return ok(`PING ${n2ip(d)} (${n2ip(d)}) 56(84) bytes of data.\n` + (y ? [1, 2, 3, 4].map(i => `64 bytes from ${n2ip(d)}: icmp_seq=${i} ttl=${255 - (wk && wk.hops ? wk.hops.length : 0)} time=1.${i}2 ms`).join('\n') + '\n' : '') + `\n--- ${n2ip(d)} ping statistics ---\n4 packets transmitted, ${y ? 4 : 0} received, ${y ? 0 : 100}% packet loss, time 3005ms`); }
    case 'vlc': case 'ffplay': return ok('(simulateur) Pas d\'affichage graphique ici : utilise iperf ou tcpdump.');
  }
  return ok(`-bash: ${c}: command not found`);
}
function shComplete(S, line) { if (/\s$/.test(line) || !line.trim()) return null; const t = line.split(/\s+/), last = t[t.length - 1], n = t.filter(Boolean).length, l = n === 1 || (t[0] === 'sudo' && n === 2) ? SHC : t.includes('tcpdump') ? ['igmp', 'pim', 'udp', 'eth0'] : t.includes('ip') ? ['address', 'route', 'maddr', 'show', 'dev', 'eth0'] : ['/proc/net/igmp', ...Object.keys(R_(S).files)], m = l.filter(x => x.startsWith(last)); return m.length === 1 ? line.slice(0, line.length - last.length) + m[0] + ' ' : null; }

// ---------------------------------------------------------------- coloration, onglets
function classify(t) {
  if (/%PIM-5-NBRCHG: .* UP |%MSDP-5-PEER_UPDOWN: .*going up/.test(t)) return 'okk';
  if (/^\*\w{3}\s+\d+ [\d:.]+: %/.test(t)) return /-5-DRCHG/.test(t) ? 'log' : 'err';
  if (/^\*\w{3}\s+\d+ [\d:.]+: (PIM|IGMP)\(0\)/.test(t)) return 'dbg';
  if (/^(% |%[A-Z]|\s*\^$|WARNING: )/.test(t) || /failed, no route exists$|^IP Multicast Forwarding is not enabled|^\.$/.test(t)) return 'err';
  if (/^(\[OK\]|Reply to request|!+$|Success rate is [1-9])/.test(t)) return 'okk';
  if (/^(Success rate is 0 |U\.U|\.\.\.\.\.)/.test(t) || /command not found$|permission|aucun datagramme/i.test(t)) return 'err';
  if (/^\(simulateur\)|^NOTE : /.test(t)) return 'sys';
  if (/^\((\*|\d+\.\d+\.\d+\.\d+), ?\d+\.\d+\.\d+\.\d+(\/\d+)?\), /.test(t)) return 'pb';
  if (/, Registering$|Incoming interface: Null, RPF nbr 0\.0\.0\.0|RP 0\.0\.0\.0/.test(t)) return 'chg';
  return null;
}
function tabInfo(L, rn) {
  const r = L.R[rn]; if (!r || !L.c) return { ok: false, label: '' };
  if (r.kind === 'host') { const w = joined(r), n = w.filter(g => (L.c.rx[rn + '|' + g] || []).length); return r.send.length && !w.length ? { ok: true, label: 'émet ' + r.send.map(s => s.g).join(', ') } : { ok: w.length > 0 && n.length === w.length, label: w.length ? `reçoit ${n.length}/${w.length} flux` : 'aucun groupe rejoint' }; }
  if (r.kind === 'switch') { const o = L.c.snoop[rn]; return { ok: o.on && !!o.q, label: !o.on ? 'snooping coupé' : o.q ? `querier ${n2ip(o.q.ip)}` : 'aucun querier' }; }
  const n = Object.values(L.c.nbr[rn]).reduce((a, l) => a + l.length, 0), me = r.rps.some(x => ownsRp(L, r, x.rp)) || r.rpC.length + r.arA.length > 0;
  return { ok: r.mc && n > 0, label: !r.mc ? 'multicast inactif' : `${me ? 'RP · ' : ''}${n} voisin${n > 1 ? 's' : ''} PIM` };
}

// ---------------------------------------------------------------- topologie SVG
const legend = '<span class="full">voisins PIM</span><span class="stuck">PIM d\'un seul côté</span><span class="idle">lien sans PIM</span><span class="mc-lg">flux multicast</span>';
// Interfaces de routeur par lesquelles un flux sort réellement
function flows(L) {
  const o = new Set(), C = L.c;
  for (const x of Object.values(C.sg)) if (!x.ghost) for (const n of Object.values(x.N)) if (n.T || x.has[n.r.name]) Object.keys(n.oil).forEach(i => o.add(n.r.name + ':' + i));
  for (const [g, T] of Object.entries(C.star)) for (const x of C.src) if (x.g === +g) { const X = C.sg[x.s + '|' + g]; if (X) for (const t of Object.values(T)) if (!X.N[t.r.name]) { const root = NS.starRoot(T, t.r.name); if (root && X.has[root]) Object.keys(t.oil).forEach(i => o.add(t.r.name + ':' + i)); } }
  for (const [g, b] of Object.entries(C.bd)) if (b.any) for (const x of C.src) if (x.g === +g && b.reach(x.seg)) for (const n of Object.values(b.N)) Object.keys(n.oil).forEach(i => o.add(n.r.name + ':' + i));
  return o;
}
function lbl(lab, id, x, y, esc, tag, dy = 42, more = '') {
  const rn = id + more;
  const side = (lab.side || {})[id]; if (!side) return `<text x="${x}" y="${y + dy}" class="tnm">${esc(rn)}</text><text x="${x}" y="${y + dy + 15}" class="trid">${esc(tag)}</text>`;
  if (side === 'a') return `<text x="${x}" y="${y - 46}" class="tnm">${esc(rn)}</text><text x="${x}" y="${y - 31}" class="trid">${esc(tag)}</text>`;
  const tx = side === 'l' ? x - 38 : x + 38, an = `style="text-anchor:${side === 'l' ? 'end' : 'start'}"`; return `<text x="${tx}" y="${y + 2}" class="tnm" ${an}>${esc(rn)}</text><text x="${tx}" y="${y + 17}" class="trid" ${an}>${esc(tag)}</text>`;
}
function hostSvg(L, lab, id, x, y, sel, esc) {
  const h = L.R[id] || L.H[id], w = joined(h), got = w.filter(g => (L.c.rx[id + '|' + g] || []).length), st = w.length ? got.length === w.length ? 'on' : got.length ? 'part' : 'off' : h.send.length ? 'src' : 'idle', term = !!L.R[id];
  const ico = h.send.length && !w.length ? `<rect x="${x - 17}" y="${y - 11}" width="24" height="20" rx="4"/><path d="M${x + 7},${y - 4} l11,-6 v18 l-11,-6z"/>` : `<rect x="${x - 19}" y="${y - 15}" width="38" height="24" rx="4"/><path d="M${x - 8},${y + 15} h16 M${x},${y + 9} v6"/>${st === 'on' ? `<path class="mc-play" d="M${x - 5},${y - 9} l12,6 l-12,6z"/>` : st === 'off' || st === 'part' ? `<path class="mc-no" d="M${x - 6},${y - 9} l12,12 M${x + 6},${y - 9} l-12,12"/>` : ''}`;
  return `<g class="mc-host ${st} ${term ? 'tnode' : ''} ${sel === id ? 'sel' : ''}" ${term ? `data-r="${id}" tabindex="0" role="button" aria-label="Terminal de ${esc(id)}"` : `role="img" aria-label="${esc(id)} : ${{ on: 'reçoit le flux', part: 'ne reçoit pas tout', off: 'ne reçoit rien', src: 'émet', idle: 'inactif' }[st]}"`}><circle cx="${x}" cy="${y}" r="28" fill="transparent" stroke="none"/>${ico}${lbl(lab, id, x, y, esc, n2ip(h.ip), 32)}</g>`;
}
function drawTopo(svg, lab, L, sel, RT, esc) {
  const P = lab.pos, F = flows(L); let s = '';
  for (const a of lab.zones || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="22" class="tar ${a.cls || 'a0'}"/><text x="${a.x + 14}" y="${a.y + 20}" class="tarl">${esc(a.label)}</text>`;
  const line = (x1, y1, x2, y2, cls, fl) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${cls}"/>${fl ? `<line x1="${fl > 0 ? x1 : x2}" y1="${fl > 0 ? y1 : y2}" x2="${fl > 0 ? x2 : x1}" y2="${fl > 0 ? y2 : y1}" class="mc-flow"/>` : ''}`;
  for (const [a, b] of lab.links || []) {
    const [ra, ia] = a.split(':'), [rb, ib] = b.split(':'), A = L.R[ra], B = L.R[rb], [x1, y1] = P[ra], [x2, y2] = P[rb], fa = A.ifs[ia], fb = B.ifs[ib], nb = (L.c.nbr[ra][ia] || []).some(n => n.r === rb), dn = !up(L, A, fa) || !up(L, B, fb);
    s += line(x1, y1, x2, y2, dn ? 'down' : nb ? 'full' : fa.pim || fb.pim ? 'stuck' : 'idle', dn ? 0 : F.has(a) ? 1 : F.has(b) ? -1 : 0);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, steep = Math.abs(x1 - x2) < 60; s += `<text x="${steep ? mx + 9 : mx}" y="${steep ? my + 4 : my - 9}" class="tsn" ${steep ? 'style="text-anchor:start"' : ''}>${pk(netOf(fa.ip, fa.mask), fa.mask)}</text>`;
    const near = (x, y, X, Y, t) => { const d = Math.hypot(X - x, Y - y), k = 44 / d; s += `<text x="${x + (X - x) * k}" y="${y + (Y - y) * k + (Y < y - 12 ? -7 : 15)}" class="tsn mc-ifn">${t}</text>`; }; near(x1, y1, x2, y2, ia); near(x2, y2, x1, y1, ib);
  }
  // Réseaux locaux : du routeur (ou du commutateur) vers chaque hôte
  for (const [a, b] of lab.lans || []) { const [ra, ia] = a.split(':'), [x1, y1] = P[ra], [x2, y2] = P[b.split(':')[0]], r = L.R[ra], h = L.R[b] || L.H[b]; let fl = 0; if (h && h.kind === 'host') { if (h.send.length && !joined(h).length) fl = -1; else if (r.kind === 'switch') { const o = L.c.snoop[ra], p = o.portOf(b); fl = L.c.src.some(x => x.id !== b && o.fwd(n2ip(x.g)).includes(p)) ? 1 : 0; } else fl = joined(h).some(g => (L.c.rx[b + '|' + g] || []).length) ? 1 : 0; } else if (ia) fl = F.has(a) ? 1 : 0; s += line(x1, y1, x2, y2, 'lan', fl); }
  for (const id of Object.keys(P)) { const r = L.R[id], [x, y] = P[id]; if (L.H[id] || (r && r.kind === 'host')) { s += hostSvg(L, lab, id, x, y, sel, esc); continue; } if (!r) continue;
    if (r.kind === 'switch') { s += `<g class="tnode mc-sw ${sel === id ? 'sel' : ''}" data-r="${id}" tabindex="0" role="button" aria-label="Terminal de ${esc(id)}"><rect x="${x - 34}" y="${y - 16}" width="68" height="32" rx="7"/><path d="M${x - 20},${y - 5} h30 l-5,-4 M${x + 20},${y + 5} h-30 l5,4"/>${lbl(lab, id, x, y, esc, (lab.tag || {})[id] || '', 36)}</g>`; continue; }
    const rp = r.rps.some(m => ownsRp(L, r, m.rp)) || r.rpC.length + r.arA.length > 0; s += `<g class="tnode ${sel === id ? 'sel' : ''}" data-r="${id}" tabindex="0" role="button" aria-label="Terminal de ${esc(id)}"><circle cx="${x}" cy="${y + 8}" r="42" fill="transparent"/>${RT(x, y, 24, rp ? 'dr' : r.mc ? 'asbr' : '')}${lbl(lab, id, x, y, esc, (lab.tag || {})[id] || '', 42, rp ? ' · RP' : '')}</g>`; }
  svg.innerHTML = s;
}

Object.assign(NS, { session, exec, prompt, help, complete, classify, drawTopo, legend, flows });
G.ENGINE = { createLab: NS.createLab, snapshot: NS.snapshot, restore: NS.restore, tick: NS.tick, session, exec, help, complete, prompt, classify, api, tabInfo, legend, drawTopo };
})(typeof window !== 'undefined' ? window : globalThis);

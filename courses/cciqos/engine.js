/* Uptime — cours CCIQOS : CLI IOS XE 17.9 (Catalyst 8000V, Catalyst 9300), adaptateur window.ENGINE et topologie.
   Le modèle réseau vit dans sim.js (G.CQOS). La topologie montre l'effet des politiques (débit, pertes, étiquette
   sur le lien, MOS), jamais la classe choisie : retrouver la classe, c'est le travail de l'apprenant. */
(function (G) {
'use strict';
const Q = G.CQOS;
if (!Q) throw new Error('CCIQOS : sim.js doit être chargé avant engine.js');
const { ev, emit, clk, stamp, two, compute, probe, WAN, LAN, MPL, GUEST, prop, DSCPN, dscpName, dscpParse, ATTR, normIf, shortIf, polClasses, mkPolClass, isQueuing, polHasQueuing, shapeRate, shapeBc, polRates, bcOf, qlDefault, wredTh, colours } = Q;
const NBARP = Q.NBARP;

// ================================================================ CLI IOS / IOS-XE
const PMODE = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', ifr: '(config-if-range)#', cmap: '(config-cmap)#', pmap: '(config-pmap)#',
  pmapc: '(config-pmap-c)#', police: '(config-pmap-c-police)#', acl: '(config-ext-nacl)#', acl6: '(config-ipv6-acl)#' };
const PARENT = { pmapc: 'pmap', police: 'pmapc' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const R = S => S.L.D[S.rn];
const INV = '__INV__';
const INC = '% Incomplete command.';
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifs: [], ctx: null, cls: null, pending: null }; }
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands',
  ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', exit: 'Exit from the EXEC', end: 'Exit from configure mode',
  terminal: 'Set terminal line parameters', copy: 'Copy from one file to another', 
  'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', 'policy-map': 'Configure QoS Policy Map',
  'class-map': 'Configure Class Map', class: 'policy criteria', interface: 'Select an interface to configure', range: 'interface range command',
  access: 'List access lists', 'access-lists': 'List access lists', ip: 'IP information',  
   configuration: 'IP SLAs Configuration',  
  qos: 'Show QoS information',  cdp: 'CDP information', neighbors: 'CDP neighbor entries', interfaces: 'Interface status and configuration',
  brief: 'Brief summary of IP status and configuration', description: 'Show interface description', status: 'Show interface line status', version: 'System hardware and software status',
  clock: 'Display the system clock', logging: 'Show the contents of logging buffers', counters: 'Clear counters on one or all interfaces', memory: 'Write to NV memory',
  hostname: 'Set system\'s network name', 'access-list': 'Named access-list', extended: 'Extended Access List', 
  match: 'classification criteria', dscp: 'Match DSCP in IPv4 and IPv6 packets', 'access-group': 'Access group', protocol: 'Protocol', any: 'Any packets', precedence: 'Match Precedence in IPv4 and IPv6 packets', cos: 'IEEE 802.1Q/ISL class of service/user priority values',
  priority: 'Strict Scheduling Priority for this Class', bandwidth: 'Bandwidth', 'fair-queue': 'Enable Flow-based Fair Queuing in this Class', 'random-detect': 'Enable Random Early Detection as drop policy',
  'queue-limit': 'Queue Max Threshold for Tail Drop', police: 'Police', set: 'Set QoS values', shape: 'Traffic Shaping', 'service-policy': 'Configure Flow Next / Configure QoS Service Policy',
  'conform-action': 'action when rate is less than conform burst', 'exceed-action': 'action when rate is within conform and conform + exceed burst', 'violate-action': 'action when rate is greater than conform + exceed burst',
  shutdown: 'Shutdown the selected interface', 'load-interval': 'Specify interval for load calculation for an interface', trust: 'Configure trust', 
  switchport: 'Set switching mode characteristics', 'spanning-tree': 'Spanning Tree Subsystem', permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment',
  do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', input: 'Assign policy-map to the input of an interface', output: 'Assign policy-map to the output of an interface',
  remaining: 'Allocate remaining bandwidth to this class', percent: '% of total Bandwidth', cir: 'Committed information rate',
  tunnel: 'protocol-over-protocol tunneling', custom: 'Configure custom protocol', crypto: 'Encryption module', ipsec: 'IPSEC subsystem', 'pre-classify': 'Enable QOS classification before packets are tunnel encapsulated', tos: 'set type of service byte', protection: 'Enable tunnel protection', destination: 'destination of tunnel', source: 'source of tunnel packets', mpls: 'Configure MPLS interface parameters', ipv6: 'IPv6 interface subcommands', sdwan: 'Show SDWAN information', sa: 'IPSEC SA table',
  device: 'trusted device class', 'dscp-based': 'Enable dscp-based WRED as drop policy', 'precedence-based': 'Enable precedence-based WRED as drop policy', 
    vlan: 'Set VLAN when interface is in access mode', mode: 'Set trunking mode of the interface', voice: 'Voice appliance attributes',
  nbar: 'Network-Based Application Recognition', 'protocol-discovery': 'Enable NBAR protocol discovery',  
  'match-any': 'Logical-OR all matching statements under this classmap', 'match-all': 'Logical-AND all matching statements under this classmap', address: 'Set the IP address of an interface',
  write: 'Write running configuration to memory', negotiation: 'Select Autonegotiation mode', 'protocol-attribute': 'Show NBAR protocol attribute', 'queue-buffers': 'queue buffer', ratio: 'queue-buffers ratio limit', not: 'Negate this match result', auto: 'Configure Automation', voip: 'Configure AutoQoS for VoIP', average: 'configure token bucket',
};
function C_(w, f, o = {}) { return { w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null, only: o.only || null }; }
const IFPH = '<interface>';
const avail = (S, c) => !c.only || c.only.includes(R(S).plat);
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(S, list, toks) {
  list = list.filter(c => avail(S, c));
  const lt = toks.map(t => t.toLowerCase());
  const exact = w => w.filter((x, k) => x === lt[k]).length;
  let best = null;
  for (const c of list) { const w = c.w; let i = 0; for (; i < w.length && i < lt.length; i++) if (!w[i].startsWith(lt[i])) break; if (i === w.length && (!best || w.length > best.w.length || (w.length === best.w.length && exact(w) > exact(best.w)))) best = c; }
  if (best) {
    for (let i = 0; i < best.w.length; i++) {
      if (best.w[i] === lt[i]) continue;
      const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i]));
      if (alts.size > 1) return { err: 'amb' };
    }
    if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length };
    return { c: best, args: toks.slice(best.w.length) };
  }
  let maxI = 0, partial = false;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) return { err: 'inc' };
  return { err: 'inv', pos: maxI };
}
function iosPrompt(S) { return R(S).host + PMODE[S.mode]; }
function caret(S, line, pos) {
  const toks = tokenize(line); let idx = 0, from = 0;
  for (let i = 0; i < toks.length; i++) { const j = line.indexOf(toks[i], from); if (i === pos) { idx = j; break; } from = j + toks[i].length; idx = from + 1; }
  return ' '.repeat(iosPrompt(S).length + Math.max(0, idx)) + '^\n% Invalid input detected at \'^\' marker.\n';
}
function applyPipes(text, pipes) {
  let lines = text.split('\n');
  for (const p of pipes) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); let re;
    try { re = new RegExp(t.slice(1).join(' '), 'i'); } catch (e) { re = /$^/; }
    if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l));
    else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l));
    else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); }
    else if ('section'.startsWith(k)) { const out = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) out.push(l); } lines = out; }
    else if ('count'.startsWith(k)) lines = ['Number of lines which match regexp = ' + lines.length];
  }
  return lines.join('\n');
}
// ---------------------------------------------------------------- affichages : outils
const fmtRate = b => { const v = Math.round(b / 1000) * 1000; return v === 0 ? '0000' : String(v); };
const elapsed = (L, d, key) => Math.max(0, L.t - (d.att[key] || 0)) + 30;
// les compteurs lisent les instantanés pris par sim.js à cette étape : off = débit présenté, snt = débit transmis (bit/s)
const offered = it => it.off, sent = it => it.snt;
const dropped = it => Math.max(0, it.off - it.snt);
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
const pk = (its, f, el) => sum(its, it => Math.round(f(it) / 8 * el / it.sz));
const by = (its, f, el) => Math.round(sum(its, f) / 8 * el);
function matchText(d, m, ind) {
  const t = m.t === 'dscp' ? (m.ip ? 'ip dscp ' : ' dscp ') + m.v.map(v => `${dscpName(v)} (${v})`).join(' ') : m.t === 'prec' ? (m.ip ? 'ip precedence ' : ' precedence ') + m.v.join(' ')
    : m.t === 'acl' ? 'access-group ' + (/^\d+$/.test(m.v) ? '' : 'name ') + m.v : m.t === 'proto' ? 'protocol ' + m.v : m.t === 'attr' ? `protocol attribute ${m.k} ${m.v}` : m.t === 'cos' ? ' cos  ' + m.v.join('  ') + ' '
      : m.t === 'exp' ? 'mpls experimental topmost ' + m.v.join('  ') + ' ' : m.t === 'qg' ? 'qos-group ' + m.v : m.t === 'cmap' ? `class-map ${d.cmaps[m.v] && d.cmaps[m.v].any ? 'match-any' : 'match-all'} ${m.v}` : 'any ';
  const out = [`${ind}Match: ${m.neg ? 'not ' : ''}${t}`];
  if (m.t === 'cmap' && d.cmaps[m.v]) d.cmaps[m.v].m.forEach(x => out.push(...matchText(d, x, ind + '  ')));
  return out;
}
function matchLines(d, name, ind = '') {
  if (name === 'class-default') return [ind + 'Match: any '];
  const cm = d.cmaps[name]; if (!cm) return []; if (!cm.m.length) return [ind + 'Match: none '];
  return cm.m.flatMap(m => matchText(d, m, ind));
}
const thName = (kind, k) => kind === 'dscp' ? dscpName(k) : String(k);
function wredRows(c, el, ind) {
  const cl = c.cl, ql = c.q ? c.q.ql : 64, rows = new Map();
  const add = (v, it, part) => { const th = wredTh(cl, v, ql); const r = rows.get(th.k) || { th, tx: 0, dr: 0, td: 0 }; r.tx += sent(it) * part; const dr = Math.max(0, dropped(it) - (it.over ? offered(it) - offered(it) / it.over : 0)) * part, tl = it.tail ? 0.6 : 0; r.dr += dr * (1 - tl); r.td += dr * tl; rows.set(th.k, r); };
  c.items.forEach(it => { if (it.remark) { add(it.d, it, 1 - it.remark.frac); add(it.remark.to == null ? it.d : it.remark.to, it, it.remark.frac); } else add(it.d, it, 1); });
  Object.keys(cl.wt || {}).map(Number).forEach(k => { if (!rows.has(k)) rows.set(k, { th: wredTh(cl, cl.wred === 'dscp' ? k : k << 3, ql), tx: 0, dr: 0, td: 0 }); });
  const cell = (b, w) => (Math.round(b / 8 * el / 1400) + '/' + Math.round(b / 8 * el)).padStart(w);
  const out = [`${ind}Exp-weight-constant: 9 (1/512)`, `${ind}Mean queue depth: ${c.q ? c.q.depth : 0} packets`,
    `${ind}${cl.wred === 'dscp' ? 'dscp ' : 'class'}      Transmitted         Random drop      Tail drop          Minimum        Maximum     Mark`, `${ind}           pkts/bytes            pkts/bytes       pkts/bytes          thresh         thresh     prob`, ind];
  [...rows.keys()].sort((a, b) => a - b).forEach(k => { const r = rows.get(k); out.push(`${ind}${thName(cl.wred, k).padEnd(8)}${cell(r.tx, 18)}${cell(r.dr, 18)}${cell(r.td, 17)}${String(r.th.min).padStart(13)}${String(r.th.max).padStart(15)}  1/${r.th.mpd}`); });
  if (cl.ecn) out.push(`${ind}explicit congestion notification`);
  return out;
}
const IMPT = 'set-mpls-exp-imposition-transmit';
const actTxt = a => a.a === IMPT ? IMPT + ' ' + a.v : a.a === 'set-dscp-transmit' ? 'set-dscp-transmit ' + (a.tb ? 'dscp table ' + a.tb : dscpName(a.v)) : a.a;
function policeLines(c, C, ind, el, sw) {
  const p = c.cl.police, R = polRates(p, C), off = sum(c.items, offered), k = colours(p, R, off), n = b => Math.round(b / 8 * el);
  const sz = c.items.length ? off / Math.max(1, sum(c.items, it => offered(it) / it.sz)) : 1400;
  const row = (w, b, a) => [`${ind}  ${w} ${sw ? '' : Math.round(n(b) / Math.max(1, sz)) + ' packets, '}${n(b)} bytes; actions:`, `${ind}    ${actTxt(a)} `];
  return [`${ind}police:`, ...(p.pct != null ? [`${ind}    cir ${p.pct} %`] : []), `${ind}    cir ${R.cir} bps, bc ${R.bc} bytes${!R.pir && R.be ? `, be ${R.be} bytes` : ''}`, ...(R.pir ? [`${ind}    pir ${R.pir} bps, be ${R.be} bytes`] : []),
    ...row('conformed', k.conf, p.conform), ...row('exceeded', k.exc, p.exceed), ...(p.violate ? row('violated', k.vio, p.violate) : []),
    `${ind}  conformed ${fmtRate(k.conf)} bps, exceeded ${fmtRate(k.exc)} bps${p.violate ? `, violated ${fmtRate(k.vio)} bps` : ''}`];
}
// débit jeté par un policer : les couleurs dont l'action est drop
const policeDrop = (p, C, off) => { const k = colours(p, polRates(p, C), off), d = (a, b) => a && a.a === 'drop' ? b : 0; return d(p.conform, k.conf) + d(p.exceed, k.exc) + d(p.violate, k.vio); };
const shapeLines = (cl, C, ind) => { const r = shapeRate(cl, C), bc = shapeBc(cl, C); return [`${ind}shape (average) cir ${r}, bc ${bc}, be ${cl.shape.be != null ? cl.shape.be : bc}`, `${ind}target shape rate ${r}`]; };
const bwLine = (cl, C, ind) => cl.bw ? [cl.bw.kbps ? `${ind}bandwidth ${cl.bw.kbps} kbps` : `${ind}bandwidth ${cl.bw.pct}% (${Math.round(C * cl.bw.pct / 100 / 1000)} kbps)`] : cl.bwr ? [cl.bwr.pct != null ? `${ind}bandwidth remaining ${cl.bwr.pct}%` : `${ind}bandwidth remaining ratio ${cl.bwr.ratio} `] : [];
const setLines = (cl, i2) => { const o = []; const s = t => { if (!o.length) o.push(`${i2}QoS Set`); o.push(`${i2}  ${t}`, `${i2}    Marker statistics: Disabled`); }; if (cl.set != null) s(cl.setK === 'prec' ? 'precedence ' + (cl.set >> 3) : `${cl.setK} ${dscpName(cl.set)}`); if (cl.setCos != null) s('cos ' + cl.setCos); if (cl.setQg != null) s('qos-group ' + cl.setQg); if (cl.setT != null) s('ip dscp tunnel ' + dscpName(cl.setT)); if (cl.setImp != null) s('mpls experimental imposition ' + cl.setImp); if (cl.setTop != null) s('mpls experimental topmost ' + cl.setTop); return o; };
const prioLine = (cl, C) => { const p = cl.prio, k = p.kbps || (p.pct ? Math.round(C * p.pct / 100 / 1000) : null); return k ? `Priority: ${p.pct ? `${p.pct}% (${k} kbps)` : `${k} kbps`}, burst bytes ${p.burst || Math.round(k * 25)}, ` : 'Priority: Strict, '; };
const typOf = (d, n) => n === 'class-default' || (d.cmaps[n] && d.cmaps[n].any) ? 'match-any' : 'match-all';
function classBlock(L, d, key, c, C, ind) {
  const out = [], el = elapsed(L, d, key), cl = c.cl, i2 = ind + '  ', its = c.items, tp = pk(its, offered, el), tb = by(its, offered, el);
  out.push('', `${ind}Class-map: ${c.name} (${typOf(d, c.name)})  `);
  if (d.sw) {
    // Catalyst 9000 : compteurs en paquets par classe, puis octets émis et rejets par file
    out.push(`${ind}  ${tp} packets`, ...matchLines(d, c.name, i2), ...setLines(cl, i2)); if (cl.police) out.push(...policeLines(c, C, i2, el, true));
    if (cl.prio) out.push(i2 + prioLine(cl, C), '', `${i2}Priority Level: ${cl.prio.level || 1} `);
    else if (isQueuing(cl)) { out.push(`${i2}Queueing`, i2, `${i2}(total drops) 0`, `${i2}(bytes output) ${tb}`, ...bwLine(cl, C, i2)); if (cl.shape) out.push(...shapeLines(cl, C, i2)); if (cl.qb) out.push(`${i2}queue-buffers ratio ${cl.qb}`); }
    return out;
  }
  out.push(`${ind}  ${tp} packets, ${tb} bytes`, `${ind}  30 second offered rate ${fmtRate(sum(its, offered))} bps, drop rate ${fmtRate(cl.police && !isQueuing(cl) ? policeDrop(cl.police, C, sum(its, offered)) : sum(its, dropped))} bps`, ...matchLines(d, c.name, i2));
  if (cl.prio) { const lq = c.llq || 0; out.push(`${i2}${prioLine(cl, C)}b/w exceed drops: ${Math.round(tp * lq)}`, i2); if (cl.prio.level) out.push(`${i2}Priority Level: ${cl.prio.level} `); }
  else if (isQueuing(cl)) {
    const sr = cl.shape ? shapeRate(cl, C) : null, q = c.q || { ql: qlDefault(sr || C), depth: 0 }, dp = cl.child ? 0 : Math.max(0, tp - pk(its, sent, el) - pk(its.filter(i => i.over), i => offered(i) - offered(i) / i.over, el));
    out.push(`${i2}Queueing`, `${i2}queue limit ${cl.ql || q.ql} packets`, `${i2}(queue depth/total drops/no-buffer drops${cl.fq ? '/flowdrops' : ''}) ${q.backlog ? q.depth : 0}/${dp}/0${cl.fq ? '/' + dp : ''}`, `${i2}(pkts output/bytes output) ${pk(its, sent, el)}/${by(its, sent, el)}`);
    if (cl.shape) out.push(...shapeLines(cl, C, i2)); out.push(...bwLine(cl, C, i2));
    if (cl.fq) out.push(`${i2}Fair-queue: per-flow queue limit ${Math.max(1, Math.floor(q.ql / 4))} packets`);
    if (cl.wred) out.push(...wredRows(c, el, i2));
  }
  out.push(...setLines(cl, i2)); if (cl.police) out.push(...policeLines(c, C, i2, el));
  if (cl.child) { out.push('', `${i2}Service-policy : ${cl.child}`); if (c.child) out.push(...policyBlock(L, d, key, c.child, ind + '    ')); }
  return out;
}
function policyBlock(L, d, key, node, ind) {
  const out = []; const pr = (node.classes || []).filter(c => c.cl.prio);
  if (pr.length) {
    const el = elapsed(L, d, key), its = pr.flatMap(c => c.items);
    out.push('', `${ind}queue stats for all priority classes:`, `${ind}  Queueing`);
    if (d.sw) out.push(`${ind}  priority level 1`, `${ind}  `, `${ind}  (total drops) 0`, `${ind}  (bytes output) ${by(its, sent, el)}`);
    else out.push(`${ind}  queue limit 512 packets`, `${ind}  (queue depth/total drops/no-buffer drops) 0/${Math.max(0, pk(its, offered, el) - pk(its, sent, el))}/0`, `${ind}  (pkts output/bytes output) ${pk(its, sent, el)}/${by(its, sent, el)}`);
  }
  for (const c of node.classes || []) out.push(...classBlock(L, d, key, c, node.C, ind));
  return out;
}
function showPmapIf(S, a) {
  const L = S.L, d = R(S), out = []; let only = null, dir = null, cls = null;
  for (let k = 0; k < a.length; k++) {
    const w = a[k].toLowerCase();
    if ('input'.startsWith(w) && w.length > 1) dir = 'in'; else if ('output'.startsWith(w) && w.length > 1) dir = 'out';
    else if ('class'.startsWith(w) && w.length > 2) { cls = a[++k]; if (!cls) return INC; }
    else { const n = normIf(a[k] + (a[k + 1] && /^\d/.test(a[k + 1]) ? a[++k] : '')); if (!n || !d.ifs[n]) return { caret: k }; only = n; }
  }
  for (const [ifn, i] of Object.entries(d.ifs)) {
    if (only && ifn !== only) continue;
    const dirs = ['in', 'out'].filter(x => i.sp[x] && (!dir || dir === x)); if (!dirs.length) continue;
    out.push(` ${ifn} `);
    for (const x of dirs) {
      // sans trafic à cette étape, la politique est attachée mais tous ses compteurs valent 0
      const pm = d.pmaps[i.sp[x]]; if (!pm) continue;
      const node = L.c.obs[S.rn + '|' + ifn + '|' + x] || { C: i.speed * 1000, classes: polClasses(pm).map(cl => ({ name: cl.name, cl, items: [], child: null })) };
      ev(L, 'pmapif', { d: S.rn, i: ifn, dir: x, p: i.sp[x] });
      out.push('', `  Service-policy ${x === 'in' ? 'input' : 'output'}: ${i.sp[x]}`);
      let blk = policyBlock(L, d, ifn + '|' + x, node, '    ');
      if (cls) { const s = blk.findIndex(l => l.includes(`Class-map: ${cls} (`)); if (s < 0) blk = []; else { let e = s + 1; while (e < blk.length && !/^\s*Class-map: /.test(blk[e])) e++; blk = blk.slice(s - 1, e); } }
      out.push(...blk);
    }
    out.push('');
  }
  return out.join('\n');
}
function fmtPolClass(cl, ind) {
  const o = [];
  const lv = cl.prio && cl.prio.level ? `level ${cl.prio.level} ` : '';
  if (cl.prio) o.push(cl.prio.kbps ? `${ind}priority ${lv}${cl.prio.kbps} (kbps)` + (cl.prio.burst ? ` ${cl.prio.burst} (bytes)` : '') : cl.prio.pct ? `${ind}priority ${lv}${cl.prio.pct} (%)` : `${ind}priority` + (cl.prio.level ? ` level ${cl.prio.level}` : ''));
  if (cl.bw) o.push(cl.bw.kbps ? `${ind}bandwidth ${cl.bw.kbps} (kbps)` : `${ind}bandwidth ${cl.bw.pct} (%)`);
  if (cl.bwr) o.push(cl.bwr.pct != null ? `${ind}bandwidth remaining ${cl.bwr.pct} (%)` : `${ind}bandwidth remaining ratio ${cl.bwr.ratio}`);
  if (cl.shape) o.push(`${ind}Average Rate Traffic Shaping`, cl.shape.pct != null ? `${ind}cir ${cl.shape.pct}%` : `${ind}cir ${cl.shape.avg} (bps)` + (cl.shape.bc ? ` bc ${cl.shape.bc} (bits)` : '') + (cl.shape.be != null ? ` be ${cl.shape.be} (bits)` : ''));
  if (cl.fq) o.push(`${ind}fair-queue${cl.fqp ? ' pre-classify' : ''}`);
  if (cl.wred) {
    o.push(`${ind}packet-based wred, exponential weight 9`);
    const ks = Object.keys(cl.wt || {}).map(Number).sort((a, b) => a - b);
    if (ks.length) o.push(`${ind}`, `${ind}${cl.wred === 'dscp' ? 'dscp ' : 'class'}    min-threshold    max-threshold    mark-probablity`, `${ind}----------------------------------------------------------`, ...ks.map(k => `${ind}${`${thName(cl.wred, k)}${cl.wred === 'dscp' ? ` (${k})` : ''}`.padEnd(12)}${String(cl.wt[k][0]).padEnd(17)}${String(cl.wt[k][1]).padEnd(17)}1/${cl.wt[k][2] || 10}`));
  }
  if (cl.ql) o.push(`${ind}queue-limit ${cl.ql} packets`);
  if (cl.qb) o.push(`${ind}queue-buffers ratio ${cl.qb}`);
  if (cl.police) { const p = cl.police; o.push(`${ind}police ${p.pct != null ? 'cir percent ' + p.pct : 'cir ' + p.cir}${p.bc || p.pct == null ? ' bc ' + bcOf(p, p.cir || 0) : ''}${p.ppct != null ? ' pir percent ' + p.ppct : p.pir ? ' pir ' + p.pir : ''}${p.be ? ' be ' + p.be : ''}`, `${ind}  conform-action ${actTxt(p.conform)} `, `${ind}  exceed-action ${actTxt(p.exceed)} `, ...(p.violate ? [`${ind}  violate-action ${actTxt(p.violate)} `] : [])); }
  o.push(...setCfg(cl).map(x => ind + x));
  if (cl.child) o.push(`${ind}service-policy ${cl.child}`);
  return o;
}
const setCfg = cl => [...(cl.set != null ? [cl.setK === 'prec' ? `set precedence ${cl.set >> 3}` : `set ${cl.setK} ${dscpName(cl.set)}`] : []), ...(cl.setCos != null ? [`set cos ${cl.setCos}`] : []), ...(cl.setQg != null ? [`set qos-group ${cl.setQg}`] : []), ...(cl.setT != null ? [`set ip dscp tunnel ${dscpName(cl.setT)}`] : []), ...(cl.setImp != null ? [`set mpls experimental imposition ${cl.setImp}`] : []), ...(cl.setTop != null ? [`set mpls experimental topmost ${cl.setTop}`] : [])];
function showPmap(S, a) {
  const d = R(S), names = a[0] ? [a[0]] : Object.keys(d.pmaps); let only = null;
  if (a[0] && !d.pmaps[a[0]]) return `Policy Map ${a[0]} not found`; ev(S.L, 'pmap', { d: S.rn, p: a[0] || null });
  if (a[1]) { if (!'class'.startsWith(a[1].toLowerCase())) return { caret: 1 }; only = a[2]; if (!only) return INC; }
  return names.map(n => { const pm = d.pmaps[n]; return [`  Policy Map ${n}`, ...(pm.desc ? [`    Description: ${pm.desc}`] : []), ...pm.cls.filter(c => !only || c.name === only).flatMap(c => [`    Class ${c.name}`, ...fmtPolClass(c, '      ')])].join('\n'); }).join('\n\n');
}
function showCmap(S, a) {
  const d = R(S), names = a[0] ? [a[0]] : Object.keys(d.cmaps); if (a[0] && !d.cmaps[a[0]] && a[0] !== 'class-default') return `Class-map ${a[0]} not found`;
  ev(S.L, 'cmap', { d: S.rn }); const out = [];
  names.filter(n => d.cmaps[n]).forEach(n => { const cm = d.cmaps[n]; out.push(` Class Map ${cm.any ? 'match-any' : 'match-all'} ${n} (id ${Object.keys(d.cmaps).indexOf(n) + 1})`); if (cm.desc) out.push(`   Description: ${cm.desc}`); (cm.m.length ? cm.m : [{ t: 'none' }]).forEach(m => out.push(m.t === 'none' ? '   Match none ' : matchText(d, m, '   ')[0].replace('Match: ', 'Match ').replace(/Match {2,}/, 'Match '))); out.push(''); });
  if (!a[0] || a[0] === 'class-default') out.push(' Class Map match-any class-default (id 0)', '   Match any ', '');
  return out.join('\n');
}
// ---------------------------------------------------------------- ACL (IPv4 et IPv6)
const PORTN = { www: 80, http: 80, domain: 53, ntp: 123, bootps: 67, bootpc: 68, snmp: 161, telnet: 23, ftp: 21, smtp: 25, pop3: 110, sip: 5060, isakmp: 500, syslog: 514, tftp: 69 };
const portVal = w => { if (w == null) return null; const s = w.toLowerCase(); if (/^\d+$/.test(s) && +s <= 65535) return +s; return Object.prototype.hasOwnProperty.call(PORTN, s) ? PORTN[s] : null; };
function parseAddr(t, k, v6) {
  const w = (t[k] || '').toLowerCase();
  if (w === 'any') return { a: { any: true }, k: k + 1 };
  if (v6) {
    if (w === 'host') { const h = Q.ip6hex(t[k + 1] || ''); return h ? { a: { p6: h, l6: 128, txt: 'host ' + Q.ip6txt(h) }, k: k + 2 } : { err: k + 1 }; }
    const m = w.split('/'), h = Q.ip6hex(m[0]), l = num(m[1], 0, 128); return h && l != null ? { a: { p6: h, l6: l, txt: Q.ip6txt(h) + '/' + l }, k: k + 1 } : { err: k };
  }
  if (w === 'host') { const n = Q.ip2n(t[k + 1] || ''); if (n == null) return { err: k + 1 }; return { a: { n, w: 0, txt: 'host ' + t[k + 1] }, k: k + 2 }; }
  const n = Q.ip2n(t[k] || ''), wc = Q.ip2n(t[k + 1] || ''); if (n == null) return { err: k }; if (wc == null) return { err: k + 1 };
  return { a: { n, w: wc, txt: t[k] + ' ' + t[k + 1] }, k: k + 2 };
}
function parsePort(t, k) {
  const w = (t[k] || '').toLowerCase();
  if (['eq', 'neq', 'gt', 'lt'].includes(w)) { const v = []; let j = k + 1; while (t[j] && portVal(t[j]) != null && (w === 'eq' || w === 'neq' || j === k + 1)) { v.push(portVal(t[j])); j++; } if (!v.length) return { err: k + 1 }; return { p: { op: w, v, txt: w + ' ' + t.slice(k + 1, j).join(' ') }, k: j }; }
  if (w === 'range') { const a = portVal(t[k + 1]), b = portVal(t[k + 2]); if (a == null || b == null) return { err: k + 1 }; return { p: { op: 'range', v: [a, b], txt: `range ${t[k + 1]} ${t[k + 2]}` }, k: k + 3 }; }
  return { p: null, k };
}
function parseAce(t, v6) {
  const act = t[0].toLowerCase(), w = (t[1] || '').toLowerCase(), proto = w === '50' ? 'esp' : w === '47' ? 'gre' : w;
  if (!(v6 ? ['ipv6', 'tcp', 'udp', 'icmp', 'esp'] : ['ip', 'tcp', 'udp', 'icmp', 'gre', 'esp']).includes(proto)) return { err: 1 };
  const tu = proto === 'tcp' || proto === 'udp', s = parseAddr(t, 2, v6); if (s.err != null) return { err: s.err >= t.length ? -1 : s.err };
  let k = s.k, sp = null, dp = null;
  if (tu) { const r = parsePort(t, k); if (r.err != null) return { err: r.err }; sp = r.p; k = r.k; }
  const dd = parseAddr(t, k, v6); if (dd.err != null) return { err: dd.err >= t.length ? -1 : dd.err }; k = dd.k;
  if (tu) { const r = parsePort(t, k); if (r.err != null) return { err: r.err }; dp = r.p; k = r.k; }
  let dscp = null;
  if ((t[k] || '').toLowerCase() === 'dscp') { dscp = dscpParse(t[k + 1]); if (dscp == null) return { err: k + 1 }; k += 2; }
  if (k < t.length) return { err: k };
  return { r: { act, proto, src: s.a, dst: dd.a, sport: sp, dport: dp, dscp } };
}
function aceText(r) {
  if (r.remark) return `remark ${r.remark}`;
  const a = x => x.any ? 'any' : x.txt, p = x => x ? ' ' + x.txt : '';
  return `${r.act} ${r.proto} ${a(r.src)}${p(r.sport)} ${a(r.dst)}${p(r.dport)}${r.dscp != null ? ' dscp ' + dscpName(r.dscp) : ''}`;
}
// correspondances estimées : paquets des flux qui traversent l'équipement et que cette entrée reconnaît la première
function aclHits(L, d, acl, r) {
  let n = 0;
  for (const f of Object.values(L.F)) {
    const fl = L.c.fl[f.id]; if (!fl || !(d.sw ? f.sw === d.name : d.site === f.from) || !!acl.v6 !== (f.fam === 6)) continue;
    const h = { proto: f.proto, src: f.src, sp: f.sp, dst: f.dst, dp: f.dp, dscp: fl.dAcc };
    if (acl.rules.find(x => !x.remark && Q.aceMatch(x, h)) === r) n += Math.round(fl.thr * 1000 / 8 / (Q.ipLen(f) + 18) * (L.t + 600));
  }
  return n;
}
function showAcl(S, a, v6) {
  const d = R(S), out = [];
  for (const [n, acl] of Object.entries(d.acls)) {
    if ((a[0] && a[0] !== n) || (v6 != null && !!acl.v6 !== v6)) continue;
    out.push(acl.v6 ? `IPv6 access list ${n}` : `Extended IP access list ${n}`);
    for (const r of acl.rules) { if (r.remark) continue; const h = aclHits(S.L, d, acl, r), m = h ? ` (${h} matches)` : ''; out.push(acl.v6 ? `    ${aceText(r)}${m} sequence ${r.seq}` : `    ${r.seq} ${aceText(r)}${m}`); }
  }
  ev(S.L, 'acl', { d: S.rn }); return out.join('\n');
}
// ---------------------------------------------------------------- NBAR2
function showNbarAttr(S, a) {
  const p = (a[0] || '').toLowerCase(), d = R(S); if (!p) return INC; const cu = Object.keys(d.nbarc).find(x => x.toLowerCase() === p); if (!cu && !Q.NBARP.includes(p)) return { caret: 0 };
  const e = Object.values(Q.NB).find(x => x.p.includes(p)), AT = { 'rtp-video': ['multimedia-conferencing', 'business-relevant'], http: ['transactional-data', 'default'], netflix: ['multimedia-streaming', 'business-irrelevant'], bittorrent: ['bulk-data', 'business-irrelevant'], dns: ['ops-admin-mgmt', 'business-relevant'], ntp: ['ops-admin-mgmt', 'business-relevant'], snmp: ['ops-admin-mgmt', 'business-relevant'], ssh: ['ops-admin-mgmt', 'business-relevant'], 'webex-meeting': ['multimedia-conferencing', 'business-relevant'] };
  const [tc, br] = cu ? ['other', 'default'] : e ? [e.tc, e.br] : AT[p] || ['transactional-data', 'default']; ev(S.L, 'nbattr', { d: S.rn, p });
  const l = (k, v) => `${k.padStart(24)} : ${v}`; return ['', l('Protocol Name', cu || p), l('traffic-class', tc), l('business-relevance', br)].join('\n');
}
function showNbar(S, a) {
  const L = S.L, d = R(S); let only = null, top = null;
  for (let k = 0; k < a.length; k++) { const w = a[k].toLowerCase(); if (w === 'interface') { const n = normIf(a[k + 1] || ''); if (!n || !d.ifs[n]) return { caret: k + 1 }; only = n; k++; } else if (w === 'top-n') { top = num(a[k + 1], 1, 1000); if (top == null) return { caret: k + 1 }; k++; } else return { caret: k }; }
  const out = [];
  for (const [ifn, i] of Object.entries(d.ifs)) {
    if (!i.nbar || (only && ifn !== only)) continue;
    const agg = {};
    for (const f of Object.values(L.F)) {
      const fl = L.c.fl[f.id], side = f.from === d.site ? 0 : f.to === d.site ? 1 : -1; if (!fl || side < 0) continue;
      const lan = side ? LAN : f.ing || LAN, wan = fl.mpls ? MPL : WAN, dir = ifn === lan ? (side ? 'out' : 'in') : ifn === wan ? (side ? 'in' : 'out') : null; if (!dir) continue;
      // sur l'interface physique, un paquet déjà mis en tunnel n'est plus que du GRE ou de l'IPsec
      const p = ifn === wan && fl.enc ? (fl.enc === 'gre' ? 'gre' : 'ipsec') : Q.customOf(d, f) || ({ voix: 'rtp-audio', visio: 'ms-teams-video', bkp: 'unknown' })[f.app] || (Q.NB[f.app] || Q.NB.probe).p[0] || 'unknown';
      agg[p] = agg[p] || { in: 0, out: 0 }; agg[p][dir] += fl.thr * 1000;
    }
    const el = L.t + 754, fmt = v => String(v).padEnd(25); let rows = Object.entries(agg).sort((x, y) => (y[1].in + y[1].out) - (x[1].in + x[1].out)); if (top) rows = rows.slice(0, top);
    out.push('', ` ${ifn} `, '', ` Last clearing of "show ip nbar protocol-discovery" counters ${two(Math.floor(el / 3600))}:${two(Math.floor(el / 60) % 60)}:${two(Math.floor(el) % 60)}`, '', '',
      '                              Input                    Output                   ', '                              -----                    ------                   ',
      ' Protocol                     Packet Count             Packet Count             ', '                              Byte Count               Byte Count               ',
      '                              30sec Bit Rate (bps)     30sec Bit Rate (bps)     ', '                              30sec Max Bit Rate (bps) 30sec Max Bit Rate (bps) ', ' ------------------------     ------------------------ ------------------------');
    const row = (n, r) => [(' ' + n).padEnd(30) + fmt(Math.round(r.in / 8 * el / 1100)) + Math.round(r.out / 8 * el / 1100), ' '.repeat(30) + fmt(Math.round(r.in / 8 * el)) + Math.round(r.out / 8 * el), ' '.repeat(30) + fmt(Math.round(r.in)) + Math.round(r.out), ' '.repeat(30) + fmt(Math.round(r.in * 1.3)) + Math.round(r.out * 1.3)];
    const tot = { in: 0, out: 0 }; rows.forEach(([p, r]) => { tot.in += r.in; tot.out += r.out; out.push(...row(p, r)); }); out.push(...row('Total', tot)); ev(L, 'nbar', { d: d.name, i: ifn });
  }
  return out.join('\n');
}
// ---------------------------------------------------------------- show interfaces, tunnels, IPsec, MPLS
const roleUp = (d, i) => !i.shut && !(d.sw && i.role === 'empty') && !(i.role === 'tun' && !(i.src && i.dst));
function ifRates(L, d, n) {
  const o = L.c.obs[d.name + '|' + n + '|out'], sumI = (node, f) => (node ? node.classes.length ? node.classes : [] : []).reduce((s, c) => s + c.items.reduce((x, it) => x + f(it), 0), 0);
  let inR = 0, outR = sumI(o, it => it.snt), drops = sumI(o, it => it.off - it.snt), seen = !!(o && o.classes.length);
  for (const f of Object.values(L.F)) {
    const fl = L.c.fl[f.id], k = fl.thr * 1000; if (d.sw) continue;
    if (d.pe) { if (!fl.mpls) continue; const near = Q.SITE[f.from].pe === d.name; if (n === LAN ? near : !near) inR += k; else if (!seen) outR += k; continue; }
    const mine = f.from === d.site, his = f.to === d.site, w = fl.mpls ? MPL : WAN, tn = fl.enc && fl.tun;
    if (mine) { if (n === (f.ing || LAN)) inR += k; if (!seen && (n === w || n === tn)) outR += k; }
    if (his) { if (n === LAN) outR += seen ? 0 : k; if (n === w || (fl.enc && n === Q.tunTo(d, f.from))) inR += k; }
  }
  return { inR, outR, drops: Math.round(drops / 8 / 1300 * (L.t + 30)) };
}
function showIfs(S, a) {
  const L = S.L, d = R(S); let names = Object.keys(d.ifs);
  if (a.length) { const n = normIf(a.join('')); if (!n || !d.ifs[n]) return { caret: 0 }; names = [n]; }
  ev(L, 'showif', { d: d.name, i: names.length === 1 ? names[0] : null });
  return names.map((n, k) => {
    const i = d.ifs[n], up = roleUp(d, i), st = i.shut ? 'administratively down' : up || i.role === 'tun' ? 'up' : 'down', { inR, outR, drops } = ifRates(L, d, n), bw = i.bw || i.speed;
    const ld = r => Math.min(255, Math.max(1, Math.round(r / (bw * 1000) * 255))), pol = i.sp.out && polHasQueuing(d, i.sp.out) ? 'Class-based queueing' : 'fifo', head = [`${n} is ${st}, line protocol is ${up ? 'up' : 'down'} `];
    if (i.role === 'tun') head.push('  Hardware is Tunnel'); else { const mac = d.sw ? `00a3.d1f4.${(0x7a00 + k).toString(16)}` : `${Q.RT[d.name].mac}${k}`; head.push(`  Hardware is ${d.sw ? 'Gigabit Ethernet' : 'vNIC'}, address is ${mac} (bia ${mac})`); }
    if (i.desc) head.push(`  Description: ${i.desc}`); if (i.ip) head.push(`  Internet address is ${i.ip}`);
    head.push(`  MTU ${i.role === 'tun' ? 9976 : 1500} bytes, BW ${bw} Kbit/sec, DLY ${i.role === 'tun' ? 50000 : 10} usec, `, `     reliability 255/255, txload ${ld(outR)}/255, rxload ${ld(inR)}/255`);
    if (i.role === 'tun') head.push('  Encapsulation TUNNEL, loopback not set', '  Keepalive not set', '  Tunnel linestate evaluation up', `  Tunnel source ${i.src ? `${(d.ifs[normIf(i.src)] || {}).ip ? d.ifs[normIf(i.src)].ip.split('/')[0] : i.src} (${normIf(i.src) || i.src})` : 'UNKNOWN'}, destination ${i.dst || 'UNKNOWN'}`, '  Tunnel protocol/transport GRE/IP', '    Key disabled, sequencing disabled', '    Checksumming of packets disabled', `  Tunnel TTL 255${i.tos != null ? `, Tunnel TOS 0x${i.tos.toString(16).toUpperCase()}` : ''}`, `  Tunnel transport MTU ${i.prot ? 1436 : 1476} bytes`, ...(i.prot ? [`  Tunnel protection via IPSec (profile "${i.prot}")`] : []));
    else head.push('  Encapsulation ARPA, loopback not set', `  Full Duplex, ${bw >= 1000000 ? '1000Mbps' : i.speed / 1000 + 'Mbps'}, link type is auto, media type is ${d.sw ? '10/100/1000BaseTX' : 'Virtual'}`);
    return [...head, '  Last clearing of "show interface" counters never', `  Input queue: 0/375/0/0 (size/max/drops/flushes); Total output drops: ${drops}`, `  Queueing strategy: ${pol}`, '  Output queue: 0/40 (size/max)', `  ${i.load || 30} second input rate ${Math.round(inR)} bits/sec, ${Math.round(inR / 8 / 1100)} packets/sec`, `  ${i.load || 30} second output rate ${Math.round(outR)} bits/sec, ${Math.round(outR / 8 / 1100)} packets/sec`].join('\n');
  }).join('\n');
}
function showIpBrief(S, a, v6) {
  const d = R(S), l = Object.entries(d.ifs).filter(([, i]) => !(d.sw && i.role === 'empty'));
  if (v6) return l.map(([n, i]) => `${n.padEnd(23)}[${i.shut ? 'administratively down' : 'up'}/${roleUp(d, i) ? 'up' : 'down'}]\n    ${i.ip6 ? i.ip6.split('/')[0].toUpperCase() : 'unassigned'}`).join('\n');
  return ['Interface              IP-Address      OK? Method Status                Protocol', ...l.map(([n, i]) => n.padEnd(23) + (i.ip ? i.ip.split('/')[0] : 'unassigned').padEnd(16) + 'YES ' + (i.ip ? 'NVRAM  ' : 'unset  ') + (i.shut ? 'administratively down' : 'up').padEnd(22) + (roleUp(d, i) ? 'up' : 'down'))].join('\n');
}
function showIfStatus(S) {
  const d = R(S), out = ['Port         Name               Status       Vlan       Duplex  Speed Type'];
  for (const [n, i] of Object.entries(d.ifs)) { const con = i.role !== 'empty' && !i.shut; out.push(shortIf(n).padEnd(13) + (i.desc || '').slice(0, 18).padEnd(19) + (i.shut ? 'disabled' : con ? 'connected' : 'notconnect').padEnd(13) + (i.mode === 'trunk' ? 'trunk' : String(i.vlan)).padEnd(11) + (con ? 'a-full' : '  auto').padEnd(8) + (con ? 'a-1000' : '  auto') + ' 10/100/1000BaseTX'); }
  return out.join('\n');
}
function showCdp(S) {
  const d = R(S), out = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone, ', '                  D - Remote, C - CVTA, M - Two-port Mac Relay ', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID'], n0 = out.length;
  const row = (dev, ifn, hold, cap, plat, port) => out.push(dev.padEnd(17) + Q.cdpIf(ifn).padEnd(18) + hold.padEnd(11) + cap.padStart(10) + '  ' + plat.padEnd(10) + port);
  if (d.sw) for (const [n, i] of Object.entries(d.ifs)) { const p = +n.split('/').pop(); if (i.role === 'phone') row(`SEP00EBD5${d.site === 'siege' ? 'A1C3' : 'B7E2'}${two(p)}`, n, '148', 'H P M', 'IP Phone', 'Port 1'); if (i.role === 'uplink') row(Q.SW[d.name].rt, n, '171', 'R I', 'C8000V', 'Gig 2'); }
  else { const s = d.site && Q.SITE[d.site]; if (s && s.sw) row(s.sw, LAN, '133', 'S I', 'C9300-48P', 'Gig 1/0/48'); if (s && s.pe && S.L.D[s.pe]) row(s.pe, MPL, '140', 'R I', 'C8000V', 'Gig 2'); if (d.pe) { row(d.name === 'pe-paris' ? 'pe-lyon' : 'pe-paris', WAN, '155', 'R I', 'C8000V', 'Gig 1'); row(d.name === 'pe-paris' ? 'rt-siege' : 'rt-lyon', LAN, '122', 'R I', 'C8000V', 'Gig 3'); } }
  out.push('', `Total cdp entries displayed : ${out.length - n0}`); return out.join('\n');
}
function showSa(S) {
  const L = S.L, d = R(S), out = [];
  for (const [n, i] of Object.entries(d.ifs)) {
    if (i.role !== 'tun' || !i.prot || !i.dst) continue; const peer = Q.siteOfIp(i.dst), me = Q.SITE[d.site].wan, el = L.t + 640; let tx = 0, rx = 0;
    for (const f of Object.values(L.F)) { const fl = L.c.fl[f.id]; if (!fl.enc) continue; const n = Math.round(fl.thr * 1000 / 8 / (Q.ipLen(f) + 60) * el); if (f.from === d.site && f.to === peer) tx += n; if (f.to === d.site && f.from === peer) rx += n; }
    const rp = Math.round((L.c.replay[d.name + '|' + peer] || 0) * el); ev(L, 'sa', { d: d.name, rp });
    out.push('', `interface: ${n}`, `    Crypto map tag: ${n}-head-0, local addr ${me}`, '', '   protected vrf: (none)', `   local  ident (addr/mask/prot/port): (${me}/255.255.255.255/47/0)`, `   remote ident (addr/mask/prot/port): (${i.dst}/255.255.255.255/47/0)`, `   current_peer ${i.dst} port 500`, '     PERMIT, flags={origin_is_acl,}',
      `    #pkts encaps: ${tx}, #pkts encrypt: ${tx}, #pkts digest: ${tx}`, `    #pkts decaps: ${rx}, #pkts decrypt: ${rx}, #pkts verify: ${rx}`, '    #pkts compressed: 0, #pkts decompressed: 0', `    #pkts replay failed (rcv): ${rp}`, '    #send errors 0, #recv errors 0', '', `     local crypto endpt.: ${me}, remote crypto endpt.: ${i.dst}`, `     plaintext mtu 1458, path mtu 1500, ip mtu 1500, ip mtu idb ${WAN}`, '', '     inbound esp sas:', '      spi: 0x4C1D1E90(1276976784)', '        transform: esp-gcm 256 ,', '        in use settings ={Transport, }', `        replay detection support: ${d.replay == null ? 'N' : `Y  replay window size: ${d.replay}`}`, '        Status: ACTIVE(ACTIVE)');
  }
  return out.join('\n');
}
function showMpls(S) { const d = R(S), out = ['Interface              Type                  IP            Tunnel   BGP Static Operational']; Object.entries(d.ifs).filter(([, i]) => i.mpls).forEach(([n]) => out.push(n.padEnd(23) + 'Unknown'.padEnd(22) + 'Yes (ldp)     No       No  No     Yes')); return out.join('\n'); }
function showVersion(S) {
  const d = R(S), sw = d.sw;
  return [`Cisco IOS XE Software, Version ${d.ver}`, `Cisco IOS Software [Cupertino], ${sw ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'Virtual XE Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.9.4a, RELEASE SOFTWARE (fc3)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2023 by Cisco Systems, Inc.', '',
    `${d.host} uptime is 11 weeks, 2 days, 4 hours, 7 minutes`, `System image file is "bootflash:${sw ? 'packages.conf' : 'packages.conf'}"`, '', `cisco ${d.model} (${sw ? 'X86' : 'VXE'}) processor ${sw ? '' : '(revision VXE) '}with 2028465K/3075K bytes of memory.`, `Router operating mode: ${d.plat === 'cedge' ? 'Controller-Managed' : 'Autonomous'}`, '', `${Object.keys(d.ifs).filter(x => /^Gig/.test(x)).length} Gigabit Ethernet interfaces`, 'Configuration register is 0x2102'].filter(l => !(sw && /operating mode/.test(l))).join('\n');
}
function showClock(S) { const c = clk(S.L); return `*${two(c.h)}:${two(c.m)}:${two(c.s)}.${String((S.L.seq * 37) % 1000).padStart(3, '0')} CEST Tue Oct 12 2027`; }
function showLog(S) {
  const L = S.L, d = R(S), x = [];
  for (const [k, n] of Object.entries(L.c.replay)) { const [rn, from] = k.split('|'); if (rn === d.name && n > 0) x.push(`${stamp(L)}: %IOSXE-3-PLATFORM: R0/0: cpp_cp: QFP:0.0 Thread:060 TS:00000113288382801112 %IPSEC-3-REPLAY_ERROR: IPSec SA receives anti-replay error, DP Handle 3, src_addr ${Q.SITE[from].wan}, dest_addr ${Q.SITE[d.site].wan}, SPI 0x4c1d1e90`); }
  if (x.length) ev(L, 'replaylog', { d: d.name });
  return ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'Log Buffer (8192 bytes):', '', ...d.log, ...x].join('\n');
}
function showSdwan(S) {
  const a = R(S).sdacl, o = ['policy', ' class-map', ...a.map.map(([n, q]) => `  class ${n} queue ${q}`), ' !', ` access-list ${a.name}`]; ev(S.L, 'sdrun', { d: S.rn });
  a.seq.forEach((r, k) => o.push(`  sequence ${k * 10 + 1}`, '   match', `    dscp ${r.dscp.join(' ')}`, '   !', '   action accept', `    class ${r.cls}`, '   !', '  !')); o.push('  default-action accept', ' !', '!', 'sdwan', ` interface ${LAN}`, `  access-list ${a.name} in`, ' exit', '!'); return o.join('\n');
}
// ---------------------------------------------------------------- show running-config
function classCfg(c) {
  const x = [], p = c.prio, lv = p && p.level ? ` level ${p.level}` : '';
  if (p) x.push(`priority${lv}` + (p.kbps ? ` ${p.kbps}${p.burst ? ' ' + p.burst : ''}` : p.pct ? ` percent ${p.pct}` : ''));
  if (c.bw) x.push(c.bw.kbps ? `bandwidth ${c.bw.kbps}` : `bandwidth percent ${c.bw.pct}`);
  if (c.bwr) x.push(c.bwr.pct != null ? `bandwidth remaining percent ${c.bwr.pct}` : `bandwidth remaining ratio ${c.bwr.ratio}`);
  if (c.shape) x.push(`shape average ${c.shape.pct != null ? 'percent ' + c.shape.pct : c.shape.avg}${c.shape.bc ? ' ' + c.shape.bc : ''}${c.shape.be != null ? ' ' + c.shape.be : ''}`);
  if (c.fq) x.push(c.fqp ? 'fair-queue pre-classify' : 'fair-queue');
  if (c.wred) { x.push(c.wred === 'dscp' ? 'random-detect dscp-based' : 'random-detect'); Object.keys(c.wt || {}).map(Number).sort((a, b) => a - b).forEach(k => x.push(`random-detect ${c.wred === 'dscp' ? 'dscp ' + dscpName(k) : 'precedence ' + k} ${c.wt[k].join(' ')}`)); if (c.ecn) x.push('random-detect ecn'); }
  if (c.ql) x.push(`queue-limit ${c.ql} packets`); if (c.qb) x.push(`queue-buffers ratio ${c.qb}`); x.push(...setCfg(c));
  if (c.police) { const q = c.police; x.push(`police cir ${q.pct != null ? 'percent ' + q.pct : q.cir}${q.bc ? ' bc ' + q.bc : ''}${q.ppct != null ? ' pir percent ' + q.ppct : q.pir ? ' pir ' + q.pir : ''}${q.be ? ' be ' + q.be : ''}`, ` conform-action ${actTxt(q.conform)} `, ` exceed-action ${actTxt(q.exceed)} `, ...(q.violate ? [` violate-action ${actTxt(q.violate)} `] : [])); }
  if (c.child) x.push(`service-policy ${c.child}`);
  return x;
}
const matchCfg = m => (m.neg ? 'match not ' : 'match ') + (m.t === 'dscp' ? (m.ip ? 'ip ' : '') + 'dscp ' + m.v.map(dscpName).join(' ') + ' ' : m.t === 'prec' ? (m.ip ? 'ip ' : '') + 'precedence ' + m.v.join(' ') + ' ' : m.t === 'acl' ? 'access-group ' + (/^\d+$/.test(m.v) ? '' : 'name ') + m.v : m.t === 'proto' ? 'protocol ' + m.v : m.t === 'attr' ? `protocol attribute ${m.k} ${m.v}` : m.t === 'cos' ? 'cos ' + m.v.join(' ') : m.t === 'qg' ? 'qos-group ' + m.v : m.t === 'cmap' ? 'class-map ' + m.v : m.t === 'exp' ? 'mpls experimental topmost ' + m.v.join('  ') + ' ' : 'any ');
function ifBlock(d, n) {
  const i = d.ifs[n], b = [`interface ${n}`]; if (i.desc) b.push(` description ${i.desc}`);
  if (d.sw) {
    if (i.mode === 'trunk') b.push(' switchport mode trunk'); else if (i.role !== 'empty') { b.push(` switchport access vlan ${i.vlan}`, ' switchport mode access'); if (i.vvlan) b.push(` switchport voice vlan ${i.vvlan}`); }
    if (i.tdev) b.push(' trust device cisco-phone'); if (i.role !== 'uplink' && i.role !== 'empty') b.push(' spanning-tree portfast');
  } else {
    if (i.bw) b.push(` bandwidth ${i.bw}`); if (i.vrf) b.push(` vrf forwarding ${i.vrf}`);
    b.push(i.ip ? ` ip address ${i.ip.split('/')[0]} ${Q.n2ip(Q.len2mask(+i.ip.split('/')[1]))}` : ' no ip address'); if (i.nbar) b.push(' ip nbar protocol-discovery'); if (i.mss) b.push(` ip tcp adjust-mss ${i.mss}`);
    if (i.load && i.role !== 'tun') b.push(` load-interval ${i.load}`);
    if (i.shut) b.push(' shutdown'); if (i.role !== 'tun') b.push(...(i.speed < 1000000 ? [` speed ${i.speed / 1000}`, ' no negotiation auto'] : [' negotiation auto'])); if (i.ip6) b.push(` ipv6 address ${i.ip6.toUpperCase()}`); if (i.mpls) b.push(' mpls ip');
    if (i.role === 'tun') { if (i.pre) b.push(' qos pre-classify'); if (i.src) b.push(` tunnel source ${normIf(i.src) || i.src}`); if (i.tos != null) b.push(` tunnel tos ${i.tos}`); if (i.dst) b.push(` tunnel destination ${i.dst}`); if (i.prot) b.push(` tunnel protection ipsec profile ${i.prot}`); }
  }
  if (i.sp.in) b.push(` service-policy input ${i.sp.in}`); if (i.sp.out) b.push(` service-policy output ${i.sp.out}`);
  return b;
}
const cmapCfg = d => Object.entries(d.cmaps).flatMap(([n, cm]) => [`class-map ${cm.any ? 'match-any' : 'match-all'} ${n}`, ...(cm.desc ? [` description ${cm.desc}`] : []), ...cm.m.map(m => ' ' + matchCfg(m))]);
const pmapCfg = d => Object.entries(d.pmaps).flatMap(([n, pm]) => [`policy-map ${n}`, ...(pm.desc ? [` description ${pm.desc}`] : []), ...pm.cls.flatMap(c => [` class ${c.name}`, ...classCfg(c).map(l => '  ' + l)])]);
const aclCfg = d => Object.entries(d.acls).flatMap(([n, a]) => a.v6 ? [`ipv6 access-list ${n}`, ...a.rules.map(r => ` sequence ${r.seq} ${r.remark ? 'remark ' + r.remark : aceText(r)}`)] : [`ip access-list extended ${n}`, ...a.rules.map(r => r.remark ? ` ${r.seq} remark ${r.remark}` : ` ${r.seq} ${aceText(r)}`)]);
const nbCfg = d => Object.entries(d.nbarc).map(([n, c]) => `ip nbar custom ${n} ssl unique-name ${c.name}${c.id ? ' id ' + c.id : ''}`);
function cryCfg(d) {
  const p = [...new Set(Object.values(d.ifs).map(i => i.prot).filter(Boolean))]; if (!p.length) return [];
  return [...(d.replay == null ? ['crypto ipsec security-association replay disable'] : d.replay !== 64 ? [`crypto ipsec security-association replay window-size ${d.replay}`, '!'] : []), 'crypto ipsec transform-set TS-GCM esp-gcm 256 ', ' mode transport', '!', ...p.flatMap(x => [`crypto ipsec profile ${x}`, ' set transform-set TS-GCM ', ' set ikev2-profile IKE-AURORA'])];
}
const wrapCfg = b => ['Building configuration...', '', `Current configuration : ${b.join('\n').length + 1} bytes`, ...b].join('\n');
function runCfg(L, d) {
  const c = clk(L), o = ['!', `! Last configuration change at ${two(c.h)}:${two(c.m)}:${two(c.s)} CEST Tue Oct 12 2027 by quentin`, '!', 'version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', `hostname ${d.host}`, '!', 'boot-start-marker', 'boot-end-marker', '!'];
  for (const b of [nbCfg(d), cmapCfg(d), pmapCfg(d), cryCfg(d), ...Object.keys(d.ifs).map(n => ifBlock(d, n)), aclCfg(d)]) if (b.length) o.push(...b, '!');
  o.push('line con 0', ' logging synchronous', ' stopbits 1', 'line vty 0 4', ' login local', ' transport input ssh', '!', 'end'); return wrapCfg(o);
}
// show running-config [interface X | class-map [NOM] | policy-map [NOM]]
function showRun(S, a) {
  const d = R(S), w = (a[0] || '').toLowerCase(); ev(S.L, 'run', { d: S.rn, w });
  if (!w) return runCfg(S.L, d);
  if ('interface'.startsWith(w)) { if (!a[1]) return INC; const n = normIf(a.slice(1).join('')); if (!n || !d.ifs[n]) return { caret: 1 }; return wrapCfg(['!', ...ifBlock(d, n), 'end']); }
  const pick = (l, re) => { if (!a[1]) return l; const s = l.findIndex(x => re.test(x) && x.split(' ').pop() === a[1]); if (s < 0) return []; let e = s + 1; while (e < l.length && /^\s/.test(l[e])) e++; return l.slice(s, e); };
  if (w.length > 1 && 'class-map'.startsWith(w)) return wrapCfg(['!', ...pick(cmapCfg(d), /^class-map/), '!', 'end']);
  if (w.length > 1 && 'policy-map'.startsWith(w)) return wrapCfg(['!', ...pick(pmapCfg(d), /^policy-map/), '!', 'end']);
  return { caret: 0 };
}

// ---------------------------------------------------------------- configuration : interfaces et tunnels
function eachIf(S, fn) { const d = R(S); for (const n of S.ifs) { const r = fn(d.ifs[n], n); if (typeof r === 'string' && r) return r; } return ''; }
function cfgInterface(S, a, neg) {
  const d = R(S); if (!a.length) return INC;
  const n = normIf(a.join('')); if (!n) return { caret: 0 };
  if (/^Tunnel/.test(n) && !d.sw && d.site) { if (neg) { delete d.ifs[n]; return ''; } if (!d.ifs[n]) d.ifs[n] = Q.mkTunnel(); } else if (neg || !d.ifs[n]) return { caret: 0 };
  S.mode = 'if'; S.ifs = [n]; return '';
}
function cfgRange(S, a) {
  const d = R(S); if (!a.length) return INC; const list = [];
  for (const part of a.join(' ').split(',')) {
    const m = part.trim().match(/^(\S+?)\s*-\s*(\d+)$/) || part.trim().match(/^(\S+)$/); if (!m) return { caret: 0 };
    const first = normIf(m[1].replace(/\s+/g, '')); if (!first || !d.ifs[first]) return { caret: 0 };
    const base = first.replace(/\d+$/, ''), lo = +first.match(/(\d+)$/)[1], hi = m[2] ? +m[2] : lo; if (hi < lo) return { caret: 0 };
    for (let k = lo; k <= hi; k++) { const n = base + k; if (!d.ifs[n]) return { caret: 0 }; list.push(n); }
  }
  S.mode = 'ifr'; S.ifs = list; return '';
}
const isTun = S => S.ifs.every(n => /^Tunnel/.test(n));
function cfgTunnel(S, a, neg, what) {
  if (!isTun(S)) return { caret: -1 };
  if (what === 'source') { if (neg) return eachIf(S, i => { i.src = null; }); const n = normIf(a.join('')) || (Q.ip2n(a[0] || '') != null ? a[0] : null); if (!n) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.src = n; }); }
  if (what === 'destination') { if (neg) return eachIf(S, i => { i.dst = null; }); if (Q.ip2n(a[0] || '') == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.dst = a[0]; }); }
  if (what === 'tos') { if (neg) return eachIf(S, i => { i.tos = null; }); const v = num(a[0], 0, 255); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.tos = v; }); }
  if (what === 'protection') { if (neg) return eachIf(S, i => { i.prot = null; }); if (!a[0]) return INC; return eachIf(S, i => { i.prot = a[0]; }); }
  if (what === 'mode') { if (/^gre$/i.test(a[0] || '') && /^ip$/i.test(a[1] || '')) return ''; return a.length < 2 ? INC : '% Mode de tunnel réel, mais non simulé ici : seul « tunnel mode gre ip » l\'est.'; }
  return eachIf(S, i => { i.pre = !neg; });
}
function admission(d, pname, C, ifn) {
  const pm = d.pmaps[pname]; if (!pm) return ''; let used = 0;
  for (const c of polClasses(pm)) {
    let req = 0;
    if (c.prio && (c.prio.kbps || c.prio.pct)) req = c.prio.kbps ? c.prio.kbps * 1000 : C * c.prio.pct / 100;
    if (c.bw) req = c.bw.kbps ? c.bw.kbps * 1000 : C * c.bw.pct / 100;
    if (req && used + req > C + 1) return `% I/f ${ifn} class ${c.name} requested bandwidth ${Math.round(req / 1000)} (kbps), available only ${Math.max(0, Math.round((C - used) / 1000))} (kbps)`;
    used += req;
    if (c.child) { const sub = admission(d, c.child, c.shape ? shapeRate(c, C) : C, ifn); if (sub) return sub; }
  }
  return '';
}
const depthOf = (d, n, k = 1) => { const pm = d.pmaps[n]; return pm ? Math.max(k, ...pm.cls.filter(c => c.child).map(c => k > 6 ? k : depthOf(d, c.child, k + 1))) : k; };
function cfgServicePolicy(S, a, neg) {
  const d = R(S), w = (a[0] || '').toLowerCase(), dir = w.length > 1 && 'input'.startsWith(w) ? 'in' : w.length > 1 && 'output'.startsWith(w) ? 'out' : null;
  if (!dir) return a.length ? { caret: 0 } : INC;
  const name = a[1]; if (!name) return INC;
  if (neg) return eachIf(S, (i, n) => { if (i.sp[dir] !== name) return `% Policy map ${name} is not attached to ${n} in the ${dir === 'in' ? 'input' : 'output'} direction`; i.sp[dir] = null; d.att[n + '|' + dir] = S.L.t; });
  if (!d.pmaps[name]) return `% policy map ${name} not configured`;
  if (dir === 'in' && polHasQueuing(d, name)) return `% Queueing actions are not supported in the input direction (policy-map ${name})`;
  if (dir === 'in' && polClasses(d.pmaps[name]).some(c => c.setTop != null)) return '% set mpls experimental topmost en entrée : réel, mais non simulé ici.';
  if (depthOf(d, name) > 3) return '% Only 3 levels of hierarchical queuing policies are supported';
  return eachIf(S, (i, n) => {
    if (i.sp[dir] && i.sp[dir] !== name) return `% Policy map ${i.sp[dir]} is already attached`;
    if (dir === 'out' && i.role === 'tun' && polHasQueuing(d, name)) {
      const pm = d.pmaps[name]; if (!polClasses(pm).every(c => !isQueuing(c) || c.shape)) return 'Class Based Weighted Fair Queueing not supported on this interface';
      const ph = d.ifs[WAN].sp.out; if (ph && polHasQueuing(d, ph)) return `% Files sur Tunnel et sur ${WAN} à la fois : combinaison non simulée. Choisis un seul étage pour les files.`;
    }
    if (dir === 'out' && i.role === 'wan' && polHasQueuing(d, name) && Object.values(d.ifs).some(x => x.role === 'tun' && x.sp.out && polHasQueuing(d, x.sp.out))) return '% Files sur Tunnel et sur l\'interface physique à la fois : combinaison non simulée. Choisis un seul étage pour les files.';
    if (dir === 'out' && i.role !== 'tun') { const adm = admission(d, name, i.speed * 1000, n); if (adm) return adm; }
    i.sp[dir] = name; d.att[n + '|' + dir] = S.L.t;
  });
}
function cfgNbarCustom(S, a, neg) {
  const d = R(S), n = a[0]; if (!n) return INC; if (neg) { delete d.nbarc[n]; return ''; }
  if (a.length < 2) return INC; if (!/^ssl$/i.test(a[1])) return '% Forme réelle de « ip nbar custom », mais non simulée ici : utilise ssl unique-name.';
  if (!a[2]) return INC; if (!pfx(a[2], 'unique-name')) return { caret: 2 }; if (!a[3]) return INC; let id = null;
  if (a[4]) { if (!/^id$/i.test(a[4])) return { caret: 4 }; id = num(a[5], 1, 65535); if (id == null) return a[5] ? { caret: 5 } : INC; }
  if (Q.NBARP.includes(n.toLowerCase())) return `% NBAR Error: ${n} is already a protocol name`;
  d.nbarc[n] = { name: a[3], id }; return '';
}
function polUsed(d, name) {
  for (const [n, i] of Object.entries(d.ifs)) if (i.sp.in === name || i.sp.out === name) return n;
  for (const pm of Object.values(d.pmaps)) if (pm.cls.some(c => c.child === name)) return 'parent';
  return null;
}
// ---------------------------------------------------------------- configuration : class-map / policy-map
function cfgClassMap(S, a, neg) {
  const d = R(S); let any = false, k = 0;
  if (a[0] && /^match-(any|all)$/i.test(a[0])) { any = /any/i.test(a[0]); k = 1; }
  if (a[0] && /^type$/i.test(a[0])) return { caret: 0 };
  const name = a[k]; if (!name) return INC; if (a[k + 1]) return { caret: k + 1 };
  if (name === 'class-default') return '% class-default is a well-known class and is not configurable under class-map';
  if (neg) { if (Object.values(d.pmaps).some(pm => pm.cls.some(c => c.name === name)) || Object.values(d.cmaps).some(c => c.m.some(m => m.t === 'cmap' && m.v === name))) return `% Class-map ${name} is being used`; delete d.cmaps[name]; return ''; }
  if (d.cmaps[name] && k) d.cmaps[name].any = any;
  d.cmaps[name] = d.cmaps[name] || { any, m: [], desc: '' };
  S.ctx = name; S.mode = 'cmap'; return '';
}
// match [not] … : le critère est lu ici, la négation « no » le retire
function cfgMatch(S, a, neg, isNot) {
  const d = R(S), cm = d.cmaps[S.ctx]; if (!cm) return ''; const w = (a[0] || '').toLowerCase(), pre = s => w.length > 1 && s.startsWith(w);
  const put = m => { if (isNot) m.neg = true; const same = x => JSON.stringify(x) === JSON.stringify(m), k = cm.m.findIndex(same); if (neg) { if (k < 0) return '% Match criterion not found'; cm.m.splice(k, 1); return ''; } if (k < 0) cm.m.push(m); return ''; };
  if (!w) return INC;
  let k = 1, ip = false, key = w; if (w === 'ip') { ip = true; k = 2; key = (a[1] || '').toLowerCase(); if (!key) return INC; }
  const val = (fn, max) => { if (!a[k]) return INC; const v = []; for (let j = k; j < a.length; j++) { const x = fn(a[j]); if (x == null || v.length >= max) return { caret: j }; v.push(x); } return v; };
  if (key.length > 1 && 'dscp'.startsWith(key)) { const v = val(dscpParse, 8); return Array.isArray(v) ? put({ t: 'dscp', v, ...(ip ? { ip } : {}) }) : v; }
  if (key.length > 2 && 'precedence'.startsWith(key)) { const v = val(x => PRECV(x), 4); return Array.isArray(v) ? put({ t: 'prec', v, ...(ip ? { ip } : {}) }) : v; }
  if (ip) return { caret: 1 };
  if (w === 'mpls') { if (!pfx(a[1], 'experimental')) return a[1] ? { caret: 1 } : INC; if (!pfx(a[2], 'topmost')) return a[2] ? { caret: 2 } : INC; k = 3; const v = val(x => num(x, 0, 7), 8); return Array.isArray(v) ? put({ t: 'exp', v }) : v; }
  if (w === 'any') return put({ t: 'any' });
  if (pre('cos')) { const v = val(x => num(x, 0, 7), 4); return Array.isArray(v) ? put({ t: 'cos', v }) : v; }
  if (pre('qos-group')) { const v = num(a[1], 0, 99); return v == null ? (a[1] ? { caret: 1 } : INC) : put({ t: 'qg', v }); }
  if (pre('class-map')) { if (!a[1]) return INC; if (!d.cmaps[a[1]] || a[1] === S.ctx) return `% Class-map ${a[1]} not configured`; return put({ t: 'cmap', v: a[1] }); }
  if (pre('access-group')) { if (!a[1]) return INC; if (/^name$/i.test(a[1])) return a[2] ? put({ t: 'acl', v: a[2] }) : INC; const id = num(a[1], 1, 2799); return id == null ? { caret: 1 } : put({ t: 'acl', v: String(id) }); }
  if (pre('protocol')) {
    if (d.sw) return { caret: 1 }; const p = (a[1] || '').toLowerCase(); if (!p) return INC;
    if (p === 'attribute') { const at = Object.keys(ATTR).find(x => a[2] && x.startsWith(a[2].toLowerCase())); if (!at) return a[2] ? { caret: 2 } : INC; const v = (a[3] || '').toLowerCase(); if (!ATTR[at].includes(v)) return a[3] ? { caret: 3 } : INC; return put({ t: 'attr', k: at, v }); }
    const cu = Object.keys(d.nbarc).find(x => x.toLowerCase() === p); if (cu) return put({ t: 'proto', v: cu });
    if (!NBARP.includes(p)) return { caret: 1 }; const s = (a[2] || '').toLowerCase(); if (s && !(p === 'rtp' && /^(audio|video)$/.test(s))) return { caret: 2 }; return put({ t: 'proto', v: s ? p + ' ' + s : p });
  }
  return { caret: 0 };
}
const PRECN = ['routine', 'priority', 'immediate', 'flash', 'flash-override', 'critical', 'internet', 'network'];
const PRECV = w => { const s = String(w).toLowerCase(), k = PRECN.indexOf(s); return k >= 0 ? k : /^[0-7]$/.test(s) ? +s : null; };
function cfgPolicyMap(S, a, neg) {
  const d = R(S); const name = a[0]; if (!name) return INC; if (/^type$/i.test(name)) return { caret: 0 };
  if (neg) { if (polUsed(d, name)) return `% Policy-map ${name} is being used`; delete d.pmaps[name]; return ''; }
  d.pmaps[name] = d.pmaps[name] || { cls: [], desc: '' }; S.ctx = name; S.mode = 'pmap'; return '';
}
function cfgPolClass(S, a, neg) {
  const d = R(S); const pm = d.pmaps[S.ctx]; const name = a[0]; if (!name) return INC; if (a[1]) return { caret: 1 };
  if (neg) { const k = pm.cls.findIndex(c => c.name === name); if (k < 0) return `% Class ${name} not found in policy-map ${S.ctx}`; pm.cls.splice(k, 1); return ''; }
  if (name !== 'class-default' && !d.cmaps[name]) return `% class map ${name} not configured`;
  let c = pm.cls.find(x => x.name === name);
  // une nouvelle classe se place à la fin, mais toujours avant class-default
  if (!c) { c = mkPolClass(name); const def = pm.cls.findIndex(x => x.name === 'class-default'); if (def >= 0 && name !== 'class-default') pm.cls.splice(def, 0, c); else pm.cls.push(c); }
  S.cls = name; S.mode = 'pmapc'; return '';
}
const PC = S => { const pm = R(S).pmaps[S.ctx]; return pm && pm.cls.find(c => c.name === S.cls); };
function num(w, lo, hi) { if (w == null || !/^\d+$/.test(w)) return null; const v = +w; return v >= lo && v <= hi ? v : null; }
const pfx = (w, s, n = 2) => !!w && w.length >= n && s.startsWith(w.toLowerCase());
function cfgPriority(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.prio = null; return ''; }
  if (c.bw || c.bwr) return '% bandwidth and priority are mutually exclusive in a class';
  if (c.name === 'class-default') return '% priority is not supported in class-default';
  let k = 0, level = null;
  if (pfx(a[0], 'level')) { level = num(a[1], 1, 2); if (level == null) return a[1] ? { caret: 1 } : INC; k = 2; }
  if (!a[k]) { c.prio = { level }; return ''; }
  if (pfx(a[k], 'percent')) { const p = num(a[k + 1], 1, 100); if (p == null) return a[k + 1] ? { caret: k + 1 } : INC; c.prio = { pct: p, level }; return ''; }
  const kb = num(a[k], 8, 10000000); if (kb == null) return { caret: k };
  const burst = a[k + 1] ? num(a[k + 1], 32, 2000000) : null; if (a[k + 1] && burst == null) return { caret: k + 1 };
  c.prio = { kbps: kb, burst, level }; return '';
}
function cfgBandwidth(S, a, neg) {
  const c = PC(S); if (!c) return ''; const w = (a[0] || '').toLowerCase();
  if (neg) { if (pfx(w, 'remaining')) c.bwr = null; else c.bw = null; return ''; }
  if (c.prio) return '% bandwidth and priority are mutually exclusive in a class';
  if (!w) return INC;
  if (pfx(w, 'remaining')) {
    if (pfx(a[1], 'percent')) { const p = num(a[2], 1, 100); if (p == null) return a[2] ? { caret: 2 } : INC; c.bwr = { pct: p }; c.bw = null; return ''; }
    if (pfx(a[1], 'ratio')) { const r = num(a[2], 1, 1000); if (r == null) return a[2] ? { caret: 2 } : INC; c.bwr = { ratio: r }; c.bw = null; return ''; }
    return a[1] ? { caret: 1 } : INC;
  }
  if (pfx(w, 'percent')) { const p = num(a[1], 1, 100); if (p == null) return a[1] ? { caret: 1 } : INC; c.bw = { pct: p }; c.bwr = null; return ''; }
  const kb = num(a[0], 8, 10000000); if (kb == null) return { caret: 0 }; c.bw = { kbps: kb }; c.bwr = null; return '';
}
// random-detect [dscp-based | precedence-based | dscp X min max [mpd] | precedence N min max [mpd] | ecn]
function cfgWred(S, a, neg) {
  const c = PC(S); if (!c) return ''; const w = (a[0] || '').toLowerCase();
  if (neg) { if (w === 'dscp' || w === 'precedence') { const v = w === 'dscp' ? dscpParse(a[1]) : PRECV(a[1]); if (v == null) return a[1] ? { caret: 1 } : INC; if (c.wt) delete c.wt[v]; return ''; } if (w === 'ecn') { c.ecn = false; return ''; } c.wred = null; c.wt = {}; c.ecn = false; return ''; }
  if (c.prio) return '% random-detect is not supported in a priority class';
  if (!(c.bw || c.bwr || c.shape || c.fq || c.name === 'class-default')) return '% random-detect requires bandwidth, shape or fair-queue in this class';
  const mode = m => { if (c.wred !== m) { c.wred = m; c.wt = {}; } c.wt = c.wt || {}; };
  if (!w || (w.length > 4 && 'precedence-based'.startsWith(w) && w !== 'precedence')) { mode('precedence'); return ''; }
  if (w !== 'dscp' && w.length > 4 && 'dscp-based'.startsWith(w)) { mode('dscp'); return ''; }
  if (w === 'ecn') { if (!c.wred) mode('precedence'); c.ecn = true; return ''; }
  if (w === 'dscp' || w === 'precedence') {
    const v = w === 'dscp' ? dscpParse(a[1]) : PRECV(a[1]); if (v == null) return a[1] ? { caret: 1 } : INC;
    const mn = num(a[2], 1, 32768), mx = num(a[3], 1, 32768), mp = a[4] ? num(a[4], 1, 65535) : 10;
    if (mn == null) return a[2] ? { caret: 2 } : INC; if (mx == null) return a[3] ? { caret: 3 } : INC; if (mp == null) return { caret: 4 };
    if (mn >= mx) return '% Minimum threshold must be less than maximum threshold';
    const kind = w === 'dscp' ? 'dscp' : 'precedence'; if (c.wred && c.wred !== kind) return `% random-detect is ${c.wred}-based in this class`;
    mode(kind); c.wt[v] = [mn, mx, mp]; return '';
  }
  return { caret: 0 };
}
function parseAct(a, k) {
  const w = (a[k] || '').toLowerCase();
  if (pfx(w, 'transmit')) return { act: { a: 'transmit' }, k: k + 1 };
  if (pfx(w, 'drop')) return { act: { a: 'drop' }, k: k + 1 };
  if (w === 'set-dscp-transmit' && pfx(a[k + 1], 'dscp') && pfx(a[k + 2], 'table')) return a[k + 3] ? { act: { a: 'set-dscp-transmit', v: 8, tb: a[k + 3] }, k: k + 4 } : { err: k + 3 }; // table-map : ici, tout devient CS1
  if (w === IMPT) { const v = num(a[k + 1], 0, 7); if (v == null) return { err: k + 1 }; return { act: { a: IMPT, v }, k: k + 2 }; }
  if (w === 'set-dscp-transmit') { const v = dscpParse(a[k + 1]); if (v == null) return { err: k + 1 }; return { act: { a: 'set-dscp-transmit', v }, k: k + 2 }; }
  return { err: k };
}
const POLW = ['conform-action', 'exceed-action', 'violate-action'];
function cfgPolice(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.police = null; return ''; }
  if (!a.length) return INC;
  const p = { cir: null, pct: null, pir: null, ppct: null, bc: null, be: null, conform: { a: 'transmit' }, exceed: { a: 'drop' }, violate: null };
  let k = 0, pos = 0, inline = false;
  const rate = (key, pk) => { if (pfx(a[k + 1], 'percent')) { const v = num(a[k + 2], 1, 100); if (v == null) return a[k + 2] ? { caret: k + 2 } : INC; p[pk] = v; k += 3; return null; } const v = num(a[k + 1], 8000, 10000000000); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; p[key] = v; k += 2; return null; };
  while (k < a.length) {
    const w = a[k].toLowerCase(); let e;
    if (w === 'cir') { if ((e = rate('cir', 'pct'))) return e; continue; }
    if (w === 'pir') { if ((e = rate('pir', 'ppct'))) return e; continue; }
    if (w === 'bc' || w === 'be') { const v = num(a[k + 1], 1000, 512000000); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; p[w] = v; k += 2; continue; }
    const act = w.length > 1 && POLW.find(x => x.startsWith(w));
    if (act) { const r = parseAct(a, k + 1); if (r.err != null) return a[r.err] ? { caret: r.err } : INC; p[act.split('-')[0]] = r.act; k = r.k; inline = true; continue; }
    if (/^\d+$/.test(w) && pos < 3) { const v = +w; if (pos === 0) { if (v < 8000) return { caret: k }; p.cir = v; } else p[pos === 1 ? 'bc' : 'be'] = v; pos++; k++; continue; }
    return { caret: k };
  }
  if (p.cir == null && p.pct == null) return INC;
  if (p.pir != null && p.pir < p.cir) return '% PIR must be greater than or equal to CIR';
  // deux vitesses : la troisième couleur existe d'office, et elle est jetée par défaut
  if ((p.pir || p.ppct) && !p.violate) p.violate = { a: 'drop' };
  c.police = p; if (!inline) S.mode = 'police';
  return '';
}
function cfgPolAct(S, a, neg, which) {
  const c = PC(S); if (!c || !c.police) return '';
  if (neg) { c.police[which] = which === 'conform' ? { a: 'transmit' } : which === 'exceed' || c.police.pir ? { a: 'drop' } : null; return ''; }
  const r = parseAct(a, 0); if (r.err != null) return a[r.err] ? { caret: r.err } : INC; if (r.k < a.length) return { caret: r.k };
  c.police[which] = r.act; return '';
}
function cfgShape(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.shape = null; return ''; }
  if (!pfx(a[0], 'average')) return a[0] ? { caret: 0 } : INC;
  if (pfx(a[1], 'percent')) { const p = num(a[2], 1, 100); if (p == null) return a[2] ? { caret: 2 } : INC; c.shape = { pct: p }; return ''; }
  const v = num(a[1], 8000, 10000000000); if (v == null) return a[1] ? { caret: 1 } : INC;
  const bc = a[2] ? num(a[2], 256, 800000000) : null, be = a[3] ? num(a[3], 0, 800000000) : null; if (a[2] && bc == null) return { caret: 2 }; if (a[3] && be == null) return { caret: 3 };
  c.shape = { avg: v, bc, be }; return '';
}
function cfgSet(S, a, neg) {
  const c = PC(S); if (!c) return ''; let k = 0; if (/^ip$/i.test(a[0] || '')) k = 1; const w = (a[k] || '').toLowerCase(); if (!w) return INC;
  if (k && w === 'dscp' && pfx(a[2], 'tunnel', 3)) { if (neg) { c.setT = null; return ''; } const v = dscpParse(a[3]); if (v == null) return a[3] ? { caret: 3 } : INC; c.setT = v; return ''; }
  if (w === 'mpls') { if (!pfx(a[1], 'experimental')) return a[1] ? { caret: 1 } : INC; const top = pfx(a[2], 'topmost'); if (!top && !pfx(a[2], 'imposition')) return a[2] ? { caret: 2 } : INC; if (neg) { c[top ? 'setTop' : 'setImp'] = null; return ''; } const v = num(a[3], 0, 7); if (v == null) return a[3] ? { caret: 3 } : INC; c[top ? 'setTop' : 'setImp'] = v; return ''; }
  if (pfx(w, 'dscp') || pfx(w, 'precedence', 3)) { const pr = !pfx(w, 'dscp'); if (neg) { c.set = null; return ''; } const v = pr ? PRECV(a[k + 1]) : dscpParse(a[k + 1]); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; c.set = pr ? v << 3 : v; c.setK = pr ? 'prec' : k ? 'ip dscp' : 'dscp'; return ''; }
  if (k) return { caret: 1 };
  if (pfx(w, 'cos')) { if (neg) { c.setCos = null; return ''; } const v = num(a[1], 0, 7); if (v == null) return a[1] ? { caret: 1 } : INC; c.setCos = v; return ''; }
  if (pfx(w, 'qos-group')) { if (neg) { c.setQg = null; return ''; } const v = num(a[1], 0, 99); if (v == null) return a[1] ? { caret: 1 } : INC; c.setQg = v; return ''; }
  return { caret: k };
}
function cfgChild(S, a, neg) {
  const d = R(S), c = PC(S); if (!c) return '';
  if (neg) { c.child = null; return ''; }
  const n = a[0]; if (!n) return INC; if (/^(input|output)$/i.test(n)) return { caret: 0 };
  if (!d.pmaps[n]) return `% policy map ${n} not configured`;
  if (n === S.ctx) return '% A policy-map cannot be its own child';
  c.child = n; return '';
}
// ---------------------------------------------------------------- configuration : ACL
function cfgAclName(S, a, neg, v6) {
  const d = R(S); const t = (a[0] || '').toLowerCase();
  if (!t) return INC; if (t !== 'extended') return t === 'standard' ? '% Standard access-lists are not used in this lab: use ip access-list extended' : { caret: 0 };
  const n = a[1]; if (!n) return INC; if (a[2]) return { caret: 2 };
  if (neg) { delete d.acls[n]; return ''; }
  if (d.acls[n] && !!d.acls[n].v6 !== v6) return '% Access list type conflicts with prior definition'; d.acls[n] = d.acls[n] || { rules: [], v6 }; S.ctx = n; S.mode = v6 ? 'acl6' : 'acl'; return '';
}
function aclAdd(S, name, toks, seq) {
  const d = R(S); const acl = d.acls[name]; if (!acl) return '';
  if (/^remark$/i.test(toks[0])) { const s = seq || (acl.rules.length ? acl.rules[acl.rules.length - 1].seq + 10 : 10); acl.rules.push({ seq: s, remark: toks.slice(1).join(' ') }); acl.rules.sort((x, y) => x.seq - y.seq); return ''; }
  const r = parseAce(toks, acl.v6); if (r.err != null) return r.err < 0 ? INC : { caret: r.err };
  const s = seq || (acl.rules.length ? acl.rules[acl.rules.length - 1].seq + 10 : 10);
  if (acl.rules.some(x => x.seq === s)) return '% Duplicate sequence number';
  if (acl.rules.some(x => !x.remark && aceText(x) === aceText(r.r))) return '% Duplicate entry';
  r.r.seq = s; acl.rules.push(r.r); acl.rules.sort((x, y) => x.seq - y.seq); return '';
}
// ---------------------------------------------------------------- ping / traceroute (routeur)
const siteOfAddr = ip => Object.keys(Q.SITE).find(k => ip.includes(':') ? (() => { const h = Q.ip6hex(ip); return h && Q.in6(h, Q.ip6hex(Q.SITE[k].v6 + ':'), 48); })() : ip.startsWith(Q.SITE[k].v4) || ip === Q.SITE[k].wan) || null;
const okIp = w => Q.ip2n(w) != null || Q.ip6hex(w) != null;
function pingRun(S, o) {
  const L = S.L, d = R(S), n = o.rep || 5, size = o.size || 100, head = `Type escape sequence to abort.\nSending ${n}, ${size}-byte ICMP Echos to ${o.ip.includes(':') ? o.ip.toUpperCase() : o.ip}, timeout is ${o.to || 2} seconds:`;
  const self = Object.values(d.ifs).some(i => (i.ip && i.ip.split('/')[0] === o.ip) || (i.ip6 && i.ip6.split('/')[0] === o.ip.toLowerCase())), to = siteOfAddr(o.ip), v6 = o.ip.includes(':');
  if (!self && (!to || !d.site)) return `${head}\n${'.'.repeat(n)}\nSuccess rate is 0 percent (0/${n})`;
  let rtt = 1, loss = 0, jit = 0.3;
  if (!self && to !== d.site) {
    const mk = (dir, t) => probe(L, { dir, to: t, fam: v6 ? 6 : 4, dscp: (o.tos || 0) >> 2, src: v6 ? Q.SITE[d.site].v6 + ':1' : Q.SITE[d.site].v4 + '0.1', dst: o.ip });
    const a = mk(d.name, to), b = mk(Q.SITE[to].rt, d.site); if (!a || !b) return `${head}\n${'.'.repeat(n)}\nSuccess rate is 0 percent (0/${n})`;
    rtt = 2 * prop + a.q + b.q; jit = a.j + b.j; loss = 1 - (1 - a.loss) * (1 - b.loss);
  }
  const good = Math.max(0, n - Math.round(n * loss)), marks = '!'.repeat(good) + '.'.repeat(n - good);
  ev(L, 'ping', { d: d.name, ip: o.ip, tos: o.tos || 0, ok: good, n, rtt });
  const mn = Math.max(1, Math.round(rtt - jit)), mx = Math.round(rtt + jit * 2 + 1);
  return `${head}\n${marks}\nSuccess rate is ${Math.round(good / n * 100)} percent (${good}/${n})${good ? `, round-trip min/avg/max = ${mn}/${Math.round(rtt)}/${mx} ms` : ''}`;
}
function doPing(S, a) {
  if (!a.length) {
    const st = { ip: null, rep: 5, size: 100, to: 2, tos: 0 }, nb = (lo, hi, k) => v => { if (v) { const x = num(v, lo, hi); if (x == null) return `% A decimal number between ${lo} and ${hi}.`; st[k] = x; } return null; };
    const q = [
      ['Protocol [ip]: ', v => (!v || /^ip$/i.test(v)) ? null : '% Unknown protocol - "' + v + '", type "ping ?" for help'], ['Target IP address: ', v => { if (!okIp(v)) return '% Bad IP address'; st.ip = v; return null; }],
      ['Repeat count [5]: ', nb(1, 2147483647, 'rep')], ['Datagram size [100]: ', nb(36, 18024, 'size')], ['Timeout in seconds [2]: ', nb(0, 3600, 'to')], ['Extended commands [n]: ', v => /^y/i.test(v) ? null : 'DONE'],
      ['Source address or interface: ', () => null], ['Type of service [0]: ', nb(0, 255, 'tos')], ['Set DF bit in IP header? [no]: ', () => null], ['Validate reply data? [no]: ', () => null], ['Data pattern [0x0000ABCD]: ', () => null],
      ['Loose, Strict, Record, Timestamp, Verbose[none]: ', () => null], ['Sweep range of sizes [n]: ', () => 'DONE'],
    ];
    let k = 0;
    const next = () => { if (k >= q.length) return pingRun(S, st); const [p, f] = q[k]; S.pending = v => { const r = f(v); if (r === 'DONE') return pingRun(S, st); if (r) return r; k++; return next(); }; return { ask: p }; };
    return next();
  }
  if (/^(ip|ipv6)$/i.test(a[0]) && a[1]) { const r = doPing(S, a.slice(1)); return r && r.caret != null ? { caret: r.caret + 1 } : r; }
  const o = { ip: a[0], rep: 5, size: 100 }; if (!okIp(a[0])) return '% Unrecognized host or address, or protocol not running.';
  for (let k = 1; k < a.length; k++) {
    const w = a[k].toLowerCase(), get = (lo, hi, key) => { const v = num(a[k + 1], lo, hi); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; o[key] = v; k++; return null; }; let e = null;
    if (w === 'repeat') e = get(1, 2147483647, 'rep'); else if (w === 'size') e = get(36, 18024, 'size'); else if (w === 'timeout') e = get(0, 3600, 'to'); else if (w === 'tos') e = get(0, 255, 'tos');
    else if (w === 'dscp') { const v = dscpParse(a[k + 1]); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; o.tos = v << 2; k++; }
    else if (w === 'source') { if (!a[k + 1]) return INC; k++; } else if (w !== 'df-bit') return { caret: k };
    if (e) return e;
  }
  return pingRun(S, o);
}
// ---------------------------------------------------------------- tables de commandes par mode
const RTR = ['c8kv', 'cedge'], XE = ['c8kv'], C93 = ['c9300'], EDG = ['cedge'];
const DIRS = [['input', 'Assign policy-map to the input of an interface'], ['output', 'Assign policy-map to the output of an interface']];
const POLSUB = [['transmit', 'transmit packet'], ['drop', 'drop packet'], ['set-dscp-transmit', 'set dscp and send it'], [IMPT, 'set exp at tag imposition and send it']];
const MSUB = [['access-group', 'Access group'], ['any', 'Any packets'], ['class-map', 'Class map'], ['cos', 'IEEE 802.1Q/ISL class of service/user priority values'], ['dscp', 'Match DSCP in IPv4 and IPv6 packets'], ['ip', 'IP specific values'], ['mpls', 'Multi Protocol Label Switching specific values'], ['not', 'Negate this match result'], ['precedence', 'Match Precedence in IPv4 and IPv6 packets'], ['protocol', 'Protocol'], ['qos-group', 'Qos-group']];
const SHOW = [
  C_('show running-config', (S, a) => showRun(S, a), { rest: 1, sub: [['interface', 'Show interface configuration'], ['class-map', 'Show class-map configuration'], ['policy-map', 'Show policy-map configuration']] }),
  C_('show startup-config', S => R(S).saved ? runCfg(S.L, R(S)).replace(/^Building.*\n\nCurrent configuration/, 'Using') : 'startup-config is older than running-config (use write memory)'),
  C_('show version', S => showVersion(S)), C_('show clock', S => showClock(S)), C_('show logging', S => showLog(S)),
  C_('show policy-map', (S, a) => showPmap(S, a), { rest: 1, ph: 'WORD' }),
  C_('show policy-map interface', (S, a) => showPmapIf(S, a), { rest: 1, ph: IFPH, sub: [['input', 'Input policy'], ['output', 'Output policy'], ['class', 'Show statistics for individual class']] }),
  C_('show class-map', (S, a) => showCmap(S, a), { rest: 1, ph: 'WORD' }),
  C_('show ip access-lists', (S, a) => showAcl(S, a, false), { rest: 1, ph: 'WORD' }), C_('show ipv6 access-list', (S, a) => showAcl(S, a, true), { rest: 1, ph: 'WORD' }), C_('show access-lists', (S, a) => showAcl(S, a), { rest: 1, ph: 'WORD' }),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1, ph: IFPH }), C_('show interfaces status', S => showIfStatus(S), { only: C93 }),
  C_('show ip interface brief', S => showIpBrief(S)), C_('show ipv6 interface brief', S => showIpBrief(S, [], true)), C_('show cdp neighbors', S => showCdp(S), { rest: 1 }),
  C_('show ip nbar protocol-discovery', (S, a) => showNbar(S, a), { rest: 1, sub: [['interface', 'Specify an interface'], ['top-n', 'Show top N protocols']], only: RTR }),
  C_('show ip nbar protocol-attribute', (S, a) => showNbarAttr(S, a), { rest: 1, ph: 'WORD', only: RTR }),
  C_('show crypto ipsec sa', S => showSa(S), { rest: 1, only: RTR }), C_('show mpls interfaces', S => showMpls(S), { only: RTR }),
  C_('show sdwan running-config', S => showSdwan(S), { only: EDG }),
];
const EXEC_COMMON = [...SHOW, C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'WORD', only: RTR }), C_('terminal length', () => '', { rest: 1, ph: '<0-512>' }), C_('traceroute', () => '% Commande réelle, mais non simulée ici : utilise ping et les compteurs.', { rest: 1, only: RTR })];
const kwIf = (S, a, w) => !a[0] ? INC : w.startsWith(a[0].toLowerCase()) ? null : { caret: 0 };
const TUN = (w, what, o) => C_(w, (S, a, n) => cfgTunnel(S, a, n, what), Object.assign({ only: XE }, o));
const IFCMD = [
  C_('description', (S, a, n) => eachIf(S, i => { i.desc = n ? '' : a.join(' '); }), { rest: 1, ph: 'LINE' }),
  C_('shutdown', (S, a, n) => eachIf(S, (i, nm) => { if (i.shut === !n) return; i.shut = !n; emit(S.L, S.rn, `${stamp(S.L)}: %LINK-5-CHANGED: Interface ${nm}, changed state to ${n ? 'up' : 'administratively down'}`); emit(S.L, S.rn, `${stamp(S.L)}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${nm}, changed state to ${n ? 'up' : 'down'}`); })),
  C_('service-policy', (S, a, n) => cfgServicePolicy(S, a, n), { rest: 1, sub: DIRS }),
  C_('bandwidth', (S, a, n) => { if (n) return eachIf(S, i => { i.bw = null; }); const v = num(a[0], 1, 100000000); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.bw = v; }); }, { rest: 1, ph: '<1-100000000>' }),
  C_('load-interval', (S, a, n) => { if (n) return eachIf(S, i => { i.load = 300; }); const v = num(a[0], 30, 600); if (v == null || v % 30) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.load = v; }); }, { rest: 1, ph: '<30-600>' }),
  C_('ip address', (S, a, n) => { if (n) return eachIf(S, i => { i.ip = null; }); const ip = Q.ip2n(a[0] || ''), l = Q.mask2len(a[1] || ''); if (ip == null || l == null) return a.length < 2 ? INC : { caret: ip == null ? 0 : 1 }; return eachIf(S, i => { i.ip = `${a[0]}/${l}`; }); }, { rest: 1, ph: 'A.B.C.D A.B.C.D', only: XE }),
  C_('ipv6 address', (S, a, n) => { if (n) return eachIf(S, i => { i.ip6 = null; }); const m = (a[0] || '').split('/'); if (!a[0]) return INC; if (!Q.ip6hex(m[0]) || num(m[1], 1, 128) == null) return { caret: 0 }; return eachIf(S, i => { i.ip6 = a[0].toLowerCase(); }); }, { rest: 1, ph: 'X:X:X:X::X/<0-128>', only: XE }),
  C_('negotiation auto', () => '', { only: XE }), C_('ip mtu', (S, a) => num(a[0], 68, 9976) == null ? INC : '', { rest: 1, ph: '<68-9976>', only: XE }),
  C_('ip tcp adjust-mss', (S, a, n) => { const v = n ? null : num(a[0], 500, 1460); if (!n && v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.mss = v; }); }, { rest: 1, ph: '<500-1460>', only: XE }),
  C_('ip nbar protocol-discovery', (S, a, n) => eachIf(S, i => { i.nbar = !n; }), { only: XE }),
  TUN('tunnel source', 'source', { rest: 1, ph: IFPH }), TUN('tunnel destination', 'destination', { rest: 1, ph: 'A.B.C.D' }), TUN('tunnel mode', 'mode', { rest: 1, sub: [['gre', 'generic route encapsulation protocol'], ['ipsec', 'IPSec tunnel encapsulation']] }),
  TUN('tunnel tos', 'tos', { rest: 1, ph: '<0-255>' }), TUN('tunnel protection ipsec profile', 'protection', { rest: 1, ph: 'WORD' }), TUN('qos pre-classify', 'pre'),
  C_('trust device', (S, a, n) => { if (n) return eachIf(S, i => { i.tdev = false; }); return kwIf(S, a, 'cisco-phone') || eachIf(S, i => { i.tdev = true; }); }, { rest: 1, sub: [['cisco-phone', 'Cisco IP Phone']], only: C93 }),
  C_('auto qos', () => '% AutoQoS : commande réelle, mais non simulée ici. Dans ce cours, tu écris la politique.', { rest: 1 }),
  C_('switchport mode', (S, a) => { const w = (a[0] || '').toLowerCase(); if (!w) return INC; if (!['access', 'trunk'].some(x => x.startsWith(w))) return { caret: 0 }; return eachIf(S, i => { i.mode = 'access'.startsWith(w) ? 'access' : 'trunk'; }); }, { rest: 1, sub: [['access', 'Set trunking mode to ACCESS unconditionally'], ['trunk', 'Set trunking mode to TRUNK unconditionally']], only: C93 }),
  C_('switchport access vlan', (S, a) => { const v = num(a[0], 1, 4094); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.vlan = v; }); }, { rest: 1, ph: '<1-4094>', only: C93 }),
  C_('switchport voice vlan', (S, a, n) => { if (n) return eachIf(S, i => { i.vvlan = null; }); const v = num(a[0], 1, 4094); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.vvlan = v; }); }, { rest: 1, ph: '<1-4094>', only: C93 }),
  C_('spanning-tree portfast', () => '', { rest: 1, only: C93 }),
  C_('exit', S => { S.mode = 'conf'; S.ifs = []; return ''; }),
];
const wrote = S => { R(S).saved = true; ev(S.L, 'save', { d: S.rn }); };
const cfgLog = S => { emit(S.L, S.rn, `${stamp(S.L)}: %SYS-5-CONFIG_I: Configured from console by console`); return ''; };
const ACLP = v6 => [[v6 ? 'ipv6' : 'ip', v6 ? 'Any IPv6 packet' : 'Any Internet Protocol'], ['tcp', 'Transmission Control Protocol'], ['udp', 'User Datagram Protocol'], ['icmp', 'Internet Control Message Protocol'], ['esp', 'Encapsulation Security Payload'], ...(v6 ? [] : [['gre', 'Cisco\'s GRE tunneling']])];
const ACLCMD = v6 => [
  ...['permit', 'deny'].map(w => C_(w, (S, a) => aclAdd2(S, w, a), { rest: 1, sub: ACLP(v6) })),
  C_('remark', (S, a) => aclAdd2(S, 'remark', a), { rest: 1, ph: 'LINE' }), C_('exit', S => { S.mode = 'conf'; return ''; }),
];
const CMD = {
  exec: [...EXEC_COMMON, C_('enable', S => { S.mode = 'priv'; return ''; }), C_('exit', () => '')],
  priv: [...EXEC_COMMON,
    C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('exit', S => { S.mode = 'exec'; return ''; }),
    C_('configure terminal', S => { if (R(S).plat === 'cedge') return '% WAN Edge géré par vManage : sa politique se change dans le template, pas au terminal (non simulé ici).'; S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('clear counters', S => { S.pending = v => { if (v && !/^y/i.test(v)) return ''; const d = R(S); for (const k of Object.keys(d.ifs)) { d.att[k + '|in'] = S.L.t; d.att[k + '|out'] = S.L.t; } emit(S.L, S.rn, `${stamp(S.L)}: %CLEAR-5-COUNTERS: Clear counter on all interfaces by console`); ev(S.L, 'clear', { d: S.rn }); return ''; }; return { ask: 'Clear "show interface" counters on all interfaces [confirm]' }; }, { rest: 1, ph: IFPH }),
    C_('clear crypto sa', S => { ev(S.L, 'clearsa', { d: S.rn }); return ''; }, { rest: 1, only: XE }),
    C_('copy running-config startup-config', S => { S.pending = () => { wrote(S); return '\nBuilding configuration...\n[OK]'; }; return { ask: 'Destination filename [startup-config]? ' }; }),
    C_('write memory', S => { wrote(S); return 'Building configuration...\n[OK]'; }), C_('write', S => { wrote(S); return 'Building configuration...\n[OK]'; }),
  ],
  conf: [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = 'Router'; return ''; } if (!a[0]) return INC; R(S).host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('interface', (S, a, n) => cfgInterface(S, a, n), { rest: 1, ph: IFPH }), C_('interface range', (S, a) => cfgRange(S, a), { rest: 1, ph: '<interface> - <n>' }),
    C_('class-map', (S, a, n) => cfgClassMap(S, a, n), { rest: 1, ph: 'WORD', sub: [['match-any', 'Logical-OR all matching statements under this classmap'], ['match-all', 'Logical-AND all matching statements under this classmap']] }),
    C_('policy-map', (S, a, n) => cfgPolicyMap(S, a, n), { rest: 1, ph: 'WORD' }),
    C_('ip access-list', (S, a, n) => cfgAclName(S, a, n, false), { rest: 1, sub: [['extended', 'Extended Access List']] }),
    C_('ipv6 access-list', (S, a, n) => cfgAclName(S, ['extended', ...a], n, true), { rest: 1, ph: 'WORD' }),
    C_('ip nbar custom', (S, a, n) => cfgNbarCustom(S, a, n), { rest: 1, ph: 'WORD', only: RTR }),
    C_('crypto ipsec security-association replay window-size', (S, a, n) => { const v = n ? 64 : num(a[0], 64, 1024); if (v == null || ![64, 128, 256, 512, 1024].includes(v)) return a[0] ? { caret: 0 } : INC; R(S).replay = v; return ''; }, { rest: 1, ph: '<64-1024>', only: XE }),
    C_('crypto ipsec security-association replay disable', (S, a, n) => { R(S).replay = n ? 64 : null; return ''; }, { only: XE }),
    C_('end', S => { S.mode = 'priv'; S.ifs = []; return cfgLog(S); }), C_('exit', S => { S.mode = 'priv'; return cfgLog(S); }),
  ],
  if: IFCMD, ifr: IFCMD,
  cmap: [
    C_('match', (S, a, n) => cfgMatch(S, a, n, false), { rest: 1, sub: MSUB }), C_('match not', (S, a, n) => cfgMatch(S, a, n, true), { rest: 1, sub: MSUB.filter(x => x[0] !== 'not') }),
    C_('description', (S, a, n) => { R(S).cmaps[S.ctx].desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }), C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
  pmap: [
    C_('class', (S, a, n) => cfgPolClass(S, a, n), { rest: 1, ph: 'WORD', sub: [['class-default', 'System default class matching otherwise unclassified packets']] }),
    C_('description', (S, a, n) => { R(S).pmaps[S.ctx].desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }), C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
  pmapc: [
    C_('priority', (S, a, n) => cfgPriority(S, a, n), { rest: 1, ph: '<8-10000000>', sub: [['percent', '% of total bandwidth'], ['level', 'Multi-Level Priority Queue']] }),
    C_('bandwidth', (S, a, n) => cfgBandwidth(S, a, n), { rest: 1, ph: '<8-10000000>', sub: [['percent', '% of total Bandwidth'], ['remaining', 'percent/ratio of the remaining bandwidth']] }),
    C_('fair-queue', (S, a, n) => { const c = PC(S); if (!c) return ''; if (!n && c.prio) return '% fair-queue is not supported in a priority class'; if (a[0] && !pfx(a[0], 'pre-classify', 1)) return { caret: 0 }; if (a[1]) return { caret: 1 }; c.fq = !n; c.fqp = !n && !!a[0]; return ''; }, { rest: 1, sub: [['pre-classify', 'Use the pre-classified inner header to hash flows'], ['<cr>', '']], only: RTR }),
    C_('random-detect', (S, a, n) => cfgWred(S, a, n), { rest: 1, sub: [['dscp', 'parameters for each dscp value'], ['dscp-based', 'Enable dscp-based WRED as drop policy'], ['ecn', 'explicit congestion notification'], ['precedence', 'parameters for each precedence value'], ['precedence-based', 'Enable precedence-based WRED as drop policy']], only: RTR }),
    C_('queue-limit', (S, a, n) => { const c = PC(S); if (!c) return ''; if (n) { c.ql = null; return ''; } const v = num(a[0], 1, 32768); if (v == null) return a[0] ? { caret: 0 } : INC; if (a[1] && !pfx(a[1], 'packets', 1)) return { caret: 1 }; c.ql = v; return ''; }, { rest: 1, ph: '<1-32768>', only: RTR }),
    C_('queue-buffers ratio', (S, a, n) => { const c = PC(S); if (n) { c.qb = null; return ''; } const v = num(a[0], 0, 100); if (v == null) return a[0] ? { caret: 0 } : INC; c.qb = v; return ''; }, { rest: 1, ph: '<0-100>', only: C93 }),
    C_('police', (S, a, n) => cfgPolice(S, a, n), { rest: 1, ph: '<8000-10000000000>', sub: [['cir', 'Committed information rate']] }),
    C_('set', (S, a, n) => cfgSet(S, a, n), { rest: 1, sub: [['cos', 'Set IEEE 802.1Q/ISL class of service/user priority'], ['dscp', 'Set DSCP in IP(v4) and IPv6 packets'], ['ip', 'Set IP specific values'], ['mpls', 'Set MPLS specific values'], ['precedence', 'Set precedence in IP(v4) and IPv6 packets'], ['qos-group', 'Set QoS Group']] }),
    C_('shape', (S, a, n) => cfgShape(S, a, n), { rest: 1, sub: [['average', 'configure token bucket: CIR (bps) [Bc (bits) [Be (bits)]]']] }),
    C_('service-policy', (S, a, n) => cfgChild(S, a, n), { rest: 1, ph: 'WORD' }), C_('exit', S => { S.mode = 'pmap'; return ''; }),
  ],
  police: [...POLW.map(w => C_(w, (S, a, n) => cfgPolAct(S, a, n, w.split('-')[0]), { rest: 1, sub: POLSUB })), C_('exit', S => { S.mode = 'pmapc'; return ''; })],
  acl: ACLCMD(false), acl6: ACLCMD(true),
};
// aclAdd compte les mots depuis permit/deny ; l'accent circonflexe, lui, se compte après la commande
function aclAdd2(S, w, a) { const r = aclAdd(S, S.ctx, [w, ...a]); return r && r.caret != null ? { caret: r.caret - 1 } : r; }
// ---------------------------------------------------------------- exécution
function iosExec(S, line, boot) {
  const L = S.L; L.seq++; if (!boot) L.t += 2;
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); if (!boot) compute(L); if (o && typeof o === 'object') return { out: o.out || '', ask: o.ask }; return { out: o || '' }; }
  const pi = line.indexOf('|'); const cmd = pi < 0 ? line : line.slice(0, pi); const pipes = pi < 0 ? [] : [line.slice(pi + 1)];
  let toks = tokenize(cmd); if (!toks.length) return { out: '' };
  if (toks[0] === '!') return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) {
    const save = S.mode, sv = S.ifs; S.mode = 'priv'; const r = iosExec(S, toks.slice(1).join(' ') + (pipes.length ? '|' + pipes.join('|') : ''), boot); if (S.mode === 'priv' || S.mode === 'exec') { S.mode = save; S.ifs = sv; } return r;
  }
  let neg = false;
  if (toks[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: INC }; }
  // listes d'accès : numéro de séquence en tête
  if (mode === 'acl6' && /^seq/i.test(toks[0]) && /^\d+$/.test(toks[1] || '')) toks = toks.slice(1);
  const isAcl = mode === 'acl' || mode === 'acl6';
  if (isAcl && /^\d+$/.test(toks[0])) {
    const seq = +toks[0]; const acl = R(S).acls[S.ctx];
    if (neg) { const k = acl.rules.findIndex(r => r.seq === seq); if (k >= 0) acl.rules.splice(k, 1); compute(L); return { out: '' }; }
    if (!toks[1]) return { out: INC };
    let o = aclAdd(S, S.ctx, toks.slice(1), seq); if (o && o.caret != null) o = caret(S, cmd, o.caret + 1).replace(/\n$/, ''); compute(L); R(S).saved = false; return { out: o || '' };
  }
  if (isAcl && neg && /^(permit|deny)$/i.test(toks[0])) { const acl = R(S).acls[S.ctx]; const r = parseAce(toks, acl.v6); if (r.r) { const k = acl.rules.findIndex(x => !x.remark && aceText(x) === aceText(r.r)); if (k >= 0) acl.rules.splice(k, 1); } compute(L); return { out: '' }; }
  let res = resolveCmd(S, CMD[mode], toks), from = mode;
  // une commande d'un mode parent fait sortir du sous-mode (comportement IOS)
  if (!res.c && isCfg(mode) && mode !== 'conf') {
    let m = PARENT[mode];
    while (m && !res.c) { const r2 = resolveCmd(S, CMD[m], toks); if (r2.c) { res = r2; S.mode = m; from = m; } m = PARENT[m]; }
    if (!res.c) { const r2 = resolveCmd(S, CMD.conf, toks); if (r2.c) { res = r2; S.mode = 'conf'; S.ifs = []; from = 'conf'; } }
  }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(S, CMD.priv, toks); if (r3.c) return { out: caret(S, cmd, 0).replace(/\n$/, '') }; }
  if (!res.c) {
    if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` };
    if (res.err === 'inc') return { out: INC };
    return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)).replace(/\n$/, '') };
  }
  let o = res.c.f(S, res.args, neg), ask = null;
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    if (o.caret != null) o = caret(S, (neg ? 'no ' : '') + cmd, o.caret + res.c.w.length + (neg ? 1 : 0)).replace(/\n$/, '');
    else { ask = o.ask || null; o = o.out || ''; }
  }
  if (o === INV) o = caret(S, (neg ? 'no ' : '') + cmd, tokenize(cmd).length - 1 + (neg ? 1 : 0)).replace(/\n$/, '');
  o = o || '';
  if (pipes.length && o) o = applyPipes(o, pipes);
  if (isCfg(from) || /^(clear|copy|write)/.test(res.c.w[0])) { if (isCfg(from)) R(S).saved = false; compute(L); }
  return { out: o, ask, ok: !/(^|\n)% |\^\n%/.test(o) };
}
// mots possibles après une commande à arguments : a = arguments déjà tapés
function ctxWords(d, key, a) {
  const l = a.map(x => x.toLowerCase()), last = l[l.length - 1], at = (w, n = 2) => l[0].length >= n && w.startsWith(l[0]);
  const names = o => Object.keys(o).map(k => [k]), DS = [...names(DSCPN), ['<0-63>', 'Differentiated services codepoint value']], CR = [['<cr>']];
  if ((key === 'match' || key === 'set') && l[0] === 'mpls') return l.length === 1 ? [['experimental', 'MPLS experimental values']] : l.length === 2 ? (key === 'match' ? [['topmost', 'MPLS experimental value in topmost label']] : [['imposition', 'Set experimental value at tag imposition'], ['topmost', 'Set experimental value on topmost label']]) : last === 'topmost' || last === 'imposition' ? [['<0-7>', 'MPLS experimental value']] : CR;
  if (key === 'match' || key === 'match not') {
    if (at('protocol')) return l.length === 1 ? [['attribute', 'NBAR protocol attribute'], ...Object.keys(d.nbarc).map(x => [x]), ...NBARP.map(x => [x])] : 'attribute'.startsWith(l[1]) ? (l.length === 2 ? names(ATTR) : l.length === 3 ? (ATTR[Object.keys(ATTR).find(x => x.startsWith(l[2]))] || []).map(x => [x]) : CR) : CR;
    if (at('dscp') || (l[0] === 'ip' && l[1] === 'dscp')) return DS; if (l[0] === 'ip' && l.length === 1) return [['dscp', 'Match IP DSCP'], ['precedence', 'Match IP precedence']];
    if (at('precedence')) return [...PRECN.map((x, k) => [x, `Match packets with ${x} precedence (${k})`]), ['<0-7>', 'Precedence value']]; if (at('class-map')) return l.length === 1 ? names(d.cmaps) : CR;
    if (at('access-group')) return l.length === 1 ? [['name', 'Named Access List'], ['<1-2799>', 'Access list index']] : l[1] === 'name' && l.length === 2 ? names(d.acls) : CR; if (at('cos')) return [['<0-7>', 'Enter up to 4 class-of-service values']]; if (at('qos-group')) return [['<0-99>', 'Qos Group value']]; return CR;
  }
  if (key === 'bandwidth') return at('remaining') ? (l.length === 1 ? [['percent', '% of the remaining bandwidth'], ['ratio', 'ratio for sharing excess bandwidth']] : l.length === 2 ? [[last.startsWith('p') ? '<1-100>' : '<1-1000>']] : CR) : at('percent') && l.length === 1 ? [['<1-100>', 'Percentage']] : CR;
  if (key === 'priority') return (last === 'percent' ? [['<1-100>', 'Percentage']] : last === 'level' ? [['<1-2>', 'Multi-Level Priority Queue level']] : CR);
  if (key === 'fair-queue') return CR;
  if (key === 'random-detect') return l[0] === 'dscp' ? [DS, [['<1-32768>', 'minimum threshold (packets)']], [['<1-32768>', 'maximum threshold (packets)']], [['<1-65535>', 'mark probability denominator'], ...CR]][l.length - 1] || CR : l[0] === 'precedence' && l.length === 1 ? [['<0-7>', 'IP precedence']] : CR;
  if (key === 'set') return at('dscp') || last === 'dscp' ? (dscpParse(last) == null ? DS : CR) : l[0] === 'ip' && l.length === 1 ? [['dscp'], ['precedence']] : at('cos') && l.length === 1 ? [['<0-7>']] : at('precedence') && l.length === 1 ? [['<0-7>']] : at('qos-group') && l.length === 1 ? [['<0-99>']] : CR;
  if (key === 'shape') return [[['<8000-10000000000>', 'Target Bit Rate (bits per second)'], ['percent', '% of interface bandwidth for Committed information rate']], [['<256-800000000>', 'bits per interval, sustained (Bc)'], ...CR], [['<0-800000000>', 'bits per interval, excess (Be)'], ...CR]][l.length - 1] || CR;
  if (key === 'police' || /-action$/.test(key)) { if (last === 'set-dscp-transmit') return DS; if (/-action$/.test(last)) return POLSUB; if (last === 'cir' || last === 'pir') return [['<8000-10000000000>', 'Bits per second'], ['percent', '% of interface bandwidth']]; if (last === 'bc' || last === 'be') return [['<1000-512000000>', 'Burst bytes']]; if (/-action$/.test(key)) return CR; return [['bc', 'Conform burst'], ['be', 'Excess burst'], ['pir', 'PIR'], ...POLW.map(x => [x, HELP[x]]), ...CR]; }
  if (key === 'show running-config') return l.length > 1 ? CR : at('class-map') ? names(d.cmaps) : at('policy-map') ? names(d.pmaps) : [];
  if (key === 'show policy-map interface') return last === 'class' ? names(d.cmaps) : [['input', 'Input policy'], ['output', 'Output policy'], ['class', 'Show statistics for individual class'], ...CR];
  if (key === 'show policy-map') return l.length === 1 ? [['class', 'class name'], ...CR] : last === 'class' ? names(d.cmaps) : CR;
  if (key === 'class-map') return /^match-a/.test(last) ? names(d.cmaps) : CR;
  return [];
}
function iosWords(S, line) {
  const ends = /\s$/.test(line) || line === '';
  let toks = tokenize(line), list = CMD[S.mode].filter(c => avail(S, c));
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = CMD.priv.filter(c => avail(S, c)); }
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase();
  const opts = new Map();
  for (const c of list) {
    const w = c.w, n = Math.min(prev.length, w.length);
    let ok = true; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; }
    if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], (prev[0] && /^sh/i.test(prev[0]) && w[prev.length] === 'interface' ? 'Show QoS or NBAR statistics of an interface' : HELP[w[prev.length]]) || ''); }
    else if (c.rest && prev.length === w.length) {
      (c.sub || []).forEach(([s, dsc]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, dsc); });
      // noms existants (class-map, policy-map, ACL) proposés en contexte
      const d = R(S); const key = w.join(' ');
      const names = /^(class|show class-map|class-map)$/.test(key) ? Object.keys(d.cmaps) : /^(policy-map|service-policy|show policy-map)$/.test(key) ? Object.keys(d.pmaps) : /^(show ip access-lists|show ipv6 access-list|show access-lists)$/.test(key) ? Object.keys(d.acls) : [];
      names.forEach(nm => { if (nm.toLowerCase().startsWith(part)) opts.set(nm, ''); });
      if (c.ph && !part) opts.set(c.ph, '');
    } else if (c.rest && prev.length > w.length) {
      const d = R(S); const key = w.join(' ');
      ctxWords(R(S), key, prev.slice(w.length)).forEach(([nm, ds]) => { if (nm.startsWith('<') ? !part : nm.toLowerCase().startsWith(part)) opts.set(nm, ds || ''); });
      if ((key === 'service-policy' && prev.length === w.length + 1)) {
        const pool = Object.keys(d.pmaps);
        pool.forEach(nm => { if (nm.toLowerCase().startsWith(part)) opts.set(nm, ''); });
      }
    }
    if (prev.length === w.length && !part && !c.rest) opts.set('<cr>', '');
  }
  return opts;
}
function iosHelp(S, line) {
  const o = iosWords(S, line); if (!o.size) return '% Unrecognized command';
  const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b));
  const w = Math.max(...ks.map(k => k.length)) + 2;
  return ks.map(k => '  ' + k.padEnd(w) + (o.get(k) || '')).join('\n');
}
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null;
  const toks = tokenize(line), last = toks[toks.length - 1];
  const o = [...iosWords(S, line).keys()].filter(k => !/^(<|WORD|LINE|A\.B)/.test(k));
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' ';
  const iff = normIf(last); if (iff && /\d/.test(last) && R(S).ifs[iff] && iff !== last) return line.slice(0, line.length - last.length) + iff + ' ';
  return null;
}
// une configuration de départ passe par la même CLI ; les lignes refusées sont gardées dans L.boot (contrôle des missions)
Q.boot = (L, n, cfg) => {
  const S = iosSession(L, n), bad = []; S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = iosExec(S, line, true); if (r.out && !/^Enter/.test(r.out)) bad.push(n + ' : ' + line + ' → ' + r.out); }
  return bad;
};

// ================================================================ adaptateur
function session(L, name) { L.R[name] = L.R[name] || { out: [] }; return iosSession(L, name); }
const prompt = S => iosPrompt(S), exec = (S, line) => iosExec(S, line), complete = (S, line) => iosComplete(S, line), help = (S, line) => iosHelp(S, line);
function classify(t) {
  if (/^\s*\^$|^% |^Class Based Weighted/.test(t)) return 'err';
  if (/^\*?Oct 12 .*%(LINK|LINEPROTO|SYS|CLEAR|IOSXE)-/.test(t)) return 'log';
  if (/^ +Class-map: |^ +Service-policy ?/.test(t)) return 'cq-t-class';
  if (/b\/w exceed drops: [1-9]|drop rate [1-9]\d* bps$|^ +(exceeded|violated) [1-9]\d* packets|replay failed \(rcv\): [1-9]/.test(t)) return 'cq-t-drop';
  if (/^Success rate is 100 percent|^\[OK\]/.test(t)) return 'okk';
  return null;
}
// santé d'un flux
const nf = (x, d = 1) => x.toFixed(d).replace('.', ',');
const mbit = k => k >= 1000 ? nf(k / 1000) + ' M' : Math.round(k) + ' k';
function health(L, id) {
  const f = L.F[id], c = (L.c || compute(L)).fl[id]; if (!c) return { s: 'ko', t: '—' };
  if (f.app === 'voix') return { s: c.mos >= 4.2 ? 'ok' : c.mos >= 3.6 ? 'mid' : 'ko', t: 'MOS ' + nf(c.mos, 2) };
  if (!f.el) { const p = c.loss * 100; return { s: c.loss <= (f.mx || 0.01) ? 'ok' : c.loss < 0.05 ? 'mid' : 'ko', t: p < 0.05 ? 'sans perte' : '−' + nf(p, p < 10 ? 1 : 0) + ' %' }; }
  return { s: c.thr >= (f.tgt || 0) ? 'ok' : c.thr >= (f.tgt || 0) * 0.6 ? 'mid' : 'ko', t: mbit(c.thr) + 'bit/s' };
}
function tabInfo(L, rn) {
  const d = L.D[rn]; if (!d) return { ok: false, label: '' };
  if (d.sw) { const n = Object.values(d.ifs).filter(i => i.sp.in || i.sp.out || i.tdev).length; return { ok: true, label: n ? n + ' port(s) réglé(s)' : 'aucune politique' }; }
  if (d.pe) return { ok: true, label: 'cœur : ' + (d.ifs[WAN].sp.out || 'FIFO') };
  const bad = Object.keys(L.F).filter(id => L.F[id].from === d.site && health(L, id).s !== 'ok').length, out = [WAN, MPL].map(n => d.ifs[n] && d.ifs[n].sp.out).find(Boolean) || (Object.values(d.ifs).find(i => i.role === 'tun' && i.sp.out) || { sp: {} }).sp.out;
  return { ok: !bad, label: (out || 'FIFO') + (bad ? ` · ${bad} flux en peine` : '') };
}
const legend = '<span class="full">tous les flux servis</span><span class="two">un flux en peine</span><span class="stuck">file pleine chez l\'opérateur</span><span class="down">interface coupée</span>';

// ================================================================ topologie (viewBox 760 × 300)
const POS = { 'rt-siege': [58, 46], 'sw-siege': [58, 172], 'rt-lyon': [702, 46], 'sw-lyon': [702, 172], 'pe-paris': [250, 40], 'pe-lyon': [510, 40], 'rt-nantes': [702, 258] };
function drawTopo(svg, lab, L, sel, RTS, esc) {
  RTS = RTS || G.ROUTER_SVG; esc = esc || (s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));
  if (!L.c) compute(L);
  const terms = lab.routers || {}, mp = !!L.D['pe-paris'], ids = Object.keys(L.F); let s = '';
  const st = rn => { const site = L.D[rn].site, mine = ids.filter(id => L.F[id].from === site); return L.D[rn].ifs[mp && site !== 'nantes' ? MPL : WAN].shut ? 'down' : mine.some(id => Q.api.bloat(L, site, L.F[id].to)) && !mp ? 'stuck' : mine.some(id => health(L, id).s !== 'ok') ? 'two' : 'full'; };
  const line = (x1, y1, x2, y2, c) => { s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${c}"/>`; };
  if (mp) { line(82, 45, 226, 41, st('rt-siege')); line(274, 40, 486, 40, 'lan'); line(534, 41, 678, 45, L.D['rt-lyon'] ? st('rt-lyon') : 'lan'); s += `<text x="380" y="30" class="cq-cs">cœur MPLS · ${L.core / 1000} Mbit/s</text>`; }
  else {
    line(82, 44, 266, 38, st('rt-siege')); if (L.D['rt-lyon']) line(494, 38, 678, 44, st('rt-lyon'));
    if (L.D['rt-nantes']) { s += '<path d="M380,58 L380,70 L640,70 L640,250 L680,256" class="cq-elbow"/>'; }
    const cs = [L.D['rt-siege'] && 'siège ' + L.wan.siege / 1e6, L.D['rt-lyon'] && 'Lyon ' + L.wan.lyon / 1e6, L.D['rt-nantes'] && 'Nantes ' + L.wan.nantes / 1e6].filter(Boolean).join(' · ');
    s += `<g class="cq-cloud"><rect x="266" y="14" width="228" height="44" rx="22"/><text x="380" y="32" class="cq-ct">Opérateur</text><text x="380" y="48" class="cq-cs">${cs} Mbit/s</text></g>`;
    if (ids.some(id => Q.api.bloat(L, L.F[id].from, L.F[id].to))) s += '<text x="380" y="84" class="cq-warn">file pleine chez l\'opérateur : ta politique ne décide de rien</text>';
  }
  const grp = {}; ids.forEach(id => { const k = L.F[id].from + '|' + L.F[id].to; (grp[k] = grp[k] || []).push(id); });
  const gs = Object.entries(grp).slice(0, 3), n = gs.length, W = n > 2 ? 182 : 206, gap = 8, short = t => n > 2 && t.length > 11 ? t.slice(0, 8) + '.' : t, x0 = 380 - (n * W + (n - 1) * gap) / 2;
  gs.forEach(([k, l], g) => {
    const x = x0 + g * (W + gap), rh = Math.min(19, 178 / l.length), [a, b] = k.split('|'); s += `<g class="cq-panel"><rect x="${x}" y="92" width="${W}" height="${l.length * rh + 26}" rx="10"/><text x="${x + 10}" y="108" class="cq-ph">${Q.SITE[a].n} → ${Q.SITE[b].n}</text>`;
    l.forEach((id, i) => {
      const h = health(L, id), c = L.c.fl[id], y = 125 + i * rh, lab = c.mpls && c.exp != null ? 'EXP ' + c.exp : dscpName(c.dWan == null ? 0 : c.dWan).toUpperCase().replace('DEFAULT', 'DF');
      s += `<circle cx="${x + 13}" cy="${y - 4}" r="4" class="cq-dot ${h.s}"/><text x="${x + 21}" y="${y}" class="cq-fn">${esc(short(L.F[id].n))}<tspan class="cq-fam"> v${L.F[id].fam}</tspan></text><text x="${x + W - (n > 2 ? 66 : mp ? 84 : 74)}" y="${y}" class="cq-fd">${lab}</text><text x="${x + W - 7}" y="${y}" class="cq-fv ${h.s}">${n > 2 ? h.t.replace('bit/s', '') : h.t}</text>`;
    });
    s += '</g>';
  });
  for (const [r, w] of [['rt-siege', 'sw-siege'], ['rt-lyon', 'sw-lyon']]) if (L.D[r] && L.D[w]) line(POS[r][0], 68, POS[w][0], 158, 'lan');
  for (const [nm, [x, y]] of Object.entries(POS)) {
    const d = L.D[nm]; if (!d) continue; const click = terms[nm] ? ` data-r="${nm}" tabindex="0" role="button" aria-label="Terminal de ${nm}"` : '';
    const icon = d.sw ? `<g class="cq-sw"><rect x="${x - 34}" y="${y - 14}" width="68" height="28" rx="6"/><path d="M${x - 20},${y - 4}h40m-6,-4l6,4l-6,4M${x + 20},${y + 5}h-40m6,-4l-6,4l6,4"/></g>` : RTS(x, y, 20, '');
    const tun = !d.sw && Object.values(d.ifs).some(i => i.role === 'tun' && !i.shut), sub = d.sw ? 'Catalyst 9300' : d.plat === 'cedge' ? 'WAN Edge' : d.pe ? 'PE' : tun ? 'tunnel ' + (Object.values(d.ifs).some(i => i.prot) ? 'IPsec' : 'GRE') : 'C8000V', ly = y + (d.sw ? 28 : nm === 'rt-nantes' ? 31 : 35), tw = Math.max(nm.length, sub.length) * 6.4 + 8;
    s += `<g class="tnode ${sel === nm ? 'sel' : ''}${terms[nm] ? '' : ' cq-passive'}"${click}><circle cx="${x}" cy="${y}" r="28" fill="transparent"/>${icon}<rect x="${x - tw / 2}" y="${ly - 11}" width="${tw}" height="25" class="cq-tbg"/><text x="${x}" y="${ly}" class="tnm sm">${esc(nm)}</text>${nm === 'rt-nantes' ? '' : `<text x="${x}" y="${ly + 12}" class="trid">${esc(sub)}</text>`}</g>`;
  }
  svg.innerHTML = s;
}

G.ENGINE = { createLab: Q.createLab, snapshot: Q.snapshot, restore: Q.restore, tick: Q.tick, api: Object.assign(Q.api, { health }), session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
// référence gardée par le cours : l'application efface G.ENGINE après le chargement
Q.CLI = { session, prompt, exec, complete, help };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

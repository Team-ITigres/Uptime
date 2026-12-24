/* Uptime, cours btsqos : ce que l'on tape. Ligne de commande des routeurs et des switchs Cisco (IOS XE 17.12), shell Debian 13
   des sondes et du serveur de téléphonie, console d'Asterisk 22, puis schéma du réseau et adaptateur G.ENGINE.
   Les messages des outils restent ceux des vrais outils ; une ligne [Aide] les explique ensuite en français. */
(function (G) {
'use strict';
const Q = G.BTQ; if (!Q) throw new Error('btsqos : sim.js doit être chargé avant engine.js');
const { R, INC, num, ip2n, n2ip, len2mask, mask2len, normIf, swPort, polClasses, mkPolClass, polHasQueuing, shapeRate, dscpParse, dscpName, compute, probe, wanOf, peerOf, ev, emit, stamp, hms, two, fmtVl, prop, HOSTS, RT, SW, UP, actTxt, parseAce, aceText, CODECP } = Q;
const SH = Q.show, aide = t => '\n[Aide] ' + t;

// ================================================================ IOS : modes, analyse d'une ligne, marqueur « ^ »
const PMODE = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', sub: '(config-subif)#', ifr: '(config-if-range)#', vlan: '(config-vlan)#', dhcp: '(dhcp-config)#', cmap: '(config-cmap)#', pmap: '(config-pmap)#',
  pmapc: '(config-pmap-c)#', police: '(config-pmap-c-police)#', acl: '(config-ext-nacl)#', sla: '(config-ip-sla)#', slaj: '(config-ip-sla-jitter)#', slae: '(config-ip-sla-echo)#' };
const PARENT = { pmapc: 'pmap', police: 'pmapc', slaj: 'sla', slae: 'sla' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', exit: 'Exit from the current mode', end: 'Exit from configure mode',
  terminal: 'Configure from the terminal', copy: 'Copy from one file to another', write: 'Write running configuration to memory', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', 'policy-map': 'Configure QoS Policy Map', 'class-map': 'Configure Class Map', class: 'policy criteria',
  interface: 'Select an interface to configure', interfaces: 'Interface status and configuration', range: 'interface range command', 'access-lists': 'List access lists', ip: 'IP information', sla: 'IP Service Level Agreement', statistics: 'IP SLAs Statistics', summary: 'IP SLAs Summary', configuration: 'IP SLAs Configuration', responder: 'IP SLAs Responder',
  brief: 'Brief summary', status: 'Show interface line status', trunk: 'Show interface trunk information', switchport: 'Set switching mode characteristics', version: 'System hardware and software status', clock: 'Display the system clock', logging: 'Show the contents of logging buffers', counters: 'Clear counters on one or all interfaces', memory: 'Write to NV memory',
  hostname: 'Set system\'s network name', 'access-list': 'Named access-list', extended: 'Extended Access List', schedule: 'Schedule IP SLA operation', match: 'classification criteria', dscp: 'Match DSCP in IPv4 and IPv6 packets', 'access-group': 'Access group', any: 'Any packets', priority: 'Strict Scheduling Priority for this Class', bandwidth: 'Bandwidth',
  'fair-queue': 'Enable Flow-based Fair Queuing in this Class', 'queue-limit': 'Queue Max Threshold for Tail Drop', police: 'Police', set: 'Set QoS values', shape: 'Traffic Shaping', 'service-policy': 'Configure QoS Service Policy', 'conform-action': 'action when rate is less than conform burst', 'exceed-action': 'action when rate is within conform and conform + exceed burst',
  shutdown: 'Shutdown the selected interface', 'load-interval': 'Specify interval for load calculation for an interface', permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment', 'udp-jitter': 'UDP Jitter Operation', 'icmp-echo': 'ICMP Echo Operation', tos: 'Type Of Service', frequency: 'Frequency of an operation', threshold: 'Operation threshold in milliseconds', timeout: 'Timeout of an operation',
  do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', vlan: 'VLAN commands', name: 'Ascii name of the VLAN', mode: 'Set trunking mode of the interface', access: 'Set access mode characteristics of the interface', voice: 'Voice appliance attributes', allowed: 'Set allowed VLAN characteristics when interface is in trunking mode',
  lldp: 'LLDP information', run: 'Enable LLDP', neighbors: 'LLDP neighbor entries', detail: 'Show detailed information', power: 'Power configuration', inline: 'Inline power configuration', auto: 'Automatically detect and power inline devices', never: 'Never apply inline power', dhcp: 'Configure DHCP server parameters', pool: 'Configure DHCP address pools', network: 'Network number and mask', 'default-router': 'Default routers', option: 'Raw DHCP options',
  encapsulation: 'Set encapsulation type for an interface', dot1q: 'IEEE 802.1Q Virtual LAN', address: 'Set the IP address of an interface', description: 'Interface specific description', binding: 'DHCP address bindings', mac: 'MAC configuration', 'address-table': 'MAC forwarding table', 'spanning-tree': 'Spanning Tree Subsystem', 'match-any': 'Logical-OR all matching statements under this classmap', 'match-all': 'Logical-AND all matching statements under this classmap',
};
const iosSession = (L, rn) => { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifs: [], ctx: null, cls: null, pending: null }; };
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
// ================================================================ configuration : interfaces, VLAN, DHCP
const eachIf = (S, fn) => { const d = R(S); for (const n of S.ifs) { const r = fn(d.ifs[n], n); if (typeof r === 'string' && r) return r; } return ''; };
const nif = () => ({ role: 'sub', ip: null, desc: '', shut: false, speed: 1000000, bw: null, sp: { in: null, out: null }, load: 300, dot1q: null });
function cfgInterface(S, a, neg) {
  const d = R(S); if (!a.length) return INC; const n = normIf(a.join('')); if (!n) return { caret: 0 };
  if (neg) { if (!d.ifs[n] || !n.includes('.')) return '% Interface can not be removed'; delete d.ifs[n]; return ''; }
  if (!d.ifs[n]) { if (d.sw || !n.includes('.') || !d.ifs[n.split('.')[0]]) return { caret: 0 }; d.ifs[n] = nif(); }
  S.mode = n.includes('.') ? 'sub' : 'if'; S.ifs = [n]; return '';
}
function cfgVlan(S, a, neg) {
  const d = R(S), l = vlList(a[0]); if (!l) return a[0] ? { caret: 0 } : INC; if (neg) { l.forEach(v => { if (v !== 1) delete d.vlans[v]; }); return ''; }
  l.forEach(v => { d.vlans[v] = d.vlans[v] || 'VLAN' + String(v).padStart(4, '0'); }); S.ctx = l; S.mode = 'vlan'; return '';
}
function vlList(t) { if (!t) return null; const o = []; for (const p of String(t).split(',')) { const m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m) return null; const x = +m[1], y = +(m[2] || m[1]); if (x < 1 || y > 4094 || y < x) return null; for (let v = x; v <= y; v++) o.push(v); } return o; }
const mkVlan = (S, v, w) => { const d = R(S); if (d.vlans[v]) return ''; d.vlans[v] = 'VLAN' + String(v).padStart(4, '0'); return `% ${w} VLAN does not exist. Creating vlan ${v}`; };
function cfgAllowed(S, a) {
  const w = (a[0] || '').toLowerCase(); if (!w) return INC; const add = 'add' === w, rem = w.length > 2 && 'remove'.startsWith(w), l = w === 'all' || w === 'none' ? [] : vlList(add || rem ? a[1] : a[0]); if (!l) return a[add || rem ? 1 : 0] ? { caret: add || rem ? 1 : 0 } : INC;
  return eachIf(S, i => { i.allowed = w === 'all' ? null : w === 'none' ? [] : add ? (i.allowed ? [...new Set(i.allowed.concat(l))].sort((x, y) => x - y) : null) : rem ? (i.allowed || Object.keys(R(S).vlans).map(Number)).filter(v => !l.includes(v)) : l; });
}
const POOL = S => R(S).pools[S.ctx];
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
function admission(d, pname, C, ifn) {
  const pm = d.pmaps[pname]; if (!pm) return '';
  let used = 0;
  for (const c of polClasses(pm)) {
    let req = 0;
    if (c.prio && (c.prio.kbps || c.prio.pct)) req = c.prio.kbps ? c.prio.kbps * 1000 : C * c.prio.pct / 100;
    if (c.bw) req = c.bw.kbps ? c.bw.kbps * 1000 : C * c.bw.pct / 100;
    if (req && used + req > C + 1) return `I/f ${ifn} class ${c.name} requested bandwidth ${Math.round(req / 1000)} (kbps), available only ${Math.max(0, Math.round((C - used) / 1000))} (kbps)`;
    used += req;
    if (c.child) { const sub = admission(d, c.child, c.shape ? shapeRate(c, C) : C, ifn); if (sub) return sub; }
  }
  return '';
}
function cfgServicePolicy(S, a, neg) {
  const d = R(S); const w = (a[0] || '').toLowerCase();
  const dir = w.length > 1 && 'input'.startsWith(w) ? 'in' : w.length > 1 && 'output'.startsWith(w) ? 'out' : null;
  if (!dir) return a.length ? { caret: 0 } : INC;
  const name = a[1]; if (!name) return INC;
  if (neg) return eachIf(S, (i, n) => { if (i.sp[dir] !== name) return `Policy map ${name} is not attached to ${n} in the ${dir === 'in' ? 'input' : 'output'} direction`; i.sp[dir] = null; d.att[n + '|' + dir] = S.L.t; });
  if (!d.pmaps[name]) return `policy map ${name} not configured`;
  if (d.sw && dir === 'out') return '% Dans ce simulateur, les files de sortie se règlent sur le routeur.';
  if (dir === 'in' && polHasQueuing(d, name)) return `%QoS: queueing actions in policy-map ${name} are not supported in the input direction`;
  return eachIf(S, (i, n) => {
    if (i.sp[dir] && i.sp[dir] !== name) return `Policy map ${i.sp[dir]} is already attached`;
    if (dir === 'out') { const adm = admission(d, name, i.speed * 1000, n); if (adm) return adm; }
    i.sp[dir] = name; d.att[n + '|' + dir] = S.L.t;
  });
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
  const name = a[k]; if (!name) return INC;
  if (name === 'class-default') return '% class-default is a reserved class name';
  if (neg) { if (Object.values(d.pmaps).some(pm => pm.cls.some(c => c.name === name))) return `Class-map ${name} is being used`; delete d.cmaps[name]; return ''; }
  if (d.cmaps[name] && d.cmaps[name].any !== any && a[0] && /^match-/i.test(a[0])) d.cmaps[name].any = any;
  d.cmaps[name] = d.cmaps[name] || { any, m: [], desc: '' };
  S.ctx = name; S.mode = 'cmap'; return '';
}
function cmapCrit(S, neg, m) {
  const cm = R(S).cmaps[S.ctx]; if (!cm) return '';
  const same = x => x.t === m.t && JSON.stringify(x.v) === JSON.stringify(m.v);
  if (neg) { const k = cm.m.findIndex(same); if (k < 0) return '% Match criterion not found'; cm.m.splice(k, 1); return ''; }
  if (!cm.m.some(same)) cm.m.push(m); return '';
}
function matchDscp(S, a, neg) {
  if (!a.length) return INC; if (a.length > 8) return { caret: 8 };
  const v = []; for (let k = 0; k < a.length; k++) { const x = dscpParse(a[k]); if (x == null) return { caret: k }; v.push(x); }
  return cmapCrit(S, neg, { t: 'dscp', v });
}
function cfgPolicyMap(S, a, neg) {
  const d = R(S); const name = a[0]; if (!name) return INC; if (/^type$/i.test(name)) return { caret: 0 };
  if (neg) { const u = polUsed(d, name); if (u) return `Policy-map ${name} is being used`; delete d.pmaps[name]; return ''; }
  d.pmaps[name] = d.pmaps[name] || { cls: [], desc: '' }; S.ctx = name; S.mode = 'pmap'; return '';
}
function cfgPolClass(S, a, neg) {
  const d = R(S); const pm = d.pmaps[S.ctx]; const name = a[0]; if (!name) return INC;
  if (neg) { const k = pm.cls.findIndex(c => c.name === name); if (k < 0) return `% Class ${name} not found in policy-map ${S.ctx}`; pm.cls.splice(k, 1); return ''; }
  if (name !== 'class-default' && !d.cmaps[name]) return `class map ${name} not configured`;
  let c = pm.cls.find(x => x.name === name);
  if (!c) { c = mkPolClass(name); const def = pm.cls.findIndex(x => x.name === 'class-default'); if (def >= 0 && name !== 'class-default') pm.cls.splice(def, 0, c); else pm.cls.push(c); }
  S.cls = name; S.mode = 'pmapc'; return '';
}
const PC = S => { const pm = R(S).pmaps[S.ctx]; return pm && pm.cls.find(c => c.name === S.cls); };
function cfgPriority(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.prio = null; return ''; }
  if (c.bw || c.bwr) return '% Bandwidth and priority are mutually exclusive in a class: remove bandwidth first';
  if (c.name === 'class-default') return '% priority is not supported in class-default';
  let k = 0, level = null;
  if (/^level$/i.test(a[0] || '')) { level = num(a[1], 1, 2); if (level == null) return a[1] ? { caret: 1 } : INC; k = 2; }
  if (!a[k]) { c.prio = { level }; return ''; }
  if (/^percent$/i.test(a[k])) { const p = num(a[k + 1], 1, 100); if (p == null) return a[k + 1] ? { caret: k + 1 } : INC; c.prio = { pct: p, level }; return ''; }
  const kb = num(a[k], 8, 10000000); if (kb == null) return { caret: k };
  const burst = a[k + 1] ? num(a[k + 1], 32, 2000000) : null; if (a[k + 1] && burst == null) return { caret: k + 1 };
  c.prio = { kbps: kb, burst, level }; return '';
}
function cfgBandwidth(S, a, neg) {
  const c = PC(S); if (!c) return '';
  const w = (a[0] || '').toLowerCase();
  if (neg) { if (w && 'remaining'.startsWith(w)) c.bwr = null; else c.bw = null; return ''; }
  if (c.prio) return '% Bandwidth and priority are mutually exclusive in a class: remove priority first';
  if (!w) return INC;
  if ('remaining'.startsWith(w) && w.length > 1) {
    const t = (a[1] || '').toLowerCase();
    if (t && 'percent'.startsWith(t)) { const p = num(a[2], 1, 100); if (p == null) return a[2] ? { caret: 2 } : INC; c.bwr = { pct: p }; return ''; }
    if (t && 'ratio'.startsWith(t)) { const r = num(a[2], 1, 1000); if (r == null) return a[2] ? { caret: 2 } : INC; c.bwr = { ratio: r }; return ''; }
    return t ? { caret: 1 } : INC;
  }
  if ('percent'.startsWith(w) && w.length > 1) { const p = num(a[1], 1, 100); if (p == null) return a[1] ? { caret: 1 } : INC; c.bw = { pct: p }; return ''; }
  const kb = num(a[0], 8, 10000000); if (kb == null) return { caret: 0 }; c.bw = { kbps: kb }; return '';
}
function parseAct(a, k) {
  const w = (a[k] || '').toLowerCase();
  if (w === 'transmit') return { act: { a: 'transmit' }, k: k + 1 };
  if (w === 'drop') return { act: { a: 'drop' }, k: k + 1 };
  if (w === 'set-dscp-transmit') { const v = dscpParse(a[k + 1]); if (v == null) return { err: k + 1 }; return { act: { a: 'set-dscp-transmit', v }, k: k + 2 }; }
  if (w === 'set-prec-transmit') { const v = num(a[k + 1], 0, 7); if (v == null) return { err: k + 1 }; return { act: { a: 'set-dscp-transmit', v: v << 3 }, k: k + 2 }; }
  return { err: k };
}
function cfgPolice(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.police = null; return ''; }
  if (!a.length) return INC;
  const p = { cir: null, pct: null, bc: null, conform: { a: 'transmit' }, exceed: { a: 'drop' }, violate: null };
  let k = 0, pos = 0, inline = false;
  while (k < a.length) {
    const w = a[k].toLowerCase();
    if (w === 'cir') { if (/^percent$/i.test(a[k + 1] || '')) { const v = num(a[k + 2], 1, 100); if (v == null) return a[k + 2] ? { caret: k + 2 } : INC; p.pct = v; k += 3; continue; } const v = num(a[k + 1], 8000, 10000000000); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; p.cir = v; k += 2; continue; }
    if (w === 'rate') { const v = num(a[k + 1], 8000, 10000000000); if (v == null) return { caret: k + 1 }; p.cir = v; k += 2; continue; }
    if (w === 'bc' || w === 'be' || w === 'pir') { const v = num(a[k + 1], 1, 10000000000); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; if (w === 'bc') p.bc = v; k += 2; continue; }
    if (/^(conform|exceed|violate)-action$/.test(w)) { const r = parseAct(a, k + 1); if (r.err != null) return a[r.err] ? { caret: r.err } : INC; p[w.split('-')[0]] = r.act; k = r.k; inline = true; continue; }
    if (/^\d+$/.test(w) && pos < 3) { const v = +w; if (pos === 0) { if (v < 8000) return { caret: k }; p.cir = v; } else if (pos === 1) p.bc = v; pos++; k++; continue; }
    return { caret: k };
  }
  if (p.cir == null && p.pct == null) return INC;
  c.police = p;
  if (!inline) { S.mode = 'police'; }
  return '';
}
function cfgPolAct(S, a, neg, which) {
  const c = PC(S); if (!c || !c.police) return '';
  if (neg) { c.police[which] = which === 'conform' ? { a: 'transmit' } : which === 'exceed' ? { a: 'drop' } : null; return ''; }
  const r = parseAct(a, 0); if (r.err != null) return a[r.err] ? { caret: r.err } : INC; if (r.k < a.length) return { caret: r.k };
  c.police[which] = r.act; return '';
}
function cfgShape(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.shape = null; return ''; }
  if (!/^average$/i.test(a[0] || '')) return a[0] ? { caret: 0 } : INC;
  if (/^percent$/i.test(a[1] || '')) { const p = num(a[2], 1, 100); if (p == null) return a[2] ? { caret: 2 } : INC; c.shape = { pct: p }; return ''; }
  const v = num(a[1], 8000, 10000000000); if (v == null) return a[1] ? { caret: 1 } : INC;
  c.shape = { avg: v }; return '';
}
function cfgSet(S, a, neg) {
  const c = PC(S); if (!c) return '';
  let k = 0; if (/^ip$/i.test(a[0] || '')) k = 1;
  if (!/^dscp$/i.test(a[k] || '')) return a[k] ? { caret: k } : INC;
  if (neg) { c.set = null; return ''; }
  const v = dscpParse(a[k + 1]); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; c.set = v; return '';
}
function cfgChild(S, a, neg) {
  const d = R(S), c = PC(S); if (!c) return '';
  if (neg) { c.child = null; return ''; }
  const n = a[0]; if (!n) return INC; if (/^(input|output)$/i.test(n)) return { caret: 0 };
  if (!d.pmaps[n]) return `policy map ${n} not configured`;
  if (n === S.ctx) return '% A policy-map cannot be its own child';
  c.child = n; return '';
}
// ---------------------------------------------------------------- configuration : ACL
function cfgAclName(S, a, neg) {
  const d = R(S); const t = (a[0] || '').toLowerCase();
  if (!t) return INC; if (t !== 'extended') return t === 'standard' ? '% Standard access-lists are not used in this lab: use ip access-list extended' : { caret: 0 };
  const n = a[1]; if (!n) return INC;
  if (neg) { delete d.acls[n]; return ''; }
  d.acls[n] = d.acls[n] || { rules: [] }; S.ctx = n; S.mode = 'acl'; return '';
}
function aclAdd(S, name, toks, seq) {
  const d = R(S); const acl = d.acls[name]; if (!acl) return '';
  if (/^remark$/i.test(toks[0])) { const s = seq || (acl.rules.length ? acl.rules[acl.rules.length - 1].seq + 10 : 10); acl.rules.push({ seq: s, remark: toks.slice(1).join(' ') }); acl.rules.sort((x, y) => x.seq - y.seq); return ''; }
  const r = parseAce(toks); if (r.err != null) return r.err < 0 ? INC : { caret: r.err };
  const s = seq || (acl.rules.length ? acl.rules[acl.rules.length - 1].seq + 10 : 10);
  if (acl.rules.some(x => x.seq === s)) return '% Duplicate sequence number';
  if (acl.rules.some(x => !x.remark && aceText(x) === aceText(r.r))) return '% Duplicate entry';
  r.r.seq = s; acl.rules.push(r.r); acl.rules.sort((x, y) => x.seq - y.seq); return '';
}
// ---------------------------------------------------------------- configuration : IP SLA
const SLA_RUN = n => `%Entry already running and cannot be modified (only can delete (no) and start over)\n%(check to see if the probe has finished exiting)`;
function cfgSla(S, a, neg) {
  const d = R(S); const n = num(a[0], 1, 2147483647); if (n == null) return a[0] ? { caret: 0 } : INC;
  if (neg) { delete d.sla[n]; delete d.sched[n]; return ''; }
  if (d.sched[n]) return SLA_RUN(n);
  S.ctx = String(n); S.mode = 'sla'; return '';
}
function cfgSlaOp(S, a, neg, type) {
  const d = R(S); const n = S.ctx;
  if (neg) { delete d.sla[n]; return ''; }
  const ip = a[0]; if (!ip) return INC; if (ip2n(ip) == null) return { caret: 0 };
  if (d.sla[n] && d.sla[n].type !== type) return `%Cannot change the type of an existing operation (${d.sla[n].type})`;
  const s = d.sla[n] || { type, dst: ip, port: 0, codec: null, np: 1000, tos: 0, freq: 60, thr: 5000, to: 5000 };
  s.dst = ip;
  if (type === 'udp-jitter') {
    const p = num(a[1], 1, 65535); if (p == null) return a[1] ? { caret: 1 } : INC; s.port = p;
    for (let k = 2; k < a.length; k++) {
      const w = a[k].toLowerCase();
      if (w === 'codec') { const c = (a[k + 1] || '').toLowerCase(); if (!CODECP[c]) return a[k + 1] ? { caret: k + 1 } : INC; s.codec = c; s.np = 1000; k++; }
      else if (w === 'num-packets' || w === 'codec-numpackets') { const v = num(a[k + 1], 1, 60000); if (v == null) return { caret: k + 1 }; s.np = v; k++; }
      else if (w === 'source-ip') { if (ip2n(a[k + 1] || '') == null) return { caret: k + 1 }; k++; }
      else return { caret: k };
    }
    S.mode = 'slaj';
  } else S.mode = 'slae';
  d.sla[n] = s; return '';
}
function cfgSlaSet(S, a, neg, key, lo, hi, def) {
  const s = R(S).sla[S.ctx]; if (!s) return '';
  if (neg) { s[key] = def; return ''; }
  const v = num(a[0], lo, hi); if (v == null) return a[0] ? { caret: 0 } : INC; s[key] = v; return '';
}
function cfgSlaSched(S, a, neg) {
  const d = R(S); const n = num(a[0], 1, 2147483647); if (n == null) return a[0] ? { caret: 0 } : INC;
  if (neg) { delete d.sched[n]; return ''; }
  if (!d.sla[n]) return `%Error: IP SLAs entry ${n} does not exist`;
  if (d.sched[n]) return SLA_RUN(n);
  let life = 3600, k = 1;
  while (k < a.length) {
    const w = a[k].toLowerCase();
    if (w === 'life') { const x = (a[k + 1] || '').toLowerCase(); if (x === 'forever') life = 'forever'; else if (num(x, 0, 2147483647) != null) life = +x; else return a[k + 1] ? { caret: k + 1 } : INC; k += 2; }
    else if (w === 'start-time') { const x = (a[k + 1] || '').toLowerCase(); if (!x) return INC; if (x === 'now' || x === 'pending') k += 2; else if (x === 'after') k += 3; else return { caret: k + 1 }; if (x === 'pending') return (d.sched[n] = null, delete d.sched[n], ''); }
    else if (w === 'recurring' || w === 'ageout') k += w === 'ageout' ? 2 : 1;
    else return { caret: k };
  }
  d.sched[n] = { life, start: S.L.t }; return '';
}
// ---------------------------------------------------------------- ping et traceroute depuis un routeur
function reachable(L, d, ip) {
  if (Object.values(d.ifs).some(i => i.ip && i.ip.split('/')[0] === ip)) return 'self'; if (ip2n(ip) == null) return null; const up = !d.ifs[wanOf(d)].shut && !L.D[peerOf(d.name)].ifs[wanOf(L.D[peerOf(d.name)])].shut, o = L.D[peerOf(d.name)];
  const known = Object.values(HOSTS).find(h => h.ip === ip), tel = Object.keys(L.P).find(n => Q.telState(L, n).ip === ip), site = known ? known.site : tel ? L.D[L.P[tel].sw].site : Object.values(o.ifs).some(i => i.ip && i.ip.split('/')[0] === ip) ? o.site : ['10.10.20.11', '10.10.20.30', '10.10.20.80', '10.10.10.61'].includes(ip) ? 'siege' : ['10.10.40.11', '10.10.40.30', '10.10.40.77'].includes(ip) ? 'stade' : null;
  return !site ? null : site === d.site ? 'lan' : up ? 'wan' : null;
}
function pingRun(S, o) {
  const L = S.L, d = R(S); const n = o.rep || 5, size = o.size || 100;
  const head = `Type escape sequence to abort.\nSending ${n}, ${size}-byte ICMP Echos to ${o.ip}, timeout is ${o.to || 2} seconds:`;
  const rch = reachable(L, d, o.ip);
  if (!rch) return `${head}\n${'.'.repeat(n)}\nSuccess rate is 0 percent (0/${n})`;
  let rtt = 1, loss = 0, jit = 0.3;
  if (rch === 'wan') {
    const src = d.ifs[wanOf(d)].ip.split('/')[0];
    const a = probe(L, { dir: d.name, dscp: (o.tos || 0) >> 2, src, dst: o.ip, proto: 'icmp' });
    const b = probe(L, { dir: peerOf(d.name), dscp: (o.tos || 0) >> 2, src: o.ip, dst: src, proto: 'icmp' });
    rtt = 2 * prop + a.q + b.q; jit = a.j + b.j; loss = 1 - (1 - a.loss) * (1 - b.loss);
  }
  const ok = Math.max(0, n - Math.round(n * loss)); let marks = ''; for (let k = 0; k < n; k++) marks += k < n - (n - ok) ? '!' : '.';
  ev(L, 'ping', { d: d.name, ip: o.ip, tos: o.tos || 0, ok, n, rtt });
  const mn = Math.max(1, Math.round(rtt - jit)), mx = Math.round(rtt + jit * 2 + 1);
  return `${head}\n${marks}\nSuccess rate is ${Math.round(ok / n * 100)} percent (${ok}/${n})${ok ? `, round-trip min/avg/max = ${mn}/${Math.round(rtt)}/${mx} ms` : ''}`;
}
function doPing(S, a) {
  if (!a.length) {
    const st = { ip: null, rep: 5, size: 100, to: 2, tos: 0 };
    const q = [
      ['Protocol [ip]: ', v => (!v || /^ip$/i.test(v)) ? null : '% Unknown protocol - "' + v + '", type "ping ?" for help'],
      ['Target IP address: ', v => { if (ip2n(v) == null) return '% Bad IP address'; st.ip = v; return null; }],
      ['Repeat count [5]: ', v => { if (v) { const x = num(v, 1, 2147483647); if (x == null) return '% A decimal number between 1 and 2147483647.'; st.rep = x; } return null; }],
      ['Datagram size [100]: ', v => { if (v) { const x = num(v, 36, 18024); if (x == null) return '% A decimal number between 36 and 18024.'; st.size = x; } return null; }],
      ['Timeout in seconds [2]: ', v => { if (v) { const x = num(v, 0, 3600); if (x == null) return '% A decimal number between 0 and 3600.'; st.to = x; } return null; }],
      ['Extended commands [n]: ', v => /^y/i.test(v) ? null : 'DONE'],
      ['Source address or interface: ', () => null],
      ['Type of service [0]: ', v => { if (v) { const x = num(v, 0, 255); if (x == null) return '% A decimal number between 0 and 255.'; st.tos = x; } return null; }],
      ['Set DF bit in IP header? [no]: ', () => null], ['Validate reply data? [no]: ', () => null], ['Data pattern [0x0000ABCD]: ', () => null],
      ['Loose, Strict, Record, Timestamp, Verbose[none]: ', () => null], ['Sweep range of sizes [n]: ', () => 'DONE'],
    ];
    let k = 0;
    const next = () => { if (k >= q.length) return pingRun(S, st); const [p, f] = q[k]; S.pending = v => { const r = f(v); if (r === 'DONE') return pingRun(S, st); if (r) return r; k++; const nx = next(); return nx; }; return { ask: p }; };
    return next();
  }
  const o = { ip: a[0], rep: 5, size: 100 }; if (ip2n(a[0]) == null) return '% Unrecognized host or address, or protocol not running.';
  for (let k = 1; k < a.length; k++) {
    const w = a[k].toLowerCase();
    if (w === 'repeat') { const v = num(a[k + 1], 1, 2147483647); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; o.rep = v; k++; }
    else if (w === 'size') { const v = num(a[k + 1], 36, 18024); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; o.size = v; k++; }
    else if (w === 'source') { if (!a[k + 1]) return INC; k++; }
    else if (w === 'timeout') { const v = num(a[k + 1], 0, 3600); if (v == null) return { caret: k + 1 }; o.to = v; k++; }
    else if (w === 'df-bit') { /* rien */ }
    else return { caret: k };
  }
  return pingRun(S, o);
}
function doTrace(S, a) {
  const L = S.L, d = R(S); const ip = a[0]; if (!ip) return INC; if (ip2n(ip) == null) return '% Unrecognized host or address, or protocol not running.';
  const rch = reachable(L, d, ip); const head = `Type escape sequence to abort.\nTracing the route to ${ip}\nVRF info: (vrf in name/id, vrf out name/id)`;
  if (!rch) return `${head}\n  1  *  *  * \n  2  *  *  * \n  3  *  *  * `;
  if (rch !== 'wan') return `${head}\n  1 ${ip} 1 msec 1 msec 1 msec`;
  const p = probe(L, { dir: d.name, dscp: 0, src: d.ifs[wanOf(d)].ip.split('/')[0], dst: ip, proto: 'udp' });
  const r = Math.round(2 * prop + p.q);
  const gw = RT[d.name].far;
  return `${head}\n  1 ${gw} ${r} msec ${r + 1} msec ${r} msec` + (ip !== gw ? `\n  2 ${ip} ${r + 1} msec ${r + 2} msec ${r + 1} msec` : '');
}

// ---------------------------------------------------------------- tables de commandes, par mode
const RTR = ['rt'], SWT = ['sw'], INV = '__INV__';
const ifArg = a => normIf(a.join(''));
const SHOW = [
  C_('show running-config', (S, a) => { if (a.length && /^int/i.test(a[0])) { const n = normIf(a.slice(1).join('')); if (!n || !R(S).ifs[n]) return { caret: 1 }; return SH.run(S.L, R(S), n); } if (a.length) return { caret: 0 }; return SH.run(S.L, R(S)); }, { rest: 1, sub: [['interface', 'Show interface configuration']] }),
  C_('show startup-config', S => { const d = R(S); return 'Using ' + d.saved.length + ' bytes\n' + d.saved; }),
  C_('show version', S => SH.version(S)), C_('show clock', S => SH.clock(S)), C_('show logging', S => SH.log(S)),
  C_('show policy-map', (S, a) => SH.pmap(S, a), { rest: 1, ph: 'WORD' }),
  C_('show policy-map interface', (S, a) => SH.pmapIf(S, a), { rest: 1, ph: IFPH, sub: [['input', 'Input policy'], ['output', 'Output policy']] }),
  C_('show class-map', (S, a) => SH.cmap(S, a), { rest: 1, ph: 'WORD' }), C_('show access-lists', (S, a) => SH.acl(S, a), { rest: 1, ph: 'WORD' }), C_('show ip access-lists', (S, a) => SH.acl(S, a), { rest: 1, ph: 'WORD' }),
  C_('show interfaces', (S, a) => { const l = a.slice(); if (R(S).sw && l.length > 1 && l[l.length - 1].length > 1 && 'switchport'.startsWith(l[l.length - 1].toLowerCase())) { l.pop(); const n = ifArg(l); return n && R(S).ifs[n] ? SH.swport(S, n) : { caret: 0 }; } return SH.ifs(S, a); }, { rest: 1, ph: IFPH }),
  C_('show interfaces status', S => SH.status(S), { only: SWT }), C_('show interfaces trunk', S => SH.trunk(S), { only: SWT }), C_('show vlan brief', S => SH.vlan(S), { only: SWT }), C_('show vlan', S => SH.vlan(S), { only: SWT }),
  C_('show ip interface brief', S => SH.ipBrief(S), { only: RTR }),
  C_('show lldp neighbors', (S, a) => SH.lldp(S, a), { rest: 1, sub: [['detail', 'Show detailed information']], only: SWT }), C_('show lldp', S => R(S).lldp ? '\nGlobal LLDP Information:\n    Status: ACTIVE\n    LLDP advertisements are sent every 30 seconds\n    LLDP hold time advertised is 120 seconds\n    LLDP interface reinitialisation delay is 2 seconds' : '% LLDP is not enabled', { only: SWT }),
  C_('show power inline', (S, a) => SH.power(S, a), { rest: 1, ph: IFPH, only: SWT }), C_('show mac address-table', S => SH.mac(S), { rest: 1, only: SWT }),
  C_('show ip dhcp binding', S => SH.dhcp(S), { only: RTR }), C_('show ip dhcp pool', S => Object.entries(R(S).pools).map(([n, p]) => `Pool ${n} :\n Utilization mark (high/low)    : 100 / 0\n Total addresses                : ${p.len ? 2 ** (32 - p.len) - 2 : 0}\n Leased addresses               : ${Object.keys(S.L.P).filter(t => { const s = Q.telState(S.L, t); return s.ip && p.net && Q.inNet(s.ip, p.net, p.len); }).length}\n Current index        IP address range\n ${(p.net || '').padEnd(20)} ${p.net ? n2ip(ip2n(p.net) + 1) + ' - ' + n2ip(ip2n(p.net) + 2 ** (32 - p.len) - 2) : ''}`).join('\n\n'), { only: RTR }),
  C_('show ip sla statistics', (S, a) => SH.slaStats(S, a), { rest: 1, ph: '<1-2147483647>', only: RTR }), C_('show ip sla summary', S => SH.slaSum(S), { only: RTR }), C_('show ip sla configuration', (S, a) => SH.slaCfg(S, a), { rest: 1, ph: '<1-2147483647>', only: RTR }),
  C_('show ip sla responder', S => R(S).responder ? 'General IP SLA Responder on Control port 1967\nGeneral IP SLA Responder on Control V2 port 1167\nIP SLA Responder is: Enabled\nNumber of control message received: 214 Number of errors: 0' : 'IP SLA Responder is: Disabled', { only: RTR }),
];
const COMMON = [...SHOW, C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'WORD', only: RTR }), C_('traceroute', (S, a) => doTrace(S, a), { rest: 1, ph: 'WORD', only: RTR }), C_('terminal length', () => '', { rest: 1, ph: '<0-512>' })];
const save = S => { const d = R(S); d.saved = Q.sig(S.L, d); ev(S.L, 'save', { d: S.rn }); };
const swi = (S, fn) => eachIf(S, i => i.mode ? fn(i) : '');
const IFCMD = [
  C_('description', (S, a, n) => eachIf(S, i => { i.desc = n ? '' : a.join(' '); }), { rest: 1, ph: 'LINE' }),
  C_('shutdown', (S, a, n) => eachIf(S, (i, nm) => { if (i.shut === !n) return; i.shut = !n; emit(S.L, S.rn, `${stamp(S.L)}: %LINK-5-CHANGED: Interface ${nm}, changed state to ${n ? 'up' : 'administratively down'}`); })),
  C_('service-policy', (S, a, n) => cfgServicePolicy(S, a, n), { rest: 1, sub: [['input', 'Assign policy-map to the input of an interface'], ['output', 'Assign policy-map to the output of an interface']] }),
  C_('load-interval', (S, a, n) => { if (n) return eachIf(S, i => { i.load = 300; }); const v = num(a[0], 30, 600); if (v == null || v % 30) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.load = v; }); }, { rest: 1, ph: '<30-600>' }),
  C_('bandwidth', (S, a, n) => { if (n) return eachIf(S, i => { i.bw = null; }); const v = num(a[0], 1, 100000000); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.bw = v; }); }, { rest: 1, ph: '<1-100000000>', only: RTR }),
  C_('encapsulation dot1q', (S, a, n) => { if (S.mode !== 'sub') return INV; if (n) return eachIf(S, i => { i.dot1q = null; }); const v = num(a[0], 1, 4094); if (v == null) return a[0] ? { caret: 0 } : INC; const o = Object.entries(R(S).ifs).find(([x, i]) => i.dot1q === v && !S.ifs.includes(x)); if (o) return `%Configuration of multiple subinterfaces of the same main \ninterface with the same VID (${v}) is not permitted.\nThis VID is already configured on ${o[0]}.`; return eachIf(S, i => { i.dot1q = v; }); }, { rest: 1, ph: '<1-4094>', only: RTR }),
  C_('ip address', (S, a, n) => { if (n) return eachIf(S, i => { i.ip = null; }); const ip = ip2n(a[0] || ''), l = mask2len(a[1] || ''); if (ip == null || l == null) return a.length < 2 ? INC : { caret: ip == null ? 0 : 1 }; if (S.mode === 'sub' && eachIf(S, i => i.dot1q ? '' : 'x')) return '% Configuring IP routing on a LAN subinterface is only allowed if that\nsubinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,\nor ISL vLAN.'; const hit = Object.entries(R(S).ifs).find(([x, i]) => !S.ifs.includes(x) && i.ip && (Q.inNet(a[0], i.ip.split('/')[0], Math.min(l, +i.ip.split('/')[1])))); if (hit) return `% ${n2ip((ip & len2mask(l)) >>> 0)} overlaps with ${hit[0]}`; return eachIf(S, i => { i.ip = `${a[0]}/${l}`; }); }, { rest: 1, ph: 'A.B.C.D A.B.C.D', only: RTR }),
  C_('negotiation auto', () => '', { only: RTR }),
  C_('switchport mode', (S, a) => { const w = (a[0] || '').toLowerCase(); if (!w) return INC; const m = ['access', 'trunk'].find(x => x.startsWith(w)); if (!m) return { caret: 0 }; return swi(S, i => { i.mode = m; }); }, { rest: 1, sub: [['access', 'Set trunking mode to ACCESS unconditionally'], ['trunk', 'Set trunking mode to TRUNK unconditionally']], only: SWT }),
  C_('switchport access vlan', (S, a, n) => { const v = n ? 1 : num(a[0], 1, 4094); if (v == null) return a[0] ? { caret: 0 } : INC; const m = mkVlan(S, v, 'Access'); swi(S, i => { i.vlan = v; }); return m; }, { rest: 1, ph: '<1-4094>', only: SWT }),
  C_('switchport voice vlan', (S, a, n) => { if (n) return swi(S, i => { i.vvlan = null; }); const v = num(a[0], 1, 4094); if (v == null) return a[0] ? { caret: 0 } : INC; const m = mkVlan(S, v, 'Voice'); swi(S, i => { i.vvlan = v; }); return m; }, { rest: 1, ph: '<1-4094>', only: SWT }),
  C_('switchport trunk allowed vlan', (S, a, n) => n ? eachIf(S, i => { i.allowed = null; }) : cfgAllowed(S, a), { rest: 1, ph: 'WORD', sub: [['add', 'add VLANs to the current list'], ['remove', 'remove VLANs from the current list'], ['all', 'all VLANs'], ['none', 'no VLANs']], only: SWT }),
  C_('power inline', (S, a, n) => { const w = (a[0] || '').toLowerCase(); if (n) return eachIf(S, i => { i.poe = true; }); if (!w) return INC; const m = ['auto', 'never'].find(x => x.startsWith(w)); if (!m) return { caret: 0 }; return eachIf(S, i => { i.poe = m === 'auto'; }); }, { rest: 1, sub: [['auto', 'Automatically detect and power inline devices'], ['never', 'Never apply inline power']], only: SWT }),
  C_('spanning-tree portfast', () => '', { rest: 1, only: SWT }), C_('exit', S => { S.mode = 'conf'; S.ifs = []; return ''; }),
];
const PERM = [['ip', 'Any Internet Protocol'], ['tcp', 'Transmission Control Protocol'], ['udp', 'User Datagram Protocol'], ['icmp', 'Internet Control Message Protocol']], ACT = [['transmit', 'transmit packet'], ['drop', 'drop packet'], ['set-dscp-transmit', 'set dscp and send it']];
const quitCfg = S => { S.mode = 'priv'; S.ifs = []; emit(S.L, S.rn, `${stamp(S.L)}: %SYS-5-CONFIG_I: Configured from console by alternant on console`); return ''; };
const CMD = {
  exec: [...COMMON, C_('enable', S => { S.mode = 'priv'; return ''; }), C_('exit', () => '')],
  priv: [...COMMON, C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('exit', S => { S.mode = 'exec'; return ''; }), C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('clear counters', S => { S.pending = v => { if (v && !/^y/i.test(v)) return ''; const d = R(S); for (const k of Object.keys(d.ifs)) { d.att[k + '|in'] = S.L.t; d.att[k + '|out'] = S.L.t; } emit(S.L, S.rn, `${stamp(S.L)}: %CLEAR-5-COUNTERS: Clear counter on all interfaces by alternant on console`); return ''; }; return { ask: 'Clear "show interface" counters on all interfaces [confirm]' }; }, { rest: 1, ph: IFPH }),
    C_('write', S => { save(S); return 'Building configuration...\n[OK]'; }), C_('copy running-config startup-config', S => { S.pending = () => { save(S); return 'Building configuration...\n[OK]'; }; return { ask: 'Destination filename [startup-config]? ' }; }), C_('write memory', S => { save(S); return 'Building configuration...\n[OK]'; })],
  conf: [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = R(S).sw ? 'Switch' : 'Router'; return ''; } if (!a[0]) return INC; R(S).host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('interface', (S, a, n) => cfgInterface(S, a, n), { rest: 1, ph: IFPH }), C_('interface range', (S, a) => cfgRange(S, a), { rest: 1, ph: '<interface>-<n>', only: SWT }), C_('vlan', (S, a, n) => cfgVlan(S, a, n), { rest: 1, ph: '<1-4094>', only: SWT }), C_('lldp run', (S, a, n) => { R(S).lldp = !n; return ''; }, { only: SWT }),
    C_('ip dhcp pool', (S, a, n) => { const d = R(S); if (!a[0]) return INC; if (n) { delete d.pools[a[0]]; return ''; } d.pools[a[0]] = d.pools[a[0]] || {}; S.ctx = a[0]; S.mode = 'dhcp'; return ''; }, { rest: 1, ph: 'WORD', only: RTR }), C_('ip dhcp excluded-address', (S, a) => a[0] ? ip2n(a[0]) == null ? { caret: 0 } : '' : INC, { rest: 1, ph: 'A.B.C.D', only: RTR }),
    C_('class-map', (S, a, n) => cfgClassMap(S, a, n), { rest: 1, ph: 'WORD', sub: [['match-any', HELP['match-any']], ['match-all', HELP['match-all']]] }), C_('policy-map', (S, a, n) => cfgPolicyMap(S, a, n), { rest: 1, ph: 'WORD' }), C_('ip access-list', (S, a, n) => cfgAclName(S, a, n), { rest: 1, sub: [['extended', 'Extended Access List']] }),
    C_('ip sla', (S, a, n) => cfgSla(S, a, n), { rest: 1, ph: '<1-2147483647>', only: RTR }), C_('ip sla schedule', (S, a, n) => cfgSlaSched(S, a, n), { rest: 1, ph: '<1-2147483647>', only: RTR }), C_('ip sla responder', (S, a, n) => { R(S).responder = !n; return ''; }, { only: RTR }), C_('end', quitCfg), C_('exit', quitCfg),
  ],
  if: IFCMD, ifr: IFCMD, sub: IFCMD,
  vlan: [C_('name', (S, a, n) => { const d = R(S); if (!a[0] && !n) return INC; if (a[1]) return { caret: 1 }; const o = !n && Object.entries(d.vlans).find(([v, x]) => x === a[0] && !S.ctx.includes(+v)); if (o) return `%VLAN Name already in use by VLAN ${o[0]}`; S.ctx.forEach(v => { d.vlans[v] = n ? 'VLAN' + String(v).padStart(4, '0') : a[0]; }); return ''; }, { rest: 1, ph: 'WORD' }), C_('exit', S => { S.mode = 'conf'; return ''; })],
  dhcp: [C_('network', (S, a) => { const n = ip2n(a[0] || ''), l = a[1] ? /^\/\d+$/.test(a[1]) ? +a[1].slice(1) : mask2len(a[1]) : 24; if (n == null || l == null) return a.length ? { caret: n == null ? 0 : 1 } : INC; Object.assign(POOL(S), { net: n2ip((n & len2mask(l)) >>> 0), len: l }); return ''; }, { rest: 1, ph: 'A.B.C.D' }), C_('default-router', (S, a, n) => { if (n) { delete POOL(S).gw; return ''; } if (!a[0]) return INC; if (ip2n(a[0]) == null) return { caret: 0 }; POOL(S).gw = a[0]; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
    C_('option', (S, a) => { if (a.length < 3) return INC; if (num(a[0], 0, 254) == null) return { caret: 0 }; if (!/^(ascii|ip)$/i.test(a[1])) return { caret: 1 }; if (a[0] === '66') POOL(S).opt66 = a[2]; return ''; }, { rest: 1, ph: '<0-254>' }), C_('dns-server', () => '', { rest: 1, ph: 'A.B.C.D' }), C_('lease', () => '', { rest: 1, ph: '<0-365>' }), C_('exit', S => { S.mode = 'conf'; return ''; })],
  cmap: [C_('match dscp', (S, a, n) => matchDscp(S, a, n), { rest: 1, ph: '<0-63>' }), C_('match ip dscp', (S, a, n) => matchDscp(S, a, n), { rest: 1, ph: '<0-63>' }), C_('match access-group name', (S, a, n) => a[0] ? cmapCrit(S, n, { t: 'acl', v: a[0] }) : INC, { rest: 1, ph: 'WORD' }), C_('match any', (S, a, n) => cmapCrit(S, n, { t: 'any', v: [] })), C_('exit', S => { S.mode = 'conf'; return ''; })],
  pmap: [C_('class', (S, a, n) => cfgPolClass(S, a, n), { rest: 1, ph: 'WORD', sub: [['class-default', 'System default class matching otherwise unclassified packets']] }), C_('exit', S => { S.mode = 'conf'; return ''; })],
  pmapc: [
    C_('priority', (S, a, n) => cfgPriority(S, a, n), { rest: 1, ph: '<8-10000000>', sub: [['percent', '% of total bandwidth']], only: RTR }), C_('bandwidth', (S, a, n) => cfgBandwidth(S, a, n), { rest: 1, ph: '<8-10000000>', sub: [['percent', '% of total Bandwidth'], ['remaining', 'percent/ratio of the remaining bandwidth']], only: RTR }), C_('fair-queue', (S, a, n) => { const c = PC(S); if (c) c.fq = !n; return ''; }, { only: RTR }),
    C_('queue-limit', (S, a, n) => { const c = PC(S); if (!c) return ''; if (n) { c.ql = null; return ''; } const v = num(a[0], 1, 32768); if (v == null) return a[0] ? { caret: 0 } : INC; c.ql = v; return ''; }, { rest: 1, ph: '<1-32768>', only: RTR }), C_('police', (S, a, n) => cfgPolice(S, a, n), { rest: 1, ph: '<8000-10000000000>', sub: [['cir', 'Committed information rate']] }),
    C_('set', (S, a, n) => cfgSet(S, a, n), { rest: 1, sub: [['dscp', 'Set DSCP in IP(v4) and IPv6 packets']] }), C_('shape', (S, a, n) => cfgShape(S, a, n), { rest: 1, sub: [['average', 'configure token bucket: CIR (bps)']], only: RTR }), C_('service-policy', (S, a, n) => cfgChild(S, a, n), { rest: 1, ph: 'WORD', only: RTR }), C_('exit', S => { S.mode = 'pmap'; return ''; })],
  police: [C_('conform-action', (S, a, n) => cfgPolAct(S, a, n, 'conform'), { rest: 1, sub: ACT }), C_('exceed-action', (S, a, n) => cfgPolAct(S, a, n, 'exceed'), { rest: 1, sub: ACT }), C_('exit', S => { S.mode = 'pmapc'; return ''; })],
  acl: [C_('permit', (S, a) => aclAdd(S, S.ctx, ['permit', ...a]), { rest: 1, sub: PERM }), C_('deny', (S, a) => aclAdd(S, S.ctx, ['deny', ...a]), { rest: 1, sub: PERM }), C_('remark', (S, a) => aclAdd(S, S.ctx, ['remark', ...a]), { rest: 1, ph: 'LINE' }), C_('exit', S => { S.mode = 'conf'; return ''; })],
  sla: [C_('udp-jitter', (S, a, n) => cfgSlaOp(S, a, n, 'udp-jitter'), { rest: 1, ph: 'A.B.C.D <1-65535> [codec g711alaw]' }), C_('icmp-echo', (S, a, n) => cfgSlaOp(S, a, n, 'icmp-echo'), { rest: 1, ph: 'A.B.C.D' }), C_('exit', S => { S.mode = 'conf'; return ''; })],
  slaj: [C_('tos', (S, a, n) => cfgSlaSet(S, a, n, 'tos', 0, 255, 0), { rest: 1, ph: '<0-255>' }), C_('frequency', (S, a, n) => cfgSlaSet(S, a, n, 'freq', 1, 604800, 60), { rest: 1, ph: '<1-604800>' }), C_('threshold', (S, a, n) => cfgSlaSet(S, a, n, 'thr', 0, 2147483647, 5000), { rest: 1, ph: '<0-2147483647>' }), C_('timeout', (S, a, n) => cfgSlaSet(S, a, n, 'to', 0, 604800000, 5000), { rest: 1, ph: '<0-604800000>' }), C_('exit', S => { S.mode = 'conf'; return ''; })],
};
CMD.slae = CMD.slaj;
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
  if (mode === 'acl' && /^\d+$/.test(toks[0])) {
    const seq = +toks[0]; const acl = R(S).acls[S.ctx];
    if (neg) { const k = acl.rules.findIndex(r => r.seq === seq); if (k >= 0) acl.rules.splice(k, 1); compute(L); return { out: '' }; }
    if (!toks[1]) return { out: INC };
    let o = aclAdd(S, S.ctx, toks.slice(1), seq); if (o && o.caret != null) o = caret(S, cmd, o.caret + 1).replace(/\n$/, ''); compute(L); return { out: o || '' };
  }
  if (mode === 'acl' && neg && /^(permit|deny)$/i.test(toks[0])) { const acl = R(S).acls[S.ctx]; const r = parseAce(toks); if (r.r) { const k = acl.rules.findIndex(x => !x.remark && aceText(x) === aceText(r.r)); if (k >= 0) acl.rules.splice(k, 1); } compute(L); return { out: '' }; }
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
  if (isCfg(from) || /^(clear|copy|write)/.test(res.c.w[0])) { compute(L); }
  return { out: o, ask };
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
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest && prev.length === w.length) {
      (c.sub || []).forEach(([s, dsc]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, dsc); });
      // noms existants (class-map, policy-map, ACL) proposés en contexte
      const d = R(S); const key = w.join(' ');
      const names = /^(class|show class-map)$/.test(key) ? Object.keys(d.cmaps) : /^(policy-map|service-policy|show policy-map)$/.test(key) ? Object.keys(d.pmaps) : /^(show ip access-lists|show access-lists|match access-group name|ip access-list extended)$/.test(key) ? Object.keys(d.acls) : [];
      names.forEach(nm => { if (nm.toLowerCase().startsWith(part)) opts.set(nm, ''); });
      if (c.ph && !part) opts.set(c.ph, '');
    } else if (c.rest && prev.length > w.length) {
      const d = R(S); const key = w.join(' ');
      if ((key === 'service-policy' && prev.length === w.length + 1)) {
        const pool = Object.keys(d.pmaps);
        pool.forEach(nm => { if (nm.toLowerCase().startsWith(part)) opts.set(nm, ''); });
      }
    }
    if (prev.length === w.length && !part && !c.ph) opts.set('<cr>', '');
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

// ---------------------------------------------------------------- explication en français d'un refus d'IOS
const MODEN = { priv: '# (tape enable)', conf: '(config)# (tape configure terminal)', if: '(config-if)# (choisis d\'abord une interface)', sub: '(config-subif)# (entre d\'abord dans une sous-interface)', vlan: '(config-vlan)# (tape d\'abord vlan et son numéro)', dhcp: '(dhcp-config)#', cmap: '(config-cmap)# (entre d\'abord dans une class-map)', pmap: '(config-pmap)# (entre d\'abord dans une policy-map)', pmapc: '(config-pmap-c)# (choisis d\'abord une classe avec class)', acl: '(config-ext-nacl)#', sla: '(config-ip-sla)# (tape d\'abord ip sla 1)', slaj: '(config-ip-sla-jitter)#' };
const LUES = [[/^% Ambiguous/m, 'plusieurs commandes commencent ainsi. Tape quelques lettres de plus, ou « ? » juste après le mot.'], [/Incomplete/, 'il manque la suite. Remets la commande, ajoute une espace puis « ? » : IOS montre ce qu\'il attend.'], [/overlaps/, 'une autre interface a déjà une adresse dans ce réseau.'], [/only allowed if that/, 'donne d\'abord son VLAN à la sous-interface : encapsulation dot1Q et le numéro.'],
  [/Creating vlan/, 'ce n\'est pas une erreur : le VLAN n\'existait pas, le switch vient de le créer sans nom. Donne-lui un nom avec vlan, puis name.'], [/class map \S+ not configured/, 'cette classe n\'existe pas encore. Crée-la avec class-map, ou corrige son nom : majuscules et minuscules comptent.'], [/policy map \S+ not configured/i, 'cette politique n\'existe pas encore, ou son nom est mal écrit.'],
  [/already attached/, 'un port n\'accepte qu\'une politique par sens. Retire l\'ancienne d\'abord : no service-policy output et son nom.'], [/queueing actions/, 'une file d\'attente ne se règle qu\'en sortie. À l\'entrée, on étiquette (set) ou on limite (police).'], [/requested bandwidth/, 'tu réserves plus de débit que le port n\'en a. Baisse la réservation.'], [/mutually exclusive/, 'une classe est prioritaire, ou elle a une part garantie. Pas les deux.'], [/already running/, 'une sonde planifiée ne se modifie plus. Efface-la avec no ip sla et son numéro, puis recommence.'], [/being used/, 'cet élément sert encore ailleurs. Détache-le d\'abord.'], [/Duplicate/, 'cette ligne existe déjà.'], [/does not exist$/m, 'crée d\'abord la sonde avec ip sla et son numéro.'], [/LLDP is not enabled/, 'le switch n\'écoute pas les appareils qui se présentent. En configuration : lldp run.']];
function iosAide(S, line, out, mode0) {
  for (const [re, t] of LUES) if (re.test(out) && out.length < 400) return aide(t); if (!/Invalid input/.test(out)) return '';
  const t = tokenize(line.replace(/^\s*(do|no)\s+/i, '')); if (/^(ipconfig|tracert|asterisk|pjsip|iperf3|cat|nano|ls)$/i.test(t[0] || '')) return aide('cette commande ne s\'utilise pas sur un équipement Cisco. Regarde les autres onglets.');
  if (/\/\d+$/.test(line) && /ip address|network/i.test(line)) return aide('IOS n\'accepte pas la forme /24 ici : écris le masque en quatre nombres, 255.255.255.0.');
  const here = [mode0, 'conf', PARENT[mode0]], k = ['priv', 'conf', 'if', 'vlan', 'cmap', 'pmap', 'pmapc', 'sla', 'slaj', 'dhcp', 'acl'].find(x => !(isCfg(mode0) && here.includes(x)) && x !== mode0 && !(x === 'if' && ['ifr', 'sub'].includes(mode0)) && resolveCmd(S, CMD[x], t).c);
  if (k) return aide(isCfg(mode0) && k === 'priv' ? 'cette commande s\'utilise hors du mode configuration. Tape end, ou mets do devant.' : `cette commande existe, mais à l'étage ${MODEN[k]}.`);
  return aide('le signe ^ montre l\'endroit où IOS ne comprend plus. Vérifie l\'orthographe, ou tape « ? » à cet endroit.');
}
Q.sig = (L, d) => SH.run(L, d).split('\n').filter(l => !/^(Building|Current conf|! Last|$)/.test(l)).join('\n');
Q.api.saved = (L, ...n) => n.every(x => { const d = L.D[x]; return d.saved === Q.sig(L, d); });
Q.boot = (L, n, cfg) => { const S = iosSession(L, n); S.mode = 'conf'; for (const l of String(cfg).split('\n')) { const t = l.trim(); if (!t || t === '!') continue; const r = iosExec(S, l, true); if (/Invalid|Incomplete|not configured|Ambiguous/.test(r.out)) throw new Error(`${n} : ${l} : ${r.out}`); } };
Q.iosExec = iosExec;

// ================================================================ shell Debian 13 : sondes et serveur de téléphonie
const home = d => d.user === 'root' ? '/root' : '/home/' + d.user;
const PJ = Q.PJ, EXT = Q.EXT, LOG = '/var/log/asterisk/messages.log';
// s/avant/après/ : le séparateur est le caractère qui suit s ; \/ et \& sont des caractères ordinaires
function sSub(t) { if (!/^s[\/#|,]/.test(t)) return null; const d = t[1], p = ['']; for (let i = 2; i < t.length; i++) { if (t[i] === '\\' && i + 1 < t.length) { p[p.length - 1] += t[i + 1] === d ? d : t[i] + t[i + 1]; i++; } else if (t[i] === d) p.push(''); else p[p.length - 1] += t[i]; } return p.length === 3 && /^g?$/.test(p[2]) ? [t, p[0], p[1].replace(/\$/g, '$$$$').replace(/\\&|&/g, m => m === '&' ? '$&' : '&'), p[2]] : null; }
const CONFS = { '/etc/asterisk/rtp.conf': '; ports UDP qui transportent la voix\n[general]\nrtpstart=10000\nrtpend=20000\n', '/etc/os-release': 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nID=debian\n' };
function lex(line) {
  const t = []; let i = 0, cur = null; const push = () => { if (cur !== null) { t.push({ w: cur }); cur = null; } };
  while (i < line.length) {
    const c = line[i]; if (/\s/.test(c)) { push(); i++; continue; }
    if (c === "'" || c === '"') { const j = line.indexOf(c, i + 1); if (j < 0) return { err: `unexpected EOF while looking for matching \`${c}'` }; cur = (cur || '') + line.slice(i + 1, j); i = j + 1; continue; }
    if (c === '\\' && i + 1 < line.length) { cur = (cur || '') + line[i + 1]; i += 2; continue; } if (c === '#' && cur === null) break;
    const m = line.slice(i).match(/^(&&|\|\||<<|>>|[;|>])/); if (m) { push(); t.push({ op: m[1] }); i += m[1].length; continue; } cur = (cur || '') + c; i++;
  }
  push(); return { t };
}
const abs = (S, f) => { const d = S.L.D[S.rn]; let p = f === '~' ? home(d) : f.startsWith('~/') ? home(d) + f.slice(1) : f.startsWith('/') ? f : S.cwd + '/' + f; const o = []; for (const x of p.split('/')) if (x === '..') o.pop(); else if (x && x !== '.') o.push(x); return '/' + o.join('/'); };
// journal d'Asterisk : ce qu'il reproche aux fichiers, puis les téléphones refusés
function logTxt(L) {
  const h = L.D['srv-ipbx'], o = ['[Mar  6 07:02:14] NOTICE[812]: loader.c: 233 modules will be loaded.', '[Mar  6 07:02:15] NOTICE[812]: Asterisk Ready.']; for (const b of h.run.bad || []) o.push(`[Mar  6 ${hms(L)}] ERROR[1127]: config.c: ${b}`);
  for (const n of Object.keys(L.P)) { const s = Q.regState(L, n), t = L.P[n]; if (!s.log) continue; o.push(s.log === 'aor' ? `[Mar  6 ${hms(L)}] WARNING[1131]: res_pjsip_registrar.c: AOR '${(h.run.ep[n] || {}).aors || ''}' not found for endpoint '${n}' (${s.ip}:5060)` : `[Mar  6 ${hms(L)}] NOTICE[1131]: res_pjsip/pjsip_distributor.c: Request 'REGISTER' from '"${t.qui}" <sip:${n}@10.10.20.40>' failed for '${s.ip}:5060' (callid: 7f${n}c1@${s.ip}) - ${s.log}`); }
  return o.join('\n') + '\n';
}
function readF(S, p) { const d = S.L.D[S.rn]; if (d.fs[p] != null) return d.fs[p]; if (S.rn === 'srv-ipbx') { if (p === LOG) { ev(S.L, 'log', {}); return logTxt(S.L); } if (CONFS[p]) return CONFS[p]; } return p === '/etc/os-release' ? CONFS[p] : null; }
const DIRS = ['/', '/etc', '/etc/asterisk', '/var', '/var/log', '/var/log/asterisk', '/root', '/home', '/tmp'];
function writeF(S, p, v) { const d = S.L.D[S.rn], dir = p.replace(/\/[^/]*$/, '') || '/'; if (!DIRS.includes(dir) && dir !== home(d)) return 'No such file or directory'; if (d.user !== 'root' && dir !== home(d) && dir !== '/tmp') return 'Permission denied'; if (DIRS.includes(p)) return 'Is a directory'; d.fs[p] = v.length > 60000 ? v.slice(0, 60000) : v; ev(S.L, 'write', { f: p }); return ''; }

// ---------------------------------------------------------------- ping, mtr, iperf3, tcpdump
const f2 = (x, d = 2) => x.toFixed(d), HN = () => Object.fromEntries(Object.entries(HOSTS).map(([k, v]) => [k, v.ip]));
const resolveH = n => ip2n(n) != null ? n : HN()[String(n).replace(/\.aurora\.local$/, '')] || null;
const tosP = v => { const s = String(v == null ? '' : v).toLowerCase(), n = /^0x[0-9a-f]+$/.test(s) ? parseInt(s, 16) : /^\d+$/.test(s) ? +s : null; return n != null && n <= 255 ? n : null; };
// cible d'une mesure : machine, téléphone ou routeur ; renvoie { ip, site, sw, port }
function target(L, ip) {
  const h = Object.values(HOSTS).find(x => x.ip === ip); if (h) return h; const n = Object.keys(L.P).find(t => Q.telState(L, t).ip === ip); if (n) return { ip, site: L.D[L.P[n].sw].site, sw: L.P[n].sw, port: L.P[n].port };
  for (const r of Object.keys(RT)) if (Object.values(L.D[r].ifs).some(i => i.ip && i.ip.split('/')[0] === ip && !i.shut)) return { ip, site: RT[r].site }; const O = { '10.10.20.11': 'siege', '10.10.20.30': 'siege', '10.10.20.80': 'siege', '10.10.40.11': 'stade', '10.10.40.30': 'stade' }; return O[ip] ? { ip, site: O[ip] } : null;
}
function cmdPing(S, a) {
  const L = S.L, h = L.D[S.rn]; let c = null, tos = 0, size = 56, dst = null;
  for (let k = 0; k < a.length; k++) { const w = a[k]; if (w === '-c') { c = +a[++k]; if (!(c > 0)) return { err: `ping: invalid argument: '${a[k]}'` }; } else if (w === '-Q') { tos = tosP(a[++k]); if (tos == null) return { err: `ping: bad TOS value: ${a[k]}` }; } else if (w === '-s') size = +a[++k] || 56; else if (/^-[iWw]$/.test(w)) k++; else if (/^-[qn4]$/.test(w)) continue; else if (w.startsWith('-')) return { err: `ping: invalid option -- '${w.replace(/^-+/, '')}'\n\nUsage\n  ping [options] <destination>` }; else dst = w; }
  if (!dst) return { err: 'ping: usage error: Destination address required' }; const ip = resolveH(dst); if (!ip) return { err: `ping: ${dst}: Name or service not known` };
  const n = Math.min(c || 4, 100), t = target(L, ip), out = [`PING ${dst} (${ip}) ${size}(${size + 28}) bytes of data.`]; let rtt = .4, j = .1, loss = t ? 0 : 1; const far = t && t.site !== h.site;
  if (far) { const p = Q.rtProbe(L, h, t, tos >> 2, { proto: 'icmp' }); rtt = p.rtt; j = p.j; loss = p.loss; }
  const ts = [], show = n <= 10; for (let k = 1; k <= n; k++) { if (loss && ((k * 617 + 233) % 1000) / 1000 < loss) continue; const x = Math.max(.2, rtt + j * Math.sin(k * 2.3 + L.seq) * 1.1); ts.push(x); if (show || k <= 4 || k > n - 2) out.push(`${size + 8} bytes from ${ip}: icmp_seq=${k} ttl=${far ? 62 : 64} time=${x < 10 ? f2(x) : f2(x, 1)} ms`); else if (k === 5) out.push('[Simulation] lignes suivantes abrégées'); }
  const av = ts.reduce((s, x) => s + x, 0) / (ts.length || 1), md = Math.sqrt(ts.reduce((s, x) => s + (x - av) ** 2, 0) / (ts.length || 1)), lp = (n - ts.length) / n * 100;
  out.push('', `--- ${dst} ping statistics ---`, `${n} packets transmitted, ${ts.length} received, ${lp % 1 ? f2(lp, 4).replace(/0+$/, '') : lp}% packet loss, time ${(n - 1) * 1001}ms`); if (ts.length) out.push(`rtt min/avg/max/mdev = ${f2(Math.min(...ts), 3)}/${f2(av, 3)}/${f2(Math.max(...ts), 3)}/${f2(md, 3)} ms`);
  ev(L, 'ping', { h: S.rn, ip, tos, n, rtt: av, loss: lp, far, ok: ts.length > 0 }); return { out: out.join('\n') + (ts.length ? '' : aide('aucune réponse. L\'adresse n\'existe pas, la machine est éteinte, ou le chemin est coupé.')) };
}
function cmdMtr(S, a) {
  const L = S.L, h = L.D[S.rn]; let cnt = 10, dst = null; for (let k = 0; k < a.length; k++) { if (/^-\w*c$/.test(a[k])) cnt = +a[++k] || 10; else if (!a[k].startsWith('-')) dst = a[k]; } if (!dst) return { err: 'mtr: No destination host provided' };
  const ip = resolveH(dst); if (!ip) return { err: `mtr: Failed to resolve host: ${dst}: Name or service not known` }; const t = target(L, ip), far = t && t.site !== h.site, p = far ? Q.rtProbe(L, h, t, 0, { proto: 'icmp' }) : { rtt: .5, j: .1, loss: t ? 0 : 1 };
  const row = (i, n, l, v, j) => `  ${i}.|-- ${n.padEnd(26)}${f2(l * 100, 1).padStart(5)}%${String(cnt).padStart(6)}${f2(v + j * .3, 1).padStart(7)}${f2(v, 1).padStart(6)}${f2(Math.max(.1, v - j), 1).padStart(6)}${f2(v + j * 1.8, 1).padStart(6)}${f2(j * .6 + .1, 1).padStart(6)}`, rl = Math.round(p.loss * cnt) / cnt;
  ev(L, 'mtr', { h: S.rn, ip }); return { out: [`Start: 2028-03-06T${hms(L)}+0100`, `HOST: ${h.host.padEnd(26)}Loss%   Snt   Last   Avg  Best  Wrst StDev`, row(1, h.gw, 0, .4, .1), ...(far ? [row(2, h.site === 'siege' ? '10.10.251.2' : '10.10.251.1', rl, p.rtt - .3, p.j), row(3, ip, rl, p.rtt, p.j)] : [row(2, ip, rl, p.rtt, p.j)])].join('\n') };
}
function cmdIperf(S, a) {
  const L = S.L, h = L.D[S.rn], o = { c: null, u: false, b: null, t: 10, tos: 0, P: 1, R: false, l: null }, rate = s => { const m = String(s || '').match(/^(\d+(?:\.\d+)?)([KMG]?)$/i); return m ? Math.round(+m[1] * { '': 1, k: 1e3, m: 1e6, g: 1e9 }[m[2].toLowerCase()]) : null; };
  for (let k = 0; k < a.length; k++) { const w = a[k]; if (w === '-c') o.c = a[++k]; else if (w === '-u') o.u = true; else if (w === '-R') o.R = true; else if (w === '-b') { o.b = rate(a[++k]); if (o.b == null) return { err: 'iperf3: parameter error - unable to parse bitrate' }; } else if (w === '-t') { o.t = +a[++k]; if (!(o.t > 0 && o.t <= 86400)) return { err: 'iperf3: parameter error - test duration valid values are between 0 and 86400 seconds' }; }
    else if (w === '-S') { o.tos = tosP(a[++k]); if (o.tos == null) return { err: 'iperf3: parameter error - bad TOS value (must be between 0 and 255 inclusive)' }; } else if (w === '--dscp') { const n = dscpParse(a[++k]); if (n == null) return { err: 'iperf3: parameter error - bad DSCP value (must be between 0 and 63 inclusive, or a valid symbolic value)' }; o.tos = n << 2; } else if (w === '-P') o.P = Math.max(1, Math.min(32, +a[++k] || 1)); else if (w === '-l') o.l = +a[++k] || null; else if (w === '-i' || w === '-p') k++; else if (w === '-s') return { out: '-----------------------------------------------------------\nServer listening on 5201 (test #1)\n-----------------------------------------------------------\n^Ciperf3: interrupt - the server has terminated' }; else return { err: `iperf3: unrecognized option '${w}'\nUsage: iperf3 [-s|-c host] [options]\nTry 'iperf3 --help' for more information.` }; }
  if (!o.c) return { err: 'iperf3: parameter error - must either be a client (-c) or server (-s)' }; const ip = resolveH(o.c); if (!ip) return { err: `iperf3: error - unable to send control message - port may not be available, the other side may have stopped running, etc.: Name or service not known` };
  const srvN = Object.keys(HOSTS).find(n => HOSTS[n].ip === ip), srv = srvN && L.D[srvN]; if (!srv || !srv.iperfSrv || srv === h) return { err: 'iperf3: error - unable to connect to server - server may have stopped running or use a different port, firewall issue, etc.: Connection refused' };
  const snd = o.R ? srv : h, dir = snd.site === 'siege' ? 'rt-siege' : 'rt-stade', dst = o.R ? h : srv, id = 'IP3';
  L.F[id] = { id, n: 'iperf3', app: 'probe', dir, proto: o.u ? 'udp' : 'tcp', src: snd.ip, sp: 43122, dst: dst.ip, dp: 5201, dscp: o.tos >> 2, ing: snd.sw ? 'GigabitEthernet0/0/1.40' : 'GigabitEthernet0/0/2', sw: snd.sw, ports: snd.sw ? [snd.port, snd.port] : null, el: !o.u, nf: o.P, cap: null, kbps: o.u ? (o.b || 1e6) / 1000 : 0 };
  compute(L); const f = L.c.fl[id]; delete L.F[id]; compute(L); const bw = x => x >= 1e6 ? f2(x / 1e6, x >= 1e7 ? 1 : 2) + ' Mbits/sec' : Math.round(x / 1e3) + ' Kbits/sec', MB = x => x >= 1048576 ? f2(x / 1048576, 2) + ' MBytes' : Math.round(x / 1024) + ' KBytes', T = Math.min(o.t, 10), iv = (x, y) => `[  5]   ${f2(x)}-${f2(y).padEnd(5)} sec  `;
  const out = [`Connecting to host ${o.c}, port 5201`, ...(o.R ? [`Reverse mode, remote host ${o.c} is sending`] : []), `[  5] local ${h.ip} port 43122 connected to ${ip} port 5201`], sep = '- - - - - - - - - - - - - - - - - - - - - - - - -';
  if (o.u) { const r = o.b || 1e6, len = o.l || 1448, tot = Math.round(r / 8 / len * o.t), lost = Math.round(tot * f.loss); out.push('[ ID] Interval           Transfer     Bitrate         Total Datagrams'); for (let s = 0; s < T; s++) out.push(`${iv(s, s + 1)}${MB(r / 8).padStart(11)}  ${bw(r).padStart(14)}  ${Math.round(r / 8 / len)}  `);
    out.push(sep, '[ ID] Interval           Transfer     Bitrate         Jitter    Lost/Total Datagrams', `${iv(0, o.t)}${MB(r / 8 * o.t).padStart(11)}  ${bw(r).padStart(14)}  0.000 ms  0/${tot} (0%)  sender`, `${iv(0, o.t + .04)}${MB(r / 8 * o.t * (1 - f.loss)).padStart(11)}  ${bw(r * (1 - f.loss)).padStart(14)}  ${f2(Math.max(.04, f.j), 3)} ms  ${lost}/${tot} (${lost ? f2(lost / tot * 100, 1).replace('.0', '') : 0}%)  receiver`, '', 'iperf Done.'); }
  else { const v = f.thr * 1000; out.push('[ ID] Interval           Transfer     Bitrate         Retr  Cwnd'); for (let s = 0; s < T; s++) out.push(`${iv(s, s + 1)}${MB(v / 8).padStart(11)}  ${bw(v * (1 + .04 * Math.sin(s + L.seq))).padStart(14)}  ${String(Math.round(v / 8 / 1448 * f.loss * (s % 3 ? .7 : 1.6))).padStart(4)}   ${f2(Math.max(14.1, v / 8 * (2 * prop + f.q) / 1000 / 1024), 1)} KBytes       `); out.push(sep, '[ ID] Interval           Transfer     Bitrate         Retr', `${iv(0, o.t)}${MB(v / 8 * o.t).padStart(11)}  ${bw(v).padStart(14)}  ${String(Math.round(v / 8 / 1448 * f.loss * o.t)).padStart(4)}             sender`, `${iv(0, o.t + .04)}${MB(v / 8 * o.t * .99).padStart(11)}  ${bw(v * .99).padStart(14)}                  receiver`, '', 'iperf Done.'); }
  ev(L, 'iperf', { h: S.rn, udp: o.u, tos: o.tos, dWan: f.dWan, j: f.j, loss: f.loss, thr: o.u ? (o.b || 1e6) * (1 - f.loss) : f.thr * 1000, rev: o.R }); return { out: out.join('\n') };
}
function cmdTcpdump(S, a, root) {
  const L = S.L, h = L.D[S.rn]; let n = 6, v = false, ifc = 'ens18'; const flt = []; for (let k = 0; k < a.length; k++) { const w = a[k]; if (w === '-c') { n = Math.min(40, +a[++k]); if (!(n > 0)) return { err: 'tcpdump: invalid packet count ' + a[k] }; } else if (w === '-i') ifc = a[++k]; else if (/^-[a-z]+$/i.test(w)) { if (w.includes('v')) v = true; } else flt.push(w); }
  if (!['ens18', 'any'].includes(ifc)) return { err: `tcpdump: ${ifc}: No such device exists` }; if (!root) return { err: `tcpdump: ${ifc}: You don't have permission to perform this capture on that device\n(socket: Operation not permitted)` };
  const q = flt.join(' '), po = (q.match(/port (\d+)/) || [])[1], ho = (q.match(/host (\S+)/) || [])[1], pr = (q.match(/\b(udp|tcp)\b/) || [])[1], not = /not port/.test(q);
  const fl = Object.values(L.F).filter(f => (f.src === h.ip || f.dst === h.ip) && (!pr || f.proto === pr) && (!ho || f.src === ho || f.dst === ho) && (!po || (f.sp === +po || f.dp === +po) !== not)); const out = [`tcpdump: ${v ? '' : 'verbose output suppressed, use -v[v]... for full protocol decode\n'}listening on ${ifc}, link-type EN10MB (Ethernet), snapshot length 262144 bytes`];
  for (let k = 0; k < n && fl.length; k++) { const f = fl[k % fl.length], c = L.c.fl[f.id], me = f.src === h.ip, d = me ? c.d0 : c.dWan, ts = `${hms(L)}.${String(120000 + k * 9973).slice(0, 6)}`, len = f.app === 'voix' ? 200 : f.app === 'sig' ? 540 : 1500, e = `${f.src}.${f.sp} > ${f.dst}.${f.dp}: `, b = f.app === 'sig' ? `SIP, length: ${len - 28}` : f.proto === 'udp' ? `UDP, length ${len - 28}` : `Flags [.], seq ${1 + k * 1448}:${1449 + k * 1448}, ack 1, win 501, length 1448`; if (v) out.push(`${ts} IP (tos 0x${(d << 2).toString(16)}, ttl ${me ? 64 : 62}, id ${51234 + k}, offset 0, flags [DF], proto ${f.proto === 'tcp' ? 'TCP (6)' : 'UDP (17)'}, length ${len})`, `    ${e}${b}`); else out.push(`${ts} IP ${e}${b}`); }
  out.push(fl.length ? `${n} packets captured` : '^C\n0 packets captured', `${fl.length ? n + 3 : 0} packets received by filter`, '0 packets dropped by kernel'); ev(L, 'tcpdump', { h: S.rn, v, n: fl.length, voix: fl.some(f => f.app === 'voix'), ef: fl.some(f => f.app === 'voix' && f.src === h.ip && L.c.fl[f.id].d0 === 46) }); return { out: out.join('\n') + (fl.length ? '' : aide('aucun paquet ne correspond à ce filtre. Essaie sans filtre, puis resserre.')) };
}

// ---------------------------------------------------------------- Asterisk : commandes de sa console
const hx = n => (parseInt(n, 10) * 2654435761 >>> 0).toString(16).padStart(8, '0') + 'a1';
const inUse = (L, n) => { const f = L.P[n] && L.F[L.P[n].sw === 'sw-stade' ? 'V2' : 'V1']; const k = L.P[n] ? L.P[n].port : 99; return !!f && k <= Math.min(6, f.calls) && Q.regState(L, n).reg; };
const pairs = L => { const o = []; for (let k = 1; k <= 6; k++) if (inUse(L, '210' + k) && inUse(L, '214' + k)) o.push(['210' + k, '214' + k]); return o; };
const ctc = (L, n) => { const s = Q.regState(L, n); return `  Contact:  ${(n + '/sip:' + n + '@' + s.ip + ':5060').padEnd(46)} ${hx(n)} Avail  ${f2(L.D[L.P[n].sw].site === 'stade' ? 8.6 + (L.c.fl.V2 ? L.c.fl.V2.q + (L.c.fl.V1 || { q: 0 }).q : 0) : 1.2, 3).padStart(12)}`; };
function epBlock(L, n) {
  const h = L.D['srv-ipbx'], e = h.run.ep[n], reg = L.P[n] && Q.regState(L, n).reg, use = inUse(L, n), tr = Object.keys(h.run.tr)[0]; return [` Endpoint:  ${(n + (e.callerid ? '/' + ((e.callerid.match(/<([^>]+)>/) || [])[1] || n) : '')).padEnd(52)} ${(reg ? use ? 'In use' : 'Not in use' : 'Unavailable').padEnd(13)} ${use ? 1 : 0} of inf`,
    ...(e.auth ? [`     InAuth:  ${e.auth}/${(h.run.auth[e.auth] || {}).username || ''}`] : []), ...(e.aors ? [`        Aor:  ${e.aors.padEnd(50)} ${(h.run.aor[e.aors] || {}).max_contacts || 0}`] : []), ...(reg ? ['    ' + ctc(L, n)] : []), ...(tr ? [`  Transport:  ${tr.padEnd(25)} udp      0  ${String(((v => /^\d+$/.test(v) ? +v : (dscpParse(v) || 0) << 2)(h.run.tr[tr].tos || '0'))).padStart(5)}  0.0.0.0:5060`] : []), ''];
}
const EPH = [' Endpoint:  <Endpoint/CID.....................................>  <State.....>  <Channels.>', '    I/OAuth:  <AuthId/UserName...........................................................>', '        Aor:  <Aor............................................>  <MaxContact>', '      Contact:  <Aor/ContactUri..........................> <Hash....> <Status> <RTT(ms)..>', '  Transport:  <TransportId........>  <Type>  <cos>  <tos>  <BindAddress..................>', '==========================================================================================', ''];
function statsTxt(L) {
  const p = pairs(L), up = 240 + Math.floor(L.t), t = `${two(Math.floor(up / 3600))}:${two(Math.floor(up / 60) % 60)}:${two(up % 60)}`, V1 = L.c.fl.V1, V2 = L.c.fl.V2, cel = (l, j) => { const c = up * 50, x = Math.round(c * l); return `${String(c - x).padStart(6)} ${String(x).padStart(7)} ${String(Math.round(l * 100)).padStart(4)} ${f2(j / 1000, 3).padStart(7)}`; }, o = ['', '                                             ...........Receive........... .........Transmit..........', ' BridgeId ChannelId ........ UpTime.. Codec.   Count    Lost Pct  Jitter   Count    Lost Pct  Jitter RTT....', ' ===========================================================================================================', ''];
  p.forEach(([a, b], k) => { const br = hx(a).slice(0, 8), id = (n, x) => (n + '-000000' + (0x20 + 2 * k + x).toString(16)).padEnd(18); o.push(` ${br} ${id(a, 0)} ${t} alaw   ${cel(0, .4)}  ${cel(0, .5)}   0.002`, ` ${br} ${id(b, 1)} ${t} alaw   ${cel(V2.loss, V2.j)}  ${cel(V1.loss, V1.j)}   ${f2((8 + V1.q + V2.q) / 1000, 3)}`); });
  ev(L, 'stats', { mos: Math.min(V1 ? V1.mos : 5, V2 ? V2.mos : 5), loss: Math.max(V1 ? V1.loss : 0, V2 ? V2.loss : 0), n: p.length }); return p.length ? o.concat(['', `Objects found: ${p.length * 2}`, '']).join('\n') : 'No objects found.\n';
}
const AST = [
  ['pjsip show endpoints', 'List PJSIP Endpoints', L => { const l = Object.keys(L.D['srv-ipbx'].run.ep).sort(); ev(L, 'ast', { c: 'endpoints' }); return ['', ...EPH, ...l.flatMap(n => epBlock(L, n)), '', `Objects found: ${l.length}`, ''].join('\n'); }],
  ['pjsip show endpoint', 'Show PJSIP Endpoint', (L, a) => { const h = L.D['srv-ipbx'], n = a[0]; if (!n) return 'No object specified.'; const e = h.run.ep[n]; if (!e) return `Unable to find object ${n}.\n`; ev(L, 'ast', { c: 'endpoint', n }); const p = { allow: '(alaw)', auth: e.auth || '', aors: e.aors || '', callerid: e.callerid || '<unknown>', context: e.context || 'default', direct_media: e.direct_media === 'no' ? 'false' : 'true', max_audio_streams: '1', rtp_symmetric: 'false', tos_audio: String(/^\d+$/.test(e.tos_audio || '') ? e.tos_audio : (dscpParse(e.tos_audio) || 0) << 2), transport: e.transport || '' }; p.allow = `(${String(e.allow || 'ulaw|alaw').replace(/,/g, '|')})`; return ['', ...EPH, ...epBlock(L, n), '', ' ParameterName                      : ParameterValue', ' =========================================================', ...Object.entries(p).map(([k, v]) => ` ${k.padEnd(34)} : ${v}`), ''].join('\n'); }],
  ['pjsip show contacts', 'List PJSIP Contacts', L => { const l = Object.keys(L.P).filter(n => Q.regState(L, n).reg); ev(L, 'ast', { c: 'contacts' }); return l.length ? ['', '  Contact:  <Aor/ContactUri..............................> <Hash....> <Status> <RTT(ms)..>', '==========================================================================================', '', ...l.map(n => ctc(L, n)), '', `Objects found: ${l.length}`, ''].join('\n') : 'No objects found.\n'; }],
  ['pjsip show transports', 'List PJSIP Transports', L => { const h = L.D['srv-ipbx'], l = Object.entries(h.run.tr); return ['', 'Transport:  <TransportId........>  <Type>  <cos>  <tos>  <BindAddress....................>', '==========================================================================================', '', ...l.map(([n, t]) => `Transport:  ${n.padEnd(25)} ${(t.protocol || 'udp').padEnd(3)}      0  ${String(/^\d+$/.test(t.tos || '') ? t.tos : (dscpParse(t.tos) || 0) << 2).padStart(5)}  ${t.bind || ''}`), '', `Objects found: ${l.length}`, ''].join('\n'); }],
  ['pjsip show channelstats', 'List PJSIP Channel Statistics', L => statsTxt(L)],
  ['pjsip reload', 'Reload res_pjsip', L => { const b = Q.reloadPj(L); ev(L, 'reload', { k: 'pjsip' }); compute(L); return `Module 'res_pjsip.so' reloaded successfully.\nModule 'res_pjsip_authenticator_digest.so' reloaded successfully.\nModule 'res_pjsip_endpoint_identifier_ip.so' reloaded successfully.${b.length ? '\n' + b.map(x => `[Mar  6 ${hms(L)}] ERROR[1127]: config.c: ${x}`).join('\n') + aide('Asterisk a lu le fichier, mais une ligne lui pose problème. Le numéro de ligne est dans le message.') : ''}`; }],
  ['module reload res_pjsip.so', 'Reload a module', L => { Q.reloadPj(L); compute(L); return 'Module \'res_pjsip.so\' reloaded successfully.'; }],
  ['dialplan reload', 'Reload extensions and *only* extensions', L => { Q.reloadExt(L); ev(L, 'reload', { k: 'dialplan' }); return 'Dialplan reloaded.'; }],
  ['core reload', 'Global reload', L => { Q.reloadPj(L); Q.reloadExt(L); compute(L); return ''; }],
  ['dialplan show', 'Show dialplan', (L, a) => { const c = L.D['srv-ipbx'].run.ctx, w = a[0] && a[0].includes('@') ? a[0].split('@') : [null, a[0]], l = Object.keys(c).filter(n => !w[1] || n === w[1]); if (!l.length) return `There is no existence of '${w[1]}' context`; let ne = 0, np = 0; const o = []; for (const n of l) { o.push(`[ Context '${n}' created by 'pbx_config' ]`); for (const x of c[n]) { if (w[0] && w[0] !== x.num) continue; ne++; x.app.forEach((ap, k) => { np++; o.push(`  ${(k ? '' : `'${x.num}' =>`).padEnd(16)}${k + 1}. ${ap.padEnd(44)} [extensions.conf:${x.line[k]}]`); }); } o.push(''); } o.push(`-= ${ne} extension${ne > 1 ? 's' : ''} (${np} priorities) in ${l.length} context${l.length > 1 ? 's' : ''}. =-`); ev(L, 'ast', { c: 'dialplan' }); return o.join('\n'); }],
  ['core show channels', 'Display information on channels', L => { const p = pairs(L), o = ['Channel              Location             State   Application(Data)             ']; p.forEach(([a, b], k) => { const x = (0x20 + 2 * k).toString(16), y = (0x21 + 2 * k).toString(16); o.push(`PJSIP/${b}-000000${y}  ${('(None)').padEnd(20)} Up      AppDial((Outgoing Line))      `, `PJSIP/${a}-000000${x}  ${(b + '@interne:1').padEnd(20)} Up      Dial(PJSIP/${b},20)           `); }); return o.concat([`${p.length * 2} active channels`, `${p.length} active call${p.length > 1 ? 's' : ''}`, `${214 + L.seq} calls processed`]).join('\n'); }],
  ['core show version', 'Display version info', () => 'Asterisk 22.8.2 built by root @ srv-ipbx on a x86_64 running Linux on 2028-02-21 09:14:02 UTC'], ['core show uptime', 'Show uptime information', L => `System uptime: 6 hours, 59 minutes, ${Math.floor(46 + L.t) % 60} seconds\nLast reload: 6 hours, 59 minutes, ${Math.floor(46 + L.t) % 60} seconds`],
  ['channel originate', 'Originate a call', (L, a) => { // channel originate PJSIP/2101 extension 200@interne
    const m = String(a[0] || '').match(/^PJSIP\/(\w+)$/i); if (!m || a[1] !== 'extension' || !a[2]) return 'Usage: channel originate <tech/data> extension [exten@][context]\n  Originates a call, and connects the called channel to the given extension.'; const n = m[1], [num2, cx] = a[2].split('@'), ctx = cx || 'default', st = L.P[n] ? Q.regState(L, n) : { reg: false };
    if (!st.reg) { ev(L, 'appel', { de: n, num: num2, ok: false }); return `[Mar  6 ${hms(L)}] ERROR[2210]: chan_pjsip.c: Unable to create PJSIP channel - endpoint '${n}' was not found or has no contact` + aide(`le poste ${n} n'est pas enregistré : il ne peut pas sonner.`); }
    const d = Q.dial(L, ctx, num2); if (!d) { ev(L, 'appel', { de: n, num: num2, ok: false }); return `[Mar  6 ${hms(L)}] NOTICE[2210]: pbx.c: No such extension/context ${num2}@${ctx} while calling PJSIP/${n}` + aide('ce numéro n\'existe pas dans ce contexte. Relis extensions.conf, puis dialplan reload.'); }
    const ok = d.filter(x => L.P[x] && Q.regState(L, x).reg), ko = d.filter(x => !ok.includes(x)); ev(L, 'appel', { de: n, num: num2, ok: ok.length > 0, sonne: ok }); return `[Simulation] Le poste ${n} décroche et appelle le ${num2}. ${ok.length ? `Sonne${ok.length > 1 ? 'nt' : ''} : ${ok.map(x => `${x} (${L.P[x].qui})`).join(', ')}.` : 'Personne ne sonne.'}${ko.length ? ` Muet${ko.length > 1 ? 's' : ''} : ${ko.join(', ')}, pas enregistré${ko.length > 1 ? 's' : ''}.` : ''}`; }],
];
function astCmd(L, line) {
  const t = line.trim().split(/\s+/); if (!line.trim()) return ''; if (/^(help|\?)$/.test(t[0])) return AST.map(([c, d]) => c.padStart(34) + '  ' + d).join('\n'); let b = null;
  for (const c of AST) { const w = c[0].split(' '); if (t.length >= w.length && w.every((x, i) => i === w.length - 1 ? x === t[i] : x.startsWith(t[i]) && t[i].length > 1) && (!b || w.length > b[0].split(' ').length)) b = c; }
  return b ? b[2](L, t.slice(b[0].split(' ').length)) : `No such command '${line.trim()}' (type 'core show help ${t[0]}' for other possible commands)` + aide('tape help pour voir les commandes reproduites ici.');
}

// ---------------------------------------------------------------- commandes du shell
const HELPTXT = d => `Outils reproduits sur ${d.name} (Debian 13) :
  ping -c 20 machine            aller-retour : délai, pertes. -Q 0xb8 : avec l'étiquette de la voix
  mtr -rwc 10 machine           la même mesure, routeur par routeur
  iperf3 -c sonde-stade -u -b 90K --dscp ef    faux appel : gigue et pertes (-R : dans l'autre sens)
  ${d.user === 'root' ? '' : 'sudo '}tcpdump -i ens18 -n -v -c 6 udp    lire l'étiquette (tos) de chaque paquet
  cat, less, head, tail, grep, ls, cp, diff, nano, ip a, hostname, whoami, history, clear${d.name === 'srv-ipbx' ? `
  asterisk -rx "pjsip show endpoints"           une commande d'Asterisk
  asterisk -rvvv                sa console ; exit pour en sortir
  systemctl status asterisk     état du service` : ''}`;
function run(S, argv, inp) {
  const L = S.L, d = L.D[S.rn]; let root = d.user === 'root'; if (argv[0] === 'sudo') { argv = argv.slice(1); if (d.user !== 'root') root = true; if (!argv.length) return { err: 'usage: sudo -h | -K | -k | -V' }; }
  const [c, ...a] = argv, fs = a.filter(x => !x.startsWith('-')), get = l => { if (!l.length) return { t: inp || '' }; let t = ''; for (const f of l) { const p = abs(S, f), v = readF(S, p); if (v == null) return { err: `${c}: ${c === 'head' || c === 'tail' ? `cannot open '${f}' for reading` : f}: ${DIRS.includes(p) ? 'Is a directory' : 'No such file or directory'}` }; t += v; } return { t }; }, cut = t => t.replace(/\n$/, '');
  switch (c) {
    case undefined: return { out: '' }; case 'help': return { out: HELPTXT(d) }; case 'clear': return { clear: true }; case 'hostname': return { out: d.host }; case 'whoami': return { out: root ? 'root' : d.user }; case 'pwd': return { out: S.cwd }; case 'echo': return { out: a.join(' ') }; case 'date': return { out: `lun. 06 mars 2028 ${hms(L)} CET` };
    case 'uname': return { out: a.length ? `Linux ${d.host} 6.12.69+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian x86_64 GNU/Linux` : 'Linux' }; case 'history': return { out: d.hist.map((l, i) => `${String(i + 1).padStart(5)}  ${l}`).join('\n') }; case 'exit': case 'logout': return { out: 'logout' };
    case 'cd': { const p = abs(S, a[0] || '~'); if (!DIRS.includes(p) && p !== home(d)) return { err: `bash: cd: ${a[0]}: No such file or directory` }; S.cwd = p; return { out: '' }; }
    case 'ls': { const p = abs(S, fs[0] || '.'), f = Object.keys(d.fs).concat(S.rn === 'srv-ipbx' ? [LOG, '/etc/asterisk/rtp.conf'] : []), l = f.filter(x => x.replace(/\/[^/]*$/, '') === p).map(x => x.split('/').pop()).sort(); if (!DIRS.includes(p) && p !== home(d)) return f.includes(p) ? { out: fs[0] } : { err: `ls: cannot access '${fs[0]}': No such file or directory` }; return { out: a.some(x => /^-\w*l/.test(x)) ? [`total ${l.length * 4}`, ...l.map(n => `-rw-r----- 1 asterisk asterisk ${String((readF(S, p + '/' + n) || '').length).padStart(6)} Mar  6 08:12 ${n}`)].join('\n') : l.join('  ') }; }
    case 'cat': case 'less': { const g = get(fs); return g.err ? g : { out: cut(g.t) }; }
    case 'head': case 'tail': { const m = a.join(' ').match(/-n\s*(\d+)|-(\d+)/), n = m ? +(m[1] || m[2]) : 10, g = get(fs.filter(x => !(m && x === m[1]))); if (g.err) return g; const l = cut(g.t).split('\n'); return { out: (c === 'head' ? l.slice(0, n) : l.slice(-n)).join('\n') }; }
    case 'grep': { if (!fs.length) return { err: 'Usage: grep [OPTION]... PATTERNS [FILE]...' }; const iA = a.indexOf('-A'), ctx = iA >= 0 ? +a[iA + 1] || 0 : 0, fl = a.filter(x => /^-[a-z]/.test(x)).join(''); if (iA >= 0) { a.splice(iA, 2); fs.splice(0, fs.length, ...a.filter(x => !x.startsWith('-'))); } let re; try { re = new RegExp(fs[0].replace(/\\\|/g, '|').replace(/^\[(\d+)\]$/, '\\[$1\\]'), /i/.test(fl) ? 'i' : ''); } catch (e) { return { err: 'grep: Invalid regular expression' }; } const g = get(fs.slice(1)); if (g.err) return g; const l = cut(g.t).split('\n'), o = []; l.forEach((x, i) => { if (re.test(x) !== /v/.test(fl)) for (let k = i; k <= Math.min(l.length - 1, i + ctx); k++) if (!o.includes(k)) o.push(k); }); return { out: /c/.test(fl) ? String(o.length) : o.map(k => (/n/.test(fl) ? k + 1 + ':' : '') + l[k]).join('\n') }; }
    case 'wc': return { out: String(cut(inp || (get(fs).t || '')).split('\n').length) };
    case 'cp': { if (fs.length < 2) return { err: `cp: missing ${fs.length ? 'destination ' : ''}file operand${fs.length ? ` after '${fs[0]}'` : ''}` }; const v = readF(S, abs(S, fs[0])); if (v == null) return { err: `cp: cannot stat '${fs[0]}': No such file or directory` }; let q = abs(S, fs[1]); if (DIRS.includes(q) || q === home(d)) q += '/' + fs[0].split('/').pop(); const e = writeF(S, q, v); return e ? { err: `cp: cannot create regular file '${fs[1]}': ${e}` } : { out: '' }; }
    case 'diff': { const x = get([fs[0] || '']), y = get([fs[1] || '']); if (x.err || y.err) return { err: x.err || y.err }; const A = cut(x.t).split('\n'), B = cut(y.t).split('\n'); return { out: [...A.filter(l => !B.includes(l)).map(l => '< ' + l), ...B.filter(l => !A.includes(l)).map(l => '> ' + l)].join('\n') }; }
    case 'tee': { const f = fs[0]; if (!f) return { out: inp || '' }; const p = abs(S, f), v = (a.includes('-a') ? readF(S, p) || '' : '') + (inp || '') + (inp && !inp.endsWith('\n') ? '\n' : ''), e = writeF(S, p, v); return e ? { err: `tee: ${f}: ${e}` } : { out: cut(inp || '') }; }
    case 'sed': { if (!a.includes('-i') || fs.length < 2) return { err: '[Simulation] seule la forme sed -i \'s/avant/après/\' fichier est reproduite. Pour modifier un fichier, nano est plus simple.' }; const p = abs(S, fs[1]), v = readF(S, p); if (v == null) return { err: `sed: can't read ${fs[1]}: No such file or directory` }; const s = sSub(fs[0]), ap = fs[0].match(/^\/(.*?)\/a\s*(.*)$/), de = fs[0].match(/^\/(.*?)\/d$/); if (!s && !ap && !de) return { err: `sed: -e expression #1, char ${fs[0].length}: unknown command: \`${fs[0][0]}'` }; const re = new RegExp((s || ap || de)[1]), l = cut(v).split('\n'), o = de ? l.filter(x => !re.test(x)) : l.flatMap(x => s ? [x.replace(s[3] ? new RegExp(s[1], 'g') : re, s[2])] : re.test(x) ? [x, ap[2]] : [x]), e = writeF(S, p, o.join('\n') + '\n'); return e ? { err: `sed: couldn't open file ${fs[1]}: ${e}` } : { out: '' }; }
    case 'nano': case 'vi': case 'vim': return { err: c === 'nano' && a.length ? '[Simulation] nano s\'ouvre dans la mission. Ici, passe par la commande proposée.' : '[Simulation] dans ce cours, on modifie un fichier avec nano, suivi de son nom.' };
    case 'ip': { const o = (a.find(x => !x.startsWith('-')) || '')[0]; if (o === 'a') return { out: a.includes('-br') ? `lo               UNKNOWN        127.0.0.1/8 \nens18            UP             ${d.ip}/${d.len} ` : `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    inet 127.0.0.1/8 scope host lo\n2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    inet ${d.ip}/${d.len} scope global ens18` }; if (o === 'r') return { out: `default via ${d.gw} dev ens18 proto static ` }; return { err: 'Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }' }; }
    case 'ping': return cmdPing(S, a); case 'mtr': return cmdMtr(S, a); case 'iperf3': return cmdIperf(S, a); case 'tcpdump': return cmdTcpdump(S, a, root);
    case 'ss': return { out: 'State  Recv-Q Send-Q Local Address:Port  Peer Address:Port\n' + (S.rn === 'srv-ipbx' && !d.stopped ? 'UNCONN 0      0            0.0.0.0:5060       0.0.0.0:*    \n' : '') + (d.iperfSrv ? 'LISTEN 0      4096               *:5201             *:*    \n' : '') + 'LISTEN 0      128          0.0.0.0:22         0.0.0.0:*    ' };
    case 'systemctl': { if (S.rn !== 'srv-ipbx' || !/^asterisk(\.service)?$/.test(fs[1] || '')) return { err: `Unit ${fs[1] || ''}.service could not be found.` }; const v = fs[0]; if (v === 'is-active') return { out: d.stopped ? 'inactive' : 'active' }; if (v === 'status') return { out: `${d.stopped ? '○' : '●'} asterisk.service - Asterisk PBX\n     Loaded: loaded (/etc/systemd/system/asterisk.service; enabled; preset: enabled)\n     Active: ${d.stopped ? 'inactive (dead)' : 'active (running) since Mon 2028-03-06 07:02:12 CET; 7h ago'}\n${d.stopped ? '' : '   Main PID: 812 (asterisk)\n     CGroup: /system.slice/asterisk.service\n             └─812 /usr/sbin/asterisk -f -U asterisk -G asterisk'}` }; if (['restart', 'start', 'reload'].includes(v)) { d.stopped = false; Q.reloadPj(L); Q.reloadExt(L); compute(L); return { out: '' }; } if (v === 'stop') { d.stopped = true; compute(L); return { out: '' }; } return { err: `Unknown command verb '${v}'.` }; }
    case 'asterisk': { if (S.rn !== 'srv-ipbx') return { err: 'bash: asterisk: command not found' }; if (d.stopped) return { err: 'Unable to connect to remote asterisk (does /var/run/asterisk/asterisk.ctl exist?)' }; const i = a.findIndex(x => /^-\w*x$/.test(x)); if (i >= 0) return { out: astCmd(L, a.slice(i + 1).join(' ')) }; if (a.some(x => /^-\w*r/.test(x))) { S.ast = true; return { out: `Asterisk 22.8.2, Copyright (C) 1999 - 2025, Sangoma Technologies Corporation and others.\nCreated by Mark Spencer <markster@digium.com>\nAsterisk comes with ABSOLUTELY NO WARRANTY; type 'core show warranty' for details.\n=========================================================================\nConnected to Asterisk 22.8.2 currently running on ${d.host} (pid = 812)` }; } return { err: 'Asterisk already running on /var/run/asterisk/asterisk.ctl.  Use \'asterisk -r\' to connect.' }; }
    default: return { err: `bash: ${c}: command not found` };
  }
}
const LAIDE = [[/^bash: (enable|configure|show|write|conf|interface): command/m, 'cette commande s\'utilise sur un équipement Cisco. Change d\'onglet.'], [/^bash: (pjsip|dialplan|core|channel): command/m, 'c\'est une commande d\'Asterisk. Ouvre sa console avec asterisk -rvvv, ou écris asterisk -rx "pjsip show endpoints".'], [/command not found/, 'ce mot n\'est pas une commande. Vérifie l\'orthographe, ou tape help.'], [/Operation not permitted/, 'capturer des paquets demande les droits d\'administration : ajoute sudo devant.'], [/Permission denied/, 'ton compte n\'a pas le droit d\'écrire ici.'], [/No such file/, 'ce fichier n\'existe pas. ls montre le contenu d\'un dossier.'], [/Connection refused/, 'aucun serveur iperf3 n\'écoute à cette adresse. Il tourne sur sonde-stade.'], [/Name or service not known/, 'ce nom est inconnu. Les machines à mesurer : sonde-siege, sonde-stade, srv-ipbx.'], [/unexpected EOF/, 'un guillemet est ouvert et jamais refermé.']];
function shExec(S, line) {
  const L = S.L, d = L.D[S.rn]; L.seq++; L.t += 2;
  if (S.here) { if (line.trim() !== S.here.end) { S.here.txt += line + '\n'; return { out: '' }; } const h = S.here; S.here = null; return pipeRun(S, h.seg, h.txt); }
  if (S.ast) { const t = line.trim(); if (/^(exit|quit)$/.test(t)) { S.ast = false; return { out: 'Asterisk cleanly ending (0).\nExecuting last minute cleanups' }; } return { out: astCmd(L, t) }; }
  if (line.trim()) { d.hist.push(line.trim()); if (d.hist.length > 60) d.hist.shift(); } const x = lex(line); if (x.err) return { out: 'bash: ' + x.err + aide(LAIDE[LAIDE.length - 1][1]) };
  const h = x.t.findIndex(t => t.op === '<<'); if (h >= 0) { const end = x.t[h + 1]; if (!end || !end.w) return { out: 'bash: syntax error near unexpected token `newline\'' }; S.here = { end: end.w, txt: '', seg: x.t.slice(0, h).concat(x.t.slice(h + 2)) }; return { out: '' }; }
  return pipeRun(S, x.t, null);
}
function pipeRun(S, toks, inp) {
  const outs = []; let seq = [[]]; for (const t of toks) { if (t.op === ';' || t.op === '&&' || t.op === '||') seq.push([]); else seq[seq.length - 1].push(t); } let clear = false, fail = false;
  for (const s of seq) {
    if (fail) break; let cmds = [[]], red = null; for (let k = 0; k < s.length; k++) { const t = s[k]; if (t.op === '|') cmds.push([]); else if (t.op === '>' || t.op === '>>') { red = { a: t.op === '>>', f: (s[++k] || {}).w }; } else cmds[cmds.length - 1].push(t.w); }
    let cur = inp, last = ''; for (const c of cmds) { const r = run(S, c, cur); if (r.clear) clear = true; if (r.err) { outs.push(r.err); fail = true; cur = ''; last = ''; } else { cur = r.out || ''; last = cur; } }
    if (red && !fail) { if (!red.f) { outs.push('bash: syntax error near unexpected token `newline\''); continue; } const p = abs(S, red.f), body = cmds.length === 1 && cmds[0][0] === 'cat' && cmds[0].length === 1 && inp != null ? inp : last + (last && !last.endsWith('\n') ? '\n' : ''), e = writeF(S, p, (red.a ? readF(S, p) || '' : '') + body); if (e) outs.push(`bash: ${red.f}: ${e}`); } else if (last) outs.push(last);
  }
  let o = outs.join('\n'); if (!/\[Aide\]/.test(o) && fail) { const m = LAIDE.find(([re]) => re.test(o)); if (m) o += aide(m[1]); } return { out: o, clear };
}
const WORDS = ['help', 'clear', 'cat', 'less', 'head', 'tail', 'grep', 'ls', 'cp', 'diff', 'nano', 'ping', 'mtr', 'iperf3', 'tcpdump', 'sudo', 'asterisk', 'systemctl', 'hostname', 'whoami', 'history', 'ip', 'exit'];
function shComplete(S, line) {
  const t = line.split(/\s+/), last = t[t.length - 1]; if (!last) return null; if (S.ast) { const m = [...new Set(AST.map(c => c[0].split(' ')).filter(w => t.slice(0, -1).every((x, i) => w[i] === x)).map(w => w[t.length - 1]).filter(w => w && w.startsWith(last)))]; return m.length === 1 ? line.slice(0, line.length - last.length) + m[0] + ' ' : null; }
  const d = S.L.D[S.rn], first = t.length === 1 || (t.length === 2 && t[0] === 'sudo'); let pool = first ? WORDS : Object.keys(HOSTS).concat(Object.keys(d.fs), S.rn === 'srv-ipbx' ? [LOG, '/etc/asterisk/'] : []); if (!first && !last.startsWith('/') && S.cwd !== '/') pool = pool.concat(Object.keys(d.fs).filter(f => f.startsWith(S.cwd + '/')).map(f => f.slice(S.cwd.length + 1)));
  const m = pool.filter(x => x.startsWith(last)); return m.length === 1 ? line.slice(0, line.length - last.length) + m[0] + ' ' : null;
}

// ================================================================ schéma du réseau : deux sites, une liaison, la voix mesurée
const POS = { 'srv-ipbx': [64, 62], 'sonde-siege': [64, 190], 'rt-siege': [196, 62], 'sw-etage1': [196, 178], 'rt-stade': [564, 62], 'sw-stade': [564, 178], 'sonde-stade': [696, 190] };
const COL = [['voix', 'v', 'voix et sonnerie'], ['video', 'e', 'écran géant'], ['metier', 'm', 'billetterie'], ['autre', 'a', 'fichiers'], ['bkp', 'b', 'copies']];
const rate = b => b >= 1e9 ? b / 1e9 + ' Gbit/s' : Math.round(b / 1e6) + ' Mbit/s', fr = (x, d) => x.toFixed(d).replace('.', ',');
const capOf = L => Math.min(L.wan.cir, L.D['rt-siege'].ifs[wanOf('rt-siege')].speed * 1000);
const mosCl = m => m >= 4 ? 'ok' : m >= 3.6 ? 'mid' : 'ko';
function dirRow(L, rn, y) {
  const s = rn === 'rt-siege', v = L.c.fl[s ? 'V1' : 'V2'], cap = capOf(L), X0 = 266, W = 228; let x = X0, o = `<text x="${X0}" y="${y}" class="btq-dt">${s ? 'siège → stade' : 'stade → siège'}</text>`;
  if (v) o += `<text x="${X0 + W}" y="${y}" class="btq-mos ${mosCl(v.mos)}">MOS ${fr(v.mos, 1)}</text>`; o += `<rect x="${X0}" y="${y + 6}" width="${W}" height="10" rx="3" class="btq-bar"/>`;
  for (const [k, c] of COL) { const w = Object.values(L.c.fl).filter(f => f.dir === rn && (f.app === k || (k === 'voix' && f.app === 'sig'))).reduce((t, f) => t + f.thr, 0) * 1000 / cap * W; if (w < .4) continue; const ww = Math.min(w, X0 + W - x); o += `<rect x="${x.toFixed(1)}" y="${y + 6}" width="${Math.max(1.5, ww).toFixed(1)}" height="10" class="btq-f ${c}"/>`; x += ww; }
  if (v) o += `<text x="${X0}" y="${y + 29}" class="btq-ds">attente ${fr(v.q, 0)} ms, gigue ${fr(v.j, 0)} ms, pertes ${fr(v.loss * 100, 1)} %</text>`; return o;
}
function drawTopo(svg, lab, L, sel, RTS, esc) {
  RTS = RTS || G.ROUTER_SVG; esc = esc || (s => s); if (!L.c) compute(L); if (svg.setAttribute) svg.setAttribute('viewBox', '0 0 760 316'); const terms = lab.routers || {}, cut = L.c.eg['rt-siege'].node.down, blo = ['rt-siege', 'rt-stade'].some(r => L.c.eg[r].prov.bloat), bad = ['V1', 'V2'].some(f => L.c.fl[f] && L.c.fl[f].mos < 3.6); let s = '';
  const ln = (a, b, c = '') => { const [x1, y1] = POS[a] || a, [x2, y2] = POS[b] || b; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="btq-lk ${c}"/>`; };
  ln('rt-siege', 'rt-stade', cut ? 'off' : blo || bad ? 'hot' : 'on'); ln('srv-ipbx', 'rt-siege'); ln('sonde-siege', 'rt-siege'); ln('rt-siege', 'sw-etage1'); ln('rt-stade', 'sw-stade'); ln('sw-stade', 'sonde-stade');
  s += `<rect x="306" y="46" width="148" height="32" rx="16" class="btq-op"/><text x="380" y="67" class="btq-ct">${cut ? 'liaison coupée' : 'liaison : ' + rate(capOf(L))}</text>`; const rows = ['rt-siege', 'rt-stade'].filter(r => Object.values(L.F).some(f => f.dir === r));
  if (rows.length && !cut) { s += `<rect x="254" y="92" width="252" height="${rows.length * 48 + 12}" rx="9" class="btq-pan"/>`; rows.forEach((r, i) => { s += dirRow(L, r, 112 + i * 48); }); } if (blo) s += `<text x="380" y="36" class="btq-warn">file pleine chez l'opérateur</text>`;
  for (const sw of Object.keys(SW)) {
    const [x, y] = POS[sw], tel = Object.keys(L.P).filter(n => L.P[n].sw === sw), nb = tel.length, w = Math.min(30, 250 / nb); s += `<text x="${x}" y="312" class="btq-ds mid">téléphones : ${tel.filter(n => Q.regState(L, n).reg).length} sur ${nb} enregistrés</text>`;
    tel.forEach((n, k) => { const px = x + (k - (nb - 1) / 2) * w, st = Q.regState(L, n), c = !st.on || !st.ip ? 'off' : !st.reg ? 'ko' : st.voix ? 'ok' : 'mid', t = `${n}, ${L.P[n].qui} : ${st.reg ? 'enregistré' : st.why}${st.vlan ? ', VLAN ' + st.vlan : ''}`; s += `<line x1="${x + (k - (nb - 1) / 2) * 8}" y1="${y + 13}" x2="${px}" y2="262" class="btq-lk fin"/><g class="btq-tel ${c}"><title>${esc(t)}</title><rect x="${px - 11}" y="262" width="22" height="20" rx="4"/><path d="M${px - 6} 268h12M${px - 6} 272h12M${px - 6} 276h7"/></g><text x="${px}" y="295" class="btq-tn">${n}</text>`; });
  }
  for (const [n, [x, y]] of Object.entries(POS)) {
    const d = L.D[n], isw = d.kind === 'ios' && !!d.sw, at = terms[n] ? ` data-r="${n}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${n}"` : '', rt = d.kind === 'ios' && !isw, sub = isw ? `VLAN ${SW[n].voix} : ${tab110(L, n)}` : rt ? (d.ifs[wanOf(n)].sp.out ? esc(d.ifs[wanOf(n)].sp.out) : 'file unique') : d.ip, dy = rt ? 36 : 31, w = Math.max(n.length * 7.6, sub.length * 6.4) + 8;
    s += `<g class="tnode ${sel === n ? 'sel' : ''} ${at ? '' : 'btq-fixe'}"${at}><circle cx="${x}" cy="${y + 4}" r="34" fill="transparent"/><rect x="${x - w / 2}" y="${y + dy - 12}" width="${w}" height="28" rx="4" class="btq-tbg"/>${rt ? RTS(x, y, 22, '') : `<g class="btq-dv"><rect x="${x - (isw ? 32 : 17)}" y="${y - 13}" width="${isw ? 64 : 34}" height="26" rx="5"/><path d="${isw ? `M${x - 18} ${y - 4}h36M${x + 18} ${y + 4}h-36` : n === 'srv-ipbx' ? `M${x - 8} ${y - 5}h16M${x - 8} ${y + 1}h16M${x - 8} ${y + 7}h6` : `M${x - 9} ${y + 4}l5-8 5 6 7-9`}"/></g>`}<text x="${x}" y="${y + dy}" class="tnm sm">${n}</text><text x="${x}" y="${y + dy + 13}" class="trid">${sub}</text></g>`;
  }
  svg.innerHTML = s;
}
const tab110 = (L, sw) => { const d = L.D[sw], h = SW[sw]; const n = Object.keys(L.P).filter(t => L.P[t].sw === sw && Q.telState(L, t).vlan === h.voix).length; return n ? `${n} poste${n > 1 ? 's' : ''}` : 'vide'; };
const legend = '<span class="btq-lg ok">téléphone dans son VLAN voix</span><span class="btq-lg mid">téléphone dans le VLAN des postes</span><span class="btq-lg ko">compte refusé</span><span class="btq-lg v">voix</span><span class="btq-lg m">billetterie</span><span class="btq-lg a">fichiers</span><span class="btq-lg b">copies</span><span class="btq-lg e">écran géant</span>';

// ================================================================ adaptateur de l'application
function session(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; const d = L.D[rn]; return d.kind === 'ios' ? iosSession(L, rn) : { L, rn, kind: 'sh', cwd: home(d), noHelpKey: true, here: null, ast: false }; }
function prompt(S) { if (S.kind === 'ios') return iosPrompt(S); const d = S.L.D[S.rn]; if (S.here) return '> '; if (S.ast) return `${d.host}*CLI> `; return `${d.user}@${d.host}:${S.cwd === home(d) ? '~' : S.cwd}${d.user === 'root' ? '#' : '$'} `; }
function exec(S, l) { if (S.kind !== 'ios') return shExec(S, String(l)); const m = S.mode, r = iosExec(S, String(l)); if (r.out) r.out += iosAide(S, String(l), r.out, m); return r; }
function classify(t) {
  if (/^\[Aide\]/.test(t)) return 'btq-aide'; if (/^\[Simulation\]/.test(t)) return 'btq-simu'; if (/^(bash: |ping: |iperf3: |tcpdump: ens|grep: |cat: |No such command)|\b(ERROR|WARNING)\[|- (No matching|Failed to)/.test(t)) return 'err'; if (/^\*Mar  6 .*%/.test(t)) return 'log';
  if (/^iperf Done|MOS score: 4\.[0-9]|Success rate is 100/.test(t)) return 'okk'; if (/MOS score: [1-3]/.test(t)) return 'err'; return null;
}
function tabInfo(L, rn) {
  const d = L.D[rn]; if (d.kind !== 'ios') { if (rn !== 'srv-ipbx') return { ok: true, label: 'sonde ' + d.ip }; const n = Object.keys(L.P).filter(t => Q.regState(L, t).reg).length, a = Object.keys(L.P).length; return { ok: n === a, label: `${n} postes sur ${a}` }; }
  if (d.sw) { const t = Object.keys(L.P).filter(x => L.P[x].sw === rn), v = t.filter(x => Q.telState(L, x).voix).length; return { ok: v === t.length, label: `VLAN voix : ${v} sur ${t.length}` }; } const v = L.c.fl[rn === 'rt-siege' ? 'V1' : 'V2'], p = d.ifs[wanOf(d)].sp.out; return { ok: v ? v.mos >= 4 : true, label: (p || 'file unique') + (v ? ', MOS ' + fr(v.mos, 1) : '') };
}
const E = { createLab: Q.createLab, snapshot: Q.snapshot, restore: Q.restore, tick: Q.tick, api: Q.api, session, prompt, exec, complete: (S, l) => S.kind === 'ios' ? iosComplete(S, l) : shComplete(S, l), help: (S, l) => S.kind === 'ios' ? iosHelp(S, l) : '', classify, tabInfo, legend, drawTopo, writeText: (S, f, v) => { const e = writeF(S, abs(S, f), v && !v.endsWith('\n') ? v + '\n' : v); if (e) throw new Error(`Error writing ${f}: ${e}`); } };
Q.E = G.ENGINE = E; Q.astCmd = astCmd; Q.capOf = capOf; Q.mosCl = mosCl; // références du cours : l'application efface G.ENGINE après le chargement
if (typeof module !== 'undefined') module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);

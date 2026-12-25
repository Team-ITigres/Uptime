/* Uptime — cours CCICAMPUS : interpréteur IOS XE 17.9 (modes, abréviations, aide « ? », erreurs) et adaptateur window.ENGINE.
   Le modèle et les sorties « show » viennent de sim.js (G.CCAM) ; ici on analyse les commandes, on modifie la
   configuration, et on dessine la topologie avec l'état calculé par le spanning tree. */
(function (G) {
'use strict';
const X = G.CCAM;
if (!X) throw new Error('CCICAMPUS : sim.js doit être chargé avant engine.js');
const { HW, compute, emit, mkPort, ev, ip2n, n2ip, lenOf, isMask, sameNet, parseVlans, fmtVlans, ALLV, normIf, longIf, PK, protoOf, bidPrio, pad4, ERRC, R, INV, INC, C_, SHOWS, ifArg, mstShow, doPing, LBS, TM0 } = X;

// ================================================================ modes, aide, résolution des abréviations
const PMODE = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', ifr: '(config-if-range)#', vlan: '(config-vlan)#', mst: '(config-mst)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifs: [], ctx: null, pending: null, pend: null }; }
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands',
  ping: 'Send echo messages', clear: 'Reset functions', exit: 'Exit from the EXEC', end: 'Exit from configure mode', copy: 'Copy from one file to another', write: 'Write running configuration to memory, network, or terminal',
  terminal: 'Set terminal line parameters', interface: 'Select an interface to configure', range: 'interface range command', hostname: 'Set system\'s network name',
  vlan: 'Vlan commands', vtp: 'Configure global VTP state', 'spanning-tree': 'Spanning Tree Subsystem', switchport: 'Set switching mode characteristics', 'channel-group': 'Etherchannel/port bundling configuration',
  'port-channel': 'EtherChannel configuration', 'load-balance': 'Load Balancing method', errdisable: 'Error disable', recovery: 'Error disable recovery', cause: 'Enable error disable recovery for application', interval: 'Error disable recovery timer value',
  ip: 'Global IP configuration subcommands', routing: 'Enable IP routing', route: 'Establish static routes', 'default-gateway': 'Specify default gateway (if not routing IP)',
  dtp: 'DTP information', arp: 'ARP table', duplex: 'Configure duplex operation.', pagp: 'Port channel information', debugging: 'State of each debugging option', debug: 'Debugging functions (see also \'undebug\')', undebug: 'Disable debugging functions (see also \'debug\')', events: 'Spanning tree topology events', all: 'Enable all debugging', 'channel-protocol': 'Select the channel protocol (LACP, PAgP)', 'min-links': 'Minimum number of ports for port-channel to be up', 'max-bundle': 'LACP maximum number of ports to bundle', 'standalone-disable': 'Disable standalone EtherChannel', 'system-priority': 'LACP priority for the system', rate: 'Set LACP rate', dot1q: 'dot1q parameters', tag: 'tag parameters', speed: 'Configure speed operation.', state: 'Operational state of the VLAN',
  shutdown: 'Shutdown the selected interface', description: 'Interface specific description',
  mode: 'Set trunking mode of the interface', access: 'Set access mode characteristics of the interface', trunk: 'Set trunking characteristics of the interface', nonegotiate: 'Device will not engage in negotiation protocol on this interface',
  native: 'Set trunking native characteristics when interface is in trunking mode', allowed: 'Set allowed VLAN characteristics when interface is in trunking mode',
  portfast: 'Portfast options for the interface', bpduguard: 'Don\'t accept BPDUs on this interface', bpdufilter: 'Don\'t send or receive BPDUs on this interface', guard: 'Change an interface\'s spanning tree guard mode', cost: 'Change an interface\'s spanning tree port path cost',
  'port-priority': 'Change an interface\'s spanning tree port priority', priority: 'Set the bridge priority for the spanning tree', root: 'Configure switch as root', mst: 'Multiple spanning tree configuration', configuration: 'Enter MST configuration submode', pathcost: 'Spanning tree pathcost options',
  loopguard: 'Spanning tree loopguard options', 'running-config': 'Current operating configuration', version: 'System hardware and software status', clock: 'Display the system clock', logging: 'Show the contents of logging buffers',
  interfaces: 'Interface status and configuration', status: 'Show interface line status', etherchannel: 'EtherChannel information', summary: 'One-line summary per channel-group', lacp: 'LACP information', neighbor: 'Neighbor information',
  'mac': 'MAC configuration', 'address-table': 'MAC forwarding table', cdp: 'CDP information', neighbors: 'CDP neighbor entries', processes: 'Active process statistics', brief: 'Brief summary',
  name: 'Ascii name of the VLAN', revision: 'Set configuration revision number', instance: 'Map vlans to an MST instance', pending: 'Display the new MST configuration to be applied', current: 'Display current MST configuration', abort: 'Exit region configuration mode, aborting changes',
  mtu: 'Set the interface Maximum Transmission Unit (MTU)', system: 'Set the system configuration', udld: 'Configure UDLD', port: 'Enable UDLD protocol on this interface', aggressive: 'Enable UDLD protocol in aggressive mode', reset: 'Reset interfaces shutdown by UDLD', lldp: 'Configure LLDP', run: 'Enable the protocol', transmit: 'Enable LLDP transmission on interface', receive: 'Enable LLDP reception on interface', voice: 'Voice appliance attributes', ipv6: 'IPv6 interface subcommands', 'unicast-routing': 'Enable unicast routing', timeout: 'Set ARP cache timeout', 'aging-time': 'Set MAC address table entry maximum age', 'load-interval': 'Specify interval for load calculation for an interface', switch: 'show information about the stack ring',
  address: 'Set the IP address of an interface', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults',
};
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(list, toks) {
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
function iosPrompt(S) { return R(S).host + PMODE[S.mode]; }

// ---------------------------------------------------------------- arguments
function eachIf(S, f) { const d = R(S); const out = []; for (const n of S.ifs) if (d.ifs[n]) { const r = f(d.ifs[n], n); if (r) out.push(r); } return out.join('\n'); }
function eachL2(S, f) {
  const d = R(S); const out = [];
  for (const n of S.ifs) { const i = d.ifs[n]; if (!i) continue; const r = f(i, n); if (r) { out.push(r); continue; }
    if (n.startsWith('Po')) for (const [m, mi] of Object.entries(d.ifs)) if (mi.cg && 'Po' + mi.cg.id === n) f(mi, m); }
  return out.join('\n');
}
function parseRange(d, txt) {
  const out = [];
  for (const raw of txt.split(',')) {
    const part = raw.trim().toLowerCase().replace(/\s*-\s*/g, '-').replace(/\s+/g, ''); if (!part) continue;
    const m = part.match(/^([a-z-]+?)(\d+(?:\/\d+)*\/)?(\d+)(?:-(\d+))?$/); if (!m) return null;
    const base = normIf(m[1] + (m[2] || '') + m[3]); if (!base) return null;
    const pre = base.slice(0, base.length - m[3].length), a = +m[3], b = m[4] != null ? +m[4] : a; if (b < a) return null;
    for (let k = a; k <= b; k++) { const n = pre + k; if (!d.ifs[n]) { if (n.startsWith('Vl')) continue; return null; } out.push(n); }
  }
  return out.length ? out : null;
}
const EXTV = l => `% Failed to create VLANs ${fmtVlans(l)}\nExtended VLAN(s) not allowed in current VTP mode.\n%Failed to commit extended VLAN(s) changes.`;
const extNo = (d, l) => l.some(v => v > 1005) && d.vtp.ver < 3 && (d.vtp.mode === 'server' || d.vtp.mode === 'client');
const NOSIM = '% (simulateur) commande réelle, non simulée dans ce cours';
const SV = S => R(S).kind === 'sw' ? null : INV;
function setVlan(d, v, name) {
  const isNew = !d.vlans[v]; d.vlans[v] = d.vlans[v] || { name: 'VLAN' + pad4(v) }; if (name != null) d.vlans[v].name = name;
  if (d.vtp.mode === 'server') d.vtp.rev++;
  return isNew;
}

// ---------------------------------------------------------------- commandes d'interface
function cfgSwitchport(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  if (n && !a.length) return eachIf(S, (i, ifn) => { if (ifn.startsWith('Vl')) return INV; i.sw = false; i.mode = 'auto'; i.nonego = false; i.voice = null; });
  if (!a.length) return eachIf(S, (i, ifn) => { if (ifn.startsWith('Vl')) return INV; i.sw = true; i.ip = null; i.mask = null; i.ip6 = []; i.v6 = false; });
  return INV;
}
function cfgMode(S, a, n) {
  if (SV(S)) return INV;
  if (n) return eachL2(S, i => { i.mode = 'auto'; i.nonego = false; });
  const w = (a[0] || '').toLowerCase(); let m = null;
  if (w && 'access'.startsWith(w)) m = 'access'; else if (w && 'trunk'.startsWith(w)) m = 'trunk';
  else if (w && 'dynamic'.startsWith(w)) { const x = (a[1] || '').toLowerCase(); if (!x) return INC; m = 'auto'.startsWith(x) ? 'auto' : 'desirable'.startsWith(x) ? 'desirable' : null; if (!m) return { caret: 1 }; }
  else if (w && ('private-vlan'.startsWith(w) || 'dot1q-tunnel'.startsWith(w))) return '% (simulateur) mode non modélisé dans ce cours';
  if (!m) return w ? { caret: 0 } : INC;
  return eachL2(S, i => { if (!i.sw) return `Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.`; i.mode = m; if (m !== 'access' && m !== 'trunk') i.nonego = false; return ''; });
}
function cfgNonego(S, a, n) { if (SV(S)) return INV; return eachL2(S, i => { if (n) { i.nonego = false; return ''; } if (i.mode !== 'access' && i.mode !== 'trunk') return 'Conflict between \'nonegotiate\' and \'dynamic\' status.'; i.nonego = true; return ''; }); }
function cfgAccVlan(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  if (n) return eachL2(S, i => { i.acc = 1; });
  const v = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 4094)) return { caret: 0 };
  let msg = '';
  if (!d.vlans[v] && extNo(d, [v])) msg = '% Access VLAN does not exist. Creating vlan ' + v + '\n' + EXTV([v]);
  else if (!d.vlans[v]) { if (d.vtp.mode === 'client') msg = '% Access VLAN does not exist. Creating vlan ' + v + '\n% VTP VLAN configuration not allowed when device is in CLIENT mode.'; else { setVlan(d, v); msg = '% Access VLAN does not exist. Creating vlan ' + v; } }
  eachL2(S, i => { i.acc = v; });
  return msg;
}
function cfgNative(S, a, n) { if (SV(S)) return INV; if (n) return eachL2(S, i => { i.native = 1; }); const v = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 4094)) return { caret: 0 }; return eachL2(S, i => { i.native = v; }); }
function cfgAllowed(S, a, n) {
  if (SV(S)) return INV;
  if (n) return eachL2(S, i => { i.allowed = null; });
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const op = ['add', 'remove', 'except', 'all', 'none'].find(x => x.startsWith(w) && w.length > 1);
  const list = op && op !== 'all' && op !== 'none' ? parseVlans(a.slice(1).join('')) : (!op ? parseVlans(a.join('')) : []);
  if (op !== 'all' && op !== 'none' && !list) return a.length < 2 && op ? INC : { caret: op ? 1 : 0 };
  return eachL2(S, i => {
    const cur = i.allowed ? i.allowed.slice() : ALLV.slice();
    if (!op) i.allowed = list;
    else if (op === 'all') i.allowed = null;
    else if (op === 'none') i.allowed = [];
    else if (op === 'add') { const s = new Set(cur.concat(list)); i.allowed = s.size >= 4094 ? null : [...s].sort((x, y) => x - y); }
    else if (op === 'remove') i.allowed = cur.filter(v => !list.includes(v));
    else if (op === 'except') i.allowed = ALLV.filter(v => !list.includes(v));
  });
}
const MISMATCH = (ifn, id) => `Command rejected (Channel protocol mismatch for interface ${ifn} in group ${id}): the interface can not be added to the channel group`;
function cfgChannel(S, a, n) {
  const d = R(S); if (n) return eachIf(S, i => { i.cg = null; i.silent = true; });
  const id = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(id) && id >= 1 && id <= 128)) return { caret: 0 };
  if (!a[1]) return INC; if (!'mode'.startsWith(a[1].toLowerCase())) return { caret: 1 };
  if (/^(d|au)/i.test(a[2] || '')) return '% (simulateur) PAgP est traité dans encl2 ; ici, LACP (active, passive) ou on';
  const m = ['active', 'passive', 'on'].find(x => x.startsWith((a[2] || '-').toLowerCase())); if (!m) return a[2] ? { caret: 2 } : INC;
  if (a[3]) return { caret: 3 };
  if (S.ifs.some(x => /^(Vl|Po)/.test(x))) return INV;
  const pr = protoOf(m), po = 'Po' + id, out = [];
  // un groupe ne parle qu'un protocole : les membres restés dans l'ancien mode font rejeter la commande
  const others = Object.keys(d.ifs).filter(x => d.ifs[x].cg && d.ifs[x].cg.id === id);
  for (const ifn of S.ifs) {
    const forced = d.ifs[ifn].proto; if ((forced && pr !== (forced === 'lacp' ? 'LACP' : 'PAgP')) || others.some(x => protoOf(d.ifs[x].cg.mode) !== pr && !(others.length === 1 && x === ifn)))
      return MISMATCH(longIf(ifn), id) + (S.ifs.length > 1 ? `\n% Range command terminated because it failed on ${longIf(ifn)}` : '');
  }
  const mis = d.ifs[po] && S.ifs.find(x => d.ifs[x].sw !== d.ifs[po].sw); if (mis) return `Command rejected (${longIf(po)}, ${longIf(mis)}): Either port is L2 and port-channel is L3, or vice-versa`;
  if (S.ifs.some(x => d.ifs[x].sw !== d.ifs[S.ifs[0]].sw)) return 'Command rejected: ports of the range are not all Layer 2 or all Layer 3';
  if (S.ifs.some(x => d.ifs[x].ip != null || d.ifs[x].ip6.length)) return '% (simulateur) retire d\'abord l\'adresse du port physique : elle se pose sur le Port-channel';
  if (!d.ifs[po]) {
    const first = d.ifs[S.ifs[0]];
    d.ifs[po] = Object.assign(mkPort(), { mode: first.mode, nonego: first.nonego, acc: first.acc, native: first.native, allowed: first.allowed ? first.allowed.slice() : null, sw: first.sw });
    out.push(`Creating a port-channel interface Port-channel ${id}`);
  }
  eachIf(S, i => { i.cg = { id, mode: m }; });
  return out.join('\n');
}
function cfgProto(S, a, n) {
  if (n) return eachIf(S, i => { i.proto = null; }); const p = ['lacp', 'pagp'].find(x => x.startsWith((a[0] || '-').toLowerCase())); if (!p) return a[0] ? { caret: 0 } : INC;
  return eachIf(S, (i, ifn) => { if (i.cg && protoOf(i.cg.mode).toLowerCase() !== p) return MISMATCH(longIf(ifn), i.cg.id).replace('can not be added to the channel group', 'can not be configured with this protocol'); i.proto = p; return ''; });
}
const num = (a, lo, hi, f) => { const v = +a[0]; if (!a[0]) return INC; return Number.isInteger(v) && v >= lo && v <= hi ? f(v) : { caret: 0 }; };
const onPo = (S, f) => S.ifs.every(x => x.startsWith('Po')) ? eachIf(S, f) : INV;
const onPhy = (S, f) => S.ifs.some(x => /^(Po|Vl)/.test(x)) ? INV : eachIf(S, f);
const PF_WARN = '%Warning: portfast should only be enabled on ports connected to a single\n host. Connecting hubs, concentrators, switches, bridges, etc... to this\n interface  when portfast is enabled, can cause temporary bridging loops.\n Use with CAUTION';
function cfgIfStp(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['portfast', 'bpduguard', 'bpdufilter', 'guard', 'cost', 'port-priority', 'vlan', 'mst', 'link-type'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  const rest = a.slice(1).map(x => x.toLowerCase());
  if (kw === 'portfast') {
    if (n) return eachIf(S, i => { i.stp.pf = null; });
    if (rest[0] && 'disable'.startsWith(rest[0])) return eachIf(S, i => { i.stp.pf = 'disable'; });
    const trunk = rest.includes('trunk') || rest.some(x => x.length > 1 && 'trunk'.startsWith(x));
    eachIf(S, i => { i.stp.pf = trunk ? 'trunk' : 'edge'; });
    const notAcc = S.ifs.filter(x => d.ifs[x] && d.ifs[x].mode !== 'access' && !trunk);
    return PF_WARN + (notAcc.length ? `\n\n%Portfast has been configured on ${longIf(notAcc[0])} but will only\n have effect when the interface is in a non-trunking mode.` : '');
  }
  if (kw === 'bpduguard' || kw === 'bpdufilter') {
    const key = kw === 'bpduguard' ? 'bg' : 'bf';
    if (n) return eachIf(S, i => { i.stp[key] = null; });
    const x = rest[0]; if (!x) return INC; const v = 'enable'.startsWith(x) ? 'enable' : 'disable'.startsWith(x) ? 'disable' : null; if (!v) return { caret: 1 };
    return eachIf(S, i => { i.stp[key] = v; });
  }
  if (kw === 'guard') {
    if (n) return eachIf(S, i => { i.stp.guard = null; });
    const x = rest[0]; if (!x) return INC; const v = ['root', 'loop', 'none'].find(z => z.startsWith(x)); if (!v) return { caret: 1 };
    return eachIf(S, i => { i.stp.guard = v; });
  }
  if (kw === 'link-type') { if (n) return eachIf(S, i => { i.stp.link = null; }); const v = ['point-to-point', 'shared'].find(z => z.startsWith(rest[0] || '-')); if (!v) return rest[0] ? { caret: 1 } : INC; return eachIf(S, i => { i.stp.link = v; }); }
  if (kw === 'cost' || kw === 'port-priority') {
    const k = kw === 'cost' ? 'cost' : 'prio';
    if (n) return eachIf(S, i => { delete i.stp[k].all; });
    const v = +rest[0]; if (!rest[0]) return INC;
    if (k === 'prio' && (!(v >= 0 && v <= 240) || v % 16)) return '% Port Priority in increments of 16 is required\n% Allowed values are:\n  0  16  32  48  64  80  96  112 128 144 160 176 192 208 224 240';
    if (k === 'cost' && !(Number.isInteger(v) && v >= 1 && v <= 200000000)) return { caret: 1 };
    return eachIf(S, i => { i.stp[k].all = v; });
  }
  // spanning-tree vlan L cost|port-priority N ; spanning-tree mst L cost|port-priority N
  const list = kw === 'mst' ? parseVlans(rest[0], 0, 4094) : parseVlans(rest[0]); if (!rest[0]) return INC; if (!list) return { caret: 1 };
  const sub = ['cost', 'port-priority'].find(z => z.startsWith(rest[1] || '-')); if (!sub) return rest[1] ? { caret: 2 } : INC;
  const k = sub === 'cost' ? 'cost' : 'prio', pre = kw === 'mst' ? 'm' : 'v';
  if (n) return eachIf(S, i => { for (const v of list) delete i.stp[k][pre + v]; });
  const v = +rest[2]; if (!rest[2]) return INC;
  if (k === 'prio' && (!(v >= 0 && v <= 240) || v % 16)) return '% Port Priority in increments of 16 is required\n% Allowed values are:\n  0  16  32  48  64  80  96  112 128 144 160 176 192 208 224 240';
  if (k === 'cost' && !(Number.isInteger(v) && v >= 1 && v <= 200000000)) return { caret: 3 };
  return eachIf(S, i => { for (const x of list) i.stp[k][pre + x] = v; });
}
function cfgIpAddr(S, a, n) {
  const d = R(S);
  if (n) return eachIf(S, i => { i.ip = null; i.mask = null; });
  if (a.length < 2) return a.length && /^dhcp$/i.test(a[0]) ? '% (simulateur) adresse DHCP côté équipement non modélisée' : INC;
  const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null) return { caret: 0 }; if (m == null || !isMask(m)) return { caret: 1 };
  for (const ifn of S.ifs) {
    const i = d.ifs[ifn]; if (!ifn.startsWith('Vl') && i.sw) return '% IP addresses may not be configured on L2 links.'; if (i.cg) return '% (simulateur) adresse à poser sur le Port-channel, pas sur un membre';
    for (const [o, oi] of Object.entries(d.ifs)) if (o !== ifn && oi.ip != null && sameNet(oi.ip, ip, Math.min(oi.mask, m) >>> 0)) return `% ${n2ip((ip & m) >>> 0)} overlaps with ${longIf(o)}`;
    if (((ip & ~m) >>> 0) === 0 || ((ip | m) >>> 0) === 0xffffffff) return 'Bad mask /' + lenOf(m) + ' for address ' + a[0];
  }
  return eachIf(S, i => { i.ip = ip; i.mask = m; });
}
const p6a = s => { const m = String(s || '').match(/^([0-9a-f:]+)\/(\d{1,3})$/i); return m && X.p6(m[1]) != null && +m[2] <= 128 ? { t: m[1].toLowerCase(), l: +m[2] } : null; };
function cfgIp6Addr(S, a, n) {
  if (n && !a[0]) return eachIf(S, i => { i.ip6 = []; }); if (!a[0]) return INC; if (/link-local/i.test(a[1] || '') || /^fe80/i.test(a[0])) return '% (simulateur) adresse link-local : celle calculée depuis la MAC est utilisée';
  const x = p6a(a[0]); if (!x) return { caret: 0 }; const d = R(S), num6 = X.p6(x.t);
  for (const ifn of S.ifs) { const i = d.ifs[ifn]; if (!ifn.startsWith('Vl') && i.sw) return '% IPv6 addresses may not be configured on L2 links.'; if (i.cg) return '% (simulateur) adresse à poser sur le Port-channel, pas sur un membre';
    if (!n) for (const [o, oi] of Object.entries(d.ifs)) if (o !== ifn && oi.ip6.some(z => (X.p6(z.t) >> BigInt(128 - Math.min(z.l, x.l))) === (num6 >> BigInt(128 - Math.min(z.l, x.l))))) return `%${longIf(ifn)}: Error: ${X.f6(num6 >> BigInt(128 - x.l) << BigInt(128 - x.l))}/${x.l} is overlapping with ${longIf(o)}`; }
  return eachIf(S, i => { i.ip6 = i.ip6.filter(z => X.p6(z.t) !== num6); if (!n) i.ip6.push(x); });
}
function cfgMtu(S, a, n) {
  const d = R(S); if (S.ifs.some(x => x.startsWith('Vl'))) return INV; if (S.ifs.some(x => d.ifs[x].cg)) return '% (simulateur) un membre d\'agrégat prend la MTU de son Port-channel : règle-la sur l\'interface port-channel';
  if (n) return eachIf(S, i => { i.mtu = null; }); return num(a, 1500, 9198, v => eachIf(S, i => { i.mtu = v; }));
}
const cfgL3 = (S, k, a, n, lo, hi) => { const d = R(S); if (S.ifs.some(x => !x.startsWith('Vl') && d.ifs[x].sw)) return INV; if (n) return eachIf(S, i => { i[k] = null; }); return num(a, lo, hi, v => { const cap = Math.min(...S.ifs.map(x => k === 'arpT' ? 1e9 : x.startsWith('Vl') ? d.mtu : X.portMtu(d, x))); if (v > cap) return { caret: 0 }; return eachIf(S, i => { i[k] = v; }); }); };
function cfgVoice(S, a, n) {
  if (n) return eachL2(S, i => { i.voice = null; }); const w = (a[0] || '').toLowerCase(); if (!w) return INC; const k = ['dot1p', 'none', 'untagged'].find(x => x.startsWith(w)), v = +w;
  if (!k && !(Number.isInteger(v) && v >= 1 && v <= 4094)) return { caret: 0 }; return eachL2(S, i => { i.voice = k === 'none' ? null : k || v; });
}
function cfgUdldIf(S, a, n) { if (S.ifs.some(x => /^(Po|Vl)/.test(x))) return INV; const w = (a[0] || '').toLowerCase(); const m = n ? null : !w ? 'normal' : 'aggressive'.startsWith(w) ? 'aggressive' : 'disable'.startsWith(w) ? 'disable' : undefined; if (m === undefined) return { caret: 0 }; return eachIf(S, i => { i.udld = m; if (i.err === 'udld') i.err = null; }); }
function cfgUdld(S, a, n) {
  const d = R(S), w = (a[0] || '').toLowerCase(); if (!w) return INC;
  if ('message'.startsWith(w)) { if (n) { d.udldT = 15; return ''; } if (!a[1] || !'time'.startsWith(a[1].toLowerCase())) return a[1] ? { caret: 1 } : INC; const v = +a[2]; if (!a[2]) return INC; if (!(v >= 1 && v <= 90)) return { caret: 2 }; d.udldT = v; return ''; }
  const m = 'aggressive'.startsWith(w) ? 'aggressive' : 'enable'.startsWith(w) ? 'enable' : null; if (!m) return { caret: 0 }; if (n) { if (d.udld === m) d.udld = null; } else d.udld = m; return a[1] ? cfgUdld(S, a.slice(1), n) : '';
}
function cfgMacT(S, a, n) {
  const d = R(S), w = (a[0] || '').toLowerCase(); if (!w) return INC;
  if ('aging-time'.startsWith(w)) { const vl = /^v/i.test(a[1 + (n && !/^\d/.test(a[1] || '') ? 0 : 1)] || '') ? +a[a.length - 1] : null; if (n) { if (vl) delete d.agingV[vl]; else d.aging = 300; return ''; } const v = +a[1]; if (!a[1]) return INC; if (!(v === 0 || (v >= 10 && v <= 1000000))) return { caret: 1 }; if (a[2] && !vl) return { caret: 2 }; if (vl) d.agingV[vl] = v; else d.aging = v; return ''; }
  if ('static'.startsWith(w)) { if (!a[1]) return INC; if (!X.isMac(a[1])) return { caret: 1 }; if (!a[2] || !'vlan'.startsWith(a[2].toLowerCase()) || !(+a[3])) return a[2] ? { caret: 2 } : INC; const p = ifArg(a.slice(5)), m = X.macDot(a[1]), v = +a[3]; if (n) { d.macs = d.macs.filter(x => !(x.v === v && x.mac === m)); return ''; } if (!a[4]) return INC; if (!p || !d.ifs[p]) return { caret: 5 }; d.macs = d.macs.filter(x => !(x.v === v && x.mac === m)).concat({ v, mac: m, port: p }); return ''; }
  return 'notification'.startsWith(w) || 'learning'.startsWith(w) ? NOSIM : { caret: 0 };
}
function cfgIp6(S, a, n) {
  const d = R(S), w = (a[0] || '').toLowerCase(); if (!w) return INC; if (w.length > 1 && 'unicast-routing'.startsWith(w)) { d.v6r = !n; return ''; } if (!'route'.startsWith(w)) return NOSIM;
  const p = p6a(a[1]); if (!p) return a[1] ? { caret: 1 } : INC; const net = X.p6(p.t); if (n) { d.routes6 = d.routes6.filter(r => !(X.p6(r.net) === net && r.l === p.l && (!a[2] || X.p6(r.nh) === X.p6(a[2])))); return ''; }
  if (!a[2]) return INC; if (X.p6(a[2]) == null) return /^(v|p|t|g)/i.test(a[2]) ? '% (simulateur) donne le prochain saut par son adresse globale' : { caret: 2 }; if (!d.routes6.some(r => X.p6(r.net) === net && r.l === p.l && X.p6(r.nh) === X.p6(a[2]))) d.routes6.push({ net: p.t, l: p.l, nh: a[2].toLowerCase() }); return '';
}
// minuteurs : le mot-clé diameter les calcule (802.1D : max-age = 4 × hello + 2 × d − 2 ; forward delay = (4 × hello + 3 × d) / 2, arrondi)
const TMK = { 'hello-time': ['h', 1, 10], 'forward-time': ['f', 4, 30], 'max-age': ['m', 6, 40] };
function setTm(d, l, k, v) { for (const x of l) { const t = d.stp.tm[x] ||= {}; if (v == null || v === TM0[k]) delete t[k]; else t[k] = v; if (!Object.keys(t).length) delete d.stp.tm[x]; } }
function diam(d, l, a) { const k = a.findIndex(x => x.length > 1 && 'diameter'.startsWith(x)); if (k < 0) return a.length ? { caret: 4 } : ''; const D = +a[k + 1]; if (!(D >= 2 && D <= 7)) return a[k + 1] ? { caret: 5 } : INC; const h = /^h/.test(a[k + 2] || '') ? +a[k + 3] : 2; if (!(h >= 1 && h <= 10)) return { caret: 7 }; setTm(d, l, 'h', h); setTm(d, l, 'm', 4 * h + 2 * D - 2); setTm(d, l, 'f', Math.ceil((4 * h + 3 * D) / 2)); return ''; }
function cfgShut(S, a, n) {
  const d = R(S);
  return eachIf(S, (i, ifn) => {
    if (!n) { i.shut = true; i.err = null; } else i.shut = false;
    if (ifn.startsWith('Po')) for (const mi of Object.values(d.ifs)) if (mi.cg && 'Po' + mi.cg.id === ifn) { mi.shut = i.shut; if (!n) mi.err = null; }
  });
}

// ---------------------------------------------------------------- commandes globales
function cfgInterface(S, a) {
  const d = R(S); const ifn = ifArg(a); if (!ifn) return a.length ? INV : INC;
  if (!d.ifs[ifn]) {
    if (ifn.startsWith('Vl')) { const v = +ifn.slice(2); if (!(v >= 1 && v <= 4094)) return INV; d.ifs[ifn] = Object.assign(mkPort(), { sw: false, svi: true }); }
    else if (ifn.startsWith('Po')) { const k = +ifn.slice(2); if (!(k >= 1 && k <= 128)) return INV; d.ifs[ifn] = mkPort(); }
    else return INV;
  }
  S.ifs = [ifn]; S.mode = 'if'; return '';
}
// supprimer un agrégat ou une SVI ; les membres d'un agrégat supprimé quittent le groupe et sont coupés
function delInterface(S, a) {
  const d = R(S), ifn = ifArg(a); if (!ifn || !d.ifs[ifn]) return a.length ? INV : INC; if (!/^(Po|Vl)/.test(ifn)) return '% Removal of physical interfaces is not permitted';
  for (const i of Object.values(d.ifs)) if (i.cg && 'Po' + i.cg.id === ifn) { i.cg = null; i.shut = true; i.err = null; }
  delete d.ifs[ifn]; return '';
}
function cfgRange(S, a) { const d = R(S); const l = parseRange(d, a.join(' ')); if (!l) return a.length ? INV : INC; S.ifs = l; S.mode = 'ifr'; return ''; }
function cfgVlan(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const l = parseVlans(a.join('')); if (!a.length) return INC; if (!l) return { caret: 0 };
  if (!n && extNo(d, l.filter(v => !d.vlans[v]))) return EXTV(l.filter(v => v > 1005));
  if (d.vtp.mode === 'client') return 'VTP VLAN configuration not allowed when device is in CLIENT mode.';
  if (n) { const out = []; for (const v of l) { if (v === 1 || (v >= 1002 && v <= 1005)) { out.push(`Default VLAN ${v} may not be deleted.`); continue; } if (d.vlans[v]) { delete d.vlans[v]; if (d.vtp.mode === 'server') d.vtp.rev++; } } return out.join('\n'); }
  for (const v of l) if (!d.vlans[v]) setVlan(d, v);
  S.ctx = l; S.mode = 'vlan'; return '';
}
function cfgVtp(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['mode', 'domain', 'version', 'password', 'pruning'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  if (kw === 'mode') {
    const m = n ? 'server' : ['server', 'client', 'transparent', 'off'].find(x => x.startsWith((a[1] || '-').toLowerCase())); if (!m) return a[1] ? { caret: 1 } : INC;
    if (d.vtp.mode === m) return `Device mode already VTP ${m[0].toUpperCase() + m.slice(1)} for VLANS.`;
    if (m === 'transparent' || m === 'off' || d.vtp.mode === 'transparent' || d.vtp.mode === 'off') d.vtp.rev = 0;
    d.vtp.mode = m; return `Setting device to VTP ${m[0].toUpperCase() + m.slice(1)} mode for VLANS.`;
  }
  if (kw === 'domain') { if (n) { d.vtp.domain = ''; return ''; } if (!a[1]) return INC; const old = d.vtp.domain || 'NULL'; if (old === a[1]) return `Domain name already set to ${a[1]}.`; d.vtp.domain = a[1]; d.vtp.rev = 0; return `Changing VTP domain name from ${old} to ${a[1]}`; }
  if (kw === 'version') { const v = +a[1]; if (!(v >= 1 && v <= 3)) return a[1] ? { caret: 1 } : INC; d.vtp.ver = n ? 1 : v; return ''; }
  if (kw === 'password') { d.vtp.pw = n ? null : a[1] || null; return n ? 'Clearing device VTP password.' : `Setting device VTP password to ${a[1] || ''}`; }
  return '';
}
function rootMacro(S, keys, which, mst) {
  const d = R(S), c = S.L.c, out = [];
  for (const v of keys) {
    const key = (mst ? 'm' : 'v') + v; const t = ((c && c.stp[d.name]) || {})[key];
    let p;
    if (which === 'secondary') p = 28672;
    else { const rp = t ? bidPrio(t.root) - (mst ? v : v) : 32768; const own = t && t.root === t.bid; p = own || rp > 24576 ? 24576 : Math.floor((rp - 1) / 4096) * 4096; if (p < 0) { out.push(`% Failed to make the bridge root for ${mst ? 'MST' + v : 'vlan ' + v}`); continue; } }
    if (mst) d.stp.mst.prio[v] = p; else d.stp.prio[v] = p;
  }
  return out.join('\n');
}
const PRIO_ERR = '% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440';
function cfgStpGlobal(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['mode', 'vlan', 'mst', 'portfast', 'loopguard', 'pathcost', 'extend', 'etherchannel', 'backbonefast', 'uplinkfast'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  const r = a.slice(1).map(x => x.toLowerCase());
  if (kw === 'mode') { const m = n ? 'rapid-pvst' : ['pvst', 'rapid-pvst', 'mst'].find(x => x === r[0]) || ['rapid-pvst', 'mst', 'pvst'].find(x => x.startsWith(r[0] || '-')); if (!m) return r[0] ? { caret: 1 } : INC; d.stp.mode = m; return ''; }
  if (kw === 'extend') return '';
  if (kw === 'etherchannel') { if (!r[1]) return INC; if (!'guard'.startsWith(r[0])) return { caret: 1 }; if (!'misconfig'.startsWith(r[1])) return { caret: 2 }; d.ecg = !n; return ''; }
  if (kw === 'backbonefast' || kw === 'uplinkfast') return '% (simulateur) UplinkFast et BackboneFast sont obsolètes avec Rapid PVST+ et ne sont pas modélisés';
  if (kw === 'loopguard') { if (!r[0] || !'default'.startsWith(r[0])) return r[0] ? { caret: 1 } : INC; d.stp.lgDef = !n; return ''; }
  if (kw === 'pathcost') { if (!r[0] || !'method'.startsWith(r[0])) return r[0] ? { caret: 1 } : INC; const m = n ? 'long' : ['long', 'short'].find(x => x.startsWith(r[1] || '-')); if (!m) return r[1] ? { caret: 2 } : INC; d.stp.pcm = m; return ''; }
  if (kw === 'portfast') {
    const rr = r.filter(x => x !== 'edge');
    if (!rr[0]) return INC;
    if ('default'.startsWith(rr[0])) { d.stp.pfDef = !n; return n ? '' : '%Warning: this command enables portfast by default on all interfaces. You\n should now disable portfast explicitly on switched ports leading to hubs,\n switches and bridges as they may create temporary bridging loops.'; }
    if ('bpduguard'.startsWith(rr[0]) && rr[1] && 'default'.startsWith(rr[1])) { d.stp.bgDef = !n; return ''; }
    if ('bpdufilter'.startsWith(rr[0]) && rr[1] && 'default'.startsWith(rr[1])) { d.stp.bfDef = !n; return ''; }
    return { caret: 1 };
  }
  const mst = kw === 'mst';
  if (mst && r[0] && 'configuration'.startsWith(r[0]) && r[0].length > 1) { if (n) { d.stp.mst = { name: '', rev: 0, map: {}, prio: d.stp.mst.prio }; return ''; } S.pend = JSON.parse(JSON.stringify({ name: d.stp.mst.name, rev: d.stp.mst.rev, map: d.stp.mst.map })); S.mode = 'mst'; return ''; }
  if (mst && r[0] && 'simulate'.startsWith(r[0])) { if (r[1] !== 'pvst' || !r[2]) return INC; if (!'global'.startsWith(r[2])) return { caret: 3 }; d.stp.sim = !n; return ''; }
  if (mst && r[0] && 'max-hops'.startsWith(r[0])) { if (n) { d.stp.hops = 20; return ''; } const v = +r[1]; if (!r[1]) return INC; if (!(v >= 1 && v <= 255)) return { caret: 2 }; d.stp.hops = v; return ''; }
  if (mst && TMK[r[0]]) { const [k, lo, hi] = TMK[r[0]], v = +r[1]; if (!n && !(v >= lo && v <= hi)) return r[1] ? { caret: 2 } : INC; const t = Object.assign({}, d.stp.mtm); if (n || v === TM0[k]) delete t[k]; else t[k] = v; d.stp.mtm = Object.keys(t).length ? t : null; return ''; }
  const list = mst ? parseVlans(r[0], 0, 4094) : parseVlans(r[0]); if (!r[0]) return INC; if (!list) return { caret: 1 };
  if (!r[1]) { if (mst) return INC; if (n) { for (const v of list) if (!d.stp.off.includes(v)) d.stp.off.push(v); } else d.stp.off = d.stp.off.filter(v => !list.includes(v)); return ''; }
  const sub = ['priority', 'root', 'forward-time', 'hello-time', 'max-age'].find(x => x.startsWith(r[1])); if (!sub) return { caret: 2 };
  const tab = mst ? d.stp.mst.prio : d.stp.prio;
  if (sub === 'priority') { if (n) { for (const v of list) delete tab[v]; return ''; } const p = +r[2]; if (!r[2]) return INC; if (!(Number.isInteger(p) && p >= 0 && p <= 61440) || p % 4096) return PRIO_ERR; for (const v of list) tab[v] = p; return ''; }
  if (sub === 'root') { if (n) { for (const v of list) { delete tab[v]; if (!mst) delete d.stp.tm[v]; } return ''; } const x = ['primary', 'secondary'].find(z => z.startsWith(r[2] || '-')); if (!x) return r[2] ? { caret: 3 } : INC; const m = rootMacro(S, list, x, mst); if (mst) return m; const e = diam(d, list, r.slice(3)); return e && e.caret ? e : m || e; }
  if (TMK[sub] && !mst) { const [k, lo, hi] = TMK[sub], v = +r[2]; if (n) { setTm(d, list, k, null); return ''; } if (!r[2]) return INC; if (!(v >= lo && v <= hi)) return { caret: 3 }; setTm(d, list, k, v); return ''; }
  return '';
}
function cfgErrdis(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase();
  if ('detect'.startsWith(w) && w) return '';
  if (!w || !'recovery'.startsWith(w)) return w ? { caret: 0 } : INC;
  const k = (a[1] || '').toLowerCase(); if (!k) return INC;
  if ('interval'.startsWith(k)) { if (n) { d.err.interval = 300; return ''; } const v = +a[2]; if (!a[2]) return INC; if (!(Number.isInteger(v) && v >= 30 && v <= 86400)) return { caret: 2 }; d.err.interval = v; return ''; }
  if (!'cause'.startsWith(k)) return { caret: 1 };
  const x = (a[2] || '').toLowerCase(); if (!x) return INC;
  const cs = x === 'all' ? ERRC : ERRC.filter(z => z === x || (z.startsWith(x) && ERRC.filter(y => y.startsWith(x)).length === 1)); if (!cs.length) return { caret: 2 };
  if (n) d.err.causes = d.err.causes.filter(z => !cs.includes(z)); else for (const z of cs) if (!d.err.causes.includes(z)) d.err.causes.push(z);
  return '';
}
function cfgIpGlobal(S, a, n) {
  const d = R(S); const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['routing', 'route', 'default-gateway', 'domain', 'name-server', 'ssh', 'http'].find(x => x === w) || ['routing', 'route', 'default-gateway'].find(x => x.startsWith(w));
  if (!kw) return { caret: 0 };
  const r = a.slice(1);
  if (kw === 'domain' || kw === 'name-server' || kw === 'ssh' || kw === 'http') return '';
  if (kw === 'routing') { d.routing = !n; return ''; }
  if (kw === 'default-gateway') { if (n) { d.dgw = null; return ''; } const ip = ip2n(r[0] || ''); if (ip == null) return r[0] ? { caret: 1 } : INC; d.dgw = ip; return ''; }
  if (kw === 'route') {
    const net = ip2n(r[0] || ''), m = ip2n(r[1] || ''), nh = ip2n(r[2] || ''); if (r.length < 3) return n && r.length >= 2 ? (d.routes = d.routes.filter(x => !(x.net === net && x.mask === m)), '') : INC;
    if (net == null) return { caret: 1 }; if (m == null || !isMask(m)) return { caret: 2 }; if (nh == null) return { caret: 3 };
    if (((net & ~m) >>> 0) !== 0) return '%Inconsistent address and mask';
    if (n) { d.routes = d.routes.filter(x => !(x.net === net && x.mask === m && x.nh === nh)); return ''; }
    if (!d.routes.some(x => x.net === net && x.mask === m && x.nh === nh)) d.routes.push({ net, mask: m, nh }); return '';
  }
  return { caret: 0 };
}
function cfgLb(S, a, n) { const d = R(S); if (d.kind !== 'sw') return INV; if (n) { d.lb = 'src-mac'; return ''; } const x = (a[0] || '').toLowerCase(); if (!x) return INC; if (/^ext/.test(x)) return NOSIM; const m = LBS.find(z => z === x) || (LBS.filter(z => z.startsWith(x)).length === 1 ? LBS.find(z => z.startsWith(x)) : null); if (!m) return { caret: 0 }; d.lb = m; return ''; }
// mode MST : la configuration ne s'applique qu'en sortant
function mstApply(S) { const d = R(S); if (S.pend) { d.stp.mst = Object.assign({}, d.stp.mst, S.pend); } S.pend = null; }
function cfgMstInst(S, a, n) {
  const p = S.pend; const i = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(i) && i >= 1 && i <= 4094)) return { caret: 0 };
  if (n && !a[1]) { delete p.map[i]; return ''; }
  if (!a[1] || !'vlan'.startsWith(a[1].toLowerCase())) return a[1] ? { caret: 1 } : INC;
  const l = parseVlans(a.slice(2).join('')); if (!l) return a[2] ? { caret: 2 } : INC;
  if (n) { p.map[i] = (p.map[i] || []).filter(v => !l.includes(v)); return ''; }
  for (const k of Object.keys(p.map)) if (+k !== i) p.map[k] = p.map[k].filter(v => !l.includes(v));
  p.map[i] = [...new Set((p.map[i] || []).concat(l))].sort((x, y) => x - y); return '';
}

// ---------------------------------------------------------------- tables de commandes
const EXEC_COMMON = () => [
  ...SHOWS,
  C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'WORD' }),
  C_('terminal length', () => '', { rest: 1, ph: '<0-511>' }),
  C_('terminal monitor', () => ''),
  C_('exit', S => { S.mode = 'exec'; return ''; }),
];
const setDbg = (S, on) => { const d = R(S); d.dbg = on ? [...new Set([...d.dbg, 'stp'])] : []; return on ? 'Spanning Tree event debugging is on' : 'All possible debugging has been turned off'; };
function buildCmds() {
  const IF_SW = [
    C_('switchport', (S, a, n) => cfgSwitchport(S, a, n)),
    C_('switchport mode', (S, a, n) => cfgMode(S, a, n), { rest: 1, sub: [['access', 'Set trunking mode to ACCESS unconditionally'], ['dynamic', 'Set trunking mode to dynamically negotiate access or trunk mode'], ['trunk', 'Set trunking mode to TRUNK unconditionally']] }),
    C_('switchport nonegotiate', (S, a, n) => cfgNonego(S, a, n)),
    C_('switchport access vlan', (S, a, n) => cfgAccVlan(S, a, n), { rest: 1, ph: '<1-4094>' }),
    C_('switchport trunk native vlan', (S, a, n) => cfgNative(S, a, n), { rest: 1, ph: '<1-4094>' }),
    C_('switchport trunk allowed vlan', (S, a, n) => cfgAllowed(S, a, n), { rest: 1, sub: [['WORD', 'VLAN IDs of the allowed VLANs when this port is in trunking mode'], ['add', 'add VLANs to the current list'], ['all', 'all VLANs'], ['except', 'all VLANs except the following'], ['none', 'no VLANs'], ['remove', 'remove VLANs from the current list']] }),
    C_('switchport trunk encapsulation', (S, a) => { if (SV(S)) return INV; return /^dot1q$/i.test(a[0] || '') ? '' : (a[0] ? { caret: 0 } : INC); }, { rest: 1, sub: [['dot1q', 'Interface uses only 802.1q trunking encapsulation when trunking']] }),
    C_('channel-group', (S, a, n) => cfgChannel(S, a, n), { rest: 1, ph: '<1-128> mode {active | passive | on}' }),
    C_('channel-protocol', (S, a, n) => cfgProto(S, a, n), { rest: 1, sub: [['lacp', 'Prepare interface for LACP protocol'], ['pagp', 'Prepare interface for PAgP protocol']] }),
    C_('lacp rate', (S, a, n) => { const v = n ? null : ['fast', 'normal'].find(x => x.startsWith((a[0] || '-').toLowerCase())); if (v === undefined) return a[0] ? { caret: 0 } : INC; return onPhy(S, i => { i.rate = v === 'normal' ? null : v; }); }, { rest: 1, sub: [['fast', 'Request LACP packets to be received at fast rate'], ['normal', 'Request LACP packets to be received at normal rate']] }),
    C_('lacp port-priority', (S, a, n) => n ? onPhy(S, i => { i.lpp = null; }) : num(a, 0, 65535, v => onPhy(S, i => { i.lpp = v; })), { rest: 1, ph: '<0-65535>' }),
    C_('lacp max-bundle', (S, a, n) => n ? onPo(S, i => { i.maxb = null; }) : num(a, 1, 8, v => onPo(S, i => { i.maxb = v; })), { rest: 1, ph: '<1-8>' }),
    C_('port-channel min-links', (S, a, n) => n ? onPo(S, i => { i.minl = null; }) : num(a, 1, 8, v => onPo(S, i => { i.minl = v; })), { rest: 1, ph: '<1-8>' }),
    C_('port-channel standalone-disable', (S, a, n) => onPo(S, i => { i.standalone = !!n; })),
    C_('speed', (S, a, n) => { if (n || /^a/i.test(a[0] || '')) return onPhy(S, i => { i.speed = null; }); const v = ['10', '100', '1000'].find(x => x === a[0]); if (!v) return a[0] ? { caret: 0 } : INC; if (S.ifs.some(x => /^Te/.test(x))) return INV; return onPhy(S, i => { i.speed = +v; }); }, { rest: 1, sub: [['10', 'Force 10 Mbps operation'], ['100', 'Force 100 Mbps operation'], ['1000', 'Force 1000 Mbps operation'], ['auto', 'Enable AUTO speed configuration']] }),
    C_('spanning-tree', (S, a, n) => cfgIfStp(S, a, n), { rest: 1, sub: [['bpdufilter', 'Don\'t send or receive BPDUs on this interface'], ['bpduguard', 'Don\'t accept BPDUs on this interface'], ['cost', 'Change an interface\'s spanning tree port path cost'], ['guard', 'Change an interface\'s spanning tree guard mode'], ['link-type', 'Specify a link type for spanning tree protocol use'], ['mst', 'Multiple spanning tree'], ['port-priority', 'Change an interface\'s spanning tree port priority'], ['portfast', 'Portfast options for the interface'], ['vlan', 'VLAN Switch Spanning Tree']] }),
    C_('switchport voice vlan', (S, a, n) => cfgVoice(S, a, n), { rest: 1, ph: '<1-4094>', sub: [['dot1p', 'Priority tagged on PVID'], ['none', 'Don\'t tell telephone about voice vlan'], ['untagged', 'Untagged on PVID']] }),
    C_('mtu', (S, a, n) => cfgMtu(S, a, n), { rest: 1, ph: '<1500-9198>' }),
    C_('ip mtu', (S, a, n) => cfgL3(S, 'ipmtu', a, n, 832, 9198), { rest: 1, ph: '<832-9198>' }),
    C_('ipv6 mtu', (S, a, n) => cfgL3(S, 'ip6mtu', a, n, 1280, 9198), { rest: 1, ph: '<1280-9198>' }),
    C_('arp timeout', (S, a, n) => cfgL3(S, 'arpT', a, n, 1, 2147483), { rest: 1, ph: '<0-2147483>' }),
    C_('ipv6 address', (S, a, n) => cfgIp6Addr(S, a, n), { rest: 1, ph: 'X:X:X:X::X/<0-128>' }),
    C_('ipv6 enable', (S, a, n) => eachIf(S, i => { i.v6 = !n; })),
    C_('udld port', (S, a, n) => cfgUdldIf(S, a, n), { rest: 1, sub: [['aggressive', 'Enable UDLD protocol in aggressive mode on this interface'], ['disable', 'Disable UDLD protocol on this interface']] }),
    C_('cdp enable', (S, a, n) => onPhy(S, i => { i.cdp = !n; })),
    C_('lldp transmit', (S, a, n) => onPhy(S, i => { i.lldpT = !n; })), C_('lldp receive', (S, a, n) => onPhy(S, i => { i.lldpR = !n; })),
    C_('load-interval', (S, a, n) => n ? eachIf(S, i => { i.li = 300; }) : num(a, 30, 600, v => v % 30 ? '% The load interval must be a multiple of 30 seconds' : eachIf(S, i => { i.li = v; })), { rest: 1, ph: '<30-600>' }),
    C_('ip address', (S, a, n) => cfgIpAddr(S, a, n), { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
    C_('shutdown', (S, a, n) => cfgShut(S, a, n)),
    C_('description', (S, a, n) => eachIf(S, i => { i.desc = n ? '' : a.join(' '); }), { rest: 1, ph: 'LINE' }),
    C_('duplex', () => '', { rest: 1, sub: [['auto', 'Enable AUTO duplex configuration'], ['full', 'Force full duplex operation'], ['half', 'Force half-duplex operation']] }),
    C_('exit', S => { S.mode = 'conf'; S.ifs = []; return ''; }),
    C_('end', S => endCfg(S)),
  ];
  const CONF_COMMON = [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = 'Switch'; return ''; } if (!a[0]) return INC; R(S).host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('interface', (S, a, n) => n ? delInterface(S, a) : cfgInterface(S, a), { rest: 1, ph: '<interface>' }),
    C_('ip', (S, a, n) => cfgIpGlobal(S, a, n), { rest: 1, sub: [['default-gateway', 'Specify default gateway (if not routing IP)'], ['route', 'Establish static routes'], ['routing', 'Enable IP routing']] }),
    C_('cdp run', (S, a, n) => { R(S).cdp = !n; return ''; }), C_('lldp run', (S, a, n) => { R(S).lldp = !n; return ''; }),
    C_('system mtu', (S, a, n) => { const d = R(S); if (n) { d.mtu = 1500; return ''; } return num(a, 1500, 9198, v => { d.mtu = v; return ''; }); }, { rest: 1, ph: '<1500-9198>' }),
    C_('udld', (S, a, n) => cfgUdld(S, a, n), { rest: 1, sub: [['aggressive', 'Enable UDLD protocol in aggressive mode on fiber ports except where locally configured'], ['enable', 'Enable UDLD protocol on fiber ports except where locally configured'], ['message', 'Set UDLD message parameters']] }),
    C_('mac address-table', (S, a, n) => cfgMacT(S, a, n), { rest: 1, sub: [['aging-time', 'Set MAC address table entry maximum age'], ['static', 'static keyword']] }),
    C_('ipv6', (S, a, n) => cfgIp6(S, a, n), { rest: 1, sub: [['route', 'Configure static routes'], ['unicast-routing', 'Enable unicast routing']] }), C_('service password-encryption', () => ''),
    C_('end', S => endCfg(S)),
    C_('exit', S => endCfg(S)),
  ];
  const CONF_SW = [
    ...CONF_COMMON,
    C_('interface range', (S, a) => cfgRange(S, a), { rest: 1, ph: '<interface> - <n>' }),
    C_('vlan', (S, a, n) => cfgVlan(S, a, n), { rest: 1, ph: 'WORD' }),
    C_('vlan dot1q tag native', (S, a, n) => { R(S).tagNat = !n; return ''; }),
    C_('lacp system-priority', (S, a, n) => { if (n) { R(S).lsp = 32768; return ''; } return num(a, 0, 65535, v => { R(S).lsp = v; return ''; }); }, { rest: 1, ph: '<0-65535>' }),
    C_('vtp', (S, a, n) => cfgVtp(S, a, n), { rest: 1, sub: [['domain', 'Set the name of the VTP administrative domain.'], ['mode', 'Configure VTP device mode'], ['password', 'Set the password for the VTP administrative domain'], ['pruning', 'Set the administrative domain to permit pruning'], ['version', 'Set the administrative domain VTP version']] }),
    C_('spanning-tree', (S, a, n) => cfgStpGlobal(S, a, n), { rest: 1, sub: [['etherchannel', 'Spanning tree etherchannel specific configuration'], ['extend', 'Spanning Tree 802.1t extensions'], ['loopguard', 'Spanning tree loopguard options'], ['mode', 'Spanning tree operating mode'], ['mst', 'Multiple spanning tree configuration'], ['pathcost', 'Spanning tree pathcost options'], ['portfast', 'Spanning tree portfast options'], ['vlan', 'VLAN Switch Spanning Tree']] }),
    C_('errdisable', (S, a, n) => cfgErrdis(S, a, n), { rest: 1, sub: [['detect', 'Error disable detection'], ['recovery', 'Error disable recovery']] }),
    C_('port-channel load-balance', (S, a, n) => cfgLb(S, a, n), { rest: 1, sub: LBS.map(x => [x, '']) }),
  ];
  const CMD = {
    exec: [...EXEC_COMMON(), C_('enable', S => { S.mode = 'priv'; return ''; })],
    priv: [...EXEC_COMMON(),
      C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }),
      C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
      C_('udld reset', S => { const l = Object.values(R(S).ifs).filter(i => i.err === 'udld'); l.forEach(i => { i.err = null; }); return `${l.length} port${l.length > 1 ? 's' : ''} shutdown by UDLD ${l.length > 1 ? 'were' : 'was'} reset.`; }),
      C_('clear counters', S => { S.pending = () => { for (const k of Object.keys(S.L.st.gi)) if (k.startsWith(S.rn + '|')) delete S.L.st.gi[k]; return ''; }; return { ask: 'Clear "show interface" counters on all interfaces [confirm]' }; }, { rest: 1 }),
      C_('clear mac address-table dynamic', () => '', { rest: 1, sub: [['address', 'address keyword'], ['interface', 'interface keyword'], ['vlan', 'vlan keyword']] }),
      C_('debug spanning-tree events', S => setDbg(S, true)),
      C_('undebug all', S => setDbg(S, false)),
      C_('no debug all', S => setDbg(S, false)),
      C_('clear spanning-tree detected-protocols', () => '', { rest: 1 }),
      C_('clear logging', S => { S.pending = ans => { if (!ans || /^y/i.test(ans) || ans === '[confirm]') R(S).log = []; return ''; }; return { ask: 'Clear logging buffer [confirm]' }; }),
      C_('copy running-config startup-config', S => { S.pending = () => { R(S).saved = true; return '\nBuilding configuration...\n[OK]'; }; return { ask: 'Destination filename [startup-config]? ' }; }),
      C_('write', S => { R(S).saved = true; return 'Building configuration...\n[OK]'; }),
      C_('write memory', S => { R(S).saved = true; return 'Building configuration...\n[OK]'; }),
    ],
  };
  const SW = Object.assign({}, CMD, {
    conf: CONF_SW, if: IF_SW, ifr: IF_SW,
    vlan: [
      C_('name', (S, a, n) => { const d = R(S); if (!a[0] && !n) return INC; if (a[0] && a[0].length > 32) return { caret: 0 }; for (const v of S.ctx) { d.vlans[v] = d.vlans[v] || {}; d.vlans[v].name = n ? 'VLAN' + pad4(v) : a[0]; } if (d.vtp.mode === 'server') d.vtp.rev++; return ''; }, { rest: 1, ph: 'WORD' }),
      C_('state', (S, a) => { const d = R(S); const x = ['active', 'suspend'].find(z => z.startsWith((a[0] || '-').toLowerCase())); if (!x) return a[0] ? { caret: 0 } : INC; for (const v of S.ctx) d.vlans[v].suspended = x === 'suspend'; return ''; }, { rest: 1, sub: [['active', 'VLAN Active State'], ['suspend', 'VLAN Suspended State']] }),
      C_('exit', S => { S.mode = 'conf'; S.ctx = null; return ''; }),
      C_('end', S => endCfg(S)),
    ],
    mst: [
      C_('name', (S, a, n) => { S.pend.name = n ? '' : (a[0] || ''); return a[0] || n ? '' : INC; }, { rest: 1, ph: 'WORD' }),
      C_('revision', (S, a, n) => { const v = +a[0]; if (n) { S.pend.rev = 0; return ''; } if (!(Number.isInteger(v) && v >= 0 && v <= 65535)) return a[0] ? { caret: 0 } : INC; S.pend.rev = v; return ''; }, { rest: 1, ph: '<0-65535>' }),
      C_('instance', (S, a, n) => cfgMstInst(S, a, n), { rest: 1, ph: '<1-4094> vlan <1-4094>' }),
      C_('show pending', S => mstShow(S.pend, 'Pending MST configuration')),
      C_('show current', S => mstShow(R(S).stp.mst, 'Current MST configuration')),
      C_('abort', S => { S.pend = null; S.mode = 'conf'; return ''; }),
      C_('exit', S => { mstApply(S); S.mode = 'conf'; return ''; }),
      C_('end', S => { mstApply(S); return endCfg(S); }),
    ],
  });
  return SW;
}
function endCfg(S) { if (S.mode === 'mst') mstApply(S); S.mode = 'priv'; S.ifs = []; S.ctx = null; if (!S.L.boot) emit(S.L, S.rn, `%SYS-5-CONFIG_I: Configured from console by quentin on vty0 (10.80.99.21)`); return ''; }
let CMDS = null;
const cmdList = (S, mode) => { CMDS ||= buildCmds(); return CMDS[mode || S.mode] || []; };

// ---------------------------------------------------------------- exécution d'une ligne
const EXEC_KW = ['archive', 'cd', 'clear', 'clock', 'configure', 'connect', 'copy', 'debug', 'delete', 'dir', 'disable', 'disconnect', 'enable', 'erase', 'exit', 'logout', 'more', 'ping', 'reload', 'send', 'set', 'setup', 'show', 'ssh', 'systat', 'telnet', 'terminal', 'traceroute', 'undebug', 'verify', 'where', 'write'];
// commandes réelles que ce cours ne simule pas : on le dit, au lieu d'accuser la syntaxe
const REAL = /^(router |standby |vrrp |monitor (session|capture)|access-list |ip (dhcp|access-list|nat|arp|igmp|device|verify)|snmp-server|storm-control|switchport (port-security|block|protected|private-vlan)|pagp |power |auto qos|traceroute |test |debug |policy-map|class-map|service-policy|aaa |network-policy|show (platform|pagp|ip ospf|power|storm|port-security|inventory|environment|stackwise|redundancy|vlan mtu|vlan internal|tech|archive|ip dhcp|loopdetect|auto|network-policy)|line |logging |ntp |vlan (access-map|internal|filter)|stackwise|switch \d|spanning-tree bridge|loopdetect|errdisable flap)/i;
function iosExec(S, line) {
  const L = S.L;
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); if (!L.boot) compute(L); return { out: o || '' }; }
  // une barre ouvre un filtre si un mot-clé la suit ; sinon elle appartient à l'expression régulière (« include rate|drops »)
  const [cmd, ...pipes] = line.split(/\|(?=\s*(?:inc(?:lude)?|exc(?:lude)?|beg(?:in)?|sec(?:tion)?|count|i|b|s)(?:\s|$))/i);
  let toks = tokenize(cmd); if (!toks.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) {
    const save = S.mode, ifs = S.ifs; S.mode = 'priv'; const r = iosExec(S, toks.slice(1).join(' ') + (pipes.length ? '|' + pipes.join('|') : '')); if (S.mode === 'priv') { S.mode = save; S.ifs = ifs; } return r;
  }
  let neg = false;
  if (toks[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: INC.trim() }; }
  if (toks[0].toLowerCase() === 'default' && isCfg(mode) && toks[1] && /^int/i.test(toks[1])) return { out: defaultIf(S, toks.slice(2)) };
  if ((mode === 'exec' || mode === 'priv') && toks.length === 1 && EXEC_KW.filter(k => k.startsWith(toks[0].toLowerCase())).length > 1 && !EXEC_KW.includes(toks[0].toLowerCase())) return { out: `% Ambiguous command:  "${line.trim()}"` };
  let res = resolveCmd(cmdList(S, mode), toks);
  if (!res.c && !['exec', 'priv', 'conf'].includes(mode)) {
    const r2 = resolveCmd(cmdList(S, 'conf'), toks); if (r2.c) { if (mode === 'mst') mstApply(S); S.mode = 'conf'; S.ifs = []; S.ctx = null; res = r2; }
  }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(cmdList(S, 'priv'), toks); if (r3.c) return { out: caret(S, cmd, 0).replace(/\n$/, '') }; }
  if (!res.c && toks.length > 1 && REAL.test(toks.join(' ')) && mode !== 'exec') return { out: NOSIM };
  if (!res.c) {
    if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` };
    if (res.err === 'inc') return { out: INC };
    return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)).replace(/\n$/, '') };
  }
  let o = res.c.f(S, res.args, neg);
  // depuis un sous-mode, une commande refusée est retentée en configuration globale, comme le fait IOS
  const bad = x => x === INV || (x && typeof x === 'object' && x.caret != null);
  if (bad(o) && isCfg(mode) && mode !== 'conf') {
    const r2 = resolveCmd(cmdList(S, 'conf'), toks); if (r2.c && r2.c !== res.c) { const keep = [S.mode, S.ifs, S.ctx]; S.mode = 'conf'; const o2 = r2.c.f(S, r2.args, neg); if (bad(o2)) [S.mode, S.ifs, S.ctx] = keep; else { o = o2; res = r2; if (mode === 'mst') mstApply(S); if (S.mode === 'conf') { S.ifs = []; S.ctx = null; } } }
  }
  let ask = null;
  if (o && typeof o === 'object' && !Array.isArray(o)) { if (o.caret != null) o = caret(S, (neg ? 'no ' : '') + cmd, o.caret + res.c.w.length + (neg ? 1 : 0)).replace(/\n$/, ''); else { ask = o.ask; o = ''; } }
  if (o === INV) o = caret(S, (neg ? 'no ' : '') + cmd, Math.max(0, tokenize(cmd).length - 1) + (neg ? 1 : 0)).replace(/\n$/, '');
  o = o || '';
  if (pipes.length && o) o = applyPipes(o, pipes);
  if (isCfg(mode) && !L.boot) { R(S).saved = false; compute(L); }
  else if (!L.boot && /^(clear|copy|write|udld)$/.test(res.c.w[0])) compute(L);
  return { out: o, ask, ok: true };
}
function defaultIf(S, a) {
  const d = R(S); const l = parseRange(d, a.join(' ')); if (!l) return a.length ? caret(S, 'default interface ' + a.join(' '), 2).trim() : INC;
  for (const n of l) { const keep = d.ifs[n].err; d.ifs[n] = Object.assign(mkPort(), n.startsWith('Vl') ? { sw: false, svi: true } : {}); d.ifs[n].err = keep; }
  if (!S.L.boot) { d.saved = false; compute(S.L); }
  return l.map(n => `Interface ${longIf(n)} set to default configuration`).join('\n');
}
function iosWords(S, line) {
  const ends = /\s$/.test(line) || line === '';
  let toks = tokenize(line), list = cmdList(S);
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = cmdList(S, 'priv'); }
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase();
  const opts = new Map();
  for (const c of list) {
    const w = c.w, n = Math.min(prev.length, w.length);
    let ok = true; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; }
    if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest && prev.length === w.length) { (c.sub || []).forEach(([s, dsc]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, dsc); }); if (c.ph && !part) opts.set(c.ph, ''); }
    if (prev.length === w.length && !part && !c.ph && !(c.sub && c.rest)) opts.set('<cr>', '');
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
  const o = [...iosWords(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' ';
  const iff = normIf(last); if (iff && /\d/.test(last) && longIf(iff) !== last && R(S).ifs[iff]) return line.slice(0, line.length - last.length) + longIf(iff) + ' ';
  if (o.length > 1) { const common = o.reduce((acc, x) => { let k = 0; while (k < acc.length && acc[k] === x[k]) k++; return acc.slice(0, k); }); if (common.length > last.length) return line.slice(0, line.length - last.length) + common; }
  return null;
}
X.CLI.session = iosSession; X.CLI.exec = iosExec;

const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// ================================================================ serveurs Linux : de quoi prouver une MTU et lire son voisin
const LNX = ['clear', 'exit', 'help', 'hostname', 'ip', 'lldpctl', 'ping'];
function lnxExec(S, line) {
  const L = S.L, h = S.rn, t = tokenize(line), n = X.hostNet(L, h), H = X.HOSTS[h]; if (!t.length) return { out: '' };
  if (t[0] === 'sudo') t.shift(); const c = t[0], up = X.api.hostVlan(L, h) != null;
  if (c === 'clear') return { out: '', clear: true }; if (c === 'hostname') return { out: h }; if (c === 'exit') return { out: 'déconnexion' };
  if (c === 'help') return { out: 'Commandes utiles ici : ping [-c N] [-M do] [-s OCTETS] ADRESSE, ip addr, ip link, ip route, ip neigh, lldpctl, clear' };
  if (c === 'ip') {
    const v6 = t.includes('-6'), w = (t.filter(x => x[0] !== '-')[1] || ''), link = `2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu ${H.mtu || 1500} qdisc mq state ${up ? 'UP' : 'DOWN'} group default qlen 1000\n    link/ether ${X.macHex(H.mac).match(/../g).join(':')} brd ff:ff:ff:ff:ff:ff`;
    if (/^a/.test(w)) return { out: `${link}\n    inet ${n.v4}/24 brd ${n.v4.replace(/\d+$/, '255')} scope global eth0\n    inet6 ${n.v6}/64 scope global \n       valid_lft forever preferred_lft forever` };
    if (/^l/.test(w)) return { out: link }; if (/^r/.test(w)) return { out: v6 ? `${n.v6.replace(/::.*/, '::/64')} dev eth0 proto kernel metric 256 pref medium\ndefault via ${n.g6} dev eth0 metric 1024 pref medium` : `default via ${n.g4} dev eth0 proto static\n${n.v4.replace(/\d+$/, '0')}/24 dev eth0 proto kernel scope link src ${n.v4}` };
    if (/^n/.test(w)) { const g = X.trace(L, 'H:' + h, X.AD(n.g4), {}); const e = g.ok && X.epInfo(L, g.node); return { out: `${n.g4} dev eth0 ${e ? 'lladdr ' + X.macHex(e.mac).match(/../g).join(':') + ' REACHABLE' : 'FAILED'}` }; }
    return { out: 'Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\nwhere  OBJECT := { address | link | neighbour | route }' };
  }
  if (c === 'lldpctl') {
    const l = L.links.map(x => x.a.d === h ? x.b : x.b.d === h ? x.a : null).find(Boolean), d = l && L.D[l.d], i = d && d.ifs && d.ifs[l.p]; const hd = '-------------------------------------------------------------------------------\nLLDP neighbors:\n-------------------------------------------------------------------------------';
    if (!i || !d.lldp || !i.lldpT || !up) return { out: hd };
    return { out: `${hd}\nInterface:    eth0, via: LLDP, RID: 1, Time: 0 day, 00:41:12\n  Chassis:     \n    ChassisID:    mac ${X.macHex(d.mac).match(/../g).join(':')}\n    SysName:      ${d.host}\n    Capability:   Bridge, on\n    Capability:   Router, on\n  Port:        \n    PortID:       ifname ${l.p}\n    PortDescr:    ${i.desc || longIf(l.p)}\n    TTL:          120\n  VLAN:         ${i.mode === 'access' ? i.acc : i.native}, pvid: yes\n-------------------------------------------------------------------------------` };
  }
  if (c === 'ping' || c === 'ping6') {
    let cnt = 4, s = 56, df = false, dst = null;
    for (let k = 1; k < t.length; k++) { const a = t[k]; if (a === '-c') cnt = Math.max(1, Math.min(10, +t[++k] || 1)); else if (a === '-s') { s = +t[++k]; if (!(s >= 0 && s <= 65507)) return { out: `ping: argument invalide: '${t[k]}'` }; } else if (a === '-M') { const m = t[++k]; if (!['do', 'dont', 'want'].includes(m)) return { out: 'ping: argument invalide pour -M : do, want ou dont' }; df = m === 'do'; } else if (/^-(4|6|n|q)$/.test(a)) continue; else if (a[0] === '-') return { out: `ping: option invalide -- '${a.slice(1)}'` }; else dst = a; }
    if (!dst) return { out: 'ping: usage error: Destination address required' };
    if (X.HOSTS[dst]) dst = X.hostNet(L, dst)[t.includes('-6') ? 'v6' : 'v4']; const A2 = X.AD(dst); if (!A2) return { out: `ping: ${dst}: Name or service not known` };
    const sz = s + (A2.f === 6 ? 48 : 28), r = X.ping(L, h, A2, { size: sz, df }), o = [`PING ${dst}(${dst}) ${s}${A2.f === 6 ? ' data bytes' : `(${sz}) bytes of data.`}`]; if (A2.f === 4) o[0] = `PING ${dst} (${dst}) ${s}(${sz}) bytes of data.`;
    ev(L, 'ping', { d: h, dst: A2.f === 6 ? X.f6(A2.n) : dst, ok: !!r.ok, size: sz, df }); if (r.giant) { const g = PK(r.at[0], r.at[1]); L.st.gi[g] = (L.st.gi[g] || 0) + cnt; }
    const ttl = r.ok ? (X.trace(L, 'H:' + h, A2, { size: 64 }).segs.length > 1 ? 63 : 64) : 0;
    for (let k = 1; k <= cnt; k++) { if (r.ok) o.push(`${s + 8} bytes from ${dst}: icmp_seq=${k} ttl=${ttl} time=0.${210 + k * 13} ms`); else if (r.why === 'local') o.push(`ping: local error: message too long, mtu=${r.mtu}`); else if (r.why === 'frag' && !r.back) o.push(`From ${A2.f === 6 ? n.g6 : n.g4} icmp_seq=${k} ${A2.f === 6 ? `Packet too big: mtu=${r.mtu}` : `Frag needed and DF set (mtu = ${r.mtu})`}`); }
    const e = r.ok || !/local|frag/.test(r.why) ? 0 : cnt; o.push('', `--- ${dst} ping statistics ---`, `${cnt} packets transmitted, ${r.ok ? cnt : 0} received, ${e ? `+${e} errors, ` : ''}${r.ok ? 0 : 100}% packet loss, time ${(cnt - 1) * 1001}ms`); if (r.ok) o.push('rtt min/avg/max/mdev = 0.223/0.241/0.262/0.014 ms');
    return { out: o.join('\n') };
  }
  return { out: `-bash: ${c} : commande introuvable` };
}

// ================================================================ terminaux
function session(L, name) {
  const d = L.D[name]; L.R[name] = L.R[name] || { out: [] };
  if (d && d.kind === 'host' && X.HOSTS[name].linux) return { L, rn: name, kind: 'lnx', mode: 'lnx', ifs: [], noHelpKey: true };
  if (!d || d.kind !== 'sw') return { L, rn: name, kind: 'none', mode: 'exec', ifs: [] };
  return iosSession(L, name);
}
function prompt(S) { return S.kind === 'ios' ? iosPrompt(S) : S.kind === 'lnx' ? `quentin@${S.rn}:~$ ` : '> '; }
function exec(S, line) {
  if (S.kind === 'lnx') { try { return lnxExec(S, String(line || '')); } catch (e) { return { out: 'Erreur interne du simulateur : ' + e.message }; } }
  if (S.kind !== 'ios') return { out: 'Cet équipement n\'a pas de console.' };
  try { return iosExec(S, String(line || '')); } catch (e) { return { out: '% Erreur interne du simulateur : ' + e.message }; }
}
function complete(S, line) { if (S.kind === 'lnx') { const o = LNX.filter(x => line && x.startsWith(line)); return o.length === 1 ? o[0] + ' ' : null; } return S.kind === 'ios' ? iosComplete(S, line) : null; }
function help(S, line) { return S.kind === 'ios' ? iosHelp(S, line) : ''; }
function classify(t) {
  if (/^\*\w{3} \d+ [\d:.]+: %(PM-4-ERR_DISABLE|UDLD-4|SPANTREE-2-(LOOPGUARD_BLOCK|BLOCK|ROOTGUARD_BLOCK|RECV_PVID|CHNL|PVSTSIM_FAIL)|SW_MATM-4|CDP-4-NATIVE|DTP-5|SPANTREE-7|EC-5-CANNOT|EC-5-L3DONT)/.test(t)) return 'err';
  if (/^\*\w{3} \d+ [\d:.]+: %/.test(t)) return 'log';
  if (/^Success rate is 100 percent|^!!!!!$|^\.!!!!$|^\[OK\]$| 0% packet loss/.test(t)) return 'okk';
  if (/^Success rate is 0 percent|^\.\.\.\.\.$|^M\.M\.M$|^BBBBB$|100% packet loss|Frag needed|Packet too big|message too long/.test(t)) return 'err';
  if (/^(%|Command rejected|Conflict between|Total secure mac-addresses|Default VLAN|VTP VLAN configuration not allowed)/.test(t) || /^\s*\^$/.test(t)) return 'err';
  if (/ (BKN\*|BLK) | Dispute/.test(t) || /\((s|I|D|H|w)\)/.test(t) && /^\d+\s+Po\d/.test(t) || /err-disabled/.test(t)) return 'chg';
  return null;
}

// ================================================================ onglets et légende
function tabInfo(L, rn) {
  const d = L.D[rn]; if (!d) return { ok: false, label: '' };
  if (d.kind === 'host') return { ok: X.api.hostVlan(L, rn) != null, label: X.HOSTS[rn].role };
  const err = Object.values(d.ifs).filter(i => i.err).length;
  if (err) return { ok: false, label: `${err} port${err > 1 ? 's' : ''} err-disabled` };
  if (Object.values(L.c.storm).some(s => s.ports.some(([x]) => x === rn))) return { ok: false, label: 'tempête de diffusion' };
  if (L.c.flood.some(f => f.ports.some(([x]) => x === rn))) return { ok: false, label: 'trafic inondé' };
  const roots = Object.entries(L.c.stp[rn] || {}).filter(([k, t]) => t.root === t.bid && Object.keys(t.ports).length).map(([k]) => k);
  const mode = d.stp.mode === 'mst' ? 'MST' : d.stp.mode === 'pvst' ? 'PVST+' : 'Rapid PVST+';
  if (roots.length) return { ok: true, label: `${mode} · racine ${roots.length > 2 ? roots.length + ' arbres' : roots.map(k => (k[0] === 'm' ? 'MST' : 'VLAN ') + k.slice(1)).join(', ')}` };
  return { ok: true, label: mode };
}
const legend = '<span class="full">transmet</span><span class="two">bloqué par STP</span><span class="stuck">boucle ou incohérence</span><span class="idle">VLAN non transporté</span><span class="down">coupé ou err-disabled</span>';

// ================================================================ topologie (positions 760×300, dessinées dans un viewBox 760×400)
function swIcon(x, y, cls) { return `<g class="kc-swi ${cls || ''}"><rect x="${x - 30}" y="${y - 14}" width="60" height="28" rx="6"/><path d="M${x - 18},${y - 4}h30l-5,-4M${x + 18},${y + 5}h-30l5,4"/></g>`; }
function hostIcon(x, y, cls) { return `<g class="kc-hst ${cls || ''}"><rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y + 10}v5"/></g>`; }
function dumbIcon(x, y) { return `<g class="kc-dmb"><rect x="${x - 22}" y="${y - 9}" width="44" height="18" rx="4"/><circle cx="${x - 11}" cy="${y}" r="2.5"/><circle cx="${x - 3}" cy="${y}" r="2.5"/><circle cx="${x + 5}" cy="${y}" r="2.5"/><circle cx="${x + 13}" cy="${y}" r="2.5"/></g>`; }
function endInfo(L, dn, ifn, v) {
  const d = L.D[dn]; if (!d || d.kind !== 'sw') return null;
  const i = d.ifs[ifn]; if (i.err) return { st: 'down', txt: 'err-disabled' };
  const lp = X.logical(L, dn, ifn); const o3 = L.c.O[dn + '|' + lp]; if (o3 && o3.up && o3.mode === 'routed') return { st: 'full', txt: 'routé' };
  const x = L.c.V[dn + '|' + lp];
  if (!x || !x.up) return { st: 'down', txt: '' };
  if (x.inc && x.inc[v]) return { st: 'stuck', txt: x.inc[v] + '_Inc' };
  if (!x.vl.includes(v)) return { st: 'idle', txt: '' };
  const s = X.vstate(L, dn, lp, v); if (!s) return { st: 'idle', txt: '' };
  if (s.inc) return { st: 'stuck', txt: s.inc + '_Inc' };
  const txt = s.role + (s.sts !== 'FWD' ? ' ' + s.sts : '');
  if (s.sts === 'BLK' || s.sts === 'LIS' || s.sts === 'LRN') return { st: 'two', txt };
  return { st: 'full', txt };
}
// Les positions des missions sont données dans un repère 760×300 ; on les étire verticalement (viewBox 760×400)
// pour laisser de la place aux étiquettes de ports, que l'on pose ensuite une à une à un endroit libre.
const VB = '0 0 760 400', SY = y => Math.round(y * 1.2 + 14);
const CW = { tif: 6.7, tnm: 8.4, sm: 7.4, trid: 6.7 }; // largeur moyenne d'un caractère (unités du svg)
const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function nodeBoxes(x, y, kind, name, sub) {
  const small = kind !== 'sw';
  const ic = kind === 'sw' ? [32, 16] : kind === 'dumb' ? [24, 11] : [19, 15];
  const nw = name.length * (small ? CW.sm : CW.tnm) / 2 + 3, sw = sub.length * CW.trid / 2 + 3;
  const ny = small ? 30 : 34, sy = small ? 43 : 48;
  return [[x - ic[0], y - ic[1], x + ic[0], y + ic[1]], [x - nw, y + ny - 13, x + nw, y + ny + 3], [x - sw, y + sy - 10, x + sw, y + sy + 3]];
}
// un poste est « bon » si son port d'accès transmet dans son VLAN
function hostUp(L, h) { const l = L.links.find(x => x.a.d === h || x.b.d === h); if (!l) return false; const p = l.a.d === h ? l.b : l.a; if (L.D[p.d].kind !== 'sw') return true; const v = X.api.hostVlan(L, h); return v != null && X.vfwd(L, p.d, X.logical(L, p.d, p.p), v); }
// « Te1/1/7, Te1/1/8 » devient « Te1/1/7-8 »
function portList(l) { const n = l.map(p => +p.split('/').pop()).sort((a, b) => a - b), pre = l[0].replace(/\d+$/, ''); return l.length > 1 && n[n.length - 1] - n[0] === n.length - 1 ? `${pre}${n[0]}-${n[n.length - 1]}` : l.length > 1 ? pre + n.join(',') : l[0]; }
function drawTopo(svg, lab, L, sel, RT, esc) {
  esc = esc || esc0;
  if (svg.getAttribute && svg.getAttribute('viewBox') !== VB) svg.setAttribute('viewBox', VB);
  const pos = {}; for (const [k, [x, y]] of Object.entries(lab.pos || {})) pos[k] = [x, SY(y)];
  const c = L.c; let s = '', labels = '';
  const v = lab.vlan || 10;
  const storm = Object.keys(c.storm).map(Number);
  // 1. nœuds : texte affiché et zones occupées
  const nodes = {}, boxes = [];
  for (const [dn, [x, y]] of Object.entries(pos)) {
    const d = L.D[dn]; if (!d) continue;
    let sub = '', root = false, inst = '';
    if (d.kind === 'sw') {
      const t = X.api.stp(L, dn, v); root = !!(t && t.root === t.bid && Object.keys(t.ports).length);
      inst = d.stp.mode === 'mst' ? 'MST' + X.mstInst(d, v) + ' · ' : '';
      sub = t && Object.keys(t.ports).length ? `${inst}${root ? 'racine · ' : ''}prio ${X.bidPrio(t.bid)}` : d.model;
    } else if (d.kind === 'dumb') sub = 'non administrable';
    else sub = X.hostNet(L, dn).v4;
    nodes[dn] = { x, y, d, sub, root, inst };
    boxes.push(...nodeBoxes(x, y, d.kind, dn, sub));
  }
  if (storm.length) boxes.push([150, 4, 610, 26]);
  // 2. liens et étiquettes de ports
  const pairs = {};
  for (const l of L.links) { const k = [l.a.d, l.b.d].sort().join('~'); (pairs[k] ||= []).push(l); }
  const toPlace = [];
  for (const grp of Object.values(pairs)) { const mine = []; grp.forEach((l, gi) => {
    const A = pos[l.a.d], B = pos[l.b.d]; if (!A || !B) return;
    const off = (gi - (grp.length - 1) / 2) * 12;
    const dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    const x1 = A[0] + nx * off, y1 = A[1] + ny * off, x2 = B[0] + nx * off, y2 = B[1] + ny * off;
    const P = c.P[l.a.d + '|' + l.a.p];
    const da = L.D[l.a.d], db = L.D[l.b.d];
    let st = 'full'; const ends = [];
    if (!P || !P.up) st = 'down';
    else {
      const hv = da.kind !== 'sw' && da.kind !== 'dumb' ? X.api.hostVlan(L, l.a.d) : db.kind !== 'sw' && db.kind !== 'dumb' ? X.api.hostVlan(L, l.b.d) : null;
      const vv = hv != null ? hv : v;
      for (const e of [l.a, l.b]) ends.push(endInfo(L, e.d, e.p, vv));
      const ss = ends.filter(Boolean).map(x => x.st);
      if (ss.includes('down')) st = 'down'; else if (ss.includes('stuck')) st = 'stuck'; else if (ss.includes('two')) st = 'two'; else if (ss.includes('idle')) st = 'idle';
      if (storm.length && [l.a, l.b].some(e => storm.some(sv => (c.storm[sv].ports || []).some(([dn, lp]) => dn === e.d && (lp === e.p || X.physOf(L, dn, lp).includes(e.p)))))) st = 'stuck';
    }
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${st}"/>`;
    [[l.a, x1, y1, 1], [l.b, x2, y2, -1]].forEach(([e, ox, oy, sg], k) => {
      const d = L.D[e.d]; if (!d || d.kind !== 'sw') return;
      const info = ends[k]; const err = d.ifs[e.p] && d.ifs[e.p].err;
      const P2 = c.P[e.d + '|' + e.p], po = P2 && P2.po && !err ? P2.po : '', flag = po ? '(' + P2.lacp + ')' : '';
      const ld = L.flows.length && P2 && P2.up ? X.loadOf(L, e.d, e.p) : 0, pc = ld ? Math.round(ld / X.speedOf(L, e.d, e.p) * 100) + ' %' : '';
      const l2 = err ? 'err-disabled' : [po, pc && !po && P2 && L.D[P2.peer.d].kind !== 'sw' ? '' : info && info.txt, pc].filter(Boolean).join(' ');
      const cls2 = err ? 'kc-err' : info && (info.st === 'two' || info.st === 'stuck') ? 'kc-blk' : '';
      mine.push({ k, port: e.p, tail: flag ? ' ' + flag : '', ox, oy, ux: sg * dx / len, uy: sg * dy / len, len, l2, cls2, gi });
    });
  });
    // liens parallèles dans le même état : une seule étiquette par extrémité (« Te1/1/7-8 (P) », puis « Po1 Desg »)
    for (const k of [0, 1]) {
      const by = {}; for (const m of mine.filter(x => x.k === k)) (by[m.tail + '|' + m.l2 + '|' + m.cls2] ||= []).push(m);
      for (const g of Object.values(by)) toPlace.push(Object.assign({}, g[0], { l1: portList(g.map(x => x.port)) + g[0].tail, ox: g.reduce((a, x) => a + x.ox, 0) / g.length, oy: g.reduce((a, x) => a + x.oy, 0) / g.length }));
    }
  }
  // pose gloutonne : au plus près de son équipement, sans chevaucher icônes, noms ni étiquettes déjà posées
  const placed = [];
  for (const t of toPlace) {
    const w = Math.max(t.l1.length, t.l2.length) * CW.tif / 2 + 3, h = t.l2 ? 13 : 7;
    const box = (cx, cy) => [cx - w, cy - 7, cx + w, cy - 7 + 2 * h];
    const px = -t.uy, py = t.ux; let best = null, bestN = 1e9;
    for (let d = 26 + t.gi * 2; d <= t.len - 30 && bestN; d += 3) for (const o of [0, 13, -13]) {
      const cx = t.ox + t.ux * d + px * o, cy = t.oy + t.uy * d + py * o, bx = box(cx, cy);
      const n = boxes.filter(b => hit(b, bx)).length * 2 + placed.filter(b => hit(b, bx)).length + (d > t.len / 2 ? 0.5 : 0) + (o ? 0.25 : 0);
      if (n < bestN) { bestN = n; best = [cx, cy, bx]; if (!n) break; }
    }
    if (!best) { const d = t.len / 2, cx = t.ox + t.ux * d, cy = t.oy + t.uy * d; best = [cx, cy, box(cx, cy)]; }
    placed.push(best[2]);
    const [cx, cy, bx] = best;
    labels += `<rect x="${(bx[0] + 1).toFixed(1)}" y="${(bx[1] + 1).toFixed(1)}" width="${(bx[2] - bx[0] - 2).toFixed(1)}" height="${(bx[3] - bx[1] - 1).toFixed(1)}" rx="3" class="kc-tbg"/>`;
    labels += `<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" class="tif">${esc(t.l1)}</text>`;
    if (t.l2) labels += `<text x="${cx.toFixed(1)}" y="${(cy + 16).toFixed(1)}" class="tif kc-role ${t.cls2}">${esc(t.l2)}</text>`;
  }
  s += labels;
  s += `<text x="10" y="20" class="tarl kc-cap">Spanning tree affiché : VLAN ${v}</text>`;
  if (storm.length) s += `<text x="380" y="20" class="tarl kc-storm">Boucle active : tempête de diffusion dans le${storm.length > 1 ? 's' : ''} VLAN ${storm.join(', ')}</text>`;
  // 3. nœuds par-dessus les liens
  for (const [dn, n] of Object.entries(nodes)) {
    const { x, y, d, sub, root, inst } = n; const term = !!(lab.routers || {})[dn];
    let icon;
    if (d.kind === 'sw') icon = swIcon(x, y, root ? 'root' : '');
    else if (d.kind === 'dumb') icon = dumbIcon(x, y);
    else icon = hostIcon(x, y, hostUp(L, dn) ? '' : 'bad');
    const small = d.kind !== 'sw';
    const bb = nodeBoxes(x, y, d.kind, dn, sub), tb = [Math.min(bb[1][0], bb[2][0]), bb[1][1], Math.max(bb[1][2], bb[2][2]), bb[2][3]];
    const bg = `<rect x="${tb[0].toFixed(1)}" y="${tb[1].toFixed(1)}" width="${(tb[2] - tb[0]).toFixed(1)}" height="${(tb[3] - tb[1]).toFixed(1)}" rx="4" class="kc-tbg"/>`;
    const subTxt = root ? `${esc(inst)}<tspan class="kc-rootx">racine</tspan> · ${esc(sub.slice(inst.length + 9))}` : esc(sub);
    s += `<g class="tnode ${sel === dn ? 'sel' : ''} ${term ? '' : 'kc-passive'}" ${term ? `data-r="${dn}" tabindex="0" role="button" aria-label="Terminal de ${dn}${root ? ', racine du spanning tree' : ''}"` : ''}><circle cx="${x}" cy="${y + 6}" r="${small ? 26 : 38}" fill="transparent"/>${bg}${icon}<text x="${x}" y="${y + (small ? 30 : 34)}" class="tnm ${small ? 'sm' : ''}">${esc(dn)}</text><text x="${x}" y="${y + (small ? 43 : 48)}" class="trid">${subTxt}</text></g>`;
  }
  svg.innerHTML = s;
}

G.ENGINE = {
  createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api,
  session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

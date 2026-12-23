/* Uptime — cours EIGRP et OSPF avancé : interpréteur Cisco IOS XE 17 (modes, abréviations, « ? », erreurs, sorties show)
   et adaptateur G.ENGINE. Le modèle et les protocoles sont dans sim.js ; les commandes OSPFv2 partent du moteur du cours OSPF. */
(function (G) {
'use strict';
const X = G.IGP;
const { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, FULLM, classful, hash, now, stamp, normIf, longIf, bwOf, dlyOf, isDRT, p6, f6, U6, net6, pp6, k6, isLL, v6on, llAddr, ifIdx,
  mkIf, mkOspf, mkEigrp, mkO3, getArea, parseArea, compute, ev, ifUp, autoRid, lookup, walk, ping, lookup6, walk6, ping6, ifState } = X;
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const hms = s => { s = Math.max(0, Math.floor(s)); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const hex = (n, w) => '0x' + (n >>> 0).toString(16).toUpperCase().padStart(w, '0');

// ================================================================ grammaire des commandes
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', rtr: '(config-router)#', eig: '(config-router)#', r3: '(config-router)#', af6: '(config-router-af)#', rtr6: '(config-rtr)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const R = S => S.L.R[S.rn];
const INV = '__INV__', INC = '% Incomplete command.';
const parseIfArgs = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
const ipArg = s => ip2n(s);
const kw = (s, w, min = 1) => !!s && s.length >= min && w.startsWith(s.toLowerCase());
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', exit: 'Exit from the current mode', end: 'Exit from configure mode',
  interface: 'Select an interface to configure', router: 'Enable a routing process', hostname: 'Set system\'s network name', ip: 'Internet Protocol config commands', ipv6: 'IPv6 configuration commands', ospf: 'OSPF information', ospfv3: 'OSPFv3 information', eigrp: 'Enhanced Interior Gateway Routing Protocol (EIGRP)', neighbor: 'Neighbor list', neighbors: 'IP-EIGRP neighbors', topology: 'IP-EIGRP topology table', database: 'Database summary', route: 'Routing table', network: 'Enable routing on an IP network', area: 'OSPF area parameters',
  'router-id': 'router-id for this process', 'passive-interface': 'Suppress routing updates on an interface', redistribute: 'Redistribute information from another routing protocol', 'default-information': 'Control distribution of default information', 'summary-address': 'Configure IP address summaries', 'auto-cost': 'Calculate OSPF interface cost according to bandwidth', shutdown: 'Shutdown the selected interface', address: 'Set the IP address of an interface', cost: 'Interface cost', 'hello-interval': 'Time between HELLO packets', 'dead-interval': 'Interval after which a neighbor is declared dead', 'hold-time': 'Configures EIGRP-IPv4 hold time', priority: 'Router priority',
  authentication: 'Enable authentication', 'authentication-key': 'Authentication password (key)', 'message-digest-key': 'Message digest authentication password (key)', 'mtu-ignore': 'Ignores the MTU in DBD packets', mtu: 'Set IP Maximum Transmission Unit', bandwidth: 'Set bandwidth informational parameter', delay: 'Specify interface throughput delay', description: 'Interface specific description', 'running-config': 'Current operating configuration', brief: 'Brief summary of status and configuration', 'border-routers': 'Border and Boundary Router Information', 'virtual-links': 'Virtual link information', protocols: 'IP routing protocol process parameters and statistics', logging: 'Show the contents of logging buffers', interfaces: 'Interface status and configuration', version: 'System hardware and software status',
  debug: 'Debugging functions', undebug: 'Disable debugging functions', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', 'prefix-list': 'Build a prefix list', 'distribute-list': 'Filter networks in routing updates', 'maximum-paths': 'Forward packets over multiple paths', 'max-metric': 'Set maximum metric', copy: 'Copy from one file to another', write: 'Write running configuration to memory', terminal: 'Set terminal line parameters', 'log-adjacency-changes': 'Log changes in adjacency state', process: 'Reset OSPF process', timers: 'Adjust routing timers', compatible: 'Compatibility list', variance: 'Control load balancing variance', metric: 'Modify metrics and parameters for advertisement', distance: 'Define an administrative distance', 'auto-summary': 'Enable automatic network number summarization', 'address-family': 'Enter Address Family command mode', 'exit-address-family': 'Exit from Address Family configuration mode', 'unicast-routing': 'Enable unicast routing',
};
function C_(w, f, opt = {}) { return { w: w.split(' '), f, rest: !!opt.rest, sub: opt.sub || null, sub2: opt.sub2 || null, ph: opt.ph || null }; }
const ARG = (ph, sub, sub2) => ({ rest: 1, ph, sub, sub2 }); // sub : mots proposés ensuite, sub2 : après un premier argument
const AREASUB = [['range', 'Summarize routes matching address/mask (border routers only)'], ['filter-list', 'Filter networks between OSPF areas']];
const NETSUB = [['broadcast', 'Specify OSPF broadcast multi-access network'], ['non-broadcast', 'Specify OSPF NBMA network'], ['point-to-point', 'Specify OSPF point-to-point network'], ['point-to-multipoint', 'Specify OSPF point-to-multipoint network']];
const DBSUB3 = [['router', 'Router Link States'], ['network', 'Network Link States'], ['inter-area', 'Inter Area Link States'], ['prefix', 'Intra Area Prefix Link States'], ['link', 'Link (Type-8) Link States'], ['external', 'External Link States']];
const SHOW = [
  C_('show running-config', (S, a) => showRun(S, a), ARG(null, [['interface', 'Show interface configuration']])),
  C_('show version', S => showVersion(S)),
  C_('show ip interface brief', S => showIpIntBrief(S)),
  C_('show ip interface', (S, a) => showIpInt(S, a), ARG('<interface>')),
  C_('show ip route', (S, a) => showRoute(S, a), ARG(null, [['eigrp', 'Enhanced Interior Gateway Routing Protocol (EIGRP)'], ['ospf', 'Open Shortest Path First (OSPF)'], ['connected', 'Connected'], ['static', 'Static routes'], ['A.B.C.D', 'Network to display information about']])),
  C_('show ip eigrp neighbors', (S, a) => showENbr(S, a), ARG(null, [['detail', 'Show detailed peer information']])),
  C_('show ip eigrp topology', (S, a) => showETop(S, a), ARG(null, [['all-links', 'Show all links in topology table'], ['A.B.C.D/nn', 'IP prefix <network>/<length>, e.g., 192.168.0.0/16']])),
  C_('show ip eigrp interfaces', S => showEIf(S)),
  C_('show ip ospf', S => showOspf(S)),
  C_('show ip ospf neighbor', (S, a) => showNbr(S, a), ARG(null, [['detail', 'detail of all neighbors']])),
  C_('show ip ospf interface', (S, a) => showOIf(S, a), ARG(null, [['brief', 'Brief summary of OSPF interface']])),
  C_('show ip ospf database', (S, a) => showDb(S, a), ARG(null, [['router', 'Router Link States'], ['network', 'Network Link States'], ['summary', 'Network Summary Link States'], ['asbr-summary', 'ASBR Summary Link States'], ['external', 'External Link States'], ['nssa-external', 'NSSA External Link States'], ['self-originate', 'Self-originated link states'], ['database-summary', 'Summary of database']])),
  C_('show ip ospf border-routers', S => showBR(S)),
  C_('show ip ospf virtual-links', S => showVL(S)),
  C_('show ip protocols', S => showProto(S)),
  C_('show ip prefix-list', S => showPL(S)),
  C_('show ipv6 interface brief', S => showV6Brief(S)),
  C_('show ipv6 interface', (S, a) => showV6If(S, a), ARG('<interface>')),
  C_('show ipv6 route', (S, a) => showV6Route(S, a), ARG(null, [['ospf', 'Open Shortest Path First (OSPFv3)'], ['connected', 'Connected'], ['static', 'Static routes'], ['X:X:X:X::X/<0-128>', 'IPv6 prefix']])),
  C_('show ipv6 protocols', S => showV6Proto(S)),
  C_('show ipv6 prefix-list', S => showPL6(S)),
  ...['show ospfv3', 'show ipv6 ospf'].flatMap(w => [
    C_(w, S => showO3(S)),
    C_(w + ' neighbor', S => showO3Nbr(S)),
    C_(w + ' interface', (S, a) => showO3If(S, a), ARG(null, [['brief', 'Brief summary of OSPFv3 interface']])),
    C_(w + ' database', (S, a) => showO3Db(S, a), ARG(null, DBSUB3)),
    C_(w + ' border-routers', S => showO3BR(S)),
  ]),
  C_('show logging', S => showLog(S)),
  C_('show interfaces', (S, a) => showInterfaces(S, a), ARG('<interface>')),
  C_('show clock', () => { const d = stamp().slice(1, -2).split(' ').filter(Boolean); return `*${d[2]} UTC ${new Date().toDateString().slice(0, 3)} ${d[0]} ${d[1]} ${new Date().getFullYear()}`; }),
];
const EXEC_COMMON = [
  ...SHOW,
  C_('ping', (S, a) => doPing(S, a), ARG('A.B.C.D | X:X:X:X::X')),
  C_('traceroute', (S, a) => doTrace(S, a), ARG('A.B.C.D | X:X:X:X::X')),
  C_('terminal length', () => '', ARG('<0-512>')),
  C_('terminal monitor', () => ''),
  C_('exit', S => { S.mode = 'exec'; return ''; }),
];
const TO = (m, clr) => S => { S.mode = m; if (clr) S.ifn = null; return ''; };
const clearAsk = (q, f) => S => { S.pending = ans => { if (/^y(es)?$/i.test(ans)) f(S); return ''; }; return { ask: q }; };
const dbg = (S, k, v) => { R(S).dbg[k] = v; if (v) replayDbg(S, k); };
const undebug = S => { dbg(S, 'hello', false); dbg(S, 'adj', false); return 'All possible debugging has been turned off'; };
const CMD = {
  exec: [...EXEC_COMMON, C_('enable', TO('priv'))],
  priv: [...EXEC_COMMON,
    C_('enable', () => ''), C_('disable', TO('exec')),
    C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('clear ip ospf process', clearAsk('Reset ALL OSPF processes? [no]: ', S => clearProc(S))),
    C_('clear ospfv3 process', clearAsk('Reset selected OSPFv3 processes? [no]: ', S => clearO3(S))),
    C_('clear ipv6 ospf process', clearAsk('Reset ALL OSPFv3 processes? [no]: ', S => clearO3(S))),
    C_('clear ip eigrp neighbors', S => { const L = S.L, r = R(S); if (r.eigrp) { for (const k of Object.keys(L.st.en)) { const e = L.st.en[k]; if (e.rn === r.name) { X.emit(L, r.name, `%DUAL-5-NBRCHANGE: EIGRP-IPv4 ${e.as}: Neighbor ${e.ip} (${e.ifn}) is down: manually cleared`, true); delete L.st.en[k]; } } compute(L); } return ''; }, ARG('A.B.C.D')),
    C_('copy running-config startup-config', S => { S.pending = () => 'Building configuration...\n[OK]'; return { ask: 'Destination filename [startup-config]? ' }; }),
    C_('write memory', () => 'Building configuration...\n[OK]'), C_('write', () => 'Building configuration...\n[OK]'),
    C_('debug ip ospf hello', S => { dbg(S, 'hello', true); return 'OSPF hello debugging is on'; }),
    C_('debug ip ospf adj', S => { dbg(S, 'adj', true); return 'OSPF adjacency debugging is on'; }),
    C_('debug ospfv3 hello', S => { dbg(S, 'hello', true); return 'OSPFv3 hello events debugging is on'; }),
    C_('undebug all', undebug), C_('no debug all', undebug),
  ],
  conf: [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = R(S).name; return ''; } if (!a[0]) return INC; R(S).host = a[0]; return ''; }, ARG('WORD')),
    C_('interface', cfgInterface, ARG('<interface>')),
    C_('router ospf', cfgRouterOspf, ARG('<1-65535>')),
    C_('router eigrp', cfgRouterEigrp, ARG('<1-65535>  Autonomous System')),
    C_('router ospfv3', (S, a, n) => cfgO3Proc(S, a, n, 'v3'), ARG('<1-65535>')),
    C_('ipv6 router ospf', (S, a, n) => cfgO3Proc(S, a, n, 'legacy'), ARG('<1-65535>')),
    C_('ipv6 unicast-routing', (S, a, n) => { R(S).v6r = !n; return ''; }),
    C_('ipv6 prefix-list', cfgPL6, ARG('WORD [seq N] permit|deny X:X:X:X::X/<0-128> [ge N] [le N]')),
    C_('ipv6 route', cfgRoute6, ARG('X:X:X:X::X/<0-128> [<interface>] X:X:X:X::X')),
    C_('ip route', cfgIpRoute, ARG('A.B.C.D A.B.C.D A.B.C.D|<interface>')),
    C_('ip prefix-list', cfgPL, ARG('WORD [seq N] permit|deny A.B.C.D/LEN [ge N] [le N]')),
    C_('ip routing', () => ''),
    C_('end', TO('priv')), C_('exit', TO('priv')),
  ],
  if: [
    C_('ip address', cfgIpAddr, ARG('A.B.C.D A.B.C.D')),
    C_('shutdown', cfgShut),
    C_('description', (S, a, n) => { curIf(S).desc = n ? '' : a.join(' '); return ''; }, ARG('LINE')),
    C_('bandwidth', (S, a, n) => { const v = +a[0]; if (n) { curIf(S).bw = null; return ''; } if (!a.length) return INC; if (!(v >= 1 && v <= 100000000)) return INV; curIf(S).bw = v; return ''; }, ARG('<1-100000000>  Bandwidth in kilobits')),
    C_('delay', (S, a, n) => { const v = +a[0]; if (n) { curIf(S).dly = null; return ''; } if (!a.length) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 16777215)) return INV; curIf(S).dly = v; return ''; }, ARG('<1-16777215>  Throughput delay (tens of microseconds)')),
    C_('negotiation auto', () => ''),
    C_('ip mtu', (S, a, n) => { if (n) { curIf(S).mtu = 1500; return ''; } const v = +a[0]; if (!(v >= 68 && v <= 1500)) return a.length ? INV : INC; curIf(S).mtu = v; return ''; }, ARG('<68-1500>')),
    C_('ip hello-interval eigrp', (S, a, n) => eIfNum(S, a, n, 'hello'), ARG('<1-65535> <1-65535>')),
    C_('ip hold-time eigrp', (S, a, n) => eIfNum(S, a, n, 'hold'), ARG('<1-65535> <1-65535>')),
    C_('ip summary-address eigrp', cfgESum, ARG('<1-65535> A.B.C.D A.B.C.D')),
    C_('ip ospf', cfgIpOspfArea, ARG('<1-65535> area <id>')),
    C_('ip ospf cost', (S, a, n) => ifNum(S, a, n, 'o', 'cost', 1, 65535), ARG('<1-65535>')),
    C_('ip ospf hello-interval', (S, a, n) => ifNum(S, a, n, 'o', 'hello', 1, 65535), ARG('<1-65535>  Seconds')),
    C_('ip ospf dead-interval', (S, a, n) => ifNum(S, a, n, 'o', 'dead', 1, 65535), ARG('<1-65535>  Seconds')),
    C_('ip ospf priority', (S, a, n) => { const r = ifNum(S, a, n, 'o', 'prio', 0, 255); if (n) curIf(S).o.prio = 1; return r; }, ARG('<0-255>')),
    C_('ip ospf network', (S, a, n) => cfgNetType(S, a, n, 'o'), ARG(null, NETSUB)),
    C_('ip ospf authentication', (S, a, n) => { const i = curIf(S); if (n) { i.o.auth = null; return ''; } const k = a[0]; if (!k) i.o.auth = 'plain'; else if (kw(k, 'message-digest')) i.o.auth = 'md5'; else if (kw(k, 'null')) i.o.auth = 'null'; else return INV; return ''; }, ARG(null, [['message-digest', 'Use message-digest authentication'], ['null', 'Use no authentication']])),
    C_('ip ospf authentication-key', (S, a, n) => { curIf(S).o.akey = n ? null : (a.join(' ').slice(0, 8) || null); return ''; }, ARG('LINE')),
    C_('ip ospf message-digest-key', cfgMd, ARG('<1-255> md5 LINE')),
    C_('ip ospf mtu-ignore', (S, a, n) => { curIf(S).o.mtuIgn = !n; return ''; }),
    C_('ipv6 address', cfgAddr6, ARG('X:X:X:X::X/<0-128> | X:X:X:X::X link-local')),
    C_('ipv6 enable', (S, a, n) => { curIf(S).v6en = !n; return ''; }),
    C_('ipv6 ospf', (S, a, n) => cfgIfO3(S, a, n, 'legacy'), ARG('<1-65535> area <id>')),
    C_('ospfv3', (S, a, n) => cfgIfO3(S, a, n, 'v3'), ARG('<1-65535> ipv6 area <id>')),
    ...['ipv6 ospf', 'ospfv3'].flatMap(w => [
      C_(w + ' cost', (S, a, n) => ifNum(S, a, n, 'o3', 'cost', 1, 65535), ARG('<1-65535>')),
      C_(w + ' hello-interval', (S, a, n) => ifNum(S, a, n, 'o3', 'hello', 1, 65535), ARG('<1-65535>  Seconds')),
      C_(w + ' dead-interval', (S, a, n) => ifNum(S, a, n, 'o3', 'dead', 1, 65535), ARG('<1-65535>  Seconds')),
      C_(w + ' priority', (S, a, n) => { const r = ifNum(S, a, n, 'o3', 'prio', 0, 255); if (n) curIf(S).o3.prio = 1; return r; }, ARG('<0-255>')),
      C_(w + ' network', (S, a, n) => cfgNetType(S, a, n, 'o3'), ARG(null, NETSUB)),
    ]),
    C_('exit', TO('conf', 1)), C_('end', TO('priv', 1)),
  ],
  eig: [
    C_('eigrp router-id', (S, a, n) => { const e = R(S).eigrp; if (n) { e.rid = null; e.arid = null; return ''; } const ip = ipArg(a[0]); if (ip == null) return a.length ? INV : INC; e.rid = ip; return ''; }, ARG('A.B.C.D')),
    C_('eigrp stub', cfgStub, ARG(null, [['connected', 'Do advertise connected routes'], ['summary', 'Do advertise summary routes'], ['static', 'Do advertise static routes'], ['receive-only', 'Set receive only neighbor']])),
    C_('eigrp log-neighbor-changes', () => ''),
    C_('network', cfgENet, ARG('A.B.C.D [A.B.C.D wildcard]')),
    C_('passive-interface', (S, a, n) => cfgPassive(S, a, n, R(S).eigrp), ARG('<interface>', [['default', 'Suppress routing updates on all interfaces']])),
    C_('variance', (S, a, n) => num(S, a, n, 1, 128, 1, v => { R(S).eigrp.variance = v; }), ARG('<1-128>  Metric variance multiplier')),
    C_('maximum-paths', (S, a, n) => num(S, a, n, 1, 32, 4, v => { R(S).eigrp.maxPaths = v; }), ARG('<1-32>  Number of paths')),
    C_('metric weights', (S, a, n) => { const e = R(S).eigrp; if (n) { e.k = [1, 0, 1, 0, 0]; return ''; } const v = a.map(Number); if (v.length < 6) return INC; if (v[0] !== 0 || v.some(z => !(Number.isInteger(z) && z >= 0 && z <= 255))) return INV; e.k = v.slice(1, 6); return ''; }, ARG('0 K1 K2 K3 K4 K5')),
    C_('distance eigrp', (S, a, n) => { const e = R(S).eigrp; if (n) { e.adInt = 90; e.adExt = 170; return ''; } if (a.length < 2) return INC; const [i, x] = a.map(Number); if (![i, x].every(v => v >= 1 && v <= 255)) return INV; e.adInt = i; e.adExt = x; return ''; }, ARG('<1-255> <1-255>  internal, external')),
    C_('redistribute', (S, a, n) => cfgSimpleRedist(S, a, n, R(S).eigrp), ARG(null, [['static', 'Static routes'], ['connected', 'Connected']])),
    C_('auto-summary', (S, a, n) => n ? '' : '% (simulateur) auto-summary est désactivé par défaut et n\'est pas modélisé'),
    C_('exit', TO('conf')), C_('end', TO('priv')),
  ],
  rtr: [
    C_('router-id', (S, a, n) => cfgRid(S, a, n), ARG('A.B.C.D')),
    C_('network', cfgNetwork, ARG('A.B.C.D A.B.C.D area <id>')),
    C_('passive-interface', (S, a, n) => cfgPassive(S, a, n, ospf(S)), ARG('<interface>', [['default', 'Suppress routing updates on all interfaces']])),
    C_('area', cfgArea, ARG('<0-4294967295>', null, [...AREASUB, ['stub', 'Specify a stub area'], ['nssa', 'Specify a NSSA area'], ['authentication', 'Enable authentication'], ['default-cost', 'Set the summary default-cost of a NSSA/stub area'], ['virtual-link', 'Define a virtual link and its parameters']])),
    C_('auto-cost reference-bandwidth', (S, a, n) => cfgRef(S, a, n, ospf(S), 'OSPF'), ARG('<1-4294967>  The reference bandwidth in terms of Mbits per second')),
    C_('default-information originate', (S, a, n) => cfgDefOrig(S, a, n, ospf(S)), ARG(null, [['always', 'Always advertise default route'], ['metric', 'OSPF default metric'], ['metric-type', 'OSPF metric type for default routes']])),
    C_('redistribute', cfgRedist, ARG(null, [['static', 'Static routes'], ['connected', 'Connected']])),
    C_('summary-address', cfgSumAddr, ARG('A.B.C.D A.B.C.D [not-advertise]')),
    C_('neighbor', (S, a, n) => { const ip = ipArg(a[0]); if (ip == null) return INV; const o = ospf(S); o.nbrs = o.nbrs.filter(x => x !== ip); if (!n) o.nbrs.push(ip); return ''; }, ARG('A.B.C.D')),
    C_('maximum-paths', (S, a, n) => num(S, a, n, 1, 32, 4, v => { ospf(S).maxPaths = v; }), ARG('<1-32>  Number of paths')),
    C_('distance', (S, a, n) => num(S, a, n, 1, 255, 110, v => { ospf(S).dist = v; }), ARG('<1-255>  Administrative distance')),
    C_('max-metric router-lsa', (S, a, n) => { ospf(S).maxMetric = !n; return ''; }, ARG(null)),
    C_('distribute-list prefix', (S, a, n) => { if (n) { ospf(S).dlIn = null; return ''; } if (!a[0] || !a[1]) return INC; if (!/^in$/i.test(a[1])) return INV; ospf(S).dlIn = a[0]; return ''; }, ARG('WORD in')),
    C_('log-adjacency-changes', () => '', ARG(null)),
    C_('timers throttle spf', (S, a) => { const v = a.map(Number); if (v.length !== 3 || v.some(x => !(x >= 1))) return INV; ospf(S).spf = v; return ''; }, ARG('<start> <hold> <max>')),
    C_('compatible rfc1583', (S, a, n) => { ospf(S).rfc1583 = !n; return ''; }),
    C_('exit', TO('conf')), C_('end', TO('priv')),
  ],
};
const O3CMD = [
  C_('router-id', cfgRid3, ARG('A.B.C.D')),
  C_('passive-interface', (S, a, n) => cfgPassive(S, a, n, R(S).o3), ARG('<interface>', [['default', 'Suppress routing updates on all interfaces']])),
  C_('auto-cost reference-bandwidth', (S, a, n) => cfgRef(S, a, n, R(S).o3, 'OSPFv3'), ARG('<1-4294967>  The reference bandwidth in terms of Mbits per second')),
  C_('maximum-paths', (S, a, n) => num(S, a, n, 1, 32, 4, v => { R(S).o3.maxPaths = v; }), ARG('<1-32>  Number of paths')),
];
const O3AF = [
  C_('area', cfgArea3, ARG('<0-4294967295>', null, AREASUB)),
  C_('default-information originate', (S, a, n) => cfgDefOrig(S, a, n, R(S).o3), ARG(null, [['always', 'Always advertise default route']])),
  C_('redistribute', (S, a, n) => cfgSimpleRedist(S, a, n, R(S).o3), ARG(null, [['static', 'Static routes'], ['connected', 'Connected']])),
];
CMD.r3 = [...O3CMD,
  C_('address-family ipv6 unicast', S => { R(S).o3.af = true; S.mode = 'af6'; return ''; }),
  C_('address-family ipv6', S => { R(S).o3.af = true; S.mode = 'af6'; return ''; }),
  C_('address-family ipv4 unicast', () => '% (simulateur) seule la famille d\'adresses IPv6 est modélisée'),
  C_('exit', TO('conf')), C_('end', TO('priv'))];
CMD.af6 = [...O3CMD, ...O3AF, C_('exit-address-family', TO('r3')), C_('exit', TO('r3')), C_('end', TO('priv'))];
CMD.rtr6 = [...O3CMD, ...O3AF, C_('exit', TO('conf')), C_('end', TO('priv'))];
const curIf = S => R(S).ifs[S.ifn];
const ospf = S => R(S).ospf;
const alive = S => S.mode === 'if' ? curIf(S) : S.mode === 'rtr' ? ospf(S) : S.mode === 'eig' ? R(S).eigrp : ['r3', 'af6', 'rtr6'].includes(S.mode) ? R(S).o3 : true;

// ================================================================ configuration
function num(S, a, n, lo, hi, def, set) { if (n) { set(def); return ''; } if (!a.length) return INC; const v = +a[0]; if (!(Number.isInteger(v) && v >= lo && v <= hi)) return INV; set(v); return ''; }
function ifNum(S, a, n, g, f, lo, hi) { return n ? (curIf(S)[g][f] = null, '') : num(S, a, n, lo, hi, null, v => { curIf(S)[g][f] = v; }); }
function eIfNum(S, a, n, f) { const i = curIf(S); if (!(+a[0] >= 1)) return a.length ? INV : INC; if (n) { i.e[f] = null; return ''; } if (!a[1]) return INC; if (!(+a[1] >= 1 && +a[1] <= 65535)) return INV; i.e[f] = +a[1]; return ''; }
function cfgESum(S, a, n) {
  const as = +a[0], ip = ipArg(a[1]), m = ipArg(a[2]); if (a.length < 3) return INC; if (!(as >= 1 && as <= 65535) || ip == null || m == null || !validMask(m)) return INV;
  const i = curIf(S), p = netOf(ip, m); i.e.sum = i.e.sum.filter(s => !(s.as === as && s.p === p && s.m === m)); if (!n) i.e.sum.push({ as, p, m }); return '';
}
function cfgRouterEigrp(S, a, n) {
  const as = +a[0]; if (!a.length) return INC;
  if (!(Number.isInteger(as) && as >= 1 && as <= 65535)) return /^[a-z]/i.test(a[0]) ? '% (simulateur) seul le mode classique « router eigrp <AS> » est modélisé' : INV;
  const r = R(S); if (n) { if (r.eigrp && r.eigrp.as === as) r.eigrp = null; return ''; }
  if (r.eigrp && r.eigrp.as !== as) return `% (simulateur) un seul processus EIGRP par routeur (déjà : eigrp ${r.eigrp.as})`;
  if (!r.eigrp) r.eigrp = mkEigrp(as); S.mode = 'eig'; return '';
}
function cfgENet(S, a, n) {
  const ip = ipArg(a[0]); if (ip == null) return a.length ? INV : INC;
  let wc = a[1] ? ipArg(a[1]) : (~classful(ip)) >>> 0; if (wc == null) return INV;
  const cl = !a[1]; const e = R(S).eigrp; if (wc && validMask(wc) && !validMask(~wc >>> 0)) wc = (~wc) >>> 0; // IOS accepte un masque et l'inverse
  const nip = (ip & ~wc) >>> 0; e.nets = e.nets.filter(x => !(x.ip === nip && x.wc === wc)); if (!n) e.nets.push({ ip: nip, wc, cl }); return '';
}
function cfgStub(S, a, n) {
  const e = R(S).eigrp; if (n) { e.stub = null; return ''; }
  if (!a.length) { e.stub = { connected: true, summary: true }; return ''; }
  const s = {}; for (const w of a) { const k = ['connected', 'summary', 'static', 'receive-only'].find(z => kw(w, z)); if (!k) return INV; s[k] = true; } e.stub = s; return '';
}
function cfgSimpleRedist(S, a, n, o) { const k = ['static', 'connected'].find(z => kw(a[0], z)); if (!k) return a.length ? '% (simulateur) seules les redistributions static et connected sont modélisées' : INC; if (n) delete o.redist[k]; else o.redist[k] = true; return ''; }
function cfgRef(S, a, n, o, nm) { return num(S, a, n, 1, 4294967, 100, v => { o.refbw = v; }) || (n ? '' : `% ${nm}: Reference bandwidth is changed.\n        Please ensure reference bandwidth is consistent across all routers.`); }
// ---- IPv6
function cfgAddr6(S, a, n) {
  const i = curIf(S); if (n && !a.length) { i.v6 = []; i.ll = null; return ''; } if (!a.length) return INC;
  if (kw(a[1], 'link-local', 2)) { const v = p6(a[0]); if (v == null || !isLL(v)) return '% Invalid link-local address'; i.ll = n ? null : f6(v); return ''; }
  const q = pp6(a[0]); if (!q) return INV; if (isLL(q.n)) return INV;
  const k = f6(q.n) + '/' + q.l; if (n) { i.v6 = i.v6.filter(z => z !== k); return ''; }
  for (const o of Object.values(R(S).ifs)) if (o !== i) for (const z of o.v6.map(pp6)) { const l = Math.min(z.l, q.l); if (net6(z.n, l) === net6(q.n, l)) return `%${longIf(i.name)}: Error: ${k6(q.n, q.l).toUpperCase()} is overlapping with ${k6(z.n, z.l).toUpperCase()} on ${longIf(o.name)}`; }
  if (!i.v6.includes(k)) i.v6.push(k); return '';
}
function cfgO3Proc(S, a, n, style) {
  const pid = +a[0], r = R(S); if (!a.length) return INC; if (!(Number.isInteger(pid) && pid >= 1 && pid <= 65535)) return INV;
  if (n) { if (r.o3 && r.o3.pid === pid) { r.o3 = null; for (const i of Object.values(r.ifs)) { i.o3.pid = i.o3.area = null; } } return ''; }
  if (!r.v6r) return '% IPv6 routing not enabled';
  if (r.o3 && r.o3.pid !== pid) return `% (simulateur) un seul processus OSPFv3 par routeur (déjà : ${r.o3.pid})`;
  if (!r.o3) r.o3 = mkO3(pid, style); S.mode = style === 'v3' ? 'r3' : 'rtr6'; if (style === 'v3') r.o3.style = 'v3'; return '';
}
function cfgIfO3(S, a, n, style) {
  const i = curIf(S), r = R(S); if (n) { i.o3.pid = i.o3.area = null; return ''; }
  const pid = +a[0]; if (!a.length) return INC; if (!(Number.isInteger(pid) && pid >= 1 && pid <= 65535)) return INV;
  let j = 1; if (style === 'v3') { if (!a[1]) return INC; if (kw(a[1], 'ipv4', 4)) return '% (simulateur) seule la famille d\'adresses IPv6 est modélisée'; if (!kw(a[1], 'ipv6', 2)) return INV; j = 2; }
  if (!a[j] || (kw(a[j], 'area') && !a[j + 1])) return INC; const ar = kw(a[j], 'area') ? parseArea(a[j + 1]) : null; if (ar == null) return INV;
  if (!r.v6r) return '% IPv6 routing not enabled';
  if (r.o3 && r.o3.pid !== pid) return `% (simulateur) un seul processus OSPFv3 par routeur (déjà : ${r.o3.pid})`;
  if (!r.o3) r.o3 = mkO3(pid, style); i.o3.pid = pid; i.o3.area = ar; return '';
}
function cfgRid3(S, a, n) {
  const o = R(S).o3; if (n) { o.rid = null; return ''; } const ip = ipArg(a[0]); if (ip == null) return a.length ? INV : INC;
  o.rid = ip; if (o.arid != null && o.arid !== ip && !(S.L.c && S.L.c.o3.byR[S.rn] || []).some(x => x.nb.length)) { o.arid = ip; return ''; }
  if (o.arid != null && o.arid !== ip) return `% OSPFv3-${o.pid}-IPv6: Reload or use "clear ${o.style === 'v3' ? 'ospfv3' : 'ipv6 ospf'} process" command, for this to take effect`; return '';
}
function clearO3(S) { const L = S.L, r = R(S), o = r.o3; if (!o) return; o.arid = o.rid ?? autoRid(L, r); for (const k of Object.keys(L.st.dr)) if (k.startsWith('6|' + r.name + '|')) delete L.st.dr[k]; for (const v of Object.values(L.st.dr)) for (const f of ['dr', 'bdr']) if (v[f] && v[f].startsWith('6|' + r.name + '|')) v[f] = null; L.st.n3 = Object.fromEntries(Object.entries(L.st.n3).filter(([, e]) => e.rn !== r.name)); o.t0 = now(); compute(L); }
function cfgArea3(S, a, n) {
  const o = R(S).o3, ar = parseArea(a[0]); if (ar == null) return a.length ? INV : INC; if (!a[1]) return INC; const A = getArea(o, ar);
  if (kw(a[1], 'range')) {
    const q = pp6(a[2]); if (!q) return a[2] ? INV : INC; const p = k6(q.n, q.l), rest = a.slice(3).map(z => z.toLowerCase());
    A.ranges = A.ranges.filter(g => g.p !== p); if (n) return ''; const g = { p, adv: true, cost: null, active: 0 };
    for (let j = 0; j < rest.length; j++) { if (kw(rest[j], 'not-advertise')) g.adv = false; else if (kw(rest[j], 'advertise')) g.adv = true; else if (rest[j] === 'cost' && +rest[j + 1] >= 0) g.cost = +rest[++j]; else return INV; }
    A.ranges.push(g); return '';
  }
  if (kw(a[1], 'filter-list')) { if (!a[4]) return INC; if (!kw(a[2], 'prefix') || !/^(in|out)$/i.test(a[4])) return INV; A[a[4].toLowerCase() === 'in' ? 'filtIn' : 'filtOut'] = n ? null : a[3]; return ''; }
  if (kw(a[1], 'stub') || kw(a[1], 'nssa')) return '% (simulateur) pour OSPFv3, seules les areas normales sont modélisées';
  return INV;
}
function cfgPL6(S, a, n) { return plCfg(R(S).pl6, a, n, s => { const q = pp6(s); return q ? { p: k6(q.n, q.l), len: q.l, max: 128 } : null; }); }
function cfgPL(S, a, n) { return plCfg(R(S).pl, a, n, s => { const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(s || ''); if (!m || ip2n(m[1]) == null || +m[2] > 32) return null; return { p: netOf(ip2n(m[1]), len2mask(+m[2])), len: +m[2], max: 32 }; }); }
function plCfg(store, a, n, parse) {
  const name = a[0]; if (!name) return INC; let i = 1, seq = null;
  if (n && a.length === 1) { delete store[name]; return ''; }
  if (kw(a[i], 'seq')) { seq = +a[i + 1]; if (!(seq >= 1)) return INV; i += 2; }
  if (n && a.length === i) { store[name] = (store[name] || []).filter(e => e.seq !== seq); return ''; }
  const act = ['permit', 'deny'].find(z => kw(a[i], z)); if (!act) return a[i] ? INV : INC;
  const q = parse(a[i + 1]); if (!q) return a[i + 1] ? INV : INC;
  let ge = null, le = null; for (let j = i + 2; j < a.length; j += 2) { if (/^ge$/i.test(a[j])) ge = +a[j + 1]; else if (/^le$/i.test(a[j])) le = +a[j + 1]; else return INV; }
  if ((ge != null && !(ge > q.len && ge <= q.max)) || (le != null && !(le >= (ge ?? q.len + 1) && le <= q.max))) return `% Invalid prefix range for ${a[i + 1]}, make sure: len < ge-value <= le-value`;
  const list = store[name] || (store[name] = []);
  if (n) { store[name] = list.filter(e => !(e.act === act && e.p === q.p && e.len === q.len && e.ge === ge && e.le === le && (seq == null || e.seq === seq))); return ''; }
  if (seq == null) seq = (list.length ? Math.max(...list.map(e => e.seq)) : 0) + 5;
  const x = list.findIndex(e => e.seq === seq); if (x >= 0) list.splice(x, 1);
  list.push({ seq, act, p: q.p, len: q.len, ge, le }); return '';
}
function cfgRoute6(S, a, n) {
  const q = pp6(a[0]); if (!q) return a.length ? INV : INC; const r = R(S), p = k6(q.n, q.l); let j = 1, ifn = null, nh = null, ad = 1;
  if (a[j] && /^null\s*0$/i.test(a[j])) { ifn = 'Nu0'; j++; } else { const f = parseIfArgs(a.slice(j)); if (f) { if (!r.ifs[f.ifn]) return INV; ifn = f.ifn; j += f.used; } }
  if (a[j] && a[j].includes(':')) { const v = p6(a[j]); if (v == null) return INV; if (isLL(v) && !ifn) return '% Interface has to be specified for a link-local nexthop'; nh = f6(v); j++; }
  if (a[j]) { ad = +a[j]; if (!(ad >= 1 && ad <= 254)) return INV; }
  if (n) { r.st6 = r.st6.filter(s => !(s.p === p && (!nh || s.nh === nh))); return ''; } if (!ifn && !nh) return INC;
  if (!r.st6.some(s => s.p === p && s.nh === nh && s.ifn === ifn)) r.st6.push({ p, ifn, nh, ad }); return '';
}
function cfgInterface(S, a, n) {
  if (!a.length) return INC; const p = parseIfArgs(a); if (!p) return INV;
  const r = R(S), ifn = p.ifn;
  if (n) { if (ifn.startsWith('Lo') && r.ifs[ifn]) { delete r.ifs[ifn]; return ''; } return INV; }
  if (!r.ifs[ifn]) {
    if (!ifn.startsWith('Lo')) return INV;
    r.ifs[ifn] = mkIf(ifn); S.mode = 'if'; S.ifn = ifn;
    return `${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(ifn)}, changed state to up`;
  }
  S.mode = 'if'; S.ifn = ifn; return '';
}
function cfgRouterOspf(S, a, n) {
  const pid = +a[0]; if (!(pid >= 1 && pid <= 65535)) return INV;
  const r = R(S);
  if (n) { if (r.ospf && r.ospf.pid === pid) { r.ospf = null; for (const k of Object.keys(S.L.st.dr)) if (k.startsWith(r.name + '|')) delete S.L.st.dr[k]; } return ''; }
  if (r.ospf && r.ospf.pid !== pid) return `% (simulateur) un seul processus OSPF par routeur (déjà : ospf ${r.ospf.pid})`;
  if (!r.ospf) r.ospf = mkOspf(pid);
  S.mode = 'rtr'; return '';
}
function cfgIpRoute(S, a, n) {
  const p = ipArg(a[0]), m = ipArg(a[1]); if (p == null || m == null || !validMask(m)) return INV;
  const r = R(S); let nh = null, ifn = null, ad = 1, rest = a.slice(2);
  if (rest[0] && ipArg(rest[0]) != null) { nh = ipArg(rest[0]); rest = rest.slice(1); }
  else if (rest.length) { const q = parseIfArgs(rest); if (!q) return INV; ifn = q.ifn; rest = rest.slice(q.used); if (rest[0] && ipArg(rest[0]) != null) { nh = ipArg(rest[0]); rest = rest.slice(1); } }
  if (rest[0] && /^\d+$/.test(rest[0])) ad = +rest[0];
  const pp = netOf(p, m);
  if (n) { r.statics = r.statics.filter(s => !(s.p === pp && s.m === m && (nh == null || s.nh === nh))); return ''; }
  if (nh == null && ifn == null) return '% Incomplete command.';
  if (!r.statics.some(s => s.p === pp && s.m === m && s.nh === nh && s.ifn === ifn)) r.statics.push({ p: pp, m, nh, ifn, ad });
  return '';
}
function cfgIpAddr(S, a, n) {
  const i = curIf(S);
  if (n) { i.ip = null; i.mask = null; return ''; }
  const ip = ipArg(a[0]), m = ipArg(a[1]); if (ip == null || m == null || !validMask(m)) return INV;
  if (m !== FULLM && (netOf(ip, m) === ip || (ip | ~m) >>> 0 === ip >>> 0 && m !== 0xFFFFFFFE)) return 'Bad mask /' + bits(m) + ' for address ' + n2ip(ip);
  for (const o of Object.values(R(S).ifs)) if (o !== i && o.ip != null) { const mm = Math.min(o.mask, m) >>> 0; const mk = bits(o.mask) < bits(m) ? o.mask : m; if (netOf(o.ip, mk) === netOf(ip, mk)) return `% ${n2ip(netOf(ip, m))} overlaps with ${longIf(o.name)}`; }
  i.ip = ip; i.mask = m; return '';
}
function cfgShut(S, a, n) {
  const i = curIf(S), r = R(S), was = i.shut; i.shut = !n;
  if (was === i.shut) return '';
  if (i.shut) return `${stamp()}%LINK-5-CHANGED: Interface ${longIf(i.name)}, changed state to administratively down\n${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(i.name)}, changed state to down`;
  const up = ifUp(S.L, r, i);
  return `${stamp()}%LINK-3-UPDOWN: Interface ${longIf(i.name)}, changed state to up` + (up ? `\n${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(i.name)}, changed state to up` : '');
}
function cfgIpOspfArea(S, a, n) {
  if (n && !a.length) { curIf(S).o.pid = curIf(S).o.area = null; return ''; } const pid = +a[0]; if (!a.length || (pid >= 1 && !a[2])) return INC; if (!(pid >= 1 && pid <= 65535) || !kw(a[1], 'area')) return INV;
  const ar = parseArea(a[2]); if (ar == null) return INV;
  const i = curIf(S), r = R(S);
  if (n) { i.o.pid = null; i.o.area = null; return ''; }
  if (r.ospf && r.ospf.pid !== pid) return `% (simulateur) un seul processus OSPF par routeur (déjà : ospf ${r.ospf.pid})`;
  if (!r.ospf) r.ospf = mkOspf(pid);
  i.o.pid = pid; i.o.area = ar; return '';
}
function cfgNetType(S, a, n, g) {
  const i = curIf(S), o = i[g]; if (n) { o.net = null; return ''; } if (!a.length) return INC;
  const k = (a[0] || '').toLowerCase(), k2 = (a[1] || '').toLowerCase();
  const map = [['broadcast', 'BROADCAST'], ['non-broadcast', 'NON_BROADCAST'], ['point-to-point', 'POINT_TO_POINT'], ['point-to-multipoint', 'POINT_TO_MULTIPOINT']];
  const h = map.filter(x => x[0].startsWith(k)); if (!k || h.length !== 1) return h.length > 1 ? '% Ambiguous command' : INV;
  if (h[0][1] === 'POINT_TO_POINT' && i.name.startsWith('Lo')) { o.net = 'POINT_TO_POINT'; return ''; }
  o.net = h[0][1] === 'POINT_TO_MULTIPOINT' && k2 && 'non-broadcast'.startsWith(k2) ? 'POINT_TO_MULTIPOINT' : h[0][1];
  return '';
}
function cfgMd(S, a, n) {
  const i = curIf(S), id = +a[0]; if (!(id >= 1 && id <= 255)) return INV;
  if (n) { delete i.o.md[id]; return ''; }
  if (!/^md5$/i.test(a[1] || '') || !a[2]) return INV;
  let k = a.slice(2); if (k[0] === '0' || k[0] === '7') k = k.slice(1);
  i.o.md[id] = k.join(' ').slice(0, 16); return '';
}
function cfgRid(S, a, n) {
  const o = ospf(S); let msg = '';
  if (n) { o.rid = null; return '% OSPF: Reload or use "clear ip ospf process" command, for this to take effect'; }
  const ip = ipArg(a[0]); if (ip == null) return a.length ? INV : INC;
  const dup = Object.values(S.L.R).find(z => z !== R(S) && z.ospf && z.ospf.arid === ip);
  o.rid = ip;
  if (o.arid != null && o.arid !== ip && !(S.L.c && S.L.c.byR[S.rn] || []).some(x => x.nb.length)) { o.arid = ip; return ''; } // sans voisin, IOS l'applique aussitôt
  if (o.arid != null && o.arid !== ip) msg = '% OSPF: Reload or use "clear ip ospf process" command, for this to take effect';
  if (dup && !msg) msg = '';
  return msg;
}
function cfgNetwork(S, a, n) {
  const ip = ipArg(a[0]), wc = ipArg(a[1]); if (ip == null || wc == null || !kw(a[2], 'area')) return a.length < 4 && (!a[1] || wc != null) && !a[2] ? INC : INV; if (!a[3]) return INC;
  const ar = parseArea(a[3]); if (ar == null) return INV;
  const o = ospf(S);
  const nip = (ip & ~wc) >>> 0;
  if (n) { o.nets = o.nets.filter(x => !(x.ip === nip && x.wc === wc)); return ''; }
  const ex = o.nets.find(x => x.ip === nip && x.wc === wc);
  if (ex) { if (ex.area !== ar) return `% Network area ID mismatch with configured network ${n2ip(ip)} ${n2ip(wc)} area ${ex.area}`; return ''; }
  o.nets.push({ ip: nip, wc, area: ar });
  return '';
}
function cfgPassive(S, a, n, o) {
  if (!a.length) return INC;
  if ((a[0] || '').toLowerCase() === 'default' || ('default'.startsWith((a[0] || '').toLowerCase()) && a[0] && !normIf(a[0]))) { o.pasDef = !n; o.pas.clear(); o.npas.clear(); return ''; }
  const p = parseIfArgs(a); if (!p) return INV; if (!R(S).ifs[p.ifn]) return INV;
  if (n) { if (o.pasDef) o.npas.add(p.ifn); else o.pas.delete(p.ifn); }
  else { if (o.pasDef) o.npas.delete(p.ifn); else o.pas.add(p.ifn); }
  return '';
}
function cfgArea(S, a, n) {
  const o = ospf(S), ar = parseArea(a[0]); if (ar == null) return INV;
  const k = (a[1] || '').toLowerCase(); const A = getArea(o, ar);
  const is = w => k && w.startsWith(k);
  if (is('stub')) {
    if (ar === '0') return '% OSPF: Backbone can not be configured as stub area';
    const ns = (a[2] || '').toLowerCase().startsWith('no-s');
    if (n) { if (ns) A.noSum = false; else { A.type = 'normal'; A.noSum = false; } return ''; }
    A.type = 'stub'; A.noSum = ns || (A.type === 'stub' && A.noSum && false); if (ns) A.noSum = true; return '';
  }
  if (is('nssa')) {
    if (ar === '0') return '% OSPF: Backbone can not be configured as NSSA area';
    const rest = a.slice(2).map(x => x.toLowerCase());
    const ns = rest.some(x => x.startsWith('no-s')), di = rest.some(x => x.startsWith('default-i'));
    if (n) { if (ns) A.noSum = false; if (di) A.nssaDef = false; if (!ns && !di) { A.type = 'normal'; A.noSum = false; A.nssaDef = false; } return ''; }
    A.type = 'nssa'; if (ns) A.noSum = true; if (di) A.nssaDef = true; return '';
  }
  if (is('range')) {
    const ip = ipArg(a[2]), m = ipArg(a[3]); if (ip == null || m == null || !validMask(m)) return INV;
    const p = netOf(ip, m); A.ranges = A.ranges.filter(x => !(x.ip === p && x.mask === m));
    if (n) return ''; const g = { ip: p, mask: m, adv: true, cost: null, active: 0 };
    for (let j = 4; j < a.length; j++) { if (kw(a[j], 'not-advertise')) g.adv = false; else if (kw(a[j], 'advertise')) g.adv = true; else if (/^cost$/i.test(a[j]) && +a[j + 1] >= 0) g.cost = +a[++j]; else return INV; }
    A.ranges.push(g); return '';
  }
  if (is('authentication')) { A.auth = n ? null : ((a[2] || '').toLowerCase().startsWith('m') ? 'md5' : 'plain'); return ''; }
  if (is('virtual-link')) {
    if (ar === '0') return '% OSPF: Area 0 can not be a transit area';
    const rid = ipArg(a[2]); if (rid == null) return INV;
    o.vlinks = o.vlinks.filter(v => !(v.area === ar && v.peer === rid)); if (!n) o.vlinks.push({ area: ar, peer: rid });
    return '';
  }
  if (is('default-cost')) { const v = +a[2]; if (n) { A.defCost = 1; return ''; } if (!(v >= 0)) return INV; A.defCost = v; return ''; }
  if (is('filter-list')) {
    if (!/^prefix$/i.test(a[2] || '') || !a[3] || !/^(in|out)$/i.test(a[4] || '')) return a[4] ? INV : INC;
    const f = a[4].toLowerCase() === 'in' ? 'filtIn' : 'filtOut'; A[f] = n ? null : a[3]; return '';
  }
  return INV;
}
function cfgDefOrig(S, a, n, o) { if (n) { o.defOrig = null; return ''; }
  const d = { always: false, metric: null, mt: null };
  for (let i = 0; i < a.length; i++) { const k = a[i].toLowerCase(); if ('always'.startsWith(k)) d.always = true; else if (k === 'metric') d.metric = +a[++i]; else if (k === 'metric-type') d.mt = +a[++i]; else return INV; }
  o.defOrig = d; return '';
}
function cfgRedist(S, a, n) {
  const o = ospf(S), k = (a[0] || '').toLowerCase();
  const src = 'static'.startsWith(k) && k ? 'static' : 'connected'.startsWith(k) && k ? 'connected' : null; if (!src) return a.length ? '% (simulateur) seules les redistributions static et connected sont modélisées' : INC;
  if (n) { delete o.redist[src]; return ''; }
  const d = { subnets: false, metric: null, mt: null };
  for (let i = 1; i < a.length; i++) { const w = a[i].toLowerCase(); if ('subnets'.startsWith(w)) d.subnets = true; else if (w === 'metric') d.metric = +a[++i]; else if (w === 'metric-type') d.mt = +a[++i]; else return INV; }
  o.redist[src] = d;
  return d.subnets ? '' : '% Only classful networks will be redistributed';
}
function cfgSumAddr(S, a, n) {
  const ip = ipArg(a[0]), m = ipArg(a[1]); if (ip == null || m == null || !validMask(m)) return INV;
  const o = ospf(S), p = netOf(ip, m); o.sumAddr = o.sumAddr.filter(x => !(x.ip === p && x.mask === m));
  if (!n) o.sumAddr.push({ ip: p, mask: m, noAdv: (a[2] || '').toLowerCase().startsWith('not') });
  return '';
}
function clearProc(S) {
  const L = S.L, r = R(S), o = r.ospf; if (!o) return;
  const old = o.arid; o.arid = null; o.arid = o.rid ?? autoRid(L, r);
  for (const v of Object.values(L.st.dr)) { if (v.dr && v.dr.startsWith(r.name + '|')) v.dr = null; if (v.bdr && v.bdr.startsWith(r.name + '|')) v.bdr = null; }
  for (const k of Object.keys(L.st.dr)) if (k.startsWith(r.name + '|')) delete L.st.dr[k];
  if (old != null) L.st.flap.add(old); if (o.arid != null) L.st.flap.add(o.arid);
  o.t0 = now();
  compute(L);
}
function replayDbg(S, kind) { const L = S.L; for (const e of L.c.errs) if (e.rn === S.rn && e.kind === kind) R(S).out.push(stamp() + e.msg); }

// --------------------------------------------------- exec / help / complete
function prompt(S) { return R(S).host + MODES[S.mode]; }
function tokenize(s) { return s.trim().split(/\s+/).filter(Boolean); }
// comme IOS, un mot tapé en entier l'emporte sur les mots plus longs qui commencent pareil (ip contre ipv6)
function narrow(list, lt) {
  for (let i = 0; i < lt.length; i++) { const hit = list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))); if (hit.some(c => c.w[i] === lt[i])) list = list.filter(c => c.w.length <= i || c.w[i] === lt[i] || !hit.includes(c)); }
  return list;
}
function resolve(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); list = narrow(list, lt);
  let best = null;
  for (const c of list) { const w = c.w; let i = 0; for (; i < w.length && i < lt.length; i++) if (!w[i].startsWith(lt[i])) break; if (i === w.length && (!best || w.length > best.w.length)) best = c; }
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
  if (partial) {
    const i = lt.length - 1;
    const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))).map(c => c.w.slice(0, i + 1).join(' ')));
    if (alts.size > 1 && ![...alts].some(a => a.split(' ')[i] === lt[i])) return { err: 'amb' };
    return { err: 'inc' };
  }
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) {
  const toks = tokenize(line); let idx = 0, from = 0;
  for (let i = 0; i < toks.length; i++) { const j = line.indexOf(toks[i], from); if (i === pos) { idx = j; break; } from = j + toks[i].length; idx = from + 1; }
  return ' '.repeat(prompt(S).length + idx) + '^\n% Invalid input detected at \'^\' marker.';
}
function applyPipes(text, pipes) {
  let lines = text.split('\n');
  for (const p of pipes) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); const re = new RegExp(t.slice(1).join(' ').replace(/[.*+?^${}()|[\]\\]/g, m => m === '.' || m === '*' ? m : '\\' + m));
    if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l));
    else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l));
    else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); }
    else if ('section'.startsWith(k)) { const out = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) out.push(l); } lines = out; }
  }
  return lines.join('\n');
}
// returns {out, ask?}
function exec(S, line) {
  const L = S.L;
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); return { out: o || '' }; }
  const [cmd, ...pipes] = line.split('|');
  let toks = tokenize(cmd); if (!toks.length) return { out: '' };
  let mode = S.mode;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) {
    const save = S.mode; S.mode = 'priv'; const r = exec(S, toks.slice(1).join(' ') + (pipes.length ? '|' + pipes.join('|') : '')); if (S.mode === 'priv') S.mode = save; return r;
  }
  if (/^\^z$/i.test(toks[0])) { if (isCfg(mode)) S.mode = 'priv'; return { out: '' }; }
  let neg = false;
  if (toks[0].toLowerCase() === 'no' && (isCfg(mode) || toks[1] && /^deb/i.test(toks[1]))) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: '% Incomplete command.' }; }
  let list = CMD[mode];
  if (neg && !isCfg(mode)) { list = CMD.priv; neg = false; toks = ['no', ...toks]; }
  let res = resolve(list, toks);
  // depuis un sous-mode, une commande globale est acceptée ; « router ospf 1 » ne doit pas être lu comme « router-id »
  const w0 = toks[0].toLowerCase();
  if (isCfg(mode) && mode !== 'conf' && (!res.c || res.c.w[0] !== w0)) { const r2 = resolve(CMD.conf, toks); if (r2.c && (!res.c || (r2.c.w[0] === w0 && toks.length > 1 && r2.c.w.length > 1))) { S.mode = 'conf'; S.ifn = null; res = r2; } }
  if (!res.c) {
    if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` };
    if (res.err === 'inc') return { out: '% Incomplete command.' };
    return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)) };
  }
  if (S.mode === mode && !alive(S)) { S.mode = 'conf'; S.ifn = null; return exec(S, line); }
  let o = res.c.f(S, res.args, neg);
  let ask = null;
  if (o && typeof o === 'object' && !Array.isArray(o)) { ask = o.ask; o = ''; }
  if (o === INV) o = caret(S, cmd, toks.length - 1 + (neg ? 1 : 0));
  if (Array.isArray(o)) o = o.join('\n');
  o = o || '';
  if (pipes.length && o) o = applyPipes(o, pipes);
  if (isCfg(mode) && !L.quiet) compute(L);
  return { out: o, ask };
}
function words(S, line) {
  const ends = /\s$/.test(line) || line === '';
  let toks = tokenize(line);
  let list = CMD[S.mode];
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = CMD.priv; }
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase();
  const opts = new Map(); list = narrow(list, prev.map(t => t.toLowerCase()));
  for (const c of list) {
    const w = c.w; const n = Math.min(prev.length, w.length);
    let ok = true; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; }
    if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest) {
      if (prev.length === w.length) { (c.sub || []).forEach(([s, d]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, d); }); if (c.ph && !part) opts.set(c.ph, ''); }
    }
    if (c.sub2 && prev.length === w.length + 1) c.sub2.forEach(([x, d]) => { if (x.startsWith(part)) opts.set(x, d); });
    if (prev.length === w.length && !part && !c.ph) opts.set('<cr>', '');
  }
  return opts;
}
function help(S, line) {
  const o = words(S, line);
  if (!o.size) return '% Unrecognized command';
  const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b));
  const w = Math.max(...ks.map(k => k.length)) + 2;
  return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n');
}
function complete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null;
  const o = [...words(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  const toks = tokenize(line), last = toks[toks.length - 1];
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' ';
  const iff = normIf(last); if (iff && /\d/.test(last) && longIf(iff) !== last) return line.slice(0, line.length - last.length) + longIf(iff) + ' ';
  return null;
}


// ------------------------------------------------------------ SHOW output
const NO_OSPF = '%OSPF: Router process not running';
function hdr(r) { return `\n            OSPF Router with ID (${n2ip(r.ospf.arid)}) (Process ID ${r.ospf.pid})\n`; }
function ifStatus(L, r, i) { if (i.shut) return ['administratively down', 'down']; return ifUp(L, r, i) ? ['up', 'up'] : ['down', 'down']; }
function showIpIntBrief(S) {
  const r = R(S), out = ['Interface                  IP-Address      OK? Method Status                Protocol'];
  for (const i of Object.values(r.ifs).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
    const [s, p] = ifStatus(S.L, r, i);
    out.push(pad(longIf(i.name), 27) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + pad('YES', 4) + pad(i.ip != null ? 'manual' : 'unset', 7) + pad(s, 22) + p);
  }
  return out.join('\n');
}
function showIpInt(S, a) {
  const p = parseIfArgs(a); if (!p) return INV; const r = R(S), i = r.ifs[p.ifn]; if (!i) return '% Invalid interface';
  const [s, pr] = ifStatus(S.L, r, i);
  const out = [`${longIf(i.name)} is ${s}, line protocol is ${pr}`];
  if (i.ip != null) out.push(`  Internet address is ${n2ip(i.ip)}/${bits(i.mask)}`, `  Broadcast address is 255.255.255.255`, `  MTU is ${i.mtu} bytes`);
  else out.push('  Internet protocol processing disabled');
  const x = S.L.c.oif[r.name + '|' + i.name];
  out.push('  Multicast reserved groups joined: ' + (x && !x.passive ? (x.key === x.dr || x.key === x.bdr ? '224.0.0.5 224.0.0.6' : '224.0.0.5') : ''));
  return out.join('\n');
}
function showInterfaces(S, a) {
  const r = R(S); const p = a.length ? parseIfArgs(a) : null; const list = p ? [r.ifs[p.ifn]].filter(Boolean) : Object.values(r.ifs);
  if (!list.length) return '% Invalid interface';
  return list.map(i => { const [s, pr] = ifStatus(S.L, r, i); const bw = bwOf(i); return `${longIf(i.name)} is ${s}, line protocol is ${pr}\n  Hardware is ${i.name.startsWith('Lo') ? 'Loopback' : i.name.startsWith('Se') ? 'NIM-1T' : i.name.startsWith('Te') ? 'BUILT-IN-2T+20x1GE' : 'C8300-1N1S-6T'}\n  ${i.desc ? 'Description: ' + i.desc + '\n  ' : ''}${i.ip != null ? 'Internet address is ' + n2ip(i.ip) + '/' + bits(i.mask) + '\n  ' : ''}MTU ${i.name.startsWith('Lo') ? 1514 : 1500} bytes, BW ${bw} Kbit/sec, DLY ${dlyOf(i)} usec,\n     reliability 255/255, txload 1/255, rxload 1/255`; }).join('\n');
}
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
`;
function routeLine(S, e, top) {
  const L = S.L; let code = e.code;
  if (e.p === 0 && e.m === 0) code = code.replace(/^(\w)\s?/, '$1*');
  const k = S.rn + pk(e.p, e.m), age = hms((now() - (L.st.rt[k]?.t ?? now())) / 1000);
  const dst = top ? pk(e.p, e.m) : (e._sub ? n2ip(e.p) : pk(e.p, e.m));
  const lead = (top ? pad(code, 6) : pad(code, 9)) + dst;
  if (e.code === 'C' || e.code === 'L') return `${lead} is directly connected, ${longIf(e.nh[0].ifn)}`;
  if (e.null0) return `${lead} is a summary, ${age}, Null0`;
  if (e.code === 'S') { const h = e.nh[0]; return h.gw != null ? `${lead} [${e.ad}/0] via ${n2ip(h.gw)}` : `${lead} is directly connected, ${longIf(h.ifn)}`; }
  const m = h => `[${e.ad}/${h.metric ?? e.cost}]`;
  return e.nh.map((h, j) => (j === 0 ? `${lead} ${m(h)}` : ' '.repeat(lead.length + 1) + m(h)) + ` via ${h.gw != null ? n2ip(h.gw) : '0.0.0.0'}, ${age}, ${longIf(h.ifn)}`).join('\n');
}
function showRoute(S, a) {
  const L = S.L, r = R(S); let rib = L.c.rib[r.name] || [];
  const f = (a[0] || '').toLowerCase();
  if (f && ip2n(a[0]) != null) return routeEntry(S, ip2n(a[0]), a[1] ? ip2n(a[1]) : null);
  if (f) { if ('eigrp'.startsWith(f)) rib = rib.filter(e => e.code[0] === 'D'); else if ('ospf'.startsWith(f)) rib = rib.filter(e => e.code[0] === 'O'); else if ('connected'.startsWith(f)) rib = rib.filter(e => e.code === 'C' || e.code === 'L'); else if ('static'.startsWith(f)) rib = rib.filter(e => e.code === 'S'); else return INV; }
  const def = (L.c.rib[r.name] || []).find(e => e.p === 0 && e.m === 0);
  const out = [CODES, def ? `Gateway of last resort is ${def.nh[0] && def.nh[0].gw != null ? n2ip(def.nh[0].gw) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''];
  const groups = new Map();
  for (const e of rib) { if (e.p === 0 && e.m === 0) { out.push(routeLine(S, e, true)); continue; } const cm = classful(e.p), cn = netOf(e.p, cm); const k = cn + '|' + cm; if (!groups.has(k)) groups.set(k, { cn, cm, list: [] }); groups.get(k).list.push(e); }
  for (const g of groups.values()) {
    if (g.list.length === 1 && g.list[0].m === g.cm) { out.push(routeLine(S, g.list[0], true)); continue; }
    const masks = new Set(g.list.map(e => e.m));
    if (masks.size === 1) { out.push(`      ${n2ip(g.cn)}/${bits([...masks][0])} is subnetted, ${g.list.length} subnets`); g.list.forEach(e => { e._sub = true; out.push(routeLine(S, e, false)); delete e._sub; }); }
    else { out.push(`      ${n2ip(g.cn)}/${bits(g.cm)} is variably subnetted, ${g.list.length} subnets, ${masks.size} masks`); g.list.forEach(e => out.push(routeLine(S, e, false))); }
  }
  return out.join('\n');
}
function routeEntry(S, ip, m) {
  const L = S.L; const rib = L.c.rib[S.rn] || [];
  const e = m != null ? rib.find(z => z.p === netOf(ip, m) && z.m === m) : lookup(L, S.rn, ip);
  if (!e) return '% Network not in table';
  const type = { 'O': 'intra area', 'O IA': 'inter area', 'O E1': 'extern 1', 'O E2': 'extern 2', 'O N1': 'NSSA extern 1', 'O N2': 'NSSA extern 2' }[e.code];
  const out = [`Routing entry for ${pk(e.p, e.m)}`];
  if (e.code === 'C' || e.code === 'L') out.push('  Known via "connected", distance 0, metric 0 (connected, via interface)');
  else if (e.code === 'S') out.push(`  Known via "static", distance ${e.ad}, metric 0`);
  else if (e.code[0] === 'D') {
    const as = R(S).eigrp.as; out.push(`  Known via "eigrp ${as}", distance ${e.ad}, metric ${e.cost}, type ${e.code === 'D' ? 'internal' : 'external'}`);
    if (e.null0) out.push('  Redistributing via eigrp ' + as, '  Routing Descriptor Blocks:', '  * directly connected, via Null0', `      Route metric is ${e.cost}, traffic share count is 1`);
    else { out.push('  Redistributing via eigrp ' + as, `  Last update from ${n2ip(e.nh[0].gw)} on ${longIf(e.nh[0].ifn)}, 00:04:12 ago`, '  Routing Descriptor Blocks:'); e.nh.forEach((h, j) => out.push(`  ${j === 0 ? '*' : ' '} ${n2ip(h.gw)}, from ${n2ip(h.gw)}, 00:04:12 ago, via ${longIf(h.ifn)}`, `      Route metric is ${h.metric}, traffic share count is ${h.share}`, `      Total delay is ${h.vec.dly} microseconds, minimum bandwidth is ${h.vec.bw} Kbit`, '      Reliability 255/255, minimum MTU 1500 bytes', `      Loading 1/255, Hops ${h.vec.hops}`)); }
  } else {
    out.push(`  Known via "ospf ${R(S).ospf.pid}", distance ${e.ad}, metric ${e.cost}${type ? ', type ' + type : ''}${e.fwd != null ? ', forward metric ' + e.fwd : ''}`);
    if (e.null0) out.push('  Routing Descriptor Blocks:', '  * directly connected, via Null0', '      Route metric is 0, traffic share count is 1');
    else { out.push('  Routing Descriptor Blocks:'); e.nh.forEach((h, j) => out.push(`  ${j === 0 ? '*' : ' '} ${h.gw != null ? n2ip(h.gw) : '0.0.0.0'}, from ${e.via != null ? n2ip(e.via) : n2ip(h.gw ?? 0)}, via ${longIf(h.ifn)}`, `      Route metric is ${e.cost}, traffic share count is 1`)); }
  }
  return out.join('\n');
}
function showOspf(S) {
  const L = S.L, r = R(S), o = r.ospf; if (!o) return NO_OSPF;
  const C = L.c, ars = [...(C.areas[r.name] || [])].sort((a, b) => +a - +b);
  const out = [` Routing Process "ospf ${o.pid}" with ID ${o.arid != null ? n2ip(o.arid) : '0.0.0.0'}`, ` Start time: 00:00:${String(o.t0 % 60).padStart(2, '0')}.000, Time elapsed: ${hms((now() - o.t0) / 1000)}.000`, ' Supports only single TOS(TOS0) routes', ' Supports opaque LSA', ' Supports Link-local Signaling (LLS)', ' Supports area transit capability', ' Supports NSSA (compatible with RFC 3101)', ' Event-log enabled, Maximum number of events: 1000, Mode: cyclic'];
  if (C.abr.has(r.name)) out.push(' It is an area border router');
  if (C.asbr.has(r.name)) out.push(' It is an autonomous system boundary router');
  const rd = Object.entries(o.redist); if (rd.length || o.defOrig) { out.push(' Redistributing External Routes from,'); rd.forEach(([k, d]) => out.push(`    ${k}${d.subnets ? ', includes subnets in redistribution' : ''}`)); }
  out.push(` Router is ${o.maxMetric ? '' : 'not '}originating router-LSAs with maximum metric`);
  out.push(` Initial SPF schedule delay ${o.spf[0]} msecs`, ` Minimum hold time between two consecutive SPFs ${o.spf[1]} msecs`, ` Maximum wait time between two consecutive SPFs ${o.spf[2]} msecs`, ' Incremental-SPF disabled', ' Minimum LSA interval 5 secs', ' Minimum LSA arrival 1000 msecs', ' LSA group pacing timer 240 secs', ' Interface flood pacing timer 33 msecs', ' Retransmission pacing timer 66 msecs');
  const ns = ars.filter(a => a === '0' || (o.areas[a]?.type || 'normal') === 'normal').length;
  const st = ars.filter(a => o.areas[a]?.type === 'stub').length, nssa = ars.filter(a => o.areas[a]?.type === 'nssa').length;
  out.push(` Number of external LSA ${ns ? C.t5.length : 0}. Checksum Sum ${hex(C.t5.reduce((s, l) => s + hash(l.id + '' + l.adv), 0) & 0xFFFFFF, 6)}`);
  out.push(` Number of areas in this router is ${ars.length}. ${ns} normal ${st} stub ${nssa} nssa`, ` Number of areas transit capable is ${C.vl.some(v => v.rn === r.name && v.up) ? 1 : 0}`, ' External flood list length 0', ' IETF NSF helper support enabled', ' Cisco NSF helper support enabled', ` Reference bandwidth unit is ${o.refbw} mbps`, ` RFC1583 compatibility ${o.rfc1583 ? 'enabled' : 'disabled'}`);
  for (const a of ars) {
    const xs = (C.byR[r.name] || []).filter(x => x.area === a); const A = o.areas[a];
    out.push(`    Area ${a === '0' ? 'BACKBONE(0)' : a}`);
    out.push(`        Number of interfaces in this area is ${xs.length}${xs.some(x => x.type === 'LOOPBACK') ? ` (${xs.filter(x => x.type === 'LOOPBACK').length} loopback)` : ''}`);
    if (A?.type === 'stub') out.push(`        It is a stub area${A.noSum ? ', no summary LSA in this area' : ''}`, ...(C.abr.has(r.name) ? [`        Generates stub default route with cost ${A.defCost}`] : []));
    if (A?.type === 'nssa') { out.push(`        It is a NSSA area${A.noSum ? ', no summary LSA in this area' : ''}`); if (C.abr.has(r.name)) { out.push(`        Perform type-7/type-5 LSA translation${C.A[a]?.translator === r.name ? '' : ' (standby)'}`); if (A.nssaDef || A.noSum) out.push('        Generates NSSA default route with cost 1'); } }
    out.push(`        Area has ${A?.auth === 'md5' ? 'message digest authentication' : A?.auth === 'plain' ? 'simple password authentication' : 'no authentication'}`);
    const sp = L.st.spf[r.name + '|' + a]; out.push(`        SPF algorithm last executed ${hms(sp ? (now() - sp.t) / 1000 : 0)}.${String(now() % 1000).padStart(3, '0')} ago`, `        SPF algorithm executed ${sp ? sp.n : 0} times`);
    out.push('        Area ranges are');
    for (const rg of (A?.ranges || [])) out.push(`           ${pk(rg.ip, rg.mask)} ${rg.active ? 'Active(' + rg.metric + ')' : 'Passive'} ${rg.adv ? 'Advertise' : 'DoNotAdvertise'}`);
    const D = C.A[a]; const n = D ? Object.keys(D.r1).length + Object.keys(D.r2).length + D.r3.length + D.r4.length + D.r7.length : 0;
    out.push(`        Number of LSA ${n}. Checksum Sum ${hex(n * 0x1A2B3 & 0xFFFFFF, 6)}`, '        Number of opaque link LSA 0. Checksum Sum 0x000000', '        Number of DCbitless LSA 0', '        Number of indication LSA 0', '        Number of DoNotAge LSA 0', '        Flood list length 0');
  }
  return out.join('\n');
}
function deadLeft(x) { return hms(x.dead - (Math.floor(now() / 1000) % x.hello)); }
function showNbr(S, a) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF;
  const xs = L.c.byR[r.name] || [];
  if ((a[0] || '').toLowerCase().startsWith('d')) {
    const out = [];
    for (const x of xs) for (const n of x.nb) {
      out.push(` Neighbor ${n2ip(n.x.rid)}, interface address ${n2ip(n.x.ip)}`, `    In the area ${x.area} via interface ${longIf(x.n)}`, `    Neighbor priority is ${isDRT(x.type) ? n.x.prio : 0}, State is ${n.st}, 6 state changes`);
      if (isDRT(x.type)) out.push(`    DR is ${x.dr ? n2ip(L.c.oif[x.dr].ip) : '0.0.0.0'} BDR is ${x.bdr ? n2ip(L.c.oif[x.bdr].ip) : '0.0.0.0'}`);
      out.push(`    Options is 0x${x.atype === 'stub' ? '10' : x.atype === 'nssa' ? '18' : '12'} in Hello (${x.atype === 'normal' ? 'E-bit, ' : x.atype === 'nssa' ? 'N-bit, ' : ''}L-bit)`, `    Dead timer due in ${deadLeft(x)}`, '    Neighbor is up for 00:0' + (Math.floor(now() / 7000) % 10) + ':1' + (Math.floor(now() / 1000) % 10), '    Index 1/1/1, retransmission queue length 0, number of retransmission 0', '    First 0x0(0)/0x0(0)/0x0(0) Next 0x0(0)/0x0(0)/0x0(0)', '    Last retransmission scan length is 0, maximum is 0', '    Last retransmission scan time is 0 msec, maximum is 0 msec', '');
    }
    return out.join('\n');
  }
  const out = ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'];
  for (const x of xs) for (const n of x.nb) {
    const st = n.st + '/' + (n.role === '-' ? '  -' : n.role);
    out.push(pad(n2ip(n.x.rid), 16) + lpad(isDRT(x.type) ? n.x.prio : 0, 3) + '   ' + pad(st, 16) + pad(deadLeft(x), 12) + pad(n2ip(n.x.ip), 16) + longIf(x.n));
  }
  for (const v of L.c.vl) if (v.rn === r.name && v.up) out.push(pad(n2ip(v.peer), 16) + lpad(0, 3) + '   ' + pad('FULL/  -', 16) + pad('-', 12) + pad(n2ip(L.c.byR[Object.values(L.R).find(z => z.ospf && z.ospf.arid === v.peer).name].find(x => x.area === v.T)?.ip ?? 0), 16) + 'OSPF_VL0');
  return out.join('\n');
}
const STN = { DROTH: 'DROTHER', P2P: 'POINT_TO_POINT', P2MP: 'POINT_TO_MULTIPOINT' };
function showOIf(S, a) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF;
  let xs = (L.c.byR[r.name] || []).slice().sort((p, q) => q.n.localeCompare(p.n, undefined, { numeric: true }));
  if ((a[0] || '').toLowerCase().startsWith('b')) {
    const out = ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C'];
    for (const x of xs) out.push(pad(x.n, 13) + pad(r.ospf.pid, 6) + pad(x.area, 16) + pad(n2ip(x.ip) + '/' + bits(x.mask), 19) + pad(x.cost, 6) + pad(ifState(x), 6) + x.nb.filter(n => n.st === 'FULL').length + '/' + x.nb.length);
    return out.join('\n');
  }
  if (a.length) { const p = parseIfArgs(a); if (!p) return INV; xs = xs.filter(x => x.n === p.ifn); if (!xs.length) return `%OSPF: OSPF not enabled on ${longIf(p.ifn)}`; }
  const out = [];
  for (const x of xs) {
    const L2 = [`${longIf(x.n)} is up, line protocol is up `, `  Internet Address ${n2ip(x.ip)}/${bits(x.mask)}, Area ${x.area}, Attached via ${x.via}`, `  Process ID ${r.ospf.pid}, Router ID ${n2ip(x.rid)}, Network Type ${x.type}, Cost: ${x.cost}`, '  Topology-MTID    Cost    Disabled    Shutdown      Topology Name', `        0           ${pad(x.cost, 8)}  no          no            Base`];
    if (x.type === 'LOOPBACK') { L2.push('  Loopback interface is treated as a stub Host'); out.push(...L2); continue; }
    L2.push(`  Transmit Delay is 1 sec, State ${STN[ifState(x)] || ifState(x)}${isDRT(x.type) ? ', Priority ' + x.prio : ''}`);
    if (isDRT(x.type)) {
      const d = x.dr && L.c.oif[x.dr], b = x.bdr && L.c.oif[x.bdr];
      L2.push(d ? `  Designated Router (ID) ${n2ip(d.rid)}, Interface address ${n2ip(d.ip)}` : '  No designated router on this network');
      L2.push(b ? `  Backup Designated router (ID) ${n2ip(b.rid)}, Interface address ${n2ip(b.ip)}` : '  No backup designated router on this network');
    }
    L2.push(`  Timer intervals configured, Hello ${x.hello}, Dead ${x.dead}, Wait ${x.dead}, Retransmit 5`, '    oob-resync timeout ' + x.dead);
    L2.push(x.passive ? '    No Hellos (Passive interface) ' : `    Hello due in 00:00:0${Math.floor(now() / 1000) % Math.min(x.hello, 10)}`);
    L2.push('  Supports Link-local Signaling (LLS)', '  Cisco NSF helper support enabled', '  IETF NSF helper support enabled', '  Index 1/1/1, flood queue length 0', '  Next 0x0(0)/0x0(0)/0x0(0)', '  Last flood scan length is 1, maximum is 1', '  Last flood scan time is 0 msec, maximum is 0 msec');
    const full = x.nb.filter(n => n.st === 'FULL');
    L2.push(`  Neighbor Count is ${x.nb.length}, Adjacent neighbor count is ${full.length} `);
    for (const n of full) L2.push(`    Adjacent with neighbor ${n2ip(n.x.rid)}${n.role === 'DR' ? '  (Designated Router)' : n.role === 'BDR' ? '  (Backup Designated Router)' : ''}`);
    L2.push('  Suppress hello for 0 neighbor(s)');
    if (x.auth === 'md5') { const ids = Object.keys(x.i.o.md); L2.push('  Cryptographic authentication enabled'); if (ids.length) L2.push('    Youngest key id is ' + Math.max(...ids.map(Number))); else L2.push('    No key configured, using default key id 0'); }
    if (x.auth === 'plain') L2.push('  Simple password authentication enabled');
    out.push(...L2);
  }
  return out.join('\n');
}
function age(l) { return Math.floor((now() - l.meta.t) / 1000) % 1800; }
function showDb(S, a) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF;
  const C = L.c, rid = r.ospf.arid; const ars = [...(C.areas[r.name] || [])].sort((x, y) => +x - +y);
  const t = (a[0] || '').toLowerCase(); const self = t.startsWith('self'); const filt = a[1] ? ip2n(a[1]) : null;
  const which = !t || self ? null : 'router'.startsWith(t) ? 1 : 'network'.startsWith(t) ? 2 : t === 'summary' || 'summary'.startsWith(t) && t.length > 1 && !t.startsWith('asbr') ? 3 : 'asbr-summary'.startsWith(t) ? 4 : 'external'.startsWith(t) ? 5 : 'nssa-external'.startsWith(t) ? 7 : 'database-summary'.startsWith(t) ? 'ds' : -1;
  if (which === -1) return INV;
  const out = [hdr(r)];
  const ckm = l => hex(hash(l.meta.k + l.meta.h + l.meta.seq) & 0xFFFF, 6);
  const seq = l => hex(l.meta.seq, 8);
  const keep = l => (!self || l.adv === rid) && (filt == null || l.id === filt);
  const nrm = ars.some(a => a === '0' || (r.ospf.areas[a]?.type || 'normal') === 'normal');
  ev(L, 'ospf-db', { rn: r.name, t: which });
  if (which === null) {
    for (const a of ars) {
      const D = C.A[a]; if (!D) continue;
      const r1 = Object.values(D.r1).filter(keep).sort((p, q) => p.id - q.id);
      out.push(`                Router Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum Link count');
      r1.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + pad(ckm(l), 9) + l.links.length)); out.push('');
      const r2 = Object.values(D.r2).filter(keep); if (r2.length) { out.push(`                Net Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum'); r2.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + ckm(l))); out.push(''); }
      const r3 = D.r3.filter(keep).sort((p, q) => p.id - q.id || p.adv - q.adv); if (r3.length) { out.push(`                Summary Net Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum'); r3.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + ckm(l))); out.push(''); }
      const r4 = D.r4.filter(keep); if (r4.length) { out.push(`                Summary ASB Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum'); r4.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + ckm(l))); out.push(''); }
      const r7 = D.r7.filter(keep); if (r7.length) { out.push(`                Type-7 AS External Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum Tag'); r7.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + pad(ckm(l), 9) + '0')); out.push(''); }
    }
    const t5 = nrm ? C.t5.filter(keep) : [];
    if (t5.length) { out.push('                Type-5 AS External Link States', '', 'Link ID         ADV Router      Age         Seq#       Checksum Tag'); t5.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + pad(ckm(l), 9) + '0')); }
    return out.join('\n');
  }
  if (which === 'ds') { for (const a of ars) { const D = C.A[a]; out.push(`  Area ${a} database summary`, '    LSA Type      Count', `    Router        ${Object.keys(D.r1).length}`, `    Network       ${Object.keys(D.r2).length}`, `    Summary Net   ${D.r3.length}`, `    Summary ASBR  ${D.r4.length}`, `    Type-7 Ext    ${D.r7.length}`, ''); } out.push(`  Process ${r.ospf.pid} database summary`, `    Type-5 Ext    ${nrm ? C.t5.length : 0}`); return out.join('\n'); }
  const head = (l, typeName, opt) => [`  LS age: ${age(l)}`, `  Options: (No TOS-capability, ${opt || 'DC'})`, `  LS Type: ${typeName}`, `  Link State ID: ${n2ip(l.id)}${l.t === 3 || l.t === 5 || l.t === 7 ? ' (summary Network Number)'.replace(' (summary Network Number)', l.t === 3 ? ' (summary Network Number)' : ' (External Network Number )') : l.t === 2 ? ' (address of Designated Router)' : l.t === 4 ? ' (AS Boundary Router address)' : ''}`, `  Advertising Router: ${n2ip(l.adv)}`, `  LS Seq Number: ${l.meta.seq.toString(16).toUpperCase()}`, `  Checksum: ${ckm(l)}`];
  if (which === 5) {
    if (!nrm) return out.join('\n');
    out.push('                Type-5 AS External Link States', '');
    for (const l of C.t5.filter(keep)) out.push(...head(l, 'AS External Link'), '  Length: 36', `  Network Mask: /${bits(l.mask)}`, '        Metric Type: ' + (l.mt === 1 ? '1 (Comparable directly to link state metric)' : '2 (Larger than any link state path)'), '        MTID: 0 ', `        Metric: ${l.metric} `, `        Forward Address: ${n2ip(l.fa)}`, '        External Route Tag: 0', '');
    return out.join('\n');
  }
  for (const a of ars) {
    const D = C.A[a]; if (!D) continue;
    if (which === 1) {
      out.push(`                Router Link States (Area ${a})`, '');
      for (const l of Object.values(D.r1).filter(keep).sort((p, q) => p.id - q.id)) {
        if (l.adv !== rid && C.sp[r.name]?.[a]?.dist['R' + l.adv] === undefined) out.push('  Adv Router is not-reachable in topology Base with MTID 0');
        out.push(...head(l, 'Router Links'), `  Length: ${24 + 12 * l.links.length}`);
        if (l.B) out.push('  Area Border Router'); if (l.E) out.push('  AS Boundary Router'); if (l.V) out.push('  Virtual Link Endpoint');
        out.push(`  Number of Links: ${l.links.length}`, '');
        for (const k of l.links) {
          if (k.t === 3) out.push('    Link connected to: a Stub Network', `     (Link ID) Network/subnet number: ${n2ip(k.id)}`, `     (Link Data) Network Mask: ${n2ip(k.mask)}`);
          if (k.t === 2) out.push('    Link connected to: a Transit Network', `     (Link ID) Designated Router address: ${n2ip(k.id)}`, `     (Link Data) Router Interface address: ${n2ip(k.data)}`);
          if (k.t === 1) out.push('    Link connected to: another Router (point-to-point)', `     (Link ID) Neighboring Router ID: ${n2ip(k.id)}`, `     (Link Data) Router Interface address: ${n2ip(k.data)}`);
          if (k.t === 4) out.push('    Link connected to: a Virtual Link', `     (Link ID) Neighboring Router ID: ${n2ip(k.id)}`, `     (Link Data) Router Interface address: ${n2ip(k.data)}`);
          out.push('      Number of MTID metrics: 0', `       TOS 0 Metrics: ${k.cost}`, '');
        }
      }
    }
    if (which === 2) { out.push(`                Net Link States (Area ${a})`, ''); for (const l of Object.values(D.r2).filter(keep)) out.push(...head(l, 'Network Links'), `  Length: ${24 + 4 * l.att.length}`, `  Network Mask: /${bits(l.mask)}`, ...l.att.map(z => `        Attached Router: ${n2ip(z)}`), ''); }
    if (which === 3) { out.push(`                Summary Net Link States (Area ${a})`, ''); for (const l of D.r3.filter(keep)) out.push(...head(l, 'Summary Links(Network)'), '  Length: 28', `  Network Mask: /${bits(l.mask)}`, `        MTID: 0         Metric: ${l.metric} `, ''); }
    if (which === 4) { out.push(`                Summary ASB Link States (Area ${a})`, ''); for (const l of D.r4.filter(keep)) out.push(...head(l, 'Summary Links(AS Boundary Router)'), '  Length: 28', '  Network Mask: /0', `        MTID: 0         Metric: ${l.metric} `, ''); }
    if (which === 7) { out.push(`                Type-7 AS External Link States (Area ${a})`, ''); for (const l of D.r7.filter(keep)) out.push(...head(l, 'AS External Link', l.P ? 'Type 7/5 translation, DC' : 'No Type 7/5 translation, DC'), '  Length: 36', `  Network Mask: /${bits(l.mask)}`, '        Metric Type: ' + (l.mt === 1 ? '1 (Comparable directly to link state metric)' : '2 (Larger than any link state path)'), '        MTID: 0 ', `        Metric: ${l.metric} `, `        Forward Address: ${n2ip(l.fa)}`, '        External Route Tag: 0', ''); }
  }
  return out.join('\n');
}
function showBR(S) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF; const C = L.c, rn = r.name;
  const out = [hdr(r), '                Base Topology (MTID 0)', '', 'Internal Router Routing Table', 'Codes: i - Intra-area route, I - Inter-area route', ''];
  const sp = C.sp[rn] || {};
  for (const [a, s] of Object.entries(sp)) for (const [v, d] of Object.entries(s.dist)) {
    if (v[0] !== 'R' || d === 0) continue; const rid = +v.slice(1); const z = Object.values(L.R).find(q => q.ospf && q.ospf.arid === rid); if (!z) continue;
    const abr = C.abr.has(z.name), asbr = C.asbr.has(z.name); if (!abr && !asbr) continue;
    for (const h of s.nh[v]) out.push(`i ${n2ip(rid)} [${d}] via ${h.gw != null ? n2ip(h.gw) : '0.0.0.0'}, ${longIf(h.ifn)}, ${[abr && 'ABR', asbr && 'ASBR'].filter(Boolean).join('/')}, Area ${a}, SPF ${L.st.spf[rn + '|' + a]?.n ?? 1}`);
  }
  for (const a of Object.keys(sp)) for (const l of (C.A[a]?.r4 || [])) { if (l.adv === r.ospf.arid) continue; const d = sp[a].dist['R' + l.adv]; if (d === undefined || sp[a].dist['R' + l.id] !== undefined) continue; for (const h of sp[a].nh['R' + l.adv]) out.push(`I ${n2ip(l.id)} [${d + l.metric}] via ${h.gw != null ? n2ip(h.gw) : '0.0.0.0'}, ${longIf(h.ifn)}, ASBR, Area ${a}, SPF ${L.st.spf[rn + '|' + a]?.n ?? 1}`); }
  return out.join('\n');
}
function showVL(S) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF;
  const out = [];
  for (const v of L.c.vl.filter(v => v.rn === r.name)) {
    out.push(`Virtual Link OSPF_VL0 to router ${n2ip(v.peer)} is ${v.up ? 'up' : 'down'}`, '  Run as demand circuit', '  DoNotAge LSA allowed.');
    if (v.up) out.push(`  Transit area ${v.T}, via interface ${longIf(v.nh[0]?.ifn || '')}`, '  Topology-MTID    Cost    Disabled     Shutdown      Topology Name', `        0           ${pad(v.cost, 8)}  no          no            Base`, '  Transmit Delay is 1 sec, State POINT_TO_POINT,', '  Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5', '    Hello due in 00:00:0' + (Math.floor(now() / 1000) % 10), '    Adjacency State FULL (Hello suppressed)');
    else out.push(`  Transit area ${v.T}`, '  Transmit Delay is 1 sec, State DOWN,');
  }
  return out.length ? out.join('\n') : '';
}
function showProto(S) {
  const L = S.L, r = R(S), o = r.ospf; const pre = ['*** IP Routing is NSF aware ***', ...(r.eigrp ? protoEigrp(S) : [])]; if (!o) return pre.join('\n');
  const C = L.c, ars = [...(C.areas[r.name] || [])];
  const out = [...pre, '', `Routing Protocol is "ospf ${o.pid}"`, '  Outgoing update filter list for all interfaces is not set', `  Incoming update filter list for all interfaces is ${o.dlIn ? '(prefix-list) ' + o.dlIn : 'not set'}`, `  Router ID ${n2ip(o.arid ?? 0)}`];
  if (C.abr.has(r.name)) out.push('  It is an area border router'); if (C.asbr.has(r.name)) out.push('  It is an autonomous system boundary router');
  out.push(`  Number of areas in this router is ${ars.length}. ${ars.filter(a => (o.areas[a]?.type || 'normal') === 'normal').length} normal ${ars.filter(a => o.areas[a]?.type === 'stub').length} stub ${ars.filter(a => o.areas[a]?.type === 'nssa').length} nssa`, `  Maximum path: ${o.maxPaths}`, '  Routing for Networks:');
  for (const n of o.nets) out.push(`    ${n2ip(n.ip)} ${n2ip(n.wc)} area ${n.area}`);
  const ic = Object.values(r.ifs).filter(i => i.o.area != null && i.o.pid === o.pid);
  if (ic.length) { out.push('  Routing on Interfaces Configured Explicitly (Area ' + ic[0].o.area + '):'); ic.forEach(i => out.push('    ' + longIf(i.name))); }
  const pas = (C.byR[r.name] || []).filter(x => x.passive); if (pas.length) { out.push('  Passive Interface(s):'); pas.forEach(x => out.push('    ' + longIf(x.n))); }
  out.push('  Routing Information Sources:', '    Gateway         Distance      Last Update');
  const src = new Set(); for (const a of ars) for (const l of Object.values(C.A[a]?.r1 || {})) if (l.adv !== o.arid && C.sp[r.name]?.[a]?.dist['R' + l.adv] !== undefined) src.add(l.adv);
  [...src].sort((p, q) => p - q).forEach(s => out.push('    ' + pad(n2ip(s), 16) + lpad(o.dist, 8) + '      00:0' + (s % 9) + ':' + String(s % 60).padStart(2, '0')));
  out.push(`  Distance: (default is ${o.dist})`);
  return out.join('\n');
}
function showPL(S) { const out = []; for (const [n, l] of Object.entries(R(S).pl)) { out.push(`ip prefix-list ${n}: ${l.length} entries`); for (const e of l.slice().sort((a, b) => a.seq - b.seq)) out.push(`   seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`); } return out.join('\n'); }
function showLog(S) { const r = R(S); return ['Syslog logging: enabled (0 messages dropped, 0 flushes, 0 overruns)', '    Console logging: level debugging', '    Buffer logging:  level debugging, ' + r.log.length + ' messages logged', '', 'Log Buffer (8192 bytes):', ...r.log].join('\n'); }

// ================================================================ EIGRP : sorties show
const eOr = S => R(S).eigrp;
const since = t => hms((now() - t) / 1000 + 61);
function showENbr(S, a) {
  const L = S.L, r = R(S), o = eOr(S); if (!o) return ''; const det = kw(a[0], 'detail');
  const out = [`EIGRP-IPv4 Neighbors for AS(${o.as})`, 'H   Address                 Interface              Hold Uptime   SRTT   RTO  Q  Seq', '                                                   (sec)         (ms)       Cnt Num'];
  const list = (L.c.eg.byR[r.name] || []).flatMap(x => x.nb.map(y => ({ x, y })));
  list.map((z, i) => ({ ...z, i })).reverse().forEach(({ x, y, i }) => {
    const y2 = y; out.push(pad(i, 4) + pad(n2ip(y.ip), 24) + pad(x.n, 23) + lpad(Math.max(1, y2.hold - (Math.floor(now() / 1000) % y2.hello) - 1), 4) + ' ' + since(Math.max(o.t0, y.r.eigrp.t0)) + '    1   100  0  ' + (3 + hash(y.key) % 40));
    if (det) { out.push(`   Version 23.0/2.0, Retrans: 0, Retries: 0, Prefixes: ${Object.keys(L.c.eg.top[y.rn] || {}).length}`, '   Topology-ids from peer - 0 '); const st = y.r.eigrp.stub; if (st) out.push(`   Stub Peer Advertising (${Object.keys(st).map(k => k.toUpperCase()).join(' ')} ) Routes`, '   Suppressing queries'); }
  });
  ev(L, 'eigrp-nei', { rn: r.name }); return out.join('\n');
}
function showEIf(S) {
  const L = S.L, r = R(S), o = eOr(S); if (!o) return '';
  const out = [`EIGRP-IPv4 Interfaces for AS(${o.as})`, '                              Xmit Queue   PeerQ        Mean   Pacing Time   Multicast    Pending', 'Interface              Peers  Un/Reliable  Un/Reliable  SRTT   Un/Reliable   Flow Timer   Routes'];
  for (const x of L.c.eg.byR[r.name] || []) if (!x.passive) out.push(pad(x.n, 25) + pad(x.nb.length, 8) + ' 0/0       0/0      ' + lpad(x.nb.length ? 1 : 0, 6) + '       0/0  ' + lpad(x.nb.length ? 50 : 0, 11) + lpad(0, 12));
  return out.join('\n');
}
const ECODES = 'Codes: P - Passive, A - Active, U - Update, Q - Query, R - Reply,\n       r - reply Status, s - sia Status \n';
function inRib(L, rn, e) { const z = (L.c.rib[rn] || []).find(q => q.p === e.p && q.m === e.m); return !!z && (/^D/.test(z.code) || (e.conn || e.red) && 'CS'.includes(z.code)); }
function showETop(S, a) {
  const L = S.L, r = R(S), o = eOr(S); if (!o) return ''; const T = Object.values(L.c.eg.top[r.name] || {}).sort((x, y) => x.p - y.p || x.m - y.m);
  const id = `AS(${o.as})/ID(${n2ip(o.arid ?? 0)})`;
  const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?$/.exec(a[0] || '');
  if (m) {
    const ip = ip2n(m[1]), len = m[2] != null ? +m[2] : a[1] && ip2n(a[1]) != null ? bits(ip2n(a[1])) : null; const e = T.find(z => len == null ? netOf(ip, z.m) === z.p : z.p === netOf(ip, len2mask(len)) && bits(z.m) === len);
    if (!e) return `EIGRP-IPv4 Topology Entry for ${id}\n%Entry ${m[0]} not in topology table`;
    const ok = inRib(L, r.name, e), out = [`EIGRP-IPv4 Topology Entry for ${id} for ${pk(e.p, e.m)}`, `  State is Passive, Query origin flag is 1, ${ok ? e.conn || e.red || e.sum ? 1 : e.succ.length : 0} Successor(s), FD is ${ok ? e.fd : 'Infinity'}`, '  Descriptor Blocks:'];
    const block = (hd, met, v, ext) => out.push(`  ${hd}, Send flag is 0x0`, `      Composite metric is (${met}), route is ${ext ? 'External' : 'Internal'}`, '      Vector metric:', `        Minimum bandwidth is ${v.bw} Kbit`, `        Total delay is ${v.dly} microseconds`, '        Reliability is 255/255', '        Load is 1/255', '        Minimum MTU is 1500', `        Hop count is ${v.hops}`, `        Originating router is ${n2ip(v.orig ?? 0)}`);
    if (e.conn) block(`0.0.0.0 (${e.conn}), from Connected`, `${e.fd}/0`, e.vec); else if (e.red) block(`0.0.0.0, from ${e.red === 'Static' ? 'Rstatic' : 'Rconnected'}`, `${e.fd}/0`, e.vec, true);
    for (const c of e.cands) block(`${n2ip(c.gw)} (${longIf(c.ifn)}), from ${n2ip(c.gw)}`, `${c.metric}/${c.rd}`, c.vec, c.vec.ext);
    ev(L, 'eigrp-top', { rn: r.name, p: pk(e.p, e.m) }); return out.join('\n');
  }
  const all = kw(a[0], 'all-links'); if (a[0] && !all) return INV;
  const out = [`EIGRP-IPv4 Topology Table for ${id}`, ECODES];
  for (const e of T) {
    const ok = inRib(L, r.name, e), vis = e.cands.filter(c => all || (ok && (c.metric === e.fd || c.rd < e.fd)));
    out.push(`P ${pk(e.p, e.m)}, ${ok ? e.conn || e.red || e.sum ? 1 : e.succ.length : 0} successors, FD is ${ok ? e.fd : 'Infinity'}${all ? ', serno ' + (1 + hash(pk(e.p, e.m)) % 60) : e.red ? ', tag is 0' : ''}`);
    if (e.conn) out.push(`        via Connected, ${e.conn}`); if (e.red) out.push(`        via R${e.red.toLowerCase()} (${e.fd}/0)`); if (e.sum) out.push(`        via Summary (${e.fd}/0), Null0`);
    for (const c of vis) out.push(`        via ${n2ip(c.gw)} (${c.metric}/${c.rd}), ${longIf(c.ifn)}`);
  }
  ev(L, all ? 'eigrp-all' : 'eigrp-topo', { rn: r.name }); return out.join('\n');
}
function protoEigrp(S) {
  const L = S.L, r = R(S), o = eOr(S), xs = L.c.eg.byR[r.name] || [];
  const out = ['', `Routing Protocol is "eigrp ${o.as}"`, '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', '  Default networks flagged in outgoing updates', '  Default networks accepted from incoming updates'];
  for (const k of Object.keys(o.redist)) out.push(`  Redistributing: ${k}`);
  out.push(`  EIGRP-IPv4 Protocol for AS(${o.as})`, `    Metric weight K1=${o.k[0]}, K2=${o.k[1]}, K3=${o.k[2]}, K4=${o.k[3]}, K5=${o.k[4]}`, '    Soft SIA disabled', '    NSF-aware route hold timer is 240', `    Router-ID: ${n2ip(o.arid ?? 0)}`);
  if (o.stub) out.push('    Stub, ' + Object.keys(o.stub).join(', '));
  out.push('    Topology : 0 (base) ', '      Active Timer: 3 min', `      Distance: internal ${o.adInt} external ${o.adExt}`, `      Maximum path: ${o.maxPaths}`, '      Maximum hopcount 100', `      Maximum metric variance ${o.variance}`, '', '  Automatic Summarization: disabled');
  const sums = Object.values(r.ifs).filter(i => i.e.sum.some(s => s.as === o.as)); if (sums.length) { out.push('  Address Summarization:'); sums.forEach(i => i.e.sum.forEach(s => out.push(`    ${pk(s.p, s.m)} for ${longIf(i.name)}`))); }
  out.push(`  Maximum path: ${o.maxPaths}`, '  Routing for Networks:'); for (const n of o.nets) out.push(`    ${n.cl ? n2ip(n.ip) : n2ip(n.ip) + '/' + bits(~n.wc >>> 0)}`);
  const ps = xs.filter(x => x.passive); if (ps.length) { out.push('  Passive Interface(s):'); ps.forEach(x => out.push('    ' + longIf(x.n))); }
  out.push('  Routing Information Sources:', '    Gateway         Distance      Last Update'); for (const x of xs) for (const y of x.nb) out.push('    ' + pad(n2ip(y.ip), 16) + lpad(o.adInt, 8) + '      ' + since(o.t0));
  out.push(`  Distance: internal ${o.adInt} external ${o.adExt}`); return out;
}

// ================================================================ IPv6 et OSPFv3 : sorties show
const CODES6 = `Codes: C - Connected, L - Local, S - Static, U - Per-user Static route
       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1
       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP
       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination
       NDr - Redirect, RL - RPL, O - OSPF Intra, OI - OSPF Inter
       OE1 - OSPF ext 1, OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1
       ON2 - OSPF NSSA ext 2, la - LISP alt, lr - LISP site-registrations
       ld - LISP dyn-eid, lA - LISP away, le - LISP extranet-policy
       a - Application`;
const ifsOrd = r => Object.values(r.ifs).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
function showV6Brief(S) { const L = S.L, r = R(S), o = []; for (const i of ifsOrd(r)) { o.push(pad(longIf(i.name), 23) + `[${i.shut ? 'administratively down/down' : ifUp(L, r, i) ? 'up/up' : 'down/down'}]`); if (!v6on(i)) { o.push('    unassigned'); continue; } o.push('    ' + U6(llAddr(r.name, i))); for (const g of i.v6) o.push('    ' + U6(pp6(g).n)); } return o.join('\n'); }
function showV6If(S, a) {
  const L = S.L, r = R(S), p = parseIfArgs(a); if (!p) return a.length ? INV : ifsOrd(r).filter(v6on).map(i => showV6If(S, [i.name])).join('\n'); const i = r.ifs[p.ifn]; if (!i) return INV;
  const o = [`${longIf(i.name)} is ${i.shut ? 'administratively down' : ifUp(L, r, i) ? 'up' : 'down'}, line protocol is ${ifUp(L, r, i) ? 'up' : 'down'}`]; if (!v6on(i)) return o[0] + '\n  IPv6 is not enabled';
  o.push(`  IPv6 is enabled, link-local address is ${U6(llAddr(r.name, i))} `, '  No Virtual link-local address(es):'); if (i.v6.length) { o.push('  Global unicast address(es):'); for (const g of i.v6.map(pp6)) o.push(`    ${U6(g.n)}, subnet is ${U6(net6(g.n, g.l))}/${g.l} `); } else o.push('  No global unicast address is configured');
  o.push('  Joined group address(es):', '    FF02::1'); if (r.v6r) o.push('    FF02::2'); const x = L.c.o3.oif[r.name + '|' + i.name]; if (x && !x.passive && !x.lo) { o.push('    FF02::5'); if (x.key === x.dr || x.key === x.bdr) o.push('    FF02::6'); }
  o.push(`  MTU is ${i.name.startsWith('Lo') ? 1514 : 1500} bytes`); return o.join('\n');
}
function showV6Route(S, a) {
  const L = S.L, rib = L.c.o3.rib[S.rn] || []; const f = (a[0] || '').toLowerCase(), pid = R(S).o3 ? R(S).o3.pid : 1;
  if (f.includes(':')) {
    const n = p6(f.split('/')[0]); if (n == null) return INV; const e = f.includes('/') ? rib.find(z => k6(z.n, z.l) === (pp6(f) ? k6(pp6(f).n, pp6(f).l) : '')) : lookup6(L, S.rn, n); if (!e) return '% Route not found';
    const kn = /^O/.test(e.code) ? `"ospf ${pid}"` : e.code === 'S' ? '"static"' : '"connected"', ty = { O: ', type intra area', OI: ', type inter area', OE2: ', type extern 2' }[e.code] || '';
    return [`Routing entry for ${k6(e.n, e.l).toUpperCase()}`, `  Known via ${kn}, distance ${e.ad}, metric ${e.cost}${ty}`, `  Route count is ${e.nh.length}/${e.nh.length}, share count 0`, '  Routing paths:', ...e.nh.flatMap(h => [`    ${h.gw != null ? U6(h.gw) + ', ' : 'directly connected via '}${h.ifn === 'Nu0' ? 'Null0' : longIf(h.ifn)}`, `      Last updated ${since(now())} ago`])].join('\n');
  }
  const flt = !f ? () => true : kw(f, 'ospf') ? e => /^O/.test(e.code) : kw(f, 'connected') ? e => e.code === 'C' : kw(f, 'static') ? e => e.code === 'S' : null; if (!flt) return INV;
  const o = [`IPv6 Routing Table - default - ${rib.length + 1} entries`, CODES6];
  for (const e of rib.filter(flt)) { o.push(`${pad(e.code, 4)}${k6(e.n, e.l).toUpperCase()} [${e.ad}/${e.cost}]`); for (const h of e.nh) o.push(`     via ${h.gw != null ? U6(h.gw) + ', ' : ''}${h.ifn === 'Nu0' ? 'Null0' : longIf(h.ifn)}${e.code === 'C' ? ', directly connected' : e.code[0] === 'L' ? ', receive' : e.null0 ? ', directly connected' : ''}`); }
  if (!f) o.push('L   FF00::/8 [0/0]', '     via Null0, receive'); return o.join('\n');
}
function hd3(S) { const o = R(S).o3; if (!o) return null; return o.arid == null ? { e: `%OSPFv3: Router process ${o.pid} is not running, please configure a router-id` } : { h: o.style === 'v3' ? `\n          OSPFv3 ${o.pid} address-family ipv6 (router-id ${n2ip(o.arid)})\n` : `\n            OSPFv3 Router with ID (${n2ip(o.arid)}) (Process ID ${o.pid})\n` }; }
const withO3 = f => (S, a = []) => { const H = hd3(S); return !H ? '' : H.e || f(S, a, H.h); };
const showO3Nbr = withO3((S, a, h) => { const o = [h, 'Neighbor ID     Pri   State           Dead Time   Interface ID    Interface']; for (const x of S.L.c.o3.byR[S.rn]) for (const n of x.nb) o.push(pad(n2ip(n.x.rid), 16) + lpad(isDRT(x.type) ? n.x.prio : 0, 3) + '   ' + pad(n.st + '/' + (n.role === '-' ? '  -' : n.role), 16) + pad(deadLeft(x), 12) + pad(ifIdx(n.x.r, n.x.n), 16) + longIf(x.n)); return o.join('\n'); });
const showO3If = withO3((S, a) => {
  const L = S.L, r = R(S), o3 = r.o3; let xs = L.c.o3.byR[r.name].slice().sort((p, q) => q.n.localeCompare(p.n, undefined, { numeric: true })); const v3 = o3.style === 'v3', full = x => x.nb.filter(n => n.st === 'FULL').length;
  if (kw(a[0], 'brief')) return [v3 ? 'Interface    PID   Area            AF         Cost  State Nbrs F/C' : 'Interface    PID   Area            Intf ID    Cost  State Nbrs F/C', ...xs.map(x => pad(x.n, 13) + pad(o3.pid, 6) + pad(x.area, 16) + pad(v3 ? 'ipv6' : ifIdx(r, x.n), 11) + pad(x.cost, 6) + pad(ifState(x), 6) + `${full(x)}/${x.nb.length}`)].join('\n');
  if (a.length) { const p = parseIfArgs(a); if (!p) return INV; xs = xs.filter(x => x.n === p.ifn); if (!xs.length) return `%OSPFv3: OSPFv3 not enabled on ${longIf(p.ifn)}`; }
  const o = [];
  for (const x of xs) {
    o.push(`${longIf(x.n)} is up, line protocol is up `, `  Link Local Address ${U6(x.ll)}, Interface ID ${ifIdx(r, x.n)}`, `  Area ${x.area}, Process ID ${o3.pid}, Instance ID 0, Router ID ${n2ip(x.rid)}`, `  Network Type ${x.type}, Cost: ${x.cost}`); if (x.type === 'LOOPBACK') { o.push('  Loopback interface is treated as a stub Host'); continue; }
    o.push(`  Transmit Delay is 1 sec, State ${STN[ifState(x)] || ifState(x)}${isDRT(x.type) ? ', Priority ' + x.prio : ''}`);
    if (isDRT(x.type)) for (const [f, t, no] of [['dr', 'Designated Router', '  No designated router on this network'], ['bdr', 'Backup Designated router', '  No backup designated router on this network']]) { const d = x[f] && L.c.o3.oif[x[f].slice(2)]; o.push(d ? `  ${t} (ID) ${n2ip(d.rid)}, local address ${U6(d.ll)}` : no); }
    o.push(`  Timer intervals configured, Hello ${x.hello}, Dead ${x.dead}, Wait ${x.dead}, Retransmit 5`, x.passive ? '    No Hellos (Passive interface)' : `    Hello due in 00:00:0${Math.floor(now() / 1000) % Math.min(10, x.hello)}`, `  Neighbor Count is ${x.nb.length}, Adjacent neighbor count is ${full(x)} `); for (const n of x.nb.filter(n => n.st === 'FULL')) o.push(`    Adjacent with neighbor ${n2ip(n.x.rid)}${n.role === 'DR' ? '  (Designated Router)' : n.role === 'BDR' ? '  (Backup Designated Router)' : ''}`); o.push('  Suppress hello for 0 neighbor(s)');
  }
  return o.join('\n');
});
const ars3 = S => [...(S.L.c.o3.areas[S.rn] || [])].sort((x, y) => +x - +y);
const showO3 = withO3(S => {
  const L = S.L, r = R(S), o3 = r.o3, Q = L.c.o3, ars = ars3(S); const o = [o3.style === 'v3' ? ` OSPFv3 ${o3.pid} address-family ipv6` : ` Routing Process "ospfv3 ${o3.pid}" with ID ${n2ip(o3.arid)}`]; if (o3.style === 'v3') o.push(` Router ID ${n2ip(o3.arid)}`);
  o.push(' Supports NSSA (compatible with RFC 3101)', ' Supports Database Exchange Summary List Optimization (RFC 5243)', ' Event-log enabled, Maximum number of events: 1000, Mode: cyclic'); if (Q.abr.has(r.name)) o.push(' It is an area border router'); if (Q.asbr.has(r.name)) o.push(' It is an autonomous system boundary router');
  o.push(' Router is not originating router-LSAs with maximum metric', ' Initial SPF schedule delay 50 msecs', ' Minimum hold time between two consecutive SPFs 200 msecs', ' Maximum wait time between two consecutive SPFs 5000 msecs', ` Number of external LSA ${Q.ext.length}. Checksum Sum ${hex(Q.ext.length * 0x4C21, 6)}`, ` Number of areas in this router is ${ars.length}. ${ars.length} normal 0 stub 0 nssa`, ' Graceful restart helper support enabled', ` Reference bandwidth unit is ${o3.refbw} mbps`, ' RFC1583 compatibility enabled');
  for (const a of ars) { o.push(`    Area ${a === '0' ? 'BACKBONE(0)' : a}`, `        Number of interfaces in this area is ${Q.byR[r.name].filter(x => x.area === a).length}`, '        SPF algorithm executed 4 times'); const rg = o3.areas[a]?.ranges || []; if (rg.length) { o.push('        Area ranges are'); rg.forEach(g => o.push(`          ${g.p.toUpperCase()} ${g.active ? `Active(${g.metric})` : 'Passive'} ${g.adv ? 'Advertise' : 'DoNotAdvertise'}`)); } }
  return o.join('\n');
});
const showO3Db = withO3((S, a, h) => {
  const L = S.L, Q = L.c.o3, o = [h], t = (a[0] || '').toLowerCase(), want = k => !t || k.startsWith(t), g = s => 60 + hash(s) % 1700, sq = s => hex(0x80000001 + hash(s) % 9, 8);
  if (t && !['router', 'network', 'inter-area', 'prefix', 'link', 'external'].some(k => k.startsWith(t))) return INV;
  const sec = (ti, hd, rows) => { if (rows.length) o.push(`                ${ti}`, '', hd, ...rows, ''); }, row = (rid, k, rest) => ` ${pad(n2ip(rid), 16)}${pad(g(k), 12)}${pad(sq(k), 12)}${rest}`;
  for (const ar of ars3(S)) {
    const mem = Object.keys(Q.areas).filter(n => Q.areas[n].has(ar)).sort((x, y) => L.R[x].o3.arid - L.R[y].o3.arid), xs = n => Q.byR[n].filter(x => x.area === ar), A = ` (Area ${ar})`;
    const dr = mem.flatMap(xs).filter(x => isDRT(x.type) && x.key === x.dr && x.nb.some(n => n.st === 'FULL'));
    if (want('router')) sec('Router Link States' + A, 'ADV Router       Age         Seq#        Fragment ID  Link count  Bits', mem.map(n => { const c = xs(n).filter(x => x.nb.some(q => q.st === 'FULL')).length, b = [Q.asbr.has(n) && 'E', Q.areas[n].size > 1 && 'B'].filter(Boolean).join(' ') || 'None'; return row(L.R[n].o3.arid, 'r' + ar + n, pad(0, 13) + pad(c, 12) + b); }));
    if (want('network')) sec('Net Link States' + A, 'ADV Router       Age         Seq#        Link ID    Rtr count', dr.map(x => row(x.rid, 'n' + x.key, pad(ifIdx(x.r, x.n), 11) + (1 + x.nb.length))));
    if (want('inter-area')) sec('Inter Area Prefix Link States' + A, 'ADV Router       Age         Seq#        Prefix', (Q.r3[ar] || []).map(l => row(l.adv, '3' + ar + l.k + l.rn, ' ' + l.k.toUpperCase())));
    if (want('link')) sec('Link (Type-8) Link States' + A, 'ADV Router       Age         Seq#        Link ID    Interface', xs(S.rn).filter(x => !x.lo).flatMap(x => [x, ...x.nb.map(n => n.x)].map(z => row(z.rid, '8' + z.key, pad(ifIdx(z.r, z.n), 11) + x.n))));
    if (want('prefix')) sec('Intra Area Prefix Link States' + A, 'ADV Router       Age         Seq#        Link ID    Ref-lstype  Ref-LSID', [...mem.map(n => row(L.R[n].o3.arid, '9' + ar + n, pad(0, 11) + pad('0x2001', 12) + '0')), ...dr.map(x => row(x.rid, '9n' + x.key, pad(ifIdx(x.r, x.n) * 1024, 11) + pad('0x2002', 12) + ifIdx(x.r, x.n)))]);
  }
  if (want('external')) sec('Type-5 AS External Link States', 'ADV Router       Age         Seq#        Prefix', Q.ext.map(e => row(e.adv, '5' + k6(e.n, e.l), ' ' + k6(e.n, e.l).toUpperCase())));
  ev(L, 'o3-db', { rn: S.rn, t }); return o.join('\n');
});
const showO3BR = withO3((S, a, h) => { const L = S.L, Q = L.c.o3, o = [h, 'Codes: i - Intra-area route, I - Inter-area route', '']; for (const ar of ars3(S)) { const s = Q.sp[S.rn][ar]; for (const [n, d] of Object.entries(s.dist)) if (n !== S.rn && (Q.abr.has(n) || Q.asbr.has(n))) for (const z of s.nh[n]) o.push(`i ${n2ip(L.R[n].o3.arid)} [${d}] via ${U6(z.gw)}, ${longIf(z.ifn)}, ${[Q.abr.has(n) && 'ABR', Q.asbr.has(n) && 'ASBR'].filter(Boolean).join('/')}, Area ${ar}, SPF 4`); } return o.join('\n'); });
function showV6Proto(S) {
  const L = S.L, r = R(S), o3 = r.o3, o = ['IPv6 Routing Protocol is "connected"', 'IPv6 Routing Protocol is "application"', 'IPv6 Routing Protocol is "ND"'];
  if (o3) { o.push(`IPv6 Routing Protocol is "ospf ${o3.pid}"`, `  Router ID ${n2ip(o3.arid ?? 0)}`); if (L.c.o3.abr.has(r.name)) o.push('  Area border router'); if (L.c.o3.asbr.has(r.name)) o.push('  Autonomous system boundary router'); const ars = ars3(S); o.push(`  Number of areas: ${ars.length} normal, 0 stub, 0 nssa`); for (const a of ars) o.push(`  Interfaces (Area ${a}):`, ...L.c.o3.byR[r.name].filter(x => x.area === a).map(x => '    ' + longIf(x.n) + (x.passive ? ' (passive)' : ''))); o.push('  Redistribution:', ...(Object.keys(o3.redist).length ? Object.keys(o3.redist).map(k => '    Redistributing protocol ' + k) : ['    None'])); }
  return o.join('\n');
}
const plTail = e => `${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`;
function showPL6(S) { const o = []; for (const [n, l] of Object.entries(R(S).pl6)) { o.push(`ipv6 prefix-list ${n}: ${l.length} entries`); for (const e of l.slice().sort((x, y) => x.seq - y.seq)) o.push(`   seq ${e.seq} ${e.act} ${e.p.toUpperCase()}${plTail(e)}`); } return o.join('\n'); }

// ================================================================ show running-config, version
function ifCfg(r, i) {
  const o = ['interface ' + longIf(i.name)], q = i.o, z = i.o3, st = r.o3 && r.o3.style === 'legacy' ? 'ipv6 ospf' : 'ospfv3', dash = s => s.toLowerCase().replace(/_/g, '-');
  if (i.desc) o.push(' description ' + i.desc); if (i.bw) o.push(' bandwidth ' + i.bw);
  o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address');
  if (r.eigrp || i.e.hello || i.e.hold) { if (i.e.hello) o.push(` ip hello-interval eigrp ${r.eigrp ? r.eigrp.as : 1} ${i.e.hello}`); if (i.e.hold) o.push(` ip hold-time eigrp ${r.eigrp ? r.eigrp.as : 1} ${i.e.hold}`); } for (const s of i.e.sum) o.push(` ip summary-address eigrp ${s.as} ${n2ip(s.p)} ${n2ip(s.m)}`);
  if (i.mtu !== 1500) o.push(' ip mtu ' + i.mtu);
  if (q.auth) o.push(' ip ospf authentication' + ({ md5: ' message-digest', null: ' null' }[q.auth] || '')); if (q.akey) o.push(' ip ospf authentication-key ' + q.akey); for (const [k, v] of Object.entries(q.md)) o.push(` ip ospf message-digest-key ${k} md5 ${v}`);
  if (q.net) o.push(' ip ospf network ' + dash(q.net)); if (q.hello != null) o.push(' ip ospf hello-interval ' + q.hello); if (q.dead != null) o.push(' ip ospf dead-interval ' + q.dead); if (q.prio !== 1) o.push(' ip ospf priority ' + q.prio); if (q.mtuIgn) o.push(' ip ospf mtu-ignore'); if (q.area != null) o.push(` ip ospf ${q.pid} area ${q.area}`); if (q.cost != null) o.push(' ip ospf cost ' + q.cost);
  if (i.dly) o.push(' delay ' + i.dly); if (!i.name.startsWith('Lo')) o.push(' negotiation auto');
  if (i.ll) o.push(` ipv6 address ${i.ll.toUpperCase()} link-local`); for (const g of i.v6) o.push(' ipv6 address ' + g.toUpperCase()); if (i.v6en) o.push(' ipv6 enable');
  if (z.net) o.push(` ${st} network ${dash(z.net)}`); if (z.hello != null) o.push(` ${st} hello-interval ${z.hello}`); if (z.dead != null) o.push(` ${st} dead-interval ${z.dead}`); if (z.prio !== 1) o.push(` ${st} priority ${z.prio}`); if (z.area != null) o.push(st === 'ospfv3' ? ` ospfv3 ${z.pid} ipv6 area ${z.area}` : ` ipv6 ospf ${z.pid} area ${z.area}`); if (z.cost != null) o.push(` ${st} cost ${z.cost}`);
  if (i.shut) o.push(' shutdown'); return o;
}
function pasCfg(o, sp) { const l = []; if (o.pasDef) { l.push(sp + 'passive-interface default'); for (const x of o.npas) l.push(sp + 'no passive-interface ' + longIf(x)); } else for (const x of o.pas) l.push(sp + 'passive-interface ' + longIf(x)); return l; }
function defCfg(d) { return 'default-information originate' + (d.always ? ' always' : '') + (d.metric != null ? ' metric ' + d.metric : '') + (d.mt != null ? ' metric-type ' + d.mt : ''); }
function showRun(S, a) {
  const r = R(S), o = r.ospf, e = r.eigrp, z = r.o3;
  if (a.length) { if (!kw(a[0], 'interface', 3)) return INV; const p = parseIfArgs(a.slice(1)); if (!p || !r.ifs[p.ifn]) return a[1] ? INV : INC; const b = ifCfg(r, r.ifs[p.ifn]); return ['Building configuration...', '', `Current configuration : ${b.join('\n').length} bytes`, '!', ...b, 'end', ''].join('\n'); }
  const out = ['!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!']; if (r.v6r) out.push('ipv6 unicast-routing', '!');
  const ord = Object.values(r.ifs).sort((x, y) => (x.name.startsWith('Lo') ? 0 : 1) - (y.name.startsWith('Lo') ? 0 : 1) || x.name.localeCompare(y.name, undefined, { numeric: true })); for (const i of ord) out.push(...ifCfg(r, i), '!');
  if (z && z.style === 'v3') {
    out.push('router ospfv3 ' + z.pid); if (z.rid != null) out.push(' router-id ' + n2ip(z.rid)); if (z.refbw !== 100) out.push(' auto-cost reference-bandwidth ' + z.refbw); out.push(' !');
    if (z.af) { out.push(' address-family ipv6 unicast', ...area3Cfg(z, '  '), ...pasCfg(z, '  '), ' exit-address-family'); } out.push('!');
  }
  if (e) {
    out.push('router eigrp ' + e.as); if (e.k.join() !== '1,0,1,0,0') out.push(' metric weights 0 ' + e.k.join(' ')); if (e.variance !== 1) out.push(' variance ' + e.variance); if (e.maxPaths !== 4) out.push(' maximum-paths ' + e.maxPaths);
    for (const n of e.nets) out.push(' network ' + n2ip(n.ip) + (n.cl ? '' : ' ' + n2ip(n.wc))); if (e.adInt !== 90 || e.adExt !== 170) out.push(` distance eigrp ${e.adInt} ${e.adExt}`); for (const k of Object.keys(e.redist)) out.push(' redistribute ' + k); out.push(...pasCfg(e, ' ')); if (e.rid != null) out.push(' eigrp router-id ' + n2ip(e.rid)); if (e.stub) out.push(' eigrp stub ' + Object.keys(e.stub).join(' ')); out.push('!');
  }
  if (o) {
    out.push('router ospf ' + o.pid); if (o.rid != null) out.push(' router-id ' + n2ip(o.rid)); if (o.maxMetric) out.push(' max-metric router-lsa'); if (o.refbw !== 100) out.push(' auto-cost reference-bandwidth ' + o.refbw);
    for (const [id, A] of Object.entries(o.areas)) {
      if (A.auth) out.push(` area ${id} authentication${A.auth === 'md5' ? ' message-digest' : ''}`); if (A.defCost !== 1) out.push(` area ${id} default-cost ${A.defCost}`); if (A.type === 'stub') out.push(` area ${id} stub${A.noSum ? ' no-summary' : ''}`); if (A.type === 'nssa') out.push(` area ${id} nssa${A.nssaDef ? ' default-information-originate' : ''}${A.noSum ? ' no-summary' : ''}`);
      for (const g of A.ranges) out.push(` area ${id} range ${n2ip(g.ip)} ${n2ip(g.mask)}${g.adv ? '' : ' not-advertise'}${g.cost != null ? ' cost ' + g.cost : ''}`); if (A.filtIn) out.push(` area ${id} filter-list prefix ${A.filtIn} in`); if (A.filtOut) out.push(` area ${id} filter-list prefix ${A.filtOut} out`);
    }
    for (const v of o.vlinks) out.push(` area ${v.area} virtual-link ${n2ip(v.peer)}`); if (o.spf.join() !== '50,200,5000') out.push(' timers throttle spf ' + o.spf.join(' ')); for (const s of o.sumAddr) out.push(` summary-address ${n2ip(s.ip)} ${n2ip(s.mask)}${s.noAdv ? ' not-advertise' : ''}`);
    for (const [k, d] of Object.entries(o.redist)) out.push(` redistribute ${k}${d.metric != null ? ' metric ' + d.metric : ''}${d.mt != null ? ' metric-type ' + d.mt : ''}${d.subnets ? ' subnets' : ''}`); out.push(...pasCfg(o, ' ')); for (const n of o.nets) out.push(` network ${n2ip(n.ip)} ${n2ip(n.wc)} area ${n.area}`); for (const n of o.nbrs) out.push(' neighbor ' + n2ip(n));
    if (o.defOrig) out.push(' ' + defCfg(o.defOrig)); if (o.maxPaths !== 4) out.push(' maximum-paths ' + o.maxPaths); if (o.dist !== 110) out.push(' distance ' + o.dist); if (o.dlIn) out.push(` distribute-list prefix ${o.dlIn} in`); if (!o.rfc1583) out.push(' no compatible rfc1583'); out.push('!');
  }
  for (const s of r.statics) out.push(`ip route ${n2ip(s.p)} ${n2ip(s.m)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + n2ip(s.nh) : ''}${s.ad !== 1 ? ' ' + s.ad : ''}`);
  for (const [nm, l] of Object.entries(r.pl)) for (const q of l) out.push(`ip prefix-list ${nm} seq ${q.seq} ${q.act} ${n2ip(q.p)}/${q.len}${plTail(q)}`);
  for (const s of r.st6) out.push(`ipv6 route ${s.p.toUpperCase()}${s.ifn ? ' ' + (s.ifn === 'Nu0' ? 'Null0' : longIf(s.ifn)) : ''}${s.nh ? ' ' + s.nh.toUpperCase() : ''}${s.ad !== 1 ? ' ' + s.ad : ''}`);
  if (z && z.style === 'legacy') { out.push('ipv6 router ospf ' + z.pid); if (z.rid != null) out.push(' router-id ' + n2ip(z.rid)); if (z.refbw !== 100) out.push(' auto-cost reference-bandwidth ' + z.refbw); out.push(...area3Cfg(z, ' '), ...pasCfg(z, ' '), '!'); }
  for (const [nm, l] of Object.entries(r.pl6)) for (const q of l) out.push(`ipv6 prefix-list ${nm} seq ${q.seq} ${q.act} ${q.p.toUpperCase()}${plTail(q)}`);
  out.push('!', 'end'); return ['Building configuration...', '', `Current configuration : ${out.join('\n').length} bytes`, ...out].join('\n');
}
function area3Cfg(z, sp) { const l = []; for (const [id, A] of Object.entries(z.areas)) { for (const g of A.ranges) l.push(`${sp}area ${id} range ${g.p.toUpperCase()}${g.adv ? '' : ' not-advertise'}${g.cost != null ? ' cost ' + g.cost : ''}`); if (A.filtIn) l.push(`${sp}area ${id} filter-list prefix ${A.filtIn} in`); if (A.filtOut) l.push(`${sp}area ${id} filter-list prefix ${A.filtOut} out`); } if (z.defOrig) l.push(sp + defCfg(z.defOrig)); for (const k of Object.keys(z.redist)) l.push(`${sp}redistribute ${k}`); return l; }
function showVersion(S) { return ['Cisco IOS XE Software, Version 17.12.04', 'Cisco IOS Software [Dublin], Virtual XE Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc3)', '', `${R(S).host} uptime is 12 weeks, 3 days, 4 hours, 11 minutes`, '', 'Configuration register is 0x2102'].join('\n'); }

// ================================================================ ping et traceroute, IPv4 et IPv6
function doPing(S, a) {
  const L = S.L; if (/^ipv?6?$/i.test(a[0] || '') && a[1]) a = a.slice(1); if (!a.length) return INC; const v6 = a[0].includes(':');
  const dst = v6 ? p6(a[0]) : ip2n(a[0]); if (dst == null) return '% Unrecognized host or address, or protocol not running.';
  let src = null; const si = a.findIndex((x, j) => j && kw(x, 'source', 2));
  if (si >= 0) { const v = a.slice(si + 1); if (!v.length) return INC; src = v6 ? p6(v[0]) : ip2n(v[0]); if (src == null) { const p = parseIfArgs(v), i = p && R(S).ifs[p.ifn]; if (i) src = v6 ? (i.v6[0] ? pp6(i.v6[0]).n : null) : i.ip; } if (src == null) return '% Invalid source address- IP address not on any of our up interfaces'; }
  const res = v6 ? ping6(L, S.rn, dst, src) : ping(L, S.rn, dst, src), ok = res === '!'; ev(L, 'ping', { rn: S.rn, dst: v6 ? f6(dst) : n2ip(dst), ok }); const sh = v6 ? U6 : n2ip;
  return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${sh(dst)}, timeout is 2 seconds:${src != null ? '\nPacket sent with a source address of ' + sh(src) : ''}\n${ok ? '!!!!!' : v6 && res === 'U' ? '\n% No valid route for destination' : res === 'U' && !lookup(L, S.rn, dst) ? '.....' : res === 'U' ? 'U.U.U' : '.....'}\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? 5 : 0}/5)${ok ? ', round-trip min/avg/max = 1/1/2 ms' : ''}`;
}
function doTrace(S, a) {
  const L = S.L; if (!a.length) return INC; const v6 = a[0].includes(':'), dst = v6 ? p6(a[0]) : ip2n(a[0]); if (dst == null) return '% Unrecognized host or address, or protocol not running.'; const w = v6 ? walk6(L, S.rn, dst) : walk(L, S.rn, dst), sh = v6 ? U6 : n2ip;
  const out = ['Type escape sequence to abort.', `Tracing the route to ${sh(dst)}`, ...(v6 ? [''] : ['VRF info: (vrf in name/id, vrf out name/id)'])]; w.hops.forEach((h, i) => out.push(`  ${i + 1} ${sh(i === w.hops.length - 1 && w.ok ? dst : h.ip)} ${1 + i} msec ${1 + i} msec ${1 + i} msec`));
  if (!w.ok) for (let n = w.hops.length + 1, k = 0; k < 3; k++, n++) out.push(`  ${n}  *  *  * `); return out.join('\n');
}

// ================================================================ coloration, onglets, topologie
function classify(t) {
  if (/^\*\w{3} +\d+ [\d:.]+: %(OSPF|OSPFv3|DUAL)-5-(ADJCHG|NBRCHANGE).*(to FULL|new adjacency)/.test(t)) return 'okk';
  if (/^\*\w{3} +\d+ [\d:.]+: %/.test(t)) return /LINK|LINEPROTO/.test(t) ? 'sys' : 'err';
  if (/^\*\w{3} +\d+ [\d:.]+: OSPF/.test(t)) return 'chg';
  if (/^% OSPF\S*: (Reload|Reference)|^        Please ensure/.test(t)) return 'chg';
  if (/^(% |%[A-Z]|Bad mask)/.test(t) || /^\s*\^$/.test(t) || /^(\.{5}|U\.U\.U)$/.test(t) || /^Success rate is 0 /.test(t)) return 'err';
  if (/^!{5}$/.test(t) || /^Success rate is 100 /.test(t)) return 'okk';
  return null;
}
const protos = lab => lab.show || ['o'];
function tabInfo(L, rn) {
  const sh = protos(L.spec), P = { d: ['EIGRP', (L.c.eg.byR[rn] || []).reduce((a, x) => a + x.nb.length, 0)], o: ['OSPF', (L.c.byR[rn] || []).reduce((a, x) => a + x.nb.filter(z => z.st === 'FULL').length, 0)], o3: ['OSPFv3', (L.c.o3.byR[rn] || []).reduce((a, x) => a + x.nb.filter(z => z.st === 'FULL').length, 0)] };
  return { ok: sh.some(k => P[k][1] > 0), label: sh.map(k => `${P[k][0]} : ${P[k][1]}`).join(' · ') };
}
const legend = '<span class="full">voisinage établi</span><span class="stuck">échange bloqué</span><span class="idle">pas de voisin</span><span class="down">lien coupé</span>';
const LB = { d: 'EIGRP', o: 'OSPF', o3: 'OSPFv3' };
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || (s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));
  const pos = lab.pos, sh = protos(lab); let s = '';
  for (const a of lab.areas || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="22" class="tar ${{ 0: 'a0', 1: 'a1', 2: 'a2' }[a.a] || 'a0'}"/><text x="${a.mid ? a.x + a.w / 2 : a.end ? a.x + a.w - 14 : a.x + 14}" y="${a.y + 19}" class="tarl"${a.mid ? ' style="text-anchor:middle"' : a.end ? ' style="text-anchor:end"' : ''}>${esc(a.label)}</text>`;
  const net = (rn, ifn) => { const i = L.R[rn].ifs[ifn]; return i && i.ip != null ? n2ip(netOf(i.ip, i.mask)) + '/' + bits(i.mask) : ''; };
  let lbl = '';
  (lab.links || []).forEach((lk, n) => {
    const [ra, ia] = lk[0].split(':'), [rb, ib] = lk[1].split(':'), [x1, y1] = pos[ra], [x2, y2] = pos[rb], seg = L.segs[n], { st, has } = X.linkState(L, seg);
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, flat = Math.abs(ux) > .8;
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${st}"/>`;
    const at = (t, up) => flat ? [x1 + dx * t, y1 + dy * t + up] : [x1 + dx * t + (up < 0 ? -8 : 8), y1 + dy * t];
    // le nom du routeur est sous son icône : un lien qui descend repousse son étiquette, un lien qui monte la garde près de lui
    const far = down => Math.min(.42, (down ? (flat ? 64 : 84) : flat ? 54 : 50) / len), side = up => flat && up ? -11 : 13, dA = dy > 20, dB = dy < -20, tag = (x, y, t, c, anc) => `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" class="${c}"${anc ? ` style="text-anchor:${anc}"` : ''}>${esc(t)}</text>`;
    const [ax, ay] = at(far(dA), side(dB)), [bx, by] = at(1 - far(dB), side(dA)); lbl += tag(ax, ay, ia, 'tif', flat ? '' : 'start') + tag(bx, by, ib, 'tif', flat ? '' : 'start');
    const [mx, my] = at(.5, flat && (dA || dB) ? -18 : -12), txt = lk[2] || net(ra, ia); if (txt) lbl += tag(mx, my, txt, 'tsn', flat ? '' : 'end');
    const on = sh.filter(k => has[k]); if (sh.length > 1 && st !== 'down') { const [px, py] = at(.5, 13); lbl += tag(px, py, on.length ? on.map(k => LB[k]).join(' + ') : 'aucun voisin', 'tsn ig-pr' + (on.length === sh.length ? ' ig-all' : ''), flat ? '' : 'start'); }
  });
  for (const lan of lab.lans || []) {
    const [sx, sy] = pos[lan.id];
    for (const e of lan.ends) { const [rn, ifn] = e.split(':'), [x, y] = pos[rn], role = X.api.role(L, rn, ifn), px = sx + (x - sx) * .58 + (Math.abs(x - sx) < 20 ? 62 : 0), py = sy + (y - sy) * .58; s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${X.endState(L, rn + '|' + ifn)}"/>`; if (/DR/.test(role || '')) lbl += `<g class="pill ${role === 'DR' ? 'dr' : role === 'BDR' ? 'bdr' : ''}"><rect x="${px - 32}" y="${py - 11}" width="64" height="22" rx="11"/><text x="${px}" y="${py + 4}">${role === 'DROTH' ? 'DROTHER' : role}</text></g>`; }
    lbl += `<g class="swg"><rect x="${sx - 40}" y="${sy - 16}" width="80" height="32" rx="8"/><path d="M${sx - 20},${sy - 5}h40M${sx + 20},${sy + 5}h-40"/></g><text x="${sx}" y="${sy + 31}" class="tsn">${esc(lan.label || net(...lan.ends[0].split(':')))}</text>`;
  }
  for (const st of lab.stubs || []) { const [x, y] = pos[st.r], up = st.up, yy = up ? y - 62 : y + 88, w = Math.max(70, st.label.length * 3.4 + 12); s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${yy}" class="lk ext"/>`; lbl += `<g class="cloudg"><rect x="${x - w}" y="${yy - 12}" width="${2 * w}" height="24" rx="12"/><text x="${x}" y="${yy + 4}">${esc(st.label)}</text></g>`; }
  s += lbl;
  for (const [rn, [x, y]] of Object.entries(pos)) {
    const r = L.R[rn]; if (!r) continue; const abr = L.c.abr.has(rn) || L.c.o3.abr.has(rn), asbr = L.c.asbr.has(rn), bd = [abr && 'ABR', asbr && 'ASBR'].filter(Boolean);
    const id = r.ospf && r.ospf.arid != null ? r.ospf.arid : r.o3 && r.o3.arid != null ? r.o3.arid : r.eigrp ? r.eigrp.arid : null;
    s += `<g class="tnode ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 8}" r="40" fill="transparent"/>${RT(x, y, 22, abr ? 'abr' : asbr ? 'asbr' : '')}<text x="${x}" y="${y + 39}" class="tnm sm">${rn}</text><text x="${x}" y="${y + 53}" class="trid">${id != null ? n2ip(id) : 'aucun routage'}</text>${bd.length ? `<text x="${x}" y="${y - 28}" class="tbadge">${bd.join(' · ')}</text>` : ''}</g>`;
  }
  svg.innerHTML = s;
}

X.exec = exec;
G.ENGINE = X.engine = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, session: X.session, api: X.api, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
})(typeof window !== 'undefined' ? window : globalThis);

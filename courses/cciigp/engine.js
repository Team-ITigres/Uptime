/* Uptime — cours CCIE IGP : interpréteur Cisco IOS XE 17.9 (modes, abréviations, « ? », erreurs, sorties show et debug) pour
   EIGRP et OSPF ensemble, et adaptateur G.ENGINE. Le modèle et les deux protocoles sont dans sim.js.
   Ordre : grammaire, configuration OSPF, configuration EIGRP, interpréteur, sorties show, running-config, topologie. */
(function (G) {
'use strict';
const X = G.CIG;
const { ip2n, n2ip, bits, validMask, len2mask, netOf, classful, hash, now, stamp, normIf, longIf, bwOf, isDRT, p6, f6, U6, net6, pp6, k6, isLL, v6on, llAddr, ifIdx,
  F4, F6, famOf, INST, mkIf, mkProc, mkO3, getArea, parseArea, proc, common, refOf, pathsOf, areaType, ridWanted, compute, ev, ifUp, lookup, walk, ping, ifState, mkInst, mkSet, instId, wideOf, eAddr, eFmt, parsePfx, dlyOf, thrOf, mmOf } = X;
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n), mk = l => n2ip(len2mask(l));
const hms = s => { s = Math.max(0, Math.floor(s)); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const hex = (n, w) => '0x' + (n >>> 0).toString(16).toUpperCase().padStart(w, '0');
const alen = x => Object.keys(x || {}).length;

// ================================================================ grammaire des commandes
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', rtr: '(config-router)#', r3: '(config-router)#', af4: '(config-router-af)#', af6: '(config-router-af)#', rtr6: '(config-rtr)#', kc: '(config-keychain)#', kck: '(config-keychain-key)#', eig: '(config-router)#', r6: '(config-rtr)#', nr: '(config-router)#', naf: '(config-router-af)#', nafi: '(config-router-af-interface)#', ntop: '(config-router-af-topology)#', rm: '(config-route-map)#', acl: '(config-std-nacl)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const R = S => S.L.R[S.rn];
const INV = '__INV__', INC = '% Incomplete command.', SIM = t => `% (simulateur) ${t}`;
const parseIfArgs = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
const kw = (s, w, min = 1) => !!s && s.length >= min && w.startsWith(s.toLowerCase());
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', exit: 'Exit from the current mode', end: 'Exit from configure mode',
  interface: 'Select an interface to configure', router: 'Enable a routing process', hostname: 'Set system\'s network name', ip: 'Internet Protocol config commands', ipv6: 'IPv6 configuration commands', ipv4: 'Address family IPv4', ospf: 'OSPF information', ospfv3: 'OSPFv3 information', neighbor: 'Neighbor list', database: 'Database summary', route: 'Routing table', network: 'Enable routing on an IP network', area: 'OSPF area parameters',
  'router-id': 'router-id for this process', 'passive-interface': 'Suppress routing updates on an interface', redistribute: 'Redistribute information from another routing protocol', 'default-information': 'Control distribution of default information', 'summary-address': 'Configure IP address summaries', 'summary-prefix': 'Configure IPv6 or IPv4 prefix summaries', 'auto-cost': 'Calculate OSPF interface cost according to bandwidth', shutdown: 'Shutdown the selected interface', address: 'Set the IP address of an interface', cost: 'Interface cost', 'hello-interval': 'Time between HELLO packets', 'dead-interval': 'Interval after which a neighbor is declared dead', priority: 'Router priority',
  authentication: 'Enable authentication', 'authentication-key': 'Authentication password (key)', 'message-digest-key': 'Message digest authentication password (key)', 'mtu-ignore': 'Ignores the MTU in DBD packets', mtu: 'Set IP Maximum Transmission Unit', bandwidth: 'Set bandwidth informational parameter', description: 'Interface specific description', 'running-config': 'Current operating configuration', brief: 'Brief summary of status and configuration', 'border-routers': 'Border and Boundary Router Information', 'virtual-links': 'Virtual link information', protocols: 'IP routing protocol process parameters and statistics', logging: 'Show the contents of logging buffers', interfaces: 'Interface status and configuration', version: 'System hardware and software status',
  debug: 'Debugging functions', undebug: 'Disable debugging functions', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', 'prefix-list': 'Build a prefix list', 'distribute-list': 'Filter networks in routing updates', 'maximum-paths': 'Forward packets over multiple paths', 'max-metric': 'Set maximum metric', copy: 'Copy from one file to another', write: 'Write running configuration to memory', terminal: 'Set terminal line parameters', 'log-adjacency-changes': 'Log changes in adjacency state', process: 'Reset OSPF process', compatible: 'Compatibility list', distance: 'Define an administrative distance', 'address-family': 'Enter Address Family command mode', 'exit-address-family': 'Exit from Address Family configuration mode', 'unicast-routing': 'Enable unicast routing',
  eigrp: 'Enhanced Interior Gateway Routing Protocol (EIGRP)', 'route-map': 'Create route-map or enter route-map command mode', 'access-list': 'Add an access list entry', 'af-interface': 'Enter Address Family interface configuration', topology: 'Topology configuration mode', stub: 'Set EIGRP as stubbed router', variance: 'Control load balancing variance', metric: 'Modify metrics and parameters for advertisement', timers: 'Adjust routing timers', throttle: 'OSPF throttle timers', spf: 'OSPF SPF throttle timers', lsa: 'OSPF LSA timers', 'prefix-suppression': 'Enable prefix suppression', 'ttl-security': 'TTL security check', statistics: 'Various OSPF Statistics', events: 'OSPF event information', traffic: 'Traffic related statistics', summary: 'Summary of all routes', delay: 'Specify interface throughput delay', 'split-horizon': 'Perform split horizon', 'hold-time': 'Configures hold time', 'routing-default-optimize': 'Set optimized timers as default in OSPF and IS-IS', match: 'Match values from routing table', weights: 'Modify metric coefficients',
  key: 'Key management', chain: 'Key-chain management', 'key-string': 'Set key string', 'cryptographic-algorithm': 'Set cryptographic authentication algorithm', debugging: 'State of each debugging option', hello: 'OSPF hello events', adj: 'OSPF adjacency events',
};
function C_(w, f, opt = {}) { return { w: w.split(' '), f, rest: !!opt.rest, sub: opt.sub || null, sub2: opt.sub2 || null, ph: opt.ph || null }; }
const ARG = (ph, sub, sub2) => ({ rest: 1, ph, sub, sub2 }); // sub : mots proposés ensuite, sub2 : après un premier argument
const NETSUB = [['broadcast', 'Specify OSPF broadcast multi-access network'], ['non-broadcast', 'Specify OSPF NBMA network'], ['point-to-point', 'Specify OSPF point-to-point network'], ['point-to-multipoint', 'Specify OSPF point-to-multipoint network']];
const AREASUB = [['authentication', 'Enable authentication'], ['default-cost', 'Set the summary default-cost of a NSSA/stub area'], ['filter-list', 'Filter networks between OSPF areas'], ['nssa', 'Specify a NSSA area'], ['range', 'Summarize routes matching address/mask (border routers only)'], ['stub', 'Specify a stub area'], ['virtual-link', 'Define a virtual link and its parameters']];
const SRC = [['static', 'Static routes'], ['connected', 'Connected']];
const DB2 = [['router', 'Router Link States'], ['network', 'Network Link States'], ['summary', 'Network Summary Link States'], ['asbr-summary', 'ASBR Summary Link States'], ['external', 'External Link States'], ['nssa-external', 'NSSA External Link States'], ['self-originate', 'Self-originated link states'], ['database-summary', 'Summary of database']];
const DB3 = [['router', 'Router Link States'], ['network', 'Network Link States'], ['inter-area', 'Inter Area Link States'], ['prefix', 'Intra Area Prefix Link States'], ['link', 'Link (Type-8) Link States'], ['external', 'External Link States'], ['nssa-external', 'NSSA External Link States']];
const V3W = [['show ospfv3', null], ['show ospfv3 ipv4', 'a4'], ['show ospfv3 ipv6', 'a6'], ['show ipv6 ospf', 'a6']];
const SHOW = [
  C_('show running-config', (S, a) => showRun(S, a), ARG(null, [['interface', 'Show interface configuration']])),
  C_('show version', S => showVersion(S)),
  C_('show ip interface brief', S => showIpIntBrief(S)),
  C_('show ip interface', (S, a) => showIpInt(S, a), ARG('<interface>')),
  C_('show ip route', (S, a) => showRoute(S, a), ARG(null, [['eigrp', 'Enhanced Interior Gateway Routing Protocol (EIGRP)'], ['ospf', 'Open Shortest Path First (OSPF)'], ['ospfv3', 'OSPFv3'], ['connected', 'Connected'], ['static', 'Static routes'], ['A.B.C.D', 'Network to display information about']])),
  C_('show ip ospf', S => showOspf(S)),
  C_('show ip ospf neighbor', (S, a) => showNbr(S, a), ARG(null, [['detail', 'detail of all neighbors']])),
  C_('show ip ospf interface', (S, a) => showOIf(S, a), ARG(null, [['brief', 'Brief summary of OSPF interface']])),
  C_('show ip ospf database', (S, a) => showDb(S, a), ARG(null, DB2)),
  C_('show ip ospf border-routers', S => showBR(S, 'o2')),
  C_('show ip ospf virtual-links', S => showVL(S, 'o2')),
  C_('show ip ospf summary-address', S => showSum(S, 'o2')),
  C_('show ip protocols', S => showProto(S)),
  C_('show ip prefix-list', S => showPL(S, 'ip', R(S).pl)),
  C_('show ipv6 interface brief', S => showV6Brief(S)),
  C_('show ipv6 interface', (S, a) => showV6If(S, a), ARG('<interface>')),
  C_('show ipv6 route', (S, a) => showV6Route(S, a), ARG(null, [['eigrp', 'Enhanced Interior Gateway Routing Protocol (EIGRP)'], ['ospf', 'Open Shortest Path First (OSPFv3)'], ['connected', 'Connected'], ['static', 'Static routes'], ['X:X:X:X::X/<0-128>', 'IPv6 prefix']])),
  C_('show ipv6 protocols', S => showV6Proto(S)),
  C_('show ipv6 prefix-list', S => showPL(S, 'ipv6', R(S).pl6)),
  ...V3W.flatMap(([w, id]) => [
    C_(w, S => perAF(S, id, showO3)),
    C_(w + ' neighbor', (S, a) => perAF(S, id, showO3Nbr, a), ARG(null, [['detail', 'detail of all neighbors']])),
    C_(w + ' interface', (S, a) => showO3If(S, id, a), ARG(null, [['brief', 'Brief summary of OSPFv3 interface']])),
    C_(w + ' database', (S, a) => perAF(S, id, showO3Db, a), ARG(null, DB3)),
    C_(w + ' border-routers', S => perAF(S, id, (S, k) => showBR(S, k))),
    C_(w + ' virtual-links', S => showVL(S, 'a6')),
    C_(w + ' summary-prefix', S => perAF(S, id, (S, k) => showSum(S, k))),
  ]),
  C_('show key chain', (S, a) => showKC(S, a), ARG('WORD')),
  C_('show logging', S => showLog(S)),
  C_('show debugging', S => showDbg(S)),
  C_('show interfaces', (S, a) => showInterfaces(S, a), ARG('<interface>')),
  C_('show clock', () => { const d = stamp().slice(1, -2).split(' ').filter(Boolean); return `*${d[2]} UTC ${new Date().toDateString().slice(0, 3)} ${d[0]} ${d[1]} ${new Date().getFullYear()}`; }),
];
const EXEC_COMMON = [
  ...SHOW,
  C_('ping', (S, a) => doPing(S, a), ARG('A.B.C.D | X:X:X:X::X')),
  C_('traceroute', (S, a) => doTrace(S, a), ARG('A.B.C.D | X:X:X:X::X')),
  C_('terminal length', () => '', ARG('<0-512>')), C_('terminal monitor', () => ''),
  C_('exit', S => { S.mode = 'exec'; return ''; }),
];
const TO = (m, clr) => S => { S.mode = m; if (clr) S.ifn = null; return ''; };
const clearAsk = (q, f) => S => { S.pending = ans => { if (/^y(es)?$/i.test(ans)) f(S); return ''; }; return { ask: q }; };
const DBG = { 'o2|hello': 'OSPF hello debugging is on', 'o2|adj': 'OSPF adjacency debugging is on', 'a4|hello': 'OSPFv3 hello events debugging is on for all processes, IPv4', 'a4|adj': 'OSPFv3 adjacency events debugging is on for all processes, IPv4', 'a6|hello': 'OSPFv3 hello events debugging is on for all processes, IPv6', 'a6|adj': 'OSPFv3 adjacency events debugging is on for all processes, IPv6' };
const dbg = (ks, msg) => (S, a, n) => { for (const k of ks) { if (n) delete R(S).dbg[k]; else { R(S).dbg[k] = true; replayDbg(S, k); } } return msg.replace('on', n ? 'off' : 'on'); };
const undebug = S => { R(S).dbg = {}; return 'All possible debugging has been turned off'; };
const DBGC = ['hello', 'adj'].flatMap(k => { const t = k === 'hello' ? 'hello' : 'adjacency', a = (w, ks, m) => [C_('debug ' + w, dbg(ks, m)), C_('undebug ' + w, (S, z) => dbg(ks, m)(S, z, true)), C_('no debug ' + w, (S, z) => dbg(ks, m)(S, z, true))];
  return [...a('ip ospf ' + k, ['o2|' + k], `OSPF ${t} debugging is on`), ...a('ospfv3 ' + k, ['a4|' + k, 'a6|' + k], `OSPFv3 ${t} events debugging is on`), ...a('ospfv3 ipv4 ' + k, ['a4|' + k], `OSPFv3 ${t} events debugging is on`), ...a('ospfv3 ipv6 ' + k, ['a6|' + k], `OSPFv3 ${t} events debugging is on`), ...a('ipv6 ospf ' + k, ['a6|' + k], `OSPFv3 ${t} events debugging is on`)]; });
const OK_ = 'Building configuration...\n[OK]';
const ask3 = 'Reset selected OSPFv3 processes? [no]: ';
const CMD = {
  exec: [...EXEC_COMMON, C_('enable', TO('priv'))],
  priv: [...EXEC_COMMON,
    C_('enable', () => ''), C_('disable', TO('exec')),
    C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('clear ip ospf process', clearAsk('Reset ALL OSPF processes? [no]: ', S => clearProc(S, ['o2']))),
    C_('clear ospfv3 process', clearAsk(ask3, S => clearProc(S, ['a4', 'a6']))), C_('clear ospfv3 ipv4 process', clearAsk(ask3, S => clearProc(S, ['a4']))), C_('clear ospfv3 ipv6 process', clearAsk(ask3, S => clearProc(S, ['a6']))),
    C_('clear ipv6 ospf process', clearAsk('Reset ALL OSPFv3 processes? [no]: ', S => clearProc(S, ['a6']))),
    C_('clear logging', S => { S.pending = () => { R(S).log = []; return ''; }; return { ask: 'Clear logging buffer [confirm]' }; }),
    C_('copy running-config startup-config', S => { S.pending = () => OK_; return { ask: 'Destination filename [startup-config]? ' }; }),
    C_('write memory', () => OK_), C_('write', () => OK_),
    ...DBGC, C_('undebug all', undebug), C_('no debug all', undebug),
  ],
  conf: [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = R(S).name; return ''; } if (!a[0]) return INC; R(S).host = a[0]; return ''; }, ARG('WORD')),
    C_('interface', cfgInterface, ARG('<interface>')),
    C_('router ospf', cfgRouterOspf, ARG('<1-65535>')),
    C_('router ospfv3', (S, a, n) => cfgO3Proc(S, a, n, 'v3'), ARG('<1-65535>')),
    C_('ipv6 router ospf', (S, a, n) => cfgO3Proc(S, a, n, 'legacy'), ARG('<1-65535>')),
    C_('ipv6 unicast-routing', (S, a, n) => { R(S).v6r = !n; return ''; }),
    C_('key chain', cfgChain, ARG('WORD  Key-chain name')),
    C_('ip route', (S, a, n) => cfgRoute(S, a, n, F4), ARG('A.B.C.D A.B.C.D A.B.C.D|<interface>')),
    C_('ipv6 route', (S, a, n) => cfgRoute(S, a, n, F6), ARG('X:X:X:X::X/<0-128> [<interface>] X:X:X:X::X')),
    C_('ip prefix-list', (S, a, n) => cfgPL(R(S).pl, F4, a, n), ARG('WORD [seq N] permit|deny A.B.C.D/LEN [ge N] [le N]')),
    C_('ipv6 prefix-list', (S, a, n) => cfgPL(R(S).pl6, F6, a, n), ARG('WORD [seq N] permit|deny X:X:X:X::X/<0-128> [ge N] [le N]')),
    C_('ip routing', () => ''), C_('end', TO('priv')), C_('exit', TO('priv')),
  ],
  kc: [C_('key', cfgKey, ARG('<0-2147483647>  Key identifier')), C_('exit', TO('conf')), C_('end', TO('priv'))],
  kck: [
    C_('key-string', (S, a, n) => { const k = curKey(S); if (n) { k.str = null; return ''; } let v = a; if (/^[0567]$/.test(v[0] || '') && v[1]) v = v.slice(1); if (!v.length) return INC; k.str = v.join(' '); return ''; }, ARG('LINE  The unencrypted (cleartext) user password')),
    C_('cryptographic-algorithm', (S, a, n) => { const k = curKey(S); if (n) { k.alg = null; return ''; } if (!a.length) return INC; const h = ALGS.filter(z => z[0].startsWith(a[0].toLowerCase())), e = ALGS.find(z => z[0] === a[0].toLowerCase()); if (!e && h.length !== 1) return h.length ? '% Ambiguous command' : INV; k.alg = (e || h[0])[0]; return ''; }, ARG(null, [['hmac-sha-1', 'HMAC-SHA-1 authentication algorithm'], ['hmac-sha-256', 'HMAC-SHA-256 authentication algorithm'], ['hmac-sha-384', 'HMAC-SHA-384 authentication algorithm'], ['hmac-sha-512', 'HMAC-SHA-512 authentication algorithm'], ['md5', 'MD5 authentication algorithm']])),
    C_('send-lifetime', () => SIM('les durées de vie des clés ne sont pas modélisées : la clé reste toujours valide'), ARG('hh:mm:ss')), C_('accept-lifetime', () => SIM('les durées de vie des clés ne sont pas modélisées : la clé reste toujours valide'), ARG('hh:mm:ss')),
    C_('key', cfgKey, ARG('<0-2147483647>  Key identifier')), C_('exit', TO('kc')), C_('end', TO('priv')),
  ],
  if: [
    C_('ip address', cfgIpAddr, ARG('A.B.C.D A.B.C.D')), C_('shutdown', cfgShut),
    C_('description', (S, a, n) => { curIf(S).desc = n ? '' : a.join(' '); return ''; }, ARG('LINE')),
    C_('bandwidth', (S, a, n) => num(a, n, 1, 100000000, null, v => { curIf(S).bw = v; }), ARG('<1-100000000>  Bandwidth in kilobits')),
    C_('negotiation auto', () => ''),
    C_('ip mtu', (S, a, n) => num(a, n, 68, 1500, 1500, v => { curIf(S).mtu = v; }), ARG('<68-1500>  MTU (bytes)')),
    C_('ipv6 mtu', (S, a, n) => num(a, n, 1280, 1500, 1500, v => { curIf(S).mtu6 = v; }), ARG('<1280-1500>  MTU (bytes)')),
    C_('ip ospf', cfgIpOspfArea, ARG('<1-65535> area <id>')),
    C_('ip ospf cost', (S, a, n) => ifNum(S, a, n, 'cost', 1, 65535), ARG('<1-65535>')),
    C_('ip ospf hello-interval', (S, a, n) => ifNum(S, a, n, 'hello', 1, 65535), ARG('<1-65535>  Seconds')),
    C_('ip ospf dead-interval', (S, a, n) => ifNum(S, a, n, 'dead', 1, 65535), ARG('<1-65535>  Seconds')),
    C_('ip ospf priority', (S, a, n) => num(a, n, 0, 255, 1, v => { curIf(S).o.prio = v; }), ARG('<0-255>')),
    C_('ip ospf network', (S, a, n) => cfgNetType(S, a, n, curIf(S).o, true), ARG(null, NETSUB, [['non-broadcast', 'Specify non-broadcast point-to-mpoint network']])),
    C_('ip ospf authentication', (S, a, n) => { const o = curIf(S).o; if (n) { o.auth = null; o.kc = null; return ''; } const k = a[0]; if (!k) o.auth = 'plain'; else if (kw(k, 'message-digest')) o.auth = 'md5'; else if (kw(k, 'null')) o.auth = 'null'; else if (kw(k, 'key-chain')) { if (!a[1]) return INC; o.auth = 'kc'; o.kc = a[1]; } else return INV; return ''; }, ARG(null, [['key-chain', 'Use a key-chain for cryptographic authentication keys'], ['message-digest', 'Use message-digest authentication'], ['null', 'Use no authentication']])),
    C_('ip ospf authentication-key', (S, a, n) => { curIf(S).o.akey = n ? null : a.join(' ').slice(0, 8) || null; return ''; }, ARG('LINE')),
    C_('ip ospf message-digest-key', (S, a, n) => cfgMd(curIf(S).o.md, a, n), ARG('<1-255> md5 LINE')),
    C_('ip ospf mtu-ignore', (S, a, n) => { curIf(S).o.mtuIgn = !n; return ''; }),
    C_('ipv6 address', cfgAddr6, ARG('X:X:X:X::X/<0-128> | X:X:X:X::X link-local')),
    C_('ipv6 enable', (S, a, n) => { curIf(S).v6en = !n; return ''; }),
    C_('ospfv3', (S, a, n) => cfgIf3(S, a, n, false), ARG('<1-65535>', IF3SUB(), [['ipv4', 'Specify parameters for IPv4 address family'], ['ipv6', 'Specify parameters for IPv6 address family']])),
    C_('ipv6 ospf', (S, a, n) => cfgIf3(S, a, n, true), ARG('<1-65535> area <id>', IF3SUB())),
    C_('exit', TO('conf', 1)), C_('end', TO('priv', 1)),
  ],
};
function IF3SUB() { return [['authentication', 'Enable authentication'], ['cost', 'Interface cost'], ['dead-interval', 'Interval after which a neighbor is declared dead'], ['hello-interval', 'Time between HELLO packets'], ['mtu-ignore', 'Ignores the MTU in DBD packets'], ['network', 'Network type'], ['prefix-suppression', 'Enable/Disable OSPFv3 prefix suppression'], ['priority', 'Router priority'], ['shutdown', 'Set OSPFv3 protocol\'s state to disable under current interface']]; }
const ALGS = [['hmac-sha-1', 'HMAC-SHA-1'], ['hmac-sha-256', 'HMAC-SHA-256'], ['hmac-sha-384', 'HMAC-SHA-384'], ['hmac-sha-512', 'HMAC-SHA-512'], ['md5', 'MD5']];
const algName = a => (ALGS.find(z => z[0] === a) || ['', '?'])[1];

// ---- commandes d'un processus. Dans router ospfv3, ce qui est tapé hors famille vaut pour les deux
const MID = { rtr: 'o2', af4: 'a4', af6: 'a6', rtr6: 'a6' };
const O = S => S.mode === 'r3' ? R(S).o3.all : S.mode === 'rtr' ? R(S).ospf : R(S).o3[MID[S.mode]];
const FAM = S => S.mode === 'af4' || S.mode === 'rtr' ? F4 : F6;
const BASE = [
  C_('router-id', cfgRid, ARG('A.B.C.D')),
  C_('passive-interface', cfgPassive, ARG('<interface>', [['default', 'Suppress routing updates on all interfaces']])),
  C_('auto-cost reference-bandwidth', (S, a, n) => num(a, n, 1, 4294967, null, v => { O(S).refbw = v; }) || (n ? '' : `% ${S.mode === 'rtr' ? 'OSPF' : 'OSPFv3'}: Reference bandwidth is changed.\n        Please ensure reference bandwidth is consistent across all routers.`), ARG('<1-4294967>  The reference bandwidth in terms of Mbits per second')),
  C_('maximum-paths', (S, a, n) => num(a, n, 1, 32, null, v => { O(S).maxPaths = v; }), ARG('<1-32>  Number of paths')),
  C_('log-adjacency-changes', () => '', ARG(null)),
];
const AFX = [
  C_('area', cfgArea, ARG('<0-4294967295>', null, AREASUB)),
  C_('default-information originate', cfgDefOrig, ARG(null, [['always', 'Always advertise default route'], ['metric', 'OSPF default metric'], ['metric-type', 'OSPF metric type for default routes']])),
  C_('redistribute', cfgRedist, ARG(null, SRC)),
  C_('distance', (S, a, n) => num(a, n, 1, 255, 110, v => { O(S).dist = v; }), ARG('<1-255>  Administrative distance')),
  C_('max-metric router-lsa', (S, a, n) => { O(S).maxMetric = !n; return ''; }, ARG(null)),
  C_('distribute-list prefix', (S, a, n) => { if (n) { O(S).dlIn = null; return ''; } if (!a[0] || !a[1]) return INC; if (!/^in$/i.test(a[1])) return INV; O(S).dlIn = a[0]; return ''; }, ARG('WORD in')),
];
const O3X = [C_('summary-prefix', (S, a, n) => cfgSum(S, a, n), ARG('X:X:X:X::X/<0-128> | A.B.C.D/LEN')), C_('authentication mode', (S, a, n) => { if (n) { O(S).authMode = null; return ''; } if (!a[0]) return INC; const k = ['deployment', 'normal'].find(z => kw(a[0], z)); if (!k) return INV; O(S).authMode = k === 'normal' ? null : k; return ''; }, ARG(null, [['deployment', 'Deployment mode of operation'], ['normal', 'Normal mode of operation']]))];
CMD.rtr = [...BASE, ...AFX,
  C_('network', cfgNetwork, ARG('A.B.C.D A.B.C.D area <id>')),
  C_('summary-address', (S, a, n) => cfgSum(S, a, n), ARG('A.B.C.D A.B.C.D [not-advertise]')),
  C_('neighbor', (S, a, n) => { const ip = ip2n(a[0]); if (ip == null) return a.length ? INV : INC; const o = O(S), k = n2ip(ip); let pr = 0; for (let j = 1; j < a.length; j++) { if (kw(a[j], 'priority') && +a[j + 1] >= 0) pr = +a[++j]; else if (kw(a[j], 'cost') || kw(a[j], 'poll-interval')) return SIM('neighbor : seule l\'option priority est modélisée, pas cost ni poll-interval'); else return INV; } o.nbrs = o.nbrs.filter(z => z.ip !== k); if (!n) o.nbrs.push({ ip: k, prio: pr }); return ''; }, ARG('A.B.C.D')),
  C_('compatible rfc1583', (S, a, n) => { O(S).rfc1583 = !n; return ''; }),
  C_('exit', TO('conf')), C_('end', TO('priv'))];
const toAF = id => S => { const o = R(S).o3; if (!o[id]) o[id] = mkProc(o.pid); S.mode = id === 'a4' ? 'af4' : 'af6'; return ''; };
const noAF = (id, f) => (S, a, n) => { if (!n) return f(S); const o = R(S).o3; o[id] = null; for (const i of Object.values(R(S).ifs)) i.o3[id].area = null; return ''; };
CMD.r3 = [...BASE, ...['ipv4', 'ipv6'].flatMap(f => { const id = f === 'ipv4' ? 'a4' : 'a6'; return [C_(`address-family ${f} unicast`, noAF(id, toAF(id))), C_(`address-family ${f}`, noAF(id, toAF(id)))]; }), C_('exit', TO('conf')), C_('end', TO('priv'))];
CMD.af4 = CMD.af6 = [...BASE, ...AFX, ...O3X, C_('exit-address-family', TO('r3')), C_('exit', TO('r3')), C_('end', TO('priv'))];
CMD.rtr6 = [...BASE, ...AFX, ...O3X, C_('exit', TO('conf')), C_('end', TO('priv'))];
// commandes réelles, mais hors du périmètre du simulateur : elles le disent, elles ne font jamais semblant d'agir
const noSim = (list, mode) => list.split(',').forEach(w => { const c = C_(w, () => SIM(`« ${w} » existe sur IOS XE, mais n'est pas modélisé ici`), { rest: 1 }); for (const m of mode) CMD[m] = CMD[m].concat(c); });
noSim('ip ospf multi-area,ip ospf bfd,ip ospf retransmit-interval,ip ospf transmit-delay,ip ospf database-filter,ip access-group,ipv6 traffic-filter', ['if']);
noSim('timers pacing,bfd all-interfaces,capability transit,nsf,default-metric,distance ospf,fast-reroute', ['rtr', 'af4', 'af6', 'rtr6']);
noSim('ipv6 access-list,event manager,ip sla,router bgp,vrf definition,logging buffered,service timestamps', ['conf']);
noSim('show ip ospf rib,show ip cef,show arp,show bfd neighbors', ['exec', 'priv']);
noSim('debug ip ospf packet,debug ip ospf events,debug ip ospf spf,debug ip routing,debug ospfv3 packet,debug all,reload', ['priv']);
const curIf = S => R(S).ifs[S.ifn], curKey = S => R(S).kc[S.kc][S.kid];
const alive = S => S.mode === 'if' ? curIf(S) : S.mode === 'kc' ? R(S).kc[S.kc] : S.mode === 'kck' ? R(S).kc[S.kc]?.[S.kid] : S.mode === 'r3' ? R(S).o3 : ['eig', 'nr', 'r6'].includes(S.mode) ? R(S).ep.includes(S.ctx.ep) : ['naf', 'nafi', 'ntop'].includes(S.mode) ? R(S).eig.includes(S.ctx.o) : S.mode === 'rm' ? curRm(S) : S.mode === 'acl' ? R(S).acl[S.ctx.acl] : MID[S.mode] ? (S.mode === 'rtr' || R(S).o3) && O(S) : true;

// ================================================================ configuration
function num(a, n, lo, hi, def, set) { if (n) { set(def); return ''; } if (!a.length) return INC; const v = +a[0]; if (!(Number.isInteger(v) && v >= lo && v <= hi)) return INV; set(v); return ''; }
const ifNum = (S, a, n, f, lo, hi) => num(a, n, lo, hi, null, v => { curIf(S).o[f] = v; });
function cfgChain(S, a, n) { const r = R(S); if (!a[0]) return INC; if (n) { delete r.kc[a[0]]; return ''; } r.kc[a[0]] ||= {}; S.kc = a[0]; S.mode = 'kc'; return ''; }
function cfgKey(S, a, n) { const v = +a[0], c = R(S).kc[S.kc]; if (!a.length) return INC; if (!(Number.isInteger(v) && v >= 0)) return INV; if (n) { delete c[v]; if (S.mode === 'kck' && S.kid === v) S.mode = 'kc'; return ''; } c[v] ||= { str: null, alg: null }; S.kid = v; S.mode = 'kck'; return ''; }
function cfgInterface(S, a, n) {
  if (!a.length) return INC; const p = parseIfArgs(a); if (!p) return INV; const r = R(S), ifn = p.ifn;
  if (n) { if (ifn.startsWith('Lo') && r.ifs[ifn]) { delete r.ifs[ifn]; return ''; } return INV; }
  if (!r.ifs[ifn]) { if (!ifn.startsWith('Lo')) return INV; r.ifs[ifn] = mkIf(ifn); S.mode = 'if'; S.ifn = ifn; return `${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(ifn)}, changed state to up`; }
  S.mode = 'if'; S.ifn = ifn; return '';
}
const pidArg = a => { const v = +a[0]; return Number.isInteger(v) && v >= 1 && v <= 65535 ? v : null; };
const dropDr = (S, id) => { for (const k of Object.keys(S.L.st.dr[id])) if (k.startsWith(S.rn + '|')) delete S.L.st.dr[id][k]; };
function cfgRouterOspf(S, a, n) {
  const pid = pidArg(a), r = R(S); if (!pid) return a.length ? INV : INC;
  if (n) { if (r.ospf && r.ospf.pid === pid) { r.ospf = null; dropDr(S, 'o2'); } return ''; }
  if (r.ospf && r.ospf.pid !== pid) return SIM(`un seul processus OSPFv2 par routeur (déjà : ospf ${r.ospf.pid})`);
  r.ospf ||= mkProc(pid); S.mode = 'rtr'; return '';
}
function cfgO3Proc(S, a, n, style) {
  const pid = pidArg(a), r = R(S); if (!pid) return a.length ? INV : INC;
  if (n) { if (r.o3 && r.o3.pid === pid) { r.o3 = null; for (const i of Object.values(r.ifs)) { i.o3.pid = null; i.o3.a4.area = i.o3.a6.area = null; } } return ''; }
  if (!r.v6r) return '% IPv6 routing not enabled';
  if (r.o3 && r.o3.pid !== pid) return SIM(`un seul processus OSPFv3 par routeur (déjà : ${r.o3.pid})`);
  r.o3 ||= mkO3(pid, style); if (style === 'v3') r.o3.style = 'v3'; else r.o3.a6 ||= mkProc(pid); S.mode = style === 'v3' ? 'r3' : 'rtr6'; return '';
}
function cfgIpAddr(S, a, n) {
  const i = curIf(S); if (n) { i.ip = null; i.len = null; return ''; }
  const ip = ip2n(a[0]), m = ip2n(a[1]); if (a.length < 2) return a.length && ip == null ? INV : INC; if (ip == null || m == null || !validMask(m)) return INV; const l = bits(m);
  if (l < 31 && (netOf(ip, m) === ip || ((ip | ~m) >>> 0) === ip)) return `Bad mask /${l} for address ${n2ip(ip)}`;
  for (const o of Object.values(R(S).ifs)) if (o !== i && o.ip != null) { const z = Math.min(o.len, l); if (F4.net(o.ip, z) === F4.net(ip, z)) return `% ${n2ip(F4.net(ip, l))} overlaps with ${longIf(o.name)}`; }
  i.ip = ip; i.len = l; return '';
}
function cfgAddr6(S, a, n) {
  const i = curIf(S); if (n && !a.length) { i.v6 = []; i.ll = null; return ''; } if (!a.length) return INC;
  if (kw(a[1], 'link-local', 2)) { const v = p6(a[0]); if (v == null || !isLL(v)) return '% Invalid link-local address'; i.ll = n ? null : f6(v); return ''; }
  const q = pp6(a[0]); if (!q || isLL(q.n)) return INV; const k = f6(q.n) + '/' + q.l; if (n) { i.v6 = i.v6.filter(z => z !== k); return ''; }
  for (const o of Object.values(R(S).ifs)) if (o !== i) for (const z of o.v6.map(pp6)) { const l = Math.min(z.l, q.l); if (net6(z.n, l) === net6(q.n, l)) return `%${longIf(i.name)}: Error: ${k6(q.n, q.l).toUpperCase()} is overlapping with ${k6(z.n, z.l).toUpperCase()} on ${longIf(o.name)}`; }
  if (!i.v6.includes(k)) i.v6.push(k); return '';
}
function cfgShut(S, a, n) {
  const i = curIf(S), was = i.shut; i.shut = !n; if (was === i.shut) return ''; const nm = longIf(i.name), lp = z => `\n${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${nm}, changed state to ${z}`;
  if (i.shut) return `${stamp()}%LINK-5-CHANGED: Interface ${nm}, changed state to administratively down${lp('down')}`;
  return `${stamp()}%LINK-3-UPDOWN: Interface ${nm}, changed state to up${ifUp(S.L, R(S), i) ? lp('up') : ''}`;
}
function cfgIpOspfArea(S, a, n) {
  const i = curIf(S), r = R(S), pid = pidArg(a); if (n && (!a.length || pid)) { i.o.pid = i.o.area = null; return ''; } if (!a.length) return INC; if (!pid || (a[1] && !kw(a[1], 'area'))) return INV; if (!a[2]) return INC;
  const ar = parseArea(a[2]); if (ar == null) return INV; if (r.ospf && r.ospf.pid !== pid) return SIM(`un seul processus OSPFv2 par routeur (déjà : ospf ${r.ospf.pid})`);
  r.ospf ||= mkProc(pid); i.o.pid = pid; i.o.area = ar; return '';
}
function cfgNetType(S, a, n, o, v2) {
  if (n) { o.net = null; if (v2) o.nbma = false; return ''; } if (!a.length) return INC;
  const k = a[0].toLowerCase(), T = [['broadcast', 'BROADCAST'], ['non-broadcast', 'NON_BROADCAST'], ['point-to-point', 'POINT_TO_POINT'], ['point-to-multipoint', 'POINT_TO_MULTIPOINT']], h = T.filter(x => x[0].startsWith(k)); if (h.length !== 1) return h.length ? `% Ambiguous command:  "network ${a[0]}"` : INV;
  const nb = !!a[1]; if (nb && !(h[0][1] === 'POINT_TO_MULTIPOINT' && kw(a[1], 'non-broadcast'))) return INV;
  if (curIf(S).name.startsWith('Lo') && h[0][1] !== 'POINT_TO_POINT') return '%OSPF: Invalid type for interface';
  if (!v2 && (nb || h[0][1] === 'NON_BROADCAST')) return SIM('les types non-broadcast ne sont modélisés qu\'en OSPFv2');
  o.net = h[0][1]; if (v2) o.nbma = nb; return '';
}
function cfgMd(md, a, n) {
  const id = +a[0]; if (!a.length) return INC; if (!(id >= 1 && id <= 255)) return INV; if (n) { delete md[id]; return ''; } if (!a[2]) return kw(a[1] || 'md5', 'md5') ? INC : INV; if (!/^md5$/i.test(a[1])) return INV;
  let k = a.slice(2); if (/^[07]$/.test(k[0]) && k[1]) k = k.slice(1); md[id] = k.join(' ').slice(0, 16); return '';
}
// authentification OSPFv3 : key-chain (RFC 7166) ou IPsec AH (RFC 4552)
function parseAuth3(a) {
  if (!a.length) return INC; if (kw(a[0], 'null')) return { auth: 'null' };
  if (kw(a[0], 'key-chain')) return a[1] ? { auth: 'kc', kc: a[1] } : INC;
  if (kw(a[0], 'ipsec')) {
    if (!a[1]) return INC; if (!kw(a[1], 'spi') || !(+a[2] >= 256 && +a[2] <= 4294967295)) return a[2] ? INV : INC; const alg = ['md5', 'sha1'].find(z => kw(a[3], z)); if (!alg) return a[3] ? INV : INC;
    let k = a.slice(4); if (/^[07]$/.test(k[0]) && k[1]) k = k.slice(1); if (!k[0]) return INC; const need = alg === 'md5' ? 32 : 40; if (!/^[0-9a-f]+$/i.test(k[0]) || k[0].length !== need) return `% Invalid key: ${alg.toUpperCase()} needs ${need} hexadecimal digits`; return { auth: 'ipsec', sec: { spi: +a[2], alg, key: k[0].toUpperCase() } };
  }
  return INV;
}
function cfgIf3(S, a, n, legacy) {
  const i = curIf(S), r = R(S), z = i.o3; let j = 0, pid = null, id = legacy ? 'a6' : null; if (!a.length) return INC;
  if (/^\d+$/.test(a[0])) { pid = pidArg(a); if (!pid) return INV; j = 1; }
  if (!legacy && a[j] && /^ipv[46]$/i.test(a[j])) { id = a[j].toLowerCase() === 'ipv4' ? 'a4' : 'a6'; j++; }
  const k = (a[j] || '').toLowerCase(), rest = a.slice(j + 1), T = id ? z[id] : z.all; if (!k) return INC; const set = (f, lo, hi) => num(rest, n, lo, hi, null, v => { T[f] = v; });
  if (kw(k, 'area') && k.length > 1) {
    if (pid == null) return INV; const ar = parseArea(rest[0]); if (ar == null) return rest[0] ? INV : INC; if (!id && rest[1]) { if (!/^ipv[46]$/i.test(rest[1])) return INV; id = /4/.test(rest[1]) ? 'a4' : 'a6'; } if (!id) return INC;
    if (n) { z[id].area = null; return ''; }
    if (!r.v6r) return '% IPv6 routing not enabled'; if (!v6on(i)) { if (id === 'a4' || !legacy) return '% OSPFv3: IPV6 is not enabled on this interface'; i.v6en = true; }
    if (r.o3 && r.o3.pid !== pid) return SIM(`un seul processus OSPFv3 par routeur (déjà : ${r.o3.pid})`); r.o3 ||= mkO3(pid, legacy ? 'legacy' : 'v3'); if (!legacy) r.o3.style = 'v3'; r.o3[id] ||= mkProc(pid); z.pid = pid; z[id].area = ar; return '';
  }
  if (kw(k, 'cost')) return set('cost', 1, 65535); if (kw(k, 'hello-interval')) return set('hello', 1, 65535); if (kw(k, 'dead-interval')) return set('dead', 1, 65535); if (kw(k, 'priority')) return set('prio', 0, 255);
  if (kw(k, 'network')) return cfgNetType(S, rest, n, T, false); if (kw(k, 'mtu-ignore')) { T.mtuIgn = !n; return ''; }
  if (kw(k, 'authentication')) { if (n) { T.auth = null; return ''; } const v = parseAuth3(rest); if (typeof v === 'string') return v; T.auth = v; return ''; }
  if (kw(k, 'shutdown')) { T.shut = n ? null : true; return ''; } if (kw(k, 'prefix-suppression', 3)) { if (rest[0] && !kw(rest[0], 'disable')) return INV; T.psup = n ? null : !rest[0]; return ''; }
  if (kw(k, 'encryption') || kw(k, 'neighbor')) return SIM(`« ospfv3 ${k} » existe mais n'est pas modélisé ici`); return INV;
}
function cfgRid(S, a, n) {
  const o = O(S), v3 = S.mode !== 'rtr', ids = S.mode === 'r3' ? ['a4', 'a6'] : [MID[S.mode]], ip = n ? null : ip2n(a[0]); if (!n && ip == null) return a.length ? INV : INC; o.rid = ip; const out = [];
  for (const id of ids) {
    const p = proc(R(S), id), c = S.L.c?.I[id]; if (!p || p.arid == null) continue; const want = ridWanted(S.L, R(S), id); if (want === p.arid || want == null) continue;
    if (!(c?.byR[S.rn] || []).some(x => x.nb.length)) { p.arid = want; continue; } // sans voisin, IOS l'applique aussitôt
    out.push(v3 ? `% OSPFv3-${p.pid}-${INST[id].AF}: Reload or use "clear ${R(S).o3.style === 'v3' ? 'ospfv3' : 'ipv6 ospf'} process" command, for this to take effect` : '% OSPF: Reload or use "clear ip ospf process" command, for this to take effect');
  }
  return out.join('\n');
}
function cfgNetwork(S, a, n) {
  const ip = ip2n(a[0]), wc = ip2n(a[1]); if (a.length < 4 && (!a[0] || ip != null) && (!a[1] || wc != null) && (!a[2] || kw(a[2], 'area'))) return INC; if (ip == null || wc == null || !kw(a[2], 'area')) return INV;
  const ar = parseArea(a[3]); if (ar == null) return INV; const o = O(S), nip = (ip & ~wc) >>> 0, ex = o.nets.find(x => x.ip === nip && x.wc === wc);
  if (n) { o.nets = o.nets.filter(x => x !== ex); return ''; }
  if (ex) return ex.area !== ar ? `% Network area ID mismatch with configured network ${n2ip(ip)} ${n2ip(wc)} area ${ex.area}` : ''; o.nets.push({ ip: nip, wc, area: ar }); return '';
}
function cfgPassive(S, a, n) {
  if (!a.length) return INC; const o = O(S); if (kw(a[0], 'default') && !normIf(a[0])) { o.pasDef = !n; o.pas.clear(); o.npas.clear(); return ''; }
  const p = parseIfArgs(a); if (!p || !R(S).ifs[p.ifn]) return INV; const def = o.pasDef || (S.mode !== 'rtr' && R(S).o3.all.pasDef);
  if (n) { o.pas.delete(p.ifn); if (S.mode === 'r3') for (const id of ['a4', 'a6']) R(S).o3[id]?.pas.delete(p.ifn); if (def) o.npas.add(p.ifn); } else { o.npas.delete(p.ifn); if (!def || !o.pasDef) o.pas.add(p.ifn); } return '';
}
function cfgArea(S, a, n) {
  const o = O(S), F = FAM(S), v3 = S.mode !== 'rtr', ar = parseArea(a[0]); if (ar == null) return a.length ? INV : INC; const k = (a[1] || '').toLowerCase(); if (!k) return INC; const A = getArea(o, ar), is = w => w.startsWith(k), T = v3 ? '% OSPFv3' : '% OSPF';
  if (is('stub') || is('nssa')) {
    const t = is('stub') ? 'stub' : 'nssa'; if (ar === '0') return `${T}: Backbone can not be configured as ${t === 'stub' ? 'stub' : 'NSSA'} area`; if (!n && o.vlinks.some(z => z.area === ar)) return `${T}: Area cannot be ${t === 'stub' ? 'a stub' : 'nssa'} as it contains a virtual link`;
    const w = a.slice(2).map(z => z.toLowerCase()), ns = w.some(z => z.length > 3 && 'no-summary'.startsWith(z)), di = t === 'nssa' && w.some(z => 'default-information-originate'.startsWith(z)), nr = t === 'nssa' && w.some(z => z.length > 3 && 'no-redistribution'.startsWith(z)), sf = t === 'nssa' && w.some(z => z.length > 2 && 'suppress-fa'.startsWith(z));
    if (w.some(z => !['no-summary', ...(t === 'nssa' ? ['default-information-originate', 'no-redistribution', 'metric', 'metric-type', 'translate', 'type7', 'suppress-fa'] : [])].some(q => q.startsWith(z)) && !/^\d+$/.test(z))) return INV;
    if (n) { if (ns) A.noSum = false; if (di) A.nssaDef = false; if (nr) A.noRedist = false; if (sf) A.supFa = false; if (!ns && !di && !nr && !sf) Object.assign(A, { supFa: false, type: 'normal', noSum: false, nssaDef: false, noRedist: false }); return ''; }
    if (A.type !== t) Object.assign(A, { type: t, noSum: false, nssaDef: false, noRedist: false }); if (ns) A.noSum = true; if (di) A.nssaDef = true; if (nr) A.noRedist = true; if (sf) A.supFa = true; return '';
  }
  if (is('range')) {
    let q, j; if (F.v === 4 && !String(a[2]).includes('/')) { const ip = ip2n(a[2]), m = ip2n(a[3]); if (a.length < 4) return INC; if (ip == null || m == null || !validMask(m)) return INV; q = { p: netOf(ip, m), l: bits(m) }; j = 4; } else { q = F.parse(a[2]); if (!q) return a[2] ? INV : INC; j = 3; }
    const key = F.key(q.p, q.l); A.ranges = A.ranges.filter(g => g.k !== key); if (n) return ''; const g = { k: key, adv: true, cost: null, active: 0 };
    for (; j < a.length; j++) { if (kw(a[j], 'not-advertise')) g.adv = false; else if (kw(a[j], 'advertise')) g.adv = true; else if (/^cost$/i.test(a[j]) && +a[j + 1] >= 0) g.cost = +a[++j]; else return INV; } A.ranges.push(g); return '';
  }
  if (is('authentication')) {
    if (n) { A.auth = null; A.kc = A.sec = null; return ''; }
    if (!v3) { if (a[2] && !kw(a[2], 'message-digest')) return kw(a[2], 'key-chain') ? SIM('en OSPFv2, la key chain se pose sur l\'interface : ip ospf authentication key-chain') : INV; A.auth = a[2] ? 'md5' : 'plain'; return ''; }
    const v = parseAuth3(a.slice(2)); if (typeof v === 'string') return v; Object.assign(A, { auth: v.auth, kc: v.kc || null, sec: v.sec || null }); return '';
  }
  if (is('virtual-link')) {
    if (S.mode === 'af4') return SIM('virtual link réservé à la famille IPv6 : la RFC 5838 l\'exclut pour IPv4'); if (ar === '0') return `${T}: Area 0 can not be a transit area`;
    const rid = ip2n(a[2]); if (rid == null) return a[2] ? INV : INC; const ex = o.vlinks.find(z => z.area === ar && z.peer === rid), w = a.slice(3);
    if (n && !w.length) { o.vlinks = o.vlinks.filter(z => z !== ex); return ''; }
    if (A.type !== 'normal') return `${T}: Area ${ar} is a stub or nssa so virtual links are not allowed`;
    const vl = ex || { area: ar, peer: rid, auth: null, kc: null, md: {}, akey: null }, d = { auth: vl.auth, kc: vl.kc }; let j = 0;
    while (j < w.length) {
      if (kw(w[j], 'authentication') && w[j].length <= 14) { if (n) { d.auth = d.kc = null; break; } const m = w[j + 1]; if (m && kw(m, 'message-digest') && !/key$/.test(m)) { d.auth = 'md5'; j += 2; } else if (m && kw(m, 'null')) { d.auth = 'null'; j += 2; } else if (m && kw(m, 'key-chain')) { if (!w[j + 2]) return INC; d.auth = 'kc'; d.kc = w[j + 2]; j += 3; } else { d.auth = 'plain'; j++; } }
      else if (/^authentication-k/i.test(w[j])) { vl.akey = n ? null : w[j + 1]; j += 2; }
      else if (/^message-digest-k/i.test(w[j]) || kw(w[j], 'message-digest-key')) { const e = cfgMd(vl.md, w.slice(j + 1), n); if (e) return e; j = w.length; }
      else if (['hello-interval', 'dead-interval', 'retransmit-interval', 'transmit-delay', 'ttl-security'].some(z => kw(w[j], z))) return SIM('les timers du virtual link restent à leur valeur par défaut (10/40)');
      else return INV;
    }
    Object.assign(vl, d); if (!ex) o.vlinks.push(vl); return '';
  }
  if (is('default-cost')) return num(a.slice(2), n, 0, 16777214, 1, v => { A.defCost = v; });
  if (is('filter-list')) { if (!a[4]) return INC; if (!kw(a[2], 'prefix') || !/^(in|out)$/i.test(a[4])) return INV; A[a[4].toLowerCase() === 'in' ? 'filtIn' : 'filtOut'] = n ? null : a[3]; return ''; }
  return INV;
}
function extOpts(a, d) { for (let i = 0; i < a.length; i++) { const w = a[i].toLowerCase(); if (d.always !== undefined && 'always'.startsWith(w)) d.always = true; else if (d.subnets !== undefined && 'subnets'.startsWith(w)) d.subnets = true; else if (w === 'metric' || w === 'metric-type') { const v = +a[++i]; if (!(v >= 0) || (w === 'metric-type' && v !== 1 && v !== 2)) return null; d[w === 'metric' ? 'metric' : 'mt'] = v; } else return null; } return d; }
function cfgDefOrig(S, a, n) { const o = O(S); if (n) { o.defOrig = null; return ''; } const d = extOpts(a, { always: false, metric: null, mt: null }); if (!d) return INV; o.defOrig = d; return ''; }
function cfgRedist(S, a, n) {
  const o = O(S), k = ['static', 'connected'].find(z => kw(a[0], z)); if (!k) return a.length ? SIM('seules les redistributions static et connected sont modélisées ; le reste est au cours enaredist') : INC; if (n) { delete o.redist[k]; return ''; }
  const d = extOpts(a.slice(1), S.mode === 'rtr' ? { subnets: false, metric: null, mt: null } : { metric: null, mt: null }); if (!d) return INV; o.redist[k] = d; return S.mode === 'rtr' && !d.subnets ? '% Only classful networks will be redistributed' : '';
}
function cfgSum(S, a, n) {
  const F = FAM(S), o = O(S); let q, w; if (S.mode === 'rtr') { const ip = ip2n(a[0]), m = ip2n(a[1]); if (a.length < 2) return INC; if (ip == null || m == null || !validMask(m)) return INV; q = { p: netOf(ip, m), l: bits(m) }; w = a[2]; } else { q = F.parse(a[0]); if (!q) return a[0] ? INV : INC; w = a[1]; }
  if (w && !kw(w, 'not-advertise')) return INV; const k = F.key(q.p, q.l); o.sums = o.sums.filter(z => z.k !== k); if (!n) o.sums.push({ k, noAdv: !!w, active: 0 }); return '';
}
function cfgRoute(S, a, n, F) {
  const r = R(S), f = F.v === 4 ? 'st4' : 'st6'; let q, w;
  if (F.v === 4) { const ip = ip2n(a[0]), m = ip2n(a[1]); if (a.length < 2) return INC; if (ip == null || m == null || !validMask(m)) return INV; q = { p: netOf(ip, m), l: bits(m) }; w = a.slice(2); } else { q = F6.parse(a[0]); if (!q) return a[0] ? INV : INC; w = a.slice(1); }
  const k = F.key(q.p, q.l); let ifn = null, nh = null, ad = 1;
  if (w[0] && /^null\s*0$/i.test(w[0])) { ifn = 'Nu0'; w = w.slice(1); } else { const g = parseIfArgs(w); if (g) { if (!r.ifs[g.ifn]) return INV; ifn = g.ifn; w = w.slice(g.used); } }
  if (w[0] && !/^\d+$/.test(w[0])) { const v = F.addr(w[0]); if (v == null) return INV; if (F.v === 6 && isLL(v) && !ifn) return '% Interface has to be specified for a link-local nexthop'; nh = F.v === 4 ? n2ip(v) : f6(v); w = w.slice(1); }
  if (w[0]) { ad = +w[0]; if (!(ad >= 1 && ad <= 255)) return INV; }
  if (n) { r[f] = r[f].filter(s => !(s.k === k && (!nh || s.nh === nh) && (!ifn || s.ifn === ifn))); return ''; } if (!ifn && !nh) return INC;
  if (!r[f].some(s => s.k === k && s.nh === nh && s.ifn === ifn)) r[f].push({ k, nh, ifn, ad }); return '';
}
function cfgPL(store, F, a, n) {
  const name = a[0]; if (!name) return INC; let i = 1, seq = null; if (n && a.length === 1) { delete store[name]; return ''; }
  if (kw(a[i], 'seq')) { seq = +a[i + 1]; if (!(seq >= 1)) return INV; i += 2; }
  if (n && a.length === i) { store[name] = (store[name] || []).filter(e => e.seq !== seq); return ''; }
  const act = ['permit', 'deny'].find(z => kw(a[i], z)); if (!act) return a[i] ? INV : INC; const q = F.parse(a[i + 1]); if (!q) return a[i + 1] ? INV : INC;
  let ge = null, le = null; for (let j = i + 2; j < a.length; j += 2) { if (/^ge$/i.test(a[j])) ge = +a[j + 1]; else if (/^le$/i.test(a[j])) le = +a[j + 1]; else return INV; }
  if ((ge != null && !(ge > q.l && ge <= F.max)) || (le != null && !(le >= (ge ?? q.l + 1) && le <= F.max))) return `% Invalid prefix range for ${a[i + 1]}, make sure: len < ge-value <= le-value`;
  const k = F.key(q.p, q.l), list = store[name] || (store[name] = []); if (n) { store[name] = list.filter(e => !(e.act === act && e.k === k && e.ge === ge && e.le === le)); return ''; }
  if (seq == null) seq = (list.length ? Math.max(...list.map(e => e.seq)) : 0) + 5; const x = list.findIndex(e => e.seq === seq); if (x >= 0) list.splice(x, 1); list.push({ seq, act, k, ge, le }); return '';
}
function clearProc(S, ids) {
  const L = S.L, r = R(S);
  for (const id of ids) { const o = proc(r, id); if (!o) continue; o.arid = ridWanted(L, r, id); dropDr(S, id); for (const v of Object.values(L.st.dr[id])) for (const f of ['dr', 'bdr']) if (v[f] && v[f].startsWith(r.name + '|')) v[f] = null; L.st.flap.push({ id, rid: o.arid, rn: r.name }); o.t0 = now(); }
  compute(L);
}
function replayDbg(S, key) { const [id, kind] = key.split('|'); for (const e of S.L.c.errs) if (e.rn === S.rn && e.id === id && e.kind === kind) R(S).out.push(stamp() + e.msg); }
function showDbg(S) { const o = Object.keys(R(S).dbg).filter(k => k.includes('|')), e = eDbg(S); if (!o.length && !e.length) return ''; const v2 = o.filter(k => k.startsWith('o2')), v3 = o.filter(k => !k.startsWith('o2')); return [...(e.length ? ['EIGRP:', ...e] : []), ...(v2.length ? ['IP routing:', ...v2.map(k => '  ' + DBG[k])] : []), ...(v3.length ? ['OSPFv3:', ...v3.map(k => '  ' + DBG[k])] : [])].join('\n'); }


// ================================================================ configuration : EIGRP, classic et named
const intg = (s, lo, hi) => /^\d+$/.test(s || '') && +s >= lo && +s <= hi ? +s : null, eo = S => S.ctx.o;
const afi = S => eo(S).afi[S.ctx.afi] ||= mkSet(), eifs = (S, af, as) => (curIf(S).e[af + '|' + as] ||= mkSet());
function routerEigrp(S, a, n) {
  if (!a.length) return INC; const r = R(S), id = a[0], classic = /^\d+$/.test(id); if (classic && intg(id, 1, 65535) == null) return INV; const style = classic ? 'classic' : 'named'; let ep = r.ep.find(e => e.af !== 6 && e.id === id);
  if (n) { if (ep) { r.ep = r.ep.filter(e => e !== ep); r.eig = r.eig.filter(o => !(o.style === style && o.id === id && !(classic && o.af === 6))); } return ''; }
  if (!ep) { if (classic && r.eig.some(o => o.style === 'named' && o.as === +id && o.af === 4)) return SIM(`l'AS ${id} est déjà porté par un processus named sur ce routeur`); r.ep.push(ep = { id, style, af: classic ? 4 : 0 }); if (classic) r.eig.push(mkInst('classic', id, +id, 4)); }
  S.ctx = { ep, o: classic ? r.eig.find(o => o.style === 'classic' && o.id === id && o.af === 4) : null }; S.mode = classic ? 'eig' : 'nr'; return '';
}
function router6(S, a, n) {
  const as = intg(a[0], 1, 65535), r = R(S); if (as == null) return a.length ? INV : INC; if (!r.v6r) return '% IPv6 routing not enabled'; let ep = r.ep.find(e => e.af === 6 && e.id === a[0]);
  if (n) { r.ep = r.ep.filter(e => e !== ep); r.eig = r.eig.filter(o => !(o.style === 'classic' && o.af === 6 && o.as === as)); return ''; } if (!ep) { r.ep.push(ep = { id: a[0], style: 'classic', af: 6 }); r.eig.push(mkInst('classic', a[0], as, 6)); }
  S.ctx = { ep, o: r.eig.find(o => o.style === 'classic' && o.af === 6 && o.as === as) }; S.mode = 'r6'; return '';
}
const namedAf = af => (S, a, n) => {
  let j = 0; if (kw(a[j], 'unicast')) j++; if (kw(a[j], 'vrf')) return SIM('EIGRP par VRF est au cours cciroute'); if (!a[j]) return INC; if (!kw(a[j], 'autonomous-system')) return INV; const as = intg(a[j + 1], 1, 65535), r = R(S), id = S.ctx.ep.id; if (as == null) return a[j + 1] ? INV : INC;
  let o = r.eig.find(z => z.style === 'named' && z.id === id && z.af === af && z.as === as); if (n) { r.eig = r.eig.filter(z => z !== o); return ''; }
  if (!o) { if (r.eig.some(z => z.af === af && z.as === as)) return SIM(`l'AS ${as} est déjà porté par un autre processus de ce routeur`); r.eig.push(o = mkInst('named', id, as, af)); } S.ctx.o = o; S.mode = 'naf'; return '';
};
function eNetwork(S, a, n) {
  const o = eo(S), ip = ip2n(a[0]); if (o.af === 6) return INV; if (ip == null) return a.length ? INV : INC; const cl = a[1] == null; let wc = cl ? (~classful(ip)) >>> 0 : ip2n(a[1]); if (wc == null) return INV; if (wc && validMask(wc) && !validMask(~wc >>> 0)) wc = ~wc >>> 0; // IOS accepte un masque et l'inverse
  const nip = (ip & ~wc) >>> 0, had = o.nets.length; o.nets = o.nets.filter(x => !(x.ip === nip && x.wc === wc)); if (n) return o.nets.length === had ? '%Network not found' : ''; o.nets.push({ ip: nip, wc, cl }); return '';
}
function ePassive(S, a, n) {
  const o = eo(S); if (kw(a[0], 'default')) { o.pasDef = !n; o.pas.clear(); o.npas.clear(); return ''; } const p = parseIfArgs(a); if (!p) return a.length ? INV : INC; if (!R(S).ifs[p.ifn]) return INV;
  if (o.pasDef) { if (n) o.npas.add(p.ifn); else o.npas.delete(p.ifn); } else if (n) o.pas.delete(p.ifn); else o.pas.add(p.ifn); return '';
}
const STUBS = [['connected', 'Do advertise connected routes'], ['leak-map', 'Allow dynamic prefixes based on the leak-map'], ['receive-only', 'Set receive only neighbor'], ['redistributed', 'Do advertise redistributed routes'], ['static', 'Do advertise static routes'], ['summary', 'Do advertise summary routes']], STK = STUBS.map(x => x[0]).filter(k => k !== 'leak-map');
function eStub(S, a, n) {
  const o = eo(S); if (n) { o.stub = null; return ''; } if (!a.length) { o.stub = { connected: true, summary: true }; return ''; } const s = {};
  for (let j = 0; j < a.length; j++) { const k = STUBS.map(x => x[0]).find(z => kw(a[j], z, z[0] === 'r' ? 3 : 1)); if (!k) return INV; if (k === 'leak-map') { if (!a[j + 1]) return INC; s.leak = a[++j]; } else s[k] = true; }
  if (s['receive-only'] && Object.keys(s).length > 1) return INV; o.stub = s; return '';
}
const eRedist = (S, a, n) => { const o = eo(S), k = ['static', 'connected'].find(z => kw(a[0], z)); if (!k) return a.length ? (/^(ospf|ospfv3|bgp|rip|eigrp|isis)$/i.test(a[0]) ? SIM('la redistribution entre protocoles est au cours cciroute') : INV) : INC; if (n) delete o.redist[k]; else o.redist[k] = true; return ''; };
function eWeights(S, a, n) { const o = eo(S); if (n) { o.k = [1, 0, 1, 0, 0]; return ''; } const v = a.map(Number); if (v.length < 6) return INC; if (v[0] !== 0 || v.some(z => !(Number.isInteger(z) && z >= 0 && z <= 255))) return INV; o.k = v.slice(1, 6); return ''; }
function eDist(S, a, n) { const o = eo(S); if (n) { o.adInt = 90; o.adExt = 170; return ''; } if (a.length < 2) return INC; const i = intg(a[0], 1, 255), x = intg(a[1], 1, 255); if (i == null || x == null) return INV; o.adInt = i; o.adExt = x; return ''; }
function eDl(S, a, n) { // distribute-list prefix NOM in|out [interface]
  if (!kw(a[0], 'prefix')) return a.length ? SIM('distribute-list : seule la forme « prefix NOM in|out [interface] » est modélisée') : INC; if (!a[1] || !a[2]) return INC; const dir = ['in', 'out'].find(d => d === a[2].toLowerCase()); if (!dir) return INV; let ifn = null; if (a[3]) { const p = parseIfArgs(a.slice(3)); if (!p || !R(S).ifs[p.ifn]) return INV; ifn = p.ifn; }
  const o = eo(S); o.dl = o.dl.filter(d => !(d.dir === dir && d.ifn === ifn)); if (!n) o.dl.push({ pl: a[1], dir, ifn }); return '';
}
function eRid(S, a, n) { const o = eo(S); if (n) { o.rid = o.arid = null; return ''; } const v = ip2n(a[0]); if (!v) return a.length ? INV : INC; o.rid = o.arid = n2ip(v); return ''; }
function eUpgrade(S, a) { // eigrp upgrade-cli NOM : conversion du processus classic
  const name = a[0], r = R(S), ep = S.ctx.ep; if (!name) return INC; if (/^\d/.test(name)) return INV;
  S.pending = ans => {
    if (!/^y(es)?$/i.test(ans)) return ''; if (r.ep.some(e => e.id === name)) return SIM(`le processus ${name} existe déjà`); const o = r.eig.find(z => z.style === 'classic' && z.id === ep.id && z.af === 4), k = '4|' + o.as;
    for (const i of Object.values(r.ifs)) if (i.e[k]) { o.afi[i.name] = i.e[k]; delete i.e[k]; } const p = (x, v) => { (o.afi[x] ||= mkSet()).pas = v; }; if (o.pasDef) { p('default', true); o.npas.forEach(x => p(x, false)); } else o.pas.forEach(x => p(x, true));
    o.pasDef = false; o.pas.clear(); o.npas.clear(); o.style = 'named'; o.id = name; ep.style = 'named'; ep.id = name; ep.af = 0; S.mode = 'conf'; compute(S.L); return '';
  };
  return { ask: `Configuration will be converted from router eigrp ${ep.id} to router eigrp ${name}.\nAre you sure you want to proceed? ? [yes/no]: ` };
}
const SETS = { // réglages d'interface : mêmes gestes, deux endroits (interface en classic, af-interface en named)
  hello: (s, a, n) => num(a, n, 1, 65535, null, v => { s.hello = v; }), hold: (s, a, n) => num(a, n, 1, 65535, null, v => { s.hold = v; }), sh: (s, a, n) => { s.sh = n ? false : null; return ''; }, nhs: (s, a, n) => { s.nhs = n ? false : null; return ''; },
  chain: (s, a, n) => { if (n) { s.chain = null; return ''; } if (!a[0]) return INC; s.chain = a[0]; return ''; },
  mode: (s, a, n) => { if (n) { s.mode = s.pwd = null; return ''; } if (!a[0]) return INC; if (kw(a[0], 'md5')) { s.mode = 'md5'; s.pwd = null; return ''; } if (!kw(a[0], 'hmac-sha-256')) return INV; let p = a.slice(1); if (/^[07]$/.test(p[0]) && p[1]) p = p.slice(1); if (!p[0]) return INC; s.mode = 'sha'; s.pwd = p[0]; return ''; },
  sum: af => (s, a, n) => { // adresse et masque (ou préfixe), distance facultative, puis leak-map
    let q; if (af === 6 || /\//.test(a[0] || '')) { q = parsePfx(a[0]); if (!q || q.af !== af) return a.length ? INV : INC; a = a.slice(1); } else { const ip = ip2n(a[0]), m = ip2n(a[1]); if (a.length < 2) return INC; if (ip == null || m == null || !validMask(m)) return INV; q = { n: X.netE(4, BigInt(ip), bits(m)), l: bits(m) }; a = a.slice(2); }
    if (/^\d+$/.test(a[0] || '')) { if (intg(a[0], 1, 255) == null) return INV; a = a.slice(1); } let leak = null; if (a[0]) { if (!kw(a[0], 'leak-map')) return INV; if (!a[1]) return INC; leak = a[1]; }
    const p = eFmt(af, q.n); s.sum = s.sum.filter(z => !(z.p === p && z.l === q.l)); if (!n) s.sum.push({ p, l: q.l, leak }); return '';
  },
};
const byAs = (af, f) => (S, a, n) => { const as = intg(a[0], 1, 65535); if (as == null) return a.length ? INV : INC; return f(eifs(S, af, as), a.slice(1), n); }, byAf = f => (S, a, n) => f(afi(S), a, n);
const AS = '<1-65535>  Autonomous System', PASARG = ARG('<interface>', [['default', 'Suppress routing updates on all interfaces']]);
const ECORE = [
  C_('eigrp router-id', eRid, ARG('A.B.C.D')), C_('eigrp stub', eStub, ARG(null, STUBS)), C_('eigrp log-neighbor-changes', () => ''), C_('eigrp log-neighbor-warnings', () => '', ARG(null)), C_('network', eNetwork, ARG('A.B.C.D [A.B.C.D wildcard]')),
  C_('metric weights', eWeights, ARG('0 K1 K2 K3 K4 K5')), C_('shutdown', (S, a, n) => { eo(S).shut = !n; return ''; }), C_('neighbor', () => SIM('les voisins EIGRP statiques ne sont pas modélisés dans ce cours'), ARG(null)),
];
const ETOPO = [ // en classic, au niveau du processus ; en named, dans topology base
  C_('variance', (S, a, n) => num(a, n, 1, 128, 1, v => { eo(S).variance = v; }), ARG('<1-128>  Metric variance multiplier')), C_('maximum-paths', (S, a, n) => num(a, n, 1, 32, 4, v => { eo(S).maxPaths = v; }), ARG('<1-32>  Number of paths')), C_('distance eigrp', eDist, ARG('<1-255> <1-255>  internal, external')),
  C_('redistribute', eRedist, ARG(null, SRC)), C_('distribute-list', eDl, ARG(null, [['prefix', 'Filter prefixes in address-family updates']])), C_('timers active-time', (S, a, n) => { if (kw(a[0], 'disabled')) { eo(S).act = 0; return ''; } return num(a, n, 1, 65535, 3, v => { eo(S).act = v; }); }, ARG('<1-65535>  EIGRP active-state time limit in minutes', [['disabled', 'disable EIGRP time limit for active state']])),
  C_('auto-summary', (S, a, n) => n ? '' : SIM('auto-summary n\'est pas modélisé dans ce cours : il est désactivé par défaut')),
];
const OUT = m => [C_('exit', TO(m)), C_('end', TO('priv'))];
CMD.eig = [...ECORE, ...ETOPO, C_('passive-interface', ePassive, PASARG), C_('eigrp upgrade-cli', eUpgrade, ARG('WORD')), ...OUT('conf')];
CMD.r6 = [...ECORE.filter(c => c.w[0] !== 'network'), ...ETOPO.filter(c => c.w[0] !== 'auto-summary'), C_('passive-interface', ePassive, PASARG), ...OUT('conf')];
CMD.nr = [...[4, 6].map(af => C_(`address-family ipv${af}`, namedAf(af), ARG(null, [['unicast', 'Address Family Modifier'], ['autonomous-system', 'Specify Address-Family Autonomous System Number']]))), C_('shutdown', (S, a, n) => { for (const o of R(S).eig) if (o.style === 'named' && o.id === S.ctx.ep.id) o.shut = !n; return ''; }), ...OUT('conf')];
CMD.naf = [...ECORE, C_('metric rib-scale', (S, a, n) => num(a, n, 1, 255, 128, v => { eo(S).rs = v; }), ARG('<1-255>  Rib scale value')),
  C_('af-interface', (S, a, n) => { const o = eo(S), p = kw(a[0], 'default') ? { ifn: 'default' } : parseIfArgs(a); if (!p) return a.length ? INV : INC; if (p.ifn !== 'default' && !R(S).ifs[p.ifn]) return INV; if (n) { delete o.afi[p.ifn]; return ''; } S.ctx.afi = p.ifn; afi(S); S.mode = 'nafi'; return ''; }, ARG('<interface>', [['default', 'Apply to all interfaces in this address-family']])),
  C_('topology base', TO('ntop')), C_('exit-address-family', TO('nr')), ...OUT('nr')];
CMD.ntop = [...ETOPO, C_('exit-af-topology', TO('naf')), ...OUT('naf')];
CMD.nafi = [C_('hello-interval', byAf(SETS.hello), ARG('<1-65535>  Seconds between hello transmissions')), C_('hold-time', byAf(SETS.hold), ARG('<1-65535>  Seconds before neighbor is considered down')), C_('split-horizon', byAf(SETS.sh)), C_('next-hop-self', byAf(SETS.nhs)), C_('passive-interface', byAf((s, a, n) => { s.pas = !n; return ''; })), C_('shutdown', byAf((s, a, n) => { s.shut = !n; return ''; })),
  C_('authentication mode', byAf(SETS.mode), ARG(null, [['hmac-sha-256', 'HMAC-SHA-256 Authentication'], ['md5', 'Keyed message digest']])), C_('authentication key-chain', byAf(SETS.chain), ARG('WORD  name of key-chain')), C_('summary-address', (S, a, n) => SETS.sum(eo(S).af)(afi(S), a, n), ARG('A.B.C.D A.B.C.D [<1-255>] [leak-map WORD] | X:X:X:X::X/<0-128>')),
  C_('bandwidth-percent', () => SIM('bandwidth-percent existe, mais n\'est pas modélisé ici'), ARG('<1-999999>')), C_('bfd', () => SIM('BFD est au cours cciroute'), ARG(null)), C_('exit-af-interface', TO('naf')), ...OUT('naf')];
CMD.if = [...CMD.if, C_('delay', (S, a, n) => num(a, n, 1, 16777215, null, v => { curIf(S).dly = v; }), ARG('<1-16777215>  Throughput delay (tens of microseconds)')),
  ...[[4, 'ip'], [6, 'ipv6']].flatMap(([af, w]) => [C_(w + ' hello-interval eigrp', byAs(af, SETS.hello), ARG(AS)), C_(w + ' hold-time eigrp', byAs(af, SETS.hold), ARG(AS)), C_(w + ' split-horizon eigrp', byAs(af, SETS.sh), ARG(AS)), C_(w + ' authentication mode eigrp', byAs(af, SETS.mode), ARG(AS, null, [['md5', 'Keyed message digest']])), C_(w + ' authentication key-chain eigrp', byAs(af, SETS.chain), ARG(AS)), C_(w + ' summary-address eigrp', byAs(af, SETS.sum(af)), ARG(AS))]),
  C_('ipv6 eigrp', (S, a, n) => { const as = intg(a[0], 1, 65535), i = curIf(S); if (as == null) return a.length ? INV : INC; i.e6 = i.e6.filter(x => x !== as); if (!n) i.e6.push(as); return ''; }, ARG(AS))];
// ---------------------------------------------------------------- route-map et ACL standard, pour les leak-map
const PDS = [['permit', 'Route map permits set operations'], ['deny', 'Route map denies set operations']];
function cfgRm(S, a, n) {
  const r = R(S), name = a[0]; if (!name) return INC; let act = 'permit', seq = 10; if (a[1]) { act = ['permit', 'deny'].find(z => kw(a[1], z)); if (!act) return INV; if (a[2]) { seq = intg(a[2], 0, 65535); if (seq == null) return INV; } }
  if (n) { if (a.length < 3) delete r.rm[name]; else { r.rm[name] = (r.rm[name] || []).filter(s => s.seq !== seq); if (!r.rm[name].length) delete r.rm[name]; } return ''; } r.rm[name] ||= []; let s = r.rm[name].find(z => z.seq === seq); if (!s) r.rm[name].push(s = { seq, act, m: [] }); s.act = act; r.rm[name].sort((x, y) => x.seq - y.seq); S.ctx = { rm: name, seq }; S.mode = 'rm'; return '';
}
const curRm = S => R(S).rm[S.ctx.rm]?.find(z => z.seq === S.ctx.seq);
const matchIp = af => (S, a, n) => { const s = curRm(S), pl = kw(a[0], 'prefix-list'), names = pl ? a.slice(1) : a; if (!names.length && !n) return INC; if (af === 6 && !pl) return SIM('en IPv6, seule la forme « match ipv6 address prefix-list » est modélisée'); s.m = s.m.filter(m => !(m.af === af && m.pl === pl && (n && names.length ? m.names.some(x => names.includes(x)) : true))); if (!n) s.m.push({ af, pl, names }); return ''; };
CMD.rm = [C_('match ip address', matchIp(4), ARG('WORD', [['prefix-list', 'Match entries of prefix-lists']])), C_('match ipv6 address', matchIp(6), ARG(null, [['prefix-list', 'Match entries of prefix-lists']])), C_('description', () => '', ARG('LINE')), ...['match interface', 'match tag', 'set metric', 'set tag', 'continue'].map(w => C_(w, () => SIM(`« ${w} » existe dans une route-map, mais n'est pas modélisé ici`), ARG(null))), ...OUT('conf')];
function aceArgs(a) { const act = ['permit', 'deny'].find(z => kw(a[0], z)); if (!act) return a.length ? INV : INC; if (!a[1]) return INC; if (kw(a[1], 'any')) return { act, ip: 0, wc: 0xFFFFFFFF }; const h = kw(a[1], 'host'), ip = ip2n(h ? a[2] : a[1]), w = h ? 0 : a[2] ? ip2n(a[2]) : 0; if (ip == null || w == null) return INV; return { act, ip: (ip & ~w) >>> 0, wc: w }; }
function cfgAcl(S, a, n) { const r = R(S), id = a[0]; if (!id) return INC; if (intg(id, 1, 99) == null && intg(id, 1300, 1999) == null) return intg(id, 100, 2699) != null ? SIM('ACL étendues non modélisées : ici, une ACL ne sert qu\'à choisir des préfixes') : INV; if (n) { delete r.acl[id]; return ''; } const e = aceArgs(a.slice(1)); if (typeof e === 'string') return e; (r.acl[id] ||= []).push(e); return ''; }
function cfgNacl(S, a, n) { const r = R(S); if (!kw(a[0], 'standard')) return a.length ? SIM('seules les ACL standard sont modélisées') : INC; if (!a[1]) return INC; if (n) { delete r.acl[a[1]]; return ''; } r.acl[a[1]] ||= []; S.ctx = { acl: a[1] }; S.mode = 'acl'; return ''; }
CMD.acl = ['permit', 'deny'].map(w => C_(w, (S, a, n) => { const e = aceArgs([w, ...a]); if (typeof e === 'string') return e; const l = R(S).acl[S.ctx.acl]; if (n) R(S).acl[S.ctx.acl] = l.filter(z => !(z.act === e.act && z.ip === e.ip && z.wc === e.wc)); else l.push(e); return ''; }, ARG('A.B.C.D [A.B.C.D wildcard]'))).concat(OUT('conf'));
CMD.conf = [...CMD.conf, C_('router eigrp', routerEigrp, ARG('<1-65535> | WORD  EIGRP Virtual-Instance Name')), C_('ipv6 router eigrp', router6, ARG(AS)), C_('route-map', cfgRm, ARG('WORD  Route map tag', null, PDS)), C_('access-list', cfgAcl, ARG('<1-99>  IP standard access list')), C_('ip access-list', cfgNacl, ARG(null, [['standard', 'Standard Access List']])), C_('routing-default-optimize', (S, a, n) => { R(S).slow = n; return ''; })];
// ---------------------------------------------------------------- OSPF : ce que ce cours ajoute au processus
const thr = (k, lo) => (S, a, n) => { if (n) { O(S).thr[k] = null; return ''; } if (k === 'lsa' && kw(a[0], 'all')) a = a.slice(1); if (a.length < 3) return INC; const v = a.slice(0, 3).map((x, j) => intg(x, j ? 1 : lo, 600000)); if (v.includes(null)) return INV; if (v[0] > v[1] || v[1] > v[2]) return SIM('donne trois valeurs croissantes : départ, attente, maximum (IOS corrige de lui-même un ordre incohérent)'); O(S).thr[k] = v; return ''; };
function cfgMm(S, a, n) {
  if (n) { O(S).mm = null; return ''; } const v3 = S.mode !== 'rtr', m = { stub: false, ext: null, sum: null, boot: null };
  for (let j = 0; j < a.length; j++) { const val = () => intg(a[j + 1], 1, 16777215) != null ? +a[++j] : 16711680; if (kw(a[j], 'include-stub', 3) || v3 && kw(a[j], 'stub-prefix-lsa', 2)) m.stub = true; else if (kw(a[j], 'external-lsa')) m.ext = val(); else if (kw(a[j], 'summary-lsa', 2) || v3 && kw(a[j], 'inter-area-lsas', 3)) m.sum = val(); else if (kw(a[j], 'on-startup')) { if (kw(a[j + 1], 'wait-for-bgp')) { m.boot = 'bgp'; j++; } else { m.boot = intg(a[j + 1], 5, 86400); if (m.boot == null) return a[j + 1] ? INV : INC; j++; } } else return INV; } O(S).mm = m; return '';
}
const OX = [C_('timers throttle spf', thr('spf', 1), ARG('<1-600000>  Delay between receiving a change to SPF calculation in milliseconds')), C_('timers throttle lsa', thr('lsa', 0), ARG('<0-600000>  Delay to generate first occurrence of LSA in milliseconds')), C_('timers lsa arrival', (S, a, n) => num(a, n, 0, 600000, null, v => { O(S).thr.arr = v; }), ARG('<0-600000>  The minimum interval in milliseconds between accepting the same LSA')),
  C_('prefix-suppression', (S, a, n) => { O(S).psup = n ? null : true; return ''; }), C_('shutdown', (S, a, n) => { O(S).shut = n ? null : true; return ''; })];
for (const m of ['rtr', 'r3', 'af4', 'af6', 'rtr6']) CMD[m] = [...CMD[m].filter(c => c.w[0] !== 'max-metric'), ...OX, C_('max-metric router-lsa', cfgMm, ARG(null, m === 'rtr' ? [['external-lsa', 'Override external-lsa metric with max-metric value'], ['include-stub', 'Set maximum metric for stub links in router-LSAs'], ['on-startup', 'Set maximum metric temporarily after reboot'], ['summary-lsa', 'Override summary-lsa metric with max-metric value']] : [['external-lsa', 'Override External LSA metric with max-metric value'], ['inter-area-lsas', 'Override inter-area-lsas metric with max-metric value'], ['on-startup', 'Set maximum metric temporarily after reboot'], ['stub-prefix-lsa', 'Set maximum metric for stub links in prefix LSAs']]))];
CMD.rtr = [...CMD.rtr, C_('ttl-security all-interfaces', (S, a, n) => { if (n) { O(S).ttl = null; return ''; } if (!a.length) { O(S).ttl = 0; return ''; } if (!kw(a[0], 'hops')) return INV; return num(a.slice(1), false, 1, 254, null, v => { O(S).ttl = v; }); }, ARG(null, [['hops', 'maximum number of IP hops allowed']]))];
CMD.if = [...CMD.if, C_('ip ospf shutdown', (S, a, n) => { curIf(S).o.shut = n ? null : true; return ''; }), C_('ip ospf prefix-suppression', (S, a, n) => { if (a[0] && !kw(a[0], 'disable')) return INV; curIf(S).o.psup = n ? null : !a[0]; return ''; }, ARG(null, [['disable', 'Disable prefix suppression on this interface']])),
  C_('ip ospf ttl-security', (S, a, n) => { const o = curIf(S).o; if (n) { o.ttl = null; return ''; } if (!a.length) { o.ttl = 0; return ''; } if (kw(a[0], 'disable')) { o.ttl = 'off'; return ''; } if (!kw(a[0], 'hops')) return INV; return num(a.slice(1), false, 1, 254, null, v => { o.ttl = v; }); }, ARG(null, [['disable', 'Disable ttl-security on this interface'], ['hops', 'maximum number of IP hops allowed']]))];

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
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); const ex = p.trim().replace(/^\S+\s*/, ''); let re; try { re = new RegExp(ex); } catch (e) { re = new RegExp(ex.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); }
    if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l));
    else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l));
    else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); }
    else if ('section'.startsWith(k)) { const out = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on || re.test(l)) out.push(l); } lines = out; }
  }
  return lines.join('\n');
}
// « show ip ospf 1 neighbor », « show ospfv3 1 ipv4 neighbor » : le numéro de processus est facultatif
function noPid(t) { const j = kw(t[0], 'show', 2) || kw(t[0], 'clear', 2) || kw(t[0], 'debug', 3) ? (/^ospfv/i.test(t[1] || '') ? 2 : kw(t[2], 'ospf', 2) ? 3 : 0) : 0; return j && /^\d+$/.test(t[j] || '') ? t.filter((x, i) => i !== j) : t; }
// renvoie { out, ask? }
function exec(S, line) {
  const L = S.L;
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); return { out: o || '' }; }
  const bar = line.indexOf('|'), cmd = bar < 0 ? line : line.slice(0, bar), pipes = bar < 0 ? [] : [line.slice(bar + 1)]; // un seul filtre, comme IOS : un second « | » appartient à l'expression
  let toks = tokenize(cmd); if (!toks.length) return { out: '' };
  let mode = S.mode;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) {
    const save = S.mode; S.mode = 'priv'; const r = exec(S, toks.slice(1).join(' ') + (pipes.length ? '|' + pipes[0] : '')); if (S.mode === 'priv') S.mode = save; return r;
  }
  if (/^\^z$/i.test(toks[0])) { if (isCfg(mode)) S.mode = 'priv'; return { out: '' }; }
  let neg = false;
  if (toks[0].toLowerCase() === 'no' && (isCfg(mode) || toks[1] && /^deb/i.test(toks[1]))) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: '% Incomplete command.' }; }
  if (!isCfg(mode)) toks = noPid(toks); else if (/^kc/.test(mode) && kw(toks[0], 'key', 3) && toks[0].length === 3 && kw(toks[1], 'chain', 2)) mode = S.mode = 'conf';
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
  if (list === CMD.exec || list === CMD.priv) toks = noPid(toks);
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

// ================================================================ sorties show : adresses et table de routage IPv4
const NO_OSPF = '%OSPF: Router process not running';
const hdr = r => `\n            OSPF Router with ID (${n2ip(r.ospf.arid ?? 0)}) (Process ID ${r.ospf.pid})\n`;
const Qof = (S, id) => S.L.c.I[id];
const ifsOrd = r => Object.values(r.ifs).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
const ifStatus = (L, r, i) => i.shut ? ['administratively down', 'down'] : ifUp(L, r, i) ? ['up', 'up'] : ['down', 'down'];
function showIpIntBrief(S) {
  const r = R(S), out = ['Interface              IP-Address      OK? Method Status                Protocol'];
  for (const i of ifsOrd(r)) { const [s, p] = ifStatus(S.L, r, i); out.push(pad(longIf(i.name), 23) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + pad('YES', 4) + pad(i.ip != null ? 'manual' : 'unset', 7) + pad(s, 22) + p); }
  return out.join('\n');
}
function showIpInt(S, a) {
  const p = parseIfArgs(a); if (!p) return a.length ? INV : INC; const r = R(S), i = r.ifs[p.ifn]; if (!i) return INV; const [s, pr] = ifStatus(S.L, r, i), out = [`${longIf(i.name)} is ${s}, line protocol is ${pr}`];
  if (i.ip == null) return out.concat('  Internet protocol processing disabled').join('\n'); const x = Qof(S, 'o2').oif[r.name + '|' + i.name];
  return out.concat(`  Internet address is ${n2ip(i.ip)}/${i.len}`, '  Broadcast address is 255.255.255.255', `  MTU is ${i.mtu} bytes`, '  Helper address is not set', '  Directed broadcast forwarding is disabled', ...(x && !x.passive && !x.lo ? ['  Multicast reserved groups joined: 224.0.0.5' + (x.key === x.dr || x.key === x.bdr ? ' 224.0.0.6' : '')] : []), '  Outgoing Common access list is not set', '  Outgoing access list is not set', '  Inbound Common access list is not set', '  Inbound  access list is not set').join('\n');
}
function showInterfaces(S, a) {
  const r = R(S), p = a.length ? parseIfArgs(a) : null; if (a.length && (!p || !r.ifs[p.ifn])) return INV;
  return (p ? [r.ifs[p.ifn]] : ifsOrd(r)).map(i => { const [s, pr] = ifStatus(S.L, r, i), t = i.name.slice(0, 2); return `${longIf(i.name)} is ${s}, line protocol is ${pr}\n  Hardware is ${{ Lo: 'Loopback', Se: 'NIM-1T', Te: 'C8300-2N2S-4T2X' }[t] || 'vNIC'}\n  ${i.desc ? 'Description: ' + i.desc + '\n  ' : ''}${i.ip != null ? 'Internet address is ' + n2ip(i.ip) + '/' + i.len + '\n  ' : ''}MTU ${t === 'Lo' ? 1514 : 1500} bytes, BW ${bwOf(i)} Kbit/sec, DLY ${dlyOf(i)} usec,\n     reliability 255/255, txload 1/255, rxload 1/255`; }).join('\n');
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
const ageOf = (S, F, e) => hms((now() - (S.L.st.rt[S.rn + '|' + F.key(e.p, e.l)]?.t ?? now())) / 1000 + 74);
function routeLine(S, e, top, short) {
  let code = e.code; if (e.l === 0) code = code.replace(/^(\w)\s?/, '$1*'); const lead = pad(code, top ? 6 : 9) + (short ? n2ip(e.p) : F4.key(e.p, e.l)), t = ageOf(S, F4, e);
  if (e.code === 'C' || e.code === 'L') return `${lead} is directly connected, ${longIf(e.nh[0].ifn)}`;
  if (e.code === 'S') { const h = e.nh[0]; return h.ifn === 'Nu0' ? `${lead} is directly connected, Null0` : h.gw != null ? `${lead} [${e.ad}/0] via ${n2ip(h.gw)}` : `${lead} is directly connected, ${longIf(h.ifn)}`; }
  if (e.null0) return `${lead} is a summary, ${t}, Null0`;
  return e.nh.map((h, j) => (j ? ' '.repeat(lead.length + 1) : lead + ' ') + `[${e.ad}/${h.metric ?? e.cost}] via ${h.gw != null ? n2ip(h.gw) : '0.0.0.0'}, ${t}, ${longIf(h.ifn)}`).join('\n');
}
function showRoute(S, a) {
  const all = S.L.c.rib[4][S.rn] || [], f = (a[0] || '').toLowerCase(); let rib = all;
  if (f && ip2n(f.split('/')[0]) != null) return routeEntry(S, f, a[1]);
  if (f) { const g = kw(f, 'eigrp') ? e => e.src === 'e' : 'ospfv3' === f ? e => e.src === 'a4' : kw(f, 'ospf') ? e => e.src === 'o2' : kw(f, 'connected') ? e => 'CL'.includes(e.code) : kw(f, 'static') ? e => e.code === 'S' : null; if (!g) return INV; rib = rib.filter(g); }
  const def = all.find(e => e.l === 0), out = [CODES, def ? `Gateway of last resort is ${def.nh[0]?.gw != null ? n2ip(def.nh[0].gw) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''], groups = new Map();
  for (const e of rib) { if (e.l === 0) { out.push(routeLine(S, e, true)); continue; } const cl = bits(classful(e.p)); if (e.l < cl) { out.push(routeLine(S, e, true)); continue; } const k = F4.key(e.p, cl); if (!groups.has(k)) groups.set(k, { cl, net: F4.net(e.p, cl), list: [] }); groups.get(k).list.push(e); }
  for (const g of groups.values()) {
    if (g.list.length === 1 && g.list[0].l === g.cl) { out.push(routeLine(S, g.list[0], true)); continue; } const ls = new Set(g.list.map(e => e.l)), n = g.list.length;
    if (ls.size === 1) { out.push(`      ${n2ip(g.net)}/${[...ls][0]} is subnetted, ${n} subnet${n > 1 ? 's' : ''}`); g.list.forEach(e => out.push(routeLine(S, e, false, true))); }
    else { out.push(`      ${n2ip(g.net)}/${g.cl} is variably subnetted, ${n} subnets, ${ls.size} masks`); g.list.forEach(e => out.push(routeLine(S, e, false))); }
  }
  return out.join('\n');
}
const TYPES = { 'O': 'intra area', 'O IA': 'inter area', 'O E1': 'extern 1', 'O E2': 'extern 2', 'O N1': 'NSSA extern 1', 'O N2': 'NSSA extern 2' };
function routeEntry(S, s, mask) {
  const L = S.L, rib = L.c.rib[4][S.rn] || [], q = s.includes('/') ? F4.parse(s) : mask ? { p: netOf(ip2n(s), ip2n(mask) ?? 0), l: bits(ip2n(mask) ?? 0) } : null, e = q ? rib.find(z => z.p === q.p && z.l === q.l) : lookup(L, S.rn, F4, ip2n(s));
  if (!e || (!q && e.l === 0 && ip2n(s) !== 0)) return '% Network not in table';
  const out = [`Routing entry for ${F4.key(e.p, e.l)}`], t = ageOf(S, F4, e), star = j => j ? ' ' : '*';
  if (e.code === 'C' || e.code === 'L') return out.concat('  Known via "connected", distance 0, metric 0 (connected, via interface)', '  Routing Descriptor Blocks:', `  * directly connected, via ${longIf(e.nh[0].ifn)}`, '      Route metric is 0, traffic share count is 1').join('\n');
  if (e.code === 'S') { const h = e.nh[0]; return out.concat(`  Known via "static", distance ${e.ad}, metric 0`, '  Routing Descriptor Blocks:', `  * ${h.gw != null ? n2ip(h.gw) : 'directly connected, via ' + (h.ifn === 'Nu0' ? 'Null0' : longIf(h.ifn))}`, '      Route metric is 0, traffic share count is 1').join('\n'); }
  if (e.src === 'e') {
    const vec = (v, me, sh) => [`      Route metric is ${me}, traffic share count is ${sh}`, `      Total delay is ${Math.floor(v.dly / 1e6)} microseconds, minimum bandwidth is ${v.bw} Kbit`, '      Reliability 255/255, minimum MTU 1500 bytes', `      Loading 1/255, Hops ${v.hops}`]; out.push(`  Known via "eigrp ${e.as}", distance ${e.ad}, metric ${e.cost}, type ${e.code === 'D' ? 'internal' : 'external'}`, `  Redistributing via eigrp ${e.as}`);
    if (e.null0) return out.concat('  Routing Descriptor Blocks:', '  * directly connected, via Null0', ...vec(e.vec, e.cost, 1)).join('\n'); out.push(`  Last update from ${n2ip(e.nh[0].gw)} on ${longIf(e.nh[0].ifn)}, ${t} ago`, '  Routing Descriptor Blocks:'); e.nh.forEach((h, j) => out.push(`  ${star(j)} ${n2ip(h.gw)}, from ${n2ip(h.gw)}, ${t} ago, via ${longIf(h.ifn)}`, ...vec(h.vec, h.metric, h.share))); return out.join('\n');
  }
  out.push(`  Known via "${e.src === 'a4' ? 'ospfv3' : 'ospf'} ${proc(R(S), e.src).pid}", distance ${e.ad}, metric ${e.cost}${TYPES[e.code] ? ', type ' + TYPES[e.code] : ''}${e.fwd != null ? ', forward metric ' + e.fwd : ''}`);
  if (e.null0) return out.concat('  Routing Descriptor Blocks:', '  * directly connected, via Null0', '      Route metric is 0, traffic share count is 1').join('\n');
  out.push(`  Last update from ${n2ip(e.nh[0].gw ?? 0)} on ${longIf(e.nh[0].ifn)}, ${t} ago`, '  Routing Descriptor Blocks:'); const org = h => e.via != null ? n2ip(e.via) : n2ip(intraFrom(S, e) ?? h.gw ?? 0);
  e.nh.forEach((h, j) => out.push(`  ${star(j)} ${n2ip(h.gw ?? 0)}, from ${org(h)}, ${t} ago, via ${longIf(h.ifn)}`, `      Route metric is ${e.cost}, traffic share count is 1`)); return out.join('\n');
}
function intraFrom(S, e) { const D = Qof(S, e.src).A[e.area], F = F4; for (const l of Object.values(D?.r1 || {})) if (l.links.some(k => k.t === 3 && k.l === e.l && F.net(k.p, k.l) === e.p)) return l.adv; return Object.values(D?.r2 || {}).find(l => l.gl.some(g => g.p === e.p && g.l === e.l))?.adv; }

// ================================================================ sorties show : OSPFv2
const areasOf = (S, id) => [...(Qof(S, id).areas[S.rn] || [])].sort((a, b) => +a - +b);
const cnt = (r, id, ars, t) => ars.filter(a => areaType(proc(r, id), a) === t).length;
const roleLine = (Q, rn) => Q.abr.has(rn) && Q.asbr.has(rn) ? ['It is an area border and autonomous system boundary router'] : Q.abr.has(rn) ? ['It is an area border router'] : Q.asbr.has(rn) ? ['It is an autonomous system boundary router'] : [];
function areaBlock(S, id, a, v3) {
  const L = S.L, r = R(S), Q = Qof(S, id), A = proc(r, id).areas[a], xs = Q.byR[r.name].filter(x => x.area === a), abr = Q.abr.has(r.name), lo = xs.filter(x => x.lo).length, out = [`    Area ${a === '0' ? 'BACKBONE(0)' : a}`, `        Number of interfaces in this area is ${xs.length}${lo && !v3 ? ` (${lo} loopback)` : ''}`];
  if (Q.vl.some(v => v.rn === r.name && v.T === a && v.up)) out.push('        This area has transit capability: Virtual Link Endpoint');
  if (A?.type === 'stub') out.push(`        It is a stub area${A.noSum ? ', no summary LSA in this area' : ''}`, ...(abr ? [`        Generates stub default route with cost ${A.defCost}`] : []));
  if (A?.type === 'nssa') out.push(`        It is a NSSA area${A.noSum ? ', no summary LSA in this area' : ''}`, ...(abr ? ['        Perform type-7/type-5 LSA translation' + (Q.A[a]?.translator && Q.A[a].translator !== r.name ? ', suppressed: another router is the translator' : '')] : []), ...(A.nssaDef || (A.noSum && abr) ? ['        Generates NSSA default route with cost 1'] : []));
  if (!v3) out.push(`        Area has ${A?.auth === 'md5' ? 'message digest authentication' : A?.auth === 'plain' ? 'simple password authentication' : 'no authentication'}`); else if (A?.auth && A.auth !== 'null') out.push(`        ${A.auth === 'kc' ? `Cryptographic authentication, key chain ${A.kc}` : `${A.sec.alg === 'md5' ? 'MD5' : 'SHA-1'} Authentication, SPI ${A.sec.spi}`}`);
  const sp = L.st.spf[id + '|' + r.name + '|' + a]; if (!v3) out.push(`        SPF algorithm last executed ${hms(sp ? (now() - sp.t) / 1000 + 74 : 0)}.${String(now() % 1000).padStart(3, '0')} ago`); out.push(`        SPF algorithm executed ${sp ? sp.n : 0} times`);
  const rg = A?.ranges || []; if (!v3 || rg.length) out.push('        Area ranges are'); for (const g of rg) out.push(`           ${g.k.toUpperCase()} ${g.active ? 'Active(' + g.metric + ')' : 'Passive'} ${g.adv ? 'Advertise' : 'DoNotAdvertise'}`);
  const D = Q.A[a], n = D ? alen(D.r1) + alen(D.r2) + D.r3.length + D.r4.length + D.r7.length : 0; out.push(`        Number of LSA ${n}. Checksum Sum ${hex(n * 0x1A2B3 & 0xFFFFFF, 6)}`, ...(v3 ? [] : ['        Number of opaque link LSA 0. Checksum Sum 0x000000']), '        Number of DCbitless LSA 0', '        Number of indication LSA 0', '        Number of DoNotAge LSA 0', '        Flood list length 0'); return out;
}
const redistLines = o => { const rd = Object.entries(o.redist); return rd.length || o.defOrig ? [' Redistributing External Routes from,', ...rd.map(([k, d]) => `    ${k}${d.metric != null ? ` with metric mapped to ${d.metric}` : ''}${d.subnets ? ', includes subnets in redistribution' : ''}`)] : []; };
const spfT = (r, id) => { const t = thrOf(r, id, 'spf'); return [` Initial SPF schedule delay ${t[0]} msecs`, ` Minimum hold time between two consecutive SPFs ${t[1]} msecs`, ` Maximum wait time between two consecutive SPFs ${t[2]} msecs`]; };
const lsaT = (r, id) => { const t = thrOf(r, id, 'lsa'); return [` Initial LSA throttle delay ${t[0]} msecs`, ` Minimum hold time for LSA throttle ${t[1]} msecs`, ` Maximum wait time for LSA throttle ${t[2]} msecs`, ` Minimum LSA arrival ${thrOf(r, id, 'arr')} msecs`]; };
function mmLines(r, id) { const m = mmOf(r, id); if (!m) return [' Router is not originating router-LSAs with maximum metric']; return [' Originating router-LSAs with maximum metric', `    Condition: ${m.boot == null ? 'always, State: active' : m.boot === 'bgp' ? 'on startup while BGP is converging, State: inactive' : `on startup for ${m.boot} seconds, State: inactive`}`, ...(m.stub ? ['    Advertise stub links with maximum metric in router-LSAs'] : []), ...(m.sum ? [`    Advertise summary-LSAs with metric ${m.sum}`] : []), ...(m.ext ? [`    Advertise external-LSAs with metric ${m.ext}`] : [])]; }
function showOspf(S) {
  const r = R(S), o = r.ospf; if (!o) return NO_OSPF; const Q = Qof(S, 'o2'), ars = areasOf(S, 'o2'), n5 = cnt(r, 'o2', ars, 'normal') ? Q.t5.length : 0;
  return [` Routing Process "ospf ${o.pid}" with ID ${n2ip(o.arid ?? 0)}`, ' Start time: 00:00:01.412, Time elapsed: ' + hms((now() - o.t0) / 1000 + 74) + '.518', ' Supports only single TOS(TOS0) routes', ' Supports opaque LSA', ' Supports Link-local Signaling (LLS)', ' Supports area transit capability', ' Supports NSSA (compatible with RFC 3101)', ' Supports Database Exchange Summary List Optimization (RFC 5243)', ' Event-log enabled, Maximum number of events: 1000, Mode: cyclic',
    ...roleLine(Q, r.name).map(z => ' ' + z), ...redistLines(o), ...mmLines(r, 'o2'), ...spfT(r, 'o2'), ' Incremental-SPF disabled', ...lsaT(r, 'o2'), ' LSA group pacing timer 240 secs', ' Interface flood pacing timer 33 msecs', ' Retransmission pacing timer 66 msecs',
    ` Number of external LSA ${n5}. Checksum Sum ${hex(n5 * 0x7C31, 6)}`, ' Number of opaque AS LSA 0. Checksum Sum 0x000000', ` Number of areas in this router is ${ars.length}. ${cnt(r, 'o2', ars, 'normal')} normal ${cnt(r, 'o2', ars, 'stub')} stub ${cnt(r, 'o2', ars, 'nssa')} nssa`, ` Number of areas transit capable is ${new Set(Q.vl.filter(v => v.rn === r.name && v.up).map(v => v.T)).size}`, ' External flood list length 0', ' IETF NSF helper support enabled', ' Cisco NSF helper support enabled', ` Reference bandwidth unit is ${refOf(r, 'o2')} mbps`, ` RFC1583 compatibility ${o.rfc1583 ? 'enabled' : 'disabled'}`, ...(o.psup ? [' Prefix-suppression is enabled'] : []), ...(o.ttl != null ? [` Strict TTL checking enabled${o.ttl ? `, up to ${o.ttl} hops allowed` : ''}`] : []), ...ars.flatMap(a => areaBlock(S, 'o2', a, false))].join('\n');
}
const deadLeft = x => hms(x.dead - (Math.floor(now() / 1000) % x.hello) - (x.hello > 1 ? 1 : 0));
const stTxt = n => n.st + '/' + (n.role === '-' ? '  -' : n.role);
function showNbr(S, a) {
  const L = S.L, r = R(S), Q = Qof(S, 'o2'); if (!r.ospf) return NO_OSPF; const xs = Q.byR[r.name]; ev(L, 'nbr', { rn: r.name });
  if (kw(a[0], 'detail')) return xs.flatMap(x => x.nb.flatMap(n => [` Neighbor ${n2ip(n.x.rid)}, interface address ${n2ip(n.x.ip)}, interface-id ${ifIdx(n.x.r, n.x.n)}`, `    In the area ${x.area} via interface ${longIf(x.n)}`, `    Neighbor priority is ${isDRT(x.type) ? n.x.prio : 0}, State is ${n.st}, 6 state changes`, `    DR is ${x.dr ? n2ip(Q.oif[x.dr].ip) : '0.0.0.0'} BDR is ${x.bdr ? n2ip(Q.oif[x.bdr].ip) : '0.0.0.0'}`, `    Options is 0x${{ stub: '10', nssa: '18', normal: '12' }[x.atype]} in Hello (${{ stub: '', nssa: 'N/P-bit, ', normal: 'E-bit, ' }[x.atype]}L-bit)`, `    Dead timer due in ${deadLeft(x)}`, '    Neighbor is up for 00:12:41', '    Index 1/1/1, retransmission queue length 0, number of retransmission 0', '    First 0x0(0)/0x0(0)/0x0(0) Next 0x0(0)/0x0(0)/0x0(0)', '    Last retransmission scan length is 0, maximum is 0', '    Last retransmission scan time is 0 msec, maximum is 0 msec'])).join('\n');
  const F = a.length ? parseIfArgs(a) : null, rid = !F && a[0] ? ip2n(a[0]) : null; if (a.length && !F && rid == null) return INV;
  const out = ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'], row = (id, pr, st, dt, ip, i) => out.push(pad(id, 16) + lpad(pr, 3) + '   ' + pad(st, 16) + pad(dt, 12) + pad(ip, 16) + i);
  if (!F) for (const v of Q.vl) if (v.rn === r.name && v.up) row(n2ip(v.peer), 0, 'FULL/  -', '   -', n2ip(Q.byR[v.pr].find(x => x.area === v.T && !x.lo)?.ip ?? 0), 'OSPF_VL0');
  for (const x of xs) if (!F || F.ifn === x.n) for (const n of x.nb) if (rid == null || rid === n.x.rid) row(n2ip(n.x.rid), isDRT(x.type) ? n.x.prio : 0, stTxt(n), deadLeft(x), n2ip(n.x.ip), longIf(x.n));
  for (const t of Q.att[r.name]) if (!F || F.ifn === t.x.n) row('N/A', 0, `ATTEMPT/${isDRT(t.x.type) ? 'DROTHER' : '  -'}`, '   -', n2ip(t.ip), longIf(t.x.n));
  return out.length > 2 ? out.join('\n') : '';
}
const STN = { DROTH: 'DROTHER', P2P: 'POINT_TO_POINT', P2MP: 'POINT_TO_MULTIPOINT', WAIT: 'WAITING' };
const nbLines = x => { const full = x.nb.filter(n => n.st === 'FULL'); return [`  Neighbor Count is ${x.nb.length}, Adjacent neighbor count is ${full.length} `, ...full.map(n => `    Adjacent with neighbor ${n2ip(n.x.rid)}${n.role === 'DR' ? '  (Designated Router)' : n.role === 'BDR' ? '  (Backup Designated Router)' : ''}`), '  Suppress hello for 0 neighbor(s)']; };
function authLines(x) {
  if (x.auth === 'kc') { const id = X.sendId(x.cred), k = x.r.kc[x.A.kc]?.[id]; return ['  Cryptographic authentication enabled', id ? `    Sending SA: Key ${id}, Algorithm ${algName(k.alg)} - key chain ${x.A.kc}` : `    No valid authentication send key is available - key chain ${x.A.kc}`]; }
  if (x.auth === 'md5') { const ids = Object.keys(x.i.o.md).map(Number); return ['  Cryptographic authentication enabled', ids.length ? '    Youngest key id is ' + Math.max(...ids) : '      No key configured, using default key id 0']; }
  if (x.auth === 'plain') return ['  Simple password authentication enabled']; if (x.auth === 'ipsec') return [`  ${x.A.sec.alg === 'md5' ? 'MD5' : 'SHA-1'} authentication SPI ${x.A.sec.spi}, secure socket UP (errors: 0)`]; return [];
}
const brief = (x, pid, mid) => pad(x.n, 13) + pad(pid, 6) + pad(x.area, 16) + mid + pad(x.cost, 6) + pad(ifState(x), 6) + x.nb.filter(n => n.st === 'FULL').length + '/' + x.nb.length;
const ifSort = xs => xs.slice().sort((p, q) => q.n.localeCompare(p.n, undefined, { numeric: true }));
const FLOOD = ['  Index 1/1/1, flood queue length 0', '  Next 0x0(0)/0x0(0)/0x0(0)', '  Last flood scan length is 1, maximum is 1', '  Last flood scan time is 0 msec, maximum is 0 msec'];
function showOIf(S, a) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF; const Q = Qof(S, 'o2'); let xs = ifSort(Q.byR[r.name]); const pid = r.ospf.pid;
  if (kw(a[0], 'brief')) { ev(L, 'oif-brief', { rn: r.name }); return ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C', ...Q.vl.filter(v => v.rn === r.name).map(v => pad('VL0', 13) + pad(pid, 6) + pad(0, 16) + pad('Unnumbered Lo0', 19) + pad(v.up ? v.cost : 65535, 6) + pad(v.up ? 'P2P' : 'DOWN', 6) + (v.up ? '1/1' : '0/0')), ...xs.map(x => brief(x, pid, pad(n2ip(x.ip) + '/' + x.len, 19))), ...Q.sd[r.name].map(z => pad(z.n, 13) + pad(pid, 6) + pad(z.area, 16) + pad(n2ip(r.ifs[z.n].ip) + '/' + r.ifs[z.n].len, 19) + pad(1, 6) + pad('DOWN', 6) + '0/0')].join('\n'); }
  if (a.length) { const p = parseIfArgs(a); if (!p) return INV; xs = xs.filter(x => x.n === p.ifn); if (!xs.length && Q.sd[r.name].some(z => z.n === p.ifn)) return `${longIf(p.ifn)} is up, line protocol is up \n  Internet Address ${n2ip(r.ifs[p.ifn].ip)}/${r.ifs[p.ifn].len}, Area ${Q.sd[r.name].find(z => z.n === p.ifn).area}\n  Process ID ${pid}, Router ID ${n2ip(r.ospf.arid)}, Network Type ${r.ifs[p.ifn].o.net || X.defNet(p.ifn)}\n  Topology-MTID    Cost    Disabled    Shutdown      Topology Name\n        0           1         no          yes           Base\n  Transmit Delay is 1 sec, State DOWN`; if (!xs.length) return `%OSPF: OSPF not enabled on ${longIf(p.ifn)}`; ev(L, 'oif', { rn: r.name, ifn: p.ifn }); }
  return xs.flatMap(x => {
    const o = [`${longIf(x.n)} is up, line protocol is up `, `  Internet Address ${n2ip(x.ip)}/${x.len}, Interface ID ${ifIdx(r, x.n)}, Area ${x.area}`, `  Attached via ${x.via}`, `  Process ID ${pid}, Router ID ${n2ip(x.rid)}, Network Type ${x.type}, Cost: ${x.cost}`, '  Topology-MTID    Cost    Disabled    Shutdown      Topology Name', `        0           ${pad(x.cost, 8)}  no          no            Base`];
    if (x.type === 'LOOPBACK') return o.concat('  Loopback interface is treated as a stub Host'); o.push(`  Transmit Delay is 1 sec, State ${STN[ifState(x)] || ifState(x)}${isDRT(x.type) ? ', Priority ' + x.prio : ''}`);
    if (isDRT(x.type)) { const d = x.dr && Q.oif[x.dr], b = x.bdr && Q.oif[x.bdr]; o.push(d ? `  Designated Router (ID) ${n2ip(d.rid)}, Interface address ${n2ip(d.ip)}` : '  No designated router on this network', b ? `  Backup Designated router (ID) ${n2ip(b.rid)}, Interface address ${n2ip(b.ip)}` : '  No backup designated router on this network'); }
    return o.concat(`  Timer intervals configured, Hello ${x.hello}, Dead ${x.dead}, Wait ${x.dead}, Retransmit 5`, `    oob-resync timeout ${x.dead}`, x.passive ? '    No Hellos (Passive interface) ' : `    Hello due in 00:00:0${Math.floor(now() / 1000) % Math.min(x.hello, 10)}`, '  Supports Link-local Signaling (LLS)', '  Cisco NSF helper support enabled', '  IETF NSF helper support enabled', ...(x.psup ? ['  Prefix-suppression is enabled'] : []), ...(x.ttl != null ? [`  Strict TTL checking enabled${x.ttl ? `, up to ${x.ttl} hops allowed` : ''}`] : []), ...FLOOD, ...nbLines(x), ...authLines(x));
  }).join('\n');
}
const lsAge = l => (Math.floor((now() - l.meta.t) / 1000) + 74) % 1800, ckm = l => hex(hash(l.meta.k + l.meta.h + l.meta.seq) & 0xFFFF, 6), seqOf = l => hex(l.meta.seq, 8);
function showDb(S, a) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF; const Q = Qof(S, 'o2'), rid = r.ospf.arid, ars = areasOf(S, 'o2'), t = (a[0] || '').toLowerCase(), self = /^self/.test(t), adv = /^adv/.test(a[1] || '') ? ip2n(a[2]) : /^adv/.test(a[2] || '') ? ip2n(a[3]) : null, filt = a[1] && !/^[as]/.test(a[1]) ? ip2n(a[1]) : null, idOf = l => l.p ?? l.id;
  const W = [['router', 1], ['network', 2], ['summary', 3], ['asbr-summary', 4], ['external', 5], ['nssa-external', 7], ['database-summary', 'ds']], hit = W.filter(z => z[0].startsWith(t)), which = !t || self ? null : hit.length === 1 ? hit[0][1] : hit.length ? 'amb' : -1; if (which === -1) return INV; if (which === 'amb') return `% Ambiguous command:  "show ip ospf database ${a[0]}"`;
  ev(L, 'ospf-db', { rn: r.name, t: which }); const keep = l => (!(self || /^self/.test(a[1] || '')) || l.adv === rid) && (filt == null || idOf(l) === filt) && (adv == null || l.adv === adv), nrm = cnt(r, 'o2', ars, 'normal') > 0, t5 = nrm ? Q.t5.filter(keep) : [], out = [hdr(r)];
  if (which === null) {
    const H = 'Link ID         ADV Router      Age         Seq#       Checksum', row = (l, more) => pad(n2ip(idOf(l)), 16) + pad(n2ip(l.adv), 16) + pad(lsAge(l), 12) + pad(seqOf(l), 11) + (more != null ? pad(ckm(l), 9) + more : ckm(l)), sec = (ti, ls, h, more) => { ls = ls.filter(keep); if (ls.length) out.push(`                ${ti}`, '', H + (h || ''), ...ls.map(l => row(l, more && more(l))), ''); };
    for (const z of ars) { const D = Q.A[z]; if (!D) continue; const at = ` (Area ${z})`; sec('Router Link States' + at, Object.values(D.r1).sort((p, q) => p.id - q.id), ' Link count', l => l.links.length); sec('Net Link States' + at, Object.values(D.r2)); sec('Summary Net Link States' + at, D.r3); sec('Summary ASB Link States' + at, D.r4); sec('Type-7 AS External Link States' + at, D.r7, ' Tag', () => 0); }
    sec('Type-5 AS External Link States', t5, ' Tag', () => 0); return out.join('\n');
  }
  if (which === 'ds') { for (const z of ars) { const D = Q.A[z]; out.push(`Area ${z} database summary`, '  LSA Type      Count    Delete   Maxage', ...[['Router', alen(D.r1)], ['Network', alen(D.r2)], ['Summary Net', D.r3.length], ['Summary ASBR', D.r4.length], ['Type-7 Ext', D.r7.length]].map(([n, c]) => `  ${pad(n, 14)}${pad(c, 9)}0        0`), ''); } out.push(`Process ${r.ospf.pid} database summary`, '  LSA Type      Count    Delete   Maxage', `  ${pad('Type-5 Ext', 14)}${pad(nrm ? Q.t5.length : 0, 9)}0        0`); return out.join('\n'); }
  const SFX = { 2: ' (address of Designated Router)', 3: ' (summary Network Number)', 4: ' (AS Boundary Router address)', 5: ' (External Network Number )', 7: ' (External Network Number )' };
  const head = (l, ty, opt) => [`  LS age: ${lsAge(l)}`, `  Options: (No TOS-capability, ${opt || 'DC'})`, `  LS Type: ${ty}`, `  Link State ID: ${n2ip(idOf(l))}${SFX[l.t] || ''}`, `  Advertising Router: ${n2ip(l.adv)}`, `  LS Seq Number: ${l.meta.seq.toString(16).toUpperCase()}`, `  Checksum: ${ckm(l)}`];
  const ext = (l, opt) => [...head(l, 'AS External Link', opt), '  Length: 36', `  Network Mask: /${l.l}`, '        Metric Type: ' + (l.mt === 1 ? '1 (Comparable directly to link state metric)' : '2 (Larger than any link state path)'), '        MTID: 0 ', `        Metric: ${l.metric} `, `        Forward Address: ${n2ip(l.fa || 0)}`, '        External Route Tag: 0', ''];
  if (which === 5) { out.push('                Type-5 AS External Link States', ''); t5.forEach(l => out.push(...ext(l))); return out.join('\n'); }
  for (const z of ars) {
    const D = Q.A[z]; if (!D || (which === 2 && !alen(D.r2)) || (which === 3 && !D.r3.length) || (which === 4 && !D.r4.length) || (which === 7 && !D.r7.length)) continue; const at = ` (Area ${z})`;
    if (which === 1) { out.push(`                Router Link States${at}`, '');
      for (const l of Object.values(D.r1).filter(keep).sort((p, q) => p.id - q.id)) {
        if (l.adv !== rid && Q.sp[r.name]?.[z]?.dist['R' + l.adv] === undefined) out.push('  Adv Router is not-reachable in topology Base with MTID 0'); out.push(...head(l, 'Router Links'), `  Length: ${24 + 12 * l.links.length}`); if (l.B) out.push('  Area Border Router'); if (l.E) out.push('  AS Boundary Router'); if (l.V) out.push('  Virtual Link Endpoint'); out.push(`  Number of Links: ${l.links.length}`, '');
        for (const k of l.links) out.push(...(k.t === 3 ? ['    Link connected to: a Stub Network', `     (Link ID) Network/subnet number: ${n2ip(k.p)}`, `     (Link Data) Network Mask: ${mk(k.l)}`] : k.t === 2 ? ['    Link connected to: a Transit Network', `     (Link ID) Designated Router address: ${n2ip(k.dip)}`, `     (Link Data) Router Interface address: ${n2ip(k.data)}`] : [`    Link connected to: ${k.t === 4 ? 'a Virtual Link' : 'another Router (point-to-point)'}`, `     (Link ID) Neighboring Router ID: ${n2ip(k.id)}`, `     (Link Data) Router Interface address: ${n2ip(k.data)}`]), '      Number of MTID metrics: 0', `       TOS 0 Metrics: ${k.cost}`, '');
      } }
    if (which === 2) { out.push(`                Net Link States${at}`, ''); for (const l of Object.values(D.r2).filter(keep)) out.push(...head(l, 'Network Links'), `  Length: ${24 + 4 * l.att.length}`, `  Network Mask: /${l.l}`, ...l.att.map(q => `        Attached Router: ${n2ip(q)}`), ''); }
    if (which === 3) { out.push(`                Summary Net Link States${at}`, ''); for (const l of D.r3.filter(keep)) out.push(...head(l, 'Summary Links(Network)'), '  Length: 28', `  Network Mask: /${l.l}`, `        MTID: 0         Metric: ${l.metric} `, ''); }
    if (which === 4) { out.push(`                Summary ASB Link States${at}`, ''); for (const l of D.r4.filter(keep)) out.push(...head(l, 'Summary Links(AS Boundary Router)'), '  Length: 28', '  Network Mask: /0', `        MTID: 0         Metric: ${l.metric} `, ''); }
    if (which === 7) { out.push(`                Type-7 AS External Link States${at}`, ''); D.r7.filter(keep).forEach(l => out.push(...ext(l, l.P ? 'Type 7/5 translation, DC' : 'No Type 7/5 translation, DC'))); }
  }
  return out.join('\n');
}
function showBR(S, id) {
  const L = S.L, r = R(S), rn = r.name; if (id === 'o2' && !r.ospf) return NO_OSPF; const Q = Qof(S, id), me = proc(r, id).arid, F = id === 'a6' ? F6 : F4, gw = h => h.gw != null ? F.fmt(h.gw) : '0.0.0.0', spn = a => L.st.spf[id + '|' + rn + '|' + a]?.n ?? 1;
  const out = [id === 'o2' ? hdr(r) + '\n                Base Topology (MTID 0)\n\nInternal Router Routing Table' : hd3(S, id), 'Codes: i - Intra-area route, I - Inter-area route', ''];
  for (const [a, s] of Object.entries(Q.sp[rn] || {})) {
    for (const [v, d] of Object.entries(s.dist)) { if (v[0] !== 'R' || +v.slice(1) === me) continue; const rid = +v.slice(1), z = Object.values(L.R).find(q => proc(q, id)?.arid === rid && Q.byR[q.name].length); if (!z) continue; const w = [Q.abr.has(z.name) && 'ABR', Q.asbr.has(z.name) && 'ASBR'].filter(Boolean); if (w.length) for (const h of s.nh[v]) out.push(`i ${n2ip(rid)} [${d}] via ${gw(h)}, ${longIf(h.ifn)}, ${w.join('/')}, Area ${a}, SPF ${spn(a)}`); }
    const far = {}; for (const l of Q.A[a]?.r4 || []) { const d = s.dist['R' + l.adv]; if (l.adv === me || d === undefined || s.dist['R' + l.id] !== undefined) continue; if (!far[l.id] || d + l.metric < far[l.id].c) far[l.id] = { id: l.id, c: d + l.metric, nh: s.nh['R' + l.adv] }; }
    for (const l of Object.values(far)) for (const h of l.nh) out.push(`I ${n2ip(l.id)} [${l.c}] via ${gw(h)}, ${longIf(h.ifn)}, ASBR, Area ${a}, SPF ${spn(a)}`);
  }
  return out.join('\n');
}
function showVL(S, id) {
  const r = R(S), Q = Qof(S, id); if (id === 'o2' ? !r.ospf : !r.o3) return id === 'o2' ? NO_OSPF : ''; const nm = id === 'o2' ? 'OSPF' : 'OSPFv3', out = []; ev(S.L, 'vl', { rn: r.name });
  Q.vl.filter(v => v.rn === r.name).forEach((v, j) => {
    out.push(`Virtual Link ${nm}_VL${j} to router ${n2ip(v.peer)} is ${v.up ? 'up' : 'down'}`); if (id === 'a6' && v.up) out.push(`  Interface ID ${20 + j}, IPv6 address ${U6(Q.byR[v.pr].flatMap(x => x.area === v.T ? x.gl : [])[0]?.a ?? 0n)}`); out.push('  Run as demand circuit', '  DoNotAge LSA allowed.');
    out.push(`  Transit area ${v.T}${v.up || v.why === 'peer' || v.why === 'auth' ? `, via interface ${longIf(v.nh[0].ifn)}` : ''}${id === 'a6' ? `, Cost of using ${v.cost ?? 65535}` : ''}`); if (id === 'o2') out.push(' Topology-MTID    Cost    Disabled     Shutdown      Topology Name', `        0           ${pad(v.cost ?? 65535, 8)}  no          no            Base`);
    out.push(`  Transmit Delay is 1 sec, State ${v.cost === undefined || v.why === 'reach' ? 'DOWN' : 'POINT_TO_POINT'},`, '  Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5'); if (v.cost !== undefined && v.why !== 'reach') out.push('    Hello due in 00:00:0' + (Math.floor(now() / 1000) % 10)); if (v.up) out.push('    Adjacency State FULL (Hello suppressed)');
    if (v.auth === 'md5' || v.auth === 'kc') { const k = X.sendId(v.cred); out.push('  Cryptographic authentication enabled', v.auth === 'kc' ? `    Sending SA: Key ${k}, Algorithm ${algName(r.kc[v.cred.kc]?.[k]?.alg)} - key chain ${v.cred.kc}` : k ? `    Youngest key id is ${k}` : '      No key configured, using default key id 0'); } else if (v.auth === 'plain') out.push('  Simple password authentication enabled');
  });
  return out.join('\n');
}
function showSum(S, id) {
  const r = R(S), o = proc(r, id); if (!o) return id === 'o2' ? NO_OSPF : ''; const D = Qof(S, id), out = id === 'o2' ? [`\nOSPF Process ${o.pid}, Summary-address\n`] : [hd3(S, id)];
  for (const s of o.sums) { const t = D.t5.concat(Object.values(D.A).flatMap(A => A.r7)).find(l => l.rn === r.name && INST[id].F.key(l.p, l.l) === s.k), nm = id === 'o2' ? s.k.replace(/\/(\d+)$/, (m, l) => '/' + mk(+l)) : s.k.toUpperCase(); out.push(`${pad(nm, id === 'o2' ? 0 : 19)} Metric ${t ? t.metric + (id === 'o2' ? ', Type ' + t.mt : ', External metric type ' + t.mt) + ', Tag 0' : s.noAdv ? '<not-advertise>' : '<unreachable>'}`); } return out.join('\n');
}
function showProto(S) {
  const r = R(S), out = ['*** IP Routing is NSF aware ***'];
  for (const id of ['o2', 'a4']) {
    const o = proc(r, id); if (!o) continue; const Q = Qof(S, id), ars = areasOf(S, id), xs = Q.byR[r.name], sm = [...Object.values(o.areas).flatMap(A => A.ranges.map(g => g.k)), ...o.sums.map(z => z.k)];
    out.push('', `Routing Protocol is "${id === 'o2' ? 'ospf' : 'ospfv3'} ${o.pid}"`, '  Outgoing update filter list for all interfaces is not set', `  Incoming update filter list for all interfaces is ${o.dlIn ? '(prefix-list) ' + o.dlIn : 'not set'}`, `  Router ID ${n2ip(o.arid ?? 0)}`, ...roleLine(Q, r.name).map(z => '  ' + z), ...redistLines(o), `  Number of areas in this router is ${ars.length}. ${cnt(r, id, ars, 'normal')} normal ${cnt(r, id, ars, 'stub')} stub ${cnt(r, id, ars, 'nssa')} nssa`); if (sm.length) out.push('  Address Summarization:', ...sm.map(z => '    ' + z)); out.push(`  Maximum path: ${pathsOf(r, id)}`);
    if (id === 'o2') { out.push('  Routing for Networks:', ...o.nets.map(n => `    ${n2ip(n.ip)} ${n2ip(n.wc)} area ${n.area}`)); } for (const a of ars) { const e = xs.filter(x => x.area === a && x.via === 'Interface Config'); if (e.length) out.push(`  Routing on Interfaces Configured Explicitly (Area ${a}):`, ...e.map(x => '    ' + longIf(x.n))); }
    const ps = xs.filter(x => x.passive); if (ps.length) out.push('  Passive Interface(s):', ...ps.map(x => '    ' + longIf(x.n))); out.push('  Routing Information Sources:', '    Gateway         Distance      Last Update'); const src = new Set(); for (const a of ars) for (const l of Object.values(Q.A[a]?.r1 || {})) if (l.adv !== o.arid && Q.sp[r.name]?.[a]?.dist['R' + l.adv] !== undefined) src.add(l.adv);
    [...src].sort((p, q) => p - q).forEach(s => out.push('    ' + pad(n2ip(s), 16) + lpad(o.dist, 8) + '      00:0' + s % 9 + ':' + String(s % 60).padStart(2, '0'))); out.push(`  Distance: (default is ${o.dist})`);
  }
  return out.concat(eProto(S)).join('\n');
}
function showPL(S, w, P) { return Object.entries(P).flatMap(([n, l]) => [`${w} prefix-list ${n}: ${l.length} entries`, ...l.slice().sort((a, b) => a.seq - b.seq).map(e => `   seq ${e.seq} ${e.act} ${e.k.toUpperCase()}${plTail(e)}`)]).join('\n'); }
function showKC(S, a) { const K = Object.entries(R(S).kc).filter(([n]) => !a[0] || n === a[0]); ev(S.L, 'kc', { rn: S.rn }); return K.flatMap(([n, ks]) => [`Key-chain ${n}:`, ...Object.entries(ks).flatMap(([id, k]) => [`    key ${id} -- text "${k.str ?? ''}"`, ...(k.alg ? [`        cryptographic-algorithm: ${k.alg}`] : []), '        accept lifetime (always valid) - (always valid) [valid now]', '        send lifetime (always valid) - (always valid) [valid now]'])]).join('\n'); }
function showLog(S) { const r = R(S); return ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '    Console logging: level debugging', `    Buffer logging:  level debugging, ${r.log.length} messages logged, xml disabled,`, '                    filtering disabled', '', 'Log Buffer (8192 bytes):', '', ...r.log].join('\n'); }

// ================================================================ sorties show : IPv6 et OSPFv3
const CODES6 = `Codes: C - Connected, L - Local, S - Static, U - Per-user Static route
       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1
       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP
       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination
       NDr - Redirect, RL - RPL, O - OSPF Intra, OI - OSPF Inter
       OE1 - OSPF ext 1, OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1
       ON2 - OSPF NSSA ext 2, la - LISP alt, lr - LISP site-registrations
       ld - LISP dyn-eid, lA - LISP away, le - LISP extranet-policy
       a - Application`;
const code6 = c => ({ 'O IA': 'OI', 'D EX': 'EX' })[c] || c.replace(' ', '');
function showV6Brief(S) { const L = S.L, r = R(S); return ifsOrd(r).flatMap(i => [pad(longIf(i.name), 23) + `[${i.shut ? 'administratively down/down' : ifUp(L, r, i) ? 'up/up' : 'down/down'}]`, ...(v6on(i) ? ['    ' + U6(llAddr(r.name, i)), ...i.v6.map(g => '    ' + U6(pp6(g).n))] : ['    unassigned'])]).join('\n'); }
function showV6If(S, a) {
  const L = S.L, r = R(S), p = parseIfArgs(a); if (!p) return a.length ? INV : ifsOrd(r).filter(v6on).map(i => showV6If(S, [i.name])).join('\n'); const i = r.ifs[p.ifn]; if (!i) return INV; const [s, pr] = ifStatus(L, r, i), o = [`${longIf(i.name)} is ${s}, line protocol is ${pr}`]; if (!v6on(i)) return o[0] + '\n  IPv6 is not enabled';
  o.push(`  IPv6 is enabled, link-local address is ${U6(llAddr(r.name, i))} `, '  No Virtual link-local address(es):', ...(i.v6.length ? ['  Global unicast address(es):', ...i.v6.map(pp6).map(g => `    ${U6(g.n)}, subnet is ${U6(net6(g.n, g.l))}/${g.l} `)] : ['  No global unicast address is configured']), '  Joined group address(es):', '    FF02::1', ...(r.v6r ? ['    FF02::2'] : []));
  const xs = ['a4', 'a6'].map(id => Qof(S, id).oif[r.name + '|' + i.name]).filter(x => x && !x.passive && !x.lo); if (xs.length) o.push('    FF02::5'); if (xs.some(x => x.key === x.dr || x.key === x.bdr)) o.push('    FF02::6'); o.push(`  MTU is ${i.name.startsWith('Lo') ? 1514 : i.mtu6} bytes`); return o.join('\n');
}
function showV6Route(S, a) {
  const L = S.L, rib = L.c.rib[6][S.rn] || [], f = (a[0] || '').toLowerCase(), pid = R(S).o3?.pid ?? 1, via = h => `${h.gw != null ? U6(h.gw) + ', ' : ''}${h.ifn === 'Nu0' ? 'Null0' : longIf(h.ifn)}`;
  if (f.includes(':')) { const q = F6.parse(f), n = q ? null : p6(f); if (!q && n == null) return INV; const e = q ? rib.find(z => z.p === q.p && z.l === q.l) : lookup(L, S.rn, F6, n); if (!e) return '% Route not found'; return [`Routing entry for ${k6(e.p, e.l).toUpperCase()}`, `  Known via ${e.src === 'e' ? `"eigrp ${e.as}"` : e.src ? `"ospf ${pid}"` : e.code === 'S' ? '"static"' : '"connected"'}, distance ${e.ad}, metric ${e.cost}${TYPES[e.code] ? ', type ' + TYPES[e.code] : ''}`, `  Route count is ${Math.max(1, e.nh.length)}/${Math.max(1, e.nh.length)}, share count 0`, '  Routing paths:', ...(e.null0 ? ['    directly connected via Null0'] : e.nh.map(h => '    ' + (h.gw != null ? via(h) : 'directly connected via ' + via(h)))), `      Last updated ${ageOf(S, F6, e)} ago`].join('\n'); }
  const flt = !f ? () => true : kw(f, 'eigrp') ? e => e.src === 'e' : kw(f, 'ospf') ? e => !!e.src && e.src !== 'e' : kw(f, 'connected') ? e => /C/.test(e.code) : kw(f, 'static') ? e => e.code === 'S' : null; if (!flt) return INV;
  const o = [`IPv6 Routing Table - default - ${rib.length + 1} entries`, CODES6]; for (const e of rib.filter(flt)) { o.push(`${pad(code6(e.code), 4)}${k6(e.p, e.l).toUpperCase()} [${e.ad}/${e.cost}]`); if (e.null0) o.push('     via Null0, directly connected'); else for (const h of e.nh) o.push(`     via ${via(h)}${e.code === 'C' ? ', directly connected' : e.code[0] === 'L' ? ', receive' : ''}`); }
  if (!f) o.push('L   FF00::/8 [0/0]', '     via Null0, receive'); return o.join('\n');
}
function hd3(S, id) { const o3 = R(S).o3, p = proc(R(S), id); return o3.style === 'v3' ? `\n          OSPFv3 ${o3.pid} address-family ${INST[id].af} (router-id ${n2ip(p.arid ?? 0)})\n` : `\n            OSPFv3 Router with ID (${n2ip(p.arid ?? 0)}) (Process ID ${o3.pid})\n`; }
function perAF(S, id, f, a = []) { // une commande sans famille affiche les deux, comme IOS
  const r = R(S); if (!r.o3 || !r.v6r) return ''; const out = []; for (const k of ['a4', 'a6']) { if ((id && k !== id) || !r.o3[k]) continue; if (r.o3[k].arid == null) { out.push(`%OSPFv3: Router process ${r.o3.pid}, address-family ${INST[k].af}: router-id is not configured`); continue; } const t = f(S, k, a); if (t === INV) return INV; out.push(t); } return out.join('\n');
}
function showO3Nbr(S, id, a) {
  const Q = Qof(S, id), out = [hd3(S, id)], xs = Q.byR[S.rn]; ev(S.L, 'nbr', { rn: S.rn, id }); if (a.length && !kw(a[0], 'detail') && !parseIfArgs(a)) return INV;
  if (kw(a[0], 'detail')) return out.concat(xs.flatMap(x => x.nb.flatMap(n => [` Neighbor ${n2ip(n.x.rid)}${id === 'a4' ? ', interface address ' + n2ip(n.x.ip) : ''}`, `    In the area ${x.area} via interface ${longIf(x.n)}`, `    Neighbor: interface-id ${ifIdx(n.x.r, n.x.n)}, link-local address ${U6(n.x.ll)}`, `    Neighbor priority is ${isDRT(x.type) ? n.x.prio : 0}, State is ${n.st}, 6 state changes`, ...(isDRT(x.type) ? [`    DR is ${x.dr ? n2ip(Q.oif[x.dr].rid) : '0.0.0.0'} BDR is ${x.bdr ? n2ip(Q.oif[x.bdr].rid) : '0.0.0.0'}`] : []), id === 'a4' ? `    Options is 0x000112 in Hello (E-Bit, R-Bit, AF-Bit)` : `    Options is 0x0000${x.atype === 'normal' ? '13' : x.atype === 'nssa' ? '19' : '11'} in Hello (V6-Bit, ${x.atype === 'normal' ? 'E-Bit, ' : x.atype === 'nssa' ? 'N-Bit, ' : ''}R-Bit)`, `    Dead timer due in ${deadLeft(x)}`, '    Neighbor is up for 00:12:41', '    Index 1/1/1, retransmission queue length 0, number of retransmission 0']))).join('\n');
  const F = parseIfArgs(a); out.push('Neighbor ID     Pri   State           Dead Time   Interface ID    Interface');
  if (id === 'a6') for (const v of Q.vl) if (v.rn === S.rn && v.up) out.push(pad(n2ip(v.peer), 16) + lpad(0, 3) + '   ' + pad('FULL/  -', 16) + pad('   -', 12) + pad(20, 16) + 'OSPFv3_VL0');
  for (const x of xs) if (!F || F.ifn === x.n) for (const n of x.nb) out.push(pad(n2ip(n.x.rid), 16) + lpad(isDRT(x.type) ? n.x.prio : 0, 3) + '   ' + pad(stTxt(n), 16) + pad(deadLeft(x), 12) + pad(ifIdx(n.x.r, n.x.n), 16) + longIf(x.n)); return out.join('\n');
}
function showO3If(S, id, a) {
  const r = R(S); if (!r.o3 || !r.v6r) return ''; const ids = ['a4', 'a6'].filter(k => (!id || k === id) && r.o3[k]), pid = r.o3.pid, v3 = r.o3.style === 'v3'; let xs = ids.flatMap(k => ifSort(Qof(S, k).byR[r.name]));
  if (kw(a[0], 'brief')) { ev(S.L, 'oif-brief', { rn: r.name }); return ['Interface    PID   Area            ' + (v3 ? 'AF         ' : 'Intf ID    ') + 'Cost  State Nbrs F/C', ...ids.includes('a6') ? Qof(S, 'a6').vl.filter(v => v.rn === r.name).map(v => pad('VL0', 13) + pad(pid, 6) + pad(0, 16) + pad(v3 ? 'ipv6' : 20, 11) + pad(v.up ? v.cost : 65535, 6) + pad(v.up ? 'P2P' : 'DOWN', 6) + (v.up ? '1/1' : '0/0')) : [], ...xs.map(x => brief(x, pid, pad(v3 ? INST[x.id].af : ifIdx(r, x.n), 11)))].join('\n'); }
  if (a.length) { const p = parseIfArgs(a); if (!p) return INV; xs = xs.filter(x => x.n === p.ifn); if (!xs.length) return `%OSPFv3: OSPFv3 not enabled on ${longIf(p.ifn)}`; ev(S.L, 'oif', { rn: r.name, ifn: p.ifn }); }
  return xs.flatMap(x => {
    const Q = Qof(S, x.id), o = [`${longIf(x.n)} is up, line protocol is up `, `  Link Local Address ${U6(x.ll)}, Interface ID ${ifIdx(r, x.n)} (ios-if-index)`, ...(x.id === 'a4' ? [`  Internet Address ${n2ip(x.ip)}/${x.len}`] : []), `  Area ${x.area}, Process ID ${pid}, Instance ID ${INST[x.id].iid}, Router ID ${n2ip(x.rid)}`, `  Network Type ${x.type}, Cost: ${x.cost}`]; if (x.type === 'LOOPBACK') return o.concat('  Loopback interface is treated as a stub Host');
    o.push(`  Transmit Delay is 1 sec, State ${STN[ifState(x)] || ifState(x)}${isDRT(x.type) ? ', Priority ' + x.prio : ''}`); if (isDRT(x.type)) for (const [f, t, no] of [['dr', 'Designated Router', '  No designated router on this network'], ['bdr', 'Backup Designated router', '  No backup designated router on this network']]) { const d = x[f] && Q.oif[x[f]]; o.push(d ? `  ${t} (ID) ${n2ip(d.rid)}, local address ${U6(d.ll)}` : no); }
    return o.concat(`  Timer intervals configured, Hello ${x.hello}, Dead ${x.dead}, Wait ${x.dead}, Retransmit 5`, x.passive ? '    No Hellos (Passive interface)' : `    Hello due in 00:00:0${Math.floor(now() / 1000) % Math.min(10, x.hello)}`, '  Graceful restart helper support enabled', ...(x.psup ? ['  Prefix-suppression is enabled'] : []), ...FLOOD, ...nbLines(x), ...authLines(x));
  }).join('\n');
}
function showO3(S, id) {
  const r = R(S), o3 = r.o3, o = proc(r, id), Q = Qof(S, id), ars = areasOf(S, id), n5 = cnt(r, id, ars, 'normal') ? Q.t5.length : 0;
  return [...(o3.style === 'v3' ? [` OSPFv3 ${o3.pid} address-family ${INST[id].af}`, ` Router ID ${n2ip(o.arid)}`] : [` Routing Process "ospfv3 ${o3.pid}" with ID ${n2ip(o.arid)}`]), ' Supports NSSA (compatible with RFC 3101)', ' Supports Database Exchange Summary List Optimization (RFC 5243)', ' Event-log enabled, Maximum number of events: 1000, Mode: cyclic', ...roleLine(Q, r.name).map(z => ' ' + z), ...redistLines(o), ...mmLines(r, id), ...spfT(r, id), ...lsaT(r, id), ...(o.psup || o3.all.psup ? [' Prefix-suppression is enabled'] : []), ` Number of external LSA ${n5}. Checksum Sum ${hex(n5 * 0x4C21, 6)}`, ` Number of areas in this router is ${ars.length}. ${cnt(r, id, ars, 'normal')} normal ${cnt(r, id, ars, 'stub')} stub ${cnt(r, id, ars, 'nssa')} nssa`, ' Graceful restart helper support enabled', ` Reference bandwidth unit is ${refOf(r, id)} mbps`, ' RFC1583 compatibility enabled', ...ars.flatMap(a => areaBlock(S, id, a, true)), ''].join('\n');
}
function showO3Db(S, id, a) {
  const L = S.L, r = R(S), Q = Qof(S, id), F = INST[id].F, t = (a[0] || '').toLowerCase(), T = DB3.map(z => z[0]); if (t && !T.some(k => k.startsWith(t))) return INV; ev(L, 'o3-db', { rn: S.rn, t, id }); const want = k => !t || k.startsWith(t), o = [hd3(S, id)], ars = areasOf(S, id), K = l => F.key(l.p, l.l).toUpperCase(), nrm = cnt(r, id, ars, 'normal') > 0;
  const det = (l, i) => [`  LS age: ${lsAge(l)}`, '  LS Type: AS External Link', `  Link State ID: ${i}`, `  Advertising Router: ${n2ip(l.adv)}`, `  LS Seq Number: ${l.meta.seq.toString(16).toUpperCase()}`, `  Checksum: ${ckm(l)}`, `  Length: ${F.v === 4 ? 32 : 36}`, `  Prefix Address: ${F.fmt(l.p)}`, `  Prefix Length: ${l.l}, Options: ${l.t === 7 && l.P ? 'P' : 'None'}`, `  Metric Type: ${l.mt === 1 ? '1 (Comparable directly to link state metric)' : '2 (Larger than any link state path)'}`, `  Metric: ${l.metric} `, ...(l.fa ? [`  Forward Address: ${F.fmt(l.fa)}`] : []), ''];
  if (t && 'external'.startsWith(t)) return o.concat('                Type-5 AS External Link States', '', ...(nrm ? Q.t5.flatMap(det) : [])).join('\n');
  if (t && t.length > 1 && 'nssa-external'.startsWith(t)) return o.concat(ars.filter(z => Q.A[z]?.r7.length).flatMap(z => [`                Type-7 AS External Link States (Area ${z})`, '', ...Q.A[z].r7.flatMap(det)])).join('\n');
  const sec = (ti, hd, rows) => { if (rows.length) o.push(`                ${ti}`, '', hd, ...rows, ''); }, row = (l, rest) => ` ${pad(n2ip(l.adv), 16)}${pad(lsAge(l), 12)}${pad(seqOf(l), 12)}${rest}`, H = 'ADV Router       Age         Seq#        ';
  for (const z of ars) {
    const D = Q.A[z], A = ` (Area ${z})`; if (!D) continue; const r1 = Object.values(D.r1).sort((p, q) => p.id - q.id), r2 = Object.values(D.r2);
    if (want('router')) sec('Router Link States' + A, H + 'Fragment ID  Link count  Bits', r1.map(l => row(l, pad(0, 13) + pad(l.links.filter(k => k.t !== 3).length, 12) + ([l.V && 'V', l.E && 'E', l.B && 'B'].filter(Boolean).join(' ') || 'None'))));
    if (want('network')) sec('Net Link States' + A, H + 'Link ID    Rtr count', r2.map(l => row(l, pad(ifIdx(l.x.r, l.x.n), 11) + l.att.length)));
    if (want('inter-area')) { sec('Inter Area Prefix Link States' + A, H + 'Prefix', D.r3.map(l => row(l, ' ' + K(l)))); sec('Inter Area Router Link States' + A, H + 'Link ID    Dest RtrID', D.r4.map(l => row(l, pad(l.id % 9973, 11) + n2ip(l.id)))); }
    if (want('nssa-external')) sec('Type-7 AS External Link States' + A, H + 'Prefix', D.r7.map(l => row(l, ' ' + K(l))));
    if (want('link')) sec('Link (Type-8) Link States' + A, H + 'Link ID    Interface', Q.byR[S.rn].filter(x => x.area === z && !x.lo).flatMap(x => [x, ...x.nb.map(n => n.x)].map(y => row({ adv: y.rid, meta: D.r1[y.rid]?.meta || r1[0].meta }, pad(ifIdx(y.r, y.n), 11) + x.n))));
    if (want('prefix')) sec('Intra Area Prefix Link States' + A, H + 'Link ID    Ref-lstype  Ref-LSID', [...r1.filter(l => l.links.some(k => k.t === 3)).map(l => row(l, pad(0, 11) + pad('0x2001', 12) + '0')), ...r2.map(l => row(l, pad(ifIdx(l.x.r, l.x.n) * 1024, 11) + pad('0x2002', 12) + ifIdx(l.x.r, l.x.n)))]);
  }
  if (!t && nrm) sec('Type-5 AS External Link States', H + 'Prefix', Q.t5.map(l => row(l, ' ' + K(l)))); return o.join('\n');
}
function showV6Proto(S) {
  const r = R(S), o3 = r.o3, o = ['IPv6 Routing Protocol is "connected"', 'IPv6 Routing Protocol is "application"', 'IPv6 Routing Protocol is "ND"']; if (!proc(r, 'a6')) return o.concat(eProto6(S)).join('\n'); const Q = Qof(S, 'a6'), p = o3.a6, ars = areasOf(S, 'a6');
  o.push(`IPv6 Routing Protocol is "ospf ${o3.pid}"`, `  Router ID ${n2ip(p.arid ?? 0)}`); if (Q.abr.has(r.name)) o.push('  Area border router'); if (Q.asbr.has(r.name)) o.push('  Autonomous system boundary router'); o.push(`  Number of areas: ${cnt(r, 'a6', ars, 'normal')} normal, ${cnt(r, 'a6', ars, 'stub')} stub, ${cnt(r, 'a6', ars, 'nssa')} nssa`);
  for (const a of ars) o.push(`  Interfaces (Area ${a}):`, ...Q.byR[r.name].filter(x => x.area === a).map(x => '    ' + longIf(x.n) + (x.passive ? ' (passive)' : ''))); return o.concat('  Redistribution:', ...(alen(p.redist) ? Object.keys(p.redist).map(k => '    Redistributing protocol ' + k) : ['    None']), eProto6(S)).join('\n');
}
const plTail = e => `${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`;


// ================================================================ sorties show : EIGRP
const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const upt = s => { s = Math.max(0, Math.floor(s)); return s >= 86400 ? `${s / 86400 | 0}d${String((s / 3600 | 0) % 24).padStart(2, '0')}h` : hms(s); };
const fam = o => `EIGRP-IPv${o.af}`, vr = o => wideOf(o) ? ` VR(${o.id})` : '';
const eShow = af => (S, a) => {
  if (kw(a[0], 'unicast')) a = a.slice(1); let as = null; if (intg(a[0], 1, 65535) != null) { as = +a[0]; a = a.slice(1); } if (kw(a[0], 'vrf', 3)) return SIM('EIGRP par VRF est au cours cciroute');
  const r = R(S), list = r.eig.filter(o => o.af === af && (as == null || o.as === as) && !o.shut).map(o => S.L.c.E.inst[instId(r.name, o)]), w = a[0], f = kw(w, 'neighbors') ? eNbr : kw(w, 'topology', 2) ? eTop : kw(w, 'interfaces') ? eIfs : kw(w, 'traffic', 2) ? eTraffic : kw(w, 'events', 2) ? eEvents : kw(w, 'accounting') || kw(w, 'timers', 2) ? () => SIM('cette vue n\'est pas modélisée ici') : null;
  if (!f) return w ? INV : INC; const out = []; for (const I of list) { const o = f(S, I, a.slice(1)); if (o === INV || o === INC) return o; out.push(o); } return out.join('\n');
};
function eNbr(S, I, a) {
  const L = S.L, E = L.c.E, o = I.o; let det = false, only = null; if (kw(a[0], 'detail')) { det = true; a = a.slice(1); } if (a.length) { const p = parseIfArgs(a); if (!p) return INV; only = p.ifn; }
  const out = [`${fam(o)}${wideOf(o) ? `${vr(o)} Address-Family` : ''} Neighbors for AS(${o.as})`, 'H   Address                 Interface              Hold Uptime   SRTT   RTO  Q  Seq', '                                                   (sec)         (ms)       Cnt Num'], list = []; for (const x of E.by[I.id] || []) if (!only || x.n === only) { for (const y of x.nb) list.push({ x, y }); for (const y of x.flap) list.push({ x, y, bad: true }); }
  list.map((z, i) => ({ ...z, i })).reverse().forEach(({ x, y, i, bad }) => {
    const s = L.st.en[x.X.id + '#' + x.n + '>' + eFmt(o.af, y.ip)], lossy = !!L.segOf[x.key]?.lossy, t = Math.floor(now() / 1000), hold = bad ? Math.max(0, y.s.hold - (t % (y.s.hold + 1))) : Math.max(1, y.s.hold - (t % y.s.hello) - 1), up = bad ? t % (y.s.hold + 1) : lossy && E.sia ? 58 + t % 120 : (now() - (s ? s.t : now())) / 1000;
    const tail = `${lpad(hold, 4)} ${pad(upt(up), 8)} ${lpad(lossy ? 3812 : 1 + hash(y.key) % 12, 4)}  ${lpad(lossy ? 5000 : 100, 4)}  ${lossy && E.sia ? 1 : 0}  ${3 + hash(y.key) % 40}`; if (o.af === 6) out.push(`${pad(i, 4)}Link-local address:     ${pad(x.n, 23)}${tail}`, `    ${U6(y.ip)}`); else out.push(pad(i, 4) + pad(eFmt(4, y.ip), 24) + pad(x.n, 23) + tail);
    if (det) { out.push(`   Version 23.0/2.0, Retrans: ${lossy ? 214 : 0}, Retries: ${lossy && E.sia ? 9 : 0}, Prefixes: ${bad ? 0 : Object.values(E.top[I.id]).filter(e => e.cands.some(c => c.from === y.ip)).length}`, '   Topology-ids from peer - 0 ', '   Topologies advertised to peer:   base'); if (y.o.stub) out.push(`   Stub Peer Advertising (${STK.filter(k => y.o.stub[k]).map(k => k.toUpperCase()).join(' ')} ) Routes`, '   Suppressing queries'); if (list.length > 1) out.push(''); }
  });
  if (det) out.push('Max Nbrs: 0, Current Nbrs: 0'); ev(L, 'enei', { rn: S.rn, af: o.af, det }); return out.join('\n');
}
function eIfs(S, I, a) {
  const o = I.o; let det = false, only = null; if (kw(a[0], 'detail')) { det = true; a = a.slice(1); } if (a.length) { const p = parseIfArgs(a); if (!p) return INV; only = p.ifn; }
  const out = [`${fam(o)}${wideOf(o) ? `${vr(o)} Address-Family` : ''} Interfaces for AS(${o.as})`, '                              Xmit Queue   PeerQ        Mean   Pacing Time   Multicast    Pending', 'Interface              Peers  Un/Reliable  Un/Reliable  SRTT   Un/Reliable   Flow Timer   Routes']; ev(S.L, 'eif', { rn: S.rn });
  for (const x of S.L.c.E.by[I.id] || []) { if (x.passive || (only && x.n !== only)) continue; const s = x.s, n = x.nb.length; out.push(pad(x.n, 25) + pad(n, 9) + '0/0       0/0      ' + lpad(n ? 1 + hash(x.key) % 9 : 0, 6) + '       0/0  ' + lpad(n ? 50 : 0, 11) + lpad(0, 12)); if (det) out.push(`  Hello-interval is ${s.hello}, Hold-time is ${s.hold}`, `  Split-horizon is ${s.sh ? 'enabled' : 'disabled'}`, '  Next xmit serial <none>', '  Un/reliable mcasts: 0/9  Un/reliable ucasts: 12/8', '  Retransmissions sent: 0  Out-of-sequence rcvd: 0', '  Topology-ids on interface - 0 ', s.mode ? `  Authentication mode is ${s.mode === 'md5' ? 'md5' : 'HMAC-SHA-256'},  key-chain is ${s.chain ? `"${s.chain}"` : 'not set'}` : '  Authentication mode is not set', '  Topologies advertised on this interface:  base', '  Topologies not advertised on this interface:', ''); }
  return out.join('\n');
}
const inRibE = (L, rn, o, e, k) => { const z = (L.c.rib[o.af][rn] || []).find(q => q.code !== 'L' && X.pfxE(o.af, X.bigOf(q.p), q.l) === k); return !!z && (z.src === 'e' ? z.as === o.as : (e.conn || e.red) && 'CS'.includes(z.code)); };
function eTop(S, I, a) {
  const L = S.L, E = L.c.E, o = I.o, T = E.top[I.id] || {}, act = E.act[I.id] || {}, id = `AS(${o.as})/ID(${o.arid || '0.0.0.0'})`, w = wideOf(o), keys = Object.keys(T).sort((x, y) => T[x].n < T[y].n ? -1 : T[x].n > T[y].n ? 1 : T[x].l - T[y].l), head = word => `${fam(o)}${vr(o)} Topology ${word} for ${id}`, v = a[0] && eAddr(o.af, a[0].split('/')[0]);
  if (v != null && v !== undefined) {
    const l = a[0].includes('/') ? +a[0].split('/')[1] : o.af === 4 && ip2n(a[1]) != null ? bits(ip2n(a[1])) : null, k = l != null ? X.pfxE(o.af, v, l) : keys.filter(x => X.netE(o.af, v, T[x].l) === T[x].n).sort((x, y) => T[y].l - T[x].l)[0], e = T[k]; if (!e) return `${head('Entry')}\n%Entry ${a[0]} not in topology table`;
    const ok = inRibE(L, S.rn, o, e, k), n = ok ? (e.conn || e.red || e.sum ? 1 : e.succ.length) : 0, out = [`${fam(o)}${vr(o)} Topology Entry for ${id} for ${k}`, `  State is Passive, Query origin flag is 1, ${n} Successor(s), FD is ${ok ? e.fd : 'Infinity'}${w ? `, RIB is ${ok ? X.eRib(o, e.fd) : 4294967295}` : ''}`, '  Descriptor Blocks:'];
    const block = (hd, met, v, ext) => { out.push(`  ${hd}, Send flag is 0x0`, `      Composite metric is (${met}), route is ${ext ? 'External' : 'Internal'}`, '      Vector metric:', `        Minimum bandwidth is ${v.bw} Kbit`, `        Total delay is ${w ? v.dly + ' picoseconds' : Math.floor(v.dly / 1e6) + ' microseconds'}`, '        Reliability is 255/255', '        Load is 1/255', '        Minimum MTU is 1500', `        Hop count is ${v.hops}`, `        Originating router is ${v.orig}`); if (ext) out.push('      External data:', '        AS number of route is 0', `        External protocol is ${ext}, external metric is 0`, '        Administrator tag is 0 (0x00000000)'); }, z = o.af === 4 ? '0.0.0.0' : '::';
    if (e.conn) block(`${z} (${e.conn}), from Connected`, `${e.fd}/0`, e.vec); else if (e.red) block(`${z}, from R${e.red.toLowerCase()}`, `${e.fd}/0`, e.vec, e.red); else if (e.sum) block(`${z} (Null0), from ${z}`, `${e.fd}/0`, e.vec); for (const c of e.cands) block(`${eFmt(o.af, c.gw)} (${longIf(c.ifn)}), from ${eFmt(o.af, c.from)}`, `${c.metric}/${c.rd}`, c.vec, c.vec.ext); ev(L, 'top1', { rn: S.rn, k }); return out.join('\n');
  }
  const all = kw(a[0], 'all-links', 2), onlyA = kw(a[0], 'active', 2); if (a[0] && !all && !onlyA) return INV; const out = [head('Table'), 'Codes: P - Passive, A - Active, U - Update, Q - Query, R - Reply,\n       r - reply Status, s - sia Status \n'];
  for (const k of onlyA ? [] : keys) {
    if (act[k]) continue; const e = T[k], ok = inRibE(L, S.rn, o, e, k), vis = e.cands.filter(c => all || (ok ? c.metric === e.fd || c.rd < e.fd : true)); out.push(`P ${k}, ${ok ? (e.conn || e.red || e.sum ? 1 : e.succ.length) : 0} successors, FD is ${ok ? e.fd : 'Infinity'}${all ? ', serno ' + (1 + hash(k) % 60) : ''}`);
    if (e.conn) out.push(`        via Connected, ${e.conn}`); if (e.red) out.push(`        via R${e.red.toLowerCase()} (${e.fd}/0)`); if (e.sum) out.push(`        via Summary (${e.fd}/0), Null0`); for (const c of vis) out.push(`        via ${eFmt(o.af, c.gw)} (${c.metric}/${c.rd}), ${longIf(c.ifn)}`);
  }
  for (const m of Object.values(act)) { out.push(`A ${m.p}, 1 successors, FD is Infinity`, `    ${m.wait.length} replies, active ${hms(71 + (hash(m.p) + Math.floor(now() / 1000)) % 100)}, query-origin: ${m.origin ? 'Local origin' : 'Successor Origin'}`); if (m.origin) out.push('        via Connected (Infinity/Infinity)'); out.push('      Remaining replies:'); for (const z of m.wait) out.push(`         via ${eFmt(4, z.ip)}, r, ${longIf(z.ifn)}`); }
  ev(L, all ? 'topall' : onlyA ? 'topact' : 'topo', { rn: S.rn, af: o.af }); return out.join('\n');
}
function eTraffic(S, I) { // les compteurs de Query sont vrais : ils montent à chaque calcul diffusant
  const L = S.L, o = I.o, t = L.st.tr[I.id] || { qs: 0, qr: 0, rs: 0, rr: 0 }, n = (L.c.E.by[I.id] || []).reduce((s, x) => s + x.nb.length, 0), sia = Object.keys(L.c.E.act[I.id] || {}).length; ev(L, 'traffic', { rn: S.rn, qr: t.qr });
  return [`${fam(o)}${vr(o)} ${wideOf(o) ? 'Address-Family ' : ''}Traffic Statistics for AS(${o.as})`, `  Hellos sent/received: ${1482 * Math.max(1, n)}/${1479 * n}`, `  Updates sent/received: ${14 * n}/${13 * n}`, `  Queries sent/received: ${t.qs + (sia ? 212 : 0)}/${t.qr + (sia ? 208 : 0)}`, `  Replies sent/received: ${t.rs + (sia ? 208 : 0)}/${t.rr + (sia ? 171 : 0)}`, `  Acks sent/received: ${17 * n}/${16 * n}`, `  SIA-Queries sent/received: ${sia ? 63 : 0}/${sia ? 11 : 0}`, `  SIA-Replies sent/received: ${sia ? 11 : 0}/${sia ? 24 : 0}`, '  Hello Process ID: 512', '  PDM Process ID: 511', '  Socket Queue: 0/10000/2/0 (current/max/highest/drops)', '  Input Queue: 0/2000/2/0 (current/max/highest/drops)'].join('\n');
}
function eEvents(S, I) { const L = S.L, out = [`Event information for AS ${I.o.as}:`]; let n = 1; const at = () => stamp().slice(8, 20); for (const d of L.c.E.dup) if (d.rn === S.rn) out.push(`${pad(n++, 4)} ${at()} Ignored route, dup routerid ${d.ext ? 'ext' : 'int'}: ${d.orig}`); for (const e of L.c.E.rt[I.id] || []) if (!e.null0) out.push(`${pad(n++, 4)} ${at()} Metric set: ${e.k} metric(${L.c.E.top[I.id][e.k].fd})`); return out.slice(0, 40).join('\n'); }
function eBody(o, sp, L, id) {
  const out = [`${sp}${fam(o)}${wideOf(o) ? `${vr(o)} Address-Family` : ''} Protocol for AS(${o.as})`, `${sp}  Metric weight K1=${o.k[0]}, K2=${o.k[1]}, K3=${o.k[2]}, K4=${o.k[3]}, K5=${o.k[4]}${wideOf(o) ? ' K6=0' : ''}`]; if (wideOf(o)) out.push(`${sp}  Metric rib-scale ${o.rs}`, `${sp}  Metric version 64bit`);
  out.push(`${sp}  Soft SIA disabled`, `${sp}  NSF-aware route hold timer is 240`, `${sp}  Router-ID: ${o.arid || '0.0.0.0'}`); if (o.stub) out.push(`${sp}  Stub, ${STK.filter(k => o.stub[k]).join(', ')}${o.stub.leak ? `${STK.some(k => o.stub[k]) ? ', ' : ''}leak-map ${o.stub.leak}` : ''}`);
  return out.concat(`${sp}  Topology : 0 (base) `, `${sp}    Active Timer: ${o.act ? o.act + ' min' : 'disabled'}`, `${sp}    Distance: internal ${o.adInt} external ${o.adExt}`, `${sp}    Maximum path: ${o.maxPaths}`, `${sp}    Maximum hopcount 100`, `${sp}    Maximum metric variance ${o.variance}`, ...(wideOf(o) ? [`${sp}    Total Prefix Count: ${Object.keys(L.c.E.top[id] || {}).length}`, `${sp}    Total Redist Count: ${Object.values(L.c.E.top[id] || {}).filter(e => e.red).length}`] : []));
}
function eProto(S) { // part EIGRP de show ip protocols
  const L = S.L, r = R(S), out = []; for (const o of r.eig) { if (o.af !== 4) continue; const id = instId(r.name, o), xs = L.c.E.by[id] || [], dl = d => o.dl.filter(z => z.dir === d).map(z => `(prefix-list) ${z.pl}`)[0] || 'not set';
    out.push('', `Routing Protocol is "eigrp ${o.as}"`, `  Outgoing update filter list for all interfaces is ${dl('out')}`, `  Incoming update filter list for all interfaces is ${dl('in')}`, '  Default networks flagged in outgoing updates', '  Default networks accepted from incoming updates', ...eBody(o, '  ', L, id), '', '  Automatic Summarization: disabled'); const sm = xs.filter(x => x.s.sum.length); if (sm.length) { out.push('  Address Summarization:'); for (const x of sm) for (const s of x.s.sum) out.push(`    ${s.p}/${s.l} for ${x.n}`); }
    out.push(`  Maximum path: ${o.maxPaths}`, '  Routing for Networks:', ...o.nets.map(n => `    ${n.cl ? n2ip(n.ip) : n2ip(n.ip) + '/' + bits(~n.wc >>> 0)}`)); const ps = xs.filter(x => x.passive); if (ps.length) out.push('  Passive Interface(s):', ...ps.map(x => '    ' + longIf(x.n))); out.push('  Routing Information Sources:', '    Gateway         Distance      Last Update', ...xs.flatMap(x => x.nb.map(y => '    ' + pad(eFmt(4, y.ip), 16) + lpad(o.adInt, 8) + `      00:${10 + hash(y.key) % 40}:12`)), `  Distance: internal ${o.adInt} external ${o.adExt}`); }
  return out;
}
const eProto6 = S => R(S).eig.filter(o => o.af === 6).flatMap(o => { const id = instId(S.rn, o); return [`IPv6 Routing Protocol is "eigrp ${o.as}"`, ...eBody(o, '', S.L, id), '', '  Interfaces:', ...(S.L.c.E.by[id] || []).map(x => `    ${longIf(x.n)}${x.passive ? ' (passive)' : ''}`), '  Redistribution:', ...(alen(o.redist) ? Object.keys(o.redist).map(k => '    Redistributing protocol ' + k) : ['    None'])]; });
const showRm = (S, a) => Object.entries(R(S).rm).filter(([n]) => !a[0] || n === a[0]).flatMap(([n, l]) => l.flatMap(s => [`route-map ${n}, ${s.act}, sequence ${s.seq}`, '  Match clauses:', ...s.m.map(m => `    ${m.af === 6 ? 'ipv6' : 'ip'} address ${m.pl ? 'prefix-lists: ' : '(access-lists): '}${m.names.join(' ')} `), '  Set clauses:', '  Policy routing matches: 0 packets, 0 bytes'])).join('\n');
const ace = e => `${e.act} ${e.wc === 0xFFFFFFFF ? 'any' : n2ip(e.ip) + (e.wc ? (e.sp || ' ') + n2ip(e.wc) : '')}`;
const showAcl = S => Object.entries(R(S).acl).flatMap(([n, l]) => [`Standard IP access list ${n}`, ...l.map((e, i) => `    ${10 * (i + 1)} ${e.act} ${e.wc === 0xFFFFFFFF ? 'any' : e.wc ? `${n2ip(e.ip)}, wildcard bits ${n2ip(e.wc)}` : n2ip(e.ip)}`)]).join('\n');

// ================================================================ sorties show : OSPF, temps et compteurs
const evt = t => { const s = X.stamp(t); return s.slice(1, -2).replace(/  +/, ' '); };
const oeHead = (S, id) => id === 'o2' ? hdr(R(S)) : hd3(S, id);
function showEvents(S, id) { if (id === 'o2' && !R(S).ospf) return NO_OSPF; const E = S.L.st.oev[id + '|' + S.rn] || []; ev(S.L, 'oevents', { rn: S.rn }); return [oeHead(S, id), ...E.map((e, i) => [e[0], i, e[1]]).sort((a, b) => b[0] - a[0] || b[1] - a[1]).slice(0, 40).map(([t, , m], i) => `${pad(i + 1, 4)} ${evt(t)}: ${m}`)].join('\n'); }
function showStat(S, id, a = []) {
  const L = S.L, r = R(S); if (id === 'o2' && !r.ospf) return NO_OSPF; if (a[0]) return kw(a[0], 'detail') ? SIM('la forme detail existe ; la vue résumée suffit pour compter les calculs') : INV; const ars = areasOf(S, id), c = L.spec.churn && (id === 'o2') ? X.churn(L, S.rn) : null; ev(L, 'ostat', { rn: S.rn });
  const out = [oeHead(S, id)], dt = t => hms((now() - t) / 1000), row = (t, why, tot) => `${pad(t, 11)}${pad(0, 8)}${pad(0, 10)}${pad(0, 7)}${pad(0, 9)}${pad(0, 6)}${pad(0, 8)}${pad(tot, 8)}${why.join(', ')}, `;
  for (const z of ars) { const H = L.st.hist[id + '|' + S.rn + '|' + z] || [], mine = c && z === L.spec.churn.area, n = (L.st.spf[id + '|' + S.rn + '|' + z]?.n || 0) + (mine ? c.spf : 0); out.push(`  Area ${z}: SPF algorithm executed ${n} times`, ''); const rows = [...(mine ? c.times.slice(-10).map(t => row(hms(600 - t / 1000), ['R'], 1)) : []), ...H.map(h => row(dt(h.t), h.why, 1))]; if (rows.length) out.push('  Summary OSPF SPF statistic', '', '  SPF calculation time', 'Delta T    Intra   D-Intra   Summ   D-Summ   Ext   D-Ext   Total   Reason', ...rows.slice(-12), ''); }
  if (c) out.push(`% (simulateur) sur la dernière rafale de ${L.spec.churn.n} coupures : ${c.lsa} LSA émis par ${L.spec.churn.r}, ${c.got} acceptés ici, ${c.spf} calculs SPF`); return out.join('\n');
}
function showTraffic(S) {
  const r = R(S); if (!r.ospf) return NO_OSPF; const xs = Qof(S, 'o2').byR[S.rn], d = xs.reduce((n, x) => n + (x.ttlDrop ? 118 : 0), 0), au = S.L.c.errs.filter(e => e.id === 'o2' && e.rn === S.rn && /Authentication/.test(e.msg)).length * 96, ar = S.L.c.errs.filter(e => e.id === 'o2' && e.rn === S.rn && /mismatched area/.test(e.msg)).length * 107, h = 1482 * Math.max(1, xs.length); ev(S.L, 'otraffic', { rn: S.rn });
  return ['', 'OSPF statistics:', `  Rcvd: ${h + 62} total, 0 checksum errors`, `        ${h} hello, 14 database desc, 4 link state req`, '        28 link state updates, 16 link state acks', `  Sent: ${h + 60} total`, `        ${h + 4} hello, 13 database desc, 4 link state req`, '        25 link state updates, 14 link state acks', '', `            OSPF Router with ID (${n2ip(r.ospf.arid ?? 0)}) (Process ID ${r.ospf.pid})`, '', 'OSPF header errors', '  Length 0, Checksum 0, Version 0, Bad Source 0, ', `  No Virtual Link 0, Area Mismatch ${ar}, No Sham Link 0, `, '  Self Originated 0, Duplicate ID 0, LLS 0, ', `  Authentication ${au}, TTL Check Fail ${d}, `, 'OSPF LSA errors', '  Type 0, Length 0, Data 0, Checksum 0, '].join('\n');
}
function showRtSum(S) {
  const rib = S.L.c.rib[4][S.rn] || [], g = f => rib.filter(f), n = l => l.length, sub = l => l.filter(e => e.l > bits(classful(e.p))).length, row = (t, l) => `${pad(t, 16)}${pad(n(l) - sub(l), 12)}${pad(sub(l), 12)}${pad(0, 12)}${pad(n(l) * 104, 12)}${n(l) * 312}`, r = R(S), out = ['IP routing table name is default (0x0)', 'IP routing table maximum-paths is 32', 'Route Source    Networks    Subnets     Replicates  Overhead    Memory (bytes)', row('connected', g(e => 'CL'.includes(e.code))), row('static', g(e => e.code === 'S'))]; ev(S.L, 'rtsum', { rn: S.rn });
  for (const o of r.eig) if (o.af === 4) out.push(row('eigrp ' + o.as, g(e => e.src === 'e' && e.as === o.as))); for (const id of ['o2', 'a4']) if (proc(r, id)) { const l = g(e => e.src === id), k = c => l.filter(e => e.code === c).length; out.push(row(`${id === 'o2' ? 'ospf' : 'ospfv3'} ${proc(r, id).pid}`, l), `  Intra-area: ${k('O')} Inter-area: ${k('O IA')} External-1: ${k('O E1')} External-2: ${k('O E2')}`, `  NSSA External-1: ${k('O N1')} NSSA External-2: ${k('O N2')}`); } out.push(row('Total', rib)); return out.join('\n');
}
// ---------------------------------------------------------------- debug eigrp, clear
const eDbg = S => { const d = R(S).dbg; return [...(d.pkt ? ['  EIGRP Packets debugging is on'] : []), ...(d.fsm ? ['  EIGRP FSM Events/Actions debugging is on'] : [])]; };
function dbgPkt(S, a) { if (a[0] && !['hello', 'query', 'reply', 'update', 'ack', 'request', 'siaquery', 'siareply', 'stub', 'terse', 'verbose'].some(k => kw(a[0], k))) return INV; const r = R(S), E = S.L.c.E; r.dbg.pkt = true; ev(S.L, 'debug', { rn: S.rn }); if (!a[0] || kw(a[0], 'hello')) for (const x of Object.values(E.oif)) if (x.rn === S.rn && !x.passive && !x.lo) for (const y of [...x.nb, ...x.flap]) r.out.push(stamp() + `EIGRP: Received HELLO on ${x.n} - paklen 20 nbr ${eFmt(x.o.af, y.ip)}`); for (const e of E.errs) if (e.rn === S.rn && e.kind === 'pkt') r.out.push(stamp() + e.msg); return a[0] ? `EIGRP Packets debugging is on\n    (${a[0].toUpperCase()})` : 'EIGRP Packets debugging is on\n    (UPDATE, REQUEST, QUERY, REPLY, HELLO, UNKNOWN, PROBE, ACK, STUB, SIAQUERY, SIAREPLY)'; }
const clearNbr = af => (S, a) => { const L = S.L; if (intg(a[0], 1, 65535) != null) a = a.slice(1); if (!kw(a[0], 'neighbors')) return a.length ? INV : INC; for (const [k, e] of Object.entries(L.st.en)) if (e.rn === S.rn && e.msg.startsWith('EIGRP-IPv' + af)) { X.emit(L, S.rn, `%DUAL-5-NBRCHANGE: ${e.msg} is down: manually cleared`, true); delete L.st.en[k]; } compute(L); return ''; };
const ESUB = [['neighbors', 'EIGRP neighbors'], ['topology', 'EIGRP topology table'], ['interfaces', 'EIGRP interfaces'], ['traffic', 'EIGRP traffic statistics'], ['events', 'EIGRP events logged'], ['<1-65535>', 'Autonomous System']], ESUB2 = [['detail', 'Show detailed information'], ['all-links', 'Show all links in topology table'], ['active', 'Show only active entries']];
const EX2 = [
  ...[[4, 'show ip eigrp'], [6, 'show ipv6 eigrp'], [4, 'show eigrp address-family ipv4'], [6, 'show eigrp address-family ipv6']].map(([af, w]) => C_(w, eShow(af), ARG(null, ESUB, ESUB2))), C_('show eigrp protocols', S => R(S).eig.map(o => eBody(o, '', S.L, instId(S.rn, o)).join('\n')).join('\n\n')),
  C_('show ip route summary', S => showRtSum(S)), C_('show route-map', showRm, ARG('WORD')), C_('show access-lists', showAcl, ARG(null)), C_('show ip access-lists', showAcl, ARG(null)),
  C_('show ip ospf events', S => showEvents(S, 'o2'), ARG(null)), C_('show ip ospf statistics', (S, a) => showStat(S, 'o2', a), ARG(null, [['detail', 'Show detailed information']])), C_('show ip ospf traffic', S => showTraffic(S), ARG(null)), ...['ospfv3', 'ospfv3 ipv4', 'ospfv3 ipv6'].flatMap((w, j) => [C_(`show ${w} events`, S => perAF(S, [null, 'a4', 'a6'][j], showEvents)), C_(`show ${w} statistics`, S => perAF(S, [null, 'a4', 'a6'][j], showStat))]),
];
for (const m of ['exec', 'priv']) CMD[m] = [...CMD[m], ...EX2];
CMD.priv = [...CMD.priv, C_('clear ip eigrp', clearNbr(4), ARG(null, [['neighbors', 'Clear IP-EIGRP neighbors']])), C_('clear ipv6 eigrp', clearNbr(6), ARG(null, [['neighbors', 'Clear EIGRP-IPv6 neighbors']])), C_('debug eigrp packets', dbgPkt, ARG(null, [['hello', 'EIGRP hello packets'], ['query', 'EIGRP query packets'], ['reply', 'EIGRP reply packets']])), C_('debug eigrp fsm', S => { R(S).dbg.fsm = true; ev(S.L, 'debug-fsm', { rn: S.rn }); return 'EIGRP FSM Events/Actions debugging is on'; }), ...['undebug eigrp packets', 'undebug eigrp fsm', 'no debug eigrp packets', 'no debug eigrp fsm'].map(w => C_(w, S => { delete R(S).dbg[/pack/.test(w) ? 'pkt' : 'fsm']; return ''; }))];
// ---------------------------------------------------------------- running-config : part EIGRP, route-map, ACL
const sumCfg = (af, z, named) => (af === 4 ? z.p + ' ' + mk(z.l) : z.p + '/' + z.l) + (z.leak ? ' leak-map ' + z.leak : '');
function eIfCfg(i) { const o = []; for (const [k, s] of Object.entries(i.e)) { const [af, as] = k.split('|'), p = af === '4' ? ' ip' : ' ipv6'; if (s.hello != null) o.push(`${p} hello-interval eigrp ${as} ${s.hello}`); if (s.hold != null) o.push(`${p} hold-time eigrp ${as} ${s.hold}`); if (s.mode) o.push(`${p} authentication mode eigrp ${as} md5`); if (s.chain) o.push(`${p} authentication key-chain eigrp ${as} ${s.chain}`); if (s.sh === false) o.push(` no${p} split-horizon eigrp ${as}`); for (const z of s.sum) o.push(`${p} summary-address eigrp ${as} ${sumCfg(+af, z)}`); } for (const as of i.e6) o.push(' ipv6 eigrp ' + as); return o; }
function eTopoCfg(o, sp) { const l = [], p = t => l.push(sp + t); if (o.variance !== 1) p('variance ' + o.variance); if (o.maxPaths !== 4) p('maximum-paths ' + o.maxPaths); if (o.act !== 3) p('timers active-time ' + (o.act || 'disabled')); if (o.adInt !== 90 || o.adExt !== 170) p(`distance eigrp ${o.adInt} ${o.adExt}`); for (const d of o.dl) p(`distribute-list prefix ${d.pl} ${d.dir}${d.ifn ? ' ' + longIf(d.ifn) : ''}`); for (const k of Object.keys(o.redist)) p('redistribute ' + k); return l; }
function eCoreCfg(o, sp) { const l = [], p = t => l.push(sp + t); if (o.k.join() !== '1,0,1,0,0') p('metric weights 0 ' + o.k.join(' ')); if (o.rs !== 128) p('metric rib-scale ' + o.rs); for (const n of o.nets) p('network ' + n2ip(n.ip) + (n.cl ? '' : ' ' + n2ip(n.wc))); if (o.rid) p('eigrp router-id ' + o.rid); if (o.stub) p('eigrp stub ' + [...STK.filter(k => o.stub[k]), ...(o.stub.leak ? ['leak-map ' + o.stub.leak] : [])].join(' ')); if (o.shut) p('shutdown'); return l; }
function eCfg(r) {
  const out = []; for (const e of r.ep) {
    if (e.style === 'classic') { out.push(`${e.af === 6 ? 'ipv6 router' : 'router'} eigrp ${e.id}`); for (const o of r.eig.filter(o => o.style === 'classic' && o.id === e.id && (e.af === 6) === (o.af === 6))) out.push(...eTopoCfg(o, ' '), ...eCoreCfg(o, ' '), ...pasCfg(o, ' ')); out.push('!'); continue; }
    out.push('router eigrp ' + e.id); for (const o of r.eig.filter(z => z.style === 'named' && z.id === e.id)) {
      out.push(' !', ` address-family ipv${o.af} unicast autonomous-system ${o.as}`); for (const [n, s] of Object.entries(o.afi).sort((a, b) => (a[0] === 'default' ? -1 : b[0] === 'default' ? 1 : natural(a[0], b[0])))) {
        out.push('  !', `  af-interface ${n === 'default' ? n : longIf(n)}`); const p = t => out.push('   ' + t); for (const z of s.sum) p('summary-address ' + sumCfg(o.af, z, true)); if (s.mode) p('authentication mode ' + (s.mode === 'md5' ? 'md5' : 'hmac-sha-256 ' + s.pwd)); if (s.chain) p('authentication key-chain ' + s.chain); if (s.hello != null) p('hello-interval ' + s.hello); if (s.hold != null) p('hold-time ' + s.hold); if (s.pas != null) p((s.pas ? '' : 'no ') + 'passive-interface'); if (s.sh === false) p('no split-horizon'); if (s.nhs === false) p('no next-hop-self'); if (s.shut) p('shutdown'); out.push('  exit-af-interface'); }
      out.push('  !', '  topology base', ...eTopoCfg(o, '   '), '  exit-af-topology', ...eCoreCfg(o, '  '), ' exit-address-family'); } out.push('!'); }
  return out;
}
const listCfg = r => [...Object.entries(r.acl).flatMap(([n, l]) => /^\d+$/.test(n) ? l.map(e => `access-list ${n} ${ace(e)}`) : ['ip access-list standard ' + n, ...l.map((e, i) => ` ${10 * (i + 1)} ${ace(e)}`), '!']), ...Object.entries(r.rm).flatMap(([n, l]) => l.flatMap(s => [`route-map ${n} ${s.act} ${s.seq} `, ...s.m.map(m => ` match ${m.af === 6 ? 'ipv6' : 'ip'} address ${m.pl ? 'prefix-list ' : ''}${m.names.join(' ')}`), '!']))];
const xCfg = (o, v3) => { const l = [], t = o.thr, m = o.mm; if (o.ttl != null) l.push('ttl-security all-interfaces' + (o.ttl ? ' hops ' + o.ttl : '')); if (o.psup) l.push('prefix-suppression'); if (m) l.push('max-metric router-lsa' + (m.ext ? ' external-lsa' + (m.ext !== 16711680 ? ' ' + m.ext : '') : '') + (m.stub ? (v3 ? ' stub-prefix-lsa' : ' include-stub') : '') + (m.boot != null ? ' on-startup ' + (m.boot === 'bgp' ? 'wait-for-bgp' : m.boot) : '') + (m.sum ? (v3 ? ' inter-area-lsas' : ' summary-lsa') + (m.sum !== 16711680 ? ' ' + m.sum : '') : '')); if (o.shut) l.push('shutdown'); if (t.spf) l.push('timers throttle spf ' + t.spf.join(' ')); if (t.lsa) l.push('timers throttle lsa ' + t.lsa.join(' ')); if (t.arr != null) l.push('timers lsa arrival ' + t.arr); return l; };

// ================================================================ show running-config, version
const dash = s => s.toLowerCase().replace(/_/g, '-');
const auth3 = z => z.auth === 'kc' ? `key-chain ${z.kc}` : z.auth === 'ipsec' ? `ipsec spi ${z.sec.spi} ${z.sec.alg} ${z.sec.key}` : 'null';
function ifCfg(r, i) {
  const o = ['interface ' + longIf(i.name)], q = i.o, z = i.o3, leg = r.o3 && r.o3.style === 'legacy', st = leg ? 'ipv6 ospf' : 'ospfv3';
  if (i.desc) o.push(' description ' + i.desc); if (i.bw) o.push(' bandwidth ' + i.bw); if (i.dly) o.push(' delay ' + i.dly); o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${mk(i.len)}` : ' no ip address'); if (i.mtu !== 1500) o.push(' ip mtu ' + i.mtu);
  if (q.auth) o.push(' ip ospf authentication' + ({ md5: ' message-digest', null: ' null', kc: ' key-chain ' + q.kc }[q.auth] || '')); if (q.akey) o.push(' ip ospf authentication-key ' + q.akey); for (const [k, v] of Object.entries(q.md)) o.push(` ip ospf message-digest-key ${k} md5 ${v}`);
  if (q.net) o.push(' ip ospf network ' + dash(q.net) + (q.nbma ? ' non-broadcast' : '')); if (q.hello != null) o.push(' ip ospf hello-interval ' + q.hello); if (q.dead != null) o.push(' ip ospf dead-interval ' + q.dead); if (q.prio !== 1) o.push(' ip ospf priority ' + q.prio); if (q.mtuIgn) o.push(' ip ospf mtu-ignore'); if (q.area != null) o.push(` ip ospf ${q.pid} area ${q.area}`); if (q.cost != null) o.push(' ip ospf cost ' + q.cost);
  if (q.shut) o.push(' ip ospf shutdown'); if (q.psup != null) o.push(' ip ospf prefix-suppression' + (q.psup ? '' : ' disable')); if (q.ttl != null) o.push(' ip ospf ttl-security' + (q.ttl === 'off' ? ' disable' : q.ttl ? ' hops ' + q.ttl : '')); o.push(...eIfCfg(i));
  if (!i.name.startsWith('Lo')) o.push(' negotiation auto'); if (i.ll) o.push(` ipv6 address ${i.ll.toUpperCase()} link-local`); for (const g of i.v6) o.push(' ipv6 address ' + g.toUpperCase()); if (i.v6en) o.push(' ipv6 enable'); if (i.mtu6 !== 1500) o.push(' ipv6 mtu ' + i.mtu6);
  for (const [id, w] of [['all', ''], ['a4', ' ipv4'], ['a6', ' ipv6']]) { const t = z[id], h = id === 'all' || leg ? st : `${st} ${z.pid ?? ''}${w}`.replace('  ', ' '); if (t.auth) o.push(` ${h} authentication ${auth3(t.auth)}`); if (t.net) o.push(` ${h} network ${dash(t.net)}`); if (t.hello != null) o.push(` ${h} hello-interval ${t.hello}`); if (t.dead != null) o.push(` ${h} dead-interval ${t.dead}`); if (t.prio != null) o.push(` ${h} priority ${t.prio}`); if (t.mtuIgn) o.push(` ${h} mtu-ignore`); if (t.area != null) o.push(leg ? ` ${st} ${z.pid} area ${t.area}` : ` ${st} ${z.pid}${w} area ${t.area}`); if (t.cost != null) o.push(` ${h} cost ${t.cost}`); if (t.shut) o.push(` ${h} shutdown`); if (t.psup != null) o.push(` ${h} prefix-suppression${t.psup ? '' : ' disable'}`); }
  if (i.shut) o.push(' shutdown'); return o;
}
const pasCfg = (o, sp) => [...(o.pasDef ? [sp + 'passive-interface default'] : []), ...[...o.pas].map(x => sp + 'passive-interface ' + longIf(x)), ...[...o.npas].map(x => sp + 'no passive-interface ' + longIf(x))];
const optCfg = d => (d.metric != null ? ' metric ' + d.metric : '') + (d.mt != null ? ' metric-type ' + d.mt : '') + (d.subnets ? ' subnets' : '');
const pfxCfg = (F, k, v3) => F.v === 4 && !v3 ? k.replace(/\/(\d+)$/, (m, l) => ' ' + mk(+l)) : k.toUpperCase();
function procCfg(o, F, v3, sp) {
  const l = [], add = t => l.push(sp + t); if (o.rid != null) add('router-id ' + n2ip(o.rid)); if (o.refbw) add('auto-cost reference-bandwidth ' + o.refbw); xCfg(o, v3).forEach(add); if (o.authMode) add('authentication mode ' + o.authMode);
  for (const [id, A] of Object.entries(o.areas)) { if (A.auth) add(`area ${id} authentication${v3 ? ' ' + auth3(A) : A.auth === 'md5' ? ' message-digest' : ''}`); if (A.defCost !== 1) add(`area ${id} default-cost ${A.defCost}`); if (A.type === 'stub') add(`area ${id} stub${A.noSum ? ' no-summary' : ''}`); if (A.type === 'nssa') add(`area ${id} nssa${A.noRedist ? ' no-redistribution' : ''}${A.nssaDef ? ' default-information-originate' : ''}${A.noSum ? ' no-summary' : ''}`); if (A.supFa) add(`area ${id} nssa translate type7 suppress-fa`); for (const g of A.ranges) add(`area ${id} range ${pfxCfg(F, g.k, v3)}${g.adv ? '' : ' not-advertise'}${g.cost != null ? ' cost ' + g.cost : ''}`); if (A.filtIn) add(`area ${id} filter-list prefix ${A.filtIn} in`); if (A.filtOut) add(`area ${id} filter-list prefix ${A.filtOut} out`); }
  for (const v of o.vlinks) { const h = `area ${v.area} virtual-link ${n2ip(v.peer)}`; add(h + (v.auth ? ' authentication' + ({ md5: ' message-digest', null: ' null', kc: ' key-chain ' + v.kc }[v.auth] || '') : '')); for (const [k, s] of Object.entries(v.md)) add(`${h} message-digest-key ${k} md5 ${s}`); if (v.akey) add(`${h} authentication-key ${v.akey}`); }
  for (const s of o.sums) add(`${v3 ? 'summary-prefix' : 'summary-address'} ${pfxCfg(F, s.k, v3)}${s.noAdv ? ' not-advertise' : ''}`); for (const [k, d] of Object.entries(o.redist)) add(`redistribute ${k}${optCfg(d)}`); l.push(...pasCfg(o, sp)); for (const n of o.nets) add(`network ${n2ip(n.ip)} ${n2ip(n.wc)} area ${n.area}`); for (const n of o.nbrs) add(`neighbor ${n.ip}${n.prio ? ' priority ' + n.prio : ''}`);
  if (o.defOrig) add('default-information originate' + (o.defOrig.always ? ' always' : '') + optCfg(o.defOrig)); if (o.maxPaths) add('maximum-paths ' + o.maxPaths); if (o.dist !== 110) add('distance ' + o.dist); if (o.dlIn) add(`distribute-list prefix ${o.dlIn} in`); if (!o.rfc1583) add('no compatible rfc1583'); return l;
}
function showRun(S, a) {
  const r = R(S), o = r.ospf, z = r.o3, wrap = b => ['Building configuration...', '', `Current configuration : ${b.join('\n').length} bytes`, ...b].join('\n'); ev(S.L, 'run', { rn: r.name });
  if (a.length) { if (!kw(a[0], 'interface', 3)) return INV; const p = parseIfArgs(a.slice(1)); if (!p || !r.ifs[p.ifn]) return a[1] ? INV : INC; return wrap(['!', ...ifCfg(r, r.ifs[p.ifn]), 'end', '']); }
  const out = ['!', 'version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!']; if (r.slow) out.push('no routing-default-optimize', '!'); if (r.v6r) out.push('ipv6 unicast-routing', '!');
  for (const [n, ks] of Object.entries(r.kc)) { out.push('key chain ' + n); for (const [id, k] of Object.entries(ks)) { out.push(` key ${id}`); if (k.str) out.push('  key-string ' + k.str); if (k.alg) out.push('  cryptographic-algorithm ' + k.alg); } out.push('!'); }
  const ord = ifsOrd(r).sort((x, y) => (x.name.startsWith('Lo') ? 0 : 1) - (y.name.startsWith('Lo') ? 0 : 1)); for (const i of ord) out.push(...ifCfg(r, i), '!');
  if (z && z.style === 'v3') { out.push('router ospfv3 ' + z.pid, ...procCfg(z.all, F6, true, ' ')); for (const [id, f, F] of [['a4', 'ipv4', F4], ['a6', 'ipv6', F6]]) if (z[id]) out.push(' !', ` address-family ${f} unicast`, ...procCfg(z[id], F, true, '  '), ' exit-address-family'); out.push('!'); }
  out.push(...eCfg(r)); if (o) out.push('router ospf ' + o.pid, ...procCfg(o, F4, false, ' '), '!');
  const st = (w, F, s) => `${w} ${pfxCfg(F, s.k, F.v === 6)}${s.ifn ? ' ' + (s.ifn === 'Nu0' ? 'Null0' : longIf(s.ifn)) : ''}${s.nh ? ' ' + s.nh.toUpperCase() : ''}${s.ad !== 1 ? ' ' + s.ad : ''}`; r.st4.forEach(s => out.push(st('ip route', F4, s)));
  const pls = (w, P) => Object.entries(P).forEach(([n, l]) => l.forEach(q => out.push(`${w} prefix-list ${n} seq ${q.seq} ${q.act} ${q.k.toUpperCase()}${plTail(q)}`))); pls('ip', r.pl); r.st6.forEach(s => out.push(st('ipv6 route', F6, s)));
  if (z && z.style === 'legacy') out.push('ipv6 router ospf ' + z.pid, ...procCfg(z.a6, F6, true, ' '), '!'); pls('ipv6', r.pl6); out.push(...listCfg(r)); return wrap(out.concat('!', 'end'));
}
function showVersion(S) { return ['Cisco IOS XE Software, Version 17.09.04a', 'Cisco IOS Software [Cupertino], Virtual XE Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.9.4a, RELEASE SOFTWARE (fc3)', '', `${R(S).host} uptime is 12 weeks, 3 days, 4 hours, 11 minutes`, '', 'Configuration register is 0x2102'].join('\n'); }

// ================================================================ ping et traceroute
function target(a) { if (/^(ip|ipv6)$/i.test(a[0] || '') && a[1]) a = a.slice(1); const F = famOf(a[0]); return { a, F, dst: a.length ? F.addr(a[0]) : null }; }
function doPing(S, a0) {
  const L = S.L; if (!a0.length) return INC; const { a, F, dst } = target(a0); if (dst == null) return '% Unrecognized host or address, or protocol not running.'; let src = null; const si = a.findIndex((x, j) => j && kw(x, 'source', 2));
  if (si >= 0) { const v = a.slice(si + 1); if (!v.length) return INC; const s = F.addr(v[0]), p = s == null ? parseIfArgs(v) : null, i = p && R(S).ifs[p.ifn]; src = s ?? (i ? X.prefs(i, F)[0]?.a ?? null : null); if (src == null || !Object.values(R(S).ifs).some(i => ifUp(L, R(S), i) && X.prefs(i, F).some(g => g.a === src))) return '% Invalid source address- IP address not on any of our up interfaces'; }
  const res = ping(L, S.rn, F, dst, src), ok = res === '!', none = res === 'U' && !lookup(L, S.rn, F, dst); ev(L, 'ping', { rn: S.rn, dst: a[0], ok }); if (F.v === 6 && none) return '% No valid route for destination';
  return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${F.fmt(dst)}, timeout is 2 seconds:${src != null ? '\nPacket sent with a source address of ' + F.fmt(src) + (F.v === 4 ? ' ' : '') : ''}\n${ok ? '!!!!!' : res === 'U' && !none ? (F.v === 4 ? 'U.U.U' : 'UUUUU') : '.....'}\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? 5 : 0}/5)${ok ? ', round-trip min/avg/max = 1/1/2 ms' : ''}`;
}
function doTrace(S, a0) {
  const L = S.L; if (!a0.length) return INC; const { F, dst } = target(a0); if (dst == null) return '% Unrecognized host or address, or protocol not running.'; const w = walk(L, S.rn, F, dst), ok = w.ok || ping(L, S.rn, F, dst, null) === '!'; ev(L, 'trace', { rn: S.rn, dst: a0[0] });
  const out = ['Type escape sequence to abort.', `Tracing the route to ${F.fmt(dst)}`, F.v === 6 ? '' : 'VRF info: (vrf in name/id, vrf out name/id)'], ln = (n, ip) => `  ${n} ${F.fmt(ip)} ${n} msec ${n} msec ${n} msec`; w.hops.slice(0, 8).forEach((h, i) => out.push(ln(i + 1, i === w.hops.length - 1 && w.ok ? dst : h.ip)));
  if (!w.ok && ok) out.push(ln(w.hops.length + 1, dst)); else if (!w.ok) for (let n = Math.min(8, w.hops.length) + 1, k = 0; k < 3; k++, n++) out.push(`  ${n}  *  *  * `); return out.join('\n');
}

// ================================================================ coloration, onglets, topologie
function classify(t) {
  if (/^\*\w{3} +\d+ [\d:.]+: (%OSPF(v3)?-5-ADJCHG.*to FULL|%DUAL-5-NBRCHANGE.*new adjacency|%HA_EM.*RETABLI)/.test(t)) return 'okk';
  if (/^\*\w{3} +\d+ [\d:.]+: %/.test(t)) return /LINK|LINEPROTO/.test(t) ? 'sys' : 'err';
  if (/^\*\w{3} +\d+ [\d:.]+: (OSPF|EIGRP|DUAL)/.test(t)) return 'chg'; if (/^% \(simulateur\) sur la/.test(t)) return 'sys'; if (/^A (\d|2001)/.test(t)) return 'err';
  if (/^% OSPF\S*: (Reload|Reference)|^        Please ensure/.test(t)) return 'chg';
  if (/^(% |%[A-Z]|Bad mask)/.test(t) || /^\s*\^$/.test(t) || /^(\.{5}|U\.U\.U|UUUUU)$/.test(t) || /^Success rate is 0 /.test(t)) return 'err';
  if (/^!{5}$/.test(t) || /^Success rate is 100 /.test(t)) return 'okk';
  return null;
}
const LB = { o2: 'OSPFv2', a4: 'v3 IPv4', a6: 'OSPFv3', e4: 'EIGRP', e6: 'EIGRP v6' }, shows = lab => lab.show || ['o2'];
const eCount = (L, rn, af) => Object.values(L.c.E.oif).filter(x => x.rn === rn && x.o.af === af).reduce((n, x) => n + x.nb.length, 0);
function tabInfo(L, rn) { const r = L.R[rn], n = shows(L.spec).filter(id => id[0] === 'e' ? r.eig.some(o => o.af === +id[1]) : proc(r, id)).map(id => id[0] === 'e' ? [LB[id], eCount(L, rn, +id[1])] : [LB[id], (L.c.I[id].byR[rn] || []).reduce((a, x) => a + x.nb.filter(z => z.st === 'FULL').length, 0) + L.c.I[id].vl.filter(v => v.rn === rn && v.up).length]); return { ok: n.length > 0 && n.every(z => z[1] > 0), label: n.map(([k, v]) => `${k} : ${v}`).join(' · ') }; }
const legend = '<span class="full">voisinage FULL</span><span class="stuck">voisinage incomplet</span><span class="idle">pas de voisin</span><span class="down">lien coupé</span>';
const escH = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// noms courts : « OSPF v2 v3 », « EIGRP », selon les familles que la mission montre
const fams = (l, sh, full) => [['OSPF', 'o2', 'v2'], ['OSPF', 'a6', 'v3'], ['EIGRP', 'e4', 'v4'], ['EIGRP', 'e6', 'v6']].reduce((o, [n, k, v]) => { if (l.includes(k)) { const z = o.find(q => q[0] === n); if (z) z[1].push(v); else o.push([n, [v]]); } return o; }, []).map(([n, v]) => { const nb = sh.filter(k => (n === 'OSPF' ? 'oa' : 'e').includes(k[0])).length; return nb < 2 || (!full && v.length === nb) ? n : n + ' ' + v.join(' '); }).join(' · ');
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || escH; const pos = lab.pos, sh = shows(lab), os = sh.filter(k => k[0] !== 'e'), cx = Object.values(pos).reduce((a, p) => a + p[0], 0) / Object.keys(pos).length; let s = '', lbl = '';
  for (const a of lab.areas || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="22" class="tar ${{ 0: 'a0', 1: 'a1', 2: 'a2', 3: 'a1' }[a.a] || 'a0'}"/><text x="${a.mid ? a.x + a.w / 2 : a.end ? a.x + a.w - 14 : a.x + 14}" y="${a.bot ? a.y + a.h - 9 : a.y + 19}" class="tarl"${a.mid ? ' style="text-anchor:middle"' : a.end ? ' style="text-anchor:end"' : ''}>${esc(a.label)}</text>`;
  const net = (rn, ifn) => { const i = L.R[rn].ifs[ifn]; return i && i.ip != null ? F4.key(i.ip, i.len) : ''; };
  const tag = (x, y, t, c, anc) => `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" class="${c}"${anc ? ` style="text-anchor:${anc}"` : ''}>${esc(t)}</text>`;
  (lab.links || []).forEach((lk, n) => {
    const [ra, ia] = lk[0].split(':'), [rb, ib] = lk[1].split(':'), [x1, y1] = pos[ra], [x2, y2] = pos[rb], { st, has, want } = X.linkState(L, L.segs[n]), off = lk[3] || 0, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, flat = Math.abs(dx / len) > .8, ox = -dy / len * off, oy = dx / len * off;
    s += `<line x1="${x1 + ox}" y1="${y1 + oy}" x2="${x2 + ox}" y2="${y2 + oy}" class="lk ${st}"/>`;
    const at = (t, up) => flat ? [x1 + ox + dx * t, y1 + oy + dy * t + up] : [x1 + ox + dx * t + up, y1 + oy + dy * t];
    // le nom du routeur est sous son icône : un lien qui descend repousse son étiquette, un lien qui monte la garde près de lui
    const out = (x1 + x2) / 2 <= cx ? -1 : 1 /* lien oblique : le réseau du côté extérieur, les interfaces à l'intérieur */, far = down => Math.min(.42, (down ? (flat ? 64 : 92) : flat ? 47 : 74) / len), side = up => flat && up ? -11 : 13, dA = dy > 20, dB = dy < -20, w = off < 0 ? -11 : 13;
    const inn = flat ? '' : out < 0 ? 'start' : 'end', ex = flat ? '' : out < 0 ? 'end' : 'start', [ax, ay] = at(far(dA), !flat ? -8 * out : off ? w : side(dB)), [bx, by] = at(1 - far(dB), !flat ? -8 * out : off ? w : side(dA)); lbl += tag(ax, ay, ia, 'tif', inn) + tag(bx, by, ib, 'tif', inn);
    const mt = lk[4]?.at || .5, [mx, my] = at(mt, !flat ? 8 * out : off > 0 ? 13 : off ? -11 : dA || dB ? -18 : -12), txt = lk[2] || net(ra, ia); if (txt) lbl += tag(mx, my, txt, 'tsn', ex);
    const on = sh.filter(k => has[k]); if (st !== 'down') { const [px, py] = at(mt, flat ? 28 : -8 * out), miss = want.filter(k => !has[k]); [on.length ? fams(on, sh, true) : '', miss.length ? 'sans ' + fams(miss, sh) : ''].filter((t, j) => t && !(lk[4]?.at && !j && !miss.length)).forEach((t, j) => { lbl += tag(px, py + 13 * j, t, 'tsn cg-pr' + (!miss.length ? ' cg-all' : ''), inn); }); }
  });
  for (const lan of lab.lans || []) {
    const [sx, sy] = pos[lan.id];
    for (const e of lan.ends) { const [rn, ifn] = e.split(':'), [x, y] = pos[rn], role = sh[0][0] === 'e' ? null : X.api.role(L, rn, ifn, sh[0]), px = sx + (x - sx) * .58 + (Math.abs(x - sx) < 20 ? 62 : 0), py = sy + (y - sy) * .58; s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${X.endState(L, rn + '|' + ifn)}"/>`; if (/DR|P2/.test(role || '')) lbl += `<g class="pill ${role === 'DR' ? 'dr' : role === 'BDR' ? 'bdr' : ''}"><rect x="${px - 32}" y="${py - 11}" width="64" height="22" rx="11"/><text x="${px}" y="${py + 4}">${role === 'DROTH' ? 'DROTHER' : role}</text></g>`; }
    lbl += lan.hub ? `<g class="cg-cl"><path d="M${sx - 44},${sy + 15}a15,15 0 0 1 3,-29a22,22 0 0 1 41,-7a17,17 0 0 1 30,9a14,14 0 0 1 8,27z"/><text x="${sx - 3}" y="${sy + 5}">E-Tree</text></g><text x="${sx}" y="${sy + 34}" class="tsn">${esc(lan.label || '')}</text>` : `<g class="swg"><rect x="${sx - 40}" y="${sy - 16}" width="80" height="32" rx="8"/><path d="M${sx - 20},${sy - 5}h40M${sx + 20},${sy + 5}h-40"/></g><text x="${sx}" y="${sy + 31}" class="tsn">${esc(lan.label || net(...lan.ends[0].split(':')))}</text>`;
  }
  for (const v of lab.vlinks || []) { const [x1, y1] = pos[v[0]], [x2, y2] = pos[v[1]], up = os.some(id => X.api.vl(L, v[0], id)), my = v[2] ?? -62; s += `<path d="M${x1},${y1 - 12}Q${(x1 + x2) / 2},${y1 + my} ${x2},${y2 - 12}" class="cg-vl ${up ? 'up' : ''}"/>`; lbl += tag((x1 + x2) / 2, (y1 + y2) / 2 + my / 2 - 14, up ? 'virtual link : actif' : 'virtual link : coupé', 'tsn cg-pr' + (up ? ' cg-all' : '')); }
  for (const st of lab.stubs || []) { const [x, y] = pos[st.r], yy = st.up ? y - 62 : y + 88, w = Math.max(56, st.label.length * 3.4 + 12), dx = st.dx || 0; s += `<line x1="${x}" y1="${y}" x2="${x + dx}" y2="${yy}" class="lk ext"/>`; lbl += `<g class="cloudg"><rect x="${x + dx - w}" y="${yy - 12}" width="${2 * w}" height="24" rx="12"/><text x="${x + dx}" y="${yy + 4}">${esc(st.label)}</text></g>`; }
  s += lbl;
  for (const [rn, [x, y]] of Object.entries(pos)) {
    const r = L.R[rn]; if (!r) continue; const abr = os.some(id => L.c.I[id].abr.has(rn)), asbr = os.some(id => L.c.I[id].asbr.has(rn)), eg = r.eig.find(o => o.arid && !o.shut), drain = os.some(k => X.mmOn(r, k)), bd = [abr && 'ABR', asbr && 'ASBR', drain && 'max-metric', r.eig.some(o => o.stub) && 'stub'].filter(Boolean), id = os.map(k => proc(r, k)?.arid).find(z => z != null) ?? (eg ? ip2n(eg.arid) : null);
    s += `<g class="tnode ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 8}" r="40" fill="transparent"/>${RT(x, y, 22, abr ? 'abr' : asbr ? 'asbr' : '')}<text x="${x}" y="${y + 39}" class="tnm sm">${rn}</text><text x="${x}" y="${y + 53}" class="trid">${id != null ? n2ip(id) : 'sans router-ID'}</text>${bd.length ? `<text x="${x}" y="${y - 28}" class="tbadge">${bd.join(' · ')}</text>` : ''}</g>`;
  }
  svg.innerHTML = s;
}

X.exec = exec;
X.runHash = (L, rn) => hash(showRun({ L, rn }, []).split('\n').slice(3).join()); // empreinte de la configuration, pour savoir si un routeur a été touché
G.ENGINE = X.engine = { createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, session: X.session, api: X.api, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
})(typeof window !== 'undefined' ? window : globalThis);

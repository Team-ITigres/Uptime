/* Uptime — cours Catalyst SD-WAN (ENCOR 1.2) : modèle pur, sans DOM.
   Un overlay SD-WAN calculé à partir des configurations : connexions de contrôle (Validator, Manager, Controllers), OMP (routes, TLOC),
   tunnels IPsec et BFD, politiques centralisées (control-policy, vpn-membership, app-route-policy), table de routage par VPN et choix du chemin.
   La configuration de chaque équipement est un arbre de lignes ; le terminal et la console SD-WAN Manager modifient les mêmes arbres. */
(function (G) {
'use strict';
const NS = G.ENSW = {};

// ---------------------------------------------------------------- outils
const ip2n = s => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s ?? '').trim()); if (!m) return null; const o = m.slice(1).map(Number); return o.some(x => x > 255) ? null : ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0; };
const n2ip = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const len2mask = l => l ? (0xFFFFFFFF << (32 - l)) >>> 0 : 0;
const mask2len = m => { const n = ip2n(m); if (n == null) return null; let l = 0; while (l < 32 && (n >>> (31 - l)) & 1) l++; return len2mask(l) === n ? l : null; };
const net = (ip, len) => (ip & len2mask(len)) >>> 0;
const pfx = (p, len) => `${n2ip(p)}/${len}`;
const pad = (s, n) => String(s ?? '').padEnd(n);
const lpad = (s, n) => String(s ?? '').padStart(n);
const two = n => String(n).padStart(2, '0');
const clone = o => JSON.parse(JSON.stringify(o));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Durée au format de l'outil : 0:00:12:41 (jours:heures:minutes:secondes)
const dur = ms => { const s = Math.max(0, ms / 1000 | 0); return `${s / 86400 | 0}:${two((s % 86400) / 3600 | 0)}:${two((s % 3600) / 60 | 0)}:${two(s % 60)}`; };
const hms = ms => { const s = Math.max(0, ms / 1000 | 0); return s < 86400 ? `${two(s / 3600 | 0)}:${two((s % 3600) / 60 | 0)}:${two(s % 60)}` : `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h`; };
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// ---------------------------------------------------------------- vocabulaire du produit
const ORG = 'Aurora-Sport';
const PRIVATE = ['metro-ethernet', 'mpls', 'private1', 'private2', 'private3', 'private4', 'private5', 'private6'];
const PUBLIC = ['3g', 'biz-internet', 'blue', 'bronze', 'custom1', 'custom2', 'custom3', 'default', 'gold', 'green', 'lte', 'public-internet', 'red', 'silver'];
const COLORS = [...PRIVATE, ...PUBLIC].sort();
const APPS = ['cisco-phone', 'dns', 'ftp', 'http', 'ms-office-365', 'rtp-audio', 'rtp-video', 'sip', 'ssl', 'webex-media', 'youtube'];
const VPNS = { 0: 'Transport', 10: 'BUREAUTIQUE', 20: 'CAISSES', 30: 'INVITES', 512: 'Management' };
const FQDN = 'validator.aurora-sport.fr';
const CTRL = {
  'sdwan-val01': { type: 'vbond', role: 'Validator', sys: '10.255.1.2', pub: '203.0.113.10', site: 1000 },
  'sdwan-mgr01': { type: 'vmanage', role: 'Manager', sys: '10.255.1.1', pub: '203.0.113.11', site: 1000 },
  'sdwan-ctl01': { type: 'vsmart', role: 'Controller', sys: '10.255.1.11', pub: '203.0.113.12', site: 1000 },
  'sdwan-ctl02': { type: 'vsmart', role: 'Controller', sys: '10.255.1.12', pub: '203.0.113.13', site: 1000 },
};
const CTLS = ['sdwan-ctl01', 'sdwan-ctl02'];
const SITES = { 100: 'Siège', 200: 'Stade', 300: 'Boutique', 400: 'Entrepôt', 1000: 'Contrôle' };
// Codes d'erreur des connexions de contrôle, libellés de l'outil
const ERR = {
  ACSRREJ: 'Challenge rejected by peer.', NOVMCFG: 'No cfg in vmanage for device.',
  BDSGVERFL: 'Board ID Signature Verify Failure.', NOZTPEN: 'No/Bad chassis-number entry in ZTP.',
  BIDNTPR: 'Board ID not Initialized.', OPERDOWN: 'Interface went oper down.',
  BIDNTVRFD: 'Peer Board ID Cert not verified.', ORPTMO: 'Server\'s peer timed out.',
  CERTEXPRD: 'Certificate Expired', RMGSPR: 'Remove Global saved peer.',
  CRTREJSER: 'Challenge response rejected by peer.', RXTRDWN: 'Received Teardown.',
  CRTVERFL: 'Fail to verify Peer Certificate.', RDSIGFBD: 'Read Signature from Board ID failed.',
  CTORGNMMIS: 'Certificate Org name mismatch.', SERNTPRES: 'Serial Number not present.',
  DCONFAIL: 'DTLS connection failure.', SSLNFAIL: 'Failure to create new SSL context.',
  DEVALC: 'Device memory Alloc failures.', STNMODETD: 'Teardown extra vBond in STUN server mode.',
  DHSTMO: 'DTLS HandShake Timeout.', SYSIPCHNG: 'System-IP changed.',
  DISCVBD: 'Disconnect vBond after register reply.', SYSPRCH: 'System property changed',
  DISTLOC: 'TLOC Disabled.', TMRALC: 'Timer Object Memory Failure.',
  DUPCLHELO: 'Recd a Dup Client Hello, Reset Gl Peer.', TUNALC: 'Tunnel Object Memory Failure.',
  DUPSER: 'Duplicate Serial Number.', TXCHTOBD: 'Failed to send challenge to BoardID.',
  DUPSYSIPDEL: 'Duplicate System IP.', UNMSGBDRG: 'Unknown Message type or Bad Register msg.',
  HAFAIL: 'SSL Handshake failure.', UNAUTHEL: 'Recd Hello from Unauthenticated peer.',
  IP_TOS: 'Socket Options failure.', VBDEST: 'vDaemon process terminated.',
  LISFD: 'Listener Socket FD Error.', VECRTREV: 'vEdge Certification revoked.',
  MGRTBLCKD: 'Migration blocked. Wait for local TMO.', VSCRTREV: 'vSmart Certificate revoked.',
  MEMALCFL: 'Memory Allocation Failure.', VB_TMO: 'Peer vBond Timed out.',
  NOACTVB: 'No Active vBond found to connect.', VM_TMO: 'Peer vManage Timed out.',
  NOERR: 'No Error.', VP_TMO: 'Peer vEdge Timed out.',
  NOSLPRCRT: 'Unable to get peer\'s certificate.', VS_TMO: 'Peer vSmart Timed out.',
};

// ---------------------------------------------------------------- grammaire de configuration
// [mots, arguments, { sub: mode ouvert, multi: plusieurs lignes possibles, key: nombre d'arguments qui identifient la ligne, h: aide }]
const g = (w, a = '', o = {}) => ({ w: w.split(' '), a: a ? a.split(' ') : [], ...o });
const EDGE = {
  conf: [
    g('hostname', 'W', { h: 'Set system\'s network name' }), g('system', '', { sub: 'sys', h: 'System parameters (system-ip, site-id, organization-name, vbond)' }),
    g('vrf definition', 'W', { sub: 'vrf', multi: 1, h: 'VRF definition (service VPN)' }), g('interface', 'IF', { sub: 'if', multi: 1, h: 'Select an interface to configure' }),
    g('ip name-server', 'IP', { multi: 1, h: 'Specify address of name server to use' }), g('ip host', 'W IP', { key: 1, h: 'Add an entry to the ip hostname table' }),
    g('ip route vrf', 'W IP MASK NH', { multi: 1, h: 'Static route in a VRF' }), g('ip route', 'IP MASK NH', { multi: 1, h: 'Establish static routes' }),
    g('ntp server', 'IP', { multi: 1, h: 'Configure NTP server' }), g('sdwan', '', { sub: 'sdwan', h: 'SD-WAN interfaces and OMP' }),
    g('bfd color', 'C', { sub: 'bfdc', multi: 1, h: 'BFD timers per color' }), g('bfd app-route multiplier', 'N:1-6', { h: 'App-route multiplier' }), g('bfd app-route poll-interval', 'N:1-4294967295', { h: 'App-route poll interval (msec)' }),
  ],
  sys: [
    g('system-ip', 'IP', { h: 'Persistent system IP address of the device' }), g('site-id', 'N:1-4294967295', { h: 'Site identifier' }), g('organization-name', 'S', { h: 'Organization name (identical everywhere, case-sensitive)' }),
    g('vbond', 'W K:port:N', { h: 'IP address or DNS name of the Validator' }), g('description', 'S', { h: 'Description' }), g('location', 'S', { h: 'Location' }), g('overlay-id', 'N:1-4294967295', { h: 'Overlay ID' }), g('admin-tech-on-failure', '', { h: 'Collect admin-tech before reboot' }),
  ],
  if: [
    g('description', 'S', { h: 'Interface specific description' }), g('ip address dhcp', '', { h: 'IP address negotiated via DHCP', alt: 'ip address' }), g('ip address', 'IP MASK', { h: 'Interface IP address', alt: 'ip address dhcp' }),
    g('ip unnumbered', 'IF', { h: 'Enable IP processing without an explicit address' }), g('tunnel source', 'IF', { h: 'Source of tunnel packets' }), g('tunnel mode sdwan', '', { h: 'SD-WAN tunnel mode' }),
    g('vrf forwarding', 'W', { h: 'Bind the interface to a VRF' }), g('mtu', 'N:576-9216', { h: 'Interface MTU' }), g('negotiation auto', '', { h: 'Enable link autonegotiation' }), g('shutdown', '', { h: 'Shutdown the selected interface' }),
  ],
  vrf: [g('description', 'S', { h: 'VRF description' }), g('rd', 'W', { h: 'Route distinguisher' }), g('address-family ipv4', '', { sub: 'af', h: 'IPv4 address family' }), g('address-family ipv6', '', { sub: 'af', h: 'IPv6 address family' })], af: [],
  sdwan: [g('interface', 'IF', { sub: 'sdif', multi: 1, h: 'WAN interface that joins the overlay' }), g('omp', '', { sub: 'omp', h: 'Overlay Management Protocol' })],
  sdif: [g('tunnel-interface', '', { sub: 'tint', h: 'TLOC parameters' })],
  tint: [
    g('encapsulation', 'E:ipsec|gre K:preference:N K:weight:N', { key: 1, h: 'Tunnel encapsulation, preference and weight' }), g('color', 'C E:restrict?', { h: 'TLOC color' }), g('max-control-connections', 'N:0-100', { h: 'Maximum number of Controllers on this TLOC' }),
    g('vmanage-connection-preference', 'N:0-8', { h: 'Preference for the Manager connection' }), g('hello-interval', 'N:100-600000', { h: 'Control hello interval (msec)' }), g('hello-tolerance', 'N:12-6000', { h: 'Control hello tolerance (sec)' }),
    g('allow-service', 'E:all|bgp|dhcp|dns|https|icmp|netconf|ntp|ospf|snmp|sshd|stun', { multi: 1, h: 'Service allowed on the WAN interface' }), g('port-hop', '', { h: 'Enable port hopping' }), g('low-bandwidth-link', '', { h: 'Reduce control traffic' }), g('last-resort-circuit', '', { h: 'Use only when every other TLOC is down' }), g('vbond-as-stun-server', '', { h: 'Learn public address from the Validator only' }), g('nat-refresh-interval', 'N:1-60', { h: 'NAT refresh interval (sec)' }),
  ],
  omp: [g('shutdown', '', { h: 'Disable OMP' }), g('send-path-limit', 'N:1-32', { h: 'Number of paths advertised per prefix' }), g('ecmp-limit', 'N:1-32', { h: 'Number of equal-cost paths installed' }), g('graceful-restart', '', { h: 'Enable graceful restart' }), g('address-family ipv4 vrf', 'N:1-65530', { sub: 'oaf', multi: 1, h: 'Advertisement for one VPN' }), g('address-family ipv4', '', { sub: 'oaf', h: 'Advertisement for every VPN' })],
  oaf: [g('advertise', 'E:bgp|connected|eigrp|ospf|static', { multi: 1, h: 'Redistribute this protocol into OMP' })],
  bfdc: [g('hello-interval', 'N:100-300000', { h: 'BFD hello interval (msec)' }), g('multiplier', 'N:1-60', { h: 'BFD detect multiplier' }), g('pmtu-discovery', '', { h: 'Path MTU discovery' })],
};
const CTLG = {
  conf: [g('system', '', { sub: 'sys', h: 'Configure System' }), g('omp', '', { sub: 'omp', h: 'OMP information' }), g('policy', '', { sub: 'pol', h: 'Configure policy' }), g('apply-policy', '', { sub: 'app', h: 'Apply network policy' })],
  sys: [g('host-name', 'W', { h: 'Set the hostname' }), g('system-ip', 'IP', { h: 'Set the system IP address' }), g('site-id', 'N:1-4294967295', { h: 'Set the site ID' }), g('organization-name', 'S', { h: 'Set the organization name' }), g('vbond', 'W', { h: 'Validator address' })],
  omp: [g('shutdown', '', { h: 'Disable OMP' }), g('send-path-limit', 'N:1-32', { h: 'Paths advertised per prefix' }), g('graceful-restart', '', { h: 'Graceful restart' })],
  pol: [g('lists', '', { sub: 'lists', h: 'Lists of interest' }), g('sla-class', 'W', { sub: 'sla', multi: 1, h: 'SLA class' }), g('control-policy', 'W', { sub: 'cp', multi: 1, h: 'Control policy (OMP routes and TLOCs)' }), g('vpn-membership', 'W', { sub: 'vm', multi: 1, h: 'VPN membership policy' }), g('app-route-policy', 'W', { sub: 'arp', multi: 1, h: 'Application-aware routing policy' })],
  lists: [g('site-list', 'W', { sub: 'l_site', multi: 1, h: 'List of sites' }), g('vpn-list', 'W', { sub: 'l_vpn', multi: 1, h: 'List of VPNs' }), g('tloc-list', 'W', { sub: 'l_tloc', multi: 1, h: 'List of TLOCs' }), g('color-list', 'W', { sub: 'l_col', multi: 1, h: 'List of colors' }), g('prefix-list', 'W', { sub: 'l_pfx', multi: 1, h: 'List of prefixes' }), g('app-list', 'W', { sub: 'l_app', multi: 1, h: 'List of applications' })],
  l_site: [g('site-id', 'R', { multi: 1, h: 'Site ID or range' })], l_vpn: [g('vpn', 'R', { multi: 1, h: 'VPN or range' })], l_tloc: [g('tloc', 'IP Q:color:C Q:encap:W K:preference:N', { multi: 1, h: 'TLOC' })], l_col: [g('color', 'C', { multi: 1, h: 'Color' })], l_pfx: [g('ip-prefix', 'P K:le:N', { multi: 1, h: 'Prefix' })], l_app: [g('app', 'A', { multi: 1, h: 'Application' })],
  sla: [g('loss', 'N:0-100', { h: 'Loss percentage' }), g('latency', 'N:1-1000', { h: 'Latency (msec)' }), g('jitter', 'N:1-1000', { h: 'Jitter (msec)' })],
  cp: [g('sequence', 'N:0-65530', { sub: 'cps', multi: 1, h: 'Sequence' }), g('default-action', 'E:accept|reject', { h: 'Default action' })],
  cps: [g('match route', '', { sub: 'mat', h: 'Match OMP routes' }), g('match tloc', '', { sub: 'mat', h: 'Match TLOCs' }), g('action accept', '', { sub: 'act', alt: 'action reject', h: 'Accept' }), g('action reject', '', { alt: 'action accept', h: 'Reject' })],
  mat: ['site-list', 'vpn-list', 'prefix-list', 'color-list', 'tloc-list'].map(k => g(k, 'W', { h: 'Match ' + k })), act: [g('set', '', { sub: 'set', h: 'Set attributes' })],
  set: [g('tloc-list', 'W', { h: 'Replace the next-hop TLOCs' }), g('preference', 'N:0-4294967295', { h: 'OMP route or TLOC preference' })],
  vm: [g('sequence', 'N:0-65530', { sub: 'vms', multi: 1, h: 'Sequence' }), g('default-action', 'E:accept|reject', { h: 'Default action' })], vms: [g('match', '', { sub: 'vmm', h: 'Match' }), g('action', 'E:accept|reject', { h: 'Action' })], vmm: [g('vpn-list', 'W', { h: 'VPN list' })],
  arp: [g('vpn-list', 'W', { sub: 'avl', multi: 1, h: 'VPN list' })], avl: [g('sequence', 'N:0-65530', { sub: 'avs', multi: 1, h: 'Sequence' }), g('default-action sla-class', 'W', { h: 'Default SLA class' })],
  avs: [g('match', '', { sub: 'avm', h: 'Match' }), g('action', '', { sub: 'ava', h: 'Action' })], avm: [g('app-list', 'W', { h: 'Application list' }), g('dscp', 'N:0-63', { h: 'DSCP' })],
  ava: [g('count', 'W', { h: 'Counter' }), g('log', '', { h: 'Log' }), g('sla-class', 'W E:strict? K:preferred-color:C', { h: 'SLA class' }), g('backup-sla-preferred-color', 'C', { h: 'Color used when no tunnel meets the SLA' })],
  app: [g('site-list', 'W', { sub: 'aps', multi: 1, h: 'Site list' })], aps: [g('control-policy', 'W E:in|out', { key: 1, h: 'Control policy and direction, seen from the Controller' }), g('app-route-policy', 'W', { h: 'Application-aware routing policy' }), g('vpn-membership', 'W', { h: 'VPN membership' })],
};
const IFT = [['gigabitethernet', 'GigabitEthernet', 1], ['tunnel', 'Tunnel', 2], ['loopback', 'Loopback', 2]];
const normIf = s => { const m = /^([a-z-]+)\s*(\d[\d/.]*)$/i.exec(String(s ?? '')); if (!m) return null; const t = IFT.find(([k, , n]) => m[1].length >= n && k.startsWith(m[1].toLowerCase())); return t ? t[1] + m[2] : null; };
const abbr = (tok, list) => { const t = tok.toLowerCase(), ex = list.find(x => x === t); if (ex) return ex; const l = list.filter(x => x.startsWith(t)); return l.length === 1 ? l[0] : null; };

// Lecture des arguments : renvoie { text, used } ou { bad: indice, why }
function readArgs(spec, toks) {
  const o = []; let i = 0;
  for (const s of spec) {
    const opt = s.endsWith('?'), k = opt ? s.slice(0, -1) : s, t = toks[i], num = (v, r) => { if (!/^\d+$/.test(v)) return false; const [a, b] = (r || '0-4294967295').split('-').map(Number); return +v >= a && +v <= b; };
    if (k[0] === 'K' || k[0] === 'Q') { const [q, w, ty] = k.split(':'); if (t == null || !(t.length > 1 && w.startsWith(t.toLowerCase()))) { if (q === 'Q') return t == null ? { bad: i, why: 'inc' } : { bad: i }; continue; } const v = toks[i + 1]; if (v == null) return { bad: i + 1, why: 'inc' }; const ok = ty === 'N' ? num(v) : ty === 'C' ? abbr(v, COLORS) : v; if (!ok) return { bad: i + 1, val: v }; o.push(w, ty === 'C' ? ok : v); i += 2; continue; }
    if (t == null) { if (opt) continue; return { bad: i, why: 'inc' }; }
    if (k === 'S') { const v = toks.slice(i).join(' ').replace(/^"|"$/g, ''); o.push(`"${v}"`); i = toks.length; }
    else if (k === 'W') { o.push(t.replace(/^"|"$/g, '')); i++; }
    else if (k === 'IP') { if (ip2n(t) == null) return { bad: i, val: t }; o.push(n2ip(ip2n(t))); i++; }
    else if (k === 'MASK') { if (mask2len(t) == null) return { bad: i, val: t }; o.push(t); i++; }
    else if (k === 'NH') { if (/^null0?$/i.test(t)) o.push('Null0'); else if (ip2n(t) == null) return { bad: i, val: t }; else o.push(t); i++; }
    else if (k === 'P') { const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(t); if (!m || ip2n(m[1]) == null || +m[2] > 32) return { bad: i, val: t }; o.push(pfx(net(ip2n(m[1]), +m[2]), +m[2])); i++; }
    else if (k === 'R') { if (!/^\d+(-\d+)?$/.test(t)) return { bad: i, val: t }; o.push(t); i++; }
    else if (k === 'C') { const c = abbr(t, COLORS); if (!c) return { bad: i, val: t }; o.push(c); i++; }
    else if (k === 'A') { const c = abbr(t, APPS); if (!c) return { bad: i, val: t }; o.push(c); i++; }
    else if (k === 'IF') { let n = normIf(t), u = 1; if (!n && toks[i + 1]) { n = normIf(t + toks[i + 1]); u = 2; } if (!n) return { bad: i, val: t }; o.push(n); i += u; }
    else if (k[0] === 'N') { if (!num(t, k.slice(2))) return { bad: i, val: t }; o.push(String(+t)); i++; }
    else if (k[0] === 'E') { const v = abbr(t, k.slice(2).split('|')); if (!v) { if (opt) continue; return { bad: i, val: t }; } o.push(v); i++; }
  }
  return { a: o, used: i };
}
// Cherche la commande de configuration la plus longue qui correspond aux mots tapés (abréviations admises)
function findCmd(list, toks) {
  let best = null, far = 0, inc = false;
  for (const c of list) { let i = 0; while (i < c.w.length && i < toks.length && c.w[i].startsWith(toks[i].toLowerCase())) i++; if (i > far) far = i; if (i === c.w.length) { const exact = c.w.every((w, j) => w === toks[j].toLowerCase()); if (!best || c.w.length > best.c.w.length || (exact && !best.exact && c.w.length === best.c.w.length)) best = { c, exact }; } else if (i === toks.length) inc = true; }
  if (best) { const amb = !best.exact && list.filter(c => c !== best.c && c.w.length === best.c.w.length && c.w.every((w, j) => w.startsWith(toks[j].toLowerCase()))); if (amb && amb.length && !toks.slice(0, best.c.w.length).every((t, j) => best.c.w[j] === t.toLowerCase())) return { err: 'amb' }; return { c: best.c }; }
  return { err: inc ? 'inc' : 'inv', pos: far };
}
const lineOf = (c, a) => [...c.w, ...a].join(' ');
const starts = (line, head) => line === head || line.startsWith(head + ' ');
// Applique une ligne dans un nœud ; renvoie { node, mode } si un bloc s'ouvre, ou { err, pos }
function put(gram, mode, node, toks, neg) {
  const f = findCmd(gram[mode] || [], toks); if (f.err) return f; const c = f.c, rest = toks.slice(c.w.length), r = readArgs(c.a, rest), head = c.w.join(' ');
  if (neg) {
    if (rest.length && r.a && c.sub && r.used < rest.length) { const k = lineOf(c, r.a); return node[k] ? put(gram, c.sub, node[k], rest.slice(r.used), true) : {}; }
    const full = r.a ? lineOf(c, r.a) : head, part = rest.length ? [...c.w, ...rest].join(' ') : head; for (const k of Object.keys(node)) if (k === full || (!r.a && starts(k, part)) || (!rest.length && starts(k, head)) || (c.key && r.a && starts(k, lineOf(c, r.a.slice(0, c.key))))) delete node[k]; return {};
  }
  if (r.bad != null) return r.why === 'inc' ? { err: 'inc' } : { err: 'val', pos: c.w.length + r.bad, val: r.val ?? rest[r.bad] };
  const line = lineOf(c, r.a), more = rest.slice(r.used); if (more.length && !c.sub) return { err: 'inv', pos: c.w.length + r.used };
  if (!c.multi) { const h = c.key ? lineOf(c, r.a.slice(0, c.key)) : head; for (const k of Object.keys(node)) if (k !== line && starts(k, h) && !(gram[mode] || []).some(x => x !== c && x.w.length > c.w.length && starts(k, x.w.join(' ')))) delete node[k]; }
  if (c.alt) for (const k of Object.keys(node)) if (starts(k, c.alt) && k !== line && (c.w.join(' ') !== 'ip address' || k === 'ip address dhcp')) delete node[k];
  if (c.sub) { node[line] = node[line] || {}; if (more.length) { const x = put(gram, c.sub, node[line], more, false); if (x.pos != null) x.pos += c.w.length + r.used; return x.err ? x : x.mode ? { ...x, up: [{ mode: c.sub, node: node[line], line }, ...(x.up || [])] } : {}; } return { node: node[line], mode: c.sub, line }; }
  node[line] = 0; return {};
}
const lex = s => (String(s).match(/"[^"]*"?|\S+/g) || []);
// Texte indenté (un espace par niveau) → arbre
function parse(gram, text, tree = {}) {
  const st = [{ mode: 'conf', node: tree }];
  for (const raw of String(text || '').split('\n')) { if (!raw.trim() || raw.trim() === '!') continue; const d = /^ */.exec(raw)[0].length; let t = lex(raw), neg = false; if (t[0] === 'no') { neg = true; t = t.slice(1); } const c = st[Math.min(d, st.length - 1)]; const r = put(gram, c.mode, c.node, t, neg); if (r.err) throw new Error('config : ' + raw.trim() + ' (' + r.err + ')'); st.length = Math.min(d, st.length - 1) + 1; if (r.mode) st.push({ mode: r.mode, node: r.node }); }
  return tree;
}
// Arbre → texte, dans l'ordre de la grammaire
function text(gram, node, mode = 'conf', d = 0) {
  const o = [], L = gram[mode] || [], idx = k => { let b = -1, n = 0; L.forEach((c, i) => { const h = c.w.join(' '); if (starts(k, h) && c.w.length > n) { b = i; n = c.w.length; } }); return b; };
  for (const k of Object.keys(node).map((k, i) => ({ k, g: idx(k), i })).sort((a, b) => a.g - b.g || a.i - b.i)) { o.push(' '.repeat(d) + k.k); if (node[k.k]) { const s = L[k.g] && L[k.g].sub; if (s === 'if' && !node[k.k].hasOwnProperty('shutdown')) o.push(' '.repeat(d + 1) + 'no shutdown'); o.push(...text(gram, node[k.k], s, d + 1)); o.push(' '.repeat(d) + (d ? 'exit' : '!')); } }
  return o;
}
const leaf = (n, w) => { if (!n) return null; for (const k of Object.keys(n)) if (starts(k, w)) return k.slice(w.length + 1).replace(/^"|"$/g, ''); return null; };
const subs = (n, w) => n ? Object.keys(n).filter(k => n[k] && starts(k, w)).map(k => [k.slice(w.length + 1), n[k]]) : [];
const leaves = (n, w) => n ? Object.keys(n).filter(k => starts(k, w)).map(k => k.slice(w.length + 1)) : [];

// ---------------------------------------------------------------- lecture d'un WAN Edge
const linkOf = (e, ifn) => (e.links || {})[ifn] || null;
function ifInfo(e, name) {
  const n = e.cfg['interface ' + name], l = linkOf(e, name); if (!n) return null; let ip = null, len = null, a = leaf(n, 'ip address'), dhcp = a === 'dhcp';
  if (dhcp && l && l.dhcp) { ip = ip2n(l.dhcp.ip); len = l.dhcp.len; } else if (a && !dhcp) { const [x, m] = a.split(' '); ip = ip2n(x); len = mask2len(m); }
  const un = leaf(n, 'ip unnumbered'); if (un) { const u = ifInfo(e, un); if (u) { ip = u.ip; len = u.len; } }
  const adm = !n.hasOwnProperty('shutdown'), up = adm && (/^GigabitEthernet/.test(name) ? !!l && !l.down : /^Tunnel/.test(name) ? !!(ifInfo(e, leaf(n, 'tunnel source')) || {}).up : true);
  return { name, n, ip, len, adm, up, dhcp, vrf: leaf(n, 'vrf forwarding'), desc: leaf(n, 'description'), un };
}
const ifNames = e => Object.keys(e.cfg).filter(k => k.startsWith('interface ')).map(k => k.slice(10));
const statics = (e, vrf) => (vrf ? leaves(e.cfg, 'ip route vrf ' + vrf) : leaves(e.cfg, 'ip route').filter(r => !r.startsWith('vrf '))).map(r => { const [p, m, nh] = r.split(' '); return { p: ip2n(p), len: mask2len(m), nh }; });
// Une TLOC = system IP + color + encapsulation, portée par une interface de transport
function tlocs(e) {
  const sys = e.cfg.system || {}, o = [];
  for (const [ifn, n] of subs(e.cfg.sdwan, 'interface')) {
    const t = n['tunnel-interface'], i = ifInfo(e, ifn), l = linkOf(e, ifn); if (!t) continue; const [color, res] = (leaf(t, 'color') || 'default').split(' '), encs = {};
    for (const x of leaves(t, 'encapsulation')) { const w = x.split(' '), k = n => { const j = w.indexOf(n); return j < 0 ? null : +w[j + 1]; }; encs[w[0]] = { pref: k('preference') ?? 0, weight: k('weight') ?? 1 }; }
    const tun = ifNames(e).map(x => ifInfo(e, x)).find(x => x.name.startsWith('Tunnel') && leaf(x.n, 'tunnel source') === ifn && x.n.hasOwnProperty('tunnel mode sdwan')), gwOk = l && l.gw && (statics(e).some(r => r.len === 0 && r.nh === l.gw) || (i && i.dhcp && l.dhcp));
    o.push({ e: e.name, sys: leaf(sys, 'system-ip'), site: +leaf(sys, 'site-id') || 0, ifn, color, restrict: res === 'restrict', encs, max: +(leaf(t, 'max-control-connections') ?? 2), l, i, tun, adm: !!(i && i.adm), up: !!(i && i.up && i.ip != null && tun && tun.adm), route: !!gwOk, lan: !!(l && l.gw && i && i.ip != null && net(i.ip, i.len) === net(ip2n(l.gw), i.len)), t,
      priv: i && i.ip != null ? n2ip(i.ip) : '0.0.0.0', pub: l && l.nat ? l.pub : i && i.ip != null ? n2ip(i.ip) : '0.0.0.0', port: 12346 + 20 * (e.hop || 0) % 100, pport: l && l.nat ? 5062 + hash(e.name + ifn) % 40000 : 12346 + 20 * (e.hop || 0) % 100, nat: l && l.nat });
  }
  return o;
}
const vrfs = e => subs(e.cfg, 'vrf definition').map(([k]) => k).filter(k => /^\d+$/.test(k) && +k !== 512);
const advOf = (e, vpn) => { const o = (e.cfg.sdwan || {}).omp || {}, a = o['address-family ipv4 vrf ' + vpn], b = o['address-family ipv4']; return [...leaves(a, 'advertise'), ...leaves(b, 'advertise')]; };
const connected = (e, vpn) => ifNames(e).map(n => ifInfo(e, n)).filter(i => (vpn ? i.vrf === String(vpn) : !i.vrf) && i.up && i.ip != null && !i.un).map(i => ({ p: net(i.ip, i.len), len: i.len, ifn: i.name, ip: i.ip }));

// ---------------------------------------------------------------- politiques centralisées, lues dans l'arbre d'un Controller
const inRange = (list, v) => list.some(x => { const [a, b] = x.split('-').map(Number); return v >= a && v <= (b ?? a); });
const listOf = (P, kind, name) => ((P.policy || {}).lists || {})[`${kind}-list ${name}`] || {};
const siteIn = (P, name, site) => inRange(leaves(listOf(P, 'site', name), 'site-id'), site);
const vpnIn = (P, name, vpn) => inRange(leaves(listOf(P, 'vpn', name), 'vpn'), +vpn);
const applied = (P, site, what) => { for (const [nm, n] of subs(P['apply-policy'], 'site-list')) if (siteIn(P, nm, site)) { const v = leaves(n, what); if (v.length) return v; } return []; };
const seqs = n => subs(n, 'sequence').map(([k, v]) => ({ n: +k, v })).sort((a, b) => a.n - b.n);
const inPfx = (P, name, r) => leaves(listOf(P, 'prefix', name), 'ip-prefix').some(x => { const [q, , le] = x.split(' '), [a, l] = q.split('/'); return r.len >= +l && r.len <= (le ? +le : +l) && net(r.p, +l) === ip2n(a); });
// Passe une route ou une TLOC dans une control-policy ; renvoie null (rejet) ou les attributs modifiés
function ctlPolicy(P, name, kind, x) {
  const n = (P.policy || {})['control-policy ' + name]; if (!n) return {};
  for (const s of seqs(n)) {
    const m = s.v['match ' + kind], other = s.v['match ' + (kind === 'route' ? 'tloc' : 'route')]; if (!m && other) continue; let ok = true;
    if (m) for (const k of Object.keys(m)) { const [w, v] = k.split(' '); if (w === 'site-list') ok = ok && siteIn(P, v, x.site); else if (w === 'vpn-list') ok = ok && vpnIn(P, v, x.vpn); else if (w === 'prefix-list') ok = ok && inPfx(P, v, x); else if (w === 'color-list') ok = ok && leaves(listOf(P, 'color', v), 'color').includes(x.color); else if (w === 'tloc-list') ok = ok && leaves(listOf(P, 'tloc', v), 'tloc').some(t => { const q = t.split(' '); return q[0] === x.sys && q[2] === x.color; }); }
    if (!ok) continue; if (s.v.hasOwnProperty('action reject')) return null; const a = s.v['action accept']; if (!a) return null; const set = a.set || {}, tl = leaf(set, 'tloc-list'), pr = leaf(set, 'preference');
    return { ...(pr != null ? { pref: +pr } : {}), ...(tl ? { tl: leaves(listOf(P, 'tloc', tl), 'tloc').map(t => { const q = t.split(' '); return { sys: q[0], color: q[2], encap: q[4], pref: +(q[6] || 0) }; }) } : {}), seq: s.n };
  }
  return leaf(n, 'default-action') === 'accept' ? { seq: 'default' } : null;
}
function vpnAllowed(P, site, vpn) { const [nm] = applied(P, site, 'vpn-membership'); if (!nm) return true; const n = (P.policy || {})['vpn-membership ' + nm]; if (!n) return true; for (const s of seqs(n)) { const v = leaf(s.v.match, 'vpn-list'); if (!v || vpnIn(P, v, vpn)) return leaf(s.v, 'action') !== 'reject'; } return leaf(n, 'default-action') === 'accept'; }
const slaOf = (P, name) => { const n = (P.policy || {})['sla-class ' + name]; return n && { name, loss: leaf(n, 'loss'), latency: leaf(n, 'latency'), jitter: leaf(n, 'jitter') }; };
const meets = (s, b) => !s || ((s.loss == null || b.loss <= +s.loss) && (s.latency == null || b.lat <= +s.latency) && (s.jitter == null || b.jit <= +s.jitter));
// Règle de routage applicatif qui s'applique à un flux
function aarRule(P, site, vpn, f) {
  const [nm] = applied(P, site, 'app-route-policy'); if (!nm) return null; const n = (P.policy || {})['app-route-policy ' + nm]; if (!n) return null;
  for (const [vl, b] of subs(n, 'vpn-list')) { if (!vpnIn(P, vl, vpn)) continue; for (const s of seqs(b)) { const m = s.v.match || {}, al = leaf(m, 'app-list'), ds = leaf(m, 'dscp'); if (al && !leaves(listOf(P, 'app', al), 'app').includes(f.app)) continue; if (ds != null && +ds !== +(f.dscp ?? -1)) continue; const w = (leaf(s.v.action, 'sla-class') || '').split(' '), pi = w.indexOf('preferred-color'); return { pol: nm, seq: s.n, sla: slaOf(P, w[0]), strict: w.includes('strict'), color: pi > 0 ? w[pi + 1] : null, backup: leaf(s.v.action, 'backup-sla-preferred-color') }; } const d = leaf(b, 'default-action sla-class'); return d ? { pol: nm, seq: 'default', sla: slaOf(P, d) } : null; }
  return null;
}

// ---------------------------------------------------------------- calcul de l'overlay
const PRO = { connected: 0, static: 1 };
function control(L, e) {
  const s = e.cfg.system || {}, sys = leaf(s, 'system-ip'), site = leaf(s, 'site-id'), org = leaf(s, 'organization-name'), vb = leaf(s, 'vbond'), T = tlocs(e), o = { conns: [], hist: [], vb: null, why: null, T };
  const dnsNet = T.some(t => t.up && t.lan && t.route), vh = vb && vb.split(' ')[0], hostIp = vh && leaf(e.cfg, 'ip host ' + vh); if (vh) o.vb = ip2n(vh) != null ? vh : hostIp || (vh === FQDN && leaves(e.cfg, 'ip name-server').length && dnsNet ? CTRL['sdwan-val01'].pub : null);
  if (!sys || !site || !org || !vb) { o.why = 'sys'; return o; }
  let mgr = false; const V = CTRL['sdwan-val01'];
  for (const t of T) {
    const mk = (id, state) => ({ id, ...CTRL[id], color: t.color, state, t }), fail = (st, le, re = 'NOERR', n = 14) => { o.conns.push({ ...mk('sdwan-val01', st), sys: '0.0.0.0', site: 0, pub: o.vb || '0.0.0.0' }); o.hist.push({ id: 'sdwan-val01', type: 'vbond', sys: '0.0.0.0', site: 0, pub: o.vb || '0.0.0.0', color: t.color, state: st, le, re, n }); t.err = le === 'RXTRDWN' ? re : le; };
    if (!t.up) { t.err = !t.adm ? 'ADMDOWN' : !t.tun || !t.tun.adm ? 'NOTUN' : 'OPERDOWN'; continue; }
    if (!Object.keys(t.encs).length) { t.err = 'NOENCAP'; continue; }
    if (t.max === 0) { t.err = null; t.noctl = true; continue; }
    if (!o.vb) { t.err = 'DNS'; o.why = 'dns'; continue; }
    if (!t.lan || !t.route || (t.l.block || []).includes('ctl') || o.vb !== V.pub) { fail('connect', 'DCONFAIL', 'NOERR', 22); continue; }
    if (!e.rootca) { fail('challenge', 'CRTVERFL', 'NOERR', 9); continue; }
    if (org !== ORG) { fail('challenge_resp', 'CTORGNMMIS', 'NOERR', 9); continue; }
    const known = L.st.mgr.pushed[e.chassis]; if (!e.active || !known || known === 'invalid') { fail('challenge_resp', 'RXTRDWN', 'BIDNTVRFD', 11); continue; }
    o.hist.push({ id: 'sdwan-val01', ...V, color: t.color, state: 'tear_down', le: 'DISCVBD', re: 'NOERR', n: 0 }); t.ctl = [];
    for (const c of CTLS.slice(0, t.max)) if (!L.st.ctl[c].down) { o.conns.push(mk(c, 'up')); t.ctl.push(c); }
    if (!mgr) { o.conns.push(mk('sdwan-mgr01', 'up')); mgr = true; }
  }
  o.staging = L.st.mgr.pushed[e.chassis] === 'staging'; return o;
}
const isPriv = c => PRIVATE.includes(c);
// Le réseau de transport laisse-t-il passer le tunnel entre deux TLOC ?
function underlay(a, b) {
  const pr = isPriv(a.color) && isPriv(b.color); if (!a.l || !b.l || !a.up || !b.up || !a.route || !b.route || a.l.net !== b.l.net) return { ok: false, why: 'net', pr }; if (pr && (a.nat || b.nat)) return { ok: false, why: 'priv', pr };
  if ([a, b].some(x => (x.l.block || []).includes('ipsec'))) return { ok: false, why: 'fw', pr }; const n = [a.nat, b.nat], S = n.filter(x => x === 'symmetric').length; if (S && (S === 2 || n.includes('port-restricted'))) return { ok: false, why: 'nat', pr }; return { ok: true, pr };
}
const perf = (a, b) => { const x = a.l.perf || {}, y = b.l.perf || {}; return { loss: Math.round((1 - (1 - (x.loss || 0) / 100) * (1 - (y.loss || 0) / 100)) * 1000) / 10, lat: (x.lat || 4) + (y.lat || 4), jit: (x.jit || 1) + (y.jit || 1) }; };
const edgesOf = L => Object.values(L.st.edges);
function compute(L) {
  const C = { ctl: {}, omp: {}, tl: {}, known: {}, bfd: {}, routes: {}, rib: {}, orig: {} }, E = edgesOf(L); L.c = C;
  for (const e of E) { const c = C.ctl[e.name] = control(L, e), off = ((e.cfg.sdwan || {}).omp || {}).hasOwnProperty('shutdown'); C.omp[e.name] = off ? [] : CTLS.filter(k => c.conns.some(x => x.id === k && x.state === 'up')); C.tl[e.name] = c.T.filter(t => !c.staging && t.up && Object.keys(t.encs).length && C.omp[e.name].length && (t.noctl || (t.ctl || []).length)); }
  // Staging : la session OMP monte, mais aucune route, TLOC ni politique ne circule. xch : Controllers avec qui l'échange a lieu
  const xch = n => C.ctl[n].staging ? [] : C.omp[n];
  const by = {}; for (const e of E) for (const t of C.tl[e.name]) by[`${t.sys}|${t.color}`] = t;
  // TLOC reçues par chaque routeur, après la politique de sortie de chaque Controller
  for (const e of E) {
    const me = C.ctl[e.name].T[0], site = me ? me.site : 0, K = C.known[e.name] = {};
    for (const k of xch(e.name)) { const P = L.st.ctl[k].cfg, po = applied(P, site, 'control-policy').map(x => x.split(' ')).find(x => x[1] === 'out'); for (const o of E) { if (o === e || !xch(o.name).includes(k)) continue; for (const t of C.tl[o.name]) { if (t.site === site) continue; const pi = applied(P, t.site, 'control-policy').map(x => x.split(' ')).find(x => x[1] === 'in'); let a = { pref: (t.encs.ipsec || t.encs.gre).pref }; for (const p of [pi, po]) if (p && a) { const r = ctlPolicy(P, p[0], 'tloc', t); a = r && { ...a, ...r }; } if (a) (K[`${t.sys}|${t.color}`] ||= { t, pref: a.pref, from: [] }).from.push(k); } } }
  }
  // Sessions BFD : une par couple de TLOC de sites différents
  for (const e of E) {
    const B = C.bfd[e.name] = []; for (const a of C.tl[e.name]) for (const { t: b, pref } of Object.values(C.known[e.name])) {
      if ((a.restrict || b.restrict) && a.color !== b.color) continue; const enc = ['ipsec', 'gre'].find(x => a.encs[x] && b.encs[x]); if (!enc) continue; const u = underlay(a, b), back = C.known[b.e][`${a.sys}|${a.color}`], ok = u.ok && !!back;
      const bt = e.cfg['bfd color ' + a.color] || {}; B.push({ a, b, enc, up: ok, why: ok ? null : u.ok ? 'oneway' : u.why, dst: u.pr ? b.priv : b.pub, dport: u.pr || !b.nat ? b.port : b.pport, pref, mult: +(leaf(bt, 'multiplier') || 7), hello: +(leaf(bt, 'hello-interval') || 1000), ...(ok ? perf(a, b) : { loss: 100, lat: 0, jit: 0 }), key: `${e.name}|${a.color}|${b.sys}|${b.color}` });
    }
  }
  // Routes d'origine, puis distribution par les Controllers
  for (const e of E) { const o = C.orig[e.name] = []; for (const v of vrfs(e)) { const ad = advOf(e, v); if (ad.includes('connected')) for (const n of connected(e, v)) o.push({ vpn: +v, p: n.p, len: n.len, proto: 'connected' }); if (ad.includes('static')) for (const s of statics(e, v)) o.push({ vpn: +v, p: s.p, len: s.len, proto: 'static' }); } }
  for (const e of E) {
    const me = C.ctl[e.name].T[0], site = me ? me.site : 0, R = C.routes[e.name] = [], mine = vrfs(e).map(Number); let id = 0;
    for (const k of xch(e.name)) {
      const P = L.st.ctl[k].cfg, po = applied(P, site, 'control-policy').map(x => x.split(' ')).find(x => x[1] === 'out'), lim = +(leaf(P.omp, 'send-path-limit') || 4), got = [];
      for (const o of E) { if (o === e || !xch(o.name).includes(k)) continue; const os = (C.ctl[o.name].T[0] || {}).site; if (os === site) continue; const pi = applied(P, os, 'control-policy').map(x => x.split(' ')).find(x => x[1] === 'in');
        for (const r of C.orig[o.name]) { if (!mine.includes(r.vpn) || !vpnAllowed(P, site, r.vpn) || !vpnAllowed(P, os, r.vpn)) continue; let a = { pref: 0 }; for (const p of [pi, po]) if (p && a) { const x = ctlPolicy(P, p[0], 'route', { ...r, site: os }); a = x && { ...a, ...x }; } if (!a) continue; const hops = a.tl || C.tl[o.name].map(t => ({ sys: t.sys, color: t.color, encap: t.encs.ipsec ? 'ipsec' : 'gre' })); for (const h of hops) got.push({ ...r, from: CTRL[k].sys, k, sys: h.sys, color: h.color, encap: h.encap || 'ipsec', pref: a.pref, origin: leaf(o.cfg.system, 'system-ip'), osite: os }); } }
      const seen = {}; got.sort((x, y) => x.vpn - y.vpn || x.p - y.p || x.len - y.len || y.pref - x.pref || ip2n(x.sys) - ip2n(y.sys) || x.color.localeCompare(y.color)); for (const x of got) { const q = `${x.vpn}|${x.p}|${x.len}`; seen[q] = (seen[q] || 0) + 1; if (seen[q] <= lim) R.push({ ...x, id: ++id, label: 1001 + [10, 20, 30].indexOf(x.vpn) + 1 }); }
    }
    for (const r of R) { const s = C.bfd[e.name].filter(b => b.up && b.b.sys === r.sys && b.b.color === r.color); r.res = s.length > 0; r.tpref = s.length ? s[0].pref : 0; }
    const tab = C.rib[e.name] = {}; const lim = +(leaf((e.cfg.sdwan || {}).omp, 'ecmp-limit') || 4);
    tab[0] = [...connected(e, null).map(x => ({ ...x, code: 'C' })), ...statics(e).filter(s => connected(e, null).some(x => ip2n(s.nh) != null && net(ip2n(s.nh), x.len) === x.p)).map(s => ({ ...s, code: 'S' }))];
    for (const v of vrfs(e)) {
      const T = tab[v] = []; for (const x of connected(e, v)) T.push({ ...x, code: 'C' }); for (const s of statics(e, v)) if (s.nh === 'Null0' || T.some(x => x.code === 'C' && net(ip2n(s.nh), x.len) === x.p)) T.push({ ...s, code: 'S' });
      const G_ = {}; for (const r of R) if (String(r.vpn) === v) (G_[`${r.p}|${r.len}`] ||= []).push(r);
      for (const l of Object.values(G_)) { const ok = l.filter(r => r.res); if (!ok.length) continue; const bp = Math.max(...ok.map(r => r.pref)), a = ok.filter(r => r.pref === bp), bt = Math.max(...a.map(r => r.tpref)), b = a.filter(r => r.tpref === bt), bo = Math.min(...b.map(r => PRO[r.proto])), best = b.filter(r => PRO[r.proto] === bo), uniq = []; for (const r of best) { r.C = 1; if (!uniq.some(u => u.sys === r.sys && u.color === r.color) && uniq.length < lim) uniq.push(r); } if (T.some(x => x.p === l[0].p && x.len === l[0].len)) continue; for (const r of uniq) r.I = 1; T.push({ p: l[0].p, len: l[0].len, code: 'm', nhs: uniq }); }
      T.sort((x, y) => x.p - y.p || x.len - y.len);
    }
  }
  track(L); return C;
}

// ---------------------------------------------------------------- horodatage des états et journaux
const stamp = (t = Date.now()) => { const d = new Date(t); return `*${MON[d.getMonth()]} ${lpad(d.getDate(), 2)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`; };
function track(L) {
  const T = L.st.t, now = Date.now(), keep = {}, C = L.c, first = !L.st.booted, set = (k, f) => { keep[k] = 1; if (T[k] == null) { T[k] = first ? now - 5400000 - hash(k) % 7200000 : now; if (!first && f) f(true); } };
  const log = (rn, s) => { const e = L.st.edges[rn]; const l = `${stamp()}: ${s}`; e.log.push(l); if (e.log.length > 60) e.log.shift(); if (!L.mute && L.R[rn]) L.R[rn].out.push(l); };
  const alarm = (sev, type, dev, msg) => { if (first) return; L.st.mgr.alarms.unshift({ t: now, sev, type, dev, msg }); if (L.st.mgr.alarms.length > 60) L.st.mgr.alarms.pop(); };
  for (const e of edgesOf(L)) {
    const h = leaf(e.cfg, 'hostname') || e.name;
    for (const x of C.ctl[e.name].conns) if (x.state === 'up') set(`c|${e.name}|${x.id}|${x.color}`);
    for (const k of C.omp[e.name]) set(`o|${e.name}|${k}`, () => { log(e.name, `%Cisco-SDWAN-${h}-OMPD-3-ERRO-400002: R0/0: OMPD: vSmart peer ${CTRL[k].sys} state changed to Up`); alarm('Medium', 'OMP Site Up', e.name, `Session OMP établie avec ${k}`); });
    for (const b of C.bfd[e.name]) if (b.up) set('b|' + b.key, () => log(e.name, `%Cisco-SDWAN-${h}-FTMD-6-INFO-1400002: R0/0: FTMD: Notification: bfd-state-change severity-level:major host-name:"${h}" system-ip:${b.a.sys} local-color:${b.a.color} remote-system-ip:${b.b.sys} remote-color:${b.b.color} new-state:up`)); else set('d|' + b.key);
  }
  for (const k of Object.keys(T)) if (!keep[k] && /^[cobd]\|/.test(k)) { const [w, rn, a, b] = k.split('|'); if (w === 'o') { log(rn, `%Cisco-SDWAN-${leaf(L.st.edges[rn].cfg, 'hostname') || rn}-OMPD-3-ERRO-400002: R0/0: OMPD: vSmart peer ${(CTRL[a] || {}).sys} state changed to Init`); alarm('Critical', 'OMP Site Down', rn, `Session OMP perdue avec ${a}`); } if (w === 'b') { L.st.flap[k.slice(2)] = (L.st.flap[k.slice(2)] || 0) + 1; alarm('Major', 'BFD TLOC Down', rn, `Tunnel ${a} vers ${b} arrêté`); } delete T[k]; }
  L.st.booted = true; L.rev = (L.rev || 0) + 1;
}
const since = (L, k) => Date.now() - (L.st.t[k] || Date.now());

// ---------------------------------------------------------------- suivre un paquet
const lpm = (rib, ip) => { let b = null; for (const r of rib || []) if (net(ip, r.len) === r.p && (!b || r.len > b.len)) b = r; return b; };
function tunnelsTo(L, en, r, f) {
  const e = L.st.edges[en], C = L.c; let l = []; for (const h of r.nhs) for (const b of C.bfd[en]) if (b.up && b.b.sys === h.sys && b.b.color === h.color) l.push(b); const mx = Math.max(...l.map(b => b.b.encs[b.enc].pref), 0), k = C.omp[en][0]; let rule = null, note = 'ECMP';
  const lp = Math.max(...l.map(b => b.a.encs[b.enc].pref), 0); l = l.filter(b => b.a.encs[b.enc].pref === lp); void mx;
  if (k && f) rule = aarRule(L.st.ctl[k].cfg, +leaf(e.cfg.system, 'site-id'), f.vpn, f);
  if (rule) { const good = l.filter(b => meets(rule.sla, b)), want = good.filter(b => b.a.color === rule.color); if (want.length) { l = want; note = 'preferred'; } else if (good.length) { l = good; note = 'sla'; } else if (rule.strict) { l = []; note = 'strict'; } else if (rule.backup && l.some(b => b.a.color === rule.backup)) { l = l.filter(b => b.a.color === rule.backup); note = 'backup'; } else note = 'nosla'; }
  return { l, rule, note };
}
function path(L, from, vpn, dst, f = {}) {
  let at = from; const d = ip2n(dst), hops = [from], legs = []; const internal = edgesOf(L).some(e => connected(e, vpn).some(n => net(d, n.len) === n.p));
  for (let n = 0; n < 6; n++) {
    const r = lpm(L.c.rib[at][vpn], d); if (!r) return { ok: false, why: 'noroute', at, hops, legs }; if (r.code === 'C') return { ok: true, at, hops, legs, r }; if (r.code === 'S') return { ok: !internal && r.nh !== 'Null0', out: true, why: internal ? 'static' : null, at, hops, legs, r };
    const x = tunnelsTo(L, at, r, { ...f, vpn }); if (!x.l.length) return { ok: false, why: x.note === 'strict' ? 'strict' : 'notunnel', at, hops, legs }; const b = x.l[hash(dst + (f.app || '') + at) % x.l.length]; legs.push({ from: at, to: b.b.e, tun: x.l, use: b, rule: x.rule, note: x.note }); at = b.b.e; if (hops.includes(at)) return { ok: false, why: 'loop', at, hops, legs }; hops.push(at);
  }
  return { ok: false, why: 'ttl', at, hops, legs };
}
const both = (L, a, b, vpn, da, db, f) => { const x = path(L, a, vpn, db, f), y = path(L, b, vpn, da, f); return { ok: x.ok && y.ok, x, y }; };

// ---------------------------------------------------------------- SD-WAN Manager : certificats, modèles, politiques
const dev = (L, id) => edgesOf(L).find(e => e.name === id || e.chassis === id);
const audit = (L, msg, module = 'configuration') => { L.st.mgr.audit.unshift({ t: Date.now(), user: 'quentin', module, msg }); if (L.st.mgr.audit.length > 60) L.st.mgr.audit.pop(); };
const task = (L, name, rows) => { L.st.mgr.tasks.unshift({ id: ++L.st.mgr.tid, t: Date.now(), name, rows }); if (L.st.mgr.tasks.length > 30) L.st.mgr.tasks.pop(); return L.st.mgr.tasks[0]; };
function setValidity(L, id, v) { const k = L.st.mgr.list.find(x => x.chassis === id || x.host === id); if (!k || k.valid === v) return; k.valid = v; audit(L, `${k.chassis} : validité ${v}`, 'certificate'); L.rev++; }
function sendToControllers(L) { const p = L.st.mgr.pushed = {}; for (const k of L.st.mgr.list) p[k.chassis] = k.valid; audit(L, 'WAN Edge List envoyée aux contrôleurs', 'certificate'); compute(L); return task(L, 'Push WAN Edge List', ['sdwan-val01', 'sdwan-ctl01', 'sdwan-ctl02'].map(d => ({ dev: d, st: 'Success', msg: 'Done - Push vEdge List' }))); }
const synced = L => L.st.mgr.list.every(k => L.st.mgr.pushed[k.chassis] === k.valid);
const fill = (t, vars) => t.replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] ?? m);
const varsOf = t => [...new Set([...t.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]))];
const VAR = {
  hostname: ['Hostname', 'host'], system_ip: ['System IP', 'ip'], site_id: ['Site ID', 'n'], inet_ip: ['IPv4 Address/prefix-length (Gi1, biz-internet)', 'cidr'], inet_gw: ['Next hop (biz-internet)', 'ip'], mpls_ip: ['IPv4 Address/prefix-length (Gi2, mpls)', 'cidr'], mpls_gw: ['Next hop (mpls)', 'ip'], vpn10_ip: ['IPv4 Address/prefix-length (VPN 10)', 'cidr'], vpn20_ip: ['IPv4 Address/prefix-length (VPN 20)', 'cidr'],
};
const checkVar = (k, v) => { const ty = (VAR[k] || [])[1]; v = String(v ?? '').trim(); if (!v) return 'Champ obligatoire'; if (ty === 'ip' && ip2n(v) == null) return 'Adresse IPv4 attendue'; if (ty === 'n' && !/^\d+$/.test(v)) return 'Nombre attendu'; if (ty === 'cidr') { const m = /^(.+)\/(\d+)$/.exec(v); if (!m || ip2n(m[1]) == null || +m[2] < 8 || +m[2] > 32) return 'Format attendu : 192.0.2.1/30'; } if (ty === 'host' && !/^[A-Za-z][\w-]*$/.test(v)) return 'Nom invalide'; return null; };
const expand = t => t.replace(/ip address (\S+)\/(\d+)/g, (m, a, l) => `ip address ${a} ${n2ip(len2mask(+l))}`);
// Attache un modèle : la configuration générée remplace celle du routeur, qui passe en mode « géré par le Manager »
function attach(L, tpl, id, vars) {
  const t = L.st.mgr.templates.find(x => x.name === tpl), e = dev(L, id); if (!t || !e) return { err: 'Modèle ou équipement inconnu' }; const need = varsOf(t.text), bad = {}; for (const k of need) { const x = checkVar(k, vars[k]); if (x) bad[k] = x; } if (Object.keys(bad).length) return { bad };
  e.cfg = parse(EDGE, expand(fill(t.text, vars))); e.managed = tpl; const k = L.st.mgr.list.find(x => x.chassis === e.chassis); k.tpl = tpl; k.vars = { ...vars }; k.host = vars.hostname; audit(L, `Modèle ${tpl} attaché à ${vars.hostname}`, 'template'); compute(L);
  const up = L.c.ctl[e.name].conns.some(c => c.type === 'vmanage'); return { task: task(L, 'Push Feature Template Configuration', [{ dev: vars.hostname, st: up ? 'Success' : 'Done - Scheduled', msg: up ? 'Done - Push Feature Template Configuration' : 'Device is offline. Configuration will be pushed when the device comes online' }]) };
}
function detach(L, id) { const e = dev(L, id); if (!e || !e.managed) return; const k = L.st.mgr.list.find(x => x.chassis === e.chassis); e.managed = null; k.tpl = null; audit(L, `Modèle détaché de ${e.name}`, 'template'); L.rev++; }
// Politique centralisée du Manager → configuration envoyée aux Controllers
function compile(D) {
  const o = ['policy'], used = { site: new Set(), vpn: new Set(), app: new Set(), tloc: new Set() }, ap = {}, add = (s, l) => { (ap[s] ||= []).push(l); used.site.add(s); };
  for (const r of D.aar || []) for (const s of r.seqs) if (s.sla) { const c = (D.sla || {})[s.sla]; if (c && !o.includes(' sla-class ' + s.sla)) o.push(' sla-class ' + s.sla, ...['loss', 'latency', 'jitter'].filter(k => c[k] !== '' && c[k] != null).map(k => `  ${k} ${c[k]}`)); }
  for (const r of D.aar || []) { used.vpn.add(r.vpn); o.push(' app-route-policy ' + r.name, '  vpn-list ' + r.vpn); r.seqs.forEach((s, i) => { o.push(`   sequence ${i * 10 + 1}`, '    match'); if (s.app) { used.app.add(s.app); o.push('     app-list ' + s.app); } if (s.dscp !== '' && s.dscp != null) o.push('     dscp ' + s.dscp); o.push('    action', `     sla-class ${s.sla}${s.strict ? ' strict' : ''}${s.color ? ' preferred-color ' + s.color : ''}`); if (s.backup) o.push('     backup-sla-preferred-color ' + s.backup); }); if (r.sites) add(r.sites, 'app-route-policy ' + r.name); }
  for (const t of D.topo || []) {
    if (t.kind === 'hub') { used.site.add(t.hubs); used.vpn.add(t.vpn); o.push(' control-policy ' + t.name, '  sequence 1', '   match route', '    vpn-list ' + t.vpn, '    site-list ' + t.hubs, '   action accept', '  sequence 11', '   match tloc', '    site-list ' + t.hubs, '   action accept', '  default-action reject'); add(t.spokes, `control-policy ${t.name} out`); }
    if (t.kind === 'mesh') { used.site.add(t.sites); used.vpn.add(t.vpn); o.push(' control-policy ' + t.name, '  sequence 1', '   match route', '    vpn-list ' + t.vpn, '    site-list ' + t.sites, '   action accept', '  sequence 11', '   match tloc', '    site-list ' + t.sites, '   action accept', '  default-action reject'); add(t.sites, `control-policy ${t.name} out`); }
    if (t.kind === 'member') { used.vpn.add(t.vpn); o.push(' vpn-membership ' + t.name, '  sequence 10', '   match', '    vpn-list ' + t.vpn, '   action accept', '  default-action reject'); add(t.sites, 'vpn-membership ' + t.name); }
  }
  o.push(' lists'); const it = { site: 'site-id', vpn: 'vpn', app: 'app' }; for (const k of ['app', 'site', 'vpn']) for (const n of used[k]) if (n) o.push(`  ${k}-list ${n}`, ...(((D.lists || {})[k] || {})[n] || []).map(v => `   ${it[k]} ${v}`));
  o.push('apply-policy'); for (const [s, l] of Object.entries(ap)) o.push(' site-list ' + s, ...l.map(x => '  ' + x)); return o.join('\n');
}
function policyErrors(L, D) {
  const e = []; if (!/^[\w-]{1,127}$/.test(D.name || '')) e.push('Le nom de la politique est obligatoire (lettres, chiffres, tiret, souligné).'); if (!(D.topo || []).length && !(D.aar || []).length) e.push('Ajoute au moins une topologie ou une règle de trafic.');
  for (const t of D.topo || []) if ((t.kind === 'hub' && !t.spokes) || (t.kind !== 'hub' && !t.sites)) e.push(`« ${t.name} » n'est appliquée à aucune liste de sites.`); for (const r of D.aar || []) if (!r.sites) e.push(`« ${r.name} » n'est appliquée à aucune liste de sites.`); return e;
}
const pol = (L, n) => L.st.mgr.policies.find(p => p.name === n);
function savePolicy(L, D) { const d = { ...clone(D), lists: clone(L.st.mgr.lists), sla: clone(L.st.mgr.sla) }, i = L.st.mgr.policies.findIndex(p => p.name === d.name); if (i < 0) L.st.mgr.policies.push({ name: d.name, desc: d.desc || '', active: false, def: d, t: Date.now() }); else { Object.assign(L.st.mgr.policies[i], { def: d, desc: d.desc || '', t: Date.now() }); } audit(L, `Politique centralisée ${d.name} enregistrée`, 'policy'); L.rev++; if (i >= 0 && L.st.mgr.policies[i].active) activate(L, d.name); }
function activate(L, n) {
  const p = pol(L, n); if (!p) return { err: 'Politique inconnue' }; const cli = CTLS.filter(k => !L.st.ctl[k].managed); if (cli.length) return { err: `Impossible : ${cli.join(' et ')} n'${cli.length > 1 ? 'ont' : 'a'} pas de modèle attaché (mode CLI). La politique doit être poussée par le Manager.` };
  for (const q of L.st.mgr.policies) q.active = q === p; for (const k of CTLS) { const c = L.st.ctl[k].cfg; delete c.policy; delete c['apply-policy']; parse(CTLG, compile(p.def), c); } audit(L, `Politique ${n} activée`, 'policy'); compute(L); return { task: task(L, 'Push vSmart Policy', CTLS.map(k => ({ dev: k, st: 'Success', msg: 'Done - Push vSmart Policy' }))) };
}
function deactivate(L, n) { const p = pol(L, n); if (!p || !p.active) return; p.active = false; for (const k of CTLS) { delete L.st.ctl[k].cfg.policy; delete L.st.ctl[k].cfg['apply-policy']; } audit(L, `Politique ${n} désactivée`, 'policy'); compute(L); return { task: task(L, 'Push vSmart Policy', CTLS.map(k => ({ dev: k, st: 'Success', msg: 'Done - Policy deactivated' }))) }; }
const record = (L, k, o = {}) => { L.st.ev.push({ k, ...o }); if (L.st.ev.length > 300) L.st.ev.shift(); };

// ---------------------------------------------------------------- création, sauvegarde, restauration
const ctlText = (k, extra) => `system\n host-name ${k}\n system-ip ${CTRL[k].sys}\n site-id 1000\n organization-name "${ORG}"\n vbond ${FQDN}\nomp\n graceful-restart\n${extra || ''}`;
function createLab(lab) {
  const w = lab.world(), L = { id: lab.id, st: { edges: {}, ctl: {}, mgr: null, t: {}, flap: {}, ev: [], booted: false }, R: {}, ui: {}, rev: 0 };
  for (const [n, e] of Object.entries(w.edges)) L.st.edges[n] = { name: n, chassis: e.chassis, serial: e.serial, model: e.model || 'C8000v', token: e.token || null, rootca: e.rootca !== false, active: e.active !== false, managed: e.managed || null, links: clone(e.links), cfg: parse(EDGE, e.cfg), files: e.files || [], hop: 0, log: [] };
  for (const k of CTLS) L.st.ctl[k] = { name: k, managed: w.ctlManaged ? 'Controllers-CLI' : null, cfg: parse(CTLG, ctlText(k, (w.ctl || {})[k] ?? (w.ctl || {}).all)) };
  L.st.mgr = { list: Object.entries(w.edges).map(([n, e]) => ({ chassis: e.chassis, serial: e.serial, model: e.model || 'C8000v', host: leaf(L.st.edges[n].cfg, 'hostname') || '', valid: e.valid || 'valid', tpl: e.managed || null, vars: e.vars || {} })), pushed: {}, templates: clone(w.templates || []), lists: clone(w.lists || { site: {}, vpn: {}, app: {} }), sla: clone(w.sla || {}), policies: [], alarms: [], audit: [], tasks: [], tid: 100 };
  for (const x of w.extra || []) L.st.mgr.list.push({ valid: 'valid', host: '', tpl: null, vars: {}, ...x }); for (const k of L.st.mgr.list) { const e = Object.values(w.edges).find(x => x.chassis === k.chassis) || (w.extra || []).find(x => x.chassis === k.chassis); if (e.pushed !== null) L.st.mgr.pushed[k.chassis] = e.pushed || k.valid; }
  for (const p of w.policies || []) { L.st.mgr.policies.push({ name: p.name, desc: p.desc || '', active: false, def: clone(p), t: Date.now() - 86400000 }); if (p.active) activate(L, p.name); } L.st.mgr.tasks = []; L.st.mgr.audit = [];
  L.st.booted = false; L.st.t = {}; compute(L); for (const r of Object.keys(lab.routers || {})) L.R[r] = { out: [] }; return L;
}
const snapshot = L => JSON.stringify({ st: L.st, ui: L.ui });
function restore(lab, snap) { const o = typeof snap === 'string' ? JSON.parse(snap) : snap, L = { id: lab.id, st: o.st, ui: o.ui || {}, R: {}, rev: 0 }; L.mute = true; compute(L); L.mute = false; for (const r of Object.keys(lab.routers || {})) L.R[r] = { out: [] }; return L; }

// ---------------------------------------------------------------- aides des objectifs
const api = {
  E: (L, n) => L.st.edges[n], cfg: (L, n) => L.st.edges[n].cfg, sys: (L, n, k) => leaf(L.st.edges[n].cfg.system, k), leaf, leaves, subs,
  ctl: (L, n, type) => L.c.ctl[n].conns.filter(c => c.state === 'up' && (!type || c.type === type)).length, omp: (L, n) => L.c.omp[n].length, tl: (L, n, color) => L.c.tl[n].find(t => t.color === color),
  bfd: (L, a, b, color) => L.c.bfd[a].filter(s => s.up && s.b.e === b && (!color || s.a.color === color)).length, anyBfd: (L, a, b) => L.c.bfd[a].some(s => s.b.e === b), down: (L, a) => L.c.bfd[a].filter(s => !s.up).length,
  route: (L, n, vpn, p) => (L.c.rib[n][vpn] || []).find(r => r.code === 'm' && pfx(r.p, r.len) === p), path, both, ran: (L, r, re) => L.st.ev.some(e => e.k === 'cmd' && (!r || e.r === r) && re.test(e.c)), did: (L, k, f) => L.st.ev.some(e => e.k === k && (!f || f(e))),
  valid: (L, h) => (L.st.mgr.list.find(k => k.chassis === h || k.host === h) || {}).valid, synced, setValidity, sendToControllers, attach, savePolicy, activate, record, pol: (L, k) => L.st.ctl[k].cfg, active: L => L.st.mgr.policies.find(p => p.active), saveList: (L, k, n, v) => { L.st.mgr.lists[k][n] = v; L.rev++; }, saveSla: (L, n, v) => { L.st.mgr.sla[n] = v; L.rev++; },
};

Object.assign(NS, { ip2n, n2ip, len2mask, mask2len, net, pfx, pad, lpad, two, clone, dur, hms, hash, stamp, ORG, PRIVATE, PUBLIC, COLORS, APPS, VPNS, FQDN, CTRL, CTLS, SITES, ERR, EDGE, CTLG, normIf, abbr, lex, findCmd, put, parse, text, leaf, leaves, subs, starts, ifInfo, ifNames, statics, tlocs, vrfs, connected, isPriv, listOf, siteIn, vpnIn, applied, seqs, slaOf, meets, aarRule, compute, since, lpm, tunnelsTo, path, both, edgesOf, dev, audit, setValidity, sendToControllers, synced, varsOf, VAR, checkVar, fill, expand, attach, detach, compile, policyErrors, savePolicy, activate, deactivate, record, createLab, snapshot, restore, api });
})(typeof window !== 'undefined' ? window : globalThis);

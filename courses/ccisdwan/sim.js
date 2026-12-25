/* Uptime — cours CCIE SD-WAN (2.2.a à 2.2.d) : modèle pur, sans DOM. Espace de noms : G.CCSW.
   Repris du cours « encsdwan » et étendu. Un overlay SD-WAN calculé à partir des configurations :
   contrôle (vBond, vManage, vSmarts), transports et TLOC extension, tunnels IPsec, attributs OMP, IPv4 et IPv6 dans les VPN,
   redistribution BGP et OSPF vers des voisins du LAN (boucles comprises), agrégats, clés, templates de vManage, passerelle cloud.
   La configuration de chaque équipement est un arbre de lignes ; le terminal et la console vManage modifient les mêmes arbres.
   Ordre du fichier : outils, vocabulaire, grammaire, lecture d'un routeur, politiques, calcul, chemin d'un paquet, vManage, création d'une mission. */
(function (G) {
  'use strict';
  const NS = (G.CCSW = {});

  // ---------------------------------------------------------------- outils
  const ip2n = s => {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s ?? '').trim());
    if (!m) return null;
    const o = m.slice(1).map(Number);
    return o.some(x => x > 255) ? null : ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0;
  };
  const n2ip = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const len2mask = l => (l ? (0xffffffff << (32 - l)) >>> 0 : 0);
  const mask2len = m => {
    const n = ip2n(m);
    if (n == null) return null;
    let l = 0;
    while (l < 32 && (n >>> (31 - l)) & 1) l++;
    return len2mask(l) === n ? l : null;
  };
  const net = (ip, len) => (ip & len2mask(len)) >>> 0;
  const pfx = (p, len) => pstr({ f: typeof p === 'bigint' ? 6 : 4, p, len });
  const pad = (s, n) => String(s ?? '').padEnd(n);
  const lpad = (s, n) => String(s ?? '').padStart(n);
  const two = n => String(n).padStart(2, '0');
  const clone = o => JSON.parse(JSON.stringify(o));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // Durée au format de l'outil : 0:00:12:41 (jours:heures:minutes:secondes)
  const dur = ms => {
    const s = Math.max(0, (ms / 1000) | 0);
    return `${(s / 86400) | 0}:${two(((s % 86400) / 3600) | 0)}:${two(((s % 3600) / 60) | 0)}:${two(s % 60)}`;
  };
  const hms = ms => {
    const s = Math.max(0, (ms / 1000) | 0);
    return s < 86400 ? `${two((s / 3600) | 0)}:${two(((s % 3600) / 60) | 0)}:${two(s % 60)}` : `${(s / 86400) | 0}d${two(((s % 86400) / 3600) | 0)}h`;
  };
  const hash = s => {
    let h = 2166136261;
    for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };

  // ---------------------------------------------------------------- adresses : IPv4 en nombre, IPv6 en BigInt ; f vaut 4 ou 6
  const ip62n = s => {
    s = String(s ?? '').trim();
    if (!/^[0-9a-f:]+$/i.test(s) || !s.includes(':') || (s.match(/::/g) || []).length > 1) return null;
    const [a, b] = s.split('::').map(x => (x ? x.split(':') : [])),
      n = a.length + (b ? b.length : 0);
    if (b ? n > 7 : n !== 8) return null;
    const w = [...a, ...Array(b ? 8 - n : 0).fill('0'), ...(b || [])];
    return w.every(x => /^[0-9a-f]{1,4}$/i.test(x)) ? w.reduce((r, x) => (r << 16n) | BigInt('0x' + x), 0n) : null;
  };
  // Écriture d'IOS : majuscules, plus longue suite de zéros abrégée
  const n2ip6 = n => {
    const w = Array.from({ length: 8 }, (_, i) =>
      Number((n >> BigInt(112 - 16 * i)) & 0xffffn)
        .toString(16)
        .toUpperCase(),
    );
    let best = [0, 0];
    for (let i = 0; i < 8; i++) {
      let j = i;
      while (j < 8 && w[j] === '0') j++;
      if (j - i > best[1]) best = [i, j - i];
    }
    return best[1] > 1 ? w.slice(0, best[0]).join(':') + '::' + w.slice(best[0] + best[1]).join(':') : w.join(':');
  };
  const net6 = (n, len) => (len ? (n >> BigInt(128 - len)) << BigInt(128 - len) : 0n);
  const addr = s => (ip2n(s) != null ? { f: 4, n: ip2n(s) } : ip62n(s) != null ? { f: 6, n: ip62n(s) } : null);
  const astr = a => (a.f === 6 ? n2ip6(a.n) : n2ip(a.n));
  const netOf = (f, n, len) => (f === 6 ? net6(n, len) : net(n, len));
  // Préfixe « 10.1.0.0/16 » ou « 2001:db8:1::/48 » → { f, p, len }
  const prefix = s => {
    const m = /^(.+)\/(\d+)$/.exec(String(s ?? '').trim()),
      a = m && addr(m[1]);
    return a && +m[2] <= (a.f === 6 ? 128 : 32) ? { f: a.f, p: netOf(a.f, a.n, +m[2]), len: +m[2] } : null;
  };
  const pstr = r => (r.f === 6 ? n2ip6(r.p) : n2ip(r.p)) + '/' + r.len;
  const pkey = r => `${r.f}|${r.p}|${r.len}`;
  const covers = (r, a) => r.f === a.f && netOf(r.f, a.n, r.len) === r.p;
  const cmpP = (a, b) => a.f - b.f || (a.p < b.p ? -1 : a.p > b.p ? 1 : 0) || a.len - b.len;

  // ---------------------------------------------------------------- vocabulaire du produit
  const ORG = 'Aurora-Sport';
  const PRIVATE = ['metro-ethernet', 'mpls', 'private1', 'private2', 'private3', 'private4', 'private5', 'private6'];
  const PUBLIC = ['3g', 'biz-internet', 'blue', 'bronze', 'custom1', 'custom2', 'custom3', 'default', 'gold', 'green', 'lte', 'public-internet', 'red', 'silver'];
  const COLORS = [...PRIVATE, ...PUBLIC].sort();
  const APPS = ['cisco-phone', 'dns', 'ftp', 'http', 'ms-office-365', 'rtp-audio', 'rtp-video', 'sip', 'ssl', 'webex-media', 'youtube'];
  const VPNS = { 0: 'Transport', 10: 'BUREAUTIQUE', 20: 'CAISSES', 30: 'INVITES', 40: 'IOT', 512: 'Management' };
  const FQDN = 'vbond.aurora-sport.fr';
  const CTRL = {
    vbond01: { type: 'vbond', role: 'vBond', sys: '10.255.1.2', pub: '203.0.113.10', site: 1000 },
    vmanage01: { type: 'vmanage', role: 'vManage', sys: '10.255.1.1', pub: '203.0.113.11', site: 1000 },
    vsmart01: { type: 'vsmart', role: 'vSmart', sys: '10.255.1.11', pub: '203.0.113.12', site: 1000 },
    vsmart02: { type: 'vsmart', role: 'vSmart', sys: '10.255.1.12', pub: '203.0.113.13', site: 1000 },
  };
  const CTLS = ['vsmart01', 'vsmart02'];
  const SITES = { 100: 'Siège', 200: 'Stade', 300: 'Boutique', 310: 'Boutique Lyon', 320: 'Boutique Lille', 400: 'Entrepôt', 500: 'Cloud AWS', 1000: 'Contrôle' };
  // Codes d'erreur des connexions de contrôle, libellés de l'outil
  const ERR = {
    ACSRREJ: 'Challenge rejected by peer.',
    NOVMCFG: 'No cfg in vmanage for device.',
    BDSGVERFL: 'Board ID Signature Verify Failure.',
    NOZTPEN: 'No/Bad chassis-number entry in ZTP.',
    BIDNTPR: 'Board ID not Initialized.',
    OPERDOWN: 'Interface went oper down.',
    BIDNTVRFD: 'Peer Board ID Cert not verified.',
    ORPTMO: "Server's peer timed out.",
    CERTEXPRD: 'Certificate Expired',
    RMGSPR: 'Remove Global saved peer.',
    CRTREJSER: 'Challenge response rejected by peer.',
    RXTRDWN: 'Received Teardown.',
    CRTVERFL: 'Fail to verify Peer Certificate.',
    RDSIGFBD: 'Read Signature from Board ID failed.',
    CTORGNMMIS: 'Certificate Org name mismatch.',
    SERNTPRES: 'Serial Number not present.',
    DCONFAIL: 'DTLS connection failure.',
    SSLNFAIL: 'Failure to create new SSL context.',
    DEVALC: 'Device memory Alloc failures.',
    STNMODETD: 'Teardown extra vBond in STUN server mode.',
    DHSTMO: 'DTLS HandShake Timeout.',
    SYSIPCHNG: 'System-IP changed.',
    DISCVBD: 'Disconnect vBond after register reply.',
    SYSPRCH: 'System property changed',
    DISTLOC: 'TLOC Disabled.',
    TMRALC: 'Timer Object Memory Failure.',
    DUPCLHELO: 'Recd a Dup Client Hello, Reset Gl Peer.',
    TUNALC: 'Tunnel Object Memory Failure.',
    DUPSER: 'Duplicate Serial Number.',
    TXCHTOBD: 'Failed to send challenge to BoardID.',
    DUPSYSIPDEL: 'Duplicate System IP.',
    UNMSGBDRG: 'Unknown Message type or Bad Register msg.',
    HAFAIL: 'SSL Handshake failure.',
    UNAUTHEL: 'Recd Hello from Unauthenticated peer.',
    IP_TOS: 'Socket Options failure.',
    VBDEST: 'vDaemon process terminated.',
    LISFD: 'Listener Socket FD Error.',
    VECRTREV: 'vEdge Certification revoked.',
    MGRTBLCKD: 'Migration blocked. Wait for local TMO.',
    VSCRTREV: 'vSmart Certificate revoked.',
    MEMALCFL: 'Memory Allocation Failure.',
    VB_TMO: 'Peer vBond Timed out.',
    NOACTVB: 'No Active vBond found to connect.',
    VM_TMO: 'Peer vManage Timed out.',
    NOERR: 'No Error.',
    VP_TMO: 'Peer vEdge Timed out.',
    NOSLPRCRT: "Unable to get peer's certificate.",
    VS_TMO: 'Peer vSmart Timed out.',
  };

  // ---------------------------------------------------------------- grammaire de configuration
  // [mots, arguments, { sub: mode ouvert, multi: plusieurs lignes possibles, key: nombre d'arguments qui identifient la ligne,
  //   def: valeurs actives d'office (leur « no » se conserve), h: aide }]
  // Types d'arguments : W mot, S ligne, IP, MASK, NH, I6 adresse/longueur IPv6, AD adresse v4 ou v6, PX préfixe v4 ou v6, IF, C color, N:a-b, E:x|y, K:mot:type facultatif
  const g = (w, a = '', o = {}) => ({ w: w.split(' '), a: a ? a.split(' ') : [], ...o });
  const SVC_ON = ['dhcp', 'dns', 'https', 'icmp']; // services ouverts d'office sur une interface de tunnel
  const BGPN = 'AD E:remote-as|activate|send-community|next-hop-self|ebgp-multihop|soft-reconfiguration|description|shutdown W?';
  const EDGE = {
    conf: [
      g('hostname', 'W', { h: "Set system's network name" }),
      g('system', '', { sub: 'sys', h: 'System parameters (system-ip, site-id, organization-name, vbond)' }),
      g('vrf definition', 'W', { sub: 'vrf', multi: 1, h: 'VRF definition (service VPN)' }),
      g('interface', 'IF', { sub: 'if', multi: 1, h: 'Select an interface to configure' }),
      g('router bgp', 'N:1-4294967295', { sub: 'bgp', multi: 1, h: 'BGP process' }),
      g('router ospf', 'N:1-65535 K:vrf:W', { sub: 'ospf', multi: 1, h: 'OSPF process [vrf N]' }),
      g('ip name-server', 'IP', { multi: 1, h: 'Specify address of name server to use' }),
      g('ip host', 'W IP', { key: 1, h: 'Add an entry to the ip hostname table' }),
      g('ip nat inside source list', 'W K:interface:IF E:overload?', { multi: 1, h: 'Dynamic NAT (PAT) on an interface' }),
      g('ip route vrf', 'W IP MASK NH', { multi: 1, h: 'Static route in a VRF' }),
      g('ip route', 'IP MASK NH', { multi: 1, h: 'Establish static routes' }),
      g('ipv6 route vrf', 'W PX NH6', { multi: 1, h: 'IPv6 static route in a VRF' }),
      g('ntp server', 'IP', { multi: 1, h: 'Configure NTP server' }),
      g('sdwan', '', { sub: 'sdwan', h: 'SD-WAN interfaces and OMP' }),
      g('security', '', { sub: 'sec', h: 'Security parameters of the data plane' }),
      g('bfd color', 'C', { sub: 'bfdc', multi: 1, h: 'BFD timers per color' }),
      g('bfd app-route multiplier', 'N:1-6', { h: 'App-route multiplier' }),
      g('bfd app-route poll-interval', 'N:1-4294967295', { h: 'App-route poll interval (msec)' }),
    ],
    sys: [
      g('system-ip', 'IP', { h: 'Persistent system IP address of the device' }),
      g('site-id', 'N:1-4294967295', { h: 'Site identifier' }),
      g('organization-name', 'S', { h: 'Organization name (identical everywhere, case-sensitive)' }),
      g('vbond', 'W K:port:N', { h: 'IP address or DNS name of the vBond' }),
      g('description', 'S', { h: 'Description' }),
      g('location', 'S', { h: 'Location' }),
      g('overlay-id', 'N:1-4294967295', { h: 'Overlay ID' }),
      g('port-offset', 'N:0-19', { h: 'Offset of the base port (12346)' }),
      g('admin-tech-on-failure', '', { h: 'Collect admin-tech before reboot' }),
    ],
    if: [
      g('description', 'S', { h: 'Interface specific description' }),
      g('encapsulation dot1Q', 'N:1-4094', { h: 'IEEE 802.1Q VLAN of the sub-interface' }),
      g('vrf forwarding', 'W', { h: 'Bind the interface to a VRF' }),
      g('ip address dhcp', '', { h: 'IP address negotiated via DHCP', alt: 'ip address' }),
      g('ip address', 'IP MASK', { h: 'Interface IP address', alt: 'ip address dhcp' }),
      g('ipv6 address', 'I6', { h: 'Interface IPv6 address' }),
      g('ip unnumbered', 'IF', { h: 'Enable IP processing without an explicit address' }),
      g('ip nat outside', '', { h: 'Outside interface for address translation' }),
      g('ip ospf', 'N:1-65535 K:area:N', { h: 'OSPF process and area on this interface' }),
      g('tunnel source', 'IF', { h: 'Source of tunnel packets' }),
      g('tunnel mode sdwan', '', { h: 'SD-WAN tunnel mode' }),
      g('cts manual', '', { sub: 'cts', h: 'Cisco TrustSec, manual mode' }),
      g('mtu', 'N:576-9216', { h: 'Interface MTU' }),
      g('negotiation auto', '', { h: 'Enable link autonegotiation' }),
      g('shutdown', '', { h: 'Shutdown the selected interface' }),
    ],
    cts: [g('policy static sgt', 'N:2-65519 E:trusted?', { h: 'Peer SGT, trusted or not' }), g('propagate sgt', '', { h: 'Propagate the SGT' })],
    vrf: [
      g('description', 'S', { h: 'VRF description' }),
      g('rd', 'W', { h: 'Route distinguisher' }),
      g('address-family ipv4', '', { sub: 'af', h: 'IPv4 address family' }),
      g('address-family ipv6', '', { sub: 'af', h: 'IPv6 address family' }),
    ],
    af: [],
    bgp: [
      g('bgp log-neighbor-changes', '', { h: 'Log neighbor up/down' }),
      g('bgp router-id', 'IP', { h: 'Router ID' }),
      g('neighbor', BGPN, { key: 2, h: 'Neighbor in the global table (VPN 0)' }),
      g('network', 'IP K:mask:MASK', { multi: 1, h: 'Network to announce' }),
      g('address-family ipv4 vrf', 'W', { sub: 'bgpaf', multi: 1, h: 'IPv4 in a service VPN' }),
      g('address-family ipv6 vrf', 'W', { sub: 'bgpaf', multi: 1, h: 'IPv6 in a service VPN' }),
      g('address-family ipv4', 'E:unicast?', { sub: 'bgpaf', h: 'IPv4 in the global table' }),
    ],
    bgpaf: [
      g('redistribute', 'E:omp|connected|static|ospf W?', { key: 1, multi: 1, h: 'Redistribute into BGP' }),
      g('propagate-aspath', '', { h: 'Carry the AS path of the overlay into BGP' }),
      g('propagate-community', '', { h: 'Carry the communities of the overlay' }),
      g('neighbor', BGPN, { key: 2, h: 'Neighbor of this address family' }),
      g('network', 'IP K:mask:MASK', { multi: 1, h: 'Network to announce' }),
      g('distance bgp', 'N:1-255 N:1-255 N:1-255', { h: 'External, internal and local distances' }),
    ],
    ospf: [
      g('router-id', 'IP', { h: 'Router ID' }),
      g('network', 'IP IP K:area:N', { multi: 1, h: 'Interfaces that run OSPF' }),
      g('redistribute', 'E:omp|connected|static|bgp E:subnets?', { key: 1, multi: 1, h: 'Redistribute into OSPF' }),
      g('passive-interface', 'IF', { multi: 1, h: 'No hello on this interface' }),
      g('auto-cost reference-bandwidth', 'N:1-4294967', { h: 'Reference bandwidth (Mbit/s)' }),
    ],
    sdwan: [g('interface', 'IF', { sub: 'sdif', multi: 1, h: 'WAN interface that joins the overlay' }), g('omp', '', { sub: 'omp', h: 'Overlay Management Protocol' })],
    sdif: [
      g('tunnel-interface', '', { sub: 'tint', h: 'TLOC parameters' }),
      g('tloc-extension', 'IF', { h: 'Extend this local WAN interface to the other router of the site' }),
    ],
    tint: [
      g('encapsulation', 'E:ipsec|gre K:preference:N K:weight:N', { key: 1, h: 'Tunnel encapsulation, preference and weight' }),
      g('color', 'C E:restrict?', { h: 'TLOC color' }),
      g('group', 'N:0-4294967295', { h: 'Tunnel group: tunnels only towards the same group, or no group' }),
      g('carrier', 'W', { h: 'Carrier name' }),
      g('max-control-connections', 'N:0-100', { h: 'Maximum number of vSmarts on this TLOC' }),
      g('vmanage-connection-preference', 'N:0-8', { h: 'Preference for the vManage connection (0: never)' }),
      g('hello-interval', 'N:100-600000', { h: 'Control hello interval (msec)' }),
      g('hello-tolerance', 'N:12-6000', { h: 'Control hello tolerance (sec)' }),
      g('allow-service', 'E:all|bgp|dhcp|dns|https|icmp|netconf|ntp|ospf|snmp|sshd|stun', { multi: 1, def: SVC_ON, h: 'Service allowed on the WAN interface' }),
      g('port-hop', '', { h: 'Enable port hopping' }),
      g('low-bandwidth-link', '', { h: 'Synchronize hellos on a cellular link' }),
      g('last-resort-circuit', '', { h: 'Use only when every other TLOC is down' }),
      g('vbond-as-stun-server', '', { h: 'Learn public address from the vBond only' }),
      g('nat-refresh-interval', 'N:1-60', { h: 'NAT refresh interval (sec)' }),
    ],
    omp: [
      g('shutdown', '', { h: 'Disable OMP' }),
      g('send-path-limit', 'N:1-32', { h: 'Number of paths advertised per prefix' }),
      g('ecmp-limit', 'N:1-16', { h: 'Number of equal-cost paths installed' }),
      g('graceful-restart', '', { h: 'Enable graceful restart' }),
      g('overlay-as', 'N:1-4294967295', { h: 'AS number of the overlay, seen by BGP' }),
      g('timers', '', { sub: 'tmr', h: 'OMP timers' }),
      g('address-family ipv4 vrf', 'N:1-65530', { sub: 'oaf', multi: 1, h: 'Advertisement for one VPN, IPv4' }),
      g('address-family ipv6 vrf', 'N:1-65530', { sub: 'oaf', multi: 1, h: 'Advertisement for one VPN, IPv6' }),
      g('address-family ipv4', '', { sub: 'oaf', h: 'Advertisement for every VPN, IPv4' }),
      g('address-family ipv6', '', { sub: 'oaf', h: 'Advertisement for every VPN, IPv6' }),
    ],
    tmr: [
      g('holdtime', 'N:0-65535', { h: 'Hold time (sec)' }),
      g('advertisement-interval', 'N:0-65535', { h: 'Interval between OMP updates (sec)' }),
      g('graceful-restart-timer', 'N:1-604800', { h: 'How long the PEER keeps our routes (sec)' }),
      g('eor-timer', 'N:1-3600', { h: 'End-of-RIB timer (sec)' }),
    ],
    oaf: [
      g('advertise aggregate', 'PX E:aggregate-only?', { key: 1, multi: 1, h: 'Advertise an aggregate, alone or with its components' }),
      g('advertise network', 'PX', { multi: 1, h: 'Advertise one route of the VRF' }),
      g('advertise', 'E:bgp|connected|eigrp|isis|ospf|static E:external?', { key: 1, multi: 1, h: 'Redistribute this protocol into OMP' }),
    ],
    sec: [g('ipsec', '', { sub: 'ips', h: 'IPsec parameters of the SD-WAN tunnels' })],
    ips: [
      g('rekey', 'N:10-1209600', { h: 'Life of a data key (sec)' }),
      g('replay-window', 'E:64|128|256|512|1024|2048|4096|8192', { h: 'Anti-replay window (packets)' }),
      g('integrity-type', 'E:esp|ip-udp-esp|ip-udp-esp-no-id|none', { multi: 1, h: 'Accepted integrity check' }),
      g('pairwise-keying', '', { h: 'One key per pair of routers' }),
    ],
    bfdc: [
      g('hello-interval', 'N:100-300000', { h: 'BFD hello interval (msec)' }),
      g('multiplier', 'N:1-60', { h: 'BFD detect multiplier' }),
      g('pmtu-discovery', '', { def: [''], h: 'Path MTU discovery' }),
    ],
  };
  const CTLG = {
    conf: [
      g('system', '', { sub: 'sys', h: 'Configure System' }),
      g('omp', '', { sub: 'omp', h: 'OMP information' }),
      g('policy', '', { sub: 'pol', h: 'Configure policy' }),
      g('apply-policy', '', { sub: 'app', h: 'Apply network policy' }),
    ],
    sys: [
      g('host-name', 'W', { h: 'Set the hostname' }),
      g('system-ip', 'IP', { h: 'Set the system IP address' }),
      g('site-id', 'N:1-4294967295', { h: 'Set the site ID' }),
      g('organization-name', 'S', { h: 'Set the organization name' }),
      g('vbond', 'W', { h: 'vBond address' }),
    ],
    omp: [
      g('shutdown', '', { h: 'Disable OMP' }),
      g('send-path-limit', 'N:1-32', { h: 'Paths advertised per prefix' }),
      g('send-backup-paths', '', { h: 'Advertise backup routes to vEdges' }),
      g('graceful-restart', '', { h: 'Graceful restart' }),
      g('timers', '', { sub: 'tmr', h: 'OMP timers' }),
    ],
    tmr: EDGE.tmr,
    pol: [
      g('lists', '', { sub: 'lists', h: 'Lists of interest' }),
      g('sla-class', 'W', { sub: 'sla', multi: 1, h: 'SLA class' }),
      g('control-policy', 'W', { sub: 'cp', multi: 1, h: 'Control policy (OMP routes and TLOCs)' }),
      g('vpn-membership', 'W', { sub: 'vm', multi: 1, h: 'VPN membership policy' }),
      g('app-route-policy', 'W', { sub: 'arp', multi: 1, h: 'Application-aware routing policy' }),
    ],
    lists: [
      g('site-list', 'W', { sub: 'l_site', multi: 1, h: 'List of sites' }),
      g('vpn-list', 'W', { sub: 'l_vpn', multi: 1, h: 'List of VPNs' }),
      g('tloc-list', 'W', { sub: 'l_tloc', multi: 1, h: 'List of TLOCs' }),
      g('color-list', 'W', { sub: 'l_col', multi: 1, h: 'List of colors' }),
      g('prefix-list', 'W', { sub: 'l_pfx', multi: 1, h: 'List of prefixes' }),
      g('app-list', 'W', { sub: 'l_app', multi: 1, h: 'List of applications' }),
    ],
    l_site: [g('site-id', 'R', { multi: 1, h: 'Site ID or range' })],
    l_vpn: [g('vpn', 'R', { multi: 1, h: 'VPN or range' })],
    l_tloc: [g('tloc', 'IP Q:color:C Q:encap:W K:preference:N', { multi: 1, h: 'TLOC' })],
    l_col: [g('color', 'C', { multi: 1, h: 'Color' })],
    l_pfx: [g('ip-prefix', 'P K:le:N', { multi: 1, h: 'Prefix' })],
    l_app: [g('app', 'A', { multi: 1, h: 'Application' })],
    sla: [g('loss', 'N:0-100', { h: 'Loss percentage' }), g('latency', 'N:1-1000', { h: 'Latency (msec)' }), g('jitter', 'N:1-1000', { h: 'Jitter (msec)' })],
    cp: [g('sequence', 'N:0-65530', { sub: 'cps', multi: 1, h: 'Sequence' }), g('default-action', 'E:accept|reject', { h: 'Default action' })],
    cps: [
      g('match route', '', { sub: 'mat', h: 'Match OMP routes' }),
      g('match tloc', '', { sub: 'mat', h: 'Match TLOCs' }),
      g('action accept', '', { sub: 'act', alt: 'action reject', h: 'Accept' }),
      g('action reject', '', { alt: 'action accept', h: 'Reject' }),
    ],
    mat: ['site-list', 'vpn-list', 'prefix-list', 'color-list', 'tloc-list'].map(k => g(k, 'W', { h: 'Match ' + k })),
    act: [g('set', '', { sub: 'set', h: 'Set attributes' })],
    set: [g('tloc-list', 'W', { h: 'Replace the next-hop TLOCs' }), g('preference', 'N:0-4294967295', { h: 'OMP route or TLOC preference' })],
    vm: [g('sequence', 'N:0-65530', { sub: 'vms', multi: 1, h: 'Sequence' }), g('default-action', 'E:accept|reject', { h: 'Default action' })],
    vms: [g('match', '', { sub: 'vmm', h: 'Match' }), g('action', 'E:accept|reject', { h: 'Action' })],
    vmm: [g('vpn-list', 'W', { h: 'VPN list' })],
    arp: [g('vpn-list', 'W', { sub: 'avl', multi: 1, h: 'VPN list' })],
    avl: [g('sequence', 'N:0-65530', { sub: 'avs', multi: 1, h: 'Sequence' }), g('default-action sla-class', 'W', { h: 'Default SLA class' })],
    avs: [g('match', '', { sub: 'avm', h: 'Match' }), g('action', '', { sub: 'ava', h: 'Action' })],
    avm: [g('app-list', 'W', { h: 'Application list' }), g('dscp', 'N:0-63', { h: 'DSCP' })],
    ava: [
      g('count', 'W', { h: 'Counter' }),
      g('log', '', { h: 'Log' }),
      g('sla-class', 'W E:strict? K:preferred-color:C', { h: 'SLA class' }),
      g('backup-sla-preferred-color', 'C', { h: 'Color used when no tunnel meets the SLA' }),
    ],
    app: [g('site-list', 'W', { sub: 'aps', multi: 1, h: 'Site list' })],
    aps: [
      g('control-policy', 'W E:in|out', { key: 1, h: 'Control policy and direction, seen from the vSmart' }),
      g('app-route-policy', 'W', { h: 'Application-aware routing policy' }),
      g('vpn-membership', 'W', { h: 'VPN membership' }),
    ],
  };
  const IFT = [
    ['gigabitethernet', 'GigabitEthernet', 1],
    ['tunnel', 'Tunnel', 2],
    ['loopback', 'Loopback', 2],
  ];
  const normIf = s => {
    const m = /^([a-z-]+)\s*(\d[\d/.]*)$/i.exec(String(s ?? ''));
    if (!m) return null;
    const t = IFT.find(([k, , n]) => m[1].length >= n && k.startsWith(m[1].toLowerCase()));
    return t ? t[1] + m[2] : null;
  };
  const abbr = (tok, list) => {
    const t = tok.toLowerCase(),
      ex = list.find(x => x === t);
    if (ex) return ex;
    const l = list.filter(x => x.startsWith(t));
    return l.length === 1 ? l[0] : null;
  };

  // Lecture des arguments : renvoie { text, used } ou { bad: indice, why }
  function readArgs(spec, toks) {
    const o = [];
    let i = 0;
    for (const s of spec) {
      const opt = s.endsWith('?'),
        k = opt ? s.slice(0, -1) : s,
        t = toks[i],
        num = (v, r) => {
          if (!/^\d+$/.test(v)) return false;
          const [a, b] = (r || '0-4294967295').split('-').map(Number);
          return +v >= a && +v <= b;
        };
      if (k[0] === 'K' || k[0] === 'Q') {
        const [q, w, ty] = k.split(':');
        if (t == null || !(t.length > 1 && w.startsWith(t.toLowerCase()))) {
          if (q === 'Q') return t == null ? { bad: i, why: 'inc' } : { bad: i };
          continue;
        }
        const v = toks[i + 1];
        if (v == null) return { bad: i + 1, why: 'inc' };
        const ok = ty === 'N' ? num(v) : ty === 'C' ? abbr(v, COLORS) : ty === 'IF' ? normIf(v) : ty === 'MASK' ? mask2len(v) != null && v : v;
        if (!ok) return { bad: i + 1, val: v };
        o.push(w, ty === 'C' || ty === 'IF' ? ok : v);
        i += 2;
        continue;
      }
      if (t == null) {
        if (opt) continue;
        return { bad: i, why: 'inc' };
      }
      if (k === 'S') {
        const v = toks.slice(i).join(' ').replace(/^"|"$/g, '');
        o.push(`"${v}"`);
        i = toks.length;
      } else if (k === 'W') {
        o.push(t.replace(/^"|"$/g, ''));
        i++;
      } else if (k === 'IP') {
        if (ip2n(t) == null) return { bad: i, val: t };
        o.push(n2ip(ip2n(t)));
        i++;
      } else if (k === 'MASK') {
        if (mask2len(t) == null) return { bad: i, val: t };
        o.push(t);
        i++;
      } else if (k === 'NH') {
        if (/^null0?$/i.test(t)) o.push('Null0');
        else if (ip2n(t) == null) return { bad: i, val: t };
        else o.push(t);
        i++;
      } else if (k === 'NH6') {
        const a = addr(t);
        if (!a || a.f !== 6) return { bad: i, val: t };
        o.push(astr(a));
        i++;
      } else if (k === 'AD') {
        const a = addr(t);
        if (!a) return { bad: i, val: t };
        o.push(astr(a));
        i++;
      } else if (k === 'I6') {
        const p = prefix(t);
        if (!p || p.f !== 6) return { bad: i, val: t };
        o.push(astr(addr(t.split('/')[0])) + '/' + p.len);
        i++;
      } else if (k === 'PX') {
        if (!prefix(t)) return { bad: i, val: t };
        o.push(pstr(prefix(t)));
        i++;
      } else if (k === 'P') {
        const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(t);
        if (!m || ip2n(m[1]) == null || +m[2] > 32) return { bad: i, val: t };
        o.push(pfx(net(ip2n(m[1]), +m[2]), +m[2]));
        i++;
      } else if (k === 'R') {
        if (!/^\d+(-\d+)?$/.test(t)) return { bad: i, val: t };
        o.push(t);
        i++;
      } else if (k === 'C') {
        const c = abbr(t, COLORS);
        if (!c) return { bad: i, val: t };
        o.push(c);
        i++;
      } else if (k === 'A') {
        const c = abbr(t, APPS);
        if (!c) return { bad: i, val: t };
        o.push(c);
        i++;
      } else if (k === 'IF') {
        let n = normIf(t),
          u = 1;
        if (!n && toks[i + 1]) {
          n = normIf(t + toks[i + 1]);
          u = 2;
        }
        if (!n) return { bad: i, val: t };
        o.push(n);
        i += u;
      } else if (k[0] === 'N') {
        if (!num(t, k.slice(2))) return { bad: i, val: t };
        o.push(String(+t));
        i++;
      } else if (k[0] === 'E') {
        const v = abbr(t, k.slice(2).split('|'));
        if (!v) {
          if (opt) continue;
          return { bad: i, val: t };
        }
        o.push(v);
        i++;
      }
    }
    return { a: o, used: i };
  }
  // Cherche la commande de configuration la plus longue qui correspond aux mots tapés (abréviations admises)
  function findCmd(list, toks) {
    let best = null,
      far = 0,
      inc = false;
    for (const c of list) {
      let i = 0;
      while (i < c.w.length && i < toks.length && c.w[i].toLowerCase().startsWith(toks[i].toLowerCase())) i++;
      if (i > far) far = i;
      if (i === c.w.length) {
        const exact = c.w.every((w, j) => w.toLowerCase() === toks[j].toLowerCase());
        if (!best || c.w.length > best.c.w.length || (exact && !best.exact && c.w.length === best.c.w.length)) best = { c, exact };
      } else if (i === toks.length) inc = true;
    }
    if (best) {
      const amb = !best.exact && list.filter(c => c !== best.c && c.w.length === best.c.w.length && c.w.every((w, j) => w.startsWith(toks[j].toLowerCase())));
      if (amb && amb.length && !toks.slice(0, best.c.w.length).every((t, j) => best.c.w[j] === t.toLowerCase())) return { err: 'amb' };
      return { c: best.c };
    }
    return { err: inc ? 'inc' : 'inv', pos: far };
  }
  const lineOf = (c, a) => [...c.w, ...a].join(' ');
  const starts = (line, head) => line === head || line.startsWith(head + ' ');
  // Applique une ligne dans un nœud ; renvoie { node, mode } si un bloc s'ouvre, ou { err, pos }
  function put(gram, mode, node, toks, neg) {
    const f = findCmd(gram[mode] || [], toks);
    if (f.err) return f;
    const c = f.c,
      rest = toks.slice(c.w.length),
      r = readArgs(c.a, rest),
      head = c.w.join(' ');
    const dead = c.def && c.def.includes((r.a || []).join(' ')) ? 'no ' + lineOf(c, r.a || []) : null;
    if (!neg && dead) delete node[dead];
    if (neg) {
      if (dead) node[dead] = 0;
      if (rest.length && r.a && c.sub && r.used < rest.length) {
        const k = lineOf(c, r.a);
        return node[k] ? put(gram, c.sub, node[k], rest.slice(r.used), true) : {};
      }
      const full = r.a ? lineOf(c, r.a) : head,
        part = rest.length ? [...c.w, ...rest].join(' ') : head;
      for (const k of Object.keys(node))
        if (k === full || (!r.a && starts(k, part)) || (!rest.length && starts(k, head)) || (c.key && r.a && starts(k, lineOf(c, r.a.slice(0, c.key))))) delete node[k];
      return {};
    }
    if (r.bad != null) return r.why === 'inc' ? { err: 'inc' } : { err: 'val', pos: c.w.length + r.bad, val: r.val ?? rest[r.bad] };
    const line = lineOf(c, r.a),
      more = rest.slice(r.used);
    if (more.length && !c.sub) return { err: 'inv', pos: c.w.length + r.used };
    if (!c.multi || c.key) {
      const h = c.key ? lineOf(c, r.a.slice(0, c.key)) : head;
      for (const k of Object.keys(node))
        if (k !== line && starts(k, h) && !(gram[mode] || []).some(x => x !== c && x.w.length > c.w.length && starts(k, x.w.join(' ')))) delete node[k];
    }
    if (c.alt) for (const k of Object.keys(node)) if (starts(k, c.alt) && k !== line && (c.w.join(' ') !== 'ip address' || k === 'ip address dhcp')) delete node[k];
    if (c.sub) {
      node[line] = node[line] || {};
      if (more.length) {
        const x = put(gram, c.sub, node[line], more, false);
        if (x.pos != null) x.pos += c.w.length + r.used;
        return x.err ? x : x.mode ? { ...x, up: [{ mode: c.sub, node: node[line], line }, ...(x.up || [])] } : {};
      }
      return { node: node[line], mode: c.sub, line };
    }
    node[line] = 0;
    return {};
  }
  const lex = s => String(s).match(/"[^"]*"?|\S+/g) || [];
  // Texte indenté (un espace par niveau) → arbre
  function parse(gram, text, tree = {}) {
    const st = [{ mode: 'conf', node: tree }];
    for (const raw of String(text || '').split('\n')) {
      if (!raw.trim() || raw.trim() === '!') continue;
      const d = /^ */.exec(raw)[0].length;
      let t = lex(raw),
        neg = false;
      if (t[0] === 'no') {
        neg = true;
        t = t.slice(1);
      }
      const c = st[Math.min(d, st.length - 1)];
      const r = put(gram, c.mode, c.node, t, neg);
      if (r.err) throw new Error('config : ' + raw.trim() + ' (' + r.err + ')');
      st.length = Math.min(d, st.length - 1) + 1;
      if (r.mode) st.push({ mode: r.mode, node: r.node });
    }
    return tree;
  }
  // Arbre → texte, dans l'ordre de la grammaire
  function text(gram, node, mode = 'conf', d = 0) {
    const o = [],
      L = gram[mode] || [],
      idx = q => {
        const k = q.replace(/^no /, '');
        let b = -1,
          n = 0;
        L.forEach((c, i) => {
          const h = c.w.join(' ');
          if (starts(k, h) && c.w.length > n) {
            b = i;
            n = c.w.length;
          }
        });
        return b;
      };
    for (const k of Object.keys(node)
      .map((k, i) => ({ k, g: idx(k), i }))
      .sort((a, b) => a.g - b.g || a.i - b.i)) {
      o.push(' '.repeat(d) + (/^(description|location) /.test(k.k) ? k.k.replace(/"/g, '') : k.k));
      if (node[k.k]) {
        const s = L[k.g] && L[k.g].sub;
        if (s === 'if' && !node[k.k].hasOwnProperty('shutdown')) o.push(' '.repeat(d + 1) + 'no shutdown');
        o.push(...text(gram, node[k.k], s, d + 1));
        o.push(' '.repeat(d) + (d ? 'exit' : '!'));
      }
    }
    return o;
  }
  const leaf = (n, w) => {
    if (!n) return null;
    for (const k of Object.keys(n)) if (starts(k, w)) return k.slice(w.length + 1).replace(/^"|"$/g, '');
    return null;
  };
  const subs = (n, w) =>
    n
      ? Object.keys(n)
          .filter(k => n[k] && starts(k, w))
          .map(k => [k.slice(w.length + 1), n[k]])
      : [];
  const leaves = (n, w) =>
    n
      ? Object.keys(n)
          .filter(k => starts(k, w))
          .map(k => k.slice(w.length + 1))
      : [];

  // ---------------------------------------------------------------- lecture d'un WAN Edge
  // links[interface] : { net: 'inet' | 'mpls' | 'lte', gw, nat, pub, block, perf, pe: { as, peer } } pour un lien opérateur,
  //                    { peer: { e, ifn } } pour un câble vers l'autre routeur du site (TLOC extension), { lan: 1 } côté utilisateurs
  const linkOf = (e, ifn) => (e.links || {})[ifn.split('.')[0]] || null;
  const has = (n, k) => !!n && Object.prototype.hasOwnProperty.call(n, k);
  function ifInfo(e, name) {
    const n = e.cfg['interface ' + name],
      l = name && linkOf(e, name);
    if (!n) return null;
    let ip = null,
      len = null,
      a = leaf(n, 'ip address'),
      dhcp = a === 'dhcp';
    if (dhcp && l && l.dhcp) {
      ip = ip2n(l.dhcp.ip);
      len = l.dhcp.len;
    } else if (a && !dhcp) {
      const [x, m] = a.split(' ');
      ip = ip2n(x);
      len = mask2len(m);
    }
    const un = leaf(n, 'ip unnumbered'),
      v6 = (leaf(n, 'ipv6 address') || '').split('/');
    if (un) {
      const u = ifInfo(e, un);
      if (u) {
        ip = u.ip;
        len = u.len;
      }
    }
    const sub = name.includes('.'),
      parent = sub && ifInfo(e, name.split('.')[0]),
      adm = !has(n, 'shutdown'),
      vlan = +leaf(n, 'encapsulation dot1Q') || null,
      phys = /^GigabitEthernet/.test(name)
        ? !!l && !l.down && (!sub || (!!vlan && (!parent || parent.adm)))
        : /^Tunnel/.test(name)
          ? !!(ifInfo(e, leaf(n, 'tunnel source') || '-') || {}).up
          : true;
    return {
      name,
      n,
      ip,
      len,
      ip6: v6[1] ? ip62n(v6[0]) : null,
      len6: +v6[1] || null,
      adm,
      up: adm && phys,
      dhcp,
      vrf: leaf(n, 'vrf forwarding'),
      desc: leaf(n, 'description'),
      un,
      sub,
      vlan,
    };
  }
  const ifNames = e =>
    Object.keys(e.cfg)
      .filter(k => k.startsWith('interface '))
      .map(k => k.slice(10));
  const ifs = e => ifNames(e).map(n => ifInfo(e, n));
  const vrfs = e =>
    subs(e.cfg, 'vrf definition')
      .map(([k]) => k)
      .filter(k => /^\d+$/.test(k) && +k !== 512);
  const afOn = (e, v, f) => !v || has(e.cfg['vrf definition ' + v], 'address-family ipv' + f);
  const statics = (e, vrf, f = 4) =>
    f === 6
      ? leaves(e.cfg, 'ipv6 route vrf ' + vrf).map(r => ({ ...prefix(r.split(' ')[0]), nh: r.split(' ')[1] }))
      : (vrf ? leaves(e.cfg, 'ip route vrf ' + vrf) : leaves(e.cfg, 'ip route').filter(r => !r.startsWith('vrf '))).map(r => {
          const [p, m, nh] = r.split(' ');
          return { f: 4, p: ip2n(p), len: mask2len(m), nh };
        });
  // Réseaux connectés d'une VPN (vpn vide : table globale), pour une famille d'adresses
  const connected = (e, vpn, f = 4) =>
    ifs(e)
      .filter(i => (vpn ? i.vrf === String(vpn) : !i.vrf) && i.up && (f === 6 ? i.ip6 : i.ip) != null && !i.un && afOn(e, i.vrf, f))
      .map(i => (f === 6 ? { f, p: net6(i.ip6, i.len6), len: i.len6, ifn: i.name, ip: i.ip6 } : { f, p: net(i.ip, i.len), len: i.len, ifn: i.name, ip: i.ip }));
  const allows = (t, svc) => has(t, 'allow-service all') || has(t, 'allow-service ' + svc) || (SVC_ON.includes(svc) && !has(t, 'no allow-service ' + svc));

  // ---------------------------------------------------------------- BGP et OSPF côté transport et côté LAN
  const bgpAs = e => +((subs(e.cfg, 'router bgp')[0] || [])[0] || 0);
  const bgpNode = e => (subs(e.cfg, 'router bgp')[0] || [])[1];
  // Session eBGP de la VPN 0 vers le routeur de l'opérateur ; renvoie 'up' ou la raison de l'échec
  function peState(e, ifn) {
    const l = linkOf(e, ifn),
      n = bgpNode(e),
      i = ifInfo(e, ifn);
    if (!l || !l.pe) return 'nope';
    if (!n || !has(n, `neighbor ${l.gw} remote-as ${l.pe.as}`)) return 'noconf';
    if (bgpAs(e) !== l.pe.peer) return 'as';
    if (!i || !i.up || i.ip == null || net(i.ip, i.len) !== net(ip2n(l.gw), i.len)) return 'down';
    const t = ((e.cfg.sdwan || {})['interface ' + ifn] || {})['tunnel-interface'];
    return t && !allows(t, 'bgp') ? 'filtered' : 'up';
  }
  const bgpNets = n =>
    [n, (n || {})['address-family ipv4'], (n || {})['address-family ipv4 unicast']]
      .flatMap(x => leaves(x, 'network'))
      .map(x => {
        const [p, , m] = x.split(' ');
        return { f: 4, p: ip2n(p), len: m ? mask2len(m) : 24 };
      });

  // Transport réellement atteint par une interface : lien opérateur direct, ou lien du routeur voisin prolongé par TLOC extension
  function transport(L, e, ifn) {
    const l = linkOf(e, ifn);
    if (!l || l.lan) return null;
    if (!l.peer) return { ...l, ok: true };
    const x = L.st.edges[l.peer.e],
      i = ifInfo(x, l.peer.ifn),
      t = leaf((x.cfg.sdwan || {})['interface ' + l.peer.ifn], 'tloc-extension'),
      base = { net: null, gw: i && i.ip != null ? n2ip(i.ip) : null, ext: true, via: x.name, ok: false, perf: {} };
    if (!i || !i.up || i.ip == null || i.vrf) return { ...base, why: 'extdown' };
    if (!t) return { ...base, why: 'noext' };
    const u = linkOf(x, t),
      w = ifInfo(x, t);
    if (!u || u.peer || u.lan || !w || !w.up || w.ip == null) return { ...base, why: 'extwan' };
    const o = { ...base, net: u.net, block: u.block, perf: { ...u.perf, lat: (u.perf || {}).lat + 1 } };
    if (u.net === 'mpls') {
      const known = peState(x, t) === 'up' && bgpNets(bgpNode(x)).some(p => p.p === net(i.ip, i.len) && p.len === i.len);
      return known ? { ...o, ok: true } : { ...o, why: 'noreturn' };
    }
    const nat = has(w.n, 'ip nat outside') && has(x.cfg, `ip nat inside source list nat-dia-vpn-hop-access-list interface ${t} overload`);
    return nat ? { ...o, ok: true, nat: 'port-restricted', pub: u.nat ? u.pub : n2ip(w.ip) } : { ...o, why: 'nonat' };
  }
  // Une TLOC = system IP + color + encapsulation, portée par une interface de transport
  function tlocs(L, e) {
    const sys = e.cfg.system || {},
      o = [];
    for (const [ifn, n] of subs(e.cfg.sdwan, 'interface')) {
      const t = n['tunnel-interface'],
        i = ifInfo(e, ifn);
      if (!t) continue;
      const l = transport(L, e, ifn),
        [color, res] = (leaf(t, 'color') || 'default').split(' '),
        encs = {};
      for (const x of leaves(t, 'encapsulation')) {
        const w = x.split(' '),
          k = q => (w.includes(q) ? +w[w.indexOf(q) + 1] : null);
        encs[w[0]] = { pref: k('preference') ?? 0, weight: k('weight') ?? 1 };
      }
      const tun = ifs(e).find(x => x.name.startsWith('Tunnel') && leaf(x.n, 'tunnel source') === ifn && has(x.n, 'tunnel mode sdwan')),
        route = !!(l && l.gw && (statics(e).some(r => r.len === 0 && r.nh === l.gw) || (i && i.dhcp && l.dhcp))),
        port = 12346 + +(leaf(sys, 'port-offset') || 0) + ((20 * (e.hop || 0)) % 100),
        natted = l && l.nat;
      o.push({
        e: e.name,
        sys: leaf(sys, 'system-ip'),
        site: +leaf(sys, 'site-id') || 0,
        ifn,
        color,
        restrict: res === 'restrict',
        group: +(leaf(t, 'group') || 0),
        carrier: leaf(t, 'carrier') || 'default',
        encs,
        max: +(leaf(t, 'max-control-connections') ?? 2),
        vmp: +(leaf(t, 'vmanage-connection-preference') ?? 5),
        lrc: has(t, 'last-resort-circuit'),
        l,
        i,
        tun,
        t,
        adm: !!(i && i.adm),
        up: !!(i && i.up && i.ip != null && tun && tun.adm),
        route,
        lan: !!(l && l.gw && i && i.ip != null && net(i.ip, i.len) === net(ip2n(l.gw), i.len)),
        priv: i && i.ip != null ? n2ip(i.ip) : '0.0.0.0',
        pub: natted ? l.pub : i && i.ip != null ? n2ip(i.ip) : '0.0.0.0',
        port,
        pport: natted && natted !== 'full-cone' ? 5062 + (hash(e.name + ifn) % 40000) : port,
        nat: natted || null,
      });
    }
    return o;
  }
  // Types d'intégrité proposés par un routeur, du plus fort au plus faible
  const INTEG = ['ip-udp-esp', 'ip-udp-esp-no-id', 'esp', 'none'];
  const ipsecOf = e => {
    const n = (e.cfg.security || {}).ipsec || {},
      it = leaves(n, 'integrity-type');
    return {
      rekey: +(leaf(n, 'rekey') || 86400),
      window: +(leaf(n, 'replay-window') || 512),
      types: it.length ? INTEG.filter(x => it.includes(x)) : ['ip-udp-esp', 'esp'],
      pairwise: has(n, 'pairwise-keying'),
    };
  };

  // ---------------------------------------------------------------- voisins côté utilisateurs
  // st.nbrs : [{ id, name, proto: 'bgp' | 'ospf', as, area, at: [{ e, vpn, ip, ip6, vlan, peerAs }], nets: [{ p, path, type }], def, sgt }]
  // Un même voisin peut toucher plusieurs WAN Edges, du même site ou non : c'est ainsi que naissent les boucles.
  const nbAt = (n, en) => n.at.filter(a => a.e === en);
  function nbState(L, n, a, f = 4) {
    const e = L.st.edges[a.e],
      ip = f === 6 ? a.ip6 : a.ip,
      h = ip && addr(ip);
    if (!h) return 'none';
    const i = ifs(e).find(x => x.vrf === String(a.vpn) && x.up && (a.vlan || null) === x.vlan && connected(e, a.vpn, f).some(c => c.ifn === x.name && covers(c, h)));
    if (n.proto === 'ospf') {
      if (f === 6) return 'none';
      const [head, o] = subs(e.cfg, 'router ospf').find(([k]) => k.split(' ')[2] === String(a.vpn)) || [];
      if (!o) return 'noconf';
      if (!i) return 'down';
      if (has(o, 'passive-interface ' + i.name)) return 'passive';
      const wild = leaves(o, 'network')
          .map(x => x.split(' '))
          .find(([p, w]) => ((i.ip ^ ip2n(p)) & ~ip2n(w)) === 0),
        area = leaf(i.n, 'ip ospf ' + head.split(' ')[0] + ' area') ?? (wild ? wild[3] : null);
      return area == null ? 'noconf' : +area === n.area ? 'up' : 'area';
    }
    const af = (bgpNode(e) || {})[`address-family ipv${f} vrf ${a.vpn}`];
    if (!af || !leaves(af, 'neighbor').some(x => x.startsWith(astr(h) + ' remote-as'))) return 'noconf';
    if (!has(af, `neighbor ${astr(h)} remote-as ${n.as}`) || bgpAs(e) !== a.peerAs) return 'as';
    if (has(af, `neighbor ${astr(h)} shutdown`)) return 'shut';
    return i ? 'up' : 'down';
  }
  // Préfixes propres au voisin ; ceux d'une passerelle cloud viennent des tags reliés à la VPN
  function nbNets(L, n, vpn) {
    const C = L.st.mgr && L.st.mgr.cloud;
    if (n.cloud) return C ? C.vpcs.filter(v => v.tag && (C.map[vpn] || []).includes(v.tag)).map(v => ({ ...prefix(v.cidr), path: [] })) : [];
    return (n.nets || []).map(x => ({ ...prefix(x.p), path: x.path || [], type: x.type || 'intra' }));
  }
  const overlayAs = e => +(leaf((e.cfg.sdwan || {}).omp, 'overlay-as') || 0);
  const siteOf = e => +leaf(e.cfg.system, 'site-id') || 0;
  // Routes apprises d'un voisin par un WAN Edge : les siennes, puis celles que d'autres WAN Edges lui ont redistribuées
  function learn(L, e, vpn, f, X) {
    const o = [];
    for (const n of L.st.nbrs) {
      for (const a of nbAt(n, e.name)) {
        if (String(a.vpn) !== String(vpn) || nbState(L, n, a, f) !== 'up') continue;
        const nh = f === 6 ? a.ip6 : a.ip,
          own = nbNets(L, n, vpn).filter(x => x.f === f),
          ospf = n.proto === 'ospf',
          dist = (leaf((bgpNode(e) || {})[`address-family ipv${f} vrf ${vpn}`], 'distance bgp') || '20 200 200').split(' ').map(Number);
        for (const x of own)
          o.push(
            ospf
              ? { ...x, code: 'O', proto: 'ospf-' + x.type, ad: 110, nh, metric: 2, nbr: n.id, path: [] }
              : {
                  ...x,
                  code: 'B',
                  proto: n.as === a.peerAs ? 'iBGP' : 'eBGP',
                  ad: n.as === a.peerAs ? dist[1] : dist[0],
                  nh,
                  metric: 0,
                  nbr: n.id,
                  path: [n.as, ...x.path],
                },
          );
        for (const r of X[n.id] || []) {
          if (r.from === e.name || r.f !== f || own.some(x => pkey(x) === pkey(r))) continue;
          if (ospf) {
            o.push({ ...r, code: 'O', proto: 'ospf-external', ad: 252, nh, metric: 1, nbr: n.id, path: [], cross: r.from, noomp: true, down: true });
            continue;
          }
          if (r.path.includes(a.peerAs) || (n.as === a.peerAs && r.ibgp)) continue;
          const back = r.soo === siteOf(e),
            ovl = overlayAs(e);
          o.push({
            ...r,
            code: 'B',
            proto: 'eBGP',
            ad: back ? 252 : dist[0],
            nh,
            metric: 0,
            nbr: n.id,
            path: [n.as, ...r.path],
            cross: r.from,
            noomp: back || (!!ovl && r.path.includes(ovl)),
            down: back,
          });
        }
      }
    }
    return o;
  }
  // Une route OMP installée est rendue au voisin si « redistribute omp » est configuré
  function giveBack(L, rib, en, X) {
    for (const n of L.st.nbrs)
      for (const a of nbAt(n, en)) {
        const e = L.st.edges[a.e];
        for (const f of [4, 6]) {
          if (nbState(L, n, a, f) !== 'up') continue;
          const af =
              n.proto === 'ospf'
                ? (subs(e.cfg, 'router ospf').find(([k]) => k.split(' ')[2] === String(a.vpn)) || [])[1]
                : bgpNode(e)[`address-family ipv${f} vrf ${a.vpn}`],
            take = { m: leaves(af, 'redistribute').some(x => x.startsWith('omp')), C: has(af, 'redistribute connected'), S: has(af, 'redistribute static') },
            nb = astr(addr(f === 6 ? a.ip6 : a.ip)),
            sc = /both|extended/.test(leaf(af, `neighbor ${nb} send-community`) || ''),
            as = bgpAs(e),
            ov = overlayAs(e),
            pp = has(af, 'propagate-aspath');
          // BGP transmet aussi d'un voisin à l'autre ce qu'il a appris en BGP
          for (const r of (rib[a.e][a.vpn] || []).filter(x => x.f === f && (take[x.code] || (x.code === 'B' && n.proto === 'bgp' && x.nbr !== n.id && !x.cross))))
            (X[n.id] ||= []).push({
              f,
              p: r.p,
              len: r.len,
              from: a.e,
              vpn: +a.vpn,
              soo: sc && r.code === 'm' ? siteOf(e) : null,
              path: [as, ...(r.code === 'B' ? r.path : []), ...(pp && r.code === 'm' ? [...(ov ? [ov] : []), ...(r.nhs[0].path || [])] : [])],
            });
        }
      }
  }

  // ---------------------------------------------------------------- politiques centralisées, lues dans l'arbre d'un vSmart
  const inRange = (list, v) =>
    list.some(x => {
      const [a, b] = x.split('-').map(Number);
      return v >= a && v <= (b ?? a);
    });
  const listOf = (P, kind, name) => ((P.policy || {}).lists || {})[`${kind}-list ${name}`] || {};
  const siteIn = (P, name, site) => inRange(leaves(listOf(P, 'site', name), 'site-id'), site);
  const vpnIn = (P, name, vpn) => inRange(leaves(listOf(P, 'vpn', name), 'vpn'), +vpn);
  const applied = (P, site, what) => {
    for (const [nm, n] of subs(P['apply-policy'], 'site-list'))
      if (siteIn(P, nm, site)) {
        const v = leaves(n, what);
        if (v.length) return v;
      }
    return [];
  };
  const seqs = n =>
    subs(n, 'sequence')
      .map(([k, v]) => ({ n: +k, v }))
      .sort((a, b) => a.n - b.n);
  const inPfx = (P, name, r) =>
    r.f !== 6 &&
    leaves(listOf(P, 'prefix', name), 'ip-prefix').some(x => {
      const [q, , le] = x.split(' '),
        [a, l] = q.split('/');
      return r.len >= +l && r.len <= (le ? +le : +l) && net(r.p, +l) === ip2n(a);
    });
  // Passe une route ou une TLOC dans une control-policy ; renvoie null (rejet) ou les attributs modifiés
  function ctlPolicy(P, name, kind, x) {
    const n = (P.policy || {})['control-policy ' + name];
    if (!n) return {};
    for (const s of seqs(n)) {
      const m = s.v['match ' + kind],
        other = s.v['match ' + (kind === 'route' ? 'tloc' : 'route')];
      if (!m && other) continue;
      let ok = true;
      if (m)
        for (const k of Object.keys(m)) {
          const [w, v] = k.split(' ');
          if (w === 'site-list') ok = ok && siteIn(P, v, x.site);
          else if (w === 'vpn-list') ok = ok && vpnIn(P, v, x.vpn);
          else if (w === 'prefix-list') ok = ok && inPfx(P, v, x);
          else if (w === 'color-list') ok = ok && leaves(listOf(P, 'color', v), 'color').includes(x.color);
          else if (w === 'tloc-list')
            ok =
              ok &&
              leaves(listOf(P, 'tloc', v), 'tloc').some(t => {
                const q = t.split(' ');
                return q[0] === x.sys && q[2] === x.color;
              });
        }
      if (!ok) continue;
      if (s.v.hasOwnProperty('action reject')) return null;
      const a = s.v['action accept'];
      if (!a) return null;
      const set = a.set || {},
        tl = leaf(set, 'tloc-list'),
        pr = leaf(set, 'preference');
      return {
        ...(pr != null ? { pref: +pr } : {}),
        ...(tl
          ? {
              tl: leaves(listOf(P, 'tloc', tl), 'tloc').map(t => {
                const q = t.split(' ');
                return { sys: q[0], color: q[2], encap: q[4], pref: +(q[6] || 0) };
              }),
            }
          : {}),
        seq: s.n,
      };
    }
    return leaf(n, 'default-action') === 'accept' ? { seq: 'default' } : null;
  }
  function vpnAllowed(P, site, vpn) {
    const [nm] = applied(P, site, 'vpn-membership');
    if (!nm) return true;
    const n = (P.policy || {})['vpn-membership ' + nm];
    if (!n) return true;
    for (const s of seqs(n)) {
      const v = leaf(s.v.match, 'vpn-list');
      if (!v || vpnIn(P, v, vpn)) return leaf(s.v, 'action') !== 'reject';
    }
    return leaf(n, 'default-action') === 'accept';
  }
  const slaOf = (P, name) => {
    const n = (P.policy || {})['sla-class ' + name];
    return n && { name, loss: leaf(n, 'loss'), latency: leaf(n, 'latency'), jitter: leaf(n, 'jitter') };
  };
  const meets = (s, b) => !s || ((s.loss == null || b.loss <= +s.loss) && (s.latency == null || b.lat <= +s.latency) && (s.jitter == null || b.jit <= +s.jitter));
  // Règle de routage applicatif qui s'applique à un flux
  function aarRule(P, site, vpn, f) {
    const [nm] = applied(P, site, 'app-route-policy');
    if (!nm) return null;
    const n = (P.policy || {})['app-route-policy ' + nm];
    if (!n) return null;
    for (const [vl, b] of subs(n, 'vpn-list')) {
      if (!vpnIn(P, vl, vpn)) continue;
      for (const s of seqs(b)) {
        const m = s.v.match || {},
          al = leaf(m, 'app-list'),
          ds = leaf(m, 'dscp');
        if (al && !leaves(listOf(P, 'app', al), 'app').includes(f.app)) continue;
        if (ds != null && +ds !== +(f.dscp ?? -1)) continue;
        const w = (leaf(s.v.action, 'sla-class') || '').split(' '),
          pi = w.indexOf('preferred-color');
        return {
          pol: nm,
          seq: s.n,
          sla: slaOf(P, w[0]),
          strict: w.includes('strict'),
          color: pi > 0 ? w[pi + 1] : null,
          backup: leaf(s.v.action, 'backup-sla-preferred-color'),
        };
      }
      const d = leaf(b, 'default-action sla-class');
      return d ? { pol: nm, seq: 'default', sla: slaOf(P, d) } : null;
    }
    return null;
  }

  // ---------------------------------------------------------------- calcul de l'overlay
  // Ordre d'origine d'OMP, du préféré au moins bon
  const ORIGIN = ['connected', 'static', 'eBGP', 'ospf-intra', 'ospf-inter', 'ospf-external', 'iBGP', 'aggregate'];
  const orank = p => {
    const i = ORIGIN.indexOf(p);
    return i < 0 ? 9 : i;
  };
  function control(L, e) {
    const s = e.cfg.system || {},
      vb = leaf(s, 'vbond'),
      org = leaf(s, 'organization-name'),
      T = tlocs(L, e),
      o = { conns: [], hist: [], vb: null, why: null, T },
      V = CTRL.vbond01,
      dnsNet = T.some(t => t.up && t.lan && t.route && t.l.ok),
      vh = vb && vb.split(' ')[0];
    if (vh) o.vb = ip2n(vh) != null ? vh : leaf(e.cfg, 'ip host ' + vh) || (vh === FQDN && leaves(e.cfg, 'ip name-server').length && dnsNet ? V.pub : null);
    if (!leaf(s, 'system-ip') || !leaf(s, 'site-id') || !org || !vb) {
      o.why = 'sys';
      return o;
    }
    const mk = (t, id, state) => ({ id, ...CTRL[id], color: t.color, state, t });
    const fail = (t, st, le, re = 'NOERR', n = 14) => {
      o.conns.push({ ...mk(t, 'vbond01', st), sys: '0.0.0.0', site: 0, pub: o.vb || '0.0.0.0' });
      o.hist.push({ id: 'vbond01', type: 'vbond', sys: '0.0.0.0', site: 0, pub: o.vb || '0.0.0.0', color: t.color, state: st, le, re, n });
      t.err = le === 'RXTRDWN' ? re : le;
    };
    const join = t => {
      if (!t.up) return void (t.err = !t.adm ? 'ADMDOWN' : !t.tun || !t.tun.adm ? 'NOTUN' : 'OPERDOWN');
      if (!Object.keys(t.encs).length) return void (t.err = 'NOENCAP');
      if (!o.vb) {
        t.err = 'DNS';
        o.why = 'dns';
        return;
      }
      if (!t.lan || !t.route || !t.l.ok || (t.l.block || []).includes('ctl') || o.vb !== V.pub) return fail(t, 'connect', 'DCONFAIL', 'NOERR', 22);
      if (!e.rootca) return fail(t, 'challenge', 'CRTVERFL', 'NOERR', 9);
      if (org !== ORG) return fail(t, 'challenge_resp', 'CTORGNMMIS', 'NOERR', 9);
      const known = L.st.mgr.pushed[e.chassis];
      if (!e.active || !known || known === 'invalid') return fail(t, 'challenge_resp', 'RXTRDWN', 'BIDNTVRFD', 11);
      t.auth = true;
      if (t.max === 0) {
        t.noctl = true;
        return;
      }
      o.hist.push({ id: 'vbond01', ...V, color: t.color, state: 'tear_down', le: 'DISCVBD', re: 'NOERR', n: 0 });
      t.ctl = [];
      // Nombre limité : le routeur garde les vSmarts au system-ip le plus haut
      for (const c of [...CTLS].sort((a, b) => ip2n(CTRL[b].sys) - ip2n(CTRL[a].sys)).slice(0, t.max))
        if (!L.st.ctl[c].down) {
          o.conns.push(mk(t, c, 'up'));
          t.ctl.push(c);
        }
    };
    T.filter(t => !t.lrc).forEach(join);
    const alive = T.some(t => !t.lrc && t.auth);
    for (const t of T.filter(x => x.lrc)) {
      if (alive) {
        t.dormant = true;
        t.err = 'LASTRES';
      } else join(t);
    }
    const m = T.filter(t => t.auth && !t.noctl && t.vmp > 0).sort((a, b) => b.vmp - a.vmp)[0];
    if (m) o.conns.push(mk(m, 'vmanage01', 'up'));
    o.conns.sort((a, b) => T.indexOf(a.t) - T.indexOf(b.t));
    o.staging = L.st.mgr.pushed[e.chassis] === 'staging';
    return o;
  }
  const isPriv = c => PRIVATE.includes(c);
  // Le réseau de transport laisse-t-il passer le tunnel entre deux TLOC ?
  function underlay(a, b) {
    const pr = isPriv(a.color) && isPriv(b.color),
      no = why => ({ ok: false, why, pr }),
      ok1 = t => t.l && t.l.ok && t.up && t.route && t.lan;
    if (!ok1(a) || !ok1(b) || (a.l.net === 'mpls') !== (b.l.net === 'mpls')) return no('net');
    if (pr && (a.nat || b.nat)) return no('priv');
    if ([a, b].some(x => (x.l.block || []).includes('ipsec'))) return no('fw');
    const n = [a.nat, b.nat],
      S = n.filter(x => x === 'symmetric').length;
    if (S && (S === 2 || n.includes('port-restricted'))) return no('nat');
    return { ok: true, pr };
  }
  const perf = (a, b) => {
    const x = a.l.perf || {},
      y = b.l.perf || {};
    return {
      loss: Math.round((1 - (1 - (x.loss || 0) / 100) * (1 - (y.loss || 0) / 100)) * 1000) / 10,
      lat: (x.lat || 4) + (y.lat || 4),
      jit: (x.jit || 1) + (y.jit || 1),
    };
  };
  const edgesOf = L => Object.values(L.st.edges);
  const encOf = t => (t.encs.ipsec ? 'ipsec' : 'gre');
  const policyOf = (P, site, dir) =>
    applied(P, site, 'control-policy')
      .map(x => x.split(' '))
      .find(x => x[1] === dir);
  // X0 : redistribution déjà en place, pour rejouer un événement à partir d'un réseau en marche (whatIf)
  const compute = (L, X0) => {
    const C = (L.c = { ctl: {}, omp: {}, tl: {}, known: {}, bfd: {}, routes: {}, rib: {}, orig: {}, learned: {}, cross: {}, loop: false }),
      E = edgesOf(L);
    for (const e of E) {
      const c = (C.ctl[e.name] = control(L, e)),
        off = has((e.cfg.sdwan || {}).omp, 'shutdown');
      C.omp[e.name] = off ? [] : CTLS.filter(k => !has(L.st.ctl[k].cfg.omp, 'shutdown') && c.conns.some(x => x.id === k && x.state === 'up'));
      C.tl[e.name] = c.T.filter(t => !c.staging && t.auth && Object.keys(t.encs).length && C.omp[e.name].length);
    }
    // Une configuration en attente s'applique dès que vManage joint l'équipement
    const late = E.find(e => e.pend && C.ctl[e.name].conns.some(x => x.type === 'vmanage'));
    if (late) {
      const p = late.pend;
      late.pend = null;
      late.cfg = parse(EDGE, p.text);
      late.managed = p.dt;
      return compute(L, X0);
    }
    // Staging : la session OMP monte, mais aucune route, TLOC ni politique ne circule. xch : vSmarts avec qui l'échange a lieu
    const xch = (C.xch = {});
    for (const e of E) xch[e.name] = C.ctl[e.name].staging ? [] : C.omp[e.name];
    tlocExchange(L, C, E);
    bfdSessions(L, C, E);
    // Redistribution et annonces OMP dépendent l'une de l'autre : on recalcule jusqu'à stabilité
    // Un routeur après l'autre, comme dans la vraie vie : le premier qui annonce fixe la situation des suivants
    const X = X0 || {},
      give = e => {
        for (const id of Object.keys(X)) X[id] = X[id].filter(r => r.from !== e.name);
        giveBack(L, C.rib, e.name, X);
      };
    for (const e of E) originate(L, C, E, X, e);
    let sig = '';
    C.loop = true;
    for (let n = 0; n < 8 && C.loop; n++) {
      for (const e of E) {
        originate(L, C, E, X, e);
        distribute(L, C, E, e);
        install(L, C, e);
        give(e);
      }
      const now = JSON.stringify([
        Object.entries(X).map(([k, l]) => k + l.map(r => r.from + pkey(r) + r.path)),
        Object.entries(C.orig).map(([k, l]) => k + l.map(r => r.vpn + pkey(r))),
      ]);
      C.loop = now !== sig;
      sig = now;
    }
    C.cross = X;
    track(L);
    return C;
  };
  // TLOC reçues par chaque routeur, après les politiques de chaque vSmart
  function tlocExchange(L, C, E) {
    for (const e of E) {
      const site = siteOf(e),
        K = (C.known[e.name] = {});
      for (const k of C.xch[e.name]) {
        const P = L.st.ctl[k].cfg,
          po = policyOf(P, site, 'out');
        for (const o of E) {
          if (o === e || !C.xch[o.name].includes(k)) continue;
          for (const t of C.tl[o.name]) {
            if (t.site === site) continue;
            const pi = policyOf(P, t.site, 'in');
            let a = { pref: t.encs[encOf(t)].pref };
            for (const p of [pi, po])
              if (p && a) {
                const r = ctlPolicy(P, p[0], 'tloc', t);
                a = r && { ...a, ...r };
              }
            if (a) (K[`${t.sys}|${t.color}`] ||= { t, pref: a.pref, from: [] }).from.push(k);
          }
        }
      }
    }
  }
  // Sessions BFD : une par couple de TLOC de sites différents
  function bfdSessions(L, C, E) {
    for (const e of E) {
      const B = (C.bfd[e.name] = []),
        mine = ipsecOf(e);
      for (const a of C.tl[e.name])
        for (const { t: b, pref } of Object.values(C.known[e.name])) {
          if ((a.restrict || b.restrict) && a.color !== b.color) continue;
          if (a.group && b.group && a.group !== b.group) continue;
          const enc = ['ipsec', 'gre'].find(x => a.encs[x] && b.encs[x]);
          if (!enc) continue;
          const u = underlay(a, b),
            back = C.known[b.e][`${a.sys}|${a.color}`],
            integ = mine.types.find(x => ipsecOf(L.st.edges[b.e]).types.includes(x)),
            ok = u.ok && !!back && (enc === 'gre' || !!integ),
            bt = e.cfg['bfd color ' + a.color] || {};
          B.push({
            a,
            b,
            enc,
            up: ok,
            integ: enc === 'ipsec' ? integ : null,
            why: ok ? null : !u.ok ? u.why : !back ? 'oneway' : 'integrity',
            dst: u.pr ? b.priv : b.pub,
            dport: u.pr || !b.nat ? b.port : b.pport,
            pref,
            mult: +(leaf(bt, 'multiplier') || 7),
            hello: +(leaf(bt, 'hello-interval') || 1000),
            ...(ok ? perf(a, b) : { loss: 100, lat: 0, jit: 0 }),
            key: `${e.name}|${a.color}|${b.sys}|${b.color}`,
          });
        }
    }
  }
  const ompAf = (e, v, f) => {
    const o = (e.cfg.sdwan || {}).omp || {};
    return [o[`address-family ipv${f} vrf ${v}`], o[`address-family ipv${f}`]].filter(Boolean);
  };
  // Routes locales de chaque VPN, puis ce que le routeur en annonce dans OMP
  function originate(L, C, E, X, e) {
    const o = (C.orig[e.name] = []),
      R = (C.learned[e.name] = {});
    for (const v of vrfs(e))
      for (const f of [4, 6]) {
        if (!afOn(e, v, f)) continue;
        const con = connected(e, v, f).map(x => ({ ...x, code: 'C', proto: 'connected', ad: 0 })),
          st = statics(e, v, f)
            .filter(s => s.nh === 'Null0' || con.some(x => addr(s.nh) && covers(x, addr(s.nh))))
            .map(s => ({ ...s, code: 'S', proto: 'static', ad: 1 })),
          all = [...con, ...st, ...learn(L, e, v, f, X)],
          best = {};
        for (const r of all) if (!best[pkey(r)] || r.ad < best[pkey(r)].ad) best[pkey(r)] = r;
        const T = Object.values(best);
        (R[v] ||= []).push(...T);
        const ads = ompAf(e, v, f).flatMap(n => leaves(n, 'advertise')),
          agg = ads.filter(x => x.startsWith('aggregate ')).map(x => ({ ...prefix(x.split(' ')[1]), only: x.endsWith('aggregate-only') })),
          nets = ads.filter(x => x.startsWith('network ')).map(x => pkey(prefix(x.split(' ')[1]))),
          // Une route moins bonne qu'OMP (distance 252) n'est pas dans la table si un autre site annonce déjà le préfixe : elle ne repart pas
          beaten = r =>
            r.ad > 251 &&
            E.some(
              q =>
                q !== e &&
                siteOf(q) !== siteOf(e) &&
                C.omp[q.name].length &&
                C.omp[e.name].length &&
                (C.orig[q.name] || []).some(z => z.vpn === +v && pkey(z) === pkey(r)),
            ),
          yes = r =>
            !r.noomp &&
            !beaten(r) &&
            (nets.includes(pkey(r)) ||
              (r.code === 'C' && ads.includes('connected')) ||
              (r.code === 'S' && ads.includes('static')) ||
              (r.code === 'B' && ads.includes('bgp')) ||
              (r.code === 'O' && (ads.includes('ospf external') || (ads.includes('ospf') && r.proto !== 'ospf-external')))),
          inside = (a, r) => r.len > a.len && covers(a, { f: r.f, n: r.p });
        for (const r of T)
          if (yes(r) && !agg.some(a => a.only && inside(a, r))) o.push({ vpn: +v, f, p: r.p, len: r.len, proto: r.proto, metric: r.metric || 0, path: r.path || [] });
        for (const a of agg) if (T.some(r => !r.noomp && inside(a, r))) o.push({ vpn: +v, f, p: a.p, len: a.len, proto: 'aggregate', metric: 0, path: [] });
      }
  }
  // Chaque vSmart choisit les meilleures routes, applique sa politique, puis send-path-limit
  function distribute(L, C, E, e) {
    const rank = (x, y) => y.pref - x.pref || orank(x.proto) - orank(y.proto) || x.metric - y.metric,
      order = (x, y) => rank(x, y) || ip2n(x.sys) - ip2n(y.sys) || x.color.localeCompare(y.color);
    const site = siteOf(e),
      R = (C.routes[e.name] = []),
      mine = vrfs(e).map(Number);
    let id = 0;
    for (const k of C.xch[e.name]) {
      const P = L.st.ctl[k].cfg,
        po = policyOf(P, site, 'out'),
        lim = +(leaf(P.omp, 'send-path-limit') || 4),
        backup = has(P.omp, 'send-backup-paths'),
        by = {};
      for (const o of E) {
        const os = siteOf(o);
        if (o === e || !C.xch[o.name].includes(k) || os === site) continue;
        const pi = policyOf(P, os, 'in');
        for (const r of C.orig[o.name]) {
          if (!mine.includes(r.vpn) || !afOn(e, r.vpn, r.f) || !vpnAllowed(P, site, r.vpn) || !vpnAllowed(P, os, r.vpn)) continue;
          const a = pi ? ctlPolicy(P, pi[0], 'route', { ...r, site: os }) : {};
          if (!a) continue;
          const hops = a.tl || C.tl[o.name].map(t => ({ sys: t.sys, color: t.color, encap: encOf(t) }));
          for (const h of hops)
            (by[`${r.vpn}|${pkey(r)}`] ||= []).push({
              ...r,
              from: CTRL[k].sys,
              k,
              sys: h.sys,
              color: h.color,
              encap: h.encap || 'ipsec',
              pref: a.pref ?? 0,
              origin: leaf(o.cfg.system, 'system-ip'),
              osite: os,
            });
        }
      }
      for (const l of Object.values(by)) {
        l.sort(order);
        const sent = [];
        for (const x of backup ? l : l.filter(y => rank(l[0], y) === 0)) {
          const a = po ? ctlPolicy(P, po[0], 'route', { ...x, site: x.osite }) : {};
          if (!a) continue;
          for (const h of a.tl || [x]) sent.push({ ...x, sys: h.sys, color: h.color, pref: a.pref ?? x.pref });
        }
        for (const x of sent.slice(0, lim)) R.push({ ...x, id: ++id, label: 1001 + x.vpn / 10 });
      }
    }
    R.sort((x, y) => x.vpn - y.vpn || cmpP(x, y) || (x.k < y.k ? -1 : x.k > y.k ? 1 : 0) || order(x, y));
  }
  // Table de routage de chaque VPN : meilleure distance, puis choix OMP (résolue, preference, TLOC preference, origine, métrique)
  function install(L, C, e) {
    const tab = (C.rib[e.name] = {}),
      R = C.routes[e.name],
      lim = +(leaf((e.cfg.sdwan || {}).omp, 'ecmp-limit') || 4),
      con = connected(e, null);
    tab[0] = [
      ...con.map(x => ({ ...x, code: 'C' })),
      ...statics(e)
        .filter(s => ip2n(s.nh) != null && con.some(x => net(ip2n(s.nh), x.len) === x.p))
        .map(s => ({ ...s, code: 'S' })),
    ];
    for (const r of R) {
      const s = C.bfd[e.name].filter(b => b.up && b.b.sys === r.sys && b.b.color === r.color);
      r.res = s.length > 0;
      r.tpref = (C.known[e.name][`${r.sys}|${r.color}`] || { pref: 0 }).pref;
      r.C = r.I = 0;
    }
    for (const v of vrfs(e)) {
      const T = (tab[v] = (C.learned[e.name][v] || []).slice()),
        by = {};
      for (const r of R) if (String(r.vpn) === v) (by[pkey(r)] ||= []).push(r);
      for (const l of Object.values(by)) {
        let b = l.filter(r => r.res);
        if (!b.length) continue;
        for (const [f, up] of [
          [r => r.pref, 1],
          [r => r.tpref, 1],
          [r => orank(r.proto), 0],
          [r => r.metric, 0],
        ]) {
          const m = Math[up ? 'max' : 'min'](...b.map(f));
          b = b.filter(r => f(r) === m);
        }
        const uniq = [];
        for (const r of b) {
          r.C = 1;
          if (!uniq.some(u => u.sys === r.sys && u.color === r.color) && uniq.length < lim) uniq.push(r);
        }
        const i = T.findIndex(x => pkey(x) === pkey(l[0]));
        if (i >= 0 && T[i].ad < 251) continue;
        if (i >= 0) T.splice(i, 1);
        for (const r of uniq) r.I = 1;
        T.push({ f: l[0].f, p: l[0].p, len: l[0].len, code: 'm', proto: 'omp', ad: 251, nhs: uniq });
      }
      T.sort(cmpP);
    }
  }

  // ---------------------------------------------------------------- horodatage des états et journaux
  const stamp = (t = Date.now()) => {
    const d = new Date(t);
    return `*${MON[d.getMonth()]} ${lpad(d.getDate(), 2)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`;
  };
  function track(L) {
    const T = L.st.t,
      now = Date.now(),
      keep = {},
      C = L.c,
      first = !L.st.booted,
      set = (k, f) => {
        keep[k] = 1;
        if (T[k] == null) {
          T[k] = first ? now - 5400000 - (hash(k) % 7200000) : now;
          if (!first && f) f(true);
        }
      };
    const log = (rn, s) => {
      const e = L.st.edges[rn];
      const l = `${stamp()}: ${s}`;
      e.log.push(l);
      if (e.log.length > 60) e.log.shift();
      if (!L.mute && L.R[rn]) L.R[rn].out.push(l);
    };
    const alarm = (sev, type, dev, msg) => {
      if (first) return;
      L.st.mgr.alarms.unshift({ t: now, sev, type, dev, msg });
      if (L.st.mgr.alarms.length > 60) L.st.mgr.alarms.pop();
    };
    for (const e of edgesOf(L)) {
      const h = leaf(e.cfg, 'hostname') || e.name;
      for (const x of C.ctl[e.name].conns) if (x.state === 'up') set(`c|${e.name}|${x.id}|${x.color}`);
      for (const k of C.omp[e.name])
        set(`o|${e.name}|${k}`, () => {
          log(e.name, `%Cisco-SDWAN-${h}-OMPD-3-ERRO-400002: R0/0: OMPD: vSmart peer ${CTRL[k].sys} state changed to Up`);
          alarm('Medium', 'OMP Site Up', e.name, `Session OMP établie avec ${k}`);
        });
      for (const b of C.bfd[e.name])
        if (b.up)
          set('b|' + b.key, () =>
            log(
              e.name,
              `%Cisco-SDWAN-${h}-FTMD-6-INFO-1400002: R0/0: FTMD: Notification: bfd-state-change severity-level:major host-name:"${h}" system-ip:${b.a.sys} local-color:${b.a.color} remote-system-ip:${b.b.sys} remote-color:${b.b.color} new-state:up`,
            ),
          );
        else set('d|' + b.key);
    }
    for (const k of Object.keys(T))
      if (!keep[k] && /^[cobd]\|/.test(k)) {
        const [w, rn, a, b] = k.split('|');
        if (w === 'o') {
          log(rn, `%Cisco-SDWAN-${leaf(L.st.edges[rn].cfg, 'hostname') || rn}-OMPD-3-ERRO-400002: R0/0: OMPD: vSmart peer ${(CTRL[a] || {}).sys} state changed to Init`);
          alarm('Critical', 'OMP Site Down', rn, `Session OMP perdue avec ${a}`);
        }
        if (w === 'b') {
          L.st.flap[k.slice(2)] = (L.st.flap[k.slice(2)] || 0) + 1;
          alarm('Major', 'BFD TLOC Down', rn, `Tunnel ${a} vers ${b} arrêté`);
        }
        delete T[k];
      }
    L.st.booted = true;
    L.rev = (L.rev || 0) + 1;
  }
  const since = (L, k) => Date.now() - (L.st.t[k] || Date.now());

  // ---------------------------------------------------------------- suivre un paquet
  const lpm = (rib, a) => {
    let b = null;
    for (const r of rib || []) if (covers(r, a) && (!b || r.len > b.len)) b = r;
    return b;
  };
  // Tunnels utilisables pour une route OMP : préférence de la TLOC locale, puis règle de routage applicatif
  function tunnelsTo(L, en, r, f) {
    const e = L.st.edges[en],
      C = L.c;
    let l = [];
    for (const h of r.nhs) for (const b of C.bfd[en]) if (b.up && b.b.sys === h.sys && b.b.color === h.color) l.push(b);
    const k = C.omp[en][0];
    let rule = null,
      note = 'ECMP';
    const lp = Math.max(...l.map(b => b.a.encs[b.enc].pref), 0);
    l = l.filter(b => b.a.encs[b.enc].pref === lp);
    if (k && f) rule = aarRule(L.st.ctl[k].cfg, siteOf(e), f.vpn, f);
    if (rule) {
      const good = l.filter(b => meets(rule.sla, b)),
        want = good.filter(b => b.a.color === rule.color);
      if (want.length) {
        l = want;
        note = 'preferred';
      } else if (good.length) {
        l = good;
        note = 'sla';
      } else if (rule.strict) {
        l = [];
        note = 'strict';
      } else if (rule.backup && l.some(b => b.a.color === rule.backup)) {
        l = l.filter(b => b.a.color === rule.backup);
        note = 'backup';
      } else note = 'nosla';
    }
    return { l, rule, note };
  }
  // Part de chaque tunnel : produit des poids des deux TLOC
  const share = l => {
    const w = l.map(b => b.a.encs[b.enc].weight * b.b.encs[b.enc].weight),
      s = w.reduce((a, b) => a + b, 0);
    return w.map(x => x / s);
  };
  // Répartition en % par color locale vers une destination
  function split(L, en, vpn, dst, f = {}) {
    const r = lpm(L.c.rib[en][vpn], addr(dst)),
      o = {};
    if (!r || r.code !== 'm') return o;
    const l = tunnelsTo(L, en, r, { ...f, vpn }).l;
    share(l).forEach((p, i) => (o[l[i].a.color] = (o[l[i].a.color] || 0) + p * 100));
    for (const k of Object.keys(o)) o[k] = Math.round(o[k]);
    return o;
  }
  const nbById = (L, id) => L.st.nbrs.find(n => n.id === id);
  // Le voisin du LAN sait-il joindre cette adresse (route de retour) ?
  function nbKnows(L, n, a) {
    return (
      !!n.def ||
      nbNets(L, n, n.at[0].vpn).some(x => covers(x, a)) ||
      (L.c.cross[n.id] || []).some(x => covers(x, a)) ||
      n.at.some(t => nbState(L, n, t, a.f) === 'up' && connected(L.st.edges[t.e], t.vpn, a.f).some(c => covers(c, a)))
    );
  }
  // Chemin d'un paquet : { ok, why, at, hops: routeurs traversés, legs: tunnels ou passages par un voisin, r: dernière route }
  function path(L, from, vpn, dst, f = {}) {
    const d = addr(dst),
      src = f.src && addr(f.src),
      hops = [from],
      legs = [];
    let at = from;
    const bad = (why, x) => ({ ok: false, why, at, hops, legs, ...x });
    if (!d) return bad('noroute');
    const internal =
      edgesOf(L).some(e => connected(e, vpn, d.f).some(n => covers(n, d))) ||
      L.st.nbrs.some(n => String(n.at[0].vpn) === String(vpn) && nbNets(L, n, vpn).some(x => covers(x, d)));
    for (let n = 0; n < 8; n++) {
      const r = lpm(L.c.rib[at][vpn], d);
      if (!r) return bad('noroute');
      const fin = x => ({ ok: true, at, hops, legs, r, ...x });
      if (r.code === 'C') return fin();
      if (r.code === 'S') {
        const nb = r.nh !== 'Null0' && L.st.nbrs.find(x => nbAt(x, at).some(a => String(a.vpn) === String(vpn) && (a.ip === r.nh || a.ip6 === r.nh)));
        if (nb && nbNets(L, nb, vpn).some(x => covers(x, d))) return src && !nbKnows(L, nb, src) ? bad('noreturn', { r, nbr: nb.id }) : fin({ nbr: nb.id });
        return internal || r.nh === 'Null0' ? bad(r.nh === 'Null0' ? 'null' : 'static', { r }) : fin({ out: true });
      }
      if (r.code !== 'm') {
        const nb = nbById(L, r.nbr);
        if (!r.cross) return src && !nbKnows(L, nb, src) ? bad('noreturn', { r, nbr: nb.id }) : fin({ nbr: nb.id });
        // Route rendue par un autre WAN Edge : le paquet traverse le voisin
        legs.push({ from: at, to: r.cross, nbr: nb.id });
        at = r.cross;
      } else {
        const x = tunnelsTo(L, at, r, { ...f, vpn });
        if (!x.l.length) return bad(x.note === 'strict' ? 'strict' : 'notunnel');
        let q = (hash(dst + (f.app || '') + at) % 997) / 997;
        const p = share(x.l),
          i = Math.max(
            0,
            p.findIndex(v => (q -= v) < 0),
          ),
          b = x.l[i];
        legs.push({ from: at, to: b.b.e, tun: x.l, use: b, rule: x.rule, note: x.note });
        at = b.b.e;
      }
      if (hops.includes(at)) return bad('loop');
      hops.push(at);
    }
    return bad('ttl');
  }
  const both = (L, a, b, vpn, da, db, f) => {
    const x = path(L, a, vpn, db, { ...f, src: da }),
      y = path(L, b, vpn, da, { ...f, src: db });
    return { ok: x.ok && y.ok, x, y };
  };

  // ---------------------------------------------------------------- mesures d'exploitation
  // Temps pendant lequel un site continue sans vSmart. Le graceful-restart-timer est dicté par le pair : c'est celui des vSmarts qui compte ;
  // la clé de données, elle, doit vivre au moins deux fois plus longtemps.
  function hold(L, en) {
    const e = L.st.edges[en],
      ks = L.c.omp[en],
      on = has((e.cfg.sdwan || {}).omp, 'graceful-restart') && ks.every(k => has(L.st.ctl[k].cfg.omp, 'graceful-restart')),
      gr = on && ks.length ? Math.min(...ks.map(k => +(leaf((L.st.ctl[k].cfg.omp || {}).timers, 'graceful-restart-timer') || 43200))) : 0,
      rekey = ipsecOf(e).rekey;
    return { gr, rekey, safe: rekey >= 2 * gr, hours: Math.min(gr, rekey / 2) / 3600 };
  }
  // Paquets hello BFD émis par minute sur une color (toutes si absente)
  const hellos = (L, en, color) => Math.round(L.c.bfd[en].filter(b => !color || b.a.color === color).reduce((s, b) => s + 60000 / b.hello, 0));
  // Compteur de clé d'une TLOC : change à chaque rekey
  const spi = (e, color) => 256 + (e.rk || 0) + (hash(e.name + color) % 40);
  // Le SGT traverse-t-il l'overlay entre deux sites ? LAN étiqueté et approuvé au départ, cts manual sur les deux tunnels et sur le LAN d'arrivée
  function sgt(L, a, b, vpn, dst) {
    const E = L.st.edges,
      lan = e => ifs(e).find(i => i.vrf === String(vpn) && i.up),
      cts = (e, i) => i && has(i.n, 'cts manual') && (!i.sub || has(e.cfg['interface ' + i.name.split('.')[0]], 'cts manual')),
      A = lan(E[a]),
      B = lan(E[b]),
      p = path(L, a, vpn, dst),
      leg = p.legs[0],
      tun = t => t.tun && has(t.tun.n, 'cts manual');
    return !!(
      p.ok &&
      leg &&
      leg.tun &&
      cts(E[a], A) &&
      Object.keys(A.n['cts manual'] || {}).some(k => /^policy static sgt \d+ trusted/.test(k)) &&
      cts(E[b], B) &&
      leg.tun.every(x => tun(x.a) && tun(x.b))
    );
  }

  // « Et si ? » : rejoue le calcul sur une copie de l'état, sans toucher à l'original.
  // ch : { down: [[routeur, interface]], off: [routeurs], net: transport coupé partout, ctl: [vSmarts arrêtés] }
  function whatIf(L, ch) {
    const key = JSON.stringify(ch);
    if (!L.wi || L.wi.rev !== L.rev) L.wi = { rev: L.rev };
    if (L.wi[key]) return L.wi[key];
    const M = { id: L.id, st: clone(L.st), ui: {}, R: {}, mute: true, rev: 0 },
      cut = (e, k) => (e.links[k].down = true);
    for (const [n, k] of ch.down || []) cut(M.st.edges[n], k);
    for (const n of ch.off || []) Object.keys(M.st.edges[n].links).forEach(k => cut(M.st.edges[n], k));
    if (ch.net) for (const e of edgesOf(M)) for (const k of Object.keys(e.links)) if (e.links[k].net === ch.net && !e.links[k].lan) cut(e, k);
    for (const k of ch.ctl || []) M.st.ctl[k].down = true;
    compute(M, Object.fromEntries(Object.entries(L.c.cross).map(([k, l]) => [k, l.map(r => ({ ...r }))])));
    return (L.wi[key] = M);
  }

  // ---------------------------------------------------------------- vManage : certificats
  const dev = (L, id) => edgesOf(L).find(e => e.name === id || e.chassis === id);
  const audit = (L, msg, module = 'configuration') => {
    L.st.mgr.audit.unshift({ t: Date.now(), user: 'quentin', module, msg });
    if (L.st.mgr.audit.length > 60) L.st.mgr.audit.pop();
  };
  const task = (L, name, rows) => {
    L.st.mgr.tasks.unshift({ id: ++L.st.mgr.tid, t: Date.now(), name, rows });
    if (L.st.mgr.tasks.length > 30) L.st.mgr.tasks.pop();
    return L.st.mgr.tasks[0];
  };
  function setValidity(L, id, v) {
    const k = L.st.mgr.list.find(x => x.chassis === id || x.host === id);
    if (!k || k.valid === v) return;
    k.valid = v;
    audit(L, `${k.chassis} : validité ${v}`, 'certificate');
    L.rev++;
  }
  function sendToControllers(L) {
    const p = (L.st.mgr.pushed = {});
    for (const k of L.st.mgr.list) p[k.chassis] = k.valid;
    audit(L, 'WAN Edge List envoyée aux contrôleurs', 'certificate');
    compute(L);
    return task(
      L,
      'Push WAN Edge List',
      ['vbond01', 'vsmart01', 'vsmart02'].map(d => ({ dev: d, st: 'Success', msg: 'Done - Push vEdge List' })),
    );
  }
  const synced = L => L.st.mgr.list.every(k => L.st.mgr.pushed[k.chassis] === k.valid);
  // ---------------------------------------------------------------- vManage : feature templates, device templates et CLI templates
  // Un feature template : { name, type, desc, v: { champ: { s: 'g' (Global) | 'v' (Device Specific), x: valeur ou nom de variable } } } ; champ absent = Default
  const ON = ['On', 'Off'];
  // type : { t: libellé, f: [[champ, libellé, format, portée proposée, valeur proposée]], r: rendu en CLI }
  const FTYPES = {
    system: {
      t: 'Cisco System',
      f: [
        ['hostname', 'Hostname', 'host', 'v', 'system_host_name'],
        ['system_ip', 'System IP', 'ip', 'v', 'system_system_ip'],
        ['site_id', 'Site ID', 'n', 'v', 'system_site_id'],
        ['location', 'Location', 'w', 'd'],
      ],
      r: g => [
        `hostname ${g('hostname')}`,
        'system',
        ` system-ip ${g('system_ip')}`,
        ` site-id ${g('site_id')}`,
        ` organization-name "${ORG}"`,
        ` vbond ${FQDN}`,
        g('location') && ` location ${g('location')}`,
      ],
    },
    security: {
      t: 'Cisco Security',
      f: [
        ['rekey', 'Rekey Time (seconds)', 'n', 'd', '86400'],
        ['window', 'Replay Window', 'n', 'd', '512'],
        ['pairwise', 'IPsec pairwise-keying', ON, 'd'],
      ],
      r: g => [
        'security',
        ' ipsec',
        g('rekey') && `  rekey ${g('rekey')}`,
        g('window') && `  replay-window ${g('window')}`,
        g('pairwise') === 'On' && '  pairwise-keying',
      ],
    },
    bfd: {
      t: 'Cisco BFD',
      f: [
        ['color', 'Color', COLORS, 'g', 'lte'],
        ['hello', 'Hello Interval (milliseconds)', 'n', 'd', '1000'],
        ['mult', 'Multiplier', 'n', 'd', '7'],
      ],
      r: g => [`bfd color ${g('color')}`, g('hello') && ` hello-interval ${g('hello')}`, g('mult') && ` multiplier ${g('mult')}`],
    },
    omp: {
      t: 'Cisco OMP',
      f: [
        ['overlay', 'Overlay AS Number', 'n', 'd', '64512'],
        ['ecmp', 'ECMP Limit', 'n', 'd', '4'],
        ['paths', 'Number of Paths Advertised per Prefix', 'n', 'd', '4'],
      ],
      r: g => [
        'sdwan',
        ' omp',
        '  graceful-restart',
        g('overlay') && `  overlay-as ${g('overlay')}`,
        g('ecmp') && `  ecmp-limit ${g('ecmp')}`,
        g('paths') && `  send-path-limit ${g('paths')}`,
      ],
    },
    vpn: {
      t: 'Cisco VPN',
      f: [
        ['vpn', 'VPN', 'n', 'g', '10'],
        ['name', 'Name', 'w', 'g', 'BUREAUTIQUE'],
        ['dns', 'Primary DNS Address (IPv4)', 'ip', 'd', '9.9.9.9'],
        ['gw1', 'IPv4 Route 0.0.0.0/0 · Next Hop', 'ip', 'd', 'vpn0_next_hop_1'],
        ['gw2', 'IPv4 Route 0.0.0.0/0 · Second Next Hop', 'ip', 'd', 'vpn0_next_hop_2'],
        ['con4', 'Advertise OMP · IPv4 Connected', ON, 'd', 'On'],
        ['con6', 'Advertise OMP · IPv6 Connected', ON, 'd', 'On'],
        ['bgp4', 'Advertise OMP · IPv4 BGP', ON, 'd', 'On'],
      ],
      r: g => {
        const v = g('vpn');
        if (v === '0') return [g('dns') && `ip name-server ${g('dns')}`, ...['gw1', 'gw2'].map(k => g(k) && `ip route 0.0.0.0 0.0.0.0 ${g(k)}`)];
        const a4 = [g('con4') === 'On' && '   advertise connected', g('bgp4') === 'On' && '   advertise bgp'].filter(Boolean);
        return [
          `vrf definition ${v}`,
          g('name') && ` description ${g('name')}`,
          ' address-family ipv4',
          ' address-family ipv6',
          'sdwan',
          ' omp',
          ...(a4.length ? [`  address-family ipv4 vrf ${v}`, ...a4] : []),
          ...(g('con6') === 'On' ? [`  address-family ipv6 vrf ${v}`, '   advertise connected'] : []),
        ];
      },
    },
    eth: {
      t: 'Cisco VPN Interface Ethernet',
      f: [
        ['ifn', 'Interface Name', 'if', 'g', 'GigabitEthernet1'],
        ['shut', 'Shutdown', ['No', 'Yes'], 'g', 'No'],
        ['desc', 'Description', 'w', 'd', 'Internet'],
        ['ip4', 'IPv4 Address/prefix-length', 'cidr', 'v', 'vpn0_inet_ip'],
        ['ip6', 'IPv6 Address/prefix-length', 'cidr6', 'd', 'vpn10_ipv6'],
        ['nat', 'NAT', ON, 'd', 'On'],
        ['tunnel', 'Tunnel Interface', ON, 'd', 'On'],
        ['color', 'Color', COLORS, 'd', 'biz-internet'],
        ['restrict', 'Restrict', ON, 'd', 'On'],
        ['pref', 'IPsec Preference', 'n', 'd', '100'],
        ['weight', 'IPsec Weight', 'n', 'd', '1'],
        ['maxctl', 'Maximum Control Connections', 'n', 'd', '2'],
        ['lrc', 'Last-Resort Circuit', ON, 'd', 'On'],
        ['icmp', 'Allow Service · ICMP', ON, 'd', 'Off'],
        ['bgp', 'Allow Service · BGP', ON, 'd', 'On'],
        ['ext', 'TLOC Extension', 'if', 'd', 'GigabitEthernet1'],
      ],
      r: (g, vpn) => {
        const i = g('ifn'),
          n = /(\d+)$/.exec(i || '') || [0, 1],
          on = g('tunnel') === 'On';
        return [
          `interface ${i}`,
          g('desc') && ` description ${g('desc')}`,
          vpn !== '0' && ` vrf forwarding ${vpn}`,
          g('ip4') && ` ip address ${g('ip4')}`,
          g('ip6') && ` ipv6 address ${g('ip6')}`,
          g('nat') === 'On' && ' ip nat outside',
          g('shut') === 'Yes' && ' shutdown',
          g('nat') === 'On' && `ip nat inside source list nat-dia-vpn-hop-access-list interface ${i} overload`,
          ...(on ? [`interface Tunnel${n[1]}`, ` ip unnumbered ${i}`, ` tunnel source ${i}`, ' tunnel mode sdwan'] : []),
          ...(on || g('ext') ? ['sdwan', ` interface ${i}`, g('ext') && `  tloc-extension ${g('ext')}`] : []),
          ...(on
            ? [
                '  tunnel-interface',
                `   encapsulation ipsec${g('pref') ? ' preference ' + g('pref') : ''}${g('weight') ? ' weight ' + g('weight') : ''}`,
                `   color ${g('color') || 'default'}${g('restrict') === 'On' ? ' restrict' : ''}`,
                g('maxctl') && `   max-control-connections ${g('maxctl')}`,
                g('lrc') === 'On' && '   last-resort-circuit',
                g('icmp') === 'Off' && '   no allow-service icmp',
                g('bgp') === 'On' && '   allow-service bgp',
              ]
            : []),
        ];
      },
    },
    bgp: {
      t: 'Cisco BGP',
      f: [
        ['as', 'AS Number', 'n', 'g', '65300'],
        ['nbr', 'Neighbor · Address', 'ip', 'v', 'bgp_neighbor'],
        ['ras', 'Neighbor · Remote AS', 'n', 'g', '65110'],
        ['omp', 'Redistribute · OMP', ON, 'g', 'On'],
        ['aspath', 'Propagate AS Path', ON, 'd', 'On'],
      ],
      r: (g, vpn) => [
        `router bgp ${g('as')}`,
        ` address-family ipv4 vrf ${vpn}`,
        `  neighbor ${g('nbr')} remote-as ${g('ras')}`,
        g('omp') === 'On' && '  redistribute omp',
        g('aspath') === 'On' && '  propagate-aspath',
      ],
    },
    cli: { t: 'CLI Add-On Template', f: [['text', 'CLI Configuration', 'text', 'g', '']], r: g => (g('text') || '').split('\n') },
  };
  // Un device template : { name, desc, model, kind: 'feature' | 'cli', text (CLI), parts: { system, security, bfd, omp, vpn0, vpn0if: [], svc: [{ vpn, ifs: [], bgp }], cli } }
  const dtOf = (L, n) => L.st.mgr.dt.find(x => x.name === n);
  const ftOf = (L, n) => L.st.mgr.ft.find(x => x.name === n);
  function ftText(ft, vpn) {
    if (!ft) return [];
    const get = k => {
      const c = (ft.v || {})[k];
      return !c ? null : c.s === 'v' ? `{{${c.x}}}` : c.x;
    };
    return FTYPES[ft.type].r(get, vpn).filter(Boolean);
  }
  function dtText(L, d) {
    if (d.kind === 'cli') return d.text;
    const p = d.parts,
      F = n => ftOf(L, n),
      vpnNo = n => (((F(n) || {}).v || {}).vpn || {}).x || '';
    return [
      ...ftText(F(p.system)),
      ...ftText(F(p.vpn0)),
      ...(p.vpn0if || []).flatMap(n => ftText(F(n), '0')),
      ...ftText(F(p.omp)),
      ...ftText(F(p.bfd)),
      ...ftText(F(p.security)),
      ...(p.svc || []).flatMap(s => [...ftText(F(s.vpn)), ...(s.ifs || []).flatMap(n => ftText(F(n), vpnNo(s.vpn))), ...ftText(F(s.bgp), vpnNo(s.vpn))]),
      ...ftText(F(p.cli)),
    ].join('\n');
  }
  const partNames = d =>
    d.kind === 'cli'
      ? []
      : [
          d.parts.system,
          d.parts.security,
          d.parts.bfd,
          d.parts.omp,
          d.parts.vpn0,
          d.parts.cli,
          ...(d.parts.vpn0if || []),
          ...(d.parts.svc || []).flatMap(s => [s.vpn, s.bgp, ...(s.ifs || [])]),
        ].filter(Boolean);
  const fill = (t, vars) => t.replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] ?? m);
  const varsOf = t => [...new Set([...t.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]))];
  const expand = t => t.replace(/ip address (\d[\d.]+)\/(\d+)/g, (m, a, l) => `ip address ${a} ${n2ip(len2mask(+l))}`);
  // Format d'une variable : celui du champ qui la porte, sinon déduit de son nom
  function varInfo(L, d, k) {
    for (const n of partNames(d)) {
      const ft = ftOf(L, n);
      for (const [key, label, ty] of ft ? FTYPES[ft.type].f : [])
        if (((ft.v || {})[key] || {}).s === 'v' && ft.v[key].x === k) return { label: `${label} (${k})`, ty: Array.isArray(ty) ? 'w' : ty, ft: n };
    }
    return {
      label: k,
      ty: /site_?id$/.test(k)
        ? 'n'
        : /ipv6|_v6$/.test(k)
          ? 'cidr6'
          : /host/.test(k)
            ? 'host'
            : /(^|_)(gw|hop|system_ip|neighbor)/.test(k)
              ? 'ip'
              : /ip$/.test(k)
                ? 'cidr'
                : 'w',
    };
  }
  const checkVal = (ty, v) => {
    v = String(v ?? '').trim();
    if (!v) return 'Champ obligatoire';
    if (ty === 'ip' && ip2n(v) == null) return 'Adresse IPv4 attendue';
    if (ty === 'n' && !/^\d+$/.test(v)) return 'Nombre attendu';
    if (ty === 'host' && !/^[A-Za-z][\w-]*$/.test(v)) return 'Nom invalide';
    if (ty === 'if' && !normIf(v)) return "Nom d'interface attendu";
    if (ty === 'cidr' && (!prefix(v) || prefix(v).f !== 4 || +v.split('/')[1] < 8)) return 'Format attendu : 192.0.2.1/30';
    if (ty === 'cidr6' && (!prefix(v) || prefix(v).f !== 6)) return 'Format attendu : 2001:db8:3:10::1/64';
    return null;
  };
  // Pousse un device template vers plusieurs équipements. rows : [{ id: châssis ou nom, vars }].
  // Renvoie { bad: { id: { variable: message } } } ou { err } ou { task }. Un équipement qui perd vManage revient à sa configuration précédente.
  function push(L, name, rows, title = 'Push Feature Template Configuration') {
    const d = dtOf(L, name);
    if (!d || !rows.length) return { err: 'Template ou équipement inconnu' };
    const txt = dtText(L, d),
      need = varsOf(txt),
      bad = {},
      add = (id, k, m) => ((bad[id] ||= {})[k] = m),
      sysVar = need.find(k => /system_ip$/.test(k)),
      ips = rows.map(r => r.vars[sysVar]);
    rows.forEach((r, i) => {
      const e = dev(L, r.id);
      if (!e) return add(r.id, '_', 'Équipement inconnu');
      for (const k of need) {
        const m = checkVal(varInfo(L, d, k).ty, r.vars[k]);
        if (m) add(r.id, k, m);
      }
      const s = sysVar && r.vars[sysVar];
      if (s && (ips.indexOf(s) !== i || edgesOf(L).some(x => x !== e && !rows.some(q => dev(L, q.id) === x) && leaf(x.cfg.system, 'system-ip') === s)))
        add(r.id, sysVar, 'System IP déjà utilisé');
    });
    if (Object.keys(bad).length) return { bad };
    const out = [];
    for (const r of rows) {
      const e = dev(L, r.id),
        k = L.st.mgr.list.find(x => x.chassis === e.chassis),
        vars = { ...r.vars },
        old = e.cfg,
        was = e.managed,
        on = () => L.c.ctl[e.name].conns.some(c => c.type === 'vmanage');
      let text = expand(fill(txt, vars)),
        tree;
      try {
        tree = parse(EDGE, text);
      } catch (x) {
        out.push({ dev: k.host || e.name, st: 'Failure', msg: 'Failed to update configuration - ' + x.message });
        continue;
      }
      if (!on()) {
        e.pend = { dt: name, text };
        Object.assign(k, { tpl: name, vars, host: leaf(tree, 'hostname') || k.host });
        out.push({ dev: k.host, st: 'Done - Scheduled', msg: 'Device is offline. Configuration will be pushed when the device comes online' });
        continue;
      }
      e.cfg = tree;
      e.managed = name;
      compute(L);
      if (!on()) {
        e.cfg = old;
        e.managed = was;
        compute(L);
        out.push({ dev: k.host || e.name, st: 'Failure', msg: 'Failed to update configuration - Device lost connectivity to vManage; configuration rolled back' });
        continue;
      }
      Object.assign(k, { tpl: name, vars, host: leaf(tree, 'hostname') || k.host });
      out.push({ dev: k.host, st: 'Success', msg: 'Done - ' + title });
    }
    audit(L, `Template ${name} poussé vers ${out.map(o => o.dev).join(', ')}`, 'template');
    compute(L);
    return { task: task(L, title, out) };
  }
  const attach = (L, tpl, id, vars) => push(L, tpl, [{ id, vars }]);
  const attached = (L, name) => L.st.mgr.list.filter(k => k.tpl === name);
  function detach(L, id) {
    const e = dev(L, id);
    if (!e || (!e.managed && !e.pend)) return;
    const k = L.st.mgr.list.find(x => x.chassis === e.chassis);
    e.managed = e.pend = null;
    k.tpl = null;
    audit(L, `Template détaché de ${e.name}`, 'template');
    L.rev++;
  }
  // Enregistre un template ; les équipements attachés reçoivent aussitôt la nouvelle version, sauf s'il leur manque une variable (need)
  function saveTpl(L, kind, t) {
    const list = L.st.mgr[kind],
      i = list.findIndex(x => x.name === t.name),
      dts = () => (kind === 'dt' ? [t.name] : L.st.mgr.dt.filter(d => partNames(d).includes(t.name)).map(d => d.name)),
      old = i < 0 ? null : list[i];
    if (old && kind === 'ft' && old.type !== t.type) return { err: 'Ce nom existe déjà pour un autre type.' };
    if (old) list[i] = { ...clone(t), t: Date.now() };
    else list.push({ ...clone(t), t: Date.now() });
    audit(L, `${kind === 'ft' ? 'Feature' : 'Device'} template ${t.name} enregistré`, 'template');
    L.rev++;
    const tasks = [];
    for (const n of dts()) {
      const a = attached(L, n);
      if (!a.length) continue;
      const r = push(
        L,
        n,
        a.map(k => ({ id: k.chassis, vars: k.vars })),
      );
      if (r.bad) return { need: { dt: n, ids: a.map(k => k.chassis), bad: r.bad } };
      if (r.task) tasks.push(r.task);
    }
    return { ok: true, task: tasks[0] };
  }
  function dropTpl(L, kind, n) {
    const used = kind === 'ft' ? L.st.mgr.dt.some(d => partNames(d).includes(n)) : attached(L, n).length;
    if (used) return kind === 'ft' ? 'Ce feature template est utilisé par un device template.' : 'Des équipements sont encore attachés à ce device template.';
    L.st.mgr[kind] = L.st.mgr[kind].filter(x => x.name !== n);
    L.rev++;
    return null;
  }
  // ---------------------------------------------------------------- vManage : Cloud onRamp for Multicloud
  function tagVpc(L, id, tag) {
    const v = L.st.mgr.cloud.vpcs.find(x => x.id === id);
    if (!v) return;
    v.tag = tag || null;
    audit(L, `VPC ${v.name} : tag ${tag || 'retiré'}`, 'multicloud');
    compute(L);
  }
  function mapTag(L, vpn, tag, on) {
    const M = L.st.mgr.cloud.map,
      l = new Set(M[vpn] || []);
    on ? l.add(tag) : l.delete(tag);
    M[vpn] = [...l];
    audit(L, `Intent Management : VPN ${vpn} ${on ? 'reliée au' : 'séparée du'} tag ${tag}`, 'multicloud');
    compute(L);
  }

  // Politique centralisée de vManage → configuration envoyée aux vSmarts
  function compile(D) {
    const o = ['policy'],
      used = { site: new Set(), vpn: new Set(), app: new Set(), tloc: new Set() },
      ap = {},
      add = (s, l) => {
        (ap[s] ||= []).push(l);
        used.site.add(s);
      };
    for (const r of D.aar || [])
      for (const s of r.seqs)
        if (s.sla) {
          const c = (D.sla || {})[s.sla];
          if (c && !o.includes(' sla-class ' + s.sla))
            o.push(' sla-class ' + s.sla, ...['loss', 'latency', 'jitter'].filter(k => c[k] !== '' && c[k] != null).map(k => `  ${k} ${c[k]}`));
        }
    for (const r of D.aar || []) {
      used.vpn.add(r.vpn);
      o.push(' app-route-policy ' + r.name, '  vpn-list ' + r.vpn);
      r.seqs.forEach((s, i) => {
        o.push(`   sequence ${i * 10 + 1}`, '    match');
        if (s.app) {
          used.app.add(s.app);
          o.push('     app-list ' + s.app);
        }
        if (s.dscp !== '' && s.dscp != null) o.push('     dscp ' + s.dscp);
        o.push('    action', `     sla-class ${s.sla}${s.strict ? ' strict' : ''}${s.color ? ' preferred-color ' + s.color : ''}`);
        if (s.backup) o.push('     backup-sla-preferred-color ' + s.backup);
      });
      if (r.sites) add(r.sites, 'app-route-policy ' + r.name);
    }
    for (const t of D.topo || []) {
      if (t.kind === 'hub') {
        used.site.add(t.hubs);
        used.vpn.add(t.vpn);
        o.push(
          ' control-policy ' + t.name,
          '  sequence 1',
          '   match route',
          '    vpn-list ' + t.vpn,
          '    site-list ' + t.hubs,
          '   action accept',
          '  sequence 11',
          '   match tloc',
          '    site-list ' + t.hubs,
          '   action accept',
          '  default-action reject',
        );
        add(t.spokes, `control-policy ${t.name} out`);
      }
      if (t.kind === 'mesh') {
        used.site.add(t.sites);
        used.vpn.add(t.vpn);
        o.push(
          ' control-policy ' + t.name,
          '  sequence 1',
          '   match route',
          '    vpn-list ' + t.vpn,
          '    site-list ' + t.sites,
          '   action accept',
          '  sequence 11',
          '   match tloc',
          '    site-list ' + t.sites,
          '   action accept',
          '  default-action reject',
        );
        add(t.sites, `control-policy ${t.name} out`);
      }
      if (t.kind === 'member') {
        used.vpn.add(t.vpn);
        o.push(' vpn-membership ' + t.name, '  sequence 10', '   match', '    vpn-list ' + t.vpn, '   action accept', '  default-action reject');
        add(t.sites, 'vpn-membership ' + t.name);
      }
    }
    o.push(' lists');
    const it = { site: 'site-id', vpn: 'vpn', app: 'app' };
    for (const k of ['app', 'site', 'vpn'])
      for (const n of used[k]) if (n) o.push(`  ${k}-list ${n}`, ...(((D.lists || {})[k] || {})[n] || []).map(v => `   ${it[k]} ${v}`));
    o.push('apply-policy');
    for (const [s, l] of Object.entries(ap)) o.push(' site-list ' + s, ...l.map(x => '  ' + x));
    return o.join('\n');
  }
  function policyErrors(L, D) {
    const e = [];
    if (!/^[\w-]{1,127}$/.test(D.name || '')) e.push('Le nom de la politique est obligatoire (lettres, chiffres, tiret, souligné).');
    if (!(D.topo || []).length && !(D.aar || []).length) e.push('Ajoute au moins une topologie ou une règle de trafic.');
    for (const t of D.topo || []) if ((t.kind === 'hub' && !t.spokes) || (t.kind !== 'hub' && !t.sites)) e.push(`« ${t.name} » n'est appliquée à aucune liste de sites.`);
    for (const r of D.aar || []) if (!r.sites) e.push(`« ${r.name} » n'est appliquée à aucune liste de sites.`);
    return e;
  }
  const pol = (L, n) => L.st.mgr.policies.find(p => p.name === n);
  function savePolicy(L, D) {
    const d = { ...clone(D), lists: clone(L.st.mgr.lists), sla: clone(L.st.mgr.sla) },
      i = L.st.mgr.policies.findIndex(p => p.name === d.name);
    if (i < 0) L.st.mgr.policies.push({ name: d.name, desc: d.desc || '', active: false, def: d, t: Date.now() });
    else {
      Object.assign(L.st.mgr.policies[i], { def: d, desc: d.desc || '', t: Date.now() });
    }
    audit(L, `Politique centralisée ${d.name} enregistrée`, 'policy');
    L.rev++;
    if (i >= 0 && L.st.mgr.policies[i].active) activate(L, d.name);
  }
  function activate(L, n) {
    const p = pol(L, n);
    if (!p) return { err: 'Politique inconnue' };
    const cli = CTLS.filter(k => !L.st.ctl[k].managed);
    if (cli.length)
      return {
        err: `Impossible : ${cli.join(' et ')} n'${cli.length > 1 ? 'ont' : 'a'} pas de template attaché (mode CLI). La politique doit être poussée par vManage.`,
      };
    for (const q of L.st.mgr.policies) q.active = q === p;
    for (const k of CTLS) {
      const c = L.st.ctl[k].cfg;
      delete c.policy;
      delete c['apply-policy'];
      parse(CTLG, compile(p.def), c);
    }
    audit(L, `Politique ${n} activée`, 'policy');
    compute(L);
    return {
      task: task(
        L,
        'Push vSmart Policy',
        CTLS.map(k => ({ dev: k, st: 'Success', msg: 'Done - Push vSmart Policy' })),
      ),
    };
  }
  function deactivate(L, n) {
    const p = pol(L, n);
    if (!p || !p.active) return;
    p.active = false;
    for (const k of CTLS) {
      delete L.st.ctl[k].cfg.policy;
      delete L.st.ctl[k].cfg['apply-policy'];
    }
    audit(L, `Politique ${n} désactivée`, 'policy');
    compute(L);
    return {
      task: task(
        L,
        'Push vSmart Policy',
        CTLS.map(k => ({ dev: k, st: 'Success', msg: 'Done - Policy deactivated' })),
      ),
    };
  }
  const record = (L, k, o = {}) => {
    L.st.ev.push({ k, ...o });
    if (L.st.ev.length > 300) L.st.ev.shift();
  };

  // ---------------------------------------------------------------- création, sauvegarde, restauration
  // Une définition de mission fournit world() → { edges: { nom: { chassis, serial, cfg, links, … } }, nbrs, cloud, ctl, ft, dt, lists, policies, extra }
  const ctlText = (k, extra) =>
    `system\n host-name ${k}\n system-ip ${CTRL[k].sys}\n site-id 1000\n organization-name "${ORG}"\n vbond ${FQDN}\nomp\n graceful-restart\n${extra || ''}`;
  function createLab(lab) {
    const w = lab.world(),
      L = { id: lab.id, st: { edges: {}, ctl: {}, nbrs: clone(w.nbrs || []), mgr: null, t: {}, flap: {}, ev: [], booted: false }, R: {}, ui: {}, rev: 0 };
    for (const [n, e] of Object.entries(w.edges))
      L.st.edges[n] = {
        name: n,
        chassis: e.chassis,
        serial: e.serial,
        model: e.model || 'C8000v',
        token: e.token || null,
        rootca: e.rootca !== false,
        active: e.active !== false,
        managed: e.managed || null,
        pend: null,
        links: clone(e.links),
        cfg: parse(EDGE, e.cfg),
        files: e.files || [],
        hop: 0,
        rk: 0,
        log: [],
      };
    for (const k of CTLS) L.st.ctl[k] = { name: k, managed: w.ctlManaged ? 'vSmart-CLI' : null, cfg: parse(CTLG, ctlText(k, (w.ctl || {})[k] ?? (w.ctl || {}).all)) };
    L.st.mgr = {
      list: Object.entries(w.edges).map(([n, e]) => ({
        chassis: e.chassis,
        serial: e.serial,
        model: e.model || 'C8000v',
        host: leaf(L.st.edges[n].cfg, 'hostname') || '',
        valid: e.valid || 'valid',
        tpl: e.managed || null,
        vars: e.vars || {},
      })),
      pushed: {},
      ft: clone(w.ft || []),
      dt: clone(w.dt || []),
      lists: clone(w.lists || { site: {}, vpn: {}, app: {} }),
      sla: clone(w.sla || {}),
      policies: [],
      cloud: w.cloud ? clone(w.cloud) : null,
      alarms: [],
      audit: [],
      tasks: [],
      tid: 100,
    };
    for (const x of w.extra || []) L.st.mgr.list.push({ valid: 'valid', host: '', tpl: null, vars: {}, ...x });
    for (const k of L.st.mgr.list) {
      const e = Object.values(w.edges).find(x => x.chassis === k.chassis) || (w.extra || []).find(x => x.chassis === k.chassis);
      if (e.pushed !== null) L.st.mgr.pushed[k.chassis] = e.pushed || k.valid;
    }
    for (const p of w.policies || []) {
      L.st.mgr.policies.push({ name: p.name, desc: p.desc || '', active: false, def: clone(p), t: Date.now() - 86400000 });
      if (p.active) activate(L, p.name);
    }
    L.st.mgr.tasks = [];
    L.st.mgr.audit = [];
    L.st.booted = false;
    L.st.t = {};
    compute(L);
    for (const r of Object.keys(lab.routers || {})) L.R[r] = { out: [] };
    return L;
  }
  const snapshot = L => JSON.stringify({ st: L.st, ui: L.ui });
  function restore(lab, snap) {
    const o = typeof snap === 'string' ? JSON.parse(snap) : snap,
      L = { id: lab.id, st: o.st, ui: o.ui || {}, R: {}, rev: 0 };
    L.mute = true;
    compute(L);
    L.mute = false;
    for (const r of Object.keys(lab.routers || {})) L.R[r] = { out: [] };
    return L;
  }

  // ---------------------------------------------------------------- aides des objectifs
  const api = {
    E: (L, n) => L.st.edges[n],
    cfg: (L, n) => L.st.edges[n].cfg,
    sys: (L, n, k) => leaf(L.st.edges[n].cfg.system, k),
    leaf,
    leaves,
    subs,
    has,
    ctl: (L, n, type) => L.c.ctl[n].conns.filter(c => c.state === 'up' && (!type || c.type === type)).length,
    omp: (L, n) => L.c.omp[n].length,
    tl: (L, n, color) => L.c.tl[n].find(t => t.color === color),
    bfd: (L, a, b, color) => L.c.bfd[a].filter(s => s.up && s.b.e === b && (!color || s.a.color === color)).length,
    anyBfd: (L, a, b) => L.c.bfd[a].some(s => s.b.e === b),
    down: (L, a) => L.c.bfd[a].filter(s => !s.up).length,
    // Route de la table d'une VPN, au format « 10.1.0.0/16 » ou « 2001:db8:1::/48 », et sa source
    rib: (L, n, vpn, p) => (L.c.rib[n][vpn] || []).find(r => pkey(r) === pkey(prefix(p))),
    route: (L, n, vpn, p) => (L.c.rib[n][vpn] || []).find(r => r.code === 'm' && pkey(r) === pkey(prefix(p))),
    sent: (L, n, vpn, p) => L.c.orig[n].find(r => r.vpn === +vpn && pkey(r) === pkey(prefix(p))),
    learnt: (L, id, p) => (L.c.cross[id] || []).filter(r => pkey(r) === pkey(prefix(p))),
    nb: (L, id, en, f = 4) => {
      const n = nbById(L, id);
      return nbAt(n, en).map(a => nbState(L, n, a, f))[0];
    },
    path,
    both,
    split,
    hold,
    hellos,
    sgt,
    whatIf,
    ran: (L, r, re) => L.st.ev.some(e => e.k === 'cmd' && (!r || e.r === r) && re.test(e.c)),
    did: (L, k, f) => L.st.ev.some(e => e.k === k && (!f || f(e))),
    valid: (L, h) => (L.st.mgr.list.find(k => k.chassis === h || k.host === h) || {}).valid,
    synced,
    setValidity,
    sendToControllers,
    attach,
    push,
    saveTpl,
    tagVpc,
    mapTag,
    savePolicy,
    activate,
    record,
    pol: (L, k) => L.st.ctl[k].cfg,
    active: L => L.st.mgr.policies.find(p => p.active),
    saveList: (L, k, n, v) => {
      L.st.mgr.lists[k][n] = v;
      L.rev++;
    },
    saveSla: (L, n, v) => {
      L.st.mgr.sla[n] = v;
      L.rev++;
    },
  };

  Object.assign(NS, {
    ip2n,
    n2ip,
    len2mask,
    mask2len,
    net,
    pfx,
    pad,
    lpad,
    two,
    clone,
    dur,
    hms,
    hash,
    stamp,
    addr,
    astr,
    prefix,
    pstr,
    pkey,
    covers,
    cmpP,
    has,
    ORG,
    PRIVATE,
    PUBLIC,
    COLORS,
    APPS,
    VPNS,
    FQDN,
    CTRL,
    CTLS,
    SITES,
    ERR,
    EDGE,
    CTLG,
    SVC_ON,
    normIf,
    abbr,
    lex,
    findCmd,
    put,
    parse,
    text,
    leaf,
    leaves,
    subs,
    starts,
    ifInfo,
    ifNames,
    ifs,
    statics,
    tlocs,
    transport,
    vrfs,
    afOn,
    connected,
    allows,
    peState,
    bgpAs,
    bgpNode,
    bgpNets,
    nbAt,
    nbState,
    nbNets,
    nbById,
    nbKnows,
    learn,
    overlayAs,
    siteOf,
    ipsecOf,
    isPriv,
    encOf,
    orank,
    listOf,
    siteIn,
    vpnIn,
    applied,
    seqs,
    slaOf,
    meets,
    aarRule,
    compute,
    since,
    lpm,
    tunnelsTo,
    share,
    split,
    path,
    both,
    hold,
    hellos,
    spi,
    sgt,
    whatIf,
    edgesOf,
    dev,
    audit,
    setValidity,
    sendToControllers,
    synced,
    FTYPES,
    ftText,
    dtText,
    dtOf,
    ftOf,
    partNames,
    varsOf,
    varInfo,
    checkVal,
    fill,
    expand,
    push,
    attach,
    attached,
    detach,
    saveTpl,
    dropTpl,
    tagVpc,
    mapTag,
    compile,
    policyErrors,
    savePolicy,
    activate,
    deactivate,
    record,
    createLab,
    snapshot,
    restore,
    api,
  });
})(typeof window !== 'undefined' ? window : globalThis);

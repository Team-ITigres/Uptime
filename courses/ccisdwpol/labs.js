/* Uptime — cours CCIE SD-WAN, politiques : les 8 missions (G.LABS). Sept se font au terminal ; la 4 dans vManage.
   Chaque objectif lit l'overlay calculé par sim.js, jamais la frappe. Le générateur de monde (NS.edgeCfg, NS.device, NS.world) accepte toute autre mission. */
(function (G) {
  'use strict';
  const NS = G.CPOL,
    { n2ip, len2mask, FQDN, ORG, VPNS } = NS;

  // ---------------------------------------------------------------- générateur de configuration d'un WAN Edge d'Aurora
  const am = c => { const [a, l] = c.split('/'); return `${a} ${n2ip(len2mask(+l))}`; };
  // Interfaces : 1 Internet, 2 MPLS, 3 à 5 et 7 LAN (VPN 10, 20, 30, 40), 6 boîtier 5G
  const IFN = { inet: 1, mpls: 2, lte: 6 },
    COL = { inet: 'biz-internet', mpls: 'mpls restrict', lte: 'lte' },
    LAN = { 10: 3, 20: 4, 30: 5, 40: 7 },
    DSC = { inet: 'Internet', mpls: 'MPLS Ondalis', lte: 'Boitier 5G' };
  /* o : { host, sys, site, wan: { inet: { ip, gw, color, enc, tint: [lignes du tunnel], ifx: [lignes d'interface] } }, nat: vrai si l'interface Internet traduit (DIA),
       lan: { 10: [ipv4, ipv6] }, no6: [VPN sans IPv6], adv, adv6: { vpn: [mots de « advertise »] }, omp, stat: [routes de VRF], sdif: { n: [lignes sous « sdwan interface »] }, extra : lignes ajoutées } */
  function edgeCfg(o) {
    const w = Object.entries(o.wan || {}), gi = n => 'GigabitEthernet' + n, no6 = o.no6 || [], sd = o.sdif || {},
      L = ['hostname ' + o.host, 'system', ` system-ip ${o.sys}`, ` site-id ${o.site}`, ` organization-name "${o.org || ORG}"`, ` vbond ${o.vbond || FQDN}`, 'ip name-server 9.9.9.9'];
    for (const v of Object.keys(o.lan)) L.push('vrf definition ' + v, ' description ' + VPNS[v], ' address-family ipv4', no6.includes(v) ? '' : ' address-family ipv6');
    for (const [k, x] of w) {
      const i = gi(IFN[k]), n = o.nat && k !== 'mpls';
      if (!x.dhcp) L.push(`ip route 0.0.0.0 0.0.0.0 ${x.gw}`);
      L.push(`interface ${i}`, ' description ' + DSC[k], x.dhcp ? ' ip address dhcp' : ' ip address ' + am(x.ip), n ? ' ip nat outside' : '', ...(x.ifx || []));
      if (n) L.push(`ip nat inside source list nat-dia-vpn-hop-access-list interface ${i} overload`);
      L.push(`interface Tunnel${IFN[k]}`, ` ip unnumbered ${i}`, ` tunnel source ${i}`, ' tunnel mode sdwan');
    }
    for (const [v, a] of Object.entries(o.lan)) if (a[0]) L.push(`interface ${gi(LAN[v])}`, ` description LAN ${VPNS[v]}`, ` vrf forwarding ${v}`, ' ip address ' + am(a[0]), a[1] && !no6.includes(v) ? ' ipv6 address ' + a[1] : '');
    for (const s of o.stat || []) L.push('ip route vrf ' + s);
    L.push('sdwan', ...(o.svc || []));
    for (const [k, x] of w) L.push(` interface ${gi(IFN[k])}`, '  tunnel-interface', `   encapsulation ${x.enc || 'ipsec'}`, `   color ${x.color || COL[k]}`, ...(x.tint || []).map(t => '   ' + t), ...(sd[IFN[k]] || []).map(t => '  ' + t));
    for (const [n, l] of Object.entries(sd)) if (!w.some(([k]) => IFN[k] === +n)) L.push(` interface ${gi(n)}`, ...l.map(t => '  ' + t));
    L.push(' omp', '  graceful-restart', ...(o.omp || []).map(x => '  ' + x));
    const all = Object.fromEntries(Object.keys(o.lan).map(v => [v, ['connected']]));
    for (const [f, a] of [[4, { ...all, ...o.adv }], [6, { ...all, ...o.adv6 }]]) for (const [v, l] of Object.entries(a)) if (l.length && !(f === 6 && no6.includes(v))) L.push(`  address-family ipv${f} vrf ${v}`, ...l.map(x => '   advertise ' + x));
    return [...L, ...(o.extra || [])].filter(Boolean).join('\n');
  }
  const uid = n => `C8K-${n}`,
    v6 = (s, v, h = 1) => `2001:db8:${s}:${v}::${h}/64`,
    lan = (s, l, h = 1) => Object.fromEntries(l.map(v => [v, [`10.${s}.${v}.${h}/24`, v6(s, v, h)]]));
  const BUR = ['10', '20'];
  const DB = {
    'SIEGE-E1': { id: { chassis: uid('7A1D0C10-3B52-4E0E-9C11-1D0A5B7F1001'), serial: '5C1A2B01' }, sys: '10.255.0.1', site: 100, s: 1, h: 2, wan: { inet: { ip: '198.51.100.2/29', gw: '198.51.100.1' }, mpls: { ip: '172.16.1.2/30', gw: '172.16.1.1' } }, perf: { inet: { lat: 6, jit: 2 }, mpls: { lat: 9, jit: 1 } } },
    'SIEGE-E2': { id: { chassis: uid('7A1D0C10-3B52-4E0E-9C11-1D0A5B7F1002'), serial: '5C1A2B02' }, sys: '10.255.0.2', site: 100, s: 1, h: 3, wan: { inet: { ip: '198.51.100.3/29', gw: '198.51.100.1' }, mpls: { ip: '172.16.1.6/30', gw: '172.16.1.5' } }, perf: { inet: { lat: 6, jit: 2 }, mpls: { lat: 9, jit: 1 } } },
    'STADE-E1': { id: { chassis: uid('B47E2C10-61AD-4F0B-8E44-2A6D90C32001'), serial: '5C1A2B21' }, sys: '10.255.0.21', site: 200, s: 2, h: 1, wan: { inet: { ip: '198.51.100.18/29', gw: '198.51.100.17' }, mpls: { ip: '172.16.2.2/30', gw: '172.16.2.1' } }, perf: { inet: { lat: 11, jit: 4 }, mpls: { lat: 8, jit: 1 } } },
    'BOUT-E1': { id: { chassis: uid('C2A90F3E-77D4-4B19-A0C5-11F8E4D73001'), serial: '5C1A2B31' }, sys: '10.255.0.31', site: 300, s: 3, h: 1, wan: { inet: { ip: '192.168.1.2/24', gw: '192.168.1.1', nat: 'port-restricted', pub: '203.0.113.131' }, mpls: { ip: '172.16.3.2/30', gw: '172.16.3.1' }, lte: { ip: '192.168.8.2/24', gw: '192.168.8.1', nat: 'port-restricted', pub: '203.0.113.132' } }, perf: { inet: { lat: 13, jit: 5 }, mpls: { lat: 10, jit: 2 }, lte: { lat: 38, jit: 14 } } },
    'BOUT-LY': { id: { chassis: uid('C2A90F3E-77D4-4B19-A0C5-11F8E4D73101'), serial: '5C1A2B41' }, sys: '10.255.0.41', site: 310, s: 4, h: 1, wan: { inet: { ip: '198.51.100.42/29', gw: '198.51.100.41' }, mpls: { ip: '172.16.5.2/30', gw: '172.16.5.1' }, lte: { dhcp: 1, ip: '192.168.8.12/24', gw: '192.168.8.1', nat: 'port-restricted', pub: '203.0.113.142' } }, perf: { inet: { lat: 14, jit: 5 }, mpls: { lat: 11, jit: 2 }, lte: { lat: 41, jit: 15 } } },
    'BOUT-LI': { id: { chassis: uid('C2A90F3E-77D4-4B19-A0C5-11F8E4D73201'), serial: '5C1A2B51' }, sys: '10.255.0.51', site: 320, s: 5, h: 1, wan: { inet: { ip: '198.51.100.50/29', gw: '198.51.100.49' } }, perf: { inet: { lat: 12, jit: 4 } } },
    'ENTREPOT-E1': { id: { chassis: uid('E61B4D88-3C0F-4A7D-B2E9-70AA5C194001'), serial: '5C1A2B61' }, sys: '10.255.0.61', site: 400, s: 6, h: 1, wan: { inet: { ip: '198.51.100.34/29', gw: '198.51.100.33' }, mpls: { ip: '172.16.4.2/30', gw: '172.16.4.1' } }, perf: { inet: { lat: 15, jit: 6 }, mpls: { lat: 12, jit: 2 } } },
  };
  /* Un équipement du monde : valeurs de DB plus retouches.
     o : { only: [transports], wan: { inet: {…} }, vpn: [VPN du LAN], lan, perf, x: options d'edgeCfg, cfg: texte complet, st: état } */
  function device(n, o = {}) {
    const d = DB[n],
      wan = {},
      links = {};
    for (const k of o.only || Object.keys(d.wan).filter(x => x !== 'lte')) wan[k] = { ...d.wan[k], ...((o.wan || {})[k] || {}) };
    for (const [k, x] of Object.entries(wan)) links['GigabitEthernet' + IFN[k]] = { net: k === 'mpls' ? 'mpls' : 'inet', gw: x.gw, nat: x.nat || null, pub: x.pub || null, block: x.block || [], perf: { ...d.perf[k], ...((o.perf || {})[k] || {}) }, ...(x.dhcp ? { dhcp: { ip: x.ip.split('/')[0], len: +x.ip.split('/')[1] } } : {}) };
    for (const v of [3, 4, 5, 7]) links['GigabitEthernet' + v] = { lan: 1 };
    const cfg = o.cfg != null ? o.cfg : edgeCfg({ host: n, sys: d.sys, site: d.site, wan, lan: o.lan || lan(d.s, o.vpn || BUR, d.h), ...o.x });
    return { ...d.id, model: 'C8000v', links, cfg, ...o.st };
  }
  // names : équipements ; o : retouches par équipement ; more : { nbrs, svcs, flows, ctl, lists, sla, policies, ctlManaged }
  const world = (names, o = {}, more = {}) => () => ({ edges: Object.fromEntries(names.map(n => [n, device(n, o[n])])), ...more });

  // ---------------------------------------------------------------- raccourcis des objectifs
  const T1 = 'GigabitEthernet',
    NET = '192.0.2.80', // un serveur quelconque d'Internet
    ip = (n, v, h = 10) => `10.${DB[n].s}.${v}.${h}`,
    i6 = (n, v, h = 10) => `2001:db8:${DB[n].s}:${v}::${h}`;
  const two = (L, a, b, v, f) => NS.both(L, a, b, v, ip(a, v), ip(b, v), f),
    two6 = (L, a, b, v, f) => NS.both(L, a, b, v, i6(a, v), i6(b, v), f),
    ok46 = (L, a, b, v, f) => two(L, a, b, v, f).ok && two6(L, a, b, v, f).ok;
  // Le trajet, dans les deux familles et les deux sens, passe exactement par ces routeurs
  const via = (L, route, v) => { const a = route[0], b = route[route.length - 1], r = [two(L, a, b, v), two6(L, a, b, v)], back = route.slice().reverse().join(); return r.every(x => x.ok && x.x.hops.join() === route.join() && x.y.hops.join() === back); };
  const go = (L, n, v, dst, f = {}) => NS.path(L, n, v, dst, { src: dst.includes(':') ? i6(n, v) : ip(n, v), ...f });
  const colors = p => { const g = p.legs.find(l => l.tun); return p.ok && g ? [...new Set(g.tun.map(b => b.a.color))].sort().join() : ''; };
  const pairs = l => l.flatMap((a, i) => l.slice(i + 1).map(b => [a, b]));
  const none = (L, n, v, dst) => !go(L, n, v, dst).ok;
  const hasPol = L => NS.CTLS.every(k => Object.keys(L.st.ctl[k].cfg['apply-policy'] || {}).length);
  const PLAN = `<p><b>Plan d'adressage</b> : IPv4 <code>10.S.V.0/24</code>, IPv6 <code>2001:db8:S:V::/64</code> ; S = 1 siège, 2 stade, 3 boutique, 4 Lyon, 5 Lille, 6 entrepôt ; V = VPN (10 BUREAUTIQUE, 20 CAISSES, 30 INVITES, 40 IOT).</p>`,
    IDS = `<p><b>Sites</b> : siège 100, stade 200, boutique 300, Lyon 310, Lille 320, entrepôt 400.</p>`,
    SAME = `<p>Les vSmarts sont en mode CLI : ta politique s'écrit sur <b>chacun des deux</b>, à l'identique.</p>`;
  const twice = t => ({ vsmart01: t, vsmart02: t });

  // =================================================================== mission 2 : l'étoile mal dessinée
  const star = o => ['policy', ' lists', '  site-list SIEGE', '   site-id 100', '  site-list SPOKES', '   site-id 200-399', '  tloc-list TLOC-SIEGE', '   tloc 10.255.0.11 color mpls encap ipsec', '   tloc 10.255.0.11 color biz-internet encap ipsec', ' control-policy ETOILE', ...(o.old ? ['  sequence 5', '   match route', '    site-list SPOKES', '   action reject'] : []), '  sequence 20', '   match route', '    site-list SIEGE', '   action accept', '  sequence 30', '   match route', '    site-list SPOKES', '   action accept', '    set', '     tloc-list TLOC-SIEGE', '  default-action reject', 'apply-policy', ' site-list SPOKES', '  control-policy ETOILE out'].join('\n');
  const FIX2 = 'config\npolicy\n lists\n  site-list SPOKES\n   no site-id 200-399\n   site-id 200-499\n   exit\n  tloc-list TLOC-SIEGE\n   no tloc 10.255.0.11 color mpls encap ipsec\n   no tloc 10.255.0.11 color biz-internet encap ipsec\n   tloc 10.255.0.1 color mpls encap ipsec\n   tloc 10.255.0.1 color biz-internet encap ipsec\n   exit\n  exit\n control-policy ETOILE\n  no sequence 5\n  sequence 10\n   match tloc\n    site-list SIEGE\n    exit\n   action accept\ncommit and-quit';

  // =================================================================== mission 3 : deux régions
  const region = (me, other) => ` control-policy REGION-${me}\n  sequence 10\n   match tloc\n    site-list SIEGE\n    exit\n   action accept\n    exit\n   exit\n  sequence 20\n   match tloc\n    site-list ${me}\n    exit\n   action accept\n    exit\n   exit\n  sequence 30\n   match route\n    site-list ${me}\n    exit\n   action accept\n    exit\n   exit\n  sequence 40\n   match route\n    site-list SIEGE\n    tloc-list TLOC-E1\n    exit\n   action accept\n    set\n     preference 200\n     exit\n    exit\n   exit\n  sequence 50\n   match route\n    site-list SIEGE\n    exit\n   action accept\n    exit\n   exit\n  sequence 60\n   match route\n    site-list ${other}\n    exit\n   action accept\n    set\n     tloc-list TLOC-RELAIS\n     exit\n    exit\n   exit\n  default-action reject\n  exit`;

  // =================================================================== mission 4 : ce que vManage contient déjà
  const LISTS4 = { site: { SIEGE: ['100'], BOUTIQUES: ['300-399'], SPOKES: ['200-499'] }, vpn: { BUREAUTIQUE: ['10'], CAISSES: ['20'], INVITES: ['30'] }, app: { 'M365': ['ms-office-365'], VOIX: ['rtp-audio', 'cisco-phone'] }, data: {} };
  const POL4 = { name: 'AURORA-2026', desc: 'Politique en production', topo: [{ kind: 'custom', name: 'CAISSES-ETOILE', def: 'accept', seqs: [{ on: 'route', site: 'SPOKES', vpn: 'CAISSES', act: 'reject' }], out: 'SPOKES' }], aar: [], data: [] };
  const DEF = ['0.0.0.0 0.0.0.0'].map(x => (v, h) => `${v} ${x} 10.1.${v}.${h}`)[0];

  // =================================================================== mission 5 : inspection des caisses
  const INSPECT = ['policy', ' lists', '  site-list SPOKES', '   site-id 200-499', '  site-list BOUTIQUES', '   site-id 300-399', '  site-list ENTREPOT', '   site-id 400', '  vpn-list CAISSES', '   vpn 20', '  tloc-list TLOC-BOUTIQUE', '   tloc 10.255.0.31 color mpls encap ipsec', '   tloc 10.255.0.31 color biz-internet encap ipsec', '  data-prefix-list NET-BOUTIQUE', '   ip-prefix 10.3.20.0/24', ' control-policy INSPECTION', '  sequence 10', '   match route', '    vpn-list CAISSES', '    site-list SPOKES', '   action accept', '    set', '     service FW vpn 20', '  default-action accept', ' data-policy TEST-SOFIANE', '  vpn-list CAISSES', '   sequence 10', '    match', '     destination-data-prefix-list NET-BOUTIQUE', '    action accept', '     count VERS-BOUTIQUE', '     set', '      vpn 20', '      tloc-list TLOC-BOUTIQUE', '   default-action accept', 'apply-policy', ' site-list BOUTIQUES', '  control-policy INSPECTION out', ' site-list ENTREPOT', '  data-policy TEST-SOFIANE from-service'].join('\n');
  const fwc = [{ name: 'fw-caisses', ip: '10.1.20.250', vpn: 20, at: ['SIEGE-E1'] }];
  const ACL5 = ['policy', ' lists', '  data-prefix-list NET-SIEGE', '   ip-prefix 10.1.20.0/24', ' access-list CAISSES-IN', '  sequence 10', '   match', '    destination-port 23', '    protocol 6', '   action drop', '    count TELNET', '  sequence 20', '   match', '    destination-data-prefix-list NET-SIEGE', '   action accept', '    count VERS-SIEGE', '  default-action drop'];

  // =================================================================== mission 6 : la voix
  const VOICE = ['policy', ' lists', '  site-list BOUTIQUES', '   site-id 300-399', '  vpn-list BUREAUTIQUE', '   vpn 10', '  app-list SAUVEGARDE', '   app cifs', ' sla-class VOIX', '  loss 1', '  latency 15', '  jitter 30', ' data-policy SORTIES', '  vpn-list BUREAUTIQUE', '   sequence 10', '    match', '     protocol 17', '    action accept', '     count UDP-INTERNET', '     set', '      local-tloc-list', '       color biz-internet', '       encap ipsec', '   sequence 20', '    match', '     app-list SAUVEGARDE', '    action accept', '     count SAUVEGARDE', '     set', '      local-tloc-list', '       color biz-internet', '       encap ipsec', '   default-action accept', ' app-route-policy VOIX', '  vpn-list BUREAUTIQUE', '   sequence 10', '    match', '     source-ip 0.0.0.0/0', '     dscp 46', '    action', '     count VOIX', '     sla-class VOIX strict preferred-color mpls', 'apply-policy', ' site-list BOUTIQUES', '  data-policy SORTIES from-service', '  app-route-policy VOIX'].join('\n');
  const ACL6 = k => ['policy', ` ${k}access-list LAN-IN`, '  sequence 10', '   match', '    protocol 17', '   action accept', '    count UDP-REMIS-A-ZERO', '    set', '     dscp 0', '  sequence 20', '   match', '    dscp 46', '   action accept', '    count VOIX', '  default-action accept'];
  const V46 = { app: 'rtp-audio', dscp: 46 };
  const GOOD_INET = { loss: 0, lat: 13, jit: 5 };

  // =================================================================== mission 7 : le LAN du siège
  const LABNET = [...Array(8)].map((_, i) => `192.168.${10 + i}.0/24`), LABNET6 = [...Array(4)].map((_, i) => `2001:db8:1:f${i}::/64`);
  const core = nets => ({ id: 'CORE', name: 'CORE', proto: 'bgp', as: 65110, at: [2, 3].map(h => ({ e: 'SIEGE-E' + (h - 1), vpn: 10, ip: '10.1.10.1', ip6: '2001:db8:1:10::1', peerAs: 65100 })), nets: nets.map(p => ({ p })) });
  const coreCfg = ['router bgp 65100', ...['ipv4', 'ipv6'].flatMap(f => { const n = f === 'ipv4' ? '10.1.10.1' : '2001:db8:1:10::1'; return [` address-family ${f} vrf 10`, '  redistribute omp', `  neighbor ${n} remote-as 65110`, `  neighbor ${n} activate`]; })];
  const RP = who => `config-transaction\nip prefix-list SERVEURS seq 5 permit 10.1.64.0/20\nipv6 prefix-list SERVEURS6 seq 5 permit 2001:db8:1:64::/64\nroute-map CORE-IN permit 10\n match ip address prefix-list SERVEURS\n${who ? ' set metric 100\n' : ''} exit\nroute-map CORE-IN permit 20\n match ipv6 address prefix-list SERVEURS6\n${who ? ' set metric 100\n' : ''} exit\n${who ? 'route-map CORE-OUT permit 10\n set as-path prepend 65100 65100\n exit\n' : ''}router bgp 65100\n address-family ipv4 vrf 10\n  neighbor 10.1.10.1 route-map CORE-IN in\n${who ? '  neighbor 10.1.10.1 route-map CORE-OUT out\n' : ''}  exit\n address-family ipv6 vrf 10\n  neighbor 2001:db8:1:10::1 route-map CORE-IN in\n${who ? '  neighbor 2001:db8:1:10::1 route-map CORE-OUT out\n' : ''}commit\nend`;

  // =================================================================== mission 8 : ce qui est déjà en place
  const BASE8 = ['policy', ' lists', '  site-list SPOKES', '   site-id 200-499', '  vpn-list CAISSES', '   vpn 20', ' control-policy CAISSES-ETOILE', '  sequence 10', '   match route', '    site-list SPOKES', '    vpn-list CAISSES', '   action reject', '  default-action accept', 'apply-policy', ' site-list SPOKES', '  control-policy CAISSES-ETOILE in'].join('\n');
  const ACL8 = ['policy', ' access-list CAISSES-IN', '  sequence 10', '   match', '    destination-ip 10.1.2.0/24', '   action accept', '    count VERS-SIEGE', '  default-action drop'];
  const FIX8 = `config
policy
 lists
  site-list SIEGE
   site-id 100
   exit
  site-list BOUTIQUES
   site-id 300-399
   exit
  vpn-list BUREAUTIQUE
   vpn 10
   exit
  vpn-list IOT
   vpn 40
   exit
  vpn-list INVITES
   vpn 30
   exit
  data-prefix-list PRIVE
   ip-prefix 10.0.0.0/8
   ip-prefix 172.16.0.0/12
   ip-prefix 192.168.0.0/16
   exit
  exit
 sla-class VOIX
  loss 1
  latency 150
  jitter 30
  exit
 control-policy PARTAGE-SIEGE
  sequence 10
   match route
    vpn-list IOT
    exit
   action accept
    export-to vpn-list BUREAUTIQUE
    exit
   exit
  default-action accept
  exit
 control-policy PARTAGE-SPOKES
  sequence 10
   match route
    vpn-list BUREAUTIQUE
    exit
   action accept
    export-to vpn-list IOT
    exit
   exit
  default-action accept
  exit
 data-policy INVITES-DIA
  vpn-list INVITES
   sequence 10
    match
     destination-data-prefix-list PRIVE
     exit
    action drop
     count INVITES-VERS-PRIVE
     exit
    exit
   sequence 20
    action accept
     count INVITES-INTERNET
     nat use-vpn 0
     exit
    exit
   default-action drop
   exit
  exit
 app-route-policy VOIX
  vpn-list BUREAUTIQUE
   sequence 10
    match
     dscp 46
     exit
    action
     count VOIX
     sla-class VOIX preferred-color mpls
     exit
    exit
   exit
  exit
 exit
apply-policy
 site-list SIEGE
  control-policy PARTAGE-SIEGE in
  exit
 site-list SPOKES
  no control-policy CAISSES-ETOILE in
  control-policy CAISSES-ETOILE out
  control-policy PARTAGE-SPOKES in
  exit
 site-list BOUTIQUES
  data-policy INVITES-DIA from-service
  app-route-policy VOIX
commit and-quit`;

  G.LABS = [
    // =================================================================== 1
    { id: 'ccisdwpol-1', n: 1, title: 'Les caisses ne se parlent plus', level: 'Fondation', mins: 20, routers: { vsmart01: {}, vsmart02: {}, 'BOUT-E1': {}, 'STADE-E1': {} }, consoles: ['mgr'],
      brief: `<p>Sofiane revient d'un audit : « Une caisse n'a <b>rien</b> à dire à une caisse d'un autre magasin. Aujourd'hui, un seul poste infecté au stade voit toutes les autres. Coupe ça. »</p><p>Karim ajoute : « Et la bureautique ? Les magasins s'appellent entre eux toute la journée. Si tu fais passer ça par le siège, je t'entendrai soupirer d'ici. »</p><ul><li><b>VPN 20</b> : chaque site distant joint les caisses du siège, et <b>aucun</b> autre site distant, en IPv4 comme en IPv6.</li><li><b>VPN 10</b> : rien ne change, les tunnels directs entre sites restent.</li><li>Contrainte : <b>aucune modification sur les WAN Edges</b>.</li></ul>${SAME}${IDS}${PLAN}`,
      world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'BOUT-LI'], {}, { flows: [{ from: 'BOUT-E1', vpn: 10, src: '10.3.10.10', dst: '10.1.10.10', app: 'ssl', n: 40 }] }),
      objectives: [
        { t: 'La boutique n\'a plus de route vers les caisses du stade ni de Lille, en IPv4', c: (L, A) => !A.rib(L, 'BOUT-E1', 20, '10.2.20.0/24') && !A.rib(L, 'BOUT-E1', 20, '10.5.20.0/24') },
        { t: 'Même chose en IPv6', c: (L, A) => !A.rib(L, 'BOUT-E1', 20, '2001:db8:2:20::/64') && !A.rib(L, 'BOUT-E1', 20, '2001:db8:5:20::/64') },
        { t: 'Aucun site distant n\'atteint les caisses d\'un autre site distant, même par un détour', c: L => pairs(['STADE-E1', 'BOUT-E1', 'BOUT-LI']).every(([a, b]) => [[a, b], [b, a]].every(([x, y]) => none(L, x, 20, ip(y, 20)) && none(L, x, 20, i6(y, 20)))) },
        { t: 'Isolées entre elles, les caisses joignent toujours le siège', c: (L, A) => !A.rib(L, 'STADE-E1', 20, '10.3.20.0/24') && ['STADE-E1', 'BOUT-E1', 'BOUT-LI'].every(n => ok46(L, n, 'SIEGE-E1', 20)) },
        { t: 'Les deux vSmarts portent la même politique, et l\'un suffit si l\'autre tombe', c: (L, A) => hasPol(L) && A.same(L) && A.whatIf(L, { ctl: ['vsmart01'] }).c.rib['BOUT-E1'][20].every(r => NS.pstr(r) !== '10.2.20.0/24') },
        { t: 'Rien de cassé : bureautique directe entre tous les sites, WAN Edges intacts', c: (L, A) => A.untouched(L) && pairs(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'BOUT-LI']).every(([a, b]) => via(L, [a, b], 10)) },
      ],
      hints: ['Ce que tu veux supprimer, c\'est une <b>information</b> (une route), pas un paquet. Quelle famille de politiques agit sur les annonces ? Et si tu coupais les TLOC, que deviendrait la bureautique ?', 'Une séquence qui reconnaît deux critères à la fois : l\'origine de la route et sa VPN. Tout le reste doit passer : pense à l\'action par défaut.', 'Le sens se lit depuis le vSmart. Si tu refuses les routes des sites distants à leur <b>arrivée</b> sur le vSmart, qui d\'autre les perd ?', 'Listes : <code>site-list SPOKES</code> (200-499) et <code>vpn-list CAISSES</code> (20). <code>control-policy</code> : <code>match route</code> avec les deux listes, <code>action reject</code>, puis <code>default-action accept</code>. Application : <code>site-list SPOKES</code>, <code>control-policy … out</code>. Sur les deux vSmarts.'],
      solutionSteps: ['Créer les listes de sites et de VPN sur vsmart01.', 'Écrire une control policy qui refuse les routes de la VPN 20 nées dans un site distant, et accepte tout le reste.', 'L\'appliquer aux sites distants, en sortie du vSmart.', 'Recopier sur vsmart02, puis contrôler les tables de la boutique et du stade.'],
      solution: {
        vsmart01: 'show omp routes vpn 20\nconfig\npolicy\n lists\n  site-list SPOKES\n   site-id 200-499\n   exit\n  vpn-list CAISSES\n   vpn 20\n   exit\n  exit\n control-policy CAISSES-ETOILE\n  sequence 10\n   match route\n    site-list SPOKES\n    vpn-list CAISSES\n    exit\n   action reject\n   exit\n  default-action accept\n  exit\n exit\napply-policy\n site-list SPOKES\n  control-policy CAISSES-ETOILE out\nshow configuration\ncommit and-quit\ntest policy match control-policy CAISSES-ETOILE site-id 200 vpn-id 20\nshow support omp peer peer-ip 10.255.0.31 | include -pol',
        vsmart02: 'config\npolicy\n lists\n  site-list SPOKES\n   site-id 200-499\n   exit\n  vpn-list CAISSES\n   vpn 20\n   exit\n  exit\n control-policy CAISSES-ETOILE\n  sequence 10\n   match route\n    site-list SPOKES\n    vpn-list CAISSES\n    exit\n   action reject\n   exit\n  default-action accept\n  exit\n exit\napply-policy\n site-list SPOKES\n  control-policy CAISSES-ETOILE out\ncommit and-quit\nshow running-config apply-policy',
        'BOUT-E1': 'enable\nshow ip route vrf 20 omp\nshow ipv6 route vrf 20 omp\nping vrf 20 10.1.20.2\nshow sdwan bfd summary',
        'STADE-E1': 'enable\nshow sdwan omp routes vpn 20 received',
      }, solOrder: ['vsmart01', 'vsmart02', 'BOUT-E1', 'STADE-E1'] },
    // =================================================================== 2
    { id: 'ccisdwpol-2', n: 2, title: 'L\'étoile a perdu ses branches', level: 'Fondation', mins: 30, routers: { vsmart01: {}, vsmart02: {}, 'BOUT-E1': {}, 'ENTREPOT-E1': {}, 'SIEGE-E1': {} }, consoles: ['mgr'],
      brief: `<p>7 h 40, Hugo : « Les magasins n'ont plus <b>rien</b>. Pas de siège, pas de stade, rien. L'entrepôt dit que lui, il voit des tunnels, mais que ça ne marche qu'à moitié. »</p><p>Quentin a poussé hier soir une politique en étoile, écrite à la main sur les deux vSmarts. Le résultat attendu :</p><ul><li>chaque site distant ne monte de tunnels que vers le <b>siège</b> ;</li><li>deux sites distants se joignent quand même, <b>en passant par le siège</b>, en VPN 10 et 20, en IPv4 et en IPv6 ;</li><li>si <b>l'un ou l'autre</b> des vSmarts s'arrête, rien ne change.</li></ul><p>Contraintes : la politique ETOILE reste en place, corrigée ; <b>aucune modification sur les WAN Edges</b>. Plusieurs fautes se masquent : après chaque correction, relis l'état.</p>${IDS}${PLAN}<p>System-ip du siège : <b>10.255.0.1</b>.</p>`,
      world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'BOUT-LI', 'ENTREPOT-E1'], {}, { ctl: { vsmart01: star({}), vsmart02: star({ old: 1 }) } }),
      objectives: [
        { t: 'Chaque site distant a tous ses tunnels up vers le siège', c: (L, A) => ['STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'].every(n => A.bfd(L, n, 'SIEGE-E1', 'mpls') > 0 && A.bfd(L, n, 'SIEGE-E1', 'biz-internet') > 0) && A.bfd(L, 'BOUT-LI', 'SIEGE-E1') > 0 },
        { t: 'Chaque site distant joint le siège, VPN 10 et 20, IPv4 et IPv6', c: L => ['STADE-E1', 'BOUT-E1', 'BOUT-LI', 'ENTREPOT-E1'].every(n => [10, 20].every(v => ok46(L, n, 'SIEGE-E1', v))) },
        { t: 'Aucun site distant ne tente de tunnel vers un autre site distant', c: L => ['STADE-E1', 'BOUT-E1', 'BOUT-LI', 'ENTREPOT-E1'].every(n => L.c.bfd[n].length > 0 && L.c.bfd[n].every(b => b.b.site === 100)) },
        { t: 'Boutique et stade se joignent par le siège, à l\'aller et au retour', c: L => [10, 20].every(v => via(L, ['BOUT-E1', 'SIEGE-E1', 'STADE-E1'], v)) },
        { t: 'L\'entrepôt joint aussi la boutique et Lille par le siège', c: L => via(L, ['ENTREPOT-E1', 'SIEGE-E1', 'BOUT-E1'], 10) && via(L, ['ENTREPOT-E1', 'SIEGE-E1', 'BOUT-LI'], 20) },
        { t: 'Un vSmart arrêté, n\'importe lequel : la boutique et l\'entrepôt se joignent encore', c: (L, A) => ['vsmart01', 'vsmart02'].every(k => via(A.whatIf(L, { ctl: [k] }), ['BOUT-E1', 'SIEGE-E1', 'ENTREPOT-E1'], 10)) },
        { t: 'Rien d\'autre n\'a bougé : politique ETOILE toujours appliquée, WAN Edges intacts', c: (L, A) => A.untouched(L) && NS.CTLS.every(k => NS.applied(L.st.ctl[k].cfg, 300, 'control-policy').includes('ETOILE out')) },
      ],
      hints: ['Commence par la boutique : <code>show sdwan omp routes</code> est plein, <code>show sdwan bfd sessions</code> est vide. De quoi un tunnel a-t-il besoin que la boutique n\'a pas reçu ?', 'Le siège répond, mais pas les autres sites : regarde le <b>TLOC IP</b> des routes en <code>Inv,U</code>. Ce system-ip existe-t-il ?', 'L\'entrepôt se comporte autrement que les magasins. Demande au vSmart quelle politique il lui applique : <code>show support omp peer peer-ip 10.255.0.61 | include -pol</code>. Enfin, compare la configuration des deux vSmarts, ligne à ligne.', 'Quatre fautes : aucune séquence n\'accepte les <b>TLOC</b> du siège ; <code>TLOC-SIEGE</code> vise 10.255.0.11 au lieu de 10.255.0.1 ; <code>SPOKES</code> s\'arrête à 399 ; vsmart02 garde une <code>sequence 5</code> qui refuse les routes des sites distants.'],
      solutionSteps: ['Ajouter une séquence <code>match tloc</code>, <code>site-list SIEGE</code>, <code>action accept</code>.', 'Corriger le system-ip dans la liste TLOC-SIEGE.', 'Étendre SPOKES à 200-499 : l\'entrepôt (400) rentre dans le rang.', 'Supprimer la séquence 5 de vsmart02, restée d\'une version antérieure.', 'Vérifier en arrêtant par la pensée chaque vSmart : les deux configurations doivent être identiques.'],
      solution: {
        'BOUT-E1': 'enable\nshow sdwan omp summary\nshow sdwan omp tlocs | tab\nshow sdwan omp routes vpn 10',
        vsmart01: 'show running-config policy\nshow support omp peer peer-ip 10.255.0.61 | include -pol\n' + FIX2,
        vsmart02: 'show running-config policy\n' + FIX2 + '\nshow running-config policy',
        'ENTREPOT-E1': 'enable\nshow sdwan bfd sessions\nping vrf 10 10.3.10.1\ntraceroute vrf 10 10.3.10.1',
      }, solOrder: ['BOUT-E1', 'vsmart01', 'vsmart02', 'ENTREPOT-E1'] },
    // =================================================================== 3
    { id: 'ccisdwpol-3', n: 3, title: 'Deux régions, un relais', level: 'Intermédiaire', mins: 40, routers: { vsmart01: {}, vsmart02: {}, 'BOUT-E1': {}, 'STADE-E1': {}, 'SIEGE-E1': {}, 'SIEGE-E2': {} }, consoles: ['mgr'],
      brief: `<p>Aurora grandit : quarante magasins l'an prochain. Le maillage complet ne passera pas à l'échelle. Karim dessine deux cercles au tableau :</p><ul><li>région <b>NORD</b> : le stade et Lille ;</li><li>région <b>SUD</b> : la boutique, Lyon et l'entrepôt.</li></ul><p>Le cahier des charges :</p><ol><li><b>Dans</b> une région, tunnels et trafic directs.</li><li><b>Entre</b> régions, aucun tunnel : le trafic passe par le siège, dans les deux sens.</li><li>Le siège a deux routeurs. <b>SIEGE-E1</b> (10.255.0.1) porte tout le trafic, <b>SIEGE-E2</b> (10.255.0.2) attend.</li><li>Quentin insiste : « E2 doit prendre le relais si E1 tombe, <b>mais aussi</b> si E1 perd seulement son interface LAN. La dernière fois, E1 était vivant, coupé du LAN, et tout le trafic continuait d'y mourir. »</li><li>IPv4 et IPv6. Aucune modification sur les WAN Edges.</li></ol>${SAME}${IDS}${PLAN}`,
      world: world(['SIEGE-E1', 'SIEGE-E2', 'STADE-E1', 'BOUT-LI', 'BOUT-E1', 'BOUT-LY', 'ENTREPOT-E1']),
      objectives: [
        { t: 'Région NORD : stade et Lille en direct, aucun tunnel vers le SUD', c: L => via(L, ['STADE-E1', 'BOUT-LI'], 10) && ['STADE-E1', 'BOUT-LI'].every(n => L.c.bfd[n].every(b => [100, 200, 320].includes(b.b.site))) },
        { t: 'Région SUD : boutique, Lyon et entrepôt en direct, aucun tunnel vers le NORD', c: L => pairs(['BOUT-E1', 'BOUT-LY', 'ENTREPOT-E1']).every(([a, b]) => via(L, [a, b], 20)) && ['BOUT-E1', 'BOUT-LY', 'ENTREPOT-E1'].every(n => L.c.bfd[n].every(b => [100, 300, 310, 400].includes(b.b.site))) },
        { t: 'Entre régions : passage par SIEGE-E1, à l\'aller et au retour, IPv4 et IPv6', c: L => via(L, ['BOUT-E1', 'SIEGE-E1', 'STADE-E1'], 10) && via(L, ['ENTREPOT-E1', 'SIEGE-E1', 'BOUT-LI'], 20) },
        { t: 'Vers le siège : tous les sites distants choisissent SIEGE-E1', c: (L, A) => ['STADE-E1', 'BOUT-LI', 'BOUT-E1', 'BOUT-LY', 'ENTREPOT-E1'].every(n => ['10.1.10.0/24', '2001:db8:1:10::/64'].every(p => { const r = A.route(L, n, 10, p); return !!r && r.nhs.every(h => h.sys === '10.255.0.1'); })) },
        { t: 'SIEGE-E1 éteint : SIEGE-E2 relaie, vers le siège et entre régions', c: (L, A) => { const M = A.whatIf(L, { off: ['SIEGE-E1'] }); return via(M, ['BOUT-E1', 'SIEGE-E2', 'STADE-E1'], 10) && ok46(M, 'BOUT-E1', 'SIEGE-E2', 10); } },
        { t: 'SIEGE-E1 vivant mais sans LAN : les sites basculent sur SIEGE-E2', c: (L, A) => { const r = A.route(L, 'BOUT-E1', 10, '10.1.10.0/24'), M = A.whatIf(L, { down: [['SIEGE-E1', T1 + 3]] }); return !!r && r.nhs.every(h => h.sys === '10.255.0.1') && ['BOUT-E1', 'STADE-E1'].every(n => ok46(M, n, 'SIEGE-E2', 10)); } },
        { t: 'Rien de cassé : WAN Edges intacts, vSmarts identiques, le siège joint tout le monde', c: (L, A) => A.untouched(L) && A.same(L) && ['STADE-E1', 'BOUT-LI', 'BOUT-E1', 'BOUT-LY', 'ENTREPOT-E1'].every(n => ok46(L, 'SIEGE-E1', n, 20)) },
      ],
      hints: ['Mets l\'énoncé en tableau : pour un site du NORD, que doit-il recevoir ? Deux sortes de TLOC, et trois sortes de routes (sa région, le siège, l\'autre région). Chaque ligne du tableau est une séquence.', 'La policy du SUD est le miroir de celle du NORD. Écris-la une fois dans un éditeur, puis échange les deux noms.', 'Pour préférer E1, deux idées : remplacer les TLOC par une liste avec préférences, ou <b>reconnaître</b> les routes qui viennent d\'E1 et leur donner une preference. Laquelle fabrique une route vers E1 quand E1 n\'en annonce plus ?', 'Routes du siège : une séquence <code>site-list SIEGE</code> et <code>tloc-list TLOC-E1</code>, <code>set preference 200</code> ; puis une séquence <code>site-list SIEGE</code> qui accepte le reste. Routes de l\'autre région : <code>set tloc-list TLOC-RELAIS</code>, avec E1 en preference 200 et E2 en 100. Appliquer REGION-NORD à NORD et REGION-SUD à SUD, en <code>out</code>.'],
      solutionSteps: ['Listes : NORD (200, 320), SUD (300, 310, 400), SIEGE (100), TLOC-E1 (les deux TLOC de SIEGE-E1), TLOC-RELAIS (E1 en 200, E2 en 100).', 'REGION-NORD : accepter les TLOC du siège et de NORD ; accepter les routes de NORD ; donner 200 aux routes du siège nées sur E1 ; accepter les autres routes du siège ; faire passer les routes de SUD par TLOC-RELAIS ; refuser le reste.', 'REGION-SUD : la même, en miroir.', 'Appliquer chaque politique à sa région, en sortie. Recopier sur le second vSmart.', 'Contrôler tunnels, chemins, puis imaginer les deux pannes.'],
      solution: (t => ({ vsmart01: 'show omp tlocs | tab\n' + t, vsmart02: t, 'BOUT-E1': 'enable\nshow sdwan bfd summary\nshow sdwan omp routes 10.2.10.0/24 vpn 10\nshow sdwan omp routes 10.1.10.0/24 vpn 10\ntraceroute vrf 10 10.2.10.1', 'STADE-E1': 'enable\nshow sdwan bfd sessions\nshow ip route vrf 10 omp' }))(`config\npolicy\n lists\n  site-list NORD\n   site-id 200\n   site-id 320\n   exit\n  site-list SUD\n   site-id 300-310\n   site-id 400\n   exit\n  site-list SIEGE\n   site-id 100\n   exit\n  tloc-list TLOC-E1\n   tloc 10.255.0.1 color mpls encap ipsec\n   tloc 10.255.0.1 color biz-internet encap ipsec\n   exit\n  tloc-list TLOC-RELAIS\n   tloc 10.255.0.1 color mpls encap ipsec preference 200\n   tloc 10.255.0.1 color biz-internet encap ipsec preference 200\n   tloc 10.255.0.2 color mpls encap ipsec preference 100\n   tloc 10.255.0.2 color biz-internet encap ipsec preference 100\n   exit\n  exit\n${region('NORD', 'SUD')}\n${region('SUD', 'NORD')}\n exit\napply-policy\n site-list NORD\n  control-policy REGION-NORD out\n  exit\n site-list SUD\n  control-policy REGION-SUD out\ncommit and-quit`), solOrder: ['vsmart01', 'vsmart02', 'BOUT-E1', 'STADE-E1'] },
    // =================================================================== 4
    { id: 'ccisdwpol-4', n: 4, title: 'Sortir au plus près', level: 'Intermédiaire', mins: 40, routers: { 'BOUT-E1': {}, 'BOUT-LI': {}, 'STADE-E1': {}, 'SIEGE-E1': {} }, consoles: ['mgr'], firstWindow: 'c:mgr',
      brief: `<p>Tout l'Internet des magasins traverse le siège, invités compris. Le pare-feu du siège sature. Karim : « Les invités et Microsoft 365 sortent sur place. Le reste ne bouge pas. »</p><p>Pour les <b>boutiques</b> (sites 300 à 399) seulement :</p><ol><li><b>VPN 30, invités</b> : sortie Internet locale. Aucune adresse privée joignable. Si l'accès Internet du magasin tombe, les invités attendent : ils ne passent <b>pas</b> par le siège.</li><li><b>VPN 10, Microsoft 365</b> (<code>ms-office-365</code>) : sortie locale. Si l'accès tombe, le trafic <b>revient par le siège</b>.</li><li><b>VPN 10, tout le reste</b> : comme avant.</li><li>Léa prévient : « Notre serveur de fichiers <b>10.1.10.50</b> est reconnu comme <code>ms-office-365</code> par les routeurs. Ne me l'envoie pas sur Internet. »</li></ol><p>Les vSmarts sont pilotés par <b>vManage</b>. Une politique, <b>AURORA-2026</b>, est déjà active : elle isole les caisses, et doit continuer. Une seule politique centralisée peut être active à la fois. Le NAT est prêt sur les interfaces Internet.</p>${PLAN}<p>Test : 192.0.2.80 est un serveur quelconque d'Internet.</p>`,
      world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'BOUT-LI'], { 'SIEGE-E1': { vpn: ['10', '20', '30'], x: { stat: [DEF(10, 254), DEF(30, 254)], adv: { 10: ['connected', 'static'], 30: ['connected', 'static'] } } }, ...Object.fromEntries(['STADE-E1', 'BOUT-E1', 'BOUT-LI'].map(n => [n, { vpn: ['10', '20', '30'], x: { nat: 1 } }])) }, { ctlManaged: true, lists: LISTS4, policies: [{ ...POL4, active: true }], flows: [{ from: 'BOUT-E1', vpn: 30, src: '10.3.30.10', dst: NET, app: 'youtube', n: 60 }, { from: 'BOUT-E1', vpn: 30, src: '10.3.30.10', dst: '10.1.10.10', app: 'ssl', n: 2 }, { from: 'BOUT-E1', vpn: 10, src: '10.3.10.10', dst: NET, app: 'ms-office-365', n: 45 }, { from: 'BOUT-E1', vpn: 10, src: '10.3.10.10', dst: '10.1.10.50', app: 'ms-office-365', n: 20 }] }),
      objectives: [
        { t: 'Invités de la boutique et de Lille : Internet en direct, par biz-internet', c: L => ['BOUT-E1', 'BOUT-LI'].every(n => { const p = go(L, n, 30, NET, { app: 'http' }); return p.ok && !!p.dia && p.dia.includes('biz-internet') && p.hops.length === 1; }) },
        { t: 'Invités : aucune adresse privée joignable, ni au siège ni dans un autre site', c: L => ['BOUT-E1', 'BOUT-LI'].every(n => ['10.1.30.10', '10.2.30.10', '172.16.1.1'].every(d => { const p = go(L, n, 30, d); return !p.ok && p.why === 'data' && p.at === n; })) },
        { t: 'Accès Internet coupé à la boutique : les invités ne passent pas par le siège', c: (L, A) => go(L, 'BOUT-E1', 30, NET).dia != null && !go(A.whatIf(L, { down: [['BOUT-E1', T1 + 1]] }), 'BOUT-E1', 30, NET).ok },
        { t: 'Microsoft 365 en VPN 10 : sortie locale, et retour par le siège si l\'accès tombe', c: (L, A) => { const f = { app: 'ms-office-365' }, p = go(L, 'BOUT-E1', 10, NET, f), q = go(A.whatIf(L, { down: [['BOUT-E1', T1 + 1]] }), 'BOUT-E1', 10, NET, f); return !!p.dia && q.ok && !q.dia && q.hops.join() === 'BOUT-E1,SIEGE-E1'; } },
        { t: 'Le serveur 10.1.10.50, reconnu comme Microsoft 365, reste joint par l\'overlay', c: L => { const f = { app: 'ms-office-365' }, p = go(L, 'BOUT-E1', 10, '10.1.10.50', f); return !!go(L, 'BOUT-E1', 10, NET, f).dia && p.ok && !p.dia && p.at === 'SIEGE-E1'; } },
        { t: 'Le reste de la VPN 10 sort toujours par le siège, et le stade n\'a pas changé', c: L => { const q = go(L, 'BOUT-E1', 10, NET, { app: 'http' }), s = go(L, 'STADE-E1', 30, NET); return !!go(L, 'BOUT-E1', 30, NET).dia && q.ok && !q.dia && q.at === 'SIEGE-E1' && s.ok && !s.dia; } },
        { t: 'Rien de cassé : caisses toujours isolées entre sites, siège joignable, WAN Edges intacts', c: (L, A) => A.untouched(L) && none(L, 'BOUT-E1', 20, '10.2.20.10') && ok46(L, 'BOUT-E1', 'SIEGE-E1', 20) && ok46(L, 'BOUT-E1', 'STADE-E1', 10) },
      ],
      hints: ['Il s\'agit de paquets et d\'applications, pas de routes : onglet <b>Traffic Data</b>. Et ne crée pas une seconde politique : <b>Edit</b> sur AURORA-2026, sinon l\'activation remplacera l\'isolement des caisses.', 'Il te manque une liste : les adresses privées, en <b>Data Prefix</b> (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16). Elle sert deux fois, avec deux actions opposées.', 'La première séquence qui correspond gagne. Pour Microsoft 365, que faut-il placer <b>avant</b> la sortie locale ? Et quelle action par défaut laisse le reste de la VPN 10 tranquille ?', 'Deux Traffic Data policies, appliquées à BOUTIQUES en <b>From Service</b>. INVITES : 1) destination PRIVE, Drop ; 2) sans critère, Accept, NAT VPN, sans Fallback. BUREAUTIQUE : 1) destination PRIVE, Accept ; 2) application M365, Accept, NAT VPN avec Fallback ; action par défaut Accept.'],
      solutionSteps: ['<b>Configuration › Policies</b>, menu « … » d\'AURORA-2026, <b>Edit</b>. Étape 1, type <b>Data Prefix</b> : créer PRIVE avec les trois plages privées.', 'Étape 3, onglet <b>Traffic Data</b>, <b>Add Policy</b> : INVITES-DIA, VPN List INVITES. Séquence 1 : Destination Data Prefix PRIVE, Drop. Séquence 2 : Accept, NAT VPN 0. Default Action : Drop.', '<b>Add Policy</b> : M365-DIA, VPN List BUREAUTIQUE. Séquence 1 : Destination Data Prefix PRIVE, Accept. Séquence 2 : application M365, Accept, NAT VPN 0 et Fallback. Default Action : Accept.', 'Étape 4 : Site List BOUTIQUES et sens <b>From Service</b> pour les deux. <b>Save Policy</b> : la politique active est repoussée aussitôt.', 'Vérifier au terminal : <code>show sdwan policy from-vsmart</code>, <code>show sdwan policy service-path …</code>, <code>show sdwan policy data-policy-filter</code>.'],
      solve: (L, A) => {
        A.saveList(L, 'data', 'PRIVE', ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16']);
        const d = NS.clone(L.st.mgr.policies.find(p => p.name === 'AURORA-2026').def);
        d.data = [
          { name: 'INVITES-DIA', vpn: 'INVITES', sites: 'BOUTIQUES', dir: 'from-service', def: 'drop', seqs: [{ dst: 'PRIVE', act: 'drop', count: 'INVITES-PRIVE' }, { act: 'accept', nat: true, count: 'INVITES-INTERNET' }] },
          { name: 'M365-DIA', vpn: 'BUREAUTIQUE', sites: 'BOUTIQUES', dir: 'from-service', def: 'accept', seqs: [{ dst: 'PRIVE', act: 'accept', count: 'INTERNE' }, { app: 'M365', act: 'accept', nat: true, fallback: true, count: 'M365' }] },
        ];
        A.savePolicy(L, d);
      } },
    // =================================================================== 5
    { id: 'ccisdwpol-5', n: 5, title: 'Le pare-feu qu\'on croyait traversé', level: 'Avancé', mins: 40, routers: { 'SIEGE-E1': {}, 'STADE-E1': {}, 'BOUT-E1': {}, 'ENTREPOT-E1': {}, vsmart01: {}, vsmart02: {} }, consoles: ['mgr'],
      brief: `<p>Les magasins échangent leurs stocks de caisse à caisse, en VPN 20. Sofiane veut que ce trafic traverse <b>fw-caisses</b> (<b>10.1.20.250</b>), un pare-feu à états posé au siège, avant d'atteindre l'autre site. Quentin a tout préparé la semaine dernière. Hier, Sofiane a ouvert le journal du pare-feu : <b>pas une session</b> depuis lundi.</p><p>Léa a noté : « Vers les caisses du siège, tout marche. Entre la boutique et l'entrepôt aussi. Avec le stade, par contre, aucun magasin n'échange plus rien. »</p><p>Une correction peut couper ce qui marchait sans inspection : relis l'état après chacune.</p><ul><li>Attendu : boutique, stade et entrepôt se joignent en VPN 20, <b>chaque sens</b> traversant fw-caisses.</li><li>Le trafic vers le siège ne fait pas ce détour.</li><li>L'ACL du stade a une bonne raison d'exister : elle <b>bloque telnet</b> depuis les caisses. Elle doit continuer.</li><li>Les caisses sont encore en IPv4 seul. La VPN 10 ne doit rien sentir.</li></ul>${IDS}${PLAN}`,
      world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'], { 'SIEGE-E1': { x: { no6: ['20'], svc: [' service firewall vrf 20', '  ipv4 address 10.1.20.205'] } }, 'STADE-E1': { x: { no6: ['20'], sdif: { 4: ['access-list CAISSES-IN in'] }, extra: ACL5 } }, 'BOUT-E1': { x: { no6: ['20'] } }, 'ENTREPOT-E1': { x: { no6: ['20'] } } }, { ctl: { all: INSPECT }, svcs: fwc, flows: [{ from: 'ENTREPOT-E1', vpn: 20, src: '10.6.20.10', dst: '10.3.20.10', app: 'ssl', n: 12 }, { from: 'STADE-E1', vpn: 20, src: '10.2.20.10', dst: '10.3.20.10', app: 'ssl', n: 9 }, { from: 'STADE-E1', vpn: 20, src: '10.2.20.10', dst: '10.1.20.10', app: 'ssl', n: 30 }, { from: 'STADE-E1', vpn: 20, src: '10.2.20.10', dst: '10.1.20.10', app: 'telnet', n: 1 }] }),
      objectives: [
        { t: 'Le siège annonce le service FW de la VPN 20 aux deux vSmarts', c: (L, A) => A.svc(L, 'SIEGE-E1', 'FW') && A.omp(L, 'SIEGE-E1') === 2 },
        { t: 'Boutique vers entrepôt : le trafic passe par fw-caisses', c: L => { const p = go(L, 'BOUT-E1', 20, ip('ENTREPOT-E1', 20), { app: 'ssl' }); return p.ok && p.svcs.join() === 'fw-caisses'; } },
        { t: 'Boutique et entrepôt : session complète, les deux sens inspectés', c: L => { const b = two(L, 'BOUT-E1', 'ENTREPOT-E1', 20, { app: 'ssl' }); return b.ok && [b.x, b.y].every(p => p.svcs.join() === 'fw-caisses'); } },
        { t: 'Boutique et stade : session complète, les deux sens inspectés', c: L => { const b = two(L, 'BOUT-E1', 'STADE-E1', 20, { app: 'ssl' }), c = two(L, 'STADE-E1', 'BOUT-E1', 20, { app: 'ssl' }); return b.ok && c.ok && [b.x, b.y, c.x].every(p => p.svcs.join() === 'fw-caisses'); } },
        { t: 'Stade et entrepôt aussi, sur les deux vSmarts pris séparément', c: (L, A) => ['vsmart01', 'vsmart02'].every(k => { const b = two(A.whatIf(L, { ctl: [k] }), 'STADE-E1', 'ENTREPOT-E1', 20, { app: 'ssl' }); return b.ok && b.x.svcs.length === 1 && b.y.svcs.length === 1; }) },
        { t: 'L\'ACL du stade laisse passer la synchronisation, et bloque toujours telnet', c: L => { const t = d => go(L, 'STADE-E1', 20, d, { app: 'telnet' }); return go(L, 'STADE-E1', 20, '10.6.20.10', { app: 'ssl' }).why !== 'acl' && [ip('SIEGE-E1', 20), ip('BOUT-E1', 20)].every(d => !t(d).ok && t(d).why === 'acl'); } },
        { t: 'Rien de cassé : siège joint sans détour, bureautique directe en IPv4 et IPv6', c: L => ['BOUT-E1', 'STADE-E1', 'ENTREPOT-E1'].every(n => { const b = two(L, n, 'SIEGE-E1', 20, { app: 'ssl' }); return b.ok && !b.x.svcs.length && !b.y.svcs.length; }) && via(L, ['BOUT-E1', 'ENTREPOT-E1'], 10) && via(L, ['BOUT-E1', 'STADE-E1'], 10) },
      ],
      hints: ['Avant la politique, le service : <code>show omp services</code> sur un vSmart, <code>show sdwan omp services</code> au siège. Vois-tu une ligne FW en VPN 20 ? Relis l\'adresse du brief.', 'Boutique et entrepôt ne se joignent plus ? L\'aller traverse enfin le pare-feu. Et le retour ? Un pare-feu à états jette une réponse dont il n\'a pas vu la question. À quels sites la politique INSPECTION est-elle appliquée ?', 'L\'entrepôt reçoit la bonne route, et ne la suit pas. Quelque chose décide <b>avant</b> la table de routage : <code>show sdwan policy from-vsmart</code>, puis <code>show sdwan policy data-policy-filter</code>. Le stade, lui, jette avant tout le monde : <code>show sdwan policy access-list-counters</code>.', 'Quatre fautes : <code>service firewall vrf 20</code> pointe sur .205 au lieu de .250 ; INSPECTION n\'est appliquée qu\'à BOUTIQUES, il faut SPOKES ; la data policy TEST-SOFIANE impose des TLOC à l\'entrepôt ; l\'ACL CAISSES-IN du stade n\'accepte que 10.1.20.0/24.'],
      solutionSteps: ['Siège : corriger l\'adresse du service. Il apparaît dans <code>show omp services</code>.', 'vSmarts : appliquer INSPECTION à SPOKES au lieu de BOUTIQUES.', 'vSmarts : retirer TEST-SOFIANE de l\'entrepôt. Une data policy qui impose une TLOC l\'emporte sur la route, donc sur le service.', 'Stade : autoriser dans CAISSES-IN les caisses des autres sites, après la séquence qui bloque telnet.', 'Vérifier les deux sens : traceroute depuis la boutique, puis depuis l\'entrepôt.'],
      solution: (t => ({
        'SIEGE-E1': 'enable\nshow sdwan omp services\nshow sdwan running-config sdwan\nconfig-transaction\nsdwan\n service firewall vrf 20\n  ipv4 address 10.1.20.250\ncommit\nend\nshow sdwan omp services',
        vsmart01: 'show omp services\nshow support omp peer peer-ip 10.255.0.61 | include -pol\n' + t,
        vsmart02: t,
        'STADE-E1': 'enable\nshow sdwan policy access-list-counters\nshow sdwan policy access-list-associations\nconfig-transaction\npolicy\n lists\n  data-prefix-list NET-CAISSES\n   ip-prefix 10.3.20.0/24\n   ip-prefix 10.4.20.0/24\n   ip-prefix 10.5.20.0/24\n   ip-prefix 10.6.20.0/24\n   exit\n  exit\n access-list CAISSES-IN\n  sequence 30\n   match\n    destination-data-prefix-list NET-CAISSES\n    exit\n   action accept\n    count VERS-CAISSES\ncommit\nend',
        'ENTREPOT-E1': 'enable\nshow sdwan policy from-vsmart\nshow sdwan policy service-path vpn 20 interface GigabitEthernet4 source-ip 10.6.20.10 dest-ip 10.3.20.10 protocol 6 dest-port 443 all\ntraceroute vrf 20 10.3.20.1',
        'BOUT-E1': 'enable\nping vrf 20 10.6.20.1\nping vrf 20 10.2.20.1\ntraceroute vrf 20 10.6.20.1',
      }))('config\napply-policy\n no site-list BOUTIQUES\n no site-list ENTREPOT\n site-list SPOKES\n  control-policy INSPECTION out\ncommit and-quit'), solOrder: ['SIEGE-E1', 'vsmart01', 'vsmart02', 'STADE-E1', 'ENTREPOT-E1', 'BOUT-E1'] },
    // =================================================================== 6
    { id: 'ccisdwpol-6', n: 6, title: 'La voix hachée', level: 'Avancé', mins: 40, routers: { 'BOUT-E1': {}, 'SIEGE-E1': {}, vsmart01: {}, vsmart02: {} }, consoles: ['mgr'],
      brief: `<p>À la boutique, les appels sont hachés. Le lien Internet perd des paquets depuis lundi, le MPLS est parfait. Thomas : « On a payé une politique pour que la voix prenne le MPLS. Elle sert à quoi ? »</p><p>Ce que la boutique doit faire, en VPN 10 :</p><ol><li><b>Voix</b> (téléphones, <b>DSCP 46</b>) : par le <b>MPLS</b> tant qu'il respecte 1 % de pertes, <b>150 ms</b> de latence et 30 ms de gigue ; sinon, par un autre tunnel conforme ; et si aucun ne l'est, elle passe <b>quand même</b>. En IPv4 et en IPv6.</li><li>Le DSCP 46 des téléphones arrive intact au siège.</li><li><b>Visioconférence</b> (autre UDP, marquée 34 par les postes) : par Internet, et remise à DSCP 0 par le routeur, comme aujourd'hui.</li><li><b>Sauvegardes</b> (<code>cifs</code>) : par Internet <b>uniquement</b>. Si Internet tombe, elles attendent la nuit suivante, elles ne vont jamais sur le MPLS.</li></ol><p>Quatre réglages différents se marchent dessus. Corrige-les dans l'ordre où le paquet les rencontre. Aucune modification au siège.</p>${PLAN}`,
      world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1'], { 'BOUT-E1': { perf: { inet: { loss: 3, lat: 24, jit: 38 } }, x: { sdif: { 3: ['access-list LAN-IN in', 'ipv6 access-list LAN-IN in'] }, extra: [...ACL6(''), ...ACL6('ipv6 ').slice(1)] } } }, { ctl: { all: VOICE }, flows: [{ from: 'BOUT-E1', vpn: 10, src: '10.3.10.21', dst: '10.1.10.20', ...V46, n: 50 }, { from: 'BOUT-E1', vpn: 10, src: '10.3.10.10', dst: '10.1.10.30', app: 'rtp-video', dscp: 34, n: 80 }, { from: 'BOUT-E1', vpn: 10, src: '10.3.10.10', dst: '10.1.10.50', app: 'cifs', n: 120 }] }),
      objectives: [
        { t: 'Un paquet de voix garde son DSCP 46 jusqu\'au siège, en IPv4 et en IPv6', c: L => [ip, i6].every(f => { const p = go(L, 'BOUT-E1', 10, f('SIEGE-E1', 10), V46); return p.ok && p.dscp === 46; }) },
        { t: 'La voix IPv4 sort par le MPLS, et par lui seul', c: L => colors(go(L, 'BOUT-E1', 10, ip('SIEGE-E1', 10), V46)) === 'mpls' },
        { t: 'La voix IPv6 aussi', c: L => colors(go(L, 'BOUT-E1', 10, i6('SIEGE-E1', 10), V46)) === 'mpls' },
        { t: 'MPLS dégradé et Internet guéri : la voix bascule sur Internet', c: (L, A) => colors(go(L, 'BOUT-E1', 10, ip('SIEGE-E1', 10), V46)) === 'mpls' && [ip, i6].every(f => colors(go(A.whatIf(L, { perf: { 'BOUT-E1': { mpls: { loss: 6 }, inet: GOOD_INET } } }), 'BOUT-E1', 10, f('SIEGE-E1', 10), V46)) === 'biz-internet') },
        { t: 'Tous les liens dégradés : la voix passe encore', c: (L, A) => [ip, i6].every(f => { const p = go(A.whatIf(L, { perf: { 'BOUT-E1': { mpls: { loss: 6 } } } }), 'BOUT-E1', 10, f('SIEGE-E1', 10), V46); return p.ok && p.dscp === 46; }) },
        { t: 'Sauvegardes : Internet seulement, et rien quand Internet tombe', c: (L, A) => { const f = { app: 'cifs' }, d = ip('SIEGE-E1', 10); return colors(go(L, 'BOUT-E1', 10, d, f)) === 'biz-internet' && !go(A.whatIf(L, { down: [['BOUT-E1', T1 + 1]] }), 'BOUT-E1', 10, d, f).ok && go(A.whatIf(L, { down: [['BOUT-E1', T1 + 1]] }), 'BOUT-E1', 10, d, V46).ok; } },
        { t: 'Rien de cassé : visioconférence par Internet et remise à zéro, siège intact, bureautique joignable', c: (L, A) => { const p = go(L, 'BOUT-E1', 10, ip('SIEGE-E1', 10), { app: 'rtp-video', dscp: 34 }); return colors(p) === 'biz-internet' && p.dscp === 0 && A.untouched(L, ['SIEGE-E1', 'STADE-E1']) && ok46(L, 'BOUT-E1', 'SIEGE-E1', 10) && ok46(L, 'BOUT-E1', 'STADE-E1', 20); } },
      ],
      hints: ['Suis un paquet de voix. Le premier filtre qu\'il rencontre est sur l\'interface du LAN : <code>show sdwan policy access-list-counters</code>. Quel compteur monte, VOIX ou l\'autre ? Avec quel DSCP continue-t-il ?', 'Le DSCP est sauvé, et la voix ne passe plus du tout ? C\'est un progrès : la règle applicative la reconnaît enfin. Compare ses seuils à <code>show sdwan app-route stats</code>, et relis le mot après <code>sla-class</code>.', 'La règle est bonne, et la voix reste sur Internet. La data policy a le dernier mot, et la voix est aussi de l\'UDP. Et l\'IPv6 ? Une ligne du <code>match</code> de la règle applicative ne peut reconnaître que l\'IPv4.', 'ACL (v4 et v6) : accepter DSCP 46 <b>avant</b> la remise à zéro. SLA VOIX : <code>latency 150</code>. App-route : retirer <code>source-ip 0.0.0.0/0</code> et <code>strict</code>. Data policy : une séquence 5, <code>dscp 46</code>, <code>action accept</code> sans <code>set</code>, avant l\'UDP ; et <code>restrict</code> sur les sauvegardes.'],
      solutionSteps: ['Boutique, ACL LAN-IN en IPv4 et en IPv6 : une séquence 5 qui accepte DSCP 46 avant la séquence 10.', 'vSmarts, SLA class VOIX : 150 ms au lieu de 15. À 15 ms, aucun tunnel n\'est conforme.', 'vSmarts, app-route policy : retirer <code>strict</code> (la voix ne doit jamais être coupée) et <code>source-ip 0.0.0.0/0</code> (il exclut l\'IPv6).', 'vSmarts, data policy SORTIES : une séquence 5 qui accepte DSCP 46 sans imposer de couleur, puis <code>restrict</code> pour les sauvegardes.', 'Contrôler avec <code>show sdwan policy service-path … dscp 46 all</code>, puis avec les compteurs.'],
      solution: (t => ({
        'BOUT-E1': 'enable\nshow sdwan policy access-list-counters\nshow sdwan running-config policy\nconfig-transaction\npolicy\n access-list LAN-IN\n  sequence 5\n   match\n    dscp 46\n    exit\n   action accept\n    count VOIX-OK\n    exit\n   exit\n  exit\n ipv6 access-list LAN-IN\n  sequence 5\n   match\n    dscp 46\n    exit\n   action accept\n    count VOIX-OK\ncommit\nend\nshow sdwan app-route stats | include mean\nshow sdwan policy from-vsmart',
        vsmart01: 'show running-config policy\n' + t,
        vsmart02: t,
        'SIEGE-E1': 'enable\nshow sdwan app-route stats remote-color mpls',
      }))('config\npolicy\n sla-class VOIX\n  latency 150\n  exit\n data-policy SORTIES\n  vpn-list BUREAUTIQUE\n   sequence 5\n    match\n     dscp 46\n     exit\n    action accept\n     count VOIX\n     exit\n    exit\n   sequence 20\n    action accept\n     set\n      local-tloc-list\n       restrict\n       exit\n      exit\n     exit\n    exit\n   exit\n  exit\n app-route-policy VOIX\n  vpn-list BUREAUTIQUE\n   sequence 10\n    match\n     no source-ip\n     exit\n    action\n     sla-class VOIX preferred-color mpls\ncommit and-quit'), solOrder: ['BOUT-E1', 'vsmart01', 'vsmart02', 'SIEGE-E1'] },
    // =================================================================== 7
    { id: 'ccisdwpol-7', n: 7, title: 'Le siège sans les brouillons', level: 'Avancé', mins: 40, routers: { 'SIEGE-E1': {}, 'SIEGE-E2': {}, 'BOUT-E1': {}, CORE: {} }, consoles: ['mgr'],
      brief: `<p>Tout fonctionne. Karim veut que ce soit <b>propre</b>, et il interdit de toucher aux vSmarts : tout se règle sur les routeurs, par des politiques <b>localisées</b>.</p><p>Au siège, le cœur de réseau (<b>CORE</b>, AS 65110) parle eBGP avec SIEGE-E1 et SIEGE-E2 (AS 65100), voisins <b>10.1.10.1</b> et <b>2001:db8:1:10::1</b>. Tu peux consulter CORE, pas le modifier.</p><ol><li><b>Alléger.</b> Le labo de développement remonte ses brouillons (<code>192.168.x.0/24</code>, <code>2001:db8:1:fX::/64</code>) jusque dans la table des magasins. Seuls les serveurs, <b>10.1.64.0/20</b> et <b>2001:db8:1:64::/64</b>, ont le droit d'entrer dans l'overlay. Le labo invente des réseaux toutes les semaines : ne dresse pas la liste de ce qu'il faut jeter.</li><li><b>Rendre symétrique.</b> Vers et depuis ces serveurs, tout passe par <b>SIEGE-E1</b> ; SIEGE-E2 est le secours, dans les deux sens et les deux familles.</li><li><b>Fermer.</b> Sur le lien MPLS de la boutique (GigabitEthernet2), seule la sonde d'Ondalis, <b>192.0.2.10</b>, doit pouvoir la pinguer. Personne d'autre, et aucun tunnel ne doit tomber.</li><li><b>Réagir plus vite.</b> Le routage applicatif de la boutique met une heure à changer d'avis. Ramène-le à <b>5 minutes au plus</b>, en gardant au moins <b>300 sondes</b> par fenêtre de mesure, sans changer les hellos BFD.</li></ol>${PLAN}`,
      world: world(['SIEGE-E1', 'SIEGE-E2', 'STADE-E1', 'BOUT-E1'], Object.fromEntries(['SIEGE-E1', 'SIEGE-E2'].map(n => [n, { x: { adv: { 10: ['connected', 'bgp'] }, adv6: { 10: ['connected', 'bgp'] }, extra: coreCfg } }])), { nbrs: [core(['10.1.64.0/20', '2001:db8:1:64::/64', ...LABNET, ...LABNET6])] }),
      objectives: [
        { t: 'Les magasins ne reçoivent plus aucun réseau du labo, en IPv4 ni en IPv6', c: L => ['BOUT-E1', 'STADE-E1'].every(n => !L.c.routes[n].some(r => [...LABNET, ...LABNET6].map(NS.prefix).some(p => NS.pkey(p) === NS.pkey(r)))) },
        { t: 'Un réseau de labo créé demain ne passera pas non plus', c: (L, A) => { const M = A.whatIf(L, { nets: { CORE: ['192.168.99.0/24', '10.1.70.0/24', '2001:db8:1:fa::/64'] } }); return !['192.168.99.0/24', '10.1.70.0/24', '2001:db8:1:fa::/64'].some(p => M.c.routes['BOUT-E1'].some(r => NS.pstr(r) === NS.pstr(NS.prefix(p)))); } },
        { t: 'Vers les serveurs : la boutique et le stade entrent par SIEGE-E1 seulement', c: (L, A) => ['BOUT-E1', 'STADE-E1'].every(n => ['10.1.64.0/20', '2001:db8:1:64::/64'].every(p => { const r = A.route(L, n, 10, p); return !!r && r.nhs.every(h => h.sys === '10.255.0.1'); })) },
        { t: 'Depuis les serveurs : CORE sort par SIEGE-E1 vers les magasins', c: (L, A) => ['10.3.10.10', '10.2.10.10', '2001:db8:3:10::10'].every(d => A.exit(L, 'CORE', d).join() === 'SIEGE-E1') },
        { t: 'SIEGE-E1 éteint : les serveurs restent joignables par SIEGE-E2, dans les deux sens', c: (L, A) => { const M = A.whatIf(L, { off: ['SIEGE-E1'] }), r = A.route(L, 'BOUT-E1', 10, '10.1.64.0/20'); return !!r && r.nhs.every(h => h.sys === '10.255.0.1') && ['10.1.64.10', '2001:db8:1:64::10'].every(d => { const p = go(M, 'BOUT-E1', 10, d); return p.ok && p.at === 'SIEGE-E2'; }) && A.exit(M, 'CORE', '10.3.10.10').join() === 'SIEGE-E2'; } },
        { t: 'Lien MPLS de la boutique : la sonde d\'Ondalis passe, tout autre ping est jeté, les tunnels tiennent', c: (L, A) => { const w = s => A.wanIn(L, 'BOUT-E1', T1 + 2, { src: s, proto: 1 }).ok; return w('192.0.2.10') && !w('192.0.2.11') && !w('172.16.4.2') && A.bfd(L, 'BOUT-E1', 'SIEGE-E1', 'mpls') > 0; } },
        { t: 'Boutique : décision en 5 minutes au plus, sur 300 sondes au moins, hellos BFD inchangés', c: (L, A) => { const r = A.react(L.st.edges['BOUT-E1']); return r.secs <= 300 && r.probes >= 300 && L.c.bfd['BOUT-E1'].every(b => b.hello === 1000 && b.mult === 7); } },
        { t: 'Rien de cassé : serveurs joignables, réseau 10.1.10.0/24 annoncé, vSmarts sans politique', c: (L, A) => ['BOUT-E1', 'STADE-E1'].every(n => ['10.1.64.10', '2001:db8:1:64::10'].every(d => go(L, n, 10, d).ok) && !!A.route(L, n, 10, '10.1.10.0/24')) && NS.CTLS.every(k => !A.pol(L, k).policy) && NS.edgesOf(L).every(e => A.down(L, e.name) === 0) },
      ],
      hints: ['Prends la photo d\'avant : <code>show sdwan omp summary</code> et <code>show ip route vrf 10 summary</code> sur la boutique, <code>show ip bgp</code> sur CORE. Combien de lignes sont du brouillon ?', 'Une prefix-list n\'accepte que ce qu\'elle cite, et une route-map refuse ce qu\'elle ne reconnaît pas. Une seule route-map d\'entrée peut servir aux deux familles : une séquence par famille.', 'Deux sens, deux attributs. Pour que CORE préfère E1, E2 doit paraître <b>plus loin</b>. Pour que les magasins préfèrent E1, pense à ce qu\'OMP emporte de BGP : la métrique d\'origine. Sur l\'interface de transport : une séquence pour la sonde, puis une pour le reste de l\'ICMP, et <b>rien</b> qui touche à UDP.', 'E1 et E2 : <code>route-map CORE-IN</code> (serveurs v4, puis v6), en <code>in</code>. E2 seulement : <code>set metric 100</code> dans CORE-IN, et <code>route-map CORE-OUT</code> avec <code>set as-path prepend 65100 65100</code>, en <code>out</code>. Boutique : ACL avec <code>source-ip 192.0.2.10/32</code>, <code>protocol 1</code>, accept ; puis <code>protocol 1</code>, drop. <code>bfd app-route poll-interval 60000</code> et <code>multiplier 5</code>.'],
      solutionSteps: ['Relever les compteurs de départ.', 'E1 et E2 : prefix-lists des serveurs, route-map d\'entrée, appliquée au voisin dans les deux familles.', 'E2 : métrique 100 à l\'entrée (elle devient l\'origin metric d\'OMP), AS path rallongé à la sortie.', 'Boutique : ACL explicite sur GigabitEthernet2, en entrée. La sonde passe, le reste de l\'ICMP est jeté, tout ce qui n\'est pas cité reste à l\'ACL implicite.', 'Boutique : fenêtre de mesure de 5 × 60 s.', 'Comparer avec la photo de départ, et lire la table de CORE.'],
      solution: {
        'BOUT-E1': 'enable\nshow sdwan omp summary\nshow ip route vrf 10 summary\nconfig-transaction\npolicy\n lists\n  data-prefix-list SONDE-ONDALIS\n   ip-prefix 192.0.2.10/32\n   exit\n  exit\n access-list MPLS-IN\n  sequence 10\n   match\n    source-data-prefix-list SONDE-ONDALIS\n    protocol 1\n    exit\n   action accept\n    count SONDE\n    exit\n   exit\n  sequence 20\n   match\n    protocol 1\n    exit\n   action drop\n    count PING-JETE\n    exit\n   exit\n  default-action accept\n  exit\n exit\nsdwan\n interface GigabitEthernet2\n  access-list MPLS-IN in\n  exit\n exit\nbfd app-route poll-interval 60000\nbfd app-route multiplier 5\ncommit\nend\nshow sdwan policy access-list-associations',
        'SIEGE-E1': 'enable\nshow bgp vpnv4 unicast vrf 10 summary\n' + RP(false) + '\nshow route-map CORE-IN\nshow ip prefix-list',
        'SIEGE-E2': 'enable\n' + RP(true) + '\nshow bgp vpnv4 unicast vrf 10 neighbors 10.1.10.1 advertised-routes',
        CORE: 'show ip bgp\nshow bgp ipv6 unicast\nshow ip bgp 10.3.10.0',
      }, solOrder: ['BOUT-E1', 'SIEGE-E1', 'SIEGE-E2', 'CORE'] },
    // =================================================================== 8
    { id: 'ccisdwpol-8', n: 8, title: 'Section de lab : le week-end des soldes', level: 'Avancé', mins: 45, routers: { vsmart01: {}, vsmart02: {}, 'SIEGE-E1': {}, 'STADE-E1': {}, 'BOUT-E1': {}, 'BOUT-LI': {}, 'ENTREPOT-E1': {} }, consoles: ['mgr'],
      brief: `<p>Format « section de lab » : des tâches, des contraintes, pas de récit. Lis tout avant de taper. Quarante-cinq minutes.</p><p><b>Interdits pour toute la section</b> : route statique ou route NAT dans une VPN, changement de system-ip, de site-id ou de VRF, vSmarts différents l'un de l'autre. Le NAT est déjà configuré sur les interfaces Internet des boutiques.</p>
        <p><b>Tâche 1. Réparer.</b> En VPN 20, le siège ne joint plus aucun site distant. La politique CAISSES-ETOILE doit isoler les caisses des sites distants entre elles, et <b>seulement</b> cela. Au stade, une seconde faute se cache derrière la première.</p>
        <p><b>Tâche 2. Partager.</b> Le serveur de badges vit au siège, en VPN <b>40</b> (10.1.40.0/24 et 2001:db8:1:40::/64). Les postes de la VPN <b>10</b> des sites distants doivent le joindre, dans les deux familles. Les VPN 10 et 20 ne se mélangent pas, et la VPN 20 ne voit pas les badges.</p>
        <p><b>Tâche 3. Libérer.</b> VPN 30 des boutiques (sites 300 à 399) : Internet en direct, aucune adresse privée joignable, aucun repli par le siège.</p>
        <p><b>Tâche 4. Prioriser.</b> VPN 10 des boutiques, DSCP 46 : MPLS de préférence, tant qu'il tient 1 % de pertes, 150 ms, 30 ms de gigue ; sinon un autre tunnel ; jamais de coupure. IPv4 et IPv6.</p>
        <p><b>Tâche 5. Durcir.</b> À l'entrepôt, aucun telnet (TCP 23) ne doit être <b>livré</b> aux caisses (GigabitEthernet4), d'où qu'il vienne, en IPv4 comme en IPv6 ; tout le reste passe. Un compteur nommé <b>TELNET</b> doit le prouver.</p>${IDS}${PLAN}`,
      world: world(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'BOUT-LI', 'ENTREPOT-E1'], { 'SIEGE-E1': { vpn: ['10', '20', '30', '40'], x: { stat: [DEF(30, 254)], adv: { 30: ['connected', 'static'] } } }, 'STADE-E1': { x: { sdif: { 4: ['access-list CAISSES-IN in'] }, extra: ACL8 } }, 'BOUT-E1': { vpn: ['10', '20', '30'], x: { nat: 1 } }, 'BOUT-LI': { vpn: ['10', '20', '30'], x: { nat: 1 } } }, { ctl: { all: BASE8 }, flows: [{ from: 'STADE-E1', vpn: 20, src: '10.2.20.10', dst: '10.1.20.10', app: 'ssl', n: 25 }, { from: 'SIEGE-E1', vpn: 20, src: '10.1.20.10', dst: '10.6.20.10', app: 'telnet', n: 2 }, { from: 'BOUT-E1', vpn: 30, src: '10.3.30.10', dst: NET, app: 'youtube', n: 70 }, { from: 'BOUT-E1', vpn: 10, src: '10.3.10.21', dst: '10.1.10.20', ...V46, n: 50 }] }),
      objectives: [
        { t: 'Tâche 1 : le siège et chaque site distant se joignent en VPN 20, IPv4 et IPv6', c: L => ['STADE-E1', 'BOUT-E1', 'BOUT-LI', 'ENTREPOT-E1'].every(n => ok46(L, 'SIEGE-E1', n, 20, { app: 'ssl' })) },
        { t: 'Tâche 1 : les caisses des sites distants restent isolées entre elles', c: L => ok46(L, 'SIEGE-E1', 'BOUT-E1', 20, { app: 'ssl' }) && pairs(['STADE-E1', 'BOUT-E1', 'BOUT-LI', 'ENTREPOT-E1']).every(([a, b]) => none(L, a, 20, ip(b, 20)) && none(L, b, 20, i6(a, 20))) },
        { t: 'Tâche 2 : la VPN 10 des sites distants joint les badges, VPN 40, IPv4 et IPv6', c: L => ['STADE-E1', 'BOUT-E1', 'ENTREPOT-E1'].every(n => NS.both(L, n, 'SIEGE-E1', 10, ip(n, 10), '10.1.40.10', {}, 40).ok && NS.both(L, n, 'SIEGE-E1', 10, i6(n, 10), '2001:db8:1:40::10', {}, 40).ok) },
        { t: 'Tâche 2 : la VPN 20 ne voit ni les badges ni la VPN 10', c: L => go(L, 'BOUT-E1', 10, '10.1.40.10').ok && ['STADE-E1', 'BOUT-E1'].every(n => none(L, n, 20, '10.1.40.10') && none(L, n, 20, '10.1.10.10') && none(L, n, 10, '10.1.20.10')) },
        { t: 'Tâche 3 : invités des boutiques en sortie locale, sans adresse privée ni repli', c: (L, A) => ['BOUT-E1', 'BOUT-LI'].every(n => !!go(L, n, 30, NET).dia && none(L, n, 30, '10.1.30.10')) && !go(A.whatIf(L, { down: [['BOUT-E1', T1 + 1]] }), 'BOUT-E1', 30, NET).ok },
        { t: 'Tâche 4 : voix sur MPLS, bascule si le MPLS se dégrade, jamais coupée', c: (L, A) => [ip, i6].every(f => { const d = f('SIEGE-E1', 10), w = p => go(A.whatIf(L, { perf: { 'BOUT-E1': p } }), 'BOUT-E1', 10, d, V46); return colors(go(L, 'BOUT-E1', 10, d, V46)) === 'mpls' && colors(w({ mpls: { loss: 5 } })) === 'biz-internet' && w({ mpls: { loss: 5 }, inet: { loss: 5 } }).ok; }) },
        { t: 'Tâche 5 : telnet n\'est plus livré aux caisses de l\'entrepôt en IPv4 ni en IPv6, le compteur TELNET le prouve, le reste passe', c: L => [ip, i6].every(f => { const d = f('ENTREPOT-E1', 20), p = go(L, 'SIEGE-E1', 20, d, { app: 'telnet' }); return !p.ok && p.why === 'acl' && p.at === 'ENTREPOT-E1' && p.steps.some(s => s.count === 'TELNET') && go(L, 'SIEGE-E1', 20, d, { app: 'ssl' }).ok; }) },
        { t: 'Rien de cassé, interdits respectés : bureautique directe, identités et VRF intactes, vSmarts identiques', c: (L, A) => A.same(L) && pairs(['SIEGE-E1', 'STADE-E1', 'BOUT-E1', 'ENTREPOT-E1']).every(([a, b]) => via(L, [a, b], 10)) && NS.edgesOf(L).every(e => A.sys(L, e.name, 'system-ip') === DB[e.name].sys && +A.sys(L, e.name, 'site-id') === DB[e.name].site && !Object.keys(e.cfg).some(k => /^ip nat route/.test(k) || (/^ip(v6)? route vrf/.test(k) && e.name !== 'SIEGE-E1'))) && A.untouched(L, ['SIEGE-E1']) },
      ],
      hints: ['Ordre conseillé : tâche 5 (un seul routeur, aucun risque), tâche 1, puis 2, 3 et 4 dans <b>un seul</b> bloc préparé à l\'éditeur, collé sur les deux vSmarts. La tâche 2 a besoin d\'une place que la faute de la tâche 1 occupe.', 'Tâche 1 : dans quel sens CAISSES-ETOILE est-elle appliquée, et qui perd alors les routes ? Au stade ensuite : quel compteur de l\'ACL reste à zéro, et quel préfixe est-elle censée reconnaître ?', 'Tâche 2 : une route née en VPN 40 doit <b>aussi</b> exister en VPN 10 ; et le siège, en VPN 40, doit connaître le chemin du retour. Deux exports, en entrée du vSmart, un pour le siège et un pour les sites distants. N\'oublie pas <code>default-action accept</code>.', 'Tâche 1 : <code>out</code>, et 10.1.<b>20</b>.0/24. Tâche 2 : <code>export-to vpn-list</code> sous <code>action accept</code>. Tâche 3 : data policy, privé en drop, puis <code>nat use-vpn 0</code> sans fallback. Tâche 4 : SLA, <code>preferred-color mpls</code>, pas de <code>strict</code>, pas de critère IPv4. Tâche 5 : access-list en <code>out</code> sur Gi4, et la même en <code>ipv6 access-list</code>.'],
      solutionSteps: ['Tâche 5 : ACL TELNET-CAISSES sur l\'entrepôt, sortie de Gi4 : TCP 23 en drop avec compteur, puis <code>default-action accept</code>. Même chose en IPv6.', 'Tâche 1 : passer CAISSES-ETOILE de <code>in</code> à <code>out</code> ; au stade, corriger le préfixe de l\'ACL.', 'Tâche 2 : PARTAGE-SIEGE (in, site 100) exporte la VPN 40 vers la 10 ; PARTAGE-SPOKES (in, sites distants) exporte la VPN 10 vers la 40.', 'Tâche 3 : data policy INVITES-DIA, From Service, sur les boutiques.', 'Tâche 4 : SLA class VOIX et app-route policy sur les boutiques.', 'Contrôler chaque tâche, puis relire la liste des interdits.'],
      solution: {
        'ENTREPOT-E1': 'enable\nconfig-transaction\npolicy\n access-list TELNET-CAISSES\n  sequence 10\n   match\n    protocol 6\n    destination-port 23\n    exit\n   action drop\n    count TELNET\n    exit\n   exit\n  default-action accept\n  exit\n ipv6 access-list TELNET-CAISSES6\n  sequence 10\n   match\n    protocol 6\n    destination-port 23\n    exit\n   action drop\n    count TELNET\n    exit\n   exit\n  default-action accept\n  exit\n exit\nsdwan\n interface GigabitEthernet4\n  access-list TELNET-CAISSES out\n  ipv6 access-list TELNET-CAISSES6 out\ncommit\nend\nshow sdwan policy access-list-associations',
        vsmart01: 'show support omp peer peer-ip 10.255.0.21 | include -pol\nshow omp routes vpn 20\n' + FIX8 + '\nshow running-config apply-policy',
        vsmart02: FIX8,
        'STADE-E1': 'enable\nshow sdwan policy access-list-counters\nconfig-transaction\npolicy\n access-list CAISSES-IN\n  sequence 10\n   match\n    destination-ip 10.1.20.0/24\ncommit\nend\nping vrf 20 10.1.20.2',
        'BOUT-E1': 'enable\nshow sdwan policy from-vsmart\nshow ip route vrf 10 10.1.40.10\nshow sdwan policy service-path vpn 30 interface GigabitEthernet5 source-ip 10.3.30.10 dest-ip 192.0.2.80 protocol 6 dest-port 443\nshow sdwan policy service-path vpn 10 interface GigabitEthernet3 source-ip 10.3.10.21 dest-ip 10.1.10.20 protocol 17 dscp 46 all',
        'SIEGE-E1': 'enable\nshow ip route vrf 40 omp\nshow ip route vrf 20 summary',
      }, solOrder: ['ENTREPOT-E1', 'vsmart01', 'vsmart02', 'STADE-E1', 'BOUT-E1', 'SIEGE-E1'] },
  ];
  Object.assign(NS, { DBASE: DB, edgeCfg, device, world });
})(typeof window !== 'undefined' ? window : globalThis);

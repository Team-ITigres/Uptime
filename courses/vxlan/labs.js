/* Uptime · Fabric VXLAN EVPN — les 8 missions (G.LABS).
   La fabric du DC Marne : deux spines (route-reflectors), quatre leafs Nexus 9300 (NX-OS 10.4), des serveurs Debian
   et le pare-feu fw01 derrière les border leafs. Chaque mission part d'une configuration NX-OS générée ci-dessous et
   rejouée dans le simulateur ; les objectifs lisent l'état calculé (adjacences, sessions, routes EVPN importées,
   pairs NVE, tables MAC, routes de VRF, ping réel des serveurs avec le MTU du chemin). Seuls les objectifs
   d'observation (un ping lancé) lisent le journal L.ev. */
(function (G) {
'use strict';
const VX = G.VX, A = VX.api;

// ---------------------------------------------------------------------------------- plan d'adressage
// loopback0 (router-id, BGP) 10.0.0.x · loopback1 (VTEP) 10.0.1.x · liens /31 10.1.<spine>.x · mgmt0 172.31.0.x
const SP = [null, { name: 'spine1', lo: '10.0.0.1' }, { name: 'spine2', lo: '10.0.0.2' }];
const lf = n => ({ name: 'leaf' + n, lo0: '10.0.0.' + (10 + n), lo1: '10.0.1.' + (10 + n), mgmt: '172.31.0.' + (10 + n) });
const p2p = (s, n) => ({ sp: `10.1.${s}.${2 * n - 2}`, lf: `10.1.${s}.${2 * n - 1}` });
const ASN = 65001, AGW = '2020.0000.00aa', VRF = 'AURORA', L3VNI = 50001, L3VLAN = 3901;
const VL = {
  10: { name: 'WEB', vni: 10010, gw: '10.10.10.1/24' },
  20: { name: 'BDD', vni: 10020, gw: '10.10.20.1/24' },
  30: { name: 'BILLETTERIE', vni: 10030, gw: '10.10.30.1/24' },
};
const HOSTS = {
  'srv-web01': { name: 'srv-web01', ip: '10.10.10.11', len: 24, gw: '10.10.10.1', mac: '0050.56a1.1011', vlan: 10, at: [['leaf1', 'Ethernet1/5']] },
  'srv-web02': { name: 'srv-web02', ip: '10.10.10.12', len: 24, gw: '10.10.10.1', mac: '0050.56a1.1012', vlan: 10, at: [['leaf2', 'Ethernet1/5']] },
  'srv-db01': { name: 'srv-db01', ip: '10.10.20.21', len: 24, gw: '10.10.20.1', mac: '0050.56a1.2021', vlan: 20, at: [['leaf2', 'Ethernet1/6']] },
  'srv-db02': { name: 'srv-db02', ip: '10.10.20.22', len: 24, gw: '10.10.20.1', mac: '0050.56a1.2022', vlan: 20, at: [['leaf3', 'Ethernet1/6']] },
  'esx01': { name: 'esx01', ip: '10.10.10.31', len: 24, gw: '10.10.10.1', mac: '0050.56a1.1031', vlan: 10, nic: 'vmk0', at: [['leaf3', 'Ethernet1/5'], ['leaf4', 'Ethernet1/5']] },
  'billet01': { name: 'billet01', ip: '10.10.30.41', len: 24, gw: '10.10.30.1', mac: '0050.56a1.3041', vlan: 30, at: [['leaf1', 'Ethernet1/7']] },
  'srv-web02-clone': { name: 'srv-web02-clone', ip: '10.10.10.112', len: 24, gw: '10.10.10.1', mac: '0050.56a1.1012', vlan: 10, at: [['leaf1', 'Ethernet1/8']] },
};
const FW = at => ({ name: 'fw01', ip: '172.16.255.1', mac: '7c89.c1aa.0001', at, back: ['10.10.0.0/16'], probe: '203.0.113.10' });
const hosts = (...n) => n.map(x => ({ ...HOSTS[x], at: HOSTS[x].at.map(a => [...a]) }));

// ---------------------------------------------------------------------------------- générateur de configurations
function linksFor(leaves) { const out = []; for (const n of leaves) for (const s of [1, 2]) out.push([`spine${s}:Ethernet1/${n}`, `leaf${n}:Ethernet1/${48 + s}`]); return out; }
function spineCfg(s, leaves, o = {}) {
  const S = SP[s]; const l = [`hostname ${S.name}`, 'interface mgmt0', ` ip address 172.31.0.${s}/24`];
  if (o.ospf !== false) {
    l.push('feature ospf', 'router ospf UNDERLAY', ` router-id ${S.lo}`, ' log-adjacency-changes', 'interface loopback0', ` ip address ${S.lo}/32`, ' ip router ospf UNDERLAY area 0.0.0.0');
    for (const n of leaves) {
      const a = p2p(s, n), mtu = (o.mtu && o.mtu[n]) || 9216;
      l.push(`interface ethernet1/${n}`, ` description -> leaf${n} Eth1/${48 + s}`, ' no switchport', ` mtu ${mtu}`, ` ip address ${a.sp}/31`, ' ip ospf network point-to-point', ' ip router ospf UNDERLAY area 0.0.0.0', ' no shutdown');
    }
  }
  if (o.bgp) {
    l.push('nv overlay evpn', 'feature bgp', `router bgp ${ASN}`, ` router-id ${S.lo}`, ' log-neighbor-changes', ' address-family l2vpn evpn');
    for (const n of leaves) {
      l.push(` neighbor ${lf(n).lo0}`, `  remote-as ${ASN}`, `  description leaf${n}`, '  update-source loopback0', '  address-family l2vpn evpn', '   send-community');
      if (!(o.noSce && o.noSce.includes(n))) l.push('   send-community extended');
      l.push('   route-reflector-client');
    }
  }
  return l.join('\n');
}
function leafCfg(n, o = {}) {
  const X = lf(n); const l = [`hostname ${X.name}`, 'interface mgmt0', ` ip address ${X.mgmt}/24`];
  if (o.ospf) {
    l.push('feature ospf', 'router ospf UNDERLAY', ` router-id ${X.lo0}`, ' log-adjacency-changes');
    l.push('interface loopback0', ` ip address ${X.lo0}/32`, ' ip router ospf UNDERLAY area 0.0.0.0');
    l.push('interface loopback1', ` ip address ${X.lo1}/32`);
    if (o.vip) l.push(` ip address ${o.vip}/32 secondary`);
    if (!o.lo1Hidden) l.push(' ip router ospf UNDERLAY area 0.0.0.0');
    for (const s of [1, 2]) {
      const a = p2p(s, n), mtu = (o.mtu && o.mtu[s]) || 9216;
      l.push(`interface ethernet1/${48 + s}`, ` description -> spine${s} Eth1/${n}`, ' no switchport', ` mtu ${mtu}`, ` ip address ${a.lf}/31`, ' ip ospf network point-to-point', ' ip router ospf UNDERLAY area 0.0.0.0', ' no shutdown');
    }
  }
  if (o.bgp) {
    l.push('nv overlay evpn', 'feature bgp', `router bgp ${ASN}`, ` router-id ${X.lo0}`, ' log-neighbor-changes');
    for (const s of [1, 2]) {
      l.push(` neighbor ${SP[s].lo}`, `  remote-as ${ASN}`, `  description spine${s}`, '  update-source loopback0', '  address-family l2vpn evpn', '   send-community');
      if (!o.noSce) l.push('   send-community extended');
    }
  }
  const vl = o.vlans || [];
  if (vl.length || o.l3) {
    if (!o.bgp) l.push('nv overlay evpn');
    l.push('feature vn-segment-vlan-based', 'feature nv overlay');
    for (const v of vl) { l.push(`vlan ${v}`, ` name ${VL[v].name}`); if (!(o.noSeg && o.noSeg.includes(v))) l.push(` vn-segment ${VL[v].vni}`); }
    l.push('interface nve1', ' no shutdown', ' host-reachability protocol bgp', ' source-interface loopback1');
    for (const v of vl) l.push(` member vni ${VL[v].vni}`, '  ingress-replication protocol bgp');
    if (vl.length) l.push('evpn');
    for (const v of vl) {
      l.push(` vni ${VL[v].vni} l2`, '  rd auto');
      const bad = o.badRt && o.badRt[v];
      l.push(bad ? `  route-target import ${bad}` : '  route-target import auto', '  route-target export auto');
    }
  }
  for (const [p, v] of Object.entries(o.ports || {})) l.push(`interface ${p}`, ' switchport', ' switchport mode access', ` switchport access vlan ${v}`, ' spanning-tree port type edge', ' no shutdown');
  if (o.l3) {
    l.push('feature interface-vlan', 'feature fabric forwarding', `fabric forwarding anycast-gateway-mac ${AGW}`);
    l.push(`vrf context ${VRF}`, ` vni ${L3VNI}`, ' rd auto', ' address-family ipv4 unicast', '  route-target both auto', '  route-target both auto evpn');
    l.push(`vlan ${L3VLAN}`, ' name L3VNI-AURORA', ` vn-segment ${L3VNI}`);
    l.push(`interface vlan${L3VLAN}`, ' description L3VNI AURORA', ' no shutdown', ' mtu 9216', ` vrf member ${VRF}`, ' ip forward');
    for (const v of o.svis || vl) l.push(`interface vlan${v}`, ' no shutdown', ` vrf member ${VRF}`, ` ip address ${VL[v].gw}`, ' fabric forwarding mode anycast-gateway');
    l.push('interface nve1', ` member vni ${L3VNI} associate-vrf`);
    l.push(`router bgp ${ASN}`, ` vrf ${VRF}`, '  address-family ipv4 unicast', '   advertise l2vpn evpn');
    if (o.redist) l.push('    redistribute direct route-map RM-DIRECT-AURORA');
    if (o.redist) l.unshift('route-map RM-DIRECT-AURORA permit 10');
  }
  if (o.extra) l.push(o.extra);
  return l.join('\n');
}
function spec(o) {
  const devs = {};
  for (const [n, c] of Object.entries(o.devs)) devs[n] = { cfg: c, saved: true };
  return { devs, links: [...linksFor(o.leaves), ...(o.links || [])], hosts: o.hosts || [], ext: o.ext || null };
}
const SPINES = (leaves, o = {}) => ({ spine1: spineCfg(1, leaves, o), spine2: spineCfg(2, leaves, o) });
// Helpers de vérification
const full2 = (L, n) => A.ospf(L, n, 'spine1') === 'FULL' && A.ospf(L, n, 'spine2') === 'FULL';
const evpnUp2 = (L, n) => A.bgpUp(L, n, 'spine1') && A.bgpUp(L, n, 'spine2');
const remoteMac = (L, n, mac, vtep) => A.macAt(L, n, mac).some(m => m.remote && api_n2ip(m.vtep) === vtep);
const api_n2ip = x => x == null ? null : A.n2ip(x);
const localMac = (L, n, mac, port) => A.macAt(L, n, mac).some(m => m.local && (!port || m.port === port));
const svi = (L, n, v) => A.ifc(L, n, 'Vlan' + v);

G.VX.lab = { HOSTS, VL, lf, SP, spineCfg, leafCfg, spec, linksFor, FW, hosts };
const T = (...lines) => lines.join('\n');

const LABS = [];
function vpcCfg(n) {
  const me = lf(n), peer = lf(n === 3 ? 4 : 3);
  return T('feature lacp', 'feature vpc', 'vpc domain 34', '  peer-switch', `  role priority ${n === 3 ? 10 : 20}`,
    `  peer-keepalive destination ${peer.mgmt} source ${me.mgmt}`, '  peer-gateway', '  ip arp synchronize',
    'interface port-channel1', '  description vPC peer-link', '  switchport mode trunk', '  spanning-tree port type network', '  vpc peer-link',
    'interface ethernet1/53-54', '  description vPC peer-link', '  switchport mode trunk', '  channel-group 1 mode active', '  no shutdown',
    'interface port-channel10', '  description esx01', '  switchport mode trunk', '  switchport trunk allowed vlan 10', '  vpc 10',
    'interface ethernet1/5', '  description esx01 vmnic0', '  switchport mode trunk', '  switchport trunk allowed vlan 10', '  channel-group 10 mode active', '  no shutdown',
    'interface loopback1', '  ip address 10.0.1.34/32 secondary');
}
const PEERLINK = [['leaf3:Ethernet1/53', 'leaf4:Ethernet1/53'], ['leaf3:Ethernet1/54', 'leaf4:Ethernet1/54']];
const BORDER3 = T('interface ethernet1/48', ' description -> fw01 ethernet1/3', ' no switchport', ` vrf member ${VRF}`, ' ip address 172.16.255.2/30', ' no shutdown');
const FULL = { ospf: true, bgp: true };

// =================================================================================== mission 1
LABS.push({
  id: 'vxlan-1', n: 1, title: 'L\'underlay respire', level: 'Fondation', mins: 20,
  brief: `<p>Les deux spines du DC Marne sont déjà configurés par Ondalis. <b>leaf1</b> et <b>leaf2</b> sortent du carton : un nom, une adresse de management, rien d'autre.</p>
<p>Monte l'<b>underlay</b> : OSPF <code>UNDERLAY</code> en area 0.0.0.0, <code>loopback0</code> (router-id, sessions BGP) et <code>loopback1</code> (future adresse de VTEP) annoncées, liens montants <b>routés en /31</b>, en <b>point à point</b> et en <b>MTU 9216</b>. Puis vérifie de loopback à loopback et sauvegarde.</p>
<ul><li>leaf1 : lo0 10.0.0.11, lo1 10.0.1.11, Eth1/49 → spine1 10.1.1.1/31, Eth1/50 → spine2 10.1.2.1/31</li><li>leaf2 : lo0 10.0.0.12, lo1 10.0.1.12, Eth1/49 → spine1 10.1.1.3/31, Eth1/50 → spine2 10.1.2.3/31</li></ul>`,
  routers: { leaf1: {}, leaf2: {}, spine1: {}, spine2: {} },
  firstWindow: 't:leaf1',
  ...spec({ leaves: [1, 2], devs: { ...SPINES([1, 2]), leaf1: leafCfg(1), leaf2: leafCfg(2) } }),
  objectives: [
    { t: 'leaf1 est en FULL avec spine1 et spine2', c: L => full2(L, 'leaf1') },
    { t: 'leaf2 est en FULL avec spine1 et spine2', c: L => full2(L, 'leaf2') },
    { t: 'Les quatre liens montants des leafs sont en point à point et en MTU 9216', c: L => ['leaf1', 'leaf2'].every(n => ['Ethernet1/49', 'Ethernet1/50'].every(i => { const o = A.oif(L, n, i); return o && o.p2p && o.i.mtu === 9216; })) },
    { t: 'leaf1 joint la loopback1 de leaf2 (10.0.1.12/32) par OSPF sur deux chemins égaux', c: L => { const r = A.route(L, 'leaf1', '10.0.1.12/32'); return !!r && r.paths.length === 2 && r.paths.every(p => p.src === 'ospf'); } },
    { t: 'Un ping de loopback0 à loopback0 entre leaf1 et leaf2 a réussi', c: L => A.ev(L, 'ping', e => e.ok && e.vrf === 'default' && ((e.dev === 'leaf1' && e.dst === A.ip2n('10.0.0.12') && e.src === A.ip2n('10.0.0.11')) || (e.dev === 'leaf2' && e.dst === A.ip2n('10.0.0.11') && e.src === A.ip2n('10.0.0.12')))) },
    { t: 'La configuration qui fonctionne est sauvegardée sur leaf1 et leaf2 (startup = running)', c: L => full2(L, 'leaf1') && full2(L, 'leaf2') && A.saved(L, 'leaf1') && A.saved(L, 'leaf2') },
  ],
  hints: [
    'Sur NX-OS, rien n\'existe tant que la fonction n\'est pas activée : <code>feature ospf</code> d\'abord, sinon <code>router ospf</code> répond « Invalid command ».',
    'Un port Nexus est en niveau 2 par défaut : <code>no switchport</code> avant <code>ip address</code>. Pense aussi à <code>no shutdown</code> et à <code>mtu 9216</code>.',
    'Sous chaque lien : <code>ip ospf network point-to-point</code> puis <code>ip router ospf UNDERLAY area 0.0.0.0</code>. Les deux loopbacks reçoivent la même commande <code>ip router ospf</code>.',
    'Vérifie avec <code>show ip ospf neighbors</code> et <code>show ip route 10.0.1.12/32</code> (deux « *via »), puis <code>ping 10.0.0.11 source-interface loopback0</code> depuis leaf2 et <code>copy running-config startup-config</code> sur les deux leafs.',
  ],
  solution: {
    leaf1: T('configure terminal', 'feature ospf', 'router ospf UNDERLAY', '  router-id 10.0.0.11', '  log-adjacency-changes',
      'interface loopback0', '  description Router-ID et sessions BGP', '  ip address 10.0.0.11/32', '  ip router ospf UNDERLAY area 0.0.0.0',
      'interface loopback1', '  description VTEP', '  ip address 10.0.1.11/32', '  ip router ospf UNDERLAY area 0.0.0.0',
      'interface ethernet1/49', '  description -> spine1 Eth1/1', '  no switchport', '  mtu 9216', '  ip address 10.1.1.1/31', '  ip ospf network point-to-point', '  ip router ospf UNDERLAY area 0.0.0.0', '  no shutdown',
      'interface ethernet1/50', '  description -> spine2 Eth1/1', '  no switchport', '  mtu 9216', '  ip address 10.1.2.1/31', '  ip ospf network point-to-point', '  ip router ospf UNDERLAY area 0.0.0.0', '  no shutdown',
      'end', 'show ip ospf neighbors', 'copy running-config startup-config'),
    leaf2: T('configure terminal', 'feature ospf', 'router ospf UNDERLAY', '  router-id 10.0.0.12', '  log-adjacency-changes',
      'interface loopback0', '  description Router-ID et sessions BGP', '  ip address 10.0.0.12/32', '  ip router ospf UNDERLAY area 0.0.0.0',
      'interface loopback1', '  description VTEP', '  ip address 10.0.1.12/32', '  ip router ospf UNDERLAY area 0.0.0.0',
      'interface ethernet1/49', '  description -> spine1 Eth1/2', '  no switchport', '  mtu 9216', '  ip address 10.1.1.3/31', '  ip ospf network point-to-point', '  ip router ospf UNDERLAY area 0.0.0.0', '  no shutdown',
      'interface ethernet1/50', '  description -> spine2 Eth1/2', '  no switchport', '  mtu 9216', '  ip address 10.1.2.3/31', '  ip ospf network point-to-point', '  ip router ospf UNDERLAY area 0.0.0.0', '  no shutdown',
      'end', 'show ip ospf interface brief', 'show ip route 10.0.1.11/32', 'ping 10.0.0.11 source-interface loopback0', 'copy running-config startup-config'),
  },
  solOrder: ['leaf1', 'leaf2'],
});
// =================================================================================== mission 2
const bgpLeaf = n => T('configure terminal', 'feature bgp', `router bgp ${ASN}`, `  router-id ${lf(n).lo0}`, '  log-neighbor-changes',
  '  neighbor 10.0.0.1', `    remote-as ${ASN}`, '    description spine1', '    update-source loopback0', '    address-family l2vpn evpn', '      send-community', '      send-community extended',
  '  neighbor 10.0.0.2', `    remote-as ${ASN}`, '    description spine2', '    update-source loopback0', '    address-family l2vpn evpn', '      send-community', '      send-community extended',
  'end', 'show bgp l2vpn evpn summary');
const bgpSpine = s => T('configure terminal', 'nv overlay evpn', 'feature bgp', `router bgp ${ASN}`, `  router-id ${SP[s].lo}`, '  log-neighbor-changes', '  address-family l2vpn evpn',
  ...[1, 2].flatMap(n => [`  neighbor ${lf(n).lo0}`, `    remote-as ${ASN}`, `    description leaf${n}`, '    update-source loopback0', '    address-family l2vpn evpn', '      send-community', '      send-community extended', '      route-reflector-client']),
  'end');
LABS.push({
  id: 'vxlan-2', n: 2, title: 'Le plan de contrôle : MP-BGP EVPN', level: 'Fondation', mins: 25,
  brief: `<p>L'underlay tourne. Les leafs ont même déjà leur VNI 10010 et leur <code>nve1</code> : il ne leur manque que <b>la parole</b>.</p>
<p>Monte l'overlay <b>iBGP AS ${ASN}</b>, famille <b>L2VPN EVPN</b>, entre loopbacks : chaque leaf parle aux <b>deux spines</b>, et les spines sont <b>route-reflectors</b> (pas de maillage complet entre leafs). Les communautés étendues doivent voyager : sans elles, pas de route-target.</p>
<p>Réussite : leaf1 découvre leaf2 comme pair NVE, grâce à la route de type 3 réfléchie par les spines.</p>`,
  routers: { spine1: {}, spine2: {}, leaf1: {}, leaf2: {} },
  firstWindow: 't:spine1',
  ...spec({ leaves: [1, 2], devs: { ...SPINES([1, 2]), leaf1: leafCfg(1, { ospf: true, vlans: [10] }), leaf2: leafCfg(2, { ospf: true, vlans: [10] }) } }),
  objectives: [
    { t: 'spine1 et spine2 : « nv overlay evpn » et BGP AS 65001 actifs', c: L => ['spine1', 'spine2'].every(n => { const d = A.dev(L, n); return d.evpnOn && d.bgp && d.bgp.asn === ASN && d.feat.bgp; }) },
    { t: 'leaf1 : sessions EVPN établies avec les deux spines, entre loopbacks', c: L => evpnUp2(L, 'leaf1') && ['10.0.0.1', '10.0.0.2'].every(ip => (A.nbr(L, 'leaf1', ip) || {}).upd === 'loopback0') },
    { t: 'leaf2 : sessions EVPN établies avec les deux spines, entre loopbacks', c: L => evpnUp2(L, 'leaf2') && ['10.0.0.1', '10.0.0.2'].every(ip => (A.nbr(L, 'leaf2', ip) || {}).upd === 'loopback0') },
    { t: 'Les deux spines déclarent leaf1 et leaf2 comme route-reflector-client', c: L => ['spine1', 'spine2'].every(s => ['10.0.0.11', '10.0.0.12'].every(ip => { const x = A.nbr(L, s, ip); return x && x.evpn && x.evpn.rrc; })) },
    { t: 'Les communautés étendues sont envoyées sur les huit demi-sessions', c: L => ['spine1', 'spine2'].every(s => ['10.0.0.11', '10.0.0.12'].every(ip => { const x = A.nbr(L, s, ip); return x && x.evpn && x.evpn.sce; })) && ['leaf1', 'leaf2'].every(n => ['10.0.0.1', '10.0.0.2'].every(ip => { const x = A.nbr(L, n, ip); return x && x.evpn && x.evpn.sce; })) },
    { t: 'leaf1 voit leaf2 (10.0.1.12) en pair NVE et dans sa liste de réplication du VNI 10010', c: L => A.peers(L, 'leaf1').includes('10.0.1.12') && A.ir(L, 'leaf1', 10010).includes('10.0.1.12') },
  ],
  hints: [
    'Sur les spines, <code>router bgp</code> n\'existe qu\'après <code>feature bgp</code>, et <code>address-family l2vpn evpn</code> qu\'après <code>nv overlay evpn</code>.',
    'Une session iBGP entre loopbacks exige <code>update-source loopback0</code> <b>des deux côtés</b> : sinon le leaf présente l\'adresse de son lien /31 et le spine refuse un voisin qu\'il ne connaît pas.',
    'Sous <code>neighbor … / address-family l2vpn evpn</code> : <code>send-community</code> et <code>send-community extended</code> partout, plus <code>route-reflector-client</code> côté spine.',
    'Contrôle : <code>show bgp l2vpn evpn summary</code> (un nombre de préfixes, pas un état), puis sur leaf1 <code>show nve peers</code> et <code>show bgp l2vpn evpn route-type 3</code> (deux chemins, un par spine).',
  ],
  solution: { spine1: bgpSpine(1), spine2: bgpSpine(2), leaf1: bgpLeaf(1), leaf2: T(bgpLeaf(2), 'show nve peers', 'show bgp l2vpn evpn route-type 3') },
  solOrder: ['spine1', 'spine2', 'leaf1', 'leaf2'],
});
// =================================================================================== mission 3
const l2Leaf = (n, host) => T('configure terminal', 'feature nv overlay', 'feature vn-segment-vlan-based', 'vlan 10', '  name WEB', '  vn-segment 10010',
  'interface nve1', '  no shutdown', '  host-reachability protocol bgp', '  source-interface loopback1', '  member vni 10010', '    ingress-replication protocol bgp',
  'evpn', '  vni 10010 l2', '    rd auto', '    route-target import auto', '    route-target export auto',
  'interface ethernet1/5', `  description ${host}`, '  switchport', '  switchport mode access', '  switchport access vlan 10', '  spanning-tree port type edge', '  no shutdown',
  'end', 'show vxlan', 'show nve vni');
LABS.push({
  id: 'vxlan-3', n: 3, title: 'Un VLAN qui traverse la salle', level: 'Intermédiaire', mins: 25,
  brief: `<p>Hugo doit migrer les frontaux web : <b>srv-web01</b> est branché sur leaf1 (Eth1/5), <b>srv-web02</b> sur leaf2 (Eth1/5), tous deux dans le sous-réseau <code>10.10.10.0/24</code>. Underlay et MP-BGP sont prêts.</p>
<p>Étends le <b>VLAN 10 « WEB »</b> sur le <b>VNI 10010</b> : VTEP sur <code>nve1</code> (source <code>loopback1</code>, apprentissage par BGP), réplication des BUM en <b>ingress replication</b> annoncée par BGP, instance EVPN avec <code>rd auto</code> et route-targets automatiques, ports serveurs en accès. Puis prouve-le depuis srv-web01.</p>`,
  routers: { leaf1: {}, leaf2: {}, 'srv-web01': {}, 'srv-web02': {}, spine1: {} },
  firstWindow: 't:leaf1',
  ...spec({ leaves: [1, 2], devs: { ...SPINES([1, 2], { bgp: true }), leaf1: leafCfg(1, FULL), leaf2: leafCfg(2, FULL) }, hosts: hosts('srv-web01', 'srv-web02') }),
  objectives: [
    { t: 'Le VLAN 10 est associé au VNI 10010 sur leaf1 et leaf2', c: L => ['leaf1', 'leaf2'].every(n => (A.dev(L, n).vlans[10] || {}).vni === 10010) },
    { t: 'nve1 est actif sur les deux leafs, source loopback1, apprentissage par le plan de contrôle BGP', c: L => A.vtep(L, 'leaf1') === '10.0.1.11' && A.vtep(L, 'leaf2') === '10.0.1.12' && ['leaf1', 'leaf2'].every(n => A.ifc(L, n, 'nve1').nve.hr) },
    { t: 'Le VNI 10010 est Up en mode CP (L2 [10]) sur les deux leafs', c: L => ['leaf1', 'leaf2'].every(n => { const v = A.vni(L, n, 10010); return v && v.st === 'Up' && v.mode === 'CP' && v.vlan === 10; }) },
    { t: 'Routes de type 3 échangées : chaque leaf a l\'autre dans sa liste de réplication', c: L => A.ir(L, 'leaf1', 10010).includes('10.0.1.12') && A.ir(L, 'leaf2', 10010).includes('10.0.1.11') },
    { t: 'leaf1 apprend la MAC de srv-web02 derrière nve1(10.0.1.12) par une route de type 2', c: L => remoteMac(L, 'leaf1', HOSTS['srv-web02'].mac, '10.0.1.12') && remoteMac(L, 'leaf2', HOSTS['srv-web01'].mac, '10.0.1.11') },
    { t: 'srv-web01 joint srv-web02 (10.10.10.12) à travers la fabric', c: L => A.ping(L, 'srv-web01', '10.10.10.12') },
  ],
  hints: [
    'Deux fonctions à activer : <code>feature nv overlay</code> (l\'interface nve1) et <code>feature vn-segment-vlan-based</code> (la commande <code>vn-segment</code> sous le VLAN).',
    'Sous <code>interface nve1</code> : <code>no shutdown</code>, <code>host-reachability protocol bgp</code>, <code>source-interface loopback1</code>, puis <code>member vni 10010</code> et, dedans, <code>ingress-replication protocol bgp</code>.',
    'L\'instance EVPN se déclare à part : <code>evpn</code> → <code>vni 10010 l2</code> → <code>rd auto</code>, <code>route-target import auto</code>, <code>route-target export auto</code>. Le port serveur : <code>switchport access vlan 10</code> et <code>no shutdown</code>.',
    'Contrôles : <code>show nve vni</code>, <code>show nve peers</code>, <code>show mac address-table vlan 10</code> (une entrée « nve1(10.0.1.12) »), <code>show l2route evpn mac all</code>, puis <code>ping -c 3 10.10.10.12</code> sur srv-web01.',
  ],
  solution: { leaf1: l2Leaf(1, 'srv-web01'), leaf2: T(l2Leaf(2, 'srv-web02'), 'show nve peers', 'show mac address-table vlan 10', 'show l2route evpn mac all'), 'srv-web01': T('ip -br addr', 'ping -c 3 10.10.10.12', 'ip neigh') },
  solOrder: ['leaf1', 'leaf2', 'srv-web01'],
});
// =================================================================================== mission 4
const l3Leaf = n => T('configure terminal', 'feature interface-vlan', 'feature fabric forwarding', `fabric forwarding anycast-gateway-mac ${AGW}`,
  `vrf context ${VRF}`, `  vni ${L3VNI}`, '  rd auto', '  address-family ipv4 unicast', '    route-target both auto', '    route-target both auto evpn',
  `vlan ${L3VLAN}`, '  name L3VNI-AURORA', `  vn-segment ${L3VNI}`,
  `interface vlan${L3VLAN}`, '  description L3VNI AURORA', '  no shutdown', '  mtu 9216', `  vrf member ${VRF}`, '  ip forward',
  'interface vlan10', '  no shutdown', `  vrf member ${VRF}`, '  ip address 10.10.10.1/24', '  fabric forwarding mode anycast-gateway',
  'interface vlan20', '  no shutdown', `  vrf member ${VRF}`, '  ip address 10.10.20.1/24', '  fabric forwarding mode anycast-gateway',
  'interface nve1', `  member vni ${L3VNI} associate-vrf`,
  `router bgp ${ASN}`, `  vrf ${VRF}`, '    address-family ipv4 unicast', '      advertise l2vpn evpn',
  'end', 'show nve vni');
LABS.push({
  id: 'vxlan-4', n: 4, title: 'Passerelle anycast et IRB symétrique', level: 'Intermédiaire', mins: 30,
  brief: `<p>Les VLAN 10 (web) et 20 (bases de données) sont étendus sur leaf1 et leaf2. Mais <b>srv-web01</b> (VLAN 10, leaf1) ne joint pas <b>srv-db01</b> (VLAN 20, leaf2) : personne ne route.</p>
<p>Crée la VRF de locataire <b>${VRF}</b> avec son <b>L3VNI ${L3VNI}</b> (VLAN ${L3VLAN}, SVI en <code>ip forward</code>), puis une <b>passerelle anycast</b> identique sur chaque leaf : même IP (<code>.1</code>), même MAC virtuelle <code>${AGW}</code>. Le routage entre VLAN devient <b>symétrique</b> : chaque leaf route en entrée et le transit se fait sur le L3VNI.</p>`,
  routers: { leaf1: {}, leaf2: {}, 'srv-web01': {}, 'srv-db01': {} },
  firstWindow: 't:leaf1',
  ...spec({ leaves: [1, 2], devs: { ...SPINES([1, 2], { bgp: true }), leaf1: leafCfg(1, { ...FULL, vlans: [10, 20], ports: { 'ethernet1/5': 10 } }), leaf2: leafCfg(2, { ...FULL, vlans: [10, 20], ports: { 'ethernet1/6': 20 } }) }, hosts: hosts('srv-web01', 'srv-db01') }),
  objectives: [
    { t: `Le L3VNI ${L3VNI} est Up et rattaché à la VRF ${VRF} sur leaf1 et leaf2`, c: L => ['leaf1', 'leaf2'].every(n => { const v = A.vni(L, n, L3VNI); return v && v.l3 && v.st === 'Up' && v.vrf === VRF; }) },
    { t: `Passerelles anycast identiques : Vlan10 et Vlan20 actifs, mêmes IP, MAC ${AGW}, sur les deux leafs`, c: L => ['leaf1', 'leaf2'].every(n => { const a = A.agw(L, n, 10), b = A.agw(L, n, 20); return a && b && a.ip === '10.10.10.1/24' && b.ip === '10.10.20.1/24' && a.vrf === VRF && b.vrf === VRF && a.mac === AGW; }) },
    { t: `leaf1 a une route hôte 10.10.20.21/32 dans ${VRF}, via le VTEP 10.0.1.12, segid ${L3VNI}`, c: L => { const r = A.vroute(L, 'leaf1', VRF, '10.10.20.21/32'); return !!r && r.paths.some(p => p.src === 'bgp' && A.n2ip(p.vtep) === '10.0.1.12' && p.segid === L3VNI); } },
    { t: `La route de type 2 MAC/IP de srv-db01 porte le RT 65001:${L3VNI} et la Router MAC de leaf2`, c: L => A.best(L, 'leaf1', r => r.t === 2 && r.ip === A.ip2n('10.10.20.21')).some(p => p.r.rts.includes('65001:' + L3VNI) && p.r.rmac === A.rmac(L, 'leaf2')) },
    { t: 'srv-web01 joint srv-db01 (routé, deux sauts IP)', c: L => A.ping(L, 'srv-web01', '10.10.20.21') },
    { t: `srv-web01 a résolu sa passerelle 10.10.10.1 en ${AGW}`, c: L => { const x = L.H['srv-web01'].neigh['10.10.10.1']; return !!x && x.mac === AGW; } },
  ],
  hints: [
    'Trois fonctions : <code>feature interface-vlan</code>, <code>feature fabric forwarding</code>, et la MAC virtuelle globale <code>fabric forwarding anycast-gateway-mac</code>.',
    `La VRF : <code>vrf context ${VRF}</code> → <code>vni ${L3VNI}</code>, <code>rd auto</code>, puis sous <code>address-family ipv4 unicast</code> : <code>route-target both auto</code> <b>et</b> <code>route-target both auto evpn</code>.`,
    `Le L3VNI a besoin d'un VLAN (<code>vlan ${L3VLAN}</code> + <code>vn-segment ${L3VNI}</code>), d'une SVI sans adresse (<code>vrf member</code> + <code>ip forward</code>) et d'un <code>member vni ${L3VNI} associate-vrf</code> sous nve1. Attention : <code>vrf member</code> efface l'adresse IP déjà posée sur une SVI.`,
    `Côté BGP : <code>router bgp ${ASN}</code> → <code>vrf ${VRF}</code> → <code>address-family ipv4 unicast</code> → <code>advertise l2vpn evpn</code>. Vérifie avec <code>show ip route vrf ${VRF}</code> (segid, tunnelid, encap: VXLAN) puis <code>ping 10.10.20.21</code> et <code>ip neigh</code> sur srv-web01.`,
  ],
  solution: { leaf1: l3Leaf(1), leaf2: T(l3Leaf(2), `show ip route vrf ${VRF}`, 'show bgp l2vpn evpn 10.10.10.11', 'show l2route evpn mac-ip all'), 'srv-web01': T('ip route', 'ping -c 3 10.10.20.21', 'ip neigh'), 'srv-db01': T('ping -c 3 10.10.10.11') },
  solOrder: ['leaf1', 'leaf2', 'srv-web01', 'srv-db01'],
});
// =================================================================================== mission 5
LABS.push({
  id: 'vxlan-5', n: 5, title: 'Double attachement : vPC et VTEP anycast', level: 'Avancé', mins: 35,
  brief: `<p>Le nouvel hôte de virtualisation <b>esx01</b> arrive avec deux cartes en agrégat LACP : une vers <b>leaf3</b> (Eth1/5), une vers <b>leaf4</b> (Eth1/5). Les deux leafs sont reliés par deux câbles (Eth1/53-54) et par leur réseau de management.</p>
<p>Monte la paire <b>vPC domaine 34</b> : peer-keepalive sur mgmt0, peer-link Po1 en trunk, <b>vPC 10</b> vers esx01 (trunk, VLAN 10). Puis donne à la paire une <b>adresse de VTEP commune</b> (<code>10.0.1.34</code>, secondaire sur loopback1) : le reste de la fabric ne doit voir esx01 que derrière ce VTEP anycast.</p>
<p>leaf3 : mgmt 172.31.0.13 · leaf4 : mgmt 172.31.0.14. leaf3 sera primaire (priorité 10).</p>`,
  routers: { leaf3: {}, leaf4: {}, leaf1: {}, 'srv-web01': {}, esx01: {} },
  firstWindow: 't:leaf3',
  ...spec({ leaves: [1, 3, 4], links: PEERLINK, devs: { ...SPINES([1, 3, 4], { bgp: true }), leaf1: leafCfg(1, { ...FULL, vlans: [10], ports: { 'ethernet1/5': 10 } }), leaf3: leafCfg(3, { ...FULL, vlans: [10] }), leaf4: leafCfg(4, { ...FULL, vlans: [10] }) }, hosts: hosts('srv-web01', 'esx01') }),
  objectives: [
    { t: 'vPC domaine 34 : « peer adjacency formed ok » sur leaf3 et leaf4, leaf3 primaire', c: L => ['leaf3', 'leaf4'].every(n => { const v = A.vpc(L, n); return v && v.adj && v.dom === 34; }) && A.vpc(L, 'leaf3').role === 'primary' },
    { t: 'Le peer-keepalive passe par mgmt0 dans les deux sens', c: L => ['leaf3', 'leaf4'].every(n => (A.vpc(L, n) || {}).ka) },
    { t: 'Le peer-link Po1 (trunk, LACP actif sur Eth1/53-54) est up des deux côtés', c: L => ['leaf3', 'leaf4'].every(n => { const v = A.vpc(L, n); return v && v.pl === 'port-channel1' && v.plUp && A.ifc(L, n, 'Ethernet1/53').cgm === 'active' && A.ifc(L, n, 'Ethernet1/54').cgm === 'active'; }) },
    { t: 'Le vPC 10 vers esx01 est up et cohérent sur les deux leafs', c: L => ['leaf3', 'leaf4'].every(n => { const x = ((A.vpc(L, n) || {}).vpcs || {})[10]; return x && x.up && x.cons === 'success'; }) },
    { t: 'VTEP anycast : leaf3 et leaf4 encapsulent tous deux avec 10.0.1.34, annoncée dans l\'underlay', c: L => A.vtep(L, 'leaf3') === '10.0.1.34' && A.vtep(L, 'leaf4') === '10.0.1.34' && !!A.route(L, 'leaf1', '10.0.1.34/32') },
    { t: 'leaf1 voit la MAC d\'esx01 uniquement derrière nve1(10.0.1.34)', c: L => { const m = A.macAt(L, 'leaf1', HOSTS.esx01.mac); return m.length > 0 && m.every(x => x.remote && A.n2ip(x.vtep) === '10.0.1.34'); } },
    { t: 'srv-web01 joint esx01 avec des trames pleines (1472 octets, DF)', c: L => A.ping(L, 'srv-web01', '10.10.10.31', 1472, true) },
  ],
  hints: [
    '<code>feature lacp</code> et <code>feature vpc</code> sur les deux leafs, puis <code>vpc domain 34</code> avec <code>peer-keepalive destination &lt;mgmt du voisin&gt; source &lt;mon mgmt&gt;</code>. <code>role priority 10</code> sur leaf3 pour qu\'il soit primaire.',
    'Le peer-link : <code>interface port-channel1</code> en <code>switchport mode trunk</code> puis <code>vpc peer-link</code> ; les membres : <code>interface ethernet1/53-54</code>, trunk, <code>channel-group 1 mode active</code>, <code>no shutdown</code>.',
    'Vers esx01 : <code>interface port-channel10</code> (trunk, VLAN 10 autorisé) + <code>vpc 10</code>, et <code>channel-group 10 mode active</code> sur Eth1/5. Le mode et les VLAN doivent être identiques des deux côtés (cohérence de type 1).',
    'Le VTEP commun : <code>interface loopback1</code> → <code>ip address 10.0.1.34/32 secondary</code> sur les deux leafs. Vérifie <code>show vpc brief</code>, <code>show nve interface nve1 detail</code> (secondary), puis sur leaf1 <code>show mac address-table vlan 10</code> et <code>show nve peers</code>.',
  ],
  solution: { leaf3: T('configure terminal', vpcCfg(3), 'end', 'show vpc brief'), leaf4: T('configure terminal', vpcCfg(4), 'end', 'show vpc brief', 'show port-channel summary', 'show nve interface nve1 detail'), leaf1: T('show nve peers', 'show mac address-table vlan 10'), 'srv-web01': T('ping -c 3 -M do -s 1472 10.10.10.31') },
  solOrder: ['leaf3', 'leaf4', 'leaf1', 'srv-web01'],
});
// =================================================================================== mission 6
LABS.push({
  id: 'vxlan-6', n: 6, title: 'Quatre pannes dans la fabric', level: 'Avancé', mins: 40,
  brief: `<p>Lundi, 8 h 10. Le week-end, un intervenant d'Ondalis a « finalisé » leaf3 et quelques réglages. Depuis : le NOC signale que <b>srv-web01 ne joint plus srv-web02</b>, que <b>srv-db01 et srv-db02</b> se voient… mais que les sauvegardes entre eux échouent dès que les paquets grossissent.</p>
<p><b>Quatre pannes</b>, toutes classiques en production : une loopback de VTEP qui n'est plus annoncée, un VLAN privé de son VNI, un route-target faux, un lien de l'underlay resté à 1500. Les sessions BGP, elles, sont toutes établies : ne te fie pas qu'à elles.</p>
<p>Outils : <code>show nve peers</code>, <code>show nve vni</code>, <code>show vxlan</code>, <code>show running-config evpn</code>, <code>show ip route 10.0.1.x/32</code>, <code>show interface ethernet1/x</code>, <code>ping … packet-size 8972 df-bit</code>, et <code>ping -M do -s 1472</code> sur les serveurs.</p>`,
  routers: { leaf1: {}, leaf2: {}, leaf3: {}, spine2: {}, 'srv-web01': {}, 'srv-db01': {} },
  firstWindow: 't:srv-web01',
  ...spec({ leaves: [1, 2, 3], devs: { ...SPINES([1, 2, 3], { bgp: true }), spine2: spineCfg(2, [1, 2, 3], { bgp: true, mtu: { 3: 1500 } }),
    leaf1: leafCfg(1, { ...FULL, vlans: [10], ports: { 'ethernet1/5': 10 }, badRt: { 10: '65001:10100' } }),
    leaf2: leafCfg(2, { ...FULL, vlans: [10, 20], ports: { 'ethernet1/5': 10, 'ethernet1/6': 20 }, lo1Hidden: true }),
    leaf3: leafCfg(3, { ...FULL, vlans: [20], ports: { 'ethernet1/6': 20 }, noSeg: [20], mtu: { 2: 1500 } }) }, hosts: hosts('srv-web01', 'srv-web02', 'srv-db01', 'srv-db02') }),
  objectives: [
    { t: 'La loopback1 de leaf2 (VTEP 10.0.1.12) est de nouveau connue des deux spines', c: L => !!A.route(L, 'spine1', '10.0.1.12/32') && !!A.route(L, 'spine2', '10.0.1.12/32') },
    { t: 'leaf3 : le VLAN 20 retrouve son VNI 10020, et le VNI est Up', c: L => (A.dev(L, 'leaf3').vlans[20] || {}).vni === 10020 && (A.vni(L, 'leaf3', 10020) || {}).st === 'Up' },
    { t: 'leaf1 importe à nouveau le VNI 10010 avec le bon route-target (65001:10010)', c: L => { const e = A.dev(L, 'leaf1').evis[10010]; return !!e && !e.imp.includes('65001:10100') && (e.imp.includes('auto') || e.imp.includes('65001:10010')); } },
    { t: 'Le lien spine2 ↔ leaf3 est en MTU 9216 aux deux bouts, adjacence FULL', c: L => A.ifc(L, 'spine2', 'Ethernet1/3').mtu === 9216 && A.ifc(L, 'leaf3', 'Ethernet1/50').mtu === 9216 && A.ospf(L, 'spine2', 'leaf3') === 'FULL' },
    { t: 'srv-web01 joint srv-web02 avec des paquets de 1472 octets, DF positionné', c: L => A.ping(L, 'srv-web01', '10.10.10.12', 1472, true) },
    { t: 'srv-db01 joint srv-db02 avec des paquets de 1472 octets, DF positionné', c: L => A.ping(L, 'srv-db01', '10.10.20.22', 1472, true) },
  ],
  hints: [
    'Méthode : du bas vers le haut. Underlay d\'abord (<code>show ip route 10.0.1.12/32</code> sur un spine), puis le mapping VLAN ↔ VNI (<code>show vxlan</code>, <code>show nve vni</code>), puis l\'EVPN (<code>show running-config evpn</code>), enfin le MTU.',
    'Un VNI en état Down avec « L2 [--] » : le VLAN n\'a plus de <code>vn-segment</code>. Un pair NVE absent alors que BGP est établi : la loopback du VTEP distant n\'est pas joignable dans l\'underlay, donc ses routes EVPN sont invalides.',
    'Le route-target : <code>evpn</code> → <code>vni 10010 l2</code> → <code>no route-target import 65001:10100</code> puis <code>route-target import auto</code>.',
    'Le MTU : <code>show interface ethernet1/3 | include MTU</code> sur spine2, <code>ping 10.0.1.12 source 10.0.1.13 packet-size 8972 df-bit</code> sur leaf3. Corrige les deux bouts du lien avec <code>mtu 9216</code>. Contrôle final : <code>ping -c 3 -M do -s 1472 …</code> sur les serveurs.',
  ],
  solution: {
    'srv-web01': T('ping -c 3 10.10.10.12', 'ping -c 3 -M do -s 1472 10.10.10.12'),
    leaf2: T('show nve peers', 'show ip ospf interface brief', 'configure terminal', 'interface loopback1', '  ip router ospf UNDERLAY area 0.0.0.0', 'end', 'copy running-config startup-config'),
    leaf3: T('show nve vni', 'show vxlan', 'configure terminal', 'vlan 20', '  vn-segment 10020', 'end', 'ping 10.0.1.12 source 10.0.1.13 packet-size 8972 df-bit', 'show interface ethernet1/50', 'configure terminal', 'interface ethernet1/50', '  mtu 9216', 'end'),
    spine2: T('show interface ethernet1/3 | include MTU', 'configure terminal', 'interface ethernet1/3', '  mtu 9216', 'end', 'show ip ospf neighbors'),
    leaf1: T('show running-config evpn', 'configure terminal', 'evpn', '  vni 10010 l2', '    no route-target import 65001:10100', '    route-target import auto', 'end', 'show nve peers', 'show l2route evpn mac all'),
    'srv-db01': T('ping -c 3 -M do -s 1472 10.10.20.22'),
  },
  solOrder: ['srv-web01', 'leaf2', 'leaf3', 'spine2', 'leaf1', 'srv-db01'],
});
// =================================================================================== mission 7
LABS.push({
  id: 'vxlan-7', n: 7, title: 'Sortir de la fabric : border leaf et type 5', level: 'Avancé', mins: 30,
  brief: `<p>Les serveurs se parlent ; ils doivent maintenant <b>sortir</b> : mises à jour, API des partenaires de la billetterie. La sortie passe par <b>leaf3</b>, le <b>border leaf</b>, relié au pare-feu <b>fw01</b> (Eth1/48, <code>172.16.255.2/30</code> dans la VRF ${VRF} ; fw01 = <code>172.16.255.1</code>, qui connaît déjà le retour vers <code>10.10.0.0/16</code>).</p>
<p>Sur leaf3 : une <b>route par défaut statique</b> dans la VRF vers fw01, injectée dans BGP EVPN en <b>route de type 5</b>, et les sous-réseaux connectés redistribués par une route-map. Sur leaf1 : redistribue aussi les sous-réseaux connectés, pour que les hôtes silencieux restent joignables. Test : srv-web01 doit joindre la sonde externe <code>203.0.113.10</code>.</p>`,
  routers: { leaf3: {}, leaf1: {}, 'srv-web01': {} },
  firstWindow: 't:leaf3',
  ...spec({ leaves: [1, 3], devs: { ...SPINES([1, 3], { bgp: true }), leaf1: leafCfg(1, { ...FULL, vlans: [10], ports: { 'ethernet1/5': 10 }, l3: true, svis: [10] }), leaf3: leafCfg(3, { ...FULL, l3: true, svis: [], extra: BORDER3 }) }, hosts: hosts('srv-web01'), ext: FW([['leaf3', 'Ethernet1/48']]) }),
  objectives: [
    { t: `leaf3 : route statique 0.0.0.0/0 vers 172.16.255.1 dans la VRF ${VRF}`, c: L => { const r = A.vroute(L, 'leaf3', VRF, '0.0.0.0/0'); return !!r && r.paths.some(p => p.src === 'static' && A.n2ip(p.nh) === '172.16.255.1'); } },
    { t: `leaf1 apprend 0.0.0.0/0 dans ${VRF} via le VTEP de leaf3 (10.0.1.13), segid ${L3VNI}`, c: L => { const r = A.vroute(L, 'leaf1', VRF, '0.0.0.0/0'); return !!r && r.paths.some(p => p.src === 'bgp' && A.n2ip(p.vtep) === '10.0.1.13' && p.segid === L3VNI); } },
    { t: `La route de type 5 0.0.0.0/0 reçue par leaf1 porte le RT 65001:${L3VNI} et la Router MAC de leaf3`, c: L => A.best(L, 'leaf1', r => r.t === 5 && r.len === 0).some(p => p.r.rts.includes('65001:' + L3VNI) && p.r.rmac === A.rmac(L, 'leaf3')) },
    { t: `leaf3 apprend le sous-réseau 10.10.10.0/24 de leaf1 en type 5 (redistribution des connectés)`, c: L => { const r = A.vroute(L, 'leaf3', VRF, '10.10.10.0/24'); return !!r && r.paths.some(p => p.src === 'bgp' && A.n2ip(p.vtep) === '10.0.1.11'); } },
    { t: 'leaf1 connaît le réseau de transit 172.16.255.0/30 (supervision de fw01)', c: L => { const r = A.vroute(L, 'leaf1', VRF, '172.16.255.0/30'); return !!r && r.paths.some(p => p.src === 'bgp'); } },
    { t: 'srv-web01 joint la sonde externe 203.0.113.10', c: L => A.ping(L, 'srv-web01', '203.0.113.10') },
  ],
  hints: [
    `La statique se pose dans la VRF, pas en global : <code>vrf context ${VRF}</code> → <code>ip route 0.0.0.0/0 172.16.255.1</code>.`,
    'NX-OS ne redistribue jamais sans route-map : crée <code>route-map RM-DIRECT-AURORA permit 10</code> (sur leaf3 et sur leaf1) avant de l\'utiliser.',
    `Sous <code>router bgp ${ASN}</code> → <code>vrf ${VRF}</code> → <code>address-family ipv4 unicast</code> : <code>network 0.0.0.0/0</code> (la route doit exister dans la VRF) et <code>redistribute direct route-map RM-DIRECT-AURORA</code>.`,
    `Vérifie sur leaf1 : <code>show bgp l2vpn evpn route-type 5</code>, <code>show bgp l2vpn evpn 0.0.0.0/0</code> (Extcommunity : RT, ENCAP:8, Router MAC), <code>show ip route vrf ${VRF} 0.0.0.0/0</code>, puis <code>ping -c 3 203.0.113.10</code> sur srv-web01.`,
  ],
  solution: {
    leaf3: T(`show ip route vrf ${VRF}`, 'configure terminal', `vrf context ${VRF}`, '  ip route 0.0.0.0/0 172.16.255.1', 'route-map RM-DIRECT-AURORA permit 10', `router bgp ${ASN}`, `  vrf ${VRF}`, '    address-family ipv4 unicast', '      network 0.0.0.0/0', '      redistribute direct route-map RM-DIRECT-AURORA', 'end', `show ip route vrf ${VRF} 0.0.0.0/0`, `ping 172.16.255.1 vrf ${VRF}`),
    leaf1: T('configure terminal', 'route-map RM-DIRECT-AURORA permit 10', `router bgp ${ASN}`, `  vrf ${VRF}`, '    address-family ipv4 unicast', '      redistribute direct route-map RM-DIRECT-AURORA', 'end', 'show bgp l2vpn evpn route-type 5', 'show bgp l2vpn evpn 0.0.0.0/0', `show ip route vrf ${VRF} 0.0.0.0/0`),
    'srv-web01': T('ping -c 3 203.0.113.10'),
  },
  solOrder: ['leaf3', 'leaf1', 'srv-web01'],
});
// =================================================================================== mission 8
const BOSS_BORDER3 = T(BORDER3, `vrf context ${VRF}`, ' ip route 0.0.0.0/0 172.16.255.1', 'route-map RM-DIRECT-AURORA permit 10', `router bgp ${ASN}`, ` vrf ${VRF}`, '  address-family ipv4 unicast', '   network 0.0.0.0/0', '   redistribute direct route-map RM-DIRECT-AURORA');
LABS.push({
  id: 'vxlan-8', n: 8, title: 'Veille de match : la billetterie', level: 'Avancé', mins: 45,
  brief: `<p>Vendredi, 17 h 30. Demain, l'ouverture de la billetterie du derby. Karim veut trois choses avant 19 h :</p>
<ol><li><b>Comprendre pourquoi srv-web01 ne voit plus srv-web02</b> depuis l'intervention de mardi sur leaf2 — alors que toutes les sessions BGP sont établies et que leaf2 annonce bien ses routes.</li>
<li><b>Faire taire l'alerte « duplicate host »</b> qui tourne en boucle : quelqu'un a cloné une VM sans changer sa MAC.</li>
<li><b>Ouvrir le VLAN 30 « BILLETTERIE »</b> (VNI 10030, passerelle anycast <code>10.10.30.1/24</code>) sur leaf1, où <b>billet01</b> (Eth1/7) attend déjà, et le faire sortir vers <code>203.0.113.10</code> par les border leafs.</li></ol>
<p>Puis <b>sauvegarde</b> tout ce que tu as touché. La paire vPC leaf3/leaf4 (VTEP anycast 10.0.1.34) porte la sortie vers fw01.</p>`,
  routers: { leaf1: {}, leaf2: {}, spine1: {}, 'srv-web01': {}, billet01: {} },
  firstWindow: 't:srv-web01',
  ...spec({ leaves: [1, 2, 3, 4], links: PEERLINK, devs: { ...SPINES([1, 2, 3, 4], { bgp: true }),
    leaf1: leafCfg(1, { ...FULL, vlans: [10, 20], l3: true, svis: [10, 20], ports: { 'ethernet1/5': 10, 'ethernet1/7': 30, 'ethernet1/8': 10 }, redist: true }),
    leaf2: leafCfg(2, { ...FULL, vlans: [10, 20], l3: true, svis: [10, 20], ports: { 'ethernet1/5': 10, 'ethernet1/6': 20 }, noSce: true, redist: true }),
    leaf3: leafCfg(3, { ...FULL, vlans: [10], l3: true, svis: [10], extra: T(vpcCfg(3), BOSS_BORDER3) }),
    leaf4: leafCfg(4, { ...FULL, vlans: [10], l3: true, svis: [10], extra: vpcCfg(4) }) },
    hosts: hosts('srv-web01', 'srv-web02', 'srv-db01', 'esx01', 'billet01', 'srv-web02-clone'), ext: FW([['leaf3', 'Ethernet1/48']]) }),
  objectives: [
    { t: 'leaf2 envoie de nouveau les communautés étendues à spine1 et spine2', c: L => ['10.0.0.1', '10.0.0.2'].every(ip => { const x = A.nbr(L, 'leaf2', ip); return x && x.evpn && x.evpn.sce; }) },
    { t: 'Plus aucune MAC en double dans la fabric : le port du clone (leaf1 Eth1/8) est arrêté', c: L => !A.dups(L).length && A.ifc(L, 'leaf1', 'Ethernet1/8').shut },
    { t: 'leaf1 apprend srv-web02 derrière nve1(10.0.1.12), en type 2 avec route-target', c: L => remoteMac(L, 'leaf1', HOSTS['srv-web02'].mac, '10.0.1.12') },
    { t: 'VLAN 30 ↔ VNI 10030 Up sur leaf1, avec la passerelle anycast 10.10.30.1/24 dans AURORA', c: L => (A.vni(L, 'leaf1', 10030) || {}).st === 'Up' && (A.vni(L, 'leaf1', 10030) || {}).vlan === 30 && (A.agw(L, 'leaf1', 30) || {}).ip === '10.10.30.1/24' && (A.agw(L, 'leaf1', 30) || {}).vrf === VRF },
    { t: 'billet01 joint la sonde externe 203.0.113.10 par les border leafs', c: L => A.ping(L, 'billet01', '203.0.113.10') },
    { t: 'srv-web01 joint srv-web02 avec des paquets de 1472 octets, DF positionné', c: L => A.ping(L, 'srv-web01', '10.10.10.12', 1472, true) },
    { t: 'Corrections sauvegardées : la startup-config de leaf1 et de leaf2 contient l\'état réparé', c: L => A.saved(L, 'leaf1') && A.saved(L, 'leaf2') && ['10.0.0.1', '10.0.0.2'].every(ip => (A.nbr(L, 'leaf2', ip) || {}).evpn && A.nbr(L, 'leaf2', ip).evpn.sce) && !!A.dev(L, 'leaf1').vlans[30] },
  ],
  hints: [
    'Sur leaf1, <code>show l2route evpn mac all</code> et <code>show bgp l2vpn evpn 0050.56a1.1012</code> : les routes de leaf2 arrivent… sans ligne « Extcommunity ». Sans route-target, aucun VNI ne les importe.',
    'Sur leaf2 : <code>show bgp l2vpn evpn neighbors 10.0.0.1</code> ne dit pas « Extended community attribute sent » (et <code>… advertised-routes</code> confirme que les routes partent bien : c\'est leur contenu qui est incomplet). Corrige sous chaque <code>neighbor</code> → <code>address-family l2vpn evpn</code> → <code>send-community extended</code>.',
    'La MAC en double : <code>show logging last 20</code> et <code>show mac address-table address 0050.56a1.1012</code> sur leaf1. Le clone est sur Eth1/8 : <code>shutdown</code>, avec une description qui explique pourquoi.',
    'VLAN 30 sur leaf1 : <code>vlan 30</code> + <code>vn-segment 10030</code>, <code>interface vlan30</code> (VRF, IP, anycast), <code>member vni 10030</code> + ingress replication sous nve1, <code>vni 10030 l2</code> sous evpn. Puis <code>copy running-config startup-config</code> sur leaf1 et leaf2.',
  ],
  solution: {
    'srv-web01': T('ping -c 3 10.10.10.12', 'ping -c 3 -M do -s 1472 10.10.10.12'),
    leaf2: T('show logging last 20', 'show bgp l2vpn evpn neighbors 10.0.0.1', 'show bgp l2vpn evpn neighbors 10.0.0.1 advertised-routes', 'configure terminal', `router bgp ${ASN}`, '  neighbor 10.0.0.1', '    address-family l2vpn evpn', '      send-community extended', '  neighbor 10.0.0.2', '    address-family l2vpn evpn', '      send-community extended', 'end', 'copy running-config startup-config'),
    spine1: T('show bgp l2vpn evpn summary', 'show bgp l2vpn evpn route-type 2'),
    leaf1: T('show nve peers', 'show l2route evpn mac all', 'show bgp l2vpn evpn 0050.56a1.1012', 'show logging last 20', 'show mac address-table address 0050.56a1.1012',
      'configure terminal', 'interface ethernet1/8', '  description QUARANTAINE clone de srv-web02 (MAC dupliquee)', '  shutdown',
      'vlan 30', '  name BILLETTERIE', '  vn-segment 10030',
      'interface vlan30', '  no shutdown', `  vrf member ${VRF}`, '  ip address 10.10.30.1/24', '  fabric forwarding mode anycast-gateway',
      'interface nve1', '  member vni 10030', '    ingress-replication protocol bgp',
      'evpn', '  vni 10030 l2', '    rd auto', '    route-target import auto', '    route-target export auto',
      'end', 'show nve vni', 'copy running-config startup-config'),
    billet01: T('ip route', 'ping -c 3 203.0.113.10'),
  },
  solOrder: ['leaf2', 'spine1', 'leaf1', 'srv-web01', 'billet01'],
});

G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

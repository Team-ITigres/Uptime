/* Uptime — lab blanc CCIE, module Deploy, Operate and Optimize, section 1.0 n° 1. AMORCE : quatre tâches pour prouver le socle, à
   remplacer par une section complète (45 minutes, 4 à 8 tâches). Moteur : cours cciroute (G.CRT). Format : tools/certif/LAB.md. */
(function (G) {
'use strict';
const L = G.UPTIME_LAB = G.UPTIME_LAB || {}; L.ccie = L.ccie || {};
const J = (...a) => a.flat(9).join('\n');
const vrf = (n, rd) => [`vrf definition ${n}`, ` rd 65000:${rd}`, ' address-family ipv4', ' exit-address-family', ' address-family ipv6', ' exit-address-family'];
const itf = (n, v, ip, ip6, ...x) => [`interface ${n}`, x.filter(l => /encapsulation/.test(l)), v ? ` vrf forwarding ${v}` : [], ` ip address ${ip}`, ` ipv6 address ${ip6}`, x.filter(l => !/encapsulation/.test(l))];
const M30 = '255.255.255.252', M24 = '255.255.255.0', PHY = n => Array.from({ length: n }, (_, k) => 'Gi0/0/' + k);
const host = (n, r, ifn, net, site) => ({ n, r, ifn, ip: `10.${net}.${site}.10`, gw: `10.${net}.${site}.1`, ip6: `2001:db8:${net}:${site}::10`, gw6: `2001:db8:${net}:${site}::1` });
const same = (S, rn) => S.R[rn].init === G.CRT.runText(S.R[rn]);

L.ccie['doo-net-1'] = {
  title: 'La billetterie du stade',
  draft: 1,
  engine: 'cciroute',
  build: () => ({
    brief: '<p>Le siège (<b>SIEGE</b>) et le stade (<b>STADE</b>) partagent une fibre, avec deux VRF : <b>BILLET</b> et <b>VIDEO</b>. Le dépôt (<b>DEPOT</b>) est géré par un prestataire et vient d\'être raccordé au siège, dans BILLET.</p><p>Léa : « Depuis la maintenance d\'hier, les caisses du stade ne joignent plus rien. Les caméras, elles, marchent. »</p><ul><li>BILLET utilise OSPF, processus <b>10</b>, area 0, dans les deux familles.</li><li>La fibre transporte des paquets IP de <b>1500 octets</b> : aucune MTU réduite, aucun <code>mtu-ignore</code>.</li><li>DEPOT n\'est pas modifiable. Il a déjà une route par défaut vers SIEGE, sans protocole de routage.</li><li>STADE ne porte aucune route statique.</li></ul>',
    routers: {
      SIEGE: { phy: PHY(4), cfg: J(vrf('BILLET', 10), vrf('VIDEO', 30), 'ipv6 unicast-routing', 'interface loopback10', ' vrf forwarding BILLET', ' ip address 10.255.10.1 255.255.255.255',
        itf('gi0/0/0.10', 'BILLET', `172.16.10.1 ${M30}`, '2001:db8:10:ff00::1/64', ' encapsulation dot1q 10', ' ospfv3 10 ipv6 area 0'), itf('gi0/0/0.30', 'VIDEO', `172.16.30.1 ${M30}`, '2001:db8:30:ff00::1/64', ' encapsulation dot1q 30'),
        itf('gi0/0/1', 'BILLET', `172.16.10.5 ${M30}`, '2001:db8:10:ff01::1/64', ' description Vers DEPOT'), itf('gi0/0/2', 'BILLET', `10.10.1.1 ${M24}`, '2001:db8:10:1::1/64', ' ospfv3 10 ipv6 area 0'), itf('gi0/0/3', 'VIDEO', `10.30.1.1 ${M24}`, '2001:db8:30:1::1/64'),
        'router ospf 10 vrf BILLET', ' passive-interface gi0/0/2', ' network 172.16.10.0 0.0.0.3 area 0', ' network 10.10.1.0 0.0.0.255 area 0', 'router ospfv3 10', ' address-family ipv6 unicast vrf BILLET', '  passive-interface gi0/0/2',
        `ip route vrf VIDEO 10.30.2.0 ${M24} 172.16.30.2`, 'ipv6 route vrf VIDEO 2001:db8:30:2::/64 2001:db8:30:ff00::2') },
      STADE: { phy: PHY(3), cfg: J(vrf('BILLET', 10), vrf('VIDEO', 30), 'ipv6 unicast-routing', 'interface loopback10', ' vrf forwarding BILLET', ' ip address 10.255.10.2 255.255.255.255',
        itf('gi0/0/0.10', 'BILLET', `172.16.10.2 ${M30}`, '2001:db8:10:ff00::2/64', ' encapsulation dot1q 10', ' ip mtu 1400', ' ospfv3 10 ipv6 area 0'), itf('gi0/0/0.30', 'VIDEO', `172.16.30.2 ${M30}`, '2001:db8:30:ff00::2/64', ' encapsulation dot1q 30'),
        itf('gi0/0/1', 'BILLET', `10.10.2.1 ${M24}`, '2001:db8:10:2::1/64', ' ospfv3 10 ipv6 area 0'), itf('gi0/0/2', 'VIDEO', `10.30.2.1 ${M24}`, '2001:db8:30:2::1/64'),
        'router ospf 10 vrf BILLET', ' passive-interface gi0/0/1', ' network 172.16.10.0 0.0.0.3 area 0', ' network 10.10.2.0 0.0.0.255 area 0', 'router ospfv3 10', ' address-family ipv6 unicast vrf BILLET', '  passive-interface gi0/0/0.10', '  passive-interface gi0/0/1',
        `ip route vrf VIDEO 10.30.1.0 ${M24} 172.16.30.1`, 'ipv6 route vrf VIDEO 2001:db8:30:1::/64 2001:db8:30:ff00::1') },
      DEPOT: { phy: PHY(2), cfg: J('ipv6 unicast-routing', itf('gi0/0/0', '', `172.16.10.6 ${M30}`, '2001:db8:10:ff01::2/64'), itf('gi0/0/1', '', `10.10.3.1 ${M24}`, '2001:db8:10:3::1/64'), 'ip route 0.0.0.0 0.0.0.0 172.16.10.5', 'ipv6 route ::/0 2001:db8:10:ff01::1') },
    },
    links: [['SIEGE:Gi0/0/0', 'STADE:Gi0/0/0'], ['SIEGE:Gi0/0/1', 'DEPOT:Gi0/0/0']],
    vc: { BILLET: 1, VIDEO: 2 },
    hosts: [host('SRV-BIL', 'SIEGE', 'Gi0/0/2', 10, 1), host('NVR', 'SIEGE', 'Gi0/0/3', 30, 1), host('CAISSE', 'STADE', 'Gi0/0/1', 10, 2), host('CAM', 'STADE', 'Gi0/0/2', 30, 2), host('SCAN', 'DEPOT', 'Gi0/0/1', 10, 3)],
    pos: { SIEGE: [360, 120], STADE: [170, 120], DEPOT: [560, 120] }, hpos: { CAISSE: [50, 50], CAM: [50, 200], 'SRV-BIL': [300, 250], NVR: [430, 250], SCAN: [700, 120] },
    objectives: [
      { t: 'Rétablis la billetterie entre STADE et SIEGE : OSPFv2 et OSPFv3 FULL sur la fibre, CAISSE joint SRV-BIL en IPv4 et en IPv6.', pts: 10, pt: '1.2.k', see: 'cciroute',
        why: 'Deux fautes, une par famille : `ip mtu 1400` bloquait OSPFv2 en EXSTART, et `passive-interface` empêchait OSPFv3 de parler sur la fibre.',
        c: (S, A) => A.adj(S, 'SIEGE', 'Gi0/0/0.10', 'ospf')?.st === 'FULL' && A.nbr(S, 'SIEGE', 'STADE', 'o3', 'BILLET') && A.both(S, 'CAISSE', 'SRV-BIL')
          && ['SIEGE', 'STADE'].every(r => { const i = S.R[r].ifs['Gi0/0/0.10']; return !i.os.mi && G.CRT.mtuOf(S.R[r], i) === 1500; }) },
      { t: 'Donne aux caisses du stade l\'accès au dépôt : CAISSE joint SCAN dans les deux familles, et STADE apprend ces routes par OSPF.', pts: 10, pt: '1.2.h', see: 'cciroute',
        why: 'SIEGE porte une route statique par famille vers le dépôt, dans la VRF BILLET, et la redistribue dans OSPF.',
        c: (S, A) => A.both(S, 'CAISSE', 'SCAN') && A.src(S, 'STADE', 'BILLET', '10.10.3.0/24') === 'ospf 10' && S.R.STADE.routes.every(x => x.vrf === 'VIDEO') },
      { t: 'Une coupure de la fibre doit être vue par OSPFv2 et par OSPFv3 en moins d\'une seconde, sans toucher aux temporisateurs d\'OSPF.', pts: 6, pt: '1.2.j', see: 'cciroute',
        why: 'BFD sur la sous-interface des deux routeurs, puis associé à OSPF dans chaque famille : trois paquets perdus suffisent.',
        c: S => ['SIEGE', 'STADE'].every(r => { const i = S.R[r].ifs['Gi0/0/0.10']; return ['ospf', 'o3'].every(p => Object.values(S.c.bfd).some(b => b.rn === r && b.ifn === i.name && b.st === 'Up' && b.cl.includes(p) && b.det.ms < 1000)) && [i.os, i.o3].every(x => x.hello == null && x.dead == null); }) },
      { t: 'Ne casse rien : CAM joint toujours NVR, BILLET et VIDEO restent isolées, DEPOT n\'est pas modifié.', pts: 4, pt: '1.2.d', see: 'cciroute', keep: 1,
        why: 'Les deux VRF partagent la fibre par deux sous-interfaces : seule celle de BILLET devait changer.',
        c: (S, A) => A.both(S, 'CAM', 'NVR') && A.none(S, 'CAISSE', 'NVR') && A.none(S, 'CAM', 'SRV-BIL') && same(S, 'DEPOT') },
    ],
    solution: {
      STADE: J('enable', 'show ip ospf neighbor', 'configure terminal', 'interface gi0/0/0.10', ' no ip mtu', ' bfd interval 250 min_rx 250 multiplier 3', 'router ospf 10', ' bfd all-interfaces', 'router ospfv3 10', ' address-family ipv6 unicast vrf BILLET', '  no passive-interface gi0/0/0.10', '  bfd all-interfaces', 'end', 'write memory'),
      SIEGE: J('enable', 'configure terminal', 'interface gi0/0/0.10', ' bfd interval 250 min_rx 250 multiplier 3', `ip route vrf BILLET 10.10.3.0 ${M24} 172.16.10.6`, 'ipv6 route vrf BILLET 2001:db8:10:3::/64 2001:db8:10:ff01::2', 'router ospf 10', ' bfd all-interfaces', ' redistribute static', 'router ospfv3 10', ' address-family ipv6 unicast vrf BILLET', '  bfd all-interfaces', '  redistribute static', 'end', 'show ip route vrf BILLET', 'write memory'),
    },
    solOrder: ['STADE', 'SIEGE'],
  }),
};
})(typeof window !== 'undefined' ? window : globalThis);

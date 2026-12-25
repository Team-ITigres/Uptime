/* Uptime — lab blanc CCIE, module Deploy, Operate and Optimize, section 4.0 n° 1 : le nouveau stade de Lyon, côté sécurité.
   Moteur : cours ccisec (G.CSC). Format : tools/certif/LAB.md. Une panne (trois fautes qui se masquent), cinq constructions, une tâche
   « ne pas casser ». Les objectifs essaient le réseau (bail, usurpation, connexion SSH, serveur muet, port ajouté), jamais la frappe. */
(function (G) {
'use strict';
const L = G.UPTIME_LAB = G.UPTIME_LAB || {}; L.ccie = L.ccie || {};
const P = '2001:db8:a0:', M24 = '255.255.255.0', M30 = '255.255.255.252', RT = 'rt-stade01', SW = 'sw-acces01', UP = 'Gi1/0/1';
const J = (...a) => a.flat(9).join('\n');
const itf = (n, desc, v4, ll, v6, ...x) => [`interface ${n}`, ` description ${desc}`, ` ip address ${v4}`, ` ipv6 address fe80::${ll} link-local`, ` ipv6 address ${v6}`, x, ' no shutdown'];
const acc = (p, desc) => [`interface Gi1/0/${p}`, ` description ${desc}`, ' switchport access vlan 30', ' switchport mode access'];
const head = n => [`hostname ${n}`, 'clock timezone CET 1 0', 'clock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00', 'ipv6 unicast-routing'];
// machines des guichets : [nom, port, adresse IPv4]
const BAUX = [['caisse1', 'Gi1/0/3'], ['pc-lea', 'Gi1/0/5']], FIXE = ['imp-hall', 'Gi1/0/7'], PORTS = [UP, 'Gi1/0/3', 'Gi1/0/5', 'Gi1/0/7', 'Gi1/0/14'];
const CAISSE = ['10.10.20.90', P + '20::90'], WEB = ['203.0.113.34', '2001:db8:f1:80::34'], IMP = '10.10.30.200', WIFI = ['198.51.100.77', '2001:db8:40::77'];
// la politique COPP est en place et jette ce qu'aucune classe ne reconnaît, dans les deux familles
const coppOk = (S, A) => { const d = S.D[RT], c = d.cp && d.pm[d.cp] && d.pm[d.cp].cl.find(z => z.n === 'class-default'); return !!c && !!c.act && (c.act.k === 'drop' || c.act.ca === 'drop') && ['Balayage', 'Balayage IPv6'].every(n => A.loss(S, RT, n) === 1); };
// un port du VLAN 30 configuré demain, sans rien d'autre que son VLAN
const demain = M => Object.assign(M.D[SW].ifs['Gi1/0/9'], { vlan: 30, acc: true, shut: false });
// sans route vers le siège en IPv6 (tâche 1 non faite), on en prête une à la copie : la tâche 6 se juge seule
const prete = M => { if (!M.c.nb.some(n => n.d === RT && n.pr === 'ospfv3' && n.up)) M.D[RT].routes.push({ p: G.CSC.p6(P + '20::'), l: 64, nh: G.CSC.p6(P + 'c::1'), ifn: null, ad: 1 }); };

L.ccie['doo-serv-1'] = {
  title: 'Les guichets de Lyon',
  engine: 'ccisec',
  build: () => ({
    view: '',
    brief: '<p>Le second stade d\'Aurora ouvre à Lyon dans six semaines. Les guichets sont câblés et le Wi-Fi public émet, mais presque rien n\'est protégé. Tu travailles sur <b>rt-stade01</b> et <b>sw-acces01</b>. Le siège (<b>rt-siege01</b>) et l\'opérateur (<b>rt-oper01</b>) ne sont pas modifiables.</p>'
      + '<p>Léa, au guichet : « La caisse finit par ouvrir le serveur, mais en IPv6, rien ne passe. » Quentin confirme : depuis le durcissement de lundi, le voisin <b>OSPFv3</b> du siège n\'est jamais remonté. En IPv4, tout va bien.</p>'
      + '<ul><li><b>Guichets</b> (VLAN 30), sur <code>Gi0/0/1</code> : 10.10.30.0/24 et <code>2001:db8:a0:30::/64</code>.</li>'
      + '<li><b>Serveurs du siège</b>, par <code>Gi0/0/0</code> : 10.10.20.0/24 et <code>2001:db8:a0:20::/64</code>.</li>'
      + '<li><b>Wi-Fi public</b>, sur <code>Gi0/0/2</code> : 198.51.100.0/24 et <code>2001:db8:40::/64</code>.</li>'
      + '<li><b>Internet</b>, par <code>Gi0/0/3</code> : les routes par défaut sont déjà posées.</li></ul>'
      + '<ul><li>Réseau interne d\'Aurora : <b>10.0.0.0/8</b> et <code>2001:db8:a0::/48</code>.</li>'
      + '<li><b>srv-caisse</b> : 10.10.20.90 et <code>2001:db8:a0:20::90</code>, en HTTPS. <b>srv-dhcp01</b> : 10.10.20.67. <b>web01</b>, sur Internet : 203.0.113.34 et <code>2001:db8:f1:80::34</code>.</li>'
      + '<li>sw-acces01 : rt-stade01 sur <code>Gi1/0/1</code>, caisse1 sur <code>Gi1/0/3</code>, pc-lea sur <code>Gi1/0/5</code>, imp-hall sur <code>Gi1/0/7</code>, pc-ondalis (portable du prestataire) sur <code>Gi1/0/14</code>.</li>'
      + '<li>caisse1 et pc-lea sont en DHCP. L\'imprimante <b>imp-hall</b> garde son adresse fixe : 10.10.30.200, MAC <code>0080.77d4.1be0</code>.</li>'
      + '<li><b>srv-tac01</b> (10.10.20.49) est déjà déclaré sur rt-stade01, mais rien ne s\'en sert. Il ne connaît le routeur que par l\'adresse de <code>Loopback0</code>, 10.10.255.21. Comptes : <code>quentin</code> / <code>Velo-2027</code> sur le serveur, <code>secours</code> / <code>Coffre-Fort-27</code> sur le routeur.</li></ul>'
      + '<p><b>Contraintes générales</b></p><ul><li>Aucune route statique ajoutée, aucun port coupé.</li><li>La politique <code>COPP</code> reste en place et son <code>class-default</code> continue de <b>jeter</b>.</li><li>La liste <code>WAN6-IN</code> reste sur <code>Gi0/0/0</code> et refuse toujours les connexions IPv6 ouvertes depuis le siège.</li><li>Seul <code>Gi1/0/1</code> peut devenir un port de confiance.</li><li>Les deux équipements sont sauvegardés.</li></ul>',
    routers: { [RT]: {}, [SW]: {}, 'adm-ql01': {}, caisse1: {}, 'pc-lea': {}, 'client-ext': {} },
    pos: { [RT]: [375, 120], 'rt-siege01': [625, 60], SRV: [625, 170], 'srv-caisse': [505, 285], 'srv-dhcp01': [590, 285], 'srv-tac01': [670, 285], 'adm-ql01': [725, 225], 'rt-oper01': [200, 30], web01: [60, 30], [SW]: [195, 165], caisse1: [50, 125], 'pc-lea': [50, 225], 'imp-hall': [130, 290], 'pc-ondalis': [240, 290], 'client-ext': [375, 280] },
    seg: { SRV: 'serveurs du siège' },
    net: {
      at: '09:30', devs: [RT, SW, 'rt-siege01', 'rt-oper01'], names: { 'caisse.aurora.local': CAISSE, 'billetterie.aurora-sport.fr': WEB },
      hosts: {
        caisse1: { ip: 'dhcp', v6: P + '30::21/64', gw6: 'fe80::1', svc: ['tcp/445'] }, 'pc-lea': { ip: 'dhcp', v6: 'slaac' }, 'imp-hall': { ip: IMP + '/24', gw: '10.10.30.1', mac: '0080.77d4.1be0', svc: ['tcp/9100'] },
        'pc-ondalis': { v6: 'slaac', ra: { pfx: 'fd42:bad:cafe:1::', pref: 'high' } }, 'client-ext': { role: 'supporter, sur le Wi-Fi public de Lyon', ip: WIFI[0] + '/24', gw: '198.51.100.1', v6: WIFI[1] + '/64', gw6: 'fe80::1' },
        'srv-caisse': { ip: '10.10.20.90/24', gw: '10.10.20.1', v6: P + '20::90/64', gw6: 'fe80::1', svc: ['tcp/443'] }, 'srv-dhcp01': { ip: '10.10.20.67/24', gw: '10.10.20.1', svc: ['udp/67'], pool4: { caisse1: '10.10.30.21', 'pc-lea': '10.10.30.35' } },
        'srv-tac01': { ip: '10.10.20.49/24', gw: '10.10.20.1', svc: ['tcp/49', 'tcp/22'], tac: { clients: { '10.10.255.21': 'Tac-Lyon-27' }, users: { quentin: { pw: 'Velo-2027', priv: 15 } } } }, 'adm-ql01': { ip: '10.10.20.10/24', gw: '10.10.20.1', v6: P + '20::10/64', gw6: 'fe80::1' },
        web01: { ip: WEB[0] + '/28', gw: '203.0.113.33', v6: WEB[1] + '/64', gw6: 'fe80::1', svc: ['tcp/443'] },
      },
      segs: [
        { id: 'V30', kind: 'lan', sw: SW, vlan: 30, port: { [RT]: UP, caisse1: 'Gi1/0/3', 'pc-lea': 'Gi1/0/5', 'imp-hall': 'Gi1/0/7', 'pc-ondalis': 'Gi1/0/14' }, ends: [RT + ':Gi0/0/1', 'caisse1', 'pc-lea', 'imp-hall', 'pc-ondalis'] },
        { id: 'WAN', ends: [RT + ':Gi0/0/0', 'rt-siege01:Gi0/0/0'] }, { id: 'WIFI', ends: [RT + ':Gi0/0/2', 'client-ext'] }, { id: 'NET', ends: [RT + ':Gi0/0/3', 'rt-oper01:Gi0/0/0'] }, { id: 'WEB', ends: ['rt-oper01:Gi0/0/1', 'web01'] },
        { id: 'SRV', kind: 'lan', ends: ['rt-siege01:Gi0/0/1', 'srv-caisse', 'srv-dhcp01', 'srv-tac01', 'adm-ql01'] },
      ],
      adj: ['ospf', 'ospfv3'].map(pr => ({ pr, a: RT + ':Gi0/0/0', b: 'rt-siege01:Gi0/0/0', pps: 6 })),
      routes: { [RT]: [['10.10.20.0/24', '10.10.0.1', 'Gi0/0/0'], [P + '20::/64', 'fe80::1', 'Gi0/0/0']], 'rt-siege01': [['10.10.30.0/24', '10.10.0.2', 'Gi0/0/0'], ['10.10.255.21/32', '10.10.0.2', 'Gi0/0/0'], [P + '30::/64', 'fe80::2', 'Gi0/0/0']] },
      traffic: [
        { n: 'SSH de Quentin', d: RT, i: 'Gi0/0/0', pr: 'tcp', s: '10.10.20.10', dst: '10.10.255.21', sp: 51000, dp: 22, pps: 6, sz: 120, good: true }, { n: 'ARP', d: RT, i: 'Gi0/0/1', pr: 'arp', s: '10.10.30.21', dst: '10.10.30.1', pps: 5, sz: 64, good: true },
        { n: 'Balayage', d: RT, i: 'Gi0/0/1', pr: 'udp', s: '10.10.30.99', dst: '10.10.30.1', sp: 4444, dp: 1900, pps: 700, sz: 90 }, { n: 'Balayage IPv6', d: RT, i: 'Gi0/0/1', pr: 'udp', s: P + '30::99', dst: P + '30::1', sp: 4444, dp: 1900, pps: 300, sz: 110 },
      ],
      cfg: {
        [RT]: J(head(RT), 'interface Loopback0', ' ip address 10.10.255.21 255.255.255.255', 'ip domain name aurora.local', 'crypto key generate rsa modulus 2048', 'username secours privilege 15 secret Coffre-Fort-27',
          'aaa new-model', 'tacacs server TAC01', ' address ipv4 10.10.20.49', ' key Tac-Lyon-27', 'aaa group server tacacs+ SIEGE', ' server name TAC01', 'aaa authentication login default local', 'aaa authorization exec default local',
          'ip access-list extended COPP-ROUTAGE', ' permit ospf any any', 'ip access-list extended COPP-GESTION', ' permit tcp 10.10.20.0 0.0.0.255 any eq 22', ' permit udp any any eq bootps', ' permit icmp any any', 'ipv6 access-list COPP-ICMP6', ' permit icmp any any',
          'ipv6 access-list WAN6-IN', ' sequence 10 permit icmp any any', ` sequence 20 permit tcp ${P}20::/64 ${P}130::/64 established`, ' sequence 30 deny ipv6 any any',
          'class-map match-any ROUTAGE', ' match access-group name COPP-ROUTAGE', 'class-map match-any GESTION', ' match access-group name COPP-GESTION', ' match access-group name COPP-ICMP6', ' match protocol arp',
          'policy-map COPP', ' class ROUTAGE', '  police cir 8000000 conform-action transmit exceed-action transmit', ' class GESTION', '  police rate 400 pps conform-action transmit exceed-action drop', ' class class-default', '  police rate 100 pps conform-action drop exceed-action drop', 'control-plane', ' service-policy input COPP',
          itf('Gi0/0/0', 'Vers rt-siege01', `10.10.0.2 ${M30}`, 2, P + 'c::2/64', ' ipv6 traffic-filter WAN6-IN in'), itf('Gi0/0/1', 'Guichets', `10.10.30.1 ${M24}`, 1, P + '30::1/64', ' ip helper-address 10.10.20.67'),
          itf('Gi0/0/2', 'Wi-Fi public', `198.51.100.1 ${M24}`, 1, '2001:db8:40::1/64'), itf('Gi0/0/3', 'Vers rt-oper01', `203.0.113.2 ${M30}`, 2, '2001:db8:f1::2/64'),
          'ip route 0.0.0.0 0.0.0.0 203.0.113.1', 'ipv6 route ::/0 2001:db8:f1::1', 'line vty 0 15', ' transport input ssh'),
        [SW]: J('hostname ' + SW, 'clock timezone CET 1 0', 'clock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00', acc(1, 'Vers rt-stade01'), acc(3, 'Caisse 1'), acc(5, 'Guichet de Lea'), acc(7, 'Imprimante a billets'), acc(14, 'Prestataire Ondalis')),
        'rt-siege01': J(head('rt-siege01'), itf('Gi0/0/0', 'Vers Lyon', `10.10.0.1 ${M30}`, 1, P + 'c::1/64'), itf('Gi0/0/1', 'Serveurs', `10.10.20.1 ${M24}`, 1, P + '20::1/64')),
        'rt-oper01': J(head('rt-oper01'), itf('Gi0/0/0', 'Stade de Lyon', `203.0.113.1 ${M30}`, 1, '2001:db8:f1::1/64'), itf('Gi0/0/1', 'Internet', '203.0.113.33 255.255.255.240', 1, '2001:db8:f1:80::1/64'), `ip route 198.51.100.0 ${M24} 203.0.113.2`, 'ipv6 route 2001:db8:40::/64 2001:db8:f1::2'),
      },
    },
    objectives: [
      { t: 'Panne. Rétablis l\'IPv6 entre les guichets et le siège : OSPFv3 monte entre rt-stade01 et rt-siege01, et caisse1 ouvre srv-caisse en HTTPS par une route apprise du siège. COPP et WAN6-IN restent en place et filtrent toujours.', pts: 3, pt: '4.1.a', see: 'ccisec',
        why: 'Trois fautes l\'une derrière l\'autre : `WAN6-IN` refusait OSPFv3 (protocole 89), puis `COPP` le jetait dans `class-default` faute de liste IPv6 dans ROUTAGE, puis la ligne des réponses de `WAN6-IN` visait `2001:db8:a0:130::/64` au lieu de `30`. Une ligne `permit 89 any any` dans chaque liste, une classe complétée et un préfixe corrigé suffisent.',
        c: (S, A) => A.nb(S, RT, 'ospfv3') === 1 && A.ok(S, 'caisse1', CAISSE[1], 'tcp', 443) && S.D[RT].routes.length === 2 && coppOk(S, A) && !!S.D[RT].ifs['Gi0/0/0'].in6
          && !A.ok(S, 'srv-caisse', P + '30::21', 'tcp', 445) && !A.spoof(S, 'srv-caisse', CAISSE[1], P + '30::21', 'tcp', 445).ok },
      { t: 'Quentin se connecte en SSH à rt-stade01 (10.10.255.21) avec son compte TACACS+, au niveau 15. Le compte secours n\'entre en SSH que si le serveur ne répond pas, au même niveau. La console n\'utilise que le compte local.', pts: 3, pt: '4.1.b', see: 'ccisec',
        why: 'Une liste nommée pour les VTY, en authentification et en autorisation d\'exec (`group SIEGE local`), sans toucher à la liste `default` de la console. Le serveur n\'accepte que `Loopback0`, d\'où `ip tacacs source-interface Loopback0`, et ses réponses viennent du port 49 : `COPP` doit les reconnaître.',
        c: (S, A) => { const ssh = (M, u, p) => A.ssh(M, 'adm-ql01', '10.10.255.21', u, p), q = ssh(S, 'quentin', 'Velo-2027');
          const con = M => { const x = A.con(M, RT, 'secours', 'Coffre-Fort-27'); return x.ok && !!x.by && x.by.m === 'local' && !A.con(M, RT, 'quentin', 'Velo-2027').ok; }, mort = M => { M.D['srv-tac01'].down = true; };
          return q.ok && q.priv === 15 && !!q.by && q.by.m === 'group' && !ssh(S, 'secours', 'Coffre-Fort-27').ok && con(S) && coppOk(S, A) && A.what(S, mort, M => { const x = ssh(M, 'secours', 'Coffre-Fort-27'); return x.ok && x.priv === 15 && con(M); }); } },
      { t: 'Dans le VLAN 30, seul srv-dhcp01 distribue des adresses IPv4, même si un faux serveur est branché sur un port de poste, actuel ou futur. caisse1 et pc-lea ont leur bail, et sw-acces01 connaît le port de chacun.', pts: 2, pt: '4.2.a', see: 'ccisec',
        why: '`ip dhcp snooping` sur le VLAN 30, avec `Gi1/0/1` seul port de confiance. Le commutateur ajoute alors l\'option 82, que le relais refuse : `ip dhcp relay information trusted` sur rt-stade01, ou `no ip dhcp snooping information option`. Les machines qui avaient déjà un bail doivent le redemander pour entrer dans la table.',
        c: (S, A) => { const X = G.CSC, d = S.D[SW], neuf = (M, h) => { delete M.st.l4[h]; X.compute(M); return (M.st.l4[h] || {}).from === 'srv-dhcp01'; };
          return BAUX.every(([h, p]) => { const b = A.sb(S, SW, h); return !!b && b.ifn === p && b.ip === S.D[h].ip && A.try(S, M => neuf(M, h)); }) && PORTS.slice(1).every(p => !d.ifs[p].snT)
            && ['Gi1/0/14', 'Gi1/0/9'].every(p => A.what(S, demain, M => A.plug(M, 'V30', 'intrus', { ip: '192.168.43.1/24', dhcp4: { ip: '192.168.43.77', gw: '192.168.43.1' } }, p, N => BAUX.every(([h]) => neuf(N, h))))); } },
      { t: 'Sur les quatre ports de machines, sw-acces01 jette toute source IPv4 qui n\'est pas celle de la machine branchée, et tout ARP qui revendique l\'adresse d\'une autre. caisse1, pc-lea et imp-hall continuent de travailler.', pts: 2, pt: '4.2.a', see: 'ccisec',
        why: '`ip verify source` sur les quatre ports et `ip arp inspection vlan 30`, avec `ip arp inspection trust` vers le routeur. L\'imprimante ne passe jamais par DHCP : il lui faut une ligne `ip source binding` pour source guard, et une liste ARP pour ARP inspection.',
        c: (S, A) => { const X = G.CSC, M3 = BAUX.map(b => b[0]).concat(FIXE[0]), d = S.D[SW];
          return M3.every(h => A.ok(S, h, CAISSE[0], 'tcp', 443) && ['10.10.30.250', ...M3.filter(o => o !== h).map(o => A.txt(S.D[o].ip))].every(a => !A.spoof(S, h, a, CAISSE[0]).ok)
              && A.what(S, M => { M.D[h].steal4 = X.ip2n('10.10.30.1'); }, M => !Object.keys(M.c.steal4).length))
            && ['10.10.30.99/24', IMP + '/24'].every(ip => A.plug(S, 'V30', 'intrus', { ip, gw: '10.10.30.1', steal4: '10.10.30.1' }, 'Gi1/0/14', M => !Object.keys(M.c.steal4).length && ['tcp', 'icmp'].every(pr => !X.walk(M, 'intrus', { pr, s: M.D.intrus.ip, d: X.ip2n(CAISSE[0]), sp: 50000, dp: 443, ty: 8 }, 0).ok)))
            && PORTS.slice(1).every(p => !!d.ifs[p].vs && !d.ifs[p].daiT); } },
      { t: 'Dans le VLAN 30, rt-stade01 est la seule passerelle IPv6 que les postes acceptent. Un port ajouté demain à ce VLAN est protégé sans autre réglage, et pc-ondalis reste branché.', pts: 2, pt: '4.2.c', see: 'ccisec',
        why: 'Le portable du prestataire envoyait des annonces de routeur, avec une préférence haute. Une politique RA guard `device-role host` posée sous `vlan configuration 30` protège tous les ports, y compris les futurs ; `Gi1/0/1` reçoit une politique `device-role router`, sinon la vraie passerelle disparaît aussi.',
        c: (S, A) => { const seul = z => z.gw.length === 1 && z.gw[0].from === RT, ra = { v6: 'slaac', ra: { pfx: 'fd66::', pref: 'high' } };
          return seul(A.h6(S, 'pc-lea')) && A.h6(S, 'pc-lea').a.length === 1 && S.c.up[SW + '|Gi1/0/14'] && ['Gi1/0/9', 'Gi1/0/14', 'Gi1/0/3', 'Gi1/0/7'].every(p => A.what(S, demain, M => A.plug(M, 'V30', 'intrus', ra, p, N => seul(N.c.h6['pc-lea'])))); } },
      { t: 'Le Wi-Fi public garde tout Internet, ping compris, mais n\'atteint aucune adresse interne d\'Aurora, celles de rt-stade01 comprises. Un paquet dont la source n\'est pas du réseau Wi-Fi est jeté. En IPv4 et en IPv6.', pts: 2, pt: '4.2.b', see: 'ccisec',
        why: 'Sur `Gi0/0/2`, en entrée : une liste par famille qui refuse `10.0.0.0/8` ou `2001:db8:a0::/48` puis autorise le reste, et `verify unicast source reachable-via rx` pour les fausses sources. En IPv6, `permit ipv6 any any` à la fin laisse aussi passer la découverte de voisins.',
        c: (S, A) => { const dedans = [['10.10.20.90', '10.10.30.200', '10.10.255.21', '10.10.0.2', '10.10.30.1'], [P + '20::90', P + '30::21', P + 'c::2', P + '30::1']], faux = [['10.10.30.21', '10.10.20.10', '8.8.8.8', '192.168.7.7'], [P + '30::21', '2001:db8:dead::1', '2001:db8:f1:80::99']];
          return WEB.every(a => A.ok(S, 'client-ext', a, 'tcp', 443) && A.ok(S, 'client-ext', a)) && A.what(S, prete, M => [0, 1].every(k => dedans[k].every(a => ['tcp', 'icmp', 'udp'].every(pr => { const r = A.spoof(M, 'client-ext', WIFI[k], a, pr, 445); return !r.ok && r.why !== 'copp' && r.at === RT; }))
            && faux[k].every(s => [WEB[k], dedans[k][0]].every(a => !A.spoof(M, 'client-ext', s, a).ok)))); } },
      { t: 'Ne casse rien : guichets et imprimante en service en IPv4, Wi-Fi public vers web01, OSPF, COPP et WAN6-IN actifs, aucun port coupé, aucune route statique ajoutée, rt-stade01 et sw-acces01 sauvegardés.', pts: 1, pt: '4.2.a', see: 'ccisec', keep: 1,
        why: 'Chaque protection s\'appuie sur un registre : le remplir avant d\'activer la protection évite la coupure. Un seul `write memory` oublié suffit à perdre cette tâche.',
        c: (S, A) => ['caisse1', 'pc-lea'].every(h => A.ok(S, h, CAISSE[0], 'tcp', 443)) && A.ok(S, 'caisse1', IMP, 'tcp', 9100) && WEB.every(a => A.ok(S, 'client-ext', a, 'tcp', 443)) && A.nb(S, RT, 'ospf') === 1 && coppOk(S, A) && S.D[RT].ifs['Gi0/0/0'].in6 === 'WAN6-IN'
          && PORTS.every(p => { const i = S.D[SW].ifs[p]; return !i.shut && !i.err && i.vlan === 30 && (p === UP || (!i.snT && !i.daiT)); }) && Object.values(S.D[RT].ifs).slice(0, 4).every(i => !i.shut) && S.D[RT].routes.length === 2 && A.saved(S, RT, SW) },
    ],
    solution: {
      [RT]: J('enable', 'show ipv6 ospf neighbor', 'show ipv6 access-list WAN6-IN', 'show policy-map control-plane', 'configure terminal',
        'ipv6 access-list WAN6-IN', 'no sequence 20', 'sequence 15 permit 89 any any', `sequence 20 permit tcp ${P}20::/64 ${P}30::/64 established`, 'exit',
        'ipv6 access-list COPP-ROUTAGE6', 'permit 89 any any', 'exit', 'class-map match-any ROUTAGE', 'match access-group name COPP-ROUTAGE6', 'exit',
        'ip access-list extended COPP-GESTION', 'permit tcp host 10.10.20.49 eq tacacs any', 'exit', 'ip tacacs source-interface Loopback0', 'aaa authentication login VTY group SIEGE local', 'aaa authorization exec VTY group SIEGE local', 'line vty 0 15', 'login authentication VTY', 'authorization exec VTY', 'exit',
        'interface gi0/0/1', 'ip dhcp relay information trusted', 'exit',
        'ip access-list extended WIFI-IN', 'deny ip any 10.0.0.0 0.255.255.255', 'permit ip any any', 'exit', 'ipv6 access-list WIFI6-IN', `deny ipv6 any ${P}:/48`, 'permit ipv6 any any', 'exit',
        'interface gi0/0/2', 'ip access-group WIFI-IN in', 'ipv6 traffic-filter WIFI6-IN in', 'ip verify unicast source reachable-via rx', 'ipv6 verify unicast source reachable-via rx', 'end',
        'test aaa group SIEGE quentin Velo-2027 legacy', 'show ipv6 ospf neighbor', 'write memory'),
      [SW]: J('enable', 'configure terminal', 'ip dhcp snooping vlan 30', 'ip dhcp snooping', 'interface gi1/0/1', 'ip dhcp snooping trust', 'ip arp inspection trust', 'exit',
        'ipv6 nd raguard policy POSTES', 'device-role host', 'ipv6 nd raguard policy ROUTEUR', 'device-role router', 'interface gi1/0/1', 'ipv6 nd raguard attach-policy ROUTEUR', 'vlan configuration 30', 'ipv6 nd raguard attach-policy POSTES', 'exit',
        'interface range gi1/0/3 , gi1/0/5', 'shutdown', 'no shutdown', 'exit', 'do show ip dhcp snooping binding',
        'arp access-list FIXES', 'permit ip host 10.10.30.200 mac host 0080.77d4.1be0', 'exit', 'ip arp inspection filter FIXES vlan 30', 'ip source binding 0080.77d4.1be0 vlan 30 10.10.30.200 interface gi1/0/7',
        'interface range gi1/0/3 , gi1/0/5 , gi1/0/7 , gi1/0/14', 'ip verify source', 'exit', 'ip arp inspection vlan 30', 'end', 'show ip verify source', 'write memory'),
      caisse1: 'curl -6 https://caisse.aurora.local/', 'pc-lea': 'ip -6 route', 'client-ext': J('curl -6 https://billetterie.aurora-sport.fr/', 'nc -zv 10.10.30.21 445'), 'adm-ql01': J('ssh quentin@10.10.255.21', 'Velo-2027', 'show privilege', 'exit'),
    },
    solOrder: [RT, SW, 'caisse1', 'pc-lea', 'client-ext', 'adm-ql01'],
  }),
};
})(typeof window !== 'undefined' ? window : globalThis);

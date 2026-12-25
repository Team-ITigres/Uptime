/* Uptime — lab blanc CCIE, module Deploy, Operate and Optimize, section 2.0 n° 1 : politiques SD-WAN du second stade (2.2.c, 2.2.e, 2.2.f).
   Moteur : cours ccisdwpol (G.CPOL). LYON-E1 n'est pas dans le catalogue du cours : il est décrit ici, avec les aides NS.device et NS.edgeCfg.
   Format : tools/certif/LAB.md. */
(function (G) {
'use strict';
const L = G.UPTIME_LAB = G.UPTIME_LAB || {}; L.ccie = L.ccie || {};
const J = (...a) => a.flat(9).join('\n');
const LY = 'LYON-E1', HQ = 'SIEGE-E1', ST = 'STADE-E1', BO = 'BOUT-E1', EN = 'ENTREPOT-E1', PRO = 'TOURNIQUETS';
const S = { [HQ]: 1, [ST]: 2, [BO]: 3, [EN]: 6, [LY]: 7 };
const ip = (n, v, h = 10) => `10.${S[n]}.${v}.${h}`, i6 = (n, v, h = 10) => `2001:db8:${S[n]}:${v}::${h}`, FAM = [ip, i6];
const WEB = '192.0.2.80', DNS = '10.1.30.53', GATES = ['10.7.64.0/24', '2001:db8:7:64::/64'], HQ10 = ['10.1.10.0/24', '2001:db8:1:10::/64'];

// ------------------------------------------------------------ état de départ
// Filtre des caisses d'un stade : TCP 443 vers la plateforme de paiement. src : préfixe IPv4 des caisses ; n : numéro du site dans le plan
const tills = (src, n) => ['policy', ' lists', '  data-prefix-list CAISSES', `   ip-prefix ${src}`, '  data-prefix-list PAIEMENT', '   ip-prefix 10.1.20.0/24',
  '  data-ipv6-prefix-list CAISSES6', `   ipv6-prefix 2001:db8:${n}:20::/64`, '  data-ipv6-prefix-list PAIEMENT6', '   ipv6-prefix 2001:db8:1:20::/64',
  ' access-list FILTRE-CAISSES', '  sequence 10', '   match', '    source-data-prefix-list CAISSES', '    destination-data-prefix-list PAIEMENT', '    protocol 6', '    destination-port 443', '   action accept', '    count PAIEMENT', '  default-action drop',
  ' ipv6 access-list FILTRE-CAISSES6', '  sequence 10', '   match', '    protocol 58', '   action accept', '    count ICMPV6', '  sequence 20', '   match', '    source-data-ipv6-prefix-list CAISSES6', '    destination-data-ipv6-prefix-list PAIEMENT6', '    protocol 6', '    destination-port 443', '   action accept', '    count PAIEMENT6', '  default-action drop'];
const bgp = ['router bgp 65107', ['ipv4', 'ipv6'].map(f => { const n = f === 'ipv4' ? '10.7.10.2' : '2001:db8:7:10::2'; return [` address-family ${f} vrf 10`, '  redistribute omp', `  neighbor ${n} remote-as 65210`, `  neighbor ${n} activate`]; })].flat(2);
const seq = (n, on, m, ...x) => [`  sequence ${n}`, `   match ${on}`, m.map(l => '    ' + l), '   action accept', x.map(l => '    ' + l)];
const POLICY = J('policy', ' lists', '  site-list SIEGE', '   site-id 100', '  site-list STADES', '   site-id 200', '  site-list MAGASINS', '   site-id 300-499', '  site-list DISTANTS', '   site-id 200-499',
  '  vpn-list BUREAUTIQUE', '   vpn 10', '  vpn-list INVITES', '   vpn 30', '  prefix-list BILLETTERIE', '   ip-prefix 10.2.10.0/24', '  data-prefix-list PRIVE', '   ip-prefix 10.0.0.0/8', '   ip-prefix 172.16.0.0/12', '   ip-prefix 192.168.0.0/16',
  '  tloc-list TLOC-SIEGE', '   tloc 10.255.0.1 color mpls encap ipsec', '   tloc 10.255.0.1 color biz-internet encap ipsec',
  ' control-policy VERS-STADES', seq(10, 'tloc', ['site-list SIEGE']), seq(20, 'tloc', ['site-list STADES']), seq(30, 'route', ['site-list SIEGE']), seq(40, 'route', ['site-list STADES', 'prefix-list BILLETTERIE']),
  seq(50, 'route', ['site-list MAGASINS', 'vpn-list BUREAUTIQUE'], 'set', ' tloc-list TLOC-SIEGE'), '  default-action reject',
  ' control-policy VERS-MAGASINS', seq(10, 'tloc', ['site-list SIEGE']), seq(20, 'route', ['site-list SIEGE']), seq(30, 'route', ['site-list DISTANTS', 'vpn-list BUREAUTIQUE'], 'set', ' tloc-list TLOC-SIEGE'), '  default-action reject',
  ' data-policy WIFI-MAGASINS', '  vpn-list INVITES', '   sequence 10', '    match', '     destination-data-prefix-list PRIVE', '    action drop', '     count INVITES-PRIVE', '   sequence 20', '    action accept', '     count INVITES-INTERNET', '     nat use-vpn 0', '     nat fallback', '   default-action drop',
  'apply-policy', ' site-list STADES', '  control-policy VERS-STADES out', ' site-list MAGASINS', '  control-policy VERS-MAGASINS out', '  data-policy WIFI-MAGASINS from-service');

const world = () => {
  const NS = G.CPOL, V = ['10', '20', '30'], no6 = ['30'];
  const inet = { ip: '198.51.100.58/29', gw: '198.51.100.57' }, mpls = { ip: '172.16.7.2/30', gw: '172.16.7.1' };
  const cfg = NS.edgeCfg({ host: LY, sys: '10.255.0.71', site: 210, wan: { inet, mpls }, nat: 1, no6, lan: Object.fromEntries(V.map(v => [v, [ip(LY, v, 1) + '/24', i6(LY, v, 1) + '/64']])),
    adv: { 10: ['connected', 'bgp'] }, adv6: { 10: ['bgp'] }, sdif: { 4: ['access-list FILTRE-CAISSES in', 'ipv6 access-list FILTRE-CAISSES6 out'] }, extra: [...tills('10.2.20.0/24', 7), ...bgp] });
  return {
    edges: {
      [HQ]: NS.device(HQ, { vpn: V, x: { no6, stat: ['30 0.0.0.0 0.0.0.0 10.1.30.254'], adv: { 30: ['connected', 'static'] } } }),
      [ST]: NS.device(ST, { vpn: V, x: { no6, sdif: { 4: ['access-list FILTRE-CAISSES in', 'ipv6 access-list FILTRE-CAISSES6 in'] }, extra: tills('10.2.20.0/24', 2) } }),
      [LY]: { ...NS.device('BOUT-LY', { wan: { inet, mpls }, perf: { inet: { lat: 14, jit: 5 }, mpls: { lat: 10, jit: 1 } }, cfg }), chassis: 'C8K-D3F1A6B2-90C7-4E15-A8D4-6B0E27C51001', serial: '5C1A2B71' },
      [BO]: NS.device(BO, { vpn: V, x: { no6, nat: 1 } }),
      [EN]: NS.device(EN),
    },
    nbrs: [{ id: PRO, name: PRO, proto: 'bgp', as: 65210, at: [{ e: LY, vpn: 10, ip: '10.7.10.2', ip6: '2001:db8:7:10::2', peerAs: 65107 }], nets: [...GATES, '172.20.0.0/16', '192.168.50.0/24', '192.168.51.0/24', '2001:db8:7:f0::/64', '2001:db8:7:f1::/64'].map(p => ({ p })) }],
    ctl: { all: POLICY },
    flows: [
      ...FAM.map(f => ({ from: LY, vpn: 20, src: f(LY, 20), dst: f(HQ, 20), app: 'ssl', n: 6 })), ...FAM.map(f => ({ from: ST, vpn: 20, src: f(ST, 20), dst: f(HQ, 20), app: 'ssl', n: 25 })),
      ...FAM.map(f => ({ from: HQ, vpn: 20, src: f(HQ, 20), dst: f(LY, 20), proto: 6, sport: 443, n: 5 })), { from: LY, vpn: 10, src: ip(LY, 10), dst: ip(HQ, 10), app: 'rtp-video', dscp: 34, n: 90 },
      { from: LY, vpn: 30, src: ip(LY, 30), dst: WEB, app: 'youtube', n: 60 }, { from: BO, vpn: 30, src: ip(BO, 30), dst: WEB, app: 'youtube', n: 40 },
    ],
  };
};

// ------------------------------------------------------------ lecture de l'état
const two = (X, a, b, v, f, o) => G.CPOL.both(X, a, b, v, f(a, v), f(b, v), o);
// Aller et retour par ces routeurs, et par eux seulement
const via = (X, r, v, f) => { const b = two(X, r[0], r[r.length - 1], v, f, {}); return b.ok && b.x.hops.join() === r.join() && b.y.hops.join() === [...r].reverse().join(); };
const go = (X, n, v, dst, o = {}) => G.CPOL.path(X, n, v, dst, { src: (dst.includes(':') ? i6 : ip)(n, v), ...o });
const colors = p => { const g = p.legs.find(l => l.tun); return p.ok && g ? [...new Set(g.tun.map(b => b.a.color))].sort().join() : ''; };
// Vrai avec les deux vSmarts, puis avec chacun d'eux arrêté
const always = (X, A, t) => t(X) && ['vsmart01', 'vsmart02'].every(k => t(A.whatIf(X, { ctl: [k] })));
const star = (X, f) => via(X, [LY, ST], 10, f) && [BO, EN].every(n => via(X, [LY, HQ, n], 10, f)) && X.c.bfd[LY].every(b => [100, 200].includes(b.b.site));
const str = l => l.map(G.CPOL.pstr).sort().join(), canon = l => str(l.map(G.CPOL.prefix));

// ------------------------------------------------------------ solution
const FIX = `config
policy
 lists
  site-list STADES
   site-id 210
   exit
  site-list LYON
   site-id 210
   exit
  prefix-list BILLETTERIE
   ip-prefix 10.7.10.0/24
   exit
  ipv6-prefix-list BILLETTERIE6
   ipv6-prefix 2001:db8:2:10::/64
   ipv6-prefix 2001:db8:7:10::/64
   exit
  data-prefix-list RESOLVEUR
   ip-prefix 10.1.30.53/32
   exit
  exit
 control-policy VERS-STADES
  sequence 45
   match route
    site-list STADES
    ipv6-prefix-list BILLETTERIE6
    exit
   action accept
    exit
   exit
  exit
 sla-class VIDEO
  loss 1
  latency 100
  jitter 20
  exit
 data-policy WIFI-LYON
  vpn-list INVITES
   sequence 10
    match
     destination-data-prefix-list RESOLVEUR
     protocol 17
     destination-port 53
     exit
    action accept
     count DNS
     exit
    exit
   sequence 20
    match
     destination-data-prefix-list PRIVE
     exit
    action drop
     count PRIVE
     exit
    exit
   sequence 30
    action accept
     count INTERNET
     nat use-vpn 0
     exit
    exit
   default-action drop
   exit
  exit
 app-route-policy VIDEO-LYON
  vpn-list BUREAUTIQUE
   sequence 10
    match
     dscp 34
     exit
    action
     count VIDEO
     sla-class VIDEO strict preferred-color mpls
     exit
    exit
   exit
  exit
 exit
apply-policy
 site-list LYON
  data-policy WIFI-LYON from-service
  app-route-policy VIDEO-LYON
commit and-quit`;

L.ccie['doo-sdi-1'] = {
  title: 'Le second stade entre dans l\'overlay',
  engine: 'ccisdwpol',
  build: () => ({
    brief: `<p>Aurora ouvre un second stade à Lyon dans six semaines. Son routeur, <b>LYON-E1</b> (site <b>210</b>, system-ip 10.255.0.71), a rejoint l'overlay SD-WAN hier. Il a été préparé à partir de la configuration du premier stade, <b>STADE-E1</b>.</p>
      <blockquote><p>Léa : « Depuis Lyon, je joins le siège, en IPv4. Le premier stade, la boutique et l'entrepôt, non. Et les caisses de test n'atteignent pas la plateforme de paiement, alors qu'au premier stade tout marche. »</p></blockquote>
      <p><b>Règles d'architecture, en vigueur avant l'arrivée de Lyon</b></p>
      <ul><li><b>VPN 10</b> (bureautique, billetterie, vidéo) : les stades se joignent en direct. Un stade et un magasin (boutique, entrepôt) se joignent <b>par le siège</b>, sans tunnel entre eux.</li>
      <li><b>VPN 20</b> (caisses) : chaque site distant ne connaît que les réseaux du siège.</li>
      <li><b>VPN 30</b> (Wi-Fi public) : IPv4 seulement.</li></ul>
      <p><b>Contraintes de la section</b></p>
      <ul><li>Seuls <b>LYON-E1</b>, <b>vsmart01</b> et <b>vsmart02</b> se configurent. Les autres routeurs se consultent.</li>
      <li>Les vSmarts sont en mode CLI : vManage montre, il ne pousse rien. Tout doit tenir si l'un des deux vSmarts, <b>n'importe lequel</b>, s'arrête.</li>
      <li>Aucune route statique. Le system-ip, le site-id et les VRF de LYON-E1 ne changent pas.</li></ul>
      <table><tr><th>Site</th><th>Routeur</th><th>site-id</th><th>S</th></tr><tr><td>Siège</td><td>SIEGE-E1</td><td>100</td><td>1</td></tr><tr><td>Premier stade</td><td>STADE-E1</td><td>200</td><td>2</td></tr><tr><td>Stade de Lyon</td><td>LYON-E1</td><td>210</td><td>7</td></tr><tr><td>Boutique</td><td>BOUT-E1</td><td>300</td><td>3</td></tr><tr><td>Entrepôt</td><td>ENTREPOT-E1</td><td>400</td><td>6</td></tr></table>
      <p>Adressage : <code>10.S.V.0/24</code> et <code>2001:db8:S:V::/64</code>, où V est le numéro de la VPN. Le routeur est en <code>.1</code> (<code>.2</code> au siège).</p>
      <p><b>À Lyon</b>, le prestataire des tourniquets (<b>TOURNIQUETS</b>, AS 65210) parle eBGP avec LYON-E1 (AS 65107) en VPN 10 : voisins <code>10.7.10.2</code> et <code>2001:db8:7:10::2</code>. Son routeur ne t'est pas accessible. Le NAT est prêt sur l'interface Internet de LYON-E1. 192.0.2.80 est un serveur quelconque d'Internet.</p>`,
    routers: { vsmart01: {}, vsmart02: {}, [LY]: {}, [HQ]: {}, [ST]: {}, [BO]: {}, [EN]: {} },
    consoles: ['mgr'],
    world,
    objectives: [
      { t: 'VPN 10, IPv4 : LYON-E1 et STADE-E1 se joignent en direct ; Lyon joint la boutique et l\'entrepôt par le siège, à l\'aller et au retour. LYON-E1 n\'a de sessions BFD qu\'avec le siège et STADE-E1.', pts: 4, pt: '2.2.e', see: 'ccisdwpol',
        why: 'Deux fautes sur les vSmarts : le site 210 manquait à la `site-list STADES`, donc Lyon échappait à VERS-STADES et ses TLOC n\'étaient jamais transmises au premier stade. Derrière, la `prefix-list BILLETTERIE` de la séquence 40 ne citait que 10.2.10.0/24 : la route de Lyon n\'arrivait pas au premier stade.',
        c: (X, A) => always(X, A, M => star(M, ip)) },
      { t: 'VPN 10, IPv6 : mêmes chemins et mêmes règles qu\'en IPv4.', pts: 3, pt: '2.2.c', see: 'ccisdwan',
        why: 'LYON-E1 n\'annonçait pas ses réseaux connectés en IPv6 : il manquait `advertise connected` sous `address-family ipv6 vrf 10`. Et la séquence 40 de VERS-STADES, qui n\'avait qu\'une liste IPv4, rejetait les routes IPv6 entre stades : il fallait une séquence avec une `ipv6-prefix-list`.',
        c: (X, A) => always(X, A, M => star(M, i6)) },
      { t: 'VPN 20 : les caisses de Lyon joignent la plateforme de paiement du siège (10.1.20.0/24 et 2001:db8:1:20::/64) en TCP 443, dans les deux familles. Les access lists de LYON-E1 jettent tout autre trafic TCP ou UDP qui vient des caisses.', pts: 4, pt: '2.2.f', see: 'ccisdwpol',
        why: 'Deux fautes, une par famille : la liste CAISSES citait encore le réseau du premier stade (10.2.20.0/24 au lieu de 10.7.20.0/24), et l\'access list IPv6 était posée en `out` sur GigabitEthernet4. En `out`, elle jetait les réponses du siège et laissait sortir tout le reste.',
        c: X => FAM.every(f => { const d = f(HQ, 20); return two(X, LY, HQ, 20, f, { app: 'ssl' }).ok && [{ app: 'telnet' }, { app: 'ssh' }, { app: 'http' }, { proto: 17, dport: 443 }, { proto: 6, dport: 8443 }].every(o => { const p = go(X, LY, 20, d, o); return !p.ok && p.at === LY; }); }) },
      { t: 'Tourniquets, par des route policies sur LYON-E1 : le routeur n\'accepte du prestataire que 10.7.64.0/24 et 2001:db8:7:64::/64, même s\'il annonce demain d\'autres réseaux. Il ne lui annonce que 10.1.10.0/24 et 2001:db8:1:10::/64. Le siège joint les tourniquets dans les deux familles.', pts: 5, pt: '2.2.f', see: 'ccisdwpol',
        why: 'Une route policy localisée dans chaque sens : des prefix-lists exactes, citées par des route-maps en `in` et en `out` sur le voisin de chaque famille. Leur refus implicite jette tout le reste, y compris les réseaux futurs.',
        c: (X, A) => {
          const from = M => canon(GATES) === str(M.c.rib[LY][10].filter(r => r.code === 'B')), N = A.whatIf(X, { nets: { [PRO]: ['10.7.65.0/24', '10.7.64.128/25', '172.21.0.0/16', '2001:db8:7:65::/64', '2001:db8:7:64:8000::/65'] } });
          return from(X) && from(N) && str(X.c.cross[PRO] || []) === canon(HQ10) && ['10.7.64.10', '2001:db8:7:64::10'].every(d => { const p = go(X, HQ, 10, d); return p.ok && p.at === LY; });
        } },
      { t: 'VPN 30, Wi-Fi public de Lyon, et de Lyon seulement : Internet en direct depuis LYON-E1. Seule adresse privée joignable : le résolveur 10.1.30.53 du siège, en UDP 53. Si l\'accès Internet de Lyon tombe, le Wi-Fi public ne passe pas par le siège.', pts: 4, pt: '2.2.e', see: 'ccisdwpol',
        why: 'Une data policy `from-service` propre au site 210, dans cet ordre : accepter UDP 53 vers le résolveur, jeter les autres destinations privées, puis `nat use-vpn 0` sans `nat fallback`. Celle des magasins ne convenait pas : elle se replie sur le siège et jette le DNS.',
        c: (X, A) => always(X, A, M => {
          const p = go(M, LY, 30, WEB, { app: 'http' }), dns = { proto: 17, dport: 53 };
          return p.ok && !!p.dia && p.at === LY && G.CPOL.both(M, LY, HQ, 30, ip(LY, 30), DNS, dns).ok && [[DNS, { app: 'http' }], [DNS, { app: 'icmp' }], [ip(HQ, 30), dns], [ip(HQ, 30), { app: 'ssl' }], [ip(ST, 30), {}], ['172.16.1.1', {}], ['192.168.50.10', {}]].every(([d, o]) => !go(M, LY, 30, d, o).ok);
        }) && ['http', 'youtube'].every(app => !go(A.whatIf(X, { down: [[LY, 'GigabitEthernet1']] }), LY, 30, WEB, { app }).ok) && go(X, ST, 30, WEB, { app: 'http' }).at === HQ },
      { t: 'Vidéo de Lyon vers le siège (VPN 10, DSCP 34, IPv4 et IPv6) : par le MPLS tant qu\'il tient 1 % de pertes, 100 ms de latence et 20 ms de gigue ; sinon par Internet s\'il tient ces seuils ; sinon le flux est coupé, car la régie a son propre secours. Les autres flux gardent les deux transports.', pts: 3, pt: '2.2.e', see: 'ccisdwpol',
        why: 'Une app-route policy pour le site 210 : `match dscp 34`, sans critère IPv4 pour couvrir les deux familles, et `sla-class … strict preferred-color mpls`. C\'est `strict` qui coupe le flux quand aucun tunnel ne respecte la classe.',
        c: (X, A) => always(X, A, M => FAM.every(f => {
          const V = { app: 'rtp-video', dscp: 34 }, d = f(HQ, 10), w = p => A.whatIf(M, { perf: { [LY]: p } }), by = (p, o = V) => colors(go(w(p), LY, 10, d, o)), all = 'biz-internet,mpls', bad = { mpls: { loss: 3 }, inet: { loss: 3 } };
          return colors(go(M, LY, 10, d, V)) === 'mpls' && by({ mpls: { lat: 80, jit: 15 } }) === 'mpls' && [{ loss: 3 }, { lat: 110 }, { jit: 25 }].every(x => by({ mpls: x }) === 'biz-internet')
            && !go(w(bad), LY, 10, d, V).ok && [{ app: 'http' }, { app: 'rtp-audio', dscp: 46 }].every(o => colors(go(M, LY, 10, d, o)) === all && by(bad, o) === all);
        })) },
      { t: 'Ne casse rien : SIEGE-E1, STADE-E1, BOUT-E1 et ENTREPOT-E1 non modifiés, identité de LYON-E1 inchangée ; caisses isolées entre sites distants ; magasins et premier stade gardent leurs chemins, leur Wi-Fi public et leur accès au siège.', pts: 2, pt: '2.2.e', see: 'ccisdwpol', keep: 1,
        why: 'Les listes et les politiques des vSmarts sont partagées : retirer le filtre de la séquence 40 fait fuir les routes de la VPN 20 entre stades, et poser une politique de Lyon sur STADES change aussi le premier stade.',
        c: (X, A) => A.untouched(X, [HQ, ST, BO, EN]) && A.sys(X, LY, 'system-ip') === '10.255.0.71' && A.sys(X, LY, 'site-id') === '210' && !Object.keys(A.cfg(X, LY)).some(k => /^(ip|ipv6) route vrf|^ip nat route/.test(k)) && always(X, A, M => {
          const far = [ST, LY, BO, EN], net = (n, v) => [`10.${S[n]}.${v}.0/24`, `2001:db8:${S[n]}:${v}::/64`], wifi = n => go(M, n, 30, WEB, { app: 'http' });
          return far.every(a => far.every(b => a === b || net(b, 20).every(p => !A.rib(M, a, 20, p))))
            && FAM.every(f => [ST, BO, EN].every(n => via(M, [n, HQ], 10, f) && two(M, n, HQ, 20, f, { app: 'ssl' }).ok) && via(M, [BO, HQ, ST], 10, f) && via(M, [BO, HQ, EN], 10, f))
            && [BO, EN].every(n => M.c.bfd[n].every(b => b.b.site === 100)) && !!wifi(BO).dia && wifi(ST).ok && !wifi(ST).dia && wifi(ST).at === HQ && colors(go(M, ST, 10, ip(HQ, 10), { app: 'rtp-video', dscp: 34 })) === 'biz-internet,mpls';
        }) },
    ],
    solution: {
      [LY]: `enable
show sdwan bfd sessions
show sdwan omp routes vpn 10
show sdwan omp routes vpn 10 family ipv6 advertised
show sdwan policy access-list-counters
show sdwan policy access-list-associations
show sdwan running-config policy
show bgp vpnv4 unicast vrf 10
config-transaction
sdwan
 omp
  address-family ipv6 vrf 10
   advertise connected
   exit
  exit
 interface GigabitEthernet4
  no ipv6 access-list FILTRE-CAISSES6 out
  ipv6 access-list FILTRE-CAISSES6 in
  exit
 exit
policy
 lists
  data-prefix-list CAISSES
   no ip-prefix 10.2.20.0/24
   ip-prefix 10.7.20.0/24
   exit
  exit
 exit
ip prefix-list TOURNIQUETS seq 5 permit 10.7.64.0/24
ipv6 prefix-list TOURNIQUETS6 seq 5 permit 2001:db8:7:64::/64
ip prefix-list SIEGE seq 5 permit 10.1.10.0/24
ipv6 prefix-list SIEGE6 seq 5 permit 2001:db8:1:10::/64
route-map PRESTA-IN permit 10
 match ip address prefix-list TOURNIQUETS
 exit
route-map PRESTA6-IN permit 10
 match ipv6 address prefix-list TOURNIQUETS6
 exit
route-map PRESTA-OUT permit 10
 match ip address prefix-list SIEGE
 exit
route-map PRESTA6-OUT permit 10
 match ipv6 address prefix-list SIEGE6
 exit
router bgp 65107
 address-family ipv4 vrf 10
  neighbor 10.7.10.2 route-map PRESTA-IN in
  neighbor 10.7.10.2 route-map PRESTA-OUT out
  exit
 address-family ipv6 vrf 10
  neighbor 2001:db8:7:10::2 route-map PRESTA6-IN in
  neighbor 2001:db8:7:10::2 route-map PRESTA6-OUT out
commit
end
show bgp vpnv4 unicast vrf 10 neighbors 10.7.10.2 advertised-routes`,
      vsmart01: 'show running-config policy\nshow running-config apply-policy\nshow support omp peer peer-ip 10.255.0.71 | include -pol\n' + FIX,
      vsmart02: FIX + '\nshow running-config apply-policy',
      [ST]: 'enable\nshow sdwan omp routes vpn 10\nping vrf 10 10.7.10.1\nping vrf 10 2001:db8:7:10::1',
    },
    solOrder: [LY, 'vsmart01', 'vsmart02', ST],
  }),
};
})(typeof window !== 'undefined' ? window : globalThis);

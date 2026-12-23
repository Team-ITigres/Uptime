/* Uptime — cours ENCSVC : les 8 missions, toutes réalisables au terminal IOS XE. Les objectifs lisent l'état calculé
   (strate et source NTP, grandmaster PTP, paquets réellement traduits, rôles HSRP et VRRP) et rejouent des pannes sur
   une copie du réseau (A.what) : une redondance qui n'a pas été éprouvée n'est pas validée. */
(function (G) {
'use strict';
const X = G.SVC;
const safe = f => (L, A) => { try { return !!f(L, A); } catch (e) { return false; } };
const saw = (A, L, from, ip, src, pr = 'tcp', dp = 443) => { const r = A.flow(L, from, ip, pr, dp); return !!r.ok && A.n2ip(r.saw.s) === src; };
const saved = (...n) => safe((L, A) => n.every(x => A.D(L, x).saved));
const shut = (d, i) => M => { M.D[d].ifs[i].shut = true; };

// ================================================================ réseau du siège : morceaux communs
const WEB = { ip: '192.0.2.80/24', gw: '192.0.2.1', svc: ['tcp/443', 'tcp/80'] }, CLI = { ip: '192.0.2.50/24', gw: '192.0.2.1' };
const NTPS = (n, keys) => ({ ip: `10.10.20.12${n}/24`, gw: '10.10.20.1', ntp: { st: 2, ref: '192.0.2.123', off: 0, keys } });
const RTNAT = (extra) => `hostname rt-siege01
interface GigabitEthernet0/0/0
 description FAI 1, 203.0.113.0/28
 ip address 203.0.113.2 255.255.255.240
 no shutdown
interface GigabitEthernet0/0/1
 description Vers sw-coeur01
 ip address 10.10.254.2 255.255.255.252
 no shutdown
ip route 0.0.0.0 0.0.0.0 203.0.113.1
ip route 10.10.0.0 255.255.0.0 10.10.254.1
${extra || ''}`;
const COEUR = (vl, extra = '') => `hostname sw-coeur01
${vl.map(v => `interface Vlan${v}\n ip address 10.10.${v}.1 255.255.255.0\n no shutdown`).join('\n')}
interface TenGigabitEthernet1/1/1
 no switchport
 ip address 10.10.254.1 255.255.255.252
ip route 0.0.0.0 0.0.0.0 10.10.254.2
${extra}`;

const LABS = [
// ================================================================ 1. NTP : mettre le siège à l'heure
{ id: 'encsvc-1', n: 1, title: 'Le siège à l\'heure', level: 'Fondation', mins: 25, view: 'ntp', firstWindow: 'topo',
  routers: { 'sw-coeur01': {}, 'rt-siege01': {} },
  pos: { 'srv-ntp01': [90, 60], 'srv-ntp02': [90, 235], V20: [250, 150], 'sw-coeur01': [420, 150], 'rt-siege01': [630, 150] }, seg: { V20: 'VLAN 20' },
  net: { devs: ['sw-coeur01', 'rt-siege01'], hosts: { 'srv-ntp01': NTPS(3), 'srv-ntp02': NTPS(4) },
    segs: [{ id: 'V20', kind: 'lan', ends: ['srv-ntp01', 'srv-ntp02', 'sw-coeur01:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }], clk: { 'sw-coeur01': -754000, 'rt-siege01': 437000 },
    cfg: { 'sw-coeur01': COEUR([20], 'interface Loopback0\n ip address 10.10.99.1 255.255.255.255'), 'rt-siege01': `hostname rt-siege01
interface Loopback0
 ip address 10.10.99.11 255.255.255.255
interface GigabitEthernet0/0/1
 description Vers sw-coeur01
 ip address 10.10.254.2 255.255.255.252
 no shutdown
ip route 10.10.0.0 255.255.0.0 10.10.254.1
ntp master 2
ntp server 10.10.20.213` } },
  brief: `<p>Quentin compare deux journaux de la même coupure : <b>vingt minutes d'écart</b> entre sw-coeur01 et rt-siege01. Impossible de dire qui est tombé en premier.</p>
<p>Deux serveurs de temps (chrony, strate 2) tournent dans le VLAN 20 : <b>srv-ntp01</b> <code>10.10.20.123</code>, la référence, et <b>srv-ntp02</b> <code>10.10.20.124</code>, le secours.</p>
<ul><li>Sur les deux équipements : déclare les deux serveurs, <b>srv-ntp01 préféré</b>.</li><li>Fais partir les requêtes NTP depuis <code>Loopback0</code>.</li><li>Fuseau <code>CET</code> (+1), heure d'été <code>CEST</code> récurrente ; journaux horodatés en heure locale, avec millisecondes et fuseau.</li><li>rt-siege01 porte deux vieilles lignes NTP. L'une l'empêche d'écouter qui que ce soit : trouve-la avant de configurer.</li><li>Enregistre.</li></ul>`,
  objectives: [
    { t: 'sw-coeur01 synchronisé sur srv-ntp01, strate 3', c: safe((L, A) => A.ntp(L, 'sw-coeur01').ref === '10.10.20.123' && A.ntp(L, 'sw-coeur01').st === 3) },
    { t: 'rt-siege01 synchronisé sur srv-ntp01, strate 3, sans horloge locale de référence', c: safe((L, A) => A.ntp(L, 'rt-siege01').ref === '10.10.20.123' && A.ntp(L, 'rt-siege01').st === 3 && A.D(L, 'rt-siege01').ntp.master == null) },
    { t: 'srv-ntp02 est une source candidate sur les deux équipements', c: safe((L, A) => ['sw-coeur01', 'rt-siege01'].every(d => { const x = A.as(L, d, '10.10.20.124'); return x && x.flag === '+'; })) },
    { t: 'L\'association fantôme 10.10.20.213 a disparu', c: safe((L, A) => !A.as(L, 'rt-siege01', '10.10.20.213') && A.ntp(L, 'rt-siege01').as.length >= 2) },
    { t: 'Les requêtes NTP partent de Loopback0 (les deux équipements)', c: safe((L, A) => ['sw-coeur01', 'rt-siege01'].every(d => A.D(L, d).ntp.src === 'Lo0' && A.ntp(L, d).sync)) },
    { t: 'Fuseau CET/CEST et journaux en heure locale avec fuseau (les deux équipements)', c: safe((L, A) => ['sw-coeur01', 'rt-siege01'].every(d => { const e = A.D(L, d); return e.clk.tz === 'CET' && e.clk.h === 1 && e.clk.sum === 'CEST' && e.ts.local && e.ts.tz && e.ts.msec; })) },
    { t: 'Configurations enregistrées', c: (L, A) => saved('sw-coeur01', 'rt-siege01')(L, A) && A.ntp(L, 'sw-coeur01').sync } ],
  hints: ['Commence par <code>show ntp associations</code> et <code>show clock detail</code> sur rt-siege01. Quelle ligne porte l\'étoile ? Quelle est son horloge de référence ?',
    '<code>.LOCL.</code> : le routeur se prend lui-même pour référence, à cause de <code>ntp master 2</code>. Sa strate locale (1) bat celle de tes serveurs (2) : retire cette commande avec <code>no</code>, ainsi que <code>ntp server 10.10.20.213</code>.',
    'Serveurs : <code>ntp server 10.10.20.123 prefer</code>, puis l\'autre sans <code>prefer</code>. Source : <code>ntp source Loopback0</code>.',
    'Heure : <code>clock timezone CET 1 0</code>, <code>clock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00</code>, <code>service timestamps log datetime msec localtime show-timezone</code>.'],
  solution: { 'sw-coeur01': 'enable\nconfigure terminal\nclock timezone CET 1 0\nclock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00\nservice timestamps log datetime msec localtime show-timezone\nntp source Loopback0\nntp server 10.10.20.123 prefer\nntp server 10.10.20.124\nend\nshow ntp associations\nshow ntp status\nwrite memory',
    'rt-siege01': 'enable\nshow ntp associations\nshow clock detail\nconfigure terminal\nno ntp master\nno ntp server 10.10.20.213\nclock timezone CET 1 0\nclock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00\nservice timestamps log datetime msec localtime show-timezone\nntp source Loopback0\nntp server 10.10.20.123 prefer\nntp server 10.10.20.124\nend\nshow ntp associations\nwrite memory' } },

// ================================================================ 2. NTP : trois pannes, trois causes
{ id: 'encsvc-2', n: 2, title: 'Trois horloges, trois pannes', level: 'Intermédiaire', mins: 30, view: 'ntp', firstWindow: 'topo',
  routers: { 'sw-coeur01': {}, 'sw-coeur02': {}, 'rt-siege01': {} },
  pos: { 'srv-ntp01': [80, 60], 'srv-ntp02': [80, 150], 'nas-video': [80, 240], V20: [240, 150], 'sw-coeur01': [430, 80], 'sw-coeur02': [430, 230], 'rt-siege01': [650, 80] }, seg: { V20: 'VLAN 20' },
  net: { devs: ['sw-coeur01', 'sw-coeur02', 'rt-siege01'], hosts: { 'srv-ntp01': NTPS(3, { 10: 'Auror4Temps' }), 'srv-ntp02': NTPS(4, { 10: 'Auror4Temps' }), 'nas-video': { ip: '10.10.20.200/24', gw: '10.10.20.1', ntp: { st: 3, ref: '192.0.2.10', off: 95000 } } },
    segs: [{ id: 'V20', kind: 'lan', ends: ['srv-ntp01', 'srv-ntp02', 'nas-video', 'sw-coeur01:Vl20', 'sw-coeur02:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }], clk: { 'sw-coeur01': -61000, 'sw-coeur02': 188000, 'rt-siege01': 95000 },
    cfg: { 'sw-coeur01': COEUR([20], `ntp authentication-key 10 md5 Auror4Temps
ntp authenticate
ntp trusted-key 10
ip access-list standard NTP-CLIENTS
 permit 10.10.20.2
 permit 10.10.254.0 0.0.0.3
ntp access-group serve-only NTP-CLIENTS
ntp server 10.10.20.123 key 10 prefer
ntp server 10.10.20.124 key 10`),
      'sw-coeur02': `hostname sw-coeur02
interface Vlan20
 ip address 10.10.20.2 255.255.255.0
ntp authentication-key 10 md5 Aurora4Temps
ntp authenticate
ntp server 10.10.20.1 key 10`,
      'rt-siege01': `hostname rt-siege01
interface GigabitEthernet0/0/1
 ip address 10.10.254.2 255.255.255.252
 no shutdown
ip route 10.10.0.0 255.255.0.0 10.10.254.1
ntp server 10.10.20.200 prefer
ntp server 10.10.20.123` } },
  brief: `<p>Un prestataire a « sécurisé NTP » vendredi. Lundi, plus rien n'est à l'heure :</p>
<ul><li><b>sw-coeur01</b> ne se synchronise plus, alors que ses deux serveurs répondent au ping. Il doit aussi rester serveur de temps pour les clients de la liste <code>NTP-CLIENTS</code>, et <b>seulement</b> pour eux.</li><li><b>sw-coeur02</b> prend l'heure sur sw-coeur01 (<code>10.10.20.1</code>) avec la clé 10, et n'y arrive pas. La phrase secrète convenue est <code>Auror4Temps</code> (MD5).</li><li><b>rt-siege01</b> se dit synchronisé… avec <b>95 secondes d'avance</b>. Il doit prendre l'heure sur srv-ntp01 et srv-ntp02, authentifiés par la clé 10.</li></ul>
<p>Méthode : <code>show ntp associations</code>, puis <code>detail</code>, puis la configuration (<code>show running-config | include ntp</code>).</p>`,
  objectives: [
    { t: 'sw-coeur01 synchronisé sur srv-ntp01 (strate 3)', c: safe((L, A) => A.ntp(L, 'sw-coeur01').ref === '10.10.20.123' && A.ntp(L, 'sw-coeur01').st === 3) },
    { t: 'sw-coeur01 ne donne l\'heure qu\'aux clients de NTP-CLIENTS (serve-only conservé)', c: safe((L, A) => { const n = A.D(L, 'sw-coeur01').ntp; return n.ag['serve-only'] === 'NTP-CLIENTS' && !!n.ag.peer && A.ntp(L, 'sw-coeur01').sync && !['peer', 'serve', 'serve-only'].some(k => n.ag[k] && X.aclEval(A.D(L, 'sw-coeur01'), n.ag[k], { pr: 'udp', s: A.ip2n('10.10.20.77') })); }) },
    { t: 'sw-coeur02 synchronisé sur sw-coeur01 (strate 4), clé 10 authentifiée', c: safe((L, A) => { const x = A.as(L, 'sw-coeur02', '10.10.20.1'); return A.ntp(L, 'sw-coeur02').st === 4 && x.flag === '*' && x.key === 10 && A.D(L, 'sw-coeur02').ntp.auth; }) },
    { t: 'rt-siege01 n\'écoute plus le NAS vidéo', c: safe((L, A) => !A.as(L, 'rt-siege01', '10.10.20.200') && A.ntp(L, 'rt-siege01').sync) },
    { t: 'rt-siege01 : srv-ntp01 et srv-ntp02 valides et authentifiés par la clé 10', c: safe((L, A) => A.D(L, 'rt-siege01').ntp.auth && ['10.10.20.123', '10.10.20.124'].every(i => { const x = A.as(L, 'rt-siege01', i); return x && x.key === 10 && /[*+]/.test(x.flag); })) },
    { t: 'Les trois horloges concordent à moins d\'une seconde, configurations enregistrées', c: safe((L, A) => ['sw-coeur01', 'sw-coeur02', 'rt-siege01'].every(d => Math.abs(A.D(L, d).clk.off) < 1000 && A.D(L, d).saved && A.ntp(L, d).sync)) } ],
  hints: ['sw-coeur01 : dès qu\'un <code>ntp access-group</code> existe, tout ce qui n\'est pas autorisé est refusé, <b>y compris les réponses de tes propres serveurs</b>. Quel niveau d\'accès permet de se synchroniser sur une source ?',
    'Crée une liste (<code>ip access-list standard NTP-SOURCES</code>, <code>permit 10.10.20.123</code> et <code>.124</code>) et attache-la avec <code>ntp access-group peer NTP-SOURCES</code>. Garde la ligne <code>serve-only</code>.',
    'sw-coeur02 : deux défauts. La clé s\'affiche brouillée (type 7, sel variable) : impossible de la comparer à l\'œil, réécris-la. Et cherche la ligne <code>ntp trusted-key</code> : une clé définie mais pas « de confiance » ne sert à rien.',
    'rt-siege01 : <code>no ntp server 10.10.20.200</code>, puis <code>ntp authentication-key 10 md5 Auror4Temps</code>, <code>ntp trusted-key 10</code>, <code>ntp authenticate</code>, et les deux serveurs avec <code>key 10</code>.'],
  solOrder: ['sw-coeur01', 'sw-coeur02', 'rt-siege01'],
  solution: { 'sw-coeur01': 'enable\nshow ntp associations detail\nshow running-config | include ntp\nconfigure terminal\nip access-list standard NTP-SOURCES\npermit 10.10.20.123\npermit 10.10.20.124\nexit\nntp access-group peer NTP-SOURCES\nend\nshow ntp associations\nwrite memory',
    'sw-coeur02': 'enable\nshow ntp associations detail\nconfigure terminal\nntp authentication-key 10 md5 Auror4Temps\nntp trusted-key 10\nend\nshow ntp status\nwrite memory',
    'rt-siege01': 'enable\nshow ntp associations\nconfigure terminal\nno ntp server 10.10.20.200\nntp authentication-key 10 md5 Auror4Temps\nntp trusted-key 10\nntp authenticate\nntp server 10.10.20.123 key 10 prefer\nntp server 10.10.20.124 key 10\nend\nshow ntp associations detail\nwrite memory' } },

// ================================================================ 3. PTP : la régie perd le rythme
{ id: 'encsvc-3', n: 3, title: 'La régie perd le rythme', level: 'Intermédiaire', mins: 25, view: 'ptp', firstWindow: 'topo',
  routers: { 'sw-regie01': {}, 'sw-regie02': {} },
  pos: { 'gm-regie': [90, 70], 'mel-audio': [90, 240], 'sw-regie01': [280, 150], 'sw-regie02': [500, 150], 'cam-01': [680, 70], 'cam-02': [680, 240] },
  net: { devs: ['sw-regie01', 'sw-regie02'], hosts: { 'gm-regie': { ip: '10.40.90.10/24', ptp: { cls: 6, acc: 33, vr: 20061, p1: 128, p2: 128 } }, 'mel-audio': { ip: '10.40.90.20/24', ptp: { cls: 248, acc: 254, vr: 16640, p1: 128, p2: 128 } }, 'cam-01': { ip: '10.40.90.31/24', ptp: { slave: true, cls: 255 } }, 'cam-02': { ip: '10.40.90.32/24', ptp: { slave: true, cls: 255 } } },
    segs: [{ id: 'A', ends: ['gm-regie', 'sw-regie01:Gi1/0/1'] }, { id: 'B', ends: ['mel-audio', 'sw-regie01:Gi1/0/2'] }, { id: 'C', ends: ['sw-regie01:Te1/1/1', 'sw-regie02:Te1/1/1'] }, { id: 'D', ends: ['sw-regie02:Gi1/0/1', 'cam-01'] }, { id: 'E', ends: ['sw-regie02:Gi1/0/2', 'cam-02'] }],
    cfg: { 'sw-regie01': 'hostname sw-regie01\nptp mode boundary delay-req\nptp domain 4\nptp priority1 50', 'sw-regie02': 'hostname sw-regie02\nptp mode boundary delay-req\nptp priority1 10\ninterface GigabitEthernet1/0/2\n description cam-02\n no ptp enable' } },
  brief: `<p>Régie du stade, veille de match. Les images des deux caméras et le son se décalent. Tout ce petit monde doit suivre <b>une seule</b> horloge : <b>gm-regie</b>, le boîtier GNSS branché sur sw-regie01, dans le <b>domaine 0</b>.</p>
<p>Clock Identity de gm-regie : <code>0x0:C:EC:FF:FE:A:21:1</code>, classe 6.</p>
<ul><li>Lis <code>show ptp clock</code>, <code>show ptp parent</code> et <code>show ptp brief</code> sur les deux commutateurs : qui est le grandmaster vu de chacun ?</li><li>Ramène gm-regie en tête de l'élection, <b>sans tricher sur sa configuration</b> (tu n'y as pas accès). Les commutateurs doivent garder la valeur <code>priority1</code> par défaut.</li><li>cam-02 doit recevoir le temps, elle aussi.</li><li>Prépare la panne : si gm-regie disparaît, c'est <b>sw-regie01</b> qui doit prendre le relais, pas la console audio. Un seul réglage y suffit, et il n'intervient qu'à égalité du reste.</li></ul>`,
  objectives: [
    { t: 'sw-regie01 suit gm-regie (domaine 0)', c: safe((L, A) => A.gm(L, 'sw-regie01') === 'gm-regie' && A.D(L, 'sw-regie01').ptp.dom === 0) },
    { t: 'sw-regie02 suit gm-regie, à 2 sauts', c: safe((L, A) => A.gm(L, 'sw-regie02') === 'gm-regie' && A.ptp(L, 'sw-regie02').steps === 2) },
    { t: 'cam-01, cam-02 et la console audio reçoivent le temps de gm-regie', c: safe((L, A) => ['cam-01', 'cam-02', 'mel-audio'].every(h => A.gm(L, h) === 'gm-regie')) },
    { t: 'Les deux commutateurs gardent priority1 à 128', c: safe((L, A) => ['sw-regie01', 'sw-regie02'].every(d => A.D(L, d).ptp.p1 === 128)) },
    { t: 'Si gm-regie tombe, sw-regie01 devient grandmaster', c: safe((L, A) => A.what(L, M => { M.D['gm-regie'].off = true; }, M => ['sw-regie01', 'sw-regie02', 'cam-02'].every(h => A.gm(M, h) === 'sw-regie01'))) },
    { t: 'Configurations enregistrées', c: safe((L, A) => A.gm(L, 'sw-regie02') === 'gm-regie' && saved('sw-regie01', 'sw-regie02')(L, A)) } ],
  hints: ['<code>show ptp parent</code> donne l\'identité du grandmaster vu par le commutateur. Sur chacun des deux, compare-la à celle de gm-regie. Puis regarde <code>Clock Domain</code> dans <code>show ptp clock</code>.',
    'Deux horloges de domaines différents s\'ignorent complètement : <code>no ptp domain</code> (ou <code>ptp domain 0</code>) sur sw-regie01.',
    'BMCA compare d\'abord <code>priority1</code>, la plus petite l\'emporte, <b>avant</b> la qualité de l\'horloge. <code>no ptp priority1</code> sur les deux commutateurs. Port de cam-02 : absent de <code>show ptp brief</code>, il faut <code>ptp enable</code>.',
    'Sans gm-regie, les commutateurs et la console ont même priority1 et même classe (248). Le critère suivant que tu règles est <code>priority2</code> : <code>ptp priority2 100</code> sur sw-regie01.'],
  solution: { 'sw-regie01': 'enable\nshow ptp clock\nshow ptp parent\nconfigure terminal\nno ptp domain\nno ptp priority1\nptp priority2 100\nend\nshow ptp parent\nwrite memory', 'sw-regie02': 'enable\nshow ptp parent\nshow ptp brief\nconfigure terminal\nno ptp priority1\ninterface GigabitEthernet1/0/2\nptp enable\nend\nshow ptp brief\nshow ptp parent\nwrite memory' } },

// ================================================================ 4. NAT : sortir et être joint
{ id: 'encsvc-4', n: 4, title: 'Sortir et être joint', level: 'Fondation', mins: 30, view: 'nat', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'pc-thomas': {}, 'client-ext': {} },
  pos: { 'pc-thomas': [70, 55], 'pc-compta01': [70, 235], web01: [245, 272], 'srv-app01': [385, 272], 'sw-coeur01': [230, 150], 'rt-siege01': [430, 150], internet: [580, 150], INET: [675, 150], 'www-ext': [700, 55], 'client-ext': [700, 235], V10: [120, 130], V30: [120, 190], V20: [320, 216] }, seg: { V10: 'VLAN 10', V30: 'VLAN 30', V20: 'VLAN 20', INET: '192.0.2.0' },
  net: { devs: ['rt-siege01', 'sw-coeur01'], hosts: { 'pc-thomas': { ip: '10.10.10.35/24', gw: '10.10.10.1' }, 'pc-compta01': { ip: '10.10.30.41/24', gw: '10.10.30.1' }, web01: { ip: '10.10.20.80/24', gw: '10.10.20.1', svc: ['tcp/80', 'tcp/443', 'tcp/22'] }, 'srv-app01': { ip: '10.10.20.90/24', gw: '10.10.20.1', svc: ['tcp/443', 'tcp/22'] }, 'www-ext': WEB, 'client-ext': CLI },
    segs: [{ id: 'V10', kind: 'lan', ends: ['pc-thomas', 'sw-coeur01:Vl10'] }, { id: 'V30', kind: 'lan', ends: ['pc-compta01', 'sw-coeur01:Vl30'] }, { id: 'V20', kind: 'lan', ends: ['web01', 'srv-app01', 'sw-coeur01:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }, { id: 'WAN1', ends: ['rt-siege01:Gi0/0/0', 'internet:WAN1'] }, { id: 'INET', kind: 'lan', ends: ['www-ext', 'client-ext', 'internet:INET'] }],
    cloud: { wan: { WAN1: { gw: '203.0.113.1', net: '203.0.113.0/28' } } }, traffic: [{ from: 'pc-thomas', to: '192.0.2.80' }, { from: 'pc-compta01', to: '192.0.2.80' }],
    cfg: { 'rt-siege01': RTNAT(), 'sw-coeur01': COEUR([10, 20, 30]) } },
  brief: `<p>Le nouveau routeur rt-siege01 route, mais ne traduit rien : personne ne sort. Le fournisseur a livré le bloc <code>203.0.113.0/28</code> (<code>.1</code> chez lui, <code>.2</code> sur rt-siege01).</p>
<ul><li>Les VLAN <b>10</b> et <b>30</b> (<code>10.10.10.0/24</code>, <code>10.10.30.0/24</code>) sortent tous derrière l'adresse de <code>Gi0/0/0</code>. Liste d'accès nommée <code>NAT-LAN</code>.</li><li><b>web01</b> (<code>10.10.20.80</code>) est publié en entier sur <code>203.0.113.10</code>.</li><li><b>srv-app01</b> (<code>10.10.20.90</code>) n'expose <b>que</b> son port 443, publié sur <code>203.0.113.11</code> port <code>8443</code>.</li><li>Rien d'autre ne doit être traduit : le réseau de gestion <code>10.10.99.0/24</code> ne sort pas.</li></ul>
<p>Vérifie depuis pc-thomas et client-ext : <code>curl -I</code> et <code>nc -zv</code> affichent l'adresse vue de l'autre côté.</p>`,
  objectives: [
    { t: 'Gi0/0/1 est inside, Gi0/0/0 est outside', c: safe((L, A) => A.ifc(L, 'rt-siege01', 'Gi0/0/1').nat === 'inside' && A.ifc(L, 'rt-siege01', 'Gi0/0/0').nat === 'outside') },
    { t: 'pc-thomas (VLAN 10) et pc-compta01 (VLAN 30) sortent en 203.0.113.2', c: safe((L, A) => saw(A, L, 'pc-thomas', '192.0.2.80', '203.0.113.2') && saw(A, L, 'pc-compta01', '192.0.2.80', '203.0.113.2')) },
    { t: 'La billetterie répond depuis Internet sur 203.0.113.10', c: safe((L, A) => { const r = A.flow(L, 'client-ext', '203.0.113.10', 'tcp', 443); return r.ok && r.at === 'web01'; }) },
    { t: 'web01 sort lui-même avec son adresse publique', c: safe((L, A) => saw(A, L, 'web01', '192.0.2.80', '203.0.113.10')) },
    { t: 'srv-app01 joignable en 203.0.113.11:8443, et sur aucun autre port', c: safe((L, A) => { const r = A.flow(L, 'client-ext', '203.0.113.11', 'tcp', 8443); return r.ok && r.at === 'srv-app01' && !A.flow(L, 'client-ext', '203.0.113.11', 'tcp', 22).ok && !A.flow(L, 'client-ext', '203.0.113.11', 'tcp', 443).ok; }) },
    { t: 'NAT-LAN ne couvre que les VLAN 10 et 30', c: safe((L, A) => { const d = A.D(L, 'rt-siege01'), t = s => X.aclEval(d, 'NAT-LAN', { pr: 'ip', s: A.ip2n(s), d: 0 }); return t('10.10.10.200') && t('10.10.30.7') && t('10.10.99.1') === false && t('10.10.20.5') === false; }) },
    { t: 'Configuration enregistrée', c: safe((L, A) => A.D(L, 'rt-siege01').saved && A.D(L, 'rt-siege01').nat.dyn.length > 0) } ],
  hints: ['Trois briques : dire de quel côté est chaque interface, dire <b>qui</b> traduire (liste d\'accès), dire <b>en quoi</b> (règle <code>ip nat inside source</code>).',
    'Interfaces : <code>ip nat inside</code> côté sw-coeur01, <code>ip nat outside</code> côté FAI. Liste : <code>ip access-list standard NAT-LAN</code>, une ligne <code>permit</code> par VLAN, avec le masque générique <code>0.0.0.255</code>.',
    'PAT : <code>ip nat inside source list NAT-LAN interface GigabitEthernet0/0/0 overload</code>. Serveur entier : <code>ip nat inside source static 10.10.20.80 203.0.113.10</code>.',
    'Un seul port : <code>ip nat inside source static tcp 10.10.20.90 443 203.0.113.11 8443 extendable</code>. L\'adresse et le port internes d\'abord, les publics ensuite.'],
  solOrder: ['rt-siege01', 'pc-thomas', 'client-ext'],
  solution: { 'rt-siege01': 'enable\nshow ip interface brief\nconfigure terminal\ninterface GigabitEthernet0/0/1\nip nat inside\ninterface GigabitEthernet0/0/0\nip nat outside\nexit\nip access-list standard NAT-LAN\npermit 10.10.10.0 0.0.0.255\npermit 10.10.30.0 0.0.0.255\nexit\nip nat inside source list NAT-LAN interface GigabitEthernet0/0/0 overload\nip nat inside source static 10.10.20.80 203.0.113.10\nip nat inside source static tcp 10.10.20.90 443 203.0.113.11 8443 extendable\nend\nshow ip nat translations\nshow ip nat statistics\nwrite memory', 'pc-thomas': 'curl -I https://192.0.2.80/', 'client-ext': 'curl -I https://203.0.113.10/\nnc -zv 203.0.113.11 8443' } },

// ================================================================ 5. NAT : cinq pannes
{ id: 'encsvc-5', n: 5, title: 'La traduction en panne', level: 'Intermédiaire', mins: 35, view: 'nat', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'pc-thomas': {}, 'client-ext': {} },
  pos: { 'pc-thomas': [70, 45], 'adm-ql01': [190, 45], 'pc-compta01': [70, 175], 'pc-accueil': [70, 270], web01: [260, 270], V10: [250, 120], V20: [300, 205], 'rt-siege01': [430, 150], internet: [580, 150], INET: [675, 150], 'www-ext': [700, 55], 'client-ext': [700, 235] }, seg: { V10: 'VLAN 10', V20: 'VLAN 20', INET: '192.0.2.0' },
  net: { devs: ['rt-siege01'], hosts: { 'pc-thomas': { ip: '10.10.10.35/24', gw: '10.10.10.1' }, 'adm-ql01': { ip: '10.10.10.21/24', gw: '10.10.10.1' }, 'pc-compta01': { ip: '10.10.10.41/24', gw: '10.10.10.1' }, 'pc-accueil': { ip: '10.10.10.23/24', gw: '10.10.10.1' }, web01: { ip: '10.10.20.80/24', gw: '10.10.20.1', svc: ['tcp/80', 'tcp/443', 'tcp/22'] }, 'www-ext': WEB, 'client-ext': CLI },
    segs: [{ id: 'V10', kind: 'lan', ends: ['pc-thomas', 'adm-ql01', 'pc-compta01', 'pc-accueil', 'rt-siege01:Gi0/0/1'] }, { id: 'V20', kind: 'lan', ends: ['web01', 'rt-siege01:Gi0/0/2'] }, { id: 'WAN1', ends: ['rt-siege01:Gi0/0/0', 'internet:WAN1'] }, { id: 'INET', kind: 'lan', ends: ['www-ext', 'client-ext', 'internet:INET'] }],
    cloud: { wan: { WAN1: { gw: '203.0.113.1', net: '203.0.113.0/28' } } }, traffic: ['adm-ql01', 'pc-thomas', 'pc-accueil', 'pc-compta01'].map(from => ({ from, to: '192.0.2.80' })),
    cfg: { 'rt-siege01': `hostname rt-siege01
interface GigabitEthernet0/0/0
 description FAI 1
 ip address 203.0.113.2 255.255.255.240
 ip nat outside
 ip access-group WAN-IN in
 no shutdown
interface GigabitEthernet0/0/1
 description VLAN 10 utilisateurs
 ip address 10.10.10.1 255.255.255.0
 ip nat inside
 no shutdown
interface GigabitEthernet0/0/2
 description VLAN 20 serveurs
 ip address 10.10.20.1 255.255.255.0
 no shutdown
ip route 0.0.0.0 0.0.0.0 203.0.113.1
ip access-list standard NAT-LAN
 permit 10.10.10.0 0.0.0.31
ip nat pool SORTIE 203.0.113.5 203.0.113.6 prefix-length 28
ip nat inside source list NAT-LAN pool SORTIE
ip nat inside source static 10.10.20.8 203.0.113.10
ip access-list extended WAN-IN
 permit tcp any host 10.10.20.80 eq 443
 permit tcp any eq 443 any
 permit icmp any any` } },
  brief: `<p>Mardi, 8 h 40. Hugo : « Thomas et la comptabilité n'ont pas Internet, l'adresse de la billetterie ne répond pas, et ceux qui sortent ont l'air de se compter sur les doigts d'une main. »</p>
<p>La configuration NAT de rt-siege01 a été reprise à la hâte. <b>Cinq défauts</b> s'y cachent. État attendu :</p>
<ul><li>tout le VLAN 10 (<code>10.10.10.0/24</code>) sort par la réserve <code>SORTIE</code> (<code>203.0.113.5</code> et <code>.6</code>), quel que soit le nombre de postes ;</li><li>web01 (<code>10.10.20.80</code>) répond en 443 sur <code>203.0.113.10</code> ;</li><li>la liste <code>WAN-IN</code> reste appliquée en entrée sur <code>Gi0/0/0</code>, et le SSH de web01 reste fermé depuis Internet.</li></ul>
<p>Lis <code>show ip nat statistics</code>, <code>show ip nat translations</code> et <code>show access-lists</code> avant de toucher à quoi que ce soit.</p>`,
  objectives: [
    { t: 'Les quatre postes du VLAN 10 sortent, par la réserve SORTIE', c: safe((L, A) => ['adm-ql01', 'pc-thomas', 'pc-accueil', 'pc-compta01'].every(h => { const r = A.flow(L, h, '192.0.2.80', 'tcp', 443); return r.ok && ['203.0.113.5', '203.0.113.6'].includes(A.n2ip(r.saw.s)); })) },
    { t: 'NAT-LAN couvre tout le 10.10.10.0/24, et rien d\'autre', c: safe((L, A) => { const d = A.D(L, 'rt-siege01'), t = s => X.aclEval(d, 'NAT-LAN', { pr: 'ip', s: A.ip2n(s), d: 0 }); return t('10.10.10.3') && t('10.10.10.254') && !t('10.10.20.80') && !t('10.10.11.1'); }) },
    { t: 'La règle dynamique surcharge la réserve (overload)', c: safe((L, A) => A.D(L, 'rt-siege01').nat.dyn.some(r => r.pool === 'SORTIE' && r.over && r.acl === 'NAT-LAN')) },
    { t: 'La billetterie répond depuis Internet sur 203.0.113.10:443', c: safe((L, A) => { const r = A.flow(L, 'client-ext', '203.0.113.10', 'tcp', 443); return r.ok && r.at === 'web01'; }) },
    { t: 'WAN-IN toujours appliquée, SSH de web01 fermé depuis Internet', c: safe((L, A) => A.ifc(L, 'rt-siege01', 'Gi0/0/0').agIn === 'WAN-IN' && A.flow(L, 'client-ext', '203.0.113.10', 'tcp', 443).ok && !A.flow(L, 'client-ext', '203.0.113.10', 'tcp', 22).ok) },
    { t: 'Configuration enregistrée', c: safe((L, A) => A.D(L, 'rt-siege01').saved && A.D(L, 'rt-siege01').nat.dyn.some(r => r.over)) } ],
  hints: ['<code>show ip nat statistics</code> : la réserve n\'a que deux adresses, déjà allouées à 100 %, et une interface manque dans la liste des interfaces inside.',
    'Masque générique : <code>0.0.0.31</code> ne couvre que .0 à .31. Thomas est en .35. Dans la liste, retire la ligne (<code>no permit 10.10.10.0 0.0.0.31</code>), puis écris la bonne.',
    'IOS refuse de modifier une règle dynamique en service. Retire-la avec <code>no ip nat inside source list NAT-LAN pool SORTIE</code>, réponds <code>yes</code> à la question, puis recrée-la avec <code>overload</code>.',
    'En entrée sur l\'interface outside, la liste d\'accès est lue <b>avant</b> la traduction : elle voit <code>203.0.113.10</code>, jamais <code>10.10.20.80</code>. Et vérifie l\'adresse locale de la traduction statique, chiffre par chiffre.'],
  solOrder: ['rt-siege01', 'client-ext'],
  solution: { 'rt-siege01': 'enable\nshow ip nat statistics\nshow ip nat translations\nshow access-lists\nconfigure terminal\ninterface GigabitEthernet0/0/2\nip nat inside\nexit\nip access-list standard NAT-LAN\nno permit 10.10.10.0 0.0.0.31\npermit 10.10.10.0 0.0.0.255\nexit\nno ip nat inside source list NAT-LAN pool SORTIE\nyes\nip nat inside source list NAT-LAN pool SORTIE overload\nno ip nat inside source static 10.10.20.8 203.0.113.10\nip nat inside source static 10.10.20.80 203.0.113.10\nip access-list extended WAN-IN\nno permit tcp any host 10.10.20.80 eq 443\n5 permit tcp any host 203.0.113.10 eq 443\nend\nclear ip nat translation *\nshow ip nat statistics\nwrite memory', 'client-ext': 'curl -I https://203.0.113.10/' } },

// ================================================================ 6. HSRP : deux cœurs, deux VLAN
{ id: 'encsvc-6', n: 6, title: 'Deux cœurs, une passerelle', level: 'Intermédiaire', mins: 40, view: 'fhrp', firstWindow: 'topo',
  routers: { 'sw-coeur01': {}, 'sw-coeur02': {}, 'pc-thomas': {} },
  pos: { 'pc-thomas': [70, 90], web01: [70, 230], V10: [190, 90], V20: [190, 230], 'sw-coeur01': [320, 80], 'sw-coeur02': [320, 240], 'rt-siege01': [540, 160], internet: [664, 160], INET: [720, 90], 'www-ext': [715, 30] }, seg: { V10: 'VLAN 10', V20: 'VLAN 20', INET: '192.0.2' },
  net: { devs: ['sw-coeur01', 'sw-coeur02', 'rt-siege01'], hosts: { 'pc-thomas': { ip: '10.10.10.35/24', gw: '10.10.10.1' }, web01: { ip: '10.10.20.80/24', gw: '10.10.20.1', svc: ['tcp/443'] }, 'www-ext': WEB },
    segs: [{ id: 'V10', kind: 'lan', ends: ['pc-thomas', 'sw-coeur01:Vl10', 'sw-coeur02:Vl10'] }, { id: 'V20', kind: 'lan', ends: ['web01', 'sw-coeur01:Vl20', 'sw-coeur02:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }, { id: 'T2', ends: ['sw-coeur02:Te1/1/1', 'rt-siege01:Gi0/0/2'] }, { id: 'WAN1', ends: ['rt-siege01:Gi0/0/0', 'internet:WAN1'] }, { id: 'INET', kind: 'lan', ends: ['www-ext', 'internet:INET'] }],
    cloud: { wan: { WAN1: { gw: '203.0.113.1', net: '203.0.113.0/28' } } },
    cfg: Object.assign({ 'rt-siege01': `hostname rt-siege01
interface GigabitEthernet0/0/0
 ip address 203.0.113.2 255.255.255.240
 ip nat outside
 no shutdown
interface GigabitEthernet0/0/1
 ip address 10.10.254.2 255.255.255.252
 ip nat inside
 no shutdown
interface GigabitEthernet0/0/2
 ip address 10.10.254.6 255.255.255.252
 ip nat inside
 no shutdown
ip access-list standard NAT-LAN
 permit 10.10.0.0 0.0.255.255
ip nat inside source list NAT-LAN interface GigabitEthernet0/0/0 overload
ip route 0.0.0.0 0.0.0.0 203.0.113.1
ip route 10.10.0.0 255.255.0.0 10.10.254.1
ip route 10.10.0.0 255.255.0.0 10.10.254.5` }, Object.fromEntries([1, 2].map(n => ['sw-coeur0' + n, `hostname sw-coeur0${n}
interface Vlan10
 description UTILISATEURS
 ip address 10.10.10.${n + 1} 255.255.255.0
interface Vlan20
 description SERVEURS
 ip address 10.10.20.${n + 1} 255.255.255.0
interface TenGigabitEthernet1/1/1
 description Vers rt-siege01
 no switchport
 ip address 10.10.254.${n === 1 ? 1 : 5} 255.255.255.252
ip route 0.0.0.0 0.0.0.0 10.10.254.${n === 1 ? 2 : 6}`]))) },
  brief: `<p>Les postes du VLAN 10 pointent vers <code>10.10.10.1</code>, les serveurs du VLAN 20 vers <code>10.10.20.1</code>. Ces deux adresses n'existent <b>nulle part</b> : à toi de les faire vivre sur les deux cœurs, avec HSRP.</p>
<ul><li>HSRP <b>version 2</b>, numéro de groupe = numéro de VLAN.</li><li>Partage de charge : <b>sw-coeur01</b> actif pour le VLAN 10, <b>sw-coeur02</b> actif pour le VLAN 20, avec une priorité de <b>110</b>. L'autre garde la valeur par défaut.</li><li>Le cœur prévu reprend sa place à son retour, <b>60 secondes</b> après que son interface est revenue.</li><li>Si le lien montant <code>Te1/1/1</code> d'un cœur tombe, l'autre devient actif : objet suivi <b>1</b> sur chaque cœur.</li><li>Authentification MD5, chaîne <code>Pass3rel1e</code>, sur tous les groupes.</li></ul>
<p>Teste pour de vrai : coupe <code>Te1/1/1</code>, regarde les journaux, le <code>ping</code> et <code>ip neigh</code> de pc-thomas, puis rétablis le lien.</p>`,
  objectives: [
    { t: 'Groupes 10 et 20 en version 2, adresses virtuelles .1, un seul actif chacun', c: safe((L, A) => [10, 20].every(g => A.actives(L, 'V' + g, g).length === 1 && ['sw-coeur01', 'sw-coeur02'].every(d => { const m = A.fh(L, d, 'Vl' + g, g); return m && m.ver === 2 && A.n2ip(m.vip) === `10.10.${g}.1`; }))) },
    { t: 'sw-coeur01 actif pour le VLAN 10, sw-coeur02 en attente', c: safe((L, A) => A.role(L, 'sw-coeur01', 'Vl10', 10) === 'Active' && A.role(L, 'sw-coeur02', 'Vl10', 10) === 'Standby') },
    { t: 'sw-coeur02 actif pour le VLAN 20, sw-coeur01 en attente', c: safe((L, A) => A.role(L, 'sw-coeur02', 'Vl20', 20) === 'Active' && A.role(L, 'sw-coeur01', 'Vl20', 20) === 'Standby') },
    { t: 'Le cœur prévu préempte après 60 s (VLAN 10 sur sw-coeur01, VLAN 20 sur sw-coeur02)', c: safe((L, A) => [['sw-coeur01', 10], ['sw-coeur02', 20]].every(([d, g]) => { const c = A.fh(L, d, 'Vl' + g, g).cfg; return c.pre && c.dly === 60 && c.prio === 110; })) },
    { t: 'Lien montant de sw-coeur01 coupé : sw-coeur02 prend le VLAN 10 et Thomas garde Internet', c: safe((L, A) => A.what(L, shut('sw-coeur01', 'Te1/1/1'), M => A.role(M, 'sw-coeur02', 'Vl10', 10) === 'Active' && A.flow(M, 'pc-thomas', '192.0.2.80', 'tcp', 443).ok)) },
    { t: 'Lien montant de sw-coeur02 coupé : sw-coeur01 prend le VLAN 20', c: safe((L, A) => A.what(L, shut('sw-coeur02', 'Te1/1/1'), M => A.role(M, 'sw-coeur01', 'Vl20', 20) === 'Active' && A.flow(M, 'web01', '192.0.2.80', 'tcp', 443).ok)) },
    { t: 'Authentification MD5 identique partout, configurations enregistrées', c: safe((L, A) => [10, 20].every(g => ['sw-coeur01', 'sw-coeur02'].every(d => { const c = A.fh(L, d, 'Vl' + g, g).cfg; return c.auth && c.auth.t === 'md5' && c.auth.k === 'Pass3rel1e'; })) && saved('sw-coeur01', 'sw-coeur02')(L, A)) } ],
  hints: ['Sur chaque interface Vlan, dans l\'ordre : <code>standby version 2</code>, puis <code>standby 10 ip 10.10.10.1</code>. Vérifie avec <code>show standby brief</code> avant d\'ajouter le reste.',
    'Pour que l\'autre cœur prenne la main quand le lien tombe, il faut deux choses : que la priorité de l\'actif passe <b>sous</b> 100, et que <b>l\'autre</b> ait lui aussi <code>preempt</code>. Sans préemption, une priorité plus haute ne sert à rien.',
    'Objet suivi, en configuration globale : <code>track 1 interface TenGigabitEthernet1/1/1 line-protocol</code>. Puis, sous l\'interface : <code>standby 10 track 1 decrement 20</code>.',
    'Préemption retardée : <code>standby 10 preempt delay minimum 60</code> pour le cœur prévu. Pour l\'autre, <code>standby 10 preempt</code> suffit. Authentification : <code>standby 10 authentication md5 key-string Pass3rel1e</code>.'],
  solution: Object.assign(Object.fromEntries([1, 2].map(n => { const g = (v, me) => `interface Vlan${v}\nstandby version 2\nstandby ${v} ip 10.10.${v}.1\nstandby ${v} authentication md5 key-string Pass3rel1e\n${me ? `standby ${v} priority 110\nstandby ${v} preempt delay minimum 60\nstandby ${v} track 1 decrement 20` : `standby ${v} preempt`}`; return ['sw-coeur0' + n, `enable\nconfigure terminal\ntrack 1 interface TenGigabitEthernet1/1/1 line-protocol\nexit\n${g(10, n === 1)}\n${g(20, n === 2)}\nend\nshow standby brief\nshow track\nwrite memory`]; })), { 'pc-thomas': 'ip neigh\nping -c 4 192.0.2.80' }) },

// ================================================================ 7. VRRP : le stade
{ id: 'encsvc-7', n: 7, title: 'Le relais du stade', level: 'Avancé', mins: 35, view: 'fhrp', firstWindow: 'topo',
  routers: { 'rt-stade01': {}, 'rt-stade02': {}, 'borne-n01': {} },
  pos: { 'borne-n01': [70, 160], V40: [180, 160], 'rt-stade01': [330, 75], 'rt-stade02': [330, 245], internet: [540, 160], INET: [640, 160], 'www-ext': [710, 90] }, seg: { V40: 'VLAN 40', INET: '192.0.2.0' },
  net: { devs: ['rt-stade01', 'rt-stade02'], hosts: { 'borne-n01': { ip: '10.40.0.51/24', gw: '10.40.0.1' }, 'www-ext': WEB },
    segs: [{ id: 'V40', kind: 'lan', ends: ['borne-n01', 'rt-stade01:Gi0/0/1', 'rt-stade02:Gi0/0/1'] }, { id: 'WAN1', ends: ['rt-stade01:Gi0/0/0', 'internet:WAN1'] }, { id: 'WAN2', ends: ['rt-stade02:Gi0/0/0', 'internet:WAN2'] }, { id: 'INET', kind: 'lan', ends: ['www-ext', 'internet:INET'] }],
    cloud: { wan: { WAN1: { gw: '203.0.113.17', net: '203.0.113.16/28' }, WAN2: { gw: '198.51.100.17', net: '198.51.100.16/28' } } },
    cfg: Object.fromEntries([[1, '203.0.113.', 'fhrp version vrrp v3'], [2, '198.51.100.', '']].map(([n, w, v]) => ['rt-stade0' + n, `hostname rt-stade0${n}
${v}
interface GigabitEthernet0/0/0
 description Operateur ${n}
 ip address ${w}18 255.255.255.240
 ip nat outside
 no shutdown
interface GigabitEthernet0/0/1
 description VLAN 40 billetterie du stade
 ip address 10.40.0.${n + 1} 255.255.255.0
 ip nat inside
 no shutdown
${n === 1 ? ' vrrp 40 address-family ipv4\n  priority 110\n  address 10.40.0.1 primary\n  exit-vrrp' : ' vrrp 40 ip 10.40.0.1\n vrrp 40 priority 105'}
ip access-list standard NAT-STADE
 permit 10.40.0.0 0.0.0.255
ip nat inside source list NAT-STADE interface GigabitEthernet0/0/0 overload
ip route 0.0.0.0 0.0.0.0 ${w}17
ip sla 1
 icmp-echo 192.0.2.80 source-interface GigabitEthernet0/0/0
 frequency 10
ip sla schedule 1 life forever start-time now`])) },
  brief: `<p>Au stade, deux routeurs, deux opérateurs, une passerelle commune <code>10.40.0.1</code> pour les bornes. Depuis le remplacement de rt-stade01, les bornes décrochent par rafales : <b>les deux routeurs se croient maîtres</b>.</p>
<ul><li>Trouve pourquoi ils ne s'entendent pas, et passe tout le groupe <b>40</b> en <b>VRRPv3</b> (famille IPv4). Pas de mode de compatibilité.</li><li><b>rt-stade01</b> maître avec une priorité de <b>110</b>, rt-stade02 à la valeur par défaut.</li><li>Annonces toutes les <b>500 ms</b> des deux côtés.</li><li>Mercredi, l'opérateur 1 est tombé <b>sans que l'interface tombe</b>. L'opération <code>ip sla 1</code> tourne déjà et teste <code>192.0.2.80</code> : crée l'objet suivi <b>10</b> sur sa joignabilité et fais basculer la passerelle quand elle échoue.</li></ul>`,
  objectives: [
    { t: 'Un seul maître pour 10.40.0.1 : rt-stade01', c: safe((L, A) => { const a = A.actives(L, 'V40', 40, 'vrrp'); return a.length === 1 && a[0] === 'rt-stade01'; }) },
    { t: 'Les deux routeurs parlent VRRPv3, sans vrrpv2', c: safe((L, A) => ['rt-stade01', 'rt-stade02'].every(d => { const m = A.fh(L, d, 'Gi0/0/1', 40, 'vrrp'); return m && m.ver === 3 && !m.cfg.v2 && A.n2ip(m.vip) === '10.40.0.1'; })) },
    { t: 'Priorités 110 (rt-stade01) et 100 (rt-stade02), rt-stade02 en BACKUP', c: safe((L, A) => A.fh(L, 'rt-stade01', 'Gi0/0/1', 40, 'vrrp').cfg.prio === 110 && A.fh(L, 'rt-stade02', 'Gi0/0/1', 40, 'vrrp').cfg.prio === 100 && A.role(L, 'rt-stade02', 'Gi0/0/1', 40, 'vrrp') === 'Backup') },
    { t: 'Annonces toutes les 500 ms des deux côtés', c: safe((L, A) => ['rt-stade01', 'rt-stade02'].every(d => { const m = A.fh(L, d, 'Gi0/0/1', 40, 'vrrp'); return m.ver === 3 && m.cfg.adv === 500; })) },
    { t: 'Objet 10 : joignabilité de l\'IP SLA 1, actuellement Up', c: safe((L, A) => { const t = A.D(L, 'rt-stade01').trk[10]; return t && t.k === 'sla' && t.n === 1 && t.what === 'reachability' && L.c.trk['rt-stade01|10'] === true; }) },
    { t: 'Opérateur 1 en panne, interface toujours up : rt-stade02 devient maître et la borne garde Internet', c: safe((L, A) => A.what(L, M => { M.cloud.dead = ['WAN1']; }, M => A.role(M, 'rt-stade02', 'Gi0/0/1', 40, 'vrrp') === 'Master' && A.role(M, 'rt-stade01', 'Gi0/0/1', 40, 'vrrp') === 'Backup' && A.flow(M, 'borne-n01', '192.0.2.80', 'tcp', 443).ok)) },
    { t: 'Configurations enregistrées', c: safe((L, A) => saved('rt-stade01', 'rt-stade02')(L, A) && A.actives(L, 'V40', 40, 'vrrp').length === 1) } ],
  hints: ['Compare <code>show vrrp</code> sur les deux routeurs. L\'un écrit « Address-Family IPv4 » et des millisecondes, l\'autre non : ils ne parlent pas la même version.',
    'Sur rt-stade02 : <code>fhrp version vrrp v3</code> en configuration globale. L\'ancienne configuration VRRPv2 disparaît, il faut réécrire le groupe : <code>vrrp 40 address-family ipv4</code>, puis <code>address 10.40.0.1 primary</code>.',
    'En VRRPv3 les annonces se règlent en millisecondes, dans le sous-mode : <code>timers advertise 500</code>. La préemption est active par défaut.',
    'Sur rt-stade01 : <code>track 10 ip sla 1 reachability</code>, puis dans le groupe <code>track 10 decrement 20</code> : 110 − 20 = 90, sous les 100 du voisin.'],
  solOrder: ['rt-stade02', 'rt-stade01', 'borne-n01'],
  solution: { 'rt-stade02': 'enable\nshow vrrp\nconfigure terminal\nfhrp version vrrp v3\ninterface GigabitEthernet0/0/1\nvrrp 40 address-family ipv4\ntimers advertise 500\naddress 10.40.0.1 primary\nend\nshow vrrp brief\nwrite memory', 'rt-stade01': 'enable\nshow vrrp detail\nshow ip sla statistics\nconfigure terminal\ntrack 10 ip sla 1 reachability\nexit\ninterface GigabitEthernet0/0/1\nvrrp 40 address-family ipv4\ntimers advertise 500\ntrack 10 decrement 20\nend\nshow track 10\nshow vrrp brief\nwrite memory', 'borne-n01': 'ping -c 4 192.0.2.80' } },

// ================================================================ 8. le soir du tournoi
{ id: 'encsvc-8', n: 8, title: 'Le soir du tournoi', level: 'Avancé', mins: 45, view: 'all', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'rt-siege02': {}, 'pc-thomas': {}, 'client-ext': {} },
  pos: { 'pc-thomas': [75, 60], web01: [75, 160], 'srv-ntp01': [75, 260], LAN: [205, 160], 'rt-siege01': [360, 80], 'rt-siege02': [360, 240], internet: [555, 160], INET: [645, 160], 'www-ext': [705, 75], 'client-ext': [705, 235] }, seg: { LAN: '10.10.50.0', INET: '192.0.2.0' },
  net: { devs: ['rt-siege01', 'rt-siege02'], hosts: { 'pc-thomas': { ip: '10.10.50.35/24', gw: '10.10.50.1' }, web01: { ip: '10.10.50.80/24', gw: '10.10.50.1', svc: ['tcp/443', 'tcp/22'] }, 'srv-ntp01': { ip: '10.10.50.123/24', gw: '10.10.50.1', ntp: { st: 2, ref: '192.0.2.123', off: 0, keys: { 10: 'Auror4Temps' } } }, 'www-ext': WEB, 'client-ext': CLI },
    segs: [{ id: 'LAN', kind: 'lan', ends: ['pc-thomas', 'web01', 'srv-ntp01', 'rt-siege01:Gi0/0/1', 'rt-siege02:Gi0/0/1'] }, { id: 'WAN1', ends: ['rt-siege01:Gi0/0/0', 'internet:WAN1'] }, { id: 'WAN2', ends: ['rt-siege02:Gi0/0/0', 'internet:WAN2'] }, { id: 'INET', kind: 'lan', ends: ['www-ext', 'client-ext', 'internet:INET'] }],
    cloud: { wan: { WAN1: { gw: '203.0.113.1', net: '203.0.113.0/28' }, WAN2: { gw: '198.51.100.1', net: '198.51.100.0/28' } } }, traffic: [{ from: 'pc-thomas', to: '192.0.2.80' }], clk: { 'rt-siege02': 212000 },
    cfg: Object.fromEntries([[1, '203.0.113.', 1], [2, '198.51.100.', 2]].map(([n, w]) => ['rt-siege0' + n, `hostname rt-siege0${n}
clock timezone CET 1 0
interface GigabitEthernet0/0/0
 description Operateur ${n}
 ip address ${w}2 255.255.255.240
 ip nat outside
 no shutdown
interface GigabitEthernet0/0/1
 description LAN du tournoi
 ip address 10.10.50.${n + 1} 255.255.255.0
${n === 1 ? ' ip nat inside' : ' ip access-group LAN-IN in'}
 no shutdown
 standby version 2
 standby 50 ip 10.10.50.1
${n === 1 ? ' standby 50 priority 110\n standby 50 track 1 decrement 5' : ' standby 50 preempt'}
track 1 interface GigabitEthernet0/0/0 line-protocol
ip access-list standard NAT-LAN
 permit 10.10.50.0 0.0.0.255
ip access-list extended LAN-IN
 deny tcp any any eq 23
 deny udp any any eq 1985
 permit ip any any
ip nat inside source list NAT-LAN interface GigabitEthernet0/0/0 overload
${n === 1 ? 'ip nat inside source static tcp 10.10.50.80 443 203.0.113.10 443 extendable' : ''}
ip route 0.0.0.0 0.0.0.0 ${w}1
ntp authentication-key 10 md5 Auror4Temps
ntp authenticate
${n === 1 ? 'ntp trusted-key 10' : ''}
ntp server 10.10.50.123 key 10`])) },
  brief: `<p>Vendredi 19 h 10. Le tournoi européen commence à 20 h 45. rt-siege02, le second routeur du siège, vient d'être posé avec la configuration « modèle ». Depuis, le réseau du tournoi bégaie : les connexions se coupent par à-coups, et l'heure des journaux de rt-siege02 est fausse.</p>
<p>Remets le duo d'aplomb, puis <b>prouve</b> qu'il tient sans rt-siege01 :</p>
<ul><li><b>un seul</b> actif HSRP pour <code>10.10.50.1</code> : rt-siege01, qui reprend sa place à son retour ;</li><li>la liste <code>LAN-IN</code> reste appliquée sur rt-siege02 et interdit toujours Telnet ;</li><li>si l'opérateur 1 tombe (<code>Gi0/0/0</code>), rt-siege02 prend le relais : Thomas sort en <code>198.51.100.2</code> ;</li><li>dans ce cas, la billetterie (web01, port 443) répond sur <code>198.51.100.10</code> par l'opérateur 2 ;</li><li>rt-siege02 à l'heure, clé 10 authentifiée.</li></ul>`,
  objectives: [
    { t: 'Un seul actif HSRP pour 10.10.50.1 : rt-siege01, rt-siege02 en attente', c: safe((L, A) => A.actives(L, 'LAN', 50).join() === 'rt-siege01' && A.role(L, 'rt-siege02', 'Gi0/0/1', 50) === 'Standby') },
    { t: 'LAN-IN toujours appliquée sur rt-siege02, Telnet toujours refusé', c: safe((L, A) => { const d = A.D(L, 'rt-siege02'), p = dp => X.aclEval(d, 'LAN-IN', { pr: 'tcp', s: A.ip2n('10.10.50.35'), sp: 50000, d: A.ip2n('10.10.50.3'), dp }); return d.ifs['Gi0/0/1'].agIn === 'LAN-IN' && p(23) === false && p(443) === true && A.actives(L, 'LAN', 50).length === 1; }) },
    { t: 'rt-siege01 préempte et passe sous son voisin si son opérateur tombe', c: safe((L, A) => A.fh(L, 'rt-siege01', 'Gi0/0/1', 50).cfg.pre && A.what(L, shut('rt-siege01', 'Gi0/0/0'), M => A.role(M, 'rt-siege02', 'Gi0/0/1', 50) === 'Active' && A.role(M, 'rt-siege01', 'Gi0/0/1', 50) === 'Standby')) },
    { t: 'Opérateur 1 en panne : Thomas sort en 198.51.100.2', c: safe((L, A) => A.what(L, shut('rt-siege01', 'Gi0/0/0'), M => saw(A, M, 'pc-thomas', '192.0.2.80', '198.51.100.2'))) },
    { t: 'Opérateur 1 en panne : la billetterie répond sur 198.51.100.10:443', c: safe((L, A) => A.what(L, shut('rt-siege01', 'Gi0/0/0'), M => { const r = A.flow(M, 'client-ext', '198.51.100.10', 'tcp', 443); return r.ok && r.at === 'web01' && !A.flow(M, 'client-ext', '198.51.100.10', 'tcp', 22).ok; })) },
    { t: 'En temps normal, Thomas sort en 203.0.113.2 et la billetterie répond sur 203.0.113.10', c: safe((L, A) => A.actives(L, 'LAN', 50).length === 1 && saw(A, L, 'pc-thomas', '192.0.2.80', '203.0.113.2') && A.flow(L, 'client-ext', '203.0.113.10', 'tcp', 443).ok) },
    { t: 'rt-siege02 synchronisé sur srv-ntp01 (strate 3), configurations enregistrées', c: safe((L, A) => { const x = A.as(L, 'rt-siege02', '10.10.50.123'); return x.flag === '*' && x.key === 10 && A.D(L, 'rt-siege02').ntp.auth && A.ntp(L, 'rt-siege02').st === 3 && saved('rt-siege01', 'rt-siege02')(L, A); }) } ],
  hints: ['Deux actifs, c\'est presque toujours des Hello qui n\'arrivent pas. Sur rt-siege02, <code>debug standby</code> ne montre que des Hello « out ». Que leur arrive-t-il en entrée ? HSRP utilise UDP 1985.',
    'Dans <code>LAN-IN</code>, retire la ligne qui refuse UDP 1985 (<code>no deny udp any any eq 1985</code>). Ne retire pas la liste de l\'interface.',
    'rt-siege01 : 110 − 5 = 105, toujours au-dessus de 100. Il faut un décrément supérieur à 10, et <code>preempt</code> pour qu\'il revienne. rt-siege02 : compare ses interfaces inside et outside, puis ses traductions statiques, à celles de rt-siege01.',
    'NTP sur rt-siege02 : la clé 10 est définie, l\'authentification exigée… et la clé n\'est pas déclarée de confiance. Teste enfin : <code>shutdown</code> sur Gi0/0/0 de rt-siege01, curl depuis pc-thomas et client-ext, puis <code>no shutdown</code>.'],
  solOrder: ['rt-siege02', 'rt-siege01', 'pc-thomas', 'client-ext'],
  solution: { 'rt-siege02': 'enable\nshow standby brief\ndebug standby\nundebug all\nshow access-lists LAN-IN\nshow ip nat statistics\nshow ntp associations detail\nconfigure terminal\nip access-list extended LAN-IN\nno deny udp any any eq 1985\nexit\ninterface GigabitEthernet0/0/1\nip nat inside\nexit\nip nat inside source static tcp 10.10.50.80 443 198.51.100.10 443 extendable\nntp trusted-key 10\nend\nshow standby brief\nshow ntp status\nwrite memory',
    'rt-siege01': 'enable\nconfigure terminal\ninterface GigabitEthernet0/0/1\nstandby 50 preempt\nstandby 50 track 1 decrement 20\nexit\ninterface GigabitEthernet0/0/0\nshutdown\ndo show standby brief\nno shutdown\nend\nshow standby\nwrite memory', 'pc-thomas': 'curl -I https://192.0.2.80/', 'client-ext': 'curl -I https://203.0.113.10/' } },
];
G.LABS = LABS;
X.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

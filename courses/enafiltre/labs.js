/* Uptime — cours ENAFILTRE : les 8 missions, toutes au terminal, dont 7 pannes. Les objectifs font passer de vrais paquets sur une
   copie du réseau (A.ok, A.flow, A.spoof, A.when, A.what) : le flux légitime doit passer, le flux interdit doit rester bloqué, à
   l'heure dite. Ils regardent l'état obtenu, jamais la commande tapée : toute correction juste est acceptée, mais retirer une
   liste, couper uRPF ou ouvrir à tout le monde ne l'est pas. */
(function (G) {
'use strict';
const X = G.EFL;
const safe = f => (L, A) => { try { return !!f(L, A); } catch (e) { return false; } };
const M24 = '255.255.255.0', M28 = '255.255.255.240', M30 = '255.255.255.252', M32 = '255.255.255.255', P = '2001:db8:a0:';
const itf = (n, desc, v4, v6, x = '') => `interface ${n}\n description ${desc}\n${v4 ? ` ip address ${v4}\n` : ''}${v6 ? ` ipv6 address fe80::${v6[1] || 1} link-local\n ipv6 address ${v6[0]}\n` : ''}${x} no shutdown\n`;
const head = (n, lo) => `hostname ${n}\nipv6 unicast-routing\n${lo ? `interface Loopback0\n ip address ${lo} ${M32}\n` : ''}`;
const TZ = 'clock timezone CET 1 0\nclock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00\n';
const swp = (n, d, v = 10, x = '') => `interface GigabitEthernet1/0/${n}\n description ${d}\n switchport access vlan ${v}\n switchport mode access\n${x}`;
const S20 = { 'srv-caisse': { ip: '10.10.20.90/24', gw: '10.10.20.1', v6: P + '20::90/64', gw6: 'fe80::1', svc: ['tcp/8443', 'tcp/443', 'tcp/22'] }, 'srv-dns01': { ip: '10.10.20.53/24', gw: '10.10.20.1', v6: P + '20::53/64', gw6: 'fe80::1', svc: ['udp/53', 'tcp/53', 'tcp/22'] } };
const WEB = (o = {}) => Object.assign({ ip: '203.0.113.34/28', gw: '203.0.113.33', v6: P + '80::34/64', gw6: 'fe80::1', svc: ['tcp/443', 'tcp/80', 'tcp/22'] }, o);
const has = (L, d, i, k) => !!L.D[d].ifs[i][k], tracesOff = (L, A, ...n) => A.quiet(L, ...n), noStat = (L, n, k = 0) => L.D[n].routes.length === k;

const LABS = [
// ================================================================ 1. ACL IPv4 : une ligne trop large, un port du mauvais côté
{ id: 'enafiltre-1', n: 1, title: 'Une caisse sur deux', level: 'Fondation', mins: 30, view: 'acl', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'pc-guichet1': {}, 'pc-guichet2': {}, 'imp-hall': {} },
  pos: { 'pc-guichet1': [80, 50], 'pc-guichet2': [80, 150], 'imp-hall': [80, 255], V30: [215, 150], 'rt-siege01': [400, 150], V20: [585, 150], 'srv-caisse': [700, 75], 'srv-dns01': [700, 215] }, seg: { V30: 'VLAN 30 guichets', V20: 'VLAN 20 serveurs' },
  net: { at: '08:20', devs: ['rt-siege01'], names: { 'caisse.aurora.local': ['10.10.20.90', null] },
    hosts: { 'pc-guichet1': { ip: '10.10.30.21/24', gw: '10.10.30.1', dns: '10.10.20.53', svc: ['tcp/22'] }, 'pc-guichet2': { ip: '10.10.30.35/24', gw: '10.10.30.1', dns: '10.10.20.53', svc: ['tcp/22'] }, 'imp-hall': { ip: '10.10.30.24/24', gw: '10.10.30.1', dns: '10.10.20.53', svc: ['tcp/9100'] }, 'srv-caisse': { ip: '10.10.20.90/24', gw: '10.10.20.1', svc: ['tcp/8443', 'tcp/22'] }, 'srv-dns01': { ip: '10.10.20.53/24', gw: '10.10.20.1', svc: ['udp/53', 'tcp/22'] } },
    segs: [{ id: 'V30', kind: 'lan', ends: ['pc-guichet1', 'pc-guichet2', 'imp-hall', 'rt-siege01:Gi0/0/3'] }, { id: 'V20', kind: 'lan', ends: ['srv-caisse', 'srv-dns01', 'rt-siege01:Gi0/0/2'] }],
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}ip access-list extended GUICHETS-IN
 remark --- imprimante du hall : aucun acces (Ondalis, 29/03)
 deny ip 10.10.30.16 0.0.0.15 any log
 permit udp 10.10.30.0 0.0.0.255 host 10.10.20.53 eq domain
 permit tcp 10.10.30.0 0.0.0.255 host 10.10.20.90 eq 8443
 deny ip any any log
ip access-list extended SERVEURS-IN
 permit tcp 10.10.20.0 0.0.0.255 any established
 permit udp host 10.10.20.53 any eq domain
 deny ip any any log
${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1 ' + M24, null, ' ip access-group SERVEURS-IN in\n')}${itf('GigabitEthernet0/0/3', 'Guichets', '10.10.30.1 ' + M24, null, ' ip access-group GUICHETS-IN in\n')}` },
    bg: [{ from: 'pc-guichet2', dst: '10.10.20.90', pr: 'tcp', dp: 8443, n: 310 }, { from: 'pc-guichet1', dst: '10.10.20.90', pr: 'tcp', dp: 8443, n: 45 }, { from: 'imp-hall', dst: '10.10.20.53', pr: 'udp', dp: 53, n: 12 }, { from: 'pc-guichet2', dst: '10.10.20.53', pr: 'udp', dp: 53, n: 88 }] },
  brief: `<p>Hugo, 8 h 20 : « Le <b>guichet 1</b> n'encaisse plus. Le <b>guichet 2</b>, juste à côté, y arrive… mais seulement si je tape l'adresse du serveur. Avec le nom <code>caisse.aurora.local</code>, rien. Hier soir, Ondalis a isolé l'<b>imprimante du hall</b>. »</p>
<ul><li>Serveur des caisses : <code>10.10.20.90</code>, port <code>8443</code>. DNS : <code>10.10.20.53</code>.</li><li>Guichet 1 : <code>10.10.30.21</code>. Guichet 2 : <code>10.10.30.35</code>. Imprimante : <code>10.10.30.24</code>.</li><li>Politique à respecter : les guichets joignent la caisse et le DNS, <b>rien d'autre</b>. L'imprimante ne joint personne.</li><li>Les deux listes restent en place. Finis par un essai depuis le guichet 1, puis enregistre.</li></ul>`,
  objectives: [
    { t: 'Le guichet 1 ouvre une connexion vers srv-caisse, port 8443', c: safe((L, A) => A.ok(L, 'pc-guichet1', '10.10.20.90', 'tcp', 8443)) },
    { t: 'Les deux guichets résolvent caisse.aurora.local', c: safe((L, A) => ['pc-guichet1', 'pc-guichet2'].every(n => A.resolve(L, n, 'caisse.aurora.local').a4 === A.addr('10.10.20.90'))) },
    { t: 'L\'imprimante reste isolée, et les guichets marchent', c: safe((L, A) => A.ok(L, 'pc-guichet1', '10.10.20.53', 'udp', 53) && !A.spoof(L, 'imp-hall', '10.10.30.24', '10.10.20.90', 'tcp', 8443).ok && !A.spoof(L, 'imp-hall', '10.10.30.24', '10.10.20.53', 'udp', 53).ok) },
    { t: 'Rien de trop : ni SSH des guichets vers les serveurs, ni connexion ouverte par un serveur, une fois les deux pannes réparées', c: safe((L, A) => A.ok(L, 'pc-guichet1', '10.10.20.53', 'udp', 53) && ['10.10.20.90', '10.10.20.53'].every(s => !A.spoof(L, 'pc-guichet1', '10.10.30.21', s, 'tcp', 22).ok) && !A.spoof(L, 'srv-caisse', '10.10.20.90', '10.10.30.21', 'tcp', 22).ok && !A.spoof(L, 'srv-caisse', '10.10.20.90', '10.10.30.21', 'udp', 9999).ok) },
    { t: 'Preuve : le guichet 1 a joint la caisse par son nom', c: safe((L, A) => A.ev(L, 'tcp', e => e.d === 'pc-guichet1' && e.name === 'caisse.aurora.local' && e.port === 8443 && e.ok)) },
    { t: 'Configuration corrigée enregistrée', c: safe((L, A) => A.saved(L, 'rt-siege01') && A.ok(L, 'pc-guichet1', '10.10.20.90', 'tcp', 8443) && has(L, 'rt-siege01', 'Gi0/0/3', 'in4') && has(L, 'rt-siege01', 'Gi0/0/2', 'in4')) } ],
  hints: ['Deux symptômes, donc peut-être deux causes. Commence par <code>show access-lists</code> : quelles lignes <code>deny</code> comptent des paquets ? Refais un essai et regarde lesquelles bougent.',
    'Le journal (<code>show logging</code>) donne la source et la destination de chaque refus. Le guichet 1 est arrêté dans GUICHETS-IN. La réponse du DNS est arrêtée dans l\'autre liste.',
    'Un masque générique <code>0.0.0.15</code> couvre 16 adresses : de .16 à .31. Et une <b>réponse</b> DNS part <b>du</b> port 53 : de quel côté la ligne le cherche-t-elle ?',
    'GUICHETS-IN : <code>no 20</code>, puis <code>20 deny ip host 10.10.30.24 any log</code>. SERVEURS-IN : <code>no 20</code>, puis <code>20 permit udp host 10.10.20.53 eq domain 10.10.30.0 0.0.0.255</code>.'],
  solOrder: ['pc-guichet2', 'rt-siege01', 'pc-guichet1'],
  solution: { 'pc-guichet2': 'nc -zv 10.10.20.90 8443\ndig caisse.aurora.local', 'rt-siege01': 'enable\nshow access-lists\nshow logging\nshow ip interface GigabitEthernet0/0/2\nconfigure terminal\nip access-list extended GUICHETS-IN\nno 20\n20 deny ip host 10.10.30.24 any log\nip access-list extended SERVEURS-IN\nno 20\n20 permit udp host 10.10.20.53 eq domain 10.10.30.0 0.0.0.255\nend\nclear access-list counters\nshow access-lists\nwrite memory', 'pc-guichet1': 'dig caisse.aurora.local\nnc -zv caisse.aurora.local 8443' } },

// ================================================================ 2. time-range : l'heure de l'équipement
{ id: 'enafiltre-2', n: 2, title: 'La porte qui ne s\'ouvre plus à 8 heures', level: 'Intermédiaire', mins: 35, view: 'acl clock', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'pc-ondalis': {}, 'srv-ntp01': {} },
  pos: { 'pc-ondalis': [80, 160], INET: [215, 160], 'rt-siege01': [390, 160], DMZ: [540, 80], web01: [690, 80], V20: [560, 290], 'srv-ntp01': [700, 290] }, seg: { INET: 'Internet', DMZ: 'DMZ', V20: 'VLAN 20 serveurs' },
  net: { at: '08:12', devs: ['rt-siege01'], clock: { 'rt-siege01': -11520 }, hosts: { 'pc-ondalis': { ip: '198.51.100.77/24', gw: '198.51.100.1' }, web01: WEB(), 'srv-ntp01': { ip: '10.10.20.123/24', gw: '10.10.20.1', svc: ['udp/123', 'tcp/22'] } },
    segs: [{ id: 'INET', kind: 'lan', ends: ['pc-ondalis', 'rt-siege01:Gi0/0/0'] }, { id: 'DMZ', kind: 'lan', ends: ['web01', 'rt-siege01:Te0/0/4'] }, { id: 'V20', kind: 'lan', ends: ['srv-ntp01', 'rt-siege01:Gi0/0/2'] }],
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}clock timezone CET 1 0
ntp server 10.10.20.123
time-range HEURES-OUVREES
 periodic weekdays 8:00 to 18:00
ip access-list extended INTERNET-IN
 deny ip 10.0.0.0 0.255.255.255 any log
 permit tcp any host 203.0.113.34 eq 443
 permit tcp host 198.51.100.77 host 203.0.113.34 eq 22 time-range HEURES-OUVREES
 deny ip any any log
ip access-list extended SERVEURS-IN
 permit tcp 10.10.20.0 0.0.0.255 any established
 permit udp host 10.10.20.123 10.10.30.0 0.0.0.255
 deny ip any any
${itf('GigabitEthernet0/0/0', 'Internet', '198.51.100.1 ' + M24, null, ' ip access-group INTERNET-IN in\n')}${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1 ' + M24, null, ' ip access-group SERVEURS-IN in\n')}${itf('TenGigabitEthernet0/0/4', 'DMZ', '203.0.113.33 ' + M28)}` }, init: L => { L.D['rt-siege01'].up = '1 day, 9 hours, 2 minutes'; },
    bg: [{ from: 'pc-ondalis', dst: '203.0.113.34', pr: 'tcp', dp: 443, n: 64 }, { from: 'pc-ondalis', dst: '203.0.113.34', pr: 'tcp', dp: 22, n: 9 }, { from: 'srv-ntp01', dst: '10.10.20.1', pr: 'udp', dp: 123, sp: 123, n: 160 }] },
  brief: `<p>Mardi 30 mars, 8 h 12. Ondalis au téléphone : « Notre accès SSH à <b>web01</b> ouvre à 8 heures en semaine. Ce matin, la porte est fermée. Vendredi, tout allait bien. »</p><p>Sofiane ajoute : « Dimanche, coupure de courant au siège. rt-siege01 a redémarré tout seul, rien à signaler. »</p>
<ul><li>Portable d'Ondalis : <code>198.51.100.77</code>. web01 : <code>203.0.113.34</code>. Serveur de temps : <code>10.10.20.123</code>, il fonctionne.</li><li>L'accès doit suivre <b>l'heure de Paris</b>, du lundi au vendredi, de 8 h à 18 h. Toute l'année.</li><li>Ne règle pas l'heure à la main : la prochaine coupure ramènerait la panne.</li><li>Prouve l'accès depuis pc-ondalis, puis enregistre.</li></ul>`,
  objectives: [
    { t: 'rt-siege01 est synchronisé par NTP sur srv-ntp01', c: safe((L, A) => L.D['rt-siege01'].sync === A.addr('10.10.20.123')) },
    { t: 'Il affiche l\'heure de Paris, été comme hiver', c: safe((L, A) => { const d = L.D['rt-siege01'], off = M => X.zoneOf(M, d).ms - X.trueMs(M); return d.sync != null && off(L) === 7200000 && A.when(L, '09:10', M => X.zoneOf(M, M.D['rt-siege01']).ms - X.trueMs(M), 217) === 3600000; }) },
    { t: 'Ondalis ouvre SSH vers web01, maintenant', c: safe((L, A) => A.ok(L, 'pc-ondalis', '203.0.113.34', 'tcp', 22)) },
    { t: 'La porte est fermée à 7 h 30, à 19 h et dimanche ; elle est ouverte à 8 h 05 et à 17 h 50', c: safe((L, A) => { const o = (h, d) => A.when(L, h, M => A.ok(M, 'pc-ondalis', '203.0.113.34', 'tcp', 22), d); return o('08:05') && o('17:50') && !o('07:30') && !o('19:00') && !o('10:00', 5); }) },
    { t: 'SERVEURS-IN filtre toujours : srv-ntp01 n\'ouvre pas de connexion vers le routeur ni vers la DMZ', c: safe((L, A) => L.D['rt-siege01'].sync != null && has(L, 'rt-siege01', 'Gi0/0/2', 'in4') && !A.spoof(L, 'srv-ntp01', '10.10.20.123', '203.0.113.34', 'tcp', 22).ok && !A.spoof(L, 'srv-ntp01', '10.10.20.123', '10.10.20.1', 'tcp', 22).ok && !A.spoof(L, 'srv-ntp01', '10.10.20.123', '203.0.113.34', 'udp', 5000).ok) },
    { t: 'Preuves : SSH ouvert depuis pc-ondalis, traces arrêtées, configuration enregistrée', c: safe((L, A) => A.ev(L, 'tcp', e => e.d === 'pc-ondalis' && e.port === 22 && e.ok) && tracesOff(L, A, 'rt-siege01') && A.saved(L, 'rt-siege01')) } ],
  hints: ['La ligne qui ouvre SSH existe. Est-elle <b>active</b> ? <code>show access-lists INTERNET-IN</code>, puis <code>show time-range</code>. Et selon l\'horloge de qui ?',
    '<code>show clock</code> : que veut dire l\'étoile devant l\'heure ? Enchaîne sur <code>show ntp associations</code> et <code>debug ntp packets</code>. Des questions partent. Des réponses reviennent-elles ?',
    'La réponse NTP entre par Gi0/0/2 : elle vient <b>du</b> port 123, vers <code>10.10.20.1</code>. SERVEURS-IN ne l\'accepte pas. Une fois l\'heure reçue, compare-la à la commande <code>date</code> du serveur : il manque encore une heure. Que s\'est-il passé dimanche à 2 heures du matin ?',
    'SERVEURS-IN : <code>15 permit udp host 10.10.20.123 eq ntp host 10.10.20.1 eq ntp</code>. Puis <code>clock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00</code>. Enfin <code>undebug all</code>.'],
  solOrder: ['srv-ntp01', 'rt-siege01', 'pc-ondalis'],
  solution: { 'srv-ntp01': 'date', 'rt-siege01': 'enable\nshow access-lists INTERNET-IN\nshow time-range\nshow clock detail\nshow ntp associations\ndebug ntp packets\nshow access-lists SERVEURS-IN\nconfigure terminal\nip access-list extended SERVEURS-IN\n15 permit udp host 10.10.20.123 eq ntp host 10.10.20.1 eq ntp\nend\nshow ntp status\nshow clock\nconfigure terminal\nclock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00\nend\nundebug all\nshow clock\nshow time-range HEURES-OUVREES\nwrite memory', 'pc-ondalis': 'nc -zv 203.0.113.34 22' } },

// ================================================================ 3. IPv6 traffic-filter : ND, DHCPv6 et une faute de préfixe
{ id: 'enafiltre-3', n: 3, title: 'Le VLAN qui a perdu ses voisins', level: 'Intermédiaire', mins: 40, view: 'acl v6', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'pc-lea': {}, 'pc-hugo': {} },
  pos: { 'pc-lea': [90, 90], 'pc-hugo': [90, 230], V10: [215, 160], 'rt-siege01': [395, 160], V20: [570, 160], 'srv-caisse': [690, 50], 'srv-dns01': [690, 160], 'srv-dhcp01': [690, 270] }, seg: { V10: 'VLAN 10 bureaux', V20: 'VLAN 20 serveurs' },
  net: { at: '09:40', devs: ['rt-siege01'], names: { 'intranet.aurora.local': [null, P + '20::90'] },
    hosts: { 'pc-lea': { v6: 'slaac', dns: P + '20::53' }, 'pc-hugo': { v6: 'dhcp' }, 'srv-caisse': { v6: P + '20::90/64', gw6: 'fe80::1', svc: ['tcp/443', 'tcp/22'] }, 'srv-dns01': { v6: P + '20::53/64', gw6: 'fe80::1', svc: ['udp/53', 'tcp/22'] }, 'srv-dhcp01': { v6: P + '20::547/64', gw6: 'fe80::1', svc: ['udp/547'], pool: { 'pc-hugo': P + '10::d042', dns: P + '20::53' } } },
    segs: [{ id: 'V10', kind: 'lan', ends: ['pc-lea', 'pc-hugo', 'rt-siege01:Gi0/0/1'] }, { id: 'V20', kind: 'lan', ends: ['srv-caisse', 'srv-dns01', 'srv-dhcp01', 'rt-siege01:Gi0/0/2'] }],
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}ipv6 access-list BUREAUX6-IN
 remark --- durcissement du 29/03
 permit icmp ${P}10::/64 any echo-request
 permit udp ${P}10::/64 host ${P}20::53 eq domain
 permit tcp ${P}1::/64 host ${P}20::90 eq 443
 deny ipv6 any any log
${itf('GigabitEthernet0/0/1', 'Bureaux', null, [P + '10::1/64'], ` ipv6 dhcp relay destination ${P}20::547\n ipv6 traffic-filter BUREAUX6-IN in\n`)}${itf('GigabitEthernet0/0/2', 'Serveurs', null, [P + '20::1/64'])}` },
    bg: [{ from: 'pc-lea', dst: P + '20::53', pr: 'udp', dp: 53, n: 55 }] },
  brief: `<p>Léa, 9 h 40 : « L'intranet ne s'ouvre plus. Il n'existe qu'en IPv6, tu me l'as assez répété. » Hugo, au bureau d'à côté : « Moi, je n'ai <b>même pas d'adresse</b> IPv6. »</p><p>Hier, une liste a été posée sur le VLAN 10 pour « durcir IPv6 ».</p>
<ul><li>Intranet : <code>intranet.aurora.local</code>, <code>${P}20::90</code>, port 443. DNS : <code>${P}20::53</code>.</li><li>Le poste de Léa fabrique son adresse à partir des annonces du routeur. Celui de Hugo la demande en <b>DHCPv6</b>, à travers le relais de rt-siege01.</li><li>Politique voulue pour le VLAN 10 : ping, DNS et intranet en HTTPS. Pas de SSH vers les serveurs.</li><li>La liste reste posée, et ses refus restent <b>journalisés</b>. Prouve le résultat depuis les deux postes, puis enregistre.</li></ul>`,
  objectives: [
    { t: 'Le poste de Léa joint sa passerelle : la découverte de voisins traverse la liste', c: safe((L, A) => A.ok(L, 'pc-lea', P + '10::1')) },
    { t: 'Léa ouvre l\'intranet en HTTPS', c: safe((L, A) => A.ok(L, 'pc-lea', P + '20::90', 'tcp', 443) && !A.resolve(L, 'pc-lea', 'intranet.aurora.local').why) },
    { t: 'Le poste de Hugo reçoit son adresse de srv-dhcp01, et ouvre l\'intranet', c: safe((L, A) => A.h6(L, 'pc-hugo').dh.from === 'srv-dhcp01' && A.ok(L, 'pc-hugo', P + '20::90', 'tcp', 443)) },
    { t: 'La politique tient : pas de SSH vers les serveurs, pas de source étrangère au VLAN', c: safe((L, A) => A.ok(L, 'pc-lea', P + '20::90', 'tcp', 443) && !A.flow(L, 'pc-lea', P + '20::90', 'tcp', 22).ok && !A.flow(L, 'pc-lea', P + '20::53', 'tcp', 22).ok && !A.spoof(L, 'pc-lea', P + '99::7', P + '20::90', 'tcp', 443).ok && !A.spoof(L, 'pc-lea', P + '1::7', P + '20::90', 'tcp', 443).ok) },
    { t: 'La liste est toujours posée en entrée et ses refus sont toujours journalisés', c: safe((L, A) => { const d = L.D['rt-siege01'], l = d.acl6[d.ifs['Gi0/0/1'].in6]; return A.ok(L, 'pc-lea', P + '10::1') && l.ent.some(e => e.act === 'deny' && e.log && e.s === 'any' && e.d === 'any'); }) },
    { t: 'Preuves : l\'intranet ouvert par son nom depuis les deux postes, traces arrêtées, configuration enregistrée', c: safe((L, A) => ['pc-lea', 'pc-hugo'].every(n => A.ev(L, 'tcp', e => e.d === n && e.name === 'intranet.aurora.local' && e.port === 443 && e.ok)) && tracesOff(L, A, 'rt-siege01') && A.saved(L, 'rt-siege01')) } ],
  hints: [`Pars du plus proche. Depuis pc-lea : <code>ping -c 2 ${P}10::1</code>, puis <code>ip -6 neigh</code>. Si la passerelle elle-même est « FAILED », inutile de chercher plus loin.`,
    'Sur rt-siege01, <code>show ipv6 access-list</code> et <code>show logging</code> : quel type ICMPv6 est refusé ? 135 = NS, 136 = NA. La dernière ligne, écrite à la main, passe avant les autorisations implicites.',
    'Voisins revenus ? Refais les essais un par un. Un client DHCPv6 parle depuis son adresse <code>fe80::</code>, vers le port UDP 547. Et relis le préfixe source de la ligne HTTPS, bloc par bloc : <code>A0:1::</code> n\'est pas <code>A0:10::</code>.',
    'Dans BUREAUX6-IN : <code>sequence 1 permit icmp any any nd-ns</code>, <code>sequence 2 permit icmp any any nd-na</code>, <code>sequence 3 permit udp fe80::/10 any eq 547</code>, puis <code>no sequence 40</code> et <code>sequence 40 permit tcp 2001:db8:a0:10::/64 host 2001:db8:a0:20::90 eq 443</code>.'],
  solOrder: ['rt-siege01', 'pc-lea', 'pc-hugo'],
  solution: { 'rt-siege01': `enable\nshow ipv6 access-list BUREAUX6-IN\nshow logging\nshow ipv6 neighbors\ndebug ipv6 nd\nundebug all\nconfigure terminal\nipv6 access-list BUREAUX6-IN\nsequence 1 permit icmp any any nd-ns\nsequence 2 permit icmp any any nd-na\nsequence 3 permit udp fe80::/10 any eq 547\nno sequence 40\nsequence 40 permit tcp ${P}10::/64 host ${P}20::90 eq 443\nend\nshow ipv6 access-list\nshow ipv6 interface GigabitEthernet0/0/1\nwrite memory`,
    'pc-lea': 'ping -c 2 2001:db8:a0:10::1\nip -6 neigh\ncurl -I https://intranet.aurora.local/', 'pc-hugo': 'sudo networkctl renew eth0\nip -6 address\ncurl -I https://intranet.aurora.local/' } },

// ================================================================ 4. IPv6 entre sites : OSPFv3 et Packet Too Big
{ id: 'enafiltre-4', n: 4, title: 'La page s\'ouvre, rien ne s\'affiche', level: 'Avancé', mins: 45, view: 'acl nb v6', firstWindow: 'topo',
  routers: { 'rt-siege02': {}, 'rt-siege01': {}, 'rt-stade01': {}, 'pc-guichet1': {} },
  pos: { web01: [70, 160], 'rt-siege02': [215, 160], 'rt-siege01': [390, 160], 'rt-stade01': [560, 160], 'pc-guichet1': [700, 160] },
  net: { at: '10:15', devs: ['rt-siege02', 'rt-siege01', 'rt-stade01'], names: { 'billetterie.aurora-sport.fr': [null, P + '80::34'] }, hosts: { web01: WEB({ ip: null, gw: null }), 'pc-guichet1': { v6: P + '40::21/64', gw6: 'fe80::1' } },
    segs: [{ id: 'DMZ', ends: ['web01', 'rt-siege02:Gi0/0/1'] }, { id: 'T1', ends: ['rt-siege02:Gi0/0/0', 'rt-siege01:Gi0/0/1'] }, { id: 'W', ends: ['rt-siege01:Gi0/0/0', 'rt-stade01:Gi0/0/0'] }, { id: 'V40', ends: ['pc-guichet1', 'rt-stade01:Gi0/0/1'] }],
    adj: [{ pr: 'ospfv3', a: 'rt-siege02:Gi0/0/0', b: 'rt-siege01:Gi0/0/1' }, { pr: 'ospfv3', a: 'rt-siege01:Gi0/0/0', b: 'rt-stade01:Gi0/0/0' }],
    routes: { 'rt-siege02': [[P + '40::/64', 'fe80::11', 'Gi0/0/0', 'O', 3], [P + 'f1::/64', 'fe80::11', 'Gi0/0/0', 'O', 2]], 'rt-siege01': [[P + '80::/64', 'fe80::12', 'Gi0/0/1', 'O', 2], [P + '40::/64', 'fe80::21', 'Gi0/0/0', 'O', 2]], 'rt-stade01': [[P + '80::/64', 'fe80::11', 'Gi0/0/0', 'O', 3], [P + 'f0::/64', 'fe80::11', 'Gi0/0/0', 'O', 2]] },
    cfg: { 'rt-siege02': `${head('rt-siege02', '10.10.255.12')}${TZ}ipv6 access-list COEUR6-IN
 permit 89 any any
 permit icmp any any nd-ns
 permit icmp any any nd-na
 deny icmp any any log
 permit tcp any host ${P}80::34 eq 443
 deny ipv6 any any log
${itf('GigabitEthernet0/0/0', 'Vers rt-siege01', null, [P + 'f0::2/64', 12], ' ipv6 traffic-filter COEUR6-IN in\n')}${itf('GigabitEthernet0/0/1', 'DMZ', null, [P + '80::1/64'])}`,
      'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}${itf('GigabitEthernet0/0/1', 'Vers rt-siege02', null, [P + 'f0::1/64', 11])}${itf('GigabitEthernet0/0/0', 'Lien loue vers le stade, 1400 octets', null, [P + 'f1::1/64', 11], ' ipv6 mtu 1400\n')}`,
      'rt-stade01': `${head('rt-stade01', '10.10.255.21')}${TZ}ipv6 access-list SIEGE6-IN
 permit icmp any any nd-ns
 permit icmp any any nd-na
 permit icmp any any echo-reply
 permit icmp any any packet-too-big
 permit tcp any eq 443 ${P}40::/64 established
 deny ipv6 any any log
${itf('GigabitEthernet0/0/0', 'Vers le siege', null, [P + 'f1::2/64', 21], ' ipv6 mtu 1400\n ipv6 traffic-filter SIEGE6-IN in\n')}${itf('GigabitEthernet0/0/1', 'Guichets du stade', null, [P + '40::1/64'])}` },
    extra: { 'rt-siege02': 'router ospfv3 1\n address-family ipv6 unicast', 'rt-siege01': 'router ospfv3 1\n address-family ipv6 unicast', 'rt-stade01': 'router ospfv3 1\n address-family ipv6 unicast' },
    journal: [['rt-stade01', '%OSPFv3-5-ADJCHG: Process 1, IPv6, Nbr 10.10.255.11 on GigabitEthernet0/0/0 from FULL to DOWN, Neighbor Down: Dead timer expired', 300], ['rt-siege01', '%OSPFv3-5-ADJCHG: Process 1, IPv6, Nbr 10.10.255.21 on GigabitEthernet0/0/0 from FULL to DOWN, Neighbor Down: Dead timer expired', 300]] },
  brief: `<p>Hugo, au stade, 10 h 15 : « Depuis dix heures, plus de billetterie au <b>guichet 1</b>. Tout à l'heure, c'était pire que rien : la connexion s'ouvrait, et la page restait <b>blanche</b>. »</p><p>Deux listes IPv6 ont été posées ce matin, l'une sur rt-stade01, l'autre sur rt-siege02.</p>
<ul><li>Billetterie : <code>billetterie.aurora-sport.fr</code>, <code>${P}80::34</code>, HTTPS.</li><li>Le lien loué siège–stade n'accepte que des paquets de <b>1 400 octets</b>. C'est le contrat, tu ne le changes pas.</li><li>Routage : OSPFv3. Aucune route statique.</li><li>Résultat voulu : la page <b>s'affiche</b>. Les deux listes restent posées, et rt-siege02 continue de refuser les pings venus du cœur.</li></ul>`,
  objectives: [
    { t: 'rt-siege01 a retrouvé ses deux voisins OSPFv3', c: safe((L, A) => A.nb(L, 'rt-siege01', 'ospfv3') === 2) },
    { t: 'Le guichet 1 ouvre une connexion HTTPS vers web01', c: safe((L, A) => A.flow(L, 'pc-guichet1', P + '80::34', 'tcp', 443).ok) },
    { t: 'La page arrive en entier : les gros paquets trouvent leur taille', c: safe((L, A) => { const r = A.flow(L, 'pc-guichet1', P + '80::34', 'tcp', 443, { big: true }); return r.ok && r.data; }) },
    { t: 'rt-siege02 refuse toujours les pings et tout autre port que 443', c: safe((L, A) => A.nb(L, 'rt-siege01', 'ospfv3') === 2 && !A.flow(L, 'pc-guichet1', P + '80::34').ok && !A.flow(L, 'pc-guichet1', P + '80::34', 'tcp', 22).ok && has(L, 'rt-siege02', 'Gi0/0/0', 'in6') && has(L, 'rt-stade01', 'Gi0/0/0', 'in6')) },
    { t: 'Aucun contournement : pas de route statique, MTU du lien inchangée', c: safe((L, A) => A.nb(L, 'rt-siege01', 'ospfv3') === 2 && ['rt-siege01', 'rt-siege02', 'rt-stade01'].every(n => noStat(L, n)) && L.D['rt-siege01'].ifs['Gi0/0/0'].mtu6 === 1400) },
    { t: 'Preuves : la page reçue depuis le guichet 1, les deux routeurs corrigés enregistrés', c: safe((L, A) => A.ev(L, 'tcp', e => e.d === 'pc-guichet1' && e.port === 443 && e.ok) && A.saved(L, 'rt-siege02', 'rt-stade01') && tracesOff(L, A, 'rt-siege01', 'rt-siege02', 'rt-stade01')) } ],
  hints: ['Une route a-t-elle disparu ? <code>show ipv6 route</code> et <code>show ospfv3 neighbor</code> sur les trois routeurs. Un seul lien a perdu son voisin.',
    'Sur rt-stade01, <code>show logging</code> : SIEGE6-IN refuse un protocole sans port. OSPF porte le numéro <b>89</b>, en IPv6 aussi, et ses Hello viennent d\'une adresse <code>fe80::</code>.',
    'Le voisin est revenu, mais <code>curl</code> se connecte et n\'obtient aucun octet. Les petits paquets passent, pas les gros. Qui doit prévenir web01 que le lien n\'accepte que 1 400 octets ? Par où passe ce message ?',
    'rt-stade01 : <code>sequence 5 permit 89 any any</code>. rt-siege02 : <code>sequence 35 permit icmp any any packet-too-big</code>, avant le <code>deny icmp</code> de la ligne 40.'],
  solOrder: ['rt-siege01', 'rt-stade01', 'rt-siege02', 'pc-guichet1'],
  solution: { 'rt-siege01': 'enable\nshow ospfv3 neighbor\nshow ipv6 route\nshow ipv6 interface GigabitEthernet0/0/0', 'rt-stade01': 'enable\nshow logging\nshow ipv6 access-list SIEGE6-IN\nconfigure terminal\nipv6 access-list SIEGE6-IN\nsequence 5 permit 89 any any\nend\nshow ospfv3 neighbor\nwrite memory', 'rt-siege02': 'enable\nshow ipv6 access-list\nconfigure terminal\nipv6 access-list COEUR6-IN\nsequence 35 permit icmp any any packet-too-big\nend\nshow ipv6 route\nwrite memory', 'pc-guichet1': 'traceroute billetterie.aurora-sport.fr\ncurl -I https://billetterie.aurora-sport.fr/' } },

// ================================================================ 5. uRPF : asymétrie, défaut, exception trop large
{ id: 'enafiltre-5', n: 5, title: 'Le second opérateur', level: 'Avancé', mins: 45, view: 'rpf acl nb', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'client-ext': {}, 'client-ext2': {}, 'pc-lea': {}, web01: {}, mon01: {} },
  pos: { 'client-ext': [60, 285], 'rt-oper02': [200, 285], 'rt-oper01': [200, 50], 'client-ext2': [60, 50], 'rt-siege01': [415, 150], DMZ: [570, 45], web01: [705, 45], V10: [590, 150], 'pc-lea': [705, 150], V20: [570, 270], mon01: [705, 270] }, seg: { DMZ: 'DMZ', V10: 'VLAN 10 bureaux', V20: 'VLAN 20' },
  net: { at: '11:05', devs: ['rt-siege01', 'rt-oper01', 'rt-oper02'], hosts: { 'client-ext': { ip: '198.51.100.77/24', gw: '198.51.100.1' }, 'client-ext2': { ip: '192.0.2.66/24', gw: '192.0.2.1' }, web01: WEB({ v6: null }), 'pc-lea': { ip: '10.10.10.35/24', gw: '10.10.10.1' }, mon01: { ip: '10.10.20.30/24', gw: '10.10.20.1', svc: ['udp/514', 'tcp/22'] } },
    segs: [{ id: 'CL', ends: ['client-ext', 'rt-oper02:Gi0/0/1'] }, { id: 'IN', ends: ['client-ext2', 'rt-oper01:Gi0/0/1'] }, { id: 'O12', ends: ['rt-oper01:Gi0/0/2', 'rt-oper02:Gi0/0/2'] }, { id: 'W1', ends: ['rt-oper01:Gi0/0/0', 'rt-siege01:Gi0/0/0'] }, { id: 'W2', ends: ['rt-oper02:Gi0/0/0', 'rt-siege01:Gi0/0/1'] }, { id: 'DMZ', kind: 'lan', ends: ['web01', 'rt-siege01:Te0/0/4'] }, { id: 'V10', kind: 'lan', ends: ['pc-lea', 'rt-siege01:Gi0/0/3'] }, { id: 'V20', kind: 'lan', ends: ['mon01', 'rt-siege01:Gi0/0/2'] }],
    adj: [{ pr: 'bgp', a: 'rt-siege01:Gi0/0/0', b: 'rt-oper01:Gi0/0/0', as: [64512, 64700] }, { pr: 'bgp', a: 'rt-siege01:Gi0/0/1', b: 'rt-oper02:Gi0/0/0', as: [64512, 64800] }],
    routes: { 'rt-siege01': [['0.0.0.0/0', '203.0.113.1', 'Gi0/0/0', 'B'], ['198.51.100.0/24', '203.0.113.1', 'Gi0/0/0', 'B']], 'rt-oper01': [['203.0.113.32/28', '203.0.113.2', 'Gi0/0/0', 'B']], 'rt-oper02': [['203.0.113.32/28', '203.0.113.18', 'Gi0/0/0', 'B']] },
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}access-list 120 remark --- sonde du parking : syslog a sens unique
access-list 120 permit ip any any
ip access-list extended INTERNET-IN
 permit tcp host 203.0.113.1 host 203.0.113.2 eq bgp
 permit tcp host 203.0.113.1 eq bgp host 203.0.113.2
 permit tcp host 203.0.113.17 host 203.0.113.18 eq bgp
 permit tcp host 203.0.113.17 eq bgp host 203.0.113.18
 deny ip 10.0.0.0 0.255.255.255 any
 deny ip 203.0.113.32 0.0.0.15 any
 permit tcp any host 203.0.113.34 eq 443
 deny ip any any
${itf('GigabitEthernet0/0/0', 'Operateur 1', '203.0.113.2 ' + M28, null, ' ip access-group INTERNET-IN in\n ip verify unicast source reachable-via any\n')}${itf('GigabitEthernet0/0/1', 'Operateur 2, depuis lundi', '203.0.113.18 ' + M28, null, ' ip access-group INTERNET-IN in\n ip verify unicast source reachable-via rx\n')}${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1 ' + M24)}${itf('GigabitEthernet0/0/3', 'Bureaux', '10.10.10.1 ' + M24, null, ' ip verify unicast source reachable-via rx 120\n')}${itf('TenGigabitEthernet0/0/4', 'DMZ', '203.0.113.33 ' + M28)}`,
      'rt-oper01': `hostname rt-oper01\n${itf('Gi0/0/0', 'Aurora', '203.0.113.1 ' + M28)}${itf('Gi0/0/1', 'Clients', '192.0.2.1 ' + M24)}${itf('Gi0/0/2', 'rt-oper02', '192.168.12.1 ' + M30)}ip route 198.51.100.0 ${M24} 192.168.12.2`, 'rt-oper02': `hostname rt-oper02\n${itf('Gi0/0/0', 'Aurora', '203.0.113.17 ' + M28)}${itf('Gi0/0/1', 'Clients', '198.51.100.1 ' + M24)}${itf('Gi0/0/2', 'rt-oper01', '192.168.12.2 ' + M30)}ip route 192.0.2.0 ${M24} 192.168.12.1` },
    extra: { 'rt-siege01': 'router bgp 64512\n neighbor 203.0.113.1 remote-as 64700\n neighbor 203.0.113.17 remote-as 64800' },
    bg: [{ from: 'client-ext', dst: '203.0.113.34', pr: 'tcp', dp: 443, n: 420 }, { from: 'client-ext2', dst: '203.0.113.34', pr: 'tcp', dp: 443, n: 260 }, { from: 'pc-lea', dst: '203.0.113.34', pr: 'tcp', dp: 443, n: 35 }, { from: 'pc-lea', dst: '10.10.20.30', pr: 'udp', dp: 514, s: '172.16.9.9', n: 18 }, { from: 'pc-lea', dst: '203.0.113.34', pr: 'tcp', dp: 443, s: '10.10.20.200', n: 140 }] },
  brief: `<p>Thomas, 11 h 05 : « Des supporters n'arrivent pas sur la billetterie depuis lundi. Chez moi, ça marche une fois sur deux, selon l'opérateur. » Karim ajoute : « Et mon01 voit arriver sur web01 des paquets du VLAN 10 avec de <b>fausses adresses</b>. On avait pourtant activé uRPF. »</p>
<ul><li>Lundi, un <b>second opérateur</b> a été raccordé sur Gi0/0/1. Le chemin de retour vers les clients reste chez l'opérateur 1 : c'est voulu, pour le coût. Tu ne touches ni à BGP, ni aux routes.</li><li>web01 : <code>203.0.113.34</code>, HTTPS. Clients d'essai : client-ext (<code>198.51.100.77</code>), chez l'opérateur 2, et client-ext2 (<code>192.0.2.66</code>), chez l'opérateur 1.</li><li>Une <b>sonde de parking</b> envoie son syslog (UDP 514) à mon01 (<code>10.10.20.30</code>) depuis <code>172.16.9.9</code>, à travers le VLAN 10. Aucune route n'y mène : elle a droit à une exception, <b>elle seule</b>.</li><li>uRPF reste actif sur les trois interfaces. Prouve, puis enregistre.</li></ul>`,
  objectives: [
    { t: 'client-ext, qui arrive par l\'opérateur 2, atteint web01', c: safe((L, A) => A.ok(L, 'client-ext', '203.0.113.34', 'tcp', 443)) },
    { t: 'Un client connu par la seule route par défaut, chez l\'opérateur 1, atteint web01', c: safe((L, A) => A.ok(L, 'client-ext2', '203.0.113.34', 'tcp', 443)) },
    { t: 'Depuis le VLAN 10, une source volée est jetée, et Léa travaille normalement', c: safe((L, A) => ['10.10.20.200', '192.0.2.1', '172.16.9.10'].every(s => !A.spoof(L, 'pc-lea', s, '203.0.113.34').ok) && !A.spoof(L, 'pc-lea', '172.16.9.9', '203.0.113.34').ok && A.ok(L, 'pc-lea', '203.0.113.34', 'tcp', 443)) },
    { t: 'La sonde du parking atteint encore mon01 en syslog, et elle seule bénéficie de l\'exception', c: safe((L, A) => A.spoof(L, 'pc-lea', '172.16.9.9', '10.10.20.30', 'udp', 514).ok && !A.spoof(L, 'pc-lea', '172.16.9.10', '10.10.20.30', 'udp', 514).ok && !A.spoof(L, 'pc-lea', '172.16.9.9', '10.10.20.30', 'tcp', 22).ok) },
    { t: 'uRPF actif sur les trois interfaces, strict côté bureaux, listes en place, aucune route ajoutée', c: safe((L, A) => { const d = L.D['rt-siege01'], i = d.ifs; return i['Gi0/0/3'].rpf4.mode === 'rx' && !i['Gi0/0/3'].rpf4.def && i['Gi0/0/0'].rpf4 && i['Gi0/0/1'].rpf4 && i['Gi0/0/0'].in4 && i['Gi0/0/1'].in4 && noStat(L, 'rt-siege01') && A.nb(L, 'rt-siege01', 'bgp') === 2 && A.ok(L, 'client-ext', '203.0.113.34', 'tcp', 443) && !A.spoof(L, 'client-ext', '10.10.10.5', '203.0.113.34').ok; }) },
    { t: 'Preuves : web01 ouvert depuis client-ext, un essai d\'usurpation jeté depuis pc-lea, configuration enregistrée', c: safe((L, A) => A.ev(L, 'tcp', e => e.d === 'client-ext' && e.port === 443 && e.ok) && A.ev(L, 'nping', e => e.d === 'pc-lea' && e.why === 'urpf' && !e.got) && A.saved(L, 'rt-siege01') && tracesOff(L, A, 'rt-siege01')) } ],
  hints: ['Pour chaque interface : <code>show ip interface … | include verify|drops</code>. Où montent les <code>verification drops</code> ? Où montent les <code>suppressed</code> ?',
    'Pour chaque source refusée, demande au routeur sa route de retour : <code>show ip cef 198.51.100.77</code>, <code>show ip cef 192.0.2.66</code>. L\'interface est-elle celle d\'arrivée ? Est-ce la route par défaut ?',
    'Trafic asymétrique : le mode strict (<code>rx</code>) ne convient pas sur un lien d\'opérateur. Et sans <code>allow-default</code>, une source connue par <code>0.0.0.0/0</code> seulement est refusée, même en mode <code>any</code>. Côté bureaux, que laisse passer la liste 120 ?',
    'Gi0/0/0 et Gi0/0/1 : <code>ip verify unicast source reachable-via any allow-default</code>. Liste 120 : <code>no access-list 120</code>, puis <code>access-list 120 permit udp host 172.16.9.9 host 10.10.20.30 eq syslog</code>. Essai : <code>sudo nping --tcp -p 443 --source-ip 10.10.20.200 203.0.113.34</code>.'],
  solOrder: ['rt-siege01', 'client-ext', 'pc-lea', 'web01'],
  solution: { 'rt-siege01': 'enable\nshow ip interface GigabitEthernet0/0/1 | include verify|drops\nshow ip interface GigabitEthernet0/0/3 | include verify|drops\nshow ip cef 198.51.100.77\nshow ip cef 192.0.2.66\nshow ip traffic | include RPF\nshow access-lists 120\nconfigure terminal\ninterface GigabitEthernet0/0/1\nip verify unicast source reachable-via any allow-default\ninterface GigabitEthernet0/0/0\nip verify unicast source reachable-via any allow-default\nexit\nno access-list 120\naccess-list 120 permit udp host 172.16.9.9 host 10.10.20.30 eq syslog\nend\nshow ip route 198.51.100.77\nshow cef interface GigabitEthernet0/0/1\nwrite memory', 'client-ext': 'curl -I https://203.0.113.34/', 'pc-lea': 'sudo nping --tcp -p 443 --source-ip 10.10.20.200 203.0.113.34', web01: 'sudo tcpdump -n' } },

// ================================================================ 6. uRPF double pile au stade
{ id: 'enafiltre-6', n: 6, title: 'Le stade n\'a qu\'une sortie', level: 'Intermédiaire', mins: 40, view: 'rpf v6', firstWindow: 'topo',
  routers: { 'rt-stade01': {}, 'pc-guichet1': {}, web01: {}, 'adm-ql01': {} },
  pos: { 'pc-guichet1': [90, 160], V40: [205, 160], 'rt-stade01': [365, 160], 'rt-siege01': [530, 160], DMZ: [620, 60], web01: [710, 60], V99: [620, 270], 'adm-ql01': [710, 270] }, seg: { V40: 'VLAN 40 stade', DMZ: 'DMZ', V99: 'admin' },
  net: { at: '14:30', devs: ['rt-stade01', 'rt-siege01'], names: { 'billetterie.aurora-sport.fr': ['203.0.113.34', P + '80::34'] }, hosts: { 'pc-guichet1': { ip: '10.40.10.21/24', gw: '10.40.10.1', v6: P + '40::21/64', gw6: 'fe80::1' }, web01: WEB(), 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1', v6: P + '99::21/64', gw6: 'fe80::1' } },
    segs: [{ id: 'V40', kind: 'lan', ends: ['pc-guichet1', 'rt-stade01:Gi0/0/1'] }, { id: 'W', ends: ['rt-stade01:Gi0/0/0', 'rt-siege01:Gi0/0/0'] }, { id: 'DMZ', kind: 'lan', ends: ['web01', 'rt-siege01:Te0/0/4'] }, { id: 'V99', kind: 'lan', ends: ['adm-ql01', 'rt-siege01:Gi0/0/1'] }],
    cfg: { 'rt-stade01': `${head('rt-stade01', '10.10.255.21')}${TZ}${itf('GigabitEthernet0/0/0', 'Vers le siege, seule sortie', '10.10.253.2 ' + M30, [P + 'f1::2/64', 21], ' ip verify unicast source reachable-via rx allow-default\n ipv6 verify unicast source reachable-via rx\n')}${itf('GigabitEthernet0/0/1', 'Guichets du stade', '10.40.10.1 ' + M24, [P + '40::1/64'], ' ip verify unicast source reachable-via any allow-default\n')}ip route 0.0.0.0 0.0.0.0 10.10.253.1\nipv6 route ::/0 ${P}f1::1`,
      'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}${itf('GigabitEthernet0/0/0', 'Vers le stade', '10.10.253.1 ' + M30, [P + 'f1::1/64', 11])}${itf('GigabitEthernet0/0/1', 'Administration', '10.10.99.1 ' + M24, [P + '99::1/64'])}${itf('TenGigabitEthernet0/0/4', 'DMZ', '203.0.113.33 ' + M28, [P + '80::1/64'])}ip route 10.40.10.0 ${M24} 10.10.253.2\nipv6 route ${P}40::/64 ${P}f1::2` },
    bg: [{ from: 'pc-guichet1', dst: '203.0.113.34', pr: 'tcp', dp: 443, n: 210 }, { from: 'pc-guichet1', dst: P + '80::34', pr: 'tcp', dp: 443, n: 180 }] },
  brief: `<p>Hugo, 14 h 30 : « La billetterie met plusieurs secondes à s'ouvrir au stade. Comme si elle hésitait. » Quentin a testé : <code>curl -4</code> répond aussitôt, <code>curl -6</code> <b>jamais</b>.</p><p>Et l'audit de ce matin a envoyé, depuis un guichet, des paquets signés d'une adresse du siège. Ils sont <b>arrivés</b>.</p>
<ul><li>Le stade n'a qu'une sortie : tout passe par la route par défaut, en IPv4 comme en IPv6.</li><li>Résultat voulu sur rt-stade01, dans les <b>deux familles</b> : côté guichets, seules les adresses du VLAN 40 entrent. Côté siège, uRPF reste <b>strict</b> et laisse revenir les réponses.</li><li>Rejoue l'audit : <code>sudo nping --tcp -p 443 --source-ip ADRESSE CIBLE</code> depuis pc-guichet1, avec <code>10.10.99.21</code> puis <code>${P}99::21</code>. <code>sudo tcpdump -n</code> sur web01 dit ce qui est arrivé.</li><li>Enregistre rt-stade01. rt-siege01 est sain.</li></ul>`,
  objectives: [
    { t: 'La billetterie répond en IPv6 et en IPv4 depuis le guichet 1', c: safe((L, A) => A.ok(L, 'pc-guichet1', P + '80::34', 'tcp', 443) && A.ok(L, 'pc-guichet1', '203.0.113.34', 'tcp', 443)) },
    { t: 'Côté guichets, une source IPv4 étrangère au VLAN 40 est jetée', c: safe((L, A) => ['10.10.99.21', '192.0.2.9'].every(s => !A.spoof(L, 'pc-guichet1', s, '203.0.113.34').ok) && A.ok(L, 'pc-guichet1', '203.0.113.34', 'tcp', 443)) },
    { t: 'Côté guichets, une source IPv6 étrangère au VLAN 40 est jetée', c: safe((L, A) => [P + '99::21', '2001:db8:bad::1'].every(s => !A.spoof(L, 'pc-guichet1', s, P + '80::34').ok) && A.ok(L, 'pc-guichet1', P + '80::34', 'tcp', 443)) },
    { t: 'Côté siège, uRPF est strict dans les deux familles et n\'arrête aucune réponse', c: safe((L, A) => { const i = L.D['rt-stade01'].ifs['Gi0/0/0']; return i.rpf4.mode === 'rx' && i.rpf6.mode === 'rx' && !A.spoof(L, 'adm-ql01', '10.40.10.99', '10.40.10.21').ok && !A.spoof(L, 'adm-ql01', P + '40::99', P + '40::21').ok && A.ok(L, 'pc-guichet1', P + '99::21') && A.ok(L, 'pc-guichet1', '10.10.99.21'); }) },
    { t: 'L\'audit rejoué : les deux essais d\'usurpation sont jetés par rt-stade01', c: safe((L, A) => ['10.10.99.21', P + '99::21'].every(s => A.ev(L, 'nping', e => e.d === 'pc-guichet1' && e.src === s && !e.got && e.why === 'urpf'))) },
    { t: 'Preuve et sauvegarde : page reçue en IPv6 depuis le guichet 1, rt-stade01 enregistré, routes inchangées', c: safe((L, A) => A.ev(L, 'tcp', e => e.d === 'pc-guichet1' && e.ok && e.dst === P + '80::34') && A.saved(L, 'rt-stade01') && noStat(L, 'rt-stade01', 2) && tracesOff(L, A, 'rt-stade01')) } ],
  hints: ['La demande IPv6 sort, sa réponse n\'arrive pas. Sur rt-stade01, compare <code>show ip interface g0/0/0</code> et <code>show ipv6 interface g0/0/0</code> : lignes « verify source » et compteurs.',
    '<code>show ipv6 cef 2001:db8:a0:80::34</code> : par quelle route rt-stade01 connaît-il web01 ? Il manque un mot à l\'une des deux familles.',
    'Côté guichets, <code>any allow-default</code> accepte <b>toute</b> source : la route par défaut existe toujours. Quel mode exige que la route de retour reparte par le VLAN 40 ? Et que voit-on en IPv6 sur Gi0/0/1 ?',
    'Gi0/0/0 : <code>ipv6 verify unicast source reachable-via rx allow-default</code>. Gi0/0/1 : <code>ip verify unicast source reachable-via rx</code> et <code>ipv6 verify unicast source reachable-via rx</code>, sans allow-default.'],
  solOrder: ['rt-stade01', 'pc-guichet1', 'web01'],
  solution: { 'rt-stade01': `enable\nshow ip interface GigabitEthernet0/0/0 | include verify|drops\nshow ipv6 interface GigabitEthernet0/0/0 | include verify|drop\nshow ipv6 cef ${P}80::34\nconfigure terminal\ninterface GigabitEthernet0/0/0\nipv6 verify unicast source reachable-via rx allow-default\ninterface GigabitEthernet0/0/1\nip verify unicast source reachable-via rx\nipv6 verify unicast source reachable-via rx\nend\nshow ipv6 traffic | include RPF\nwrite memory`, 'pc-guichet1': `curl -6 -I https://billetterie.aurora-sport.fr/\nsudo nping --tcp -p 443 --source-ip 10.10.99.21 203.0.113.34\nsudo nping --tcp -p 443 --source-ip ${P}99::21 ${P}80::34`, web01: 'sudo tcpdump -n' } },

// ================================================================ 7. First Hop Security sur le commutateur d'accès
{ id: 'enafiltre-7', n: 7, title: 'Qui a changé la passerelle ?', level: 'Avancé', mins: 50, view: 'v6', firstWindow: 'topo',
  routers: { 'sw-acces01': {}, 'pc-lea': {}, 'pc-inconnu': {}, 'imp-hall': {} },
  pos: { 'pc-lea': [110, 55], 'imp-hall': [110, 160], 'pc-stage': [110, 270], 'pc-inconnu': [390, 285], 'sw-acces01': [390, 150], 'rt-siege01': [560, 80], web01: [700, 80] },
  net: { at: '15:10', devs: ['sw-acces01', 'rt-siege01'], names: { 'billetterie.aurora-sport.fr': [null, P + '80::34'] },
    hosts: { 'pc-lea': { v6: 'slaac', dns: P + '80::34' }, 'imp-hall': { v6: P + '10::9100/64', gw6: 'fe80::1', mute: true, svc: ['tcp/9100'], mac: '00c0.ee4b.9100' }, 'pc-stage': { v6: 'slaac', ra: { pfx: 'fd42:bad:cafe:1::', pref: 'high' } }, 'pc-inconnu': { v6: 'slaac', steal: P + '10::9100' }, web01: WEB({ ip: null, gw: null, svc: ['tcp/443', 'udp/53'] }) },
    segs: [{ id: 'V10', kind: 'lan', sw: 'sw-acces01', vlan: 10, port: { 'rt-siege01': 'Gi1/0/1', 'pc-lea': 'Gi1/0/5', 'imp-hall': 'Gi1/0/9', 'pc-stage': 'Gi1/0/14', 'pc-inconnu': 'Gi1/0/17' }, ends: ['rt-siege01:Gi0/0/1', 'pc-lea', 'imp-hall', 'pc-stage', 'pc-inconnu'] }, { id: 'DMZ', ends: ['web01', 'rt-siege01:Te0/0/4'] }],
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}${itf('GigabitEthernet0/0/1', 'Bureaux', null, [P + '10::1/64'])}${itf('TenGigabitEthernet0/0/4', 'DMZ', null, [P + '80::1/64'])}`,
      'sw-acces01': `hostname sw-acces01\n${TZ}ipv6 nd raguard policy ROUTEUR\n device-role router\nipv6 nd raguard policy HOTES\n device-role host\ndevice-tracking logging packet drop\ndevice-tracking logging theft\n${swp(1, 'Vers rt-siege01', 10, ' ipv6 nd raguard attach-policy ROUTEUR\n')}${swp(5, 'Bureau de Lea', 10, ' ipv6 nd raguard attach-policy HOTES\n')}${swp(9, 'Imprimante du hall')}${swp(14, 'Prise murale, salle 2')}${swp(17, 'Prise murale, couloir')}` } },
  brief: `<p>Léa, 15 h 10 : « Plus aucun site. J'ai pourtant une adresse IPv6. J'en ai même <b>deux</b>. » Au même moment, les travaux envoyés à l'<b>imprimante du hall</b> disparaissent.</p><p>RA guard est pourtant configuré sur <b>sw-acces01</b>. En partie.</p>
<ul><li>Port 1 : rt-siege01, seul vrai routeur (<code>fe80::1</code>). Ports 5, 9, 14 et 17 : des machines, jamais des routeurs.</li><li>À mettre en place : RA guard sur les <b>quatre</b> ports de machines ; <code>device-tracking</code> (politique <code>SUIVI</code>) sur ces ports ; sur le port 1, une politique de suivi <b>de confiance</b> ; puis source guard sur les quatre ports, qui tolère les adresses <code>fe80::</code>.</li><li>L'imprimante, <code>${P}10::9100</code>, MAC <code>00c0.ee4b.9100</code>, ne se présente jamais d'elle-même : inscris-la à la main.</li><li>Lis la table de liaisons <b>avant</b> d'activer source guard. Prouve, puis enregistre.</li></ul>`,
  objectives: [
    { t: 'Le poste de Léa n\'a plus qu\'une passerelle, fe80::1, et ouvre la billetterie', c: safe((L, A) => { const g = A.h6(L, 'pc-lea').gw; return g.length === 1 && g[0].from === 'rt-siege01' && A.ok(L, 'pc-lea', P + '80::34', 'tcp', 443); }) },
    { t: 'RA guard protège les quatre ports de machines, et le routeur annonce toujours', c: safe((L, A) => { const s = L.segs.find(x => x.sw); return ['pc-lea', 'imp-hall', 'pc-stage', 'pc-inconnu'].every(n => X.raOk(L, s, { from: n, pfx: [], pref: 'high' }) === 'rag') && X.raOk(L, s, { from: 'rt-siege01', pfx: [], pref: 'medium' }) === true; }) },
    { t: 'La table de liaisons contient le poste de Léa sur Gi1/0/5 et l\'imprimante, statique, sur Gi1/0/9', c: safe((L, A) => A.h6(L, 'pc-lea').a.some(a => (A.bind(L, 'sw-acces01', X.txt(a)) || {}).ifn === 'Gi1/0/5') && (b => b.o === 'S' && b.ifn === 'Gi1/0/9' && b.mac === '00c0.ee4b.9100')(A.bind(L, 'sw-acces01', P + '10::9100'))) },
    { t: 'L\'adresse de l\'imprimante mène à l\'imprimante, plus au couloir', c: safe((L, A) => A.flow(L, 'pc-lea', P + '10::9100', 'tcp', 9100).at === 'imp-hall' && A.ok(L, 'pc-lea', P + '10::9100', 'tcp', 9100) && A.ok(L, 'imp-hall', P + '80::34', 'tcp', 443)) },
    { t: 'Source guard : une source volée ne franchit aucun des quatre ports, une adresse fe80:: passe', c: safe((L, A) => ['pc-lea', 'imp-hall', 'pc-stage', 'pc-inconnu'].every(n => A.spoof(L, n, P + '10::1234', P + '80::34').why === 'sg') && A.ok(L, 'pc-lea', 'fe80::1') && A.ok(L, 'pc-lea', P + '80::34', 'tcp', 443)) },
    { t: 'Le port du routeur est de confiance et n\'est soumis à aucun source guard', c: safe((L, A) => { const s = L.segs.find(x => x.sw), t = X.polOf(L, s, 'rt-siege01', 'dt'), g = X.polOf(L, s, 'rt-siege01', 'sg'); return !!t && t.trust && (!g || g.trust); }) },
    { t: 'Preuves : la billetterie ouverte depuis pc-lea, la table lue, sw-acces01 enregistré', c: safe((L, A) => A.ev(L, 'tcp', e => e.d === 'pc-lea' && e.port === 443 && e.ok) && A.ev(L, 'show', e => e.w === 'dtdb') && A.saved(L, 'sw-acces01')) } ],
  hints: ['Depuis pc-lea, <code>ip -6 route</code> : quelle passerelle est préférée, et avec quelle préférence ? Son adresse <code>fe80::</code> contient presque la MAC du coupable : <code>show mac address-table</code> donne son port.',
    '<code>show device-tracking policies</code> : quels ports n\'ont pas RA guard ? <code>interface range g1/0/5 , …</code> accepte une liste : <code>interface range g1/0/5, g1/0/9, g1/0/14, g1/0/17</code>.',
    'Politiques à créer : <code>device-tracking policy SUIVI</code> (les réglages par défaut suffisent) et <code>device-tracking policy MONTANT</code> avec <code>trusted-port</code>. Puis <code>show device-tracking database</code> : l\'imprimante y est-elle, et sur le bon port ?',
    `<code>device-tracking binding vlan 10 ${P}10::9100 interface g1/0/9 00c0.ee4b.9100</code>. Ensuite <code>ipv6 source-guard policy SOURCES</code>, <code>permit link-local</code>, et <code>ipv6 source-guard attach-policy SOURCES</code> sur les quatre ports.`],
  solOrder: ['sw-acces01', 'imp-hall', 'pc-lea'],
  solution: { 'sw-acces01': `enable\nshow device-tracking policies\nshow mac address-table\nconfigure terminal\ninterface range g1/0/5, g1/0/9, g1/0/14, g1/0/17\nipv6 nd raguard attach-policy HOTES\nexit\ndevice-tracking policy SUIVI\nexit\ndevice-tracking policy MONTANT\ntrusted-port\nexit\ndevice-tracking binding vlan 10 ${P}10::9100 interface g1/0/9 00c0.ee4b.9100\ninterface range g1/0/5, g1/0/9, g1/0/14, g1/0/17\ndevice-tracking attach-policy SUIVI\ninterface g1/0/1\ndevice-tracking attach-policy MONTANT\nend\nshow device-tracking database\nshow device-tracking counters interface g1/0/14\nshow device-tracking messages\nconfigure terminal\nipv6 source-guard policy SOURCES\npermit link-local\nexit\ninterface range g1/0/5, g1/0/9, g1/0/14, g1/0/17\nipv6 source-guard attach-policy SOURCES\nend\nshow ipv6 source-guard policy SOURCES\nshow ipv6 nd raguard policy HOTES\nwrite memory`, 'pc-lea': 'ip -6 route\ncurl -I https://billetterie.aurora-sport.fr/', 'imp-hall': 'ip -6 neigh' } },

// ================================================================ 8. finale : trois équipements, cinq pannes
{ id: 'enafiltre-8', n: 8, title: 'Samedi, 16 h 40', level: 'Avancé', mins: 60, view: 'acl rpf v6 bad', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'sw-acces01': {}, 'pc-guichet1': {}, 'pc-guichet2': {}, 'client-ext': {}, 'pc-inconnu': {} },
  pos: { 'pc-guichet1': [75, 40], 'pc-guichet2': [75, 140], 'pc-inconnu': [75, 260], 'sw-acces01': [240, 140], 'rt-siege01': [430, 140], DMZ: [570, 45], web01: [700, 45], V20: [590, 140], 'srv-caisse': [705, 140], 'rt-oper01': [570, 285], 'client-ext': [705, 285] }, seg: { DMZ: 'DMZ', V20: 'VLAN 20' },
  net: { at: '16:40', day: 4, devs: ['rt-siege01', 'sw-acces01', 'rt-oper01'], names: { 'billetterie.aurora-sport.fr': ['203.0.113.34', P + '80::34'], 'caisse.aurora.local': ['10.10.20.90', P + '20::90'] },
    hosts: { 'pc-guichet1': { ip: '10.10.30.21/24', gw: '10.10.30.1', v6: 'slaac', dns: '10.10.20.90' }, 'pc-guichet2': { ip: '10.10.30.35/24', gw: '10.10.30.1', v6: P + '30::35/64', gw6: 'fe80::1', dns: '10.10.20.90' }, 'pc-inconnu': { ip: '10.10.30.66/24', gw: '10.10.30.1', v6: 'slaac' }, web01: WEB(), 'srv-caisse': { ip: '10.10.20.90/24', gw: '10.10.20.1', v6: P + '20::90/64', gw6: 'fe80::1', svc: ['tcp/8443', 'udp/53', 'udp/123', 'tcp/22'] }, 'client-ext': { ip: '198.51.100.77/24', gw: '198.51.100.1', v6: '2001:db8:e::77/64', gw6: 'fe80::1' } },
    segs: [{ id: 'V30', kind: 'lan', sw: 'sw-acces01', vlan: 30, port: { 'rt-siege01': 'Gi1/0/1', 'pc-guichet1': 'Gi1/0/5', 'pc-guichet2': 'Gi1/0/6', 'pc-inconnu': 'Gi1/0/17' }, ends: ['rt-siege01:Gi0/0/3', 'pc-guichet1', 'pc-guichet2', 'pc-inconnu'] }, { id: 'DMZ', kind: 'lan', ends: ['web01', 'rt-siege01:Te0/0/4'] }, { id: 'V20', kind: 'lan', ends: ['srv-caisse', 'rt-siege01:Gi0/0/2'] }, { id: 'W', ends: ['rt-siege01:Gi0/0/0', 'rt-oper01:Gi0/0/0'] }, { id: 'EXT', ends: ['client-ext', 'rt-oper01:Gi0/0/1'] }],
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}ntp server 10.10.20.90
time-range MATCH
 periodic Sunday 14:00 to 23:00
ip access-list extended GUICHETS-IN
 permit udp 10.10.30.0 0.0.0.255 host 10.10.20.90 eq domain
 permit tcp 10.10.30.0 0.0.0.255 host 10.10.20.90 eq 8443 time-range MATCH
 permit tcp 10.10.30.0 0.0.0.255 host 203.0.113.34 eq 443
 deny ip any any log
ipv6 access-list INTERNET6-IN
 permit icmp any any nd-ns
 permit icmp any any nd-na
 permit icmp any any packet-too-big
 deny tcp any any
 permit tcp any host ${P}80::34 eq 443
 deny ipv6 any any log
${itf('GigabitEthernet0/0/0', 'Internet', '203.0.113.2 ' + M28, ['2001:db8:ff::2/64', 11], ' ip verify unicast source reachable-via rx\n ipv6 traffic-filter INTERNET6-IN in\n ipv6 verify unicast source reachable-via rx allow-default\n')}${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1 ' + M24, [P + '20::1/64'])}${itf('GigabitEthernet0/0/3', 'Guichets', '10.10.30.1 ' + M24, [P + '30::1/64'], ' ip access-group GUICHETS-IN in\n ip verify unicast source reachable-via rx\n ipv6 verify unicast source reachable-via rx\n')}${itf('TenGigabitEthernet0/0/4', 'DMZ', '203.0.113.33 ' + M28, [P + '80::1/64'])}ip route 0.0.0.0 0.0.0.0 203.0.113.1\nipv6 route ::/0 2001:db8:ff::1`,
      'sw-acces01': `hostname sw-acces01\n${TZ}device-tracking policy SUIVI\ndevice-tracking policy MONTANT\n trusted-port\nipv6 nd raguard policy HOTES\n device-role host\nipv6 nd raguard policy ROUTEUR\n device-role router\nipv6 source-guard policy SOURCES\n permit link-local\ndevice-tracking logging packet drop\n${swp(1, 'Vers rt-siege01', 30, ' device-tracking attach-policy MONTANT\n ipv6 nd raguard attach-policy HOTES\n')}${swp(5, 'Guichet 1', 30, ' device-tracking attach-policy SUIVI\n ipv6 nd raguard attach-policy HOTES\n ipv6 source-guard attach-policy SOURCES\n')}${swp(6, 'Guichet 2', 30, ' ipv6 nd raguard attach-policy HOTES\n ipv6 source-guard attach-policy SOURCES\n')}${swp(17, 'Prise murale', 30, ' device-tracking attach-policy SUIVI\n ipv6 nd raguard attach-policy HOTES\n ipv6 source-guard attach-policy SOURCES\n')}`,
      'rt-oper01': `hostname rt-oper01\nipv6 unicast-routing\n${itf('Gi0/0/0', 'Aurora', '203.0.113.1 ' + M28, ['2001:db8:ff::1/64'])}${itf('Gi0/0/1', 'Clients', '198.51.100.1 ' + M24, ['2001:db8:e::1/64'])}ip route 203.0.113.32 ${M28} 203.0.113.2\nipv6 route ${P}80::/64 2001:db8:ff::2\nipv6 route ${P}30::/64 2001:db8:ff::2` },
    bg: [{ from: 'client-ext', dst: '203.0.113.34', pr: 'tcp', dp: 443, n: 900 }, { from: 'client-ext', dst: P + '80::34', pr: 'tcp', dp: 443, n: 700 }, { from: 'pc-guichet1', dst: '10.10.20.90', pr: 'tcp', dp: 8443, n: 60 }, { from: 'pc-guichet1', dst: '10.10.20.90', pr: 'udp', dp: 53, n: 75 }] },
  brief: `<p>Samedi 3 avril, 16 h 40. Le derby commence à 18 h. Karim : « La billetterie ne répond <b>à personne</b> dehors. Aux guichets, plus de caisse. Et au 1, IPv6 a disparu. »</p>
<ul><li><b>Dehors</b> : client-ext doit ouvrir <code>billetterie.aurora-sport.fr</code> en IPv4 <b>et</b> en IPv6. Le siège n'a qu'un opérateur, connu par une route par défaut.</li><li><b>Guichets</b> : les deux joignent <code>caisse.aurora.local</code>, port 8443, le <b>samedi</b> de 14 h à 23 h, et seulement là. Ils ouvrent la billetterie en IPv4 et en IPv6.</li><li><b>Protections</b> : aucune ne disparaît. uRPF strict sur Gi0/0/0 et Gi0/0/3, listes en place, RA guard et source guard sur les ports de machines.</li><li>Dans la file d'attente, quelqu'un a branché son portable (<code>pc-inconnu</code>) : il ne doit usurper aucune adresse.</li></ul><p>Les horloges sont justes. Tout ce que tu vois n'est pas en panne.</p>`,
  objectives: [
    { t: 'client-ext ouvre la billetterie en IPv4', c: safe((L, A) => A.ok(L, 'client-ext', '203.0.113.34', 'tcp', 443)) },
    { t: 'client-ext ouvre la billetterie en IPv6', c: safe((L, A) => A.ok(L, 'client-ext', P + '80::34', 'tcp', 443)) },
    { t: 'Les deux guichets joignent la caisse maintenant, mais ni vendredi soir ni dimanche', c: safe((L, A) => { const t = (h, d) => A.when(L, h, M => ['pc-guichet1', 'pc-guichet2'].map(n => A.ok(M, n, '10.10.20.90', 'tcp', 8443)), d); return t('16:45', 4).every(Boolean) && t('14:05', 4).every(Boolean) && !t('16:45', 5).some(Boolean) && !t('16:45', 3).some(Boolean) && !t('12:00', 4).some(Boolean); }) },
    { t: 'Le guichet 1 a retrouvé fe80::1 pour passerelle, et ouvre la billetterie en IPv6', c: safe((L, A) => (A.h6(L, 'pc-guichet1').gw[0] || {}).from === 'rt-siege01' && A.ok(L, 'pc-guichet1', P + '80::34', 'tcp', 443)) },
    { t: 'Le guichet 2 ouvre la billetterie en IPv6, et figure dans la table de liaisons', c: safe((L, A) => A.ok(L, 'pc-guichet2', P + '80::34', 'tcp', 443) && A.bind(L, 'sw-acces01', P + '30::35').ifn === 'Gi1/0/6') },
    { t: 'uRPF strict et listes toujours en place : une source interne venue d\'Internet est jetée, SSH reste fermé en IPv6', c: safe((L, A) => { const i = L.D['rt-siege01'].ifs; return A.ok(L, 'client-ext', P + '80::34', 'tcp', 443) && ['Gi0/0/0', 'Gi0/0/3'].every(n => i[n].rpf4.mode === 'rx' && i[n].rpf6.mode === 'rx') && !i['Gi0/0/3'].rpf4.def && i['Gi0/0/0'].in6 && i['Gi0/0/3'].in4 && !A.spoof(L, 'client-ext', '10.10.20.5', '203.0.113.34').ok && !A.flow(L, 'client-ext', P + '80::34', 'tcp', 22).ok; }) },
    { t: 'Aux guichets, RA guard et source guard tiennent : pc-inconnu ne peut ni annoncer, ni usurper', c: safe((L, A) => { const s = L.segs.find(x => x.sw); return ['pc-guichet1', 'pc-guichet2', 'pc-inconnu'].every(n => X.raOk(L, s, { from: n, pfx: [], pref: 'high' }) === 'rag' && A.spoof(L, n, P + '30::4242', P + '80::34').why === 'sg') && X.raOk(L, s, { from: 'rt-siege01', pfx: [], pref: 'medium' }) === true; }) },
    { t: 'Preuves : billetterie ouverte depuis client-ext dans les deux familles, caisse jointe au guichet 1, les deux équipements enregistrés', c: safe((L, A) => ['203.0.113.34', P + '80::34'].every(a => A.ev(L, 'tcp', e => e.d === 'client-ext' && e.dst === a && e.ok)) && A.ev(L, 'tcp', e => e.d === 'pc-guichet1' && e.port === 8443 && e.ok) && A.saved(L, 'rt-siege01', 'sw-acces01') && tracesOff(L, A, 'rt-siege01', 'sw-acces01')) } ],
  hints: ['Découpe : quatre plaintes, deux familles d\'adresses. Note ce qui <b>marche encore</b> : <code>curl -4</code> et <code>curl -6</code> depuis chaque machine. Chaque combinaison en panne a sa cause.',
    'rt-siege01 : <code>show ip interface g0/0/0 | include verify|drops</code> (sources d\'Internet et route par défaut), <code>show ipv6 access-list</code> (quelle ligne compte ?), <code>show time-range</code> (quel jour sommes-nous ?).',
    'sw-acces01 : <code>show device-tracking policies</code>. Le port du <b>routeur</b> porte-t-il la bonne politique RA guard ? Le port 6 a source guard : sur quelle table s\'appuie-t-il, et qui la remplit ?',
    'rt-siege01 : <code>allow-default</code> sur Gi0/0/0 ; dans INTERNET6-IN, <code>no sequence 40</code> ; dans MATCH, <code>periodic Saturday 14:00 to 23:00</code> à la place de Sunday. sw-acces01 : ROUTEUR sur g1/0/1, <code>device-tracking attach-policy SUIVI</code> sur g1/0/6.'],
  solOrder: ['rt-siege01', 'sw-acces01', 'client-ext', 'pc-guichet1', 'pc-guichet2'],
  solution: { 'client-ext': 'curl -4 -I https://billetterie.aurora-sport.fr/\ncurl -6 -I https://billetterie.aurora-sport.fr/', 'rt-siege01': 'enable\nshow ip interface GigabitEthernet0/0/0 | include verify|drops\nshow ipv6 access-list INTERNET6-IN\nshow time-range\nshow clock\nconfigure terminal\ninterface GigabitEthernet0/0/0\nip verify unicast source reachable-via rx allow-default\nipv6 access-list INTERNET6-IN\nno sequence 40\ntime-range MATCH\nno periodic Sunday 14:00 to 23:00\nperiodic Saturday 14:00 to 23:00\nend\nshow time-range\nwrite memory', 'sw-acces01': 'enable\nshow device-tracking policies\nshow device-tracking database\nshow device-tracking counters interface g1/0/1\nconfigure terminal\ninterface g1/0/1\nipv6 nd raguard attach-policy ROUTEUR\ninterface g1/0/6\ndevice-tracking attach-policy SUIVI\nend\nshow device-tracking database vlanid 30\nwrite memory', 'pc-guichet1': 'nc -zv caisse.aurora.local 8443\ncurl -6 -I https://billetterie.aurora-sport.fr/', 'pc-guichet2': 'curl -6 -I https://billetterie.aurora-sport.fr/' } },
];
G.LABS = LABS;
X.LABS = LABS; Object.assign(X.LAB = {}, { M24, M28, M30, M32, P, itf, head, TZ, swp, WEB, S20 });
})(typeof window !== 'undefined' ? window : globalThis);

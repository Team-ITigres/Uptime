/* Uptime — cours IPv6 : les 8 missions. Chaque mission se résout entièrement au terminal (IOS-XE et Debian) :
   les objectifs lisent l'état du réseau simulé (adresses, annonces RA, baux, tables de routage, ACL, sockets),
   jamais la frappe. Les événements L.ev ne servent qu'aux actions d'observation (ping, dig, rdisc6, curl). */
(function (G) {
'use strict';
const V = G.V6;

// ================================================================ configurations de départ
const FAI = `hostname fai
ipv6 unicast-routing
interface Gi0/0/0
 description Collecte Aurora (client 4471)
 ipv6 address 2001:db8:ffff:1::1/64
interface Loopback0
 ipv6 address 2001:db8:ffff::1/128
 ipv6 address 2001:db8:ffff::80/128
ipv6 route 2001:db8:a0::/48 2001:db8:ffff:1::2`;
// rt-siege tel qu'il est après les missions 1 à 3 (utilisateurs, serveurs, transit, DNS par DHCPv6 sans état)
const SIEGE = `hostname rt-siege
ipv6 unicast-routing
ipv6 dhcp pool AURORA-INFO
 dns-server 2001:db8:a0:20::53
 domain-name aurora.local
interface Gi0/0/0
 description Lien operateur - fibre 1 Gbit/s
 ip address 198.51.100.2 255.255.255.248
 ipv6 address 2001:db8:ffff:1::2/64
interface Gi0/0/1
 description VLAN 10 utilisateurs
 ipv6 address fe80::1 link-local
 ipv6 address 2001:db8:a0:10::1/64
 ipv6 nd prefix 2001:db8:a0:10::/64 86400 14400
 ipv6 nd other-config-flag
 ipv6 dhcp server AURORA-INFO
interface Gi0/0/2
 description VLAN 20 serveurs
 ipv6 address fe80::1 link-local
 ipv6 address 2001:db8:a0:20::1/64
interface Gi0/0/3
 shutdown
interface Gi0/0/4
 description Transit vers rt-stade
 ipv6 address 2001:db8:a0:fff0::2/127
interface Gi0/0/5
 shutdown
interface Loopback0
 ipv6 address 2001:db8:a0:ffff::1/128
ipv6 route ::/0 2001:db8:ffff:1::1`;
const STADE = `hostname rt-stade
ipv6 unicast-routing
interface Gi0/0/0
 description Transit vers rt-siege
 ipv6 address 2001:db8:a0:fff0::3/127
interface Gi0/0/1
 description VLAN 40 billetterie et controle d'acces
 ipv6 address fe80::1 link-local
 ipv6 address 2001:db8:a0:40::1/64
interface Gi0/0/2
 shutdown
interface Gi0/0/3
 shutdown
interface Loopback0
 ipv6 address 2001:db8:a0:ffff::2/128`;

// ================================================================ hôtes Debian
const net = (lines) => '[Match]\nName=ens18\n\n[Network]\n' + lines.join('\n') + '\n';
const STATIC = (a) => net([`Address=${a}/64`, 'Gateway=fe80::1', 'DNS=2001:db8:a0:20::53', 'Domains=aurora.local', 'IPv6AcceptRA=no']);
const UNBOUND_MAIN = `# Unbound configuration file for Debian.
#
# See the unbound.conf(5) man page.
#
# See /usr/share/doc/unbound/examples/unbound.conf for a commented
# reference config file.
#
# The following line includes additional configuration files from the
# /etc/unbound/unbound.conf.d directory.
include-toplevel: "/etc/unbound/unbound.conf.d/*.conf"
`;
const UNBOUND_AURORA = `# Résolveur interne d'Aurora — géré par l'équipe infra (Quentin)
server:
    interface: ::0
    interface: 0.0.0.0
    access-control: 127.0.0.0/8 allow
    access-control: ::1/128 allow
    access-control: 10.10.0.0/16 allow
    access-control: 2001:db8:a0::/48 allow
    local-zone: "aurora.local." static
    local-data: "web01.aurora.local. 3600 IN AAAA 2001:db8:a0:20::80"
    local-data: "web01.aurora.local. 3600 IN A 10.10.20.80"
    local-data: "srv-dns01.aurora.local. 3600 IN AAAA 2001:db8:a0:20::53"
    local-data: "srv-dhcp01.aurora.local. 3600 IN AAAA 2001:db8:a0:20::547"
    local-data: "rt-siege.aurora.local. 3600 IN AAAA 2001:db8:a0:ffff::1"
    local-data: "rt-stade.aurora.local. 3600 IN AAAA 2001:db8:a0:ffff::2"
    # vue interne de la billetterie publique (split-horizon)
    local-data: "billetterie.aurora-sport.fr. 300 IN AAAA 2001:db8:a0:20::80"
`;
const DNS01 = { files: { [V.NETFILE]: net(['Address=2001:db8:a0:20::53/64', 'Gateway=fe80::1', 'DNS=::1', 'Domains=aurora.local', 'IPv6AcceptRA=no']), '/etc/unbound/unbound.conf': UNBOUND_MAIN, '/etc/unbound/unbound.conf.d/aurora.conf': UNBOUND_AURORA, '/etc/unbound/unbound.conf.d/remote-control.conf': 'remote-control:\n  control-enable: yes\n  # by default the control interface is is 127.0.0.1 and ::1 and port 8953\n  # it is possible to use a unix socket too\n  control-interface: /run/unbound.ctl\n' }, svc: { unbound: true } };
const nginxSite = (v6) => `# Billetterie en ligne — déployé par Ondalis le 3 novembre 2026
server {
    listen 80;
    ${v6 ? '' : '#'}listen [::]:80;
    server_name billetterie.aurora-sport.fr;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    ${v6 ? '' : '#'}listen [::]:443 ssl;
    http2 on;
    server_name billetterie.aurora-sport.fr;

    ssl_certificate     /etc/ssl/aurora/billetterie.fullchain.pem;
    ssl_certificate_key /etc/ssl/aurora/billetterie.key;

    root /var/www/billetterie;
    index index.html;
}
`;
const WEB01 = (v6 = true, file = STATIC('2001:db8:a0:20::80')) => ({
  files: { [V.NETFILE]: file, '/etc/nginx/nginx.conf': 'user www-data;\nworker_processes auto;\npid /run/nginx.pid;\nerror_log /var/log/nginx/error.log;\ninclude /etc/nginx/modules-enabled/*.conf;\n\nevents {\n\tworker_connections 768;\n}\n\nhttp {\n\tsendfile on;\n\ttcp_nopush on;\n\ttypes_hash_max_size 2048;\n\tinclude /etc/nginx/mime.types;\n\tdefault_type application/octet-stream;\n\tssl_protocols TLSv1.2 TLSv1.3;\n\taccess_log /var/log/nginx/access.log;\n\tinclude /etc/nginx/conf.d/*.conf;\n\tinclude /etc/nginx/sites-enabled/*;\n}\n', '/etc/nginx/sites-available/billetterie': nginxSite(v6), '/var/www/billetterie/index.html': '<!doctype html>\n<title>Billetterie Aurora Sport</title>\n' },
  links: { '/etc/nginx/sites-enabled/billetterie': '/etc/nginx/sites-available/billetterie' },
  svc: { nginx: true },
});
const KEA = (sub) => `// Kea DHCPv6 — serveur central d'Aurora (srv-dhcp01)
// Les bornes du stade arrivent par le relais de rt-stade.
{
"Dhcp6": {
    "interfaces-config": {
        "interfaces": [ "ens18/2001:db8:a0:20::547" ]
    },
    "lease-database": {
        "type": "memfile",
        "persist": true,
        "name": "/var/lib/kea/kea-leases6.csv",
        "lfc-interval": 3600
    },
    "renew-timer": 21600,
    "rebind-timer": 34560,
    "preferred-lifetime": 43200,
    "valid-lifetime": 86400,
    "option-data": [
        { "name": "dns-servers", "data": "2001:db8:a0:20::53" },
        { "name": "domain-search", "data": "aurora.local" }
    ],
    "subnet6": [
        {
            "id": 40,
            "subnet": "2001:db8:a0:${sub}::/64",
            "pools": [ { "pool": "2001:db8:a0:${sub}::1000 - 2001:db8:a0:${sub}::1fff" } ],
            "comment": "Billetterie du stade - VLAN 40 - bornes de controle d'acces"
        }
    ],
    "loggers": [
        {
            "name": "kea-dhcp6",
            "output-options": [ { "output": "syslog" } ],
            "severity": "INFO"
        }
    ]
}
}
`;
const RADVD_ROGUE = `# Partage de connexion pour la VM de test (stagiaire)
interface ens18
{
    AdvSendAdvert on;
    AdvDefaultPreference high;
    prefix fd42:ab:cd:1::/64
    {
        AdvOnLink on;
        AdvAutonomous on;
    };
};
`;
const STAGIAIRE = { files: { [V.NETFILE]: net(['Address=fd42:ab:cd:1::1/64', 'IPv6AcceptRA=no']), '/etc/radvd.conf': RADVD_ROGUE, '/etc/sysctl.d/90-partage.conf': '# activé pour le partage de connexion de la VM\nnet.ipv6.conf.all.forwarding=1\n' }, svc: { radvd: true }, sysctl: { 'net.ipv6.conf.all.forwarding': '1', 'net.ipv6.conf.default.forwarding': '1', 'net.ipv6.conf.ens18.forwarding': '1' } };

const evPing = (L, a, f) => a.ev(L, 'ping', e => e.ok && f(e));
const ALLPORTS = Array.from({ length: 23 }, (_, i) => 'Gi1/0/' + (i + 2));

G.LABS = [
// =================================================================== 1
{
  id: 'ipv6-1', n: 1, title: 'Réveiller IPv6 au siège', level: 'Fondation', mins: 15,
  brief: `<p>Lundi matin, Karim a tranché : <b>Aurora passe en double pile</b>. L'opérateur a attribué le préfixe <code>2001:db8:a0::/48</code> ; le VLAN 10 des utilisateurs recevra le <code>/64</code> numéro <code>10</code>.</p>
<p>Sur <b>rt-siege</b>, l'interface <code>Gi0/0/1</code> est éteinte et le routeur ne route pas encore IPv6. Active le routage, donne à l'interface l'adresse <code>2001:db8:a0:10::1/64</code> et une adresse lien-local lisible <code>fe80::1</code>. Vérifie ensuite depuis <b>adm-ql01</b>, le poste de Quentin, que l'autoconfiguration SLAAC a fonctionné.</p>`,
  routers: { 'rt-siege': {}, 'adm-ql01': {} },
  firstWindow: 't:rt-siege',
  net: { devs: ['rt-siege', 'adm-ql01'], ios: { 'rt-siege': 'hostname rt-siege\ninterface Gi0/0/1\n description VLAN 10 utilisateurs\n shutdown' } },
  segs: { v10: [380, 160] }, pos: { 'rt-siege': [150, 160], 'adm-ql01': [610, 160] },
  objectives: [
    { t: 'rt-siege route IPv6 (ipv6 unicast-routing)', c: (L, a) => a.v6r(L, 'rt-siege') },
    { t: 'Gi0/0/1 est active avec l\'adresse 2001:db8:a0:10::1/64', c: (L, a) => a.up(L, 'rt-siege', 'Gi0/0/1') && a.hasAddr(L, 'rt-siege', 'Gi0/0/1', '2001:db8:a0:10::1/64') },
    { t: 'L\'adresse lien-local de Gi0/0/1 est fe80::1', c: (L, a) => a.ll(L, 'rt-siege', 'Gi0/0/1') === 'fe80::1' },
    { t: 'adm-ql01 s\'est donné une adresse SLAAC dans 2001:db8:a0:10::/64', c: (L, a) => a.hasIn(L, 'adm-ql01', '2001:db8:a0:10::/64', 'slaac') },
    { t: 'adm-ql01 a une route par défaut via fe80::1', c: (L, a) => a.defs(L, 'adm-ql01').includes('fe80::1') },
    { t: 'adm-ql01 joint 2001:db8:a0:10::1 (vérifie avec ping)', c: (L, a) => a.ping(L, 'adm-ql01', '2001:db8:a0:10::1') && evPing(L, a, e => e.d === 'adm-ql01' && e.dst === '2001:db8:a0:10::1') },
  ],
  hints: [
    'Sur rt-siege : <code>enable</code>, <code>configure terminal</code>. Sans <code>ipv6 unicast-routing</code>, un routeur IOS se comporte comme un hôte : il n\'émet aucune annonce RA.',
    'Sous <code>interface g0/0/1</code> : <code>ipv6 address 2001:db8:a0:10::1/64</code>, puis <code>ipv6 address fe80::1 link-local</code>. N\'oublie pas que l\'interface est en <code>shutdown</code>.',
    'Vérifie avec <code>show ipv6 interface brief</code> puis <code>show ipv6 interface g0/0/1</code> (ligne « Hosts use stateless autoconfig »).',
    'Sur adm-ql01 : <code>ip -6 addr show dev ens18</code>, <code>ip -6 route</code>, puis <code>ping -c 3 2001:db8:a0:10::1</code>. Une lien-local existe sur chaque lien : pour la pinguer, précise l\'interface avec <code>%</code>, par exemple <code>ping -c 2 fe80::1%ens18</code>.',
  ],
  solution: {
    'rt-siege': 'enable\nconfigure terminal\nipv6 unicast-routing\ninterface g0/0/1\n ipv6 address 2001:db8:a0:10::1/64\n ipv6 address fe80::1 link-local\n no shutdown\nend\nshow ipv6 interface brief',
    'adm-ql01': 'ip -6 addr show dev ens18\nip -6 route\nping -c 3 2001:db8:a0:10::1\nping -c 2 fe80::1%ens18',
  },
  solOrder: ['rt-siege', 'adm-ql01'],
},
// =================================================================== 2
{
  id: 'ipv6-2', n: 2, title: 'Serveurs, loopback et lien de transit', level: 'Fondation', mins: 25,
  brief: `<p>Le VLAN 10 est en ligne. Au tour du cœur du plan d'adressage :</p>
<ul><li>VLAN 20 des serveurs sur <code>Gi0/0/2</code> : <code>2001:db8:a0:20::1/64</code>, lien-local <code>fe80::1</code> ;</li>
<li>loopback de gestion <code>2001:db8:a0:ffff::1/128</code> ;</li>
<li>lien vers le stade sur <code>Gi0/0/4</code> en <code>/127</code> (RFC 6164) : <code>2001:db8:a0:fff0::2/127</code> côté siège, <code>::3</code> côté stade (déjà posé par Ondalis).</li></ul>
<p>Un serveur ne doit pas dépendre de SLAAC : <b>web01</b> reçoit l'adresse statique <code>2001:db8:a0:20::80/64</code> par systemd-networkd, sans accepter les RA. Enfin, pose les routes statiques entre le siège et le stade et prouve que web01 joint la borne <b>kiosk01</b> (VLAN 40).</p>`,
  routers: { 'rt-siege': {}, 'rt-stade': {}, 'web01': {} },
  firstWindow: 't:rt-siege',
  net: { devs: ['rt-siege', 'rt-stade', 'web01', 'kiosk01'],
    ios: { 'rt-siege': 'hostname rt-siege\nipv6 unicast-routing\ninterface Gi0/0/1\n description VLAN 10 utilisateurs\n ipv6 address fe80::1 link-local\n ipv6 address 2001:db8:a0:10::1/64\ninterface Gi0/0/2\n shutdown\ninterface Gi0/0/3\n shutdown\ninterface Gi0/0/4\n shutdown\ninterface Gi0/0/5\n shutdown', 'rt-stade': STADE },
    hosts: { web01: WEB01(true, net(['IPv6AcceptRA=yes'])) } },
  segs: { v20: [200, 165], v40: [560, 165] }, p2p: [['rt-siege:Gi0/0/4', 'rt-stade:Gi0/0/0']],
  pos: { 'rt-siege': [200, 70], 'rt-stade': [560, 70], 'web01': [200, 235], 'kiosk01': [560, 235] },
  objectives: [
    { t: 'Gi0/0/2 : 2001:db8:a0:20::1/64 et lien-local fe80::1', c: (L, a) => a.up(L, 'rt-siege', 'Gi0/0/2') && a.hasAddr(L, 'rt-siege', 'Gi0/0/2', '2001:db8:a0:20::1/64') && a.ll(L, 'rt-siege', 'Gi0/0/2') === 'fe80::1' },
    { t: 'Loopback0 de rt-siege : 2001:db8:a0:ffff::1/128', c: (L, a) => a.hasAddr(L, 'rt-siege', 'Lo0', '2001:db8:a0:ffff::1/128') },
    { t: 'Transit /127 actif : rt-siege (::2) joint rt-stade (::3)', c: (L, a) => a.hasAddr(L, 'rt-siege', 'Gi0/0/4', '2001:db8:a0:fff0::2/127') && a.ping(L, 'rt-siege', '2001:db8:a0:fff0::3') },
    { t: 'web01 porte 2001:db8:a0:20::80/64 en statique, sans aucune adresse SLAAC', c: (L, a) => a.hasIn(L, 'web01', '2001:db8:a0:20::80/128', 'static') && !a.hasIn(L, 'web01', '::/0', 'slaac') },
    { t: 'web01 a une passerelle statique fe80::1 (pas apprise par RA)', c: (L, a) => { const H = L.c.H.web01; return !!H && H.routes.some(r => r.l === 0 && r.proto === 'static' && a.f6(r.via) === 'fe80::1') && !H.routes.some(r => r.proto === 'ra' && r.l === 0); } },
    { t: 'Routes statiques : ::/0 sur rt-stade vers le siège, 2001:db8:a0:40::/64 sur rt-siege vers le stade', c: (L, a) => (a.route(L, 'rt-stade', '::/0') || {}).code === 'S' && (a.route(L, 'rt-siege', '2001:db8:a0:40::/64') || {}).code === 'S' },
    { t: 'web01 joint kiosk01 dans le VLAN 40 (vérifie avec ping)', c: (L, a) => { const k = (a.haddrs(L, 'kiosk01').find(x => x.scope === 'global') || {}).a; return !!k && a.ping(L, 'web01', k) && evPing(L, a, e => e.d === 'web01' && e.dst === k); } },
  ],
  hints: [
    'Sous <code>interface loopback0</code> : <code>ipv6 address 2001:db8:a0:ffff::1/128</code>. Sur un lien point à point, un <code>/127</code> n\'a que deux adresses : <code>::2</code> et <code>::3</code>.',
    'Une route vers un lien-local exige l\'interface : <code>ipv6 route ::/0 fe80::1</code> est refusé. Avec l\'adresse globale du voisin, la route est récursive : <code>ipv6 route ::/0 2001:db8:a0:fff0::2</code>.',
    'Sur web01, réécris le fichier avec <code>sudo tee /etc/systemd/network/10-ens18.network &lt;&lt;\'EOF\'</code> : sections <code>[Match]</code> (<code>Name=ens18</code>) et <code>[Network]</code> (<code>Address=</code>, <code>Gateway=fe80::1</code>, <code>IPv6AcceptRA=no</code>), puis <code>sudo networkctl reload</code>.',
    'L\'adresse de kiosk01 est dérivée de sa MAC <code>bc:24:11:40:00:10</code> en EUI-64 : <code>2001:db8:a0:40:be24:11ff:fe40:10</code>. Teste avec <code>ping -c 3</code> depuis web01.',
  ],
  solution: {
    'rt-siege': 'enable\nconfigure terminal\ninterface g0/0/2\n description VLAN 20 serveurs\n ipv6 address fe80::1 link-local\n ipv6 address 2001:db8:a0:20::1/64\n no shutdown\ninterface loopback0\n ipv6 address 2001:db8:a0:ffff::1/128\ninterface g0/0/4\n description Transit vers rt-stade\n ipv6 address 2001:db8:a0:fff0::2/127\n no shutdown\nexit\nipv6 route 2001:db8:a0:40::/64 2001:db8:a0:fff0::3\nend\nping 2001:db8:a0:fff0::3\nshow ipv6 route static',
    'rt-stade': 'enable\nconfigure terminal\nipv6 route ::/0 2001:db8:a0:fff0::2\nend\nshow ipv6 route',
    'web01': "sudo tee /etc/systemd/network/10-ens18.network <<'EOF'\n[Match]\nName=ens18\n\n[Network]\nAddress=2001:db8:a0:20::80/64\nGateway=fe80::1\nIPv6AcceptRA=no\nEOF\nsudo networkctl reload\nip -6 addr show dev ens18\nip -6 route\nping -c 3 2001:db8:a0:40:be24:11ff:fe40:10",
  },
  solOrder: ['rt-siege', 'rt-stade', 'web01'],
},
// =================================================================== 3
{
  id: 'ipv6-3', n: 3, title: 'Les postes veulent un DNS', level: 'Intermédiaire', mins: 20,
  brief: `<p>Léa, au Service Desk, remonte un ticket : « Les postes ont une adresse IPv6 mais <code>web01.aurora.local</code> ne répond pas par son nom. » SLAAC donne une adresse et une passerelle, <b>pas de serveur DNS</b> (IOS ne publie pas l'option RDNSS dans cette configuration).</p>
<p>Mets en place du <b>DHCPv6 sans état</b> sur <code>Gi0/0/1</code> de rt-siege : un pool qui ne distribue que le DNS <code>2001:db8:a0:20::53</code> et le domaine <code>aurora.local</code>, annoncé par le drapeau <b>O</b>. Profites-en pour raccourcir la durée de vie du préfixe annoncé (valide 86 400 s, préférée 14 400 s) : un futur renumérotage sera moins douloureux.</p>`,
  routers: { 'rt-siege': {}, 'adm-ql01': {} },
  firstWindow: 't:rt-siege',
  net: { devs: ['rt-siege', 'adm-ql01', 'web01', 'srv-dns01', 'fai'],
    ios: { 'rt-siege': SIEGE.replace(/ipv6 dhcp pool AURORA-INFO\n dns-server 2001:db8:a0:20::53\n domain-name aurora.local\n/, '').replace(/ ipv6 nd prefix 2001:db8:a0:10::\/64 86400 14400\n ipv6 nd other-config-flag\n ipv6 dhcp server AURORA-INFO\n/, ''), fai: FAI },
    hosts: { web01: WEB01(), 'srv-dns01': DNS01 } },
  segs: { v10: [150, 205], v20: [560, 205], wan: [380, 40] },
  pos: { 'rt-siege': [380, 130], 'adm-ql01': [150, 250], 'web01': [470, 250], 'srv-dns01': [650, 250], 'fai': [600, 40] },
  objectives: [
    { t: 'Pool DHCPv6 sans état (DNS 2001:db8:a0:20::53, domaine aurora.local, aucune adresse) servi sur Gi0/0/1', c: (L, a) => { const d = a.D(L, 'rt-siege'), n = d.ifs['Gi0/0/1'].dhcp.srv, p = n && d.pools[n]; return !!p && p.dns.includes('2001:db8:a0:20::53') && p.dom === 'aurora.local' && !p.addr; } },
    { t: 'Les RA de Gi0/0/1 portent O = 1 et M = 0', c: (L, a) => { const r = a.ra(L, 'v10', 'rt-siege'); return !!r && r.O && !r.M; } },
    { t: 'Le préfixe 2001:db8:a0:10::/64 est annoncé avec 86 400 s / 14 400 s', c: (L, a) => { const p = a.raPfx(L, 'v10', 'rt-siege', '2001:db8:a0:10::/64'); return !!p && p.valid === 86400 && p.pref === 14400 && p.A; } },
    { t: 'adm-ql01 reçoit par DHCPv6 le DNS 2001:db8:a0:20::53 et le domaine aurora.local', c: (L, a) => { const x = a.dns(L, 'adm-ql01'), l = a.lease(L, 'adm-ql01'); return !!l && l.kind === 'ios' && x.servers.includes('2001:db8:a0:20::53') && x.dom.includes('aurora.local'); } },
    { t: 'Diagnostic : rdisc6 sur adm-ql01 montre le drapeau O', c: (L, a) => a.ev(L, 'rdisc6', e => e.d === 'adm-ql01' && (e.flags || []).some(f => f.O)) },
    { t: 'adm-ql01 joint web01 par son nom court (domaine de recherche)', c: (L, a) => evPing(L, a, e => e.d === 'adm-ql01' && e.name === 'web01.aurora.local') && a.ping(L, 'adm-ql01', '2001:db8:a0:20::80') },
  ],
  hints: [
    'Diagnostic d\'abord : sur adm-ql01, <code>resolvectl status ens18</code> ne montre aucun serveur DNS et <code>rdisc6 ens18</code> affiche « Stateful other conf. : No ».',
    'Le pool se crée en mode global : <code>ipv6 dhcp pool AURORA-INFO</code>, puis <code>dns-server …</code> et <code>domain-name …</code>. Sans <code>address prefix</code>, il est « sans état ».',
    'Sous <code>interface g0/0/1</code> : <code>ipv6 dhcp server AURORA-INFO</code> et <code>ipv6 nd other-config-flag</code>. Durées de vie : <code>ipv6 nd prefix 2001:db8:a0:10::/64 86400 14400</code>.',
    'systemd-networkd lance une requête Information-Request dès qu\'il voit O = 1. Vérifie avec <code>resolvectl status ens18</code>, puis <code>ping -c 2 web01</code>.',
  ],
  solution: {
    'rt-siege': 'enable\nconfigure terminal\nipv6 dhcp pool AURORA-INFO\n dns-server 2001:db8:a0:20::53\n domain-name aurora.local\nexit\ninterface g0/0/1\n ipv6 dhcp server AURORA-INFO\n ipv6 nd other-config-flag\n ipv6 nd prefix 2001:db8:a0:10::/64 86400 14400\nend\nshow ipv6 dhcp pool\nshow ipv6 interface g0/0/1',
    'adm-ql01': 'rdisc6 ens18\nresolvectl status ens18\ndig AAAA web01.aurora.local +short\nping -c 2 web01',
  },
  solOrder: ['rt-siege', 'adm-ql01'],
},
// =================================================================== 4
{
  id: 'ipv6-4', n: 4, title: 'Billetterie : DHCPv6 avec état et relais', level: 'Intermédiaire', mins: 30,
  brief: `<p>Pour le contrôle d'accès du stade, le délégué à la protection des données et l'auditeur veulent pouvoir dire <b>quelle borne avait quelle adresse, et quand</b>. Décision : le VLAN 40 passe en <b>DHCPv6 avec état</b>, servi par le Kea central <b>srv-dhcp01</b> (<code>2001:db8:a0:20::547</code>), à travers un relais sur <b>rt-stade</b>.</p>
<p>Ondalis a livré la configuration de Kea, mais le service n'a jamais démarré. Côté routeur, les bornes doivent recevoir <b>M = 1</b> et le préfixe sans autoconfiguration (A = 0). Enfin, la borne <b>kiosk01</b> garde son ancienne adresse SLAAC tant qu'on ne lui demande pas de tout reprendre à zéro.</p>`,
  routers: { 'srv-dhcp01': {}, 'rt-stade': {}, 'kiosk01': {} },
  firstWindow: 't:srv-dhcp01',
  net: { devs: ['rt-siege', 'rt-stade', 'srv-dhcp01', 'kiosk01'],
    ios: { 'rt-siege': SIEGE + '\nipv6 route 2001:db8:a0:40::/64 2001:db8:a0:fff0::3', 'rt-stade': STADE + '\nipv6 route ::/0 2001:db8:a0:fff0::2' },
    hosts: { 'srv-dhcp01': { files: { [V.NETFILE]: STATIC('2001:db8:a0:20::547'), '/etc/kea/kea-dhcp6.conf': KEA('41') }, svc: { 'kea-dhcp6-server': false } } } },
  segs: { v20: [200, 165], v40: [560, 165] }, p2p: [['rt-siege:Gi0/0/4', 'rt-stade:Gi0/0/0']],
  pos: { 'rt-siege': [200, 70], 'rt-stade': [560, 70], 'srv-dhcp01': [200, 235], 'kiosk01': [560, 235] },
  objectives: [
    { t: 'kea-dhcp6-server est actif et activé au démarrage sur srv-dhcp01', c: (L, a) => { const s = a.svc(L, 'srv-dhcp01', 'kea-dhcp6-server'); return !!s && s.active === 'active' && s.enabled; } },
    { t: 'Le sous-réseau chargé par Kea couvre bien 2001:db8:a0:40::/64', c: (L, a) => { const d = a.D(L, 'srv-dhcp01'); return !!d.kea && d.kea.subs.some(s => s.n === '2001:db8:a0:40::' && s.l === 64); } },
    { t: 'Gi0/0/1 de rt-stade relaie vers 2001:db8:a0:20::547', c: (L, a) => a.D(L, 'rt-stade').ifs['Gi0/0/1'].dhcp.relay.some(r => r.a === '2001:db8:a0:20::547') },
    { t: 'RA du VLAN 40 : M = 1 et préfixe 2001:db8:a0:40::/64 annoncé avec A = 0', c: (L, a) => { const r = a.ra(L, 'v40', 'rt-stade'), p = a.raPfx(L, 'v40', 'rt-stade', '2001:db8:a0:40::/64'); return !!r && r.M && !!p && !p.A; } },
    { t: 'kiosk01 a un bail Kea dans la plage 2001:db8:a0:40::1000 – ::1fff', c: (L, a) => { const l = a.lease(L, 'kiosk01'); if (!l || l.kind !== 'kea' || !l.addr) return false; const n = a.p6(l.addr); return n >= a.p6('2001:db8:a0:40::1000') && n <= a.p6('2001:db8:a0:40::1fff'); } },
    { t: 'kiosk01 n\'a plus aucune adresse SLAAC', c: (L, a) => !a.hasIn(L, 'kiosk01', '::/0', 'slaac') && a.hasIn(L, 'kiosk01', '2001:db8:a0:40::/64', 'dhcp6') },
    { t: 'kiosk01 joint srv-dhcp01 depuis son adresse DHCPv6', c: (L, a) => { const l = a.lease(L, 'kiosk01'); return !!l && !!l.addr && evPing(L, a, e => e.d === 'kiosk01' && e.dst === '2001:db8:a0:20::547' && e.src === l.addr); } },
  ],
  hints: [
    'Sur srv-dhcp01 : <code>sudo kea-dhcp6 -t /etc/kea/kea-dhcp6.conf</code> valide la syntaxe… mais lis bien le sous-réseau déclaré et compare-le au plan d\'adressage (<code>cat ~/notes.txt</code>).',
    'Une substitution globale corrige sous-réseau et plage : <code>sudo sed -i \'s/2001:db8:a0:41::/2001:db8:a0:40::/g\' /etc/kea/kea-dhcp6.conf</code>, puis <code>sudo systemctl enable --now kea-dhcp6-server</code>.',
    'Sur rt-stade, sous <code>interface g0/0/1</code> : <code>ipv6 nd managed-config-flag</code>, <code>ipv6 nd prefix 2001:db8:a0:40::/64 no-autoconfig</code> et <code>ipv6 dhcp relay destination 2001:db8:a0:20::547</code>.',
    'A = 0 n\'efface pas une adresse SLAAC déjà acquise (RFC 4862) : sur kiosk01, <code>sudo networkctl reconfigure ens18</code>, puis <code>ip -6 addr</code> et <code>ping -c 2 2001:db8:a0:20::547</code>.',
  ],
  solution: {
    'srv-dhcp01': "sudo systemctl status kea-dhcp6-server\nsudo kea-dhcp6 -t /etc/kea/kea-dhcp6.conf\ngrep -n subnet /etc/kea/kea-dhcp6.conf\nsudo sed -i 's/2001:db8:a0:41::/2001:db8:a0:40::/g' /etc/kea/kea-dhcp6.conf\nsudo kea-dhcp6 -t /etc/kea/kea-dhcp6.conf\nsudo systemctl enable --now kea-dhcp6-server\nsudo ss -6 -ulnp",
    'rt-stade': 'enable\nconfigure terminal\ninterface g0/0/1\n ipv6 nd managed-config-flag\n ipv6 nd prefix 2001:db8:a0:40::/64 no-autoconfig\n ipv6 dhcp relay destination 2001:db8:a0:20::547\nend\nshow ipv6 dhcp interface',
    'kiosk01': 'ip -6 addr show dev ens18\nsudo networkctl reconfigure ens18\nip -6 addr show dev ens18\nping -c 2 2001:db8:a0:20::547',
  },
  solOrder: ['srv-dhcp01', 'rt-stade', 'kiosk01'],
},
// =================================================================== 5
{
  id: 'ipv6-5', n: 5, title: 'OSPFv3 entre le siège, le stade et la boutique', level: 'Intermédiaire', mins: 30,
  brief: `<p>La boutique rejoint le réseau par un second lien de transit (<code>2001:db8:a0:fff0::4/127</code>). Plutôt que d'empiler les routes statiques, tu passes les trois sites sous <b>OSPFv3</b> (syntaxe <code>router ospfv3</code>), area 0, liens de transit en point à point.</p>
<p>Ondalis a commencé <b>rt-boutique</b> et jure que « tout est prêt ». Règles de l'équipe : router-ID <code>10.255.0.1</code> / <code>.2</code> / <code>.3</code>, interfaces de LAN <b>passives</b>, le siège <b>injecte la route par défaut</b>, et plus aucune route statique interne une fois OSPFv3 en place.</p>`,
  routers: { 'rt-siege': {}, 'rt-stade': {}, 'rt-boutique': {}, 'kiosk01': {} },
  firstWindow: 't:rt-boutique',
  net: { devs: ['rt-siege', 'rt-stade', 'rt-boutique', 'fai', 'kiosk01'],
    ios: { 'rt-siege': SIEGE.replace('interface Gi0/0/5\n shutdown', 'interface Gi0/0/5\n description Transit vers rt-boutique\n ipv6 address 2001:db8:a0:fff0::4/127') + '\nipv6 route 2001:db8:a0:40::/64 2001:db8:a0:fff0::3', 'rt-stade': STADE + '\nipv6 route ::/0 2001:db8:a0:fff0::2', fai: FAI,
      'rt-boutique': 'hostname rt-boutique\nipv6 unicast-routing\nrouter ospfv3 1\n address-family ipv6 unicast\n exit-address-family\ninterface Gi0/0/0\n description Transit vers rt-siege\n ipv6 address 2001:db8:a0:fff0::5/127\n ospfv3 1 ipv6 area 1\ninterface Gi0/0/1\n description VLAN 50 boutique\n ipv6 address fe80::1 link-local\n ipv6 address 2001:db8:a0:50::1/64\n ospfv3 1 ipv6 area 0\ninterface Gi0/0/2\n shutdown\ninterface Gi0/0/3\n shutdown\ninterface Loopback0\n ipv6 address 2001:db8:a0:ffff::3/128\n ospfv3 1 ipv6 area 0' } },
  segs: { v40: [640, 255], v50: [160, 255] }, p2p: [['rt-siege:Gi0/0/4', 'rt-stade:Gi0/0/0'], ['rt-siege:Gi0/0/5', 'rt-boutique:Gi0/0/0'], ['rt-siege:Gi0/0/0', 'fai:Gi0/0/0']],
  pos: { 'rt-siege': [380, 140], 'rt-stade': [600, 140], 'rt-boutique': [160, 140], 'fai': [620, 40], 'kiosk01': [480, 255] },
  objectives: [
    { t: 'Router-ID OSPFv3 : 10.255.0.1, 10.255.0.2 et 10.255.0.3', c: (L, a) => a.rid(L, 'rt-siege') === '10.255.0.1' && a.rid(L, 'rt-stade') === '10.255.0.2' && a.rid(L, 'rt-boutique') === '10.255.0.3' },
    { t: 'Adjacences FULL : siège ↔ stade et siège ↔ boutique', c: (L, a) => a.adj(L, 'rt-siege', 'rt-stade') && a.adj(L, 'rt-siege', 'rt-boutique') },
    { t: 'rt-stade apprend 2001:db8:a0:50::/64 et la loopback ::3 en OSPF intra-area (O)', c: (L, a) => (a.route(L, 'rt-stade', '2001:db8:a0:50::/64') || {}).code === 'O' && (a.route(L, 'rt-stade', '2001:db8:a0:ffff::3/128') || {}).code === 'O' },
    { t: 'rt-stade et rt-boutique reçoivent ::/0 en OE2 depuis le siège', c: (L, a) => (a.route(L, 'rt-stade', '::/0') || {}).code === 'OE2' && (a.route(L, 'rt-boutique', '::/0') || {}).code === 'OE2' },
    { t: 'Plus de statique interne : aucune sur rt-stade, seule ::/0 vers l\'opérateur sur rt-siege', c: (L, a) => a.statics(L, 'rt-stade') === 0 && a.D(L, 'rt-siege').st.length === 1 && a.D(L, 'rt-siege').st[0].p === '::/0' },
    { t: 'Interfaces de LAN passives (Gi0/0/1 du stade et de la boutique)', c: (L, a) => !!a.o3if(L, 'rt-stade', 'Gi0/0/1') && a.o3if(L, 'rt-stade', 'Gi0/0/1').pas && !!a.o3if(L, 'rt-boutique', 'Gi0/0/1') && a.o3if(L, 'rt-boutique', 'Gi0/0/1').pas },
    { t: 'kiosk01 joint Internet (2001:db8:ffff::1)', c: (L, a) => a.ping(L, 'kiosk01', '2001:db8:ffff::1') && evPing(L, a, e => e.d === 'kiosk01' && e.dst === '2001:db8:ffff::1') },
  ],
  hints: [
    'Commence par <code>show logging</code> sur rt-boutique : un routeur sans IPv4 ne sait pas choisir son router-ID (<code>%OSPFv3-4-NORTRID</code>). Puis compare les areas de part et d\'autre du lien de transit.',
    '<code>router ospfv3 1</code>, <code>router-id 10.255.0.3</code>, puis <code>address-family ipv6 unicast</code> et <code>passive-interface g0/0/1</code>. Sous chaque interface : <code>ospfv3 1 ipv6 area 0</code> et, sur les /127, <code>ospfv3 network point-to-point</code>.',
    'Sur rt-siege, dans l\'address-family : <code>default-information originate</code> (le routeur a déjà sa route ::/0 vers l\'opérateur). Annonce aussi les VLAN 10 et 20 en passif.',
    'Retire les statiques devenues inutiles : <code>no ipv6 route ::/0 2001:db8:a0:fff0::2</code> sur rt-stade, <code>no ipv6 route 2001:db8:a0:40::/64 2001:db8:a0:fff0::3</code> sur rt-siege. Vérifie avec <code>show ospfv3 neighbor</code> et <code>show ipv6 route ospf</code>.',
  ],
  solution: {
    'rt-boutique': 'enable\nshow logging\nconfigure terminal\nrouter ospfv3 1\n router-id 10.255.0.3\n address-family ipv6 unicast\n  passive-interface g0/0/1\n exit-address-family\nexit\ninterface g0/0/0\n ospfv3 1 ipv6 area 0\n ospfv3 network point-to-point\nend',
    'rt-siege': 'enable\nconfigure terminal\nrouter ospfv3 1\n router-id 10.255.0.1\n address-family ipv6 unicast\n  passive-interface g0/0/1\n  passive-interface g0/0/2\n  default-information originate\n exit-address-family\nexit\ninterface loopback0\n ospfv3 1 ipv6 area 0\ninterface g0/0/1\n ospfv3 1 ipv6 area 0\ninterface g0/0/2\n ospfv3 1 ipv6 area 0\ninterface g0/0/4\n ospfv3 1 ipv6 area 0\n ospfv3 network point-to-point\ninterface g0/0/5\n ospfv3 1 ipv6 area 0\n ospfv3 network point-to-point\nexit\nno ipv6 route 2001:db8:a0:40::/64 2001:db8:a0:fff0::3\nend',
    'rt-stade': 'enable\nconfigure terminal\nrouter ospfv3 1\n router-id 10.255.0.2\n address-family ipv6 unicast\n  passive-interface g0/0/1\n exit-address-family\nexit\ninterface loopback0\n ospfv3 1 ipv6 area 0\ninterface g0/0/0\n ospfv3 1 ipv6 area 0\n ospfv3 network point-to-point\ninterface g0/0/1\n ospfv3 1 ipv6 area 0\nexit\nno ipv6 route ::/0 2001:db8:a0:fff0::2\nend\nshow ospfv3 neighbor\nshow ipv6 route ospf',
    'kiosk01': 'ping -c 2 2001:db8:ffff::1\ntraceroute 2001:db8:ffff::1',
  },
  solOrder: ['rt-boutique', 'rt-siege', 'rt-stade', 'kiosk01'],
},
// =================================================================== 6
{
  id: 'ipv6-6', n: 6, title: 'Un routeur fantôme sur le VLAN utilisateurs', level: 'Avancé', mins: 30,
  brief: `<p>Hugo transfère un appel : depuis ce matin, plusieurs postes du VLAN 10 n'atteignent plus les serveurs. Quentin constate que son poste <b>adm-ql01</b> a une adresse étrange en <code>fd42:…</code> et que plus rien ne passe vers <code>web01</code>.</p>
<p>Trouve la source des annonces RA parasites, coupe-la, puis <b>empêche que cela se reproduise</b> sur le commutateur d'accès <b>sw-acces01</b> (Catalyst 9200, IOS-XE) : RA Guard et DHCPv6 Guard sur les ports d'accès <code>Gi1/0/2</code> à <code>Gi1/0/24</code>, le port montant <code>Gi1/0/1</code> vers rt-siege restant autorisé à annoncer. Enfin, remets adm-ql01 d'aplomb : un hôte garde ce qu'il a appris tant que les durées de vie n'ont pas expiré.</p>`,
  routers: { 'adm-ql01': {}, 'sw-acces01': {}, 'pc-stagiaire': {} },
  firstWindow: 't:adm-ql01',
  net: { devs: ['rt-siege', 'sw-acces01', 'adm-ql01', 'pc-stagiaire', 'web01', 'srv-dns01'],
    ios: { 'rt-siege': SIEGE, 'sw-acces01': 'hostname sw-acces01\ninterface Gi1/0/1\n description uplink rt-siege\ninterface Gi1/0/2\n description adm-ql01\ninterface Gi1/0/3\n description bureau 2.14' },
    hosts: { 'pc-stagiaire': STAGIAIRE, web01: WEB01(), 'srv-dns01': DNS01 } },
  segs: { v10: [380, 160], v20: [380, 40] },
  pos: { 'rt-siege': [190, 80], 'sw-acces01': [380, 215], 'adm-ql01': [230, 270], 'pc-stagiaire': [560, 270], 'web01': [600, 80], 'srv-dns01': [700, 40] },
  objectives: [
    { t: 'RA Guard « device-role host » attaché à tous les ports d\'accès Gi1/0/2 à Gi1/0/24', c: (L, a) => ALLPORTS.every(p => a.ragRole(L, p) === 'host') },
    { t: 'Le port montant Gi1/0/1 laisse passer les RA de rt-siege', c: (L, a) => a.ragRole(L, 'Gi1/0/1') !== 'host' && a.ragRole(L, 'Gi1/0/1') !== 'monitor' && !!a.ra(L, 'v10', 'rt-siege') && ALLPORTS.some(p => a.ragRole(L, p) === 'host') },
    { t: 'DHCPv6 Guard « device-role client » sur les ports d\'accès Gi1/0/2 à Gi1/0/24', c: (L, a) => ALLPORTS.every(p => a.dhgRole(L, p) === 'client') },
    { t: 'pc-stagiaire : radvd arrêté et désactivé, routage IPv6 remis à 0 (y compris au redémarrage)', c: (L, a) => { const s = a.svc(L, 'pc-stagiaire', 'radvd'); const d = a.D(L, 'pc-stagiaire'); return s.active !== 'active' && !s.enabled && d.sysctl['net.ipv6.conf.all.forwarding'] === '0' && !/forwarding\s*=\s*1/.test(a.file(L, 'pc-stagiaire', '/etc/sysctl.d/90-partage.conf') || ''); } },
    { t: 'adm-ql01 n\'a plus que fe80::1 comme routeur par défaut et aucune adresse en fd42:ab:cd:1::/64', c: (L, a) => { const d = a.defs(L, 'adm-ql01'); return d.length === 1 && d[0] === 'fe80::1' && !a.hasIn(L, 'adm-ql01', 'fd42:ab:cd:1::/64'); } },
    { t: 'adm-ql01 joint de nouveau web01 (2001:db8:a0:20::80)', c: (L, a) => a.ping(L, 'adm-ql01', '2001:db8:a0:20::80') && evPing(L, a, e => e.d === 'adm-ql01' && e.dst === '2001:db8:a0:20::80') },
  ],
  hints: [
    'Sur adm-ql01 : <code>ip -6 route show default</code> montre deux routeurs, dont un en préférence <b>high</b>. <code>rdisc6 ens18</code> donne son adresse lien-local, et la MAC <code>BC:24:11:9D:20:33</code> te mène au poste.',
    'Sur pc-stagiaire : <code>systemctl status radvd</code>, <code>cat /etc/radvd.conf</code>, <code>cat /etc/sysctl.d/90-partage.conf</code>. Coupe avec <code>sudo systemctl disable --now radvd</code>, supprime le fichier sysctl et remets <code>net.ipv6.conf.all.forwarding=0</code>.',
    'Sur sw-acces01 : <code>ipv6 nd raguard policy HOTES</code> → <code>device-role host</code> ; <code>ipv6 dhcp guard policy CLIENTS</code> → <code>device-role client</code> ; puis <code>interface range g1/0/2 - 24</code> et les deux <code>attach-policy</code>. Sur <code>g1/0/1</code>, une politique <code>device-role router</code>.',
    'Le routeur fantôme reste dans la table d\'adm-ql01 jusqu\'à expiration (1 800 s) : <code>sudo networkctl reconfigure ens18</code> repart de zéro. Vérifie avec <code>ip -6 route show default</code> puis <code>ping -c 3 2001:db8:a0:20::80</code>.',
  ],
  solution: {
    'sw-acces01': 'enable\nconfigure terminal\nipv6 nd raguard policy HOTES\n device-role host\nexit\nipv6 nd raguard policy ROUTEUR\n device-role router\nexit\nipv6 dhcp guard policy CLIENTS\n device-role client\nexit\ninterface range g1/0/2 - 24\n ipv6 nd raguard attach-policy HOTES\n ipv6 dhcp guard attach-policy CLIENTS\nexit\ninterface g1/0/1\n ipv6 nd raguard attach-policy ROUTEUR\nend\nshow ipv6 nd raguard policy HOTES',
    'pc-stagiaire': 'systemctl status radvd\ncat /etc/radvd.conf\nsudo systemctl disable --now radvd\nsudo rm /etc/sysctl.d/90-partage.conf\nsudo sysctl -w net.ipv6.conf.all.forwarding=0',
    'adm-ql01': 'ip -6 route show default\nrdisc6 ens18\nsudo networkctl reconfigure ens18\nip -6 route show default\nip -6 addr show dev ens18\nping -c 3 2001:db8:a0:20::80',
  },
  solOrder: ['sw-acces01', 'pc-stagiaire', 'adm-ql01'],
},
// =================================================================== 7
{
  id: 'ipv6-7', n: 7, title: 'Publier la billetterie en IPv6 sans ouvrir les vannes', level: 'Avancé', mins: 35,
  brief: `<p>Thomas, au commercial, annonce la mise en vente des places du derby pour vendredi. Le site doit répondre en IPv6 : une bonne part des mobiles arrive aujourd'hui en IPv6. Or <b>web01</b> n'écoute qu'en IPv4.</p>
<p>Côté réseau, Ondalis a posé sur rt-siege une liste <code>VERS-SERVEURS</code> (sortie de <code>Gi0/0/2</code>) qui « bloque tout sauf le web et le DNS ». Elle bloque aussi l'ICMPv6 dont IPv6 a besoin (RFC 4890 : <i>Packet Too Big</i> pour la découverte de MTU, <i>Time Exceeded</i>, <i>Parameter Problem</i>), le HTTP de redirection, le DNS sur TCP et le SSH des admins. Réécris-la proprement : le nécessaire, rien de plus, le reste refusé et journalisé.</p>`,
  routers: { 'rt-siege': {}, 'web01': {}, 'adm-ql01': {} },
  firstWindow: 't:web01',
  net: { devs: ['rt-siege', 'web01', 'adm-ql01', 'srv-dns01', 'fai'],
    ios: { 'rt-siege': SIEGE + '\nipv6 access-list VERS-SERVEURS\n permit tcp any host 2001:db8:a0:20::80 eq 443\n permit udp any host 2001:db8:a0:20::53 eq domain\n deny ipv6 any any log\ninterface Gi0/0/2\n ipv6 traffic-filter VERS-SERVEURS out', fai: FAI },
    hosts: { web01: WEB01(false), 'srv-dns01': DNS01 } },
  segs: { v10: [150, 205], v20: [560, 205], wan: [380, 40] },
  pos: { 'rt-siege': [380, 130], 'adm-ql01': [150, 250], 'web01': [470, 250], 'srv-dns01': [650, 250], 'fai': [600, 40] },
  objectives: [
    { t: 'web01 écoute en IPv6 sur [::]:80 et [::]:443', c: (L, a) => a.listens(L, 'web01', 443, true) && a.listens(L, 'web01', 80, true) },
    { t: 'ICMPv6 vital accepté vers les serveurs : Packet Too Big, Time Exceeded, Parameter Problem', c: (L, a) => ['packet-too-big', 'time-exceeded', 'parameter-problem'].every(t => a.acl(L, 'rt-siege', 'Gi0/0/2', 'out', { proto: 'icmp', type: t, src: '2001:db8:ffff::1', dst: '2001:db8:a0:20::80' }) === 'permit') },
    { t: 'HTTP et HTTPS vers web01 depuis partout ; DNS en UDP et en TCP vers srv-dns01', c: (L, a) => { const q = (p, port, dst) => a.acl(L, 'rt-siege', 'Gi0/0/2', 'out', { proto: p, dport: port, src: '2001:db8:ffff::1', dst }) === 'permit'; return q('tcp', 80, '2001:db8:a0:20::80') && q('tcp', 443, '2001:db8:a0:20::80') && q('udp', 53, '2001:db8:a0:20::53') && q('tcp', 53, '2001:db8:a0:20::53'); } },
    { t: 'SSH vers les serveurs : autorisé depuis le VLAN 10, refusé depuis Internet', c: (L, a) => a.acl(L, 'rt-siege', 'Gi0/0/2', 'out', { proto: 'tcp', dport: 22, src: '2001:db8:a0:10::21', dst: '2001:db8:a0:20::53' }) === 'permit' && a.acl(L, 'rt-siege', 'Gi0/0/2', 'out', { proto: 'tcp', dport: 22, src: '2001:db8:ffff::1', dst: '2001:db8:a0:20::80' }) === 'deny' },
    { t: 'Le reste est refusé : RDP et ping depuis Internet bloqués, ping depuis le VLAN 10 autorisé', c: (L, a) => a.acl(L, 'rt-siege', 'Gi0/0/2', 'out', { proto: 'tcp', dport: 3389, src: '2001:db8:ffff::1', dst: '2001:db8:a0:20::80' }) === 'deny' && a.acl(L, 'rt-siege', 'Gi0/0/2', 'out', { proto: 'icmp', type: 'echo-request', src: '2001:db8:ffff::1', dst: '2001:db8:a0:20::80' }) === 'deny' && a.acl(L, 'rt-siege', 'Gi0/0/2', 'out', { proto: 'icmp', type: 'echo-request', src: '2001:db8:a0:10::21', dst: '2001:db8:a0:20::80' }) === 'permit' },
    { t: 'adm-ql01 obtient la page https://billetterie.aurora-sport.fr en IPv6 (curl)', c: (L, a) => a.ev(L, 'curl', e => e.d === 'adm-ql01' && e.ok && e.host === 'billetterie.aurora-sport.fr' && e.port === 443) && a.listens(L, 'web01', 443, true) },
    { t: 'Internet (routeur de l\'opérateur) joint web01 en HTTPS', c: (L, a) => a.tcp(L, 'fai', '2001:db8:a0:20::80', 443) },
  ],
  hints: [
    'Sur web01 : <code>sudo ss -tlnp</code> ne montre que <code>0.0.0.0:80</code> et <code>0.0.0.0:443</code>. <code>grep -n listen /etc/nginx/sites-available/billetterie</code> : les lignes IPv6 sont commentées.',
    'Décommente-les d\'un coup : <code>sudo sed -i \'s/#listen \\[::\\]/listen [::]/\' /etc/nginx/sites-available/billetterie</code>, puis <code>sudo nginx -t</code> et <code>sudo systemctl reload nginx</code>.',
    'Sur rt-siege, le plus sûr est de repartir de zéro : <code>no ipv6 access-list VERS-SERVEURS</code>, puis <code>ipv6 access-list VERS-SERVEURS</code>. Mots-clés utiles : <code>packet-too-big</code>, <code>time-exceeded</code>, <code>parameter-problem</code>, <code>destination-unreachable</code>, <code>echo-request</code>, <code>eq www</code>, <code>eq 443</code>, <code>eq domain</code>, <code>eq 22</code>.',
    'Termine par <code>deny ipv6 any any log</code> et vérifie les compteurs avec <code>show ipv6 access-list</code>. Côté poste : <code>curl -6 -I https://billetterie.aurora-sport.fr</code>.',
  ],
  solution: {
    'web01': "sudo ss -tlnp\ngrep -n listen /etc/nginx/sites-available/billetterie\nsudo sed -i 's/#listen \\[::\\]/listen [::]/' /etc/nginx/sites-available/billetterie\nsudo nginx -t\nsudo systemctl reload nginx\nsudo ss -6 -tlnp",
    'rt-siege': 'enable\nshow ipv6 access-list VERS-SERVEURS\nconfigure terminal\nno ipv6 access-list VERS-SERVEURS\nipv6 access-list VERS-SERVEURS\n remark RFC 4890 - ICMPv6 indispensable\n permit icmp any any packet-too-big\n permit icmp any any time-exceeded\n permit icmp any any parameter-problem\n permit icmp any any destination-unreachable\n permit icmp 2001:db8:a0:10::/64 any echo-request\n permit tcp any host 2001:db8:a0:20::80 eq www\n permit tcp any host 2001:db8:a0:20::80 eq 443\n permit udp any host 2001:db8:a0:20::53 eq domain\n permit tcp any host 2001:db8:a0:20::53 eq domain\n permit tcp 2001:db8:a0:10::/64 2001:db8:a0:20::/64 eq 22\n deny ipv6 any any log\nend\nshow ipv6 access-list VERS-SERVEURS',
    'adm-ql01': 'curl -6 -I https://billetterie.aurora-sport.fr\nping -c 2 web01.aurora.local',
  },
  solOrder: ['web01', 'rt-siege', 'adm-ql01'],
},
// =================================================================== 8
{
  id: 'ipv6-8', n: 8, title: 'Boss : Wi-Fi invités IPv6-only avant le coup d\'envoi', level: 'Avancé', mins: 45,
  brief: `<p>Samedi, 17 h 30. Coup d'envoi du derby à 21 h, 14 000 spectateurs attendus. Le nouveau Wi-Fi invités (VLAN 30, <code>Gi0/0/3</code> de rt-siege) est <b>IPv6 seulement</b> : plus d'IPv4 à distribuer, NAT64 et DNS64 font le pont vers les services restés en IPv4, dont l'API de paiement du partenaire (<code>api.partenaire-paiement.example</code>, IPv4 seulement).</p>
<p>Ondalis a « presque fini ». Sur le portable de test <b>inv-test01</b>, rien ne marche. Remets tout en ordre, sans rien ouvrir vers l'interne : les invités ne doivent joindre que le DNS interne et Internet.</p>`,
  routers: { 'rt-siege': {}, 'srv-dns01': {}, 'inv-test01': {} },
  firstWindow: 't:inv-test01',
  net: { devs: ['rt-siege', 'srv-dns01', 'inv-test01', 'adm-ql01', 'fai'],
    ios: { 'rt-siege': SIEGE.replace('interface Gi0/0/3\n shutdown', 'interface Gi0/0/3\n description VLAN 30 Wi-Fi invites (IPv6 seulement)\n ipv6 address fe80::1 link-local\n ipv6 address 2001:db8:a0:30::1/64\n ipv6 traffic-filter INVITES-IN in') + '\nipv6 access-list INVITES-IN\n permit udp 2001:db8:a0:30::/64 host 2001:db8:a0:20::53 eq domain\n deny ipv6 any 2001:db8:a0::/48\n permit ipv6 2001:db8:a0:30::/64 any\n deny ipv6 any any log', fai: FAI },
    hosts: { 'srv-dns01': DNS01 } },
  segs: { v30: [130, 205], v20: [630, 205], v10: [380, 210], wan: [380, 40] },
  pos: { 'rt-siege': [380, 130], 'inv-test01': [130, 250], 'srv-dns01': [630, 250], 'adm-ql01': [380, 255], 'fai': [600, 40] },
  objectives: [
    { t: 'INVITES-IN laisse passer la découverte de voisins et les sollicitations de routeur', c: (L, a) => ['nd-ns', 'nd-na', 'router-solicitation'].every(t => a.acl(L, 'rt-siege', 'Gi0/0/3', 'in', { proto: 'icmp', type: t, src: 'fe80::be24:11ff:fe30:1', dst: 'ff02::1:ff00:1' }) === 'permit') },
    { t: 'inv-test01 a une adresse SLAAC en 2001:db8:a0:30::/64 et reçoit le DNS 2001:db8:a0:20::53 par DHCPv6 sans état', c: (L, a) => a.hasIn(L, 'inv-test01', '2001:db8:a0:30::/64', 'slaac') && a.dns(L, 'inv-test01').servers.includes('2001:db8:a0:20::53') && (a.lease(L, 'inv-test01') || {}).kind === 'ios' },
    { t: 'Isolation conservée : un invité n\'atteint ni le VLAN 10 ni web01, mais interroge le DNS', c: (L, a) => { const q = (p, port, dst) => a.acl(L, 'rt-siege', 'Gi0/0/3', 'in', { proto: p, dport: port, src: '2001:db8:a0:30::abcd', dst }); return q('tcp', 22, '2001:db8:a0:10::21') === 'deny' && q('tcp', 443, '2001:db8:a0:20::80') === 'deny' && q('udp', 53, '2001:db8:a0:20::53') === 'permit'; } },
    { t: 'DNS64 sur srv-dns01 : api.partenaire-paiement.example → 64:ff9b::cb00:7119', c: (L, a) => { const r = a.resolve(L, 'srv-dns01', 'api.partenaire-paiement.example', 'AAAA'); return r.st === 'NOERROR' && r.ans.some(x => x.val === '64:ff9b::cb00:7119'); } },
    { t: 'NAT64 stateful sur rt-siege : 64:ff9b::/96, invités autorisés, actif sur Gi0/0/3 et Gi0/0/0', c: (L, a) => { const n = a.nat64(L, 'rt-siege'); return !!n && n.ok && n.pfx === '64:ff9b::/96' && n.inside.includes('Gi0/0/3') && n.outside.includes('Gi0/0/0'); } },
    { t: 'inv-test01 joint api.partenaire-paiement.example à travers NAT64', c: (L, a) => evPing(L, a, e => e.d === 'inv-test01' && e.name === 'api.partenaire-paiement.example' && e.nat64) },
    { t: 'inv-test01 joint aussi un site IPv6 natif (www.example.net), sans traduction', c: (L, a) => evPing(L, a, e => e.d === 'inv-test01' && e.name === 'www.example.net' && !e.nat64) },
  ],
  hints: [
    'inv-test01 a bien une adresse globale (les RA arrivent), mais <code>ping -c 2 fe80::1%ens18</code> répond « Address unreachable » : la passerelle ne répond pas aux sollicitations de voisin. Sur rt-siege, <code>show ipv6 access-list INVITES-IN</code> et <code>show ipv6 neighbors</code> : un <code>deny ipv6 any any</code> explicite passe <b>avant</b> les permit implicites nd-na/nd-ns. Et un NS part souvent d\'une adresse lien-local, hors de 2001:db8:a0:30::/64.',
    'Insère en tête, avec des numéros de séquence : <code>sequence 1 permit icmp any any nd-ns</code>, <code>nd-na</code>, <code>router-solicitation</code>, et <code>permit udp any any eq 547</code> pour les requêtes DHCPv6 (envoyées depuis le lien-local vers ff02::1:2).',
    'DNS : un pool <code>ipv6 dhcp pool INVITES-INFO</code> avec <code>dns-server 2001:db8:a0:20::53</code>, appliqué à <code>g0/0/3</code> avec <code>ipv6 nd other-config-flag</code>. DNS64 sur srv-dns01 : un fichier dans <code>/etc/unbound/unbound.conf.d/</code> avec <code>module-config: "dns64 validator iterator"</code> et <code>dns64-prefix: 64:ff9b::/96</code>, puis <code>sudo unbound-checkconf</code> et un redémarrage.',
    'NAT64 : <code>nat64 prefix stateful 64:ff9b::/96</code>, <code>nat64 v4 pool POOL-INVITES 198.51.100.4 198.51.100.4</code>, une ACL qui autorise 2001:db8:a0:30::/64, <code>nat64 v6v4 list … pool POOL-INVITES overload</code>, et <code>nat64 enable</code> sur g0/0/3 et g0/0/0.',
  ],
  solution: {
    'rt-siege': 'enable\nshow ipv6 access-list INVITES-IN\nconfigure terminal\nipv6 access-list INVITES-IN\n sequence 1 permit icmp any any nd-ns\n sequence 2 permit icmp any any nd-na\n sequence 3 permit icmp any any router-solicitation\n sequence 4 permit udp any any eq 547\nexit\nipv6 dhcp pool INVITES-INFO\n dns-server 2001:db8:a0:20::53\n domain-name invites.aurora-sport.fr\nexit\nipv6 access-list NAT64-INVITES\n permit ipv6 2001:db8:a0:30::/64 any\nexit\nnat64 prefix stateful 64:ff9b::/96\nnat64 v4 pool POOL-INVITES 198.51.100.4 198.51.100.4\nnat64 v6v4 list NAT64-INVITES pool POOL-INVITES overload\ninterface g0/0/3\n ipv6 dhcp server INVITES-INFO\n ipv6 nd other-config-flag\n nat64 enable\ninterface g0/0/0\n nat64 enable\nend\nwrite memory',
    'srv-dns01': "sudo tee /etc/unbound/unbound.conf.d/dns64.conf <<'EOF'\nserver:\n    module-config: \"dns64 validator iterator\"\n    dns64-prefix: 64:ff9b::/96\nEOF\nsudo unbound-checkconf\nsudo systemctl restart unbound\ndig @::1 AAAA api.partenaire-paiement.example +short",
    'inv-test01': 'ip -6 addr show dev ens18\nresolvectl status ens18\ndig AAAA api.partenaire-paiement.example +short\nping -c 3 api.partenaire-paiement.example\nping -c 2 www.example.net',
  },
  solOrder: ['rt-siege', 'srv-dns01', 'inv-test01'],
},
];
})(typeof window !== 'undefined' ? window : globalThis);

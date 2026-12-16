/* Uptime — cours « DNS, DHCP et NTP » : les 8 missions.
   Chaque mission se résout entièrement au terminal (Debian 13, Windows PowerShell 5.1, IOS-XE). Les objectifs
   lisent l'état du réseau simulé d'Aurora (zones chargées par named, baux Kea et Windows, sources chrony,
   configuration IOS), jamais la frappe. L.ev ne sert qu'aux observations (dig, ping, kinit…). */
(function (G) {
'use strict';
const N = G.NSV;
const ev = (L, k, f) => N.seen(L, k, f);
const pad = n => String(n).padStart(2, '0');
const hex = n => n.toString(16).padStart(2, '0');

// ================================================================ configurations communes
const RT_SIEGE = (o = {}) => `hostname rt-siege
ip domain name aurora.local
ip name-server 10.10.20.53
ip name-server 10.10.20.54
interface GigabitEthernet0/0/0
 description Lien operateur - fibre 1 Gbit/s
 ip address 203.0.113.1 255.255.255.248
 no shutdown
interface GigabitEthernet0/0/1
 description VLAN 10 utilisateurs
 ip address 10.10.10.1 255.255.255.0
 ip helper-address 10.10.20.67${o.ha ? '\n ip helper-address 10.10.20.68' : ''}
 no shutdown
interface GigabitEthernet0/0/2
 description VLAN 20 serveurs
 ip address 10.10.20.1 255.255.255.0
 no shutdown
interface GigabitEthernet0/0/3
 description VLAN 30 Wi-Fi invites
 ip address 10.10.30.1 255.255.255.0
 ip helper-address 10.10.20.67
 no shutdown
interface GigabitEthernet0/0/4
 description Transit vers rt-stade
 ip address 10.10.255.0 255.255.255.254
 no shutdown
interface GigabitEthernet0/0/5
 description VLAN 50 boutique
 ip address 10.10.50.1 255.255.255.0
 ip helper-address 10.10.20.10
 ip helper-address 10.10.20.11
 no shutdown`;
const RT_STADE = (helper) => `hostname rt-stade
ip domain name aurora.local
interface GigabitEthernet0/0/0
 description Transit vers rt-siege
 ip address 10.10.255.1 255.255.255.254
 no shutdown
interface GigabitEthernet0/0/1
 description VLAN 40 bornes billetterie et portiques
 ip address 10.10.40.1 255.255.255.0
 ip helper-address ${helper}
 no shutdown`;
const SW = `hostname sw-acces01
ip domain name aurora.local
interface GigabitEthernet1/0/5
 description Poste Quentin
interface GigabitEthernet1/0/9
 description Imprimante RH
interface GigabitEthernet1/0/17
 description Salle de reunion B
interface GigabitEthernet1/0/40
 description Borne Wi-Fi hall
 switchport access vlan 30
interface GigabitEthernet1/0/48
 description Uplink rt-siege Gi0/0/1 et Gi0/0/3`;
const KEY = 'key "xfer-aurora" {\n\talgorithm hmac-sha256;\n\tsecret "pZ3k9Q0xWm7bT2rF5yH8uN1cV4eL6sJ0aD3gK7iO9qE=";\n};\n';
const LOCAL01_M7 = `//
// Zones d'Aurora — srv-dns01 (serveur primaire)
//
include "/etc/bind/xfer-aurora.key";

zone "aurora-sport.fr" {
    type primary;
    file "/etc/bind/zones/db.aurora-sport.fr";
    allow-transfer { key xfer-aurora; };
    also-notify { 10.10.20.54; };
};

zone "20.10.10.in-addr.arpa" {
    type primary;
    file "/etc/bind/zones/db.10.10.20";
    allow-transfer { key xfer-aurora; };
    also-notify { 10.10.20.54; };
};

${N.LOCAL_FWD}`;
const LOCAL02_M7 = `//
// srv-dns02 — serveur secondaire d'Aurora
//
include "/etc/bind/xfer-aurora.key";

// toutes les requêtes adressées au primaire sont signées avec la clé TSIG
server 10.10.20.53 {
    keys { xfer-aurora; };
};

zone "aurora-sport.fr" {
    type secondary;
    primaries { 10.10.20.53; };
    file "/var/cache/bind/db.aurora-sport.fr";
};

zone "20.10.10.in-addr.arpa" {
    type secondary;
    primaries { 10.10.20.53; };
    file "/var/cache/bind/db.10.10.20";
};

${N.LOCAL_FWD}`;
const HA_BLOCK = (me) => `
    "hooks-libraries": [
        { "library": "/usr/lib/x86_64-linux-gnu/kea/hooks/libdhcp_lease_cmds.so" },
        {
            "library": "/usr/lib/x86_64-linux-gnu/kea/hooks/libdhcp_ha.so",
            "parameters": {
                "high-availability": [ {
                    "this-server-name": "${me}",
                    "mode": "hot-standby",
                    "heartbeat-delay": 10000,
                    "max-response-delay": 60000,
                    "max-ack-delay": 5000,
                    "max-unacked-clients": 5,
                    "multi-threading": { "enable-multi-threading": true, "http-dedicated-listener": true, "http-listener-threads": 0, "http-client-threads": 0 },
                    "peers": [
                        { "name": "srv-dhcp01", "url": "http://10.10.20.67:8001/", "role": "primary" },
                        { "name": "srv-dhcp02", "url": "http://10.10.20.68:8001/", "role": "standby" }
                    ]
                } ]
            }
        }
    ],`;
const ZONE_EXT = `; Zone aurora-sport.fr — vue EXTERNE (ce que voit Internet)
$TTL 3600
@   IN  SOA ns1.aurora-sport.fr. hostmaster.aurora-sport.fr. ( 2026121701 3600 900 1209600 300 )
        IN  NS  ns1.aurora-sport.fr.
        IN  MX  10 mx1.aurora-sport.fr.
        IN  A   203.0.113.80
ns1         IN  A       203.0.113.53
mx1         IN  A       203.0.113.25
billetterie 300 IN  A   203.0.113.80
www         IN  CNAME   aurora-sport.fr.`;
const PC = (id, n, port) => ({ id, seg: 'v10', mac: `bc:24:11:10:00:${hex(n)}`, host: id, port });
const IMP = { id: 'imp-rh01', seg: 'v10', mac: '00:1b:a9:4c:21:07', host: 'imp-rh01', port: 'GigabitEthernet1/0/9' };
const bornes = () => Array.from({ length: 16 }, (_, i) => ({ id: 'borne' + pad(i + 1), seg: 'v40', mac: `00:0e:c6:40:00:${hex(i + 1)}`, host: 'borne' + pad(i + 1) }));
const caisses = () => [...Array.from({ length: 4 }, (_, i) => ({ id: 'caisse' + pad(i + 1), seg: 'v50', mac: `00:17:c8:3a:90:0${i + 1}`, host: 'caisse' + pad(i + 1) })), { id: 'imp-bout01', seg: 'v50', mac: '00:17:c8:3a:90:12', host: 'imp-bout01' }];
const has = (a, b) => b.every(x => (a || []).includes(x));
const offerOk = (o, seg) => !!o && o.by !== 'rogue' && N.inNet(o.ip, N.ip4(N.SEGS[seg].net.split('/')[0]), 24);
const zrec = (L, dn, z, name, type) => N.api.rr(L, dn, z, name, type).map(r => r.data);
const allLeased = (L, pre, by) => L.cl.filter(c => c.id.startsWith(pre)).every(c => c.lease && c.lease.by === by);

G.LABS = [
// =================================================================== 1
{
  id: 'netsvc-1', n: 1, title: 'Le poste qui ne trouvait plus rien', level: 'Fondation', mins: 15,
  brief: `<p>Lundi, 8 h 40. Léa, au Service Desk, transfère un ticket de Quentin : depuis qu'il a repris son poste <b>adm-ql01</b> après un week-end de tests chez lui, « plus rien ne marche » : l'intranet n'ouvre pas, <code>ping srv-ad01</code> répond « Name or service not known ».</p>
<p>Le réseau, lui, fonctionne : la passerelle répond. Ton travail est de comprendre <b>comment ce poste résout les noms</b> et de le remettre dans le droit chemin :</p>
<ul><li>il doit interroger les résolveurs d'Aurora, <code>10.10.20.53</code> puis <code>10.10.20.54</code> ;</li>
<li>les noms courts (<code>srv-ad01</code>) doivent être complétés en <code>aurora.local</code> ;</li>
<li>quelque chose, sur le poste lui-même, envoie <code>intranet.aurora-sport.fr</code> vers une ancienne adresse. Trouve-le.</li></ul>
<p>Termine par une vérification propre : <code>dig</code> sur l'intranet, une résolution <b>inverse</b> de <code>10.10.20.80</code>, et un <code>ping</code> par nom court.</p>`,
  routers: { 'adm-ql01': {} },
  firstWindow: 't:adm-ql01',
  net: { devs: ['rt-siege', 'srv-dns01', 'srv-dns02', 'web01', 'SRV-AD01', 'adm-ql01'], ios: { 'rt-siege': RT_SIEGE() },
    hosts: { 'adm-ql01': { files: { '/etc/systemd/network/10-ens18.network': N.NETD(['Address=10.10.10.42/24', 'Gateway=10.10.10.1', '# box de la maison (tests du week-end)', 'DNS=192.168.1.1']), '/etc/hosts': N.HOSTS('adm-ql01', '\n# ancien serveur intranet (avant migration de septembre)\n10.10.20.79\tintranet.aurora-sport.fr intranet\n') } } } },
  segs: { v10: [200, 150], v20: [560, 150] },
  pos: { 'rt-siege': [380, 55], 'adm-ql01': [140, 235], 'srv-dns01': [450, 235], 'srv-dns02': [580, 235], 'web01': [705, 235], 'SRV-AD01': [660, 60] },
  objectives: [
    { t: 'adm-ql01 interroge les résolveurs d\'Aurora : 10.10.20.53 puis 10.10.20.54 (et rien d\'autre)', c: (L, a) => JSON.stringify(N.stubServers(L.D['adm-ql01'])) === JSON.stringify(['10.10.20.53', '10.10.20.54']) },
    { t: 'Les noms courts sont complétés avec le domaine de recherche aurora.local', c: (L, a) => N.linkDom(L.D['adm-ql01']).includes('aurora.local') },
    { t: 'Le système (NSS) résout intranet.aurora-sport.fr en 10.10.20.80, par le DNS', c: (L, a) => { const r = a.nss(L, 'adm-ql01', 'intranet.aurora-sport.fr'); return r.ip === '10.10.20.80' && r.src === 'dns'; } },
    { t: 'Vérifié avec dig : NOERROR et 10.10.20.80 pour intranet.aurora-sport.fr', c: (L, a) => ev(L, 'dig', e => e.d === 'adm-ql01' && e.q === 'intranet.aurora-sport.fr' && e.rcode === 'NOERROR' && e.an.includes('10.10.20.80')) },
    { t: 'Résolution inverse de 10.10.20.80 contrôlée (host ou dig -x)', c: (L, a) => ev(L, 'host', e => e.q === '10.10.20.80' && e.an.length) || ev(L, 'dig', e => e.q === '80.20.10.10.in-addr.arpa' && e.rcode === 'NOERROR' && e.an.length) },
    { t: 'ping srv-ad01 (nom court) répond', c: (L, a) => ev(L, 'ping', e => e.d === 'adm-ql01' && /^srv-ad01$/i.test(e.host) && e.ok) },
  ],
  hints: [
    'Commence par observer sans rien toucher : <code>resolvectl status</code> montre quels serveurs DNS le poste utilise, et sur quel lien. Compare avec <code>cat /etc/systemd/network/10-ens18.network</code>.',
    'Ce poste a une configuration réseau <b>statique</b> gérée par systemd-networkd. Les lignes <code>DNS=</code> et <code>Domains=</code> de la section <code>[Network]</code> pilotent la résolution. Après modification : <code>sudo networkctl reload</code>.',
    '<code>dig</code> interroge le DNS directement, mais les applications (ping, navigateur) passent d\'abord par <code>/etc/hosts</code> : compare <code>dig +short intranet.aurora-sport.fr</code> et <code>getent hosts intranet.aurora-sport.fr</code>. Une ligne de trop se supprime avec <code>sudo sed -i \'/intranet/d\' /etc/hosts</code>.',
    'Réécris le fichier d\'un coup : <code>sudo tee /etc/systemd/network/10-ens18.network &lt;&lt;\'EOF\'</code> puis les sections <code>[Match]</code> et <code>[Network]</code> avec <code>DNS=10.10.20.53</code>, <code>DNS=10.10.20.54</code>, <code>Domains=aurora.local</code>, et <code>EOF</code>. Vérifie ensuite avec <code>host 10.10.20.80</code> et <code>ping -c 2 srv-ad01</code>.',
  ],
  solution: {
    'adm-ql01': `resolvectl status
cat /etc/systemd/network/10-ens18.network
dig intranet.aurora-sport.fr
sudo tee /etc/systemd/network/10-ens18.network <<'EOF'
[Match]
Name=ens18

[Network]
Address=10.10.10.42/24
Gateway=10.10.10.1
DNS=10.10.20.53
DNS=10.10.20.54
Domains=aurora.local
EOF
sudo networkctl reload
resolvectl status
dig +short intranet.aurora-sport.fr
getent hosts intranet.aurora-sport.fr
grep intranet /etc/hosts
sudo sed -i '/intranet/d' /etc/hosts
getent hosts intranet.aurora-sport.fr
resolvectl flush-caches
dig intranet.aurora-sport.fr
host 10.10.20.80
ping -c 2 srv-ad01`,
  },
},
// =================================================================== 2
{
  id: 'netsvc-2', n: 2, title: 'Publier la nouvelle billetterie', level: 'Fondation', mins: 20,
  brief: `<p>Ondalis livre ce soir le nouveau serveur de billetterie <b>web02</b>, adresse <code>10.10.20.81</code>. Pour que les guichets internes le trouvent, il faut le publier dans la zone <code>aurora-sport.fr</code>, dont <b>srv-dns01</b> est le serveur primaire (BIND 9.20).</p>
<ul><li>un enregistrement <code>A</code> : <code>web02</code> → <code>10.10.20.81</code> ;</li>
<li>un alias <code>billetterie</code> → <code>web02</code>, avec un <b>TTL de 300 secondes</b> (on veut pouvoir changer d'avis vite le soir du match) ;</li>
<li>la résolution inverse : <code>10.10.20.81</code> → <code>web02.aurora-sport.fr.</code> dans la zone <code>20.10.10.in-addr.arpa</code> ;</li>
<li>et la règle d'or de l'équipe : <b>augmenter le numéro de série</b> de chaque zone modifiée.</li></ul>
<p>Vérifie chaque fichier avant de recharger, puis contrôle le résultat depuis le poste <b>adm-ql01</b>.</p>`,
  routers: { 'srv-dns01': {}, 'adm-ql01': {} },
  firstWindow: 't:srv-dns01',
  net: { devs: ['rt-siege', 'srv-dns01', 'srv-dhcp01', 'web01', 'SRV-AD01', 'adm-ql01'], ios: { 'rt-siege': RT_SIEGE() } },
  segs: { v10: [200, 150], v20: [560, 150] },
  pos: { 'rt-siege': [380, 55], 'adm-ql01': [160, 235], 'srv-dns01': [470, 235], 'srv-dhcp01': [600, 235], 'web01': [710, 235], 'SRV-AD01': [660, 60] },
  objectives: [
    { t: 'named sert web02.aurora-sport.fr → 10.10.20.81', c: (L, a) => zrec(L, 'srv-dns01', 'aurora-sport.fr', 'web02.aurora-sport.fr', 'A').includes('10.10.20.81') },
    { t: 'billetterie.aurora-sport.fr mène à 10.10.20.81 avec un TTL de 300 s', c: (L, a) => { const r = N.query(L, L.D['adm-ql01'], '10.10.20.53', 'billetterie.aurora-sport.fr', 'A', {}); return r.rcode === 'NOERROR' && r.an.some(x => x.type === 'A' && x.data === '10.10.20.81') && r.an[0].ttl === 300; } },
    { t: 'Zone inverse : 10.10.20.81 → web02.aurora-sport.fr.', c: (L, a) => zrec(L, 'srv-dns01', '20.10.10.in-addr.arpa', '81.20.10.10.in-addr.arpa', 'PTR').includes('web02.aurora-sport.fr.') },
    { t: 'Numéro de série augmenté dans les deux zones chargées', c: (L, a) => ['aurora-sport.fr', '20.10.10.in-addr.arpa'].every(z => { const Z = a.zone(L, 'srv-dns01', z); return Z && Z.loaded && Z.serial > 2026121401; }) },
    { t: 'Fichier de zone contrôlé avec named-checkzone avant le rechargement', c: (L, a) => ev(L, 'checkzone', e => e.d === 'srv-dns01' && e.zone === 'aurora-sport.fr' && e.ok && e.serial > 2026121401) },
    { t: 'Depuis adm-ql01, dig billetterie.aurora-sport.fr renvoie 10.10.20.81', c: (L, a) => ev(L, 'dig', e => e.d === 'adm-ql01' && e.q === 'billetterie.aurora-sport.fr' && e.an.includes('10.10.20.81')) },
  ],
  hints: [
    'Repère d\'abord où vivent les zones : <code>cat /etc/bind/named.conf.local</code> donne le chemin des fichiers. Lis ensuite <code>/etc/bind/zones/db.aurora-sport.fr</code> : le numéro de série est la première valeur de la parenthèse du SOA.',
    'Les fichiers de zone appartiennent à root : modifie-les avec <code>sudo sed -i</code> ou ajoute des lignes avec <code>sudo tee -a FICHIER &lt;&lt;\'EOF\'</code>. Un nom sans point final est complété par l\'origine de la zone : <code>web02</code> devient <code>web02.aurora-sport.fr.</code>',
    'Un TTL propre à un enregistrement se place avant la classe : <code>billetterie 300 IN CNAME web02</code>. Pour le série : <code>sudo sed -i \'s/2026121401 ;/2026121601 ;/\' FICHIER</code>.',
    'Contrôle avec <code>sudo named-checkzone aurora-sport.fr /etc/bind/zones/db.aurora-sport.fr</code> (puis la zone inverse), recharge avec <code>sudo rndc reload</code>, vérifie avec <code>dig @localhost billetterie.aurora-sport.fr</code> puis depuis adm-ql01.',
  ],
  solution: {
    'srv-dns01': `cat /etc/bind/named.conf.local
cat /etc/bind/zones/db.aurora-sport.fr
sudo sed -i 's/2026121401 ;/2026121601 ;/' /etc/bind/zones/db.aurora-sport.fr
sudo tee -a /etc/bind/zones/db.aurora-sport.fr <<'EOF'
web02       IN  A       10.10.20.81
billetterie 300 IN CNAME web02
EOF
sudo named-checkzone aurora-sport.fr /etc/bind/zones/db.aurora-sport.fr
sudo sed -i 's/2026121401 ;/2026121601 ;/' /etc/bind/zones/db.10.10.20
echo '81      IN  PTR     web02.aurora-sport.fr.' | sudo tee -a /etc/bind/zones/db.10.10.20
sudo named-checkzone 20.10.10.in-addr.arpa /etc/bind/zones/db.10.10.20
sudo named-checkconf -z
sudo rndc reload
sudo journalctl -u named -n 6
dig @localhost billetterie.aurora-sport.fr
dig @localhost -x 10.10.20.81 +short`,
    'adm-ql01': `dig billetterie.aurora-sport.fr
host 10.10.20.81`,
  },
  solOrder: ['srv-dns01', 'adm-ql01'],
},
// =================================================================== 3
{
  id: 'netsvc-3', n: 3, title: 'De ISC à Kea : le DHCP du siège', level: 'Fondation', mins: 25,
  brief: `<p>Le DHCP du VLAN 10 tourne encore sur <b>isc-dhcp-server</b>, installé en 2017 et <b>plus maintenu par l'ISC depuis fin 2022</b>. Pire : il distribue un seul serveur DNS, le contrôleur de domaine, et des baux de huit jours. Sur <b>srv-dhcp01</b>, Ondalis a posé Kea 2.6 avec un squelette vide.</p>
<p>Configure Kea pour remplacer l'ancien serveur, sans coupure inutile :</p>
<ul><li>sous-réseau <code>10.10.10.0/24</code> (identifiant 10), plage <code>10.10.10.100 - 10.10.10.199</code>, écoute sur <code>ens18</code> ;</li>
<li>options : passerelle (3) <code>10.10.10.1</code>, DNS (6) <code>10.10.20.53, 10.10.20.54</code>, domaine (15) <code>aurora.local</code>, NTP (42) <code>10.10.20.53, 10.10.20.54</code> ;</li>
<li>réservation de l'imprimante <b>imp-rh01</b> (<code>00:1b:a9:4c:21:07</code>) sur <code>10.10.10.250</code>, adresse déjà connue de tous les postes RH ;</li>
<li>arrêt et désactivation de l'ancien service, démarrage et activation de Kea.</li></ul>
<p>Le relais <code>ip helper-address 10.10.20.67</code> est déjà en place sur rt-siege. Termine en renouvelant le bail d'<b>adm-ql01</b>.</p>`,
  routers: { 'srv-dhcp01': {}, 'adm-ql01': {} },
  firstWindow: 't:srv-dhcp01',
  net: { devs: ['rt-siege', 'srv-dns01', 'srv-dns02', 'srv-dhcp01', 'SRV-AD01', 'adm-ql01'], ios: { 'rt-siege': RT_SIEGE() }, clients: [IMP],
    hosts: { 'srv-dhcp01': { files: { '/etc/kea/kea-dhcp4.conf': N.KEA_SKEL, '/etc/dhcp/dhcpd.conf': N.DHCPD_OLD }, svc: { 'kea-dhcp4-server': { active: 'inactive', enabled: false }, 'isc-dhcp-server': { active: 'active', enabled: true } } } } },
  segs: { v10: [200, 150], v20: [560, 150] },
  pos: { 'rt-siege': [380, 55], 'adm-ql01': [150, 235], 'srv-dhcp01': [470, 235], 'srv-dns01': [600, 235], 'srv-dns02': [720, 235], 'SRV-AD01': [660, 60] },
  objectives: [
    { t: 'isc-dhcp-server est arrêté et désactivé', c: (L, a) => !a.svc(L, 'srv-dhcp01', 'isc-dhcp-server') && !a.enabled(L, 'srv-dhcp01', 'isc-dhcp-server') },
    { t: 'Kea est actif, activé au démarrage, écoute sur ens18 et sert 10.10.10.0/24 (.100 à .199)', c: (L, a) => { const k = a.kea(L, 'srv-dhcp01'); const s = k && k.subs.find(x => x.net === '10.10.10.0/24'); return a.svc(L, 'srv-dhcp01', 'kea-dhcp4-server') && a.enabled(L, 'srv-dhcp01', 'kea-dhcp4-server') && k.ifs.includes('ens18') && !!s && s.pools.some(([x, y]) => x === N.ip4('10.10.10.100') && y === N.ip4('10.10.10.199')); } },
    { t: 'Un client du VLAN 10 reçoit passerelle, DNS .53/.54, domaine aurora.local et NTP', c: (L, a) => { const o = a.offer(L, 'v10'); return !!o && o.by === 'kea' && o.gw === '10.10.10.1' && JSON.stringify(o.dns) === JSON.stringify(['10.10.20.53', '10.10.20.54']) && o.dom === 'aurora.local' && has(o.ntp, ['10.10.20.53', '10.10.20.54']); } },
    { t: 'imp-rh01 reçoit sa réservation 10.10.10.250 de Kea', c: (L, a) => { const l = a.lease(L, 'imp-rh01'); return !!l && l.by === 'kea' && l.ip === '10.10.10.250'; } },
    { t: 'Configuration validée par kea-dhcp4 -t', c: (L, a) => ev(L, 'kea-t', e => e.d === 'srv-dhcp01' && e.ok) },
    { t: 'adm-ql01 a renouvelé son bail auprès de Kea et utilise les DNS .53/.54', c: (L, a) => { const l = a.lease(L, 'adm-ql01'); return !!l && l.by === 'kea' && JSON.stringify(N.linkDns(L.D['adm-ql01'])) === JSON.stringify(['10.10.20.53', '10.10.20.54']); } },
  ],
  hints: [
    'Observe l\'existant : <code>systemctl status isc-dhcp-server kea-dhcp4-server</code>, puis <code>sudo cat /etc/kea/kea-dhcp4.conf</code> (le fichier n\'est lisible que par root). Kea refusera de démarrer tant que l\'ancien serveur occupe le port 67.',
    'La configuration Kea est du JSON (commentaires <code>//</code> autorisés). Dans <code>"Dhcp4"</code> : <code>"interfaces-config": { "interfaces": [ "ens18" ] }</code>, puis <code>"subnet4": [ { "id": 10, "subnet": "10.10.10.0/24", "pools": [ { "pool": "10.10.10.100 - 10.10.10.199" } ], … } ]</code>.',
    'Les options se déclarent dans <code>"option-data"</code> (globales ou par sous-réseau) : <code>{ "name": "routers", "data": "10.10.10.1" }</code>, <code>domain-name-servers</code>, <code>domain-name</code>, <code>ntp-servers</code>. La réservation : <code>"reservations": [ { "hw-address": "00:1b:a9:4c:21:07", "ip-address": "10.10.10.250", "hostname": "imp-rh01" } ]</code>.',
    'Valide avec <code>sudo kea-dhcp4 -t /etc/kea/kea-dhcp4.conf</code>, puis <code>sudo systemctl disable --now isc-dhcp-server</code> et <code>sudo systemctl enable --now kea-dhcp4-server</code>. Sur adm-ql01 : <code>sudo networkctl renew ens18</code> puis <code>networkctl status ens18</code>.',
  ],
  solution: {
    'srv-dhcp01': `systemctl status isc-dhcp-server
sudo cat /etc/kea/kea-dhcp4.conf
sudo tee /etc/kea/kea-dhcp4.conf <<'EOF'
// Kea DHCPv4 — srv-dhcp01 (Aurora)
{
"Dhcp4": {
    "interfaces-config": {
        "interfaces": [ "ens18" ]
    },
    "control-socket": {
        "socket-type": "unix",
        "socket-name": "/run/kea/kea4-ctrl-socket"
    },
    "lease-database": {
        "type": "memfile",
        "lfc-interval": 3600
    },
    "valid-lifetime": 86400,
    "option-data": [
        { "name": "domain-name-servers", "data": "10.10.20.53, 10.10.20.54" },
        { "name": "domain-name", "data": "aurora.local" },
        { "name": "ntp-servers", "data": "10.10.20.53, 10.10.20.54" }
    ],
    "subnet4": [
        {
            "id": 10,
            "subnet": "10.10.10.0/24",
            "pools": [ { "pool": "10.10.10.100 - 10.10.10.199" } ],
            "option-data": [
                { "name": "routers", "data": "10.10.10.1" }
            ],
            "reservations": [
                { "hw-address": "00:1b:a9:4c:21:07", "ip-address": "10.10.10.250", "hostname": "imp-rh01" }
            ]
        }
    ]
}
}
EOF
sudo kea-dhcp4 -t /etc/kea/kea-dhcp4.conf
sudo systemctl disable --now isc-dhcp-server
sudo systemctl enable --now kea-dhcp4-server
systemctl status kea-dhcp4-server
sudo journalctl -u kea-dhcp4-server -n 12`,
    'adm-ql01': `networkctl status ens18
sudo networkctl renew ens18
networkctl status ens18
resolvectl status`,
  },
  solOrder: ['srv-dhcp01', 'adm-ql01'],
},
// =================================================================== 4
{
  id: 'netsvc-4', n: 4, title: 'Les bornes du stade restent muettes', level: 'Intermédiaire', mins: 25,
  brief: `<p>Samedi, match à 18 h. À 14 h, le responsable billetterie appelle : les <b>seize nouvelles bornes</b> du VLAN 40 démarrent, mais restent sur une adresse en <code>169.254.x.x</code>. Elles sont derrière <b>rt-stade</b>, relié au siège par un lien de transit.</p>
<p>Deux constats rapides dans le ticket d'Ondalis : « on a changé l'IP du serveur DHCP en septembre » et « la saison dernière, on avait mis des baux d'un mois pour les terminaux portables ».</p>
<ul><li>remets le <b>relais DHCP</b> de <code>Gi0/0/1</code> sur le bon serveur (<code>10.10.20.67</code>) et sauvegarde la configuration ;</li>
<li>sur <b>srv-dhcp01</b>, comprends pourquoi Kea ne sert pas les bornes et corrige la configuration du sous-réseau 40 : une plage d'au moins 150 adresses, qui <b>n'empiète pas</b> sur les équipements fixes du stade (<code>.20</code> guichets, <code>.21</code> portiques, <code>.53</code> DNS de l'automate), et un bail de <b>4 heures maximum</b> ;</li>
<li>applique la nouvelle configuration sans redémarrer brutalement le service.</li></ul>`,
  routers: { 'rt-stade': {}, 'srv-dhcp01': {} },
  firstWindow: 't:rt-stade',
  net: { devs: ['rt-siege', 'rt-stade', 'srv-dns01', 'srv-dhcp01'], ios: { 'rt-siege': RT_SIEGE(), 'rt-stade': RT_STADE('10.10.20.76') }, clients: bornes(),
    hosts: { 'srv-dhcp01': { files: { '/etc/kea/kea-dhcp4.conf': N.keaProd({ pool40: '10.10.40.100 - 10.10.40.120', v40life: 2592000 }) } } },
    setup: (L) => { const d = L.D['srv-dhcp01']; for (let i = 0; i < 21; i++) d.leases.push({ ip: '10.10.40.' + (100 + i), mac: `00:1d:0f:7a:00:${hex(i + 1)}`, sid: 40, valid: 2592000, exp: 86400 * (6 + (i * 7) % 19), host: 'term-' + pad(i + 1), st: 0 }); } },
  segs: { v20: [560, 150], v40: [160, 150] },
  pos: { 'rt-siege': [470, 55], 'rt-stade': [250, 55], 'srv-dhcp01': [520, 235], 'srv-dns01': [660, 235] },
  objectives: [
    { t: 'rt-stade relaie le DHCP du VLAN 40 vers 10.10.20.67, sans l\'ancienne adresse', c: (L, a) => { const i = L.D['rt-stade'].ifs['GigabitEthernet0/0/1']; return i.helpers.includes('10.10.20.67') && !i.helpers.includes('10.10.20.76'); } },
    { t: 'Plage du VLAN 40 : au moins 150 adresses, sans .20, .21 ni .53', c: (L, a) => { const k = a.kea(L, 'srv-dhcp01'); const s = k && k.subs.find(x => x.net === '10.10.40.0/24'); if (!s) return false; const inP = ip => s.pools.some(([x, y]) => N.ip4(ip) >= x && N.ip4(ip) <= y); return N.poolSize(s) >= 150 && !['10.10.40.1', '10.10.40.20', '10.10.40.21', '10.10.40.53'].some(inP); } },
    { t: 'Bail du VLAN 40 ramené à 4 heures maximum', c: (L, a) => { const k = a.kea(L, 'srv-dhcp01'); const s = k && k.subs.find(x => x.net === '10.10.40.0/24'); return !!s && (s.valid != null ? s.valid : k.valid) <= 14400; } },
    { t: 'Les 16 bornes ont une adresse de Kea dans 10.10.40.0/24, passerelle 10.10.40.1', c: (L, a) => L.cl.filter(c => c.id.startsWith('borne')).every(c => c.lease && c.lease.by === 'kea' && c.lease.ip.startsWith('10.10.40.') && c.lease.gw === '10.10.40.1') },
    { t: 'rt-stade joint srv-dhcp01 (ping 10.10.20.67 réussi)', c: (L, a) => ev(L, 'ios-ping', e => e.d === 'rt-stade' && e.ip === '10.10.20.67' && e.ok) },
    { t: 'Configuration de rt-stade sauvegardée', c: (L, a) => L.D['rt-stade'].saved && L.D['rt-stade'].ifs['GigabitEthernet0/0/1'].helpers.includes('10.10.20.67') },
  ],
  hints: [
    'Sur rt-stade : <code>enable</code>, puis <code>show ip interface g0/0/1 | include Helper</code>. Le relais transforme le broadcast DHCP en unicast vers l\'adresse indiquée : si elle est fausse, aucun serveur n\'entend les bornes.',
    'En configuration d\'interface : <code>no ip helper-address 10.10.20.76</code> puis <code>ip helper-address 10.10.20.67</code>. Vérifie le chemin avec <code>ping 10.10.20.67</code> et n\'oublie pas <code>write memory</code>.',
    'Sur srv-dhcp01, le journal raconte la suite : <code>sudo journalctl -u kea-dhcp4-server -n 15</code> (cherche <code>ALLOC_ENGINE_V4_ALLOC_FAIL</code>). Compte les baux du sous-réseau 40 : <code>sudo grep -c \',40,\' /var/lib/kea/kea-leases4.csv</code>. Les vieux terminaux occupent toute la plage pour un mois.',
    'Corrige avec <code>sudo sed -i</code> la plage (<code>"10.10.40.100 - 10.10.40.250"</code>) et le <code>"valid-lifetime"</code> du sous-réseau (14400), valide avec <code>sudo kea-dhcp4 -t</code>, puis recharge à chaud : <code>echo \'{ "command": "config-reload" }\' | sudo socat UNIX:/run/kea/kea4-ctrl-socket -</code>.',
  ],
  solution: {
    'rt-stade': `enable
show ip interface brief
show running-config interface g0/0/1
configure terminal
interface g0/0/1
no ip helper-address 10.10.20.76
ip helper-address 10.10.20.67
end
show ip interface g0/0/1 | include Helper
ping 10.10.20.67
write memory`,
    'srv-dhcp01': `sudo journalctl -u kea-dhcp4-server -n 15
sudo grep -c ',40,' /var/lib/kea/kea-leases4.csv
sudo grep -n -A 6 '"id": 40' /etc/kea/kea-dhcp4.conf
sudo sed -i 's/"pool": "10.10.40.100 - 10.10.40.120"/"pool": "10.10.40.100 - 10.10.40.250"/' /etc/kea/kea-dhcp4.conf
sudo sed -i 's/"valid-lifetime": 2592000/"valid-lifetime": 14400/' /etc/kea/kea-dhcp4.conf
sudo kea-dhcp4 -t /etc/kea/kea-dhcp4.conf
echo '{ "command": "config-reload" }' | sudo socat UNIX:/run/kea/kea4-ctrl-socket -
sudo journalctl -u kea-dhcp4-server -n 8
sudo tail -n 5 /var/lib/kea/kea-leases4.csv`,
  },
  solOrder: ['rt-stade', 'srv-dhcp01'],
},
// =================================================================== 5
{
  id: 'netsvc-5', n: 5, title: 'Sept minutes d\'avance', level: 'Intermédiaire', mins: 30,
  brief: `<p>Mardi matin, le Service Desk croule : « Votre mot de passe est incorrect », « La relation d'approbation a échoué », Outlook redemande ses identifiants. Hugo a vérifié trois comptes : les mots de passe sont bons. Sur <b>adm-ql01</b>, <code>kinit</code> répond <code>Clock skew too great</code>.</p>
<p>Kerberos tolère <b>5 minutes</b> d'écart d'horloge par défaut. Remets toute la chaîne du temps d'Aurora d'aplomb :</p>
<ul><li><b>srv-dns01</b> se synchronise sur Internet mais ne sert l'heure à personne : autorise le réseau <code>10.10.0.0/16</code> ;</li>
<li><b>SRV-AD01</b>, émulateur PDC du domaine, tient son heure de l'hôte Hyper-V (qui avance) : coupe ce fournisseur et fais-le pointer sur <code>10.10.20.53</code> et <code>10.10.20.54</code> ;</li>
<li><b>rt-siege</b> n'a aucune source NTP : ses journaux sont faux, ajoute les deux serveurs internes ;</li>
<li><b>adm-ql01</b> cherche un pool public injoignable depuis le VLAN 10 : fais-le pointer sur les serveurs internes, puis prouve que Kerberos fonctionne (<code>kinit</code>, mot de passe de lab <code>Aurora-Lab-2026</code>).</li></ul>`,
  routers: { 'srv-dns01': {}, 'SRV-AD01': {}, 'rt-siege': {}, 'adm-ql01': {} },
  firstWindow: 't:adm-ql01',
  net: { devs: ['rt-siege', 'srv-dns01', 'srv-dns02', 'SRV-AD01', 'SRV-AD02', 'srv-dhcp01', 'adm-ql01'], ios: { 'rt-siege': RT_SIEGE() },
    hosts: { 'adm-ql01': { off: 38.4 }, 'SRV-AD01': { set: d => { Object.assign(d.w32, { vmic: true, host: 421.3, src: 'VM IC Time Synchronization Provider' }); d.off = 421.3; } }, 'SRV-AD02': { set: d => { d.off = 421.3; } } } },
  segs: { v10: [180, 150], v20: [560, 150] },
  pos: { 'rt-siege': [380, 55], 'adm-ql01': [150, 235], 'srv-dns01': [440, 235], 'srv-dns02': [560, 235], 'srv-dhcp01': [680, 235], 'SRV-AD01': [610, 55], 'SRV-AD02': [715, 120] },
  objectives: [
    { t: 'srv-dns01 sert l\'heure au réseau interne (allow 10.10.0.0/16)', c: (L, a) => { const d = L.D['srv-dns01']; return a.svc(L, 'srv-dns01', 'chrony') && !!d.chr && d.chr.cfg.allow.some(x => N.inNet('10.10.10.42', x.n, x.l) && N.inNet('10.10.20.10', x.n, x.l)) && d.ntp.st < 16; } },
    { t: 'adm-ql01 est synchronisé (^*) sur 10.10.20.53 ou .54, à moins d\'une seconde', c: (L, a) => { const n = a.ntp(L, 'adm-ql01'); return !!n && n.best >= 0 && ['10.10.20.53', '10.10.20.54'].includes(n.srcs[n.best].ip) && Math.abs(L.D['adm-ql01'].off) < 1; } },
    { t: 'SRV-AD01 n\'écoute plus l\'hôte Hyper-V (VMICTimeProvider désactivé)', c: (L, a) => !L.D['SRV-AD01'].w32.vmic },
    { t: 'SRV-AD01 se synchronise en NTP sur 10.10.20.53/.54 et dérive de moins d\'une seconde', c: (L, a) => { const w = L.D['SRV-AD01'].w32; return w.type === 'NTP' && /10\.10\.20\.5[34]/.test(w.peers) && /10\.10\.20\.5[34]/.test(w.src) && Math.abs(L.D['SRV-AD01'].off) < 1; } },
    { t: 'rt-siege synchronisé en NTP sur un serveur interne', c: (L, a) => ['10.10.20.53', '10.10.20.54'].includes(L.D['rt-siege'].ntpSync) && L.D['rt-siege'].saved },
    { t: 'Kerberos rétabli : kinit réussi depuis adm-ql01', c: (L, a) => ev(L, 'kinit', e => e.d === 'adm-ql01' && e.ok) },
  ],
  hints: [
    'Mesure avant d\'agir : <code>timedatectl</code> et <code>chronyc sources</code> sur adm-ql01 (des <code>^?</code> = sources injoignables), <code>w32tm /query /source</code> et <code>w32tm /query /status</code> sur SRV-AD01, <code>show clock</code> sur rt-siege (l\'astérisque signifie « heure non fiable »).',
    'chrony ne sert aucun client tant qu\'une directive <code>allow</code> ne l\'autorise pas. Sur Debian, les fichiers <code>*.conf</code> de <code>/etc/chrony/conf.d/</code> sont lus au démarrage : <code>echo \'allow 10.10.0.0/16\' | sudo tee /etc/chrony/conf.d/aurora-serveur.conf</code> puis <code>sudo systemctl restart chrony</code>.',
    'Sur SRV-AD01 : <code>Set-ItemProperty -Path HKLM:\\SYSTEM\\CurrentControlSet\\Services\\W32Time\\TimeProviders\\VMICTimeProvider -Name Enabled -Value 0</code>, puis <code>w32tm /config /manualpeerlist:"10.10.20.53,0x8 10.10.20.54,0x8" /syncfromflags:manual /reliable:yes /update</code>, <code>Restart-Service w32time</code> et <code>w32tm /resync /force</code>.',
    'Sur rt-siege : <code>ntp server 10.10.20.53 prefer</code> et <code>ntp server 10.10.20.54</code>, <code>show ntp associations</code>, <code>write memory</code>. Sur adm-ql01 : commente le <code>pool</code>, écris <code>server 10.10.20.53 iburst</code> et <code>server 10.10.20.54 iburst</code> dans <code>/etc/chrony/sources.d/aurora.sources</code>, redémarre chrony, puis <code>kinit</code>.',
  ],
  solution: {
    'srv-dns01': `chronyc tracking
chronyc sources
echo 'allow 10.10.0.0/16' | sudo tee /etc/chrony/conf.d/aurora-serveur.conf
sudo systemctl restart chrony
chronyc sources
chronyc tracking`,
    'SRV-AD01': `w32tm /query /source
w32tm /query /status
Get-ItemProperty -Path HKLM:\\SYSTEM\\CurrentControlSet\\Services\\W32Time\\TimeProviders\\VMICTimeProvider
Set-ItemProperty -Path HKLM:\\SYSTEM\\CurrentControlSet\\Services\\W32Time\\TimeProviders\\VMICTimeProvider -Name Enabled -Value 0
w32tm /config /manualpeerlist:"10.10.20.53,0x8 10.10.20.54,0x8" /syncfromflags:manual /reliable:yes /update
Restart-Service w32time
w32tm /resync /force
w32tm /query /status
w32tm /stripchart /computer:10.10.20.53 /samples:3 /dataonly`,
    'rt-siege': `enable
show clock
configure terminal
ntp server 10.10.20.53 prefer
ntp server 10.10.20.54
end
show ntp associations
show clock
write memory`,
    'adm-ql01': `timedatectl
chronyc sources
sudo sed -i 's/^pool 2.debian.pool.ntp.org iburst/#pool 2.debian.pool.ntp.org iburst/' /etc/chrony/chrony.conf
echo 'server 10.10.20.53 iburst' | sudo tee /etc/chrony/sources.d/aurora.sources
echo 'server 10.10.20.54 iburst' | sudo tee -a /etc/chrony/sources.d/aurora.sources
sudo systemctl restart chrony
chronyc sources -v
chronyc tracking
timedatectl
kinit quentin
Aurora-Lab-2026
klist`,
  },
  solOrder: ['srv-dns01', 'SRV-AD01', 'rt-siege', 'adm-ql01'],
},
// =================================================================== 6
{
  id: 'netsvc-6', n: 6, title: 'Côté Windows : SRV-AD01', level: 'Intermédiaire', mins: 30,
  brief: `<p>Karim veut que tu reprennes en main la partie Windows de SRV-AD01, en PowerShell, sans la console graphique : tout doit pouvoir être rejoué et relu dans un ticket.</p>
<ul><li><b>Ondalis</b> expose son API interne <code>api.ondalis.lan</code> à travers le VPN. Leur DNS est <code>172.16.90.53</code>. Crée un <b>redirecteur conditionnel</b> répliqué dans toute la forêt ;</li>
<li><code>srv-print01</code> a été migré de <code>10.10.20.31</code> vers <code>10.10.20.35</code> il y a trois mois et le vieil enregistrement résiste. Corrige-le. Le poste <code>pc-accueil02</code>, retiré en octobre, encombre encore la zone : supprime-le, puis active le <b>vieillissement</b> de la zone et le <b>nettoyage</b> du serveur pour que ça ne se reproduise plus ;</li>
<li>la <b>boutique</b> (VLAN 50) ouvre samedi. Le rôle DHCP est installé mais jamais autorisé. Autorise-le, crée l'étendue <code>10.10.50.50 - 10.10.50.200</code> (bail d'un jour, passerelle <code>10.10.50.1</code>, DNS <code>10.10.20.10</code> et <code>10.10.20.11</code>, domaine <code>aurora.local</code>), réserve <code>10.10.50.60</code> à l'imprimante de tickets <b>imp-bout01</b> (<code>00-17-c8-3a-90-12</code>) et configure le <b>basculement</b> en équilibrage de charge 50/50 avec SRV-AD02.</li></ul>`,
  routers: { 'SRV-AD01': {} },
  firstWindow: 't:SRV-AD01',
  net: { devs: ['rt-siege', 'SRV-AD01', 'SRV-AD02', 'srv-dns01'], ios: { 'rt-siege': RT_SIEGE() }, clients: caisses(),
    hosts: { 'SRV-AD01': { set: d => { d.dhcp.auth = false; } } } },
  segs: { v20: [520, 150], v50: [170, 150] },
  pos: { 'rt-siege': [340, 55], 'SRV-AD01': [430, 235], 'SRV-AD02': [570, 235], 'srv-dns01': [700, 235] },
  objectives: [
    { t: 'SRV-AD01 résout api.ondalis.lan (172.16.90.21) via un redirecteur conditionnel', c: (L, a) => { const z = Object.values(L.D['SRV-AD01'].dns.zones).find(x => x.name === 'ondalis.lan'); return !!z && z.type === 'Forwarder' && N.query(L, L.D['SRV-AD01'], '127.0.0.1', 'api.ondalis.lan', 'A', {}).an.some(x => x.data === '172.16.90.21'); } },
    { t: 'srv-print01.aurora.local ne renvoie plus que 10.10.20.35', c: (L, a) => { const z = L.D['SRV-AD01'].dns.zones['aurora.local']; const r = z.recs.filter(x => x.name === 'srv-print01' && x.type === 'A').map(x => x.data); return r.length === 1 && r[0] === '10.10.20.35'; } },
    { t: 'pc-accueil02 supprimé, vieillissement de la zone et nettoyage du serveur activés', c: (L, a) => { const d = L.D['SRV-AD01'], z = d.dns.zones['aurora.local']; return !z.recs.some(x => x.name === 'pc-accueil02') && z.aging && d.dns.scav.on; } },
    { t: 'Serveur DHCP autorisé ; étendue 10.10.50.0 active avec passerelle, DNS et domaine', c: (L, a) => { const d = L.D['SRV-AD01'], s = d.dhcp.scopes['10.10.50.0']; const o = s ? Object.assign({}, d.dhcp.sopts, s.opts) : {}; return d.dhcp.auth && !!s && s.state === 'Active' && s.start === '10.10.50.50' && s.end === '10.10.50.200' && (o[3] || [])[0] === '10.10.50.1' && has(o[6], ['10.10.20.10', '10.10.20.11']) && o[15] === 'aurora.local' && s.lease <= 86400; } },
    { t: 'imp-bout01 obtient sa réservation 10.10.50.60', c: (L, a) => { const l = a.lease(L, 'imp-bout01'); return !!l && l.by === 'win' && l.ip === '10.10.50.60'; } },
    { t: 'Basculement en équilibrage de charge 50/50 avec SRV-AD02', c: (L, a) => { const f = Object.values(L.D['SRV-AD01'].dhcp.fo).find(x => x.scopes.includes('10.10.50.0')); return !!f && f.partner === 'SRV-AD02' && f.mode === 'LoadBalance' && f.lb === 50 && !!L.D['SRV-AD02'].dhcp.scopes['10.10.50.0']; } },
    { t: 'Les 4 caisses de la boutique ont une adresse de l\'étendue', c: (L, a) => allLeased(L, 'caisse', 'win') && L.cl.filter(c => c.id.startsWith('caisse')).every(c => c.lease.gw === '10.10.50.1') },
  ],
  hints: [
    'Fais l\'inventaire : <code>Get-DnsServerZone</code>, <code>Get-DnsServerResourceRecord -ZoneName aurora.local -RRType A</code>, <code>Get-DhcpServerInDC</code>, <code>Get-DhcpServerv4Scope</code>. Un serveur DHCP Windows non autorisé dans l\'AD ne répond à personne : c\'est une protection, pas une panne.',
    'Redirecteur : <code>Add-DnsServerConditionalForwarderZone -Name ondalis.lan -MasterServers 172.16.90.53 -ReplicationScope Forest</code>, puis <code>Resolve-DnsName api.ondalis.lan</code>.',
    'Enregistrements : <code>Remove-DnsServerResourceRecord -ZoneName aurora.local -Name srv-print01 -RRType A -RecordData 10.10.20.31 -Force</code>, puis <code>Add-DnsServerResourceRecordA</code>. Vieillissement : <code>Set-DnsServerZoneAging -Name aurora.local -Aging $true</code> et <code>Set-DnsServerScavenging -ScavengingState $true -ScavengingInterval 7.00:00:00</code>. Le nettoyage ne supprimera rien avant la date <code>AvailForScavengeTime</code> : supprime pc-accueil02 à la main.',
    'DHCP : <code>Add-DhcpServerInDC</code>, <code>Add-DhcpServerv4Scope -Name Boutique -StartRange … -EndRange … -SubnetMask 255.255.255.0 -LeaseDuration 1.00:00:00</code>, <code>Set-DhcpServerv4OptionValue -ScopeId 10.10.50.0 -Router … -DnsServer …,… -DnsDomain aurora.local</code>, <code>Add-DhcpServerv4Reservation</code>, puis <code>Add-DhcpServerv4Failover -Name … -PartnerServer SRV-AD02.aurora.local -ScopeId 10.10.50.0 -LoadBalancePercent 50 -SharedSecret …</code>.',
  ],
  solution: {
    'SRV-AD01': `Get-DnsServerZone
Get-DnsServerForwarder
Add-DnsServerConditionalForwarderZone -Name ondalis.lan -MasterServers 172.16.90.53 -ReplicationScope Forest
Resolve-DnsName api.ondalis.lan
Get-DnsServerResourceRecord -ZoneName aurora.local -RRType A
Remove-DnsServerResourceRecord -ZoneName aurora.local -Name srv-print01 -RRType A -RecordData 10.10.20.31 -Force
Add-DnsServerResourceRecordA -ZoneName aurora.local -Name srv-print01 -IPv4Address 10.10.20.35 -TimeToLive 01:00:00
Remove-DnsServerResourceRecord -ZoneName aurora.local -Name pc-accueil02 -RRType A -Force
Set-DnsServerZoneAging -Name aurora.local -Aging $true
Set-DnsServerScavenging -ScavengingState $true -ScavengingInterval 7.00:00:00
Get-DnsServerZoneAging -Name aurora.local
Resolve-DnsName srv-print01
Get-DhcpServerInDC
Add-DhcpServerInDC -DnsName SRV-AD01.aurora.local -IPAddress 10.10.20.10
Add-DhcpServerv4Scope -Name "Boutique" -StartRange 10.10.50.50 -EndRange 10.10.50.200 -SubnetMask 255.255.255.0 -LeaseDuration 1.00:00:00 -State Active
Set-DhcpServerv4OptionValue -ScopeId 10.10.50.0 -Router 10.10.50.1 -DnsServer 10.10.20.10,10.10.20.11 -DnsDomain aurora.local
Add-DhcpServerv4Reservation -ScopeId 10.10.50.0 -IPAddress 10.10.50.60 -ClientId 00-17-c8-3a-90-12 -Name imp-bout01
Add-DhcpServerv4Failover -Name "AD01-AD02-Boutique" -PartnerServer SRV-AD02.aurora.local -ScopeId 10.10.50.0 -LoadBalancePercent 50 -SharedSecret "Bascule-Boutique-2026" -AutoStateTransition $true -StateSwitchInterval 01:00:00
Get-DhcpServerv4Failover
Get-DhcpServerv4ScopeStatistics
Get-DhcpServerv4Lease -ScopeId 10.10.50.0`,
  },
},
// =================================================================== 7
{
  id: 'netsvc-7', n: 7, title: 'Deux de chaque', level: 'Avancé', mins: 40,
  brief: `<p>Audit de résilience : « un seul serveur DNS faisant autorité, un seul serveur DHCP ; la panne d'une VM arrête le siège ». Tu as les deux machines de secours, <b>srv-dns02</b> et <b>srv-dhcp02</b>, installées mais vides.</p>
<p><b>DNS</b> : fais de srv-dns02 le <b>secondaire</b> des zones <code>aurora-sport.fr</code> et <code>20.10.10.in-addr.arpa</code>. Les transferts doivent être <b>signés par une clé TSIG</b> (<code>xfer-aurora</code>, HMAC-SHA256) : un transfert sans clé doit être refusé. Publie <code>ns2.aurora-sport.fr</code> (<code>10.10.20.54</code>) dans la zone et fais en sorte que le primaire <b>notifie</b> le secondaire à chaque changement.</p>
<p><b>DHCP</b> : mets Kea en <b>haute disponibilité</b>, mode <code>hot-standby</code> : srv-dhcp01 primaire, srv-dhcp02 en attente, les deux joignables sur le port 8001, avec la bibliothèque <code>lease_cmds</code> pour la synchronisation des baux. Le relais de rt-siege pointe déjà vers les deux serveurs.</p>`,
  routers: { 'srv-dns01': {}, 'srv-dns02': {}, 'srv-dhcp01': {}, 'srv-dhcp02': {} },
  firstWindow: 't:srv-dns01',
  net: { devs: ['rt-siege', 'srv-dns01', 'srv-dns02', 'srv-dhcp01', 'srv-dhcp02', 'SRV-AD01'], ios: { 'rt-siege': RT_SIEGE({ ha: true }) }, clients: [IMP, PC('pc-compta01', 1), PC('pc-compta02', 2), PC('pc-compta03', 3)],
    hosts: {
      'srv-dns01': { files: { '/etc/bind/zones/db.aurora-sport.fr': N.zoneFwd({ serial: '2026121601', web02: true, billet: '300 IN CNAME web02' }), '/etc/bind/zones/db.10.10.20': N.zoneRev({ serial: '2026121601', ptr81: true }) } },
      'srv-dhcp02': { files: { '/etc/kea/kea-dhcp4.conf': N.KEA_SKEL.replace('srv-dhcp01', 'srv-dhcp02') }, svc: { 'kea-dhcp4-server': { active: 'inactive', enabled: false } } },
    } },
  segs: { v10: [170, 150], v20: [540, 150] },
  pos: { 'rt-siege': [350, 55], 'srv-dns01': [400, 235], 'srv-dns02': [510, 235], 'srv-dhcp01': [620, 235], 'srv-dhcp02': [725, 235], 'SRV-AD01': [680, 55] },
  objectives: [
    { t: 'srv-dns02 sert aurora-sport.fr en secondaire, même numéro de série que le primaire', c: (L, a) => { const p = a.zone(L, 'srv-dns01', 'aurora-sport.fr'), s = a.zone(L, 'srv-dns02', 'aurora-sport.fr'); return !!s && s.type === 'secondary' && s.loaded && !!p && s.serial === p.serial && p.serial > 2026121601; } },
    { t: 'srv-dns02 sert 20.10.10.in-addr.arpa en secondaire, à jour', c: (L, a) => { const p = a.zone(L, 'srv-dns01', '20.10.10.in-addr.arpa'), s = a.zone(L, 'srv-dns02', '20.10.10.in-addr.arpa'); return !!s && s.type === 'secondary' && s.loaded && !!p && s.serial === p.serial; } },
    { t: 'Transferts signés par TSIG : le primaire refuse un AXFR sans clé', c: (L, a) => { const P = L.D['srv-dns01']; const V = N.pickView(P, '10.10.20.54', null); const Z = V && V.zones['aurora-sport.fr']; const list = Z && (Z.allowXfer || V.o.allowXfer); return !!list && list.every(e => e.k === 'key' || e.k === 'none' || e.neg) && ev(L, 'xfer', e => e.to === 'srv-dns02' && e.ok && e.key === 'xfer-aurora'); } },
    { t: 'ns2.aurora-sport.fr (10.10.20.54) publié comme serveur de la zone', c: (L, a) => zrec(L, 'srv-dns01', 'aurora-sport.fr', 'aurora-sport.fr', 'NS').includes('ns2.aurora-sport.fr.') && zrec(L, 'srv-dns01', 'aurora-sport.fr', 'ns2.aurora-sport.fr', 'A').includes('10.10.20.54') },
    { t: 'Le secondaire a été mis à jour par une notification (NOTIFY) du primaire', c: (L, a) => ev(L, 'xfer', e => e.to === 'srv-dns02' && e.ok && e.via === 'notify') },
    { t: 'Kea en hot-standby sur les deux serveurs', c: (L, a) => { const h1 = a.ha(L, 'srv-dhcp01'), h2 = a.ha(L, 'srv-dhcp02'); return !!h1 && !!h2 && h1.state === 'hot-standby' && h2.state === 'hot-standby' && h1.role === 'primary' && h2.role === 'standby'; } },
    { t: 'srv-dhcp02 détient une copie des baux du VLAN 10', c: (L, a) => { const n = d => L.D[d].leases.filter(l => l.sid === 10 && l.exp > L.t).length; return a.svc(L, 'srv-dhcp02', 'kea-dhcp4-server') && n('srv-dhcp01') > 0 && n('srv-dhcp02') >= n('srv-dhcp01'); } },
  ],
  hints: [
    'Clé TSIG : <code>tsig-keygen -a hmac-sha256 xfer-aurora | sudo tee /etc/bind/xfer-aurora.key</code>, puis <code>include "/etc/bind/xfer-aurora.key";</code> dans <code>named.conf.local</code>. Dans chaque zone primaire : <code>allow-transfer { key xfer-aurora; };</code> et <code>also-notify { 10.10.20.54; };</code>.',
    'Ajoute <code>IN NS ns2.aurora-sport.fr.</code>, <code>ns2 IN A 10.10.20.54</code> (et le PTR <code>54</code>), augmente les séries, <code>named-checkconf -z</code>, <code>rndc reconfig</code> puis <code>rndc reload</code>. Copie la clé : <code>sudo cp /etc/bind/xfer-aurora.key /tmp/ &amp;&amp; sudo chmod 644 /tmp/xfer-aurora.key</code>, puis <code>scp /tmp/xfer-aurora.key quentin@10.10.20.54:/tmp/</code>.',
    'Sur srv-dns02 : <code>sudo install -o root -g bind -m 640 /tmp/xfer-aurora.key /etc/bind/</code>, puis dans <code>named.conf.local</code> : l\'include de la clé, un bloc <code>server 10.10.20.53 { keys { xfer-aurora; }; };</code> et deux zones <code>type secondary; primaries { 10.10.20.53; }; file "/var/cache/bind/…";</code>. Contrôle avec <code>sudo rndc zonestatus aurora-sport.fr</code> et <code>sudo journalctl -u named</code>.',
    'Kea HA : ajoute <code>"hooks-libraries"</code> avec <code>libdhcp_lease_cmds.so</code> et <code>libdhcp_ha.so</code> (paramètres <code>this-server-name</code>, <code>mode</code>, <code>peers</code>). Copie le fichier vers srv-dhcp02 et change seulement <code>this-server-name</code> avec <code>sed</code>. Démarre 02, redémarre 01, puis <code>echo \'{ "command": "ha-heartbeat" }\' | sudo socat UNIX:/run/kea/kea4-ctrl-socket -</code>.',
  ],
  solution: {
    'srv-dns02': `tsig-keygen -a hmac-sha256 xfer-aurora | sudo tee /etc/bind/xfer-aurora.key
sudo chown root:bind /etc/bind/xfer-aurora.key
sudo chmod 640 /etc/bind/xfer-aurora.key
sudo tee /etc/bind/named.conf.local <<'EOF'
//
// srv-dns02 — serveur secondaire d'Aurora
//
include "/etc/bind/xfer-aurora.key";

server 10.10.20.53 {
    keys { xfer-aurora; };
};

zone "aurora-sport.fr" {
    type secondary;
    primaries { 10.10.20.53; };
    file "/var/cache/bind/db.aurora-sport.fr";
};

zone "20.10.10.in-addr.arpa" {
    type secondary;
    primaries { 10.10.20.53; };
    file "/var/cache/bind/db.10.10.20";
};

zone "aurora.local" {
    type forward;
    forward only;
    forwarders { 10.10.20.10; 10.10.20.11; };
};
EOF
sudo named-checkconf
sudo systemctl restart named
sudo journalctl -u named -n 6
sudo cp /etc/bind/xfer-aurora.key /tmp/
sudo chmod 644 /tmp/xfer-aurora.key
scp /tmp/xfer-aurora.key quentin@10.10.20.53:/tmp/
rm /tmp/xfer-aurora.key`,
    'srv-dns01': `sudo install -o root -g bind -m 640 /tmp/xfer-aurora.key /etc/bind/
sudo tee /etc/bind/named.conf.local <<'EOF'
//
// Zones d'Aurora — srv-dns01 (serveur primaire)
//
include "/etc/bind/xfer-aurora.key";

zone "aurora-sport.fr" {
    type primary;
    file "/etc/bind/zones/db.aurora-sport.fr";
    allow-transfer { key xfer-aurora; };
    also-notify { 10.10.20.54; };
};

zone "20.10.10.in-addr.arpa" {
    type primary;
    file "/etc/bind/zones/db.10.10.20";
    allow-transfer { key xfer-aurora; };
    also-notify { 10.10.20.54; };
};

zone "aurora.local" {
    type forward;
    forward only;
    forwarders { 10.10.20.10; 10.10.20.11; };
};
EOF
sudo named-checkconf
sudo rndc reconfig
sudo sed -i 's/2026121601 ;/2026121701 ;/' /etc/bind/zones/db.aurora-sport.fr
sudo sed -i 's/^        IN  NS  ns1.aurora-sport.fr.$/&\\n        IN  NS  ns2.aurora-sport.fr./' /etc/bind/zones/db.aurora-sport.fr
echo 'ns2         IN  A       10.10.20.54' | sudo tee -a /etc/bind/zones/db.aurora-sport.fr
sudo named-checkzone aurora-sport.fr /etc/bind/zones/db.aurora-sport.fr
sudo sed -i 's/2026121601 ;/2026121701 ;/' /etc/bind/zones/db.10.10.20
sudo sed -i 's/^        IN  NS  ns1.aurora-sport.fr.$/&\\n        IN  NS  ns2.aurora-sport.fr./' /etc/bind/zones/db.10.10.20
echo '54      IN  PTR     ns2.aurora-sport.fr.' | sudo tee -a /etc/bind/zones/db.10.10.20
sudo named-checkzone 20.10.10.in-addr.arpa /etc/bind/zones/db.10.10.20
sudo rndc reload
sudo journalctl -u named -n 10
dig @10.10.20.54 aurora-sport.fr SOA +short
dig @10.10.20.53 aurora-sport.fr AXFR`,
    'srv-dhcp01': `sudo tee /etc/kea/kea-dhcp4.conf <<'EOF'
// Kea DHCPv4 — srv-dhcp01 (Aurora), haute disponibilité avec srv-dhcp02
{
"Dhcp4": {
    "interfaces-config": {
        "interfaces": [ "ens18" ]
    },
    "control-socket": {
        "socket-type": "unix",
        "socket-name": "/run/kea/kea4-ctrl-socket"
    },
    "lease-database": {
        "type": "memfile",
        "lfc-interval": 3600
    },
    "valid-lifetime": 86400,
    "option-data": [
        { "name": "domain-name-servers", "data": "10.10.20.53, 10.10.20.54" },
        { "name": "domain-name", "data": "aurora.local" },
        { "name": "ntp-servers", "data": "10.10.20.53, 10.10.20.54" }
    ],
    "hooks-libraries": [
        { "library": "/usr/lib/x86_64-linux-gnu/kea/hooks/libdhcp_lease_cmds.so" },
        {
            "library": "/usr/lib/x86_64-linux-gnu/kea/hooks/libdhcp_ha.so",
            "parameters": {
                "high-availability": [ {
                    "this-server-name": "srv-dhcp01",
                    "mode": "hot-standby",
                    "heartbeat-delay": 10000,
                    "max-response-delay": 60000,
                    "max-ack-delay": 5000,
                    "max-unacked-clients": 5,
                    "multi-threading": { "enable-multi-threading": true, "http-dedicated-listener": true, "http-listener-threads": 0, "http-client-threads": 0 },
                    "peers": [
                        { "name": "srv-dhcp01", "url": "http://10.10.20.67:8001/", "role": "primary" },
                        { "name": "srv-dhcp02", "url": "http://10.10.20.68:8001/", "role": "standby" }
                    ]
                } ]
            }
        }
    ],
    "subnet4": [
        {
            "id": 10,
            "subnet": "10.10.10.0/24",
            "pools": [ { "pool": "10.10.10.100 - 10.10.10.199" } ],
            "option-data": [ { "name": "routers", "data": "10.10.10.1" } ],
            "reservations": [
                { "hw-address": "00:1b:a9:4c:21:07", "ip-address": "10.10.10.250", "hostname": "imp-rh01" }
            ]
        },
        {
            "id": 40,
            "subnet": "10.10.40.0/24",
            "pools": [ { "pool": "10.10.40.100 - 10.10.40.250" } ],
            "valid-lifetime": 14400,
            "option-data": [ { "name": "routers", "data": "10.10.40.1" } ]
        }
    ]
}
}
EOF
sudo kea-dhcp4 -t /etc/kea/kea-dhcp4.conf
sudo systemctl restart kea-dhcp4-server
sudo journalctl -u kea-dhcp4-server -n 4
sudo cp /etc/kea/kea-dhcp4.conf /tmp/kea-dhcp4.conf
sudo chmod 644 /tmp/kea-dhcp4.conf
scp /tmp/kea-dhcp4.conf quentin@10.10.20.68:/tmp/`,
    'srv-dhcp02': `sed 's/"this-server-name": "srv-dhcp01"/"this-server-name": "srv-dhcp02"/' /tmp/kea-dhcp4.conf | sudo tee /etc/kea/kea-dhcp4.conf > /dev/null
sudo grep this-server-name /etc/kea/kea-dhcp4.conf
sudo kea-dhcp4 -t /etc/kea/kea-dhcp4.conf
sudo systemctl enable --now kea-dhcp4-server
sudo journalctl -u kea-dhcp4-server -n 6
echo '{ "command": "ha-heartbeat" }' | sudo socat UNIX:/run/kea/kea4-ctrl-socket -
echo '{ "command": "lease4-get-all" }' | sudo socat UNIX:/run/kea/kea4-ctrl-socket -`,
  },
  solOrder: ['srv-dns02', 'srv-dns01', 'srv-dhcp01', 'srv-dhcp02'],
},
// =================================================================== 8
{
  id: 'netsvc-8', n: 8, title: 'Jour de match', level: 'Avancé', mins: 45,
  brief: `<p>Samedi, 16 h 05. Ouverture des portes à 17 h, 31 000 spectateurs attendus. Le téléphone d'astreinte sonne trois fois en dix minutes :</p>
<ul><li>des postes du siège reçoivent une adresse en <code>192.168.8.x</code> et n'atteignent plus rien ; une salle de réunion a été rééquipée ce matin ;</li>
<li>les invités du <b>Wi-Fi</b> (VLAN 30) se plaignent : « Internet marche, mais pas le portail du stade » ;</li>
<li>les guichets n'ouvrent plus <code>guichets.stade.aurora-sport.fr</code> depuis qu'Ondalis a « nettoyé » la zone ce matin ;</li>
<li>la supervision externe (<b>vps-sonde</b>) signale que <code>srv-dns01</code>, exposé sur <code>203.0.113.53</code> depuis jeudi, répond <b>à n'importe qui</b>, résout des noms Internet pour tout le monde et publie les adresses internes d'Aurora ;</li>
<li>enfin, le secondaire <b>srv-dns02</b>, migré hier sur un nouvel hôte, ne suit plus les modifications du primaire.</li></ul>
<p>Tu as une heure. Dedans, la billetterie doit rester sur <code>10.10.20.81</code> ; dehors, Internet ne doit voir que <code>203.0.113.80</code> et rien d'autre.</p>`,
  routers: { 'sw-acces01': {}, 'adm-ql01': {}, 'srv-dhcp01': {}, 'srv-dns01': {}, 'srv-dns02': {}, 'vps-sonde': {} },
  firstWindow: 't:adm-ql01',
  net: { devs: ['rt-siege', 'sw-acces01', 'srv-dns01', 'srv-dns02', 'srv-dhcp01', 'web01', 'SRV-AD01', 'vps-sonde', 'adm-ql01'], nat53: true,
    ios: { 'rt-siege': RT_SIEGE(), 'sw-acces01': SW },
    clients: [IMP, PC('pc-compta01', 1, 'GigabitEthernet1/0/11'), { id: 'tel-invite01', seg: 'v30', mac: '7a:21:9c:30:00:01', host: 'Galaxy-S24', port: 'GigabitEthernet1/0/40' }, { id: 'tel-invite02', seg: 'v30', mac: '7a:21:9c:30:00:02', host: 'iPhone-de-Lina', port: 'GigabitEthernet1/0/40' }],
    rogue: [{ id: 'box-4g', seg: 'v10', mac: '0c:9d:92:31:5a:e8', port: 'GigabitEthernet1/0/17' }],
    hosts: {
      'srv-dns01': { files: { '/etc/bind/named.conf.options': N.OPTIONS({ openRec: true }), '/etc/bind/named.conf.local': LOCAL01_M7, '/etc/bind/xfer-aurora.key': KEY, '/etc/bind/zones/db.aurora-sport.fr': N.zoneFwd({ serial: '2026121602', ns2: true, web02: true, billet: '300 IN CNAME web02', stade: '10.10.40.35' }), '/etc/bind/zones/db.10.10.20': N.zoneRev({ serial: '2026121602', ns2: true, ptr81: true }) } },
      'srv-dns02': { files: { '/etc/bind/named.conf.local': LOCAL02_M7, '/etc/bind/xfer-aurora.key': KEY, '/etc/chrony/chrony.conf': N.CHRONY().replace('makestep 1 3', '#makestep 1 3   # désactivé pendant la migration (S. — 15/12)') } },
      'srv-dhcp01': { files: { '/etc/kea/kea-dhcp4.conf': N.keaProd({ v30: true, v40life: 14400 }) } },
    },
    after: (L) => { L.D['srv-dns02'].off = 912.6; } },
  segs: { v10: [170, 150], v20: [560, 150], v30: [300, 255] },
  rpos: { 'box-4g': [70, 60] },
  pos: { 'rt-siege': [380, 55], 'sw-acces01': [180, 55], 'adm-ql01': [90, 235], 'srv-dns01': [470, 235], 'srv-dns02': [590, 235], 'srv-dhcp01': [710, 235], 'vps-sonde': [700, 55], 'web01': [560, 55] },
  objectives: [
    { t: 'Le boîtier 4G pirate ne distribue plus d\'adresses sur le VLAN 10', c: (L, a) => !N.dhcpRun(L, { id: 'x', mac: '02:00:00:00:10:99', seg: 'v10', host: 'x' }, false, true).some(o => o.by === 'rogue') },
    { t: 'DHCP snooping actif sur les VLAN 10 et 30, liaison montante Gi1/0/48 de confiance', c: (L, a) => { const s = L.D['sw-acces01']; return s.snoop.on && has(s.snoop.vlans, [10, 30]) && s.ifs['GigabitEthernet1/0/48'].trust; } },
    { t: 'Les clients légitimes du VLAN 10 reprennent un bail Kea (adm-ql01, imp-rh01 en .250)', c: (L, a) => { const l = a.lease(L, 'adm-ql01'), i = a.lease(L, 'imp-rh01'); return !!l && l.by === 'kea' && !!i && i.ip === '10.10.10.250'; } },
    { t: 'Wi-Fi invités : un client qui se connecte reçoit les DNS 10.10.20.53 et .54', c: (L, a) => { const o = a.offer(L, 'v30'); return offerOk(o, 'v30') && JSON.stringify(o.dns) === JSON.stringify(['10.10.20.53', '10.10.20.54']); } },
    { t: 'Depuis Internet : billetterie = 203.0.113.80, intranet inexistant, récursion refusée', c: (L, a) => { const V = L.D['vps-sonde']; const b = N.query(L, V, '203.0.113.53', 'billetterie.aurora-sport.fr', 'A', {}); const i = N.query(L, V, '203.0.113.53', 'intranet.aurora-sport.fr', 'A', {}); const r = N.query(L, V, '203.0.113.53', 'deb.debian.org', 'A', {}); return b.an.some(x => x.data === '203.0.113.80') && !b.an.some(x => /^10\./.test(x.data)) && i.rcode === 'NXDOMAIN' && r.rcode === 'REFUSED'; } },
    { t: 'Depuis adm-ql01 : billetterie = 10.10.20.81 et guichets.stade.aurora-sport.fr = 10.10.40.20', c: (L, a) => { const d = L.D['adm-ql01']; const b = N.query(L, d, '10.10.20.53', 'billetterie.aurora-sport.fr', 'A', {}); const g = N.query(L, d, '10.10.20.53', 'guichets.stade.aurora-sport.fr', 'A', {}); return b.an.some(x => x.data === '10.10.20.81') && g.an.some(x => x.data === '10.10.40.20'); } },
    { t: 'srv-dns02 est à l\'heure et sert la même version de aurora-sport.fr que le primaire', c: (L, a) => { const p = a.zone(L, 'srv-dns01', 'aurora-sport.fr', 'interne') || a.zone(L, 'srv-dns01', 'aurora-sport.fr'); const s = a.zone(L, 'srv-dns02', 'aurora-sport.fr'); return Math.abs(L.D['srv-dns02'].off) < 1 && !!p && !!s && s.loaded && s.serial === p.serial && p.serial > 2026121602; } },
  ],
  hints: [
    'Commence par le pirate : sur adm-ql01, <code>networkctl status ens18</code> (« DHCPv4 via … ») et <code>ip neigh</code> donnent l\'adresse MAC du serveur qui répond ; <code>sudo nmap --script broadcast-dhcp-discover -e ens18</code> liste toutes les offres. Sur sw-acces01 : <code>show mac address-table address 0c9d.9231.5ae8</code>.',
    'Sur sw-acces01 : coupe le port fautif, puis <code>ip dhcp snooping vlan 10,30</code>, <code>ip dhcp snooping</code> et <code>ip dhcp snooping trust</code> sur <code>Gi1/0/48</code>. Si plus personne n\'obtient de bail, pense à l\'option 82 : le commutateur l\'insère par défaut et un relais IOS jette ces requêtes (<code>no ip dhcp snooping information option</code>). Renouvelle ensuite le bail d\'adm-ql01.',
    'Wi-Fi : le sous-réseau 30 de Kea distribue <code>8.8.8.8, 8.8.4.4</code> ; corrige avec <code>sed</code>, valide, <code>config-reload</code>. Délégation : <code>dig @10.10.40.53 guichets.stade.aurora-sport.fr</code> répond, mais la colle (<code>ns1.stade</code>) du fichier de zone pointe ailleurs. Corrige-la et augmente le série.',
    'Vues : dans <code>named.conf.local</code>, une vue <code>"interne"</code> (<code>match-clients { internes; };</code>, tes zones actuelles + <code>include "/etc/bind/named.conf.default-zones";</code>) puis une vue <code>"externe"</code> (<code>match-clients { any; }; recursion no;</code>, fichier <code>db.aurora-sport.fr.externe</code>). Retire l\'include des zones par défaut de <code>named.conf</code>. Sur srv-dns02 : <code>chronyc tracking</code>, <code>sudo chronyc makestep</code>, <code>sudo rndc retransfer aurora-sport.fr</code>.',
  ],
  solution: {
    'adm-ql01': `sudo networkctl renew ens18
networkctl status ens18
ip neigh
sudo nmap --script broadcast-dhcp-discover -e ens18
dig billetterie.aurora-sport.fr +short
dig guichets.stade.aurora-sport.fr +short`,
    'sw-acces01': `enable
show mac address-table address 0c9d.9231.5ae8
show interfaces status
configure terminal
interface g1/0/17
description PIRATE box 4G - port coupe (ticket INC-1216-04)
shutdown
exit
ip dhcp snooping vlan 10,30
no ip dhcp snooping information option
ip dhcp snooping
interface g1/0/48
ip dhcp snooping trust
end
show ip dhcp snooping
write memory`,
    'srv-dhcp01': `sudo grep -n 8.8.8.8 /etc/kea/kea-dhcp4.conf
sudo sed -i 's/"data": "8.8.8.8, 8.8.4.4"/"data": "10.10.20.53, 10.10.20.54"/' /etc/kea/kea-dhcp4.conf
sudo kea-dhcp4 -t /etc/kea/kea-dhcp4.conf
echo '{ "command": "config-reload" }' | sudo socat UNIX:/run/kea/kea4-ctrl-socket -`,
    'srv-dns01': `dig @10.10.40.53 guichets.stade.aurora-sport.fr +norecurse
grep -n stade /etc/bind/zones/db.aurora-sport.fr
sudo sed -i 's/^ns1.stade   IN  A       10.10.40.35/ns1.stade   IN  A       10.10.40.53/' /etc/bind/zones/db.aurora-sport.fr
sudo sed -i 's/2026121602 ;/2026121701 ;/' /etc/bind/zones/db.aurora-sport.fr
sudo named-checkzone aurora-sport.fr /etc/bind/zones/db.aurora-sport.fr
sudo tee /etc/bind/zones/db.aurora-sport.fr.externe <<'EOF'
; Zone aurora-sport.fr — vue EXTERNE (ce que voit Internet)
$TTL 3600
@   IN  SOA ns1.aurora-sport.fr. hostmaster.aurora-sport.fr. ( 2026121701 3600 900 1209600 300 )
        IN  NS  ns1.aurora-sport.fr.
        IN  MX  10 mx1.aurora-sport.fr.
        IN  A   203.0.113.80
ns1         IN  A       203.0.113.53
mx1         IN  A       203.0.113.25
billetterie 300 IN  A   203.0.113.80
www         IN  CNAME   aurora-sport.fr.
EOF
sudo named-checkzone aurora-sport.fr /etc/bind/zones/db.aurora-sport.fr.externe
sudo tee /etc/bind/named.conf.local <<'EOF'
//
// Zones d'Aurora — srv-dns01 (primaire), vues interne / externe
//
include "/etc/bind/xfer-aurora.key";

view "interne" {
    match-clients { internes; };
    recursion yes;

    zone "aurora-sport.fr" {
        type primary;
        file "/etc/bind/zones/db.aurora-sport.fr";
        allow-transfer { key xfer-aurora; };
        also-notify { 10.10.20.54; };
    };

    zone "20.10.10.in-addr.arpa" {
        type primary;
        file "/etc/bind/zones/db.10.10.20";
        allow-transfer { key xfer-aurora; };
        also-notify { 10.10.20.54; };
    };

    zone "aurora.local" {
        type forward;
        forward only;
        forwarders { 10.10.20.10; 10.10.20.11; };
    };

    include "/etc/bind/named.conf.default-zones";
};

view "externe" {
    match-clients { any; };
    recursion no;

    zone "aurora-sport.fr" {
        type primary;
        file "/etc/bind/zones/db.aurora-sport.fr.externe";
        allow-transfer { none; };
    };
};
EOF
sudo sed -i '/named.conf.default-zones/d' /etc/bind/named.conf
sudo sed -i 's/allow-recursion { any; };/allow-recursion { internes; };/' /etc/bind/named.conf.options
sudo named-checkconf -z
sudo rndc reload
sudo journalctl -u named -n 10
dig @localhost billetterie.aurora-sport.fr +short
dig guichets.stade.aurora-sport.fr +short`,
    'srv-dns02': `sudo journalctl -u named -n 6
chronyc tracking
sudo chronyc makestep
sudo sed -i 's/^#makestep 1 3.*/makestep 1 3/' /etc/chrony/chrony.conf
sudo rndc retransfer aurora-sport.fr
sudo rndc zonestatus aurora-sport.fr`,
    'vps-sonde': `dig billetterie.aurora-sport.fr
dig @203.0.113.53 intranet.aurora-sport.fr
dig @203.0.113.53 deb.debian.org`,
  },
  solOrder: ['sw-acces01', 'srv-dhcp01', 'srv-dns01', 'srv-dns02', 'vps-sonde', 'adm-ql01'],
},
];

})(typeof window !== 'undefined' ? window : globalThis);

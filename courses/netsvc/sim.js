/* Uptime — cours « DNS, DHCP et NTP » : modèle du réseau d'Aurora, sans DOM.
   Un seul état L partagé par tous les terminaux : serveurs Debian 13 (BIND 9.20, Kea 2.6, chrony 4.6,
   systemd-networkd/resolved), Windows Server 2025 (rôles DNS, DHCP, service de temps), routeurs et
   commutateur IOS-XE. Les objectifs de mission lisent cet état (zones chargées, baux, sources de temps),
   jamais la frappe ; L.ev ne sert qu'aux actions d'observation (dig, kinit, chronyc…). */
(function (G) {
'use strict';
const N = G.NSV = {};

// ================================================================ adresses IPv4
function ip4(s) {
  const m = String(s == null ? '' : s).trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null; const o = m.slice(1).map(Number); if (o.some(x => x > 255)) return null;
  return ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3];
}
const f4 = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
const mask = l => l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
function cidr(s) { const m = String(s || '').trim().match(/^([\d.]+)\/(\d{1,2})$/); if (!m) return null; const n = ip4(m[1]), l = +m[2]; if (n == null || l > 32) return null; return { n: (n & mask(l)) >>> 0, l, raw: n }; }
function inNet(ip, n, l) { const a = typeof ip === 'number' ? ip : ip4(ip); return a != null && ((a & mask(l)) >>> 0) === n; }
function m2l(m) { const n = ip4(m); if (n == null) return null; let l = 0; while (l < 32 && (n & (0x80000000 >>> l))) l++; return mask(l) === n ? l : null; }
const isPriv = ip => { const a = ip4(ip); return a != null && (inNet(a, ip4('10.0.0.0'), 8) || inNet(a, ip4('172.16.0.0'), 12) || inNet(a, ip4('192.168.0.0'), 16) || inNet(a, ip4('127.0.0.0'), 8)); };

// ================================================================ temps (UTC interne, affichage Europe/Paris = CET en décembre)
const BASE = Date.UTC(2026, 11, 16, 8, 12, 0);
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = n => String(n).padStart(2, '0');
const ms = (L, d) => BASE + Math.round(((L.t || 0) + (d && d.off ? d.off : 0)) * 1000);
const loc = t => new Date(t + 3600000); // CET
function dateStr(L, d) { const x = loc(ms(L, d)); return `${DAY[x.getUTCDay()]} ${MON[x.getUTCMonth()]} ${two(x.getUTCDate())} ${two(x.getUTCHours())}:${two(x.getUTCMinutes())}:${two(x.getUTCSeconds())} CET ${x.getUTCFullYear()}`; }
function hms(L, d) { const x = loc(ms(L, d)); return `${two(x.getUTCHours())}:${two(x.getUTCMinutes())}:${two(x.getUTCSeconds())}`; }
function jts(L, d) { const x = loc(ms(L, d)); return `${MON[x.getUTCMonth()]} ${two(x.getUTCDate())} ${hms(L, d)}`; }
function keaTs(L, d) { const x = loc(ms(L, d)); return `${x.getUTCFullYear()}-${two(x.getUTCMonth() + 1)}-${two(x.getUTCDate())} ${hms(L, d)}.${String((L.seq * 211) % 1000).padStart(3, '0')}`; }
function frDate(t) { const x = loc(t); return `${two(x.getUTCDate())}/${two(x.getUTCMonth() + 1)}/${x.getUTCFullYear()} ${two(x.getUTCHours())}:${two(x.getUTCMinutes())}:${two(x.getUTCSeconds())}`; }
function usDate(t) { const x = loc(t); return `${two(x.getUTCMonth() + 1)}/${two(x.getUTCDate())}/${x.getUTCFullYear()} ${two(x.getUTCHours())}:${two(x.getUTCMinutes())}:${two(x.getUTCSeconds())}`; }
function rnd(L) { L.rs = ((L.rs || 20261216) * 1103515245 + 12345) & 0x7fffffff; return L.rs / 0x7fffffff; }
function ev(L, k, o = {}) { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); }
function seen(L, k, f) { return L.ev.some(e => e.k === k && (!f || f(e))); }

// ================================================================ segments et matériel
const SEGS = {
  v10: { net: '10.10.10.0/24', gw: '10.10.10.1', vlan: 10, label: 'VLAN 10 · utilisateurs' },
  v20: { net: '10.10.20.0/24', gw: '10.10.20.1', vlan: 20, label: 'VLAN 20 · serveurs' },
  v30: { net: '10.10.30.0/24', gw: '10.10.30.1', vlan: 30, label: 'VLAN 30 · Wi-Fi invités' },
  v40: { net: '10.10.40.0/24', gw: '10.10.40.1', vlan: 40, label: 'VLAN 40 · stade' },
  v50: { net: '10.10.50.0/24', gw: '10.10.50.1', vlan: 50, label: 'VLAN 50 · boutique' },
  tr: { net: '10.10.255.0/31', label: 'transit siège ↔ stade' },
  ext: { label: 'Internet' },
};
const HW = {
  'adm-ql01': { kind: 'linux', role: 'poste', ip: '10.10.10.42', seg: 'v10', mac: 'bc:24:11:5e:7a:01', port: 'GigabitEthernet1/0/5' },
  'srv-dns01': { kind: 'linux', role: 'dns', ip: '10.10.20.53', seg: 'v20', mac: 'bc:24:11:20:53:01', pub: '203.0.113.53' },
  'srv-dns02': { kind: 'linux', role: 'dns', ip: '10.10.20.54', seg: 'v20', mac: 'bc:24:11:20:54:01' },
  'srv-dhcp01': { kind: 'linux', role: 'dhcp', ip: '10.10.20.67', seg: 'v20', mac: 'bc:24:11:20:67:01' },
  'srv-dhcp02': { kind: 'linux', role: 'dhcp', ip: '10.10.20.68', seg: 'v20', mac: 'bc:24:11:20:68:01' },
  'web01': { kind: 'linux', role: 'web', ip: '10.10.20.80', seg: 'v20', mac: 'bc:24:11:20:80:01' },
  'vps-sonde': { kind: 'linux', role: 'sonde', ip: '198.51.100.77', seg: 'ext', mac: '52:54:00:9a:31:77' },
  'SRV-AD01': { kind: 'win', ip: '10.10.20.10', seg: 'v20', mac: '00-15-5D-14-0A-01' },
  'SRV-AD02': { kind: 'win', ip: '10.10.20.11', seg: 'v20', mac: '00-15-5D-14-0B-01' },
  'rt-siege': { kind: 'ios', mac: '0c75.bd12.0001', model: 'ISR4331', ifs: { 'GigabitEthernet0/0/0': 'ext', 'GigabitEthernet0/0/1': 'v10', 'GigabitEthernet0/0/2': 'v20', 'GigabitEthernet0/0/3': 'v30', 'GigabitEthernet0/0/4': 'tr', 'GigabitEthernet0/0/5': 'v50' } },
  'rt-stade': { kind: 'ios', mac: '0c75.bd12.0101', model: 'ISR4321', ifs: { 'GigabitEthernet0/0/0': 'tr', 'GigabitEthernet0/0/1': 'v40', 'GigabitEthernet0/0/2': null } },
  'sw-acces01': { kind: 'ios', sw: true, mac: '0c75.bd12.3400', model: 'C9200L-48P-4G' },
};
// serveurs DNS hors de notre administration (rôle passif) : données fixes
const PASSIVE_DNS = {
  '10.10.40.53': { name: 'dns-stade', zone: 'stade.aurora-sport.fr', seg: 'v40', recs: [
    ['stade.aurora-sport.fr', 3600, 'SOA', 'ns1.stade.aurora-sport.fr. support.ondalis.fr. 2026110402 3600 600 604800 300'],
    ['stade.aurora-sport.fr', 3600, 'NS', 'ns1.stade.aurora-sport.fr.'],
    ['ns1.stade.aurora-sport.fr', 3600, 'A', '10.10.40.53'],
    ['guichets.stade.aurora-sport.fr', 600, 'A', '10.10.40.20'],
    ['portiques.stade.aurora-sport.fr', 600, 'A', '10.10.40.21'],
    ['ecrans.stade.aurora-sport.fr', 600, 'CNAME', 'portiques.stade.aurora-sport.fr.'],
  ] },
  '172.16.90.53': { name: 'dns-ondalis', zone: 'ondalis.lan', seg: 'vpn', recs: [
    ['ondalis.lan', 3600, 'SOA', 'ns.ondalis.lan. noc.ondalis.fr. 2026120101 3600 600 1209600 300'],
    ['ondalis.lan', 3600, 'NS', 'ns.ondalis.lan.'],
    ['ns.ondalis.lan', 3600, 'A', '172.16.90.53'],
    ['api.ondalis.lan', 300, 'A', '172.16.90.21'],
    ['supervision.ondalis.lan', 300, 'A', '172.16.90.30'],
  ] },
};
// résolveurs et serveurs publics (« Internet ») : on ne modélise que ce dont le cours a besoin
const PUBRES = ['9.9.9.9', '149.112.112.112', '1.1.1.1', '8.8.8.8', '8.8.4.4'];
const PUB = {
  'deb.debian.org': [['CNAME', 'debian.map.fastlydns.net.', 3600]],
  'debian.map.fastlydns.net': [['A', '198.51.100.132', 30]],
  'fr.pool.ntp.org': [['A', '198.51.100.123', 130], ['A', '198.51.100.45', 130], ['A', '198.51.100.201', 130], ['A', '198.51.100.9', 130]],
  '2.debian.pool.ntp.org': [['A', '198.51.100.88', 150], ['A', '198.51.100.17', 150], ['A', '198.51.100.240', 150], ['A', '198.51.100.61', 150]],
  'time.cloudflare.com': [['A', '198.51.100.250', 300]],
  'ondalis.fr': [['A', '198.51.100.30', 3600], ['MX', '10 mx.ondalis.fr.', 3600]],
  'www.ondalis.fr': [['CNAME', 'ondalis.fr.', 3600]],
};
// version publique de aurora-sport.fr telle que publiée chez le bureau d'enregistrement (avant le boss)
const REGISTRAR = [
  ['aurora-sport.fr', 3600, 'SOA', 'ns1.aurora-sport.fr. hostmaster.aurora-sport.fr. 2026110201 3600 900 1209600 300'],
  ['aurora-sport.fr', 3600, 'NS', 'ns1.aurora-sport.fr.'], ['aurora-sport.fr', 3600, 'A', '203.0.113.80'],
  ['ns1.aurora-sport.fr', 3600, 'A', '203.0.113.53'], ['www.aurora-sport.fr', 3600, 'CNAME', 'aurora-sport.fr.'],
  ['billetterie.aurora-sport.fr', 300, 'A', '203.0.113.80'], ['mx1.aurora-sport.fr', 3600, 'A', '203.0.113.25'],
  ['aurora-sport.fr', 3600, 'MX', '10 mx1.aurora-sport.fr.'],
];
const NTPPUB = { '198.51.100.123': 2, '198.51.100.45': 2, '198.51.100.201': 1, '198.51.100.9': 2, '198.51.100.88': 2, '198.51.100.17': 2, '198.51.100.240': 3, '198.51.100.61': 2, '198.51.100.250': 3 };

// ================================================================ fichiers par défaut des serveurs Debian
const NAMED_CONF = `// This is the primary configuration file for the BIND DNS server named.
//
// Please read /usr/share/doc/bind9/README.Debian for information on the
// structure of BIND configuration files in Debian, *BEFORE* you customize
// this configuration file.
//
// If you are just adding zones, please do that in /etc/bind/named.conf.local

include "/etc/bind/named.conf.options";
include "/etc/bind/named.conf.local";
include "/etc/bind/named.conf.default-zones";
`;
const DEFAULT_ZONES = `// prime the server with knowledge of the root servers
zone "." {
	type hint;
	file "/usr/share/dns/root.hints";
};

// be authoritative for the localhost forward and reverse zones, and for
// broadcast zones as per RFC 1912

zone "localhost" {
	type master;
	file "/etc/bind/db.local";
};

zone "127.in-addr.arpa" {
	type master;
	file "/etc/bind/db.127";
};

zone "0.in-addr.arpa" {
	type master;
	file "/etc/bind/db.0";
};

zone "255.in-addr.arpa" {
	type master;
	file "/etc/bind/db.255";
};
`;
const dbLocal = (ptr) => `;
; BIND data file for local loopback interface
;
$TTL	604800
@	IN	SOA	localhost. root.localhost. (
			      2		; Serial
			 604800		; Refresh
			  86400		; Retry
			2419200		; Expire
			 604800 )	; Negative Cache TTL
;
@	IN	NS	localhost.
${ptr ? '1.0.0\tIN\tPTR\tlocalhost.' : '@\tIN\tA\t127.0.0.1\n@\tIN\tAAAA\t::1'}
`;
const dbEmpty = `;
; BIND reverse data file for empty rfc1918 zone
;
$TTL	86400
@	IN	SOA	localhost. root.localhost. (
			      1		; Serial
			 604800		; Refresh
			  86400		; Retry
			2419200		; Expire
			  86400 )	; Negative Cache TTL
;
@	IN	NS	localhost.
`;
const OPTIONS = (o = {}) => `// Options du serveur DNS d'Aurora (${o.host || 'srv-dns01'})
acl internes {
    127.0.0.1;
    10.10.0.0/16;
};

options {
    directory "/var/cache/bind";

    // Résolveur récursif : réservé au réseau interne
    recursion yes;
    allow-recursion { ${o.openRec ? 'any' : 'internes'}; };
    allow-query { any; };
    allow-transfer { none; };

    dnssec-validation auto;
    // « aurora.local » n'existe pas dans le DNS public : sans cette exception,
    // la validation DNSSEC rejetterait les réponses des contrôleurs de domaine.
    validate-except { "aurora.local"; };

    listen-on { any; };
    listen-on-v6 { any; };
};
`;
const LOCAL_FWD = `// Domaine Active Directory : on interroge les contrôleurs de domaine
zone "aurora.local" {
    type forward;
    forward only;
    forwarders { 10.10.20.10; 10.10.20.11; };
};
`;
const NAMED_LOCAL = (extra = '') => `//
// Zones d'Aurora — srv-dns01 (serveur primaire)
//
zone "aurora-sport.fr" {
    type primary;
    file "/etc/bind/zones/db.aurora-sport.fr";${extra}
};

zone "20.10.10.in-addr.arpa" {
    type primary;
    file "/etc/bind/zones/db.10.10.20";${extra}
};

${LOCAL_FWD}`;
const SOA = (serial) => `@   IN  SOA ns1.aurora-sport.fr. hostmaster.aurora-sport.fr. (
        ${serial} ; numéro de série (AAAAMMJJnn)
        3600       ; refresh
        900        ; retry
        1209600    ; expire
        300 )      ; TTL des réponses négatives`;
// zone interne d'aurora-sport.fr ; o.ns2, o.billet, o.stade… selon l'avancement du parcours
function zoneFwd(o = {}) {
  const r = [`; Zone aurora-sport.fr — données internes d'Aurora
; Règle d'équipe : incrémenter le numéro de série à CHAQUE modification.
$TTL 3600
${SOA(o.serial || '2026121401')}
        IN  NS  ns1.aurora-sport.fr.`];
  if (o.ns2) r.push('        IN  NS  ns2.aurora-sport.fr.');
  r.push('        IN  MX  10 mx1.aurora-sport.fr.', '        IN  TXT "v=spf1 mx -all"', '', 'ns1         IN  A       10.10.20.53');
  if (o.ns2) r.push('ns2         IN  A       10.10.20.54');
  r.push('mx1         IN  A       10.10.20.25', 'web01       IN  A       10.10.20.80', 'intranet    IN  CNAME   web01');
  if (o.billet) r.push(`billetterie ${o.billet}`);
  if (o.web02) r.push('web02       IN  A       10.10.20.81');
  if (o.www) r.push('www         IN  CNAME   billetterie');
  if (o.stade) r.push('', '; Sous-domaine du stade, délégué au serveur DNS de l\'automate Ondalis', 'stade       IN  NS      ns1.stade', `ns1.stade   IN  A       ${o.stade}`);
  return r.join('\n') + '\n';
}
function zoneRev(o = {}) {
  const r = [`; Zone inverse du VLAN 20 (10.10.20.0/24)
$TTL 3600
${SOA(o.serial || '2026121401')}
        IN  NS  ns1.aurora-sport.fr.`];
  if (o.ns2) r.push('        IN  NS  ns2.aurora-sport.fr.');
  r.push('', '10      IN  PTR     srv-ad01.aurora.local.', '11      IN  PTR     srv-ad02.aurora.local.', '25      IN  PTR     mx1.aurora-sport.fr.', '53      IN  PTR     ns1.aurora-sport.fr.');
  if (o.ns2) r.push('54      IN  PTR     ns2.aurora-sport.fr.');
  r.push('80      IN  PTR     web01.aurora-sport.fr.');
  if (o.ptr81) r.push('81      IN  PTR     web02.aurora-sport.fr.');
  return r.join('\n') + '\n';
}
const CHRONY = (o = {}) => `# Welcome to the chrony configuration file. See chrony.conf(5) for more
# information about usable directives.

# Include configuration files found in /etc/chrony/conf.d.
confdir /etc/chrony/conf.d

# Use Debian vendor zone.
${o.nopool ? '#' : ''}pool 2.debian.pool.ntp.org iburst

# Use time sources from DHCP.
sourcedir /run/chrony-dhcp

# Use NTP sources found in /etc/chrony/sources.d.
sourcedir /etc/chrony/sources.d

# This directive specify the location of the file containing ID/key pairs for
# NTP authentication.
keyfile /etc/chrony/chrony.keys

# This directive specify the file into which chronyd will store the rate
# information.
driftfile /var/lib/chrony/chrony.drift

# Save NTS keys and cookies.
ntsdumpdir /var/lib/chrony

# Uncomment the following line to turn logging on.
#log tracking measurements statistics

# Log files location.
logdir /var/log/chrony

# Stop bad estimates upsetting machine clock.
maxupdateskew 100.0

# This directive enables kernel synchronisation (every 11 minutes) of the
# real-time clock. Note that it can't be used along with the 'rtcfile' directive.
rtcsync

# Step the system clock instead of slewing it if the adjustment is larger than
# one second, but only in the first three clock updates.
makestep 1 3

# Get TAI-UTC offset and leap seconds from the system tz database.
# This directive must be commented out when using time sources serving
# leap-smeared time.
leapsectz right/UTC
`;
const KEA_SKEL = `// Kea DHCPv4 — srv-dhcp01 (Aurora)
// Squelette posé par Ondalis : à compléter avant la bascule depuis isc-dhcp-server.
{
"Dhcp4": {
    "interfaces-config": {
        "interfaces": [ ]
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
    "subnet4": [ ],
    "loggers": [ {
        "name": "kea-dhcp4",
        "output-options": [ { "output": "stdout", "pattern": "%-5p %m\\n" } ],
        "severity": "INFO"
    } ]
}
}
`;
// configuration Kea « en production » : sous-réseaux 10, 40 (et 30 pour le boss)
function keaProd(o = {}) {
  const v40pool = o.pool40 || '10.10.40.100 - 10.10.40.250';
  const sub = [`        {
            "id": 10,
            "subnet": "10.10.10.0/24",
            "pools": [ { "pool": "10.10.10.100 - 10.10.10.199" } ],
            "option-data": [
                { "name": "routers", "data": "10.10.10.1" }
            ],
            "reservations": [
                { "hw-address": "00:1b:a9:4c:21:07", "ip-address": "10.10.10.250", "hostname": "imp-rh01" }
            ]
        }`, `        {
            "id": 40,
            "subnet": "10.10.40.0/24",
            "pools": [ { "pool": "${v40pool}" } ],${o.v40life ? `\n            "valid-lifetime": ${o.v40life},` : ''}
            "option-data": [
                { "name": "routers", "data": "10.10.40.1" }
            ]
        }`];
  if (o.v30) sub.push(`        {
            "id": 30,
            "subnet": "10.10.30.0/24",
            "pools": [ { "pool": "10.10.30.20 - 10.10.30.250" } ],
            "valid-lifetime": 3600,
            "option-data": [
                { "name": "routers", "data": "10.10.30.1" },
                { "name": "domain-name-servers", "data": "${o.v30dns || '8.8.8.8, 8.8.4.4'}" },
                { "name": "domain-name", "data": "invites.aurora-sport.fr" }
            ]
        }`);
  return `// Kea DHCPv4 — ${o.host || 'srv-dhcp01'} (Aurora)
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
    // options communes à tous les sous-réseaux
    "option-data": [
        { "name": "domain-name-servers", "data": "10.10.20.53, 10.10.20.54" },
        { "name": "domain-name", "data": "aurora.local" },
        { "name": "ntp-servers", "data": "10.10.20.53, 10.10.20.54" }
    ],
    "subnet4": [
${sub.join(',\n')}
    ],${o.ha ? o.ha : ''}
    "loggers": [ {
        "name": "kea-dhcp4",
        "output-options": [ { "output": "stdout", "pattern": "%-5p %m\\n" } ],
        "severity": "INFO"
    } ]
}
}
`;
}
const DHCPD_OLD = `# /etc/dhcp/dhcpd.conf — ancien serveur ISC (installé en 2017)
# ISC DHCP n'est plus maintenu depuis octobre 2022 : migration vers Kea en cours.
option domain-name "aurora.local";
option domain-name-servers 10.10.20.10;
default-lease-time 691200;
max-lease-time 691200;
authoritative;

subnet 10.10.20.0 netmask 255.255.255.0 {
}

subnet 10.10.10.0 netmask 255.255.255.0 {
  range 10.10.10.100 10.10.10.199;
  option routers 10.10.10.1;
}
`;
const NETD = (lines) => '[Match]\nName=ens18\n\n[Network]\n' + lines.join('\n') + '\n';
const RESOLVED = (extra = '') => `#  This file is part of systemd.
#
#  systemd is free software; you can redistribute it and/or modify it under the
#  terms of the GNU Lesser General Public License as published by the Free
#  Software Foundation; either version 2.1 of the License, or (at your option)
#  any later version.
#
# Entries in this file show the compile time defaults. Local configuration
# should be created by either modifying this file (or a copy of it placed in
# /etc/ if the original file is shipped in /usr/), or by creating "drop-ins" in
# the /etc/systemd/resolved.conf.d/ directory. The latter is generally
# recommended. Defaults can be restored by simply deleting the main
# configuration file and all drop-ins located in /etc/.
#
# Use 'systemd-analyze cat-config systemd/resolved.conf' to display the full config.
#
# See resolved.conf(5) for details.

[Resolve]
# Some examples of DNS servers which may be used for DNS= and FallbackDNS=:
# Cloudflare: 1.1.1.1#cloudflare-dns.com 1.0.0.1#cloudflare-dns.com 2606:4700:4700::1111#cloudflare-dns.com 2606:4700:4700::1001#cloudflare-dns.com
# Google:     8.8.8.8#dns.google 8.8.4.4#dns.google 2001:4860:4860::8888#dns.google 2001:4860:4860::8844#dns.google
# Quad9:      9.9.9.9#dns.quad9.net 149.112.112.112#dns.quad9.net 2620:fe::fe#dns.quad9.net 2620:fe::9#dns.quad9.net
#DNS=
#FallbackDNS=
#Domains=
#DNSSEC=no
#DNSOverTLS=no
#MulticastDNS=yes
#LLMNR=yes
#Cache=yes
#CacheFromLocalhost=no
#DNSStubListener=yes
#DNSStubListenerExtra=
#ReadEtcHosts=yes
#ResolveUnicastSingleLabel=no
#StaleRetentionSec=0
${extra}`;
const KRB5 = `[libdefaults]
    default_realm = AURORA.LOCAL
    dns_lookup_realm = false
    dns_lookup_kdc = true
    rdns = false
    ticket_lifetime = 10h
    renew_lifetime = 1d

[realms]
    AURORA.LOCAL = {
        kdc = srv-ad01.aurora.local
        kdc = srv-ad02.aurora.local
        admin_server = srv-ad01.aurora.local
    }

[domain_realm]
    .aurora.local = AURORA.LOCAL
    aurora.local = AURORA.LOCAL
`;
const HOSTS = (h, extra = '') => `127.0.0.1\tlocalhost\n127.0.1.1\t${h}.aurora.local\t${h}\n\n# The following lines are desirable for IPv6 capable hosts\n::1     localhost ip6-localhost ip6-loopback\nff02::1 ip6-allnodes\nff02::2 ip6-allrouters\n${extra}`;
function baseFiles(name, hw) {
  const f = { '/etc/hostname': name + '\n', '/etc/hosts': HOSTS(name), '/etc/chrony/chrony.conf': CHRONY(), '/etc/os-release': 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n' };
  if (hw.role === 'poste') {
    f['/etc/systemd/network/10-ens18.network'] = NETD(['DHCP=ipv4']);
    f['/etc/systemd/resolved.conf'] = RESOLVED();
    f['/etc/krb5.conf'] = KRB5;
    f['/etc/nsswitch.conf'] = 'passwd:         files systemd\ngroup:          files systemd\nshadow:         files systemd\ngshadow:        files systemd\n\nhosts:          files resolve [!UNAVAIL=return] dns myhostname\nnetworks:       files\n\nprotocols:      db files\nservices:       db files\nethers:         db files\nrpc:            db files\n';
  } else if (hw.role === 'sonde') {
    f['/etc/resolv.conf'] = '# VPS de supervision externe (hébergeur OVHcloud) — résolveur public\nnameserver 9.9.9.9\nnameserver 149.112.112.112\n';
  } else {
    f['/etc/resolv.conf'] = hw.role === 'dns' ? 'nameserver 127.0.0.1\nsearch aurora.local\n' : 'nameserver 10.10.20.53\nnameserver 10.10.20.54\nsearch aurora.local\n';
    f['/etc/network/interfaces'] = `# This file describes the network interfaces available on your system\n# and how to activate them. For more information, see interfaces(5).\n\nsource /etc/network/interfaces.d/*\n\n# The loopback network interface\nauto lo\niface lo inet loopback\n\n# The primary network interface\nallow-hotplug ens18\niface ens18 inet static\n\taddress ${hw.ip}/24\n\tgateway ${hw.seg === 'ext' ? '198.51.100.1' : '10.10.20.1'}\n`;
  }
  if (hw.role === 'dns') {
    Object.assign(f, { '/etc/bind/named.conf': NAMED_CONF, '/etc/bind/named.conf.options': OPTIONS({ host: name }), '/etc/bind/named.conf.default-zones': DEFAULT_ZONES,
      '/etc/bind/db.local': dbLocal(false), '/etc/bind/db.127': dbLocal(true), '/etc/bind/db.0': dbEmpty, '/etc/bind/db.255': dbEmpty, '/etc/bind/rndc.key': 'key "rndc-key" {\n\talgorithm hmac-sha256;\n\tsecret "rQk1Yl0B2xV3Zr9pTq7c6m1hD8sW4fJ0nE5aG2uK7yI=";\n};\n',
      '/usr/share/dns/root.hints': ';       This file holds the information on root name servers needed to\n;       initialize cache of Internet domain name servers\n.                        3600000      NS    A.ROOT-SERVERS.NET.\nA.ROOT-SERVERS.NET.      3600000      A     198.41.0.4\n' });
    f['/etc/bind/named.conf.local'] = name === 'srv-dns01' ? NAMED_LOCAL() : '//\n// Do any local configuration here\n//\n\n// Consider adding the 1918 zones here, if they are not used in your\n// organization\n//include "/etc/bind/zones.rfc1918";\n\n' + LOCAL_FWD;
    if (name === 'srv-dns01') { f['/etc/bind/zones/db.aurora-sport.fr'] = zoneFwd(); f['/etc/bind/zones/db.10.10.20'] = zoneRev(); }
  }
  if (hw.role === 'dhcp') f['/etc/kea/kea-dhcp4.conf'] = keaProd({ host: name });
  return f;
}
function baseSvc(hw, name) {
  const s = { ssh: 1, cron: 1, chrony: 1 };
  if (hw.role === 'poste') Object.assign(s, { 'systemd-networkd': 1, 'systemd-resolved': 1 });
  if (hw.role === 'dns') s.named = 1;
  if (hw.role === 'dhcp') s['kea-dhcp4-server'] = 1;
  if (hw.role === 'web') s.nginx = 1;
  const o = {}; for (const k of Object.keys(s)) o[k] = { active: 'active', enabled: true, since: -3600 * 26, pid: 600 + Object.keys(o).length * 17 };
  return o;
}

// ================================================================ fichiers de zone (format RFC 1035, dialecte BIND)
const RRTYPES = ['A', 'AAAA', 'NS', 'CNAME', 'MX', 'TXT', 'PTR', 'SOA', 'SRV', 'CAA'];
const lc = s => String(s).toLowerCase();
const nodot = s => lc(s).replace(/\.$/, '');
function absName(n, origin) { n = lc(n); if (n === '@') return origin; if (n.endsWith('.')) return n.slice(0, -1); return origin ? n + '.' + origin : n; }
function ttlVal(s) { if (/^\d+$/.test(s)) return +s; if (!/^(\d+[smhdw])+$/i.test(s)) return null; let t = 0; for (const m of s.matchAll(/(\d+)([smhdw])/gi)) t += +m[1] * { s: 1, m: 60, h: 3600, d: 86400, w: 604800 }[m[2].toLowerCase()]; return t; }
function splitQ(s) { const out = []; const re = /"(?:[^"\\]|\\.)*"|\S+/g; let m; while ((m = re.exec(s))) out.push(m[0]); return out; }
function stripSemi(s) { let q = false; for (let i = 0; i < s.length; i++) { if (s[i] === '"' && s[i - 1] !== '\\') q = !q; else if (s[i] === ';' && !q) return s.slice(0, i); } return s; }
function parseZone(text, origin0, file) {
  let origin = nodot(origin0); const apex = origin;
  const recs = [], errs = [], warn = []; let ttl = null, owner = null;
  const raw = String(text || '').split('\n'), lines = [];
  let buf = null, start = 0, depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const s = stripSemi(raw[i]);
    if (buf === null) { if (!s.trim()) continue; buf = s; start = i; } else buf += ' ' + s;
    for (const ch of s.replace(/"(?:[^"\\]|\\.)*"/g, '')) { if (ch === '(') depth++; else if (ch === ')') depth--; }
    if (depth <= 0) { lines.push({ s: buf.replace(/[()]/g, ' '), ln: start + 1, lead: /^[ \t]/.test(raw[start]) }); buf = null; depth = 0; }
  }
  if (buf !== null) errs.push(`dns_master_load: ${file}:${raw.length}: unbalanced parentheses`);
  for (const { s, ln, lead } of lines) {
    const t = splitQ(s); if (!t.length) continue;
    if (t[0][0] === '$') {
      const d = t[0].toUpperCase();
      if (d === '$TTL') { const v = ttlVal(t[1] || ''); if (v == null) errs.push(`dns_master_load: ${file}:${ln}: bad ttl`); else ttl = v; }
      else if (d === '$ORIGIN') origin = absName(t[1] || '@', origin);
      else errs.push(`dns_master_load: ${file}:${ln}: unknown meta-command '${t[0]}'`);
      continue;
    }
    let k = 0;
    if (!lead) { owner = absName(t[0], origin); k = 1; }
    else if (owner === null) { errs.push(`dns_master_load: ${file}:${ln}: no current owner name`); continue; }
    let rttl = null;
    for (let z = 0; z < 2 && k < t.length; z++) {
      const u = t[k].toUpperCase();
      if (u === 'IN') { k++; continue; }
      if (!RRTYPES.includes(u) && ttlVal(t[k]) != null) { rttl = ttlVal(t[k]); k++; continue; }
      break;
    }
    const type = (t[k] || '').toUpperCase(); const rd = t.slice(k + 1);
    if (!type) { errs.push(`dns_master_load: ${file}:${ln}: unexpected end of input`); continue; }
    if (!RRTYPES.includes(type)) { errs.push(`dns_master_load: ${file}:${ln}: unknown RR type '${t[k]}'`); continue; }
    const bad = (near, why) => errs.push(`dns_rdata_fromtext: ${file}:${ln}: near '${near}': ${why}`);
    const name = n => absName(n, origin) + '.';
    let data = null;
    if (type === 'A') { if (rd.length !== 1 || ip4(rd[0]) == null) { bad(rd[0] || 'eol', rd.length ? 'bad dotted quad' : 'unexpected end of input'); continue; } data = rd[0]; }
    else if (type === 'AAAA') { if (rd.length !== 1 || !/^[0-9a-f:.]+$/i.test(rd[0]) || !rd[0].includes(':')) { bad(rd[0] || 'eol', 'bad IPv6 address'); continue; } data = lc(rd[0]); }
    else if (type === 'NS' || type === 'CNAME' || type === 'PTR') { if (rd.length < 1) { bad('eol', 'unexpected end of input'); continue; } if (rd.length > 1) { bad(rd[1], 'extra input text'); continue; } data = name(rd[0]); }
    else if (type === 'MX') { if (rd.length < 2 || !/^\d+$/.test(rd[0])) { bad(rd[0] || 'eol', rd.length < 2 ? 'unexpected end of input' : 'not a valid number'); continue; } data = rd[0] + ' ' + name(rd[1]); }
    else if (type === 'SRV') { if (rd.length < 4 || !rd.slice(0, 3).every(x => /^\d+$/.test(x))) { bad(rd[0] || 'eol', 'not a valid number'); continue; } data = rd.slice(0, 3).join(' ') + ' ' + name(rd[3]); }
    else if (type === 'TXT') { if (!rd.length) { bad('eol', 'unexpected end of input'); continue; } data = rd.map(x => x.startsWith('"') ? x : `"${x}"`).join(' '); }
    else if (type === 'CAA') { if (rd.length < 3) { bad('eol', 'unexpected end of input'); continue; } data = rd.join(' '); }
    else if (type === 'SOA') {
      if (rd.length < 7) { bad('eol', 'unexpected end of input'); continue; }
      const nums = rd.slice(2, 7).map(ttlVal); if (nums.some(x => x == null)) { bad(rd[2 + nums.findIndex(x => x == null)], 'not a valid number'); continue; }
      if (nums[0] > 4294967295) { bad(rd[2], 'out of range'); continue; }
      data = `${name(rd[0])} ${name(rd[1])} ${nums.join(' ')}`;
      if (ttl == null && rttl == null) { warn.push(`dns_master_load: ${file}:${ln}: no TTL specified; using SOA MINTTL instead`); ttl = nums[4]; }
    }
    if (owner !== apex && !owner.endsWith('.' + apex)) { warn.push(`dns_master_load: ${file}:${ln}: ignoring out-of-zone data (${owner})`); continue; }
    const rt = rttl != null ? rttl : ttl != null ? ttl : 3600;
    if (!recs.some(r => r.name === owner && r.type === type && r.data === data)) recs.push({ name: owner, ttl: rt, type, data, ln });
  }
  if (!errs.length) {
    const byName = {}; for (const r of recs) (byName[r.name] ||= []).push(r);
    for (const [n, rs] of Object.entries(byName)) if (rs.some(r => r.type === 'CNAME') && rs.some(r => r.type !== 'CNAME')) { const c = rs.find(r => r.type === 'CNAME'); errs.push(`dns_master_load: ${file}:${c.ln}: ${n}: CNAME and other data`); }
  }
  const sem = [];
  if (!errs.length) {
    const soa = recs.filter(r => r.name === apex && r.type === 'SOA'), ns = recs.filter(r => r.name === apex && r.type === 'NS');
    if (soa.length !== 1) sem.push(`zone ${apex}/IN: has ${soa.length} SOA records`);
    if (!ns.length) sem.push(`zone ${apex}/IN: has no NS records`);
    for (const r of recs.filter(x => x.type === 'NS')) {
      const tg = nodot(r.data);
      if ((tg === apex || tg.endsWith('.' + apex)) && !recs.some(x => x.name === tg && (x.type === 'A' || x.type === 'AAAA'))) sem.push(`zone ${apex}/IN: NS '${tg}' has no address records (A or AAAA)`);
    }
    for (const r of recs.filter(x => x.type === 'MX')) { const tg = nodot(r.data.split(' ')[1]); if (recs.some(x => x.name === tg && x.type === 'CNAME')) sem.push(`zone ${apex}/IN: ${r.name}/MX '${tg}' is a CNAME (illegal)`); }
  }
  const soa = recs.find(r => r.name === apex && r.type === 'SOA');
  const serial = soa ? +soa.data.split(' ')[2] : null;
  const ok = !errs.length && !sem.length;
  const out = [...warn, ...errs];
  if (errs.length) out.push(`zone ${apex}/IN: loading from master file ${file} failed: ${/CNAME and other/.test(errs[0]) ? 'CNAME and other data' : /bad dotted/.test(errs[0]) ? 'bad dotted quad' : /unknown RR/.test(errs[0]) ? 'unknown class/type' : /unbalanced/.test(errs[0]) ? 'unbalanced parentheses' : 'syntax error'}`, `zone ${apex}/IN: not loaded due to errors.`);
  else if (sem.length) out.push(...sem, `zone ${apex}/IN: not loaded due to errors.`);
  else out.push(`zone ${apex}/IN: loaded serial ${serial}`);
  return { ok, recs: ok ? recs : [], serial, out, apex };
}

// ================================================================ named.conf (syntaxe BIND 9)
function confTokens(text, file) {
  const t = []; const s = String(text || ''); let i = 0, ln = 1;
  while (i < s.length) {
    const c = s[i];
    if (c === '\n') { ln++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#' || (c === '/' && s[i + 1] === '/')) { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { const j = s.indexOf('*/', i + 2); const end = j < 0 ? s.length : j + 2; for (let k = i; k < end; k++) if (s[k] === '\n') ln++; i = end; continue; }
    if (c === '"') { const j = s.indexOf('"', i + 1); if (j < 0) { t.push({ t: 'err', v: 'unterminated string', ln, file }); break; } t.push({ t: 'str', v: s.slice(i + 1, j), ln, file }); i = j + 1; continue; }
    if (c === '{' || c === '}' || c === ';') { t.push({ t: c, v: c, ln, file }); i++; continue; }
    let j = i; while (j < s.length && !/[\s{};"#]/.test(s[j]) && !(s[j] === '/' && (s[j + 1] === '/' || s[j + 1] === '*'))) j++;
    t.push({ t: 'w', v: s.slice(i, j), ln, file }); i = j;
  }
  return t;
}
function confParse(files, path, depth = 0) {
  const text = files[path]; if (text == null) return { err: `open: ${path}: file not found` };
  const toks = confTokens(text, path); let i = 0;
  const bad = (tk, msg) => ({ err: `${tk ? tk.file : path}:${tk ? tk.ln : 1}: ${msg}` });
  function block(inner) {
    const list = [];
    while (i < toks.length) {
      const tk = toks[i];
      if (tk.t === 'err') return bad(tk, tk.v);
      if (tk.t === '}') { if (inner) return { list }; return bad(tk, "unexpected token near '}'"); }
      if (tk.t === ';') { i++; continue; }
      const st = { kw: tk.v, args: [], body: null, ln: tk.ln, file: tk.file }; i++;
      for (;;) {
        const x = toks[i];
        if (!x) return bad(toks[toks.length - 1], 'unexpected end of input');
        if (x.t === ';') { i++; break; }
        if (x.t === '}') return bad(x, "missing ';' before '}'");
        if (x.t === '{') {
          i++; const b = block(true); if (b.err) return b; st.body = b.list;
          if (!toks[i] || toks[i].t !== '}') return bad(toks[toks.length - 1], 'unexpected end of input');
          i++; const nx = toks[i];
          if (!nx) return bad(toks[i - 1], "missing ';' at end of input");
          if (nx.t !== ';') return bad(nx, `missing ';' before '${nx.v}'`);
          i++; break;
        }
        st.args.push(x.v); i++;
      }
      if (lc(st.kw) === 'include') {
        if (depth > 6) return bad(tk, 'include nesting too deep');
        const sub = confParse(files, st.args[0], depth + 1); if (sub.err) return { err: `${tk.file}:${tk.ln}: ${sub.err}`.replace(/^(\S+:\d+: )(\S+:\d+: )/, '$2') };
        list.push(...sub.list); continue;
      }
      list.push(st);
    }
    if (inner) return bad(toks[toks.length - 1], 'unexpected end of input');
    return { list };
  }
  return block(false);
}
const TOPKW = ['options', 'zone', 'view', 'acl', 'key', 'logging', 'controls', 'server', 'statistics-channels', 'primaries', 'masters', 'tls', 'trust-anchors', 'dnssec-policy', 'include'];
const OPTKW = ['directory', 'recursion', 'allow-query', 'allow-recursion', 'allow-query-cache', 'allow-transfer', 'allow-update', 'forwarders', 'forward', 'dnssec-validation', 'validate-except', 'listen-on', 'listen-on-v6', 'notify', 'also-notify', 'querylog', 'version', 'auth-nxdomain', 'minimal-responses', 'max-cache-size', 'pid-file', 'empty-zones-enable', 'notify-source', 'transfer-source', 'max-cache-ttl', 'max-ncache-ttl', 'response-policy', 'rate-limit', 'dump-file', 'statistics-file'];
const ZONEKW = ['type', 'file', 'primaries', 'masters', 'allow-transfer', 'allow-query', 'allow-update', 'also-notify', 'notify', 'forwarders', 'forward', 'masterfile-format', 'key-directory', 'dnssec-policy', 'inline-signing', 'check-names', 'zone-statistics', 'journal'];
const VIEWKW = ['match-clients', 'match-destinations', 'match-recursive-only', 'zone', 'include', 'key', 'server', ...OPTKW];
function aml(body) { // address match list
  return (body || []).map(st => {
    let w = st.kw, neg = false; const args = st.args.slice();
    if (w === '!') { neg = true; w = args.shift(); } else if (w.startsWith('!')) { neg = true; w = w.slice(1); }
    if (lc(w) === 'key') return { neg, k: 'key', v: args[0] };
    if (['any', 'none', 'localhost', 'localnets'].includes(lc(w))) return { neg, k: lc(w) };
    if (ip4(w) != null) return { neg, k: 'net', n: ip4(w), l: 32 };
    const c = cidr(w); if (c) return { neg, k: 'net', n: c.n, l: c.l };
    return { neg, k: 'acl', v: w };
  });
}
function amlMatch(list, ip, key, acls, self, depth = 0) {
  for (const e of list || []) {
    let m = false;
    if (e.k === 'any') m = true; else if (e.k === 'none') m = false;
    else if (e.k === 'localhost') m = ip === '127.0.0.1' || ip === self;
    else if (e.k === 'localnets') m = ip === '127.0.0.1' || inNet(ip, ip4(self) & mask(24), 24);
    else if (e.k === 'net') m = inNet(ip, e.n, e.l);
    else if (e.k === 'key') m = !!key && key === e.v;
    else if (e.k === 'acl' && acls[e.v] && depth < 5) { const r = amlMatch(acls[e.v], ip, key, acls, self, depth + 1); if (r === null) continue; m = r; if (!m) { if (e.neg) continue; return false; } }
    if (m) return !e.neg;
  }
  return null;
}
const arg0 = st => st && st.args.length ? st.args[0] : null;
const find = (list, kw) => (list || []).find(s => lc(s.kw) === kw);
function ipsOf(body) { return (body || []).map(s => ({ ip: s.kw, key: lc(s.args[0] || '') === 'key' ? s.args[1] : null })).filter(x => ip4(x.ip) != null); }
function zoneCfg(st, errs) {
  const b = st.body || [], name = nodot(st.args[0] || '');
  for (const s of b) if (!ZONEKW.includes(lc(s.kw))) errs.push(`${s.file}:${s.ln}: unknown option '${s.kw}'`);
  let type = lc(arg0(find(b, 'type')) || '');
  if (type === 'master') type = 'primary'; if (type === 'slave') type = 'secondary';
  const z = { name, type, file: arg0(find(b, 'file')), ln: st.ln, src: st.file };
  if (!type) errs.push(`${st.file}:${st.ln}: zone '${name}': type not present`);
  else if (!['primary', 'secondary', 'forward', 'hint', 'stub', 'mirror', 'static-stub'].includes(type)) errs.push(`${st.file}:${st.ln}: zone '${name}': unknown zone type '${type}'`);
  if ((type === 'primary' || type === 'hint') && !z.file) errs.push(`${st.file}:${st.ln}: zone '${name}': missing 'file' entry`);
  const pr = find(b, 'primaries') || find(b, 'masters'); z.primaries = pr ? ipsOf(pr.body) : [];
  if (type === 'secondary' && !z.primaries.length) errs.push(`${st.file}:${st.ln}: zone '${name}': missing 'primaries' entry`);
  if (type === 'secondary' && !z.file) z.file = null;
  const at = find(b, 'allow-transfer'); if (at) z.allowXfer = aml(at.body);
  const an = find(b, 'also-notify'); z.alsoNotify = an ? ipsOf(an.body).map(x => x.ip) : [];
  const nt = find(b, 'notify'); z.notify = nt ? lc(arg0(nt)) !== 'no' : true;
  const fw = find(b, 'forwarders'); z.fwd = fw ? ipsOf(fw.body).map(x => x.ip) : null;
  const fm = find(b, 'forward'); z.fwdMode = fm ? lc(arg0(fm)) : 'first';
  if (type === 'forward' && !(z.fwd && z.fwd.length)) errs.push(`${st.file}:${st.ln}: zone '${name}': missing 'forwarders' entry`);
  return z;
}
function optsCfg(list, errs, where) {
  const o = {};
  for (const s of list || []) {
    const k = lc(s.kw);
    if (where === 'options' && !OPTKW.includes(k)) { errs.push(`${s.file}:${s.ln}: unknown option '${s.kw}'`); continue; }
    if (k === 'recursion') o.recursion = lc(arg0(s)) !== 'no';
    else if (k === 'allow-recursion') o.allowRec = aml(s.body);
    else if (k === 'allow-query') o.allowQuery = aml(s.body);
    else if (k === 'allow-query-cache') o.allowQC = aml(s.body);
    else if (k === 'allow-transfer') o.allowXfer = aml(s.body);
    else if (k === 'forwarders') o.fwd = ipsOf(s.body).map(x => x.ip);
    else if (k === 'forward') o.fwdMode = lc(arg0(s));
    else if (k === 'also-notify') o.alsoNotify = ipsOf(s.body).map(x => x.ip);
    else if (k === 'notify') o.notify = lc(arg0(s)) !== 'no';
    else if (k === 'directory') o.dir = arg0(s);
  }
  return o;
}
// analyse + contrôle sémantique : { err } ou { cfg }
function bindCheck(files) {
  const p = confParse(files, '/etc/bind/named.conf'); if (p.err) return { err: [p.err] };
  const errs = [], acls = {}, keys = {}, servers = {}, top = [], views = [];
  let opts = {};
  for (const st of p.list) {
    const k = lc(st.kw);
    if (!TOPKW.includes(k)) { errs.push(`${st.file}:${st.ln}: unknown option '${st.kw}'`); continue; }
    if (k === 'options') opts = optsCfg(st.body, errs, 'options');
    else if (k === 'acl') acls[st.args[0]] = aml(st.body);
    else if (k === 'key') { const al = arg0(find(st.body, 'algorithm')), se = arg0(find(st.body, 'secret')); if (!al || !se) errs.push(`${st.file}:${st.ln}: key '${st.args[0]}': ${!al ? 'algorithm' : 'secret'} not present`); keys[st.args[0]] = { alg: lc(al || ''), secret: se || '' }; }
    else if (k === 'server') { const kk = find(st.body, 'keys'); servers[st.args[0]] = { keys: kk ? (kk.body || []).map(x => x.kw) : [] }; }
    else if (k === 'zone') top.push(st);
    else if (k === 'view') views.push(st);
  }
  const mk = (name, match, list, vopts) => {
    const v = { name, match, zones: {}, o: Object.assign({}, opts, vopts) };
    for (const st of list) {
      const z = zoneCfg(st, errs);
      if (v.zones[z.name]) { const pz = v.zones[z.name]; errs.push(`${st.file}:${st.ln}: zone '${z.name}': already exists previous definition: ${pz.src}:${pz.ln}`); continue; }
      v.zones[z.name] = z;
    }
    return v;
  };
  const V = [];
  if (views.length) {
    if (top.length) errs.push(`${top[0].file}:${top[0].ln}: when using 'view' statements, all zones must be in views`);
    for (const st of views) {
      const b = st.body || [];
      for (const s of b) if (!VIEWKW.includes(lc(s.kw))) errs.push(`${s.file}:${s.ln}: unknown option '${s.kw}'`);
      const mc = find(b, 'match-clients');
      V.push(mk(st.args[0], mc ? aml(mc.body) : [{ k: 'any' }], b.filter(s => lc(s.kw) === 'zone'), optsCfg(b.filter(s => !['zone', 'match-clients', 'match-destinations'].includes(lc(s.kw))), errs, 'view')));
    }
  } else V.push(mk('_default', [{ k: 'any' }], top, {}));
  // références indéfinies
  const chk = (list, where) => { for (const e of list || []) { if (e.k === 'acl' && !acls[e.v]) errs.push(`${where}: undefined ACL '${e.v}'`); if (e.k === 'key' && !keys[e.v]) errs.push(`${where}: undefined key '${e.v}'`); } };
  chk(opts.allowRec, '/etc/bind/named.conf.options'); chk(opts.allowXfer, '/etc/bind/named.conf.options');
  for (const v of V) { chk(v.match, `view '${v.name}'`); for (const z of Object.values(v.zones)) { chk(z.allowXfer, `${z.src}:${z.ln}`); for (const p of z.primaries || []) if (p.key && !keys[p.key]) errs.push(`${z.src}:${z.ln}: undefined key '${p.key}'`); } }
  for (const [ip, s] of Object.entries(servers)) for (const k of s.keys) if (!keys[k]) errs.push(`/etc/bind/named.conf.local: server '${ip}': undefined key '${k}'`);
  if (errs.length) return { err: errs };
  return { cfg: { opts, acls, keys, servers, views: V } };
}

// ================================================================ Kea (JSON avec commentaires)
function stripCom(s) {
  let o = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { o += c; if (c === '\\') { o += s[++i] || ''; } else if (c === '"') q = false; continue; }
    if (c === '"') { q = true; o += c; continue; }
    if (c === '#' || (c === '/' && s[i + 1] === '/')) { while (i < s.length && s[i] !== '\n') { o += ' '; i++; } o += s[i] || ''; continue; }
    if (c === '/' && s[i + 1] === '*') { const j = s.indexOf('*/', i + 2); const end = j < 0 ? s.length : j + 2; for (; i < end; i++) o += s[i] === '\n' ? '\n' : ' '; i--; continue; }
    o += c;
  }
  return o;
}
function lineCol(s, pos) { const pre = s.slice(0, pos).split('\n'); return `${pre.length}.${pre[pre.length - 1].length + 1}`; }
const DHCP4KW = ['interfaces-config', 'control-socket', 'control-sockets', 'lease-database', 'hosts-database', 'valid-lifetime', 'min-valid-lifetime', 'max-valid-lifetime', 'renew-timer', 'rebind-timer', 'option-data', 'option-def', 'subnet4', 'shared-networks', 'hooks-libraries', 'loggers', 'multi-threading', 'authoritative', 'reservations', 'host-reservation-identifiers', 'client-classes', 'dhcp-ddns', 'expired-leases-processing', 'sanity-checks', 'calculate-tee-times', 't1-percent', 't2-percent', 'server-tag', 'match-client-id', 'echo-client-id', 'decline-probation-period', 'reservations-global', 'reservations-in-subnet', 'reservations-out-of-pool', 'early-global-reservations-lookup', 'comment', 'user-context', 'boot-file-name', 'next-server', 'server-hostname'];
const SUB4KW = ['id', 'subnet', 'pools', 'option-data', 'reservations', 'valid-lifetime', 'min-valid-lifetime', 'max-valid-lifetime', 'renew-timer', 'rebind-timer', 'relay', 'interface', 'client-class', 'user-context', 'comment', 'reservations-global', 'reservations-in-subnet', 'reservations-out-of-pool', 'authoritative', 'calculate-tee-times', 't1-percent', 't2-percent', 'match-client-id', 'next-server', 'boot-file-name'];
const OPTCODES = { 'subnet-mask': 1, 'time-offset': 2, routers: 3, 'time-servers': 4, 'domain-name-servers': 6, 'host-name': 12, 'domain-name': 15, 'broadcast-address': 28, 'ntp-servers': 42, 'vendor-encapsulated-options': 43, 'netbios-name-servers': 44, 'dhcp-lease-time': 51, 'tftp-server-name': 66, 'boot-file-name': 67, 'domain-search': 119, 'classless-static-route': 121, 'v4-captive-portal': 114 };
const OPTIP = ['routers', 'domain-name-servers', 'ntp-servers', 'time-servers', 'netbios-name-servers'];
const HOOKDIR = '/usr/lib/x86_64-linux-gnu/kea/hooks/';
const HOOKS = ['libdhcp_ha.so', 'libdhcp_lease_cmds.so', 'libdhcp_stat_cmds.so', 'libdhcp_mysql.so', 'libdhcp_pgsql.so', 'libdhcp_bootp.so', 'libdhcp_run_script.so', 'libdhcp_flex_option.so', 'libdhcp_perfmon.so'];
function rangeOf(p) {
  const m = String(p).match(/^\s*([\d.]+)\s*-\s*([\d.]+)\s*$/); if (m) { const a = ip4(m[1]), b = ip4(m[2]); return a != null && b != null && a <= b ? [a, b] : null; }
  const c = cidr(p); return c ? [c.n, c.n + 2 ** (32 - c.l) - 1] : null;
}
function optList(arr, file, src, errs, where) {
  const o = {};
  for (const x of arr || []) {
    let name = x.name; if (!name && x.code != null) name = Object.keys(OPTCODES).find(k => OPTCODES[k] === +x.code) || 'option-' + x.code;
    if (!name || (!OPTCODES[name] && !/^option-\d+$/.test(name))) { errs.push(`${file}:${posOf(src, '"' + (x.name || '') + '"')}: definition for the option 'dhcp4.${x.name}' does not exist`); continue; }
    const data = String(x.data == null ? '' : x.data);
    if (OPTIP.includes(name)) { const ips = data.split(',').map(s => s.trim()).filter(Boolean); const badIp = ips.find(s => ip4(s) == null); if (badIp || !ips.length) { errs.push(`option data does not match option definition (code ${OPTCODES[name]}): Failed to convert string to address '${badIp || ''}': Invalid argument (${file}:${posOf(src, data)})`); continue; } o[name] = ips; }
    else o[name] = data;
  }
  return o;
}
function posOf(src, needle) { const i = src.indexOf(needle); return i < 0 ? '1.1' : lineCol(src, i).replace('.', ':'); }
function keaCheck(text, file, files) {
  const src = stripCom(String(text || '')).replace(/,(\s*[}\]])/g, ' $1');
  let j;
  try { j = JSON.parse(src); }
  catch (e) {
    const m = String(e.message).match(/position (\d+)/); const pos = m ? +m[1] : src.length;
    const ch = src[pos]; const tok = ch == null ? 'end of file' : ch === '"' ? 'constant string' : /[{}[\],:]/.test(ch) ? ch : (src.slice(pos).match(/^[^\s,{}[\]:]+/) || [ch])[0];
    return { err: `${file}:${lineCol(src, pos)}: syntax error, unexpected ${tok}` };
  }
  if (!j || typeof j !== 'object' || !j.Dhcp4) return { err: `${file}: no Dhcp4 map found` };
  const D4 = j.Dhcp4, errs = [];
  for (const k of Object.keys(D4)) if (!DHCP4KW.includes(k)) return { err: `${file}:${lineCol(src, src.indexOf('"' + k + '"'))}: got unexpected keyword "${k}" in Dhcp4 map.` };
  const ifs = ((D4['interfaces-config'] || {}).interfaces || []).slice();
  const gopts = optList(D4['option-data'], file, src, errs);
  const valid = +D4['valid-lifetime'] || 7200;
  const subs = [], ids = new Set();
  for (const s of D4.subnet4 || []) {
    for (const k of Object.keys(s)) if (!SUB4KW.includes(k)) return { err: `${file}:${lineCol(src, src.indexOf('"' + k + '"'))}: got unexpected keyword "${k}" in subnet4 map.` };
    const c = cidr(s.subnet); if (!c) { errs.push(`Failed to convert string to address '${s.subnet}' (${file}:${posOf(src, String(s.subnet))})`); continue; }
    if (subs.some(x => x.n === c.n && x.l === c.l)) { errs.push(`subnet with the prefix of '${s.subnet}' already exists (${file}:${posOf(src, s.subnet)})`); continue; }
    const id = s.id != null ? +s.id : subs.length + 1;
    if (ids.has(id)) { errs.push(`ID of the new IPv4 subnet '${id}' is already in use (${file}:${posOf(src, '"id": ' + id)})`); continue; } ids.add(id);
    const pools = [];
    for (const p of s.pools || []) {
      const r = rangeOf(p.pool); if (!r) { errs.push(`Failed to parse pool definition: ${p.pool} (${file}:${posOf(src, String(p.pool))})`); continue; }
      if (!inNet(r[0], c.n, c.l) || !inNet(r[1], c.n, c.l)) { errs.push(`a pool of type V4, with the following address range: ${f4(r[0])}-${f4(r[1])} does not match the prefix of a subnet: ${f4(c.n)}/${c.l} (${file}:${posOf(src, String(p.pool))})`); continue; }
      pools.push(r);
    }
    const res = [];
    for (const r of s.reservations || []) {
      const a = ip4(r['ip-address']);
      if (r['ip-address'] != null && (a == null || !inNet(a, c.n, c.l))) { errs.push(`specified reservation '${r['ip-address']}' is not within the IPv4 subnet '${f4(c.n)}/${c.l}' (${file}:${posOf(src, String(r['ip-address']))})`); continue; }
      const mac = lc(r['hw-address'] || ''); if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(mac)) { errs.push(`invalid host identifier value '${r['hw-address'] || ''}' (${file}:${posOf(src, String(r['hw-address'] || 'reservations'))})`); continue; }
      res.push({ mac, ip: r['ip-address'], host: r.hostname || '' });
    }
    subs.push({ id, n: c.n, l: c.l, net: f4(c.n) + '/' + c.l, pools, res, opts: optList(s['option-data'], file, src, errs), valid: s['valid-lifetime'] != null ? +s['valid-lifetime'] : null });
  }
  let ha = null, leaseCmds = false;
  for (const h of D4['hooks-libraries'] || []) {
    const lib = String(h.library || ''); const base = lib.slice(lib.lastIndexOf('/') + 1);
    if (!lib.startsWith(HOOKDIR) || !HOOKS.includes(base) || (files && files[lib] === null)) return { err: `hooks libraries failed to validate - library or libraries in error are: ${lib}` };
    if (base === 'libdhcp_lease_cmds.so') leaseCmds = true;
    if (base === 'libdhcp_ha.so') {
      const cfgs = ((h.parameters || {})['high-availability']) || []; const c0 = cfgs[0];
      if (!c0) return { err: `${file}: 'high-availability' parameter is mandatory for the HA hook library` };
      const peers = (c0.peers || []).map(p => ({ name: p.name, url: p.url, role: p.role, ip: (String(p.url || '').match(/^https?:\/\/([\d.]+):(\d+)\/?$/) || [])[1] || null, port: +((String(p.url || '').match(/:(\d+)\/?$/) || [])[1] || 0) }));
      if (!['hot-standby', 'load-balancing', 'passive-backup'].includes(c0.mode)) return { err: `HA: unsupported value '${c0.mode}' for mode parameter` };
      if (!peers.some(p => p.name === c0['this-server-name'])) return { err: `HA: '${c0['this-server-name']}' is not specified as a server name in the peers list` };
      for (const p of peers) { if (!p.ip) return { err: `HA: invalid URL '${p.url}' for server ${p.name}` }; if (!['primary', 'secondary', 'standby', 'backup'].includes(p.role)) return { err: `HA: unsupported value '${p.role}' for role parameter` }; }
      ha = { me: c0['this-server-name'], mode: c0.mode, peers, mt: !!(c0['multi-threading'] || {})['http-dedicated-listener'] };
    }
  }
  if (errs.length) return { err: errs[0] };
  const cs = D4['control-socket']; const sock = cs && cs['socket-type'] === 'unix' ? cs['socket-name'] : null;
  return { cfg: { ifs, gopts, valid, subs, ha, leaseCmds, sock } };
}

// ================================================================ chrony, systemd-networkd, systemd-resolved
const CHRONYKW = ['server', 'pool', 'peer', 'allow', 'deny', 'local', 'makestep', 'confdir', 'sourcedir', 'keyfile', 'driftfile', 'ntsdumpdir', 'log', 'logdir', 'maxupdateskew', 'rtcsync', 'leapsectz', 'hwtimestamp', 'bindaddress', 'port', 'cmdallow', 'minsources', 'include', 'maxdistance', 'rtcfile', 'dumpdir', 'initstepslew', 'smoothtime'];
function dirFiles(files, dir, ext) { return Object.keys(files).filter(p => p.startsWith(dir.replace(/\/$/, '') + '/') && p.endsWith(ext) && files[p] != null && !p.slice(dir.length + 1).includes('/')).sort(); }
function chronyCheck(files) {
  const c = { srcs: [], allow: [], deny: [], local: null, makestep: null };
  const one = (path, srcOnly) => {
    const lines = String(files[path] || '').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].replace(/[#!;%].*$/, '').trim(); if (!l) continue;
      const t = l.split(/\s+/), k = lc(t[0]);
      if (!CHRONYKW.includes(k) || (srcOnly && !['server', 'pool', 'peer'].includes(k))) return `Fatal error : Invalid directive at line ${i + 1} in file ${path}`;
      if (k === 'server' || k === 'pool' || k === 'peer') { if (!t[1]) return `Fatal error : Could not parse ${k} directive at line ${i + 1} in file ${path}`; const ms = t.indexOf('maxsources'); c.srcs.push({ kind: k, host: lc(t[1]), iburst: t.includes('iburst'), prefer: t.includes('prefer'), max: ms > 0 ? +t[ms + 1] || 4 : 4 }); }
      else if (k === 'allow' || k === 'deny') { const v = t[1] || 'all'; const x = v === 'all' ? { n: 0, l: 0 } : ip4(v) != null ? { n: ip4(v), l: 32 } : cidr(v); if (!x) return `Fatal error : Could not parse address in ${k} directive at line ${i + 1} in file ${path}`; c[k].push(x); }
      else if (k === 'local') { const s = t.indexOf('stratum'); c.local = s > 0 ? +t[s + 1] || 10 : 10; }
      else if (k === 'makestep') c.makestep = [+t[1] || 1, +t[2] || 3];
      else if (k === 'confdir') { for (const f of dirFiles(files, t[1], '.conf')) { const e = one(f, false); if (e) return e; } }
      else if (k === 'sourcedir') { for (const f of dirFiles(files, t[1], '.sources')) { const e = one(f, true); if (e) return e; } }
    }
    return null;
  };
  const e = one('/etc/chrony/chrony.conf', false); if (e) return { err: e };
  return { cfg: c };
}
function iniParse(text) { const o = {}; let sec = ''; for (const raw of String(text || '').split('\n')) { const l = raw.trim(); if (!l || /^[#;]/.test(l)) continue; const m = l.match(/^\[(.+)\]$/); if (m) { sec = m[1]; continue; } const kv = l.match(/^([^=]+?)\s*=\s*(.*)$/); if (kv) ((o[sec] ||= {})[kv[1]] ||= []).push(kv[2]); } return o; }
function netdParse(text) {
  const o = iniParse(text), n = o.Network || {}, d4 = o.DHCPv4 || {};
  const all = k => (n[k] || []).flatMap(v => v.split(/\s+/)).filter(Boolean);
  const dhcp = /^(yes|ipv4|true)$/i.test((n.DHCP || [''])[0]);
  const addr = (n.Address || [])[0] || null;
  return { dhcp, addr, gw: (n.Gateway || [])[0] || null, dns: all('DNS').filter(x => ip4(x) != null), dom: all('Domains'), ntp: all('NTP'), useDNS: !/^(no|false)$/i.test((d4.UseDNS || ['yes'])[0]), useDom: !/^(no|false)$/i.test((d4.UseDomains || ['yes'])[0]), bad: all('DNS').filter(x => ip4(x) == null) };
}
function resolvedParse(files) {
  const merged = [files['/etc/systemd/resolved.conf'] || '', ...dirFiles(files, '/etc/systemd/resolved.conf.d', '.conf').map(p => files[p])].join('\n[Resolve]\n');
  const o = iniParse(merged).Resolve || {};
  const last = k => o[k] ? o[k][o[k].length - 1] : null;
  return { dns: (last('DNS') || '').split(/\s+/).filter(x => ip4(x.replace(/#.*$/, '')) != null).map(x => x.replace(/#.*$/, '')), dom: (last('Domains') || '').split(/\s+/).filter(Boolean), cache: !/^(no|false)$/i.test(last('Cache') || 'yes') };
}
function resolvConf(text) { const ns = [], search = []; for (const l of String(text || '').split('\n')) { const t = l.trim().split(/\s+/); if (t[0] === 'nameserver' && ip4(t[1]) != null) ns.push(t[1]); if (t[0] === 'search' || t[0] === 'domain') search.push(...t.slice(1)); } return { ns: ns.slice(0, 3), search }; }
function hostsLookup(text, name) { name = nodot(name); for (const l of String(text || '').split('\n')) { const t = l.replace(/#.*$/, '').trim().split(/\s+/); if (t.length > 1 && t.slice(1).some(x => lc(x) === name)) return t[0]; } return null; }

// ================================================================ machines
function mkLinux(name, o = {}) {
  const hw = HW[name];
  const d = { kind: 'linux', name, host: name, ip: hw.ip, seg: hw.seg, mac: hw.mac, role: hw.role, files: baseFiles(name, hw), svc: baseSvc(hw, name), jr: {}, off: 0, up: true,
    leases: [], bind: null, kea: null, chr: null, net: null, res: null, rcache: {}, bcache: {}, lease: null, krb: null, ntp: null, nid: 2, inet: hw.role === 'dns' || hw.role === 'sonde' };
  for (const [p, c] of Object.entries(o.files || {})) { if (c === null) delete d.files[p]; else d.files[p] = c; }
  for (const [u, s] of Object.entries(o.svc || {})) { if (s === null) delete d.svc[u]; else d.svc[u] = Object.assign({ active: 'active', enabled: true, since: -3600 * 26, pid: 900 }, d.svc[u] || {}, s); }
  if (o.off) d.off = o.off;
  return d;
}
function rec(name, type, data, ttl = 3600, ts = 0) { return { name, type, data, ttl, ts }; }
function winZoneAurora() {
  const old = BASE - 86400000 * 104, mid = BASE - 86400000 * 3;
  return { name: 'aurora.local', type: 'Primary', ds: true, rep: 'Domain', dyn: 'Secure', aging: false, auto: false, rev: false, master: [], recs: [
    rec('@', 'SOA', '[25][srv-ad01.aurora.local.][hostmaster.aurora.local.]', 3600), rec('@', 'NS', 'srv-ad01.aurora.local.', 3600), rec('@', 'NS', 'srv-ad02.aurora.local.', 3600),
    rec('@', 'A', '10.10.20.10', 600, mid), rec('@', 'A', '10.10.20.11', 600, mid),
    rec('_kerberos._tcp', 'SRV', '0 100 88 srv-ad01.aurora.local.', 600, mid), rec('_kerberos._tcp', 'SRV', '0 100 88 srv-ad02.aurora.local.', 600, mid),
    rec('_ldap._tcp', 'SRV', '0 100 389 srv-ad01.aurora.local.', 600, mid), rec('_ldap._tcp', 'SRV', '0 100 389 srv-ad02.aurora.local.', 600, mid),
    rec('DomainDnsZones', 'A', '10.10.20.10', 600, mid), rec('ForestDnsZones', 'A', '10.10.20.10', 600, mid),
    rec('srv-ad01', 'A', '10.10.20.10', 3600), rec('srv-ad02', 'A', '10.10.20.11', 3600),
    rec('srv-print01', 'A', '10.10.20.31', 1200, old), rec('pc-accueil02', 'A', '10.10.10.131', 1200, BASE - 86400000 * 61),
    rec('adm-ql01', 'A', '10.10.10.42', 1200, mid), rec('srv-fichiers01', 'A', '10.10.20.40', 3600),
  ] };
}
function mkWin(name, o = {}) {
  const hw = HW[name];
  const zones = {};
  const z = (n, t, extra = {}) => { zones[n] = Object.assign({ name: n, type: t, ds: false, rep: 'None', dyn: 'None', aging: false, auto: false, rev: /in-addr\.arpa$/.test(n), master: [], recs: [] }, extra); };
  zones['aurora.local'] = winZoneAurora();
  z('_msdcs.aurora.local', 'Primary', { ds: true, rep: 'Forest', dyn: 'Secure', recs: [rec('@', 'NS', 'srv-ad01.aurora.local.'), rec('gc._tcp', 'SRV', '0 100 3268 srv-ad01.aurora.local.', 600)] });
  for (const n of ['0.in-addr.arpa', '127.in-addr.arpa', '255.in-addr.arpa']) z(n, 'Primary', { auto: true });
  z('TrustAnchors', 'Primary', { ds: true, rep: 'Forest' });
  const d = { kind: 'win', name, host: name, ip: hw.ip, seg: hw.seg, mac: hw.mac, off: 0, up: true,
    dns: { zones, fwd: ['10.10.20.53', '10.10.20.54'], root: true, cache: {}, scav: { on: false, days: 7 } },
    dhcp: { installed: true, auth: true, scopes: {}, fo: {}, leases: [], sopts: { 6: ['10.10.20.10', '10.10.20.11'], 15: 'aurora.local' } },
    w32: { type: 'NT5DS', peers: '', flags: '', reliable: false, vmic: false, host: 0, src: name === 'SRV-AD01' ? 'Local CMOS Clock' : 'SRV-AD01.aurora.local', last: -600, pdc: name === 'SRV-AD01' },
    svc: { DNS: 'Running', DHCPServer: 'Running', W32Time: 'Running', NTDS: 'Running', Netlogon: 'Running', Kdc: 'Running' }, reg: {}, pid: 3000 };
  if (o.set) o.set(d);
  return d;
}
const svcOn = (d, u) => !!(d && d.up && d.svc && d.svc[u] && d.svc[u].active === 'active');
function jr(L, d, unit, line, proc) { const p = proc || unit; (d.jr[unit] ||= []).push(`${jts(L, d)} ${d.host} ${p}[${(d.svc[unit] || {}).pid || 1}]: ${line}`); if (d.jr[unit].length > 80) d.jr[unit].splice(0, d.jr[unit].length - 80); }
function jsys(L, d, unit, line) { (d.jr[unit] ||= []).push(`${jts(L, d)} ${d.host} systemd[1]: ${line}`); }
const ALIAS = { bind9: 'named', 'bind9.service': 'named', chronyd: 'chrony', 'named.service': 'named', 'chrony.service': 'chrony', 'kea-dhcp4': 'kea-dhcp4-server' };
const unitName = u => { u = String(u || ''); if (ALIAS[u]) return ALIAS[u]; return u.replace(/\.service$/, ''); };
const UDESC = { named: 'BIND Domain Name Server', 'kea-dhcp4-server': 'Kea IPv4 DHCP daemon', 'isc-dhcp-server': 'LSB: DHCP server', chrony: 'chrony, an NTP client/server', 'systemd-networkd': 'Network Configuration', 'systemd-resolved': 'Network Name Resolution', ssh: 'OpenBSD Secure Shell server', cron: 'Regular background program processing daemon', nginx: 'A high performance web server and a reverse proxy server' };

// ---------------------------------------------------------------- BIND
function loadBind(L, d, cfg, why) {
  const prev = d.bind; const B = { cfg, views: [], t: L.t };
  for (const v of cfg.views) {
    const VV = { name: v.name, match: v.match, o: v.o, zones: {} };
    for (const z of Object.values(v.zones)) {
      const Z = Object.assign({}, z, { loaded: false, recs: [], serial: null, xfer: null });
      const pz = prev && (prev.views.find(x => x.name === v.name) || {}).zones; const old = pz && pz[z.name];
      if (z.type === 'primary') {
        const r = parseZone(d.files[z.file], z.name, z.file);
        if (d.files[z.file] == null) jr(L, d, 'named', `zone ${z.name}/IN${v.name !== '_default' ? '/' + v.name : ''}: loading from master file ${z.file} failed: file not found`);
        else for (const l of r.out) jr(L, d, 'named', l.replace(`zone ${z.name}/IN:`, `zone ${z.name}/IN${v.name !== '_default' ? '/' + v.name : ''}:`));
        if (r.ok) {
          Z.loaded = true; Z.recs = r.recs; Z.serial = r.serial;
          if (old && old.loaded && old.serial === r.serial && JSON.stringify(old.recs.map(x => [x.name, x.type, x.data, x.ttl])) !== JSON.stringify(r.recs.map(x => [x.name, x.type, x.data, x.ttl]))) { Z.stale = true; jr(L, d, 'named', `zone ${z.name}/IN: zone serial (${r.serial}) unchanged. zone may fail to transfer to secondaries.`); }
          Z.changed = !old || !old.loaded || old.serial !== r.serial;
        }
      } else if (z.type === 'secondary') {
        if (old && old.loaded) { Z.loaded = true; Z.recs = old.recs; Z.serial = old.serial; }
        else if (z.file && d.files[z.file] && d.files[z.file].startsWith('\u0000RAW')) { try { const j = JSON.parse(d.files[z.file].slice(d.files[z.file].indexOf('\u0001') + 1)); Z.loaded = true; Z.recs = j.recs; Z.serial = j.serial; } catch (e) { /* fichier abîmé */ } }
        Z.need = true;
      } else if (z.type === 'hint') Z.loaded = true;
      VV.zones[z.name] = Z;
    }
    B.views.push(VV);
  }
  d.bind = B;
  if (why) jr(L, d, 'named', why);
}
function startNamed(L, d) {
  const r = bindCheck(d.files);
  if (r.err) { for (const e of r.err) jr(L, d, 'named', e); jr(L, d, 'named', 'loading configuration: failure'); jr(L, d, 'named', 'exiting (due to fatal error)'); return false; }
  jr(L, d, 'named', 'starting BIND 9.20.15-1~deb13u1-Debian (Stable Release) <id:3c9c0a4>');
  jr(L, d, 'named', "loading configuration from '/etc/bind/named.conf'");
  d.bind = null; loadBind(L, d, r.cfg);
  jr(L, d, 'named', 'all zones loaded'); jr(L, d, 'named', 'running');
  bindAfterLoad(L, d, true);
  return true;
}
// rechargement (rndc reload / reconfig) : { err } si named.conf est invalide
function reloadNamed(L, d, mode, zone) {
  if (mode === 'zone') {
    const hits = []; for (const v of d.bind.views) if (v.zones[zone]) hits.push([v, v.zones[zone]]);
    if (!hits.length) return { err: 'rndc: \'reload\' failed: not found\nno matching zone \'' + zone + '\' in any view' };
    let changed = false;
    for (const [v, Z] of hits) {
      if (Z.type === 'secondary') { refreshSec(L, d, v, Z, 'reload'); continue; }
      const r = parseZone(d.files[Z.file], Z.name, Z.file); for (const l of r.out) jr(L, d, 'named', l);
      if (!r.ok) return { err: `rndc: 'reload' failed: ${/CNAME/.test(r.out.join()) ? 'CNAME and other data' : /SOA/.test(r.out.join()) ? 'no SOA' : /has no address/.test(r.out.join()) ? 'bad zone' : 'bad dotted quad'}` };
      if (r.serial === Z.serial && JSON.stringify(r.recs.map(x => [x.name, x.type, x.data, x.ttl])) === JSON.stringify(Z.recs.map(x => [x.name, x.type, x.data, x.ttl]))) return { out: 'zone reload up-to-date' };
      if (r.serial === Z.serial) { Z.stale = true; jr(L, d, 'named', `zone ${Z.name}/IN: zone serial (${r.serial}) unchanged. zone may fail to transfer to secondaries.`); } else Z.stale = false;
      Z.changed = r.serial !== Z.serial; Z.recs = r.recs; Z.serial = r.serial; Z.loaded = true; changed = true;
    }
    bindAfterLoad(L, d, false);
    return { out: changed ? 'zone reload queued' : 'zone refresh queued' };
  }
  const r = bindCheck(d.files);
  if (r.err) { for (const e of r.err) jr(L, d, 'named', e); jr(L, d, 'named', `reloading configuration failed: ${/missing ';'/.test(r.err[0]) ? 'unexpected token' : /undefined/.test(r.err[0]) ? 'not found' : 'failure'}`); return { err: `rndc: '${mode}' failed: ${/missing ';'/.test(r.err[0]) ? 'unexpected token' : /undefined/.test(r.err[0]) ? 'not found' : 'failure'}` }; }
  if (mode === 'reconfig') {
    // reconfig : nouvelle configuration, mais les zones déjà chargées ne sont pas relues
    const prev = d.bind; loadBind(L, d, r.cfg, 'reloading configuration succeeded');
    for (const v of d.bind.views) { const pv = prev.views.find(x => x.name === v.name); if (!pv) continue; for (const Z of Object.values(v.zones)) { const o = pv.zones[Z.name]; if (o && o.loaded && Z.type === 'primary' && o.type === 'primary') { Z.recs = o.recs; Z.serial = o.serial; Z.changed = false; Z.stale = o.stale; } } }
    jr(L, d, 'named', 'scheduled loading new zones');
    bindAfterLoad(L, d, false); return { out: '' };
  }
  loadBind(L, d, r.cfg, 'reloading configuration succeeded'); jr(L, d, 'named', 'reloading zones succeeded'); jr(L, d, 'named', 'all zones loaded');
  bindAfterLoad(L, d, false);
  return { out: 'server reload successful' };
}
function bindAfterLoad(L, d, boot) {
  for (const v of d.bind.views) for (const Z of Object.values(v.zones)) {
    if (Z.type === 'secondary' && Z.need) { Z.need = false; refreshSec(L, d, v, Z, boot ? 'boot' : 'load'); }
    if (Z.type === 'primary' && Z.loaded && Z.changed) { Z.changed = false; sendNotify(L, d, v, Z); }
  }
}
function zoneAddrs(Z, host) { host = nodot(host); return Z.recs.filter(r => r.name === host && r.type === 'A').map(r => r.data); }
function sendNotify(L, d, v, Z) {
  if (Z.notify === false || v.o.notify === false) return;
  const targets = new Set(Z.alsoNotify && Z.alsoNotify.length ? Z.alsoNotify : (v.o.alsoNotify || []));
  for (const ns of Z.recs.filter(r => r.name === Z.name && r.type === 'NS')) for (const ip of zoneAddrs(Z, ns.data)) targets.add(ip);
  const soa = Z.recs.find(r => r.type === 'SOA'); const mname = soa ? nodot(soa.data.split(' ')[0]) : '';
  for (const ip of [...targets]) if (zoneAddrs(Z, mname).includes(ip) || ip === d.ip) targets.delete(ip);
  if (!targets.size) return;
  jr(L, d, 'named', `zone ${Z.name}/IN${v.name !== '_default' ? '/' + v.name : ''}: sending notifies (serial ${Z.serial})`);
  for (const ip of targets) {
    const s = devByIp(L, ip); if (!s || s.kind !== 'linux' || !svcOn(s, 'named') || !s.bind) continue;
    for (const sv of s.bind.views) { const SZ = sv.zones[Z.name]; if (!SZ || SZ.type !== 'secondary' || !SZ.primaries.some(p => p.ip === d.ip)) continue;
      jr(L, s, 'named', `client @0x7f3a2c01b168 ${d.ip}#${40000 + (L.seq % 9000)}: received notify for zone '${Z.name}'`);
      refreshSec(L, s, sv, SZ, 'notify'); }
  }
}
function keyFor(d, ip, p) { if (p && p.key) return p.key; const s = d.bind.cfg.servers[ip]; return s && s.keys.length ? s.keys[0] : null; }
function refreshSec(L, d, v, Z, via) {
  let done = false;
  for (const p of Z.primaries) {
    const P = devByIp(L, p.ip); const tag = `transfer of '${Z.name}/IN' from ${p.ip}#53`;
    if (!P || !svcOn(P, 'named') || !P.bind) { jr(L, d, 'named', `zone ${Z.name}/IN: refresh: retry limit for primary ${p.ip}#53 exceeded (source 0.0.0.0#0)`); ev(L, 'xfer', { to: d.name, zone: Z.name, ok: false, why: 'timeout', via }); continue; }
    const kn = keyFor(d, p.ip, p), mine = kn ? d.bind.cfg.keys[kn] : null, theirs = kn ? P.bind.cfg.keys[kn] : null;
    if (kn && (!theirs || theirs.alg !== mine.alg || theirs.secret !== mine.secret)) {
      jr(L, P, 'named', `client @0x7f1d9c0aa168 ${d.ip}#53211: request has invalid signature: TSIG ${kn}: tsig verify failure (${theirs ? 'BADSIG' : 'BADKEY'})`);
      jr(L, d, 'named', `zone ${Z.name}/IN: refresh: failure trying primary ${p.ip}#53 (source 0.0.0.0#0): tsig verify failure`); ev(L, 'xfer', { to: d.name, zone: Z.name, ok: false, why: theirs ? 'badsig' : 'badkey', via }); continue;
    }
    if (kn && Math.abs((d.off || 0) - (P.off || 0)) > 300) {
      jr(L, P, 'named', `client @0x7f1d9c0aa168 ${d.ip}#53211: request has invalid signature: TSIG ${kn}: tsig verify failure (BADTIME)`);
      jr(L, d, 'named', `zone ${Z.name}/IN: refresh: failure trying primary ${p.ip}#53 (source 0.0.0.0#0): tsig verify failure`); ev(L, 'xfer', { to: d.name, zone: Z.name, ok: false, why: 'badtime', via }); continue;
    }
    const PV = pickView(P, d.ip, kn); const PZ = PV && PV.zones[Z.name];
    if (!PZ || !PZ.loaded || (PZ.type !== 'primary' && PZ.type !== 'secondary')) { jr(L, d, 'named', `zone ${Z.name}/IN: refresh: unexpected rcode (REFUSED) from primary ${p.ip}#53 (source 0.0.0.0#0)`); ev(L, 'xfer', { to: d.name, zone: Z.name, ok: false, why: 'notauth', via }); continue; }
    if (Z.loaded && Z.serial === PZ.serial) { done = true; if (via === 'retransfer' || via === 'boot') ev(L, 'xfer', { to: d.name, zone: Z.name, ok: true, serial: Z.serial, via: via + '-uptodate' }); continue; }
    const allow = amlMatch(PZ.allowXfer || PV.o.allowXfer || [{ k: 'none' }], d.ip, kn, P.bind.cfg.acls, P.ip) === true;
    jr(L, d, 'named', `zone ${Z.name}/IN: Transfer started.`);
    if (!allow) {
      jr(L, P, 'named', `client @0x7f1d9c0aa168 ${d.ip}#40121${kn ? '/key ' + kn : ''} (${Z.name}): zone transfer '${Z.name}/AXFR/IN' denied`);
      jr(L, d, 'named', `${tag}: connected using ${d.ip}#40121`); jr(L, d, 'named', `${tag}: failed while receiving responses: REFUSED`); jr(L, d, 'named', `${tag}: Transfer status: REFUSED`);
      ev(L, 'xfer', { to: d.name, zone: Z.name, ok: false, why: 'refused', via }); continue;
    }
    Z.recs = PZ.recs.map(r => Object.assign({}, r)); Z.serial = PZ.serial; Z.loaded = true; Z.key = kn;
    const path = Z.file || `/var/cache/bind/${Z.name}.db`;
    d.files[path] = `\u0000RAW\u0000\u0000\u0000\u0002${Z.name}\u0001` + JSON.stringify({ serial: Z.serial, recs: Z.recs });
    jr(L, P, 'named', `client @0x7f1d9c0aa168 ${d.ip}#40121${kn ? '/key ' + kn : ''} (${Z.name}): transfer of '${Z.name}/IN': AXFR started${kn ? ': TSIG ' + kn : ''} (serial ${Z.serial})`);
    jr(L, P, 'named', `client @0x7f1d9c0aa168 ${d.ip}#40121${kn ? '/key ' + kn : ''} (${Z.name}): transfer of '${Z.name}/IN': AXFR ended: 1 messages, ${Z.recs.length + 1} records, ${Z.recs.length * 31 + 60} bytes, 0.001 secs`);
    jr(L, d, 'named', `${tag}: connected using ${d.ip}#40121${kn ? ' TSIG ' + kn : ''}`);
    jr(L, d, 'named', `zone ${Z.name}/IN: transferred serial ${Z.serial}${kn ? ": TSIG '" + kn + "'" : ''}`);
    jr(L, d, 'named', `${tag}: Transfer completed: 1 messages, ${Z.recs.length + 1} records, ${Z.recs.length * 31 + 60} bytes, 0.001 secs (${(Z.recs.length * 31 + 60) * 1000} bytes/sec) (serial ${Z.serial})`);
    ev(L, 'xfer', { to: d.name, zone: Z.name, ok: true, serial: Z.serial, key: kn, via });
    done = true; break;
  }
  return done;
}
function pickView(d, ip, key) { if (!d.bind) return null; for (const v of d.bind.views) if (amlMatch(v.match, ip, key, d.bind.cfg.acls, d.ip) === true) return v; return null; }

// ---------------------------------------------------------------- moteur de résolution
const RESP = (rcode, o = {}) => Object.assign({ rcode, aa: false, ra: false, an: [], ns: [], ad: [] }, o);
const TIMEOUT = { err: 'timeout', rcode: null, an: [], ns: [], ad: [] }, REFUSEDC = { err: 'refused', rcode: null, an: [], ns: [], ad: [] };
function devByIp(L, ip, from) {
  if ((ip === '127.0.0.1' || ip === '127.0.0.53' || ip === 'localhost') && from) return from;
  for (const d of Object.values(L.D)) if (d.kind !== 'ios' && (d.ip === ip || (d.lease && d.lease.ip === ip))) return d;
  if (L.nat53 && ip === '203.0.113.53') return L.D['srv-dns01'] || null;
  return null;
}
function hostIp(d) { if (!d) return '0.0.0.0'; if (d.kind === 'linux' && d.role === 'poste') { if (d.net && !d.net.dhcp && d.net.addr) return d.net.addr.split('/')[0]; return d.lease ? d.lease.ip : null; } return d.ip; }
function canReach(L, from, ip) {
  if (!from) return true;
  const ext = from.seg === 'ext';
  if (PUBRES.includes(ip) || NTPPUB[ip] != null || /^198\.51\.100\./.test(ip)) return ext || !!from.inet;
  if (ip === '203.0.113.53') return ext ? !!L.nat53 : true;
  if (ext) return false;
  const src = hostIp(from); if (!src) return false;
  if (from.role === 'poste' && from.lease && from.lease.by === 'rogue') return /^192\.168\.8\./.test(ip);
  if (/^192\.168\./.test(ip)) return false;
  return true;
}
let PASS = null;
function passiveZone(ip) { PASS ||= {}; if (!PASS[ip]) { const p = PASSIVE_DNS[ip]; PASS[ip] = { name: p.zone, type: 'primary', loaded: true, recs: p.recs.map(([name, ttl, type, data]) => ({ name, ttl, type, data })) }; } return PASS[ip]; }
function parent(n) { const i = n.indexOf('.'); return i < 0 ? '' : n.slice(i + 1); }
function authLookup(Z, q, t) {
  const apex = Z.name, recs = Z.recs;
  const chain = []; for (let n = q; n && n !== apex; n = parent(n)) chain.unshift(n);
  if (q !== apex && !q.endsWith('.' + apex)) return { rcode: 'REFUSED', an: [], ns: [] };
  for (const n of chain) { const ns = recs.filter(r => r.name === n && r.type === 'NS'); if (ns.length && !(n === q && t === 'DS')) return { ref: true, cut: n, ns, ad: recs.filter(r => (r.type === 'A' || r.type === 'AAAA') && ns.some(x => nodot(x.data) === r.name)) }; }
  const soa = recs.filter(r => r.name === apex && r.type === 'SOA').map(r => Object.assign({}, r, { ttl: Math.min(r.ttl, +r.data.split(' ')[6]) }));
  const here = recs.filter(r => r.name === q);
  if (!here.length) { const ent = recs.some(r => r.name.endsWith('.' + q)); return { rcode: ent ? 'NOERROR' : 'NXDOMAIN', an: [], ns: soa }; }
  const m = here.filter(r => r.type === t || t === 'ANY');
  if (m.length) return { rcode: 'NOERROR', an: m, ns: [] };
  const c = here.find(r => r.type === 'CNAME');
  if (c) { const tg = nodot(c.data); if (tg === apex || tg.endsWith('.' + apex)) { const s = authLookup(Z, tg, t); return { rcode: s.rcode === 'REFUSED' ? 'NOERROR' : s.rcode, an: [c, ...(s.an || [])], ns: s.ns || [], chase: s.ref ? tg : null }; } return { rcode: 'NOERROR', an: [c], ns: [], chase: tg }; }
  return { rcode: 'NOERROR', an: [], ns: soa };
}
function zoneFor(zones, q, pred) { let best = null; for (const Z of Object.values(zones)) if ((q === Z.name || q.endsWith('.' + Z.name)) && (!pred || pred(Z)) && (!best || Z.name.length > best.name.length)) best = Z; return best; }
function query(L, from, dst, q, t, o = {}) {
  q = nodot(q); t = String(t || 'A').toUpperCase(); const depth = o.depth || 0;
  if (depth > 8) return RESP('SERVFAIL');
  if (from && !canReach(L, from, dst) && !(dst === '127.0.0.1' || dst === '127.0.0.53')) return TIMEOUT;
  const src = o.src || hostIp(from) || '0.0.0.0';
  if (PASSIVE_DNS[dst]) { const Z = passiveZone(dst); const r = authLookup(Z, q, t); if (r.rcode === 'REFUSED') return RESP('REFUSED'); if (r.ref) return RESP('NOERROR', { ns: r.ns, ad: r.ad }); return RESP(r.rcode, { aa: true, an: r.an, ns: r.ns }); }
  if (PUBRES.includes(dst)) return Object.assign(internet(L, q, t, '198.51.100.250', depth), { ra: true, aa: false });
  const d = devByIp(L, dst, from);
  if (!d || !d.up) return TIMEOUT;
  if (d.kind === 'linux') {
    if (dst === '127.0.0.53') return d.role === 'poste' ? stub(L, d, q, t) : REFUSEDC;
    if (!svcOn(d, 'named') || !d.bind) return REFUSEDC;
    const s2 = (dst === '127.0.0.1' && from === d) ? '127.0.0.1' : (dst === '203.0.113.53' ? src : src);
    return bindQuery(L, d, s2, q, t, o.rd !== false, o.key || null, depth);
  }
  if (d.kind === 'win') { if (d.svc.DNS !== 'Running') return REFUSEDC; return winQuery(L, d, q, t, o.rd !== false, depth); }
  return TIMEOUT;
}
function bindQuery(L, d, src, q, t, rd, key, depth) {
  const V = pickView(d, src, key); if (!V) return RESP('REFUSED');
  const acls = d.bind.cfg.acls; const A = (l, dflt) => { const r = amlMatch(l, src, key, acls, d.ip); return r === null ? dflt : r; };
  const recOn = V.o.recursion !== false;
  const recAllowed = recOn && A(V.o.allowRec || V.o.allowQC || [{ k: 'localnets' }, { k: 'localhost' }], false);
  if (!A(V.o.allowQuery || [{ k: 'any' }], false)) return RESP('REFUSED', { ra: recAllowed });
  const Z = zoneFor(V.zones, q, z => z.type !== 'hint');
  if (Z && (Z.type === 'primary' || Z.type === 'secondary')) {
    if (!Z.loaded) return RESP('SERVFAIL', { ra: recAllowed });
    const r = authLookup(Z, q, t);
    if (r.ref) { if (rd && recAllowed) return Object.assign(resolveRec(L, d, V, q, t, depth + 1), { ra: true, aa: false }); return RESP('NOERROR', { ns: r.ns, ad: r.ad, ra: recAllowed }); }
    const resp = RESP(r.rcode, { aa: true, ra: recAllowed, an: r.an, ns: r.ns, view: V.name });
    if (r.chase && rd && recAllowed) { const c = resolveRec(L, d, V, r.chase, t, depth + 1); resp.an = resp.an.concat(c.an); resp.ns = c.ns || []; if (c.rcode !== 'NOERROR') resp.rcode = c.rcode; resp.aa = false; }
    return resp;
  }
  if (!rd || !recAllowed) return RESP('REFUSED', { ra: recAllowed });
  return Object.assign(resolveRec(L, d, V, q, t, depth + 1), { ra: true, aa: false, view: V.name });
}
function cached(L, store, k) { const c = store[k]; if (c && c.exp > L.t) { const el = Math.round(L.t - (c.t0 || 0)); const r = JSON.parse(JSON.stringify(c.r)); for (const x of r.an.concat(r.ns)) x.ttl = Math.max(0, x.ttl - el); r.cached = true; return r; } return null; }
function putCache(L, store, k, r) { if (r.err || r.rcode === 'SERVFAIL' || r.rcode === 'REFUSED') return; const ttls = r.an.length ? r.an.map(x => x.ttl) : r.ns.filter(x => x.type === 'SOA').map(x => x.ttl); if (!ttls.length) return; store[k] = { t0: L.t, exp: L.t + Math.min(...ttls), r: { rcode: r.rcode, an: r.an, ns: r.ns.filter(x => x.type === 'SOA'), ad: [] } }; }
function resolveRec(L, d, V, q, t, depth) {
  if (depth > 8) return RESP('SERVFAIL');
  const store = (d.bcache[V.name] ||= {}), key = q + '|' + t;
  const hit = cached(L, store, key); if (hit) return Object.assign(RESP(hit.rcode), hit);
  let r = null;
  const Z = zoneFor(V.zones, q, z => z.type !== 'hint');
  if (Z && (Z.type === 'primary' || Z.type === 'secondary') && Z.loaded) {
    const a = authLookup(Z, q, t);
    if (a.ref) r = followRef(L, d, V, a, q, t, depth);
    else { r = RESP(a.rcode, { an: a.an, ns: a.ns }); if (a.chase) { const c = resolveRec(L, d, V, a.chase, t, depth + 1); r.an = r.an.concat(c.an); r.rcode = c.rcode; } return r; }
  } else if (Z && Z.type === 'forward') {
    r = viaFwd(L, d, Z.fwd, q, t, depth); if (!r && Z.fwdMode !== 'only') r = internet(L, q, t, '203.0.113.1', depth); if (!r) r = RESP('SERVFAIL');
  } else if (V.o.fwd && V.o.fwd.length) {
    r = viaFwd(L, d, V.o.fwd, q, t, depth); if (!r && V.o.fwdMode !== 'only') r = internet(L, q, t, '203.0.113.1', depth); if (!r) r = RESP('SERVFAIL');
  } else r = d.inet ? internet(L, q, t, '203.0.113.1', depth) : RESP('SERVFAIL');
  if (r.rcode === 'NOERROR' && r.an.length && r.an[r.an.length - 1].type === 'CNAME' && t !== 'CNAME') { const c = resolveRec(L, d, V, nodot(r.an[r.an.length - 1].data), t, depth + 1); r.an = r.an.concat(c.an); r.rcode = c.rcode; }
  putCache(L, store, key, r);
  return RESP(r.rcode, { an: r.an, ns: r.ns || [] });
}
function viaFwd(L, d, list, q, t, depth) { for (const ip of list) { const r = query(L, d, ip, q, t, { depth: depth + 1 }); if (!r.err && r.rcode !== 'SERVFAIL' && r.rcode !== 'REFUSED') return RESP(r.rcode, { an: r.an, ns: r.ns }); } return null; }
function followRef(L, d, V, a, q, t, depth) {
  for (const ns of a.ns) {
    const host = nodot(ns.data); let ips = a.ad.filter(x => x.name === host).map(x => x.data);
    if (!ips.length && !host.endsWith('.' + a.cut) && host !== a.cut) { const g = resolveRec(L, d, V, host, 'A', depth + 1); ips = g.an.filter(x => x.type === 'A').map(x => x.data); }
    for (const ip of ips) {
      const r = query(L, d, ip, q, t, { rd: false, depth: depth + 1 });
      if (r.err) { jr(L, d, 'named', `lame-servers: info: ${r.err === 'timeout' ? 'timed out' : 'connection refused'} resolving '${q}/${t}/IN': ${ip}#53`); continue; }
      if (r.aa) return RESP(r.rcode, { an: r.an, ns: r.ns });
      jr(L, d, 'named', `lame-servers: info: ${r.rcode === 'REFUSED' ? 'REFUSED unexpected RCODE' : 'lame server'} resolving '${q}/${t}/IN': ${ip}#53`);
    }
  }
  return RESP('SERVFAIL');
}
function pubLookup(q, t) {
  const a = PUB[q]; if (!a) return null;
  const m = a.filter(x => x[0] === t); if (m.length) return m.map(x => ({ name: q, ttl: x[2], type: x[0], data: x[1] }));
  const c = a.find(x => x[0] === 'CNAME'); if (c) return [{ name: q, ttl: c[2], type: 'CNAME', data: c[1] }];
  return [];
}
function internet(L, q, t, egress, depth) {
  if (q === 'aurora-sport.fr' || q.endsWith('.aurora-sport.fr')) {
    if (L.nat53 && L.D['srv-dns01']) { const r = query(L, null, '203.0.113.53', q, t, { rd: false, src: egress, depth: depth + 1 }); if (r.err || r.rcode === 'REFUSED' || r.rcode === 'SERVFAIL') return RESP('SERVFAIL'); if (!r.aa && !r.an.length) return RESP('SERVFAIL'); return RESP(r.rcode, { an: r.an, ns: r.ns }); }
    const Z = { name: 'aurora-sport.fr', recs: REGISTRAR.map(([name, ttl, type, data]) => ({ name, ttl, type, data })) }; const a = authLookup(Z, q, t);
    return RESP(a.rcode, { an: a.an, ns: a.ns });
  }
  const an = []; let cur = q;
  for (let i = 0; i < 6; i++) {
    const r = pubLookup(cur, t);
    if (r === null) return an.length ? RESP('NXDOMAIN', { an }) : RESP('NXDOMAIN', { ns: [{ name: cur.split('.').slice(-1)[0] || '.', ttl: 900, type: 'SOA', data: 'a.root-servers.net. nstld.verisign-grs.com. 2026121600 1800 900 604800 86400' }] });
    an.push(...r); const last = r[r.length - 1];
    if (!last || last.type !== 'CNAME' || t === 'CNAME') break; cur = nodot(last.data);
  }
  return RESP('NOERROR', { an });
}
// ---------------------------------------------------------------- DNS Windows
function winRecs(Z) { return Z.recs.map(r => ({ name: r.name === '@' ? Z.name : lc(r.name) + '.' + Z.name, ttl: r.ttl, type: r.type, data: r.type === 'SOA' ? `${r.data.match(/\]\[([^\]]+)\]/)[1]} hostmaster.${Z.name}. ${(r.data.match(/^\[(\d+)\]/) || [0, 1])[1]} 900 600 86400 3600` : r.data })); }
function winQuery(L, d, q, t, rd, depth) {
  const zones = {}; for (const Z of Object.values(d.dns.zones)) zones[lc(Z.name)] = Z;
  const Z = zoneFor(zones, q, z => true);
  if (Z && (Z.type === 'Primary' || Z.type === 'Secondary')) { const a = authLookup({ name: lc(Z.name), recs: winRecs(Z) }, q, t); if (a.ref) return RESP('SERVFAIL'); const r = RESP(a.rcode, { aa: true, ra: true, an: a.an, ns: a.ns }); if (a.chase && rd) { const c = winQuery(L, d, a.chase, t, rd, depth + 1); r.an = r.an.concat(c.an); } return r; }
  if (!rd) return RESP('REFUSED');
  const key = q + '|' + t; const hit = cached(L, d.dns.cache, key); if (hit) return Object.assign(RESP(hit.rcode, { ra: true }), hit, { ra: true });
  let r = null;
  if (Z && Z.type === 'Forwarder') { r = viaFwd(L, d, Z.master, q, t, depth); if (!r) r = RESP('SERVFAIL'); }
  else { r = viaFwd(L, d, d.dns.fwd, q, t, depth); if (!r && d.dns.root && d.inet) r = internet(L, q, t, '203.0.113.1', depth); if (!r) r = RESP('SERVFAIL'); }
  putCache(L, d.dns.cache, key, r);
  return RESP(r.rcode, { ra: true, an: r.an, ns: r.ns });
}
// ---------------------------------------------------------------- client : systemd-resolved et /etc/resolv.conf
function linkDns(d) { if (!d.net) return []; if (!d.net.dhcp) return d.net.dns.slice(); const l = d.lease; return d.net.useDNS && l ? (l.dns || []).slice() : []; }
function linkDom(d) { if (!d.net) return []; const s = d.net.dom.slice(); if (d.net.dhcp && d.net.useDom && d.lease && d.lease.dom) s.push(d.lease.dom); return [...new Set(s.map(x => x.replace(/^~/, '')))].filter(x => x !== '.'); }
function stubServers(d) { const g = d.res ? d.res.dns : []; return [...new Set([...g, ...linkDns(d)])]; }
function stub(L, d, q, t) {
  if (!svcOn(d, 'systemd-resolved') || !d.res) return REFUSEDC;
  const key = q + '|' + t; if (d.res.cache) { const hit = cached(L, d.rcache, key); if (hit) return Object.assign(RESP(hit.rcode, { ra: true }), hit, { ra: true }); }
  if (/\.local$/.test(q) && !linkDom(d).some(x => q === x || q.endsWith('.' + x))) { /* .local hors domaine de recherche : mDNS — non modélisé, on tente l'unicast */ }
  const servers = stubServers(d);
  for (const s of servers) {
    const r = query(L, d, s, q, t, {}); if (r.err) continue;
    if (r.rcode === 'REFUSED' || r.rcode === 'SERVFAIL') continue;
    d.res.cur = s; const out = RESP(r.rcode, { ra: true, an: r.an, ns: r.ns, via: s }); if (d.res.cache) putCache(L, d.rcache, key, out); return out;
  }
  return RESP('SERVFAIL', { ra: true, fail: true });
}
// résolution « système » (NSS : /etc/hosts puis DNS) : renvoie { ip, src } ou { err }
function nss(L, d, name) {
  name = nodot(name); if (name === 'localhost') return { ip: '127.0.0.1', src: 'files' };
  if (ip4(name) != null) return { ip: name, src: 'literal' };
  const h = hostsLookup(d.files['/etc/hosts'], name); if (h) return { ip: h, src: 'files' };
  if (d.kind === 'win') { const r = winQuery(L, d, name.includes('.') ? name : name + '.aurora.local', 'A', true, 0); const a = r.an.filter(x => x.type === 'A'); return a.length ? { ip: a[0].data, src: 'dns', r } : { err: r.rcode || 'SERVFAIL' }; }
  const tries = [];
  if (d.role === 'poste') { const doms = linkDom(d).concat(d.res ? d.res.dom : []); if (!name.includes('.')) for (const x of doms) tries.push(name + '.' + x); tries.push(name); }
  else { const rc = resolvConf(d.files['/etc/resolv.conf']); if (!name.includes('.')) for (const x of rc.search) tries.push(name + '.' + x); tries.push(name); }
  let last = null;
  for (const n of tries) {
    let r;
    if (d.role === 'poste') r = stub(L, d, n, 'A');
    else { const rc = resolvConf(d.files['/etc/resolv.conf']); r = TIMEOUT; for (const s of rc.ns) { r = query(L, d, s, n, 'A', {}); if (!r.err) break; } }
    last = r; const a = (r.an || []).filter(x => x.type === 'A'); if (a.length) return { ip: a[a.length - 1].data, src: 'dns', name: n, r };
  }
  return { err: last && last.err ? 'timeout' : (last && last.rcode) || 'NXDOMAIN' };
}

// ================================================================ DHCP : Kea, ISC (ancien), Windows, serveurs pirates
const pad2 = n => String(n).padStart(2, '0');
function keaFree(L, d, S, mac) {
  const used = new Set(d.leases.filter(l => l.exp > L.t && l.mac !== mac).map(l => l.ip));
  const resv = new Set(S.res.filter(r => r.mac !== mac && r.ip).map(r => r.ip));
  for (const [a, b] of S.pools) for (let x = a; x <= b; x++) { const ip = f4(x); if (!used.has(ip) && !resv.has(ip)) return ip; }
  return null;
}
function poolSize(S) { return S.pools.reduce((n, [a, b]) => n + b - a + 1, 0); }
function haState(L, d) {
  if (!d.kea || !d.kea.ha) return null;
  const H = d.kea.ha, me = H.peers.find(p => p.name === H.me), pr = H.peers.find(p => p.name !== H.me);
  if (!pr) return { state: 'hot-standby', role: me.role, alone: true };
  const P = devByIp(L, pr.ip);
  if (!P || !svcOn(P, 'kea-dhcp4-server') || !P.kea) return { state: 'partner-down', role: me.role, partner: pr };
  const PH = P.kea.ha;
  const ok = PH && PH.mode === H.mode && PH.me === pr.name && PH.peers.some(p => p.name === H.me && p.ip === d.ip && p.port === me.port) && pr.ip === P.ip && PH.peers.some(p => p.name === pr.name && p.ip === P.ip && p.port === pr.port);
  if (!ok) return { state: 'waiting', role: me.role, partner: pr, bad: true };
  return { state: H.mode, role: me.role, partner: pr, peer: P };
}
function keaServe(L, d, mac, gi, host, commit) {
  if (!svcOn(d, 'kea-dhcp4-server') || !d.kea) return null;
  if (!d.kea.ifs.some(i => i === 'ens18' || i === '*' || i === 'ens18/' + d.ip)) return null;
  const hs = haState(L, d);
  if (hs && hs.role === 'standby' && hs.state !== 'partner-down') return null;
  if (hs && hs.state === 'waiting') return null;
  const S = d.kea.subs.find(s => inNet(gi, s.n, s.l));
  if (!S) { if (commit) jr(L, d, 'kea-dhcp4-server', `WARN  DHCP4_SUBNET_SELECTION_FAILED [hwtype=1 ${mac}], cid=[no info], tid=0x${(L.seq * 7919 >>> 0).toString(16)}: failed to select subnet for the client`, 'kea-dhcp4'); return { fail: 'subnet' }; }
  const r = S.res.find(x => x.mac === mac);
  let ip = r && r.ip; if (!ip) { const cur = d.leases.find(l => l.mac === mac && l.exp > L.t && l.sid === S.id); ip = cur ? cur.ip : keaFree(L, d, S, mac); }
  if (!ip) { if (commit) { jr(L, d, 'kea-dhcp4-server', `WARN  ALLOC_ENGINE_V4_ALLOC_FAIL_SUBNET [hwtype=1 ${mac}], cid=[no info], tid=0x${(L.seq * 7919 >>> 0).toString(16)}: failed to allocate an IPv4 address in the subnet ${S.net}, subnet-id ${S.id}, shared network (none)`, 'kea-dhcp4'); jr(L, d, 'kea-dhcp4-server', `WARN  ALLOC_ENGINE_V4_ALLOC_FAIL [hwtype=1 ${mac}], cid=[no info], tid=0x${(L.seq * 7919 >>> 0).toString(16)}: failed to allocate an IPv4 address after ${poolSize(S)} attempt(s)`, 'kea-dhcp4'); } return { fail: 'pool' }; }
  const o = Object.assign({}, d.kea.gopts, S.opts);
  const valid = S.valid != null ? S.valid : d.kea.valid;
  const lease = { ip, mask: f4(mask(S.l)), gw: (o.routers || [])[0] || null, dns: o['domain-name-servers'] || [], dom: o['domain-name'] || null, ntp: o['ntp-servers'] || [], srv: d.ip, by: 'kea', valid, sid: S.id };
  if (commit) {
    const old = d.leases.find(l => l.ip === ip);
    if (!old || old.mac !== mac || old.exp - L.t < valid / 2) {
      d.leases = d.leases.filter(l => l.ip !== ip && !(l.mac === mac && l.sid === S.id));
      const L4 = { ip, mac, sid: S.id, valid, exp: L.t + valid, host: host || '', st: 0 };
      d.leases.push(L4);
      jr(L, d, 'kea-dhcp4-server', `INFO  DHCP4_LEASE_ALLOC [hwtype=1 ${mac}], cid=[no info], tid=0x${(L.seq * 7919 >>> 0).toString(16)}: lease ${ip} has been allocated for ${valid} seconds`, 'kea-dhcp4');
      if (hs && hs.peer && d.kea.leaseCmds && hs.peer.kea && hs.peer.kea.leaseCmds && hs.state !== 'partner-down') { hs.peer.leases = hs.peer.leases.filter(l => l.ip !== ip); hs.peer.leases.push(Object.assign({}, L4)); }
    }
  }
  return lease;
}
function iscServe(L, d, mac, gi, host, commit) {
  if (!svcOn(d, 'isc-dhcp-server') || !inNet(gi, ip4('10.10.10.0'), 24)) return null;
  d.isc ||= [];
  let cur = d.isc.find(l => l.mac === mac); if (!cur) { for (let x = 100; x <= 199; x++) if (!d.isc.some(l => l.ip === '10.10.10.' + x) && x !== 142) { cur = { mac, ip: '10.10.10.' + x }; break; } if (!cur) return null; if (commit) d.isc.push(cur); }
  return { ip: cur.ip, mask: '255.255.255.0', gw: '10.10.10.1', dns: ['10.10.20.10'], dom: 'aurora.local', ntp: [], srv: d.ip, by: 'isc', valid: 691200 };
}
function winScopeFor(d, gi) { return Object.values(d.dhcp.scopes).find(s => inNet(gi, ip4(s.id), m2l(s.mask))); }
function winServe(L, d, mac, gi, host, commit) {
  if (!d.dhcp.installed || d.svc.DHCPServer !== 'Running') return null;
  if (!d.dhcp.auth) { if (commit) ev(L, 'win-unauth', { d: d.name }); return null; }
  const sc = winScopeFor(d, gi); if (!sc || sc.state !== 'Active') return null;
  const fo = Object.values(d.dhcp.fo).find(f => f.scopes.includes(sc.id));
  if (fo) { const P = L.D[fo.partner]; const pup = P && P.svc.DHCPServer === 'Running' && P.dhcp.auth && P.dhcp.scopes[sc.id]; const h = parseInt(mac.replace(/[^0-9a-f]/gi, '').slice(-2), 16) % 100; const mine = d.name === 'SRV-AD01' ? h < fo.lb : h >= fo.lb; if (pup && !mine) return null; }
  const m = mac.toLowerCase().replace(/[:-]/g, '');
  const rsv = sc.res.find(r => r.cid.toLowerCase().replace(/[:-]/g, '') === m);
  let ip = rsv && rsv.ip;
  if (!ip) { const cur = d.dhcp.leases.find(l => l.mac === m && l.scope === sc.id); ip = cur && cur.ip; }
  if (!ip) { const used = new Set(d.dhcp.leases.filter(l => l.mac !== m).map(l => l.ip).concat(sc.res.map(r => r.ip))); for (let x = ip4(sc.start); x <= ip4(sc.end); x++) if (!used.has(f4(x)) && !sc.excl.some(([a, b]) => x >= ip4(a) && x <= ip4(b))) { ip = f4(x); break; } }
  if (!ip) return { fail: 'pool' };
  const opt = Object.assign({}, d.dhcp.sopts, sc.opts);
  if (commit) {
    const rec = { ip, mac: m, scope: sc.id, host: host || '', exp: L.t + sc.lease, res: !!rsv };
    for (const D2 of [d, fo ? L.D[fo.partner] : null]) if (D2 && D2.dhcp) { D2.dhcp.leases = D2.dhcp.leases.filter(l => l.ip !== ip); D2.dhcp.leases.push(Object.assign({}, rec)); }
  }
  return { ip, mask: sc.mask, gw: (opt[3] || [])[0] || null, dns: opt[6] || [], dom: opt[15] || null, ntp: opt[42] || [], srv: d.ip, by: 'win', valid: sc.lease };
}
function gwIf(L, seg) {
  const g = SEGS[seg] && SEGS[seg].gw; if (!g) return null;
  for (const d of Object.values(L.D)) if (d.kind === 'ios' && !d.sw) for (const [n, i] of Object.entries(d.ifs)) if (i.ip === g) return { d, n, i };
  return null;
}
function routerPath(L, g) { if (!g) return false; if (g.i.shut) return false; if (g.d.name === 'rt-stade') { const a = L.D['rt-siege'], b = g.d; const ia = a && a.ifs['GigabitEthernet0/0/4'], ib = b.ifs['GigabitEthernet0/0/0']; return !!(a && ia && ib && !ia.shut && !ib.shut); } return true; }
function dhcpRun(L, c, commit, all) {
  const seg = c.seg, sw = L.D['sw-acces01'], vlan = (SEGS[seg] || {}).vlan;
  const viaSw = !!(sw && (seg === 'v10' || seg === 'v30'));
  const snoop = viaSw && sw.snoop.on && sw.snoop.vlans.includes(vlan);
  const up = viaSw ? sw.ifs['GigabitEthernet1/0/48'] : null;
  if (viaSw && c.port && sw.ifs[c.port] && sw.ifs[c.port].shut) return null;
  const offers = [];
  for (const r of L.rogue || []) {
    if (r.seg !== seg) continue; const p = viaSw ? sw.ifs[r.port] : null;
    if (p && p.shut) continue;
    if (snoop && !(p && p.trust)) { if (commit) ev(L, 'snoop-drop', { from: r.id, port: r.port }); continue; }
    r.map ||= {}; if (!r.map[c.mac]) r.map[c.mac] = 100 + Object.keys(r.map).length;
    offers.push({ ip: '192.168.8.' + r.map[c.mac], mask: '255.255.255.0', gw: '192.168.8.1', dns: ['192.168.8.1'], dom: null, ntp: [], srv: '192.168.8.1', by: 'rogue', valid: 43200, rogue: r.id });
  }
  const g = gwIf(L, seg);
  let relayOk = !!g && routerPath(L, g);
  if (relayOk && snoop && !(up && up.trust)) relayOk = false;
  if (relayOk && snoop && sw.snoop.opt82 && !g.i.relayTrust) { relayOk = false; if (commit) ev(L, 'opt82-drop', { router: g.d.name, ifn: g.n }); }
  if (relayOk) for (const h of g.i.helpers) {
    const d = devByIp(L, h); if (!d || !d.up) continue;
    let o = null;
    if (d.kind === 'linux') o = keaServe(L, d, c.mac, g.i.ip, c.host, commit) || iscServe(L, d, c.mac, g.i.ip, c.host, commit);
    else if (d.kind === 'win') o = winServe(L, d, c.mac, g.i.ip, c.host, commit);
    if (o && !o.fail) { o.gi = g.i.ip; offers.push(o); }
  }
  if (all) return offers;
  const win = offers[0] || null;
  if (win && commit && snoop && win.by !== 'rogue' && c.port) sw.bind[c.mac] = { ip: win.ip, vlan, port: c.port, exp: L.t + win.valid };
  return win;
}
function applyLease(L, c, o) { if (!o) { c.lease = null; return; } c.lease = Object.assign({}, o, { t: L.t, exp: L.t + o.valid }); }

// ================================================================ temps : chrony, IOS, Windows
function ntpServe(L, srvIp, clientIp, from) {
  if (NTPPUB[srvIp] != null) return from && from.inet ? { st: NTPPUB[srvIp], ref: srvIp } : null;
  const S = devByIp(L, srvIp); if (!S || !S.up) return null;
  if (S.kind === 'linux') {
    if (!svcOn(S, 'chrony') || !S.chr || !S.ntp) return null;
    if (S.ntp.st >= 16 && S.chr.cfg.local == null) return null;
    const ok = S.chr.cfg.allow.some(a => inNet(clientIp, a.n, a.l)) && !S.chr.cfg.deny.some(a => inNet(clientIp, a.n, a.l));
    if (!ok) return null;
    return { st: S.ntp.st < 16 ? S.ntp.st : S.chr.cfg.local, ref: S.ntp.refIp || '127.127.1.1', off: S.off };
  }
  if (S.kind === 'win') return S.svc.W32Time === 'Running' ? { st: S.w32.src === 'Local CMOS Clock' ? 1 : 4, ref: S.w32.src === 'Local CMOS Clock' ? 'LOCL' : '10.10.20.53', off: S.off } : null;
  return null;
}
function chronyCompute(L, d) {
  if (!svcOn(d, 'chrony') || !d.chr) { d.ntp = null; return; }
  const me = hostIp(d) || d.ip, srcs = [];
  for (const s of d.chr.cfg.srcs) {
    let ips = [];
    if (ip4(s.host) != null) ips = [s.host];
    else { const r = d.inet || d.role === 'poste' ? nss(L, d, s.host) : nss(L, d, s.host); if (r.ip) ips = s.kind === 'pool' ? (PUB[s.host] || [['A', r.ip]]).filter(x => x[0] === 'A').map(x => x[1]).slice(0, s.max) : [r.ip]; }
    if (!ips.length) { srcs.push({ name: s.host, ip: null, st: 0, reach: 0, ok: false, unresolved: true }); continue; }
    // registre d'accessibilité : un bit par réponse (4 d'un coup avec iburst, puis une toutes les 64 s), plafonné à 8 bits
    const polls = (s.iburst ? 4 : 1) + Math.floor(Math.max(0, L.t - (d.chr.t0 || 0)) / 64), reach = (1 << Math.min(8, polls)) - 1;
    for (const ip of ips) { const a = ntpServe(L, ip, me, d); srcs.push({ name: s.kind === 'pool' || ip4(s.host) == null ? ip : s.host, ip, st: a ? a.st : 0, reach: a ? reach : 0, ok: !!a, prefer: s.prefer, ref: a && a.ref, soff: a && a.off != null ? a.off : 0 }); }
  }
  const okS = srcs.filter(x => x.ok); let best = okS.find(x => x.prefer) || okS.slice().sort((a, b) => a.st - b.st)[0] || null;
  d.ntp = { srcs, best: best ? srcs.indexOf(best) : -1, st: best ? best.st + 1 : (d.chr.cfg.local != null ? d.chr.cfg.local : 16), refIp: best ? best.ip : null };
  if (best) {
    const target = best.soff || 0, err = (d.off || 0) - target;
    const ms0 = d.chr.cfg.makestep;
    if (Math.abs(err) > (ms0 ? ms0[0] : 1e9) && d.chr.updates < (ms0 ? ms0[1] : 0)) { jr(L, d, 'chrony', `System clock wrong by ${(-err).toFixed(6)} seconds`, 'chronyd'); d.off = target + 0.000214 * (d.name.length % 3 + 1); jr(L, d, 'chrony', `System clock was stepped by ${(-err).toFixed(6)} seconds`, 'chronyd'); ev(L, 'ntp-step', { d: d.name }); }
    else if (Math.abs(err) < 1) d.off = target + 0.000214 * (d.name.length % 3 + 1);
    if (!d.chr.sel || d.chr.sel !== best.ip) { d.chr.sel = best.ip; jr(L, d, 'chrony', `Selected source ${best.ip}${best.name !== best.ip ? ' (' + best.name + ')' : ''}`, 'chronyd'); }
    d.chr.updates = (d.chr.updates || 0) + 1;
  } else if (d.chr.sel) { d.chr.sel = null; jr(L, d, 'chrony', 'Can\'t synchronise: no selectable sources', 'chronyd'); }
}
const IOSNTPSRC = { 'rt-siege': '10.10.20.1', 'rt-stade': '10.10.255.1', 'sw-acces01': '10.10.10.2' };
function iosNtp(L, d) {
  if (!d.ntp.length) { d.ntpSync = null; return; }
  const ok = d.ntp.map(s => ({ ip: s.ip, a: ntpServe(L, s.ip, IOSNTPSRC[d.name] || '10.10.20.1', null) }));
  const best = ok.find(x => x.a && d.ntp.find(s => s.ip === x.ip && s.prefer)) || ok.find(x => x.a);
  d.ntpAssoc = ok.map(x => ({ ip: x.ip, st: x.a ? x.a.st : 16, ref: x.a ? x.a.ref : '.INIT.', sel: best && x.ip === best.ip }));
  if (best) { if (!d.ntpSync) { d.log.push(`${iosStamp(L, d)}%NTP-5-PEERSYNC: NTP synced to peer ${best.ip}`); } d.ntpSync = best.ip; d.off = (best.a.off || 0) + 0.0003; } else d.ntpSync = null;
}
function w32Sync(L, d, force) {
  const W = d.w32;
  if (d.svc.W32Time !== 'Running') return { err: 'The following error occurred: The service has not been started. (0x80070426)' };
  if (W.vmic) { W.src = 'VM IC Time Synchronization Provider'; d.off = W.host; W.last = L.t; return { ok: true, vmic: true }; }
  if (W.type === 'NTP' && W.peers) {
    const peers = W.peers.split(/\s+/).filter(Boolean).map(p => p.split(',')[0]);
    for (const p of peers) { const ip = ip4(p) != null ? p : (nss(L, d, p).ip || null); const a = ip && ntpServe(L, ip, d.ip, d); if (a) { W.src = p.includes(',') ? p : p + (W.flags ? ',' + W.flags : ''); W.src = W.peers.split(/\s+/).find(x => x.split(',')[0] === p) || p; W.st = a.st + 1; W.refIp = ip; if (force || Math.abs(d.off - (a.off || 0)) < 172800) d.off = (a.off || 0) + 0.00041; W.last = L.t; return { ok: true }; } }
    return { err: 'The computer did not resync because no time data was available.' };
  }
  if (W.type === 'NT5DS') { if (W.pdc) { W.src = 'Local CMOS Clock'; return { err: 'The computer did not resync because no time data was available.' }; } const P = L.D['SRV-AD01']; if (P) { d.off = P.off + 0.0005; W.src = 'SRV-AD01.aurora.local'; W.last = L.t; return { ok: true }; } }
  return { err: 'The computer did not resync because no time data was available.' };
}

// ================================================================ services (systemd)
function svcStart(L, d, u) {
  const s = d.svc[u]; if (!s) return false;
  s.pid = (d.pid = (d.pid || 1200) + 37); // le nouveau processus existe avant d'écrire ses premières lignes de journal
  const ok = (() => {
    if (u === 'named') return startNamed(L, d);
    if (u === 'kea-dhcp4-server') {
      if (svcOn(d, 'isc-dhcp-server')) { jr(L, d, u, `ERROR DHCPSRV_OPEN_SOCKET_FAIL failed to open socket: Failed to open socket on interface ens18, reason: failed to bind fallback socket to address ${d.ip}, port 67, reason: Address already in use`, 'kea-dhcp4'); jr(L, d, u, 'ERROR DHCP4_CONFIG_LOAD_FAIL configuration error using file: /etc/kea/kea-dhcp4.conf, reason: Failed to open socket on interface ens18', 'kea-dhcp4'); return false; }
      const r = keaCheck(d.files['/etc/kea/kea-dhcp4.conf'], '/etc/kea/kea-dhcp4.conf', d.files);
      if (r.err) { jr(L, d, u, `ERROR DHCP4_INIT_FAIL failed to initialize Kea server: configuration error using file '/etc/kea/kea-dhcp4.conf': ${r.err}`, 'kea-dhcp4'); return false; }
      d.kea = r.cfg; keaLog(L, d); return true;
    }
    if (u === 'chrony') { const r = chronyCheck(d.files); if (r.err) { jr(L, d, u, r.err, 'chronyd'); return false; } d.chr = { cfg: r.cfg, updates: 0, sel: null, t0: L.t }; jr(L, d, u, 'chronyd version 4.6.1 starting (+CMDMON +NTP +REFCLOCK +RTC +PRIVDROP +SCFILTER +SIGND +ASYNCDNS +NTS +SECHASH +IPV6 -DEBUG)', 'chronyd'); jr(L, d, u, 'Loaded seccomp filter (level 1)', 'chronyd'); return true; }
    if (u === 'systemd-networkd') { netUp(L, d, 'start'); return true; }
    if (u === 'systemd-resolved') { d.res = resolvedParse(d.files); d.rcache = {}; jr(L, d, u, 'Positive Trust Anchors:', 'systemd-resolved'); jr(L, d, u, 'Using system hostname \'' + d.host + '\'.', 'systemd-resolved'); return true; }
    return true;
  })();
  s.active = ok ? 'active' : 'failed'; s.since = L.t;
  jsys(L, d, u, ok ? `Started ${u}.service - ${UDESC[u] || u}.` : `${u}.service: Main process exited, code=exited, status=1/FAILURE`);
  if (!ok) jsys(L, d, u, `Failed to start ${u}.service - ${UDESC[u] || u}.`);
  return ok;
}
function svcStop(L, d, u) {
  const s = d.svc[u]; if (!s) return;
  s.active = 'inactive'; s.since = L.t;
  if (u === 'named') { jr(L, d, u, 'shutting down'); jr(L, d, u, 'exiting'); d.bind = null; d.bcache = {}; }
  if (u === 'kea-dhcp4-server') { jr(L, d, u, 'INFO  DHCP4_SHUTDOWN server shutdown', 'kea-dhcp4'); d.kea = null; }
  if (u === 'chrony') { d.chr = null; d.ntp = null; }
  if (u === 'systemd-resolved') { d.res = null; d.rcache = {}; }
  jsys(L, d, u, `Stopped ${u}.service - ${UDESC[u] || u}.`);
}
function keaLog(L, d) {
  const k = d.kea, j = (m) => jr(L, d, 'kea-dhcp4-server', m, 'kea-dhcp4');
  j('INFO  DHCP4_STARTING Kea DHCPv4 server version 2.6.3 (stable) starting');
  for (const i of k.ifs) j(`INFO  DHCPSRV_CFGMGR_ADD_IFACE listening on interface ${i}`);
  if (!k.ifs.length) j('WARN  DHCPSRV_NO_SOCKETS_OPEN no interface configured to listen to DHCP traffic');
  for (const s of k.subs) j(`INFO  DHCPSRV_CFGMGR_NEW_SUBNET4 a new subnet has been added to configuration: ${s.net} with params: valid-lifetime=${s.valid != null ? s.valid : k.valid}`);
  if (k.ha) { const hs = haState(L, d); j(`INFO  HA_SERVICE_STARTED ${k.ha.me}: started high availability service in ${k.ha.mode} mode as ${k.ha.peers.find(p => p.name === k.ha.me).role} server`); if (hs && hs.state !== 'waiting') j(`INFO  HA_STATE_TRANSITION ${k.ha.me}: server transitions from WAITING to ${hs.state.toUpperCase()} state, partner state is ${hs.state === 'partner-down' ? 'UNAVAILABLE' : hs.state.toUpperCase()}`); else if (hs) j(`WARN  HA_HEARTBEAT_COMMUNICATIONS_FAILED ${k.ha.me}: failed to send heartbeat to ${hs.partner.name} (${hs.partner.url}): partner configuration does not match`); }
  j(`INFO  DHCP4_CONFIG_COMPLETE DHCPv4 server has completed configuration: added IPv4 subnets: ${k.subs.length}; DDNS: disabled`);
  j('INFO  DHCP4_STARTED Kea DHCPv4 server version 2.6.3 started');
}
// réseau du poste (systemd-networkd) : relit le fichier, obtient un bail DHCP si besoin
function netUp(L, d, why) {
  const p = d.files['/etc/systemd/network/10-ens18.network'];
  d.net = p ? netdParse(p) : { dhcp: false, addr: null, dns: [], dom: [], ntp: [], useDNS: true, useDom: true, bad: [] };
  if (d.net.bad.length) jr(L, d, 'systemd-networkd', `/etc/systemd/network/10-ens18.network:${String(p).split('\n').findIndex(l => l.includes(d.net.bad[0])) + 1}: Failed to parse DNS server address, ignoring: ${d.net.bad[0]}`, 'systemd-networkd');
  if (d.net.dhcp) {
    const c = { id: d.name, mac: d.mac, seg: d.seg, host: d.host, port: HW[d.name].port };
    const o = dhcpRun(L, c, true); const before = d.lease;
    d.lease = o ? Object.assign({}, o, { t: L.t, exp: L.t + o.valid }) : null;
    if (o) jr(L, d, 'systemd-networkd', `ens18: DHCPv4 address ${o.ip}/${m2l(o.mask)}, gateway ${o.gw} acquired from ${o.srv}`, 'systemd-networkd');
    else jr(L, d, 'systemd-networkd', 'ens18: DHCPv4 client: no lease received, retrying.', 'systemd-networkd');
    ev(L, 'dhcp', { d: d.name, ok: !!o, by: o && o.by, srv: o && o.srv, why });
    if (!before || !o || before.ip !== o.ip) d.rcache = {};
  } else d.lease = null;
}

// ================================================================ IOS-XE (routeurs, commutateur)
const MAC4 = m => m.replace(/[:.-]/g, '').toLowerCase().match(/.{4}/g).join('.');
function iosStamp(L, d) { const x = loc(ms(L, d)); return `*${MON[x.getUTCMonth()]} ${two(x.getUTCDate())} ${hms(L, d)}.${String((L.seq * 137) % 1000).padStart(3, '0')}: `.replace(/^\*/, d && d.ntpSync ? '' : '*'); }
function mkIos(name) {
  const hw = HW[name], ifs = {};
  if (hw.sw) { for (let k = 1; k <= 48; k++) ifs['GigabitEthernet1/0/' + k] = { desc: '', shut: false, vlan: k === 48 ? 1 : k <= 24 ? 10 : 30, mode: k === 48 ? 'trunk' : 'access', trust: false, rate: null, ip: null, helpers: [] }; ifs.Vlan10 = { desc: 'Gestion', ip: '10.10.10.2', mask: '255.255.255.0', shut: false, helpers: [] }; }
  else for (const [n, seg] of Object.entries(hw.ifs)) ifs[n] = { desc: '', ip: null, mask: null, shut: true, helpers: [], seg, relayTrust: false };
  return { kind: 'ios', name, host: 'Router', sw: !!hw.sw, ifs, ntp: [], snoop: { on: false, vlans: [], opt82: true }, bind: {}, dom: '', ns: [], log: [], saved: true, off: 0, ntpSync: null, ntpAssoc: [] };
}
const IFTYPES = [['gigabitethernet', 'GigabitEthernet'], ['vlan', 'Vlan'], ['loopback', 'Loopback'], ['tengigabitethernet', 'TenGigabitEthernet']];
function normIf(s) { const m = String(s || '').match(/^([a-z]+)\s*([\d/]+)$/i); if (!m) return null; const t = lc(m[1]); const hit = IFTYPES.find(([k]) => k.startsWith(t) && t.length >= 1); return hit ? hit[1] + m[2] : null; }
const shortIf = n => n.replace('GigabitEthernet', 'Gi').replace('TenGigabitEthernet', 'Te');

const KH = {
  show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands',
  exit: 'Exit from the EXEC', end: 'Exit from configure mode', ping: 'Send echo messages', write: 'Write running configuration to memory, network, or terminal', memory: 'Write to NV memory',
  copy: 'Copy from one file to another', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', ip: 'IP information', interface: 'Select an interface to configure',
  brief: 'Brief summary of IP status and configuration', ntp: 'Network Time Protocol', associations: 'NTP associations', status: 'NTP status', server: 'Configure NTP server', prefer: 'Prefer this peer when possible',
  clock: 'Display the system clock', dhcp: 'Show items in the DHCP database', snooping: 'DHCP Snooping', binding: 'DHCP snooping bindings', mac: 'MAC configuration', 'address-table': 'MAC forwarding table',
  address: 'address keyword', dynamic: 'dynamic entry type', logging: 'Show the contents of logging buffers', vlan: 'VTP VLAN status', interfaces: 'Interface status and configuration', hostname: 'Set system\'s network name',
  'helper-address': 'Specify a destination address for UDP broadcasts', no: 'Negate a command or set its defaults', shutdown: 'Shutdown the selected interface', description: 'Interface specific description',
  trust: 'DHCP Snooping trust config', limit: 'DHCP Snooping limit', rate: 'DHCP Snooping limit rate', information: 'DHCP Snooping information', option: 'DHCP Option-82', relay: 'DHCP relay agent parameters',
  trusted: 'Received DHCP packets may contain relay info option with zero giaddr', domain: 'IP DNS Resolver', name: 'Define the default domain name', 'name-server': 'Specify address of name server to use',
  do: 'To run exec commands in config mode', version: 'System hardware and software status', length: 'Set number of lines on a screen', switchport: 'Set switching mode characteristics', mode: 'Set trunking mode of the interface',
  access: 'Set access mode characteristics of the interface', interfaces_: '', vlan_: '', 'A.B.C.D': 'IP address', 'IF': 'Interface name (ex. GigabitEthernet0/0/1)', LINE: 'Text', WORD: 'Name', NUM: 'Number', VLIST: 'DHCP Snooping vlan first number or vlan range,example: 1,3-5,7,9-11', 'H.H.H': '48 bit mac address', '<cr>': '<cr>',
};
const I = (m, p, f) => ({ m, p: p.split(' '), f });
const EX = ['user', 'exec'], PR = ['exec'], CF = ['conf', 'if'], IF = ['if'];
const IOSC = [
  I(['user'], 'enable', S => { S.mode = 'exec'; return ''; }),
  I(PR, 'disable', S => { S.mode = 'user'; return ''; }),
  I(EX, 'exit', S => { return { out: '', bye: true }; }),
  I(PR, 'configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
  I(PR, 'write memory', S => { IR(S).saved = true; return 'Building configuration...\n[OK]'; }),
  I(PR, 'copy running-config startup-config', S => { S.pending = () => { IR(S).saved = true; return 'Building configuration...\n[OK]'; }; return { ask: 'Destination filename [startup-config]? ' }; }),
  I(EX, 'terminal length NUM', () => ''),
  I(EX, 'show running-config', S => showRun(S)),
  I(EX, 'show running-config interface IF', (S, a) => showRun(S, a[0])),
  I(EX, 'show startup-config', S => IR(S).saved ? showRun(S).replace('Current configuration', 'Using 2214 out of 33554432 bytes\n!\n! Last configuration change').replace(/^Building configuration...\n\n/, '') : 'startup-config is not present'),
  I(EX, 'show version', S => showVersion(S)),
  I(EX, 'show clock', S => { const d = IR(S), x = loc(ms(S.L, d)); return `${d.ntpSync ? '' : '*'}${hms(S.L, d)}.${String((S.L.seq * 37) % 1000).padStart(3, '0')} CET ${DAY[x.getUTCDay()]} ${MON[x.getUTCMonth()]} ${x.getUTCDate()} ${x.getUTCFullYear()}`; }),
  I(EX, 'show ip interface brief', S => showIpBrief(S)),
  I(EX, 'show ip interface IF', (S, a) => showIpIf(S, a[0])),
  I(EX, 'show interfaces status', S => IR(S).sw ? showIfStatus(S) : '% Invalid input detected at \'^\' marker.'),
  I(EX, 'show vlan brief', S => IR(S).sw ? showVlan(S) : '% Invalid input detected at \'^\' marker.'),
  I(EX, 'show ntp associations', S => showNtpAssoc(S)),
  I(EX, 'show ntp status', S => showNtpStatus(S)),
  I(EX, 'show ip dhcp snooping', S => showSnoop(S)),
  I(EX, 'show ip dhcp snooping binding', S => showSnoopBind(S)),
  I(EX, 'show mac address-table', S => showMac(S)),
  I(EX, 'show mac address-table dynamic', S => showMac(S)),
  I(EX, 'show mac address-table address H.H.H', (S, a) => showMac(S, { mac: a[0] })),
  I(EX, 'show mac address-table interface IF', (S, a) => showMac(S, { ifn: a[0] })),
  I(EX, 'show logging', S => showLogging(S)),
  I(EX, 'ping A.B.C.D', (S, a) => iosPing(S, a[0])),
  I(['conf'], 'hostname WORD', (S, a) => { IR(S).host = a[0]; return ''; }),
  I(CF, 'interface IF', (S, a) => { const d = IR(S); if (!d.ifs[a[0]]) return '% Invalid input detected at \'^\' marker.'; S.mode = 'if'; S.ifn = a[0]; return ''; }),
  I(['conf'], 'ntp server A.B.C.D', (S, a) => { const d = IR(S); if (!d.ntp.some(x => x.ip === a[0])) d.ntp.push({ ip: a[0], prefer: false }); return ''; }),
  I(['conf'], 'ntp server A.B.C.D prefer', (S, a) => { const d = IR(S); d.ntp = d.ntp.filter(x => x.ip !== a[0]); d.ntp.push({ ip: a[0], prefer: true }); return ''; }),
  I(['conf'], 'no ntp server A.B.C.D', (S, a) => { const d = IR(S); d.ntp = d.ntp.filter(x => x.ip !== a[0]); return ''; }),
  I(['conf'], 'ip dhcp snooping', S => { if (!IR(S).sw) return '% Invalid input detected at \'^\' marker.'; IR(S).snoop.on = true; return ''; }),
  I(['conf'], 'no ip dhcp snooping', S => { IR(S).snoop.on = false; return ''; }),
  I(['conf'], 'ip dhcp snooping vlan VLIST', (S, a) => { const d = IR(S); if (!d.sw) return '% Invalid input detected at \'^\' marker.'; for (const v of vlist(a[0])) if (!d.snoop.vlans.includes(v)) d.snoop.vlans.push(v); d.snoop.vlans.sort((x, y) => x - y); return ''; }),
  I(['conf'], 'no ip dhcp snooping vlan VLIST', (S, a) => { const d = IR(S); const r = vlist(a[0]); d.snoop.vlans = d.snoop.vlans.filter(v => !r.includes(v)); return ''; }),
  I(['conf'], 'ip dhcp snooping information option', S => { IR(S).snoop.opt82 = true; return ''; }),
  I(['conf'], 'no ip dhcp snooping information option', S => { IR(S).snoop.opt82 = false; return ''; }),
  I(['conf'], 'ip domain name WORD', (S, a) => { IR(S).dom = a[0]; return ''; }),
  I(['conf'], 'ip name-server A.B.C.D', (S, a) => { const d = IR(S); if (!d.ns.includes(a[0])) d.ns.push(a[0]); return ''; }),
  I(['conf'], 'end', S => endConf(S)),
  I(['conf'], 'exit', S => { S.mode = 'exec'; return ''; }),
  I(IF, 'description LINE', (S, a) => { CI(S).desc = a[0]; return ''; }),
  I(IF, 'no description', S => { CI(S).desc = ''; return ''; }),
  I(IF, 'ip address A.B.C.D A.B.C.D', (S, a) => { if (IR(S).sw && !/^Vlan/.test(S.ifn)) return '% Invalid input detected at \'^\' marker.'; if (m2l(a[1]) == null) return '% Bad mask 0x' + (ip4(a[1]) >>> 0).toString(16).toUpperCase() + ' for address ' + a[0]; Object.assign(CI(S), { ip: a[0], mask: a[1] }); return ''; }),
  I(IF, 'no ip address', S => { Object.assign(CI(S), { ip: null, mask: null }); return ''; }),
  I(IF, 'ip helper-address A.B.C.D', (S, a) => { if (IR(S).sw && !/^Vlan/.test(S.ifn)) return '% Invalid input detected at \'^\' marker.'; const i = CI(S); if (!i.helpers.includes(a[0])) i.helpers.push(a[0]); return ''; }),
  I(IF, 'no ip helper-address A.B.C.D', (S, a) => { const i = CI(S); i.helpers = i.helpers.filter(h => h !== a[0]); return ''; }),
  I(IF, 'no ip helper-address', S => { CI(S).helpers = []; return ''; }),
  I(IF, 'ip dhcp relay information trusted', S => { if (IR(S).sw) return '% Invalid input detected at \'^\' marker.'; CI(S).relayTrust = true; return ''; }),
  I(IF, 'no ip dhcp relay information trusted', S => { CI(S).relayTrust = false; return ''; }),
  I(IF, 'ip dhcp snooping trust', S => { if (!IR(S).sw) return '% Invalid input detected at \'^\' marker.'; CI(S).trust = true; return ''; }),
  I(IF, 'no ip dhcp snooping trust', S => { CI(S).trust = false; return ''; }),
  I(IF, 'ip dhcp snooping limit rate NUM', (S, a) => { if (!IR(S).sw) return '% Invalid input detected at \'^\' marker.'; CI(S).rate = +a[0]; return ''; }),
  I(IF, 'no ip dhcp snooping limit rate', S => { CI(S).rate = null; return ''; }),
  I(IF, 'shutdown', S => ifState(S, true)),
  I(IF, 'no shutdown', S => ifState(S, false)),
  I(IF, 'switchport mode access', S => { if (!IR(S).sw) return '% Invalid input detected at \'^\' marker.'; CI(S).mode = 'access'; return ''; }),
  I(IF, 'switchport access vlan NUM', (S, a) => { if (!IR(S).sw) return '% Invalid input detected at \'^\' marker.'; CI(S).vlan = +a[0]; return ''; }),
  I(IF, 'exit', S => { S.mode = 'conf'; S.ifn = null; return ''; }),
  I(IF, 'end', S => endConf(S)),
];
function vlist(s) { const out = []; for (const p of String(s).split(',')) { const m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m) continue; for (let v = +m[1]; v <= +(m[2] || m[1]); v++) out.push(v); } return out; }
const IR = S => S.L.D[S.rn];
const CI = S => IR(S).ifs[S.ifn];
function endConf(S) { S.mode = 'exec'; S.ifn = null; const d = IR(S); d.saved = false; d.log.push(`${iosStamp(S.L, d)}%SYS-5-CONFIG_I: Configured from console by quentin on vty0 (10.10.10.42)`); return { out: '', log: d.log[d.log.length - 1] }; }
function ifState(S, shut) {
  const d = IR(S), i = CI(S); if (i.shut === shut) return '';
  i.shut = shut; const n = S.ifn;
  if (S.L.quiet) return '';
  const st = iosStamp(S.L, d);
  const l = shut ? [`${st}%LINK-5-CHANGED: Interface ${n}, changed state to administratively down`, `${st}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to down`] : [`${st}%LINK-3-UPDOWN: Interface ${n}, changed state to up`, `${st}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to up`];
  d.log.push(...l); return l.join('\n');
}
function phOk(p, t) {
  if (p === 'A.B.C.D') return ip4(t) != null;
  if (p === 'NUM') return /^\d+$/.test(t);
  if (p === 'VLIST') return /^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(t);
  if (p === 'H.H.H') return /^[0-9a-f]{1,4}\.[0-9a-f]{1,4}\.[0-9a-f]{1,4}$/i.test(t);
  if (p === 'IF') return !!normIf(t);
  return true; // WORD
}
const isPh = p => /^[A-Z]/.test(p) && p !== p.toLowerCase();
function iosTokens(line) {
  const raw = []; const re = /\S+/g; let m; while ((m = re.exec(line))) raw.push({ v: m[0], at: m.index });
  const out = [];
  for (let k = 0; k < raw.length; k++) { const t = raw[k]; if (/^[a-z]+$/i.test(t.v) && raw[k + 1] && /^\d+(\/\d+)*$/.test(raw[k + 1].v) && normIf(t.v + raw[k + 1].v) && IFTYPES.some(([kw]) => kw.startsWith(lc(t.v)))) { out.push({ v: t.v + raw[k + 1].v, at: t.at }); k++; } else out.push(t); }
  return out;
}
function iosMatch(S, toks, mode) {
  let alive = IOSC.filter(c => c.m.includes(mode)).map(c => ({ c, a: [] }));
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i].v, nx = [];
    for (const x of alive) {
      const p = x.c.p[i]; if (p === undefined) continue;
      if (p === 'LINE') { nx.push({ c: x.c, a: [...x.a, toks.slice(i).map(t => t.v).join(' ')], done: true }); continue; }
      if (isPh(p)) { if (phOk(p, tk)) nx.push({ c: x.c, a: [...x.a, p === 'IF' ? normIf(tk) : tk] }); continue; }
      if (p.startsWith(lc(tk))) nx.push({ c: x.c, a: x.a, kw: p });
    }
    const kws = new Set(nx.filter(x => x.kw).map(x => x.kw));
    if (kws.size > 1 && !kws.has(lc(tk))) return { amb: i };
    alive = kws.has(lc(tk)) ? nx.filter(x => !x.kw || x.kw === lc(tk)) : nx;
    if (!alive.length) return { bad: i };
    if (alive.some(x => x.done)) { alive = alive.filter(x => x.done); break; }
  }
  const full = alive.filter(x => x.done || x.c.p.length === toks.length);
  if (!full.length) return { inc: true };
  return { cmd: full[0].c, args: full[0].a };
}
function iosPrompt(S) { const h = IR(S).host; return S.mode === 'user' ? h + '>' : S.mode === 'exec' ? h + '#' : S.mode === 'conf' ? h + '(config)#' : h + '(config-if)#'; }
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'user', ifn: null, pending: null }; }
function iosExec(S, line) {
  if (S.pending) { const f = S.pending; S.pending = null; return { out: f(line) }; }
  let raw = String(line); if (!raw.trim() || /^\s*!/.test(raw)) return { out: '' };
  const pm = raw.match(/\s\|\s*(i|in|inc|incl|include|e|ex|exc|exclude|b|be|begin|s|sec|section)\s+(.+)$/i);
  if (pm) { raw = raw.slice(0, pm.index); const r0 = iosExec(S, raw); let re; try { re = new RegExp(pm[2].trim(), 'i'); } catch (e) { return r0; } const k = lc(pm[1])[0]; const ls = String(r0.out || '').split('\n'); let o;
    if (k === 'i') o = ls.filter(l => re.test(l)); else if (k === 'e') o = ls.filter(l => !re.test(l)); else if (k === 'b') { const j = ls.findIndex(l => re.test(l)); o = j < 0 ? [] : ls.slice(j); } else { o = []; let on = false; for (const l of ls) { if (!/^\s/.test(l)) on = re.test(l); if (on) o.push(l); } }
    return Object.assign({}, r0, { out: o.join('\n') }); }
  let mode = S.mode, l = raw;
  const t0 = iosTokens(l);
  if ((S.mode === 'conf' || S.mode === 'if') && t0.length && 'do'.startsWith(lc(t0[0].v)) && lc(t0[0].v) === 'do') { mode = 'exec'; l = raw.slice(t0[0].at + 2); }
  const toks = iosTokens(l);
  if (!toks.length) return { out: '' };
  const r = iosMatch(S, toks, mode);
  const pr = iosPrompt(S).length + (l === raw ? 0 : raw.length - l.length);
  if (r.amb != null) return { out: `% Ambiguous command:  "${raw.trim()}"` };
  if (r.bad != null) return { out: `${' '.repeat(pr + toks[r.bad].at)}^\n% Invalid input detected at '^' marker.\n` };
  if (r.inc) return { out: '% Incomplete command.\n' };
  const res = r.cmd.f(S, r.args);
  if (res && typeof res === 'object') { if (res.bye) return { out: '', bye: true }; if (res.ask) return { out: '', ask: res.ask }; return { out: res.out || '' }; }
  return { out: res || '' };
}
function iosComplete(S, line) {
  const toks = iosTokens(line); if (!toks.length || /\s$/.test(line)) return null;
  const last = toks[toks.length - 1];
  const prev = toks.slice(0, -1); const mode = S.mode;
  const alive = IOSC.filter(c => c.m.includes(mode) && prev.every((t, i) => { const p = c.p[i]; return p && (isPh(p) ? phOk(p, t.v) : p.startsWith(lc(t.v))); }));
  const kws = [...new Set(alive.map(c => c.p[prev.length]).filter(p => p && !isPh(p) && p.startsWith(lc(last.v))))];
  if (kws.length !== 1) return null;
  return line.slice(0, last.at) + kws[0] + ' ';
}
function iosHelp(S, line) {
  const toks = iosTokens(line); const sp = !line || /\s$/.test(line);
  const prev = sp ? toks : toks.slice(0, -1); const part = sp ? '' : lc(toks[toks.length - 1].v);
  const alive = IOSC.filter(c => c.m.includes(S.mode) && prev.every((t, i) => { const p = c.p[i]; return p && (isPh(p) ? phOk(p, t.v) : p.startsWith(lc(t.v))); }));
  const nx = new Set(); let cr = false;
  for (const c of alive) { const p = c.p[prev.length]; if (p === undefined) cr = true; else if (isPh(p) || p.startsWith(part)) nx.add(p); }
  if (!sp) return [...nx].filter(p => !isPh(p)).join('  ') || '% Unrecognized command';
  const rows = [...nx].sort().map(p => `  ${p.padEnd(18)} ${KH[p] || ''}`);
  if (cr) rows.push('  <cr>');
  return rows.join('\n') || '% Unrecognized command';
}
function showRun(S, only) {
  const d = IR(S), L = S.L, o = [];
  const ifBlock = (n, i) => {
    const b = [`interface ${n}`];
    if (i.desc) b.push(` description ${i.desc}`);
    if (d.sw && /^Gi/.test(n)) { if (i.mode === 'trunk') b.push(' switchport mode trunk'); else { b.push(` switchport access vlan ${i.vlan}`, ' switchport mode access'); } if (i.trust) b.push(' ip dhcp snooping trust'); if (i.rate) b.push(` ip dhcp snooping limit rate ${i.rate}`); }
    else { b.push(i.ip ? ` ip address ${i.ip} ${i.mask}` : ' no ip address'); for (const h of i.helpers) b.push(` ip helper-address ${h}`); if (i.relayTrust) b.push(' ip dhcp relay information trusted'); if (!d.sw) b.push(' negotiation auto'); }
    if (i.shut) b.push(' shutdown');
    return b.join('\n');
  };
  if (only) { const i = d.ifs[only]; if (!i) return '% Invalid input detected at \'^\' marker.'; return `Building configuration...\n\nCurrent configuration : ${ifBlock(only, i).length + 30} bytes\n!\n${ifBlock(only, i)}\nend`; }
  o.push('version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', 'service password-encryption', '!', `hostname ${d.host}`, '!', 'clock timezone CET 1 0', 'clock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00', '!');
  if (d.dom) o.push(`ip domain name ${d.dom}`); if (d.ns.length) o.push(`ip name-server ${d.ns.join(' ')}`);
  if (d.sw) { if (d.snoop.vlans.length) o.push(`ip dhcp snooping vlan ${d.snoop.vlans.join(',')}`); if (!d.snoop.opt82) o.push('no ip dhcp snooping information option'); if (d.snoop.on) o.push('ip dhcp snooping'); }
  o.push('!', 'username quentin privilege 15 secret 9 $9$x2bW0rDdEUq8NE$X7vqv4mBn0c1Jx1a5oUqA3f6l0b0mHqk3m2ZsVnI1rE', '!');
  for (const [n, i] of Object.entries(d.ifs)) o.push(ifBlock(n, i), '!');
  if (!d.sw) o.push('ip forward-protocol nd', 'no ip http server', 'ip ssh version 2', '!');
  for (const s of d.ntp) o.push(`ntp server ${s.ip}${s.prefer ? ' prefer' : ''}`);
  o.push('!', 'end');
  const body = o.join('\n');
  return `Building configuration...\n\nCurrent configuration : ${body.length + 120} bytes\n!\n! Last configuration change at ${hms(L, d)} CET Wed Dec 16 2026 by quentin\n!\n${body}`;
}
function showVersion(S) { const d = IR(S), hw = HW[S.rn]; return `Cisco IOS XE Software, Version 17.12.04\nCisco IOS Software [Dublin], ${hw.sw ? 'Catalyst L3 Switch' : 'ISR'} Software (${hw.sw ? 'CAT9K_LITE_IOSXE' : 'X86_64_LINUX_IOSD-UNIVERSALK9-M'}), Version 17.12.4, RELEASE SOFTWARE (fc3)\nCopyright (c) 1986-2024 by Cisco Systems, Inc.\n\n${d.host} uptime is 41 days, 6 hours, 12 minutes\nSystem image file is "bootflash:packages.conf"\n\ncisco ${hw.model} (${hw.sw ? 'ARM' : '1RU'}) processor with 1795979K/6147K bytes of memory.\n\nConfiguration register is 0x2102`; }
function ifUp(d, n) { const i = d.ifs[n]; return !i.shut && (d.sw ? true : i.seg !== null && i.seg !== undefined); }
function showIpBrief(S) {
  const d = IR(S); const o = ['Interface              IP-Address      OK? Method Status                Protocol'];
  for (const [n, i] of Object.entries(d.ifs)) { if (d.sw && /^Gi/.test(n) && +n.split('/').pop() > 8 && +n.split('/').pop() < 47) continue; const st = i.shut ? 'administratively down' : ifUp(d, n) ? 'up' : 'down'; o.push(`${n.padEnd(23)}${(i.ip || 'unassigned').padEnd(16)}YES ${(d.saved ? 'NVRAM' : 'manual').padEnd(7)}${st.padEnd(22)}${i.shut || !ifUp(d, n) ? 'down' : 'up'}`); }
  return o.join('\n');
}
function showIpIf(S, n) {
  const d = IR(S), i = d.ifs[n]; if (!i) return '% Invalid input detected at \'^\' marker.';
  const st = i.shut ? 'administratively down' : 'up', pr = i.shut ? 'down' : 'up';
  if (!i.ip) return `${n} is ${st}, line protocol is ${pr}\n  Internet protocol processing disabled`;
  const h = !i.helpers.length ? '  Helper address is not set' : i.helpers.length === 1 ? `  Helper address is ${i.helpers[0]}` : `  Helper addresses are ${i.helpers[0]}\n${i.helpers.slice(1).map(x => '                       ' + x).join('\n')}`;
  return [`${n} is ${st}, line protocol is ${pr}`, `  Internet address is ${i.ip}/${m2l(i.mask)}`, '  Broadcast address is 255.255.255.255', '  Address determined by non-volatile memory', '  MTU is 1500 bytes', h, '  Directed broadcast forwarding is disabled', '  Outgoing Common access list is not set', '  Outgoing access list is not set', '  Inbound Common access list is not set', '  Inbound  access list is not set', '  Proxy ARP is enabled', '  Local Proxy ARP is disabled', '  Security level is default', '  Split horizon is enabled', '  ICMP redirects are always sent', '  ICMP unreachables are always sent', '  ICMP mask replies are never sent', '  IP fast switching is enabled', '  IP Flow switching is disabled', '  IP CEF switching is enabled', '  IP multicast fast switching is enabled', '  Router Discovery is disabled', '  IP output packet accounting is disabled', '  Network address translation is disabled', '  BGP Policy Mapping is disabled', '  Input features: MCI Check', '  IPv4 WCCP Redirect outbound is disabled', '  IPv4 WCCP Redirect inbound is disabled', '  IPv4 WCCP Redirect exclude is disabled'].join('\n');
}
const SWDEV = () => ({ 'GigabitEthernet1/0/5': ['adm-ql01', 'bc:24:11:5e:7a:01'], 'GigabitEthernet1/0/9': ['imp-rh01', '00:1b:a9:4c:21:07'] });
function swPorts(L) { const m = SWDEV(); for (const c of L.cl) if (c.port) m[c.port] = [c.id, c.mac]; for (const r of L.rogue || []) m[r.port] = [r.id, r.mac]; return m; }
function showIfStatus(S) {
  const d = IR(S), m = swPorts(S.L), o = ['Port         Name               Status       Vlan       Duplex  Speed Type'];
  for (const [n, i] of Object.entries(d.ifs)) { if (!/^Gi/.test(n)) continue; const has = !!m[n] || n.endsWith('/48'); const st = i.shut ? 'disabled' : has ? 'connected' : 'notconnect'; o.push(`${shortIf(n).padEnd(13)}${(i.desc || '').slice(0, 18).padEnd(19)}${st.padEnd(13)}${(i.mode === 'trunk' ? 'trunk' : String(i.vlan)).padEnd(11)}${has && !i.shut ? 'a-full' : '  auto'} ${has && !i.shut ? 'a-1000' : '  auto'} 10/100/1000BaseTX`); }
  return o.join('\n');
}
function showVlan(S) { const d = IR(S); const by = {}; for (const [n, i] of Object.entries(d.ifs)) if (/^Gi/.test(n) && i.mode !== 'trunk') (by[i.vlan] ||= []).push(shortIf(n)); const name = { 1: 'default', 10: 'UTILISATEURS', 30: 'WIFI-INVITES' }; const o = ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------']; for (const v of [1, 10, 30]) { const ps = by[v] || []; const lines = []; for (let k = 0; k < Math.max(1, ps.length); k += 4) lines.push(ps.slice(k, k + 4).join(', ')); o.push(`${String(v).padEnd(5)}${(name[v] || 'VLAN' + String(v).padStart(4, '0')).padEnd(33)}active    ${lines[0] || ''}`); for (const x of lines.slice(1)) o.push(' '.repeat(48) + x); } return o.join('\n'); }
function showMac(S, f = {}) {
  const d = IR(S); if (!d.sw) return '% Invalid input detected at \'^\' marker.';
  const L = S.L, m = swPorts(L), rows = [];
  for (const [p, [id, mac]] of Object.entries(m)) { const i = d.ifs[p]; if (!i || i.shut) continue; if (f.mac && MAC4(mac) !== MAC4(f.mac.replace(/\./g, '').padStart(12, '0'))) continue; if (f.ifn && f.ifn !== p) continue; rows.push([i.vlan, MAC4(mac), 'DYNAMIC', shortIf(p)]); }
  if (!f.mac || MAC4(f.mac.replace(/\./g, '')) === HW['rt-siege'].mac.replace(/\./g, '').match(/.{4}/g).join('.')) if (!f.ifn || f.ifn === 'GigabitEthernet1/0/48') for (const v of [10, 30]) rows.push([v, HW['rt-siege'].mac, 'DYNAMIC', 'Gi1/0/48']);
  rows.sort((a, b) => a[0] - b[0]);
  return ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----', ...rows.map(r => `${String(r[0]).padStart(4)}    ${r[1]}    ${r[2].padEnd(12)}${r[3]}`), `Total Mac Addresses for this criterion: ${rows.length}`].join('\n');
}
function showSnoop(S) {
  const d = IR(S); if (!d.sw) return '% Invalid input detected at \'^\' marker.';
  const tr = Object.entries(d.ifs).filter(([, i]) => i.trust || i.rate);
  return [`Switch DHCP snooping is ${d.snoop.on ? 'enabled' : 'disabled'}`, 'Switch DHCP gleaning is disabled', 'DHCP snooping is configured on following VLANs:', d.snoop.vlans.join(',') || 'none', 'DHCP snooping is operational on following VLANs:', d.snoop.on ? d.snoop.vlans.join(',') || 'none' : 'none', 'DHCP snooping is configured on the following L3 Interfaces:', '', `Insertion of option 82 is ${d.snoop.opt82 ? 'enabled' : 'disabled'}`, '   circuit-id default format: vlan-mod-port', `   remote-id: ${d.sw ? HW['sw-acces01'].mac : ''} (MAC)`, 'Option 82 on untrusted port is not allowed', 'Verification of hwaddr field is enabled', 'Verification of giaddr field is enabled', 'DHCP snooping trust/rate is configured on the following Interfaces:', '', 'Interface                  Trusted    Allow option    Rate limit (pps)', '-----------------------    -------    ------------    ----------------', ...tr.map(([n, i]) => `${n.padEnd(27)}${(i.trust ? 'yes' : 'no').padEnd(11)}${(i.trust ? 'yes' : 'no').padEnd(16)}${i.rate || 'unlimited'}\n  Custom circuit-ids:`)].join('\n');
}
function showSnoopBind(S) {
  const d = IR(S); if (!d.sw) return '% Invalid input detected at \'^\' marker.';
  const rows = Object.entries(d.bind).filter(([, b]) => b.exp > S.L.t && d.snoop.on);
  return ['MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface', '------------------  ---------------  ----------  -------------  ----  --------------------', ...rows.map(([m, b]) => `${m.toUpperCase().padEnd(20)}${b.ip.padEnd(17)}${String(Math.round(b.exp - S.L.t)).padEnd(12)}dhcp-snooping   ${String(b.vlan).padEnd(6)}${b.port}`), `Total number of bindings: ${rows.length}`].join('\n');
}
function showNtpAssoc(S) {
  const d = IR(S); if (!d.ntp.length) return '%NTP is not enabled.';
  const o = ['', '  address         ref clock       st   when   poll reach  delay  offset   disp'];
  for (const a of d.ntpAssoc.length ? d.ntpAssoc : d.ntp.map(s => ({ ip: s.ip, st: 16, ref: '.INIT.' }))) { const ok = a.st < 16; o.push(`${a.sel ? '*' : ok ? '+' : ' '}~${a.ip.padEnd(16)}${String(a.ref).padEnd(16)}${String(a.st).padStart(2)}${String(ok ? 37 : '-').padStart(7)}${String(ok ? 64 : 64).padStart(7)}${String(ok ? 377 : 0).padStart(6)}${(ok ? '0.512' : '0.000').padStart(7)}${(ok ? (a.sel ? '-0.214' : '0.105') : '0.000').padStart(8)}${(ok ? '0.188' : '15937.').padStart(7)}`); }
  o.push(' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured');
  return o.join('\n');
}
function showNtpStatus(S) {
  const d = IR(S); if (!d.ntp.length) return '%NTP is not enabled.';
  const a = (d.ntpAssoc || []).find(x => x.sel);
  if (!a) return 'Clock is unsynchronized, stratum 16, no reference clock\nnominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**10\nntp uptime is 4500 (1/100 of seconds), resolution is 4000\nreference time is 00000000.00000000 (01:00:00.000 CET Mon Jan 1 1900)\nclock offset is 0.0000 msec, root delay is 0.00 msec\nroot dispersion is 0.30 msec, peer dispersion is 0.00 msec\nloopfilter state is \'FSET\' (Drift set from file), drift is 0.000000000 s/s\nsystem poll interval is 8, never updated.';
  return `Clock is synchronized, stratum ${a.st + 1}, reference is ${a.ip}\nnominal freq is 250.0000 Hz, actual freq is 249.9998 Hz, precision is 2**10\nntp uptime is 412800 (1/100 of seconds), resolution is 4000\nreference time is EB0F4A2C.3C6A7EF9 (${hms(S.L, d)}.236 CET Wed Dec 16 2026)\nclock offset is -0.2140 msec, root delay is 1.53 msec\nroot dispersion is 3.92 msec, peer dispersion is 0.19 msec\nloopfilter state is 'CTRL' (Normal Controlled Loop), drift is 0.000000740 s/s\nsystem poll interval is 64, last update was 37 sec ago.`;
}
function showLogging(S) { const d = IR(S); return [`Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)`, '', `Log Buffer (16384 bytes):`, '', ...d.log.slice(-25)].join('\n'); }
function iosPing(S, ip) {
  const L = S.L, d = IR(S); let ok = false;
  const own = Object.values(d.ifs).some(i => i.ip === ip && !i.shut);
  if (own) ok = true;
  else { const t = devByIp(L, ip) || Object.values(L.D).find(x => x.kind === 'ios' && Object.values(x.ifs).some(i => i.ip === ip && !i.shut)); if (t && t.up !== false) { if (d.name === 'rt-stade' && !(t.name === 'rt-stade')) { const a = L.D['rt-siege'], ia = a && a.ifs['GigabitEthernet0/0/4'], ib = d.ifs['GigabitEthernet0/0/0']; ok = !!(ia && !ia.shut && ib && !ib.shut) || (ip4(ip) != null && inNet(ip, ip4('10.10.40.0'), 24)); } else ok = true; } else if (PASSIVE_DNS[ip]) ok = true; }
  ev(L, 'ios-ping', { d: d.name, ip, ok });
  return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${ip}, timeout is 2 seconds:\n${ok ? '!!!!!' : '.....'}\nSuccess rate is ${ok ? '100 percent (5/5), round-trip min/avg/max = 1/1/2 ms' : '0 percent (0/5)'}`;
}

// ================================================================ cycle de vie
const BOOT = ['systemd-networkd', 'systemd-resolved', 'isc-dhcp-server', 'named', 'kea-dhcp4-server', 'chrony'];
function boot(L, d, only) {
  const units = Object.keys(d.svc).filter(u => only ? u === only : u !== 'systemd-networkd').sort((a, b) => (BOOT.indexOf(a) + 1 || 99) - (BOOT.indexOf(b) + 1 || 99));
  for (const u of units) { const s = d.svc[u]; if (s.active === 'active') {
    const n0 = (d.jr[u] || []).length; s.active = 'inactive'; svcStart(L, d, u); s.since = -3600 * 26 + units.indexOf(u);
    // les lignes du démarrage portent l'heure du démarrage réel (la veille), pas celle de l'ouverture de la mission
    if (u === 'chrony' && d.chr) d.chr.t0 = s.since;
    const st = jts({ t: s.since }, d); for (let k = n0; k < (d.jr[u] || []).length; k++) d.jr[u][k] = st + d.jr[u][k].slice(st.length);
  } }
}
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, rs: 20261216, cl: [], rogue: [], nat53: !!net.nat53, quiet: true };
  for (const n of net.devs || []) { const hw = HW[n]; if (!hw) continue; const o = (net.hosts || {})[n] || {}; L.D[n] = hw.kind === 'linux' ? mkLinux(n, o) : hw.kind === 'win' ? mkWin(n, o) : mkIos(n); }
  for (const [n, cfg] of Object.entries(net.ios || {})) { if (!L.D[n]) continue; const S = iosSession(L, n); S.mode = 'conf'; for (const line of cfg.split('\n')) { const r = iosExec(S, line); if (S.mode === 'exec') S.mode = 'conf'; void r; } L.D[n].saved = true; L.D[n].log = []; }
  L.cl = (net.clients || []).map(c => Object.assign({ lease: null }, c));
  L.rogue = (net.rogue || []).map(r => Object.assign({}, r));
  if (net.setup) net.setup(L, N);
  for (const d of Object.values(L.D)) if (d.kind === 'linux') boot(L, d);
  for (const d of Object.values(L.D)) if (d.kind === 'linux') boot(L, d, 'systemd-networkd');
  if (net.after) net.after(L, N);
  compute(L); compute(L);
  for (const d of Object.values(L.D)) if (d.kind === 'linux') for (const u of Object.keys(d.jr)) d.jr[u] = d.jr[u].slice(-14);
  L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.ev = [];
  return L;
}
function compute(L) {
  for (let k = 0; k < 2; k++) for (const d of Object.values(L.D)) if (d.kind === 'linux') chronyCompute(L, d);
  for (const d of Object.values(L.D)) if (d.kind === 'ios') iosNtp(L, d);
  for (const d of Object.values(L.D)) if (d.kind === 'linux' && d.kea && d.kea.ha) {
    const hs = haState(L, d);
    if (hs && hs.peer && hs.role === 'standby' && hs.state === 'hot-standby' && d.kea.leaseCmds && hs.peer.kea.leaseCmds && !d.haSynced) { for (const l of hs.peer.leases) if (!d.leases.some(x => x.ip === l.ip)) d.leases.push(Object.assign({}, l)); d.haSynced = true; jr(L, d, 'kea-dhcp4-server', `INFO  HA_SYNC_SUCCESSFUL ${d.kea.ha.me}: lease database synchronization with ${hs.partner.name} completed successfully in 41.20 ms`, 'kea-dhcp4'); }
    if (!hs || hs.state !== 'hot-standby') d.haSynced = false;
  }
  for (const c of L.cl) applyLease(L, c, dhcpRun(L, c, true));
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, seq: L.seq, rs: L.rs, cl: L.cl, rogue: L.rogue }); }
function restore(spec, snap) {
  const L = createLab(spec);
  let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  Object.assign(L, { D: s.D, ev: s.ev || [], t: s.t || 0, seq: s.seq || 0, rs: s.rs || L.rs, cl: s.cl || L.cl, rogue: s.rogue || L.rogue });
  L.quiet = true; compute(L); L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
function tick(L, dt) { L.t += Math.min(5000, dt || 1000) / 1000; return false; }

// ================================================================ aides pour les objectifs (api)
function zoneOf(L, dn, z, view) { const d = L.D[dn]; if (!d || !d.bind) return null; const vs = d.bind.views.filter(v => !view || v.name === view); for (const v of vs) if (v.zones[z]) return v.zones[z]; return null; }
const api = {
  svc: (L, dn, u) => svcOn(L.D[dn], u),
  enabled: (L, dn, u) => !!(L.D[dn] && L.D[dn].svc[u] && L.D[dn].svc[u].enabled),
  zone: zoneOf,
  rr: (L, dn, z, name, type, view) => { const Z = zoneOf(L, dn, z, view); return Z && Z.loaded ? Z.recs.filter(r => r.name === name && r.type === type) : []; },
  ask: (L, dn, server, q, t, o) => query(L, L.D[dn], server, q, t || 'A', o || {}),
  answer: (L, dn, server, q, t) => { const r = query(L, L.D[dn], server, q, t || 'A', {}); return (r.an || []).filter(x => x.type === (t || 'A')).map(x => x.data); },
  stub: (L, dn, q, t) => { const r = stub(L, L.D[dn], nodot(q), t || 'A'); return (r.an || []).filter(x => x.type === (t || 'A')).map(x => x.data); },
  nss: (L, dn, q) => nss(L, L.D[dn], q),
  client: (L, id) => L.cl.find(c => c.id === id) || null,
  lease: (L, id) => { const c = L.cl.find(x => x.id === id); if (c) return c.lease; const d = L.D[id]; return d ? d.lease : null; },
  offer: (L, seg, mac) => dhcpRun(L, { id: 'test', mac: mac || '02:00:00:00:99:99', seg, host: 'test' }, false),
  kea: (L, dn) => L.D[dn] && L.D[dn].kea,
  ha: (L, dn) => haState(L, L.D[dn]),
  ntp: (L, dn) => L.D[dn] && L.D[dn].ntp,
  off: (L, dn) => L.D[dn] ? L.D[dn].off : null,
  ios: (L, dn) => L.D[dn],
  ev: seen,
  linkDns, stubServers, hostIp: (L, dn) => hostIp(L.D[dn]),
};

Object.assign(N, { ip4, f4, cidr, inNet, m2l, mask, two, ms, loc, dateStr, hms, jts, keaTs, frDate, usDate, rnd, ev, seen, SEGS, HW, PASSIVE_DNS, PUBRES, NTPPUB, BASE, DAY, MON,
  NAMED_CONF, OPTIONS, NAMED_LOCAL, LOCAL_FWD, zoneFwd, zoneRev, CHRONY, KEA_SKEL, keaProd, DHCPD_OLD, NETD, RESOLVED, HOSTS, KRB5,
  parseZone, confParse, bindCheck, keaCheck, chronyCheck, netdParse, resolvedParse, resolvConf, hostsLookup, nodot, lc, absName, dirFiles,
  svcOn, svcStart, svcStop, jr, jsys, unitName, UDESC, loadBind, startNamed, reloadNamed, refreshSec, pickView, query, bindQuery, stub, nss, internet, authLookup, winQuery, winRecs,
  linkDns, linkDom, stubServers, hostIp, devByIp, canReach, haState, keaServe, dhcpRun, netUp, poolSize, chronyCompute, ntpServe, w32Sync, gwIf,
  iosSession, iosExec, iosPrompt, iosComplete, iosHelp, iosStamp, normIf, shortIf, MAC4, swPorts,
  createLab, snapshot, restore, compute, tick, api, mkWin, rec });
})(typeof window !== 'undefined' ? window : globalThis);

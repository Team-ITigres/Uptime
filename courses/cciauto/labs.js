/* Uptime — cours CCIE « Automatiser sur l'équipement » : les 8 missions (G.LABS).
   Trois pannes (1, 4, 6), trois constructions (2, 3, 5), une optimisation mesurée (7), une section de lab blanc (8).
   Les objectifs observent le réseau et les équipements : flux en IPv4 et en IPv6, interfaces, compteurs, fichiers, et surtout ce qui se passe
   quand on rejoue l'incident dans une copie de la mission. Toute solution qui respecte le cahier des charges est acceptée. */
(function (G) {
'use strict';
const X = G.CAUT;
const safe = f => (L, A) => { try { return !!f(L, A); } catch (e) { return false; } };
const cfg = (L, d, t) => { const er = X.feed(L, L.D[d], t, 'console by console'); if (er.length) throw new Error(d + ' : ' + JSON.stringify(er[0])); };
const seen = (d, re, from = 0) => d.log.slice(from).filter(l => re.test(l)).length;
const all = (A, L, src, dst) => [].concat(src).every(s => [].concat(dst).every(t => A.both(L, s, t)));
const none = (A, L, src, dst) => [].concat(src).every(s => [].concat(dst).every(t => !A.reach(L, s, t, { f: 4 }) && !A.reach(L, s, t, { f: 6 })));
const FIB = 'rt-nord:GigabitEthernet1', MIN = 60000;
// compte les changements d'état d'une interface pendant une durée ; pas : intervalle d'observation
const flips = (A, M, d, i, ms, step = 1000) => { let n = 0, was = A.ifUp(M, d, i); for (let t = 0; t < ms; t += step) { A.advance(M, step); const u = A.ifUp(M, d, i); if (u !== was) n++; was = u; } return n; };
const until = (A, M, f, ms, step = 1000) => { const t0 = M.t; while (M.t - t0 <= ms) { if (f()) return M.t - t0; A.advance(M, step); } return Infinity; };
const SLA = `ip sla 10
 icmp-echo 10.71.1.1 source-interface GigabitEthernet1
 frequency 5
ip sla schedule 10 life forever start-time now
track 10 ip sla 10 reachability`;
const GSN = `interface VirtualPortGroup0
 ip address 10.11.35.1 255.255.255.252
 ip ospf 1 area 0
iox
app-hosting appid guestshell
 app-vnic gateway0 virtualportgroup 0 guest-interface 0
  guest-ipaddress 10.11.35.2 netmask 255.255.255.252
 app-default-gateway 10.11.35.1 guest-interface 0`;
const gsOn = (L, d) => { const D = L.D[d]; D.gs.st = 'run'; D.gs.net = X.clone(D.app); };

const REND = `"""Rend un template Jinja avec un ou plusieurs fichiers YAML.
   python3 rend.py modele.j2 commun.yml clubs/nord.yml > nord.cfg"""
import sys

import yaml
from jinja2 import Environment, FileSystemLoader, StrictUndefined

env = Environment(loader=FileSystemLoader('.'), undefined=StrictUndefined,
                  trim_blocks=True, lstrip_blocks=True)
donnees = {}
for fichier in sys.argv[2:]:
    with open(fichier) as f:
        donnees.update(yaml.safe_load(f))
print(env.get_template(sys.argv[1]).render(donnees))
`;
const COMMUN = `---
ntp:
  - 10.10.20.50
  - "2001:db8:10:20::50"
journaux:
  - 10.10.20.50
  - "2001:db8:10:20::50"
`;
const vl = (c, v, nom, x = '') => `  - id: ${v}
    nom: ${nom}
    ip4: 10.${c}.${v}.1
    net4: 10.${c}.${v}.0
${x.includes('v4') ? '' : `    ip6: "2001:db8:${c}:${v}::1/64"
    net6: "2001:db8:${c}:${v}::/64"
`}${x.includes('pub') ? '    public: true\n' : ''}`;
const CLUB = { nord: `---
club: nord
vlans:
${vl(11, 10, 'CAISSES')}${vl(11, 20, 'PUBLIC', 'pub')}${vl(11, 99, 'ADMIN')}secours:
  ip4: 10.72.1.2
  ip6: "2001:db8:72:1::2/64"
`, cap: `---
club: cap
vlans:
${vl(12, 10, 'CAISSES')}${vl(12, 99, 'ADMIN')}`, ouest: `---
club: ouest
vlans:
${vl(13, 10, 'CAISSES')}${vl(13, 20, 'PUBLIC', 'pub')}${vl(13, 50, 'CAMERAS', 'v4')}` };
const TEST = `---
club: essai
vlans:
${vl(77, 31, 'ALPHA')}${vl(77, 32, 'BRAVO', 'pub')}${vl(77, 33, 'CHARLIE', 'v4')}secours:
  ip4: 10.72.7.2
  ip6: "2001:db8:72:7::2/64"
`;
const TPL = `{% for v in vlans %}
interface GigabitEthernet3.{{ v.id }}
 description {{ v.nom }}
 encapsulation dot1Q {{ v.id }}
 ip address {{ v.ip4 }} 255.255.255.0
 ip ospf 1 area 0
{% if v.ip6 is defined %}
 ipv6 address {{ v.ip6 }}
 ospfv3 1 ipv6 area 0
{% endif %}
{% if v.public is defined and v.public %}
 ip access-group PUBLIC-V4 in
 ipv6 traffic-filter PUBLIC-V6 in
{% endif %}
{% endfor %}
{% if vlans | selectattr('public', 'defined') | list %}
ip access-list extended PUBLIC-V4
{% for v in vlans if v.public is not defined %}
 deny ip any {{ v.net4 }} 0.0.0.255
{% endfor %}
 permit ip any any
ipv6 access-list PUBLIC-V6
{% for v in vlans if v.public is not defined and v.net6 is defined %}
 deny ipv6 any {{ v.net6 }}
{% endfor %}
 permit ipv6 any any
{% endif %}
{% if secours is defined %}
interface GigabitEthernet2
 description Secours 4G
 ip address {{ secours.ip4 }} 255.255.255.252
 ip ospf 1 area 0
 ip ospf cost 100
 ipv6 address {{ secours.ip6 }}
 ospfv3 1 ipv6 area 0
 ospfv3 cost 100
 shutdown
{% endif %}
{% for h in ntp %}
ntp server {{ h }}
{% endfor %}
{% for h in journaux %}
logging host {{ 'ipv6 ' if ':' in h else '' }}{{ h }}
{% endfor %}`;
const heredoc = (f, t) => `cat > ${f} <<'EOF'\n${t.replace(/\n$/, '')}\nEOF`;

// ---------------------------------------------------------------- mission 1 : les fichiers de Sofiane
const LIVRE = `import json
import xml.etree.ElementTree as ET

import yaml

with open('ligue.json') as f:
    ligue = json.load(f)
noms = {}
for i in ET.parse('ports.xml').getroot().findall('interface'):
    noms[i.findtext('name')] = i.findtext('description')
with open('cap.yml') as f:
    club = yaml.safe_load(f)

cfg = []
for h in ligue['ntp']:
    cfg.append('ntp server ' + h)
for v in club['vlans']:
    port = 'GigabitEthernet3.{}'.format(v['id'])
    cfg.append('interface ' + port)
    cfg.append(' encapsulation dot1Q {}'.format(v['id']))
    if port in noms:
        cfg.append(' description ' + noms[port])
    cfg.append(' ip address {} 255.255.255.0'.format(v['ip4']))
    cfg.append(' ipv6 address {}1/64'.format(v['net6']))
    cfg.append(' ip ospf 1 area 0')
    cfg.append(' ospfv3 1 ipv6 area 0')
with open('cap.cfg', 'w') as f:
    f.write('\\n'.join(cfg) + '\\n')
print('{} lignes, {} descriptions'.format(len(cfg), len(noms)))
`;
const FS1 = { 'livre.py': LIVRE, 'ligue.json': `{
  "responsable": "Ligue",
  "ntp": [
    "10.10.20.51",
    "2001:db8:10:20::51",
  ]
}
`, 'ports.xml': `<?xml version="1.0"?>
<interfaces xmlns="urn:ietf:params:xml:ns:yang:ietf-interfaces">
  <interface>
    <name>GigabitEthernet3.10</name>
    <description>Caisses de l'entree &amp; du bar</description>
  </interface>
  <interface>
    <name>GigabitEthernet3.20</name>
    <description>Bornes du public</descripton>
  </interface>
  <interface>
    <name>GigabitEthernet3.99</name>
    <description>Administration du club</description>
  </interface>
</interfaces>
`, 'cap.yml': `---
club: cap
vlans:
  - id: 10
    ip4: 10.12.10.1
    net6: "2001:db8:12:10::"
  - id: 020
    ip4: 10.12.20.1
    net6: 2001:db8:12:20::
  - id: 99
    ip4: 10.12.99.1
    net6: "2001:db8:12:99::"
` };

// ---------------------------------------------------------------- mission 4 : les applets du club Nord
const SW4 = `event manager applet PORT-LIBRE
 description Ferme les ports libres 6 et 7
 event timer watchdog time 30
 action 010 cli command "enable"
 action 020 cli command "configure terminal"
 action 030 foreach port "3 4"
 action 040  cli command "interface GigabitEthernet1/0/$port"
 action 050  cli command "shutdown"
 action 060 end
event manager applet BORNES
 description Rallume une borne fermee par erreur
 event syslog pattern "Interface GigabitEthernet1/0/[34], changed state to administratively down"
 action 010 cli command "enable"
 action 020 cli command "configure terminal"
 action 030 regexp "GigabitEthernet1/0/[34]" "$_syslog_msg" port
 action 040 cli command "interface $port"
 action 050 cli command "no shutdown"
 action 060 syslog priority warnings msg "$port rallume"
event manager applet AUDIT
 description Trace la lecture de la configuration
 event cli pattern "^show " sync yes
 action 010 syslog msg "configuration lue par $_cli_username"
event manager applet COPIE
 description Garde la derniere configuration dans bootflash
 event syslog pattern "SYS-5-CONFIG_I"
 action 010 cli command "enable"
 action 020 cli command "show running-config | redirect flash:derniere.cfg"
 action 030 cli command "configure terminal"
 action 040 cli command "snmp-server location Club Nord, copie faite"
 action 050 cli command "end"`;
const RT4 = `event manager applet RELEVE
 description Releve et remise a zero, toutes les dix minutes
 event timer cron cron-entry "*/10 * * * *"
 action 010 cli command "enable"
 action 020 cli command "clear counters"
 action 030 cli command "show interfaces | append bootflash:releve.txt"
 action 040 syslog msg "releve ajoute"`;

// ---------------------------------------------------------------- missions 5 et 6 : scripts Python
const ETAT = `import json
import re
import cli

def voisins(commande):
    try:
        texte = cli.execute(commande)
    except Exception:
        return 0
    return len(re.findall(r'FULL/', texte))

fermees = []
for ligne in cli.execute('show ip interface brief').splitlines():
    if 'administratively down' in ligne:
        fermees.append(ligne.split()[0])
etat = {
    'equipement': re.search(r'hostname (\\S+)', cli.execute('show running-config')).group(1),
    'voisins': {'ipv4': voisins('show ip ospf neighbor'), 'ipv6': voisins('show ospfv3 neighbor')},
    'fermees': fermees,
}
with open('/bootflash/guest-share/etat.json', 'w') as f:
    json.dump(etat, f, indent=2)
print('etat.json ecrit')
`;
const GARD0 = `# Gardien du trunk des caisses
::cisco::eem::event_register_syslog pattern "Interface GigabitEthernet3, changed state to administratively down"
import eem
import time

time.sleep(25)
fd = eem.cli_open()
eem.cli_exec(fd, "configure terminal")
eem.cli_exec(fd, "interface GigabitEthernet3")
eem.cli_exec(fd, "no shutdown")
eem.cli_close(fd)
eem.action_syslog("GigabitEthernet3 rouverte", "4")
`;
const GARD1 = `::cisco::eem::event_register_syslog pattern "Interface GigabitEthernet3, changed state to administratively down" maxrun 60
import eem
import time

time.sleep(25)
fd = eem.cli_open()
eem.cli_exec(fd, "enable")
eem.cli_exec(fd, "configure terminal")
eem.cli_exec(fd, "interface GigabitEthernet3")
eem.cli_exec(fd, "no shutdown")
eem.cli_exec(fd, "end")
time.sleep(2)
etat = eem.cli_exec(fd, "show interfaces GigabitEthernet3")
eem.cli_close(fd)
if "GigabitEthernet3 is up" in etat:
    eem.action_syslog("GigabitEthernet3 rouverte", "4")
else:
    eem.action_syslog("GigabitEthernet3 toujours fermee", "3")
`;
// ---------------------------------------------------------------- mission 7
const RT7 = `event manager applet SURVEILLE
 description Rouvre Gi3 si elle est fermee
 event timer watchdog time 10
 action 010 cli command "enable"
 action 020 cli command "show interfaces GigabitEthernet3"
 action 030 regexp "administratively down" "$_cli_result"
 action 040 if $_regexp_result eq 1
 action 050  cli command "configure terminal"
 action 060  cli command "interface GigabitEthernet3"
 action 070  cli command "no shutdown"
 action 080  cli command "end"
 action 090 end
event manager applet SAUVE
 description Enregistre la configuration
 event timer watchdog time 10
 action 010 cli command "enable"
 action 020 cli command "write memory"
event manager applet TEMOIN
 description Etat du club dans bootflash
 event timer watchdog time 30
 action 010 cli command "enable"
 action 020 cli command "show clock | redirect bootflash:temoin.txt"
 action 030 cli command "show ip ospf neighbor | append bootflash:temoin.txt"
 action 040 cli command "show ospfv3 neighbor | append bootflash:temoin.txt"
 action 050 cli command "show interfaces description | append bootflash:temoin.txt"`;
const PY7 = `::cisco::eem::event_register_syslog pattern "Interface GigabitEthernet3, changed state to administratively down" maxrun 60
import json
import os
import time
import eem

MEMO = '/bootflash/guest-share/reprises.json'
passe = []
if os.path.exists(MEMO):
    with open(MEMO) as f:
        passe = json.load(f)
maintenant = time.time()
passe = [t for t in passe if maintenant - t < 600]
if len(passe) >= 3:
    eem.action_syslog("Gi3 fermee trop souvent, j'arrete de la rouvrir", "2")
else:
    passe.append(maintenant)
    with open(MEMO, 'w') as f:
        json.dump(passe, f)
    fd = eem.cli_open()
    for c in ["enable", "configure terminal", "interface GigabitEthernet3", "no shutdown", "end"]:
        eem.cli_exec(fd, c)
    eem.cli_close(fd)
    eem.action_syslog("Gi3 rouverte, reprise {} sur 3".format(len(passe)), "4")
`;
const hour = (A, M, d) => { const D = M.D[d], c = Object.assign({}, D.cnt); A.advance(M, 60 * MIN); return { cmd: D.cnt.cmd - c.cmd, wr: D.cnt.wr - c.wr }; };
const shutBy = (A, M, d, i) => A.run2(M, d, ['configure terminal', 'interface ' + i, 'shutdown', 'end']);

// ---------------------------------------------------------------- mission 8
const DATA8 = `---
club: cap
vlans:
${vl(12, 10, 'CAISSES')}${vl(12, 20, 'PUBLIC', 'pub').replace('"2001:db8:12:20::/64"', '2001:db8:12:20::')}${vl(12, 99, 'ADMIN')}`;
const TPL8 = TPL.replace(' permit ipv6 any any\n', '').replace("{% if secours is defined %}", '{% if secours %}');
const PY8 = `::cisco::eem::event_register_track 10 maxrun 180
import json
import time
import eem

info = eem.event_reqinfo()
ouvre = info['track_state'] == 'down'
fd = eem.cli_open()
eem.cli_exec(fd, "enable")
eem.cli_exec(fd, "configure terminal")
eem.cli_exec(fd, "interface GigabitEthernet2")
eem.cli_exec(fd, "no shutdown" if ouvre else "shutdown")
eem.cli_exec(fd, "end")
eem.cli_close(fd)
eem.action_syslog("secours 4G " + ("ouvert" if ouvre else "ferme"), "4")
with open('/bootflash/guest-share/secours.json', 'w') as f:
    json.dump({'secours': ouvre, 'heure': time.strftime('%H:%M:%S')}, f)
`;

const LABS = [
// ==================================================================== 1. panne : JSON, XML, YAML
{ id: 'cciauto-1', n: 1, title: 'Trois fichiers, une livraison', level: 'Intermédiaire', mins: 35, firstWindow: 't:ctrl', nodes: ['ctrl', 'srv-billet', 'rt-ligue', 'rt-cap', 'caisse-c1'],
  routers: { ctrl: {}, 'rt-cap': {} }, fs: FS1,
  init: L => { cfg(L, 'rt-cap', 'no ntp server 10.10.20.50\nno ntp server 2001:db8:10:20::50\ninterface Gi3.10\n no description\ninterface Gi3.99\n no description'); },
  brief: `<p>Sofiane est parti en congé hier soir. Avant de partir, il a « livré » le réseau du public au <b>club du Cap</b>. Ce matin, Léa appelle : « Les bornes du Cap n'ont aucun réseau. Et les caisses n'ont pas la bonne heure. Sofiane dit que son script marchait. »</p>
<p>Tout est dans <code>~/cciauto</code> sur <b>ctrl</b> : <code>livre.py</code> lit <code>ligue.json</code>, <code>ports.xml</code> et <code>cap.yml</code>, puis écrit <code>cap.cfg</code>.</p>
<ul><li>Fais fonctionner la chaîne : les fichiers de données et le script doivent être justes, pas contournés. La configuration livrée est celle que <code>livre.py</code> produit.</li>
<li>Dépose <code>cap.cfg</code> sur <b>rt-cap</b> (<code>scp -O</code>), puis copie-le dans la configuration active.</li>
<li>Résultat attendu : les bornes du VLAN <b>20</b> joignent le siège en IPv4 et en IPv6 ; chaque sous-interface porte la description de <code>ports.xml</code> ; rt-cap interroge les deux serveurs NTP de la Ligue.</li>
<li>Rien ne doit rester d'une livraison ratée. Enregistre la configuration.</li></ul>`,
  objectives: [
    { t: 'borne-c1 joint srv-billet en IPv4 et en IPv6', c: safe((L, A) => A.both(L, 'borne-c1', 'srv-billet')) },
    { t: 'rt-cap interroge les deux serveurs NTP de la Ligue, un par famille', c: safe(L => ['10.10.20.51', '2001:DB8:10:20::51'].every(h => L.D['rt-cap'].ntp.includes(h))) },
    { t: 'Les trois sous-interfaces portent leur description d\'origine', c: safe((L, A) => [['Gi3.10', 'Caisses de l\'entree & du bar'], ['Gi3.20', 'Bornes du public'], ['Gi3.99', 'Administration du club']].every(([i, t]) => A.intf(L, 'rt-cap', i).desc === t)) },
    { t: 'La chaîne rejouée de zéro redonne la même configuration, sans erreur', c: safe((L, A) => A.what(L, M => { const w = X.runCfg(M.D['rt-cap']); delete M.fs['cap.cfg']; const o = A.sh(M, 'cd ~/cciauto && python3 livre.py')[0]; return !/Error/.test(o) && !!M.fs['cap.cfg'] && /encapsulation dot1Q 20\n/.test(M.fs['cap.cfg']) && !X.feed(M, M.D['rt-cap'], M.fs['cap.cfg'], 'x').length && X.runCfg(M.D['rt-cap']) === w; })) },
    { t: 'Aucun reste : quatre VLAN au plus, tous ceux du club, et configuration enregistrée', c: safe((L, A) => { const d = L.D['rt-cap'], v = d.order.filter(n => n.includes('.')).map(n => d.ifs[n].dot1q).sort((a, b) => a - b); return v.join() === '10,20,99' && A.saved(L, 'rt-cap'); }) },
    { t: 'Les caisses et la caméra du Cap n\'ont rien perdu', c: safe((L, A) => all(A, L, ['caisse-c1', 'camera-c1'], ['srv-billet', 'ctrl'])) } ],
  hints: ['Lance <code>python3 livre.py</code> et lis la <b>dernière</b> ligne de la trace. Corrige, relance : chaque erreur en cachait une autre.', 'Un contrôleur par format va plus vite que le script : <code>python3 -m json.tool ligue.json</code>, <code>xmllint --noout ports.xml</code>, <code>yamllint cap.yml</code>. La ligne indiquée est celle où l\'analyseur s\'est perdu, pas toujours celle de la faute.', 'Le script passe, mais lis ce qu\'il a écrit : <code>cat cap.cfg</code>. Combien de descriptions ? Quel numéro porte le VLAN du public ? Une valeur peut être valide et fausse.', '<code>ports.xml</code> déclare un espace de noms : <code>findall(\'interface\')</code> n\'y trouve rien. Écris <code>\'{urn:ietf:params:xml:ns:yang:ietf-interfaces}interface\'</code>, et de même pour <code>name</code> et <code>description</code>. En YAML, <code>020</code> est de l\'octal, et une adresse IPv6 qui finit par <code>::</code> se protège par des guillemets.'],
  solOrder: ['ctrl', 'rt-cap'],
  solution: { ctrl: `python3 livre.py
python3 -m json.tool ligue.json
sed -i 's/20::51",/20::51"/' ligue.json
python3 livre.py
xmllint --noout ports.xml
sed -i 's/descripton/description/' ports.xml
python3 livre.py
yamllint cap.yml
sed -i 's/net6: 2001:db8:12:20::/net6: "2001:db8:12:20::"/' cap.yml
python3 livre.py
grep -n 'interface\\|description' cap.cfg
sed -i 's/id: 020/id: 20/' cap.yml
sed -i "s/findall('interface')/findall('{urn:ietf:params:xml:ns:yang:ietf-interfaces}interface')/" livre.py
sed -i "s/findtext('/findtext('{urn:ietf:params:xml:ns:yang:ietf-interfaces}/g" livre.py
python3 livre.py
cat cap.cfg
scp -O cap.cfg netops@rt-cap:bootflash:cap.cfg`, 'rt-cap': `enable
more bootflash:cap.cfg
copy bootflash:cap.cfg running-config

show archive config differences
show ip interface brief
show ipv6 interface brief
write memory` } },

// ==================================================================== 2. construction : Jinja
{ id: 'cciauto-2', n: 2, title: 'Un gabarit pour vingt clubs', level: 'Intermédiaire', mins: 45, firstWindow: 't:ctrl',
  routers: { ctrl: {}, 'rt-nord': {}, 'rt-cap': {} }, dirs: ['clubs'], fs: { 'rend.py': REND, 'commun.yml': COMMUN, 'clubs/nord.yml': CLUB.nord, 'clubs/cap.yml': CLUB.cap, 'clubs/ouest.yml': CLUB.ouest },
  init: L => { for (const [d, v] of [['rt-nord', [10, 20, 99]], ['rt-cap', [10, 99]]]) cfg(L, d, v.map(x => 'no interface Gi3.' + x).join('\n') + '\nno ntp server 10.10.20.50\nno ntp server 2001:db8:10:20::50\nno logging host 10.10.20.50'); cfg(L, 'rt-nord', 'interface Gi2\n no description\n no ip address\n no ipv6 address\n no ip ospf 1 area 0\n no ip ospf cost\n no ospfv3 cost\n shutdown'); L.D['rt-nord'].ifs.GigabitEthernet2.o6 = null; },
  brief: `<p>« Vingt clubs, un seul texte. » Karim ne veut plus voir de configuration tapée à la main. <b>rt-nord</b> et <b>rt-cap</b> sortent du carton : la fibre et OSPF marchent, le réseau du club n'existe pas encore.</p>
<p>Sur <b>ctrl</b>, écris le template <code>club.j2</code>. Les données sont prêtes (<code>commun.yml</code>, <code>clubs/*.yml</code>), ainsi que <code>rend.py</code>, à ne pas modifier.</p>
<ul><li>Une sous-interface <code>GigabitEthernet3.&lt;id&gt;</code> par VLAN : description, dot1Q, IPv4 en /24, IPv6 <b>si la donnée existe</b>, OSPF et OSPFv3 (processus 1, aire 0).</li>
<li>Un VLAN <code>public</code> ne joint <b>aucun autre VLAN du club</b>, ni en IPv4 ni en IPv6. Il joint le reste.</li>
<li>Si le club a un <code>secours</code> : GigabitEthernet2 avec ses deux adresses (IPv4 en /30), OSPF et OSPFv3 au coût <b>100</b>, et <b>fermée</b>.</li>
<li>Serveurs NTP et journaux de <code>commun.yml</code>, dans les deux familles.</li>
<li>Aucune donnée d'un club dans le template. Le club <b>Ouest</b> ouvre en mars : son rendu doit déjà être bon.</li>
<li>Livre rt-nord et rt-cap, puis enregistre. Aucune route statique.</li></ul>`,
  objectives: [
    { t: 'Club Nord : les caisses et la caméra joignent le siège en IPv4 et en IPv6', c: safe((L, A) => all(A, L, ['caisse-n1', 'camera-n1'], ['srv-billet', 'ctrl'])) }, { t: 'Club du Cap : les caisses et la caméra joignent le siège en IPv4 et en IPv6', c: safe((L, A) => all(A, L, ['caisse-c1', 'camera-c1'], ['srv-billet', 'ctrl'])) },
    { t: 'Les bornes du Nord joignent le siège, mais ni les caisses ni la caméra, dans aucune famille', c: safe((L, A) => A.both(L, 'borne-n1', 'srv-billet') && none(A, L, 'borne-n1', ['caisse-n1', 'camera-n1'])) },
    { t: 'Le secours du Nord est prêt et fermé ; ouvert, il prend le relais dans les deux familles', c: safe((L, A) => { const i = A.intf(L, 'rt-nord', 'Gi2'); return i.shut && A.what(L, M => { A.run2(M, 'rt-nord', ['configure terminal', 'interface Gi2', 'no shutdown', 'end']); A.advance(M, 15000); if (A.trip(M, 'caisse-n1', 'srv-billet', { f: 4 }).ok && i.cost4 !== 100) return false; A.setCut(M, FIB, true); A.advance(M, MIN); return A.both(M, 'caisse-n1', 'srv-billet'); }); }) },
    { t: 'NTP et journaux : deux serveurs par service sur chaque routeur, un par famille', c: safe(L => ['rt-nord', 'rt-cap'].every(n => ['ntp', 'logh'].every(k => ['10.10.20.50', '2001:DB8:10:20::50'].every(h => L.D[n][k].includes(h))))) },
    { t: 'Le même template rend un club jamais vu : bons VLAN, IPv6 seulement où il est prévu, public isolé', c: safe((L, A) => { const mk = (t, nv) => { const r = A.jinja(null, L.fs['club.j2'], new Map([...X.yparse(COMMUN), ...X.yparse(t)]), { strict: 1, trim: 1, lstrip: 1, fs: L.fs }); if (r.err) return null; const e = X.parseCfg('rt-cap', X.mkDev('rt-cap', { ifs: { Gi1: {}, Gi2: { shut: true }, Gi3: {} } }), r.out); return e.er.length ? null : e.e; }; const e = mk(TEST), o = mk(CLUB.ouest); if (!e || !o) return false; const i = e.ifs, p = i['GigabitEthernet3.32'], c = i['GigabitEthernet3.33'], w = o.ifs['GigabitEthernet3.50']; const deny = (l, t) => { const x = (l || []).find(q => q.d === 'any' || X.inNet(t, q.d.split('/')[0], +q.d.split('/')[1])); return !!x && x.act === 'deny'; }; return i['GigabitEthernet3.31'].dot1q === 31 && p.dot1q === 32 && c.ip === '10.77.33.1' && !c.ip6.length && !c.o6 && w && !w.ip6.length && i['GigabitEthernet3.31'].ip6.length === 1 && p.acl && p.acl6 && deny(e.acls[p.acl], '10.77.31.5') && deny(e.acls[p.acl], '10.77.33.5') && deny(e.acls6[p.acl6], '2001:db8:77:31::5') && !deny(e.acls[p.acl], '10.10.20.60') && !deny(e.acls6[p.acl6], '2001:db8:10:20::60') && i.GigabitEthernet2.ip === '10.72.7.2' && i.GigabitEthernet2.shut && !o.ifs.GigabitEthernet2.ip; }) },
    { t: 'Rejouer les livraisons ne change rien, et les deux configurations sont enregistrées', c: safe((L, A) => ['nord', 'cap'].every(c => A.what(L, M => { const d = M.D['rt-' + c], w = X.runCfg(d), r = A.jinja(null, M.fs['club.j2'], new Map([...X.yparse(COMMUN), ...X.yparse(CLUB[c])]), { strict: 1, trim: 1, lstrip: 1, fs: M.fs }); return !r.err && !X.feed(M, d, r.out, 'x').length && X.runCfg(d) === w; })) && A.saved(L, 'rt-nord', 'rt-cap')) },
    { t: 'Rien d\'autre n\'a bougé : fibre et voisins OSPF des deux clubs, aucune route statique', c: safe((L, A) => ['rt-nord', 'rt-cap'].every(d => [4, 6].every(f => A.nbrs(L, d, f).includes('rt-ligue')) && !L.D[d].routes.length && !L.D[d].routes6.length)) } ],
  hints: ['Commence petit : une boucle, une seule sous-interface, puis <code>python3 rend.py club.j2 commun.yml clubs/cap.yml</code>. Lis le rendu avant d\'ajouter la ligne suivante.', 'Trois choses sont facultatives dans les données : <code>v.ip6</code>, <code>v.public</code> et <code>secours</code>. <code>rend.py</code> refuse une variable absente : teste-la avec <code>is defined</code> <b>avant</b> de t\'en servir.', 'Isoler le public demande une boucle dans la liste d\'accès : un <code>deny</code> par VLAN qui n\'est pas public, puis un <code>permit … any any</code> final. Une liste IPv4 et une liste IPv6 : <code>ip access-group … in</code> et <code>ipv6 traffic-filter … in</code>.', 'L\'ordre compte dans une sous-interface : <code>encapsulation dot1Q</code> avant les adresses. En IPv6, le serveur de journaux s\'écrit <code>logging host ipv6 …</code> : <code>{{ \'ipv6 \' if \':\' in h else \'\' }}</code>. Livraison : <code>scp -O nord.cfg netops@rt-nord:bootflash:nord.cfg</code>, puis <code>copy bootflash:nord.cfg running-config</code>.'],
  solOrder: ['ctrl', 'rt-nord', 'rt-cap'],
  solution: { ctrl: `cat clubs/nord.yml clubs/ouest.yml
${heredoc('club.j2', TPL)}
python3 rend.py club.j2 commun.yml clubs/ouest.yml
python3 rend.py club.j2 commun.yml clubs/nord.yml > nord.cfg
python3 rend.py club.j2 commun.yml clubs/cap.yml > cap.cfg
grep -c interface nord.cfg cap.cfg
scp -O nord.cfg netops@rt-nord:bootflash:nord.cfg
scp -O cap.cfg netops@rt-cap:bootflash:cap.cfg`, 'rt-nord': `enable
copy bootflash:nord.cfg running-config

show ip interface brief
show ipv6 interface brief
show access-lists
write memory`, 'rt-cap': `enable
copy bootflash:cap.cfg running-config

show ospfv3 neighbor
show ipv6 route ospf
write memory` } },

// ==================================================================== 3. construction : EEM
{ id: 'cciauto-3', n: 3, title: 'La 4G au compteur', level: 'Avancé', mins: 40, firstWindow: 't:rt-nord',
  routers: { 'rt-nord': {}, 'rt-ligue': {} },
  init: L => { cfg(L, 'rt-nord', SLA + '\naaa new-model\naaa authorization commands 15 default group tacacs+ local'); },
  brief: `<p>L'abonnement 4G du club Nord est <b>facturé à l'heure ouverte</b>. Karim a reçu la première facture : l'interface était restée allumée tout le mois. « Elle doit s'ouvrir quand la fibre tombe, et se fermer quand elle revient. Toute seule. »</p>
<p>Sur <b>rt-nord</b>, avec <b>EEM en applets</b> (pas de Python) :</p>
<ul><li>Au repos, <code>GigabitEthernet2</code> (4G) est fermée. OSPF y est déjà réglé.</li>
<li>Fibre morte, y compris quand l'interface reste <code>up</code> : les caisses joignent de nouveau le siège en <b>moins de 60 secondes</b>, en IPv4 et en IPv6.</li>
<li>Fibre revenue : la 4G se ferme entre <b>1 et 3 minutes</b> après, sans coupure. Si la fibre clignote, la 4G ne clignote pas avec elle.</li>
<li>À chaque ouverture, <code>show ip ospf neighbor</code> et <code>show ospfv3 neighbor</code> s'ajoutent à <code>bootflash:4g.txt</code>.</li>
<li>Ouverture et fermeture laissent un message syslog de priorité <b>4</b>.</li>
<li>Interdits : route statique, toucher à rt-ligue, écrire en NVRAM depuis un applet.</li></ul>
<p>L'objet suivi <b>10</b> sonde déjà l'autre bout de la fibre. AAA autorise chaque commande sur ce routeur. Enregistre à la fin.</p>`,
  objectives: [
    { t: 'Fibre coupée en silence : les caisses joignent le siège en moins de 60 s, dans les deux familles', c: safe((L, A) => A.what(L, M => { A.setCut(M, FIB, true); A.advance(M, 59000); return A.both(M, 'caisse-n1', 'srv-billet') && A.ifUp(M, 'rt-nord', 'Gi2'); })) },
    { t: 'Interface de la fibre débranchée : même résultat', c: safe((L, A) => A.what(L, M => { A.setPhys(M, 'rt-nord', 'GigabitEthernet1', false); A.advance(M, 59000); return A.both(M, 'caisse-n1', 'srv-billet'); })) },
    { t: 'Fibre revenue : la 4G reste ouverte au moins 1 minute, puis se ferme avant 3 minutes, sans couper les caisses', c: safe((L, A) => A.what(L, M => { A.setCut(M, FIB, true); A.advance(M, 90000); if (!A.ifUp(M, 'rt-nord', 'Gi2')) return false; A.setCut(M, FIB, false); let ok = true; const t = until(A, M, () => { ok = ok && A.both(M, 'caisse-n1', 'srv-billet'); return !A.ifUp(M, 'rt-nord', 'Gi2'); }, 200000, 2000); A.advance(M, 2000); return t >= 58000 && t <= 186000 && ok && A.both(M, 'caisse-n1', 'srv-billet'); })) },
    { t: 'La fibre clignote pendant 6 minutes : la 4G change d\'état deux fois au plus', c: safe((L, A) => A.what(L, M => { let n = 0, was = A.ifUp(M, 'rt-nord', 'Gi2'); for (let k = 0; k < 18; k++) { A.setCut(M, FIB, k % 2 === 0); for (let j = 0; j < 5; j++) { A.advance(M, 4000); const u = A.ifUp(M, 'rt-nord', 'Gi2'); if (u !== was) n++; was = u; } } return n >= 1 && n <= 2; })) },
    { t: 'Chaque ouverture ajoute les voisins des deux familles à bootflash:4g.txt', c: safe((L, A) => A.what(L, M => { const d = M.D['rt-nord'], n = () => (d.files['4g.txt'] || '').split('Neighbor ID').length - 1; const a = n(); A.setCut(M, FIB, true); A.advance(M, 59000); const b = n(); A.setCut(M, FIB, false); A.advance(M, 200000); A.setCut(M, FIB, true); A.advance(M, 59000); return b >= a + 2 && n() >= b + 2 && /OSPFv3/.test(d.files['4g.txt']); })) },
    { t: 'Ouverture et fermeture journalisées en priorité 4 ; aucune écriture en NVRAM par un applet', c: safe((L, A) => A.what(L, M => { const d = M.D['rt-nord'], w = d.cnt.wr, k = seen(d, /HA_EM-4-LOG/); A.setCut(M, FIB, true); A.advance(M, 59000); const a = seen(d, /HA_EM-4-LOG/); A.setCut(M, FIB, false); A.advance(M, 200000); return a > k && seen(d, /HA_EM-4-LOG/) > a && d.cnt.wr === w; })) },
    { t: 'Configuration enregistrée, applets compris, sans route statique ni changement sur rt-ligue', c: safe((L, A) => A.saved(L, 'rt-nord') && A.pol(L, 'rt-nord').length > 0 && !A.pol(L, 'rt-nord', p => p.type === 'script').length && !L.D['rt-nord'].routes.length && !L.D['rt-nord'].routes6.length && !A.ev(L, 'cli', e => e.d === 'rt-ligue' && e.ok && /^configure/.test(e.c))) },
    { t: 'Au repos : 4G fermée, caisses servies par la fibre', c: safe((L, A) => A.intf(L, 'rt-nord', 'Gi2').shut && A.both(L, 'caisse-n1', 'srv-billet')) } ],
  hints: ['Quel événement voit une fibre morte alors que l\'interface reste <code>up</code> ? Pas un message <code>LINK</code>. Regarde <code>show track 10</code> et <code>show ip sla statistics</code>.', 'Deux applets : un sur <code>event track 10 state down</code>, un sur <code>event track 10 state up</code>. Et la patience ? Elle peut vivre dans l\'objet suivi lui-même : <code>delay down … up …</code>.', 'Avec AAA, les commandes de l\'applet sont refusées sans un mot d\'explication : <code>authorization bypass</code>. Contrôle avec <code>debug event manager action cli</code>.', 'Les voisins ne remontent pas à l\'instant où l\'interface s\'ouvre. Écris l\'état après un <code>wait</code>, et pense à la durée totale : au-delà de 20 secondes, il faut <code>maxrun</code>. <code>show … | append bootflash:4g.txt</code> ajoute, <code>| redirect</code> écrase.'],
  solOrder: ['rt-nord'],
  solution: { 'rt-nord': `enable
show track 10
show running-config | section track
configure terminal
track 10
delay down 5 up 90
exit
event manager applet SECOURS-OUVRE authorization bypass
event track 10 state down maxrun 60
action 010 cli command "enable"
action 020 cli command "configure terminal"
action 030 cli command "interface GigabitEthernet2"
action 040 cli command "no shutdown"
action 050 cli command "end"
action 060 syslog priority warnings msg "fibre perdue, 4G ouverte"
action 070 wait 12
action 080 cli command "show ip ospf neighbor | append bootflash:4g.txt"
action 090 cli command "show ospfv3 neighbor | append bootflash:4g.txt"
exit
event manager applet SECOURS-FERME authorization bypass
event track 10 state up
action 010 cli command "enable"
action 020 cli command "configure terminal"
action 030 cli command "interface GigabitEthernet2"
action 040 cli command "shutdown"
action 050 cli command "end"
action 060 syslog priority warnings msg "fibre stable, 4G fermee"
end
show event manager policy registered
write memory` } },

// ==================================================================== 4. panne : EEM
{ id: 'cciauto-4', n: 4, title: 'Le gardien qui aggrave', level: 'Avancé', mins: 40, firstWindow: 't:sw-nord', nodes: ['ctrl', 'rt-ligue', 'rt-nord', 'sw-nord', 'caisse-n1', 'borne-n1'],
  routers: { 'sw-nord': {}, 'rt-nord': {} },
  init: L => { const d = L.D['sw-nord']; X.addIf(d, 'GigabitEthernet1/0/6', { desc: 'libre', phys: true, shut: true, vlan: 20, mode: 'access' }); X.addIf(d, 'GigabitEthernet1/0/7', { desc: 'libre', phys: true, shut: true, vlan: 20, mode: 'access' }); cfg(L, 'sw-nord', SW4); cfg(L, 'rt-nord', RT4); L.D['rt-nord'].ifs['GigabitEthernet3.10'].err = 3; L.D['rt-nord'].ifs.GigabitEthernet1.err = 41; d.eem.ap['PORT-LIBRE'].evs[0].next = 4000; },
  brief: `<p>Hugo appelle du club Nord. « Les <b>bornes clignotent</b>. Le journal du switch défile sans s'arrêter. Et quand je tape une commande pour regarder, elle ne me répond <b>rien</b>. »</p>
<p>Le mois dernier, un prestataire a posé quatre applets sur <b>sw-nord</b> et un sur <b>rt-nord</b>. Chacun a une bonne raison d'exister. Voici sa note :</p>
<ul><li><b>PORT-LIBRE</b> : garder fermés les ports libres, <code>Gi1/0/6</code> et <code>Gi1/0/7</code>, même si quelqu'un les ouvre (délai : une minute).</li>
<li><b>BORNES</b> : rallumer <code>Gi1/0/3</code> ou <code>Gi1/0/4</code> quand on les ferme par erreur.</li>
<li><b>AUDIT</b> : laisser une trace quand quelqu'un lit la configuration active. La commande doit s'exécuter.</li>
<li><b>COPIE</b> : après chaque changement fait par <b>quelqu'un</b>, garder la configuration dans <code>flash:derniere.cfg</code>. Une fois par changement.</li>
<li><b>RELEVE</b> (rt-nord) : toutes les dix minutes, ajouter les compteurs d'interfaces à <code>bootflash:releve.txt</code>, <b>puis</b> les remettre à zéro.</li></ul>
<p>Rends à chaque applet son rôle. N'en supprime aucun. Enregistre les deux équipements.</p>`,
  objectives: [
    { t: 'Pendant 5 minutes, les ports des bornes ne changent plus d\'état', c: safe((L, A) => A.what(L, M => { A.advance(M, 5000); return A.ifUp(M, 'sw-nord', 'Gi1/0/3') && A.ifUp(M, 'sw-nord', 'Gi1/0/4') && flips(A, M, 'sw-nord', 'Gi1/0/3', 5 * MIN) + flips(A, M, 'sw-nord', 'Gi1/0/4', MIN) === 0; })) },
    { t: 'Un port libre qu\'on ouvre est refermé en moins d\'une minute', c: safe((L, A) => A.what(L, M => { A.run2(M, 'sw-nord', ['configure terminal', 'interface Gi1/0/6', 'no shutdown', 'interface Gi1/0/7', 'no shutdown', 'end']); const o = A.ifUp(M, 'sw-nord', 'Gi1/0/6'); A.advance(M, MIN); return o && !A.ifUp(M, 'sw-nord', 'Gi1/0/6') && !A.ifUp(M, 'sw-nord', 'Gi1/0/7'); })) },
    { t: 'Une borne fermée par erreur se rallume en moins de 10 secondes, et toutes les commandes show répondent', c: safe((L, A) => A.what(L, M => { shutBy(A, M, 'sw-nord', 'Gi1/0/4'); A.advance(M, 10000); return A.ifUp(M, 'sw-nord', 'Gi1/0/4') && /Vlan99/.test(A.run2(M, 'sw-nord', ['show ip interface brief'])[0]) && /CAISSES/.test(A.run2(M, 'sw-nord', ['show vlan brief'])[0]); })) },
    { t: 'Lire la configuration active marche et laisse une trace ; lire autre chose n\'en laisse pas', c: safe((L, A) => A.what(L, M => { const d = M.D['sw-nord'], n = () => seen(d, /HA_EM-\d-LOG: AUDIT/), a = n(), o = A.run2(M, 'sw-nord', ['show running-config'])[0]; A.advance(M, 2000); const b = n(); A.run2(M, 'sw-nord', ['show ip interface brief', 'show clock']); A.advance(M, 2000); return /hostname sw-nord/.test(o) && b === a + 1 && n() === b; })) },
    { t: 'Un changement par un humain : une seule copie, à jour ; aucune copie pour les changements faits par un applet', c: safe((L, A) => A.what(L, M => { const d = M.D['sw-nord'], f = 'derniere.cfg', still = ms => { d.files[f] = 'TEMOIN'; A.advance(M, ms); return d.files[f] === 'TEMOIN'; }; A.advance(M, 5000); if (!still(80000)) return false; A.run2(M, 'sw-nord', ['configure terminal', 'vlan 77', 'name ESSAI', 'end']); A.advance(M, 10000); return /name ESSAI/.test(d.files[f] || '') && still(70000); })) },
    { t: 'RELEVE : après dix minutes, les compteurs sont écrits, puis à zéro', c: safe((L, A) => A.what(L, M => { const d = M.D['rt-nord']; d.files['releve.txt'] = ''; d.ifs.GigabitEthernet1.err = 57; A.advance(M, 11 * MIN); return /57 input errors/.test(d.files['releve.txt']) && d.ifs.GigabitEthernet1.err === 0 && d.eem.hist.filter(h => h.n === 'RELEVE').slice(-1)[0].st === 'success'; })) },
    { t: 'Les cinq applets existent toujours et les deux configurations sont enregistrées', c: safe((L, A) => ['PORT-LIBRE', 'BORNES', 'AUDIT', 'COPIE'].every(n => A.eem(L, 'sw-nord', n)) && !!A.eem(L, 'rt-nord', 'RELEVE') && A.saved(L, 'sw-nord', 'rt-nord') && !!A.ev(L, 'eemreg')) },
    { t: 'Les caisses n\'ont rien vu passer', c: safe((L, A) => all(A, L, ['caisse-n1', 'caisse-n2'], 'srv-billet')) } ],
  hints: ['Tu ne peux rien lire ? Une commande <code>show</code> muette n\'est pas une panne d\'affichage : quelqu\'un l\'attrape avant toi. En mode configuration, <code>do show …</code> subit le même sort. Mais <code>more system:running-config</code> n\'est pas un <code>show</code>.', 'Deux applets se battent pour les mêmes ports. Lequel a tort ? Compare ses actions à la note du prestataire.', 'Cherche qui réveille <b>COPIE</b>. Quel message produit une session de configuration, même ouverte par un applet ? Compare, dans le journal, la fin du message quand c\'est toi et quand c\'est EEM : après <code>by</code>, un nom, ou rien. Et COPIE a-t-il vraiment besoin d\'entrer en configuration ?', '<b>RELEVE</b> finit en <code>abort</code> dans <code>show event manager history events</code>. Tape sa deuxième commande à la main : IOS XE te pose une question. Un applet y répond avec <code>pattern "confirm"</code> et une action de plus. Vérifie aussi l\'ordre demandé.'],
  solOrder: ['sw-nord', 'rt-nord'],
  solution: { 'sw-nord': `enable
more system:running-config
configure terminal
event manager applet AUDIT
event cli pattern "^show running-config" sync no skip no
exit
event manager applet PORT-LIBRE
action 030 foreach port "6 7"
exit
event manager applet COPIE
event syslog pattern "CONFIG_I: Configured from console by [a-z]"
no action 030
no action 040
no action 050
exit
snmp-server location Club Nord
end
show event manager policy registered
show interfaces status
show event manager history events
show logging | include HA_EM
configure terminal
interface GigabitEthernet1/0/3
no shutdown
interface GigabitEthernet1/0/4
no shutdown
end
write memory`, 'rt-nord': `enable
show event manager history events
clear counters

configure terminal
event manager applet RELEVE
action 020 cli command "show interfaces | append bootflash:releve.txt"
action 030 cli command "clear counters" pattern "confirm"
action 035 cli command "y"
end
show event manager policy registered
write memory` } },

// ==================================================================== 5. construction : Guest Shell et module cli
{ id: 'cciauto-5', n: 5, title: 'Un Linux dans la baie', level: 'Avancé', mins: 45, firstWindow: 't:rt-nord',
  routers: { 'rt-nord': {}, ctrl: {} }, fs: { 'attendu.json': '{\n  "equipement": "rt-nord",\n  "voisins": {\n    "ipv4": 1,\n    "ipv6": 1\n  },\n  "fermees": [\n    "GigabitEthernet2"\n  ]\n}\n' },
  brief: `<p>« Quand le Nord est coupé du siège, je veux savoir ce qu'il a vécu. Pas ce que nous avons supposé. » Karim veut une boîte noire <b>dans</b> le routeur, écrite par lui-même, lisible par une machine.</p>
<p>Sur <b>rt-nord</b> :</p>
<ul><li>Active Guest Shell. Réseau du conteneur : <code>VirtualPortGroup0</code> en 10.11.35.1/30, conteneur en 10.11.35.2. Il joint <b>ctrl</b>, et ctrl le joint : sans NAT, sans route statique.</li>
<li>Un script Python du conteneur écrit <code>bootflash:guest-share/etat.json</code>, au format exact de <code>~/cciauto/attendu.json</code> sur ctrl : le nom de l'équipement, le nombre de voisins OSPF <b>établis</b> par famille (des nombres), la liste des interfaces <b>fermées par configuration</b>.</li>
<li>Le fichier est rafraîchi <b>toutes les 5 minutes</b>, sans personne, y compris quand le siège est injoignable.</li>
<li>Le script reste sur le routeur après un <code>guestshell destroy</code>.</li>
<li>Enregistre.</li></ul>
<p>Le démarrage d'IOx prend une à deux minutes sur un vrai équipement. Ici, quelques secondes.</p>`,
  objectives: [
    { t: 'Guest Shell tourne et joint ctrl', c: safe((L, A) => A.gs(L, 'rt-nord') && A.gsReach(L, 'rt-nord', '10.10.20.30')) }, { t: 'Le siège connaît le réseau du conteneur par OSPF, sans route statique', c: safe((L, A) => A.rib(L, 'rt-ligue').some(r => r.p === '10.11.35.0/30' && r.t === 'O') && Object.values(L.D).every(d => !d.routes.length || d.name === 'sw-nord')) },
    { t: 'etat.json est un JSON valide, au format demandé, et dit vrai', c: safe((L, A) => good(L, A, L)) },
    { t: 'Fibre perdue : en moins de 6 minutes, le fichier annonce 0 voisin dans chaque famille', c: safe((L, A) => A.what(L, M => { A.setCut(M, FIB, true); A.advance(M, 7 * MIN); const j = A.json(M, A.text(M, 'rt-nord', 'guest-share/etat.json')); return j.voisins.ipv4 === 0 && j.voisins.ipv6 === 0; })) },
    { t: 'Une famille sur deux, une interface fermée de plus : le fichier suit', c: safe((L, A) => A.what(L, M => { A.run2(M, 'rt-nord', ['configure terminal', 'interface GigabitEthernet1', 'no ospfv3 1 ipv6 area 0', 'interface GigabitEthernet3.20', 'shutdown', 'end']); A.advance(M, 6 * MIN); const j = A.json(M, A.text(M, 'rt-nord', 'guest-share/etat.json')); return j.voisins.ipv4 === 1 && j.voisins.ipv6 === 0 && j.fermees.slice().sort().join() === 'GigabitEthernet2,GigabitEthernet3.20'; })) },
    { t: 'Le script survit à un guestshell destroy, et la configuration est enregistrée', c: safe((L, A) => A.saved(L, 'rt-nord') && A.what(L, M => { A.run2(M, 'rt-nord', ['guestshell destroy', 'guestshell enable']); delete M.D['rt-nord'].files['guest-share/etat.json']; A.advance(M, 7 * MIN); return good(M, A, M); })) },
    { t: 'Les caisses du Nord travaillent toujours', c: safe((L, A) => all(A, L, 'caisse-n1', 'srv-billet')) } ],
  hints: ['Trois étages, dans cet ordre : <code>iox</code>, le réseau du conteneur (<code>app-hosting appid guestshell</code>), puis <code>guestshell enable</code>. Chaque étage se vérifie : <code>show iox-service</code>, <code>show app-hosting list</code>.', 'Le conteneur sort, mais personne ne sait lui répondre ? Le siège doit apprendre 10.11.35.0/30. OSPF tourne déjà sur ce routeur : il lui manque une interface.', 'Mets le script dans <code>bootflash:guest-share/</code>, visible du conteneur sous <code>/bootflash/guest-share/</code>. <code>/home/guestshell</code> disparaît avec le conteneur. Mets-le au point avec <code>guestshell run python3 /bootflash/guest-share/etat.py</code>.', '<code>cli.execute(\'show ip ospf neighbor\')</code> rend du texte : compte les lignes <code>FULL/</code>. Sans voisin, il est vide : 0, pas une erreur. Le rythme vient d\'un applet : <code>event timer watchdog time 300</code>, avec <code>enable</code>, puis <code>guestshell run python3 …</code>.'],
  solOrder: ['ctrl', 'rt-nord'],
  solution: { ctrl: `cat attendu.json
${heredoc('etat.py', ETAT)}
scp -O etat.py netops@rt-nord:bootflash:guest-share/etat.py`, 'rt-nord': `enable
configure terminal
iox
interface VirtualPortGroup0
description Reseau du conteneur
ip address 10.11.35.1 255.255.255.252
ip ospf 1 area 0
exit
app-hosting appid guestshell
app-vnic gateway0 virtualportgroup 0 guest-interface 0
guest-ipaddress 10.11.35.2 netmask 255.255.255.252
exit
app-default-gateway 10.11.35.1 guest-interface 0
name-server0 10.10.20.50
end
show iox-service
show running-config | section app-hosting
ping 10.10.20.30
show iox-service
guestshell enable
show app-hosting list
guestshell run ping 10.10.20.30
guestshell run python3 /bootflash/guest-share/etat.py
more bootflash:guest-share/etat.json
configure terminal
event manager applet BOITE-NOIRE
event timer watchdog time 300 maxrun 60
action 010 cli command "enable"
action 020 cli command "guestshell run python3 /bootflash/guest-share/etat.py"
end
show event manager policy registered
write memory` } },

// ==================================================================== 6. panne : politique EEM en Python
{ id: 'cciauto-6', n: 6, title: 'La politique qui se tait', level: 'Avancé', mins: 40, firstWindow: 't:rt-cap', nodes: ['ctrl', 'srv-billet', 'rt-ligue', 'rt-cap', 'caisse-c1'],
  routers: { 'rt-cap': {}, ctrl: {} }, fs: { 'gardien.py': GARD0 },
  init: L => { const d = L.D['rt-cap']; cfg(L, 'rt-cap', GSN.replace(/10\.11/g, '10.12') + '\nevent manager directory user policy bootflash:politiques\nevent manager applet ARRIVEE\n event syslog pattern "OSPF-5-ADJCHG.*FULL, Loading Done"\n action 010 syslog msg "voisin de retour"'); d.gs.st = 'dep'; d.files['guest-share/gardien.py'] = GARD0; },
  brief: `<p>Samedi, le gardien du stade du Cap a « redémarré le port des caisses ». Il l'a fermé, puis il est parti déjeuner. Le routeur devait le rouvrir seul : Sofiane avait écrit une politique Python, <code>gardien.py</code>. Elle n'a rien fait. <b>Quarante minutes sans caisses</b>, en plein match.</p>
<p>« Je l'ai testée, assure Sofiane. Enfin, je l'ai copiée. »</p>
<ul><li><code>gardien.py</code> doit être <b>enregistrée comme politique EEM en Python</b> sur <b>rt-cap</b>. Pas d'applet à la place.</li>
<li>Quand <code>GigabitEthernet3</code> est fermée par configuration, le script attend <b>25 secondes</b> (le temps d'une vraie intervention), puis la rouvre. Les caisses doivent revenir <b>en moins de 45 secondes</b>.</li>
<li>Son message de priorité 4 ne doit apparaître que si l'interface est <b>vraiment</b> rouverte.</li>
<li>Le fichier vit dans <code>bootflash:guest-share/</code>, seul dossier partagé avec le conteneur.</li>
<li>L'applet <b>ARRIVEE</b> n'a rien fait de mal : n'y touche pas. Enregistre.</li></ul>`,
  objectives: [
    { t: 'gardien.py est enregistrée comme politique Python, et Guest Shell tourne', c: safe((L, A) => A.pol(L, 'rt-cap', p => p.type === 'script').includes('gardien.py') && A.gs(L, 'rt-cap')) },
    { t: 'Trunk des caisses fermé : rouvert en moins de 45 secondes, et les caisses servies dans les deux familles', c: safe((L, A) => A.what(L, M => { shutBy(A, M, 'rt-cap', 'GigabitEthernet3'); const t = until(A, M, () => A.ifUp(M, 'rt-cap', 'Gi3'), 60000); return t >= 20000 && t <= 45000 && A.both(M, 'caisse-c1', 'srv-billet'); })) },
    { t: 'Une réouverture, un message de priorité 4, et la politique se termine sans erreur', c: safe((L, A) => A.what(L, M => { const d = M.D['rt-cap'], n = () => seen(d, /HA_EM-4-LOG: gardien\.py/), a = n(); shutBy(A, M, 'rt-cap', 'GigabitEthernet3'); A.advance(M, 2 * MIN); const h = d.eem.hist.filter(x => x.n === 'gardien.py'); return n() === a + 1 && A.ifUp(M, 'rt-cap', 'Gi3') && h.length && h[h.length - 1].st === 'success'; })) },
    { t: 'Si la réouverture échoue, le message de réussite n\'apparaît pas', c: safe((L, A) => A.pol(L, 'rt-cap', p => p.type === 'script').length > 0 && A.what(L, M => { const d = M.D['rt-cap']; const n = () => seen(d, /HA_EM-4-LOG: gardien\.py/), a = n(); shutBy(A, M, 'rt-cap', 'GigabitEthernet3'); d.aaa = d.aaaCmd = true; for (const p of Object.values(d.eem.ap)) p.byp = false; d.eem.user = ''; A.advance(M, 2 * MIN); return (A.ifUp(M, 'rt-cap', 'Gi3') || n() === a) && d.eem.hist.some(x => x.n === 'gardien.py'); })) },
    { t: 'Deux incidents à dix minutes d\'écart : deux réparations', c: safe((L, A) => A.what(L, M => { for (let k = 0; k < 2; k++) { shutBy(A, M, 'rt-cap', 'GigabitEthernet3'); A.advance(M, MIN); if (!A.ifUp(M, 'rt-cap', 'Gi3')) return false; A.advance(M, 10 * MIN); } return true; })) },
    { t: 'Le conteneur joint ctrl, la configuration est enregistrée, politique comprise', c: safe((L, A) => A.gsReach(L, 'rt-cap', '10.10.20.30') && A.saved(L, 'rt-cap') && A.pol(L, 'rt-cap', p => p.type === 'script').length > 0) },
    { t: 'ARRIVEE est intacte et le Cap joint toujours le siège', c: safe((L, A) => !!A.eem(L, 'rt-cap', 'ARRIVEE') && A.eem(L, 'rt-cap', 'ARRIVEE').act.length === 1 && [4, 6].every(f => A.nbrs(L, 'rt-cap', f).includes('rt-ligue'))) } ],
  hints: ['Une politique absente de <code>show event manager policy registered</code> ne se déclenchera jamais. Commence par l\'enregistrer. Le même message d\'échec a <b>plusieurs</b> causes possibles : élimine-les une par une.', 'Trois conditions pour enregistrer : le conteneur tourne (<code>show app-hosting list</code>), le fichier est dans le dossier déclaré (<code>show event manager directory user policy</code>), et sa <b>première</b> ligne décrit l\'événement. Vraiment la première.', 'Enregistrée ne veut pas dire efficace. Provoque l\'incident, puis lis <code>show event manager history events</code> et le journal. Combien de temps une politique a-t-elle, par défaut ? Combien ce script en demande-t-il ?', 'Une session ouverte par <code>eem.cli_open()</code> commence en mode utilisateur, et <code>cli_exec</code> ne lève pas d\'exception quand IOS XE refuse une commande. Ajoute <code>enable</code>, <code>maxrun 60</code>, puis relis <code>show interfaces GigabitEthernet3</code> avant d\'écrire ton message. Après chaque modification du fichier, enregistre la politique de nouveau.'],
  solOrder: ['ctrl', 'rt-cap'],
  solution: { ctrl: `cat gardien.py
${heredoc('gardien.py', GARD1)}
head -n 1 gardien.py
scp -O gardien.py netops@rt-cap:bootflash:guest-share/gardien.py`, 'rt-cap': `enable
show event manager policy registered
show event manager directory user policy
dir bootflash:guest-share
show app-hosting list
guestshell enable
configure terminal
event manager directory user policy bootflash:guest-share
event manager policy gardien.py
end
show event manager policy registered
show event manager policy available
guestshell run ping 10.10.20.30
write memory` } },

// ==================================================================== 7. optimisation
{ id: 'cciauto-7', n: 7, title: 'Huit mille écritures par jour', level: 'Avancé', mins: 40, firstWindow: 't:rt-nord', nodes: ['ctrl', 'srv-billet', 'rt-ligue', 'rt-nord', 'sw-nord', 'caisse-n1'],
  routers: { 'rt-nord': {}, ctrl: {} },
  init: L => { cfg(L, 'rt-nord', GSN + '\nevent manager directory user policy bootflash:guest-share\n' + RT7); gsOn(L, 'rt-nord'); const d = L.D['rt-nord']; let k = 0; for (const p of Object.values(d.eem.ap)) p.evs[0].next = 3000 + 1500 * k++; },
  brief: `<p>Tout marche au club Nord. C'est bien le problème : personne n'a regardé <b>combien ça coûte</b>. Trois applets interrogent <b>rt-nord</b> en boucle, et l'un d'eux enregistre la configuration toutes les dix secondes. Plus de <b>huit mille écritures par jour</b> sur une mémoire flash.</p>
<p>Garde les trois services, change la façon de les rendre :</p>
<ul><li><b>Réparer</b> : <code>GigabitEthernet3</code> (le trunk du club) fermée par erreur est rouverte. Aujourd'hui jusqu'à dix secondes ; il faut <b>moins de 5 secondes</b>.</li>
<li><b>Ne pas s'acharner</b> : si on la ferme sans cesse, au plus <b>3</b> réouvertures en dix minutes, puis un message de priorité <b>2</b> ou plus grave. Aujourd'hui, l'applet insiste sans fin.</li>
<li><b>Enregistrer</b> : une configuration modifiée est en NVRAM en moins de <b>10 minutes</b>. Sans modification, aucune écriture.</li>
<li><b>Témoigner</b> : <code>bootflash:temoin.txt</code> (heure, voisins des deux familles, interfaces) n'a jamais plus de <b>15 minutes</b>.</li></ul>
<p>Objectif chiffré, sur une heure calme : <b>moins de 60 commandes</b> tapées par EEM (environ 1 700 aujourd'hui) et <b>zéro écriture</b>. Applets ou Python, au choix : Guest Shell tourne. Prouve-le avec <code>show event manager statistics policy</code>. Enregistre.</p>`,
  objectives: [
    { t: 'Une heure calme : moins de 60 commandes tapées par EEM', c: safe((L, A) => A.pol(L, 'rt-nord').length > 0 && A.what(L, M => { A.advance(M, 11 * MIN); return hour(A, M, 'rt-nord').cmd < 60; })) }, { t: 'Une heure calme : aucune écriture en NVRAM', c: safe((L, A) => A.what(L, M => { A.advance(M, 11 * MIN); return hour(A, M, 'rt-nord').wr === 0; })) },
    { t: 'Gi3 fermée par erreur : rouverte en moins de 5 secondes, à n\'importe quel moment', c: safe((L, A) => [0, 3100, 6700].every(w => A.what(L, M => { A.advance(M, 11 * MIN + w); shutBy(A, M, 'rt-nord', 'GigabitEthernet3'); return until(A, M, () => A.ifUp(M, 'rt-nord', 'Gi3'), 30000, 500) < 5000; }))) },
    { t: 'Fermée sans cesse : 3 réouvertures au plus, puis un message de priorité 2 ou plus grave', c: safe((L, A) => A.what(L, M => { const d = M.D['rt-nord']; let n = 0; A.advance(M, 11 * MIN); for (let k = 0; k < 8; k++) { shutBy(A, M, 'rt-nord', 'GigabitEthernet3'); if (until(A, M, () => A.ifUp(M, 'rt-nord', 'Gi3'), 20000, 500) < 20000) n++; A.run2(M, 'rt-nord', ['configure terminal', 'interface GigabitEthernet3', 'no shutdown', 'end']); A.advance(M, 3000); } return n >= 1 && n <= 3 && seen(d, /HA_EM-[0-2]-LOG/) > 0; })) },
    { t: 'Un changement est enregistré en moins de 10 minutes, en trois écritures au plus', c: safe((L, A) => A.what(L, M => { const d = M.D['rt-nord']; A.advance(M, 11 * MIN); const w = d.cnt.wr; A.run2(M, 'rt-nord', ['configure terminal', 'ntp server 10.10.20.77', 'end']); A.advance(M, 10 * MIN); return d.startup.includes('ntp server 10.10.20.77') && d.cnt.wr - w <= 3; })) },
    { t: 'temoin.txt a moins de 15 minutes et contient l\'heure, les deux familles et les interfaces', c: safe((L, A) => A.pol(L, 'rt-nord').length > 0 && A.what(L, M => { const d = M.D['rt-nord']; d.files['temoin.txt'] = 'vieux'; if (d.files['guest-share/temoin.txt']) d.files['guest-share/temoin.txt'] = 'vieux'; A.advance(M, 15 * MIN + 30000); const t = d.files['temoin.txt']; return !/vieux/.test(t) && /UTC/.test(t) && /10\.71\.1\.1/.test(t) && (/OSPFv3/.test(t) || (t.match(/FULL\//g) || []).length >= 2) && /Gi3/.test(t); }) && hourly(L, A)) },
    { t: 'La configuration du routeur, politiques comprises, est enregistrée', c: safe((L, A) => A.what(L, M => { A.advance(M, 1000); return true; }) && A.saved(L, 'rt-nord') && !Object.values(L.D['rt-nord'].eem.ap).some(p => p.evs.some(e => e.k === 'timer' && e.time && e.time < 60))) },
    { t: 'Les caisses du Nord n\'ont rien vu passer', c: safe((L, A) => all(A, L, 'caisse-n1', 'srv-billet')) } ],
  hints: ['Un minuteur demande « est-ce arrivé ? » 360 fois par heure. Un événement dit « c\'est arrivé » une seule fois. Lequel de ces trois services a vraiment besoin d\'un minuteur ?', 'Fermer une interface écrit un message, changer la configuration aussi : <code>%LINK-5-CHANGED</code> et <code>%SYS-5-CONFIG_I</code>. Mais tes propres politiques en produisent. Que se passe-t-il si l\'une écoute ce que l\'autre provoque ?', 'Pour compter les reprises, il faut une mémoire qui survit d\'un déclenchement à l\'autre : un fichier de <code>/bootflash/guest-share</code> avec des heures (<code>time.time()</code>), ou une variable <code>event manager environment</code>. Pour un applet, <code>occurs</code> et <code>period</code> comptent aussi.', 'Enregistrer après un changement : <code>event syslog pattern "SYS-5-CONFIG_I" ratelimit 60</code>, un <code>wait</code> court, puis <code>write memory</code>, qui ne produit pas de <code>CONFIG_I</code>. Ratelimit ignore des événements : le dernier changement doit quand même être enregistré. Le témoin : <code>event timer watchdog time 840</code>.'],
  solOrder: ['ctrl', 'rt-nord'],
  solution: { ctrl: `${heredoc('trunk.py', PY7)}
scp -O trunk.py netops@rt-nord:bootflash:guest-share/trunk.py`, 'rt-nord': `enable
show event manager statistics policy
show processes cpu sorted
configure terminal
no event manager applet SURVEILLE
event manager policy trunk.py
event manager applet SAUVE
event syslog pattern "SYS-5-CONFIG_I" maxrun 60
action 010 wait 5
action 020 cli command "enable"
action 030 cli command "write memory"
exit
event manager applet TEMOIN
event timer watchdog time 840
end
show event manager policy registered
show event manager statistics policy
show event manager history events
write memory` } },

// ==================================================================== 8. section de lab blanc
{ id: 'cciauto-8', n: 8, title: 'Section 5, quarante-cinq minutes', level: 'Avancé', mins: 45, firstWindow: 'topo',
  routers: { ctrl: {}, 'rt-nord': {}, 'sw-nord': {}, 'rt-cap': {} }, dirs: ['clubs'], fs: { 'rend.py': REND, 'commun.yml': COMMUN, 'club.j2': TPL8, 'clubs/cap.yml': DATA8, 'clubs/ouest.yml': CLUB.ouest },
  init: L => {
    cfg(L, 'rt-nord', SLA + '\n delay down 5 up 90\n' + GSN + '\nno interface VirtualPortGroup0\nevent manager directory user policy bootflash:guest-share'); const d = L.D['rt-nord']; d.gs.st = 'dep';
    cfg(L, 'sw-nord', `event manager applet CAISSES
 description Rallume une caisse fermee par erreur
 event syslog pattern "changed state to administratively down"
 action 1.0 cli command "enable"
 action 10.0 cli command "no shutdown"
 action 2.0 cli command "configure terminal"
 action 3.0 regexp "GigabitEthernet1/0/[12]" "$_syslog_msg" port
 action 4.0 if $_regexp_result eq 1
 action 5.0  cli command "interface $port"
 action 6.0  syslog priority warnings msg "$port rallume"
 action 7.0 end
event manager applet PROTEGE
 description Interdit la commande reload
 event cli pattern "^(reload|show|write)" sync yes
 action 1.0 syslog msg "commande refusee : $_cli_msg"`);
    cfg(L, 'rt-cap', `event manager applet SAUVE
 event timer watchdog time 15
 action 010 cli command "enable"
 action 020 cli command "write memory"`); L.D['rt-cap'].eem.ap.SAUVE.evs[0].next = 5000;
  },
  brief: `<p><b>Section 5 : Infrastructure Automation and Programmability.</b> Quarante-cinq minutes, sans indice si tu tiens. Lis tout avant de taper. « Rien d'autre ne doit changer » vaut pour chaque tâche. Toutes les configurations sont enregistrées à la fin.</p>
<ol><li><b>Données et template (ctrl, rt-cap).</b> Le VLAN 20 du public ouvre au Cap. La chaîne <code>rend.py</code>, <code>club.j2</code>, <code>commun.yml</code>, <code>clubs/cap.yml</code> ne fonctionne plus depuis le dernier passage d'un collègue. Répare les données et le template, pas <code>rend.py</code>. Livre rt-cap avec le rendu complet. Le public joint le siège, mais pas les autres VLAN du club, dans les deux familles. Le rendu du club <b>Ouest</b> doit marcher lui aussi.</li>
<li><b>Secours en Python (rt-nord).</b> L'objet suivi 10 surveille la fibre. Une politique EEM <b>en Python</b>, <code>secours.py</code>, ouvre <code>GigabitEthernet2</code> quand il tombe et la ferme quand il revient. À chaque passage, elle écrit <code>bootflash:guest-share/secours.json</code>, dont la clé <code>secours</code> vaut <code>true</code> ou <code>false</code>. Guest Shell est installé, mais ne démarre pas. Réseau prévu : 10.11.35.0/30, routeur en .1.</li>
<li><b>Deux applets malades (sw-nord).</b> CAISSES doit rallumer <code>Gi1/0/1</code> ou <code>Gi1/0/2</code> en moins de 10 secondes, et ne toucher à aucun autre port. PROTEGE ne doit bloquer que <code>reload</code>.</li>
<li><b>Sobriété (rt-cap).</b> SAUVE écrit en NVRAM quatre fois par minute. Un changement doit être enregistré en moins de 10 minutes, sans aucune écriture quand rien ne change.</li></ol>`,
  objectives: [
    { t: 'Tâche 1 : les bornes du Cap joignent le siège, pas les caisses ni la caméra, dans les deux familles', c: safe((L, A) => A.both(L, 'borne-c1', 'srv-billet') && none(A, L, 'borne-c1', ['caisse-c1', 'camera-c1'])) },
    { t: 'Tâche 1 : la chaîne rend Cap et Ouest sans erreur, et rejouer Cap ne change rien', c: safe((L, A) => A.what(L, M => { const w = X.runCfg(M.D['rt-cap']), o = A.sh(M, ['cd ~/cciauto', 'python3 rend.py club.j2 commun.yml clubs/cap.yml > /tmp/c.cfg', 'python3 rend.py club.j2 commun.yml clubs/ouest.yml > /tmp/o.cfg']).join(''); if (/Error/.test(o)) return false; const e = X.parseCfg('x', X.mkDev('x', { ifs: { Gi1: {}, Gi2: {}, Gi3: {} } }), M.fs['/tmp/o.cfg']); return !e.er.length && e.e.ifs['GigabitEthernet3.50'].ip === '10.13.50.1' && !X.feed(M, M.D['rt-cap'], M.fs['/tmp/c.cfg'], 'x').length && X.runCfg(M.D['rt-cap']) === w; })) },
    { t: 'Tâche 2 : fibre coupée, les caisses du Nord sont servies en moins de 60 s et secours.json dit true', c: safe((L, A) => A.pol(L, 'rt-nord', p => p.type === 'script').includes('secours.py') && A.what(L, M => { A.setCut(M, FIB, true); A.advance(M, 59000); const j = A.json(M, A.text(M, 'rt-nord', 'guest-share/secours.json')); return A.both(M, 'caisse-n1', 'srv-billet') && j && j.secours === true; })) },
    { t: 'Tâche 2 : fibre revenue, la 4G se referme sans coupure et secours.json dit false', c: safe((L, A) => A.pol(L, 'rt-nord', p => p.type === 'script').includes('secours.py') && A.what(L, M => { A.setCut(M, FIB, true); A.advance(M, 90000); if (!A.ifUp(M, 'rt-nord', 'Gi2')) return false; A.setCut(M, FIB, false); let ok = true; const t = until(A, M, () => { ok = ok && A.both(M, 'caisse-n1', 'srv-billet'); return !A.ifUp(M, 'rt-nord', 'Gi2'); }, 300000, 2000); A.advance(M, 5000); const j = A.json(M, A.text(M, 'rt-nord', 'guest-share/secours.json')); return t < 300000 && ok && j && j.secours === false; })) },
    { t: 'Tâche 3 : une caisse fermée se rallume en moins de 10 s ; une borne fermée reste fermée', c: safe((L, A) => A.what(L, M => { shutBy(A, M, 'sw-nord', 'Gi1/0/2'); A.advance(M, 9000); const a = A.ifUp(M, 'sw-nord', 'Gi1/0/2'); shutBy(A, M, 'sw-nord', 'Gi1/0/3'); A.advance(M, 30000); return a && !A.ifUp(M, 'sw-nord', 'Gi1/0/3') && A.ifUp(M, 'sw-nord', 'Gi1/0/24'); })) },
    { t: 'Tâche 3 : reload est bloquée et journalisée, show et write répondent', c: safe((L, A) => !!A.eem(L, 'sw-nord', 'PROTEGE') && A.what(L, M => { const d = M.D['sw-nord'], n = seen(d, /LOG: PROTEGE/); A.run2(M, 'sw-nord', ['reload']); return !A.ev(M, 'reload') && seen(d, /LOG: PROTEGE/) > n && /Vlan99/.test(A.run2(M, 'sw-nord', ['show ip interface brief'])[0]) && /OK/.test(A.run2(M, 'sw-nord', ['write memory'])[0]); })) },
    { t: 'Tâche 4 : aucune écriture en une heure calme, un changement enregistré en moins de 10 minutes', c: safe((L, A) => A.what(L, M => { A.advance(M, MIN); return hour(A, M, 'rt-cap').wr === 0; }) && A.what(L, M => { A.advance(M, MIN); A.run2(M, 'rt-cap', ['configure terminal', 'ntp server 10.10.20.77', 'end']); A.advance(M, 10 * MIN); return M.D['rt-cap'].startup.includes('10.10.20.77'); })) },
    { t: 'Tout est enregistré sur les trois équipements, et le conteneur du Nord tourne', c: safe((L, A) => A.saved(L, 'rt-nord', 'sw-nord', 'rt-cap') && A.gs(L, 'rt-nord')) },
    { t: 'Rien d\'autre n\'a changé : 4G fermée au repos, caisses et caméras des deux clubs servies, aucune route ajoutée', c: safe((L, A) => A.intf(L, 'rt-nord', 'Gi2').shut && all(A, L, ['caisse-n1', 'caisse-n2', 'camera-n1', 'caisse-c1', 'camera-c1'], 'srv-billet') && ['rt-nord', 'rt-cap'].every(d => !L.D[d].routes.length && !L.D[d].routes6.length)) } ],
  hints: ['Les quatre tâches sont indépendantes. Prends les deux applets de sw-nord et SAUVE en premier : peu de lignes, quatre objectifs. La chaîne de données ensuite, Python en dernier.', 'Tâche 1 : une erreur visible (lis la trace), une variable facultative utilisée sans test, et une omission silencieuse dans une liste d\'accès. Teste depuis une borne, dans les <b>deux</b> familles. Tâche 3 : relis l\'ordre réel des actions dans <code>show event manager policy registered</code> (ou <code>more system:running-config</code>).', 'Tâche 2 : <code>guestshell enable</code> te dit ce qui manque. Recrée l\'interface, démarre le conteneur, écris la politique, puis enregistre-la. Sans <code>state</code>, <code>event_register_track 10</code> réagit aux deux sens : <code>event_reqinfo()[\'track_state\']</code> dit lequel.', 'Tâche 1 : <code>net6</code> attend un préfixe complet entre guillemets, <code>"2001:db8:12:20::/64"</code> ; <code>{% if secours is defined %}</code> ; et <code>permit ipv6 any any</code> à la fin de la liste IPv6. Tâche 4 : <code>event syslog pattern "SYS-5-CONFIG_I"</code>, puis <code>write memory</code>.'],
  solOrder: ['ctrl', 'rt-cap', 'sw-nord', 'rt-nord'],
  solution: { ctrl: `python3 rend.py club.j2 commun.yml clubs/cap.yml
yamllint clubs/cap.yml
grep -n net6 clubs/cap.yml
sed -i 's|net6: 2001:db8:12:20::$|net6: "2001:db8:12:20::/64"|' clubs/cap.yml
python3 rend.py club.j2 commun.yml clubs/cap.yml
sed -i 's/{% if secours %}/{% if secours is defined %}/' club.j2
cat -n club.j2
sed -i '25a\\ permit ipv6 any any' club.j2
python3 rend.py club.j2 commun.yml clubs/ouest.yml
python3 rend.py club.j2 commun.yml clubs/cap.yml > cap.cfg
cat cap.cfg
scp -O cap.cfg netops@rt-cap:bootflash:cap.cfg
${heredoc('secours.py', PY8)}
scp -O secours.py netops@rt-nord:bootflash:guest-share/secours.py`, 'rt-cap': `enable
copy bootflash:cap.cfg running-config

configure terminal
event manager applet SAUVE
event syslog pattern "SYS-5-CONFIG_I"
action 005 wait 3
end
show access-lists
show event manager policy registered
write memory`, 'sw-nord': `enable
more system:running-config
configure terminal
event manager applet PROTEGE
event cli pattern "^reload" sync yes
exit
event manager applet CAISSES
no action 10.0
action 5.5 cli command "no shutdown"
end
show event manager policy registered
write memory`, 'rt-nord': `enable
guestshell enable
show running-config | section app-hosting
configure terminal
interface VirtualPortGroup0
ip address 10.11.35.1 255.255.255.252
ip ospf 1 area 0
end
guestshell enable
show app-hosting list
configure terminal
event manager policy secours.py
end
show event manager policy registered
show track 10
write memory` } },
];
function good(L, A, M) { const t = A.text(M, 'rt-nord', 'guest-share/etat.json'), j = A.json(M, t); return !!j && j.equipement === M.D['rt-nord'].host && j.voisins.ipv4 === A.nbrs(M, 'rt-nord', 4).length && j.voisins.ipv6 === A.nbrs(M, 'rt-nord', 6).length && Array.isArray(j.fermees) && j.fermees.join() === M.D['rt-nord'].order.filter(n => M.D['rt-nord'].ifs[n].shut).join() && Object.keys(j).sort().join() === 'equipement,fermees,voisins'; }
// le témoin compte dans la mesure de sobriété : il ne doit pas être rafraîchi par une rafale de commandes
const hourly = (L, A) => A.what(L, M => { A.advance(M, 11 * MIN); return hour(A, M, 'rt-nord').cmd < 60; });
G.LABS = LABS; X.LABS = LABS; X.T = { TPL, REND, COMMUN, CLUB, ETAT, GARD0, GARD1, PY7, PY8, SLA, GSN, gsOn, cfg };
})(typeof window !== 'undefined' ? window : globalThis);

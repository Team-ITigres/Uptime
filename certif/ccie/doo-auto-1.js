/* Uptime — lab blanc CCIE, module Deploy, Operate and Optimize, section 5.0 n° 1 : huit tâches, 15 points, 20 minutes.
   Pannes : données (JSON, YAML), template Jinja, applet DOSSIER. Constructions : livraison, horaires du Wi-Fi, Guest Shell, politique Python.
   Moteur : cours cciauto (G.CAUT), avec un parc propre à cette section. Format : tools/certif/LAB.md. */
(function (G) {
'use strict';
const L = G.UPTIME_LAB = G.UPTIME_LAB || {}; L.ccie = L.ccie || {};
const M24 = '255.255.255.0', M30 = '255.255.255.252', P6 = '2001:db8:', O4 = [1, 0], MIN = 60000;
const DNS4 = '10.10.20.50', DNS6 = P6 + '10:20::50', FIBRE = 'rt-lyon:GigabitEthernet1', WIFI = 'GigabitEthernet1/0/3';
const heredoc = (f, t) => `cat > ${f} <<'EOF'\n${t.replace(/\n$/, '')}\nEOF`;

// ---------------------------------------------------------------- parc : le siège, le routeur et le commutateur du stade de Lyon
const lo = n => ({ ip: '10.255.0.' + n, mask: '255.255.255.255', ip6: `${P6}ff::${n}/128`, desc: 'Administration', o4: O4, o6: O4 });
const wan = (net, n, desc, cost) => ({ ip: `10.${net}.21.${n}`, mask: M30, ip6: `${P6}${net}:21::${n}/64`, desc, o4: O4, o6: O4, cost4: cost || 0, cost6: cost || 0 });
const ospf = n => ({ ospf: { pid: 1, rid: '10.255.0.' + n }, ospf6: { pid: 1, rid: '10.255.0.' + n } });
const acces = (vlan, desc) => ({ vlan, mode: 'access', desc });
const PARC = () => ({
  'rt-siege': { ifs: { Lo0: lo(1), Gi1: { ip: '10.10.20.1', mask: M24, ip6: P6 + '10:20::1/64', desc: 'Siege', o4: O4, o6: O4 }, Gi2: wan(71, 1, 'Fibre Lyon'), Gi3: wan(72, 1, '4G Lyon', 100) }, set: { loc: 'Siege Aurora', ...ospf(1) } },
  'rt-lyon': { ifs: { Lo0: lo(21), Gi1: wan(71, 2, 'Fibre vers le siege'), Gi2: wan(72, 2, 'Secours 4G', 100), Gi3: { desc: 'Trunk sw-lyon' }, 'Gi3.99': { ip: '10.21.99.1', mask: M24, ip6: P6 + '21:99::1/64', dot1q: 99, desc: 'ADMIN', o4: O4, o6: O4 }, Gi4: { desc: 'Libre', shut: true }, Gi5: { desc: 'Regie mobile, branchee les soirs de match', phys: false } }, set: { loc: 'Stade de Lyon', ntp: [], logh: [], ...ospf(21) } },
  'sw-lyon': { kind: 'sw', vlans: { 10: 'CAISSES', 20: 'PUBLIC', 30: 'VIDEO', 50: 'LECTEURS', 99: 'ADMIN' }, ifs: { 'Gi1/0/1': acces(10, 'caisse-l1'), 'Gi1/0/2': acces(30, 'encodeur'), 'Gi1/0/3': acces(20, 'Wi-Fi public'), 'Gi1/0/4': acces(50, 'lecteur-l1'), 'Gi1/0/5': acces(99, 'camera-l1'), 'Gi1/0/24': { mode: 'trunk', desc: 'Uplink rt-lyon' }, 'App1/0/1': { mode: 'trunk' }, Vlan99: { ip: '10.21.99.2', mask: M24, ip6: P6 + '21:99::2/64', desc: 'Administration' } }, set: { loc: 'Stade de Lyon', aaa: true, aaaCmd: true, routes: [{ p: '0.0.0.0 0.0.0.0', nh: '10.21.99.1', ad: 1 }], routes6: [{ p: '::/0', nh: '2001:DB8:21:99::1', ad: 1 }] } },
});
const poste = (name, dev, port, ip, ip6, vlan) => ({ name, dev, port, ip, ip6: ip6 && P6 + ip6, vlan });
const HOSTS = [poste('ctrl', 'rt-siege', 'GigabitEthernet1', '10.10.20.30', '10:20::30'), poste('srv-billet', 'rt-siege', 'GigabitEthernet1', '10.10.20.60', '10:20::60'),
  poste('caisse-l1', 'sw-lyon', 'GigabitEthernet1/0/1', '10.21.10.21', '21:10::21', 10), poste('encodeur', 'sw-lyon', 'GigabitEthernet1/0/2', '10.21.30.21', '21:30::21', 30), poste('fan-l1', 'sw-lyon', WIFI, '10.21.20.31', '21:20::31', 20),
  poste('lecteur-l1', 'sw-lyon', 'GigabitEthernet1/0/4', '10.21.50.21', '', 50), poste('camera-l1', 'sw-lyon', 'GigabitEthernet1/0/5', '10.21.99.41', '21:99::41', 99)];

// ---------------------------------------------------------------- fichiers du poste ctrl
const README = `Poste ctrl (10.10.20.30, 2001:db8:10:20::30), compte netops. Dossier de travail : ~/cciauto

Routeurs (Catalyst 8000V, IOS XE 17.9) : rt-siege, rt-lyon
Commutateur (Catalyst 9300, IOS XE 17.9) : sw-lyon

La cle SSH de ctrl est deja connue des equipements : aucun mot de passe.
  python3 rend.py stade.j2 commun.json sites/lyon.yml > lyon.cfg
  scp -O lyon.cfg netops@rt-lyon:bootflash:lyon.cfg
« help » liste les commandes de ce poste.
`;
const REND = `"""Rend un template Jinja avec des fichiers JSON et YAML.
   python3 rend.py modele.j2 commun.json sites/lyon.yml > lyon.cfg"""
import json
import sys

import yaml
from jinja2 import Environment, FileSystemLoader, StrictUndefined

env = Environment(loader=FileSystemLoader('.'), undefined=StrictUndefined,
                  trim_blocks=True, lstrip_blocks=True)
donnees = {}
for fichier in sys.argv[2:]:
    with open(fichier) as f:
        donnees.update(json.load(f) if fichier.endswith('.json') else yaml.safe_load(f))
print(env.get_template(sys.argv[1]).render(donnees))
`;
const COMMUN = `{
  "ntp": [
    "${DNS4}",
    "${DNS6}"
  ]
  "journaux": [
    "${DNS4}",
    "${DNS6}"
  ]
}
`;
const vlan = (s, id, nom, pub, v6 = true) => `  - id: ${id}
    nom: ${nom}
    ip4: 10.${s}.${id}.1
    net4: 10.${s}.${id}.0
${v6 ? `    ip6: "${P6}${s}:${id}::1/64"\n    net6: "${P6}${s}:${id}::/64"\n` : ''}${pub == null ? '' : `    public: ${pub}\n`}`;
const LYON = `---
site: lyon
vlans:
${vlan(21, 10, 'CAISSES', 'non')}${vlan(21, 20, 'PUBLIC', 'oui')}${vlan(21, 30, 'VIDEO: tribunes', 'non')}${vlan(21, 50, 'LECTEURS', 'non', false)}${vlan(21, 99, 'ADMIN', 'non')}`;
// Site jamais vu, pour juger le template sans dépendre des fichiers de l'apprenant
const ESSAI = `---
site: essai
vlans:
${vlan(77, 31, 'ALPHA', 'false')}${vlan(77, 32, 'BRAVO', 'true')}${vlan(77, 33, 'CHARLIE', null, false)}${vlan(77, 34, 'DELTA', 'false')}`;
const TPL = `{% for v in vlans %}
interface GigabitEthernet3.{{ v.id }}
 description {{ v.nom }}
 encapsulation dot1Q {{ v.id }}
 ip address {{ v.ip4 }} 255.255.255.0
 ip ospf 1 area 0
 ipv6 address {{ v.ip6 }}
 ospfv3 1 ipv6 area 0
{% if v.public is defined and v.public %}
 ip access-group PUBLIC-V4 in
 ipv6 traffic-filter PUBLIC-V6 in
{% endif %}
{% endfor %}
ip access-list extended PUBLIC-V4
{% for v in vlans if not (v.public is defined and v.public) %}
 deny ip any {{ v.net4 }} 0.0.0.255
{% endfor %}
 permit ip any any
ipv6 access-list PUBLIC-V6
 permit ipv6 any any
{% for v in vlans if v.net6 is defined and not (v.public is defined and v.public) %}
 deny ipv6 any {{ v.net6 }}
{% endfor %}
{% for h in ntp %}
ntp server {{ h }}
{% endfor %}
{% for h in journaux %}
logging host {{ 'ipv6 ' if ':' in h else '' }}{{ h }}
{% endfor %}
`;
const PLAN = [[10, 'CAISSES', 1], [20, 'PUBLIC', 1, 1], [30, 'VIDEO: tribunes', 1], [50, 'LECTEURS', 0], [99, 'ADMIN', 1]];

// ---------------------------------------------------------------- équipements au départ, et solution
const DEPART = `ip sla 10
 icmp-echo 10.71.21.1 source-interface GigabitEthernet1
 frequency 5
ip sla schedule 10 life forever start-time now
track 10 ip sla 10 reachability
event manager applet DOSSIER
 description Garde l etat du routage a chaque coupure de la fibre
 event syslog pattern "TRACKING-5-STATE: 10 .*Up->Down"
 action 010 cli command "enable"
 action 020 wait 45
 action 030 cli command "show clock | redirect bootflash:dossier.txt"
 action 040 cli command "show ip ospf neighbor | redirect bootflash:dossier.txt"
 action 050 cli command "show ospfv3 neighbor | redirect bootflash:dossier.txt"
 action 060 syslog priority warnings msg "dossier de coupure ecrit"`;
const ETAT = `::cisco::eem::event_register_syslog pattern "SYS-5-CONFIG_I" maxrun 60
import json
import re
import cli

fermees = []
for ligne in cli.execute('show ip interface brief').splitlines():
    if 'administratively down' in ligne:
        fermees.append(ligne.split()[0])
nom = re.search(r'hostname (\\S+)', cli.execute('show running-config')).group(1)
with open('/bootflash/guest-share/fermees.json', 'w') as f:
    json.dump({'equipement': nom, 'fermees': fermees}, f)
`;
const wifi = (nom, cron, act) => `event manager applet ${nom} authorization bypass
event timer cron cron-entry "${cron}"
action 010 cli command "enable"
action 020 cli command "configure terminal"
action 030 cli command "interface ${WIFI}"
action 040 cli command "${act}"
action 050 cli command "end"
exit`;

// ---------------------------------------------------------------- évaluation
const safe = f => (S, A) => { try { return !!f(S, A, G.CAUT); } catch (e) { return false; } };
const js = v => v instanceof Map || (v && typeof v.entries === 'function' && !Array.isArray(v)) ? Object.fromEntries([...v.entries()].map(([k, x]) => [k, js(x)])) : Array.isArray(v) ? v.map(js) : v;
const coupe = (A, M, a, b) => [4, 6].every(f => !A.reach(M, a, b, { f }) && !A.reach(M, b, a, { f }));
const ref = (S, X) => X.createLab(S.spec);
// Les horaires du Wi-Fi ferment et rouvrent le port tout seuls : cet état ne compte pas dans « configuration enregistrée »
const sansWifi = t => t.replace(/(interface GigabitEthernet1\/0\/3\n(?: .*\n)*?) shutdown\n/, '$1');
const garde = (S, A, X) => A.saved(S, 'rt-siege', 'rt-lyon') && sansWifi(S.D['sw-lyon'].startup) === sansWifi(X.runCfg(S.D['sw-lyon']));
const script = p => p.type === 'script';

L.ccie['doo-auto-1'] = {
  title: 'Les automates du stade de Lyon',
  engine: 'cciauto',
  build: () => ({
    brief: `<p>Le second stade d'Aurora ouvre à <b>Lyon</b> dans six semaines. La fibre, la 4G de secours et le VLAN d'administration marchent. Le reste doit être livré et surveillé par des automates, pas à la main.</p>
<p><b>La chaîne de livraison</b> est sur <b>ctrl</b>, dans <code>~/cciauto</code> : <code>rend.py</code> lit <code>commun.json</code> et <code>sites/lyon.yml</code>, puis rend <code>stade.j2</code>. Léa : « Je n'ai jamais réussi à en sortir un fichier. » Plan d'adressage, qui fait foi :</p>
<table><tr><th>VLAN</th><th>nom</th><th>IPv6</th><th>public</th></tr>
<tr><td>10</td><td>CAISSES</td><td>oui</td><td>faux</td></tr>
<tr><td>20</td><td>PUBLIC</td><td>oui</td><td>vrai</td></tr>
<tr><td>30</td><td>VIDEO: tribunes</td><td>oui</td><td>faux</td></tr>
<tr><td>50</td><td>LECTEURS</td><td>non</td><td>faux</td></tr>
<tr><td>99</td><td>ADMIN</td><td>oui</td><td>faux</td></tr></table>
<p>Dans chaque VLAN, rt-lyon porte <code>10.21.&lt;VLAN&gt;.1/24</code> et, s'il y a de l'IPv6, <code>2001:db8:21:&lt;VLAN&gt;::1/64</code>.</p>
<ul><li>Dans les données, <code>public</code> est un booléen, facultatif. <code>ip6</code> et <code>net6</code> sont absents quand le VLAN n'a pas d'IPv6.</li>
<li>NTP et journaux : <code>10.10.20.50</code> et <code>2001:db8:10:20::50</code>, pour les deux services.</li></ul>
<p><b>Le dossier de coupure.</b> L'objet suivi <b>10</b> de rt-lyon surveille la fibre. À chaque coupure, l'applet <b>DOSSIER</b>, recopié d'un ancien routeur, doit attendre 45 secondes, le temps qu'OSPF tranche, puis ajouter à <code>bootflash:dossier.txt</code> l'heure et les voisins des deux familles. Karim : « Trois coupures ce mois-ci, et pas un seul dossier. »</p>
<p><b>Règles</b></p>
<ul><li>Aucune route statique ajoutée, aucun NAT. <b>rt-siege</b> et <code>rend.py</code> ne changent pas.</li>
<li><b>sw-lyon</b> fait autoriser chaque commande de niveau 15 par AAA : ces lignes restent telles quelles.</li>
<li>Enregistre la configuration de rt-lyon et de sw-lyon.</li></ul>`,
    base: Date.UTC(2027, 2, 8, 9, 4, 11), // un lundi
    parc: PARC(), hosts: HOSTS.map(h => ({ ...h })), links: [['rt-siege:GigabitEthernet2', FIBRE], ['rt-siege:GigabitEthernet3', 'rt-lyon:GigabitEthernet2'], ['rt-lyon:GigabitEthernet3', 'sw-lyon:GigabitEthernet1/0/24']],
    routers: { ctrl: {}, 'rt-lyon': {}, 'sw-lyon': {} }, firstWindow: 't:ctrl',
    nodes: ['ctrl', 'srv-billet', 'rt-siege', 'rt-lyon', 'sw-lyon', 'caisse-l1', 'fan-l1', 'camera-l1'],
    pos: { ctrl: [84, 75], 'srv-billet': [84, 220], 'rt-siege': [215, 145], 'rt-lyon': [400, 145], 'sw-lyon': [540, 145], 'caisse-l1': [690, 45], 'fan-l1': [690, 145], 'camera-l1': [690, 245] },
    dirs: ['sites'], fs: { 'README.txt': README, 'rend.py': REND, 'commun.json': COMMUN, 'stade.j2': TPL, 'sites/lyon.yml': LYON },
    init: (S, X) => { const er = X.feed(S, S.D['rt-lyon'], DEPART, 'console by console'); if (er.length) throw new Error(JSON.stringify(er[0])); },
    objectives: [
      { t: 'Données : commun.json est un JSON valide, sites/lyon.yml un YAML valide, et les deux disent exactement ce que dit le plan, avec les bons types.', pts: 2, pt: '5.1.a', see: 'cciauto',
        why: 'Trois fautes : une virgule manquait entre les deux listes de `commun.json` ; `VIDEO: tribunes` contient deux-points suivis d\'une espace et doit être entre guillemets ; `non` et `oui` ne sont pas des booléens YAML, mais des chaînes non vides, donc vraies pour Jinja. Il fallait `false` et `true`.',
        c: safe((S, A, X) => {
          const c = js(A.json(S, S.fs['commun.json'])), y = js(A.yaml(S.fs['sites/lyon.yml'])), deux = l => Array.isArray(l) && l.length === 2 && [DNS4, DNS6].every(h => l.some(x => X.same(String(x), h)));
          return deux(c.ntp) && deux(c.journaux) && y.vlans.length === PLAN.length && PLAN.every(([id, nom, v6, pub]) => {
            const v = y.vlans.find(x => x.id === id), six = (k, a) => v6 ? typeof v[k] === 'string' && v[k].toLowerCase() === `${P6}21:${id}::${a}/64` : v[k] === undefined;
            return v && v.nom === nom && v.ip4 === `10.21.${id}.1` && v.net4 === `10.21.${id}.0` && six('ip6', '1') && six('net6', '') && (pub ? v.public === true : v.public === false || v.public === undefined);
          });
        }) },
      { t: 'Template : avec des données justes, stade.j2 rend n\'importe quel site. IPv6 seulement où il existe ; un VLAN public joint le siège, mais aucun VLAN non public du site, dans les deux familles.', pts: 2, pt: '5.1.d', see: 'cciauto',
        why: 'Le template écrivait `v.ip6` sans tester sa présence, ce que `StrictUndefined` refuse : `{% if v.ip6 is defined %}` autour des deux lignes IPv6. Et `permit ipv6 any any` était placé avant les `deny` : une liste d\'accès s\'arrête à la première ligne qui correspond.',
        c: safe((S, A, X) => {
          const r = A.jinja(null, S.fs['stade.j2'], new Map([['ntp', [DNS4, DNS6]], ['journaux', [DNS4, DNS6]], ...X.yparse(ESSAI)]), { strict: 1, trim: 1, lstrip: 1, fs: S.fs }); if (r.err || S.fs['rend.py'] !== REND) return false;
          const { e, er } = X.parseCfg('essai', X.mkDev('essai', { ifs: { Gi1: {}, Gi2: {}, Gi3: {} } }), r.out), I = n => e.ifs['GigabitEthernet3.' + n]; if (er.length) return false;
          const sens = (l, t) => { const x = (l || []).find(k => k.d === 'any' || X.inNet(t, k.d.split('/')[0], +k.d.split('/')[1])); return x ? x.act : 'deny'; }, l4 = e.acls[I(32).acl], l6 = e.acls6[I(32).acl6];
          return e.order.filter(n => n.includes('.')).length === 4 && [31, 32, 33, 34].every(n => I(n).dot1q === n && I(n).ip === `10.77.${n}.1` && I(n).mask === M24 && I(n).o4 && !I(n).shut && (n === 33 ? !I(n).ip6.length && !I(n).o6 : I(n).ip6.length === 1 && X.same(I(n).ip6[0].split('/')[0], `${P6}77:${n}::1`) && I(n).o6) && (n === 32 || (!I(n).acl && !I(n).acl6)))
            && I(31).desc === 'ALPHA' && l4 && l6 && [31, 33, 34].every(n => sens(l4, `10.77.${n}.5`) === 'deny') && [31, 34].every(n => sens(l6, `${P6}77:${n}::5`) === 'deny') && sens(l4, '10.10.20.60') === 'permit' && sens(l6, P6 + '10:20::60') === 'permit' && ['ntp', 'logh'].every(k => e[k].length === 2);
        }) },
      { t: 'Livraison : caisse-l1 et encodeur joignent srv-billet en IPv4 et en IPv6, lecteur-l1 en IPv4. fan-l1 (Wi-Fi public) le joint aussi, mais aucun autre VLAN du stade. rt-lyon utilise les deux serveurs NTP et les deux serveurs de journaux.', pts: 1, pt: '5.1.c', see: 'cciauto',
        why: 'Une fois les données et le template justes, le rendu se copie sur rt-lyon, puis dans la configuration active. Une copie fusionne : après une première livraison fausse, il faut d\'abord retirer la liste d\'accès ou le filtre en trop.',
        c: safe((S, A) => A.what(S, M => {
          A.run2(M, 'sw-lyon', ['configure terminal', 'interface ' + WIFI, 'no shutdown', 'end']); const d = M.D['rt-lyon']; // le port du Wi-Fi peut être fermé à cette heure
          return ['caisse-l1', 'encodeur', 'fan-l1'].every(h => A.both(M, h, 'srv-billet')) && A.reach(M, 'lecteur-l1', 'srv-billet', { f: 4 }) && ['caisse-l1', 'encodeur', 'camera-l1'].every(h => coupe(A, M, 'fan-l1', h)) && !A.reach(M, 'fan-l1', 'lecteur-l1', { f: 4 })
            && ['ntp', 'logh'].every(k => [DNS4, DNS6.toUpperCase()].every(h => d[k].includes(h)));
        })) },
      { t: 'Dossier de coupure : à chaque coupure de la fibre, un dossier et un seul s\'ajoute à bootflash:dossier.txt en moins de deux minutes : heure, voisins OSPF, voisins OSPFv3, une fois la fibre retirée des voisins. Les dossiers précédents restent, et un message de priorité 4 suit.', pts: 3, pt: '5.2.a', see: 'cciauto',
        why: 'Trois fautes se masquaient. Le motif attendait `TRACKING-5-STATE`, alors qu\'IOS XE 17.9 écrit `TRACK-6-STATE` : `event track 10 state down` évite le texte. `wait 45` dépasse les 20 secondes par défaut : `maxrun`. Et `redirect` écrase à chaque ligne : `append` ajoute.',
        c: safe((S, A) => A.what(S, M => {
          const d = M.D['rt-lyon'], N = (t, re) => (t.match(re) || []).length, lu = () => d.files['dossier.txt'] || '', msg = () => d.log.filter(l => /HA_EM-4-LOG/.test(l)).length;
          A.advance(M, MIN); d.log = []; let t0 = lu(); A.advance(M, 10 * MIN); if (lu() !== t0) return false;
          for (let k = 0; k < 2; k++) {
            t0 = lu(); d.log = []; A.setCut(M, FIBRE, true); A.advance(M, 118000); const t1 = lu(); if (!t1.startsWith(t0)) return false; const n = t1.slice(t0.length);
            if (N(n, /UTC/g) !== 1 || N(n, /Dead Time +Address/g) !== 1 || N(n, /address-family ipv6/g) !== 1 || N(n, /FULL\/.*GigabitEthernet2$/gm) !== 2 || /FULL\/.*GigabitEthernet1$/m.test(n) || !msg()) return false;
            A.setCut(M, FIBRE, false); A.advance(M, 3 * MIN); if (lu() !== t1) return false;
          }
          return true;
        })) },
      { t: 'Wi-Fi public : sur sw-lyon, des applets EEM ouvrent Gi1/0/3 tous les jours à 8 h. Ils le ferment à 23 h, sauf le vendredi et le samedi, où la fermeture attend 1 h du matin. Aucune écriture en NVRAM par un applet, AAA inchangé.', pts: 2, pt: '5.2.a', see: 'cciauto',
        why: 'Un minuteur `cron` par règle : `0 8 * * *`, `0 23 * * 0-4` et `0 1 * * 0,6`, car 1 h du matin après le vendredi tombe le samedi. AAA autorise chaque commande : sans `authorization bypass` (ou un utilisateur de session EEM), l\'applet se voit refuser `configure terminal`.',
        c: safe((S, A, X) => A.pol(S, 'sw-lyon').length > 0 && !A.pol(S, 'sw-lyon', script).length && A.what(S, M => {
          // une semaine entière, sans les sondes ni les politiques de rt-lyon, qui n'y changent rien
          const r = M.D['rt-lyon'], d = M.D['sw-lyon'], w = d.cnt.wr; r.eem.ap = {}; for (const s of Object.values(r.sla)) s.on = false; M.q = [];
          const jour = 24 * 60, m0 = Math.floor(+X.now(M) / MIN), va = m => { const dt = m * MIN - +X.now(M); if (dt > 0) A.advance(M, dt); }; let j = Math.floor(m0 / jour) * jour; if (m0 >= j + 7 * 60 + 55) j += jour;
          va(j + 8 * 60 + 2);
          for (let k = 0; k < 7; k++, j += jour) {
            const s = new Date(j * MIN).getUTCDay(), tard = s === 5 || s === 6;
            for (const [h, m, up] of [[8, 2, 1], [15, 0, 1], [22, 58, 1], [23, 2, tard], [24, 58, tard], [25, 2, 0], [31, 58, 0], [32, 2, 1]]) { va(j + h * 60 + m); if (A.ifUp(M, 'sw-lyon', WIFI) !== !!up) return false; }
          }
          return d.cnt.wr === w && d.aaa && d.aaaCmd && A.ifUp(M, 'sw-lyon', 'Gi1/0/1') && A.ifUp(M, 'sw-lyon', 'Gi1/0/24');
        })) },
      { t: 'Guest Shell : actif sur rt-lyon, conteneur en 10.21.35.2/30 derrière VirtualPortGroup0 en 10.21.35.1. ctrl et le conteneur se joignent ; le siège apprend ce réseau par OSPF.', pts: 2, pt: '5.2.b', see: 'cciauto',
        why: 'Trois étages : `iox`, puis `app-hosting appid guestshell` avec l\'interface, l\'adresse et la passerelle, puis `guestshell enable`. Sans `ip ospf 1 area 0` sur VirtualPortGroup0, le conteneur émet, mais le siège ne sait pas lui répondre.',
        c: safe((S, A) => { const d = S.D['rt-lyon'], i = d.ifs.VirtualPortGroup0; return A.gs(S, 'rt-lyon') && i.ip === '10.21.35.1' && i.mask === M30 && d.gs.net.ip === '10.21.35.2' && d.gs.net.mask === M30 && A.gsReach(S, 'rt-lyon', '10.10.20.30') && A.reach(S, 'ctrl', '10.21.35.2') && A.rib(S, 'rt-siege').some(r => r.p === '10.21.35.0/30' && r.t === 'O'); }) },
      { t: 'Politique EEM en Python sur rt-lyon : dans les 15 secondes après chaque changement de configuration, bootflash:guest-share/fermees.json contient un objet JSON à deux clés : equipement (le hostname) et fermees (la liste des noms complets des interfaces fermées par configuration, pas des interfaces débranchées). Aucune exécution quand rien ne change.', pts: 2, pt: '5.2.b', see: 'cciauto',
        why: 'La première ligne du script enregistre l\'événement syslog `SYS-5-CONFIG_I` ; le module `cli` lit l\'état et `json.dump` écrit le fichier. La politique s\'enregistre depuis `bootflash:guest-share`, seul dossier partagé avec le conteneur, qui doit tourner. « Administratively down » distingue une interface fermée d\'une interface débranchée.',
        c: safe((S, A) => A.pol(S, 'rt-lyon', script).length > 0 && A.what(S, M => {
          const d = M.D['rt-lyon'], f = 'guest-share/fermees.json', P = A.pol(M, 'rt-lyon', script), runs = () => P.reduce((a, n) => a + ((d.eem.stat[n] || {}).n || 0), 0);
          for (const [n, p] of Object.entries(d.eem.ap)) if (p.type !== 'script') delete d.eem.ap[n]; // le fichier doit venir de la politique Python
          const bon = l => { A.run2(M, 'rt-lyon', ['configure terminal', ...l, 'end']); delete d.files[f]; A.advance(M, 15000); const j = js(A.json(M, d.files[f])); return !!j && Object.keys(j).sort().join() === 'equipement,fermees' && j.equipement === d.host && Array.isArray(j.fermees) && j.fermees.slice().sort().join() === d.order.filter(n => d.ifs[n].shut).sort().join(); };
          A.advance(M, MIN); const n = runs(); A.advance(M, 10 * MIN); if (runs() !== n) return false;
          return bon(['interface Loopback77', 'shutdown']) && bon(['interface GigabitEthernet4', 'no shutdown']) && bon(['no interface Loopback77']) && bon(['hostname rt-essai', 'interface GigabitEthernet4', 'shutdown']);
        })) },
      { t: 'Ne casse rien : camera-l1 et sw-lyon joignent toujours le siège dans les deux familles, la fibre et la 4G gardent leurs voisins, rt-siege, rend.py et AAA sont intacts, aucune route statique ne s\'ajoute, et les configurations sont enregistrées.', pts: 1, pt: '5.2.a', see: 'cciauto', keep: 1,
        why: 'Un automate se teste sans abîmer le réseau qu\'il sert : rouvrir ce qu\'on a fermé pour l\'essai, garder AAA, puis `write memory` sur rt-lyon et sur sw-lyon.',
        c: safe((S, A, X) => {
          const R = ref(S, X), r = S.D['rt-lyon'], s = S.D['sw-lyon'];
          return A.both(S, 'camera-l1', 'srv-billet') && [4, 6].every(f => A.reach(S, 'sw-lyon', 'ctrl', { f }) && A.nbrs(S, 'rt-lyon', f).filter(n => n === 'rt-siege').length === 2) && A.run(S.D['rt-siege']) === A.run(R.D['rt-siege']) && S.fs['rend.py'] === REND
            && s.aaa && s.aaaCmd && !r.routes.length && !r.routes6.length && ['routes', 'routes6'].every(k => JSON.stringify(s[k]) === JSON.stringify(R.D['sw-lyon'][k])) && garde(S, A, X);
        }) },
    ],
    solOrder: ['ctrl', 'rt-lyon', 'sw-lyon'],
    solution: {
      ctrl: `python3 rend.py stade.j2 commun.json sites/lyon.yml
python3 -m json.tool commun.json
sed -i '5s/]/],/' commun.json
python3 rend.py stade.j2 commun.json sites/lyon.yml
sed -i 's/nom: VIDEO: tribunes/nom: "VIDEO: tribunes"/' sites/lyon.yml
sed -i 's/public: non/public: false/' sites/lyon.yml
sed -i 's/public: oui/public: true/' sites/lyon.yml
python3 rend.py stade.j2 commun.json sites/lyon.yml
${heredoc('stade.j2', TPL.replace(' ipv6 address {{ v.ip6 }}\n ospfv3 1 ipv6 area 0\n', '{% if v.ip6 is defined %}\n ipv6 address {{ v.ip6 }}\n ospfv3 1 ipv6 area 0\n{% endif %}\n').replace(' permit ipv6 any any\n', '').replace(' deny ipv6 any {{ v.net6 }}\n{% endfor %}\n', ' deny ipv6 any {{ v.net6 }}\n{% endfor %}\n permit ipv6 any any\n'))}
python3 rend.py stade.j2 commun.json sites/lyon.yml > lyon.cfg
cat lyon.cfg
scp -O lyon.cfg netops@rt-lyon:bootflash:lyon.cfg
${heredoc('etat.py', ETAT)}
scp -O etat.py netops@rt-lyon:bootflash:guest-share/etat.py`,
      'rt-lyon': `enable
copy bootflash:lyon.cfg running-config

show ip interface brief
show event manager policy registered
configure terminal
event manager applet DOSSIER
event track 10 state down maxrun 90
action 030 cli command "show clock | append bootflash:dossier.txt"
action 040 cli command "show ip ospf neighbor | append bootflash:dossier.txt"
action 050 cli command "show ospfv3 neighbor | append bootflash:dossier.txt"
exit
iox
interface VirtualPortGroup0
ip address 10.21.35.1 255.255.255.252
ip ospf 1 area 0
exit
app-hosting appid guestshell
app-vnic gateway0 virtualportgroup 0 guest-interface 0
guest-ipaddress 10.21.35.2 netmask 255.255.255.252
exit
app-default-gateway 10.21.35.1 guest-interface 0
end
show iox-service
show running-config | section app-hosting
show ip ospf neighbor
show ospfv3 neighbor
show track 10
show access-lists
show event manager policy registered
show ip route ospf
show ipv6 route ospf
show iox-service
guestshell enable
guestshell run ping 10.10.20.30
configure terminal
event manager directory user policy bootflash:guest-share
event manager policy etat.py
end
show event manager policy registered
more bootflash:guest-share/fermees.json
write memory`,
      'sw-lyon': `enable
configure terminal
${wifi('WIFI-OUVRE', '0 8 * * *', 'no shutdown')}
${wifi('WIFI-FERME', '0 23 * * 0-4', 'shutdown')}
${wifi('WIFI-FERME-TARD', '0 1 * * 0,6', 'shutdown')}
end
show event manager policy registered
write memory`,
    },
  }),
};
})(typeof window !== 'undefined' ? window : globalThis);

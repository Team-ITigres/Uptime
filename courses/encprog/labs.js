/* Uptime — cours ENCPROG : les 8 missions. Sept se font entièrement aux terminaux, la cinquième dans la console du contrôleur.
   Les objectifs lisent l'état réel (configuration des équipements, fichiers, tâches) et rejouent scripts et applets sur une copie
   (A.what) : un script qui n'a pas été corrigé ou un applet qui ne réagit pas ne sont pas validés. */
(function (G) {
'use strict';
const X = G.EPR, { PW, YJ, uuid } = X;
const safe = f => (L, A) => { try { return !!f(L, A); } catch (e) { return false; } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
const NCB = 'urn:ietf:params:xml:ns:netconf:base:1.0', HELLO = `<?xml version="1.0" encoding="UTF-8"?>\n<hello xmlns="${NCB}">\n  <capabilities>\n    <capability>urn:ietf:params:netconf:base:1.0</capability>\n  </capabilities>\n</hello>]]>]]>\n`;
const rpc = (id, b) => `<rpc message-id="${id}" xmlns="${NCB}">\n${b}\n</rpc>]]>]]>\n`, BYE = `<rpc message-id="999" xmlns="${NCB}"><close-session/></rpc>]]>]]>\n`;
X.XML = { HELLO, rpc, BYE };

// ================================================================ fichiers de départ
const F1 = {
  'vlans.json': `{
  "site": "Stade",
  "vlans": [
    {"id": 10, "name": "UTILISATEURS"},
    {"id": 40, "name": "BILLETTERIE"}
    {"id": 50, "name": "SONORISATION"},
  ],
  "actif": True
}
`,
  'interfaces.json': `{
  'equipement': "sw-stade01",
  "interfaces": [
    {"name": "GigabitEthernet1/0/1", "vlan": 40, "enabled": true},
    {"name": "GigabitEthernet1/0/2", "vlan": 040, "enabled": true}
  ]    // ports des bornes
}
`,
};
const EQ = [['rt-siege01', '10.10.255.1', 'routeur'], ['rt-stade01', '10.40.255.1', 'routeur'], ['sw-acces07', '10.10.255.17', 'commutateur'], ['sw-stade02', '10.40.255.22', 'commutateur']];
const F2 = {
  'equipements.json': JSON.stringify({ equipements: EQ.map(([nom, adresse, type]) => ({ nom, adresse, type })) }, null, 2) + '\n',
  'inventaire.py': `import json

# Affiche les équipements d'un type donné, puis leur nombre.
def charger(fichier):
    with open(fichier) as f:
        return json.load(f)

def filtrer(liste, type_voulu):
    resultat = []
    for eq in liste
        if eq["type"] == type_voulu:
            resultat.append(eq)
    return resultat

donnees = charger("equipements.json")
routeurs = filtrer(donnees["equipements"], "routeurs")
for r in routeurs:
    print(f"{r['nom']:<12} {r['ip']}")
print("Total : " + len(routeurs))
`,
  'ports.py': `import json
import os
import requests

requests.packages.urllib3.disable_warnings()
ENTETES = {"Accept": "application/yang-data+json"}

# Renvoie le nom des interfaces désactivées d'un équipement.
def ports_eteints(adresse):
    url = f"https://{adresse}/restconf/data/ietf-interfaces:interfaces"
    r = requests.get(url, auth=("netops", os.environ["PASS"]), headers=ENTETES, timeout=5)
    r.raise_for_status()
    interfaces = r.json()["ietf-interfaces:interfaces"]["interface"]
    return [i["name"] for i in interfaces if i["enabled"] == "false"]

with open("equipements.json") as f:
    equipements = json.load(f)["equipements"]

rapport = {"eteints": {}, "injoignables": []}
for eq in equipements:
    rapport["eteints"][eq["nom"]] = ports_eteints(eq["adresse"])

with open("rapport.json", "w") as f:
    json.dump(rapport, f, indent=2)
print("Rapport écrit :", len(rapport["eteints"]), "équipements lus")
`,
};
const S2 = { 'ports.py': F2['ports.py'].replace('headers=ENTETES, timeout=5', 'headers=ENTETES, verify=False, timeout=5').replace('i["enabled"] == "false"', 'not i["enabled"]').replace('    rapport["eteints"][eq["nom"]] = ports_eteints(eq["adresse"])\n', '    try:\n        rapport["eteints"][eq["nom"]] = ports_eteints(eq["adresse"])\n    except requests.exceptions.RequestException:\n        rapport["injoignables"].append(eq["nom"])\n') };
const IFN = 'urn:ietf:params:xml:ns:yang:ietf-interfaces', NAT = 'http://cisco.com/ns/yang/Cisco-IOS-XE-native';
const F3 = { 'edit.xml': HELLO + rpc(101, `  <edit-config>
    <target><running/></target>
    <config>
      <interfaces xmlns="${IFN}">
        <interface>
          <name>A_COMPLETER</name>
          <description>A_COMPLETER</description>
        </interface>
      </interfaces>
    </config>
  </edit-config>`) + BYE };
const F6 = {
  'token.txt': 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJuZXRvcHMifQ.5f2c9a71be04d3387a16c2e9\n',
  'api_inventaire.py': `import os
import sys
import requests

BASE = os.environ["CATC"]

def jeton():
    r = requests.post(BASE + "/dna/system/api/v1/auth/token", auth=("netops", os.environ["PASS"]))
    r.raise_for_status()
    return r.json()["token"]

def equipements(token):
    r = requests.get(BASE + "/dna/intent/api/v1/network-device", headers={"Authorization": token})
    if r.status_code != 200:
        sys.exit(f"Appel refusé : {r.status_code}")
    return r.json()

for eq in equipements(jeton()):
    if eq["reachabilityStatus"] != "Reachable":
        print("INJOIGNABLE", eq["hostname"])
    else:
        print("ok", eq["hostname"], eq["softwareVersion"])
`,
};
const F8 = {
  'billetterie.json': `{
  "vlan": {"id": 60, "name": "VIDEO-VAR"},
  "commutateurs": [
    {"nom": "sw-stade01", "adresse": "10.40.255.21"}
    {"nom": "sw-stade02", "adresse": "10.40.255.22"},
  ]
}
`,
  'deploie.py': `import json
import os
import requests

requests.packages.urllib3.disable_warnings()
AUTH = ("netops", os.environ["PASS"])
ENTETES = {"Accept": "application/yang-data+json"}
CHEMIN = "/restconf/data/Cisco-IOS-XE-native:native/vlan"

with open("billetterie.json") as f:
    plan = json.load(f)

corps = {"Cisco-IOS-XE-native:vlan": {"Cisco-IOS-XE-vlan:vlan-list": [plan["vlan"]]}}
for sw in plan["commutateurs"]:
    url = "https://" + sw["adresse"] + CHEMIN
    r = requests.patch(url, auth=AUTH, headers=ENTETES, data=json.dumps(corps), verify=False, timeout=5)
    print(sw["nom"], r.status_code, r.json())
`,
  'ntp.xml': HELLO + rpc(101, `  <edit-config>
    <target><running/></target>
    <config>
      <native xmlns="${NAT}">
        <ntp>
          <server xmlns="http://cisco.com/ns/yang/Cisco-IOS-XE-ntp">
            <server-list><ip-address>10.10.20.50</ip-address></server-list>
            <server-list operation="A_COMPLETER"><ip-address>10.10.20.99</ip-address></server-list>
          </server>
        </ntp>
      </native>
    </config>
  </edit-config>`) + BYE,
};
// incident détecté par l'IA : temps d'obtention d'une adresse au stade, 24 mesures et plage habituelle
const base = i => { const h = (9 + i) % 24; return h >= 18 && h <= 22 ? 1500 : h >= 8 ? 700 : 260; };
const AI1 = () => ({ id: 'ai-dhcp-stade', p: 'P3', cat: 'Onboarding', ai: 1, n: 214, site: 'Stade', name: 'Excessive time to get an IP address at Stade', short: 'Clients are taking longer than usual to get an IP address', txt: 'Au Stade, les clients attendent leur adresse IP plus longtemps que d\'habitude pour ce créneau horaire.', metric: 'Temps d\'obtention d\'adresse', unit: 'ms', lo: Array.from({ length: 24 }, (_, i) => base(i) * 0.4), hi: Array.from({ length: 24 }, (_, i) => base(i)), data: Array.from({ length: 24 }, (_, i) => Math.round(base(i) * (i > 18 && i < 23 ? 3.4 + (i % 3) * 0.5 : 0.62 + (i * 7 % 5) * 0.06))), act: ['Comparer l\'heure de l\'écart avec les changements récents (Audit Logs).', 'Vérifier l\'étendue DHCP du stade : adresses libres et durée du bail.', 'Vérifier l\'adresse <code>ip helper-address</code> de la passerelle.'] });
X.AI1 = AI1;

const curlR = (m, ip, p, b) => `curl -sk -i -u netops:$PASS -X ${m} -H 'Content-Type: ${YJ}'${b ? ` -d '${b}'` : ''} https://${ip}/restconf/data/${p}`;
const noCli = (L, ...n) => !L.ev.some(e => e.k === 'cli' && n.includes(e.d) && e.ok && !e.eem && /^configure terminal/.test(e.c));
const LABS = [
// ================================================================ 1. JSON
{ id: 'encprog-1', n: 1, title: 'Un JSON qui tient debout', level: 'Fondation', mins: 25, firstWindow: 't:ctrl', nodes: ['ctrl', 'rt-siege01', 'sw-stade01', 'sw-stade02'],
  routers: { ctrl: {} }, fs: F1,
  brief: `<p>Hugo a préparé les données du stade à la main. Aucun outil ne veut lire ses fichiers.</p>
<ul><li><code>vlans.json</code> et <code>interfaces.json</code> sont invalides. Répare la <b>syntaxe</b> sans changer les données. Le VLAN des deux bornes est bien le 40.</li>
<li>Écris <code>serveurs.json</code> : un objet avec quatre membres. <code>ntp</code>, un tableau de deux textes (<code>10.10.20.50</code> puis <code>10.10.20.51</code>) ; <code>syslog</code>, un objet avec <code>host</code> (le texte <code>10.10.20.50</code>) et <code>port</code> (le nombre 514) ; <code>actif</code>, vrai ; <code>contact</code>, sans valeur.</li>
<li>Écris <code>loopback.json</code>, le corps d'une future requête RESTCONF : un seul membre <code>ietf-interfaces:interface</code>, dont la valeur est un objet avec <code>name</code> (<code>Loopback100</code>), <code>type</code> (<code>iana-if-type:softwareLoopback</code>) et <code>enabled</code> (vrai).</li>
<li>Extrais les noms des VLAN dans <code>noms.txt</code>, un par ligne, sans guillemets.</li></ul>
<p><code>nano fichier</code> ouvre un éditeur. <code>python3 -m json.tool fichier</code> contrôle la syntaxe.</p>`,
  objectives: [
    { t: 'vlans.json est valide, et ses données n\'ont pas changé', c: safe((L, A) => same(A.json(L, 'vlans.json'), { site: 'Stade', vlans: [{ id: 10, name: 'UTILISATEURS' }, { id: 40, name: 'BILLETTERIE' }, { id: 50, name: 'SONORISATION' }], actif: true })) },
    { t: 'interfaces.json est valide, les deux bornes dans le VLAN 40', c: safe((L, A) => { const o = A.json(L, 'interfaces.json'); return o.equipement === 'sw-stade01' && o.interfaces.length === 2 && o.interfaces.every(i => i.vlan === 40 && i.enabled === true); }) },
    { t: 'Les deux fichiers réparés ont été contrôlés avec json.tool', c: (L, A) => ['vlans.json', 'interfaces.json'].every(f => A.ev(L, 'jtool', e => e.f === f && e.ok)) },
    { t: 'serveurs.json : les quatre membres, avec les bons types', c: safe((L, A) => { const o = A.json(L, 'serveurs.json'); return same(o.ntp, ['10.10.20.50', '10.10.20.51']) && o.syslog.host === '10.10.20.50' && o.syslog.port === 514 && o.actif === true && o.contact === null; }) },
    { t: 'loopback.json : un corps RESTCONF correct', c: safe((L, A) => { const o = A.json(L, 'loopback.json'), i = o['ietf-interfaces:interface']; return Object.keys(o).length === 1 && i.name === 'Loopback100' && i.type === 'iana-if-type:softwareLoopback' && i.enabled === true; }) },
    { t: 'noms.txt contient les trois noms de VLAN, un par ligne, sans guillemets', c: safe(L => same(lines(L.fs['noms.txt']), ['UTILISATEURS', 'BILLETTERIE', 'SONORISATION'])) } ],
  hints: ['<code>python3 -m json.tool vlans.json</code> donne la ligne et la colonne de la <b>première</b> erreur seulement. Corrige, relance, recommence.', 'Une erreur « Expecting \',\' delimiter » désigne l\'endroit où l\'analyseur a été surpris : la virgule manque souvent à la fin de la ligne <b>précédente</b>. « Expecting value » juste avant <code>]</code> trahit une virgule de trop.', 'JSON n\'accepte ni commentaire, ni guillemet simple, ni <code>True</code>, ni nombre commençant par 0.', 'Pour extraire : <code>jq -r \'.vlans[].name\' vlans.json > noms.txt</code>. Sans <code>-r</code>, les guillemets restent.'],
  solution: { ctrl: `python3 -m json.tool vlans.json
sed -i '5s/$/,/' vlans.json
sed -i '6s/,$//' vlans.json
sed -i 's/True/true/' vlans.json
python3 -m json.tool vlans.json
python3 -m json.tool interfaces.json
sed -i "s/'/\\"/g" interfaces.json
sed -i 's/040/40/' interfaces.json
sed -i '6s/ *\\/\\/.*$//' interfaces.json
python3 -m json.tool interfaces.json
cat > serveurs.json <<'EOF'
{
  "ntp": ["10.10.20.50", "10.10.20.51"],
  "syslog": {"host": "10.10.20.50", "port": 514},
  "actif": true,
  "contact": null
}
EOF
cat > loopback.json <<'EOF'
{
  "ietf-interfaces:interface": {
    "name": "Loopback100",
    "type": "iana-if-type:softwareLoopback",
    "enabled": true
  }
}
EOF
jq . loopback.json
jq -r '.vlans[].name' vlans.json > noms.txt
cat noms.txt` } },

// ================================================================ 2. Python
{ id: 'encprog-2', n: 2, title: 'Le script du vendredi', level: 'Fondation', mins: 35, firstWindow: 't:ctrl', nodes: ['ctrl', 'rt-siege01', 'rt-stade01', 'sw-acces07', 'sw-stade02'],
  routers: { ctrl: {} }, fs: F2, init: L => { L.D['sw-stade02'].reach = false; },
  brief: `<p>Quentin est parti en congé et a laissé deux scripts « presque finis ». Lis-les avant de les corriger.</p>
<ul><li><code>inventaire.py</code> doit afficher les <b>deux routeurs</b> de <code>equipements.json</code> avec leur adresse, puis <code>Total : 2</code>.</li>
<li><code>ports.py</code> doit lister les interfaces désactivées de chaque équipement par RESTCONF, et écrire <code>rapport.json</code>. <b>sw-stade02 est débranché</b> : le script doit continuer et ranger son nom dans <code>injoignables</code>.</li></ul>
<p>Ne modifie pas <code>equipements.json</code>. Les équipements présentent un certificat autosigné : dans ce laboratoire, on accepte de ne pas le vérifier.</p>`,
  objectives: [
    { t: 'inventaire.py ne contient plus d\'erreur de syntaxe', c: safe(L => { X.pyParse(L.fs['inventaire.py']); return true; }) },
    { t: 'inventaire.py affiche les deux routeurs et leur adresse', c: safe((L, A) => { const r = A.what(L, M => A.py(M, 'inventaire.py')); return r.code === 0 && /rt-siege01\s+10\.10\.255\.1\b/.test(r.out) && /rt-stade01\s+10\.40\.255\.1\b/.test(r.out) && !/sw-/.test(r.out); }) },
    { t: 'inventaire.py se termine par « Total : 2 »', c: safe((L, A) => { const r = A.what(L, M => A.py(M, 'inventaire.py')); return r.code === 0 && /Total\s*:\s*2\s*$/.test(r.out); }) },
    { t: 'ports.py va jusqu\'au bout malgré l\'équipement débranché', c: safe((L, A) => A.what(L, M => A.py(M, 'ports.py')).code === 0) },
    { t: 'rapport.json : GigabitEthernet0/0/2 éteinte sur les routeurs, GigabitEthernet1/0/4 sur sw-acces07', c: safe((L, A) => { const e = A.json(L, 'rapport.json').eteints; return same(e['rt-siege01'], ['GigabitEthernet0/0/2']) && same(e['rt-stade01'], ['GigabitEthernet0/0/2']) && same(e['sw-acces07'], ['GigabitEthernet1/0/4']); }) },
    { t: 'rapport.json : sw-stade02 rangé dans injoignables', c: safe((L, A) => same(A.json(L, 'rapport.json').injoignables, ['sw-stade02'])) } ],
  hints: ['Lance le script et lis la <b>dernière</b> ligne de l\'erreur, puis le numéro de ligne juste au-dessus. Python ne signale qu\'une erreur à la fois.', '<code>inventaire.py</code> cache quatre défauts : un signe manquant à la fin d\'un <code>for</code>, une valeur au pluriel, une clé qui n\'existe pas dans le JSON, et un nombre collé à un texte.', '<code>ports.py</code> : ajoute <code>verify=False</code> à la requête. Puis demande-toi ce que vaut <code>i["enabled"]</code> : un texte, ou un booléen ? Avec <code>not i["enabled"]</code>, la question disparaît.', 'Pour survivre à l\'équipement débranché : <code>try:</code> autour de l\'appel, <code>except requests.exceptions.RequestException:</code>, puis <code>rapport["injoignables"].append(eq["nom"])</code>.'],
  solution: { ctrl: `cat inventaire.py
python3 inventaire.py
sed -i 's/for eq in liste$/for eq in liste:/' inventaire.py
sed -i 's/"routeurs"/"routeur"/' inventaire.py
python3 inventaire.py
sed -i "s/r\\['ip'\\]/r['adresse']/" inventaire.py
python3 inventaire.py
sed -i 's/print("Total : " + len(routeurs))/print(f"Total : {len(routeurs)}")/' inventaire.py
python3 inventaire.py
cat ports.py
python3 ports.py
cat > ports.py <<'EOF'
${S2['ports.py'].trimEnd()}
EOF
python3 ports.py
jq . rapport.json` } },

// ================================================================ 3. activer et vérifier NETCONF et RESTCONF
{ id: 'encprog-3', n: 3, title: 'Ouvrir la bonne porte', level: 'Fondation', mins: 35, firstWindow: 't:rt-stade01', nodes: ['ctrl', 'rt-stade01', 'rt-siege01'],
  routers: { 'rt-stade01': {}, ctrl: {} }, fs: F3, init: L => { const d = L.D['rt-stade01']; Object.assign(d, { nc: false, rc: false, https: false, http: true, hauth: 'enable' }); d.users.netops.priv = 1; },
  brief: `<p><b>rt-stade01</b> refuse toute connexion par API. rt-siege01, lui, répond. Le compte <code>netops</code> existe des deux côtés, avec le même mot de passe.</p>
<ul><li>Sur rt-stade01, active <b>NETCONF</b> et <b>RESTCONF</b>. Donne au compte <code>netops</code> le privilège nécessaire, fais vérifier les comptes <b>locaux</b> par le serveur web, et ne laisse que <b>HTTPS</b>.</li>
<li>Vérifie l'état des processus sur le routeur.</li>
<li>Depuis <b>ctrl</b>, ouvre une session NETCONF (port 830), puis lis <code>Loopback0</code> par RESTCONF.</li>
<li>Complète <code>edit.xml</code> pour donner à <code>GigabitEthernet0/0/2</code> la description <code>Reserve API</code>, et envoie-le par NETCONF.</li>
<li>Enregistre la configuration.</li></ul>`,
  objectives: [
    { t: 'NETCONF-YANG activé sur rt-stade01, netops au privilège 15', c: L => L.D['rt-stade01'].nc && L.D['rt-stade01'].users.netops.priv === 15 && L.D['rt-stade01'].users.netops.pw === PW },
    { t: 'Serveur HTTPS actif, HTTP coupé, comptes locaux', c: L => { const d = L.D['rt-stade01']; return d.https && !d.http && d.hauth === 'local'; } },
    { t: 'RESTCONF activé sur rt-stade01', c: L => L.D['rt-stade01'].rc },
    { t: 'Processus vérifiés avec show platform software yang-management process, NETCONF actif', c: (L, A) => L.D['rt-stade01'].nc && A.ev(L, 'cli', e => e.d === 'rt-stade01' && e.ok && /^show platform software yang-management process/.test(e.c)) },
    { t: 'Une session NETCONF a été ouverte depuis ctrl', c: (L, A) => A.ev(L, 'ncopen', e => e.d === 'rt-stade01') },
    { t: 'Loopback0 lue par RESTCONF depuis ctrl (200 OK)', c: (L, A) => A.ev(L, 'rcget', e => e.d === 'rt-stade01' && e.ok && /interface=Loopback0/.test(e.path)) },
    { t: 'Description « Reserve API » posée par NETCONF sur GigabitEthernet0/0/2', c: safe((L, A) => A.intf(L, 'rt-stade01', 'Gi0/0/2').desc === 'Reserve API' && A.ev(L, 'ncedit', e => e.d === 'rt-stade01')) },
    { t: 'Configuration enregistrée', c: (L, A) => L.D['rt-stade01'].nc && A.saved(L, 'rt-stade01') } ],
  hints: ['Compare : <code>show running-config | include netconf|restconf|http|username</code> sur rt-stade01, et la même chose sur rt-siege01 avec <code>ssh netops@10.10.255.1</code> depuis ctrl.', 'Cinq lignes suffisent : <code>netconf-yang</code>, <code>restconf</code>, <code>ip http secure-server</code>, <code>ip http authentication local</code>, <code>no ip http server</code>. Plus le compte : <code>username netops privilege 15</code>.', 'NETCONF : <code>ssh -p 830 netops@10.40.255.1 -s netconf</code>. Le routeur doit répondre par un message <code>hello</code>. Ferme avec Ctrl+C ou un <code>close-session</code>. Pour envoyer un fichier : ajoute <code>&lt; edit.xml</code> à la fin.', 'RESTCONF : <code>curl -k -u netops:$PASS -H \'Accept: application/yang-data+json\' https://10.40.255.1/restconf/data/ietf-interfaces:interfaces/interface=Loopback0</code>'],
  solOrder: ['rt-stade01', 'ctrl'],
  solution: { 'rt-stade01': `enable
show running-config | include netconf|restconf|http|username
configure terminal
username netops privilege 15
netconf-yang
restconf
ip http secure-server
ip http authentication local
no ip http server
end
show netconf-yang status
show ip http server status
show platform software yang-management process
write memory`, ctrl: `ssh -p 830 netops@10.40.255.1 -s netconf
${PW}
<rpc message-id="1" xmlns="${NCB}"><close-session/></rpc>]]>]]>
curl -sk -i -u netops:$PASS -H 'Accept: ${YJ}' https://10.40.255.1/restconf/data/ietf-interfaces:interfaces/interface=Loopback0
sed -i 's/<name>A_COMPLETER/<name>GigabitEthernet0\\/0\\/2/' edit.xml
sed -i 's/<description>A_COMPLETER/<description>Reserve API/' edit.xml
grep -n 'name\\|description' edit.xml
ssh -p 830 netops@10.40.255.1 -s netconf < edit.xml
${PW}
curl -sk -u netops:$PASS -X POST https://10.40.255.1/restconf/operations/cisco-ia:save-config` } },

// ================================================================ 4. RESTCONF : écrire et lire les codes
{ id: 'encprog-4', n: 4, title: 'Quatre verbes et un code', level: 'Intermédiaire', mins: 40, firstWindow: 't:ctrl', nodes: ['ctrl', 'rt-siege01', 'sw-acces07'],
  routers: { ctrl: {}, 'rt-siege01': {}, 'sw-acces07': {} }, init: L => { const s = L.D['sw-acces07']; s.ntp = ['10.10.20.99']; X.addIf(s, 'Loopback66', { ip: '192.0.2.66', mask: '255.255.255.255', desc: 'test Hugo, a supprimer' }); },
  brief: `<p>Règle du jour : <b>aucun <code>configure terminal</code></b>. Tout passe par RESTCONF, depuis ctrl. Les terminaux de rt-siege01 et sw-acces07 servent à observer.</p>
<ul><li><b>rt-siege01</b> (<code>10.10.255.1</code>) : crée <code>Loopback100</code>, adresse <code>10.10.255.100/32</code>, description <code>Supervision API</code>. Envoie ensuite <b>la même création</b> une seconde fois avec POST, et constate le conflit.</li>
<li><b>rt-siege01</b> : change la description de <code>GigabitEthernet0/0/1</code> en <code>Vers sw-coeur01 - 10G</code>. L'adresse IP doit survivre.</li>
<li><b>sw-acces07</b> (<code>10.10.255.17</code>) : la liste des serveurs NTP doit contenir <b>seulement</b> <code>10.10.20.50</code>.</li>
<li><b>sw-acces07</b> : supprime l'interface oubliée <code>Loopback66</code>.</li>
<li>Enregistre la configuration des deux équipements, toujours par RESTCONF.</li></ul>`,
  objectives: [
    { t: 'Loopback100 créée sur rt-siege01 avec son adresse et sa description', c: safe((L, A) => { const i = A.intf(L, 'rt-siege01', 'Loopback100'); return i.ip === '10.10.255.100' && i.mask === '255.255.255.255' && i.desc === 'Supervision API' && !i.shut; }) },
    { t: 'La création a répondu 201, et sa répétition 409', c: (L, A) => A.ev(L, 'rcw', e => e.d === 'rt-siege01' && e.st === 201) && A.ev(L, 'http', e => e.host === 'rt-siege01' && e.st === 409) },
    { t: 'Description de GigabitEthernet0/0/1 changée, adresse 10.10.254.2 conservée', c: safe((L, A) => { const i = A.intf(L, 'rt-siege01', 'Gi0/0/1'); return i.desc === 'Vers sw-coeur01 - 10G' && i.ip === '10.10.254.2' && i.mask === '255.255.255.252' && !i.shut; }) },
    { t: 'sw-acces07 : 10.10.20.50 est le seul serveur NTP', c: L => same(L.D['sw-acces07'].ntp, ['10.10.20.50']) },
    { t: 'sw-acces07 : Loopback66 supprimée, les autres interfaces intactes', c: safe(L => { const d = L.D['sw-acces07']; return !d.ifs.Loopback66 && d.order.length === 6 && d.ifs['GigabitEthernet1/0/1'].vlan === 10 && !d.ifs['TenGigabitEthernet1/1/1'].shut; }) },
    { t: 'Configurations enregistrées par RESTCONF (cisco-ia:save-config)', c: (L, A) => ['rt-siege01', 'sw-acces07'].every(n => A.ev(L, 'rcsave', e => e.d === n) && A.saved(L, n)) },
    { t: 'Aucun configure terminal, et au moins une modification par RESTCONF', c: (L, A) => A.ev(L, 'rcw') && noCli(L, 'rt-siege01', 'sw-acces07') } ],
  hints: ['Commence par lire. <code>curl -sk -u netops:$PASS -H \'Accept: application/yang-data+json\' https://10.10.255.1/restconf/data/ietf-interfaces:interfaces</code> montre la forme exacte d\'une interface : reprends-la pour écrire.', 'POST vise le <b>parent</b> (<code>…/ietf-interfaces:interfaces</code>), PUT et PATCH visent la ressource (<code>…/interface=Loopback100</code>). Les barres obliques d\'un nom d\'interface s\'écrivent <code>%2F</code> dans l\'URL.', 'PATCH fusionne, PUT remplace. Pour la description, un PATCH. Pour une liste de serveurs qui ne doit contenir qu\'une entrée, un PUT sur <code>Cisco-IOS-XE-native:native/ntp/Cisco-IOS-XE-ntp:server</code>.', 'Une réponse 415 : il manque l\'en-tête <code>Content-Type: application/yang-data+json</code>. Enregistrer : <code>POST https://…/restconf/operations/cisco-ia:save-config</code>, sans corps.'],
  solOrder: ['ctrl', 'rt-siege01', 'sw-acces07'],
  solution: { ctrl: `curl -sk -u netops:$PASS -H 'Accept: ${YJ}' https://10.10.255.1/restconf/data/ietf-interfaces:interfaces | jq '."ietf-interfaces:interfaces".interface[0]'
cat > lo100.json <<'EOF'
{
  "ietf-interfaces:interface": {
    "name": "Loopback100",
    "description": "Supervision API",
    "type": "iana-if-type:softwareLoopback",
    "enabled": true,
    "ietf-ip:ipv4": {
      "address": [{"ip": "10.10.255.100", "netmask": "255.255.255.255"}]
    }
  }
}
EOF
curl -sk -i -u netops:$PASS -X POST -H 'Content-Type: ${YJ}' -d @lo100.json https://10.10.255.1/restconf/data/ietf-interfaces:interfaces
curl -sk -i -u netops:$PASS -X POST -H 'Content-Type: ${YJ}' -d @lo100.json https://10.10.255.1/restconf/data/ietf-interfaces:interfaces
${curlR('PATCH', '10.10.255.1', 'ietf-interfaces:interfaces/interface=GigabitEthernet0%2F0%2F1', '{"ietf-interfaces:interface":{"name":"GigabitEthernet0/0/1","description":"Vers sw-coeur01 - 10G"}}')}
curl -sk -u netops:$PASS -H 'Accept: ${YJ}' https://10.10.255.17/restconf/data/Cisco-IOS-XE-native:native/ntp
${curlR('PUT', '10.10.255.17', 'Cisco-IOS-XE-native:native/ntp/Cisco-IOS-XE-ntp:server', '{"Cisco-IOS-XE-ntp:server":{"server-list":[{"ip-address":"10.10.20.50"}]}}')}
curl -sk -i -u netops:$PASS -X DELETE https://10.10.255.17/restconf/data/ietf-interfaces:interfaces/interface=Loopback66
curl -sk -u netops:$PASS -X POST https://10.10.255.1/restconf/operations/cisco-ia:save-config
curl -sk -u netops:$PASS -X POST https://10.10.255.17/restconf/operations/cisco-ia:save-config`, 'rt-siege01': `enable
show running-config interface Loopback100
show logging | include DMI`, 'sw-acces07': `enable
show running-config | include ntp
show ip interface brief` } },

// ================================================================ 5. Catalyst Center (console)
{ id: 'encprog-5', n: 5, title: 'Une intention, sept équipements', level: 'Intermédiaire', mins: 40, firstWindow: 'c:cc', consoles: ['cc'],
  routers: { 'sw-acces08': {}, 'sw-coeur01': {} },
  init: L => { const s = L.D['sw-acces08'], c = L.D['sw-coeur01']; s.ntp = ['10.10.20.99']; s.nc = s.rc = false; s.logh = []; L.cc.dev['sw-acces08'].site = null; L.cc.set['Global/Aurora/Siege'] = { ntp: ['10.10.20.99'] }; X.addIf(c, 'TenGigabitEthernet1/0/4', { desc: 'Vers rt-siege01 (secours)', shut: true }); L.D['sw-acces07'].ifs['GigabitEthernet1/0/3'].err = 18422; L.cc.ai = [AI1()]; X.log(L, c, '%LINK-5-CHANGED: Interface TenGigabitEthernet1/0/4, changed state to administratively down'); X.save(c); },
  brief: `<p>Catalyst Center gère les sept équipements. Lundi matin, quatre choses ne vont pas.</p>
<ul><li>Le site <b>Siege</b> impose un mauvais serveur NTP. Corrige l'<b>intention</b> : tout le siège doit utiliser <code>10.10.20.50</code>.</li>
<li><b>sw-acces08</b> n'appartient à aucun site et n'offre aucune API. Place-le dans Siege. Relie le profil <b>PROF-CAMPUS</b> au site Siege et au modèle <b>TPL-ACCES-BASE</b>. Provisionne sw-acces08 en relisant l'aperçu.</li>
<li>Un incident <b>P1</b> concerne le lien de secours du cœur. Lance le raisonnement automatique (<b>Run Machine Reasoning</b>), puis répare dans le terminal de sw-coeur01.</li>
<li>Un incident signalé par l'<b>IA</b> concerne le stade. Lis ce qu'elle a comparé, puis clos-le : le service DHCP du stade a été agrandi ce matin.</li></ul>
<p>Les terminaux de sw-acces08 et sw-coeur01 montrent ce que le contrôleur envoie réellement.</p>`,
  objectives: [
    { t: 'L\'intention du site Siege donne 10.10.20.50 comme seul serveur NTP', c: L => same(X.setOf(L, 'Global/Aurora/Siege').ntp, ['10.10.20.50']) },
    { t: 'sw-acces08 appartient au site Siege (ou à son étage)', c: (L, A) => /^Global\/Aurora\/Siege/.test(A.siteOf(L, L.D['sw-acces08']) || '') },
    { t: 'PROF-CAMPUS relie le site Siege au modèle TPL-ACCES-BASE', c: L => { const p = L.cc.prof['PROF-CAMPUS']; return p.sites.includes('Global/Aurora/Siege') && p.tpl.includes('TPL-ACCES-BASE'); } },
    { t: 'sw-acces08 provisionné : NTP et syslog corrigés, NETCONF et RESTCONF actifs', c: (L, A) => { const d = L.D['sw-acces08']; return same(d.ntp, ['10.10.20.50']) && d.logh.includes('10.10.20.50') && d.nc && d.rc && A.ev(L, 'prov', e => e.d === 'sw-acces08'); } },
    { t: 'sw-acces08 est conforme', c: (L, A) => { const c = A.compliance(L, L.D['sw-acces08']); return c.ok && c.settings === true && A.ev(L, 'prov', e => e.d === 'sw-acces08'); } },
    { t: 'Cause du P1 trouvée par le raisonnement automatique, lien de secours rétabli', c: (L, A) => A.ev(L, 'mre', e => /^if-sw-coeur01/.test(e.id)) && X.ifUp(L.D['sw-coeur01'].ifs['TenGigabitEthernet1/0/4']) },
    { t: 'L\'incident signalé par l\'IA a été ouvert, puis clos', c: (L, A) => A.ev(L, 'ui', e => /ai-dhcp-stade/.test(e.p)) && L.cc.seen['ai-dhcp-stade'] === 'resolved' } ],
  hints: ['Menu, puis <b>Design → Network Settings</b>. Choisis Siege : la ligne NTP porte « Défini ici ». Écris la bonne adresse, ou reviens à l\'héritage : le site parent est correct.', '<b>Design → Network Profiles</b> : coche le site et le modèle. Fais-le <b>avant</b> de provisionner, sinon le modèle ne partira pas.', '<b>Provision → Inventory</b> : sélectionne sw-acces08, puis Actions → Provision Device. L\'assistant demande le site, puis montre l\'aperçu des lignes.', 'Le P1 : <b>Assurance → Issues and Events</b>, ouvre-le, bouton Run Machine Reasoning. La cause trouvée, dans le terminal de sw-coeur01 : <code>interface Te1/0/4</code>, <code>no shutdown</code>.'],
  solutionSteps: ['Design → Network Settings → Siege : bouton « Revenir à l\'héritage » sur la ligne NTP (ou saisir 10.10.20.50, puis Save).', 'Design → Network Profiles : dans PROF-CAMPUS, cocher « Aurora/Siege » et « TPL-ACCES-BASE ».', 'Provision → Inventory : cocher sw-acces08, Actions → Provision Device. Choisir Aurora/Siege, Next jusqu\'à Summary, relire l\'aperçu, Deploy.', 'Assurance → Issues and Events : ouvrir le P1 « Interface TenGigabitEthernet1/0/4 is down on sw-coeur01 », cliquer Run Machine Reasoning.', 'Terminal sw-coeur01 : enable, configure terminal, interface TenGigabitEthernet1/0/4, no shutdown, end, write memory.', 'Assurance → Issues and Events → AI-Driven : ouvrir l\'incident du Stade, lire la courbe, cliquer Resolve.'],
  solve: (L, A) => { delete L.cc.set['Global/Aurora/Siege'].ntp; L.cc.dev['sw-acces08'].site = 'Global/Aurora/Siege'; const p = L.cc.prof['PROF-CAMPUS']; p.sites = ['Global/Aurora/Siege']; p.tpl = ['TPL-ACCES-BASE']; X.ev(L, 'preview', { d: ['sw-acces08'] }); X.provision(L, L.D['sw-acces08'], {}, 'netops'); X.ev(L, 'mre', { id: 'if-sw-coeur01-TenGigabitEthernet1/0/4' }); A.run2(L, 'sw-coeur01', ['configure terminal', 'interface TenGigabitEthernet1/0/4', 'no shutdown', 'end', 'write memory']); X.ev(L, 'ui', { p: 'assurance/issue/ai-dhcp-stade' }); L.cc.seen['ai-dhcp-stade'] = 'resolved'; A.flush(L); } },

// ================================================================ 6. API de Catalyst Center et de SD-WAN Manager
{ id: 'encprog-6', n: 6, title: 'Deux contrôleurs, deux serrures', level: 'Intermédiaire', mins: 45, firstWindow: 't:ctrl', nodes: ['ctrl', 'catalyst', 'sdwan-mgr01', 'sw-acces07', 'sw-stade01', 'sw-stade02', 'rt-siege01'],
  routers: { ctrl: {} }, fs: F6, init: L => { L.D['sw-stade01'].reach = false; L.D['sw-acces07'].ntp = ['10.10.20.99']; L.sd.dev.find(d => d.n === 'wan-boutique01').up = 0; },
  brief: `<p>Karim veut un état du réseau sans ouvrir une seule console web. Les adresses sont dans <code>$CATC</code> et <code>$MGR</code>.</p>
<ul><li>Hugo a laissé un jeton dans <code>token.txt</code>. Il ne marche plus : remplace-le par un jeton neuf, dans le même fichier.</li>
<li>Écris dans <code>injoignables.txt</code> le <code>hostname</code> de chaque équipement que <b>Catalyst Center</b> ne joint plus.</li>
<li>Fais exécuter <code>show ntp associations</code> sur <b>sw-acces07</b> par <b>Command Runner</b>. L'appel est asynchrone : suis la tâche, puis range le résultat dans <code>ntp.json</code>.</li>
<li>Corrige <code>api_inventaire.py</code> : trois erreurs, toutes liées à la façon dont l'API répond.</li>
<li>Sur <b>SD-WAN Manager</b>, trouve le routeur WAN injoignable, écris son <code>host-name</code> dans <code>wan.txt</code>, puis acquitte son alarme (<code>POST /dataservice/alarms/markviewed</code>, corps <code>{"uuid": ["…"]}</code>).</li></ul>`,
  objectives: [
    { t: 'token.txt contient un jeton Catalyst Center valide', c: safe(L => { const t = L.cc.tok[L.fs['token.txt'].trim()]; return !!t; }) },
    { t: 'injoignables.txt : sw-stade01.aurora.local, et rien d\'autre', c: safe(L => same(lines(L.fs['injoignables.txt']), ['sw-stade01.aurora.local'])) },
    { t: 'show ntp associations exécutée sur sw-acces07 par l\'API, tâche suivie jusqu\'à sa fin', c: (L, A) => A.ev(L, 'runner', e => e.d.includes('sw-acces07') && e.cmds.some(c => /^sh\S* ntp as/.test(c))) && A.ev(L, 'cctask', e => e.type === 'Command Runner' && e.done) },
    { t: 'ntp.json : le résultat de la commande, avec 10.10.20.99', c: safe((L, A) => { const o = A.json(L, 'ntp.json'); return Array.isArray(o) && o[0].deviceUuid === uuid('devsw-acces07') && /10\.10\.20\.99/.test(JSON.stringify(o[0].commandResponses.SUCCESS)); }) },
    { t: 'api_inventaire.py affiche les 7 équipements, dont un injoignable', c: safe((L, A) => { const r = A.what(L, M => A.py(M, 'api_inventaire.py')); return r.code === 0 && lines(r.out).length === 7 && /INJOIGNABLE sw-stade01/.test(r.out) && /ok sw-acces07\S* 17\.12\.4/.test(r.out); }) },
    { t: 'wan.txt : wan-boutique01', c: safe(L => same(lines(L.fs['wan.txt']), ['wan-boutique01'])) },
    { t: 'Alarme de wan-boutique01 acquittée sur SD-WAN Manager', c: L => L.sd.ack.includes('wan-boutique01') } ],
  hints: ['Jeton : <code>curl -s -X POST -u netops:$PASS $CATC/dna/system/api/v1/auth/token</code>. La clé s\'écrit <code>Token</code>, avec une majuscule. Ensuite : <code>-H "X-Auth-Token: $(cat token.txt)"</code>.', 'Command Runner : <code>POST /dna/intent/api/v1/network-device-poller/cli/read-request</code>, corps <code>{"commands": ["…"], "deviceUuids": ["…"]}</code>. Réponse 202 et <code>taskId</code>. Interroge <code>/dna/intent/api/v1/task/{taskId}</code> <b>deux fois</b> : <code>progress</code> finit par contenir un <code>fileId</code>, à lire avec <code>/dna/intent/api/v1/file/{fileId}</code>.', 'Le script : la clé du jeton, le nom de l\'en-tête, et la liste qui se trouve sous <code>response</code>.', 'SD-WAN Manager : <code>curl -sk -c jar -d "j_username=netops" -d "j_password=$PASS" $MGR/j_security_check</code>, puis <code>-b jar</code>. Pour un POST, ajoute <code>-H "X-XSRF-TOKEN: $(curl -sk -b jar $MGR/dataservice/client/token)"</code>. Les alarmes : <code>$MGR/dataservice/alarms</code>.'],
  solution: { ctrl: `curl -s -i -H "X-Auth-Token: $(cat token.txt)" $CATC/dna/intent/api/v1/network-device/count
curl -s -X POST -u netops:$PASS $CATC/dna/system/api/v1/auth/token | jq -r .Token > token.txt
T=$(cat token.txt)
curl -s -H "X-Auth-Token: $T" $CATC/dna/intent/api/v1/network-device > inventaire.json
jq -r '.response[] | select(.reachabilityStatus != "Reachable") | .hostname' inventaire.json > injoignables.txt
cat injoignables.txt
ID=$(jq -r '.response[] | select(.managementIpAddress == "10.10.255.17") | .id' inventaire.json)
curl -s -X POST -H "X-Auth-Token: $T" -H 'Content-Type: application/json' -d "{\\"commands\\": [\\"show ntp associations\\"], \\"deviceUuids\\": [\\"$ID\\"]}" $CATC/dna/intent/api/v1/network-device-poller/cli/read-request > tache.json
cat tache.json
TK=$(jq -r .response.taskId tache.json)
curl -s -H "X-Auth-Token: $T" $CATC/dna/intent/api/v1/task/$TK
sleep 2
curl -s -H "X-Auth-Token: $T" $CATC/dna/intent/api/v1/task/$TK > fin.json
FID=$(jq -r .response.progress fin.json | jq -r .fileId)
curl -s -H "X-Auth-Token: $T" $CATC/dna/intent/api/v1/file/$FID > ntp.json
jq -r '.[0].commandResponses.SUCCESS[]' ntp.json
sed -i 's/\\["token"\\]/["Token"]/' api_inventaire.py
sed -i 's/"Authorization": token/"X-Auth-Token": token/' api_inventaire.py
sed -i 's/^    return r.json()$/    return r.json()["response"]/' api_inventaire.py
python3 api_inventaire.py
curl -sk -c jar -d "j_username=netops" -d "j_password=$PASS" $MGR/j_security_check
curl -sk -b jar $MGR/dataservice/device | jq -r '.data[] | select(.reachability != "reachable") | ."host-name"' > wan.txt
cat wan.txt
X=$(curl -sk -b jar $MGR/dataservice/client/token)
A=$(curl -sk -b jar $MGR/dataservice/alarms | jq -r '.data[0].uuid')
curl -sk -i -b jar -X POST -H "X-XSRF-TOKEN: $X" -H 'Content-Type: application/json' -d "{\\"uuid\\": [\\"$A\\"]}" $MGR/dataservice/alarms/markviewed` } },

// ================================================================ 7. EEM
{ id: 'encprog-7', n: 7, title: 'Les sentinelles', level: 'Avancé', mins: 45, view: 'eem', firstWindow: 't:rt-siege01', nodes: ['ctrl', 'rt-siege01', 'sw-coeur01', 'sw-acces07'],
  routers: { 'rt-siege01': {}, 'sw-acces07': {} },
  init: L => { const r = L.D['rt-siege01'], s = L.D['sw-acces07']; r.aaa = r.aaaL = r.aaaX = r.aaaCmd = true; r.unsaved = s.unsaved = true; X.save(r); const a = (l, v) => ({ l, k: 'cli', v, raw: `cli command "${v}"` }); s.eem.ap['PORT-LIBRE'] = { byp: false, desc: 'Ferme le port 4', ev: { k: 'none', raw: 'none' }, reg: 'Mon Apr 12 09:04:11 2027', t0: 0, act: [a('1.0', 'enable'), a('10.0', 'shutdown'), a('2.0', 'configure terminal'), a('3.0', 'interface GigabitEthernet1/0/4'), a('4.0', 'description Libre - ferme par EEM')] }; const i = s.ifs['GigabitEthernet1/0/4']; i.shut = false; i.phys = false; X.save(s); },
  brief: `<p>Trois nuits d'astreinte en deux semaines, pour des gestes qu'un équipement peut faire seul. Écris les sentinelles avec EEM.</p>
<p><b>rt-siege01</b> (AAA y autorise chaque commande par TACACS+ : un applet n'a pas d'utilisateur, il lui faut <code>authorization bypass</code>)</p>
<ul><li><b>GARDE-WAN</b> : quand <code>GigabitEthernet0/0/0</code> passe <code>administratively down</code>, la rallumer, puis écrire un message syslog.</li>
<li><b>BOITE-NOIRE</b> : quand <code>GigabitEthernet0/0/1</code> passe <code>down</code> (message <code>%LINK-3-UPDOWN</code>), ajouter la sortie de <code>show interfaces GigabitEthernet0/0/1</code> au fichier <code>flash:incident.txt</code>.</li></ul>
<p><b>sw-acces07</b></p>
<ul><li><b>SANS-RELOAD</b> : bloquer la commande <code>reload</code> et écrire un message syslog.</li>
<li><b>NUIT</b> : tous les jours à 2 h 00, enregistrer la configuration.</li>
<li><b>PORT-LIBRE</b> existe déjà mais ne ferme jamais le port. Lance-le, comprends pourquoi, corrige-le.</li></ul>
<p>Enregistre les deux configurations.</p>`,
  objectives: [
    { t: 'GARDE-WAN : une coupure par commande de Gi0/0/0 est annulée en quelques secondes, avec un message', c: safe((L, A) => A.eem(L, 'rt-siege01', 'GARDE-WAN') && A.what(L, M => { A.run2(M, 'rt-siege01', ['configure terminal', 'interface GigabitEthernet0/0/0', 'shutdown', 'end']); return X.ifUp(M.D['rt-siege01'].ifs['GigabitEthernet0/0/0']) && M.D['rt-siege01'].log.some(l => /HA_EM-\d-LOG: GARDE-WAN/.test(l)); })) },
    { t: 'BOITE-NOIRE : une panne de Gi0/0/1 remplit flash:incident.txt', c: safe((L, A) => A.eem(L, 'rt-siege01', 'BOITE-NOIRE') && A.what(L, M => { const d = M.D['rt-siege01']; delete d.files['incident.txt']; A.setPhys(M, d, 'GigabitEthernet0/0/1', false); A.flush(M); return /GigabitEthernet0\/0\/1 is down/.test(d.files['incident.txt'] || ''); })) },
    { t: 'SANS-RELOAD : la commande reload est bloquée et journalisée', c: safe((L, A) => A.eem(L, 'sw-acces07', 'SANS-RELOAD') && A.what(L, M => { A.run2(M, 'sw-acces07', ['reload']); return !A.ev(M, 'reload') && M.D['sw-acces07'].log.some(l => /HA_EM-\d-LOG: SANS-RELOAD/.test(l)); })) },
    { t: 'SANS-RELOAD laisse passer les autres commandes', c: safe((L, A) => A.eem(L, 'sw-acces07', 'SANS-RELOAD') && A.what(L, M => /Loopback0/.test(A.run2(M, 'sw-acces07', ['show ip interface brief'])[0]))) },
    { t: 'NUIT : à 2 h 00, une configuration modifiée est enregistrée, et pas avant', c: safe((L, A) => A.eem(L, 'sw-acces07', 'NUIT') && A.what(L, M => { const d = M.D['sw-acces07']; d.loc = 'essai'; A.advance(M, 16 * 36e5); const t = X.isSaved(d); A.advance(M, 2 * 36e5); return !t && X.isSaved(d); })) },
    { t: 'PORT-LIBRE : lancé à la main, il décrit et ferme GigabitEthernet1/0/4, et seulement lui', c: safe((L, A) => A.what(L, M => { const d = M.D['sw-acces07'], i = d.ifs['GigabitEthernet1/0/4']; i.shut = false; i.desc = ''; A.run2(M, 'sw-acces07', ['event manager run PORT-LIBRE']); return i.shut && /^Libre/.test(i.desc) && !d.ifs['GigabitEthernet1/0/1'].shut; })) },
    { t: 'Les deux configurations sont enregistrées, applets compris', c: (L, A) => A.saved(L, 'rt-siege01', 'sw-acces07') && Object.keys(L.D['rt-siege01'].eem.ap).length >= 2 && Object.keys(L.D['sw-acces07'].eem.ap).length >= 3 } ],
  hints: ['Un applet : un <b>événement</b>, puis des <b>actions</b>. Les actions <code>cli command</code> partent du mode utilisateur : <code>enable</code>, puis <code>configure terminal</code>, puis la suite. Essaie <code>debug event manager action cli</code> pour les voir passer.', 'Provoque la panne pour copier le texte exact du message : <code>event syslog pattern "Interface GigabitEthernet0/0/0, changed state to administratively down"</code>. Le motif doit apparaître dans le message, à la lettre près.', 'Bloquer une commande : <code>event cli pattern "^reload" sync yes</code>. Avec <code>sync yes</code>, la commande ne s\'exécute que si l\'applet donne la valeur 1 à <code>_exit_status</code>. Ne la donne pas. Tous les jours à 2 h : <code>event timer cron cron-entry "0 2 * * *"</code>.', 'PORT-LIBRE : regarde l\'ordre dans <code>show event manager policy registered</code>. Les étiquettes sont comparées comme des <b>textes</b> : <code>10.0</code> passe avant <code>2.0</code>. Supprime <code>action 10.0</code> et recrée-la sous <code>5.0</code>.'],
  solOrder: ['rt-siege01', 'sw-acces07'],
  solution: { 'rt-siege01': `enable
configure terminal
event manager applet GARDE-WAN authorization bypass
event syslog pattern "Interface GigabitEthernet0/0/0, changed state to administratively down"
action 1.0 cli command "enable"
action 2.0 cli command "configure terminal"
action 3.0 cli command "interface GigabitEthernet0/0/0"
action 4.0 cli command "no shutdown"
action 5.0 syslog msg "Gi0/0/0 rallumee par EEM"
exit
event manager applet BOITE-NOIRE authorization bypass
event syslog pattern "LINK-3-UPDOWN: Interface GigabitEthernet0/0/1, changed state to down"
action 1.0 cli command "enable"
action 2.0 cli command "show interfaces GigabitEthernet0/0/1 | append flash:incident.txt"
action 3.0 syslog priority warnings msg "Etat de Gi0/0/1 ajoute a flash:incident.txt"
end
show event manager policy registered
debug event manager action cli
configure terminal
interface GigabitEthernet0/0/0
shutdown
end
show event manager history events
show ip interface brief
undebug all
write memory`, 'sw-acces07': `enable
event manager run PORT-LIBRE
show event manager policy registered
configure terminal
event manager applet PORT-LIBRE
no action 10.0
action 5.0 cli command "shutdown"
exit
event manager applet SANS-RELOAD
event cli pattern "^reload" sync yes
action 1.0 syslog msg "Commande reload bloquee"
exit
event manager applet NUIT
event timer cron cron-entry "0 2 * * *"
action 1.0 cli command "enable"
action 2.0 cli command "write memory"
end
event manager run PORT-LIBRE
reload
show running-config interface GigabitEthernet1/0/4
write memory` } },

// ================================================================ 8. finale
{ id: 'encprog-8', n: 8, title: 'Quarante-huit heures avant la finale', level: 'Avancé', mins: 60, view: 'all', base: Date.UTC(2027, 4, 13, 14, 2, 37), firstWindow: 'topo', nodes: ['ctrl', 'catalyst', 'rt-stade01', 'sw-stade01', 'sw-stade02'],
  routers: { ctrl: {}, 'rt-stade01': {}, 'sw-stade01': {}, 'sw-stade02': {} }, fs: F8,
  init: L => { const r = L.D['rt-stade01'], a = L.D['sw-stade01'], b = L.D['sw-stade02']; r.ntp = ['10.10.20.99']; r.eem.ap['ALERTE-LAN'] = { byp: false, ev: { k: 'syslog', pat: 'Interface GigabitEthernet0/1, changed state to down', occ: 1, raw: 'syslog pattern "Interface GigabitEthernet0/1, changed state to down"' }, reg: 'Mon Apr 12 09:04:11 2027', t0: 0, act: [{ l: '1.0', k: 'cli', v: 'show interfaces description | append flash:lan.txt', raw: 'cli command "show interfaces description | append flash:lan.txt"' }] }; b.rc = false; b.ver = '17.09.05'; b.hauth = 'enable'; a.ifs['GigabitEthernet1/0/2'].shut = true; },
  brief: `<p>Jeudi, 14 h. La finale est samedi. L'arbitrage vidéo réclame le VLAN 60 sur les deux commutateurs du stade. Tout le reste a été préparé « presque ».</p>
<ul><li><code>billetterie.json</code> est invalide, et <code>deploie.py</code> échoue. Répare les deux : le script doit poser le VLAN <b>60 VIDEO-VAR</b> sur <b>sw-stade01</b> et <b>sw-stade02</b>, puis afficher un code par commutateur, sans plantage.</li>
<li><b>sw-stade02</b> refuse RESTCONF. Trouve pourquoi et ouvre-le proprement.</li>
<li><b>borne-n02</b> (sw-stade01, <code>GigabitEthernet1/0/2</code>) est éteinte. Rallume son port par <b>RESTCONF</b>, sans perdre son VLAN.</li>
<li><b>rt-stade01</b> suit un mauvais serveur NTP. Complète <code>ntp.xml</code> et corrige par <b>NETCONF</b>.</li>
<li><b>rt-stade01</b> : l'applet <b>ALERTE-LAN</b> doit ajouter <code>show interfaces description</code> à <code>flash:lan.txt</code> quand <code>GigabitEthernet0/0/1</code> tombe. Il ne se déclenche jamais.</li>
<li>Avec l'<b>API de Catalyst Center</b>, écris dans <code>a-mettre-a-jour.txt</code> le <code>hostname</code> des équipements qui n'exécutent pas la version <code>17.12.4</code>.</li>
<li>Enregistre les trois configurations.</li></ul>`,
  objectives: [
    { t: 'billetterie.json est valide et décrit les deux commutateurs', c: safe((L, A) => { const o = A.json(L, 'billetterie.json'); return o.vlan.id === 60 && o.vlan.name === 'VIDEO-VAR' && same(o.commutateurs.map(c => c.nom), ['sw-stade01', 'sw-stade02']); }) },
    { t: 'sw-stade02 répond en RESTCONF au compte netops', c: safe((L, A) => A.what(L, M => A.rc(M, 'sw-stade02', 'GET', 'Cisco-IOS-XE-native:native/hostname').status === 200)) },
    { t: 'deploie.py s\'exécute sans erreur et pose le VLAN 60 sur les deux commutateurs', c: safe((L, A) => ['sw-stade01', 'sw-stade02'].every(n => L.D[n].vlans[60] === 'VIDEO-VAR' && L.D[n].vlans[40] === 'BILLETTERIE') && A.what(L, M => { const r = A.py(M, 'deploie.py'); return r.code === 0 && /sw-stade01.*204/.test(r.out) && /sw-stade02.*204/.test(r.out); })) },
    { t: 'Port de borne-n02 rallumé par RESTCONF, toujours dans le VLAN 40', c: safe((L, A) => { const i = A.intf(L, 'sw-stade01', 'Gi1/0/2'); return !i.shut && i.vlan === 40 && /borne-n02/.test(i.desc) && A.ev(L, 'rcw', e => e.d === 'sw-stade01' && /1%2F0%2F2|1\/0\/2/.test(e.path)); }) },
    { t: 'rt-stade01 : 10.10.20.50 seul serveur NTP, corrigé par NETCONF', c: (L, A) => same(L.D['rt-stade01'].ntp, ['10.10.20.50']) && A.ev(L, 'ncedit', e => e.d === 'rt-stade01') },
    { t: 'ALERTE-LAN : une panne de GigabitEthernet0/0/1 remplit flash:lan.txt', c: safe((L, A) => A.what(L, M => { const d = M.D['rt-stade01']; delete d.files['lan.txt']; A.setPhys(M, d, 'GigabitEthernet0/0/1', false); A.flush(M); return /Vers sw-stade01/.test(d.files['lan.txt'] || ''); })) },
    { t: 'a-mettre-a-jour.txt : sw-stade02.aurora.local, obtenu par l\'API', c: safe((L, A) => same(lines(L.fs['a-mettre-a-jour.txt']), ['sw-stade02.aurora.local']) && A.ev(L, 'ccget', e => /^\/network-device/.test(e.p))) },
    { t: 'Les trois configurations sont enregistrées', c: (L, A) => A.saved(L, 'rt-stade01', 'sw-stade01', 'sw-stade02') && !!L.D['sw-stade01'].vlans[60] } ],
  hints: ['Avance équipement par équipement. Pour chaque appel refusé, lis le <b>code</b> avant le texte : 404 en HTML (RESTCONF éteint), 401 (identité), 415 (en-tête manquant), 204 (réussi, sans corps).', '<code>deploie.py</code> : il manque <code>"Content-Type": "application/yang-data+json"</code>, et <code>r.json()</code> plante quand la réponse 204 n\'a pas de corps. Affiche seulement le code.', '<code>ntp.xml</code> : l\'opération qui retire une entrée s\'appelle <code>delete</code>. Le port : PATCH sur <code>interface=GigabitEthernet1%2F0%2F2</code> avec <code>"enabled": true</code>.', 'ALERTE-LAN a deux défauts : le nom de l\'interface dans le motif, et une action qui a besoin du mode privilégié. <code>| append flash:</code> n\'y est pas pour rien : ajoute <code>action 0.5 cli command "enable"</code>.'],
  solOrder: ['sw-stade02', 'rt-stade01', 'ctrl', 'sw-stade01'],
  solution: { 'sw-stade02': `enable
show running-config | include restconf|http
configure terminal
restconf
ip http authentication local
end
write memory`, 'rt-stade01': `enable
show event manager policy registered
configure terminal
event manager applet ALERTE-LAN
event syslog pattern "Interface GigabitEthernet0/0/1, changed state to down"
action 0.5 cli command "enable"
end
show event manager policy registered
write memory`, ctrl: `python3 -m json.tool billetterie.json
sed -i '4s/$/,/' billetterie.json
sed -i '5s/,$//' billetterie.json
python3 -m json.tool billetterie.json
python3 deploie.py
sed -i 's/^ENTETES = .*/ENTETES = {"Content-Type": "application\\/yang-data+json", "Accept": "application\\/yang-data+json"}/' deploie.py
sed -i 's/r.status_code, r.json())/r.status_code)/' deploie.py
python3 deploie.py
${curlR('PATCH', '10.40.255.21', 'ietf-interfaces:interfaces/interface=GigabitEthernet1%2F0%2F2', '{"ietf-interfaces:interface":{"name":"GigabitEthernet1/0/2","enabled":true}}')}
sed -i 's/A_COMPLETER/delete/' ntp.xml
ssh -p 830 netops@10.40.255.1 -s netconf < ntp.xml
${PW}
curl -sk -u netops:$PASS -X POST https://10.40.255.1/restconf/operations/cisco-ia:save-config
curl -sk -u netops:$PASS -X POST https://10.40.255.22/restconf/operations/cisco-ia:save-config
T=$(curl -s -X POST -u netops:$PASS $CATC/dna/system/api/v1/auth/token | jq -r .Token)
curl -s -H "X-Auth-Token: $T" $CATC/dna/intent/api/v1/network-device | jq -r '.response[] | select(.softwareVersion != "17.12.4") | .hostname' > a-mettre-a-jour.txt
cat a-mettre-a-jour.txt`, 'sw-stade01': `enable
show vlan brief
show running-config interface GigabitEthernet1/0/2
write memory` } },
];
X.FILES = { F1, F2, F6, F8, S2 };
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

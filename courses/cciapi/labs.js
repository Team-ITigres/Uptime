/* Uptime — cours CCIE « Piloter par API » : les 8 missions (G.LABS).
   Trois pannes (1, 3, 5), trois constructions (2, 4, 6), une optimisation mesurée (7), une section de lab blanc (8).
   Les objectifs observent le réseau, les contrôleurs et le collecteur, et rejouent les scripts de l'apprenant dans une copie de la mission où un
   incident est provoqué. Toute solution qui respecte le cahier des charges est acceptée ; tout contournement interdit par l'énoncé est refusé. */
(function (G) {
'use strict';
const X = G.CAPI, { vr, ign, cst, tree, ntpS, logS, mkFt, mkDt, PROP } = X;
// certains objectifs rejouent dix minutes de vie du réseau : le verdict est gardé tant que rien n'a changé dans l'état qui compte
const SEEN = new WeakMap(), stateOf = L => JSON.stringify([L.fs, L.cron, L.D, L.vm.dev, L.vm.ft, L.vm.dt, L.vm.cut, L.dn.sites, L.dn.set, L.dn.dev, L.dn.tpl, L.col.fs, L.col.run, L.col.act, L.col.ufw, L.env.PASS]);
const safe = f => (L, A) => { const k = stateOf(L); let c = SEEN.get(L); if (!c || c.k !== k) SEEN.set(L, c = { k, m: new Map() }); if (!c.m.has(f)) { let r = false; try { r = !!f(L, A); } catch (e) { r = false; } c.m.set(f, r); } return c.m.get(f); };
const EDGES = ['wan-siege01', 'wan-stade01', 'wan-boutique01', 'wan-depot01'], CAMPUS = ['rt-siege01', 'rt-stade01', 'sw-coeur01', 'sw-acces07', 'sw-stade01', 'sw-annexe01'];
const heredoc = (f, t) => `cat > ${f} <<'FIN'\n${t.replace(/\n$/, '')}\nFIN`;
const MIN = 60000;
// empreinte de ce qui ne doit pas bouger : configurations des équipements et des templates cités
const print = (L, o) => JSON.stringify([(o.e || []).map(n => L.vm.dev[n].m), (o.d || []).map(n => X.runCfg(L, L.D[n])), (o.t || []).map(n => (L.vm.ft.concat(L.vm.dt).find(x => x.templateName === n) || {})).map(t => [t.templateDefinition || t.generalTemplates])]);
const keep = o => ({ post: L => { L.base = print(L, o); }, same: L => print(L, o) === L.base });
const noCli = L => CAMPUS.every(n => !L.D[n].touched);
const jf = (L, f) => X.jparse(L.fs[f]);
// joue un script dans une copie après un incident ; rend [copie, code de sortie, durée]
const play = (A, L, f, cmd) => A.what(L, M => { if (f) f(M); const t0 = M.t; const S = X.E.session(M, 'ctrl'); X.E.exec(S, cmd); return { M, code: +M.env['?'], ms: M.t - t0, t0 }; });

// ================================================================ morceaux communs aux solutions
const CONNEXION = `# Ouvre une session vManage : cookie dans vm.txt, jeton anti-CSRF dans $T
curl -s --cacert $CA -c vm.txt -d "j_username=netops&j_password=$PASS" $VM/j_security_check
T=$(curl -s --cacert $CA -b vm.txt $VM/dataservice/client/token)
`;
const JETON = `# Demande un jeton à DNA Center, valable une heure, dans $K
K=$(curl -s --cacert $CA -X POST -u netops:$PASS $DN/dna/system/api/v1/auth/token | jq -r .Token)
`;
const VMG = 'curl -s --cacert $CA -b vm.txt', VMP = `${VMG} -H "X-XSRF-TOKEN: $T" -H 'Content-Type: application/json'`, DNG = 'curl -s --cacert $CA -H "X-Auth-Token: $K"', DNP = `${DNG} -H 'Content-Type: application/json'`;
const README = 'connexion.sh ouvre une session vManage ($T, vm.txt), jeton.sh demande un jeton DNA Center ($K) :\n  source connexion.sh\n  source jeton.sh\n';
const FS0 = { 'connexion.sh': CONNEXION, 'jeton.sh': JETON, 'LISEZMOI.txt': README };

// ================================================================ 1. le script qui croit avoir réussi
const ETAT = `"""État des WAN Edge : écrit etat.json, lu chaque matin par le tableau de bord de Karim."""
import json
import os

import requests

VM = os.environ['VM']
s = requests.Session()
s.verify = False
requests.packages.urllib3.disable_warnings()

r = s.post(VM + '/j_security_check',
           json={'j_username': 'netops', 'j_password': os.environ['PASS']})
if r.status_code == 200:
    print('connexion : OK')

try:
    routeurs = s.get(VM + '/dataservice/device').json()['data']
except Exception:
    routeurs = []

etat = []
for d in routeurs:
    if d['personality'] != 'cedge':
        continue
    if d['reachability'] != 'reachable':
        continue
    r = s.get(VM + '/dataservice/device/bfd/sessions', params={'deviceId': d['uuid']})
    sessions = r.json().get('data', [])
    etat.append({'nom': d['host-name'], 'joignable': True,
                 'bfd_down': len([b for b in sessions if b['state'] != 'up'])})

with open('etat.json', 'w') as f:
    json.dump(etat, f, indent=2)
print(len(etat), 'routeurs')
`;
const ETAT2 = ETAT.replace('s.verify = False\nrequests.packages.urllib3.disable_warnings()', 's.verify = os.environ[\'CA\']').replace('           json={', '           data={').replace("if r.status_code == 200:\n    print('connexion : OK')\n\ntry:\n    routeurs = s.get(VM + '/dataservice/device').json()['data']\nexcept Exception:\n    routeurs = []\n", "if '<html' in r.text:\n    raise SystemExit('connexion refusee')\n\nr = s.get(VM + '/dataservice/device')\nr.raise_for_status()\nrouteurs = r.json()['data']\n").replace("'cedge'", "'vedge'").replace("    if d['reachability'] != 'reachable':\n        continue\n", "    if d['reachability'] != 'reachable':\n        etat.append({'nom': d['host-name'], 'joignable': False, 'bfd_down': None})\n        continue\n").replace("d['uuid']})\n", "d['system-ip']})\n    r.raise_for_status()\n").replace(".get('data', [])", "['data']");
const etatOk = (M, off, cut) => { const E = jf(M, 'etat.json'); return Array.isArray(E) && E.length === 4 && EDGES.every(n => { const x = E.find(z => z.nom === n), e = M.vm.dev[n]; return x && x.joignable === X.eup(M, e) && (x.joignable ? x.bfd_down === X.bfd(M, e).filter(b => !b.up).length : true); }); };
const L1 = keep({ e: EDGES, t: ['BR-C8000V', 'DC-C8000V'] });

// ================================================================ 2. le dépôt entre dans le moule
const DEPOT = { site: 'Depot, porte 12', hote: 'wan-depot01', system_ip: '10.255.0.44', site_id: '104', internet: { adresse: '198.51.100.18/30', passerelle: '198.51.100.17' }, mpls: { adresse: '172.16.4.2/30', passerelle: '172.16.4.1' }, lan: { ipv4: '10.4.10.1/24', ipv6: '2001:db8:4:10::1/64' } };
const L2 = keep({ e: EDGES.slice(0, 3), t: ['BR-C8000V', 'DC-C8000V', 'NTP-SIEGE', 'LOG-SIEGE', 'SYS-WAN', 'LAN-GI3', 'VPN0-WAN'] });
const SRV2 = `import json

SRC = {'NTP-SIEGE': ('NTP-DUAL', 'server', 'server', '2001:db8:10:20::50'),
       'LOG-SIEGE': ('LOG-DUAL', 'server', 'ipv6-server', '2001:db8:10:20::40')}
for vieux, (neuf, modele, cible, adresse) in SRC.items():
    t = json.load(open(vieux + '.json'))
    d = t['templateDefinition']
    ligne = json.loads(json.dumps(d[modele]['vipValue'][0]))
    ligne['name']['vipValue'] = adresse
    if vieux == 'NTP-SIEGE':
        ligne['prefer'] = {'vipObjectType': 'node-only', 'vipType': 'ignore', 'vipValue': 'false'}
    d[cible]['vipValue'] = d[cible]['vipValue'] + [ligne]
    d[cible]['vipType'] = 'constant'
    corps = {k: t[k] for k in ('templateType', 'deviceType', 'templateMinVersion', 'templateDefinition', 'factoryDefault')}
    corps['templateName'] = neuf
    corps['templateDescription'] = 'Deux familles'
    json.dump(corps, open(neuf + '.json', 'w'), indent=2)
`;
const GET1 = (n, f) => `${VMG} $VM/dataservice/template/feature/object/$(${VMG} $VM/dataservice/template/feature | jq -r '.data[] | select(.templateName=="${n}") | .templateId') > ${f}`;
const DTID = n => `$(${VMG} $VM/dataservice/template/device | jq -r '.data[] | select(.templateName=="${n}") | .templateId')`;
const UUID = n => `$(${VMG} $VM/dataservice/device | jq -r '.data[] | select(."host-name"=="${n}") | .uuid')`;
const REMPLIR = `import json

p = json.load(open('depot.json'))
e = json.load(open('entree.json'))
v = e['data'][0]
v['//system/host-name'] = p['hote']
v['//system/system-ip'] = p['system_ip']
v['//system/site-id'] = p['site_id']
v['//system/location'] = p['site']
for cle in v:
    if cle.endswith('vpn0_inet_next_hop/address'):
        v[cle] = p['internet']['passerelle']
    if cle.endswith('vpn0_mpls_next_hop/address'):
        v[cle] = p['mpls']['passerelle']
v['/0/GigabitEthernet1/interface/ip/address'] = p['internet']['adresse']
v['/0/GigabitEthernet2/interface/ip/address'] = p['mpls']['adresse']
v['/10/GigabitEthernet3/interface/ip/address'] = p['lan']['ipv4']
v['/10/GigabitEthernet3/interface/ipv6/address'] = p['lan']['ipv6']
print([k for k in v if v[k] == ''])
json.dump(e, open('entree.json', 'w'), indent=2)
`;
const SUIVRE = `"""Suit une tâche vManage jusqu'à sa fin. Usage : python3 suivre.py <id>"""
import os
import sys
import time

import requests

s = requests.Session()
s.verify = os.environ['CA']
VM = os.environ['VM']
s.post(VM + '/j_security_check', data={'j_username': 'netops', 'j_password': os.environ['PASS']})
fin = time.time() + 600
while time.time() < fin:
    t = s.get(VM + '/dataservice/device/action/status/' + sys.argv[1]).json()
    if t['summary']['status'] == 'done':
        break
    time.sleep(5)
s.get(VM + '/logout')
ko = 0
for d in t['data']:
    print(d['host-name'], ':', d['status'])
    if d['status'] != 'Success':
        ko += 1
        for ligne in d['activity']:
            print('  ', ligne)
sys.exit(1 if ko or t['summary']['status'] != 'done' else 0)
`;

// ================================================================ 3. le template qui rend la main
const OLD = '198.51.100.66/30', OLDG = '198.51.100.65';
const L3 = keep({ e: ['wan-siege01', 'wan-depot01'], t: ['BR-C8000V', 'DC-C8000V', 'INET-GI1', 'MPLS-GI2', 'VPN0-WAN'] });
const pushAll = (A, L, dt) => A.what(L, M => { const d = M.vm.dt.find(x => x.templateName === dt); for (const e of X.edges(M)) if (e.tpl === d.templateId) { e.m = X.clone(X.walk(M, d, e.vals).m); } X.settle(M); return EDGES.every(a => EDGES.every(b => a === b || (a === 'wan-depot01' || b === 'wan-depot01') || A.both(M, a, b))); });

// ================================================================ 4 et 5. DNA Center
const ANNEXE = `vlan 30
 name VOIX
vlan 40
 name BILLETTERIE
{% for p in ports %}
interface {{ p }}
 description Borne annexe
 switchport mode access
 switchport access vlan {{ vlan_borne }}
 no shutdown
{% endfor %}`;
const FICHE = `Annexe du stade, ouverture à 12 h

Bâtiment    : Annexe, sous Global/Aurora/Stade
Adresse     : 14 rue des Vestiaires, Paris (48.9361, 2.3573)
Switch      : sw-annexe01, 10.40.255.22, compte netops, déjà câblé derrière sw-stade01
Rôle        : ACCESS
Heure, logs : ceux d'Aurora, dans les deux familles, rien à inventer
Bannière    : « Annexe : bornes en service, appeler le 4412 », pour ce bâtiment seulement
Bornes      : ports Gi1/0/1 et Gi1/0/2, VLAN 40 BILLETTERIE. Prévoir aussi le VLAN 30 VOIX.
Interdit    : se connecter au switch pour le configurer, modifier les réglages des autres sites
`;
const L4 = { d: ['rt-siege01', 'rt-stade01', 'sw-coeur01', 'sw-acces07', 'sw-stade01'] }, K4 = keep(L4);
const SUIVI_DN = `"""Suit une tâche (task) ou une exécution (exe) de DNA Center.
   Usage : python3 suivi.py task <id>   ou   python3 suivi.py exe <id>"""
import os
import sys
import time

import requests

DN, CA = os.environ['DN'], os.environ['CA']
k = requests.post(DN + '/dna/system/api/v1/auth/token', auth=('netops', os.environ['PASS']), verify=CA).json()['Token']
h = {'X-Auth-Token': k}
genre, ident = sys.argv[1], sys.argv[2]
for essai in range(60):
    if genre == 'task':
        t = requests.get(DN + '/dna/intent/api/v1/task/' + ident, headers=h, verify=CA).json()['response']
        if 'endTime' in t:
            print('ECHEC : ' + t['failureReason'] if t['isError'] else t['progress'])
            sys.exit(1 if t['isError'] else 0)
    else:
        t = requests.get(DN + '/dna/intent/api/v1/dnacaap/management/execution-status/' + ident, headers=h, verify=CA).json()
        if t['status'] != 'IN_PROGRESS':
            print(t['status'], t.get('bapiError', ''))
            sys.exit(0 if t['status'] == 'SUCCESS' else 1)
    time.sleep(2)
sys.exit(2)
`;
const DEPLOIE = `"""Déploie un template de DNA Center. Usage : python3 deploie.py voix.json"""
import json
import os
import sys

import requests

DN, CA = os.environ['DN'], os.environ['CA']
corps = json.load(open(sys.argv[1]))

r = requests.post(DN + '/dna/system/api/v1/auth/token', auth=('netops', os.environ['PASS']), verify=CA)
h = {'X-Auth-Token': r.json()['Token']}
r = requests.post(DN + '/dna/intent/api/v2/template-programmer/template/deploy', headers=h, json=corps, verify=CA)
print(r.status_code)
if r.status_code == 202:
    print('Déploiement réussi')
`;
const DEPLOIE2 = DEPLOIE.replace('import sys\n', 'import sys\nimport time\n').replace("print(r.status_code)\nif r.status_code == 202:\n    print('Déploiement réussi')\n", `r.raise_for_status()
tache = r.json()['response']['taskId']
for essai in range(60):
    time.sleep(2)
    t = requests.get(DN + '/dna/intent/api/v1/task/' + tache, headers=h, verify=CA).json()['response']
    if 'endTime' in t:
        break
if 'endTime' not in t or t['isError']:
    sys.exit('Échec : ' + t.get('failureReason', 'délai dépassé'))
print(t['progress'])
`);
const VT = r => `vlan 30\n name VOIX\ninterface range GigabitEthernet1/0/1 - ${r}\n switchport access vlan 10\n switchport voice vlan {{ vlan_voix }}`;
const DV7 = X.uuid('devsw-acces07'), DVA = X.uuid('devsw-annexe01'), TPLV = X.uuid('tplVOIX-ACCES');
const L5 = keep({ d: ['rt-siege01', 'rt-stade01', 'sw-coeur01', 'sw-stade01'] }), PHON = ['Gi1/0/1', 'Gi1/0/2', 'Gi1/0/3'];
const voix = (A, L) => PHON.every(p => { const i = A.port(L, 'sw-acces07', p); return +i.voice === 30 && +i.vlan === 10; });

// ================================================================ 6 et 7. telemetry
const EVT = '/ios-events-ios-xe-oper:', CDP = '/cdp-ios-xe-oper:cdp-neighbor-details/cdp-neighbor-detail', CPU = '/process-cpu-ios-xe-oper:cpu-usage/cpu-utilization/five-seconds';
const SUBC = (id, xp, st, up, src, port = 57500, pr = 'grpc-tcp') => `telemetry ietf subscription ${id}\n encoding encode-kvgpb\n filter xpath ${xp}\n source-address ${src}\n stream ${st}\n update-policy ${up}\n receiver ip address 10.10.20.40 ${port} protocol ${pr}`;
const mkSub = (xp, stream, upd, src, port = 57500, pr = 'grpc-tcp') => ({ enc: 'encode-kvgpb', xp, stream, src, upd, leg: port ? [{ ip: '10.10.20.40', port, pr, prof: '' }] : [], rt: false, rn: [] });
const MDT = `[[inputs.cisco_telemetry_mdt]]
  transport = "grpc"
  service_address = ":57500"

  [inputs.cisco_telemetry_mdt.aliases]
    ospf = "ios-events-ios-xe-oper:ospf-neighbor-state-change"
    ports = "ios-events-ios-xe-oper:interface-state-change"
`;
// événements reçus dans une copie après un incident : f(M) le provoque
const after = (A, L, f, ms = 5000) => A.what(L, M => { const t = M.t; f(M); A.advance(M, ms); return M.col.rx.filter(r => r.t >= t); });
const lineIn = (L, re) => re.test(L.col.fs[X.TOUT] || '');

const VEILLE = `"""Veille du WAN et du campus, lancée chaque minute. Écrit alertes.log quand un état change."""
import json
import os
import time

import requests

VM, DN, CA = os.environ['VM'], os.environ['DN'], os.environ['CA']


def ouvre_vmanage():
    s = requests.Session()
    s.verify = CA
    s.post(VM + '/j_security_check', data={'j_username': 'netops', 'j_password': os.environ['PASS']})
    return s


etat = {}
s = ouvre_vmanage()
for d in s.get(VM + '/dataservice/device', params={'personality': 'vedge'}).json()['data']:
    s = ouvre_vmanage()
    nom, ip = d['host-name'], d['system-ip']
    etat[nom] = d['reachability']
    if d['reachability'] != 'reachable':
        continue
    for vue in ('control/connections', 'omp/peers', 'interface'):
        s.get(VM + '/dataservice/device/' + vue, params={'deviceId': ip})
    for b in s.get(VM + '/dataservice/device/bfd/sessions', params={'deviceId': ip}).json()['data']:
        etat[nom + ' vers ' + b['system-ip'] + ' ' + b['color']] = b['state']

k = requests.post(DN + '/dna/system/api/v1/auth/token', auth=('netops', os.environ['PASS']), verify=CA).json()['Token']
h = {'X-Auth-Token': k}
ids = [d['id'] for d in requests.get(DN + '/dna/intent/api/v1/network-device', headers=h, verify=CA).json()['response'] if d['family'] == 'Routers']
t = requests.post(DN + '/dna/intent/api/v1/network-device-poller/cli/read-request', headers=h, verify=CA,
                  json={'commands': ['show ip ospf neighbor'], 'deviceUuids': ids}).json()['response']['taskId']
for essai in range(10):
    time.sleep(1)
    r = requests.get(DN + '/dna/intent/api/v1/task/' + t, headers=h, verify=CA).json()['response']
    if 'endTime' in r:
        break
if 'endTime' in r and not r['isError']:
    f = json.loads(r['progress'])['fileId']
    for d in requests.get(DN + '/dna/intent/api/v1/file/' + f, headers=h, verify=CA).json():
        for texte in d['commandResponses']['SUCCESS'].values():
            etat['ospf ' + d['deviceUuid'][:8]] = str(texte.count('FULL'))

avant = json.load(open('veille.json')) if os.path.exists('veille.json') else etat
with open('alertes.log', 'a') as f:
    for cle, valeur in etat.items():
        if avant.get(cle, valeur) != valeur:
            f.write(time.strftime('%H:%M:%S') + ' ALERTE ' + cle + ' : ' + valeur + '\\n')
json.dump(etat, open('veille.json', 'w'))
`;
const VEILLE2 = `"""Veille du WAN : cinq requêtes par passage. Le campus prévient seul, par telemetry."""
import json
import os
import time

import requests

VM = os.environ['VM']
s = requests.Session()
s.verify = os.environ['CA']
s.post(VM + '/j_security_check', data={'j_username': 'netops', 'j_password': os.environ['PASS']})
etat = {}
for d in s.get(VM + '/dataservice/device', params={'personality': 'vedge'}).json()['data']:
    etat[d['host-name']] = d['reachability']
for b in s.get(VM + '/dataservice/data/device/state/BFDSessions').json()['data']:
    etat[b['vdevice-host-name'] + ' vers ' + b['system-ip'] + ' ' + b['color']] = b['state']
s.get(VM + '/logout')

avant = json.load(open('veille.json')) if os.path.exists('veille.json') else etat
with open('alertes.log', 'a') as f:
    for cle, valeur in etat.items():
        if avant.get(cle, valeur) != valeur:
            f.write(time.strftime('%H:%M:%S') + ' ALERTE ' + cle + ' : ' + valeur + '\\n')
json.dump(etat, open('veille.json', 'w'))
`;
const mdtOn = L => { L.col.fs[X.TDIR + 'mdt.conf'] = MDT; L.col.ufw.rules.push('57500/tcp'); X.colStart(L); };
const bench = (A, L, ms) => A.what(L, M => { const n0 = M.http.n, r0 = M.vm.rt || 0, d0 = M.http.dn, t = M.t; A.advance(M, ms); return { n: M.http.n - n0, rt: (M.vm.rt || 0) - r0, dn: M.http.dn - d0, ses: A.sessions(M), M, t }; });
const alert = (A, L, f, re, ms = 130000) => A.what(L, M => { A.advance(M, 65000); const n = (M.fs['alertes.log'] || '').length; f(M); A.advance(M, ms); return re.test((M.fs['alertes.log'] || '').slice(n)); });

// ================================================================ 8. section de lab blanc
const CAM = 'vlan 50\n name CAMERAS\ninterface GigabitEthernet1/0/2\n description Camera entree\n switchport mode access\n switchport access vlan {{ vlan_cam }}';
const SANTE = () => X.pmCol({ name: 'Sante WAN', auth: { type: 'noauth' }, vars: {}, items: [X.pmReq('Connexion', 'POST', '{{vmanage}}/j_security_check', { mode: 'urlencoded', body: 'j_username={{user}}&j_password={{password}}' }), X.pmReq('WAN Edge', 'GET', '{{vmanage}}/dataservice/device?personality=vedge', { test: 'pm.test("Réponse", () => pm.response.to.have.status(200));' }), X.pmReq('Deconnexion', 'GET', '{{vmanage}}/logout')] });
const SANTE2 = 'pm.test("Quatre WAN Edge joignables", () => {\n  const d = pm.response.json().data;\n  pm.expect(d.length).to.equal(4);\n  pm.expect(d.filter(e => e.reachability !== "reachable").length).to.equal(0);\n});';
const FENV = { 'aurora.postman_environment.json': X.exportEnv({ name: 'Aurora', vars: { vmanage: 'https://' + X.VM, dnac: 'https://' + X.DN, user: 'netops' } }) };
const FICHE8 = `Section 5 : programmabilité. Quatre tâches indépendantes, 45 minutes.

T1  Les événements OSPF de rt-siege01 et de rt-stade01 n'arrivent plus sur col01 depuis la mise à jour de cette nuit.
    Rétablir, en on-change et en gRPC. Port 57500. Le pare-feu de col01 reste actif.
T2  Les quatre WAN Edge doivent prendre l'heure sur 10.10.20.50 ET sur 2001:db8:10:20::50, par leurs templates.
    Aucun nouveau feature template. wan-depot01 garde ses adresses et rejoint BR-C8000V. Aucun site ne doit rester coupé.
T3  sw-stade01, port Gi1/0/2 : VLAN 50 CAMERAS, par le template CAMERAS de DNA Center, déjà rédigé. Pas de CLI.
T4  La collection sante.postman_collection.json tourne chaque minute et n'a jamais rien signalé, même routeur éteint.
    Elle doit échouer dès qu'un des quatre WAN Edge est injoignable, tourner toutes les cinq minutes, et ne laisser
    aucune session ouverte. Le mot de passe ne doit figurer dans aucun fichier.
`;
const L8 = keep({ d: ['sw-coeur01', 'sw-acces07'], t: ['BR-C8000V', 'DC-C8000V', 'LAN-GI3', 'VPN0-WAN', 'SYS-WAN'] });
const CRON8 = 'newman run sante.postman_collection.json -e aurora.postman_environment.json --ssl-extra-ca-certs $CA --env-var "password=$PASS"';

const ALLN = ['ctrl', 'vmanage', ...EDGES], CMP = ['ctrl', 'dnac', 'sw-coeur01', 'rt-siege01', 'rt-stade01', 'sw-acces07', 'sw-stade01', 'sw-annexe01'];
const replay = (L, lab) => { for (const r of lab.solOrder || Object.keys(lab.solution)) { const S = X.E.session(L, r); for (const l of lab.solution[r].split('\n')) X.E.exec(S, l); } };
const LABS = [
{
  id: 'cciapi-1', n: 1, title: 'Le script qui croit avoir réussi', level: 'Fondation', mins: 25, routers: { ctrl: {}, 'wan-boutique01': {} }, consoles: ['pm', 'vm'], firstWindow: 't:ctrl', nodes: ALLN,
  fs: Object.assign({ 'etat.py': ETAT }, FS0), init: L => { L.vm.cut = ['wan-boutique01|mpls']; }, post: L1.post,
  brief: `<p>Mardi, 8 h 30. Le tableau de bord de Karim affiche « 0 routeur, 0 problème ». La boutique appelle : « C'est lent depuis hier soir. »</p><p>Le fichier <code>etat.json</code> vient d'un script, <code>etat.py</code>. Il dit « connexion : OK ». Il ment.</p><p><b>Cahier des charges</b></p><ul><li><code>etat.json</code> : une liste, <b>un objet par WAN Edge</b>, avec <code>nom</code>, <code>joignable</code> (vrai ou faux) et <code>bfd_down</code> (nombre de sessions BFD qui ne sont pas <code>up</code>, lu en temps réel).</li><li>Un routeur injoignable <b>figure</b> dans la liste, avec <code>joignable</code> à faux.</li><li>Le certificat de vManage est vérifié (autorité dans <code>$CA</code>).</li><li>Le script lit, il ne change rien sur vManage.</li></ul><p>Plusieurs fautes se cachent l'une l'autre. Corrige <code>etat.py</code>, puis lance-le.</p>`,
  objectives: [
    { t: 'etat.json décrit les quatre WAN Edge, tels qu\'ils sont maintenant', c: safe(L => etatOk(L)) },
    { t: 'Rejoué quand Internet tombe au stade, le script compte juste', c: safe((L, A) => { const r = play(A, L, M => A.cut(M, 'wan-stade01', 'biz-internet', false), 'python3 etat.py'); return etatOk(r.M); }) },
    { t: 'Rejoué quand wan-depot01 est éteint, le script va au bout et le signale injoignable', c: safe((L, A) => { const r = play(A, L, M => A.power(M, 'wan-depot01', false), 'python3 etat.py'); return r.code === 0 && etatOk(r.M); }) },
    { t: 'Le script refuse un certificat inconnu : la vérification TLS est active', c: safe((L, A) => { const r = play(A, L, null, 'python3 etat.py'), q = A.req(r.M, x => x.by === 'python', r.t0); return q.length > 2 && q.every(x => !x.k); }) },
    { t: 'Un mauvais mot de passe fait échouer le script (code de sortie non nul), sans écrire un faux état', c: safe((L, A) => { const r = play(A, L, M => { M.env.PASS = 'faux'; delete M.fs['etat.json']; }, 'python3 etat.py'); return r.code !== 0 && r.M.fs['etat.json'] == null; }) },
    { t: 'Aucune configuration n\'a changé sur le WAN', c: safe(L => L1.same(L)) },
  ],
  hints: ['Ne crois ni « OK » ni 200. Affiche ce que vManage renvoie vraiment après la connexion : <code>print(r.text[:80])</code>. Compare avec la même demande dans Postman ou avec <code>curl -i</code>.', 'Retire le <code>try … except</code> qui avale les erreurs : la première faute apparaîtra enfin, puis la suivante. Une réponse HTML là où tu attends du JSON a toujours la même cause.', 'Regarde un objet de <code>/dataservice/device</code> en entier : quelle est la vraie valeur de <code>personality</code> ? Et de tous les identifiants présents, lequel <code>deviceId</code> attend-il pour une lecture en temps réel ?', 'Connexion : <code>data=</code> et non <code>json=</code>, puis chercher <code>&lt;html</code> dans la réponse. Filtre : <code>vedge</code>. <code>deviceId</code> : la <code>system-ip</code>. Injoignable : ajouter l\'objet avant le <code>continue</code>. TLS : <code>s.verify = os.environ[\'CA\']</code>.'],
  solution: { ctrl: `python3 etat.py\ncat etat.json\ncurl -s --cacert $CA -H 'Content-Type: application/json' -d "{\\"j_username\\":\\"netops\\",\\"j_password\\":\\"$PASS\\"}" $VM/j_security_check | head -4\nsource connexion.sh\n${VMG} $VM/dataservice/device | jq '.data[3]'\n${VMG} "$VM/dataservice/device/bfd/sessions?deviceId=10.255.0.43" | jq -r '.data[] | [."system-ip", .color, .state] | @tsv'\n${heredoc('etat.py', ETAT2)}\npython3 etat.py\njq . etat.json`, 'wan-boutique01': 'enable\nshow sdwan bfd sessions' }, solOrder: ['ctrl', 'wan-boutique01'],
  solutionSteps: ['Dans Postman, joue « Connexion » puis « Équipements » : tu vois la forme exacte de la connexion et la valeur de <code>personality</code>.', 'Corrige <code>etat.py</code> avec <code>nano</code> : connexion en formulaire, contrôle de la réponse, filtre, <code>deviceId</code>, routeur injoignable, autorité TLS.', 'Lance <code>python3 etat.py</code> et recoupe avec <code>show sdwan bfd sessions</code> sur wan-boutique01.'],
},
{
  id: 'cciapi-2', n: 2, title: 'Le dépôt entre dans le moule', level: 'Intermédiaire', mins: 40, routers: { ctrl: {}, 'wan-depot01': {} }, consoles: ['pm', 'vm'], firstWindow: 't:ctrl', nodes: ALLN,
  fs: Object.assign({ 'depot.json': JSON.stringify(DEPOT, null, 2) + '\n', 'suivre.py': SUIVRE }, FS0), post: L2.post,
  brief: `<p>Le routeur du dépôt, <b>wan-depot01</b>, a été monté à la main : mode CLI, ni heure, ni journaux. Karim veut qu'il soit géré comme les autres, <b>par l'API</b> : demain, il y en aura douze. La console de vManage sert à regarder.</p><p><b>Cahier des charges</b></p><ul><li>Un device template <b>DEPOT-C8000V</b>, copie de BR-C8000V, où l'heure et les journaux viennent de deux nouveaux feature templates : <b>NTP-DUAL</b> et <b>LOG-DUAL</b>.</li><li>Heure : <code>10.10.20.50</code> et <code>2001:db8:10:20::50</code>. Journaux : <code>10.10.20.40</code> et <code>2001:db8:10:20::40</code>.</li><li>Les valeurs du site sont dans <code>depot.json</code>.</li><li>BR-C8000V, DC-C8000V et leurs feature templates ne changent pas : trois sites s'en servent.</li></ul><p><code>source connexion.sh</code> ouvre la session (<code>$T</code>, <code>vm.txt</code>). <code>suivre.py</code> suit une tâche.</p>`,
  objectives: [
    { t: 'wan-depot01 est en mode vManage, attaché à DEPOT-C8000V et synchronisé', c: safe((L, A) => { const e = A.edge(L, 'wan-depot01'), d = A.dt(L, 'DEPOT-C8000V'); return e.mode === 'vmanage' && d && e.tpl === d.templateId && A.synced(L, e.n); }) },
    { t: 'Ses deux transports sont en service, avec la localisation du dossier', c: safe((L, A) => A.colors(L, 'wan-depot01').length === 2 && A.edge(L, 'wan-depot01').tpl && A.edge(L, 'wan-depot01').m.location === DEPOT.site) },
    { t: 'Il prend l\'heure sur les deux serveurs, IPv4 et IPv6', c: safe((L, A) => X.NTP.every(h => A.edge(L, 'wan-depot01').m.ntp.some(n => X.eq6(n.h, h) || n.h === h))) },
    { t: 'Il envoie ses journaux au collecteur, en IPv4 et en IPv6', c: safe((L, A) => X.LOGH.every(h => A.edge(L, 'wan-depot01').m.log.some(n => X.eq6(n.h, h) || n.h === h))) },
    { t: 'NTP-DUAL et LOG-DUAL existent, et DEPOT-C8000V s\'en sert', c: safe((L, A) => ['NTP-DUAL', 'LOG-DUAL'].every(n => A.ft(L, n) && X.uses(L, A.ft(L, n).templateId).some(d => d.templateName === 'DEPOT-C8000V'))) },
    { t: 'Le dépôt joint les trois autres sites en IPv4 et en IPv6, et rien n\'a changé chez eux', c: safe((L, A) => EDGES.slice(0, 3).every(n => A.both(L, 'wan-depot01', n)) && L2.same(L)) },
  ],
  hints: ['Avance dans l\'ordre des dépendances : feature templates, puis device template, puis variables, puis attachement, puis suivi. Chaque appel rend un identifiant dont le suivant a besoin.', 'Personne n\'écrit un feature template à partir de rien : lis celui qui existe (<code>GET /dataservice/template/feature/object/{id}</code>), change le nom et la valeur, puis <code>POST /dataservice/template/feature</code>. LOG-SIEGE a déjà une liste <code>ipv6-server</code>, vide.', 'Pour le device template, lis <code>template/device/object/{id}</code>, change le nom et les deux <code>templateId</code>, puis <code>POST template/device/feature</code>. <code>config/input</code> te dit ensuite exactement quelles variables remplir.', 'Attachement : <code>{"deviceTemplateList": [{"templateId": …, "device": […], "isEdited": false, "isMasterEdited": false}]}</code> vers <code>template/device/config/attachfeature</code>, avec l\'en-tête <code>X-XSRF-TOKEN</code>. Puis <code>python3 suivre.py &lt;id&gt;</code>.'],
  solution: { ctrl: ['source connexion.sh', GET1('NTP-SIEGE', 'NTP-SIEGE.json'), GET1('LOG-SIEGE', 'LOG-SIEGE.json'), 'jq .templateDefinition.server NTP-SIEGE.json', heredoc('duals.py', SRV2), 'python3 duals.py',
    `N=$(${VMP} -d @NTP-DUAL.json $VM/dataservice/template/feature | jq -r .templateId)`, `J=$(${VMP} -d @LOG-DUAL.json $VM/dataservice/template/feature | jq -r .templateId)`, 'echo $N $J', `${VMG} $VM/dataservice/template/device/object/${DTID('BR-C8000V')} > br.json`,
    'jq --arg n "$N" --arg j "$J" \'{templateName: "DEPOT-C8000V", templateDescription: "Depot, deux familles", deviceType, configType, factoryDefault, policyId, featureTemplateUidRange, connectionPreferenceRequired, connectionPreference, generalTemplates: ([.generalTemplates[] | select(.templateType != "cisco_ntp" and .templateType != "cisco_logging")] + [{templateId: $n, templateType: "cisco_ntp"}, {templateId: $j, templateType: "cisco_logging"}])}\' br.json > depot-tpl.json', `D=$(${VMP} -d @depot-tpl.json $VM/dataservice/template/device/feature | jq -r .templateId)`, `U=${UUID('wan-depot01')}`, 'echo "{\\"templateId\\":\\"$D\\",\\"deviceIds\\":[\\"$U\\"],\\"isEdited\\":false,\\"isMasterEdited\\":false}" > demande.json', `${VMP} -d @demande.json $VM/dataservice/template/device/config/input > entree.json`, 'jq -r \'.header.columns[].property\' entree.json', heredoc('remplir.py', REMPLIR), 'python3 remplir.py',
    'jq --arg d "$D" \'{templateId: $d, device: .data[0]}\' entree.json > apercu.json', `${VMP} -d @apercu.json $VM/dataservice/template/device/config/config | grep "ntp\\|logging\\|ip address"`, 'jq --arg d "$D" \'{deviceTemplateList: [{templateId: $d, device: .data, isEdited: false, isMasterEdited: false}]}\' entree.json > attache.json', `P=$(${VMP} -d @attache.json $VM/dataservice/template/device/config/attachfeature | jq -r .id)`, 'python3 suivre.py $P'].join('\n'), 'wan-depot01': 'enable\nshow sdwan system status | include vManaged|template\nshow sdwan running-config | include ntp|logging\nping vrf 10 2001:db8:1:10::21' }, solOrder: ['ctrl', 'wan-depot01'],
  solutionSteps: ['Copie NTP-SIEGE et LOG-SIEGE sous les noms NTP-DUAL et LOG-DUAL, avec la ligne IPv6 en plus.', 'Copie BR-C8000V sous le nom DEPOT-C8000V, avec les deux nouveaux <code>templateId</code>.', 'Demande les variables (<code>config/input</code>), remplis-les depuis <code>depot.json</code>, relis l\'aperçu (<code>config/config</code>), attache, suis la tâche.'],
},
{
  id: 'cciapi-3', n: 3, title: 'Le template qui rend la main', level: 'Avancé', mins: 40, routers: { ctrl: {}, 'wan-boutique01': {}, 'wan-stade01': {} }, consoles: ['pm', 'vm'], firstWindow: 't:ctrl', nodes: ALLN,
  fs: Object.assign({ 'suivre.py': SUIVRE }, FS0),
  init: L => { const e = L.vm.dev['wan-boutique01'], br = L.vm.dt[0], f = L.vm.ft.find(x => x.templateName === 'LAN-GI3'); e.vals = Object.assign({}, e.vals, { [PROP.ip1]: OLD, [PROP.nh1]: OLDG }); e.m = X.walk(L, br, e.vals).m; f.templateDefinition = Object.assign({}, f.templateDefinition, { ipv6: { address: ign() }, description: cst('LAN du site') }); f.lastUpdatedBy = 'sofiane'; br.edit = true; const V = Object.assign(X.goodVals('wan-boutique01'), { '//system/location': 'Boutique quai 4', [PROP.nh1]: '198.51.100.14', [PROP.ip1]: '198.51.100.13/30', [PROP.ip2]: '172.16.3.2/24' }); delete V[PROP.lan6]; L.fs['boutique.json'] = JSON.stringify({ deviceTemplateList: [{ templateId: br.templateId, device: [Object.assign({ 'csv-status': 'complete', 'csv-deviceId': e.uuid, 'csv-deviceIP': e.ip, 'csv-host-name': e.n }, V)], isEdited: false, isMasterEdited: false }] }, null, 2) + '\n'; L.fs['operateur.txt'] = 'Boutique, quai 4 : nouvel accès Internet livré lundi.\n  Réseau 198.51.100.12/30, passerelle opérateur .13, routeur client .14\n  Accès MPLS inchangé : 172.16.3.2/30, passerelle 172.16.3.1\n'; },
  post: L3.post,
  brief: `<p>L'opérateur a changé l'accès Internet de la boutique (<code>operateur.txt</code>). Depuis lundi, <b>wan-boutique01</b> ne vit que par le MPLS. Sofiane a préparé la correction dans <code>boutique.json</code>, « prête à envoyer ».</p><p>Il a essayé deux fois. La première, vManage a refusé. La seconde, dit-il, « ça a marché cinq minutes puis tout est revenu comme avant ». Il ajoute, un peu bas : « Hier soir, j'ai aussi changé la description d'un modèle. Rien d'important. »</p><p><b>Cahier des charges</b></p><ul><li>wan-boutique01 : les deux accès en service, localisation « Boutique quai 4 ».</li><li>Tous les sites se joignent en IPv4 <b>et</b> en IPv6, à la fin et après n'importe quel prochain envoi.</li><li>wan-stade01 et wan-boutique01 restent sur <b>BR-C8000V</b>, synchronisés.</li><li>Aucun nouveau template. wan-siege01 et wan-depot01 ne changent pas.</li></ul>`,
  objectives: [
    { t: 'wan-boutique01 a retrouvé ses deux accès : biz-internet et mpls', c: safe((L, A) => A.colors(L, 'wan-boutique01').length === 2) },
    { t: 'Sa localisation est « Boutique quai 4 »', c: safe((L, A) => A.edge(L, 'wan-boutique01').m.location === 'Boutique quai 4') },
    { t: 'wan-stade01 et wan-boutique01 sont synchronisés avec BR-C8000V, qui n\'est plus verrouillé', c: safe((L, A) => { const d = A.dt(L, 'BR-C8000V'); return !d.edit && ['wan-stade01', 'wan-boutique01'].every(n => A.edge(L, n).tpl === d.templateId && A.synced(L, n)); }) },
    { t: 'La boutique joint le siège et le stade dans les deux familles, par les deux accès', c: safe((L, A) => ['wan-siege01', 'wan-stade01'].every(n => A.both(L, 'wan-boutique01', n)) && A.colors(L, 'wan-boutique01').length === 2) },
    { t: 'Le prochain envoi de BR-C8000V ne coupera personne', c: safe((L, A) => pushAll(A, L, 'BR-C8000V')) },
    { t: 'wan-siege01, wan-depot01 et la structure des templates n\'ont pas changé', c: safe(L => L3.same(L) && L.vm.dt.length === 2 && L.vm.ft.length === 12) },
  ],
  hints: ['Avant d\'envoyer quoi que ce soit, demande ce que l\'envoi <b>changerait</b>. Compare la configuration active de wan-stade01 (<code>template/config/running/{uuid}</code>) et celle que son template produirait (<code>template/config/attached/{uuid}</code>).', 'Le refus de vManage donne sa raison : lis <code>error.details</code>. Un template modifié par quelqu\'un d\'autre attend encore d\'être renvoyé. Trouve lequel par sa date et son auteur (<code>lastUpdatedBy</code>).', 'La « description sans importance » a emporté autre chose. Cherche ce qui a disparu de la définition de LAN-GI3 par rapport à l\'interface actuelle de wan-stade01 : <code>show sdwan running-config | section Ethernet3</code>.', 'LAN-GI3 : <code>ipv6.address</code> doit redevenir <code>{"vipObjectType":"object","vipType":"variableName","vipValue":"","vipVariableName":"vpn10_lan_ipv6_address"}</code> (PUT de l\'objet entier). Puis redemande <code>config/input</code> pour les <b>deux</b> routeurs, corrige la boutique (adresse .14/30, passerelle .13, MPLS en /30, IPv6 <code>2001:db8:3:10::1/64</code>) et attache avec <code>isEdited: true</code>.'],
  solution: { ctrl: ['source connexion.sh', `${VMP} -d @boutique.json $VM/dataservice/template/device/config/attachfeature`, `${VMG} $VM/dataservice/template/feature | jq -r '.data[] | [.templateName, .lastUpdatedBy, .attachedMastersCount] | @tsv'`, `S=${UUID('wan-stade01')}`, `B=${UUID('wan-boutique01')}`, `${VMG} $VM/dataservice/template/config/running/$S | jq -r .config > actif.txt`, `${VMG} $VM/dataservice/template/config/attached/$S | jq -r .config > voulu.txt`, 'diff actif.txt voulu.txt', GET1('LAN-GI3', 'lan.json'), 'jq .templateDefinition.ipv6 lan.json', 'jq \'.templateDefinition.ipv6.address = {vipObjectType: "object", vipType: "variableName", vipValue: "", vipVariableName: "vpn10_lan_ipv6_address"}\' lan.json > lan2.json', `${VMP} -X PUT -d @lan2.json $VM/dataservice/template/feature/$(jq -r .templateId lan.json)`, `D=${DTID('BR-C8000V')}`, 'echo "{\\"templateId\\":\\"$D\\",\\"deviceIds\\":[\\"$S\\",\\"$B\\"],\\"isEdited\\":true,\\"isMasterEdited\\":false}" > demande.json', `${VMP} -d @demande.json $VM/dataservice/template/device/config/input > entree.json`, 'cat operateur.txt',
    heredoc('corrige.py', `import json

e = json.load(open('entree.json'))
for v in e['data']:
    if v['csv-host-name'] == 'wan-boutique01':
        v['//system/location'] = 'Boutique quai 4'
        v['/0/GigabitEthernet1/interface/ip/address'] = '198.51.100.14/30'
        v['/0/vpn-instance/ip/route/0.0.0.0/0/next-hop/vpn0_inet_next_hop/address'] = '198.51.100.13'
        v['/10/GigabitEthernet3/interface/ipv6/address'] = '2001:db8:3:10::1/64'
    print(v['csv-host-name'], [k for k in v if v[k] == ''])
corps = {'deviceTemplateList': [{'templateId': '', 'device': e['data'], 'isEdited': True, 'isMasterEdited': False}]}
json.dump(corps, open('attache.json', 'w'), indent=2)`), 'python3 corrige.py', 'jq --arg d "$D" \'{deviceTemplateList: [.deviceTemplateList[] | . + {templateId: $d}]}\' attache.json > envoi.json', `P=$(${VMP} -d @envoi.json $VM/dataservice/template/device/config/attachfeature | jq -r .id)`, 'python3 suivre.py $P'].join('\n'), 'wan-boutique01': 'enable\nshow sdwan control connections\nshow sdwan bfd sessions\nping vrf 10 2001:db8:1:10::21', 'wan-stade01': 'enable\nshow sdwan running-config | section Ethernet3' }, solOrder: ['ctrl', 'wan-boutique01', 'wan-stade01'],
  solutionSteps: ['Compare la configuration active et la configuration voulue de wan-stade01 : l\'IPv6 du VPN 10 a disparu du template LAN-GI3.', 'Répare LAN-GI3 par un <code>PUT</code> de l\'objet complet.', 'Redemande les variables des deux routeurs, corrige celles de la boutique d\'après <code>operateur.txt</code>, attache avec <code>isEdited</code> à vrai, suis la tâche jusqu\'au bout.'],
},
{
  id: 'cciapi-4', n: 4, title: 'L\'annexe avant midi', level: 'Intermédiaire', mins: 40, routers: { ctrl: {}, 'sw-annexe01': {} }, consoles: ['pm', 'dn'], firstWindow: 't:ctrl', nodes: CMP,
  fs: Object.assign({ 'fiche.txt': FICHE, 'suivi.py': SUIVI_DN }, FS0), init: L => { const d = L.D['sw-annexe01']; d.ntp = []; d.logh = []; }, post: K4.post,
  brief: `<p>L'annexe du stade ouvre à midi. Le switch <b>sw-annexe01</b> est câblé, allumé, et DNA Center ne le connaît pas. Tout le nécessaire est dans <code>fiche.txt</code>.</p><p><b>Cahier des charges</b> : tout passe par l'<b>API de DNA Center</b>. Aucune ligne tapée sur le switch : Karim relit le journal des accès.</p><p>Deux suivis différents t'attendent : certains appels rendent un <code>taskId</code>, d'autres un <code>executionId</code>. <code>suivi.py</code> sait lire les deux. <code>source jeton.sh</code> met le jeton dans <code>$K</code>.</p>`,
  objectives: [
    { t: 'Le bâtiment Global/Aurora/Stade/Annexe existe, avec sa position', c: safe((L, A) => { const s = A.site(L, 'Global/Aurora/Stade/Annexe'); return s && s.type === 'building' && (s.addr || s.lat != null); }) },
    { t: 'sw-annexe01 est à l\'inventaire, dans ce bâtiment, avec le rôle ACCESS', c: safe((L, A) => L.D['sw-annexe01'].inv && A.devSite(L, 'sw-annexe01') === 'Global/Aurora/Stade/Annexe' && L.dn.dev['sw-annexe01'].role === 'ACCESS') },
    { t: 'Il a reçu l\'heure et les journaux d\'Aurora, dans les deux familles', c: safe(L => X.NTP.every(h => L.D['sw-annexe01'].ntp.includes(h)) && X.LOGH.every(h => L.D['sw-annexe01'].logh.includes(h))) },
    { t: 'La bannière de l\'annexe est en place, et seulement là', c: safe((L, A) => /4412/.test(L.D['sw-annexe01'].motd) && !/4412/.test(JSON.stringify(X.setOf(L, 'Global/Aurora/Stade'))) && CAMPUS.slice(0, 5).every(n => !L.D[n].motd)) },
    { t: 'Les deux bornes sont dans le VLAN 40 BILLETTERIE ; le VLAN 30 VOIX existe', c: safe((L, A) => { const d = L.D['sw-annexe01']; return ['Gi1/0/1', 'Gi1/0/2'].every(p => +A.port(L, d.name, p).vlan === 40 && A.ifUp(L, d.name, p)) && d.vlans[40] === 'BILLETTERIE' && d.vlans[30] === 'VOIX'; }) },
    { t: 'Rien n\'a été tapé sur les équipements, et les autres n\'ont pas changé', c: safe(L => noCli(L) && K4.same(L)) },
  ],
  hints: ['Écris l\'ordre sur papier avant de taper : le site, ses réglages, l\'équipement, l\'affectation, le provisioning, puis le template. Chaque étape a besoin d\'un identifiant de la précédente, donc de sa <b>fin</b>, pas de son 202.', '<code>POST /site</code> et <code>assign-device-to-site</code> rendent un <code>executionId</code>. <code>POST /network-device</code>, <code>PUT /network/{siteId}</code> en v2 et tout <code>template-programmer</code> rendent un <code>taskId</code>. Lis le message d\'erreur d\'une tâche : il est précis.', 'L\'heure et les journaux sont <b>hérités</b> : n\'écris que la bannière (<code>settings.messageOfTheday</code>) sur l\'annexe. Mais un réglage de site n\'atteint le switch qu\'au provisioning : <code>POST /dna/intent/api/v1/business/sda/provision-device</code>.', 'Template : <code>POST project/{id}/template</code>, puis <code>POST template/version</code> (sans version, rien à déployer), puis <code>POST /dna/intent/api/v2/template-programmer/template/deploy</code> avec <code>targetInfo: [{"id": …, "type": "MANAGED_DEVICE_UUID", "params": {…}}]</code>.'],
  solution: { ctrl: ['cat fiche.txt', 'source jeton.sh', `E=$(${DNP} -d '{"type":"building","site":{"building":{"name":"Annexe","parentName":"Global/Aurora/Stade","address":"14 rue des Vestiaires, Paris","latitude":48.9361,"longitude":2.3573}}}' $DN/dna/intent/api/v1/site | jq -r .executionId)`, 'python3 suivi.py exe $E', `S=$(${DNG} "$DN/dna/intent/api/v1/site?name=Global/Aurora/Stade/Annexe" | jq -r '.response[0].id')`, `Q=$(${DNP} -X PUT -d '{"settings":{"messageOfTheday":{"bannerMessage":"Annexe : bornes en service, appeler le 4412","retainExistingBanner":"false"}}}' $DN/dna/intent/api/v2/network/$S | jq -r .response.taskId)`, 'python3 suivi.py task $Q', `A=$(${DNP} -d "{\\"ipAddress\\":[\\"10.40.255.22\\"],\\"type\\":\\"NETWORK_DEVICE\\",\\"cliTransport\\":\\"ssh\\",\\"userName\\":\\"netops\\",\\"password\\":\\"$PASS\\"}" $DN/dna/intent/api/v1/network-device | jq -r .response.taskId)`, 'python3 suivi.py task $A',
    `I=$(${DNG} $DN/dna/intent/api/v1/network-device/ip-address/10.40.255.22 | jq -r .response.id)`, `E=$(${DNP} -d '{"device":[{"ip":"10.40.255.22"}]}' $DN/dna/intent/api/v1/assign-device-to-site/$S/device | jq -r .executionId)`, 'python3 suivi.py exe $E', `P=$(${DNP} -d '{"deviceManagementIpAddress":"10.40.255.22","siteNameHierarchy":"Global/Aurora/Stade/Annexe"}' $DN/dna/intent/api/v1/business/sda/provision-device | jq -r .taskId)`, 'python3 suivi.py task $P', `R=$(${DNP} -X PUT -d "{\\"id\\":\\"$I\\",\\"role\\":\\"ACCESS\\",\\"roleSource\\":\\"MANUAL\\"}" $DN/dna/intent/api/v1/network-device/brief | jq -r .response.taskId)`, 'python3 suivi.py task $R',
    heredoc('annexe.j2', ANNEXE), heredoc('gabarit.py', `import json

corps = {'name': 'BORNES-ANNEXE', 'language': 'JINJA', 'softwareType': 'IOS-XE',
         'deviceTypes': [{'productFamily': 'Switches and Hubs'}],
         'templateContent': open('annexe.j2').read()}
json.dump(corps, open('gabarit.json', 'w'))`), 'python3 gabarit.py', `J=$(${DNG} "$DN/dna/intent/api/v1/template-programmer/project?name=Aurora" | jq -r '.[0].id')`, `C=$(${DNP} -d @gabarit.json $DN/dna/intent/api/v1/template-programmer/project/$J/template | jq -r .response.taskId)`, 'python3 suivi.py task $C', `G=$(${DNG} $DN/dna/intent/api/v1/template-programmer/template | jq -r '.[] | select(.name=="BORNES-ANNEXE") | .templateId')`, `V=$(${DNP} -d "{\\"templateId\\":\\"$G\\",\\"comments\\":\\"Ouverture\\"}" $DN/dna/intent/api/v1/template-programmer/template/version | jq -r .response.taskId)`, 'python3 suivi.py task $V', 'jq -n --arg g "$G" --arg i "$I" \'{templateId: $g, forcePushTemplate: true, targetInfo: [{id: $i, type: "MANAGED_DEVICE_UUID", params: {ports: ["GigabitEthernet1/0/1", "GigabitEthernet1/0/2"], vlan_borne: "40"}}]}\' > deploi.json', `X=$(${DNP} -d @deploi.json $DN/dna/intent/api/v2/template-programmer/template/deploy | jq -r .response.taskId)`, 'python3 suivi.py task $X'].join('\n'), 'sw-annexe01': 'enable\nshow vlan brief\nshow ntp associations\nshow running-config | include banner|logging' }, solOrder: ['ctrl', 'sw-annexe01'],
  solutionSteps: ['Crée le bâtiment (<code>POST /site</code>), attends la fin de l\'exécution, relis son identifiant.', 'Écris la bannière sur ce seul site (<code>PUT /network/{siteId}</code>, v2), ajoute l\'équipement, affecte-le, provisionne-le, fixe son rôle.', 'Crée le template, <b>committe une version</b>, déploie-le, suis la tâche. Vérifie par des <code>show</code>.'],
},
{
  id: 'cciapi-5', n: 5, title: '202 ne veut pas dire fait', level: 'Avancé', mins: 40, routers: { ctrl: {}, 'sw-acces07': {} }, consoles: ['pm', 'dn'], firstWindow: 't:ctrl', nodes: CMP,
  fs: Object.assign({ 'deploie.py': DEPLOIE, 'suivi.py': SUIVI_DN, 'voix.json': JSON.stringify({ templateId: TPLV, forcePushTemplate: true, targetInfo: [{ id: DV7, type: 'MANAGED_DEVICE_UUID', params: { vlan_voice: '30' } }] }, null, 2) + '\n' }, FS0),
  init: L => { const t = L.dn.tpl[0], d = L.D['sw-acces07']; t.vers = [{ v: 1, body: VT(2), c: 'Première version' }]; t.body = VT(3); t.by = 'sofiane'; for (const p of ['1', '2', '3']) d.ifs['GigabitEthernet1/0/' + p].voice = 0; d.ifs['GigabitEthernet1/0/3'].vlan = 20; L.dn.set['Global/Aurora/Siege'] = { ntpServer: ['10.10.20.51'] }; d.ntp = ['10.10.20.51']; }, post: L5.post,
  brief: `<p>Mercredi, 10 h. Léa : « Les téléphones du premier étage sont muets. Et l'accueil n'a plus <b>rien</b>, ni téléphone ni ordinateur. » Sofiane : « Impossible, mon script a répondu <b>202</b> partout. »</p><p>Hier, par API, il a fait trois choses sur <b>sw-acces07</b> : corriger et déployer le template <b>VOIX-ACCES</b>, « remettre d'équerre » le port de l'accueil, et changer le serveur de temps du bâtiment Siège. Depuis, les heures du switch sont fausses aussi.</p><p><b>Cahier des charges</b></p><ul><li>Ports Gi1/0/1 à 3 : données dans le VLAN 10, voix dans le VLAN 30.</li><li>L'heure d'Aurora, dans les deux familles, sur <b>tout</b> le bâtiment Siège.</li><li><code>deploie.py</code> ne ment plus : il attend la fin de la tâche, sort avec <b>0</b> si l'équipement est à jour, avec un code <b>non nul</b> sinon.</li><li>Par l'API seulement. Aucune ligne tapée sur un switch.</li></ul>`,
  objectives: [
    { t: 'Les trois ports ont la voix dans le VLAN 30 et les données dans le VLAN 10', c: safe((L, A) => voix(A, L)) },
    { t: 'sw-acces07 est à l\'heure par les deux familles', c: safe(L => JSON.stringify(L.D['sw-acces07'].ntp) === JSON.stringify(X.NTP) || X.NTP.every(h => L.D['sw-acces07'].ntp.includes(h)) && !L.D['sw-acces07'].ntp.includes('10.10.20.51')) },
    { t: 'Un prochain provisioning du bâtiment Siège ne cassera pas l\'heure', c: safe(L => { const s = X.setOf(L, 'Global/Aurora/Siege').ntpServer; return X.NTP.every(h => s.includes(h)) && s.length === 2; }) },
    { t: 'Rejoué sur un switch abîmé, deploie.py voix.json le répare avant de rendre la main avec 0', c: safe((L, A) => { const r = play(A, L, M => { for (const p of ['1', '2', '3']) M.D['sw-acces07'].ifs['GigabitEthernet1/0/' + p].voice = 0; }, 'python3 deploie.py voix.json'); return r.code === 0 && voix(A, r.M); }) },
    { t: 'Rejoué quand le switch est injoignable, il sort avec un code non nul', c: safe((L, A) => { const r = play(A, L, M => { A.link(M, 'sw-coeur01', 'Te1/0/2', false); }, 'python3 deploie.py voix.json'); return r.code !== 0 && r.ms > 3000; }) },
    { t: 'Rien n\'a été tapé sur les équipements, et les autres n\'ont pas changé', c: safe(L => noCli(L) && L5.same(L)) },
  ],
  hints: ['Lance <code>python3 deploie.py voix.json</code>, puis va lire ce que la tâche est devenue : <code>GET /dna/intent/api/v1/task</code>. Le champ <code>failureReason</code> parle.', 'Un nom de variable doit être celui du template, à la lettre. Quand la tâche réussit enfin, compte les ports réparés : la version déployée est la dernière <b>committée</b>, pas celle que tu lis dans l\'éditeur.', 'Le port de l\'accueil est dans le VLAN des serveurs. Le serveur de temps fautif est écrit au niveau du bâtiment : il cache celui d\'Aurora. Corriger le réglage ne suffit pas : l\'équipement attend un provisioning.', '<code>POST …/template/version</code>, <code>vlan_voix</code> dans <code>voix.json</code>, <code>PUT …/v2/network/{id du Siège}</code> avec les deux serveurs, <code>PUT …/business/sda/provision-device</code>. Dans le script : boucle sur <code>/task/{taskId}</code> jusqu\'à <code>endTime</code>, puis <code>isError</code>.'],
  solution: { ctrl: ['python3 deploie.py voix.json', 'source jeton.sh', 'sleep 10', `${DNG} $DN/dna/intent/api/v1/task | jq '.response[0]'`, `${DNG} $DN/dna/intent/api/v1/template-programmer/template/${TPLV} | jq -r '.templateContent, .templateParams[].parameterName'`, `${DNG} $DN/dna/intent/api/v1/template-programmer/template | jq -c '.[] | {name, versionsInfo}'`, `V=$(${DNP} -d '{"templateId":"${TPLV}","comments":"Trois ports"}' $DN/dna/intent/api/v1/template-programmer/template/version | jq -r .response.taskId)`, 'python3 suivi.py task $V', 'sed -i \'s/vlan_voice/vlan_voix/\' voix.json', heredoc('deploie.py', DEPLOIE2), 'python3 deploie.py voix.json', 'echo $?',
    `S=$(${DNG} "$DN/dna/intent/api/v1/site?name=Global/Aurora/Siege" | jq -r '.response[0].id')`, `${DNG} "$DN/dna/intent/api/v1/network?siteId=$S" | jq -c '.response[] | {key, value, inheritedGroupName}'`, `Q=$(${DNP} -X PUT -d '{"settings":{"ntpServer":["10.10.20.50","2001:db8:10:20::50"]}}' $DN/dna/intent/api/v2/network/$S | jq -r .response.taskId)`, 'python3 suivi.py task $Q', `P=$(${DNP} -X PUT -d '{"deviceManagementIpAddress":"10.10.255.17","siteNameHierarchy":"Global/Aurora/Siege"}' $DN/dna/intent/api/v1/business/sda/provision-device | jq -r .taskId)`, 'python3 suivi.py task $P'].join('\n'), 'sw-acces07': 'enable\nshow vlan brief\nshow interfaces gi1/0/3 switchport\nshow ntp associations' }, solOrder: ['ctrl', 'sw-acces07'],
  solutionSteps: ['Lis la tâche échouée (écran Activities ou <code>/task</code>) : la variable s\'appelle <code>vlan_voix</code>.', 'Committe la version corrigée du template, puis redéploie : trois ports, VLAN 10 et VLAN 30.', 'Remets les deux serveurs de temps au niveau du bâtiment, provisionne sw-acces07.', 'Ajoute à <code>deploie.py</code> la boucle de suivi et un vrai code de sortie.'],
},
{
  id: 'cciapi-6', n: 6, title: 'Prévenir sans qu\'on demande', level: 'Avancé', mins: 40, routers: { 'rt-siege01': {}, 'rt-stade01': {}, 'sw-coeur01': {}, col01: {} }, consoles: ['mdt'], firstWindow: 'topo', nodes: ['ctrl', 'col01', 'sw-coeur01', 'rt-siege01', 'rt-stade01', 'sw-acces07', 'sw-stade01'],
  init: L => { L.D['sw-coeur01'].sub[101] = mkSub(CPU, 'yang-push', { k: 'periodic', n: 6000 }, '10.10.255.11'); },
  brief: `<p>La fibre entre le siège et le stade est tombée dimanche. Le secours a pris le relais, si bien que <b>personne ne l'a su</b> avant mardi. Karim : « Je veux l'apprendre dans les cinq secondes. Sans qu'un script demande toutes les dix secondes si tout va bien. »</p><p><b>Cahier des charges</b></p><ul><li><b>rt-siege01</b> et <b>rt-stade01</b> signalent, <b>on-change</b> et en <b>gRPC</b>, chaque changement d'un voisin <b>OSPF</b> et chaque changement d'état d'une <b>interface</b>.</li><li><b>sw-coeur01</b> publie ses voisins <b>CDP</b>, on-change lui aussi. Son abonnement 101 (processeur, toutes les minutes) attend un collecteur depuis des semaines : il doit enfin arriver.</li><li>Collecteur : Telegraf sur <b>col01</b> (10.10.20.40), port <b>57500</b>, sans TLS, mesures dans <code>/var/log/telegraf/mdt.out</code>. Le pare-feu <b>reste actif</b>.</li><li>Les messages doivent partir <b>même quand la fibre est coupée</b>, d'où qu'elle tombe.</li><li>Configurations enregistrées.</li></ul>`,
  objectives: [
    { t: 'Le collecteur écoute sur 57500, le pare-feu est actif, l\'abonnement 101 arrive enfin', c: safe(L => L.col.run && L.col.ufw.on && L.col.act && L.col.act.port === 57500 && L.col.rx.some(r => r.d === 'sw-coeur01' && r.p === CPU)) },
    { t: 'Fibre coupée : les deux routeurs signalent la perte du voisin OSPF en moins de 5 secondes', c: safe((L, A) => { const R = after(A, L, M => A.link(M, 'rt-siege01', 'Gi3', false)); return ['rt-siege01', 'rt-stade01'].every(d => R.some(r => r.d === d && r.p === EVT + 'ospf-neighbor-state-change' && /down/.test(r.v.ospf_new_state))); }) },
    { t: 'Lien de secours coupé : les deux routeurs signalent l\'interface', c: safe((L, A) => { const R = after(A, L, M => A.link(M, 'rt-siege01', 'Gi4', false)); return ['rt-siege01', 'rt-stade01'].every(d => R.some(r => r.d === d && r.p === EVT + 'interface-state-change' && /Ethernet4/.test(r.v.if_name))); }) },
    { t: 'sw-coeur01 a publié ses voisins CDP, et publiera le prochain changement', c: safe((L, A) => L.col.rx.some(r => r.d === 'sw-coeur01' && r.p === CDP) && after(A, L, M => { M.D['sw-acces07'].host = 'sw-neuf'; }).some(r => r.d === 'sw-coeur01' && r.p === CDP)) },
    { t: 'Dix minutes sans incident : seul le processeur parle, une fois par minute', c: safe((L, A) => A.sub(L, 'sw-coeur01', s => s.xp === CPU && s.upd.k === 'periodic').length === 1 && A.sub(L, 'rt-siege01').length >= 2 && A.what(L, M => { const n = Object.assign({}, M.col.n); A.advance(M, 600000); const D = Object.keys(M.col.n).filter(k => M.col.n[k] > (n[k] || 0)); return D.length === 1 && M.col.n[D[0]] - (n[D[0]] || 0) <= 11; })) },
    { t: 'Les trois configurations sont enregistrées, et aucun lien n\'est resté coupé', c: safe((L, A) => ['rt-siege01', 'rt-stade01', 'sw-coeur01'].every(d => A.saved(L, d) && Object.keys(L.D[d].sub).length) && ['Gi2', 'Gi3', 'Gi4'].every(p => A.ifUp(L, 'rt-siege01', p))) },
  ],
  hints: ['Commence par la fin de la chaîne : sans collecteur qui écoute, aucun abonnement ne peut te renseigner. Sur col01 : <code>ss -lnt</code>, <code>sudo ufw status</code>, puis le fichier <code>/etc/telegraf/telegraf.d/mdt.conf</code> à créer.', 'Deux familles de données, deux <b>streams</b>. Un état qu\'on peut lire (CDP, processeur) passe par <code>yang-push</code>. Un événement (<code>ios-events-ios-xe-oper</code>) passe par <code>yang-notif-native</code>.', '« Même quand la fibre est coupée » : que devient l\'adresse source si elle est portée par l\'interface qui tombe ? Choisis une adresse qui ne tombe jamais.', `Sur rt-siege01 : <code>telemetry ietf subscription 201</code>, <code>encoding encode-kvgpb</code>, <code>filter xpath ${EVT}ospf-neighbor-state-change</code>, <code>stream yang-notif-native</code>, <code>update-policy on-change</code>, <code>source-address 10.10.255.1</code>, <code>receiver ip address 10.10.20.40 57500 protocol grpc-tcp</code>. 202 : <code>${EVT}interface-state-change</code>. sw-coeur01 : <code>${CDP}</code>, <code>yang-push</code>.`],
  solution: { col01: `ss -lnt\nsudo ufw status\n${heredoc('/etc/telegraf/telegraf.d/mdt.conf', MDT)}\ntelegraf --test\nsudo ufw allow 57500/tcp\nsudo systemctl restart telegraf\nss -lnt\ntail -n 2 /var/log/telegraf/mdt.out`, 'rt-siege01': `enable\nconfigure terminal\n${SUBC(201, EVT + 'ospf-neighbor-state-change', 'yang-notif-native', 'on-change', '10.10.255.1')}\n${SUBC(202, EVT + 'interface-state-change', 'yang-notif-native', 'on-change', '10.10.255.1')}\nend\nshow telemetry ietf subscription all\nshow telemetry ietf subscription 201 receiver\nwrite memory`, 'rt-stade01': `enable\nconfigure terminal\n${SUBC(201, EVT + 'ospf-neighbor-state-change', 'yang-notif-native', 'on-change', '10.40.255.1')}\n${SUBC(202, EVT + 'interface-state-change', 'yang-notif-native', 'on-change', '10.40.255.1')}\nend\nshow telemetry connection all\ncopy running-config startup-config\n`, 'sw-coeur01': `enable\nshow telemetry ietf subscription 101 detail\nconfigure terminal\n${SUBC(301, CDP, 'yang-push', 'on-change', '10.10.255.11')}\nend\nshow telemetry ietf subscription 301 receiver\nwrite memory` }, solOrder: ['col01', 'rt-siege01', 'rt-stade01', 'sw-coeur01'],
},
{
  id: 'cciapi-7', n: 7, title: 'Trois cents questions pour rien', level: 'Avancé', mins: 40, routers: { ctrl: {}, 'rt-siege01': {}, 'rt-stade01': {}, col01: {} }, consoles: ['pm', 'vm', 'mdt'], firstWindow: 't:ctrl', nodes: Object.keys({ ctrl: 1, vmanage: 1, dnac: 1, col01: 1, 'wan-siege01': 1, 'wan-stade01': 1, 'wan-boutique01': 1, 'wan-depot01': 1, 'sw-coeur01': 1, 'rt-siege01': 1, 'rt-stade01': 1 }),
  fs: Object.assign({ 'veille.py': VEILLE, 'cron.txt': '# Veille du réseau\n* * * * * python3 veille.py\n', 'alertes.log': '' }, FS0), cron: '# Veille du réseau\n* * * * * python3 veille.py\n', init: L => { mdtOn(L); },
  brief: `<p>La veille du réseau <b>marche</b>. Personne ne s'en plaint, sauf vManage : lent, processeur haut, et des dizaines de sessions ouvertes au nom de netops. Le script <code>veille.py</code> tourne chaque minute (<code>crontab -l</code>).</p><p>Rends les mêmes services, et prouve le gain par une mesure.</p><p><b>Cahier des charges</b></p><ul><li>Un WAN Edge injoignable ou une session BFD perdue donne une ligne dans <code>alertes.log</code> en <b>deux minutes</b> au plus, avec le nom du routeur. Un calme plat n'écrit rien.</li><li><b>45 requêtes API au plus en dix minutes</b>, contrôleurs réunis. Aucune lecture en <b>temps réel</b>. Aucune session vManage laissée ouverte.</li><li>La perte d'un voisin <b>OSPF</b> de rt-siege01 ou de rt-stade01 arrive dans <code>mdt.out</code> en <b>moins de dix secondes</b>. Le collecteur est prêt (gRPC, port 57500).</li></ul>`,
  objectives: [
    { t: 'Dix minutes de veille coûtent 45 requêtes au plus, sans lecture en temps réel', c: safe((L, A) => { const b = bench(A, L, 10 * MIN); return b.n > 0 && b.n <= 45 && b.rt === 0; }) },
    { t: 'La veille ne laisse aucune session ouverte derrière elle', c: safe((L, A) => A.what(L, M => { M.vm.ses = {}; const t = M.t; A.advance(M, 5 * MIN); return A.sessions(M) === 0 && M.http.log.some(x => x.by === 'cron' && x.t >= t); })) },
    { t: 'Un WAN Edge éteint donne une alerte à son nom en deux minutes', c: safe((L, A) => bench(A, L, 10 * MIN).n <= 45 && alert(A, L, M => A.power(M, 'wan-stade01', false), /ALERTE.*wan-stade01/)) },
    { t: 'Un accès perdu à la boutique donne une alerte en deux minutes, et le calme n\'en donne aucune', c: safe((L, A) => bench(A, L, 10 * MIN).n <= 45 && alert(A, L, M => A.cut(M, 'wan-boutique01', 'mpls', false), /ALERTE.*wan-boutique01/) && !alert(A, L, () => {}, /ALERTE/, 180000)) },
    { t: 'La perte d\'un voisin OSPF arrive au collecteur en moins de dix secondes, depuis les deux routeurs', c: safe((L, A) => { const R = after(A, L, M => A.link(M, 'rt-siege01', 'Gi3', false), 9000); return ['rt-siege01', 'rt-stade01'].every(d => R.some(r => r.d === d && /ospf-neighbor/.test(r.p))); }) },
    { t: 'La telemetry reste silencieuse quand rien ne change, et les configurations sont enregistrées', c: safe((L, A) => A.sub(L, 'rt-siege01').length && A.sub(L, 'rt-stade01').length && ['rt-siege01', 'rt-stade01'].every(d => A.saved(L, d)) && A.what(L, M => { const n = JSON.stringify(M.col.n); A.advance(M, 10 * MIN); return JSON.stringify(M.col.n) === n; })) },
  ],
  hints: ['Mesure avant de couper. Lance <code>python3 veille.py</code> une fois, puis compte ce qu\'il demande : qui se connecte, combien de fois, et quelles lectures partent jusqu\'au routeur.', 'Trois gaspillages côté vManage : une connexion par routeur, des vues lues puis jetées, une question par routeur là où une seule suffirait. vManage garde déjà l\'état BFD de <b>tous</b> les routeurs.', 'Côté campus, la question « OSPF va bien ? » n\'a pas besoin d\'être posée : le routeur peut prévenir. Dans ce cas, toute la partie DNA Center du script disparaît.', 'Par passage : <code>j_security_check</code>, <code>device?personality=vedge</code>, <code>data/device/state/BFDSessions</code>, <code>logout</code> : quatre requêtes. Et un abonnement <code>ospf-neighbor-state-change</code>, <code>yang-notif-native</code>, <code>on-change</code> sur chaque routeur.'],
  solution: { ctrl: `crontab -l\ngrep -n "s.get\\|requests\\." veille.py\nsource connexion.sh\n${VMG} "$VM/dataservice/data/device/state/BFDSessions?count=3" | jq .pageInfo\n${heredoc('veille.py', VEILLE2)}\nrm veille.json\npython3 veille.py\ncat veille.json | jq 'length'\n${VMG} $VM/logout\nrm vm.txt`, 'rt-siege01': `enable\nconfigure terminal\n${SUBC(201, EVT + 'ospf-neighbor-state-change', 'yang-notif-native', 'on-change', '10.10.255.1')}\nend\nshow telemetry ietf subscription 201 receiver\nwrite memory`, 'rt-stade01': `enable\nconfigure terminal\n${SUBC(201, EVT + 'ospf-neighbor-state-change', 'yang-notif-native', 'on-change', '10.40.255.1')}\nend\nshow telemetry ietf subscription 201 receiver\nwrite memory`, col01: 'journalctl -u telegraf -n 5\nsudo tcpdump -ni any port 57500' }, solOrder: ['ctrl', 'rt-siege01', 'rt-stade01', 'col01'],
  solutionSteps: ['Compte les requêtes d\'un passage, puis garde une seule connexion et une lecture en masse (<code>data/device/state/BFDSessions</code>). Termine par <code>/logout</code>.', 'Remplace l\'interrogation d\'OSPF par un abonnement on-change sur rt-siege01 et rt-stade01.', 'Supprime toute la partie DNA Center du script et vérifie que les alertes arrivent encore.'],
},
{
  id: 'cciapi-8', n: 8, title: 'Section 5 : programmabilité', level: 'Avancé', mins: 45, routers: { ctrl: {}, col01: {}, 'rt-siege01': {}, 'rt-stade01': {}, 'sw-stade01': {}, 'wan-depot01': {} }, consoles: ['pm', 'vm', 'dn', 'mdt'], firstWindow: 't:ctrl',
  fs: Object.assign({ 'taches.txt': FICHE8, 'suivre.py': SUIVRE, 'suivi.py': SUIVI_DN, 'sante.postman_collection.json': X.exportCol(SANTE()) }, FENV, FS0), cron: `* * * * * ${CRON8}\n`, pm: { col: [SANTE()] },
  init: L => {
    const c = L.col; mdtOn(L); c.fs[X.TDIR + 'mdt.conf'] = '[[inputs.cisco_telemetry_mdt]]\n  transport = "tcp"\n  service_address = "127.0.0.1:57500\n'; c.fs[X.TOUT] = ''; X.colStart(L); c.rx = []; c.n = {};
    L.D['rt-siege01'].sub[201] = mkSub(EVT + 'ospf-neighbor-state-change', 'yang-push', { k: 'on-change' }, '10.10.255.1'); L.D['rt-stade01'].sub[201] = mkSub(EVT + 'ospf-neighbor-state-change', 'yang-notif-native', { k: 'on-change' }, '10.14.0.2');
    L.dn.tpl.push(X.mkTpl('CAMERAS', 'Aurora', CAM, { vers: [], by: 'sofiane' }));
  }, post: L8.post,
  brief: `<p>Une section de lab blanc, 45 minutes. Le cahier des charges complet est dans <code>taches.txt</code> : quatre tâches indépendantes, dans l'ordre que tu veux.</p><ul><li><b>T1, panne</b> : la telemetry OSPF n'arrive plus sur col01.</li><li><b>T2, construction</b> : l'heure en IPv4 et en IPv6 sur les quatre WAN Edge, par les templates existants, dépôt compris.</li><li><b>T3, déploiement</b> : le VLAN des caméras sur sw-stade01, par DNA Center.</li><li><b>T4, optimisation</b> : une collection Postman qui sait échouer, moins souvent, sans session oubliée ni secret écrit.</li></ul><p>Pas de CLI sur sw-stade01. Aucun nouveau feature template sur vManage.</p>`,
  objectives: [
    { t: 'T1. Fibre coupée : les deux routeurs préviennent col01, pare-feu actif', c: safe((L, A) => { const R = after(A, L, M => A.link(M, 'rt-siege01', 'Gi3', false)); return L.col.ufw.on && ['rt-siege01', 'rt-stade01'].every(d => R.some(r => r.d === d && /ospf-neighbor/.test(r.p))); }) },
    { t: 'T2. Les quatre WAN Edge ont les deux serveurs de temps, et leurs templates sont synchronisés', c: safe((L, A) => EDGES.every(n => A.synced(L, n) && X.NTP.every(h => A.edge(L, n).m.ntp.some(x => x.h === h || X.eq6(x.h, h))))) },
    { t: 'T2. wan-depot01 suit BR-C8000V, et tous les sites se joignent dans les deux familles', c: safe((L, A) => A.edge(L, 'wan-depot01').tpl === A.dt(L, 'BR-C8000V').templateId && EDGES.every(a => EDGES.every(b => a === b || A.both(L, a, b)) && A.colors(L, a).length === 2)) },
    { t: 'T3. Gi1/0/2 de sw-stade01 est dans le VLAN 50 CAMERAS, déployé par le template', c: safe((L, A) => +A.port(L, 'sw-stade01', 'Gi1/0/2').vlan === 50 && L.D['sw-stade01'].vlans[50] === 'CAMERAS' && !L.D['sw-stade01'].touched && A.tpl(L, 'CAMERAS').vers.length > 0) },
    { t: 'T4. La collection réussit quand tout va bien, échoue dès qu\'un WAN Edge est injoignable', c: safe((L, A) => EDGES.every(n => { const r = play(A, L, M => { M.cron = ''; A.power(M, n, false); }, CRON8); return r.code !== 0 && r.M.http.log.some(x => x.by === 'newman' && x.t >= r.t0); }) && play(A, L, M => { M.cron = ''; }, CRON8).code === 0) },
    { t: 'T4. Elle tourne toutes les cinq minutes, sans session oubliée ni mot de passe dans un fichier', c: safe((L, A) => A.what(L, M => { M.vm.ses = {}; const n = M.croned || 0; A.advance(M, 30 * MIN); return (M.croned || 0) - n === 6 && A.sessions(M) === 0; }) && !Object.values(L.fs).some(t => t.includes(X.PW)) && !L.cron.includes(X.PW)) },
    { t: 'Rien d\'autre n\'a changé : autres switchs, structure des templates, aucun nouveau feature template', c: safe(L => L8.same(L) && L.vm.ft.length === 12) },
  ],
  hints: ['Lis les quatre tâches en entier d\'abord. T3 est courte. T1 se lit de bout en bout : <code>systemctl status telegraf</code> avant les routeurs. T2 demande de l\'attente : lance-la, puis avance ailleurs.', 'T1 : trois fautes sur col01 (le fichier ne se charge pas, l\'écoute, le transport), une par routeur (le stream, l\'adresse source). T4 : un code 200 ne prouve pas que les routeurs vont bien, et un seul des quatre éteint doit suffire.', 'T2 : NTP-SIEGE est utilisé par <b>deux</b> device templates. Le <code>PUT</code> te rend <code>masterTemplatesAffected</code> : renvoie chacun, avec <code>isEdited</code> à vrai, et ajoute le dépôt à BR-C8000V avec ses adresses actuelles (<code>show sdwan running-config</code>).', 'T3 : le template n\'a aucune version : <code>template/version</code>, puis <code>deploy</code> avec <code>vlan_cam</code>. T4 : un <code>pm.expect</code> sur <code>reachability</code> des quatre, <code>*/5 * * * *</code>, et la requête Deconnexion doit encore partir quand le test échoue.'],
  solution: {
    col01: `sudo systemctl status telegraf\n${heredoc('/etc/telegraf/telegraf.d/mdt.conf', MDT)}\nsudo systemctl restart telegraf\nsudo ufw status`, 'rt-siege01': 'enable\nshow telemetry ietf subscription 201 detail\nconfigure terminal\ntelemetry ietf subscription 201\nstream yang-notif-native\nend\nshow telemetry ietf subscription 201 receiver\nwrite memory', 'rt-stade01': 'enable\nshow telemetry ietf subscription 201 detail\nconfigure terminal\ntelemetry ietf subscription 201\nsource-address 10.40.255.1\nend\nwrite memory',
    ctrl: ['cat taches.txt', 'source jeton.sh', `G=$(${DNG} $DN/dna/intent/api/v1/template-programmer/template | jq -r '.[] | select(.name=="CAMERAS") | .templateId')`, `I=$(${DNG} $DN/dna/intent/api/v1/network-device/ip-address/10.40.255.21 | jq -r .response.id)`, `V=$(${DNP} -d "{\\"templateId\\":\\"$G\\",\\"comments\\":\\"v1\\"}" $DN/dna/intent/api/v1/template-programmer/template/version | jq -r .response.taskId)`, 'python3 suivi.py task $V', `Q=$(${DNP} -d "{\\"templateId\\":\\"$G\\",\\"targetInfo\\":[{\\"id\\":\\"$I\\",\\"type\\":\\"MANAGED_DEVICE_UUID\\",\\"params\\":{\\"vlan_cam\\":\\"50\\"}}]}" $DN/dna/intent/api/v2/template-programmer/template/deploy | jq -r .response.taskId)`, 'python3 suivi.py task $Q',
      heredoc('heure.py', `import json
import os
import sys
import time

import requests

VM = os.environ['VM'] + '/dataservice'
s = requests.Session()
s.verify = os.environ['CA']
s.post(os.environ['VM'] + '/j_security_check', data={'j_username': 'netops', 'j_password': os.environ['PASS']})
s.headers['X-XSRF-TOKEN'] = s.get(VM + '/client/token').text

ntp = [t for t in s.get(VM + '/template/feature').json()['data'] if t['templateName'] == 'NTP-SIEGE'][0]['templateId']
t = s.get(VM + '/template/feature/object/' + ntp).json()
srv = t['templateDefinition']['server']['vipValue']
if len(srv) == 1:
    neuf = json.loads(json.dumps(srv[0]))
    neuf['name']['vipValue'] = '2001:db8:10:20::50'
    srv.append(neuf)
r = s.put(VM + '/template/feature/' + ntp, json=t)
r.raise_for_status()
print('à renvoyer :', r.json()['masterTemplatesAffected'])

edges = {d['host-name']: d['uuid'] for d in s.get(VM + '/device', params={'personality': 'vedge'}).json()['data']}
depot = {'//system/host-name': 'wan-depot01', '//system/system-ip': '10.255.0.44', '//system/site-id': '104',
         '//system/location': 'Depot', '/0/GigabitEthernet1/interface/ip/address': '198.51.100.18/30',
         '/0/GigabitEthernet2/interface/ip/address': '172.16.4.2/30',
         '/0/vpn-instance/ip/route/0.0.0.0/0/next-hop/vpn0_inet_next_hop/address': '198.51.100.17',
         '/0/vpn-instance/ip/route/0.0.0.0/0/next-hop/vpn0_mpls_next_hop/address': '172.16.4.1',
         '/10/GigabitEthernet3/interface/ip/address': '10.4.10.1/24',
         '/10/GigabitEthernet3/interface/ipv6/address': '2001:db8:4:10::1/64'}
liste = []
for m in s.get(VM + '/template/device').json()['data']:
    ids = [d['uuid'] for d in s.get(VM + '/template/device/config/attached/' + m['templateId']).json()['data']]
    if m['templateName'] == 'BR-C8000V':
        ids.append(edges['wan-depot01'])
    e = s.post(VM + '/template/device/config/input', json={'templateId': m['templateId'], 'deviceIds': ids,
                                                         'isEdited': True, 'isMasterEdited': False}).json()['data']
    for v in e:
        if v['csv-host-name'] == 'wan-depot01':
            v.update(depot)
    liste.append({'templateId': m['templateId'], 'device': e, 'isEdited': True, 'isMasterEdited': False})
p = s.post(VM + '/template/device/config/attachfeature', json={'deviceTemplateList': liste}).json()['id']
while True:
    t = s.get(VM + '/device/action/status/' + p).json()
    if t['summary']['status'] == 'done':
        break
    time.sleep(5)
for d in t['data']:
    print(d['host-name'], d['status'])
s.get(os.environ['VM'] + '/logout')
sys.exit(0 if t['summary']['count'].get('Success') == 4 else 1)`), 'python3 heure.py',
      heredoc('test.py', `import json

c = json.load(open('sante.postman_collection.json'))
test = '''${SANTE2}'''
for q in c['item']:
    if q['name'] == 'WAN Edge':
        q['event'] = [{'listen': 'test', 'script': {'type': 'text/javascript', 'exec': test.split('\\n')}}]
json.dump(c, open('sante.postman_collection.json', 'w'), indent=2)`), 'python3 test.py', CRON8, heredoc('cron.txt', `*/5 * * * * ${CRON8}`), 'crontab cron.txt', 'crontab -l'].join('\n'),
    'wan-depot01': 'enable\nshow sdwan system status | include template\nshow sdwan running-config | include ntp', 'sw-stade01': 'enable\nshow vlan brief',
  }, solOrder: ['col01', 'rt-siege01', 'rt-stade01', 'ctrl', 'wan-depot01', 'sw-stade01'],
  solutionSteps: ['<b>T1</b> : répare <code>mdt.conf</code> (guillemet, <code>grpc</code>, <code>:57500</code>), redémarre Telegraf, corrige le stream de rt-siege01 et la source de rt-stade01.', '<b>T3</b> : committe CAMERAS, déploie-le avec <code>vlan_cam</code> à 50.', '<b>T2</b> : ajoute le serveur IPv6 à NTP-SIEGE, renvoie BR-C8000V (dépôt compris) et DC-C8000V avec <code>isEdited</code>.', '<b>T4</b> : teste <code>reachability</code> dans la collection, exporte-la, planifie-la toutes les cinq minutes.'],
},
];
for (const l of LABS) { l.solve = L => replay(L, l); }
X.LABS = G.LABS = LABS;
X.T = { FS0, CONNEXION, JETON, SUIVRE, SUIVI_DN, MDT, EVT, CDP, CPU, SUBC, mkSub, mdtOn, VMG, VMP, DNG, DNP, CAM };
})(typeof window !== 'undefined' ? window : globalThis);

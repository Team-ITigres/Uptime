/* Missions Automatisation */
(function (G) {
'use strict';
const CFG = '[defaults]\ninventory = hosts.yml\nhost_key_checking = False\n';
const HOSTS = (o = {}) => `---
all:
  vars:
    ansible_connection: ansible.netcommon.network_cli
    ansible_network_os: cisco.ios.ios
    ansible_user: netops
    ansible_password: Aurora2026
  children:
    access:
      hosts:
        SW1:
          ansible_host: 10.0.0.11
        SW2:
          ansible_host: ${o.sw2 || '10.0.0.12'}
${o.noSw3 ? '' : '        SW3:\n          ansible_host: 10.0.0.13\n'}`;
const BASE = 'vlan 10\n name UTILISATEURS\nvlan 20\n name TELEPHONIE\ninterface Gi1/0/1\n description PC-ACCUEIL\n switchport access vlan 10\ninterface Gi1/0/2\n description TEL-ACCUEIL\n switchport access vlan 20\ninterface Gi1/0/24\n description UPLINK';
const SW = (extra = {}) => ({
  CTRL: { kind: 'ctrl' },
  SW1: { mgmt: '10.0.0.11', cfg: 'hostname SW1\n' + BASE + (extra.SW1 || '') },
  SW2: { mgmt: '10.0.0.12', cfg: 'hostname SW2\n' + BASE + (extra.SW2 || '') },
  SW3: { mgmt: '10.0.0.13', cfg: 'hostname SW3\n' + BASE + (extra.SW3 || '') },
});
const pos = { CTRL: [180, 146], SW1: [500, 64], SW2: [500, 150], SW3: [500, 236] };
const ases = [{ label: 'Administration · 10.0.0.0/24', x: 420, y: 6, w: 332, h: 288, cls: 'a1' }];
const V3 = (L, A, ids) => ['SW1', 'SW2', 'SW3'].every(s => ids.every(([id, n]) => A.vlans(L, s)[id] === n));
const runOk = r => r && !r.check && ['SW1', 'SW2', 'SW3'].every(h => r.hosts[h] && !r.hosts[h].failed && !r.hosts[h].unreachable);
const VLANSYML = (extra = '') => `---
vlans:
  - vlan_id: 10
    name: UTILISATEURS
  - vlan_id: 20
    name: TELEPHONIE
  - vlan_id: 30
    name: IMPRIMANTES
${extra}`;
const SITE = `---
- name: VLAN de référence (source de vérité Git)
  hosts: access
  gather_facts: false

  tasks:
    - name: Appliquer la liste de VLAN
      cisco.ios.ios_vlans:
        config: "{{ vlans }}"
        state: overridden
`;
const NTPJ2 = v => `{% for srv in ntp_servers %}\nntp server {{ ${v} }}\n{% endfor %}\n`;

const LABS = [
{ id: 'auto-1', n: 1, title: 'Le premier contact', level: 'Fondation', mins: 12,
  brief: '<p>Le poste <b>CTRL</b> doit piloter les trois switches de l\'agence. L\'inventaire <code>hosts.yml</code> a été commencé par un collègue… et il y a deux soucis.</p><p>Objectif : que <code>ansible access -m ping</code> réponde <b>pong</b> pour <b>SW1, SW2 et SW3</b>. Les adresses de gestion sont 10.0.0.11, .12 et .13.</p>',
  routers: SW(), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS({ sw2: '10.0.0.21', noSw3: true }) }, pos, ases,
  objectives: [
    { t: 'SW2 a la bonne adresse dans l\'inventaire', c: (L, A) => A.yaml(L, 'hosts.yml')?.all?.children?.access?.hosts?.SW2?.ansible_host === '10.0.0.12' },
    { t: 'SW3 est dans le groupe access', c: (L, A) => A.yaml(L, 'hosts.yml')?.all?.children?.access?.hosts?.SW3?.ansible_host === '10.0.0.13' },
    { t: 'Un ping Ansible réussit sur les trois switches', c: (L, A) => A.adhoc(L).some(r => ['SW1', 'SW2', 'SW3'].every(h => r.res[h] === 'ok')) },
  ],
  hints: ['Lis l\'inventaire : <code>cat hosts.yml</code>, puis essaie <code>ansible access -m ping</code>.', 'Corrige l\'adresse : <code>sed -i \'s/10.0.0.21/10.0.0.12/\' hosts.yml</code>.', 'SW3 manque : ajoute deux lignes en fin de fichier, avec exactement 8 puis 10 espaces : <code>echo "        SW3:" >> hosts.yml</code> puis <code>echo "          ansible_host: 10.0.0.13" >> hosts.yml</code>. Vérifie avec <code>ansible-inventory --graph</code>.'],
  solution: { CTRL: 'sed -i \'s/10.0.0.21/10.0.0.12/\' hosts.yml\necho "        SW3:" >> hosts.yml\necho "          ansible_host: 10.0.0.13" >> hosts.yml\nansible access -m ping' },
},
{ id: 'auto-2', n: 2, title: 'Premier playbook', level: 'Fondation', mins: 12,
  brief: '<p>Les nouvelles imprimantes arrivent demain : il faut le <b>VLAN 30 IMPRIMANTES</b> sur les trois switches. Le playbook <code>vlans.yml</code> est prêt… presque : il échoue.</p><p><b>Deux erreurs</b> dans le playbook. Corrige-les, puis lance-le.</p>',
  routers: SW(), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'vlans.yml': `---\n- name: Déployer le VLAN imprimantes\n  hosts: acces\n  gather_facts: false\n\n  tasks:\n    - name: VLAN 30 IMPRIMANTES\n      cisco.ios.ios_vlan:\n        config:\n          - vlan_id: 30\n            name: IMPRIMANTES\n        state: merged\n` }, pos, ases,
  objectives: [
    { t: 'Le playbook s\'exécute sur les trois switches sans erreur', c: (L, A) => A.runs(L).some(runOk) },
    { t: 'VLAN 30 IMPRIMANTES présent partout', c: (L, A) => V3(L, A, [[30, 'IMPRIMANTES']]) },
  ],
  hints: ['Lance <code>ansible-playbook vlans.yml</code> et lis la première ligne d\'erreur : elle cite le nom du module.', 'Le module des VLAN s\'appelle <code>cisco.ios.ios_vlans</code> (au pluriel). <code>sed -i \'s/ios_vlan:/ios_vlans:/\' vlans.yml</code>.', 'Ensuite : « Could not match supplied host pattern ». Le groupe s\'appelle <b>access</b>. <code>sed -i \'s/hosts: acces$/hosts: access/\' vlans.yml</code>.'],
  solution: { CTRL: 'sed -i \'s/ios_vlan:/ios_vlans:/\' vlans.yml\nsed -i \'s/hosts: acces$/hosts: access/\' vlans.yml\nansible-playbook vlans.yml' },
},
{ id: 'auto-3', n: 3, title: 'Regarder avant de toucher', level: 'Intermédiaire', mins: 15,
  brief: '<p>Le playbook <code>standard.yml</code> décrit les VLAN standard d\'Aurora. Les switches ont dérivé : on ne sait pas exactement comment.</p><p>Méthode imposée par le responsable : <b>d\'abord</b> un passage en <code>--check --diff</code> pour voir ce qui changerait, <b>ensuite</b> l\'application, <b>enfin</b> un second passage qui doit afficher <b>changed=0</b> partout : la preuve de l\'idempotence.</p>',
  routers: SW({ SW2: '\nvlan 20\n name VOIP\nvlan 30\n name IMPRIMANTES', SW1: '\nvlan 30\n name IMPRIMANTES' }), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'standard.yml': `---\n- name: VLAN standard Aurora\n  hosts: access\n  gather_facts: false\n\n  tasks:\n    - name: VLAN standard\n      cisco.ios.ios_vlans:\n        config:\n          - vlan_id: 10\n            name: UTILISATEURS\n          - vlan_id: 20\n            name: TELEPHONIE\n          - vlan_id: 30\n            name: IMPRIMANTES\n        state: merged\n` }, pos, ases,
  objectives: [
    { t: 'Un passage --check a eu lieu AVANT toute modification', c: (L, A) => { const r = A.runs(L); const c = r.findIndex(x => x.check), m = r.findIndex(x => !x.check); return c >= 0 && (m < 0 || c < m); } },
    { t: 'Les trois switches sont conformes au standard', c: (L, A) => V3(L, A, [[10, 'UTILISATEURS'], [20, 'TELEPHONIE'], [30, 'IMPRIMANTES']]) },
    { t: 'Le dernier passage réel affiche changed=0 partout', c: (L, A) => { const r = A.lastRun(L, false); return runOk(r) && Object.values(r.hosts).every(h => h.changed === 0) && A.runs(L).filter(x => !x.check).length >= 2; } },
  ],
  hints: ['<code>ansible-playbook standard.yml --check --diff</code> : rien n\'est modifié, mais tu vois les lignes <code>+</code> / <code>-</code> qui seraient appliquées.', 'Puis sans --check : <code>ansible-playbook standard.yml</code>.', 'Relance exactement la même commande : un playbook idempotent n\'a plus rien à changer, donc <b>changed=0</b>.'],
  solution: { CTRL: 'ansible-playbook standard.yml --check --diff\nansible-playbook standard.yml\nansible-playbook standard.yml' },
},
{ id: 'auto-4', n: 4, title: 'Variables et templates', level: 'Intermédiaire', mins: 18,
  brief: '<p>Chaque switch doit utiliser les serveurs NTP de son site : <b>10.0.0.250</b> et <b>10.0.0.251</b> au siège (SW1, SW2), mais <b>10.3.0.250</b> pour SW3, à Lyon.</p><p>Le playbook <code>base.yml</code> pousse le template <code>templates/ntp.j2</code>. Les valeurs sont dans <code>group_vars/</code> et <code>host_vars/</code>. <b>Deux erreurs</b> empêchent le bon résultat.</p>',
  routers: SW(), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'base.yml': `---\n- name: Configuration de base\n  hosts: access\n  gather_facts: false\n\n  tasks:\n    - name: Serveurs NTP depuis le template\n      cisco.ios.ios_config:\n        src: ntp.j2\n`, 'templates/ntp.j2': NTPJ2('srv'), 'group_vars/all.yml': '---\nntp_server:\n  - 10.0.0.250\n  - 10.0.0.251\n', 'host_vars/sw3.yml': '---\n# Site de Lyon\nntp_servers:\n  - 10.3.0.250\n' }, pos, ases,
  objectives: [
    { t: 'SW1 et SW2 utilisent 10.0.0.250 et 10.0.0.251', c: (L, A) => ['SW1', 'SW2'].every(s => ['10.0.0.250', '10.0.0.251'].every(x => A.dev(L, s).ntp.includes(x))) },
    { t: 'SW3 utilise 10.3.0.250 (et pas les serveurs du siège)', c: (L, A) => A.dev(L, 'SW3').ntp.includes('10.3.0.250') && !A.dev(L, 'SW3').ntp.includes('10.0.0.250') },
    { t: 'Le playbook passe sans erreur sur les trois', c: (L, A) => runOk(A.lastRun(L, false)) },
  ],
  hints: ['Lance le playbook : « AnsibleUndefinedVariable: \'ntp_servers\' is undefined ». Compare avec <code>cat group_vars/all.yml</code>.', 'Ansible cherche <code>host_vars/&lt;nom exact de l\'hôte&gt;.yml</code>, sensible à la casse : <code>ls host_vars</code>.', '<code>sed -i \'s/ntp_server:/ntp_servers:/\' group_vars/all.yml</code> et <code>mv host_vars/sw3.yml host_vars/SW3.yml</code>. Vérifie avec <code>ansible-inventory --host SW3</code>, puis lance <code>ansible-playbook base.yml</code>.'],
  solution: { CTRL: 'sed -i \'s/ntp_server:/ntp_servers:/\' group_vars/all.yml\nmv host_vars/sw3.yml host_vars/SW3.yml\nansible-playbook base.yml' },
},
{ id: 'auto-5', n: 5, title: 'Parle à l\'API', level: 'Intermédiaire', mins: 15,
  brief: '<p>Pas d\'Ansible cette fois : l\'outil de supervision veut des descriptions d\'interface propres, et il passera par l\'<b>API RESTCONF</b> de SW2. Teste-la à la main avec <code>curl</code> d\'abord.</p><p>Identifiants : <b>netops / Aurora2026</b>. Le switch a un certificat auto-signé. Interface visée : <b>GigabitEthernet1/0/24</b> de SW2, à décrire en <b>UPLINK-CORE1</b>.</p>',
  routers: SW(), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'notes-api.txt': 'RESTCONF — rappels\n  Base      : https://<switch>/restconf/data/\n  Interfaces: ietf-interfaces:interfaces/interface=<nom encodé>\n  Lire      : GET   + en-tête Accept: application/yang-data+json\n  Modifier  : PATCH + en-tête Content-Type: application/yang-data+json + -d \'<json>\'\n' }, pos, ases,
  objectives: [
    { t: 'Lecture de l\'interface via l\'API (GET → 200)', c: (L, A) => A.rest(L).some(r => r.host === 'SW2' && r.m === 'GET' && r.code === 200 && /interface=/.test(r.path)) },
    { t: 'Modification via l\'API (PATCH ou PUT → 204)', c: (L, A) => A.rest(L).some(r => r.host === 'SW2' && /PATCH|PUT/.test(r.m) && r.code === 204) },
    { t: 'Gi1/0/24 de SW2 décrite UPLINK-CORE1', c: (L, A) => A.dev(L, 'SW2').ifs['Gi1/0/24'].desc === 'UPLINK-CORE1' },
  ],
  hints: ['<code>cat notes-api.txt</code>. Dans une URL, le <b>/</b> du nom d\'interface s\'écrit <code>%2F</code> : <code>interface=GigabitEthernet1%2F0%2F24</code>.', 'Lecture : <code>curl -k -u netops:Aurora2026 -H "Accept: application/yang-data+json" https://10.0.0.12/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet1%2F0%2F24</code>', 'Écriture : même URL avec <code>-X PATCH -H "Content-Type: application/yang-data+json" -d \'{"ietf-interfaces:interface":{"name":"GigabitEthernet1/0/24","description":"UPLINK-CORE1"}}\'</code>. Ajoute <code>-i</code> pour voir le code HTTP.'],
  solution: { CTRL: 'curl -k -u netops:Aurora2026 -H "Accept: application/yang-data+json" https://10.0.0.12/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet1%2F0%2F24\ncurl -k -i -u netops:Aurora2026 -X PATCH -H "Content-Type: application/yang-data+json" -d \'{"ietf-interfaces:interface":{"name":"GigabitEthernet1/0/24","description":"UPLINK-CORE1"}}\' https://10.0.0.12/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet1%2F0%2F24' },
},
{ id: 'auto-6', n: 6, title: 'La dérive', level: 'Avancé', mins: 18,
  brief: '<p>Les VLAN d\'Aurora sont décrits dans Git (<code>group_vars/all.yml</code>) : c\'est la <b>source de vérité</b>. Mais quelqu\'un a bricolé les switches à la main.</p><p>Nouvelle demande : le <b>VLAN 40 CAMERAS</b>. Fais-le <b>par Git</b> : modifie la donnée, commit, push, puis déploie. À la fin, les switches doivent être <b>exactement</b> conformes au dépôt, ni plus ni moins.</p>',
  routers: SW({ SW1: '\nvlan 30\n name IMPRIMANTES\nvlan 99\n name TEST-JEAN', SW2: '\nvlan 30\n name IMPRIMANTES' }), git: { msg: 'VLAN de référence' },
  files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'site.yml': SITE, 'group_vars/all.yml': VLANSYML() }, pos, ases,
  objectives: [
    { t: 'VLAN 40 CAMERAS ajouté dans group_vars/all.yml', c: (L, A) => (A.yaml(L, 'group_vars/all.yml')?.vlans || []).some(v => v.vlan_id === 40 && v.name === 'CAMERAS') },
    { t: 'Changement commité et poussé (git push)', c: (L, A) => A.clean(L) && A.git(L).commits.length > 1 && A.git(L).pushed === A.git(L).commits.length && /vlan_id: 40/.test(A.git(L).commits.slice(-1)[0].files['group_vars/all.yml'] || '') },
    { t: 'Plus aucune dérive : chaque switch a exactement les VLAN 10, 20, 30, 40', c: (L, A) => ['SW1', 'SW2', 'SW3'].every(s => Object.keys(A.vlans(L, s)).map(Number).sort((a, b) => a - b).join() === '1,10,20,30,40') && V3(L, A, [[40, 'CAMERAS'], [30, 'IMPRIMANTES']]) },
  ],
  hints: ['Commence par mesurer la dérive : <code>ansible-playbook site.yml --check --diff</code>. Que verrait SW1 disparaître ? Que gagnerait SW3 ?', 'Ajoute le VLAN à la fin de la liste (2 puis 4 espaces) : <code>echo "  - vlan_id: 40" >> group_vars/all.yml</code> et <code>echo "    name: CAMERAS" >> group_vars/all.yml</code>. Contrôle : <code>git diff</code>.', '<code>git add group_vars/all.yml</code>, <code>git commit -m "Ajout VLAN 40 CAMERAS"</code>, <code>git push</code>, puis <code>ansible-playbook site.yml</code>. Le state <b>overridden</b> supprime ce qui n\'est pas dans la liste.'],
  solution: { CTRL: 'ansible-playbook site.yml --check --diff\necho "  - vlan_id: 40" >> group_vars/all.yml\necho "    name: CAMERAS" >> group_vars/all.yml\ngit add group_vars/all.yml\ngit commit -m "Ajout VLAN 40 CAMERAS"\ngit push\nansible-playbook site.yml' },
},
{ id: 'auto-7', n: 7, title: 'Vendredi, 17 h', level: 'Avancé', mins: 25,
  brief: '<p>Un stagiaire a préparé le déploiement du week-end (VLAN 40 CAMERAS et NTP sur tout le parc) puis il est parti. <code>ansible-playbook site.yml</code> échoue.</p><p><b>Trois erreurs</b>, dans trois fichiers différents. Objectif : un passage complet, sans échec, et un parc conforme.</p>',
  routers: SW({ SW1: '\nvlan 30\n name IMPRIMANTES', SW2: '\nvlan 30\n name IMPRIMANTES', SW3: '\nvlan 30\n name IMPRIMANTES' }),
  files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'site.yml': SITE + `\n    - name: Serveurs NTP\n      cisco.ios.ios_config:\n        src: ntp.j2\n`, 'group_vars/all.yml': VLANSYML('  - vlan_id: 40\n     name: CAMERAS\n\nntp_servers:\n  - 10.0.0.250\n'), 'host_vars/SW3.yml': '---\n# Mot de passe local de SW3 (site de Lyon)\nansible_password: Aurora2025\n', 'templates/ntp.j2': NTPJ2('server') }, pos, ases,
  objectives: [
    { t: 'Le passage complet réussit sur les trois switches', c: (L, A) => { const r = A.lastRun(L, false); return runOk(r) && Object.values(r.hosts).every(h => h.ok >= 2); } },
    { t: 'VLAN 40 CAMERAS déployé partout', c: (L, A) => V3(L, A, [[40, 'CAMERAS']]) },
    { t: 'NTP 10.0.0.250 configuré partout', c: (L, A) => ['SW1', 'SW2', 'SW3'].every(s => A.dev(L, s).ntp.includes('10.0.0.250')) },
  ],
  hints: ['Premier message : erreur YAML. <code>yamllint group_vars/all.yml</code> donne la ligne. Compte les espaces avec <code>cat -n group_vars/all.yml</code>.', 'Ensuite SW3 seul refuse la connexion : cherche ce qui est propre à SW3 (<code>ls host_vars</code>). Les autres switches utilisent Aurora2026.', 'Enfin « \'server\' is undefined » : dans <code>templates/ntp.j2</code>, la variable de boucle s\'appelle <code>srv</code>.'],
  solution: { CTRL: 'sed -i \'s/^     name: CAMERAS/    name: CAMERAS/\' group_vars/all.yml\nsed -i \'s/Aurora2025/Aurora2026/\' host_vars/SW3.yml\nsed -i \'s/{{ server }}/{{ srv }}/\' templates/ntp.j2\nansible-playbook site.yml' },
},
];
G.LABS = LABS;
if (typeof module !== 'undefined') module.exports = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Automatisation réseau — les 8 missions (G.LABS).
   Toutes se jouent entièrement au terminal du poste CTRL (et, au besoin, dans l'onglet d'un switch) : chaque objectif
   lit l'état réel du simulateur (fichiers, dépôt Git, configuration des switches, inventaire résolu) ou, pour les gestes
   d'observation (lecture d'API, contrôle, lint), le journal d'événements L.ev. Les identifiants auto-1 à auto-7 et
   l'ordre de leurs premiers objectifs sont ceux de la version précédente du cours : la progression des apprenants en dépend. */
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
// Les écarts « extra » ont été tapés à la main sur le switch : ils apparaissent dans show archive log config all.
const HIST = (x, who) => x ? [{ sid: 3, user: who, line: 'vty1', cmds: x.split('\n').filter(Boolean) }] : [];
const SW = (extra = {}, site3 = 'siege', who = 'jean.m') => ({
  CTRL: { kind: 'ctrl' },
  SW1: { mgmt: '10.0.0.11', cfg: 'hostname SW1\n' + BASE + (extra.SW1 || ''), hist: HIST(extra.SW1, who) },
  SW2: { mgmt: '10.0.0.12', cfg: 'hostname SW2\n' + BASE + (extra.SW2 || ''), hist: HIST(extra.SW2, who) },
  SW3: { mgmt: '10.0.0.13', site: site3, cfg: 'hostname SW3\n' + BASE + (extra.SW3 || ''), hist: HIST(extra.SW3, who) },
});
const pos = { CTRL: [180, 146], SW1: [500, 64], SW2: [500, 150], SW3: [500, 236] };
const ases = [{ label: 'Administration · 10.0.0.0/24', x: 420, y: 6, w: 332, h: 288, cls: 'a1' }];
const SWS = ['SW1', 'SW2', 'SW3'];
const V3 = (L, A, ids) => SWS.every(s => ids.every(([id, n]) => A.vlans(L, s)[id] === n));
const runOk = r => r && !r.check && SWS.every(h => r.hosts[h] && !r.hosts[h].failed && !r.hosts[h].unreachable);
const runOkAny = r => !!r && SWS.every(h => r.hosts[h] && !r.hosts[h].failed && !r.hosts[h].unreachable);
// Un passage --check (réussi, sur ce playbook) a-t-il eu lieu avant le premier passage réel réussi ?
const checkFirst = (L, A, file, diff) => { const r = A.runs(L).filter(x => x.file === file); const c = r.findIndex(x => x.check && (!diff || x.diff) && runOkAny(x)), m = r.findIndex(x => runOk(x)); return c >= 0 && (m < 0 || c < m); };
const idem = (L, A, file) => { const r = A.runs(L).filter(x => x.file === file && !x.check); const last = r[r.length - 1]; return r.length >= 2 && runOk(last) && SWS.every(h => last.hosts[h].changed === 0); };
const showed = (L, A, host, re) => A.ev(L, 'cli-show', e => e.host === host && re.test(e.out)) || A.ev(L, 'show', e => e.host === host && e.out.some(o => re.test(o)));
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
// Mission 7 : l'état de départ du dépôt (avec les trois erreurs du stagiaire)
const M7 = { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'site.yml': SITE + `\n    - name: Serveurs NTP\n      cisco.ios.ios_config:\n        src: ntp.j2\n`, 'group_vars/all.yml': VLANSYML('  - vlan_id: 40\n     name: CAMERAS\n\nntp_servers:\n  - 10.0.0.250\n'), 'host_vars/SW3.yml': '---\n# Mot de passe local de SW3 (site de Lyon)\nansible_password: Aurora2025\n', 'templates/ntp.j2': NTPJ2('server') };

// ---------------------------------------------------------------- mission 8 : NetBox, source de vérité
const NB_TOKEN = '6f1c2e0b9a7d4c3e8b5a1f0d2c4e6a8b9c0d1e2f';
const NETBOX = {
  token: NB_TOKEN,
  sites: [{ id: 1, slug: 'siege', name: 'Siège — Paris' }, { id: 2, slug: 'lyon', name: 'Agence de Lyon' }],
  roles: [{ id: 3, slug: 'access', name: 'Access', color: '2196f3' }],
  devices: [
    { id: 101, name: 'SW1', site: 'siege', ip: '10.0.0.11/24', serial: 'JAE25370K1T' },
    { id: 102, name: 'SW2', site: 'siege', ip: '10.0.0.12/24', serial: 'JAE25370K2X' },
    { id: 103, name: 'SW3', site: 'lyon', ip: '10.0.0.13/24', serial: 'JAE25381L3C' },
    { id: 104, name: 'SW4', site: 'lyon', status: 'planned', serial: '' },
  ],
  vlans: [{ id: 11, vid: 10, name: 'UTILISATEURS', group: 'Aurora-Acces' }, { id: 12, vid: 20, name: 'TELEPHONIE', group: 'Aurora-Acces' }, { id: 13, vid: 30, name: 'IMPRIMANTES', group: 'Aurora-Acces' }, { id: 14, vid: 40, name: 'CAMERAS', group: 'Aurora-Acces', desc: 'Vidéoprotection des boutiques' }],
  contexts: [
    { id: 1, name: 'vlans-acces', weight: 1000, roles: ['access'], desc: 'VLAN standard des switches d\'accès', data: { vlans: [{ vlan_id: 10, name: 'UTILISATEURS' }, { vlan_id: 20, name: 'TELEPHONIE' }, { vlan_id: 30, name: 'IMPRIMANTES' }, { vlan_id: 40, name: 'CAMERAS' }] } },
    { id: 2, name: 'ntp-siege', weight: 2000, sites: ['siege'], desc: 'Serveurs de temps du siège', data: { ntp_global: { servers: [{ server: '10.0.0.250' }, { server: '10.0.0.251' }] } } },
    { id: 3, name: 'ntp-lyon', weight: 2000, sites: ['lyon'], desc: 'Serveur de temps de l\'agence de Lyon', data: { ntp_global: { servers: [{ server: '10.3.0.250' }] } } },
  ],
};
const NB_INV = `---
# Inventaire dynamique : les switches viennent de NetBox, plus d'un fichier tenu à la main.
# Jeton et URL : variables NETBOX_TOKEN et NETBOX_API du poste (jamais dans Git).
plugin: netbox.netbox.nb_inventory
validate_certs: true
config_context: true
flatten_config_context: false
group_by:
  - site
  - role
query_filters:
  - role: access
  - status: active
`;
const CONFORMITE = `---
- name: Conformité du parc d'accès avec NetBox
  hosts: role_access
  gather_facts: false

  tasks:
    - name: VLAN déclarés dans NetBox
      cisco.ios.ios_vlans:
        config: "{{ vlans }}"
        state: overridden

    - name: Serveurs NTP du site
      cisco.ios.ios_ntp_global:
        config: "{{ ntp_global }}"
        state: overridden

    - name: Relever les VLAN
      cisco.ios.ios_command:
        commands: show vlan brief
      register: vlan_out

    - name: Contrôle après déploiement
      ansible.builtin.assert:
        that:
          - "'CAMERAS' in vlan_out.stdout[0]"
        fail_msg: "VLAN 40 CAMERAS absent après le déploiement"
        quiet: true
      when: not ansible_check_mode

    - name: Sauvegarder la configuration
      cisco.ios.ios_config:
        save_when: modified
`;
const M8FILES = {
  'ansible.cfg': '[defaults]\ninventory = inventaire-netbox.yml\nhost_key_checking = False\n',
  'inventaire-netbox.yml': NB_INV,
  'group_vars/role_access.yml': `---\nansible_connection: ansible.netcommon.network_cli\nansible_network_os: cisco.ios.ios\nansible_user: netops\nansible_password: "{{ lookup('env', 'NETOPS_PASSWORD') }}"\n`,
  'conformite.yml': CONFORMITE,
  'requirements.yml': '---\ncollections:\n  - name: cisco.ios\n  - name: ansible.netcommon\n  - name: netbox.netbox\n',
  'README.md': '# netops/reseau — parc d\'accès\n\nSource de vérité : NetBox (https://netbox.aurora.local).\nLes VLAN et les serveurs NTP sont des contextes de configuration NetBox.\nNe pas modifier les switches à la main : corriger NetBox, puis lancer conformite.yml.\n',
};
const NB_WANT = { SW1: ['10.0.0.250', '10.0.0.251'], SW2: ['10.0.0.250', '10.0.0.251'], SW3: ['10.3.0.250'] };
const conformNB = (L, A) => SWS.every(s => Object.keys(A.vlans(L, s)).map(Number).sort((a, b) => a - b).join() === '1,10,20,30,40' && A.dev(L, s).ntp.slice().sort().join() === NB_WANT[s].join()) && V3(L, A, [[10, 'UTILISATEURS'], [20, 'TELEPHONIE'], [30, 'IMPRIMANTES'], [40, 'CAMERAS']]);

const LABS = [
{ id: 'auto-1', n: 1, title: 'Le premier contact', level: 'Fondation', mins: 14,
  brief: '<p>Le poste <b>CTRL</b> doit piloter les trois switches de l\'agence. L\'inventaire <code>hosts.yml</code> a été commencé par un collègue… et il y a deux soucis.</p><p>Objectif : que <code>ansible access -m ping</code> réponde <b>pong</b> pour <b>SW1, SW2 et SW3</b>. Les adresses de gestion sont 10.0.0.11, .12 et .13.</p><p>Ensuite, contrôle le résultat comme un pro : <code>ansible-inventory --graph</code> pour voir ce qu\'Ansible a compris, puis relève les <b>versions IOS XE</b> des trois switches avec le module <code>cisco.ios.ios_facts</code>, sans te connecter à aucun d\'eux.</p>',
  routers: SW(), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS({ sw2: '10.0.0.21', noSw3: true }) }, pos, ases,
  objectives: [
    { t: 'SW2 a la bonne adresse dans l\'inventaire', c: (L, A) => A.yaml(L, 'hosts.yml')?.all?.children?.access?.hosts?.SW2?.ansible_host === '10.0.0.12' },
    { t: 'SW3 est dans le groupe access', c: (L, A) => A.yaml(L, 'hosts.yml')?.all?.children?.access?.hosts?.SW3?.ansible_host === '10.0.0.13' },
    { t: 'Un ping Ansible réussit sur les trois switches', c: (L, A) => A.adhoc(L).some(r => SWS.every(h => r.res[h] === 'ok')) },
    { t: 'Inventaire contrôlé avec ansible-inventory --graph : SW1, SW2 et SW3 dans access', c: (L, A) => A.ev(L, 'inv-graph', e => SWS.every(h => (e.groups.access || []).includes(h))) },
    { t: 'Versions IOS XE des trois switches relevées par Ansible (ios_facts)', c: (L, A) => SWS.every(h => A.ev(L, 'facts', e => e.host === h)) },
  ],
  hints: ['Lis l\'inventaire : <code>cat hosts.yml</code>, puis essaie <code>ansible access -m ping</code>. Lis bien la différence entre <b>UNREACHABLE</b> et un hôte absent.', 'Corrige l\'adresse : <code>sed -i \'s/10.0.0.21/10.0.0.12/\' hosts.yml</code>.', 'SW3 manque : ajoute deux lignes en fin de fichier, avec exactement 8 puis 10 espaces : <code>echo "        SW3:" >> hosts.yml</code> puis <code>echo "          ansible_host: 10.0.0.13" >> hosts.yml</code>. Vérifie avec <code>ansible-inventory --graph</code>.', 'Pour les versions : <code>ansible access -m cisco.ios.ios_facts</code>. Cherche <code>ansible_net_version</code> dans la réponse de chaque switch.'],
  solution: { CTRL: 'cat hosts.yml\nansible access -m ping\nsed -i \'s/10.0.0.21/10.0.0.12/\' hosts.yml\necho "        SW3:" >> hosts.yml\necho "          ansible_host: 10.0.0.13" >> hosts.yml\nansible-inventory --graph\nansible access -m ping\nansible access -m cisco.ios.ios_facts' },
},
{ id: 'auto-2', n: 2, title: 'Premier playbook', level: 'Fondation', mins: 15,
  brief: '<p>Les nouvelles imprimantes arrivent demain : il faut le <b>VLAN 30 IMPRIMANTES</b> sur les trois switches. Le playbook <code>vlans.yml</code> est prêt… presque : il échoue.</p><p><b>Deux erreurs</b> dans le playbook. Corrige-les, puis lance-le.</p><p>Avant de lancer : la vérification de syntaxe (<code>--syntax-check</code>) et <code>ansible-lint</code>, les deux premiers contrôles de tout pipeline. Après : constate le VLAN sur le terrain, avec <code>show vlan brief</code> (onglet d\'un switch ou module <code>cisco.ios.ios_command</code>).</p>',
  routers: SW(), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'vlans.yml': `---\n- name: Déployer le VLAN imprimantes\n  hosts: acces\n  gather_facts: false\n\n  tasks:\n    - name: VLAN 30 IMPRIMANTES\n      cisco.ios.ios_vlan:\n        config:\n          - vlan_id: 30\n            name: IMPRIMANTES\n        state: merged\n` }, pos, ases,
  objectives: [
    { t: 'Le playbook s\'exécute sur les trois switches sans erreur', c: (L, A) => A.runs(L).some(runOk) },
    { t: 'VLAN 30 IMPRIMANTES présent partout', c: (L, A) => V3(L, A, [[30, 'IMPRIMANTES']]) },
    { t: 'Le playbook corrigé passe la vérification de syntaxe (--syntax-check)', c: (L, A) => A.ev(L, 'syntax', e => e.file === 'vlans.yml') && /ios_vlans:/.test(A.file(L, 'vlans.yml') || '') },
    { t: 'ansible-lint ne signale plus aucune violation sur vlans.yml', c: (L, A) => A.ev(L, 'lint', e => e.files.includes('vlans.yml') && e.n === 0) },
    { t: 'Le VLAN 30 est constaté sur un switch (show vlan brief)', c: (L, A) => SWS.some(h => showed(L, A, h, /\b30\s+IMPRIMANTES\b/)) },
  ],
  hints: ['Lance <code>ansible-playbook vlans.yml</code> et lis la première ligne d\'erreur : elle cite le nom du module.', 'Le module des VLAN s\'appelle <code>cisco.ios.ios_vlans</code> (au pluriel). <code>sed -i \'s/ios_vlan:/ios_vlans:/\' vlans.yml</code>.', 'Ensuite : « Could not match supplied host pattern ». Le groupe s\'appelle <b>access</b>. <code>sed -i \'s/hosts: acces$/hosts: access/\' vlans.yml</code>.', 'Contrôles : <code>ansible-playbook vlans.yml --syntax-check</code>, <code>ansible-lint vlans.yml</code>, puis après le déploiement <code>ansible access -m cisco.ios.ios_command -a "commands=\'show vlan brief\'"</code>.'],
  solution: { CTRL: 'ansible-playbook vlans.yml\nsed -i \'s/ios_vlan:/ios_vlans:/\' vlans.yml\nansible-playbook vlans.yml\nsed -i \'s/hosts: acces$/hosts: access/\' vlans.yml\nansible-playbook vlans.yml --syntax-check\nansible-lint vlans.yml\nansible-playbook vlans.yml\nansible access -m cisco.ios.ios_command -a "commands=\'show vlan brief\'"' },
},
{ id: 'auto-3', n: 3, title: 'Regarder avant de toucher', level: 'Intermédiaire', mins: 17,
  brief: '<p>Le playbook <code>standard.yml</code> décrit les VLAN standard d\'Aurora. Les switches ont dérivé : on ne sait pas exactement comment.</p><p>Méthode imposée par le responsable : <b>d\'abord</b> un passage en <code>--check --diff</code> pour voir ce qui changerait, <b>ensuite</b> l\'application, <b>enfin</b> un second passage qui doit afficher <b>changed=0</b> partout : la preuve de l\'idempotence.</p><p>Deux exigences de plus : la configuration doit survivre à un redémarrage (<b>sauvegardée</b> en startup-config sur les trois switches), et tu constates toi-même le résultat en CLI sur <b>SW2</b>, celui qui avait le plus dérivé.</p>',
  routers: SW({ SW2: '\nvlan 20\n name VOIP\nvlan 30\n name IMPRIMANTES', SW1: '\nvlan 30\n name IMPRIMANTES' }), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'standard.yml': `---\n- name: VLAN standard Aurora\n  hosts: access\n  gather_facts: false\n\n  tasks:\n    - name: VLAN standard\n      cisco.ios.ios_vlans:\n        config:\n          - vlan_id: 10\n            name: UTILISATEURS\n          - vlan_id: 20\n            name: TELEPHONIE\n          - vlan_id: 30\n            name: IMPRIMANTES\n        state: merged\n` }, pos, ases,
  solOrder: ['CTRL', 'SW2'],
  objectives: [
    { t: 'Un passage --check a eu lieu AVANT toute modification', c: (L, A) => { const r = A.runs(L); const c = r.findIndex(x => x.check), m = r.findIndex(x => !x.check); return c >= 0 && (m < 0 || c < m); } },
    { t: 'Les trois switches sont conformes au standard', c: (L, A) => V3(L, A, [[10, 'UTILISATEURS'], [20, 'TELEPHONIE'], [30, 'IMPRIMANTES']]) },
    { t: 'Le dernier passage réel affiche changed=0 partout', c: (L, A) => { const r = A.lastRun(L, false); return runOk(r) && Object.values(r.hosts).every(h => h.changed === 0) && A.runs(L).filter(x => !x.check).length >= 2; } },
    { t: 'Configuration conforme sauvegardée sur les trois switches (startup-config = running-config)', c: (L, A) => V3(L, A, [[20, 'TELEPHONIE'], [30, 'IMPRIMANTES']]) && SWS.every(s => A.saved(L, s)) },
    { t: 'Résultat constaté en CLI sur SW2 : le VLAN 20 s\'appelle TELEPHONIE', c: (L, A) => A.ev(L, 'cli-show', e => e.host === 'SW2' && /\b20\s+TELEPHONIE\b/.test(e.out)) },
  ],
  hints: ['<code>ansible-playbook standard.yml --check --diff</code> : rien n\'est modifié, mais tu vois les lignes <code>+</code> / <code>-</code> qui seraient appliquées.', 'Puis sans --check : <code>ansible-playbook standard.yml</code>.', 'Relance exactement la même commande : un playbook idempotent n\'a plus rien à changer, donc <b>changed=0</b>.', 'Sauvegarde : <code>ansible access -m cisco.ios.ios_config -a "save_when=modified"</code>. Puis clique l\'onglet <b>SW2</b> et tape <code>show vlan brief</code>.'],
  solution: { CTRL: 'cat standard.yml\nansible-playbook standard.yml --check --diff\nansible-playbook standard.yml\nansible-playbook standard.yml\nansible access -m cisco.ios.ios_config -a "save_when=modified"', SW2: 'enable\nshow vlan brief\nshow startup-config | section vlan' },
},
{ id: 'auto-4', n: 4, title: 'Variables et templates', level: 'Intermédiaire', mins: 20,
  brief: '<p>Chaque switch doit utiliser les serveurs NTP de son site : <b>10.0.0.250</b> et <b>10.0.0.251</b> au siège (SW1, SW2), mais <b>10.3.0.250</b> pour SW3, à Lyon.</p><p>Le playbook <code>base.yml</code> pousse le template <code>templates/ntp.j2</code>. Les valeurs sont dans <code>group_vars/</code> et <code>host_vars/</code>. <b>Deux erreurs</b> empêchent le bon résultat.</p><p>Méthode : vérifie ce que voit réellement SW3 avec <code>ansible-inventory --host SW3</code>, puis contrôle le rendu du template en <code>--check --diff</code> avant le vrai passage.</p>',
  routers: SW({}, 'lyon'), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'base.yml': `---\n- name: Configuration de base\n  hosts: access\n  gather_facts: false\n\n  tasks:\n    - name: Serveurs NTP depuis le template\n      cisco.ios.ios_config:\n        src: ntp.j2\n`, 'templates/ntp.j2': NTPJ2('srv'), 'group_vars/all.yml': '---\nntp_server:\n  - 10.0.0.250\n  - 10.0.0.251\n', 'host_vars/sw3.yml': '---\n# Site de Lyon\nntp_servers:\n  - 10.3.0.250\n' }, pos, ases,
  objectives: [
    { t: 'SW1 et SW2 utilisent 10.0.0.250 et 10.0.0.251', c: (L, A) => ['SW1', 'SW2'].every(s => ['10.0.0.250', '10.0.0.251'].every(x => A.dev(L, s).ntp.includes(x))) },
    { t: 'SW3 utilise 10.3.0.250 (et pas les serveurs du siège)', c: (L, A) => A.dev(L, 'SW3').ntp.includes('10.3.0.250') && !A.dev(L, 'SW3').ntp.includes('10.0.0.250') },
    { t: 'Le playbook passe sans erreur sur les trois', c: (L, A) => runOk(A.lastRun(L, false)) },
    { t: 'Variables de SW3 vérifiées : ansible-inventory --host SW3 montre 10.3.0.250', c: (L, A) => A.ev(L, 'inv-host', e => e.host === 'SW3' && [].concat(e.vars.ntp_servers || []).includes('10.3.0.250')) },
    { t: 'Rendu du template contrôlé en --check --diff avant le passage réel', c: (L, A) => checkFirst(L, A, 'base.yml', true) },
  ],
  hints: ['Lance le playbook : « AnsibleUndefinedVariable: \'ntp_servers\' is undefined ». Compare avec <code>cat group_vars/all.yml</code>.', 'Ansible cherche <code>host_vars/&lt;nom exact de l\'hôte&gt;.yml</code>, sensible à la casse : <code>ls host_vars</code>.', '<code>sed -i \'s/ntp_server:/ntp_servers:/\' group_vars/all.yml</code> et <code>mv host_vars/sw3.yml host_vars/SW3.yml</code>. Vérifie avec <code>ansible-inventory --host SW3</code>.', 'Puis <code>ansible-playbook base.yml --check --diff</code> : les lignes <code>+ntp server …</code> doivent être les bonnes pour chaque switch. Enfin <code>ansible-playbook base.yml</code>.'],
  solution: { CTRL: 'ansible-playbook base.yml\ncat group_vars/all.yml\nls host_vars\nsed -i \'s/ntp_server:/ntp_servers:/\' group_vars/all.yml\nmv host_vars/sw3.yml host_vars/SW3.yml\nansible-inventory --host SW3\nansible-playbook base.yml --check --diff\nansible-playbook base.yml' },
},
{ id: 'auto-5', n: 5, title: 'Parle à l\'API', level: 'Intermédiaire', mins: 18,
  brief: '<p>Pas d\'Ansible cette fois : l\'outil de supervision veut des descriptions d\'interface propres, et il passera par l\'<b>API RESTCONF</b> de SW2. Teste-la à la main avec <code>curl</code> d\'abord.</p><p>Identifiants : <b>netops / Aurora2026</b>. Le switch a un certificat auto-signé. Interface visée : <b>GigabitEthernet1/0/24</b> de SW2, à décrire en <b>UPLINK-CORE1</b>.</p><p>Un bon client d\'API <b>relit</b> après avoir écrit : refais un GET pour confirmer. Enfin, l\'équipe supervision migre vers la télémétrie : lis la même interface en <b>gNMI</b> avec <code>gnmic</code> (port 9339, encodage <code>json_ietf</code>).</p>',
  routers: SW(), files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'notes-api.txt': 'RESTCONF — rappels\n  Base      : https://<switch>/restconf/data/\n  Interfaces: ietf-interfaces:interfaces/interface=<nom encodé>\n  Lire      : GET   + en-tête Accept: application/yang-data+json\n  Modifier  : PATCH + en-tête Content-Type: application/yang-data+json + -d \'<json>\'\n\ngNMI — rappels\n  Port      : 9339 (TLS ; en labo : --skip-verify)\n  Encodage  : IOS XE n\'accepte que JSON_IETF (-e json_ietf)\n  Chemin    : /interfaces/interface[name=GigabitEthernet1/0/24]/state (modèle OpenConfig)\n' }, pos, ases,
  objectives: [
    { t: 'Lecture de l\'interface via l\'API (GET → 200)', c: (L, A) => A.rest(L).some(r => r.host === 'SW2' && r.m === 'GET' && r.code === 200 && /interface=/.test(r.path)) },
    { t: 'Modification via l\'API (PATCH ou PUT → 204)', c: (L, A) => A.rest(L).some(r => r.host === 'SW2' && /PATCH|PUT/.test(r.m) && r.code === 204) },
    { t: 'Gi1/0/24 de SW2 décrite UPLINK-CORE1', c: (L, A) => A.dev(L, 'SW2').ifs['Gi1/0/24'].desc === 'UPLINK-CORE1' },
    { t: 'Relecture : un GET après la modification confirme la nouvelle description', c: (L, A) => { const r = A.rest(L); const w = r.findIndex(x => x.host === 'SW2' && /PATCH|PUT/.test(x.m) && x.code === 204); return w >= 0 && r.slice(w + 1).some(x => x.host === 'SW2' && x.m === 'GET' && x.code === 200 && /GigabitEthernet1%2F0%2F24/i.test(x.path)) && A.dev(L, 'SW2').ifs['Gi1/0/24'].desc === 'UPLINK-CORE1'; } },
    { t: 'Ouverture gNMI : l\'interface Gi1/0/24 de SW2 lue avec gnmic', c: (L, A) => A.ev(L, 'gnmi', e => e.host === 'SW2' && e.cmd === 'get' && e.paths.some(p => /GigabitEthernet1\/0\/24/.test(p))) },
  ],
  hints: ['<code>cat notes-api.txt</code>. Dans une URL, le <b>/</b> du nom d\'interface s\'écrit <code>%2F</code> : <code>interface=GigabitEthernet1%2F0%2F24</code>.', 'Lecture : <code>curl -k -u netops:Aurora2026 -H "Accept: application/yang-data+json" https://10.0.0.12/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet1%2F0%2F24</code>', 'Écriture : même URL avec <code>-X PATCH -H "Content-Type: application/yang-data+json" -d \'{"ietf-interfaces:interface":{"name":"GigabitEthernet1/0/24","description":"UPLINK-CORE1"}}\'</code>. Ajoute <code>-i</code> pour voir le code HTTP. Puis relis avec le GET.', 'gNMI : <code>gnmic -a 10.0.0.12:9339 -u netops -p Aurora2026 --skip-verify -e json_ietf get --path "/interfaces/interface[name=GigabitEthernet1/0/24]/state"</code>.'],
  solution: { CTRL: 'cat notes-api.txt\ncurl -k -u netops:Aurora2026 -H "Accept: application/yang-data+json" https://10.0.0.12/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet1%2F0%2F24\ncurl -k -i -u netops:Aurora2026 -X PATCH -H "Content-Type: application/yang-data+json" -d \'{"ietf-interfaces:interface":{"name":"GigabitEthernet1/0/24","description":"UPLINK-CORE1"}}\' https://10.0.0.12/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet1%2F0%2F24\ncurl -k -u netops:Aurora2026 -H "Accept: application/yang-data+json" https://10.0.0.12/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet1%2F0%2F24/description\ngnmic -a 10.0.0.12:9339 -u netops -p Aurora2026 --skip-verify -e json_ietf capabilities\ngnmic -a 10.0.0.12:9339 -u netops -p Aurora2026 --skip-verify -e json_ietf get --path "/interfaces/interface[name=GigabitEthernet1/0/24]/state"' },
},
{ id: 'auto-6', n: 6, title: 'La dérive', level: 'Avancé', mins: 20,
  brief: '<p>Les VLAN d\'Aurora sont décrits dans Git (<code>group_vars/all.yml</code>) : c\'est la <b>source de vérité</b>. Mais quelqu\'un a bricolé les switches à la main.</p><p>Nouvelle demande : le <b>VLAN 40 CAMERAS</b>. Fais-le <b>par Git</b> : modifie la donnée, commit, push, puis déploie. À la fin, les switches doivent être <b>exactement</b> conformes au dépôt, ni plus ni moins.</p><p>Comme toujours : la dérive est <b>mesurée</b> en <code>--check --diff</code> avant de toucher quoi que ce soit, et un second passage réel prouve qu\'il ne reste rien à corriger.</p>',
  routers: SW({ SW1: '\nvlan 30\n name IMPRIMANTES\nvlan 99\n name TEST-JEAN', SW2: '\nvlan 30\n name IMPRIMANTES' }), git: { msg: 'VLAN de référence' },
  files: { 'ansible.cfg': CFG, 'hosts.yml': HOSTS(), 'site.yml': SITE, 'group_vars/all.yml': VLANSYML() }, pos, ases,
  objectives: [
    { t: 'VLAN 40 CAMERAS ajouté dans group_vars/all.yml', c: (L, A) => (A.yaml(L, 'group_vars/all.yml')?.vlans || []).some(v => v.vlan_id === 40 && v.name === 'CAMERAS') },
    { t: 'Changement commité et poussé (git push)', c: (L, A) => A.clean(L) && A.git(L).commits.length > 1 && A.git(L).pushed === A.git(L).commits.length && /vlan_id: 40/.test(A.git(L).commits.slice(-1)[0].files['group_vars/all.yml'] || '') },
    { t: 'Plus aucune dérive : chaque switch a exactement les VLAN 10, 20, 30, 40', c: (L, A) => SWS.every(s => Object.keys(A.vlans(L, s)).map(Number).sort((a, b) => a - b).join() === '1,10,20,30,40') && V3(L, A, [[40, 'CAMERAS'], [30, 'IMPRIMANTES']]) },
    { t: 'Dérive mesurée en --check --diff avant le premier déploiement', c: (L, A) => checkFirst(L, A, 'site.yml', true) },
    { t: 'Second passage réel : changed=0 sur les trois switches', c: (L, A) => idem(L, A, 'site.yml') && SWS.every(s => A.vlans(L, s)[40] === 'CAMERAS') },
  ],
  hints: ['Commence par mesurer la dérive : <code>ansible-playbook site.yml --check --diff</code>. Que verrait SW1 disparaître ? Que gagnerait SW3 ?', 'Ajoute le VLAN à la fin de la liste (2 puis 4 espaces) : <code>echo "  - vlan_id: 40" >> group_vars/all.yml</code> et <code>echo "    name: CAMERAS" >> group_vars/all.yml</code>. Contrôle : <code>git diff</code>.', '<code>git add group_vars/all.yml</code>, <code>git commit -m "Ajout VLAN 40 CAMERAS"</code>, <code>git push</code>, puis <code>ansible-playbook site.yml</code>. Le state <b>overridden</b> supprime ce qui n\'est pas dans la liste.', 'Relance <code>ansible-playbook site.yml</code> : le récapitulatif doit afficher <b>changed=0</b> pour SW1, SW2 et SW3.'],
  solution: { CTRL: 'ansible-playbook site.yml --check --diff\necho "  - vlan_id: 40" >> group_vars/all.yml\necho "    name: CAMERAS" >> group_vars/all.yml\ngit diff\ngit add group_vars/all.yml\ngit commit -m "Ajout VLAN 40 CAMERAS"\ngit push\ngit log --oneline\nansible-playbook site.yml\nansible-playbook site.yml' },
},
{ id: 'auto-7', n: 7, title: 'Vendredi, 17 h', level: 'Avancé', mins: 28,
  brief: '<p>Un stagiaire a préparé le déploiement du week-end (VLAN 40 CAMERAS et NTP sur tout le parc) puis il est parti. <code>ansible-playbook site.yml</code> échoue.</p><p><b>Trois erreurs</b>, dans trois fichiers différents. Objectif : un passage complet, sans échec, et un parc conforme.</p><p>Et pas de correction fantôme : <code>yamllint</code> doit être propre, et les trois correctifs doivent finir <b>commités et poussés</b> dans le dépôt, pour que lundi l\'équipe sache ce qui s\'est passé.</p>',
  routers: SW({ SW1: '\nvlan 30\n name IMPRIMANTES', SW2: '\nvlan 30\n name IMPRIMANTES', SW3: '\nvlan 30\n name IMPRIMANTES' }, 'lyon'), git: { msg: 'Préparation du déploiement du week-end (stagiaire)' },
  files: M7, pos, ases,
  objectives: [
    { t: 'Le passage complet réussit sur les trois switches', c: (L, A) => { const r = A.lastRun(L, false); return runOk(r) && Object.values(r.hosts).every(h => h.ok >= 2); } },
    { t: 'VLAN 40 CAMERAS déployé partout', c: (L, A) => V3(L, A, [[40, 'CAMERAS']]) },
    { t: 'NTP 10.0.0.250 configuré partout', c: (L, A) => SWS.every(s => A.dev(L, s).ntp.includes('10.0.0.250')) },
    { t: 'yamllint ne signale plus d\'erreur sur group_vars/all.yml', c: (L, A) => { try { A.yparse(A.file(L, 'group_vars/all.yml')); } catch (e) { return false; } return A.ev(L, 'yamllint', e => e.files.includes('group_vars/all.yml') && e.n === 0); } },
    { t: 'Les trois correctifs sont commités et poussés (dépôt propre)', c: (L, A) => { const g = A.git(L); if (!g || !A.clean(L) || !A.pushed(L) || g.commits.length < 2) return false; const f = g.commits[g.commits.length - 1].files; return /^    name: CAMERAS/m.test(f['group_vars/all.yml'] || '') && !/Aurora2025/.test(f['host_vars/SW3.yml'] || '') && /\{\{ srv \}\}/.test(f['templates/ntp.j2'] || ''); } },
  ],
  hints: ['Premier message : erreur YAML. <code>yamllint group_vars/all.yml</code> donne la ligne. Compte les espaces avec <code>cat -n group_vars/all.yml</code>.', 'Ensuite SW3 seul refuse la connexion : cherche ce qui est propre à SW3 (<code>ls host_vars</code>). Les autres switches utilisent Aurora2026.', 'Enfin « \'server\' is undefined » : dans <code>templates/ntp.j2</code>, la variable de boucle s\'appelle <code>srv</code>.', 'Quand tout passe : <code>git status</code>, <code>git add -A</code>, <code>git commit -m "…"</code>, <code>git push</code>.'],
  solution: { CTRL: 'ansible-playbook site.yml\nyamllint group_vars/all.yml\ncat -n group_vars/all.yml\nsed -i \'s/^     name: CAMERAS/    name: CAMERAS/\' group_vars/all.yml\nyamllint group_vars/all.yml\nansible-playbook site.yml\nls host_vars\nsed -i \'s/Aurora2025/Aurora2026/\' host_vars/SW3.yml\nansible-playbook site.yml\ngrep -n server templates/ntp.j2\nsed -i \'s/{{ server }}/{{ srv }}/\' templates/ntp.j2\nansible-playbook site.yml\ngit status\ngit add -A\ngit commit -m "Déploiement du week-end : YAML, mot de passe de SW3, template NTP"\ngit push' },
},
{ id: 'auto-8', n: 8, title: 'La source de vérité', level: 'Avancé', mins: 40,
  brief: '<p>Aurora a fini de migrer son inventaire dans <b>NetBox</b> (<code>https://netbox.aurora.local</code>) : sites, switches, VLAN, et les serveurs NTP de chaque site sous forme de <b>contextes de configuration</b>. Désormais, <b>NetBox décrit le réseau tel qu\'il doit être</b> ; plus aucun fichier <code>hosts.yml</code> tenu à la main.</p><p>Problème : pendant la migration, le parc a dérivé sur les trois switches, et le nouvel inventaire dynamique ne fonctionne pas encore. Ta mission, sans jamais configurer un switch à la main :</p><ol><li>Interroger l\'API NetBox pour connaître la vérité (le jeton est dans la variable <code>NETBOX_TOKEN</code>, lecture seule).</li><li>Faire fonctionner l\'inventaire <code>netbox.netbox.nb_inventory</code> : SW1, SW2 et SW3 dans le groupe <code>role_access</code>.</li><li>Mesurer la dérive en <code>--check --diff</code>, puis déployer <code>conformite.yml</code>.</li><li>Prouver l\'idempotence (second passage à changed=0, contrôle <code>assert</code> réussi) et laisser des configurations <b>sauvegardées</b>.</li><li>Commiter et pousser tes correctifs.</li></ol>',
  routers: SW({ SW1: '\nvlan 30\n name IMPRIMANTES\nvlan 40\n name CAMERAS\nvlan 99\n name TEST-JEAN\nntp server 10.0.0.250\nntp server 10.0.0.251', SW2: '\nvlan 30\n name PRINTERS\nvlan 40\n name CAMERAS\nntp server 10.0.0.250', SW3: '\nvlan 30\n name IMPRIMANTES\nntp server 10.0.0.250' }, 'lyon'),
  netbox: NETBOX, env: { NETBOX_API: 'https://netbox.aurora.local', NETBOX_TOKEN: NB_TOKEN, NETOPS_PASSWORD: 'Aurora2026' },
  git: { msg: 'Passage à l\'inventaire dynamique NetBox (à terminer)' },
  files: M8FILES, pos: { ...pos, CTRL: [180, 176] }, nbPos: [180, 52], ases,
  objectives: [
    { t: 'Source de vérité interrogée : l\'API NetBox a répondu (GET, code 200)', c: (L, A) => A.ev(L, 'nb-api', e => e.m === 'GET' && e.code === 200 && /^\/api\/(dcim\/devices|ipam\/vlans|extras\/config-contexts)\//.test(e.path)) },
    { t: 'Inventaire dynamique NetBox reconnu : SW1, SW2 et SW3 dans le groupe role_access (SW4, planifié, exclu)', c: (L, A) => { const inv = A.inv(L); return !!inv && !!inv.groups.role_access && SWS.every(h => inv.members('role_access').includes(h)) && !inv.hosts.SW4; } },
    { t: 'Un passage --check --diff réussi a précédé le premier déploiement réel', c: (L, A) => checkFirst(L, A, 'conformite.yml', true) },
    { t: 'Plus aucune dérive : VLAN et serveurs NTP de chaque switch conformes à NetBox', c: (L, A) => conformNB(L, A) },
    { t: 'Configuration sauvegardée : startup-config identique à la running-config sur les trois switches', c: (L, A) => conformNB(L, A) && SWS.every(s => A.saved(L, s)) },
    { t: 'Second passage réel à changed=0, contrôle assert réussi sur les trois switches', c: (L, A) => idem(L, A, 'conformite.yml') && SWS.every(h => A.lastRun(L, false).hosts[h].ok >= 5) },
    { t: 'Correctifs de l\'inventaire commités et poussés dans Git', c: (L, A) => { const g = A.git(L); if (!g || !A.clean(L) || !A.pushed(L) || g.commits.length < 2) return false; const f = g.commits[g.commits.length - 1].files; return /flatten_config_context:\s*true/.test(f['netbox_inventory.yml'] || '') && /inventory\s*=\s*netbox_inventory\.yml/.test(f['ansible.cfg'] || ''); } },
  ],
  hints: [
    'Commence par la vérité : <code>env | grep NETBOX</code>, puis <code>curl -s -H "Authorization: Token $NETBOX_TOKEN" "$NETBOX_API/api/dcim/devices/?role=access" | jq \'.results[] | {name, statut: .status.value}\'</code>. Les contextes : <code>/api/extras/config-contexts/</code>.',
    '<code>ansible-inventory --graph</code> : « could not be verified by inventory plugin ». Ce plugin n\'accepte qu\'un fichier dont le nom se termine par <code>netbox_inventory.yml</code>. <code>git mv inventaire-netbox.yml netbox_inventory.yml</code>, puis corrige <code>ansible.cfg</code> avec <code>sed</code>.',
    'Le check échoue sur « \'vlans\' is undefined » : regarde <code>ansible-inventory --host SW3</code>. Les données sont rangées sous <code>config_context</code>, dans une liste. <code>sed -i \'s/flatten_config_context: false/flatten_config_context: true/\' netbox_inventory.yml</code>.',
    '<code>ansible-playbook conformite.yml --check --diff</code>, puis le passage réel, puis un second passage (changed=0). Termine par <code>git add -A</code>, <code>git commit -m "…"</code> et <code>git push</code>.',
  ],
  solution: { CTRL: [
    'ansible-galaxy collection list',
    'env | grep NETBOX',
    'curl -s -H "Authorization: Token $NETBOX_TOKEN" -H "Accept: application/json" "$NETBOX_API/api/dcim/devices/?role=access" | jq -c \'.results[] | {name, site: .site.slug, statut: .status.value}\'',
    'curl -s -H "Authorization: Token $NETBOX_TOKEN" "$NETBOX_API/api/extras/config-contexts/" | jq \'.results[] | {name, weight, data}\'',
    'ansible-inventory --graph',
    'git mv inventaire-netbox.yml netbox_inventory.yml',
    'sed -i \'s/inventaire-netbox.yml/netbox_inventory.yml/\' ansible.cfg',
    'ansible-inventory --graph',
    'ansible-playbook conformite.yml --check --diff',
    'ansible-inventory --host SW3',
    'sed -i \'s/flatten_config_context: false/flatten_config_context: true/\' netbox_inventory.yml',
    'ansible-playbook conformite.yml --check --diff',
    'ansible-playbook conformite.yml',
    'ansible-playbook conformite.yml',
    'git add -A',
    'git commit -m "Inventaire NetBox : nom reconnu par le plugin, contextes aplatis"',
    'git push',
  ].join('\n') },
},
];
// Pistes facultatives, sans objectif : des commandes réelles pour explorer le même état après la mission.
const MORE = {
  'auto-1': ['<code>ansible --version</code> et <code>ansible-config dump --only-changed</code> : quelle version d\'ansible-core, quel ansible.cfg est réellement lu.', '<code>ansible access -m cisco.ios.ios_command -a "commands=\'show inventory\'"</code> : les numéros de série, pour le contrat de maintenance.', '<code>ansible-galaxy collection list</code> : les collections installées sur le poste (cisco.ios, ansible.netcommon…).'],
  'auto-2': ['<code>ansible-playbook vlans.yml --list-tasks</code> : ce que le playbook va faire, sans rien contacter.', '<code>ansible-playbook vlans.yml -v</code> : les commandes IOS réellement envoyées à chaque switch (clé <code>commands</code>).', '<code>ansible SW2 -m cisco.ios.ios_vlans -a "state=gathered"</code> : les VLAN de SW2, lus au format du module.'],
  'auto-3': ['Dans l\'onglet SW2 : <code>show archive log config all</code>. Qui a renommé le VLAN 20 en VOIP ?', 'Avant de sauvegarder : <code>show archive config differences</code> montre l\'écart entre la running-config et la startup-config.'],
  'auto-4': ['<code>ansible-playbook base.yml --limit SW3 --check --diff</code> : le rendu du template pour le seul switch de Lyon.', '<code>ansible-vault encrypt group_vars/all.yml</code>, puis <code>ansible-playbook base.yml --ask-vault-pass</code> : la même mission avec un fichier de variables chiffré.'],
  'auto-5': ['NETCONF : <code>netconf-console2 --host 10.0.0.12 --port 830 -u netops -p Aurora2026 --get-config -x /native/hostname</code>, puis <code>--hello</code> pour la liste des capacités.', 'Modèle natif : <code>curl -k -u netops:Aurora2026 -H "Accept: application/yang-data+json" https://10.0.0.12/restconf/data/Cisco-IOS-XE-native:native/vlan</code>.', 'Dans l\'onglet SW2 : <code>show logging | include DMI</code> pour voir la trace de ta modification par l\'API.'],
  'auto-6': ['Dans l\'onglet SW1 : <code>show archive log config all</code>. Le VLAN 99 a un auteur : à prévenir avant de le supprimer.', '<code>git show</code> : le commit que tu viens de pousser, tel que le verra la relecture.'],
  'auto-7': ['<code>ansible-lint site.yml</code> : qu\'aurait signalé un pipeline avant le départ du stagiaire ?', '<code>ansible-playbook site.yml --limit SW1 --check --diff</code> : la bonne habitude du switch pilote, même un vendredi.'],
  'auto-8': ['<code>ansible-inventory --list | jq \'._meta.hostvars.SW3.ntp_global\'</code> : la donnée de NetBox telle qu\'Ansible la voit pour SW3.', '<code>curl -s -H "Authorization: Token $NETBOX_TOKEN" "$NETBOX_API/api/status/" | jq .</code> : version de NetBox et état des workers.', '<code>gnmic -a 10.0.0.13:9339 -u netops -p Aurora2026 --skip-verify -e json_ietf get --path /system/state/hostname</code> : le même switch, vu par la télémétrie.'],
};
for (const l of LABS) if (MORE[l.id]) l.brief += `<details class="au-more"><summary>Pour aller plus loin (facultatif)</summary><ul>${MORE[l.id].map(x => `<li>${x}</li>`).join('')}</ul></details>`;
G.LABS = LABS;
if (typeof module !== 'undefined') module.exports = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

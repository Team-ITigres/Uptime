/* Uptime — cours SD-Access : les 8 missions (G.LABS). Chaque mission part du réseau sain construit par sim.js, puis la fonction « fault » y pose ses défauts.
   Les objectifs lisent l'état calculé : adjacences, sessions LISP, enregistrements, ETR par défaut, pairs NVE, trajets réels et sauvegarde. */
(function (G) {
'use strict';
const NS = G.ENSD;
const sh = (...a) => ['enable', ...a].join('\n'), conf = (...a) => ['configure terminal', ...a, 'end'].join('\n');
const dv = (...n) => Object.fromEntries(n.map(x => [x, {}])), withH = (o, ...h) => ({ ...o, ...Object.fromEntries(h.map(x => [x, { kind: 'host' }])) });
const PLAN = '<p><b>Repères</b></p><ul><li>Control plane node <b>CP-01</b> : 10.255.1.1</li><li>Border nodes <b>BN-01</b> .11 et <b>BN-02</b> .12</li><li>Edge nodes <b>EN-01</b> .21, <b>EN-02</b> .22, <b>EN-03</b> .23</li><li>CORP_VN : instance 4099 (couche 3), VLAN 1021, instance 8188 (couche 2)</li><li>IOT_VN : instance 4100, VLAN 1022, instance 8189</li></ul>';

const LABS = [
// =================================================================== 1
{ id: 'encsda-1', n: 1, title: 'Le sol avant les murs', level: 'Fondation', mins: 25, consoles: ['cc'], firstWindow: 'topo',
  brief: '<p>EN-03 vient d\'être posé au troisième étage. Ondalis l\'a câblé et configuré à la main, au lieu de laisser <b>LAN Automation</b> le faire. Résultat : <b>Hugo</b> (PC-HUGO, 10.40.21.73) ne joint personne.</p><p>Avant de parler de LISP ou de VXLAN, vérifie le <b>réseau sous-jacent</b> :</p><ul><li>l\'adjacence IS-IS entre <b>IN-01</b> (Te1/0/6) et EN-03 ;</li><li>l\'annonce du RLOC d\'EN-03, <b>10.255.1.23/32</b> ;</li><li>un MTU de <b>9100</b> octets, comme sur tout le reste de la fabric.</li></ul><p>Termine par un test avec de grands paquets, depuis le poste de Hugo, puis sauvegarde.</p>' + PLAN,
  routers: withH(dv('CP-01', 'IN-01', 'EN-01', 'EN-03'), 'PC-HUGO'), hosts: ['PC-LEA', 'PC-HUGO'], warm: [],
  fault: L => { L.R['IN-01'].ifs['Te1/0/6'].isis = false; L.R['EN-03'].ifs.Lo0.isis = false; L.R['EN-03'].mtu = 1500; },
  objectives: [
    { t: 'IN-01 et EN-03 sont voisins IS-IS', c: (L, A) => A.adj(L, 'EN-03') },
    { t: 'Le RLOC d\'EN-03 (10.255.1.23) est joignable depuis CP-01', c: (L, A) => A.reach(L, 'CP-01', 'EN-03').ok },
    { t: 'EN-03 a une session LISP établie avec CP-01', c: (L, A) => A.sess(L, 'EN-03') },
    { t: 'Le chemin EN-03 – EN-01 accepte 9100 octets', c: (L, A) => { const r = A.reach(L, 'EN-03', 'EN-01'); return r.ok && r.mtu >= 9100; } },
    { t: 'PC-HUGO joint PC-LEA avec des paquets IP de 1500 octets', c: (L, A) => A.ok(L, 'PC-HUGO', 'PC-LEA', 1500) },
    { t: 'IN-01 et EN-03 sauvegardés', c: (L, A) => A.saved(L, 'IN-01', 'EN-03') && A.adj(L, 'EN-03') },
  ],
  hints: ['Pars du bas. Sur IN-01, <code>show isis neighbors</code> liste les voisins : lequel manque ? Une adjacence demande <code>ip router isis</code> des <b>deux</b> côtés du lien.', 'L\'adjacence monte, mais CP-01 ne connaît toujours pas 10.255.1.23 ? <code>show ip route 10.255.1.23</code> le confirme. Une loopback s\'annonce comme les autres interfaces : elle doit participer à IS-IS.', 'Les petits paquets passent, pas les gros ? Compare <code>show system mtu</code> sur EN-01 et EN-03. VXLAN ajoute 50 octets à chaque paquet.', 'IN-01 : <code>interface te1/0/6</code>, <code>ip router isis</code>. EN-03 : <code>interface loopback0</code>, <code>ip router isis</code>, puis en configuration globale <code>system mtu 9100</code>. Depuis PC-HUGO : <code>ping -s 1472 -M do 10.40.21.51</code>.'],
  solutionSteps: ['Comparer les voisins IS-IS d\'IN-01 aux nœuds attendus : EN-03 est absent.', 'Activer IS-IS sur Te1/0/6 d\'IN-01 : l\'adjacence monte.', 'Annoncer la Loopback0 d\'EN-03 : c\'est son RLOC. La session LISP s\'établit seule.', 'Aligner le MTU sur 9100 octets.', 'Tester depuis un poste avec 1472 octets de données (1500 octets en IP), puis sauvegarder.'],
  solOrder: ['IN-01', 'EN-03', 'PC-HUGO'],
  solution: {
    'IN-01': sh('show isis neighbors', conf('interface te1/0/6', ' ip router isis'), 'show isis neighbors', 'write memory'),
    'EN-03': sh('show system mtu', conf('interface loopback0', ' ip router isis', ' exit', 'system mtu 9100'), 'show lisp session', 'ping 10.255.1.21 source loopback0 size 9000 df-bit', 'write memory'),
    'PC-HUGO': 'ping -s 1472 -M do 10.40.21.51',
  },
},
// =================================================================== 2
{ id: 'encsda-2', n: 2, title: 'Rayé du registre', level: 'Fondation', mins: 25, consoles: ['cc'], firstWindow: 't:CP-01',
  brief: '<p>Deux plaintes ce matin, au même étage, derrière <b>EN-02</b> :</p><ul><li><b>Thomas</b> (10.40.21.62) ne joint plus rien, alors que son poste a bien une adresse ;</li><li>la caméra <b>CAM-07</b> (10.40.22.71) n\'envoie plus rien à l\'enregistreur NVR-01 (10.40.22.20).</li></ul><p>L\'underlay est sain. Le problème est donc dans le <b>registre</b> : ce que CP-01 accepte, et de qui.</p><p>La clé partagée de la fabric est <b>' + NS.KEY + '</b>. Corrige les deux causes, puis sauvegarde CP-01 et EN-02.</p>' + PLAN,
  routers: withH(dv('CP-01', 'IN-01', 'EN-01', 'EN-02'), 'PC-THOMAS', 'CAM-07'), hosts: ['PC-LEA', 'NVR-01', 'PC-THOMAS', 'CAM-07'], hostOpt: { 'CAM-07': { at: 'EN-02' } },
  fault: L => { L.R['EN-02'].lisp.ms[0].key = 'uci-Siege-25'; const s = L.R['CP-01'].lisp.site; s.recs = s.recs.filter(x => x.iid !== 8189); },
  objectives: [
    { t: 'EN-02 utilise la clé attendue par CP-01', c: (L, A) => A.R(L, 'EN-02').lisp.ms.some(m => m.ip === '10.255.1.1' && m.key === A.R(L, 'CP-01').lisp.site.key) },
    { t: 'La session LISP EN-02 – CP-01 est établie', c: (L, A) => A.sess(L, 'EN-02') },
    { t: 'CP-01 localise 10.40.21.62/32 derrière EN-02', c: (L, A) => A.reg(L, 'PC-THOMAS', 'EN-02') },
    { t: 'CP-01 accepte les adresses MAC de l\'instance 8189 et connaît CAM-07', c: (L, A) => A.regMac(L, 'CAM-07', 'EN-02') },
    { t: 'PC-THOMAS joint PC-LEA', c: (L, A) => A.ok(L, 'PC-THOMAS', 'PC-LEA') },
    { t: 'CAM-07 joint NVR-01', c: (L, A) => A.ok(L, 'CAM-07', 'NVR-01') },
    { t: 'CP-01 et EN-02 sauvegardés', c: (L, A) => A.saved(L, 'CP-01', 'EN-02') && A.sess(L, 'EN-02') },
  ],
  hints: ['Demande au registre : <code>show lisp session</code> sur CP-01 donne les nœuds connectés. Lequel manque ? Puis <code>show lisp site</code> donne les préfixes acceptés et enregistrés.', 'Sur CP-01, <code>show lisp instance-id 4099 ipv4 server 10.40.21.62/32</code> compte les échecs d\'authentification. Compare ensuite la clé des deux côtés avec <code>show running-config | section router lisp</code>.', 'La clé existe à deux endroits sur EN-02 : sous <code>service ipv4</code> et sous <code>service ethernet</code>. Dans ce simulateur, corriger l\'une met l\'autre à jour. Pour la caméra : l\'instance 8188 figure dans <code>show lisp site</code>, pas l\'instance 8189.', 'EN-02 : <code>router lisp</code>, <code>service ipv4</code>, <code>etr map-server 10.255.1.1 key ' + NS.KEY + '</code>. CP-01 : <code>router lisp</code>, <code>site site_uci</code>, <code>eid-record instance-id 8189 any-mac</code>.'],
  solutionSteps: ['Sur CP-01, constater l\'absence d\'EN-02 dans <code>show lisp session</code> et les échecs d\'authentification.', 'Corriger la clé du map-server sur EN-02 : la session monte, Thomas est enregistré.', 'Dans <code>show lisp site</code>, remarquer que l\'instance 8189 n\'est pas déclarée : les MAC des caméras sont refusées.', 'Ajouter <code>eid-record instance-id 8189 any-mac</code> sur CP-01.', 'Tester depuis PC-THOMAS et CAM-07, puis sauvegarder.'],
  solOrder: ['CP-01', 'EN-02', 'PC-THOMAS', 'CAM-07'],
  solution: {
    'CP-01': sh('show lisp session', 'show lisp site', 'show lisp instance-id 4099 ipv4 server 10.40.21.62/32', conf('router lisp', ' site site_uci', '  eid-record instance-id 8189 any-mac'), 'write memory'),
    'EN-02': sh('show running-config | section router lisp', conf('router lisp', ' service ipv4', '  etr map-server 10.255.1.1 key ' + NS.KEY), 'show lisp session', 'show lisp instance-id 4099 ipv4 database 10.40.21.62/32', 'show lisp instance-id 8189 ethernet database', 'write memory'),
    'PC-THOMAS': 'ping 10.40.21.51', 'CAM-07': 'ping 10.40.22.20',
  },
},
// =================================================================== 3
{ id: 'encsda-3', n: 3, title: 'L\'edge qui n\'apprend rien', level: 'Intermédiaire', mins: 30, consoles: ['cc'], firstWindow: 't:EN-03',
  brief: '<p>L\'underlay d\'EN-03 est sain et sa session LISP est établie. Pourtant :</p><ul><li><b>Hugo</b> (10.40.21.73, VLAN 1021) n\'est pas dans le registre ;</li><li>la caméra <b>CAM-07</b> (10.40.22.71, VLAN 1022) non plus ;</li><li>Sofiane ajoute : « Quand je me déplace vers cet étage, ma session se fige une bonne minute. »</li></ul><p>EN-01 fonctionne. Dans une fabric, <b>tous les edges se ressemblent</b> : compare les interfaces VLAN et les instances LISP des deux, puis aligne EN-03. Une passerelle <b>anycast</b> a la même adresse IP <b>et</b> la même adresse MAC partout.</p>' + PLAN,
  routers: withH(dv('CP-01', 'IN-01', 'EN-01', 'EN-03'), 'PC-HUGO', 'CAM-07'), hosts: ['PC-LEA', 'NVR-01', 'PC-HUGO', 'CAM-07'],
  fault: L => { const r = L.R['EN-03']; r.ifs.Vl1021.mob = null; r.ifs.Vl1021.mac = '0000.0c9f.f0a1'; delete r.lisp.iid[8189]; r.lisp.iid[4100].dyn['10_40_22_0-IOT_VN-IPV4'] = '10.40.12.0/24'; },
  objectives: [
    { t: 'La passerelle du VLAN 1021 est identique sur EN-01 et EN-03 (IP et MAC)', c: (L, A) => { const a = A.R(L, 'EN-01').ifs.Vl1021, b = A.R(L, 'EN-03').ifs.Vl1021; return !!b && a.mac === b.mac && a.ip === b.ip; } },
    { t: 'EN-03 apprend les adresses du VLAN 1021 : PC-HUGO est enregistré', c: (L, A) => A.reg(L, 'PC-HUGO', 'EN-03') },
    { t: 'L\'instance de couche 2 du VLAN 1022 existe : la MAC de CAM-07 est enregistrée', c: (L, A) => A.regMac(L, 'CAM-07', 'EN-03') },
    { t: 'L\'adresse 10.40.22.71/32 est enregistrée par EN-03', c: (L, A) => A.reg(L, 'CAM-07', 'EN-03') },
    { t: 'PC-HUGO joint PC-LEA', c: (L, A) => A.ok(L, 'PC-HUGO', 'PC-LEA') },
    { t: 'CAM-07 joint NVR-01', c: (L, A) => A.ok(L, 'CAM-07', 'NVR-01') },
    { t: 'EN-03 sauvegardé', c: (L, A) => A.saved(L, 'EN-03') && A.reg(L, 'PC-HUGO') },
  ],
  hints: ['EN-03 voit-il les postes ? <code>show device-tracking database</code> répond oui. Sont-ils dans sa base LISP ? <code>show lisp instance-id 4099 ipv4 database</code> répond non. La panne est entre les deux.', 'Compare <code>show running-config interface vlan1021</code> sur EN-01 et EN-03 : deux lignes diffèrent. La commande <code>lisp mobility</code> relie l\'interface VLAN à un <code>dynamic-eid</code>.', 'Compare ensuite <code>show running-config | section router lisp</code>. Pour IOT_VN : le préfixe du <code>dynamic-eid</code> est-il celui du VLAN ? L\'instance 8189 existe-t-elle ?', '<code>interface vlan1021</code> : <code>mac-address 0000.0c9f.f45d</code> et <code>lisp mobility 10_40_21_0-CORP_VN-IPV4</code>. <code>router lisp</code> : <code>instance-id 4100</code>, <code>dynamic-eid 10_40_22_0-IOT_VN-IPV4</code>, <code>database-mapping 10.40.22.0/24 locator-set rloc_siege</code> ; puis <code>instance-id 8189</code>, <code>service ethernet</code>, <code>eid-table vlan 1022</code>, <code>database-mapping mac locator-set rloc_siege</code>.'],
  solutionSteps: ['Constater l\'écart entre <code>show device-tracking database</code> et la base LISP d\'EN-03.', 'Rétablir la MAC anycast et <code>lisp mobility</code> sur l\'interface Vlan1021.', 'Corriger le préfixe du dynamic-eid de l\'instance 4100.', 'Créer l\'instance de couche 2 8189, liée au VLAN 1022.', 'Vérifier les enregistrements sur CP-01, tester depuis les postes, sauvegarder.'],
  solOrder: ['EN-01', 'EN-03', 'CP-01', 'PC-HUGO', 'CAM-07'],
  solution: {
    'EN-01': sh('show running-config interface vlan1021'),
    'EN-03': sh('show device-tracking database', 'show lisp instance-id 4099 ipv4 database', 'show running-config interface vlan1021', conf('interface vlan1021', ' mac-address 0000.0c9f.f45d', ' lisp mobility 10_40_21_0-CORP_VN-IPV4', 'router lisp', ' instance-id 4100', '  dynamic-eid 10_40_22_0-IOT_VN-IPV4', '   database-mapping 10.40.22.0/24 locator-set rloc_siege', '   exit-dynamic-eid', '  exit-instance-id', ' instance-id 8189', '  service ethernet', '   eid-table vlan 1022', '   database-mapping mac locator-set rloc_siege', '   exit-service-ethernet', '  exit-instance-id'), 'show lisp instance-id 8189 ethernet database', 'write memory'),
    'CP-01': sh('show lisp instance-id 4099 ipv4 server', 'show lisp instance-id 8189 ethernet server'), 'PC-HUGO': 'ping 10.40.21.51', 'CAM-07': 'ping 10.40.22.20',
  },
},
// =================================================================== 4
{ id: 'encsda-4', n: 4, title: 'Plus aucune porte de sortie', level: 'Intermédiaire', mins: 30, consoles: ['cc'], firstWindow: 't:EN-01',
  brief: '<p>Dans la fabric, tout va bien : Léa joint ses collègues. Mais <b>plus personne de CORP_VN n\'atteint l\'intranet</b> (SRV-WEB01, 10.60.10.30). Hier soir, Ondalis a « fait un peu de ménage » sur les border nodes.</p><p>Chaque border node a, par réseau virtuel, une session eBGP vers <b>FUS-01</b> (AS 65020), le routeur de fusion. S\'il reçoit une route par défaut, il se déclare <b>sortie par défaut</b> auprès de CP-01.</p><p>Rétablis les <b>deux</b> sorties pour CORP_VN et pour IOT_VN, sans toucher à FUS-01 : sa configuration est juste.</p><ul><li>BN-01 : 10.50.1.0/30 (CORP), 10.50.1.4/30 (IOT)</li><li>BN-02 : 10.50.2.0/30 (CORP), 10.50.2.4/30 (IOT)</li><li>FUS-01 a toujours la deuxième adresse de chaque /30</li></ul>',
  routers: withH(dv('CP-01', 'BN-01', 'BN-02', 'IN-01', 'EN-01', 'FUS-01'), 'PC-LEA'), hosts: ['PC-LEA', 'NVR-01'],
  fault: L => { L.R['BN-01'].bgp.af.CORP_VN.nbr['10.50.1.2'].as = 65030; L.R['BN-02'].ifs.Vl3021.shut = true; L.R['BN-02'].bgp.af.IOT_VN.nbr['10.50.2.6'].act = false; },
  objectives: [
    { t: 'BN-01 : la session BGP de CORP_VN est établie', c: (L, A) => A.bgp(L, 'BN-01', 'CORP_VN') },
    { t: 'BN-02 : la session BGP de CORP_VN est établie', c: (L, A) => A.bgp(L, 'BN-02', 'CORP_VN') },
    { t: 'BN-02 : la session BGP d\'IOT_VN est établie', c: (L, A) => A.bgp(L, 'BN-02', 'IOT_VN') },
    { t: 'CP-01 connaît deux sorties par défaut utilisables pour l\'instance 4099', c: (L, A) => A.det(L, 4099) === 2 },
    { t: 'CP-01 connaît deux sorties par défaut utilisables pour l\'instance 4100', c: (L, A) => A.det(L, 4100) === 2 },
    { t: 'PC-LEA joint l\'intranet, 10.60.10.30', c: (L, A) => A.ok(L, 'PC-LEA', '10.60.10.30') },
    { t: 'BN-01 et BN-02 sauvegardés, FUS-01 inchangé', c: (L, A) => A.saved(L, 'BN-01', 'BN-02', 'FUS-01') && A.det(L, 4099) > 0 },
  ],
  hints: ['Sur EN-01, <code>show lisp instance-id 4099 ipv4 map-cache</code> : l\'entrée 0.0.0.0/0 n\'a plus de PETR. Sur CP-01, <code>show lisp remote-locator-set default-etrs</code> montre la priorité 255 : « enregistré, mais inutilisable ».', 'La cause est donc sur les border nodes : <code>show bgp vpnv4 unicast all summary</code>. Lis la colonne State et la colonne AS. <code>Idle</code>, <code>Active</code>, <code>NoNeg</code> n\'ont pas la même cause.', 'BN-01 attend le mauvais numéro d\'AS. Sur BN-02, <code>show ip interface brief</code> montre une interface VLAN arrêtée, et un voisin n\'est pas activé dans sa famille d\'adresses.', 'BN-01 : <code>router bgp 65010</code>, <code>address-family ipv4 vrf CORP_VN</code>, <code>neighbor 10.50.1.2 remote-as 65020</code>. BN-02 : <code>interface vlan3021</code>, <code>no shutdown</code> ; puis <code>address-family ipv4 vrf IOT_VN</code>, <code>neighbor 10.50.2.6 activate</code>.'],
  solutionSteps: ['Lire la priorité des ETR par défaut sur CP-01 : 255 pour BN-01 et BN-02 dans l\'instance 4099.', 'Sur BN-01, corriger l\'AS distant du voisin de CORP_VN.', 'Sur BN-02, rallumer l\'interface Vlan3021 et activer le voisin d\'IOT_VN.', 'Vérifier sur CP-01 le retour de la priorité 10, puis tester depuis PC-LEA.', 'Sauvegarder les deux border nodes.'],
  solOrder: ['CP-01', 'BN-01', 'BN-02', 'PC-LEA', 'EN-01'],
  solution: {
    'CP-01': sh('show lisp remote-locator-set default-etrs'),
    'BN-01': sh('show bgp vpnv4 unicast all summary', conf('router bgp 65010', ' address-family ipv4 vrf CORP_VN', '  neighbor 10.50.1.2 remote-as 65020'), 'show ip route vrf CORP_VN', 'write memory'),
    'BN-02': sh('show ip interface brief', conf('interface vlan3021', ' no shutdown', 'router bgp 65010', ' address-family ipv4 vrf IOT_VN', '  neighbor 10.50.2.6 activate'), 'show bgp vpnv4 unicast all summary', 'write memory'),
    'PC-LEA': 'ping 10.60.10.30', 'EN-01': sh('show lisp instance-id 4099 ipv4 map-cache', 'show ip cef vrf CORP_VN 10.60.10.30 detail'),
  },
},
// =================================================================== 5
{ id: 'encsda-5', n: 5, title: 'Un étage en quatre écrans', level: 'Intermédiaire', mins: 30, consoles: ['cc'], firstWindow: 'c:cc',
  brief: '<p>Cette fois, on le fait <b>comme prévu</b> : tout depuis le contrôleur, rien à la main. EN-03 est dans l\'inventaire, son underlay est en place, mais il n\'a encore aucun rôle.</p><ul><li>Ajoute <b>EN-03</b> à la fabric comme <b>edge node</b>.</li><li>Crée la passerelle anycast du réseau <b>Objets</b> (10.40.22.0/24, VLAN 1022) dans <b>IOT_VN</b>.</li><li>Affecte les ports : <b>Gi1/0/9</b> d\'EN-03 pour Hugo (Collaborateurs, <i>Closed Authentication</i>), <b>Gi1/0/12</b> d\'EN-03 pour CAM-07 et <b>Gi1/0/30</b> d\'EN-01 pour NVR-01 (Objets, <i>No Authentication</i> : ces appareils ne savent pas faire de 802.1X).</li><li>Une caméra n\'a pas à parler à une autre caméra : dans la matrice, passe <b>Cameras vers Cameras</b> à <b>Deny IP</b>, puis <b>déploie</b>.</li></ul><p>Les terminaux restent ouverts pour vérifier ce que le contrôleur a réellement écrit.</p>',
  routers: dv('CP-01', 'BN-01', 'IN-01', 'EN-01', 'EN-03', 'FUS-01'), hosts: ['PC-LEA', 'NVR-01', 'PC-HUGO', 'CAM-07'],
  fault: L => { L.site.pools = [1021, 1023]; L.site.added['EN-03'] = false; const r = L.R['EN-03']; r.lisp = null; r.cts = false; r.vrfs = []; r.vlans = {}; for (const v of [1021, 1022, 1023]) delete r.ifs['Vl' + v]; for (const p of ['Gi1/0/9', 'Gi1/0/12']) Object.assign(r.ifs[p], { vlan: 1, auth: null }); const e = L.R['EN-01']; delete e.ifs.Vl1022; delete e.vlans[1022]; delete e.lisp.iid[8189]; delete e.lisp.iid[4100]; e.vrfs = ['CORP_VN']; Object.assign(e.ifs['Gi1/0/30'], { vlan: 1, auth: null }); const s = L.R['CP-01'].lisp.site; s.recs = s.recs.filter(x => x.iid !== 8189 && x.pfx !== '10.40.22.0/24'); },
  objectives: [
    { t: 'EN-03 est edge node et sa session LISP est établie', c: (L, A) => !!L.site.added['EN-03'] && A.sess(L, 'EN-03') },
    { t: 'La passerelle 10.40.22.1 existe dans IOT_VN sur EN-01 et EN-03', c: (L, A) => ['EN-01', 'EN-03'].every(n => { const i = A.R(L, n).ifs.Vl1022; return !!i && i.vrf === 'IOT_VN' && i.ip === '10.40.22.1'; }) },
    { t: 'Gi1/0/9 d\'EN-03 : VLAN 1021 et 802.1X fermé ; PC-HUGO est enregistré', c: (L, A) => A.R(L, 'EN-03').ifs['Gi1/0/9'].auth === 'Closed Authentication' && A.reg(L, 'PC-HUGO', 'EN-03') },
    { t: 'CAM-07 et NVR-01 sont enregistrés dans IOT_VN', c: (L, A) => A.reg(L, 'CAM-07', 'EN-03') && A.reg(L, 'NVR-01', 'EN-01') },
    { t: 'CAM-07 joint NVR-01', c: (L, A) => A.ok(L, 'CAM-07', 'NVR-01') },
    { t: 'La politique déployée refuse Cameras vers Cameras et garde Permit_Video vers Gestion_IoT', c: L => L.pol['30>30'] === 'Deny IP' && L.pol['30>40'] === 'Permit_Video' },
  ],
  hints: ['Le menu du contrôleur (en haut à gauche) range les écrans par intention : <b>Provision</b> pour la fabric, <b>Policy</b> pour la matrice, <b>Assurance</b> pour la santé.', 'Provision, Fabric Sites, puis le site « Siège » : l\'onglet <b>Fabric Infrastructure</b> montre EN-03 sans rôle. Clique-le, active <b>Edge Node</b>, puis <b>Add</b>. Chaque geste ouvre un aperçu de configuration : lis-le, puis <b>Deploy now</b>.', 'Onglet <b>Anycast Gateways</b> : <b>Create Anycast Gateways</b>. Onglet <b>Port Assignment</b> : choisis le nœud, coche le port, <b>Configure</b>, <b>Update</b>, puis <b>Deploy All</b>. Crée la passerelle avant d\'affecter les ports du réseau Objets : sans elle, il n\'est pas proposé.', 'Policy, Group-Based Access Control : clique la case Cameras (ligne) vers Cameras (colonne), choisis <b>Deny IP</b>, enregistre, puis <b>Deploy</b>. Tant que tu n\'as pas déployé, rien ne change dans le réseau.'],
  solutionSteps: ['<b>Provision, Fabric Sites, Siège, Fabric Infrastructure</b> : ouvrir EN-03, activer <b>Edge Node</b>, <b>Add</b>, <b>Deploy now</b>.', '<b>Anycast Gateways</b> : <b>Create Anycast Gateways</b>, réseau virtuel IOT_VN, pool Objets, <b>Create</b>, <b>Deploy now</b>.', '<b>Port Assignment</b>, EN-03 : Gi1/0/9 vers Collaborateurs avec Closed Authentication ; Gi1/0/12 vers Objets avec No Authentication.', '<b>Port Assignment</b>, EN-01 : Gi1/0/30 vers Objets avec No Authentication. Puis <b>Deploy All</b>.', '<b>Policy, Group-Based Access Control</b> : Cameras vers Cameras à Deny IP, <b>Save</b>, puis <b>Deploy</b>.', 'Contrôler avec <code>show lisp session</code> sur EN-03 et <b>Path Trace</b> entre CAM-07 et NVR-01.'],
  solve: (L, A) => { A.act.addNode(L, 'EN-03'); A.act.addPool(L, 1022); A.act.port(L, 'EN-03', 'Gi1/0/9', { vlan: 1021, auth: 'Closed Authentication' }); A.act.port(L, 'EN-03', 'Gi1/0/12', { vlan: 1022, auth: 'No Authentication' }); A.act.port(L, 'EN-01', 'Gi1/0/30', { vlan: 1022, auth: 'No Authentication' }); A.act.draft(L, 30, 30, 'Deny IP'); A.act.deployPolicy(L); },
},
// =================================================================== 6
{ id: 'encsda-6', n: 6, title: 'Deux mondes, un seul VLAN', level: 'Avancé', mins: 35, consoles: ['cc'], firstWindow: 'topo',
  brief: '<p>La comptabilité déménage dans trois mois. D\'ici là, <b>PC-COMPTA</b> (10.40.21.140) reste sur l\'ancien campus, VLAN <b>210</b>, derrière <b>DIST-01</b>. Son adresse ne peut pas changer : le logiciel de paie la contrôle. Or 10.40.21.0/24 vit maintenant dans la fabric.</p><p>La réponse : un <b>border de couche 2</b>, BN-L2, qui étend le réseau vers l\'ancien monde.</p><ul><li>Le trunk Gi1/0/1 – Gi1/0/1 transporte le VLAN 210, <b>et lui seul</b>.</li><li>Sur BN-L2 : VLAN 210, interface Vlan210 avec la <b>passerelle anycast</b> (10.40.21.1/24, MAC 0000.0c9f.f45d, VRF CORP_VN, dynamic-eid <code>10_40_21_0-CORP_VN-IPV4</code>), et l\'instance de couche 2 <b>8188</b> liée au VLAN 210.</li><li>Sur DIST-01 : l\'ancienne passerelle Vlan210 porte la <b>même adresse</b>. Il ne doit en rester qu\'une.</li></ul>',
  routers: withH(dv('CP-01', 'IN-01', 'EN-01', 'BN-L2', 'DIST-01'), 'PC-COMPTA', 'PC-LEA'), hosts: ['PC-LEA', 'PC-COMPTA'],
  fault: L => { const b = L.R['BN-L2'], d = L.R['DIST-01']; b.vlans = {}; delete b.ifs.Vl210; delete b.lisp.iid[8188]; b.ifs['Gi1/0/1'].allowed = [1]; d.ifs['Gi1/0/1'].allowed = [1]; d.ifs.Vl210.shut = false; },
  objectives: [
    { t: 'Le trunk entre BN-L2 et DIST-01 transporte le VLAN 210 et lui seul', c: (L, A) => [A.R(L, 'BN-L2'), A.R(L, 'DIST-01')].every(r => (r.ifs['Gi1/0/1'].allowed || []).join() === '210' && r.vlans[210]) },
    { t: 'BN-L2 porte la passerelle anycast : même IP et même MAC que sur EN-01', c: (L, A) => { const b = A.R(L, 'BN-L2').ifs.Vl210, e = A.R(L, 'EN-01').ifs.Vl1021; return !!b && !b.shut && b.ip === e.ip && b.mac === e.mac && b.vrf === 'CORP_VN'; } },
    { t: 'DIST-01 ne répond plus pour 10.40.21.1', c: (L, A) => { const i = A.R(L, 'DIST-01').ifs.Vl210; return !i || i.shut || i.ip !== '10.40.21.1'; } },
    { t: 'La MAC de PC-COMPTA est enregistrée par BN-L2 dans l\'instance 8188', c: (L, A) => A.regMac(L, 'PC-COMPTA', 'BN-L2') },
    { t: 'L\'adresse 10.40.21.140/32 est localisée derrière BN-L2', c: (L, A) => A.reg(L, 'PC-COMPTA', 'BN-L2') },
    { t: 'PC-COMPTA et PC-LEA se joignent, chacun dans son monde', c: (L, A) => A.ok(L, 'PC-COMPTA', 'PC-LEA') && A.ok(L, 'PC-LEA', 'PC-COMPTA') },
    { t: 'BN-L2 et DIST-01 sauvegardés', c: (L, A) => A.saved(L, 'BN-L2', 'DIST-01') && A.reg(L, 'PC-COMPTA') },
  ],
  hints: ['Le modèle est sur EN-01 : <code>show running-config interface vlan1021</code> et <code>show running-config | section instance-id 8188</code>. Sur BN-L2, tout est pareil, sauf le numéro de VLAN : 210 au lieu de 1021.', 'L\'instance 8188 est la même des deux côtés : c\'est elle qui relie VLAN 1021 et VLAN 210. Le numéro de VLAN n\'a qu\'un sens local.', 'Applique <code>vrf forwarding</code> <b>avant</b> <code>ip address</code> : changer la VRF d\'une interface efface son adresse. Sur DIST-01, <code>interface vlan210</code> puis <code>shutdown</code>.', 'BN-L2 : <code>vlan 210</code> ; <code>interface vlan210</code> avec <code>mac-address</code>, <code>vrf forwarding CORP_VN</code>, <code>ip address 10.40.21.1 255.255.255.0</code>, <code>lisp mobility 10_40_21_0-CORP_VN-IPV4</code> ; <code>router lisp</code>, <code>instance-id 8188</code>, <code>service ethernet</code>, <code>eid-table vlan 210</code>, <code>database-mapping mac locator-set rloc_siege</code>. Trunk des deux côtés : <code>switchport trunk allowed vlan 210</code>.'],
  solutionSteps: ['Relever le modèle sur EN-01.', 'Éteindre l\'ancienne passerelle sur DIST-01 et ouvrir le trunk au VLAN 210.', 'Créer VLAN, passerelle anycast et instance 8188 sur BN-L2.', 'Vérifier sur CP-01 que 10.40.21.140 est derrière 10.255.1.13.', 'Tester dans les deux sens, puis sauvegarder.'],
  solOrder: ['EN-01', 'DIST-01', 'BN-L2', 'CP-01', 'PC-COMPTA', 'PC-LEA'],
  solution: {
    'EN-01': sh('show running-config | section instance-id 8188'),
    'DIST-01': sh('show interfaces trunk', conf('interface vlan210', ' shutdown', 'interface gi1/0/1', ' switchport trunk allowed vlan 210'), 'write memory'),
    'BN-L2': sh(conf('vlan 210', ' name COMPTA', 'interface vlan210', ' description Passerelle anycast, VLAN externe', ' mac-address 0000.0c9f.f45d', ' vrf forwarding CORP_VN', ' ip address 10.40.21.1 255.255.255.0', ' ip helper-address 10.60.10.20', ' lisp mobility 10_40_21_0-CORP_VN-IPV4', 'interface gi1/0/1', ' switchport trunk allowed vlan 210', 'router lisp', ' instance-id 8188', '  service ethernet', '   eid-table vlan 210', '   database-mapping mac locator-set rloc_siege'), 'show vlan id 210', 'show lisp instance-id 8188 ethernet database', 'write memory'),
    'CP-01': sh('show lisp instance-id 4099 ipv4 server 10.40.21.140/32'), 'PC-COMPTA': 'ping 10.40.21.51', 'PC-LEA': 'ping 10.40.21.140',
  },
},
// =================================================================== 7
{ id: 'encsda-7', n: 7, title: 'VXLAN sans LISP', level: 'Avancé', mins: 30, consoles: [], firstWindow: 'topo',
  brief: '<p>La billetterie du stade n\'utilise pas SD-Access. Ses deux commutateurs <b>LF-01</b> et <b>LF-02</b> (IOS XE) portent du VXLAN avec un autre plan de contrôle : <b>BGP EVPN</b>, réfléchi par <b>SP-01</b>. Les mêmes trames VXLAN, un autre annuaire.</p><p>Depuis le remplacement de LF-02, le serveur de caisse A ne joint plus ni la caisse B (même VLAN), ni STAT-01 (autre VLAN). LF-01 est <b>la référence</b>.</p><ul><li>VLAN 101 : VNI <b>10101</b></li><li>VLAN 102 : VNI <b>10102</b></li><li>Routage entre VLAN (VRF CAISSE) : VNI <b>50901</b>, VLAN 901</li><li>Voisinages BGP sur les Loopback0 : SP-01 10.255.9.1, LF-01 .11, LF-02 .12</li></ul>',
  routers: withH(dv('SP-01', 'LF-01', 'LF-02'), 'CAISSE-A'), hosts: ['CAISSE-A', 'CAISSE-B', 'STAT-01'],
  fault: L => { L.R['SP-01'].bgp.evpn['10.255.9.12'].act = false; const r = L.R['LF-02']; r.vcfg[101] = { evi: 101, vni: 10110 }; r.evi[101].vni = 10110; r.nve.mem = { 10102: { ir: true }, 10110: { ir: true } }; },
  objectives: [
    { t: 'SP-01 échange la famille EVPN avec LF-02', c: L => L.c.evp['LF-02'] },
    { t: 'Le VLAN 101 de LF-02 est associé au VNI 10101, l\'ancien VNI 10110 a disparu', c: (L, A) => { const r = A.R(L, 'LF-02'); return r.vcfg[101].vni === 10101 && !r.nve.mem[10110] && !!r.nve.mem[10101]; } },
    { t: 'LF-01 voit LF-02 comme pair NVE pour le VNI 10101', c: (L, A) => A.nve(L, 'LF-01', 10101) },
    { t: 'LF-01 voit LF-02 comme pair NVE pour le VNI de routage 50901', c: (L, A) => A.nve(L, 'LF-01', 50901) },
    { t: 'CAISSE-A joint CAISSE-B', c: (L, A) => A.ok(L, 'CAISSE-A', 'CAISSE-B') },
    { t: 'CAISSE-A joint STAT-01', c: (L, A) => A.ok(L, 'CAISSE-A', 'STAT-01') },
    { t: 'SP-01 et LF-02 sauvegardés', c: (L, A) => A.saved(L, 'SP-01', 'LF-02') && L.c.evp['LF-02'] },
  ],
  hints: ['Sur LF-01, <code>show nve peers</code> est vide : aucun pair, pour aucun VNI. Une cause commune, donc : regarde le plan de contrôle avec <code>show bgp l2vpn evpn summary</code> sur SP-01.', 'Une fois les voisins en place, compare <code>show nve vni</code> sur LF-01 et LF-02 : un pair n\'apparaît que si les deux VTEP portent <b>le même VNI</b>.', '<code>NoNeg</code> : la famille d\'adresses n\'a pas été négociée, faute d\'<code>activate</code>. Pour le VLAN 101, l\'association VLAN – VNI est sous <code>vlan configuration 101</code>.', 'SP-01 : <code>router bgp 65090</code>, <code>address-family l2vpn evpn</code>, <code>neighbor 10.255.9.12 activate</code>. LF-02 : <code>vlan configuration 101</code>, <code>member evpn-instance 101 vni 10101</code> ; <code>interface nve1</code>, <code>no member vni 10110</code>, <code>member vni 10101 ingress-replication</code>, <code>member vni 50901 vrf CAISSE</code>.'],
  solutionSteps: ['Constater l\'absence de pair, puis l\'état <code>NoNeg</code> de LF-02 sur SP-01.', 'Activer LF-02 dans la famille l2vpn evpn : le VNI 10102 retrouve son pair.', 'Corriger le VNI du VLAN 101 et l\'interface nve1 de LF-02.', 'Ajouter le VNI de couche 3 50901, lié à la VRF CAISSE.', 'Vérifier <code>show nve peers</code> (L2CP et L3CP), tester, sauvegarder.'],
  solOrder: ['LF-01', 'SP-01', 'LF-02', 'CAISSE-A'],
  solution: {
    'LF-01': sh('show nve peers', 'show nve vni'),
    'SP-01': sh('show bgp l2vpn evpn summary', conf('router bgp 65090', ' address-family l2vpn evpn', '  neighbor 10.255.9.12 activate'), 'write memory'),
    'LF-02': sh('show l2vpn evpn evi', conf('vlan configuration 101', ' member evpn-instance 101 vni 10101', 'interface nve1', ' no member vni 10110', ' member vni 10101 ingress-replication', ' member vni 50901 vrf CAISSE'), 'show nve interface nve1 detail', 'show nve peers', 'show ip route vrf CAISSE', 'write memory'),
    'CAISSE-A': 'ping 10.70.11.22\nping 10.70.12.40',
  },
},
// =================================================================== 8
{ id: 'encsda-8', n: 8, title: 'Lundi, 7 h 40', level: 'Avancé', mins: 45, consoles: ['cc'], firstWindow: 'c:cc',
  pos: { ...NS.POS, 'EN-01': [104, 196], 'EN-02': [346, 196], 'IN-01': [300, 106], 'DIST-01': [580, 262] },
  brief: '<p>Le siège ouvre à 8 h 30. Pendant le week-end, Ondalis a remplacé EN-02, « juste relu » les politiques et rallumé un équipement. Karim te transmet cinq plaintes :</p><ol><li><b>Thomas</b> (EN-02) : le ping passe, l\'intranet reste blanc.</li><li><b>Sofiane</b> : le Wi-Fi s\'affiche, mais la tablette n\'a aucun accès.</li><li>L\'alerte de nuit : une des deux <b>sorties</b> de CORP_VN est perdue.</li><li>La <b>comptabilité</b>, encore sur l\'ancien campus, est coupée.</li><li><b>CAM-07</b> n\'enregistre plus sur NVR-01.</li></ol><p>Trouve la cause de chacune, corrige, sauvegarde. Une contrainte : la caméra ne doit toujours <b>pas</b> pouvoir joindre les postes.</p><ul><li>Clé de la fabric : <b>' + NS.KEY + '</b></li><li>La correction de politique se fait dans le contrôleur, comme en production : la matrice vient d\'ISE, pas des commutateurs.</li></ul>' + PLAN,
  routers: withH(dv('CP-01', 'BN-01', 'BN-02', 'IN-01', 'EN-01', 'EN-02', 'BN-L2', 'DIST-01', 'FUS-01', 'WLC-01'), 'PC-THOMAS', 'TAB-SOFIANE'), hosts: ['PC-LEA', 'NVR-01', 'PC-THOMAS', 'CAM-07', 'AP-12', 'TAB-SOFIANE', 'PC-COMPTA'], hostOpt: { 'CAM-07': { at: 'EN-02' } },
  fault: L => { L.R['EN-02'].mtu = 1500; L.R['WLC-01'].wf.cp['default-control-plane'].ip = '10.255.1.11'; L.R['BN-02'].bgp.af.CORP_VN.nbr['10.50.2.2'].shut = true; L.R['DIST-01'].ifs.Vl210.shut = false; L.pol['30>40'] = 'Deny IP'; },
  objectives: [
    { t: 'PC-THOMAS joint SRV-WEB01 (10.60.10.30) avec des paquets de 1500 octets', c: (L, A) => A.ok(L, 'PC-THOMAS', '10.60.10.30', 1500) },
    { t: 'AP-12 a son tunnel VXLAN et TAB-SOFIANE joint l\'intranet', c: (L, A) => A.tun(L, 'AP-12') && A.ok(L, 'TAB-SOFIANE', '10.60.10.30') },
    { t: 'CORP_VN retrouve ses deux sorties par défaut', c: (L, A) => A.det(L, 4099) === 2 },
    { t: 'PC-COMPTA joint PC-LEA : une seule passerelle répond', c: (L, A) => A.ok(L, 'PC-COMPTA', 'PC-LEA') },
    { t: 'CAM-07 enregistre à nouveau sur NVR-01', c: (L, A) => A.ok(L, 'CAM-07', 'NVR-01') },
    { t: 'Cameras vers Collaborateurs reste refusé, avec CAM-07 rétablie', c: (L, A) => L.pol['30>10'] === 'Deny IP' && L.pol['30>40'] === 'Permit_Video' },
    { t: 'EN-02, BN-02, DIST-01 et WLC-01 sauvegardés', c: (L, A) => A.saved(L, 'EN-02', 'BN-02', 'DIST-01', 'WLC-01') && A.tun(L, 'AP-12') && A.det(L, 4099) === 2 },
  ],
  hints: ['Ouvre <b>Assurance, Issues</b> dans le contrôleur : quatre des cinq plaintes y laissent une trace, avec le nœud concerné. Confirme chacune par un <code>show</code> avant de corriger.', 'Petits paquets oui, gros paquets non : tu as déjà vu cette signature à la mission 1. Pour le Wi-Fi : <code>show wireless fabric summary</code> sur WLC-01. À quel équipement parle-t-il ?', 'BN-02 : <code>show bgp vpnv4 unicast all summary</code> affiche <code>Idle (Admin)</code>. DIST-01 : <code>show ip interface brief</code>. Caméra : <b>Path Trace</b> entre CAM-07 et NVR-01 désigne la politique.', 'EN-02 : <code>system mtu 9100</code>. WLC-01 : <code>wireless fabric control-plane default-control-plane</code>, <code>ip address 10.255.1.1 key 0 ' + NS.KEY + '</code>. BN-02 : <code>no neighbor 10.50.2.2 shutdown</code> dans la famille CORP_VN. DIST-01 : <code>interface vlan210</code>, <code>shutdown</code>. Contrôleur : Cameras vers Gestion_IoT à <b>Permit_Video</b>, puis <b>Deploy</b>.'],
  solutionSteps: ['EN-02 : <code>system mtu 9100</code>, puis <code>write memory</code>. Les paquets de 1500 octets passent à nouveau.', 'WLC-01 : redonner au contrôleur Wi-Fi l\'adresse du control plane node, <code>ip address 10.255.1.1 key 0 ' + NS.KEY + '</code>. Le tunnel d\'AP-12 remonte.', 'BN-02 : <code>router bgp 65010</code>, <code>address-family ipv4 vrf CORP_VN</code>, <code>no neighbor 10.50.2.2 shutdown</code>.', 'DIST-01 : <code>interface vlan210</code>, <code>shutdown</code>. La passerelle anycast de BN-L2 reste seule.', 'Contrôleur, <b>Policy, Group-Based Access Control</b> : Cameras vers Gestion_IoT à <b>Permit_Video</b>, <b>Save</b>, <b>Deploy</b>.', 'Sauvegarder les quatre équipements, puis relancer <b>Path Trace</b> pour chaque plainte.'],
  solve: (L, A) => {
    const run = (n, ls) => { const S = G_E().session(L, n); for (const l of ls.split('\n')) G_E().exec(S, l); };
    run('EN-02', sh(conf('system mtu 9100'), 'write memory')); run('WLC-01', sh(conf('wireless fabric control-plane default-control-plane', ' ip address 10.255.1.1 key 0 ' + NS.KEY), 'write memory'));
    run('BN-02', sh(conf('router bgp 65010', ' address-family ipv4 vrf CORP_VN', '  no neighbor 10.50.2.2 shutdown'), 'write memory')); run('DIST-01', sh(conf('interface vlan210', ' shutdown'), 'write memory'));
    A.act.draft(L, 30, 40, 'Permit_Video'); A.act.deployPolicy(L);
  },
},
];
const G_E = () => NS; // l'interpréteur, gardé dans l'espace du cours (G.ENGINE est retiré après le chargement)
NS.LABS = LABS; G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

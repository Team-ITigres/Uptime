/* Uptime — cours ENCAAA : les 8 missions, toutes réalisables au terminal. Les objectifs rejouent de vraies connexions
   sur une copie du réseau (A.ssh, A.con, A.what) : ligne par ligne, serveur AAA allumé puis éteint, poste autorisé puis
   poste inconnu. Une protection qui n'a pas été éprouvée n'est pas validée. */
(function (G) {
'use strict';
const X = G.AAX;
const safe = f => (L, A) => { try { return !!f(L, A); } catch (e) { return false; } };
const bad = o => /Invalid input|authorization failed|Incomplete|not a valid|^% /m.test(o || '');
const down = n => M => { M.D[n].down = true; };
const okPriv = (r, p) => r.ok && r.priv === p;
const PW = { q: 'Stade-2027', h: 'Guichet-4521', s: 'Bris2Glace-27' }, KEY = 'T4c-Aurora!';
// serveur TACACS+ d'Aurora : profils de Quentin (tout) et de Hugo (diagnostic seulement)
const TAC = clients => ({ clients, users: { quentin: { pw: PW.q, priv: 15 }, hugo: { pw: PW.h, priv: 15, permit: ['show .*', 'ping .*', 'clear counters', 'exit'] } } });
const SRVT = (ip, gw, clients) => ({ ip, gw, svc: ['tcp/49', 'tcp/22'], tac: TAC(clients) });
const itf = (n, desc, ip, m) => `interface ${n}\n description ${desc}\n ip address ${ip} ${m}\n no shutdown\n`;
const M24 = '255.255.255.0', M30 = '255.255.255.252', M32 = '255.255.255.255';
const SSHOK = `ip domain name aurora.local\ncrypto key generate rsa modulus 2048\n`;

const LABS = [
// ================================================================ 1. lignes, comptes et SSH
{ id: 'encaaa-1', n: 1, title: 'La porte de derrière', level: 'Fondation', mins: 35, view: 'line', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'adm-ql01': {} },
  pos: { 'adm-ql01': [110, 80], 'pc-thomas': [110, 235], V99: [280, 80], V10: [280, 235], 'rt-siege01': [560, 155] }, seg: { V99: 'VLAN 99 admin', V10: 'VLAN 10 postes' },
  net: { devs: ['rt-siege01'], hosts: { 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1' }, 'pc-thomas': { ip: '10.10.10.35/24', gw: '10.10.10.1' } },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'rt-siege01:Gi0/0/1'] }, { id: 'V10', kind: 'lan', ends: ['pc-thomas', 'rt-siege01:Gi0/0/2'] }],
    cfg: { 'rt-siege01': `hostname rt-siege01
enable password cisco
username admin privilege 15 password admin123
${itf('GigabitEthernet0/0/1', 'Administration', '10.10.99.1', M24)}${itf('GigabitEthernet0/0/2', 'Postes', '10.10.10.1', M24)}ip http server
line console 0
 no login
 exec-timeout 0 0
line vty 0 4
 password cisco
 login
 transport input telnet
line vty 5 15
 no login
 privilege level 15
 transport input all` } },
  brief: `<p>Lundi matin, Quentin a trouvé une session inconnue sur <b>rt-siege01</b>, ouverte en Telnet depuis le poste d'un commercial. Le routeur porte encore la configuration de son installation. Mot de passe <code>enable</code> actuel : <code>cisco</code>.</p>
<ul><li>Domaine <code>aurora.local</code>, clé RSA de <b>2048 bits</b>, SSH version 2.</li><li>Compte nominatif <b>quentin</b>, privilège 15, secret <code>${PW.q}</code> en <b>scrypt</b> (type 9). Le compte partagé <code>admin</code> disparaît.</li><li><code>enable secret</code> en scrypt : <code>Coffre-Aurora-27</code>. L'ancien <code>enable password</code> disparaît.</li><li>Les <b>seize</b> lignes VTY : comptes locaux, SSH seul, fermeture après 10 minutes d'inactivité.</li><li>Console : comptes locaux, 5 minutes.</li><li>Pas de serveur web en clair.</li><li>Prouve-le depuis <b>adm-ql01</b> (<code>ssh quentin@10.10.99.1</code>, puis <code>telnet 10.10.99.1</code>), et enregistre.</li></ul>`,
  objectives: [
    { t: 'SSH actif : domaine aurora.local et clé RSA d\'au moins 2048 bits', c: safe(L => { const d = L.D['rt-siege01']; return d.dom === 'aurora.local' && d.rsa >= 2048; }) },
    { t: 'quentin : privilège 15, secret de type 9 ; le compte partagé admin n\'existe plus', c: safe(L => { const u = L.D['rt-siege01'].users; return u.quentin.priv === 15 && u.quentin.sec.t === 9 && u.quentin.sec.pw === PW.q && !u.admin; }) },
    { t: 'enable secret de type 9, sans enable password', c: safe(L => { const e = L.D['rt-siege01'].en; return e.s.t === 9 && !e.p; }) },
    { t: 'quentin entre en SSH et arrive au niveau 15, sur la ligne 0 comme sur la ligne 9', c: safe((L, A) => [0, 9].every(v => okPriv(A.ssh(L, 'adm-ql01', 'rt-siege01', 'quentin', PW.q, { v }), 15))) },
    { t: 'Telnet est refusé sur les seize lignes, inactivité limitée à 10 minutes', c: safe((L, A) => A.vtys(L, 'rt-siege01', l => l.tin === 'ssh' && l.login === 'local' && l.tmo[0] * 60 + l.tmo[1] > 0 && l.tmo[0] * 60 + l.tmo[1] <= 600)) },
    { t: 'Console : comptes locaux, fermeture après 5 minutes au plus', c: safe((L, A) => { const l = L.D['rt-siege01'].con, t = l.tmo[0] * 60 + l.tmo[1]; return l.login === 'local' && t > 0 && t <= 300 && A.con(L, 'rt-siege01', 'quentin', PW.q).ok && !A.con(L, 'rt-siege01', 'x', 'y').ok; }) },
    { t: 'Le serveur HTTP en clair est arrêté', c: safe((L, A) => !L.D['rt-siege01'].http && !A.flow(L, 'pc-thomas', '10.10.10.1', 'tcp', 80).ok) },
    { t: 'Preuve : une vraie session SSH de quentin et un Telnet refusé depuis adm-ql01, configuration enregistrée', c: safe((L, A) => A.ev(L, 'login', e => e.kind === 'ssh' && e.user === 'quentin' && e.ok && e.from === 'adm-ql01') && A.ev(L, 'tcp', e => e.d === 'adm-ql01' && e.port === 23 && !e.ok) && A.saved(L, 'rt-siege01')) } ],
  hints: ['Commence par <code>show running-config | section line</code>. Combien de blocs de lignes VTY vois-tu ? Que fait <code>no login</code> sur le second ?',
    'SSH a besoin d\'un nom d\'hôte, d\'un domaine et d\'une clé : <code>ip domain name aurora.local</code>, puis <code>crypto key generate rsa modulus 2048</code>, puis <code>ip ssh version 2</code>.',
    'Compte : <code>username quentin privilege 15 algorithm-type scrypt secret …</code>. Même mot-clé pour <code>enable algorithm-type scrypt secret …</code>. <code>no username admin</code> demande une confirmation : réponds <code>y</code>.',
    '<code>line vty 0 15</code> règle les seize lignes d\'un coup : <code>login local</code>, <code>transport input ssh</code>, <code>exec-timeout 10 0</code>, et <code>no privilege level</code>. Puis <code>line console 0</code>, et <code>no ip http server</code>.'],
  solOrder: ['rt-siege01', 'adm-ql01'],
  solution: { 'rt-siege01': `enable\ncisco\nshow running-config | section line\nshow users\nconfigure terminal\nip domain name aurora.local\ncrypto key generate rsa modulus 2048\nip ssh version 2\nusername quentin privilege 15 algorithm-type scrypt secret ${PW.q}\nno username admin\ny\nenable algorithm-type scrypt secret Coffre-Aurora-27\nno enable password\nno ip http server\nline vty 0 15\nlogin local\ntransport input ssh\nexec-timeout 10 0\nno privilege level\nline console 0\nlogin local\nexec-timeout 5 0\nlogging synchronous\nend\nshow ip ssh\nwrite memory`,
    'adm-ql01': `ssh quentin@10.10.99.1\n${PW.q}\nshow privilege\nshow users\nexit\ntelnet 10.10.99.1` } },

// ================================================================ 2. filtrer les lignes, doser les droits
{ id: 'encaaa-2', n: 2, title: 'Une clé par métier', level: 'Intermédiaire', mins: 40, view: 'line', firstWindow: 'topo',
  routers: { 'sw-coeur01': {}, 'adm-ql01': {}, 'pc-hugo': {}, 'pc-inconnu': {} },
  pos: { 'adm-ql01': [110, 70], 'pc-hugo': [110, 170], 'pc-inconnu': [110, 270], V99: [290, 70], V10: [290, 220], 'sw-coeur01': [570, 145] }, seg: { V99: 'VLAN 99 admin', V10: 'VLAN 10 postes' },
  net: { devs: ['sw-coeur01'], hosts: { 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1' }, 'pc-hugo': { ip: '10.10.10.42/24', gw: '10.10.10.1' }, 'pc-inconnu': { ip: '10.10.10.66/24', gw: '10.10.10.1' } },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'sw-coeur01:Vl99'] }, { id: 'V10', kind: 'lan', ends: ['pc-hugo', 'pc-inconnu', 'sw-coeur01:Vl10'] }],
    busy: { 'sw-coeur01': [0, 1, 2, 3, 4].map(v => ({ v, u: 'sauve', from: '10.10.20.31', idle: '00:0' + (v + 1) + ':12' })) },
    cfg: { 'sw-coeur01': `hostname sw-coeur01
${SSHOK}username quentin privilege 15 algorithm-type scrypt secret ${PW.q}
interface Vlan99
 ip address 10.10.99.1 ${M24}
interface Vlan10
 ip address 10.10.10.1 ${M24}
line console 0
 login local
line vty 0 4
 access-class ADMIN-VTY in
 login local
 transport input ssh
line vty 5 15
 login local
 transport input ssh` } },
  brief: `<p>sw-coeur01 parle SSH, mais <b>n'importe quel poste</b> peut tenter sa chance. Dans la nuit, <code>10.10.10.66</code> a essayé 1 200 mots de passe. La ligne <code>access-class ADMIN-VTY in</code> est pourtant là… Un outil de sauvegarde occupe en permanence les lignes VTY 0 à 4.</p>
<ul><li>Liste <b>standard</b> nommée <code>ADMIN-VTY</code> : le réseau d'administration <code>10.10.99.0/24</code> et le poste de Hugo, <code>10.10.10.42</code>. Tout autre essai est refusé <b>et journalisé</b>. Elle protège les seize lignes.</li>
<li>Compte <b>hugo</b>, <b>niveau 7</b>, secret <code>${PW.h}</code> (scrypt). Il doit pouvoir entrer en configuration, choisir une interface, la couper ou la rétablir, remettre les compteurs à zéro. <b>Rien de plus.</b></li>
<li>Après <b>3 échecs en 60 s</b>, connexions bloquées <b>120 s</b>, sauf pour le réseau d'administration (liste <code>SECOURS-QM</code>). Les échecs sont journalisés.</li>
<li>Teste depuis les trois postes, puis enregistre en dernier : l'essai de Hugo modifie la configuration. Les commandes données à Hugo : <code>clear counters</code>, <code>configure terminal</code>, <code>interface</code>, <code>shutdown</code>.</li></ul>`,
  objectives: [
    { t: 'ADMIN-VTY existe, en liste standard, et protège les seize lignes VTY', c: safe((L, A) => L.D['sw-coeur01'].acl['ADMIN-VTY'].std && A.vtys(L, 'sw-coeur01', l => l.acl === 'ADMIN-VTY')) },
    { t: 'pc-inconnu n\'atteint aucune ligne, et ses essais sont journalisés', c: safe((L, A) => [0, 5, 12].every(v => A.ssh(L, 'pc-inconnu', 'sw-coeur01', 'quentin', PW.q, { v }).net) && L.D['sw-coeur01'].acl['ADMIN-VTY'].ent.some(e => e.act === 'deny' && e.log)) },
    { t: 'Quentin entre toujours depuis adm-ql01, au niveau 15', c: safe((L, A) => A.vtys(L, 'sw-coeur01', l => l.acl) && [0, 5].every(v => okPriv(A.ssh(L, 'adm-ql01', 'sw-coeur01', 'quentin', PW.q, { v }), 15))) },
    { t: 'Hugo entre depuis son poste et arrive au niveau 7 (secret de type 9)', c: safe((L, A) => okPriv(A.ssh(L, 'pc-hugo', 'sw-coeur01', 'hugo', PW.h, { v: 5 }), 7) && L.D['sw-coeur01'].users.hugo.sec.t === 9) },
    { t: 'Au niveau 7 : couper et rétablir une interface, remettre les compteurs à zéro', c: safe((L, A) => !A.play(L, 'sw-coeur01', { priv: 7, user: 'hugo' }, ['clear counters', '', 'configure terminal', 'interface GigabitEthernet1/0/3', 'shutdown', 'no shutdown']).some(bad)) },
    { t: 'Au niveau 7 : ni adresse IP, ni compte, ni ligne, ni redémarrage', c: safe((L, A) => { const o = A.play(L, 'sw-coeur01', { priv: 7, user: 'hugo' }, ['reload', 'configure terminal', 'username pirate privilege 15', 'line vty 0 4', 'interface Vlan10', 'ip address 10.10.10.9 255.255.255.0']); return L.D['sw-coeur01'].users.hugo && [0, 2, 3, 5].every(k => bad(o[k])); }) },
    { t: 'Blocage : 3 échecs en 60 s, 120 s de silence, sauf pour 10.10.99.0/24', c: safe((L, A) => { const d = L.D['sw-coeur01'], b = d.blk; return b.b === 120 && b.n === 3 && b.w === 60 && d.logF && A.what(L, M => { M.D['sw-coeur01'].quiet = M.t + 100; }, M => A.ssh(M, 'adm-ql01', 'sw-coeur01', 'quentin', PW.q, { v: 5 }).ok && A.ssh(M, 'pc-hugo', 'sw-coeur01', 'hugo', PW.h, { v: 5 }).net); }) },
    { t: 'Preuves : Hugo connecté depuis pc-hugo, pc-inconnu refoulé, configuration enregistrée', c: safe((L, A) => A.ev(L, 'login', e => e.user === 'hugo' && e.ok && e.priv === 7) && A.ev(L, 'tcp', e => e.d === 'pc-inconnu' && e.port === 22 && !e.ok) && A.saved(L, 'sw-coeur01')) } ],
  hints: ['Que contient <code>ADMIN-VTY</code> ? <code>show access-lists</code>. Une liste citée mais inexistante ne filtre rien. Et <code>show users</code> dit sur quelle ligne tombera la prochaine session.',
    '<code>ip access-list standard ADMIN-VTY</code>, deux <code>permit</code>, puis <code>deny any log</code>. Pose-la avec <code>line vty 0 15</code> et <code>access-class ADMIN-VTY in</code>.',
    'Niveaux : <code>privilege exec level 7 configure terminal</code>, <code>privilege exec level 7 clear counters</code>, <code>privilege configure level 7 interface</code>, <code>privilege interface level 7 shutdown</code>.',
    'Blocage : <code>login block-for 120 attempts 3 within 60</code>, <code>login quiet-mode access-class SECOURS-QM</code>, <code>login on-failure log</code>. SECOURS-QM n\'autorise que <code>10.10.99.0 0.0.0.255</code>.'],
  solOrder: ['sw-coeur01', 'pc-inconnu', 'pc-hugo', 'adm-ql01'],
  solution: { 'sw-coeur01': `enable\nshow access-lists\nshow users\nshow running-config | section line\nconfigure terminal\nip access-list standard ADMIN-VTY\nremark administration et Service Desk\npermit 10.10.99.0 0.0.0.255\npermit host 10.10.10.42\ndeny any log\nexit\nip access-list standard SECOURS-QM\npermit 10.10.99.0 0.0.0.255\nexit\nline vty 0 15\naccess-class ADMIN-VTY in\nexit\nusername hugo privilege 7 algorithm-type scrypt secret ${PW.h}\nprivilege exec level 7 configure terminal\nprivilege exec level 7 clear counters\nprivilege configure level 7 interface\nprivilege interface level 7 shutdown\nlogin block-for 120 attempts 3 within 60\nlogin quiet-mode access-class SECOURS-QM\nlogin on-failure log\nend\nshow login\nwrite memory`,
    'pc-inconnu': 'ssh quentin@10.10.99.1', 'pc-hugo': `ssh hugo@10.10.99.1\n${PW.h}\nshow privilege\nconfigure terminal\ninterface GigabitEthernet1/0/3\nshutdown\nno shutdown\nend\nexit`, 'adm-ql01': `ssh quentin@10.10.99.1\n${PW.q}\nshow access-lists ADMIN-VTY\nwrite memory\nexit` } },

// ================================================================ 3. AAA et TACACS+
{ id: 'encaaa-3', n: 3, title: 'Un seul annuaire pour les équipements', level: 'Intermédiaire', mins: 40, view: 'aaa', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'adm-ql01': {}, 'srv-tac01': {} },
  pos: { 'adm-ql01': [110, 80], V99: [280, 80], 'srv-tac01': [110, 240], V20: [280, 240], 'rt-siege01': [560, 155] }, seg: { V99: 'VLAN 99 admin', V20: 'VLAN 20 serveurs' },
  net: { devs: ['rt-siege01'], hosts: { 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1' }, 'srv-tac01': SRVT('10.10.20.49/24', '10.10.20.1', { '10.10.255.11': KEY }) },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'rt-siege01:Gi0/0/1'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'rt-siege01:Gi0/0/2'] }],
    cfg: { 'rt-siege01': `hostname rt-siege01
${SSHOK}username quentin privilege 15 algorithm-type scrypt secret Ancien-Secret-26
interface Loopback0
 ip address 10.10.255.11 ${M32}
${itf('GigabitEthernet0/0/1', 'Administration', '10.10.99.1', M24)}${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1', M24)}line console 0
 login local
line vty 0 15
 login local
 transport input ssh` } },
  brief: `<p>Quarante équipements, quarante copies du compte de Quentin. Karim veut un seul endroit pour créer, modifier et couper un accès : <b>srv-tac01</b>, serveur TACACS+, <code>10.10.20.49</code>. Il connaît rt-siege01 par sa <b>Loopback0</b> (<code>10.10.255.11</code>), clé partagée <code>${KEY}</code>.</p>
<ul><li>Serveur <code>TAC01</code>, groupe <code>ADMIN-TAC</code>, requêtes émises depuis Loopback0.</li><li>Connexion à distance : TACACS+ d'abord, <b>comptes locaux si le serveur ne répond pas</b>. Même logique pour le niveau de privilège.</li><li>Un seul compte local : <b>secours</b>, niveau 15, secret <code>${PW.s}</code> (scrypt). Le compte local quentin disparaît : le vrai est sur le serveur (secret <code>${PW.q}</code>).</li><li>Console : liste nommée <code>CONSOLE</code>, comptes locaux seulement.</li><li>Teste, puis <b>arrête le serveur</b> depuis son terminal (<code>sudo systemctl stop tac_plus</code>, ou à distance avec <code>ssh quentin@10.10.20.49 sudo systemctl stop tac_plus</code>), entre avec secours, relance le serveur, enregistre.</li></ul>`,
  objectives: [
    { t: 'TAC01 répond à rt-siege01, interrogé depuis Loopback0', c: safe((L, A) => L.D['rt-siege01'].tacSrc === 'Lo0' && A.try(L, M => X.askGroup(M, M.D['rt-siege01'], 'ADMIN-TAC', { k: 'auth', user: 'quentin', pw: PW.q }).r === 'PASS')) },
    { t: 'quentin entre avec son secret TACACS+ et arrive au niveau 15', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'rt-siege01', 'quentin', PW.q); return okPriv(r, 15) && r.by.m === 'group' && r.exec.by.m === 'group'; }) },
    { t: 'Serveur arrêté : secours entre avec le compte local, au niveau 15', c: safe((L, A) => A.what(L, down('srv-tac01'), M => okPriv(A.ssh(M, 'adm-ql01', 'rt-siege01', 'secours', PW.s), 15))) },
    { t: 'Serveur en marche : secours est refusé à distance (un refus n\'essaie pas la méthode suivante)', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'rt-siege01', 'secours', PW.s); return !!L.D['rt-siege01'].users.secours && !r.ok && !r.net && r.by.m === 'group'; }) },
    { t: 'Un seul compte local, secours, secret de type 9', c: safe(L => { const u = L.D['rt-siege01'].users; return Object.keys(u).join() === 'secours' && u.secours.sec.t === 9 && u.secours.priv === 15; }) },
    { t: 'Console : liste CONSOLE, comptes locaux, même serveur en marche', c: safe((L, A) => { const d = L.D['rt-siege01'], r = A.con(L, 'rt-siege01', 'secours', PW.s); return d.con.ll === 'CONSOLE' && r.ok && r.by.m === 'local'; }) },
    { t: 'Preuves : session de quentin par TACACS+, session de secours pendant l\'arrêt, serveur relancé, configuration enregistrée', c: safe((L, A) => A.ev(L, 'login', e => e.kind === 'ssh' && e.user === 'quentin' && e.ok && e.by === 'group') && A.ev(L, 'login', e => e.kind === 'ssh' && e.user === 'secours' && e.ok && e.by === 'local') && !L.D['srv-tac01'].down && A.saved(L, 'rt-siege01')) } ],
  hints: ['Avant tout, crée le compte <b>secours</b>. Ensuite <code>aaa new-model</code> : dès cet instant, <code>login local</code> disparaît des lignes et les listes AAA prennent le relais.',
    'Serveur : <code>tacacs server TAC01</code>, <code>address ipv4 10.10.20.49</code>, <code>key …</code>. Groupe : <code>aaa group server tacacs+ ADMIN-TAC</code>, <code>server name TAC01</code>. Source : <code>ip tacacs source-interface Loopback0</code>.',
    'Listes : <code>aaa authentication login default group ADMIN-TAC local</code>, <code>aaa authorization exec default group ADMIN-TAC local</code>, <code>aaa authentication login CONSOLE local</code>, puis <code>login authentication CONSOLE</code> sur la console.',
    'Vérifie avec <code>test aaa group ADMIN-TAC quentin … legacy</code>. Sur srv-tac01, <code>tail /var/log/tac_plus/authentication.log</code> montre qui se présente, et sous quelle adresse.'],
  solOrder: ['rt-siege01', 'adm-ql01', 'srv-tac01'],
  solution: { 'rt-siege01': `enable\nconfigure terminal\nusername secours privilege 15 algorithm-type scrypt secret ${PW.s}\naaa new-model\ntacacs server TAC01\naddress ipv4 10.10.20.49\nkey ${KEY}\nexit\naaa group server tacacs+ ADMIN-TAC\nserver name TAC01\nexit\nip tacacs source-interface Loopback0\naaa authentication login default group ADMIN-TAC local\naaa authentication login CONSOLE local\naaa authorization exec default group ADMIN-TAC local\nline console 0\nlogin authentication CONSOLE\nexit\nno username quentin\ny\nend\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nshow tacacs\nwrite memory`,
    'adm-ql01': `ssh quentin@10.10.99.1\n${PW.q}\nshow privilege\nexit\nssh quentin@10.10.20.49 sudo systemctl stop tac_plus\nssh secours@10.10.99.1\n${PW.s}\nshow privilege\nexit\nssh quentin@10.10.20.49 sudo systemctl start tac_plus`, 'srv-tac01': 'systemctl status tac_plus\ntail /var/log/tac_plus/authentication.log' } },

// ================================================================ 4. dépanner AAA
{ id: 'encaaa-4', n: 4, title: 'Trois refus, trois causes', level: 'Intermédiaire', mins: 45, view: 'aaa', firstWindow: 'topo',
  routers: { 'sw-coeur01': {}, 'rt-siege01': {}, 'rt-stade01': {}, 'adm-ql01': {}, 'srv-tac01': {} },
  pos: { 'adm-ql01': [80, 70], V99: [215, 70], 'srv-tac01': [80, 250], V20: [215, 250], 'sw-coeur01': [345, 155], 'rt-siege01': [510, 155], 'rt-stade01': [680, 155] }, seg: { V99: 'VLAN 99', V20: 'VLAN 20' },
  net: { devs: ['sw-coeur01', 'rt-siege01', 'rt-stade01'], hosts: { 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1' }, 'srv-tac01': SRVT('10.10.20.49/24', '10.10.20.1', { '10.10.255.1': KEY, '10.10.255.11': KEY, '10.10.255.21': KEY }) },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'sw-coeur01:Vl99'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'sw-coeur01:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }, { id: 'W', ends: ['rt-siege01:Gi0/0/0', 'rt-stade01:Gi0/0/0'] }],
    cfg: { 'sw-coeur01': `hostname sw-coeur01
${SSHOK}username secours privilege 15 algorithm-type scrypt secret ${PW.s}
interface Loopback0
 ip address 10.10.255.1 ${M32}
interface Vlan99
 ip address 10.10.99.1 ${M24}
interface Vlan20
 ip address 10.10.20.1 ${M24}
interface TenGigabitEthernet1/1/1
 no switchport
 ip address 10.10.254.1 ${M30}
ip route 0.0.0.0 0.0.0.0 10.10.254.2
aaa new-model
tacacs server TAC01
 address ipv4 10.10.20.49
 key T4c-aurora!
aaa group server tacacs+ ADMIN-TAC
 server name TAC01
ip tacacs source-interface Loopback0
aaa authentication login default group ADMIN-TAC local
aaa authentication login CONSOLE local
aaa authorization exec default group ADMIN-TAC local
line console 0
 login authentication CONSOLE
line vty 0 15
 transport input ssh`,
      'rt-siege01': `hostname rt-siege01
${SSHOK}username secours privilege 15 algorithm-type scrypt secret ${PW.s}
interface Loopback0
 ip address 10.10.255.11 ${M32}
${itf('GigabitEthernet0/0/1', 'Vers sw-coeur01', '10.10.254.2', M30)}${itf('GigabitEthernet0/0/0', 'Vers le stade', '10.10.253.1', M30)}ip route 10.10.0.0 255.255.0.0 10.10.254.1
ip route 10.10.255.21 ${M32} 10.10.253.2
aaa new-model
tacacs server TAC01
 address ipv4 10.10.20.49
 key ${KEY}
aaa group server tacacs+ ADMIN-TAC
 server name TAC01
aaa authentication login default group ADMIN-TAC local
aaa authentication login CONSOLE local
aaa authorization exec default group ADMIN-TAC local
line console 0
 login authentication CONSOLE
line vty 0 15
 transport input ssh`,
      'rt-stade01': `hostname rt-stade01
${SSHOK}username secours privilege 15 algorithm-type scrypt secret ${PW.s}
interface Loopback0
 ip address 10.10.255.21 ${M32}
${itf('GigabitEthernet0/0/0', 'Vers le siege', '10.10.253.2', M30)}ip route 0.0.0.0 0.0.0.0 10.10.253.1
ip access-list extended SIEGE-IN
 permit icmp any any
 permit tcp 10.10.99.0 0.0.0.255 any eq 22
 deny ip any any log
interface GigabitEthernet0/0/0
 ip access-group SIEGE-IN in
aaa new-model
tacacs server TAC01
 address ipv4 10.10.20.49
 key ${KEY}
aaa group server tacacs+ ADMIN-TAC
 server name TAC01
ip tacacs source-interface Loopback0
aaa authentication login default group ADMIN-TAC
aaa authentication login CONSOLE local
line console 0
 login authentication CONSOLE
line vty 0 15
 transport input ssh` } },
  brief: `<p>Ondalis a généralisé TACACS+ vendredi. Lundi, <b>quentin est refusé partout</b>, avec le bon secret (<code>${PW.q}</code>). Les consoles sont ouvertes. Chaque équipement a sa propre panne ; <b>rt-stade01 en cumule plusieurs</b>.</p>
<ul><li>Sur les trois : quentin entre en SSH depuis adm-ql01 et arrive au <b>niveau 15</b>.</li><li>Sur les trois : si srv-tac01 s'arrête, <b>secours</b> (<code>${PW.s}</code>) entre au niveau 15.</li><li>Ne retire aucun filtre, ne touche pas au serveur : il attend chaque équipement sous l'adresse de sa <b>Loopback0</b>, avec la clé <code>${KEY}</code>.</li></ul>
<p>Adresses : sw-coeur01 <code>10.10.255.1</code>, rt-siege01 <code>10.10.255.11</code>, rt-stade01 <code>10.10.255.21</code>. Méthode : <code>test aaa group</code> dit PASS, FAIL ou silence, <code>debug tacacs</code> dit pourquoi, le journal du serveur donne l'autre moitié de l'histoire.</p>`,
  objectives: [
    ...[['sw-coeur01', 'niveau 15, par TACACS+'], ['rt-siege01', 'niveau 15, par TACACS+'], ['rt-stade01', 'niveau 15, par TACACS+']].map(([n, t]) => ({ t: `${n} : quentin entre au ${t}`, c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', n, 'quentin', PW.q); return okPriv(r, 15) && r.by.m === 'group'; }) })),
    { t: 'Serveur arrêté : secours entre au niveau 15 sur les trois équipements', c: safe((L, A) => A.what(L, down('srv-tac01'), M => ['sw-coeur01', 'rt-siege01', 'rt-stade01'].every(n => okPriv(A.ssh(M, 'adm-ql01', n, 'secours', PW.s), 15)))) },
    { t: 'rt-siege01 se présente au serveur sous 10.10.255.11', c: safe((L, A) => L.D['rt-siege01'].tacSrc === 'Lo0' && A.ssh(L, 'adm-ql01', 'rt-siege01', 'quentin', PW.q).ok) },
    { t: 'rt-stade01 : SIEGE-IN filtre toujours (ni Telnet, ni SSH depuis les serveurs)', c: safe((L, A) => L.D['rt-stade01'].ifs['Gi0/0/0'].agIn === 'SIEGE-IN' && A.acl(L, 'rt-stade01', 'SIEGE-IN', { s: '10.10.20.77', d: '10.10.255.21', dp: 22 }) === false && A.acl(L, 'rt-stade01', 'SIEGE-IN', { s: '10.10.20.77', sp: 49, d: '10.10.255.21', dp: 23 }) === false && A.ssh(L, 'adm-ql01', 'rt-stade01', 'quentin', PW.q).ok) },
    { t: 'Un essai validé sur chaque équipement (test aaa ou session), configurations enregistrées', c: safe((L, A) => ['sw-coeur01', 'rt-siege01', 'rt-stade01'].every(n => A.saved(L, n) && (A.ev(L, 'testaaa', e => e.d === n && e.r === 'PASS') || A.ev(L, 'login', e => e.d === n && e.user === 'quentin' && e.ok)))) } ],
  hints: ['Sur chaque équipement : <code>debug tacacs</code>, puis <code>test aaa group ADMIN-TAC quentin … legacy</code>. « check keys », « socket closed » et « timed out » sont trois pannes différentes.',
    'sw-coeur01 : compare la clé lettre par lettre (majuscules comprises). rt-siege01 : le journal de srv-tac01 parle d\'un client inconnu. Quelle adresse source a pris le routeur ?',
    'rt-stade01, réseau : la demande part vers le port 49, la réponse revient <b>depuis</b> le port 49. <code>show access-lists SIEGE-IN</code> compte les refus. Ajoute, avant le <code>deny</code>, <code>permit tcp host 10.10.20.49 eq tacacs host 10.10.255.21 established</code>.',
    'rt-stade01, AAA : la liste <code>default</code> n\'a pas de secours, et sans <code>aaa authorization exec default …</code> tout le monde arrive au niveau 1.'],
  solOrder: ['sw-coeur01', 'rt-siege01', 'rt-stade01', 'srv-tac01', 'adm-ql01'],
  solution: { 'sw-coeur01': `enable\ndebug tacacs\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nundebug all\nconfigure terminal\ntacacs server TAC01\nkey ${KEY}\nend\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nwrite memory`,
    'rt-siege01': `enable\ndebug tacacs\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nundebug all\nconfigure terminal\nip tacacs source-interface Loopback0\nend\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nwrite memory`,
    'rt-stade01': `enable\nshow access-lists SIEGE-IN\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nshow access-lists SIEGE-IN\nconfigure terminal\nip access-list extended SIEGE-IN\n25 permit tcp host 10.10.20.49 eq tacacs host 10.10.255.21 established\nexit\naaa authentication login default group ADMIN-TAC local\naaa authorization exec default group ADMIN-TAC local\nend\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nshow aaa method-lists all\nwrite memory`,
    'srv-tac01': 'tail /var/log/tac_plus/authentication.log', 'adm-ql01': `ssh quentin@10.10.255.21\n${PW.q}\nshow privilege\nexit` } },

// ================================================================ 5. autorisation des commandes, RADIUS
{ id: 'encaaa-5', n: 5, title: 'Regarder sans toucher', level: 'Avancé', mins: 45, view: 'aaa', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'rt-stade01': {}, 'adm-ql01': {}, 'pc-hugo': {}, 'srv-tac01': {} },
  pos: { 'adm-ql01': [90, 60], 'pc-hugo': [90, 155], V99: [250, 105], 'srv-tac01': [90, 255], 'SRV-NPS01': [240, 285], V20: [390, 255], 'rt-siege01': [470, 105], 'rt-stade01': [670, 105] }, seg: { V99: 'VLAN 99', V20: 'VLAN 20' },
  net: { devs: ['rt-siege01', 'rt-stade01'], hosts: { 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1' }, 'pc-hugo': { ip: '10.10.99.42/24', gw: '10.10.99.1' }, 'srv-tac01': SRVT('10.10.20.49/24', '10.10.20.1', { '10.10.255.11': KEY }), 'SRV-NPS01': { ip: '10.10.20.21/24', gw: '10.10.20.1', svc: ['udp/1812', 'udp/1813'], rad: { clients: { '10.10.255.21': 'N4s-Stade-27' }, users: { quentin: { pw: PW.q, priv: 15 }, hugo: { pw: PW.h, priv: 1 } } } } },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'pc-hugo', 'rt-siege01:Gi0/0/1'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'SRV-NPS01', 'rt-siege01:Gi0/0/2'] }, { id: 'W', ends: ['rt-siege01:Gi0/0/0', 'rt-stade01:Gi0/0/0'] }],
    cfg: { 'rt-siege01': `hostname rt-siege01
${SSHOK}username secours privilege 15 algorithm-type scrypt secret ${PW.s}
interface Loopback0
 ip address 10.10.255.11 ${M32}
${itf('GigabitEthernet0/0/0', 'Vers le stade', '10.10.253.1', M30)}${itf('GigabitEthernet0/0/1', 'Administration', '10.10.99.1', M24)}${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1', M24)}ip route 10.10.255.21 ${M32} 10.10.253.2
aaa new-model
tacacs server TAC01
 address ipv4 10.10.20.49
 key ${KEY}
aaa group server tacacs+ ADMIN-TAC
 server name TAC01
ip tacacs source-interface Loopback0
aaa authentication login default group ADMIN-TAC local
aaa authentication login CONSOLE local
aaa authorization exec default group ADMIN-TAC local
line console 0
 login authentication CONSOLE
line vty 0 15
 transport input ssh`,
      'rt-stade01': `hostname rt-stade01
${SSHOK}username secours privilege 15 algorithm-type scrypt secret ${PW.s}
interface Loopback0
 ip address 10.10.255.21 ${M32}
${itf('GigabitEthernet0/0/0', 'Vers le siege', '10.10.253.2', M30)}ip route 0.0.0.0 0.0.0.0 10.10.253.1
line console 0
 login local
line vty 0 15
 login local
 transport input ssh` } },
  brief: `<p>Hugo dépanne la nuit. Il doit tout <b>voir</b> sur rt-siege01, sans rien modifier. Le serveur TACACS+ connaît déjà son profil (<code>cat /etc/tac_plus/tac_plus.cfg</code> sur srv-tac01) ; le routeur, lui, ne demande jamais l'avis du serveur pour les commandes.</p>
<ul><li><b>rt-siege01</b> : autorisation par TACACS+ de chaque commande de niveau 15, <b>commandes de configuration comprises</b>, avec les comptes locaux en secours. Comptabilité des sessions (<code>exec</code>) et des commandes de niveau 15 vers <code>ADMIN-TAC</code>.</li>
<li><b>rt-stade01</b> : équipement géré par <b>RADIUS</b>. Serveur <code>NPS01</code>, <code>10.10.20.21</code>, ports 1812 et 1813, clé <code>N4s-Stade-27</code>, groupe <code>STADE-RAD</code>, source Loopback0. Connexion et niveau de privilège par RADIUS, comptes locaux en secours. Console : liste <code>CONSOLE</code>, locale.</li>
<li>Teste avec Hugo (<code>${PW.h}</code>) : un <code>show running-config</code>, puis <code>configure terminal</code>. Lis ensuite la comptabilité sur srv-tac01.</li></ul><p>quentin : <code>${PW.q}</code>. secours : <code>${PW.s}</code>. rt-stade01 répond sur <code>10.10.255.21</code>.</p>`,
  objectives: [
    { t: 'rt-siege01 : Hugo affiche la configuration, mais ne peut pas entrer en configuration', c: safe((L, A) => { const r = A.ssh(L, 'pc-hugo', 'rt-siege01', 'hugo', PW.h); return r.ok && r.cmd('show running-config') && !r.cmd('configure terminal') && !r.cmd('reload'); }) },
    { t: 'rt-siege01 : les commandes de configuration sont contrôlées aussi ; quentin les a toutes', c: safe((L, A) => { const h = A.ssh(L, 'pc-hugo', 'rt-siege01', 'hugo', PW.h), q = A.ssh(L, 'adm-ql01', 'rt-siege01', 'quentin', PW.q); return !h.cmd('no router ospf 1', 15, true) && q.cmd('configure terminal') && q.cmd('interface Loopback7', 15, true); }) },
    { t: 'rt-siege01 : serveur arrêté, secours garde toutes ses commandes', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'rt-siege01', 'secours', PW.s, { mut: down('srv-tac01') }); return !!L.D['rt-siege01'].aaa.cmds[15] && r.cmd('configure terminal') && r.cmd('hostname x', 15, true) && A.what(L, down('srv-tac01'), M => okPriv(A.ssh(M, 'adm-ql01', 'rt-siege01', 'secours', PW.s), 15)); }) },
    { t: 'rt-siege01 : sessions et commandes de niveau 15 comptabilisées sur ADMIN-TAC', c: safe(L => { const a = L.D['rt-siege01'].aaa.acct; return ['exec', 'commands 15'].every(k => a[k].ms.some(m => ['ADMIN-TAC', 'tacacs+'].includes(m.g))); }) },
    { t: 'rt-stade01 : quentin entre par RADIUS au niveau 15, Hugo au niveau 1', c: safe((L, A) => { const q = A.ssh(L, 'adm-ql01', 'rt-stade01', 'quentin', PW.q), h = A.ssh(L, 'pc-hugo', 'rt-stade01', 'hugo', PW.h); return okPriv(q, 15) && q.by.g === 'STADE-RAD' && okPriv(h, 1); }) },
    { t: 'rt-stade01 : SRV-NPS01 arrêté, secours entre au niveau 15 ; console locale', c: safe((L, A) => A.what(L, down('SRV-NPS01'), M => okPriv(A.ssh(M, 'adm-ql01', 'rt-stade01', 'secours', PW.s), 15)) && L.D['rt-stade01'].con.ll === 'CONSOLE' && A.con(L, 'rt-stade01', 'secours', PW.s).by.m === 'local') },
    { t: 'Preuves : refus vécu par Hugo, comptabilité lue sur srv-tac01, configurations enregistrées', c: safe((L, A) => A.ev(L, 'denied', e => e.user === 'hugo' && /^configure/.test(e.cmd)) && A.ev(L, 'acctlog') && A.saved(L, 'rt-siege01', 'rt-stade01')) } ],
  hints: ['Autorisation par commande : <code>aaa authorization commands 15 default group ADMIN-TAC local</code>. Garde ta console ouverte : elle n\'est pas soumise à l\'autorisation tant que <code>aaa authorization console</code> n\'existe pas.',
    'Pour les commandes tapées en mode configuration : <code>aaa authorization config-commands</code>. Comptabilité : <code>aaa accounting exec default start-stop group ADMIN-TAC</code>, puis <code>aaa accounting commands 15 default start-stop group ADMIN-TAC</code>.',
    'RADIUS suit le même plan : <code>radius server NPS01</code>, <code>address ipv4 10.10.20.21 auth-port 1812 acct-port 1813</code>, <code>key …</code>, <code>aaa group server radius STADE-RAD</code>, <code>ip radius source-interface Loopback0</code>. N\'oublie pas <code>aaa new-model</code>.',
    'Le niveau de Hugo sur rt-stade01 vient de l\'attribut <code>shell:priv-lvl</code> : il faut <code>aaa authorization exec default group STADE-RAD local</code>.'],
  solOrder: ['rt-siege01', 'rt-stade01', 'pc-hugo', 'adm-ql01', 'srv-tac01'],
  solution: { 'rt-siege01': 'enable\nshow aaa method-lists all\nconfigure terminal\naaa authorization commands 15 default group ADMIN-TAC local\naaa authorization config-commands\naaa accounting exec default start-stop group ADMIN-TAC\naaa accounting commands 15 default start-stop group ADMIN-TAC\nend\nshow running-config | include aaa\nwrite memory',
    'rt-stade01': `enable\nconfigure terminal\naaa new-model\nradius server NPS01\naddress ipv4 10.10.20.21 auth-port 1812 acct-port 1813\nkey N4s-Stade-27\nexit\naaa group server radius STADE-RAD\nserver name NPS01\nexit\nip radius source-interface Loopback0\naaa authentication login default group STADE-RAD local\naaa authentication login CONSOLE local\naaa authorization exec default group STADE-RAD local\nline console 0\nlogin authentication CONSOLE\nend\ntest aaa group STADE-RAD quentin ${PW.q} new-code\nshow aaa servers\nwrite memory`,
    'pc-hugo': `ssh hugo@10.10.99.1\n${PW.h}\nshow running-config | include aaa\nconfigure terminal\nexit\nssh hugo@10.10.255.21\n${PW.h}\nshow privilege\nexit`, 'adm-ql01': `ssh quentin@10.10.255.21\n${PW.q}\nshow privilege\nexit`, 'srv-tac01': 'tail /var/log/tac_plus/accounting.log' } },

// ================================================================ 6. écrire des listes étendues à partir d'une matrice
{ id: 'encaaa-6', n: 6, title: 'La matrice du stade', level: 'Intermédiaire', mins: 45, view: 'acl', firstWindow: 'topo',
  routers: { 'rt-stade01': {}, 'pc-thomas': {}, 'pc-compta01': {}, 'pc-ondalis': {} },
  pos: { 'pc-thomas': [80, 60], 'pc-compta01': [80, 150], GUI: [230, 105], 'pc-ondalis': [80, 260], PRE: [230, 260], 'rt-stade01': [400, 165], SRV: [560, 165], 'web01': [690, 50], 'srv-fichiers': [690, 125], 'srv-compta': [690, 205], mon01: [690, 285], SIE: [540, 285] }, seg: { GUI: 'Guichets', PRE: 'Prestataires', SRV: 'Serveurs', SIE: 'Siège' },
  net: { devs: ['rt-stade01'], hosts: { 'pc-thomas': { ip: '10.40.10.35/24', gw: '10.40.10.1' }, 'pc-compta01': { ip: '10.40.10.36/24', gw: '10.40.10.1' }, 'pc-ondalis': { ip: '10.40.30.15/24', gw: '10.40.30.1' }, web01: { ip: '10.40.20.80/24', gw: '10.40.20.1', svc: ['tcp/443', 'tcp/80', 'tcp/22'] }, 'srv-fichiers': { ip: '10.40.20.30/24', gw: '10.40.20.1', svc: ['tcp/445', 'tcp/3389'] }, 'srv-compta': { ip: '10.40.20.40/24', gw: '10.40.20.1', svc: ['tcp/443', 'tcp/1433'] }, mon01: { ip: '10.10.20.30/24', gw: '10.10.20.2', svc: ['tcp/443'] } },
    segs: [{ id: 'GUI', kind: 'lan', ends: ['pc-thomas', 'pc-compta01', 'rt-stade01:Gi0/0/1'] }, { id: 'PRE', kind: 'lan', ends: ['pc-ondalis', 'rt-stade01:Gi0/0/2'] }, { id: 'SRV', kind: 'lan', ends: ['web01', 'srv-fichiers', 'srv-compta', 'rt-stade01:Gi0/0/3'] }, { id: 'SIE', kind: 'lan', ends: ['mon01', 'rt-stade01:Gi0/0/0'] }],
    cfg: { 'rt-stade01': `hostname rt-stade01
${SSHOK}username quentin privilege 15 algorithm-type scrypt secret ${PW.q}
access-list 101 deny tcp any any eq 443
access-list 101 permit ip any any
${itf('GigabitEthernet0/0/0', 'Vers le siege', '10.10.20.2', M24)}${itf('GigabitEthernet0/0/1', 'Guichets', '10.40.10.1', M24)}${itf('GigabitEthernet0/0/2', 'Prestataires', '10.40.30.1', M24)}${itf('GigabitEthernet0/0/3', 'Serveurs', '10.40.20.1', M24)} ip access-group 101 out
line vty 0 15
 login local
 transport input ssh` } },
  brief: `<p>rt-stade01 relie quatre réseaux, presque sans filtre. Léa a fait valider cette matrice :</p>
<ul><li><b>Guichets</b> <code>10.40.10.0/24</code> → web01 <code>10.40.20.80</code> : HTTPS. → srv-fichiers <code>10.40.20.30</code> : SMB (TCP 445).</li><li><b>pc-compta01</b> <code>10.40.10.36</code> <b>seul</b> → srv-compta <code>10.40.20.40</code> : HTTPS.</li><li>Guichets → serveurs <code>10.40.20.0/24</code> : ping autorisé, <b>tout le reste refusé et journalisé</b>. Guichets → ailleurs (siège) : autorisé.</li>
<li><b>Prestataires</b> <code>10.40.30.0/24</code> → web01 : SSH, du <b>lundi au vendredi, 8 h à 18 h</b> (plage <code>HEURES-OUVREES</code>). Rien d'autre, nulle part, pas même le routeur.</li></ul>
<p>Deux listes étendues nommées, <code>GUICHETS-IN</code> et <code>PRESTA-IN</code>, <b>au plus près de la source</b>. Une vieille liste numérotée 101 traîne sur Gi0/0/3 et casse HTTPS : retire-la proprement, sur l'interface puis en configuration. Teste depuis les trois postes (<code>nmap -p 22,443,445 …</code>), puis enregistre.</p>`,
  objectives: [
    { t: 'La liste 101 a disparu, de l\'interface et de la configuration', c: safe(L => { const d = L.D['rt-stade01']; return !d.acl['101'] && !d.ifs['Gi0/0/3'].agOut; }) },
    { t: 'Guichets : HTTPS vers web01 et SMB vers srv-fichiers', c: safe((L, A) => L.D['rt-stade01'].ifs['Gi0/0/1'].agIn === 'GUICHETS-IN' && A.flow(L, 'pc-thomas', '10.40.20.80', 'tcp', 443).ok && A.flow(L, 'pc-thomas', '10.40.20.30', 'tcp', 445).ok) },
    { t: 'srv-compta en HTTPS : pc-compta01 oui, pc-thomas non, base de données fermée à tous', c: safe((L, A) => A.flow(L, 'pc-compta01', '10.40.20.40', 'tcp', 443).ok && !A.flow(L, 'pc-thomas', '10.40.20.40', 'tcp', 443).ok && !A.flow(L, 'pc-compta01', '10.40.20.40', 'tcp', 1433).ok) },
    { t: 'Guichets vers serveurs : ping permis, autres ports refusés et journalisés', c: safe((L, A) => { const a = L.D['rt-stade01'].acl['GUICHETS-IN'], e = X.aceFor(L, L.D['rt-stade01'], 'GUICHETS-IN', { pr: 'tcp', s: A.ip2n('10.40.10.35'), d: A.ip2n('10.40.20.80'), sp: 50000, dp: 22 }); return a && A.flow(L, 'pc-thomas', '10.40.20.30').ok && e && e.act === 'deny' && e.log && !A.flow(L, 'pc-thomas', '10.40.20.30', 'tcp', 3389).ok; }) },
    { t: 'Guichets vers le siège : toujours ouvert', c: safe((L, A) => L.D['rt-stade01'].ifs['Gi0/0/1'].agIn && A.flow(L, 'pc-thomas', '10.10.20.30', 'tcp', 443).ok) },
    { t: 'Prestataires : SSH vers web01 à 9 h 30, refusé à 21 h et le dimanche', c: safe((L, A) => { const at = h => M => { M.D['rt-stade01'].clk = h * 3600000; }, t = h => A.what(L, at(h), M => A.flow(M, 'pc-ondalis', '10.40.20.80', 'tcp', 22).ok); return L.D['rt-stade01'].ifs['Gi0/0/2'].agIn === 'PRESTA-IN' && t(0) && !t(12) && !t(144); }) },
    { t: 'Prestataires : ni autre port, ni autre réseau, ni routeur', c: safe((L, A) => A.flow(L, 'pc-ondalis', '10.40.20.80', 'tcp', 22).ok && !A.flow(L, 'pc-ondalis', '10.40.20.80', 'tcp', 443).ok && !A.flow(L, 'pc-ondalis', '10.10.20.30', 'tcp', 443).ok && !A.flow(L, 'pc-ondalis', '10.40.30.1', 'tcp', 22).ok && !A.flow(L, 'pc-ondalis', '10.40.10.35').ok) },
    { t: 'Preuves : un essai permis et un essai refusé depuis les guichets, configuration enregistrée', c: safe((L, A) => A.ev(L, 'tcp', e => e.d === 'pc-thomas' && e.ok) && A.ev(L, 'tcp', e => e.d === 'pc-thomas' && e.why === 'acl') && A.saved(L, 'rt-stade01')) } ],
  hints: ['Du plus précis au plus général : d\'abord les <code>permit</code> précis, puis <code>deny ip 10.40.10.0 0.0.0.255 10.40.20.0 0.0.0.255 log</code>, enfin <code>permit ip 10.40.10.0 0.0.0.255 any</code>.',
    'Un hôte : <code>host 10.40.20.80</code>. Un port de destination : <code>eq 443</code>, en fin de ligne. Le ping : <code>permit icmp 10.40.10.0 0.0.0.255 10.40.20.0 0.0.0.255 echo</code>.',
    'Plage horaire : <code>time-range HEURES-OUVREES</code>, <code>periodic weekdays 8:00 to 18:00</code>. Puis <code>permit tcp 10.40.30.0 0.0.0.255 host 10.40.20.80 eq 22 time-range HEURES-OUVREES</code>.',
    '« Au plus près de la source » : <code>in</code> sur Gi0/0/1 et sur Gi0/0/2. Retrait : <code>no ip access-group 101 out</code> sur Gi0/0/3, puis <code>no access-list 101</code>.'],
  solOrder: ['rt-stade01', 'pc-thomas', 'pc-compta01', 'pc-ondalis'],
  solution: { 'rt-stade01': `enable\nshow access-lists\nshow ip interface GigabitEthernet0/0/3 | include access list\nconfigure terminal\ninterface GigabitEthernet0/0/3\nno ip access-group 101 out\nexit\nno access-list 101\nip access-list extended GUICHETS-IN\npermit tcp 10.40.10.0 0.0.0.255 host 10.40.20.80 eq 443\npermit tcp 10.40.10.0 0.0.0.255 host 10.40.20.30 eq 445\npermit tcp host 10.40.10.36 host 10.40.20.40 eq 443\npermit icmp 10.40.10.0 0.0.0.255 10.40.20.0 0.0.0.255 echo\ndeny ip 10.40.10.0 0.0.0.255 10.40.20.0 0.0.0.255 log\npermit ip 10.40.10.0 0.0.0.255 any\nexit\ntime-range HEURES-OUVREES\nperiodic weekdays 8:00 to 18:00\nexit\nip access-list extended PRESTA-IN\npermit tcp 10.40.30.0 0.0.0.255 host 10.40.20.80 eq 22 time-range HEURES-OUVREES\ndeny ip any any log\nexit\ninterface GigabitEthernet0/0/1\nip access-group GUICHETS-IN in\ninterface GigabitEthernet0/0/2\nip access-group PRESTA-IN in\nend\nshow time-range\nwrite memory`,
    'pc-thomas': 'nmap -p 22,443 10.40.20.80\nnmap -p 445,3389 10.40.20.30\ncurl -I https://10.40.20.40/\nping -c 2 10.40.20.30', 'pc-compta01': 'curl -I https://10.40.20.40/', 'pc-ondalis': 'nmap -p 22,443 10.40.20.80\nping -c 2 10.10.20.30' } },

// ================================================================ 7. CoPP
{ id: 'encaaa-7', n: 7, title: 'Le cerveau sous l\'averse', level: 'Avancé', mins: 45, view: 'cpu', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'adm-ql01': {} },
  pos: { 'adm-ql01': [80, 60], V99: [215, 60], 'srv-tac01': [80, 155], mon01: [80, 255], V20: [215, 205], 'sw-coeur01': [350, 140], 'rt-siege01': [530, 140], INET: [660, 140], 'pc-inconnu': [680, 255] }, seg: { V99: 'VLAN 99', V20: 'VLAN 20', INET: 'Internet' },
  net: { devs: ['rt-siege01', 'sw-coeur01'], hosts: { 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1' }, 'srv-tac01': SRVT('10.10.20.49/24', '10.10.20.1', { '10.10.255.11': KEY }), mon01: { ip: '10.10.20.30/24', gw: '10.10.20.1' }, 'pc-inconnu': { ip: '198.51.100.66/24', gw: '198.51.100.1' } },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'sw-coeur01:Vl99'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'mon01', 'sw-coeur01:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }, { id: 'INET', kind: 'lan', ends: ['pc-inconnu', 'rt-siege01:Gi0/0/0'] }],
    ospf: [['rt-siege01:Gi0/0/1', 'sw-coeur01:Te1/1/1']], oroutes: { 'rt-siege01': [['10.10.99.0/24', '10.10.254.1', 'Gi0/0/1'], ['10.10.20.0/24', '10.10.254.1', 'Gi0/0/1'], ['10.10.255.1/32', '10.10.254.1', 'Gi0/0/1']], 'sw-coeur01': [['10.10.255.11/32', '10.10.254.2', 'Te1/1/1'], ['0.0.0.0/0', '10.10.254.2', 'Te1/1/1']] },
    extra: { 'rt-siege01': 'router ospf 1\n router-id 10.10.255.11\n network 10.10.0.0 0.0.255.255 area 0', 'sw-coeur01': 'router ospf 1\n router-id 10.10.255.1\n network 10.10.0.0 0.0.255.255 area 0' },
    traffic: [{ n: 'inondation ICMP', d: 'rt-siege01', i: 'Gi0/0/0', pr: 'icmp', s: '198.51.100.66', dst: '198.51.100.1', pps: 14000, sz: 1000 }, { n: 'balayage TCP', d: 'rt-siege01', i: 'Gi0/0/0', pr: 'tcp', s: '198.51.100.66', dst: '198.51.100.1', sp: 40000, dp: 22, pps: 5000, sz: 60 },
      { n: 'ssh', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.11', sp: 51000, dp: 22, pps: 30, sz: 120 }, { n: 'snmp', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'udp', s: '10.10.20.30', dst: '10.10.255.11', sp: 40100, dp: 161, pps: 20, sz: 150 }, { n: 'tacacs', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.20.49', dst: '10.10.255.11', sp: 49, dp: 52000, ack: true, pps: 2, sz: 120 }, { n: 'ospf', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'ospf', s: '10.10.254.1', dst: '224.0.0.5', dscp: 48, pps: 2, sz: 120 }],
    cfg: { 'rt-siege01': `hostname rt-siege01
${SSHOK}username secours privilege 15 algorithm-type scrypt secret ${PW.s}
interface Loopback0
 ip address 10.10.255.11 ${M32}
${itf('GigabitEthernet0/0/0', 'Internet', '198.51.100.1', M24)}${itf('GigabitEthernet0/0/1', 'Vers sw-coeur01', '10.10.254.2', M30)}aaa new-model
tacacs server TAC01
 address ipv4 10.10.20.49
 key ${KEY}
aaa group server tacacs+ ADMIN-TAC
 server name TAC01
ip tacacs source-interface Loopback0
aaa authentication login default group ADMIN-TAC local
aaa authentication login CONSOLE local
aaa authorization exec default group ADMIN-TAC local
line console 0
 login authentication CONSOLE
line vty 0 15
 transport input ssh`, 'sw-coeur01': `hostname sw-coeur01
interface Loopback0
 ip address 10.10.255.1 ${M32}
interface Vlan99
 ip address 10.10.99.1 ${M24}
interface Vlan20
 ip address 10.10.20.1 ${M24}
interface TenGigabitEthernet1/1/1
 no switchport
 ip address 10.10.254.1 ${M30}` } },
  brief: `<p>Depuis 9 h, une machine d'Internet (<code>198.51.100.66</code>) arrose rt-siege01 : ICMP en masse et balayage de ports. Le processeur dépasse 80 %. Aucune interface n'est pleine : c'est le <b>plan de contrôle</b> qui souffre.</p>
<ul><li>Trois listes étendues, <b>sans <code>deny</code></b>, qui servent à reconnaître le trafic :<br><code>CP-ROUTAGE</code> : OSPF. <code>CP-ADMIN</code> : SSH depuis <code>10.10.99.0/24</code>, SNMP depuis mon01 <code>10.10.20.30</code>, réponses de srv-tac01 <code>10.10.20.49</code> (port <b>source</b> 49). <code>CP-ICMP</code> : tout ICMP.</li>
<li>Une class-map par liste : <code>CM-ROUTAGE</code>, <code>CM-ADMIN</code>, <code>CM-ICMP</code>.</li>
<li>Policy-map <code>COPP-AURORA</code> : routage 512 kbit/s, <b>sans jamais jeter</b> ; administration 512 kbit/s ; ICMP 64 kbit/s ; tout le reste (<code>class-default</code>) 128 kbit/s. L'excédent est jeté, sauf pour le routage.</li>
<li>Applique-la en entrée du plan de contrôle, vérifie les compteurs, le voisin OSPF et une session SSH depuis adm-ql01 (<code>quentin@10.10.255.11</code>, secret <code>${PW.q}</code>). Enregistre.</li></ul>`,
  objectives: [
    { t: 'COPP-AURORA est appliquée en entrée du plan de contrôle', c: safe(L => L.D['rt-siege01'].cp === 'COPP-AURORA') },
    { t: 'OSPF a sa classe, ne perd rien, et le voisin sw-coeur01 est FULL', c: safe((L, A) => { const f = A.fl(L, 'rt-siege01', 'ospf'), c = X.classesOf(L.D['rt-siege01'].pm['COPP-AURORA']).find(z => z.n === f.cls); return f.cls === 'CM-ROUTAGE' && f.loss === 0 && c.act && c.act.ea === 'transmit' && A.nb(L, 'rt-siege01') === 1; }) },
    { t: 'SSH, SNMP et TACACS+ sont dans CM-ADMIN et ne perdent rien', c: safe((L, A) => ['ssh', 'snmp', 'tacacs'].every(n => { const f = A.fl(L, 'rt-siege01', n); return f.cls === 'CM-ADMIN' && f.loss === 0; })) },
    { t: 'ICMP limité à 64 kbit/s : plus de 95 % de l\'inondation est jetée', c: safe((L, A) => { const f = A.fl(L, 'rt-siege01', 'inondation ICMP'); return f.cls === 'CM-ICMP' && f.loss > 0.95 && f.loss < 1; }) },
    { t: 'Le balayage TCP tombe dans class-default, limité à 128 kbit/s', c: safe((L, A) => { const f = A.fl(L, 'rt-siege01', 'balayage TCP'); return f.cls === 'class-default' && f.loss > 0.9 && f.loss < 1; }) },
    { t: 'Le processeur est redescendu sous 25 %', c: safe((L, A) => A.cpu(L, 'rt-siege01') < 25) },
    { t: 'Preuves : compteurs lus, session SSH de quentin par TACACS+ sous l\'attaque, configuration enregistrée', c: safe((L, A) => A.ev(L, 'show', e => e.w === 'cp') && L.D['rt-siege01'].cp && A.ssh(L, 'adm-ql01', 'rt-siege01', 'quentin', PW.q).by.m === 'group' && A.ev(L, 'login', e => e.user === 'quentin' && e.ok && e.by === 'group') && A.saved(L, 'rt-siege01')) } ],
  hints: ['Mesure d\'abord : <code>show processes cpu sorted</code>. Puis construis dans l\'ordre : listes, class-maps, policy-map, et l\'application en dernier.',
    'Dans ces listes, <code>permit</code> veut dire « ce trafic appartient à la classe ». Les réponses TACACS+ : <code>permit tcp host 10.10.20.49 eq tacacs any</code>. SNMP : <code>permit udp host 10.10.20.30 any eq snmp</code>.',
    '<code>class-map match-all CM-ICMP</code>, <code>match access-group name CP-ICMP</code>. Dans la policy-map : <code>class CM-ICMP</code>, <code>police 64000 conform-action transmit exceed-action drop</code>.',
    'Routage : <code>police 512000 conform-action transmit exceed-action transmit</code>, on mesure sans jeter. Application : <code>control-plane</code>, puis <code>service-policy input COPP-AURORA</code>.'],
  solOrder: ['rt-siege01', 'adm-ql01'],
  solution: { 'rt-siege01': 'enable\nshow processes cpu sorted\nconfigure terminal\nip access-list extended CP-ROUTAGE\npermit ospf any any\nip access-list extended CP-ADMIN\npermit tcp 10.10.99.0 0.0.0.255 any eq 22\npermit udp host 10.10.20.30 any eq snmp\npermit tcp host 10.10.20.49 eq tacacs any\nip access-list extended CP-ICMP\npermit icmp any any\nclass-map match-all CM-ROUTAGE\nmatch access-group name CP-ROUTAGE\nclass-map match-all CM-ADMIN\nmatch access-group name CP-ADMIN\nclass-map match-all CM-ICMP\nmatch access-group name CP-ICMP\npolicy-map COPP-AURORA\nclass CM-ROUTAGE\npolice 512000 conform-action transmit exceed-action transmit\nclass CM-ADMIN\npolice 512000 conform-action transmit exceed-action drop\nclass CM-ICMP\npolice 64000 conform-action transmit exceed-action drop\nclass class-default\npolice 128000 conform-action transmit exceed-action drop\ncontrol-plane\nservice-policy input COPP-AURORA\nend\nshow policy-map control-plane\nshow ip ospf neighbor\nshow processes cpu sorted\nwrite memory',
    'adm-ql01': `ssh quentin@10.10.255.11\n${PW.q}\nshow users\nexit` } },

// ================================================================ 8. audit complet
{ id: 'encaaa-8', n: 8, title: 'L\'audit de minuit', level: 'Avancé', mins: 60, view: 'aaa cpu', firstWindow: 'topo',
  routers: { 'rt-siege02': {}, 'adm-ql01': {}, 'client-ext': {}, 'web01': {} },
  pos: { 'adm-ql01': [75, 60], V99: [200, 60], 'srv-tac01': [75, 160], mon01: [75, 260], V20: [200, 210], 'sw-coeur01': [325, 140], 'rt-siege02': [490, 140], DMZ: [490, 265], web01: [350, 270], INET: [625, 140], 'client-ext': [690, 45], 'pc-inconnu': [690, 235] }, seg: { V99: 'VLAN 99', V20: 'VLAN 20', DMZ: 'DMZ', INET: 'Internet' },
  net: { devs: ['rt-siege02', 'sw-coeur01'], hosts: { 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1' }, 'srv-tac01': SRVT('10.10.20.49/24', '10.10.20.1', { '10.10.255.12': KEY }), mon01: { ip: '10.10.20.30/24', gw: '10.10.20.1' }, web01: { ip: '203.0.113.18/28', gw: '203.0.113.17', svc: ['tcp/443', 'tcp/80', 'tcp/22'] }, 'client-ext': { ip: '198.51.100.50/24', gw: '198.51.100.1', svc: ['tcp/443'] }, 'pc-inconnu': { ip: '198.51.100.66/24', gw: '198.51.100.1' } },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'sw-coeur01:Vl99'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'mon01', 'sw-coeur01:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege02:Gi0/0/1'] }, { id: 'DMZ', kind: 'lan', ends: ['web01', 'rt-siege02:Gi0/0/2'] }, { id: 'INET', kind: 'lan', ends: ['client-ext', 'pc-inconnu', 'rt-siege02:Gi0/0/0'] }],
    ospf: [['rt-siege02:Gi0/0/1', 'sw-coeur01:Te1/1/1']], oroutes: { 'rt-siege02': [['10.10.99.0/24', '10.10.254.1', 'Gi0/0/1'], ['10.10.20.0/24', '10.10.254.1', 'Gi0/0/1'], ['10.10.255.1/32', '10.10.254.1', 'Gi0/0/1']], 'sw-coeur01': [['10.10.255.12/32', '10.10.254.2', 'Te1/1/1'], ['0.0.0.0/0', '10.10.254.2', 'Te1/1/1']] },
    extra: { 'rt-siege02': 'router ospf 1\n router-id 10.10.255.12\n network 10.10.0.0 0.0.255.255 area 0', 'sw-coeur01': 'router ospf 1\n router-id 10.10.255.1\n network 10.10.0.0 0.0.255.255 area 0' },
    traffic: [{ n: 'inondation ICMP', d: 'rt-siege02', i: 'Gi0/0/0', pr: 'icmp', s: '198.51.100.66', dst: '198.51.100.1', pps: 17000, sz: 1000 }, { n: 'ssh', d: 'rt-siege02', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.12', sp: 51000, dp: 22, pps: 30, sz: 120 }, { n: 'tacacs', d: 'rt-siege02', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.20.49', dst: '10.10.255.12', sp: 49, dp: 52000, ack: true, pps: 2, sz: 120 }, { n: 'ospf', d: 'rt-siege02', i: 'Gi0/0/1', pr: 'ospf', s: '10.10.254.1', dst: '224.0.0.5', dscp: 48, pps: 2, sz: 120 }],
    cfg: { 'rt-siege02': `hostname rt-siege02
${SSHOK}username secours privilege 15 algorithm-type scrypt secret ${PW.s}
username ondalis privilege 15 password Install2026
interface Loopback0
 ip address 10.10.255.12 ${M32}
${itf('GigabitEthernet0/0/0', 'Internet', '198.51.100.1', M24)}${itf('GigabitEthernet0/0/1', 'Vers sw-coeur01', '10.10.254.2', M30)}${itf('GigabitEthernet0/0/2', 'DMZ', '203.0.113.17', '255.255.255.240')}ip access-list standard ADMIN-VTY
 permit 10.10.99.0 0.0.0.255
ip access-list extended INTERNET-IN
 permit tcp any host 203.0.113.18 eq www
 deny tcp any any
 permit tcp any host 203.0.113.18 eq 443
 permit icmp any any
 permit ip any any
 deny ip 10.0.0.0 0.255.255.255 any log
ip access-list extended COEUR-IN
 permit tcp 10.10.99.0 0.0.0.255 any
 permit tcp host 10.10.20.49 eq tacacs host 10.10.255.12
 permit icmp any any
 deny ip any any log
interface GigabitEthernet0/0/0
 ip access-group INTERNET-IN in
interface GigabitEthernet0/0/1
 ip access-group COEUR-IN in
aaa new-model
tacacs server TAC01
 address ipv4 10.10.20.49
 key ${KEY}
aaa group server tacacs+ ADMIN-TAC
 server name TAC01
ip tacacs source-interface Loopback0
aaa authentication login default group ADMIN-TAC
aaa authentication login CONSOLE local
aaa authorization exec default group ADMIN-TAC
ip access-list extended CP-ICMP
 permit icmp any any
ip access-list extended CP-ROUTAGE
 permit ospf any any
ip access-list extended CP-ADMIN
 permit tcp 10.10.99.0 0.0.0.255 any eq 22
 permit tcp host 10.10.20.49 eq tacacs any
class-map match-all CM-ICMP
 match access-group name CP-ICMP
 match access-group name CP-ADMIN
class-map match-all CM-ADMIN
 match access-group name CP-ADMIN
class-map match-all CM-ROUTAGE
 match access-group name CP-ROUTAGE
policy-map COPP-AURORA
 class CM-ROUTAGE
  police 512000 conform-action transmit exceed-action transmit
 class CM-ADMIN
  police 512000 conform-action transmit exceed-action drop
 class CM-ICMP
  police 64000 conform-action transmit exceed-action drop
control-plane
 service-policy input COPP-AURORA
line console 0
 login authentication CONSOLE
line vty 0 4
 access-class ADMIN-VTY in
 transport input ssh
line vty 5 15
 transport input telnet ssh`, 'sw-coeur01': `hostname sw-coeur01
interface Loopback0
 ip address 10.10.255.1 ${M32}
interface Vlan99
 ip address 10.10.99.1 ${M24}
interface Vlan20
 ip address 10.10.20.1 ${M24}
interface TenGigabitEthernet1/1/1
 no switchport
 ip address 10.10.254.1 ${M30}` } },
  brief: `<p>23 h 40. Demain, <b>rt-siege02</b> passe en production. Ondalis l'a livré « sécurisé ». Le voisin OSPF n'est jamais monté, la billetterie ne répond pas en HTTPS, le processeur s'affole, et l'auditrice arrive à 8 h. Tu es sur la console.</p>
<ul><li><b>OSPF</b> avec sw-coeur01 : FULL, sans retirer <code>COEUR-IN</code>.</li><li><b>INTERNET-IN</b> : tout Internet joint web01 <code>203.0.113.18</code> en HTTP et HTTPS ; web01 peut sortir en HTTPS et recevoir les réponses ; ping permis ; les sources usurpées en <code>10.0.0.0/8</code> sont refusées et journalisées ; rien d'autre n'entre (SSH compris).</li><li><b>AAA</b> : quentin par TACACS+, et <b>secours</b> au niveau 15 si le serveur s'arrête. Le compte <code>ondalis</code> disparaît.</li><li><b>Lignes</b> : seize lignes, SSH seul, <code>ADMIN-VTY</code> partout.</li><li><b>CoPP</b> : l'inondation ICMP doit tomber dans <code>CM-ICMP</code> et y être limitée ; <code>class-default</code> limitée à 128 kbit/s.</li></ul><p>quentin <code>${PW.q}</code>, secours <code>${PW.s}</code>. rt-siege02 répond sur <code>10.10.255.12</code>. Fais tes tests, puis enregistre.</p>`,
  objectives: [
    { t: 'Voisin OSPF sw-coeur01 FULL, COEUR-IN toujours posée et toujours filtrante', c: safe((L, A) => A.nb(L, 'rt-siege02') === 1 && L.D['rt-siege02'].ifs['Gi0/0/1'].agIn === 'COEUR-IN' && A.acl(L, 'rt-siege02', 'COEUR-IN', { pr: 'udp', s: '10.10.10.66', d: '10.10.255.12', dp: 161 }) === false) },
    { t: 'La billetterie répond en HTTP et HTTPS depuis Internet, et rien d\'autre sur web01', c: safe((L, A) => [80, 443].every(p => A.flow(L, 'client-ext', '203.0.113.18', 'tcp', p).ok) && !A.flow(L, 'client-ext', '203.0.113.18', 'tcp', 22).ok && A.acl(L, 'rt-siege02', 'INTERNET-IN', { pr: 'udp', s: '198.51.100.66', d: '203.0.113.18', dp: 161 }) === false) },
    { t: 'web01 sort en HTTPS et reçoit ses réponses', c: safe((L, A) => L.D['rt-siege02'].ifs['Gi0/0/0'].agIn === 'INTERNET-IN' && A.flow(L, 'web01', '198.51.100.50', 'tcp', 443).ok) },
    { t: 'Sources usurpées en 10.0.0.0/8 refusées et journalisées, même vers le port 443', c: safe((L, A) => { const e = X.aceFor(L, L.D['rt-siege02'], 'INTERNET-IN', { pr: 'tcp', s: A.ip2n('10.10.99.21'), d: A.ip2n('203.0.113.18'), sp: 50000, dp: 443 }); return e.act === 'deny' && e.log; }) },
    { t: 'quentin entre par TACACS+ ; serveur arrêté, secours entre ; tous deux au niveau 15', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'rt-siege02', 'quentin', PW.q); return okPriv(r, 15) && r.by.m === 'group' && A.what(L, down('srv-tac01'), M => okPriv(A.ssh(M, 'adm-ql01', 'rt-siege02', 'secours', PW.s), 15)); }) },
    { t: 'Plus de compte ondalis ; seize lignes en SSH seul, filtrées par ADMIN-VTY', c: safe((L, A) => !L.D['rt-siege02'].users.ondalis && A.vtys(L, 'rt-siege02', l => l.tin === 'ssh' && l.acl === 'ADMIN-VTY')) },
    { t: 'CoPP : ICMP limité dans CM-ICMP, class-default à 128 kbit/s, processeur sous 25 %', c: safe((L, A) => { const f = A.fl(L, 'rt-siege02', 'inondation ICMP'), c = X.classesOf(L.D['rt-siege02'].pm['COPP-AURORA']).find(x => x.n === 'class-default'); return f.cls === 'CM-ICMP' && !f.cut && f.loss > 0.9 && c.act.rate === 128000 && c.act.ea === 'drop' && A.fl(L, 'rt-siege02', 'ospf').loss === 0 && A.cpu(L, 'rt-siege02') < 25; }) },
    { t: 'Preuves : session SSH de quentin, HTTPS testé depuis client-ext, configuration enregistrée', c: safe((L, A) => A.ev(L, 'login', e => e.user === 'quentin' && e.ok && e.d === 'rt-siege02') && A.ev(L, 'tcp', e => e.d === 'client-ext' && e.port === 443 && e.ok) && A.saved(L, 'rt-siege02')) } ],
  hints: ['Commence par OSPF : sans lui, ni TACACS+ ni SSH n\'atteignent le routeur. <code>show access-lists COEUR-IN</code>, compteur du <code>deny</code>. OSPF n\'est ni TCP ni UDP : <code>permit ospf any any</code>, avec un numéro placé avant le <code>deny</code>.',
    'INTERNET-IN : réécris-la entièrement (<code>no ip access-list extended INTERNET-IN</code>, puis recommence). Ordre : usurpation refusée, 80 et 443 vers web01, <code>permit tcp any host 203.0.113.18 established</code>, icmp, <code>deny ip any any log</code>.',
    'AAA : ajoute <code>local</code> aux deux listes <code>default</code>. Lignes : <code>line vty 0 15</code>. Le compte ondalis : <code>no username ondalis</code>, puis <code>y</code>.',
    'CoPP : une class-map <code>match-all</code> exige <b>toutes</b> ses conditions. Un paquet peut-il être ICMP et TCP ? Retire la mauvaise ligne (<code>no match access-group name CP-ADMIN</code>), puis ajoute <code>class class-default</code> et son <code>police 128000</code>.'],
  solOrder: ['rt-siege02', 'adm-ql01', 'client-ext', 'web01'],
  solution: { 'rt-siege02': `enable\nshow ip ospf neighbor\nshow access-lists\nshow running-config | section line vty\nshow policy-map control-plane\nconfigure terminal\nip access-list extended COEUR-IN\n5 permit ospf any any\nexit\nno ip access-list extended INTERNET-IN\nip access-list extended INTERNET-IN\ndeny ip 10.0.0.0 0.255.255.255 any log\npermit tcp any host 203.0.113.18 eq www\npermit tcp any host 203.0.113.18 eq 443\npermit tcp any host 203.0.113.18 established\npermit icmp any any\ndeny ip any any log\nexit\naaa authentication login default group ADMIN-TAC local\naaa authorization exec default group ADMIN-TAC local\nno username ondalis\ny\nline vty 0 15\naccess-class ADMIN-VTY in\ntransport input ssh\nexit\nclass-map match-all CM-ICMP\nno match access-group name CP-ADMIN\nexit\npolicy-map COPP-AURORA\nclass class-default\npolice 128000 conform-action transmit exceed-action drop\nend\nshow ip ospf neighbor\nshow policy-map control-plane\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nwrite memory`,
    'adm-ql01': `ssh quentin@10.10.255.12\n${PW.q}\nshow privilege\nexit`, 'client-ext': 'curl -I https://203.0.113.18/\nnmap -p 22,80,443 203.0.113.18', web01: 'curl -I https://198.51.100.50/' } },
];
G.LABS = LABS;
X.LABS = LABS; X.PW = PW; X.KEY = KEY;
})(typeof window !== 'undefined' ? window : globalThis);

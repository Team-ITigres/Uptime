/* Uptime — cours ENACTRL : les 8 missions, toutes au terminal, toutes des pannes. Les objectifs rejouent de vraies connexions
   sur une copie du réseau (A.ssh, A.con, A.what) : serveur allumé puis éteint, ligne par ligne, nom connu puis inconnu,
   attaque décuplée. Ils regardent l'état obtenu, jamais la commande tapée : toute correction juste est acceptée, mais une
   route statique, un CoPP retiré ou un AAA désactivé ne le sont pas. */
(function (G) {
'use strict';
const X = G.ECT;
const safe = f => (L, A) => { try { return !!f(L, A); } catch (e) { return false; } };
const down = n => M => { M.D[n].down = true; }, up = n => M => { M.D[n].down = false; };
const okPriv = (r, p) => !!r && r.ok && r.priv === p;
const PW = { q: 'Tribune-Nord-27', old: 'Tribune-Sud-26', h: 'Vestiaire-4521', s: 'Bris2Glace-27', f: 'Buvette-808' }, KEY = 'T4c-Aurora!', RKEY = 'R4d-Gradins-27';
const M24 = '255.255.255.0', M30 = '255.255.255.252', M32 = '255.255.255.255', M28 = '255.255.255.240';
// profils du serveur TACACS+ : Quentin et Sofiane peuvent tout, Hugo regarde
const TACU = () => ({ quentin: { pw: PW.q, priv: 15 }, sofiane: { pw: PW.f, priv: 15 }, hugo: { pw: PW.h, priv: 15, permit: ['show .*', 'ping .*', 'exit'] } });
const SRVT = (ip, clients, o = {}) => Object.assign({ ip: ip + '/24', gw: '10.10.20.1', svc: ['tcp/49', 'tcp/22'], tac: { clients, users: TACU() } }, o);
const SRVR = clients => ({ ip: '10.10.20.22/24', gw: '10.10.20.1', svc: ['udp/1812', 'udp/1813', 'tcp/22'], rad: { clients, users: { quentin: { pw: PW.q, priv: 15 }, hugo: { pw: PW.h, priv: 1 } } } });
const ADM = { ip: '10.10.99.21/24', gw: '10.10.99.1' }, HUG = { ip: '10.10.99.42/24', gw: '10.10.99.1' }, THO = { ip: '10.10.10.35/24', gw: '10.10.10.1' };
const itf = (n, desc, ip, m) => `interface ${n}\n description ${desc}\n ip address ${ip} ${m}\n no shutdown\n`;
const head = (n, lo) => `hostname ${n}\nip domain name aurora.local\ncrypto key generate rsa modulus 2048\nusername secours privilege 15 algorithm-type scrypt secret ${PW.s}\ninterface Loopback0\n ip address ${lo} ${M32}\n`;
const TAC1 = `aaa new-model\ntacacs server TAC01\n address ipv4 10.10.20.49\n key ${KEY}\naaa group server tacacs+ ADMIN-TAC\n server name TAC01\nip tacacs source-interface Loopback0\n`;
const CONS = 'aaa authentication login CONSOLE local\nline console 0\n login authentication CONSOLE\nline vty 0 15\n transport input ssh\n';
const COEUR = (link = '10.10.254.1') => `hostname sw-coeur01\ninterface Loopback0\n ip address 10.10.255.1 ${M32}\ninterface Vlan99\n ip address 10.10.99.1 ${M24}\ninterface Vlan20\n ip address 10.10.20.1 ${M24}\ninterface Vlan10\n ip address 10.10.10.1 ${M24}\ninterface TenGigabitEthernet1/1/1\n no switchport\n ip address ${link} ${M30}\n`;
// une politique CoPP complète, écrite classe par classe : [nom de classe, liste, débit, action d'excédent, action conforme]
const pol = cl => cl.map(([c, acl]) => c === 'class-default' ? '' : `class-map match-all ${c}\n match access-group name ${acl}\n`).join('') + 'policy-map COPP-AURORA\n' + cl.map(([c, , r, ex, co]) => ` class ${c}\n  police ${r} conform-action ${co || 'transmit'} exceed-action ${ex}\n`).join('') + 'control-plane\n service-policy input COPP-AURORA\n';
const noStat = (L, n, k = 0) => L.D[n].routes.length === k;
const quietDbg = (L, ...n) => n.every(x => !Object.values(L.D[x].dbg).some(Boolean));
const worse = k => M => { M.traffic.forEach(f => { if (f.bad) f.pps *= k; }); };
const NOBODY = ['fantome', 'nimporte'];

const LABS = [
// ================================================================ 1. un serveur muet, un autre qui cache la panne
{ id: 'enactrl-1', n: 1, title: 'Dix secondes de trop', level: 'Fondation', mins: 30, view: 'aaa', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'adm-ql01': {}, 'srv-tac01': {}, 'srv-tac02': {} },
  pos: { 'adm-ql01': [100, 75], V99: [270, 75], 'srv-tac01': [100, 185], 'srv-tac02': [100, 280], V20: [270, 235], 'rt-siege01': [560, 155] }, seg: { V99: 'VLAN 99 admin', V20: 'VLAN 20 serveurs' },
  net: { devs: ['rt-siege01'], hosts: { 'adm-ql01': ADM, 'srv-tac01': SRVT('10.10.20.49', { '10.10.255.11': KEY }), 'srv-tac02': SRVT('10.10.20.50', { '10.10.255.11': KEY }) },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'rt-siege01:Gi0/0/1'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'srv-tac02', 'rt-siege01:Gi0/0/2'] }],
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${itf('GigabitEthernet0/0/1', 'Administration', '10.10.99.1', M24)}${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1', M24)}aaa new-model
tacacs server TAC01
 address ipv4 10.10.20.94
 key T4c-Aurora
tacacs server TAC02
 address ipv4 10.10.20.50
 key ${KEY}
aaa group server tacacs+ ADMIN-TAC
 server name TAC01
 server name TAC02
ip tacacs source-interface Loopback0
aaa authentication login default group ADMIN-TAC local
aaa authorization exec default group ADMIN-TAC local
${CONS}` } },
  brief: `<p>Message de Sofiane, 8 h 32 : « Depuis vendredi soir, <b>rt-siege01</b> met une éternité à me rendre la main après le mot de passe. Et samedi, pendant le redémarrage de <b>srv-tac02</b>, plus personne n'entrait avec son compte. On a pourtant <b>deux</b> serveurs, non ? »</p>
<ul><li>srv-tac01 est en <code>10.10.20.49</code>, srv-tac02 en <code>10.10.20.50</code>. Les deux connaissent rt-siege01 sous <code>10.10.255.11</code>, et les deux fonctionnent. Tu ne changes rien dessus.</li><li>Résultat voulu : une connexion <b>immédiate</b>, et chaque serveur capable de tenir seul si l'autre s'arrête.</li><li>Ton compte : <code>quentin</code>, <code>${PW.q}</code>. Le routeur répond sur <code>10.10.99.1</code>.</li><li>Termine par une vraie session, traces arrêtées, configuration enregistrée.</li></ul>`,
  objectives: [
    { t: 'srv-tac01 authentifie quentin quand rt-siege01 l\'interroge, lui et lui seul', c: safe((L, A) => { const d = L.D['rt-siege01'], n = Object.keys(d.tac).find(k => d.tac[k].ip === A.ip2n('10.10.20.49')); return n && A.srv(L, 'rt-siege01', 'tac', n, 'quentin', PW.q) === 'PASS'; }) },
    { t: 'srv-tac02 arrêté : quentin entre par TACACS+, au niveau 15', c: safe((L, A) => A.what(L, down('srv-tac02'), M => { const r = A.ssh(M, 'adm-ql01', 'rt-siege01', 'quentin', PW.q); return okPriv(r, 15) && r.by.m === 'group'; })) },
    { t: 'Les deux serveurs en marche : quentin entre sans aucune attente', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'rt-siege01', 'quentin', PW.q); return okPriv(r, 15) && r.by.m === 'group' && r.wait === 0; }) },
    { t: 'srv-tac01 arrêté : srv-tac02 prend le relais, et les deux arrêtés, secours entre encore', c: safe((L, A) => A.srv(L, 'rt-siege01', 'tac', Object.keys(L.D['rt-siege01'].tac)[0], 'quentin', PW.q) === 'PASS' && A.what(L, down('srv-tac01'), M => A.ssh(M, 'adm-ql01', 'rt-siege01', 'quentin', PW.q).by.m === 'group') && A.what(L, M => { down('srv-tac01')(M); down('srv-tac02')(M); }, M => okPriv(A.ssh(M, 'adm-ql01', 'rt-siege01', 'secours', PW.s), 15))) },
    { t: 'Preuve : une vraie session de quentin, ouverte sans attendre depuis adm-ql01', c: safe((L, A) => A.ev(L, 'login', e => e.kind === 'ssh' && e.user === 'quentin' && e.ok && e.by === 'group' && e.wait === 0)) },
    { t: 'Traces arrêtées et configuration corrigée enregistrée', c: safe((L, A) => A.saved(L, 'rt-siege01') && quietDbg(L, 'rt-siege01') && Object.values(L.D['rt-siege01'].tac).some(s => s.ip === A.ip2n('10.10.20.49') && s.key === KEY)) } ],
  hints: ['Mesure avant de chercher : <code>debug tacacs</code>, puis <code>test aaa group ADMIN-TAC quentin … legacy</code>. Compare l\'heure des lignes. Où passent les secondes ?',
    '<code>show tacacs</code> donne une fiche par serveur. Lequel accumule des <code>Socket Timeouts</code> ? Quelle est son adresse, chiffre par chiffre ?',
    'L\'attente a disparu ? Regarde encore <code>debug tacacs</code> : combien de serveurs sont interrogés pour une seule question ? Un groupe qui marche peut cacher un membre mort.',
    'Deux corrections, sous <code>tacacs server TAC01</code> : <code>address ipv4 10.10.20.49</code>, puis <code>key ' + KEY + '</code> (le point d\'exclamation manquait). Puis <code>undebug all</code> et <code>write memory</code>.'],
  solOrder: ['rt-siege01', 'adm-ql01', 'srv-tac01'],
  solution: { 'rt-siege01': `enable\ndebug tacacs\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nshow tacacs\nshow running-config | section tacacs\nconfigure terminal\ntacacs server TAC01\naddress ipv4 10.10.20.49\nend\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nconfigure terminal\ntacacs server TAC01\nkey ${KEY}\nend\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nundebug all\nshow aaa method-lists all\nwrite memory`,
    'adm-ql01': `ssh quentin@10.10.99.1\n${PW.q}\nshow privilege\nexit`, 'srv-tac01': 'tail /var/log/tac_plus/authentication.log' } },

// ================================================================ 2. RADIUS : port, clé, droits
{ id: 'enactrl-2', n: 2, title: 'Le stade ne nous reconnaît plus', level: 'Intermédiaire', mins: 35, view: 'aaa', firstWindow: 'topo',
  routers: { 'rt-stade01': {}, 'adm-ql01': {}, 'pc-hugo': {}, 'srv-rad01': {} },
  pos: { 'adm-ql01': [90, 60], 'pc-hugo': [90, 160], V99: [240, 105], 'srv-rad01': [90, 270], V20: [240, 270], 'rt-siege01': [430, 170], 'rt-stade01': [660, 170] }, seg: { V99: 'VLAN 99 admin', V20: 'VLAN 20 serveurs' },
  net: { at: '09:05', devs: ['rt-siege01', 'rt-stade01'], hosts: { 'adm-ql01': ADM, 'pc-hugo': HUG, 'srv-rad01': SRVR({ '10.10.255.21': RKEY, '10.10.255.11': RKEY }) },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'pc-hugo', 'rt-siege01:Gi0/0/1'] }, { id: 'V20', kind: 'lan', ends: ['srv-rad01', 'rt-siege01:Gi0/0/2'] }, { id: 'W', ends: ['rt-siege01:Gi0/0/0', 'rt-stade01:Gi0/0/0'] }],
    adj: [{ pr: 'eigrp', a: 'rt-siege01:Gi0/0/0', b: 'rt-stade01:Gi0/0/0' }], routes: { 'rt-siege01': [['10.10.255.21/32', '10.10.253.2', 'Gi0/0/0', 'D']], 'rt-stade01': [['10.10.0.0/16', '10.10.253.1', 'Gi0/0/0', 'D']] },
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${itf('GigabitEthernet0/0/0', 'Vers le stade', '10.10.253.1', M30)}${itf('GigabitEthernet0/0/1', 'Administration', '10.10.99.1', M24)}${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1', M24)}`,
      'rt-stade01': `${head('rt-stade01', '10.10.255.21')}${itf('GigabitEthernet0/0/0', 'Vers le siege', '10.10.253.2', M30)}aaa new-model
radius server RAD01
 address ipv4 10.10.20.22 auth-port 1645 acct-port 1646
 key R4d-Gradin-27
aaa group server radius STADE-RAD
 server name RAD01
ip radius source-interface Loopback0
aaa authentication login default group STADE-RAD local
${CONS}` }, extra: { 'rt-siege01': 'router eigrp 100\n network 10.10.0.0 0.0.255.255', 'rt-stade01': 'router eigrp 100\n network 10.10.0.0 0.0.255.255' } },
  brief: `<p>Hugo, 9 h 05 : « Le stade a basculé sur RADIUS vendredi. Depuis, <b>rt-stade01</b> refuse mon compte et celui de Quentin. Après vingt secondes, en plus ! Il n'accepte que <code>secours</code>… et <code>secours</code> tombe sur l'invite <code>&gt;</code>. »</p>
<ul><li>Serveur <b>srv-rad01</b>, <code>10.10.20.22</code> : FreeRADIUS, réglages d'usine pour les ports. Il fonctionne, tu ne changes rien dessus.</li><li>Il renvoie <code>shell:priv-lvl=15</code> pour quentin (<code>${PW.q}</code>), <code>1</code> pour hugo (<code>${PW.h}</code>).</li><li>Résultat voulu sur rt-stade01 (<code>10.10.255.21</code>) : chacun entre à <b>son</b> niveau par RADIUS. Si srv-rad01 s'arrête, <code>secours</code> (<code>${PW.s}</code>) entre au niveau 15.</li><li>Prouve-le depuis les deux postes, puis enregistre.</li></ul>`,
  objectives: [
    { t: 'quentin entre par RADIUS sur rt-stade01, au niveau 15', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'rt-stade01', 'quentin', PW.q); return okPriv(r, 15) && r.by.m === 'group'; }) },
    { t: 'hugo entre par RADIUS, au niveau 1 et pas davantage', c: safe((L, A) => { const r = A.ssh(L, 'pc-hugo', 'rt-stade01', 'hugo', PW.h); return okPriv(r, 1) && r.by.m === 'group'; }) },
    { t: 'srv-rad01 arrêté : secours entre au niveau 15', c: safe((L, A) => A.what(L, down('srv-rad01'), M => { const r = A.ssh(M, 'adm-ql01', 'rt-stade01', 'secours', PW.s); return okPriv(r, 15) && r.by.m === 'local'; })) },
    { t: 'La réponse du serveur est acceptée sans délai ni retransmission', c: safe((L, A) => { const d = L.D['rt-stade01']; return Object.keys(d.rad).some(n => A.srv(L, 'rt-stade01', 'rad', n, 'quentin', PW.q) === 'PASS') && A.ssh(L, 'adm-ql01', 'rt-stade01', 'quentin', PW.q).wait === 0; }) },
    { t: 'secours redevient inutilisable à distance tant que srv-rad01 répond', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'rt-stade01', 'secours', PW.s); return !r.ok && !r.net && r.by.m === 'group' && !!L.D['rt-stade01'].users.secours; }) },
    { t: 'Preuves : sessions réelles de quentin et de hugo par RADIUS, traces arrêtées, configuration enregistrée', c: safe((L, A) => ['quentin', 'hugo'].every(u => A.ev(L, 'login', e => e.d === 'rt-stade01' && e.user === u && e.ok && e.by === 'group')) && A.saved(L, 'rt-stade01') && quietDbg(L, 'rt-stade01')) } ],
  hints: ['Sur la console : <code>debug radius</code>, puis <code>test aaa group STADE-RAD quentin … legacy</code>. Vers quelle adresse <b>et quel port</b> part la demande ? Le journal de srv-rad01 en garde-t-il une trace ?',
    '« Request timed out » et rien dans le journal du serveur : la demande n\'atteint aucun service. Quels ports FreeRADIUS écoute-t-il d\'origine ? Refais ensuite le même test : le message change.',
    '« decrypt fail » : le serveur a répondu, mais le routeur ne peut pas vérifier la réponse. Compare les secrets avec <code>cat /etc/freeradius/3.0/clients.conf</code>. Et quand le test passe, regarde l\'invite obtenue en SSH.',
    '<code>radius server RAD01</code> : <code>address ipv4 10.10.20.22 auth-port 1812 acct-port 1813</code>, <code>key ' + RKEY + '</code>. Puis <code>aaa authorization exec default group STADE-RAD local</code> pour appliquer les niveaux.'],
  solOrder: ['rt-stade01', 'srv-rad01', 'adm-ql01', 'pc-hugo'],
  solution: { 'rt-stade01': `enable\ndebug radius\ntest aaa group STADE-RAD quentin ${PW.q} legacy\nshow aaa servers\nshow radius server-group all\nconfigure terminal\nradius server RAD01\naddress ipv4 10.10.20.22 auth-port 1812 acct-port 1813\nend\ntest aaa group STADE-RAD quentin ${PW.q} legacy\nconfigure terminal\nradius server RAD01\nkey ${RKEY}\nexit\naaa authorization exec default group STADE-RAD local\nend\ntest aaa group STADE-RAD quentin ${PW.q} legacy\nundebug all\nwrite memory`,
    'srv-rad01': 'tail /var/log/freeradius/radius.log\ncat /etc/freeradius/3.0/clients.conf', 'adm-ql01': `ssh quentin@10.10.255.21\n${PW.q}\nshow privilege\nexit`, 'pc-hugo': `ssh hugo@10.10.255.21\n${PW.h}\nshow privilege\nexit` } },

// ================================================================ 3. base locale et ordre des méthodes
{ id: 'enactrl-3', n: 3, title: 'Deux mots de passe pour Quentin', level: 'Intermédiaire', mins: 35, view: 'aaa', firstWindow: 'topo',
  routers: { 'sw-coeur01': {}, 'adm-ql01': {}, 'pc-hugo': {}, 'srv-tac01': {} },
  pos: { 'adm-ql01': [100, 60], 'pc-hugo': [100, 160], V99: [280, 105], 'srv-tac01': [100, 270], V20: [280, 270], 'sw-coeur01': [570, 170] }, seg: { V99: 'VLAN 99 admin', V20: 'VLAN 20 serveurs' },
  net: { at: '09:40', devs: ['sw-coeur01'], hosts: { 'adm-ql01': ADM, 'pc-hugo': HUG, 'srv-tac01': SRVT('10.10.20.49', { '10.10.255.1': KEY }) },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'pc-hugo', 'sw-coeur01:Vl99'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'sw-coeur01:Vl20'] }],
    init: L => { const u = L.D['sw-coeur01'].users.hugo; u.bad = 3; u.lock = '02:14:51 CET Sun Mar 7 2027'; },
    journal: [['sw-coeur01', '%AAA-5-USER_LOCKED: User hugo locked out on authentication failure', 113109]],
    cfg: { 'sw-coeur01': `${head('sw-coeur01', '10.10.255.1')}username quentin privilege 15 algorithm-type scrypt secret ${PW.old}
username hugo algorithm-type scrypt secret ${PW.h}
interface Vlan99
 ip address 10.10.99.1 ${M24}
interface Vlan20
 ip address 10.10.20.1 ${M24}
${TAC1}aaa local authentication attempts max-fail 3
aaa authentication login default local group ADMIN-TAC
aaa authorization exec default local group ADMIN-TAC
${CONS}` } },
  brief: `<p>9 h 40. Quentin a changé son mot de passe sur srv-tac01 vendredi, après une fuite. Ce matin, <b>sw-coeur01</b> refuse le nouveau (<code>${PW.q}</code>)… et accepte toujours l'ancien (<code>${PW.old}</code>) ! Sofiane, lui, entre normalement.</p><p>Et Hugo ajoute : « Dimanche à 2 h, pendant la maintenance du serveur, <b>mon compte de garde</b> a été refusé. Je n'ai pourtant fait que deux ou trois fautes de frappe. »</p>
<ul><li>La règle d'Aurora : le <b>serveur décide</b> tant qu'il répond. Les comptes locaux ne servent que s'il se tait.</li><li>Deux comptes locaux autorisés : <b>secours</b> (<code>${PW.s}</code>, niveau 15) et <b>hugo</b> (<code>${PW.h}</code>, niveau 1). Aucun autre.</li><li>Le verrouillage après 3 échecs est une exigence de Léa : il <b>reste</b>.</li><li>sw-coeur01 répond sur <code>10.10.99.1</code>. Prouve ta correction en session réelle, puis enregistre.</li></ul>`,
  objectives: [
    { t: 'quentin entre avec son nouveau mot de passe, vérifié par le serveur, au niveau 15', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'sw-coeur01', 'quentin', PW.q); return okPriv(r, 15) && r.by.m === 'group'; }) },
    { t: 'L\'ancien mot de passe est mort, que le serveur réponde ou non', c: safe((L, A) => { const t = M => { const r = A.ssh(M, 'adm-ql01', 'sw-coeur01', 'quentin', PW.old); return !r.ok && !r.net; }; return t(L) && A.what(L, down('srv-tac01'), t); }) },
    { t: 'Serveur arrêté : hugo entre avec son compte local, au niveau 1', c: safe((L, A) => A.what(L, down('srv-tac01'), M => { const r = A.ssh(M, 'pc-hugo', 'sw-coeur01', 'hugo', PW.h); return okPriv(r, 1) && r.by.m === 'local'; })) },
    { t: 'secours : refusé tant que le serveur répond, niveau 15 dès qu\'il se tait', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'sw-coeur01', 'secours', PW.s); return !r.ok && r.by.m === 'group' && A.what(L, down('srv-tac01'), M => okPriv(A.ssh(M, 'adm-ql01', 'sw-coeur01', 'secours', PW.s), 15)); }) },
    { t: 'Verrouillage après 3 échecs conservé, plus aucun compte verrouillé, deux comptes locaux seulement', c: safe(L => { const d = L.D['sw-coeur01']; return d.aaa.maxf === 3 && !Object.values(d.users).some(u => u.lock) && Object.keys(d.users).sort().join() === 'hugo,secours'; }) },
    { t: 'Preuves : session réelle de quentin par le serveur, configuration enregistrée', c: safe((L, A) => A.ev(L, 'login', e => e.kind === 'ssh' && e.user === 'quentin' && e.ok && e.by === 'group') && A.saved(L, 'sw-coeur01') && quietDbg(L, 'sw-coeur01')) } ],
  hints: ['Quentin est refusé, Sofiane entre. Qu\'est-ce qui les distingue <b>sur le commutateur</b> ? <code>show running-config | include username</code>, puis <code>show aaa method-lists all</code>.',
    'Dans une liste, un nom <b>présent</b> avec un mauvais secret rend FAIL, et tout s\'arrête. Un nom <b>absent</b> laisse passer à la méthode suivante. Quelle méthode est interrogée la première ici ?',
    'Pour Hugo : <code>show logging</code> garde la trace de la nuit, et <code>show aaa local user lockout</code> dit qui est encore dehors.',
    '<code>aaa authentication login default group ADMIN-TAC local</code>, la même chose pour <code>aaa authorization exec default</code>, <code>no username quentin</code> (réponds <code>y</code>), et <code>clear aaa local user lockout username hugo</code> en mode privilégié.'],
  solOrder: ['sw-coeur01', 'adm-ql01', 'pc-hugo'],
  solution: { 'sw-coeur01': `enable\nshow running-config | include username\nshow aaa method-lists all\nshow logging\nshow aaa local user lockout\nconfigure terminal\naaa authentication login default group ADMIN-TAC local\naaa authorization exec default group ADMIN-TAC local\nno username quentin\ny\nend\nclear aaa local user lockout username hugo\nshow aaa local user lockout\nwrite memory`,
    'adm-ql01': `ssh quentin@10.10.99.1\n${PW.q}\nshow privilege\nexit`, 'pc-hugo': `ssh hugo@10.10.99.1\n${PW.h}\nshow users\nexit` } },

// ================================================================ 4. « none », listes nommées, lignes oubliées
{ id: 'enactrl-4', n: 4, title: 'La porte ouverte de vendredi soir', level: 'Intermédiaire', mins: 40, view: 'aaa', firstWindow: 'topo',
  routers: { 'rt-siege02': {}, 'adm-ql01': {}, 'pc-thomas': {}, 'srv-tac01': {} },
  pos: { 'adm-ql01': [100, 60], V99: [280, 60], 'pc-thomas': [100, 165], V10: [280, 165], 'srv-tac01': [100, 275], V20: [280, 275], 'rt-siege02': [570, 165] }, seg: { V99: 'VLAN 99 admin', V10: 'VLAN 10 postes', V20: 'VLAN 20 serveurs' },
  net: { at: '10:20', devs: ['rt-siege02'], hosts: { 'adm-ql01': ADM, 'pc-thomas': THO, 'srv-tac01': SRVT('10.10.20.49', { '10.10.255.12': KEY }) },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'rt-siege02:Gi0/0/1'] }, { id: 'V10', kind: 'lan', ends: ['pc-thomas', 'rt-siege02:Gi0/0/3'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'rt-siege02:Gi0/0/2'] }],
    busy: { 'rt-siege02': [0, 1, 2, 3, 4].map(v => ({ v, u: 'sauve', from: '10.10.20.31', idle: '00:0' + (v + 1) + ':07' })) },
    journal: [['rt-siege02', '%SEC_LOGIN-5-LOGIN_SUCCESS: Login Success [user: zzz] [Source: 10.10.10.35] [localport: 22] at 21:47:12 CET Fri Mar 5 2027', 217968]],
    cfg: { 'rt-siege02': `${head('rt-siege02', '10.10.255.12')}${itf('GigabitEthernet0/0/1', 'Administration', '10.10.99.1', M24)}${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1', M24)}${itf('GigabitEthernet0/0/3', 'Postes', '10.10.10.1', M24)}${TAC1}aaa authentication login default group ADMIN-TAC
aaa authentication login DISTANT group ADMIN-TAC none
aaa authorization exec default group ADMIN-TAC if-authenticated
login on-success log
line console 0
 exec-timeout 5 0
line vty 0 4
 login authentication DISTANT
 transport input ssh
line vty 5 15
 login authentication DISTANCE
 transport input ssh` } },
  brief: `<p>10 h 20. Léa montre une ligne du journal de <b>rt-siege02</b> : vendredi à 21 h 47, un certain <code>zzz</code> est entré depuis le portable de Thomas. Ce compte n'existe nulle part. À cette heure-là, srv-tac01 était arrêté pour maintenance.</p><p>Et depuis ce matin, c'est l'inverse : <b>plus personne n'entre</b> en SSH, alors que le serveur répond. L'outil de sauvegarde, lui, garde ses cinq sessions ouvertes.</p>
<ul><li>Serveur en marche : quentin (<code>${PW.q}</code>) entre au niveau 15, quelle que soit la ligne VTY.</li><li>Serveur arrêté : seul <code>secours</code> (<code>${PW.s}</code>) entre, au niveau 15, en SSH <b>comme à la console</b>. Tout autre nom est refusé.</li><li>Reproduis l'incident depuis <b>pc-thomas</b> (<code>ssh zzz@10.10.10.1</code>), service arrêté sur srv-tac01, puis relance-le. Enregistre.</li></ul>`,
  objectives: [
    { t: 'Serveur en marche : quentin entre au niveau 15 sur les lignes 0, 5 et 15', c: safe((L, A) => [0, 5, 15].every(v => { const r = A.ssh(L, 'adm-ql01', 'rt-siege02', 'quentin', PW.q, { v }); return okPriv(r, 15) && r.by.m === 'group'; })) },
    { t: 'Serveur arrêté : un nom inconnu est refusé sur les seize lignes', c: safe((L, A) => A.what(L, down('srv-tac01'), M => Array.from({ length: 16 }, (_, v) => v).every(v => { const r = A.ssh(M, 'pc-thomas', 'rt-siege02', ...NOBODY, { v }); return !r.ok && !r.denied; }))) },
    { t: 'Serveur arrêté : secours entre au niveau 15 sur les lignes 0, 5 et 15', c: safe((L, A) => A.what(L, down('srv-tac01'), M => [0, 5, 15].every(v => okPriv(A.ssh(M, 'adm-ql01', 'rt-siege02', 'secours', PW.s, { v }), 15)))) },
    { t: 'Console, serveur arrêté : secours entre, un inconnu est refusé', c: safe((L, A) => A.what(L, down('srv-tac01'), M => A.con(M, 'rt-siege02', 'secours', PW.s).ok && !A.con(M, 'rt-siege02', ...NOBODY).ok)) },
    { t: 'Preuve : après la correction, l\'essai de pc-thomas pendant l\'arrêt du serveur a échoué', c: safe((L, A) => A.ev(L, 'svc', e => e.w === 'stop') && A.ev(L, 'login', e => e.from === 'pc-thomas' && !e.ok && e.v >= 5 && e.srv == null) && A.what(L, down('srv-tac01'), M => !A.ssh(M, 'pc-thomas', 'rt-siege02', ...NOBODY, { v: 0 }).ok)) },
    { t: 'Preuves : session réelle de quentin, serveur relancé, configuration enregistrée', c: safe((L, A) => A.ev(L, 'login', e => e.user === 'quentin' && e.ok && e.by === 'group') && !L.D['srv-tac01'].down && A.saved(L, 'rt-siege02')) } ],
  hints: ['<code>show users</code> : quelles lignes sont prises ? Sur laquelle tombera la prochaine session ? Compare avec <code>show running-config | section line</code>.',
    'Compare les noms des listes citées sous les lignes avec les listes qui existent : <code>show running-config | include aaa</code>. Une lettre près compte. Une ligne qui demande une liste absente refuse tout le monde.',
    'Et vendredi ? Serveur muet, donc ERROR, donc méthode <b>suivante</b> de la liste DISTANT. Que vaut cette méthode ? Même question pour la liste que suit la console.',
    'Le plus simple : <code>aaa authentication login default group ADMIN-TAC local</code> partout, avec <code>no login authentication</code> sous <code>line vty 0 15</code>, puis supprimer DISTANT. Et <code>if-authenticated</code> laisse entrer, mais n\'accorde pas le niveau du compte : remplace-le par <code>local</code> dans <code>aaa authorization exec default</code>.'],
  solOrder: ['rt-siege02', 'srv-tac01', 'pc-thomas', 'adm-ql01'],
  solution: { 'rt-siege02': `enable\nshow logging\nshow users\nshow running-config | section line\nshow running-config | include aaa\nconfigure terminal\naaa authentication login default group ADMIN-TAC local\naaa authorization exec default group ADMIN-TAC local\nline vty 0 15\nno login authentication\nexit\nno aaa authentication login DISTANT\nend\nshow aaa method-lists authentication\nwrite memory`,
    'srv-tac01': 'sudo systemctl stop tac_plus', 'pc-thomas': 'ssh zzz@10.10.10.1\nrien\nrien\nrien', 'adm-ql01': `ssh secours@10.10.99.1\n${PW.s}\nshow privilege\nexit\nssh quentin@10.10.20.49 sudo systemctl start tac_plus\nssh quentin@10.10.99.1\n${PW.q}\nexit` } },

// ================================================================ 5. l'autorisation qui verrouille
{ id: 'enactrl-5', n: 5, title: 'Dedans, les mains liées', level: 'Avancé', mins: 40, view: 'aaa', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'rt-stade01': {}, 'adm-ql01': {}, 'srv-tac01': {}, 'client-ext': {} },
  pos: { 'adm-ql01': [80, 60], V99: [215, 60], 'srv-tac01': [80, 255], V20: [215, 255], 'rt-siege01': [380, 155], 'rt-stade01': [640, 60], DMZ: [500, 270], web01: [380, 285], INET: [550, 165], 'client-ext': [680, 235] }, seg: { V99: 'VLAN 99', V20: 'VLAN 20', DMZ: 'DMZ', INET: 'Internet' },
  net: { at: '10:50', devs: ['rt-siege01', 'rt-stade01'], hosts: { 'adm-ql01': ADM, 'srv-tac01': SRVT('10.10.20.49', { '10.10.255.11': KEY, '10.10.255.21': KEY }, { down: true, fixed: 'migration jusqu\'à 12:00' }), web01: { ip: '203.0.113.18/28', gw: '203.0.113.17', svc: ['tcp/443'] }, 'client-ext': { ip: '198.51.100.50/24', gw: '198.51.100.1' } },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'rt-siege01:Gi0/0/1'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'rt-siege01:Te0/0/4'] }, { id: 'W', ends: ['rt-siege01:Gi0/0/2', 'rt-stade01:Gi0/0/0'] }, { id: 'DMZ', kind: 'lan', ends: ['web01', 'rt-siege01:Gi0/0/3'] }, { id: 'INET', kind: 'lan', ends: ['client-ext', 'rt-siege01:Gi0/0/0'] }],
    adj: [{ pr: 'eigrp', a: 'rt-siege01:Gi0/0/2', b: 'rt-stade01:Gi0/0/0' }], routes: { 'rt-siege01': [['10.10.255.21/32', '10.10.253.2', 'Gi0/0/2', 'D']], 'rt-stade01': [['10.10.0.0/16', '10.10.253.1', 'Gi0/0/0', 'D']] },
    extra: { 'rt-siege01': 'router eigrp 100\n network 10.10.0.0 0.0.255.255', 'rt-stade01': 'router eigrp 100\n network 10.10.0.0 0.0.255.255' },
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${itf('GigabitEthernet0/0/0', 'Internet', '198.51.100.1', M24)}${itf('GigabitEthernet0/0/1', 'Administration', '10.10.99.1', M24)}${itf('GigabitEthernet0/0/2', 'Vers le stade', '10.10.253.1', M30)}${itf('TenGigabitEthernet0/0/4', 'Serveurs', '10.10.20.1', M24)}interface GigabitEthernet0/0/3
 description DMZ billetterie
 ip address 203.0.113.17 ${M28}
 shutdown
${TAC1}aaa authentication login default group ADMIN-TAC local
aaa authorization exec default group ADMIN-TAC local
aaa authorization commands 15 default group ADMIN-TAC
aaa authorization config-commands
${CONS}`,
      'rt-stade01': `${head('rt-stade01', '10.10.255.21')}${itf('GigabitEthernet0/0/0', 'Vers le siege', '10.10.253.2', M30)}${TAC1}aaa authentication login default group ADMIN-TAC local
aaa authorization console
aaa authorization exec default group ADMIN-TAC
${CONS}` } },
  brief: `<p>10 h 50. srv-tac01 est en migration <b>jusqu'à midi</b> : impossible de le relancer, et ne lui touche pas. Or la DMZ de la billetterie est restée coupée depuis la maintenance de la nuit, et il faut la rétablir <b>maintenant</b>.</p><p>Quentin, par SSH avec <code>secours</code> (<code>${PW.s}</code>) : « Sur <b>rt-siege01</b>, j'ai l'invite <code>#</code>, mais il me refuse tout. Sur <b>rt-stade01</b>, je n'arrive même pas à l'invite. »</p>
<ul><li>Rétablis Gi0/0/3 sur rt-siege01 : <code>client-ext</code> doit joindre <code>https://203.0.113.18/</code>.</li><li>Serveur absent : <code>secours</code> travaille <b>normalement</b> sur les deux routeurs, en SSH et à la console.</li><li>Au retour du serveur, <b>même règle sur les deux routeurs</b> : quentin peut tout, hugo voit la configuration sans pouvoir y entrer. Le contrôle commande par commande reste donc en place, et arrive au stade.</li><li>Adresses : <code>10.10.255.11</code> et <code>10.10.255.21</code>. Tu as les deux consoles, sessions déjà ouvertes. Enregistre.</li></ul>`,
  objectives: [
    { t: 'La billetterie répond en HTTPS depuis Internet', c: safe((L, A) => A.flow(L, 'client-ext', '203.0.113.18', 'tcp', 443).ok) },
    { t: 'rt-siege01, serveur absent : secours configure le routeur en SSH', c: safe((L, A) => A.what(L, down('srv-tac01'), M => { const r = A.ssh(M, 'adm-ql01', 'rt-siege01', 'secours', PW.s); return okPriv(r, 15) && r.cmd('configure terminal') && r.cmd('interface GigabitEthernet0/0/3', 15, true); })) },
    { t: 'rt-stade01, serveur absent : secours entre au niveau 15 et configure en SSH', c: safe((L, A) => A.what(L, down('srv-tac01'), M => { const r = A.ssh(M, 'adm-ql01', 'rt-stade01', 'secours', PW.s); return okPriv(r, 15) && r.cmd('configure terminal') && r.cmd('hostname x', 15, true); })) },
    { t: 'Les deux consoles rouvrent avec secours, serveur absent', c: safe((L, A) => A.what(L, down('srv-tac01'), M => ['rt-siege01', 'rt-stade01'].every(n => { const r = A.con(M, n, 'secours', PW.s); return r.ok && r.by.m === 'local'; }))) },
    { t: 'Au retour du serveur : hugo voit la configuration mais n\'y entre pas, quentin peut tout, sur les deux routeurs', c: safe((L, A) => A.what(L, up('srv-tac01'), M => ['rt-siege01', 'rt-stade01'].every(n => { const h = A.ssh(M, 'adm-ql01', n, 'hugo', PW.h), q = A.ssh(M, 'adm-ql01', n, 'quentin', PW.q); return h.cmd('show running-config') && !h.cmd('configure terminal') && !h.cmd('no router eigrp 100', 15, true) && okPriv(q, 15) && q.cmd('configure terminal') && q.cmd('interface Loopback7', 15, true); }))) },
    { t: 'Preuves : secours a passé « configure terminal » en SSH sur les deux routeurs, configurations enregistrées', c: safe((L, A) => ['rt-siege01', 'rt-stade01'].every(n => A.ev(L, 'cmd', e => e.d === n && e.line === 'vty' && e.user === 'secours' && e.cmd === 'configure terminal') && A.saved(L, n))) } ],
  hints: ['Reproduis d\'abord : <code>ssh secours@10.10.255.11</code>, puis <code>configure terminal</code>. « Command authorization failed. » et « % Authorization failed. » ne viennent pas de la même ligne de configuration.',
    'Par SSH, tu ne pourras pas corriger rt-siege01 : la commande qui répare est refusée aussi. Quelle ligne échappe d\'origine à l\'autorisation ? Sa session est ouverte.',
    'Lis <code>show running-config | include aaa</code> sur les deux routeurs. Pour chaque liste, demande-toi : serveur muet, quelle est la méthode suivante ?',
    'rt-siege01 : <code>aaa authorization commands 15 default group ADMIN-TAC local</code>, puis <code>no shutdown</code> sur Gi0/0/3. rt-stade01 : <code>aaa authorization exec default group ADMIN-TAC local</code>, plus la même ligne <code>commands 15</code> et <code>aaa authorization config-commands</code>.'],
  solOrder: ['rt-siege01', 'rt-stade01', 'adm-ql01', 'client-ext', 'srv-tac01'],
  solution: { 'rt-siege01': `enable\nshow running-config | include aaa\nshow ip interface brief\nconfigure terminal\naaa authorization commands 15 default group ADMIN-TAC local\ninterface GigabitEthernet0/0/3\nno shutdown\nend\nwrite memory`,
    'rt-stade01': `enable\nshow running-config | include aaa\nshow aaa method-lists authorization\nconfigure terminal\naaa authorization exec default group ADMIN-TAC local\naaa authorization commands 15 default group ADMIN-TAC local\naaa authorization config-commands\nend\nwrite memory`,
    'adm-ql01': `ssh secours@10.10.255.11\n${PW.s}\nconfigure terminal\nend\nexit\nssh secours@10.10.255.21\n${PW.s}\nconfigure terminal\nend\nexit`, 'client-ext': 'curl -I https://203.0.113.18/', 'srv-tac01': 'systemctl status tac_plus' } },

// ================================================================ 6. CoPP et routage
{ id: 'enactrl-6', n: 6, title: 'Trois voisins sous la pluie', level: 'Avancé', mins: 45, view: 'nb', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'rt-stade01': {}, 'adm-ql01': {} },
  pos: { 'adm-ql01': [70, 170], V99: [180, 170], 'sw-coeur01': [310, 170], 'rt-siege01': [480, 170], INET: [610, 90], 'rt-oper01': [690, 165], 'pc-inconnu': [500, 55], 'rt-stade01': [660, 285] }, seg: { V99: 'VLAN 99', INET: 'Internet' },
  net: { at: '11:15', devs: ['rt-siege01', 'sw-coeur01', 'rt-stade01', 'rt-oper01'], hosts: { 'adm-ql01': ADM, 'pc-inconnu': { ip: '203.0.113.6/28', gw: '203.0.113.2' } },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'sw-coeur01:Vl99'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }, { id: 'W', ends: ['rt-siege01:Gi0/0/2', 'rt-stade01:Gi0/0/0'] }, { id: 'INET', kind: 'lan', ends: ['pc-inconnu', 'rt-oper01:Gi0/0/0', 'rt-siege01:Gi0/0/0'] }],
    adj: [{ pr: 'ospf', a: 'rt-siege01:Gi0/0/1', b: 'sw-coeur01:Te1/1/1' }, { pr: 'eigrp', a: 'rt-siege01:Gi0/0/2', b: 'rt-stade01:Gi0/0/0' }, { pr: 'bgp', a: 'rt-siege01:Gi0/0/0', b: 'rt-oper01:Gi0/0/0', as: [64512, 64700], since: 10617, pps: 20, sz: 400 }],
    routes: { 'rt-siege01': [['10.10.99.0/24', '10.10.254.1', 'Gi0/0/1', 'O'], ['10.10.255.1/32', '10.10.254.1', 'Gi0/0/1', 'O'], ['10.10.255.21/32', '10.10.253.2', 'Gi0/0/2', 'D'], ['0.0.0.0/0', '203.0.113.1', 'Gi0/0/0', 'B']], 'sw-coeur01': [['10.10.255.11/32', '10.10.254.2', 'Te1/1/1', 'O'], ['0.0.0.0/0', '10.10.254.2', 'Te1/1/1', 'O']], 'rt-stade01': [['10.10.0.0/16', '10.10.253.1', 'Gi0/0/0', 'D']] },
    traffic: [{ n: 'inondation ICMP', bad: true, d: 'rt-siege01', i: 'Gi0/0/0', pr: 'icmp', s: '203.0.113.6', dst: '203.0.113.2', pps: 9000, sz: 1000 }, { n: 'rafale UDP', bad: true, d: 'rt-siege01', i: 'Gi0/0/0', pr: 'udp', s: '203.0.113.6', dst: '203.0.113.2', sp: 4444, dp: 9999, pps: 4000, sz: 200 }, { n: 'ssh', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.11', sp: 51000, dp: 22, pps: 30, sz: 120 }],
    journal: [['rt-siege01', '%DUAL-5-NBRCHANGE: EIGRP-IPv4 100: Neighbor 10.10.253.2 (GigabitEthernet0/0/2) is down: holding time expired', 10783], ['rt-siege01', '%BGP-3-NOTIFICATION: sent to neighbor 203.0.113.1 4/0 (hold time expired) 0 bytes', 10617], ['rt-siege01', '%BGP-5-ADJCHANGE: neighbor 203.0.113.1 Down BGP Notification sent', 10617]],
    extra: { 'rt-siege01': 'router eigrp 100\n network 10.10.253.0 0.0.0.3\n!\nrouter ospf 1\n router-id 10.10.255.11\n network 10.10.254.0 0.0.0.3 area 0\n!\nrouter bgp 64512\n neighbor 203.0.113.1 remote-as 64700', 'rt-stade01': 'router eigrp 100\n network 10.10.0.0 0.0.255.255' },
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${itf('GigabitEthernet0/0/0', 'Internet', '203.0.113.2', M28)}${itf('GigabitEthernet0/0/1', 'Vers sw-coeur01', '10.10.254.2', M30)}${itf('GigabitEthernet0/0/2', 'Vers le stade', '10.10.253.1', M30)}ip access-list extended CP-ROUTAGE
 permit ospf any any
 permit eigrp host 10.10.253.9 any
 permit tcp host 203.0.113.14 any eq bgp
 permit tcp host 203.0.113.14 eq bgp any
ip access-list extended CP-GESTION
 permit tcp 10.10.99.0 0.0.0.255 any eq 22
ip access-list extended CP-ICMP
 permit icmp any any
${pol([['CM-ROUTAGE', 'CP-ROUTAGE', 8000, 'drop'], ['CM-GESTION', 'CP-GESTION', 512000, 'drop'], ['CM-ICMP', 'CP-ICMP', 64000, 'drop'], ['class-default', '', 128000, 'drop']])}line vty 0 15
 login local
 transport input ssh`, 'sw-coeur01': COEUR(), 'rt-stade01': `${head('rt-stade01', '10.10.255.21')}${itf('GigabitEthernet0/0/0', 'Vers le siege', '10.10.253.2', M30)}line vty 0 15\n login local\n transport input ssh`, 'rt-oper01': `hostname rt-oper01\n${itf('GigabitEthernet0/0/0', 'Client Aurora', '203.0.113.1', M28)}` } },
  brief: `<p>11 h 15. Thomas : « Plus d'Internet, et le stade ne répond plus. Ça marchait en arrivant ! » Hugo précise : la supervision a vu passer une attaque vers 8 h 15, la même que samedi. Samedi aussi, le stade et Internet étaient tombés, puis revenus à la fin de l'attaque.</p><p>Ondalis a posé vendredi un CoPP « repris du modèle » sur <b>rt-siege01</b>. L'attaque <b>dure toujours</b>.</p>
<ul><li>Voisins attendus : sw-coeur01 en OSPF, rt-stade01 en EIGRP 100 (<code>10.10.253.2</code>), l'opérateur en BGP (<code>203.0.113.1</code>, AS 64700).</li><li>Les trois tiennent <b>pendant</b> l'attaque, même dix fois plus forte, que la session BGP soit ouverte par nous ou par l'opérateur.</li><li>La protection reste : pas de CoPP retiré ni affaibli, pas de route statique.</li><li>Contrôle les compteurs une fois les trois voisins revenus, puis enregistre.</li></ul>`,
  objectives: [
    { t: 'Voisin EIGRP rt-stade01 établi, et son trafic ne perd rien', c: safe((L, A) => A.nb(L, 'rt-siege01', 'eigrp') === 1 && A.loss(L, 'rt-siege01', 'EIGRP rt-stade01') === 0) },
    { t: 'Session BGP établie avec 203.0.113.1, et son trafic ne perd rien', c: safe((L, A) => A.nb(L, 'rt-siege01', 'bgp') === 1 && A.loss(L, 'rt-siege01', 'BGP rt-oper01') === 0) },
    { t: 'Les trois voisins tiennent ensemble sous une attaque dix fois plus forte', c: safe((L, A) => A.what(L, worse(10), M => A.nb(M, 'rt-siege01') === 3)) },
    { t: 'BGP est protégé dans les deux sens : port 179 en destination et en source', c: safe((L, A) => { const d = L.D['rt-siege01'], g = L.adj.find(z => z.pr === 'bgp'), cl = i => X.classFor(L, d, X.adjPk(L, g, g.a, g.b, i)); return [g.a.d, g.b.d].every(i => { const c = cl(i); return c && c.n !== 'class-default' && c.act && c.act.ca === 'transmit' && L.c.cp['rt-siege01'].K[c.n].loss === 0; }); }) },
    { t: 'Le stade et Internet sont joignables par les routes apprises, l\'attaque reste jetée, processeur sous 25 %', c: safe((L, A) => A.flow(L, 'adm-ql01', '10.10.255.21').ok && L.c.rt['rt-siege01'].some(r => r.code === 'B') && noStat(L, 'rt-siege01') && ['inondation ICMP', 'rafale UDP'].every(n => A.loss(L, 'rt-siege01', n) > 0.9 && L.c.cp['rt-siege01'].fl.find(f => f.n === n).cls) && A.cpu(L, 'rt-siege01') < 25) },
    { t: 'Preuves : compteurs du CoPP relus avec trois voisins établis, configuration enregistrée', c: safe((L, A) => A.ev(L, 'show', e => e.d === 'rt-siege01' && e.w === 'cp' && e.nb === 3 && e.cp) && A.saved(L, 'rt-siege01')) } ],
  hints: ['Commence par le journal : <code>show logging</code>. « holding time expired » et « hold time expired » veulent dire que des paquets de voisin <b>n\'arrivent plus au processeur</b>. Puis <code>show policy-map control-plane</code> : qui est vraiment dans CM-ROUTAGE ?',
    '<code>show access-lists CP-ROUTAGE</code> : quelles lignes n\'ont aucun <code>matches</code> ? Compare les adresses avec celles des voisins. Le modèle vient d\'un autre site.',
    'Tout est retombé après ta correction ? Lis le débit offert de CM-ROUTAGE, et celui que <code>police</code> autorise. BGP échange des tables entières, pas seulement des Keepalive.',
    'Dans CP-ROUTAGE : <code>permit eigrp any any</code>, <code>permit tcp host 203.0.113.1 any eq bgp</code>, <code>permit tcp host 203.0.113.1 eq bgp any</code>. Dans COPP-AURORA, <code>class CM-ROUTAGE</code> : <code>police 1000000 conform-action transmit exceed-action transmit</code>.'],
  solOrder: ['rt-siege01', 'rt-stade01', 'adm-ql01'],
  solution: { 'rt-siege01': `enable\nshow logging\nshow ip ospf neighbor\nshow ip eigrp neighbors\nshow ip bgp summary\nshow policy-map control-plane\nshow access-lists CP-ROUTAGE\nconfigure terminal\nno ip access-list extended CP-ROUTAGE\nip access-list extended CP-ROUTAGE\npermit ospf any any\npermit eigrp any any\npermit tcp host 203.0.113.1 any eq bgp\npermit tcp host 203.0.113.1 eq bgp any\nexit\npolicy-map COPP-AURORA\nclass CM-ROUTAGE\npolice 1000000 conform-action transmit exceed-action transmit\nend\nshow ip eigrp neighbors\nshow ip bgp summary\nshow policy-map control-plane input class CM-ROUTAGE\nwrite memory`,
    'rt-stade01': 'enable\nshow ip eigrp neighbors\nshow ip route', 'adm-ql01': 'ping -c 2 10.10.255.21' } },

// ================================================================ 7. CoPP et gestion
{ id: 'enactrl-7', n: 7, title: 'La supervision est aveugle', level: 'Avancé', mins: 45, view: 'cpu', firstWindow: 'topo',
  routers: { 'rt-siege01': {}, 'adm-ql01': {}, 'pc-thomas': {}, mon01: {} },
  pos: { 'adm-ql01': [80, 40], V99: [215, 40], mon01: [80, 122], 'srv-tac01': [80, 204], V20: [215, 163], 'pc-thomas': [80, 288], V10: [215, 288], 'sw-coeur01': [375, 163], 'rt-siege01': [530, 163], INET: [645, 163], 'pc-inconnu': [670, 270] }, seg: { V99: 'VLAN 99', V20: 'VLAN 20', V10: 'VLAN 10', INET: 'Internet' },
  net: { at: '13:30', devs: ['rt-siege01', 'sw-coeur01'], hosts: { 'adm-ql01': ADM, 'pc-thomas': THO, mon01: { ip: '10.10.20.30/24', gw: '10.10.20.1' }, 'srv-tac01': SRVT('10.10.20.49', { '10.10.255.11': KEY }), 'pc-inconnu': { ip: '198.51.100.66/24', gw: '198.51.100.1' } },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'sw-coeur01:Vl99'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'mon01', 'sw-coeur01:Vl20'] }, { id: 'V10', kind: 'lan', ends: ['pc-thomas', 'sw-coeur01:Vl10'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }, { id: 'INET', kind: 'lan', ends: ['pc-inconnu', 'rt-siege01:Gi0/0/0'] }],
    adj: [{ pr: 'ospf', a: 'rt-siege01:Gi0/0/1', b: 'sw-coeur01:Te1/1/1' }], routes: { 'rt-siege01': [['10.10.99.0/24', '10.10.254.1', 'Gi0/0/1'], ['10.10.20.0/24', '10.10.254.1', 'Gi0/0/1'], ['10.10.10.0/24', '10.10.254.1', 'Gi0/0/1'], ['10.10.255.1/32', '10.10.254.1', 'Gi0/0/1']], 'sw-coeur01': [['10.10.255.11/32', '10.10.254.2', 'Te1/1/1'], ['0.0.0.0/0', '10.10.254.2', 'Te1/1/1']] },
    traffic: [{ n: 'balayage SSH', bad: true, d: 'rt-siege01', i: 'Gi0/0/0', pr: 'tcp', s: '198.51.100.66', dst: '198.51.100.1', sp: 40000, dp: 22, pps: 6000, sz: 60 }, { n: 'rafale UDP', bad: true, d: 'rt-siege01', i: 'Gi0/0/0', pr: 'udp', s: '198.51.100.66', dst: '198.51.100.1', sp: 4444, dp: 1900, pps: 2000, sz: 300 }, { n: 'telnet', bad: true, d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.10.35', dst: '10.10.255.11', sp: 51200, dp: 23, pps: 3, sz: 60 },
      { n: 'ssh', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.11', sp: 51000, dp: 22, pps: 30, sz: 120 }, { n: 'https', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.11', sp: 51100, dp: 443, pps: 15, sz: 300 }, { n: 'snmp', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'udp', s: '10.10.20.30', dst: '10.10.255.11', sp: 40100, dp: 161, pps: 20, sz: 150 }, { n: 'tacacs', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.20.49', dst: '10.10.255.11', sp: 49, dp: 52000, ack: true, pps: 2, sz: 120 }],
    extra: { 'rt-siege01': 'router ospf 1\n router-id 10.10.255.11\n network 10.10.0.0 0.0.255.255 area 0' },
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${itf('GigabitEthernet0/0/0', 'Internet', '198.51.100.1', M24)}${itf('GigabitEthernet0/0/1', 'Vers sw-coeur01', '10.10.254.2', M30)}ip http secure-server
ip access-list standard SNMP-MON
 permit 10.10.20.31
snmp-server community Aurora-RO ro SNMP-MON
${TAC1}aaa authentication login default group ADMIN-TAC local
aaa authorization exec default group ADMIN-TAC local
ip access-list extended CP-ROUTAGE
 permit ospf any any
ip access-list extended CP-GESTION
 permit tcp any any range 22 23
 permit tcp 10.10.99.0 0.0.0.255 eq 443 any
 permit udp host 10.10.20.31 any eq snmp
 permit tcp host 10.10.20.49 eq tacacs any
ip access-list extended CP-INDESIRABLE
 permit tcp any any eq telnet
 permit udp any any
${pol([['CM-ROUTAGE', 'CP-ROUTAGE', 512000, 'transmit'], ['CM-GESTION', 'CP-GESTION', 512000, 'drop'], ['CM-INDESIRABLE', 'CP-INDESIRABLE', 8000, 'drop', 'drop'], ['class-default', '', 32000, 'drop']])}${CONS}line vty 0 15
 transport input telnet ssh`, 'sw-coeur01': COEUR() } },
  brief: `<p>13 h 30. Hugo : « <b>mon01</b> ne voit plus rt-siege01 depuis vendredi : que des <i>Timeout</i> en SNMP. » Quentin : « Et moi, une connexion SSH sur cinq aboutit, la page HTTPS du routeur jamais. » Le ping, lui, répond parfaitement.</p>
<ul><li><b>SNMP</b> depuis mon01 (<code>10.10.20.30</code>, qui a changé d'adresse en février) : <code>snmpget -v2c -c Aurora-RO 10.10.255.11 sysUpTime.0</code>.</li><li><b>SSH</b> et <b>HTTPS</b> depuis le VLAN 99, sans aucune perte : <code>ssh quentin@10.10.255.11</code> (<code>${PW.q}</code>), <code>curl -k -I https://10.10.255.11/</code>.</li><li><b>Telnet</b> vers le routeur : jeté en entier par le CoPP, d'où qu'il vienne. Même sort pour l'UDP inconnu.</li><li>Un balayage SSH arrive d'Internet : il ne doit <b>plus rien prendre</b> au débit des administrateurs.</li><li>La politique COPP-AURORA reste appliquée. Prouve chaque accès, puis enregistre.</li></ul>`,
  objectives: [
    { t: 'mon01 obtient une réponse SNMP, sans perte, et l\'UDP inconnu reste jeté en entier', c: safe((L, A) => A.loss(L, 'rt-siege01', 'snmp') === 0 && A.loss(L, 'rt-siege01', 'rafale UDP') === 1 && A.try(L, M => { const S = X.E.session(M, 'mon01'); return /sysUpTimeInstance/.test(X.E.exec(S, 'snmpget -v2c -c Aurora-RO 10.10.255.11 sysUpTime.0').out); })) },
    { t: 'SSH de quentin sans perte, authentifié par TACACS+', c: safe((L, A) => A.loss(L, 'rt-siege01', 'ssh') === 0 && A.loss(L, 'rt-siege01', 'tacacs') === 0 && A.ssh(L, 'adm-ql01', 'rt-siege01', 'quentin', PW.q, { ip: '10.10.255.11' }).by.m === 'group') },
    { t: 'HTTPS depuis le VLAN 99 sans perte', c: safe((L, A) => A.loss(L, 'rt-siege01', 'https') === 0 && A.flow(L, 'adm-ql01', '10.10.255.11', 'tcp', 443).ok) },
    { t: 'Telnet jeté en entier par le CoPP', c: safe((L, A) => { const f = A.fl(L, 'rt-siege01', 'telnet'); return f.loss === 1 && !f.cut && f.cls; }) },
    { t: 'Le balayage SSH n\'est plus dans la classe des administrateurs, et reste limité ; processeur sous 25 %', c: safe((L, A) => { const f = A.fl(L, 'rt-siege01', 'balayage SSH'); return f.cls && f.cls !== A.fl(L, 'rt-siege01', 'ssh').cls && f.loss > 0.9 && A.cpu(L, 'rt-siege01') < 25; }) },
    { t: 'Preuves : SNMP depuis mon01, SSH et HTTPS depuis adm-ql01, configuration enregistrée', c: safe((L, A) => A.ev(L, 'snmp', e => e.d === 'mon01' && e.ok) && A.ev(L, 'login', e => e.user === 'quentin' && e.ok && e.by === 'group') && A.ev(L, 'tcp', e => e.d === 'adm-ql01' && e.port === 443 && e.ok) && A.saved(L, 'rt-siege01') && L.D['rt-siege01'].cp === 'COPP-AURORA') } ],
  hints: ['Prends un protocole à la fois. Pour chacun : dans quelle classe tombe-t-il <b>vraiment</b> ? <code>show policy-map control-plane</code> pour les débits, <code>show access-lists</code> pour les lignes qui comptent.',
    'Une classe d\'administration ne reçoit normalement que quelques dizaines de paquets par seconde. Qui remplit CM-GESTION ? Et la ligne 443 de CP-GESTION : ce port est-il celui de la source ou celui de la destination ?',
    'SNMP : deux barrières ont l\'ancienne adresse de mon01. La première est dans le CoPP. La seconde se lit avec <code>show running-config | include snmp</code>.',
    'CP-GESTION réécrite : <code>permit tcp 10.10.99.0 0.0.0.255 any eq 22</code>, <code>… any eq 443</code>, <code>permit udp host 10.10.20.30 any eq snmp</code>, <code>permit tcp host 10.10.20.49 eq tacacs any</code>. Telnet n\'y figure plus : il tombe dans CM-INDESIRABLE. Et dans SNMP-MON : <code>permit 10.10.20.30</code>.'],
  solOrder: ['rt-siege01', 'mon01', 'adm-ql01', 'pc-thomas'],
  solution: { 'rt-siege01': `enable\nshow policy-map control-plane\nshow access-lists\nshow running-config | include snmp\nconfigure terminal\nno ip access-list extended CP-GESTION\nip access-list extended CP-GESTION\npermit tcp 10.10.99.0 0.0.0.255 any eq 22\npermit tcp 10.10.99.0 0.0.0.255 any eq 443\npermit udp host 10.10.20.30 any eq snmp\npermit tcp host 10.10.20.49 eq tacacs any\nexit\nip access-list standard SNMP-MON\nno 10\npermit 10.10.20.30\nend\nshow policy-map control-plane input class CM-GESTION\nshow processes cpu sorted\nwrite memory`,
    mon01: 'snmpget -v2c -c Aurora-RO 10.10.255.11 sysUpTime.0', 'adm-ql01': `ssh quentin@10.10.255.11\n${PW.q}\nshow users\nexit\ncurl -k -I https://10.10.255.11/`, 'pc-thomas': 'telnet 10.10.255.11' } },

// ================================================================ 8. tout ensemble
{ id: 'enactrl-8', n: 8, title: 'Deux heures avant l\'ouverture', level: 'Avancé', mins: 60, view: 'nb', firstWindow: 'topo',
  routers: { 'rt-siege02': {}, 'rt-stade01': {}, 'adm-ql01': {}, 'client-ext': {}, mon01: {}, 'srv-tac01': {} },
  pos: { 'adm-ql01': [70, 45], V99: [195, 45], mon01: [70, 125], 'srv-tac01': [70, 205], 'srv-rad01': [70, 285], V20: [195, 190], 'sw-coeur01': [325, 150], 'rt-siege02': [480, 150], DMZ: [400, 280], web01: [265, 290], INET: [590, 150], 'rt-oper01': [702, 150], 'pc-inconnu': [560, 45], 'client-ext': [702, 45], 'rt-stade01': [660, 285] }, seg: { V99: 'VLAN 99', V20: 'VLAN 20', DMZ: 'DMZ', INET: 'Internet' },
  net: { at: '16:00', devs: ['rt-siege02', 'sw-coeur01', 'rt-stade01', 'rt-oper01'], hosts: { 'adm-ql01': ADM, mon01: { ip: '10.10.20.30/24', gw: '10.10.20.1' }, 'srv-tac01': SRVT('10.10.20.49', { '10.10.255.12': KEY }), 'srv-rad01': SRVR({ '10.10.255.21': RKEY }), web01: { ip: '203.0.113.34/28', gw: '203.0.113.33', svc: ['tcp/443'] }, 'client-ext': { ip: '198.51.100.50/24', gw: '198.51.100.1' }, 'pc-inconnu': { ip: '203.0.113.6/28', gw: '203.0.113.2' } },
    segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'sw-coeur01:Vl99'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01', 'srv-rad01', 'mon01', 'sw-coeur01:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege02:Gi0/0/1'] }, { id: 'DMZ', kind: 'lan', ends: ['web01', 'rt-siege02:Gi0/0/3'] }, { id: 'W', ends: ['rt-siege02:Gi0/0/2', 'rt-stade01:Gi0/0/0'] }, { id: 'INET', kind: 'lan', ends: ['pc-inconnu', 'rt-oper01:Gi0/0/0', 'rt-siege02:Gi0/0/0'] }, { id: 'EXT', ends: ['client-ext', 'rt-oper01:Gi0/0/1'] }],
    adj: [{ pr: 'ospf', a: 'rt-siege02:Gi0/0/1', b: 'sw-coeur01:Te1/1/1' }, { pr: 'eigrp', a: 'rt-siege02:Gi0/0/2', b: 'rt-stade01:Gi0/0/0' }, { pr: 'bgp', a: 'rt-siege02:Gi0/0/0', b: 'rt-oper01:Gi0/0/0', as: [64512, 64700], since: 1917, pps: 20, sz: 400 }],
    routes: { 'rt-siege02': [['10.10.99.0/24', '10.10.254.1', 'Gi0/0/1', 'O'], ['10.10.20.0/24', '10.10.254.1', 'Gi0/0/1', 'O'], ['10.10.255.1/32', '10.10.254.1', 'Gi0/0/1', 'O'], ['10.10.255.21/32', '10.10.253.2', 'Gi0/0/2', 'D'], ['0.0.0.0/0', '203.0.113.1', 'Gi0/0/0', 'B']], 'sw-coeur01': [['10.10.255.12/32', '10.10.254.2', 'Te1/1/1', 'O'], ['0.0.0.0/0', '10.10.254.2', 'Te1/1/1', 'O']], 'rt-stade01': [['10.10.0.0/16', '10.10.253.1', 'Gi0/0/0', 'D']], 'rt-oper01': [['203.0.113.32/28', '203.0.113.2', 'Gi0/0/0', 'B']] },
    traffic: [{ n: 'inondation ICMP', bad: true, d: 'rt-siege02', i: 'Gi0/0/0', pr: 'icmp', s: '203.0.113.6', dst: '203.0.113.2', pps: 8000, sz: 1000 }, { n: 'rafale UDP', bad: true, d: 'rt-siege02', i: 'Gi0/0/0', pr: 'udp', s: '203.0.113.6', dst: '203.0.113.2', sp: 4444, dp: 9999, pps: 5000, sz: 200 },
      { n: 'ssh', d: 'rt-siege02', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.12', sp: 51000, dp: 22, pps: 30, sz: 120 }, { n: 'snmp', d: 'rt-siege02', i: 'Gi0/0/1', pr: 'udp', s: '10.10.20.30', dst: '10.10.255.12', sp: 40100, dp: 161, pps: 20, sz: 150 }, { n: 'tacacs', d: 'rt-siege02', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.20.49', dst: '10.10.255.12', sp: 49, dp: 52000, ack: true, pps: 2, sz: 120 }],
    journal: [['rt-siege02', '%DUAL-5-NBRCHANGE: EIGRP-IPv4 100: Neighbor 10.10.253.2 (GigabitEthernet0/0/2) is down: holding time expired', 2084], ['rt-siege02', '%BGP-3-NOTIFICATION: sent to neighbor 203.0.113.1 4/0 (hold time expired) 0 bytes', 1917], ['rt-siege02', '%BGP-5-ADJCHANGE: neighbor 203.0.113.1 Down BGP Notification sent', 1917], ['rt-stade01', '%DUAL-5-NBRCHANGE: EIGRP-IPv4 100: Neighbor 10.10.253.1 (GigabitEthernet0/0/0) is down: holding time expired', 2083], ['rt-stade01', '%RADIUS-4-RADIUS_DEAD: RADIUS server 10.10.20.22:1812,1813 is not responding.', 1512]],
    extra: { 'rt-siege02': 'router eigrp 100\n network 10.10.253.0 0.0.0.3\n!\nrouter ospf 1\n router-id 10.10.255.12\n network 10.10.254.0 0.0.0.3 area 0\n!\nrouter bgp 64512\n neighbor 203.0.113.1 remote-as 64700', 'rt-stade01': 'router eigrp 100\n network 10.10.0.0 0.0.255.255' },
    cfg: { 'rt-siege02': `${head('rt-siege02', '10.10.255.12')}${itf('GigabitEthernet0/0/0', 'Internet', '203.0.113.2', M28)}${itf('GigabitEthernet0/0/1', 'Vers sw-coeur01', '10.10.254.2', M30)}${itf('GigabitEthernet0/0/2', 'Vers le stade', '10.10.253.1', M30)}${itf('GigabitEthernet0/0/3', 'DMZ billetterie', '203.0.113.33', M28)}snmp-server community Aurora-RO ro
${TAC1}aaa authentication login default group ADMIN-TAC local none
aaa authorization exec default group ADMIN-TAC
ip access-list extended CP-ROUTAGE
 permit ospf any any
ip access-list extended CP-BGP
 permit tcp host 203.0.113.1 any eq bgp
 permit tcp host 203.0.113.1 eq bgp any
ip access-list extended CP-GESTION
 permit tcp 10.10.99.0 0.0.0.255 any eq 22
 permit udp host 10.10.20.30 any eq snmp
 permit tcp any any eq tacacs
ip access-list extended CP-ICMP
 permit icmp any any
class-map match-all CM-BGP
 match access-group name CP-BGP
 match dscp ef
${pol([['CM-ROUTAGE', 'CP-ROUTAGE', 512000, 'transmit'], ['CM-GESTION', 'CP-GESTION', 512000, 'drop'], ['CM-ICMP', 'CP-ICMP', 64000, 'drop'], ['class-default', '', 64000, 'drop']]).replace(' class CM-GESTION', ' class CM-BGP\n  police 1000000 conform-action transmit exceed-action drop\n class CM-GESTION')}${CONS}`,
      'sw-coeur01': COEUR(), 'rt-oper01': `hostname rt-oper01\n${itf('GigabitEthernet0/0/0', 'Client Aurora', '203.0.113.1', M28)}${itf('GigabitEthernet0/0/1', 'Clients', '198.51.100.1', M24)}`,
      'rt-stade01': `${head('rt-stade01', '10.10.255.21')}${itf('GigabitEthernet0/0/0', 'Vers le siege', '10.10.253.2', M30)}aaa new-model
radius server RAD01
 address ipv4 10.10.20.22 auth-port 1812 acct-port 1813
 key ${RKEY}
aaa group server radius STADE-RAD
 server name RAD01
ip radius source-interface Loopback0
aaa authentication login default group STADE-RAD local
aaa authorization exec default group STADE-RAD local
${CONS}` } },
  brief: `<p>16 h. La vente des places de la finale ouvre à <b>18 h</b>. Depuis 15 h 25, une attaque vise <b>rt-siege02</b>, et tout s'est effondré :</p>
<ul><li>« La billetterie ne répond plus de l'extérieur » (Thomas).</li><li>« Le stade est injoignable, et mon compte RADIUS y est refusé depuis sa console » (Hugo).</li><li>« Sur rt-siege02, je tape mon mot de passe et j'obtiens <code>% Authorization failed.</code> <code>secours</code> aussi » (Quentin).</li><li>« Pendant un essai, j'ai tapé un nom au hasard. J'ai eu <b>le même message</b> que Quentin. C'est normal, ça ? » (Léa).</li></ul>
<p>Rétablis le service <b>sous l'attaque</b>, sans retirer ni affaiblir le CoPP, sans route statique. Voisins de rt-siege02 : sw-coeur01 (OSPF), rt-stade01 (EIGRP 100), <code>203.0.113.1</code> (BGP, AS 64700). SNMP depuis mon01 (communauté <code>Aurora-RO</code>) fonctionne encore : il doit continuer.</p>
<p>quentin <code>${PW.q}</code>, secours <code>${PW.s}</code>. rt-siege02 : <code>10.10.255.12</code>, rt-stade01 : <code>10.10.255.21</code>. Tu as les consoles. Tous les symptômes ne demandent pas une correction.</p>`,
  objectives: [
    { t: 'rt-stade01 est revenu en voisin EIGRP, sans perte, et joignable depuis adm-ql01', c: safe((L, A) => A.nb(L, 'rt-siege02', 'eigrp') === 1 && A.loss(L, 'rt-siege02', 'EIGRP rt-stade01') === 0 && A.flow(L, 'adm-ql01', '10.10.255.21').ok) },
    { t: 'Session BGP établie sans perte : la billetterie répond en HTTPS depuis client-ext', c: safe((L, A) => A.nb(L, 'rt-siege02', 'bgp') === 1 && A.loss(L, 'rt-siege02', 'BGP rt-oper01') === 0 && A.flow(L, 'client-ext', '203.0.113.34', 'tcp', 443).ok) },
    { t: 'rt-siege02 : quentin entre par TACACS+, au niveau 15, sans attente', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'rt-siege02', 'quentin', PW.q); return okPriv(r, 15) && r.by.m === 'group' && r.wait === 0; }) },
    { t: 'rt-stade01 : quentin entre par RADIUS, au niveau 15', c: safe((L, A) => { const r = A.ssh(L, 'adm-ql01', 'rt-stade01', 'quentin', PW.q); return okPriv(r, 15) && r.by.m === 'group'; }) },
    { t: 'rt-siege02, serveur TACACS+ arrêté : secours entre au niveau 15, un nom inconnu est refusé dès l\'authentification', c: safe((L, A) => A.what(L, down('srv-tac01'), M => { const r = A.ssh(M, 'adm-ql01', 'rt-siege02', ...NOBODY); return okPriv(A.ssh(M, 'adm-ql01', 'rt-siege02', 'secours', PW.s), 15) && !r.ok && !r.denied && !r.net; })) },
    { t: 'Les trois voisins, SSH, SNMP et TACACS+ tiennent sous une attaque dix fois plus forte', c: safe((L, A) => A.what(L, worse(10), M => A.nb(M, 'rt-siege02') === 3 && ['ssh', 'snmp', 'tacacs'].every(n => A.loss(M, 'rt-siege02', n) === 0))) },
    { t: 'Protection intacte et services revenus : attaque jetée à plus de 90 %, processeur sous 25 %, aucune route statique', c: safe((L, A) => A.nb(L, 'rt-siege02') === 3 && ['inondation ICMP', 'rafale UDP'].every(n => { const f = A.fl(L, 'rt-siege02', n); return f.cls && f.loss > 0.9; }) && A.cpu(L, 'rt-siege02') < 25 && noStat(L, 'rt-siege02') && noStat(L, 'rt-stade01')) },
    { t: 'Preuves : sessions de quentin sur les deux routeurs, billetterie testée depuis client-ext, rt-siege02 enregistré', c: safe((L, A) => ['rt-siege02', 'rt-stade01'].every(n => A.ev(L, 'login', e => e.d === n && e.user === 'quentin' && e.ok && e.by === 'group')) && A.ev(L, 'tcp', e => e.d === 'client-ext' && e.port === 443 && e.ok) && A.saved(L, 'rt-siege02') && quietDbg(L, 'rt-siege02', 'rt-stade01')) } ],
  hints: ['Dessine les dépendances. Pour joindre son serveur RADIUS, rt-stade01 a besoin d\'une route, donc d\'un voisin EIGRP, donc du processeur de rt-siege02. Commence par le CoPP de rt-siege02.',
    '<code>show policy-map control-plane</code> : une classe est à zéro paquet, et <code>class-default</code> jette presque tout. Qui y tombe alors qu\'il ne devrait pas ? Une class-map <code>match-all</code> exige toutes ses conditions, et le trafic de routage est marqué CS6.',
    'TACACS+ : <code>debug tacacs</code> dit « timed out ». La <b>réponse</b> du serveur vient <b>du</b> port 49. De quel côté CP-GESTION le cherche-t-elle ?',
    'AAA : <code>none</code> en fin de liste accepte un nom inconnu quand le serveur se tait, et l\'autorisation exec n\'a aucun secours. Écris <code>group ADMIN-TAC local</code> dans les deux listes. rt-stade01 n\'a besoin d\'aucune correction.'],
  solOrder: ['rt-siege02', 'rt-stade01', 'adm-ql01', 'client-ext', 'mon01', 'srv-tac01'],
  solution: { 'rt-siege02': `enable\nshow logging\nshow ip eigrp neighbors\nshow ip bgp summary\nshow policy-map control-plane\nshow class-map\nshow access-lists\ndebug tacacs\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nundebug all\nconfigure terminal\nip access-list extended CP-ROUTAGE\npermit eigrp any any\nip access-list extended CP-GESTION\nno permit tcp any any eq tacacs\npermit tcp host 10.10.20.49 eq tacacs any\nexit\nclass-map match-all CM-BGP\nno match dscp ef\nexit\naaa authentication login default group ADMIN-TAC local\naaa authorization exec default group ADMIN-TAC local\nend\nshow policy-map control-plane\nshow ip bgp summary\ntest aaa group ADMIN-TAC quentin ${PW.q} legacy\nshow processes cpu sorted\nwrite memory`,
    'rt-stade01': `enable\nshow ip eigrp neighbors\ntest aaa group STADE-RAD quentin ${PW.q} legacy`, 'adm-ql01': `ssh quentin@10.10.255.12\n${PW.q}\nshow privilege\nexit\nssh quentin@10.10.255.21\n${PW.q}\nshow privilege\nexit`, 'client-ext': 'curl -I https://203.0.113.34/', mon01: 'snmpget -v2c -c Aurora-RO 10.10.255.12 sysUpTime.0', 'srv-tac01': 'tail /var/log/tac_plus/authentication.log' } },
];
G.LABS = LABS;
X.LABS = LABS; X.PW = PW; X.KEY = KEY; X.RKEY = RKEY;
Object.assign(X.LAB = {}, { TAC1, CONS, head, itf, SRVT, SRVR, ADM, HUG, THO, pol, COEUR });
})(typeof window !== 'undefined' ? window : globalThis);

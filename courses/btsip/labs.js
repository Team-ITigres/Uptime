/* Uptime — cours btsip : réseaux de départ, 8 missions et maquettes des mini-terminaux.
   Les objectifs lisent l'état du réseau simulé (réglages, tables de routage, plan) et les observations réellement faites
   (L.ev : ping, tracert, lecture d'une configuration), jamais la forme de la commande tapée. */
(function (G) {
'use strict';
const B = G.BIP, { rt, pc } = B;

// ================================================================ briques communes : le siège d'Aurora
const P6 = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3', 'Gi0/0/4', 'Gi0/0/5'];
const bloc = (n, d, a, x = '') => `interface ${n}\n description ${d}\n ip address ${a}\n no ip proxy-arp\n${x} no shutdown`;
const box = () => rt({ hidden: 'Internet', label: '203.0.113.80', ifs: ['Gi0/0/0'], cfg: 'hostname box\ninterface Gi0/0/0\n ip address 10.10.254.1 255.255.255.0\n no shutdown\ninterface Loopback0\n ip address 203.0.113.80 255.255.255.255\nip route 10.10.0.0 255.255.0.0 10.10.254.2' });
const siege = (plus = '') => rt({ ifs: P6, saved: true, cfg: [bloc('Gi0/0/0', 'Box operateur', '10.10.254.2 255.255.255.0'), bloc('Gi0/0/1', 'Utilisateurs du siege', '10.10.10.1 255.255.255.0'), bloc('Gi0/0/2', 'Serveurs', '10.10.20.1 255.255.255.0'), 'ip route 0.0.0.0 0.0.0.0 10.10.254.1', plus].join('\n') });
const srv = (o = {}) => pc('10.10.20.11', 24, '10.10.20.1', Object.assign({ type: 'serveur', pour: 'fichiers partagés' }, o));
const dnsSrv = () => pc('10.10.20.53', 24, '10.10.20.1', { type: 'serveur', pour: 'noms du réseau' });
const DNS = { 'srv-fichiers.aurora.local': '10.10.20.11', 'srv-dns01.aurora.local': '10.10.20.53', 'imp-accueil.aurora.local': '10.10.10.20', 'www.aurora-sport.fr': '203.0.113.80' };
const segBox = { id: 'box', label: '', p2p: true, ends: ['rt-siege|Gi0/0/0', 'Box|Gi0/0/0'] };
const segU = (...e) => ({ id: 'users', label: 'Utilisateurs', ends: ['rt-siege|Gi0/0/1', ...e] });
const segS = { id: 'serveurs', label: 'Serveurs', ends: ['rt-siege|Gi0/0/2', 'SRV-FICHIERS', 'SRV-DNS01'] };
const N = (nom, cidr, gw, site, usage) => ({ nom, cidr, gw, site, usage, etat: 'utilisé' });
const H = (nom, ip, note = '') => ({ nom, ip, note });
const planBase = (nets = [], hosts = []) => ({
  nets: [N('Utilisateurs du siège', '10.10.10.0/24', '10.10.10.1', 'Siège', 'Postes de bureau et accueil'), N('Serveurs', '10.10.20.0/24', '10.10.20.1', 'Siège', 'Fichiers, annuaire, DNS'), N('Liaison box', '10.10.254.0/24', '10.10.254.1', 'Liaisons', 'Entre rt-siege et la box de l\'opérateur'), ...nets],
  hosts: [H('SRV-FICHIERS', '10.10.20.11', 'Partages de l\'équipe'), H('SRV-DNS01', '10.10.20.53', 'Noms du réseau'), H('IMP-ACCUEIL', '10.10.10.20', 'Hall d\'entrée'), H('PC-ACC01', '10.10.10.57', 'Poste de l\'accueil'), H('PC-COM07', '10.10.10.61', 'Service commercial'), ...hosts],
  log: [{ t: 'Plan créé à partir du relevé des équipements', q: 'Karim' }],
});
const dem = (id, de, service, objet, recu, ...msg) => ({ id, de, service, objet, recu, etat: 'nouvelle', msg, rep: null });
const RTB = `hostname rt-boutique\ninterface Gi0/0/0\n description Liaison vers rt-siege\n ip address 10.10.250.2 255.255.255.0\n no shutdown\ninterface Gi0/0/1\n description LAN boutique\n ip address 10.10.30.1 255.255.255.0\n no shutdown`;
const segLien = { id: 'lien', label: '10.10.250.0/24', p2p: true, ends: ['rt-siege|Gi0/0/3', 'rt-boutique|Gi0/0/0'] };
const net4 = (L, n) => { const e = B.eff(L, n); return e.ip && e.src !== 'double' && e.l ? B.f4(B.net(4, B.p4(e.ip), e.l)) + '/' + e.l : null; };
const last = ip => +ip.split('.')[3];
const FORM = ['PC-FORM01', 'PC-FORM02', 'PC-FORM03', 'PC-FORM04'];
const formOk = (L, n) => { const e = B.eff(L, n); return e.src === 'fixe' && net4(L, n) === '10.10.50.0/24' && e.gw === '10.10.50.1' && last(e.ip) >= 50 && last(e.ip) <= 99; };

G.LABS = [
// =================================================================== 1
{
  id: 'btsip-1', n: 1, title: 'Le poste de l\'accueil est isolé', level: 'Fondation', mins: 15,
  brief: `<p>Ce matin, un technicien d'<b>Ondalis</b> a remis le poste de l'accueil en place. Depuis, <b>PC-ACC01</b> n'imprime plus et n'ouvre plus aucun dossier. Le poste voisin, <b>PC-COM07</b>, fonctionne.</p>
<p>Léa te confie la réparation. Le plan dit : <b>PC-ACC01 = 10.10.10.57</b>, masque <code>255.255.255.0</code>, passerelle <code>10.10.10.1</code>.</p>
<ol><li>Lis la configuration des deux postes et compare.</li><li>Corrige l'adresse de PC-ACC01.</li><li>Prouve que c'est réparé.</li></ol>
<p class="tip">Rien ne peut casser : le bouton de réinitialisation remet la mission à zéro.</p>`,
  routers: { 'PC-ACC01': {}, 'PC-COM07': {} }, firstWindow: 't:PC-ACC01',
  net: () => ({ devs: { 'rt-siege': siege(), Box: box(), 'PC-ACC01': pc('10.10.1.57', 24, '10.10.10.1', { pour: 'accueil' }), 'PC-COM07': pc('10.10.10.61', 24, '10.10.10.1', { pour: 'Thomas, commercial' }), 'IMP-ACCUEIL': pc('10.10.10.20', 24, '10.10.10.1', { type: 'imprimante', pour: 'hall d\'entrée' }), 'SRV-FICHIERS': srv(), 'SRV-DNS01': dnsSrv() },
    segs: [segBox, segU('PC-ACC01', 'PC-COM07', 'IMP-ACCUEIL'), segS], dns: DNS, plan: planBase(), outils: ['postes', 'calc', 'plan', 'fiches'] }),
  topo: { pos: { Box: [70, 60], 'rt-siege': [260, 60], 'SRV-FICHIERS': [610, 40], 'SRV-DNS01': [700, 110], 'PC-ACC01': [120, 235], 'PC-COM07': [270, 245], 'IMP-ACCUEIL': [420, 235] }, segs: { users: [265, 150], serveurs: [460, 75] } },
  objectives: [
    { t: 'Tu as lu la configuration de PC-ACC01 et de PC-COM07', c: L => ['PC-ACC01', 'PC-COM07'].every(d => B.ev(L, 'ipconfig', e => e.d === d) || B.ev(L, 'vu', e => e.d === d)) },
    { t: 'PC-ACC01 porte l\'adresse 10.10.10.57', c: L => B.eff(L, 'PC-ACC01').ip === '10.10.10.57' },
    { t: 'Son masque est 255.255.255.0 et sa passerelle 10.10.10.1', c: (L, a) => a.pc(L, 'PC-ACC01', '10.10.10.57', 24, '10.10.10.1') },
    { t: 'PC-ACC01 joint sa passerelle 10.10.10.1 (ping)', c: (L, a) => a.pinged(L, 'PC-ACC01', '10.10.10.1') },
    { t: 'PC-ACC01 joint l\'imprimante 10.10.10.20 (ping)', c: (L, a) => a.pinged(L, 'PC-ACC01', '10.10.10.20') },
    { t: 'PC-ACC01 joint le serveur de fichiers par son nom, srv-fichiers', c: L => B.ev(L, 'ping', e => e.d === 'PC-ACC01' && e.dst === '10.10.20.11' && e.nom && e.ok) && B.reach(L, 'PC-ACC01', '10.10.20.11') },
  ],
  hints: [
    'Sur chaque poste, tape <code>ipconfig</code> puis Entrée. Compare les deux adresses IPv4, nombre par nombre.',
    'Avec le masque <code>255.255.255.0</code>, les trois premiers nombres désignent le réseau. PC-COM07 est dans <code>10.10.10</code>. Et PC-ACC01 ?',
    'Le technicien a tapé 1 au lieu de 10 dans le troisième nombre. Il faut réécrire l\'adresse complète avec <code>netsh interface ipv4 set address</code>, vu à l\'écran précédent.',
    'La commande : <code>netsh interface ipv4 set address name="Ethernet" static 10.10.10.57 255.255.255.0 10.10.10.1</code>. Dans l\'ordre : la carte, « static » pour une adresse fixe, l\'adresse, le masque, la passerelle. Puis teste avec <code>ping 10.10.10.1</code>, <code>ping 10.10.10.20</code> et <code>ping srv-fichiers</code>.',
  ],
  solution: { 'PC-COM07': 'ipconfig', 'PC-ACC01': 'ipconfig\nping 10.10.10.1\nnetsh interface ipv4 set address name="Ethernet" static 10.10.10.57 255.255.255.0 10.10.10.1\nipconfig /all\nping 10.10.10.1\nping 10.10.10.20\nping srv-fichiers' },
  solOrder: ['PC-COM07', 'PC-ACC01'],
},
// =================================================================== 2
{
  id: 'btsip-2', n: 2, title: 'Quatre postes, quatre adresses impossibles', level: 'Fondation', mins: 25,
  brief: `<p>La salle de formation ouvre à 14 h. Ondalis a laissé une liste d'adresses pour les quatre postes, et <b>aucun ne marche</b> :</p>
<ul><li><b>PC-FORM01</b> : 10.10.50.0 (Windows a refusé)</li><li><b>PC-FORM02</b> : 10.10.50.255 (Windows a refusé)</li><li><b>PC-FORM03</b> : 10.10.50.20</li><li><b>PC-FORM04</b> : 10.10.5.104</li></ul>
<p>Le réseau de la salle est <code>10.10.50.0/24</code>, sa passerelle <code>10.10.50.1</code>. Donne à chaque poste une adresse libre, conforme aux règles d'Aurora (page <b>Règles</b> du plan : postes à adresse fixe), réserve-la dans le plan, puis réponds à Hugo.</p>
<p>Tu peux régler les postes au terminal ou dans <b>Postes à distance</b>.</p>`,
  routers: { 'PC-FORM01': {}, 'PC-FORM02': {}, 'PC-FORM03': {}, 'PC-FORM04': {} }, firstWindow: 'c:fiches',
  net: () => ({ devs: { 'rt-siege': siege(bloc('Gi0/0/4', 'Salle de formation', '10.10.50.1 255.255.255.0')), Box: box(), 'PC-FORM01': pc(null, null, null, { pour: 'salle de formation' }), 'PC-FORM02': pc(null, null, null, { pour: 'salle de formation' }), 'PC-FORM03': pc('10.10.50.20', 24, '10.10.50.1', { pour: 'salle de formation', t: 1 }), 'PC-FORM04': pc('10.10.5.104', 24, '10.10.50.1', { pour: 'salle de formation' }), 'IMP-FORM': pc('10.10.50.20', 24, '10.10.50.1', { type: 'imprimante', pour: 'salle de formation' }), 'SRV-FICHIERS': srv(), 'SRV-DNS01': dnsSrv() },
    segs: [segBox, { id: 'form', label: 'Formation', ends: ['rt-siege|Gi0/0/4', ...FORM, 'IMP-FORM'] }, segS], dns: DNS, plan: planBase([N('Salle de formation', '10.10.50.0/24', '10.10.50.1', 'Siège', 'Quatre postes et une imprimante')], [H('IMP-FORM', '10.10.50.20', 'Imprimante de la salle')]), outils: ['fiches', 'postes', 'plan', 'calc'],
    demandes: [dem('D-1042', 'Hugo', 'Centre de services', 'Salle de formation : aucun poste ne marche', 'aujourd\'hui, 9 h 12', 'Salut ! La formation commence à 14 h et les quatre postes refusent de se connecter. J\'ai suivi la liste laissée par le prestataire, à la lettre.', 'Deux postes affichent un refus quand je tape l\'adresse. Le troisième l\'accepte puis annonce un conflit. Le quatrième l\'accepte, mais rien ne marche.', 'Tu peux regarder ? Et m\'expliquer simplement, que je puisse le redire à la formatrice.')] }),
  topo: { pos: { Box: [70, 55], 'rt-siege': [250, 55], 'SRV-FICHIERS': [600, 40], 'SRV-DNS01': [695, 110], 'PC-FORM01': [80, 240], 'PC-FORM02': [215, 245], 'PC-FORM03': [350, 245], 'PC-FORM04': [485, 245], 'IMP-FORM': [620, 235] }, segs: { form: [300, 155], serveurs: [450, 70] } },
  objectives: [
    ...FORM.map(n => ({ t: `${n} a une adresse libre entre 10.10.50.50 et 10.10.50.99, masque /24, passerelle 10.10.50.1`, c: L => formOk(L, n) })),
    { t: 'Les quatre postes joignent le serveur de fichiers 10.10.20.11', c: (L, a) => FORM.every(n => formOk(L, n) && a.reach(L, n, '10.10.20.11')) },
    { t: 'Les quatre adresses sont réservées dans le plan, au bon nom', c: L => FORM.every(n => L.D.plan.hosts.some(h => h.nom === n && h.ip === B.eff(L, n).ip)) },
    { t: 'La demande de Hugo a reçu une réponse claire, et elle est résolue', c: L => L.D.demandes[0].etat === 'résolue' },
  ],
  hints: [
    'Prends chaque adresse de la liste et demande-toi : est-ce la première du réseau ? la dernière ? déjà prise ? dans le bon réseau ? La <b>Calculette</b> répond pour les deux premières, le <b>Plan</b> pour la troisième.',
    'Dans le plan, page <b>Règles</b> : les postes à adresse fixe vont de .50 à .99. Page <b>Réseaux</b>, ouvre « Salle de formation » : les cases libres sont cliquables.',
    'Exemple pour le premier poste : 10.10.50.51, masque 255.255.255.0, passerelle 10.10.50.1. Pour les suivants, avance d\'une adresse : deux postes ne partagent jamais la même.',
    'Au terminal de PC-FORM01 : <code>netsh interface ipv4 set address name="Ethernet" static 10.10.50.51 255.255.255.0 10.10.50.1</code> (carte, adresse fixe, masque, passerelle). Même commande avec .52, .53 et .54 sur les autres. Ensuite, réserve chaque adresse dans <b>Plan d\'adressage › Adresses</b>, puis réponds dans <b>Demandes</b> : ce que tu as changé, comment tu l\'as testé, quoi faire si ça revient.',
  ],
  solution: Object.fromEntries(FORM.map((n, i) => [n, `ipconfig /all\nnetsh interface ipv4 set address name="Ethernet" static 10.10.50.5${i + 1} 255.255.255.0 10.10.50.1\nping 10.10.50.1\nping 10.10.20.11` + (i === 3 ? '\narp -a' : '')])),
  solutionSteps: ['Règle PC-FORM01 à PC-FORM04 sur 10.10.50.51 à 10.10.50.54, masque 255.255.255.0, passerelle 10.10.50.1, au terminal ou dans <b>Postes à distance</b>.', 'Dans <b>Plan d\'adressage › Adresses</b>, réserve les quatre adresses au nom de chaque poste.', 'Dans <b>Demandes</b>, ouvre D-1042 et réponds : adresses changées, test fait, conduite à tenir.'],
  solve(L) { FORM.forEach((n, i) => { B.setHost(L, n, { ip: `10.10.50.5${i + 1}`, l: 24, gw: '10.10.50.1' }); B.hostAdd(L, { nom: n, ip: `10.10.50.5${i + 1}`, note: 'Salle de formation' }); }); B.repondre(L, 'D-1042', 'J\'ai corrigé les quatre postes : les adresses de la liste étaient réservées, déjà prises ou fausses. J\'ai testé chaque poste, ils ouvrent les dossiers partagés. Si un message de conflit revient, appelle-moi avant de changer l\'adresse.'); },
},
// =================================================================== 3
{
  id: 'btsip-3', n: 3, title: 'Joindre l\'autre côté du routeur', level: 'Intermédiaire', mins: 20,
  brief: `<p>Deux pannes bizarres au siège, signalées le même jour :</p>
<ul><li><b>PC-PHOTO01</b> imprime très bien dans le hall, mais n'a ni Internet ni serveur de fichiers.</li><li><b>PC-COMPTA02</b> a Internet, imprime, mais ne joint pas le serveur <code>10.10.20.11</code>.</li></ul>
<p>Dans les deux cas, l'adresse du poste est <b>bonne</b>. Trouve le réglage fautif de chacun en lisant sa table de routage, corrige-le, puis prouve le résultat. Les bonnes valeurs du siège : masque <code>255.255.255.0</code>, passerelle <code>10.10.10.1</code>.</p>`,
  routers: { 'PC-PHOTO01': {}, 'PC-COMPTA02': {} }, firstWindow: 't:PC-PHOTO01',
  net: () => ({ devs: { 'rt-siege': siege(), Box: box(), 'PC-PHOTO01': pc('10.10.10.72', 24, '10.10.10.254', { pour: 'service photo' }), 'PC-COMPTA02': pc('10.10.10.83', 16, '10.10.10.1', { pour: 'comptabilité' }), 'IMP-ACCUEIL': pc('10.10.10.20', 24, '10.10.10.1', { type: 'imprimante', pour: 'hall d\'entrée' }), 'SRV-FICHIERS': srv(), 'SRV-DNS01': dnsSrv() },
    segs: [segBox, segU('PC-PHOTO01', 'PC-COMPTA02', 'IMP-ACCUEIL'), segS], dns: DNS, plan: planBase([], [H('PC-PHOTO01', '10.10.10.72', 'Service photo'), H('PC-COMPTA02', '10.10.10.83', 'Comptabilité')]), outils: ['postes', 'calc', 'plan', 'fiches'] }),
  topo: { pos: { Box: [70, 60], 'rt-siege': [260, 60], 'SRV-FICHIERS': [610, 40], 'SRV-DNS01': [700, 110], 'PC-PHOTO01': [120, 235], 'PC-COMPTA02': [270, 245], 'IMP-ACCUEIL': [420, 235] }, segs: { users: [265, 150], serveurs: [460, 75] } },
  objectives: [
    { t: 'Tu as lu la table de routage des deux postes (route print)', c: L => ['PC-PHOTO01', 'PC-COMPTA02'].every(d => B.ev(L, 'route', e => e.d === d)) },
    { t: 'PC-PHOTO01 a la bonne passerelle, sans changer d\'adresse', c: (L, a) => a.pc(L, 'PC-PHOTO01', '10.10.10.72', 24, '10.10.10.1') },
    { t: 'PC-COMPTA02 a le bon masque, sans changer d\'adresse', c: (L, a) => a.pc(L, 'PC-COMPTA02', '10.10.10.83', 24, '10.10.10.1') },
    { t: 'PC-PHOTO01 joint le site 203.0.113.80 sur Internet (ping)', c: (L, a) => a.pinged(L, 'PC-PHOTO01', '203.0.113.80') },
    { t: 'PC-COMPTA02 joint le serveur 10.10.20.11 (ping)', c: (L, a) => a.pinged(L, 'PC-COMPTA02', '10.10.20.11') },
    { t: 'Tu as suivi le chemin de PC-PHOTO01 vers 203.0.113.80 (tracert)', c: L => B.ev(L, 'trace', e => e.d === 'PC-PHOTO01' && e.dst === '203.0.113.80' && e.ok) },
  ],
  hints: [
    'Lance <code>route print -4</code> sur chaque poste. La ligne <code>0.0.0.0</code> donne la passerelle. La ligne « On-link » du réseau dit ce que le poste croit avoir comme voisins.',
    'PC-PHOTO01 envoie tout vers 10.10.10.254. Quelqu\'un porte-t-il cette adresse ? PC-COMPTA02, lui, croit que <code>10.10.0.0</code> masque <code>255.255.0.0</code> est son réseau : que fait-il pour joindre 10.10.20.11 ?',
    'Avec un masque trop court, PC-COMPTA02 cherche le serveur comme un voisin, par ARP, au lieu de passer par le routeur. Il faut un masque /24. Pour PC-PHOTO01, seule la passerelle change.',
    'Sur PC-PHOTO01 : <code>netsh interface ipv4 set address name="Ethernet" static 10.10.10.72 255.255.255.0 10.10.10.1</code>. Sur PC-COMPTA02, la même avec <code>10.10.10.83</code>. La commande réécrit les trois valeurs d\'un coup : garde l\'adresse, corrige le reste. Termine par <code>ping</code> et <code>tracert 203.0.113.80</code>.',
  ],
  solution: { 'PC-PHOTO01': 'ipconfig\nroute print -4\nping 10.10.10.254\nnetsh interface ipv4 set address name="Ethernet" static 10.10.10.72 255.255.255.0 10.10.10.1\nping 10.10.10.1\nping 203.0.113.80\ntracert 203.0.113.80', 'PC-COMPTA02': 'netsh interface ipv4 show config\nroute print -4\nping 10.10.20.11\nnetsh interface ipv4 set address name="Ethernet" static 10.10.10.83 255.255.255.0 10.10.10.1\nroute print -4\nping 10.10.20.11\ntracert 10.10.20.11' },
  solOrder: ['PC-PHOTO01', 'PC-COMPTA02'],
},
// =================================================================== 4
{
  id: 'btsip-4', n: 4, title: 'Mettre en service le routeur de la boutique', level: 'Intermédiaire', mins: 25,
  brief: `<p>La boutique vivait derrière sa petite box. Karim veut la relier au siège : un routeur neuf vient d'être branché, <b>vide</b>. Son terminal affiche <code>Router&gt;</code>.</p>
<ul><li>Nom : <b>rt-boutique</b></li><li>Port <code>GigabitEthernet0/0/1</code>, côté boutique : <code>10.10.30.1</code>, masque <code>255.255.255.0</code></li><li>Port <code>GigabitEthernet0/0/0</code>, vers le siège : <code>10.10.250.2</code>, masque <code>255.255.255.0</code></li><li>Une description sur chaque port, en français et sans accent</li><li>La configuration enregistrée</li></ul>
<p>Le siège a déjà préparé son côté : <code>10.10.250.1</code>. La caisse <b>CAISSE-BOUT01</b> est réglée et attend sa passerelle.</p>`,
  routers: { 'rt-boutique': {}, 'CAISSE-BOUT01': {} }, firstWindow: 't:rt-boutique',
  net: () => ({ devs: { 'rt-siege': siege(bloc('Gi0/0/3', 'Liaison vers rt-boutique', '10.10.250.1 255.255.255.0')), 'rt-boutique': rt(), Box: box(), 'CAISSE-BOUT01': pc('10.10.30.11', 24, '10.10.30.1', { pour: 'caisse principale' }), 'PC-VENTE01': pc('10.10.30.21', 24, '10.10.30.1', { pour: 'vendeurs' }), 'SRV-FICHIERS': srv(), 'SRV-DNS01': dnsSrv() },
    segs: [segBox, segLien, { id: 'bout', label: 'Boutique', ends: ['rt-boutique|Gi0/0/1', 'CAISSE-BOUT01', 'PC-VENTE01'] }, segS], dns: DNS, plan: planBase([N('Boutique', '10.10.30.0/24', '10.10.30.1', 'Boutique', 'Caisses et vendeurs'), N('Liaison siège boutique', '10.10.250.0/24', '', 'Liaisons', 'Entre rt-siege et rt-boutique')], [H('CAISSE-BOUT01', '10.10.30.11', 'Caisse principale'), H('PC-VENTE01', '10.10.30.21', 'Vendeurs')]), outils: ['plan', 'calc', 'postes', 'fiches'] }),
  topo: { pos: { Box: [70, 60], 'rt-siege': [240, 60], 'rt-boutique': [500, 60], 'SRV-FICHIERS': [120, 235], 'SRV-DNS01': [260, 245], 'CAISSE-BOUT01': [430, 240], 'PC-VENTE01': [590, 240] }, segs: { bout: [505, 155], serveurs: [200, 155] } },
  objectives: [
    { t: 'Le routeur s\'appelle rt-boutique', c: L => B.dev(L, 'rt-boutique').host === 'rt-boutique' },
    { t: 'Port 0/0/1 actif avec 10.10.30.1, masque 255.255.255.0', c: (L, a) => a.rif(L, 'rt-boutique', 'Gi0/0/1', '10.10.30.1', 24) },
    { t: 'Port 0/0/0 actif avec 10.10.250.2, masque 255.255.255.0', c: (L, a) => a.rif(L, 'rt-boutique', 'Gi0/0/0', '10.10.250.2', 24) },
    { t: 'Chaque port utilisé a une description', c: L => ['Gi0/0/0', 'Gi0/0/1'].every(i => B.dev(L, 'rt-boutique').ifs[i].desc.length > 2) },
    { t: 'La caisse joint sa passerelle 10.10.30.1 (ping)', c: (L, a) => a.pinged(L, 'CAISSE-BOUT01', '10.10.30.1') },
    { t: 'Le routeur joint celui du siège, 10.10.250.1 (ping)', c: (L, a) => a.pinged(L, 'rt-boutique', '10.10.250.1') },
    { t: 'La configuration est enregistrée', c: (L, a) => a.saved(L, 'rt-boutique') && a.rif(L, 'rt-boutique', 'Gi0/0/1', '10.10.30.1', 24) },
  ],
  hints: [
    'Regarde l\'invite : <code>&gt;</code> on regarde, <code>#</code> on administre, <code>(config)#</code> on règle. Il faut deux commandes pour passer du premier au troisième.',
    'Pour chaque port : entrer dedans, le décrire, lui donner son adresse, l\'allumer. Un port de routeur neuf est <b>éteint</b>.',
    'Les commandes : <code>hostname</code>, <code>interface g0/0/1</code>, <code>description</code>, <code>ip address</code>, <code>no shutdown</code>. Vérifie avec <code>show ip interface brief</code> : les deux ports doivent afficher « up up ».',
    'Tape : <code>enable</code>, <code>configure terminal</code>, <code>hostname rt-boutique</code>, <code>interface g0/0/1</code>, <code>description LAN boutique</code> (LAN : réseau local), <code>ip address 10.10.30.1 255.255.255.0</code>, <code>no shutdown</code>. Recommence avec <code>interface g0/0/0</code> et <code>ip address 10.10.250.2 255.255.255.0</code>. Sors avec <code>end</code>, teste avec <code>ping</code> (« ! » : une réponse, « . » : un silence), puis <code>copy running-config startup-config</code> et Entrée : la configuration survivra à une coupure de courant.',
  ],
  solution: { 'rt-boutique': 'enable\nshow ip interface brief\nconfigure terminal\nhostname rt-boutique\ninterface g0/0/1\ndescription LAN boutique\nip address 10.10.30.1 255.255.255.0\nno shutdown\nexit\ninterface g0/0/0\ndescription Liaison vers rt-siege\nip address 10.10.250.2 255.255.255.0\nno shutdown\nend\nshow ip interface brief\nping 10.10.250.1\ncopy running-config startup-config\n\nshow startup-config', 'CAISSE-BOUT01': 'ipconfig\nping 10.10.30.1\narp -a' },
  solOrder: ['rt-boutique', 'CAISSE-BOUT01'],
},
// =================================================================== 5
{
  id: 'btsip-5', n: 5, title: 'Des routes dans les deux sens', level: 'Intermédiaire', mins: 25,
  brief: `<p>Les deux routeurs se voient, mais la caisse ne joint toujours ni le serveur du siège, ni Internet. Karim précise :</p>
<ul><li>depuis la boutique, <b>tout</b> ce qui n'est pas local doit partir vers le siège ;</li><li>un technicien d'Ondalis a déjà posé une route sur <b>rt-siege</b>. « Elle est bonne, promis. »</li></ul>
<p>Fais dialoguer <b>CAISSE-BOUT01</b> avec <code>10.10.20.11</code> et avec <code>203.0.113.80</code>, sans laisser de route inutile, et enregistre les deux routeurs.</p>`,
  routers: { 'rt-boutique': {}, 'rt-siege': {}, 'CAISSE-BOUT01': {} }, firstWindow: 't:CAISSE-BOUT01',
  net: () => ({ devs: { 'rt-siege': siege(bloc('Gi0/0/3', 'Liaison vers rt-boutique', '10.10.250.1 255.255.255.0') + '\nip route 10.10.30.0 255.255.255.0 10.10.250.9'), 'rt-boutique': rt({ cfg: RTB, saved: true }), Box: box(), 'CAISSE-BOUT01': pc('10.10.30.11', 24, '10.10.30.1', { pour: 'caisse principale' }), 'PC-VENTE01': pc('10.10.30.21', 24, '10.10.30.1', { pour: 'vendeurs' }), 'SRV-FICHIERS': srv(), 'SRV-DNS01': dnsSrv() },
    segs: [segBox, segLien, { id: 'bout', label: 'Boutique', ends: ['rt-boutique|Gi0/0/1', 'CAISSE-BOUT01', 'PC-VENTE01'] }, segS], dns: DNS, plan: planBase([N('Boutique', '10.10.30.0/24', '10.10.30.1', 'Boutique', 'Caisses et vendeurs'), N('Liaison siège boutique', '10.10.250.0/24', '', 'Liaisons', 'rt-siege en .1, rt-boutique en .2')], [H('CAISSE-BOUT01', '10.10.30.11', 'Caisse principale'), H('PC-VENTE01', '10.10.30.21', 'Vendeurs')]), outils: ['calc', 'plan', 'postes', 'fiches'] }),
  topo: { pos: { Box: [70, 60], 'rt-siege': [240, 60], 'rt-boutique': [500, 60], 'SRV-FICHIERS': [120, 235], 'SRV-DNS01': [260, 245], 'CAISSE-BOUT01': [430, 240], 'PC-VENTE01': [590, 240] }, segs: { bout: [505, 155], serveurs: [200, 155] } },
  objectives: [
    { t: 'rt-boutique envoie tout ce qui n\'est pas local vers 10.10.250.1', c: (L, a) => a.route(L, 'rt-boutique', '0.0.0.0', 0, '10.10.250.1') },
    { t: 'rt-siege connaît 10.10.30.0/24 par rt-boutique (10.10.250.2)', c: (L, a) => a.route(L, 'rt-siege', '10.10.30.0', 24, '10.10.250.2') },
    { t: 'La mauvaise route d\'Ondalis a disparu de rt-siege', c: L => !B.dev(L, 'rt-siege').st.some(s => s.nh === '10.10.250.9') },
    { t: 'La caisse joint le serveur 10.10.20.11 (ping)', c: (L, a) => a.pinged(L, 'CAISSE-BOUT01', '10.10.20.11') },
    { t: 'La caisse atteint 203.0.113.80, chemin vérifié avec tracert', c: L => B.ev(L, 'trace', e => e.d === 'CAISSE-BOUT01' && e.dst === '203.0.113.80' && e.ok) && B.reach(L, 'CAISSE-BOUT01', '203.0.113.80') },
    { t: 'Les deux routeurs sont enregistrés, avec leurs routes', c: (L, a) => a.saved(L, 'rt-boutique') && a.saved(L, 'rt-siege') && a.route(L, 'rt-boutique', '0.0.0.0', 0) && a.route(L, 'rt-siege', '10.10.30.0', 24, '10.10.250.2') },
  ],
  hints: [
    'Un ping réussi, c\'est un aller <b>et</b> un retour. Regarde <code>show ip route</code> sur les deux routeurs (avec static à la fin, seulement les routes posées à la main) : chacun connaît-il le réseau de l\'autre ?',
    'Sur rt-boutique, une seule ligne suffit : la route par défaut, <code>0.0.0.0 0.0.0.0</code>. Sur rt-siege, regarde le prochain saut de la route d\'Ondalis : quel appareil porte cette adresse ?',
    'Le prochain saut est l\'adresse du routeur <b>d\'en face</b>. Vu du siège, c\'est 10.10.250.2, pas .9. Pour retirer une ligne, on la retape avec <code>no</code> devant.',
    'rt-boutique : <code>ip route 0.0.0.0 0.0.0.0 10.10.250.1</code> (« n\'importe quelle destination, passe par le siège »). rt-siege : <code>no ip route 10.10.30.0 255.255.255.0 10.10.250.9</code>, puis <code>ip route 10.10.30.0 255.255.255.0 10.10.250.2</code> (« pour la boutique, passe par rt-boutique »). Sur chacun : <code>end</code>, <code>write memory</code>. Puis, sur la caisse : <code>ping 10.10.20.11</code> et <code>tracert 203.0.113.80</code>.',
  ],
  solution: { 'rt-boutique': 'enable\nshow ip route\nconfigure terminal\nip route 0.0.0.0 0.0.0.0 10.10.250.1\nend\nshow ip route static\nwrite memory', 'rt-siege': 'enable\nshow ip route\nshow running-config | include ip route\nping 10.10.250.9\nconfigure terminal\nno ip route 10.10.30.0 255.255.255.0 10.10.250.9\nip route 10.10.30.0 255.255.255.0 10.10.250.2\nend\nshow ip route static\nping 10.10.30.11\nwrite memory', 'CAISSE-BOUT01': 'ping 10.10.30.1\nping 10.10.20.11\ntracert 10.10.20.11\ntracert 203.0.113.80' },
  solOrder: ['rt-boutique', 'rt-siege', 'CAISSE-BOUT01'],
},
// =================================================================== 6
{
  id: 'btsip-6', n: 6, title: 'Découper le réseau de la boutique', level: 'Avancé', mins: 35,
  brief: `<p>Caisses, vendeurs et écrans clients partagent le même réseau. Karim veut les séparer : un écran en libre accès n'a rien à faire à côté des caisses. Les trois switchs sont câblés, chacun sur son port de <b>rt-boutique</b>.</p>
<p>Découpe <code>10.10.30.0/24</code> en <b>quatre morceaux égaux</b>, dans l'ordre :</p>
<ul><li>1er morceau : <b>caisses</b>, port 0/0/1</li><li>2e : <b>vendeurs</b>, port 0/0/2</li><li>3e : <b>écrans clients</b>, port 0/0/3</li><li>4e : <b>réserve</b>, dans le plan seulement</li></ul>
<p>Le routeur prend toujours la première adresse de machine du morceau. Règle les appareils, mets le plan à jour (la ligne « Boutique » en /24 doit laisser place aux quatre morceaux), enregistre.</p>`,
  routers: { 'rt-boutique': {}, 'CAISSE-BOUT01': {}, 'CAISSE-BOUT02': {}, 'PC-VENTE01': {}, 'BORNE-CLIENT01': {} }, firstWindow: 'c:calc',
  net: () => ({ devs: { 'rt-siege': siege(bloc('Gi0/0/3', 'Liaison vers rt-boutique', '10.10.250.1 255.255.255.0') + '\nip route 10.10.30.0 255.255.255.0 10.10.250.2'), 'rt-boutique': rt({ cfg: RTB + '\nip route 0.0.0.0 0.0.0.0 10.10.250.1', saved: true }), Box: box(), 'CAISSE-BOUT01': pc('10.10.30.11', 24, '10.10.30.1', { pour: 'caisse principale' }), 'CAISSE-BOUT02': pc('10.10.30.12', 24, '10.10.30.1', { pour: 'caisse du fond' }), 'PC-VENTE01': pc('10.10.30.21', 24, '10.10.30.1', { pour: 'vendeurs' }), 'BORNE-CLIENT01': pc('10.10.30.31', 24, '10.10.30.1', { pour: 'écran en libre accès' }), 'SRV-FICHIERS': srv(), 'SRV-DNS01': dnsSrv() },
    segs: [segBox, segLien, { id: 'caisses', label: 'Caisses', ends: ['rt-boutique|Gi0/0/1', 'CAISSE-BOUT01', 'CAISSE-BOUT02'] }, { id: 'vente', label: 'Vendeurs', ends: ['rt-boutique|Gi0/0/2', 'PC-VENTE01'] }, { id: 'clients', label: 'Écrans clients', ends: ['rt-boutique|Gi0/0/3', 'BORNE-CLIENT01'] }, segS], dns: DNS, plan: planBase([N('Boutique', '10.10.30.0/24', '10.10.30.1', 'Boutique', 'Tout mélangé'), N('Liaison siège boutique', '10.10.250.0/24', '', 'Liaisons', 'rt-siege en .1, rt-boutique en .2')], [H('CAISSE-BOUT01', '10.10.30.11', 'Caisse principale'), H('CAISSE-BOUT02', '10.10.30.12', 'Caisse du fond')]), outils: ['calc', 'plan', 'postes', 'fiches'] }),
  topo: { pos: { Box: [55, 60], 'rt-siege': [175, 60], 'rt-boutique': [430, 60], 'SRV-FICHIERS': [65, 235], 'SRV-DNS01': [172, 245], 'CAISSE-BOUT01': [300, 240], 'CAISSE-BOUT02': [428, 240], 'PC-VENTE01': [550, 240], 'BORNE-CLIENT01': [675, 240] }, segs: { caisses: [345, 160], vente: [510, 160], clients: [660, 130], serveurs: [140, 155] } },
  objectives: [
    { t: 'Port 0/0/1 : première adresse du 1er morceau, bon masque', c: (L, a) => a.rif(L, 'rt-boutique', 'Gi0/0/1', '10.10.30.1', 26) },
    { t: 'Port 0/0/2 : première adresse du 2e morceau, actif', c: (L, a) => a.rif(L, 'rt-boutique', 'Gi0/0/2', '10.10.30.65', 26) },
    { t: 'Port 0/0/3 : première adresse du 3e morceau, actif', c: (L, a) => a.rif(L, 'rt-boutique', 'Gi0/0/3', '10.10.30.129', 26) },
    { t: 'Les deux caisses gardent leur adresse, avec le nouveau masque', c: (L, a) => a.pc(L, 'CAISSE-BOUT01', '10.10.30.11', 26, '10.10.30.1') && a.pc(L, 'CAISSE-BOUT02', '10.10.30.12', 26, '10.10.30.1') },
    { t: 'PC-VENTE01 est dans le 2e morceau et joint le serveur 10.10.20.11', c: (L, a) => net4(L, 'PC-VENTE01') === '10.10.30.64/26' && B.eff(L, 'PC-VENTE01').gw === '10.10.30.65' && a.reach(L, 'PC-VENTE01', '10.10.20.11') },
    { t: 'BORNE-CLIENT01 est dans le 3e morceau et joint 203.0.113.80', c: (L, a) => net4(L, 'BORNE-CLIENT01') === '10.10.30.128/26' && B.eff(L, 'BORNE-CLIENT01').gw === '10.10.30.129' && a.reach(L, 'BORNE-CLIENT01', '203.0.113.80') },
    { t: 'Le plan contient les quatre morceaux, et plus la ligne en /24', c: (L, a) => ['0', '64', '128', '192'].every(x => a.planNet(L, `10.10.30.${x}/26`)) && !a.planNet(L, '10.10.30.0/24') },
    { t: 'rt-boutique est enregistré avec ses trois réseaux', c: (L, a) => a.saved(L, 'rt-boutique') && a.rif(L, 'rt-boutique', 'Gi0/0/3', '10.10.30.129', 26) },
  ],
  hints: [
    'Quatre morceaux : combien de bits faut-il emprunter ? La page <b>Découper</b> de la calculette montre les débuts de chaque morceau. Vérifie d\'abord sur papier.',
    'Deux bits empruntés : /24 devient /26, soit <code>255.255.255.192</code>, avec un pas de 64. Les morceaux commencent à 0, 64, 128 et 192. Première machine : le début plus un.',
    'Commence par raccourcir le réseau du port 0/0/1. Sinon, IOS refuse les autres ports : « overlaps ». Pour le plan : modifie la ligne « Boutique » en <code>10.10.30.0/26</code>, puis ajoute les trois autres.',
    'rt-boutique : <code>interface g0/0/1</code>, <code>ip address 10.10.30.1 255.255.255.192</code>, puis <code>interface g0/0/2</code>, <code>ip address 10.10.30.65 255.255.255.192</code>, <code>no shutdown</code>, puis <code>interface g0/0/3</code>, <code>ip address 10.10.30.129 255.255.255.192</code>, <code>no shutdown</code>, <code>end</code>, <code>write memory</code>. Postes : <code>netsh interface ipv4 set address name="Ethernet" static 10.10.30.75 255.255.255.192 10.10.30.65</code> pour PC-VENTE01, <code>10.10.30.139</code> et la passerelle <code>10.10.30.129</code> pour la borne. Les caisses changent seulement de masque.',
  ],
  solution: { 'rt-boutique': 'enable\nshow ip interface brief\nconfigure terminal\ninterface g0/0/1\ndescription Caisses\nip address 10.10.30.1 255.255.255.192\ninterface g0/0/2\ndescription Vendeurs\nip address 10.10.30.65 255.255.255.192\nno shutdown\ninterface g0/0/3\ndescription Ecrans clients\nip address 10.10.30.129 255.255.255.192\nno shutdown\nend\nshow interfaces description\nshow ip route connected\nwrite memory', 'CAISSE-BOUT01': 'netsh interface ipv4 set address name="Ethernet" static 10.10.30.11 255.255.255.192 10.10.30.1\nping 10.10.20.11', 'CAISSE-BOUT02': 'netsh interface ipv4 set address name="Ethernet" static 10.10.30.12 255.255.255.192 10.10.30.1\nping 10.10.20.11', 'PC-VENTE01': 'netsh interface ipv4 set address name="Ethernet" static 10.10.30.75 255.255.255.192 10.10.30.65\nping 10.10.20.11', 'BORNE-CLIENT01': 'netsh interface ipv4 set address name="Ethernet" static 10.10.30.139 255.255.255.192 10.10.30.129\ntracert 203.0.113.80' },
  solOrder: ['rt-boutique', 'CAISSE-BOUT01', 'CAISSE-BOUT02', 'PC-VENTE01', 'BORNE-CLIENT01'],
  solutionSteps: ['Règle les trois ports de rt-boutique en <code>255.255.255.192</code> : 10.10.30.1, 10.10.30.65, 10.10.30.129. Allume les ports, enregistre.', 'Donne le masque <code>255.255.255.192</code> aux deux caisses. Mets PC-VENTE01 en 10.10.30.75 (passerelle .65) et BORNE-CLIENT01 en 10.10.30.139 (passerelle .129).', 'Dans <b>Plan d\'adressage › Réseaux</b>, modifie « Boutique » en 10.10.30.0/26, puis ajoute 10.10.30.64/26, 10.10.30.128/26 et 10.10.30.192/26.'],
  solve(L) { jouer(L, 'btsip-6'); B.planEdit(L, '10.10.30.0/24', { nom: 'Caisses de la boutique', cidr: '10.10.30.0/26', gw: '10.10.30.1', site: 'Boutique', usage: 'Caisses' }); [['Vendeurs', 64], ['Écrans clients', 128], ['Réserve boutique', 192]].forEach(([nom, n]) => B.planAdd(L, { nom, cidr: `10.10.30.${n}/26`, gw: n < 192 ? `10.10.30.${n + 1}` : '', site: 'Boutique', usage: nom })); },
},
// =================================================================== 7
{
  id: 'btsip-7', n: 7, title: 'La billetterie du stade s\'agrandit', level: 'Avancé', mins: 40,
  brief: `<p>La billetterie du stade occupe <code>10.10.40.0/26</code>, soit 62 machines. Elle va passer à une centaine de postes. Karim : « Ne touche à rien avant de m'avoir montré <b>ce que ça change</b>. »</p>
<ol><li>Lis les <b>documents</b>, puis remplis la <b>fiche d'évolution</b> jusqu'à sa validation.</li><li>Applique-la : la billetterie passe au masque qui permet au moins 100 machines, <b>sans changer d'adresse de départ</b>.</li><li>Installe le premier nouveau poste : <b>PC-BILL41</b>, adresse <code>10.10.40.70</code>.</li><li>Vérifie, enregistre les deux routeurs, mets le plan à jour.</li></ol>
<p>L'imprimante se règle dans <b>Postes à distance</b>.</p>`,
  routers: { 'rt-stade': {}, 'rt-siege': {}, 'PC-BILL01': {}, 'PC-BILL41': {} }, firstWindow: 'c:fiches',
  net: () => ({ devs: { 'rt-siege': siege(bloc('Gi0/0/3', 'Liaison vers rt-stade', '10.10.251.1 255.255.255.0') + '\nip route 10.10.40.0 255.255.255.192 10.10.251.2\nip route 10.10.40.128 255.255.255.192 10.10.251.2'), 'rt-stade': rt({ saved: true, cfg: [bloc('Gi0/0/0', 'Liaison vers rt-siege', '10.10.251.2 255.255.255.0'), bloc('Gi0/0/1', 'Billetterie', '10.10.40.1 255.255.255.192'), bloc('Gi0/0/2', 'Cameras', '10.10.40.129 255.255.255.192'), 'hostname rt-stade', 'ip route 0.0.0.0 0.0.0.0 10.10.251.1'].join('\n') }), Box: box(), 'PC-BILL01': pc('10.10.40.11', 26, '10.10.40.1', { pour: 'guichet 1' }), 'PC-BILL41': pc(null, null, null, { pour: 'nouveau guichet' }), 'IMP-BILL': pc('10.10.40.20', 26, '10.10.40.1', { type: 'imprimante', pour: 'billets et reçus' }), 'CAM-STADE01': pc('10.10.40.140', 26, '10.10.40.129', { type: 'camera', pour: 'entrée nord' }), 'SRV-FICHIERS': srv(), 'SRV-DNS01': dnsSrv() },
    segs: [segBox, { id: 'lien', label: '10.10.251.0/24', p2p: true, ends: ['rt-siege|Gi0/0/3', 'rt-stade|Gi0/0/0'] }, { id: 'bill', label: 'Billetterie', ends: ['rt-stade|Gi0/0/1', 'PC-BILL01', 'PC-BILL41', 'IMP-BILL'] }, { id: 'cam', label: 'Caméras', ends: ['rt-stade|Gi0/0/2', 'CAM-STADE01'] }, segS], dns: DNS,
    plan: planBase([N('Billetterie du stade', '10.10.40.0/26', '10.10.40.1', 'Stade', 'Guichets et imprimante'), N('Caméras du stade', '10.10.40.128/26', '10.10.40.129', 'Stade', 'Vidéosurveillance'), N('Liaison siège stade', '10.10.251.0/24', '', 'Liaisons', 'rt-siege en .1, rt-stade en .2')], [H('PC-BILL01', '10.10.40.11', 'Guichet 1'), H('IMP-BILL', '10.10.40.20', 'Billets et reçus'), H('CAM-STADE01', '10.10.40.140', 'Entrée nord')]), outils: ['fiches', 'plan', 'postes', 'calc'], docs: DOCS7, fiche: FICHE7() }),
  topo: { pos: { Box: [55, 60], 'rt-siege': [185, 60], 'rt-stade': [450, 60], 'SRV-FICHIERS': [70, 235], 'SRV-DNS01': [185, 245], 'PC-BILL01': [310, 240], 'PC-BILL41': [430, 240], 'IMP-BILL': [545, 240], 'CAM-STADE01': [675, 240] }, segs: { bill: [430, 155], cam: [640, 130], serveurs: [140, 155] } },
  objectives: [
    { t: 'La fiche d\'évolution est validée par Karim', c: L => L.D.fiche.etat === 'validée' },
    { t: 'rt-stade : le port de la billetterie a le nouveau masque', c: (L, a) => a.rif(L, 'rt-stade', 'Gi0/0/1', '10.10.40.1', 25) },
    { t: 'rt-siege connaît toute la billetterie agrandie, sans l\'ancienne route', c: (L, a) => a.route(L, 'rt-siege', '10.10.40.0', 25, '10.10.251.2') && !a.route(L, 'rt-siege', '10.10.40.0', 26) },
    { t: 'PC-BILL01 et IMP-BILL gardent leur adresse, avec le nouveau masque', c: (L, a) => a.pc(L, 'PC-BILL01', '10.10.40.11', 25, '10.10.40.1') && a.pc(L, 'IMP-BILL', '10.10.40.20', 25, '10.10.40.1') },
    { t: 'PC-BILL41 (10.10.40.70) joint le serveur 10.10.20.11 et l\'imprimante 10.10.40.20', c: (L, a) => a.pc(L, 'PC-BILL41', '10.10.40.70', 25, '10.10.40.1') && a.pinged(L, 'PC-BILL41', '10.10.20.11') && a.pinged(L, 'PC-BILL41', '10.10.40.20') },
    { t: 'La caméra 10.10.40.140 répond toujours depuis rt-siege (ping)', c: (L, a) => a.rif(L, 'rt-stade', 'Gi0/0/1', '10.10.40.1', 25) && a.pinged(L, 'rt-siege', '10.10.40.140') },
    { t: 'Le plan montre la nouvelle taille de la billetterie et réserve PC-BILL41', c: (L, a) => !!a.planNet(L, '10.10.40.0/25') && !a.planNet(L, '10.10.40.0/26') && L.D.plan.hosts.some(h => h.nom === 'PC-BILL41' && h.ip === '10.10.40.70') },
    { t: 'Les deux routeurs sont enregistrés après le changement', c: (L, a) => a.saved(L, 'rt-stade') && a.saved(L, 'rt-siege') && a.rif(L, 'rt-stade', 'Gi0/0/1', '10.10.40.1', 25) && a.route(L, 'rt-siege', '10.10.40.0', 25) },
  ],
  hints: [
    'Commence par la taille : 100 machines, c\'est plus de 62. Le cran au-dessus de /26 suffit-il ? Jusqu\'où va-t-il, et où commencent les caméras ? La <b>Calculette</b> répond aux deux.',
    'Fiche d\'évolution : tout appareil qui a l\'ancien masque <b>écrit dans ses réglages</b> doit être modifié. Demande-toi aussi quel autre routeur connaît la billetterie. Karim te renvoie ses remarques autant de fois qu\'il faut.',
    'Le bon masque est /25, soit <code>255.255.255.128</code> : de .0 à .127, juste avant les caméras. Sur rt-siege, la route en <code>255.255.255.192</code> est à retirer, puis à reposer avec le nouveau masque.',
    'rt-stade : <code>interface g0/0/1</code>, <code>ip address 10.10.40.1 255.255.255.128</code>. rt-siege : <code>no ip route 10.10.40.0 255.255.255.192 10.10.251.2</code>, puis <code>ip route 10.10.40.0 255.255.255.128 10.10.251.2</code>. Sur chacun : <code>end</code>, <code>write memory</code>. Postes : <code>netsh interface ipv4 set address name="Ethernet" static 10.10.40.70 255.255.255.128 10.10.40.1</code> pour PC-BILL41, la même avec <code>.11</code> pour PC-BILL01. L\'imprimante : masque 255.255.255.128 dans <b>Postes à distance</b>. Enfin, dans le plan, modifie la ligne en 10.10.40.0/25 et réserve 10.10.40.70.',
  ],
  solution: { 'rt-stade': 'enable\nconfigure terminal\ninterface g0/0/1\nip address 10.10.40.1 255.255.255.128\nend\nshow ip route connected\nwrite memory', 'rt-siege': 'enable\nshow ip route static\nconfigure terminal\nno ip route 10.10.40.0 255.255.255.192 10.10.251.2\nip route 10.10.40.0 255.255.255.128 10.10.251.2\nend\nshow ip route 10.10.40.70\nping 10.10.40.140\nwrite memory', 'PC-BILL01': 'netsh interface ipv4 set address name="Ethernet" static 10.10.40.11 255.255.255.128 10.10.40.1\nping 10.10.40.20', 'PC-BILL41': 'netsh interface ipv4 set address name="Ethernet" static 10.10.40.70 255.255.255.128 10.10.40.1\nping 10.10.40.20\nping 10.10.20.11\ntracert 10.10.20.11' },
  solOrder: ['rt-stade', 'rt-siege', 'PC-BILL01', 'PC-BILL41'],
  solutionSteps: ['<b>Fiche d\'évolution</b> : à modifier = rt-stade, rt-siege, PC-BILL01, IMP-BILL et le plan ; à vérifier = les caméras ; pas touchés = SRV-FICHIERS et la box. Risque : la billetterie coupée. Moment : mardi avant l\'ouverture. Étapes : photo, rt-stade, rt-siege, appareils fixes, nouveau poste, plan. Tests : serveur, imprimante, caméra.', 'rt-stade : port 0/0/1 en 255.255.255.128. rt-siege : remplacer la route. Enregistrer les deux.', 'PC-BILL01 et IMP-BILL : masque 255.255.255.128. PC-BILL41 : 10.10.40.70. Tester.', 'Plan : ligne en 10.10.40.0/25, et 10.10.40.70 réservée à PC-BILL41.'],
  solve(L) {
    const v = L.D.fiche.val; L.D.fiche.elements.forEach(e => { v.el[e.id] = e.ok; }); v.risque = L.D.fiche.risque; v.moment = L.D.fiche.moment; v.ordre = [0, 1, 2, 3, 4, 5]; L.D.fiche.tests.forEach((t, i) => { v.tests[i] = t.ok; }); v.retour = 'Remettre l\'ancien masque sur le port de rt-stade, l\'ancienne route sur rt-siege, puis les masques des appareils, à partir de la photo prise avant.';
    if (!B.ficheControle || !B.ficheControle(L).length) L.D.fiche.etat = 'validée'; B.setHost(L, 'IMP-BILL', { ip: '10.10.40.20', l: 25, gw: '10.10.40.1' }); jouer(L, 'btsip-7');
    B.planEdit(L, '10.10.40.0/26', { nom: 'Billetterie du stade', cidr: '10.10.40.0/25', gw: '10.10.40.1', site: 'Stade', usage: 'Guichets et imprimante' }); B.hostAdd(L, { nom: 'PC-BILL41', ip: '10.10.40.70', note: 'Nouveau guichet' });
  },
},
// =================================================================== 8
{
  id: 'btsip-8', n: 8, title: 'Ouvrir l\'atelier du stade', level: 'Avancé', mins: 45,
  brief: `<p>L'atelier où l'on fabrique les maillots ouvre lundi. Tout est branché, rien n'est réglé. Karim te confie l'ensemble : <code>10.10.60.0/24</code> pour l'atelier, <code>10.10.255.0/30</code> pour la liaison.</p>
<ul><li><b>Postes</b> (port 0/0/1) : 50 machines, placés au <b>début</b> du bloc, dans le plus petit réseau qui suffit. En IPv6 : <code>2001:db8:a0:60::1/64</code>.</li><li><b>Machines à coudre connectées</b> (port 0/0/2) : 20 appareils, <b>juste après</b> les postes, au plus petit.</li><li><b>Liaison</b> (port 0/0/0) : rt-siege a déjà <code>10.10.255.1</code> et <code>2001:db8:a0:ff::1/64</code> sur son port 0/0/5. À toi <code>10.10.255.2</code> et <code>2001:db8:a0:ff::2/64</code>.</li><li><b>PC-ATEL01</b> : <code>10.10.60.10</code>. <b>BORNE-ATEL01</b> garde <code>10.10.60.70</code>. Leurs réglages actuels sont faux.</li></ul>
<p>Le document <b>Consignes de Karim</b> détaille la suite : routes, plan, réponse à la responsable de l'atelier.</p>`,
  routers: { 'rt-atelier': {}, 'rt-siege': {}, 'PC-ATEL01': {}, 'BORNE-ATEL01': {} }, firstWindow: 'c:fiches',
  net: () => ({ devs: { 'rt-siege': rt({ ifs: P6, saved: true, cfg: ['ipv6 unicast-routing', bloc('Gi0/0/0', 'Box operateur', '10.10.254.2 255.255.255.0'), bloc('Gi0/0/1', 'Utilisateurs du siege', '10.10.10.1 255.255.255.0', ' ipv6 address 2001:db8:a0:10::1/64\n'), bloc('Gi0/0/2', 'Serveurs', '10.10.20.1 255.255.255.0', ' ipv6 address 2001:db8:a0:20::1/64\n'), bloc('Gi0/0/5', 'Liaison vers rt-atelier', '10.10.255.1 255.255.255.252', ' ipv6 address 2001:db8:a0:ff::1/64\n'), 'hostname rt-siege', 'ip route 0.0.0.0 0.0.0.0 10.10.254.1'].join('\n') }), 'rt-atelier': rt(), Box: box(), 'PC-ATEL01': pc('10.10.6.10', 24, '10.10.60.1', { pour: 'responsable de l\'atelier' }), 'BORNE-ATEL01': pc('10.10.60.70', 27, '10.10.60.1', { pour: 'machine à coudre n° 1' }), 'SRV-FICHIERS': srv({ v6: [{ a: '2001:db8:a0:20::11', l: 64 }] }), 'SRV-DNS01': dnsSrv() },
    segs: [segBox, { id: 'lien', label: '10.10.255.0/30', p2p: true, ends: ['rt-siege|Gi0/0/5', 'rt-atelier|Gi0/0/0'] }, { id: 'post', label: 'Postes', ends: ['rt-atelier|Gi0/0/1', 'PC-ATEL01'] }, { id: 'mach', label: 'Machines', ends: ['rt-atelier|Gi0/0/2', 'BORNE-ATEL01'] }, segS], dns: DNS, plan: planBase(), outils: ['fiches', 'calc', 'plan', 'postes'], docs: DOCS8,
    demandes: [dem('D-1187', 'Agathe', 'Atelier du stade', 'Quand est-ce que l\'atelier sera connecté ?', 'hier, 17 h 40', 'Bonjour, on ouvre lundi et rien ne marche : mon poste ne trouve pas les patrons sur le serveur, et la machine à coudre affiche « réseau absent ».', 'Je ne connais rien à l\'informatique. Dites-moi juste quand c\'est prêt et ce que je dois faire si ça retombe en panne.')] }),
  topo: { pos: { Box: [55, 60], 'rt-siege': [185, 60], 'rt-atelier': [470, 60], 'SRV-FICHIERS': [70, 235], 'SRV-DNS01': [185, 245], 'PC-ATEL01': [390, 240], 'BORNE-ATEL01': [600, 240] }, segs: { post: [395, 155], mach: [590, 155], serveurs: [140, 155] } },
  objectives: [
    { t: 'Les deux réseaux de l\'atelier ont la bonne taille sur rt-atelier, ports actifs', c: (L, a) => a.rif(L, 'rt-atelier', 'Gi0/0/1', '10.10.60.1', 26) && a.rif(L, 'rt-atelier', 'Gi0/0/2', '10.10.60.65', 27) },
    { t: 'La liaison /30 est montée : rt-atelier joint 10.10.255.1 (ping)', c: (L, a) => a.rif(L, 'rt-atelier', 'Gi0/0/0', '10.10.255.2', 30) && a.pinged(L, 'rt-atelier', '10.10.255.1') },
    { t: 'Les routes IPv4 existent dans les deux sens', c: (L, a) => a.route(L, 'rt-atelier', '0.0.0.0', 0, '10.10.255.1') && ['10.10.60.10', '10.10.60.70'].every(x => { const k = B.decide(L, 'rt-siege', 4, B.p4(x)); return k && k.route.nh === '10.10.255.2'; }) },
    { t: 'PC-ATEL01 (10.10.60.10) joint le serveur 10.10.20.11 et 203.0.113.80 (ping)', c: (L, a) => a.pc(L, 'PC-ATEL01', '10.10.60.10', 26, '10.10.60.1') && a.pinged(L, 'PC-ATEL01', '10.10.20.11') && a.pinged(L, 'PC-ATEL01', '203.0.113.80') },
    { t: 'BORNE-ATEL01 (10.10.60.70) joint le serveur 10.10.20.11 (ping)', c: (L, a) => a.pc(L, 'BORNE-ATEL01', '10.10.60.70', 27, '10.10.60.65') && a.pinged(L, 'BORNE-ATEL01', '10.10.20.11') },
    { t: 'En IPv6, PC-ATEL01 joint le serveur 2001:db8:a0:20::11 (ping)', c: (L, a) => a.pinged(L, 'PC-ATEL01', '2001:db8:a0:20::11') },
    { t: 'Le plan décrit les postes, les machines, la liaison et le réseau IPv6', c: (L, a) => ['10.10.60.0/26', '10.10.60.64/27', '10.10.255.0/30', '2001:db8:a0:60::/64'].every(x => a.planNet(L, x)) },
    { t: 'Les deux routeurs sont enregistrés avec l\'atelier', c: (L, a) => a.saved(L, 'rt-atelier') && a.saved(L, 'rt-siege') && a.rif(L, 'rt-atelier', 'Gi0/0/1', '10.10.60.1', 26) && B.dev(L, 'rt-siege').st.length > 1 },
    { t: 'Agathe a reçu une réponse claire, sa demande est résolue', c: L => L.D.demandes[0].etat === 'résolue' },
  ],
  hints: [
    'Avance dans l\'ordre : tailles, plan, ports de rt-atelier, liaison, routes, postes, IPv6, enregistrement, réponse. Teste à chaque étage, pas seulement à la fin.',
    'Tailles : 50 machines tiennent dans un /26 (62), 20 dans un /27 (30). Les postes occupent .0 à .63, donc les machines commencent à .64. Leur routeur est en .65.',
    'Routes : rt-atelier envoie tout vers 10.10.255.1. rt-siege doit connaître l\'atelier par 10.10.255.2 : une seule route en /24 suffit pour les deux réseaux. En IPv6, même logique avec <code>ipv6 route ::/0</code> d\'un côté et <code>2001:db8:a0:60::/64</code> de l\'autre, et <code>ipv6 unicast-routing</code> sur rt-atelier.',
    'rt-atelier : <code>ipv6 unicast-routing</code> ; port 0/0/0 : <code>ip address 10.10.255.2 255.255.255.252</code> et <code>ipv6 address 2001:db8:a0:ff::2/64</code> ; port 0/0/1 : <code>ip address 10.10.60.1 255.255.255.192</code> et <code>ipv6 address 2001:db8:a0:60::1/64</code> ; port 0/0/2 : <code>ip address 10.10.60.65 255.255.255.224</code> ; <code>no shutdown</code> partout ; <code>ip route 0.0.0.0 0.0.0.0 10.10.255.1</code> et <code>ipv6 route ::/0 2001:db8:a0:ff::1</code>. rt-siege : <code>ip route 10.10.60.0 255.255.255.0 10.10.255.2</code> et <code>ipv6 route 2001:db8:a0:60::/64 2001:db8:a0:ff::2</code>. Puis les deux postes avec <code>netsh</code>, <code>write memory</code> sur les deux routeurs, le plan et la réponse à Agathe.',
  ],
  solution: { 'rt-atelier': 'enable\nconfigure terminal\nhostname rt-atelier\nipv6 unicast-routing\ninterface g0/0/0\ndescription Liaison vers rt-siege\nip address 10.10.255.2 255.255.255.252\nipv6 address 2001:db8:a0:ff::2/64\nno shutdown\ninterface g0/0/1\ndescription Postes atelier\nip address 10.10.60.1 255.255.255.192\nipv6 address 2001:db8:a0:60::1/64\nno shutdown\ninterface g0/0/2\ndescription Machines atelier\nip address 10.10.60.65 255.255.255.224\nno shutdown\nexit\nip route 0.0.0.0 0.0.0.0 10.10.255.1\nipv6 route ::/0 2001:db8:a0:ff::1\nend\nshow ip interface brief\nshow ipv6 interface brief\nping 10.10.255.1\nshow ip route\nwrite memory', 'rt-siege': 'enable\nconfigure terminal\nip route 10.10.60.0 255.255.255.0 10.10.255.2\nipv6 route 2001:db8:a0:60::/64 2001:db8:a0:ff::2\nend\nshow ipv6 route\nping 10.10.60.1\nwrite memory', 'PC-ATEL01': 'netsh interface ipv4 set address name="Ethernet" static 10.10.60.10 255.255.255.192 10.10.60.1\nipconfig\nping 10.10.20.11\nping 203.0.113.80\nping 2001:db8:a0:20::11\ntracert 10.10.20.11', 'BORNE-ATEL01': 'netsh interface ipv4 set address name="Ethernet" static 10.10.60.70 255.255.255.224 10.10.60.65\nping 10.10.20.11' },
  solOrder: ['rt-atelier', 'rt-siege', 'PC-ATEL01', 'BORNE-ATEL01'],
  solutionSteps: ['rt-atelier : trois ports (10.10.255.2/30, 10.10.60.1/26, 10.10.60.65/27), IPv6 sur la liaison et les postes, route par défaut dans les deux versions, enregistrement.', 'rt-siege : une route IPv4 vers 10.10.60.0/24 et une route IPv6 vers 2001:db8:a0:60::/64, par rt-atelier. Enregistrement.', 'PC-ATEL01 : 10.10.60.10/26, passerelle .1. BORNE-ATEL01 : 10.10.60.70/27, passerelle .65. Tests.', 'Plan : quatre lignes (postes, machines, liaison, IPv6).', 'Demandes : réponse à Agathe, sans jargon.'],
  solve(L) { jouer(L, 'btsip-8'); [['Postes de l\'atelier', '10.10.60.0/26', '10.10.60.1', 'Stade'], ['Machines de l\'atelier', '10.10.60.64/27', '10.10.60.65', 'Stade'], ['Liaison siège atelier', '10.10.255.0/30', '', 'Liaisons'], ['Postes de l\'atelier, IPv6', '2001:db8:a0:60::/64', '2001:db8:a0:60::1', 'Stade']].forEach(([nom, cidr, gw, site]) => B.planAdd(L, { nom, cidr, gw, site, usage: 'Atelier du stade' })); B.repondre(L, 'D-1187', 'Bonjour Agathe, c\'est prêt : j\'ai configuré le réseau de l\'atelier, votre poste et la machine à coudre. J\'ai vérifié que votre poste ouvre le serveur des patrons. Si la connexion retombe, vérifiez que la petite boîte noire est allumée, puis appelez le centre de services.'); },
},
];

// ================================================================ documents des missions 7 et 8
var DOCS7 = [
  { id: 'demande', titre: 'La demande du stade', html: '<p><b>De : responsable de la billetterie.</b> « Avec la nouvelle tribune, on passe de 45 à une centaine d\'appareils au total, d\'ici l\'été. Les guichets ouvrent à 10 h, du mardi au samedi. Le samedi, jour de match, chaque minute d\'arrêt coûte des ventes. »</p>' },
  { id: 'inventaire', titre: 'Inventaire du réseau', html: '<table class="ipb-t"><thead><tr><th>Appareil</th><th>Réglage actuel</th></tr></thead><tbody><tr><td>rt-stade, port 0/0/1</td><td><code>10.10.40.1</code>, masque <code>255.255.255.192</code></td></tr><tr><td>rt-stade, port 0/0/2 (caméras)</td><td><code>10.10.40.129</code>, masque <code>255.255.255.192</code></td></tr><tr><td>rt-siege, routes</td><td><code>10.10.40.0/26</code> et <code>10.10.40.128/26</code>, par rt-stade</td></tr><tr><td>PC-BILL01</td><td><code>10.10.40.11/26</code>, adresse fixe</td></tr><tr><td>IMP-BILL</td><td><code>10.10.40.20/26</code>, adresse fixe</td></tr><tr><td>CAM-STADE01</td><td><code>10.10.40.140/26</code>, adresse fixe</td></tr><tr><td>SRV-FICHIERS</td><td><code>10.10.20.11/24</code>, passerelle <code>10.10.20.1</code></td></tr><tr><td>Box de l\'opérateur</td><td>connaît seulement <code>10.10.0.0/16</code>, par rt-siege</td></tr></tbody></table>' },
  { id: 'methode', titre: 'La méthode de Karim', html: '<p>Un changement de réseau se fait toujours dans le même ordre :</p><ol><li>photographier l\'état actuel ;</li><li>régler le routeur <b>le plus proche</b> des appareils touchés ;</li><li>régler les <b>autres routeurs</b> qui connaissent ce réseau ;</li><li>corriger les appareils <b>déjà en place</b> ;</li><li>brancher le <b>nouveau</b> et tester ;</li><li>mettre à jour le plan et prévenir l\'équipe.</li></ol><p>Un bon test prouve un <b>service rendu</b>. Voir une valeur affichée à l\'écran ne prouve rien.</p>' },
];
var DOCS8 = [
  { id: 'consignes', titre: 'Consignes de Karim', html: '<ol><li>Chaque réseau : le plus petit qui suffit. Pour l\'atelier, 50 et 20 comprennent déjà le routeur.</li><li>Le routeur prend la première adresse de machine de chaque réseau.</li><li>L\'atelier envoie tout vers le siège. Le siège doit savoir revenir.</li><li>IPv6 : liaison et postes seulement. Les machines à coudre ne le comprennent pas.</li><li>Dans le plan : une ligne par réseau, soit quatre lignes, IPv6 compris (<code>2001:db8:a0:60::/64</code>).</li><li>Une réponse à Agathe : elle n\'est pas informaticienne.</li></ol>' },
  { id: 'inventaire', titre: 'Ce qui est déjà branché', html: '<table class="ipb-t"><thead><tr><th>Appareil</th><th>Branché sur</th><th>État</th></tr></thead><tbody><tr><td>rt-atelier</td><td>port 0/0/0 vers rt-siege 0/0/5</td><td>routeur neuf, vide</td></tr><tr><td>PC-ATEL01</td><td>switch des postes, port 0/0/1</td><td>réglé de mémoire par le livreur</td></tr><tr><td>BORNE-ATEL01</td><td>switch des machines, port 0/0/2</td><td>bon masque, passerelle douteuse</td></tr><tr><td>SRV-FICHIERS</td><td>siège</td><td><code>10.10.20.11</code> et <code>2001:db8:a0:20::11</code></td></tr></tbody></table>' },
];
function FICHE7() {
  return {
    objet: 'Agrandir le réseau de la billetterie du stade', besoin: 'Passer de 62 à au moins 100 machines possibles dans <code>10.10.40.0</code>, sans changer l\'adresse des appareils en place ni toucher aux caméras.', etat: 'brouillon',
    elements: [
      { id: 'stade', nom: 'rt-stade, port de la billetterie', d: 'Passerelle des guichets', ok: 'modifier', w: 'son masque fixe la taille du réseau. S\'il ne change pas, rien ne grandit.' },
      { id: 'bill01', nom: 'PC-BILL01', d: 'Guichet existant, adresse fixe', ok: 'modifier', w: 'son ancien masque est écrit dans ses réglages. Que croira-t-il des adresses au-dessus de .63 ?' },
      { id: 'imp', nom: 'IMP-BILL', d: 'Imprimante, adresse fixe', ok: 'modifier', w: 'une imprimante a aussi un masque, et personne n\'y pense.' },
      { id: 'siege', nom: 'rt-siege, route vers la billetterie', d: 'Route statique en /26', ok: 'modifier', w: 'regarde sa route dans l\'inventaire : couvre-t-elle 10.10.40.70 ?' },
      { id: 'cam', nom: 'Caméras, 10.10.40.128/26', d: 'Réseau voisin sur le même routeur', ok: 'verifier', w: 'leur réglage ne change pas, mais leur réseau commence juste après le tien. À contrôler, sans modifier.' },
      { id: 'plan', nom: 'Plan d\'adressage', d: 'Ligne « Billetterie du stade »', ok: 'modifier', w: 'un plan faux provoquera la prochaine panne.' },
      { id: 'srv', nom: 'SRV-FICHIERS', d: 'Serveur du siège', ok: 'aucun', w: 'il est dans un autre réseau et confie tout à sa passerelle. A-t-il besoin de connaître la billetterie ?' },
      { id: 'box', nom: 'Box de l\'opérateur', d: 'Accès Internet', ok: 'aucun', w: 'regarde ce qu\'elle connaît : 10.10.0.0/16 contient-il déjà la nouvelle taille ?' },
    ],
    risques: [{ t: 'Les caméras perdent leur adresse', w: 'un /25 s\'arrête à .127. Les caméras commencent à .128 : à vérifier, mais ce n\'est pas le risque principal.' }, { t: 'L\'opérateur doit intervenir sur la box', w: 'la box connaît déjà tout 10.10.0.0/16.' }, { t: 'La billetterie est coupée du siège pendant le changement, ou reste en partie coupée si un réglage est oublié', w: '' }], risque: 2,
    moments: [{ t: 'Samedi à 14 h, l\'équipe est au complet', w: 'relis la demande : que se passe-t-il le samedi ?' }, { t: 'Mardi à 8 h, avant l\'ouverture des guichets', w: '' }, { t: 'Vendredi à 18 h, juste avant de partir', w: 'si ça échoue, qui sera là pour réparer avant le match ?' }], moment: 1,
    etapes: ['Photographier les réglages et vérifier que les routeurs sont enregistrés', 'Changer le masque du port de la billetterie sur rt-stade', 'Remplacer la route sur rt-siege', 'Changer le masque de PC-BILL01 et de IMP-BILL', 'Régler PC-BILL41 et lancer les tests', 'Mettre à jour le plan et prévenir l\'équipe'], ordreW: 'La méthode de Karim est dans les documents.',
    tests: [{ t: 'PC-BILL41 joint le serveur de fichiers du siège', ok: true, w: 'le trajet complet, jusqu\'au siège et retour.' }, { t: 'PC-BILL41 affiche une adresse dans ipconfig', ok: false, w: 'une adresse affichée ne dit pas si quelqu\'un répond.' }, { t: 'PC-BILL41 joint l\'imprimante des billets', ok: true, w: 'les anciens et les nouveaux appareils doivent se parler.' }, { t: 'rt-siege joint la box de l\'opérateur', ok: false, w: 'rien n\'a changé de ce côté.' }, { t: 'La caméra de l\'entrée nord répond toujours', ok: true, w: 'le réseau voisin ne doit pas souffrir.' }],
    val: { el: {}, risque: null, moment: null, ordre: [3, 0, 4, 1, 5, 2], tests: {}, retour: '' },
  };
}
const LABS = G.LABS;
function jouer(L, id) { const lab = LABS.find(l => l.id === id), E = B.engine; for (const r of lab.solOrder) { const S = E.session(L, r); for (const l of lab.solution[r].split('\n')) E.exec(S, l); L.R[r].out.length = 0; } }

// ================================================================ maquettes des mini-terminaux (leçons)
B.SCN = {
  // Un bureau sain : deux postes, une imprimante, un serveur de l'autre côté du routeur
  bureau: () => ({ devs: { 'rt-siege': siege(), Box: box(), 'PC-COM07': pc('10.10.10.61', 24, '10.10.10.1'), 'PC-ACC01': pc('10.10.10.57', 24, '10.10.10.1'), 'IMP-ACCUEIL': pc('10.10.10.20', 24, '10.10.10.1', { type: 'imprimante' }), 'SRV-FICHIERS': srv(), 'SRV-DNS01': dnsSrv() }, segs: [segBox, segU('PC-COM07', 'PC-ACC01', 'IMP-ACCUEIL'), segS], dns: DNS }),
  // Un routeur neuf et un poste d'essai
  atelier: () => ({ devs: { 'rt-labo': rt(), 'PC-TEST01': pc('10.10.90.11', 24, '10.10.90.1') }, segs: [{ id: 'a', label: 'Essai', ends: ['rt-labo|Gi0/0/1', 'PC-TEST01'] }] }),
  // Deux routeurs réglés, sans aucune route
  deux: () => ({ devs: { 'rt-labo1': rt({ cfg: 'hostname rt-labo1\ninterface Gi0/0/0\n ip address 10.10.99.1 255.255.255.0\n no shutdown\ninterface Gi0/0/1\n ip address 10.10.91.1 255.255.255.0\n no shutdown', saved: true }), 'rt-labo2': rt({ cfg: 'hostname rt-labo2\ninterface Gi0/0/0\n ip address 10.10.99.2 255.255.255.0\n no shutdown\ninterface Gi0/0/1\n ip address 10.10.92.1 255.255.255.0\n no shutdown', saved: true }), 'PC-TEST01': pc('10.10.91.11', 24, '10.10.91.1'), 'PC-TEST02': pc('10.10.92.12', 24, '10.10.92.1') },
    segs: [{ id: 'l', p2p: true, ends: ['rt-labo1|Gi0/0/0', 'rt-labo2|Gi0/0/0'] }, { id: 'a', ends: ['rt-labo1|Gi0/0/1', 'PC-TEST01'] }, { id: 'b', ends: ['rt-labo2|Gi0/0/1', 'PC-TEST02'] }] }),
  // Un routeur en IPv4, prêt à recevoir IPv6
  six: () => ({ devs: { 'rt-labo': rt({ cfg: 'hostname rt-labo\ninterface Gi0/0/1\n ip address 10.10.90.1 255.255.255.0\n no shutdown', saved: true }), 'PC-TEST01': pc('10.10.90.11', 24, '10.10.90.1') }, segs: [{ id: 'a', ends: ['rt-labo|Gi0/0/1', 'PC-TEST01'] }] }),
};
if (typeof module !== 'undefined') module.exports = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours Multicast : les 8 missions (G.LABS). Tout se fait au terminal (IOS XE des routeurs et du commutateur, Debian pour quelques postes).
   Chaque objectif lit l'état réel calculé par sim.js : voisins PIM, RP retenu, RPF, arbres (*,G) et (S,G), flux reçus par les hôtes, sauvegarde. */
(function (G) {
'use strict';
const lines = (...a) => a.filter(Boolean).join('\n');
const cfgIf = (i, ...l) => ['interface ' + i, ...l.filter(Boolean).map(x => ' ' + x)].join('\n');
const pimOn = (...ifs) => ifs.map(i => cfgIf(i, 'ip pim sparse-mode')).join('\n');
const ospf = (n, ...pass) => lines('router ospf 1', ` router-id 10.255.0.${n}`, ...pass.map(p => ` passive-interface ${p}`));
const LIVE = '239.10.1.1', SRC = '10.20.10.50';
const lo = n => ({ ip: `10.255.0.${n}/32` });

// ---------------------------------------------------------------- réseau d'Aurora, version « campus » (missions 1, 3, 5, 6)
const campus = (o = {}) => ({
  R1: { ifs: { Gi1: { ip: '10.0.12.1/30', desc: 'Vers R2' }, ...(o.tri === false ? {} : { Gi2: { ip: '10.0.13.1/30', desc: 'Vers R3 (fibre directe)' } }), Gi3: { ip: '10.20.10.1/24', desc: 'LAN regie video' }, Lo0: lo(1) }, cfg: lines(ospf(1, 'gi3'), o.all, o.r1) },
  R2: { ifs: { Gi1: { ip: '10.0.12.2/30', desc: 'Vers R1' }, Gi2: { ip: '10.0.23.1/30', desc: 'Vers R3' }, ...(o.r4 === false ? {} : { Gi3: { ip: '10.0.24.1/30', desc: 'Vers R4' } }), Lo0: lo(2) }, cfg: lines(ospf(2), o.all, o.r2) },
  R3: { ifs: { Gi1: { ip: '10.0.23.2/30', desc: 'Vers R2' }, ...(o.tri === false ? {} : { Gi2: { ip: '10.0.13.2/30', desc: 'Vers R1 (fibre directe)' } }), Gi3: { ip: '10.20.30.1/24', desc: 'LAN ecrans du stade' }, ...(o.radio ? { Gi4: { ip: '10.0.34.1/30', desc: 'Pont radio Ondalis vers R4' } } : {}), Lo0: lo(3) }, cfg: lines(ospf(3, 'gi3', ...(o.radio ? ['gi4'] : [])), o.all, o.r3) },
  ...(o.r4 === false ? {} : { R4: { ifs: { Gi1: { ip: '10.0.24.2/30', desc: 'Vers R2' }, ...(o.radio ? { Gi2: { ip: '10.0.34.2/30', desc: 'Pont radio Ondalis vers R3' } } : {}), Gi3: { ip: '10.20.40.1/24', desc: 'LAN siege' }, Lo0: lo(4) }, cfg: lines(ospf(4, 'gi3', ...(o.radio ? ['gi2'] : [])), o.all, o.r4) } }),
  ...(o.more || {}),
});
const cPos = { ENC01: [62, 130], R1: [200, 130], R2: [380, 84], R3: [560, 130], R4: [380, 238], 'ECRAN-S1': [700, 76], 'ECRAN-S2': [700, 188], 'POSTE-A1': [560, 244] };
const cSide = { R2: 'a', R4: 'l' };
const pick = (o, ...k) => Object.fromEntries(k.map(x => [x, o[x]]));
const L12 = ['R1:Gi1', 'R2:Gi1'], L23 = ['R2:Gi2', 'R3:Gi1'], L24 = ['R2:Gi3', 'R4:Gi1'], L13 = ['R1:Gi2', 'R3:Gi2'];
const tag = { R1: 'régie · Lo0 10.255.0.1', R2: 'cœur · Lo0 10.255.0.2', R3: 'stade · Lo0 10.255.0.3', R4: 'siège · Lo0 10.255.0.4' };
const enc = (send, o = {}) => ({ ip: SRC + '/24', gw: '10.20.10.1', send, label: 'Encodeur de la régie', ...o });
const PLAN = '<p><b>Plan d\'adressage</b></p><ul><li><b>R1 – R2</b> : 10.0.12.0/30 (R1 .1, R2 .2)</li><li><b>R2 – R3</b> : 10.0.23.0/30 (R2 .1, R3 .2)</li><li><b>R2 – R4</b> : 10.0.24.0/30 (R2 .1, R4 .2)</li><li><b>R1 – R3</b> : 10.0.13.0/30 (R1 .1, R3 .2)</li><li><b>LAN</b> : régie 10.20.10.0/24, stade 10.20.30.0/24, siège 10.20.40.0/24 (toujours sur Gi3)</li><li><b>Loopback0</b> : 10.255.0.N pour le routeur N</li></ul>';
const RP2 = 'ip multicast-routing distributed\nip pim rp-address 10.255.0.2';

// ---------------------------------------------------------------- version « deux RP » en ligne : R1 – R2 – R4 – R3 (missions 7 et 8)
const duo = (o = {}) => ({
  R1: { ifs: { Gi1: { ip: '10.0.12.1/30', desc: 'Vers R2' }, Gi3: { ip: '10.20.10.1/24', desc: 'LAN regie video' }, Lo0: lo(1) }, cfg: lines(ospf(1, 'gi3'), 'ip multicast-routing distributed', pimOn('gi1', 'gi3'), o.all, o.r1) },
  R2: { ifs: { Gi1: { ip: '10.0.12.2/30', desc: 'Vers R1' }, Gi2: { ip: '10.0.24.1/30', desc: 'Vers R4' }, Gi3: { ip: '10.20.20.1/24', desc: 'LAN controle' }, Lo0: lo(2) }, cfg: lines(ospf(2, 'gi3'), 'ip multicast-routing distributed', pimOn(...(o.cut ? [] : ['gi1']), 'gi2', 'gi3', 'lo0'), o.all, o.r2) },
  R4: { ifs: { Gi1: { ip: '10.0.24.2/30', desc: 'Vers R2' }, Gi2: { ip: '10.0.34.1/30', desc: 'Vers R3' }, Gi3: { ip: '10.20.40.1/24', desc: 'LAN siege' }, Lo0: lo(4) }, cfg: lines(ospf(4, 'gi3'), 'ip multicast-routing distributed', pimOn('gi1', 'gi2', 'gi3', 'lo0'), o.all, o.r4) },
  R3: { ifs: { Gi1: { ip: '10.0.34.2/30', desc: 'Vers R4' }, Gi3: { ip: '10.20.30.1/24', desc: 'LAN ecrans du stade' }, Lo0: lo(3) }, cfg: lines(ospf(3, 'gi3'), 'ip multicast-routing distributed', pimOn('gi1', 'gi3'), o.all3 || o.all, o.r3) },
});
const dPos = { ENC01: [62, 110], R1: [180, 110], R2: [320, 110], R4: [460, 110], R3: [600, 110], 'CTRL-01': [320, 236], 'CAM-S1': [706, 56], 'ECRAN-S1': [706, 150], 'ECRAN-S2': [706, 244] };
const dSide = { R2: 'a' }, dTag = { R1: 'Lo0 10.255.0.1', R2: 'Lo0 10.255.0.2', R3: 'Lo0 10.255.0.3', R4: 'Lo0 10.255.0.4' };
const dLinks = [['R1:Gi1', 'R2:Gi1'], ['R2:Gi2', 'R4:Gi1'], ['R4:Gi2', 'R3:Gi1']];
const PLAN2 = '<p><b>Plan d\'adressage</b></p><ul><li><b>R1 – R2</b> : 10.0.12.0/30 (R1 .1, R2 .2)</li><li><b>R2 – R4</b> : 10.0.24.0/30 (R2 .1, R4 .2)</li><li><b>R4 – R3</b> : 10.0.34.0/30 (R4 .1, R3 .2)</li><li><b>LAN (Gi3)</b> : régie 10.20.10.0/24 (R1), contrôle 10.20.20.0/24 (R2), stade 10.20.30.0/24 (R3), siège 10.20.40.0/24 (R4)</li><li><b>Loopback0</b> : 10.255.0.N pour le routeur N</li></ul>';
const ANY = '10.255.0.100';
const anyLo = lines(cfgIf('lo1', 'ip address 10.255.0.100 255.255.255.255', 'ip pim sparse-mode', 'ip ospf 1 area 0'));

const LABS = [
// =================================================================== 1
{ id: 'encmcast-1', n: 1, title: 'Le premier flux', level: 'Fondation', mins: 20,
  brief: '<p>Samedi, l\'encodeur de la régie (<b>ENC01</b>, 10.20.10.50) diffusera le match vers le groupe <b>239.10.1.1</b>. Les écrans du stade se sont déjà abonnés, mais les routeurs ne connaissent que l\'unicast.</p><p>Mets en service <b>PIM sparse mode</b> sur R1, R2 et R3 : routage multicast, PIM sur <b>chaque</b> interface qui voit passer le flux, et un point de rendez-vous statique : <b>10.255.0.2</b>, la Loopback0 de R2. Active aussi PIM sur cette loopback. Termine en sauvegardant les trois routeurs.</p><p><b>Plan d\'adressage</b></p><ul><li>R1 – R2 : 10.0.12.0/30 (Gi1 de chaque côté)</li><li>R2 – R3 : 10.0.23.0/30 (Gi2 de R2, Gi1 de R3)</li><li>LAN régie : Gi3 de R1 ; LAN stade : Gi3 de R3</li></ul>',
  routers: campus({ tri: false, r4: false }), hosts: [{ id: 'ENC01', ...enc([{ g: LIVE, kbps: 6000 }]) }, { id: 'ECRAN-S1', ip: '10.20.30.51/24', want: [{ g: LIVE }] }],
  links: [L12, L23], lans: [['R1:Gi3', 'ENC01'], ['R3:Gi3', 'ECRAN-S1']], pos: { ENC01: [62, 150], R1: [200, 150], R2: [380, 150], R3: [560, 150], 'ECRAN-S1': [700, 150] }, tag,
  objectives: [
    { t: 'Routage multicast actif sur R1, R2 et R3', c: (L, A) => ['R1', 'R2', 'R3'].every(r => A.R(L, r).mc) },
    { t: 'R1 – R2 et R2 – R3 sont voisins PIM', c: (L, A) => A.nbr(L, 'R1', 'R2') && A.nbr(L, 'R2', 'R3') },
    { t: 'Les trois routeurs utilisent le RP 10.255.0.2 pour 239.10.1.1', c: (L, A) => ['R1', 'R2', 'R3'].every(r => A.rp(L, r, LIVE) === '10.255.0.2') },
    { t: 'R2 accepte les enregistrements : PIM actif sur sa Loopback0', c: (L, A) => !!A.R(L, 'R2').ifs.Lo0.pim },
    { t: 'R3 reçoit le flux par l\'arbre source : (10.20.10.50, 239.10.1.1) avec le flag T', c: (L, A) => A.flag(L, 'R3', SRC, LIVE, 'T') },
    { t: 'ECRAN-S1 affiche le match', c: (L, A) => A.rx(L, 'ECRAN-S1', LIVE, SRC) },
    { t: 'Configuration sauvegardée sur R1, R2 et R3', c: (L, A) => A.saved(L, 'R1', 'R2', 'R3') },
  ],
  hints: ['Trois gestes par routeur : une commande globale pour activer le routage multicast, une commande <b>par interface</b> pour PIM, une commande globale pour indiquer le RP. Les interfaces vers les hôtes comptent aussi : c\'est PIM qui y active IGMP.', 'En configuration globale : <code>ip multicast-routing distributed</code> puis <code>ip pim rp-address 10.255.0.2</code>. Sous chaque interface : <code>ip pim sparse-mode</code>. N\'oublie pas <code>interface loopback0</code> sur R2.', 'Vérifie dans l\'ordre : <code>show ip pim neighbor</code> (les voisins), <code>show ip pim rp mapping</code> (le RP), <code>show ip mroute 239.10.1.1</code> (l\'arbre). Une entrée incoming « Null » trahit une interface sans PIM.', 'R1 a besoin de PIM sur Gi1 et Gi3, R2 sur Gi1, Gi2 et Lo0, R3 sur Gi1 et Gi3. Puis <code>write memory</code> partout.'],
  solutionSteps: ['Activer le routage multicast et déclarer le RP sur les trois routeurs : tous doivent être d\'accord sur l\'adresse 10.255.0.2.', 'Activer <code>ip pim sparse-mode</code> sur les liens entre routeurs : les Hello PIM partent et les voisins montent (<code>%PIM-5-NBRCHG</code>).', 'L\'activer aussi sur les LAN (IGMP écoute alors les abonnements) et sur la Loopback0 du RP (il peut décapsuler les messages Register).', 'Lire <code>show ip mroute</code> sur R3 : une entrée (*,G) vers le RP, une entrée (S,G) avec le flag T, et Gi3 en sortie.', 'Sauvegarder.'],
  solOrder: ['R2', 'R1', 'R3'],
  solution: {
    R2: 'enable\nconfigure terminal\nip multicast-routing distributed\nip pim rp-address 10.255.0.2\ninterface gi1\n ip pim sparse-mode\ninterface gi2\n ip pim sparse-mode\ninterface loopback0\n ip pim sparse-mode\nend\nshow ip pim rp mapping\nwrite memory',
    R1: 'enable\nconfigure terminal\nip multicast-routing distributed\nip pim rp-address 10.255.0.2\ninterface gi1\n ip pim sparse-mode\ninterface gi3\n ip pim sparse-mode\nend\nshow ip pim neighbor\nwrite memory',
    R3: 'enable\nconfigure terminal\nip multicast-routing distributed\nip pim rp-address 10.255.0.2\ninterface gi1\n ip pim sparse-mode\ninterface gi3\n ip pim sparse-mode\nend\nshow ip igmp groups\nshow ip mroute 239.10.1.1\nwrite memory',
  },
},
// =================================================================== 2
{ id: 'encmcast-2', n: 2, title: 'L\'écran qui s\'éteint', level: 'Fondation', mins: 15,
  brief: '<p>Au stade, un encodeur de secours (<b>ENC-S</b>) alimente deux écrans sur le <b>même VLAN 30</b>, à travers <b>SW-STADE</b>. Aucun routeur PIM dans ce VLAN. Hugo raconte : « Au branchement, l\'image arrive. Quelques minutes plus tard, tout s\'éteint. »</p><p>En cherchant, Hugo a aussi forcé le flux vers le port <b>Gi1/0/20</b>, celui de la caisse <b>CAISSE-07</b>, qui rame depuis.</p><ul><li>Rends les abonnements <b>durables</b> : le commutateur doit poser lui-même les questions IGMP, avec l\'adresse libre <b>10.20.30.2</b>.</li><li>Débarrasse la caisse du flux vidéo.</li><li>Ne désactive pas l\'IGMP snooping : sans lui, tout le VLAN serait inondé.</li></ul>',
  routers: { 'SW-STADE': { kind: 'switch', vlan: 30, ports: [{ p: 'Gi1/0/1', to: 'ENC-S', desc: 'Encodeur de secours' }, { p: 'Gi1/0/11', to: 'ECRAN-S1', desc: 'Ecran tribune nord' }, { p: 'Gi1/0/12', to: 'ECRAN-S2', desc: 'Ecran tribune sud' }, { p: 'Gi1/0/20', to: 'CAISSE-07', desc: 'Caisse buvette' }, { p: 'Gi1/0/21', to: null, desc: 'Libre' }], cfg: 'ip igmp snooping vlan 30 static 239.10.1.1 interface gi1/0/20' }, 'ECRAN-S1': { kind: 'host', ip: '10.20.30.51/24', mac: 'bc:24:11:30:00:51', want: [{ g: LIVE, v: 2 }] } },
  hosts: [{ id: 'ENC-S', ip: '10.20.30.50/24', send: [{ g: LIVE, kbps: 6000 }] }, { id: 'ECRAN-S2', ip: '10.20.30.52/24', want: [{ g: LIVE, v: 2 }] }, { id: 'CAISSE-07', ip: '10.20.30.107/24' }],
  links: [], lans: [['SW-STADE', 'ENC-S'], ['SW-STADE', 'ECRAN-S1'], ['SW-STADE', 'ECRAN-S2'], ['SW-STADE', 'CAISSE-07']], pos: { 'ENC-S': [120, 140], 'SW-STADE': [360, 140], 'ECRAN-S1': [620, 60], 'ECRAN-S2': [620, 150], 'CAISSE-07': [620, 240] }, tag: { 'SW-STADE': 'VLAN 30' },
  objectives: [
    { t: 'Un querier IGMP répond dans le VLAN 30, avec l\'adresse 10.20.30.2', c: (L, A) => { const s = A.snoop(L, 'SW-STADE'); return !!s.q && s.q.ip === A.ip2n('10.20.30.2'); } },
    { t: 'Le snooping reste actif et a appris les deux écrans pour 239.10.1.1', c: (L, A) => { const s = A.snoop(L, 'SW-STADE'), g = s.gr[LIVE]; return s.on && !!g && ['Gi1/0/11', 'Gi1/0/12'].every(p => g.ports.includes(p)); } },
    { t: 'ECRAN-S1 et ECRAN-S2 reçoivent le flux durablement', c: (L, A) => A.rx(L, 'ECRAN-S1', LIVE) && A.rx(L, 'ECRAN-S2', LIVE) },
    { t: 'Le port de CAISSE-07 ne reçoit plus la vidéo', c: (L, A) => !A.snoop(L, 'SW-STADE').fwd(LIVE).includes('Gi1/0/20') },
    { t: 'Configuration de SW-STADE sauvegardée', c: (L, A) => A.saved(L, 'SW-STADE') },
  ],
  hints: ['Le commutateur n\'apprend les abonnés qu\'en écoutant les réponses aux questions IGMP. Qui pose les questions dans ce VLAN ? <code>show ip igmp snooping querier</code> et <code>show ip igmp snooping groups</code> te le disent.', 'Écoute depuis ECRAN-S1 : <code>sudo tcpdump -ni eth0 igmp</code>. Aucune « igmp query » : les abonnements expirent, et le port est retiré.', 'Sur un Catalyst, le querier s\'active globalement : <code>ip igmp snooping querier</code>. Sans interface VLAN dotée d\'une IP, il lui faut une adresse source : <code>ip igmp snooping querier address 10.20.30.2</code>.', 'La caisse a une entrée de type « user » : retire-la avec <code>no ip igmp snooping vlan 30 static 239.10.1.1 interface gi1/0/20</code>, puis <code>write memory</code>.'],
  solutionSteps: ['Constater : <code>show ip igmp snooping querier</code> est vide, <code>show ip igmp snooping groups</code> ne montre que l\'entrée statique de la caisse.', 'Activer le querier et lui donner une adresse source du VLAN : les écrans répondent à chaque question, les ports restent appris.', 'Retirer l\'entrée statique posée sur le port de la caisse.', 'Contrôler avec <code>show ip igmp snooping groups</code> : deux ports, type igmp. Sauvegarder.'],
  solution: { 'SW-STADE': 'enable\nshow ip igmp snooping querier\nshow ip igmp snooping groups\nconfigure terminal\nip igmp snooping querier address 10.20.30.2\nip igmp snooping querier\nno ip igmp snooping vlan 30 static 239.10.1.1 interface gi1/0/20\nend\nshow ip igmp snooping groups\nwrite memory' },
},
// =================================================================== 3
{ id: 'encmcast-3', n: 3, title: 'Le chemin de retour', level: 'Intermédiaire', mins: 25,
  brief: '<p>Une fibre directe relie désormais <b>R1 et R3</b>, et OSPF la préfère. Depuis, plus aucune image au stade ni au siège : pourtant tous les pings unicast passent.</p><ul><li><b>R3</b> : la fibre R1 – R3 doit transporter le multicast, comme le reste du réseau.</li><li><b>R4</b> joint la régie et R2 par le <b>pont radio d\'Ondalis</b> (statiques vers 10.0.34.1), une exigence du contrat. Ce pont <b>ne transporte pas le multicast</b> : PIM y est interdit. Fais passer la seule vérification RPF par R2 (10.0.24.1), <b>sans toucher aux routes unicast</b>.</li></ul>' + PLAN,
  routers: campus({ radio: true, all: RP2, r1: pimOn('gi1', 'gi3'), r2: lines(pimOn('gi1', 'gi2', 'gi3', 'lo0'), cfgIf('gi2', 'ip ospf cost 10')), r3: lines(pimOn('gi1', 'gi3'), cfgIf('gi1', 'ip ospf cost 10')), r4: lines(pimOn('gi1', 'gi3'), 'ip route 10.20.10.0 255.255.255.0 10.0.34.1', 'ip route 10.255.0.2 255.255.255.255 10.0.34.1') }),
  hosts: [{ id: 'ENC01', ...enc([{ g: LIVE, kbps: 6000 }]) }, { id: 'ECRAN-S1', ip: '10.20.30.51/24', want: [{ g: LIVE }] }, { id: 'POSTE-A1', ip: '10.20.40.61/24', want: [{ g: LIVE }] }],
  links: [L12, L23, L24, L13, ['R3:Gi4', 'R4:Gi2']], lans: [['R1:Gi3', 'ENC01'], ['R3:Gi3', 'ECRAN-S1'], ['R4:Gi3', 'POSTE-A1']], pos: { ...pick(cPos, 'ENC01', 'R1', 'R2', 'R3'), R4: [325, 238], 'ECRAN-S1': [700, 130], 'POSTE-A1': [170, 246] }, side: { R2: 'a', R4: 'r' }, tag,
  objectives: [
    { t: 'R1 et R3 sont voisins PIM sur la fibre directe', c: (L, A) => A.nbr(L, 'R1', 'R3') },
    { t: 'Sur R3, le RPF vers 10.20.10.50 passe par 10.0.13.1', c: (L, A) => A.rpfVia(L, 'R3', SRC, '10.0.13.1') },
    { t: 'ECRAN-S1 affiche le match', c: (L, A) => A.rx(L, 'ECRAN-S1', LIVE, SRC) },
    { t: 'Sur R4, le RPF vers la régie et vers le RP passe par 10.0.24.1', c: (L, A) => A.rpfVia(L, 'R4', SRC, '10.0.24.1') && A.rpfVia(L, 'R4', '10.255.0.2', '10.0.24.1') },
    { t: 'POSTE-A1 affiche le match, unicast toujours par le pont radio et sans PIM dessus', c: (L, A) => A.rx(L, 'POSTE-A1', LIVE, SRC) && A.route(L, 'R4', SRC).nhs[0].nh === A.ip2n('10.0.34.1') && !A.R(L, 'R4').ifs.Gi2.pim && !A.R(L, 'R3').ifs.Gi4.pim },
    { t: 'Configuration sauvegardée sur R1, R3 et R4', c: (L, A) => A.saved(L, 'R1', 'R3', 'R4') },
  ],
  hints: ['Commence par R3 : <code>show ip mroute 239.10.1.1</code> montre « Incoming interface: Null, RPF nbr 0.0.0.0 ». Demande ensuite <code>show ip rpf 10.255.0.2</code> et compare avec <code>show ip route 10.255.0.2</code>.', 'La route unicast de R3 sort par Gi2, où PIM n\'est pas activé : aucun voisin PIM à qui envoyer le Join. Il manque <code>ip pim sparse-mode</code> aux <b>deux</b> bouts de la fibre.', 'Sur R4, tu ne peux ni changer la route ni activer PIM sur le pont radio. Une route multicast statique ne sert qu\'à la vérification RPF : <code>ip mroute &lt;réseau&gt; &lt;masque&gt; &lt;voisin PIM&gt;</code>.', 'Il en faut une pour la source (<code>ip mroute 10.20.10.0 255.255.255.0 10.0.24.1</code>) et une pour le RP (<code>ip mroute 10.255.0.2 255.255.255.255 10.0.24.1</code>). Vérifie : <code>show ip rpf</code> affiche « multicast (static) ».'],
  solutionSteps: ['Diagnostiquer sur R3 : <code>show ip rpf 10.255.0.2</code> échoue alors que la route existe, parce que son interface de sortie n\'a pas PIM.', 'Activer PIM sur Gi2 de R1 et Gi2 de R3 : l\'adjacence monte, le Join part vers R1.', 'Sur R4, poser deux <code>ip mroute</code> vers 10.0.24.1 : la table multicast statique (distance 0) l\'emporte sur les statiques unicast (distance 1).', 'Vérifier avec <code>show ip rpf</code>, puis que <code>show ip route</code> n\'a pas bougé. Sauvegarder.'],
  solOrder: ['R3', 'R1', 'R4'],
  solution: {
    R3: 'enable\nshow ip mroute 239.10.1.1\nshow ip rpf 10.255.0.2\nshow ip route 10.255.0.2\nconfigure terminal\ninterface gi2\n ip pim sparse-mode\nend\nwrite memory',
    R1: 'enable\nconfigure terminal\ninterface gi2\n ip pim sparse-mode\nend\nshow ip pim interface\nwrite memory',
    R4: 'enable\nshow ip rpf 10.20.10.50\nconfigure terminal\nip mroute 10.20.10.0 255.255.255.0 10.0.24.1\nip mroute 10.255.0.2 255.255.255.255 10.0.24.1\nend\nshow ip rpf 10.20.10.50\nmtrace 10.20.10.50 10.20.40.61 239.10.1.1\nwrite memory',
  },
},
// =================================================================== 4
{ id: 'encmcast-4', n: 4, title: 'Deux routeurs, un seul LAN', level: 'Intermédiaire', mins: 25,
  brief: '<p>Le LAN du stade (10.20.30.0/24) a maintenant deux routeurs : <b>R3</b> (.2, lien principal) et <b>R4</b> (.3, secours). R4 vient d\'être remplacé dans l\'urgence, et les écrans sont noirs depuis. R3, lui, « n\'a aucun problème ».</p><ul><li>Fais de <b>R3</b> le Designated Router du LAN, avec une priorité de <b>200</b>, sans retirer PIM de R4.</li><li>Répare R4 pour qu\'il soit un vrai secours : voisin PIM de R2.</li><li>Passe le LAN en <b>IGMPv3</b> sur les deux routeurs.</li><li>Pour tester sans écran, abonne l\'interface Gi3 de R3 au groupe de test <b>239.10.1.9</b>.</li></ul><p><b>Liens</b> : R1 – R2 10.0.12.0/30, R2 – R3 10.0.23.0/30, R2 – R4 10.0.24.0/30 (Gi1 côté R3 et R4).</p>',
  routers: { ...pick(campus({ tri: false, all: RP2, r1: pimOn('gi1', 'gi3'), r2: pimOn('gi1', 'gi2', 'gi3', 'lo0') }), 'R1', 'R2'),
    R3: { ifs: { Gi1: { ip: '10.0.23.2/30', desc: 'Vers R2' }, Gi3: { ip: '10.20.30.2/24', desc: 'LAN ecrans du stade' }, Lo0: lo(3) }, cfg: lines(ospf(3, 'gi3'), RP2, pimOn('gi1', 'gi3')) },
    R4: { ifs: { Gi1: { ip: '10.0.24.2/30', desc: 'Vers R2 (secours)' }, Gi3: { ip: '10.20.30.3/24', desc: 'LAN ecrans du stade' }, Lo0: lo(4) }, cfg: lines(ospf(4, 'gi3'), RP2, pimOn('gi3')) } },
  hosts: [{ id: 'ENC01', ...enc([{ g: LIVE, kbps: 6000 }]) }, { id: 'ECRAN-S1', ip: '10.20.30.51/24', want: [{ g: LIVE }] }],
  links: [L12, L23, L24], lans: [['R1:Gi3', 'ENC01'], ['R3:Gi3', 'ECRAN-S1'], ['R4:Gi3', 'ECRAN-S1']], pos: { ENC01: [62, 150], R1: [190, 150], R2: [350, 150], R3: [540, 70], R4: [540, 226], 'ECRAN-S1': [700, 150] }, tag: { ...tag, R2: 'Lo0 10.255.0.2', R3: 'Gi3 10.20.30.2', R4: 'Gi3 10.20.30.3' }, side: { R2: 'a', R3: 'a' },
  objectives: [
    { t: 'R3 est le Designated Router du LAN du stade, priorité 200', c: (L, A) => A.dr(L, '10.20.30.0/24') === 'R3' && A.R(L, 'R3').ifs.Gi3.drp === 200 },
    { t: 'R4 est voisin PIM de R2 et de R3 : secours prêt', c: (L, A) => A.nbr(L, 'R4', 'R2') && A.nbr(L, 'R4', 'R3') },
    { t: 'IGMPv3 sur les deux interfaces du LAN', c: (L, A) => ['R3', 'R4'].every(r => A.R(L, r).ifs.Gi3.igv === 3 && A.R(L, r).ifs.Gi3.pim) },
    { t: 'ECRAN-S1 affiche le match par R3', c: (L, A) => A.rx(L, 'ECRAN-S1', LIVE, SRC) && A.oil(L, 'R3', SRC, LIVE, 'Gi3') },
    { t: 'R3 est abonné à 239.10.1.9, et l\'arbre remonte jusqu\'au RP', c: (L, A) => A.R(L, 'R3').ifs.Gi3.joins.some(j => j.g === A.ip2n('239.10.1.9')) && A.oil(L, 'R2', '*', '239.10.1.9', 'Gi2') },
    { t: 'Configuration de R3 et R4 sauvegardée', c: (L, A) => A.saved(L, 'R3', 'R4') },
  ],
  hints: ['Deux élections différentes sur ce LAN : <code>show ip igmp interface gi3</code> les affiche toutes les deux. Qui pose les questions ? Qui a la charge d\'envoyer les Join PIM vers le RP ?', 'Le DR est R4 (adresse la plus haute à priorité égale). Or <code>show ip pim neighbor</code> sur R4 ne montre pas R2 : le DR ne peut rien demander en amont, et R3 se tait parce qu\'il n\'est pas DR.', 'Sur R3, <code>interface gi3</code> puis <code>ip pim dr-priority 200</code>. Sur R4, <code>interface gi1</code> puis <code>ip pim sparse-mode</code>. Sur les deux Gi3 : <code>ip igmp version 3</code>.', 'Le test : <code>ip igmp join-group 239.10.1.9</code> sous Gi3 de R3, puis <code>ping 239.10.1.9 source gi3</code> depuis R1 : R3 répond.'],
  solutionSteps: ['Lire les rôles : <code>show ip igmp interface gi3</code> donne le querier (adresse la plus basse, R3) et le DR (R4).', 'Donner la priorité 200 à R3 : la réélection est immédiate, le DR est préemptif.', 'Activer PIM sur Gi1 de R4 : si R3 tombe, R4 saura construire l\'arbre.', 'Passer Gi3 en IGMPv3 des deux côtés : la version doit être identique sur tous les routeurs d\'un LAN.', 'Abonner R3 au groupe de test et pinguer depuis R1. Sauvegarder.'],
  solOrder: ['R4', 'R3', 'R1'],
  solution: {
    R4: 'enable\nshow ip igmp interface gi3\nshow ip pim neighbor\nconfigure terminal\ninterface gi1\n ip pim sparse-mode\ninterface gi3\n ip igmp version 3\nend\nwrite memory',
    R3: 'enable\nconfigure terminal\ninterface gi3\n ip pim dr-priority 200\n ip igmp version 3\n ip igmp join-group 239.10.1.9\nend\nshow ip pim interface\nshow ip igmp groups\nwrite memory',
    R1: 'enable\nping 239.10.1.9 source gi3',
  },
},
// =================================================================== 5
{ id: 'encmcast-5', n: 5, title: 'Une source, pas une autre', level: 'Intermédiaire', mins: 25,
  brief: '<p>La régie diffuse le signal officiel en <b>SSM</b> : groupe <b>232.10.1.1</b>, source <b>10.20.10.50</b>. Un encodeur de test oublié (<b>10.20.10.66</b>) émet une mire vers <b>le même groupe</b>, et les écrans mélangent les deux images.</p><p>Les écrans demandent bien « (10.20.10.50, 232.10.1.1) », mais le réseau ne sait pas en tenir compte.</p><ul><li>Active SSM pour la plage <b>232.0.0.0/8</b> sur les <b>quatre</b> routeurs.</li><li>Donne aux LAN du stade et du siège la version d\'IGMP qui transporte la source.</li><li>Le match en 239.10.1.1 doit continuer à fonctionner.</li></ul>' + PLAN,
  routers: campus({ all: RP2, r1: pimOn('gi1', 'gi2', 'gi3'), r2: pimOn('gi1', 'gi2', 'gi3', 'lo0'), r3: pimOn('gi1', 'gi2', 'gi3'), r4: pimOn('gi1', 'gi3'), more: { 'ECRAN-S1': { kind: 'host', ip: '10.20.30.51/24', gw: '10.20.30.1', mac: 'bc:24:11:30:00:51', want: [{ g: '232.10.1.1', src: SRC, v: 3 }] } } }),
  hosts: [{ id: 'ENC01', ...enc([{ g: LIVE, kbps: 6000 }, { g: '232.10.1.1', kbps: 8000 }]) }, { id: 'ENC-TEST', ip: '10.20.10.66/24', send: [{ g: '232.10.1.1', kbps: 8000 }] }, { id: 'ECRAN-S2', ip: '10.20.30.52/24', want: [{ g: LIVE }] }, { id: 'POSTE-A1', ip: '10.20.40.61/24', want: [{ g: '232.10.1.1', src: SRC, v: 3 }] }],
  links: [L12, L23, L24, L13], lans: [['R1:Gi3', 'ENC01'], ['R1:Gi3', 'ENC-TEST'], ['R3:Gi3', 'ECRAN-S1'], ['R3:Gi3', 'ECRAN-S2'], ['R4:Gi3', 'POSTE-A1']], pos: { ...cPos, ENC01: [62, 76], 'ENC-TEST': [62, 188] }, side: cSide, tag,
  objectives: [
    { t: '232.0.0.0/8 est traité en SSM sur R1, R2, R3 et R4', c: (L, A) => ['R1', 'R2', 'R3', 'R4'].every(r => A.mode(L, r, '232.10.1.1') === 'M' && A.mode(L, r, '232.200.1.1') === 'M') },
    { t: 'IGMPv3 sur les LAN du stade et du siège', c: (L, A) => A.R(L, 'R3').ifs.Gi3.igv === 3 && A.R(L, 'R4').ifs.Gi3.igv === 3 },
    { t: 'ECRAN-S1 ne reçoit que la source officielle', c: (L, A) => A.mode(L, 'R3', '232.10.1.1') === 'M' && A.only(L, 'ECRAN-S1', '232.10.1.1', SRC) },
    { t: 'POSTE-A1 ne reçoit que la source officielle', c: (L, A) => A.mode(L, 'R4', '232.10.1.1') === 'M' && A.only(L, 'POSTE-A1', '232.10.1.1', SRC) },
    { t: 'Aucun arbre partagé (*, 232.10.1.1) sur le RP', c: (L, A) => !A.mr(L, 'R2', '*', '232.10.1.1') },
    { t: 'Le match 239.10.1.1 arrive toujours sur ECRAN-S2, en sparse mode', c: (L, A) => A.rx(L, 'ECRAN-S2', LIVE, SRC) && A.mode(L, 'R3', LIVE) === 'S' && A.mode(L, 'R3', '232.10.1.1') === 'M' },
    { t: 'Configuration des quatre routeurs sauvegardée', c: (L, A) => A.saved(L, 'R1', 'R2', 'R3', 'R4') },
  ],
  hints: ['Ouvre ECRAN-S1 : <code>sudo tcpdump -ni eth0 -v igmp</code>. La question du routeur est en version 2 : le poste répond en version 2, et la source demandée disparaît du message.', 'Une seule commande globale réserve 232.0.0.0/8 à SSM : <code>ip pim ssm default</code>. Elle est nécessaire sur tous les routeurs, sinon certains continuent à chercher un RP pour ce groupe.', 'Sous Gi3 de R3 et Gi3 de R4 : <code>ip igmp version 3</code>. Vérifie avec <code>show ip igmp groups 232.10.1.1 detail</code> : mode INCLUDE et liste des sources.', 'Contrôle final : <code>show ip mroute 232.10.1.1</code> sur R3 montre une seule entrée (S,G), flags <code>sTI</code>, et sur R2 aucun (*, 232.10.1.1).'],
  solutionSteps: ['Sur chaque routeur : <code>ip pim ssm default</code>. Plus de RP ni d\'arbre partagé pour 232/8.', 'Passer les LAN des récepteurs en IGMPv3 : les postes remontent en v3 et indiquent leur source.', 'Vérifier sur ECRAN-S1 avec <code>tcpdump -v</code>, puis sur R3 avec <code>show ip igmp groups 232.10.1.1 detail</code>.', 'Sauvegarder partout.'],
  solOrder: ['R3', 'R4', 'R2', 'R1', 'ECRAN-S1'],
  solution: {
    R3: 'enable\nconfigure terminal\nip pim ssm default\ninterface gi3\n ip igmp version 3\nend\nshow ip igmp groups 232.10.1.1 detail\nshow ip mroute 232.10.1.1\nwrite memory',
    R4: 'enable\nconfigure terminal\nip pim ssm default\ninterface gi3\n ip igmp version 3\nend\nwrite memory',
    R2: 'enable\nconfigure terminal\nip pim ssm default\nend\nshow ip mroute 232.10.1.1\nwrite memory',
    R1: 'enable\nconfigure terminal\nip pim ssm default\nend\nshow ip mroute ssm\nwrite memory',
    'ECRAN-S1': 'sudo tcpdump -ni eth0 -v igmp',
  },
},
// =================================================================== 6
{ id: 'encmcast-6', n: 6, title: 'L\'intercom', level: 'Avancé', mins: 30,
  brief: '<p>L\'intercom de production relie la régie, le stade et le siège : chaque poste <b>parle et écoute</b> sur <b>239.20.1.1</b>. Avec trois postes, le sparse mode crée déjà trois entrées (S,G) par routeur. Samedi, il y en aura deux cents.</p><p>Fais passer <b>239.20.0.0/16</b> en <b>PIM bidirectionnel</b> :</p><ul><li>un second RP dédié sur R2 : <b>Loopback1, 10.255.0.22/32</b>, avec PIM et annoncée dans OSPF (<code>ip ospf 1 area 0</code>) ;</li><li>une ACL standard nommée <b>INTERCOM</b> pour la plage, sur chaque routeur ;</li><li>le mode bidir activé sur <b>les quatre</b> routeurs, sans exception.</li></ul><p>Le reste (239.10.0.0/16) garde le RP 10.255.0.2 en sparse mode.</p>' + PLAN,
  routers: campus({ all: RP2, r1: pimOn('gi1', 'gi2', 'gi3'), r2: pimOn('gi1', 'gi2', 'gi3', 'lo0'), r3: pimOn('gi1', 'gi2', 'gi3'), r4: pimOn('gi1', 'gi3') }),
  hosts: [{ id: 'ENC01', ...enc([{ g: LIVE, kbps: 6000 }]) }, { id: 'INTER-1', ip: '10.20.10.71/24', send: [{ g: '239.20.1.1', kbps: 64, size: 200 }], want: [{ g: '239.20.1.1' }] }, { id: 'INTER-2', ip: '10.20.30.72/24', send: [{ g: '239.20.1.1', kbps: 64, size: 200 }], want: [{ g: '239.20.1.1' }] }, { id: 'INTER-3', ip: '10.20.40.73/24', send: [{ g: '239.20.1.1', kbps: 64, size: 200 }], want: [{ g: '239.20.1.1' }] }, { id: 'ECRAN-S1', ip: '10.20.30.51/24', want: [{ g: LIVE }] }],
  links: [L12, L23, L24, L13], lans: [['R1:Gi3', 'ENC01'], ['R1:Gi3', 'INTER-1'], ['R3:Gi3', 'ECRAN-S1'], ['R3:Gi3', 'INTER-2'], ['R4:Gi3', 'INTER-3']], pos: { ...pick(cPos, 'R1', 'R2', 'R3', 'R4'), ENC01: [62, 76], 'INTER-1': [62, 188], 'ECRAN-S1': [700, 76], 'INTER-2': [700, 188], 'INTER-3': [560, 244] }, side: cSide, tag,
  objectives: [
    { t: 'Le RP 10.255.0.22 existe sur R2 (Loopback1, PIM actif) et les autres routeurs le joignent', c: (L, A) => { const i = A.R(L, 'R2').ifs.Lo1; return !!i && i.ip === A.ip2n('10.255.0.22') && !!i.pim && ['R1', 'R3', 'R4'].every(r => A.reach(L, r, '10.255.0.22')); } },
    { t: 'PIM bidirectionnel activé sur les quatre routeurs', c: (L, A) => ['R1', 'R2', 'R3', 'R4'].every(r => A.R(L, r).bidir) },
    { t: '239.20.1.1 est en mode bidir avec le RP 10.255.0.22 partout', c: (L, A) => ['R1', 'R2', 'R3', 'R4'].every(r => A.mode(L, r, '239.20.1.1') === 'B' && A.rp(L, r, '239.20.1.1') === '10.255.0.22') },
    { t: 'Plus aucune entrée (S, 239.20.1.1) sur R2, seulement (*,G) avec le flag B', c: (L, A) => A.flag(L, 'R2', '*', '239.20.1.1', 'B') && !['10.20.10.71', '10.20.30.72', '10.20.40.73'].some(s => A.mr(L, 'R2', s, '239.20.1.1')) },
    { t: 'Les trois postes d\'intercom s\'entendent tous, en bidir', c: (L, A) => A.mode(L, 'R3', '239.20.1.1') === 'B' && ['INTER-1', 'INTER-2', 'INTER-3'].every(h => (L.c.rx[h + '|239.20.1.1'] || []).length === 2) },
    { t: 'Le match reste en sparse mode avec le RP 10.255.0.2, et ECRAN-S1 le reçoit', c: (L, A) => A.R(L, 'R2').bidir && ['R1', 'R2', 'R3', 'R4'].every(r => A.mode(L, r, LIVE) === 'S' && A.rp(L, r, LIVE) === '10.255.0.2') && A.rx(L, 'ECRAN-S1', LIVE, SRC) },
    { t: 'Configuration des quatre routeurs sauvegardée', c: (L, A) => A.saved(L, 'R1', 'R2', 'R3', 'R4') },
  ],
  hints: ['Une même adresse de RP ne peut pas servir au sparse mode et au bidir : voilà pourquoi il faut une seconde loopback. Commence par R2, puis fais la même configuration globale sur les trois autres.', 'L\'ACL : <code>ip access-list standard INTERCOM</code>, puis <code>permit 239.20.0.0 0.0.255.255</code> (masque générique, comme pour toute ACL).', 'Sur chaque routeur : <code>ip pim bidir-enable</code>, puis <code>ip pim rp-address 10.255.0.22 INTERCOM bidir</code>. Un seul routeur oublié, et ses voisins cessent de lui envoyer des Join pour ce RP.', 'Vérifie avec <code>show ip pim interface df</code> (un DF par lien) et <code>show ip mroute 239.20.1.1</code> : flag B, « Bidir-Upstream », aucune ligne (S,G).'],
  solutionSteps: ['Sur R2, créer Loopback1 en 10.255.0.22/32, y activer PIM et l\'annoncer dans OSPF.', 'Sur les quatre routeurs : <code>ip pim bidir-enable</code>, l\'ACL INTERCOM et la correspondance <code>ip pim rp-address 10.255.0.22 INTERCOM bidir</code>.', 'Contrôler l\'élection des Designated Forwarders : <code>show ip pim interface df</code>.', 'Contrôler la table : les entrées (S,G) de l\'intercom ont disparu. Sauvegarder.'],
  solOrder: ['R2', 'R1', 'R3', 'R4'],
  solution: {
    R2: 'enable\nshow ip mroute 239.20.1.1\nconfigure terminal\ninterface loopback1\n ip address 10.255.0.22 255.255.255.255\n ip pim sparse-mode\n ip ospf 1 area 0\nexit\nip pim bidir-enable\nip access-list standard INTERCOM\n permit 239.20.0.0 0.0.255.255\nexit\nip pim rp-address 10.255.0.22 INTERCOM bidir\nend\nshow ip pim rp mapping\nwrite memory',
    R1: 'enable\nconfigure terminal\nip pim bidir-enable\nip access-list standard INTERCOM\n permit 239.20.0.0 0.0.255.255\nexit\nip pim rp-address 10.255.0.22 INTERCOM bidir\nend\nwrite memory',
    R3: 'enable\nconfigure terminal\nip pim bidir-enable\nip access-list standard INTERCOM\n permit 239.20.0.0 0.0.255.255\nexit\nip pim rp-address 10.255.0.22 INTERCOM bidir\nend\nshow ip pim interface df\nshow ip mroute 239.20.1.1\nwrite memory',
    R4: 'enable\nconfigure terminal\nip pim bidir-enable\nip access-list standard INTERCOM\n permit 239.20.0.0 0.0.255.255\nexit\nip pim rp-address 10.255.0.22 INTERCOM bidir\nend\nwrite memory',
  },
},
// =================================================================== 7
{ id: 'encmcast-7', n: 7, title: 'Deux rendez-vous valent mieux qu\'un', level: 'Avancé', mins: 30,
  brief: '<p>Karim a relu le plan : « Un seul RP ? Et si R2 redémarre pendant le match ? » Tu proposes l\'<b>anycast RP</b> : <b>R2 et R4</b> portent la même adresse <b>10.255.0.100</b>, et <b>MSDP</b> leur permet de se raconter leurs sources.</p><ul><li><b>Loopback1</b> 10.255.0.100/32 sur R2 et R4, avec PIM et annoncée dans OSPF.</li><li>Les quatre routeurs utilisent ce RP ; l\'ancien (10.255.0.2) est retiré.</li><li>Session MSDP entre les <b>Loopback0</b> de R2 et R4, qui sert aussi d\'<b>originator-id</b>.</li></ul><p>Pour réussir, le match (régie) doit atteindre le stade, et la caméra du stade (<b>239.10.2.1</b>) doit atteindre CTRL-01.</p>' + PLAN2,
  routers: duo({ all: 'ip pim rp-address 10.255.0.2' }),
  hosts: [{ id: 'ENC01', ...enc([{ g: LIVE, kbps: 6000 }]) }, { id: 'CTRL-01', ip: '10.20.20.41/24', want: [{ g: '239.10.2.1' }, { g: LIVE }] }, { id: 'CAM-S1', ip: '10.20.30.60/24', send: [{ g: '239.10.2.1', kbps: 4000 }] }, { id: 'ECRAN-S1', ip: '10.20.30.51/24', want: [{ g: LIVE }] }],
  links: dLinks, lans: [['R1:Gi3', 'ENC01'], ['R2:Gi3', 'CTRL-01'], ['R3:Gi3', 'CAM-S1'], ['R3:Gi3', 'ECRAN-S1']], pos: pick(dPos, 'ENC01', 'R1', 'R2', 'R4', 'R3', 'CTRL-01', 'CAM-S1', 'ECRAN-S1'), side: dSide, tag: dTag,
  objectives: [
    { t: 'R2 et R4 portent 10.255.0.100 sur Loopback1, avec PIM', c: (L, A) => ['R2', 'R4'].every(r => { const i = A.R(L, r).ifs.Lo1; return i && i.ip === A.ip2n(ANY) && !!i.pim; }) },
    { t: 'Les quatre routeurs utilisent le RP 10.255.0.100 et lui seul', c: (L, A) => ['R1', 'R2', 'R3', 'R4'].every(r => A.rp(L, r, LIVE) === ANY && A.R(L, r).rps.length === 1) },
    { t: 'Session MSDP Up entre 10.255.0.2 et 10.255.0.4', c: (L, A) => A.msdp(L, 'R2', 'R4') && !!A.R(L, 'R2').msdp.peers['10.255.0.4'] && !!A.R(L, 'R4').msdp.peers['10.255.0.2'] },
    { t: 'R4 a appris la source du match par MSDP, avec l\'origine 10.255.0.2', c: (L, A) => (L.c.sa.R4 || []).some(x => x.s === A.ip2n(SRC) && x.g === A.ip2n(LIVE) && x.rp === A.ip2n('10.255.0.2')) },
    { t: 'R2 a appris la caméra du stade par MSDP, avec l\'origine 10.255.0.4', c: (L, A) => (L.c.sa.R2 || []).some(x => x.s === A.ip2n('10.20.30.60') && x.rp === A.ip2n('10.255.0.4')) },
    { t: 'ECRAN-S1 et CTRL-01 reçoivent tout, avec les deux RP', c: (L, A) => A.msdp(L, 'R2', 'R4') && A.rx(L, 'ECRAN-S1', LIVE, SRC) && A.rx(L, 'CTRL-01', '239.10.2.1') && A.rx(L, 'CTRL-01', LIVE) },
    { t: 'Configuration des quatre routeurs sauvegardée', c: (L, A) => A.saved(L, 'R1', 'R2', 'R3', 'R4') },
  ],
  hints: ['Procède en trois temps : l\'adresse partagée sur R2 et R4, le nouveau RP partout, puis MSDP entre les deux RP. Entre l\'étape 2 et l\'étape 3, une partie des images manque : c\'est normal, chaque RP ne connaît que « ses » sources.', 'Sous <code>interface loopback1</code> : adresse 10.255.0.100 255.255.255.255, <code>ip pim sparse-mode</code>, <code>ip ospf 1 area 0</code>. Puis <code>ip pim rp-address 10.255.0.100</code> et <code>no ip pim rp-address 10.255.0.2</code> sur les quatre.', 'La session MSDP ne peut pas utiliser l\'adresse partagée : <code>ip msdp peer 10.255.0.4 connect-source loopback0</code> sur R2, et l\'inverse sur R4. Ajoute <code>ip msdp originator-id loopback0</code> des deux côtés.', 'Vérifie : <code>show ip msdp summary</code> (Up), <code>show ip msdp sa-cache</code> (une source apprise de chaque côté), <code>show ip mroute 239.10.1.1</code> sur R4 (flag M).'],
  solutionSteps: ['Créer Loopback1 (10.255.0.100/32) sur R2 et R4, avec PIM et OSPF : chaque routeur rejoint le RP le plus proche.', 'Déclarer 10.255.0.100 comme RP partout et retirer l\'ancien.', 'Monter MSDP entre les Loopback0, uniques, et annoncer cette loopback comme originator-id.', 'Lire les SA apprises de chaque côté, puis vérifier les images. Sauvegarder.'],
  solOrder: ['R2', 'R4', 'R1', 'R3'],
  solution: {
    R2: 'enable\nconfigure terminal\ninterface loopback1\n ip address 10.255.0.100 255.255.255.255\n ip pim sparse-mode\n ip ospf 1 area 0\nexit\nip pim rp-address 10.255.0.100\nno ip pim rp-address 10.255.0.2\nip msdp peer 10.255.0.4 connect-source loopback0\nip msdp originator-id loopback0\nend\nwrite memory',
    R4: 'enable\nconfigure terminal\ninterface loopback1\n ip address 10.255.0.100 255.255.255.255\n ip pim sparse-mode\n ip ospf 1 area 0\nexit\nip pim rp-address 10.255.0.100\nno ip pim rp-address 10.255.0.2\nip msdp peer 10.255.0.2 connect-source loopback0\nip msdp originator-id loopback0\nend\nshow ip msdp summary\nwrite memory',
    R1: 'enable\nconfigure terminal\nip pim rp-address 10.255.0.100\nno ip pim rp-address 10.255.0.2\nend\nwrite memory',
    R3: 'enable\nconfigure terminal\nip pim rp-address 10.255.0.100\nno ip pim rp-address 10.255.0.2\nend\nshow ip pim rp mapping\nwrite memory',
  },
},
// =================================================================== 8
{ id: 'encmcast-8', n: 8, title: 'Soir de match', level: 'Avancé', mins: 40,
  brief: '<p>18 h 40. Coup d\'envoi à 19 h. Cet après-midi, trois personnes ont « juste changé une ligne ». Le réseau a deux RP anycast (<b>10.255.0.100</b> sur R2 et R4, MSDP entre leurs Loopback0) et une plage SSM (232.0.0.0/8).</p><p><b>Symptômes</b> :</p><ul><li>ECRAN-S1 ne reçoit pas le match (239.10.1.1) ;</li><li>ECRAN-S2 ne reçoit pas le signal officiel SSM (232.10.1.1, source 10.20.10.50) ;</li><li>CTRL-01 ne voit pas la caméra du stade (239.10.2.1).</li></ul><p>Il y a <b>cinq erreurs</b>, réparties sur les routeurs R2, R3 et R4. Trouve-les avec les commandes <code>show</code>, corrige-les sans rien reconstruire, et sauvegarde les routeurs modifiés.</p>' + PLAN2,
  routers: duo({ cut: true, all: 'ip pim rp-address 10.255.0.100\nip pim ssm default', all3: 'ip pim rp-address 10.255.0.10\nip pim ssm default',
    r2: lines(anyLo, 'ip msdp peer 10.255.0.4 connect-source loopback0', 'ip msdp originator-id loopback0'),
    r4: lines(anyLo, 'ip msdp peer 10.255.0.2', 'ip msdp originator-id loopback0', 'ip mroute 10.20.10.0 255.255.255.0 10.20.40.254') }),
  hosts: [{ id: 'ENC01', ...enc([{ g: LIVE, kbps: 6000 }, { g: '232.10.1.1', kbps: 8000 }]) }, { id: 'CTRL-01', ip: '10.20.20.41/24', want: [{ g: '239.10.2.1' }] }, { id: 'CAM-S1', ip: '10.20.30.60/24', send: [{ g: '239.10.2.1', kbps: 4000 }] }, { id: 'ECRAN-S1', ip: '10.20.30.51/24', want: [{ g: LIVE }] }, { id: 'ECRAN-S2', ip: '10.20.30.52/24', want: [{ g: '232.10.1.1', src: SRC, v: 3 }] }],
  links: dLinks, lans: [['R1:Gi3', 'ENC01'], ['R2:Gi3', 'CTRL-01'], ['R3:Gi3', 'CAM-S1'], ['R3:Gi3', 'ECRAN-S1'], ['R3:Gi3', 'ECRAN-S2']], pos: dPos, side: dSide, tag: dTag,
  objectives: [
    { t: 'R1 et R2 sont de nouveau voisins PIM', c: (L, A) => A.nbr(L, 'R1', 'R2') },
    { t: 'R3 utilise le même RP que les autres : 10.255.0.100, et lui seul', c: (L, A) => A.rp(L, 'R3', LIVE) === ANY && A.R(L, 'R3').rps.length === 1 },
    { t: 'Session MSDP Up entre R2 et R4', c: (L, A) => A.msdp(L, 'R2', 'R4') },
    { t: 'Sur R4, le RPF vers la régie passe par R2 (10.0.24.1)', c: (L, A) => A.rpfVia(L, 'R4', SRC, '10.0.24.1') },
    { t: 'ECRAN-S1 affiche le match', c: (L, A) => A.rx(L, 'ECRAN-S1', LIVE, SRC) },
    { t: 'ECRAN-S2 affiche le signal officiel, en SSM', c: (L, A) => A.mode(L, 'R3', '232.10.1.1') === 'M' && A.only(L, 'ECRAN-S2', '232.10.1.1', SRC) },
    { t: 'CTRL-01 voit la caméra du stade', c: (L, A) => A.rx(L, 'CTRL-01', '239.10.2.1', '10.20.30.60') },
    { t: 'Configuration de R2, R3 et R4 sauvegardée', c: (L, A) => A.saved(L, 'R2', 'R3', 'R4') },
  ],
  hints: ['Suis toujours le même ordre, sur chaque routeur : <code>show ip pim neighbor</code> (les voisins attendus sont-ils tous là ?), <code>show ip pim rp mapping</code> (le même RP partout ?), <code>show ip rpf</code> (le chemin vers la source ?), <code>show ip igmp interface</code> (la bonne version ?), <code>show ip msdp summary</code>.', 'R2 ne voit que R4 : une de ses interfaces a perdu PIM. R3 a un RP qui se lit presque comme les autres. Sur R4, <code>show ip rpf 10.20.10.50</code> et <code>show running-config | include mroute</code> racontent une vieille histoire.', 'MSDP : compare <code>show ip msdp peer</code> des deux côtés, à la ligne « Connection source ». La session doit partir de l\'adresse que l\'autre attend. SSM : quelle version d\'IGMP transporte une source ?', 'Les cinq corrections : PIM sur Gi1 de R2 ; RP 10.255.0.100 sur R3 (et retirer 10.255.0.10) ; <code>ip igmp version 3</code> sur Gi3 de R3 ; <code>connect-source loopback0</code> sur R4 ; retirer l\'<code>ip mroute</code> de R4.'],
  solutionSteps: ['R2 : <code>show ip pim neighbor</code> ne montre pas R1. Remettre <code>ip pim sparse-mode</code> sur Gi1.', 'R3 : <code>show ip pim rp mapping</code> affiche 10.255.0.10. Remplacer par 10.255.0.100, et retirer l\'ancien.', 'R3 : <code>show ip igmp interface gi3</code> annonce la version 2. Passer en version 3 pour SSM.', 'R4 : retirer la route multicast statique vers un voisin disparu, puis redonner sa source à la session MSDP.', 'Relire <code>show ip mroute</code> sur R3 et R4, contrôler les trois images, sauvegarder.'],
  solOrder: ['R2', 'R3', 'R4'],
  solution: {
    R2: 'enable\nshow ip pim neighbor\nshow ip msdp summary\nconfigure terminal\ninterface gi1\n ip pim sparse-mode\nend\nwrite memory',
    R3: 'enable\nshow ip pim rp mapping\nshow ip igmp interface gi3\nconfigure terminal\nip pim rp-address 10.255.0.100\nno ip pim rp-address 10.255.0.10\ninterface gi3\n ip igmp version 3\nend\nwrite memory',
    R4: 'enable\nshow ip rpf 10.20.10.50\nshow running-config | include mroute\nconfigure terminal\nno ip mroute 10.20.10.0 255.255.255.0 10.20.40.254\nip msdp peer 10.255.0.2 connect-source loopback0\nend\nshow ip msdp summary\nshow ip msdp sa-cache\nshow ip mroute 239.10.1.1\nwrite memory',
  },
},
];
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

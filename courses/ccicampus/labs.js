/* Uptime — cours CCICAMPUS (CCIE, point 1.1) : les 8 missions, toutes au terminal IOS XE des Catalyst 9300 du campus.
   Pannes : 2, 3 et 7. Constructions : 1, 4 et 6. Optimisation mesurée : 5. Section de lab blanc : 8.
   Les objectifs lisent l'état calculé : joignabilité IPv4 et IPv6, taille des trames, membres des agrégats, charge, arbres, et
   comportement si un lien ou un équipement tombe (copie de travail). Toute solution conforme au cahier des charges est acceptée. */
(function (G) {
'use strict';
const X = G.CCAM, A = X.api;
const safe = f => (L, a) => { try { return !!f(L, a); } catch (e) { return false; } };
const obj = (t, f) => ({ t, c: safe(f) });
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const P = (L, d, i) => A.port(L, d, i);

// ================================================================ morceaux de configuration
const NAMES = { 10: 'FORMATION', 40: 'VOIX', 50: 'VIDEO', 60: 'STOCKAGE', 70: 'PRESSE', 99: 'GESTION', 200: 'SERVEURS', 900: 'TRANSIT', 999: 'NATIF', 2010: 'VISITEURS' };
const VL = l => l.map(v => `vlan ${v}\n name ${NAMES[v]}`).join('\n');
const HEAD = (n, l) => `hostname ${n}\nvtp domain AURORA\nvtp mode transparent\n${VL(l)}\nexit`;
const L3 = 'ip routing\nipv6 unicast-routing';
const SVI = (k, l) => l.map(v => { const o = v === 2010 ? 210 : v; return `interface Vlan${v}\n ip address 10.80.${o}.${k} 255.255.255.0\n ipv6 address 2001:db8:80:${o}::${k}/64\n no shutdown`; }).join('\n');
const TRUNK = (ifs, desc, al, x = '', nat = 999) => `interface ${/[-,]/.test(ifs) && !/^port-channel/i.test(ifs) ? 'range ' : ''}${ifs}\n description ${desc}\n switchport trunk native vlan ${nat}\n switchport trunk allowed vlan ${al}\n switchport mode trunk\n switchport nonegotiate${x}`;
const ACC = (ifn, v, desc, x = '\n spanning-tree portfast') => `interface ${ifn}\n description ${desc}\n switchport access vlan ${v}\n switchport mode access${x}`;
const j = (...l) => l.filter(Boolean).join('\n');

// ================================================================ prédicats communs
const both = (L, d, h, o) => { const n = X.hostNet(L, h); return A.ping(L, d, n.v4, o) && A.ping(L, d, n.v6, o); };
const talk = (L, a, b, o) => A.reach(L, a, b, o);
const trunkOk = (L, d, i, al, nat = 999) => { const p = P(L, d, i); return A.oper(L, d, i) === 'trunk' && p.native === nat && eq(p.allowed, al) && !A.inc(L, d, i); };
const mute = (L, d, i) => P(L, d, i).mode === 'trunk' && P(L, d, i).nonego;
const members = (L, d, po, mem, lacp) => { const s = A.po(L, d, po); return !!s && s.up && mem.every(m => s.mem[m] === 'P') && Object.keys(s.mem).length === mem.length && (lacp == null || mem.every(m => (P(L, d, m).cg.mode === 'on') !== lacp)); };
const saved = (L, ...ds) => ds.every(d => A.saved(L, d));
const edge = (L, d, i, v) => { const x = A.role(L, d, i, v); return !!x && x.edge && !x.filt; };
const cut = (...ks) => M => { for (const [d, i] of ks) M.D[d].ifs[i].shut = true; };
const dead = (d, f = () => true) => M => { for (const [n, i] of Object.entries(M.D[d].ifs)) if (/^(Gi|Te)/.test(n) && f(n)) i.shut = true; };
// brancher un commutateur étranger sur un port d'accès : que fait le port ?
const plug = (L, d, i, by) => { const M = A.fork(L, m => { m.links = m.links.concat({ a: { d, p: i }, b: { d: by, p: 'Gi1/0/24' } }); const b = m.D[by].ifs['Gi1/0/24']; b.shut = false; b.mode = 'trunk'; b.nonego = true; m.D[d].ifs[i].shut = false; }); return M.D[d].ifs[i].err; };
const quiet = L => A.storm(L).length === 0;

G.LABS = [
// =================================================================== 1
{
  id: 'ccicampus-1', n: 1, title: 'Un port, deux mondes', level: 'Fondation', mins: 30, kind: 'Construction',
  brief: `<p>La première salle de formation ouvre demain. <code>acc1</code> sort du carton : tout est à faire, jusqu'au trunk vers <code>dist1</code>.</p>
<p><b>Cahier des charges</b></p><ul>
<li>Lien <code>Te1/1/1</code> ↔ <code>Te1/1/1</code> : trunk statique et muet, natif <b>999</b>, et <b>seulement</b> les VLAN 10, 40, 99 et 2010, aux deux extrémités.</li>
<li><code>acc1</code> <code>Gi1/0/1</code> : un téléphone, et un poste derrière lui. Voix dans le <b>40</b>, données dans le <b>10</b>. <code>Gi1/0/2</code> : un poste, VLAN 10.</li>
<li><code>acc1</code> <code>Gi1/0/10</code> : la borne des visiteurs, dans le VLAN <b>2010</b> (<code>VISITEURS</code>). Sa passerelle existe déjà sur <code>dist1</code>, mais elle est <code>down</code>.</li>
<li>Gestion d'<code>acc1</code> : <code>10.80.99.11/24</code> et <code>2001:db8:80:99::11/64</code>.</li></ul>
<p><b>Contraintes</b></p><ul>
<li>L'audit interdit <b>CDP</b> sur les trois ports d'accès ; il doit rester actif sur le lien montant.</li>
<li>N'invente pas de numéro de VLAN, ne change aucune adresse de <code>dist1</code>.</li>
<li>Enregistre les deux configurations.</li></ul>`,
  routers: { acc1: {}, dist1: {} }, firstWindow: 'topo', vlan: 10,
  net: {
    devs: ['dist1', 'acc1', 'srv-voix', 'tel-form01', 'pc-form01', 'pc-form02', 'invite01'],
    links: [['dist1', 'Te1/1/1', 'acc1', 'Te1/1/1'], ['dist1', 'Gi1/0/20', 'srv-voix', 'eth0'], ['acc1', 'Gi1/0/1', 'tel-form01', 'sw'], ['tel-form01', 'pc', 'pc-form01', 'eth0'], ['acc1', 'Gi1/0/2', 'pc-form02', 'eth0'], ['acc1', 'Gi1/0/10', 'invite01', 'eth0']],
    cfg: { dist1: j(HEAD('dist1', [10, 40, 99, 999]), L3, SVI(1, [10, 40, 99, 2010]), ACC('Gi1/0/20', 40, 'srv-voix'), 'exit\nlldp run\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 24576'), acc1: 'hostname acc1' },
  },
  pos: { dist1: [330, 60], 'srv-voix': [560, 60], acc1: [330, 165], 'tel-form01': [130, 175], 'pc-form01': [60, 265], 'pc-form02': [330, 268], invite01: [560, 200] },
  objectives: [
    obj('Trunk statique et muet entre dist1 et acc1, natif 999 des deux côtés, configurations enregistrées', L => [['dist1', 'Te1/1/1'], ['acc1', 'Te1/1/1']].every(([d, i]) => mute(L, d, i) && A.oper(L, d, i) === 'trunk' && P(L, d, i).native === 999) && saved(L, 'dist1', 'acc1')),
    obj('Élagage manuel : 10, 40, 99 et 2010 autorisés sur les deux ports, rien de plus', L => trunkOk(L, 'dist1', 'Te1/1/1', [10, 40, 99, 2010]) && trunkOk(L, 'acc1', 'Te1/1/1', [10, 40, 99, 2010])),
    obj('La borne des visiteurs joint sa passerelle dans le VLAN 2010, en IPv4 et en IPv6', L => A.hostVlan(L, 'invite01') === 2010 && both(L, 'dist1', 'invite01')),
    obj('Le téléphone se trouve dans le VLAN 40 et joint le serveur d\'appels', L => A.phone(L, 'tel-form01') === 40 && talk(L, 'tel-form01', 'srv-voix')),
    obj('Les deux postes sont dans le VLAN 10 et joignent leur passerelle, en IPv4 et en IPv6', L => ['pc-form01', 'pc-form02'].every(h => A.hostVlan(L, h) === 10 && both(L, 'dist1', h))),
    obj('Aucun CDP sur les ports d\'accès d\'acc1, mais acc1 et dist1 se voient toujours par CDP', L => ['Gi1/0/1', 'Gi1/0/2', 'Gi1/0/10'].every(i => !P(L, 'acc1', i).cdp) && A.neighbors(L, 'acc1').some(n => n.d === 'dist1') && A.neighbors(L, 'dist1').some(n => n.d === 'acc1')),
    obj('acc1 répond en 10.80.99.11 et en 2001:db8:80:99::11 depuis dist1', L => A.ping(L, 'dist1', '10.80.99.11') && A.ping(L, 'dist1', '2001:db8:80:99::11')),
    obj('Rien n\'a cassé : le serveur d\'appels répond, dist1 garde ses adresses et sa racine', L => both(L, 'dist1', 'srv-voix') && [10, 40, 99, 2010].every(v => P(L, 'dist1', 'Vl' + v).ip === X.ip2n(`10.80.${v === 2010 ? 210 : v}.1`)) && A.rootOf(L, 'dist1', 40) === 'dist1'),
  ],
  hints: [
    'Fais les VLAN avant les ports : IOS XE crée à la volée un VLAN normal oublié, mais sans son nom, et un port dont le VLAN a été refusé reste <code>inactive</code>. Lis bien la réponse quand tu crées le 2010 sur acc1.',
    'Le numéro 2010 appartient à la plage étendue. En VTP version 1 ou 2, un commutateur <code>server</code>, réglage d\'usine, n\'en veut pas : <code>show vtp status</code>. Et la passerelle de dist1 est <code>down</code> parce qu\'il lui manque le VLAN lui-même.',
    'Un téléphone n\'invente pas son VLAN : le commutateur le lui annonce. Si CDP est interdit sur le port, il reste l\'autre protocole de voisinage. Il est coupé par défaut.',
    'acc1 : <code>vtp mode transparent</code>, les cinq VLAN, <code>lldp run</code>. Sur <code>Gi1/0/1</code> : <code>switchport access vlan 10</code>, <code>switchport voice vlan 40</code>, <code>no cdp enable</code>. dist1 : <code>vlan 2010</code>, puis le trunk.',
  ],
  solution: {
    acc1: `enable
show vtp status
configure terminal
vtp mode transparent
vlan 10
name FORMATION
vlan 40
name VOIX
vlan 99
name GESTION
vlan 999
name NATIF
vlan 2010
name VISITEURS
exit
lldp run
interface te1/1/1
description dist1 Te1/1/1
switchport trunk native vlan 999
switchport trunk allowed vlan 10,40,99,2010
switchport mode trunk
switchport nonegotiate
interface range gi1/0/1 - 2
switchport mode access
switchport access vlan 10
no cdp enable
spanning-tree portfast
interface gi1/0/1
switchport voice vlan 40
interface gi1/0/10
switchport mode access
switchport access vlan 2010
no cdp enable
spanning-tree portfast
interface vlan 99
ip address 10.80.99.11 255.255.255.0
ipv6 address 2001:db8:80:99::11/64
no shutdown
end
write memory`,
    dist1: `enable
configure terminal
vlan 2010
name VISITEURS
exit
interface te1/1/1
description acc1 Te1/1/1
switchport trunk native vlan 999
switchport trunk allowed vlan 10,40,99,2010
switchport mode trunk
switchport nonegotiate
end
show interfaces trunk
show cdp neighbors
ping 10.80.99.11
ping 2001:db8:80:99::11
ping 10.80.210.21
write memory`,
  },
  solOrder: ['acc1', 'dist1'],
},
// =================================================================== 2
{
  id: 'ccicampus-2', n: 2, title: 'Neuf mille octets, zéro réponse', level: 'Intermédiaire', mins: 30, kind: 'Panne',
  brief: `<p>Message de Sofiane, 7 h 50 : « La sauvegarde de <code>nas01</code> vers <code>sauv01</code> démarre, crée ses dossiers, puis reste figée. Le ping passe, pourtant. Et depuis lundi, en salle, les gros fichiers du NAS ne s'ouvrent plus sur certains postes. Un collègue dit que ça marche quand on force l'IPv4. Je ne sais plus quoi répondre. »</p>
<p>Les deux serveurs parlent en trames <b>jumbo</b> : 9000 octets de paquet IP. Lundi, quelqu'un a « passé le réseau en jumbo ».</p>
<p><b>Résultat attendu</b></p><ul>
<li><code>nas01</code> et <code>sauv01</code> échangent des paquets de <b>9000 octets, sans fragmentation</b>, en IPv4 et en IPv6.</li>
<li>Un poste du VLAN 10 (carte à 1500) doit rester joignable depuis le NAS : quand le paquet est trop gros, <code>dist1</code> doit <b>le dire</b>, dans les deux protocoles.</li></ul>
<p><b>Contraintes</b> : ne réduis la MTU d'aucun commutateur, ne touche pas aux serveurs. Prouve le résultat depuis <code>nas01</code> par un ping IPv4 et un ping IPv6 de 9000 octets vers <code>sauv01</code> (<code>10.80.60.20</code>, <code>2001:db8:80:60::20</code>). Enregistre.</p>`,
  routers: { nas01: {}, dist1: {}, acc2: {}, acc3: {} }, firstWindow: 't:nas01', vlan: 60,
  net: {
    devs: ['dist1', 'acc2', 'acc3', 'nas01', 'sauv01', 'pc-form01'],
    links: [['dist1', 'Te1/1/2', 'acc2', 'Te1/1/1'], ['dist1', 'Te1/1/3', 'acc3', 'Te1/1/1'], ['acc2', 'Te1/1/5', 'nas01', 'eth0'], ['acc3', 'Te1/1/5', 'sauv01', 'eth0'], ['acc2', 'Gi1/0/1', 'pc-form01', 'eth0']],
    cfg: {
      dist1: j(HEAD('dist1', [10, 60, 99, 999]), L3, 'system mtu 9198', SVI(1, [10, 60, 99]), 'interface Vlan10\n ip mtu 1500', TRUNK('Te1/1/2', 'acc2', '10,60,99'), TRUNK('Te1/1/3', 'acc3', '10,60,99', '\n mtu 1500'), 'exit\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 24576'),
      acc2: j(HEAD('acc2', [10, 60, 99, 999]), 'system mtu 9198', SVI(12, [99]), TRUNK('Te1/1/1', 'dist1', '10,60,99'), ACC('Te1/1/5', 60, 'nas01'), ACC('Gi1/0/1', 10, 'pc-form01')),
      acc3: j(HEAD('acc3', [10, 60, 99, 999]), SVI(13, [99]), TRUNK('Te1/1/1', 'dist1', '10,60,99'), ACC('Te1/1/5', 60, 'sauv01')),
    },
  },
  pos: { dist1: [380, 60], acc2: [200, 165], acc3: [560, 165], nas01: [90, 265], 'pc-form01': [290, 268], sauv01: [560, 268] },
  objectives: [
    obj('nas01 et sauv01 échangent 9000 octets en IPv4, sans fragmenter', L => A.ping(L, 'nas01', '10.80.60.20', { size: 9000, df: true }) && A.ping(L, 'sauv01', '10.80.60.10', { size: 9000, df: true })),
    obj('nas01 et sauv01 échangent 9000 octets en IPv6', L => A.ping(L, 'nas01', '2001:db8:80:60::20', { size: 9000 }) && A.ping(L, 'sauv01', '2001:db8:80:60::10', { size: 9000 })),
    obj('Chaque port du chemin accepte 9000 octets, dans les deux sens', L => [['acc2', 'Te1/1/5'], ['acc2', 'Te1/1/1'], ['dist1', 'Te1/1/2'], ['dist1', 'Te1/1/3'], ['acc3', 'Te1/1/1'], ['acc3', 'Te1/1/5']].every(([d, i]) => A.mtu(L, d, i) >= 9000)),
    obj('NAS vers poste : dist1 refuse un paquet trop gros en le disant, en IPv4 (DF) et en IPv6', L => A.why(L, 'nas01', '10.80.10.21', { size: 9000, df: true }) === 'frag' && A.why(L, 'nas01', '2001:db8:80:10::21', { size: 9000 }) === 'frag' && A.ping(L, 'nas01', '2001:db8:80:10::21', { size: 1500 })),
    obj('Preuve prise depuis nas01 : deux pings réussis de 9000 octets, IPv4 et IPv6', L => A.pinged(L, 'nas01', '10.80.60.20', 9000) && A.pinged(L, 'nas01', '2001:DB8:80:60::20', 9000)),
    obj('Rien n\'a cassé : MTU jamais réduite, gestion joignable, configurations enregistrées', L => L.D.dist1.mtu === 9198 && L.D.acc2.mtu === 9198 && A.ping(L, 'dist1', '10.80.99.12') && A.ping(L, 'dist1', '10.80.99.13') && both(L, 'dist1', 'pc-form01') && saved(L, 'dist1', 'acc2', 'acc3')),
  ],
  hints: [
    'Ne cherche pas la panne avec un petit ping : elle dépend de la taille. Depuis nas01 : <code>ping -M do -s 1472 10.80.60.20</code>, puis <code>-s 8972</code>. Personne ne répond, personne ne se plaint : le paquet meurt en couche 2.',
    'Avance commutateur par commutateur : depuis dist1, <code>ping 10.80.60.10 size 9000 df-bit</code>, puis <code>10.80.60.20</code>. Un seul côté échoue.',
    '<code>show system mtu</code> ne suffit pas : un port peut avoir sa propre valeur, qui l\'emporte. <code>show interfaces mtu</code> la montre. Et pour les postes, compare ce que <code>Vlan10</code> sait en IPv4 et en IPv6.',
    'Trois causes : <code>acc3</code> resté à 1500 (<code>system mtu 9198</code>), <code>dist1 Te1/1/3</code> bridé (<code>no mtu</code>), et <code>Vlan10</code> sans <code>ipv6 mtu 1500</code>, alors qu\'<code>ip mtu 1500</code> y est.',
  ],
  solution: {
    dist1: `enable
show system mtu
show interfaces mtu | include Te1/1
ping 10.80.60.10 size 9000 df-bit
ping 10.80.60.20 size 9000 df-bit
show running-config interface te1/1/3
show running-config interface vlan 10
configure terminal
interface te1/1/3
no mtu
interface vlan 10
ipv6 mtu 1500
end
write memory`,
    acc3: `enable
show system mtu
configure terminal
system mtu 9198
end
show interfaces mtu | include Te1/1/1
write memory`,
    nas01: `ip link
ping -M do -s 8972 -c 3 10.80.60.20
ping -c 3 -s 8952 2001:db8:80:60::20
ping -M do -s 8972 -c 2 10.80.10.21
ping -s 8952 -c 2 2001:db8:80:10::21`,
  },
  solOrder: ['dist1', 'acc3', 'nas01'],
},
// =================================================================== 3
{
  id: 'ccicampus-3', n: 3, title: 'Le lien qui parle sans écouter', level: 'Avancé', mins: 40, kind: 'Panne',
  brief: `<p>Depuis le passage des peintres dans le faux plafond, la salle d'<code>acc1</code> est isolée. Hugo a tout regardé : « Les ports sont verts, <code>show spanning-tree</code> est propre, le trunk est monté. Le réseau est <b>parfait</b>. Il ne marche pas. »</p>
<p>Le câbleur ne passe que demain. En attendant, le campus doit se défendre <b>tout seul</b>.</p>
<p><b>Résultat attendu</b></p><ul>
<li><code>pc-form01</code> joint <code>srv-voix</code> et <code>regie01</code>, en IPv4 et en IPv6, par le chemin encore sain.</li>
<li>Toute fibre entre deux commutateurs est surveillée par <b>UDLD en mode agressif, aux deux bouts</b>. Une fibre malade se coupe d'elle-même, et ne revient <b>pas</b> toute seule tant que le câbleur n'est pas passé.</li>
<li><b>Loop guard</b> protège <code>acc1</code>, <code>acc2</code> et <code>dist2</code>, au cas où des BPDU se tairaient.</li></ul>
<p><b>Contraintes</b> : ne ferme aucun port à la main (<code>shutdown</code>), ne change ni priorité ni coût. Vérifie <b>toutes</b> les fibres : rien ne dit qu'une seule a souffert. Enregistre.</p>`,
  routers: { acc1: {}, acc2: {}, dist1: {}, dist2: {} }, firstWindow: 'topo', vlan: 10,
  net: {
    devs: ['dist1', 'dist2', 'acc1', 'acc2', 'pc-form01', 'pc-form02', 'srv-voix', 'regie01'],
    links: [['dist1', 'Te1/1/8', 'dist2', 'Te1/1/8'], ['dist1', 'Te1/1/1', 'acc1', 'Te1/1/1'], ['dist2', 'Te1/1/1', 'acc1', 'Te1/1/2'], ['dist1', 'Te1/1/2', 'acc2', 'Te1/1/1'], ['dist2', 'Te1/1/2', 'acc2', 'Te1/1/2'], ['dist1', 'Gi1/0/20', 'srv-voix', 'eth0'], ['dist2', 'Gi1/0/20', 'regie01', 'eth0'], ['acc1', 'Gi1/0/1', 'pc-form01', 'eth0'], ['acc2', 'Gi1/0/1', 'pc-form02', 'eth0']],
    loss: [['acc1', 'Te1/1/1'], ['dist2', 'Te1/1/2']],
    cfg: {
      dist1: j(HEAD('dist1', [10, 40, 50, 99, 999]), L3, SVI(1, [10, 40, 50, 99]), TRUNK('Te1/1/1 - 2', 'acces', '10,99'), TRUNK('Te1/1/8', 'dist2', '10,40,50,99'), ACC('Gi1/0/20', 40, 'srv-voix'), 'exit\nudld aggressive\nerrdisable recovery cause udld\nerrdisable recovery interval 30\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 24576'),
      dist2: j(HEAD('dist2', [10, 40, 50, 99, 999]), SVI(2, [99]), TRUNK('Te1/1/1', 'acc1', '99'), TRUNK('Te1/1/2', 'acc2', '10,99'), TRUNK('Te1/1/8', 'dist1', '10,40,50,99'), ACC('Gi1/0/20', 50, 'regie01'), 'exit\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 28672'),
      acc1: j(HEAD('acc1', [10, 99, 999]), SVI(11, [99]), TRUNK('Te1/1/1 - 2', 'distribution', '10,99'), ACC('Gi1/0/1', 10, 'pc-form01')),
      acc2: j(HEAD('acc2', [10, 99, 999]), SVI(12, [99]), TRUNK('Te1/1/1 - 2', 'distribution', '10,99'), 'interface Te1/1/1\n udld port', ACC('Gi1/0/1', 10, 'pc-form02')),
    },
  },
  pos: { dist1: [230, 65], dist2: [530, 65], 'srv-voix': [70, 65], regie01: [690, 65], acc1: [230, 190], acc2: [530, 190], 'pc-form01': [230, 270], 'pc-form02': [530, 270] },
  objectives: [
    obj('pc-form01 joint srv-voix et regie01, en IPv4 et en IPv6', L => talk(L, 'pc-form01', 'srv-voix') && talk(L, 'pc-form01', 'regie01')),
    obj('La fibre dist1 ↔ acc1 est coupée par UDLD, pas à la main', L => (A.err(L, 'dist1', 'Te1/1/1') === 'udld' || A.err(L, 'acc1', 'Te1/1/1') === 'udld') && !P(L, 'dist1', 'Te1/1/1').shut && !P(L, 'acc1', 'Te1/1/1').shut),
    obj('L\'autre fibre malade est trouvée, et coupée par UDLD elle aussi', L => (A.err(L, 'dist2', 'Te1/1/2') === 'udld' || A.err(L, 'acc2', 'Te1/1/2') === 'udld') && !P(L, 'dist2', 'Te1/1/2').shut && !P(L, 'acc2', 'Te1/1/2').shut),
    obj('UDLD agressif aux deux bouts des trois fibres saines : état Bidirectional', L => [['dist1', 'Te1/1/8'], ['dist2', 'Te1/1/8'], ['dist2', 'Te1/1/1'], ['acc1', 'Te1/1/2'], ['dist1', 'Te1/1/2'], ['acc2', 'Te1/1/1']].every(([d, i]) => { const u = A.udld(L, d, i); return u && u.mode === 'aggressive' && u.st === 'Bidirectional'; })),
    obj('Aucune relance automatique après une coupure UDLD', L => ['dist1', 'dist2', 'acc1', 'acc2'].every(d => !L.D[d].err.causes.includes('udld')) && ['dist1', 'acc1', 'dist2', 'acc2'].some(d => Object.values(L.D[d].ifs).some(i => i.err === 'udld'))),
    obj('Loop guard protège chaque lien montant d\'acc1 et d\'acc2, et le lien de dist2 vers la racine', L => [['acc1', 'Te1/1/1'], ['acc1', 'Te1/1/2'], ['acc2', 'Te1/1/1'], ['acc2', 'Te1/1/2'], ['dist2', 'Te1/1/8']].every(([d, i]) => { const g = P(L, d, i).stp.guard; return g === 'loop' || (!g && L.D[d].stp.lgDef); })),
    obj('Rien n\'a cassé : pc-form02 joint tout le monde, dist1 reste racine, configurations enregistrées', L => talk(L, 'pc-form02', 'srv-voix') && talk(L, 'pc-form02', 'regie01') && A.rootOf(L, 'acc2', 10) === 'dist1' && quiet(L) && saved(L, 'dist1', 'dist2', 'acc1', 'acc2') && Object.values(L.D).every(d => !d.stp || Object.keys(d.stp.prio).every(v => [24576, 28672].includes(d.stp.prio[v])))),
  ],
  hints: [
    'Un spanning tree propre dit seulement que les BPDU <b>arrivent</b>. Elles descendent de la racine. Qui te dit que les trames remontent ? Compare <code>show cdp neighbors</code> aux deux bouts du même lien.',
    'dist1 a pourtant <code>udld aggressive</code>. Lis <code>show udld te1/1/1</code> : sans interlocuteur, l\'état reste <code>Unknown</code>. Et sur dist2, regarde la colonne <code>Type</code> de <code>show spanning-tree vlan 10</code>.',
    'Une fois la fibre malade coupée, acc1 passe par dist2… et reste muet. Le trunk de secours n\'a sans doute jamais servi : <code>show interfaces trunk</code> sur dist2.',
    'Sur les quatre commutateurs : <code>udld aggressive</code> (attention au <code>udld port</code> posé sur acc2 <code>Te1/1/1</code>, qui l\'emporte). Sur acc1, acc2 et dist2 : <code>spanning-tree loopguard default</code>. dist2 <code>Te1/1/1</code> : ajouter le VLAN 10. dist1 : <code>no errdisable recovery cause udld</code>.',
  ],
  solution: {
    dist1: `enable
show cdp neighbors
show udld te1/1/1
show errdisable recovery | include udld|interval
configure terminal
no errdisable recovery cause udld
end
write memory`,
    dist2: `enable
show spanning-tree vlan 10
show interfaces trunk
configure terminal
udld aggressive
spanning-tree loopguard default
interface te1/1/1
switchport trunk allowed vlan add 10
end
write memory`,
    acc1: `enable
show cdp neighbors
configure terminal
udld aggressive
spanning-tree loopguard default
end
show interfaces status err-disabled
show spanning-tree vlan 10
write memory`,
    acc2: `enable
configure terminal
udld aggressive
interface te1/1/1
udld port aggressive
exit
spanning-tree loopguard default
end
show udld neighbors
show spanning-tree summary
write memory`,
  },
  solOrder: ['dist1', 'dist2', 'acc1', 'acc2'],
},
// =================================================================== 4
{
  id: 'ccicampus-4', n: 4, title: 'Deux agrégats, deux couches', level: 'Avancé', mins: 40, kind: 'Construction',
  brief: `<p>Le siège a converti <b>son</b> bout du lien pendant la nuit : <code>coeur1</code> attend désormais un <b>EtherChannel de couche 3</b>. Le tien, <code>dist1</code>, est resté en couche 2, avec un VLAN de transit. Le campus est coupé du siège.</p>
<p><b>Cahier des charges</b></p><ul>
<li><code>dist1 Te1/1/7</code> et <code>Te1/1/8</code> vers <code>coeur1</code> : <b>Port-channel 10 routé</b>, négocié, <code>10.80.254.2/30</code> et <code>2001:db8:80:254::2/64</code>. <code>coeur1</code> répond en <code>.1</code> et <code>::1</code>.</li>
<li>Ce lien porte des paquets de <b>9000 octets</b>. Le reste de <code>dist1</code> garde sa MTU de 1500.</li>
<li>Routes par défaut IPv4 et IPv6 vers <code>coeur1</code>. L'ancien transit (<code>Vlan900</code>, VLAN 900) disparaît de <code>dist1</code>.</li>
<li><code>dist1 Te1/1/1</code> et <code>Te1/1/2</code> vers <code>acc1</code> : <b>Port-channel 1</b> de couche 2, trunk natif 999, VLAN 10 et 99. <code>acc1</code> est déjà configuré, en agrégat <b>statique</b>.</li></ul>
<p><b>Contraintes</b> : ne change <b>aucune ligne</b> de <code>coeur1</code> ni d'<code>acc1</code> (relancer un port est permis). Perdre n'importe laquelle des quatre fibres ne doit couper personne. Enregistre <code>dist1</code>.</p>`,
  routers: { dist1: {}, coeur1: {}, acc1: {} }, firstWindow: 'topo', vlan: 10,
  net: {
    devs: ['coeur1', 'dist1', 'acc1', 'srv-dc01', 'pc-form01'],
    links: [['coeur1', 'Te1/1/7', 'dist1', 'Te1/1/7'], ['coeur1', 'Te1/1/8', 'dist1', 'Te1/1/8'], ['dist1', 'Te1/1/1', 'acc1', 'Te1/1/1'], ['dist1', 'Te1/1/2', 'acc1', 'Te1/1/2'], ['coeur1', 'Gi1/0/20', 'srv-dc01', 'eth0'], ['acc1', 'Gi1/0/1', 'pc-form01', 'eth0']],
    cfg: {
      coeur1: j(HEAD('coeur1', [200, 999]), L3, SVI(1, [200]), ACC('Gi1/0/20', 200, 'srv-dc01'), 'interface Port-channel10\n description dist1\n no switchport\n mtu 9198\n ip address 10.80.254.1 255.255.255.252\n ipv6 address 2001:db8:80:254::1/64\ninterface range Te1/1/7 - 8\n no switchport\n channel-group 10 mode passive\nexit\nip route 10.80.0.0 255.255.0.0 10.80.254.2\nipv6 route 2001:db8:80::/48 2001:db8:80:254::2'),
      dist1: j(HEAD('dist1', [10, 99, 900, 999]), L3, SVI(1, [10, 99]), 'interface Vlan900\n ip address 10.80.254.2 255.255.255.252\n ipv6 address 2001:db8:80:254::2/64\n no shutdown', TRUNK('Te1/1/7 - 8', 'coeur1', '900', '\n channel-group 10 mode on'), TRUNK('Te1/1/1 - 2', 'acc1', '10,99'), 'exit\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 24576'),
      acc1: j(HEAD('acc1', [10, 99, 999]), SVI(11, [99]), TRUNK('Te1/1/1 - 2', 'dist1', '10,99', '\n channel-group 1 mode on'), ACC('Gi1/0/1', 10, 'pc-form01')),
    },
  },
  pos: { coeur1: [240, 40], 'srv-dc01': [560, 40], dist1: [240, 165], acc1: [560, 165], 'pc-form01': [560, 268] },
  objectives: [
    obj('Port-channel 10 routé et en service, deux membres négociés par LACP', L => members(L, 'dist1', 'Po10', ['Te1/1/7', 'Te1/1/8'], true) && members(L, 'coeur1', 'Po10', ['Te1/1/7', 'Te1/1/8'], true) && A.oper(L, 'dist1', 'Te1/1/7') === 'routed'),
    obj('dist1 joint coeur1 par ses adresses de lien, en IPv4 et en IPv6', L => A.l3up(L, 'dist1', 'Po10') && P(L, 'dist1', 'Po10').ip === X.ip2n('10.80.254.2') && A.ping(L, 'dist1', '10.80.254.1') && A.ping(L, 'dist1', '2001:db8:80:254::1')),
    obj('9000 octets sans fragmenter entre dist1 et coeur1 ; les autres ports de dist1 restent à 1500', L => A.ping(L, 'dist1', '10.80.254.1', { size: 9000, df: true }) && L.D.dist1.mtu === 1500 && A.mtu(L, 'dist1', 'Gi1/0/5') === 1500),
    obj('Port-channel 1 vers acc1 : statique, deux membres, trunk natif 999, VLAN 10 et 99', L => members(L, 'dist1', 'Po1', ['Te1/1/1', 'Te1/1/2'], false) && members(L, 'acc1', 'Po1', ['Te1/1/1', 'Te1/1/2'], false) && trunkOk(L, 'dist1', 'Po1', [10, 99])),
    obj('pc-form01 joint srv-dc01, en IPv4 et en IPv6', L => talk(L, 'pc-form01', 'srv-dc01')),
    obj('L\'ancien transit a disparu de dist1 : ni Vlan900, ni VLAN 900', L => !P(L, 'dist1', 'Vl900') && !A.vlan(L, 'dist1', 900) && A.l3up(L, 'dist1', 'Po10')),
    obj('Perdre une fibre, n\'importe laquelle, ne coupe pas pc-form01 de srv-dc01', L => ['Te1/1/1', 'Te1/1/2', 'Te1/1/7', 'Te1/1/8'].every(i => talk(A.fork(L, cut(['dist1', i])), 'pc-form01', 'srv-dc01'))),
    obj('coeur1 et acc1 : configuration intacte ; dist1 enregistrée', L => A.same(L, 'coeur1') && A.same(L, 'acc1') && saved(L, 'dist1') && L.D.dist1.ecg && !!P(L, 'dist1', 'Vl99')),
  ],
  hints: [
    'Commence par lire l\'autre bout : <code>show running-config interface po10</code> et <code>show etherchannel summary</code> sur coeur1. Son mode te dit lequel choisir : un côté qui attend a besoin d\'un côté qui parle.',
    'Un port de couche 2 n\'entre pas dans un agrégat de couche 3, et l\'inverse non plus. <code>Port-channel10</code> existe déjà sur dist1, en couche 2 : supprime-le d\'abord, et l\'adresse du transit avec, car elle chevauche la nouvelle.',
    'acc1 est en <code>mode on</code>, dist1 n\'agrège rien : la garde a coupé les ports d\'acc1 (<code>show interfaces status err-disabled</code>). Corrige dist1 en <code>on</code>, <b>puis</b> relance les deux ports d\'acc1.',
    'dist1 : <code>no interface vlan 900</code>, <code>no interface po10</code>, puis <code>interface range te1/1/7 - 8</code>, <code>no switchport</code>, <code>channel-group 10 mode active</code>, <code>no shutdown</code>. Sur <code>po10</code> : <code>mtu 9198</code> et les deux adresses. Puis <code>ip route 0.0.0.0 0.0.0.0 10.80.254.1</code> et <code>ipv6 route ::/0 2001:db8:80:254::1</code>.',
  ],
  solution: {
    dist1: `enable
show etherchannel summary
configure terminal
no interface vlan 900
no interface port-channel 10
no vlan 900
interface range te1/1/7 - 8
no switchport
channel-group 10 mode active
no shutdown
interface port-channel 10
description coeur1
mtu 9198
ip address 10.80.254.2 255.255.255.252
ipv6 address 2001:db8:80:254::2/64
no shutdown
exit
ip route 0.0.0.0 0.0.0.0 10.80.254.1
ipv6 route ::/0 2001:db8:80:254::1
interface range te1/1/1 - 2
channel-group 1 mode on
end
show etherchannel summary
ping 10.80.254.1 size 9000 df-bit
write memory`,
    acc1: `enable
show interfaces status err-disabled
configure terminal
interface range te1/1/1 - 2
shutdown
no shutdown
end
show etherchannel summary`,
    coeur1: `enable
show etherchannel summary
show ip route
ping 10.80.10.21 source vlan200`,
  },
  solOrder: ['dist1', 'acc1', 'coeur1'],
},
// =================================================================== 5
{
  id: 'ccicampus-5', n: 5, title: 'Un tuyau plein, un tuyau vide', level: 'Avancé', mins: 35, kind: 'Optimisation',
  brief: `<p>10 h 00, cours de montage vidéo. Les quatre postes d'<code>acc1</code> lisent leurs séquences sur <code>nas01</code>. Thomas : « Ça saccade. On a pourtant payé <b>deux</b> liens. » Au même moment, <code>pc-form05</code>, seul dans la salle d'<code>acc2</code>, n'arrive plus à ouvrir un fichier.</p>
<p>Rien n'est en panne. Le réseau marche, il marche <b>mal</b>. Sur le schéma, chaque lien affiche sa charge en sortie.</p>
<p><b>Résultat attendu, à prouver par la mesure</b></p><ul>
<li>Aucun membre de l'agrégat <code>dist1</code> ↔ <code>acc1</code> au-dessus de <b>75 %</b>, dans aucun sens.</li>
<li>Les postes d'une salle ne reçoivent plus le trafic d'une autre salle.</li>
<li>Un poste qui redémarre ne provoque plus de topology change.</li></ul>
<p><b>Contraintes</b> : aucun lien ni membre en plus, aucune passerelle déplacée, aucune adresse MAC statique, aucun nouvel équipement. Enregistre ce que tu modifies.</p>`,
  routers: { dist1: {}, dist2: {}, acc1: {}, acc2: {} }, firstWindow: 'topo', vlan: 10,
  net: {
    devs: ['dist1', 'dist2', 'acc1', 'acc2', 'nas01', 'pc-form01', 'pc-form02', 'pc-form03', 'pc-form04', 'pc-form05'],
    links: [['dist1', 'Te1/1/7', 'dist2', 'Te1/1/7'], ['dist1', 'Te1/1/8', 'dist2', 'Te1/1/8'], ['dist1', 'Gi1/0/23', 'acc1', 'Gi1/0/47'], ['dist1', 'Gi1/0/24', 'acc1', 'Gi1/0/48'], ['dist2', 'Gi1/0/24', 'acc2', 'Gi1/0/48'], ['dist2', 'Te1/1/1', 'nas01', 'eth0'], ['acc1', 'Gi1/0/1', 'pc-form01', 'eth0'], ['acc1', 'Gi1/0/2', 'pc-form02', 'eth0'], ['acc1', 'Gi1/0/3', 'pc-form03', 'eth0'], ['acc1', 'Gi1/0/4', 'pc-form04', 'eth0'], ['acc2', 'Gi1/0/5', 'pc-form05', 'eth0']],
    flows: [
      { id: 'lire1', a: 'nas01', b: 'pc-form01', sp: 445, dp: 50112, mbps: 300, f: 6 }, { id: 'lire2', a: 'nas01', b: 'pc-form02', sp: 445, dp: 50144, mbps: 300, f: 6 }, { id: 'lire3', a: 'nas01', b: 'pc-form03', sp: 445, dp: 50176, mbps: 300 }, { id: 'lire4', a: 'nas01', b: 'pc-form04', sp: 445, dp: 50208, mbps: 300 },
      { id: 'lire5', a: 'nas01', b: 'pc-form05', sp: 445, dp: 50240, mbps: 200 },
      { id: 'rendu1', a: 'pc-form01', b: 'nas01', sp: 50113, dp: 445, mbps: 250 }, { id: 'rendu2', a: 'pc-form02', b: 'nas01', sp: 50378, dp: 445, mbps: 250 }, { id: 'rendu3', a: 'pc-form03', b: 'nas01', sp: 51019, dp: 445, mbps: 250 }, { id: 'rendu4', a: 'pc-form04', b: 'nas01', sp: 50634, dp: 445, mbps: 250 },
    ],
    cfg: {
      dist1: j(HEAD('dist1', [10, 60, 99, 999]), L3, SVI(1, [10, 99]), SVI(2, [60]), TRUNK('Te1/1/7 - 8', 'dist2', '10,60,99', '\n channel-group 1 mode active'), TRUNK('Gi1/0/23 - 24', 'acc1', '10,99', '\n channel-group 2 mode active'), 'exit\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 24576'),
      dist2: j(HEAD('dist2', [10, 60, 99, 999]), L3, SVI(1, [60]), SVI(2, [10, 99]), TRUNK('Te1/1/7 - 8', 'dist1', '10,60,99', '\n channel-group 1 mode active'), TRUNK('Gi1/0/24', 'acc2', '10,99'), ACC('Te1/1/1', 60, 'nas01'), 'exit\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 28672'),
      acc1: j(HEAD('acc1', [10, 99, 999]), SVI(11, [99]), TRUNK('Gi1/0/47 - 48', 'dist1', '10,99', '\n channel-group 2 mode active'), ACC('range Gi1/0/1 - 4', 10, 'salle montage', '')),
      acc2: j(HEAD('acc2', [10, 99, 999]), SVI(12, [99]), TRUNK('Gi1/0/48', 'dist2', '10,99'), ACC('Gi1/0/5', 10, 'salle 2', '')),
    },
  },
  pos: { dist1: [220, 45], dist2: [540, 45], nas01: [700, 45], acc1: [220, 180], acc2: [540, 180], 'pc-form01': [50, 268], 'pc-form02': [165, 275], 'pc-form03': [275, 275], 'pc-form04': [390, 268], 'pc-form05': [540, 275] },
  objectives: [
    obj('dist1 vers acc1 : aucun des deux membres au-dessus de 75 %', L => members(L, 'dist1', 'Po2', ['Gi1/0/23', 'Gi1/0/24']) && ['Gi1/0/23', 'Gi1/0/24'].every(i => A.util(L, 'dist1', i) <= 0.75 && A.util(L, 'dist1', i) > 0)),
    obj('acc1 vers dist1 : toujours réparti, aucun membre au-dessus de 75 %, sans perdre l\'autre sens', L => ['Gi1/0/47', 'Gi1/0/48'].every(i => A.util(L, 'acc1', i) <= 0.75) && ['Gi1/0/23', 'Gi1/0/24'].every(i => A.util(L, 'dist1', i) <= 0.75)),
    obj('Plus aucune trame vers un poste d\'acc1 n\'est inondée dans le VLAN 10', L => A.flood(L).length === 0 && Object.values(L.c.flow).every(f => f.ok)),
    obj('Le lien vers acc2 ne porte plus que le trafic de sa salle (moins de 30 %)', L => A.util(L, 'dist2', 'Gi1/0/24') < 0.3 && A.util(L, 'dist2', 'Gi1/0/24') > 0.1),
    obj('Les cinq ports de postes sont des ports edge : leur démarrage ne vide plus les tables MAC', L => ['Gi1/0/1', 'Gi1/0/2', 'Gi1/0/3', 'Gi1/0/4'].every(i => edge(L, 'acc1', i, 10)) && edge(L, 'acc2', 'Gi1/0/5', 10)),
    obj('Contraintes tenues : passerelles en place, aucune MAC statique, aucun membre ajouté, configurations enregistrées', L => P(L, 'dist1', 'Vl10').ip === X.ip2n('10.80.10.1') && P(L, 'dist2', 'Vl60').ip === X.ip2n('10.80.60.1') && ['dist1', 'dist2', 'acc1', 'acc2'].every(d => !L.D[d].macs.length) && Object.keys(A.po(L, 'dist1', 'Po2').mem).length === 2 && saved(L, 'dist1', 'dist2', 'acc1', 'acc2')),
  ],
  hints: [
    'Mesure avant de toucher : sur dist1, <code>show interfaces gi1/0/23 | include rate</code>, puis <code>gi1/0/24</code>. Ensuite <code>show etherchannel load-balance</code>. Qu\'ont en commun toutes ces trames, une fois <b>routées</b> ?',
    'Une trame routée porte l\'adresse MAC du routeur comme source. Hacher sur la source, c\'est toujours la même réponse. acc1, lui, voit quatre sources différentes : son réglage lui convient.',
    'Pour acc2 : sur dist2, cherche l\'adresse d\'un poste d\'acc1 avec <code>show mac address-table address bc24.1180.0c21</code>. Absente ? dist2 route vers ces postes, mais leurs trames à eux passent par dist1. Compare <code>show mac address-table aging-time</code> à la durée du cache ARP, 4 heures.',
    'dist1 : <code>port-channel load-balance src-dst-ip</code>. dist2 : <code>mac address-table aging-time 14400 vlan 10</code>, ou <code>arp timeout 270</code> sous <code>interface vlan 10</code>. dist1 a le même défaut en puissance pour le VLAN 60. acc1 et acc2 : <code>spanning-tree portfast</code> sur les ports des postes.',
  ],
  solution: {
    dist1: `enable
show interfaces gi1/0/23 | include rate|drops
show interfaces gi1/0/24 | include rate|drops
show etherchannel load-balance
configure terminal
port-channel load-balance src-dst-ip
mac address-table aging-time 14400 vlan 60
end
show interfaces gi1/0/23 | include rate|drops
show interfaces gi1/0/24 | include rate|drops
write memory`,
    dist2: `enable
show mac address-table address bc24.1180.0c21
show ip arp
show mac address-table aging-time
configure terminal
mac address-table aging-time 14400 vlan 10
end
show mac address-table address bc24.1180.0c21
show interfaces gi1/0/24 | include rate
write memory`,
    acc1: `enable
configure terminal
interface range gi1/0/1 - 4
spanning-tree portfast
end
show interfaces gi1/0/47 | include rate
write memory`,
    acc2: `enable
configure terminal
interface gi1/0/5
spanning-tree portfast
end
write memory`,
  },
  solOrder: ['dist1', 'dist2', 'acc1', 'acc2'],
},
// =================================================================== 6
{
  id: 'ccicampus-6', n: 6, title: 'L\'invité ne sera pas roi', level: 'Avancé', mins: 45, kind: 'Construction',
  brief: `<p>Les journalistes s'installent avec <b>leur</b> commutateur, <code>presse1</code>. Vieux réglages, <code>PVST+</code> d'origine, et une priorité de <b>8192</b> dans leur VLAN 70 : « chez nous, c'est la racine ». Tu n'as pas la main dessus.</p>
<p><b>Cahier des charges</b></p><ul>
<li>Racines : <code>dist1</code> pour les VLAN 10, 40 et 99 ; <code>dist2</code> pour les VLAN 50 et 70. Chacun <b>secourt</b> l'autre : si une distribution tombe, l'autre devient racine.</li>
<li><code>presse1</code> est relié à <code>dist1 Gi1/0/10</code> et <code>dist2 Gi1/0/10</code>. Ces ports portent le VLAN <b>70 et lui seul</b>, et n'accepteront <b>jamais</b> une racine venue de là.</li>
<li><code>presse1</code> ne converge que par minuteurs. Sa reprise doit tenir en <b>20 secondes au plus</b> (listening et learning compris), quelle que soit la distribution racine. Ne change les minuteurs d'aucun autre VLAN.</li>
<li><code>acc1</code> : tout port de poste, présent ou <b>à venir</b>, transmet tout de suite et se coupe à la première BPDU reçue. Loop guard sur les liens montants.</li></ul>
<p><b>Contraintes</b> : <code>presse1</code> reste intact ; aucun <code>bpdufilter</code> sur une interface ; la salle de presse garde le réseau même si <code>dist2</code> s'arrête. Enregistre.</p>`,
  routers: { dist1: {}, dist2: {}, acc1: {}, presse1: {} }, firstWindow: 'topo', vlan: 70,
  net: {
    devs: ['dist1', 'dist2', 'acc1', 'presse1', 'pc-form01', 'cam-hall01', 'regie01', 'pc-presse01', 'srv-voix'],
    links: [['dist1', 'Te1/1/8', 'dist2', 'Te1/1/8'], ['dist1', 'Te1/1/1', 'acc1', 'Te1/1/1'], ['dist2', 'Te1/1/1', 'acc1', 'Te1/1/2'], ['dist1', 'Gi1/0/10', 'presse1', 'Gi1/0/1'], ['dist2', 'Gi1/0/10', 'presse1', 'Gi1/0/2'], ['dist1', 'Gi1/0/20', 'srv-voix', 'eth0'], ['dist2', 'Gi1/0/20', 'regie01', 'eth0'], ['acc1', 'Gi1/0/1', 'pc-form01', 'eth0'], ['acc1', 'Gi1/0/2', 'cam-hall01', 'eth0'], ['presse1', 'Gi1/0/5', 'pc-presse01', 'eth0']],
    cfg: {
      dist1: j(HEAD('dist1', [10, 40, 50, 70, 99, 999]), L3, SVI(1, [10, 40, 50, 70, 99]), TRUNK('Te1/1/1', 'acc1', '10,50,99'), TRUNK('Te1/1/8', 'dist2', '10,40,50,70,99'), 'interface Gi1/0/10\n description presse1\n switchport trunk native vlan 999\n switchport mode trunk\n switchport nonegotiate', ACC('Gi1/0/20', 40, 'srv-voix')),
      dist2: j(HEAD('dist2', [10, 40, 50, 70, 99, 999]), L3, SVI(2, [10, 40, 50, 70, 99]), TRUNK('Te1/1/1', 'acc1', '10,50,99'), TRUNK('Te1/1/8', 'dist1', '10,40,50,70,99'), 'interface Gi1/0/10\n description presse1\n switchport trunk native vlan 999\n switchport mode trunk\n switchport nonegotiate', ACC('Gi1/0/20', 50, 'regie01')),
      acc1: j(HEAD('acc1', [10, 50, 99, 999]), SVI(11, [99]), TRUNK('Te1/1/1 - 2', 'distribution', '10,50,99'), ACC('Gi1/0/1', 10, 'pc-form01', '\n spanning-tree bpdufilter enable'), ACC('Gi1/0/2', 50, 'cam-hall01', '')),
      presse1: j(HEAD('presse1', [70, 999]), 'spanning-tree mode pvst\nspanning-tree vlan 70 priority 8192', TRUNK('Gi1/0/1 - 2', 'aurora', '70'), ACC('Gi1/0/5', 70, 'pc-presse01', '')),
    },
  },
  pos: { dist1: [230, 40], dist2: [530, 40], 'srv-voix': [70, 40], regie01: [690, 40], acc1: [230, 185], presse1: [530, 185], 'pc-form01': [140, 275], 'cam-hall01': [320, 275], 'pc-presse01': [530, 275] },
  objectives: [
    obj('dist1 est racine des VLAN 10, 40 et 99 ; dist2, des VLAN 50 et 70', L => [10, 40, 99].every(v => A.rootOf(L, 'dist2', v) === 'dist1' && A.rootOf(L, 'dist1', v) === 'dist1') && [50, 70].every(v => A.rootOf(L, 'dist1', v) === 'dist2') && A.rootOf(L, 'presse1', 70) === 'dist2'),
    obj('Secours croisé : si une distribution s\'arrête, l\'autre devient racine partout, VLAN 70 compris', L => { const a = A.fork(L, dead('dist2')), b = A.fork(L, dead('dist1')); return [10, 50, 99].every(v => A.rootOf(a, 'acc1', v) === 'dist1' && A.rootOf(b, 'acc1', v) === 'dist2') && A.rootOf(a, 'presse1', 70) === 'dist1' && A.rootOf(b, 'presse1', 70) === 'dist2'; }),
    obj('Les deux ports vers presse1 portent le VLAN 70 seul, et root guard les protège', L => ['dist1', 'dist2'].every(d => trunkOk(L, d, 'Gi1/0/10', [70]) && P(L, d, 'Gi1/0/10').stp.guard === 'root') && A.fwd(L, 'dist2', 'Gi1/0/10', 70)),
    obj('VLAN 70 : reprise en 20 secondes au plus, avec dist2 ou dist1 comme racine ; les autres VLAN gardent 15 secondes', L => { const M = A.fork(L, dead('dist2')); return A.rootOf(L, 'presse1', 70) === 'dist2' && A.tm(L, 'presse1', 70).f <= 10 && A.rootOf(M, 'presse1', 70) === 'dist1' && A.tm(M, 'presse1', 70).f <= 10 && [10, 40, 50, 99].every(v => A.tm(L, 'dist1', v).f === 15); }),
    obj('pc-presse01 joint sa passerelle, même quand dist2 est arrêté', L => both(L, 'dist1', 'pc-presse01') && both(A.fork(L, dead('dist2')), 'dist1', 'pc-presse01') && A.rootOf(L, 'presse1', 70) !== 'presse1'),
    obj('acc1 : un port de poste, même inoccupé, est edge et se coupe si un commutateur y est branché', L => edge(L, 'acc1', 'Gi1/0/1', 10) && edge(L, 'acc1', 'Gi1/0/2', 50) && plug(L, 'acc1', 'Gi1/0/1', 'dist1') === 'bpduguard' && plug(L, 'acc1', 'Gi1/0/2', 'dist1') === 'bpduguard' && L.D.acc1.stp.pfDef && L.D.acc1.stp.bgDef),
    obj('Loop guard sur les deux liens montants d\'acc1, et aucun bpdufilter d\'interface', L => ['Te1/1/1', 'Te1/1/2'].every(i => { const g = P(L, 'acc1', i).stp.guard; return g === 'loop' || (!g && L.D.acc1.stp.lgDef); }) && ['dist1', 'dist2', 'acc1'].every(d => Object.values(L.D[d].ifs).every(i => i.stp.bf !== 'enable'))),
    obj('Rien n\'a cassé : presse1 intact, caméra et poste joignables, aucune boucle, configurations enregistrées', L => A.same(L, 'presse1') && quiet(L) && talk(L, 'cam-hall01', 'regie01') && talk(L, 'pc-form01', 'srv-voix') && saved(L, 'dist1', 'dist2', 'acc1')),
  ],
  hints: [
    'Root guard sur un port qui reçoit <b>déjà</b> une meilleure racine le bloque aussitôt. Règle donc les priorités avant les gardes, sinon tu coupes la presse toi-même.',
    'presse1 annonce 8192 + 70, avec une adresse MAC très basse. Il faut <b>deux</b> valeurs plus petites : une pour dist2, une pour dist1 qui doit pouvoir lui succéder. Les priorités vont de 4096 en 4096, et zéro est une valeur.',
    'Dans un arbre, tout le monde suit les minuteurs de la <b>racine</b>. Règle-les pour le VLAN 70 sur les deux racines possibles, pas sur presse1. Listening et learning durent chacun un <code>forward-time</code>.',
    'dist2 : <code>spanning-tree vlan 70 priority 0</code>, dist1 : <code>4096</code>, et <code>spanning-tree vlan 70 forward-time 10</code> (avec <code>max-age 14</code>) sur les deux. acc1 : <code>spanning-tree portfast default</code>, <code>portfast bpduguard default</code>, <code>loopguard default</code>, et <code>no spanning-tree bpdufilter</code> sur <code>Gi1/0/1</code>, qui rendait BPDU guard aveugle.',
  ],
  solution: {
    presse1: `enable
show spanning-tree vlan 70`,
    dist2: `enable
show spanning-tree root
configure terminal
spanning-tree vlan 50 priority 24576
spanning-tree vlan 10,40,99 priority 28672
spanning-tree vlan 70 priority 0
spanning-tree vlan 70 forward-time 10
spanning-tree vlan 70 max-age 14
interface gi1/0/10
switchport trunk allowed vlan 70
spanning-tree guard root
end
write memory`,
    dist1: `enable
configure terminal
spanning-tree vlan 10,40,99 priority 24576
spanning-tree vlan 50 priority 28672
spanning-tree vlan 70 priority 4096
spanning-tree vlan 70 forward-time 10
spanning-tree vlan 70 max-age 14
interface gi1/0/10
switchport trunk allowed vlan 70
spanning-tree guard root
end
show spanning-tree root
show spanning-tree inconsistentports
write memory`,
    acc1: `enable
show running-config | include bpdufilter
configure terminal
spanning-tree portfast default
spanning-tree portfast bpduguard default
spanning-tree loopguard default
interface gi1/0/1
no spanning-tree bpdufilter
end
show spanning-tree summary
write memory`,
  },
  solOrder: ['presse1', 'dist2', 'dist1', 'acc1'],
},
// =================================================================== 7
{
  id: 'ccicampus-7', n: 7, title: 'Portes ouvertes', level: 'Avancé', mins: 40, kind: 'Panne',
  brief: `<p>Samedi, 14 h 10, trois cents visiteurs. Un exposant a posé un petit commutateur sur le stand d'<code>acc2</code>, « avec deux câbles, pour que ça aille plus vite ». Dans la minute, tout le VLAN 10 s'effondre. Léa appelle : « Plus rien ne marche nulle part. Et <code>acc1</code>, c'était déjà mort <b>avant</b>. »</p>
<p><b>Résultat attendu</b></p><ul>
<li>Plus aucune boucle. Le poste du stand, <code>pc-form04</code>, fonctionne, et les <b>deux câbles restent branchés</b> : l'exposant refuse qu'on y touche.</li>
<li><code>acc1</code> retrouve ses <b>deux</b> liens montants, sans incohérence.</li>
<li><code>dist1</code> et <code>dist2</code> sont de nouveau reliés par leur agrégat de deux fibres, <b>négocié</b> des deux côtés.</li>
<li><code>pc-form01</code> et <code>pc-form04</code> joignent <code>regie01</code>.</li></ul>
<p><b>Contraintes</b> : aucun port fermé à la main à la fin, les postes d'<code>acc1</code> restent protégés par BPDU guard, la garde EtherChannel reste active, <code>dist1</code> reste racine. Enregistre les quatre configurations.</p>`,
  routers: { dist1: {}, dist2: {}, acc1: {}, acc2: {} }, firstWindow: 'topo', vlan: 10,
  net: {
    devs: ['dist1', 'dist2', 'acc1', 'acc2', 'mini-sw', 'pc-form01', 'pc-form04', 'regie01'],
    links: [['dist1', 'Te1/1/7', 'dist2', 'Te1/1/7'], ['dist1', 'Te1/1/8', 'dist2', 'Te1/1/8'], ['dist1', 'Te1/1/1', 'acc1', 'Te1/1/1'], ['dist2', 'Te1/1/1', 'acc1', 'Te1/1/2'], ['dist1', 'Te1/1/2', 'acc2', 'Te1/1/1'], ['dist2', 'Te1/1/2', 'acc2', 'Te1/1/2'], ['acc2', 'Gi1/0/11', 'mini-sw', 'p1'], ['acc2', 'Gi1/0/12', 'mini-sw', 'p2'], ['mini-sw', 'p3', 'pc-form04', 'eth0'], ['acc1', 'Gi1/0/1', 'pc-form01', 'eth0'], ['dist2', 'Gi1/0/20', 'regie01', 'eth0']],
    cfg: {
      dist1: j(HEAD('dist1', [10, 50, 99, 999]), L3, SVI(1, [10, 50, 99]), TRUNK('Te1/1/7 - 8', 'dist2', '10,50,99', '\n channel-group 1 mode on'), TRUNK('Te1/1/1 - 2', 'acces', '10,50,99'), 'exit\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 24576'),
      dist2: j(HEAD('dist2', [10, 50, 99, 999]), SVI(2, [99]), TRUNK('Te1/1/7 - 8', 'dist1', '10,50,99', '\n channel-group 1 mode active'), TRUNK('Te1/1/1', 'acc1', '10,50,99', '', 10), TRUNK('Te1/1/2', 'acc2', '10,50,99'), ACC('Gi1/0/20', 50, 'regie01'), 'exit\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 28672'),
      acc1: j(HEAD('acc1', [10, 50, 99, 999]), SVI(11, [99]), TRUNK('Te1/1/1', 'dist1', '10,50,99', '\n spanning-tree bpduguard enable'), TRUNK('Te1/1/2', 'dist2', '10,50,99'), ACC('Gi1/0/1', 10, 'pc-form01'), 'exit\nspanning-tree portfast bpduguard default'),
      acc2: j(HEAD('acc2', [10, 50, 99, 999]), SVI(12, [99]), TRUNK('Te1/1/1 - 2', 'distribution', '10,50,99'), ACC('range Gi1/0/11 - 12', 10, 'stand exposant', '\n spanning-tree portfast\n spanning-tree bpdufilter enable')),
    },
  },
  pos: { dist1: [230, 55], dist2: [530, 55], regie01: [690, 55], acc1: [230, 165], acc2: [530, 165], 'mini-sw': [650, 235], 'pc-form04': [530, 280], 'pc-form01': [230, 265] },
  objectives: [
    obj('Plus aucune boucle, dans aucun VLAN, avec les deux câbles du stand en service', L => quiet(L) && ['Gi1/0/11', 'Gi1/0/12'].every(i => !P(L, 'acc2', i).shut && !A.err(L, 'acc2', i))),
    obj('pc-form04 fonctionne derrière le petit commutateur, et le spanning tree voit la boucle du stand', L => A.hostVlan(L, 'pc-form04') === 10 && talk(L, 'pc-form04', 'regie01') && ['Gi1/0/11', 'Gi1/0/12'].some(i => { const x = A.role(L, 'acc2', i, 10); return x && x.sts === 'BLK'; })),
    obj('dist1 et dist2 : agrégat Po1 négocié par LACP, deux membres, aux deux extrémités', L => members(L, 'dist1', 'Po1', ['Te1/1/7', 'Te1/1/8'], true) && members(L, 'dist2', 'Po1', ['Te1/1/7', 'Te1/1/8'], true)),
    obj('acc1 : deux liens montants en trunk, sans err-disabled ni incohérence', L => [['acc1', 'Te1/1/1'], ['dist1', 'Te1/1/1'], ['acc1', 'Te1/1/2'], ['dist2', 'Te1/1/1']].every(([d, i]) => trunkOk(L, d, i, [10, 50, 99]))),
    obj('pc-form01 joint regie01, et y arrive encore si l\'un de ses liens montants tombe', L => talk(L, 'pc-form01', 'regie01') && ['Te1/1/1', 'Te1/1/2'].every(i => talk(A.fork(L, cut(['acc1', i])), 'pc-form01', 'regie01'))),
    obj('Protections conservées : BPDU guard sur le poste d\'acc1, garde EtherChannel, dist1 racine, tout enregistré', L => plug(L, 'acc1', 'Gi1/0/1', 'dist2') === 'bpduguard' && ['dist1', 'dist2'].every(d => L.D[d].ecg) && [10, 50, 99].every(v => A.rootOf(L, 'acc1', v) === 'dist1') && saved(L, 'dist1', 'dist2', 'acc1', 'acc2')),
  ],
  hints: [
    'Une tempête brouille toutes les autres mesures : c\'est elle qu\'on traite en premier. <code>show logging | include MACFLAP</code> nomme les ports entre lesquels une adresse saute.',
    'Pourquoi le spanning tree d\'acc2 ne bloque-t-il pas l\'un des deux ports du stand ? Il ne voit aucune BPDU : <code>show running-config interface gi1/0/11</code>. Une commande l\'a rendu sourd et muet.',
    'Ensuite <code>show interfaces status err-disabled</code> partout, et <code>show spanning-tree inconsistentports</code>. Chaque cause est écrite. Une garde posée sur le <b>mauvais type</b> de port coupe un voisin légitime.',
    'acc2 : <code>no spanning-tree bpdufilter</code> sur les deux ports. dist1 : vider le groupe 1, puis <code>channel-group 1 mode active</code>, puis <code>shutdown</code> et <code>no shutdown</code>. acc1 <code>Te1/1/1</code> : <code>no spanning-tree bpduguard</code>, puis relancer. dist2 <code>Te1/1/1</code> : natif 999.',
  ],
  solution: {
    acc2: `enable
show logging | include MACFLAP
show running-config interface gi1/0/11
configure terminal
interface range gi1/0/11 - 12
no spanning-tree bpdufilter
end
show spanning-tree vlan 10
write memory`,
    dist1: `enable
show interfaces status err-disabled
show etherchannel summary
configure terminal
interface range te1/1/7 - 8
no channel-group
channel-group 1 mode active
shutdown
no shutdown
end
show etherchannel summary
write memory`,
    dist2: `enable
show spanning-tree inconsistentports
configure terminal
interface te1/1/1
switchport trunk native vlan 999
end
write memory`,
    acc1: `enable
show interfaces status err-disabled
configure terminal
interface te1/1/1
no spanning-tree bpduguard
shutdown
no shutdown
end
show spanning-tree vlan 10
show interfaces trunk
write memory`,
  },
  solOrder: ['acc2', 'dist1', 'dist2', 'acc1'],
},
// =================================================================== 8
{
  id: 'ccicampus-8', n: 8, title: 'Section 1.1, quarante-cinq minutes', level: 'Avancé', mins: 45, kind: 'Section de lab blanc',
  brief: `<p><b>Contexte.</b> Les deux distributions ont été remplacées par <code>pile1</code>, une pile de deux Catalyst 9300 : un seul commutateur logique, ports <code>1/…</code> sur le premier châssis, <code>2/…</code> sur le second. <code>coeur1</code> appartient au siège. Six tâches, dans l'ordre que tu veux.</p>
<ol>
<li><b>acc1, panne.</b> « Un poste sur deux n'a plus de réseau », dit Hugo. <code>pc-form01</code> et <code>pc-form02</code> doivent joindre <code>srv-dc01</code>. L'agrégat 1 devra écarter <b>tout seul</b> un membre qui ne transmet que dans un sens.</li>
<li><b>acc2, construction.</b> Ses deux liens montants, aujourd'hui séparés, deviennent <b>Port-channel 2</b>, négocié. Aucun port bloqué par le spanning tree entre <code>acc2</code> et <code>pile1</code>.</li>
<li><b>Siège, construction.</b> Une troisième fibre, <code>pile1 Te2/1/7</code> ↔ <code>coeur1 Te1/1/6</code>, attend. Ajoute-la à l'agrégat routé <b>Port-channel 20</b>. <code>coeur1</code> est prêt.</li>
<li><b>Stockage.</b> <code>nas01</code> et <code>sauv01</code> échangent des paquets de 9000 octets en IPv4 et en IPv6. Vers un poste, <code>pile1</code> signale un paquet trop gros dans les deux protocoles.</li>
<li><b>Voix et visiteurs, acc2.</b> <code>tel-form02</code> (<code>Gi1/0/7</code>) rejoint le VLAN 40 et joint le siège, en IPv4 et en IPv6. <code>invite01</code> (<code>Gi1/0/10</code>) rejoint le VLAN 2010, et joint sa passerelle. Les deux passerelles sont déjà écrites sur <code>pile1</code>.</li>
<li><b>Mesure.</b> À 10 h, <code>srv-dc01</code> envoie 1,2 Gbit/s aux quatre postes d'<code>acc2</code>. Aucun membre de l'agrégat 2 au-dessus de <b>75 %</b>.</li></ol>
<p><b>Contraintes générales</b> : la perte d'<b>un châssis entier</b> de <code>pile1</code> ne coupe ni les postes d'<code>acc2</code> du siège, ni la voix. Pas une ligne changée sur <code>coeur1</code>. Trunks : natif 999, seulement les VLAN utiles à chaque accès (<code>acc1</code> : 10, 60, 99 ; <code>acc2</code> : 10, 40, 60, 99, 2010). <code>pile1</code> reste racine. Tout est enregistré.</p>`,
  routers: { pile1: {}, acc1: {}, acc2: {}, coeur1: {}, nas01: {} }, firstWindow: 'topo', vlan: 10,
  net: {
    devs: ['coeur1', 'pile1', 'acc1', 'acc2', 'srv-dc01', 'nas01', 'sauv01', 'pc-form01', 'pc-form02', 'pc-form03', 'pc-form04', 'pc-form05', 'pc-form06', 'tel-form02', 'invite01'],
    links: [['coeur1', 'Te1/1/7', 'pile1', 'Te1/1/7'], ['coeur1', 'Te1/1/8', 'pile1', 'Te1/1/8'], ['coeur1', 'Te1/1/6', 'pile1', 'Te2/1/7'], ['pile1', 'Gi1/0/1', 'acc1', 'Gi1/0/47'], ['pile1', 'Gi2/0/1', 'acc1', 'Gi1/0/48'], ['pile1', 'Gi1/0/2', 'acc2', 'Gi1/0/47'], ['pile1', 'Gi2/0/2', 'acc2', 'Gi1/0/48'], ['coeur1', 'Gi1/0/20', 'srv-dc01', 'eth0'], ['acc1', 'Te1/1/5', 'nas01', 'eth0'], ['acc2', 'Te1/1/5', 'sauv01', 'eth0'],
      ['acc1', 'Gi1/0/1', 'pc-form01', 'eth0'], ['acc1', 'Gi1/0/2', 'pc-form02', 'eth0'], ['acc2', 'Gi1/0/3', 'pc-form03', 'eth0'], ['acc2', 'Gi1/0/4', 'pc-form04', 'eth0'], ['acc2', 'Gi1/0/5', 'pc-form05', 'eth0'], ['acc2', 'Gi1/0/6', 'pc-form06', 'eth0'], ['acc2', 'Gi1/0/7', 'tel-form02', 'sw'], ['acc2', 'Gi1/0/10', 'invite01', 'eth0']],
    loss: [['acc1', 'Gi1/0/48']],
    flows: [{ id: 'cours3', a: 'srv-dc01', b: 'pc-form03', sp: 443, dp: 51200, mbps: 300, f: 6 }, { id: 'cours4', a: 'srv-dc01', b: 'pc-form04', sp: 443, dp: 51232, mbps: 300, f: 6 }, { id: 'cours5', a: 'srv-dc01', b: 'pc-form05', sp: 443, dp: 51264, mbps: 300 }, { id: 'cours6', a: 'srv-dc01', b: 'pc-form06', sp: 443, dp: 51296, mbps: 300 }],
    cfg: {
      coeur1: j(HEAD('coeur1', [200, 999]), L3, 'system mtu 9198', SVI(1, [200]), ACC('Gi1/0/20', 200, 'srv-dc01'), 'interface Port-channel20\n description pile1\n no switchport\n ip address 10.80.254.1 255.255.255.252\n ipv6 address 2001:db8:80:254::1/64\ninterface range Te1/1/6 - 8\n no switchport\n channel-group 20 mode passive', [10, 40, 60, 210, 99].map(o => `ip route 10.80.${o}.0 255.255.255.0 10.80.254.2\nipv6 route 2001:db8:80:${o}::/64 2001:db8:80:254::2`).join('\n')),
      pile1: j(HEAD('pile1', [10, 60, 99, 999]), L3, 'system mtu 9198', SVI(1, [10, 40, 60, 99, 2010]), 'interface Vlan10\n ip mtu 1500', 'interface Port-channel20\n description coeur1\n no switchport\n ip address 10.80.254.2 255.255.255.252\n ipv6 address 2001:db8:80:254::2/64\ninterface range Te1/1/7 - 8\n no switchport\n channel-group 20 mode active\nexit\nip route 0.0.0.0 0.0.0.0 10.80.254.1\nipv6 route ::/0 2001:db8:80:254::1', TRUNK('Gi1/0/1,Gi2/0/1', 'acc1', '10,60,99', '\n channel-group 1 mode on'), TRUNK('Gi1/0/2,Gi2/0/2', 'acc2', '10,60,99'), 'exit\nspanning-tree vlan 10,40,50,60,70,99,2010 priority 24576'),
      acc1: j(HEAD('acc1', [10, 60, 99, 999]), 'system mtu 9198', SVI(11, [99]), TRUNK('Gi1/0/47 - 48', 'pile1', '10,60,99', '\n channel-group 1 mode on'), ACC('range Gi1/0/1 - 2', 10, 'salle 1'), ACC('Te1/1/5', 60, 'nas01')),
      acc2: j(HEAD('acc2', [10, 60, 99, 999]), SVI(12, [99]), TRUNK('Gi1/0/47 - 48', 'pile1', '10,60,99'), ACC('range Gi1/0/3 - 7', 10, 'salle 2'), ACC('Te1/1/5', 60, 'sauv01'), 'exit\nno cdp run'),
    },
  },
  pos: { 'srv-dc01': [45, 40], coeur1: [190, 40], pile1: [500, 40], acc1: [190, 165], acc2: [560, 165], nas01: [45, 165], 'pc-form01': [120, 275], 'pc-form02': [240, 275], sauv01: [385, 185], 'pc-form03': [370, 275], 'pc-form04': [480, 275], 'pc-form05': [590, 275], 'pc-form06': [695, 275], 'tel-form02': [715, 185], invite01: [715, 95] },
  objectives: [
    obj('Tâche 1 : pc-form01 et pc-form02 joignent srv-dc01, et le membre malade d\'acc1 est écarté par un protocole', L => talk(L, 'pc-form01', 'srv-dc01') && talk(L, 'pc-form02', 'srv-dc01') && !P(L, 'acc1', 'Gi1/0/48').shut && !P(L, 'pile1', 'Gi2/0/1').shut && P(L, 'acc1', 'Gi1/0/48').cg && A.po(L, 'acc1', 'Po1').mem['Gi1/0/48'] !== 'P' && A.po(L, 'pile1', 'Po1').mem['Gi1/0/1'] === 'P' && !L.D.acc1.ifs['Gi1/0/47'].err),
    obj('Tâche 2 : Port-channel 2 négocié entre acc2 et pile1, deux membres sur deux châssis, rien de bloqué', L => members(L, 'acc2', 'Po2', ['Gi1/0/47', 'Gi1/0/48'], true) && members(L, 'pile1', 'Po2', ['Gi1/0/2', 'Gi2/0/2'], true) && [10, 60, 99].every(v => A.fwd(L, 'acc2', 'Po2', v))),
    obj('Tâche 3 : Port-channel 20 routé, trois membres en service', L => members(L, 'pile1', 'Po20', ['Te1/1/7', 'Te1/1/8', 'Te2/1/7'], true) && A.ping(L, 'pile1', '10.80.254.1') && A.ping(L, 'pile1', '2001:db8:80:254::1')),
    obj('Tâche 4 : 9000 octets entre nas01 et sauv01 en IPv4 et en IPv6, et un refus explicite vers les postes', L => A.ping(L, 'nas01', '10.80.60.20', { size: 9000, df: true }) && A.ping(L, 'nas01', '2001:db8:80:60::20', { size: 9000 }) && A.why(L, 'nas01', '10.80.10.21', { size: 9000, df: true }) === 'frag' && A.why(L, 'nas01', '2001:db8:80:10::21', { size: 9000 }) === 'frag'),
    obj('Tâche 5, voix : tel-form02 est dans le VLAN 40 et joint le siège en IPv4 et en IPv6', L => A.phone(L, 'tel-form02') === 40 && A.vlan(L, 'pile1', 40) && talk(L, 'tel-form02', 'srv-dc01')),
    obj('Tâche 5, visiteurs : invite01 est dans le VLAN 2010 et joint sa passerelle en IPv4 et en IPv6', L => A.hostVlan(L, 'invite01') === 2010 && both(L, 'pile1', 'invite01')),
    obj('Tâche 6 : aucun membre de l\'agrégat 2 au-dessus de 75 %, tout le trafic passe', L => ['Gi1/0/2', 'Gi2/0/2'].every(i => A.util(L, 'pile1', i) <= 0.75 && A.util(L, 'pile1', i) > 0) && Object.values(L.c.flow).every(f => f.ok)),
    obj('Contrainte : un châssis de pile1 s\'arrête, les postes d\'acc2 joignent le siège et le téléphone garde la voix', L => [1, 2].every(k => { const M = A.fork(L, dead('pile1', n => n[2] === String(k))); return talk(M, 'pc-form03', 'srv-dc01') && talk(M, 'pc-form06', 'srv-dc01') && A.phone(M, 'tel-form02') === 40 && talk(M, 'tel-form02', 'srv-dc01'); })),
    obj('Contraintes : trunks au plus juste, pile1 racine, coeur1 intact, gestion joignable, tout enregistré', L => trunkOk(L, 'pile1', 'Gi1/0/1', [10, 60, 99]) && trunkOk(L, 'acc1', 'Gi1/0/47', [10, 60, 99]) && trunkOk(L, 'pile1', 'Gi1/0/2', [10, 40, 60, 99, 2010]) && trunkOk(L, 'acc2', 'Gi1/0/47', [10, 40, 60, 99, 2010]) && [10, 60, 99].every(v => A.rootOf(L, 'acc2', v) === 'pile1') && A.same(L, 'coeur1') && A.ping(L, 'pile1', '10.80.99.11') && A.ping(L, 'pile1', '10.80.99.12') && quiet(L) && saved(L, 'pile1', 'acc1', 'acc2')),
  ],
  hints: [
    'Lis les six tâches avant de taper. La 2 sert de base à la 5 et à la 6 : une fois l\'agrégat fait, le trunk se règle à un seul endroit. La 3 est isolée : place-la quand tu veux.',
    'Tâche 1 : « un poste sur deux » derrière un agrégat, c\'est un membre qui avale sa part des flux. En <code>mode on</code>, personne ne vérifie. LACP, lui, écoute chaque membre. Vide le groupe <b>des deux côtés</b> avant de changer de mode. Entre les deux gestes, un bout encore en <code>on</code> peut se faire couper par la garde : regarde <code>show interfaces status err-disabled</code>.',
    'Tâches 4 et 5 : trois absences. <code>show system mtu</code> sur acc2, <code>show running-config interface vlan 10</code> sur pile1 (les deux protocoles y sont-ils ?), et <code>show vlan brief</code> : une passerelle sans VLAN reste <code>down</code>. Quant au téléphone, personne ne lui annonce son VLAN : <code>show cdp neighbors</code> sur acc2.',
    'acc2 : <code>system mtu 9198</code>, VLAN 40 et 2010, <code>lldp run</code> ou <code>cdp run</code>, <code>switchport voice vlan 40</code>. Agrégat : <code>channel-group 2 mode active</code> des deux côtés, puis la liste des VLAN sur <code>port-channel 2</code>. pile1 : <code>ipv6 mtu 1500</code> sous <code>vlan 10</code>, <code>port-channel load-balance src-dst-ip</code>, et <code>Te2/1/7</code> en <code>no switchport</code>, <code>channel-group 20 mode active</code>.',
  ],
  solution: {
    pile1: `enable
show switch
show etherchannel summary
show spanning-tree summary
configure terminal
vlan 40
name VOIX
vlan 2010
name VISITEURS
exit
port-channel load-balance src-dst-ip
interface range gi1/0/1 , gi2/0/1
no channel-group
channel-group 1 mode active
interface range gi1/0/2 , gi2/0/2
channel-group 2 mode active
interface port-channel 2
switchport trunk allowed vlan 10,40,60,99,2010
interface te2/1/7
description coeur1 Te1/1/6
no switchport
channel-group 20 mode active
interface vlan 10
ipv6 mtu 1500
end
write memory`,
    acc1: `enable
configure terminal
interface range gi1/0/47 - 48
no channel-group
channel-group 1 mode active
shutdown
no shutdown
end
show etherchannel summary
show lacp neighbor
write memory`,
    acc2: `enable
show vlan brief
configure terminal
system mtu 9198
lldp run
vlan 40
name VOIX
vlan 2010
name VISITEURS
exit
interface range gi1/0/47 - 48
channel-group 2 mode active
interface port-channel 2
switchport trunk allowed vlan 10,40,60,99,2010
interface gi1/0/7
switchport voice vlan 40
interface gi1/0/10
switchport mode access
switchport access vlan 2010
spanning-tree portfast
end
show spanning-tree blockedports
show lldp neighbors
write memory`,
    nas01: `ping -M do -s 8972 -c 2 10.80.60.20
ping -s 8952 -c 2 2001:db8:80:60::20`,
    coeur1: `enable
show etherchannel summary
ping 10.80.40.122`,
  },
  solOrder: ['pile1', 'acc1', 'acc2', 'nas01', 'coeur1'],
},
];
X.LABS = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);

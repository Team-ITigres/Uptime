/* Uptime · Du modèle OSI au réseau défendable — les huit missions (window.LABS). Les objectifs lisent l'état : table des voisins
   calculée, configuration effective des services, débit recalculé, ports du commutateur, plans rejoués. Terminal : solution,
   rejouée telle quelle ; console : solutionSteps et solve. Chaque mission pose son propre point de départ. */
(function (G) {
'use strict';
const X = G.CRX; const { conv, vig, cel, lou, HOME, HOSTS } = X;
const PC = 'pc-salle2', SRV = 'srv-cf01', VID = 'srv-video', RT = 'rt-cf', SW = 'sw-cf01', ADM = 'adm-01', VIS = 'pc-visiteur';
const day = (m, d, h, mn) => Date.UTC(2027, m - 1, d, h, mn);
const txt = (L, h, p) => X.readFile(L, h, HOME + '/' + p) || '';
const port = (L, n) => L.sw.run.ifs['Gi1/0/' + n], saved = L => JSON.stringify(L.sw.run) === JSON.stringify(L.sw.start);
const csv = t => { const o = {}; for (const l of t.split('\n')) { const p = l.trim().split(';'); if (p.length > 1) o[p[0].toLowerCase()] = p.slice(1).map(z => z.trim()); } return o; };
const COUL = [21, 22, 23, 24], dit = o => o.map(x => `<li>${x}</li>`).join('');

// ------------------------------------------------------------------ mission 1
const constat = L => { const k = csv(txt(L, PC, 'preuves/constat.csv')), v = n => (k[n] || [''])[0]; return { couche: v('couche') === '2', ip: v('adresse-usurpee') === '10.10.80.1', leg: X.normMac(v('mac-legitime')) === X.GWMAC, faux: X.normMac(v('mac-annoncee')) === X.ROGUE.mac, port: /^gi(gabitethernet)?1\/0\/14$/i.test(v('port')), preuve: +v('premiere-preuve') === X.FAUX }; };
const empreinte = L => { const f = X.host(L, PC).fs[HOME + '/salle2.pcap']; return !!f && f.c === X.pcap('salle2') && txt(L, PC, 'preuves/salle2.sha256').includes(X.sha256(f.c)); };
const uplinkOK = L => { const r = L.sw.run; return r.snoop.on && r.snoop.v.includes(80) && r.dai.includes(80) && !!r.ifs['Te1/1/1'].dt && !X.PORTS.some(p => p[0] === 'G' && r.ifs[p].dt); };
const autres = L => [2, 3, 4, 6, 7, 8, 10, 11, 12, 13].every(n => !port(L, n).shut);

// ------------------------------------------------------------------ mission 5
const near = (a, b) => Math.abs(a - b) <= Math.max(2, b * 0.05);
const cause = (L, k) => { const m = csv(txt(L, VID, 'mesures.csv'))[k]; return m && m.length >= 3 ? { g: m[0].toLowerCase(), a: parseFloat(m[1].replace(',', '.')), b: parseFloat(m[2].replace(',', '.')) } : null; };
const deb = (L, k, w) => { const c = cause(L, k); return !!c && c.g === 'debit' && L.ev.some((e, i) => e.k === 'iperf' && e.why === w && near(c.a, e.m) && L.ev.slice(i).some(z => z.k === 'iperf' && z.m > e.m * 2 && near(c.b, z.m))); };
const sysMax = L => { const fs = X.host(L, VID).fs; let v = 0; Object.keys(fs).filter(f => /^\/etc\/sysctl\.d\/.*\.conf$/.test(f)).sort().forEach(f => fs[f].c.split('\n').forEach(l => { const m = /^\s*net\.ipv4\.tcp_wmem\s*=\s*\d+\s+\d+\s+(\d+)\s*$/.exec(l); if (m) v = +m[1]; })); return v; };
const BDP = X.bdp(X.WAN, X.RTT);
const cable = L => { const f = X.readFile(L, RT, '/etc/network/interfaces') || ''; return f.split('\n').some(l => /^\s*(post-)?up\s+.*tc qdisc (add|replace) dev ens19 root (cake .*bandwidth|tbf .*rate) ?\d/.test(l)); };
const shaped = L => { const q = L.net.qd; return !!q && q.rate > 0 && q.rate <= X.WAN * 0.98; };

// ------------------------------------------------------------------ mission 7 : essais du visiteur
const deny = (L, mac) => X.has(L, 'nc', e => e.d === VIS && e.to === SRV && !e.ok && (mac ? e.mac === mac && e.v === '10.10.82.33' : /^10\.10\.84\./.test(e.v)));
const essai = (L, mac, f) => { const o = L.vis.mac; L.vis.mac = mac; try { return f(); } finally { L.vis.mac = o; } };
const VM = HOSTS[VIS].mac, CM = HOSTS['cam-cf03'].mac;
const dehors = L => essai(L, VM, () => !X.can(L, VIS, SRV, 443) && !X.can(L, VIS, PC, 22) && !X.can(L, VIS, 'imp-cf01', 9100));

const FIN = { voix: { net: 'route', cls: 'ef', prot: 'srtp', e: 0 }, stock: { net: 'clos', cls: 'af', prot: 'ipsec', e: 1 }, grappe: { net: 'direct', cls: 'sp', prot: 'rien', e: 2 }, mosa: { net: 'route', cls: 'af', prot: 'rien', e: 3 }, postes: { net: 'commun', cls: 'be', prot: 'rien', e: 4 } };
const CEL = { mac: ['2', 'data'], ra: ['3', 'ctrl'], ssh: ['7', 'mgmt'], fibre: ['1', 'phys'], voix: ['3', 'data'], poste: ['7', 'data'] };
const S8 = `configure terminal
interface range Gi1/0/11, Gi1/0/21 - 22
shutdown
exit
interface range Gi1/0/10 - 14, Gi1/0/21 - 24
ipv6 nd raguard attach-policy HOTES
switchport port-security maximum 3
switchport port-security
exit
line vty 0 4
access-class ADMIN in
end
write memory`;

const R8 = `sudo tc qdisc replace dev ens19 root cake bandwidth 285mbit
echo '    post-up tc qdisc replace dev ens19 root cake bandwidth 285mbit' | sudo tee -a /etc/network/interfaces`;

G.LABS = X.LABS = [
// ======================================================================= 1
{ id: 'cisreseau-1', n: 1, title: 'Deux adresses pour une passerelle', level: 'Fondation', mins: 35, tag: 'Enquête', routers: { [PC]: {}, [SW]: {}, [ADM]: {} }, consoles: ['banc'], firstWindow: 't:' + PC, t0: day(4, 13, 9, 55), setup: X.pre.arp,
  brief: `<p>Mardi 13 avril, 9 h 55, salle 2. Le navigateur du formateur affiche des avertissements de certificat depuis ce matin. Il a cliqué sur « continuer » deux fois. Une capture a été faite à 9 h 41.</p><ul>${dit(['Sur <b>pc-salle2</b>, lis <code>LISEZMOI.txt</code>, puis compare la table des voisins à <code>inventaire-mac.csv</code>.', 'Dans <code>salle2.pcap</code>, trouve le premier paquet qui ment. Une annonce ARP non demandée n\'est pas toujours un mensonge.', 'Garde la preuve : empreinte de la capture, puis <code>preuves/constat.csv</code>.', 'Sur <b>sw-cf01</b>, trouve le port, coupe <b>ce port</b>, puis empêche la récidive : inspection ARP sur le VLAN 80. L\'imprimante a une adresse fixe, elle ne figure pas dans les baux DHCP.', 'Prouve que le poste a retrouvé sa vraie passerelle, puis enregistre la configuration.'])}</ul>`,
  objectives: [
    { t: 'Passerelle usurpée constatée sur le poste, avant toute correction', c: L => X.has(L, 'neigh', e => e.d === PC && e.mac === X.ROGUE.mac) && constat(L).ip && constat(L).leg && constat(L).faux },
    { t: 'Constat complet : couche, port et numéro du premier paquet mensonger', c: L => Object.values(constat(L)).every(Boolean) && X.has(L, 'pcap', e => e.id === 'salle2') },
    { t: 'Capture lue, laissée intacte, et son empreinte rangée avec les preuves', c: L => empreinte(L) && X.has(L, 'pcap', e => e.id === 'salle2') },
    { t: 'Port fautif fermé, et lui seul', c: L => port(L, 14).shut && autres(L) && X.has(L, 'show', e => /mac address-table/.test(e.c)) },
    { t: 'Inspection ARP active sur le VLAN 80, seul le lien vers le siège étant de confiance', c: uplinkOK },
    { t: 'Le poste a réappris la vraie passerelle après la correction', c: L => { const i = L.ev.findIndex(e => e.k === 'neigh' && e.mac === X.ROGUE.mac); return i >= 0 && L.ev.slice(i).some(e => e.k === 'neigh' && e.d === PC && e.mac === X.GWMAC) && !X.poison(L); } },
    { t: 'L\'imprimante répond toujours, et la configuration est enregistrée', c: L => uplinkOK(L) && X.can(L, PC, 'imp-cf01', 9100) && X.can(L, PC, SRV, 22) && saved(L) },
  ],
  hints: ['<code>ip neigh</code> donne l\'adresse MAC que le poste associe à 10.10.80.1. Est-ce celle de l\'inventaire ?', '<code>tcpdump --number -nn -e -r salle2.pcap arp</code> numérote les paquets. Le paquet 7 est une annonce spontanée : l\'adresse MAC qu\'il donne est-elle la bonne ? Cherche la première qui ne l\'est pas.', 'Sur le commutateur : <code>show mac address-table address 2ccf.671b.409e</code>. Puis <code>interface Gi1/0/14</code>, <code>shutdown</code>. Pour l\'imprimante, une liste <code>arp access-list</code> avec <code>permit ip host … mac host …</code>, attachée par <code>ip arp inspection filter … vlan 80</code>.', 'Constat : couche 2, 10.10.80.1, les deux adresses MAC, Gi1/0/14, paquet 10. Empreinte : <code>sha256sum salle2.pcap &gt; preuves/salle2.sha256</code>. À la fin : <code>sudo ip neigh flush all</code>, <code>ping -c 2 10.10.80.1</code>, <code>ip neigh</code>, et <code>write memory</code> sur le commutateur.'],
  solOrder: [ADM, SW, PC],
  solution: { [ADM]: `ssh pc-salle2 ip neigh
ssh pc-salle2 cat inventaire-mac.csv`, [PC]: `cat LISEZMOI.txt
cat inventaire-mac.csv
grep passerelle inventaire-mac.csv | cut -d';' -f2
tcpdump --number -nn -e -r salle2.pcap arp
tcpdump --number -nn -r salle2.pcap ether src 2c:cf:67:1b:40:9e
sha256sum salle2.pcap > preuves/salle2.sha256
echo "couche;2" > preuves/constat.csv
echo "adresse-usurpee;10.10.80.1" >> preuves/constat.csv
echo "mac-legitime;5c:5a:c7:a1:80:01" >> preuves/constat.csv
echo "mac-annoncee;2c:cf:67:1b:40:9e" >> preuves/constat.csv
echo "port;Gi1/0/14" >> preuves/constat.csv
echo "premiere-preuve;10" >> preuves/constat.csv
cat preuves/constat.csv
sudo ip neigh flush all
ping -c 2 10.10.80.1
ip neigh
ping -c 2 imp-cf01`, [SW]: `show mac address-table address 2ccf.671b.409e
show ip dhcp snooping binding
configure terminal
interface Gi1/0/14
shutdown
exit
arp access-list ADRESSES-FIXES
permit ip host 10.10.80.9 mac host 001b.a980.0901
exit
ip arp inspection filter ADRESSES-FIXES vlan 80
interface Te1/1/1
ip arp inspection trust
exit
ip arp inspection vlan 80
end
show ip arp inspection
write memory` } },
// ======================================================================= 2
{ id: 'cisreseau-2', n: 2, title: 'Plus rien en clair', level: 'Fondation', mins: 40, tag: 'Atelier à construire', routers: { [SRV]: {}, [ADM]: {} }, consoles: ['banc'], firstWindow: 't:' + SRV, t0: day(4, 15, 14, 10), setup: X.pre.srv,
  brief: `<p>Jeudi 15 avril. Le serveur <b>srv-cf01</b> héberge les plans du centre. L'installateur est parti en laissant tout ouvert « pour dépanner ». Le centre ouvre lundi.</p><ul>${dit(['Lis <code>LISEZMOI.txt</code> (la politique) et <code>clients.txt</code> (qui dépend du serveur).', 'Relis <code>installation.pcap</code> avec <code>-A</code> : un mot de passe y a voyagé en clair. Verrouille le compte concerné.', 'Mets chaque service en règle : SSH, site des plans, supervision, vieux services.', 'Installe ta clé <b>avant</b> de fermer la porte aux mots de passe.', 'Termine par <code>./recette.sh</code> : dix contrôles, tous les clients rejoués.'])}</ul><p>L'onglet <b>adm-01</b> sert à tester depuis l'extérieur : après l'arrêt des vieux services, <code>nc -zv -w 3 srv-cf01 23</code> doit être refusé.</p>`,
  objectives: [
    { t: 'Compte dont le mot de passe a circulé en clair : trouvé dans la capture, verrouillé, et lui seul', c: L => X.has(L, 'pcap', e => e.id === 'installation' && e.A) && L.locked.length === 1 && L.locked[0] === 'firmin' },
    { t: 'Telnet et FTP arrêtés, y compris au prochain démarrage, et un essai refusé depuis adm-01 le prouve', c: L => ['inetd', 'vsftpd'].every(u => { const s = X.host(L, SRV).u[u]; return s[0] === 'inactive' && !s[1]; }) && X.has(L, 'nc', e => e.d === ADM && e.to === SRV && [21, 23].includes(e.port) && !e.ok) },
    { t: 'SSH : ni mot de passe ni root dans la configuration en service, et ta clé ouvre toujours', c: L => { const s = L.srv.ssh; return s.passwordauthentication === 'no' && s.kbdinteractiveauthentication === 'no' && s.permitrootlogin === 'no' && X.keyIn(L) && X.svcs(L, SRV)['tcp/22'] === 'sshd'; } },
    { t: 'Plans servis en TLS 1.2 et 1.3 seulement, le port 80 ne fait que renvoyer', c: L => { const w = L.srv.web; return !!w.tls && w.tls.includes('TLSv1.2') && w.tls.includes('TLSv1.3') && w.tls.length === 2 && !!w.http && w.http.redir && !w.http.root; } },
    { t: 'Supervision en SNMPv3 authentifié et chiffré, communauté v2c supprimée', c: L => L.srv.snmp.user.cfmon === 'priv' && !L.srv.snmp.com.length },
    { t: 'Recette complète, rejouée après la dernière modification : aucun client en panne', c: L => X.recette(L).every(r => r[1]) && X.has(L, 'recette', e => e.ok && e.h === X.hash(X.recKey(L))) },
  ],
  hints: ['<code>tcpdump -A -r installation.pcap port 23</code> montre une session entière, frappe comprise. Une session SSH de la même capture ne montre rien : compare avec <code>port 22</code>.', 'SSH : ta modification de <code>sshd_config</code> n\'a pas d\'effet ? <code>sudo sshd -T | grep password</code> affiche la valeur <b>effective</b>. La première lue gagne, et une ligne <code>Include</code> ouvre le fichier.', 'La borne du hall ne dépasse pas TLS 1.2 : garde les deux versions. Pour SNMPv3, <code>rouser cfmon priv</code> exige l\'authentification et le chiffrement ; <code>rocommunity</code> doit disparaître. Recharge chaque service après sa vérification.', 'Clé : <code>cat ~/.ssh/cle-adm01.pub &gt;&gt; ~/.ssh/authorized_keys</code>, puis <code>chmod 600</code>. Dans le dossier <code>sshd_config.d</code>, passe <code>PasswordAuthentication</code> à <code>no</code> ; dans le fichier principal, <code>PermitRootLogin</code> et <code>KbdInteractiveAuthentication</code> aussi. Site : dans le premier bloc <code>server</code>, supprime la ligne <code>root</code> (<code>sed -i \'4d\'</code>), puis ajoute <code>return 301 https://$host$request_uri;</code> derrière <code>listen 80;</code>.'],
  solution: { [SRV]: `cat LISEZMOI.txt
cat clients.txt
sudo ss -tulnp
tcpdump -nn -A -r installation.pcap port 23
tcpdump -nn -A -r installation.pcap port 161
sudo passwd -l firmin
sudo systemctl disable --now inetd vsftpd
cat ~/.ssh/cle-adm01.pub >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
sudo sshd -T | grep -E 'password|root|kbd'
sudo sed -i 's/PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config.d/50-installateur.conf
sudo sed -i 's/^PermitRootLogin yes/PermitRootLogin no/' /etc/ssh/sshd_config
sudo sed -i 's/^KbdInteractiveAuthentication yes/KbdInteractiveAuthentication no/' /etc/ssh/sshd_config
sudo sshd -t && sudo systemctl reload ssh
cat -n /etc/nginx/sites-available/plans
sudo sed -i '4d' /etc/nginx/sites-available/plans
sudo sed -i 's|listen 80;|listen 80; return 301 https://$host$request_uri;|' /etc/nginx/sites-available/plans
sudo sed -i 's/ssl_protocols .*/ssl_protocols TLSv1.2 TLSv1.3;/' /etc/nginx/sites-available/plans
sudo nginx -t && sudo systemctl reload nginx
sudo sed -i '/^rocommunity/d' /etc/snmp/snmpd.conf
sudo sed -i 's/^rouser cfmon .*/rouser cfmon priv/' /etc/snmp/snmpd.conf
sudo systemctl restart snmpd
./recette.sh`, [ADM]: `nc -zv -w 3 srv-cf01 23
ssh srv-cf01 hostname
openssl s_client -connect srv-cf01:443 -tls1_1
openssl s_client -connect srv-cf01:443 -tls1_2
curl -I http://srv-cf01/
snmpget -v2c -c public srv-cf01 1.3.6.1.2.1.1.5.0
snmpget -v3 -l authPriv -u cfmon srv-cf01 1.3.6.1.2.1.1.5.0` } },
// ======================================================================= 3
{ id: 'cisreseau-3', n: 3, title: 'Ce qui voyage sous un autre nom', level: 'Intermédiaire', mins: 35, tag: 'Classement argumenté', routers: {}, consoles: ['loupe'], firstWindow: 'c:loupe', t0: day(4, 21, 10, 0),
  brief: `<p>Mercredi 21 avril. Le centre est ouvert depuis deux jours. Le pare-feu n'a rien signalé : tous les ports étaient autorisés. Marion a gardé un échantillon de huit conversations. « Dis-moi ce que chacune transporte <b>vraiment</b>. »</p><ul>${dit(['Dans la <b>Loupe</b>, ouvre chaque conversation et épluche ses couches, une par une.', 'Pour chacune : un verdict, la règle qui le fait appliquer, et le <b>champ</b> de la trame qui le prouve.', 'La politique du centre est affichée à côté. Elle tranche les cas discutables.', 'Lance <b>Rejouer la journée</b> : tes règles s\'appliquent à tout le centre, pas à la seule conversation. Corrige jusqu\'à ce que rien ne sorte, et que personne ne soit gêné.'])}</ul>`,
  objectives: [
    { t: 'Les deux conversations DNS départagées par leur contenu', c: L => lou.fresh(L) && lou.ok(L, 'dnst') && lou.ok(L, 'dkim') },
    { t: 'Chauffage : l\'écriture d\'un poste interdite, la lecture de l\'équipe technique gardée', c: L => lou.fresh(L) && lou.ok(L, 'mbw') && lou.ok(L, 'mbr') },
    { t: 'Tunnel caché derrière le port 443 reconnu', c: L => lou.fresh(L) && lou.ok(L, 'ssh443') },
    { t: 'Fuite par ICMP arrêtée, sans priver le support de ping', c: L => lou.fresh(L) && lou.ok(L, 'icmp') },
    { t: 'Trafic IPv6 transporté dans IPv4 reconnu et arrêté', c: L => lou.fresh(L) && lou.ok(L, 'sixin4') },
    { t: 'Journée rejouée : huit conversations justes, sauvegarde et messagerie intactes', c: L => lou.fresh(L) && L.loupe.play.R.every(r => r[1]) },
  ],
  hints: ['Pour chaque trame, deux questions : que dit le port, et que dit le contenu ? Quand ils se contredisent, le contenu a raison.', 'Le type TXT n\'est pas suspect en soi. Regarde le <b>nom demandé</b> : lisible et stable, ou long, aléatoire et toujours différent ?', 'Un filtre par port ne distingue pas « lire » de « écrire » sur un automate, ni le web de SSH sur le port 443. Et un paquet du protocole 41 n\'a pas de port à l\'extérieur.', 'Couper : noms en rafale (résolveur analysé, nom demandé), écriture Modbus (filtre industriel, code de fonction), SSH sur 443 (identification d\'application, premiers octets), ICMP bavard (limite, données), protocole 41 (interdiction, champ protocole). Sous condition : lecture Modbus (filtre industriel, code de fonction). Laisser : DKIM (nom demandé) et sauvegarde (SNI).'],
  solutionSteps: ['<b>Laisser passer</b>, sans règle : la clé DKIM (preuve : le nom demandé) et l\'envoi du soir (preuve : le SNI).', '<b>Interdire</b> : noms en rafale (résolveur avec analyse, nom demandé) ; écriture vers le chauffage (filtre industriel, code de fonction) ; connexion longue (identification de l\'application, premiers octets) ; ping bavard (limite ICMP, données) ; poste élève (protocole 41, champ Protocole d\'IPv4).', '<b>Autoriser sous condition</b> : l\'équipe technique lit le chauffage (filtre industriel, code de fonction).', '<b>Rejouer la journée</b> : les huit lignes sont vertes.'],
  solve: L => { X.CONV.forEach(c => { L.loupe.q[c.id] = { v: c.v[0], c: c.c[0], p: c.p[0] }; }); lou.play(L); } },
// ======================================================================= 4
{ id: 'cisreseau-4', n: 4, title: 'Un seul câble pour cinq trafics', level: 'Intermédiaire', mins: 40, tag: 'Plan à équiper', routers: {}, consoles: ['conv'], firstWindow: 'c:conv', t0: day(4, 28, 9, 0),
  brief: `<p>Mercredi 28 avril. Firmin Delcourt, l'intégrateur, propose de tout faire passer sur les mêmes commutateurs : téléphones, disques, calcul, vidéo, postes. « Un seul réseau, c'est plus simple. » Karim veut bien, à une condition : que tu prouves que rien ne se gêne et que rien ne s'écoute.</p><ul>${dit(['Lis les dix pièces du dossier.', 'Pour chaque trafic, choisis un réseau, une classe de service, une protection, et l\'<b>exigence</b> qui impose ces choix.', 'Choisis le nombre de liens et l\'écoute IGMP. Tranche les trois demandes de Firmin, avec la pièce qui le justifie.', 'Lance <b>Rejouer la semaine</b> : huit événements. La console montre ce qui casse, et pourquoi. Plusieurs plans conviennent.'])}</ul>`,
  objectives: [
    { t: 'La voix passe en premier, et ne s\'écoute pas sur un port de recopie', c: L => conv.okAt(L, 'pointe', 'ecoute') },
    { t: 'Le stockage reste illisible, et injoignable depuis un poste', c: L => conv.okAt(L, 'blocs', 'scan') },
    { t: 'La grappe garde son débit sans exposer sa mémoire ni geler le reste', c: L => conv.okAt(L, 'rafale', 'scan') },
    { t: 'La mosaïque et les postes ont ce qu\'il faut, sans excès', c: L => conv.okAt(L, 'salle', 'poste') },
    { t: 'Une coupure de lien n\'arrête ni la voix ni le stockage', c: L => conv.okAt(L, 'coupure') },
    { t: 'Trois demandes de l\'intégrateur tranchées, chacune avec sa pièce', c: L => ['cxl', 'jumbo', 'fourreau'].every(k => conv.demOK(L, k)) },
    { t: 'Semaine rejouée sur le plan final, chaque trafic rattaché à son exigence', c: L => conv.fresh(L) && L.conv.play.R.length === 8 && L.conv.play.R.every(r => r.ok) && conv.just(L) === 5 },
  ],
  hints: ['Rejoue une première version, même mauvaise : chaque événement dit quel choix l\'a causé.', 'Un port de recopie montre ce que le commutateur voit. Une protection posée lien par lien s\'arrête donc à chaque commutateur ; une protection de bout en bout, non. Et CHAP vérifie une identité, il ne cache rien.', 'La grappe et le stockage n\'ont aucune raison d\'avoir une passerelle. Deux serveurs voisins ont-ils même besoin d\'un commutateur ? Pour les liens : deux câbles dans le même fourreau, combien de pannes ?', 'Voix : dédié avec passerelle, prioritaire, SIP sur TLS et SRTP. Stockage : sans passerelle, débit garanti, IPsec. Grappe : câble direct, sans perte. Mosaïque : dédié avec passerelle, débit garanti, sans protection. Postes : commun, au mieux. Deux liens, IGMP actif. CXL refusé (pièce 8), grandes trames limitées au stockage (pièce 9), second lien refusé dans ce fourreau (pièce 10).'],
  solutionSteps: ['Voix : réseau dédié avec passerelle, prioritaire strict, SIP sur TLS et SRTP, exigence 1.', 'Stockage : dédié sans passerelle, débit garanti, CHAP dans IPsec, exigence 2. Grappe : câble direct, sans perte, exigence 3.', 'Mosaïque : dédié avec passerelle, débit garanti, aucune protection, exigence 4. Postes : réseau des postes, au mieux, exigence 5.', 'Deux liens montants par des chemins distincts, écoute IGMP active.', 'CXL : refuser, pièce 8. Trames de 9 000 octets : limiter au stockage, pièce 9. Second lien déjà tiré : refuser comme secours, pièce 10. Puis <b>Rejouer la semaine</b>.'],
  solve: L => { L.conv.f = X.clone(FIN); L.conv.up = '2'; L.conv.igmp = 'oui'; for (const k in conv.DEMS) L.conv.dem[k] = { a: conv.DEMS[k].a, p: conv.DEMS[k].p[0] }; conv.play(L); } },
// ======================================================================= 5
{ id: 'cisreseau-5', n: 5, title: 'Neuf mégabits sur trois cents', level: 'Intermédiaire', mins: 40, tag: 'Enquête', routers: { [VID]: {}, [RT]: {} }, consoles: ['banc'], firstWindow: 't:' + VID, t0: day(5, 4, 10, 0), setup: X.pre.perf,
  brief: `<p>Mardi 4 mai. Chaque soir, le montage envoie ses vidéos à Lyon. Le contrat dit 300 Mbit/s. Émilie Garnier mesure à peine 9. L'opérateur jure que tout va bien, et il a raison.</p><ul>${dit(['Lis <code>LISEZMOI.txt</code> sur <b>srv-video</b>. Mesure d\'abord, avec <code>iperf3 -c test-lyon</code>.', 'Trois causes se cachent l\'une derrière l\'autre : le câble, la fenêtre TCP, la file d\'attente. Corrige-en une, <b>mesure</b>, passe à la suivante.', 'Pendant un gros envoi (<code>&amp;</code> en fin de commande), regarde ce que devient <code>ping</code>.', 'Règle la sortie sur <b>rt-cf</b>, juste sous le débit de l\'opérateur.', 'Rends chaque correction durable, et remplis <code>mesures.csv</code>.'])}</ul>`,
  objectives: [
    { t: 'Négociation du lien réparée, et durablement', c: L => L.net.eth.auto && !/autoneg off/.test(X.readFile(L, VID, '/etc/network/interfaces') || 'autoneg off') && X.has(L, 'iperf', e => e.why === 'lien') },
    { t: 'Fenêtre d\'émission à la taille du chemin, sans démesure, et durablement', c: L => L.net.wmem >= BDP * 0.95 && L.net.wmem <= 33554432 && sysMax(L) === L.net.wmem },
    { t: 'File d\'attente mesurée en pleine charge, avant d\'être corrigée', c: L => { const i = L.ev.findIndex(e => e.k === 'ping' && e.load && e.av > 150); return i >= 0; } },
    { t: 'Sortie régulée sous le débit du contrat, règle gardée au redémarrage', c: L => shaped(L) && cable(L) },
    { t: 'Pendant un envoi : au moins 240 Mbit/s et moins de 60 ms, mesurés', c: L => { const p = X.perf(L); return p.t >= 240 && p.rtt < 60 && X.has(L, 'iperf', e => e.m >= 240 && e.why === p.why) && X.has(L, 'ping', e => e.load && e.ok && e.av < 60 && e.to === 'test-lyon') && shaped(L); } },
    { t: 'Trois causes notées avec leurs vraies mesures, avant et après', c: L => { const f = cause(L, 'file'); return deb(L, 'negociation', 'lien') && deb(L, 'fenetre', 'fenetre') && !!f && f.g === 'latence' && L.ev.some((e, i) => e.k === 'ping' && e.load && e.av > 150 && Math.abs(e.av - f.a) <= 20 && L.ev.slice(i).some(z => z.k === 'ping' && z.load && z.av < 60 && Math.abs(z.av - f.b) <= 6)); } },
  ],
  hints: ['<code>ethtool ens18</code> donne la vitesse et la négociation. <code>ip -s link</code> compte les erreurs. Un gigabit affiché « 100Mb/s, off », est-ce normal ?', 'Une seule fenêtre peut voyager avant l\'accusé de réception. Débit maximal = fenêtre ÷ aller-retour. Pour 300 Mbit/s et 18 ms : 300 000 000 ÷ 8 × 0,018 = 675 000 octets. Combien en donne <code>sysctl net.ipv4.tcp_wmem</code> ?', '<code>iperf3 -c test-lyon -t 90 &amp;</code>, puis <code>ping -c 10 test-lyon</code>. Si l\'aller-retour explose, les paquets attendent chez l\'opérateur. Il faut créer le goulot chez toi : un peu moins de 300 Mbit/s, sur <code>ens19</code> de rt-cf.', '<code>sudo ethtool -s ens18 autoneg on</code> et <code>sudo sed -i \'/autoneg off/d\' /etc/network/interfaces</code>. <code>net.ipv4.tcp_wmem = 4096 16384 4194304</code> dans le fichier de <code>/etc/sysctl.d</code>, puis <code>sudo sysctl --system</code>. Sur rt-cf : <code>sudo tc qdisc replace dev ens19 root cake bandwidth 285mbit</code>, et la même commande derrière <code>post-up</code> dans <code>/etc/network/interfaces</code>.'],
  solution: { [VID]: `cat LISEZMOI.txt
ping -c 5 test-lyon
iperf3 -c test-lyon
ethtool ens18
ip -s link
sudo ethtool -s ens18 autoneg on
sudo sed -i '/autoneg off/d' /etc/network/interfaces
iperf3 -c test-lyon
sysctl net.ipv4.tcp_wmem
sudo sed -i 's/131072$/4194304/' /etc/sysctl.d/99-installateur.conf
sudo sysctl --system
iperf3 -c test-lyon
iperf3 -c test-lyon -t 90 &
ping -c 10 test-lyon
mtr -r -c 10 test-lyon
iperf3 -c test-lyon -u -b 100k
ssh rt-cf sudo tc qdisc replace dev ens19 root cake bandwidth 285mbit
iperf3 -c test-lyon -t 90 &
ping -c 10 test-lyon
iperf3 -c test-lyon
echo "cause;grandeur;avant;apres" > mesures.csv
echo "negociation;debit;9;58" >> mesures.csv
echo "fenetre;debit;58;287" >> mesures.csv
echo "file;latence;242;19" >> mesures.csv
cat mesures.csv`, [RT]: `ethtool -m ens19
tc -s qdisc show
echo '    post-up tc qdisc replace dev ens19 root cake bandwidth 285mbit' | sudo tee -a /etc/network/interfaces
tail -3 /etc/network/interfaces` } },
// ======================================================================= 6
{ id: 'cisreseau-6', n: 6, title: 'Vingt-sept mille euros de visibilité', level: 'Avancé', mins: 35, tag: 'Décision sous contrainte', routers: {}, consoles: ['vigie'], firstWindow: 'c:vigie', t0: day(5, 11, 9, 0),
  brief: `<p>Mardi 11 mai. Karim : « Je ne veux plus apprendre une panne par un appel d'Émilie. » Douze achats possibles, <b>27 000 euros</b>, <b>11 jours</b> de travail. Tout ne passera pas.</p><ul>${dit(['Dans <b>Dossier</b>, lis les dix pièces : incidents passés, délais, règles.', 'Dans <b>Achats</b>, compose ton panier.', 'Dans <b>Qui voit quoi</b>, désigne pour chaque événement redouté l\'achat qui le verra ou le tiendra, et la <b>pièce</b> qui prouve le besoin.', 'Dans <b>Capacité</b>, calcule le mois où la sortie dépassera le seuil d\'Aurora.', 'Réponds aux trois demandes que tu écartes, avec le motif et la pièce. Puis <b>rejoue l\'année</b>.'])}</ul>`,
  objectives: [
    { t: 'Trafic nord-sud et trafic est-ouest : chacun a son témoin, au bon endroit, justifié par un incident du dossier', c: L => vig.okAt(L, 'ns', 'eo') },
    { t: 'Le cœur survit à une alimentation grillée et à une panne un samedi soir, dans le budget, pièces à l\'appui', c: L => vig.okAt(L, 'jus', 'dim') },
    { t: 'Un défaut intermittent se reconstitue sur une seule chronologie, et la pièce citée le montre', c: L => vig.okAt(L, 'flap') },
    { t: 'Mois de dépassement du seuil calculé, et sortie régulée d\'ici là', c: L => vig.okAt(L, 'sat') && L.vigie.mois === vig.SEUIL },
    { t: 'Trois demandes écartées, avec le motif et la pièce', c: L => vig.fresh(L) && ['g1', 'tls', 'jo'].every(k => vig.demOK(L, k)) },
    { t: 'Budget et temps respectés, année rejouée sur le panier final', c: L => vig.fresh(L) && vig.inB(L) && L.vigie.play.R.every(r => r.ok) },
  ],
  hints: ['Pars des incidents, pas du catalogue : pour chacun, où aurait-il fallu se trouver pour le voir ?', 'Ce qui se passe entre deux serveurs du même réseau ne franchit jamais la sortie. Une sonde à la sortie ne le voit donc pas, même excellente.', 'Capacité : 80 % de 300, c\'est 240 Mbit/s. Pars de 172 en avril, ajoute la hausse mensuelle, et n\'oublie pas septembre.', 'Un panier qui tient : IPFIX, agents sur les serveurs, collecte, seconde alimentation, commutateur de rechange, régulation (25 000 €, 10 jours). Pièces des événements, dans l\'ordre : 1, 2, 3, 4, 6, 7. Mois : octobre 2027. Refus : 1 Gbit/s (seuil non atteint, pièce 7 ou 8), TLS (conditions juridiques, pièce 9), jour ouvré suivant (délai, pièce 4 ou 5).'],
  solutionSteps: ['<b>Achats</b> : IPFIX, agents et journaux sur les serveurs, collecte SNMPv3, seconde alimentation, commutateur de rechange, régulation et rapport. 25 000 €, 10 jours.', '<b>Qui voit quoi</b> : poste vers inconnu = IPFIX ; copie entre serveurs = agents ; bloc grillé = seconde alimentation ; samedi soir = rechange ; port instable = collecte ; saturation = régulation. Pièces, dans le même ordre : 1, 2, 3, 4 (ou 5), 6, 7 (ou 8).', '<b>Capacité</b> : 172 + 8 par mois, plus 24 en septembre : 236 en septembre, 244 en octobre. Réponse : octobre 2027.', '<b>Demandes</b> : 1 Gbit/s, seuil non atteint, pièce 8. TLS, conditions juridiques, pièce 9. Jour ouvré suivant, délai, pièce 5. Puis <b>Rejouer l\'année</b>.'],
  solve: L => { L.vigie.buy = ['ipfix', 'edr', 'collecte', 'energie', 'rechange', 'regul']; L.vigie.see = { ns: 'ipfix', eo: 'edr', jus: 'energie', dim: 'rechange', flap: 'collecte', sat: 'regul' }; L.vigie.why = Object.fromEntries(vig.VEV.map(e => [e.id, e.p[0]])); L.vigie.mois = vig.SEUIL; for (const k in vig.VDEM) L.vigie.dem[k] = { m: vig.VDEM[k].m, p: vig.VDEM[k].p[vig.VDEM[k].p.length - 1] }; vig.play(L); } },
// ======================================================================= 7
{ id: 'cisreseau-7', n: 7, title: 'La prise du couloir', level: 'Avancé', mins: 40, tag: 'Atelier au terminal', routers: { [VIS]: {}, [SW]: {}, [PC]: {} }, consoles: ['banc'], firstWindow: 't:' + VIS, t0: day(5, 19, 10, 0), setup: X.pre.couloir,
  brief: `<p>Mercredi 19 mai. Quatre prises du couloir donnent sur le réseau des postes. Marion branche un portable : il voit tout. Une caméra occupe la prise 3, et elle ne sait pas s'authentifier.</p><ul>${dit(['Sur <b>pc-visiteur</b>, prouve le problème : <code>nc -zv -w 3 srv-cf01 443</code>. Puis demande au commutateur ce qu\'il sait du port 22 : <code>show authentication sessions</code>.', 'Sur <b>sw-cf01</b>, ferme les ports 21 à 24 : 802.1X d\'abord, adresse MAC connue sinon, réseau des invités (VLAN 84) pour les autres.', 'Une adresse MAC se copie. Limite donc ce que le réseau technique (VLAN 82) peut joindre : la liste <code>CAMERAS</code> existe, elle n\'est posée nulle part. Joue l\'imposteur pour le prouver.', 'Sur <b>pc-salle2</b>, lis <code>LISEZMOI.txt</code> : le poste doit se défendre seul, même si le réseau se trompe. Relis ses ports ouverts avec <code>sudo ss -tlnp</code> quand tu as fini.', 'Rien d\'autre ne doit s\'arrêter. Enregistre.'])}</ul>`,
  objectives: [
    { t: 'Problème prouvé avant correction, par deux observations au moins', c: L => [X.has(L, 'nc', e => e.d === VIS && e.to === SRV && e.ok), ...['mac address-table interface', 'authentication sessions', 'running-config interface'].map(m => X.has(L, 'show', e => e.fr && e.c.includes(m) && (/^show auth/.test(e.c) || /1\/0\/22$/.test(e.a))))].filter(Boolean).length >= 2 },
    { t: 'Ports 21 à 24 : personne n\'entre sans preuve, l\'inconnu va chez les invités et garde Internet', c: L => COUL.every(n => { const a = port(L, n).auth || {}; return a.pc === 'auto' && !a.open && a.dot1x && a.nr === 84 && !port(L, n).shut; }) && dehors(L) && essai(L, VM, () => X.can(L, VIS, 'www.aurora-sport.fr', 443)) && deny(L) },
    { t: 'La caméra du couloir enregistre toujours, dans le réseau technique', c: L => (port(L, 23).auth || {}).mab === 1 && X.admit(L, 'cam-cf03').v === 82 && X.can(L, 'cam-cf03', 'nvr-cf', 554) },
    { t: 'Imposteur testé : l\'adresse de la caméra ne donne pas accès au serveur', c: L => essai(L, CM, () => !X.can(L, VIS, SRV, 443) && !X.can(L, VIS, PC, 22)) && deny(L, CM) },
    { t: 'pc-salle2 : SSH depuis adm-01 seulement, ping depuis la supervision, règle durable', c: L => { const h = X.host(L, PC); const f = X.nftParse(h.fs['/etc/nftables.conf'].c, []); const est = X.nftEval(h.nft, 'input', { iif: 'ens18', src: '10.10.85.20', dst: '10.10.80.52', proto: 'tcp', dport: 51000, sport: 443, state: 'established' }).v; return h.nft.length > 0 && f.ok && X.nftText(f.tables) === X.nftText(h.nft) && h.u.nftables[1] === 1 && est === 'accept' && X.can(L, ADM, PC, 22) && !X.can(L, 'pc-salle5', PC, 22) && !X.can(L, SRV, PC, 22) && X.can(L, 'mon01', PC, 0, 'icmp') && !X.can(L, 'mon01', PC, 22); } },
    { t: 'Écran et dossiers partagés arrêtés sur pc-salle2, y compris au redémarrage, et leur absence relevée avec ss', c: L => ['x11vnc', 'smbd'].every(u => { const s = X.host(L, PC).u[u]; return s[0] === 'inactive' && !s[1]; }) && X.has(L, 'ss', e => e.h === PC && e.p != null && !/tcp\/(445|5900)/.test(e.p)) },
    { t: 'Salles, imprimante et serveur joignables comme avant, configuration enregistrée', c: L => COUL.every(n => (port(L, n).auth || {}).pc === 'auto') && autres(L) && X.can(L, PC, 'imp-cf01', 9100) && X.can(L, PC, SRV, 443) && X.can(L, ADM, SW, 22) && saved(L) },
  ],
  hints: ['Commence par le test du visiteur, avant toute correction : une preuve « avant » ne se refait pas après.', '<code>interface range Gi1/0/21 - 24</code>, puis <code>authentication port-control auto</code>, <code>dot1x pae authenticator</code>, <code>mab</code> et <code>authentication event no-response action authorize vlan 84</code>. Vérifie avec <code>show authentication sessions</code>.', 'La liste se pose sur la passerelle du réseau technique : <code>interface Vlan82</code>, <code>ip access-group CAMERAS in</code>. L\'imposteur : <code>sudo ip link set dev ens18 address 00:40:8c:82:33:01</code>, puis le même <code>nc</code> qu\'au début.', 'pc-salle2, dans <code>/etc/nftables.conf</code> : <code>policy drop</code>, puis <code>ct state established,related accept</code>, <code>iif lo accept</code>, <code>ip saddr 10.10.89.10 tcp dport 22 accept</code>, <code>ip saddr 10.20.0.45 icmp type echo-request accept</code>. <code>sudo nft -c -f</code> vérifie, <code>sudo systemctl enable --now nftables</code> charge et garde. Puis <code>sudo systemctl disable --now x11vnc smbd</code>.'],
  solOrder: [SW, VIS, PC],
  solution: { [VIS]: `cat LISEZMOI.txt
ip a
nc -zv -w 3 srv-cf01 443
nc -zv -w 3 www.aurora-sport.fr 443
sudo ip link set dev ens18 address 00:40:8c:82:33:01
nc -zv -w 3 srv-cf01 443`, [SW]: `show mac address-table interface Gi1/0/22
show authentication sessions
show running-config interface Gi1/0/22
configure terminal
interface range Gi1/0/21 - 24
authentication port-control auto
authentication order dot1x mab
authentication event no-response action authorize vlan 84
dot1x pae authenticator
mab
exit
interface Vlan82
ip access-group CAMERAS in
end
show authentication sessions
show access-lists
write memory`, [PC]: `cat LISEZMOI.txt
sudo ss -tulnp
sudo sed -i 's/priority filter;/priority filter; policy drop;/' /etc/nftables.conf
sudo sed -i '/policy drop/s/$/ ct state established,related accept; iif lo accept; ip saddr 10.10.89.10 tcp dport 22 accept; ip saddr 10.20.0.45 icmp type echo-request accept;/' /etc/nftables.conf
sudo nft -c -f /etc/nftables.conf
sudo systemctl enable --now nftables
sudo nft list ruleset
sudo systemctl disable --now x11vnc smbd
sudo ss -tlnp` } },
// ======================================================================= 8
{ id: 'cisreseau-8', n: 8, title: 'Six signaux avant le discours', level: 'Avancé', mins: 45, tag: 'Cellule de crise', routers: { [SW]: {}, [RT]: {}, [ADM]: {} }, consoles: ['cellule'], firstWindow: 'c:cellule', t0: day(5, 27, 18, 2), setup: X.pre.soir,
  brief: `<p>Jeudi 27 mai, 18 h 02. Gérard Blanc inaugure le centre à 18 h 30, en direct. Six signaux arrivent en dix minutes, à des couches différentes. Tu es seul avec Mehdi, qui garde l'entrée.</p><ul>${dit(['<b>Cellule</b> : pour chaque signal, la couche où il se joue, le plan touché, la <b>ligne</b> qui le prouve et la première action.', 'Fixe l\'<b>ordre</b>, puis rejoue la demi-heure : chaque action prend du temps, et le reste continue sans toi.', '<b>Terminal, sw-cf01</b> : ferme les ports 11, 21 et 22, bloque les annonces de routeur sur les ports d\'accès (10 à 14 et 21 à 24, la politique <code>HOTES</code> existe), limite à trois les adresses par port, réserve SSH au réseau d\'administration (la liste <code>ADMIN</code> existe). Enregistre.', '<b>Terminal, rt-cf</b> : régule la sortie, comme au chapitre 7, et garde la règle au redémarrage.', 'La caméra, la borne et la salle 2 doivent continuer.'])}</ul>`,
  objectives: [
    { t: 'Six signaux qualifiés : couche, plan, ligne de preuve et première action', c: L => cel.fresh(L) && cel.SIG.every(s => cel.ok(L, s.id)) },
    { t: 'Demi-heure rejouée : tout est réglé avant le discours', c: L => cel.clean(L) },
    { t: 'Ports 11, 21 et 22 fermés, aucun autre', c: L => [11, 21, 22].every(n => port(L, n).shut) && [2, 3, 4, 6, 7, 8, 10, 12, 13, 23, 24].every(n => !port(L, n).shut) },
    { t: 'Ports d\'accès protégés : annonces de routeur bloquées, trois adresses au plus', c: L => L.sw.run.ra.HOTES === 'host' && [10, 11, 12, 13, 14, 21, 22, 23, 24].every(n => port(L, n).ra === 'HOTES' && port(L, n).ps > 0 && port(L, n).ps <= 3) },
    { t: 'Administration du commutateur joignable depuis adm-01, et de nulle part ailleurs', c: L => X.can(L, ADM, SW, 22) && !X.can(L, PC, SW, 22) && !X.can(L, 'borne-accueil', SW, 22) && !X.can(L, SRV, SW, 22) },
    { t: 'Sortie régulée, durablement : le discours passe pendant l\'envoi des vidéos', c: L => { const p = X.perf(L); return shaped(L) && cable(L) && p.rtt < 60 && p.t >= 200; } },
    { t: 'Caméra, borne et salle 2 en service, configuration enregistrée', c: L => X.can(L, 'cam-cf03', 'nvr-cf', 554) && X.can(L, 'borne-accueil', SRV, 443) && X.can(L, PC, SRV, 443) && port(L, 21).shut && L.sw.run.vty.acl === 'ADMIN' && saved(L) },
  ],
  hints: ['Pour chaque signal, demande-toi ce qui souffre : les trames qui passent, le protocole qui décide du chemin, la porte de l\'administrateur, ou le câble lui-même ?', 'La bonne ligne de preuve désigne une <b>source</b> ou une <b>mesure</b>, pas un effet ni une nouvelle rassurante. La bonne première action arrête la cause sans détruire de trace.', 'Ordre : ce qui se propage d\'abord, puis ce qui va s\'enfuir (quelqu\'un est au sous-sol), puis ce qui copie du trafic. Ensuite les deux échéances de 18 h 22. La porte du commutateur peut attendre un peu.', 'Couche et plan : adresses en masse (2, données), deux routeurs (3, contrôle), essais SSH (7, administration), lumière (1, support), standard (3, données), poste (7, données). Ordre : poste, lumière, adresses, standard, routeurs, SSH. Terminal : <code>interface range Gi1/0/11, Gi1/0/21 - 22</code> et <code>shutdown</code> ; <code>ipv6 nd raguard attach-policy HOTES</code>, <code>switchport port-security maximum 3</code>, <code>switchport port-security</code> ; <code>line vty 0 4</code>, <code>access-class ADMIN in</code>.'],
  solutionSteps: ['<b>Cellule</b> : adresses en masse, couche 2, données, ligne Gi1/0/22, fermer puis plafonner. Deux routeurs, couche 3, contrôle, annonce sur Gi1/0/21, bloquer les annonces. Essais SSH, couche 7, administration, échecs depuis 10.10.80.55, réseau d\'administration seulement.', 'Lumière, couche 1, le support, baisse à −9,8 dBm, Mehdi avec un témoin. Standard, couche 3, données, latence 242 ms, réguler la sortie. Poste, couche 7, données, 1 140 essais, isoler sans éteindre.', 'Ordre : poste, lumière, adresses, standard, routeurs, SSH. <b>Rejouer la demi-heure</b>.', `Terminal sw-cf01 :<br><code>${S8.replace(/\n/g, '</code><br><code>')}</code>`, `Terminal rt-cf :<br><code>${R8.replace(/\n/g, '</code><br><code>')}</code>`],
  solve: L => { cel.SIG.forEach(s => { L.cel.q[s.id] = { c: CEL[s.id][0], p: CEL[s.id][1], k: s.k[0], x: s.a }; }); L.cel.ordre = ['poste', 'fibre', 'mac', 'voix', 'ra', 'ssh']; cel.play(L); X.script(L, SW, S8); X.script(L, RT, R8); } },
];
})(typeof window !== 'undefined' ? window : globalThis);

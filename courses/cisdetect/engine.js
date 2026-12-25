/* Uptime — « Surveiller, détecter, bloquer » : interpréteur des machines guet-01, waf-rec01 et pot01, puis adaptateur G.ENGINE.
   Analyse des lignes reprise du cours « cistest », avec un vrai petit awk, zeek-cut, nft, suricata, apache2ctl et OpenCanary.
   Rien ne sort du simulateur. Une commande réelle non simulée le dit clairement. */
(function (G) {
'use strict';
const X = G.CGUET, H = '/home/admin', RW = Object.prototype.hasOwnProperty;
const has = (o, k) => !!o && RW.call(o, k), pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);

// ================================================================== 1. machines et fichiers
const HOTES = { 'guet-01': { ip: '10.10.20.61' }, 'waf-rec01': { ip: '10.10.20.86' }, pot01: { ip: '10.10.60.90' }, 'srv-docs': { ip: '10.10.20.25' }, 'srv-log01': { ip: '10.10.20.44' }, mon01: { ip: '10.10.20.45' }, 'srv-dns01': { ip: '10.10.20.53' }, 'srv-sauve': { ip: '10.10.20.60' }, 'srv-app01': { ip: '10.10.20.40' }, 'srv-affich': { ip: '10.10.30.10' }, 'SRV-AD01': { ip: '10.10.20.10' }, 'rec-boutique': { ip: '10.10.20.86' } };
const parIp = a => { const n = String(a).replace(/\.aurora\.local$/, ''); return HOTES[n] ? n : Object.keys(HOTES).find(k => HOTES[k].ip === n) || null; };
const MACHINES = '10.10.10.21  PC-ACCUEIL\n10.10.10.22  PC-COM01\n10.10.10.34  PC-COMPTA02\n10.10.10.41  PC-RH02\n10.10.10.52  PC-COMM03\n10.10.20.25  srv-docs\n10.10.20.40  srv-app01\n10.10.20.45  mon01 (supervision)\n10.10.20.53  srv-dns01 (résolveur)\n10.10.20.60  srv-sauve\n10.10.30.31  PC-BIL-04\n10.10.30.61  AFF-TRIB-1 (écran)\n10.10.30.62  AFF-TRIB-2 (écran)\n10.10.30.63  AFF-TRIB-3 (écran)\n10.10.30.64  AFF-TRIB-4 (écran)\n10.10.30.70  AFF-HALL (écran)\n';
const NFTM = '# man nft, l\'essentiel pour ce cours\n#   sudo nft -c -f fichier       vérifie sans rien charger\n#   ip saddr 10.10.10.0/24  ip daddr { 192.0.2.1, 192.0.2.2 }  tcp dport 443  accept\n#   log prefix "sortie refusee " drop        la règle lue la première gagne\n';
const SORTIE0 = '# Sorties vers Internet. Brouillon du 2 mars : tout passe.\ntable inet sortie {\n\tchain sortie {\n\t\ttype filter hook forward priority filter; policy accept;\n\t\tct state established,related accept\n\t}\n}\n';
const BLOC0 = '# Écrans du stade, soir de match. Brouillon.\ntable inet stade {\n\tchain transit {\n\t\ttype filter hook forward priority filter; policy accept;\n\t\tct state established,related accept\n\t}\n}\n';
const T2 = `Lundi 19 avril 2027 : une journée de trafic, vue derrière fw01, côté dedans.
Journaux de la sonde : /srv/zeek/2027-04-19 (conn.log, dns.log, ssl.log)

Quatre machines font quelque chose qu'elles ne devraient pas. Trouve-les :
  balise   un appel régulier, vers une destination que personne n'a commandée
  tunnel   des données cachées dans des questions DNS
  volume   un envoi massif, vers un lieu inconnu
  detour   une machine qui interroge un DNS du dehors, sans passer par srv-dns01
Deux autres leur ressemblent, et sont en règle. Innocente-les aussi : « normal ».

Pour chacune, garde la preuve dans un fichier, puis :
  guet note balise <machine> <destination> --preuve preuves/balise.txt
La preuve contient l'adresse ET la destination, en 80 lignes au plus.
(tunnel : la destination est le domaine, comme exemple.example)

Ensuite, écris la politique de sortie dans sortie.nft :
  - par défaut, rien ne sort ; tout refus est consigné (log) ;
  - ce que liste mission/contrats.txt continue de marcher.
Vérifie avec sudo nft -c -f sortie.nft, puis guet rejouer sortie.nft
`;
const C2T = `Sorties connues et voulues (Marion Chevalier, 16 avril 2027)
  srv-dns01     vers 192.0.2.53, port 53, udp et tcp        résolution des noms
  mon01         vers 198.51.100.20, port 443                supervision, contrat Ondalis, toutes les 10 minutes
  srv-sauve     vers 198.51.100.9, port 443                 sauvegarde de nuit, contrat Ondalis, 40 Go environ
  les écrans    vers 192.0.2.44, port 443                   mises à jour (réseau 10.10.30.0/24)
  les postes    vers le web, port 443                       réseau 10.10.10.0/24
Stockage en ligne personnel (203.0.113.77, stockage-libre.example) : interdit par la charte.
Les autres serveurs ne sortent pas.
`;
const T4 = `Lundi 10 mai 2027 : pare-feu applicatif de la boutique, serveur de recette waf-rec01.
Il est en observation (DetectionOnly) depuis trois mois. Il voit tout, il n'arrête rien.
Les abonnements ouvrent le 17 mai : il doit bloquer d'ici là, sans gêner un seul client.

  /var/log/apache2/error.log                  ce qu'il aurait bloqué
  /etc/modsecurity/modsecurity.conf           SecRuleEngine : On, Off ou DetectionOnly
  /etc/modsecurity/crs/                       crs-setup.conf (seuil), et deux fichiers d'exceptions
  bash essais/rejouer.sh                      6 requêtes normales, 7 attaques

Après chaque changement : sudo apache2ctl configtest, puis sudo systemctl reload apache2

Trois règles d'Aurora :
  1. Une exception vise UNE règle, UN champ, et si possible UNE page. Le seuil reste à 5.
  2. Le dépôt de photo (/abonnement/photo) n'accepte que jpg, jpeg et png : une liste de ce qui est permis.
  3. Un mot de passe ne s'écrit pas dans un journal, même celui du pare-feu.
`;
const T6 = `Lundi 31 mai 2027 : du renseignement à la chasse.
  renseignement/flux.csv       50 indicateurs, de deux sources
  renseignement/cercle.txt     le récit d'un club piégé (TLP:AMBER)
  renseignement/chez-nous.txt  ce qui nous appartient, ou que nous employons
  /srv/zeek/2027-05-24/        une semaine de trafic (http.log, dns.log, conn.log)

1. Trie le flux. Garde : confiance d'au moins 70, pas encore expiré le 31 mai 2027, et rien
   de ce que liste chez-nous.txt. Écris les indicateurs gardés, un par ligne, dans retenus.txt.
2. Cherche-les dans les journaux.
3. Cherche ensuite la MANIÈRE de faire, que l'attaquant change moins vite que ses adresses.
   Une machine touchée : guet note hote <machine> <site joint> --preuve preuves/h1.txt
4. Écris une règle Suricata dans regles/aurora.rules : elle sonne sur les 4 requêtes de
   captures/attaque.pcap, sur aucune de captures/normal.pcap.
5. Rends au cercle ce que tu as trouvé : partage.txt. Première ligne : TLP:AMBER.
   Les sites et la manière, oui. Nos adresses et nos noms de machines, non.
`;
const CERCLE = `TLP:AMBER
Cercle de partage des clubs. Bérénice Cazal, 28 mai 2027.

Un club membre a trouvé un programme sur trois postes. Ce que nous savons :
- il se fait passer pour un outil de synchronisation bureautique ;
- il envoie une requête POST en clair, toujours vers un chemin qui commence par /sync/v2/etat ;
- son User-Agent est « OfficeSync/2.1 » ;
- le site change à chaque victime : billet-promo.example chez eux.

Nous cherchons les autres sites. Merci de nous dire ce que vous trouvez.
`;
const NOUS = `198.51.100.9        sauvegarde chez Ondalis (contrat)
198.51.100.20       supervision chez Ondalis (contrat)
cdn-photo.example   photos de notre propre site, hébergement partagé par 9 000 clients
bureautique.example notre outil bureautique, OfficeSync/3.0, sous contrat
`;
const T7 = `Vendredi 4 juin 2027 : le leurre de Bruno.
pot01 a été posé en novembre par un stagiaire. Personne ne l'a relu depuis.

  /etc/opencanaryd/opencanary.conf      les services qu'il imite
  /opt/leurre/page/index.html           sa page web
  /srv/leurre/acces-admin.txt           le fichier-appât, copié sur srv-docs
  /etc/leurre/comptes-pieges.txt        comptes qui sonnent dans le SIEM au premier essai
  /etc/leurre/annuaire.txt              les vrais comptes du club
  /etc/nftables.conf                    son pare-feu
  /usr/share/doc/leurre/                un exemple d'envoi des journaux

Marion a posé cinq conditions pour le garder :
  1. L'appât ne contient aucun vrai secret. Son compte n'existe nulle part ailleurs, et sonne.
  2. pot01 ne peut joindre personne, sauf srv-log01 pour ses journaux (10.10.20.44, tcp 6514).
     Un leurre tombé ne doit pas devenir un tremplin.
  3. Le vrai SSH d'administration (port 2222) n'accepte que guet-01 (10.10.20.61).
  4. La page ne propose rien, n'invite à rien : elle dit que l'accès est réservé.
  5. Il ressemble à ses voisins, ignore la ronde de mon01, et prévient srv-log01.

Depuis guet-01 : guet visite   rejoue une ronde, un intrus, et ce qu'il tente ensuite.
`;
const T8 = `Samedi 12 juin 2027, 19 h. Ce qui se fait au terminal :

1. Prouve l'appel régulier de l'écran signalé (/srv/zeek/2027-06-12/conn.log) :
     guet note balise <machine> <destination> --preuve preuves/balise.txt
2. Alerte du cercle : quelles machines ont demandé le domaine billet-gala.example ?
   Leurs adresses, une par ligne, dans touches.txt. Attention au vrai domaine du club : billetterie-gala.example.
3. Écris blocage.nft : les écrans ne joignent plus Internet, mais gardent leurs consignes
   (srv-affich, 10.10.30.10, port 8443), et les portiques leur contrôleur (10.10.30.20, port 443).
   Tout refus est consigné. Vérifie avec sudo nft -c -f blocage.nft, puis guet rejouer blocage.nft
Le reste se décide dans Le Guet.
`;
const CONF0 = { 'device.node_id': 'pot01-leurre', 'ip.ignorelist': [], 'ftp.enabled': true, 'ftp.port': 21, 'http.enabled': true, 'http.port': 80, 'http.skindir': '/opt/leurre/page', 'ssh.enabled': true, 'ssh.port': 22, 'ssh.version': 'SSH-2.0-OpenSSH_5.1p1 Debian-4', 'telnet.enabled': false, logger: { class: 'PyLogger', kwargs: { handlers: { file: { class: 'logging.FileHandler', filename: '/var/log/opencanary.log' } } } } };
const NFT7 = '#!/usr/sbin/nft -f\nflush ruleset\n\ntable inet leurre {\n\tchain entree {\n\t\ttype filter hook input priority filter; policy accept;\n\t}\n\tchain sortie {\n\t\ttype filter hook output priority filter; policy accept;\n\t}\n}\n';
const RSY = '# Envoi du journal du leurre, chiffré, vers srv-log01. À copier dans /etc/rsyslog.d/\nmodule(load="imfile")\ninput(type="imfile" File="/var/log/opencanary.log" Tag="opencanary:")\nif $syslogtag == "opencanary:" then action(type="omfwd" target="10.10.20.44" port="6514" protocol="tcp" StreamDriver="gtls" StreamDriverMode="1" StreamDriverAuthMode="x509/name" StreamDriverPermittedPeers="srv-log01.aurora.local")\n';
const MODC = '# Moteur ModSecurity 2.9\nSecRuleEngine DetectionOnly\nSecRequestBodyAccess On\nSecResponseBodyAccess Off\nSecAuditEngine RelevantOnly\nSecAuditLogParts ABIJDEFHZ\nSecAuditLog /var/log/apache2/modsec_audit.log\n';
const SETUP = '# OWASP CRS 3.3.7, réglages\nSecAction "id:900000,phase:1,nolog,pass,t:none,setvar:tx.paranoia_level=1"\nSecAction "id:900110,phase:1,nolog,pass,t:none,setvar:tx.inbound_anomaly_score_threshold=5,setvar:tx.outbound_anomaly_score_threshold=4"\n';
const AV = '# Exceptions lues AVANT les règles génériques : elles changent une règle pour une page.\n# Modèle :\n# SecRule REQUEST_URI "@beginsWith /exemple" "id:1000,phase:1,pass,nolog,ctl:ruleRemoveTargetById=999999;ARGS:champ"\n';
const AP = '# Exceptions lues APRÈS les règles génériques : elles changent une règle partout.\n# Modèle :\n# SecRuleUpdateTargetById 999999 "!ARGS:champ"\n';
const M4 = { conf: '/etc/modsecurity/modsecurity.conf', setup: '/etc/modsecurity/crs/crs-setup.conf', av: '/etc/modsecurity/crs/REQUEST-900-EXCLUSION-RULES-BEFORE-CRS.conf', ap: '/etc/modsecurity/crs/RESPONSE-999-EXCLUSION-RULES-AFTER-CRS.conf' };
X.M4 = M4; X.CONF0 = CONF0;
const lt = t => { const d = new Date(t), i = X.iso(t); return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${i.slice(8, 10)} ${i.slice(11)}.000000 ${i.slice(0, 4)}`; };
const ligneMod = (t, ip, q, a, j) => `[${lt(t)}] [:error] [pid 2211:tid 1402] [client ${ip}:0] ModSecurity: Warning. ${a.own ? 'Match of' : 'Pattern match'} at ${a.cible}. [id "${a.id}"] [msg "${a.msg}"] [data "Matched Data: found within ${a.cible}: ${String(a.val).slice(0, 70)}"] [severity "${a.sev}"]${a.own ? '' : ' [ver "OWASP_CRS/3.3.7"]'} [uri "${q.uri}"]`;
const errLog = L => { // trois mois d'observation, échantillon
  const o = [], M0 = X.modLire(MODC, SETUP, AV, AP); let k = 0; const add = (q, n, ip) => { const j = X.modJuge(M0, q); for (let i = 0; i < n; i++, k++) { const t = X.T(2027, 5, 1 + k % 9, 8 + k * 7 % 12, k * 13 % 60, k * 29 % 60); j.al.forEach(a => o.push([t, ligneMod(t, ip || '203.0.113.' + (20 + k % 60), q, a, j)])); if (j.sc >= 5) o.push([t + 1, `[${lt(t)}] [:error] [pid 2211:tid 1402] [client ${ip || '203.0.113.' + (20 + k % 60)}:0] ModSecurity: Warning. Operator GE matched 5 at TX:anomaly_score. [id "949110"] [msg "Inbound Anomaly Score Exceeded (Total Score: ${j.sc})"] [severity "CRITICAL"] [uri "${q.uri}"]`]); } };
  add(X.REQ4.legit[0], 14); add(X.REQ4.legit[1], 9, '10.10.10.22'); add(X.REQ4.legit[5], 20, '10.10.20.45'); add(X.REQ4.attaque[0], 3, '198.51.100.23'); add(X.REQ4.attaque[4], 2, '198.51.100.23'); return o.sort((a, b) => a[0] - b[0]).map(z => z[1]).join('\n') + '\n';
};
const audit = (M, pw = 'Derby-2027-essai') => `--a1f3c2d0-A--\n[10/May/2027:09:12:44 +0200] kQ7 203.0.113.41 51222 10.10.20.86 443\n--a1f3c2d0-B--\nPOST /connexion HTTP/1.1\nHost: rec-boutique.aurora.local\n--a1f3c2d0-I--\ncompte=elsa.test&motdepasse=${M && M.san.includes('motdepasse') ? '*'.repeat(pw.length) : pw}\n--a1f3c2d0-H--\nEngine-Mode: "${M ? M.eng === 'On' ? 'ENABLED' : 'DETECTION_ONLY' : 'DETECTION_ONLY'}"\n--a1f3c2d0-Z--\n`;
const base = (L, h) => {
  const o = { '/etc/hostname': h + '\n', '/etc/hosts': '127.0.0.1 localhost\n' + Object.entries(HOTES).map(([k, v]) => `${v.ip} ${k} ${k}.aurora.local`).join('\n') + '\n', '/etc/passwd': 'root:x:0:0:root:/root:/bin/bash\nadmin:x:1000:1000:Administrateur:/home/admin:/bin/bash\n' };
  const Z = (d, z) => Object.entries(z).forEach(([k, v]) => { o[`/srv/zeek/${d}/${k}`] = v; });
  if (h === 'guet-01') {
    o[H + '/mission/machines.txt'] = MACHINES; o['/usr/share/doc/nft/memo.txt'] = NFTM;
    if (L.n === 2) { Z('2027-04-19', X.zeek2()); o[H + '/mission/consignes.md'] = T2; o[H + '/mission/contrats.txt'] = C2T; o[H + '/sortie.nft'] = SORTIE0; }
    if (L.n === 6) { Z('2027-05-24', X.zeek6()); o[H + '/mission/consignes.md'] = T6; o[H + '/renseignement/flux.csv'] = X.FLUXTI(); o[H + '/renseignement/cercle.txt'] = CERCLE; o[H + '/renseignement/chez-nous.txt'] = NOUS; o[H + '/regles/aurora.rules'] = '# Règles locales : sid à partir de 1000001\n# alert http $HOME_NET any -> $EXTERNAL_NET any (msg:"AURORA exemple"; flow:established,to_server; http.host; content:"exemple.example"; sid:1000000; rev:1;)\n'; o[H + '/captures/attaque.pcap'] = 'ÔÃ²¡ (données binaires)\n'; o[H + '/captures/normal.pcap'] = 'ÔÃ²¡ (données binaires)\n'; o['/etc/suricata/suricata.yaml'] = '%YAML 1.1\n---\nvars:\n  address-groups:\n    HOME_NET: "[10.10.0.0/16]"\n    EXTERNAL_NET: "!$HOME_NET"\ndefault-rule-path: /var/lib/suricata/rules\n'; }
    if (L.n === 7) { o[H + '/mission/consignes.md'] = T7; o['/srv/siem/leurre.log'] = L.pot ? L.pot.siem.map(z => z + '\n').join('') : ''; }
    if (L.n === 8) { Z('2027-06-12', X.zeek8()); o[H + '/mission/consignes.md'] = T8; o[H + '/blocage.nft'] = BLOC0; }
  }
  if (h === 'waf-rec01') { o[H + '/mission/consignes.md'] = T4; o[M4.conf] = MODC; o[M4.setup] = SETUP; o[M4.av] = AV; o[M4.ap] = AP; const M = L.waf && L.waf.m; o['/var/log/apache2/error.log'] = errLog(L) + ((L.waf || {}).log || []).join(''); o['/var/log/apache2/modsec_audit.log'] = audit(null) + (L.waf && L.waf.aud ? audit(M) : ''); o[H + '/essais/rejouer.sh'] = '#!/bin/bash\n# Rejoue essais/legitimes.txt puis essais/attaques.txt contre rec-boutique, et compare au résultat attendu\n'; o[H + '/essais/legitimes.txt'] = X.REQ4.legit.map(q => `${q.m} ${q.uri} ${JSON.stringify(q.args)}${q.fichier ? ' fichier=' + q.fichier : ''}  # ${q.n}`).join('\n') + '\n'; o[H + '/essais/attaques.txt'] = X.REQ4.attaque.map(q => `${q.m} ${q.uri} ${JSON.stringify(q.args)}${q.fichier ? ' fichier=' + q.fichier : ''}  # ${q.n}`).join('\n') + '\n'; }
  if (h === 'pot01') { o['/etc/opencanaryd/opencanary.conf'] = JSON.stringify(CONF0, null, 4) + '\n'; o['/opt/leurre/page/index.html'] = '<!doctype html>\n<title>Aurora - sauvegarde des clients</title>\n<h1>Base clients 2026, en libre acces</h1>\n<p>Telechargez tout, servez-vous !</p>\n'; o['/srv/leurre/acces-admin.txt'] = '# Acces de secours, ne pas diffuser\nserveur : srv-docs\ncompte : svc-sauve\nmot de passe : Tribune-Nord-88\n'; o['/etc/leurre/comptes-pieges.txt'] = '# Un compte par ligne. Le SIEM sonne au premier essai, réussi ou non.\n'; o['/etc/leurre/annuaire.txt'] = 'karim.haddad\nquentin.lemaire\nadm-ql01\nsofiane.benali\nadm-sb01\nhugo.bernard\nsvc-sauve\nsvc-mon\nsvc-affich\nadministrateur\n'; o['/etc/nftables.conf'] = NFT7; o['/usr/share/doc/leurre/30-leurre.conf'] = RSY; o['/usr/share/doc/leurre/nftables.exemple'] = '# Entrée fermée par défaut : on ouvre les ports du leurre, et l\'administration pour une seule machine\n# chain entree { type filter hook input priority filter; policy drop; … tcp dport { 21, 22, 80 } accept … }\n' + NFTM; o['/etc/rsyslog.conf'] = '# Autorité qui a signé le certificat de srv-log01\nglobal(DefaultNetstreamDriverCAFile="/etc/ssl/certs/aurora-ca.pem")\ninclude(file="/etc/rsyslog.d/*.conf" mode="optional")\n'; o['/var/log/opencanary.log'] = (L.pot ? L.pot.loc : []).map(z => z + '\n').join(''); }
  if (h === 'srv-docs') o['/srv/partage/acces-admin.txt'] = '# copie du fichier-appât de pot01\n';
  return o;
};
const tree = (L, h) => { const o = base(L, h), f = L.fs[h] || {}; for (const k in f) { if (f[k] == null) delete o[k]; else o[k] = f[k]; } return o; };
X.fichier = (L, h, p) => { const t = tree(L, h); return has(t, p) ? t[p] : null; };
const norm = (cwd, p) => { if (p === '~' || p.startsWith('~/')) p = H + p.slice(1); if (!p.startsWith('/')) p = cwd + '/' + p; const o = []; p.split('/').forEach(x => { if (x === '..') o.pop(); else if (x && x !== '.') o.push(x); }); return '/' + o.join('/'); };
const isDir = (T, p) => p === '/' || p === H || p === '/tmp' || p === '/etc/rsyslog.d' || Object.keys(T).some(k => k.startsWith(p + '/')) || p === H + '/preuves';
const fermé = (c, p) => !c.root && /^\/(root|etc\/shadow)(\/|$)|modsec_audit\.log$/.test(p);
const lire = (c, p) => { const q = norm(c.cwd, p), T = tree(c.L, c.h); if (fermé(c, q)) throw { m: `${p}: Permission denied` }; if (has(T, q)) return T[q]; throw { m: isDir(T, q) ? `${p}: Is a directory` : `${p}: No such file or directory` }; };
const LIBRE = /^\/(home\/admin|tmp|etc\/modsecurity|etc\/opencanaryd|etc\/leurre|etc\/rsyslog\.d|opt\/leurre|srv\/leurre)\/|^\/etc\/nftables\.conf$/; // le groupe guet écrit la configuration ; recharger demande sudo
const ecrire = (c, p, v, add) => {
  const q = norm(c.cwd, p); if (q === '/dev/null') return; const T = tree(c.L, c.h);
  if (isDir(T, q)) throw { m: `${p}: Is a directory` }; if (q.startsWith('/srv/zeek') || q.startsWith('/srv/siem')) throw { m: `${p}: Read-only file system` };
  if (!isDir(T, q.slice(0, q.lastIndexOf('/')) || '/')) throw { m: `${p}: No such file or directory` };
  if (!LIBRE.test(q) && !c.root) throw { m: `${p}: Permission denied` };
  if (v.length > 120000) throw { m: `${p}: No space left on device` };
  (c.L.fs[c.h] ||= {})[q] = add ? (T[q] || '') + v : v; if (!LIBRE.test(q)) c.L.modifs.push(c.h + ':' + q); if (c.L.modifs.length > 60) c.L.modifs.shift();
};

// ================================================================== 2. analyse d'une ligne
function decoupe(line) { // mots et opérateurs ; chaque mot est une liste de morceaux [texte, protégé ?]
  const out = []; let w = null, i = 0; const put = (t, q) => { (w ||= []).push([t, q]); }, end = () => { if (w) out.push({ w }); w = null; };
  const sub = j => { let d = 1, k = j, q = ''; for (; k < line.length; k++) { const ch = line[k]; if (q) { if (ch === q) q = ''; } else if (ch === "'" || ch === '"') q = ch; else if (ch === '(') d++; else if (ch === ')' && !--d) break; } if (d) throw { m: 'bash: unexpected EOF while looking for matching `)\'' }; return k; };
  while (i < line.length) {
    const c = line[i];
    if (/\s/.test(c)) { end(); i++; } else if (c === '#' && !w) break;
    else if (c === "'") { const j = line.indexOf("'", i + 1); if (j < 0) throw { m: "bash: unexpected EOF while looking for matching `''" }; put(line.slice(i + 1, j), 1); i = j + 1; }
    else if (c === '"') { let s = ''; i++; for (;; i++) { if (i >= line.length) throw { m: 'bash: unexpected EOF while looking for matching `"\'' }; if (line[i] === '"') break; if (line[i] === '\\' && /["\\$`]/.test(line[i + 1] || '')) { s += line[++i]; } else if (line[i] === '$' && line[i + 1] === '(') { const k = sub(i + 2); put(s, 1); s = ''; w.push([line.slice(i + 2, k), 1, 'cmd']); i = k; } else if (line[i] === '$' && /\w/.test(line[i + 1] || '')) { const m = /^\w+/.exec(line.slice(i + 1))[0]; put(s, 1); s = ''; w.push([m, 1, 'var']); i += m.length; } else s += line[i]; } put(s, 1); i++; }
    else if (c === '\\') { put(line[i + 1] || '', 1); i += 2; }
    else if (c === '$' && line[i + 1] === '(') { const k = sub(i + 2); put('', 0); w.push([line.slice(i + 2, k), 0, 'cmd']); i = k + 1; }
    else if (c === '$' && /[\w?]/.test(line[i + 1] || '')) { const m = /^(\?|\w+)/.exec(line.slice(i + 1))[0]; put('', 0); w.push([m, 0, 'var']); i += m.length + 1; }
    else { const m = /^(2>&1|2>>|2>|&>|&&|\|\||>>|>|<<|<|\||;|&)/.exec(line.slice(i)); if (m && !(m[1][0] === '2' && w)) { end(); out.push({ op: m[1] }); i += m[1].length; } else { put(c, 0); i++; } }
  }
  end(); return out;
}
const glob = (c, t) => { const abs = norm(c.cwd, t), dir = abs.slice(0, abs.lastIndexOf('/')), re = new RegExp('^' + abs.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$'), T = tree(c.L, c.h); const n = new Set(); Object.keys(T).forEach(k => { const s = k.startsWith(dir + '/') ? dir + '/' + k.slice(dir.length + 1).split('/')[0] : k; if (re.test(s) && !/\/\.[^/]*$/.test(s)) n.add(s); }); const pre = t.includes('/') ? t.slice(0, t.lastIndexOf('/') + 1) : ''; return [...n].sort().map(k => pre + k.slice(k.lastIndexOf('/') + 1)); };
function etend(c, w) { // un mot analysé -> un ou plusieurs arguments
  let s = '', prot = false, vide = true, multi = false;
  w.forEach(([t, q, k]) => { let v = t; if (k === 'var') v = t === '?' ? String(c.S.code || 0) : t === 'HOME' ? H : t === 'USER' ? 'admin' : c.S.vars[t] || ''; if (k === 'cmd') { v = lance(c, t).o.replace(/\n+$/, ''); if (!q) multi = true; } if (q) prot = true; if (v || q) vide = false; s += v; });
  if (vide) return []; if (multi && !prot) return s.split(/\s+/).filter(Boolean);
  if (!prot && /[*?]/.test(s) && !/^https?:/.test(s)) { const g = glob(c, s); if (g.length) return g; }
  return [!prot && (s === '~' || s.startsWith('~/')) ? H + s.slice(1) : s];
}

// ================================================================== 3. exécution
function lance(c, line, stdin = '') { // rend { o, e, code }
  const tk = decoupe(line); if (tk.some(t => t.op === '&')) throw { m: 'Tâches en arrière-plan : non simulées ici.' }; if (tk.some(t => t.op === '<<')) throw { m: 'Heredoc non simulé ici : utilise nano, ou echo … >> fichier.' };
  const lots = []; let cur = { op: ';', t: [] }; tk.forEach(t => { if (['&&', '||', ';'].includes(t.op)) { lots.push(cur); cur = { op: t.op, t: [] }; } else cur.t.push(t); }); lots.push(cur);
  let o = '', e = '', code = c.S.code || 0;
  lots.forEach(l => { if (!l.t.length) { if (l.op !== ';' && lots.length > 1) throw { m: `bash: syntax error near unexpected token \`${l.op}'` }; return; } if ((l.op === '&&' && code) || (l.op === '||' && !code)) return; const r = tuyau(c, l.t, stdin); o += r.o; e += r.e; code = c.S.code = r.code; });
  return { o, e, code };
}
function tuyau(c, tk, stdin) {
  const st = [[]]; tk.forEach(t => t.op === '|' ? st.push([]) : st[st.length - 1].push(t));
  let pipe = stdin, err = '', code = 0, out = '';
  st.forEach((s, n) => {
    if (!s.length) throw { m: "bash: syntax error near unexpected token `|'" };
    const args = [], red = []; for (let i = 0; i < s.length; i++) { if (s[i].op) { const op = s[i].op; if (op === '2>&1') red.push([op]); else { const f = s[++i]; if (!f || !f.w) throw { m: "bash: syntax error near unexpected token `newline'" }; red.push([op, etend(c, f.w)[0] || '']); } } else args.push(...(args.length || !/^\w+=/.test(s[i].w.map(z => z[0]).join('')) ? etend(c, s[i].w) : [{ affect: s[i].w }])); }
    let r = { o: '', e: '', code: 0 };
    try {
      const inn = red.find(z => z[0] === '<'); if (inn) pipe = lire(c, inn[1]);
      red.forEach(([op, f]) => { if (['>', '2>', '&>'].includes(op)) ecrire(c, f, ''); });
      if (args[0] && args[0].affect) { const w = args[0].affect.map(z => z.slice()), k = /^(\w+)=/.exec(w.map(z => z[0]).join(''))[1]; let cut = k.length + 1; while (cut && w.length) { const n2 = Math.min(cut, w[0][0].length); w[0][0] = w[0][0].slice(n2); cut -= n2; if (!w[0][0] && cut) w.shift(); } c.S.vars[k] = etend(c, w).join(' '); } else if (args.length) r = commande(c, args, pipe, n > 0 || !!inn);
    } catch (x) { if (!x || !x.m) throw x; r = { o: '', e: (/^(bash|\w+):? /.test(x.m) && !/^\S+: (No such|Perm|Is a|Read-only)/.test(x.m) ? '' : 'bash: ') + x.m + '\n', code: 1 }; }
    if (red.some(z => z[0] === '2>&1')) { r.o += r.e; r.e = ''; }
    try { red.forEach(([op, f]) => { if (op === '>' || op === '>>') { ecrire(c, f, r.o, 1); r.o = ''; } if (op === '2>' || op === '2>>') { ecrire(c, f, r.e, 1); r.e = ''; } if (op === '&>') { ecrire(c, f, r.o + r.e, 1); r.o = r.e = ''; } }); } catch (x) { if (!x || !x.m) throw x; r.e += 'bash: ' + x.m + '\n'; r.code = 1; }
    pipe = r.o; err += r.e; code = r.code; out = r.o;
  });
  return { o: out, e: err, code };
}
const RIEN = 'vim vi emacs apt apt-get dpkg docker kubectl tmux screen ip ifconfig ping traceroute tcpdump tshark wireshark zeek scp rsync mount umount kill ps top htop find xargs perl ruby node python python3 npm make gcc telnet ftp crontab useradd usermod passwd chmod chown ln tar gzip zcat wget host nslookup dig nmap iptables ufw nginx mysql psql visudo tr rev paste watch time env export source journalctl ss a2enmod suricata-update'.split(' ');
const OFF = /^(hydra|medusa|sqlmap|msfconsole|msfvenom|nikto|gobuster|ffuf|dirb|john|hashcat|mimikatz|responder|crackmapexec|netexec|aircrack-ng|wfuzz|beef|setoolkit|bettercap|ettercap)$/;
function commande(c, a, inp, piped) {
  const [n, ...r] = a;
  if (n === 'sudo') { if (!r.length || r[0] === '-l') return { o: 'User admin may run the following commands on ' + c.h + ':\n    (ALL) NOPASSWD: ALL\n', e: '', code: 0 }; if (r[0] === '-i' || r[0] === 'su') return { o: '', e: 'Un shell root permanent n\'est pas simulé : préfixe chaque commande par sudo.\n', code: 1 }; return commande({ ...c, root: true }, r, inp, piped); }
  if (has(C, n)) { try { const x = C[n](c, r, inp, piped) || {}; return { o: x.o || '', e: x.e || '', code: x.code || 0 }; } catch (x) { if (!x || !x.m) throw x; return { o: x.o || '', e: `${n}: ${x.m}\n`, code: x.code || 1 }; } }
  if (OFF.test(n)) return { o: '', e: `${n} : outil offensif, absent d\'ici. Ce poste sert à surveiller.\n`, code: 127 };
  if (['for', 'while', 'if', 'function'].includes(n)) return { o: '', e: 'Boucles et conditions du shell : non simulées ici. Lance les commandes une par une, ou sers-toi des motifs *.\n', code: 2 };
  if (RIEN.includes(n)) return { o: '', e: `${n} existe bien, mais n'est pas simulée dans ce cours. Tape help pour la liste.\n`, code: 127 };
  return { o: '', e: `bash: ${n}: command not found\n`, code: 127 };
}
const opts = (a, val = '') => { const f = {}, p = []; for (let i = 0; i < a.length; i++) { const t = a[i]; if (t === '--') { p.push(...a.slice(i + 1)); break; } if (/^--\w/.test(t)) { const m = /^--([\w-]+)(?:=(.*))?$/.exec(t); f[m[1]] = m[2] !== undefined ? m[2] : true; } else if (/^-[A-Za-z]/.test(t)) { for (let j = 1; j < t.length; j++) { if (val.includes(t[j])) { f[t[j]] = t.slice(j + 1) || a[++i]; break; } f[t[j]] = true; } } else p.push(t); } return { f, p }; };
const entree = (c, files, inp, piped, nom) => { if (!files.length) { if (!piped) throw { m: 'aucun fichier : dans un vrai terminal, la commande attendrait ta saisie (Ctrl+C pour sortir)' }; return [['-', inp]]; } const o = []; o.err = ''; files.forEach(p => { try { o.push([p, p === '-' ? inp : lire(c, p)]); } catch (x) { if (!x.m) throw x; o.err += `${nom}: ${x.m}\n`; } }); return o; };
const lignes = t => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; };
const tout = l => l.length ? l.join('\n') + '\n' : '';
const regex = (p, ext, i) => { try { let s = p.replace(/\[\[:digit:\]\]/g, '\\d').replace(/\[\[:space:\]\]/g, '\\s'); if (!ext) s = s.replace(/\\([+?|(){}])|([+?|(){}])/g, (m, e, q) => e ? e : '\\' + q); return new RegExp(s, i ? 'i' : ''); } catch (e) { throw { m: 'Invalid regular expression' }; } };

// awk : une vraie grammaire réduite (motifs, blocs, tableaux, boucles « in », printf), suffisante pour compter, additionner, mesurer des écarts
function awkLit(src) {
  const T = []; let i = 0; const bad = t => { throw { m: `line 1: syntax error at or near ${t || 'end of file'}`, code: 2 }; };
  while (i < src.length) { const s = src.slice(i), p = T[T.length - 1]; let m; if ((m = /^[ \t]+/.exec(s))) { i += m[0].length; continue; } if ((m = /^#.*/.exec(s))) { i += m[0].length; continue; }
    if ((m = /^"((?:\\.|[^"\\])*)"/.exec(s))) T.push(['s', m[1].replace(/\\t/g, '\t').replace(/\\n/g, '\n').replace(/\\(.)/g, '$1')]); else if (s[0] === '/' && (!p || (p[0] === 'o' && !/^[)\]]$/.test(p[1])) || p[1] === '\n') && (m = /^\/((?:\\.|[^/\\])*)\//.exec(s))) T.push(['r', m[1]]); else if ((m = /^\d+(\.\d+)?/.exec(s))) T.push(['n', +m[0]]); else if ((m = /^[A-Za-z_]\w*/.exec(s))) T.push(['i', m[0]]); else if ((m = /^(\+\+|--|\+=|-=|\*=|\/=|==|!=|<=|>=|&&|\|\||!~|[-+*/%<>=!~$(){}\[\],;?:\n])/.exec(s))) T.push(['o', m[1]]); else bad(s[0]); i += m[0].length; }
  let k = 0; const pk = () => T[k] || ['e', ''], est = v => pk()[0] === 'o' && pk()[1] === v, si = v => est(v) && (k++, true), veut = v => { if (!si(v)) bad(pk()[1]); }, mot = v => pk()[0] === 'i' && pk()[1] === v, saut = () => { while (est(';') || est('\n')) k++; };
  const prim = () => { const t = pk(); k++; if (t[0] === 'n' || t[0] === 's') return ['k', t[1]]; if (t[0] === 'r') return ['rx', t[1]]; if (t[0] === 'o') { if (t[1] === '$') return ['f', prim()]; if (t[1] === '(') { const e = expr(); veut(')'); return ['g', e]; } if (t[1] === '-') return ['u-', prim()]; if (t[1] === '!') return ['u!', prim()]; if (t[1] === '++' || t[1] === '--') { const v = prim(); return ['pre', t[1], v]; } } if (t[0] === 'i') { if (['length', 'substr', 'int', 'tolower', 'toupper', 'index', 'strftime', 'split'].includes(t[1])) { const a = []; if (si('(')) { if (!est(')')) do a.push(expr()); while (si(',')); veut(')'); } return ['c', t[1], a]; } if (si('[')) { const e = expr(); veut(']'); return ['a', t[1], e]; } return ['v', t[1]]; } bad(t[1]); };
  const post = () => { const p = prim(); if (['v', 'a', 'f'].includes(p[0]) && (est('++') || est('--'))) return ['post', T[k++][1], p]; return p; };
  const bin = (sub, ops) => () => { let l = sub(); while (pk()[0] === 'o' && ops.includes(pk()[1])) { const o = T[k++][1]; l = ['b', o, l, sub()]; } return l; };
  const mul = bin(post, ['*', '/', '%']), add = bin(mul, ['+', '-']);
  const cat = () => { let l = add(); while (['s', 'n', 'i'].includes(pk()[0]) && !mot('in') || est('$') || est('(')) l = ['.', l, add()]; return l; };
  let gt = true; const cmp = () => { let l = cat(); while (pk()[0] === 'o' && (['==', '!=', '<', '<=', '>='].includes(pk()[1]) || (gt && est('>')))) { const o = T[k++][1]; l = ['b', o, l, cat()]; } while (est('~') || est('!~')) { const o = T[k++][1]; l = ['~', o, l, cat()]; } if (mot('in')) { k++; const n = T[k++][1]; l = ['in', l, n]; } return l; };
  const et = bin(cmp, ['&&']), ou = bin(et, ['||']); const expr = () => { const l = ou(); if (si('?')) { const a = expr(); veut(':'); return ['?', l, a, expr()]; } if (['v', 'a', 'f'].includes(l[0]) && pk()[0] === 'o' && ['=', '+=', '-=', '*=', '/='].includes(pk()[1])) { const o = T[k++][1]; return ['=', o, l, expr()]; } return l; };
  const bloc = () => { veut('{'); const s = []; saut(); while (!est('}')) { if (k >= T.length) bad(''); s.push(inst()); if (!est('}') && !est(';') && !est('\n') && T[k - 1][1] !== '}') bad(pk()[1]); saut(); } k++; return ['bl', s]; };
  const inst = () => { if (est('{')) return bloc(); if (mot('print') || mot('printf')) { const n = T[k++][1], a = [], par = est('(') && n === 'printf'; if (par) k++; gt = false; if (!est(';') && !est('}') && !est('\n') && k < T.length) do a.push(expr()); while (si(',')); gt = true; if (par) veut(')'); if (est('>')) bad('> (redirection d\'awk : non simulée, mets > après la commande)'); return [n, a]; } if (mot('if')) { k++; veut('('); const c = expr(); veut(')'); saut(); const a = inst(), z = k; saut(); if (mot('else')) { k++; saut(); return ['if', c, a, inst()]; } k = z; return ['if', c, a]; } if (mot('for')) { k++; veut('('); const v = T[k++][1]; if (!mot('in')) bad('for (seule la forme « k in tableau » est simulée)'); k++; const n = T[k++][1]; veut(')'); saut(); return ['for', v, n, inst()]; } if (mot('next')) { k++; return ['next']; } if (mot('delete')) { k++; const n = T[k++][1]; if (si('[')) { const e = expr(); veut(']'); return ['del', n, e]; } return ['del', n]; } return ['x', expr()]; };
  const P = []; saut(); while (k < T.length) { let c = null; if (mot('BEGIN') || mot('END')) c = T[k++][1]; else if (!est('{')) c = expr(); P.push([c, est('{') ? bloc() : null]); saut(); } return P;
}
function awkVa(src, vars, sep, txt, nom) {
  const P = awkLit(src), V = Object.assign({ NR: 0, NF: 0, FS: sep || ' ', OFS: ' ', FILENAME: nom || '' }, vars), A = {}; let F = [], S0 = '', o = '', pas = 0; const num = v => typeof v === 'number' ? v : parseFloat(v) || 0, st = v => typeof v === 'number' ? Number.isInteger(v) ? String(v) : String(+v.toPrecision(6)) : v === undefined ? '' : String(v), nb = v => typeof v === 'number' || v === undefined || /^\s*[-+]?\d+(\.\d+)?\s*$/.test(v), re = v => regex(v, 1);
  const vrai = e => { if (e[0] === 'rx') return re(e[1]).test(S0); const v = ev(e); return typeof v === 'number' ? v !== 0 : v !== undefined && v !== '' && !(nb(v) && +v === 0); };
  const refait = () => { S0 = F.join(V.OFS); V.NF = F.length; }, pose = (l, v) => { if (l[0] === 'v') V[l[1]] = v; else if (l[0] === 'a') (A[l[1]] ||= new Map()).set(st(ev(l[2])), v); else { const n = num(ev(l[1])); if (n) { while (F.length < n) F.push(''); F[n - 1] = st(v); refait(); } else coupe(st(v)); } return v; };
  const fmt = a => { let i = 1; return st(a[0]).replace(/%(-?)(0?)(\d*)(?:\.(\d+))?([sdfc%])/g, (z, g, zr, w, p, t) => { if (t === '%') return '%'; let v = a[i++]; v = t === 'd' ? String(Math.trunc(num(v))) : t === 'f' ? num(v).toFixed(p === undefined ? 6 : +p) : st(v); return w ? g ? v.padEnd(+w) : v.padStart(+w, zr ? '0' : ' ') : v; }); };
  const ev = e => { if (++pas > 3e6) throw { m: 'programme trop long' }; switch (e[0]) {
    case 'k': return e[1]; case 'g': return ev(e[1]); case 'rx': return re(e[1]).test(S0) ? 1 : 0; case 'v': return e[1] === 'NF' ? F.length : V[e[1]]; case 'f': { const n = num(ev(e[1])); return n ? F[n - 1] : S0; } case 'a': { const m = A[e[1]] ||= new Map(), k = st(ev(e[2])); return m.get(k); }
    case 'u-': return -num(ev(e[1])); case 'u!': return vrai(e[1]) ? 0 : 1; case '.': return st(ev(e[1])) + st(ev(e[2])); case 'in': return (A[e[2]] || new Map()).has(st(ev(e[1]))) ? 1 : 0; case '?': return vrai(e[1]) ? ev(e[2]) : ev(e[3]); case '~': { const r = e[3][0] === 'rx' ? e[3][1] : st(ev(e[3])); return re(r).test(st(ev(e[2]))) === (e[1] === '~') ? 1 : 0; }
    case 'post': case 'pre': { const v = num(ev(e[2])), n = v + (e[1] === '++' ? 1 : -1); pose(e[2], n); return e[0] === 'post' ? v : n; } case '=': { const v = ev(e[3]); if (e[1] === '=') return pose(e[2], v); const a = num(ev(e[2])), b = num(v); return pose(e[2], { '+=': a + b, '-=': a - b, '*=': a * b, '/=': a / b }[e[1]]); }
    case 'c': { if (e[1] === 'split') { const s = st(ev(e[2][0])), f = e[2][2] ? st(ev(e[2][2])) : V.FS, p = s === '' ? [] : f === ' ' ? s.trim().split(/\s+/) : s.split(f); A[e[2][1][1]] = new Map(p.map((z, i) => [String(i + 1), z])); return p.length; } const a = e[2].map(ev); return { length: () => st(a.length ? a[0] : S0).length, substr: () => st(a[0]).substr(num(a[1]) - 1, a[2] === undefined ? undefined : num(a[2])), int: () => Math.trunc(num(a[0])), tolower: () => st(a[0]).toLowerCase(), toupper: () => st(a[0]).toUpperCase(), index: () => st(a[0]).indexOf(st(a[1])) + 1, strftime: () => { const i = new Date((num(a[1]) + 7200) * 1000).toISOString(); return st(a[0]).replace(/%F/g, i.slice(0, 10)).replace(/%T/g, i.slice(11, 19)).replace(/%H/g, i.slice(11, 13)).replace(/%M/g, i.slice(14, 16)).replace(/%S/g, i.slice(17, 19)).replace(/%d/g, i.slice(8, 10)).replace(/%m/g, i.slice(5, 7)).replace(/%Y/g, i.slice(0, 4)); } }[e[1]](); }
    case 'b': { const [, op, x, y] = e; if (op === '&&') return vrai(x) && vrai(y) ? 1 : 0; if (op === '||') return vrai(x) || vrai(y) ? 1 : 0; let a = ev(x), b = ev(y); if ('+-*/%'.includes(op)) { a = num(a); b = num(b); if ((op === '/' || op === '%') && !b) throw { m: 'division by zero', code: 2 }; return { '+': a + b, '-': a - b, '*': a * b, '/': a / b, '%': a % b }[op]; } if (nb(a) && nb(b)) { a = num(a); b = num(b); } else { a = st(a); b = st(b); } return ({ '==': a === b, '!=': a !== b, '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b })[op] ? 1 : 0; } } throw { m: 'expression non simulée' }; };
  const NEXT = {}, run = s => { switch (s[0]) { case 'bl': s[1].forEach(run); break; case 'print': o += (s[1].length ? s[1].map(z => st(ev(z))).join(V.OFS) : S0) + '\n'; break; case 'printf': o += fmt(s[1].map(ev)); break; case 'if': if (vrai(s[1])) run(s[2]); else if (s[3]) run(s[3]); break; case 'for': [...(A[s[2]] || new Map()).keys()].forEach(k => { V[s[1]] = k; run(s[3]); }); break; case 'del': if (s[2]) (A[s[1]] || new Map()).delete(st(ev(s[2]))); else delete A[s[1]]; break; case 'next': throw NEXT; default: ev(s[1]); } };
  const coupe = l => { S0 = l; const f = V.FS; F = l === '' ? [] : f === ' ' ? l.trim().split(/\s+/) : f.length > 1 ? l.split(new RegExp(f)) : l.split(f); V.NF = F.length; };
  P.filter(p => p[0] === 'BEGIN').forEach(p => run(p[1])); for (const l of lignes(txt)) { coupe(l); V.NR++; try { P.forEach(([c, b]) => { if (c === 'BEGIN' || c === 'END') return; if (c && !vrai(c)) return; if (b) run(b); else o += S0 + '\n'; }); } catch (e) { if (e !== NEXT) throw e; } } P.filter(p => p[0] === 'END').forEach(p => run(p[1])); return o;
}

// ================================================================== 4. commandes de texte et de fichiers
const C = {
  pwd: c => ({ o: c.cwd + '\n' }), whoami: c => ({ o: (c.root ? 'root' : 'admin') + '\n' }), hostname: (c, a) => ({ o: (a[0] === '-I' ? HOTES[c.h].ip + ' ' : c.h) + '\n' }), id: c => ({ o: c.root ? 'uid=0(root) gid=0(root) groups=0(root)\n' : 'uid=1000(admin) gid=1000(admin) groups=1000(admin),27(sudo),990(guet)\n' }), true: () => ({}), false: () => ({ code: 1 }),
  date: (c, a) => { const t = new Date(c.L.now); if (a[0] && a[0][0] === '+') { const i = X.iso(c.L.now); return { o: a[0].slice(1).replace(/%F/g, i.slice(0, 10)).replace(/%T/g, i.slice(11)).replace(/%H/g, i.slice(11, 13)).replace(/%Y/g, i.slice(0, 4)).replace(/%m/g, i.slice(5, 7)).replace(/%d/g, i.slice(8, 10)) + '\n' }; } return { o: `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][t.getUTCDay()]} ${lpad(t.getUTCDate(), 2)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getUTCMonth()]} ${X.iso(c.L.now).slice(11)} ${c.L.now >= X.T(2027, 3, 28, 3) ? 'CEST' : 'CET'} ${t.getUTCFullYear()}\n` }; },
  echo: (c, a) => { let n = false, e = false; while (/^-[ne]+$/.test(a[0] || '')) { if (a[0].includes('n')) n = true; if (a[0].includes('e')) e = true; a = a.slice(1); } let s = a.join(' '); if (e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); return { o: s + (n ? '' : '\n') }; },
  printf: (c, a) => { let f = (a[0] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); const v = a.slice(1), k = (f.match(/%[sd]/g) || []).length; if (!k) return { o: f }; let o = ''; do { o += f.replace(/%[sd]/g, () => v.shift() ?? ''); } while (v.length); return { o }; },
  cd: (c, a) => { const p = norm(c.cwd, a[0] || '~'), T = tree(c.L, c.h); if (fermé(c, p)) return { e: `bash: cd: ${a[0]}: Permission denied\n`, code: 1 }; if (!isDir(T, p)) return { e: `bash: cd: ${a[0]}: ${has(T, p) ? 'Not a directory' : 'No such file or directory'}\n`, code: 1 }; c.S.pile[c.S.pile.length - 1].cwd = c.cwd = p; return {}; },
  ls: (c, a) => {
    const { f, p } = opts(a), T = tree(c.L, c.h); let o = '', e = ''; const l = p.length ? p : ['.'];
    const une = (nom, q) => { if (!f.l) return nom; const d = isDir(T, q), s = d ? 4096 : T[q].length, m = 'May 31 08:00'; return `${d ? 'drwxr-xr-x' : LIBRE.test(q) ? '-rw-rw-r--' : '-rw-r--r--'} 1 ${/^\/home/.test(q) ? 'admin admin' : LIBRE.test(q) ? 'root  guet ' : 'root  root '} ${lpad(s, 7)} ${m} ${nom}`; };
    l.forEach((x, i) => { const q = norm(c.cwd, x); if (fermé(c, q)) { e += `ls: cannot open directory '${x}': Permission denied\n`; return; } if (has(T, q)) { o += une(x, q) + '\n'; return; } if (!isDir(T, q)) { e += `ls: cannot access '${x}': No such file or directory\n`; return; } const pre = q === '/' ? '/' : q + '/', n = new Set(); Object.keys(T).forEach(k => { if (k.startsWith(pre)) n.add(k.slice(pre.length).split('/')[0]); }); if (q === H && [2, 6, 7, 8].includes(c.L.n) && c.h === 'guet-01') n.add('preuves'); if (q === '/etc' && c.h !== 'guet-01') n.add('rsyslog.d'); const v = [...n].filter(k => f.a || k[0] !== '.').sort(); if (l.length > 1) o += (i ? '\n' : '') + x + ':\n'; if (v.length) o += f.l ? tout(v.map(k => une(k, pre + k))) : v.join(f['1'] ? '\n' : '  ') + '\n'; });
    return { o, e, code: e ? 2 : 0 };
  },
  cat: (c, a, i, p) => { const { f, p: q } = opts(a), r = entree(c, q, i, p, 'cat'); let o = r.map(z => z[1]).join(''); if (f.n) o = tout(lignes(o).map((l, k) => `${lpad(k + 1, 6)}\t${l}`)); return { o, e: r.err, code: r.err ? 1 : 0 }; },
  head: (c, a, i, p) => bouts(c, a, i, p, 'head'), tail: (c, a, i, p) => bouts(c, a, i, p, 'tail'),
  wc: (c, a, i, p) => { const { f, p: q } = opts(a), r = entree(c, q, i, p, 'wc'), all = !f.l && !f.w && !f.c; const fm = (t, n) => [(f.l || all) && lignes(t).length, (f.w || all) && t.split(/\s+/).filter(Boolean).length, (f.c || all) && t.length].filter(x => x !== false && x !== undefined).join(' ') + (n === '-' ? '' : ' ' + n); return { o: tout(r.map(([n, t]) => fm(t, n))), e: r.err }; },
  grep: (c, a, i, p) => {
    const { f, p: q } = opts(a, 'eAmBCf'), pat = f.e !== undefined ? f.e : f.f !== undefined ? lignes(lire(c, f.f)).filter(Boolean) : q.shift(); if (pat === undefined) throw { m: 'usage : grep [OPTION]... MOTIF [FICHIER]...', code: 2 };
    let fl = q; if (f.r || f.R) { const T = tree(c.L, c.h), d = norm(c.cwd, q[0] || '.'); fl = Object.keys(T).filter(k => k === d || k.startsWith(d + '/')).filter(k => !fermé(c, k)); }
    const re = Array.isArray(pat) ? { test: s => pat.some(z => f.F ? s.includes(z) : regex(z, f.E, f.i).test(s)) } : f.F ? { test: s => (f.i ? s.toLowerCase() : s).includes(f.i ? pat.toLowerCase() : pat) } : regex(f.w ? `\\b(${pat})\\b` : pat, f.E || f.P || f.w, f.i), r = entree(c, fl, i, p, 'grep'), multi = (r.length > 1 || f.r) && !f.h; let o = [], n = 0;
    r.forEach(([nom, t]) => { const L = lignes(t); let k = 0; const keep = new Set(); L.forEach((l, j) => { if (re.test(l) !== !!f.v && !(f.m && k >= +f.m)) { k++; for (let z = j - +(f.B || f.C || 0); z <= j + +(f.A || f.C || 0); z++) if (z >= 0 && z < L.length) keep.add(z); } }); n += k; if (f.c) o.push((multi ? nom + ':' : '') + k); else if (f.l) { if (k) o.push(nom); } else if (f.o && !f.F && re.source) { const g = new RegExp(re.source, re.flags + 'g'); L.forEach(l => (l.match(g) || []).forEach(m => o.push((multi ? nom + ':' : '') + m))); } else [...keep].sort((x, y) => x - y).forEach(z => o.push((multi ? nom + ':' : '') + (f.n ? z + 1 + ':' : '') + L[z])); });
    return { o: f.q ? '' : tout(o), e: r.err, code: n ? 0 : 1 };
  },
  sort: (c, a, i, p) => { const { f, p: q } = opts(a, 'kt'), r = entree(c, q, i, p, 'sort'), k = f.k ? parseInt(f.k, 10) - 1 : -1, sep = f.t || /\s+/; let l = r.flatMap(z => lignes(z[1])); const key = s => k < 0 ? s : (f.t ? s.split(sep) : s.trim().split(sep))[k] || ''; const num = f.n || /n/.test(f.k || ''); l.sort((x, y) => (num ? (parseFloat(key(x)) || 0) - (parseFloat(key(y)) || 0) : 0) || (key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0)); if (f.r) l.reverse(); if (f.u) l = [...new Set(l)]; return { o: tout(l), e: r.err }; },
  uniq: (c, a, i, p) => { const { f, p: q } = opts(a), l = lignes(entree(c, q, i, p, 'uniq').map(z => z[1]).join('')), o = []; l.forEach(x => { if (o.length && o[o.length - 1][1] === x) o[o.length - 1][0]++; else o.push([1, x]); }); return { o: tout(o.filter(z => !f.d || z[0] > 1).map(z => f.c ? lpad(z[0], 7) + ' ' + z[1] : z[1])) }; },
  cut: (c, a, i, p) => { const { f, p: q } = opts(a, 'dfc'), l = lignes(entree(c, q, i, p, 'cut').map(z => z[1]).join('')); const rg = String(f.f || f.c || '').split(',').map(z => z.split('-')); if (!f.f && !f.c) throw { m: 'you must specify a list of bytes, characters, or fields' }; const ok = n => rg.some(([x, y]) => y === undefined ? n === +x : n >= (+x || 1) && n <= (+y || 1e9)); return { o: tout(l.map(s => f.c ? [...s].filter((_, n) => ok(n + 1)).join('') : s.includes(f.d || '\t') ? s.split(f.d || '\t').filter((_, n) => ok(n + 1)).join(f.d || '\t') : s)) }; },
  awk: (c, a, i, p) => { const vars = {}, r = []; let fs = null; for (let k = 0; k < a.length; k++) { const z = a[k]; if (!r.length && /^-F/.test(z)) { fs = z.length > 2 ? z.slice(2) : a[++k] || ''; if (fs === '\\t') fs = '\t'; } else if (!r.length && /^-v/.test(z)) { const q = (z.length > 2 ? z.slice(2) : a[++k] || '').split('='); vars[q[0]] = q.slice(1).join('='); } else r.push(z); } const src = r.shift(); if (src === undefined) throw { m: "usage: awk [-F fs] [-v var=value] 'prog' [file ...]", code: 2 }; const E = /^\s*BEGIN\s*\{[^}]*\}\s*$/.test(src) ? [] : entree(c, r, i, p, 'awk'); return { o: awkVa(src, vars, fs, E.map(z => z[1]).join(''), r[0]), e: E.err }; },
  sed: (c, a, i, p) => {
    const { f, p: q } = opts(a.map(z => z === '-i' ? '--sur-place' : z), 'e'), pr = f.e || q.shift() || ''; let m; const run = t => { const l = lignes(t); if ((m = /^s([/|#,])((?:\\.|(?!\1).)*)\1((?:\\.|(?!\1).)*)\1([gi]*)$/.exec(pr))) { const re = new RegExp(regex(m[2].replace('\\' + m[1], m[1]), f.E || f.r).source, m[4]); return tout(l.map(s => s.replace(re, m[3].replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&').replace('\\' + m[1], m[1])))); } if ((m = /^(\d+)(?:,(\d+|\$))?p$/.exec(pr)) && f.n) return tout(l.slice(m[1] - 1, m[2] === '$' ? undefined : m[2] || m[1])); if ((m = /^\/(.*)\/p$/.exec(pr)) && f.n) return tout(l.filter(s => regex(m[1], f.E).test(s))); if ((m = /^\/(.*)\/d$/.exec(pr))) return tout(l.filter(s => !regex(m[1], f.E).test(s))); throw { m: `expression non simulée : ${pr}` }; };
    if (f['sur-place']) { q.forEach(x => ecrire(c, x, run(lire(c, x)))); return {}; } const r = entree(c, q, i, p, 'sed'); return { o: run(r.map(z => z[1]).join('')), e: r.err };
  },
  tee: (c, a, i) => { const { f, p } = opts(a); p.forEach(x => ecrire(c, x, i, f.a)); return { o: i }; },
  touch: (c, a) => { a.forEach(p => ecrire(c, p, '', 1)); return {}; },
  mkdir: (c, a) => { opts(a).p.forEach(p => { const q = norm(c.cwd, p); if (!LIBRE.test(q + '/')) throw { m: `cannot create directory '${p}': Permission denied` }; if (isDir(tree(c.L, c.h), q)) { if (!opts(a).f.p) throw { m: `cannot create directory '${p}': File exists` }; return; } (c.L.fs[c.h] ||= {})[q + '/.garde'] = ''; }); return {}; },
  cp: (c, a) => { const p = opts(a).p; if (p.length < 2) throw { m: 'missing file operand' }; const d = p.pop(), D = isDir(tree(c.L, c.h), norm(c.cwd, d)); p.forEach(x => ecrire(c, D ? d.replace(/\/$/, '') + '/' + x.split('/').pop() : d, lire(c, x))); return {}; },
  rm: (c, a) => { const { f, p } = opts(a); p.forEach(x => { const q = norm(c.cwd, x), T = tree(c.L, c.h); if (!has(T, q)) { if (f.f) return; throw { m: `cannot remove '${x}': ${isDir(T, q) ? 'Is a directory' : 'No such file or directory'}` }; } if (!LIBRE.test(q) && !c.root ) throw { m: `cannot remove '${x}': Permission denied` }; (c.L.fs[c.h] ||= {})[q] = null; if (!LIBRE.test(q)) c.L.modifs.push(c.h + ':' + q); }); return {}; },
  mv: (c, a) => { C.cp(c, a); C.rm(c, opts(a).p.slice(0, -1)); return {}; },
  diff: (c, a) => { const p = opts(a).p, x = lignes(lire(c, p[0] || '')), y = lignes(lire(c, p[1] || '')), o = []; x.forEach((l, k) => { if (!y.includes(l)) o.push(`${k + 1}d\n< ${l}`); }); y.forEach((l, k) => { if (!x.includes(l)) o.push(`${k + 1}a\n> ${l}`); }); return { o: tout(o), code: o.length ? 1 : 0 }; },
  comm: (c, a) => { const f = a.find(z => /^-[123]+$/.test(z)) || '', p = a.filter(z => z !== f), x = lignes(lire(c, p[0] || '')), y = lignes(lire(c, p[1] || '')); const l = [...new Set([...x, ...y])].sort(); return { o: tout(l.map(s => { const k = x.includes(s) ? y.includes(s) ? 3 : 1 : 2; return f.includes(k) ? null : (k === 3 ? '\t\t' : k === 2 ? '\t' : '').slice([1, 2].filter(z => z < k && f.includes(z)).length) + s; }).filter(z => z !== null)) }; },
  sha256sum: (c, a, i, p) => { const r = entree(c, a, i, p, 'sha256sum'); return { o: tout(r.map(([n, t]) => `${X.sha(t)}  ${n}`)), e: r.err }; },
  less: (c, a, i, p) => C.cat(c, a, i, p), history: c => ({ o: tout(c.S.hist.map((h, k) => `${lpad(k + 1, 5)}  ${h}`)) }),
  nano: () => ({ e: 'nano s\'ouvre dans la fenêtre du terminal : tape simplement nano <fichier>.\n', code: 1 }),
  jq: (c, a, i, p) => {
    const { f, p: q } = opts(a), pr = q.shift() || '.', r = entree(c, q, i, p, 'jq'), txt = r.map(z => z[1]).join(''); let v; if (r.err) return { e: r.err, code: 2 }; try { v = [JSON.parse(txt)]; } catch (e) { try { v = lignes(txt).filter(Boolean).map(l => JSON.parse(l)); } catch (e2) { throw { m: 'parse error: Invalid numeric literal', code: 2 }; } }
    const seg = k => (k.match(/"[^"]+"|\[\]|[\w-]+/g) || []).map(z => z.replace(/"/g, '')), va = (o, ks) => ks.reduce((zs, k) => zs.flatMap(z => k === '[]' ? Object.values(z || {}) : [z == null ? null : z[k] ?? null]), [o]);
    pr.split(/\|(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(s => s.trim()).forEach(s => { let m; if (s === '.') return; if (s === 'length') v = v.map(z => z == null ? 0 : z.length ?? Object.keys(z).length); else if (s === 'keys') v = v.map(z => Object.keys(z).sort()); else if ((m = /^del\((\.[\w."-]+)\)$/.exec(s))) v.forEach(z => { const k = seg(m[1]), l = k.pop(); delete va(z, k)[0][l]; }); else if ((m = /^(\.[\w."-]+)\s*=\s*(.+)$/.exec(s)) && m[2][0] !== '=') { let x; try { x = JSON.parse(m[2]); } catch (e) { throw { m: `error: syntax error in ${m[2]}`, code: 3 }; } v.forEach(z => { const k = seg(m[1]), l = k.pop(); va(z, k)[0][l] = x; }); } else if ((m = /^select\(\s*(\.[\w."-]+)\s*(==|!=|>|<)\s*(.+?)\s*\)$/.exec(s))) { const y = JSON.parse(m[3]); v = v.filter(z => { const x = va(z, seg(m[1]))[0]; return { '==': x === y, '!=': x !== y, '>': x > y, '<': x < y }[m[2]]; }); } else if (/^\.[\w.\[\]"-]*(\s*,\s*\.[\w.\[\]"-]+)*$/.test(s)) v = v.flatMap(z => s.split(',').flatMap(k => va(z, seg(k.trim())))); else if ((m = /^"(.*)"$/.exec(s))) v = v.map(z => m[1].replace(/\\\(([^)]*)\)/g, (_, k) => va(z, seg(k))[0])); else throw { m: `filtre non simulé : ${s}`, code: 3 }; });
    return { o: tout(v.map(z => typeof z === 'string' && f.r ? z : JSON.stringify(z, null, f.c ? 0 : 2))) };
  },
};
function bouts(c, a, i, p, nom) { let k = a.findIndex(z => /^-\d+$/.test(z)), n = 10; if (k >= 0) { n = +a[k].slice(1); a = a.filter((_, j) => j !== k); } const { f, p: q } = opts(a, 'n'); if (f.n) n = parseInt(f.n, 10); if (isNaN(n)) throw { m: `invalid number of lines: '${f.n}'` }; const r = entree(c, q, i, p, nom), plus = String(f.n || '')[0] === '+'; return { o: r.map(([x, t], j) => { const l = lignes(t); return (r.length > 1 && !f.q ? (j ? '\n' : '') + `==> ${x} <==\n` : '') + tout(nom === 'head' ? l.slice(0, n) : plus ? l.slice(n - 1) : n ? l.slice(-n) : []); }).join(''), e: r.err, code: r.err ? 1 : 0 }; }

// ================================================================== 5. sonde et renseignement : zeek-cut, suricata, nft
C['zeek-cut'] = (c, a, i, p) => {
  const { f, p: q } = opts(a, 'F'); if (!p) throw { m: 'aucune entrée : cat conn.log | zeek-cut ts id.orig_h' }; let F = null, o = []; const d = f.F || '\t';
  for (const l of lignes(i)) { if (l.startsWith('#fields')) { F = l.split('\t').slice(1); if (f.c) o.push(l); continue; } if (l[0] === '#') { if (f.c) o.push(l); continue; } if (!F) return { e: 'zeek-cut: pas de ligne #fields dans l\'entrée : grep et awk l\'ont peut-être retirée. Mets zeek-cut juste après cat.\n', code: 1 }; const v = l.split('\t'), k = q.length ? q : F; o.push(k.map(z => { const n = F.indexOf(z); if (n < 0) return ''; let x = v[n]; if (z === 'ts' && (f.d || f.u)) { const t = new Date((parseFloat(x) + (f.u ? 0 : 7200)) * 1000).toISOString(); x = t.slice(0, 19) + (f.u ? '+0000' : '+0200'); } return x; }).join(d)); }
  if (f.m && F) o.unshift((q.length ? q : F).join(d)); return { o: tout(o) };
};
C.nft = (c, a) => {
  const L = c.L, chk = a.includes('-c') || a.includes('--check') || a.includes('-cf'), k = a.findIndex(z => z === '-f' || z === '--file' || z === '-cf'), rest = a.filter(z => z[0] !== '-').join(' ');
  if (k >= 0 || a.includes('-cf')) { const f = a[k + 1]; if (!f) throw { m: 'option requires an argument -- \'f\'' }; if (chk && !c.root) return { e: 'Operation not permitted (you must be root)\nnetlink: Error: cache initialization failed: Operation not permitted\nMême pour vérifier, nft interroge le noyau : ajoute sudo.\n', code: 1 }; const t = lire(c, f), r = X.nft(t); if (r.e) { const l = t.split('\n')[r.e[0] - 1] || ''; return { e: `${f}:${r.e[0]}:${Math.max(1, l.search(/\S/) + 1)}-${Math.max(1, l.length)}: Error: ${r.e[1]}\n${l}\n${l.replace(/[^\t]/g, '^')}\n`, code: 1 }; } if (chk || a.includes('-cf')) { X.ev(L, 'nftc', { l: f }); return {}; } if (c.h !== 'pot01') return { e: 'Cette machine n\'est pas un pare-feu : vérifie le fichier (sudo nft -c -f), Sofiane le chargera sur fw01.\n', code: 1 }; if (!c.root) return { e: 'Operation not permitted (you must be root)\nnetlink: Error: cache initialization failed: Operation not permitted\n', code: 1 }; if (!/^\s*flush ruleset/m.test(t)) return { e: `${f}: sans « flush ruleset », les anciennes règles resteraient à côté des nouvelles. Ajoute la ligne, puis recharge.\n`, code: 1 }; L.pot.nft = t; X.ev(L, 'nftf', { l: f }); return {}; }
  if (/^list ruleset/.test(rest)) { if (c.h !== 'pot01') return c.root ? {} : { e: 'Operation not permitted (you must be root)\n', code: 1 }; if (!c.root) return { e: 'Operation not permitted (you must be root)\n', code: 1 }; return { o: L.pot.nft.split('\n').filter(l => !/^#|^flush|^define/.test(l) && l.trim()).join('\n') + '\n' }; } return { e: 'nft : ici, sudo nft -c -f fichier (vérifier), sudo nft -f fichier (charger), sudo nft list ruleset (relire).\n', code: 1 };
};
C.suricata = (c, a) => {
  if (c.h !== 'guet-01' || c.L.n !== 6) throw { m: 'suricata n\'est pas installé sur cette machine', code: 127 }; const v = k => { const i = a.indexOf(k); return i < 0 ? null : a[i + 1]; }, S = v('-S') || v('-s'), r = v('-r'), l = v('-l'); if (a.includes('-V')) return { o: 'This is Suricata version 8.0.3 RELEASE\n' };
  const D = 'Notice: suricata: This is Suricata version 8.0.3 RELEASE running in USER mode\n'; if (!S) return { o: D + 'Warning: detect: No rule files match the pattern /var/lib/suricata/rules/suricata.rules\n', e: 'Donne ton fichier de règles : -S regles/aurora.rules\n', code: 1 };
  const R = X.surLire(lire(c, S)), er = R.e.map(z => `Error: detect-parse: ${z.t}\nError: detect: error parsing signature "${z.l.slice(0, 90)}" from file ${S} at line ${z.n}\n`).join('');
  if (a.includes('-T')) { X.ev(c.L, 'surT', { l: S }); return { o: 'Info: suricata: Running suricata under test mode\nNotice: suricata: This is Suricata version 8.0.3 RELEASE running in SYSTEM mode\n' + (R.e.length || !R.r.length ? '' : `Info: detect: 1 rule files processed. ${R.r.length} rules successfully loaded, 0 rules failed, 0 rules skipped\nNotice: suricata: Configuration provided was successfully loaded. Exiting.\n`), e: er + (!R.r.length && !R.e.length ? `Warning: detect: 1 rule files specified, but no rules were loaded!\n` : R.e.length ? 'Error: suricata: Loading signatures failed.\n' : ''), code: R.e.length || !R.r.length ? 1 : 0 }; }
  if (!r) return { o: D, e: 'Ici, suricata relit une capture : -r captures/attaque.pcap (la sonde du réseau, elle, écoute en continu).\n', code: 1 }; lire(c, r); const n = r.split('/').pop(); if (!X.CAPT[n]) return { e: `Error: pcap: failed to get first packet timestamp. pcap_next_ex(): -2 (${r})\n`, code: 1 }; if (R.e.length) return { o: D, e: er, code: 1 };
  const dir = l || '.'; if (!isDir(tree(c.L, c.h), norm(c.cwd, dir))) return { e: `Error: suricata: The logging directory "${dir}" supplied at the command-line (-l ${dir}) doesn't exist. Shutting down the engine.\n`, code: 1 };
  const F = [], E = []; X.capt(n, R.r).forEach(({ q, i, r: rs }) => rs.forEach(z => { const t = `05/3${n === 'attaque.pcap' ? 0 : 1}/2027-09:1${i}:07.4${i}2210`; F.push(`${t}  [**] [1:${z.sid}:1] ${z.msg} [**] [Classification: (null)] [Priority: 3] {TCP} ${q.s}:5${i}210 -> ${q.d}:80`); E.push(JSON.stringify({ timestamp: `2027-05-3${n === 'attaque.pcap' ? 0 : 1}T09:1${i}:07.4${i}2210+0200`, event_type: 'alert', src_ip: q.s, dest_ip: q.d, dest_port: 80, proto: 'TCP', app_proto: 'http', alert: { action: 'allowed', gid: 1, signature_id: z.sid, signature: z.msg, severity: 3 }, http: { hostname: q.host, url: q.uri, http_user_agent: q.ua, http_method: q.m } })); }));
  ecrire(c, dir + '/fast.log', F.map(z => z + '\n').join(''), 1); ecrire(c, dir + '/eve.json', E.map(z => z + '\n').join(''), 1); (c.L.sur ||= {})[n] = { sig: X.sha(lire(c, S)), n: X.capt(n, R.r).filter(z => z.r.length).length }; X.ev(c.L, 'surR', { l: `${n} : ${F.length} alerte(s)` });
  return { o: D + `Notice: threads: Threads created -> RX: 1 W: 4 FM: 1 FR: 1   Engine started.\nNotice: suricata: Signal Received.  Stopping engine.\nNotice: pcap: read 1 file, ${X.CAPT[n].length * 9} packets, ${X.CAPT[n].length * 3120} bytes\nInfo: counters: Alerts: ${F.length}\n` };
};

// ================================================================== 6. pare-feu applicatif : apache2ctl, systemctl, rejeu, curl
const lisWaf = c => X.modLire(...['conf', 'setup', 'av', 'ap'].map(k => X.fichier(c.L, 'waf-rec01', M4[k]) || ''));
const errMod = (M, c) => `AH00526: Syntax error on line ${1 + Math.max(0, (X.fichier(c.L, 'waf-rec01', (M.e[0][0] === 'm' ? '/etc/modsecurity/' : '/etc/modsecurity/crs/') + M.e[0]) || '').split('\n').findIndex(l => l.trim() && M.e[1].startsWith(l.trim().replace(/\s*\\$/, ''))))} of ${M.e[0][0] === 'm' ? '/etc/modsecurity/' : '/etc/modsecurity/crs/'}${M.e[0]}:\n${M.e[2]}\nAction 'configtest' failed.\nThe Apache error log may have more information.\n`;
C.apache2ctl = (c, a) => { if (c.h !== 'waf-rec01') throw { m: 'command not found', code: 127 }; if (!/^(configtest|-t)$/.test(a[0] || '')) return { e: 'apache2ctl : ici, configtest vérifie, puis systemctl reload apache2 applique.\n', code: 1 }; const M = lisWaf(c); return M.e ? { e: errMod(M, c), code: 1 } : { e: 'Syntax OK\n' }; };
C.apachectl = C.apache2ctl;
const REJEU = L => { const M = L.waf.m; return { l: X.REQ4.legit.map(q => X.modJuge(M, q)), a: X.REQ4.attaque.map(q => X.modJuge(M, q)) }; };
X.rejeu4 = REJEU;
C.bash = (c, a) => {
  if (c.h !== 'waf-rec01' || !/rejouer\.sh$/.test(a[0] || '')) return { e: a.length ? `bash: ${a[0]} : ici, seul essais/rejouer.sh se lance.\n` : 'Un second shell n\'apporterait rien ici.\n', code: 1 }; lire(c, a[0]);
  const L = c.L, R = REJEU(L); L.waf.rj = { sig: X.sha(JSON.stringify(L.waf.m)), ok: R.l.filter(z => !z.bl).length, att: R.a.filter(z => z.bl).length }; L.waf.aud = true; X.ev(L, 'rejeu4', { l: `${L.waf.rj.ok} sur 6 normales passent, ${L.waf.rj.att} sur 7 attaques bloquées` });
  const T = (q, j) => `  ${j.st}  score ${lpad(j.sc, 2)}  ${pad(q.n, 42)} ${j.al.map(z => z.id + ' ' + z.cible).join(', ')}`; X.REQ4.attaque.concat(X.REQ4.legit).forEach((q, i) => { const j = i < 7 ? R.a[i] : R.l[i - 7]; j.al.slice(0, 2).forEach(z => L.waf.log.push(ligneMod(L.now, '10.10.20.86', q, z, j) + '\n')); }); L.waf.log.splice(0, Math.max(0, L.waf.log.length - 40));
  return { o: `Requêtes normales (attendu : 200 ou 201)\n${tout(X.REQ4.legit.map((q, i) => T(q, R.l[i]) + (R.l[i].bl ? '   <-- CLIENT BLOQUÉ' : '')))}Attaques (attendu : 403)\n${tout(X.REQ4.attaque.map((q, i) => T(q, R.a[i]) + (R.a[i].bl ? '' : '   <-- PASSÉE')))}\nMoteur : ${L.waf.m.eng}, seuil ${L.waf.m.seuil}. Clients servis : ${L.waf.rj.ok} sur 6. Attaques bloquées : ${L.waf.rj.att} sur 7.\n`, code: L.waf.rj.ok === 6 && L.waf.rj.att === 7 ? 0 : 1 };
};
C.sh = C.bash;
C.systemctl = (c, a) => {
  const u = opts(a).p, v = u[0], s = (u[1] || '').replace(/\.service$/, ''), L = c.L; if (!v) return { e: 'usage : systemctl status|reload|restart|enable service\n', code: 1 }; const U = { 'waf-rec01': ['apache2'], pot01: ['rsyslog', 'nftables', 'opencanary', 'ssh'], 'guet-01': ['ssh'] }[c.h] || []; if (!U.includes(s)) return { e: `Failed to ${v} ${s || '?'}.service: Unit ${s || '?'}.service not found.\n`, code: 5 };
  if (v === 'is-active') return { o: 'active\n' }; if (v === 'is-enabled') { const e = s !== 'nftables' || (L.pot && L.pot.nftOn); return { o: e ? 'enabled\n' : 'disabled\n', code: e ? 0 : 1 }; }
  if (v === 'status') return { o: `● ${s}.service\n     Loaded: loaded (/usr/lib/systemd/system/${s}.service; ${s === 'nftables' && !(L.pot && L.pot.nftOn) ? 'disabled' : 'enabled'}; preset: enabled)\n     Active: active (running)\n` }; if (!c.root) return { e: `Failed to ${v} ${s}.service: Access denied\n`, code: 4 };
  if (s === 'apache2' && /^(reload|restart)$/.test(v)) { const M = lisWaf(c); if (M.e) return { e: `Job for apache2.service failed because the control process exited with error code.\nSee "systemctl status apache2.service" and "journalctl -xeu apache2.service" for details.\nL'ancienne configuration reste en place. apache2ctl configtest te dira pourquoi.\n`, code: 1 }; L.waf.m = M; L.waf.rj = null; X.ev(L, 'waf', { l: `moteur ${M.eng}, seuil ${M.seuil}` }); return {}; }
  if (s === 'rsyslog' && /^(restart|start)$/.test(v)) { L.pot.rsy = X.fichier(L, 'pot01', '/etc/rsyslog.d/30-leurre.conf') || ''; X.ev(L, 'rsys', { l: 'rsyslog relancé' }); return {}; }
  if (s === 'opencanary') return C.opencanaryd(c, ['--restart']);
  if (s === 'nftables') { if (v === 'enable') { L.pot.nftOn = true; let e = `Created symlink '/etc/systemd/system/sysinit.target.wants/nftables.service' → '/usr/lib/systemd/system/nftables.service'.\n`; if (a.includes('--now')) { const r = C.nft(c, ['-f', '/etc/nftables.conf']); e += r.e || ''; } return { e }; } if (/^(restart|reload|start)$/.test(v)) return C.nft(c, ['-f', '/etc/nftables.conf']); if (v === 'disable') { L.pot.nftOn = false; return {}; } } return {};
};
C.rsyslogd = (c, a) => { if (c.h !== 'pot01') throw { m: 'command not found', code: 127 }; const t = X.fichier(c.L, 'pot01', '/etc/rsyslog.d/30-leurre.conf'); return a.join('').includes('-N1') ? { e: `rsyslogd: version 8.2504.0, config validation run (level 1), master config /etc/rsyslog.conf\n${t && (t.match(/\(/g) || []).length !== (t.match(/\)/g) || []).length ? 'rsyslogd: error during parsing file /etc/rsyslog.d/30-leurre.conf: syntax error on token\n' : ''}rsyslogd: End of config validation run. Bye.\n` } : { e: 'Utilise systemctl restart rsyslog.\n', code: 1 }; };

// ================================================================== 7. leurre : OpenCanary, visites
C.opencanaryd = (c, a) => { if (c.h !== 'pot01') throw { m: 'command not found', code: 127 }; if (!c.root) return { e: 'opencanaryd : à lancer avec sudo.\n', code: 1 }; if (!/--(restart|start|dev)/.test(a[0] || '')) return { o: 'OpenCanary\n  opencanaryd --start | --restart | --stop\n' }; let j; try { j = JSON.parse(X.fichier(c.L, 'pot01', '/etc/opencanaryd/opencanary.conf')); } catch (e) { return { e: `[-] Failed to decode json config file /etc/opencanaryd/opencanary.conf\n[-] ${String(e.message).split('\n')[0]}\n`, code: 1 }; } c.L.pot.conf = j; X.ev(c.L, 'pot', { l: 'OpenCanary relancé' }); return { o: `** We hope you enjoy using OpenCanary. **\n[-] Using config file: /etc/opencanaryd/opencanary.conf\nCanary running, node_id ${j['device.node_id'] || '?'}\n` }; };
const potEnv = L => { const f = p => X.fichier(L, 'pot01', p) || '', ap = f('/srv/leurre/acces-admin.txt'), cpt = (/^\s*compte\s*:\s*(\S+)/m.exec(ap) || [, ''])[1], piege = lignes(f('/etc/leurre/comptes-pieges.txt')).map(l => l.trim()).filter(l => l && l[0] !== '#'), reel = lignes(f('/etc/leurre/annuaire.txt')); return { ap, cpt, piege, reel, page: f('/opt/leurre/page/index.html') }; };
X.potEtat = L => {
  const P = L.pot, e = potEnv(L), J = P.conf, rs = X.nft(P.nft), en = (src, port) => X.passe(rs, 'input', ['', '', src, '10.10.60.90', 'tcp', port]).v === 'accept', so = X.FLUX7.map(f => [f, X.passe(rs, 'output', f).v === 'accept']);
  const rsy = /^\s*[^#\n]*imfile[\s\S]*opencanary\.log/m.test(P.rsy) && /^(?!\s*#).*target="10\.10\.20\.44".*port="6514"/m.test(P.rsy) && /StreamDriverMode="1"/.test(P.rsy);
  return { cpt: e.cpt, appat: !!e.cpt && !e.reel.includes(e.cpt) && !/Tribune-Nord-88/.test(e.ap), sonne: !!e.cpt && e.piege.includes(e.cpt), piegeSain: e.piege.every(z => !e.reel.includes(z)), ports: [21, 22, 80].filter(p => en('10.10.10.41', p)), admin: en('10.10.20.61', 2222), adminAutres: en('10.10.10.41', 2222) || en('10.10.60.33', 2222), sort: so, sortOk: so.every(([f, v]) => v === (f[0] === 'oui')), rsy, page: !/servez|libre|telecharge|télécharge|gratuit|cliquez|bienvenue/i.test(e.page) && /r[ée]serv[ée]/i.test(e.page), ban: /^SSH-2\.0-OpenSSH_(9|10)\./.test(J['ssh.version'] || ''), nom: !/leurre|pot|canary|honey/i.test(J['device.node_id'] || 'pot'), ronde: Array.isArray(J['ip.ignorelist']) && J['ip.ignorelist'].includes('10.10.20.45') && J['ip.ignorelist'].length === 1, ok3: J['ssh.enabled'] && J['http.enabled'], fich: X.fichier(L, 'pot01', '/etc/nftables.conf') === P.nft };
};
X.potSig = L => X.sha(JSON.stringify([L.pot.nft, L.pot.conf, L.pot.rsy, potEnv(L)]));
const visite = L => {
  const s = X.potEtat(L), P = L.pot, t = X.iso(L.now), o = [], al = [], jrn = (src, ty, d) => { const z = JSON.stringify({ dst_host: '10.10.60.90', local_time: t.replace('T', ' '), logtype: ty, node_id: P.conf['device.node_id'], src_host: src, logdata: d }); P.loc.push(z); if (s.rsy && s.sort[0][1]) { P.siem.push(`${t} pot01 opencanary: ${z}`); al.push(src); } };
  o.push('1. Ronde de mon01 (10.10.20.45)'); if (s.ronde) o.push('   ignorée, comme prévu'); else { jrn('10.10.20.45', 3000, { PATH: '/', USERAGENT: 'check_http/v2.4' }); o.push('   une alerte. Et une autre dans cinq minutes, et toutes les cinq minutes ensuite.'); }
  o.push('2. Un intrus, depuis PC-RH02 (10.10.10.41)'); if (!s.ports.length) o.push('   rien ne répond : aucun port du leurre n\'est ouvert. Il passe son chemin, et tu n\'en sais rien.'); if (s.ports.includes(80)) { jrn('10.10.10.41', 3000, { PATH: '/', USERAGENT: 'Mozilla/5.0' }); o.push(s.page ? '   page web : une porte fermée, sans promesse' : '   page web : elle invite à se servir. Son avocat en parlera.'); } if (s.ports.includes(22)) { o.push(s.ban ? '   SSH : la même bannière que les voisins' : `   SSH : ${P.conf['ssh.version'] || 'aucune bannière'}. Aucun voisin n'est aussi vieux : il se méfie.`); jrn('10.10.10.41', 4002, { USERNAME: s.cpt || 'root', PASSWORD: '***' }); }
  o.push('3. Il essaie l\'appât sur srv-docs'); o.push(!s.cpt ? '   pas de compte dans l\'appât : rien à essayer.' : !s.appat ? `   ${s.cpt} : le mot de passe est BON. Il est entré sur srv-docs grâce à ton leurre.` : s.sonne ? `   ${s.cpt} : refusé, et le SIEM sonne au premier essai.` : `   ${s.cpt} : refusé. Personne n'a rien entendu : le compte n'est pas dans la liste des pièges.`);
  o.push('4. Il prend pot01, et cherche à en sortir'); s.sort.filter(([f]) => f[0] === 'non').forEach(([f, v]) => o.push(`   ${pad(f[1].replace('Du leurre ', ''), 32)} ${v ? 'PASSE' : 'bloqué'}`));
  o.push('5. Ce que srv-log01 a reçu'); o.push(al.length ? `   ${al.length} ligne(s), dans /srv/siem/leurre.log` : '   rien. Le leurre a tout noté, sur la machine que l\'intrus vient de prendre.'); o.push(s.admin ? s.adminAutres ? '6. SSH d\'administration (2222) : ouvert à tout le réseau' : '6. SSH d\'administration (2222) : guet-01 seulement' : '6. SSH d\'administration (2222) : fermé à guet-01 aussi. Il faudra la console de l\'hyperviseur.');
  [P.loc, P.siem].forEach(z => z.splice(0, Math.max(0, z.length - 20))); P.vis = { sig: X.potSig(L), al: al.length, txt: o.join('\n') }; X.ev(L, 'visite', { l: al.length + ' ligne(s) reçue(s) par srv-log01' }); return tout(o);
};
C.ssh = (c, a) => {
  let port = 22; const p = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-p') port = +a[++i]; else if (/^-[ilo]$/.test(a[i])) i++; else if (a[i][0] !== '-') p.push(a[i]); } if (!p.length) return { e: 'usage: ssh [-p port] [user@]host [command]\n', code: 255 }; const [u, n] = p[0].includes('@') ? p[0].split('@') : ['admin', p[0]], h = parIp(n); if (!h) return { e: `ssh: Could not resolve hostname ${n}: Name or service not known\n`, code: 255 };
  if (h === 'pot01' && c.L.pot) { const s = X.potEtat(c.L); if (port === 2222) { if (!s.admin) return { e: 'ssh: connect to host pot01 port 2222: Connection timed out\n', code: 255 }; return { e: 'Prends l\'onglet pot01 : c\'est cette même session d\'administration.\n' }; } if (!s.ports.includes(22)) return { e: 'ssh: connect to host pot01 port 22: Connection timed out\n', code: 255 }; c.L.pot.loc.push(JSON.stringify({ dst_host: '10.10.60.90', logtype: 4002, src_host: '10.10.20.61', logdata: { USERNAME: u, PASSWORD: '***' } })); return { e: `${u}@pot01's password: \nPermission denied, please try again.\n`, code: 255 }; } return { e: `${u}@${n}: Permission denied (publickey).\n`, code: 255 };
};
C.nc = (c, a) => { const { f, p } = opts(a, 'w'), h = parIp(p[0]), n = +p[1]; if (!h || !n) return { e: `nc: ${p[0] || 'usage'}: Name or service not known\n`, code: 1 }; const s = c.L.pot && h === 'pot01' ? X.potEtat(c.L) : null; if (c.h === 'pot01' && c.L.pot && X.passe(X.nft(c.L.pot.nft), 'output', ['', '', '10.10.60.90', HOTES[h].ip, 'tcp', n]).v !== 'accept') return { e: `nc: connect to ${p[0]} (${HOTES[h].ip}) port ${n} (tcp) failed: Connection timed out\n`, code: 1 }; const ok = s ? s.ports.includes(n) : { 'srv-docs': [22, 443], 'srv-log01': [22, 6514], 'srv-app01': [22] }[h] && { 'srv-docs': [22, 443], 'srv-log01': [22, 6514], 'srv-app01': [22] }[h].includes(n); if (!ok) return { e: `nc: connect to ${p[0]} (${HOTES[h].ip}) port ${n} (tcp) failed: Connection refused\n`, code: 1 }; return { o: !f.z && n === 22 ? (s ? c.L.pot.conf['ssh.version'] : 'SSH-2.0-OpenSSH_10.0p2 Debian-7') + '\n' : '', e: f.v || f.z ? `Connection to ${p[0]} (${HOTES[h].ip}) ${n} port [tcp/*] succeeded!\n` : '' }; };
C.curl = (c, a) => {
  let url = '', w = '', out = '', I = false, i2 = false, m = ''; const dt = []; for (let j = 0; j < a.length; j++) { const z = a[j]; if (z === '-w') w = a[++j]; else if (z === '-o') out = a[++j]; else if (z === '-X') m = a[++j]; else if (z === '-A') dt.ua = a[++j]; else if (/^(-d|--data|--data-urlencode|--data-raw)$/.test(z)) dt.push(a[++j]); else if (z === '-F') { const f = a[++j]; (dt.F ||= []).push(f); } else if (/^-[a-zA-Z]+$/.test(z)) { I ||= z.includes('I'); i2 ||= z.includes('i'); } else if (z[0] !== '-') url = z; }
  const u = /^(?:(https?):\/\/)?([^/:?]+)(?::(\d+))?([^?]*)(?:\?(.*))?$/.exec(url); if (!u) return { e: "curl: try 'curl --help' or 'curl --manual' for more information\n", code: 2 }; const h = parIp(u[2]); if (!h) return { e: `curl: (6) Could not resolve host: ${u[2]}\n`, code: 6 };
  if (h === 'pot01' && c.L.pot) { const s = X.potEtat(c.L); if (!s.ports.includes(80)) return { e: `curl: (28) Failed to connect to ${u[2]} port 80 after 130000 ms: Could not connect to server\n`, code: 28 }; return { o: X.fichier(c.L, 'pot01', '/opt/leurre/page/index.html') }; }
  if (c.h === 'waf-rec01' && HOTES[h].ip === '10.10.20.86') { const args = {}, dec = z => { try { return decodeURIComponent(z.replace(/\+/g, ' ')); } catch (e) { return z; } }; (u[5] || '').split('&').concat(...dt.map(z => z.split('&'))).filter(Boolean).forEach(z => { const k = z.indexOf('='); args[dec(k < 0 ? z : z.slice(0, k))] = k < 0 ? '' : dec(z.slice(k + 1)); }); const q = { m: m || (dt.length || dt.F ? 'POST' : 'GET'), uri: u[4] || '/', host: u[2], ua: dt.ua || 'curl/8.14.1', args, fichier: ((dt.F || []).map(z => /=@?([^;]+)/.exec(z)).filter(Boolean)[0] || [])[1] }, j = X.modJuge(c.L.waf.m, q); j.al.forEach(z => c.L.waf.log.push(ligneMod(c.L.now, '10.10.20.86', q, z, j) + '\n')); if (args.motdepasse) c.L.waf.aud = true; X.ev(c.L, 'curl', { l: `${q.uri} : ${j.st}` }); let o = i2 || I ? `HTTP/1.1 ${j.st} ${j.st === 403 ? 'Forbidden' : 'OK'}\nServer: Apache\n\n` : ''; if (!I) o += j.st === 403 ? '<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML 2.0//EN">\n<html><head>\n<title>403 Forbidden</title>\n</head><body>\n<h1>Forbidden</h1>\n<p>You don\'t have permission to access this resource.</p>\n</body></html>\n' : '<!doctype html><title>Boutique Aurora (recette)</title>\n'; if (out) o = ''; if (w) o += w.replace(/%\{(http_code|response_code)\}/g, j.st).replace(/\\n/g, '\n'); return { o }; }
  return { e: `curl: (7) Failed to connect to ${u[2]} port 443 after 2 ms: Could not connect to server\n`, code: 7 };
};

// ================================================================== 8. guet : la seule commande propre à Aurora
const AIDEG = `guet : le carnet de la surveillance (outil interne d'Aurora)
  guet etat                                         relire ce qui est inscrit
  guet note <quoi> <machine> <destination> --preuve F
        quoi : balise, tunnel, volume, detour, normal, hote (selon la mission)
  guet retirer <numéro>                             effacer une inscription
  guet rejouer <fichier.nft>                        faire passer la journée dans tes règles
  guet visite                                       rejouer une visite du leurre (mission 7)
`;
const QUOI = { 2: ['balise', 'tunnel', 'volume', 'detour', 'normal'], 6: ['hote'], 8: ['balise'] };
const juste = (L, z) => { if (L.n === 2) return z.q === 'normal' ? X.SAINS2.some(s => s[0] === z.m && (s[1] === z.d || z.d === { '10.10.20.45': 'supervision.ondalis.example', '10.10.20.60': 'sauvegarde.ondalis.example' }[z.m])) : X.VRAI2[z.q][0] === z.m && (X.VRAI2[z.q][1] === z.d || (z.q === 'balise' && z.d === 'affichage-cloud.example') || (z.q === 'volume' && z.d === 'stockage-libre.example')); if (L.n === 6) return ({ '10.10.10.52': ['billet-promo.example', '198.51.100.140'], '10.10.30.31': ['agenda-loisir.example', '203.0.113.91'], '10.10.20.40': ['police-web.example', '192.0.2.199'] }[z.m] || []).includes(z.d); return X.VRAI8.balise[0] === z.m && X.VRAI8.balise[1] === z.d; };
X.juste = juste;
C.guet = (c, a) => {
  const L = c.L; if (c.h !== 'guet-01') return { e: 'guet : disponible sur guet-01 seulement.\n', code: 1 }; const pr = a.indexOf('--preuve'), F = pr >= 0 ? a[pr + 1] : '', p = a.filter((z, i) => i !== pr && (pr < 0 || i !== pr + 1)), [v, x, m, d] = p, non = t => ({ e: 'guet : ' + t + '\n', code: 1 });
  if (v === 'note') {
    const Q = QUOI[L.n] || []; if (!Q.length) return non('rien à noter dans cette mission.'); if (!Q.includes(x)) return non(`quoi ? ${Q.join(', ')}.`); if (!m || !d) return non('il faut une machine et une destination.'); if (!/^10\.10\.\d+\.\d+$/.test(m)) return non('la machine est une adresse de chez nous, comme 10.10.10.21.'); if (!F) return non('une affirmation sans preuve ne vaut rien : --preuve fichier.');
    const t = lire(c, F), l = lignes(t); if (l.length > 80) return non(`${F} fait ${l.length} lignes. Personne ne lira ça : garde celles qui montrent, 80 au plus.`); const b = l.filter(z => z.includes(m) && z.includes(d)); if (!b.length) return non(`${F} ne contient aucune ligne avec ${m} et ${d}. La preuve doit montrer les deux.`);
    const agr = b.some(z => /^\s*\d+\s/.test(z) && +/^\s*(\d+)/.exec(z)[1] >= 10); if (['balise', 'tunnel', 'detour', 'hote'].includes(x) && b.length < 4 && !agr) return non(`${F} montre ${b.length} ligne(s). Un appel ne fait pas une habitude : montre la répétition (4 lignes au moins, ou un compte).`); if (x === 'volume' && !b.some(z => /\d{9,}/.test(z))) return non(`${F} ne montre aucun volume. Garde aussi la colonne orig_bytes.`);
    if (L.notes.some(z => z.q === x && z.m === m && z.d === d)) return non('déjà inscrit.'); L.notes.push({ q: x, m, d, f: F, n: b.length, sha: X.sha(t).slice(0, 12), ex: b.slice(0, 3).map(z => z.slice(0, 160)), t: L.now }); if (L.notes.length > 20) L.notes.shift(); X.ev(L, 'note', { l: `${x} : ${m} vers ${d}` }); return { o: `[inscrit] ${x} : ${m} vers ${d}, ${b.length} ligne(s), sha256 ${L.notes[L.notes.length - 1].sha}…\n` };
  }
  if (v === 'retirer') { const i = +x - 1; if (!L.notes[i]) return non('numéro inconnu. guet etat les montre.'); const z = L.notes.splice(i, 1)[0]; return { o: `[retiré] ${z.q} : ${z.m}\n` }; }
  if (v === 'rejouer') { const Fx = { 2: X.FLUX2, 8: X.FLUX8 }[L.n]; if (!Fx) return non('rien à rejouer dans cette mission.'); if (!x) return non('quel fichier ? guet rejouer sortie.nft'); const t = lire(c, x), r = X.rejeuNft(t, Fx, 'forward'); if (r.e) return non(`${x}, ligne ${r.e[0]} : ${r.e[1]}. Vérifie avec sudo nft -c -f ${x}.`); L.rj = { sig: X.sha(t), ok: r.ok, log: r.log, f: norm(c.cwd, x) }; X.ev(L, 'rejeunft', { l: r.l.filter(z => z.ok).length + ' sur ' + r.l.length }); return { o: tout(r.l.map(({ f, p, ok }) => `${ok ? 'bien ' : 'MAUVAIS'} ${pad(p.v === 'accept' ? 'passe' : p.log ? 'refusé, consigné' : 'refusé, muet', 17)} ${pad(f[1], 38)} ${f[2]} > ${f[3]}:${f[5]}/${f[4]}`)) + `Politique par défaut : ${r.pol || 'aucune chaîne forward'}. ${r.ok ? r.log ? 'Tout est conforme.' : 'Les bons refus, mais aucun ne laisse de trace.' : 'À corriger.'}\n`, code: r.ok && r.log ? 0 : 1 }; }
  if (v === 'visite') { if (L.n !== 7) return non('pas de leurre dans cette mission.'); return { o: visite(L) }; }
  if (!v || v === 'etat') return { o: L.notes.length ? tout(L.notes.map((z, i) => `${i + 1}  ${pad(z.q, 7)} ${pad(z.m, 13)} ${pad(z.d, 28)} ${z.f}`)) : 'Rien d\'inscrit pour l\'instant.\n' }; return { o: AIDEG };
};
C.help = C.man = (c, a) => a && a[0] ? { o: a[0] === 'guet' ? AIDEG : a[0] === 'nft' ? NFTM : a[0] === 'zeek-cut' ? 'cat conn.log | zeek-cut [-d] champ champ …\n  -d   ts en date lisible, heure locale     -m   ajoute la ligne des noms de champs\nLes noms des champs sont sur la ligne #fields du journal.\n' : `Pas de page complète ici. Essaie ${a[0]} avec les options vues dans le cours.\n` } : { o: `Fichiers  : ls cd pwd cat head tail cp mv rm mkdir touch nano diff comm sha256sum
Texte     : grep awk sed cut sort uniq wc jq tee echo printf
Sonde     : zeek-cut (man zeek-cut), suricata -T | -r capture -S règles -l dossier
Pare-feu  : sudo nft -c -f fichier, sudo nft -f fichier, sudo nft list ruleset (man nft)
Services  : sudo apache2ctl configtest, sudo systemctl …, sudo opencanaryd --restart, sudo rsyslogd -N1
Réseau    : curl nc ssh
Carnet    : guet (seul outil propre à Aurora ; man guet)
Toutes les commandes ne vont pas sur toutes les machines. Tab complète, nano fichier ouvre l'éditeur.
` };

// ================================================================== 9. adaptateur
const ctxDe = S => { const t = S.pile[S.pile.length - 1]; return { L: S.L, S, h: t.h, cwd: t.cwd, root: false }; };
const DICO = ['guet etat', 'guet note ', 'guet rejouer ', 'guet visite', 'sudo apache2ctl configtest', 'sudo systemctl reload apache2', 'sudo systemctl restart rsyslog', 'sudo nft list ruleset', 'sudo nft -c -f ', 'bash essais/rejouer.sh', 'suricata -T -S regles/aurora.rules', 'history', 'help'];
G.ENGINE = {
  api: X, noHelpKey: true,
  createLab: lab => { const L = X.creer(lab); if (L.n === 4) L.waf = { m: X.modLire(MODC, SETUP, AV, AP), rj: null, log: [], aud: false }; if (L.n === 7) L.pot = { nft: NFT7, conf: X.clone(CONF0), rsy: '', nftOn: false, loc: [], siem: [], vis: null }; return L; },
  snapshot: L => { const { R, ...o } = L; return JSON.stringify(o); },
  restore: (lab, s) => { const L = typeof s === 'string' ? JSON.parse(s) : X.clone(s); L.R = {}; return L; },
  session: (L, r) => { L.R[r] = { out: [] }; return { L, host: r, pile: [{ h: r, cwd: H }], vars: {}, hist: [], code: 0, noHelpKey: true }; },
  prompt: S => { const t = S.pile[S.pile.length - 1]; return `admin@${t.h}:${t.cwd === H ? '~' : t.cwd.startsWith(H + '/') ? '~' + t.cwd.slice(H.length) : t.cwd}$ `; },
  exec(S, line) {
    const l = String(line || '').trim(); if (!l) return { out: '' }; S.hist.push(l); if (l === 'clear') return { clear: true, out: '' }; if (l === 'exit' || l === 'logout') return { out: 'La session reste ouverte : change de machine avec les onglets du haut.' };
    S.L.now += 40e3; let r; try { r = lance(ctxDe(S), l); } catch (e) { if (!e || !e.m) throw e; S.code = 2; return { out: e.m }; }
    X.ev(S.L, 'cmd', { l: l.slice(0, 160), h: S.host, code: r.code }); const o = (r.o + r.e).replace(/\n$/, ''), n = o.split('\n'); return { out: n.length > 420 ? n.slice(0, 420).join('\n') + `\n[… ${n.length - 420} lignes de plus. Un humain ne lit pas ça : filtre avec grep, compte avec sort | uniq -c, ou limite avec head.]` : o };
  },
  writeText(S, file, value) { try { ecrire(ctxDe(S), file, value.endsWith('\n') || !value ? value : value + '\n'); } catch (e) { throw Error(e.m || e.message); } },
  complete(S, line) {
    const c = ctxDe(S), d = DICO.find(x => x.startsWith(line) && x !== line), m = /^(.*?)(\S*)$/.exec(line), w = m[2];
    if (m[1].trim() || /\//.test(w)) { const cut = w.lastIndexOf('/') + 1, dir = norm(c.cwd, w.slice(0, cut) || '.'), T = tree(c.L, c.h), pre = dir === '/' ? '/' : dir + '/', n = new Set(); Object.keys(T).forEach(k => { if (k.startsWith(pre)) { const s = k.slice(pre.length), e = s.split('/')[0]; if (e.startsWith(w.slice(cut)) && !(e[0] === '.' && !w.slice(cut))) n.add(e + (s.includes('/') ? '/' : '')); } }); if (/^(ssh|nc)\b/.test(m[1])) Object.keys(HOTES).forEach(k => { if (k.startsWith(w)) n.add(k); }); const v = [...n]; if (v.length) { let p = v[0]; v.forEach(x => { while (!x.startsWith(p)) p = p.slice(0, -1); }); if (p.length > w.length - cut) return m[1] + w.slice(0, cut) + p; if (v.length > 1 && !d) return null; } return d || null; }
    return d || Object.keys(C).filter(k => k.startsWith(w) && k !== w).sort((x, y) => x.length - y.length)[0] || null;
  },
  help: () => X._help(), classify: t => /^(bash: |\S+: .*(No such|denied|Read-only)|guet : |Error|AH00526|curl: \(|nc: |MAUVAIS|Job for|\[-\] )|CLIENT BLOQUÉ|<-- PASSÉE|\bPASSE$|est BON\./.test(t) ? 'err' : /^\[(inscrit|retiré)\]|^bien |^Syntax OK|successfully loaded|Tout est conforme|\bbloqué$/.test(t) ? 'okk' : /^#/.test(t) ? 'chg' : null,
  tabInfo: (L, r) => ({ ok: true, label: (HOTES[r] || {}).ip || '' }),
  consoles: L => [{ id: 'guet', label: 'Le Guet', url: X.URL + (L.ui.route || 'accueil'), mount: X.monter }],
};
X.URL = 'https://guet.aurora.local/'; X.HOTES = HOTES; X.MACHINES = MACHINES; X._help = () => C.help(null, []).o; X.commandes = C;
})(typeof window !== 'undefined' ? window : globalThis);

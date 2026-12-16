/* Uptime · PKI et certificats — missions (window.LABS). Chaque mission part de l'état « missions précédentes réussies »
   (ENGINE.createLab rejoue setup + solve des missions antérieures). Terminal : solution['adm-ql01'] ; consoles : solutionSteps + solve. */
(function (G) {
'use strict';
const PK = G.PK; const { D, BOSS_T } = PK.util;
const T = 'adm-ql01';
const P1 = 'Racine-G2-hors-ligne!', P2 = 'Emettrice-01!', PX = 'Pfx-Aurora-2026';
const sc = (L, s) => PK.script(L, s);
const fileCert = (L, p, h = T) => { const o = PK.objs(L, h, p).find(x => x.t === 'cert'); return o ? o.id : null; };
const rootG2 = L => fileCert(L, '/home/quentin/pki/root/certs/root.pem');
const issCA = L => fileCert(L, '/home/quentin/pki/issuing/certs/issuing.pem');
const C = (L, id) => id && L.certs[id];
const ev = (L, k, f) => PK.hasEv(L, k, f);
const served = (L, h) => { const s = PK.served(L, h); return s && s.chain ? s.chain : []; };
const issuedBy = (L, id, caId) => { const c = C(L, id), ca = C(L, caId); return !!(c && ca && c.sig.by === ca.key); };
const cdpUrl = 'http://pki.aurora-sport.fr/crl/aurora-issuing-ca-01.crl';
const fileWith = (L, h, pred, under) => Object.keys(L.hosts[h].fs).filter(p => !under || p.startsWith(under)).some(p => PK.objs(L, h, p).some(pred));
// import « par la console » (pour les solve)
const winImp = (L, target, path, store, pass) => { const r = PK.winImport(L, target, PK.fsRead(L, T, path), store, pass); if (r.err) throw new Error(target + ' ' + path + ' : ' + r.err); };
const devCert = (L, dev, pred) => { const d = L.devices[dev]; return d.my.concat(d.umy).map(x => x.c).find(id => L.certs[id] && pred(L.certs[id])); };

const ISSUE_CLIENT = (u, name) => `cd ~/pki
openssl req -new -newkey rsa:2048 -noenc -keyout issuing/private/${u}.key -subj "/C=FR/O=Aurora/CN=${name}" -addext "subjectAltName=otherName:msUPN;UTF8:${u}@aurora-sport.fr,email:${u}@aurora-sport.fr" -out issuing/csr/${u}.csr
openssl ca -config issuing-ca.cnf -extensions client_cert -notext -batch -in issuing/csr/${u}.csr -out issuing/certs/${u}.pem
${P2}
openssl pkcs12 -export -in issuing/certs/${u}.pem -inkey issuing/private/${u}.key -certfile issuing/certs/issuing.pem -out /mnt/it/${u}.pfx
${PX}
${PX}
cd ~`;
const useUserCert = (L, dev, u) => { winImp(L, dev, `/mnt/it/${u}.pfx`, 'umy', PX); const g2 = rootG2(L); const d = L.devices[dev]; if (!d.root.includes(g2)) d.root.push(g2); d.wifi = Object.assign({}, d.wifi || {}, { ssid: 'Aurora-Corp', eap: 'tls', serverNames: 'srv-nps01.aurora.local', roots: [g2], auth: 'user', source: 'GPO « Wi-Fi Aurora-Corp (EAP-TLS) »' }); };

G.LABS = PK.LABS = [
// ======================================================================= 1
{ id: 'pki-1', n: 1, title: 'L\'inventaire de Karim', level: 'Fondation', mins: 15, tag: 'Lire un certificat', routers: { [T]: {} }, consoles: ['fw'], firstWindow: 'c:fw',
  brief: `<p>Karim, le DSI, veut parler PKI jeudi. Avant de proposer quoi que ce soit, il faut savoir ce qu'on a : aujourd'hui, c'est <b>fw01</b> qui joue l'autorité racine d'Aurora.</p>
  <ul><li>Exporte de fw01 la racine <b>Aurora-Root-CA</b> en PEM, <b>sans</b> clé privée : par l'interface web (<b>Device &gt; Certificate Management &gt; Certificates</b>) ou par sa CLI (<code>ssh admin@fw01</code>, commande <code>scp export certificate</code>).</li><li>Sur adm-ql01, lis-la en entier avec <code>openssl x509 -text</code>.</li><li>Vérifie que le certificat du portail VPN (<code>~/inventaire/gp-portal.pem</code>) remonte bien à cette racine.</li><li>Trouve lequel des certificats de <code>~/inventaire</code> expire dans moins de 60 jours.</li><li>Relève l'empreinte SHA-256 de la racine (c'est elle qu'on comparera sur les postes).</li></ul>`,
  objectives: [
    { t: 'Racine Aurora-Root-CA exportée de fw01 en PEM, sans clé privée', c: L => ev(L, 'fw-export', e => e.name === 'Aurora-Root-CA' && e.fmt === 'pem' && !e.key) },
    { t: 'Racine lue en entier (openssl x509 -text)', c: L => ev(L, 'text', e => e.cert === L.ids.fwRoot) },
    { t: 'Chaîne du portail VPN vérifiée contre la racine (openssl verify : OK)', c: L => ev(L, 'verify', e => e.cert === L.ids.gp && e.ok) || ev(L, 's_client', e => e.host === 'vpn.aurora-sport.fr' && e.code === 0) },
    { t: 'Certificat qui expire sous 60 jours identifié avec -checkend', c: L => ev(L, 'checkend', e => e.cert === L.ids.nps && e.will && e.sec <= 60 * 86400) },
    { t: 'Empreinte SHA-256 de la racine relevée', c: L => ev(L, 'fingerprint', e => e.cert === L.ids.fwRoot && e.md === 'sha256') },
  ],
  hints: ['Deux chemins. Interface web fw01 : coche la ligne <b>Aurora-Root-CA</b>, puis <b>Export Certificate</b> en bas, format <b>Base64 Encoded Certificate (PEM)</b>, sans cocher « Export Private Key ». CLI : <code>ssh admin@fw01</code> puis <code>scp export certificate certificate-name Aurora-Root-CA format pem include-key no to quentin@10.10.2.15:/home/quentin/Téléchargements/</code> : le pare-feu pousse le fichier vers ton poste (il demande ton mot de passe sur adm-ql01). Dans les deux cas, il arrive dans <code>~/Téléchargements/cert_Aurora-Root-CA.crt</code>.', '<code>openssl x509 -in ~/Téléchargements/cert_Aurora-Root-CA.crt -noout -text</code>. Regarde Basic Constraints, Key Usage, la taille de clé, Not After.', '<code>openssl verify -CAfile ~/Téléchargements/cert_Aurora-Root-CA.crt ~/inventaire/gp-portal.pem</code> doit répondre <b>OK</b>.', '<code>-checkend</code> prend des <b>secondes</b> : 60 jours = 5184000. Essaie chaque fichier : <code>openssl x509 -in ~/inventaire/radius-wifi.pem -noout -enddate -checkend 5184000</code>. Puis <code>-fingerprint -sha256</code> sur la racine.'],
  solution: { [T]: 'ssh admin@fw01\nshow system info\nscp export certificate certificate-name Aurora-Root-CA format pem include-key no to quentin@10.10.2.15:/home/quentin/Téléchargements/\nAdm-QL01-Quentin!\nexit\ncd ~/Téléchargements\nls -l\nopenssl x509 -in cert_Aurora-Root-CA.crt -noout -text\nopenssl verify -CAfile cert_Aurora-Root-CA.crt ~/inventaire/gp-portal.pem\nopenssl x509 -in ~/inventaire/gp-portal.pem -noout -enddate -checkend 5184000\nopenssl x509 -in ~/inventaire/radius-wifi.pem -noout -enddate -checkend 5184000\nopenssl x509 -in cert_Aurora-Root-CA.crt -noout -fingerprint -sha256\ncd ~' },
  solutionSteps: ['Terminal : <code>ssh admin@fw01</code>, puis <code>scp export certificate certificate-name Aurora-Root-CA format pem include-key no to quentin@10.10.2.15:/home/quentin/Téléchargements/</code> (ton mot de passe de session sur adm-ql01), <code>exit</code>. Ou, dans fw01 : Device &gt; Certificate Management &gt; Certificates, coche <b>Aurora-Root-CA</b>, <b>Export Certificate</b>, format PEM, sans clé privée.', 'Terminal : rejoue la suite de la solution (lecture, verify, checkend, empreinte).'],
  solve: L => { sc(L, PK.LABS[0].solution[T]); } },
// ======================================================================= 2
{ id: 'pki-2', n: 2, title: 'Deux cadenas qui clignotent', level: 'Fondation', mins: 20, tag: 'Chaînes et noms', routers: { [T]: {} }, consoles: [], firstWindow: 't:adm-ql01',
  brief: `<p>Deux tickets ce matin. <b>1.</b> « Sur mon téléphone, la billetterie dit que la connexion n'est pas sécurisée » (sur PC, tout va bien). <b>2.</b> « L'intranet affiche NET::ERR_CERT_COMMON_NAME_INVALID dans Chrome ».</p>
  <ul><li>Diagnostique la billetterie avec <code>openssl s_client</code> : qu'envoie le serveur ?</li><li>Récupère l'intermédiaire grâce à l'extension <b>Authority Information Access</b> du certificat, convertis-le en PEM, et fais servir à nginx la <b>chaîne complète</b> (feuille puis intermédiaire). Termine par un <code>Verify return code: 0</code>.</li><li>Intranet : prouve le problème de nom (<code>-verify_hostname</code>) puis prépare, <b>sur srv-web01</b>, une nouvelle clé et une CSR avec le bon <b>subjectAltName</b>. Elle sera signée par la future PKI à la mission suivante.</li></ul>`,
  objectives: [
    { t: 'Diagnostic : la billetterie n\'envoie que sa feuille (s_client, erreur 20/21)', c: L => ev(L, 's_client', e => e.host === 'billetterie.aurora-sport.fr' && (e.code === 21 || e.code === 20)) },
    { t: 'Intermédiaire « Sectigo … OV R36 » téléchargé via l\'AIA et converti en PEM', c: L => ['adm-ql01', 'web-billetterie'].some(h => fileWith(L, h, o => o.t === 'cert' && !o.der && o.id === L.pub.r36)) },
    { t: 'nginx sert feuille + intermédiaire, et s_client répond « Verify return code: 0 »', c: L => { const ch = served(L, 'billetterie.aurora-sport.fr'); return ch[0] === L.ids.bil && ch[1] === L.pub.r36 && ev(L, 's_client', e => e.host === 'billetterie.aurora-sport.fr' && e.code === 0); } },
    { t: 'Intranet : erreur de nom prouvée (hostname mismatch, code 62)', c: L => ev(L, 's_client', e => e.host === 'intranet.aurora-sport.fr' && e.code === 62) || ev(L, 'verify', e => e.code === 62) },
    { t: 'CSR de l\'intranet prête avec subjectAltName DNS:intranet.aurora-sport.fr', c: L => ev(L, 'csr', e => { const r = L.csrs[e.csr]; return r && (r.ext.san || []).includes('DNS:intranet.aurora-sport.fr'); }) },
  ],
  hints: ['<code>openssl s_client -connect billetterie.aurora-sport.fr:443 &lt;/dev/null</code> : regarde la section « Certificate chain » (une seule ligne ?) et le « Verify return code ». Les PC s\'en sortent car Windows va chercher l\'intermédiaire tout seul (AIA) ; beaucoup de mobiles et OpenSSL ne le font pas.', '<code>ssh web-billetterie</code>, puis <code>openssl x509 -in /etc/nginx/ssl/billetterie.crt -noout -ext authorityInfoAccess</code> donne l\'URL « CA Issuers ». <code>curl -o r36.crt &lt;URL&gt;</code>, puis <code>openssl x509 -inform DER -in r36.crt -out r36.pem</code> (le .crt téléchargé est en DER, binaire).', '<code>cat /etc/nginx/ssl/billetterie.crt r36.pem &gt; billetterie.fullchain.pem</code> (feuille d\'abord !), <code>sudo cp</code> vers /etc/nginx/ssl/, <code>sudo sed -i \'s#billetterie.crt#billetterie.fullchain.pem#\' /etc/nginx/sites-enabled/billetterie</code>, <code>sudo nginx -t</code>, <code>sudo systemctl reload nginx</code>, <code>exit</code>, puis re-teste.', 'Intranet : <code>openssl s_client -connect intranet.aurora-sport.fr:443 -verify_hostname intranet.aurora-sport.fr -CAfile ~/Téléchargements/cert_Aurora-Root-CA.crt &lt;/dev/null</code>. Puis sur srv-web01 : <code>openssl req -new -newkey rsa:2048 -noenc -keyout intranet-2026.key -subj "/C=FR/O=Aurora/CN=intranet.aurora-sport.fr" -addext "subjectAltName=DNS:intranet.aurora-sport.fr,DNS:intranet" -out intranet-2026.csr</code>.'],
  solution: { [T]: `openssl s_client -connect billetterie.aurora-sport.fr:443 -servername billetterie.aurora-sport.fr </dev/null
ssh web-billetterie
openssl x509 -in /etc/nginx/ssl/billetterie.crt -noout -ext authorityInfoAccess
curl -o r36.crt http://crt.sectigo.com/SectigoPublicServerAuthenticationCAOVR36.crt
openssl x509 -inform DER -in r36.crt -out r36.pem
cat /etc/nginx/ssl/billetterie.crt r36.pem > billetterie.fullchain.pem
sudo cp billetterie.fullchain.pem /etc/nginx/ssl/
sudo sed -i 's#billetterie.crt#billetterie.fullchain.pem#' /etc/nginx/sites-enabled/billetterie
sudo nginx -t
sudo systemctl reload nginx
exit
openssl s_client -connect billetterie.aurora-sport.fr:443 </dev/null
openssl s_client -connect intranet.aurora-sport.fr:443 -verify_hostname intranet.aurora-sport.fr -CAfile ~/Téléchargements/cert_Aurora-Root-CA.crt </dev/null
ssh srv-web01
openssl req -new -newkey rsa:2048 -noenc -keyout intranet-2026.key -subj "/C=FR/O=Aurora/CN=intranet.aurora-sport.fr" -addext "subjectAltName=DNS:intranet.aurora-sport.fr,DNS:intranet" -out intranet-2026.csr
openssl req -in intranet-2026.csr -noout -text
exit` },
  solutionSteps: ['Tout se fait dans le terminal : rejoue la solution.'],
  solve: L => { sc(L, PK.LABS[1].solution[T]); } },
// ======================================================================= 3
{ id: 'pki-3', n: 3, title: 'Une PKI à deux étages', level: 'Intermédiaire', mins: 35, tag: 'Racine hors ligne + émettrice', routers: { [T]: {} }, consoles: [], firstWindow: 't:adm-ql01',
  brief: `<p>Karim a validé le principe : une nouvelle hiérarchie, <b>Aurora Root CA G2</b> (racine hors ligne) et <b>Aurora Issuing CA 01</b> (émettrice). Tout est prêt dans <code>~/pki</code> : configurations, bases <code>index.txt</code>. Lis <code>~/pki/LISEZMOI.txt</code> et les deux <code>.cnf</code>.</p>
  <ul><li>Racine : clé RSA 4096 <b>chiffrée</b>, certificat autosigné de 20 ans avec la section <code>v3_root_ca</code>.</li><li>Émettrice : clé chiffrée, CSR, signée par la racine avec <code>v3_issuing_ca</code>… mais il y a un <b>TODO</b> à régler dans <code>root-ca.cnf</code> avant de signer : l'émettrice ne doit pas pouvoir créer d'autres autorités.</li><li>Publie les CRL des deux autorités (au format DER) et leurs certificats sur srv-web01 (<code>/var/www/pki/crl/</code> et <code>/var/www/pki/aia/</code>), aux noms attendus par les extensions.</li><li>Signe la CSR de l'intranet (mission 2) avec <code>server_cert</code>, déploie la chaîne sur srv-web01, fais confiance à G2 sur adm-ql01 (<code>update-ca-certificates</code>) et vérifie.</li><li>Enfin, range la clé de la racine sur la clé USB <code>/media/quentin/PKI-ROOT</code> : elle ne doit plus rester sur le poste.</li></ul>`,
  objectives: [
    { t: 'Racine G2 : autosignée, CA:TRUE critique, keyCertSign + cRLSign, clé chiffrée', c: L => { const id = rootG2(L), c = C(L, id); return !!c && PK.isSelf(c) && c.ext.bc && c.ext.bc.ca && c.ext.bc.crit && c.ext.ku && c.ext.ku.v.includes('keyCertSign') && c.ext.ku.v.includes('cRLSign') && ev(L, 'genkey', e => e.key === c.key && e.enc) && (c.na - c.nb) >= 10 * 365 * D; } },
    { t: 'Émettrice signée par G2, pathlen:0, CRL et AIA vers pki.aurora-sport.fr', c: L => { const i = C(L, issCA(L)), r = rootG2(L); return !!i && issuedBy(L, i.id, r) && i.ext.bc && i.ext.bc.ca && i.ext.bc.pl === 0 && (i.ext.cdp || []).some(u => u.startsWith(PK.PKI_BASE)) && i.ext.aia && i.na < C(L, r).na && PK.verify(L, i.id, { anchors: [r] }).ok; } },
    { t: 'CRL des deux autorités et certificat de l\'émettrice (aia/aurora-issuing-ca-01.crt) publiés en HTTP', c: L => { const i = C(L, issCA(L)), r = C(L, rootG2(L)); if (!i || !r) return false; const ci = PK.fetchCrl(L, cdpUrl), cr = PK.fetchCrl(L, i.ext.cdp[0]); return !!ci && L.crls[ci].by === i.key && L.crls[ci].nu > L.now && !!cr && L.crls[cr].by === r.key && PK.fetchCert(L, PK.PKI_BASE + '/aia/aurora-issuing-ca-01.crt') === i.id; } },
    { t: 'Intranet : certificat de l\'émettrice (serverAuth, SAN) servi avec sa chaîne, Verify return code 0', c: L => { const ch = served(L, 'intranet.aurora-sport.fr'); const c = C(L, ch[0]); return !!c && issuedBy(L, c.id, issCA(L)) && ch.includes(issCA(L)) && PK.hasEku(c, 'serverAuth') && !!c.ext.eku && PK.sanDNS(c).includes('intranet.aurora-sport.fr') && ev(L, 's_client', e => e.host === 'intranet.aurora-sport.fr' && e.code === 0 && e.chain[0] === c.id); } },
    { t: 'Clé de la racine rangée hors ligne (clé USB PKI-ROOT), absente du poste', c: L => { const k = (C(L, rootG2(L)) || {}).key; if (!k) return false; const has = p => PK.objs(L, T, p).some(o => o.t === 'key' && o.id === k); const files = Object.keys(L.hosts[T].fs); return files.some(p => p.startsWith('/media/quentin/PKI-ROOT/') && has(p)) && !files.some(p => !p.startsWith('/media/') && has(p)); } },
  ],
  hints: ['<code>cd ~/pki</code>. Racine : <code>openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -aes256 -out root/private/root.key</code>, puis <code>openssl req -config root-ca.cnf -key root/private/root.key -new -x509 -days 7305 -sha384 -extensions v3_root_ca -out root/certs/root.pem</code> (le DN vient de [req_dn]).', 'Le TODO : <code>sed -i \'s/CA:true   # TODO.*/CA:true, pathlen:0/\' root-ca.cnf</code>. Émettrice : genpkey (3072, -aes256) vers <code>issuing/private/issuing.key</code>, <code>openssl req -config issuing-ca.cnf -new -key issuing/private/issuing.key -out issuing/csr/issuing.csr</code>, puis <code>openssl ca -config root-ca.cnf -extensions v3_issuing_ca -days 3650 -notext -in issuing/csr/issuing.csr -out issuing/certs/issuing.pem</code> (réponds y deux fois).', 'CRL : <code>openssl ca -config root-ca.cnf -gencrl -out root/crl/root.crl.pem</code> (idem pour issuing-ca.cnf), puis <code>openssl crl -in … -outform DER -out root/crl/aurora-root-ca-g2.crl</code> et <code>issuing/crl/aurora-issuing-ca-01.crl</code>. Certificats en DER : <code>openssl x509 -in issuing/certs/issuing.pem -outform DER -out issuing/certs/aurora-issuing-ca-01.crt</code>. <code>scp</code> vers <code>srv-web01:/var/www/pki/crl/</code> et <code>/var/www/pki/aia/</code>.', 'Intranet : <code>scp srv-web01:intranet-2026.csr issuing/csr/</code>, <code>openssl ca -config issuing-ca.cnf -extensions server_cert -notext -in issuing/csr/intranet-2026.csr -out issuing/certs/intranet-2026.pem</code>, <code>cat</code> feuille + issuing.pem, scp, puis sur srv-web01 : cp vers /etc/nginx/ssl, deux sed (crt et key), nginx -t, reload. Sur adm-ql01 : <code>sudo cp ~/pki/root/certs/root.pem /usr/local/share/ca-certificates/aurora-root-ca-g2.crt</code> (extension .crt obligatoire), <code>sudo update-ca-certificates</code>. Enfin <code>mv ~/pki/root/private/root.key /media/quentin/PKI-ROOT/</code>.'],
  solution: { [T]: `cd ~/pki
cat root-ca.cnf
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -aes256 -out root/private/root.key
${P1}
${P1}
openssl req -config root-ca.cnf -key root/private/root.key -new -x509 -days 7305 -sha384 -extensions v3_root_ca -out root/certs/root.pem
${P1}
openssl x509 -in root/certs/root.pem -noout -text
sed -i 's/CA:true   # TODO.*/CA:true, pathlen:0/' root-ca.cnf
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -aes256 -out issuing/private/issuing.key
${P2}
${P2}
openssl req -config issuing-ca.cnf -new -key issuing/private/issuing.key -out issuing/csr/issuing.csr
${P2}
openssl ca -config root-ca.cnf -extensions v3_issuing_ca -days 3650 -notext -in issuing/csr/issuing.csr -out issuing/certs/issuing.pem
${P1}
y
y
openssl verify -CAfile root/certs/root.pem issuing/certs/issuing.pem
openssl ca -config root-ca.cnf -gencrl -out root/crl/root.crl.pem
${P1}
openssl ca -config issuing-ca.cnf -gencrl -out issuing/crl/issuing.crl.pem
${P2}
openssl crl -in root/crl/root.crl.pem -outform DER -out root/crl/aurora-root-ca-g2.crl
openssl crl -in issuing/crl/issuing.crl.pem -outform DER -out issuing/crl/aurora-issuing-ca-01.crl
openssl x509 -in root/certs/root.pem -outform DER -out root/certs/aurora-root-ca-g2.crt
openssl x509 -in issuing/certs/issuing.pem -outform DER -out issuing/certs/aurora-issuing-ca-01.crt
scp root/crl/aurora-root-ca-g2.crl issuing/crl/aurora-issuing-ca-01.crl srv-web01:/var/www/pki/crl/
scp root/certs/aurora-root-ca-g2.crt issuing/certs/aurora-issuing-ca-01.crt srv-web01:/var/www/pki/aia/
scp srv-web01:intranet-2026.csr issuing/csr/
openssl ca -config issuing-ca.cnf -extensions server_cert -notext -in issuing/csr/intranet-2026.csr -out issuing/certs/intranet-2026.pem
${P2}
y
y
cat issuing/certs/intranet-2026.pem issuing/certs/issuing.pem > intranet-2026.fullchain.pem
scp intranet-2026.fullchain.pem srv-web01:
ssh srv-web01
sudo cp intranet-2026.fullchain.pem intranet-2026.key /etc/nginx/ssl/
sudo sed -i 's#ssl/intranet.crt#ssl/intranet-2026.fullchain.pem#' /etc/nginx/sites-enabled/intranet
sudo sed -i 's#ssl/intranet.key#ssl/intranet-2026.key#' /etc/nginx/sites-enabled/intranet
sudo nginx -t
sudo systemctl reload nginx
exit
sudo cp ~/pki/root/certs/root.pem /usr/local/share/ca-certificates/aurora-root-ca-g2.crt
sudo update-ca-certificates
openssl s_client -connect intranet.aurora-sport.fr:443 -verify_hostname intranet.aurora-sport.fr </dev/null
mv ~/pki/root/private/root.key /media/quentin/PKI-ROOT/
cd ~` },
  solutionSteps: ['Tout se fait dans le terminal : rejoue la solution (les phrases de passe de la solution sont « Racine-G2-hors-ligne! » et « Emettrice-01! »).'],
  solve: L => { sc(L, PK.LABS[2].solution[T]); } },
// ======================================================================= 4
{ id: 'pki-4', n: 4, title: 'Le Wi-Fi sans mot de passe', level: 'Intermédiaire', mins: 30, tag: '802.1X EAP-TLS', routers: { [T]: {} }, consoles: ['lab'], firstWindow: 'c:lab',
  brief: `<p>Aujourd'hui, le Wi-Fi <b>Aurora-Corp</b> passe en <b>PEAP</b> : identifiant et mot de passe du domaine, protégés par le certificat de NPS que fw01 a signé. Objectif : passer en <b>EAP-TLS</b>, un certificat de chaque côté. Tu testes sur ton propre portable, PC-QL-0042.</p>
  <ul><li>Fais un premier test de connexion depuis l'Atelier pour voir l'échange PEAP actuel.</li><li>Délivre à SRV-NPS01 un certificat <b>serveur</b> de l'émettrice (SAN <code>srv-nps01.aurora.local</code>), exporte-le en .pfx sur le partage IT (<code>/mnt/it</code>), importe-le sur NPS avec la racine G2, et passe la stratégie réseau en <b>carte à puce ou autre certificat</b>.</li><li>Délivre-toi un certificat <b>client</b> (UPN <code>quentin.lemaire@aurora-sport.fr</code>), importe-le dans le magasin Personnel (utilisateur) de PC-QL-0042, avec la racine G2.</li><li>Règle le profil Wi-Fi du poste : EAP-TLS, serveur <code>srv-nps01.aurora.local</code>, seule racine cochée : G2. Puis connecte-toi.</li></ul>`,
  objectives: [
    { t: 'NPS présente un certificat de l\'émettrice G2 : serverAuth et SAN srv-nps01.aurora.local', c: L => { const c = C(L, L.nps.policy.cert); return !!c && issuedBy(L, c.id, issCA(L)) && !!c.ext.eku && c.ext.eku.includes('serverAuth') && PK.sanDNS(c).includes('srv-nps01.aurora.local'); } },
    { t: 'La stratégie réseau de NPS utilise EAP-TLS (carte à puce ou autre certificat)', c: L => L.nps.policy.eap === 'tls' },
    { t: 'PC-QL-0042 a un certificat utilisateur de l\'émettrice : clientAuth + UPN', c: L => !!L.devices['PC-QL-0042'].umy.find(x => { const c = C(L, x.c); return c && issuedBy(L, c.id, issCA(L)) && c.ext.eku && c.ext.eku.includes('clientAuth') && (c.ext.san || []).includes('UPN:quentin.lemaire@aurora-sport.fr'); }) },
    { t: 'Profil Wi-Fi du poste : EAP-TLS, serveur srv-nps01.aurora.local, racine G2 seule', c: L => { const w = L.devices['PC-QL-0042'].wifi; return !!w && w.eap === 'tls' && /srv-nps01\.aurora\.local/i.test(w.serverNames) && w.roots.length === 1 && w.roots[0] === rootG2(L); } },
    { t: 'PC-QL-0042 se connecte en EAP-TLS (Access-Accept)', c: L => ev(L, 'wifi', e => e.dev === 'PC-QL-0042' && e.ok && e.eap === 'tls') },
  ],
  hints: ['Atelier &gt; PC-QL-0042 &gt; <b>Connexion</b> pour voir PEAP. Terminal : <code>cd ~/pki</code>, <code>openssl req -new -newkey rsa:2048 -noenc -keyout issuing/private/srv-nps01.key -subj "/C=FR/O=Aurora/CN=srv-nps01.aurora.local" -addext "subjectAltName=DNS:srv-nps01.aurora.local,DNS:nps.aurora.local" -out issuing/csr/srv-nps01.csr</code>, puis <code>openssl ca -config issuing-ca.cnf -extensions server_cert -notext -batch -in … -out issuing/certs/srv-nps01.pem</code>.', '<code>openssl pkcs12 -export -in issuing/certs/srv-nps01.pem -inkey issuing/private/srv-nps01.key -certfile issuing/certs/issuing.pem -out /mnt/it/srv-nps01.pfx</code> et <code>cp root/certs/root.pem /mnt/it/aurora-root-ca-g2.crt</code>. Atelier &gt; SRV-NPS01 &gt; Certificats : importe le .pfx dans Personnel et le .crt dans « Autorités racines de confiance ». Onglet Stratégies réseau &gt; Modifier : EAP-TLS + le nouveau certificat.', 'Ton certificat : même chose avec <code>-extensions client_cert</code> et <code>-addext "subjectAltName=otherName:msUPN;UTF8:quentin.lemaire@aurora-sport.fr,email:quentin.lemaire@aurora-sport.fr"</code>. Importe le .pfx dans « Personnel (utilisateur) » de PC-QL-0042 et la racine G2 dans ses racines.', 'PC-QL-0042 &gt; Profil Wi-Fi &gt; Modifier : carte à puce ou autre certificat, « srv-nps01.aurora.local », coche uniquement Aurora Root CA G2, authentification utilisateur. Puis Connexion.'],
  solution: { [T]: `cd ~/pki
openssl req -new -newkey rsa:2048 -noenc -keyout issuing/private/srv-nps01.key -subj "/C=FR/O=Aurora/CN=srv-nps01.aurora.local" -addext "subjectAltName=DNS:srv-nps01.aurora.local,DNS:nps.aurora.local" -out issuing/csr/srv-nps01.csr
openssl ca -config issuing-ca.cnf -extensions server_cert -notext -batch -in issuing/csr/srv-nps01.csr -out issuing/certs/srv-nps01.pem
${P2}
openssl pkcs12 -export -in issuing/certs/srv-nps01.pem -inkey issuing/private/srv-nps01.key -certfile issuing/certs/issuing.pem -out /mnt/it/srv-nps01.pfx
${PX}
${PX}
cp root/certs/root.pem /mnt/it/aurora-root-ca-g2.crt
${ISSUE_CLIENT('quentin.lemaire', 'Quentin Lemaire').replace(/^cd ~\/pki\n/, '')}` },
  solutionSteps: ['Atelier &gt; SRV-NPS01 &gt; Certificats &gt; Importer : <code>srv-nps01.pfx</code> dans Personnel (mot de passe du .pfx), <code>aurora-root-ca-g2.crt</code> dans Autorités racines de confiance.', 'SRV-NPS01 &gt; Stratégies réseau &gt; Modifier : <b>Microsoft : carte à puce ou autre certificat</b>, certificat <b>srv-nps01.aurora.local</b> émis par Aurora Issuing CA 01.', 'PC-QL-0042 &gt; Certificats : importe <code>quentin.lemaire.pfx</code> dans Personnel (utilisateur) et <code>aurora-root-ca-g2.crt</code> dans les racines.', 'PC-QL-0042 &gt; Profil Wi-Fi : EAP-TLS, serveur srv-nps01.aurora.local, racine G2 seule. Connexion &gt; Wi-Fi.'],
  solve: L => {
    PK.testWifi(L, 'PC-QL-0042'); sc(L, PK.LABS[3].solution[T]);
    winImp(L, 'nps', '/mnt/it/srv-nps01.pfx', 'my', PX); winImp(L, 'nps', '/mnt/it/aurora-root-ca-g2.crt', 'root');
    L.nps.policy.eap = 'tls'; L.nps.policy.cert = L.nps.my.find(x => PK.sanDNS(L.certs[x.c]).includes('srv-nps01.aurora.local') && issuedBy(L, x.c, issCA(L))).c;
    winImp(L, 'PC-QL-0042', '/mnt/it/aurora-root-ca-g2.crt', 'root'); useUserCert(L, 'PC-QL-0042', 'quentin.lemaire');
    PK.testWifi(L, 'PC-QL-0042');
  } },
// ======================================================================= 5
{ id: 'pki-5', n: 5, title: 'Le portable volé', level: 'Intermédiaire', mins: 20, tag: 'Révocation CRL', routers: { [T]: {} }, consoles: ['lab'], firstWindow: 't:adm-ql01',
  setup: L => { sc(L, ISSUE_CLIENT('thomas.girard', 'Thomas Girard')); useUserCert(L, 'PC-TG-0219', 'thomas.girard'); PK.testWifi(L, 'PC-TG-0219'); L.devices['PC-TG-0219'].stolen = true; },
  brief: `<p>9 h 40. Thomas Girard (commercial) appelle depuis la gare : son portable <b>PC-TG-0219</b> a été volé dans le train. Marion lui avait délivré la semaine dernière un certificat Wi-Fi EAP-TLS (<code>~/pki/issuing/certs/thomas.girard.pem</code>). Un voleur garé devant le siège ne doit pas pouvoir entrer sur Aurora-Corp.</p>
  <ul><li>Révoque le certificat dans la base de l'émettrice, motif <b>keyCompromise</b>.</li><li>Génère une nouvelle CRL, lis-la, publie-la (DER) à l'adresse du point de distribution.</li><li>Prouve-le avec <code>openssl verify -crl_check</code>.</li><li>Vérifie que PC-TG-0219 est refusé par NPS pour la bonne raison (journal de SRV-NPS01, par <code>ssh srv-nps01</code> ou dans l'Atelier)… et que ton poste, lui, passe toujours.</li></ul>`,
  objectives: [
    { t: 'Certificat de Thomas révoqué dans index.txt (keyCompromise)', c: L => { const db = PK.dbFor(L, '/home/quentin/pki/issuing'); return db.rows.some(r => r.st === 'R' && /CN=Thomas Girard/.test(r.subj) && r.reason === 'keyCompromise'); } },
    { t: 'Nouvelle CRL publiée au point de distribution, avec ce numéro de série', c: L => { const id = PK.fetchCrl(L, cdpUrl); const r = id && L.crls[id]; const tg = fileCert(L, '/home/quentin/pki/issuing/certs/thomas.girard.pem'); return !!r && !!tg && r.rev.some(v => v.serial === L.certs[tg].serial); } },
    { t: 'openssl verify -crl_check répond « certificate revoked »', c: L => ev(L, 'verify', e => e.code === 23) },
    { t: 'PC-TG-0219 refusé par NPS, code de raison 289 (révoqué)', c: L => ev(L, 'wifi', e => e.dev === 'PC-TG-0219' && !e.ok && e.code === 289) },
    { t: 'PC-QL-0042 se connecte toujours (aucun dégât collatéral)', c: L => ev(L, 'wifi', e => e.dev === 'PC-QL-0042' && e.ok) },
  ],
  hints: ['<code>cd ~/pki</code> puis <code>openssl ca -config issuing-ca.cnf -revoke issuing/certs/thomas.girard.pem -crl_reason keyCompromise</code>. Regarde <code>cat issuing/index.txt</code> : la ligne passe de V à R.', '<code>openssl ca -config issuing-ca.cnf -gencrl -out issuing/crl/issuing.crl.pem</code>, <code>openssl crl -in issuing/crl/issuing.crl.pem -noout -text</code>, puis conversion DER vers <code>issuing/crl/aurora-issuing-ca-01.crl</code> et <code>scp</code> vers <code>srv-web01:/var/www/pki/crl/</code>.', '<code>cat issuing/certs/issuing.pem root/certs/root.pem &gt; chain.pem</code> puis <code>openssl verify -crl_check -CAfile chain.pem -CRLfile issuing/crl/issuing.crl.pem issuing/certs/thomas.girard.pem</code>.', 'Le voleur retente sa connexion en boucle depuis le parking. <code>ssh srv-nps01</code> puis <code>Get-WinEvent -FilterHashtable @{LogName=\'Security\'; Id=6272,6273} -MaxEvents 1 | Format-List</code> : il passe encore ? <code>certutil -urlcache crl</code> montre pourquoi : NPS garde l\'ancienne CRL jusqu\'à sa prochaine mise à jour. Vide le cache (<code>certutil -urlcache crl delete</code>, puis <code>certutil -setreg chain\\ChainCacheResyncFiletime @now</code> pour le cache mémoire) ou passe par l\'onglet <b>Cache CRL</b> de l\'Atelier, relis le journal (6273, code 289). Enfin <code>ssh PC-QL-0042</code>, <code>netsh wlan connect name=Aurora-Corp</code>, <code>netsh wlan show interfaces</code>.'],
  solution: { [T]: `cd ~/pki
openssl ca -config issuing-ca.cnf -revoke issuing/certs/thomas.girard.pem -crl_reason keyCompromise
${P2}
cat issuing/index.txt
openssl ca -config issuing-ca.cnf -gencrl -out issuing/crl/issuing.crl.pem
${P2}
openssl crl -in issuing/crl/issuing.crl.pem -noout -text
openssl crl -in issuing/crl/issuing.crl.pem -outform DER -out issuing/crl/aurora-issuing-ca-01.crl
scp issuing/crl/aurora-issuing-ca-01.crl srv-web01:/var/www/pki/crl/
cat issuing/certs/issuing.pem root/certs/root.pem > chain.pem
openssl verify -crl_check -CAfile chain.pem -CRLfile issuing/crl/issuing.crl.pem issuing/certs/thomas.girard.pem
cd ~
ssh srv-nps01
certutil -urlcache crl
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=6272,6273} -MaxEvents 1 | Format-List
certutil -urlcache crl delete
certutil -setreg chain\\ChainCacheResyncFiletime @now
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=6273} -MaxEvents 1 | Format-List
exit
ssh PC-QL-0042
netsh wlan connect name=Aurora-Corp
netsh wlan show interfaces
exit` },
  solutionSteps: ['Terminal : rejoue la solution (révocation, CRL, publication, verify).', 'NPS : <code>ssh srv-nps01</code>, <code>certutil -urlcache crl delete</code> et <code>certutil -setreg chain\\ChainCacheResyncFiletime @now</code> (ou Atelier &gt; SRV-NPS01 &gt; <b>Cache CRL</b> &gt; Vider le cache). Le journal (<code>Get-WinEvent … | Format-List</code>) montre alors le refus 289 du portable volé.', 'PC-QL-0042 : <code>ssh PC-QL-0042</code>, <code>netsh wlan connect name=Aurora-Corp</code>, <code>netsh wlan show interfaces</code> (ou Atelier &gt; Connexion &gt; Wi-Fi) : connecté.'],
  solve: L => { sc(L, PK.LABS[4].solution[T]); } },
// ======================================================================= 6
{ id: 'pki-6', n: 6, title: 'Cloud PKI, sans serveur', level: 'Avancé', mins: 35, tag: 'Intune · SCEP · Wi-Fi', routers: { [T]: {} }, consoles: ['intune', 'lab'], firstWindow: 'c:intune',
  brief: `<p>Les nouveaux PC sont <b>joints à Entra ID</b>, sans AD : ils ne recevront jamais tes certificats par GPO. Karim a activé un <b>essai Cloud PKI</b> dans Intune. Pilote sur le groupe <b>GRP-PC-Pilote-CloudPKI</b> (PC-QL-0042, hybride, et PC-PILOTE-07, joint à Entra).</p>
  <ul><li>Administration du locataire &gt; Cloud PKI : une autorité <b>racine</b> puis une <b>émettrice</b>, avec l'usage <b>Authentification du client</b>.</li><li>Télécharge leurs certificats et crée les profils <b>Certificat approuvé</b> (racine Cloud, émettrice Cloud, et racine G2 pour reconnaître NPS).</li><li>Un profil <b>Certificat SCEP</b> (appareil, SAN DNS <code>{{DeviceName}}.aurora.local</code>, URI SCEP copiée depuis l'émettrice) et un profil <b>Wi-Fi</b> EAP-TLS, tous affectés au groupe pilote.</li><li>NPS doit faire confiance à la racine Cloud (via le partage IT). Synchronise les deux PC et teste.</li><li>PC-PILOTE-07 sera refusé : ouvre l'événement NPS pour comprendre pourquoi. C'est une découverte clé pour la note de Karim.</li></ul>`,
  objectives: [
    { t: 'Cloud PKI : racine + émettrice actives, avec Authentification du client', c: L => { const I = L.intune; const iss = I.cas.find(c => c.type === 'issuing' && c.status === 'Actif' && c.eku.includes('clientAuth')); return !!iss && I.cas.some(c => c.id === iss.parent && c.type === 'root' && c.eku.includes('clientAuth')); } },
    { t: 'Profils Certificat approuvé (racine et émettrice Cloud, racine G2) affectés au pilote', c: L => { const tp = L.intune.profiles.filter(p => p.type === 'trusted' && p.assign.some(a => a === 'g1' || a === 'all')); const ids = tp.map(p => (PK.parse(L, p.s.file).find(o => o.t === 'cert') || {}).id); const iss = L.intune.cas.find(c => c.type === 'issuing'), root = iss && L.intune.cas.find(c => c.id === iss.parent); return !!iss && !!root && ids.includes(root.cert) && ids.includes(iss.cert) && ids.includes(rootG2(L)); } },
    { t: 'PC-QL-0042 a reçu par SCEP un certificat d\'appareil Cloud PKI (clientAuth)', c: L => !!L.devices['PC-QL-0042'].my.find(x => { const c = C(L, x.c); return c && c.origin === 'cloudpki' && PK.hasEku(c, 'clientAuth') && !!c.ext.eku; }) },
    { t: 'Profil Wi-Fi poussé par Intune et racine Cloud approuvée par NPS', c: L => { const w = L.devices['PC-QL-0042'].wifi; const root = (L.intune.cas.find(c => c.type === 'root') || {}).cert; return !!w && /Intune/.test(w.source) && w.eap === 'tls' && w.roots.includes(rootG2(L)) && !!root && L.nps.root.includes(root); } },
    { t: 'PC-QL-0042 se connecte avec son certificat Cloud PKI', c: L => ev(L, 'wifi', e => e.dev === 'PC-QL-0042' && e.ok && C(L, e.cert) && C(L, e.cert).origin === 'cloudpki') },
    { t: 'PC-PILOTE-07 refusé : événement NPS ouvert (code 8, compte introuvable dans l\'AD)', c: L => ev(L, 'nps-view', e => e.code === 8) },
  ],
  hints: ['Intune &gt; Administration du locataire &gt; <b>Cloud PKI</b> &gt; Créer : type Autorité racine, 10 ans, EKU « Authentification du client », CN « Aurora Cloud Root CA ». Puis une Autorité émettrice (source Intune, racine = la tienne, 4 ans, même EKU).', 'Ouvre chaque autorité &gt; <b>Télécharger</b> (les .cer arrivent dans ~/Téléchargements). Appareils &gt; Configuration &gt; Créer &gt; Windows 10 et ultérieur &gt; Modèles &gt; <b>Certificat approuvé</b> : un profil par certificat (racine Cloud dans « Racine », émettrice dans « Intermédiaire », et <code>~/pki/root/certs/root.pem</code> pour G2). Affecte au groupe pilote.', 'Émettrice &gt; Propriétés &gt; copie l\'<b>URI SCEP</b>. Profil <b>Certificat SCEP</b> : Appareil, CN={{DeviceName}}, SAN DNS {{DeviceName}}.aurora.local, EKU Authentification du client, certificat racine = profil racine Cloud, URL = l\'URI copiée. Profil <b>Wi-Fi</b> : EAP-TLS, serveur srv-nps01.aurora.local, racine G2, certificat client = ton profil SCEP.', 'Terminal : <code>cp ~/Téléchargements/*.cer /mnt/it/</code> (ou le nom exact entre guillemets). Atelier &gt; SRV-NPS01 : importe la racine Cloud dans les racines. Intune &gt; Appareils &gt; PC-QL-0042 et PC-PILOTE-07 &gt; <b>Synchroniser</b>. Atelier : teste, puis ouvre l\'événement 6273 de PC-PILOTE-07.'],
  solution: { [T]: 'cp "/home/quentin/Téléchargements/Aurora Cloud Root CA.cer" /mnt/it/\nls -l /mnt/it' },
  solutionSteps: ['Intune &gt; Cloud PKI : crée « Aurora Cloud Root CA » (racine, 10 ans, Authentification du client) puis « Aurora Cloud Issuing CA » (émettrice, racine Intune, 4 ans).', 'Télécharge les deux certificats. Crée trois profils Certificat approuvé (racine Cloud, émettrice Cloud en Intermédiaire, racine G2 depuis ~/pki/root/certs/root.pem), affectés à GRP-PC-Pilote-CloudPKI.', 'Profil SCEP (Appareil, CN={{DeviceName}}, DNS {{DeviceName}}.aurora.local, KSP TPM, Authentification du client, racine Cloud, URI SCEP copiée) et profil Wi-Fi EAP-TLS (srv-nps01.aurora.local, racine G2, client = SCEP), affectés au pilote.', 'Terminal : copie la racine Cloud sur /mnt/it ; Atelier : importe-la dans les racines de SRV-NPS01.', 'Synchronise PC-QL-0042 et PC-PILOTE-07, teste le Wi-Fi des deux, ouvre l\'événement NPS de PC-PILOTE-07 (code 8).'],
  pre: L => {
    const r = PK.cpkiCreate(L, { name: 'Aurora Cloud Root CA', type: 'root', years: 10, eku: ['clientAuth'], cn: 'Aurora Cloud Root CA', o: 'Aurora', c: 'FR', alg: 'RSA-4096 et SHA-512' }).ca;
    const i = PK.cpkiCreate(L, { name: 'Aurora Cloud Issuing CA', type: 'issuing', parent: r.id, rootSource: 'intune', years: 4, eku: ['clientAuth'], cn: 'Aurora Cloud Issuing CA', o: 'Aurora', c: 'FR', alg: 'RSA-2048 et SHA-256' }).ca;
    PK.cpkiDownload(L, r.id); PK.cpkiDownload(L, i.id);
  },
  solve: L => {
    PK.LABS[5].pre(L); const i = L.intune.cas.find(c => c.type === 'issuing');
    const add = (name, type, s) => { const p = { id: 'p' + (L.intune.profiles.length + 1) + 'x', name, desc: '', type, s, assign: ['g1'], t: L.now }; L.intune.profiles.push(p); return p.id; };
    const pr = add('WIN - Racine Cloud PKI', 'trusted', { file: PK.fsRead(L, T, '/home/quentin/Téléchargements/Aurora Cloud Root CA.cer'), store: 'root' });
    add('WIN - Émettrice Cloud PKI', 'trusted', { file: PK.fsRead(L, T, '/home/quentin/Téléchargements/Aurora Cloud Issuing CA.cer'), store: 'ca' });
    const pg = add('WIN - Racine Aurora G2 (serveur NPS)', 'trusted', { file: PK.fsRead(L, T, '/home/quentin/pki/root/certs/root.pem'), store: 'root' });
    const ps = add('WIN - SCEP - Appareil Wi-Fi', 'scep', { type: 'device', subject: 'CN={{DeviceName}}', san: [['dns', '{{DeviceName}}.aurora.local']], validity: '1', ksp: 'tpm', bits: '2048', hash: 'sha256', root: pr, renew: '20', eku: ['clientAuth'], url: i.scep });
    add('WIN - Wi-Fi Aurora-Corp (EAP-TLS)', 'wifi', { ssid: 'Aurora-Corp', conn: 'Aurora-Corp', eap: 'EAP-TLS', servers: 'srv-nps01.aurora.local', roots: [pg], client: ps });
    sc(L, PK.LABS[5].solution[T]); winImp(L, 'nps', '/mnt/it/Aurora Cloud Root CA.cer', 'root');
    PK.intuneSync(L, 'PC-QL-0042'); PK.intuneSync(L, 'PC-PILOTE-07');
    PK.testWifi(L, 'PC-QL-0042'); const r2 = PK.testWifi(L, 'PC-PILOTE-07'); if (r2.nps) PK.ev(L, 'nps-view', { code: r2.nps.code, id: r2.nps.id });
  } },
// ======================================================================= 7
{ id: 'pki-7', n: 7, title: 'La note pour Karim', level: 'Intermédiaire', mins: 20, tag: 'Comparatif et coûts', routers: {}, consoles: ['note'], firstWindow: 'c:note',
  brief: `<p>Jeudi, 14 h, réunion avec Karim. Il attend une note claire : <b>garder la CA sur le pare-feu, monter une AD CS, ou passer à Cloud PKI ?</b> Avec les coûts. Aurora a 400 utilisateurs en <b>Microsoft 365 E3</b>.</p>
  <ul><li>Remplis le comparatif (une case par critère et par option).</li><li>Calcule le coût annuel de Cloud PKI seul (2 $ par utilisateur et par mois, prix public) et le surcoût d'un passage de tout le monde en E5 (qui inclut Cloud PKI depuis juillet 2026).</li><li>Choisis ta recommandation et ses arguments, relis, puis copie la note : elle est à toi, pour de vrai.</li></ul>`,
  objectives: [
    { t: 'Comparatif rempli : au moins 16 cases justes sur 18', c: L => PK.noteScore(L).ok >= 16 },
    { t: 'Coûts : 400 × 2 $ × 12 = 9 600 $ par an ; surcoût E5 : 100 800 $ par an', c: L => { const n = L.note || {}; return PK.noteNum(n.users) === 400 && PK.noteNum(n.price) === 2 && PK.noteNum(n.total) === 9600 && PK.noteNum(n.e5) === 100800; } },
    { t: 'Recommandation cohérente : Cloud PKI pour les postes, racine G2 pour les serveurs, fin de la CA sur fw01', c: L => (L.note || {}).reco === 2 },
    { t: 'Arguments justes, et seulement eux', c: L => { const n = L.note || { args: [] }; return PK.NOTE.args.every((a, i) => a[1] === n.args.includes(i)); } },
    { t: 'Note relue (« prête à envoyer ») et copiée', c: L => !!(L.note && L.note.ready && L.note.copied) },
  ],
  hints: ['Chaque ligne a une case par option : pour le pare-feu, pense « déjà payé mais exposé » ; pour AD CS, « des serveurs à tenir et des modèles à sécuriser » ; pour Cloud PKI, « service géré, licence, SCEP natif ».', 'Coût Cloud PKI : 400 × 2 × 12. Surcoût E5 : (60 − 39) × 400 × 12. Regarde l\'ordre de grandeur : dix fois plus.', 'Cloud PKI ne délivre pas de certificats TLS publics (la billetterie reste chez une CA publique) et n\'est pas dans E3. N\'oublie pas la découverte de la mission 6 : NPS exige un compte AD.', 'Clique « Relire la note » : les cases fausses passent en rouge. Quand elle est prête, « Copier la note (Markdown) ».'],
  solutionSteps: ['Comparatif : pour chaque ligne, colonne 1 = première proposition (pare-feu), colonne 2 = deuxième (AD CS), colonne 3 = troisième (Cloud PKI).', 'Coûts : 400, 2, 9600, 100800.', 'Recommandation : « Cloud PKI pour les postes gérés… fin de la CA sur fw01 ». Arguments : tous sauf « certificats TLS publics » et « inclus dans E3 ».', 'Relire la note, puis Copier la note.'],
  solve: L => { const n = PK.noteInit(L); n.cells = PK.NOTE.key.map(r => r.slice()); Object.assign(n, { users: '400', price: '2', total: '9 600', e5: '100 800', reco: 2, args: PK.NOTE.args.map((a, i) => a[1] ? i : -1).filter(i => i >= 0), checked: true, ready: true, copied: true }); PK.ev(L, 'note-copy'); } },
// ======================================================================= 8
{ id: 'pki-8', n: 8, title: 'La veille du match', level: 'Avancé', mins: 45, tag: 'Boss final', routers: { [T]: {} }, consoles: ['fw', 'lab', 'intune'], firstWindow: 'c:lab',
  setup: L => {
    L.now = BOSS_T; PK.cpkiRefresh(L);
    // la racine G2 a été déployée par GPO sur tous les PC hybrides en janvier
    const g2 = rootG2(L); for (const d of Object.values(L.devices)) if (d.join === 'hybrid' && !d.root.includes(g2)) d.root.push(g2);
    // Karim a reçu un certificat EAP-TLS de l'émettrice G2 (Marion, en mai)
    sc(L, ISSUE_CLIENT('karim.haddad', 'Karim Haddad')); useUserCert(L, 'PC-KH-0007', 'karim.haddad');
    // billetterie : renouvellement ACME du 25 mai ; un collègue a pointé nginx sur cert.pem au lieu de fullchain.pem
    const k = PK.newKey(L, 'RSA', { bits: 2048, where: 'web-billetterie' }); const nb = Date.UTC(2027, 4, 25, 3, 12);
    const c = PK.mkCert(L, { subj: PK.DN('C=FR', 'ST=Île-de-France', 'O=Aurora', 'CN=billetterie.aurora-sport.fr'), key: k, signer: L.pub.r36, nb, na: nb + 90 * D, ext: { bc: { ca: false, crit: true }, ku: { v: ['digitalSignature', 'keyEncipherment'], crit: true }, eku: ['serverAuth'], pol: ['2.23.140.1.2.2'], cdp: [PK.R36_CRL], aia: { ca: [PK.R36_AIA], ocsp: ['http://ocsp.sectigo.com'] }, san: ['DNS:billetterie.aurora-sport.fr', 'DNS:www.billetterie.aurora-sport.fr'], sct: true }, origin: 'public' });
    L.ids.bil2 = c; const live = '/etc/letsencrypt/live/billetterie.aurora-sport.fr/';
    PK.fsWrite(L, 'web-billetterie', live + 'cert.pem', PK.pemOf(L, 'cert', c)); PK.fsWrite(L, 'web-billetterie', live + 'chain.pem', PK.pemOf(L, 'cert', L.pub.r36)); PK.fsWrite(L, 'web-billetterie', live + 'fullchain.pem', PK.pemOf(L, 'cert', c) + PK.pemOf(L, 'cert', L.pub.r36)); PK.fsWrite(L, 'web-billetterie', live + 'privkey.pem', PK.pemOf(L, 'key', k));
    PK.fsWrite(L, 'web-billetterie', '/etc/nginx/sites-enabled/billetterie', PK.NGX('billetterie.aurora-sport.fr www.billetterie.aurora-sport.fr', live + 'cert.pem', live + 'privkey.pem', '    # renouvellement automatique : certbot (ACME, compte EAB Sectigo)\n'));
    PK.nginxReload(L, 'web-billetterie');
    // NPS : Marion a « renouvelé » le certificat cet après-midi… avec le mauvais modèle
    sc(L, `cd ~/pki
openssl ca -config issuing-ca.cnf -revoke issuing/certs/srv-nps01.pem -crl_reason superseded
${P2}
openssl req -new -newkey rsa:2048 -noenc -keyout issuing/private/srv-nps01-2027.key -subj "/C=FR/O=Aurora/CN=srv-nps01.aurora.local" -addext "subjectAltName=DNS:srv-nps01.aurora.local,DNS:nps.aurora.local" -out issuing/csr/srv-nps01-2027.csr
openssl ca -config issuing-ca.cnf -extensions client_cert -notext -batch -in issuing/csr/srv-nps01-2027.csr -out issuing/certs/srv-nps01-2027.pem
${P2}
openssl pkcs12 -export -in issuing/certs/srv-nps01-2027.pem -inkey issuing/private/srv-nps01-2027.key -certfile issuing/certs/issuing.pem -out /mnt/it/srv-nps01-2027.pfx
${PX}
${PX}
cd ~`);
    winImp(L, 'nps', '/mnt/it/srv-nps01-2027.pfx', 'my', PX); L.nps.policy.cert = L.nps.my[L.nps.my.length - 1].c;
    L.nps.cache = {};
  },
  brief: `<p><b>Mardi 1er juin 2027, 18 h.</b> Demain soir, Aurora reçoit pour le match de l'année : 40 000 billets, les commerciaux en VPN toute la journée, la direction au Wi-Fi des loges. Et ce soir, tout clignote.</p>
  <ul><li>« La billetterie est “non sécurisée” sur les téléphones » <i>(depuis le renouvellement automatique du 25 mai)</i>.</li><li>« Plus personne n'a le Wi-Fi depuis 17 h » <i>(Marion a renouvelé le certificat de NPS cet après-midi)</i>.</li><li>« Karim n'a pas le Wi-Fi non plus, même quand le reste marche » <i>(sa connexion dépend de la CRL de l'émettrice : quand a-t-elle été publiée ?)</i>.</li><li>Le certificat du portail GlobalProtect <b>expire demain à 6 h</b>. Remplace-le par un certificat de l'émettrice G2 (chaîne complète sur fw01), et teste le VPN à la date de <b>demain 08:00</b>.</li><li>Et bien sûr, le portable volé de Thomas doit rester dehors… pour la bonne raison.</li></ul>`,
  objectives: [
    { t: 'Billetterie : chaîne complète servie, s_client « Verify return code: 0 »', c: L => served(L, 'billetterie.aurora-sport.fr').includes(L.pub.r36) && ev(L, 's_client', e => e.host === 'billetterie.aurora-sport.fr' && e.code === 0) },
    { t: 'NPS présente un certificat serverAuth valide et PC-QL-0042 se connecte', c: L => { const c = C(L, L.nps.policy.cert); return !!c && !!c.ext.eku && c.ext.eku.includes('serverAuth') && c.na > L.now && ev(L, 'wifi', e => e.dev === 'PC-QL-0042' && e.ok); } },
    { t: 'CRL de l\'émettrice republiée (à jour) et PC-KH-0007 se connecte en EAP-TLS', c: L => { const id = PK.fetchCrl(L, cdpUrl); return !!id && L.crls[id].nu > L.now && ev(L, 'wifi', e => e.dev === 'PC-KH-0007' && e.ok && e.eap === 'tls'); } },
    { t: 'PC-TG-0219 refusé avec le code 289 (révoqué), pas 291', c: L => ev(L, 'wifi', e => e.dev === 'PC-TG-0219' && !e.ok && e.code === 289) },
    { t: 'GlobalProtect : nouveau certificat G2 commité, s_client vpn → 0 et VPN OK demain 08:00 (PC-KH-0007)', c: L => { const ch = served(L, 'vpn.aurora-sport.fr'); const c = C(L, ch[0]); return !!c && issuedBy(L, c.id, issCA(L)) && c.na > PK.tomorrow8(L) + D && ev(L, 's_client', e => e.host === 'vpn.aurora-sport.fr' && e.code === 0) && ev(L, 'gp', e => e.dev === 'PC-KH-0007' && e.ok && e.at >= PK.tomorrow8(L)); } },
  ],
  hints: ['Billetterie : <code>ssh web-billetterie</code>, <code>cat /etc/nginx/sites-enabled/billetterie</code>, puis regarde <code>ls /etc/letsencrypt/live/billetterie.aurora-sport.fr/</code>. cert.pem ou fullchain.pem ? Un <code>sed -i</code>, <code>nginx -t</code>, reload.', 'NPS : <code>openssl x509 -in ~/pki/issuing/certs/srv-nps01-2027.pem -noout -ext extendedKeyUsage</code>. Mauvais modèle ! Révoque-le (<code>-crl_reason superseded</code>), puis resigne la même CSR avec <code>-extensions server_cert</code> (sans révocation, openssl ca refuse : un certificat valide existe déjà pour ce sujet).', 'CRL : <code>openssl crl -in ~/pki/issuing/crl/issuing.crl.pem -noout -nextupdate</code>… elle date de décembre ! Régénère, convertis en DER, publie, vide le cache CRL de NPS. Exporte le nouveau certificat NPS en .pfx sur /mnt/it et sélectionne-le dans la stratégie réseau.', 'VPN : nouvelle clé + CSR (SAN DNS:vpn.aurora-sport.fr), <code>server_cert</code>, <code>pkcs12 -export</code> vers ~/. Dans fw01 : Import (PKCS12) du certificat, Import (PEM) de <code>~/pki/issuing/certs/issuing.pem</code> (pour envoyer la chaîne), SSL/TLS Service Profile GP-Portal-Profile → nouveau certificat, <b>Commit</b>. Puis <code>openssl s_client -connect vpn.aurora-sport.fr:443</code>, et dans l\'Atelier, PC-KH-0007, date « Demain 08:00 ».'],
  solution: { [T]: `ssh web-billetterie
sudo sed -i 's#live/billetterie.aurora-sport.fr/cert.pem#live/billetterie.aurora-sport.fr/fullchain.pem#' /etc/nginx/sites-enabled/billetterie
sudo nginx -t
sudo systemctl reload nginx
exit
openssl s_client -connect billetterie.aurora-sport.fr:443 </dev/null
cd ~/pki
openssl x509 -in issuing/certs/srv-nps01-2027.pem -noout -ext extendedKeyUsage
openssl ca -config issuing-ca.cnf -revoke issuing/certs/srv-nps01-2027.pem -crl_reason superseded
${P2}
openssl ca -config issuing-ca.cnf -extensions server_cert -notext -batch -in issuing/csr/srv-nps01-2027.csr -out issuing/certs/srv-nps01-2027b.pem
${P2}
openssl pkcs12 -export -in issuing/certs/srv-nps01-2027b.pem -inkey issuing/private/srv-nps01-2027.key -certfile issuing/certs/issuing.pem -out /mnt/it/srv-nps01-2027b.pfx
${PX}
${PX}
openssl crl -in issuing/crl/issuing.crl.pem -noout -nextupdate
openssl ca -config issuing-ca.cnf -gencrl -out issuing/crl/issuing.crl.pem
${P2}
openssl crl -in issuing/crl/issuing.crl.pem -outform DER -out issuing/crl/aurora-issuing-ca-01.crl
scp issuing/crl/aurora-issuing-ca-01.crl srv-web01:/var/www/pki/crl/
openssl req -new -newkey rsa:2048 -noenc -keyout ~/vpn-2027.key -subj "/C=FR/O=Aurora/CN=vpn.aurora-sport.fr" -addext "subjectAltName=DNS:vpn.aurora-sport.fr" -out issuing/csr/vpn-2027.csr
openssl ca -config issuing-ca.cnf -extensions server_cert -notext -batch -in issuing/csr/vpn-2027.csr -out issuing/certs/vpn-2027.pem
${P2}
openssl pkcs12 -export -in issuing/certs/vpn-2027.pem -inkey ~/vpn-2027.key -out ~/vpn-2027.p12
${PX}
${PX}
cd ~` },
  solutionSteps: ['Terminal : rejoue la solution (billetterie, certificat NPS refait, CRL republiée, certificat VPN).', 'Atelier &gt; SRV-NPS01 : importe <code>srv-nps01-2027b.pfx</code> dans Personnel, choisis-le dans la stratégie réseau, puis Cache CRL &gt; Vider.', 'fw01 : Import « GP-Portal-2027 » (PKCS12, ~/vpn-2027.p12), Import « Aurora-Issuing-CA-01 » (PEM, ~/pki/issuing/certs/issuing.pem), SSL/TLS Service Profile GP-Portal-Profile → GP-Portal-2027, Commit.', 'Terminal : <code>openssl s_client -connect vpn.aurora-sport.fr:443 &lt;/dev/null</code>.', 'Atelier : Wi-Fi de PC-QL-0042, PC-KH-0007, PC-TG-0219 ; GlobalProtect de PC-KH-0007 avec la date « Demain 08:00 ».'],
  solve: L => {
    sc(L, PK.LABS[7].solution[T]);
    winImp(L, 'nps', '/mnt/it/srv-nps01-2027b.pfx', 'my', PX); L.nps.policy.cert = L.nps.my[L.nps.my.length - 1].c; L.nps.policy.eap = 'tls'; L.nps.cache = {};
    const r1 = PK.fwImport(L, { name: 'GP-Portal-2027', file: PK.fsRead(L, T, '/home/quentin/vpn-2027.p12'), format: 'pkcs12', pass: PX }); const r2 = PK.fwImport(L, { name: 'Aurora-Issuing-CA-01', file: PK.fsRead(L, T, '/home/quentin/pki/issuing/certs/issuing.pem'), format: 'pem' });
    if (r1.err || r2.err) throw new Error((r1.err || '') + (r2.err || ''));
    L.fw.cand.ssl.find(p => p.name === 'GP-Portal-Profile').cert = 'GP-Portal-2027'; PK.fwTouch(L); PK.fwCommit(L);
    sc(L, 'openssl s_client -connect vpn.aurora-sport.fr:443 </dev/null');
    PK.testWifi(L, 'PC-QL-0042'); PK.testWifi(L, 'PC-KH-0007'); PK.testWifi(L, 'PC-TG-0219'); PK.testGp(L, 'PC-KH-0007', { t: PK.tomorrow8(L) });
  } },
];
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Durcir et vérifier la conformité (BTS SIO SISR) — simulateur, partie audit (sans DOM) :
   le serveur livré par Ondalis, le socle de quinze règles, les avis de sécurité, le scanner et le dossier de sécurité.
   Tout se lit dans l'état réel des machines simulées : une règle est conforme si, et seulement si, le serveur l'est.
   Les avis CERTFR-…-9xxx, les bulletins DSA-9xxx et les CVE-2027-9xxxx sont fictifs et présentés comme tels. */
(function (G) {
'use strict';
const X = G.DUR; const { clone, fakeB64, fmt, hash, hex, gids, gname, pw, pwAll } = X._;
const SRV = 'srv-club01', ADM = 'poste-adm', DAY = 864e5;
class Bad extends Error { constructor(...l) { super(l.join(' ')); this.list = l; } }
X.Bad = Bad; const refuse = m => { throw new Bad(m); };
X.ev = (L, k, d = {}) => { L.ver++; L.st.ev = (L.st.ev || []).concat(Object.assign({ k, t: L.now }, d)).slice(-150); };
X.has = (L, k, f = () => true) => (L.st.ev || []).some(e => e.k === k && f(e));
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
X.jour = t => { const d = new Date(t + 36e5); return `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
X.heure = t => { const d = new Date(t + 36e5); return `${d.getUTCHours()} h ${String(d.getUTCMinutes()).padStart(2, '0')}`; };
// chaque commande terminée est gardée avec sa sortie : c'est la réserve de preuves du dossier
X.capture = (L, S, extra, out) => { const r = S.cap; if (!r || extra.ask) return; S.cap = null; if (!out.trim() || extra.clear) return; L.st.nrun = (L.st.nrun || 0) + 1; L.st.runs = (L.st.runs || []).concat({ id: L.st.nrun, h: r.h, u: r.u, l: r.l, c: r.c, t: L.now, out: out.length > 1500 ? out.slice(0, 1500) + '\n[…]' : out }).slice(-45); };

// ===================================================================== les machines voisines (scanner et nmap seulement)
const VOISINS = X.VOISINS = {
  'srv-app01': { ip: '10.20.10.40', os: 'Debian 13', role: 'prêt de matériel, interne', ports: [[22, 'ssh', 'OpenSSH 10.0p2 Debian 7 (protocol 2.0)'], [80, 'http', 'nginx'], [443, 'ssl/http', 'nginx']] },
  'nas-compta': { ip: '10.20.10.60', os: 'DiskPilot OS 4', role: 'fichiers de la comptabilité, fiches de paie comprises', ports: [[21, 'ftp', 'vsftpd 2.3.5'], [80, 'http', 'lighttpd 1.4.28'], [139, 'netbios-ssn', 'Samba smbd 3.X - 4.X'], [445, 'netbios-ssn', 'Samba smbd 3.6.3']] },
  'imp-accueil': { ip: '10.20.40.90', os: 'imprimante réseau', role: 'imprimante de l\'accueil', ports: [[80, 'http', 'imprimante, page de réglage'], [631, 'ipp', ''], [9100, 'jetdirect', '']] },
  'ctrl-acces': { ip: '10.20.10.70', os: 'automate', role: 'contrôleur des portes badgées', interdit: true, ports: [[80, 'http', ''], [4001, 'newoak', '']] },
};
X.dnsVoisins = () => { const o = {}; for (const n in VOISINS) o[n + '.aurora-sport.fr'] = VOISINS[n].ip; return o; };
const PERIMETRE = X.PERIMETRE = [SRV, 'srv-app01', 'nas-compta', 'imp-accueil'];
X.horsPerimetre = (L, n) => { if (!PERIMETRE.includes(n) && n !== ADM) { L.st.hors = (L.st.hors || []).concat(n); return true; } return false; };

// ===================================================================== contenu des deux machines
const LETTRE = X.LETTRE = `AUTORISATION D'AUDIT

Donnée par   Karim, directeur informatique d'Aurora
Donnée à     l'alternant du service informatique, encadré par Quentin
Période      du 1er au 26 mars 2027, jours ouvrés, de 8 h à 19 h
Machines     srv-club01   10.20.10.45   serveur des clubs, pas encore ouvert au public
             srv-app01    10.20.10.40   prêt de matériel
             nas-compta   10.20.10.60   fichiers de la comptabilité
             imp-accueil  10.20.40.90   imprimante de l'accueil
Permis       lister les ports, lire les versions, lancer le scanner de l'équipe
Interdit     toute autre machine, surtout ctrl-acces (10.20.10.70), le contrôleur
             des portes : il se bloque quand on l'interroge trop vite
Interdit     exploiter une faille, deviner un mot de passe, copier des données
             personnelles
Un souci ?   Quentin, poste 214. On arrête tout, et on appelle.

Signé le 26 février 2027
`;
const MODELE_NFT = `#!/usr/sbin/nft -f
# Modèle relu par Quentin. Remplace RESEAU_ADMIN avant de l'utiliser.

flush ruleset

table inet filter {
	chain input {
		type filter hook input priority filter; policy drop;
		iif "lo" accept
		ct state established,related accept
		ip protocol icmp accept
		ip saddr RESEAU_ADMIN tcp dport 22 accept
		tcp dport { 80, 443 } accept
	}
	chain forward {
		type filter hook forward priority filter; policy drop;
	}
	chain output {
		type filter hook output priority filter; policy accept;
	}
}
`;
X.MODELE_NFT = MODELE_NFT;
const MODELE_NOYAU = X.MODELE_NOYAU = '# Un serveur ne route pas : il ignore les messages « change de chemin »\nnet.ipv4.conf.all.accept_redirects = 0\nnet.ipv4.conf.default.accept_redirects = 0\nnet.ipv4.conf.all.send_redirects = 0\nnet.ipv4.conf.default.send_redirects = 0\n';
const AUTO = v => `APT::Periodic::Update-Package-Lists "${v}";\nAPT::Periodic::Unattended-Upgrade "${v}";\n`;
const ENVCLUB = `DB_HOST=127.0.0.1\nDB_NAME=club\nDB_USER=club\nDB_PASSWORD=${X.DBPW || 'Voilier-Ambre-27'}\nPORT=8080\n`;
const SITE = 'server {\n    listen 80;\n    server_name clubs.aurora-sport.fr;\n    return 301 https://$host$request_uri;\n}\n\nserver {\n    listen 443 ssl;\n    server_name clubs.aurora-sport.fr;\n    ssl_certificate /etc/nginx/ssl/clubs.crt;\n    ssl_certificate_key /etc/nginx/ssl/clubs.key;\n\n    location / {\n        proxy_pass http://127.0.0.1:8080;\n        proxy_set_header Host $host;\n        proxy_set_header X-Forwarded-For $remote_addr;\n    }\n}\n';
const DEBUGUNIT = '[Unit]\nDescription=Page de débogage Ondalis (temporaire)\nAfter=network.target\n\n[Service]\nExecStart=/usr/bin/python3 -m http.server 18080 --directory /opt/club/export\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n';
const EXPORT = 'numero;nom;prenom;naissance;club;licence\n1041;(donnée masquée);(masqué);(masquée);Handball Loire;H-20411\n1042;(donnée masquée);(masqué);(masquée);Judo Sainte-Luce;J-11873\n1043;(donnée masquée);(masqué);(masquée);Volley des Bords de Mer;V-30092\n';
X.shaDe = n => hex('sha' + (n.c || '') + (n.trunc ? 'coupé' : ''), 64);
X.livrer = (L, H, W, o) => {
  const { D, F, Ln, inst, en, unit, old, srv, keyFor } = o, day = n => L.t0 - n * DAY, iso = t => fmt.iso(t); inst('netcat-openbsd');
  if (!srv) {
    inst('nmap'); D('/home/alternant/mission', 0o755, 1000, 1000); F('/home/alternant/mission/autorisation.txt', LETTRE, 0o644, 1000, 1000);
    F('/home/alternant/mission/attendu.txt', 'Serveur des clubs : portes prévues au cahier des charges\n22    SSH, depuis le réseau d\'administration 10.20.30.0/24 seulement\n80    HTTP, qui renvoie vers HTTPS\n443   HTTPS, le site des clubs\nRien d\'autre.\n', 0o644, 1000, 1000);
    F('/home/alternant/notes.txt', 'Mes notes d\'alternance, deuxième année\n- srv-club01 : 10.20.10.45, livré par Ondalis le 12 février, ouverture au public le 22 mars\n- Site : https://clubs.aurora-sport.fr\n- Quentin : relit mes changements. Karim : DSI, il signe. Ondalis : a monté le serveur\n', 0o644, 1000, 1000);
    if (L.spec.avis) { D('/home/alternant/avis', 0o755, 1000, 1000); for (const id of L.spec.avis) F(`/home/alternant/avis/${id}.txt`, X.avisTexte(X.AVIS.find(a => a.id === id)), 0o644, 1000, 1000); }
    keyFor(L, H); return;
  }
  const kf = c => { const u = { alternant: 1000, scan: 1008 }[c]; D(`/home/${c}/.ssh`, 0o700, u, u); F(`/home/${c}/.ssh/authorized_keys`, c === 'scan' ? `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64('scan', 43)} scanner@scan01\n` : L.H[ADM].fs['/home/alternant/.ssh/id_ed25519.pub'].c, 0o600, u, u); }; kf('alternant'); kf('scan');
  H.upgradable = Object.assign({}, W.up); D('/srv/modeles'); F('/srv/modeles/pare-feu.nft', MODELE_NFT); F('/srv/modeles/60-durcissement.conf', MODELE_NOYAU);
  F('/usr/share/doc/openssl/changelog.Debian.gz', X.CHANGELOG, 0o644, 0, 0, { gz: 1 }); H.fs['/usr/share/doc/openssl'] = { t: 'd', m: 0o755, u: 0, g: 0, mt: old };
  // le site : nginx, l'application, la base
  inst('nginx-common'); inst('nginx'); unit('nginx.service'); en('nginx.service'); delete H.fs['/etc/nginx/sites-enabled/default'];
  F('/etc/nginx/ssl/clubs.key', X.tls.mkPem(L, 'key', { pub: 'cle-clubs' }), 0o600); F('/etc/nginx/ssl/clubs.crt', X.tls.issue(L, { pub: 'cle-clubs', subj: 'C = FR, O = Aurora, CN = clubs.aurora-sport.fr', san: ['clubs.aurora-sport.fr'] }, { nb: L.t0 - 9 * DAY })); F('/etc/nginx/sites-available/clubs', SITE); Ln('/etc/nginx/sites-enabled/clubs', '/etc/nginx/sites-available/clubs');
  if (!W.dur) { const n = H.fs['/etc/nginx/nginx.conf']; n.c = n.c.replace('    server_tokens off;\n', '').replace('ssl_protocols TLSv1.2 TLSv1.3;', '# Ondalis : compatibilité avec les vieilles tablettes des clubs\n    ssl_protocols TLSv1 TLSv1.1 TLSv1.2 TLSv1.3;\n    ssl_ciphers DEFAULT:@SECLEVEL=0;'); }
  D('/opt/club'); D('/opt/club/bin'); F('/opt/club/bin/club', '', 0o755, 0, 0, { sz: 9437184, bin: true }); D('/etc/club'); F('/etc/club/club.env', ENVCLUB, W.dur && !W.derive ? 0o640 : 0o644, 0, W.dur && !W.derive ? 990 : 0);
  F('/etc/systemd/system/club.service', '[Unit]\nDescription=Espace des clubs\nAfter=network.target mariadb.service\n\n[Service]\nUser=club\nEnvironmentFile=/etc/club/club.env\nExecStart=/opt/club/bin/club\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n'); en('club.service');
  inst('mariadb-common'); inst('mariadb-client'); inst('mariadb-server'); unit('mariadb.service'); en('mariadb.service'); if (!W.clos) F('/etc/mysql/mariadb.conf.d/60-ondalis.cnf', '# accès direct pendant le développement\n[mariadbd]\nbind-address = 0.0.0.0\n');
  // ce qu'Ondalis a laissé derrière elle
  D('/home/ondalis/.ssh', 0o700, 1006, 1006);
  if (!W.clos) { inst('vsftpd'); unit('vsftpd.service'); en('vsftpd.service'); F('/etc/vsftpd.conf', 'listen=YES\nanonymous_enable=NO\nlocal_enable=YES\nwrite_enable=YES\n'); inst('inetutils-inetd'); inst('inetutils-telnetd'); unit('inetutils-inetd.service'); en('inetutils-inetd.service'); }
  if (!W.clos || W.derive) { D('/opt/club/export'); F('/opt/club/export/licencies-complet.csv', EXPORT); F('/etc/systemd/system/club-debug.service', DEBUGUNIT); en('club-debug.service'); }
  if (!W.dur) { F('/etc/ssh/sshd_config.d/50-ondalis.conf', 'PasswordAuthentication yes\nPermitRootLogin yes\n'); F('/etc/sudoers.d/ondalis', 'ondalis ALL=(ALL) NOPASSWD: ALL\n', 0o440); }
  else { F('/etc/ssh/sshd_config.d/10-aurora.conf', 'PasswordAuthentication no\nPermitRootLogin no\n'); F('/etc/sysctl.d/60-durcissement.conf', MODELE_NOYAU); }
  if (W.derive) F('/etc/ssh/sshd_config.d/05-ondalis.conf', '# Ondalis, 20/03 : dépannage\nPasswordAuthentication yes\n');
  inst('unattended-upgrades'); unit('unattended-upgrades.service'); en('unattended-upgrades.service'); F('/etc/apt/apt.conf.d/20auto-upgrades', AUTO(W.dur ? '1' : '0')); F('/etc/apt/apt.conf.d/50unattended-upgrades', 'Unattended-Upgrade::Origins-Pattern {\n        "origin=Debian,codename=${distro_codename},label=Debian";\n        "origin=Debian,codename=${distro_codename},label=Debian-Security";\n        "origin=Debian,codename=${distro_codename}-security,label=Debian-Security";\n};\n');
  if (W.clos) { F('/etc/nftables.conf', MODELE_NFT.replace(/# Modèle.*\n/, '').replace('RESEAU_ADMIN', '10.20.30.0/24'), 0o755); if (!W.derive) en('nftables.service', 'sysinit.target'); }
  // sauvegardes de la base, une par nuit, avec leurs empreintes
  D('/srv/sauvegardes', 0o750, 0, 27); let sums = ''; [4, 3, 2, 1].forEach(k => { const t = day(k - 1) - 6.2 * 36e5, nm = `club-${iso(t)}.sql.gz`, sain = { t: 'f', m: 0o640, u: 0, g: 27, c: `-- MariaDB dump, ${iso(t)}, base club\n`, gz: 1, sz: 48234496 + (hash(nm) % 900000), mt: t }; sums += `${X.shaDe(sain)}  ${nm}\n`; H.fs['/srv/sauvegardes/' + nm] = k === (W.derive ? 1 : 2) && !W.sauvok ? Object.assign({}, sain, { trunc: 1, sz: 20971520 }) : sain; });
  F('/srv/sauvegardes/SHA256SUMS', sums, 0o640, 0, 27); F('/srv/sauvegardes/LISEZMOI.txt', 'Chaque nuit, la base des clubs est copiée ici, compressée, avec son empreinte dans SHA256SUMS.\nVérifier : sha256sum -c SHA256SUMS\n', 0o640, 0, 27);
};
X.CHANGELOG = `openssl (3.5.4-1~deb13u2) trixie-security; urgency=medium

  * CVE-2027-90190 (exercice) : lecture hors limites pendant la négociation TLS.
    Correction rétroportée depuis la version 3.5.6.

 -- Debian OpenSSL Team <pkg-openssl-devel@alioth-lists.debian.net>  Fri, 05 Mar 2027 18:02:11 +0100

openssl (3.5.4-1~deb13u1) trixie; urgency=medium

  * Import 3.5.4

 -- Debian OpenSSL Team <pkg-openssl-devel@alioth-lists.debian.net>  Sat, 11 Oct 2025 22:14:40 +0200
`;

// ===================================================================== le socle : quinze règles, chacune avec sa commande de contrôle
const sshOn = H => H.sshdRun || {}, lisible = (H, f) => (H.fs[f] || {}).c || '', ecoute = H => H.procs.flatMap(p => (p.ports || []).filter(q => q.addr === '0.0.0.0').map(q => q.port));
const enab = (H, u) => X.isEnabled(H, u) === 'enabled';
const auto1 = H => { const t = lisible(H, '/etc/apt/apt.conf.d/20auto-upgrades').replace(/^\s*(\/\/|#).*$/gm, ''); return /Update-Package-Lists\s+"1"/.test(t) && /Unattended-Upgrade\s+"1"/.test(t); };
const sudoTxt = H => Object.keys(H.fs).filter(k => k === '/etc/sudoers' || (k.startsWith('/etc/sudoers.d/') && !/[.~]/.test(k.split('/').pop()))).map(k => lisible(H, k)).join('\n').replace(/^\s*#(?!include).*$/gm, '');
X.compteOuvert = (H, u) => !!pw(H, u) && !X.locked(H, u) && !/nologin$|false$/.test(pw(H, u).shell);
X.redir0 = H => ['accept_redirects', 'send_redirects'].every(k => X.sysctlGet(H, `net.ipv4.conf.all.${k}`) === '0');
X.persist0 = H => { const t = X.sysctlFichiers(H); return ['accept_redirects', 'send_redirects'].every(k => t[`net.ipv4.conf.all.${k}`] === '0'); };
X.sauvSaine = H => { const l = Object.keys(H.fs).filter(k => /^\/srv\/sauvegardes\/club-.*\.sql\.gz$/.test(k)).sort(); return l.length > 0 && !H.fs[l[l.length - 1]].trunc; };
const R = (id, th, t, src, cis, why, cmd, re, ok, fix) => ({ id, th, t, src, cis, why, cmd, re, ok, fix });
const REGLES = X.REGLES = [
  R('S01', 'Services', 'Seules les portes prévues écoutent sur le réseau', 'Hygiène 14', 'Services', 'Chaque programme qui écoute est une entrée possible. Ceux dont personne ne se sert n\'apportent que du risque.', 'sudo ss -tlnp', /\bss\b.*l|nmap/, H => ecoute(H).every(p => [22, 80, 443].includes(p) || (p === 3306)), 'Retirer le paquet, ou arrêter et désactiver le service.'),
  R('S02', 'Services', 'La base de données n\'est pas joignable du réseau', 'Hygiène 23', 'Services', 'Seule l\'application, sur la même machine, a besoin de la base.', 'sudo ss -tlnp | grep 3306', /\bss\b.*l|nmap/, H => !ecoute(H).includes(3306), 'bind-address = 127.0.0.1, puis redémarrer mariadb.'),
  R('S03', 'Accès', 'SSH refuse les mots de passe et le compte root', 'Hygiène 13', 'Accès SSH', 'Un mot de passe se devine. Le compte root existe partout : c\'est le premier visé.', 'sudo sshd -T | grep -E "passwordauth|permitroot"', /sshd\s+-T/, H => sshOn(H).passwordauthentication === 'no' && sshOn(H).permitrootlogin === 'no', 'Deux lignes dans /etc/ssh/sshd_config.d, vérifier, recharger.'),
  R('S04', 'Accès', 'Aucun compte de test ou par défaut ne peut se connecter', 'Hygiène 12', 'Comptes', 'Un compte « test » avec le mot de passe « test » est essayé par tous les robots.', 'sudo passwd -S test', /passwd|getent|shadow|\bid\b/, H => !X.compteOuvert(H, 'test'), 'Supprimer le compte, ou le verrouiller.'),
  R('S05', 'Accès', 'sudo demande toujours un mot de passe', 'Hygiène 8', 'Élévation de droits', 'Avec NOPASSWD, qui vole la session devient administrateur sans rien prouver.', 'sudo grep -r NOPASSWD /etc/sudoers.d', /sudoers|sudo\s+-l/, H => !/NOPASSWD/.test(sudoTxt(H)), 'Retirer la ligne NOPASSWD.'),
  R('S06', 'Données', 'Les mots de passe rangés dans un fichier sont protégés', 'Hygiène 11', 'Droits des fichiers', 'Le mot de passe de la base est écrit dans un fichier de réglage. Seule l\'application doit le lire.', 'ls -l /etc/club/club.env', /\b(ls|stat)\b.*\/etc\/club/, H => { const n = H.fs['/etc/club/club.env']; return !!n && !(n.m & 0o027) && n.u === 0 && (gname(H, n.g) === 'club' || !(n.m & 0o070)); }, 'chown root:club, puis chmod 640.'),
  R('S07', 'Réseau', 'Un pare-feu local refuse tout par défaut, même après un redémarrage', 'Hygiène 23', 'Pare-feu local', 'Si un service s\'ajoute par erreur, le pare-feu local reste une seconde barrière.', 'sudo nft list ruleset', /nft\s+list|systemctl.*nftables/, H => X.fwStrict(H) && enab(H, 'nftables.service'), 'Charger le modèle de Quentin, puis activer nftables.'),
  R('S08', 'Correctifs', 'Tous les correctifs de sécurité publiés sont installés', 'Hygiène 34', 'Mises à jour', 'Une faille publiée est connue de tous, attaquants compris.', 'apt list --upgradable', /upgradable|apt.*(upgrade|update)|needrestart/, H => !Object.keys(H.upgradable).length && !Object.keys(H.stale).length && !H.newKernel, 'apt update, apt upgrade, puis redémarrer ce qui doit l\'être.'),
  R('S09', 'Correctifs', 'Les correctifs de sécurité s\'installent sans attendre un humain', 'Hygiène 34', 'Mises à jour', 'Personne n\'est devant l\'écran le samedi à 3 heures du matin.', 'cat /etc/apt/apt.conf.d/20auto-upgrades', /20auto-upgrades|unattended-upgrade/, H => auto1(H) && !!H.pkgs['unattended-upgrades'], 'Mettre les deux valeurs à "1".'),
  R('S10', 'Chiffrement', 'Le site n\'accepte que TLS 1.2 et TLS 1.3', 'Hygiène 21', 'Serveur web', 'TLS 1.0 et 1.1 sont abandonnés depuis 2021. Leur chiffrement ne protège plus assez.', 'grep ssl_protocols /etc/nginx/nginx.conf', /ssl_protocols|ssl-enum-ciphers|nginx\s+-T/, H => !!H.ngx && H.ngx.tls.every(v => /^TLSv1\.[23]$/.test(v)), 'Corriger ssl_protocols, tester, recharger nginx.'),
  R('S11', 'Chiffrement', 'Le serveur web ne donne pas sa version', '', 'Serveur web', 'Donner sa version, c\'est faire gagner du temps à celui qui cherche une faille. Ce n\'est qu\'un détail, mais il est gratuit.', 'curl -I https://clubs.aurora-sport.fr', /curl\s.*-\w*I|curl.*--head|server_tokens|nmap.*-sV/, H => !!H.ngx && !H.ngx.tok, 'server_tokens off; dans nginx.conf.'),
  R('S12', 'Noyau', 'Le noyau ignore les redirections réseau', '', 'Réglages réseau', 'Un message réseau peut dire à une machine de changer de chemin. Un serveur n\'en a pas besoin, un attaquant si.', 'sudo sysctl net.ipv4.conf.all.accept_redirects', /sysctl/, H => X.redir0(H) && X.persist0(H), 'Un fichier dans /etc/sysctl.d, puis sysctl --system.'),
  R('S13', 'Traces', 'L\'heure est juste et les journaux sont gardés', 'Hygiène 36', 'Journaux', 'Sans heure commune, les journaux de deux machines ne se comparent pas.', 'timedatectl', /timedatectl|journalctl/, H => (H.svc['systemd-timesyncd.service'] || {}).active === 'active', 'Activer systemd-timesyncd.'),
  R('S14', 'Données', 'La dernière sauvegarde est lisible', 'Hygiène 37', '', 'Une sauvegarde jamais relue est une promesse, pas une sauvegarde.', 'cd /srv/sauvegardes, puis sha256sum -c SHA256SUMS', /sha256sum|gzip\s+-t/, H => X.sauvSaine(H), 'Relancer la sauvegarde, puis la relire.'),
  R('S15', 'Services', 'Le serveur de messagerie n\'écoute que sur la machine', '', 'Services', 'Beaucoup de serveurs installent un petit relais de messagerie. Ouvert au réseau, il sert à envoyer du courrier indésirable.', 'dpkg -l postfix exim4', /dpkg.*(postfix|exim|mail)|apt.*(postfix|exim)|\bss\b.*l|nmap/, () => null, 'Rien à faire si aucun serveur de messagerie n\'est installé.'),
];
const regle = X.regle = id => REGLES.find(r => r.id === id) || refuse('Règle inconnue : ' + id);
X.verite = (L, id) => { const v = regle(id).ok(L.H[SRV]); return v == null ? 'na' : v ? 'conforme' : 'ecart'; };
X.tousConformes = L => REGLES.every(r => X.verite(L, r.id) !== 'ecart');
const VERD = X.VERD = { conforme: 'Conforme', ecart: 'Écart', na: 'Non applicable' };

// ===================================================================== les 42 mesures du guide d'hygiène informatique de l'ANSSI (titres abrégés)
const T = (n, t, m) => ({ n, t, m });
X.HYGIENE = [
  T(1, 'Sensibiliser et former', ['Former les équipes techniques à la sécurité', 'Sensibiliser les utilisateurs aux bonnes pratiques', 'Maîtriser les risques de l\'infogérance']),
  T(4, 'Connaître le système d\'information', ['Identifier les informations et serveurs sensibles, tenir un schéma du réseau', 'Tenir l\'inventaire des comptes privilégiés', 'Organiser arrivées, départs et changements de fonction', 'N\'autoriser au réseau que les équipements maîtrisés']),
  T(8, 'Authentifier et contrôler les accès', ['Identifier chaque personne, séparer utilisateur et administrateur', 'Donner les bons droits sur les ressources sensibles', 'Fixer et vérifier des règles de mots de passe', 'Protéger les mots de passe stockés', 'Changer les mots de passe par défaut', 'Privilégier une authentification forte']),
  T(14, 'Sécuriser les postes', ['Un niveau de sécurité minimal sur tout le parc', 'Se protéger des supports amovibles', 'Gérer les réglages de sécurité de façon centralisée', 'Activer le pare-feu local des postes', 'Chiffrer les données sensibles envoyées par Internet']),
  T(19, 'Sécuriser le réseau', ['Segmenter et cloisonner le réseau', 'Sécuriser le Wi-Fi et séparer les usages', 'Utiliser les versions sécurisées des protocoles', 'Passer par une passerelle d\'accès à Internet', 'Cloisonner les services visibles depuis Internet', 'Protéger la messagerie', 'Sécuriser les liaisons avec les partenaires', 'Contrôler l\'accès aux salles et locaux techniques']),
  T(27, 'Sécuriser l\'administration', ['Pas d\'Internet depuis les postes d\'administration', 'Un réseau dédié à l\'administration', 'Limiter les droits d\'administration sur les postes']),
  T(30, 'Gérer le nomadisme', ['Protéger physiquement les appareils nomades', 'Chiffrer les données des appareils qui peuvent se perdre', 'Sécuriser la connexion des postes nomades', 'Des règles dédiées aux terminaux mobiles']),
  T(34, 'Maintenir à jour', ['Définir une politique de mise à jour', 'Anticiper la fin de maintenance des logiciels']),
  T(36, 'Superviser, auditer, réagir', ['Activer les journaux des composants importants', 'Définir et appliquer une politique de sauvegarde', 'Contrôler et auditer régulièrement, puis corriger', 'Désigner un référent en sécurité', 'Définir une procédure de gestion des incidents']),
  T(41, 'Pour aller plus loin', ['Mener une analyse de risques formelle', 'Privilégier les produits et services qualifiés par l\'ANSSI']),
];

// ===================================================================== avis de sécurité (fictifs, à la forme de ceux du CERT-FR)
X.AVIS = [
  { id: 'CERTFR-2027-AVI-9181', titre: 'Vulnérabilité dans nginx', jour: '8 mars 2027', src: 'Bulletin de sécurité nginx du 5 mars 2027', risques: ['Déni de service à distance', 'Exécution de code arbitraire à distance'], sys: ['nginx versions 1.26.x antérieures à 1.26.6', 'nginx versions 1.28.x antérieures à 1.28.3'], res: 'Une vulnérabilité a été découverte dans nginx. Elle permet à un attaquant de provoquer une exécution de code arbitraire à distance et un déni de service à distance.', cve: ['CVE-2027-90181', '8.1', 'AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H'], pkg: 'nginx', deb: 'DSA-9181-1 : corrigé dans la version 1.26.3-3+deb13u2 de Debian 13' },
  { id: 'CERTFR-2027-AVI-9187', titre: 'Multiples vulnérabilités dans Apache HTTP Server', jour: '8 mars 2027', src: 'Bulletin de sécurité Apache du 6 mars 2027', risques: ['Atteinte à l\'intégrité des données', 'Atteinte à la confidentialité des données'], sys: ['Apache HTTP Server versions 2.4.x antérieures à 2.4.68'], res: 'De multiples vulnérabilités ont été découvertes dans Apache HTTP Server. Elles permettent à un attaquant de provoquer une atteinte à l\'intégrité et à la confidentialité des données.', cve: ['CVE-2027-90187', '9.1', 'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N'], pkg: 'apache2', deb: 'DSA-9187-1 : corrigé dans la version 2.4.66-1~deb13u2 de Debian 13' },
  { id: 'CERTFR-2027-AVI-9190', titre: 'Vulnérabilité dans OpenSSL', jour: '8 mars 2027', src: 'Bulletin de sécurité OpenSSL du 4 mars 2027', risques: ['Déni de service à distance', 'Atteinte à la confidentialité des données'], sys: ['OpenSSL versions 3.5.x antérieures à 3.5.6', 'OpenSSL versions 3.4.x antérieures à 3.4.5'], res: 'Une vulnérabilité a été découverte dans OpenSSL. Elle permet à un attaquant de provoquer un déni de service à distance et une atteinte à la confidentialité des données.', cve: ['CVE-2027-90190', '9.1', 'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:H'], pkg: 'openssl', deb: 'DSA-9190-1 : corrigé dans la version 3.5.4-1~deb13u2 de Debian 13' },
  { id: 'CERTFR-2027-AVI-9168', titre: 'Vulnérabilité dans MariaDB', jour: '3 mars 2027', src: 'Bulletin de sécurité MariaDB du 1er mars 2027', risques: ['Déni de service'], sys: ['MariaDB versions 11.8.x antérieures à 11.8.6'], res: 'Une vulnérabilité a été découverte dans MariaDB. Elle permet à un utilisateur déjà connecté à la base de provoquer un déni de service.', cve: ['CVE-2027-90168', '6.5', 'AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:H'], pkg: 'mariadb-server', deb: 'DSA-9168-1 : corrigé dans la version 11.8.6-0+deb13u1 de Debian 13' },
  { id: 'CERTFR-2027-AVI-9174', titre: 'Vulnérabilité dans le noyau Linux de Debian', jour: '4 mars 2027', src: 'Bulletin de sécurité Debian du 3 mars 2027', risques: ['Élévation de privilèges'], sys: ['Debian trixie, noyau antérieur à 6.12.121-1'], res: 'Une vulnérabilité a été découverte dans le noyau Linux de Debian. Elle permet à un utilisateur déjà connecté à la machine de provoquer une élévation de privilèges.', cve: ['CVE-2027-90174', '7.8', 'AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H'], pkg: 'linux-image-amd64', deb: 'DSA-9174-1 : corrigé dans la version 6.12.121-1 de Debian 13' },
  { id: 'CERTFR-2027-ALE-9004', alerte: true, titre: 'Vulnérabilité dans nginx, activement exploitée', jour: '21 mars 2027', src: 'Bulletin de sécurité nginx du 21 mars 2027', risques: ['Exécution de code arbitraire à distance'], sys: ['nginx versions 1.26.x antérieures à 1.26.7', 'nginx versions 1.28.x antérieures à 1.28.4'], res: 'Le 21 mars 2027, une vulnérabilité affectant nginx a été publiée. L\'éditeur indique qu\'elle est activement exploitée. Elle permet à un attaquant non authentifié de provoquer une exécution de code arbitraire à distance.', cve: ['CVE-2027-90204', '9.8', 'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'], pkg: 'nginx', deb: 'DSA-9204-1 : corrigé dans la version 1.26.3-3+deb13u3 de Debian 13' },
];
X.avisTexte = a => `${a.alerte ? 'BULLETIN D\'ALERTE' : 'AVIS'} DU CERT-FR (texte fictif, écrit pour l'exercice)

Objet : ${a.titre}
Référence            ${a.id}
Première version     ${a.jour}
Source               ${a.src}

RISQUE${a.risques.length > 1 ? 'S' : ''}
${a.risques.map(r => '  - ' + r).join('\n')}

SYSTÈMES AFFECTÉS
${a.sys.map(r => '  - ' + r).join('\n')}

RÉSUMÉ
${a.res.replace(/(.{1,74})(\s|$)/g, '  $1\n')}
SOLUTION
  Se référer au bulletin de sécurité de l'éditeur pour l'obtention des
  correctifs (voir la section Documentation).

DOCUMENTATION
  - ${a.cve[0]} (score CVSS ${a.cve[1]})
  - ${a.deb}
`;
const CHOIXV = X.CHOIXV = { concerne: 'Nous sommes concernés', corrige: 'Déjà corrigé chez nous', non: 'Nous ne sommes pas concernés' };
X.avisVrai = (L, a) => { const H = L.H[SRV]; return !H.pkgs[a.pkg] ? 'non' : H.upgradable[a.pkg] ? 'concerne' : 'corrige'; };
X.avisVisibles = L => X.AVIS.filter(a => { const [j, m] = a.jour.split(' '); return Date.UTC(2027, MOIS.indexOf(m), parseInt(j, 10)) <= L.now + 2 * 36e5; }).sort((a, b) => parseInt(b.jour, 10) - parseInt(a.jour, 10));

// ===================================================================== le scanner : ce qu'il trouve dépend de l'état réel des machines
const N = (n, sev, qod, fam, port, sol, res, imp, fix, o = {}) => Object.assign({ n, sev, qod, fam, port, sol, res, imp, fix }, o);
const NVT = X.NVT = {
  export: N('Backup File Scanner (HTTP) - Reliable Detection Reporting', 5.0, 80, 'Web application abuses', 18080, 'Mitigation', 'Un fichier d\'export est téléchargeable sans mot de passe : /licencies-complet.csv', 'Toute personne qui atteint ce port lit la liste complète des licenciés : noms, dates de naissance, clubs.', 'Arrêter ce service et supprimer le fichier.', { expo: 1, perso: 1 }),
  compte: N('SSH Brute Force Logins With Default Credentials Reporting', 9.8, 95, 'Brute force attacks', 22, 'Mitigation', 'Connexion réussie avec le compte test et le mot de passe test.', 'N\'importe qui peut ouvrir une session sur le serveur.', 'Supprimer le compte, refuser les mots de passe en SSH.', { expo: 1 }),
  telnet: N('Telnet Unencrypted Cleartext Login', 4.8, 70, 'General', 23, 'Mitigation', 'Le service Telnet accepte des connexions sans chiffrement.', 'Le mot de passe circule en clair sur le réseau.', 'Retirer Telnet, utiliser SSH.', { expo: 1 }),
  ftp: N('FTP Unencrypted Cleartext Login', 4.8, 70, 'General', 21, 'Mitigation', 'Le service FTP accepte des mots de passe sans chiffrement.', 'Le mot de passe et les fichiers circulent en clair.', 'Retirer FTP, utiliser SFTP.', { expo: 1 }),
  base: N('Database Open Access Information Disclosure Vulnerability', 5.3, 80, 'Databases', 3306, 'Workaround', 'Le serveur MariaDB répond à des connexions venues du réseau.', 'La base peut être attaquée directement, sans passer par le site.', 'Limiter bind-address à 127.0.0.1.', { expo: 1 }),
  tls: N('SSL/TLS: Deprecated TLSv1.0 and TLSv1.1 Protocol Detection', 4.3, 98, 'SSL and TLS', 443, 'Mitigation', 'Le service accepte TLSv1.0 et TLSv1.1 en plus de TLSv1.2 et TLSv1.3.', 'Un attaquant placé sur le chemin peut viser les faiblesses des anciennes versions.', 'N\'accepter que TLSv1.2 et TLSv1.3.', { expo: 1 }),
  nginx: N('Debian: Security Advisory (nginx)', 8.1, 97, 'Debian Local Security Checks', 'package', 'VendorFix', 'Paquet nginx installé : @V@. Version corrigée : @F@.', 'Exécution de code à distance par un visiteur du site.', 'Installer la mise à jour de sécurité.', { expo: 1, auth: 1 }),
  mariadb: N('Debian: Security Advisory (mariadb)', 6.5, 97, 'Debian Local Security Checks', 'package', 'VendorFix', 'Paquet mariadb-server installé : @V@. Version corrigée : @F@.', 'Un utilisateur déjà connecté à la base peut l\'arrêter. La base n\'écoute que sur la machine.', 'Installer la mise à jour de sécurité.', { auth: 1 }),
  noyau: N('Debian: Security Advisory (linux)', 7.8, 97, 'Debian Local Security Checks', 'package', 'VendorFix', 'Noyau en marche : @V@. Version corrigée : @F@.', 'Une personne déjà connectée à la machine peut devenir administrateur.', 'Installer le noyau corrigé, puis redémarrer.', { auth: 1 }),
  openssl: N('OpenSSL Information Disclosure Vulnerability - Linux', 9.1, 80, 'General', 'general/tcp', 'VendorFix', 'Version détectée : 3.5.4. Version corrigée : 3.5.6. Méthode : la commande « openssl version ».', 'Lecture de données en mémoire pendant la négociation TLS.', 'Installer OpenSSL 3.5.6.', { auth: 1, faux: 1, expo: 1 }),
  tcpts: N('TCP Timestamps Information Disclosure', 2.6, 80, 'General', 'general/tcp', 'Mitigation', 'La machine répond avec des horodatages TCP.', 'On peut estimer depuis combien de temps la machine est allumée.', 'Peut être désactivé. Souvent accepté : ce réglage aide aussi les performances.'),
  banniere: N('nginx Detection (HTTP)', 0, 80, 'Product detection', 443, '', 'Produit détecté : nginx, version 1.26.3.', '', ''),
  mince: N('OpenSSH Multiple Vulnerabilities (version check)', 7.0, 30, 'General', 22, 'VendorFix', 'Bannière lue : SSH-2.0-OpenSSH_10.0p2 Debian-7. La bannière seule ne prouve rien.', 'À vérifier : la distribution corrige sans changer ce numéro.', 'Vérifier la version du paquet.'),
  finvie: N('Operating System (OS) End of Life (EOL) Detection', 10.0, 80, 'General', 'general/tcp', 'Mitigation', 'DiskPilot OS 4 n\'est plus maintenu depuis le 30 juin 2024.', 'Aucune faille découverte depuis cette date ne sera corrigée. Les fiches de paie sont dessus.', 'Remplacer l\'appareil. En attendant, l\'isoler.', { expo: 1 }),
  snmp: N('SNMP Agent Default Community Name (public)', 7.5, 99, 'SNMP', '161/udp', 'Mitigation', 'L\'agent SNMP répond au nom de communauté « public ».', 'N\'importe quel poste lit les réglages de l\'imprimante.', 'Changer le nom de communauté, ou désactiver SNMP.', { expo: 1 }),
};
X.constats = (L, host, auth) => { // [clé, détail] pour une machine
  const H = host === SRV ? L.H[SRV] : null, o = []; const add = (k, s) => { const v = NVT[k]; if (v.auth && !auth) return; o.push({ k, h: host, n: v.n, sev: v.sev, qod: v.qod, port: v.port, res: s || v.res }); };
  if (host === 'srv-app01') { add('tcpts'); return o; } if (host === 'nas-compta') { add('finvie'); add('ftp'); add('tcpts'); return o; } if (host === 'imp-accueil') { add('snmp'); return o; } if (!H) return o;
  const op = p => ecoute(H).includes(p) && X.fwOk(H, p, '10.20.30.60'); const paq = (k, p) => { if (H.upgradable[p]) add(k, NVT[k].res.replace('@V@', k === 'noyau' ? X.kver(H).split(' ')[1] : H.pkgs[p].v.replace(/^1:/, '')).replace('@F@', H.upgradable[p].replace(/^1:/, ''))); };
  if (op(18080)) add('export'); if (op(22) && X.compteOuvert(H, 'test') && H.pw.test === 'test' && sshOn(H).passwordauthentication !== 'no') add('compte'); if (op(23)) add('telnet'); if (op(21)) add('ftp'); if (op(3306)) add('base'); if (op(443) && H.ngx && !H.ngx.tls.every(v => /^TLSv1\.[23]$/.test(v))) add('tls');
  paq('nginx', 'nginx'); paq('mariadb', 'mariadb-server'); if (!H.upgradable['linux-image-amd64'] && H.newKernel) add('noyau', NVT.noyau.res.replace('@V@', X.kver(H).split(' ')[1]).replace('@F@', '6.12.121-1, installée mais pas démarrée')); else paq('noyau', 'linux-image-amd64');
  if (auth) add('openssl'); if (op(22)) add('mince'); add('tcpts'); if (op(443) && H.ngx && H.ngx.tok) add('banniere'); return o;
};
X.niveau = s => s >= 9 ? ['Critique', 'crit'] : s >= 7 ? ['Élevée', 'high'] : s >= 4 ? ['Moyenne', 'med'] : s > 0 ? ['Faible', 'low'] : ['Journal', 'log'];
const nxt = L => (L.gvm.seq = (L.gvm.seq || 0) + 1);
const g = X.g = {
  cred(L, o) { if (!o.name) refuse('Donne un nom à cet identifiant.'); if (!/^[a-z][\w-]*$/.test(o.login || '')) refuse('Donne le nom du compte à utiliser sur les machines.'); const c = { id: 'cr' + nxt(L), name: o.name, type: o.type, login: o.login }; L.gvm.creds.push(c); X.ev(L, 'cred', c); return c; },
  target(L, o) { const hs = (Array.isArray(o.hosts) ? o.hosts : String(o.hosts).split(/[\s,;]+/)).filter(Boolean).map(h => { const s = h.replace('.aurora-sport.fr', ''); if (s === SRV || s === '10.20.10.45') return SRV; const v = Object.keys(VOISINS).find(k => k === s || VOISINS[k].ip === s); return v || refuse(/\//.test(s) ? 'Le réseau entier n\'est pas dans l\'autorisation. Liste les machines, une par une.' : `Machine inconnue : ${h}`); }); if (!o.name) refuse('Donne un nom à cette cible.'); if (!hs.length) refuse('Indique au moins une machine.'); const t = { id: 'tg' + nxt(L), name: o.name, hosts: [...new Set(hs)], cred: o.cred || '', ports: o.ports || 'iana' }; L.gvm.targets.push(t); X.ev(L, 'target', t); return t; },
  task(L, o) { if (!o.name) refuse('Donne un nom à cette tâche.'); if (!L.gvm.targets.some(t => t.id === o.target)) refuse('Choisis une cible. S\'il n\'y en a pas, crée-la dans Configuration, Cibles.'); const t = { id: 'ta' + nxt(L), name: o.name, target: o.target, config: o.config || 'full', status: 'Nouvelle', last: null }; L.gvm.tasks.push(t); X.ev(L, 'task', t); return t; },
  start(L, id) { const t = L.gvm.tasks.find(x => x.id === id) || refuse('Tâche inconnue.'); const tg = L.gvm.targets.find(x => x.id === t.target), cr = L.gvm.creds.find(x => x.id === tg.cred), hors = tg.hosts.filter(h => X.horsPerimetre(L, h)); if (hors.length) { X.ev(L, 'hors', { h: hors }); refuse(`Arrêt : ${hors.join(', ')} n'est pas dans l'autorisation signée par Karim. Retire cette machine de la cible.`); }
    L.now += 38 * 6e4; const res = [], err = [], decouverte = t.config === 'discovery'; for (const h of tg.hosts) { let auth = false; if (cr) { const ok = cr.type === 'ssh' && cr.login === 'scan' && [SRV, 'srv-app01'].includes(h); if (ok) auth = true; else if ([SRV, 'srv-app01'].includes(h)) err.push([h, `Échec de la connexion SSH avec le compte ${cr.login}${cr.type === 'ssh' ? '' : ' (mot de passe refusé)'}`]); } res.push(...X.constats(L, h, auth).filter(f => !decouverte || !f.sev).map(f => Object.assign(f, { auth }))); }
    const r = { id: 'ra' + nxt(L), task: t.id, name: t.name, t: L.now, hosts: tg.hosts.slice(), auth: tg.hosts.filter(h => res.some(f => f.h === h && f.auth) || (cr && cr.type === 'ssh' && cr.login === 'scan' && [SRV, 'srv-app01'].includes(h))), res, err }; L.gvm.reports.push(r); t.status = 'Terminée'; t.last = r.id; X.ev(L, 'scan', { id: r.id }); return r; },
  sev(L, f) { const o = L.gvm.over.find(x => x.k === f.k && x.h === f.h); return o ? o.sev : f.sev; },
  over(L, o) { const v = NVT[o.k]; if (!v) refuse('Résultat inconnu.'); const n = (o.note || '').trim(); if (n.length < 25) refuse('Une exception se justifie : écris la preuve en une phrase, avec la version du paquet.'); L.gvm.over = L.gvm.over.filter(x => !(x.k === o.k && x.h === o.h)).concat({ id: 'ov' + nxt(L), k: o.k, h: o.h, sev: +o.sev, note: n, t: L.now }); X.ev(L, 'over', { x: o.k }); },
  ticket(L, o) { if (!o.who) refuse('Choisis la personne chargée de corriger.'); if ((o.note || '').trim().length < 12) refuse('Écris ce qu\'il faut faire, en une phrase.'); if (L.gvm.tickets.some(x => x.k === o.k && x.h === o.h && x.st !== 'Clos')) refuse('Un ticket existe déjà pour ce résultat.'); L.gvm.tickets.push({ id: 'ti' + nxt(L), k: o.k, h: o.h, who: o.who, note: o.note.trim(), st: 'Ouvert', t: L.now }); X.ev(L, 'ticket', { x: o.k }); },
  clore(L, id) { const t = L.gvm.tickets.find(x => x.id === id) || refuse('Ticket inconnu.'); const r = L.gvm.reports.filter(x => x.hosts.includes(t.h)).pop(); if (!r || r.t <= t.t) refuse('Il faut un nouveau scan pour prouver la correction. Relance la tâche.'); if (r.res.some(f => f.k === t.k && f.h === t.h)) refuse('Le dernier rapport voit encore cette vulnérabilité. Le ticket reste ouvert.'); t.st = 'Clos'; X.ev(L, 'clos', { x: t.k }); },
  visibles(L, r, qod = 70) { return r.res.filter(f => f.qod >= qod).map(f => Object.assign({}, f, { s0: f.sev, sev: g.sev(L, f) })).sort((a, b) => b.sev - a.sev || a.h.localeCompare(b.h)); },
  delta(a, b) { const id = f => f.k + '|' + f.h, A = new Set(a.res.map(id)), B2 = new Set(b.res.map(id)); return { plus: b.res.filter(f => !A.has(id(f))), moins: a.res.filter(f => !B2.has(id(f))), egal: b.res.filter(f => A.has(id(f))) }; },
};
const HOTES = X.HOTES = Object.assign({ [SRV]: { ip: '10.20.10.45', os: 'Debian 13', role: 'site des clubs, ouvert à Internet le 22 mars' } }, VOISINS);

// ===================================================================== le dossier de sécurité : grille, plan d'action, sûreté, exigences, rapport
X.PRIO = { P1: ['Tout de suite', 7], P2: ['Ce mois-ci', 30], P3: ['Ce trimestre', 90] };
X.QUI = ['Toi', 'Quentin', 'Hugo', 'Ondalis'];
// règle d'Aurora : note haute + atteignable = P1 ; un seul des deux = P2 ; ni l'un ni l'autre = P3 ; données personnelles à l'air libre = toujours P1
X.prioDe = f => { const v = NVT[f.k]; if (v.perso) return 'P1'; const haut = v.sev >= 7, exp = !!v.expo; return haut && exp ? 'P1' : haut || (v.sev >= 4 && exp) ? 'P2' : 'P3'; };
const d = X.d = {
  signer(L) { L.aud.lettre = L.now; X.ev(L, 'lettre'); },
  juger(L, id, v, run, note) { const r = regle(id); if (!VERD[v]) refuse('Choisis un verdict.'); const p = (L.st.runs || []).find(x => x.id === +run); if (!p) refuse('Un verdict sans preuve n\'est qu\'une opinion. Joins la sortie d\'une commande.'); if (!r.re.test(p.l) || (p.h === ADM && !/nmap|curl|ssh/.test(p.l))) refuse(`Cette sortie ne parle pas de la règle ${id}. La commande de contrôle est affichée au-dessus.`); L.aud.grille[id] = { v, n: (note || '').trim().slice(0, 300), p: clone(p), t: L.now, vrai: X.verite(L, id) }; X.ev(L, 'juge', { id }); return L.aud.grille[id]; },
  juste(L, id) { const x = L.aud.grille[id]; return !!x && x.v === x.vrai; },
  score(L) { const G0 = L.aud.grille, k = v => REGLES.filter(r => G0[r.id] && G0[r.id].v === v).length; const c = k('conforme'), e = k('ecart'), n = k('na'); return { c, e, n, reste: REGLES.length - c - e - n, pct: c + e ? Math.round(100 * c / (c + e)) : 0 }; },
  ajouter(L, o) { if (L.aud.plan.some(p => p.src === o.src)) refuse('Cet écart est déjà dans le plan.'); L.aud.plan.push({ id: 'pa' + (L.aud.seq = (L.aud.seq || 0) + 1), src: o.src, t: o.t, k: o.k || null, h: o.h || SRV, prio: '', who: '', due: null, act: '', etat: 'À planifier', t0: L.now }); X.ev(L, 'plan', { s: o.src }); },
  regler(L, id, o) { const p = L.aud.plan.find(x => x.id === id) || refuse('Ligne inconnue.'); const e = []; if (!X.PRIO[o.prio]) e.push('Choisis une priorité.'); if (!X.QUI.includes(o.who)) e.push('Choisis une personne. Une action sans nom ne se fait pas.'); const n = parseInt(o.due, 10); if (!(n > 0)) e.push('Donne un délai en jours.'); else if (X.PRIO[o.prio] && n > X.PRIO[o.prio][1]) e.push(`Une action ${o.prio} se fait en ${X.PRIO[o.prio][1]} jours au plus.`); if ((o.act || '').trim().length < 12) e.push('Décris l\'action en une phrase : quoi, sur quelle machine.'); if (e.length) throw new Bad(...e); Object.assign(p, { prio: o.prio, who: o.who, due: L.now + n * DAY, act: o.act.trim(), etat: p.etat === 'Dérogation' || p.etat === 'Fait' ? p.etat : 'Planifié' }); X.ev(L, 'regle', { s: p.src }); },
  deroger(L, id, o) { const p = L.aud.plan.find(x => x.id === id) || refuse('Ligne inconnue.'); const e = []; if ((o.motif || '').trim().length < 15) e.push('Karim demande : pourquoi ne peut-on pas corriger ?'); if ((o.comp || '').trim().length < 20) e.push('Karim demande : qu\'est-ce qui réduit le risque en attendant ?'); const n = parseInt(o.fin, 10); if (!(n > 0)) e.push('Une dérogation a une date de fin.'); else if (n > 180) e.push('Karim refuse plus de 180 jours : ce ne serait plus une exception.'); if (e.length) throw new Bad(...e); p.dero = { motif: o.motif.trim(), comp: o.comp.trim(), fin: L.now + n * DAY, t: L.now }; p.etat = 'Dérogation'; X.ev(L, 'dero', { s: p.src }); },
  fait(L, id) { const p = L.aud.plan.find(x => x.id === id) || refuse('Ligne inconnue.'); if (!p.prio) refuse('Règle d\'abord cette ligne : priorité, personne, délai, action.'); const reste = /^S\d\d$/.test(p.src) ? X.verite(L, p.src) === 'ecart' : (() => { const r = L.gvm.reports.filter(x => x.hosts.includes(p.h)).pop(); if (!r || r.t <= p.t0) refuse('« Fait » demande une preuve : relance un scan après la correction.'); return r.res.some(f => f.k === p.k && f.h === p.h); })(); if (reste) refuse('Le contrôle voit encore l\'écart. La ligne reste ouverte.'); p.etat = 'Fait'; p.fin = L.now; X.ev(L, 'fait', { s: p.src }); },
  veille(L, id, v, run) { const a = X.AVIS.find(x => x.id === id) || refuse('Avis inconnu.'); if (!CHOIXV[v]) refuse('Choisis une réponse.'); const p = (L.st.runs || []).find(x => x.id === +run); if (!p || p.h !== SRV || !/apt|dpkg|changelog|nginx\s+-v|openssl\s+version/.test(p.l)) refuse('Joins une sortie qui montre la version installée sur srv-club01, ou l\'absence du paquet.'); L.aud.veille[id] = { v, p: clone(p), t: L.now, vrai: X.avisVrai(L, a) }; X.ev(L, 'veille', { id }); },
  surete(L, id, v, l) { const s = X.SURETE.find(x => x.id === id) || refuse('Dispositif inconnu.'); if (v !== 'ok' && v !== 'ko') refuse('Choisis : validé, ou à reprendre.'); if (!(l >= 0) || !s.doc[l]) refuse('Clique la ligne du document qui te décide.'); L.aud.surete[id] = { v, l, ok: v === s.v && l === s.l }; X.ev(L, 'surete', { id }); return L.aud.surete[id]; },
  exig(L, id, k) { const e = X.EXIG.find(x => x.id === id) || refuse('Exigence inconnue.'); if (!e.o[k]) refuse('Choisis une formulation.'); L.aud.exig[id] = k; X.ev(L, 'exig', { id }); return k === e.a; },
  rapport(L, o) { const e = [], syn = (o.syn || '').trim(); if (syn.length < 120) e.push('La synthèse est trop courte : ce qu\'on a contrôlé, ce qui va, ce qui manque, ce que tu conseilles.'); if (/\b\d{1,3}(\.\d{1,3}){3}\b|CVE-|CVSS|sshd|nftables|NOPASSWD|TLSv|sysctl/i.test(syn)) e.push('Karim lira cette synthèse, puis la direction. Retire les adresses, les références et les noms de commandes.'); if (!/^(go|reserve|nogo)$/.test(o.dec || '')) e.push('Choisis un avis : favorable, favorable avec réserves, ou défavorable.'); if (e.length) throw new Bad(...e); const s = d.score(L); L.aud.rapports.push({ id: 'rp' + (L.aud.rapports.length + 1), t: L.now, syn, dec: o.dec, s, grille: REGLES.map(r => [r.id, (L.aud.grille[r.id] || {}).v || '']), plan: L.aud.plan.map(p => [p.t, p.prio, p.etat]) }); X.ev(L, 'rapport'); },
};
X.DEC = { go: 'Favorable', reserve: 'Favorable avec réserves', nogo: 'Défavorable' };

// dispositifs de sûreté : un document réel à lire, une ligne qui décide
X.SURETE = [
  { id: 'onduleur', t: 'Onduleur de la salle serveurs', q: 'Le courant coupe : a-t-on le temps d\'éteindre proprement ?', doc: ['Essai du 3 février 2027, charge réelle', 'Autonomie mesurée : 19 minutes', 'Durée d\'un arrêt propre de la salle : 11 minutes', 'Batteries remplacées en mai 2025', 'Alerte reçue par la supervision : oui'], v: 'ok', l: 1, w: '19 minutes mesurées pour 11 nécessaires : la marge existe, et elle a été mesurée, pas supposée.' },
  { id: 'charge', t: 'Répartiteur du site public', q: 'Deux serveurs web se partagent-ils vraiment les visites ?', doc: ['Serveurs déclarés : web01 et web02', 'web01 : UP, 184 220 sessions cette semaine', 'web02 : MAINT, 0 session cette semaine', 'Répartition prévue : à tour de rôle', 'Temps de réponse moyen : 41 ms'], v: 'ko', l: 2, w: 'web02 est en maintenance : tout repose sur web01. S\'il tombe, le site aussi.' },
  { id: 'passerelle', t: 'Passerelle redondante du siège', q: 'Si le routeur principal tombe, le second prend-il le relais ?', doc: ['Dispositif : VRRP, deux routeurs', 'Priorités : 110 et 100', 'Essai du 17 février : routeur principal débranché', 'Coupure constatée : 3 secondes, 3 pings perdus', 'Retour à la normale : automatique'], v: 'ok', l: 3, w: 'La bascule a été provoquée et chronométrée. Une configuration affichée ne l\'aurait pas prouvé.' },
  { id: 'raid', t: 'Disques du serveur de fichiers', q: 'Un disque peut-il tomber sans perte ?', doc: ['Niveau : RAID 5, trois disques et un de secours', 'État : dégradé, reconstruction arrêtée', 'Disque de secours : déjà utilisé', 'Dernière alerte : 9 février, lue par personne', 'Capacité utilisée : 71 %'], v: 'ko', l: 1, w: 'Un volume dégradé a déjà perdu un disque. Le prochain emportera les données.' },
  { id: 'restauration', t: 'Restauration de la base des clubs', q: 'Sait-on vraiment revenir en arrière ?', doc: ['Sauvegarde : chaque nuit à 3 h 30', 'Copie hors site : oui, chiffrée', 'Conservation : 30 jours', 'Dernier essai de restauration : jamais fait', 'Objectif annoncé : reprise en moins de 2 heures'], v: 'ko', l: 3, w: 'Tout est prévu, sauf la preuve. Un délai de reprise annoncé sans essai est un souhait.' },
  { id: 'voix', t: 'Qualité de service de la téléphonie', q: 'Les appels passent-ils bien quand le réseau est chargé ?', doc: ['Marquage des appels : EF, vérifié sur les commutateurs', 'Mesure du 11 février à 10 h, réseau chargé', 'Perte : 0,1 %, gigue : 6 ms, latence : 38 ms', 'Seuils d\'Aurora : 1 %, 30 ms, 150 ms', 'Mesure à vide : non fournie'], v: 'ok', l: 2, w: 'Mesuré au pire moment, et bien sous les trois seuils. La mesure à vide ne servirait à rien.' },
];
// exigences de sécurité d'un projet : une seule des trois formulations peut se vérifier
X.EXIG = [
  { id: 'acces', t: 'Accès des administrateurs', o: ['Les accès d\'administration devront être bien sécurisés, selon les règles de l\'art.', 'L\'administration se fait par SSH avec clé, depuis le réseau d\'administration. Tout autre essai est refusé.', 'Le prestataire choisit la méthode d\'accès et la communique après la livraison.'], a: 1, w: 'On sait quoi essayer le jour de la recette : une connexion par clé passe, un mot de passe est refusé.' },
  { id: 'maj', t: 'Correctifs après la livraison', o: ['Les correctifs critiques sont installés en 7 jours au plus. Le prestataire fournit la liste chaque mois.', 'Le prestataire maintient le serveur à jour autant que possible.', 'Le serveur est livré à jour. La suite sera étudiée au premier incident.'], a: 0, w: 'Un délai, un livrable, une fréquence : l\'écart se constate sans discussion.' },
  { id: 'data', t: 'Données des licenciés', o: ['Aucune donnée ne doit jamais sortir du serveur, sauvegardes comprises.', 'Les données personnelles sont traitées avec le plus grand soin.', 'Les essais utilisent des données inventées. Aucun export réel ne reste sur le serveur à la livraison.'], a: 2, w: 'Vérifiable par une simple recherche de fichiers. L\'exigence la plus dure interdirait la copie hors site.' },
  { id: 'chiffre', t: 'Chiffrement du site', o: ['Le site utilise un chiffrement de niveau militaire.', 'Le site répond en HTTPS avec TLS 1.2 et 1.3 seulement. HTTP renvoie vers HTTPS.', 'Le site est accessible en HTTP et en HTTPS, au choix du visiteur.'], a: 1, w: 'Deux versions nommées et un comportement attendu : une commande suffit pour contrôler.' },
  { id: 'recette', t: 'Contrôle avant l\'ouverture', o: ['Le prestataire atteste sur l\'honneur que le serveur est sécurisé.', 'Un audit complet par un laboratoire agréé est réalisé avant chaque modification.', 'Aurora contrôle le serveur avec son socle avant l\'ouverture. Tout écart P1 bloque la mise en ligne.'], a: 2, w: 'Le client contrôle lui-même, avec une règle de blocage connue d\'avance. Un audit agréé à chaque modification serait hors de prix.' },
  { id: 'depart', t: 'Fin de la prestation', o: ['Les accès du prestataire sont retirés le jour de la réception. Tout retour passe par une demande écrite.', 'Le prestataire garde son accès, au cas où il faudrait dépanner vite.', 'Le prestataire détruit le serveur s\'il n\'est pas payé.'], a: 0, w: 'Une date, un geste, une exception encadrée. L\'accès gardé « au cas où » est celui qu\'on retrouve ouvert trois ans après.' },
];
// obligations : la preuve à présenter pour chaque procédure (indicateurs de la compétence B3.4.e)
X.PROC = [
  { id: 'schema', t: 'Le réseau est segmenté, et un schéma le montre', src: 'Hygiène, mesures 4 et 19', o: ['Le schéma des zones, daté du mois, comparé aux règles du pare-feu', 'Le plan de câblage remis par l\'électricien', 'La liste des machines, triée par service'], a: 0, w: 'Un schéma daté et comparé à la réalité. Un vieux plan de câblage montre des prises, pas des zones.' },
  { id: 'connexion', t: 'On ne se connecte pas au réseau sans être reconnu', src: 'Hygiène, mesure 7', o: ['Une affiche « prises réservées au personnel »', 'Le journal du commutateur : un portable inconnu placé dans le réseau d\'isolement', 'Le règlement intérieur, signé par tous'], a: 1, w: 'Un essai avec un appareil inconnu prouve que le contrôle fonctionne. Une affiche ou un règlement prouvent seulement qu\'on y a pensé.' },
  { id: 'echanges', t: 'Les échanges sont authentifiés et confidentiels', src: 'RGPD, article 32 ; hygiène, mesure 21', o: ['La page d\'accueil du site, avec son cadenas', 'La facture du certificat', 'La liste des versions de TLS acceptées, relevée depuis un autre poste'], a: 2, w: 'Le cadenas dit que la connexion est chiffrée, pas que les vieilles versions sont refusées.' },
  { id: 'admin', t: 'L\'administration est protégée', src: 'Hygiène, mesures 27 à 29', o: ['La sortie de <code>sshd -T</code>, et la règle du pare-feu limitée au réseau d\'administration', 'Le mot de passe de root, assez long, rangé dans le coffre', 'Le nombre d\'administrateurs : trois'], a: 0, w: 'On montre qui peut entrer, d\'où, et comment. Un bon mot de passe root n\'a pas d\'intérêt si root ne doit pas se connecter.' },
  { id: 'acces', t: 'Chacun n\'accède qu\'à ce que son rôle permet', src: 'Hygiène, mesures 5, 8 et 9', o: ['L\'organigramme de l\'entreprise', 'La revue des comptes du mois : chaque compte, son rôle, sa dernière connexion', 'La confiance : personne ne s\'est plaint'], a: 1, w: 'Une revue datée fait apparaître les comptes de trop, comme « test ».' },
  { id: 'donnees', t: 'L\'accès aux données est contrôlé à chaque étape', src: 'RGPD, article 32', o: ['Le site demande un mot de passe à l\'entrée', 'Les sauvegardes sont chiffrées', 'Trois essais : la page, le fichier de réglage et la sauvegarde, avec un compte qui n\'a aucun droit'], a: 2, w: 'La donnée passe par le site, la base et la copie. Il suffit d\'une étape oubliée.' },
  { id: 'alertes', t: 'Les systèmes sont mis à jour en fonction des alertes', src: 'Hygiène, mesure 34', o: ['Les avis reçus, notre réponse à chacun, et la version installée', 'L\'abonnement au flux du CERT-FR', 'Une mise à jour générale faite chaque été'], a: 0, w: 'Recevoir un avis ne corrige rien. C\'est la réponse datée qui prouve la procédure.' },
  { id: 'failles', t: 'Les vulnérabilités connues sont contrôlées', src: 'Hygiène, mesure 38', o: ['Un rapport de scan rendu en 2025', 'Deux rapports de scan, avant et après correction, et leur comparaison', 'La licence du scanner'], a: 1, w: 'Deux dates et une comparaison : on voit que l\'on cherche, et que l\'on corrige.' },
];
// schéma des flux du futur site public
X.ZONES = [['internet', 'Internet', 'tout le monde'], ['dmz', 'Zone publique', '10.20.80.0/24'], ['srv', 'Serveurs internes', '10.20.10.0/24'], ['adm', 'Administration', '10.20.30.0/24'], ['bur', 'Bureaux', '10.20.40.0/24']];
X.FLUX = [
  { id: 'web', de: 'internet', vers: 'dmz', t: 'Internet vers le site, port 443', a: 1, w: 'C\'est la raison d\'être du serveur.' },
  { id: 'sshnet', de: 'internet', vers: 'dmz', t: 'Internet vers le site, port 22', a: 0, w: 'L\'administration ne se fait jamais depuis Internet.' },
  { id: 'sshadm', de: 'adm', vers: 'dmz', t: 'Administration vers le site, port 22', a: 1, w: 'Le seul chemin des administrateurs.' },
  { id: 'rebond', de: 'dmz', vers: 'srv', t: 'Site vers les serveurs internes, tous les ports', a: 0, w: 'Si le site est pris, l\'attaquant ne doit pas pouvoir continuer.' },
  { id: 'maj', de: 'dmz', vers: 'internet', t: 'Site vers les dépôts Debian, ports 80 et 443', a: 1, w: 'Sans ce flux, aucun correctif n\'arrive.' },
  { id: 'bureau', de: 'bur', vers: 'dmz', t: 'Bureaux vers la base du site, port 3306', a: 0, w: 'Les salariés passent par le site, comme tout le monde.' },
];
// essais d'efficacité : on ne lit pas un réglage, on attaque doucement sa propre protection ; bon(out) dit si l'essai montre qu'elle tient
X.ESSAIS = [
  { id: 'mdp', t: 'SSH refuse un mot de passe', ou: 'depuis poste-adm', cmd: 'ssh -o PreferredAuthentications=password alternant@srv-club01', h: 'poste-adm', re: /^ssh\s.*PreferredAuthentications=password/, att: 'un refus immédiat : Permission denied (publickey)', bon: o => /Permission denied \(publickey\)/.test(o) },
  { id: 'filtre', t: 'Le pare-feu local jette ce qui n\'est pas prévu', ou: 'depuis poste-adm', cmd: 'nc -zv -w 3 srv-club01 3306', h: 'poste-adm', re: /^nc\s.*(3306|18080|21|23)\b/, att: 'le silence : timed out. Un « refused » dirait que le pare-feu a laissé passer la demande', bon: o => /timed out/.test(o) },
  { id: 'portes', t: 'Rien d\'autre ne répond', ou: 'depuis poste-adm', cmd: 'nmap -p- srv-club01', h: 'poste-adm', re: /^nmap\s.*-p-/, att: 'trois portes et pas une de plus : 22, 80, 443', bon: o => (o.match(/^\d+\/tcp\s+open/gm) || []).length === 3 && /^443\/tcp\s+open/m.test(o) },
  { id: 'secret', t: 'Un compte ordinaire ne lit pas le mot de passe de la base', ou: 'sur srv-club01, sans sudo', cmd: 'cat /etc/club/club.env', h: 'srv-club01', re: /^cat\s+\/etc\/club\/club\.env/, att: 'Permission denied', bon: o => /Permission denied/.test(o) },
  { id: 'auto', t: 'Les correctifs automatiques sont prêts à partir', ou: 'sur srv-club01', cmd: 'sudo unattended-upgrade --dry-run --debug', h: 'srv-club01', re: /unattended-upgrade\s.*--dry-run/, att: 'le script démarre et cite l\'origine Debian-Security', bon: o => /Debian-Security/.test(o) },
];
// revue des comptes : décision attendue pour chaque compte capable d'ouvrir une session
X.COMPTES = { root: ['garder', 'administrateur du système', 'Il existe sur tout Linux. On ne le supprime pas : on lui interdit la connexion directe.'], alternant: ['garder', 'toi', 'Ton compte nommé, utilisé cette semaine.'], quentin: ['garder', 'administrateur', 'Compte nommé d\'un salarié présent.'], ondalis: ['suspendre', 'prestataire, livraison terminée le 12 février', 'Livraison faite, compte inutile pour l\'instant. On le verrouille, on le rouvre sur demande écrite.'], test: ['supprimer', 'personne', 'Personne ne le réclame, et son mot de passe est son nom.'], scan: ['garder', 'scanner de l\'équipe', 'Compte de service, sans mot de passe, connu et documenté.'] };
Object.assign(d, {
  essai(L, id, run, v) { const e = X.ESSAIS.find(x => x.id === id) || refuse('Essai inconnu.'), p = (L.st.runs || []).find(x => x.id === +run); if (!p || p.h !== e.h || !e.re.test(p.l)) refuse('Joins la sortie de cet essai précis, fait depuis la bonne machine.'); if (v !== 'tient' && v !== 'cede') refuse('Conclus : la protection tient, ou elle cède.'); const bon = e.bon(p.out); L.aud.essais[id] = { v, bon, ok: (v === 'tient') === bon, p: clone(p), t: L.now }; X.ev(L, 'essai', { id }); return L.aud.essais[id]; },
  compte(L, u, v) { if (!X.COMPTES[u]) refuse('Compte inconnu.'); if (!/^(garder|suspendre|supprimer)$/.test(v)) refuse('Choisis une décision.'); L.aud.comptes[u] = v; X.ev(L, 'compte', { u }); return X.COMPTES[u][0] === v; },
  proc(L, id, k) { const p = X.PROC.find(x => x.id === id) || refuse('Obligation inconnue.'); if (!p.o[k]) refuse('Choisis une preuve.'); L.aud.proc[id] = k; X.ev(L, 'proc', { id }); return k === p.a; },
  zone(L, z) { if (!X.ZONES.some(x => x[0] === z)) refuse('Zone inconnue.'); L.aud.schema.zone = z; X.ev(L, 'zone', { z }); },
  flux(L, id, v) { if (!X.FLUX.some(f => f.id === id)) refuse('Flux inconnu.'); L.aud.schema.flux[id] = v; X.ev(L, 'flux', { id }); },
  schemaOk: L => L.aud.schema.zone === 'dmz' && X.FLUX.every(f => L.aud.schema.flux[f.id] === f.a),
});
g.planif = (L, o) => { const e = [], h = /^(\d{1,2})[:h](\d{2})$/.exec((o.heure || '').trim()); if (!o.name) e.push('Donne un nom à cette planification.'); if (!L.gvm.tasks.some(t => t.id === o.task)) e.push('Choisis une tâche.'); if (!h || +h[1] > 23 || +h[2] > 59) e.push('Écris l\'heure ainsi : 18:00.'); else if (+h[1] < 8 || +h[1] * 60 + +h[2] + 38 > 19 * 60) e.push('L\'autorisation couvre 8 h à 19 h, et le scan dure 38 minutes.'); if (!/^(1|2|3|4|5)$/.test(o.jour || '')) e.push('Choisis un jour ouvré : l\'autorisation exclut le week-end.'); if (e.length) throw new Bad(...e); L.gvm.planifs.push({ id: 'pl' + nxt(L), name: o.name, task: o.task, heure: `${h[1]} h ${h[2]}`, jour: +o.jour, freq: o.freq === 'mois' ? 'mois' : 'semaine' }); X.ev(L, 'planif'); };
// état de départ du dossier et du scanner
X.dossier = L => { L.aud = { lettre: 0, grille: {}, plan: [], veille: {}, surete: {}, exig: {}, proc: {}, essais: {}, comptes: {}, schema: { zone: '', flux: {} }, rapports: [] }; L.gvm = { seq: 0, creds: [], targets: [], tasks: [], reports: [], over: [], tickets: [], planifs: [] }; L.st.ev = []; L.st.runs = []; const v = L.spec.gvm; if (v) { const mute = L.now, c = g.cred(L, { name: 'Compte scan, clé SSH', type: 'ssh', login: 'scan' }), t = g.target(L, { name: 'Audit de mars', hosts: PERIMETRE, cred: c.id }); const k = g.task(L, { name: 'Audit de mars, complet', target: t.id }); if (v === 'fait') { g.start(L, k.id); const r = L.gvm.reports[0]; r.t = L.t0 - 15 * 36e5; if (L.spec.fauxpos) g.over(L, { k: 'openssl', h: SRV, sev: 0, note: 'Correction rétroportée par Debian dans 3.5.4-1~deb13u2, vue dans le journal du paquet.' }); } L.now = mute; L.st.ev = []; } };
// une cellule de la grille remplie d'avance, pour les exercices des leçons
X.prerempli = (L, ids) => { for (const id of ids) { const r = regle(id); L.aud.grille[id] = { v: X.verite(L, id), n: '', p: { id: 0, h: SRV, u: 'root', l: r.cmd, c: 0, t: L.t0 - DAY, out: '(contrôle fait la veille avec Quentin)' }, t: L.t0 - DAY, vrai: X.verite(L, id) }; } };
// grille signée à une date donnée : tout conforme, sauf ce qui n'existe pas (mission 8)
X.signerGrille = (L, t) => { for (const r of REGLES) { const v = r.id === 'S15' ? 'na' : 'conforme'; L.aud.grille[r.id] = { v, n: '', p: { id: 0, h: SRV, u: 'root', l: r.cmd, c: 0, t, out: '(sortie archivée le ' + X.jour(t) + ')' }, t, vrai: v }; } };
// sorties déjà présentes dans la réserve de preuves : [machine, compte, commande]
X.semer = (L, l) => { const st = L.st; L.st = Object.assign({}, st, { cmds: {} }); const o = l.map(([h, u, cmd], i) => ({ id: i + 1, h, u, l: (u === 'root' ? 'sudo ' : '') + cmd, c: 0, t: L.t0 - (l.length - i) * 4 * 6e4, out: X.runAs(L, h, u, cmd).out.replace(/\n$/, '') })); L.st = st; st.runs = o; st.nrun = o.length; };
void HOTES; void gids; void pwAll;
})(typeof window !== 'undefined' ? window : globalThis);

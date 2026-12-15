/* Uptime · Anatomie d'un rançongiciel — missions (window.LABS). Consoles : solutionSteps + solve(L, api). Tout est défensif. */
(function (G) {
'use strict';
const RW = G.RW; const { T, H, MIN } = RW.util;
const act = (L, op, a) => { try { return RW.act(L, op, a); } catch (e) { return null; } };
const ev = (L, tag, pred) => L.events.find(e => e._tag === tag && (!pred || pred(e)));
const flagged = L => L.inc.flagged.map(id => RW.ev(L, id)).filter(Boolean);
const tacs = L => new Set(flagged(L).map(e => RW.TAGTAC[e._tag]).filter(Boolean));
const F = L => L.inc.findings;
const parseFr = s => { const m = /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\D+(\d{1,2})[:h](\d{2})/.exec(String(s || '')); return m ? Date.UTC(+(m[3] || 2026), +m[2] - 1, +m[1], +m[4], +m[5]) : null; };
const acc = (L, s) => RW.acc(L, s);
const dev = (L, id) => RW.dev(L, id);
const HOSTS = ['SRV-MAINT01', 'SRV-ADM01', 'SRV-FICHIERS01', 'DC01', 'SRV-BACKUP01'];
const intact = L => !L.devices.some(d => d.off || d.reimaged) && !L.accounts.some(a => a.deleted);
const crisis = (L, k) => L.inc.crisis.some(c => c.k === k);

G.LABS = [
// ======================================================================= 1
{ id: 'rw-1', n: 1, title: 'L\'alerte de 3 h 47', level: 'Fondation', mins: 15, tag: 'Lire un incident', consoles: ['xdr'], start: { xdr: 'home' }, routers: {},
  brief: `<p>Samedi 21 novembre, 3 h 52. Ton téléphone d'astreinte sonne : la console <b>Vigie XDR</b> a ouvert un incident de gravité élevée, « rançongiciel sur plusieurs points de terminaison ». Il est 4 h 05 quand tu te connectes.</p>
  <p>Avant d'agir, tu dois <b>comprendre</b>. Prends l'incident en charge, lis les alertes, et construis la chronologie : quelles étapes de l'attaque ont laissé des traces, et depuis quand ?</p>
  <p>Méfie-toi des alertes déjà fermées : l'infogérant a peut-être classé trop vite.</p>`,
  objectives: [
    { t: 'L\'incident t\'est attribué et son statut est « En cours »', c: L => L.inc.assigned === 'adm-quentin' && L.inc.status === 'En cours' },
    { t: 'Il est classé « Vrai positif », détermination « Attaque en plusieurs étapes »', c: L => L.inc.classification === 'Vrai positif' && L.inc.determination === 'Attaque en plusieurs étapes' },
    { t: 'L\'alerte LSASS, fermée à tort comme faux positif, est rouverte et reclassée en vrai positif', c: L => { const a = L.alerts.find(x => x.id === 'da-lsass'); return a.status !== 'Résolue' && a.classification === 'Vrai positif'; } },
    { t: 'Chronologie : au moins 5 événements marqués, couvrant au moins 4 tactiques ATT&CK', c: L => flagged(L).length >= 5 && tacs(L).size >= 4 },
    { t: 'La chronologie contient le plus ancien signe d\'intrusion connu dans les alertes (vol d\'identifiants du 10/11) et le chiffrement', c: L => { const t = flagged(L).map(e => e._tag); return t.includes('lsass') && t.includes('encrypt'); } },
  ],
  hints: ['Incidents &gt; ouvre l\'incident &gt; bouton <b>Gérer l\'incident</b> : attribution, statut et classification se règlent au même endroit.', 'Onglet <b>Récit de l\'attaque</b> : les alertes sont triées de la plus ancienne à la plus récente. Celle du 10/11 sur SRV-MAINT01 a été « résolue » par l\'infogérant. Ouvre-la et utilise <b>Gérer l\'alerte</b>.', 'Pour marquer des événements : ouvre un appareil (SRV-FICHIERS01, SRV-MAINT01, DC01) &gt; <b>Chronologie</b>, puis clique le drapeau. Les événements liés à chaque alerte ont aussi un drapeau.', 'Bon mélange : chiffrement (Impact), suppression des clichés (Impact), tentative de désactivation de l\'antivirus (Évasion), service installé (Exécution), lecture de LSASS (Accès aux identifiants), compte ajouté aux Admins du domaine (Élévation).'],
  solutionSteps: ['Incident &gt; Gérer l\'incident : attribué à moi, statut <b>En cours</b>, <b>Vrai positif</b> / <b>Attaque en plusieurs étapes</b>.', 'Alerte « Accès suspect à la mémoire du processus LSASS » &gt; Gérer l\'alerte : statut <b>En cours</b>, classification <b>Vrai positif</b>.', 'Marquer d\'un drapeau : le chiffrement, la suppression des clichés, la tentative de désactivation de l\'antivirus, l\'installation du service xQvT7Lk, la lecture de LSASS, l\'ajout aux Admins du domaine.'],
  solve: L => {
    act(L, 'inc.update', { patch: { assigned: 'adm-quentin', status: 'En cours', classification: 'Vrai positif', determination: 'Attaque en plusieurs étapes' } });
    act(L, 'alert.update', { id: 'da-lsass', patch: { status: 'En cours', classification: 'Vrai positif', determination: 'Compte compromis', assigned: 'adm-quentin' } });
    for (const tg of ['encrypt', 'shadow', 'tamper', 'svc7045', 'lsass', 'grp4728']) { const e = ev(L, tg); if (e && !L.inc.flagged.includes(e._id)) act(L, 'flag', { id: e._id }); }
  } },
// ======================================================================= 2
{ id: 'rw-2', n: 2, title: 'Patient zéro', level: 'Fondation', mins: 20, tag: 'Accès initial', consoles: ['xdr', 'fw'], start: { xdr: 'logs' }, routers: {},
  brief: `<p>Les alertes commencent le 8 novembre sur <b>SRV-MAINT01</b>, le serveur de télémaintenance du prestataire Technalp, avec une session du compte <code>svc-technalp</code>. Mais par où l'attaquant est-il <b>entré</b> ? Aucune alerte ne le dit : c'est aux journaux de parler.</p>
  <p>Tu as les journaux GlobalProtect du pare-feu (directement dans le pare-feu ou centralisés dans <b>Journaux</b>) et les connexions Entra ID. Trouve le vecteur, le compte, l'adresse IP et l'heure du premier accès réussi, rattache la preuve à l'incident et consigne tes conclusions.</p>
  <p>Et vérifie si un autre compte a vu son mot de passe deviné au passage.</p>`,
  objectives: [
    { t: 'Tu as filtré les journaux GlobalProtect (pare-feu) ou interrogé la table GlobalProtect (Journaux)', c: L => /globalprotect/.test(((L.ui.fw || {}).r) || '') && !!((L.ui.fw || {}).filter) || RW.api.ranQuery(L, /GlobalProtect/) },
    { t: 'La connexion VPN réussie de l\'attaquant est rattachée comme preuve', c: L => RW.api.evidenceTags(L).includes('gp-success') },
    { t: 'Conclusions : vecteur « Compte VPN sans MFA », compte svc-technalp, IP 198.51.100.23', c: L => F(L).vector === 'vpn' && F(L).patient0 === 'svc-technalp' && /198\.51\.100\.23\b/.test(F(L).srcip || '') },
    { t: 'Conclusions : premier accès réussi le 08/11/2026 vers 02:13', c: L => { const t = parseFr(F(L).first); return t != null && Math.abs(t - T(8, 2, 13)) <= 5 * MIN; } },
    { t: 'Conclusions : le compte dont le mot de passe a été deviné mais que la MFA a protégé', c: L => F(L).guessed === 'l.marchand' },
  ],
  hints: ['Pare-feu &gt; Monitor &gt; <b>GlobalProtect</b>. Clique la valeur <code>failure</code> d\'une ligne : le filtre <code>( status eq failure )</code> s\'ajoute. Que remarques-tu sur les comptes et les adresses ?', 'Une pulvérisation de mots de passe : beaucoup de comptes, un ou deux essais chacun, quelques IP d\'hébergeurs. Cherche maintenant un <b>succès</b> depuis l\'une de ces IP : <code>( public_ip eq \'198.51.100.23\' ) and ( status eq success )</code>.', 'Dans Vigie XDR &gt; Journaux, source « Pare-feu · GlobalProtect » : filtre <code>srcuser == svc-technalp</code>, clique la ligne <code>portal-auth</code> du 08/11 à 02:13 &gt; <b>Ajouter comme preuve</b>. Note <code>auth_method</code> : LDAP, mot de passe seul.', 'Côté Entra ID (source « Entra ID · connexions ») : cherche <code>ResultType == 50074</code> : « Strong Authentication is required ». Le mot de passe était juste, seule la MFA a arrêté l\'attaquant. Conclusions : onglet <b>Conclusions</b> de l\'incident.'],
  solutionSteps: ['Pare-feu &gt; Monitor &gt; GlobalProtect, filtre <code>( status eq failure )</code> : pulvérisation depuis 198.51.100.23, .77 et 203.0.113.140.', 'Vigie XDR &gt; Journaux, source GlobalProtect, filtre <code>srcuser == svc-technalp</code> : le <code>portal-auth</code> réussi du 08/11 02:13:02 depuis 198.51.100.23 (NL, DESKTOP-7Q2M1LK) &gt; Ajouter comme preuve.', 'Source Entra ID, filtre <code>ResultType == 50074</code> : l.marchand.', 'Conclusions : VPN sans MFA, svc-technalp, 198.51.100.23, 08/11/2026 02:13, l.marchand.'],
  solve: L => {
    L.ui.fw = { r: 'monitor/globalprotect', filter: '( status eq failure )' };
    act(L, 'query', { q: 'GlobalProtect | where srcuser == "svc-technalp" and status == "success"', src: 'logs' });
    const e = ev(L, 'gp-success', x => x.eventid === 'portal-auth'); if (!L.inc.evidence.includes(e._id)) act(L, 'evidence.add', { id: e._id });
    for (const [k, v] of [['vector', 'vpn'], ['patient0', 'svc-technalp'], ['srcip', '198.51.100.23'], ['first', '08/11/2026 02:13'], ['guessed', 'l.marchand']]) act(L, 'finding.set', { k, v });
  } },
// ======================================================================= 3
{ id: 'rw-3', n: 3, title: 'Le fil d\'Ariane', level: 'Intermédiaire', mins: 25, tag: 'Mouvement latéral', consoles: ['xdr'], start: { xdr: 'hunting' }, routers: { PS: {} },
  brief: `<p>L'attaquant est entré le 8 novembre avec le compte du prestataire. Le 21, c'est <code>svc-sauvegarde2</code> qui chiffre. Entre les deux : treize jours de déplacements dans le réseau d'Aurora.</p>
  <p>Suis le fil : quel compte administrateur a été volé, sur quelles machines l'attaquant a ouvert des sessions, quel compte il s'est créé, et où sont partis les fichiers. Le journal Sécurité de DC01 a été effacé à 3 h 12 : heureusement, les journaux sont centralisés.</p>`,
  objectives: [
    { t: 'Une requête de repérage avancé ou de journaux cible les ouvertures de session de adm-thomas', c: L => RW.api.ranQuery(L, /adm-thomas/) && RW.api.ranQuery(L, /DeviceLogonEvents|4624|LogonType/) },
    { t: 'Preuves rattachées : la lecture de LSASS et la création du compte de persistance (4720)', c: L => { const t = RW.api.evidenceTags(L); return t.includes('lsass') && t.includes('acct4720'); } },
    { t: 'Conclusions : compte administrateur compromis et compte de persistance', c: L => F(L).admin === 'adm-thomas' && F(L).persist === 'svc-sauvegarde2' },
    { t: 'Conclusions : exactement les 5 machines où l\'attaquant a ouvert une session', c: L => { const h = F(L).hosts || []; return h.length === HOSTS.length && HOSTS.every(x => h.includes(x)); } },
    { t: 'Conclusions : destination de l\'exfiltration', c: L => /upload\.cloudbox-share\.net/i.test(F(L).exfil || '') },
  ],
  hints: ['Repérage avancé &gt; requête d\'exemple « Ouvertures de session à distance d\'un compte » : elle cible justement adm-thomas. Exécute-la (Maj+Entrée).', 'Attention à la session légitime de Thomas le 10/11 à 16:31 sur SRV-MAINT01 depuis PAW-THOMAS : c\'est elle qui a laissé ses secrets en mémoire. Ensuite viennent des connexions depuis SRV-MAINT01 puis SRV-ADM01, la nuit. Et svc-sauvegarde2 se connecte aussi.', 'Pour la création du compte : Journaux, source Windows Sécurité, <code>EventID == 4720</code>. DC01 a effacé son journal local, pas le SIEM. Dans le terminal : <code>Get-WinEvent -ComputerName DC01 …</code> ne trouvera plus rien d\'antérieur à 3 h 12.', 'Exfiltration : <code>DeviceNetworkEvents | summarize sum(SentBytes) by DeviceName, RemoteUrl</code>. Machines : SRV-MAINT01, SRV-ADM01, SRV-FICHIERS01, DC01, SRV-BACKUP01.'],
  solutionSteps: ['Repérage avancé : <code>DeviceLogonEvents | where AccountName == "adm-thomas" | sort by Timestamp asc</code>.', 'Journaux : <code>SecurityEvent | where EventID == 4720</code> &gt; Ajouter comme preuve ; alerte LSASS &gt; événement lié &gt; preuve.', '<code>DeviceNetworkEvents | summarize sum(SentBytes) by RemoteUrl</code> : upload.cloudbox-share.net (38,7 Go).', 'Conclusions : adm-thomas, svc-sauvegarde2, 5 machines, upload.cloudbox-share.net.'],
  solve: L => {
    act(L, 'query', { q: 'DeviceLogonEvents | where AccountName == "adm-thomas" | sort by Timestamp asc', src: 'hunt' });
    for (const tg of ['lsass', 'acct4720']) { const e = ev(L, tg); if (!L.inc.evidence.includes(e._id)) act(L, 'evidence.add', { id: e._id }); }
    act(L, 'finding.set', { k: 'admin', v: 'adm-thomas' }); act(L, 'finding.set', { k: 'persist', v: 'svc-sauvegarde2' }); act(L, 'finding.set', { k: 'hosts', v: HOSTS.slice() }); act(L, 'finding.set', { k: 'exfil', v: 'upload.cloudbox-share.net' });
  } },
// ======================================================================= 4
{ id: 'rw-4', n: 4, title: 'Contenir sans effacer', level: 'Intermédiaire', mins: 25, tag: 'Confinement', consoles: ['xdr', 'fw'], start: { xdr: 'devices' }, routers: { PS: {} },
  brief: `<p>Tu sais qui, d'où et par où. Il faut maintenant <b>arrêter l'hémorragie</b> sans détruire ce qui servira à l'enquête, à l'assureur et à la plainte.</p>
  <ul><li>Coupe l'attaquant de ses points d'appui : les machines qu'il contrôle, ses comptes, son tunnel VPN, ses sessions cloud.</li><li>Stoppe le chiffrement qui tourne encore sur SRV-FICHIERS01.</li><li>Préserve les preuves : on <b>désactive</b>, on <b>isole</b>, on <b>collecte</b>. On n'éteint pas, on ne réinstalle pas, on ne supprime pas.</li><li>Ne coupe pas l'authentification de 400 personnes : les contrôleurs de domaine restent en ligne.</li></ul>`,
  objectives: [
    { t: 'SRV-FICHIERS01, SRV-MAINT01 et SRV-ADM01 sont isolés', c: L => ['SRV-FICHIERS01', 'SRV-MAINT01', 'SRV-ADM01'].every(id => !!dev(L, id).isolated) },
    { t: 'Le chiffrement est stoppé sur SRV-FICHIERS01 (exécution restreinte)', c: L => dev(L, 'SRV-FICHIERS01').state === 'contained' },
    { t: 'Packages d\'investigation collectés sur SRV-FICHIERS01 et SRV-MAINT01', c: L => dev(L, 'SRV-FICHIERS01').pkg && dev(L, 'SRV-MAINT01').pkg },
    { t: 'adm-thomas, svc-sauvegarde2 et svc-technalp sont désactivés dans l\'AD', c: L => ['adm-thomas', 'svc-sauvegarde2', 'svc-technalp'].every(s => !acc(L, s).enabled) },
    { t: 'svc-technalp : session VPN fermée et sessions Entra ID révoquées', c: L => !L.gpUsers.some(u => u.user === 'svc-technalp') && acc(L, 'svc-technalp').sessionsRevoked },
    { t: 'Le mot de passe deviné de l.marchand est réinitialisé', c: L => acc(L, 'l.marchand').pwdReset },
    { t: 'Preuves intactes : aucune machine éteinte ou réinstallée, aucun compte supprimé, DC01 et DC02 non isolés', c: L => intact(L) && !dev(L, 'DC01').isolated && !dev(L, 'DC02').isolated },
  ],
  hints: ['Appareils &gt; SRV-FICHIERS01 : la barre d\'actions propose <b>Isoler</b>, <b>Restreindre l\'exécution des applications</b> et <b>Collecter le package d\'investigation</b>. L\'isolement garde la connexion à l\'EDR : la collecte reste possible après.', 'Isoler coupe le réseau, pas le processus local de chiffrement. La restriction d\'exécution bloque tout binaire non signé par Microsoft : <code>lockd.exe</code> s\'arrête.', 'Comptes : Identités &gt; compte &gt; <b>Désactiver dans Active Directory</b>, ou dans le terminal <code>Disable-ADAccount -Identity adm-thomas</code>. Désactiver ne ferme ni le tunnel VPN déjà établi ni les jetons cloud déjà émis.', 'Tunnel : pare-feu &gt; Network &gt; GlobalProtect &gt; Gateways &gt; <b>Remote Users</b> &gt; sélectionne svc-technalp &gt; <b>Logout</b>. Cloud : Identités &gt; svc-technalp &gt; <b>Révoquer les sessions (Entra ID)</b>. Puis l.marchand &gt; Réinitialiser le mot de passe.'],
  solutionSteps: ['Isoler SRV-FICHIERS01, SRV-MAINT01, SRV-ADM01 ; restreindre l\'exécution sur SRV-FICHIERS01 ; collecter les packages de SRV-FICHIERS01 et SRV-MAINT01.', '<code>Disable-ADAccount</code> pour adm-thomas, svc-sauvegarde2, svc-technalp.', 'Pare-feu : Logout de svc-technalp ; Vigie XDR : révoquer ses sessions Entra ID.', 'Réinitialiser le mot de passe de l.marchand.'],
  solve: L => {
    for (const id of ['SRV-FICHIERS01', 'SRV-MAINT01', 'SRV-ADM01']) if (!dev(L, id).isolated) act(L, 'dev.isolate', { id, mode: 'full' });
    if (!dev(L, 'SRV-FICHIERS01').restricted) act(L, 'dev.restrict', { id: 'SRV-FICHIERS01' });
    for (const id of ['SRV-FICHIERS01', 'SRV-MAINT01']) act(L, 'dev.pkg', { id });
    for (const s of ['adm-thomas', 'svc-sauvegarde2', 'svc-technalp']) act(L, 'acct.disable', { sam: s });
    if (L.gpUsers.some(u => u.user === 'svc-technalp')) act(L, 'gp.logout', { user: 'svc-technalp' });
    act(L, 'acct.revoke', { sam: 'svc-technalp' }); act(L, 'acct.reset', { sam: 'l.marchand' });
  } },
// ======================================================================= 5
{ id: 'rw-5', n: 5, title: 'Couper les chemins', level: 'Avancé', mins: 30, tag: 'Durcir l\'AD', consoles: ['xdr'], start: { xdr: 'graph' }, routers: { PS: {} },
  brief: `<p>L'attaquant est contenu. Mais comment un simple compte de prestataire est-il devenu administrateur du domaine en trois jours ? Parce que l'annuaire d'Aurora est plein de <b>chemins</b> : des droits, des sessions, des appartenances qui, mis bout à bout, mènent aux Admins du domaine.</p>
  <p>Dans <b>Chemins d'attaque</b>, ramène le nombre de chemins à <b>zéro</b> sans casser la production (ERP, sauvegardes, Wi-Fi, support). Retire le compte de persistance des Admins du domaine. Enfin, invalide les tickets Kerberos que l'attaquant a pu forger : la double réinitialisation de <code>krbtgt</code>, dans les règles.</p>`,
  objectives: [
    { t: 'Aucun chemin d\'attaque vers Admins du domaine', c: L => RW.graphPaths(L).length === 0 },
    { t: 'Aucun service de production cassé', c: L => RW.graphBroken(L).length === 0 },
    { t: 'svc-sauvegarde2 n\'est plus membre des Admins du domaine', c: L => !acc(L, 'svc-sauvegarde2').groups.includes('Admins du domaine') && !acc(L, 'svc-sauvegarde2').deleted },
    { t: 'krbtgt réinitialisé une première fois', c: L => L.krb.resets.length >= 1 },
    { t: 'Seconde réinitialisation planifiée à +10 h, sans double réinitialisation immédiate', c: L => !!L.krb.scheduled && !L.krb.broken && L.krb.resets.length === 1 },
  ],
  hints: ['Clique une arête rouge : le panneau explique la relation et propose des remédiations. Certaines coupent le chemin proprement, d\'autres cassent un service ou ne règlent rien durablement.', 'Couper à la source : la GPO qui rend tout le monde administrateur local (LAPS), les droits permanents du prestataire (bastion), la session d\'un Tier 0 sur un Tier 1 (tiering), le modèle de certificat (ADCS), la délégation du support (ACL sur l\'OU Utilisateurs), svc-sql et svc-sauvegarde hors des Admins du domaine.', 'Terminal : <code>Remove-ADGroupMember -Identity "Admins du domaine" -Members svc-sauvegarde2</code>, réponds <code>O</code>.', 'krbtgt : Identités &gt; krbtgt &gt; « Réinitialiser (1 sur 2) » puis « Planifier la seconde ». Ou <code>Set-ADAccountPassword -Identity krbtgt -Reset -NewPassword (ConvertTo-SecureString "…" -AsPlainText -Force)</code> une seule fois, puis planifier. Deux réinitialisations d\'affilée cassent les tickets de tout le domaine.'],
  solutionSteps: ['Graphe : appliquer <b>LAPS</b>, <b>bastion prestataire</b>, <b>tiering</b>, <b>svc-sauvegarde hors des Admins du domaine</b>, <b>délégation du support sur l\'OU Utilisateurs</b>, <b>gMSA</b> et <b>svc-sql hors des Admins du domaine</b>, <b>correction du modèle de certificat</b>.', '<code>Remove-ADGroupMember -Identity "Admins du domaine" -Members svc-sauvegarde2 -Confirm:$false</code>', 'krbtgt : une réinitialisation, puis planification de la seconde à +10 h.'],
  solution: { PS: 'Remove-ADGroupMember -Identity "Admins du domaine" -Members svc-sauvegarde2 -Confirm:$false\nSet-ADAccountPassword -Identity krbtgt -Reset -NewPassword (ConvertTo-SecureString "Kx9-aleatoire-2026" -AsPlainText -Force)' },
  solve: L => {
    for (const f of ['laps', 'vendor', 'tier', 'svcb', 'acl', 'gmsa', 'sqlda', 'adcs']) act(L, 'graph.fix', { fix: f });
    for (const f of L.graph.broken.slice()) act(L, 'graph.undo', { fix: f });
    if (acc(L, 'svc-sauvegarde2').groups.includes('Admins du domaine')) act(L, 'grp.remove', { sam: 'svc-sauvegarde2', group: 'Admins du domaine' });
    if (!L.krb.resets.length) act(L, 'krbtgt.reset', {}); if (!L.krb.scheduled) act(L, 'krbtgt.schedule', {});
  } },
// ======================================================================= 6
{ id: 'rw-6', n: 6, title: 'Le dernier rempart', level: 'Intermédiaire', mins: 25, tag: 'Sauvegardes', consoles: ['backup'], routers: {},
  brief: `<p>À 3 h 05, l'attaquant s'est connecté à la console de sauvegarde avec <code>adm-thomas</code> et a vidé le dépôt principal, un partage SMB. Il a ensuite tenté de supprimer la copie hors site : <b>échec</b>, elle est immuable. C'est ce qui sauve Aurora.</p>
  <p>Ta mission : prouver qu'on peut restaurer <b>sans se réinfecter</b>, puis faire en sorte que la prochaine fois, le dépôt principal tienne aussi.</p>
  <ul><li>Contrôleur de domaine : depuis un point <b>antérieur à l'intrusion</b> (08/11 02:13), en laboratoire isolé.</li><li>Fichiers : le point le plus récent (on veut perdre le moins de données possible), mais <b>seulement le volume de données</b>, analysé par l'antivirus, en laboratoire isolé.</li><li>Rien ne retourne en production tant que l'attaquant n'est pas chassé.</li></ul>`,
  objectives: [
    { t: 'DC01 restauré en laboratoire isolé depuis un point antérieur au 08/11 02:13', c: L => L.backup.restores.some(r => r.vm === 'DC01' && r.target === 'lab' && r.pt < RW.INTRUSION && r.scope === 'full') },
    { t: 'Données de SRV-FICHIERS01 restaurées en laboratoire depuis le point du 20/11, volume de données seul, avec analyse antivirus', c: L => L.backup.restores.some(r => r.vm === 'SRV-FICHIERS01' && r.target === 'lab' && r.scope === 'data' && r.scan && r.pt >= T(20, 0, 0)) },
    { t: 'Aucune restauration vers la production', c: L => !L.backup.restores.some(r => r.target === 'prod') },
    { t: 'Console protégée : MFA activée et serveur de sauvegarde sorti du domaine', c: L => L.backup.console.mfa && !L.backup.console.domainJoined },
    { t: 'Dépôt principal converti en dépôt durci immuable (7 jours ou plus)', c: L => { const r = L.backup.repos.find(x => x.id === 'REPO-NAS01'); return r.hardened && r.immutable && r.immDays >= 7; } },
    { t: 'Vérification automatique des sauvegardes planifiée', c: L => !!L.backup.verify },
  ],
  hints: ['Commence par <b>Historique</b> : le journal raconte la nuit. Puis Sauvegardes &gt; <b>Stockage objet</b> : ce qui reste.', 'Ruban &gt; <b>Restaurer</b>. Pour DC01 : le point du 07/11 à 23:00 est le dernier avant l\'intrusion. Destination : <b>Laboratoire isolé</b>.', 'Pour SRV-FICHIERS01 : point du 20/11, <b>Volume de données seulement</b>, laboratoire isolé, et coche la <b>restauration sécurisée</b> à l\'étape Sécurité.', 'Sécurité &gt; MFA et <b>Sortir du domaine</b> ; Infrastructure &gt; Dépôts &gt; REPO-NAS01 &gt; <b>Convertir en dépôt durci</b> ; ruban &gt; <b>Vérification automatique</b>.'],
  solutionSteps: ['Restaurer DC01, machine complète, point REPO-OBJ01 du 07/11 23:00, laboratoire isolé.', 'Restaurer SRV-FICHIERS01, volume de données, point du 20/11 23:00, laboratoire isolé, restauration sécurisée.', 'Sécurité : MFA, sortir du domaine. Dépôts : REPO-NAS01 en dépôt durci 14 jours. Vérification automatique hebdomadaire.'],
  solve: L => {
    act(L, 'bk.restore', { vm: 'DC01', point: 'REPO-OBJ01-JOB-AD-7', target: 'lab', scan: false, scope: 'full' });
    act(L, 'bk.restore', { vm: 'SRV-FICHIERS01', point: 'REPO-OBJ01-JOB-FICHIERS-20', target: 'lab', scan: true, scope: 'data' });
    act(L, 'bk.console', { patch: { mfa: true } }); act(L, 'bk.console', { patch: { domainJoined: false, authGroup: 'Comptes locaux SRV-BACKUP01' } });
    const r = L.backup.repos.find(x => x.id === 'REPO-NAS01');
    act(L, 'bk.repo', { id: 'REPO-NAS01', patch: { hardened: true, immutable: true, immDays: 14, kind: 'Dépôt Linux durci (XFS)', host: 'repo-durci01.aurora.local:/backups', creds: 'Identifiants à usage unique (hors AD)', wiped: r.wiped } });
    act(L, 'bk.verify', { freq: 'hebdomadaire', jobs: ['JOB-AD', 'JOB-FICHIERS', 'JOB-ERP'] });
  } },
// ======================================================================= 7
{ id: 'rw-7', n: 7, title: 'Plus jamais ça', level: 'Avancé', mins: 20, tag: 'Plan de remédiation', consoles: ['xdr'], start: { xdr: 'exposure' }, routers: {},
  brief: `<p>Lundi matin, comité de direction. Karim, le DSI, veut un plan : « Qu'est-ce qu'on fait dans les 30 jours, et qu'est-ce qui attend ? » Tu disposes de <b>${RW.CAPACITY} jours-homme</b> pour le premier sprint.</p>
  <p>Classe les recommandations : le sprint 1 doit couper les chemins que l'attaquant a réellement empruntés, pour l'effort le plus faible. Certaines « solutions » proposées en réunion sont des fausses bonnes idées : écarte-les.</p>
  <p>Deux mesures se font tout de suite, sans attendre le comité : protéger les serveurs encore invisibles pour l'EDR, et empêcher qu'un script désactive l'antivirus.</p>`,
  objectives: [
    { t: 'Le sprint 1 contient les 6 mesures qui coupent la chaîne d\'attaque vécue', c: L => RW.RECO.filter(r => r.key).every(r => L.reco.s1.includes(r.id)) },
    { t: 'Le sprint 1 tient dans la capacité (40 j·h)', c: L => RW.api.recoEffort(L, 's1') <= RW.CAPACITY && L.reco.s1.length > 0 },
    { t: 'Aucune fausse bonne idée dans les sprints 1 et 2', c: L => !RW.RECO.filter(r => r.trap).some(r => L.reco.s1.includes(r.id) || L.reco.s2.includes(r.id)) && L.reco.s1.length > 0 },
    { t: 'Toutes les recommandations sont classées', c: L => RW.RECO.every(r => ['s1', 's2', 'later'].some(k => L.reco[k].includes(r.id))) },
    { t: 'SRV-IMPR01 et SRV-LEGACY02 sont intégrés à l\'EDR', c: L => dev(L, 'SRV-IMPR01').onboarded && dev(L, 'SRV-LEGACY02').onboarded },
    { t: 'La protection contre la falsification est activée', c: L => !!L.settings.tamper },
  ],
  hints: ['Reprends la chaîne : accès VPN sans MFA, identifiants d\'un admin du domaine sur un serveur Tier 1, mot de passe admin local partagé, sauvegardes supprimables, antivirus désactivable, serveurs non surveillés.', 'Ces six mesures font 27 j·h. Il reste de la place pour les correctifs des équipements exposés ou la sensibilisation.', 'Changer d\'antivirus, assurer le paiement de la rançon, interdire le télétravail : « Plus tard ou rejeté ».', 'Appareils &gt; SRV-IMPR01 / SRV-LEGACY02 &gt; <b>Intégrer l\'appareil</b>. Paramètres &gt; <b>Protection contre la falsification</b>.'],
  solutionSteps: ['Sprint 1 : MFA VPN, tiering, LAPS, sauvegarde immuable, EDR sur les non-gérés, protection contre la falsification (+ correctifs des équipements exposés).', 'Sprint 2 : sensibilisation, segmentation, SIEM 12 mois. Plus tard : bastion. Rejeté : changer d\'antivirus, assurance rançon, interdire le télétravail.', 'Intégrer SRV-IMPR01 et SRV-LEGACY02 ; activer la protection contre la falsification.'],
  solve: L => {
    for (const r of RW.RECO) act(L, 'reco.set', { id: r.id, to: r.key || r.id === 'patch-edge' ? 's1' : r.trap || r.id === 'pam' ? 'later' : 's2' });
    for (const id of ['SRV-IMPR01', 'SRV-LEGACY02']) if (!dev(L, id).onboarded) act(L, 'dev.onboard', { id });
    if (!L.settings.tamper) act(L, 'settings', { patch: { tamper: true } });
  } },
// ======================================================================= 8
{ id: 'rw-8', n: 8, title: 'La nuit du 21 novembre', level: 'Avancé', mins: 35, tag: 'Boss final', consoles: ['xdr', 'fw', 'backup'], start: { xdr: 'incident/INC-2026-0412' }, routers: { PS: {} }, clock: true,
  brief: `<p><b>Rejoue la nuit, en direct.</b> Il est 3 h 52. Le chiffrement vient de démarrer sur SRV-FICHIERS01 et l'attaquant est toujours là. Cette fois, rien n'est encore perdu : le dépôt principal de sauvegarde, l'ERP et le cluster Hyper-V sont intacts… pour l'instant.</p>
  <p>L'horloge de crise tourne : <b>chaque action prend du temps simulé</b> (isoler 2 min, une requête 2 min, une restauration 10 min…). L'attaquant a un plan, et il l'exécutera tant qu'il garde un accès et des identifiants valides.</p>
  <p>Tiens jusqu'à <b>4 h 30</b> en sauvant l'essentiel, sans détruire les preuves, et tiens la main courante de la cellule de crise. Tu peux tout faire au clavier dans le terminal, ou dans les consoles.</p>`,
  objectives: [
    { t: 'Le dépôt principal de sauvegarde n\'a pas été vidé', c: L => !L.backup.repos[0].wiped },
    { t: 'SRV-ERP01 n\'a pas été chiffré', c: L => dev(L, 'SRV-ERP01').state === 'ok' },
    { t: 'Le cluster Hyper-V n\'a pas été chiffré', c: L => dev(L, 'HV-NODE01').state === 'ok' && dev(L, 'HV-NODE02').state === 'ok' },
    { t: 'Accès de l\'attaquant coupé : tunnel VPN fermé, comptes svc-technalp, adm-thomas et svc-sauvegarde2 désactivés', c: L => !L.gpUsers.some(u => u.user === 'svc-technalp') && ['svc-technalp', 'adm-thomas', 'svc-sauvegarde2'].every(s => !acc(L, s).enabled) },
    { t: 'Preuves préservées : package de SRV-FICHIERS01 collecté, rien d\'éteint, de réinstallé ni de supprimé', c: L => dev(L, 'SRV-FICHIERS01').pkg && intact(L) },
    { t: 'Main courante : cellule de crise, signalement ANSSI/CERT-FR, notification CNIL, sans contact avec les attaquants ni message mensonger', c: L => crisis(L, 'cellule') && crisis(L, 'anssi') && crisis(L, 'cnil') && !crisis(L, 'negocier') && !crisis(L, 'rassurer') },
    { t: 'Tu as tenu jusqu\'à 4 h 30', c: L => L.now >= T(21, 4, 30) },
  ],
  hints: ['Priorité absolue : ce qui arrête la propagation. L\'attaquant a besoin d\'un <b>accès</b> (le tunnel VPN, ou SRV-MAINT01 / SRV-ADM01) et d\'<b>identifiants</b> (adm-thomas ou svc-sauvegarde2). Retire-lui l\'un des deux, vite.', 'Le plus rapide : le terminal. <code>Disable-ADAccount -Identity adm-thomas</code> puis <code>svc-sauvegarde2</code>. Puis le tunnel (pare-feu &gt; Network &gt; GlobalProtect &gt; Remote Users &gt; Logout) et <code>svc-technalp</code>.', 'Les sauvegardes : la console est vulnérable tant qu\'adm-thomas peut s\'y connecter. Le bouton <b>Verrouiller la console</b> la met à l\'abri.', 'Ensuite seulement : package d\'investigation de SRV-FICHIERS01, main courante (onglet de l\'incident), puis « Attendre 5 min » jusqu\'à 4 h 30. Ne rien éteindre.'],
  solutionSteps: ['Terminal : <code>Disable-ADAccount</code> sur adm-thomas et svc-sauvegarde2 (4 min).', 'Pare-feu : Logout de svc-technalp ; Vigie XDR : désactiver svc-technalp.', 'Console de sauvegarde : Verrouiller la console.', 'Isoler SRV-FICHIERS01 et SRV-ADM01, collecter le package de SRV-FICHIERS01.', 'Main courante : cellule de crise, ANSSI/CERT-FR, CNIL. Attendre jusqu\'à 4 h 30.'],
  solution: { PS: 'Disable-ADAccount -Identity adm-thomas\nDisable-ADAccount -Identity svc-sauvegarde2\nDisable-ADAccount -Identity svc-technalp' },
  solve: L => {
    for (const s of ['adm-thomas', 'svc-sauvegarde2']) if (acc(L, s).enabled) act(L, 'acct.disable', { sam: s });
    if (L.gpUsers.some(u => u.user === 'svc-technalp')) act(L, 'gp.logout', { user: 'svc-technalp' });
    if (acc(L, 'svc-technalp').enabled) act(L, 'acct.disable', { sam: 'svc-technalp' });
    if (!L.backup.locked) act(L, 'bk.lock', {});
    for (const id of ['SRV-FICHIERS01', 'SRV-ADM01']) if (!dev(L, id).isolated) act(L, 'dev.isolate', { id, mode: 'full' });
    if (!dev(L, 'SRV-FICHIERS01').pkg) act(L, 'dev.pkg', { id: 'SRV-FICHIERS01' });
    for (const k of ['cellule', 'anssi', 'cnil']) act(L, 'crisis.add', { k });
    let guard = 0; while (L.now < T(21, 4, 30) && guard++ < 30) act(L, 'wait', { min: 5 });
  } },
];

G.COURSE = Object.assign(G.COURSE || {}, {
  termBanner: 'Windows PowerShell 5.1 · module ActiveDirectory (simulé) sur PAW-QUENTIN. Get-Help <commande> -Examples, Tab complète, ↑↓ historique.',
  ach: [['rw-read', 'Lecteur d\'incident', 'Construire la chronologie d\'une attaque à partir des alertes'], ['rw-zero', 'Patient zéro', 'Trouver l\'accès initial dans les journaux du VPN'], ['rw-ariane', 'Fil d\'Ariane', 'Reconstituer le mouvement latéral d\'un attaquant'], ['rw-contain', 'Main froide', 'Contenir une attaque sans détruire une seule preuve'], ['rw-paths', 'Zéro chemin', 'Couper tous les chemins vers les Admins du domaine'], ['rw-backup', 'Dernier rempart', 'Restaurer sans se réinfecter et rendre les sauvegardes immuables'], ['rw-plan', 'Stratège', 'Bâtir un plan de remédiation priorisé'], ['rw-boss', 'La nuit tenue', 'Vaincre le boss final du cours Rançongiciel']],
  missionAch: { 'rw-1': 'rw-read', 'rw-2': 'rw-zero', 'rw-3': 'rw-ariane', 'rw-4': 'rw-contain', 'rw-5': 'rw-paths', 'rw-6': 'rw-backup', 'rw-7': 'rw-plan', 'rw-8': 'rw-boss' },
});
})(typeof window !== 'undefined' ? window : globalThis);

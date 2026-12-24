/* Uptime · Dépanner : incidents et problèmes (BTS SIO SISR) — les huit missions.
   1, 2, 4, 5 et 7 se font entièrement au terminal ; 3 et 6 dans la console d'assistance ; 8 mêle les deux.
   Chaque objectif lit l'état réel de l'infrastructure ou un essai réellement fait, jamais le texte d'une commande tapée. */
(function (G) {
'use strict';
const X = G.BDP, A = X.api, M = X.G0, S = X.S, T = X.T, E = X.engine;
const J = (d, h, m) => Date.UTC(2028, 2, d, h - 1, m, 12), BIL = 'https://billetterie.aurora-sport.fr/', INT = 'https://intranet.aurora-sport.fr/', DIR = S.SAUV;
const pw = c => `sudo ${c}\n${X.MDP}`, bloc = (f, t) => `cat > ${f} <<'FIN'\n${t.replace(/\n$/, '')}\nFIN`;
const pwNote = `<p class="bdp-safe">Sur les serveurs, le mot de passe de ton compte est <code>${X.MDP}</code>. Une fausse manœuvre ? Le bouton de réinitialisation remet tout au départ.</p>`;
// lectures d'état
const vend = (L, n) => A.code(L, n, BIL) === 200, vu = (L, f) => A.seen(L, 'http', f), lan = (L, n, v) => { const c = A.ip(L, n); return !!c.ip && c.ip.startsWith(`10.10.${v}.`); }, prise = (L, n) => { const o = X.net.peer(L, n, 'eth0'); return o ? L.N.D[o[0]].ifs[o[1]] : null; };
const dumps = L => A.files(L, 'srv-bdd01', DIR).filter(f => /^billetterie-\d{4}-\d\d-\d\d\.sql$/.test(f)), entier = (L, f) => /Dump completed/.test(A.file(L, 'srv-bdd01', DIR + '/' + f) || ''), age = (L, f) => (L.now - L.H['srv-bdd01'].fs[DIR + '/' + f].mt) / 864e5;
// rejoue un script de commandes dans une session de terminal (missions 3 et 8, qui ajoutent des gestes de console)
const joue = (L, sol, ordre) => { for (const n of ordre) { const s = E.session(L, n); for (const l of sol[n].split('\n')) E.exec(s, l); } };
const act = (L, op, a) => M.act(L, op, a);

// ===================================================================== solutions au terminal
// Un poste apparaît deux fois dans l'ordre : le même essai avant la réparation (il échoue), puis après (il réussit).
const sol1 = {
  'GUICHET-02': `ipconfig\nipconfig /renew\ncurl.exe -I ${BIL}`,
  'GUICHET-03': 'ipconfig\nping 10.10.30.1',
  'sw-billet': 'enable\nshow interfaces status\nshow vlan brief\nshow logging\nconfigure terminal\ninterface Gi1/0/12\ndescription GUICHET-02\nswitchport mode access\nswitchport access vlan 30\nend\nshow interfaces status\nwrite memory',
};
const OPT = '/etc/bind/named.conf.options', sol2 = {
  'PC-COMM02': `ping 10.10.20.80\nnslookup intranet.aurora-sport.fr\ncurl.exe -I ${INT}`,
  'srv-dns01': `systemctl status named\n${pw('journalctl -u named -n 20')}\nsudo cp ${OPT} ${OPT}.panne\nsudo -i\n${bloc(OPT, T.options())}\nnamed-checkconf\ndiff ${OPT}.panne ${OPT}\nsystemctl restart named\nsystemctl status named\nexit\ndig +short intranet.aurora-sport.fr`,
};
const sol4 = {
  'GUICHET-02': `ping 10.10.20.80\nTest-NetConnection 10.10.20.80 -Port 443\nTest-NetConnection 10.10.20.90 -Port 3306\ncurl.exe -I ${BIL}`,
  'PC-COMPTA01': 'Test-NetConnection 10.10.20.80 -Port 443',
  'rt-siege': 'enable\nshow ip interface Gi0/0/0.30\nshow access-lists\nshow logging\nconfigure terminal\nip access-list extended BILLETTERIE-IN\nno 25\n50 deny tcp 10.10.30.0 0.0.0.255 10.10.20.0 0.0.0.255 log\nend\nshow access-lists\nwrite memory',
};
const sol5 = {
  'GUICHET-02': `curl.exe -I ${BIL}`,
  'srv-web01': `systemctl status billetterie\n${pw('journalctl -u billetterie -n 10')}\ncurl http://127.0.0.1:8080/sante\nnc -zv -w 3 srv-bdd01 3306`,
  'srv-bdd01': `systemctl status mariadb\n${pw('journalctl -u mariadb -n 15')}\ndf -h\nsudo du -h --max-depth=1 /var\nls -lh ${DIR}\nsudo tail -n 1 ${DIR}/billetterie-2028-03-10.sql\nsudo tail -n 1 ${DIR}/billetterie-2028-03-09.sql\nsudo tail -n 1 ${DIR}/billetterie-2028-03-08.sql\nls ${DIR}/billetterie-2028-03-0[3-7].sql\nsudo rm ${DIR}/billetterie-2028-03-0[3-7].sql\ndf -h /\nsudo systemctl start mariadb\nsystemctl status mariadb\nsudo ${S.SCR}\nsudo tail -n 1 ${DIR}/billetterie-2028-03-10.sql\ndf -h /`,
};

// ===================================================================== 6. le problème : cinq pourquoi, chronologie, historique
const BANC = [
  { q: 'Pourquoi la vente s\'est-elle arrêtée le 10 mars ?', o: [['a1', 'Parce que l\'application ne joignait plus la base de données'], ['a2', 'Parce que le réseau des guichets était coupé'], ['a3', 'Parce que nginx était arrêté']], w: { a1: 'Le code 503 et le journal de l\'application le disent.' } },
  { q: 'Pourquoi la base ne répondait-elle plus ?', o: [['b1', 'Parce que quelqu\'un l\'avait arrêtée à la main'], ['b2', 'Parce qu\'elle n\'a pas pu redémarrer après les mises à jour de 5 h 30'], ['b3', 'Parce que son port 3306 était filtré']], w: { b2: 'Le journal de mariadb montre le refus de démarrage, à 5 h 31.' } },
  { q: 'Pourquoi n\'a-t-elle pas pu redémarrer ?', o: [['c1', 'Parce que la mise à jour contenait un défaut'], ['c2', 'Parce que la mémoire du serveur était pleine'], ['c3', 'Parce que le disque était plein à 100 %']], w: { c3: '« Error number 28 means \'No space left on device\' ».' } },
  { q: 'Pourquoi le disque était-il plein ?', o: [['d1', 'Parce que les copies de nuit s\'accumulent et que rien ne les efface'], ['d2', 'Parce que la base de données a doublé de taille'], ['d3', 'Parce que le disque de 20 Go est trop petit']], w: { d1: 'Chaque copie pèse 1,9 Go, la base 2,7 Go et ne bouge presque pas. Un disque plus grand aurait seulement retardé la date.' } },
  { q: 'Pourquoi rien ne les efface-t-il ?', o: [['e1', 'Parce qu\'on a oublié de faire le ménage après le dernier arrêt'], ['e2', 'Parce que personne n\'a décidé combien de copies garder : la fiche dit « à compléter », et aucune alerte ne prévient'], ['e3', 'Parce que le prestataire a mal travaillé']], w: { e2: 'Une décision manquante, une fiche incomplète, aucune alerte : trois choses que l\'on peut corriger. Accuser quelqu\'un ne corrige rien.' } },
];
const BON5 = ['a1', 'b2', 'c3', 'd1', 'e2'];
const EV6 = [['n1', 10, 2, 30, 'srv-bdd01', 'cron lance la sauvegarde de nuit'], ['n2', 10, 2, 34, 'srv-bdd01', 'la sauvegarde s\'arrête : « Got errno 28 on write »'], ['x1', 10, 3, 12, 'srv-web01', 'un robot essaie /wp-login.php : code 404'], ['n3', 10, 5, 30, 'srv-bdd01', 'redémarrage après les mises à jour de nuit'], ['n4', 10, 5, 31, 'srv-bdd01', 'mariadb refuse de démarrer : « No space left on device »'], ['x2', 10, 5, 31, 'srv-web01', 'redémarrage après les mises à jour, tous les services actifs'], ['n5', 10, 8, 5, 'srv-web01', 'l\'application répond 503 : base injoignable'], ['n6', 10, 8, 12, 'Tickets', 'Maxime appelle : aucun guichet ne vend'], ['x3', 10, 8, 20, 'sw-etage1', 'le port de PC-COMM02 passe à l\'état up'], ['n7', 10, 9, 39, 'srv-bdd01', 'cinq anciennes copies effacées, mariadb redémarre'], ['n8', 10, 9, 41, 'Tickets', 'les guichets vendent de nouveau'], ['x4', 10, 11, 2, 'Tickets', 'Thomas demande un second écran']]
  .map(([id, d, h, m, src, txt]) => ({ id, t: J(d, h, m), src, txt })), EVOK = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'];
const vieux = (id, d, dur, title, text, by, sol) => ({ id, title, text, by, open: d, status: 'Clos', solved: d + dur * 6e4, tech: 'quentin', grp: 'n2', urg: 5, imp: 4, cat: 'Logiciel > Billetterie', fu: [{ t: d + dur * 6e4, by: 'quentin', kind: 'Solution', text: sol, priv: false }] }), Z = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h - 1, mi);
const plein = (x, e) => `Cause : le disque de srv-bdd01 était plein, la base s'est arrêtée.\nCe qui a été fait : ${x} anciennes copies effacées à la main, mariadb relancé.\nVérifié : ${e}`;
const HIST = [{ d: '14/10/2027', cause: 'Guichet mal branché', min: 22 }, { d: '07/12/2027', cause: 'Disque de la base plein', min: 63, tk: 3127 }, { d: '04/01/2028', cause: 'Poste en panne', min: 35 }, { d: '18/01/2028', cause: 'Disque de la base plein', min: 48, tk: 3214 }, { d: '14/02/2028', cause: 'Disque de la base plein', min: 71, tk: 3301 }, { d: '07/03/2028', cause: 'Serveur de noms arrêté', min: 41, tk: 3411 }, { d: '09/03/2028', cause: 'Règle de filtrage trop large', min: 53, tk: 3420 }, { d: '10/03/2028', cause: 'Disque de la base plein', min: 94, tk: 3428 }];
const TK6 = [
  vieux(3127, Z(2027, 12, 7, 9, 4), 63, 'Billetterie en panne aux guichets', 'La page dit « momentanément indisponible » sur tous les guichets.', 'maxime', plein('huit', 'un billet vendu au guichet 3.')), vieux(3198, Z(2028, 1, 11, 14, 20), 25, 'Guichet 5 très lent', 'La page met une minute à s\'ouvrir, seulement chez moi.', 'sarah', 'Cause : le poste avait 40 onglets ouverts.\nCe qui a été fait : navigateur fermé, poste redémarré.\nVérifié : page ouverte en une seconde.'),
  vieux(3214, Z(2028, 1, 18, 8, 32), 48, 'Vente impossible ce matin', 'Impossible de vendre depuis l\'ouverture. Même message qu\'en décembre.', 'antoine', plein('sept', 'page affichée, code 200.')), vieux(3301, Z(2028, 2, 14, 8, 21), 71, 'La vente est momentanément indisponible', 'Tous les guichets affichent ce message.', 'sarah', plein('six', 'vente testée par Sarah.')),
  vieux(3411, J(7, 9, 12), 41, 'Aucun site ne s\'ouvre par son nom', 'Ni la billetterie, ni l\'intranet.', 'thomas', 'Cause : le serveur de noms refusait de démarrer, un point-virgule manquait.\nCe qui a été fait : fichier corrigé, service relancé.\nVérifié : l\'intranet s\'ouvre depuis PC-COMM02.'),
  vieux(3420, J(9, 8, 3), 53, 'Billetterie en panne aux guichets', 'La page tourne sans fin sur tous les guichets.', 'maxime', 'Cause : une ligne de filtrage ajoutée la veille bloquait les guichets.\nCe qui a été fait : ligne déplacée après l\'autorisation.\nVérifié : les deux guichets vendent, la base reste fermée.'),
  vieux(3428, J(10, 8, 12), 89, 'Aucun guichet ne vend', 'Message « momentanément indisponible » partout, une file à la porte 1.', 'maxime', plein('cinq', 'page affichée sur les deux guichets.')),
];
const nuits = (L, a, b, tronc) => { const H = L.H['srv-bdd01']; for (let d = a; d <= b; d++) S.dump(H, `2028-03-${String(d).padStart(2, '0')}`, d !== tronc); }, hors = (n, m) => `${String(n).padStart(2, '0')}/${String(m).padStart(2, '0')}`;

// ===================================================================== 7. le script corrigé et sa fiche
const SCR2 = `#!/bin/bash
# Sauvegarde de nuit de la base billetterie, lancée par cron à 2 h 30.
# Garde les cinq dernières nuits. Voir /srv/doc/sauvegarde-billetterie.md
DEST=/var/backups/billetterie
JOUR=$(date +%F)
JOURNAL=/var/log/sauvegarde-billetterie.log
if mariadb-dump --single-transaction billetterie > "$DEST/billetterie-$JOUR.sql"; then
  echo "$JOUR sauvegarde terminée" >> "$JOURNAL"
  find "$DEST" -name 'billetterie-*.sql' -mtime +4 -delete
else
  echo "$JOUR ECHEC de la sauvegarde, aucune copie effacée" >> "$JOURNAL"
fi
`;
const FICHE = `# Sauvegarde de la base billetterie (srv-bdd01)
Mise à jour : 14 mars 2028, changement 71

## Rétention
Cinq nuits sur le disque. Une copie par semaine part sur le serveur de sauvegarde.

## Vérifier
tail -n 1 de la dernière copie : elle finit par « Dump completed ». df -h : moins de 80 %.

## Revenir en arrière
Remettre /usr/local/sbin/sauvegarde-billetterie.sh.bak à la place du script.
`;
const FD = '/srv/doc/sauvegarde-billetterie.md', sol7 = {
  'srv-bdd01': `${pw('-i')}\ncat ${S.SCR}\nls -lh ${DIR}\ncp ${S.SCR} ${S.SCR}.bak\nfind ${DIR} -name 'billetterie-*.sql' -mtime +4\n${bloc(S.SCR, SCR2)}\nbash -n ${S.SCR}\n${S.SCR}\ntail -n 2 /var/log/sauvegarde-billetterie.log\nls -lh ${DIR}\ntail -n 1 ${DIR}/billetterie-2028-03-14.sql\ndf -h /\ncat /etc/cron.d/sauvegarde-billetterie\n${bloc(FD, FICHE)}\ncat ${FD}\nexit`,
  'GUICHET-02': `curl.exe -I ${BIL}`,
};
// essais du script dans une copie de l'infrastructure : l'état de la mission n'est pas touché
const bac = (L, prep) => { const C = A.clone(L), H = C.H['srv-bdd01']; C.mute = true; prep && prep(C, H); if (H.fs[S.SCR]) A.run(C, 'srv-bdd01', 'root', '/bin/bash ' + S.SCR, '/root'); return C; };
const memoF = new WeakMap(), memo = (L, k, f) => { const s = (A.file(L, 'srv-bdd01', S.SCR) || '') + '|' + dumps(L).join(), c = memoF.get(L) || {}; if (c[k] && c[k][0] === s) return c[k][1]; const v = f(); c[k] = [s, v]; memoF.set(L, c); return v; };
const rotOk = L => memo(L, 'rot', () => { const C = bac(L, (C2, H) => { S.dump(H, '2028-02-02'); S.dump(H, '2028-02-20'); }), l = dumps(C); return !l.includes('billetterie-2028-02-02.sql') && !l.includes('billetterie-2028-02-20.sql') && l.filter(f => age(C, f) < 4).length >= 3 && l.some(f => age(C, f) < .5 && entier(C, f)); });
const echecOk = L => memo(L, 'ech', () => { const C = bac(L, (C2, H) => { S.dump(H, '2028-02-02'); X.stopUnit(C2, H, 'mariadb.service'); }); return dumps(C).includes('billetterie-2028-02-02.sql'); });

// ===================================================================== textes de référence pour les missions écrites
const ESC3 = 'Constat : depuis 9 h 43, le siège n\'a plus Internet. Contrat FO-20418. Le réseau interne fonctionne.\nDéjà testé : sur rt-siege, l\'interface Gi0/0/1 est up, sans erreur, et la passerelle 198.51.100.1 ne répond plus.\nImpact : 96 personnes sans messagerie ni site extérieur. La vente aux guichets continue.\nAttendu : rétablissement sous 4 heures, comme prévu au contrat, et un premier retour avant 11 h.';
const USA3 = 'Bonjour, l\'accès à Internet et la messagerie sont coupés depuis 9 h 43. L\'intranet et la vente aux guichets fonctionnent : vous pouvez continuer à les utiliser. Gardez vos messages en attente, ils partiront seuls. Prochain point à 11 h.';
const DIR3 = 'Depuis 9 h 43, les 96 personnes des bureaux n\'ont plus ni messagerie ni Internet. La vente aux guichets n\'est pas touchée. La panne est chez notre opérateur, prévenu à 10 h 10 ; son contrat prévoit un retour avant 14 h 10. Prochain point à 11 h. Décision à préparer : si rien ne bouge à midi, la comptabilité passera ses virements depuis un téléphone partagé.';
const DIR8 = 'Samedi 18 mars, les guichets n\'ont pas pu vendre de 13 h 05 à 14 h 10, et la comptabilité n\'a pas eu accès à ses outils. Tout fonctionne depuis 14 h 15, avant l\'ouverture des portes à 15 h 30. Trois réglages faits sans essai complet sont en cause. Pour éviter que cela revienne, nous proposons une recette obligatoire après chaque intervention. Décision attendue lundi.';
const USA8 = 'Bonjour, la vente est rétablie depuis 14 h 10 : vous pouvez rouvrir vos guichets. L\'imprimante reste arrêtée. Proposez le billet sur téléphone, et appelez le 210 si un client n\'en a pas. Hugo passe la remettre en service avant 15 h.';
const sol8 = {
  'GUICHET-02': `ipconfig\nping 10.10.30.1\narp -a\ncurl.exe -I ${BIL}`,
  'sw-billet': 'enable\nshow mac address-table address 001b.a96a.0c08\nconfigure terminal\ninterface Gi1/0/9\ndescription IMP-GUICHET, isolee, adresse en double\nshutdown\nend\nwrite memory',
  'srv-web01': `curl -I ${BIL}\nsystemctl status billetterie\n${pw('systemctl enable --now billetterie')}\ncurl http://127.0.0.1:8080/sante\ncurl -I ${BIL}`,
  'PC-COMPTA01': `ipconfig\nipconfig /renew\ncurl.exe -I ${INT}`,
  'sw-coeur': 'enable\nshow interfaces trunk\nconfigure terminal\ninterface Gi1/0/23\nswitchport trunk allowed vlan add 10,20,30\nend\nshow interfaces trunk\nwrite memory',
};
const ORD8 = ['GUICHET-02', 'sw-billet', 'srv-web01', 'PC-COMPTA01', 'sw-coeur', 'PC-COMPTA01', 'GUICHET-02'];

G.LABS = [
// ======================================================================= 1
{ id: 'btsdepan-1', n: 1, t0: J(6, 8, 47), title: 'Le guichet 2 ne s\'ouvre pas', level: 'Fondation', mins: 18, firstWindow: 't:GUICHET-02',
  routers: { 'GUICHET-02': {}, 'GUICHET-03': {}, 'sw-billet': {} }, brancher: { 'GUICHET-02': ['sw-billet', 'Gi1/0/12'] },
  after(L, H) { H.msg(L, 'sw-billet', J(5, 18, 12), '%LINK-3-UPDOWN: Interface GigabitEthernet1/0/3, changed state to down'); H.msg(L, 'sw-billet', J(5, 18, 13), '%LINK-3-UPDOWN: Interface GigabitEthernet1/0/12, changed state to up'); },
  tk: { seq: 3405, tk: [{ id: 3405, key: 'g2', title: 'Le guichet 2 n\'a plus de réseau', text: 'Bonjour, ce matin mon poste dit « Vous n\'êtes pas connecté ». Sarah, au guichet 3, travaille normalement. Rien n\'a changé, à part le ménage de dimanche soir derrière les meubles.\nMaxime', by: 'maxime', open: J(6, 8, 38), urg: 3, imp: 2, cat: 'Réseau > Accès à internet' }],
    ap: [{ p: 'maxime', q: 'Depuis quand est-ce en panne ?', a: 'Depuis que j\'ai allumé, à 8 h 30. Samedi, tout allait bien.', f: 'Marchait samedi, en panne lundi à 8 h 30' }, { p: 'maxime', q: 'Et tes voisins ?', a: 'Sarah, au guichet 3, vend sans souci.', f: 'GUICHET-03 fonctionne' }, { p: 'maxime', q: 'Qu\'est-ce qui a changé ?', a: 'Rien ! Enfin… dimanche soir, l\'équipe de ménage a tiré les meubles. Il y avait des câbles par terre.', f: 'Câbles déplacés dimanche soir' }] },
  brief: `<p>Lundi 6 mars, 8 h 47. Maxime ne peut pas vendre. À un mètre de lui, Sarah vend sans souci. Son ticket est dans l'onglet <b>Assistance</b>.</p>
  <ol class="must"><li>Constate la panne sur <b>GUICHET-02</b> avec <code>ipconfig</code>.</li><li>Compare avec <b>GUICHET-03</b>, qui marche.</li><li>Sur <b>sw-billet</b>, trouve le port de Maxime et son VLAN.</li><li>Range ce port dans le VLAN 30, <code>BILLETTERIE</code>, comme celui de Sarah.</li><li>Sur le poste, redemande une adresse, puis ouvre la billetterie.</li><li>Enregistre la configuration du switch.</li></ol>
  <pre class="cfgx">show interfaces status        <span class="cm">chaque port, son état, son VLAN</span>
configure terminal
interface Gi1/0/<span class="ch">??</span>
switchport mode access
switchport access vlan <span class="ch">??</span>
end
write memory</pre>
  <p class="bdp-safe">Tout est simulé. Si tu te perds, le bouton de réinitialisation remet la mission au départ.</p>`,
  objectives: [
    { t: 'La panne est constatée sur GUICHET-02', c: L => A.seen(L, 'ipconfig', e => e.h === 'GUICHET-02' && e.src === 'apipa') || A.seen(L, 'compare') },
    { t: 'Le poste sain a servi de comparaison', c: L => A.seen(L, 'ipconfig', e => e.h === 'GUICHET-03') || A.seen(L, 'ping', e => e.h === 'GUICHET-03') || A.seen(L, 'compare') },
    { t: 'L\'état des ports de sw-billet a été lu', c: L => A.show(L, 'sw-billet', ['status', 'vlan', 'mac']) },
    { t: 'La prise du guichet 2 est dans le VLAN 30', c: L => { const p = prise(L, 'GUICHET-02'); return !!p && p.mode === 'access' && p.acc === 30; } },
    { t: 'GUICHET-02 a une adresse du réseau 10.10.30.0 et ouvre la billetterie', c: L => lan(L, 'GUICHET-02', 30) && vu(L, e => e.from === 'GUICHET-02' && e.code === 200) },
    { t: 'Le réglage corrigé est enregistré sur le switch', c: L => { const p = prise(L, 'GUICHET-02'); return !!p && p.acc === 30 && A.saved(L, 'sw-billet'); } },
  ],
  hints: ['Sur GUICHET-02, <code>ipconfig</code> montre une adresse en <code>169.254</code> : le poste a demandé une adresse, personne n\'a répondu. Sur GUICHET-03, l\'adresse est en <code>10.10.30</code>.', 'Sur <b>sw-billet</b>, tape <code>enable</code>, puis <code>show interfaces status</code>. Cherche les ports <code>connected</code>. Un seul n\'a pas d\'étiquette, et son VLAN n\'est pas 30.', 'C\'est le port <code>Gi1/0/12</code>, resté dans le VLAN 1. <code>configure terminal</code>, <code>interface Gi1/0/12</code>, puis les deux lignes <code>switchport</code> du brief.', 'Les commandes complètes : <code>switchport mode access</code> (un poste derrière ce port), <code>switchport access vlan 30</code> (le bon réseau), <code>end</code>, <code>write memory</code>. Sur GUICHET-02 : <code>ipconfig /renew</code> redemande une adresse, et <code>curl.exe -I https://billetterie.aurora-sport.fr/</code> doit afficher <code>200</code>.'],
  solOrder: ['GUICHET-02', 'GUICHET-03', 'sw-billet', 'GUICHET-02'], solution: sol1 },
// ======================================================================= 2
{ id: 'btsdepan-2', n: 2, t0: J(7, 9, 20), title: 'Tout marche, sauf les noms', level: 'Fondation', mins: 22, firstWindow: 't:PC-COMM02',
  routers: { 'PC-COMM02': {}, 'srv-dns01': {} },
  after(L, H) { const D = L.H['srv-dns01']; H.at(L, J(7, 9, 2), () => { H.sudo(L, D, 'sofiane', '/usr/bin/nano /etc/bind/named.conf.options'); H.F(D, '/etc/bind/named.conf.options', T.options({ oubli: true }), 0o644, 0, 0, L.now); }); H.at(L, J(7, 9, 4), () => { H.sudo(L, D, 'sofiane', '/usr/bin/systemctl restart named'); H.relance(L, D, 'named'); }); },
  tk: { seq: 3411, tk: [{ id: 3411, key: 'dns', title: 'Aucun site ne s\'ouvre par son nom', text: 'Ni la billetterie, ni l\'intranet, ni les sites extérieurs. Pourtant, le voyant réseau est normal. Mes voisins ont la même chose.\nThomas', by: 'thomas', open: J(7, 9, 12), urg: 4, imp: 4, cat: 'Réseau > Accès à internet' }], cal: [[7, 'chg', 'Sofiane : restreindre les questions au DNS aux réseaux d\'Aurora, 9 h']],
    ap: [{ p: 'sofiane', q: 'Tu as touché au serveur de noms ce matin ?', a: 'Oui, à 9 h 02. J\'ai limité les questions aux réseaux d\'Aurora. Garde cette restriction, elle est voulue.', f: 'named.conf.options modifié à 9 h 02' }, { p: 'thomas', q: 'Est-ce que quelque chose s\'ouvre encore ?', a: 'Rien. Mais mon appel par l\'ordinateur, déjà lancé, n\'a pas coupé.', f: 'Les connexions déjà ouvertes tiennent' }] },
  brief: `<p>Mardi, 9 h 20. Thomas et ses voisins n'ouvrent plus aucun site. À 9 h, Sofiane a changé un réglage sur le serveur de noms. Il est en réunion.</p>
  <ol class="must"><li>Depuis <b>PC-COMM02</b>, prouve que le chemin est bon et que le nom ne l'est pas : un essai vers <code>10.10.20.80</code>, un essai avec <code>nslookup</code>.</li><li>Sur <b>srv-dns01</b>, lis le journal du service <code>named</code>.</li><li>Garde une copie du fichier fautif avant d'y toucher.</li><li>Corrige-le. La restriction voulue par Sofiane doit rester : seuls les réseaux d'Aurora posent des questions.</li><li>Relis avec <code>named-checkconf</code>, relance, puis refais le test de Thomas.</li></ol>
  ${pwNote}`,
  objectives: [
    { t: 'Le serveur web répond par son adresse depuis PC-COMM02', c: L => A.seen(L, 'ping', e => e.h === 'PC-COMM02' && e.ip === '10.10.20.80' && e.ok) || A.seen(L, 'tnc', e => e.h === 'PC-COMM02' && e.ip === '10.10.20.80' && e.ok) },
    { t: 'L\'échec de la traduction du nom a été constaté', c: L => A.seen(L, 'nslookup', e => e.h === 'PC-COMM02' && e.rcode === 'timeout' || e.h === 'PC-COMM02' && e.rcode === 'refused') },
    { t: 'Le journal du service de noms a été lu', c: L => A.journal(L, 'srv-dns01', 'named') },
    { t: 'Une copie du fichier fautif existe', c: L => { const H = L.H['srv-dns01'], f = T.options({ oubli: true }); return Object.keys(H.fs).some(p => p !== '/etc/bind/named.conf.options' && H.fs[p].t === 'f' && H.fs[p].c === f); } },
    { t: 'Le service tourne, et la restriction de Sofiane est toujours là', c: L => { const n = L.H['srv-dns01'].named; return A.active(L, 'srv-dns01', 'named') && !!n && !!n.cfg.allowQ && JSON.stringify(n.cfg.allowQ).includes('10.10.0.0/16') && !/"any"/.test(JSON.stringify(n.cfg.allowQ)); } },
    { t: 'PC-COMM02 ouvre l\'intranet par son nom', c: L => vu(L, e => e.from === 'PC-COMM02' && /^intranet/.test(e.host) && e.code === 200) },
  ],
  hints: ['Deux tests séparent les causes : <code>ping 10.10.20.80</code> n\'utilise aucun nom, <code>nslookup intranet.aurora-sport.fr</code> ne teste que les noms. Le premier passe, le second échoue.', 'Sur srv-dns01 : <code>sudo journalctl -u named -n 20</code>. Une ligne donne le fichier, le numéro de ligne et ce qui manque.', 'La faute est souvent <b>juste avant</b> l\'endroit indiqué. Copie d\'abord : <code>sudo cp /etc/bind/named.conf.options /etc/bind/named.conf.options.panne</code>. Puis ouvre le fichier avec <code>sudo nano</code>.', 'À la fin de la ligne <code>allow-query { localhost; 10.10.0.0/16; }</code>, ajoute le point-virgule qui ferme l\'instruction : <code>};</code>. Ensuite <code>sudo named-checkconf</code> (aucun message : c\'est bon), <code>sudo systemctl restart named</code>, et sur le poste <code>curl.exe -I https://intranet.aurora-sport.fr/</code>.'],
  solOrder: ['PC-COMM02', 'srv-dns01', 'PC-COMM02'], solution: sol2 },
// ======================================================================= 3
{ id: 'btsdepan-3', n: 3, t0: J(8, 10, 5), title: 'La panne n\'est pas chez nous', level: 'Intermédiaire', mins: 28, firstWindow: 'c:glpi',
  routers: { 'rt-siege': {} },
  after(L) { L.N.wan = 'mort'; L.N.wanDepuis = '00:22:14'; },
  tk: { seq: 3417, crFor: 'Coupure Internet du 8 mars : deux lecteurs t\'attendent, les utilisateurs et la direction.', tk: [
    { id: 3414, key: 'p', title: 'Plus d\'Internet au siège', text: 'Cinq appels depuis 9 h 45 : plus de messagerie, plus de sites extérieurs. L\'intranet et la billetterie marchent. Je te le passe, ce n\'est pas de mon niveau.\nLéa', by: 'lea', open: J(8, 9, 51), grp: 'n2' }, { id: 3415, key: 'th', title: 'Mes courriels restent bloqués', text: 'J\'ai un devis à envoyer avant midi, il reste dans la boîte d\'envoi. L\'intranet s\'ouvre, lui.\nThomas', by: 'thomas', open: J(8, 9, 54) }, { id: 3416, key: 'cl', title: 'La banque en ligne ne s\'ouvre pas', text: 'Les virements des salaires partent aujourd\'hui, avant 16 h. Impossible d\'ouvrir le site de la banque.\nClaire', by: 'claire', open: J(8, 9, 58) }, { id: 3417, key: 'sa', title: 'L\'imprimante du guichet manque d\'encre', text: 'Les billets sont pâles. Ça se lit encore, mais il faudrait une cartouche.\nSarah', by: 'sarah', open: J(8, 10, 1), cat: 'Matériel > Imprimante' }] ,
    ap: [{ p: 'lea', q: 'Qui appelle, et de quels bureaux ?', a: 'Tous les étages : comptabilité, commerce, communication. Personne aux guichets.', f: 'Tous les bureaux sont touchés, pas les guichets' }, { p: 'lea', q: 'À quelle heure, le premier appel ?', a: '9 h 45. La personne m\'a dit que ça venait de couper.', f: 'Début vers 9 h 43' }, { p: 'antoine', q: 'La vente continue ?', a: 'Aux guichets, oui, tout est chez nous. Et la vente en ligne est hébergée ailleurs, elle tourne.', f: 'La vente n\'est pas touchée' }] },
  brief: `<p>Mercredi, 10 h 05. Plus de messagerie ni de sites extérieurs dans les bureaux. Léa t'a passé le ticket <b>3414</b>. Quentin est en congé, Sofiane en formation : c'est toi qui qualifies, et qui décides à qui passer la main.</p>
  <ol class="must"><li>Sur <b>rt-siege</b>, prouve de quel côté se trouve la panne : <code>show interfaces Gi0/0/1</code>, puis un <code>ping</code> vers la passerelle de l'opérateur, <code>198.51.100.1</code>.</li><li>Qualifie le ticket 3414 : catégorie, urgence, impact.</li><li>Relie-lui les tickets qui décrivent la même panne. Un seul ne la décrit pas.</li><li>Escalade : attribue-le au fournisseur <b>Télévia</b>, écris-lui avec le <b>modèle d'escalade</b>, puis passe le ticket « En attente ». Le contrat est dans <b>Outils &gt; Documents</b>.</li><li>Dans <b>Outils &gt; Comptes rendus</b>, préviens les utilisateurs, puis la direction.</li></ol>`,
  objectives: [
    { t: 'L\'interface vers l\'opérateur a été lue, et sa passerelle testée', c: L => A.show(L, 'rt-siege', ['int', 'brief', 'desc']) && A.seen(L, 'ping', e => e.h === 'rt-siege' && e.ip === X.net.FAI && !e.ok) },
    { t: 'Le ticket 3414 est qualifié : accès à Internet, impact et urgence hauts ou plus', c: L => { const t = M.t(L, 'p'); return t.cat === 'Réseau > Accès à internet' && t.urg >= 4 && t.imp >= 4; } },
    { t: 'Les deux doublons sont liés, et seulement eux', c: L => { const t = M.t(L, 'p'), l = t.liens.map(x => x.id); return l.includes(3415) && l.includes(3416) && !l.includes(3417); } },
    { t: 'Télévia a reçu un message complet : quatre rubriques, une heure, le contrat', c: L => { const t = M.t(L, 'p'); return t.frs === 'televia' && t.fu.some(f => f.by === 'moi' && M.rempli(f.text, 'esc').length === 4 && /FO-?\s?20418/i.test(f.text) && /\d{1,2}\s?(h|:)/.test(f.text)); } },
    { t: 'Le ticket attend le fournisseur, avec sa raison', c: L => { const t = M.t(L, 'p'); return t.status === 'En attente' && t.why === 'Fournisseur'; } },
    { t: 'Les utilisateurs et la direction sont prévenus', c: L => ['usagers', 'direction'].every(d => L.T.cr.some(r => r.to === d && r.sent && M.bon(d, r.text))) },
  ],
  hints: ['Commence par le terminal : <code>show interfaces Gi0/0/1</code> dit <code>up, line protocol is up</code>. Notre câble est bon. <code>ping 198.51.100.1</code> n\'obtient que des points : l\'opérateur ne répond plus.', 'Impact : tous les bureaux, mais la vente continue. Urgence : les salaires partent avant 16 h. « Haute » et « Haut » se défendent très bien. Dans le ticket, colonne de droite, puis <b>Sauvegarder</b>.', 'Thomas et Claire décrivent la même coupure ; Sarah parle d\'encre. Pour Télévia : <b>Répondre</b>, <b>Modèle d\'escalade</b>, et remplis les quatre rubriques. N\'oublie ni <code>9 h 43</code> ni <code>FO-20418</code>.', 'Après l\'envoi, change le <b>Statut</b> en « En attente », raison « Fournisseur », et choisis Télévia dans <b>Fournisseur</b>. Pour les deux comptes rendus, la colonne <b>Relecture</b> te dit ce qui manque : chaque point rouge se corrige en ajoutant une phrase.'],
  solutionSteps: ['Terminal rt-siege : <code>enable</code>, <code>show interfaces Gi0/0/1</code> (up/up), <code>ping 198.51.100.1</code> (aucune réponse).', 'Ticket 3414 : catégorie « Réseau &gt; Accès à internet », urgence Haute, impact Haut, fournisseur Télévia, Sauvegarder.', 'Dans <b>Liens</b> : 3415 et 3416, « Duplique ». Pas 3417.', 'Répondre, Modèle d\'escalade : constat avec 9 h 43 et FO-20418, essais, impact, attendu. Ajouter.', 'Statut « En attente », raison « Fournisseur », Sauvegarder.', 'Comptes rendus : un message aux utilisateurs (quoi faire, prochain point à 11 h), un à la direction (effet, heures, suite).'],
  solve(L) { joue(L, { 'rt-siege': `enable\nshow interfaces Gi0/0/1\nping ${X.net.FAI}` }, ['rt-siege']); act(L, 'tk.set', { id: 3414, p: { cat: 'Réseau > Accès à internet', urg: 4, imp: 4, frs: 'televia' } }); act(L, 'tk.lien', { id: 3414, to: 3415 }); act(L, 'tk.lien', { id: 3414, to: 3416 }); act(L, 'tk.rep', { id: 3414, kind: 'Suivi', text: ESC3, priv: true }); act(L, 'tk.set', { id: 3414, p: { status: 'En attente', why: 'Fournisseur' } }); act(L, 'cr.env', { to: 'usagers', text: USA3 }); act(L, 'cr.env', { to: 'direction', text: DIR3 }); } },
// ======================================================================= 4
{ id: 'btsdepan-4', n: 4, t0: J(9, 8, 5), title: 'Le ping passe, la page non', level: 'Intermédiaire', mins: 26, firstWindow: 't:GUICHET-02',
  routers: { 'GUICHET-02': {}, 'PC-COMPTA01': {}, 'rt-siege': {} }, ios: { 'rt-siege': 'ip access-list extended BILLETTERIE-IN\n25 deny tcp 10.10.30.0 0.0.0.255 10.10.20.0 0.0.0.255 log' },
  after(L, H) { H.msg(L, 'rt-siege', J(8, 18, 41), '%SYS-5-CONFIG_I: Configured from console by sofiane on vty0 (10.10.99.50)'); },
  tk: { seq: 3420, tk: [{ id: 3420, key: 'acl', title: 'Billetterie en panne aux guichets', text: 'La page tourne sans fin, puis « a mis trop de temps à répondre ». Tous les guichets. Première vente à 9 h.\nMaxime', by: 'maxime', open: J(9, 8, 3), urg: 5, imp: 4, cat: 'Logiciel > Billetterie' }], cal: [[8, 'chg', 'Sofiane : interdire aux guichets l\'administration et la base des serveurs, 18 h 40']],
    ap: [{ p: 'sofiane', q: 'Qu\'as-tu changé hier soir ?', a: 'J\'ai ajouté une interdiction : les guichets ne doivent joindre ni l\'administration ni la base. Avec « log », pour garder une trace. Elle doit rester, mais à la bonne place.', f: 'Une ligne ajoutée à BILLETTERIE-IN le 8 mars à 18 h 40' }, { p: 'claire', q: 'La billetterie s\'ouvre-t-elle dans tes bureaux ?', a: 'Oui, à l\'instant.', f: 'Les bureaux ouvrent la page' }] },
  brief: `<p>Jeudi, 8 h 05. Aucun guichet n'ouvre la billetterie. Dans les bureaux, elle s'ouvre. Première vente dans 55 minutes.</p>
  <p>Hier soir, Sofiane a renforcé la liste <code>BILLETTERIE-IN</code>, posée à l'entrée du réseau des guichets.</p>
  <ol class="must"><li>Sur <b>GUICHET-02</b>, montre la différence entre un <code>ping</code> et un essai du port 443 vers <code>10.10.20.80</code>.</li><li>Refais l'essai du port depuis <b>PC-COMPTA01</b>.</li><li>Sur <b>rt-siege</b>, lis la liste et ses compteurs. Quelle ligne arrête la vente ?</li><li>Corrige. L'intention de Sofiane reste : un guichet n'atteint ni la base (<code>10.10.20.90</code>, port 3306), ni l'administration des serveurs (port 22).</li><li>Refais le test de Maxime, puis enregistre.</li></ol>`,
  objectives: [
    { t: 'Depuis GUICHET-02 : le ping passe, le port 443 non', c: L => A.seen(L, 'ping', e => e.h === 'GUICHET-02' && e.ip === '10.10.20.80' && e.ok) && A.seen(L, 'tnc', e => e.h === 'GUICHET-02' && e.ip === '10.10.20.80' && e.port === 443 && !e.ok) },
    { t: 'Depuis PC-COMPTA01, le même port répond', c: L => A.seen(L, 'tnc', e => e.h === 'PC-COMPTA01' && e.port === 443 && e.ok) || vu(L, e => e.from === 'PC-COMPTA01' && e.code === 200) },
    { t: 'La liste de filtrage et ses compteurs ont été lus', c: L => A.show(L, 'rt-siege', ['acl', 'run']) },
    { t: 'Les deux guichets ouvrent la billetterie', c: L => vend(L, 'GUICHET-02') && vend(L, 'GUICHET-03') && vu(L, e => e.from === 'GUICHET-02' && e.code === 200) },
    { t: 'La base et l\'administration restent fermées aux guichets, liste toujours en place, vente ouverte', c: L => A.port(L, 'rt-siege', 'Gi0/0/0.30').agIn === 'BILLETTERIE-IN' && vend(L, 'GUICHET-02') && A.porte(L, 'GUICHET-02', '10.10.20.90', 3306) === 'filtre' && ['80', '90', '53'].every(x => A.porte(L, 'GUICHET-02', '10.10.20.' + x, 22) === 'filtre') },
    { t: 'La correction est enregistrée sur le routeur', c: L => vend(L, 'GUICHET-02') && A.saved(L, 'rt-siege') },
  ],
  hints: ['<code>ping 10.10.20.80</code>, puis <code>Test-NetConnection 10.10.20.80 -Port 443</code>. Le ping utilise ICMP, la page utilise TCP : une liste peut laisser passer l\'un et bloquer l\'autre.', 'Sur rt-siege : <code>enable</code>, puis <code>show access-lists</code>. Une ligne <code>deny</code> a des <code>matches</code>, et elle porte un petit numéro.', 'La liste se lit de haut en bas : la ligne 25 refuse tout le TCP vers les serveurs, avant que la ligne 30 n\'autorise le port 443. Il faut l\'autorisation <b>avant</b> l\'interdiction.', '<code>configure terminal</code>, <code>ip access-list extended BILLETTERIE-IN</code>, <code>no 25</code> (retire la ligne), puis <code>50 deny tcp 10.10.30.0 0.0.0.255 10.10.20.0 0.0.0.255 log</code> (la même, après l\'autorisation), <code>end</code>, <code>write memory</code>.'],
  solOrder: ['GUICHET-02', 'PC-COMPTA01', 'rt-siege', 'GUICHET-02'], solution: sol4 },
// ======================================================================= 5
{ id: 'btsdepan-5', n: 5, t0: J(10, 8, 35), title: 'Une panne, trois machines', level: 'Intermédiaire', mins: 32, firstWindow: 't:GUICHET-02',
  routers: { 'GUICHET-02': {}, 'srv-web01': {}, 'srv-bdd01': {} },
  prep(L) { nuits(L, 3, 10, 10); L.H['srv-bdd01'].mounts[0].target = 1; },
  after(L, H) { const B = L.H['srv-bdd01'], W = L.H['srv-web01']; X.jlog(L, B, 'CRON', '(root) CMD (/usr/local/sbin/sauvegarde-billetterie.sh)', 6, { t: J(10, 2, 30) }); H.at(L, J(10, 2, 34), () => X.jlog(L, B, 'sauvegarde-billetterie.sh', 'mariadb-dump: Got errno 28 on write', 3, {})); const m = B.mounts[0]; m.base = m.size; H.at(L, J(10, 5, 31), () => { X.jlog(L, B, 'kernel', 'Linux version 6.12.63+deb13-amd64 (debian-kernel@lists.debian.org)', 5); H.relance(L, B, 'mariadb'); }); delete m.base; H.at(L, J(10, 5, 32), () => H.relance(L, W, 'billetterie')); H.at(L, J(10, 8, 5), () => X.jlog(L, W, 'billetterie', 'ERREUR GET / : (2003, "Can\'t connect to MySQL server on \'srv-bdd01.aurora-sport.fr\' ([Errno 111] Connection refused)")', 3, { unit: 'billetterie.service' })); },
  tk: { seq: 3428, tk: [{ id: 3428, key: 'bdd', title: 'Aucun guichet ne vend', text: 'Message « La vente est momentanément indisponible » partout. Il y a déjà une file à la porte 1.\nMaxime', by: 'maxime', open: J(10, 8, 12), urg: 5, imp: 5, cat: 'Logiciel > Billetterie' }], cal: [[10, 'maint', 'Mises à jour et redémarrage des serveurs, 5 h 30']],
    ap: [{ p: 'quentin', q: 'Que s\'est-il passé cette nuit ?', a: 'Mises à jour à 5 h 30, avec un redémarrage des trois serveurs. Je n\'ai rien vu d\'anormal, mais je n\'ai pas testé la vente.', f: 'Serveurs redémarrés à 5 h 30' }, { p: 'quentin', q: 'Je peux effacer des sauvegardes ?', a: 'Les plus vieilles, oui : une copie par semaine part ailleurs. Garde au moins les deux dernières copies complètes, et vérifie qu\'elles le sont.', f: 'Garder au moins deux copies complètes' }] },
  brief: `<p>Vendredi, 8 h 35. Une file à la porte 1, et aucun guichet ne vend. Cette nuit, les serveurs ont redémarré après des mises à jour.</p>
  <ol class="must"><li>Lis le <b>code</b> renvoyé par la page depuis <b>GUICHET-02</b> : il dit quel étage est en cause.</li><li>Remonte la chaîne : <b>srv-web01</b>, son application, puis <b>srv-bdd01</b>. Lis les journaux.</li><li>Trouve pourquoi la base ne démarre pas, et ce qui prend la place.</li><li>Quentin autorise à effacer de vieilles sauvegardes. <b>Garde au moins les deux dernières copies complètes.</b> Attention : la plus récente est-elle complète ?</li><li>Relance la base, puis fais une sauvegarde neuve avec <code>/usr/local/sbin/sauvegarde-billetterie.sh</code>.</li><li>Termine par le test de Maxime.</li></ol>
  <p>Une copie complète finit par la ligne <code>Dump completed</code> : <code>sudo tail -n 1 fichier</code> le montre.</p>${pwNote}`,
  objectives: [
    { t: 'Le code 503 a été vu depuis GUICHET-02', c: L => vu(L, e => e.from === 'GUICHET-02' && e.code === 503) },
    { t: 'Le maillon muet est identifié depuis srv-web01', c: L => A.journal(L, 'srv-web01', 'billetterie') || A.seen(L, 'port', e => e.h === 'srv-web01' && e.port === 3306) || vu(L, e => e.from === 'srv-web01' && e.path === '/sante') },
    { t: 'Le journal de la base, sur srv-bdd01, a été lu', c: L => A.journal(L, 'srv-bdd01', 'mariadb') },
    { t: 'Le disque de srv-bdd01 est repassé sous 80 %', c: L => A.pct(L, 'srv-bdd01') < 80 },
    { t: 'Au moins deux copies complètes des nuits passées sont gardées, et la place est libérée', c: L => A.pct(L, 'srv-bdd01') < 80 && dumps(L).filter(f => f !== 'billetterie-2028-03-10.sql' && entier(L, f)).length >= 2 },
    { t: 'La base tourne, et GUICHET-02 affiche la page', c: L => A.active(L, 'srv-bdd01', 'mariadb') && vu(L, e => e.from === 'GUICHET-02' && e.code === 200) },
    { t: 'Une sauvegarde complète porte la date du 10 mars', c: L => entier(L, 'billetterie-2028-03-10.sql') },
  ],
  hints: ['Sur GUICHET-02 : <code>curl.exe -I https://billetterie.aurora-sport.fr/</code>. 502 voudrait dire « personne derrière nginx ». 503 : l\'application répond, et dit qu\'il lui manque quelque chose.', 'Sur srv-web01 : <code>sudo journalctl -u billetterie -n 10</code> nomme la machine et le port qui refusent. Sur srv-bdd01 : <code>systemctl status mariadb</code>, puis <code>sudo journalctl -u mariadb -n 15</code>, et <code>df -h</code>.', 'Cherche ce qui grossit : <code>sudo du -h --max-depth=1 /var</code>, puis <code>ls -lh /var/backups/billetterie</code>. La copie du 10 mars est plus petite que les autres : elle s\'est arrêtée en route.', 'Efface les copies du 3 au 7 mars, une par une ou avec <code>sudo rm /var/backups/billetterie/billetterie-2028-03-0[3-7].sql</code> (relis d\'abord avec <code>ls</code> à la place de <code>sudo rm</code>). Puis <code>sudo systemctl start mariadb</code>, <code>sudo /usr/local/sbin/sauvegarde-billetterie.sh</code>, et de nouveau <code>curl.exe -I</code> sur le guichet.'],
  solOrder: ['GUICHET-02', 'srv-web01', 'srv-bdd01', 'GUICHET-02'], solution: sol5 },
// ======================================================================= 6
{ id: 'btsdepan-6', n: 6, t0: J(13, 10, 0), title: 'Quatre fois la même panne', level: 'Avancé', mins: 35, firstWindow: 'c:glpi', routers: {},
  prep(L) { nuits(L, 8, 13); L.H['srv-bdd01'].mounts[0].target = 0.79; },
  tk: { seq: 3431, ev: EV6, hist: HIST, banc: BANC, tk: TK6, cal: [[7, 'chg', 'Sofiane : restriction du serveur de noms'], [8, 'chg', 'Sofiane : liste BILLETTERIE-IN'], [10, 'maint', 'Mises à jour et redémarrage des serveurs, 5 h 30']],
    ap: [{ p: 'antoine', q: 'Que te coûte un arrêt de la vente ?', a: 'Un vendredi matin, à peu près 40 billets par quart d\'heure qui partent ailleurs. Et des gens en colère.', f: 'Environ 40 billets perdus par quart d\'heure' }, { p: 'quentin', q: 'Combien de copies faut-il garder sur le serveur ?', a: 'Cinq nuits suffisent. Au-delà, on a la copie de la semaine, ailleurs. Mais on ne l\'a jamais écrit.', f: 'Cinq nuits suffisent, jamais écrit nulle part' }] },
  brief: `<p>Lundi 13 mars, 10 h. Vendredi, tu as rétabli la vente. Karim regarde l'historique : « C'est la <b>quatrième fois</b> depuis décembre. Je ne veux pas d'une cinquième. »</p>
  <ol class="must"><li>Regarde <b>Exploitation &gt; Statistiques</b>, puis crée un <b>problème</b>.</li><li>Lie-lui les tickets qui ont la <b>même cause</b>. Un titre identique ne suffit pas : lis les solutions.</li><li>Onglet <b>Chronologie</b> : garde ce qui explique la matinée du 10 mars, et rien d'autre.</li><li>Onglet <b>Cinq pourquoi</b> : remonte jusqu'à la cause racine.</li><li>Onglet <b>Analyse</b> : écris la cause, le contournement, et déclare l'<b>erreur connue</b>.</li><li>Crée le <b>changement</b> qui retirera la cause, et obtiens l'accord de Karim.</li><li>Dans <b>Supervision</b>, règle un seuil d'alerte entre 70 et 85 %.</li></ol>`,
  objectives: [
    { t: 'Un problème réunit les quatre tickets de même cause, et seulement eux', c: L => L.T.pb.some(p => p.tk.length === 4 && [3127, 3214, 3301, 3428].every(x => p.tk.includes(x))) },
    { t: 'La chronologie du 10 mars est complète et sans bruit', c: L => L.T.pb.some(p => p.chrono.length === EVOK.length && EVOK.every(x => p.chrono.includes(x))) },
    { t: 'Les cinq pourquoi mènent à la cause racine', c: L => L.T.pb.some(p => BON5.every((x, i) => p.pq[i] === x)) },
    { t: 'La cause et le contournement sont écrits, l\'erreur est connue', c: L => L.T.pb.some(p => p.connue && p.contourn.trim().length >= 20 && /(copie|sauvegarde|script|retention|rotation)/.test(M.norm(p.causes))) },
    { t: 'Un changement lié au problème contient ses plans et sa vérification', c: L => L.T.pb.some(p => p.ch.some(i => M.dossier(M.c(L, i)).every(x => x[1]))) },
    { t: 'Karim a approuvé le changement', c: L => L.T.pb.some(p => p.ch.some(i => { const c = M.c(L, i); return c.valid && c.valid.st === 'Acceptée'; })) },
    { t: 'Le disque de la base est surveillé, avec un seuil entre 70 et 85 %', c: L => L.seuil >= 70 && L.seuil <= 85 },
  ],
  hints: ['<b>Assistance &gt; Problèmes</b>, <b>Créer un problème</b>. Un bon titre décrit ce qui se répète : « La billetterie s\'arrête, base de données à l\'arrêt sur srv-bdd01 ».', 'Dans l\'onglet <b>Tickets</b>, la colonne « Cause écrite dans la solution » départage. Quatre lignes parlent du disque plein : 3127, 3214, 3301 et 3428. Le 3420 a le même titre que le 3127, mais une autre cause.', 'Chronologie : de la sauvegarde de 2 h 30 jusqu\'à la reprise de 9 h 41. Le robot, l\'écran de Thomas, le port de PC-COMM02 et le redémarrage sans histoire de srv-web01 n\'expliquent rien. Pour les pourquoi, choisis à chaque étage ce qu\'un journal ou un document prouve.', 'Changement : <b>Impacts</b> (aucune coupure, la vente n\'utilise pas ce script), <b>Fenêtre</b> du mardi 14 mars à 6 h, <b>Plan</b> (copier le script, ajouter l\'effacement après cinq nuits, l\'essayer), <b>Retour arrière</b> (remettre la copie du script), <b>Vérification</b> (essais et disque sous 80 %). Puis l\'onglet <b>Approbation</b>.'],
  solutionSteps: ['Statistiques : « Disque de la base plein » revient quatre fois, et coûte à lui seul plus de la moitié du temps d\'arrêt.', 'Créer un problème, onglet Tickets : lier 3127, 3214, 3301 et 3428.', 'Chronologie : retenir les huit événements qui vont de 2 h 30 à 9 h 41.', 'Cinq pourquoi : base injoignable, redémarrage refusé, disque plein, copies accumulées, aucune décision ni alerte.', 'Analyse : causes, contournement, case Erreur connue, Sauvegarder.', 'Onglet Changements, Créer un changement : impacts, fenêtre du 14 mars à 6 h, plan, retour arrière, vérification, puis demander l\'approbation.', 'Supervision : seuil à 80 %.'],
  solve(L) {
    const id = act(L, 'pb.add', { title: 'La billetterie s\'arrête : base de données à l\'arrêt sur srv-bdd01', tk: [3428] }); for (const t of [3127, 3214, 3301]) act(L, 'pb.tk', { id, tk: t }); for (const e of EVOK) act(L, 'pb.ev', { id, ev: e }); act(L, 'pb.pq', { id, l: BON5 });
    act(L, 'pb.set', { id, p: { status: 'En cours (Attribué)', cat: 'Serveur > Espace disque', urg: 4, imp: 5, impacts: 'Quatre arrêts de la vente depuis décembre, 4 h 36 en tout.', symptomes: 'Page « momentanément indisponible », code 503, mariadb refuse de démarrer.', causes: 'Le script de sauvegarde n\'efface aucune copie : le disque se remplit en une semaine. Personne n\'a fixé la durée de conservation, et aucune alerte ne prévient.', contourn: 'Effacer les plus vieilles copies en gardant les deux dernières complètes, puis relancer mariadb.', connue: true } });
    const c = act(L, 'ch.add', { title: 'Limiter à cinq nuits les sauvegardes gardées sur srv-bdd01', pb: id }); act(L, 'ch.set', { id: c, p: { fen: 'nuit', impacts: 'Aucune coupure prévue : la vente n\'utilise pas ce script. Risque : perdre des copies si l\'effacement est mal écrit.', plan: '1. Copier le script. 2. Ajouter l\'effacement des copies de plus de cinq nuits, seulement si la sauvegarde a réussi. 3. Lancer le script une fois. 4. Mettre la fiche à jour.', retour: 'Si le script échoue ou efface trop, remettre l\'ancienne copie du script avant 7 h.', verif: 'Copie du jour complète, cinq nuits présentes, disque sous 80 %, page de billetterie en code 200.' } }); act(L, 'ch.valid', { id: c }); act(L, 'seuil', { v: 80 });
  } },
// ======================================================================= 7
{ id: 'btsdepan-7', n: 7, t0: J(14, 6, 5), title: 'Retirer la cause', level: 'Avancé', mins: 35, firstWindow: 't:srv-bdd01',
  routers: { 'srv-bdd01': {}, 'GUICHET-02': {} },
  prep(L, H) { const B = L.H['srv-bdd01']; nuits(L, 8, 14); B.mounts[0].target = 0.86; H.D(B, '/srv/doc', 0o755, 1000, 1000); H.F(B, '/srv/doc/LISEZMOI.md', 'Une fiche par sujet, en Markdown. Date en tête, puis Rétention, Vérifier, Revenir en arrière.\n', 0o644, 1000, 1000); H.F(B, '/var/log/sauvegarde-billetterie.log', [8, 9, 10, 11, 12, 13, 14].map(d => `2028-03-${hors(d, 0).slice(0, 2)} sauvegarde terminée\n`).join('')); },
  tk: { seq: 3432, hist: HIST, tk: [TK6[6]], pb: [{ id: 41, title: 'La billetterie s\'arrête : base de données à l\'arrêt sur srv-bdd01', status: 'En cours (Attribué)', connue: true, tk: [3428], ch: [71], urg: 4, imp: 5, pri: 5, causes: 'Le script de sauvegarde n\'efface aucune copie. Durée de conservation jamais décidée.', contourn: 'Effacer les plus vieilles copies en gardant les deux dernières complètes, relancer mariadb.' }], cal: [[14, 'chg', 'Changement 71 : limiter les sauvegardes à cinq nuits, de 6 h à 7 h']],
    ch: [{ id: 71, title: 'Limiter à cinq nuits les sauvegardes gardées sur srv-bdd01', status: 'Accepté', fen: 'nuit', pb: [41], impacts: 'Aucune coupure prévue.', plan: '1. Copier le script. 2. Ajouter l\'effacement, seulement si la sauvegarde a réussi. 3. Lancer le script. 4. Mettre la fiche à jour.', retour: 'Remettre l\'ancienne copie du script avant 7 h.', verif: 'Copie du jour complète, cinq nuits présentes, disque sous 80 %, page de billetterie en code 200.', valid: { t: J(13, 11, 20), st: 'Acceptée', note: 'Dossier clair. Vas-y à l\'heure prévue, et préviens Antoine la veille.' } }] },
  brief: `<p>Mardi 14 mars, 6 h 05. Ta fenêtre d'intervention est ouverte jusqu'à 7 h. Le changement <b>71</b> est approuvé : ne garder que <b>cinq nuits</b> de sauvegardes.</p>
  <ol class="must"><li>Garde une copie du script <code>/usr/local/sbin/sauvegarde-billetterie.sh</code>, à côté de l'original.</li><li>Modifie-le : après une sauvegarde <b>réussie</b>, il efface les copies de plus de cinq nuits.</li><li>Si la sauvegarde <b>échoue</b>, il n'efface rien.</li><li>Lance-le une fois à la main, et contrôle le résultat.</li><li>Vérifie que la vente marche toujours, depuis <b>GUICHET-02</b>.</li><li>Écris la fiche <code>/srv/doc/sauvegarde-billetterie.md</code> : <b>rétention</b>, comment <b>vérifier</b>, comment <b>revenir en arrière</b>.</li></ol>
  <pre class="cfgx"><span class="cm"># trouve, puis efface, ce qui a plus de quatre jours révolus</span>
find DOSSIER -name 'billetterie-*.sql' -mtime +4          <span class="cm"># d'abord regarder</span>
find DOSSIER -name 'billetterie-*.sql' -mtime +4 <span class="ko">-delete</span>  <span class="cm"># ensuite effacer</span>

if COMMANDE; then
  <span class="cm"># … la commande a réussi</span>
else
  <span class="cm"># … elle a échoué</span>
fi</pre>${pwNote}`,
  objectives: [
    { t: 'L\'ancien script est gardé, à l\'identique', c: L => { const H = L.H['srv-bdd01']; return Object.keys(H.fs).some(p => p !== S.SCR && H.fs[p].t === 'f' && H.fs[p].c === S.SCRIPT); } },
    { t: 'Le nouveau script efface les vieilles copies et garde les récentes', c: L => rotOk(L) },
    { t: 'Si la sauvegarde échoue, il n\'efface rien', c: L => rotOk(L) && echecOk(L) },
    { t: 'Il a tourné une fois : vieilles copies parties, copie du jour complète, disque sous 80 %', c: L => { const l = dumps(L); return l.length >= 4 && l.length <= 6 && entier(L, 'billetterie-2028-03-14.sql') && age(L, 'billetterie-2028-03-14.sql') < 0.12 && A.pct(L, 'srv-bdd01') < 80; } },
    { t: 'cron lance toujours ce script, qui reste exécutable', c: L => { const n = L.H['srv-bdd01'].fs[S.SCR]; return rotOk(L) && !!n && (n.m & 0o100) > 0 && /sauvegarde-billetterie\.sh\s*$/m.test(A.file(L, 'srv-bdd01', '/etc/cron.d/sauvegarde-billetterie') || ''); } },
    { t: 'La vente a été contrôlée depuis GUICHET-02', c: L => vu(L, e => e.from === 'GUICHET-02' && e.code === 200) },
    { t: 'La fiche explique la rétention, la vérification et le retour arrière', c: L => { const t = M.norm(A.file(L, 'srv-bdd01', '/srv/doc/sauvegarde-billetterie.md') || ''); return t.length > 120 && /retention/.test(t) && /(cinq|5) (nuits|jours|copies)/.test(t) && /verif/.test(t) && /(revenir|retour)/.test(t); } },
  ],
  hints: ['Commence par <code>sudo -i</code> : tout ce travail demande les droits d\'administrateur. Puis <code>cp</code> du script vers le même nom, avec <code>.bak</code> à la fin.', 'Lis le script avec <code>cat</code>. La ligne <code>mariadb-dump … &gt; fichier</code> peut devenir la condition d\'un <code>if</code> : <code>if mariadb-dump … &gt; "$DEST/billetterie-$JOUR.sql"; then</code>.', 'La ligne <code>find "$DEST" -name \'billetterie-*.sql\' -mtime +4 -delete</code> se place entre <code>then</code> et <code>else</code>. Essaie-la d\'abord sans <code>-delete</code>, à la main, avec le vrai dossier : elle doit citer les copies des 8 et 9 mars.', 'Relis avec <code>bash -n</code> suivi du chemin du script (aucun message : la syntaxe est bonne), lance-le, puis <code>ls -lh /var/backups/billetterie</code> et <code>df -h /</code>. Pour la fiche : <code>nano /srv/doc/sauvegarde-billetterie.md</code>, avec les trois titres demandés et « cinq nuits ».'],
  solOrder: ['srv-bdd01', 'GUICHET-02'], solution: sol7 },
// ======================================================================= 8
{ id: 'btsdepan-8', n: 8, t0: J(18, 13, 40), title: 'Samedi de match', level: 'Avancé', mins: 45, firstWindow: 'topo',
  routers: { 'GUICHET-02': {}, 'PC-COMPTA01': {}, 'sw-billet': {}, 'sw-coeur': {}, 'rt-siege': {}, 'srv-web01': {} }, imp: { ip: '10.10.30.1', gw: '10.10.30.254' }, ios: { 'sw-coeur': 'interface Gi1/0/23\nswitchport trunk allowed vlan 99' },
  prep(L) { nuits(L, 14, 18); L.H['srv-bdd01'].mounts[0].target = 0.68; L.seuil = 80; },
  after(L, H) { const W = L.H['srv-web01']; H.msg(L, 'sw-coeur', J(17, 18, 22), '%SYS-5-CONFIG_I: Configured from console by sofiane on vty0 (10.10.99.50)'); H.msg(L, 'sw-billet', J(18, 13, 4), '%LINK-3-UPDOWN: Interface GigabitEthernet1/0/9, changed state to up'); H.at(L, J(17, 19, 5), () => { H.sudo(L, W, 'quentin', '/usr/bin/systemctl disable --now billetterie'); H.arret(L, W, 'billetterie'); H.desactive(W, 'billetterie'); }); },
  tk: { seq: 3443, crFor: 'Arrêt du 18 mars : la direction et les guichets attendent un message. Match à 17 h, ouverture des portes à 15 h 30.', tk: [
    { id: 3441, key: 'a', title: 'Plus aucun guichet ne répond', text: 'Depuis 13 h 05, la page tourne sans fin. Hugo venait de remplacer l\'imprimante. Les portes ouvrent à 15 h 30 !\nMaxime', by: 'maxime', open: J(18, 13, 9), urg: 5, imp: 5, cat: 'Logiciel > Billetterie' }, { id: 3442, key: 'b', title: 'La comptabilité est isolée', text: 'Rien ne s\'ouvre depuis ce matin, ni l\'intranet ni le reste. Je prépare la caisse du match.\nClaire', by: 'claire', open: J(18, 9, 40), urg: 4, imp: 3, cat: 'Réseau > Accès à internet' }, { id: 3443, key: 'c', title: 'Une souris qui grince', text: 'Rien de grave.\nThomas', by: 'thomas', open: J(18, 13, 20), urg: 1, imp: 1, cat: 'Matériel > Poste de travail' }],
    cal: [[14, 'chg', 'Changement 71 : cinq nuits de sauvegardes'], [17, 'chg', 'Sofiane : ajouter le VLAN 99 sur le lien vers sw-etage1, 18 h 20'], [17, 'maint', 'Quentin : mise à jour de l\'application de billetterie, 19 h'], [18, 'chg', 'Hugo : nouvelle imprimante des guichets, 13 h']],
    ap: [{ p: 'hugo', q: 'Quel réglage as-tu mis sur la nouvelle imprimante ?', a: 'Adresse à la main, comme sur l\'étiquette : 10.10.30.1. Ou .9 ? L\'étiquette était abîmée. Je suis à la porte 4, je reviens avant 15 h.', f: 'Imprimante réglée à la main, peut-être en 10.10.30.1' }, { p: 'sofiane', q: 'Tu as touché au lien vers les bureaux hier soir ?', a: 'J\'ai ajouté le VLAN 99, pour administrer sw-etage1. Une seule ligne.', f: 'VLAN 99 « ajouté » sur le lien vers sw-etage1' }, { p: 'quentin', q: 'La mise à jour de l\'application s\'est bien passée ?', a: 'Oui ! Je l\'ai arrêtée, mise à jour… et je crois bien que ma fille m\'a appelé à ce moment-là.', f: 'Application arrêtée vendredi à 19 h' }] },
  brief: `<p>Samedi 18 mars, 13 h 40. Match à 17 h, portes à 15 h 30. Tu es seul de permanence. Trois tickets, <b>plusieurs causes</b> : quand tu en répares une, une autre peut apparaître derrière.</p>
  <ol class="must"><li>Rends la <b>vente</b> aux guichets, d'abord. Compare l'adresse physique de leur passerelle à celle du vrai routeur : <code>6c8b.d3f0.a201</code>.</li><li>Rends le réseau à la <b>comptabilité</b>.</li><li>Chaque réparation doit tenir après un redémarrage.</li><li>Dans <b>Outils &gt; Recette</b>, prouve-le : les deux guichets, l'intranet des bureaux, la base fermée aux guichets, les services au démarrage, les réglages enregistrés.</li><li>Écris à la <b>direction</b> et aux <b>guichets</b>.</li></ol>
  <p>L'imprimante n'a pas de terminal, et Hugo ne revient qu'à 15 h. Isoler son port est une réponse acceptable : le billet sur téléphone reste possible.</p>${pwNote}`,
  objectives: [
    { t: 'L\'appareil qui se fait passer pour la passerelle est démasqué', c: L => A.seen(L, 'arp', e => e.h === 'GUICHET-02') || A.show(L, 'sw-billet', 'mac') || A.show(L, 'rt-siege', 'arp') },
    { t: 'Les deux guichets vendent', c: L => vend(L, 'GUICHET-02') && vend(L, 'GUICHET-03') },
    { t: 'La comptabilité a retrouvé son réseau et l\'intranet', c: L => lan(L, 'PC-COMPTA01', 10) && A.code(L, 'PC-COMPTA01', INT) === 200 },
    { t: 'L\'application de billetterie repartira seule après un redémarrage', c: L => A.active(L, 'srv-web01', 'billetterie') && A.enabled(L, 'srv-web01', 'billetterie') },
    { t: 'Les réglages des équipements réparés sont enregistrés', c: L => vend(L, 'GUICHET-02') && lan(L, 'PC-COMPTA01', 10) && ['sw-billet', 'sw-coeur'].every(n => A.saved(L, n)) },
    { t: 'La recette est exécutée et conforme : service, voisins, interdits, tenue dans le temps', c: L => M.recetteOk(L, ['g2', 'g3', 'bur', 'xbdd', 'demar', 'conf']) },
    { t: 'La direction et les guichets ont reçu chacun leur message', c: L => vend(L, 'GUICHET-02') && ['direction', 'usagers'].every(d => L.T.cr.some(r => r.to === d && r.sent && M.bon(d, r.text))) },
  ],
  hints: ['Sur GUICHET-02, l\'adresse est bonne et la passerelle répond au ping. Pourtant, rien ne passe après. <code>arp -a</code> montre l\'adresse physique qui répond à la place de <code>10.10.30.1</code> : est-ce celle du routeur ?', 'Sur sw-billet, <code>show mac address-table address 001b.a96a.0c08</code> donne le port de l\'intrus. Éteins ce port, enregistre, puis reteste : le code de la page a changé. 502 : va voir srv-web01.', 'srv-web01 : <code>systemctl status billetterie</code> dit <code>inactive</code> et <code>disabled</code>. <code>sudo systemctl enable --now billetterie</code> démarre et active. Pour les bureaux, <code>show interfaces trunk</code> sur sw-coeur : quels VLAN passent vers sw-etage1 ?', 'sw-coeur : <code>interface Gi1/0/23</code>, <code>switchport trunk allowed vlan add 10,20,30</code> (sans <code>add</code>, on remplace toute la liste : c\'est l\'erreur d\'hier). Enregistre, puis <code>ipconfig /renew</code> sur PC-COMPTA01. Dans la recette, un seul attendu est un refus : la base vue d\'un guichet.'],
  solOrder: ORD8, solution: sol8,
  solutionSteps: ['GUICHET-02 : <code>arp -a</code>. La passerelle répond avec l\'adresse physique de l\'imprimante, <code>00-1b-a9-6a-0c-08</code>.', 'sw-billet : trouver son port avec <code>show mac address-table</code>, éteindre Gi1/0/9, enregistrer.', 'srv-web01 : la page passe en 502. <code>sudo systemctl enable --now billetterie</code>.', 'sw-coeur : le trunk Gi1/0/23 ne laisse passer que le VLAN 99. <code>switchport trunk allowed vlan add 10,20,30</code>, enregistrer. <code>ipconfig /renew</code> sur PC-COMPTA01.', 'Recette : six essais, dont un refus attendu (la base vue d\'un guichet), puis « Lancer toute la recette ».', 'Comptes rendus : direction (effet, heures, suite) et utilisateurs (quoi faire, à quelle heure).'],
  solve(L) { joue(L, sol8, ORD8); for (const k of ['g2', 'g3', 'bur', 'xbdd', 'demar', 'conf']) act(L, 'rec.add', { k, att: M.essai(k).att }); act(L, 'rec.run', {}); act(L, 'cr.env', { to: 'direction', text: DIR8 }); act(L, 'cr.env', { to: 'usagers', text: USA8 }); } },
];
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Trouver les failles d'une architecture (certification CISSP) — les 8 missions (window.LABS), toutes dans la console.
   X.SOL[n](L) applique une solution par les mêmes opérations que l'écran. Chaque objectif relit l'état : trajet qui tient ligne par
   ligne, constats complets, plan rejoué, décisions citées. Plusieurs solutions valables sont acceptées ; une saisie incomplète échoue.
   Formes : audit, enquête, plan à équiper, classement argumenté, enquête, décision sous contrainte, cellule de crise, dossier complet. */
(function (G) {
'use strict';
const X = G.ARV, { A, Q, OT: O, CLD: C, IOT: D, CR: N, SCH } = X, act = X.act, keys = Object.keys;
const read = L => X.docsOf(L.n).forEach(d => act(L, 'read', { id: d.id }));
const walk = (L, from, steps) => { act(L, 'p.from', { w: 'm', id: from }); act(L, 'p.clear', { w: 'm' }); steps.forEach(([to, l]) => act(L, 'p.go', { w: 'm', to, l })); act(L, 'p.run', { w: 'm' }); };
const con = (L, id) => { const f = X.FIX['m' + L.n][id]; act(L, 'con.add', { id }); act(L, 'con', { id, k: 'w', v: f.w }); act(L, 'con', { id, k: 'o', v: f.o }); act(L, 'con', { id, k: 'f', v: X.good('m' + L.n, id)[0] }); };
const plan = (L, list) => { list.forEach(k => act(L, 'c.on', { w: 'm', k })); act(L, 'c.run', { w: 'm' }); };

// ===================================================================== solutions
X.SOL = {
  1: L => { read(L); walk(L, 'net', [['web', 'c1'], ['app', 'd2'], ['sauve', 'f1']]); X.faults('m1').forEach(id => con(L, id)); X.EVENTS.forEach(e => act(L, 'rep', { id: e[0] })); },
  2: L => {
    read(L); act(L, 'ask', { s: 0, t: '', a: '' }); act(L, 'ask', { s: 0, t: 1, a: '' }); [0, 1].forEach(i => act(L, 'st.pick', { i })); act(L, 'sub'); Q.PAIR.forEach(i => act(L, 'st.line', { i }));
    [['who', 'cab'], ['how', 'infer'], ['amt', '5400'], ['act', 'regle'], ['ph', 'a2']].forEach(([k, v]) => act(L, 'st.con', { k, v })); act(L, 'chk'); act(L, 'st.rule', { k: 'ax', v: 2 }); act(L, 'st.rule', { k: 'r', v: 100 }); act(L, 'st.hunt');
  },
  3: L => {
    read(L); Object.entries({ pcb: 'B', hist: 'D', reb: 'D', maj: 'D', ihm: 'C', pl: 'C', pv: 'C', des: 'S', det: 'S' }).forEach(([id, z]) => act(L, 'ot.z', { id, z })); Object.entries({ BD: 'flux', DC: 'flux', BC: 'non', CS: 'up' }).forEach(([k, v]) => act(L, 'ot.cd', { k, v }));
    act(L, 'ot.px', { v: 'D' }); act(L, 'ot.guard'); act(L, 'ot.set', { k: 'scan', v: 'pas' }); act(L, 'ot.set', { k: 'patch', v: 'arr' }); [['scan', 'm1'], ['patch', 'm3'], ['des', 'p2']].forEach(([k, v]) => act(L, 'ot.ph', { k, v })); act(L, 'ot.run'); act(L, 'chk');
  },
  4: L => { read(L); keys(C.SRV).forEach(s => { act(L, 'cl.b', { s, v: C.SRV[s][2] }); act(L, 'cl.bp', { s, v: C.SRV[s][3][0] }); }); keys(C.F).forEach(id => { const f = C.F[id]; act(L, 'cl.f', { id, k: 'lay', v: f[2] }); act(L, 'cl.f', { id, k: 'ph', v: f[3][0] }); act(L, 'cl.f', { id, k: 'act', v: f[4] }); }); act(L, 'cl.run'); },
  5: L => { read(L); walk(L, 'net', [['gw', 'g2'], ['img', 'i1'], ['node', 'h1'], ['cpt', 'h2'], ['bdd', 'b1']]); act(L, 'iq.root', { v: 'i3' }); act(L, 'iq.rw', { v: 'isol' }); act(L, 'iq.apart', { v: 'g1' }); act(L, 'iq.apw', { v: 'autz' }); ['gel', 'rev', 'reb'].forEach(v => act(L, 'iq.do', { v })); act(L, 'chk'); plan(L, ['priv', 'bac', 'sep']); },
  6: L => {
    read(L); [['tour', 'isol', 't2'], ['cam', 'corr', 'c2'], ['fri', 'lais', 'f1'], ['gil', 'ret', 'g2'], ['itp', 'ret', 'i3'], ['ecr', 'isol', 'e2'], ['box', 'corr', 'b3'], ['arr', 'isol', 'a1'], ['tpe', 'lais', 'p2']].forEach(([id, v, l]) => { act(L, 'io.act', { id, v }); act(L, 'io.set', { id, k: 'l', v: l }); });
    keys(D.DEV).filter(k => D.signs(L, k)).forEach(id => { act(L, 'io.set', { id, k: 'who', v: D.DEV[id][4] }); act(L, 'io.set', { id, k: 'comp', v: 'cont' }); act(L, 'io.set', { id, k: 'rev', v: 'sept' }); }); act(L, 'io.run');
  },
  7: L => { read(L); act(L, 'cr.new'); ['fact', 'cap', 'ka', 'th', 'jour', 'exp', 'pau', 'sep', 'lev', 'idem', 'rem', 'an', 'cl'].forEach(k => act(L, 'cr.do', { k })); act(L, 'cr.end'); [['cause', 'boucle'], ['cl', 'j3'], ['pay', 'rejeu'], ['pl', 'j5'], ['mes', 'trio']].forEach(([k, v]) => act(L, 'cr.rep', { k, v })); act(L, 'chk'); },
  8: L => {
    read(L); walk(L, 'net', [['appm', 'm1'], ['api', 'a1'], ['bdd', 'a1']]); walk(L, 'net', [['iot', 'i1'], ['ot', 'o1'], ['auto', 'u1']]); walk(L, 'four', [['ot', 'l1'], ['auto', 'u2']]); X.faults('m8').forEach(id => con(L, id)); plan(L, ['prop', 'iotf', 'sign', 'cache', 'role', 'ecb']);
    [['l', 'h1'], ['who', 'hip'], ['comp', 'vide'], ['rev', 'oct']].forEach(([k, v]) => act(L, 'acc', { k, v })); [['q1', 'non', 'o1'], ['q2', 'part', 'c1'], ['q3', 'part', 'h1']].forEach(([id, v, l]) => { act(L, 'decl', { id, k: 'v', v }); act(L, 'decl', { id, k: 'l', v: l }); }); act(L, 'con.run'); act(L, 'chk');
  },
};

// ===================================================================== vérifications partagées
const traced = (L, from, goals) => goals.some(g => { const st = L.tr[from + '>' + g]; return !!st && A.walk(SCH['m' + L.n], { from, steps: st, on: [] }, []).done; });
const done = (L, ids) => ids.every(X.fixed(L));
const clean = (L, min) => !X.badCon(L).length && keys(L.con).filter(k => L.con[k].w && L.con[k].o && L.con[k].f).length >= min;
const played = L => L.ar.on.length > 0 && L.ar.play === L.ar.on.slice().sort().join();
const otr = L => L.ot.ran && L.ot.ran === O.sig(L.ot) ? O.eval(L.ot) : { ready: false, atk: [], need: [] };
const evOk = (L, k, ok = ['ok']) => { const o = D.out(L, k); return ok.includes(o[0]) && o[2] && (!D.signs(L, k) || D.signOk(L, k)); };
const sent = L => L.chk === X.chkSig(L); // conclusion soumise dans sa version finale
const mk = (n, o) => ({ id: 'cisarchi-' + n, n, routers: {}, consoles: ['arv'], firstWindow: 'c:arv', ...o,
  // la solution repart de l'état initial de la mission : elle s'applique même par-dessus un travail commencé
  solve: L => { const ui = L.ui; keys(L).forEach(k => delete L[k]); Object.assign(L, X.createLab({ n }), { ui }); X.SOL[n](L); } });

G.LABS = [
mk(1, { title: 'Un inconnu, quatre serveurs', level: 'Fondation', mins: 30,
  brief: '<p>Mercredi 14 avril 2027. Karim veut une <b>revue</b> de la boutique : un client, des serveurs, une base. Sept composants, dix-sept lignes relevées par Quentin.</p><ul><li>Dans « Schéma », fais avancer un <b>inconnu venu d\'Internet</b> jusqu\'aux données des clients. Chaque passage doit citer la ligne qui le rend possible.</li><li>Dans « Constats », ouvre un constat sur chaque ligne qui prouve un défaut : ce qui casse, qui en répond, et la correction qui supprime la cause.</li><li>Laisse les lignes saines tranquilles.</li><li>Rejoue les quatre incidents.</li></ul><p>Un trait sur le schéma dit que deux machines se parlent. Il ne dit pas qu\'un intrus passe.</p>',
  objectives: [
    { t: 'Un trajet complet mène d\'Internet aux données des clients, chaque passage étant prouvé par sa ligne', c: L => traced(L, 'net', ['sauve', 'bdd']) },
    { t: 'Client : chaque défaut a sa faiblesse, son responsable et une correction qui supprime la cause', c: L => done(L, ['a1', 'b1']) },
    { t: 'Serveurs : même exigence', c: L => done(L, ['c1', 'd1', 'd2']) },
    { t: 'Données et copies : même exigence', c: L => done(L, ['e1', 'e2', 'f1']) },
    { t: 'Au moins six constats complets, et aucun sur une ligne saine', c: L => clean(L, 6) },
    { t: 'Les quatre incidents, rejoués avec les corrections finales, se terminent bien', c: L => X.EVENTS.every(e => L.rep[e[0]] && L.rep[e[0]][0] === 'ok' && L.rep[e[0]][1] === X.conSig(L)) },
  ],
  hints: [
    'Pour chaque ligne, demande : « Qui a écrit cette valeur, et qui la croit ? »',
    'L\'inconnu ne parle qu\'au site. Il lui faut donc un service du site qui aille chercher quelque chose à sa place.',
    'Une correction qui cache, renomme, raccourcit ou journalise laisse la cause en place. Et le responsable se trouve dans la note de Quentin, pas dans l\'habitude.',
    'Trajet : srv-bout-web (aperçu d\'image), srv-bout-app (page /admin), srv-sauve (copie en clair). Défauts : prix_total, caisse.ini, aperçu, stock, /admin, recherche à la caisse, écoute de la base, copie de nuit. Caisse : Ondalis. Écoute et copie : Quentin. Le reste : Thaïs.' ],
  solutionSteps: ['« Schéma », départ « Un inconnu » : vers srv-bout-web avec la ligne de l\'aperçu, vers srv-bout-app avec la ligne /admin, vers srv-sauve avec la ligne de la copie de nuit, puis « Essayer ce trajet »', '« Constats », client : prix_total (confiance donnée au client, Thaïs, prix recalculé par le serveur) ; caisse.ini (secret exposé, Ondalis, un compte par vendeur)', 'Serveurs, tous à Thaïs : aperçu (requête détournée, images déjà déposées et sorties bloquées) ; stock (vérifié puis changé, une seule transaction) ; /admin (autorisation absente, connexion et rôle)', 'Données : recherche (injection, Thaïs, requêtes préparées) ; écoute (exposition inutile, Quentin, serveur d\'application seulement) ; copie (copie oubliée, Quentin, chiffrée et réservée)', '« Incidents rejoués » : « Tout rejouer »', 'Pourquoi : le serveur web n\'est pas en panne, il obéit. C\'est la confiance entre machines voisines qui transforme une petite fonction en porte d\'entrée'] }),

mk(2, { title: 'Deux moyennes et un secret', level: 'Fondation', mins: 25,
  brief: '<p>Mardi 20 avril. Le montant exact d\'une prime est affiché au vestiaire. Le portail « Repères » ne donne que des <b>moyennes</b>, et refuse les groupes de moins de trois personnes. Donc ce n\'est pas lui…</p><ul><li>Dans « Portail », retrouve toi-même le montant, avec deux questions permises et une soustraction.</li><li>Dans « Journal du portail », coche les <b>deux</b> lignes qui ont suffi à quelqu\'un.</li><li>Conclus : le compte, la méthode, le montant, la phrase qui met Nadia hors de cause, et la première décision.</li><li>Dans « Règles », ferme toutes les déductions sans casser les trois besoins.</li></ul><p>La console cherche vraiment toutes les déductions possibles. Tu ne pourras pas la convaincre avec une bonne intention.</p>',
  objectives: [
    { t: 'Tu as démontré la déduction : deux réponses permises, une seule personne de différence, la bonne', c: L => !!L.st.proof && (s => s.ok && s.who === Q.TARGET)(Q.sub(Q.OLD, L.st.proof[0], L.st.proof[1])) },
    { t: 'Journal : exactement les deux réponses, obtenues par le même compte, qui révèlent le montant', c: L => L.st.li.slice().sort((a, b) => a - b).join() === Q.PAIR.join() },
    { t: 'Conclusion : le compte, la méthode et le montant exact', c: L => sent(L) && L.st.c.who === 'cab' && L.st.c.how === 'infer' && L.st.c.amt === Q.ROWS[Q.TARGET][3] },
    { t: 'Nadia est mise hors de cause par une phrase, et la première décision arrête la fuite sans perdre les preuves', c: L => sent(L) && L.st.c.ph === 'a2' && L.st.c.act === 'regle' },
    { t: 'Après ta démonstration, recherche à jour : aucune personne ne peut plus être isolée, et Claire garde ses quatre moyennes', c: L => !!L.st.proof && L.st.hunt === Q.sig(L.st.R) && !Q.leaks(L.st.R).length && Q.need(L.st.R)[0].ok },
    { t: 'Sous ces mêmes règles, Amandine aussi obtient tout ce qu\'elle demande, à 2 % près', c: L => L.st.hunt === Q.sig(L.st.R) && !Q.leaks(L.st.R).length && Q.need(L.st.R).every(n => n.ok) },
  ],
  hints: [
    'Le portail refuse de te parler d\'une personne seule. Parle-lui de deux groupes qui ne diffèrent que par elle.',
    'Effectif × moyenne donne un total. Un total moins un autre donne ce qui les sépare. Dans le journal, cherche deux totaux demandés par le même compte, à trois minutes d\'écart.',
    'Monter le seuil ne suffit pas : les deux groupes sont grands. Interdire les croisements casse le besoin d\'Amandine. Il reste à rendre la soustraction imprécise.',
    'Questions : « Boutique », puis « Boutique, Employé ». Journal : 14/04, 17:03 (Boutique) et 17:06. Montant : 5 400 €. Règles : arrondi à 100 €, et deux critères au plus (ou un seuil de 4, ou les rapports préparés).' ],
  solutionSteps: ['« Portail » : demande « Boutique », puis « Boutique, Employé » ; coche les deux réponses, « Soustraire » : 6 × 2 550 − 5 × 1 980 = 5 400 €', '« Journal du portail » : coche 14/04 17:03 Boutique et 14/04 17:06 Boutique, Employé', '« Conclusion » : cabinet.remu, déduction, 5 400, « La table de la paie n\'a été ouverte par personne… », suspendre les requêtes libres et prévenir Amandine et Nora', '« Règles » : deux critères au plus, arrondi à 100 €, puis « Chercher les déductions »', 'Pourquoi : chaque réponse était permise. Le contrôle regardait les questions une par une, l\'intrus les a prises deux par deux'] }),

mk(3, { title: 'Ce que le stade ne doit jamais perdre', level: 'Intermédiaire', mins: 30,
  brief: '<p>Lundi 3 mai. Au stade, l\'écran d\'Anselme, les projecteurs, le PC du bureau et le désenfumage vivent sur le <b>même réseau</b>. Le stade est fermé jusqu\'au 20.</p><ul><li>Dans « Zones », range neuf équipements en quatre zones.</li><li>Dans « Passages », décide ce qui circule de l\'une à l\'autre, et où arrive le prestataire.</li><li>Dans « Règles de conduite », choisis comment chercher les failles et poser les correctifs, avec la phrase qui l\'impose.</li><li>Rejoue six mauvaises journées et six besoins. Tu as <b>14 jours</b> de travail.</li></ul><p>Ici, la première question n\'est pas « qui peut lire ? ». C\'est « qui peut être blessé ? ».</p>',
  objectives: [
    { t: 'Les quatre intrusions, rejouées sur le plan final, s\'arrêtent, sans dépasser 14 jours', c: L => { const e = otr(L); return e.ready && e.atk.slice(0, 4).every(a => a[1]) && O.effort(L.ot) <= O.CAP; } },
    { t: 'Les six besoins du stade sont servis par ce même plan', c: L => { const e = otr(L); return e.ready && e.need.every(a => a[1]); } },
    { t: 'Le désenfumage vit à part, et la phrase qui l\'exige est citée', c: L => sent(L) && L.ot.z.des === 'S' && L.ot.z.det === 'S' && ['non', 'up'].includes(L.ot.cd.CS) && L.ot.ph.des === 'p2' },
    { t: 'La recherche de failles ne peut pas arrêter un automate, et la phrase qui l\'exige est citée', c: L => sent(L) && L.ot.scan === 'pas' && L.ot.ph.scan === 'm1' },
    { t: 'Les correctifs sont posés sans surprendre un match, et la phrase qui le permet est citée', c: L => sent(L) && L.ot.patch === 'arr' && L.ot.ph.patch === 'm3' },
    { t: 'Le plan final est complet : six journées et six besoins, tous au vert en même temps', c: L => { const e = otr(L); return e.ready && [...e.atk, ...e.need].every(a => a[1]) && O.effort(L.ot) <= O.CAP; } },
  ],
  hints: [
    'Commence par le désenfumage et ses détecteurs. Rien de ce qui arrive ailleurs ne doit pouvoir les arrêter.',
    'La zone tampon sert à ce que les bureaux et la conduite ne se touchent jamais. Trois équipements y ont leur place : ce qu\'on lit, ce qu\'on apporte, et celui par qui on entre.',
    'Un échange nommé vers un automate reste dangereux : l\'automate ne demande pas de mot de passe. Et pour voir des trappes, il suffit que les mesures sortent.',
    'Bureaux : le PC. Tampon : historique, rebond, dépôt. Conduite : écran et deux automates. Sécurité : désenfumage et détecteurs. Passages : échanges nommés, échanges nommés, rien en direct, mesures qui sortent. Luxarène : zone tampon, avec accord. Écoute passive ; essai puis arrêt prévu. Phrases : balayage de février, automate de réserve, commission.' ],
  solutionSteps: ['« Zones » : PC du bureau dans les bureaux ; historique, poste de rebond et dépôt dans la zone tampon ; écran d\'Anselme, projecteurs et chauffage dans la conduite ; désenfumage et détecteurs dans la sécurité des personnes', '« Passages » : bureaux et tampon, « Quelques échanges nommés » ; tampon et conduite, idem ; bureaux et conduite, « Rien ne passe » ; conduite et sécurité, « Les mesures sortent » ; prestataire dans la zone tampon, avec accord et second facteur', '« Règles de conduite » : écoute passive (balayage de février) ; essai sur l\'automate de réserve (stade vide le mardi) ; désenfumage à part (phrase de la commission)', '« Journées rejouées » : « Rejouer sur ce plan »', 'Pourquoi : on ne peut pas ajouter un mot de passe à un automate de 2014. On peut choisir qui se trouve dans la même pièce que lui'] }),

mk(4, { title: '« C\'est l\'autre »', level: 'Intermédiaire', mins: 25,
  brief: '<p>Lundi 10 mai. Quatre services loués, huit défauts, et deux semaines de courriels qui disent tous la même chose : « C\'est l\'autre. »</p><ul><li>Dans « Frontières », pose pour chaque service la limite entre le fournisseur et Aurora, avec la <b>phrase du contrat</b>.</li><li>Dans « Défauts », range chacun à sa <b>couche</b>, cite la phrase qui désigne le responsable, et choisis le premier geste.</li><li>Envoie. Le courrier du lendemain te dira qui a raison.</li></ul><p>Le sigle du service donne une habitude. Le contrat donne la réponse.</p>',
  objectives: [
    { t: 'Tribune et la base managée : la frontière est au bon endroit, avec la phrase qui la fixe', c: L => C.bOk(L, 'trib') && C.bOk(L, 'sql') },
    { t: 'vm-rapports et billets-pdf : même exigence, option comprise', c: L => C.bOk(L, 'vm') && C.bOk(L, 'fn') },
    { t: 'Tribune : les trois défauts ont leur couche, leur phrase et un geste qui aboutit', c: L => ['k1', 'k2', 'k3'].every(k => C.fOk(L, k)) },
    { t: 'Base managée : même exigence', c: L => ['k4', 'k5'].every(k => C.fOk(L, k)) },
    { t: 'vm-rapports et billets-pdf : même exigence', c: L => ['k6', 'k7', 'k8'].every(k => C.fOk(L, k)) },
    { t: 'Le courrier du lendemain, sur la version finale, ne contient plus aucun « ce n\'est pas nous »', c: L => L.cl.ran === C.sig(L) && keys(C.F).every(k => C.fOk(L, k)) && keys(C.SRV).every(s => C.bOk(L, s)) },
  ],
  hints: [
    'Lis d\'abord les deux contrats. Pour chaque phrase, demande-toi : de quelle couche parle-t-elle, et qui fait le verbe ?',
    'Un réglage, un compte ou une donnée est chez nous partout. Un noyau ou un moteur dépend du service, et parfois d\'une option.',
    'Quand c\'est le fournisseur, « ouvrir un ticket » ne suffit pas : il faut exiger une date et une preuve, et réduire le risque en attendant.',
    'Frontières : Tribune à « Réglages et comptes », base à « Code et dépendances », vm-rapports à « Moteur d\'exécution » grâce à l\'option, billets-pdf à « Code et dépendances ». Au fournisseur : recherche de Tribune, moteur de la base, noyau Linux. Tout le reste est chez nous.' ],
  solutionSteps: ['« Frontières » : Tribune, à partir de « Réglages et comptes » (« Le client crée, modifie et supprime les comptes… ») ; base managée, à partir de « Code et dépendances » (« … définit le schéma ») ; vm-rapports, à partir de « Moteur d\'exécution » (option « système tenu à jour ») ; billets-pdf, à partir de « Code et dépendances » (« … le code et ses bibliothèques »)', '« Défauts », Tribune : compte de la vendeuse (réglages, comptes des utilisateurs, chez nous) ; dossier d\'un autre club (code, « cloisonne les données », exiger) ; pas de copie (données, « incombe au client », chez nous)', 'Base : ouverte au monde (réglages, « accès public », chez nous) ; moteur en retard (moteur, « sous 30 jours », exiger)', 'vm-rapports : noyau (système, option, exiger) ; Java (moteur, « ne couvre ni », chez nous). billets-pdf : bibliothèque (code, « ses bibliothèques », chez nous)', '« Courrier du lendemain » : « Envoyer les huit dossiers »', 'Pourquoi : l\'option de vm-rapports déplace la frontière d\'une couche, pas de deux. Java reste à nous'] }),

mk(5, { title: 'Un dessin de trop', level: 'Intermédiaire', mins: 30,
  brief: '<p>Jeudi 20 mai, 7 h 30. Cette nuit, <b>1 204 dossiers</b> sont sortis avec un jeton parfaitement valable. Quentin accuse l\'API. Thaïs accuse l\'hyperviseur.</p><ul><li>Dans « Schéma », refais le chemin de l\'intrus, une ligne de journal par passage.</li><li>Dans « Conclusion », montre la ligne de <b>réglage</b> qui a transformé un petit incident en fuite, et le défaut réel mais <b>sans rapport</b>.</li><li>Mets les premiers gestes dans l\'ordre.</li><li>Dans « Plan », ferme le chemin à <b>deux endroits</b> au moins : si un contrôle cède, l\'autre tient. Dix jours, 1 000 €.</li></ul><p>Tous les défauts ne sont pas des coupables.</p>',
  objectives: [
    { t: 'Le chemin complet, de l\'adresse inconnue à la base, chaque passage prouvé par sa ligne', c: L => traced(L, 'net', ['bdd']) },
    { t: 'Le réglage qui a ouvert l\'hôte est cité, avec sa faiblesse', c: L => sent(L) && L.iq.root === 'i3' && ['isol', 'priv'].includes(L.iq.rw) },
    { t: 'Le défaut réel, mais étranger à cette fuite, est cité à part, avec sa faiblesse', c: L => sent(L) && L.iq.apart === 'g1' && L.iq.apw === 'autz' },
    { t: 'Premiers gestes : la preuve est gardée et le jeton coupé avant toute reconstruction, sans geste de trop', c: L => { const o = L.iq.ord; return sent(L) && o.length === 3 && o[2] === 'reb' && o.includes('gel') && o.includes('rev'); } },
    { t: 'Plan rejoué : le chemin reste fermé même si l\'un des contrôles cède, les deux besoins sont servis, 10 jours et 1 000 € au plus', c: L => { const s = SCH.m5, on = L.ar.on, c = A.cost(s, on); return played(L) && on.length >= 2 && on.every(k => !A.left(s, on.filter(x => x !== k)).length) && !A.broken(s, on).length && !A.useless(s, on).length && c.eur <= 1000 && c.day <= 10; } },
  ],
  hints: [
    'Trie les lignes par heure. L\'intrus avance dans le temps : un passage ne peut pas précéder le précédent.',
    'Entre un conteneur et son hôte, il n\'y a pas de réseau à franchir. Il y a un noyau partagé, et des réglages de démarrage.',
    'La commande lue par le mauvais client date de 01:50, d\'un autre compte et d\'une autre adresse. C\'est un vrai défaut. Est-ce le même homme ?',
    'Chemin : 02:11 (passerelle), 02:12 (vignettes), 02:16 (hôte), 02:19 (secret du voisin), 02:24 (base). Réglage : privileged=true. À part : la commande 88120, autorisation absente. Gestes : isoler et copier, révoquer, reconstruire. Plan : mode privilégié retiré, bac à sable, services sensibles à part.' ],
  solutionSteps: ['« Schéma » : passerelle (02:11, affiche.svg), vignettes (02:12, /bin/sh), node-02 (02:16, nouveau processus), compte (02:19, lecture du secret), base (02:24, 1 204 dossiers), « Essayer ce trajet »', '« Conclusion » : réglage « privileged=true, dossier de l\'hôte monté », isolation insuffisante ; à part : commande 88120, autorisation absente', 'Premiers gestes : isoler node-02 et copier son état ; révoquer le jeton ; reconstruire depuis une image saine', '« Plan » : retirer le mode privilégié, convertir dans un bac à sable, services sensibles sur des hôtes à part ; « Rejouer »', 'Pourquoi : la faille du convertisseur a donné un conteneur. Le mode privilégié a donné l\'hôte. Le voisinage a donné le jeton. Trois décisions différentes, une seule nuit'] }),

mk(6, { title: 'Neuf objets que personne n\'a voulus', level: 'Avancé', mins: 30,
  brief: '<p>Lundi 31 mai. Tourniquets, caméras, gilets, interphone : neuf sortes d\'objets achetés par neuf personnes. <b>5 000 €</b>, <b>13 jours</b>, et la Nuit d\'Aurora le 26 juin.</p><ul><li>Dans « Parc », lis les trois lignes de chaque appareil, puis choisis : corriger, isoler, remplacer, retirer ou laisser.</li><li>Cite la ligne qui <b>justifie</b> la décision.</li><li>Quand il reste un risque ou un service en moins, quelqu\'un <b>signe</b> : son nom, la compensation, la date de revue.</li><li>Rejoue l\'été.</li></ul><p>Tout faire ne tient pas. Laisser un appareil comme il est peut être une bonne décision, à condition de savoir dire pourquoi.</p>',
  objectives: [
    { t: 'Tourniquets, caméras, écrans : le stade peut ouvrir, et chaque décision cite sa ligne', c: L => ['tour', 'cam', 'ecr'].every(k => evOk(L, k)) },
    { t: 'Interphone et arrosage : plus aucune commande ouverte à un inconnu, même exigence', c: L => ['itp', 'arr'].every(k => evOk(L, k)) },
    { t: 'Gilets et boîtier vidéo : les données des personnes sont protégées, ou ne sont plus collectées', c: L => ['gil', 'box'].every(k => evOk(L, k, ['ok', 'wa'])) && !['isol'].includes((L.io.d.box || {}).act) },
    { t: 'Les deux appareils sans danger sont laissés tels quels, pour une raison écrite', c: L => ['fri', 'tpe'].every(k => (L.io.d[k] || {}).act === 'lais' && evOk(L, k)) },
    { t: 'Au moins deux renoncements, tous signés par la bonne personne, compensés et datés', c: L => { const s = keys(D.DEV).filter(k => D.signs(L, k)); return s.length >= 2 && s.every(k => D.signOk(L, k)); } },
    { t: 'L\'été rejoué sur les neuf décisions : aucun désastre, 5 000 € et 13 jours au plus', c: L => { const c = D.cost(L); return L.io.ran === D.sig(L) && keys(D.DEV).every(k => (L.io.d[k] || {}).act && D.out(L, k)[0] !== 'ko') && c.eur <= D.CAP.eur && c.day <= D.CAP.day; } },
  ],
  hints: [
    'Avant le prix, cherche ce que l\'objet peut faire de pire. Une sonde qui mesure un frigo et une page qui ouvre des vannes ne se valent pas.',
    'Compte les jours : si tu répares tout ce qui peut l\'être, tu dépasses treize. Quel service peut manquer un mois sans blesser personne ?',
    'Isoler ne répare pas ce qui se fait à la main : un code sur un clavier, un boîtier qu\'on emporte. Regarde où se trouve l\'attaquant.',
    'Tourniquets et écrans isolés, caméras et boîtier corrigés, arrosage isolé, interphone retiré, gilets retirés un mois, sondes et relais de paiement laissés. Signent : Solène pour les gilets, Mehdi pour l\'interphone, Loïc pour les sondes. Contrôle à la main, 30 septembre.' ],
  solutionSteps: ['« Parc » : tourniquets, isoler (port de maintenance) ; caméras, corriger (correctif du 12 mai) ; écrans, isoler (contenu envoyé par Emma)', 'Boîtier vidéo, corriger (chiffrement possible) ; arrosage, isoler (page ouverte sur Internet) ; interphone, retirer (un gardien toujours présent)', 'Gilets, retirer jusqu\'à la rentrée (données de santé) ; sondes, laisser (aucune commande) ; relais de paiement, laisser (à jour)', 'Signatures : Solène pour les gilets, Mehdi pour l\'interphone, Loïc pour les sondes ; contrôle fait à la main ; 30 septembre 2027', '« Un été plus tard » : « Rejouer l\'été ». Total : 3 800 € et 12 jours', 'Pourquoi : les gilets coûtaient trois jours et ne servent à personne pendant la trêve. Renoncer un mois libère le temps qui protège les tourniquets'] }),

mk(7, { title: 'La fonction qui s\'appelait elle-même', level: 'Avancé', mins: 30,
  brief: '<p>Dimanche 6 juin, 01:40. Alerte de budget : <b>880 €</b> depuis minuit moins dix, et 8 € de plus chaque minute. Tu es d\'astreinte, seul.</p><ul><li>Dans « La nuit », chaque action prend du temps, et le compteur tourne pendant que tu agis.</li><li>Limite les dégâts, garde les preuves, corrige la cause, fais partir les 212 billets en attente, préviens les bonnes personnes.</li><li>Clos la nuit, puis rédige le <b>compte rendu</b> : deux causes, deux lignes de journal, une mesure durable.</li></ul><p>Tu peux reprendre la nuit depuis 01:40 autant de fois que tu veux. Dans la vraie vie, non.</p>',
  objectives: [
    { t: 'Nuit close, journal lu : la facture est restée sous 1 500 €, sans couper la vente en ligne', c: L => L.cr.end && !!L.cr.seen.jour && L.cr.cap !== 'max' && L.cr.fn && !L.cr.all && L.cr.cost <= N.LIM.cost },
    { t: 'La boucle est coupée à la source, la fonction a repris avec un plafond, et les 212 billets sont partis', c: L => L.cr.end && L.cr.sep && L.cr.fn && L.cr.cap === 20 && L.cr.sent === 212 && !L.cr.lost },
    { t: 'Les preuves ont été copiées avant toute modification, et rien n\'a été supprimé', c: L => L.cr.end && L.cr.exp === 'ok' && L.cr.fn && !L.cr.done.some(d => ['supp', 'purge'].includes(d[0])) },
    { t: 'Un paiement ne peut plus être débité deux fois ; pas plus de 40 doublons, listés, et leurs clients prévenus', c: L => L.cr.end && L.cr.idem && L.cr.dup <= N.LIM.dup && N.at(L.cr, 'rem') < Infinity && N.at(L.cr, 'cl') < Infinity },
    { t: 'Karim et Thaïs dans la première heure, Antoine avant 7 h, et personne d\'autre pour rien', c: L => L.cr.end && N.at(L.cr, 'ka') <= N.START + 60 && N.at(L.cr, 'th') <= N.START + 60 && N.at(L.cr, 'an') <= 420 && !L.cr.done.some(d => d[0] === 'tous') },
    { t: 'Compte rendu : les deux causes, chacune avec sa ligne de journal, et la mesure qui tient dans la durée', c: L => sent(L) && L.rp.cause === 'boucle' && L.rp.cl === 'j3' && L.rp.pay === 'rejeu' && L.rp.pl === 'j5' && L.rp.mes === 'trio' },
  ],
  hints: [
    'Huit euros par minute : que peux-tu arrêter en deux minutes, et remettre en route ensuite ?',
    'Relis les règles d\'astreinte : limiter, copier, puis modifier. Supprimer va plus vite, et te laisse sans explication.',
    'Il y a deux histoires cette nuit. La file rend un paiement lent, puis le rejoue. Suspendre arrête les doublons, un numéro unique les rend impossibles.',
    'Un ordre qui tient : facture, plafond à zéro, Karim, Thaïs, journal, copie, paiements suspendus, dossier de sortie, plafond à 20, numéro unique, liste, Antoine, clients, puis clore. Compte rendu : 23:52 pour la boucle, 00:31 pour le paiement.' ],
  solutionSteps: ['« La nuit » : ouvrir la facture, plafonner billets-pdf à zéro, appeler Karim, appeler Thaïs, lire le journal, copier les preuves', 'Suspendre les nouveaux essais de paiement ; écrire les PDF dans un autre dossier ; remettre le plafond à 20', 'Donner un numéro unique à chaque paiement ; dresser la liste des doubles débits ; prévenir Antoine ; écrire aux clients ; « Clore la nuit »', '« Compte rendu » : la fonction écrit là où elle est déclenchée (23:52) ; un message rejoué est débité à nouveau (00:31) ; plafond, budget avec coupure et test de boucle', 'Pourquoi : le plafond à zéro arrête la dépense sans rien détruire. La file garde les demandes, le journal garde l\'histoire'] }),

mk(8, { title: 'La carte entière', level: 'Avancé', mins: 45,
  brief: '<p>Lundi 21 juin. Treize composants, et presque toutes les familles du programme. L\'experte de l\'assureur attend ta réponse. La Nuit d\'Aurora est samedi.</p><ul><li>« Schéma » : trace un trajet d\'Internet aux <b>dossiers</b>, un autre d\'Internet à l\'<b>automate</b>, et un troisième depuis le <b>fournisseur</b>.</li><li>« Constats » : cinq défauts attendent encore leur faiblesse, leur responsable et leur correction.</li><li>« Plan » : 18 jours et 3 000 €. Ferme tous les trajets, et finance aussi les constats qui demandent un contrôle.</li><li>« Risque accepté » : ce qui attendra octobre, avec un nom et une mesure.</li><li>« Déclaration » : trois réponses honnêtes, avec leur preuve.</li></ul><p>Un ordre qui marche : tracer, constater, planifier, accepter, déclarer. La déclaration dépend du plan.</p>',
  objectives: [
    { t: 'Un trajet prouvé mène d\'Internet aux dossiers des supporters', c: L => traced(L, 'net', ['bdd']) },
    { t: 'Deux trajets prouvés mènent à l\'automate : depuis Internet, et depuis le fournisseur', c: L => traced(L, 'net', ['auto']) && traced(L, 'four', ['auto']) },
    { t: 'Les cinq constats sont complets et justes, et aucun ne vise une ligne saine', c: L => done(L, X.faults('m8')) && clean(L, 5) },
    { t: 'Plan rejoué : plus aucun trajet n\'atteint les dossiers ni l\'automate, et la soirée du 26 juin a lieu', c: L => played(L) && !A.left(SCH.m8, L.ar.on).length && !A.broken(SCH.m8, L.ar.on).length },
    { t: 'Le même plan finance le relais, la fonction et le chiffrement, sans dépasser 18 jours ni 3 000 €', c: L => { const c = A.cost(SCH.m8, L.ar.on); return played(L) && ['cache', 'role', 'ecb'].every(k => L.ar.on.includes(k)) && c.day <= X.CAP8.day && c.eur <= X.CAP8.eur; } },
    { t: 'Le risque qui attend octobre est accepté par celui qui le porte, avec une compensation et une date', c: L => sent(L) && L.dc.acc.l === 'h1' && L.dc.acc.who === 'hip' && L.dc.acc.comp === 'vide' && L.dc.acc.rev === 'oct' && !L.ar.on.includes('calc') },
    { t: 'La déclaration à l\'assureur dit vrai, plan compris, et chaque réponse cite sa ligne', c: L => { const t = X.truth8(L); return played(L) && sent(L) && X.DECL.every(([id]) => { const a = L.dc.q[id] || {}; return a.v === t[id][0] && a.l === t[id][1]; }); } },
  ],
  hints: [
    'Pars des buts. Qui peut parler à la base ? Qui peut parler à l\'automate ? Remonte ensuite vers l\'extérieur.',
    'Trois trajets : l\'application et l\'API pour les dossiers ; les capteurs, puis le réseau du stade ; et une mise à jour que personne ne vérifie. Certaines lignes ne sont sur aucun trajet : ce sont tes constats.',
    'Un contrôle peut être bon et ne fermer aucun trajet. Compte d\'abord ce que coûtent le relais, la fonction et le chiffrement, puis regarde ce qui reste pour les trajets.',
    'Trajets : appli (clé), API (propriétaire), base ; capteurs (réglage), supervision (réseau), automate ; Luxarène (sans signature), supervision, automate. Plan : propriétaire, page de réglage, mises à jour signées, cache, rôle, chiffrement : 16 jours. Risque : /travail, Hippolyte, vider après chaque calcul, 29 octobre. Réponses : non si les capteurs ne sont pas séparés ; pas encore ; pas encore.' ],
  solutionSteps: ['« Schéma » : Internet, appli mobile (clé), passerelle d\'API (propriétaire), base ; puis Internet, capteurs, supervision, automate ; puis Luxarène, supervision, automate. « Essayer ce trajet » à chaque fois', '« Constats » : /mon-compte (isolation insuffisante, Thaïs) ; rôle de la fonction (privilège excessif, Thaïs) ; rapport des primes (déduction, Amandine) ; AES-ECB (cryptographie dépassée, Quentin) ; /travail (copie oubliée, Hippolyte)', '« Plan » : propriétaire vérifié, page de réglage fermée, mises à jour signées, cache, rôle, chiffrement (16 jours, 600 €) ; « Rejouer »', '« Risque accepté » : /travail, Hippolyte Daguin, vider après chaque calcul, 29 octobre 2027', '« Déclaration » : séparation du stade, « Non » (réseau « stade ») ; chiffrement, « Pas encore, avec une date » (AES-ECB) ; calcul, « Pas encore, avec une date » (/travail)', 'Pourquoi : fermer la page de réglage coupe le trajet, mais ne sépare rien. Répondre « oui » à l\'assureur serait faux, même si le risque a baissé'] }),
];
})(typeof window !== 'undefined' ? window : globalThis);

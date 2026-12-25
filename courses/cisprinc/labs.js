/* Uptime · Principes et modèles (certification CISSP) — les 8 missions (window.LABS), toutes dans la console.
   X.SOL[n](L) applique une solution par les mêmes opérations que l'écran. Chaque objectif relit l'état : constats et preuves,
   trajets possibles de l'information, effets rejoués sur la version finale. Plusieurs solutions valables sont acceptées.
   Formes : audit, plan à équiper, enquête, classement argumenté, décision sous contrainte, enquête, dossier, mission complète. */
(function (G) {
'use strict';
const X = G.CIPR, M = X.M, act = X.act;
const keys = o => Object.keys(o);
const read = L => X.docsOf(L.n).forEach(d => act(L, 'read', { id: d.id }));
const con = (L, id) => { const l = X.relLine(L.n, id); if (!L.con[id]) act(L, 'con.add', { id }); act(L, 'con', { id, p: l[2], f: l[4] }); };
const put = (L, list) => { L.pl.on.slice().forEach(k => act(L, 'pl.on', { k })); list.forEach(k => act(L, 'pl.on', { k })); };
const lab = (L, kind, id, f, v) => act(L, 'lab', { w: 'mon', kind, id, f, v });
const rule = (L, ...k) => k.forEach(x => act(L, 'rule', { w: 'mon', k: x, on: true }));

// ===================================================================== solutions
X.SOL = {
  1: L => { read(L); X.faults(1).forEach(id => con(L, id)); X.EVENTS.forEach(e => act(L, 'rep', { id: e[0] })); },
  2: L => { read(L); put(L, ['mfa', 'prep', 'roles', 'deux', 'chif']); X.FAIL.forEach(f => { act(L, 'pl.fail', { id: f[0], v: f[3] }); act(L, 'pl.fw', { id: f[0], v: X.FOK[f[0]] }); }); [['dem', 'corentin'], ['app', 'solene'], ['cre', 'sofiane'], ['rel', 'nora']].forEach(([id, v]) => act(L, 'pl.duty', { id, v })); act(L, 'pl.run'); },
  3: L => {
    read(L); X.LEAK3.forEach(n => act(L, 'line', { n })); act(L, 'inv', { k: 'cause', v: 'star' }); act(L, 'inv', { k: 'pr', v: 3 }); act(L, 'inv', { k: 'act', v: 'rule' }); rule(L, 'star'); act(L, 'replay');
    act(L, 'ses', { w: 'mon', s: 'joris', c: 1 }); act(L, 'act', { w: 'mon', s: 'joris', o: 'cal', op: 'w' }); act(L, 'ses', { w: 'mon', s: 'emma', c: 0 }); act(L, 'act', { w: 'mon', s: 'emma', o: 'kit', op: 'w' }); act(L, 'hunt');
  },
  4: L => { read(L); [['o', 'exp', 0], ['o', 'dep', 0], ['o', 'liste', 2], ['o', 'regl', 2], ['o', 'jpass', 1], ['s', 'imp', 0], ['s', 'ctl', 2]].forEach(([k, id, v]) => { lab(L, k, id, 'i', v); act(L, 'mot', { id, v: X.MOTOK[id][0] }); }); rule(L, 'is', 'istar'); lab(L, 's', 'ctl', 't', true); act(L, 'act', { w: 'mon', s: 'imp', o: 'liste', op: 'w' }); act(L, 'hunt'); },
  5: L => {
    read(L); ['k1', 'k3', 'k5', 'k6', 'k7', 'k11', 'k12'].forEach(k => act(L, 'bud.on', { k })); X.REQ.filter(r => r[2]).forEach(r => act(L, 'bud.pr', { r: r[0], v: r[4] }));
    [['R6', 'joris', 'k11'], ['R7', 'solene', 'k12']].forEach(([r, who, comp]) => { act(L, 'bud.ex', { r, k: 'who', v: who }); act(L, 'bud.ex', { r, k: 'comp', v: comp }); act(L, 'bud.ex', { r, k: 'rev', v: 'q' }); }); act(L, 'bud.run');
  },
  6: L => {
    read(L); ['tan01', 'tan02', 'tan03'].forEach(id => act(L, 'bt.run', { id })); act(L, 'bt.ver', { id: 'tan01', p: 0 }); act(L, 'bt.seal', { id: 'tan01' }); act(L, 'bt.ver', { id: 'tan02', p: 4 });
    [['tan01', 'seal', 'v1'], ['tan02', 'iso', 'v3'], ['tan03', 'keep', 'v5']].forEach(([id, d, e]) => { act(L, 'bt.dec', { id, v: d }); act(L, 'bt.ev', { id, v: e }); }); X.MEM.forEach(m => act(L, 'bt.mem', { id: m[0], v: m[2] })); act(L, 'bt.key', { k: 'key', v: 'hsm' }); act(L, 'bt.key', { k: 'key2', v: 'new' }); keys(X.KOK).forEach(id => act(L, 'bt.kw', { id, v: X.KOK[id] })); act(L, 'bt.k2e', { v: 'v3' });
  },
  7: L => { read(L); X.STG.forEach(s => { act(L, 'cy.st', { id: s[0], v: s[3] }); if (L.cy.ev[s[0]] !== s[4][0]) act(L, 'cy.ev', { id: s[0], v: s[4][0] }); }); ['t1', 't2', 't3', 't4', 't5', 't6', 't7'].forEach(t => act(L, 'cy.in', { t })); act(L, 'cy.old', { v: 'keep' }); act(L, 'gate', { k: 'dec', v: 'cond' }); act(L, 'gate', { k: 'who', v: 'solene' }); act(L, 'gate', { k: 'rev', v: 'q' }); },
  8: L => {
    read(L); [['bilan', 'k', ['Santé']], ['contrat', 'k', ['Contrats']], ['apt', 'k', []], ['apt', 'c', 2], ['brut', 'i', 0]].forEach(([id, f, v]) => lab(L, 'o', id, f, v)); rule(L, 'star', 'is', 'istar'); lab(L, 's', 'val', 't', true); act(L, 'hunt');
    put(L, ['mfa', 'prep', 'roles', 'deux', 'chif']); act(L, 'pl.run'); X.faults(8).forEach(id => con(L, id)); act(L, 'bt.run', { id: 'tan04' }); [9, 4].forEach(p => act(L, 'bt.ver', { id: 'tan04', p })); act(L, 'bt.dec', { id: 'tan04', v: 'iso' }); act(L, 'bt.ev', { id: 'tan04', v: 'w2' });
    act(L, 'gate', { k: 'dec', v: 'two' }); act(L, 'gate', { k: 'who', v: 'solene' }); act(L, 'gate', { k: 'rev', v: 'q' });
  },
};

// ===================================================================== vérifications partagées
const done = (L, ids) => ids.every(X.fixed(L));
const clean = (L, min) => !X.badCon(L).length && keys(L.con).length >= min;
const cls = (L, ids) => ids.every(id => { const z = L.mon.o[id] || L.mon.s[id]; return X.LEVOK[id].includes(z.i) && X.MOTOK[id].includes(L.mot[id]); });
const trusted = L => keys(L.mon.s).filter(k => L.mon.s[k].t);
const hunted = L => L.hunt === X.monSig(L);
const tried = (L, s, o, max) => L.mon.log.some(l => l.at === 'Essai' && l.ok && l.s === s && l.o === o && l.op !== 'r' && l.c <= max && (l.rules.includes('star') || l.rules.includes('strong')));
const starOn = L => L.mon.r.star || L.mon.r.strong;
const ran = L => L.pl.ran === X.planSig(L);
const musts = X.REQ.filter(r => r[2]);
const mk = (n, o) => ({ id: 'cisprinc-' + n, n, routers: {}, consoles: ['cip'], firstWindow: 'c:cip', ...o,
  // la solution repart de l'état initial de la mission : elle s'applique même par-dessus un travail commencé
  solve: L => { const ui = L.ui; keys(L).forEach(k => delete L[k]); Object.assign(L, X.createLab({ n }), { ui }); X.SOL[n](L); } });

G.LABS = [
mk(1, { title: 'Ce que Tandem fait quand personne ne regarde', level: 'Fondation', mins: 25, route: 'docs/d1',
  brief: '<p>Lundi 15 février 2027. Kinéris a livré le prototype de <b>Tandem</b>, le dossier des joueurs. Karim te demande un <b>audit</b>, avant le premier essai.</p><ul><li>Dans « Relevés et constats », ouvre un constat sur chaque ligne qui prouve un défaut.</li><li>Nomme le <b>principe</b> mis en défaut, puis choisis la <b>correction</b> qui supprime la cause.</li><li>Laisse tranquilles les lignes saines : un constat sans fondement compte contre toi.</li><li>Rejoue les quatre incidents avec tes corrections.</li></ul><p>Une correction qui calme le symptôme se reconnaît à ce qui arrive un mois plus tard.</p><p>La « Note de décision » se remplit toute seule : c\'est ce que Karim enverra à Kinéris.</p>',
  objectives: [
    { t: 'Comptes : chaque défaut a son constat, le bon principe et une correction qui supprime la cause', c: L => done(L, ['a1', 'a2', 'a4']) },
    { t: 'Réglages : même exigence', c: L => done(L, ['b1', 'b3']) },
    { t: 'Réseau : même exigence', c: L => done(L, ['c1', 'c3']) },
    { t: 'Code : même exigence', c: L => done(L, ['d1']) },
    { t: 'Au moins six constats, et aucun sur une ligne saine', c: L => clean(L, 6) },
    { t: 'Les quatre incidents, rejoués avec les corrections finales, se terminent bien', c: L => X.EVENTS.every(e => L.rep[e[0]] === 'ok') },
  ],
  hints: [
    'Lis chaque ligne en te demandant : « Que se passe-t-il le jour où quelqu\'un se trompe, triche, ou ne fait rien ? »',
    'Un compte qui a plus de droits que son besoin déclaré, un réglage livré ouvert, une seule personne pour tout : trois principes différents, trois lignes du premier relevé.',
    'Compare la correction à la cause. « Écrire dans le guide », « journaliser », « doubler » : le défaut est-il encore là le lendemain ?',
    'Comptes : svc-tandem (moindre privilège), admin (sûr par défaut), adm-sb01 (séparation des tâches). Réglages : le service muet (échouer sans s\'ouvrir) et le numéro inutile (vie privée dès la conception). Réseau : fw01 seul (défense en profondeur), réseau de confiance (zero trust). Code : 41 000 lignes (simple et petit).' ],
  solutionSteps: ['« Relevés et constats » : ouvre un constat sur svc-tandem, admin, adm-sb01, si_service_droits_muet, le numéro de sécurité sociale, fw01, le réseau du siège et le module « droits »', 'Comptes : lecture et ajout seulement ; mot de passe exigé dès l\'installation ; approbation par un soignant et relecture par un tiers', 'Réglages : refuser avec un accès de secours ; retirer le champ et fixer une durée', 'Réseau : barrières d\'une autre nature ; vérification à chaque session. Code : petit module isolé', '« Incidents rejoués » : bouton « Tout rejouer »', 'Pourquoi : chaque correction enlève la cause. Un journal, un guide ou une signature racontent le défaut, ils ne le retirent pas'] }),

mk(2, { title: 'Deux barrières, pas deux fois la même', level: 'Fondation', mins: 25, route: 'docs/d2',
  brief: '<p>Lundi 1er mars. On dessine la protection de Tandem. Tu poses les <b>barrières</b>, tu décides ce qui se passe <b>en panne</b>, avec la phrase qui l\'impose, et tu répartis les <b>tâches</b>.</p><ul><li>Chaque attaque doit rencontrer deux barrières <b>indépendantes</b> : deux couches, deux dépendances.</li><li>L\'équipe absorbe <b>10 points</b> d\'effort, sans barrière inutile.</li><li>Lis ce que disent Solène, Mehdi et Nora avant de décider des pannes et des rôles.</li></ul><p>Une barrière qui coûte peu et n\'arrête rien coûte trop cher : ses points manqueront ailleurs.</p><p>Plusieurs plans sont bons. La console rejoue les attaques sur le tien, et te montre ce qui reste quand une dépendance tombe.</p>',
  objectives: [
    { t: 'Mot de passe hameçonné et poste infecté : deux barrières indépendantes chacun', c: L => ['a1', 'a4'].every(a => X.barriers(L, a).ok) },
    { t: 'Requête piégée et administrateur malhonnête : deux barrières indépendantes chacun', c: L => ['a2', 'a3'].every(a => X.barriers(L, a).ok) },
    { t: 'Aucune barrière sans effet parmi au moins quatre, dans la limite de 10 points', c: L => L.pl.on.length >= 4 && !X.useless(L).length && X.effort(L) <= 10 },
    { t: 'Service des droits et serveur de journaux : la panne n\'ouvre rien, les soins continuent, et la phrase citée l\'impose', c: L => X.failOk(L, 'f1') && X.failOk(L, 'f3') },
    { t: 'Infirmerie : la panne ne met personne en danger, et n\'offre pas les dossiers au couloir ; la phrase citée l\'impose', c: L => X.failOk(L, 'f2') },
    { t: 'Personne ne peut ouvrir un accès et en effacer la trace sans l\'aide d\'un autre', c: L => !X.dutyBad(L).length },
    { t: 'Les attaques ont été rejouées sur la version finale, et toutes sont tenues', c: L => ran(L) && X.planOk(L) },
  ],
  hints: [
    'Commence par l\'administrateur malhonnête : peu de barrières l\'arrêtent, et elles coûtent cher. Le reste du budget en découle.',
    'Regarde la ligne « Dépend de ». Un second facteur et un mot de passe changé souvent reposent tous les deux sur l\'annuaire.',
    'Pannes : sépare ce qui protège les données (on refuse) de ce qui protège les personnes (on laisse sortir). Pour le journal, relis la dernière phrase de Solène.',
    'Un plan possible, à 9 points : second facteur, requêtes préparées, droits à chaque requête, export validé par deux personnes, champs chiffrés. Tâches : Corentin demande, Solène approuve, Sofiane crée, Nora relit.' ],
  solutionSteps: ['« Barrières » : retiens le second facteur, les requêtes préparées, les droits à chaque requête, l\'export validé par deux personnes et les champs chiffrés', '« Pannes » : refuser avec un accès de secours ; sortie libre et entrée fermée ; garder la consultation, bloquer les exports. Phrases : l\'enveloppe scellée ; « doit sortir » ; les copies massives', '« Qui fait quoi » : Corentin demande, Solène approuve, Sofiane crée, Nora relit', 'Bouton « Rejouer les attaques »', 'Pourquoi : le second facteur dépend de l\'annuaire, les droits dépendent du code. Celui qui prend l\'un n\'a pas encore l\'autre'] }),

mk(3, { title: 'Par où le montant est-il sorti ?', level: 'Intermédiaire', mins: 25, route: 'docs/d6',
  brief: '<p>Lundi 22 mars. Un montant classé <b>Secret</b> a fini dans la presse. Le président veut une sanction, et il a déjà un nom.</p><ul><li>Dans « Journal de l\'affaire », retiens <b>seulement</b> les lignes par lesquelles l\'information est passée.</li><li>Conclus : la cause, la ligne qui la prouve, puis la première décision.</li><li>Dans « Moniteur », active la règle qui manquait. Rejoue la journée.</li><li>Prouve que le travail reste possible : Joris doit mettre à jour le <b>calendrier</b>, Emma doit écrire le <b>kit de presse</b>.</li></ul><p>Le trajet que tu retiens se dessine sous le journal. S\'il manque un maillon, il te le dira.</p>',
  objectives: [
    { t: 'Le trajet du montant est complet, et ne contient aucune ligne de trop', c: L => L.inv.li.slice().sort((a, b) => a - b).join() === X.LEAK3.join() },
    { t: 'La cause est nommée, et la ligne du journal qui la prouve est citée', c: L => L.inv.cause === 'star' && L.inv.pr === 3 },
    { t: 'La première décision règle la cause, sans punir ni bloquer tout le monde, et s\'appuie sur la cause prouvée', c: L => L.inv.act === 'rule' && L.inv.cause === 'star' && L.inv.pr === 3 },
    { t: 'La journée a été rejouée avec une règle qui arrête l\'information avant la note du staff', c: L => !!L.rpl && L.rpl === X.monSig(L) && starOn(L) },
    { t: 'Sous cette règle, Joris a mis à jour le calendrier depuis une session adaptée', c: L => tried(L, 'joris', 'cal', 1) },
    { t: 'Sous cette règle, Emma a écrit le kit de presse', c: L => tried(L, 'emma', 'kit', 0) },
    { t: 'Recherche à jour : aucun trajet interdit, et tout le travail reste possible', c: L => hunted(L) && starOn(L) && X.monOk(L) },
  ],
  hints: [
    'Pars de la fin : qu\'est-ce que svc-presse a lu ? Qui l\'avait écrit ? Et qu\'est-ce que cette personne avait lu juste avant ?',
    'Un geste refusé ne transporte rien. Un document lu après la fuite non plus. Cinq lignes suffisent.',
    'La règle manquante porte sur l\'écriture, pas sur la lecture. Ensuite, si une écriture légitime est refusée, regarde le niveau de la session : il peut être plus bas que l\'habilitation.',
    'La cause se prouve par la ligne où une session Secret écrit dans un document Interne : 09 h 11. Lignes : 09 h 05, 09 h 11, 10 h 15, 10 h 44, 11 h 00. Règle : « Ne pas écrire en dessous ». Session de Joris : Interne, puis écrire dans le calendrier. Session d\'Emma : Public, puis écrire dans le kit.' ],
  solutionSteps: ['« Journal de l\'affaire » : coche 09 h 05, 09 h 11, 10 h 15, 10 h 44 et 11 h 00', 'Conclusion : rien n\'empêchait une session Secret d\'écrire dans un document Interne ; preuve : 09 h 11 ; décision : activer la règle manquante', '« Moniteur » : active « Ne pas écrire en dessous », puis « Rejouer la journée » dans le journal', '« Moniteur » : Joris et « calendrier », session Interne, Écrire. Emma et « kit-presse », session Public, Écrire', '« Fuites et besoins » : « Chercher tous les trajets »', 'Pourquoi : la règle ne surveille pas les personnes, elle surveille les sessions. Une session Interne ne peut rien laisser échapper de Secret, puisqu\'elle n\'a rien pu en lire'] }),

mk(4, { title: 'Deux cent quatorze supporters dehors', level: 'Intermédiaire', mins: 25, route: 'docs/d8',
  brief: '<p>Mardi 6 avril. Personne n\'a rien volé, et 214 personnes sont restées dehors : la liste des billets a été écrasée par un fichier que personne n\'avait contrôlé.</p><ul><li>Dans « Étiquettes », donne à chaque élément un niveau de <b>fiabilité</b>, et le <b>motif</b>.</li><li>Dans « Moniteur », active les règles d\'intégrité, puis tente toi-même l\'écriture de <code>svc-import</code> dans la liste.</li><li>Un seul programme mérite peut-être une exemption. Lequel ?</li><li>Dans « Fuites et besoins », prouve que rien de douteux n\'atteint la liste, et que tout le monde peut travailler.</li></ul><p>Attention au réflexe : cette fois, le secret n\'est pas le sujet. Une donnée publique peut être vitale.</p>',
  objectives: [
    { t: 'Ce qui vient du revendeur, et ce qu\'il a touché, porte le bon niveau et le bon motif', c: L => cls(L, ['exp', 'dep', 'imp']) },
    { t: 'La liste et les réglages des tourniquets sont classés, avec le bon motif', c: L => cls(L, ['liste', 'regl']) },
    { t: 'Le journal des passages et le programme de contrôle aussi', c: L => cls(L, ['jpass', 'ctl']) },
    { t: 'Les deux règles de Biba sont actives, et svc-import a essayé d\'écrire dans la liste : l\'intégrité a dit non', c: L => L.mon.r.is && L.mon.r.istar && L.mon.log.some(l => l.s === 'imp' && l.o === 'liste' && l.op === 'w' && !l.ok && l.by.includes('istar')) },
    { t: 'Un seul sujet de confiance, celui qu\'on peut vérifier : son étiquette et son motif le disent, ceux de l\'autre programme aussi', c: L => trusted(L).join() === 'ctl' && cls(L, ['ctl', 'imp']) },
    { t: 'Recherche à jour : aucune donnée non contrôlée n\'atteint la liste ni les réglages', c: L => hunted(L) && !X.monIssues(L).taint.length },
    { t: 'Sous ces règles, les neuf besoins de la journée restent possibles', c: L => L.mon.r.is && L.mon.r.istar && !X.monIssues(L).need.length },
  ],
  hints: [
    'La question n\'est pas « est-ce secret ? », mais « puis-je m\'y fier ? » et « que se passe-t-il si c\'est faux ? ».',
    'Un dépôt où écrit un programme non vérifié n\'est pas plus fiable que lui. Le niveau d\'un objet ne dépasse jamais celui de sa source la moins sûre.',
    'svc-controle doit lire du douteux et écrire du critique : c\'est interdit par Biba, et c\'est pourtant son métier. Compare la taille et l\'auteur des deux programmes.',
    'Non vérifié : export, dépôt, svc-import. Critique : liste, réglages, svc-controle. Vérifié : journal des passages. Règles : « Ne pas lire moins fiable » et « Ne pas écrire plus fiable ». Confiance : svc-controle. Dernier essai, dans « Moniteur » : svc-import, liste des billets, Écrire.' ],
  solutionSteps: ['« Étiquettes » : export, dépôt et svc-import « Non vérifié » (vient de l\'extérieur) ; liste et réglages « Critique » (bloque des gens) ; journal « Vérifié » (trace) ; svc-controle « Critique » (court et relu)', 'Sujet de confiance : svc-controle', '« Moniteur » : active les deux règles d\'intégrité ; choisis svc-import et la liste, puis « Écrire » : refusé', '« Fuites et besoins » : « Chercher tous les trajets »', 'Pourquoi : svc-import garde son droit d\'écrire dans la liste, et la règle le refuse quand même. Une politique obligatoire passe avant les droits accordés'] }),

mk(5, { title: 'Seize mille euros, et pas un de plus', level: 'Intermédiaire', mins: 25, route: 'docs/d10',
  brief: '<p>Lundi 26 avril. Sept exigences, douze contrôles, <b>16 000 €</b> et <b>28 jours</b>. Tout ne tiendra pas.</p><ul><li>Choisis les <b>contrôles</b> en partant des exigences obligatoires.</li><li>Pour chacune, choisis la <b>preuve</b> qui pourrait échouer.</li><li>Ce que tu laisses devient un <b>risque accepté</b> : par qui, avec quelle compensation, jusqu\'à quand ?</li><li>Rejoue l\'année qui vient.</li></ul><p>Renoncer fait partie de la mission. Renoncer sans l\'écrire, non.</p><p>Tu peux garder un choix de côté et le comparer à un autre, en bas de la page « Contrôles ».</p>',
  objectives: [
    { t: 'R1 à R5, obligatoires, ont chacune un contrôle', c: L => musts.every(r => X.cover(L, r[0]).length) },
    { t: 'Au moins cinq contrôles, sans dépasser 16 000 € ni 28 jours', c: L => { const c = X.cost(L); return L.bud.on.length >= 5 && c.eur <= X.BUD.eur && c.day <= X.BUD.day; } },
    { t: 'Au moins cinq contrôles, et jamais deux pour la même exigence', c: L => L.bud.on.length >= 5 && !X.dup(L).length },
    { t: 'Chaque exigence obligatoire a une preuve qui met le contrôle à l\'épreuve', c: L => musts.every(r => L.bud.pr[r[0]] === r[4]) },
    { t: 'Vidéos tactiques : le risque est accepté par son propriétaire, compensé et daté', c: L => X.left(L).includes('R6') && X.exOk(L, 'R6') },
    { t: 'Surveillance de nuit : même exigence', c: L => X.left(L).includes('R7') && X.exOk(L, 'R7') },
    { t: 'L\'année rejouée avec le choix final ne contient aucun désastre', c: L => L.bud.ran === X.budSig(L) && X.YEAR.every(y => y[2](L)[0] !== 'ko') },
  ],
  hints: [
    'Regarde d\'abord ce que le club possède déjà. Un contrôle commun coûte du temps de vérification, pas un achat.',
    'Couvre R1 à R5, puis compte ce qui reste. Le contrôle complet de R6 et celui de R7 tiennent-ils encore, en euros et en jours ?',
    'Une compensation se retient dans « Contrôles », puis se désigne dans « Risques acceptés ». Celui qui accepte est celui qui porte le risque : relis Gérard Blanc.',
    'Contrôles : rôles par joueur, chiffrement par Intune, refus en cas de panne, sauvegardes chiffrées, journal au SIEM, vidéos numérotées, alerte aux heures ouvrées. R6 : Joris. R7 : Solène. Revue le 27 septembre.' ],
  solutionSteps: ['« Contrôles » : rôles par joueur suivi, chiffrement par Intune, refus en cas de panne, sauvegardes chiffrées, journal au SIEM, vidéos numérotées, alerte aux heures ouvrées', '« Preuves » : l\'essai de Corentin, l\'arrêt du service, la lecture du disque sans la clé, l\'essai d\'effacement de la trace, le contrôle de chaque portable', '« Risques acceptés » : R6 par Joris Valette, R7 par Solène Astier, avec leur compensation et la revue du 27 septembre 2027', '« Une année de plus » : « Rejouer l\'année »', 'Pourquoi : la surveillance externe dépasse l\'enveloppe à elle seule, et le DRM prend les jours qui manqueraient à la compensation de R7. Les deux renoncements sont écrits, datés et signés par ceux qui les portent'] }),

mk(6, { title: 'Trois serveurs, un visiteur', level: 'Avancé', mins: 25, route: 'docs/d13',
  brief: '<p>Mardi 18 mai, 7 h 20. Deux serveurs refusent de rendre leur clé de disque. L\'un a une bonne raison. L\'autre, peut-être pas.</p><ul><li>Dans « Démarrage mesuré », redémarre chaque serveur sur le banc et lis ce qui a changé.</li><li>Compare avec l\'éditeur <b>avant</b> de sceller quoi que ce soit.</li><li>Décide du sort de chaque serveur, avec la ligne qui le justifie.</li><li>Dans « Mémoire et clés », traite le troisième serveur et la clé maîtresse.</li></ul><p>Un scellé posé trop vite se retire. Une alerte effacée ne revient pas.</p>',
  objectives: [
    { t: 'SRV-TAN01 : bonne décision, bonne preuve, et une clé scellée après vérification', c: L => X.bootOk(L, 'tan01', 'seal', ['v1']) && L.bt.srv.tan01.ver[0] === 1 && X.unseal(L, 'tan01') },
    { t: 'SRV-TAN02 : bonne décision et bonne preuve, avec la comparaison faite chez l\'éditeur', c: L => X.bootOk(L, 'tan02', 'iso', ['v2', 'v3']) && L.bt.srv.tan02.ver[4] === -1 },
    { t: 'SRV-TAN03 : bonne décision et bonne preuve, après lecture de ses mesures', c: L => X.bootOk(L, 'tan03', 'keep', ['v5']) && !!L.bt.srv.tan03.run },
    { t: 'Les trois défauts de mémoire ont chacun leur protection', c: L => X.MEM.every(m => L.bt.mem[m[0]] === m[2]) },
    { t: 'La clé maîtresse survit à la perte d\'un serveur, et personne ne peut l\'emporter ; les quatre emplacements sont jugés', c: L => X.keyOk(L) },
    { t: 'La clé de disque du serveur visité est traitée comme il convient, d\'après une ligne du relevé et la décision prise sur ce serveur', c: L => L.bt.key2 === 'new' && ['v2', 'v3'].includes(L.bt.k2e) && X.bootOk(L, 'tan02', 'iso', ['v2', 'v3']) },
    { t: 'Les serveurs sains récupèrent leur clé ; le serveur modifié ne la reçoit pas', c: L => X.unseal(L, 'tan01') && X.unseal(L, 'tan03') && !X.unseal(L, 'tan02') && !!L.bt.srv.tan02.run },
  ],
  hints: [
    'Le TPM ne dit pas « c\'est mal ». Il dit « ce n\'est plus pareil ». La suite dépend de deux questions : est-ce publié par l\'éditeur, et était-ce prévu ?',
    'Le bouton « Comparer » interroge l\'éditeur. Un composant inconnu de l\'éditeur, sur une machine sans changement prévu, est un incident.',
    'Pour la mémoire : une adresse prévisible, une zone à la fois inscriptible et exécutable, un programme qui lit chez son voisin. Trois protections différentes.',
    'TAN01 : comparer PCR 0, sceller, CHG-0517-02. TAN02 : isoler, visiteur de 22 h 10 ou absence de changement. TAN03 : laisser, correctifs sans changement au démarrage. ASLR, NX, isolation. Clé maîtresse dans le HSM : le TPM meurt avec son serveur, le fichier et la base se copient. Clé de TAN02 remplacée, à cause du visiteur.' ],
  solutionSteps: ['SRV-TAN01 : « Redémarrer sur le banc », « Comparer » le micrologiciel, « Sceller la clé sur ces mesures », décision « Sceller », preuve CHG-0517-02', 'SRV-TAN02 : redémarrer, comparer le chargeur, ne pas sceller, décision « Isoler », preuve : le visiteur de 22 h 10', 'SRV-TAN03 : redémarrer, décision « Laisser en service », preuve : correctifs sans changement au démarrage', '« Mémoire et clés » : ASLR, NX, isolation ; clé maîtresse dans le HSM ; TPM écarté (disparaît avec un serveur), fichier et base écartés (s\'emportent) ; clé de SRV-TAN02 remplacée, preuve : le visiteur', 'Pourquoi : sceller de nouveau SRV-TAN02 aurait effacé l\'alerte, et donné la clé au chargeur du visiteur. Isoler garde la preuve ; remplacer la clé tient compte de ce qu\'il a pu lire'] }),

mk(7, { title: 'Tout est testé, vous pouvez ouvrir', level: 'Avancé', mins: 30, route: 'docs/d16',
  brief: '<p>Lundi 7 juin. L\'éditeur affirme que tout est prêt. Dix pièces racontent une histoire moins simple.</p><ul><li>Juge chacune des <b>neuf étapes</b> du cycle de vie, avec la <b>phrase</b> qui le prouve.</li><li>Range le travail restant en <b>15 jours ouvrés</b>, dans un ordre qui tient.</li><li>Choisis ce qui attendra, et le sort de l\'ancien logiciel.</li><li>Prépare l\'<b>autorisation</b> et la date de la prochaine revue.</li></ul><p>Une pièce peut être exacte et ne rien prouver : regarde sa date, sa version et qui était là.</p>',
  objectives: [
    { t: 'Les étapes tenues sont reconnues, chacune avec sa preuve', c: L => X.STG.filter(s => s[3]).every(s => L.cy.st[s[0]] === 1 && s[4].includes(L.cy.ev[s[0]])) },
    { t: 'Besoins, intégration, vérification : ce qui reste à reprendre est prouvé', c: L => ['s1', 's5', 's6'].every(id => { const s = X.STG.find(q => q[0] === id); return L.cy.st[id] === 0 && s[4].includes(L.cy.ev[id]); }) },
    { t: 'Mise en service et retrait : ce qui manque est prouvé', c: L => ['s7', 's9'].every(id => { const s = X.STG.find(q => q[0] === id); return L.cy.st[id] === 0 && s[4].includes(L.cy.ev[id]); }) },
    { t: 'Le calendrier tient en 15 jours et respecte les dépendances', c: L => X.calOk(L) },
    { t: 'Ce qui peut attendre attend, et « Fiches » garde un chemin de retour avant sa destruction', c: L => X.calOk(L) && ['t8', 't9', 't10'].every(t => !L.cy.order.includes(t)) && L.cy.old === 'keep' },
    { t: 'L\'autorisation correspond aux faits, s\'appuie sur un calendrier qui tient, et la bonne personne la signe', c: L => X.calOk(L) && L.gate.dec === 'cond' && L.gate.who === 'solene' && L.gate.rev === 'q' },
  ],
  hints: [
    'Pour chaque étape, cherche une phrase datée, chiffrée ou signée. « Tout est testé » n\'est rien de tout cela.',
    'Compare le numéro de version du rapport de tests et celui de la livraison. Compare aussi la liste des présents et la liste des utilisateurs.',
    'Dans le calendrier, on essaie la reprise des données avant de rejouer les tests, et on fait valider par les soignants à la fin. Les couleurs et les statistiques ne protègent personne.',
    'À reprendre : besoins, intégration, vérification, mise en service, retrait. Ordre : kinésithérapeutes, exigences, reprise de « Fiches », vérification de la 1.9, validation, retour arrière, mise en service (13 jours). « Fiches » : lecture seule 30 jours. Ouvrir sous conditions, signé par Solène.' ],
  solutionSteps: ['« Les neuf étapes » : tenues pour les exigences, l\'architecture, le développement et l\'exploitation ; à reprendre pour les cinq autres, avec leur phrase', '« Avant l\'ouverture » : rencontrer les kinésithérapeutes, mettre à jour les exigences, essayer la reprise, rejouer la vérification, faire valider, essayer le retour arrière, mettre en service', '« Fiches » : lecture seule pendant 30 jours, puis destruction vérifiée', '« Autorisation » : ouvrir sous conditions, Solène Astier, revue du 27 septembre 2027', 'Pourquoi : le rapport de tests est vrai, mais il parle de la version précédente. Une preuve ne vaut que pour ce qu\'elle a mesuré'] }),

mk(8, { title: 'Lundi, on ouvre', level: 'Avancé', mins: 45, route: 'docs/d17',
  brief: '<p>Mercredi 23 juin. Tandem ouvre dans cinq jours. Tout ce que tu as appris sert aujourd\'hui, sur un seul système.</p><ul><li>Les <b>étiquettes</b> et les règles : confidentialité, catégories <b>et</b> intégrité à la fois.</li><li>Les <b>barrières</b>, quand l\'annuaire lui-même peut tomber.</li><li>Le <b>contrôle d\'exploitation</b>, ligne par ligne.</li><li>Un <b>serveur</b> dont l\'explication n\'explique pas tout.</li><li>L\'<b>autorisation</b> que Solène signera.</li></ul><p>Un ordre qui marche : chercher les trajets avant de corriger, corriger, chercher encore. Puis les barrières, les constats, le serveur, et l\'autorisation en dernier, puisqu\'elle résume tout le reste.</p><p>La « Note de décision » te dira ce qui manque ou ce qui est périmé. Elle ne te dira pas si tu as raison.</p><p>Change d\'avis autant que tu veux : seul l\'état final compte.</p>',
  objectives: [
    { t: 'Recherche à jour, règles des deux modèles actives : aucune fuite, aucune contamination', c: L => { const i = X.monIssues(L); return hunted(L) && starOn(L) && L.mon.r.is && L.mon.r.istar && !i.leak.length && !i.taint.length; } },
    { t: 'Avec ces règles, les dix besoins du service restent possibles', c: L => starOn(L) && L.mon.r.is && L.mon.r.istar && !X.monIssues(L).need.length },
    { t: 'Un seul sujet de confiance : le programme relu, entre des mesures marquées non vérifiées et la charge', c: L => trusted(L).join() === 'val' && L.mon.o.brut.i === 0 && L.mon.o.charge.i === 1 },
    { t: 'Les cinq attaques, rejouées sur le plan final, sont tenues sans effort perdu', c: L => ran(L) && X.planOk(L) && !X.useless(L).length },
    { t: 'Les défauts d\'exploitation ont leur principe et une correction qui tient', c: L => done(L, X.faults(8)) },
    { t: 'Au moins trois constats, et aucun sur une ligne saine', c: L => clean(L, 3) },
    { t: 'SRV-TAN04 : chaque différence est vérifiée, la décision et sa preuve suivent', c: L => { const b = L.bt.srv.tan04; return b.ver[9] === 1 && b.ver[4] === -1 && X.bootOk(L, 'tan04', 'iso', ['w2']) && !X.unseal(L, 'tan04'); } },
    { t: 'L\'autorisation ouvre lundi sans prendre ce risque prouvé, avec la bonne signature et une date de revue', c: L => X.bootOk(L, 'tan04', 'iso', ['w2']) && L.gate.dec === 'two' && L.gate.who === 'solene' && L.gate.rev === 'q' },
  ],
  hints: [
    'Commence par « Fuites et besoins » : lance la recherche avant de rien changer. Chaque trajet te montre une étiquette fausse ou une règle absente.',
    'Relis le document de Solène, élément par élément. Une catégorie oubliée ouvre un dossier Secret à tous les habilités Secret. Une aptitude trop haute empêche Joris et Anouk de la lire.',
    'Barrières : retire ce qui n\'arrête rien, puis cherche deux barrières qui survivent à l\'annuaire. Serveur : le changement de noyau explique une différence. Y en a-t-il une autre ?',
    'Bilan : catégorie Santé. Offre : catégorie Contrats. Aptitude : Confidentiel, sans catégorie. Mesures brutes : non vérifiées. Trois règles à activer, svc-valide de confiance. Plan : second facteur, requêtes préparées, droits, export à deux, chiffrement. Constats : sauvegarde, dernière réponse gardée, fiches ouvertes. SRV-TAN04 à l\'écart, ouverture sur deux serveurs.' ],
  solutionSteps: ['« Étiquettes » : bilan Santé ; offre Contrats ; aptitude Confidentiel sans catégorie ; mesures brutes « Non vérifié » ; confiance à svc-valide', '« Moniteur » : active « Ne pas écrire en dessous » et les deux règles d\'intégrité ; « Fuites et besoins » : lance la recherche', '« Barrières » : second facteur, requêtes préparées, droits à chaque requête, export à deux, champs chiffrés ; rejoue les attaques', '« Relevés et constats » : sauvegarde (responsabilité partagée), dernière réponse gardée 30 jours (échouer sans s\'ouvrir), fiches visibles de tous (sûr par défaut)', '« Démarrage mesuré » : redémarre, compare le noyau et le chargeur, isole ; preuve : aucun changement prévu sur le chargeur', '« Autorisation » : ouvrir sur deux serveurs, Solène Astier, revue du 27 septembre 2027', 'Pourquoi : deux serveurs suffisent jusqu\'en septembre. Ouvrir avec SRV-TAN04 prend un risque inutile, reporter en crée un autre pour les joueurs'] }),
];
})(typeof window !== 'undefined' ? window : globalThis);

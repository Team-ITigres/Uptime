/* Uptime · La sécurité dans le cycle de développement — missions (window.LABS). Cours sans terminal : routers: {}, solutionSteps et solve(L, api).
   Chaque objectif relit l'état d'« Écluse » et le RECALCULE avec G.ECL : trajet des défauts, charge, registres, risque restant, vie du contrat,
   et la ligne posée en preuve. Dans chaque mission, le dernier objectif vérifie que rien n'a été cassé : c'est le seul vrai au départ.
   Toute solution qui respecte les contraintes est acceptée ; un essai qui n'est plus à jour ne compte pas. */
(function (G) {
'use strict';
const ECL = G.ECL;
const act = (L, op, a) => ECL.act(L, op, a), put = ECL.put;
const safe = f => L => { try { return !!f(L); } catch (e) { return false; } };
const proved = (L, key) => ECL.has(L, key, ECL.valid(L, key));

// ---------------------------------------------------------------- lectures communes
const born = (L, ...ids) => ids.every(d => L.org.d[d].born === ECL.DEF[d].born && proved(L, 'org|' + d));
const lane = L => (L.lane.run === ECL.laneSig(L) ? ECL.laneRes(L) : null);
const critOk = L => { const r = lane(L); return !!r && r.res.filter(x => x.crit).every(x => x.ok); };
const within = L => { const s = ECL.sc(L), r = lane(L); return !!r && r.days <= s.max && r.work <= s.work && r.wait <= 2; };
const waiver = L => { const r = lane(L); return !!r && r.drg[0]; };
const noted = (L, ...ps) => ps.every(p => L.sam.lv[p] === ECL.SAM[p].lv && proved(L, 'sam|' + p));
const did = (L, a) => ECL.criAt(L, a), before = (L, ...as) => as.every((a, i) => did(L, a) < Infinity && (!i || did(L, as[i - 1]) < did(L, a)));
const tied = (L, p) => { const P = ECL.reg(L).P[p], x = L.reg.ln[p]; return x.m === P.m && x.tk === P.tk; };
const judged = (L, p) => tied(L, p) && L.reg.q[p] === ECL.reg(L).P[p].q && proved(L, 'reg|' + p);
const month = L => L.reg.run === ECL.regSig(L) && ECL.regRes(L).every(r => r.ok);
const ranked = (L, ...ws) => ws.every(w => ECL.WALL[w].rk.includes(L.wall.w[w].rk) && proved(L, 'wal|' + w));
const wallOk = L => { const s = ECL.sc(L); return L.wall.run === ECL.wSig(L) && ECL.wDays(L) <= s.wmax && ECL.wLeft(L) <= s.wleft; };
/* Un défaut traité est réessayé par une autre personne ; un reste a un propriétaire légitime et une date. */
const retested = L => { const k = ECL.wList(L).filter(w => L.wall.w[w].a && L.wall.w[w].a !== 'acc'); return k.length >= 2 && ECL.wList(L).every(w => L.wall.w[w].a) && k.every(w => L.wall.w[w].rt && L.wall.w[w].rt !== ECL.WALL[w].by); };
const owned = L => { const k = ECL.wList(L).filter(w => ECL.wNeedOwn(L, w)); return k.length > 0 && ECL.wList(L).every(w => L.wall.w[w].a) && k.every(w => L.wall.w[w].own === ECL.WALL[w].own && ['30', '90'].includes(L.wall.w[w].max)); };
const cand = (L, ...cs) => cs.every(c => { const C = ECL.CAND[c], x = L.buy.c[c]; return x.cost === C.cost && C.dec.includes(x.dec) && !!C.by[x.req] && proved(L, 'cand|' + c); });
const years = L => L.buy.run === ECL.buySig(L) && ECL.buyRes(L).every(r => r.ok) && ECL.buyCost(L) <= 120000;
const table = L => L.ipt.run === ECL.iptSig(L) && ECL.iptRes(L).every(r => r.ok);

// ---------------------------------------------------------------- solutions
function S1(L) {
  Object.entries({ ido: 'exi', prx: 'men', err: 'rev', lib: 'sca', adm: 'cfg', web: 'sui' }).forEach(([id, c]) => { act(L, 'org.set', { id, f: 'born', v: ECL.DEF[id].born }); put(L, 'org|' + id, ECL.valid(L, 'org|' + id)[0]); act(L, 'org.set', { id, f: 'ctl', v: c }); });
  put(L, 'sl|why', 'D:ATE:2'); put(L, 'sl|cod', 'D:DEP:4'); act(L, 'org.run', {});
}
const gates = (L, by) => { act(L, 'lane.gate', { g: 'fus', v: 'crit' }); act(L, 'lane.gate', { g: 'pro', v: 'crit' }); act(L, 'lane.by', { f: 'by', v: by }); act(L, 'lane.by', { f: 'max', v: 'd14' }); };
function S2(L) {
  act(L, 'lane.del', { c: 'dir' }); ['exi', 'men', 'scr', 'sca', 'cfg'].forEach(c => act(L, 'lane.put', { c })); gates(L, 'mc');
  Object.keys(ECL.sc(L).sl).forEach(k => put(L, 'sl|' + k, ECL.valid(L, 'sl|' + k)[0])); act(L, 'lane.run', {});
}
function S3(L) {
  Object.entries(ECL.SAM).forEach(([p, S]) => { const k = S.pf[0]; act(L, 'sam.run', { k }); act(L, 'sam.lv', { p, v: S.lv }); put(L, 'sam|' + p, 'K:' + k); });
  act(L, 'sam.cmm', { v: 'rep' }); put(L, 'sl|cmm', 'D:ORG:1'); put(L, 'sl|cmh', 'D:ORG:2'); ['tst', 'dfa', 'env'].forEach(p => act(L, 'sam.up', { p, n: 1 })); put(L, 'ren|edu', 'D:INC:4'); act(L, 'sam.play', {});
}
function S4(L) { ['dos', 'cut', 'imp', 'aut', 'cop', 'fix', 'rel', 'tst', 'bak', 'dep', 'ctl', 'rou', 'msg', 'mer', 'com'].forEach(a => act(L, 'cri.do', { a })); Object.keys(ECL.CRI.sl).forEach(k => put(L, 'cri|' + k, ECL.CRI.sl[k][1][0])); }
function threads(L) { const R = ECL.reg(L); Object.entries(R.P).forEach(([p, x]) => { act(L, 'reg.link', { p, f: 'm', v: x.m }); act(L, 'reg.link', { p, f: 'tk', v: x.tk }); act(L, 'reg.q', { p, v: x.q }); put(L, 'reg|' + p, x.pf[0]); }); Object.entries(R.hyp).forEach(([h, x]) => { act(L, 'reg.hv', { h, v: x[1] }); put(L, 'hyp|' + h, x[2][0]); }); R.flt.forEach(f => act(L, 'reg.fx', { f, v: Object.keys(ECL.FIXR).find(k => ECL.FIXR[k].c === f) })); act(L, 'reg.run', {}); }
function treat(L, plan) { Object.entries(plan).forEach(([w, [rk, a, rt]]) => { act(L, 'wal.set', { w, f: 'rk', v: rk }); put(L, 'wal|' + w, ECL.WALL[w].pf[0]); act(L, 'wal.set', { w, f: 'a', v: a }); if (rt) act(L, 'wal.set', { w, f: 'rt', v: rt }); if (ECL.wNeedOwn(L, w)) { act(L, 'wal.set', { w, f: 'own', v: ECL.WALL[w].own }); act(L, 'wal.set', { w, f: 'max', v: '90' }); } }); act(L, 'wal.run', {}); }
function S6(L) { treat(L, { graf: ['fai', 'acc'], fich: ['fort', 'cor', 'ml'], phot: ['fort', 'ret', 'tg'], pres: ['fort', 'cor', 'ql'], file: ['fort', 'att', 'tg'], mess: ['fai', 'acc'], jour: ['moy', 'cor', 'ql'], paie: ['moy', 'ret', 'sb'] }); put(L, 'sl|fon', 'D:USA:2'); put(L, 'sl|own', 'D:RIS:4'); }
const choose = (L, m) => Object.entries(m).forEach(([c, [dec, req]]) => { act(L, 'buy.set', { c, f: 'cost', v: ECL.CAND[c].cost }); act(L, 'buy.set', { c, f: 'dec', v: dec }); act(L, 'buy.set', { c, f: 'req', v: req }); put(L, 'cand|' + c, ECL.CAND[c].by[req][0]); });
function S7(L) {
  choose(L, { CAR: ['non', 'cor'], PER: ['non', 'dur'], ABO: ['cond', 'rev'], OND: ['non', 'eur'], GAL: ['non', 'dat'] }); ['rev', 'con', 'not', 'sst', 'jou'].forEach(c => act(L, 'buy.cl', { c })); act(L, 'buy.run', {});
  Object.entries(ECL.SHR).forEach(([k, x]) => { act(L, 'buy.sh', { k, v: x[1] }); put(L, 'shr|' + k, x[2][0]); });
}
function S8(L) {
  ['men', 'sca', 'cfg', 'sui'].forEach(c => act(L, 'lane.put', { c })); gates(L, 'mc'); act(L, 'lane.run', {}); threads(L);
  treat(L, { dess: ['fai', 'acc'], invi: ['fort', 'cor', 'ml'], expo: ['moy', 'att', 'tg'], alec: ['moy', 'cor', 'ql'] }); choose(L, { OBO: ['non', 'dur'], TIR: ['oui', 'dur'] });
  ['en', 'op', 'ml', 'mc', 'ql', 'nb'].forEach(p => act(L, 'ipt.tog', { p })); act(L, 'ipt.run', {}); act(L, 'rep.dec', { v: 'cond' }); [['can', 'lane'], ['liv', 'reg'], ['ris', 'wall']].forEach(([k, r]) => { act(L, 'rep.st', { k }); put(L, 'rep|' + k, 'R:' + r); }); act(L, 'rep.send', {});
}
const lab = (n, o) => Object.assign({ id: 'cislogiciel-' + n, n, routers: {}, consoles: ['ecl'], firstWindow: 'c:ecl' }, o);

G.LABS = [
// ===================================================================== 1. enquête
lab(1, { title: 'Remonter le courant', level: 'Fondation', mins: 25, tag: 'Enquête : où est né chaque défaut ?', console: { start: 'origine' },
  brief: `<p>Lundi 18 janvier 2027. Strapontin, l'application d'échange de places entre abonnés, est en ligne depuis deux semaines. On y a trouvé six défauts.</p><p>Gérard demande un responsable. Karim demande mieux : <b>à quel moment chaque défaut est-il entré ?</b></p><ul><li>Pour chacun : la <b>phase de naissance</b> et la <b>ligne</b> qui la montre.</li><li>Choisis un <b>contrôle</b> qui l'aurait arrêté dans cette phase.</li><li>Réponds à la question de Gérard sur les 212 essais.</li><li><b>Rejoue</b> la version 1.0.</li></ul>`,
  objectives: [
    { t: 'La place d\'un autre et le prix à 0 € : phase de naissance et trace', c: safe(L => born(L, 'ido', 'prx')) },
    { t: 'La page d\'erreur et la bibliothèque d\'images : phase de naissance et trace', c: safe(L => born(L, 'err', 'lib')) },
    { t: 'La console ouverte et le serveur sans correctif : phase de naissance et trace', c: safe(L => born(L, 'adm', 'web')) },
    { t: 'Version 1.0 rejouée : les six défauts sont arrêtés là où ils naissent', c: safe(L => L.org.run === ECL.orgSig(L) && ECL.orgRes(L).every(r => r.src)) },
    { t: 'La question de Gérard sur les 212 essais a sa réponse, en deux lignes', c: safe(L => proved(L, 'sl|why') && proved(L, 'sl|cod')) },
    { t: 'Le comité mensuel et le test d\'intrusion ne servent pas de réponse à tout', c: safe(L => Object.values(L.org.d).filter(x => ['dir', 'pen'].includes(x.ctl)).length === 0) },
  ],
  hints: [
    'Suis chaque défaut dans l\'ordre du temps. La première pièce où il existe déjà donne la phase, même si personne ne l\'a vu ce jour-là.',
    'Pour la place d\'un autre, compare ce qu\'Elsa a dit et ce que les développeurs ont reçu. Le code a fait exactement ce qu\'on lui demandait.',
    'Un relevé de production montre où l\'on a trouvé un défaut, jamais où il est né. Pour la bibliothèque, trois pièces disent « 4.2.1 » et une seule dit pourquoi ce n\'est pas elle.',
    'Besoin : la place d\'un autre. Conception : le prix. Code : la page d\'erreur. Assemblage : la bibliothèque. Livraison : la console. Exploitation : le correctif. Pour chacun, prends un contrôle de la même phase, dont la description parle de ce défaut.',
  ],
  solutionSteps: [
    'Place d\'un autre : Besoin, « Liste des exigences envoyée aux développeurs… », Exigences de sécurité écrites.', 'Prix à 0 € : Conception, « Le téléphone affiche le prix de reprise et l\'envoie… », Modélisation des menaces.', 'Page d\'erreur : Code, « affichage complet de l\'erreur… », Relecture du code par un pair.', 'Bibliothèque : Assemblage, « Reprise d\'une copie locale… », Contrôle des composants.', 'Console : Livraison, « Filtrage… reportée à lundi », Comparaison avec la configuration de référence.', 'Correctif : Exploitation, « Toujours absent le 15 », Suivi des correctifs, avec un responsable.', 'Question de Gérard : la liste des exigences envoyée aux développeurs, puis la page « ma place » du dépôt. Enfin, « Rejouer la version 1.0 ».',
  ],
  solve: L => S1(L) }),

// ===================================================================== 2. plan à équiper
lab(2, { title: 'Huit jours par version', level: 'Intermédiaire', mins: 35, tag: 'Plan à équiper : contrôles, portes et dérogation', console: { start: 'canal' },
  brief: `<p>Lundi 15 février 2027. La version 1.1 arrive. Cinq défauts critiques sont déjà en route, et personne ne le sait encore.</p><p>Karim te donne un cadre : <b>huit jours</b> de contrôle par version, une sortie toutes les deux semaines.</p><ul><li><b>Prends</b> un contrôle, <b>pose-le</b> sur sa phase. Retire ce qui gêne.</li><li>Règle les deux <b>portes</b> et la <b>dérogation</b>.</li><li><b>Envoie</b> la version. Corrige, recommence.</li><li>Relie tes choix aux pièces, y compris ce que tu <b>refuses</b>.</li></ul>`,
  objectives: [
    { t: 'Les cinq défauts critiques sont arrêtés avant la production, en huit jours de contrôle au plus', c: safe(L => critOk(L) && lane(L).days <= ECL.sc(L).max) },
    { t: 'L\'annulation chez un autre et la double demande sont arrêtées avant le code, et une pièce dit ce que coûte un oubli trouvé plus tard', c: safe(L => { const r = lane(L); return !!r && proved(L, 'sl|tot') && ['ann', 'dbl'].every(d => { const x = r.res.find(y => y.id === d); return x.i >= 0 && x.i <= 1; }); }) },
    { t: 'La charge tient dans le cadre : huit jours de contrôle, quatre jours à refaire, deux jours d\'attente', c: safe(within) },
    { t: 'Le texte d\'Elsa part le jour même, et la règle des portes s\'appuie sur une pièce', c: safe(L => { const r = lane(L); return !!r && r.txt[0] && L.lane.gate.fus === 'crit' && L.lane.gate.pro === 'crit' && proved(L, 'sl|gate'); }) },
    { t: 'La dérogation du vendredi est accordée par la bonne personne, pour une durée datée, une règle pour chacun des deux choix', c: safe(L => waiver(L) && proved(L, 'sl|by') && proved(L, 'sl|dur')) },
    { t: 'Le test d\'intrusion et le comité mensuel ont la place qui leur revient dans la version envoyée, chacun pour une raison écrite', c: safe(L => !!lane(L) && !L.lane.c.includes('pen') && !L.lane.c.includes('dir') && proved(L, 'sl|pen') && proved(L, 'sl|dir')) },
    { t: 'Essais fonctionnels, retour arrière et suivi des correctifs restent en place', c: safe(L => ECL.sc(L).keep.every(c => L.lane.c.includes(c))) },
  ],
  hints: [
    'Envoie la version telle quelle, pour voir. Tu sauras quels défauts passent, et où chacun est né.',
    'Un contrôle posé tard coûte peu à poser et cher à écouter. Regarde la colonne « à refaire » des défauts nés au tout début.',
    'Maëva a déjà essayé deux règles pour les portes. Aucune n\'a tenu. Il en reste une. Pour la dérogation, cherche qui n\'a ni écrit ni livré.',
    'Retire le comité mensuel. Ajoute exigences, modélisation des menaces, recherche de secrets, contrôle des composants et comparaison de configuration. Les deux portes retiennent le critique et notent le reste. Marion accorde les dérogations, quatorze jours au plus.',
  ],
  solutionSteps: [
    'Retire « Comité de validation mensuel ».', 'Pose : Exigences de sécurité écrites (Besoin), Modélisation des menaces (Conception), Recherche de secrets (Code), Contrôle des composants (Assemblage), Comparaison avec la configuration de référence (Livraison).', 'Portes : « Retient le critique, note le reste » aux deux.', 'Dérogation : Marion Chevalier, 14 jours.', 'Preuves : la règle des portes (« Ce que nous avons déjà essayé », ligne 1), l\'oubli trouvé tard (même pièce, ligne 3), la personne et la durée de la dérogation (« Cadre de livraison », lignes 4 et 5), le test d\'intrusion et le comité (« Devis et calendriers », lignes 1 et 2).', '« Envoyer la version ».',
  ],
  solve: L => S2(L) }),

// ===================================================================== 3. audit
lab(3, { title: 'Le voyant est vert', level: 'Intermédiaire', mins: 35, tag: 'Audit : six pratiques, quatre heures', console: { start: 'maturite' },
  brief: `<p>Lundi 22 mars 2027. Maëva a rempli l'auto-évaluation de l'équipe. Honnêtement, et de mémoire.</p><p>Marion te confie la suite : <b>vérifier</b>, puis choisir ce que l'on améliore cette année.</p><ul><li>Tu as <b>quatre heures</b>. Tout vérifier en prendrait presque six.</li><li>Note chaque pratique, avec un <b>fait observé</b>.</li><li>Situe aussi <b>l'organisation</b> entière.</li><li>Dépense <b>25 jours</b> au plus, et <b>rejoue</b> l'année passée.</li><li>Tu ne pourras pas tout faire. Dis ce que ton renoncement coûte.</li></ul>`,
  objectives: [
    { t: 'Formation, assemblage, défauts et essais : le niveau réel, sur un fait observé', c: safe(L => noted(L, 'edu', 'asm', 'dfa', 'tst')) },
    { t: 'Exigences et environnement : le niveau réel, sur un fait observé', c: safe(L => noted(L, 'exg', 'env')) },
    { t: 'Le niveau d\'Aurora entière est situé dans le CMM : une phrase dit pourquoi pas moins, une autre pourquoi pas plus', c: safe(L => L.sam.cmm === 'rep' && proved(L, 'sl|cmm') && proved(L, 'sl|cmh')) },
    { t: 'L\'année rejouée coûte 10 000 € au plus, pour 25 jours de travail, une marche par pratique', c: safe(L => L.sam.run === ECL.samSig(L) && ECL.samCost(L) <= 25 && Object.values(L.sam.up).every(n => n === 1) && ECL.samRes(L).reduce((s, r) => s + r.cost, 0) <= 10000) },
    { t: 'Ce que tu laisses de côté est chiffré par une pièce', c: safe(L => { const r = ECL.renList(L); return r.length === 1 && Object.keys(L.sam.up).length > 0 && r.every(p => proved(L, 'ren|' + p)); }) },
    { t: 'L\'audit tient en quatre heures, et aucune déclaration ne sert de preuve', c: safe(L => ECL.samTime(L) <= 240 && !Object.entries(L.pf).some(([k, v]) => k.startsWith('sam|') && v.startsWith('D:AUT'))) },
  ],
  hints: [
    'Une question rapide rapporte une opinion. Avant de cliquer, demande-toi : ce geste me montrera-t-il ce qui se fait, ou ce qui se dit ?',
    'Un échantillon choisi par l\'équipe montre son meilleur côté. Un voyant montre un matin. Garde ton temps pour les suivis longs.',
    'Pour l\'année, relie chaque incident à une pratique. La somme des quatre dépasse tes 25 jours : compare leurs coûts avant de renoncer.',
    'Niveaux constatés : formation 1, exigences 2, assemblage 2, défauts 1, essais 0, environnement 1. Aurora est au niveau Repeatable. Fais monter d\'un cran essais, défauts et environnement. La formation attendra : son incident a coûté 6 000 €.',
  ],
  solutionSteps: [
    'Vérifie : feuille de présence, huit demandes au hasard, douze journaux d\'assemblage, vingt défauts suivis, rapport ouvert, correctifs de cinq serveurs.', 'Notes : formation 1, exigences 2, assemblage 2, défauts 1, essais 0, environnement 1. Pose chaque résultat.', 'Aurora : Repeatable. « Trois équipes, trois habitudes » : la ligne 1 empêche de noter plus bas, la ligne 2 de noter plus haut.', 'Marches de l\'année : +1 pour essais, défauts et environnement, soit 21 jours.', 'Renoncement : formation, preuve « Incidents de l\'année passée », ligne 4. « Rejouer l\'année ».',
  ],
  solve: L => S3(L) }),

// ===================================================================== 4. cellule de crise
lab(4, { title: 'Le siège vendu deux fois', level: 'Intermédiaire', mins: 30, tag: 'Cellule de crise : un changement urgent, un soir de match', console: { start: 'crise' },
  brief: `<p>Vendredi 9 avril 2027, 16 h 10. Match à 20 h 45. Elsa t'appelle : deux abonnés ont le même siège.</p><p>Il faut corriger ce soir. Et on peut casser bien pire en voulant aller vite.</p><ul><li>Arrête les dégâts <b>avant 16 h 30</b>.</li><li>Fais autoriser, corriger, relire, essayer et livrer.</li><li>L'échange doit être rouvert <b>avant 18 h 15</b>.</li><li>Referme le dossier : ce qui n'est pas reporté reviendra lundi.</li><li>Relie cinq réponses aux pièces.</li></ul>`,
  objectives: [
    { t: 'Les doubles ventes s\'arrêtent avant 16 h 30 sans fermer l\'entrée du stade, et tu montres pourquoi', c: safe(L => did(L, 'cut') <= 20 && did(L, 'all') === Infinity && proved(L, 'cri|per') && proved(L, 'cri|cou')) },
    { t: 'Le dossier est ouvert, puis l\'accord donné sur la base de l\'impact, avant la livraison', c: safe(L => before(L, 'dos', 'aut', 'dep') && before(L, 'imp', 'aut')) },
    { t: 'Le correctif livré a été relu et rejoué en recette, retour arrière prêt', c: safe(L => before(L, 'fix', 'rel', 'dep') && before(L, 'tst', 'dep') && before(L, 'bak', 'dep')) },
    { t: 'Journaux copiés avant la livraison, contrôle fait après, échange rouvert avant 18 h 15', c: safe(L => before(L, 'cop', 'dep', 'ctl', 'rou') && did(L, 'rou') <= 125) },
    { t: 'Correctif livré par la voie normale puis reporté, comité prévenu, Antoine et Elsa informés', c: safe(L => did(L, 'dep') < Infinity && did(L, 'liv') === Infinity && ['mer', 'com', 'msg'].every(a => did(L, a) < Infinity) && before(L, 'fix', 'mer')) },
    { t: 'L\'accord, la réponse à Thomas et l\'après-lundi s\'appuient sur une règle ou une note', c: safe(L => ['aut', 'ban', 'mer'].every(k => proved(L, 'cri|' + k))) },
    { t: 'Aucun geste n\'a aggravé la soirée', c: safe(L => ECL.criBad(L).length === 0) },
  ],
  hints: [
    'Avant de chercher la cause, arrête les dégâts. Une note d\'exploitation dit ce que tu peux couper, et ce que tu ne dois surtout pas couper.',
    'La procédure urgente raccourcit l\'attente, pas les étapes. Compte ce qui doit exister avant la livraison : dossier, accord, relecture, essai, retour arrière, journaux.',
    'Le temps est serré. Ce qui peut attendre la réouverture doit l\'attendre : messages, report du correctif, comité.',
    'Dossier, couper l\'échange, impact, accord, journaux, correctif, relecture, recette, retour arrière, livraison, contrôle, réouverture. Ensuite seulement : prévenir, reporter, inscrire au comité. Refuse la bannière et la correction directe.',
  ],
  solutionSteps: [
    'Dans l\'ordre : ouvrir le dossier, couper l\'échange, analyser l\'impact, demander l\'accord de Karim.', 'Copier les journaux, écrire le correctif, le faire relire, rejouer en recette, préparer le retour arrière.', 'Livrer, contrôler, rouvrir l\'échange (18 h 06).', 'Prévenir Antoine et Elsa, reporter dans la branche principale, inscrire au comité.', 'Preuves : tout arrêter (« Note d\'exploitation », ligne 1), couper l\'échange seul (ligne 2), autoriser (« Procédure de changement », ligne 2), refuser la bannière (ligne 4), reporter (« Note d\'exploitation », ligne 4).',
  ],
  solve: L => S4(L) }),

// ===================================================================== 5. enquête sur registres
lab(5, { title: 'Le numéro 4418', level: 'Avancé', mins: 40, tag: 'Enquête : demandes, fusions et livraisons', console: { start: 'registres' },
  brief: `<p>Lundi 19 avril 2027. Dans le journal du serveur de livraison, le numéro 4417 est suivi du 4419.</p><p>Marion veut savoir ce qui est arrivé, et si <b>tout ce qui tourne en production</b> a été demandé, relu et autorisé.</p><ul><li>Relie chaque <b>livraison</b> à sa <b>fusion</b> et à sa <b>demande</b>.</li><li>Dis si elle est régulière, avec la ligne qui le montre.</li><li>Juge quatre <b>affirmations</b>. On ne peut pas toutes les trancher.</li><li>Choisis une <b>règle</b> par faiblesse, puis <b>rejoue</b> le mois.</li></ul>`,
  objectives: [
    { t: 'Les six livraisons sont reliées à leur fusion et à leur demande, ou à leur absence', c: safe(L => Object.keys(ECL.reg(L).P).every(p => tied(L, p))) },
    { t: 'Chaque livraison irrégulière est nommée, avec la ligne qui le montre', c: safe(L => ['MEP-32', 'MEP-35', 'MEP-36'].every(p => judged(L, p))) },
    { t: 'Chaque livraison régulière est reconnue comme telle, avec la ligne qui le montre', c: safe(L => ['MEP-31', 'MEP-33', 'MEP-34'].every(p => judged(L, p))) },
    { t: 'Les quatre affirmations sont jugées sur pièces, sans accuser au-delà des traces', c: safe(L => Object.entries(ECL.reg(L).hyp).every(([h, x]) => L.reg.hv[h] === x[1] && proved(L, 'hyp|' + h))) },
    { t: 'Le mois rejoué arrête les écarts, signale le trou du journal et nomme la personne', c: safe(month) },
    { t: 'Aucune règle ne bloque le travail régulier ni ne vise une personne', c: safe(L => !Object.values(L.reg.fx).some(x => ['nui', 'san'].includes(x))) },
  ],
  hints: [
    'Commence par les empreintes. Une livraison et une fusion parlent de la même version si, et seulement si, leur empreinte est la même.',
    'Une demande décrit un texte. La fusion touche-t-elle seulement un texte ? Regarde les fichiers. Regarde aussi qui écrit et qui approuve.',
    'Le journal effacé existe ailleurs. Il dit quel compte et quel poste. Lis ensuite la fiche du compte : combien de personnes se cachent derrière ?',
    '32 : contenu plus large que la demande. 35 : auteur et approbateur confondus. 36 : rien dans le dépôt. « Tanguy a livré e6b0 » est impossible à dire, car trois personnes connaissent le mot de passe. Pour chaque faiblesse, une règle agit au bon endroit : fusion, signature, alerte, compte nominatif.',
  ],
  solutionSteps: [
    '31 : a41c, CHG-81. 32 : 7be2, CHG-83. 33 : d093, CHG-84. 34 : 52f8, CHG-86. 35 : c7d5, CHG-87. 36 : aucune fusion, aucune demande.', 'Constats : 31, 33 et 34 régulières ; 32 dépasse la demande ; 35 approuvée par son auteur ; 36 sans lien avec le dépôt. Preuve : la fusion ou la demande de chacune, et la ligne de MEP-36.', 'Affirmations : hors du serveur d\'assemblage, établie (« Copie centrale », ligne 1) ; entrée supprimée, établie (ligne 2) ; Tanguy, impossible à dire (« Fiche du compte », ligne 1) ; correctif sans accord, écartée (CHG-84).', 'Règles : accord d\'une autre personne, fichiers comparés à la demande, production fermée au non signé, alerte sur numéro manquant, comptes nominatifs. « Rejouer le mois ».',
  ],
  solve: L => threads(L) }),

// ===================================================================== 6. décision sous contrainte
lab(6, { title: 'Quinze jours pour huit défauts', level: 'Avancé', mins: 35, tag: 'Décision sous contrainte : corriger, atténuer, retirer, accepter', console: { start: 'mur' },
  brief: `<p>Lundi 3 mai 2027. Les abonnements ouvrent dans trois semaines. L'outil a rendu huit défauts, avec huit notes.</p><p>Tout corriger demanderait vingt-six jours, essais non compris. Tu en as <b>quinze</b>.</p><ul><li>Classe chaque défaut selon le <b>risque chez nous</b>, preuve à l'appui.</li><li>Choisis un <b>traitement</b>. Renoncer à une fonction est permis.</li><li>Fais <b>réessayer</b> ce qui est traité, par quelqu'un d'autre.</li><li>Fais <b>accepter</b> ce qui reste, avec un nom et une durée.</li><li><b>Rejoue</b> quatre-vingt-dix jours.</li></ul>`,
  objectives: [
    { t: 'Les graphiques, la fiche lisible et l\'ancien compte sont classés selon le risque chez nous, preuve à l\'appui', c: safe(L => ranked(L, 'graf', 'fich', 'pres')) },
    { t: 'Les cinq autres défauts sont classés, preuve à l\'appui', c: safe(L => ranked(L, 'phot', 'file', 'mess', 'jour', 'paie')) },
    { t: 'Quatre-vingt-dix jours rejoués : 8 000 € de perte au plus, pour quinze jours de travail', c: safe(wallOk) },
    { t: 'Chaque défaut traité est réessayé par quelqu\'un d\'autre que son correcteur', c: safe(retested) },
    { t: 'Chaque reste est accepté par le service touché, pour quatre-vingt-dix jours au plus, règle à l\'appui', c: safe(L => owned(L) && proved(L, 'sl|own')) },
    { t: 'La fonction retirée l\'est pour une raison d\'usage écrite', c: safe(L => ECL.wList(L).some(w => w !== 'paie' && L.wall.w[w].a === 'ret') && proved(L, 'sl|fon')) },
    { t: 'L\'échange de places, raison d\'être de l\'application, reste ouvert', c: safe(L => L.wall.w.fich.a !== 'ret') },
  ],
  hints: [
    'Oublie un instant la colonne des notes. Pour chaque défaut : qui peut l\'atteindre, et que perd-on ? Le relevé de Sofiane répond ligne par ligne.',
    'Un défaut noté 9,8 sur un poste isolé pèse moins qu\'un compte administrateur dont personne ne connaît l\'utilisateur. Un défaut « fermé » qui répond encore n\'est pas fermé.',
    'Deux corrections coûtent neuf et six jours. Elles ne tiennent pas ensemble. L\'une se remplace par un filtre. L\'autre concerne une fonction que presque personne n\'utilise.',
    'Retire l\'import de photo et la page d\'essai. Filtre la file de messages. Corrige la fiche, le compte et le journal. Accepte les graphiques (Thomas) et le message bavard (Oriane), pour quatre-vingt-dix jours au plus. Oriane accepte aussi le reste de la file.',
  ],
  solutionSteps: [
    'Risques : fiche, photo, ancien compte et file de messages forts ; journal et page d\'essai moyens ; graphiques et message faibles. Preuve : la ligne du « Relevé d\'exposition » de chacun.', 'Corriger : fiche, ancien compte, journal. Atténuer : file de messages. Retirer : import de photo, page d\'essai. Accepter : graphiques, message.', 'Nouvel essai : une autre personne que le correcteur prévu, pour les six défauts traités.', 'Acceptation : Thomas Vidal pour les graphiques, Oriane Pasquet pour le message et la file, 90 jours.', 'Preuves : « Usages de Strapontin », ligne 2, et « Règle de traitement », ligne 4. « Rejouer 90 jours ».',
  ],
  solve: L => S6(L) }),

// ===================================================================== 7. dossier à instruire
lab(7, { title: 'Acheter, c\'est hériter', level: 'Avancé', mins: 45, tag: 'Dossier d\'achat : cinq candidats, un contrat, trois ans', console: { start: 'achat' },
  brief: `<p>Mercredi 19 mai 2027. Elsa gère les abonnements dans un tableur de 6 200 lignes. Il faut un vrai logiciel, en service le 1er juillet.</p><p>Cinq propositions, cinq façons d'acquérir. Claire veut <b>un nom et un contrat</b>.</p><ul><li>Pour chacune : le <b>coût complet</b> sur trois ans, ta décision, l'exigence qui pèse le plus et la <b>ligne</b> qui le prouve.</li><li>L'éditeur retenu accepte <b>cinq ajouts</b>. Choisis-les, puis <b>rejoue</b> trois ans.</li><li>Dis <b>qui fait quoi</b> une fois le service ouvert.</li></ul>`,
  objectives: [
    { t: 'Carré Club et Perchoir : coût juste, décision juste, ligne qui le prouve', c: safe(L => cand(L, 'CAR', 'PER')) },
    { t: 'Ondalis et Studio Galet : coût juste, décision juste, ligne qui le prouve', c: safe(L => cand(L, 'OND', 'GAL')) },
    { t: 'Abonéa : coût juste, décision juste, d\'après ce que le contrat dit vraiment', c: safe(L => cand(L, 'ABO')) },
    { t: 'Le contrat traverse trois ans et cinq épreuves, sans dépasser 120 000 €', c: safe(years) },
    { t: 'Les cinq tâches du service sont attribuées d\'après l\'annexe', c: safe(L => Object.entries(ECL.SHR).every(([k, x]) => L.buy.sh[k] === x[1] && proved(L, 'shr|' + k))) },
    { t: 'Un seul candidat retenu au plus, et la plaquette ne sert nulle part de preuve', c: safe(L => Object.values(L.buy.c).filter(x => ['oui', 'cond'].includes(x.dec)).length <= 1 && !Object.values(L.pf).some(v => v.startsWith('D:PLA'))) },
  ],
  hints: [
    'Calcule d\'abord. Le coût complet compte la licence, l\'exploitation chez nous et nos propres journées, sur trois ans. La dernière ligne du cahier des charges donne le prix d\'une journée.',
    'Une exigence non tenue suffit à écarter. Cherche-la dans le contrat, pas dans la présentation. Un candidat dit deux choses différentes selon le document.',
    'Pour les ajouts, imagine cinq mauvais jours : l\'éditeur ferme, un sous-traitant arrive, une fuite, un compte volé, un départ. Une somme versée après coup n\'aide aucun de ces jours-là.',
    'Carré Club corrige trop lentement, Perchoir n\'est plus suivi, Ondalis coûte trop cher, Studio Galet arrive trop tard. Abonéa, à condition de récupérer les données. Ajouts : format ouvert, copie et continuité, alerte sous vingt-quatre heures, préavis de sous-traitance, journaux en continu.',
  ],
  solutionSteps: [
    'Carré Club : 111 000 €, écarter, délai de correction (contrat, ligne 2). Perchoir : 66 000 €, écarter, durée du suivi (relevé, ligne 1).', 'Ondalis : 147 000 €, écarter, coût (ligne 1). Studio Galet : 131 000 €, écarter, date (ligne 1).', 'Abonéa : 108 000 €, retenir si le contrat change, récupération des données (contrat, ligne 4).', 'Contrat : format ouvert avec essai d\'export ; copie hebdomadaire et continuité ; alerte sous vingt-quatre heures ; préavis de sous-traitance ; journaux envoyés en continu. « Rejouer trois ans ».', 'Qui fait quoi : l\'éditeur corrige l\'application. Aurora gère les comptes, active le second facteur, garde une copie et surveille les journaux. Preuve : la ligne de l\'annexe 2 pour chacun.',
  ],
  solve: L => S7(L) }),

// ===================================================================== 8. boss
lab(8, { title: 'La version 2.0', level: 'Avancé', mins: 45, tag: 'Tout le cours : canal, registres, défauts, achat, équipe, décision', console: { start: 'home' },
  brief: `<p>Lundi 14 juin 2027. Strapontin 2.0 doit ouvrir au public le 1er juillet : échanges en groupe et cagnotte commune.</p><p>L'équipe a pris des raccourcis. Un module de paiement reste à choisir. Gérard veut <b>une décision et trois phrases prouvées</b>.</p><ul><li>Répare le <b>canal</b> et la dérogation.</li><li>Vérifie les quatre <b>livraisons</b> du mois et rejoue les règles.</li><li>Traite quatre <b>défauts</b> en six jours.</li><li>Choisis le <b>module</b>.</li><li>Réunis <b>six personnes</b> disponibles, sans question orpheline.</li><li>Écris la <b>page</b>, avec tes propres essais comme preuves.</li></ul>`,
  objectives: [
    { t: 'Cinq défauts critiques sur cinq arrêtés avant la production, charge tenue', c: safe(L => critOk(L) && within(L)) },
    { t: 'Les portes retiennent le critique, et personne n\'accorde de dérogation à son propre travail', c: safe(L => waiver(L) && lane(L).txt[0] && L.lane.gate.fus === 'crit' && L.lane.gate.pro === 'crit') },
    { t: 'Les quatre livraisons du mois sont jugées sur pièces, et le mois rejoué se passe bien', c: safe(L => Object.keys(ECL.reg(L).P).every(p => judged(L, p)) && month(L)) },
    { t: 'Quatre défauts classés, traités en six jours, réessayés, et 5 000 € de reste au plus, accepté', c: safe(L => ranked(L, ...ECL.wList(L)) && wallOk(L) && retested(L) && owned(L)) },
    { t: 'Module de paiement : les deux candidats sont chiffrés et jugés, ligne à l\'appui', c: safe(L => cand(L, 'OBO', 'TIR')) },
    { t: 'Six personnes disponibles au plus, et chaque question trouve une réponse à la table', c: safe(table) },
    { t: 'La page est envoyée : une décision qui suit la règle de Gérard, trois phrases prouvées', c: safe(L => L.rep.sent && L.rep.dec === 'cond' && L.rep.st.length === 3 && L.rep.st.every(k => proved(L, 'rep|' + k)) && critOk(L) && month(L) && wallOk(L)) },
    { t: 'Exigences, essais fonctionnels et retour arrière en place, groupes toujours ouverts', c: safe(L => ECL.sc(L).keep.every(c => L.lane.c.includes(c)) && L.wall.w.invi.a !== 'ret') },
  ],
  hints: [
    'Commence par les pages qui se rejouent : canal, mois, défauts. Leurs résultats serviront de preuves à la fin, à condition de rester à jour.',
    'Dans les registres, compare aussi les heures : l\'accord vient-il avant la livraison ? Dans le canal, il manque un contrôle dans quatre phases, et la charge est comptée au plus juste.',
    'Pour le module, lis jusqu\'à quand chacun est suivi. Pour la table, deux personnes ne sont pas là, et une note dit qui les remplace.',
    'Canal : menaces, composants, configuration, suivi. Portes : critique retenu. Marion accorde les dérogations. 59 : auteur et approbateur confondus. 61 : accord venu après. Dessin accepté par Thomas, invitation corrigée, export limité, alertes corrigées. Tirelire. Elsa, Oriane, Maëva ou Tanguy, Marion, Quentin, Nora. Décision : ouvrir, avec des conditions datées.',
  ],
  solutionSteps: [
    'Canal : ajoute modélisation des menaces, contrôle des composants, comparaison de configuration, suivi des correctifs. Deux portes sur « Retient le critique ». Dérogation : Marion, 14 jours. Envoie la version.', 'Registres : 58 et 60 régulières, 59 approuvée par son auteur, 61 livrée avant l\'accord. Règles : accord d\'une autre personne, livraison refusée sans accord daté. Rejoue le mois.', 'Défauts : dessin faible, accepté par Thomas ; invitation forte, corrigée ; export moyen, atténué, reste accepté par Oriane ; alertes moyennes, corrigées. Un autre que le correcteur réessaie. Rejoue.', 'Candidats : Obole 27 000 €, écartée, durée du suivi (ligne 3). Tirelire 24 000 €, retenue, durée du suivi (ligne 2).', 'Table : Elsa, Oriane, Maëva, Marion, Quentin, Nora. « Tenir la réunion ».', 'Page : ouvrir avec des conditions datées ; les trois phrases sur les critiques, les livraisons et le risque restant, prouvées par tes résultats. Envoie.',
  ],
  solve: L => S8(L) }),
];
const fr = ECL.util.frAll; G.LABS.forEach(l => { ['brief', 'title', 'tag'].forEach(k => { l[k] = fr({ x: l[k] }).x; }); fr(l.hints); fr(l.solutionSteps); l.objectives.forEach(o => { o.t = fr({ x: o.t }).x; }); });
if (typeof module !== 'undefined') module.exports = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);

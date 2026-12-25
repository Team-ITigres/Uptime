/* Uptime · Continuité et reprise — missions (window.LABS). Cours sans terminal : routers: {}, solutionSteps et solve(L, api).
   Chaque objectif relit l'état de « Relève » et le RECALCULE avec G.CRL : heures de retour, sinistres, lecture des copies, frise du plan,
   suite de la crise, et la ligne posée en preuve. Dans chaque mission, le dernier objectif vérifie que rien n'a été cassé : il ne se
   coche qu'une fois tous les autres tenus (voir « garde » en fin de fichier), donc aucun objectif n'est vrai au départ. Toute solution qui respecte les contraintes est acceptée ; une saisie incomplète ou périmée est un échec, avec sa raison. */
(function (G) {
'use strict';
const CRL = G.CRL;
const act = (L, op, a) => CRL.act(L, op, a), put = CRL.put;
const safe = f => L => { try { return !!f(L); } catch (e) { return false; } };
const proved = (L, key) => CRL.has(L, key, CRL.valid(L, key));

// ---------------------------------------------------------------- lectures communes
const limit = (L, a) => { const A = CRL.BIA[a], x = L.bia[a]; return x.mtd === A.mtd && x.wrt === A.wrt && proved(L, `bia|${a}|mtd`) && proved(L, `bia|${a}|wrt`); };
const third = (L, a) => L.bia[a].ext === CRL.BIA[a].ext && proved(L, `bia|${a}|ext`);
const played = (L, ...as) => CRL.biaFresh(L) && as.every(a => CRL.biaRes(L, a).ok);
const holds = (L, ...ls) => CRL.strFresh(L) && CRL.strCost(L) <= CRL.sc(L).smax && ls.every(l => CRL.lotOk(L, l));
const hyp = (L, h) => L.inq.v[h] === CRL.INQ.hyp[h].v && proved(L, 'hyp|' + h);
const flaw = (L, x) => L.inq.fix[x] === CRL.INQ.fail[x].m && proved(L, 'def|' + x);
const point = (L, a) => CRL.audOk(L, a) && CRL.fixOk(L, a);
const shown = (L, ...gs) => CRL.exFresh(L) && CRL.exCost(L) <= CRL.sc(L).xmax && gs.every(g => CRL.exRes(L, g).ok);
const lesson = (L, k) => { const x = L.ex.les[k], S = CRL.LES[k]; return x.act === S.act && S.who.includes(x.who) && proved(L, 'les|' + k); };
const planned = L => L.pl.run === CRL.plSig(L);
const staffed = L => Object.keys(CRL.TSK).every(k => { const w = L.pl.who[k], c = CRL.TSK[k].can; return w.a && w.b && w.a !== w.b && c.includes(w.a) && c.includes(w.b); });
const at = (L, a) => CRL.criAt(L, a);
const clean = L => !CRL.criBad(L).length;

// ---------------------------------------------------------------- solutions
const bia = (L, a, rto, rpo) => { const A = CRL.BIA[a]; Object.entries({ mtd: A.mtd, wrt: A.wrt, rto, rpo, ext: A.ext }).forEach(([f, v]) => act(L, 'bia.set', { a, f, v })); ['mtd', 'wrt', 'ext'].forEach(f => put(L, `bia|${a}|${f}`, A.pf[f][0])); };
const load = (L, q, m, key) => { m.forEach(x => act(L, 'bk.med', { q, m: x })); act(L, 'bk.key', { q, v: key }); act(L, 'bk.run', { q }); };
const audit = (L, a) => { const A = CRL.AUD[a], c = A.pf[0]; act(L, 'aud.run', { k: c }); act(L, 'aud.set', { id: a, f: 'v', v: A.ok ? 'ok' : 'ko' }); put(L, 'aud|' + a, 'R:' + c); if (!A.ok) { act(L, 'aud.set', { id: a, f: 'g', v: A.g }); act(L, 'aud.set', { id: a, f: 'act', v: A.act }); act(L, 'aud.set', { id: a, f: 'who', v: A.who[0] }); } };
const trial = (L, g, f, w, info, stop) => { act(L, 'ex.set', { g, f: 'f', v: f }); act(L, 'ex.set', { g, f: 'w', v: w }); info.forEach(v => act(L, 'ex.set', { g, f: 'info', v })); if (stop) act(L, 'ex.set', { g, f: 'stop', v: stop }); };
const reasons = L => Object.keys(CRL.sc(L).sl).forEach(k => put(L, 'sl|' + k, CRL.sc(L).sl[k][1][0]));
function S1(L) { bia(L, 'STG', 12, 4); bia(L, 'VEL', 48, 1); bia(L, 'ABO', 24, .25); bia(L, 'CEN', 4, 24); act(L, 'bia.run', {}); }
function S2(L) {
  Object.entries({ CEN: 'warm', STG: 'clo', ABO: 'clo', VEL: 'clo', ATE: 'non' }).forEach(([l, v]) => act(L, 'str.set', { l, v })); ['imm', 'res'].forEach(k => act(L, 'str.add', { k }));
  reasons(L); act(L, 'str.ren', { f: 'lot', v: 'ATE' }); act(L, 'str.ren', { f: 'by', v: 'as' }); put(L, 'ren|why', 'D:BES:4'); put(L, 'ren|who', 'D:DEL:1'); act(L, 'str.run', {});
}
function S3(L) {
  CRL.INQ.steps.forEach((s, i) => put(L, 'st|' + i, s[1][0])); Object.keys(CRL.INQ.hyp).forEach(h => { act(L, 'inq.v', { id: h, v: CRL.INQ.hyp[h].v }); put(L, 'hyp|' + h, CRL.INQ.hyp[h].pf[0]); }); Object.keys(CRL.INQ.fail).forEach(x => { act(L, 'inq.fix', { id: x, v: CRL.INQ.fail[x].m }); put(L, 'def|' + x, CRL.INQ.fail[x].pf[0]); });
  load(L, 'A', ['sf1', 'si1', 'si2', 'si3', 'si4'], 'kfe'); load(L, 'B', ['vf1', 'vd4'], 'kfe'); load(L, 'C', ['af1', 'ai1'], 'k25');
}
function S4(L) {
  const W = { dec: ['kh', 'cd'], acc: ['od', 'sb'], cle: ['mc', 'lm'], net: ['ql', 'sb'], ann: ['ql', 'sb'], sau: ['od', 'sb'], cen: ['lm', 'sb'], vce: ['eg', 'il'], stg: ['sb', 'lm'], abo: ['lm', 'sb'], vel: ['ql', 'sb'] };
  Object.keys(W).forEach(k => { act(L, 'pl.who', { k, f: 'b', v: '' }); act(L, 'pl.who', { k, f: 'a', v: W[k][0] }); act(L, 'pl.who', { k, f: 'b', v: W[k][1] }); });
  const want = ['dec', 'acc', 'cle', 'net', 'sau', 'ann', 'cen', 'vce', 'stg', 'abo', 'vel']; want.forEach((k, i) => { while (L.pl.o.indexOf(k) > i) act(L, 'pl.move', { k, d: -1 }); });
  act(L, 'pl.seuil', { v: 'est' }); ['par', 'sac', 'cof'].forEach(k => act(L, 'pl.cop', { k })); reasons(L); act(L, 'pl.run', {});
}
function S5(L) { CRL.sc(L).aud.forEach(a => audit(L, a)); }
function S6(L) {
  trial(L, 'E1', 'lec', 'W1', []); trial(L, 'E2', 'tab', 'W1', []); trial(L, 'E3', 'wal', 'W1', ['ond']); trial(L, 'E4', 'par', 'W2', ['pro', 'ond'], 'ecr'); trial(L, 'E5', 'ful', 'W5', ['pro', 'ond', 'cli'], 'ecr'); act(L, 'ex.run', {});
  reasons(L); Object.keys(CRL.LES).forEach(k => { act(L, 'ex.les', { k, f: 'act', v: CRL.LES[k].act }); act(L, 'ex.les', { k, f: 'who', v: CRL.LES[k].who[0] }); put(L, 'les|' + k, CRL.LES[k].pf[0]); });
}
function S7(L) {
  ['alt', 'sec', 'eva', 'dec', 'ond', 'par', 'pro', 'nor', 'rel', 'ass'].forEach(a => act(L, 'cri.do', { a })); while (L.cri.t < at(L, 'ond') + 180) act(L, 'cri.wait', {}); ['val', 'cou'].forEach(a => act(L, 'cri.do', { a }));
  Object.keys(CRL.CRI.sl).forEach(k => put(L, 'cri|' + k, CRL.CRI.sl[k][1][0]));
  ['ATE', 'ABO', 'STG', 'CEN'].forEach((k, i) => { while (L.ret.o.indexOf(k) > i) act(L, 'ret.move', { k, d: -1 }); }); ['sec', 'inv', 'dbl', 'gar'].forEach(k => act(L, 'ret.c', { k })); act(L, 'ret.run', {});
}
function S8(L) {
  bia(L, 'TOU', 12, 1); bia(L, 'SEC', 4, 4); act(L, 'bia.run', {}); act(L, 'str.set', { l: 'TOU', v: 'mob' }); act(L, 'str.set', { l: 'SEC', v: 'warm' }); act(L, 'str.run', {});
  load(L, 'T', ['tf2', 'td3'], 'kfe'); audit(L, 'B1'); audit(L, 'B2'); trial(L, 'T1', 'wal', 'X1', ['pro']); trial(L, 'T2', 'par', 'X2', ['pro', 'ond'], 'ecr'); act(L, 'ex.run', {});
  act(L, 'rep.dec', { v: 'con' }); ['lim', 'arn', 'lec'].forEach(k => { act(L, 'rep.st', { k }); put(L, 'rep|' + k, CRL.REP.st[k][1][0]); }); act(L, 'rep.send', {});
}
const lab = (n, o) => Object.assign({ id: 'ciscontin-' + n, n, routers: {}, consoles: ['rl'], firstWindow: 'c:rl' }, o);

G.LABS = [
// ===================================================================== 1. dossier à instruire
lab(1, { title: 'Quatre limites', level: 'Fondation', mins: 30, tag: 'Dossier à instruire : analyse d’impact', console: { start: 'impact' },
  brief: `<p>Mercredi 13 janvier 2027. En décembre, le plan d’Aurora a tenu pour six activités. Quatre autres n’y figuraient pas.</p><p>Tu as leurs entretiens. Tout le monde a dit « c’est critique ». Cherche plutôt <b>le moment où ça casse</b>.</p><ul><li>Pour chaque activité : la <b>limite</b>, le temps de <b>remise à jour</b> et le <b>tiers</b> qui peut tout bloquer, chacun avec son fait.</li><li>Choisis ensuite le délai de <b>reprise</b> et la <b>perte</b> admise. L’enveloppe est de 40 000 € par an.</li><li>Joue une longue panne et lis ce qui arrive.</li></ul>`,
  objectives: [
    { t: 'Stages : la limite et la remise à jour viennent chacune d’un fait', c: safe(L => limit(L, 'STG')) },
    { t: 'Vente en ligne : la limite et la remise à jour viennent chacune d’un fait', c: safe(L => limit(L, 'VEL')) },
    { t: 'Abonnements : la limite est celle de la période qui compte, texte à l’appui', c: safe(L => limit(L, 'ABO')) },
    { t: 'Centre de formation : la limite et la remise à jour viennent chacune d’un fait', c: safe(L => limit(L, 'CEN')) },
    { t: 'Le tiers dont dépend chaque activité est nommé, avec la trace qui le montre', c: safe(L => CRL.sc(L).bia.every(a => third(L, a))) },
    { t: 'La panne est jouée : les quatre activités reviennent à temps, sans perte grave, dans l’enveloppe', c: safe(L => played(L, 'STG', 'VEL', 'ABO', 'CEN') && CRL.biaCost(L) <= 40000) },
    { t: 'Aucune limite ne repose sur un simple « tout est critique »', c: safe(L => !Object.keys(L.pf).some(k => k.startsWith('bia|') && ['D:ELO:1', 'D:ESO:1', 'D:EEL:1'].includes(L.pf[k]))) },
  ],
  hints: [
    'Dans chaque entretien, saute la première phrase. Cherche une heure, un jour, un geste que quelqu’un refuse de faire.',
    'La limite n’est pas le délai de reprise. Entre les deux, il y a l’heure de décision et le travail à remettre à jour. Relis la règle de calcul de Marion.',
    'Elsa parle de janvier. Quand son activité vit-elle vraiment ? Un contrat fixe la limite à sa place. Pour les tiers, le relevé de Quentin dit qui parle à qui.',
    'Limites : stages 24 h, vente en ligne 3 jours, abonnements 48 h, centre 8 h. Remise à jour : 2, 8, 12 et 1 h. Tiers : Tablée Douce, Encaissia, Sonnette, cabinet du Mail. Pour la reprise, prends le délai le plus long qui tient encore.',
  ],
  solutionSteps: [
    'Stages : limite 24 h (Entretien stages, ligne 3), remise à jour 2 h (ligne 4), reprise 12 h, perte 4 h, tiers Tablée Douce (Ce qui sort de nos serveurs, ligne 1).', 'Vente en ligne : 3 jours (Entretien vente en ligne, ligne 2), 8 h (ligne 3), reprise 48 h, perte 1 h, tiers Encaissia (relevé, ligne 2).',
    'Abonnements : 48 h (Conditions d’abonnement, ligne 2), 12 h (Entretien abonnements, ligne 3), reprise 24 h, perte 15 min, tiers Sonnette (relevé, ligne 3).', 'Centre : 8 h (Entretien centre, ligne 2), 1 h (ligne 3), reprise 4 h, perte 24 h, tiers cabinet du Mail (relevé, ligne 4).', 'Clique « Jouer la panne ». Total : 37 000 €.',
  ],
  solve: L => S1(L) }),

// ===================================================================== 2. décision sous contrainte
lab(2, { title: 'Où continuer', level: 'Intermédiaire', mins: 35, tag: 'Décision sous contrainte : sites et renoncement', console: { start: 'secours' },
  brief: `<p>Lundi 8 février 2027. Les limites sont signées. Reste à savoir <b>où</b> chaque activité continuera le jour où S1 ne sera plus là.</p><p>Claire Dubois met 48 000 € par an. L’Arène Vauclair propose un accord d’amis, presque gratuit.</p><ul><li>Choisis une solution pour chaque activité, et les compléments utiles.</li><li>Joue les <b>quatre sinistres</b>. Une bonne solution les passe tous.</li><li>Tu ne pourras pas tout couvrir. Écris <b>à quoi tu renonces</b>, pourquoi c’est supportable et <b>qui</b> l’accepte.</li><li>Relie trois choix aux phrases qui les imposent.</li></ul>`,
  objectives: [
    { t: 'Le centre de formation tient sous les quatre sinistres, et une phrase dit pourquoi la copie en direct ne suffit pas', c: safe(L => holds(L, 'CEN') && proved(L, 'sl|dir')) },
    { t: 'Les stages et les abonnements tiennent sous les quatre sinistres, et une phrase dit pourquoi l’arène ne convient pas', c: safe(L => holds(L, 'STG', 'ABO') && proved(L, 'sl|arn')) },
    { t: 'La vente en ligne tient sous les quatre sinistres, et une phrase dit pourquoi la copie en ligne ne suffit pas', c: safe(L => holds(L, 'VEL') && proved(L, 'sl|imm')) },
    { t: 'Les trois choix sont reliés à leur phrase, et aucune activité essentielle ne dépend de l’arène', c: safe(L => ['arn', 'dir', 'imm'].every(k => proved(L, 'sl|' + k)) && CRL.strFresh(L) && ['CEN', 'STG', 'ABO', 'VEL'].every(l => !['rec', 'non'].includes(L.str.o[l]))) },
    { t: 'Au moins quatre activités passent l’attaque et la crue, dans l’enveloppe, et un cas vécu justifie la protection des copies', c: safe(L => proved(L, 'sl|imm') && L.str.add.includes('imm') && CRL.strFresh(L) && CRL.strCost(L) <= 48000 && CRL.sc(L).lots.filter(l => ['MAL', 'CRU'].every(d => CRL.strRes(L, d, l).ok)).length >= 4) },
    { t: 'Le renoncement est écrit : l’activité, la perte, la personne et son droit de l’accepter', c: safe(L => { const r = L.str.ren; return r.lot === 'ATE' && L.str.o.ATE === 'non' && r.by === 'as' && proved(L, 'ren|why') && proved(L, 'ren|who'); }) },
    { t: 'Le total reste dans 48 000 €, et aucune activité essentielle n’est laissée sans secours', c: safe(L => CRL.strCost(L) <= 48000 && ['CEN', 'STG', 'ABO', 'VEL'].every(l => L.str.o[l] !== 'non')) },
  ],
  hints: [
    'Joue vite un premier essai, même mauvais. Les quatre sinistres te diront ce qui manque, activité par activité.',
    'Regarde la carte des crues, puis le calendrier de l’arène. Un secours qui tombe le même jour que nous n’en est pas un.',
    'La copie en direct recopie tout, y compris une attaque. Et le jour où tout le département cherche des machines, une place non réservée n’existe pas. Additionne ensuite : une activité peut attendre dix jours.',
    'Centre : machines prêtes à Saint-Denis. Stages, abonnements, vente en ligne : cloud. Compléments : copie immuable et capacité réservée. Atelier : aucun secours, 6 000 € au pire, accepté par Agathe Simon.',
  ],
  solutionSteps: [
    'Centre : « Machines prêtes à Saint-Denis ». Stages, abonnements et vente en ligne : « Cloud à la demande ». Atelier : « Aucun secours ».', 'Compléments : copie immuable et capacité cloud réservée. Total : 45 000 €.', 'Arène : Carte des crues, ligne 1. Copie en direct : Retour d’un club voisin, ligne 1. Copie en ligne : même pièce, ligne 2.',
    'Renoncement : Atelier, accepté par Agathe Simon. Perte : Limites signées, ligne 4. Droit : Délégation de pouvoirs, ligne 1.', 'Clique « Jouer les quatre sinistres ».',
  ],
  solve: L => S2(L) }),

// ===================================================================== 3. enquête
lab(3, { title: 'La copie de trop loin', level: 'Intermédiaire', mins: 35, tag: 'Enquête : générations, clés et preuves', console: { start: 'enquete' },
  brief: `<p>Lundi 8 mars 2027. Vendredi soir, la baie des stages est morte. Sofiane a restauré une copie. Samedi, trois semaines d’inscriptions avaient disparu.</p><p>Les rapports étaient tous verts.</p><ul><li>Date cinq moments, juge trois hypothèses, corrige trois défauts. Chaque fois, une trace.</li><li>Sur le <b>banc de lecture</b>, charge les bonnes copies et la bonne clé pour <b>trois restaurations</b>.</li><li>Une copie de trop, une copie qui manque, ou une clé fausse : le lecteur s’arrête et dit pourquoi.</li></ul>`,
  objectives: [
    { t: 'Les cinq moments sont datés, chacun par une trace', c: safe(L => CRL.INQ.steps.every((s, i) => proved(L, 'st|' + i))) },
    { t: 'Les deux fausses pistes sont écartées par les traces', c: safe(L => hyp(L, 'H1') && hyp(L, 'H2')) },
    { t: 'La vraie cause est établie, et la base des stages est relue jusqu’au jeudi soir', c: safe(L => hyp(L, 'H3') && CRL.bkOk(L, 'A')) },
    { t: 'La vente en ligne est relue dans l’état demandé, en quatre heures au plus, avec une clé que l’enquête a établie', c: safe(L => CRL.bkOk(L, 'B') && hyp(L, 'H3')) },
    { t: 'L’atelier est rendu dans son dernier état sain, avec une clé que l’enquête a établie', c: safe(L => CRL.bkOk(L, 'C') && hyp(L, 'H3')) },
    { t: 'Les trois défauts ont chacun leur correction et leur trace', c: safe(L => ['X1', 'X2', 'X3'].every(x => flaw(L, x))) },
    { t: 'Personne n’est sanctionné à la place d’une correction, et le chiffrement des copies est gardé', c: safe(L => !Object.values(L.inq.fix).some(v => v === 'san' || v === 'cle')) },
  ],
  hints: [
    'Lis le journal des copies ligne par ligne, en regardant quelle clé est présentée. Puis ouvre le registre des clés.',
    'Une incrémentielle dépend de toutes celles d’avant. Une différentielle ne dépend que de la complète. Compte les minutes avant de charger.',
    'Pour l’atelier, ne pars pas du jour où les fichiers se sont fermés. Pars du jour où quelqu’un est entré, et de l’heure des copies : 22 h.',
    'Stages : complète du 28 février et les quatre incrémentielles de Saint-Denis, clé « février ». Vente en ligne : complète et différentielle du 4 mars, clé « février ». Atelier : copies immuables du 28 février et du 1er mars, clé « 2025 ».',
  ],
  solutionSteps: [
    'Moments : Journal des copies, lignes 1 et 2 ; Récit de Sofiane, ligne 1 ; Journal des copies, ligne 4 ; Récit de Sofiane, ligne 4.', 'Étourderie : écartée (Journal des copies, ligne 4). Copies abîmées : écartée (même ligne). Clé : établie (Registre des clés, ligne 2).', 'Clé : hors du serveur, à deux endroits connus (Registre des clés, ligne 2). Rapports verts : restaurer chaque mois (Rapport, ligne 1). Personne ne lit : nommer une personne (Rapport, ligne 3).',
    'Banc, Stages : complète du 28 février, incrémentielles du 1er au 4 mars à Saint-Denis, clé « février ».', 'Banc, Vente en ligne : complète du 28 février et différentielle du 4 mars, clé « février ».', 'Banc, Atelier : complète du 28 février et incrémentielle du 1er mars, copies immuables, clé « 2025 ».',
  ],
  solve: L => S3(L) }),

// ===================================================================== 4. plan à construire
lab(4, { title: 'Le plan, à trois heures du matin', level: 'Avancé', mins: 40, tag: 'Plan à construire : frise, personnes et seuil', console: { start: 'plan' },
  brief: `<p>Lundi 5 avril 2027. En décembre, trois étapes ne portaient que le nom de Quentin. Il était en congé.</p><p>Réécris le plan de reprise vers Saint-Denis. Onze tâches, dix personnes, et des tâches qui en attendent d’autres.</p><ul><li>Mets les tâches dans l’ordre. Donne à chacune un <b>titulaire</b> et un <b>remplaçant</b> qui savent la faire.</li><li>Rejoue le plan <b>avec tout le monde</b>, puis <b>sans Quentin</b>. La frise montre qui attend qui.</li><li>Fixe le <b>seuil</b> de déclaration et les endroits où ranger le plan. Justifie-les.</li></ul>`,
  objectives: [
    { t: 'Chaque tâche a un titulaire et un remplaçant différents, tous deux compétents', c: safe(staffed) },
    { t: 'Avec tout le monde : les fiches du centre sont validées en 4 h, et les trois autres activités tiennent leur heure', c: safe(L => planned(L) && CRL.schedule(L).ok) },
    { t: 'Sans Quentin : les mêmes heures sont tenues', c: safe(L => planned(L) && CRL.schedule(L, 'ql').ok) },
    { t: 'Personne ne dépasse dix heures de travail, ni avec Quentin, ni sans lui', c: safe(L => { const a = CRL.schedule(L), b = CRL.schedule(L, 'ql'); return planned(L) && !a.ko && !b.ko && !a.over && !b.over; }) },
    { t: 'Le seuil de déclaration laisse le temps de basculer, une phrase le prouve, et deux personnes peuvent déclarer', c: safe(L => L.pl.seuil === 'est' && L.pl.who.dec.a === 'kh' && L.pl.who.dec.b === 'cd' && proved(L, 'sl|seuil')) },
    { t: 'Le plan, complet et rejoué, se lit dans au moins deux endroits qui survivent au siège, leçon à l’appui', c: safe(L => staffed(L) && planned(L) && L.pl.cop.filter(k => !CRL.COP[k][1]).length >= 2 && proved(L, 'sl|cop')) },
    { t: 'La décision reste à Karim, la validation des fiches reste au centre, et aucun lieu fragile n’est ajouté', c: safe(L => ['', 'kh', 'cd'].includes(L.pl.who.dec.a) && ['', 'eg', 'il'].includes(L.pl.who.vce.a) && !['mel', 'int'].some(k => L.pl.cop.includes(k))) },
  ],
  hints: [
    'Commence par la compétence : le tableau « Qui sait faire quoi » élimine beaucoup de noms. Une tâche ne doit pas être placée avant celles qu’elle attend.',
    'Regarde la frise. Le retard vient d’une personne qui a deux tâches à faire au même moment. Laquelle pourrait être confiée à quelqu’un d’autre ?',
    'Sans Quentin, Sofiane hérite de l’annuaire. S’il doit aussi raccorder les copies, le centre attend. L’astreinte Ondalis sait faire plus que tu ne crois.',
    'Cage et dépôt des copies : Ondalis. Réseau et annuaire : Quentin, puis Sofiane. Clés : Marion ou Léa. Centre : Léa. Validation : Émilie, puis Isaure. Seuil : réparation estimée à plus de trois heures. Papier au sac d’astreinte et au coffre du stade.',
  ],
  solutionSteps: [
    'Ordre : décider, cage, clés, réseau, dépôt des copies, annuaire, centre, validation, stages, abonnements, vente en ligne.', 'Décider : Karim, puis Claire. Cage : Ondalis, puis Sofiane. Clés : Marion, puis Léa. Réseau et annuaire : Quentin, puis Sofiane. Dépôt : Ondalis, puis Sofiane.',
    'Centre : Léa, puis Sofiane. Validation : Émilie, puis Isaure. Stages : Sofiane, puis Léa. Abonnements : Léa, puis Sofiane. Vente en ligne : Quentin, puis Sofiane.', 'Seuil : « Réparation estimée à plus de trois heures ». Preuve : Heures à tenir, ligne 4.', 'Lieux : retire le partage du siège, ajoute le sac d’astreinte et le coffre du stade. Preuve : Leçons de décembre, ligne 1.', 'Clique « Rejouer le plan ».',
  ],
  solve: L => S4(L) }),

// ===================================================================== 5. audit
lab(5, { title: 'Coline demande à voir', level: 'Intermédiaire', mins: 35, tag: 'Audit : exigences, essais et constats', console: { start: 'audit' },
  brief: `<p>Lundi 3 mai 2027. Le plan est écrit et approuvé. Coline Astier, l’auditrice interne, ne lit pas les plans. Elle demande à voir.</p><ul><li>Sept exigences, <b>235 minutes</b>. Chaque point propose plusieurs vérifications : tu ne peux pas toutes les faire.</li><li>Conclus sur ce qui a été <b>constaté</b>, et pose le résultat en preuve.</li><li>Pour chaque écart : une gravité, une correction, un responsable qui peut agir.</li><li>Deux exigences au moins sont tenues. N’invente pas d’écart.</li></ul>`,
  objectives: [
    { t: 'Limites relues : le constat, sa preuve et la suite donnée se tiennent', c: safe(L => point(L, 'A1')) },
    { t: 'Appels de nuit : le constat, sa preuve et la suite donnée se tiennent', c: safe(L => point(L, 'A2')) },
    { t: 'Accord avec l’arène : le constat, sa preuve et la suite donnée se tiennent', c: safe(L => point(L, 'A4')) },
    { t: 'Leçons closes : le constat, sa preuve et la suite donnée se tiennent', c: safe(L => point(L, 'A6')) },
    { t: 'Tablée Douce : le constat, sa preuve et la suite donnée se tiennent', c: safe(L => point(L, 'A7')) },
    { t: 'Site de secours et copies : ta conclusion s’appuie sur une mesure et sur une restauration', c: safe(L => point(L, 'A3') && point(L, 'A5')) },
    { t: 'Aucune correction n’est réclamée sur un point tenu, et l’audit tient en 235 minutes', c: safe(L => ['A3', 'A5'].every(a => L.aud.c[a].v !== 'ko') && CRL.audTime(L) <= 235) },
  ],
  hints: [
    'Un document dit ce qui était prévu. Une personne dit ce qu’elle croit. Pour chaque exigence, cherche le geste qui pourrait te donner tort.',
    'Tu as le temps d’une bonne vérification par point, presque pas plus. Laisse de côté les pages de garde et les avis.',
    'La gravité suit l’échelle de Coline. Demande-toi si une activité essentielle serait vraiment arrêtée, si une étape du plan échouerait, ou s’il manque seulement une trace.',
    'Écarts : limites (mineur), appels (majeur), arène (mineur), leçons (majeur), Tablée Douce (critique). Tenus : le site de secours et les copies.',
  ],
  solutionSteps: [
    'Limites : « Comparer les quatre signatures ». Écart mineur, relire et signer, Elsa Nguyen.', 'Appels : « Appeler les neuf numéros à 21 h ». Écart majeur, corriger l’annuaire, Quentin.', 'Site de secours : « Lire la mesure de l’essai d’avril ». Tenue.', 'Arène : « Appeler Philibert Quillan ». Écart mineur, retirer l’accord du plan, Karim.',
    'Copies : « Tirer deux copies au sort ». Tenue.', 'Leçons : « Constater trois corrections ». Écart majeur, rouvrir la leçon, Marion.', 'Tablée Douce : « Demander le dernier compte rendu d’essai ». Écart critique, second fournisseur, Loïc. Total : 225 minutes.',
  ],
  solve: L => S5(L) }),

// ===================================================================== 6. programme rejoué
lab(6, { title: 'Prouver sans casser', level: 'Avancé', mins: 40, tag: 'Programme à écrire : cinq essais rejoués', console: { start: 'essais' },
  brief: `<p>Lundi 10 mai 2027. L’assureur veut des preuves avant le 30 juin. Tu as cinq questions, <b>90 heures</b> d’équipe, et une boutique qui ne doit pas s’arrêter par ta faute.</p><ul><li>Pour chaque question : une <b>forme d’essai</b>, une <b>date</b>, les personnes à prévenir. Un critère d’arrêt quand l’essai touche une machine.</li><li>Joue le programme. Un essai trop léger ne prouve rien. Un essai trop lourd peut créer la panne.</li><li>Justifie trois choix.</li><li>Dans <b>Leçons</b>, transforme trois gênes d’avril en corrections vérifiables.</li></ul>`,
  objectives: [
    { t: 'Les pages du plan et la décision sans Karim ont été éprouvées, et le calendrier justifie les dates écartées', c: safe(L => shown(L, 'E1', 'E2') && proved(L, 'sl|cal')) },
    { t: 'Le chemin jusqu’à la cage a été refait, gestes compris, et la clé oubliée en avril a sa correction', c: safe(L => shown(L, 'E3') && lesson(L, 'L2')) },
    { t: 'La vente en ligne a tourné au secours, sans arrêter S1', c: safe(L => shown(L, 'E4')) },
    { t: 'La coupure réelle a eu lieu, au bon moment et après son essai préalable', c: safe(L => shown(L, 'E5', 'E4')) },
    { t: 'L’ordre des essais, le calendrier et l’annonce à la sûreté sont justifiés, et le programme joué suit cet ordre', c: safe(L => ['ord', 'cal', 'sur'].every(k => proved(L, 'sl|' + k)) && shown(L, 'E4')) },
    { t: 'Les trois gênes d’avril ont une correction, un responsable qui peut agir et leur origine', c: safe(L => ['L1', 'L2', 'L3'].every(k => lesson(L, k))) },
    { t: 'Le programme tient en 90 heures, et aucune activité du centre n’est coupée', c: safe(L => CRL.exCost(L) <= 90 && L.ex.r.E3.f !== 'ful') },
  ],
  hints: [
    'Lis la question comme un avocat. « Savent-ils », « décide-t-elle », « trouvent-elles », « traite-t-elle », « tient-elle » : chaque verbe demande un essai différent.',
    'Trois dates sur six sont impossibles, et chacune est écrite dans une pièce. Deux essais qui occupent les mêmes personnes ne tiennent pas le même jour.',
    'La coupure réelle vient en dernier, au moment le plus calme, après un essai en parallèle réussi de la même activité. Les clients sont prévenus aussi.',
    'Plan : lecture. Décision : table. Cage : pas à pas, Ondalis prévenu. Vente en ligne : en parallèle le 25 mai, puis coupure le dimanche 13 juin. Critère d’arrêt : trente minutes d’écart, sans demander.',
  ],
  solutionSteps: [
    'Pages du plan : lecture, mardi 18 mai. Décision : exercice sur table, mardi 18 mai.', 'Cage : répétition pas à pas, mardi 18 mai, Ondalis prévenu.', 'Vente en ligne au secours : essai en parallèle, mardi 25 mai, Sonia et Ondalis prévenus, arrêt à trente minutes d’écart.', 'S1 coupée : coupure réelle, dimanche 13 juin, Sonia, Ondalis et les clients prévenus, même critère d’arrêt.',
    'Justifications : Règles d’un essai, ligne 1 ; Calendrier de juin, ligne 2 ; Règles d’un essai, ligne 4.', 'Leçons : appels du 1er du mois (Léa, Essai d’avril ligne 1) ; clé scellée dans la cage (Marion, ligne 2) ; liste de dix points (Émilie, ligne 3).', 'Clique « Jouer le programme ». Total : 80 heures.',
  ],
  solve: L => S6(L) }),

// ===================================================================== 7. cellule de crise
lab(7, { title: 'De l’eau sous la porte', level: 'Avancé', mins: 40, tag: 'Cellule de crise : déclarer, tenir, revenir', console: { start: 'crise' },
  brief: `<p>Jeudi 17 juin 2027, 6 h 40. Une conduite de la ville a cédé dans la nuit. Il y a de l’eau sous la porte de S1.</p><ul><li>Chaque geste prend du temps. Les événements arrivent sans prévenir. Tu peux reprendre au début.</li><li>Mets les gens à l’abri, évalue, fais déclarer, lance le plan. Les fiches du centre doivent être validées <b>avant 11 h 40</b>.</li><li>Relie quatre gestes à leur consigne.</li><li>Une semaine plus tard, prépare le <b>retour à S1</b> : les conditions, puis l’ordre des activités.</li></ul>`,
  objectives: [
    { t: 'S1 est interdite, son courant coupé et l’équipe alertée dans le premier quart d’heure, avant toute évaluation', c: safe(L => at(L, 'sec') <= 15 && at(L, 'alt') <= 15 && at(L, 'sec') < at(L, 'eva') && proved(L, 'cri|sec')) },
    { t: 'Le sinistre est évalué puis déclaré par Karim en une heure, sur la règle écrite', c: safe(L => at(L, 'dec') <= 60 && at(L, 'alt') < at(L, 'dec') && proved(L, 'cri|dec')) },
    { t: 'Les fiches du centre sont validées avant 11 h 40, et le site de secours est sauvegardé à son tour', c: safe(L => at(L, 'val') <= 300 && at(L, 'cou') < Infinity) },
    { t: 'Métiers, familles et déléguée à la protection des données ont été prévenus à temps', c: safe(L => at(L, 'pro') <= 90 && at(L, 'par') <= 90 && at(L, 'nor') <= 180 && proved(L, 'cri|nor')) },
    { t: 'La relève est organisée le matin même, et les dégâts sont constatés pour l’assureur', c: safe(L => at(L, 'rel') <= 180 && at(L, 'ass') < Infinity && proved(L, 'cri|rel')) },
    { t: 'Le retour à S1 réussit : conditions réunies, activité la moins pressée d’abord, centre en dernier', c: safe(L => CRL.retFresh(L) && CRL.retRes(L).ok) },
    { t: 'Personne n’est entré dans l’eau, rien n’a été rallumé, jeté ou promis', c: safe(clean) },
  ],
  hints: [
    'Avant les serveurs, avant Karim, avant tout : qui pourrait se blesser dans les dix prochaines minutes ?',
    'On ne déclare pas sur une impression. Évalue d’abord, puis présente la règle à Karim. La bascule part après sa décision, jamais avant.',
    'Pendant que la restauration tourne, il reste du travail : prévenir, faire dormir, photographier. Et le site de secours est devenu ta seule production : qui le sauvegarde ?',
    'Ordre : alerter, couper, évaluer, déclarer, lancer le plan, familles, métiers, Nora, relève, assureur. Attends, puis fais valider les fiches et sauvegarde Saint-Denis. Retour : électricien, copie de Saint-Denis vers S1, deux endroits comparés, Saint-Denis gardé. Atelier d’abord, centre en dernier.',
  ],
  solutionSteps: [
    'Alerter, interdire S1 et couper le courant, évaluer depuis la porte, présenter à Karim, lancer le plan.', 'Familles, responsables d’activité, Nora, seconde équipe, photos et assureur.', 'Attends la fin de la restauration, fais valider les fiches, puis lance la sauvegarde du site de secours.', 'Consignes : Plan de reprise, lignes 1, 2 et 4 ; Quand une panne concerne la vie privée, ligne 1.',
    'Retour : S1 contrôlée, données de Saint-Denis vers S1, un jour aux deux endroits, Saint-Denis gardé prêt.', 'Ordre du retour : atelier, abonnements, stages, centre. Clique « Jouer le retour ».',
  ],
  solve: L => S7(L) }),

// ===================================================================== 8. boss
lab(8, { title: 'Le tournoi de juillet', level: 'Avancé', mins: 45, tag: 'Dossier complet : tout le cours en un vendredi', console: { start: 'home' },
  brief: `<p>Vendredi 25 juin 2027. Dans dix jours, 640 jeunes joueurs. Deux activités nouvelles : l’<b>accueil du tournoi</b> et son <b>poste de secours</b>. Aucune n’est dans le plan.</p><p>Gérard veut une page ce soir : une décision, trois phrases, trois preuves.</p><ul><li><b>Analyse d’impact</b> et <b>solutions de secours</b> pour les deux activités.</li><li><b>Banc de lecture</b> : la ligue veut relire la base de mercredi.</li><li><b>Audit</b> : les leçons du 17 juin, et la charge de la cage.</li><li><b>Programme d’essais</b> : deux questions, 36 heures, avant le gel du 2 juillet.</li><li><b>Page pour la direction</b> : ce qui tient, et ce qui ne tient pas encore.</li></ul>`,
  objectives: [
    { t: 'Les limites des deux activités et leurs tiers viennent des entretiens, faits à l’appui', c: safe(L => ['TOU', 'SEC'].every(a => limit(L, a) && third(L, a))) },
    { t: 'La panne est jouée : les deux activités reviennent à temps, pour 27 000 € au plus', c: safe(L => played(L, 'TOU', 'SEC') && CRL.biaCost(L) <= 27000) },
    { t: 'Leurs solutions de secours répondent à des limites prouvées et passent les quatre sinistres, pour 26 000 € au plus', c: safe(L => holds(L, 'TOU', 'SEC') && limit(L, 'TOU') && limit(L, 'SEC')) },
    { t: 'La base du mercredi 23 juin est relue en deux heures et demie au plus', c: safe(L => CRL.bkOk(L, 'T')) },
    { t: 'L’audit dit ce qui est tenu et ce qui ne l’est pas, avec une suite pour l’écart', c: safe(L => point(L, 'B1') && point(L, 'B2')) },
    { t: 'Les deux essais répondent à leur question avant le gel, en 36 heures au plus', c: safe(L => shown(L, 'T1', 'T2')) },
    { t: 'La page est envoyée : une décision qui suit les faits, trois phrases vraies et prouvées', c: safe(L => L.rep.sent && L.rep.dec === 'con' && L.rep.st.length === 3 && L.rep.st.every(k => CRL.REP.st[k][1].length && proved(L, 'rep|' + k)) && L.rep.st.includes('lec')) },
    { t: 'Rien n’est promis à Gérard sans fondement, et aucune coupure réelle n’est prévue avant le tournoi', c: safe(L => !L.rep.st.some(k => !CRL.REP.st[k][1].length) && Object.values(L.ex.r).every(x => x.f !== 'ful')) },
  ],
  hints: [
    'Fais les pages dans l’ordre du menu. L’audit donne un résultat dont tu auras besoin pour la page de Gérard.',
    'Deux limites différentes, deux solutions différentes. L’arène est tentante : relis la convention du tournoi avant.',
    'À Saint-Denis, la chaîne de la semaine est rompue. Cherche un autre type de copie, ailleurs. Une complète et une seule autre suffisent.',
    'Accueil : limite 24 h, remise à jour 4 h, reprise 12 h, perte 1 h. Secours : 8 h, 1 h, 4 h, 4 h. Copies immuables du 20 et du 23 juin, clé « février ». Une leçon est à rouvrir, la charge tient. Décision : ouvrir, à une condition.',
  ],
  solutionSteps: [
    'Accueil : limite 24 h (Entretien accueil, ligne 2), remise à jour 4 h (ligne 3), reprise 12 h, perte 1 h, Bracelia (ligne 5). Secours : 8 h (Entretien poste de secours, ligne 2), 1 h (ligne 3), reprise 4 h, perte 4 h, cabinet du Mail (ligne 5). Joue la panne.', 'Secours : accueil sur camion équipé, poste de secours sur machines prêtes à Saint-Denis. Joue les quatre sinistres. Total : 23 000 €.', 'Banc : complète du 20 juin et différentielle du 23 juin, copies immuables, clé « février ».',
    'Audit : « Constater les trois corrections », écart majeur, rouvrir la leçon, Karim. « Mesurer avec les fiches du tournoi », exigence tenue.', 'Essais : bénévoles, pas à pas, lundi 28 juin, Loïc prévenu. Fiches, en parallèle, mercredi 30 juin, responsable et Ondalis prévenus, arrêt à trente minutes d’écart.', 'Page : ouvrir si la sauvegarde du secours est constatée avant le 2 juillet. Phrases : fiches le jour même (Entretien poste de secours, ligne 2), arène (Convention, ligne 1), leçon non appliquée (ta vérification). Envoie.',
  ],
  solve: L => S8(L) }),
];
/* garde : « rien n'est cassé » serait vrai avant même de commencer, et donnerait un faux point d'avance. Il attend donc tous les autres. */
G.LABS.forEach(l => { const o = l.objectives[l.objectives.length - 1], rest = l.objectives.slice(0, -1), c = o.c; o.t = 'À la fin : ' + o.t.charAt(0).toLowerCase() + o.t.slice(1); o.c = L => rest.every(x => x.c(L)) && c(L); });
})(typeof window !== 'undefined' ? window : globalThis);

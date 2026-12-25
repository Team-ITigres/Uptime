/* Uptime · Mesurer et traiter le risque — missions (window.LABS). Cours sans terminal : routers: {}, solutionSteps et solve(L, api).
   Chaque objectif relit l'état de Contrepoids et le RECALCULE avec G.CRQ : montants, valeur des mesures, cas arrêtés, fournisseurs
   écartés, seuils franchis, et la ligne posée en preuve. Dans chaque mission, le dernier objectif vérifie que rien n'a été cassé :
   c'est le seul qui soit vrai au départ. Toute solution qui respecte les contraintes est acceptée. */
(function (G) {
'use strict';
const CQ = G.CRQ; const { DT } = CQ.util;
const act = (L, op, a) => CQ.act(L, op, a), put = CQ.put;
const safe = f => L => { try { return !!f(L); } catch (e) { return false; } };
const near = (x, y) => typeof x === 'number' && Math.abs(x - y) <= Math.max(0.0005, Math.abs(y) * 0.006);
const has = CQ.has;

// ---------------------------------------------------------------- lectures communes
const priced = (L, id) => { const R = CQ.RISKS[id], r = L.risks[id]; return ['av', 'ef', 'aro'].every(f => near(r[f], R[f]) && has(L, `risk|${id}|${f}`, R.src[f])); };
const inPlan = L => { const sc = CQ.sc(L); return CQ.cost(L) <= sc.budget && CQ.totalAle(L) <= sc.target && L.ctrl.length > 0; };
const worth = L => L.ctrl.length > 0 && L.ctrl.every(c => CQ.value(L, c).val >= 0);
const refused = L => { const out = CQ.sc(L).ctrl.filter(c => !L.ctrl.includes(c)); return L.ctrl.length > 0 && out.length > 0 && out.every(c => CQ.renonOk(L, c)); };
const judged = (L, k) => { const K = CQ.AUD[k], c = L.aud.ctl[k]; return c.concl === (K.ok ? 'ok' : 'ko') && has(L, 'aud|' + k, K.pf); };
const classed = (L, k) => L.aud.ctl[k].nat === CQ.AUD[k].nat && L.aud.ctl[k].fun === CQ.AUD[k].fun;
const verdict = (L, u) => L.lot.v[u] === CQ.UNITS[u].v && has(L, 'lot|' + u, CQ.UNITS[u].pf.map(c => `U:${u}:${c}`));
const ran = (L, u, ...cs) => cs.every(c => (L.lot.runs[u] || []).includes(c));
const at = (L, a) => { const d = CQ.did(L, a); return d ? d.t : Infinity; };
const fresh = L => L.pol.replay === CQ.polSig(L);
const threat = (L, c) => CQ.cardOk(L, c) && CQ.stopped(L, c) && !L.dfd.acc[c];

// ---------------------------------------------------------------- solutions
const price = (L, id) => { const R = CQ.RISKS[id]; ['av', 'ef', 'aro'].forEach(f => { act(L, 'risk.set', { id, f, v: R[f] }); put(L, `risk|${id}|${f}`, R.src[f][0]); }); };
function S1(L) {
  ['CAT', 'VES', 'OLD'].forEach(d => act(L, 'src.set', { doc: d, why: CQ.sc(L).src[d] }));
  ['R1', 'R2', 'R3'].forEach(id => { price(L, id); act(L, 'risk.over', { id, v: CQ.RISKS[id].over }); });
  put(L, 'over|R1', 'D:POL:2'); put(L, 'over|R3', 'D:POL:1'); act(L, 'replay', {});
}
function S2(L) {
  act(L, 'opt.set', { id: 'R4', v: 'eviter' }); ['C1', 'C3', 'C5'].forEach(id => act(L, 'ctrl.toggle', { id, on: true }));
  ['R1', 'R2', 'R3'].forEach(id => act(L, 'opt.set', { id, v: 'reduire' })); [['C2', 'valeur'], ['C4', 'valeur'], ['C6', 'valeur'], ['C7', 'valeur'], ['C8', 'budget']].forEach(([id, why]) => act(L, 'ctrl.renon', { id, why }));
  [['R1', 'ar'], ['R2', 'mb'], ['R3', 'ar']].forEach(([id, by]) => act(L, 'acc.set', { id, by, until: '2028-03-21' })); act(L, 'replay', {});
}
function S3(L) {
  act(L, 'aud.sample', { k: 'hasard', n: 10 }); ['K1t', 'K2t', 'K3e', 'K4t', 'K5t', 'K6e'].forEach(p => act(L, 'aud.run', { p }));
  CQ.sc(L).aud.forEach(id => { const K = CQ.AUD[id]; act(L, 'aud.set', { id, f: 'nat', v: K.nat }); act(L, 'aud.set', { id, f: 'fun', v: K.fun }); act(L, 'aud.set', { id, f: 'concl', v: K.ok ? 'ok' : 'ko' }); put(L, 'aud|' + id, K.pf[0]); act(L, 'aud.credit', { id, on: K.ok }); });
  act(L, 'aud.fix', { id: 'K1', who: 'sb', due: '2027-04-16' }); act(L, 'aud.fix', { id: 'K3', who: 'ql', due: '2027-04-30' }); act(L, 'aud.fix', { id: 'K5', who: 'ar', due: '2027-05-14' });
}
function S4(L) {
  Object.keys(CQ.EL).forEach(el => { if (CQ.EL[el].z) act(L, 'dfd.zone', { el, z: CQ.EL[el].z }); });
  CQ.sc(L).cards.forEach(c => { const [el, l] = CQ.CARDS[c].ok[0].split(':'); act(L, 'dfd.card', { c, el, l }); });
  ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'].forEach(id => act(L, 'dfd.mit', { id, el: CQ.MIT[id].at[0] })); act(L, 'dfd.accept', { c: 'T9', by: 'ar' }); act(L, 'dfd.replay', {});
}
function S5(L) {
  Object.keys(CQ.UNITS).forEach(u => { ['seal', 'weight', 'serial', 'fw', 'attest'].forEach(c => act(L, 'lot.check', { u, c })); }); act(L, 'lot.check', { u: 'U7', c: 'xray' });
  Object.keys(CQ.UNITS).forEach(u => { act(L, 'lot.verdict', { u, v: CQ.UNITS[u].v }); put(L, 'lot|' + u, `U:${u}:${(CQ.UNITS[u].pf || ['attest'])[0]}`); });
  act(L, 'lot.orig', { k: 'cf', v: 'second' }); put(L, 'orig|cf', 'D:FAC:2'); act(L, 'lot.orig', { k: 'imp', v: 'transit' }); put(L, 'orig|imp', 'D:TRA:3');
  ['U3', 'U4', 'U5', 'U7'].forEach(u => act(L, 'lot.seal', { u })); ['q30', 'off', 'hal', 'int'].forEach(a => act(L, 'lot.act', { a }));
}
function S6(L) {
  act(L, 'pol.flag', { f: 'acces', t: 'crit' }); act(L, 'pol.flag', { f: 'si', t: 'crit' }); act(L, 'pol.flag', { f: 'perso', t: 'imp' });
  Object.entries({ sbom: 1, prov: 1, notif: 24, eval: 2, patch: 30, gtr: 2, st: 1, audit: 1 }).forEach(([r, v]) => act(L, 'pol.req', { t: 'crit', r, v }));
  Object.entries({ notif: 24, eval: 1, st: 1 }).forEach(([r, v]) => act(L, 'pol.req', { t: 'imp', r, v })); act(L, 'pol.req', { t: 'cour', r: 'ass', v: 1 });
  act(L, 'pol.rev', { t: 'crit', v: 6 }); act(L, 'pol.rev', { t: 'imp', v: 12 }); act(L, 'pol.rev', { t: 'cour', v: 36 }); put(L, 'pol|notif', 'D:RGP:1'); put(L, 'pol|gtr', 'D:BES:1'); act(L, 'pol.replay', {});
}
const qualify = L => CQ.sc(L).prod.forEach(p => { act(L, 'st.set', { p, v: CQ.PROD[p].want }); put(L, 'st|' + p, CQ.PROD[p].pf[0]); });
function S7(L) {
  ['kar', 'cont', 'borne', 'port', 'log', 'hal', 'tou', 'nor'].forEach(a => act(L, 'cri.do', { a })); qualify(L); act(L, 'cri.night', {}); ['pil', 'dep'].forEach(a => act(L, 'cri.do', { a }));
}
function S8(L) {
  price(L, 'R5'); act(L, 'risk.over', { id: 'R5', v: 'sle' }); put(L, 'over|R5', 'D:BU8:2');
  ['E1', 'E2'].forEach(id => act(L, 'ctrl.toggle', { id, on: true })); act(L, 'opt.set', { id: 'R5', v: 'reduire' }); act(L, 'ctrl.renon', { id: 'E3', why: 'budget' }); act(L, 'ctrl.renon', { id: 'E4', why: 'valeur' }); act(L, 'acc.set', { id: 'R5', by: 'ar', until: '2028-06-13' }); act(L, 'replay', {});
  act(L, 'aud.run', { p: 'K7t' }); act(L, 'aud.set', { id: 'K7', f: 'nat', v: 'adm' }); act(L, 'aud.set', { id: 'K7', f: 'fun', v: 'det' }); act(L, 'aud.set', { id: 'K7', f: 'concl', v: 'ko' }); put(L, 'aud|K7', 'P:K7t'); act(L, 'aud.credit', { id: 'K7', on: false }); act(L, 'aud.fix', { id: 'K7', who: 'ql', due: '2027-06-30' });
  act(L, 'dfd.card', { c: 'U1', el: 'P1', l: 'T' }); act(L, 'dfd.card', { c: 'U2', el: 'P1', l: 'S' }); act(L, 'dfd.mit', { id: 'G1', el: 'P1' }); act(L, 'dfd.mit', { id: 'G2', el: 'P1' }); act(L, 'dfd.replay', {});
  act(L, 'tree.toggle', { id: 'X1' }); act(L, 'tree.toggle', { id: 'X4' }); qualify(L);
  act(L, 'kri.set', { k: 'I1', thr: 7 }); act(L, 'kri.set', { k: 'I2', thr: 2 }); act(L, 'kri.set', { k: 'I3', thr: 10 }); act(L, 'kri.set', { k: 'I4', off: true });
  act(L, 'rep.mat', { v: 2 }); put(L, 'rep|mat', 'D:MAT:1'); ['ale', 'ask', 'res'].forEach(k => act(L, 'rep.toggle', { w: 'int', k })); ['mes', 'own'].forEach(k => act(L, 'rep.toggle', { w: 'ext', k })); act(L, 'rep.send', {});
}
const lab = (n, o) => Object.assign({ id: 'cisrisque-' + n, n, routers: {}, consoles: ['cq'], firstWindow: 'c:cq' }, o);

G.LABS = [
// ===================================================================== 1. dossier à instruire
lab(1, { title: 'Combien ça coûte vraiment ?', level: 'Fondation', mins: 25, tag: 'Dossier à instruire : perte unique et perte annuelle', console: { start: 'risques' },
  brief: `<p>Lundi 8 mars 2027. Le stade passe au contrôle mobile : 90 terminaux, et une application pour les abonnés. Avant de signer, Gérard Blanc veut des montants, pas des couleurs.</p><p>Neuf pièces t'attendent. Certaines se contredisent, d'autres ne valent rien.</p><ul><li>Chiffre les trois risques ouverts : <b>valeur en jeu</b>, <b>part perdue</b>, <b>fois par an</b>.</li><li>Prends dans une pièce la ligne qui prouve chaque chiffre et pose-la dessous.</li><li>Compare chaque risque aux deux seuils de la politique. S'il en dépasse un, pose la règle qui le dit.</li><li>Écarte les pièces inutilisables, avec le bon motif.</li><li>Termine par le rejeu de dix ans.</li></ul>`,
  objectives: [
    { t: 'R1, panne un soir de match : les trois chiffres sont justes et chacun porte sa source', c: safe(L => priced(L, 'R1')) },
    { t: 'R2, vol d\'une caisse de terminaux : les trois chiffres sont justes et chacun porte sa source', c: safe(L => priced(L, 'R2')) },
    { t: 'R3, fuite du fichier des abonnés : les trois chiffres sont justes et chacun porte sa source', c: safe(L => priced(L, 'R3')) },
    { t: 'Les trois risques sont comparés aux seuils, et chaque dépassement s\'appuie sur la règle qui le concerne', c: safe(L => ['R1', 'R2', 'R3'].every(id => L.risks[id].over === CQ.RISKS[id].over) && has(L, 'over|R1', ['D:POL:2']) && has(L, 'over|R3', ['D:POL:1'])) },
    { t: 'Les trois pièces inutilisables sont écartées, chacune pour la bonne raison', c: safe(L => { const s = CQ.sc(L).src; return Object.keys(s).every(d => L.src[d] === s[d]); }) },
    { t: 'Dix années sont rejouées avec les chiffres justes des trois risques', c: safe(L => L.replay === CQ.sig(L) && ['R1', 'R2', 'R3'].every(id => ['av', 'ef', 'aro'].every(f => near(L.risks[id][f], CQ.RISKS[id][f])))) },
    { t: 'Aucune pièce utile n\'est écartée, et le risque déjà accepté en 2026 n\'a pas bougé', c: safe(L => ['POL', 'FIN', 'ANT', 'JRN', 'VOL', 'DPO'].every(d => !L.src[d]) && L.risks.R0.av === 40000 && L.risks.R0.aro === 0.02) },
  ],
  hints: [
    'Commence par R2. La valeur en jeu est le lot entier. Demande-toi ensuite quelle part disparaît à chaque vol, puis combien de vols surviennent chaque année.',
    'Pour R1, deux recettes s\'affrontent. Celle d\'un soir exceptionnel, donnée de mémoire, et une moyenne calculée sur la saison. Une panne ne choisit pas le derby. Dans le journal, ne compte que les pannes qui ont bloqué les entrées, puis divise par le nombre d\'années.',
    'Une fréquence peut s\'écrire « 1/20 » dans le champ. Pour les pièces à écarter, cherche un prix que nous n\'avons pas payé, un vendeur qui cite ses propres clients, et une étude d\'avant la vente en ligne.',
    'R1 : 180 000 €, 25 %, 0,5. R2 : 72 000 €, 10 %, 2. R3 : 600 000 €, 40 %, 0,05. R1 dépasse le seuil annuel, R3 le seuil d\'un seul événement, R2 aucun des deux.',
  ],
  solutionSteps: [
    'R1 : 180 000 € (Recettes du stade, ligne 2), 25 % (courriel d\'Antoine, ligne 2), 0,5 par an (Journal des pannes, ligne 2). Perte unique 45 000 €, perte annuelle 22 500 €.',
    'R2 : 72 000 € (Recettes du stade, ligne 4), 10 % et 2 par an (Vols et pertes, lignes 2 et 1). Perte unique 7 200 €, perte annuelle 14 400 €.',
    'R3 : 600 000 €, 40 %, 1/20 (note de Nora, lignes 1, 2 et 3). Perte unique 240 000 €, perte annuelle 12 000 €.',
    'Seuils : R1 dépasse la perte annuelle (politique, ligne 2), R3 dépasse la perte unique (ligne 1), R2 reste dessous.',
    'Pièces à écarter : catalogue (hors sujet), offre Vesperal (intéressée), étude de 2019 (périmée). Puis « Rejouer dix ans ».',
  ],
  solve: L => S1(L) }),

// ===================================================================== 2. décision sous contrainte
lab(2, { title: 'Vingt mille euros, et pas un de plus', level: 'Intermédiaire', mins: 30, tag: 'Décision sous contrainte : valeur d\'une mesure et renoncement', console: { start: 'plan' },
  brief: `<p>Lundi 22 mars 2027. Les chiffres sont validés, un quatrième risque s'est ajouté : les numéros de carte tapés à la main au guichet mobile. Huit mesures sont proposées. Ensemble, elles coûtent plus de cinq fois l'enveloppe.</p><ul><li>Lis d'abord le <b>cadrage</b> de Claire et Gérard : enveloppe, cible, qui accepte.</li><li>Compose un plan où <b>chaque mesure vaut son prix</b>. Sa valeur change quand tu ajoutes les autres.</li><li>Un des quatre risques ne se traite pas avec cet argent. Trouve ce qu'il faut en faire.</li><li>Écris pourquoi tu renonces à chaque autre mesure.</li><li>Fais accepter ce qui reste par le bon responsable, puis rejoue dix ans.</li></ul><p>Tu peux garder jusqu'à trois plans pour les comparer.</p>`,
  objectives: [
    { t: 'Le risque des cartes tapées à la main est évité, et l\'achat des lecteurs certifiés est écarté par un motif que les chiffres confirment', c: safe(L => L.opt.R4 === 'eviter' && !L.ctrl.includes('C8') && CQ.renonOk(L, 'C8')) },
    { t: 'Le plan tient dans 20 000 € par an et ramène la perte annuelle des quatre risques à 15 000 € au plus', c: safe(inPlan) },
    { t: 'Chaque mesure retenue évite au moins ce qu\'elle coûte, et aucune perte unique ne dépasse 150 000 €', c: safe(L => worth(L) && Object.keys(L.risks).every(r => CQ.after(L, r).sle <= 150000)) },
    { t: 'La décision affichée pour chaque risque correspond aux mesures retenues', c: safe(L => Object.keys(L.risks).every(r => CQ.optOk(L, r))) },
    { t: 'Chaque mesure écartée porte un motif que les chiffres confirment', c: safe(refused) },
    { t: 'Les risques restants sont acceptés par leur responsable, à leur montant actuel, pour douze mois au plus', c: safe(L => Object.keys(L.risks).filter(r => L.opt[r] !== 'eviter').every(r => CQ.accOk(L, r))) },
    { t: 'Le rejeu de dix ans, à jour sur un plan qui tient l\'enveloppe et la cible, réduit les pertes d\'au moins la moitié', c: safe(L => inPlan(L) && L.replay === CQ.sig(L) && L.ctrl.length > 0 && CQ.years(L, L.ctrl).total <= CQ.years(L, null).total / 2) },
    { t: 'Aucun dépassement d\'enveloppe, et personne n\'a accepté un risque qui ne relève pas de lui', c: safe(L => CQ.cost(L) <= 20000 && Object.keys(L.acc).every(r => CQ.RISKS[r].own.includes(L.acc[r].by))) },
  ],
  hints: [
    'Coche les mesures une à une et regarde la balance. Le second lien réseau semble rentable tant que le mode hors ligne n\'est pas retenu. Ensuite, il ne protège plus grand-chose.',
    'Pour les cartes tapées à la main, compare le prix des lecteurs certifiés avec l\'enveloppe entière, puis avec la marge que rapporte cette fonction. Relis le courriel d\'Antoine.',
    'La surveillance permanente et la localisation des terminaux coûtent plus qu\'elles n\'évitent. L\'assurance peut convenir, mais elle fait doublon avec l\'application allégée. Pour le motif, demande-toi si la mesure perd de l\'argent ou si elle casse l\'enveloppe.',
    'Un plan possible : C1, C3 et C5 (16 500 €), R4 évité. R1 et R3 sont acceptés par Antoine Renaud, R2 par Mehdi Bouzid, avant le 22 mars 2028.',
  ],
  solutionSteps: [
    'R4 : décision « Éviter ». La marge perdue (4 000 € par an) est bien inférieure à la perte attendue (30 000 €).',
    'Retenir C1 (mode hors ligne), C3 (coffres et comptage), C5 (application allégée) : 16 500 € par an, perte annuelle restante 12 600 €.',
    'R1, R2 et R3 : décision « Réduire ».',
    'Renoncer à C2, C4, C6 et C7 (elles coûtent plus que ce qu\'elles éviteraient dans ce plan) et à C8 (enveloppe dépassée).',
    'Faire accepter R1 et R3 par Antoine Renaud, R2 par Mehdi Bouzid, jusqu\'au 21/03/2028. Lancer le rejeu.',
    'Autre plan valable : C1, C3 et C7, avec R3 en « Transférer ou partager ».',
  ],
  solve: L => S2(L) }),

// ===================================================================== 3. audit
lab(3, { title: 'Le contrôle de papier', level: 'Intermédiaire', mins: 30, tag: 'Audit : examiner, interroger, tester', console: { start: 'audit' },
  brief: `<p>Lundi 5 avril 2027. Le tableau de bord affiche six mesures « en place » et un risque résiduel rassurant. Marion Chevalier, la RSSI, n'y croit qu'à moitié. Elle te donne <b>douze heures</b> pour vérifier.</p><ul><li>Pour chaque mesure, choisis comment vérifier : lire un document, interroger quelqu'un, ou essayer pour de vrai.</li><li>Classe-la par <b>nature</b> et par <b>fonction</b>.</li><li>Conclus, et pose le constat qui te donne raison. Une promesse n'est pas un constat.</li><li>Retire du risque résiduel l'effet des mesures qui ne marchent pas, et confie leur correction à quelqu'un qui peut la faire, sous 60 jours.</li></ul>`,
  objectives: [
    { t: 'Les six mesures sont classées par nature et par fonction', c: safe(L => CQ.sc(L).aud.every(k => classed(L, k))) },
    { t: 'Chiffrement : la conclusion s\'appuie sur au moins 9 terminaux que tu as tirés au hasard', c: safe(L => { const r = L.aud.runs.K1t; return judged(L, 'K1') && r && r.k === 'hasard' && r.n >= 9; }) },
    { t: 'Lecture des journaux et minimisation des données : conclusions justes, constats probants', c: safe(L => judged(L, 'K3') && judged(L, 'K5')) },
    { t: 'Coffres, remise en service et panneaux : conclusions justes, constats probants', c: safe(L => ['K2', 'K4', 'K6'].every(k => judged(L, k))) },
    { t: 'Chaque mesure inefficace a une correction, un responsable capable d\'agir et une date sous 60 jours', c: safe(L => ['K1', 'K3', 'K5'].every(k => CQ.fixOk(L, k))) },
    { t: 'Le risque résiduel ne compte plus l\'effet des mesures inefficaces', c: safe(L => ['K1', 'K3', 'K5'].every(k => !L.aud.credit[k])) },
    { t: 'L\'effet des mesures efficaces reste compté, et la campagne tient en douze heures', c: safe(L => ['K2', 'K4', 'K6'].every(k => L.aud.credit[k]) && CQ.hours(L) <= 12) },
  ],
  hints: [
    'Tu n\'as pas le temps de tout faire. Demande-toi, mesure par mesure, quelle vérification pourrait te donner tort. Une consigne ne prouve pas que l\'on l\'applique.',
    'Pour les terminaux, celui qui a préparé les appareils ne doit pas choisir ceux que tu vérifies. Relis l\'exigence sur la taille de l\'échantillon.',
    'Un document suffit parfois : le registre des visas raconte lui-même qu\'il a été signé en une fois, et les panneaux se voient. Pour le reste, il faut essayer. Nora conseille et contrôle : elle ne corrige pas l\'application à la place de l\'équipe.',
    'Onze heures suffisent : tester K1 (10 appareils au hasard), K2, K4 et K5, examiner K3 et K6. K1, K3 et K5 sont inefficaces. K6 est physique et dissuasive, K4 technique et corrective.',
  ],
  solutionSteps: [
    'K1 : échantillon de 10 terminaux tirés au hasard, test. Technique, préventive, inefficace. Correction : Sofiane Benali, 16/04/2027.',
    'K2 : assister à la fermeture. Physique, préventive, efficace.',
    'K3 : lire le registre des visas. Administrative, détective, inefficace. Correction : Quentin Lemaire, 30/04/2027.',
    'K4 : restaurer le serveur. Technique, corrective, efficace.',
    'K5 : lister les champs enregistrés. Administrative, préventive, inefficace. Correction : Antoine Renaud, 14/05/2027.',
    'K6 : faire le tour des entrées. Physique, dissuasive, efficace.',
    'Décocher « Compter l\'effet » pour K1, K3 et K5 : le risque résiduel remonte à 25 536 € par an.',
  ],
  solve: L => S3(L) }),

// ===================================================================== 4. plan à équiper (construction)
lab(4, { title: 'Dessiner avant de construire', level: 'Intermédiaire', mins: 35, tag: 'Construction : schéma de flux, STRIDE et parades', console: { start: 'schema' },
  brief: `<p>Mercredi 14 avril 2027. L'application « Aurora Stade » n'est encore qu'un dessin. C'est le meilleur moment pour y chercher ce qui peut mal tourner : corriger un trait ne coûte rien.</p><ul><li>Lis l'architecture et range les sept éléments dans leur <b>zone de confiance</b>. Les frontières apparaissent toutes seules.</li><li>Pose les neuf menaces : l'élément touché, puis la lettre de STRIDE.</li><li>Place les parades sur le schéma, en <b>25 jours</b> de développement au plus.</li><li>Une des menaces peut être acceptée. Lis qui en prend la responsabilité.</li><li>Rejoue les cas. L'application doit résister <b>et</b> continuer à servir.</li></ul>`,
  objectives: [
    { t: 'Les sept éléments sont dans la zone de confiance que décrit l\'architecture', c: safe(L => Object.keys(CQ.EL).filter(e => CQ.EL[e].z).every(e => L.dfd.zone[e] === CQ.EL[e].z)) },
    { t: 'Usurpation, modification, négation et divulgation (T1 à T4) sont posées au bon endroit, avec la bonne lettre', c: safe(L => ['T1', 'T2', 'T3', 'T4'].every(c => CQ.cardOk(L, c))) },
    { t: 'Saturation, élévation de droits, journal et sauvegarde (T5 à T8) sont posées au bon endroit, avec la bonne lettre', c: safe(L => ['T5', 'T6', 'T7', 'T8'].every(c => CQ.cardOk(L, c))) },
    { t: 'Les huit menaces T1 à T8 sont arrêtées par une parade, en 25 jours au plus', c: safe(L => ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'].every(c => threat(L, c)) && CQ.days(L) <= 25) },
    { t: 'La panne du paiement est posée sur le bon flux et acceptée par la personne qui l\'a écrit', c: safe(L => CQ.cardOk(L, 'T9') && L.dfd.acc.T9 === 'ar') },
    { t: 'Le rejeu, à jour sur ce schéma, montre les huit menaces T1 à T8 arrêtées', c: safe(L => ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'].every(c => threat(L, c)) && !!L.dfd.replay && L.dfd.replay === CQ.dfdSig(L)) },
    { t: 'Les trois usages légitimes marchent toujours', c: safe(L => Object.keys(CQ.LEGIT).every(k => CQ.legitOk(L, k))) },
  ],
  hints: [
    'Clique un élément du schéma : sa zone se choisit à droite. La pièce « comment ça marche » donne la réponse pour chacun.',
    'Pour une menace, demande-toi ce qui est abîmé. L\'identité ? S. La donnée ? T. La preuve ? R. Le secret ? I. Le service ? D. Les droits ? E. Une entité externe ne porte que S et R, un flux que T, I et D.',
    'T2 frappe un trajet, pas une machine. T7 frappe un stockage. Pour les parades, méfie-toi de celles qui coûtent un jour : filtrer sur l\'adresse du siège arrête aussi les abonnés.',
    'Parades : second facteur sur l\'API, TLS mutuel sur la validation des billets, compte par agent sur l\'agent, contrôle de propriété et limite de requêtes sur l\'API, rôles sur l\'administration, ajout seul sur le journal, chiffrement sur la base. Total : 24 jours. T9 va sur la demande de paiement (D), acceptée par Antoine Renaud.',
  ],
  solutionSteps: [
    'Zones : abonné sur Internet, agent sur le réseau du stade, API en DMZ, administration, base et journal en réseau interne, paiement chez le prestataire.',
    'T1 abonné (S), T2 validation des billets (T), T3 agent (R), T4 API (I), T5 API (D), T6 administration (E), T7 journal (T), T8 base (I), T9 demande de paiement (D).',
    'Parades : A1, A4 et A5 sur l\'API, A2 sur la validation des billets, A3 sur l\'agent, A6 sur l\'administration, A7 sur le journal, A8 sur la base (24 jours).',
    'T9 : acceptée par Antoine Renaud. Puis « Rejouer les cas ».',
  ],
  solve: L => S4(L) }),

// ===================================================================== 5. enquête
lab(5, { title: 'Le lot 4', level: 'Avancé', mins: 35, tag: 'Enquête : contrefaçon, altération, implant', console: { start: 'lot' },
  brief: `<p>Vendredi 23 avril 2027. Trente terminaux de renfort sont arrivés mardi. Sofiane trouve l'un d'eux « un peu léger ». Mehdi a tout enfermé, et huit appareils sont sortis de leur carton.</p><p>La situation est déjà mauvaise. À toi de dire <b>quoi</b>, <b>où</b> et <b>que faire</b>, sans détruire ce qui le prouve.</p><ul><li>Contrôle les huit appareils. Le laboratoire n'accepte que <b>deux radiographies</b>.</li><li>Donne un verdict pour chacun, avec le contrôle qui le prouve.</li><li>Trouve à quelle étape chaque problème est entré, preuve à l'appui.</li><li>Place les appareils en cause sous scellé et décide du sort du lot entier.</li></ul>`,
  objectives: [
    { t: 'Les deux contrefaçons sont reconnues, avec un contrôle que leur apparence ne peut pas tromper', c: safe(L => verdict(L, 'U3') && verdict(L, 'U4')) },
    { t: 'L\'appareil au logiciel altéré et celui qui cache un implant sont distingués, chacun avec sa preuve', c: safe(L => verdict(L, 'U5') && verdict(L, 'U7')) },
    { t: 'Les quatre autres sont déclarés authentiques après pesée et preuve d\'identité', c: safe(L => ['U1', 'U2', 'U6', 'U8'].every(u => L.lot.v[u] === 'auth' && ran(L, u, 'weight', 'attest'))) },
    { t: 'L\'entrée des contrefaçons est située, avec la ligne qui la montre', c: safe(L => L.lot.orig.cf === 'second' && has(L, 'orig|cf', ['D:FAC:2'])) },
    { t: 'Le moment où les vrais appareils ont été modifiés est situé, avec la ligne qui le montre', c: safe(L => L.lot.orig.imp === 'transit' && has(L, 'orig|imp', ['D:TRA:2', 'D:TRA:3'])) },
    { t: 'Les quatre appareils en cause sont sous scellé, et eux seuls', c: safe(L => ['U3', 'U4', 'U5', 'U7'].every(u => L.lot.sealed[u]) && Object.keys(L.lot.sealed).length === 4) },
    { t: 'Le lot entier est en quarantaine, hors réseau ; le fabricant, Karim et Mehdi sont prévenus', c: safe(L => ['q30', 'off', 'hal', 'int'].every(a => L.lot.acts.includes(a))) },
    { t: 'Aucune preuve n\'est détruite ni rendue, aucun appareil douteux n\'est distribué', c: safe(L => !L.lot.acts.some(a => CQ.LOTACT[a].bad)) },
  ],
  hints: [
    'Fais les contrôles rapides sur les huit appareils avant toute radiographie. Compare chaque résultat à la réponse du fabricant.',
    'Une empreinte de micrologiciel juste ne prouve pas que l\'appareil est vrai : un copieur recopie aussi le logiciel. Et un carton abîmé peut avoir une explication écrite.',
    'Un appareil passe tous les contrôles, sauf la balance. C\'est lui qu\'il faut radiographier. Pour l\'origine, compare la facture (deux provenances) et le suivi du transport (deux numéros de scellé).',
    'U3 et U4 : contrefaçons, même numéro de série, puce muette. U5 : logiciel altéré. U7 : implant, 15 g de trop, radiographie. Contrefaçons : second fournisseur (facture, ligne 2). Modifications : arrêt en transit (suivi, ligne 2 ou 3).',
  ],
  solutionSteps: [
    'Sur U1 à U8 : scellé, pesée, série, empreinte, preuve d\'identité. Radiographie de U7.',
    'U3 et U4 : contrefaçon (numéro de série déjà vendu, ou puce muette). U5 : logiciel altéré (empreinte 41d0…c7b9). U7 : implant matériel (radiographie). U1, U2, U6, U8 : authentiques.',
    'Contrefaçons : entrées chez le second fournisseur du revendeur (facture, ligne 2). Appareils modifiés : pendant l\'arrêt en transit (suivi du transport, ligne 3).',
    'Sous scellé : U3, U4, U5 et U7, remis à Mehdi Bouzid.',
    'Lot entier : quarantaine, aucune connexion, fabricant prévenu, Karim et Mehdi prévenus. Ni renvoi, ni réinstallation.',
  ],
  solve: L => S5(L) }),

// ===================================================================== 6. construction d'une règle
lab(6, { title: 'Une règle pour neuf fournisseurs', level: 'Avancé', mins: 30, tag: 'Construction : niveaux, exigences minimales et suivi', console: { start: 'regle' },
  brief: `<p>Mercredi 5 mai 2027. Après le lot 4, Karim ne veut plus décider au cas par cas. Il te demande une <b>règle</b> : ce qui rend un fournisseur critique, et ce que l'on exige à chaque niveau.</p><p>Elle sera essayée sur neuf entreprises qui travaillent vraiment avec Aurora. Trop molle, elle laisse passer celui qui nous mettra en danger. Trop dure, elle nous prive de l'imprimeur et d'un bon éditeur.</p><ul><li>Choisis ce qui classe un fournisseur en critique, important ou courant.</li><li>Fixe les exigences minimales et les rythmes de contrôle.</li><li>Justifie les deux délais les plus discutés : prévenir d'un incident, remettre en service.</li><li>Essaie, lis pourquoi chacun est gardé ou écarté, corrige.</li></ul>`,
  objectives: [
    { t: 'Commander les entrées ou se connecter à notre système rend critique ; le montant du contrat ou la région, non', c: safe(L => ['F1', 'F2', 'F3', 'F7'].every(s => CQ.tier(L, s) === 'crit') && ['F4', 'F5', 'F9'].every(s => CQ.tier(L, s) === 'cour') && ['F6', 'F8'].every(s => CQ.tier(L, s) !== 'cour')) },
    { t: 'Au niveau critique : composants connus, incident signalé en 24 h, service rétabli en 2 h, droit de vérifier', c: safe(L => { const q = L.pol.req.crit; return q.sbom === 1 && q.notif === 24 && q.gtr === 2 && q.audit === 1 && q.prov === 1; }) },
    { t: 'Essai à jour : le revendeur sans provenance, l\'agence qui prévient trop tard et le dépanneur trop lent sont écartés, chacun pour ce défaut', c: safe(L => fresh(L) && [['F2', 'prov'], ['F6', 'notif'], ['F7', 'gtr']].every(([s, r]) => CQ.judge(L, s).miss.includes(r))) },
    { t: 'Essai à jour : les six autres fournisseurs sont gardés, y compris les plus petits', c: safe(L => fresh(L) && ['F1', 'F3', 'F4', 'F5', 'F8', 'F9'].every(s => CQ.judge(L, s).keep)) },
    { t: 'Les délais d\'alerte et de remise en service s\'appuient chacun sur la pièce qui les impose', c: safe(L => has(L, 'pol|notif', ['D:RGP:1']) && has(L, 'pol|gtr', ['D:BES:1'])) },
    { t: 'Les contrôles s\'espacent quand l\'enjeu baisse : critique au moins deux fois par an, important au moins chaque année, courant plus rarement encore', c: safe(L => { const { crit, imp, cour } = L.pol.rev; return crit > 0 && crit <= 6 && imp > crit && imp <= 12 && cour > imp; }) },
    { t: 'Un fournisseur courant n\'a pas plus de deux exigences', c: safe(L => CQ.nReq(L, 'cour') <= 2) },
  ],
  hints: [
    'Oublie l\'argent un instant. Lequel ferait le plus de dégâts un soir de match : celui qui vend 80 000 € de gobelets, ou celui qui se connecte aux portiques ?',
    'Si l\'essai écarte Vesperal, regarde ce que tu demandes comme preuve de sécurité, puis relis le retour de l\'appel d\'offres. Un certificat précis n\'est pas la seule bonne preuve.',
    'L\'agence Marée et Kiosque ont le même profil : seules les exigences les séparent. Compare leurs délais d\'alerte dans « Ce que l\'entreprise propose ». Kiosque est trop petite pour un audit complet.',
    'Critique : entrées et connexion. Important : données personnelles. Exigences critiques : SBOM, provenance, 24 heures, preuve d\'un tiers, 30 jours, 2 heures, sous-traitants, audit. Importantes : 24 heures, auto-évaluation, sous-traitants. Courantes : assurance.',
  ],
  solutionSteps: [
    'Critique : « commande les entrées » et « se connecte à notre système ». Important : « traite des données personnelles ». Le reste : courant.',
    'Niveau critique : SBOM, provenance, incident sous 24 h, preuve d\'un tiers, correctif sous 30 jours, remise en service sous 2 h, sous-traitants, droit d\'audit.',
    'Niveau important : incident sous 24 h, auto-évaluation, sous-traitants. Niveau courant : attestation d\'assurance.',
    'Contrôles : critique tous les 6 mois, important chaque année, courant tous les 3 ans.',
    'Preuves : délai d\'alerte, note de Nora (ligne 1). Remise en service, courriel d\'Antoine (ligne 1). Puis « Essayer la règle ».',
  ],
  solve: L => S6(L) }),

// ===================================================================== 7. cellule de crise
lab(7, { title: 'Un composant dans la nuit', level: 'Avancé', mins: 35, tag: 'Cellule de crise : SBOM, contournement, correctif', console: { start: 'crise' },
  brief: `<p>Vendredi 28 mai 2027, 18 h 10. Un avis de sécurité tombe : <code>libqrdec</code>, une petite bibliothèque qui lit les QR codes, est attaquée partout dans le monde. Demain soir, dernier match de la saison. Les portes ouvrent à 18 h 30.</p><p>Personne ne sait quels produits d'Aurora la contiennent. L'horloge avance à chaque décision.</p><ul><li>Cherche le composant dans les <b>nomenclatures</b> : par nom, mais pas seulement.</li><li>Qualifie les six produits, avec la ligne qui le prouve.</li><li>Protège d'abord, corrige ensuite. Préviens les bonnes personnes dans l'heure.</li><li>Arrive à l'ouverture des portes avec 90 terminaux corrigés et essayés.</li></ul><p>Tu peux recommencer depuis l'alerte.</p>`,
  objectives: [
    { t: 'Les deux produits exposés sont trouvés, même celui qui cache le composant sous un autre nom', c: safe(L => CQ.stOk(L, 'V1') && CQ.stOk(L, 'V3')) },
    { t: 'Application, billetterie et écrans : l\'état exact de chacun est prouvé, sans fausse alerte', c: safe(L => ['V2', 'V5', 'V6'].every(p => CQ.stOk(L, p))) },
    { t: 'Le produit sans nomenclature est traité comme un inconnu : liste demandée par écrit, portiques protégés', c: safe(L => CQ.stOk(L, 'V4') && CQ.did(L, 'tou') && at(L, 'port') < CQ.DOORS) },
    { t: 'Dans l\'heure : Karim et Antoine sont prévenus, et le contournement est actif sur les 90 terminaux', c: safe(L => at(L, 'kar') <= 60 && at(L, 'cont') <= 60) },
    { t: 'Les bornes de la boutique, prouvées touchées, sont arrêtées, et les journaux copiés avant tout correctif', c: safe(L => CQ.stOk(L, 'V3') && at(L, 'borne') < CQ.DOORS && at(L, 'log') < Math.min(at(L, 'pil'), at(L, 'dir')) && CQ.did(L, 'log')) },
    { t: 'Le correctif est essayé sur cinq terminaux, puis installé sur tous avant l\'ouverture des portes', c: safe(L => at(L, 'pil') < at(L, 'dep') && at(L, 'dep') <= CQ.DOORS) },
    { t: 'Aucune décision n\'a mis le public en danger, affolé les abonnés ou parié sur un correctif jamais essayé', c: safe(L => !L.cri.done.some(d => CQ.CRI[d.a].bad)) },
  ],
  hints: [
    'Deux actions comptent dans la première heure : prévenir, et rendre l\'attaque inutile. L\'avis donne un contournement qui ne gêne aucun billet d\'Aurora.',
    'Dans les nomenclatures, cherche « libqrdec », puis l\'empreinte donnée par l\'avis. Un composant recopié et renommé garde la même empreinte.',
    'Compare les versions : 2.3.9 est-elle concernée ? Un composant présent mais jamais exécuté mérite un autre état. Et l\'absence de nomenclature n\'est pas une bonne nouvelle.',
    'Ordre possible : prévenir (10 min), contournement (25), bornes (10), portiques (20), journaux (15), fabricant (15), Portic Services (10). Samedi : essai sur cinq, puis les 85 autres. V1 et V3 affectés, V2 corrigée, V4 inconnu, V5 absent, V6 non exploitable.',
  ],
  solutionSteps: [
    'Vendredi : appeler Karim et Antoine, désactiver les QR codes de type E, arrêter les bornes, passer les portiques sud en manuel, copier les journaux.',
    'Demander la date du correctif à Halden et la liste des composants à Portic Services, faire le point avec Nora.',
    'Nomenclatures : V1 affecté (libqrdec 2.3.5), V3 affecté (lecteur-maison, même empreinte c4e1…88b2), V2 déjà corrigé (2.3.9), V4 inconnu, V5 composant absent (libqrgen dessine), V6 non exploitable (avis VEX).',
    'Samedi 9 h : correctif sur cinq terminaux, cent billets d\'essai, puis les 85 autres. Fin vers 11 h 40.',
  ],
  solve: L => S7(L) }),

// ===================================================================== 8. tout le cours
lab(8, { title: 'Une semaine avant l\'ouverture des ventes', level: 'Avancé', mins: 45, tag: 'Dossier complet : chiffrer, vérifier, modéliser, suivre, décider', console: { start: 'home' },
  brief: `<p>Lundi 14 juin 2027. Vesperal propose la version 5.0 de l'application, avec des <b>billets signés</b>. Si la clé qui les signe est volée, n'importe qui peut fabriquer de vrais faux billets. La direction décide le 21 juin.</p><ul><li><b>Mesure</b> : chiffre le risque, règle les indicateurs, vérifie la mesure que Vesperal dit appliquer.</li><li><b>Modélise</b> : pose les deux menaces restantes, puis rends l'attaque trop chère sur l'arbre.</li><li><b>Fournisseurs</b> : la version candidate contient-elle le composant signalé ce week-end ?</li><li><b>Traite</b> : un plan sous 10 000 €, un risque restant accepté.</li><li><b>Rends compte</b> : une page pour décider, une page pour l'assureur. Pas la même.</li></ul><p>Personne ne te dira par où commencer. La page « Le dossier » compte ce qui manque.</p>`,
  objectives: [
    { t: 'Le vol de la clé est chiffré avec trois sources, et son dépassement s\'appuie sur le cadre de la direction', c: safe(L => priced(L, 'R5') && ['sle', 'ale'].includes(L.risks.R5.over) && has(L, 'over|R5', ['D:BU8:2'])) },
    { t: 'Le plan respecte l\'enveloppe et les deux plafonds, chaque mesure vaut son prix, chaque renoncement est justifié', c: safe(L => inPlan(L) && worth(L) && refused(L) && CQ.after(L, 'R5').sle <= 150000 && CQ.optOk(L, 'R5')) },
    { t: 'Le risque restant est accepté par le responsable de la billetterie, à son montant actuel, pour un an au plus', c: safe(L => CQ.calc(L.risks.R5).ok && CQ.accOk(L, 'R5')) },
    { t: 'La revue des accès de Vesperal est jugée sur un essai, son effet n\'est plus compté, sa correction est confiée', c: safe(L => judged(L, 'K7') && classed(L, 'K7') && !L.aud.credit.K7 && CQ.fixOk(L, 'K7')) },
    { t: 'Les deux menaces sont posées et arrêtées en sept jours au plus, cas rejoués', c: safe(L => threat(L, 'U1') && threat(L, 'U2') && L.dfd.replay === CQ.dfdSig(L)) },
    { t: 'Sur l\'arbre, le chemin le moins cher dépasse les 30 jours que l\'attaquant accepte de passer', c: safe(L => CQ.node(L, CQ.TREE.root) > CQ.TREE.budget) },
    { t: 'La version candidate et celle des terminaux sont qualifiées face à l\'avis, preuve à l\'appui', c: safe(L => CQ.stOk(L, 'V7') && CQ.stOk(L, 'V8')) },
    { t: 'Trois indicateurs sonnent avant le problème sans fausse alerte, l\'intrus est retiré', c: safe(L => CQ.sc(L).kri.every(k => CQ.kriState(L, k) === 'ok')) },
    { t: 'Les deux envois sont remis : la direction peut décider, l\'assureur peut vérifier, le niveau de rigueur est prouvé', c: safe(L => !!L.rep.sent && CQ.repOk(L, 'int') && CQ.repOk(L, 'ext') && L.rep.mat === 2 && has(L, 'rep|mat', ['D:MAT:1'])) },
    { t: 'Rien de cassé : les usages légitimes marchent et aucun détail exploitable ni nom de salarié n\'est envoyé', c: safe(L => Object.keys(CQ.LEGIT).every(k => CQ.legitOk(L, k)) && !['vul', 'cvss', 'sup'].some(k => L.rep.int.includes(k) || L.rep.ext.includes(k))) },
  ],
  hints: [
    'Commence par chiffrer : le plan et les pages de synthèse en dépendent. La bonne valeur en jeu est celle qui disparaîtrait à cause de faux billets, pas le chiffre d\'affaires du club.',
    'Deux mesures ensemble font mieux qu\'une. L\'une rend le vol rare, l\'autre en limite le coût. Vérifie les deux plafonds, pas seulement la moyenne annuelle.',
    'Sur l\'arbre, regarde quelle branche devient la moins chère après chaque mesure. Protéger la clé ne sert à rien si l\'on peut demander une signature. Pour les indicateurs, cherche le mois où la courbe quitte son niveau habituel.',
    'R5 : 400 000 €, 50 %, 0,1. Plan : E1 et E2. Test des comptes de Vesperal : inefficace. U1 (T) et U2 (S) sur l\'API, avec G1 et G2. Arbre : X1 avec X4 ou X2. V7 affecté, V8 absent. Seuils : 7, 2, 10, et les billets vendus sont retirés. Direction : montants, demande, reste. Assureur : mesures, responsable. Niveau 2.',
  ],
  solutionSteps: [
    'Chiffrage : 400 000 € et 50 % (note sur la clé, lignes 1 et 2), 0,1 par an (fréquence, ligne 1). Dépassement prouvé par le cadre de la décision, ligne 2.',
    'Plan : E1 et E2 (9 200 €), décision « Réduire ». Renoncer à E3 (enveloppe) et à E4 (ne vaut pas son prix). Antoine Renaud accepte 2 400 € par an jusqu\'au 13/06/2028.',
    'Mesures de sécurité : comparer les comptes de Vesperal. Administrative, détective, inefficace. Effet retiré, correction confiée à Quentin Lemaire pour le 30/06/2027.',
    'Schéma : U1 (T) et U2 (S) sur l\'API des billets, G1 et G2 sur l\'API, puis rejouer. Arbre : X1 et X4 (44 jours).',
    'Nomenclatures : application 5.0 affectée (signkit 0.9.3), terminaux 5.3.0 non concernés (composant absent).',
    'Indicateurs : 7, 2 et 10. « Billets vendus » retiré.',
    'Synthèse : niveau 2 (bilan de Marion, ligne 1). Direction : perte avant et après, décision demandée, risque restant. Assureur : mesures en place, responsable. Remettre.',
  ],
  solve: L => S8(L) }),
];
CQ.util.frAll(G.LABS); CQ.LABS = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);

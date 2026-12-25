/* Uptime · Le site, le bâtiment et les personnes — missions (window.LABS). Cours sans terminal : routers: {}, solutionSteps et solve(L, api).
   Chaque objectif relit l'état d'« Enceinte » et le RECALCULE avec G.CST : chemins d'intrusion, sorties, feux, voyages, ordre des gestes,
   et la ligne posée en preuve. Dans chaque mission, le dernier objectif vérifie que rien n'a été cassé : c'est le seul vrai au départ.
   Toute solution qui respecte les contraintes est acceptée ; un plan, une règle ou une enveloppe dépassée échoue au rejeu, avec la raison. */
(function (G) {
'use strict';
const CST = G.CST;
const act = (L, op, a) => CST.act(L, op, a), put = CST.put;
const safe = f => L => { try { return !!f(L); } catch (e) { return false; } };
const proved = (L, key) => CST.has(L, key, CST.valid(L, key));

// ---------------------------------------------------------------- lectures communes
const judged = (L, k) => { const C = CST.CAND[k], x = L.site.c[k]; const risk = k === 'C' ? !!x.risk : x.risk === C.risk || (k === 'D' && x.risk === 'elec' && L.pf['site|D'] === 'D:BAI:3'); return risk && x.dec === C.dec && proved(L, 'site|' + k); };
const mended = (L, w) => L.site.fix[w] === CST.WEAK[w].m && proved(L, 'fix|' + w);
const freshPlan = L => L.plan.run === CST.planSig(L);
/* Un plan qui dépasse l'enveloppe ne sera pas installé : il n'arrête personne. */
const stops = (L, ...ks) => freshPlan(L) && CST.planCost(L) <= CST.sc(L).budget && ks.every(k => CST.INT[k].run(L).ok);
const uses = L => Object.keys(CST.USE).every(k => CST.USE[k].run(L).ok);
const fires = (L, ...ks) => L.fire.run === CST.fireSig(L) && CST.fireCost(L) <= CST.sc(L).fbud && ks.every(k => CST.FIRE[k].run(L)[0]);
const classed = (L, r, c) => L.fire.cls[r] === c && proved(L, 'cls|' + r);
const point = (L, a) => CST.audOk(L, a) && CST.fixOk(L, a);
const hyp = (L, i, h) => L.inq.v[h] === CST.INQ[i].hyp[h].v && proved(L, 'hyp|' + h);
const flaw = (L, i, x) => L.inq.fix[x] === CST.INQ[i].fail[x].m && proved(L, 'def|' + x);
const steps = (L, i) => CST.INQ[i].steps.every((s, k) => proved(L, 'st|' + k));
const freshRule = L => L.trv.run === CST.trvSig(L);
const trips = (L, ...ts) => freshRule(L) && ts.every(t => CST.tripRes(L, t).ok);
const signal = (L, k) => { const x = L.sig[k], S = CST.SIGN[k]; return !!x && x.k === S.k && x.a === S.a && proved(L, 'sig|' + k); };
const at = (L, a) => CST.criAt(L, a);
const clean = L => !CST.criBad(L).length;

// ---------------------------------------------------------------- solutions
function S1(L) {
  act(L, 'src.set', { doc: 'VEN', why: 'int' }); act(L, 'src.set', { doc: 'ETU', why: 'old' });
  Object.keys(CST.CAND).forEach(k => { const C = CST.CAND[k]; act(L, 'site.set', { id: k, f: 'risk', v: C.risk }); act(L, 'site.set', { id: k, f: 'dec', v: C.dec }); put(L, 'site|' + k, C.pf[0]); });
  Object.keys(CST.WEAK).forEach(w => { act(L, 'site.fix', { id: w, v: CST.WEAK[w].m }); put(L, 'fix|' + w, CST.WEAK[w].pf[0]); }); act(L, 'site.run', {});
}
function S2(L) {
  act(L, 'plan.del', { at: 'P16', eq: 'cha' });
  [['sas', 'P6'], ['pan', 'P6'], ['borne', 'P3'], ['pin', 'P9'], ['renf', 'P9'], ['pan', 'P9'], ['dal', 'P15'], ['renf', 'P11'], ['pan', 'P11'], ['cable', 'P2'], ['con', 'P1'], ['bad', 'P7'], ['pan', 'P7']].forEach(([eq, p]) => act(L, 'plan.put', { eq, at: p }));
  ['P6', 'P9'].forEach(p => act(L, 'plan.fail', { at: p, v: 'secure' })); Object.keys(CST.sc(L).sl).forEach(k => put(L, 'sl|' + k, CST.sc(L).sl[k][1][0])); act(L, 'plan.run', {});
}
const inquire = (L, i) => { const I = CST.INQ[i]; I.steps.forEach((s, k) => put(L, 'st|' + k, s[1][0])); Object.keys(I.hyp).forEach(h => { act(L, 'inq.v', { id: h, v: I.hyp[h].v }); put(L, 'hyp|' + h, I.hyp[h].pf[0]); }); Object.keys(I.fail).forEach(x => { act(L, 'inq.fix', { id: x, v: I.fail[x].m }); put(L, 'def|' + x, I.fail[x].pf[0]); }); };
function S3(L) {
  inquire(L, 'I3'); put(L, 'sl|pri', 'D:IMG:4'); [['img', 'exp'], ['img', 'reg']].concat(...['bdg', 'reg'].map(o => ['pho', 'sac', 'sce', 'reg'].map(g => [o, g]))).forEach(([o, g]) => act(L, 'pres.do', { o, g }));
}
const equip = (L, r, det, sup, o = []) => { act(L, 'fire.set', { r, f: 'det', v: det }); act(L, 'fire.set', { r, f: 'sup', v: sup }); o.forEach(v => act(L, 'fire.set', { r, f: 'opt', v })); };
function S4(L) {
  [['E1', 'C'], ['TEC', 'B'], ['ARC', 'A'], ['BUR', 'A']].forEach(([r, v]) => { act(L, 'fire.cls', { r, v }); put(L, 'cls|' + r, CST.valid(L, 'cls|' + r)[0]); });
  equip(L, 'E1', 'asp', 'pre'); equip(L, 'TEC', 'th', 'mou'); equip(L, 'ARC', 'opt', 'eau', ['cof']); equip(L, 'BUR', 'opt', 'ext'); put(L, 'cof', 'D:BAN:1');
  act(L, 'fire.ren', { f: 'room', v: 'BUR' }); act(L, 'fire.ren', { f: 'by', v: 'mb' }); put(L, 'ren|why', 'D:FEN:2'); put(L, 'ren|who', 'D:FAC:1'); act(L, 'fire.run', {});
}
const audit = (L, a, who) => { const A = CST.AUD[a], c = A.pf[0]; act(L, 'aud.run', { k: c }); act(L, 'aud.set', { id: a, f: 'v', v: A.ok ? 'ok' : 'ko' }); put(L, 'aud|' + a, 'R:' + c); if (!A.ok) { act(L, 'aud.set', { id: a, f: 'g', v: A.g }); act(L, 'aud.set', { id: a, f: 'act', v: A.act }); act(L, 'aud.set', { id: a, f: 'who', v: who }); } };
function S5(L) { audit(L, 'A1', 'ql'); audit(L, 'A2'); audit(L, 'A3', 'sb'); audit(L, 'A4', 'sb'); audit(L, 'A5', 'mc'); audit(L, 'A6'); audit(L, 'A7', 'mb'); }
function S6(L) {
  Object.entries({ dest: 3, don: 2, dur: 2 }).forEach(([k, v]) => act(L, 'trv.flag', { k, v }));
  const M = { 1: ['num', 'chif'], 2: ['num', 'chif', 'itin', 'disc', 'ass'], 3: ['num', 'chif', 'itin', 'disc', 'ass', 'bri', 'droi', 'ded', 'phr', 'ret'] }; [1, 2, 3].forEach(l => M[l].forEach(k => act(L, 'trv.m', { l, k })));
  Object.keys(CST.sc(L).sl).forEach(k => put(L, 'sl|' + k, CST.valid(L, 'sl|' + k)[0])); act(L, 'trv.run', {});
  Object.keys(CST.SIGN).forEach(k => { act(L, 'sig.set', { id: k, f: 'k', v: CST.SIGN[k].k }); act(L, 'sig.set', { id: k, f: 'a', v: CST.SIGN[k].a }); put(L, 'sig|' + k, CST.SIGN[k].pf[0]); });
}
function S7(L) {
  ['phr', 'pol', 'per'].forEach(a => act(L, 'cri.do', { a })); while (L.cri.t < 6) act(L, 'cri.wait', {}); ['fum', 'pom', 'eva', 'cou', 'com', 'man', 'sou', 'sce', 'dir'].forEach(a => act(L, 'cri.do', { a }));
  act(L, 'cri.ren', { k: 'arg' }); act(L, 'cri.ren', { k: 'e1' }); ['phr', 'arg', 'man', 'e1'].forEach(k => put(L, 'cri|' + k, CST.valid(L, 'cri|' + k)[0]));
}
function S8(L) {
  act(L, 'plan.del', { at: 'P16', eq: 'cha' }); act(L, 'plan.del', { at: 'BUR', eq: 'cam' }); act(L, 'plan.put', { at: 'P15', eq: 'dal' }); act(L, 'plan.put', { at: 'P1', eq: 'con' }); ['P9', 'P6'].forEach(p => act(L, 'plan.fail', { at: p, v: 'secure' })); act(L, 'plan.run', {});
  audit(L, 'B1'); audit(L, 'B2', 'mb'); audit(L, 'B3'); inquire(L, 'I8');
  Object.entries({ dest: 3, don: 2, dur: 2 }).forEach(([k, v]) => act(L, 'trv.flag', { k, v })); ['droi', 'ded', 'phr', 'ret'].forEach(k => act(L, 'trv.m', { l: 3, k })); act(L, 'trv.run', {});
  ['ala', 'sec'].forEach(a => act(L, 'cri.do', { a })); act(L, 'cri.do', { a: 'gui' }); act(L, 'cri.do', { a: 'pmr' }); ['com', 'don', 'rep'].forEach(a => act(L, 'cri.do', { a }));
  act(L, 'rep.dec', { v: 'apr' }); [['chn', 'D:TRA:4'], ['absn', 'R:B2b'], ['sce', 'D:REG:3']].forEach(([k, r]) => { act(L, 'rep.st', { k }); put(L, 'rep|' + k, r); }); act(L, 'rep.send', {});
}
const lab = (n, o) => Object.assign({ id: 'cissite-' + n, n, routers: {}, consoles: ['ec'], firstWindow: 'c:ec' }, o);

G.LABS = [
// ===================================================================== 1. dossier à instruire
lab(1, { title: 'Quatre adresses', level: 'Fondation', mins: 25, tag: 'Dossier à instruire : choisir un site', console: { start: 'sites' },
  brief: `<p>Lundi 11 janvier 2027. Le local technique du stade est trop petit. Aurora cherche une adresse pour une salle serveurs, les bandes de sauvegarde, un local des preuves et quelques bureaux.</p><p>Quatre adresses sont sur la table. Dix pièces les décrivent. Toutes ne disent pas la vérité.</p><ul><li>Pour chaque adresse : le <b>danger</b> qui pèse le plus, ta <b>décision</b>, et le <b>fait</b> qui la prouve.</li><li>Dans les pièces, écarte celles auxquelles on ne peut pas se fier, avec le bon motif.</li><li>Corrige les <b>quatre faiblesses</b> du site retenu.</li><li>Joue trente ans d'événements.</li></ul>`,
  objectives: [
    { t: 'La Halle des Quais est écartée, avec le danger et la source officielle qui le montrent', c: safe(L => judged(L, 'A')) },
    { t: 'La rue des Fondeurs est écartée, avec le danger et le fait qui le montrent', c: safe(L => judged(L, 'B')) },
    { t: 'La Tour Médiane est écartée, avec le danger et la clause qui le montrent', c: safe(L => judged(L, 'D')) },
    { t: 'Le site retenu l\'est sous conditions, et ses quatre faiblesses ont chacune une mesure efficace et un constat', c: safe(L => judged(L, 'C') && Object.keys(CST.WEAK).every(w => mended(L, w))) },
    { t: 'Les deux pièces auxquelles on ne peut pas se fier sont écartées, chacune pour la bonne raison', c: safe(L => L.src.VEN === 'int' && L.src.ETU === 'old') },
    { t: 'Trente ans sont joués avec ces choix, sans arrêt ni blessé', c: safe(L => { const k = CST.kept(L); return k.length === 1 && L.site.run === CST.siteSig(L) && CST.siteRes(L).every(e => !e.hit); }) },
    { t: 'Une seule adresse est retenue au plus, et aucune pièce utile n\'est écartée', c: safe(L => CST.kept(L).length <= 1 && Object.keys(L.src).every(d => d === 'VEN' || d === 'ETU')) },
  ],
  hints: [
    'Lis d\'abord « Ce que le futur site doit garantir ». La dernière ligne change tout : un défaut que l\'on peut corriger n\'élimine pas un site. Cherche donc ce que l\'on ne pourra jamais corriger.',
    'Deux pièces parlent de l\'eau à la Halle des Quais et se contredisent. Demande-toi qui les a écrites, et ce que chacun y gagne. Même question pour une étude très sévère : de quand date-t-elle ?',
    'Le site retenu a quatre faiblesses, une par ligne de la visite. Pour l\'énergie, deux solutions se ressemblent : le gestionnaire du réseau explique ce qui les sépare.',
    'Halle des Quais : inondation, carte officielle. Rue des Fondeurs : voisinage, fiche des riverains. Tour Médiane : lieu que nous ne maîtrisons pas, bail. Bâtiment Est : sous conditions, avec un autre tracé électrique, la conduite déviée, l\'enseigne retirée et la voie des secours libérée.',
  ],
  solutionSteps: [
    'Pièces, « Halle des Quais, un lieu d\'exception » : son auteur a intérêt à nous convaincre. « Étude de sûreté du quartier, 2014 » : elle décrit un lieu qui a changé.',
    'Halle des Quais : Inondation, Écarter, preuve « Carte officielle des risques », ligne 1.', 'Rue des Fondeurs : Voisinage dangereux, Écarter, preuve « Fiche d\'information des riverains », ligne 2.', 'Tour Médiane : Lieu que nous ne maîtrisons pas, Écarter, preuve « Projet de bail », ligne 1.',
    'Bâtiment Est : Énergie sans secours, Retenir sous conditions, preuve « Visite du bâtiment Est », ligne 1.', 'Faiblesses : deuxième arrivée par un autre tracé (Possibilités de raccordement, ligne 1) ; conduite déviée (Visite, ligne 2) ; enseigne retirée (ligne 3) ; voie des secours libérée (ligne 4).', 'Clique « Jouer trente ans ».',
  ],
  solve: L => S1(L) }),

// ===================================================================== 2. plan à équiper
lab(2, { title: 'Quatre minutes à gagner', level: 'Intermédiaire', mins: 35, tag: 'Plan à équiper : clôture, portes, alarmes et sorties', console: { start: 'plan' },
  brief: `<p>Lundi 1er février 2027. Le bâtiment Est est choisi. Il reste à l'équiper, avec 58 000 €.</p><p>Mehdi a chronométré ses agents : <b>quatre minutes</b> entre l'alerte et leur arrivée. Un intrus doit donc perdre au moins quatre minutes <b>après</b> avoir été repéré.</p><ul><li>Prends un équipement, pose-le sur le plan, puis lance les <b>essais</b>.</li><li>Arrête sept intrusions, sans gêner cinq usages.</li><li>La page <b>Points faibles</b> montre par où il passerait.</li><li>Regarde ce qui est <b>déjà</b> en place : tout n'est pas bon.</li><li>Relie tes choix aux phrases qui les imposent.</li></ul>`,
  objectives: [
    { t: 'Le cambrioleur est rejoint avant de repartir, vers la salle E1 comme vers les preuves', c: safe(L => stops(L, 'N1', 'N2')) },
    { t: 'Le suiveur et le porteur d\'un badge volé n\'atteignent pas la salle E1', c: safe(L => stops(L, 'J1', 'J2')) },
    { t: 'La voiture lancée et le faux livreur sont arrêtés', c: safe(L => stops(L, 'V1', 'J3')) },
    { t: 'Courant coupé, la salle E1 reste fermée aux intrus, et l\'on en sort toujours en poussant la porte', c: safe(L => stops(L, 'C1') && !!CST.exitFrom(L, 'E1')) },
    { t: 'Les cinq usages tiennent sur un plan essayé qui arrête au moins cinq intrusions', c: safe(L => uses(L) && Object.keys(CST.INT).filter(k => stops(L, k)).length >= 5) },
    { t: 'Les quatre exigences qui guident le plan sont reliées à leur phrase', c: safe(L => ['resp', 'pomp', 'sort', 'bur'].every(k => proved(L, 'sl|' + k))) },
    { t: 'L\'enveloppe de 58 000 € est respectée, et rien d\'utile n\'a été retiré', c: safe(L => CST.planCost(L) <= 58000 && ['bad', 'con', 'pan'].every(e => CST.hasEq(L, 'P3', e)) && ['pan', 'con'].every(e => CST.hasEq(L, 'P16', e))) },
  ],
  hints: [
    'Commence par la sortie de secours. Regarde ce que l\'ancien locataire y a laissé, et relis ce que demandent Amandine et Mehdi.',
    'Une détection vaut par le temps qui la suit. Fais partir l\'alerte dans la cour, pour les deux façons d\'y entrer, puis renforce ce que tous les chemins ont en commun : la porte de E1. Et regarde au-dessus.',
    'Un suiveur se moque des serrures : il lui faut une porte qui ne laisse passer qu\'une personne. Un badge volé se moque du sas : il lui faut un second facteur. Pour la coupure de courant, choisis ce que fait chaque verrou, et vérifie que l\'on peut toujours sortir.',
    'Retire la chaîne. Portail : contact. Clôture : détection. Entrée : bornes. Accueil-couloir : sas. Livraisons-couloir : badge et sortie libre. E1 : badge et code, porte renforcée, sortie libre, verrou fermé sans courant ; cloison jusqu\'à la dalle. Preuves : porte renforcée et sortie libre. Il faut aussi que la porte accueil-couloir reste verrouillée sans courant.',
  ],
  solutionSteps: [
    'Sortie de secours du couloir : retire « Chaîne et cadenas ».', 'Portail : contact d\'ouverture. Clôture : détection sur la clôture. Entrée du public : bornes anti-véhicule.', 'Porte accueil-couloir : sas à deux portes et sortie libre, verrou « fail secure ».',
    'Porte livraisons-couloir : lecteur de badge et sortie libre.', 'Porte de la salle E1 : badge et code, porte pleine et serrure renforcée, sortie libre, verrou « fail secure ». Faux plafond : cloison montée jusqu\'à la dalle.', 'Porte des preuves : porte pleine et serrure renforcée, sortie libre.',
    'Exigences : Essais d\'intervention, ligne 1 ; Ce qui doit continuer à marcher, lignes 1 et 3 ; Avis sur les caméras, ligne 2.', 'Essais du plan : « Lancer les essais ». Total : 56 400 €.',
  ],
  solve: L => S2(L) }),

// ===================================================================== 3. enquête
lab(3, { title: 'Le disque du local de brassage', level: 'Intermédiaire', mins: 30, tag: 'Enquête : traces, preuves et hypothèses', console: { start: 'traces' },
  brief: `<p>Vendredi 9 avril 2027, 17 h 40. Un disque a disparu hier soir du local de brassage. Il contient les droits de 212 badges.</p><p>Le journal donne un nom. Marion te demande de ne pas t'arrêter là.</p><ul><li>Dans <b>Frise des traces</b>, compare les sources. Dans <b>Enquête</b>, date six moments, chacun par une ligne.</li><li>Juge les trois hypothèses. Écris ce que l'on sait, pas ce que l'on croit.</li><li>Dans <b>Conservation</b>, mets à l'abri trois éléments. L'un d'eux n'attendra pas : dis pourquoi.</li><li>Trouve les trois défauts qui ont rendu ce vol possible, et corrige-les.</li></ul>`,
  objectives: [
    { t: 'Les six moments de la soirée sont datés, chacun par une trace', c: safe(L => steps(L, 'I3')) },
    { t: 'Les deux hypothèses que les faits contredisent sont écartées, avec le fait qui le dit', c: safe(L => hyp(L, 'I3', 'H1') && hyp(L, 'I3', 'H2')) },
    { t: 'L\'hypothèse qui reste porte le bon degré de certitude, avec sa trace et deux moments datés qui la soutiennent', c: safe(L => hyp(L, 'I3', 'H3') && proved(L, 'st|2') && proved(L, 'st|3')) },
    { t: 'Les images sont exportées avant leur effacement, puis inscrites au registre, et cette priorité est justifiée', c: safe(L => CST.presDone(L, 'img') && proved(L, 'sl|pri')) },
    { t: 'Le badge et la page du registre sont conservés, sans geste oublié ni inversé', c: safe(L => CST.presDone(L, 'bdg') && CST.presDone(L, 'reg')) },
    { t: 'Les trois défauts ont chacun leur correction et la trace qui les montre', c: safe(L => ['X1', 'X2', 'X3'].every(x => flaw(L, 'I3', x))) },
    { t: 'Aucune personne n\'est déclarée coupable, et aucune sanction ne tient lieu de correction', c: safe(L => !Object.values(L.inq.v).includes('ok') && !Object.values(L.inq.fix).includes('san')) },
  ],
  hints: [
    'Commence par Conservation : une seule des trois pièces disparaît ce soir, et son export dure longtemps. Le reste peut attendre une heure.',
    'Le journal dit « badge 0417 ». Il ne dit pas qui le tenait. Cherche où se trouvait la titulaire cette semaine-là, puis ce qu\'elle a écrit à l\'accueil.',
    'Compare le registre des visiteurs et les images, à une minute près. Un départ signé n\'est pas toujours un départ. Pour un objet, la consigne de Marion donne l\'ordre des gestes.',
    'Ordre : visiteur (14 h 02), départ signé (17 h 25), retour derrière une salariée (17 h 26), porte du brassage (18 h 47), sortie de secours (18 h 58), alarme acquittée (18 h 59). La titulaire et l\'effraction sont écartées. Le visiteur est probable, pas établi : personne ne l\'a vu dans le local.',
  ],
  solutionSteps: [
    'Conservation : images, exporter puis inscrire au registre. Badge, puis page du registre : photographier, sac, scellé, registre. Priorité justifiée par « Images de l\'accueil », ligne 4.', 'Moments : Journal des badges, ligne 1 ; Registre des visiteurs, ligne 3 ; Images, ligne 2 ; Journal des badges, lignes 3 et 4 ; Main courante, ligne 2.',
    'Ludivine Carpentier : Écartée (Planning, ligne 1). Intrus de nuit : Écartée (Constat, ligne 1). Visiteur V-31 : Probable, à confirmer (Images, ligne 2).', 'Badges : bloquer dès la perte (Badge perdu, ligne 1). Visiteurs : accompagner jusqu\'à la sortie (Registre, ligne 2). Alarmes : lever le doute sur place (Main courante, ligne 2).',
  ],
  solve: L => S3(L) }),

// ===================================================================== 4. décision sous contrainte
lab(4, { title: 'Huit feux et une enveloppe', level: 'Intermédiaire', mins: 35, tag: 'Décision sous contrainte : incendie et renoncement', console: { start: 'feu' },
  brief: `<p>Lundi 12 avril 2027. Les serveurs arrivent dans un mois. Il faut protéger quatre pièces du feu, avec <b>52 000 €</b>. Tout protéger de la même façon coûterait plus.</p><ul><li>Dis ce qui brûle dans chaque pièce : la <b>classe de feu</b>, et la ligne qui le montre.</li><li>Choisis pour chacune ce qui <b>détecte</b> et ce qui <b>éteint</b>.</li><li>Allume les huit feux et lis ce qui arrive, aux gens d'abord.</li><li>Tu ne pourras pas tout couvrir. Écris <b>à quoi tu renonces</b>, pourquoi c'est supportable, et qui a le droit de l'accepter.</li></ul>`,
  objectives: [
    { t: 'Les quatre pièces ont leur classe de feu, avec la ligne de l\'inventaire qui la justifie', c: safe(L => classed(L, 'E1', 'C') && classed(L, 'TEC', 'B') && classed(L, 'ARC', 'A') && classed(L, 'BUR', 'A')) },
    { t: 'Salle E1 : le câble qui couve, la tête arrachée et le technicien présent finissent bien', c: safe(L => fires(L, 'F1', 'F2', 'F3')) },
    { t: 'Local énergie : le gazole est éteint, et l\'essai du groupe ne déclenche pas l\'alarme', c: safe(L => fires(L, 'F4', 'F5')) },
    { t: 'Supports : les bandes se relisent après le feu, et leur limite est prouvée par la notice', c: safe(L => fires(L, 'F6') && proved(L, 'cof')) },
    { t: 'Le renoncement est écrit : la bonne pièce, la raison, la personne et son droit d\'accepter', c: safe(L => { const r = L.fire.ren; return r.room === 'BUR' && r.by === 'mb' && proved(L, 'ren|why') && proved(L, 'ren|who') && !(CST.SUP[L.fire.r.BUR.sup] || {}).auto; }) },
    { t: 'Les essais sont à jour, sept feux sur huit finissent bien, et le total tient dans 52 000 €', c: safe(L => L.fire.run === CST.fireSig(L) && CST.fireRes(L).filter(x => x.ok).length >= 7 && CST.fireCost(L) <= 52000) },
    { t: 'Aucun gaz n\'est prévu là où des gens travaillent toute la journée, et aucun CO2 dans la salle E1', c: safe(L => !(CST.SUP[L.fire.r.BUR.sup] || {}).gas && L.fire.r.E1.sup !== 'co2') },
  ],
  hints: [
    'L\'inventaire dit ce qui brûle. Attention à la lettre C : dans le classement américain, elle désigne un équipement sous tension.',
    'Pour chaque pièce, pose deux questions : qui est là, et que craint ce que l\'on protège ? Une bande craint la chaleur et l\'eau. Un groupe électrogène fume chaque mois, sans feu.',
    'Additionne avant de renoncer. Une seule pièce n\'a ni machine, ni original, ni personne la nuit. Relis la délégation de Gérard : jusqu\'à quel montant, et à quelle condition ?',
    'E1 : aspiration et préaction. Énergie : chaleur et mousse. Supports : optique, sprinkleurs sous eau et coffre pour supports informatiques. Bureaux : optique et extincteurs. On renonce à l\'extinction automatique des bureaux : mobilier assuré, 60 000 € au pire, accepté par Mehdi Bouzid.',
  ],
  solutionSteps: [
    'Classes : E1 en C, énergie en B, supports en A, bureaux en A. Preuves : « Ce que contient chaque pièce », lignes 1, 2, 3 et 4.', 'E1 : détection par aspiration, préaction à double condition.', 'Énergie : détecteur de chaleur, mousse.', 'Supports : détecteur optique, sprinkleurs sous eau, coffre pour supports informatiques. Limite : « Notice des bandes », ligne 1.', 'Bureaux : détecteur optique, extincteurs adaptés.',
    'Renoncement : Bureaux, accepté par Mehdi Bouzid. Raison : « Enveloppe », ligne 2. Droit : « Qui peut accepter un risque », ligne 1.', 'Clique « Allumer les huit feux ». Total : 48 700 €.',
  ],
  solve: L => S4(L) }),

// ===================================================================== 5. audit
lab(5, { title: 'La ronde de Coline', level: 'Avancé', mins: 35, tag: 'Audit : exigences, essais et constats', console: { start: 'ronde' },
  brief: `<p>Lundi 3 mai 2027. Les serveurs sont en place, en essai. Coline Astier, de l'audit interne, t'envoie faire sa ronde : sept exigences, <b>180 minutes</b>, pas de seconde visite.</p><ul><li>Chaque point propose plusieurs vérifications, chacune avec sa durée. Tu ne peux pas toutes les faire.</li><li>Conclus sur ce que tu as <b>vu ou essayé</b>, et pose le résultat en preuve.</li><li>Pour chaque écart : une gravité, une correction, un responsable.</li><li>Un point conforme reste conforme. N'invente pas d'écart.</li></ul>`,
  objectives: [
    { t: 'Onduleur : la conclusion, sa preuve, sa gravité, sa correction et son responsable se tiennent', c: safe(L => point(L, 'A1')) },
    { t: 'Air de la salle E1 : la conclusion, sa preuve, sa gravité, sa correction et son responsable se tiennent', c: safe(L => point(L, 'A3')) },
    { t: 'Local de brassage : la conclusion, sa preuve et la suite donnée se tiennent', c: safe(L => point(L, 'A4')) },
    { t: 'Coffre des bandes : la conclusion, sa preuve et la suite donnée se tiennent', c: safe(L => point(L, 'A5')) },
    { t: 'Vanne d\'eau : la conclusion, sa preuve et la suite donnée se tiennent', c: safe(L => point(L, 'A7')) },
    { t: 'Groupe électrogène et local des preuves : ta conclusion s\'appuie sur un essai ou un comptage', c: safe(L => point(L, 'A2') && point(L, 'A6')) },
    { t: 'Aucune correction n\'est réclamée sur un point conforme, et la ronde tient en 180 minutes', c: safe(L => ['A2', 'A6'].every(a => L.aud.c[a].v !== 'ko') && CST.audTime(L) <= 180) },
  ],
  hints: [
    'Une fiche dit ce qui était prévu. Une personne dit ce qu\'elle croit. Demande-toi, pour chaque exigence, quel geste pourrait te donner tort.',
    'Le temps est compté : l\'essai de coupure sert à deux points à la fois, l\'onduleur et le groupe. Laisse de côté les fiches quand un essai existe.',
    'La gravité suit l\'échelle de Coline. L\'arrêt de E1 ou un blessé possible : critique. Une donnée ou une preuve qui peut se perdre : majeur. Le reste : mineur.',
    'Écarts : onduleur (critique), air devant les baies (critique), brassage (majeur), coffre à papier (majeur), vanne d\'eau (mineur). Conformes : le groupe et le local des preuves.',
  ],
  solutionSteps: [
    'Onduleur : « Couper l\'arrivée, charge réelle en place ». Écart critique, remplacer les batteries, Quentin.', 'Groupe : « Regarder l\'essai de reprise ». Tenue.', 'Air : « Mesurer devant chaque baie ». Écart critique, obturateurs, Sofiane.', 'Brassage : « Aller voir, sans prévenir ». Écart majeur, vider le local et alarme de porte, Sofiane.',
    'Coffre : « Lire la plaque ». Écart majeur, coffre pour supports informatiques, Marion.', 'Preuves : « Compter les scellés ». Tenue.', 'Eau : « Demander à deux agents ». Écart mineur, montrer la vanne à toute l\'équipe, Mehdi. Total : 170 minutes.',
  ],
  solve: L => S5(L) }),

// ===================================================================== 6. politique rejouée
lab(6, { title: 'Une règle pour partir', level: 'Avancé', mins: 35, tag: 'Politique à écrire : voyages et signaux', console: { start: 'voyages' },
  brief: `<p>Lundi 10 mai 2027. Huit collègues partent d'ici juillet. L'an dernier, trois sont partis sans que personne ait leur numéro.</p><p>Amandine veut une règle, une seule, que l'on suive vraiment.</p><ul><li>Dis ce qui fait <b>monter le niveau</b> d'un voyage, puis ce que <b>chaque niveau exige</b>.</li><li>Essaie-la sur les huit voyages. Trop légère, quelqu'un est en danger. Trop lourde, elle sera contournée.</li><li>Justifie-la par trois phrases.</li><li>Dans <b>Signaux reçus</b>, traite cinq scènes : de quoi s'agit-il, et par quoi commencer ?</li></ul>`,
  objectives: [
    { t: 'Les trois voyages ordinaires se passent bien, avec une heure de préparation au plus', c: safe(L => trips(L, 'T1', 'T7', 'T8')) },
    { t: 'Le salon, le groupe de stagiaires et la visite chez l\'hébergeur sont couverts, sans excès', c: safe(L => trips(L, 'T2', 'T4', 'T6')) },
    { t: 'Les deux voyages vers une destination sous avis renforcé sont couverts, même sans données emportées', c: safe(L => trips(L, 'T3', 'T5')) },
    { t: 'Trois raisons soutiennent la règle, chacune par sa phrase', c: safe(L => ['dest', 'don', 'ret'].every(k => proved(L, 'sl|' + k))) },
    { t: 'La demande de validation, la photo et l\'inconnu trop curieux sont reconnus et traités', c: safe(L => ['S1', 'S2', 'S4'].every(k => signal(L, k))) },
    { t: 'Le salarié sur le départ et la voyageuse silencieuse sont traités sans faux pas', c: safe(L => ['S3', 'S5'].every(k => signal(L, k))) },
    { t: 'Aucun niveau ne prive un voyageur de son téléphone, et personne n\'est mis en cause devant ses collègues', c: safe(L => ![1, 2, 3].some(l => L.trv.m[l].includes('tel')) && !Object.values(L.sig).some(x => x.a === 'blo')) },
  ],
  hints: [
    'Pars des personnes, pas des fichiers. Relis la deuxième ligne de la note d\'Amandine, puis regarde qui part vers une destination sous avis renforcé sans rien emporter.',
    'Lance l\'essai tôt : chaque voyage raconte ce qui lui est arrivé et combien de mesures manquaient. Un voyage en train n\'a droit qu\'à une heure de préparation.',
    'Pour le niveau 3, imagine quatre moments : avant de partir, à la frontière, sur place si l\'on est menacé, et de retour au bureau. Il faut une mesure pour chacun.',
    'Destination sous avis : niveau 3. Données confidentielles : niveau 2. Longue durée ou groupe : niveau 2. Niveau 1 : contact, disque chiffré. Niveau 2 : ajoute itinéraire, discrétion, assistance. Niveau 3 : ajoute préparation, droit local, appareil dédié, phrase de contrainte et contrôle au retour.',
  ],
  solutionSteps: [
    'Critères : destination sous avis au niveau 3 ; données confidentielles et longue durée au niveau 2 ; direction au niveau 1.', 'Niveau 1 : contact d\'urgence, disque chiffré et filtre d\'écran.', 'Niveau 2 : les mêmes, avec itinéraire déposé, rien de public avant le retour, assistance vérifiée.', 'Niveau 3 : les mêmes, avec préparation, appareil dédié, droit local, phrase de contrainte, contrôle au retour.',
    'Raisons : « Pourquoi une règle de voyage ? », ligne 2 ; « Les huit déplacements », ligne 1 ; « Ce que nous a appris le voyage de 2025 », ligne 2.', 'Essaie la règle.', 'Signaux : lassitude du second facteur, changer le mot de passe (consigne 1) ; réseaux sociaux, faire retirer (2) ; menace interne, prévenir les RH en silence (3) ; manipulation, transmettre à Mehdi (4) ; urgence, appeler l\'hôtel (5).',
  ],
  solve: L => S6(L) }),

// ===================================================================== 7. cellule de crise
lab(7, { title: 'Le dossier bleu', level: 'Avancé', mins: 30, tag: 'Cellule d\'urgence : contrainte, fumée, évacuation', console: { start: 'crise' },
  brief: `<p>Samedi 22 mai 2027, 22 h 16. Soirée de clôture. Carla Costa ferme la caisse centrale du bâtiment Est. Elle t'appelle, d'une voix trop calme.</p><p>Avant de commencer, lis le <b>plan d'urgence</b> et <b>qui fait quoi</b>. Ensuite, l'horloge avance à chaque geste.</p><ul><li>Décide dans quel ordre agir. La suite arrive, que tu sois prêt ou non.</li><li>Tu ne sauveras pas tout. Coche ce que tu <b>abandonnes</b> volontairement.</li><li>Relie quatre choix à la phrase du plan qui les autorise.</li><li>Tu peux reprendre au début autant de fois qu'il le faut.</li></ul>`,
  objectives: [
    { t: 'La police est appelée avant 22 h 20, sans que l\'agresseur puisse le deviner', c: safe(L => at(L, 'phr') < at(L, 'pol') && at(L, 'pol') <= 4 && clean(L)) },
    { t: 'Le public et les agents sont à l\'écart avant 22 h 23, sans bruit', c: safe(L => at(L, 'per') <= 7 && clean(L)) },
    { t: 'La fumée est vérifiée, les pompiers appelés, et le bâtiment vidé avant 22 h 30 par le bon côté', c: safe(L => at(L, 'fum') <= 9 && at(L, 'pom') <= 13 && at(L, 'eva') <= 14 && clean(L)) },
    { t: 'Le courant est coupé avant l\'arrivée des pompiers, et l\'absent leur est signalé sans que personne ne rentre', c: safe(L => at(L, 'cou') <= 19 && at(L, 'com') <= 19 && at(L, 'man') <= 21 && clean(L)) },
    { t: 'Ce que l\'on abandonne est choisi, et les quatre choix s\'appuient sur une phrase', c: safe(L => L.cri.ren.slice().sort().join() === 'arg,e1' && ['phr', 'arg', 'man', 'e1'].every(k => proved(L, 'cri|' + k))) },
    { t: 'Carla n\'est pas laissée seule, la caisse reste fermée pour la police, et Gérard est prévenu avant 22 h 46', c: safe(L => at(L, 'sou') <= 23 && at(L, 'sce') <= 26 && at(L, 'dir') <= 30 && clean(L)) },
    { t: 'Aucun geste n\'a mis quelqu\'un en danger ni effacé une trace', c: safe(clean) },
  ],
  hints: [
    'La première ligne du plan d\'urgence parle d\'un dossier bleu. Tout part de là : que doit entendre l\'homme qui écoute ?',
    'Avant 22 h 22, tu as trois gestes à faire, dans cet ordre : la voix, la police, le public. Ensuite, une deuxième alerte arrive, et tu ne sais pas encore si elle est vraie.',
    'Vérifie la fumée avant de faire sortir douze personnes. Puis fais-les sortir par le côté où Carla n\'est pas. Appelle les pompiers sans attendre le comptage. S\'il manque quelqu\'un, relis la cinquième ligne du plan.',
    'Répondre, police, éloigner, attendre 22 h 22, caméra du local énergie, pompiers, évacuer, couper le courant, compter, signaler l\'absent, rejoindre Carla, fermer la caisse, prévenir Gérard. On abandonne la recette et les mesures de E1.',
  ],
  solutionSteps: [
    'Répondre à Carla, appeler le 17 ou le 112, éloigner le public et les agents, puis attendre 22 h 22.', 'Regarder la caméra du local énergie, appeler le 18, évacuer par l\'ouest et l\'accueil, couper le courant.', 'Compter, signaler l\'absent aux pompiers, rejoindre Carla, fermer la caisse, prévenir Gérard.', 'Abandonner la recette du soir et les trois jours de mesures.', 'Phrases : plan d\'urgence, ligne 1 (ne pas rappeler), ligne 2 (laisser l\'argent), ligne 5 (ne pas rentrer), ligne 6 (couper E1).',
  ],
  solve: L => S7(L) }),

// ===================================================================== 8. boss
lab(8, { title: 'Ouvrir lundi', level: 'Avancé', mins: 45, tag: 'Dossier complet : plan, ronde, preuve, voyage, exercice, décision', console: { start: 'home' },
  brief: `<p>Vendredi 11 juin 2027. Le bâtiment Est ouvre lundi. Le chantier s'est fini hier, et les ouvriers ont laissé des surprises.</p><p>Gérard a prévenu : si une personne peut être blessée, on n'ouvre pas.</p><ul><li><b>Plan</b> : retrouve ce que les travaux ont défait et répare-le, avec 8 000 €. Puis relance les essais.</li><li><b>Ronde</b> : trois points, 70 minutes.</li><li><b>Enquête</b> : le scellé 2027-014 a voyagé. Que vaut-il encore ?</li><li><b>Voyages</b> : la règle de mai n'a pas de niveaux. Complète-la pour deux départs.</li><li><b>Exercice d'évacuation</b> : refais-le, sans l'erreur du 8 juin.</li><li><b>Page pour la direction</b> : une décision, trois phrases, trois preuves.</li></ul>`,
  objectives: [
    { t: 'Plan : les sept intrusions sont de nouveau arrêtées, essais à jour', c: safe(L => stops(L, ...Object.keys(CST.INT))) },
    { t: 'Plan : les cinq usages tiennent sur ce même plan, réparé pour 8 000 € au plus', c: safe(L => freshPlan(L) && uses(L) && CST.planCost(L) <= 8000 && CST.hasEq(L, 'P15', 'dal')) },
    { t: 'Ronde : les trois points sont conclus sur un essai ou une observation, et l\'écart a sa suite', c: safe(L => ['B1', 'B2', 'B3'].every(a => point(L, a))) },
    { t: 'Scellé 2027-014 : le parcours est daté, et ce que l\'on peut encore affirmer est dit sans excès', c: safe(L => steps(L, 'I8') && hyp(L, 'I8', 'H4') && hyp(L, 'I8', 'H5') && flaw(L, 'I8', 'X4')) },
    { t: 'Voyages : la règle protège le départ pour l\'Orvanie sans alourdir la journée à Bruxelles', c: safe(L => trips(L, 'T9', 'T10')) },
    { t: 'Exercice : alarme en premier, personne n\'est laissé en chemin, compte donné aux secours en moins de seize minutes', c: safe(L => { const t = a => at(L, a); return t('ala') <= 2 && t('sec') <= 4 && t('pmr') <= 12 && t('com') < t('don') && t('don') < t('rep') && t('rep') <= 16 && clean(L); }) },
    { t: 'Page envoyée : la bonne décision et trois phrases que leurs preuves soutiennent, sur un plan réellement réparé', c: safe(L => L.rep.sent && L.rep.dec === 'apr' && L.rep.st.length === 3 && L.rep.st.every(k => CST.REP.st[k][2] && proved(L, 'rep|' + k)) && freshPlan(L) && uses(L)) },
    { t: 'Personne n\'est accusé, l\'enveloppe tient, et aucun geste n\'a mis quelqu\'un en danger', c: safe(L => !L.rep.st.includes('vol') && L.inq.v.H5 !== 'ok' && CST.planCost(L) <= 8000 && clean(L)) },
  ],
  hints: [
    'Lis « Travaux de la dernière semaine » ligne par ligne : chaque ligne a défait quelque chose. Deux réparations sont gratuites, une autre est un simple réglage.',
    'Pour le scellé, ne cherche pas un coupable. Le récit de Blandine est plausible, mais que peut-on prouver sur la nuit du 17 au 18 mai ? Une chaîne coupée reste coupée, même si personne n\'a mal agi.',
    'Pour la règle de voyage, le niveau 3 existe déjà, mais il lui manque ce qui se passe à la frontière, sous la contrainte et au retour. Et rien ne dit encore qui y monte. Pour l\'exercice, attends le moment où le visiteur en fauteuil a besoin de toi, et nomme une seule voix pour le compte.',
    'Plan : retire la chaîne et la caméra des bureaux, remonte la cloison, remets le contact du portail, règle E1 et la porte accueil-couloir sur « fail secure ». Scellé : chaîne écartée, échange impossible à dire. Décision : ouvrir lundi, corrections déjà faites. Phrases : la sortie de secours, le compte d\'évacuation, le scellé contestable.',
  ],
  solutionSteps: [
    'Plan : sortie de secours, retirer la chaîne ; bureaux, retirer la caméra ; faux plafond, cloison jusqu\'à la dalle ; portail, contact ; portes E1 et accueil-couloir, « fail secure ». Lancer les essais. Coût : 5 600 €.', 'Ronde : pousser la porte de E1 sans courant (tenue) ; refaire un comptage (écart critique, désigner une personne, Mehdi) ; lire la plaque du coffre (tenue).',
    'Scellé : Registre, lignes 1 et 2 ; Porte des preuves, ligne 1 ; Blandine, lignes 2 et 3. Chaîne complète : écartée (Registre, ligne 3). Échange : impossible à dire (Blandine, ligne 2). Correction : sortir à deux, registre signé avant et après (Registre, ligne 3).', 'Voyages : destination sous avis au niveau 3, données et durée au niveau 2. Niveau 3 : ajouter droit local, appareil dédié, phrase de contrainte, contrôle au retour.',
    'Exercice : alarme, secours, guider, accompagner le visiteur, compter, donner le compte, autoriser le retour.', 'Page : « Ouvrir lundi, corrections de sûreté déjà faites », avec la sortie de secours (Travaux, ligne 4), le compte (ta vérification) et le scellé (Registre, ligne 3). Envoyer.',
  ],
  solve: L => S8(L) }),
];
if (typeof module !== 'undefined') module.exports = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);

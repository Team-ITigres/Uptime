/* Uptime · Concevoir une solution (BTS SIO SISR) — les 8 missions (window.LABS), toutes dans la console « Atelier de conception ».
   X.SOL[n](L) applique la solution de la mission n par les mêmes opérations que l'écran : elle sert au bouton « Appliquer la
   solution » et prépare l'état de départ des missions suivantes. Chaque objectif relit l'état du dossier, jamais un clic. */
(function (G) {
'use strict';
const X = G.BCC, S = X.S, IS = X.IS; const act = X.act;
const trace = (L, n, f, p, v) => [['f', f], ['p', p], ['v', v]].forEach(([k, t]) => act(L, 'tr', { n, k, v: t }));
const read = L => X.docsOf(L).filter(d => d.n === L.n).forEach(d => act(L, 'read', { id: d.id }));
const order = (L, key, op) => { const a = L[key]; for (let i = 0; i < a.length; i++) { let j = a.indexOf(i); while (j > i) { act(L, op, { i: j, d: -1 }); j--; } } };
const none = l => !l.length;
const sch = (L, op, a) => act(L, 'sch', { op, a });
const id = (L, r) => X.R(L, r).id;

// ===================================================================== solutions
X.SOL[1] = L => {
  read(L); for (const p in X.PHR) act(L, 'tri', { id: p, c: X.PHR[p] });
  for (const p in X.QUEST) act(L, 'ask', { id: p, q: X.QUEST[p].a });
  trace(L, 1, 'J\'ai trié douze demandes du cahier des charges de l\'Académie et repéré trois points à éclaircir.', 'Une solution imposée ou une phrase floue conduit au mauvais achat.', 'J\'ai posé trois questions ouvertes et noté les réponses d\'Inès Caron et de Claire.');
};
X.SOL[2] = L => {
  read(L); X.REQ.forEach(([e, , , p, , a]) => { act(L, 'req', { id: e, k: 'p', v: p }); act(L, 'req', { id: e, k: 'm', v: a }); });
  X.LAW.forEach(([l, , v]) => act(L, 'law', { id: l, v })); act(L, 'req.send');
  trace(L, 2, 'J\'ai écrit douze exigences numérotées, avec une priorité et une mesure pour chacune.', 'Le demandeur et le prestataire doivent pouvoir dire ensemble si c\'est réussi.', 'Inès Caron a relu la liste et l\'a validée ; Nora a confirmé les obligations.');
};
X.SOL[3] = L => {
  read(L); X.COMP.forEach(([c, , v, , a]) => { act(L, 'comp', { id: c, v }); if (v) act(L, 'comp', { id: c, a }); });
  X.ACTORS.forEach(([, a], i) => act(L, 'act', { i, v: a })); X.RISKS.forEach(([r, , , a]) => act(L, 'risk', { id: r, v: a })); order(L, 'step', 'step'); act(L, 'copy', { v: '40' });
  trace(L, 3, 'J\'ai étudié l\'impact de l\'Académie sur six éléments du système existant et sur quatre équipes.', 'Un nouveau site modifie aussi ce qui marche déjà au siège.', 'J\'ai calculé la durée de la copie de nuit, et préparé un retour arrière pour le pare-feu.');
};
X.SOL[4] = L => {
  read(L); for (const s in X.CONFOK) for (const e in X.CONFOK[s]) act(L, 'conf', { s, e, v: X.CONFOK[s][e] });
  for (const s in X.TCO) X.TCO[s].forEach(r => { act(L, 'tco', { s, id: r[0], k: 'q', v: String(r[4]) }); act(L, 'tco', { s, id: r[0], k: 'f', v: r[5] }); });
  if (L.out !== 'B') act(L, 'out', { s: 'B' });
  trace(L, 4, 'J\'ai chiffré trois solutions sur cinq ans, dépenses annuelles et temps de travail compris.', 'Le prix d\'achat ne montre qu\'une partie de la dépense.', 'J\'ai comparé chaque ligne au relevé de prix et écarté la piste qui ne tient pas une exigence indispensable.');
};
X.SOL[5] = L => {
  read(L); X.CRIT.forEach(([c, , w, , n]) => { act(L, 'w', { id: c, v: String(w) }); for (const s in n) act(L, 'note', { id: c, s, v: n[s] }); });
  act(L, 'sens', { id: 'exp' }); act(L, 'pick', { s: 'A' });
  act(L, 'arg', { k: 'why', v: 'Le serveur sur place tient toutes les exigences indispensables, dont E6 : l\'accueil modifie le planning même sans Internet. Il coûte 36 250 € sur cinq ans, socle compris, pour une enveloppe de 45 000 €.' });
  act(L, 'arg', { k: 'lim', v: 'Quentin devra y passer six jours par an, alors qu\'un service hébergé en demande deux. Si l\'équipe se réduit, ce choix sera à revoir.' });
  act(L, 'arg', { k: 'env', v: 'Le serveur est reconditionné et garanti cinq ans ; sa consommation, 1 752 kWh par an, est connue.' });
  X.CLAUSES.forEach(([c, , , neg, , a]) => { act(L, 'ct', { id: c, v: neg ? 'neg' : 'ok' }); if (neg) act(L, 'ct', { id: c, a }); }); X.RESP.forEach(([r, , a]) => act(L, 'resp', { id: r, v: a })); act(L, 'dc.send');
  trace(L, 5, 'J\'ai comparé les pistes avec une grille pondérée, relu le contrat et écrit l\'argumentaire.', 'Karim devait pouvoir décider vite, et défendre ce choix devant la direction.', 'J\'ai doublé chaque poids pour voir si la gagnante changeait, puis Karim a validé le dossier.');
};
const place = (L, role, x, y) => act(L, 'place', { role, x, y });
const link = (L, a, b, v, len, m) => { const l = sch(L, 'link', { a: id(L, a), b: id(L, b), v, len }); if (m) sch(L, 'lset', { id: l, k: 'm', v: m }); return l; };
const net = (L, vlan, name, d2) => sch(L, 'net.add', { vlan, name, cidr: `10.20.${vlan}.0/24`, gw: `10.20.${vlan}.1`, d1: d2 ? `10.20.${vlan}.100` : '', d2: d2 ? `10.20.${vlan}.${d2}` : '' });
X.SOL[6] = L => {
  read(L); [['cidr', '10.20.10.0/24'], ['gw', '10.20.10.1'], ['d1', '10.20.10.100'], ['d2', '10.20.10.199']].forEach(([k, v]) => sch(L, 'net.set', { vlan: 10, k, v }));
  net(L, 20, 'Étude', 199); net(L, 30, 'Serveurs'); net(L, 40, 'Jeunes', 219);
  [20, 30, 40].forEach(vlan => sch(L, 'gw', { id: id(L, 'fw'), vlan, on: true })); [['10', '30'], ['20', 'wan'], ['30', 'wan'], ['40', 'wan']].forEach(([f, t]) => sch(L, 'flow', { f, t, on: true }));
  const up = S.between(L.sch, id(L, 'fw'), id(L, 'sw1'))[0]; if (up) sch(L, 'lset', { id: up.id, k: 'v', v: [10, 20, 30, 40] });
  [['srv', 120, 240], ['sw2', 700, 240], ['nas', 900, 240], ['imp', 240, 420], ['ap1', 400, 420], ['jeunes1', 400, 540], ['educ', 580, 420], ['etude', 740, 420], ['ap2', 900, 420], ['jeunes2', 900, 540]].forEach(([r, x, y]) => { if (!X.R(L, r)) place(L, r, x, y); });
  [['srv', '10.20.30.10'], ['nas', '10.20.30.20'], ['imp', '10.20.10.20']].forEach(([r, v]) => sch(L, 'set', { id: id(L, r), k: 'ip', v }));
  link(L, 'sw1', 'sw2', [10, 20, 30, 40], 5); link(L, 'sw1', 'srv', 30, 3); link(L, 'sw1', 'imp', 10, 30); link(L, 'sw1', 'ap1', 40, 35); link(L, 'ap1', 'jeunes1', 40);
  link(L, 'sw2', 'nas', 30, 3); link(L, 'sw2', 'educ', 10, 55); link(L, 'sw2', 'etude', 20, 50); link(L, 'sw2', 'ap2', 40, 50); link(L, 'ap2', 'jeunes2', 40);
  sch(L, 'zone.add', { name: 'Local technique', x: 40, y: 180, w: 920, h: 120 });
  trace(L, 6, 'J\'ai dessiné le schéma de l\'Académie et son plan d\'adressage : quatre réseaux séparés.', 'Les téléphones des jeunes ne doivent jamais atteindre les dossiers.', 'J\'ai essayé chaque chemin sur la maquette, et le contrôle du schéma ne signale plus d\'erreur.');
};
X.SOL[7] = L => {
  read(L); ['fw', 'sw1', 'sw2'].forEach(r => sch(L, 'set', { id: id(L, r), k: 'res', v: 'rechange' })); sch(L, 'set', { id: id(L, 'nas'), k: 'svc', v: 'dossiers-bis' });
  L.sch.nodes.filter(n => S.T(n).act).forEach(n => sch(L, 'set', { id: n.id, k: 'ups', v: true })); ['srv', 'fw', 'sw1', 'nas'].forEach(r => act(L, 'pan', { id: id(L, r) }));
  X.BACK.forEach(([b, , f, d]) => { act(L, 'bk', { id: b, k: 'f', v: f[0] }); act(L, 'bk', { id: b, k: 'd', v: d[0] }); }); X.LOGS.forEach(([l, , a]) => act(L, 'lg', { id: l, v: a })); X.ALERT.forEach(([a, , v]) => act(L, 'al', { id: a, v: v[0] })); order(L, 'deg', 'deg');
  trace(L, 7, 'J\'ai supprimé les points uniques de défaillance qui bloquaient l\'accueil, pour 1 850 €.', 'L\'exigence E4 limite toute panne à une heure.', 'J\'ai coupé chaque appareil sur la maquette et relevé la durée d\'arrêt.');
};
X.SOL[8] = L => {
  read(L); net(L, 50, 'Visiteurs', 199); net(L, 60, 'Atelier vidéo', 150); [50, 60].forEach(vlan => sch(L, 'gw', { id: id(L, 'fw'), vlan, on: true })); [['50', 'wan'], ['60', 'wan'], ['60', '30']].forEach(([f, t]) => sch(L, 'flow', { f, t, on: true }));
  const lv = (a, b, v) => { const l = S.between(L.sch, id(L, a), id(L, b))[0]; if (l) sch(L, 'lset', { id: l.id, k: 'v', v }); };
  lv('fw', 'sw1', [10, 20, 30, 40, 50, 60]); lv('sw1', 'ap1', [40, 50]); [['sw3', 700, 80], ['video', 880, 80], ['visit', 240, 540]].forEach(([r, x, y]) => { if (!X.R(L, r)) place(L, r, x, y); });
  link(L, 'sw1', 'sw3', [60], 130, 'fo'); link(L, 'sw3', 'video', 60, 15); link(L, 'ap1', 'visit', 50); sch(L, 'set', { id: id(L, 'sw3'), k: 'ups', v: false });
  X.EVOK.forEach(([, v], i) => act(L, 'evo', { k: 'k', i, v })); act(L, 'evo', { k: 'cost', v: String(X.EVOCOST) });
  X.SPEC.forEach(([s, , , a, e]) => { act(L, 'sp', { id: s, k: 'v', v: a }); act(L, 'sp', { id: s, k: 'e', v: e[0] }); }); X.TESTS.forEach(([e, , a, , d, , r]) => { act(L, 'ts', { id: e, k: 'a', v: a }); act(L, 'ts', { id: e, k: 'd', v: d }); act(L, 'ts', { id: e, k: 'r', v: r }); });
  act(L, 'syn', { v: 'Tout sera prêt pour l\'ouverture du 10 janvier 2028 : 24 postes pour l\'équipe, 8 en salle d\'étude, 6 pour l\'atelier vidéo, et Internet pour les jeunes et les parents. Si un appareil tombe en panne, vos dossiers reviennent en moins d\'une heure. Le tout coûte 40 340 € sur cinq ans.' });
  act(L, 'fin.send');
  trace(L, 8, 'J\'ai adapté le schéma à une demande tardive, rédigé les spécifications et préparé huit tests.', 'Le prestataire doit pouvoir installer sans deviner, et Inès Caron accepter sans être informaticienne.', 'Chaque test a un jeu d\'essai et un résultat mesurable ; Karim a validé le dossier complet.');
};

// ===================================================================== missions
const tr = n => ({ t: 'Trace pour le portfolio écrite : ce que tu as fait, pourquoi, comment tu l\'as vérifié', c: L => X.traceOk(L, n) });
const lab = (n, o) => ({ id: 'btsconcevoir-' + n, n, routers: {}, consoles: ['bc'], firstWindow: 'c:bc', ...o,
  // repart de l'état initial de la mission : la solution s'applique ainsi même par-dessus un travail commencé
  solve: L => { const ui = L.ui; Object.keys(L).forEach(k => delete L[k]); Object.assign(L, X.createLab({ n }), { ui }); X.SOL[n](L); } });
G.LABS = [
lab(1, { title: 'Que demande-t-on vraiment ?', level: 'Fondation', mins: 20, route: 'docs/d1',
  brief: '<p>Lundi 13 septembre 2027. Karim te confie l\'Académie : un nouveau site, à équiper avant le 10 janvier. Avant de parler de matériel, il faut comprendre la demande.</p><ul><li>Lis les <b>quatre documents</b> de la page « Documents ».</li><li>Clique sur chaque phrase soulignée et choisis sa <b>famille</b>.</li><li>Dans « Exigences », pose les <b>questions</b> qui manquent.</li><li>Garde une trace dans « Traces ».</li></ul><p>Rien ne casse ici : tu peux changer d\'avis autant de fois que tu veux, et recommencer la mission à zéro.</p>',
  objectives: [
    { t: 'Les quatre documents sont lus', c: L => none(IS.docs(L)) },
    { t: 'Fonctions et qualités : p. ex. « ouvrir ses dossiers » et « une heure de panne au plus » sont dans la bonne famille', c: L => ['p1', 'p2', 'p3', 'p4'].every(p => L.cl[p] === X.PHR[p]) },
    { t: 'Les contraintes et les règles de droit sont repérées', c: L => ['p7', 'p9', 'p10', 'p11'].every(p => L.cl[p] === X.PHR[p]) },
    { t: 'La solution imposée, les phrases floues et la demande hors sujet sont mises à part', c: L => ['p5', 'p6', 'p8', 'p12'].every(p => L.cl[p] === X.PHR[p]) },
    { t: 'Inès Caron a donné une mesure pour « rapide », et la vraie raison du « même serveur »', c: L => X.asked(L, 'p5') && X.asked(L, 'p6') },
    { t: 'Claire a précisé qui sont les visiteurs', c: L => X.asked(L, 'p12') }, tr(1) ],
  hints: [
    'Pour chaque phrase, demande-toi : est-ce <b>quoi faire</b>, <b>à quel niveau</b>, une <b>limite</b>, une <b>règle de droit</b>, ou déjà un <b>moyen</b> ?',
    'Une durée ou une disponibilité est une qualité. « Le même serveur » est un moyen : quelqu\'un a déjà choisi. « Rapide » et « quelque chose » ne se vérifient pas.',
    'Les questions s\'ouvrent dans « Exigences », onglet « Questions », quand la phrase est classée. Choisis celle qui ne parle pas de matériel et ne se répond pas par oui ou non.',
    'Fonction : ouvrir ses dossiers, Internet pour les jeunes. Qualité : une heure de panne, quatre heures de ressaisie. Contrainte : le 10 janvier, les 45 000 €. Juridique : les deux phrases de Nora. Solution imposée : le même serveur. À préciser : rapide, visiteurs. Hors sujet : le site internet. La trace commence par « J\'ai ».' ],
  solutionSteps: ['Page « Documents » : ouvre les quatre documents', 'Classe les douze phrases soulignées', 'Page « Exigences », onglet « Questions » : « Que doit-on pouvoir faire, et en combien de temps ? », « Qu\'est-ce qui vous plaît dans le serveur du siège ? », « Qui sont ces visiteurs, et que viendraient-ils faire en ligne ? »', 'Page « Traces » : trois lignes'] }),

lab(2, { title: 'Des exigences qu\'on peut vérifier', level: 'Fondation', mins: 22, route: 'exigences/liste',
  brief: '<p>Mercredi 15 septembre. Léa a noté l\'entretien avec Inès Caron. À toi d\'écrire la liste que tout le monde signera.</p><ul><li>Lis l\'<b>entretien</b>.</li><li>Pour chacune des douze exigences, choisis une <b>priorité</b> et la phrase qui se <b>mesure</b>.</li><li>Dans l\'onglet « Cadre juridique », distingue les vraies <b>obligations</b> des idées reçues.</li><li>Envoie la liste à Inès, puis garde ta trace.</li></ul>',
  objectives: [
    { t: 'L\'entretien avec Inès est lu', c: L => !!L.rd.d5 },
    { t: 'Les neuf exigences indispensables et les trois souhaitables sont séparées', c: L => X.REQ.every(r => L.req[r[0]].p === r[3]) },
    { t: 'Fonctions (E1 à E3, E12) : la mesure dit qui fait quoi, et ce qui est refusé', c: L => ['E1', 'E2', 'E3', 'E12'].every(e => L.req[e].m === X.REQ.find(r => r[0] === e)[5]) },
    { t: 'Qualités (E4 à E7) : la mesure donne une durée et une condition', c: L => ['E4', 'E5', 'E6', 'E7'].every(e => L.req[e].m === X.REQ.find(r => r[0] === e)[5]) },
    { t: 'Droit et contraintes (E8 à E11) : la mesure se vérifie par oui ou par non', c: L => ['E8', 'E9', 'E10', 'E11'].every(e => L.req[e].m === X.REQ.find(r => r[0] === e)[5]) },
    { t: 'Les obligations légales sont triées', c: L => none(IS.law(L)) },
    { t: 'Inès a validé la liste', c: L => L.reqOk }, tr(2) ],
  hints: [
    'Le test d\'une bonne mesure : deux personnes regardent le même résultat et donnent la même réponse, oui ou non.',
    'Méfie-toi des phrases qui parlent d\'un matériel, d\'un sentiment (« satisfaits », « rapide ») ou de l\'absolu (« jamais », « permanence »).',
    'Souhaitable, selon Inès : la rapidité (E7), l\'empreinte (E11), les visiteurs (E12). Tout le reste est indispensable. Côté loi : le RGPD demande d\'informer, d\'encadrer et de tenir un registre ; il ne demande pas d\'autorisation préalable ici.',
    'Mesures : E1 « 24 postes… et 8 postes… », E2 « …lui sont refusés », E3 « 60 téléphones… », E4 « …une heure au plus », E5 « …quatre heures… », E6 « Internet débranché… », E7 « 20 Mo… », E8 « …inscrit au journal », E9 « …sur cinq ans », E10 « …avant le lundi 10 janvier », E11 « …reconditionné », E12 « 20 téléphones… ». Obligations : registre, familles, sous-traitance, licences.' ],
  solutionSteps: ['Lis « Entretien avec Inès Caron »', 'Page « Exigences », onglet « Liste » : priorité et mesure pour E1 à E12', 'Onglet « Cadre juridique » : oui pour le registre, les familles, la sous-traitance et les licences ; non pour le reste', 'Bouton « Envoyer à Inès Caron », puis la trace'] }),

lab(3, { title: 'Ce que l\'Académie va bousculer', level: 'Intermédiaire', mins: 22, route: 'impact/elements',
  brief: '<p>Lundi 20 septembre. Quentin s\'inquiète : « Un nouveau site, d\'accord. Mais qu\'est-ce que ça change chez moi ? »</p><ul><li>Lis sa fiche sur le système du siège.</li><li>Marque ce qui est <b>touché</b>, et choisis l\'<b>action</b>.</li><li>Dis ce qui change pour les <b>personnes</b>, et prépare une parade pour quatre <b>risques</b>.</li><li>Range les étapes du <b>changement</b> sur le pare-feu, et calcule la durée de la <b>copie</b> de nuit.</li></ul>',
  objectives: [
    { t: 'La fiche technique du siège est lue', c: L => !!L.rd.d6 },
    { t: 'Les éléments touchés, et eux seuls, sont repérés', c: L => X.COMP.every(c => L.imp[c[0]].v === c[2]) },
    { t: 'Chaque élément touché a une action qui ne crée pas un autre problème', c: L => none(IS.comp(L)) },
    { t: 'Le changement est décrit pour les quatre groupes de personnes', c: L => none(IS.act(L)) },
    { t: 'Les quatre risques ont une parade', c: L => none(IS.risk(L)) },
    { t: 'Les étapes du changement sont dans l\'ordre, avec un retour arrière', c: L => none(IS.step(L)) },
    { t: 'La durée de la copie de nuit est calculée', c: L => none(IS.copy(L)) }, tr(3) ],
  hints: [
    'Suis les données : pour chaque élément, une information de l\'Académie passe-t-elle par lui ? La fiche de Quentin répond.',
    'Trois éléments ne bougent pas : le site web du club, les caisses de la boutique, la paie. Pour les actions, imagine le lundi de l\'ouverture.',
    'La copie : 30 gigaoctets, soit 30 × 8 = 240 gigabits. À 100 Mbit/s, on passe 0,1 gigabit par seconde. Combien de secondes, puis de minutes ?',
    'Copie : 240 ÷ 0,1 = 2 400 secondes, soit <b>40 minutes</b>. Ordre du changement : sauvegarder, prévenir, changer après 20 h, tester, retour arrière si échec, documenter. Personnes : accueil = nouveaux gestes, Léa et Hugo = samedi, Nora = registre, Quentin = pare-feu.' ],
  solutionSteps: ['Lis « Le système du siège, aujourd\'hui »', 'Page « Impact », onglet « Éléments » : le pare-feu, le plan d\'adressage, l\'annuaire, les sauvegardes, l\'inventaire et le centre de services sont touchés ; le site web, les caisses et la paie ne le sont pas', 'Onglet « Personnes et risques » : une conséquence par équipe, une parade par risque', 'Onglet « Changement » : ordre des étapes, et 40 minutes de copie', 'Trace'] }),

lab(4, { title: 'Le vrai prix de trois solutions', level: 'Intermédiaire', mins: 25, route: 'scenarios/conf',
  brief: '<p>Lundi 27 septembre. Trois pistes sont sur la table. Hugo a commencé le chiffrage dans un tableur, « vite fait ».</p><ul><li>Lis la note de Quentin et le relevé de Claire.</li><li>Dis si chaque piste <b>tient</b> les cinq exigences du tableau.</li><li>Corrige le <b>coût sur cinq ans</b> : des lignes sont vides, d\'autres se trompent de fréquence ou de quantité.</li><li><b>Écarte</b> la piste qui ne tient pas une exigence indispensable.</li></ul>',
  objectives: [
    { t: 'La note de Quentin et le relevé de Claire sont lus', c: L => !!L.rd.d7 && !!L.rd.d8 },
    { t: 'Le tableau de conformité est rempli pour les trois pistes', c: L => none(IS.conf(L)) },
    { t: 'Piste A : 19 760 € sur cinq ans, électricité et temps de travail compris', c: L => !X.tcoBad(L, 'A').length },
    { t: 'Piste B : la deuxième liaison est comptée toute l\'année', c: L => !X.tcoBad(L, 'B').length },
    { t: 'Piste C : abonnement et sauvegarde sont comptés pour 26 comptes et douze mois', c: L => !X.tcoBad(L, 'C').length },
    { t: 'La piste qui ne tient pas une exigence indispensable est écartée, même si elle est la moins chère', c: L => none(IS.out(L)) }, tr(4) ],
  hints: [
    'Pour chaque ligne de coût, deux questions : <b>combien</b>, et <b>à quelle fréquence</b> ? Une ligne vide compte pour zéro, et fausse tout.',
    'Électricité : 200 watts font 0,2 kilowatt. Multiplie par 24 heures, puis par 365 jours : tu obtiens des kilowattheures par an.',
    'Conformité : 43 minutes par mois restent sous une heure. « Seulement si le poste l\'a ouvert le matin » et « le contrat reste à signer » sont des réserves. « Plus rien ne s\'ouvre » n\'en est pas une.',
    'Piste A : maintenance chaque année, 1 752 kWh, 6 jours. Piste B : 12 mois. Piste C : 312 et 312 (26 × 12), reprise une seule fois. Conformité : B ne tient pas E6 ; C tient E6 et E8 avec réserve ; tout le reste est tenu. Écarte B.' ],
  solutionSteps: ['Lis les deux documents', 'Page « Scénarios », onglet « Conformité » : quinze réponses', 'Onglet « Coût sur cinq ans », piste A : maintenance chaque année, 1 752 kWh d\'électricité, 6 jours de Quentin', 'Piste B : la deuxième liaison se paye 12 mois par an', 'Piste C : 312 pour l\'abonnement et 312 pour la sauvegarde (26 comptes × 12 mois), reprise des données une seule fois', 'Bouton « Écarter » sur la piste B', 'Trace'] }),

lab(5, { title: 'Un dossier pour décider', level: 'Intermédiaire', mins: 28, route: 'choix/grille',
  brief: '<p>Lundi 4 octobre. Karim présente le projet à la direction demain. Il lui faut un choix défendable et un contrat propre.</p><ul><li>Remplis la <b>grille</b> avec les poids de Karim et le barème, puis cherche ce qui ferait basculer le résultat.</li><li>Relis les <b>huit clauses</b> d\'Ondalis, et dis <b>qui répond de quoi</b>.</li><li>Écris l\'<b>argumentaire</b> : pourquoi, quelles limites, quel effet sur l\'environnement.</li><li>Envoie le dossier à Karim.</li></ul>',
  objectives: [
    { t: 'La grille suit les poids de Karim et le barème', c: L => none(IS.grid(L)) },
    { t: 'Le critère qui ferait changer la gagnante est trouvé', c: L => none(IS.grid(L)) && none(IS.sens(L)) },
    { t: 'La piste retenue est la mieux notée de celles qui restent', c: L => none(IS.pick(L)) },
    { t: 'Les clauses dangereuses sont corrigées, et les autres laissées en paix', c: L => none(IS.ct(L)) },
    { t: 'Chaque tâche a un responsable : Aurora, Ondalis ou l\'opérateur', c: L => none(IS.resp(L)) },
    { t: 'L\'argumentaire donne des chiffres, une exigence, des limites et l\'effet sur l\'environnement', c: L => none(IS.arg(L)) },
    { t: 'Karim a validé le dossier de choix', c: L => L.dcOk }, tr(5) ],
  hints: [
    'Une note ne se donne pas au goût : cherche le chiffre de la piste, puis la case du barème où il tombe. Le coût s\'entend socle compris : le matériel commun à toutes les pistes, commutateurs, pare-feu, bornes, câblage.',
    'Coûts avec le socle : 36 250 € pour A, 42 070 € pour C. Temps : 6 jours pour A, 2 pour C. Délai : 6 semaines pour A, 3 pour C.',
    'Clauses à négocier : délai, dépannage, données, responsabilité, fin du contrat. Choisis la correction qui se vérifie, pas celle qui demande l\'impossible.',
    'Poids : 30, 25, 20, 15, 10. Notes A : 5, 4, 2, 4, 4. Notes C : 3, 3, 5, 5, 3. Le critère qui fait basculer : le temps d\'exploitation. Piste retenue : A. Responsables, dans l\'ordre : Ondalis, Aurora, Ondalis, opérateur, Aurora, Ondalis, Aurora. L\'argumentaire cite par exemple E6 et 36 250 €.' ],
  solutionSteps: ['Page « Choix et contrat », onglet « Grille » : poids, notes, critère sensible, piste A', 'Onglet « Contrat » : trois clauses acceptées, cinq corrigées', 'Onglet « Qui répond de quoi »', 'Onglet « Argumentaire », puis « Envoyer à Karim »', 'Trace'] }),

lab(6, { title: 'Le schéma de l\'Académie', level: 'Avancé', mins: 35, route: 'schema/dessin',
  brief: '<p>Lundi 11 octobre. Le serveur ira sur place. Il faut maintenant un schéma qu\'Ondalis pourra suivre sans t\'appeler.</p><ul><li>Lis la liste de Quentin, et corrige l\'adresse que Hugo a recopiée du siège.</li><li>Crée <b>quatre réseaux</b> dans 10.20.0.0/16, avec passerelle et plage DHCP.</li><li>Place le <b>matériel</b>, relie-le, donne à chaque lien son VLAN.</li><li>Règle la <b>matrice de flux</b> du pare-feu, puis vérifie les chemins dans la maquette.</li></ul><p>« Annuler » revient en arrière d\'un pas.</p>',
  objectives: [
    { t: 'Quatre réseaux valides, sans chevauchement, dans le bloc 10.20.0.0/16', c: L => L.sch.nets.length >= 4 && none(IS.net(L)) },
    { t: 'Tout le matériel de la liste est placé', c: L => !X.tray(L).length },
    { t: 'Personnel, étude, serveurs et jeunes sont sur des réseaux différents', c: L => X.splitOk(L) },
    { t: 'L\'accueil et les éducateurs ouvrent les dossiers et Internet', c: L => ['accueil', 'educ'].every(r => X.go(L, r, 'srv') && X.go(L, r, 'internet')) },
    { t: 'Les jeunes ouvrent Internet, mais n\'atteignent ni le serveur ni le stockage', c: L => ['jeunes1', 'jeunes2'].every(r => X.go(L, r, 'internet') && !X.go(L, r, 'srv') && !X.go(L, r, 'nas')) },
    { t: 'La salle d\'étude ouvre Internet, mais pas les dossiers', c: L => X.go(L, 'etude', 'internet') && !X.go(L, 'etude', 'srv') },
    { t: 'Le contrôle du schéma ne signale plus d\'erreur', c: L => none(IS.sch(L)) }, tr(6) ],
  hints: [
    'Commence par l\'onglet « Réseaux » : corrige le réseau 10, puis crée 20, 30 et 40. Ensuite seulement, dessine. L\'onglet « Contrôles » dit toujours ce qui manque.',
    'Le lien entre le pare-feu et le premier commutateur, et celui entre les deux commutateurs, transportent <b>tous</b> les réseaux : coche plusieurs VLAN. Un lien vers un poste ou un serveur n\'en porte qu\'un.',
    'Un commutateur a 24 ports, et 12 postes en prennent 12 : répartis entre les deux. Le serveur, le stockage et l\'imprimante ont une adresse fixe, hors de la plage DHCP.',
    'Réseaux : 10.20.10.0/24, 10.20.20.0/24, 10.20.30.0/24, 10.20.40.0/24, passerelle en .1, DHCP de .100 à .199 (sauf serveurs). Sur le pare-feu, coche les quatre passerelles. Flux : personnel vers serveurs et Internet ; étude, serveurs et jeunes vers Internet. Sur SW-ACA-01 : accueil, serveur, imprimante, une borne. Sur SW-ACA-02 : éducateurs, étude, stockage, l\'autre borne.' ],
  solutionSteps: ['Onglet « Réseaux » : corrige 10, crée 20, 30 et 40', 'Onglet « Flux » : passerelles et autorisations', 'Onglet « Dessin » : place le matériel, relie-le, choisis les VLAN et les adresses fixes', 'Onglet « Maquette » : essaie les chemins', 'Trace'] }),

lab(7, { title: 'Une panne, une heure', level: 'Avancé', mins: 30, route: 'schema/dessin',
  brief: '<p>Lundi 18 octobre. « Beau schéma, dit Karim. Maintenant, je débranche ce commutateur. Que se passe-t-il ? »</p><ul><li>Trouve ce qui peut arrêter l\'accueil plus d\'une heure, et prévois un <b>secours</b> pour 2 500 € au plus.</li><li>Protège le service d\'une <b>coupure de courant</b>.</li><li><b>Essaie</b> au moins trois pannes, dont celle du serveur et celle du pare-feu.</li><li>Dans « Continuité » : sauvegardes, journaux, alertes, mode dégradé.</li></ul>',
  objectives: [
    { t: 'Aucun appareil, seul, n\'arrête les dossiers plus d\'une heure', c: L => X.main(L).length === 2 && none(X.fragile(L)) },
    { t: 'Le matériel de secours coûte 2 500 € au plus', c: L => X.resCost(L.sch) > 0 && X.resCost(L.sch) <= X.EXTRA },
    { t: 'Une coupure de courant de dix minutes ne coupe pas les dossiers', c: L => X.main(L).length === 2 && X.main(L).every(u => S.power(L.sch, u).ok) },
    { t: 'Trois pannes au moins sont essayées sur la maquette, dont le serveur et le pare-feu', c: L => { const k = Object.keys(L.pan).filter(i => S.node(L.sch, i) || S.link(L.sch, i)); return k.length >= 3 && ['srv', 'fw'].every(r => X.R(L, r) && k.includes(X.R(L, r).id)); } },
    { t: 'Les sauvegardes tiennent les quatre heures, et une copie quitte le bâtiment', c: L => none(IS.back(L)) },
    { t: 'Journaux et alertes : ce qu\'on garde, et qui est prévenu', c: L => none(IS.logs(L)) },
    { t: 'La procédure de fonctionnement en mode dégradé est dans l\'ordre', c: L => none(IS.deg(L)) }, tr(7) ],
  hints: [
    'L\'onglet « Maquette » liste les points fragiles. Pour chacun, trois réponses : un appareil de rechange, un appareil doublé, ou un autre qui prend le relais.',
    'Un serveur de rechange coûte 2 600 € : trop cher. Mais le stockage a déjà une copie des dossiers. Ouvre ses réglages : quel service peut-il rendre ?',
    'Un pare-feu de rechange (1 200 €) et un commutateur de rechange (650 €, bon pour les deux) font 1 850 €. Coche l\'onduleur sur tout ce qui sert les dossiers.',
    'Pare-feu et les deux commutateurs : « Appareil de rechange sur place ». NAS-ACA-01 : « Copie des dossiers, prête à prendre le relais ». Onduleur coché partout. Sauvegardes : 4 heures vers le stockage, chaque nuit vers le siège, après chaque changement vers le siège. Journaux : six mois à un an, sauf les pages lues par les jeunes. Alertes : appel, ticket, ticket, journal.' ],
  solutionSteps: ['Schéma, onglet « Dessin » : rechange sur le pare-feu et les commutateurs, relais sur le stockage, onduleur', 'Onglet « Maquette » : coupe le serveur, le pare-feu et un commutateur', 'Page « Continuité » : sauvegardes, journaux, alertes, ordre du mode dégradé', 'Trace'] }),

lab(8, { title: 'Le dossier complet', level: 'Avancé', mins: 45, route: 'home',
  brief: '<p>Lundi 25 octobre. Tout était prêt… jusqu\'au courriel d\'Inès Caron. Un atelier vidéo, et les parents le samedi. L\'ouverture ne bouge pas.</p><ul><li>Mesure l\'<b>évolution</b> : ce qu\'elle touche, ce qu\'elle coûte.</li><li>Adapte le <b>schéma</b> sans rien affaiblir.</li><li>Rédige les <b>spécifications</b>, chacune reliée à une exigence.</li><li>Corrige et complète le <b>plan de tests</b> commencé par Hugo.</li><li>Écris la <b>synthèse</b> pour Inès, puis envoie le dossier à Karim.</li></ul>',
  objectives: [
    { t: 'L\'impact de l\'évolution est mesuré, et son coût calculé', c: L => none(IS.evo(L)) },
    { t: 'L\'atelier vidéo est relié par une fibre de 130 m, sur son réseau, avec accès aux dossiers', c: L => X.videoOk(L) },
    { t: 'Les visiteurs ont leur propre réseau et n\'ouvrent qu\'Internet', c: L => X.visitOk(L) },
    { t: 'Le schéma reste sans erreur, et aucune panne ne dépasse une heure', c: L => none(IS.sch(L)) && none(X.fragile(L)) },
    { t: 'Sept spécifications mesurables, reliées chacune à une exigence', c: L => none(IS.spec(L)) },
    { t: 'Huit tests complets : geste, jeu d\'essai, résultat attendu', c: L => none(IS.test(L)) },
    { t: 'La synthèse pour Inès Caron donne la date et le coût, sans jargon', c: L => none(IS.syn(L)) },
    { t: 'Karim a validé le dossier, dans l\'enveloppe de 45 000 €', c: L => !!L.closed && X.fullCost(L) <= X.MAX }, tr(8) ],
  hints: [
    'Prends les pages dans l\'ordre : « Évolution », « Schéma », « Spécifications », « Tests », puis « Synthèse ». L\'avis de Léa existe sur chacune, et « Traçabilité » montre les trous.',
    'L\'atelier est à 130 mètres : le cuivre s\'arrête à 100. Il lui faut un commutateur sur place et de la fibre. La borne de l\'accueil portera deux réseaux Wi-Fi.',
    'Deux nouveaux VLAN, par exemple 50 et 60 : crée-les, coche leurs passerelles, ajoute-les au lien entre le pare-feu et SW-ACA-01. Coût : 650 + 900 + 2 × 60 + 6 × 95.',
    'Coût : <b>2 240 €</b>. Flux : 50 vers Internet ; 60 vers Internet et vers les serveurs. Lien SW-ACA-01 – SW-ACA-03 : fibre, 130 m, VLAN 60. Lien vers AP-ACA-01 : 40 et 50. Tests à corriger : E2 a besoin de deux dossiers, l\'un permis et l\'autre refusé ; E4 se termine par « moins de 60 minutes ». La synthèse cite le 10 janvier et 40 340 €.' ],
  solutionSteps: ['Page « Évolution » : quatre éléments touchés, 2 240 €', 'Schéma, onglets « Réseaux » et « Flux » : VLAN 50 pour les visiteurs, 60 pour l\'atelier, leurs passerelles, 50 vers Internet, 60 vers Internet et les serveurs', 'Onglet « Dessin » : SW-ACA-03 relié à SW-ACA-01 par 130 m de fibre, PC-VIDEO derrière lui, VISITEURS sur AP-ACA-01 ; ajoute 50 et 60 aux liens qui les transportent', 'Page « Spécifications » : sept lignes, chacune avec son exigence', 'Page « Plan de tests » : corrige E2 et E4, complète les six autres', 'Page « Traçabilité » : plus aucun trou', 'Page « Synthèse » : le texte pour Inès, puis « Envoyer à Karim »', 'Trace'] }),
];
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Gouverner la sécurité — missions (window.LABS), 100 % console : solutionSteps + solve(L, api).
   Un objectif relit l'état et RECALCULE ses conséquences (GV.play) : décision, raisonnement et phrase de preuve doivent tenir ensemble.
   Le dernier objectif de chaque mission vérifie que rien n'a été cassé, oublié ou promis à tort, et que les conséquences ont été rejouées. */
(function (G) {
'use strict';
const GV = G.GV; const { pinOk, rowOk, done, pinned } = GV;
const safe = f => L => { try { return !!f(L); } catch (e) { return false; } };
const obj = (t, c) => ({ t, c: safe(c) });
const A = (L, op, a) => GV.act(L, op, a);
const pin = (L, slot, ref) => { if (L.hand) A(L, 'take', { ref: L.hand }); A(L, 'take', { ref }); A(L, 'drop', { slot }); };
const set = (_, cur, want, f) => { cur.filter(x => !want.includes(x)).forEach(f); want.filter(x => !cur.includes(x)).forEach(f); };

// ===================================================================== solutions
const S = {
  1: L => {
    const go = { E1: [[1, 3], 0, 'e1b.3'], E2: [[2, 3], 3, 'e2b.2'], E3: [[3], 1, 'e3b.2'], E4: [[2, 4], 1, 'e4b.3'] };
    for (const k in go) { set(null, L.eth[k].inp.slice(), go[k][0], c => A(L, 'canon', { id: k, c })); A(L, 'ethDec', { id: k, v: go[k][1] }); pin(L, 'eth.' + k, go[k][2]); }
    set(null, L.code.slice(), ['K1', 'K3', 'K5', 'K7', 'K8', 'K10'], id => A(L, 'clause', { id })); A(L, 'play', { m: 'eth' }); A(L, 'play', { m: 'code' });
  },
  2: L => {
    A(L, 'line', { who: 'mc', to: 'gb' }); A(L, 'line', { who: 'ca', to: 'gb' }); A(L, 'line', { who: 'nb', to: 'gb' }); A(L, 'chair', { v: 'gb' });
    set(null, L.org.cte.slice(), ['gb', 'cd', 'kh', 'mc', 'nb', 'ab', 'ar', 'sp'], who => A(L, 'cte', { who })); A(L, 'freq', { v: 'trim' });
    for (const [id, a, r] of [['a1', 'gb', 'mc'], ['a2', 'ar', 'mc'], ['a3', 'kh', 'ql'], ['a4', 'mc', 'sb'], ['a5', 'ca', 'ca'], ['a6', 'ar', 'ql'], ['a7', 'ab', 'lm']]) { A(L, 'raci', { id, k: 'A', v: a }); A(L, 'raci', { id, k: 'R', v: r }); }
    GV.INIT.forEach(([id, , ok]) => { A(L, 'init', { id, v: ok ? 'oui' : 'non' }); if (ok) pin(L, 'init.' + id, ok[0]); }); A(L, 'play', { m: 'org' }); A(L, 'play', { m: 'init' });
  },
  3: L => {
    pin(L, 'dd.c.adm', 'd2.1'); pin(L, 'dd.c.adm', 'd3.1'); pin(L, 'dd.c.pci', 'd2.2'); pin(L, 'dd.c.pci', 'd4.1'); pin(L, 'dd.c.inc', 'd2.3'); pin(L, 'dd.c.inc', 'd5.1');
    ['k1', 'k2', 'k5', 'k8', 'k10', 'k3'].forEach(id => A(L, 'check', { id })); for (const [id, v] of [['F1', 'cond'], ['F2', 'cond'], ['F5', 'cond'], ['F6', 'plan'], ['F3', 'gar'], ['F7', 'gar']]) A(L, 'treat', { id, v });
    for (const [id, v] of [['k4', 'apres'], ['k6', 'apres'], ['k7', 'non'], ['k9', 'non']]) A(L, 'rest', { id, v }); ['w1', 'w3', 'w4', 'w6'].forEach(id => A(L, 'care', { id })); A(L, 'reco', { v: 'cond' }); A(L, 'play', { m: 'dd' });
  },
  4: L => { for (const [k, d] of Object.entries(GV.DEM)) { A(L, 'dem', { id: k, k: 'fw', v: d.fw }); A(L, 'dem', { id: k, k: 'nat', v: d.nat }); A(L, 'dem', { id: k, k: 'eng', v: d.eng[0] }); pin(L, 'fw.' + k, d.proof[0]); } set(null, L.fw.work.slice(), ['m1', 'm2', 'm3', 'm4', 'm6', 'm7'], id => A(L, 'work', { id })); A(L, 'play', { m: 'fw' }); A(L, 'play', { m: 'work' }); },
  5: L => { GV.FRAG.forEach(([id, , v]) => A(L, 'frag', { id, v })); for (const id in GV.BUILD) GV.BUILD[id].parts.forEach((p, i) => A(L, 'part', { id, p: i, v: p[1].findIndex(x => x[1]) })); for (const [lvl, v] of [['pol', 'gb'], ['std', 'mc'], ['proc', 'kh'], ['gui', 'lm']]) A(L, 'appr', { lvl, v }); A(L, 'rev', { lvl: 'pol', v: '12' }); A(L, 'rev', { lvl: 'std', v: '12' }); A(L, 'play', { m: 'corp' }); },
  6: L => { GV.EVT.forEach(([id], i) => A(L, 'evt', { id, pos: i })); GV.CTRL.forEach(([id, , v, p]) => { A(L, 'ctl', { id, v }); pin(L, 'inv.' + id, p[0]); }); A(L, 'invSet', { k: 'cause', v: 'c2' }); A(L, 'invSet', { k: 'who', v: 'nd' }); A(L, 'invSet', { k: 'first', v: 'p2' }); pin(L, 'inv.who', 'i4.3'); ['dep', 'dcf'].forEach(f => Object.entries(GV.FLOW[f].ok).forEach(([id, s]) => A(L, 'flow', { f, id, slot: s[0] }))); A(L, 'play', { m: 'inv' }); A(L, 'play', { m: 'flow' }); },
  7: L => { ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].forEach(id => A(L, 'req', { id })); GV.CLAIMS.forEach(([id, , v, p]) => { A(L, 'verd', { id, v }); pin(L, 'aud.' + id, p[0]); }); set(null, L.aud.kpi.slice(), ['g1', 'g3', 'g5', 'g7'], id => A(L, 'kpi', { id })); GV.PUB.forEach(p => A(L, 'pub', { id: p[0], v: p[3] })); ['t1', 't3', 't5'].forEach(id => A(L, 'topic', { id })); A(L, 'play', { m: 'aud' }); A(L, 'play', { m: 'prog' }); },
  8: L => {
    const go = (id, v, who, ref) => { while (GV.BOSS[id].at > L.boss.t) A(L, 'wait'); pin(L, 'boss.' + id, ref); A(L, 'boss', { id, v, who }); };
    const best = id => GV.BOSS[id].opt.findIndex(o => o.ok);
    for (const [id, who, ref] of [['D1', 'gb', 'b1.1'], ['D3', 'gb', 'b1.4'], ['D2', 'ab', 'b2.4'], ['D5', 'cd', 'b3.3'], ['D6', 'kh', 'b4.1'], ['D7', 'mc', 'b2.2'], ['D4', 'ar', 'b2.1'], ['D8', 'lm', 'b2.3']]) go(id, best(id), who, ref);
    ['n1', 'n2', 'n4', 'n6'].forEach(id => A(L, 'next', { id })); A(L, 'play', { m: 'boss' });
  },
};
const ddOk = (L, ids) => ids.every(f => GV.ddFinds(L).includes(f) && GV.FIND[f][2].includes(L.dd.treat[f]));
const both = (L, s, a, b) => { const p = pinned(L, s); return p.length === 2 && p.includes(a) && p.includes(b); };
const bossOk = (L, ids) => { const r = GV.play.boss(L), k = Object.keys(GV.BOSS); return ids.every(i => r[k.indexOf(i)].k === 'ok'); };
const M = (n, id, o) => Object.assign({ id: 'cisgouv-' + n, n, routers: {}, consoles: ['gouv'], firstWindow: 'c:gouv', start: 'accueil', solve: L => S[n](L) }, o);

G.LABS = [
M(1, 1, { title: 'Quatre cas de conscience', level: 'Fondation', mins: 25, tag: 'Dossier à instruire',
  brief: `<p>Jeudi 25 février 2027. En quatre jours, quatre personnes t'ont demandé quelque chose de gênant. Karim te dit : « Tranche, et montre-moi pourquoi. Je lirai le dossier, pas ton intuition. »</p><ul><li>Pour chaque cas, coche les canons que les pièces mettent vraiment en jeu, choisis une décision, puis épingle la phrase qui montre le problème.</li><li>Ensuite, compose le code d'éthique d'Aurora : sept phrases au plus, qui auraient aidé dans les quatre cas.</li><li>Rejoue les conséquences des deux pages. Certains cas ont plusieurs bonnes réponses.</li></ul>`,
  objectives: [
    obj('Les tourniquets : la décision protège les spectateurs avant samedi, et la phrase épinglée prouve le danger', L => rowOk(L, 'eth', 0)),
    obj('L\'invitation : la notation du 4 mars reste incontestable', L => rowOk(L, 'eth', 1)),
    obj('Le chiffrement : personne ne valide ce qu\'il ne sait pas juger', L => rowOk(L, 'eth', 2)),
    obj('La chercheuse : la réputation d\'une personne de bonne foi est protégée, ticket à l\'appui', L => rowOk(L, 'eth', 3)),
    obj('Le code d\'éthique répond aux quatre cas, protège ceux qui signalent et sera relu chaque année', L => GV.play.code(L).slice(0, 6).every(r => r.k === 'ok')),
    obj('Le code ne contient aucune phrase creuse ou dangereuse, et les deux rejeux sont à jour', L => done(L, 'code') && GV.fresh(L, 'eth')),
  ],
  hints: ['Lis les huit pièces avant de décider. Pour chaque cas, demande-toi qui souffrira si tu te trompes : le public, la vérité, l\'employeur ou la profession ?', 'Une bonne preuve démontre le problème lui-même. Le montant d\'un report ou l\'heure d\'ouverture racontent le contexte, ils ne prouvent rien.', 'Si le rejeu dit qu\'un canon « l\'emporterait », ta décision est peut-être bonne et ton raisonnement non. Décoche le canon que les pièces ne mettent pas en jeu.', 'Une décision correcte prévient la personne qui peut agir, le jour même, par écrit. Refuser en silence ou agir en cachette laisse le risque en place.', 'Tourniquets : canon I, phrase sur la tribune Est. Invitation : canon II, date de la notation. Chiffrement : canon III, ton entretien annuel. Chercheuse : canon II, car le message est faux, et canon IV, ticket BTQ-311. Dans le code, retire les phrases sur « l\'intérêt du club », le comportement « approprié » et le licenciement automatique.'],
  solutionSteps: ['Quatre cas d\'éthique : tourniquets, canons I et III, prévenir Mehdi et Karim aujourd\'hui, preuve « Tribune Est : les 14 tourniquets restent verrouillés… ».', 'Invitation : canon II, refuser et déclarer par écrit, preuve « Les offres sont notées le jeudi 4 mars… ».', 'Chiffrement : canon III, dire ce que tu ne sais pas juger et faire venir un spécialiste, preuve « À développer : cryptographie… ».', 'Chercheuse : canons II (le message est faux) et IV, refuser de signer et proposer un remerciement factuel, preuve « 16 février : correctif posé… ».', 'Code d\'éthique : garder les phrases sur le danger, les invitations, la compétence, les personnes qui signalent, la protection et la relecture annuelle.', 'Rejouer les conséquences sur les deux pages.'] }),

M(2, 2, { title: 'Redessiner l\'organigramme', level: 'Fondation', mins: 25, tag: 'Plan à équiper',
  brief: `<p>Lundi 1er mars 2027. En 2026, un retard de quatre mois sur les correctifs n'est jamais arrivé jusqu'à Gérard Blanc. Personne n'a menti : l'organisation ne laissait pas passer l'information.</p><ul><li>Revois les rattachements de Marion, de Coline et de Nora.</li><li>Compose un comité qui peut décider : neuf membres au plus, réuni assez souvent.</li><li>Pour chaque activité, désigne une personne qui répond du résultat et une personne qui fait le travail.</li><li>Dans « Projets et stratégie », garde les projets qui servent un objectif écrit, et épingle cet objectif.</li></ul><p>Le rejeu envoie six décisions dans ton organisation. Plusieurs organisations tiennent : il n'existe pas un seul bon organigramme, seulement des contraintes à respecter toutes ensemble.</p>`,
  objectives: [
    obj('Une alerte de Marion atteint la direction même si la DSI n\'est pas d\'accord', L => rowOk(L, 'org', 0)),
    obj('Coline et Nora rendent compte au plus haut niveau, sans passer par ceux qu\'elles contrôlent', L => rowOk(L, 'org', 1) && rowOk(L, 'org', 2)),
    obj('Le comité peut arbitrer : bonne présidence, métiers présents, aucun conflit d\'intérêts, rythme suffisant', L => rowOk(L, 'org', 3)),
    obj('Chaque activité a une personne qui répond et une personne qui fait, toutes deux légitimes', L => rowOk(L, 'org', 4)),
    obj('Celui qui pose les correctifs n\'est pas celui qui les vérifie', L => { const o = L.org; return o.R.a3 !== o.R.a4 && rowOk(L, 'org', 5); }),
    obj('Les projets retenus servent chacun un objectif épinglé, les autres sont écartés', L => GV.allOk(L, 'init')),
    obj('Les deux rejeux sont à jour et aucune situation ne tourne mal', L => done(L, 'org') && done(L, 'init')),
  ],
  hints: ['Commence par la note de Marion : elle décrit trois blocages différents. Chacun correspond à une partie de la page.', 'Dans le rejeu, lis la raison donnée par chaque situation en échec. Elle nomme la personne ou la règle qui bloque, pas la solution.', 'Demande-toi à chaque rattachement : cette personne peut-elle dire du mal de son chef à son chef ?', 'Un comité décide s\'il réunit la direction ou les finances, l\'informatique, la sécurité, les ressources humaines et au moins deux métiers. Un prestataire et l\'auditrice n\'y votent pas.', 'Marion, Coline et Nora rapportent à Gérard. Présidence : Gérard. Politique : Gérard répond. Risque et accès de la billetterie : Antoine. Correctifs : Karim répond, Quentin pose, Sofiane vérifie pour Marion. Départs : Amandine. Les projets de notation et de laboratoire ne servent aucun objectif.'],
  solutionSteps: ['Qui décide, qui vérifie : Marion, Coline et Nora rapportent à Gérard Blanc.', 'Comité présidé par Gérard Blanc, tous les trois mois : Claire, Karim, Marion, Nora, Amandine, Antoine, Sonia. Retirer Quentin et Paul Lenoir.', 'Responsabilités : politique (Gérard, Marion), risque (Antoine, Marion), correctifs (Karim, Quentin), vérification (Marion, Sofiane), évaluation (Coline, Coline), accès aux abonnés (Antoine, Quentin), départs (Amandine, Léa).', 'Projets et stratégie : retenir les quatre premiers avec l\'objectif correspondant, écarter les deux derniers.', 'Rejouer les deux pages.'] }),

M(3, 3, { title: 'Douze jours avant de signer', level: 'Intermédiaire', mins: 30, tag: 'Décision sous contrainte',
  brief: `<p>Mardi 9 mars 2027. Aurora veut acheter <b>Passerelle Billets</b>. L'offre expire le 26 mars. Tu as <b>douze jours d'expert</b> et vingt-sept jours de vérifications possibles : tu ne pourras pas tout faire.</p><ul><li>Repère d'abord les trois promesses du vendeur que d'autres pièces démentent. Épingle à chaque fois la promesse et le fait.</li><li>Dépense tes jours là où les pièces t'inquiètent. Un constat n'apparaît que si tu le cherches.</li><li>Donne une suite à chaque constat. Le vendeur accepte trois conditions suspensives au plus.</li><li>Écris ce à quoi tu renonces, prépare les cent premiers jours, et rends ton avis.</li></ul>`,
  objectives: [
    obj('Les trois promesses démenties sont démontrées par deux phrases qui s\'opposent', L => both(L, 'dd.c.adm', 'd2.1', 'd3.1') && both(L, 'dd.c.pci', 'd2.2', 'd4.1') && both(L, 'dd.c.inc', 'd2.3', 'd5.1')),
    obj('Les trois faits qui peuvent faire échouer l\'achat sont trouvés et réglés avant la vente', L => ddOk(L, ['F1', 'F2', 'F5'])),
    obj('La dépendance à une seule personne est trouvée et traitée', L => ddOk(L, ['F6'])),
    obj('Chaque vérification non faite est écrite noir sur blanc, avec ce qu\'elle devient', L => L.dd.done.length > 0 && GV.CHECKS.every(c => L.dd.done.includes(c[0]) || L.dd.rest[c[0]]) && GV.CHECKS.every(c => L.dd.done.includes(c[0]) || !c[3] || L.dd.rest[c[0]] !== 'non')),
    obj('Les cent premiers jours ont un responsable, un suivi et des réseaux séparés', L => ['w1', 'w3', 'w6'].every(k => L.dd.care.includes(k)) && GV.play.dd(L).filter(r => r.t === 'Les cent premiers jours')[0].k === 'ok'),
    obj('Ton avis respecte la date de l\'offre et protège Aurora', L => L.dd.reco === 'cond' && ddOk(L, ['F1', 'F2', 'F5'])),
    obj('Cent jours rejoués sans mauvaise surprise', L => done(L, 'dd')),
  ],
  hints: ['Compare le questionnaire du vendeur à chaque autre pièce, ligne par ligne. Un ticket de support en dit souvent plus qu\'une déclaration.', 'La vérification la plus longue n\'est pas la plus utile. Demande-toi laquelle pourrait changer la décision d\'acheter.', 'Compte le coût de ton plan avant de cliquer : les jours dépensés le sont vraiment, mais « Tout reprendre » te rend les douze jours si tu veux essayer autrement.', 'Une condition suspensive sert à ce qui ne peut pas attendre : perdre les clés, garder un intrus, perdre les paiements. Le reste passe en garantie ou en plan.', 'Fais les comptes d\'administration, les traces d\'intrusion, les numéros de carte, les entretiens, l\'assurance et les droits sur le code : douze jours. Conditions : compte racine, connexion nocturne, cartes. Le test d\'intrusion et le registre attendront la vente, documents et bureaux n\'apportent rien.'],
  solutionSteps: ['Épingler trois paires : comptes au nom de la société / facture au nom d\'Ophélie Sarlat ; aucun numéro de carte / ticket 8812 ; aucun incident / sinistre du 14 novembre 2025.', 'Faire : comptes, traces d\'intrusion, cartes, entretiens, assurance, droits sur le code (12 jours).', 'Conditions suspensives : compte racine, connexion nocturne, cartes. Garantie : module du prestataire, sinistre. Plan : personne clé.', 'Renoncements : test d\'intrusion et registre après la vente ; documents et bureaux sans intérêt.', 'Cent jours : réseaux séparés, responsable, secrets changés, point mensuel. Avis : signer sous conditions.', 'Rejouer les conséquences.'] }),

M(4, 4, { title: 'Sept demandes, sept cadres', level: 'Intermédiaire', mins: 25, tag: 'Classement argumenté',
  brief: `<p>Lundi 5 avril 2027. Une banque, un partenaire, un musée américain, Gérard, Karim, Sofiane et Quentin te demandent chacun « un cadre de sécurité ». Aucun ne parle de la même chose.</p><ul><li>Pour chaque demande : le cadre qui répond, ce qu'il apporte vraiment, et ce qu'on en fait cette année. <b>Deux engagements au plus.</b></li><li>Épingle la phrase de la demande qui justifie ton choix.</li><li>Dans « Une preuve, trois cadres », choisis six chantiers au plus pour couvrir les dix exigences communes.</li></ul>`,
  objectives: [
    obj('Les deux obligations datées reçoivent le bon cadre et un engagement cette année', L => rowOk(L, 'fw', 0) && rowOk(L, 'fw', 1)),
    obj('La direction et le DSI reçoivent chacun l\'outil qui répond à leur question', L => rowOk(L, 'fw', 2) && rowOk(L, 'fw', 5)),
    obj('L\'architecte et l\'équipe systèmes reçoivent de quoi concevoir et de quoi choisir des contrôles', L => rowOk(L, 'fw', 3) && rowOk(L, 'fw', 6)),
    obj('La piste américaine est traitée à sa juste valeur, preuve à l\'appui', L => rowOk(L, 'fw', 4)),
    obj('Les dix exigences ont une preuve, avec six chantiers au plus', L => Object.keys(GV.covered(L)).length === GV.REQ.length && L.fw.work.length <= GV.WMAX),
    obj('Aucun chantier ne produit que du papier, et les deux rejeux sont à jour', L => done(L, 'fw') && done(L, 'work')),
  ],
  hints: ['Cherche dans chaque demande le verbe : justifier, certifier, relier, concevoir, vendre à, comparer, choisir.', 'Un seul cadre donne à l\'entreprise un certificat délivré par un organisme accrédité. Un seul est imposé par un contrat avec une banque.', 'Pour la nature de la réponse, demande-toi qui te donnera tort si tu ne fais rien : une banque, un organisme de certification, un État, ou personne.', 'Pour les chantiers, cherche ceux qui couvrent deux exigences à la fois. Un tableau n\'est pas un contrôle.', 'Banque : PCI DSS. Partenaire : ISO/IEC 27001. Gérard : COBIT. Architecte : SABSA. Musée : FedRAMP, à reporter, car aucune agence n\'a signé. Karim : NIST CSF. Quentin : SP 800-53. Chantiers : M1, M2, M3, M4, puis M6 avec M7, ou M5 avec M8.'],
  solutionSteps: ['Banque : PCI DSS, obligation d\'un contrat, s\'engager. Partenaire : ISO/IEC 27001, certificat, s\'engager.', 'Direction : COBIT ; architecte : SABSA ; DSI : NIST CSF 2.0 ; équipe : SP 800-53. Tous volontaires, comme références.', 'Musée : FedRAMP, autorisation publique, reporter, preuve « Aucune agence n\'a signé… ».', 'Chantiers M1, M2, M3, M4, M6 et M7 (ou M1, M2, M3, M4, M5 et M8).', 'Rejouer les deux pages.'] }),

M(5, 5, { title: 'La charte de quarante pages', level: 'Intermédiaire', mins: 30, tag: 'Construire une politique',
  brief: `<p>Lundi 19 avril 2027. La politique écrite pour la certification parle aux spécialistes. Sur le terrain circule encore la « charte informatique » de 2019 : quarante et une pages, deux règles contradictoires et aucune signature. Gérard ne signera que deux pages qu'il comprend, et une seule fois.</p><ul><li>Range douze phrases dans le bon document, et retire celles qui ne servent plus.</li><li>Construis les deux règles qui manquent : comptes partagés et annonce des départs.</li><li>Donne à chaque document la bonne signature, et une revue à la politique et aux standards.</li></ul><p>Le rejeu confronte ton travail à neuf situations vécues au centre de services.</p>`,
  objectives: [
    obj('La politique parle à tous et survit à un changement d\'écran', L => rowOk(L, 'corp', 0) && rowOk(L, 'corp', 7)),
    obj('Un seul seuil de mot de passe subsiste, à un niveau obligatoire', L => rowOk(L, 'corp', 2)),
    obj('La règle sur les comptes partagés dit qui, quoi, quand, et comment on le prouve', L => GV.ruleOk(L, 'b1')),
    obj('Un départ déclenche une fiche, puis des gestes écrits', L => rowOk(L, 'corp', 3)),
    obj('La caisse qui ne peut pas suivre la règle a une voie d\'exception', L => rowOk(L, 'corp', 4)),
    obj('Personne ne sera sanctionné pour un conseil, et les gestes d\'urgence se trouvent vite', L => rowOk(L, 'corp', 5) && rowOk(L, 'corp', 6)),
    obj('Les neuf situations se terminent bien : signatures, revues et phrases retirées comprises', L => done(L, 'corp')),
  ],
  hints: ['Pose quatre questions à chaque phrase : est-ce une volonté, un seuil, une suite de gestes ou un conseil ? Si rien ne convient, elle est peut-être à retirer.', 'Lis à voix haute la règle que tu construis, comme si tu étais une personne qui ne veut pas la suivre. Où trouverais-tu une excuse ?', 'Imagine qu\'un bouton du portail change de nom demain. Quel document doit changer, et qui le signe ?', 'Dans une règle, « devrait », « si possible » et « dès que possible » sont des portes de sortie.', 'Politique : volonté de la direction, personnes concernées, exceptions. Standard : 15 caractères, multifacteur, image des postes. Procédure : révoquer les sessions, courriel suspect. Guide : phrase facile à retenir, filtre d\'écran. À retirer : 8 caractères et « comportements inappropriés ». Signatures : Gérard, Marion, Karim, Léa. Revues tous les ans.'],
  solutionSteps: ['Ranger les phrases : politique (volonté, personnes concernées, exceptions), standards (15 caractères, multifacteur, image), procédures (révoquer, courriel suspect), guides (phrase facile, filtre), à retirer (8 caractères, comportements inappropriés).', 'Construire les deux règles : une personne désignée, « doit », un geste mesurable, une date, une preuve.', 'Approbations : Gérard pour la politique, Marion pour les standards, Karim pour les procédures, Léa pour les guides.', 'Revue annuelle pour la politique et les standards, puis rejouer.'] }),

M(6, 6, { title: 'Huit jours après son départ', level: 'Avancé', mins: 35, tag: 'Enquête',
  brief: `<p>Mardi 11 mai 2027. Le fichier des 11 400 abonnés a été exporté un samedi soir. Régis Vannier, administrateur, avait quitté Aurora huit jours plus tôt. Autour de la machine à café, le coupable est déjà trouvé. Nora s'occupe des obligations liées aux données. Karim te demande <b>des faits</b>, et une façon de faire pour le prochain départ.</p><ul><li>Remets les huit événements dans l'ordre. Les sources n'écrivent pas toutes la même heure.</li><li>Pour chacun des six contrôles attendus lors d'un départ : fait ou manquant, avec une preuve.</li><li>Conclus : la cause à corriger, ce qu'on peut dire de l'auteur, la première mesure.</li><li>Sur « Parcours du salarié », place les étapes d'un départ prévu et d'un départ conflictuel.</li></ul>`,
  objectives: [
    obj('La chronologie tient, fuseaux horaires compris', L => rowOk(L, 'inv', 0)),
    obj('Les contrôles réellement faits sont reconnus, preuve à l\'appui', L => rowOk(L, 'inv', 2) && rowOk(L, 'inv', 3)),
    obj('Les contrôles manquants sont démontrés un par un', L => [1, 4, 5, 6].every(i => rowOk(L, 'inv', i))),
    obj('La cause retenue peut être corrigée, et personne n\'est accusé sans preuve', L => rowOk(L, 'inv', 7) && rowOk(L, 'inv', 8)),
    obj('La première mesure ferme la porte sans détruire les traces', L => rowOk(L, 'inv', 9)),
    obj('Le parcours d\'un départ prévu ne laisse aucune porte ouverte et laisse la personne travailler', L => GV.flowOk(L, 'dep')),
    obj('Le parcours d\'un départ conflictuel coupe les accès au bon moment, et les deux rejeux sont à jour', L => GV.flowOk(L, 'dcf') && done(L, 'inv') && done(L, 'flow')),
  ],
  hints: ['Avant de comparer deux heures, lis la dernière ligne de chaque journal : l\'un d\'eux précise son fuseau.', 'Un contrôle fait se prouve aussi. Cherche l\'accusé de réception, la ligne de journal, la réponse automatique.', 'Sur le schéma de la soirée du 8 mai, passe d\'une lecture à l\'autre. Si l\'export tombe pendant la session d\'Ondalis, tu lis peut-être deux horloges différentes.', 'Combien de personnes connaissent le mot de passe de svc-billet ? La réponse interdit une conclusion.', 'L\'export a lieu à 23 h 12, heure de Paris, après la session d\'Ondalis (20 h 15 à 22 h 30) et avant l\'alerte. Faits : compte coupé, matériel rendu. Manquants : annonce, secrets, entretien, propriétaire. Auteur non déterminé. Copier les journaux, puis changer le secret. Départ conflictuel : prévenir et copier avant, couper pendant.'],
  solutionSteps: ['Chronologie : annonce, matériel rendu, compte coupé, ticket SEC-118, ouverture puis fermeture de la session d\'Ondalis, export, alerte.', 'Constats : compte coupé et matériel repris (faits) ; annonce, secrets partagés, entretien et propriétaire du compte (manquants), chacun avec sa phrase.', 'Conclusion : secret partagé sans propriétaire, auteur non déterminé (« Cinq personnes connaissent ce mot de passe… »), copier les journaux puis changer le secret.', 'Départ prévu : fiche et dossiers cinq jours avant, entretien le dernier matin, matériel, compte et secrets à la dernière heure.', 'Départ conflictuel : prévenir et copier avant l\'entretien ; engagements, matériel, compte et secrets pendant.', 'Rejouer les deux pages.'] }),

M(7, 7, { title: 'La campagne qui rassure tout le monde', level: 'Avancé', mins: 30, tag: 'Audit',
  brief: `<p>Lundi 24 mai 2027. Le bilan de sensibilisation annonce un taux de clic passé de 24 à 6 %. Le comité veut féliciter tout le monde et reconduire le budget. Marion te demande de vérifier d'abord.</p><ul><li>Demande les pièces utiles : <b>six au plus</b> sur dix.</li><li>Pour chacune des cinq affirmations, rends un constat et épingle sa preuve. Une affirmation peut être vraie.</li><li>Construis le programme suivant : quatre indicateurs, une méthode par public, trois sujets actuels, dans 11 500 euros.</li></ul>`,
  objectives: [
    obj('Le taux de clic : le constat distingue un chiffre exact d\'une conclusion fausse', L => rowOk(L, 'aud', 0)),
    obj('La couverture et le signalement : les deux constats sont prouvés', L => rowOk(L, 'aud', 1) && rowOk(L, 'aud', 2)),
    obj('Le contenu et les arrivants : ce qui est vieux est dit, ce qui marche aussi', L => rowOk(L, 'aud', 3) && rowOk(L, 'aud', 4)),
    obj('Quatre indicateurs mesurent un comportement, aucun ne flatte ni n\'humilie', L => rowOk(L, 'prog', 0)),
    obj('Chaque public a une méthode adaptée, dans le budget', L => [1, 2, 3, 4, 5, 6].every(i => rowOk(L, 'prog', i))),
    obj('Les sujets ajoutés suivent les menaces de l\'année', L => rowOk(L, 'prog', 7)),
    obj('Emma ne peut contredire aucun constat, et les deux rejeux sont à jour', L => done(L, 'aud') && done(L, 'prog')),
  ],
  hints: ['Pour chaque affirmation, demande-toi quelle pièce pourrait la contredire. Les affiches et le diaporama ne contrediront rien.', 'Deux taux se comparent si la difficulté et les personnes testées sont les mêmes. Regarde les paramètres des campagnes.', 'Un indicateur est utile si tu sais quoi faire quand il baisse. Que ferais-tu si la note de satisfaction baissait ? Et si le premier signalement arrivait deux heures plus tard ?', '« Non démontré » et « contredit » ne disent pas la même chose. L\'un vise le raisonnement, l\'autre le fait.', 'Garde de quoi payer cinq méthodes. Une vidéo de deux heures à 6 000 euros prend plus de la moitié du budget, pour un public qui ne l\'écoutera pas.', 'Demande les six premières pièces. Constats : non démontré, contredit, contredit, contredit, confirmé. Indicateurs : signalements à difficulté égale, délai, couverture, incidents réels. Méthodes : séances aux caisses, rôle pour les administrateurs, exercice pour la direction, clause pour les prestataires, relais partout. Sujets : IA, cryptomonnaie, codes QR.'],
  solutionSteps: ['Demander : paramètres des campagnes, boîte de signalement, registre des formations, dossiers des arrivants, table des matières, incident du 11 mai.', 'Constats : clic non démontré ; couverture, signalement et contenu contredits ; arrivants confirmé. Une phrase épinglée à chaque fois.', 'Indicateurs : signalements à difficulté égale, délai du premier signalement, couverture, incidents réels signalés.', 'Méthodes : séance courte, formation selon le rôle, exercice sur table, clause et module, security champions (11 000 euros).', 'Sujets : voix imitées par une IA, cryptomonnaie, codes QR. Rejouer les deux pages.'] }),

M(8, 8, { title: 'Le jour où Passerelle rejoint Aurora', level: 'Avancé', mins: 45, tag: 'Cellule de crise',
  brief: `<p>Jeudi 10 juin 2027, 8 h 30. La vente se conclut à 11 h. Karim est chez l'avocate avec Gérard, tu tiens le bureau. Huit messages vont arriver. Chaque décision prend du temps, et <b>une décision prise ne se reprend pas</b>.</p><ul><li>Pour chaque message : une décision, la personne qui a l'autorité pour la prendre, et la phrase qui la fonde.</li><li>Surveille l'heure limite de chacun. Tu peux attendre, mais le temps perdu est perdu.</li><li>Une demande agréable peut attendre la semaine prochaine : renoncer est aussi une décision.</li><li>Termine par le compte rendu : quatre suites, puis le bilan.</li></ul><p>Si la journée tourne mal, réinitialise la mission et recommence : tu connaîtras alors les messages, comme après un exercice de crise. Le Parapheur garde l'heure de chaque décision dans son journal.</p>`,
  objectives: [
    obj('La vente se conclut avec toutes ses conditions levées', L => bossOk(L, ['D1'])),
    obj('Le départ conflictuel est préparé et les accès coupés au bon moment', L => bossOk(L, ['D2'])),
    obj('Rien de faux n\'est publié ni attesté au nom d\'Aurora', L => bossOk(L, ['D3', 'D5'])),
    obj('L\'exception est datée, compensée et acceptée par le propriétaire du risque', L => bossOk(L, ['D4'])),
    obj('Les prestataires travaillent avec des comptes à leur nom', L => bossOk(L, ['D7'])),
    obj('Ceux qui ont signalé sont remerciés, et les arrivants prévenus à temps', L => bossOk(L, ['D8'])),
    obj('Tu as renoncé à ce qui pouvait attendre, sans dépasser une seule heure limite', L => bossOk(L, ['D6']) && Object.entries(L.boss.dec).every(([k, x]) => x.end <= GV.BOSS[k].end)),
    obj('Le compte rendu engage quatre suites utiles et le bilan de la journée est bon', L => done(L, 'boss')),
  ],
  hints: ['Lis les quatre pièces avant de toucher au premier message : lire ne prend pas de temps, décider si.', 'Traite d\'abord ce dont l\'heure limite est la plus proche, pas ce qui est arrivé en premier.', 'Deux propositions voisines se départagent par une phrase des pièces : une durée maximale, un moment, une personne, une preuve. Relis la phrase avant de choisir. Et demande-toi quel message peut attendre la semaine prochaine.', 'L\'autorité dépend du sujet : le vendeur face au président, un risque de la billetterie face à son propriétaire, un contrat de paiement face aux finances.', 'Ordre possible : compte racine (Gérard), communiqué (Gérard), mise à pied (Amandine), banque (Claire), visite à reporter, comptes d\'Ondalis (Karim ou Marion), exception (Antoine), faux courriel (Léa, Karim ou Marion). Suites : exception, formation, canal de paiement, comité.'],
  solutionSteps: ['8 h 30 : faire transférer le compte racine par visioconférence, décision de Gérard Blanc, condition 1 du contrat.', '9 h 45 : retirer la phrase fausse du communiqué, Gérard Blanc, déclaration de novembre 2025.', '10 h 30 : préparer la coupure de 14 h, Amandine Brun, politique sur la mise à pied.', '11 h 45 : répondre à la banque avec l\'état réel, Claire Dubois, plan daté recevable.', '13 h 45 : reporter la visite, puis trois comptes nominatifs pour Ondalis, Marion Chevalier.', 'Ensuite : exception jusqu\'au 9 juillet acceptée par Antoine Renaud, puis remercier et prévenir les arrivants avec Léa.', 'Quatre suites (exception, formation, canal de paiement, comité), puis rejouer le bilan.'] }),
];
})(typeof window !== 'undefined' ? window : globalThis);

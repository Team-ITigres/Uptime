/* Uptime · Travailler en mode projet (BTS SIO SISR) — les 8 missions (window.LABS), toutes dans la console « Projets Aurora ».
   X.SOL[n](L) applique la solution de la mission n par les mêmes opérations que l'écran : elle sert au bouton « Appliquer
   la solution » et à préparer l'état de départ des missions suivantes. Chaque objectif relit l'état du projet, jamais un clic. */
(function (G) {
'use strict';
const X = G.PRJ; const act = X.act;
const all = (L, op, rows) => rows.forEach(a => act(L, op, a));
const trace = (L, n, f, p, v) => all(L, 'tr.set', [{ n, k: 'f', v: f }, { n, k: 'p', v: p }, { n, k: 'v', v }]);

// ===================================================================== solutions
X.SOL[1] = L => {
  all(L, 'doc.read', [{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }]);
  for (const id of X.PHRASES) act(L, 'an.set', { id, c: X.PHR[id][0][0] });
  act(L, 'an.ask', { s: 's5', q: 1 }); act(L, 'an.ask', { s: 's13', q: 0 });
  trace(L, 1, 'J\'ai analysé la demande d\'Amandine et classé treize informations tirées de trois documents.', 'Il fallait comprendre le vrai besoin avant de commander du matériel.', 'J\'ai posé deux questions ouvertes et noté les réponses reçues.');
};
X.SOL[2] = L => {
  act(L, 'doc.read', { id: 'd5' });
  all(L, 'fi.obj', [{ k: 'res', v: 'r2' }, { k: 'mes', v: 'm3' }, { k: 'ech', v: 'e1' }]);
  for (const [id, , v] of X.SCOPE) act(L, 'fi.scope', { id, v });
  for (const [id, , , a] of X.LIV) act(L, 'fi.crit', { id, v: a });
  all(L, 'fi.cons', [{ k: 'start', v: X.START }, { k: 'date', v: X.TARGET }, { k: 'budget', v: '14000' }]);
  for (const id in X.ROLEOK) act(L, 'fi.role', { id, v: X.ROLEOK[id] });
  act(L, 'fi.submit');
  trace(L, 2, 'J\'ai rédigé la fiche de projet : objectif, périmètre, livrables, contraintes et rôles.', 'Tout le monde devait être d\'accord sur le résultat avant de dépenser.', 'Karim a relu la fiche et l\'a validée sans remarque.');
};
X.SOL[3] = L => {
  all(L, 'doc.read', [{ id: 'd6' }, { id: 'd7' }]);
  act(L, 'wp.del', { id: 204 });
  act(L, 'wp.set', { id: 103, k: 't', v: 'Installer le switch et le VLAN formation' });
  act(L, 'wp.add', { p: 203, t: 'Préparer le poste modèle', d: 2, who: 'me', liv: 'L2' });
  act(L, 'wp.add', { p: 203, t: 'Installer les 12 postes', d: 3, who: 'hugo', liv: 'L2' });
  act(L, 'wp.add', { p: 203, t: 'Installer le logiciel de billetterie en mode démonstration', d: 1, who: 'hugo', liv: 'L2' });
  act(L, 'wp.set', { id: 302, k: 'd', v: 1 }); act(L, 'wp.set', { id: 302, k: 'who', v: 'quentin' });
  act(L, 'wp.add', { p: 400, t: 'Rédiger le guide du formateur', d: 2, who: 'me', liv: 'L4' });
  trace(L, 3, 'J\'ai découpé le projet en tâches de trois jours au plus, chacune avec un responsable.', 'Une tâche de dix jours ne permet pas de voir un retard à temps.', 'Chaque livrable de la fiche est produit par au moins une tâche.');
};
// après la mission 3, les tâches ont les numéros attendus par le planning, quel que soit l'ordre de création choisi par l'apprenant
const renum = L => { const m = [['poste modèle', 211], ['Installer les 12', 212], ['mode démonstration', 213], ['guide', 404]]; for (const [k, id] of m) { const t = L.wp.find(x => x.t.includes(k) && x.type === 'tache'); if (t && t.id !== id) { const old = t.id; t.id = id; L.wp.forEach(x => { x.deps = x.deps.map(d => d === old ? id : d); if (x.p === old) x.p = id; }); } } };
const s3 = X.SOL[3]; X.SOL[3] = L => { s3(L); renum(L); };
X.SOL[4] = L => {
  all(L, 'doc.read', [{ id: 'd8' }, { id: 'd9' }]);
  all(L, 'cal.off', [{ d: '2027-05-06', on: true }, { d: '2027-05-17', on: true }]);
  all(L, 'wp.undep', [{ id: 102, dep: 202 }, { id: 301, dep: 213 }]);
  all(L, 'wp.dep', [{ id: 102, dep: 101 }, { id: 103, dep: 202 }, { id: 212, dep: 202 }, { id: 301, dep: 211 }, { id: 401, dep: 302 }]);
  act(L, 'wp.set', { id: 212, k: 'who', v: 'hugo' }); act(L, 'wp.set', { id: 404, k: 'nb', v: '2027-05-31' }); act(L, 'wp.set', { id: 302, k: 'nb', v: '2027-05-13' });
  act(L, 'base.save');
  trace(L, 4, 'J\'ai construit le planning avec les liens entre tâches, les absences et les jours fériés.', 'La salle devait être prête le 4 juin, avec une semaine d\'avance.', 'Le diagramme de Gantt annonce une salle prête le 2 juin, sans surcharge.');
};
X.SOL[5] = L => {
  all(L, 'doc.read', [{ id: 'd10' }, { id: 'd11' }]);
  const R = [['R1', 3, 4, 'Réduire', 1, 'lea'], ['R2', 3, 2, 'Réduire', 0, 'quentin'], ['R3', 2, 4, 'Éviter', 1, 'hugo'], ['R4', 1, 1, 'Accepter', '', '']];
  for (const [id, p, i, rep, a, own] of R) { all(L, 'rk.set', [{ id, k: 'p', v: p }, { id, k: 'i', v: i }, { id, k: 'rep', v: rep }]); if (a !== '') act(L, 'rk.set', { id, k: 'act', v: a }); if (own) act(L, 'rk.set', { id, k: 'own', v: own }); }
  act(L, 'rk.add', { si: 'je suis en semaine de cours pendant l\'installation', alors: 'personne ne saura comment le poste modèle est réglé', p: 3, i: 3, rep: 'Réduire', actT: 'Écrire les réglages du poste modèle et les montrer à Hugo', own: 'me' });
  act(L, 'rk.task', { id: 'R1' });
  trace(L, 5, 'J\'ai tenu le registre des risques et proposé une parade pour chaque risque sérieux.', 'Le projet précédent avait pris huit jours de retard à cause d\'une livraison.', 'Chaque parade a un responsable, et la plus importante est une tâche du planning.');
};
X.SOL[6] = L => {
  all(L, 'doc.read', [{ id: 'd12' }, { id: 'd13' }]);
  const own = act(L, 'ag.add', { qui: 'formateur', quoi: 'annuler ma réservation', but: 'libérer la salle pour les autres', pts: 1 });
  for (const s of L.ag.st) act(L, 'ag.val', { id: s.id, v: X.STORY[s.id] ? X.STORY[s.id][2] : 'Utile' });
  const want = ['U1', 'U2', 'U3', own, 'U5', 'U6']; want.forEach((id, k) => { let i; while ((i = L.ag.st.findIndex(s => s.id === id)) > k) act(L, 'ag.move', { id, dir: -1 }); });
  ['U1', 'U2', 'U3', own].forEach(id => act(L, 'ag.sel', { id })); act(L, 'ag.goal', { v: 0 });
  act(L, 'kb.addcol', { b: 'sp', t: 'À vérifier' }); act(L, 'kb.lim', { b: 'sp', col: 'doing', lim: 2 });
  act(L, 'ag.start');
  const mv = (id, col) => act(L, 'kb.move', { b: 'sp', id, col }), who = (id, w) => act(L, 'kb.who', { b: 'sp', id, who: w }), next = () => act(L, 'kb.next', { b: 'sp' });
  const fin = (id, by) => { mv(id, 'check'); act(L, 'kb.check', { b: 'sp', id, by }); mv(id, 'done'); };
  who('U1', 'me'); mv('U1', 'doing'); who('U2', 'hugo'); mv('U2', 'doing'); next();
  act(L, 'kb.unblock', { b: 'sp', id: 'U1', how: 'demande' }); next(); fin('U2', 'me'); who('U3', 'hugo'); mv('U3', 'doing'); next();
  fin('U1', 'hugo'); fin('U3', 'me'); who(own, 'me'); mv(own, 'doing'); next(); fin(own, 'hugo');
  act(L, 'ag.close', { fb: 'Samir réserve sans aide, il voudrait voir la semaine entière d\'un coup', retro: 1 });
  trace(L, 6, 'J\'ai préparé et suivi un sprint d\'une semaine pour la page de réservation.', 'Samir ne savait pas encore décrire la page : il fallait la lui montrer vite.', 'Hugo a vérifié mes cartes, et Samir a réservé un créneau devant nous.');
};
X.SOL[7] = L => {
  all(L, 'doc.read', [{ id: 'd14' }, { id: 'd15' }, { id: 'd16' }]);
  for (const id in X.REAL) all(L, 'tk.set', [{ id: +id, k: 'spent', v: X.REAL[id][0] }, { id: +id, k: 'raf', v: X.REAL[id][1] }]);
  for (const id in X.CAUSEOK) act(L, 'tk.cause', { id, v: X.CAUSEOK[id] });
  act(L, 'tk.crit', { id: 202 }); act(L, 'bd.set', { id: 'B3', v: 3280 });
  act(L, 'tk.decide', { o: 'renfort', by: 'karim' });
  trace(L, 7, 'J\'ai relevé le temps passé et le reste à faire, puis calculé les écarts.', 'La livraison en retard repoussait la salle de trois jours.', 'Avec le renfort de Léa, le planning annonce de nouveau une salle prête le 4 juin.');
};
X.SOL[8] = L => {
  all(L, 'doc.read', [{ id: 'd17' }, { id: 'd18' }, { id: 'd19' }]);
  all(L, 'rc.v', [{ id: 'L1', v: 'ok' }, { id: 'L2', v: 'res' }, { id: 'L3', v: 'ko' }, { id: 'L4', v: 'ok' }]);
  all(L, 'rc.fix', [{ id: 'L3', k: 'a', v: 1 }, { id: 'L3', k: 'who', v: 'quentin' }, { id: 'L3', k: 'due', v: '2027-06-09' }, { id: 'L2', k: 'a', v: 0 }, { id: 'L2', k: 'who', v: 'hugo' }, { id: 'L2', k: 'due', v: '2027-06-11' }]);
  act(L, 'rc.redo', { id: 'L3' }); act(L, 'rc.v', { id: 'L3', v: 'ok' }); act(L, 'rc.sign', { by: 'amandine' });
  for (const id in X.FACT) act(L, 'bd.set', { id, v: X.FACT[id] });
  all(L, 'cr.set', [{ k: 'to', v: 'amandine' }, { k: 'faits', v: 'La salle est prête : 14 prises et 12 postes sont installés, et Samir a démarré la salle seul en 6 minutes.' }, { k: 'ecarts', v: 'Un poste sur 12 démarre trop lentement, car son disque est usé. Un compte ouvrait un dossier qui ne le concernait pas : c\'est corrigé et testé.' }, { k: 'decisions', v: 'La première session est maintenue le 14 juin. Le poste lent sera réparé avant.' }]);
  all(L, 'cr.act', [{ i: 0, k: 'quoi', v: 'Changer le disque du poste 07' }, { i: 0, k: 'qui', v: 'hugo' }, { i: 0, k: 'quand', v: '2027-06-11' }]); act(L, 'cr.send');
  for (const [id, , , a] of X.PIECES) act(L, 'ds.set', { id, v: a });
  all(L, 'bl.set', [{ k: 'plus', v: 'Le planning de référence a rendu le retard visible tout de suite.' }, { k: 'moins', v: 'La livraison a eu trois jours de retard, comme en 2025.' }, { k: 'next', v: 'Demander une livraison en deux fois dès la commande.' }]);
  act(L, 'pj.close');
  trace(L, 8, 'J\'ai organisé la recette, fait corriger un défaut de droits et obtenu la signature.', 'La salle devait être sûre et utilisable avant la session du 14 juin.', 'J\'ai comparé chaque mesure à son critère, puis Amandine a signé le procès-verbal.');
};

// ===================================================================== textes communs
const TRACE = n => ({ t: 'Trace écrite pour ton portfolio : ce que tu as fait, pourquoi, comment tu l\'as vérifié', c: L => X.traceOk(L, n) });
const TR_STEP = 'Traces : remplis les trois lignes de la mission, à la première personne.';
const ready = L => { const r = X.ready(L); return !!r && r <= X.TARGET; };

X.LABS = G.LABS = [
// ===================================================================== 1
{ id: 'btsprojet-1', n: 1, title: 'Que demande-t-on vraiment ?', level: 'Fondation', mins: 25, routers: {}, consoles: ['prj'], firstWindow: 'c:prj', route: 'docs',
  brief: `<p>Lundi 12 avril 2027. Karim te confie ton premier projet : <b>équiper la salle de formation</b>. Avant de commander quoi que ce soit, il veut une analyse de la demande.</p>
<ul><li>Ouvre chaque document et <b>clique sur les phrases soulignées</b> pour les classer : besoin, contrainte, existant, à préciser, hors sujet.</li><li>Deux phrases sont floues. Pose une question ouverte à la bonne personne et lis sa réponse.</li><li>Termine par ta trace pour le portfolio.</li></ul>
<p>Tu peux tout modifier et tout recommencer : ici, rien ne casse.</p>`,
  objectives: [
    { t: 'Les trois documents de la demande sont lus', c: L => ['d1', 'd2', 'd3'].every(k => L.an.read[k]) },
    { t: 'Les besoins sont repérés (3 phrases)', c: L => ['s1', 's2', 's4'].every(id => X.PHR[id][0].includes(L.an.c[id])) },
    { t: 'Les contraintes sont repérées (4 phrases)', c: L => ['s3', 's10', 's11', 's12'].every(id => L.an.c[id] === 'contrainte') },
    { t: 'L\'existant est repéré (3 phrases), et la demande hors sujet est mise à part', c: L => ['s7', 's8', 's9'].every(id => L.an.c[id] === 'existant') && L.an.c.s6 === 'hors' },
    { t: 'Les deux phrases floues ont reçu une réponse utile', c: L => ['s5', 's13'].every(s => L.an.c[s] === 'preciser' && X.anAsked(L, s)) },
    TRACE(1),
  ],
  hints: [
    'Va dans « Documents » et ouvre le courriel d\'Amandine. Les phrases soulignées en pointillés se cliquent : cinq étiquettes apparaissent juste en dessous.',
    'Trois questions pour choisir. Est-ce ce que quelqu\'un doit pouvoir faire ? C\'est un <b>besoin</b>. Est-ce imposé, sans discussion possible (date, argent, règle) ? C\'est une <b>contrainte</b>. Est-ce déjà là aujourd\'hui ? C\'est <b>l\'existant</b>.',
    '« Moderne et agréable » et « quelque chose pour l\'impression » ne sont pas assez précis : classe-les « À préciser ». Les caisses de la boutique n\'ont rien à voir avec la salle : « Hors sujet ». Le bouton « Demander l\'avis de Léa », dans « Analyse du besoin », te dit quelles phrases relire.',
    'Dans « Analyse du besoin », bloc « Poser une question » : pour « moderne et agréable », choisis « Dans une salle « moderne et agréable », que voyez-vous se passer le jour de la session ? » ; pour l\'impression, « À quel moment de la formation faudrait-il imprimer quelque chose ? ». Une question ouverte ne souffle pas la réponse. Écris ensuite trois phrases dans « Traces ».',
  ],
  solutionSteps: [
    'Documents : ouvre les trois documents et classe les phrases. Besoins : s\'entraîner seul, douze personnes, Samir démarre la salle. Contraintes : 14 juin, salle occupée jusqu\'au 30 avril, 14 000 €, signature de Claire. Existant : 6 prises, 14 tables, 4 vieux PC. Hors sujet : les caisses. À préciser : « moderne et agréable », l\'impression.',
    'Analyse du besoin, « Poser une question » : à Amandine, « …que voyez-vous se passer le jour de la session ? » ; à Claire, « À quel moment de la formation faudrait-il imprimer quelque chose ? ».',
    TR_STEP,
  ],
  solve: L => X.SOL[1](L),
},
// ===================================================================== 2
{ id: 'btsprojet-2', n: 2, title: 'Une page pour être d\'accord', level: 'Fondation', mins: 30, routers: {}, consoles: ['prj'], firstWindow: 'c:prj', route: 'fiche',
  brief: `<p>Mercredi 14 avril. La réunion de cadrage vient de se terminer. Léa a pris des notes (document « Notes de la réunion de cadrage »). À toi d'écrire la <b>fiche de projet</b> que Karim doit valider.</p>
<ul><li>Compose un objectif qui se vérifie : un résultat, une mesure, une échéance.</li><li>Trace le périmètre : ce que le projet livre, et ce qu'il ne livre pas.</li><li>Donne à chaque livrable un critère auquel on peut répondre par oui ou par non.</li><li>Note les contraintes et les rôles, puis envoie la fiche à Karim.</li></ul>`,
  objectives: [
    { t: 'Objectif vérifiable : un résultat, une mesure, une échéance', c: L => X.objOk(L) },
    { t: 'Périmètre tracé : 4 éléments dedans, 3 dehors', c: L => X.SCOPE.every(([id, , v]) => L.fiche.scope[id] === v) },
    { t: 'Chaque livrable a un critère d\'acceptation vérifiable', c: L => X.LIV.every(([id, , , a]) => L.fiche.crit[id] === a) },
    { t: 'Contraintes notées : premier jour possible, date de fin, budget', c: L => !X.ficheIssues(L).some(x => x.s === 'cons') },
    { t: 'Rôles attribués : commanditaire, décideur, chef de projet, équipe, prestataire, utilisateur', c: L => Object.keys(X.ROLEOK).every(id => L.fiche.roles[id] === X.ROLEOK[id]) },
    { t: 'Fiche de projet validée par Karim', c: L => L.fiche.state === 'ok' },
    TRACE(2),
  ],
  hints: [
    'Ouvre d\'abord les notes de la réunion dans « Documents ». Elles contiennent la date de fin, les rôles et les éléments écartés.',
    'Pour l\'objectif et les critères, imagine-toi dans la salle le jour J, avec un chronomètre. Si deux personnes peuvent répondre différemment, la phrase n\'est pas vérifiable.',
    'Le <b>commanditaire</b> demande et signe à la fin ; le <b>décideur</b> arbitre ; le <b>chef de projet</b> organise. Le premier jour possible est le lundi qui suit le 30 avril. La salle doit être prête le 4 juin, pas le 14.',
    'Objectif : « Ouvrir une salle de 12 postes… », « où chaque poste démarre en moins de deux minutes », « prête le vendredi 4 juin 2027 ». Contraintes : 03/05/2027, 04/06/2027, 14 000. Rôles : Amandine commanditaire, Karim décideur, toi chef de projet, Hugo équipe, Ondalis prestataire, Samir utilisateur. Puis « Envoyer à Karim » : s\'il refuse, il dit pourquoi.',
  ],
  solutionSteps: [
    'Fiche de projet, Objectif : « Ouvrir une salle de 12 postes pour s\'entraîner au logiciel de billetterie », « où chaque poste démarre en moins de deux minutes », « prête le vendredi 4 juin 2027 au plus tard ».',
    'Périmètre : dedans, câblage, 12 postes, comptes, guide ; dehors, caisses, imprimante, contenu du cours.',
    'Livrables : 14 prises à 1 Gbit/s ; 12 postes en moins de 2 minutes ; 12 comptes limités au dossier « Formation » ; Samir démarre la salle seul en moins de 10 minutes.',
    'Contraintes : premier jour 03/05/2027, date de fin 04/06/2027, budget 14 000 €.',
    'Rôles : Amandine commanditaire, Karim décideur, toi chef de projet, Hugo équipe projet, Ondalis prestataire, Samir utilisateur. Puis « Envoyer à Karim ».',
    TR_STEP,
  ],
  solve: L => X.SOL[2](L),
},
// ===================================================================== 3
{ id: 'btsprojet-3', n: 3, title: 'Découper l\'éléphant', level: 'Fondation', mins: 30, routers: {}, consoles: ['prj'], firstWindow: 'c:prj', route: 'lots',
  brief: `<p>Lundi 19 avril. La fiche est validée. Hugo a importé un vieux tableur dans « Lots de travaux » : c'est un début, mais rien n'est planifiable en l'état.</p>
<ul><li>Retire ce qui n'est pas dans le périmètre.</li><li>Découpe la tâche de 10 jours en tâches de <b>3 jours au plus</b> (les notes de Hugo t'aident).</li><li>Fais commencer chaque sujet par un verbe : une tâche, c'est une action.</li><li>Vérifie que chaque livrable de la fiche a au moins une tâche, et que chaque tâche a une durée et une personne.</li></ul>`,
  objectives: [
    { t: 'Aucune tâche hors périmètre', c: L => X.leaf(L).length > 8 && !X.leaf(L).some(t => /caisse/.test(X.util.norm(t.t))) },
    { t: 'La tâche #203 est découpée en 3 tâches ou plus, de 3 jours au plus', c: L => { const k = X.wp(L, 203) ? X.kids(L, 203) : []; return k.length >= 3 && k.every(t => +t.d > 0 && +t.d <= 3); } },
    { t: 'Chaque tâche commence par un verbe à l\'infinitif', c: L => X.leaf(L).length > 8 && !X.wbsIssues(L).some(x => x.k === 'verbe') },
    { t: 'Le guide du formateur est produit par une tâche', c: L => X.leaf(L).some(t => t.liv === 'L4' && X.isVerb(t.t)) },
    { t: 'Chaque tâche a une durée, une personne et un livrable', c: L => X.leaf(L).length > 8 && !X.wbsIssues(L).some(x => ['duree', 'qui', 'livrable', 'taille', 'manque'].includes(x.k)) },
    TRACE(3),
  ],
  hints: [
    'Lis les notes de Hugo dans « Documents » : il a déjà estimé les morceaux. Puis clique sur un sujet dans « Lots de travaux » : son détail s\'ouvre à côté.',
    'Compare la liste avec la fiche de projet. Une ligne parle de la boutique : elle n\'a rien à faire ici. À l\'inverse, un des quatre livrables n\'a aucune tâche.',
    'Ouvre #203, puis « Ajouter un enfant » : une fois par morceau. La tâche devient alors un <b>lot</b>, et sa durée est la somme de ses enfants. « Le réseau » n\'est pas une action : que doit faire Quentin ?',
    'Supprime #204. Renomme #103 « Installer le switch et le VLAN formation ». Sous #203 : « Préparer le poste modèle » (2 j, toi), « Installer les 12 postes » (3 j, Hugo), « Installer le logiciel de billetterie en mode démonstration » (1 j, Hugo). Sur #302 : 1 jour, Quentin. Sous #400 : « Rédiger le guide du formateur » (2 j, toi, livrable « Guide du formateur »). Chaque tâche a ainsi un nom, une durée et un résultat.',
  ],
  solutionSteps: [
    'Lots de travaux : ouvre #204 « Remplacer les caisses de la boutique », puis « Supprimer ».',
    'Ouvre #103 et remplace « Le réseau » par « Installer le switch et le VLAN formation ».',
    'Ouvre #203, « Ajouter un enfant » trois fois : « Préparer le poste modèle » (2, toi), « Installer les 12 postes » (3, Hugo), « Installer le logiciel de billetterie en mode démonstration » (1, Hugo).',
    'Ouvre #302 : Travail 1, Assigné à Quentin.',
    'Ouvre #400, « Ajouter un enfant » : « Rédiger le guide du formateur », 2 jours, toi, livrable « Guide du formateur ».',
    TR_STEP,
  ],
  solve: L => X.SOL[3](L),
},
// ===================================================================== 4
{ id: 'btsprojet-4', n: 4, title: 'Un planning qui tient debout', level: 'Intermédiaire', mins: 35, routers: {}, consoles: ['prj'], firstWindow: 'c:prj', route: 'gantt',
  brief: `<p>Mercredi 21 avril. Les tâches sont prêtes, et le diagramme de Gantt annonce une salle finie le <b>31 mai</b>. C'est trop beau : il fait installer les 12 postes avant leur livraison, et travailler tout le monde les jours fériés.</p>
<ul><li>Règle le calendrier : jours fériés et jours travaillés (document « Absences et jours fermés »).</li><li>Corrige les liens entre tâches : certains sont faux, d'autres manquent (document « Qui attend quoi ? »).</li><li>Supprime les absences et les surcharges signalées. D'autres apparaîtront en corrigeant : c'est normal.</li><li>Quand la salle est prête le 4 juin au plus tard, enregistre la <b>référence</b>.</li></ul>`,
  objectives: [
    { t: 'Calendrier réglé : deux jours fériés, et un vendredi travaillé', c: L => X.calOk(L) },
    { t: 'Aucun faux lien : le câblage et les comptes n\'attendent plus les PC', c: L => !X.depIssues(L).some(x => x.k === 'faux') && !X.reaches(L, 102, 202) && !X.reaches(L, 301, 202) },
    { t: 'Tous les vrais liens sont posés', c: L => !X.depIssues(L).some(x => x.k === 'manque') },
    { t: 'Personne n\'est absent ni prévu à deux endroits à la fois', c: L => !X.plan(L).cycle && !X.conflicts(L).length },
    { t: 'Salle prête le 4 juin au plus tard, avec le bon calendrier et les vrais liens', c: L => X.calOk(L) && !X.depIssues(L).length && ready(L) },
    { t: 'Planning de référence enregistré après les corrections', c: L => X.baseOk(L) && X.calOk(L) && !X.depIssues(L).length && !X.conflicts(L).length && ready(L) },
    TRACE(4),
  ],
  hints: [
    'Commence par « Paramètres », « Jours non travaillés ». Un calendrier faux donne des dates fausses, même avec de bons liens.',
    'Pour chaque lien, pose une question : « cette tâche utilise-t-elle le résultat de l\'autre ? ». Ondalis a besoin de ton plan, pas des PC. Les comptes n\'ont besoin ni du câblage ni des PC. En revanche, on n\'installe pas 12 postes qui ne sont pas livrés.',
    'Tâche #102 : retire le lien avec #202, ajoute #101. Tâche #301 : retire #213, ajoute #211 (tu finis d\'abord le poste modèle). Ajoute #202 avant #103 et avant #212, et #302 avant #401. Regarde ensuite les alertes au-dessus du diagramme : deux tâches tombent pendant ta semaine de cours, une autre pendant la formation de Quentin.',
    'Fériés : coche le 6 et le 17 mai seulement. Liens : comme l\'indice précédent. Absences : ouvre #212 et assigne Hugo ; ouvre #404 et mets « Pas avant le » 31/05/2027, ton retour ; ouvre #302 et mets 13/05/2027, le retour de Quentin. La salle est prête le 2 juin. Clique enfin sur « Enregistrer la référence » : c\'est la photo du planning à laquelle on comparera la réalité.',
  ],
  solutionSteps: [
    'Paramètres, Jours non travaillés : coche le jeudi 6 mai et le lundi 17 mai, laisse le reste décoché.',
    'Diagrammes de Gantt : ouvre #102, retire #202, ajoute #101. Ouvre #301, retire #213, ajoute #211.',
    'Ajoute #202 comme prédécesseur de #103 et de #212, puis #302 comme prédécesseur de #401.',
    'Ouvre #212 : assigné à Hugo. Ouvre #404 : pas avant le 31/05/2027. Ouvre #302 : pas avant le 13/05/2027.',
    'La salle est prête le 2 juin : « Enregistrer la référence ».',
    TR_STEP,
  ],
  solve: L => X.SOL[4](L),
},
// ===================================================================== 5
{ id: 'btsprojet-5', n: 5, title: 'Et si… ?', level: 'Intermédiaire', mins: 25, routers: {}, consoles: ['prj'], firstWindow: 'c:prj', route: 'risques',
  brief: `<p>Lundi 26 avril, une semaine avant les travaux. Karim ouvre le bilan du projet « Accueil » de 2025 : huit jours de retard. « Je ne veux pas revivre ça. Montre-moi ce qui peut mal tourner, et ce que tu fais pour l'éviter. »</p>
<ul><li>Note la probabilité et l'impact de chaque risque, à partir des documents.</li><li>Choisis une réponse, une parade qui agit <b>avant</b> le problème, et une personne qui surveille.</li><li>Un risque peut simplement être accepté : lequel ?</li><li>Il en manque un : que se passe-t-il pendant ta semaine de cours ? Ajoute-le.</li><li>Transforme la parade du risque le plus fort en tâche.</li></ul>`,
  objectives: [
    { t: 'Les 4 risques sont cotés d\'après les documents', c: L => ['R1', 'R2', 'R3', 'R4'].every(id => { const r = L.risks.find(x => x.id === id), d = X.RISK[id]; return r.p >= d[1][0] && r.p <= d[1][1] && r.i >= d[2][0] && r.i <= d[2][1]; }) },
    { t: 'Les risques sérieux ont une réponse et une parade qui agit à temps', c: L => ['R1', 'R2', 'R3'].every(id => { const r = L.risks.find(x => x.id === id), d = X.RISK[id]; return d[3].includes(r.rep) && !!d[4][r.act] && d[4][r.act][1]; }) },
    { t: 'Chaque risque à surveiller a une personne', c: L => L.risks.every(r => r.rep === 'Accepter' || !!r.own) && L.risks.some(r => r.own) },
    { t: 'Le risque sans conséquence est accepté', c: L => L.risks.find(r => r.id === 'R4').rep === 'Accepter' },
    { t: 'Un risque trouvé par toi est ajouté, coté et traité', c: L => L.risks.some(r => !X.RISK[r.id] && r.p && r.i && r.rep && (r.rep === 'Accepter' || (r.own && X.util.words(r.actT) >= 3))) },
    { t: 'La parade du risque le plus fort est devenue une tâche', c: L => { const r = L.risks.find(x => x.id === 'R1'); return !!r.wp && !!X.wp(L, r.wp); } },
    TRACE(5),
  ],
  hints: [
    'Deux documents nouveaux : le bilan du projet « Accueil » et la confirmation du fournisseur. Ils disent ce qui est <b>déjà arrivé</b> : c\'est la meilleure base pour estimer une probabilité.',
    'Pour l\'impact, imagine le matin du 14 juin. Pas de PC livrés : la session tombe à l\'eau, impact 4. Un écran gris au lieu de noir : personne ne le remarquera, impact 1.',
    'Une bonne parade agit avant le problème. « Appeler si rien n\'arrive » vient après : trop tard. « Annuler les faux billets chaque soir » répare, mais n\'empêche rien. Pour ton absence, qui connaît les réglages du poste modèle à part toi ?',
    'R1 : 3 × 4, Réduire, livraison en deux fois et suivi, Léa. R2 : 3 × 2, Réduire, mesurer les anciennes prises dès le premier matin, Quentin. R3 : 2 × 4, Éviter, mode démonstration, Hugo. R4 : 1 × 1, Accepter. Ajoute « Si je suis en semaine de cours pendant l\'installation, alors personne ne saura comment le poste modèle est réglé », 3 × 3, avec ta parade. Enfin, sur R1, « En faire une tâche » : une parade sans tâche reste une bonne intention.',
  ],
  solutionSteps: [
    'Risques : R1 probabilité 3, impact 4, « Réduire », « Demander une livraison en deux fois… », Léa.',
    'R2 : 3 et 2, « Réduire », « Demander à Ondalis de mesurer… », Quentin. R3 : 2 et 4, « Éviter », « Installer le logiciel en mode démonstration… », Hugo. R4 : 1 et 1, « Accepter ».',
    '« Ajouter un risque » : si je suis en semaine de cours pendant l\'installation, alors personne ne saura comment le poste modèle est réglé ; 3 et 3 ; Réduire ; écrire les réglages et les montrer à Hugo ; toi.',
    'Sur R1 : « En faire une tâche ».',
    TR_STEP,
  ],
  solve: L => X.SOL[5](L),
},
// ===================================================================== 6
{ id: 'btsprojet-6', n: 6, title: 'Une semaine de sprint', level: 'Avancé', mins: 40, routers: {}, consoles: ['prj'], firstWindow: 'c:prj', route: 'backlogs',
  brief: `<p>Lundi 10 mai. Pendant qu'on attend les PC, Samir demande une petite <b>page de réservation</b> de la salle. Il ne sait pas encore à quoi elle doit ressembler : Karim propose un sprint d'une semaine, avec Hugo et toi.</p>
<ul><li>Lis le courriel de Samir : il manque une histoire dans le backlog. Écris-la.</li><li>Donne une valeur à chaque histoire et range le backlog, l'indispensable en haut.</li><li>Choisis l'objectif et au plus <b>8 points</b>. Règle le tableau : une colonne « À vérifier », une limite sur « En cours ».</li><li>Lance le sprint et fais passer les jours. Un blocage arrivera : traite-le.</li><li>Finis par la revue et la rétrospective.</li></ul>`,
  objectives: [
    { t: 'L\'histoire oubliée est écrite : en tant que…, je veux…, afin de…', c: L => !!X.ownStory(L) },
    { t: 'Backlog rangé par valeur, l\'indispensable en haut', c: L => X.orderOk(L) },
    { t: 'Sprint lancé avec un objectif utile à Samir et 8 points au plus', c: L => ['run', 'closed'].includes(L.ag.state) && L.ag.goal === 0 && L.ag.pts <= X.CAP && L.ag.sel.includes('U1') && L.ag.sel.includes('U2') },
    { t: 'Tableau du sprint réglé : colonne de vérification et limite de 1 à 3 sur « En cours »', c: L => { const B = L.boards.sp; const d = B.cols.find(c => c.id === 'doing'); return B.cols.some(c => c.id === 'check') && d.lim >= 1 && d.lim <= 3; } },
    { t: 'Le blocage est signalé et levé', c: L => L.boards.sp.cards.some(k => k.id === 'U1' && k.unb && !k.blk) },
    { t: 'Les deux histoires indispensables sont terminées et vérifiées par quelqu\'un d\'autre', c: L => ['U1', 'U2'].every(id => L.boards.sp.cards.some(k => k.id === id && k.col === 'done' && k.chk && k.chk !== k.who)) },
    { t: 'Revue et rétrospective faites, avec une amélioration réaliste', c: L => L.ag.state === 'closed' && L.ag.retro === 1 },
    TRACE(6),
  ],
  hints: [
    'Dans son courriel, Samir écrit « j\'oubliais ». Aucune histoire du backlog ne parle de ça. « Nouvelle histoire » demande trois morceaux : qui, quoi, pourquoi.',
    'Valeurs : Samir dit lui-même ce qui est indispensable, utile ou de confort. Utilise les flèches pour monter les histoires indispensables. Une histoire à 3 points de confort ne doit pas prendre la place de deux histoires utiles.',
    'Avant de lancer, va dans « Paramètres », « Colonnes des tableaux », tableau « Page de réservation » : ajoute « À vérifier » et fixe la limite de « En cours » à 2. Pendant le sprint, <b>une seule carte par personne</b> : à deux cartes de front, chacun avance bien moins vite.',
    'Sprint : objectif « Samir peut voir les créneaux libres et réserver la salle », histoires « voir », « réserver », « confirmation » et « annuler ». Assigne « voir » à toi et « réserver » à Hugo, passe-les « En cours », puis « Jour suivant ». Quand la carte se bloque : « Lever le blocage », « Signaler le blocage et demander à Quentin un accès ». Une carte finie passe par « À vérifier », où l\'autre la vérifie, avant « Terminé ». À la fin : « Clore le sprint », avec l\'avis de Samir et « Demander les accès avant le début du prochain sprint ».',
  ],
  solutionSteps: [
    'Backlogs, « Nouvelle histoire » : en tant que formateur, je veux annuler ma réservation, afin de libérer la salle pour les autres ; 1 point ; « Utile ».',
    'Valeurs : voir et réserver « Indispensable », confirmation « Utile », export et couleur « Confort ». Range avec les flèches.',
    'Coche voir (3), réserver (2), confirmation (1) et annuler (1). Objectif : « Samir peut voir les créneaux libres et réserver la salle ».',
    'Paramètres, Colonnes des tableaux, « Page de réservation » : ajoute « À vérifier », limite 2 sur « En cours ». Backlogs : « Lancer le sprint ».',
    'Tableaux : « voir » pour toi, « réserver » pour Hugo, une carte à la fois. « Jour suivant », lève le blocage en demandant un accès à Quentin, continue, fais vérifier chaque carte par l\'autre.',
    'Backlogs : note l\'avis de Samir, choisis « Demander les accès à la base avant le début du prochain sprint », puis « Clore le sprint ».',
    TR_STEP,
  ],
  solve: L => X.SOL[6](L),
},
// ===================================================================== 7
{ id: 'btsprojet-7', n: 7, title: 'Le colis n\'est pas là', level: 'Avancé', mins: 35, routers: {}, consoles: ['prj'], firstWindow: 'c:prj', route: 'suivi',
  brief: `<p>Vendredi 21 mai, 14 h. Les PC devaient arriver hier. Ils arriveront mardi soir. Karim passe à 16 h : « Où en est-on, pourquoi, et que proposes-tu ? »</p>
<ul><li>Saisis le <b>temps passé</b> et le <b>travail restant</b> des quatre tâches relevées par l'équipe.</li><li>Explique chaque écart, et trouve celui qui repousse vraiment la salle.</li><li>Reporte l'avenant d'Ondalis dans le budget.</li><li>Fais décider une action par la bonne personne. La salle doit redevenir prête le 4 juin au plus tard.</li></ul>
<p>Attention : n'écrase pas la référence. Sans elle, l'écart devient invisible.</p>`,
  objectives: [
    { t: 'Temps passé et travail restant saisis pour les 4 tâches', c: L => X.trackOk(L) },
    { t: 'Chaque écart est expliqué par sa vraie cause', c: L => Object.keys(X.CAUSEOK).every(id => L.ec[id] === X.CAUSEOK[id]) },
    { t: 'La tâche qui repousse la fin du projet est identifiée', c: L => L.ec.key === 202 },
    { t: 'Le budget du câblage tient compte de l\'avenant', c: L => L.bud.B3 === 3280 },
    { t: 'Une action est décidée par la personne qui arbitre, sans toucher aux tests ni à la date', c: L => !!L.dec && L.dec.ok && L.dec.by === 'karim' && !!X.wp(L, 401) && +X.wp(L, 401).d === 2 },
    { t: 'La salle est de nouveau prête le 4 juin au plus tard, et la référence est intacte', c: L => X.trackOk(L) && ready(L) && !!L.base && L.base.ready === '2027-06-02' },
    TRACE(7),
  ],
  hints: [
    'Les chiffres sont dans « Feuilles de temps au vendredi 21 mai ». Une tâche terminée a un travail restant de 0, pas une case vide.',
    'Écart = temps passé + travail restant − travail prévu. Un écart négatif est une bonne nouvelle, et il s\'explique aussi. Les causes sont écrites dans les documents.',
    'Trois tâches ont pris du retard, une seule repousse la salle. Ouvre le Gantt et regarde les marges : le câblage avait de la marge, la livraison n\'en avait aucune. Le lien entre écart et date passe par là.',
    'Saisie : #102 4 et 0 ; #202 11 et 2 ; #211 2 et 1 ; #301 0,5 et 0. Causes : vieilles prises, fournisseur, information demandée trop tard, script. Tâche clé : #202. Budget : Câblage 3 280 €. Décision : « Affecter Léa en renfort sur l\'installation des 12 postes », prise par Karim, car c\'est lui l\'arbitre. La salle revient au 4 juin.',
  ],
  solutionSteps: [
    'Suivi : #102 passé 4, restant 0 ; #202 passé 11, restant 2 ; #211 passé 2, restant 1 ; #301 passé 0,5, restant 0.',
    'Causes : #102 travaux imprévus sur de vieilles prises ; #202 le fournisseur a livré plus tard ; #211 une information demandée trop tard ; #301 un script a remplacé un travail manuel.',
    'Tâche qui repousse la salle : #202.',
    'Budget : Câblage par Ondalis, montant réel 3 280 €.',
    'Suivi, « Proposer une action » : « Affecter Léa en renfort… », décision prise par Karim Haddad.',
    TR_STEP,
  ],
  solve: L => X.SOL[7](L),
},
// ===================================================================== 8
{ id: 'btsprojet-8', n: 8, title: 'Livrer la salle', level: 'Avancé', mins: 45, routers: {}, consoles: ['prj'], firstWindow: 'c:prj', route: 'home',
  brief: `<p>Mercredi 9 juin. La session commence lundi. Léa a testé la salle : tout n'est pas parfait. Tu mènes la fin du projet, seul.</p>
<ul><li><b>Recette</b> : compare chaque mesure du cahier de tests à son critère et donne ton verdict. Fais corriger ce qui doit l'être.</li><li>Obtiens la signature du <b>procès-verbal</b> par la bonne personne.</li><li>Reporte les <b>factures</b> dans le budget.</li><li>Réponds à Amandine par un <b>compte rendu</b> clair, sans jargon.</li><li>Range le <b>dossier de projet</b>, écris le bilan, puis clos le projet.</li></ul>`,
  objectives: [
    { t: 'Le défaut de droits est corrigé et contrôlé une deuxième fois', c: L => !!(L.rec.fix.L3 && L.rec.fix.L3.done && L.rec.fix.L3.a === X.FIXOK.L3) },
    { t: 'Les 4 livrables ont le bon verdict, et la réserve a une action datée', c: L => X.recOk(L) },
    { t: 'Procès-verbal signé par la personne qui a demandé la salle', c: L => !!L.rec.pv && L.rec.pv.by === 'amandine' },
    { t: 'Les 5 factures sont reportées, et l\'écart tient dans la réserve', c: L => Object.keys(X.FACT).every(k => L.bud[k] === X.FACT[k]) && X.budget(L).left >= 0 },
    { t: 'Compte rendu envoyé à Amandine : chiffré, expliqué, sans jargon, avec une action datée', c: L => !!L.cr.sent && L.cr.to === 'amandine' && X.crOk(L.cr) },
    { t: 'Dossier complet, bilan écrit, projet clos', c: L => !!L.closed && X.dossOk(L) },
    TRACE(8),
  ],
  hints: [
    'Commence par les trois documents du 9 juin. Puis « Livrables et recette » : pour chaque livrable, le critère est à gauche et la mesure à droite. Le verdict vient de la comparaison, pas de l\'impression générale.',
    'Un défaut gênant mais sans danger s\'accepte <b>avec réserve</b>, si une action et une date sont prévues. Un saisonnier qui ouvre les bulletins de paie, non : c\'est <b>non conforme</b>, à corriger avant de livrer.',
    'Une correction supprime la cause : demander de ne pas ouvrir le dossier ne change rien aux droits. Après la correction, « Refaire le contrôle » puis change le verdict. Pour le compte rendu, la relecture à droite signale chaque point qui manque.',
    'Verdicts : L1 et L4 conformes, L2 avec réserve (remplacer le disque, Hugo, 11/06/2027), L3 non conforme (retirer forma05 du groupe, Quentin, 09/06/2027), puis « Refaire le contrôle » et « Conforme ». PV signé par Amandine. Factures : 6 240, 655, 3 280, 1 090, 912. Compte rendu : combien de prises et de postes, ce qui ne va pas « car… », la date du 14 juin, une action complète. Dossier : la version validée, à jour, signée ou corrigée de chaque pièce. Puis bilan et « Clore le projet ».',
  ],
  solutionSteps: [
    'Livrables et recette : L1 « Conforme », L4 « Conforme », L2 « Accepté avec réserve », L3 « Non conforme ».',
    'L3 : « Retirer forma05 du groupe… », Quentin, 09/06/2027, « Refaire le contrôle », puis verdict « Conforme ». L2 : « Remplacer le disque du poste 07 », Hugo, 11/06/2027.',
    'Procès-verbal : signé par Amandine Brun.',
    'Budget : 6 240, 655, 3 280, 1 090 et 912 €.',
    'Comptes rendus : destinataire Amandine, faits chiffrés, écarts avec leur cause, décisions avec la date du 14 juin, une action (quoi, qui, quand), puis « Envoyer ».',
    'Dossier de projet : la bonne version de chaque pièce, le bilan en trois cases, « Clore le projet ».',
    TR_STEP,
  ],
  solve: L => X.SOL[8](L),
},
];
})(typeof window !== 'undefined' ? window : globalThis);

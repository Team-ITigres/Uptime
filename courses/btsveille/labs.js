/* Uptime · BTS SIO, btsveille — missions (window.LABS). Cours 100 % console : solutionSteps + solve(L, api).
   Chaque objectif relit l'état de « Mon espace pro » (évaluations, flux, fiches, CV, profil, portfolio), jamais la frappe.
   Les missions s'enchaînent : la mission n rejoue les solutions 1 à n-1, puis avance la date. */
(function (G) {
'use strict';
const D = G.BV; const { DT, norm } = D.util;
const act = (L, op, a) => D.act(L, op, a);
const open = (L, ...r) => r.forEach(x => D.visit(L, x));
const note = (L, n, did, why, chk) => act(L, 'note.save', { n, did, why, chk });

// ---------------------------------------------------------------- solutions, réutilisées comme état de départ des missions suivantes
function S1(L) {
  open(L, 'metiers/tsup', 'metiers/tsr', 'metiers/soc'); act(L, 'job.target', { id: 'tsr' });
  D.SKILLS.forEach(s => act(L, 'pos.set', { sid: s.id, lv: s.max }));
  act(L, 'need.add', { sid: 'lin' }); act(L, 'need.set', { sid: 'lin', patch: { goal: 'Je sais redémarrer un service sous Linux et lire son journal, sans notes.', by: '2027-02-26', how: 'labo', situ: 'w1' } });
  act(L, 'need.add', { sid: 'doc' }); act(L, 'need.set', { sid: 'doc', patch: { goal: 'Je sais rédiger une procédure qu\'un nouveau collègue suit sans me poser de question.', by: '2027-02-12', how: 'binome', situ: 'w2' } });
  note(L, 1, 'J\'ai comparé mon carnet aux attentes de trois métiers et choisi deux besoins de formation.', 'Pour travailler ce qui manque vraiment, au lieu de tout revoir.', 'Chaque niveau s\'appuie sur une ligne du carnet, Léa a relu.');
}
function S2(L) {
  ['cours', 'doco', 'vm', 'simu', 'txt', 'tutrice', 'ia'].forEach(id => act(L, 'tool.toggle', { id }));
  act(L, 'env.set', { patch: { backup: 'auto', data: true, check: true } });
  [['lun', 'cours', 40], ['mar', 'revision', 20], ['mer', 'pratique', 60], ['ven', 'revision', 20], ['sam', 'pratique', 60]].forEach(([day, a, min]) => act(L, 'plan.set', { day, act: a, min }));
  act(L, 'journal.add', { did: 'J\'ai redémarré un service sur une machine virtuelle, trois fois de suite.', hard: 'Je confonds encore le nom du service et le nom du programme.', next: 'Demain, je lis le journal du service.' });
  note(L, 2, 'J\'ai organisé mon environnement d\'apprentissage : quatre zones, cinq séances courtes par semaine.', 'Pour apprendre régulièrement sans toucher aux machines d\'Aurora.', 'J\'ai tenu la première semaine et récupéré une note depuis la copie.');
}
const EV = (L, id) => { const p = D.page(id); D.visit(L, 'search/' + id); act(L, 'eval.set', { id, patch: { who: p.who, dt: p.dt, goal: p.goal, ver: p.ver } }); };
function S3(L) {
  act(L, 'search.run', { q: 'windows 10 mises à jour' }); act(L, 'search.run', { q: 'windows 10 "mises à jour de sécurité" after:2025 -gratuit' }); act(L, 'search.run', { q: 'windows 10 site:learn.microsoft.com' });
  ['ms1', 'pr1', 'bl1', 'sh1', 'ia1'].forEach(id => EV(L, id));
  act(L, 'keep.toggle', { id: 'ms1' }); act(L, 'keep.toggle', { id: 'pr1' }); act(L, 'answer.set', { id: 'a1' }); act(L, 'answer.send');
  note(L, 3, 'J\'ai cherché, évalué cinq pages et répondu à Léa avec deux sources indépendantes.', 'Pour décider du sort d\'un poste sur une information sûre et datée.', 'La page du fabricant et un article signé donnent la même date.');
}
function S4(L) {
  ['dimanche', 'deals', 'rumeur'].forEach(id => act(L, 'feed.del', { id }));
  act(L, 'feed.add', { id: 'certa', folder: D.FOLDERS[0] }); ['certv', 'cyberm', 'cnil', 'nova', 'impr', 'cable', 'terrain', 'horizon', 'nour', 'deb'].forEach(id => act(L, 'feed.add', { id }));
  act(L, 'feed.folder', { id: 'nour', folder: D.FOLDERS[2] }); act(L, 'feed.rule', { id: 'certv', kw: 'NovaGate' });
  act(L, 'alert.add', { q: '"ImprimeFlux" faille', freq: 'day', to: 'rss' }); ['lun', 'mer', 'ven'].forEach(day => act(L, 'rdv.set', { day, on: true }));
  note(L, 4, 'J\'ai choisi onze flux, filtré le plus bavard et créé une alerte sur un produit d\'Aurora.', 'Pour être prévenu de ce qui nous concerne en moins de vingt minutes par jour.', 'Le compteur affiche mon temps de lecture, et mes rendez-vous sont fixés.');
}
const F = (L, aid, kind, more, patch) => { const id = act(L, 'fiche.new', { src: aid }); more.forEach(x => act(L, 'fiche.src', { id, aid: x })); act(L, 'fiche.set', { id, patch: Object.assign({ kind }, patch) }); return id; };
function S5(L) {
  open(L, 'reader/x14', 'reader/x15', 'reader/x07'); act(L, 'art.warn', { id: 'x14', how: 'now' });
  const a = F(L, 'x14', 'menace', ['x15'], { t: 'NovaGate : passer en version 5.3 sans attendre', res: 'Des attaquants utilisent déjà une faille du boîtier qui permet de travailler à distance. Elle ouvre la page de réglage à un inconnu. Le fabricant a sorti la version 5.3 le 26 janvier 2027 ; celles d\'avant sont concernées.', imp: 'Le boîtier du stade est en version 5.1 : il est touché.', act: 'Installer la 5.3 ce soir après la fermeture (quatre minutes de coupure), puis relire les journaux.' });
  const b = F(L, 'x07', 'techno', [], { t: 'Clés d\'accès : se connecter sans mot de passe', res: 'Au lieu de taper un mot de passe, on déverrouille son téléphone ou son ordinateur, qui prouve notre identité au site. Rien à voler sur une page piégée. Reste à prévoir la perte de l\'appareil et les postes partagés.', cit: 'Le site ne reçoit jamais ce secret : une fausse page ne peut pas le voler.', imp: 'La billetterie partage ses postes : le sujet n\'est pas simple pour nous.', act: 'En parler à Karim au prochain point, sans rien changer pour l\'instant.' });
  act(L, 'bull.set', { patch: { t: 'Veille du 28 janvier 2027', intro: 'Une urgence déjà traitée par Karim, et une idée pour plus tard. Cinq minutes de lecture.', to: 'eq' } }); [a, b].forEach(id => act(L, 'bull.item', { id })); act(L, 'bull.send');
  note(L, 5, 'J\'ai signalé une faille le matin même, puis rédigé deux fiches et envoyé un bulletin à l\'équipe.', 'Pour que l\'équipe corrige vite et garde une trace de l\'information.', 'Karim a confirmé la mise à jour le soir, avec le numéro de version.');
}
const CVX = { e1: 'Installé huit postes Windows pour la billetterie et recensé quarante écrans dans l\'inventaire, contrôlé avec ma tutrice', e2: 'Traité 63 tickets en décembre, chacun avec un compte rendu ; trouvé un conflit d\'adresses qui coupait le réseau d\'un collègue', e3: 'Accueilli jusqu\'à 80 vacanciers par jour et tenu la caisse, sans écart sur deux mois' };
function cvFix(L) {
  act(L, 'cv.set', { patch: { title: 'BTS SIO SISR en alternance : support, systèmes et réseaux', mail: 'camille.arnaud@mail.example' } }); ['birth', 'family', 'secu'].forEach(k => act(L, 'cv.on', { k, on: false }));
  Object.entries(CVX).forEach(([id, x]) => act(L, 'cv.line', { id, patch: { x } })); act(L, 'cv.line', { id: 'f3', patch: { on: false } }); act(L, 'cv.line', { id: 'l1', patch: { on: false } }); act(L, 'cv.line', { id: 'l2', patch: { on: true } });
  [['win', 2], ['lin', 1], ['net', 2], ['pc', 3], ['tick', 2]].forEach(([id, lv]) => act(L, 'cv.skill', { id, lv }));
  while (L.cv.order.indexOf('loi') < 4) act(L, 'cv.move', { k: 'loi', dir: 1 }); while (L.cv.order.indexOf('exp') > 0) act(L, 'cv.move', { k: 'exp', dir: -1 });
}
function S6(L) {
  open(L, 'offre'); cvFix(L);
  act(L, 'letter.set', { patch: { to: 'Madame Faure', obj: 'Candidature à l\'immersion de juin 2027', vous: D.LBANK.vous[0], moi: D.LBANK.moi[0], nous: D.LBANK.nous[0], end: 'std' } });
  act(L, 'apply.set', { patch: { to: D.OFFER.mail, obj: 'Immersion juin 2027 Camille Arnaud', cv: D.FILESCV[0], lm: D.FILESLM[0], msg: 'Bonjour Madame Faure,\nVous trouverez ci-joint mon CV et ma lettre pour l\'immersion de juin. Je reste à votre disposition.\nCamille Arnaud' } });
  act(L, 'apply.send'); act(L, 'apply.set', { patch: { relance: '2027-02-12' } });
  note(L, 6, 'J\'ai réécrit mon CV et ma lettre pour une offre précise, puis envoyé ma candidature.', 'Pour montrer des faits en lien avec les missions proposées.', 'Le CV tient sur une page et reprend les mots de l\'offre que je peux prouver.');
}
function S7(L) {
  act(L, 'prof.set', { patch: { head: 'BTS SIO SISR en alternance chez Aurora, support et réseau', about: 'En première année de BTS SIO, je travaille au centre de services d\'Aurora. En décembre, j\'ai clos 63 tickets et installé huit postes. Je progresse en Linux et je partage ma veille sur la sécurité. Je cherche à découvrir le métier de technicien systèmes et réseaux.', photo: 'pro', since: '2026-09' } });
  ['win', 'net', 'tick', 'pc'].forEach(id => act(L, 'prof.skill', { id }));
  [['page', 'public'], ['mail', 'reseau'], ['tel', 'moi'], ['birth', 'moi'], ['home', 'moi']].forEach(([k, v]) => act(L, 'prof.vis', { k, v }));
  ['o1', 'o3'].forEach(id => act(L, 'prof.del', { id })); [['i1', 'oui'], ['i2', 'oui'], ['i3', 'non']].forEach(([id, v]) => act(L, 'prof.inv', { id, v }));
  D.TRACES.forEach(t => act(L, 'trace.set', { id: t.id, v: t.ok[0] }));
  note(L, 7, 'J\'ai réglé mon profil professionnel et trié ce que le web dit de moi.', 'Pour que la première page de résultats aide ma candidature.', 'J\'ai cherché mon nom sans être connecté : seul le profil utile apparaît.');
}
const RX = {
  ra: { ctx: 'Aurora, billetterie du stade, octobre et novembre 2026. Je travaillais avec ma tutrice.', need: 'Huit ordinateurs neufs devaient être prêts avant l\'ouverture de la vente des abonnements.', me: 'J\'ai créé les comptes, installé les logiciels, ajouté chaque poste à l\'inventaire, puis montré l\'usage aux vendeuses.', chk: 'J\'ai contrôlé chaque poste avec une liste. Deux semaines après, aucun ticket ne concernait ces 8 postes.', p: ['p2', 'p6', 'p7'] },
  rb: { ctx: 'Aurora, centre de services, décembre 2026, un mois avec beaucoup de demandes avant les fêtes.', need: 'Il fallait répondre dans l\'ordre d\'urgence et laisser une trace utile aux collègues.', me: 'J\'ai trié les demandes avec la grille de l\'équipe, traité 63 tickets et trouvé la cause d\'un conflit d\'adresses.', chk: 'Ma tutrice a relu mes comptes rendus. Le temps moyen par ticket est passé de 50 à 35 minutes.', p: ['p1', 'p4', 'p7'] },
  rc: { ctx: 'Aurora, service informatique, janvier et février 2027. Je mène cette veille en autonomie.', need: 'L\'équipe découvrait les failles trop tard, au hasard des conversations.', me: 'J\'ai choisi onze flux, fixé trois rendez-vous par semaine et rédigé un bulletin pour l\'équipe.', chk: 'Une faille signalée le matin a été corrigée le soir même. L\'équipe lit le bulletin chaque semaine.', p: ['p5', 'p7'] },
};
function S8(L) {
  open(L, 'reader/x23', 'reader/x24'); act(L, 'art.warn', { id: 'x23', how: 'now' });
  F(L, 'x23', 'menace', ['x24'], { t: 'ImprimeFlux : installer la version 8.4', res: 'Un faux fichier de billet peut lancer un programme sur le poste qui l\'ouvre, et des attaquants s\'en servent déjà. L\'éditeur a sorti la 8.4 le 25 février 2027 ; tout ce qui précède est concerné.', imp: 'La billetterie utilise la version 8.1 sur ses postes de vente.', act: 'Mettre à jour ce midi et rappeler aux vendeuses de ne pas ouvrir les fichiers reçus par messagerie.' });
  for (const [id, r] of Object.entries(RX)) { act(L, 'real.set', { id, patch: { ctx: r.ctx, need: r.need, me: r.me, chk: r.chk } }); r.p.forEach(p => { act(L, 'real.proof', { id, p }); const f = D.proof(p); if (f.c && !L.anon[p]) act(L, 'proof.anon', { p }); }); }
  D.DOSS.forEach(d => d.must.forEach(c => act(L, 'synth.set', { id: d.id, c }))); D.uncovered(L).forEach(c => act(L, 'gap.set', { c, v: D.GAPOK[c] }));
  act(L, 'proj.set', { k: 'court', v: 'c1' }); act(L, 'proj.set', { k: 'moyen', v: 'm1' }); act(L, 'proj.set', { k: 'long', v: 'l1' });
  act(L, 'site.set', { access: 'public' }); act(L, 'site.test'); D.LINKS.forEach(([id]) => act(L, 'site.fix', { id })); act(L, 'site.pub');
  act(L, 'cv.on', { k: 'link', on: true }); act(L, 'cv.set', { patch: { link: 'camille-arnaud.example' } });
  note(L, 8, 'J\'ai transformé trois dossiers en fiches de réalisation et publié mon portfolio.', 'Pour qu\'un jury comprenne ma part de travail sans que je sois là.', 'J\'ai testé tous les liens sans être connecté et masqué les noms.');
}
D.STEPS_LAB = [S1, S2, S3, S4, S5, S6, S7, S8];

// ---------------------------------------------------------------- prédicats
const kept = n => ({ t: `Garder une trace pour le portfolio : fait, pourquoi, vérifié (Portfolio › Traces gardées)`, c: L => !!L.keep[n] });
const fiches = (L, f) => L.fiches.filter(x => f(x) && x.kind && !D.ficheIssues(L, x).length);
const noIss = (L, ...ks) => !D.cvIssues(L).some(i => ks.includes(i[0]));
const jobsSeen = L => D.JOBS.filter(j => L.seen['metiers/' + j.id]).length;
const FOOT = '<p>Bloqué ? Les indices vont du coup de pouce à la réponse expliquée. Et « Réinitialiser » remet tout au départ : tu ne peux rien casser.</p>';

G.LABS = [
{ id: 'btsveille-1', n: 1, title: 'Où j\'en suis, où je vais', level: 'Fondation', mins: 20, routers: {}, consoles: ['esp'], firstWindow: 'c:esp', start: 'metiers', solve: S1,
  brief: `<p><b>Lundi 11 janvier 2027.</b> Léa prépare ton point de mi-parcours. « Avant de parler de cours, dis-moi où tu veux aller et ce que tu sais déjà faire. Avec des preuves, pas des impressions. »</p>
  <p>Suis l'ordre du menu <b>Apprendre</b> :</p><ol><li><b>Métiers</b> : ouvre trois fiches, puis choisis le métier que tu vises.</li><li><b>Où j'en suis</b> : donne ton niveau pour les douze compétences, en lisant le carnet de Camille à droite.</li><li><b>Mes besoins</b> : retiens deux ou trois écarts, et écris un objectif pour chacun.</li><li><b>Portfolio › Traces gardées</b> : trois lignes pour toi.</li></ol>${FOOT}`,
  objectives: [
    { t: 'Ouvrir au moins trois fiches métier', c: L => jobsSeen(L) >= 3 },
    { t: 'Choisir un métier visé, accessible par l\'option SISR', c: L => !!L.target && D.job(L.target).sisr === 1 },
    { t: 'Évaluer les douze compétences', c: L => D.SKILLS.every(s => L.pos[s.id]) },
    { t: 'Chaque niveau correspond à ce que prouve le carnet', c: L => D.SKILLS.every(s => L.pos[s.id]) && !D.posIssues(L).length },
    { t: 'Retenir deux à quatre besoins, tous liés à un écart avec le métier visé', c: L => L.needs.length >= 2 && L.needs.every(n => D.gaps(L).some(g => g.s === n.sid && g.gap > 0)) },
    { t: 'Donner à chaque besoin un objectif vérifiable, daté, relié à une situation de travail', c: L => L.needs.length >= 2 && L.needs.every(n => !D.goalIssues(n, L.today).length) },
    kept(1),
  ],
  hints: [
    'Commence par <b>Métiers</b>. Clique une carte pour ouvrir la fiche, puis « Accueil » ou « Métiers » dans le fil d\'Ariane (le chemin affiché en haut de la page) pour revenir. Trois fiches suffisent.',
    'Pour chaque compétence, cherche la ligne du carnet qui en parle. « Sans aide » veut dire <b>Fait sans aide</b>. « Léa à côté de moi » veut dire <b>Fait avec de l\'aide</b>. Rien dans le carnet : <b>Jamais fait</b>.',
    'Une compétence monte à « Fait et expliqué à d\'autres » : relis la ligne du 6 octobre. Pour les objectifs, écris ce qu\'une personne debout derrière toi verrait : « Je sais redémarrer… », et non « Je veux progresser ».',
    'Réponse : ordinateur = expliqué à d\'autres ; Windows, réseau, ticket, base de données, menace, sans jargon = sans aide ; Linux, inventaire, programme, procédure = avec de l\'aide ; service du réseau = jamais fait. Besoin « Linux » : « Je sais redémarrer un service sous Linux et lire son journal, sans notes », dans quatre à six semaines, par une maquette, pour la situation où Hugo est absent.',
  ],
  solutionSteps: ['<b>Métiers</b> : ouvrir « support », « systèmes et réseaux » et « cybersécurité », puis cliquer <b>Viser ce métier</b> sur « systèmes et réseaux ».', '<b>Où j\'en suis</b> : cliquer le niveau de chaque compétence d\'après le carnet, puis <b>Demander l\'avis de Léa</b>.', '<b>Mes besoins</b> : cliquer <b>Retenir</b> pour Linux et pour la procédure, écrire l\'objectif, choisir date, moyen et situation.', '<b>Traces gardées</b> : remplir les trois champs, puis <b>Garder cette trace</b>.'] },

{ id: 'btsveille-2', n: 2, title: 'Un bureau pour apprendre', level: 'Fondation', mins: 20, routers: {}, consoles: ['esp'], firstWindow: 'c:esp', start: 'env/outils', solve: S2,
  brief: `<p><b>Jeudi 14 janvier.</b> Hugo te montre son cahier : « J'ai tout appris le dimanche soir pendant quatre heures. Le mercredi, j'avais tout oublié. Ne fais pas comme moi. »</p>
  <p>Construis ton environnement d'apprentissage dans <b>Apprendre › Mon environnement</b> :</p><ul><li><b>Mes outils</b> : au moins une solution solide dans chacune des quatre zones, et aucun outil risqué ;</li><li><b>Mes règles</b> : des notes qui survivent à une panne, et deux engagements ;</li><li><b>Ma semaine</b> : des séances courtes, de la pratique, des révisions espacées ;</li><li><b>Mon journal</b> : une première page.</li></ul>${FOOT}`,
  objectives: [
    { t: 'Une solution solide dans chaque zone : apprendre, pratiquer, retenir, demander', c: L => D.ZONES.every(([z]) => L.tools.some(i => D.tool(i).z === z && D.tool(i).ok)) },
    { t: 'Aucun outil illégal, dangereux ou indiscret, neuf outils au plus', c: L => L.tools.length >= 4 && !D.envIssues(L).length },
    { t: 'Des notes copiées automatiquement ailleurs, et les deux règles acceptées', c: L => L.backup === 'auto' && L.rule.data && L.rule.check },
    { t: 'Une semaine tenable : quatre séances ou plus, pratique et deux révisions comprises', c: L => D.planStats(L).n > 0 && !D.planIssues(L).length },
    { t: 'Écrire une première page de journal, sans donnée interne', c: L => L.journal.length >= 1 },
    kept(2),
  ],
  hints: [
    'Dans <b>Mes outils</b>, lis la description avant de cliquer : chaque zone contient au moins une mauvaise idée bien présentée.',
    'Pense « qui peut en souffrir ? ». Une machine d\'Aurora, un auteur dont on copie le cours, une collègue dont le nom est dans un journal. Puis clique <b>Demander l\'avis de Léa</b>.',
    'Pour la semaine : deux séances de révision de vingt minutes, éloignées de deux ou trois jours, valent mieux qu\'une grosse. Ajoute de la pratique, et garde un jour de repos.',
    'Exemple qui fonctionne : cours du BTS, documentation, machines virtuelles, fichiers texte, Léa. Lundi cours 40, mardi révision 20, mercredi pratique 60, vendredi révision 20, samedi pratique 60. Copie automatique. Les séances courtes et espacées fixent la mémoire, la pratique montre ce que tu crois savoir.',
  ],
  solutionSteps: ['<b>Mes outils</b> : cocher cours, documentation, machines virtuelles, simulateur, fichiers texte, Léa et IA avec règles.', '<b>Mes règles</b> : copie automatique, puis cocher les deux règles.', '<b>Ma semaine</b> : cours 40 min, deux révisions de 20 min, deux séances de pratique de 60 min.', '<b>Mon journal</b> : trois phrases, puis <b>Enregistrer la page</b>.', '<b>Traces gardées</b> : fait, pourquoi, vérifié.'] },

{ id: 'btsveille-3', n: 3, title: 'Vrai, faux, ou trop vieux ?', level: 'Intermédiaire', mins: 25, routers: {}, consoles: ['esp'], firstWindow: 'c:esp', start: 'search', solve: S3,
  brief: `<p><b>Mardi 19 janvier.</b> Un message de Léa : « Le poste d'accueil de la boutique est resté sous Windows 10. Est-il encore mis à jour ? Réponds-moi avec tes sources, je dois décider aujourd'hui. »</p>
  <p>Internet a vingt réponses, et elles se contredisent. À toi de :</p><ul><li>chercher avec des opérateurs, jusqu'à obtenir une liste courte ;</li><li>évaluer au moins quatre pages, dont celle du fabricant ;</li><li>garder deux sources indépendantes et répondre à Léa.</li></ul>${FOOT}`,
  objectives: [
    { t: 'Obtenir dix pages au plus avec une recherche qui combine deux opérateurs', c: L => L.hist.some(h => h.ops.length >= 2 && h.n >= 1 && h.n <= 10) },
    { t: 'Retrouver et évaluer la page officielle du fabricant sur Windows 10', c: L => D.evalOk(L, 'ms1') },
    { t: 'Évaluer correctement quatre pages', c: L => D.PAGES.filter(p => D.evalOk(L, p.id)).length >= 4 },
    { t: 'Reconnaître et écarter au moins un piège', c: L => D.PAGES.some(p => p.ver === 'drop' && D.evalOk(L, p.id)) },
    { t: 'Répondre à Léa, avec deux sources indépendantes et solides', c: L => !!L.answered && L.answer === 'a1' && L.ansSrc.length >= 2 },
    kept(3),
  ],
  hints: [
    'Lance d\'abord une recherche toute simple, <code>windows 10 mises à jour</code>, et regarde l\'ordre des résultats. Le premier n\'est pas forcément le meilleur.',
    'Deux opérateurs à combiner : des guillemets autour d\'une expression exacte, et <code>after:2025</code> pour ne garder que les pages récentes. Ou <code>site:learn.microsoft.com</code> pour le fabricant.',
    'Pour chaque page, réponds dans l\'ordre : qui signe, quelle date, quel intérêt. Le verdict vient tout seul. Une personne sérieuse avec une vieille date, c\'est une piste à recouper, pas une preuve.',
    'Tape <code>windows 10 "mises à jour de sécurité" after:2025</code>. Garde la page du cycle de vie de Microsoft (source primaire) et l\'article signé du Câble (il cite sa source). Écarte la page qui demande de couper l\'antivirus. Réponds : non, arrêt des mises à jour gratuites le 14 octobre 2025.',
  ],
  solutionSteps: ['Chercher <code>windows 10 "mises à jour de sécurité" after:2025 -gratuit</code>.', 'Ouvrir et évaluer la page Microsoft, Le Câble, le blog de 2019, « boost ton PC » et la réponse d\'IA.', 'Sur la page Microsoft et sur l\'article du Câble : <b>Garder comme source</b>.', 'Choisir la première réponse, puis <b>Répondre à Léa</b>.', '<b>Traces gardées</b> : fait, pourquoi, vérifié.'] },

{ id: 'btsveille-4', n: 4, title: 'Régler le robinet', level: 'Intermédiaire', mins: 25, routers: {}, consoles: ['esp'], firstWindow: 'c:esp', start: 'feeds', solve: S4,
  brief: `<p><b>Jeudi 21 janvier.</b> Karim passe la tête : « La semaine dernière, on a appris une faille par un client. Un client ! Installe-nous une veille qui tient en vingt minutes par jour. »</p>
  <p>Le lecteur de flux arrive avec trois abonnements laissés par ton prédécesseur. Fais le ménage, puis construis une veille :</p><ul><li>qui couvre sécurité, systèmes, réseau et droit ;</li><li>où une alerte du CERT-FR se voit tout de suite ;</li><li>qui filtre ce qui déborde, à partir de ce qu'Aurora utilise ;</li><li>avec une alerte par mots-clés et des jours fixes.</li></ul>${FOOT}`,
  objectives: [
    { t: 'Supprimer les flux publicitaires et le flux abandonné', c: L => !['dimanche', 'deals', 'rumeur'].some(f => L.subs[f]) },
    { t: 'Couvrir quatre thèmes : sécurité, systèmes, réseau, droit', c: L => ['secu', 'sys', 'net', 'droit'].every(t => D.themes(L).includes(t)) },
    { t: 'Ranger les alertes du CERT-FR dans « À lire tout de suite »', c: L => L.subs.certa === D.FOLDERS[0] },
    { t: 'Suivre les avis du CERT-FR, filtrés sur un produit d\'Aurora', c: L => !!L.subs.certv && D.INVENT.some(([p]) => norm(L.rules.certv || '').includes(norm(p))) },
    { t: 'Six flux ou plus, pour vingt minutes de lecture par jour au maximum', c: L => Object.keys(L.subs).length >= 6 && D.load(L) <= 20 },
    { t: 'Créer une alerte précise sur un produit utilisé par Aurora', c: L => L.alerts.some(a => !D.alertIssues(a).length) },
    { t: 'Fixer au moins trois rendez-vous de veille par semaine', c: L => Object.keys(L.rdv).length >= 3 },
    kept(4),
  ],
  hints: [
    'Ouvre <b>Abonnements › Mes flux</b>. Regarde deux colonnes : la dernière publication et le nombre d\'articles par jour. Trois lignes sont surlignées.',
    'Dans l\'<b>Annuaire</b>, chaque carte porte son thème. Tu peux aussi taper une adresse, comme <code>cnil.fr</code>, dans « Ajouter un flux ». Le compteur de minutes se met à jour aussitôt.',
    'Les avis du CERT-FR concernent des centaines de produits. Le bouton <b>Filtrer</b> ne garde que ceux qui contiennent un mot : choisis un produit de l\'inventaire. Pour l\'alerte, mets le nom entre guillemets et ajoute ce que tu cherches.',
    'Supprime les trois anciens. Abonne-toi à : CERT-FR alertes (dossier « À lire tout de suite »), CERT-FR avis (filtre <code>NovaGate</code>), CNIL, Debian, NovaGate, ImprimeFlux, Réseau et terrain, Horizon numérique. Alerte : <code>"ImprimeFlux" faille</code>, une fois par jour, vers le lecteur. Rythme : lundi, mercredi, vendredi. Le filtre et les guillemets enlèvent le bruit, pas l\'information utile.',
  ],
  solutionSteps: ['<b>Mes flux</b> : supprimer L\'admin du dimanche, TopPromos et Rumeurs Tech.', '<b>Annuaire</b> : s\'abonner aux flux officiels, aux deux éditeurs, à Réseau et terrain, à Horizon numérique, au Carnet de Nour.', '<b>Mes flux</b> : ranger « CERT-FR, alertes » dans « À lire tout de suite », puis <b>Filtrer</b> « CERT-FR, avis » sur NovaGate.', '<b>Alertes</b> : <code>"ImprimeFlux" faille</code>, une fois par jour, flux RSS.', '<b>Mon rythme</b> : lundi, mercredi, vendredi. Puis <b>Traces gardées</b>.'] },

{ id: 'btsveille-5', n: 5, title: 'Prévenir, résumer, transmettre', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['esp'], firstWindow: 'c:esp', start: 'reader', solve: S5,
  brief: `<p><b>Jeudi 28 janvier, 8 h 40.</b> C'est ton rendez-vous de veille. Une des nouveautés de la nuit concerne directement le stade.</p>
  <ul><li>Trouve-la, et décide : bulletin de fin de semaine, ou coup de téléphone maintenant ?</li><li>Rédige une fiche sur cette menace, avec une source primaire et une deuxième source.</li><li>Rédige une fiche sur une technologie émergente (nouvelle, encore peu répandue), avec une citation exacte.</li><li>Réunis-les dans un bulletin, pour les bonnes personnes.</li></ul><p>Léa te rappelle : « Avec tes mots. Si je veux lire l'article, je clique sur la source. »</p>${FOOT}`,
  objectives: [
    { t: 'Prévenir Karim sans attendre, à partir d\'une source primaire', c: L => !!L.warned[1] },
    { t: 'Terminer une fiche « menace » sur NovaGate : source primaire, recoupement, impact, action', c: L => fiches(L, f => f.kind === 'menace' && f.src.some(s => D.art(s).crit === 1)).length > 0 },
    { t: 'Terminer une fiche « technologie émergente »', c: L => fiches(L, f => f.kind === 'techno' && f.src.some(s => D.art(s).emerg)).length > 0 },
    { t: 'Inclure une citation courte et exacte dans une des fiches', c: L => fiches(L, f => String(f.cit || '').trim().length >= 15).length > 0 },
    { t: 'Envoyer à l\'équipe informatique un bulletin de deux à cinq fiches', c: L => !!L.bull.sent && L.bull.to === 'eq' && L.bull.items.length >= 2 },
    kept(5),
  ],
  hints: [
    'Dans le lecteur, le dossier <b>À lire tout de suite</b> porte bien son nom. Compare le nom du produit à la liste « Ce qu\'Aurora utilise ».',
    '« Exploitée activement » veut dire que des attaques ont déjà lieu. Cela ne s\'écrit pas dans un bulletin de vendredi. Le bouton est sous l\'article. Ensuite, choisis <b>En faire une fiche</b> et ajoute le bulletin de l\'éditeur comme seconde source.',
    'Pour reformuler : lis la source, ferme-la, raconte-la à voix haute, puis écris. La jauge compte les mots identiques d\'affilée. Pour la technologie émergente, regarde « Horizon numérique ».',
    'Alerte NovaGate du CERT-FR : <b>Prévenir Karim tout de suite</b>. Fiche 1, catégorie menace, sources CERT-FR et NovaGate : le boîtier est en 5.1, il faut la 5.3. Fiche 2, catégorie technologie, article sur les clés d\'accès ; copie une phrase exacte dans « Citation ». Bulletin : titre, deux phrases, les deux fiches, destinataires « équipe informatique », parce qu\'on ne crie pas une faille sur tous les toits.',
  ],
  solutionSteps: ['<b>Lecteur</b> : ouvrir l\'alerte NovaGate du CERT-FR, puis <b>Prévenir Karim tout de suite</b>.', '<b>En faire une fiche</b> : catégorie Menace, ajouter la source de l\'éditeur, résumer, impact, action.', 'Ouvrir l\'article sur les clés d\'accès, créer une fiche Technologie émergente avec une citation exacte.', '<b>Bulletin</b> : titre, introduction, deux fiches, équipe informatique, <b>Envoyer</b>.', '<b>Traces gardées</b> : fait, pourquoi, vérifié.'] },

{ id: 'btsveille-6', n: 6, title: 'Deux pages pour convaincre', level: 'Avancé', mins: 40, routers: {}, consoles: ['esp'], firstWindow: 'c:esp', start: 'offre', solve: S6,
  brief: `<p><b>Jeudi 4 février.</b> Ondalis ouvre une immersion de deux semaines dans son équipe infrastructure. Léa pose l'annonce sur ton bureau : « C'est pour toi. Mais pas avec ce CV-là. »</p>
  <p>Le CV de départ date du lycée. À toi de jouer, dans l'ordre que tu veux :</p><ul><li>réécrire le CV : une page, des faits, rien d'inutile ni d'indiscret ;</li><li>écrire une lettre qui ne pourrait partir qu'à Ondalis ;</li><li>envoyer le tout proprement, puis programmer une relance.</li></ul>${FOOT}`,
  objectives: [
    { t: 'En-tête : titre parlant, coordonnées utiles, aucune donnée sans lien avec le poste', c: L => noIss(L, 'head') },
    { t: 'Trois expériences ou plus, avec verbe d\'action et fait vérifiable', c: L => noIss(L, 'exp') },
    { t: 'Quatre compétences ou plus, sans niveau exagéré', c: L => noIss(L, 'comp') },
    { t: 'Une page, dans un ordre utile au recruteur, sans rubrique vide de sens', c: L => noIss(L, 'page', 'order', 'loi', 'form') },
    { t: 'Au moins quatre mots de l\'offre, vrais et prouvables', c: L => noIss(L, 'offer') },
    { t: 'Une lettre adressée, en trois temps, sans cliché', c: L => !D.letterIssues(L).length },
    { t: 'Candidature envoyée à la bonne personne, avec deux PDF bien nommés', c: L => !!L.apply.sent },
    { t: 'Relance programmée sept à dix jours après l\'envoi', c: L => !!L.apply.sent && DT.ok(L.apply.relance) && DT.diff(L.apply.sent, L.apply.relance) >= 7 && DT.diff(L.apply.sent, L.apply.relance) <= 10 },
    kept(6),
  ],
  hints: [
    'Relis l\'offre et repère cinq mots qui reviennent. Puis ouvre le CV et demande l\'avis de Léa une première fois : la liste te donne un plan de travail.',
    'Pour chaque expérience : un verbe, un objet, un nombre. Le carnet de l\'accueil contient tout ce qu\'il faut. Ce qui n\'a pas de lien avec le poste (naissance, situation familiale, numéro de Sécurité sociale) se décoche.',
    'Dans la lettre, chaque paragraphe a un seul rôle. « Vous » parle d\'Ondalis, « Moi » raconte deux faits, « Nous » propose un travail et un rendez-vous. Les exemples proposés contiennent des pièges : lis-les tous avant d\'en choisir un.',
    'Expériences possibles : « Installé huit postes Windows et recensé quarante écrans dans l\'inventaire », « Traité 63 tickets en décembre, chacun avec un compte rendu », « Accueilli jusqu\'à 80 vacanciers par jour ». Expériences en haut, loisirs en bas, handball à la place de « cinéma, musique ». Message à melanie.faure@ondalis.example, objet « Immersion juin 2027 Camille Arnaud ». Relance entre le 11 et le 14 février : assez tôt pour compter, assez tard pour être poli.',
  ],
  solutionSteps: ['<b>CV</b> : titre, adresse prénom.nom, décocher naissance, situation familiale et numéro de Sécurité sociale.', 'Réécrire les trois expériences ; décocher le brevet et les loisirs vagues ; cocher le handball.', 'Compétences au niveau prouvé ; monter les expériences, descendre les centres d\'intérêt.', '<b>Lettre</b> : Madame Faure, objet, trois paragraphes, formule de fin.', '<b>Candidature</b> : destinataire et objet de l\'offre, deux PDF, message, <b>Envoyer</b>, puis relance au 12 février.', '<b>Traces gardées</b>.'] },

{ id: 'btsveille-7', n: 7, title: 'Ce qu\'internet dit de toi', level: 'Avancé', mins: 25, routers: {}, consoles: ['esp'], firstWindow: 'c:esp', start: 'profil', solve: S7,
  brief: `<p><b>Jeudi 11 février.</b> Mélanie Faure a lu ton dossier. « Je vais regarder son profil », glisse-t-elle à Léa. Tu as la matinée.</p>
  <ul><li>Le profil professionnel doit dire la même chose que le CV, et se laisser trouver.</li><li>Ta vie privée n'a rien à y faire.</li><li>Certaines publications, certaines invitations et certains résultats de recherche posent problème.</li></ul><p>À toi de décider, cas par cas. Léa ne sera pas là.</p>${FOOT}`,
  objectives: [
    { t: 'Un profil précis, honnête et en accord avec le CV', c: L => !D.profIssues(L).length },
    { t: 'Profil visible de tous, coordonnées et données privées protégées', c: L => !D.visIssues(L).length },
    { t: 'Supprimer les publications qui nuisent, garder celle qui sert', c: L => L.prof.posts.length === 1 && L.prof.posts[0].id === 'o2' },
    { t: 'Répondre correctement aux trois invitations', c: L => L.prof.inv.every(i => L.prof.invs[i.id] === i.ok) },
    { t: 'Prendre la bonne décision pour chaque trace en ligne', c: L => D.TRACES.every(t => t.ok.includes(L.trace[t.id])) },
    kept(7),
  ],
  hints: [
    'Quatre onglets dans le profil, puis la page <b>Mes traces en ligne</b>. Commence par ce qui est visible de tous en ce moment.',
    'Une publication pose problème si elle montre un lieu protégé, un secret, ou une personne qu\'on peut reconnaître. Une invitation pose problème si elle demande de l\'argent ou des papiers.',
    'Pour les traces, trois questions : est-ce moi ? Est-ce mon compte ? Est-ce que cela me sert ? Mon compte : je règle moi-même. Le compte d\'un autre : je demande.',
    'Garder l\'article sur le handball ; rendre privé l\'album d\'été ; demander l\'effacement à l\'annuaire et à Théo ; effacer l\'ancien compte du forum ; ne rien faire pour la fromagère, c\'est une homonyme. Garder la publication des 63 tickets. Accepter Mélanie Faure et Nour, refuser le « recruteur » qui veut 49 €. Date de début : septembre 2026, comme sur le CV.',
  ],
  solutionSteps: ['<b>Mon profil</b> : titre, résumé avec un chiffre, photo simple, septembre 2026, quatre compétences.', '<b>Confidentialité</b> : profil public, messagerie pour le réseau, le reste pour toi.', '<b>Publications</b> : supprimer la salle des machines et la moquerie. <b>Invitations</b> : oui, oui, non.', '<b>Mes traces en ligne</b> : garder, rendre privé, effacer, ignorer l\'homonyme, effacer, effacer.', '<b>Traces gardées</b>.'] },

{ id: 'btsveille-8', n: 8, title: 'Le dossier qui tient debout', level: 'Avancé', mins: 45, routers: {}, consoles: ['esp'], firstWindow: 'c:esp', start: 'home', solve: S8,
  brief: `<p><b>Vendredi 26 février, 9 h.</b> Karim réunit Léa et Mélanie Faure à 16 h pour ton bilan de semestre. « Montre-nous ton portfolio. Comme si nous étions le jury. »</p>
  <p>Trois dossiers à mettre en forme, un tableau de synthèse à remplir, un site à publier, un projet à défendre. Et comme c'est un vendredi, ta veille a une surprise pour toi.</p><p><b>L'ordre compte :</b> qu'est-ce qui ne peut pas attendre 16 h ?</p>${FOOT}`,
  objectives: [
    { t: 'Traiter l\'urgence du matin : Karim prévenu et fiche de veille terminée', c: L => !!L.warned[2] && fiches(L, f => f.kind === 'menace' && f.src.some(s => D.art(s).crit === 2)).length > 0 },
    { t: 'Trois fiches de réalisation complètes, avec ta contribution personnelle', c: L => D.DOSS.every(d => L.reals[d.id] && !D.realIssues(L, d.id).length) },
    { t: 'Des preuves utiles, sans nom visible ni document interne', c: L => D.DOSS.every(d => L.reals[d.id] && L.reals[d.id].proofs.length && L.reals[d.id].proofs.every(p => { const f = D.proof(p); return !f.c || (f.fix && L.anon[p]); })) },
    { t: 'Un tableau de synthèse exact : aucune croix en trop, aucun oubli', c: L => D.DOSS.every(d => (L.synth[d.id] || []).length) && !D.synthIssues(L).length },
    { t: 'Un plan réaliste pour chaque compétence pas encore couverte', c: L => D.DOSS.every(d => (L.synth[d.id] || []).length) && D.uncovered(L).every(c => L.gapplan[c] === D.GAPOK[c]) },
    { t: 'Un portfolio publié, ouvert sans compte, sans lien mort', c: L => !!L.site.on && L.site.access === 'public' && Object.values(L.site.links).every(Boolean) },
    { t: 'Un projet professionnel en trois étapes cohérentes', c: L => D.projOk(L) },
    { t: 'L\'adresse du portfolio visible sur le CV', c: L => !!L.cv.on.link && /[a-z0-9-]+\.[a-z]{2,}/i.test(L.cv.link) },
    kept(8),
  ],
  hints: [
    'La cloche, en haut à droite, liste ce qui attend. Commence par la ligne rouge : une attaque en cours passe avant un portfolio.',
    'Pour chaque réalisation, pars des notes brutes. Contexte : où et quand. Besoin : le problème. Ce que j\'ai fait : des phrases en « je ». Résultat : un chiffre ou un constat. Regarde ensuite <b>Voir comme le jury</b>.',
    'Une croix se défend. Installer des postes et former : B1.5, et l\'inventaire : B1.1. Les tickets : B1.2. La veille : B1.6. Il reste B1.3 et B1.4 : c\'est normal, dis comment tu les couvriras.',
    'Lecteur : alerte ImprimeFlux, <b>Prévenir Karim</b>, puis une fiche avec le CERT-FR et l\'éditeur (Aurora est en 8.1, il faut la 8.4). Preuves : masque les noms sur la liste des tickets et l\'extrait d\'inventaire, n\'utilise ni la photo de l\'armoire ni le journal du serveur. Publication : « Toute personne qui a le lien », tester, corriger les deux liens morts, publier. Projet : la première proposition réaliste de chaque colonne. Sur le CV, coche « Lien vers le portfolio » et saisis l\'adresse.',
  ],
  solutionSteps: ['<b>Lecteur</b> : alerte ImprimeFlux, prévenir Karim, fiche Menace avec deux sources.', '<b>Réalisations</b> : remplir les trois fiches, choisir les preuves, masquer les noms.', '<b>Tableau de synthèse</b> : B1.1 et B1.5, puis B1.2, puis B1.6 ; plans pour B1.3 et B1.4.', '<b>Publication</b> : accès par lien, tester, corriger deux liens, publier.', '<b>Mon projet</b> : une étape crédible par colonne. <b>CV</b> : ajouter le lien.', '<b>Traces gardées</b>.'] },
];
})(typeof window !== 'undefined' ? window : globalThis);

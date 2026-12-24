/* Uptime · BTS SIO SISR — Protéger les données personnelles : 8 missions (console). Les objectifs lisent l'état réel de L ;
   solve(L, api) rejoue les mêmes actions que l'interface, par X.act. */
(function (G) {
'use strict';
const X = G.RGPD, { at } = X.util;
const go = (L, op, a) => { const r = X.act(L, op, a); if (r !== true && typeof console !== 'undefined') console.warn('[btsrgpd] ' + op + ' : ' + r); return r; };
const fi = (L, k) => X.fiche(L, k) || {};
const fine = (L, k, only) => { const f = X.fiche(L, k); return !!f && !X.gaps(f, only).length; };
const TRACE = { t: 'Ta trace pour le portfolio est écrite : ce que tu as fait, pourquoi, comment tu l\'as vérifié', c: L => !!L.trace };
const TRACE_STEP = '<b>Aurora Vie privée → Trace pour le portfolio</b> : écris trois phrases avec tes mots, puis « Enregistrer la trace ». Aucun vrai nom.';
const trace = (L, fait, pourquoi, verif) => go(L, 'trace.save', { fait, pourquoi, verif });
const cls = (L, ids) => ids.every(id => L.cls[id] === X.FILES.find(f => f.id === id).truth);
const saveRef = (L, k) => { const r = X.REF[k], f = X.fiche(L, k); go(L, 'fiche.save', { id: f.id, fin: r.fin, base: r.base, pers: r.pers, data: r.data, sens: r.sens, dest: r.dest, st: r.st, transfer: r.transfer, n: r.n, from: r.from, arch: r.arch, mes: r.mes }); go(L, 'fiche.review', { id: f.id }); };
// rend conforme un formulaire, réglage par réglage
const fixForm = (L, k) => { X.FORMS[k].fields.forEach(([f, , need]) => go(L, 'form.field', { k, f, v: need === 'no' ? 'off' : need })); go(L, 'form.opt', { k, o: 'pre', v: false }); go(L, 'form.opt', { k, o: 'sep', v: true }); go(L, 'form.opt', { k, o: 'unsub', v: true }); go(L, 'form.men', { k, v: X.MENTIONS.map(m => m[0]) }); go(L, 'form.publish', { k }); };
const fieldsOk = (L, k) => X.FORMS[k].fields.every(([id, , need]) => need === 'no' ? L.forms[k].st[id] === 'off' : need === 'req' ? L.forms[k].st[id] === 'req' : L.forms[k].st[id] !== 'req');
const menOk = (L, k) => X.MENTIONS.every(([m]) => L.forms[k].men.includes(m));
const answer = (L, k, act) => { const R = X.REQS[k], id = R.id; go(L, 'req.save', { id, type: R.type, idc: R.idc[0], dec: R.dec[0], items: (R.items || []).filter(i => i[2]).map(i => i[0]), reply: R.reply }); if (act) go(L, 'req.act', { id }); go(L, 'req.send', { id }); };
const sent = (L, k) => { const r = L.reqs.find(x => x.k === k); return !!r && r.sent != null && !X.reqIssues(r).length; };
const br = (L, k) => L.breaches.find(b => b.k === k) || {};
const notified = b => !!b.cnil && b.aware != null && b.cnil.t - b.aware <= 72 * 60 && !!b.cnil.nat.length && /@/.test(b.cnil.contact || '');

G.LABS = [
// ======================================================================= 1
{ id: 'btsrgpd-1', n: 1, title: 'Trier dix fichiers', level: 'Fondation', mins: 20, tag: 'Donnée personnelle, sensible ou rien', routers: {}, consoles: ['fs', 'vp'], firstWindow: 'c:fs', mods: ['none'], start: { fs: 'boutique' },
  setup: L => { L.now = at(14, 10, 0); },
  brief: `<p>Lundi 14 décembre 2026. Ce matin, tu as trouvé une liste d'enfants oubliée sur l'imprimante du couloir. Nora, la déléguée à la protection des données (DPO), veut savoir ce que contient vraiment le serveur de fichiers.</p>
  <ul><li>Dans la fenêtre <b>Fichiers</b>, ouvre les <b>dix fichiers</b> des six dossiers et classe chacun : aucune donnée personnelle, données personnelles, ou données personnelles <b>dont sensibles</b>.</li><li>Un dossier est ouvert à toute l'entreprise. Trouve-le et retire <b>Tout le monde</b>.</li><li>Termine par ta trace, dans la fenêtre <b>Aurora Vie privée</b>.</li></ul>
  <div class="tip">Rien n'est définitif : tu peux reclasser un fichier, et le bouton de réinitialisation remet la mission à zéro.</div>`,
  objectives: [
    { t: 'Les fichiers sans aucune donnée personnelle sont reconnus (4 fichiers)', c: L => cls(L, ['stock', 'temp', 'ventes', 'menu']) },
    { t: 'Les fichiers qui nomment quelqu\'un directement sont classés (candidatures, abonnés)', c: L => cls(L, ['cand', 'export']) },
    { t: 'Les fichiers qui désignent quelqu\'un par un code ou une plaque sont classés', c: L => cls(L, ['badge', 'plaque']) },
    { t: 'Les deux fichiers contenant des données sensibles sont repérés', c: L => cls(L, ['stage', 'arret']) },
    { t: 'Le dossier Sport n\'est plus ouvert à tout le monde, et l\'équipe Sport y travaille toujours', c: L => !X.q.open(L, 'sport') && X.q.can(L, 'sport', 'GRP-Sport') },
    TRACE,
  ],
  hints: [
    'Commence par le dossier <b>Boutique</b>. Clique sur un fichier, lis les noms des colonnes, puis pose-toi une question : « avec ces lignes, est-ce que je peux retrouver quelqu\'un ? »',
    'Un numéro de badge ou une plaque ne porte pas de nom, mais Aurora sait à qui il appartient : la personne est identifiable indirectement. À l\'inverse, des totaux par mois ne mènent à personne.',
    'Pour les données sensibles, cherche tout ce qui touche à la santé : une allergie, un arrêt maladie. Pour le dossier trop ouvert, regarde le panneau <b>Autorisations du dossier</b>, à droite : un bandeau orange le signale.',
    'Sans donnée personnelle : stock-maillots, ventes-par-mois, temperatures, planning-terrains. Personnelles : candidatures, export-abonnes, journal-badges, plaques-parking. Sensibles : stages-ete-inscriptions, arrets-de-travail. Puis dossier <b>Sport</b>, ligne « Tout le monde », bouton <b>Retirer</b> : le groupe GRP-Sport garde son droit, donc les encadrants continuent de travailler.',
  ],
  solutionSteps: [
    '<b>Fichiers → Boutique</b> : ouvre <code>stock-maillots.xlsx</code> et <code>ventes-par-mois-2026.xlsx</code>, choisis « Aucune donnée personnelle », clique sur « Classer ». Fais de même pour <code>temperatures-salle-serveurs.csv</code> (Technique) et <code>planning-terrains.xlsx</code> (Sport).',
    'Classe en « Données personnelles » : <code>candidatures-2021-2026.xlsx</code> (RH), <code>export-abonnes-2024.csv</code> (Communication), <code>journal-badges-novembre.csv</code> et <code>plaques-parking.xlsx</code> (Sûreté).',
    'Classe en « Données personnelles, dont sensibles » : <code>stages-ete-inscriptions.xlsx</code> (Sport) et <code>arrets-de-travail-2026.xlsx</code> (RH).',
    'Dossier <b>Sport</b>, panneau « Autorisations du dossier » : bouton « Retirer » sur la ligne « Tout le monde ».', TRACE_STEP ],
  solve: L => { X.FILES.forEach(f => { go(L, 'file.open', { id: f.id }); go(L, 'file.class', { id: f.id, v: f.truth }); }); go(L, 'perm.remove', { dir: 'sport', group: 'Tout le monde' }); trace(L, 'J\'ai ouvert et classé dix fichiers du serveur selon leur contenu.', 'Parce qu\'on ne protège bien que ce que l\'on connaît.', 'J\'ai relu les colonnes et contrôlé les autorisations du dossier Sport.'); } },

// ======================================================================= 2
{ id: 'btsrgpd-2', n: 2, title: 'La fiche Recrutement', level: 'Fondation', mins: 22, tag: 'Remplir une fiche du registre', routers: {}, consoles: ['vp'], firstWindow: 'c:vp', mods: ['reg'], start: { vp: 'reg' },
  setup: L => { L.now = at(14, 14, 0); const f = X.fill(L, 'recrut', { fin: '', base: '', pers: [], data: [], sens: [], dest: [], st: '', transfer: '', n: '', from: '', arch: '', mes: [], status: 'Brouillon' }); f.review = null; },
  brief: `<p>Nora a ouvert une fiche « Recrutement » au registre, mais elle est vide. Tu sors d'un entretien avec Julie, des ressources humaines : ses réponses sont affichées <b>à droite de la fiche</b>.</p>
  <ul><li>Ouvre la fiche <b>Recrutement</b> et remplis ses quatre blocs.</li><li>Décris ce qui se passe vraiment, ni plus ni moins.</li><li>Choisis une durée raisonnable : Julie n'en a pas fixé.</li><li>Demande la relecture de Nora jusqu'à ce qu'elle <b>valide</b> la fiche.</li></ul>
  <div class="tip">Nora ne te donnera pas la réponse. Elle te posera la question qui t'y mène. Autant de relectures que tu veux.</div>`,
  objectives: [
    { t: 'La finalité est rédigée en une phrase claire (au moins huit mots)', c: L => fine(L, 'recrut', ['fin']) },
    { t: 'La base légale choisie se défend pour une candidature', c: L => fine(L, 'recrut', ['base']) },
    { t: 'Personnes et données : exactement ce que Julie collecte, sans donnée sensible', c: L => fine(L, 'recrut', ['pers', 'data', 'sens']) && !!fi(L, 'recrut').pers.length },
    { t: 'Destinataires, sous-traitant et transferts décrivent la réalité', c: L => fine(L, 'recrut', ['dest', 'st', 'transfer']) },
    { t: 'La conservation ne dépasse pas deux ans après le dernier contact', c: L => fine(L, 'recrut', ['n', 'from']) },
    { t: 'La fiche est validée par Nora, mesures de sécurité comprises', c: L => X.q.valid(L, 'recrut') },
    TRACE,
  ],
  hints: [
    'Lis d\'abord les cinq réponses de Julie, à droite. Chaque bloc de la fiche a sa réponse. Écris la finalité avec un verbe : étudier, choisir…',
    'Base légale : le candidat a postulé de lui-même, on prépare un éventuel contrat à sa demande. Données : trois catégories seulement. Le numéro de sécurité sociale vient après l\'embauche, dans une autre fiche.',
    'Destinataires : Julie et la personne qui recrute. Aucun prestataire, serveur en France. Pour la durée, la CNIL conseille deux ans au plus pour une candidature non retenue, à partir du dernier contact.',
    'Finalité : « Étudier les candidatures reçues et choisir la personne à embaucher ». Base : Contrat. Personnes : Candidats. Données : identité, coordonnées, vie professionnelle. Destinataires : Ressources humaines et Responsable qui recrute. Sous-traitant : Aucun. Transfert : Aucun. Durée : 2 ans, à partir du dernier contact. Mesures : accès réservé et suppression à l\'échéance. Puis « Enregistrer et demander la relecture ».',
  ],
  solutionSteps: [
    '<b>Registre des traitements</b> → fiche <b>Recrutement</b> → Ouvrir.',
    'Bloc 1 : finalité « Étudier les candidatures reçues et choisir la personne à embaucher. », base légale « Contrat (art. 6.1.b) », qui couvre les mesures prises avant un contrat à la demande de la personne.',
    'Bloc 2 : « Candidats à un emploi » ; identité, coordonnées, vie professionnelle ; aucune donnée sensible.',
    'Bloc 3 : « Ressources humaines » et « Responsable qui recrute » ; sous-traitant « Aucun » ; « Aucun transfert hors de l\'Union européenne ».',
    'Bloc 4 : « 2 ans », « à partir du dernier contact » ; mesures « Accès réservé aux personnes habilitées » et « Suppression à l\'échéance ». Puis « Enregistrer et demander la relecture ».', TRACE_STEP ],
  solve: L => { saveRef(L, 'recrut'); trace(L, 'J\'ai rempli la fiche Recrutement du registre à partir d\'un entretien.', 'Parce que l\'article 30 demande de décrire chaque traitement.', 'J\'ai fait relire la fiche par la DPO, qui l\'a validée.'); } },

// ======================================================================= 3
{ id: 'btsrgpd-3', n: 3, title: 'Rien n\'échappe au recensement', level: 'Fondation', mins: 25, tag: 'Entretiens, pistes, doublons', routers: {}, consoles: ['vp', 'fs'], firstWindow: 'c:vp', mods: ['itw', 'pistes', 'reg'], start: { vp: 'itw' },
  setup: L => { L.now = at(15, 9, 0); X.fill(L, 'recrut'); },
  brief: `<p>Le registre compte six fiches. Nora est certaine qu'il en manque presque autant. Tu passes voir <b>chaque service</b> avec les mêmes quatre questions.</p>
  <ul><li>Interroge les <b>six services</b>. Leurs réponses font apparaître des <b>pistes</b>.</li><li>Pour chaque piste, décide : <b>créer une fiche</b> (nouveau but), <b>rattacher</b> à une fiche (but déjà décrit) ou <b>hors registre</b> (rien de personnel).</li><li>À la fin : aucun oubli, aucun doublon.</li></ul>
  <div class="tip">Un traitement, c'est un <b>but</b>. Trois fichiers pour un même but font une seule fiche.</div>`,
  objectives: [
    { t: 'Les six services ont répondu aux quatre questions', c: L => X.ITW.every(i => X.QUESTIONS.every(([q]) => (L.itw[i.id] || {})[q])) },
    { t: 'La communication a ses deux fiches : lettre d\'information et formulaire de contact', c: L => !!X.fiche(L, 'news') && !!X.fiche(L, 'contact') },
    { t: 'Les stages d\'été et le carnet papier des maillots ont leur fiche', c: L => !!X.fiche(L, 'stages') && !!X.fiche(L, 'floc') },
    { t: 'Les badges et les journaux de connexion ont leur fiche', c: L => !!X.fiche(L, 'badges') && !!X.fiche(L, 'logs') },
    { t: 'Les copies et compléments sont rattachés, sans doublon (5 pistes)', c: L => ['cand', 'arret', 'export', 'plaques', 'cam'].every(p => L.pistes[p] && L.pistes[p].done === 'link') },
    { t: 'Les listes sans personne sont écartées du registre (2 pistes)', c: L => ['stock', 'temp'].every(p => L.pistes[p] && L.pistes[p].done === 'hors') },
    TRACE,
  ],
  hints: [
    'Dans <b>Entretiens</b>, ouvre chaque personne et utilise « Poser toutes les questions ». Lis tout de même les réponses : la dernière question révèle souvent un oubli.',
    'Dans <b>Pistes à traiter</b>, commence par écarter ce qui ne parle de personne. Puis compare le but de chaque piste avec les noms des fiches existantes.',
    'Attention à l\'ordre : l\'export des abonnés se rattache à la lettre d\'information, et les plaques du parking au contrôle des accès. Crée d\'abord ces deux fiches.',
    'Créer une fiche : abonnés, formulaire de contact, stages, journal des badges, carnet des maillots, journaux de connexion. Rattacher : candidatures → Recrutement ; arrêts de travail → Paie ; export 2024 → Lettre d\'information ; plaques → Contrôle des accès ; caméras → Vidéosurveillance. Hors registre : stock de maillots et températures. Le carnet papier compte, car il est classé et nomme des clients.',
  ],
  solutionSteps: [
    '<b>Entretiens</b> : ouvre les six personnes, « Poser toutes les questions ».',
    '<b>Pistes à traiter</b>, « Créer une fiche » pour : abonnés à la lettre, formulaire de contact, inscriptions aux stages, journal des badges, carnet des maillots, journaux de connexion.',
    '« Rattacher » : candidatures à Recrutement, arrêts de travail à Paie, export 2024 à Lettre d\'information, plaques à Contrôle des accès, caméras à Vidéosurveillance.',
    '« Hors registre » : stock de maillots et températures de la salle serveurs.', TRACE_STEP ],
  solve: L => { X.ITW.forEach(i => X.QUESTIONS.forEach(([q]) => go(L, 'itw.ask', { id: i.id, q }))); ['news', 'contact', 'stages', 'badges', 'floc', 'logs'].forEach(id => go(L, 'piste.fiche', { id })); [['cand', 'recrut'], ['arret', 'paie'], ['export', 'news'], ['plaques', 'badges'], ['cam', 'video']].forEach(([id, k]) => go(L, 'piste.link', { id, fiche: X.fiche(L, k).id })); ['stock', 'temp'].forEach(id => go(L, 'piste.hors', { id })); trace(L, 'J\'ai interrogé six services et complété le registre des traitements.', 'Parce qu\'un traitement oublié est un traitement sans protection.', 'J\'ai vérifié que chaque piste était créée, rattachée ou écartée.'); } },

// ======================================================================= 4
{ id: 'btsrgpd-4', n: 4, title: 'Deux formulaires trop curieux', level: 'Intermédiaire', mins: 25, tag: 'Base légale, minimisation, information', routers: {}, consoles: ['vp', 'web'], firstWindow: 'c:vp', mods: ['reg', 'form'], start: { vp: 'form' },
  setup: L => { L.now = at(15, 14, 30); L.formsOnly = ['news', 'stages']; X.fill(L, 'recrut'); X.fill(L, 'news', { base: '', status: 'Brouillon' }); X.fill(L, 'stages', { base: '', sens: [], status: 'Brouillon' }); },
  brief: `<p>Deux formulaires du site attendent une nouvelle version : l'inscription à la <b>lettre d'information</b> et l'inscription aux <b>stages d'été</b>. Un prestataire web les a remplis de champs « au cas où ».</p>
  <ul><li>Choisis la <b>base légale</b> des deux fiches au registre, et complète les données sensibles de celle des stages. Fais valider les deux.</li><li>Règle les champs : obligatoire, facultatif ou retiré.</li><li>Corrige la demande d'accord et l'information affichée, puis mets en ligne.</li><li>Essaie la lettre d'information <b>comme un visiteur</b>, dans la fenêtre <b>Site public</b>.</li></ul>`,
  objectives: [
    { t: 'La fiche Lettre d\'information a la bonne base légale et elle est validée', c: L => X.q.valid(L, 'news') },
    { t: 'La fiche Stages a la bonne base légale, signale les données de santé et elle est validée', c: L => X.q.valid(L, 'stages') },
    { t: 'Lettre d\'information : aucun champ inutile, le courriel reste obligatoire', c: L => fieldsOk(L, 'news') },
    { t: 'Stages : ni religion, ni numéro de sécurité sociale, ni profession ; la santé reste facultative', c: L => fieldsOk(L, 'stages') },
    { t: 'Dans les deux formulaires, l\'accord est une case à part, jamais cochée d\'avance', c: L => ['news', 'stages'].every(k => !L.forms[k].pre && L.forms[k].sep) },
    { t: 'Les deux formulaires informent la personne (six mentions) et sont en ligne', c: L => ['news', 'stages'].every(k => menOk(L, k) && L.forms[k].online) },
    { t: 'La lettre d\'information a été essayée comme un visiteur, dans sa version finale', c: L => !!(L.web && L.web.news && L.web.news.clean) },
    TRACE,
  ],
  hints: [
    'Pour chaque champ, imagine qu\'il manque. Si le service rendu est le même, le champ est de trop.',
    'Bases légales : une publicité par courriel demande un accord. Un stage payé par les parents relève d\'un contrat. Les allergies demandent en plus un accord explicite : c\'est le rôle de la case à cocher.',
    'Un champ de santé ne peut pas être obligatoire : passe-le en « Facultatif ». L\'information complète compte six mentions. Pense à enregistrer les fiches avec « demander la relecture ».',
    'Fiche lettre : base Consentement. Fiche stages : base Contrat, donnée sensible « Santé ». Formulaire lettre : courriel obligatoire, prénom facultatif, le reste retiré. Formulaire stages : enfant, date de naissance et parent à prévenir obligatoires, allergies facultatives, religion, numéro de sécurité sociale et profession retirés. Dans les deux : décoche « cochée d\'avance », coche « propre case », coche les six mentions, et pour la lettre le moyen de se désinscrire. « Mettre en ligne ». Enfin <b>Site public → Lettre d\'information</b>, remplis et valide.',
  ],
  solutionSteps: [
    '<b>Registre</b> : fiche Lettre d\'information, base « Consentement », relecture. Fiche Stages, base « Contrat », donnée sensible « Santé », relecture.',
    '<b>Formulaires → Lettre d\'information</b> : courriel obligatoire, prénom facultatif, date de naissance, adresse et téléphone retirés.',
    '<b>Formulaires → Stage d\'été</b> : enfant, naissance, parent obligatoires ; allergies facultatives ; religion, numéro de sécurité sociale et profession retirés.',
    'Dans les deux : décoche « Case cochée d\'avance », coche « propre case », coche les six mentions ; pour la lettre, coche aussi la désinscription. Puis « Mettre en ligne ».',
    'Fenêtre <b>Site public → Lettre d\'information</b> : « Remplir avec un visiteur fictif », puis « Je m\'inscris ».', TRACE_STEP ],
  solve: L => { saveRef(L, 'news'); saveRef(L, 'stages'); fixForm(L, 'news'); fixForm(L, 'stages'); go(L, 'web.submit', { k: 'news', v: { mail: 'zoe.visiteuse@exemple.fr' }, agree: true }); trace(L, 'J\'ai corrigé deux formulaires du site et leurs bases légales.', 'Parce qu\'ils demandaient des données inutiles, dont une sensible.', 'J\'ai rempli le formulaire comme un visiteur et relu les données reçues.'); } },

// ======================================================================= 5
{ id: 'btsrgpd-5', n: 5, title: 'Le grand ménage', level: 'Intermédiaire', mins: 22, tag: 'Durées, archive, purge', routers: {}, consoles: ['vp'], firstWindow: 'c:vp', mods: ['reg', 'purge'], start: { vp: 'purge' },
  setup: L => { L.now = at(16, 9, 30); ['recrut', 'news', 'stages'].forEach(k => X.fill(L, k)); },
  brief: `<p>Le registre annonce des durées. La réalité, elle, remonte à 2014. Mercredi matin, tu fais correspondre les deux.</p>
  <ul><li>Quatre jeux de données : <b>candidatures</b>, <b>abonnés</b>, <b>images des caméras</b>, <b>factures</b> de la billetterie.</li><li>Pour chacun : retrouve la durée prévue, choisis la bonne action, <b>simule</b>, vérifie, puis <b>exécute</b>.</li><li>Deux lignes servent dans une procédure en cours. Elles ne doivent pas disparaître.</li></ul>
  <div class="tip">Les factures : trois ans d'usage courant après la relation, puis une archive à accès restreint, dix ans en tout.</div>`,
  objectives: [
    { t: 'Candidatures : tout ce qui a plus de deux ans est supprimé', c: L => { const b = L.bases.cand; return !!b.ran && +b.rule.n <= 24 && b.done.includes('c3') && b.done.includes('c4'); } },
    { t: 'Caméras : aucune image de plus d\'un mois ne reste, hors procédure', c: L => { const b = L.bases.video; return !!b.ran && b.done.includes('v2') && b.done.includes('v3'); } },
    { t: 'Les deux éléments d\'une procédure en cours sont gelés et conservés', c: L => ['cand', 'video'].every(k => L.bases[k].rows.some(r => r.flag && r.held)) && !!L.bases.cand.ran && !!L.bases.video.ran },
    { t: 'Abonnés : les adresses sans contact depuis plus de trois ans sont supprimées, les autres restent', c: L => { const b = L.bases.pros; return !!b.ran && b.done.includes('p4') && b.rows.some(r => r.id === 'p1'); } },
    { t: 'Factures : les anciens clients passent en archive, sans être perdus', c: L => L.bases.clients.arch.includes('b2') && !L.bases.clients.done.includes('b2') && L.bases.clients.rows.some(r => r.id === 'b1') },
    { t: 'Factures de plus de dix ans : supprimées pour de bon', c: L => L.bases.clients.done.includes('b3') },
    TRACE,
  ],
  hints: [
    'Les durées sont au <b>Registre des traitements</b>, colonne Conservation. Le jeu de données ne fait qu\'appliquer ce qui y est écrit.',
    '« Masquer » laisse la donnée en place : ce n\'est pas une suppression. Pour les factures, supprimer tout de suite serait illégal : la loi demande dix ans.',
    'Si l\'exécution s\'arrête, lis le message : une ligne marquée « Procédure en cours » doit être gelée avec son bouton, puis il faut simuler à nouveau.',
    'Candidatures : 2 ans, Supprimer, geler le dossier prud\'hommes. Caméras : 1 mois, Supprimer, geler l\'extrait remis à la police. Abonnés : 3 ans, Supprimer. Factures : 3 ans, Archive à accès restreint, durée totale 10 ans. À chaque fois : Enregistrer la règle, Simuler, Exécuter la purge. La simulation montre l\'effet avant tout geste irréversible.',
  ],
  solutionSteps: [
    '<b>Durées et purge → Candidatures</b> : 2 ans, « Supprimer », enregistrer. « Geler » la ligne des prud\'hommes. « Simuler », puis « Exécuter la purge ».',
    '<b>Images des caméras</b> : 1 mois, « Supprimer », geler l\'extrait remis à la police, simuler, exécuter.',
    '<b>Abonnés</b> : 3 ans, « Supprimer », simuler, exécuter.',
    '<b>Commandes et factures</b> : 3 ans, « Déplacer vers l\'archive à accès restreint », durée totale 10 ans, simuler, exécuter.', TRACE_STEP ],
  solve: L => { [['cand', 24, 'sup', '', 'c5'], ['video', 1, 'sup', '', 'v4'], ['pros', 36, 'sup', ''], ['clients', 36, 'arch', 120]].forEach(([k, n, act, n2, hold]) => { go(L, 'purge.rule', { k, n, act, n2 }); if (hold) go(L, 'purge.hold', { k, id: hold }); go(L, 'purge.sim', { k }); go(L, 'purge.run', { k }); }); trace(L, 'J\'ai appliqué les durées de conservation à quatre jeux de données.', 'Parce que garder sans limite augmente le nombre de victimes d\'une fuite.', 'J\'ai simulé chaque purge avant de l\'exécuter et gelé les dossiers en procédure.'); } },

// ======================================================================= 6
{ id: 'btsrgpd-6', n: 6, title: 'Protéger les enfants du stage', level: 'Intermédiaire', mins: 28, tag: 'Risques et mesures réelles', routers: {}, consoles: ['vp', 'fs'], firstWindow: 'c:vp', mods: ['reg', 'flow', 'risk', 'aipd', 'postes'], start: { vp: 'flow', fs: 'sport' },
  setup: L => { L.now = at(16, 13, 0); ['recrut', 'news'].forEach(k => X.fill(L, k)); X.fill(L, 'stages', { mes: [] }); L.riskFacts = { stages: ['Le dossier Sport est ouvert aux 400 comptes de l\'entreprise, en modification.', 'Une copie du tableur se trouve sur PC-SPORT-04, un portable prêté aux entraîneurs, sans chiffrement.', 'Le dossier Sport ne fait pas partie de la sauvegarde de nuit.', 'Contenu : 86 enfants, avec allergies et traitements. Une erreur ou une perte le matin d\'un stage peut avoir un effet physique.'] }; },
  brief: `<p>Le tableur des stages contient les allergies de 86 enfants. Nora te confie l'examen complet de ce traitement, <b>puis les corrections</b>.</p>
  <ul><li><b>Parcours des données</b> : repère le risque réel à chacune des quatre étapes.</li><li><b>Risques et mesures</b> : évalue les trois événements, d'après le constat sur place, puis bâtis un plan qui les ramène tous sous le niveau « Élevé ».</li><li><b>Analyse d'impact ?</b> : examine les neuf critères et conclus.</li><li>Fenêtre <b>Fichiers</b> : applique le plan pour de vrai (autorisations, portable, sauvegarde).</li></ul>`,
  objectives: [
    { t: 'Le risque réel est repéré à la collecte, au stockage, au traitement et à la diffusion', c: L => X.flowOk(fi(L, 'stages')) },
    { t: 'L\'évaluation reflète le constat : gravité importante ou maximale, accès illégitime très vraisemblable', c: L => { const r = fi(L, 'stages').risk || {}; return !!(r.acces && r.modif && r.perte) && r.acces.g >= 3 && r.acces.v >= 3 && r.modif.g >= 3 && r.perte.g >= 2 && r.perte.v >= 2; } },
    { t: 'Le plan contient l\'accès réservé, le chiffrement et la sauvegarde ; plus aucun risque « Élevé »', c: L => { const f = fi(L, 'stages'); return ['acl', 'chiff', 'sauv'].every(m => (f.mes || []).includes(m)) && X.EVENTS.every(([e]) => { const z = X.q.residual(f, e); return !!z && z.g * z.v < 9; }); } },
    { t: 'Les critères réunis sont trouvés et l\'alerte « analyse d\'impact à mener » est donnée', c: L => { const a = fi(L, 'stages').aipd; return !!a && a.need && a.crit.includes('sens') && a.crit.includes('vuln') && a.crit.length <= 3; } },
    { t: 'Dossier Sport : fermé à « Tout le monde », ouvert à GRP-Sport', c: L => !X.q.open(L, 'sport') && X.q.can(L, 'sport', 'GRP-Sport') },
    { t: 'PC-SPORT-04 : disque chiffré et copie locale effacée', c: L => { const p = L.postes.find(x => x.id === 'PC-SPORT-04'); return p.crypt && !p.copies.length; } },
    { t: 'Le dossier Sport entre dans la sauvegarde de nuit', c: L => L.folders.find(f => f.id === 'sport').saved },
    TRACE,
  ],
  hints: [
    'Lis le « Constat sur place » en haut de la page de risques : chaque phrase correspond à une correction à faire dans la fenêtre Fichiers.',
    'Gravité : pense au pire réaliste pour l\'enfant, pas pour le club. Vraisemblance : un dossier ouvert à 400 personnes et un portable en clair, c\'est facile, donc élevé.',
    'Pour l\'analyse d\'impact, deux critères suffisent. Que contiennent ces données ? De qui parlent-elles ? 86 enfants, ce n\'est pas une grande échelle.',
    'Parcours : champs en trop, dossier ouvert à tous, allergie effacée ou mal saisie, portable volé. Risques : accès 4 et 4, modification 4 et 3, disparition 3 et 3. Plan : accès réservé, chiffrement, sauvegarde, journalisation, sensibilisation. Analyse d\'impact : données sensibles et personnes vulnérables. Fichiers : dossier Sport, retirer « Tout le monde », cocher la sauvegarde ; Ordinateurs portables, PC-SPORT-04, « Chiffrer » puis « Effacer la copie ». Chaque geste supprime une ligne du constat.',
  ],
  solutionSteps: [
    '<b>Parcours des données → Stages</b> : collecte « On demande plus que nécessaire », stockage « N\'importe quel compte d\'Aurora ouvre le dossier », traitement « Une allergie effacée ou mal saisie », diffusion « Le portable, non chiffré, est perdu ou volé ».',
    '<b>Risques et mesures → Stages</b> : accès 4 / 4, modification 4 / 3, disparition 3 / 3, enregistrer. Plan : accès réservé, chiffrement, sauvegarde, journalisation, sensibilisation, enregistrer.',
    '<b>Analyse d\'impact ? → Stages</b> : « Données sensibles » et « Personnes vulnérables », Conclure.',
    'Fenêtre <b>Fichiers</b> : dossier Sport, retirer « Tout le monde », cocher la sauvegarde de nuit. Ordinateurs portables : PC-SPORT-04, « Chiffrer », puis « Effacer la copie ».', TRACE_STEP ],
  solve: L => { const id = X.fiche(L, 'stages').id; X.STAGES.forEach(([s]) => go(L, 'flow.set', { id, s, v: X.FLOWS.stages[s][1].find(o => o[2])[0] })); go(L, 'risk.save', { id, 'acces-g': 4, 'acces-v': 4, 'modif-g': 4, 'modif-v': 3, 'perte-g': 3, 'perte-v': 3 }); go(L, 'risk.measures', { id, mes: ['acl', 'chiff', 'sauv', 'journ', 'sens'] }); go(L, 'aipd.save', { id, crit: ['sens', 'vuln'] }); go(L, 'perm.remove', { dir: 'sport', group: 'Tout le monde' }); go(L, 'dir.backup', { dir: 'sport', on: true }); go(L, 'pc.crypt', { id: 'PC-SPORT-04' }); go(L, 'pc.clean', { id: 'PC-SPORT-04' }); trace(L, 'J\'ai évalué les risques du fichier des stages et appliqué les mesures.', 'Parce qu\'il contient des données de santé sur des enfants.', 'J\'ai contrôlé les droits du dossier, le chiffrement et la sauvegarde.'); } },

// ======================================================================= 7
{ id: 'btsrgpd-7', n: 7, title: 'Une journée à la place de Nora', level: 'Avancé', mins: 35, tag: 'Demandes et violations', routers: {}, consoles: ['vp', 'cn'], firstWindow: 'c:vp', mods: ['req', 'br', 'reg'], start: { vp: 'home' },
  setup: L => { L.now = at(16, 14, 30); ['recrut', 'news', 'stages', 'badges', 'logs'].forEach(k => X.fill(L, k)); ['d1', 'd2', 'd3', 'd4', 'd5'].forEach(k => X.addReq(L, k)); L.breaches.push(X.mkBreach('pc'), X.mkBreach('usb')); },
  brief: `<p>Mercredi 16 décembre, 14 h 30. Nora est en formation jusqu'à demain midi. Sa boîte déborde, et elle t'a laissé un mot : « Regarde d'abord ce qui est <b>pressé</b>. »</p>
  <ul><li><b>Deux violations</b> sont ouvertes. Pour chacune : heure de prise de connaissance, faits, risque pour les personnes, suites éventuelles, puis clôture.</li><li><b>Cinq demandes</b> attendent une réponse : reconnais le droit exercé, vérifie l'identité sans excès, agis, réponds.</li></ul>
  <div class="tip">Un seul délai se compte en heures. Il est dans le tableau de bord. La notification se fait dans la fenêtre <b>Téléservice de notification</b>.</div>`,
  objectives: [
    { t: 'La clé USB perdue est documentée, notifiée à la CNIL dans les 72 heures, puis close', c: L => { const b = br(L, 'usb'); return b.closed && notified(b) && b.risk === 'risque' && !X.breachIssues(b).length; } },
    { t: 'Le portable chiffré est documenté au registre interne et clos, sans notification', c: L => { const b = br(L, 'pc'); return b.closed && !b.cnil && b.risk === 'aucun' && !X.breachIssues(b).length; } },
    { t: 'D-101 : Noé reçoit toutes ses données, et rien sur les autres', c: L => sent(L, 'd1') },
    { t: 'D-102 : Inès ne recevra plus aucune publicité', c: L => sent(L, 'd2') },
    { t: 'D-103 : le compte de Bastien est supprimé, ses factures sont archivées, et il sait pourquoi', c: L => sent(L, 'd3') },
    { t: 'D-104 : aucune donnée de Rose Aubert n\'est partie chez un inconnu', c: L => sent(L, 'd4') },
    { t: 'D-105 : le nom de Maëlys est corrigé, aussi chez le prestataire de paie', c: L => sent(L, 'd5') },
    TRACE,
  ],
  hints: [
    'La clé USB est connue depuis lundi matin : son délai de 72 heures finit jeudi matin. Commence par elle. Une demande, elle, laisse un mois.',
    'Pour chaque violation, demande-toi ce que peut faire la personne qui a trouvé l\'appareil. Disque chiffré : rien. Clé en clair avec 1 240 contacts : du hameçonnage ciblé.',
    'Un accès, c\'est « dites-moi et envoyez-moi ». Une opposition à la publicité ne se discute pas. Un effacement s\'arrête là où une loi oblige à conserver. Et une épouse est une autre personne que son mari.',
    'V-2026-08 : signalement lundi 9 h 05, confidentialité, 1240, hameçonnage, « Risque », deux mesures ; téléservice : initiale, CNIL en cinq étapes ; clore. V-2026-07 : appel de Julie lundi 8 h 15, confidentialité, 212, « Aucun risque », deux mesures ; clore. D-101 : accès, rien à demander, trois premiers éléments, en totalité, copie + informations + recours. D-102 : opposition, exécuter, en totalité, ce qui a été fait. D-103 : effacement, exécuter, en partie, fait + motif + recours. D-104 : accès, demander un élément connu, mettre en attente, ce qu\'il manque. D-105 : rectification, exécuter, en totalité, ce qui a été fait. Chaque réponse dit la vérité sur ce que tu viens de faire.',
  ],
  solutionSteps: [
    '<b>Violations → V-2026-08</b> : heure « Signalement du commercial », nature confidentialité, 1240 personnes, conséquence hameçonnage, « Risque », mesures « Prévenir la DPO » et « Chiffrer tous les portables », enregistrer.',
    'Fenêtre <b>Téléservice</b> : notification initiale, V-2026-08, Aurora Sport, dpo@aurora-sport.fr, confidentialité, 1240, hameçonnage, mesures, « Pas encore déterminé », déposer. Retour à la violation : « Clore ».',
    '<b>V-2026-07</b> : heure « Appel de Julie », confidentialité, 212 personnes, « Aucun risque », deux mesures, enregistrer, clore.',
    '<b>D-101</b> : Accès ; rien à demander ; commandes, commentaire interne, lettre ; en totalité ; copie, informations, recours. <b>D-102</b> : Opposition ; exécuter ; en totalité ; ce qui a été fait.',
    '<b>D-103</b> : Effacement ; exécuter ; en partie ; fait, motif, recours. <b>D-104</b> : Accès ; demander un élément connu ; mettre en attente ; ce qu\'il manque. <b>D-105</b> : Rectification ; exécuter ; en totalité ; ce qui a été fait.', TRACE_STEP ],
  solve: L => {
    go(L, 'breach.aware', { id: 'V-2026-08', i: 1 }); go(L, 'breach.save', { id: 'V-2026-08', nat: ['c'], n: '1240', conseq: ['spam'], risk: 'risque', mes: ['alerte', 'chiff'], cause: 'Clé personnelle non chiffrée.' });
    go(L, 'cnil.send', { ref: 'V-2026-08', type: 'init', n: '1240', nat: ['c'], conseq: ['spam'], mes: ['alerte', 'chiff'], contact: 'dpo@aurora-sport.fr', persons: 'nsp' }); go(L, 'breach.close', { id: 'V-2026-08' });
    go(L, 'breach.aware', { id: 'V-2026-07', i: 1 }); go(L, 'breach.save', { id: 'V-2026-07', nat: ['c'], n: '212', conseq: ['rien'], risk: 'aucun', mes: ['alerte', 'couper'], cause: 'Oubli dans un train.' }); go(L, 'breach.close', { id: 'V-2026-07' });
    answer(L, 'd1'); answer(L, 'd2', 1); answer(L, 'd3', 1); answer(L, 'd4'); answer(L, 'd5', 1);
    trace(L, 'J\'ai traité cinq demandes de droits et deux violations de données.', 'Parce que la loi fixe un mois pour les unes, 72 heures pour les autres.', 'J\'ai relu chaque lettre et gardé le récépissé de notification.'); } },

// ======================================================================= 8
{ id: 'btsrgpd-8', n: 8, title: 'La tablette volée', level: 'Avancé', mins: 45, tag: 'Synthèse', routers: {}, consoles: ['vp', 'cn', 'fs', 'web', 'in'], firstWindow: 'c:vp', mods: ['pistes', 'reg', 'form', 'br', 'charte', 'sup', 'audit', 'postes'], start: { vp: 'home' },
  setup: L => { L.now = at(38, 9, 30); ['recrut', 'news', 'stages', 'badges', 'contact', 'floc', 'logs'].forEach(k => X.fill(L, k)); L.formsOnly = ['news', 'stages', 'fid']; ['news', 'stages'].forEach(k => X.okForm(L, k)); const s = L.folders.find(f => f.id === 'sport'); s.perms = s.perms.filter(p => p[0] !== 'Tout le monde'); s.saved = true; X.addPiste(L, 'fid'); L.breaches.push(X.mkBreach('tablette')); L.charte.on = ['besoin', 'total', 'mdp']; },
  brief: `<p>Jeudi 7 janvier 2027, 9 h 30. Thomas a prévenu Léa ce matin : la <b>tablette des stages</b> a été volée hier soir dans une voiture. Et demain, Karim présente le dossier « données personnelles » à la direction. Nora te confie tout le dossier.</p>
  <ul><li><b>La violation V-2027-01</b> d'abord : qualifier, notifier la CNIL, prévenir les parents, clore.</li><li><b>La carte de fidélité</b> de Sarah démarre lundi : inscris-la au registre, fais valider la fiche, corrige son formulaire et mets-le en ligne.</li><li><b>La charte</b> : le chapitre « Données personnelles » est à revoir, puis à publier dans les règles.</li><li><b>Les encadrants</b> : un support de sensibilisation adapté, avec un effet mesuré.</li><li>Il reste un portable en clair. Et le <b>contrôle blanc</b>, une répétition avant un vrai contrôle, doit être entièrement vert.</li></ul>`,
  objectives: [
    { t: 'V-2027-01 est qualifiée : bonne heure, 86 enfants, risque élevé', c: L => { const b = br(L, 'tablette'); return b.risk === 'eleve' && !X.breachIssues(b).length; } },
    { t: 'La CNIL est notifiée dans les 72 heures, avec un contact et le bon nombre de personnes', c: L => { const b = br(L, 'tablette'); return notified(b) && b.cnil.n === 86; } },
    { t: 'Chaque parent est prévenu en mots simples, et la violation est close', c: L => { const b = br(L, 'tablette'); return !!b.inform && b.closed; } },
    { t: 'La carte de fidélité est au registre, fiche validée par Nora', c: L => X.q.valid(L, 'fid') },
    { t: 'Son formulaire ne demande que l\'utile, informe le client et il est en ligne', c: L => L.forms.fid.online && !X.formIssues(L, 'fid').length },
    { t: 'La charte protège les données, sans règle abusive, et elle est publiée dans l\'ordre', c: L => L.charte.pub && L.charte.cse && L.charte.annex && !X.charteIssues(L).length },
    { t: 'Un support adapté aux encadrants des stages a fait progresser les bons gestes', c: L => L.sups.some(s => s.pub === 'sport' && s.ok) },
    { t: 'Le contrôle blanc est entièrement vert', c: L => !!L.audit && L.audit.res.every(x => x.ok) && X.audit(L).every(x => x.ok) },
    TRACE,
  ],
  hints: [
    'Ouvre d\'abord la violation : c\'est la seule tâche qui se compte en heures. Le compteur part du moment où Aurora a su, pas du vol.',
    'Des données de santé d\'enfants, en clair, chez un voleur : relis l\'échelle des trois niveaux. Pour la fiche de la carte de fidélité, la piste t\'attend dans « Pistes à traiter » et Sarah a répondu à toutes tes questions.',
    'La charte refuse d\'avancer ? Le message cite la règle à retirer ou à ajouter. Pour le support, pense à ce que font les encadrants : une tablette, un terrain, une voiture. Le contrôle blanc te dit ce qui manque, avec un lien.',
    'Violation : signalement de Thomas à 8 h 40, confidentialité, 86, divulgation d\'informations intimes, « Risque élevé », prévenir la DPO, couper l\'accès, plainte. Téléservice, puis message aux parents (quatre éléments, jamais la liste), clore. Fiche : base Contrat, clients, identité + coordonnées + achats, boutique, Fidélio, aucun transfert, 3 ans après le dernier contact, accès réservé + double authentification. Formulaire : nom et courriel obligatoires, anniversaire facultatif, le reste retiré. Charte : les six premières règles, CSE, annexe, publication. Support : encadrants, ton « On vous aide », copie + verrou + signaler, contact. Fichiers : chiffrer PC-SPORT-04. Contrôle blanc en dernier, car il lit l\'état réel.',
  ],
  solutionSteps: [
    '<b>Violations → V-2027-01</b> : heure « Signalement de Thomas », confidentialité, 86, conséquence « Divulgation d\'informations intimes », « Risque élevé », mesures « Prévenir la DPO », « Fermer l\'accès », « Déposer plainte », enregistrer.',
    '<b>Téléservice</b> : notification initiale, V-2027-01, Aurora Sport, dpo@aurora-sport.fr, 86 personnes, mesures, personnes informées, déposer. Puis dans la violation : message aux parents (nature, conséquences, mesures, contact), appel et courriel à chaque parent, et « Clore ».',
    '<b>Pistes → Carte de fidélité → Créer une fiche</b>, puis au registre : Contrat ; clients ; identité, coordonnées, achats ; Boutique ; Fidélio ; aucun transfert ; 3 ans à partir du dernier contact ; accès réservé, double authentification, suppression. Relecture.',
    '<b>Formulaires → Carte de fidélité</b> : nom et courriel obligatoires, mois d\'anniversaire facultatif, trois champs retirés, case non cochée et séparée, six mentions, désinscription. « Mettre en ligne ».',
    '<b>Charte</b> : coche les six premières règles seulement, puis CSE, annexe, publication. <b>Supports</b> : encadrants, affiche, ton d\'aide, un titre, trois gestes (copie, tablette verrouillée, signaler), contact, « Diffuser et mesurer ».',
    '<b>Fichiers → Ordinateurs portables</b> : PC-SPORT-04, « Chiffrer ». Puis <b>Contrôle blanc</b> : « Lancer le contrôle ».', TRACE_STEP ],
  solve: L => {
    const v = 'V-2027-01'; go(L, 'breach.aware', { id: v, i: 1 }); go(L, 'breach.save', { id: v, nat: ['c'], n: '86', conseq: ['intim', 'spam'], risk: 'eleve', mes: ['alerte', 'couper', 'plainte'], cause: 'Tablette sans code ni chiffrement, laissée dans une voiture.' });
    go(L, 'cnil.send', { ref: v, type: 'init', n: '86', nat: ['c'], conseq: ['intim'], mes: ['alerte', 'couper', 'plainte'], contact: 'dpo@aurora-sport.fr', persons: 'oui' }); go(L, 'breach.inform', { id: v, parts: ['nature', 'conseq', 'mesures', 'contact'], canal: 'direct' }); go(L, 'breach.close', { id: v });
    go(L, 'piste.fiche', { id: 'fid' }); saveRef(L, 'fid'); fixForm(L, 'fid');
    go(L, 'charte.set', { on: X.CHARTE.filter(c => c[2]).map(c => c[0]) }); ['cse', 'annex', 'pub'].forEach(s => go(L, 'charte.step', { s }));
    go(L, 'sup.save', { pub: 'sport', format: 'affiche', ton: 'aide', title: 'Ta tablette connaît les allergies de 86 enfants', gest: ['copie', 'verrou', 'signal'], contact: true }); go(L, 'sup.send', {});
    go(L, 'pc.crypt', { id: 'PC-SPORT-04' }); go(L, 'audit.run', {});
    trace(L, 'J\'ai géré le vol d\'une tablette, de la notification à la sensibilisation.', 'Parce que des données de santé d\'enfants étaient exposées.', 'J\'ai obtenu un contrôle blanc entièrement conforme.'); } },
];
})(typeof window !== 'undefined' ? window : globalThis);

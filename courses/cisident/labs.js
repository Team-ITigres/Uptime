/* Uptime · Prouver qui l'on est (certification CISSP) — les 8 missions (window.LABS), toutes dans la console « La Loge ».
   X.SOL[n](L) applique une solution par les mêmes opérations que l'écran. Chaque objectif relit l'état : jugement et preuve,
   effets rejoués sur la version finale. Plusieurs solutions valables sont acceptées.
   Formes : dossier à instruire, décision sous contrainte, plan à équiper, enquête, audit, plan de raccordement, cellule de crise, mission complète. */
(function (G) {
'use strict';
const X = G.CIID, { F, B, S, act } = X;
const read = L => X.docsOf(L.n).forEach(d => act(L, 'read', { id: d.id }));
const why = (L, o) => Object.keys(o).forEach(k => act(L, 'why', { k, v: o[k] }));
const ch = (L, o) => Object.keys(o).forEach(k => act(L, 'ch', { k, v: o[k] }));
const pol = (L, o) => { Object.keys(o).forEach(k => act(L, 'pol', { k, v: o[k] })); act(L, 'pol.run'); };
const dossier = (L, id, run, st, ev, dec) => { run.forEach(c => act(L, 'pf.run', { id, c })); ['res', 'val', 'ver'].forEach((q, i) => { act(L, 'pf.st', { id, q, v: st[i] }); act(L, 'pf.ev', { id, q, v: ev[i] }); }); act(L, 'pf.dec', { id, v: dec }); };
const verify = L => { F.TR[L.n].forEach(m => { act(L, 'f.v', { id: m.id, v: m.bad ? 'no' : 'ok' }); if (m.bad) act(L, 'f.f', { id: m.id, v: m.bad }); }); };

// ===================================================================== solutions
X.SOL = {
  1: L => { read(L); dossier(L, 'come', ['hr', 'doc', 'face'], [1, 1, 1], ['hr', 'doc', 'face'], 'open'); dossier(L, 'camille', ['hr', 'doc'], [0, 0, 0], ['hr', 'doc', 'p1'], 'wait'); dossier(L, 'florian', ['hr', 'doc', 'call'], [1, 0, 0], ['hr', 'doc', 'call'], 'deny'); dossier(L, 'hortense', ['hr', 'doc', 'face'], [1, 1, 0], ['hr', 'doc', 'face'], 'wait'); dossier(L, 'gaspard', ['hr', 'doc', 'call'], [1, 0, 0], ['hr', 'doc', 'call'], 'deny'); act(L, 'review'); },
  2: L => { read(L); Object.entries({ adm: 'key', cpt: 'hello', gui: 'key', sie: 'sync', ate: 'pwd' }).forEach(([p, v]) => act(L, 'au.m', { p, v })); act(L, 'au.two', { p: 'adm' }); why(L, { 'au.adm': 'b.poste', 'au.cpt': 'b.compta', 'au.gui': 'b.guichet', 'au.sie': 'b.siege', 'au.ate': 'b.atelier', rec: 'b.voix' }); ch(L, { rec: 'desk', exc: 'ro', exw: 'agathe', exr: 'sep' }); act(L, 'au.run'); },
  3: L => { read(L); [['argos', 47.5], ['iliane', 51]].forEach(([sen, t]) => { act(L, 'bio.pr', { sen, t }); act(L, 'bio.cer', { sen }); }); act(L, 'bio.sen', { v: 'iliane' }); [['inf', '11', 56], ['srv', '11', 61], ['ves', 'none', 73]].forEach(([d, v, t]) => { act(L, 'bio.mode', { d, v }); act(L, 'bio.t', { d, t }); }); ch(L, { gab: 'card', rep: 'agent' }); why(L, { sen: 'c.cent', 'bio.inf': 'c.pharma', 'bio.srv': 'c.srv', 'bio.ves': 'c.commode', gab: 'c.garde1', rep: 'c.plaie' }); act(L, 'bio.run'); },
  4: L => { read(L); X.LOG.forEach((l, i) => act(L, 'lane', { i, v: l[5] })); ch(L, { cau: 'rel', pwn: 'ses' }); act(L, 'pr', { k: 'pr1', v: 2 }); act(L, 'pr', { k: 'pr2', v: 7 }); ['bank', 'sav', 'aut', 'rev', 'rule'].forEach(k => act(L, 'ct.in', { k })); pol(L, { idle: 60, abs: 12, phi: 1, step: 1, kill: 1, newa: 1 }); },
  5: L => { read(L); verify(L); ['sig', 'aud', 'exp', 'irt', 'rep'].forEach(k => act(L, 'f.chk', { k })); act(L, 'f.skew', { v: 2 }); act(L, 'f.key', { k: 'k27' }); act(L, 'f.key', { k: 'kx' }); act(L, 'f.run'); ch(L, { r5c: 'off', r5w: 'aur' }); why(L, { r5: 'e.off', r5w: 'e.client' }); },
  6: L => { read(L); Object.entries(X.APP).forEach(([id, a]) => act(L, 'arc.app', { id, v: a[1][0] })); Object.entries(X.PPL).forEach(([id, a]) => act(L, 'arc.ppl', { id, v: a[1][0] })); ch(L, { hyb: 'phs', brk: 'two', jit: 'min', out: 'sig' }); X.whyIn(6).forEach(k => why(L, { [k]: X.WHY[k][0] })); act(L, 'arc.run'); },
  7: L => { read(L); ['call', 'cut', 'rev', 'log', 'dis', 'kar', 'nor', 'ant'].forEach(k => act(L, 'cri.do', { k })); act(L, 'cri.wait'); act(L, 'cri.do', { k: 'tmp' }); act(L, 'cri.end'); ch(L, { c7a: 'reb', c7o: 'emp' }); why(L, { c7: 'g.reste', c7n: 'g.num', c7v: 'g.huit', c7s: 'g.sess' }); },
  8: L => {
    read(L); dossier(L, 'oscar', ['hr', 'doc', 'face'], [1, 1, 1], ['hr', 'doc', 'face'], 'open'); dossier(L, 'gabin', ['hr', 'doc', 'face'], [1, 0, 1], ['hr', 'doc', 'face'], 'wait');
    Object.entries({ edu: 'key', med: 'hello', fam: 'sync' }).forEach(([p, v]) => act(L, 'au.m', { p, v })); why(L, { 'au.edu': 'h.edu', 'au.med': 'h.med', 'au.fam': 'h.fam', 'bio.soin': 'h.soin', dec: 'h.lien' }); act(L, 'bio.mode', { d: 'soin', v: '11' }); act(L, 'bio.t', { d: 'soin', t: 56 }); act(L, 'bio.run');
    pol(L, { idle: 10, abs: 8 }); verify(L); ['uri', 'rep', 'pkce', 'aud', 'exp', 'irt'].forEach(k => act(L, 'f.chk', { k })); act(L, 'f.run'); ch(L, { dec: 'part', sig: 'emilie', rvw: 'mai' });
  },
};

// ===================================================================== vérifications partagées
const decided = L => X.cases(L.n).every(k => L.pf[k].dec) && X.cases(L.n).every(k => Object.keys(X.STEP).every(q => L.pf[k].st[q] != null && L.pf[k].ev[q]));
const rightDec = L => X.cases(L.n).every(k => L.pf[k].dec === X.PF[k].dec);
const auRan = L => L.au.ran === X.auSig(L), bioRan = L => L.bio.ran === B.sig(L), mine = (L, ...i) => i.every(x => L.inv.lane[x] === 'i');
const judged = L => F.TR[L.n].every(m => L.fed.v[m.id] === 'ok' || (L.fed.v[m.id] === 'no' && L.fed.f[m.id]));
const fedRan = L => L.fed.ran === X.fedSig(L), res = L => F.replay(L.fed, F.TR[L.n]);
const polRan = L => L.pol.ran === S.sig(L);
const door = (L, k) => B.door(L, k).st === 'ok' && X.whyOk(L, 'bio.' + k);
const cer = (L, k) => L.bio.cer[k] != null && Math.abs(L.bio.cer[k] - B.cer(k)) <= 1.5;
const arc = (L, set, sec, ids) => ids.every(k => set[k][1].includes(L.arc[sec][k]) && X.whyOk(L, 'arc.' + k));
const shut = L => L.cri.end, at = X.criAt, did = X.criIn, never = (L, ...k) => !k.some(x => L.cri.seq.includes(x));
// un objectif ne se valide qu'après une relecture à jour : tâtonner ne donne aucune indication en direct
const mk = (n, o) => ({ id: 'cisident-' + n, n, routers: {}, consoles: ['cii'], firstWindow: 'c:cii', ...o,
  brief: o.brief + '<p>Les objectifs se valident à la relecture : rejoue s\'il y a un rejeu, puis « Note de décision », « Faire relire ». Un choix modifié ensuite demande de recommencer ces deux gestes.</p>',
  objectives: o.objectives.map(x => ({ t: x.t, c: L => X.reread(L) && x.c(L) })),
  // la solution repart de l'état initial de la mission : elle s'applique même par-dessus un travail commencé
  solve: L => { const ui = L.ui; Object.keys(L).forEach(k => delete L[k]); Object.assign(L, X.createLab({ n }), { ui }); X.SOL[n](L); act(L, 'review'); } });

G.LABS = [
mk(1, { title: 'Cinq demandes avant midi', level: 'Fondation', mins: 25, route: 'docs/a1',
  brief: '<p>Mardi 2 mars 2027. Cinq personnes veulent un compte. Ou disent qu\'elles sont ces personnes.</p><ul><li>Dans « Le comptoir », ouvre chaque dossier et fais les <b>contrôles</b> utiles. Tu as 75 minutes.</li><li>Juge les trois étapes : <b>resolution</b>, <b>validation</b>, <b>verification</b>. Cite la preuve de chacune, même quand l\'étape n\'est pas tenue.</li><li>Puis ouvre, attends ou refuse.</li></ul><p>Bloqué ? « Faire relire », dans la note de décision, te dit ce qui ne tient pas. Pas ce qu\'il faut répondre.</p>',
  objectives: [
    { t: 'Côme Lorrain : trois étapes jugées, une preuve pour chacune, et la décision qui en découle', c: L => X.pfOk(L, 'come') },
    { t: 'Camille Royer : même exigence', c: L => X.pfOk(L, 'camille') },
    { t: 'Florian Maillard : même exigence', c: L => X.pfOk(L, 'florian') },
    { t: 'Hortense Monnier : même exigence', c: L => X.pfOk(L, 'hortense') },
    { t: 'Gaspard Tournier : même exigence', c: L => X.pfOk(L, 'gaspard') },
    { t: 'Les cinq demandes sont tranchées dans le temps imparti, et aucun compte n\'est ouvert au nom d\'un autre, personne n\'est accusé à tort', c: L => decided(L) && rightDec(L) && X.pfTime(L) <= X.CAPT[1] },
  ],
  hints: [
    'Trois questions, trois preuves. « Existe-t-il, et est-il seul ? » se lit au dossier RH. « La pièce est-elle vraie ? » se lit sur la pièce. « Est-ce lui ? » demande autre chose.',
    'Un contrôle qui ne répond pas à la question ne la prouve pas. Que démontrent des réponses justes à des questions personnelles ?',
    'Sépare le doute de la fraude. Une étape manque : on attend. Un fait contredit la demande, comme la vraie personne qui décroche ailleurs : on refuse.',
    'Côme : dossier RH, pièce, visage, tout est tenu, ouvrir. Camille : deux personnes au dossier, pièce masquée, personne à comparer, attendre. Florian : le vrai décroche, refuser. Hortense : visage non concluant, attendre. Gaspard : bande de lecture fausse, le vrai est à Nantes, refuser.' ],
  solutionSteps: ['Côme : dossier RH, pièce, visage ; les trois étapes sont tenues ; ouvrir. Son adresse a changé : le dossier RH explique pourquoi, et ce n\'est pas une anomalie', 'Camille : dossier RH (deux homonymes), pièce (date masquée) ; aucune étape tenue ; attendre', 'Florian : dossier RH, pièce (aucune), rappel au numéro du dossier ; seule la resolution est tenue ; refuser et signaler', 'Hortense : dossier RH, pièce, visage ; la verification manque ; attendre un rendez-vous sur place', 'Gaspard : dossier RH, pièce (clé de contrôle fausse), rappel ; refuser et signaler', 'Pourquoi : le visage de Gaspard correspond à sa carte, mais la carte est fausse. Une verification ne vaut que ce que vaut la validation'] }),

mk(2, { title: 'Un verrou par porte', level: 'Fondation', mins: 30, route: 'docs/b1',
  brief: '<p>Mercredi 10 mars. La double authentification du club a déjà été contournée une fois. Il faut choisir une méthode pour cinq populations, avec <b>800 €</b>.</p><ul><li>Dans « Méthodes », choisis un authentificateur par population, avec la <b>phrase</b> des documents qui l\'impose.</li><li>Dans « Récupération et écarts », décide ce qu\'on fait d\'un accès perdu, et rédige l\'<b>écart</b>, si une population reste mal équipée.</li><li>Rejoue la semaine.</li></ul><p>L\'argent ne suffira pas à tout. Le bon renoncement est écrit, signé et daté.</p>',
  objectives: [
    { t: 'Administrateurs : le niveau attendu, sans dépendre d\'un seul poste, et un second exemplaire', c: L => auRan(L) && X.auOk(L, 'adm') },
    { t: 'Comptabilité : une fausse page n\'obtient rien, avec le matériel dont elle dispose', c: L => auRan(L) && X.auOk(L, 'cpt') },
    { t: 'Guichets : même exigence, sur des postes partagés', c: L => auRan(L) && X.auOk(L, 'gui') },
    { t: 'Siège et commerce : même exigence', c: L => auRan(L) && X.auOk(L, 'sie') },
    { t: 'Atelier : une décision défendable et, s\'il y a un écart, sa compensation, sa signature et sa date', c: L => auRan(L) && X.auOk(L, 'ate') && X.is(L, { exc: 'ro', exw: 'agathe', exr: 'sep' }) },
    { t: 'Un accès perdu se retrouve sans croire quelqu\'un sur parole', c: L => auRan(L) && X.is(L, { rec: 'desk' }) && X.whyOk(L, 'rec') },
    { t: 'La semaine rejouée sur la version finale ne donne aucun compte à un autre, pour 800 € au plus', c: L => L.au.ran === X.auSig(L) && X.auCost(L) <= X.BUD[2].cap && X.week(L).every(w => w.k === 'ok') },
  ],
  hints: [
    'Pars de ce que les gens ont dans les mains : un poste à eux, un téléphone, ou rien. La moitié des méthodes tombe d\'elle-même.',
    'Un code juste, recopié sur une fausse page, reste juste. Cherche les méthodes qui vérifient l\'adresse du site à la place de la personne.',
    'Additionne les clés matérielles. Une population passe un écran par semaine, sans donnée sensible : c\'est là que l\'argent manquera le moins.',
    'Administrateurs : clé matérielle, second exemplaire. Comptabilité : clé d\'accès liée au poste. Guichets : clé matérielle. Siège : clé d\'accès synchronisée. Atelier : mot de passe, lecture seule, Agathe, 6 septembre. Récupération : nouvelle preuve d\'identité.' ],
  solutionSteps: ['Administrateurs : clé de sécurité matérielle, second exemplaire coché ; phrase de Karim sur les machines', 'Comptabilité : clé d\'accès liée au poste ; phrase de Claire sur les quatre postes', 'Guichets : clé de sécurité matérielle ; phrase d\'Antoine sur les postes partagés', 'Siège : clé d\'accès synchronisée ; phrase de Hugo sur les téléphones. Atelier : mot de passe ; phrase d\'Agathe', 'Récupération : nouvelle preuve d\'identité, puis accès temporaire ; phrase de Hugo sur la voix. Écart : lecture seule, Agathe Simon, 6 septembre 2027', '« Rejouer la semaine », puis « Faire relire » dans la note de décision. Pourquoi : 90 € de réserve, 150 € de seconds exemplaires et 420 € de guichets laissent 140 €, et l\'atelier en demanderait 240'] }),

mk(3, { title: 'Trois portes et une paume', level: 'Intermédiaire', mins: 30, route: 'docs/c1',
  brief: '<p>Mercredi 17 mars. Un commercial promet « une erreur sur 100 000 ». Mehdi t\'a gardé les mesures.</p><ul><li>Dans « Les deux lecteurs », trouve et note le <b>point de croisement</b> de chaque lecteur, puis choisis.</li><li>Dans « Les portes », décide pour chacune : biométrie ou non, seule ou avec un badge, et à quel <b>seuil</b>.</li><li>Place le gabarit, et prévois celui que le lecteur refuse à tort.</li><li>Rejoue la semaine du centre.</li></ul><p>Une porte bien équipée n\'est pas toujours la plus équipée.</p>',
  objectives: [
    { t: 'Les deux points de croisement sont notés, et le lecteur retenu se justifie par une phrase', c: L => cer(L, 'argos') && cer(L, 'iliane') && L.bio.sen === 'iliane' && X.whyOk(L, 'sen') },
    { t: 'Armoire à pharmacie : les deux taux d\'erreur tiennent, et la phrase qui l\'impose est citée', c: L => bioRan(L) && door(L, 'inf') },
    { t: 'Salle des serveurs : même exigence, avec l\'exigence de Mehdi en plus', c: L => bioRan(L) && door(L, 'srv') },
    { t: 'Vestiaire : la décision se défend devant Nora, phrase à l\'appui', c: L => bioRan(L) && door(L, 'ves') },
    { t: 'Un vol de base ne peut pas emporter les paumes du centre', c: L => bioRan(L) && X.is(L, { gab: 'card' }) && X.whyOk(L, 'gab') },
    { t: 'Une bonne personne refusée entre quand même, sans affaiblir la porte', c: L => bioRan(L) && X.is(L, { rep: 'agent' }) && X.whyOk(L, 'rep') },
    { t: 'La semaine a été rejouée sur la version finale, et toutes les portes tiennent', c: L => L.bio.ran === B.sig(L) && B.doors(3).every(k => B.door(L, k).st === 'ok') },
  ],
  hints: [
    'Le croisement est le seuil où les deux erreurs sont égales. Déplace le curseur jusqu\'à lire deux fois le même taux, puis note-le.',
    'Chercher une paume parmi quarante, c\'est tenter quarante fois de se tromper. La comparer à une seule, celle du badge, change tout.',
    'Pour chaque porte, monte le seuil jusqu\'à respecter les fausses acceptations, puis vérifie que les faux refus tiennent encore. S\'il n\'existe aucun seuil, c\'est la méthode qu\'il faut changer.',
    'Croisements : environ 47,5 pour Argos, 51 pour Iliane. Iliane. Armoire : badge et paume, seuil 56. Serveurs : badge et paume, seuil 61. Vestiaire : pas de biométrie. Gabarit dans le badge. Refus : un agent vérifie et ouvre.' ],
  solutionSteps: ['« Les deux lecteurs » : Argos vers 47,5, « Noter ce croisement » ; Iliane vers 51, noter ; retenir Iliane ; phrase de Mehdi sur le taux passé sous silence', '« Les portes » : armoire en badge et paume, seuil 56 (toute valeur entre 53 et 60 convient) ; salle des serveurs en badge et paume, seuil 61 ; vestiaire sans biométrie', 'Phrases : Émilie sur les quarante inscrits, Mehdi sur les deux facteurs, Nora sur la commodité', 'Gabarit dans le badge, phrase de Nora : une base volée emporterait toutes les paumes, un badge perdu n\'en emporte qu\'une. Refus : un agent, phrase d\'Émilie sur les pansements', '« Rejouer la semaine »', 'Pourquoi : à quarante inscrits, aucun seuil ne tient les deux exigences en recherche libre. Avec un badge, une large plage convient'] }),

mk(4, { title: 'Deux Nadia, le même lundi', level: 'Intermédiaire', mins: 30, route: 'docs/d1',
  brief: '<p>Mercredi 24 mars. Le mot de passe a été changé, la double authentification était active, et un IBAN a bougé quand même.</p><ul><li>Dans « La journée de Nadia », attribue chaque ligne : elle, ou quelqu\'un d\'autre.</li><li>Nomme la cause, puis explique pourquoi le nouveau mot de passe n\'a rien arrêté. Une <b>ligne</b> à chaque fois.</li><li>Mets les gestes d\'urgence dans l\'ordre : le virement part dans <b>40 minutes</b>.</li><li>Écris la <b>politique de session</b> qui aurait tenu, sans empêcher Nadia de travailler.</li></ul>',
  objectives: [
    { t: 'Les douze lignes ont chacune leur auteur', c: L => X.LOG.every((l, i) => L.inv.lane[i] === l[5]) },
    { t: 'La cause est nommée, avec la ligne du journal qui la prouve', c: L => X.is(L, { cau: 'rel' }) && L.inv.pr1 === 2 && mine(L, 2) },
    { t: 'L\'échec du changement de mot de passe est expliqué, avec une ligne qui le montre', c: L => X.is(L, { pwn: 'ses' }) && [7, 9].includes(L.inv.pr2) && mine(L, 7, 9) },
    { t: 'Les gestes d\'urgence arrêtent le virement, gardent les preuves et ferment toutes les entrées', c: L => L.inv.seq.length > 0 && !X.contain(L).bad.length },
    { t: 'La politique de session, rejouée, arrête l\'intrus à chacun de ses gestes', c: L => polRan(L) && S.play(L).every(x => x.k === 'ok') },
    { t: 'Sous la même politique, les sessions finissent, et Nadia peut faire sa journée', c: L => polRan(L) && L.pol.idle <= 60 && L.pol.abs <= 24 && S.work(L).every(x => x.k === 'ok') },
  ],
  hints: [
    'Le nom est le même partout : il ne sert à rien. Regarde le numéro de session et l\'adresse.',
    'Une connexion peut être approuvée par Nadia et profiter à quelqu\'un d\'autre. À quelle minute a-t-elle approuvé, et quelle session est née à ce moment-là ?',
    'Urgence : l\'argent, puis les preuves. Ensuite, demande-toi ce que l\'intrus ferait si tu fermais ses sessions en lui laissant un téléphone enregistré.',
    'Cause : fausse page, ligne 08:16. Mot de passe : session déjà ouverte, ligne 10:20. Ordre : banque, copie, « Téléphone 2 », sessions, règle. Politique : clé d\'accès, nouvelle preuve pour un IBAN, sessions fermées au changement, ajout protégé, 1 heure, 12 ou 24 heures. Pas de jeton lié : le logiciel ne sait pas.' ],
  solutionSteps: ['Session S-41 : Nadia. Sessions S-57 et S-88 : quelqu\'un d\'autre, connexion de 08:16 comprise', 'Cause : fausse page, preuve 08:16. Mot de passe : session déjà ouverte, preuve 10:20', 'Ordre : appeler la banque, copier journal et règles, retirer « Téléphone 2 », fermer les sessions, supprimer la règle ; « Dérouler » pour vérifier. Fermer les sessions avant de retirer le téléphone laisserait l\'intrus revenir', 'Politique : clé d\'accès, nouvelle preuve avant un IBAN, sessions fermées avec le mot de passe, ajout d\'authentificateur protégé, inactivité 1 heure, durée 12 heures', '« Rejouer la journée »', 'Pourquoi : la preuve d\'identité est vérifiée à l\'entrée, puis un jeton la remplace. Qui tient le jeton tient la session'] }),

mk(5, { title: 'Huit réponses trop bien reçues', level: 'Intermédiaire', mins: 35, route: 'docs/e1',
  brief: '<p>Mercredi 31 mars. Placéo, la billetterie en ligne, a accepté tout ce qu\'on lui a envoyé hier.</p><ul><li>Dans « Réponses reçues », lis les huit assertions et <b>juge</b> chacune. Pour un refus, désigne la <b>ligne</b> en cause.</li><li>Dans « Réglages de Placéo », remets les contrôles, la tolérance et les bons certificats.</li><li>Rejoue la journée : les fausses doivent tomber, les vraies doivent passer.</li><li>Rédige le constat.</li></ul><p>Un contrôle trop sévère ferme aussi la porte aux clients.</p>',
  objectives: [
    { t: 'Réponses t1, t2 et t3 : verdict juste, et ligne en cause désignée s\'il y en a une', c: L => ['t1', 't2', 't3'].every(k => X.fedV(L, k)) },
    { t: 'Réponses t4 et t5 : même exigence', c: L => ['t4', 't5'].every(k => X.fedV(L, k)) },
    { t: 'Réponses t6 et t8 : même exigence', c: L => ['t6', 't8'].every(k => X.fedV(L, k)) },
    { t: 'La réponse qui a permis le remboursement est démasquée, et la cause est nommée', c: L => judged(L) && X.fedV(L, 't7') && X.is(L, { r5c: 'off' }) },
    { t: 'La journée rejouée sur les réglages finaux refuse toutes les fausses réponses', c: L => fedRan(L) && judged(L) && res(L).filter(r => r.m.bad).every(r => !r.ok) && !L.fed.keys.includes('kx') },
    { t: 'Les mêmes réglages, avec tous les contrôles actifs, laissent passer toutes les vraies', c: L => fedRan(L) && F.ORDER.saml.every(k => L.fed.chk[k]) && res(L).filter(r => !r.m.bad).every(r => r.ok) },
    { t: 'Le constat cite l\'origine de la faute, et désigne celui qui peut la réparer', c: L => X.is(L, { r5c: 'off', r5w: 'aur' }) && X.whyOk(L, 'r5') && X.whyOk(L, 'r5w') },
  ],
  hints: [
    'Lis chaque réponse comme une lettre : qui l\'a signée, à qui est-elle adressée, jusqu\'à quand vaut-elle, à quelle question répond-elle, l\'a-t-on déjà reçue ?',
    'Compare les numéros d\'assertion entre eux. Compare aussi « Audience » et l\'identifiant de Placéo, écrit dans les réglages.',
    'Deux anomalies apparentes sont saines : un certificat publié la semaine dernière, une horloge en retard de quarante secondes. Règle la tolérance entre ces secondes et les sept minutes de Lina.',
    'Saines : t1, t2, t4. À refuser : t3 (numéro déjà vu), t5 (Audience), t6 (NotOnOrAfter), t7 (Signature), t8 (InResponseTo). Réglages : cinq contrôles, 2 minutes, « loge-2025 » et « loge-2027 », sans « test-integration ».' ],
  solutionSteps: ['Accepter t1, t2 et t4', 'Refuser t3 (usage unique), t5 (destinataire), t6 (validité), t7 (signature), t8 (demande citée)', 'Réglages : les cinq contrôles, tolérance 2 minutes, certificats « loge-2025 » et « loge-2027 », retirer « test-integration »', '« Rejouer la journée »', 'Si une vraie réponse reste dehors, relis la tolérance et les certificats publiés ; si une fausse passe, cherche le contrôle qui pose la bonne question', 'Constat : Placéo ne contrôlait plus rien, phrase du 26 février ; Aurora fait la demande écrite, phrase sur le client', 'Pourquoi : la signature prouve l\'auteur et l\'intégrité. Elle ne dit ni à qui, ni quand, ni pour quelle demande : il faut les cinq contrôles'] }),

mk(6, { title: 'Trois maisons, une clé', level: 'Avancé', mins: 30, route: 'docs/f1',
  brief: '<p>Mercredi 7 avril. Six applications, trois populations, trois lieux : le siège, le cloud, et chez un partenaire.</p><ul><li>Dans « Raccordements », donne à chaque application son <b>protocole</b>, avec la phrase qui l\'impose.</li><li>Dans « Les maisons », dis qui <b>répond</b> de l\'identité de chacun.</li><li>Règle la naissance et la fin des comptes de techniciens, la vérification des mots de passe et les comptes de secours.</li><li>Rejoue l\'année : la pelleteuse, la panne, le départ du vendredi.</li></ul>',
  objectives: [
    { t: 'Au siège : fichiers, Wi-Fi et commutateurs ont un protocole qui répond à leur besoin, phrase citée', c: L => arc(L, X.APP, 'app', ['fic', 'wif', 'com']) },
    { t: 'Dans le cloud : Placéo et Cursive aussi', c: L => arc(L, X.APP, 'app', ['pla', 'cur']) },
    { t: 'Les tourniquets : le compte partagé laisse un nom à chaque usage', c: L => arc(L, X.APP, 'app', ['por']) && !Object.keys(X.APP).some(k => !L.arc.app[k]) },
    { t: 'Salariés, techniciens, vacataires : la bonne maison répond de chacun, phrase citée', c: L => arc(L, X.PPL, 'ppl', ['sal', 'ond', 'med']) },
    { t: 'Un technicien entre dès sa première venue avec le strict nécessaire, et son départ se voit ici', c: L => X.is(L, { jit: 'min', out: 'sig' }) && X.whyOk(L, 'jit') },
    { t: 'Le club vend siège coupé, et quelqu\'un peut entrer si la fédération tombe', c: L => X.is(L, { hyb: 'phs', brk: 'two' }) && X.whyOk(L, 'hyb') && X.whyOk(L, 'brk') },
    { t: 'L\'année rejouée sur la version finale se passe bien', c: L => L.arc.ran === X.arcSig(L) && X.year(L).every(w => w.k === 'ok') },
  ],
  hints: [
    'Pour chaque application, cherche ce qu\'elle <b>sait</b> faire. Un protocole qu\'elle ne parle pas n\'est pas une option, même s\'il est meilleur.',
    'Pour chaque population, demande qui saura, le premier, que la personne est partie.',
    'Deux protocoles servent aux équipements du réseau. L\'un décide de l\'accès en une réponse. L\'autre sait autoriser chaque commande.',
    'Fichiers : Kerberos. Placéo : SAML. Cursive : OpenID Connect. Wi-Fi : RADIUS. Commutateurs : TACACS+. Tourniquets : coffre. Salariés : annuaire relié au cloud. Ondalis : maison du partenaire. Médecins : cloud. Empreintes synchronisées, urgence01 et 02 hors fédération, rôle « lecture », signal de départ.' ],
  solutionSteps: ['Raccordements : Kerberos, SAML, OpenID Connect, RADIUS, TACACS+, coffre ; chaque phrase vient de Quentin', 'Maisons : salariés dans l\'annuaire relié au cloud, techniciens chez Ondalis, médecins dans le cloud', 'Techniciens : compte créé à la connexion en « lecture », signal de départ ; phrase sur l\'intervention d\'une heure. La création juste à temps règle l\'arrivée, le signal règle le départ : il faut les deux', 'Mot de passe vérifié dans le cloud ; phrase de Karim sur la vente. Comptes de secours hors fédération ; phrase de Karim', '« Rejouer l\'année » : si un mois se passe mal, sa ligne nomme ce qui a manqué ; corrige ce raccordement, puis rejoue', 'Pourquoi : l\'identité doit être tenue par celui qui apprend le premier un départ. Pour un technicien, ce n\'est pas nous'] }),

mk(7, { title: 'La clé d\'Ondalis', level: 'Avancé', mins: 30, route: 'docs/g1',
  brief: '<p>Lundi 12 avril, 6 h 50. La maison d\'un partenaire signe des identités à sa place. La vente ouvre à <b>8 h</b>.</p><ul><li>Dans « La cellule », choisis tes gestes un par un. Chacun prend du temps, et les nouvelles tombent pendant ce temps.</li><li>Certains gestes se défont. D\'autres, non.</li><li>À la fin, <b>clos la cellule</b>. Dans le compte rendu, justifie tes trois premiers gestes, puis rédige ce qui attendra, avec la condition du retour.</li></ul><p>Tu peux recommencer la matinée. Dans la vraie vie, non.</p>',
  objectives: [
    { t: 'L\'alerte a été confirmée par le contact du contrat, jamais par celui du message, et la règle suivie est citée', c: L => shut(L) && did(L, 'call') && never(L, 'callm', 'imp') && X.whyOk(L, 'c7n') },
    { t: 'La confiance envers Ondalis est suspendue en dix minutes au plus, sans couper le club, phrase à l\'appui', c: L => shut(L) && at(L, 'cut') <= 10 && never(L, 'all') && X.whyOk(L, 'c7v') },
    { t: 'Les sessions déjà nées de cette confiance sont fermées en trente minutes au plus, et l\'on sait dire pourquoi', c: L => shut(L) && at(L, 'rev') <= 30 && X.whyOk(L, 'c7s') },
    { t: 'Le journal est copié avant 7 h 35, et le compte en trop est neutralisé sans effacer sa trace', c: L => shut(L) && at(L, 'log') <= 45 && did(L, 'dis') && never(L, 'del') },
    { t: 'À 8 h, Antoine sait que la vente marche, et l\'intervention d\'Ondalis a un accès temporaire', c: L => shut(L) && did(L, 'ant', 'tmp') },
    { t: 'Karim est prévenu, Nora reçoit des faits, et aucun geste sans rapport n\'a pris leur place', c: L => shut(L) && did(L, 'kar', 'nor') && never(L, 'pwd') },
    { t: 'Ce qui attend est écrit, avec la condition du retour et la phrase qui justifie d\'attendre', c: L => shut(L) && never(L, 'reb') && X.is(L, { c7a: 'reb', c7o: 'emp' }) && X.whyOk(L, 'c7') },
  ],
  hints: [
    'Une alerte peut être vraie et son numéro de téléphone faux. Où se trouve un numéro que l\'attaquant n\'a pas écrit ?',
    'Suspendre est réversible, et les salariés du club ne passent pas par Ondalis. Pense ensuite à ce qui survit à une confiance coupée.',
    'Le journal s\'écrase à 7 h 35. Une intervention est annoncée vers 7 h 38 : s\'il ne reste rien d\'utile à faire avant, laisse venir la nouvelle suivante.',
    'Appeler au numéro du contrat, suspendre, fermer les sessions, copier les journaux, désactiver tech.ondalis7, Karim, Nora, Antoine, attendre, accès temporaires, clore. Ce qui attend : le retour d\'Ondalis, contre une clé dont l\'empreinte est lue au numéro du contrat. Les phrases : la règle de l\'annexe 3, la vente qui ne dépend pas d\'Ondalis, les sessions que la suspension n\'éteint pas.' ],
  solutionSteps: ['Appeler Ondalis au numéro du contrat, puis suspendre la confiance ; l\'ordre inverse convient aussi, tant que la coupure tombe avant 7 h', 'Fermer les sessions nées de cette confiance, copier les journaux', 'Désactiver « tech.ondalis7 » et chercher d\'autres comptes', 'Prévenir Karim, puis Nora avec les faits (elle demandera quelles fiches ont été lues : il faut avoir cherché avant), puis répondre à Antoine', 'Laisser venir la nouvelle suivante, ouvrir les deux accès temporaires, clore', 'Compte rendu : une phrase pour la confirmation (annexe 3), pour la coupure limitée (Karim, la vente) et pour les sessions (Quentin). Le retour d\'Ondalis attendra cet après-midi. Pourquoi : rebâtir prend 45 minutes, et à la hâte on importe la clé de l\'attaquant'] }),

mk(8, { title: 'Lundi, le centre ouvre', level: 'Avancé', mins: 45, route: 'docs/h1',
  brief: '<p>Vendredi 16 avril, 15 h. Il reste un après-midi avant l\'ouverture.</p><ul><li><b>Le comptoir</b> : deux dossiers renforcés, 35 minutes.</li><li><b>Méthodes</b> : trois populations, 700 €, une phrase chacune.</li><li><b>Les portes</b> : la salle de soins est réglée sur les réglages d\'usine.</li><li><b>Sessions</b> : les tablettes des éducateurs.</li><li><b>Réponses reçues</b> et <b>Réglages de Cursive</b> : six connexions en OpenID Connect.</li><li><b>Autorisation</b> : ce que quelqu\'un va signer.</li></ul><p>Tout ne sera pas prêt lundi. Dis-le proprement.</p>',
  objectives: [
    { t: 'Oscar Delmotte et Gabin Thévenet : étapes, preuves et décisions justes', c: L => X.cases(8).every(k => X.pfOk(L, k)) },
    { t: 'Éducateurs, médecins et familles ont une méthode qui leur convient, une phrase chacune, pour 700 € au plus', c: L => X.pops(8).every(k => X.auOk(L, k)) && X.auCost(L) <= X.BUD[8].cap },
    { t: 'Salle de soins : les deux taux d\'erreur tiennent, vérifiés par un rejeu, phrase citée', c: L => door(L, 'soin') && L.bio.ran === B.sig(L) },
    { t: 'Tablettes : les réglages de session, rejoués, tiennent le mercredi et la tablette oubliée', c: L => polRan(L) && S.ok(L) },
    { t: 'Les six connexions à Cursive sont bien jugées, avec la ligne en cause', c: L => F.TR[8].every(m => X.fedV(L, m.id)) },
    { t: 'Les réglages de Cursive, rejoués, refusent toutes les fausses et acceptent toutes les vraies', c: L => fedRan(L) && F.ORDER.oidc.every(k => L.fed.chk[k]) && X.F.runOk(L.fed, F.TR[8]) },
    { t: 'L\'autorisation dit ce qui ouvre et ce qui attend, signée par la responsable, avec une date et une raison', c: L => X.is(L, { dec: 'part', sig: 'emilie', rvw: 'mai' }) && X.whyOk(L, 'dec') },
  ],
  hints: [
    'Cinq dossiers indépendants. Commence par celui que tu maîtrises, et garde l\'autorisation pour la fin : elle résume les autres.',
    'Comptoir : la règle d\'Amandine et la phrase de Nora sur les pièces. Portes : vingt-cinq inscrits en recherche libre, c\'est vingt-cinq occasions de se tromper.',
    'Cursive : lis « redirect_uri » jusqu\'au bout, et compare le nonce du jeton à celui de la demande. Tablettes : entre six et dix minutes d\'un côté, plus de cinq heures et demie de l\'autre.',
    'Oscar : ouvrir. Gabin : pièce expirée, attendre. Clé matérielle, clé liée au poste, clé synchronisée. Salle de soins : badge et paume, seuil 56. Tablettes : 10 minutes, 8 heures. Cursive : o1 et o5 saines ; o2 PKCE, o3 adresse, o4 destinataire, o6 demande citée ; tous les contrôles. Ouverture sans les familles, Émilie, 3 mai.' ],
  solutionSteps: ['Comptoir : Oscar, trois étapes tenues, ouvrir ; Gabin, validation non tenue (pièce expirée), attendre', 'Méthodes : éducateurs, clé matérielle ; médecins, clé liée au poste ; familles, clé synchronisée', 'Salle de soins : badge et paume, seuil 56, « Rejouer la semaine »', 'Sessions : 10 minutes d\'inactivité, 8 heures au plus, « Rejouer la journée »', 'Cursive : accepter o1 et o5 ; refuser o2 (PKCE), o3 (adresse), o4 (destinataire), o6 (nonce) ; tous les contrôles, 2 minutes ; « Rejouer la journée »', 'Autorisation : éducateurs et médecins lundi, familles ensuite, signée par Émilie Garnier, revue le 3 mai. Pourquoi : personne n\'a encore vérifié le lien entre un parent et un enfant'] }),
];
})(typeof window !== 'undefined' ? window : globalThis);

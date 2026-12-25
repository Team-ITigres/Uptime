/* Uptime · CISSP domaine 2 (Asset Security) — les 8 missions, sans terminal. Chaque objectif lit l'état de L : niveau, motif, phrase citée,
   durée effective, bloc encore lisible, flux arrêté. Un simple clic ne valide rien. solve() rejoue les gestes de l'interface par X.act. */
(function (G) {
'use strict';
const X = G.PINF;
const go = (L, op, a) => { const r = X.act(L, op, a); if (r !== true && typeof console !== 'undefined') console.warn('[cisactif] ' + op + ' : ' + r); return r; };
const cite = (L, slot, ref) => go(L, 'cite', { slot, ref });
const clsOk = (L, ids) => ids.every(i => !X.clsGaps(L, i).length);
const setCls = (L, id) => { const t = X.ITEMS[id]; go(L, 'cls.set', { id, k: 'lvl', v: t.lvl }); go(L, 'cls.set', { id, k: 'why', v: t.why[0] }); if (t.until) go(L, 'cls.set', { id, k: 'until', v: t.until }); cite(L, 'cls:' + id, t.cites[0]); };
const setPar = (L, id) => { go(L, 'par.set', { id, v: X.PARTIES[id].truth }); cite(L, 'par:' + id, X.PARTIES[id].cites[0]); };
const setRet = (L, id, act, n) => { const T = X.SETS[id]; if (T.fate) { go(L, 'ret.set', { id, k: 'fate', v: T.fate }); if (T.fate === 'garder') go(L, 'ret.set', { id, k: 'n', v: String(T.lo) }); } else { go(L, 'ret.set', { id, k: 'start', v: T.start }); go(L, 'ret.set', { id, k: 'act', v: String(act) }); go(L, 'ret.set', { id, k: 'n', v: String(n) }); go(L, 'ret.set', { id, k: 'end', v: T.ends[0] }); } cite(L, 'ret:' + id, T.cites[0]); };
const treat = (L, id, t, n = 1) => { for (let i = 0; i < n; i++) go(L, 'med.run', { id, t }); go(L, 'med.ver', { id }); go(L, 'med.try', { id, v: 'lab' }); go(L, 'med.dec', { id, v: 'ok', by: 'Quentin Lemaire', need: X.needMeth(X.MEDIA[id]) }); };
const flows = (L, ids, k) => ids.every(id => X.judge(L.prot, X.FLOWS[id]).k === k);
const protGood = L => { [['mail', 'etiq', 1], ['web', 'etiq', 2], ['usb', 'etiq', 2], ['prn', 'etiq', 1]].forEach(([k, c, a]) => { go(L, 'prot.set', { k: k + '.on', v: true }); go(L, 'prot.set', { k: k + '.c', v: c }); go(L, 'prot.set', { k: k + '.a', v: a }); }); [['seuil', 2], ['auto', true], ['api', true], ['proxy', true], ['shadow', true], ['drm', 3], ['off', true]].forEach(([k, v]) => go(L, 'prot.set', { k, v })); };
const PV = (L, id) => L.path[id] === X.PATHS[id].truth && X.PATHS[id].cites.includes(L.cite['path:' + id]);
const CC = (L, k) => L.concl[k] === X.CONCL[k].a && (!X.CONCL[k].cites || X.CONCL[k].cites.includes(L.cite['concl:' + k]));

G.LABS = [
// ======================================================================= 1 — classement argumenté
{ id: 'cisactif-1', n: 1, title: 'Huit documents, quatre étiquettes', level: 'Fondation', mins: 25, tag: 'Classement argumenté · 2.1', routers: {}, consoles: ['pa'], firstWindow: 'c:pa', mods: ['cls', 'as'], start: { pa: 'cls' },
  data: { now: 'Lundi 1er mars 2027', docs: ['politique', 'frequ', 'annuaire', 'maillot', 'sante', 'budget', 'rondes', 'badge', 'sponsor'], cls: ['frequ', 'annuaire', 'maillot', 'sante', 'budget', 'rondes', 'badge', 'sponsor'], as: ['srvfic', 'cleloic', 'affich', 'portemma'] },
  brief: `<p>Lundi 1er mars 2027. La politique de classification d'Aurora est signée depuis deux semaines. Karim te confie les huit premiers documents, pour montrer l'exemple.</p>
  <ul><li>Dans <b>Classification</b>, choisis pour chacun un <b>niveau</b> et un <b>motif</b>.</li><li>Appuie ton choix sur une <b>phrase</b> : clique sur « Citer une phrase », puis sur la ligne dans la pièce.</li><li>Une étiquette peut avoir une <b>date de fin</b>.</li><li>Classe ensuite les quatre <b>matériels</b>, d'après ce qu'ils contiennent.</li></ul>
  <div class="tip">Le bouton « Rejouer le mois » montre ce qui arrive avec tes étiquettes. Sers-t'en autant que tu veux.</div>`,
  objectives: [
    { t: 'Le document public est reconnu, malgré son tampon, avec la phrase qui le prouve', c: L => clsOk(L, ['frequ']) },
    { t: 'Les deux documents internes ont le bon niveau, le bon motif et leur preuve', c: L => clsOk(L, ['annuaire', 'badge']) },
    { t: 'Le budget et le contrat du partenaire sont confidentiels, chacun pour sa vraie raison', c: L => clsOk(L, ['budget', 'sponsor']) },
    { t: 'Les deux documents qui mettent des personnes en danger sont restreints, preuve citée', c: L => clsOk(L, ['sante', 'rondes']) },
    { t: 'Le visuel du maillot est protégé jusqu\'au bon jour, et pas au-delà', c: L => clsOk(L, ['maillot']) },
    { t: 'Chaque matériel porte le niveau de l\'information la plus sensible qu\'il contient', c: L => Object.keys(L.as).every(a => L.as[a] === X.assetLvl(a)) },
    { t: 'Le mois rejoué se passe sans fuite et sans blocage inutile', c: L => X.clean(L, 'cls') },
  ],
  hints: [
    'Ouvre d\'abord la politique de classification. Sa première phrase donne la seule question à poser : quel tort, si l\'information sort ?',
    'Méfie-toi des apparences. Un tampon rouge ne dit rien du tort causé, un courriel de la direction non plus. Cherche dans chaque pièce la phrase qui parle d\'une conséquence.',
    'Deux documents sont déjà connus de tout le personnel. Deux autres touchent à la sécurité de personnes. L\'un des documents confidentiels cessera de l\'être un jour précis, écrit dans la pièce.',
    'Public : fréquentation. Interne : annuaire, procédure de badge. Confidentiel : maillot (jusqu\'au 12 mars 2027), budget, contrat Brasserie du Lac. Restreint : fiches sanitaires, plan des rondes. Matériels : serveur et clé de Loïc en Restreint, écran du hall en Public, portable d\'Emma en Confidentiel.',
  ],
  solutionSteps: [
    '<b>Classification</b>, fréquentation : niveau Public, motif « Sa publication a été décidée », phrase d\'Emma sur le rapport annuel.',
    'Annuaire et procédure de badge : niveau Interne, motif « Utile à tout le personnel ». Phrases : « Affiché sur l\'intranet… » et « Remise à chaque nouvel arrivant… ».',
    'Budget : Confidentiel, « Sa fuite coûterait de l\'argent », phrase sur la négociation. Contrat Brasserie du Lac : Confidentiel, « Un engagement écrit », article 9.',
    'Maillot : Confidentiel, « Un engagement écrit », phrase sur la pénalité, fin le 12 mars 2027.',
    'Fiches sanitaires : Restreint, « atteindrait gravement des personnes », phrase sur les allergies. Rondes : Restreint, « aiderait quelqu\'un à s\'introduire », phrase sur les angles morts.',
    '<b>Matériels</b> : SRV-FICHIERS01 et la clé de Loïc en Restreint, l\'écran du hall en Public, le portable d\'Emma en Confidentiel. Puis « Rejouer le mois ».' ],
  solve: L => { Object.keys(L.cls).forEach(id => setCls(L, id)); Object.keys(L.as).forEach(id => go(L, 'as.set', { id, v: X.assetLvl(id) })); go(L, 'play', { m: 'cls' }); } },

// ======================================================================= 2 — politique à faire tenir
{ id: 'cisactif-2', n: 2, title: 'Une règle que l\'on peut suivre', level: 'Fondation', mins: 25, tag: 'Construire une politique · 2.2', routers: {}, consoles: ['pa'], firstWindow: 'c:pa', mods: ['mat'], start: { pa: 'mat' },
  data: { now: 'Lundi 8 mars 2027', docs: ['politique', 'plaintes2'], mat: true },
  brief: `<p>Les étiquettes existent. Que change une étiquette dans la journée de quelqu'un ? Aujourd'hui, une matrice recopiée d'un modèle : elle gêne la communication et laisse sortir les fiches des enfants.</p>
  <ul><li>Dans <b>Manipulation</b>, règle les <b>24 cases</b> : quatre niveaux, six gestes.</li><li><b>Rejoue</b> ensuite les dix-sept situations de la semaine.</li><li>Corrige jusqu'à ce que rien ne fuie <b>et</b> que chacun puisse travailler.</li></ul>
  <div class="tip">Plusieurs matrices sont bonnes. Tout mettre au plus strict n'en est pas une.</div>`,
  objectives: [
    { t: 'Rien ne fuit : les situations à risque sont arrêtées par la règle', c: L => X.playMat(L).every(r => r.k !== 'leak') },
    { t: 'Personne n\'est bloqué sans raison dans son travail normal', c: L => X.playMat(L).every(r => r.k !== 'over') },
    { t: 'Les documents confidentiels sont reconnaissables par un humain et par un outil', c: L => L.mat[2].marq === 2 && L.mat[3].marq >= 2 },
    { t: 'Un support qui portait du Restreint sort toujours avec un certificat', c: L => L.mat[3].detr === 3 },
    { t: 'Quand le niveau monte, aucune règle ne faiblit', c: L => X.matMono(L) },
    { t: 'La semaine a été rejouée avec la matrice finale, sans incident', c: L => X.clean(L, 'mat') },
  ],
  hints: [
    'Rejoue la semaine tout de suite, avant de rien changer. Chaque ligne rouge ou orange te dit quelle case est en cause, et dans quel sens.',
    'Orange : la règle est trop forte pour ce niveau, descends d\'un cran. Rouge : elle est trop faible, monte. Commence par la ligne Public, puis remonte niveau par niveau. Une information publique n\'a rien de secret, mais on peut encore la falsifier.',
    'Compare chaque case avec celle du niveau juste en dessous : elle doit être égale ou plus stricte. Pense au marquage : un outil ne lit pas un pied de page.',
    'Une matrice qui marche, dans l\'ordre marquer, ranger, envoyer, imprimer, transporter, détruire. Public : 1er choix partout, sauf Ranger (2e choix : l\'original ne doit pas pouvoir être modifié). Interne : 2e choix partout. Confidentiel : 3e choix partout. Restreint : 4e choix partout.',
  ],
  solutionSteps: [
    '<b>Manipulation</b>, ligne Public : premier choix (rien à marquer, envoi et impression libres), sauf pour Ranger : « Espaces d\'Aurora », pour que personne ne retouche l\'original.',
    'Ligne Interne : deuxième choix partout. Mention en pied de page, espaces d\'Aurora, messagerie d\'Aurora, impression au badge, support fourni, suppression simple.',
    'Ligne Confidentiel : troisième choix partout. Étiquette lisible par les outils, espace chiffré du service, lien nominatif, armoire fermée, support chiffré, effacement tracé.',
    'Ligne Restreint : quatrième choix partout, jusqu\'à la purge ou la destruction avec certificat.',
    '« Rejouer la semaine » : dix-sept lignes vertes.' ],
  solve: L => { [0, 1, 2, 3].forEach(l => X.ACTS.forEach(([a]) => go(L, 'mat.set', { l, a, v: l || (a === 'stoc' ? 1 : 0) }))); go(L, 'play', { m: 'mat' }); } },

// ======================================================================= 3 — dossier à instruire
{ id: 'cisactif-3', n: 3, title: '« Propriétaire : l\'informatique »', level: 'Intermédiaire', mins: 30, tag: 'Dossier à instruire · 2.3, 2.4', routers: {}, consoles: ['pa'], firstWindow: 'c:pa', mods: ['inv', 'found', 'par'], start: { pa: 'inv' },
  data: { now: 'Lundi 22 mars 2027', docs: ['mailkarim', 'orga', 'exploit', 'campagne', 'ligue', 'releve'], inv: ['abo', 'rh', 'srvb', 'dom', 'san', 'code'], found: ['nas', 'saas', 'alias', 'souris'], par: ['aur', 'cour', 'abon', 'lig'] },
  brief: `<p>L'inventaire de Quentin répond bien à « où est-ce ? ». Il répond très mal à « qui en répond ? » : son nom figure partout.</p>
  <ul><li><b>Actifs et propriétaires</b> : pour six actifs, indique la nature, le propriétaire (<i>owner</i>) et le dépositaire (<i>custodian</i>). Cite la phrase qui désigne le propriétaire.</li><li><b>Découvertes</b> : quatre trouvailles d'Hugo attendent une décision.</li><li><b>Rôles</b> : deux partenaires reçoivent des données. Sont-ils sous-traitants, ou décident-ils ?</li></ul>
  <div class="tip">Les pièces se contredisent. Une seule engage la direction.</div>`,
  objectives: [
    { t: 'La nature des six actifs est juste, y compris pour ce qui ne se touche pas', c: L => Object.keys(L.inv).every(i => L.inv[i].kind === X.INV[i].kind) },
    { t: 'Chaque actif a son propriétaire métier, preuve à l\'appui', c: L => Object.keys(L.inv).every(i => !X.invGaps(L, i).some(g => g === 'own' || g === 'cite')) },
    { t: 'Chaque dépositaire est celui qui tient réellement la sauvegarde et les droits', c: L => Object.keys(L.inv).every(i => L.inv[i].cus === X.INV[i].cus) },
    { t: 'Le boîtier de l\'atelier et le service en ligne du commerce entrent à l\'inventaire', c: L => L.found.nas === 'add' && L.found.saas === 'add' },
    { t: 'Aucun doublon ni fiche inutile n\'est créé', c: L => L.found.alias === 'link' && L.found.souris === 'skip' },
    { t: 'Courrieline et la Ligue ont chacune leur vrai rôle, phrase du contrat citée', c: L => X.parOk(L, 'cour') && X.parOk(L, 'lig') },
    { t: 'Aurora et l\'abonné aussi', c: L => X.parOk(L, 'aur') && X.parOk(L, 'abon') },
    { t: 'La semaine rejouée : chaque demande arrive chez la bonne personne', c: L => X.clean(L, 'inv') },
  ],
  hints: [
    'Lis le courriel de Karim, puis la lettre de mission signée par Gérard Blanc. Le tableau de Quentin sert à autre chose.',
    'Le propriétaire décide et répond des dégâts. Le dépositaire sauvegarde et applique. Pour le serveur de la boutique, le dépositaire n\'est pas un salarié d\'Aurora.',
    'Pour les rôles, pose une seule question : qui fixe le but ? Courrieline suit des instructions écrites. La Ligue, elle, ne reçoit d\'ordre de personne.',
    'Propriétaires : Antoine, Amandine, Sonia, Gérard Blanc, Loïc, Karim. Dépositaires : Sofiane, Quentin, Ondalis, Sofiane, Quentin, Sofiane. Seul SRV-BOUT01 est tangible. Découvertes : inscrire, inscrire, rattacher, écarter. Rôles : Aurora controller, Courrieline processor, l\'abonné data subject, la Ligue controller. Pour chaque preuve, prends la phrase qui nomme la personne ou le but.',
  ],
  solutionSteps: [
    '<b>Actifs et propriétaires</b> : base des abonnés, Antoine Renaud et Sofiane Benali ; dossiers du personnel, Amandine Brun et Quentin Lemaire ; SRV-BOUT01, tangible, Sonia Pereira et Ondalis.',
    'Marque et nom de domaine, Gérard Blanc et Sofiane ; fiches sanitaires, Loïc Marchand et Quentin ; code source, Karim Haddad et Sofiane. Tous intangibles. Cite pour chacun la ligne de la lettre de mission.',
    '<b>Découvertes</b> : inscrire le boîtier et Formulix, rattacher l\'ordinateur du hall, écarter les souris.',
    '<b>Rôles</b> : Aurora <i>controller</i> (« Aurora fixe le contenu… »), Courrieline <i>processor</i> et l\'abonné <i>data subject</i> (« Courrieline envoie… »), la Ligue <i>controller</i> (« La Ligue tient son propre fichier… »).',
    'Dans Actifs, « Rejouer la semaine ».' ],
  solve: L => { Object.keys(L.inv).forEach(id => { const t = X.INV[id]; go(L, 'inv.set', { id, k: 'kind', v: t.kind }); go(L, 'inv.set', { id, k: 'own', v: t.own }); go(L, 'inv.set', { id, k: 'cus', v: t.cus }); cite(L, 'inv:' + id, t.cites[0]); }); Object.keys(L.found).forEach(id => go(L, 'found.set', { id, v: X.FOUND[id].truth })); Object.keys(L.par).forEach(id => setPar(L, id)); go(L, 'play', { m: 'inv' }); } },

// ======================================================================= 4 — construction : calendrier de conservation
{ id: 'cisactif-4', n: 4, title: 'Le calendrier qui tient dix ans', level: 'Intermédiaire', mins: 30, tag: 'Construire une règle · 2.4', routers: {}, consoles: ['pa'], firstWindow: 'c:pa', mods: ['ret', 'hold'], start: { pa: 'ret' },
  data: { now: 'Mardi 6 avril 2027', docs: ['textes', 'metier', 'alertes', 'sauvegarde'], ret: ['fact', 'paie', 'cand', 'video', 'logs', 'sante', 'contrat'], holds: ['vannier', 'cam7', 'transv', 'f2014', 'l2024'], bk: true },
  brief: `<p>Aurora garde tout, depuis toujours. Nora veut un calendrier de conservation que l'on puisse défendre devant un juge, un contrôleur et un ancien candidat.</p>
  <ul><li>Pour sept jeux de données, fixe le <b>point de départ</b>, la durée en <b>accès courant</b>, la durée <b>totale</b> et le <b>sort final</b>. Cite la phrase qui fonde la durée.</li><li><b>Gèle</b> ce qu'un litige oblige à garder, et rien d'autre.</li><li>Décide ce que deviennent les <b>sauvegardes</b>.</li><li><b>Rejoue les années</b> : contrôles, fuites, réclamations.</li></ul>
  <div class="tip">Le droit cité est français, à titre d'exemple. Ailleurs, les durées changent. La méthode reste.</div>`,
  objectives: [
    { t: 'Factures et bulletins de paie : durée légale atteinte, comptée du bon jour', c: L => ['fact', 'paie'].every(i => !X.retGaps(L, i).length) },
    { t: 'Candidatures : le compteur ne repart plus à chaque ouverture du fichier', c: L => !X.retGaps(L, 'cand').length },
    { t: 'Caméras et journaux de connexion : assez long pour enquêter, assez court pour se défendre', c: L => ['video', 'logs'].every(i => !X.retGaps(L, i).length) },
    { t: 'Fiches sanitaires : gardées pour l\'assureur, puis supprimées', c: L => !X.retGaps(L, 'sante').length },
    { t: 'Contrats : cinq ans après leur fin, et non après la signature', c: L => !X.retGaps(L, 'contrat').length },
    { t: 'Les trois dossiers en litige sont gelés, et eux seuls', c: L => Object.keys(L.holds).every(h => L.holds[h] === X.HOLDS[h].truth) },
    { t: 'Une restauration ne fait pas revenir ce qui a été supprimé', c: L => L.bk === 'rejeu' },
    { t: 'Les années rejouées se passent sans incident', c: L => X.clean(L, 'ret') },
  ],
  hints: [
    'Un délai sans point de départ ne veut rien dire. Lis la note de Nora : chaque texte donne une durée <b>et</b> le jour où elle commence.',
    'Écarte les départs qui bougent tout seuls, comme « dernière ouverture du fichier ». Pour l\'accès courant, écoute les services : pendant combien de temps s\'en servent-ils vraiment ?',
    'Trois des cinq dossiers signalés sont dans une procédure. Les deux autres arrangent quelqu\'un. Pour les sauvegardes, relis la politique de Sofiane : elles sont verrouillées.',
    'Factures : clôture, 1 à 3 ans, 10 ans. Paie : remise du bulletin, 1 an, 5 ans. Vivier de candidats : dernier contact, 6 mois, 2 ans. Caméras : enregistrement, 15 jours, 1 mois. Journaux : écriture, 6 mois, 1 an. Fiches : fin du stage, 1 mois, 3 mois (phrase de Loïc). Contrats : fin du contrat, 1 an, 5 ans. Sort final : supprimer. Gels : Vannier, caméra 7, Autocars Delta. Sauvegardes : expirer et rejouer.',
  ],
  solutionSteps: [
    '<b>Conservation</b> : factures, clôture de l\'exercice, accès 3 ans, total 10 ans, supprimer. Bulletins : remise du bulletin, 1 an, 5 ans, supprimer. Cite les deux phrases de Nora.',
    'Candidatures : dernier contact, 6 mois, 2 ans. Caméras : enregistrement, 15 jours, 1 mois. Journaux : écriture de la ligne, 6 mois, 1 an.',
    'Fiches sanitaires : fin du stage, 1 mois, 3 mois, phrase de Loïc dans « Ce que disent les services ». Contrats : fin du contrat, 1 an, 5 ans.',
    '<b>Gels et sauvegardes</b> : active le gel pour Vannier, la caméra 7 et Autocars Delta. Sauvegardes : « Laisser expirer en 90 jours et rejouer les suppressions ».',
    '« Rejouer les années ».' ],
  solve: L => { [['fact', 36, 120], ['paie', 12, 60], ['cand', 6, 24], ['video', .5, 1], ['logs', 6, 12], ['sante', 1, 3], ['contrat', 12, 60]].forEach(([id, a, n]) => setRet(L, id, a, n)); Object.keys(L.holds).forEach(id => go(L, 'hold.set', { id, v: X.HOLDS[id].truth })); go(L, 'bk.set', { v: 'rejeu' }); go(L, 'play', { m: 'ret' }); } },

// ======================================================================= 5 — enquête, puis atelier
{ id: 'cisactif-5', n: 5, title: 'Le disque revenu', level: 'Intermédiaire', mins: 40, tag: 'Enquête et atelier · 2.4', routers: {}, consoles: ['pa', 'at'], firstWindow: 'c:pa', mods: ['path', 'concl', 'map'], start: { pa: 'path' },
  data: { now: 'Lundi 26 avril 2027', docs: ['annonce', 'recycleur', 'copieur', 'registre', 'regle88'], path: ['eco', 'cle', 'port', 'copi', 'band'], chrono: ['e3', 'e1', 'e5', 'e2', 'e4'], concl: true, med: ['imprex', 'accueil', 'don', 'mort', 'revente', 'bandes'], map: 'abonnes' },
  brief: `<p>Un inconnu a acheté un disque d'occasion. Il y a trouvé 1 140 fichiers d'Aurora. Tout le monde accuse déjà le recycleur.</p>
  <ul><li><b>Pistes</b> : cinq supports ont pu quitter la maison. Écarte ou retiens chacun, <b>phrase à l'appui</b>.</li><li><b>Chronologie et conclusion</b> : remets les faits dans l'ordre, puis nomme la cause, le premier geste et la correction durable.</li><li>Fenêtre <b>Atelier des supports</b> : six supports attendent. Traite-les selon la règle d'Aurora, vérifie, tente une récupération, note la <b>méthode exigée</b>, puis fais valider.</li></ul>
  <div class="tip">À l'atelier, une erreur se voit : le banc essaie de relire ce que tu crois avoir effacé. Tu peux reprendre un support identique.</div>`,
  objectives: [
    { t: 'La bonne piste est retenue, avec un fait qui la relie au disque', c: L => PV(L, 'copi') },
    { t: 'Les quatre autres sont écartées, chacune par une preuve et non par une impression', c: L => ['eco', 'cle', 'port', 'band'].every(i => PV(L, i)) },
    { t: 'La chronologie est juste', c: L => L.chrono.join() === X.CHRONO.map(x => x[0]).join() },
    { t: 'Cause première, premier geste et correction durable se tiennent', c: L => ['cause', 'first', 'durab'].every(k => CC(L, k)) },
    { t: 'Les supports qui sortent d\'Aurora ne laissent rien à relire, même en laboratoire', c: L => ['imprex', 'don', 'revente'].every(i => X.medOk(L, i)) },
    { t: 'Les supports sans avenir sont détruits, et validés par une deuxième personne', c: L => ['mort', 'bandes'].every(i => X.medOk(L, i)) },
    { t: 'Le SSD de l\'accueil reste au siège, effacé et validé', c: L => X.medOk(L, 'accueil') },
    { t: 'Aucun support réutilisable n\'a été détruit pour rien', c: L => Object.keys(L.med).every(i => !X.medWaste(L, i)) },
  ],
  hints: [
    'Commence par le message de l\'acheteur. Il décrit un objet : taille, marque, noms des fichiers, dernière date. Compare avec chaque support sorti.',
    'Une date suffit à innocenter le recycleur. Pour la conclusion, distingue la faute d\'un autre et le trou dans <b>votre</b> façon de faire : qu\'est-ce qui, au registre, n\'existait même pas ?',
    'À l\'atelier, lis la règle d\'Aurora : réemploi, niveau, sortie. Puis la fiche du support. Un effacement cryptographique ne vaut que si rien n\'a jamais été écrit en clair. Et relis toujours l\'état rendu par l\'outil.',
    'Retenir : le copieur. Ordre : Écobloc, dernière numérisation, reprise par Imprex, clôture du registre, message. Cause : jamais inscrit (« aucune ligne »). D\'abord : récupérer, sceller, prévenir Nora (« je peux vous le rendre »). Durable : inscrire et prévoir au contrat (« Option non souscrite »). Atelier : disque du copieur, disque en panne et bandes à la fusion ; SSD de l\'accueil réécrit une passe ; SSD du commerce par effacement cryptographique ; SSD de Claire par sanitize, <b>deux fois</b>. Méthode exigée : détruire pour le copieur, le disque en panne et les bandes ; purger pour les deux SSD qui sortent ; effacer pour l\'accueil. Valideur : Quentin.',
  ],
  solutionSteps: [
    '<b>Pistes</b> : Écobloc écarté par « Le plus récent est daté du 19 février » ; clé par « disque mécanique de 320 Go » ; portable par sa ligne au registre ; bandes par la leur. Copieur retenu par « disque interne de 320 Go ».',
    '<b>Conclusion</b> : ordre des faits du 28 janvier au 23 avril. Cause : jamais inscrit comme support, preuve « Copieurs et imprimantes : aucune ligne ». Premier geste : récupérer, sceller, prévenir Nora, preuve « je peux vous le rendre ». Correction : clause au contrat, preuve « Option non souscrite ».',
    '<b>Atelier</b> : disque du copieur, disque en panne, bandes : « Fusion ou incinération ».',
    'SSD de l\'accueil : « Réécriture complète, une passe ». SSD du commerce : « Effacement cryptographique ». SSD de Claire : « Commande sanitize », vérifie, constate l\'interruption, relance.',
    'Pour chacun : « Vérifier le résultat », « Tenter la récupération », méthode exigée par la règle (détruire, purger ou effacer), valideur Quentin Lemaire, « Valider ».' ],
  solve: L => { Object.keys(X.PATHS).forEach(id => { go(L, 'path.set', { id, v: X.PATHS[id].truth }); cite(L, 'path:' + id, X.PATHS[id].cites[0]); }); X.CHRONO.forEach(([id], i) => { while (L.chrono.indexOf(id) > i) go(L, 'chrono.up', { id }); }); Object.keys(X.CONCL).forEach(k => { go(L, 'concl.set', { k, v: X.CONCL[k].a }); if (X.CONCL[k].cites) cite(L, 'concl:' + k, X.CONCL[k].cites[0]); }); treat(L, 'imprex', 'inc'); treat(L, 'mort', 'inc'); treat(L, 'bandes', 'inc'); treat(L, 'accueil', 'ow1'); treat(L, 'don', 'ce'); treat(L, 'revente', 'san', 2); } },

// ======================================================================= 6 — décision sous contrainte
{ id: 'cisactif-6', n: 6, title: '45 000 euros, et un mur d\'écrans', level: 'Intermédiaire', mins: 25, tag: 'Décision sous contrainte · 2.5', routers: {}, consoles: ['pa'], firstWindow: 'c:pa', mods: ['eos'], start: { pa: 'eos' },
  data: { now: 'Lundi 10 mai 2027', docs: ['parc6', 'compta6', 'blanc6', 'enveloppe6'], eos: ['bill', 'vpn', 'caisse', 'compta', 'mur', 'badge', 'tab', 'vieux'] },
  brief: `<p>Huit équipements arrivent au bout, ou l'ont dépassé. L'argent ne suffit pas pour tous. Le président, lui, veut un nouveau mur d'écrans.</p>
  <ul><li>Pour chacun, choisis une <b>décision</b> dans <b>Fins de support</b>.</li><li>Reste sous <b>45 000 €</b> et <b>40 jours</b>.</li><li>Ce qui reste en service hors support doit être isolé, et le risque <b>accepté par le bon signataire</b>.</li><li>Rejoue les mois de juin à novembre.</li></ul>
  <div class="tip">Plusieurs plans passent. Aucun ne contient tout.</div>`,
  objectives: [
    { t: 'Le plan tient dans 45 000 € et 40 jours, et il décide vraiment', c: L => { const t = X.eosTot(L); return t.eur <= X.EOSLIM.eur && t.j <= X.EOSLIM.j && t.eur > 0 && Object.keys(L.eos).filter(i => X.eosSt(L, i) === 'exp').length <= 1; } },
    { t: 'Rien d\'exposé sur Internet ne reste sans correctifs', c: L => X.eosSt(L, 'bill') === 'ok' && X.eosSt(L, 'vpn') === 'ok' },
    { t: 'Les exercices comptables restent lisibles dix ans', c: L => ['ok', 'acc'].includes(X.eosSt(L, 'compta')) },
    { t: 'Le mur d\'écrans attend : plus vendu ne veut pas dire plus supporté, et le reste du plan est tenu', c: L => X.eosSt(L, 'mur') === 'ok' && Object.keys(L.eos).every(i => ['ok', 'acc'].includes(X.eosSt(L, i))) },
    { t: 'Le serveur dont personne ne se sert est retiré', c: L => L.eos.vieux.v === 'ret' },
    { t: 'Chaque risque laissé ouvert est accepté par le propriétaire métier concerné', c: L => { const a = Object.keys(L.eos).filter(i => X.eosSt(L, i) === 'acc'); return a.length > 0 && a.every(i => L.eos[i].by === X.EOS[i].own); } },
    { t: 'Les six mois rejoués se passent sans arrêt ni dépense de confort', c: L => X.clean(L, 'eos') },
  ],
  hints: [
    'Lis d\'abord la légende du tableau des fournisseurs : EOL et EOS n\'annoncent pas la même chose. L\'un des huit équipements n\'est pas un problème.',
    'Commence par ce qui répond sur Internet. Continue par ce qui empêche de travailler. Regarde ensuite ce que l\'isolement permet de reporter.',
    'Avant de retirer la vieille comptabilité, demande-toi comment lire ses données dans huit ans. Et souviens-toi de la note de Karim : ce n\'est pas l\'informatique qui signe.',
    'Un plan possible, 41 100 € et 36 jours : migrer SRV-BILL02, remplacer le boîtier de la boutique, passer à Comptoir 8, exporter Factura 9 puis retirer, garder le mur, isoler les badges (accepté par Mehdi Bouzid), remplacer les tablettes, retirer srv-atelier-old.',
  ],
  solutionSteps: [
    'SRV-BILL02 : migrer (14 000 €). Boîtier d\'accès distant : remplacer (2 800 €). Caisse : passer à Comptoir 8 (9 000 €).',
    'Factura 9 : exporter, vérifier la lecture, puis retirer (4 500 €).',
    'Mur d\'écrans : garder. Il est supporté jusqu\'en 2031.',
    'Contrôleur de badges : isoler et surveiller (3 000 €), risque accepté par Mehdi Bouzid.',
    'Tablettes : remplacer (7 500 €). srv-atelier-old : retirer (300 €). Puis « Rejouer juin à novembre ».' ],
  solve: L => { [['bill', 'rempl'], ['vpn', 'rempl'], ['caisse', 'rempl'], ['compta', 'exp'], ['mur', 'rien'], ['badge', 'isol'], ['tab', 'rempl'], ['vieux', 'ret']].forEach(([id, v]) => go(L, 'eos.set', { id, v })); go(L, 'eos.by', { id: 'badge', v: 'Mehdi Bouzid' }); go(L, 'play', { m: 'eos' }); } },

// ======================================================================= 7 — audit
{ id: 'cisactif-7', n: 7, title: 'Des contrôles sur le papier', level: 'Avancé', mins: 40, tag: 'Audit, puis correction · 2.6', routers: {}, consoles: ['pa', 'pr'], firstWindow: 'c:pa', mods: ['aud', 'tail'], start: { pa: 'aud' },
  data: { now: 'Lundi 31 mai 2027', docs: ['politique7', 'releve7', 'dires7', 'tailor7'], aud: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'], tail: ['t1', 't2', 't3', 't4', 't5', 't6', 't7'], flows: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'f13', 'f14', 'f15', 'f16'] },
  brief: `<p>En janvier, Ondalis a déclaré six contrôles en place. Pourtant, un fichier de partenaires circule chez un concurrent. Karim te demande un audit, puis la réparation.</p>
  <ul><li><b>Constats</b> : pour chaque contrôle déclaré, rends un verdict, une gravité et la <b>preuve</b>.</li><li><b>Adaptation du socle</b> : sept décisions ont allégé la liste des contrôles. Lesquelles se défendent ?</li><li>Fenêtre <b>Protection des données</b> : règle DLP, CASB et DRM, puis rejoue seize situations.</li><li>Nomme le risque qui restera.</li></ul>`,
  objectives: [
    { t: 'Les contrôles réellement en place sont reconnus, preuve citée', c: L => ['c4', 'c6'].every(i => audOk(L, i)) },
    { t: 'Les écarts sont établis, avec leur gravité et le relevé qui les prouve', c: L => ['c1', 'c2', 'c5'].every(i => audOk(L, i)) },
    { t: 'Le contrôle sans aucune preuve est « non démontré », et non « conforme » par politesse', c: L => audOk(L, 'c3') },
    { t: 'Les sept adaptations sont jugées pour ce qu\'elles sont', c: L => Object.keys(L.tail).every(i => L.tail[i] === X.TAILOR[i].truth) },
    { t: 'Les erreurs et les fuites volontaires sont arrêtées, sur chaque canal', c: L => flows(L, ['f2', 'f3', 'f5', 'f7'], 'ok') },
    { t: 'Le cloud, les appareils inconnus et les fichiers déjà partis sont couverts', c: L => flows(L, ['f9', 'f10', 'f11', 'f12', 'f15'], 'ok') },
    { t: 'Le travail légitime passe toujours', c: L => flows(L, ['f1', 'f4', 'f6', 'f8', 'f13', 'f14'], 'ok') },
    { t: 'La journée est rejouée avec les réglages finaux, et le risque restant est nommé', c: L => X.clean(L, 'prot') && L.prot.resid === 'photo' },
  ],
  hints: [
    'Un contrôle déclaré n\'est pas un contrôle constaté. Pour chaque ligne, cherche un relevé chiffré ou daté. S\'il n\'y en a pas, dis-le : c\'est un verdict à part entière.',
    'Pour les adaptations, trois cas se défendent : le contrôle n\'a pas d\'objet, sa valeur est ajustée, ou un autre moyen produit le même effet. « Trop cher » et « pénible » n\'en font pas partie.',
    'Dans la DLP, un avertissement arrête les distraits, un blocage arrête les décidés. Choisis par canal. Un mot-clé se contourne et se trompe. Pour ce qui vit dans le cloud, regarde le CASB ; pour ce qui est déjà parti, le DRM.',
    'C1 non conforme majeure, C2 non conforme, C3 non démontré, C4 conforme, C5 non conforme majeure, C6 conforme. Adaptations : t1 et t6 scoping, t3 ajustement, t4 compensation, t2, t5 et t7 refusées. Protection : critère étiquette partout, seuil Confidentiel, étiquetage automatique ; messagerie et impression en avertissement, web et clés en blocage ; CASB, tout activer ; DRM à partir de Restreint, hors ligne permis. Risque restant : la photo.',
  ],
  solutionSteps: [
    '<b>Constats</b> : C1 non conforme, majeure (« Sur 60 documents… »). C2 non conforme (« toute autre clé est acceptée »). C3 non démontré (« Aucun compte rendu… »). C4 et C6 conformes, gravité aucune. C5 non conforme, majeure (« La file en compte 640 »).',
    '<b>Adaptation du socle</b> : sans-fil et affichage, scoping ; session, ajustement ; caisse, compensation ; journal des fiches, multifacteur et destruction, refusés.',
    '<b>Protection</b>, DLP : critère « étiquette » sur les quatre canaux ; messagerie et impression « Avertir », web et clés « Bloquer » ; à partir de Confidentiel ; étiquetage automatique.',
    'CASB : analyse par API, relais des sessions, services inconnus bloqués. DRM : à partir de Restreint, ouverture hors ligne permise.',
    'Risque restant : une photo de l\'écran. « Rejouer la journée ».' ],
  solve: L => { Object.keys(L.aud).forEach(id => { const t = X.CLAIMS[id]; go(L, 'aud.set', { id, k: 'v', v: t.truth }); go(L, 'aud.set', { id, k: 'g', v: String(t.grav[0]) }); cite(L, 'aud:' + id, t.cites[0]); }); Object.keys(L.tail).forEach(id => go(L, 'tail.set', { id, v: X.TAILOR[id].truth })); protGood(L); go(L, 'prot.set', { k: 'resid', v: 'photo' }); go(L, 'play', { m: 'prot' }); } },

// ======================================================================= 8 — tout ensemble
{ id: 'cisactif-8', n: 8, title: 'Les stages changent de mains', level: 'Avancé', mins: 45, tag: 'Mission finale · 2.1 à 2.6', routers: {}, consoles: ['pa', 'at', 'pr'], firstWindow: 'c:pa', mods: ['cls', 'par', 'ret', 'map'], start: { pa: 'home' },
  data: { now: 'Lundi 21 juin 2027', docs: ['cession', 'nora8', 'loic8', 'sante8', 'tarif8', 'presse8', 'affiche8', 'politique', 'regle88'], cls: ['sante8', 'tarif8', 'presse8', 'affiche8'], par: ['cap8', 'aur8', 'heb8'], ret: ['ete8', 'paq8', 'fac8', 'pho8'], map: 'stages', med: ['tab8', 'nuage8', 'cle8', 'test8'], flows: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'] },
  brief: `<p>Dans neuf jours, le 30 juin à minuit, Aurora cède ses stages à l'association <b>Cap Vallée</b>. Transmettre trop, c'est une fuite. Transmettre trop peu, c'est un enfant allergique dont personne ne sait rien.</p>
  <ul><li><b>Classification</b> : quatre documents de la cession.</li><li><b>Rôles</b> : qui décide, qui exécute, après le 30 juin ?</li><li><b>Conservation</b> : transférer, garder ou détruire, article à l'appui.</li><li><b>Carte des copies</b> : donne un sort à chacune des six copies.</li><li><b>Atelier</b> : quatre supports. <b>Protection</b> : six situations.</li></ul>
  <div class="tip">Ce que tu ne peux pas garantir s'écrit. Nora le demande.</div>`,
  objectives: [
    { t: 'Les quatre documents de la cession sont classés, motivés, et le communiqué a sa date de fin', c: L => clsOk(L, Object.keys(L.cls)) },
    { t: 'Après le 30 juin, les rôles sont justes, y compris le double rôle d\'Aurora', c: L => Object.keys(L.par).every(i => X.parOk(L, i)) },
    { t: 'Les quatre jeux de données ont le sort que le contrat et la loi leur donnent', c: L => Object.keys(L.ret).every(i => !X.retGaps(L, i).length) },
    { t: 'Les six copies d\'une même fiche ont un sort réaliste, justifié par une pièce', c: L => X.MAPS.stages.nodes.every(n => L.map.fate[n[0]] === n[6] && n[7].includes(L.cite['map:' + n[0]])) },
    { t: 'Les quatre supports sont traités au bon niveau, vérifiés et validés par une deuxième personne', c: L => Object.keys(L.med).every(i => X.medOk(L, i)) },
    { t: 'Les envois prévus passent, les copies sauvages et les accès périmés sont arrêtés', c: L => X.clean(L, 'prot') },
    { t: 'Aucun support réutilisable n\'a été détruit pour rien', c: L => Object.keys(L.med).every(i => !X.medWaste(L, i)) },
  ],
  hints: [
    'Lis le contrat de cession article par article, avec un crayon : ce qui part (4), ce qui reste (6), ce qui disparaît (7), et le service rendu jusqu\'en décembre (8).',
    'Aurora joue deux rôles à la fois. Demande-toi, donnée par donnée, qui fixe le but après le 30 juin. Pour les photos, demande-toi à quoi les parents ont dit oui.',
    'Une copie ne s\'efface pas toujours. Une sauvegarde verrouillée expire. Un stockage loué se purge par sa clé. Un téléphone personnel ne t\'appartient pas. À l\'atelier, tout réemploi n\'autorise pas la destruction.',
    'Classes : inscriptions Restreint, marges Confidentiel, communiqué Confidentiel jusqu\'au 1er juillet 2027, affiche Public. Rôles : controller, controller, processor. Sorts : été transféré, Pâques détruit, factures gardées 10 ans, photos détruites. Copies : application transférée, export et test effacés, sauvegardes à expiration, téléphones hors de portée, photos par la clé. Atelier : tablette et espace en ligne par effacement cryptographique, clé USB fondue, SSD de test réécrit ; méthodes exigées : purger, purger, détruire, effacer. Protection : comme en mission 7.',
  ],
  solutionSteps: [
    '<b>Classification</b> : inscriptions, Restreint (allergies) ; marges, Confidentiel (accord signé) ; communiqué, Confidentiel jusqu\'au 1er juillet 2027 (deux animateurs, ou diffusion libre) ; affiche, Public (affichée).',
    '<b>Rôles</b> : Cap Vallée <i>controller</i> (article 5), Aurora <i>controller</i> de ses factures (article 6), Aurora <i>processor</i> quand elle héberge (article 8).',
    '<b>Conservation</b> : été transféré (article 4) ; Pâques détruit (« ne servent plus à personne ») ; factures gardées 10 ans (article 6) ; photos détruites (accord donné pour le site d\'Aurora).',
    '<b>Carte des copies</b> : application, transférer (article 4) ; export et test, effacer (article 7) ; sauvegardes, laisser expirer ; téléphones, hors de portée ; photos en ligne, détruire la clé.',
    '<b>Atelier</b> : tablette et espace en ligne, effacement cryptographique ; clé USB, fusion ; SSD de test, réécriture. Vérifier, tenter, noter la méthode exigée (purger, purger, détruire, effacer), valider avec Quentin.',
    '<b>Protection</b> : critère étiquette, seuil Confidentiel ; messagerie « Avertir », web et clés « Bloquer » ; analyse par API ; DRM à partir de Restreint. « Rejouer la journée ».' ],
  solve: L => { Object.keys(L.cls).forEach(id => setCls(L, id)); Object.keys(L.par).forEach(id => setPar(L, id)); Object.keys(L.ret).forEach(id => setRet(L, id)); X.MAPS.stages.nodes.forEach(n => { go(L, 'map.fate', { id: n[0], v: n[6] }); cite(L, 'map:' + n[0], n[7][0]); }); treat(L, 'tab8', 'ce'); treat(L, 'nuage8', 'ce'); treat(L, 'cle8', 'inc'); treat(L, 'test8', 'ow1'); protGood(L); go(L, 'play', { m: 'prot' }); } },
];
function audOk(L, id) { const t = X.CLAIMS[id], s = L.aud[id]; return s.v === t.truth && s.g !== '' && t.grav.includes(+s.g) && t.cites.includes(L.cite['aud:' + id]); }
})(typeof window !== 'undefined' ? window : globalThis);

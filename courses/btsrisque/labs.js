/* Uptime · BTS SIO SISR — Risques, obligations et preuves : huit missions sur console.
   Guidage décroissant : la première nomme chaque clic, les suivantes donnent un but. Chaque objectif lit l'état du modèle.
   Chaque mission se termine par une trace de trois lignes, à garder pour le portfolio. */
(function (G) {
'use strict';
const X = G.RISQ;
const trace = { t: 'Écris ta trace : ce que j\'ai fait, pourquoi, comment je l\'ai vérifié', c: L => X.traceOK(L) };
const finTrace = '<p class="muted">Dernier geste de chaque mission : la page <b>Ma trace</b>, dans Aurora Risques. Trois lignes pour ton portfolio.</p>';
const need = id => L => !!L.need[id] && !X.dicpBad(L, id).length;
const rOK = id => L => { const r = X.risk(L, id); return !!r && !!r.treat && !X.riskGaps(r).length; };
const qOK = ids => L => ids.every(id => X.facts(L).some(f => f.id === id) && L.qualif[id] === X.facts(L).find(f => f.id === id).a);
const dOK = ids => L => ids.every(id => !X.docGaps(L, id).length);
const lotOK = L => X.LOTS.every(d => L.arch.lots.find(l => l.id === d.id).act === d.need);
const cOK = ids => L => ids.every(id => X.ctrlOK(L, id));
const KIND = ['Photo', 'Mémoire vive', 'Journal', 'Image disque'];
const quatre = L => KIND.every(k => L.pieces.some(p => p.k && p.kind === k && X.solid(L, p.id)));
const coffreFerme = L => !L.vault.includes('tous') && !L.vault.includes('stag') && L.vault.includes('dir');
const T3 = (L, a, b, c) => { L.trace = { fait: a, pourquoi: b, verif: c }; };

// ===================================================================== gestes rejoués par « Appliquer la solution »
const doNeeds = L => { for (const s of X.SERVICES) { for (const k of Object.keys(s.want)) X.act(L, 'need', { s: s.id, k, v: s.want[k] }); X.act(L, 'needCheck', s.id); } };
const MES = { R1: ['cloture', 'mfa'], R2: ['horsligne'], R3: ['filtre', 'secours'], R4: [], R5: ['eau'], R6: ['phrase', 'mfa'] };
const doRisk = (L, id) => { X.solveRisk(X.risk(L, id), { meas: MES[id].slice() }); X.act(L, 'riskCheck', id); };
const doScene = L => { for (const a of ['noter', 'photo', 'reseau', 'ram', 'eteindre', 'image', 'journaux']) if (!L.scene.done.includes(a)) X.act(L, 'scene', a); };
const doDepot = L => { const S = X.SCENES[L.scene.k], H = { Photo: 'photo', 'Mémoire vive': 'outil', Journal: 'export', 'Image disque': 'outil' }; while (L.bac.length) { const b = L.bac[0]; X.act(L, 'deposit', { i: 0, origin: b.kind === 'Journal' ? 'Serveur srv-journaux, export du matin' : `${S.pc}, ${S.where}`, by: 'me', how: H[b.kind] }); } };
const doVault = L => { for (const g of ['tous', 'dir']) if ((g === 'tous') === L.vault.includes(g)) X.act(L, 'acl', { where: 'vault', g }); };
const doEffets = L => { for (const c of X.cons(L)) { X.act(L, 'cons', { id: c.id, k: 'fam', v: c.fam }); X.act(L, 'cons', { id: c.id, k: 'crit', v: c.crit }); } for (const c of X.costs(L)) X.act(L, 'cost', { id: c.id, v: String(c.v) }); };
const doObl = L => { for (const o of X.OBL) { const w = { interne: 'asap', cnil: 'h72', pers: 'asap', plainte: 'h72', assureur: 'j5' }[o.id]; X.act(L, 'obl', { id: o.id, k: 'a', v: w ? 'oui' : 'non' }); if (w) { X.act(L, 'obl', { id: o.id, k: 'due', v: w }); X.act(L, 'oblDone', o.id); } } };
const PL8 = 'Le 29 juin 2027 à 23 h 05, le compte « guichet » a ouvert la billetterie depuis une adresse inconnue. À 23 h 40, 8 400 fiches d\'acheteurs ont été copiées. Le 30 juin à 1 h 15, le service a été bloqué, puis un message a réclamé 40 000 €. La billetterie est arrêtée depuis. Les pièces jointes sont conservées au coffre avec leur empreinte.';
const NOTE8 = 'Mercredi 30 juin, à 1 h 15, une personne non autorisée a bloqué la billetterie, après avoir copié 8 400 fiches d\'acheteurs. Les ventes sont arrêtées et un message réclame 40 000 €. Les preuves ont été conservées et la plainte est prête. Il reste à décider avant midi : signer la plainte, prévenir les acheteurs, et vendre au guichet papier samedi.';

G.LABS = [
// ===================================================================== 1
{
  id: 'btsrisque-1', n: 1, title: 'Quatre services, quatre lettres', level: 'Fondation', mins: 20,
  routers: {}, consoles: ['rq', 'cp'], firstWindow: 'c:rq', start: { rq: 'besoins' },
  brief: `<p>Karim ne peut pas tout protéger au maximum : ce serait trop cher. Il veut savoir <b>de quoi chaque service a besoin</b>.</p>
    <p>Léa a interrogé quatre responsables. Leurs phrases sont dans l'outil. À toi de les traduire en notes.</p>
    <ol><li>Ouvre la page <b>Besoins de sécurité</b>, puis clique <b>Noter</b> sur le <b>Site vitrine</b>.</li><li>Pour chaque lettre, lis la phrase citée, puis clique le niveau qui dit la même chose.</li><li>Clique <b>Faire relire par Karim</b>. S'il renvoie la fiche, il dit quelle lettre revoir.</li><li>Recommence avec les trois autres services.</li></ol>${finTrace}`,
  objectives: [
    { t: 'Site vitrine : les quatre besoins sont bien notés', c: need('web') },
    { t: 'Boutique en ligne : les quatre besoins sont bien notés', c: need('boutique') },
    { t: 'Paie : les quatre besoins sont bien notés', c: need('paie') },
    { t: 'Billetterie : les quatre besoins sont bien notés', c: need('billets') },
    { t: 'Karim a relu et validé les quatre fiches', c: L => X.SERVICES.every(s => L.seen['need-' + s.id] === 'ok') },
    trace,
  ],
  hints: [
    'Ne note pas l\'importance que <b>toi</b>, tu donnes au service. Cherche dans la phrase un mot qui se retrouve dans un des quatre niveaux : « une semaine », « de l\'argent », « nommées ».',
    'Le site vitrine est lu par le public : sa confidentialité vaut 1, et ce n\'est pas une mauvaise note. La paie, elle, reçoit deux ou trois notes de 4.',
    'Pour la preuve, demande-toi ce qu\'il faut retrouver plus tard : rien (1), une date (2), une date et un compte (3), une trace qui sera montrée en cas de litige (4).',
    'Les notes, dans l\'ordre D, I, C, P. Site vitrine : <b>1, 2, 1, 2</b>. Boutique : <b>3, 3, 3, 3</b>. Paie : <b>2, 4, 4, 4</b>, car un jour d\'arrêt se rattrape, mais ni une erreur ni une fuite. Billetterie : <b>4, 3, 3, 3</b>, à cause des soirs de match. Fais relire chaque fiche, puis remplis Ma trace.',
  ],
  solutionSteps: ['Besoins de sécurité, Site vitrine : D 1, I 2, C 1, P 2. Clique « Faire relire par Karim ».', 'Boutique en ligne : 3 partout, puis relecture.', 'Paie : D 2, I 4, C 4, P 4, puis relecture.', 'Billetterie : D 4, I 3, C 3, P 3, puis relecture.', 'Ma trace : une phrase dans chaque case.'],
  solve: L => { doNeeds(L); T3(L, 'J\'ai noté les besoins de sécurité de quatre services.', 'Pour savoir lesquels protéger en premier, sans tout payer.', 'Karim a relu chaque fiche avec les phrases recueillies.'); },
},
// ===================================================================== 2
{
  id: 'btsrisque-2', n: 2, title: 'Le registre des risques', level: 'Fondation', mins: 30,
  routers: {}, consoles: ['rq', 'cp'], firstWindow: 'c:rq', start: { rq: 'risques' }, init: { risks: ['R1', 'R2', 'R3', 'R4'] },
  brief: `<p>Quatre récits attendent dans le <b>Registre des risques</b>. Quentin veut des fiches complètes avant la réunion de 14 h.</p>
    <p>Pour chacun :</p><ul><li><b>décris</b> : la source, la faiblesse, les critères touchés ;</li><li><b>note</b> la gravité et la vraisemblance, en comparant le récit aux niveaux ;</li><li><b>décide</b> : que fait-on, avec quelle mesure, et qui s'en occupe ;</li><li>clique <b>Faire relire par Quentin</b>.</li></ul><p>Commence par <b>R1</b> : tu connais déjà l'histoire.</p>${finTrace}`,
  objectives: [
    { t: 'R1, compte de l\'ancien prestataire : fiche complète, avec une mesure efficace', c: rOK('R1') },
    { t: 'R2, rançongiciel : fiche complète, avec une mesure efficace', c: rOK('R2') },
    { t: 'R3, saturation un soir de match : fiche complète, avec une mesure efficace', c: rOK('R3') },
    { t: 'R4, faute de frappe : décision adaptée à un petit risque', c: rOK('R4') },
    { t: 'Plus aucun risque critique après mesures', c: L => L.risks.every(r => r.g && r.v && X.resid(r).lvl < 3) },
    trace,
  ],
  hints: [
    'Lis le récit une fois pour la source (qui ?), une fois pour la faiblesse (grâce à quoi ?), une fois pour les dégâts (quoi ?).',
    'Vraisemblance : « déjà arrivé chez nous » vaut 4. Une faiblesse bien réelle, sans attaque pour l\'instant, vaut 3. Gravité : de l\'argent ou des clients exposés, 3. Plusieurs jours d\'arrêt, 4.',
    'Sous les mesures cochées, l\'outil écrit si elles agissent. Fermer un compte agit sur la faiblesse « compte resté ouvert ». Une copie hors ligne ne change pas la chance d\'être attaqué, mais elle réduit la gravité.',
    '<b>R1</b> : ancien prestataire, compte ouvert, intégrité et confidentialité, G3, V4, réduire, « Fermer les comptes inutiles ». <b>R2</b> : cybercriminels, sauvegarde branchée, disponibilité, G4, V3, réduire, « Copie hors ligne ». <b>R3</b> : groupe militant, demandes non filtrées, disponibilité, G3, V3, réduire, « Filtrage ». <b>R4</b> : collègue, personne ne relit, intégrité, G1, V4, <b>accepter</b> : une protection coûterait plus que dix minutes par mois. Choisis un responsable à chaque fois.',
  ],
  solutionSteps: ['R1 : ancien prestataire ; compte resté ouvert ; intégrité et confidentialité ; G3, V4 ; réduire ; fermer les comptes inutiles ; un responsable.', 'R2 : cybercriminels ; sauvegarde branchée ; disponibilité ; G4, V3 ; réduire ; copie hors ligne ; un responsable.', 'R3 : groupe militant ; rien ne filtre ; disponibilité ; G3, V3 ; réduire ; filtrage chez l\'hébergeur ; un responsable.', 'R4 : collègue ; personne ne relit ; intégrité ; G1, V4 ; accepter ; un responsable.', 'Fais relire chaque fiche, regarde la matrice, puis remplis Ma trace.'],
  solve: L => { for (const r of ['R1', 'R2', 'R3', 'R4']) doRisk(L, r); T3(L, 'J\'ai décrit et noté quatre risques, puis choisi une réponse.', 'Pour traiter d\'abord ce qui est grave et probable.', 'La matrice après mesures ne montre plus de risque critique.'); },
},
// ===================================================================== 3
{
  id: 'btsrisque-3', n: 3, title: 'Ce que coûte un week-end', level: 'Intermédiaire', mins: 25,
  routers: {}, consoles: ['rq', 'cp'], firstWindow: 'c:rq', start: { rq: 'effets' },
  brief: `<p>Claire Dubois, la directrice financière, demande : « Qu'est-ce que ce week-end nous a vraiment coûté ? »</p>
    <p>La page <b>Conséquences</b> contient huit faits et quatre documents.</p><ul><li>Dans le premier onglet, donne à chaque fait sa <b>famille</b>, puis le <b>critère</b> qui a cédé.</li><li>Dans <b>La facture</b>, calcule les quatre montants. Un papier et un crayon suffisent.</li></ul>${finTrace}`,
  objectives: [
    { t: 'Les huit faits sont dans la bonne famille', c: L => X.cons(L).every(c => (L.cons[c.id] || {}).fam === c.fam) },
    { t: 'Chaque fait est relié au critère perdu', c: L => X.cons(L).every(c => (L.cons[c.id] || {}).crit === c.crit) },
    { t: 'Ventes perdues et commandes au mauvais prix sont chiffrées', c: L => X.costOK(L, 'ventes') && X.costOK(L, 'prix') },
    { t: 'Le temps de travail et l\'aide extérieure sont chiffrés', c: L => X.costOK(L, 'temps') && X.costOK(L, 'expert') },
    trace,
  ],
  hints: [
    'Famille : de quel genre est le dégât ? Critère : qu\'est-ce qui a cédé en premier ? « Site fermé » pointe vers la disponibilité, « prix changés » vers l\'intégrité, « liste copiée » vers la confidentialité.',
    'Ce qui oblige à écrire à la CNIL ou à répondre à un juge est juridique. Ce que subissent les clients eux-mêmes est dans « Personnes ». Ce que publie un journal touche l\'image.',
    'De dimanche 22 h à lundi 10 h, il y a 12 heures. Pour les prix, compte la différence : 89 moins 57.',
    'Faits, dans l\'ordre : économique et intégrité ; économique et disponibilité ; image et confidentialité ; organisation et intégrité ; juridique et confidentialité ; personnes et confidentialité ; organisation et disponibilité ; juridique et confidentialité. Montants : <b>1620</b> (12 × 135), <b>1856</b> (58 × 32), <b>720</b> (3 × 6 × 40), <b>1450</b> (le forfait).',
  ],
  solutionSteps: ['Classe les huit faits : famille, puis critère.', 'Onglet « La facture » : 1620, 1856, 720 et 1450.', 'Ma trace : trois lignes.'],
  solve: L => { doEffets(L); T3(L, 'J\'ai classé huit conséquences et chiffré quatre pertes.', 'Pour que la direction décide avec des montants, pas des impressions.', 'Chaque montant vient d\'un document cité à côté du calcul.'); },
},
// ===================================================================== 4
{
  id: 'btsrisque-4', n: 4, title: 'Mettre les mots de la loi', level: 'Intermédiaire', mins: 25,
  routers: {}, consoles: ['rq', 'cp'], firstWindow: 'c:rq', start: { rq: 'home' },
  brief: `<p>Le juriste d'Aurora prépare la plainte. Il te demande un tableau simple : <b>chaque fait, avec son article</b>.</p>
    <ul><li>Relis d'abord, dans <b>Textes et sources</b>, les articles 323-1 et 323-3 du code pénal.</li><li>Puis qualifie les six faits du week-end. L'un d'eux n'est pas une infraction.</li></ul><p>Tu proposes une qualification. La justice décidera.</p>${finTrace}`,
  objectives: [
    { t: 'Les articles 323-1 et 323-3 ont été ouverts dans « Textes et sources »', c: L => !!L.seen['texte-cp-a1'] && !!L.seen['texte-cp-a3'] },
    { t: 'L\'entrée avec le compte flocpro est qualifiée', c: qOK(['f1']) },
    { t: 'La copie de la liste et le changement des prix sont qualifiés', c: qOK(['f2', 'f3']) },
    { t: 'L\'arrêt volontaire de la boutique est qualifié', c: qOK(['f5']) },
    { t: 'Le faux message aux clients est qualifié', c: qOK(['f6']) },
    { t: 'Le fait qui n\'est pas une infraction est écarté', c: qOK(['f4']) },
    trace,
  ],
  hints: [
    'Cherche le verbe de chaque fait : entrer, copier, changer, arrêter, tromper. Chaque article en vise un ou deux.',
    'Copier et modifier des données relèvent du <b>même</b> article. Deux faits auront donc la même réponse.',
    'Un fait où personne n\'a rien fait de frauduleux reste une panne, même s\'il tombe le même jour. Escroquerie ou extorsion ? La première trompe, la seconde force.',
    'Entrée : <b>accès frauduleux</b> (323-1). Copie et prix : <b>atteinte aux données</b> (323-3). Climatisation : <b>aucune infraction</b>. Arrêt : <b>entrave</b> (323-2). Faux message : <b>escroquerie</b> (313-1). Les textes s\'ouvrent dans « Textes et sources », groupe « Fraude informatique ».',
  ],
  solutionSteps: ['Textes et sources : déplie « Accès frauduleux » et « Atteinte aux données ».', 'Qualifier les faits : accès ; atteinte aux données ; atteinte aux données ; aucune infraction ; entrave ; escroquerie.', 'Ma trace : trois lignes.'],
  solve: L => { X.act(L, 'see', 'texte-cp-a1'); X.act(L, 'see', 'texte-cp-a3'); for (const f of X.facts(L)) X.act(L, 'qualif', { id: f.id, v: f.a }); T3(L, 'J\'ai relié six faits à leur qualification possible.', 'Pour aider le juriste à préparer une plainte précise.', 'J\'ai comparé chaque fait à la définition de l\'article.'); },
},
// ===================================================================== 5
{
  id: 'btsrisque-5', n: 5, title: 'Ce que la loi oblige à garder', level: 'Intermédiaire', mins: 30,
  routers: {}, consoles: ['rq', 'cp'], firstWindow: 'c:rq', start: { rq: 'archives' },
  brief: `<p>Claire a trouvé des factures dans un dossier partagé, et Julie des bulletins sur une sauvegarde. Karim veut un vrai <b>plan d'archivage</b>.</p>
    <ul><li><b>Règles de conservation</b> : sept documents, quatre choix pour chacun. Les durées et leurs sources sont dans <b>Textes et sources</b>.</li><li><b>Lots archivés</b> : contrôle les trois lots, puis décide.</li><li><b>Accès</b> : seules les personnes qui en ont besoin.</li></ul><p>Pour les journaux de connexion, Aurora a retenu le haut de la fourchette de la CNIL : <b>un an</b>.</p>${finTrace}`,
  objectives: [
    { t: 'Factures et ventes en ligne : règles complètes', c: dOK(['fact', 'vente']) },
    { t: 'Bulletins de paie et registre du personnel : règles complètes', c: dOK(['paie', 'regis']) },
    { t: 'Contrats et journaux de connexion : règles complètes', c: dOK(['contrat', 'logs']) },
    { t: 'Les brouillons sans utilité sont promis à la suppression', c: dOK(['brouillon']) },
    { t: 'Les trois lots ont reçu la bonne décision, après contrôle', c: lotOK },
    { t: 'Archives : ouvertes à la comptabilité et aux RH, fermées à tout le personnel et aux stagiaires', c: L => { const a = L.arch.acl; return a.includes('compta') && a.includes('rh') && !a.includes('tous') && !a.includes('stag'); } },
    trace,
  ],
  hints: [
    'Pour chaque document, cherche son nom dans « Textes et sources », groupe « Archivage ». La durée et le point de départ sont dans la même phrase.',
    'Un document que la loi protège va dans les <b>archives à accès restreint</b>. Ni le dossier partagé ni la sauvegarde ne conviennent : l\'un se modifie, l\'autre s\'efface.',
    'Pour un lot : empreinte différente, on repart de la seconde copie. Fichiers illisibles, on convertit. Tout va bien, on ne touche à rien.',
    'Factures : 10 ans, clôture de l\'exercice, L. 123-22. Ventes en ligne : 10 ans, livraison, L. 213-1. Bulletins : 5 ans, émission du bulletin, L. 3243-4. Registre : 5 ans, départ du salarié, R. 1221-26. Contrats : 5 ans, fin du contrat, L. 110-4. Journaux : 1 an, enregistrement, CNIL. Tout va aux archives restreintes. Brouillons : aucune durée. Lots : A-2019 rien à faire, A-2024 restaurer, A-2018 convertir. Accès : coche Comptabilité et Ressources humaines, décoche Tout le personnel.',
  ],
  solutionSteps: ['Règles : applique les durées du groupe « Archivage » de « Textes et sources », et choisis les archives à accès restreint.', 'Brouillons : « Aucune : supprimer ».', 'Lots : contrôle les trois, puis A-2019 rien à faire, A-2024 restaurer depuis la seconde copie, A-2018 convertir en PDF/A.', 'Accès : Comptabilité et Ressources humaines oui, Tout le personnel non.', 'Ma trace : trois lignes.'],
  solve: L => {
    for (const d of X.DOCS) for (const k of ['dur', 'dep', 'txt', 'lieu']) X.act(L, 'rule', { id: d.id, k, v: d.want[k] });
    for (const l of X.LOTS) { X.act(L, 'lotCheck', l.id); X.act(L, 'lot', { id: l.id, v: l.need }); }
    for (const g of ['compta', 'rh']) if (!L.arch.acl.includes(g)) X.act(L, 'acl', { where: 'arch', g }); if (L.arch.acl.includes('tous')) X.act(L, 'acl', { where: 'arch', g: 'tous' });
    T3(L, 'J\'ai fixé la durée et le lieu de conservation de sept documents.', 'Parce que la loi impose de pouvoir les présenter pendant des années.', 'J\'ai contrôlé trois lots : empreinte et ouverture d\'un fichier.');
  },
},
// ===================================================================== 6
{
  id: 'btsrisque-6', n: 6, title: 'La caisse qui parle encore', level: 'Avancé', mins: 40,
  routers: {}, consoles: ['cp', 'rq'], firstWindow: 'c:cp', start: { cp: 'scene' }, init: { old: true, scene: 'caisse', now: '2027-06-21 09:30', msgs: ['debut', 'karim'] },
  brief: `<p>9 h 30. Quentin t'attend devant <b>PC-BOUT-01</b>, la caisse de la boutique. Une session à distance est <b>encore ouverte</b> : personne n'a touché à l'ordinateur depuis l'appel de Sonia. Le coffre contient déjà trois pièces, déposées à la hâte par Léa et Hugo.</p>
    <ul><li><b>Sur place</b> : sauve tout ce qui peut l'être, sans rien abîmer.</li><li><b>Dépose</b> chaque élément avec une étiquette complète.</li><li><b>Vérifie</b> les pièces déjà présentes, et répare ce qui peut l'être honnêtement.</li><li><b>Ferme</b> le coffre à ceux qui n'ont rien à y faire. La direction doit pouvoir le consulter.</li></ul><p>Un faux pas ? Le bouton « Reprendre du début » remet la caisse à zéro.</p>${finTrace}`,
  objectives: [
    { t: 'L\'écran est photographié, la date et l\'heure sont notées', c: L => L.scene.noted && L.scene.photo },
    { t: 'La caisse est coupée du réseau avant que l\'intrus n\'efface le journal', c: L => !L.scene.net && L.scene.local === 'present' },
    { t: 'Mémoire vive et disque copiés, sans rien perdre', c: L => L.scene.ram === 'copiee' && L.scene.disk === 'copie' },
    { t: 'Journaux exportés depuis le serveur central', c: L => L.scene.central },
    { t: 'Les quatre éléments sont au coffre, avec une étiquette complète', c: quatre },
    { t: 'La pièce modifiée après son dépôt : anomalie notée et nouvel export déposé', c: L => { const p = X.piece(L, 'P-02'); return !!p && !!p.flag && L.pieces.some(q => /second export/.test(q.origin) && X.solid(L, q.id)); } },
    { t: 'Le suivi de la pièce P-03 n\'a plus de trou', c: L => X.solid(L, 'P-03') },
    { t: 'Le coffre est fermé au personnel, ouvert à la direction', c: coffreFerme },
    trace,
  ],
  hints: [
    'Avant chaque geste, une question : qu\'est-ce qui disparaît si je fais cela ? Et une autre : l\'intrus peut-il encore agir ?',
    'La mémoire vive ne survit pas à l\'extinction. Le disque se copie machine éteinte. Entre les deux, il n\'y a qu\'un ordre possible. Les gestes « ouvrir », « nettoyer » et « réinstaller » n\'ont pas leur place ici.',
    'Au coffre, ouvre chaque pièce et clique « Vérifier l\'empreinte ». L\'une a été annotée : note l\'anomalie, et l\'outil te proposera un nouvel export. Une autre a changé de mains sans que personne ne l\'écrive : la réponse est écrite sous le suivi.',
    '<b>Sur place</b> : noter, photographier, débrancher le réseau, copier la mémoire vive, éteindre, copier le disque avec le bloqueur, exporter les journaux. <b>Dépôt</b> : photo, « Photographie sur place » ; mémoire et disque, « outil dédié » ; journal, « Export ». <b>P-02</b> : vérifier, décrire l\'anomalie en cinq mots, « Refaire un export ». <b>P-03</b> : écrire que Léa a remis le courriel à Hugo. <b>Accès au coffre</b> : décocher Tout le personnel, cocher Direction.',
  ],
  solutionSteps: ['Sur place : noter, photographier, débrancher, mémoire vive, éteindre, disque, journaux.', 'Déposer une pièce : les quatre éléments, avec origine, personne et méthode.', 'P-02 : vérifier, noter l\'anomalie, refaire un export.', 'P-03 : compléter le suivi (Léa l\'a remis à Hugo).', 'Accès au coffre : Direction oui, Tout le personnel non.', 'Aurora Risques, Ma trace : trois lignes.'],
  solve: L => {
    doScene(L); doDepot(L);
    if (!X.piece(L, 'P-02').flag) { X.act(L, 'verify', 'P-02'); X.act(L, 'flag', { id: 'P-02', txt: 'Une ligne du journal a été annotée après le dépôt.' }); }
    if (!L.pieces.some(q => /second export/.test(q.origin))) X.act(L, 'recollect', 'P-02');
    if (!X.solid(L, 'P-03')) X.act(L, 'gap', { id: 'P-03', txt: 'Léa a remis le courriel à Hugo à 9 h 05.' });
    doVault(L);
    T3(L, 'J\'ai recueilli quatre traces sur une caisse compromise, avec l\'administrateur.', 'Pour que l\'enquête dispose de preuves complètes et intactes.', 'J\'ai recalculé les empreintes et relu le suivi de chaque pièce.');
  },
},
// ===================================================================== 7
{
  id: 'btsrisque-7', n: 7, title: 'Dire ce que l\'on fait, montrer qu\'on le fait', level: 'Avancé', mins: 35,
  routers: {}, consoles: ['rq', 'cp'], firstWindow: 'c:rq', start: { rq: 'proc', cp: 'coffre' }, init: { ready: true },
  brief: `<p>L'assureur demande à Aurora de prouver que ses procédures sont <b>appliquées</b>. Karim t'envoie contrôler huit points, documents à l'appui.</p><p>Pour chacun, un verdict. Pour chaque écart, une action qui supprime la cause, un responsable et une date. Certains points sont conformes : ne cherche pas la petite bête.</p><ul><li>Lis d'abord la question posée au-dessus du verdict : elle dit quoi comparer dans le document.</li><li>Une date fixée trop loin n'aide personne : l'assureur répond le 20 juillet.</li><li>Karim relit chaque point. S'il renvoie la fiche, il ne dit pas la réponse, seulement où regarder.</li></ul>${finTrace}`,
  objectives: [
    { t: 'Schéma de segmentation : verdict juste, et action si besoin', c: cOK(['c1']) },
    { t: 'Connexions au réseau : verdict juste, et action si besoin', c: cOK(['c2']) },
    { t: 'Identité et secret des échanges : verdict juste, et action si besoin', c: cOK(['c3']) },
    { t: 'Habilitations, badges et comptes : verdict juste, et action si besoin', c: cOK(['c5']) },
    { t: 'Mises à jour après une alerte : verdict juste, et action si besoin', c: cOK(['c7']) },
    { t: 'Administration, étapes d\'une vente et recherche de failles : verdicts justes', c: cOK(['c4', 'c6', 'c8']) },
    { t: 'Karim a relu les huit points', c: L => X.CTRL.every(c => L.seen['ctrl-' + c.id] === 'ok') },
    trace,
  ],
  hints: [
    'Ne juge pas l\'intention, juge le document. La question posée au-dessus du verdict dit quelles colonnes comparer.',
    'Un écart se cache souvent dans l\'absence : une ligne en trop d\'un côté, une date qui manque, un badge qui survit au contrat.',
    'Une bonne action supprime la cause. Déplacer une plante, changer un mot de passe qui voyage en clair ou allonger le délai de la règle ne supprime rien.',
    'Écarts : <b>1</b>, le VLAN 50 manque au schéma, on complète le schéma. <b>2</b>, la prise RDC-02 du hall, on la coupe. <b>3</b>, FTP n\'est pas chiffré, on passe à SFTP. <b>5</b>, le badge de FlocPro marche encore, on désactive et on revoit les départs. <b>7</b>, 42 jours sans correctif, on teste et on installe cette semaine. Conformes : <b>4</b>, <b>6</b> et <b>8</b>. Donne un responsable et une date à chaque écart, puis fais relire.',
  ],
  solutionSteps: ['Points 1, 2, 3, 5 et 7 : écart, avec l\'action qui supprime la cause, un responsable et une date.', 'Points 4, 6 et 8 : conforme.', 'Fais relire chaque point par Karim.', 'Ma trace : trois lignes.'],
  solve: L => { for (const c of X.CTRL) { X.act(L, 'proc', { id: c.id, k: 'v', v: c.v }); if (c.v === 'ecart') { X.act(L, 'proc', { id: c.id, k: 'a', v: c.a }); X.act(L, 'proc', { id: c.id, k: 'who', v: 'quentin' }); X.act(L, 'proc', { id: c.id, k: 'due', v: 's1' }); } X.act(L, 'procCheck', c.id); } T3(L, 'J\'ai contrôlé huit procédures de sécurité à partir de documents.', 'Pour prouver à l\'assureur qu\'elles sont vraiment appliquées.', 'Chaque verdict cite le document et la ligne qui le justifie.'); },
},
// ===================================================================== 8
{
  id: 'btsrisque-8', n: 8, title: 'Mercredi, 7 h 20', level: 'Avancé', mins: 60,
  routers: {}, consoles: ['cp', 'rq'], firstWindow: 'c:rq', start: { rq: 'home', cp: 'scene' }, init: { inc: 'billets', risks: ['R6'], msgs: ['billets', 'boss', 'nora2', 'claire2'] },
  brief: `<p>Mercredi 30 juin 2027. La billetterie est bloquée, un message réclame <b>40 000 €</b>. La direction se réunit à midi, et la finale est samedi.</p><p>Lis tes messages, puis mène le dossier jusqu'au bout : <b>préserver, peser, qualifier, respecter les délais, écrire</b>.</p><ul><li>Deux outils : le <b>Coffre de preuves</b> pour le guichet, les pièces et la plainte ; <b>Aurora Risques</b> pour tout le reste.</li><li>Les chiffres de la matinée sont dans <b>Conséquences</b>, les délais dans les messages de Nora et de Claire.</li><li>Karim signera la plainte. Personne ne paiera la rançon.</li></ul><p>Aucun ordre ne t'est imposé. Mais la machine du guichet, elle, n'attend pas.</p>${finTrace}`,
  objectives: [
    { t: 'Guichet : toutes les traces sont sauvées, aucune n\'est perdue', c: L => X.sceneOK(L.scene) },
    { t: 'Quatre pièces solides au coffre, fermé au personnel et ouvert à la direction', c: L => quatre(L) && coffreFerme(L) },
    { t: 'Le risque R6 est décrit, noté, et ramené sous le niveau critique', c: L => rOK('R6')(L) && X.resid(X.risk(L, 'R6')).lvl < 3 },
    { t: 'Les conséquences de la matinée sont classées et chiffrées', c: L => X.cons(L).every(c => X.consOK(L, c)) && X.costs(L).every(c => X.costOK(L, c.id)) },
    { t: 'Les cinq faits sont qualifiés, coïncidence comprise', c: qOK(['b1', 'b2', 'b3', 'b4', 'b5']) },
    { t: 'Les six obligations sont triées, avec la bonne échéance', c: L => X.OBL.every(o => X.oblOK(L, o.id)) },
    { t: 'Les cinq obligations retenues sont transmises à leur responsable', c: L => X.OBL.filter(o => L.obl[o.id].a === 'oui').length === 5 && X.OBL.every(o => L.obl[o.id].a !== 'oui' || L.obl[o.id].done) },
    { t: 'Projet de plainte : des faits, des pièces solides, aucun accusé', c: L => !!L.plainte.sent && L.plainte.ids.length > 0 },
    { t: 'La note pour la direction est envoyée', c: L => !!L.note.sent },
    trace,
  ],
  hints: [
    'Commence par ce qui s\'efface : le guichet, dans le Coffre de preuves. Le droit et les écrits attendront dix minutes, la mémoire vive non.',
    'Les réponses aux échéances sont dans les messages de Nora, de Claire et de Karim. Les 72 heures partent de la <b>découverte</b>, 7 h 20.',
    'R6 : cherche la faiblesse dans le récit, « trois vendeurs partagent ». Deux mesures peuvent s\'ajouter. Ventes perdues : on ne vend rien la nuit, compte seulement les heures d\'ouverture. Rançon : l\'intrus ne trompe personne, il force. Pour la plainte, écris « le compte guichet a ouvert », jamais « le pirate ».',
    '<b>Guichet</b> : noter, photographier, débrancher, mémoire vive, éteindre, disque, journaux ; puis quatre dépôts, et le coffre fermé au personnel. <b>R6</b> : cybercriminels, mot de passe partagé, disponibilité et confidentialité, G4, V4, réduire, mots de passe longs et double authentification. <b>Conséquences</b>, dans l\'ordre : économique et disponibilité ; juridique et confidentialité ; personnes et confidentialité ; organisation et disponibilité ; image et confidentialité. Montants : 6000, 640, 345, 2900. <b>Faits</b> : accès, atteinte aux données, entrave, extorsion, aucune infraction. <b>Délais</b> : registre et personnes « dès que possible », CNIL et plainte 72 h après la découverte, assureur cinq jours ouvrés, ANSSI non. <b>Écrits</b> : une date, une heure, des faits, des pièces ; puis une note sans jargon qui finit par une décision à prendre.',
  ],
  solutionSteps: ['Coffre de preuves, Sur place : noter, photographier, débrancher, mémoire vive, éteindre, disque, journaux.', 'Dépose les quatre éléments. Accès : Direction oui, Tout le personnel non.', 'R6 : cybercriminels ; mot de passe partagé ; disponibilité et confidentialité ; G4, V4 ; réduire, avec deux mesures ; un responsable.', 'Conséquences : classe les cinq faits, puis 6000, 640, 345 et 2900 €.', 'Qualifier : accès, atteinte aux données, entrave, extorsion, aucune infraction.', 'Obligations : trie, choisis l\'échéance, transmets.', 'Projet de plainte, avec des pièces solides, au commissariat ou à la gendarmerie.', 'Note à la direction, puis Ma trace.'],
  solve: L => {
    for (const m of L.msgs) X.act(L, 'read', m.id);
    doScene(L); doDepot(L); doVault(L); doRisk(L, 'R6'); doEffets(L);
    for (const f of X.facts(L)) X.act(L, 'qualif', { id: f.id, v: f.a });
    doObl(L); L.plainte.ids = L.pieces.map(p => p.id); X.act(L, 'plainteTo', 'pg'); X.act(L, 'plainte', PL8); X.act(L, 'note', NOTE8);
    T3(L, 'J\'ai tenu le dossier d\'une attaque, de la découverte à la plainte.', 'Pour préserver les preuves et respecter les délais de la loi.', 'Chaque pièce a une empreinte, chaque échéance est calculée et relue.');
  },
},
];
X.LABS = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);

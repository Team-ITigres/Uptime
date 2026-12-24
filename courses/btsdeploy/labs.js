/* Uptime · Mettre un service à disposition (BTS SIO SISR) — les 8 missions (window.LABS), sans terminal imposé : elles se jouent
   dans trois consoles, « Recette », « Déploiement » et « Postes ». X.SOL[n](L) applique la solution de la mission n par les
   mêmes opérations que l'écran : elle sert au bouton « Appliquer la solution » et à préparer l'état des missions suivantes.
   Chaque objectif relit l'état du service, des postes ou des documents, jamais un clic. */
(function (G) {
'use strict';
const X = G.DPL; const act = X.act;
const all = (L, op, rows) => rows.forEach(a => act(L, op, a));
const trace = (L, n, f, p, v) => all(L, 'tr.set', [{ n, k: 'f', v: f }, { n, k: 'p', v: p }, { n, k: 'v', v }]);
const go = L => X.finish(L);
const cmd = (L, id, ...lines) => lines.forEach(line => act(L, 'pc.cmd', { id, line }));
const hid = (L, id) => (L.hosts.find(h => h.mac === X.PC[id][2]) || {}).id;
const by = (list, name) => (list.find(x => x.name === name) || {}).id;
const right = o => o.findIndex(x => x[1]);

// ===================================================================== solutions
X.SOL[1] = L => {
  all(L, 'doc.read', [{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }]);
  for (const t in X.TC) { const d = X.TC[t]; act(L, 'cah.set', { t, k: 'type', v: d.type }); act(L, 'cah.set', { t, k: 'e', v: d.e }); if (d.data) act(L, 'cah.set', { t, k: 'data', v: right(d.data) }); act(L, 'cah.set', { t, k: 'exp', v: right(d.exp) }); }
  all(L, 'cah.set', [{ t: 'own', k: 't', v: 'Chercher une commande serveur éteint' }, { t: 'own', k: 'act', v: 'Éteindre srv-retrait en base de test, puis chercher la commande CMD-1042.' }, { t: 'own', k: 'exp', v: 'Un message dit que le service ne répond pas, et l\'application reste ouverte.' }]);
  trace(L, 1, 'J\'ai complété le cahier de tests du service Retrait : neuf tests, chacun relié à une exigence.', 'Sans résultat attendu écrit d\'avance, deux personnes peuvent juger le même essai différemment.', 'Chaque exigence de Sonia a au moins un test, et Léa a relu le cahier.');
};
const T1 = 'PC-TEST01';
X.SOL[2] = L => {
  all(L, 'doc.read', [{ id: 'd4' }, { id: 'd5' }]);
  const v = (t, r) => act(L, 'tc.v', { c: 'int', t, v: r });
  cmd(L, T1, 'nslookup retrait.aurora.local'); v('T1', 'ko'); all(L, 'tc.v', ['T2', 'T3', 'T4'].map(t => ({ c: 'int', t, v: 'blq' })));
  act(L, 'cash.sell', { id: T1 }); v('T9', 'ok');
  act(L, 'an.add', { t: 'T1', ti: 'Le nom retrait.aurora.local est inconnu', g: 'blo', who: 'quentin', rep: 'Sur PC-TEST01, taper nslookup retrait.aurora.local : réponse Non-existent domain.' });
  act(L, 'an.fix', { id: L.an[0].id });
  const tour = () => { cmd(L, T1, 'nslookup retrait.aurora.local', 'powershell Test-NetConnection retrait.aurora.local -Port 443'); v('T1', 'ok'); v('T2', 'ok'); act(L, 'app.open', { id: T1 }); v('T4', 'ok'); act(L, 'app.find', { id: T1, q: 'CMD-1042' }); try { act(L, 'app.print', { id: T1 }); } catch (e) { if (!e.dp) throw e; } act(L, 'cash.sell', { id: T1 }); v('T9', 'ok'); };
  tour(); v('T3', 'ko');
  act(L, 'an.add', { t: 'T3', ti: 'L\'étiquette ne sort pas au comptoir', g: 'maj', who: 'ondalis', rep: 'Sur PC-TEST01, ouvrir CMD-1042 et imprimer : erreur, 10.10.30.66 ne répond pas. Le dossier annonce 10.10.30.60.' });
  act(L, 'an.fix', { id: L.an[1].id }); tour(); v('T3', 'ok');
  L.an.slice().forEach(a => act(L, 'an.close', { id: a.id }));
  all(L, 'rp.set', [{ k: 'avis', v: 'oui' }, { k: 'concl', v: 'Les cinq tests d\'intégration sont réussis avec Comptoir 2.4.1. Deux anomalies ont été corrigées et vérifiées : le nom DNS manquant et l\'adresse de l\'imprimante.' }, { k: 'lim', v: 'Aucune imprimante de tickets à l\'atelier : l\'essai de caisse ne l\'a pas vérifiée.' }]); act(L, 'rp.send');
  trace(L, 2, 'J\'ai exécuté cinq tests d\'intégration et ouvert deux anomalies, sur le DNS et sur l\'imprimante.', 'Il fallait vérifier que les morceaux du service se parlent avant de les montrer à la boutique.', 'Après chaque correction, j\'ai refait tous les tests, y compris celui de la caisse.');
};
const MOD = 'PC-MODELE', T2 = 'PC-TEST02', IMG = 'WIN11-BOUTIQUE';
X.SOL[3] = L => {
  act(L, 'doc.read', { id: 'd6' }); act(L, 'pc.rm', { id: MOD });
  cmd(L, MOD, 'start /wait msiexec /i \\\\srv-deploy\\sources\\fog-agent-0.1.52-x64.msi /qn SERVER=https://srv-deploy.aurora.local/fog CA=\\\\srv-deploy\\sources\\ca.cert.pem', 'echo %errorlevel%', 'manage-bde -off C:', 'manage-bde -status C:');
  const im = act(L, 'im.new', { name: IMG, os: 'Windows 11' }); const m = act(L, 'ho.new', { name: MOD, mac: X.PC[MOD][2], img: im, dom: false });
  cmd(L, MOD, 'C:\\Windows\\System32\\Sysprep\\sysprep.exe /generalize /oobe /shutdown'); act(L, 'tk.new', { k: 'cap', h: m }); go(L);
  const t = act(L, 'ho.new', { name: T2, mac: X.PC[T2][2], img: im, dom: true }); act(L, 'tk.new', { k: 'dep', h: t }); go(L);
  trace(L, 3, 'J\'ai préparé une machine de référence, puis capturé et déployé une image de Windows 11.', 'Installer chaque poste à la main prend une demi-journée et donne des postes différents.', 'PC-TEST02 a reçu l\'image : il porte son propre nom et un identifiant unique.');
};
X.SOL[4] = L => {
  act(L, 'doc.read', { id: 'd7' });
  cmd(L, T2, 'start /wait msiexec /i \\\\srv-deploy\\sources\\Comptoir-2.4.1.msi ' + X.COMPTOIR_ARGS.btq + ' /l*v C:\\Temp\\comptoir.log', 'echo %errorlevel%', 'shutdown /r /t 0');
  const s = act(L, 'sn.new', { name: 'Installer Comptoir', file: 'Comptoir-2.4.1.msi', run: 'msiexec.exe', ra: '/i', args: X.COMPTOIR_ARGS.btq });
  const r = act(L, 'sn.new', { name: 'Retirer Comptoir', file: 'Comptoir-2.4.1.msi', run: 'msiexec.exe', ra: '/x', args: '/qn /norestart' });
  const g = act(L, 'gr.new', { name: 'Boutique' }), h = hid(L, T2); act(L, 'gr.host', { id: g, h, on: true }); act(L, 'gr.sn', { id: g, s, on: true });
  act(L, 'tk.new', { k: 'snap', h, s: r }); go(L); act(L, 'tk.new', { k: 'snap', g }); go(L);
  act(L, 'app.open', { id: T2 });
  trace(L, 4, 'J\'ai transformé l\'installateur de Comptoir en paquet silencieux, puis je l\'ai envoyé depuis le serveur.', 'Une installation sans clic est identique partout et peut partir la nuit.', 'Le code de retour est 3010, l\'application s\'ouvre, et le retrait a été essayé aussi.');
};
X.SOL[5] = L => {
  act(L, 'doc.read', { id: 'd8' }); X.PILOT.forEach(id => act(L, 'pl.pc', { id })); [0, 1, 3, 4].forEach(i => act(L, 'pl.crit', { i }));
  const g = act(L, 'gr.new', { name: 'Pilote' }), im = by(L.images, IMG); X.PILOT.forEach(id => act(L, 'gr.host', { id: g, h: hid(L, id), on: true }));
  act(L, 'gr.sn', { id: g, s: by(L.snapins, 'Installer Comptoir'), on: true }); act(L, 'gr.mass', { id: g, img: im }); act(L, 'tk.new', { k: 'multi', g }); go(L);
  act(L, 'pl.run'); act(L, 'doc.read', { id: 'd9' });
  const C = 'btq', ex = (t, who) => act(L, 'tc.exec', { c: C, t, who }), v = (t, r) => act(L, 'tc.v', { c: C, t, v: r });
  ex('T7', 'theo'); v('T7', 'ko'); act(L, 'an.add', { t: 'T7', ti: 'Un vendeur voit les statistiques', g: 'maj', who: 'quentin', rep: 'Dans la session de Théo, cliquer sur Statistiques : le chiffre d\'affaires s\'affiche.' }); const a = L.an.find(x => x.t === 'T7'); act(L, 'an.fix', { id: a.id });
  [['T5', 'marie'], ['T3', 'marie'], ['T6', 'marie'], ['T7', 'theo'], ['T8', 'sonia']].forEach(([t, w]) => { ex(t, w); v(t, 'ok'); }); act(L, 'an.close', { id: a.id });
  all(L, 'pl.res', [{ k: 't', v: 'Logo de l\'étiquette coupé de 2 millimètres' }, { k: 'who', v: 'ondalis' }, { k: 'due', v: '2027-07-30' }]); act(L, 'pl.dec', { d: 'res' }); act(L, 'pv.sign', { c: C, by: 'sonia' });
  trace(L, 5, 'J\'ai organisé un pilote de quatre jours sur trois postes et la recette avec la boutique.', 'Il valait mieux découvrir un défaut avec trois personnes qu\'avec toute la boutique pendant les soldes.', 'Les quatre critères fixés avant le pilote sont remplis, et Sonia a signé avec une réserve.');
};
X.SOL[6] = L => {
  all(L, 'doc.read', [{ id: 'd10' }, { id: 'd11' }]); ['p4', 'x1', 'p6', 'p3'].forEach(s => act(L, 'pr.del', { s })); ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].forEach(s => { act(L, 'pr.add', { s }); act(L, 'pr.chk', { s, v: right(X.STEPS[s][3]) }); });
  X.RB.forEach(([k, , C]) => act(L, 'pr.rb', { k, v: right(C) })); act(L, 'pr.pnr', { s: 'p4' }); act(L, 'pr.pub');
  X.GUIDE.forEach((g, i) => act(L, 'gd.set', { i, v: right(g[1]) })); act(L, 'gd.help', { v: 'Lis le message à l\'écran, note le numéro de la commande, puis appelle le centre de services au 4100.' }); act(L, 'gd.test');
  [['sonia', 'a'], ['theo', 'a'], ['marie', 'b'], ['julien', 'b']].forEach(([w, s]) => act(L, 'fo.s', { w, s })); act(L, 'fo.fmt', { v: right(X.FMT) }); X.HELP.forEach((h, i) => { if (h[1]) act(L, 'fo.help', { i }); });
  act(L, 'ms.set', { v: 'Bonjour à tous. Entre le 9 et le 13 juillet, l\'application Comptoir remplace le cahier des commandes à retirer sur tous les postes. La veille, enregistrez vos fichiers et laissez le poste allumé. Une question ? Appelez le 4100, ou demandez à Marie.' }); act(L, 'ms.send');
  trace(L, 6, 'J\'ai rédigé une procédure pour les techniciens et un guide d\'une page pour les vendeurs.', 'Les deux lecteurs n\'ont ni les mêmes gestes ni les mêmes mots.', 'Théo a suivi le guide sans aide, et Léa a relu la procédure jusqu\'au retour arrière.');
};
const wave = (L, name) => { const w = X.cur(L), s = by(L.snapins, 'Installer Comptoir'); let g = by(L.groups, name); if (!g) { g = act(L, 'gr.new', { name }); act(L, 'gr.sn', { id: g, s, on: true }); w.pcs.forEach(id => act(L, 'gr.host', { id: g, h: hid(L, id), on: true })); } w.pcs.forEach(id => { const h = hid(L, id); if (X.CAIS.includes(id)) { if (L.pcs[id].apps.comptoir !== X.lastVer(L)) act(L, 'tk.new', { k: 'snap', h, s }); } else if (!L.pcs[id].os) { act(L, 'ho.set', { id: h, k: 'img', v: by(L.images, IMG) }); act(L, 'tk.new', { k: 'dep', h }); } else if (L.pcs[id].apps.comptoir !== X.lastVer(L)) act(L, 'tk.new', { k: 'snap', h, s }); }); go(L); };
X.SOL[7] = L => {
  all(L, 'doc.read', [{ id: 'd12' }, { id: 'd13' }]);
  [['AUR-CAI-01', 0], ['AUR-BTQ-04', 0], ['AUR-BTQ-05', 2], ['AUR-BTQ-06', 2], ['AUR-CAI-02', 3]].forEach(([id, i]) => act(L, 'vg.set', { id, s: X.VS[i][0] })); [0, 1, 2, 3].forEach(i => act(L, 'vg.pre', { i })); act(L, 'vg.go');
  wave(L, 'Vague 1'); act(L, 'vg.chk'); act(L, 'doc.read', { id: 'd14' }); act(L, 'vg.dec', { d: 'retour' });
  act(L, 'tk.new', { k: 'snap', h: hid(L, 'AUR-CAI-01'), s: by(L.snapins, 'Retirer Comptoir') }); go(L); act(L, 'vg.back');
  act(L, 'an.add', { t: 'T9', ti: 'La caisse n\'imprime plus ses tickets', g: 'blo', who: 'ondalis', rep: 'Sur la caisse 1, avec Comptoir 2.4.1, enregistrer une vente : une étiquette sort à la place du ticket.' }); const a = L.an.find(x => x.t === 'T9'); act(L, 'an.fix', { id: a.id }); act(L, 'doc.read', { id: 'd15' });
  act(L, 'sn.set', { id: by(L.snapins, 'Installer Comptoir'), k: 'file', v: 'Comptoir-2.4.2.msi' }); act(L, 'pc.plug', { id: T2 }); act(L, 'tk.new', { k: 'snap', h: hid(L, T2), s: by(L.snapins, 'Installer Comptoir') }); go(L);
  act(L, 'app.find', { id: T2, q: 'CMD-1042' }); act(L, 'app.print', { id: T2 }); act(L, 'cash.sell', { id: T2 }); ['T3', 'T5', 'T9'].forEach(t => act(L, 'tc.v', { c: 'cor', t, v: 'ok' })); act(L, 'an.close', { id: a.id });
  act(L, 'vg.res'); wave(L, 'Vague 1'); act(L, 'vg.chk'); wave(L, 'Vague 2'); act(L, 'vg.chk'); wave(L, 'Vague 3'); act(L, 'vg.chk');
  X.PILOT.forEach(id => act(L, 'tk.new', { k: 'snap', h: hid(L, id), s: by(L.snapins, 'Installer Comptoir') })); go(L);
  act(L, 'pr.up', { t: 'Sur une caisse, enregistrer une vente d\'essai et vérifier que le ticket sort' });
  trace(L, 7, 'J\'ai déployé Comptoir en trois vagues et décidé un retour arrière sur la première caisse.', 'La caisse ne sortait plus ses tickets : continuer aurait bloqué les ventes.', 'La version 2.4.2 a réussi trois tests avant la reprise, et les huit postes l\'ont reçue.');
};
X.SOL[8] = L => {
  all(L, 'doc.read', [{ id: 'd16' }, { id: 'd17' }]); const B3 = 'AUR-BIL-03';
  act(L, 'pc.order', { id: B3, v: 'net' }); act(L, 'pc.re', { id: B3 }); act(L, 'pc.menu', { id: B3, v: { name: B3 } });
  const im = by(L.images, IMG), s = act(L, 'sn.new', { name: 'Installer Comptoir (billetterie)', file: 'Comptoir-2.4.2.msi', run: 'msiexec.exe', ra: '/i', args: X.COMPTOIR_ARGS.bil }), g = act(L, 'gr.new', { name: 'Billetterie' });
  X.BIL.forEach(id => { const h = hid(L, id); act(L, 'ho.set', { id: h, k: 'name', v: id }); act(L, 'gr.host', { id: g, h, on: true }); }); act(L, 'gr.sn', { id: g, s, on: true }); act(L, 'gr.mass', { id: g, img: im }); act(L, 'tk.new', { k: 'multi', g }); go(L);
  X.CAMP.bil.T.forEach(t => { act(L, 'tc.exec', { c: 'bil', t, who: 'lina' }); act(L, 'tc.v', { c: 'bil', t, v: 'ok' }); }); act(L, 'pv.sign', { c: 'bil', by: 'lina' });
  act(L, 'pr.up', { t: 'Pour la billetterie : groupe Billetterie et propriété SITE=BILLETTERIE' }); X.GBIL.forEach(([k, , , a]) => act(L, 'gd.bil', { k, v: a })); act(L, 'fo.bil', { w: 'lucas', s: 'a' }); act(L, 'fo.bil', { w: 'aya', s: 'b' });
  act(L, 'sat.send'); act(L, 'doc.read', { id: 'd18' }); act(L, 'sat.act', { v: 1 });
  all(L, 'bl.set', [{ k: 'faits', v: 'Le service Retrait est en place sur 12 postes : 8 à la boutique et 4 à la billetterie, avec 13 points sur 15 au questionnaire.' }, { k: 'pb', v: 'La caisse 1 n\'imprimait plus ses tickets avec la version 2.4.1 : retour arrière en une matinée, puis version 2.4.2.' }, { k: 'plus', v: 'Ajouter une imprimante de tickets à l\'environnement de test dès le début.' }]); act(L, 'bl.send');
  trace(L, 8, 'J\'ai mis le service à disposition de la billetterie, du premier démarrage au questionnaire.', 'Lina voulait le même service que la boutique, avec son imprimante et ses numéros.', 'Lina a exécuté cinq tests puis signé, et l\'équipe donne 13 points sur 15.');
};

// ===================================================================== textes communs
const TRACE = n => ({ t: 'Trace écrite pour ton portfolio : ce que tu as fait, pourquoi, comment tu l\'as vérifié', c: L => X.traceOk(L, n) });
const TR_STEP = 'Recette, « Traces » : remplis les trois lignes de la mission, à la première personne.';
const issues = (L, k) => X.cahierIssues(L).some(x => x.k === k);
const sn = (L, f) => L.snapins.find(f);
const goodArgs = (s, site) => /(^|\s)\/(qn|quiet)\b/i.test(s.args) && /\/norestart/i.test(s.args) && (!site || (/SERVEUR=retrait\.aurora\.local(\s|$)/i.test(s.args) && new RegExp('SITE=' + site + '(\\s|$)', 'i').test(s.args)));
const isMsi = (s, f, a) => s.file === f && /msiexec\.exe$/i.test(s.run) && s.ra.trim().toLowerCase() === a;
const inst = (L, site, f) => sn(L, s => isMsi(s, f, '/i') && goodArgs(s, site));
const rem = L => sn(L, s => /^Comptoir/.test(s.file) && /msiexec\.exe$/i.test(s.run) && s.ra.trim().toLowerCase() === '/x' && goodArgs(s));
const ran = (L, w, h, codes) => !!w && L.rep.some(r => r.w === w.name && r.h === h && codes.includes(r.c));
const img = L => L.images.find(i => i.name === IMG && i.cap);
const consoles = ['rec', 'dep', 'pc'];

X.LABS = G.LABS = [
// ===================================================================== 1
{ id: 'btsdeploy-1', n: 1, title: 'Un cahier de tests qui sert à quelque chose', level: 'Fondation', mins: 30, routers: {}, consoles, firstWindow: 'c:rec', route: 'cahier',
  brief: `<p>Lundi 21 juin 2027. La boutique attend un nouveau service, <b>Retrait</b>, pour remettre aux clients leurs commandes du site. Avant d'installer quoi que ce soit, Karim veut savoir <b>comment on vérifiera</b> que ça marche.</p>
<ul><li>Lis les trois documents : la demande de Sonia, le dossier d'Ondalis, le brouillon de Hugo.</li><li>Pour chaque test du brouillon, choisis le type, l'exigence prouvée, les données et le résultat attendu.</li><li>Écris toi-même le test oublié, celui de l'exigence E6.</li><li>Termine par ta trace pour le portfolio.</li></ul>
<p>Tu peux tout modifier et tout recommencer : ici, rien ne casse.</p>`,
  objectives: [
    { t: 'Les trois documents sont lus', c: L => ['d1', 'd2', 'd3'].every(k => L.read[k]) },
    { t: 'Chaque test a le bon type : intégration ou acceptation', c: L => !issues(L, 'type') },
    { t: 'Chaque test est relié à l\'exigence qu\'il prouve', c: L => !issues(L, 'e') },
    { t: 'Les données d\'essai sont précises, sans vrai client, avec un cas d\'erreur', c: L => !issues(L, 'data') },
    { t: 'Chaque résultat attendu se vérifie à l\'écran', c: L => !issues(L, 'exp') },
    { t: 'Le test de l\'exigence E6 est écrit : une action, un résultat visible', c: L => X.ownOk(L) },
    TRACE(1),
  ],
  hints: [
    'Commence par « Documents ». Garde en tête les six exigences de Sonia, de E1 à E6 : ce sont elles que les tests doivent prouver.',
    'Pour le type, pose une question. « Deux morceaux se parlent-ils ? » C\'est de l\'<b>intégration</b> (T1 à T4, et T9). « Sonia obtient-elle ce qu\'elle a demandé ? » C\'est de l\'<b>acceptation</b> (T5 à T7).',
    'Un bon résultat attendu décrit ce que l\'on <b>voit</b>, avec un nombre ou un nom. Méfie-toi de « rapide », « bien » et « fonctionne ». Le bouton « Demander l\'avis de Léa » dit ce qui coince.',
    'T1 et T2 vont avec la chaîne technique, T9 avec la non-régression, T3 avec E2, T4 avec E4, T5 avec E1, T6 avec E3, T7 avec E5. Pour E6, par exemple. Action : « Éteindre srv-retrait en base de test, puis chercher la commande CMD-1042. » Résultat : « Un message dit que le service ne répond pas, et l\'application reste ouverte. » L\'action provoque la panne, le résultat se lit à l\'écran.',
  ],
  solutionSteps: [
    'Recette, « Documents » : ouvre les trois documents.',
    '« Cahier de tests » : T1, T2, T3, T4 et T9 en intégration ; T5, T6 et T7 en acceptation.',
    'Exigences : T1 et T2 chaîne technique, T3 E2, T4 E4, T5 E1, T6 E3, T7 E5, T9 non-régression.',
    'Données : la commande d\'essai CMD-1042 (et CMD-9999 pour T5), le compte test.vendeur pour T4, une boîte aux lettres d\'essai pour T6, un vendeur puis Sonia pour T7.',
    'Résultats attendus : choisis chaque fois la phrase qui décrit ce qu\'on voit, avec une adresse, un nombre ou un nom.',
    'Test T8 : « Éteindre srv-retrait en base de test, puis chercher la commande CMD-1042 » ; « Un message dit que le service ne répond pas, et l\'application reste ouverte ».',
    TR_STEP,
  ],
  solve: L => X.SOL[1](L),
},
// ===================================================================== 2
{ id: 'btsdeploy-2', n: 2, title: 'Est-ce que les morceaux se parlent ?', level: 'Fondation', mins: 35, routers: {}, consoles, firstWindow: 'c:rec', route: 'camp/int', pc: 'PC-TEST01',
  brief: `<p>Mercredi 23 juin. Hugo a installé Comptoir sur <b>PC-TEST01</b>, à l'atelier. Tu exécutes les cinq tests d'intégration, dans l'ordre du cahier.</p>
<ul><li>Fais chaque essai dans la console <b>Postes</b>. Ce que tu observes est noté tout seul dans la console <b>Recette</b>.</li><li>Reviens dans <b>Recette</b>, « Campagnes », et donne le résultat : succès, échec ou bloqué.</li><li>Ouvre une anomalie pour chaque échec, et envoie-la à la bonne personne.</li><li>Après une correction, <b>refais tous les tests</b>, puis ferme l'anomalie.</li><li>Écris le rapport de test et envoie-le à Karim.</li></ul>`,
  objectives: [
    { t: 'La première anomalie est bien décrite : gravité, personne, étapes pour la refaire', c: L => { const a = X.anOf(L, 'T1'); return !!a && X.anQual(a); } },
    { t: 'La seconde anomalie, sur l\'imprimante, est bien décrite elle aussi', c: L => { const a = X.anOf(L, 'T3'); return !!a && X.anQual(a); } },
    { t: 'Les tests T1 à T4 sont réussis, après la dernière correction', c: L => ['T1', 'T2', 'T3', 'T4'].every(t => X.runGood(L, 'int', t) && X.runOf(L, 'int', t).v === 'ok') },
    { t: 'Non-régression : la caisse enregistre toujours une vente, après la dernière correction', c: L => L.an.length >= 2 && X.runGood(L, 'int', 'T9') && X.runOf(L, 'int', 'T9').v === 'ok' },
    { t: 'Les deux anomalies sont fermées, après un nouvel essai', c: L => ['T1', 'T3'].every(t => { const a = X.anOf(L, t); return !!a && a.st === 'fer'; }) },
    { t: 'Le rapport de test est envoyé, avec les limites de l\'essai', c: L => !!L.rap.sent },
    TRACE(2),
  ],
  hints: [
    'Commence par T1. Dans « Postes », ouvre PC-TEST01, puis l\'invite de commandes. Quelle commande demande une adresse au DNS ? Tu l\'as utilisée dans le cours sur le réseau.',
    'Si T1 échoue, T2, T3 et T4 ne peuvent pas être essayés : ils sont <b>bloqués</b>, pas en échec. T9, la caisse, ne dépend pas du serveur. Le mémo de Léa dit qui répare quoi.',
    'T2 se teste avec <code>powershell Test-NetConnection retrait.aurora.local -Port 443</code>. T4 et T3 se font dans l\'application : ouvre-la, cherche CMD-1042, imprime. Compare l\'adresse du message d\'erreur avec celle du dossier d\'Ondalis.',
    '<code>nslookup retrait.aurora.local</code> donne « Non-existent domain » : le DNS ne connaît pas ce nom. Anomalie <b>bloquante</b>, pour Quentin. Ensuite l\'imprimante : anomalie <b>majeure</b>, pour Ondalis (10.10.30.66 au lieu de 10.10.30.60). Après chaque « Demander la correction », refais les cinq essais. Dans le rapport, la limite à écrire : pas d\'imprimante de tickets à l\'atelier.',
  ],
  solutionSteps: [
    'Postes, PC-TEST01, invite de commandes : <code>nslookup retrait.aurora.local</code>. Recette : T1 en échec ; T2, T3 et T4 bloqués.',
    'Postes, « Caisse » : enregistre une vente d\'essai. Recette : T9 en succès.',
    'Anomalies : « Le nom retrait.aurora.local est inconnu », bloquante, Quentin, avec la commande tapée et sa réponse. Puis « Demander la correction ».',
    'Refais les essais : <code>nslookup</code>, <code>powershell Test-NetConnection retrait.aurora.local -Port 443</code>, ouverture de Comptoir, recherche de CMD-1042, impression, caisse. T3 est en échec.',
    'Seconde anomalie : l\'étiquette ne sort pas, majeure, Ondalis. Demande la correction, puis refais les cinq essais : tout passe.',
    'Ferme les deux anomalies. Rapport : avis favorable, conclusion qui cite les deux corrections, limite « pas d\'imprimante de tickets à l\'atelier ». Envoie.',
    TR_STEP,
  ],
  solve: L => X.SOL[2](L),
},
// ===================================================================== 3
{ id: 'btsdeploy-3', n: 3, title: 'Un modèle, et sa copie', level: 'Fondation', mins: 35, routers: {}, consoles, firstWindow: 'c:pc', route: 'docs/d6', droute: 'home', pc: 'PC-MODELE',
  brief: `<p>Jeudi 24 juin. Dix PC neufs attendent, sans Windows. Plutôt que de tout installer dix fois, tu vas préparer <b>une</b> machine, la copier sur le serveur, puis la recopier sur un poste de test.</p>
<ul><li>Prépare <b>PC-MODELE</b> en suivant la fiche de Quentin (Recette, « Documents »). Termine par Sysprep, et <b>ne le rallume pas toi-même</b>.</li><li>Dans <b>Déploiement</b>, crée une image nommée <b>WIN11-BOUTIQUE</b> et enregistre l'hôte PC-MODELE.</li><li>Lance la tâche « Capturer une image ».</li><li>Déploie l'image sur <b>PC-TEST02</b> et vérifie qu'il a son propre nom.</li></ul>`,
  objectives: [
    { t: 'L\'image WIN11-BOUTIQUE est capturée, avec le bon système', c: L => { const i = img(L); return !!i && i.os === 'Windows 11' && i.cap.os === 'Windows 11'; } },
    { t: 'Aucun fichier personnel dans l\'image', c: L => !!img(L) && !img(L).cap.pers },
    { t: 'L\'agent de déploiement est dans l\'image', c: L => !!img(L) && img(L).cap.agent },
    { t: 'L\'image est généralisée avec Sysprep', c: L => !!img(L) && img(L).cap.gen },
    { t: 'PC-TEST02 a reçu cette image et démarre Windows 11', c: L => { const p = L.pcs[T2]; return p.on && p.scr === 'win' && p.img === IMG && p.os === 'Windows 11'; } },
    { t: 'PC-TEST02 porte son propre nom, dans le domaine, avec un identifiant unique', c: L => { const p = L.pcs[T2]; return p.name === T2 && p.dom && !!p.sid && !!img(L) && p.sid !== img(L).cap.sid; } },
    TRACE(3),
  ],
  hints: [
    'Suis les quatre points de la fiche de Quentin, dans l\'ordre. Tout se passe sur PC-MODELE : son Bureau, puis son invite de commandes.',
    'La commande de l\'agent peut se copier depuis la fiche. Vérifie-la avec <code>echo %errorlevel%</code> : 0 veut dire réussi. Pour le disque : <code>manage-bde -off C:</code>, puis <code>manage-bde -status C:</code>.',
    'Avant Sysprep, prépare le serveur : une image vide WIN11-BOUTIQUE (Windows 11), et un hôte PC-MODELE avec l\'adresse MAC affichée dans « Postes » et cette image. Ensuite seulement, généralise et éteins.',
    'Sysprep : <code>C:\\Windows\\System32\\Sysprep\\sysprep.exe /generalize /oobe /shutdown</code>. Le poste s\'éteint. Dans Déploiement, hôte PC-MODELE, onglet « Tâches » : « Capturer une image ». Le serveur réveille le poste, qui démarre sur le réseau. Puis crée l\'hôte PC-TEST02 (MAC A4:BB:6D:21:07:02, même image, dans le domaine) et lance « Déployer ».',
  ],
  solutionSteps: [
    'Postes, PC-MODELE : « Fichiers », supprime notes-quentin.txt.',
    'Invite de commandes : la commande de l\'agent donnée par Quentin, puis <code>echo %errorlevel%</code>, <code>manage-bde -off C:</code> et <code>manage-bde -status C:</code>.',
    'Déploiement, « Images », « Créer une nouvelle image » : WIN11-BOUTIQUE, Windows 11, Single Disk - Resizable.',
    '« Hôtes », « Créer une nouvelle machine » : PC-MODELE, BC:24:11:5E:70:31, image WIN11-BOUTIQUE, sans domaine.',
    'Postes : <code>C:\\Windows\\System32\\Sysprep\\sysprep.exe /generalize /oobe /shutdown</code>.',
    'Déploiement, hôte PC-MODELE, « Tâches » : « Capturer une image ». Attends « Terminée ».',
    'Crée l\'hôte PC-TEST02 (A4:BB:6D:21:07:02, même image, joindre le domaine), puis « Déployer ».',
    TR_STEP,
  ],
  solve: L => X.SOL[3](L),
},
// ===================================================================== 4
{ id: 'btsdeploy-4', n: 4, title: 'Installer sans clic', level: 'Intermédiaire', mins: 35, routers: {}, consoles, firstWindow: 'c:dep', route: 'docs/d7', droute: 'snapins', pc: 'PC-TEST02',
  brief: `<p>Vendredi 25 juin. L'image est prête, il manque <b>Comptoir</b>. Tu vas l'emballer pour que le serveur l'installe tout seul, et préparer aussi le chemin inverse.</p>
<ul><li>Essaie d'abord la commande silencieuse <b>à la main</b> sur PC-TEST02. Lis le code de retour.</li><li>Crée un snapin qui installe Comptoir 2.4.1, et un autre qui le retire.</li><li>Crée le groupe <b>Boutique</b>, avec PC-TEST02 dedans et le snapin d'installation associé.</li><li>Depuis le serveur, retire Comptoir, puis réinstalle-le. Vérifie qu'il s'ouvre.</li></ul>`,
  objectives: [
    { t: 'Un snapin installe Comptoir 2.4.1 sans clic, avec le bon serveur et le bon site', c: L => !!inst(L, 'BOUTIQUE', 'Comptoir-2.4.1.msi') },
    { t: 'Un snapin retire Comptoir sans clic', c: L => !!rem(L) },
    { t: 'Groupe « Boutique » : PC-TEST02 en est membre, le snapin d\'installation y est associé', c: L => { const g = L.groups.find(x => X.util.norm(x.name) === 'boutique'), s = inst(L, 'BOUTIQUE', 'Comptoir-2.4.1.msi'); return !!g && !!s && g.sn.includes(s.id) && g.hosts.includes(hid(L, T2)); } },
    { t: 'Le retrait a réussi depuis le serveur (code 0)', c: L => ran(L, rem(L), T2, [0]) },
    { t: 'L\'installation a réussi depuis le serveur (code 3010 ou 1641)', c: L => ran(L, inst(L, 'BOUTIQUE', 'Comptoir-2.4.1.msi'), T2, [3010, 1641]) },
    { t: 'À la fin, Comptoir 2.4.1 est installé sur PC-TEST02 et trouve son serveur', c: L => X.pcOk(L, T2, '2.4.1') },
    TRACE(4),
  ],
  hints: [
    'La notice d\'Ondalis (Recette, « Documents ») donne les deux propriétés obligatoires. Tu connais déjà la forme de la commande : c\'est celle de l\'agent.',
    'À la main : <code>start /wait msiexec /i \\\\srv-deploy\\sources\\Comptoir-2.4.1.msi /qn /norestart SERVEUR=… SITE=…</code>, puis <code>echo %errorlevel%</code>. 3010 veut dire « réussi, il faut redémarrer » ; 1641, « réussi, le redémarrage est lancé ».',
    'Dans « Créer un nouveau snapin », choisis le modèle MSI : il remplit msiexec.exe et /i. Complète les arguments. Pour le retrait, même fichier, mais <b>/x</b> à la place de /i, et pas de propriétés.',
    'Arguments d\'installation : <code>/qn /norestart SERVEUR=retrait.aurora.local SITE=BOUTIQUE</code>. Retrait : <code>/x</code> et <code>/qn /norestart</code>. Groupe « Boutique » : coche PC-TEST02 et le snapin d\'installation. Sur l\'hôte PC-TEST02, « Tâches », « Un seul snapin » : d\'abord le retrait. Puis, sur le groupe, « Déployer les snapins ». Comme le retrait n\'est pas associé au groupe, il ne partira jamais par accident.',
  ],
  solutionSteps: [
    'Postes, PC-TEST02 : <code>start /wait msiexec /i \\\\srv-deploy\\sources\\Comptoir-2.4.1.msi /qn /norestart SERVEUR=retrait.aurora.local SITE=BOUTIQUE</code>, puis <code>echo %errorlevel%</code> (3010) et <code>shutdown /r /t 0</code>.',
    'Déploiement, « Snapins », « Créer un nouveau snapin » : « Installer Comptoir », modèle MSI, fichier Comptoir-2.4.1.msi, arguments <code>/qn /norestart SERVEUR=retrait.aurora.local SITE=BOUTIQUE</code>.',
    'Second snapin : « Retirer Comptoir », même fichier, argument d\'exécution <code>/x</code>, arguments <code>/qn /norestart</code>.',
    '« Groupes », crée « Boutique » : hôte PC-TEST02, snapin « Installer Comptoir ».',
    'Hôte PC-TEST02, « Tâches », « Un seul snapin » : « Retirer Comptoir ». Attends le code 0. Puis groupe Boutique, « Tâches », « Déployer les snapins » : code 3010.',
    'Postes, PC-TEST02 : ouvre Comptoir.',
    TR_STEP,
  ],
  solve: L => X.SOL[4](L),
},
// ===================================================================== 5
{ id: 'btsdeploy-5', n: 5, title: 'Trois postes d\'abord', level: 'Intermédiaire', mins: 40, routers: {}, consoles, firstWindow: 'c:rec', route: 'pilote', droute: 'groupes', pc: 'AUR-BTQ-01',
  brief: `<p>Jeudi 1<sup>er</sup> juillet, deuxième jour des soldes. Karim refuse de tout installer d'un coup : « Trois postes, quatre jours, et des critères écrits <b>avant</b>. »</p>
<ul><li>Choisis les trois postes du pilote (courriel de Sonia) et quatre critères mesurables.</li><li>Prépare ces trois postes depuis le serveur : image et Comptoir.</li><li>Lance le pilote, puis lis les retours.</li><li>Fais exécuter les cinq tests d'acceptation par la boutique. Traite ce qui échoue.</li><li>Propose une décision à Karim, puis fais signer le procès-verbal.</li></ul>`,
  objectives: [
    { t: 'Trois postes bien choisis et quatre critères mesurables, fixés avant le pilote', c: L => L.pil.seen && !X.pilIssues(L).length },
    { t: 'Les trois postes ont reçu l\'image, leur nom, le domaine et Comptoir 2.4.1', c: L => X.PILOT.every(id => X.pcOk(L, id, '2.4.1')) },
    { t: 'Les autres postes de la boutique n\'ont pas été touchés', c: L => L.pil.seen && X.VPC.every(id => !L.pcs[id].apps.comptoir && (X.CAIS.includes(id) ? !!L.pcs[id].apps.caisse : !L.pcs[id].os)) },
    { t: 'L\'accès des vendeurs aux statistiques est signalé, corrigé et vérifié', c: L => { const a = X.anOf(L, 'T7'); return !!a && X.anQual(a) && a.st === 'fer'; } },
    { t: 'Les cinq tests d\'acceptation sont réussis, exécutés par la boutique', c: L => X.campOk(L, 'btq') },
    { t: 'Décision prise avec Karim : généraliser, avec une réserve datée', c: L => L.pil.dec === 'res' },
    { t: 'Procès-verbal signé par la personne qui a demandé le service', c: L => !!L.pv.btq && L.pv.btq.by === 'sonia' },
    TRACE(5),
  ],
  hints: [
    'Un bon pilote ressemble à la réalité : la personne qui s\'en servira le plus, une personne peu à l\'aise, un cas particulier. Sonia dit clairement ce qu\'il ne faut pas toucher.',
    'Un critère contient un nombre ou un fait : commandes remises, secondes, ventes perdues, appels. Pour les postes, crée un groupe « Pilote » : trois hôtes, le snapin d\'installation, une image commune, puis « Déployer » ou « Multicast ». N\'y mets surtout pas les caisses : une image efface le disque.',
    'Dans « Campagnes », « Acceptation, boutique », choisis qui exécute chaque test : Sonia, Marie ou Théo, jamais toi. T7 échoue : un vendeur voit les statistiques. Une exigence n\'est pas remplie. Qui gère les droits ?',
    'Postes : AUR-BTQ-01, 02 et 03. Critères : 100 commandes, moins de 5 secondes, aucune vente perdue, moins de 5 appels. T7 : anomalie majeure pour Quentin. Après la correction, refais les cinq tests et ferme l\'anomalie. Décision : « Généraliser avec une réserve », le logo de l\'étiquette coupé, Ondalis, une date après le 5 juillet. Sonia signe. Une réserve écrite, avec un nom et une date, n\'est pas oubliée.',
  ],
  solutionSteps: [
    'Recette, « Pilote et décision » : AUR-BTQ-01, 02 et 03 ; critères 100 commandes, moins de 5 secondes, aucune vente perdue, moins de 5 appels.',
    'Déploiement, « Groupes » : crée « Pilote », coche les trois hôtes et « Installer Comptoir ». « Modifier les hôtes membres » : image WIN11-BOUTIQUE. « Tâches » : « Multicast » ou « Déployer ».',
    'Recette : « Lancer le pilote », puis lis les retours dans « Documents ».',
    '« Campagnes », « Acceptation, boutique » : T7 par Théo, échec. Anomalie majeure pour Quentin, demande la correction.',
    'Refais les cinq tests avec Marie, Théo ou Sonia (T7 par un vendeur). Ferme l\'anomalie.',
    '« Pilote et décision » : généraliser avec une réserve ; logo de l\'étiquette coupé de 2 mm, Ondalis, 30/07/2027. Fais signer Sonia.',
    TR_STEP,
  ],
  solve: L => X.SOL[5](L),
},
// ===================================================================== 6
{ id: 'btsdeploy-6', n: 6, title: 'Deux lecteurs, deux documents', level: 'Avancé', mins: 40, routers: {}, consoles, firstWindow: 'c:rec', route: 'procedure', pc: 'AUR-BTQ-02',
  brief: `<p>Mardi 6 juillet. Le reste de la boutique sera installé à partir de vendredi, peut-être par Hugo, peut-être par quelqu'un qui n'a jamais vu Comptoir. Et quatre vendeurs vont découvrir l'application.</p>
<ul><li>Répare et complète la <b>procédure de déploiement</b> : étapes, contrôles, point de non-retour, retour arrière. Publie-la.</li><li>Rédige le <b>guide des vendeurs</b>, puis fais-le essayer par Théo.</li><li>Organise la formation et l'aide des premiers jours.</li><li>Écris le message d'annonce et envoie-le.</li></ul>`,
  objectives: [
    { t: 'Procédure : sept étapes utiles, dans l\'ordre, chacune avec un contrôle qui prouve sa réussite', c: L => { const i = X.procIssues(L); return !i.some(t => /Étape|manque une étape|trop tard|«/.test(t)); } },
    { t: 'Procédure : point de non-retour et retour arrière écrits, version 1.0 publiée', c: L => L.proc.hist.length > 0 && !X.procIssues(L).length },
    { t: 'Guide des vendeurs : quatre gestes clairs, et quoi faire si ça ne marche pas', c: L => X.guideOk(L) },
    { t: 'Théo a réussi à suivre le guide sans aide', c: L => L.guide.test === 1 || !!L.guide.ver },
    { t: 'Quatre personnes inscrites à une séance possible pour elles, avec une aide après la séance', c: L => !X.formIssues(L).length },
    { t: 'Message d\'annonce envoyé : date, changement, ce qu\'il faut faire, qui appeler', c: L => !!L.msg.sent },
    TRACE(6),
  ],
  hints: [
    'Le brouillon de procédure contient une étape à retirer et des étapes dans le désordre. Demande-toi : si quelqu\'un le suit à la lettre, à 8 h, sans toi, que va-t-il se passer ?',
    'Le contrôle d\'une étape doit se voir : un état, un code, une étiquette. Le point de non-retour est l\'étape qui efface le disque. Le retour arrière commence par un signal que tout le monde reconnaît.',
    'Pour le guide, imagine Théo devant l\'écran : quel bouton, écrit comment, et que se passe-t-il ensuite ? Relis ses trois appels. Pour la formation, regarde les congés et les repos : deux personnes au plus par séance.',
    'Étapes : prérequis, prévenir, groupe et image, déployer (point de non-retour), code de retour, contrôle, rendre le poste. Contrôles : trois cases cochées ; utilisateur vu ; bonne image et bon groupe ; tâche active au bon nom ; code 0 ou 3010 ; étiquette sortie ; ticket complet. Aide du guide : « Lis le message à l\'écran, note le numéro de la commande, puis appelle le 4100. » Formation : Sonia ou Marie avec Théo le 8, Julien avec l\'autre le 12. Le message dit la date, ce qui remplace le cahier, d\'enregistrer ses fichiers, et le 4100.',
  ],
  solutionSteps: [
    '« Procédure » : retire « Demander son mot de passe… ». Mets dans l\'ordre : prérequis, prévenir, groupe et image, déployer, code de retour, contrôler, rendre le poste. Choisis pour chacune le contrôle qui se voit.',
    'Point de non-retour : « Lancer la tâche Déployer ». Retour arrière : vente bloquée ou Comptoir fermé 30 minutes avant l\'ouverture ; snapin « Retirer Comptoir » ; ancien PC gardé à l\'atelier. « Publier ».',
    '« Guide des vendeurs » : icône orange, numéro entier et Entrée, « Imprimer l\'étiquette » à gauche du comptoir, pièce d\'identité puis « Remise au client ». Aide : lire le message, noter le numéro, appeler le 4100. « Faire essayer Théo ».',
    '« Accompagnement » : Sonia et Théo le 8 juillet, Marie et Julien le 12. Atelier de 45 minutes. Coche présence, référente, guide imprimé, rubrique 4100, questionnaire.',
    'Message : « Entre le 9 et le 13 juillet, l\'application Comptoir remplace le cahier des commandes. La veille, enregistrez vos fichiers et laissez le poste allumé. Une question ? 4100. » Envoie.',
    TR_STEP,
  ],
  solve: L => X.SOL[6](L),
},
// ===================================================================== 7
{ id: 'btsdeploy-7', n: 7, title: 'Trois matinées', level: 'Avancé', mins: 45, routers: {}, consoles, firstWindow: 'c:rec', route: 'vagues', droute: 'hotes', pc: 'AUR-CAI-01',
  brief: `<p>Jeudi 8 juillet. Il reste cinq machines : deux caisses et trois postes. La boutique ouvre à 10 h, et les soldes continuent.</p>
<ul><li>Place les cinq machines dans des <b>vagues</b>, en respectant les règles de Sonia et la remarque de Quentin.</li><li>Coche la liste de départ, puis commence la première vague.</li><li>Installe depuis le serveur. Attention : sur une caisse, on n'envoie <b>que le logiciel</b>.</li><li>Fais le point de contrôle après chaque vague. S'il se passe quelque chose, applique ta procédure.</li><li>À la fin, les huit postes de la boutique ont la même version.</li></ul>`,
  objectives: [
    { t: 'Vagues planifiées selon les règles de la boutique, liste de départ complète', c: L => L.vg.go && !X.vgIssues(L).length },
    { t: 'Retour arrière décidé et vérifié sur la caisse en panne', c: L => !!L.vg.back },
    { t: 'L\'anomalie de la caisse est signalée à la bonne personne, corrigée et vérifiée', c: L => { const a = X.anOf(L, 'T9'); return !!a && X.anQual(a) && a.st === 'fer'; } },
    { t: 'Comptoir 2.4.2 essayé sur PC-TEST02 dans les conditions réelles, avec une imprimante de tickets', c: L => X.campOk(L, 'cor') },
    { t: 'Les trois points de contrôle sont passés, les caisses enregistrent toujours', c: L => !!L.vg.end && X.CAIS.every(id => !!L.pcs[id].apps.caisse) },
    { t: 'Les huit postes de la boutique ont Comptoir 2.4.2', c: L => X.BTQ.concat(X.CAIS).every(id => X.pcOk(L, id, '2.4.2')) },
    { t: 'La procédure a une nouvelle version, avec le contrôle qui manquait', c: L => L.proc.hist.some(h => h.v !== '1.0' && /(caisse|ticket|imprim)/.test(X.util.norm(h.t))) },
    TRACE(7),
  ],
  hints: [
    'Relis les deux documents. Trois jours seulement sont possibles. Une seule caisse par matinée, et la première dès la première vague : c\'est elle qui peut te surprendre.',
    'Pour les postes : image WIN11-BOUTIQUE, snapin d\'installation, puis « Déployer ». Pour une caisse : sa fiche, « Tâches », « Un seul snapin ». Un groupe par vague évite d\'effacer par erreur un poste du pilote.',
    'Après l\'alerte : arrête, retire Comptoir de la caisse avec ton second snapin, puis « Vérifier la caisse ». Ouvre l\'anomalie T9, bloquante, pour Ondalis. La version 2.4.2 arrive : change le fichier du snapin et essaie-la sur PC-TEST02, <b>avec</b> l\'imprimante de tickets de l\'atelier.',
    'Vendredi 9 : AUR-CAI-01 et AUR-BTQ-04. Lundi 12 : AUR-BTQ-05 et 06. Mardi 13 : AUR-CAI-02. Sur PC-TEST02 : branche l\'imprimante, envoie le snapin 2.4.2, cherche CMD-1042, imprime, enregistre une vente. Note T3, T5 et T9 dans « Campagnes », ferme l\'anomalie, puis « Reprendre les vagues ». Renvoie le snapin aux postes restés en 2.4.1, pilote compris. Termine par « Nouvelle version » de la procédure : une vente d\'essai et son ticket sur chaque caisse. C\'est ainsi qu\'une panne devient une règle.',
  ],
  solutionSteps: [
    '« Vagues » : CAI-01 et BTQ-04 le 9 juillet, BTQ-05 et BTQ-06 le 12, CAI-02 le 13. Coche les quatre premières lignes de la liste, puis « Commencer la vague ».',
    'Déploiement : hôte AUR-BTQ-04, image WIN11-BOUTIQUE, groupe avec « Installer Comptoir », « Déployer ». Hôte AUR-CAI-01, « Un seul snapin » : « Installer Comptoir ». Puis « Point de contrôle ».',
    'Alerte : « Arrêter et revenir en arrière ». Hôte AUR-CAI-01, « Un seul snapin » : « Retirer Comptoir ». Puis « Vérifier la caisse ».',
    'Anomalie T9 : bloquante, Ondalis. Demande la correction : Comptoir 2.4.2 arrive.',
    'Snapin « Installer Comptoir » : fichier Comptoir-2.4.2.msi. Postes, PC-TEST02 : branche l\'imprimante de tickets. Envoie le snapin, cherche CMD-1042, imprime, enregistre une vente. Campagne « Correction » : T3, T5, T9 en succès. Ferme l\'anomalie, « Reprendre les vagues ».',
    'Envoie le snapin à AUR-CAI-01 et AUR-BTQ-04, point de contrôle. Même chose pour les deux vagues suivantes. Puis envoie-le aux trois postes du pilote.',
    '« Procédure », « Nouvelle version » : sur une caisse, enregistrer une vente d\'essai et vérifier que le ticket sort.',
    TR_STEP,
  ],
  solve: L => X.SOL[7](L),
},
// ===================================================================== 8
{ id: 'btsdeploy-8', n: 8, title: 'La billetterie, de A à Z', level: 'Avancé', mins: 50, routers: {}, consoles, firstWindow: 'c:rec', route: 'home', droute: 'hotes', pc: 'AUR-BIL-03',
  brief: `<p>Lundi 19 juillet. Lina veut le même service à la <b>billetterie</b>. Karim : « Cette fois, tu mènes tout, du premier démarrage au bilan. Appelle-moi si ça brûle. »</p>
<p>Quatre PC neufs, un technicien pressé qui a commencé sans finir, une autre imprimante, d'autres numéros. Lis les documents, puis décide de l'ordre.</p>
<ul><li>Installe les quatre postes, avec le bon nom et les bons réglages.</li><li>Fais exécuter la recette par Lina, puis fais-la signer.</li><li>Adapte la procédure, le guide et la formation.</li><li>Mesure la satisfaction une semaine après, réponds à la remarque reçue, et envoie ton bilan à Karim.</li></ul>`,
  objectives: [
    { t: 'Les quatre postes sont enregistrés sous le nom de leur étiquette, avec l\'image WIN11-BOUTIQUE', c: L => X.BIL.every(id => { const h = X.hostOf(L, id), i = img(L); return !!h && !!i && h.name === id && h.img === i.id; }) },
    { t: 'Les quatre postes démarrent Windows 11, dans le domaine, chacun avec son nom', c: L => X.BIL.every(id => { const p = L.pcs[id]; return p.on && p.scr === 'win' && p.os === 'Windows 11' && p.name === id && p.dom; }) },
    { t: 'Comptoir 2.4.2 est installé, réglé pour la billetterie', c: L => X.BIL.every(id => X.pcOk(L, id, '2.4.2', 'BILLETTERIE')) },
    { t: 'Recette réussie, exécutée et signée par Lina', c: L => X.campOk(L, 'bil') && !!L.pv.bil },
    { t: 'Procédure, guide et formation adaptés à la billetterie', c: L => L.proc.hist.some(h => /(billetterie|site|bil)/.test(X.util.norm(h.t))) && X.gbilOk(L) && X.formBilOk(L) },
    { t: 'Satisfaction mesurée une semaine après, et la remarque d\'Aya traitée', c: L => L.sat.sent && L.sat.act !== '' && X.SAT[+L.sat.act][1] },
    { t: 'Bilan envoyé à Karim : des faits, un problème et sa réponse, une amélioration', c: L => !!L.bil.sent },
    TRACE(8),
  ],
  hints: [
    'Commence par comparer le bon de livraison et la liste des hôtes. Trois postes portent leur adresse MAC comme nom et une vieille image. Le quatrième n\'est pas dans la liste : va voir son écran dans « Postes ».',
    'AUR-BIL-03 cherche Windows sur un disque vide au lieu de demander au réseau. Ses « Réglages UEFI » contiennent l\'ordre de démarrage. Une fois sur le menu du serveur, enregistre-le avec son nom.',
    'La billetterie a sa propre imprimante : la notice d\'Ondalis donne la propriété qui la choisit. Il faut donc un second snapin, sans toucher à celui de la boutique. Un groupe « Billetterie » rassemble tout.',
    'BIL-03 : réseau en premier, redémarre, « Registration », « Full Registration », AUR-BIL-03. Renomme les trois autres d\'après leur MAC. Snapin : <code>/qn /norestart SERVEUR=retrait.aurora.local SITE=BILLETTERIE</code>, fichier 2.4.2. Groupe : quatre hôtes, ce snapin, image WIN11-BOUTIQUE, « Multicast ». Lina exécute T5, T3, T6, T7 et T8, puis signe. Procédure, nouvelle version : SITE=BILLETTERIE. Guide : BIL-2077, près du guichet 2. Formation : Lucas mardi 20, Aya jeudi 22. Questionnaire, puis « Annuler une remise » dans le guide. Le bilan cite des chiffres : 12 postes, 13 points sur 15.',
  ],
  solutionSteps: [
    'Postes, AUR-BIL-03 : « Réglages UEFI », réseau en premier, redémarre. Menu : « Registration », « Full Registration », nom AUR-BIL-03.',
    'Déploiement, « Hôtes » : renomme les trois autres selon le bon de livraison (…41 : 01, …42 : 02, …44 : 04).',
    '« Snapins » : « Installer Comptoir (billetterie) », Comptoir-2.4.2.msi, <code>/i</code>, <code>/qn /norestart SERVEUR=retrait.aurora.local SITE=BILLETTERIE</code>.',
    '« Groupes » : « Billetterie », quatre hôtes, ce snapin, image WIN11-BOUTIQUE pour tous, puis « Multicast ».',
    'Recette, « Campagnes », « Acceptation, billetterie » : cinq tests exécutés par Lina, en succès. « Pilote et décision » : signature de Lina.',
    '« Procédure » : nouvelle version, propriété SITE=BILLETTERIE. « Guide » : BIL-2077, près du guichet 2. « Accompagnement » : Lucas le 20, Aya le 22.',
    '« Satisfaction et bilan » : envoie le questionnaire, ajoute « Annuler une remise » au guide, écris le bilan avec des chiffres et envoie-le.',
    TR_STEP,
  ],
  solve: L => X.SOL[8](L),
},
];
})(typeof window !== 'undefined' ? window : globalThis);

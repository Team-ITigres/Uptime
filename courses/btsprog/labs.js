/* Uptime — cours BTSPROG : les huit missions.
   Un objectif exécute le programme de l'apprenant (api.probe) avec des saisies ou des données choisies : c'est le comportement qui compte,
   pas la façon de l'écrire. Chaque mission se termine par une trace dans ~/portfolio. */
(function (G) {
'use strict';
const X = G.BPG;
const PC = X.HOST, H = f => X.HOME + '/' + f;
const lines = s => s.replace(/\n$/, '').split('\n').map(l => l.trimEnd());
const last = s => { const l = lines(s).filter(x => x.trim()); return l[l.length - 1] || ''; };
const flat = s => s.replace(/[  ]/g, ' ');
const near = (a, b) => typeof a === 'number' && Math.abs(a - b) < 0.006;
const base = (L, f) => L.base[H(f)];
const same = (L, f, g) => L.fs[H(f)] === base(L, g);
const broke = (L, api, f) => L.ev.some(e => e.k === 'run' && e.f === H(f) && e.h === X.hsh(base(L, f)));
const final = (L, api, f) => { const h = api.now(L, f); return h >= 0 && L.ev.some(e => e.k === 'run' && e.f === H(f) && e.h === h && e.code === 0); };
const trace = n => ({ t: `Portfolio : la trace de la mission est complète (portfolio/mission-${n}.txt)`, c: (L, api) => api.trace(L, n) });
const doc = (f, s) => `cat > ${f} <<'FIN'\n${s.replace(/\n$/, '')}\nFIN`;
const note = (n, t, a, b, c) => doc(`~/portfolio/mission-${n}.txt`, `Mission ${n} : ${t}\nCe que j'ai fait : ${a}\nPourquoi : ${b}\nComment je l'ai vérifié : ${c}`);
const viaTerm = o => Object.assign(o, { solve: (L, api) => { api.sh(L, o.solution[PC]); if (o.after) o.after(L, api); } });

const LABS = [];

// =================================================================== 1
const M1 = `# Panneau de l'accueil, écrit par Salma
message = "Bienvenue chez Auroa"
etage = 1
print(message)
print("Service informatique : étage", etage)
`;
const M1F = `# Panneau de l'accueil, écrit par Salma, mis à jour en janvier
message = "Bienvenue chez Aurora"
etage = 2
horaires = "8 h 30 à 18 h"
print(message)
print("Service informatique : étage", etage)
print("Ouvert de", horaires)
`;
LABS.push(viaTerm({
  id: 'btsprog-1', n: 1, title: 'Le panneau de l\'accueil', level: 'Fondation', mins: 15, routers: { [PC]: {} }, consoles: ['ide', 'pf'], firstWindow: 'c:ide',
  world: { open: ['scripts/bonjour.py', 'scripts/accueil.py'], fs: { 'scripts/bonjour.py': '# Mon premier programme\nprint("Bonjour")\nprint("Je suis le nouvel alternant du service informatique")\n', 'scripts/accueil.py': M1 } },
  brief: `<p>À l'entrée, un petit écran affiche trois informations. Le programme s'appelle <code>accueil.py</code>. Léa a relevé deux erreurs et une demande :</p>
<ul><li>le nom de l'entreprise est mal écrit : il manque une lettre à <b>Aurora</b> ;</li><li>le service a déménagé à l'étage <b>2</b> ;</li><li>il faut ajouter une ligne : <code>Ouvert de 8 h 30 à 18 h</code>.</li></ul>
<p><b>Dans l'éditeur</b> : clique l'onglet <code>accueil.py</code>, puis le bouton vert pour voir l'état actuel. Corrige, puis exécute à nouveau. L'éditeur enregistre tout seul quand tu exécutes.</p>
<p>Range les horaires dans une variable nommée <code>horaires</code>. Pour finir, remplis la fenêtre <b>Portfolio</b>.</p><p>Rien ne peut casser : le bouton « Réinitialiser », en haut, remet tout à neuf.</p>`,
  objectives: [
    { t: 'Le programme accueil.py a été lancé tel quel, pour voir l\'état de départ', c: (L, api) => broke(L, api, 'scripts/accueil.py') },
    { t: 'La variable message contient « Bienvenue chez Aurora »', c: (L, api) => api.probe(L, 'scripts/accueil.py').vars.message === 'Bienvenue chez Aurora' },
    { t: 'La variable etage contient le nombre 2', c: (L, api) => api.probe(L, 'scripts/accueil.py').vars.etage === 2 },
    { t: 'Une variable horaires contient « 8 h 30 à 18 h »', c: (L, api) => flat(String(api.probe(L, 'scripts/accueil.py').vars.horaires || '')).trim() === '8 h 30 à 18 h' },
    { t: 'L\'écran affiche les trois lignes, dont « Ouvert de 8 h 30 à 18 h »', c: (L, api) => { const o = lines(flat(api.probe(L, 'scripts/accueil.py').out)); return o.includes('Bienvenue chez Aurora') && o.some(l => /étage 2$/.test(l)) && o.includes('Ouvert de 8 h 30 à 18 h'); } },
    { t: 'La version corrigée a été exécutée sans erreur', c: (L, api) => api.now(L, 'scripts/accueil.py') !== X.hsh(M1) && final(L, api, 'scripts/accueil.py') },
    trace(1),
  ],
  hints: [
    'Une variable, c\'est un nom à gauche du signe <code>=</code> et une valeur à droite. Pour changer ce qui s\'affiche, change la valeur : lignes 2 et 3.',
    'Les horaires sont un texte : ils vont entre guillemets. Crée la variable avant de l\'afficher, par exemple sous <code>etage = 2</code>.',
    'Pour afficher deux morceaux, sépare-les par une virgule : <code>print("Ouvert de", horaires)</code>. print ajoute l\'espace entre les deux.',
    'Les deux lignes à ajouter : <code>horaires = "8 h 30 à 18 h"</code> range le texte sous le nom <code>horaires</code>, puis <code>print("Ouvert de", horaires)</code> l\'affiche. Exécute avec le bouton vert, puis ouvre la fenêtre Portfolio et écris une phrase complète dans chaque case.',
  ],
  solutionSteps: ['Dans l\'éditeur, onglet accueil.py : bouton vert « Exécuter le script courant ».', 'Ligne 2 : écris « Bienvenue chez Aurora ». Ligne 3 : remplace 1 par 2.', 'Ajoute horaires = "8 h 30 à 18 h", puis, à la fin, print("Ouvert de", horaires).', 'Exécute de nouveau, puis remplis les trois cases de la fenêtre Portfolio et enregistre.', 'Même travail au terminal : les commandes ci-dessous réécrivent le fichier d\'un bloc.'],
  solution: { [PC]: `cd scripts
ls
cat -n accueil.py
python3 accueil.py
${doc('accueil.py', M1F)}
python3 accueil.py
${note(1, 'Le panneau de l\'accueil', 'J\'ai corrigé le nom de l\'entreprise et l\'étage, puis ajouté les horaires.', 'L\'écran de l\'accueil donnait un mauvais étage aux visiteurs.', 'J\'ai exécuté le programme avant et après : les trois lignes sont justes.')}
cat ~/portfolio/mission-1.txt` },
}));

// =================================================================== 2
const BADGE = `# Badge d'un visiteur
nom = "Julie Perrin
service = "Boutique"
print("Visiteur :", nom)
print("Service :", service)
`;
const STOCK = `# Stock de ballons
quantite = 48
cartons = 4
print("Ballons en stock :", quantité)
print("Par carton :", quantite / cartons)
`;
const PRIX = `# Prix d'une commande de maillots
prix = input("Prix d'un maillot ? ")
nombre = input("Combien ? ")
total = prix * nombre
print("Total :", total, "euros")
`;
const PRIXF = `# Prix d'une commande de maillots
prix = float(input("Prix d'un maillot ? "))
nombre = int(input("Combien ? "))
total = prix * nombre
print("Total :", total, "euros")
`;
LABS.push(viaTerm({
  id: 'btsprog-2', n: 2, title: 'Trois programmes en panne', level: 'Fondation', mins: 20, routers: { [PC]: {} }, consoles: ['ide', 'pf'], firstWindow: 't:' + PC,
  world: { open: ['scripts/badge.py', 'scripts/stock.py', 'scripts/prix.py'], fs: { 'scripts/badge.py': BADGE, 'scripts/stock.py': STOCK, 'scripts/prix.py': PRIX } },
  brief: `<p>Salma, l'ancienne alternante, a laissé trois petits programmes. Depuis une modification trop rapide, plus aucun ne marche. Ils sont dans le dossier <code>scripts</code>.</p>
<ul><li><code>badge.py</code> affiche le badge d'un visiteur ;</li><li><code>stock.py</code> affiche le stock de ballons et le nombre par carton ;</li><li><code>prix.py</code> demande un prix et une quantité, puis affiche le total.</li></ul>
<p>Pour chacun : <b>lance-le, lis la dernière ligne du message, va à la ligne citée, corrige, relance</b>. Une seule erreur par programme.</p>
<p>Avant de toucher à <code>prix.py</code>, garde une copie sous le nom <code>prix.bak</code> : <code>cp prix.py prix.bak</code>.</p>`,
  objectives: [
    { t: 'Les trois programmes ont été lancés en panne, pour lire leur message', c: (L, api) => ['badge', 'stock', 'prix'].every(f => L.ev.some(e => e.k === 'run' && e.f === H(`scripts/${f}.py`) && e.code === 1)) },
    { t: 'badge.py affiche le visiteur et son service', c: (L, api) => { const r = api.probe(L, 'scripts/badge.py'); return !r.code && lines(r.out).includes('Visiteur : Julie Perrin') && lines(r.out).includes('Service : Boutique'); } },
    { t: 'stock.py affiche 48 ballons et 12.0 par carton', c: (L, api) => { const r = api.probe(L, 'scripts/stock.py'); return !r.code && /en stock : 48$/m.test(r.out) && /carton : 12(\.0)?$/m.test(r.out); } },
    { t: 'Une copie du prix.py d\'origine existe sous le nom prix.bak', c: L => same(L, 'scripts/prix.bak', 'scripts/prix.py') },
    { t: 'prix.py calcule juste, y compris avec un prix à virgule (19.9 et 2 donnent 39.8)', c: (L, api) => [[['25', '3'], 75], [['19.9', '2'], 39.8], [['8.5', '10'], 85]].every(([i, v]) => { const r = api.probe(L, 'scripts/prix.py', { in: i }); const m = /Total : ([\d.]+) euros/.exec(r.out); return !r.code && !!m && near(+m[1], v); }) },
    { t: 'Chaque programme corrigé a été relancé sans erreur', c: (L, api) => ['badge', 'stock', 'prix'].every(f => final(L, api, `scripts/${f}.py`)) },
    trace(2),
  ],
  hints: [
    'Commence par <code>cd scripts</code>, puis <code>python3 badge.py</code>. La <b>dernière</b> ligne dit ce qui ne va pas ; au-dessus, <code>line</code> donne le numéro.',
    '<code>badge.py</code> : un texte ouvert doit être refermé par le même guillemet. <code>stock.py</code> : compare lettre par lettre les noms de la ligne 2 et de la ligne 4.',
    '<code>prix.py</code> : <code>input()</code> renvoie toujours un texte, même si on tape 25. Il faut le convertir avant de multiplier : <code>float()</code> pour un prix, <code>int()</code> pour un nombre d\'articles.',
    'Pour prix.py, les lignes 2 et 3 deviennent <code>prix = float(input("Prix d\'un maillot ? "))</code> et <code>nombre = int(input("Combien ? "))</code> : la réponse passe d\'abord par input, puis est convertie. Édite avec <code>nano prix.py</code> ou dans l\'éditeur, puis relance avec <code>python3 prix.py</code>.',
  ],
  solutionSteps: ['Lance chaque programme et lis la dernière ligne du message.', 'badge.py, ligne 2 : ajoute le guillemet manquant après Perrin.', 'stock.py, ligne 4 : écris quantite, sans accent, comme à la ligne 2.', 'Copie prix.py sous le nom prix.bak, puis ajoute float() et int() autour des deux input().', 'Relance les trois programmes, puis remplis le portfolio.'],
  solution: { [PC]: `cd scripts
python3 badge.py
${doc('badge.py', BADGE.replace('Perrin\n', 'Perrin"\n'))}
python3 badge.py
python3 stock.py
grep -n quantit stock.py
${doc('stock.py', STOCK.replace('quantité', 'quantite'))}
python3 stock.py
cp prix.py prix.bak
python3 prix.py
25
3
${doc('prix.py', PRIXF)}
python3 prix.py
19.9
2
diff prix.bak prix.py
${note(2, 'Trois programmes en panne', 'J\'ai réparé un guillemet oublié, un nom mal écrit et un prix lu comme un texte.', 'Les trois programmes du service s\'arrêtaient sur une erreur.', 'J\'ai relancé chaque programme et comparé 19.9 x 2 avec la calculatrice : 39.8.')}` },
}));

// =================================================================== 3
const DISQUE = `# Alerte disque : dit si l'espace libre suffit
libre = float(input("Espace libre en Go ? "))
if libre < 5:
    print("Critique")
elif libre < 20:
    print("À surveiller")
else:
    print("Normal")
`;
const say3 = v => (L, api) => { const r = api.probe(L, 'scripts/disque.py', { in: [v] }); return r.code ? '' : last(r.out).trim(); };
LABS.push(viaTerm({
  id: 'btsprog-3', n: 3, title: 'L\'alerte disque', level: 'Fondation', mins: 25, routers: { [PC]: {} }, consoles: ['ide', 'glpi', 'essais', 'pf'], firstWindow: 'c:glpi',
  world: { open: [], essai: 'scripts/disque.py', tickets: [
    { id: 2041, titre: 'Un petit outil pour savoir si un disque est trop plein', type: 'Demande', dem: 'hugo', serv: 'Centre de services', cat: 'Applications métier > Programmes internes', urg: 2, imp: 3, date: Date.UTC(2027, 0, 4, 8, 42), app: 'scripts/disque.py', desc: '<p>Salut ! Au téléphone, on me donne l\'espace libre du disque, et chacun de nous répond autre chose. Peux-tu nous faire un petit programme <b>disque.py</b> ?</p><p>Il demande <b>« Espace libre en Go ? »</b> et répond un seul mot ou groupe de mots :</p><ul><li>moins de 5 Go : <b>Critique</b></li><li>de 5 à moins de 20 Go : <b>À surveiller</b></li><li>20 Go ou plus : <b>Normal</b></li></ul><p>On peut me donner des nombres à virgule, comme 4.5. Merci !</p>' },
    { id: 2038, titre: 'Souris qui double-clique toute seule', dem: 'thomas', serv: 'Commercial', cat: 'Poste de travail', urg: 2, imp: 1, st: 'done', tech: 'lea', date: Date.UTC(2026, 11, 30, 14, 10), desc: '<p>La souris ouvre deux fois chaque dossier.</p>', tl: [{ k: 'sol', by: 'lea', at: Date.UTC(2026, 11, 30, 15, 0), txt: 'Souris remplacée. Rien d\'autre à faire de ton côté.' }] },
  ] },
  brief: `<p>Hugo a ouvert une demande : le ticket <b>2041</b>. Lis-le dans la fenêtre <b>Centre de services</b> et attribue-le-toi.</p>
<p>Écris ensuite le programme <code>scripts/disque.py</code>. Il n'existe pas encore : dans l'éditeur, « Nouveau », puis « Enregistrer sous… » dans le dossier <code>scripts</code>.</p>
<p>Les erreurs se cachent aux <b>limites</b>. Essaie donc 5 et 20 toi-même, pas seulement 3 et 100. La fenêtre <b>Cahier d'essais</b> peut garder ces essais.</p>
<p>Réponds enfin à Hugo dans le ticket, avec <b>« Ajouter une solution »</b> : ce que fait l'outil et comment s'en servir, sans mot de programmeur.</p>`,
  objectives: [
    { t: 'Le ticket 2041 t\'est attribué', c: (L, api) => api.tk(L, 2041).tech === 'moi' },
    { t: 'Moins de 5 Go : le programme répond « Critique » (0 ; 4.5 ; 4.99)', c: (L, api) => ['0', '4.5', '4.99'].every(v => say3(v)(L, api) === 'Critique') },
    { t: 'De 5 à moins de 20 Go : « À surveiller » (5 ; 12 ; 19.9)', c: (L, api) => ['5', '12', '19.9'].every(v => say3(v)(L, api) === 'À surveiller') },
    { t: '20 Go ou plus : « Normal » (20 ; 250)', c: (L, api) => ['20', '250'].every(v => say3(v)(L, api) === 'Normal') },
    { t: 'Tu as essayé toi-même les deux limites, 5 et 20', c: L => ['5', '20'].every(v => L.ev.some(e => e.k === 'run' && e.f === H('scripts/disque.py') && e.code === 0 && (e.in || []).some(x => parseFloat(x) === +v)) || (L.essais || []).some(x => x.last && x.last.ok && parseFloat(x.in) === +v)) },
    { t: 'Le ticket est résolu, avec une réponse que Hugo comprend sans être programmeur', c: (L, api) => { const t = api.tk(L, 2041), s = t.tl.filter(m => m.k === 'sol').pop(); return t.st === 'done' && !!s && s.txt.trim().length >= 40 && !api.jargon(s.txt); } },
    trace(3),
  ],
  hints: [
    'Trois réponses possibles, donc trois branches : <code>if</code>, <code>elif</code>, <code>else</code>. Écris d\'abord la question avec <code>float(input("Espace libre en Go ? "))</code>.',
    'La première condition vraie gagne. Commence par la plus petite valeur : si <code>libre &lt; 5</code> est faux, tu sais déjà qu\'il y a au moins 5 Go.',
    '« Moins de 5 » s\'écrit <code>libre &lt; 5</code> : 5 n\'est pas compris. Chaque ligne <code>if</code>, <code>elif</code>, <code>else</code> finit par deux-points, et la réponse est décalée de quatre espaces.',
    'Le cœur du programme : <code>if libre &lt; 5:</code>, <code>elif libre &lt; 20:</code>, <code>else:</code>, avec un <code>print</code> décalé sous chacun. elif n\'est lu que si le premier test est faux : il couvre donc de 5 à moins de 20. Dans le ticket, bouton « Ajouter une solution ». Remplace le nom du fichier par « l\'outil disque ».',
  ],
  solutionSteps: ['Centre de services, ticket 2041 : « S\'attribuer le ticket ».', 'Éditeur : « Nouveau », écris le programme, puis « Enregistrer sous… » disque.py dans le dossier scripts.', 'Exécute-le avec 5, puis avec 20, puis avec 4.5.', 'Ticket 2041 : « Ajouter une solution », en trois phrases simples.', 'Fenêtre Portfolio : remplis les trois cases.'],
  solution: { [PC]: `cd scripts
${doc('disque.py', DISQUE)}
python3 disque.py
4.5
python3 disque.py
5
python3 disque.py
20
python3 disque.py
19.9
${note(3, 'L\'alerte disque', 'J\'ai écrit un outil qui classe l\'espace libre d\'un disque en trois niveaux.', 'Au téléphone, chaque technicien donnait un avis différent.', 'J\'ai essayé 4.5, 5, 19.9 et 20 Go : les deux limites sont justes.')}` },
  after: (L, api) => { const t = api.tk(L, 2041); api.TK.take(L, t); api.TK.post(L, t, 'sol', 'Bonjour Hugo, l\'outil est prêt sur le poste de l\'atelier. Donne-lui l\'espace libre en Go : il répond Critique, À surveiller ou Normal, avec tes seuils de 5 et 20 Go. Tu peux t\'en servir dès maintenant.'); },
}));

// =================================================================== 4
const CAISSE = `# Caisse de la boutique
# Taper 0 pour terminer
total = 0
prix = float(input("Prix ? "))
while prix != 0:
    total = prix
    print("Sous-total :", total)
print("Total :", total, "euros")
`;
const CAISSEF = `# Caisse de la boutique
# Taper 0 pour terminer
total = 0
articles = 0
prix = float(input("Prix ? "))
while prix != 0:
    total = total + prix
    articles = articles + 1
    print("Sous-total :", total)
    prix = float(input("Prix ? "))
print("Articles :", articles)
print("Total :", total, "euros")
`;
const caisse = (L, api, i) => { const r = api.probe(L, 'scripts/caisse.py', { in: i }), t = /Total : ([\d.]+) euros/.exec(r.out), n = /Articles : (\d+)/.exec(r.out); return { ok: !r.code, t: t ? +t[1] : NaN, n: n ? +n[1] : NaN }; };
const PCS = Array.from({ length: 12 }, (_, i) => 'PC-' + String(i + 1).padStart(2, '0'));
LABS.push(viaTerm({
  id: 'btsprog-4', n: 4, title: 'La caisse qui ne s\'arrête jamais', level: 'Intermédiaire', mins: 25, routers: { [PC]: {} }, consoles: ['ide', 'essais', 'pf'], firstWindow: 't:' + PC,
  world: { open: ['scripts/caisse.py', 'scripts/boucle.py'], essai: 'scripts/caisse.py', fs: { 'scripts/caisse.py': CAISSE, 'scripts/boucle.py': '# Trois ventes à additionner\ntotal = 0\nfor prix in [10, 5, 8]:\n    total = total + prix\nprint("Total :", total)\n' } },
  brief: `<p>Marie, à la boutique : « J'ai tapé un prix, et l'écran s'est mis à défiler tout seul. J'ai dû éteindre. »</p>
<p>Le programme <code>scripts/caisse.py</code> doit demander des prix, un par un, jusqu'à ce qu'on tape <b>0</b>. Il affiche ensuite le total.</p>
<ol><li><b>Reproduis</b> la panne avec un prix de 10. Le simulateur interrompt le programme à ta place.</li><li>Répare : la caisse doit s'arrêter, et <b>additionner tous</b> les prix.</li><li>Marie demande une ligne de plus, avant le total : <code>Articles : 3</code>.</li></ol>
<p>Hugo a aussi besoin de douze étiquettes. Écris <code>scripts/etiquettes.py</code>, qui affiche de <code>PC-01</code> à <code>PC-12</code>, un par ligne, avec une boucle.</p>`,
  objectives: [
    { t: 'La panne est reproduite : la caisse d\'origine a tourné sans fin', c: L => L.ev.some(e => e.k === 'run' && e.f === H('scripts/caisse.py') && /loop|flood/.test(e.err)) },
    { t: 'La caisse s\'arrête et additionne : 10, 5.5 puis 0 donnent 15.5', c: (L, api) => { const a = caisse(L, api, ['10', '5.5', '0']); return a.ok && near(a.t, 15.5); } },
    { t: 'Le total reste juste avec d\'autres prix (4, 4, 4, 20)', c: (L, api) => { const a = caisse(L, api, ['4', '4', '4', '20', '0']); return a.ok && near(a.t, 32); } },
    { t: 'Le nombre d\'articles est affiché, et juste', c: (L, api) => caisse(L, api, ['10', '5.5', '0']).n === 2 && caisse(L, api, ['4', '4', '4', '20', '0']).n === 4 },
    { t: 'Une caisse vide (0 tout de suite) affiche 0 article et un total de 0', c: (L, api) => { const a = caisse(L, api, ['0']); return a.ok && a.n === 0 && a.t === 0; } },
    { t: 'etiquettes.py affiche exactement les douze étiquettes, de PC-01 à PC-12', c: (L, api) => { const r = api.probe(L, 'scripts/etiquettes.py'); return !r.code && lines(r.out).join() === PCS.join(); } },
    { t: 'etiquettes.py utilise une boucle, au lieu de douze lignes d\'affichage', c: (L, api) => api.has(L, 'scripts/etiquettes.py', n => n.k === 'for' || n.k === 'while') },
    trace(4),
  ],
  hints: [
    'Une boucle <code>while</code> s\'arrête quand sa condition devient fausse. Ici, la condition parle de <code>prix</code>. Dans la boucle, qui change <code>prix</code> ?',
    'Il manque une question à la fin de la boucle : <code>prix = float(input("Prix ? "))</code>, décalée comme les autres lignes du bloc. Quant à <code>total = prix</code>, relis : l\'ancien total est perdu à chaque tour.',
    'Le compteur se construit comme le total : il part de 0 avant la boucle, et grandit de 1 à chaque tour. Affiche-le après la boucle, donc sans décalage.',
    'Dans la boucle : <code>total = total + prix</code> garde l\'ancien total et ajoute le prix, <code>articles = articles + 1</code> compte. Pour les étiquettes : <code>for n in range(1, 13):</code> puis <code>    print(f"PC-{n:02d}")</code>. range s\'arrête avant 13, et <code>:02d</code> écrit le nombre sur deux chiffres.',
  ],
  solutionSteps: ['Terminal : python3 caisse.py, réponds 10 et lis le message.', 'Ajoute la question à la fin de la boucle, puis total = total + prix.', 'Ajoute le compteur articles : 0 avant la boucle, plus 1 dans la boucle, affichage après.', 'Écris etiquettes.py avec for et range(1, 13).', 'Essaie la caisse avec plusieurs prix, puis avec 0 tout de suite.'],
  solution: { [PC]: `cd scripts
python3 caisse.py
10
cp caisse.py caisse.bak
${doc('caisse.py', CAISSEF)}
python3 caisse.py
10
5.5
0
python3 caisse.py
0
${doc('etiquettes.py', '# Étiquettes des postes du stade\nfor n in range(1, 13):\n    print(f"PC-{n:02d}")')}
python3 etiquettes.py
python3 etiquettes.py | wc -l
${note(4, 'La caisse qui ne s\'arrête jamais', 'J\'ai réparé la boucle de la caisse et ajouté le nombre d\'articles.', 'La boutique ne pouvait plus encaisser : le programme tournait sans fin.', 'J\'ai essayé deux ventes de 10 et 5.5, puis une caisse vide.')}` },
}));

// =================================================================== 5
const PARC = `# Inventaire des postes du stade
postes = [
    {"nom": "PC-01", "lieu": "billetterie", "annee": 2019},
    {"nom": "PC-02", "lieu": "billetterie", "annee": 2024},
    {"nom": "PC-03", "lieu": "accueil", "annee": 2018},
    {"nom": "PC-04", "lieu": "boutique", "annee": 2023},
    {"nom": "PC-05", "lieu": "billetterie", "annee": 2020},
]

print("Postes :", len(postes))
`;
const PARCF = PARC + `
# Postes à remplacer : achetés avant 2021
a_remplacer = []
for poste in postes:
    if poste["annee"] < 2021:
        a_remplacer.append(poste["nom"])
print("À remplacer :", a_remplacer)

# Nombre de postes par lieu
par_lieu = {}
for poste in postes:
    lieu = poste["lieu"]
    par_lieu[lieu] = par_lieu.get(lieu, 0) + 1
for lieu, nombre in par_lieu.items():
    print(lieu, ":", nombre)
`;
const PIECES = `# Pièces en réserve
stock = {"écran": 3, "souris": 12, "clavier": 7}
piece = input("Quelle pièce ? ")
print(piece, ":", stock[piece])
`;
const ALT5 = { postes: [{ nom: 'X1', lieu: 'quai', annee: 2020 }, { nom: 'X2', lieu: 'quai', annee: 2021 }, { nom: 'X3', lieu: 'tribune', annee: 2010 }] };
LABS.push(viaTerm({
  id: 'btsprog-5', n: 5, title: 'L\'inventaire du stade', level: 'Intermédiaire', mins: 30, routers: { [PC]: {} }, consoles: ['ide', 'essais', 'pf'], firstWindow: 'c:ide',
  world: { open: ['scripts/inventaire.py', 'scripts/pieces.py'], essai: 'scripts/pieces.py', fs: { 'scripts/inventaire.py': PARC, 'scripts/pieces.py': PIECES } },
  brief: `<p>Karim prépare le budget. Il veut deux réponses sur les postes du stade. Le programme <code>scripts/inventaire.py</code> contient déjà la liste ; à toi d'écrire la suite.</p>
<ol><li>Une <b>liste</b> <code>a_remplacer</code> : les noms des postes achetés <b>avant 2021</b>. Affiche-la.</li><li>Un <b>dictionnaire</b> <code>par_lieu</code> : combien de postes à chaque lieu. Affiche une ligne par lieu.</li></ol>
<p>La liste changera chaque trimestre : ton programme doit rester juste avec d'autres postes. Ne recopie donc aucun résultat à la main.</p>
<p>Hugo signale aussi que <code>scripts/pieces.py</code> s'arrête dès qu'on demande une pièce absente de la réserve. Le programme doit alors répondre <b>0</b>. <code>${'Quelle pièce ?'}</code> câble donne <code>câble : 0</code>.</p>`,
  objectives: [
    { t: 'La liste a_remplacer contient PC-01, PC-03 et PC-05', c: (L, api) => (api.probe(L, 'scripts/inventaire.py').vars.a_remplacer || []).join() === 'PC-01,PC-03,PC-05' },
    { t: 'Le dictionnaire par_lieu compte 3 postes à la billetterie, 1 à l\'accueil, 1 à la boutique', c: (L, api) => { const p = api.probe(L, 'scripts/inventaire.py').vars.par_lieu || {}; return p.billetterie === 3 && p.accueil === 1 && p.boutique === 1 && Object.keys(p).length === 3; } },
    { t: 'Les deux résultats sont affichés', c: (L, api) => { const r = api.probe(L, 'scripts/inventaire.py'); return !r.code && /PC-01.*PC-03.*PC-05/s.test(r.out) && lines(r.out).some(l => /billetterie/.test(l) && /3/.test(l)) && lines(r.out).some(l => /accueil/.test(l) && /1/.test(l)); } },
    { t: 'Le programme reste juste avec une autre liste de postes', c: (L, api) => { const r = api.probe(L, 'scripts/inventaire.py', { set: ALT5 }), p = r.vars.par_lieu || {}; return !r.code && (r.vars.a_remplacer || []).join() === 'X1,X3' && p.quai === 2 && p.tribune === 1 && Object.keys(p).length === 2; } },
    { t: 'pieces.py : la panne a été reproduite avec une pièce absente', c: L => L.ev.some(e => e.k === 'run' && e.f === H('scripts/pieces.py') && e.err === 'KeyError') },
    { t: 'pieces.py répond 0 pour une pièce absente, et 3 pour « écran »', c: (L, api) => { const g = p => { const r = api.probe(L, 'scripts/pieces.py', { in: [p] }); return !r.code && last(r.out); }; return /câble : 0$/.test(g('câble') || '') && /écran : 3$/.test(g('écran') || ''); } },
    { t: 'Les deux programmes ont été exécutés sans erreur dans leur version finale', c: (L, api) => final(L, api, 'scripts/inventaire.py') && final(L, api, 'scripts/pieces.py') },
    trace(5),
  ],
  hints: [
    'Dans <code>for poste in postes:</code>, la variable <code>poste</code> est à chaque tour un dictionnaire. <code>poste["annee"]</code> donne son année.',
    'Pour la liste : pars d\'une liste vide avant la boucle, et ajoute avec <code>.append()</code> dans un <code>if</code>. « Avant 2021 » s\'écrit <code>&lt; 2021</code>.',
    'Pour compter par lieu : pars d\'un dictionnaire vide. La première fois qu\'un lieu se présente, sa clé n\'existe pas : <code>.get(lieu, 0)</code> donne alors 0. La même méthode répare <code>pieces.py</code>.',
    'Le comptage : <code>par_lieu[lieu] = par_lieu.get(lieu, 0) + 1</code> lit l\'ancien compte, ou 0, puis range ce compte augmenté de 1. Dans pieces.py, la dernière ligne devient <code>print(piece, ":", stock.get(piece, 0))</code>.',
  ],
  solutionSteps: ['inventaire.py : crée a_remplacer = [] puis parcours postes avec un if sur l\'année.', 'Crée par_lieu = {} puis compte avec .get(lieu, 0) + 1.', 'Affiche la liste, puis une ligne par lieu avec .items().', 'pieces.py : lance-le avec « câble », puis remplace stock[piece] par stock.get(piece, 0).', 'Exécute les deux versions finales et remplis le portfolio.'],
  solution: { [PC]: `cd scripts
head -n 5 inventaire.py
${doc('inventaire.py', PARCF)}
python3 inventaire.py
python3 pieces.py
câble
${doc('pieces.py', PIECES.replace('stock[piece]', 'stock.get(piece, 0)'))}
python3 pieces.py
câble
python3 pieces.py
écran
${note(5, 'L\'inventaire du stade', 'J\'ai écrit la liste des postes à remplacer et le compte par lieu, et réparé la recherche de pièces.', 'Karim prépare le budget et Hugo perdait la main sur une pièce absente.', 'J\'ai compté les 5 postes à la main, puis essayé câble et écran.')}` },
}));

// =================================================================== 6
const CAHIER6 = `Boîte à outils du centre de services : ce que Léa demande

prix_ttc(ht, taux=20)
    renvoie le prix toutes taxes comprises, arrondi à 2 décimales
    prix_ttc(50) vaut 60.0      prix_ttc(100, 5.5) vaut 105.5

nom_de_poste(numero)
    renvoie le nom d'un poste sur deux chiffres
    nom_de_poste(7) vaut "PC-07"      nom_de_poste(12) vaut "PC-12"

etat_disque(libre)
    renvoie "Critique" sous 5 Go, "À surveiller" sous 20 Go, sinon "Normal"

entete(titre)
    procédure : affiche le titre, puis une ligne de signes = de la même longueur
    ne renvoie rien

À la fin du fichier : au moins trois lignes assert.
`;
const OUTILS = `# Boîte à outils du centre de services
# À compléter : lire donnees/cahier.txt

def prix_ttc(ht, taux=20):
    print(ht * 1.2)

prix_ttc(50)
`;
const OUTILSF = `# Boîte à outils du centre de services

def prix_ttc(ht, taux=20):
    return round(ht * (1 + taux / 100), 2)


def nom_de_poste(numero):
    return f"PC-{numero:02d}"


def etat_disque(libre):
    if libre < 5:
        return "Critique"
    elif libre < 20:
        return "À surveiller"
    else:
        return "Normal"


def entete(titre):
    print(titre)
    print("=" * len(titre))


# Vérifications
assert prix_ttc(50) == 60
assert prix_ttc(100, 5.5) == 105.5
assert nom_de_poste(7) == "PC-07"
assert etat_disque(5) == "À surveiller"
`;
const call6 = (L, api, c) => api.probe(L, 'scripts/outils.py', { call: c }).ret;
LABS.push(viaTerm({
  id: 'btsprog-6', n: 6, title: 'La boîte à outils du support', level: 'Intermédiaire', mins: 30, routers: { [PC]: {} }, consoles: ['ide', 'pf'], firstWindow: 'c:ide',
  world: { open: ['scripts/outils.py', 'donnees/cahier.txt', 'scripts/facture.py'], fs: { 'scripts/outils.py': OUTILS, 'donnees/cahier.txt': CAHIER6, 'scripts/facture.py': 'def remise(prix):\n    baisse = prix * 10 / 100\n    return prix - baisse\n\n\nmontant = 80\nmontant = remise(montant)\nprint("À payer :", montant)\n' } },
  brief: `<p>Léa et Hugo recopient les mêmes calculs dans cinq programmes. Une correction faite dans l'un est oubliée dans les quatre autres. Léa veut <b>un seul fichier de fonctions</b> : <code>scripts/outils.py</code>.</p>
<p>Sa demande est écrite dans <code>donnees/cahier.txt</code>, ouvert dans le deuxième onglet. Lis-la en entier : elle donne les noms exacts, les paramètres et des exemples.</p>
<ul><li>trois <b>fonctions</b> qui <b>renvoient</b> un résultat ;</li><li>une <b>procédure</b> qui affiche et ne renvoie rien ;</li><li>au moins trois vérifications avec <code>assert</code>.</li></ul><p>Attention : la première fonction existe déjà, mais elle est mal écrite.</p>`,
  objectives: [
    { t: 'prix_ttc renvoie le bon prix : 50 donne 60, 19.99 donne 23.99', c: (L, api) => { const r = call6(L, api, [['prix_ttc', 50], ['prix_ttc', new X.F(19.99)]]); return near(r[0].v, 60) && near(r[1].v, 23.99) && String(r[1].v).length <= 5; } },
    { t: 'prix_ttc accepte un autre taux : 100 à 5.5 % donne 105.5', c: (L, api) => near(call6(L, api, [['prix_ttc', 100, new X.F(5.5)]])[0].v, 105.5) },
    { t: 'nom_de_poste renvoie PC-07 pour 7 et PC-12 pour 12', c: (L, api) => { const r = call6(L, api, [['nom_de_poste', 7], ['nom_de_poste', 12]]); return r[0].v === 'PC-07' && r[1].v === 'PC-12'; } },
    { t: 'etat_disque renvoie le bon état, limites comprises (4, 5, 19, 20)', c: (L, api) => call6(L, api, [['etat_disque', 4], ['etat_disque', 5], ['etat_disque', 19], ['etat_disque', 20]]).map(r => r.v).join() === 'Critique,À surveiller,À surveiller,Normal' },
    { t: 'entete affiche le titre souligné et ne renvoie rien', c: (L, api) => { const r = call6(L, api, [['entete', 'Stock'], ['entete', 'Parc du stade']]); return r[0].out === 'Stock\n=====\n' && r[1].out === 'Parc du stade\n=============\n' && r[0].t === 'NoneType'; } },
    { t: 'Les trois fonctions n\'affichent rien elles-mêmes', c: (L, api) => { const r = call6(L, api, [['prix_ttc', 50], ['nom_de_poste', 3], ['etat_disque', 8]]); return r.every(x => x.out === '' && x.t !== 'NoneType'); } },
    { t: 'Au moins trois assert sont écrits, et le programme va jusqu\'au bout', c: (L, api) => { const f = 'scripts/outils.py'; let n = 0; api.has(L, f, x => { if (x.k === 'assert') n++; return false; }); return n >= 3 && api.probe(L, f).code === 0 && final(L, api, f); } },
    trace(6),
  ],
  hints: [
    'Une fonction <b>renvoie</b> avec <code>return</code>. Si elle affiche avec <code>print</code>, celui qui l\'appelle ne peut rien faire du résultat. C\'est le défaut de <code>prix_ttc</code>.',
    'Le taux est un pourcentage : 20 % de plus, c\'est multiplier par <code>1 + taux / 100</code>. Arrondis avec <code>round(…, 2)</code>.',
    'Tu as déjà écrit le nom à deux chiffres (mission 4) et l\'état du disque (mission 3). Remplace la saisie par un paramètre, et chaque <code>print</code> par <code>return</code>. Pour souligner : <code>"=" * len(titre)</code>.',
    'Exemple complet : <code>def nom_de_poste(numero):</code> puis <code>    return f"PC-{numero:02d}"</code>. La fonction reçoit le numéro et rend le nom. Vérification : <code>assert nom_de_poste(7) == "PC-07"</code> ne dit rien si c\'est juste, et arrête le programme si c\'est faux.',
  ],
  solutionSteps: ['Lis donnees/cahier.txt.', 'prix_ttc : remplace le print par return round(ht * (1 + taux / 100), 2).', 'Ajoute nom_de_poste, etat_disque et entete.', 'Remplace l\'appel du bas par au moins trois lignes assert.', 'Exécute : si rien ne s\'affiche, toutes les vérifications sont passées.'],
  solution: { [PC]: `cat donnees/cahier.txt
cd scripts
python3 outils.py
${doc('outils.py', OUTILSF)}
python3 outils.py
grep -n assert outils.py
${note(6, 'La boîte à outils du support', 'J\'ai regroupé trois calculs et un affichage dans des fonctions réutilisables.', 'Les mêmes calculs étaient recopiés dans cinq programmes.', 'J\'ai écrit 4 vérifications automatiques, dont les limites de 5 Go.')}` },
}));

// =================================================================== 7
const VISITES = `# visites.py : liste les visites du jour (Salma, mars 2026)

def lire(chemin):
    visites = []
    with open(chemin, encoding="utf-8") as fichier:
        for ligne in fichier:
            morceaux = ligne.split(";")
            visites.append({"heure": morceaux[0], "nom": morceaux[1], "service": morceaux[2]})
    return visites


def compter(visites, service):
    total = 0
    for visite in visites:
        if visite["service"] == service:
            total = total + 1
    return total


visites = lire("visites.txt")
print("Visites du jour :", len(visites))
for visite in visites:
    print(visite["heure"], visite["nom"])
print("Pour la boutique :", compter(visites, "Boutique"))
`;
const VISITESF = VISITES.replace('(Salma, mars 2026)', '(Salma, mars 2026 ; lignes vides ignorées, janvier 2027)').replace('            morceaux = ligne.split(";")\n', '            ligne = ligne.strip()\n            if ligne == "":\n                continue\n            morceaux = ligne.split(";")\n');
const VTXT = `08:45;M. Okafor;Boutique
09:30;Mme Lindqvist;Direction

10:15;M. Tanaka;Boutique
11:00;Mme Moreau;Informatique
14:20;M. Osei;Boutique
`;
const ALT7 = { 'visites/visites.txt': '\n09:00;A;Boutique\n\n\n10:00;B;Stade\n' };
const FACT = `# factura.py : logiciel de facturation (c) Ondalis, version 4.2
# Contrat de maintenance ONDALIS-2026-114. Toute modification annule la garantie.
clients = {"C001": {"nom": "Club de Lyon", "remise": 5}, "C002": {"nom": "Lycée Pasteur"}}
code = input("Code client ? ")
client = clients[code]
print("Client :", client["nom"])
print("Remise :", client["remise"], "%")
`;
LABS.push(viaTerm({
  id: 'btsprog-7', n: 7, title: 'Le registre des visites plante', level: 'Avancé', mins: 40, routers: { [PC]: {} }, consoles: ['glpi', 'ide', 'essais', 'pf'], firstWindow: 'c:glpi',
  world: { open: ['visites/visites.py', 'visites/visites.txt'], essai: 'visites/visites.py', fs: { 'visites/visites.py': VISITES, 'visites/visites.txt': VTXT, '/opt/ondalis/factura.py': FACT }, tickets: [
    { id: 2067, titre: 'Le registre des visites ne s\'ouvre plus', dem: 'ines', serv: 'Accueil', cat: 'Applications métier > Programmes internes', urg: 4, imp: 3, date: Date.UTC(2027, 0, 11, 8, 5), app: 'visites/visites.py', desc: '<p>Bonjour, ce matin le programme des visites affiche un message rouge et s\'arrête. Hier, tout allait bien. J\'ai juste ajouté les visites du jour dans le fichier, comme d\'habitude.</p><p>Et je crois que le compte « Pour la boutique » est faux depuis longtemps : il dit toujours 0.</p><p>Les visiteurs arrivent à 8 h 45.</p>' },
    { id: 2069, titre: 'Factura s\'arrête sur un client', dem: 'thomas', serv: 'Commercial', cat: 'Applications métier > Facturation', urg: 3, imp: 3, date: Date.UTC(2027, 0, 11, 8, 20), app: '/opt/ondalis/factura.py', desc: '<p>Quand j\'ouvre le client <b>C002</b> (le lycée Pasteur) dans Factura, le logiciel s\'arrête. Avec C001, tout va bien. Je dois leur envoyer une facture avant midi.</p>' },
  ], now: Date.UTC(2027, 0, 11, 8, 25) },
  brief: `<p>Lundi, 8 h 25. Deux tickets t'attendent : <b>2067</b> et <b>2069</b>. Lis les deux avant d'agir. La base de connaissances du centre de services dit qui a le droit de corriger quoi.</p>
<ul><li>Le registre des visites est un programme <b>interne</b> : dossier <code>visites</code>. Il lit le fichier <code>visites.txt</code>, rempli par Inès.</li><li>Factura appartient à <b>Ondalis</b> : <code>/opt/ondalis/factura.py</code>.</li></ul>
<p>Suis la méthode : reproduire, copier la version d'origine (<code>visites.bak</code>), corriger une chose à la fois, vérifier, répondre.</p>
<p>Inès laissera encore des lignes vides dans son fichier. C'est au <b>programme</b> de les supporter : ne modifie pas ses données.</p>`,
  objectives: [
    { t: 'Les deux tickets te sont attribués', c: (L, api) => api.tk(L, 2067).tech === 'moi' && api.tk(L, 2069).tech === 'moi' },
    { t: 'La panne du registre est reproduite, et l\'original est gardé dans visites/visites.bak', c: L => L.ev.some(e => e.k === 'run' && e.f === H('visites/visites.py') && e.err === 'IndexError') && same(L, 'visites/visites.bak', 'visites/visites.py') },
    { t: 'Le registre affiche les 5 visites et compte 3 visites pour la boutique', c: (L, api) => { const r = api.probe(L, 'visites/visites.py'); return !r.code && /Visites du jour : 5$/m.test(r.out) && /08:45 M\. Okafor/.test(r.out) && /Pour la boutique : 3$/m.test(r.out); } },
    { t: 'Il reste juste avec un autre fichier, même s\'il commence par une ligne vide', c: (L, api) => { const r = api.probe(L, 'visites/visites.py', { fs: { [H('visites/visites.txt')]: ALT7['visites/visites.txt'] } }); return !r.code && /Visites du jour : 2$/m.test(r.out) && /Pour la boutique : 1$/m.test(r.out); } },
    { t: 'Les données d\'Inès n\'ont pas été modifiées, et la version corrigée a été exécutée', c: (L, api) => same(L, 'visites/visites.txt', 'visites/visites.txt') && api.now(L, 'visites/visites.py') !== X.hsh(VISITES) && final(L, api, 'visites/visites.py') },
    { t: 'Ticket 2067 résolu, avec une réponse claire pour Inès, sans mot de programmeur', c: (L, api) => { const t = api.tk(L, 2067), s = t.tl.filter(m => m.k === 'sol').pop(); return t.st === 'done' && !!s && s.txt.trim().length >= 60 && !api.jargon(s.txt); } },
    { t: 'La panne de Factura est reproduite avec le client C002', c: L => L.ev.some(e => e.k === 'run' && e.f === '/opt/ondalis/factura.py' && e.err === 'KeyError' && /remise/.test(e.out)) },
    { t: 'Ticket 2069 transmis à Ondalis : client C002, message exact (KeyError: \'remise\') et ce qui marche encore', c: (L, api) => { const t = api.tk(L, 2069), m = t.tl.filter(x => x.k === 'esc').pop(); return /Ondalis/.test(t.grp) && t.st === 'wait' && !!m && /C002/.test(m.txt) && /KeyError\s*:\s*['’]remise['’]/.test(m.txt) && /C001/.test(m.txt); } },
    trace(7),
  ],
  hints: [
    'Le programme cherche <code>visites.txt</code> dans le dossier courant : fais <code>cd visites</code> avant <code>python3 visites.py</code>. Lis ensuite le fichier de données avec <code>cat -n visites.txt</code> : une ligne n\'est pas comme les autres.',
    'Une ligne vide, découpée, ne donne qu\'un seul morceau : la case 1 n\'existe pas. Il faut la sauter avant le découpage. Pour le compte de la boutique, affiche une visite avec <code>print(visites[0])</code> : le service se termine par <code>\\n</code>.',
    '<code>ligne.strip()</code> retire les blancs et le retour à la ligne : il règle le second problème, et rend la ligne vide facile à reconnaître. <code>continue</code> passe à la ligne suivante du fichier.',
    'Au début de la boucle de <code>lire</code> : <code>ligne = ligne.strip()</code> nettoie, puis <code>if ligne == "":</code> et <code>continue</code> sautent les lignes vides. Pour Factura : <code>python3 /opt/ondalis/factura.py</code>, réponds C002, recopie la dernière ligne du message dans « Transmettre au prestataire », et précise que C001 fonctionne.',
  ],
  solutionSteps: ['Centre de services : attribue-toi les tickets 2067 et 2069.', 'Terminal : cd visites, python3 visites.py, puis cp visites.py visites.bak.', 'Dans la boucle de lire, ajoute ligne = ligne.strip(), puis saute les lignes vides.', 'Relance : 5 visites, 3 pour la boutique. Réponds à Inès avec « Ajouter une solution ».', 'Lance Factura avec C002, puis « Transmettre au prestataire » : étapes, message exact, C001 fonctionne.', 'Remplis le portfolio.'],
  solution: { [PC]: `cd visites
python3 visites.py
cat -n visites.txt
cp visites.py visites.bak
${doc('visites.py', VISITESF)}
python3 visites.py
diff visites.bak visites.py
python3 /opt/ondalis/factura.py
C002
python3 /opt/ondalis/factura.py
C001
ls -l /opt/ondalis
${note(7, 'Le registre des visites plante', 'J\'ai corrigé la lecture du registre des visites et transmis une panne au prestataire.', 'L\'accueil ne pouvait plus voir les visiteurs attendus.', 'J\'ai retrouvé les 5 visites du jour, puis essayé un fichier avec 3 lignes vides.')}` },
  after: (L, api) => {
    const a = api.tk(L, 2067), b = api.tk(L, 2069); api.TK.take(L, a); api.TK.take(L, b);
    api.TK.post(L, a, 'sol', 'Bonjour Inès, le registre s\'arrêtait à cause d\'une ligne vide dans la liste du jour. Il les ignore maintenant, tu peux donc en laisser. Le compte de la boutique était faux lui aussi : il affiche bien 3 visites ce matin. Tu n\'as rien à changer dans ton fichier.');
    api.TK.escalate(L, b, 'Factura 4.2 s\'arrête à l\'ouverture d\'un client. Étapes : lancer Factura, taper le code client C002. Message affiché : KeyError: \'remise\'. Avec le client C001, tout fonctionne. Une personne gênée, facture à envoyer avant midi.');
  },
}));

// =================================================================== 8
const TARIFS = `# tarifs.py : les prix de la billetterie
TARIFS = {"plein": 24, "reduit": 16, "enfant": 8}


def prix_place(categorie):
    return TARIFS[categorie]


def total_commande(categorie, places):
    total = prix_place(categorie) * places
    if places > 10:
        total = total * 0.9
    return total
`;
const BILLET = `# billetterie.py : recette du jour, à partir de ventes.csv
import csv
from tarifs import total_commande

recette = 0
places_vendues = 0
with open("ventes.csv", encoding="utf-8") as fichier:
    for vente in csv.DictReader(fichier, delimiter=";"):
        montant = total_commande(vente["categorie"], vente["places"])
        recette = montant
        places_vendues = places_vendues + 1

print("Places vendues :", places_vendues)
print("Recette :", recette, "euros")
`;
const VENTES = `commande;categorie;places
A101;plein;2
A102;reduit;4
A103;enfant;10
A104;Plein;1
A105;etudiant;3
`;
const REGLES = `Règles de la billetterie, validées par Antoine Renaud

Tarifs par place : plein 24, reduit 16, enfant 8.
Nouveau : etudiant 12.

Remise de groupe : 10 % à partir de 10 places dans une commande.
Les guichets écrivent parfois la catégorie avec une majuscule
ou des espaces : "Plein", " enfant ". Le prix doit être le même.

Le soir, le programme écrit aussi le fichier rapport.txt, deux lignes :
Places vendues : ...
Recette : ... euros
`;
const TARIFSF = `# tarifs.py : les prix de la billetterie
TARIFS = {"plein": 24, "reduit": 16, "enfant": 8, "etudiant": 12}


def prix_place(categorie):
    # les guichets écrivent parfois " Plein "
    return TARIFS[categorie.strip().lower()]


def total_commande(categorie, places):
    total = prix_place(categorie) * places
    if places >= 10:
        total = total * 0.9
    return total
`;
const BILLETF = `# billetterie.py : recette du jour, à partir de ventes.csv
import csv
from tarifs import total_commande

recette = 0
places_vendues = 0
with open("ventes.csv", encoding="utf-8") as fichier:
    for vente in csv.DictReader(fichier, delimiter=";"):
        places = int(vente["places"])
        montant = total_commande(vente["categorie"], places)
        recette = recette + montant
        places_vendues = places_vendues + places

print("Places vendues :", places_vendues)
print("Recette :", recette, "euros")

with open("rapport.txt", "w", encoding="utf-8") as rapport:
    rapport.write(f"Places vendues : {places_vendues}\\n")
    rapport.write(f"Recette : {recette} euros\\n")
`;
const TESTSF = `# test_tarifs.py : essais des règles de la billetterie
from tarifs import prix_place, total_commande

assert prix_place("etudiant") == 12
assert prix_place(" Plein ") == 24
assert total_commande("plein", 9) == 216
assert total_commande("enfant", 10) == 72
print("Tous les essais sont conformes")
`;
const D8 = 'billetterie/', call8 = (L, api, c) => api.probe(L, D8 + 'tarifs.py', { call: c }).ret, recu = (s, p, r) => { const a = /Places vendues : (\d+)/.exec(s || ''), b = /Recette : ([\d.]+) euros/.exec(s || ''); return !!a && !!b && +a[1] === p && near(+b[1], r); };
const ALT8 = 'commande;categorie;places\nB1; Enfant ;20\nB2;etudiant;1\nB3;reduit;9\n';
LABS.push(viaTerm({
  id: 'btsprog-8', n: 8, title: 'La billetterie ouvre à 14 heures', level: 'Avancé', mins: 45, routers: { [PC]: {} }, consoles: ['glpi', 'ide', 'essais', 'pf'], firstWindow: 'c:glpi',
  world: { open: ['billetterie/billetterie.py', 'billetterie/tarifs.py', 'billetterie/regles.txt'], essai: 'billetterie/billetterie.py', fs: { 'billetterie/billetterie.py': BILLET, 'billetterie/tarifs.py': TARIFS, 'billetterie/ventes.csv': VENTES, 'billetterie/regles.txt': REGLES }, now: Date.UTC(2027, 0, 15, 10, 10), tickets: [
    { id: 2093, titre: 'Recette de la billetterie : rien ne sort', dem: 'antoine', serv: 'Billetterie du stade', cat: 'Applications métier > Programmes internes', urg: 5, imp: 4, date: Date.UTC(2027, 0, 15, 9, 55), app: 'billetterie/billetterie.py', desc: '<p>Bonjour, le programme de la recette s\'arrête avec un message. Salma l\'avait laissé en travaux, je crois.</p><p>Il nous le faut <b>avant 14 heures</b>. Les règles à jour sont dans <b>regles.txt</b> : il y a un nouveau tarif étudiant, et le rapport du soir à écrire dans un fichier.</p><p>Pour les ventes d\'essai, j\'ai compté à la main : <b>20 places</b> et <b>244 euros</b>.</p>' } ] },
  brief: `<p>Vendredi, 10 h 10. Antoine attend sa recette avant 14 heures : ticket <b>2093</b>. Karim te laisse seul aux commandes.</p>
<p>L'application a deux fichiers, dans le dossier <code>billetterie</code> : <code>billetterie.py</code> lit les ventes, <code>tarifs.py</code> calcule les prix. Les règles sont dans <code>regles.txt</code>.</p>
<ul><li>Plusieurs erreurs se cachent dans les deux fichiers : corrige-les <b>une par une</b>, en relançant à chaque fois.</li><li>Ajoute le tarif étudiant et le fichier <code>rapport.txt</code>.</li><li>Écris <code>test_tarifs.py</code> : au moins trois <code>assert</code> qui vérifient les règles, dont la remise à <b>10 places</b>.</li></ul>
<p>Contrôle ton résultat avec le compte d\'Antoine : 20 places, 244 euros. Ne modifie pas <code>ventes.csv</code>.</p>`,
  objectives: [
    { t: 'Le ticket 2093 t\'est attribué et la panne est reproduite', c: (L, api) => api.tk(L, 2093).tech === 'moi' && L.ev.some(e => e.k === 'run' && e.f === H(D8 + 'billetterie.py') && e.code === 1) },
    { t: 'La remise de groupe s\'applique à partir de 10 places, pas de 11', c: (L, api) => { const r = call8(L, api, [['total_commande', 'plein', 9], ['total_commande', 'plein', 10], ['total_commande', 'plein', 11]]); return near(r[0].v, 216) && near(r[1].v, 216) && near(r[2].v, 237.6); } },
    { t: 'Le tarif étudiant est de 12, et « Plein » ou «  enfant  » donnent le bon prix', c: (L, api) => { const r = call8(L, api, [['prix_place', 'etudiant'], ['prix_place', 'Plein'], ['prix_place', ' enfant ']]); return r[0].v === 12 && r[1].v === 24 && r[2].v === 8; } },
    { t: 'La recette du jour est juste : 20 places, 244 euros', c: (L, api) => { const r = api.probe(L, D8 + 'billetterie.py'); return !r.code && recu(r.out, 20, 244); } },
    { t: 'Elle reste juste avec d\'autres ventes', c: (L, api) => { const r = api.probe(L, D8 + 'billetterie.py', { fs: { [H(D8 + 'ventes.csv')]: ALT8 } }); return !r.code && recu(r.out, 30, 300); } },
    { t: 'Le programme a été exécuté et a écrit rapport.txt, sans toucher à ventes.csv', c: (L, api) => recu(L.fs[H(D8 + 'rapport.txt')], 20, 244) && same(L, D8 + 'ventes.csv', D8 + 'ventes.csv') && final(L, api, D8 + 'billetterie.py') },
    { t: 'test_tarifs.py : trois assert au moins, réussis ici et capables de repérer l\'ancienne version', c: (L, api) => { const f = D8 + 'test_tarifs.py'; let n = 0; api.has(L, f, x => { if (x.k === 'assert') n++; return false; }); return n >= 3 && api.probe(L, f).code === 0 && api.probe(L, f, { fs: { [H(D8 + 'tarifs.py')]: TARIFS } }).code !== 0 && final(L, api, f); } },
    { t: 'Ticket 2093 résolu : Antoine sait ce qui a changé et ce qu\'il doit faire, sans mot de programmeur', c: (L, api) => { const t = api.tk(L, 2093), s = t.tl.filter(m => m.k === 'sol').pop(); return t.st === 'done' && !!s && s.txt.trim().length >= 80 && !api.jargon(s.txt) && /244/.test(s.txt); } },
    trace(8),
  ],
  hints: [
    'Lance <code>billetterie.py</code> depuis son dossier. L\'appel cité en dernier est dans <code>tarifs.py</code>, mais la mauvaise valeur vient de plus haut : qu\'est-ce que <code>vente["places"]</code> ? Un fichier ne contient que du texte.',
    'Après cette conversion, relance. Chaque message mène à l\'erreur suivante : une catégorie avec une majuscule, puis une catégorie qui n\'existe pas encore. Relis ensuite <code>regles.txt</code> : « à partir de 10 » comprend 10.',
    'Quand tout tourne, le résultat est encore faux. Suis <code>recette</code> et <code>places_vendues</code> pas à pas (l\'insecte, ou Ctrl+F5) : la première oublie les ventes précédentes, la seconde compte des commandes au lieu de places.',
    'Dans tarifs.py : <code>TARIFS[categorie.strip().lower()]</code> nettoie avant de chercher, et <code>places &gt;= 10</code> comprend 10. Dans billetterie.py : <code>places = int(vente["places"])</code>, <code>recette = recette + montant</code>, <code>places_vendues = places_vendues + places</code>. Le rapport : <code>with open("rapport.txt", "w", encoding="utf-8") as rapport:</code> puis deux <code>rapport.write(f"…\\n")</code>.',
  ],
  solutionSteps: ['Centre de services : attribue-toi le ticket 2093.', 'Lance billetterie.py et lis le message, puis copie les deux fichiers en .bak.', 'tarifs.py : tarif étudiant, nettoyage de la catégorie, remise à partir de 10.', 'billetterie.py : conversion des places, recette et places cumulées, fichier rapport.txt.', 'Écris et lance test_tarifs.py.', 'Compare avec le compte d\'Antoine, puis réponds dans le ticket en citant 244 euros.', 'Remplis le portfolio.'],
  solution: { [PC]: `cd billetterie
cat regles.txt
python3 billetterie.py
cp billetterie.py billetterie.bak
cp tarifs.py tarifs.bak
${doc('tarifs.py', TARIFSF)}
${doc('billetterie.py', BILLETF)}
python3 billetterie.py
cat rapport.txt
${doc('test_tarifs.py', TESTSF)}
python3 test_tarifs.py
diff -u tarifs.bak tarifs.py
${note(8, 'La billetterie ouvre à 14 heures', 'J\'ai corrigé cinq erreurs de la recette, ajouté le tarif étudiant et le rapport du soir.', 'La billetterie ne pouvait pas connaître sa recette avant l\'ouverture.', 'J\'ai retrouvé les 20 places et 244 euros comptés à la main, et écrit 4 essais automatiques.')}` },
  after: (L, api) => { const t = api.tk(L, 2093); api.TK.take(L, t); api.TK.post(L, t, 'sol', 'Bonjour Antoine, la recette du jour s\'affiche de nouveau : 20 places et 244 euros pour tes ventes d\'essai, comme ton compte à la main. Le tarif étudiant est ajouté et la remise de groupe commence bien à 10 places. Le rapport du soir s\'écrit tout seul : lance la recette après la dernière vente, puis ouvre le rapport.'); },
}));

G.LABS = X.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

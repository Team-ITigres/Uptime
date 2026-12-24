/* Uptime · L'ordinateur, de zéro — missions (window.LABS). Cours sans terminal : solutionSteps + solve(L, api).
   Chaque objectif relit l'état réel de l'atelier (pièces posées, câbles, écran calculé, fiches comparées à la machine).
   Le guidage diminue : mission 1 pas à pas, 2 à 4 accompagnées, 5 à 7 autonomes, 8 de synthèse. */
(function (G) {
'use strict';
const X = G.POSTE, Q = X.q, P = X.PARTS;
const act = (L, op, a) => X.act(L, op, a);
const up = (L, id) => X.up(L, id);
const shut = (L, id) => !Q.m(L, id).open;
const ref = (L, id, s) => { const q = Q.at(L, id, s); return q ? q.ref : ''; };
const stk = X.api.stockOf;
const TRACE = { t: 'Cahier : la trace est écrite (ce que tu as fait, pourquoi, comment tu l\'as vérifié)', c: L => X.traceOk(L) };
const trace = (L, did, why, check) => act(L, 'trace', { f: { did, why, check } });
const fiche = (L, id) => { const t = X.truth(L, id), f = {}; for (const [k] of X.FIELDS[Q.m(L, id).kind]) f[k] = String(t[k]); act(L, 'fiche.save', { m: id, f }); };
// gestes de sécurité, dans l'ordre : éteindre, débrancher, ouvrir, se relier à la masse
const openUp = (L, id) => { const m = Q.m(L, id); if (m.on) act(L, 'power', { m: id }); if (m.ext.mains) act(L, 'mains', { m: id }); if (!m.open) act(L, 'cover', { m: id }); if (!L.strap) act(L, 'strap'); };
const closeUp = (L, id) => { const m = Q.m(L, id); if (m.open) act(L, 'cover', { m: id }); if (!m.ext.mains) act(L, 'mains', { m: id }); if (!m.on) act(L, 'power', { m: id }); };
const cab = (L, id, c) => { if (!Q.m(L, id).cab[c]) act(L, 'cable', { m: id, c }); };
const six = ['cpu', 'cooler', 'A2', 'M1', 'PSU', 'board'];
const six2 = { cpu: 'Processeur', cooler: 'Refroidisseur du processeur', A2: 'Mémoire vive', M1: 'Stockage SSD NVMe', PSU: 'Alimentation', board: 'Carte mère' };
const ramLabel = L => X.labelOk(L, 'PC-ACC01', 'A2') || X.labelOk(L, 'PC-ACC01', 'B2');
const deadIn = (L, r) => Q.inBox(L, 'rebut').some(p => p.dead && P[p.ref].k === r);

G.LABS = [
// ------------------------------------------------------------------ 1 : très guidée
{
  id: 'btsposte-1', n: 1, title: 'Le premier état des lieux', level: 'Fondation', mins: 20, routers: {}, consoles: ['atelier'], firstWindow: 'c:atelier',
  brief: `<p>Léa te confie <b>PC-ACC01</b>, le poste de l'accueil. Nadia Benali l'utilise toute la journée ; ce matin, elle te le prête. Aurora n'a jamais noté ce qu'il contient.</p>
<p>Suis les étapes dans l'ordre. Tu ne peux rien abîmer : le bouton <b>Réinitialiser</b>, en haut, remet tout au départ.</p>
<ol><li>Ouvre <b>PC-ACC01</b>, allume-le, puis clique sur l'icône <b>Paramètres</b> du bureau. Note le processeur et la mémoire. Ouvre <b>Ce PC</b> pour voir le stockage.</li>
<li>Éteins, débranche le cordon, ouvre le capot. Dans l'onglet <b>Intérieur</b>, clique sur chaque pièce et colle la bonne étiquette.</li>
<li>Remplis la fiche dans <b>Recensement</b>.</li>
<li>Referme, rebranche, rallume. Puis écris trois lignes dans le <b>Cahier</b>.</li></ol>`,
  objectives: [
    { t: 'Six pièces étiquetées : processeur, refroidisseur, mémoire vive, stockage SSD, alimentation, carte mère', c: L => ['cpu', 'cooler', 'M1', 'PSU', 'board'].every(s => X.labelOk(L, 'PC-ACC01', s)) && ramLabel(L) },
    { t: 'Fiche PC-ACC01 : modèle et numéro de série exacts', c: L => X.ficheOk(L, 'PC-ACC01', ['model', 'serial']) },
    { t: 'Fiche PC-ACC01 : processeur, mémoire vive et stockage exacts', c: L => X.ficheOk(L, 'PC-ACC01', ['cpu', 'ram', 'disk', 'dtype']) },
    { t: 'Fiche PC-ACC01 : système, utilisateur et emplacement exacts', c: L => X.ficheOk(L, 'PC-ACC01', ['os', 'user', 'loc']) },
    { t: 'PC-ACC01 rendu en état : capot fermé, Windows affiché', c: L => Object.keys(L.labels).length >= 6 && shut(L, 'PC-ACC01') && up(L, 'PC-ACC01') },
    TRACE,
  ],
  hints: [
    'Les informations viennent de trois endroits : l\'<b>étiquette</b> (modèle, numéro de série, utilisateur, emplacement), <b>Paramètres</b> (processeur, mémoire, édition de Windows) et <b>Ce PC</b> (stockage).',
    'Pour reconnaître une pièce, regarde sa forme. Les barrettes sont longues et fines ; le refroidisseur est un gros ventilateur rond posé <b>sur</b> le processeur. Le processeur, lui, est caché : clique sur le carré clair qui dépasse aux coins.',
    'La fiche demande la <b>capacité commerciale</b> du stockage. Windows affiche 476 « Go » pour un SSD vendu <b>512 Go</b> : le chapitre suivant explique pourquoi. Écris 512.',
    'Fiche complète : Tour Ondalis T4 ; série OND4-26A7731 ; Intel Core i5-12400 ; 16 ; 512 ; SSD NVMe ; Windows 11 Professionnel ; Nadia Benali ; Siège, accueil. Pour finir : clique sur « Capot ouvert » pour refermer, « Cordon débranché » pour rebrancher, puis « Bouton Marche ».',
  ],
  solutionSteps: ['Allumer PC-ACC01, ouvrir <b>Paramètres</b> puis <b>Ce PC</b>, noter les valeurs.', 'Éteindre, débrancher le cordon, ouvrir le capot, onglet <b>Intérieur</b> : coller les six étiquettes.', '<b>Recensement</b> › PC-ACC01 : recopier l\'étiquette et les valeurs relevées (stockage : 512), enregistrer.', 'Refermer le capot, rebrancher, rallumer.', '<b>Cahier</b> : trois lignes, enregistrer la trace.'],
  solve: L => { openUp(L, 'PC-ACC01'); six.forEach(s => act(L, 'label', { m: 'PC-ACC01', s, v: six2[s] })); closeUp(L, 'PC-ACC01'); fiche(L, 'PC-ACC01'); trace(L, 'J\'ai recensé le poste de l\'accueil et rempli sa fiche.', 'Aurora ne savait pas ce que contenait ce poste.', 'Léa a relu la fiche, et le poste redémarre sous Windows.'); },
},
// ------------------------------------------------------------------ 2
{
  id: 'btsposte-2', n: 2, title: 'Décoder les étiquettes', level: 'Fondation', mins: 20, routers: {}, consoles: ['atelier'], firstWindow: 'c:atelier',
  brief: `<p>Hugo vide un placard au stade : une imprimante à interrupteurs, des cartons aux numéros étranges, un disque dont la taille « ne tombe pas juste ». Il a noté ses questions dans la page <b>Relevés</b>.</p>
<p>Réponds à chacune. Le <b>Convertisseur</b> est à ta disposition, mais essaie d'abord de tête ou sur papier : à l'épreuve, tu devras expliquer ton calcul.</p>
<ul><li>L'imprimante du quai 1 se règle avec les <b>huit interrupteurs</b> en haut de la page.</li><li>Les autres réponses sont des nombres : écris seulement les chiffres.</li></ul>`,
  objectives: [
    { t: 'Imprimante du quai 1 : interrupteurs réglés sur le numéro 37', c: L => L.dip.reduce((a, b, i) => a + (b ? 128 >> i : 0), 0) === 37 },
    { t: 'Imprimante du quai 2 : 10110010 traduit en décimal', c: L => X.carnetOk(L, 'dip2') },
    { t: 'Carton et badge : les deux valeurs hexadécimales traduites', c: L => X.carnetOk(L, 'hex') && X.carnetOk(L, 'color') },
    { t: 'Disque de 1 To : le nombre affiché par Windows est trouvé', c: L => X.carnetOk(L, 'tio') },
    { t: 'Clé USB : le nombre de photos est calculé', c: L => X.carnetOk(L, 'photos') },
    { t: 'Mise à jour : la durée du téléchargement est calculée', c: L => X.carnetOk(L, 'debit') },
    TRACE,
  ],
  hints: [
    'En binaire, chaque position vaut le double de celle de droite : 128, 64, 32, 16, 8, 4, 2, 1. Pour écrire 37, cherche la plus grande valeur qui rentre dedans (32), puis complète ce qui reste (5).',
    'En hexadécimal, chaque position vaut 16 fois celle de droite : 256, 16, 1. A vaut 10, F vaut 15. Donc <code>0x1F4</code> = 1 × 256 + 15 × 16 + 4 × 1.',
    'Pour un débit, ramène tout en <b>octets</b> : 100 Mbit/s ÷ 8 = 12,5 Mo/s. Puis divise la taille du fichier par ce débit. Pour le disque, Windows compte de 1 024 en 1 024.',
    'Réponses expliquées : 37 = 32 + 4 + 1, soit <code>00100101</code>. 10110010 = 128 + 32 + 16 + 2 = <b>178</b>. 0x1F4 = 256 + 240 + 4 = <b>500</b>. 0x80 = 8 × 16 = <b>128</b>. 1 To = <b>931</b> Gio. 64 000 ÷ 4 = <b>16000</b> photos. 1 500 ÷ 12,5 = <b>120</b> s.',
  ],
  solutionSteps: ['<b>Relevés</b> : mettre à 1 les interrupteurs 32, 4 et 1.', 'Noter 178, 500 et 128.', 'Noter 931, 16000 et 120 (à vérifier avec le <b>Convertisseur</b>).', '<b>Cahier</b> : trois lignes, enregistrer la trace.'],
  solve: L => { [2, 5, 7].forEach(i => { if (!L.dip[i]) act(L, 'dip', { i }); }); for (const k of L.cards) act(L, 'carnet', { k, v: X.CARNET[k].a }); trace(L, 'J\'ai décodé les numéros du placard et réglé l\'imprimante.', 'Les étiquettes étaient en binaire et en hexadécimal.', 'J\'ai refait chaque calcul avec le convertisseur.'); },
},
// ------------------------------------------------------------------ 3
{
  id: 'btsposte-3', n: 3, title: 'Le poste qui rame', level: 'Fondation', mins: 25, routers: {}, consoles: ['atelier'], firstWindow: 'c:atelier',
  brief: `<p>Inès Morel, au service commercial : « Mon PC met trois minutes à s'ouvrir, et tout se bloque dès que j'ai le logiciel de devis et le navigateur ensemble. »</p>
<p>Hugo a préparé un <b>SSD qui contient déjà la copie exacte</b> de son disque dur. Il attend dans les pièces, avec une étiquette.</p>
<ul><li>Regarde d'abord le <b>Gestionnaire des tâches</b>, onglet Performance : quelle pièce est saturée ?</li><li>Passe la mémoire à <b>16 Go en deux barrettes</b> (A2 et B2).</li><li>Pose le SSD préparé. Retire l'ancien disque dur et range-le dans l'<b>armoire fermée</b> : il contient les fichiers d'Inès, on le garde un mois au cas où.</li><li>Mets la fiche à jour.</li></ul>`,
  objectives: [
    { t: 'PC-COM07 a 16 Go de mémoire vive, en A2 et B2', c: L => Q.ramGo(L, 'PC-COM07') === 16 && !!Q.good(L, 'PC-COM07', 'A2') && !!Q.good(L, 'PC-COM07', 'B2') },
    { t: 'PC-COM07 démarre Windows sur le SSD préparé par Hugo', c: L => { const s = X.state(L, 'PC-COM07'); return s.ph === 'os' && s.disk.ref.k === 'nvme' && !!s.disk.p.tag; } },
    { t: 'L\'ancien disque dur est rangé dans l\'armoire fermée', c: L => Q.inBox(L, 'armoire').some(p => p.ref === 'hdd-1000' && p.os) },
    { t: 'PC-COM07 rendu en état : capot fermé, image à l\'écran', c: L => shut(L, 'PC-COM07') && X.state(L, 'PC-COM07').sig && Q.ramGo(L, 'PC-COM07') === 16 && !Q.at(L, 'PC-COM07', 'BAY1') },
    { t: 'Fiche PC-COM07 à jour : mémoire, capacité et type du nouveau stockage', c: L => ref(L, 'PC-COM07', 'M1') === 'nvme-512' && !Q.at(L, 'PC-COM07', 'BAY1') && Q.ramGo(L, 'PC-COM07') === 16 && X.ficheOk(L, 'PC-COM07') },
    TRACE,
  ],
  hints: [
    'Dans <b>Gestionnaire des tâches</b> › <b>Performance</b>, clique sur Mémoire puis sur Disque 0. Deux valeurs collées près de 100 % : ce sont les deux pièces à changer. Mémoire affiche aussi « Emplacements utilisés ».',
    'Avant de toucher quoi que ce soit : éteindre, débrancher le cordon, ouvrir le capot, mettre le bracelet. La bande au-dessus du dessin coche chaque étape.',
    'La carte mère est en <b>DDR4</b> : la barrette DDR5 du stock n\'entrera pas. Pour ranger le disque dur au bon endroit, choisis « l\'armoire fermée » dans la liste <b>avant</b> de cliquer sur Retirer.',
    'Clique sur l\'emplacement <b>B2</b> et choisis « Barrette 8 Go DDR4-3200 » (3200 indique sa vitesse). Clique sur <b>M.2 n° 1</b> et choisis le SSD marqué « Copie du disque de PC-COM07 ». Clique sur <b>Baie 1</b>, rangement « l\'armoire fermée », Retirer. Referme, rebranche, rallume. Dans la fiche : 16, 512, SSD NVMe.',
  ],
  solutionSteps: ['Regarder <b>Gestionnaire des tâches</b> › Performance : mémoire et disque saturés.', 'Éteindre, débrancher, ouvrir, bracelet.', 'B2 : barrette 8 Go DDR4. M.2 n° 1 : SSD préparé par Hugo.', 'Baie 1 : ranger dans l\'armoire fermée, puis Retirer.', 'Refermer, rebrancher, allumer ; mettre la fiche à jour (16, 512, SSD NVMe) ; écrire la trace.'],
  solve: L => { const id = 'PC-COM07'; openUp(L, id); act(L, 'place', { m: id, s: 'B2', uid: stk(L, 'ddr4-8') }); act(L, 'place', { m: id, s: 'M1', uid: stk(L, 'nvme-512', true) }); act(L, 'remove', { m: id, s: 'BAY1', to: 'armoire' }); closeUp(L, id); fiche(L, id); trace(L, 'J\'ai ajouté 8 Go de mémoire et remplacé le disque dur par un SSD.', 'La mémoire et le disque étaient saturés en permanence.', 'Windows démarre sur le SSD et affiche 16 Go de mémoire.'); },
},
// ------------------------------------------------------------------ 4
{
  id: 'btsposte-4', n: 4, title: 'Monter la caisse n° 5', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['atelier'], firstWindow: 'c:atelier',
  brief: `<p>La boutique ouvre une cinquième caisse. Le châssis de <b>PC-BOUT05</b> est arrivé avec sa carte mère, son ventilateur et sa pile. Le reste est en vrac dans le stock, <b>avec des pièces qui ne conviennent pas</b>.</p>
<p>Le bon de montage est affiché dans l'onglet <b>Étiquette</b>. Lis les fiches techniques avant de poser : le support, la génération de mémoire et la partie graphique font la différence.</p>
<ul><li>Le SSD est neuf et vide : c'est normal. L'installation de Windows viendra plus tard. À la place, le PC affichera l'UEFI : la page de réglages de la carte mère, en anglais. Le chapitre 7 te la présente ; ici, il suffit de l'ouvrir et de lire les pièces détectées.</li><li>Ton travail s'arrête quand l'<b>UEFI</b> s'affiche et voit toutes les pièces.</li></ul>`,
  objectives: [
    { t: 'Processeur posé, avec partie graphique intégrée', c: L => { const c = Q.at(L, 'PC-BOUT05', 'cpu'); return !!c && !!P[c.ref].ig; } },
    { t: 'Refroidisseur posé et son ventilateur branché', c: L => !!Q.at(L, 'PC-BOUT05', 'cooler') && Q.m(L, 'PC-BOUT05').cab.fan },
    { t: '16 Go de mémoire en deux barrettes, en A2 et B2', c: L => Q.ramGo(L, 'PC-BOUT05') === 16 && ref(L, 'PC-BOUT05', 'A2') === 'ddr5-8' && ref(L, 'PC-BOUT05', 'B2') === 'ddr5-8' },
    { t: 'SSD NVMe de 512 Go posé en M.2 n° 1', c: L => ref(L, 'PC-BOUT05', 'M1') === 'nvme-512' },
    { t: 'Alimentation posée, ses deux câbles branchés (24 broches et processeur)', c: L => { const m = Q.m(L, 'PC-BOUT05'); return !!Q.at(L, 'PC-BOUT05', 'PSU') && m.cab.atx && m.cab.cpu8; } },
    { t: 'Capot fermé ; cordon, écran et clavier branchés à l\'arrière', c: L => { const m = Q.m(L, 'PC-BOUT05'); return !m.open && m.ext.mains && m.ext.screen === 'mb' && m.ext.kb && !!Q.at(L, 'PC-BOUT05', 'cpu'); } },
    { t: 'L\'UEFI est affiché et détecte les 16 Go et le SSD', c: L => { const s = X.state(L, 'PC-BOUT05'); return s.ph === 'uefi' && s.sig && Q.ramGo(L, 'PC-BOUT05') === 16 && Q.disks(L, 'PC-BOUT05').length > 0; } },
    TRACE,
  ],
  hints: [
    'La carte mère porte un support <b>LGA1700</b> et des emplacements <b>DDR5</b>. Dans <b>Pièces</b>, l\'onglet « Comparer deux fiches » montre les trois processeurs côte à côte : un seul a le bon support et une partie graphique.',
    'Ordre conseillé : processeur, refroidisseur, câble du ventilateur, barrettes, SSD, alimentation, câbles. L\'onglet <b>Contrôle</b> liste ce qui manque encore.',
    'Écran noir et voyant <b>VGA</b> (l\'image ; un voyant est une petite lumière de la carte mère) ? Le processeur choisi n\'a pas de partie graphique : la lettre <b>F</b> à la fin de son nom le dit. Aucune réaction ? Vérifie le câble 24 broches. Voyant <b>CPU</b> ? Vérifie le câble 8 broches.',
    'Pose : Intel Core i5-14500, « Refroidisseur pour LGA1700 » (branche son câble), deux barrettes 8 Go DDR5 en A2 et B2, SSD NVMe 512 Go en M.2 n° 1, alimentation 450 W et ses deux câbles. Referme. Onglet <b>Arrière</b> : cordon, clavier, écran sur la carte mère. Allume, puis « Redémarrer dans l\'UEFI (touche Suppr) ».',
  ],
  solutionSteps: ['Ouvrir le capot, mettre le bracelet.', 'Core i5-14500, refroidisseur LGA1700 et son câble.', 'Deux barrettes 8 Go DDR5 en A2 et B2 ; SSD NVMe 512 Go en M.2 n° 1.', 'Alimentation 450 W ; câbles 24 broches et 8 broches.', 'Refermer ; à l\'arrière : clavier, écran (carte mère), cordon.', 'Allumer, puis « Redémarrer dans l\'UEFI » ; vérifier la page Main (la page principale) ; écrire la trace.'],
  solve: L => { const id = 'PC-BOUT05'; openUp(L, id); [['cpu', 'i5-14500'], ['cooler', 'cool-1700'], ['A2', 'ddr5-8'], ['B2', 'ddr5-8'], ['M1', 'nvme-512'], ['PSU', 'psu-450']].forEach(([s, r]) => act(L, 'place', { m: id, s, uid: stk(L, r) })); ['fan', 'atx', 'cpu8'].forEach(c => cab(L, id, c)); act(L, 'cover', { m: id }); act(L, 'ext', { m: id, k: 'kb', v: '1' }); act(L, 'ext', { m: id, k: 'screen', v: 'mb' }); act(L, 'mains', { m: id }); act(L, 'power', { m: id }); act(L, 'uefi', { m: id }); trace(L, 'J\'ai monté la caisse n° 5 selon le bon de montage.', 'La boutique ouvre une caisse de plus.', 'L\'UEFI détecte le processeur, les 16 Go et le SSD.'); },
},
// ------------------------------------------------------------------ 5
{
  id: 'btsposte-5', n: 5, title: 'Trois PC, trois pannes', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['atelier'], firstWindow: 'c:atelier',
  brief: `<p>Lundi matin, trois machines attendent sur l'établi. Hugo est au stade : tu es seul aux commandes, et c'est voulu.</p>
<ul><li><b>PC-COMPTA02</b> ne réagit pas du tout.</li><li><b>PC-RH01</b> souffle, écran noir.</li><li><b>PC-STADE03</b> affiche un message en anglais.</li></ul>
<p>Pour chacun : observe, fais une hypothèse, teste <b>une seule chose à la fois</b>. Répare, jette la pièce morte dans le bac de recyclage, et note la cause dans l'onglet <b>Intervention</b>. Une pièce saine retirée pour un test retourne à sa place.</p>`,
  objectives: [
    { t: 'PC-COMPTA02 réparé : capot fermé, Windows affiché', c: L => shut(L, 'PC-COMPTA02') && up(L, 'PC-COMPTA02') },
    { t: 'PC-RH01 réparé : capot fermé, Windows affiché, 16 Go de mémoire', c: L => shut(L, 'PC-RH01') && up(L, 'PC-RH01') && Q.ramGo(L, 'PC-RH01') === 16 },
    { t: 'PC-STADE03 réparé : capot fermé, Windows affiché', c: L => shut(L, 'PC-STADE03') && up(L, 'PC-STADE03') },
    { t: 'Les deux pièces en panne sont dans le bac de recyclage', c: L => deadIn(L, 'psu') && deadIn(L, 'ram') },
    { t: 'Aucune pièce saine n\'a été remplacée', c: L => up(L, 'PC-COMPTA02') && up(L, 'PC-RH01') && up(L, 'PC-STADE03') && L.origin.every(([u, m, s]) => { const q = L.parts[u]; return q.m === m && (q.s === s || P[q.ref].k === 'ram'); }) },
    { t: 'Les trois causes sont notées dans les fiches d\'intervention', c: L => L.reports['PC-COMPTA02'] === 'psu' && L.reports['PC-RH01'] === 'ram' && L.reports['PC-STADE03'] === 'sata' },
    TRACE,
  ],
  hints: [
    'Commence par l\'écran de chaque PC : la frise sous l\'image montre à quelle étape le démarrage s\'arrête. L\'étape indique la famille de pièces à regarder.',
    'Aucune réaction : cordon et prise ont déjà été vérifiés, il reste l\'alimentation. Sélectionne-la et passe-la au <b>testeur</b>. Voyant DRAM : deux barrettes, une seule est en cause. Laisse-en une seule, démarre, puis essaie l\'autre.',
    '« Reboot and Select proper Boot device » : le PC ne voit aucun disque avec un système. Le poste vient d\'être déplacé : avant d\'accuser le disque, regarde ses <b>câbles</b>.',
    'PC-COMPTA02 : retire l\'alimentation vers le recyclage, pose la 450 W du stock, rebranche ses deux câbles. PC-RH01 : la barrette morte est en <b>B2</b> ; recyclage, puis une barrette neuve. PC-STADE03 : clique sur la baie 1 et rebranche le câble SATA de données. Causes : alimentation, barrette en panne, câble de données débranché.',
  ],
  solutionSteps: ['PC-COMPTA02 : tester l\'alimentation (0 V), la recycler, poser une 450 W, rebrancher les câbles 24 et 8 broches.', 'PC-RH01 : démarrer avec une seule barrette, trouver celle en panne (B2), la recycler, poser une 8 Go DDR4.', 'PC-STADE03 : rebrancher le câble SATA de données de la baie 1.', 'Refermer, rebrancher et allumer chaque PC ; onglet <b>Intervention</b> : noter les trois causes ; écrire la trace.'],
  solve: L => { let id = 'PC-COMPTA02'; openUp(L, id); act(L, 'test', { m: id, s: 'PSU' }); act(L, 'remove', { m: id, s: 'PSU', to: 'rebut' }); act(L, 'place', { m: id, s: 'PSU', uid: stk(L, 'psu-450') }); cab(L, id, 'atx'); cab(L, id, 'cpu8'); closeUp(L, id); act(L, 'report', { m: id, cause: 'psu' });
    id = 'PC-RH01'; openUp(L, id); act(L, 'remove', { m: id, s: 'B2', to: 'rebut' }); act(L, 'place', { m: id, s: 'B2', uid: stk(L, 'ddr4-8') }); closeUp(L, id); act(L, 'report', { m: id, cause: 'ram' });
    id = 'PC-STADE03'; openUp(L, id); cab(L, id, 'sd1'); closeUp(L, id); act(L, 'report', { m: id, cause: 'sata' }); trace(L, 'J\'ai réparé trois postes : alimentation, barrette, câble de disque.', 'Chaque panne bloquait une étape différente du démarrage.', 'Les trois postes affichent Windows, capot fermé.'); },
},
// ------------------------------------------------------------------ 6
{
  id: 'btsposte-6', n: 6, title: 'Le stade s\'équipe', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['atelier'], firstWindow: 'c:atelier',
  brief: `<p>La billetterie du stade a déménagé. <b>PC-BILL02</b> est posé sur le bureau, tous câbles en vrac. À côté : un portable, un smartphone neuf, une tablette et un écran, qu'Aurora ne connaît pas encore.</p>
<ul><li>Rebranche PC-BILL02. Attention : il a une <b>carte graphique</b>.</li><li>Crée la fiche de <b>PC-PORT11</b>, <b>TEL-014</b>, <b>TAB-006</b> et <b>ECR-031</b>.</li><li>La fiche de <b>TEL-009</b> existe déjà, mais l'opérateur refuse son IMEI. Retrouve le bon sur l'appareil.</li></ul>
<p>Un recensement est utile s'il est <b>exhaustif</b> : rien ne manque, et tout est vrai.</p>`,
  objectives: [
    { t: 'PC-BILL02 câblé (cordon, clavier, souris, réseau) et Windows visible à l\'écran', c: L => { const m = Q.m(L, 'PC-BILL02'); return m.ext.kb && m.ext.mouse && m.ext.net && up(L, 'PC-BILL02'); } },
    { t: 'Fiche du portable PC-PORT11 créée et exacte', c: L => X.ficheOk(L, 'PC-PORT11') },
    { t: 'Fiche du smartphone TEL-014 créée et exacte, IMEI compris', c: L => X.ficheOk(L, 'TEL-014') },
    { t: 'Fiche de la tablette TAB-006 créée et exacte', c: L => X.ficheOk(L, 'TAB-006') },
    { t: 'Fiche de l\'écran ECR-031 créée et exacte', c: L => X.ficheOk(L, 'ECR-031') },
    { t: 'L\'IMEI de TEL-009 est corrigé dans sa fiche', c: L => X.ficheOk(L, 'TEL-009') },
    TRACE,
  ],
  hints: [
    '« Aucun signal » alors que le PC tourne ? L\'écran est sur la mauvaise prise. Quand un PC a une carte graphique, c\'est <b>elle</b> qui envoie l\'image.',
    'Un téléphone dont la batterie est vide ne s\'allume pas : branche d\'abord le chargeur. Ses informations sont dans Paramètres › À propos du téléphone.',
    'Le plus sûr pour un IMEI : l\'application Téléphone, puis compose <code>*#06#</code>. Une tablette sans accès au réseau mobile n\'a pas d\'IMEI : écris « aucun ».',
    'PC-BILL02, onglet Arrière : clavier, souris, réseau, écran sur la <b>carte graphique</b>, cordon ; puis Marche. Portable : Paramètres et Ce PC (16 Go, 512 Go, SSD NVMe, Core Ultra 5 125U). TEL-014 et TEL-009 : <code>*#06#</code>. TAB-006 : Réglages › Informations, 128 Go, IMEI « aucun ». ECR-031 : tout est sur l\'étiquette, connecteur DisplayPort.',
  ],
  solutionSteps: ['PC-BILL02 › Arrière : clavier, souris, réseau, écran sur la carte graphique, cordon ; allumer.', 'PC-PORT11 : allumer, lire Paramètres et Ce PC, créer la fiche.', 'TEL-014 : chargeur, allumer, <code>*#06#</code>, À propos ; créer la fiche.', 'TAB-006 et ECR-031 : créer les fiches (IMEI « aucun » pour la tablette).', 'TEL-009 : <code>*#06#</code>, corriger l\'IMEI ; écrire la trace.'],
  solve: L => { const id = 'PC-BILL02'; act(L, 'ext', { m: id, k: 'kb', v: '1' }); act(L, 'ext', { m: id, k: 'mouse', v: '1' }); act(L, 'ext', { m: id, k: 'net', v: '1' }); act(L, 'ext', { m: id, k: 'screen', v: 'gpu' }); act(L, 'mains', { m: id }); act(L, 'power', { m: id }); act(L, 'power', { m: 'PC-PORT11' }); act(L, 'mains', { m: 'TEL-014' }); act(L, 'power', { m: 'TEL-014' }); '*#06#'.split('').forEach(k => act(L, 'dial', { m: 'TEL-014', k })); ['PC-PORT11', 'TEL-014', 'TAB-006', 'ECR-031', 'TEL-009'].forEach(x => fiche(L, x)); trace(L, 'J\'ai rebranché la billetterie et recensé cinq appareils.', 'Le stade a déménagé et l\'inventaire était incomplet.', 'Chaque fiche a été relue et correspond à l\'appareil.'); },
},
// ------------------------------------------------------------------ 7
{
  id: 'btsposte-7', n: 7, title: 'Quatre applications capricieuses', level: 'Avancé', mins: 35, routers: {}, consoles: ['atelier'], firstWindow: 'c:atelier',
  brief: `<p>Quatre demandes sont arrivées, toutes à propos d'une <b>application</b>. À toi de dire si le problème vient de l'application, du poste, ou de la pièce qui manque.</p>
<p>Pour chacune : lis le message, compare la <b>configuration requise</b> au poste, choisis le diagnostic et l'action, <b>agis</b> quand c'est possible, puis réponds à l'utilisateur avec des mots simples et marque la demande comme résolue.</p>
<p>Claire Dubois a un courrier non enregistré : son PC ne doit pas s'éteindre.</p>`,
  objectives: [
    { t: 'PC-COM03 (Thomas) : 16 Go de mémoire, capot fermé, Windows affiché', c: L => Q.ramGo(L, 'PC-COM03') === 16 && shut(L, 'PC-COM03') && up(L, 'PC-COM03') },
    { t: 'PC-DAF01 (Claire) : l\'application figée est fermée, le reste tourne encore', c: L => { const m = Q.m(L, 'PC-DAF01'); return m.on && !m.apps.some(a => a.hung) && m.apps.some(a => a.dirty); } },
    { t: 'PC-ACC01 (Nadia) : au moins 20 Go libres sur C:', c: L => { const d = Q.disks(L, 'PC-ACC01').find(x => x.os); return !!d && X.freeGo(d) >= 20; } },
    { t: 'Les quatre comparaisons « configuration requise » sont exactes', c: L => ['r1', 'r2', 'r3', 'r4'].every(k => X.chkOk(L, k)) },
    { t: 'Les quatre diagnostics et les quatre actions sont justes', c: L => ['r1', 'r2', 'r3', 'r4'].every(k => X.reqOk(L, k)) },
    { t: 'Les quatre utilisateurs ont une réponse, les demandes sont résolues', c: L => ['r1', 'r2', 'r3', 'r4'].every(k => X.replyOk(L, k)) },
    TRACE,
  ],
  hints: [
    'Compare toujours dans le même ordre : système et mémoire (Paramètres), espace libre (Ce PC), carte graphique (Gestionnaire des tâches › Performance › GPU 0). Une seule ligne insuffisante suffit à expliquer le refus.',
    'Pour Claire, toutes les lignes sont suffisantes : ce n\'est pas le poste. Dans le Gestionnaire des tâches, sélectionne l\'application marquée « Ne répond pas », puis « Fin de tâche ».',
    'Pour Antoine, ajouter des pièces ne servira à rien : la fiche du <b>Core i5-6500</b> dit que Windows 11 ne prend pas ce processeur en charge. Pour Nadia : Paramètres › Stockage, puis les fichiers temporaires.',
    'Diagnostics et actions : Thomas, mémoire insuffisante, ajouter de la mémoire (une barrette 8 Go DDR4 en B2). Claire, application figée, fermer seulement cette application. Antoine, processeur non pris en charge, proposer le remplacement. Nadia, stockage plein, supprimer les fichiers temporaires. Lignes insuffisantes : mémoire (Thomas), système (Antoine), espace libre (Nadia).',
  ],
  solutionSteps: ['Thomas : ligne « mémoire » insuffisante ; ajouter une barrette 8 Go DDR4 en B2 de PC-COM03, refermer, rallumer.', 'Claire : tout est suffisant ; Gestionnaire des tâches › Tableur › Fin de tâche.', 'Antoine : ligne « système » insuffisante ; processeur non pris en charge, proposer le remplacement.', 'Nadia : ligne « espace libre » insuffisante ; Paramètres › Stockage › supprimer les fichiers temporaires.', 'Pour chacun : diagnostic, action, réponse en mots simples, « Marquer comme résolue ». Puis la trace.'],
  solve: L => { const id = 'PC-COM03'; openUp(L, id); act(L, 'place', { m: id, s: 'B2', uid: stk(L, 'ddr4-8') }); closeUp(L, id); act(L, 'kill', { m: 'PC-DAF01', app: 'Tableur' }); act(L, 'clean', { m: 'PC-ACC01' });
    const rep = { r1: 'Bonjour Thomas, votre PC manquait de mémoire pour ce logiciel. J\'en ai ajouté : vous pouvez l\'ouvrir.', r2: 'Bonjour Claire, seul le tableur était bloqué. Je l\'ai fermé, votre courrier est toujours ouvert : enregistrez-le.', r3: 'Bonjour Antoine, ce PC est trop ancien pour Windows 11. Je propose son remplacement et je vous tiens au courant.', r4: 'Bonjour Nadia, le PC était plein de fichiers inutiles. Je les ai supprimés : le registre fonctionne de nouveau.' };
    for (const k in rep) { L.reqs[k].truth.forEach((t, i) => act(L, 'req.chk', { id: k, i, v: t ? 'oui' : 'non' })); act(L, 'req.set', { id: k, f: { cause: X.REQ[k].cause, act: X.REQ[k].act, reply: rep[k] } }); act(L, 'req.close', { id: k }); }
    trace(L, 'J\'ai traité quatre demandes liées à des applications.', 'Les causes étaient différentes : mémoire, blocage, processeur, stockage.', 'Chaque poste a été vérifié et chaque utilisateur a reçu une réponse.'); },
},
// ------------------------------------------------------------------ 8 : synthèse
{
  id: 'btsposte-8', n: 8, title: 'La veille de l\'ouverture', level: 'Avancé', mins: 45, routers: {}, consoles: ['atelier'], firstWindow: 'c:atelier',
  brief: `<p>Vendredi, 16 h. La boutique ouvre demain à 10 h avec une nouvelle application de caisse. Karim, le DSI (directeur des systèmes d'information), te laisse la main : « Tu connais tout ce qu'il faut. Je passerai voir à 18 h. »</p>
<ul><li><b>SRV-BOUT01</b>, le serveur de la boutique, a deux voyants orange. Trente-sept personnes travaillent dessus : <b>il ne s'arrête pas</b>. Crée aussi sa fiche.</li>
<li><b>PC-BOUT02</b>, la caisse principale, ne démarre plus. Il a sans doute plus d'un problème.</li>
<li><b>Sofiane</b> a envoyé une demande : la nouvelle caisse rame sur ce même poste.</li>
<li>Karim veut savoir combien de temps prendra la copie du serveur ce soir (page <b>Relevés</b>).</li></ul>
<p>Commence par ce qui bloque le plus de monde. Et garde une trace : c'est une belle réalisation à raconter au jury du BTS.</p>`,
  objectives: [
    { t: 'SRV-BOUT01 : les deux alimentations sont en bon état, sans arrêt du serveur', c: L => ['PSU1', 'PSU2'].every(s => Q.good(L, 'SRV-BOUT01', s)) && Q.m(L, 'SRV-BOUT01').on },
    { t: 'SRV-BOUT01 : quatre disques de 960 Go en bon état', c: L => ['D1', 'D2', 'D3', 'D4'].every(s => { const q = Q.good(L, 'SRV-BOUT01', s); return q && q.ref === 'srv-960'; }) },
    { t: 'Fiche SRV-BOUT01 créée et exacte', c: L => X.ficheOk(L, 'SRV-BOUT01') },
    { t: 'PC-BOUT02 : capot fermé, Windows affiché, l\'heure est gardée (pile neuve)', c: L => shut(L, 'PC-BOUT02') && up(L, 'PC-BOUT02') && !!Q.good(L, 'PC-BOUT02', 'BAT') },
    { t: 'PC-BOUT02 : 16 Go de mémoire, en deux barrettes', c: L => Q.ramGo(L, 'PC-BOUT02') === 16 && !!Q.good(L, 'PC-BOUT02', 'A2') && !!Q.good(L, 'PC-BOUT02', 'B2') },
    { t: 'La demande de Sofiane est comparée, diagnostiquée, traitée et résolue', c: L => X.chkOk(L, 'r5') && X.reqOk(L, 'r5') && X.replyOk(L, 'r5') },
    { t: 'La durée de la copie du serveur est notée', c: L => X.carnetOk(L, 'copie') },
    { t: 'Les pièces en panne sont au recyclage et la trace est écrite', c: L => deadIn(L, 'hotpsu') && deadIn(L, 'srvdisk') && deadIn(L, 'bat') && X.traceOk(L) },
  ],
  hints: [
    'Priorité au serveur : une deuxième panne l\'arrêterait. Onglet <b>Façade</b> : voyant orange, on remplace ; voyant vert, on ne touche pas. Tout se fait à chaud.',
    'PC-BOUT02 s\'arrête d\'abord sur la mémoire : la barrette dépasse sur le dessin. Pas besoin de la jeter, seulement de l\'enfoncer. Une fois passé, un second message apparaît, à propos de l\'heure : pense à la pile.',
    'Le disque de remplacement doit être aussi grand que les autres : 960 Go. La fiche du serveur additionne les quatre disques : 4 × 960. Pour la copie : 1 Gbit/s = 125 Mo/s, et 900 Go = 900 000 Mo.',
    'Serveur : alimentation 2 (marquée PSU 2) et tiroir 3 vers le recyclage, puis l\'alimentation 800 W et le SSD 960 Go du stock. Fiche : Xeon E-2434, 32, 3840, SSD SATA, Windows Server 2025. PC-BOUT02 : enfoncer A2, poser 8 Go DDR4 en B2, changer la pile, refermer, allumer, F1 (ouvrir les réglages), régler la date, F10 (enregistrer et redémarrer). Sofiane : mémoire insuffisante, ajouter de la mémoire. Copie : 7 200 s, soit <b>120</b> minutes.',
  ],
  solutionSteps: ['SRV-BOUT01 › Façade : alimentation 2 et tiroir 3 vers le recyclage, puis les pièces neuves (800 W, 960 Go).', 'Recensement › SRV-BOUT01 : Xeon E-2434, 32, 3840, SSD SATA, Windows Server 2025.', 'PC-BOUT02 : enfoncer A2, poser 8 Go DDR4 en B2, remplacer la pile (l\'ancienne au recyclage).', 'Refermer, rebrancher, allumer, F1, régler la date, F10.', 'Demande de Sofiane : seule la mémoire était insuffisante ; ajouter de la mémoire ; répondre ; résoudre.', 'Relevés : 120 minutes. Cahier : la trace.'],
  solve: L => { const s = 'SRV-BOUT01', id = 'PC-BOUT02'; act(L, 'remove', { m: s, s: 'PSU2', to: 'rebut' }); act(L, 'place', { m: s, s: 'PSU2', uid: stk(L, 'hotpsu-800') }); act(L, 'remove', { m: s, s: 'D3', to: 'rebut' }); act(L, 'place', { m: s, s: 'D3', uid: stk(L, 'srv-960') }); fiche(L, s);
    openUp(L, id); act(L, 'reseat', { m: id, s: 'A2' }); act(L, 'place', { m: id, s: 'B2', uid: stk(L, 'ddr4-8') }); act(L, 'remove', { m: id, s: 'BAT', to: 'rebut' }); act(L, 'place', { m: id, s: 'BAT', uid: stk(L, 'cr2032') }); closeUp(L, id); act(L, 'uefi', { m: id }); act(L, 'uefi.date', { m: id }); act(L, 'uefi.exit', { m: id });
    L.reqs.r5.truth.forEach((t, i) => act(L, 'req.chk', { id: 'r5', i, v: t ? 'oui' : 'non' })); act(L, 'req.set', { id: 'r5', f: { cause: 'ram', act: 'addram', reply: 'Bonjour Sofiane, la caisse manquait de mémoire pour la nouvelle application. C\'est corrigé, le poste est prêt pour demain.' } }); act(L, 'req.close', { id: 'r5' }); act(L, 'carnet', { k: 'copie', v: 120 });
    trace(L, 'J\'ai remis en état le serveur et la caisse de la boutique.', 'Deux pièces du serveur étaient en panne et la caisse ne démarrait plus.', 'Voyants verts, Windows affiché, application de caisse conforme.'); },
},
];
})(typeof window !== 'undefined' ? window : globalThis);

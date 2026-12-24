/* Uptime · Le site de l'organisation — documents du dossier, sites de départ et 8 missions.
   Chaque objectif lit l'état du simulateur : arbre HTML, styles calculés, exécution du script, contenus du CMS, index, avis. */
(function (G) {
'use strict';
const W = G.WEB, C = W.cms, { norm, words, clone } = W.util, O = W.CO;

// ===================================================================== documents
const li = a => `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
const sw = (c, n, u) => `<div><i style="background:${c}"></i><b>${n}</b><code>${c}</code><span>${u}</span></div>`;
W.DOCS = {
  'demande-club': { t: 'Demande d\'Emma : page du club', by: 'Emma, communication · lundi 4 janvier 2027', b: () => `<p>Bonjour,</p><p>La page du club des supporters n'est plus à jour. Il me faudrait :</p>${li(['dans l\'onglet du navigateur, le titre <b>Club des supporters – Aurora</b> (aujourd\'hui, on lit « Page ») ;', 'sous « Permanences », une <b>liste à puces</b> de trois lignes, à la place des deux paragraphes : <b>Mardi : de 18 h à 20 h</b>, <b>Jeudi : de 18 h à 20 h</b>, <b>Samedi de match : dès 16 h</b> ;', 'un lien <b>Réserver une place</b> vers <code>https://www.aurora-sport.fr/billetterie/</code> ;', 'l\'adresse e-mail du club qui s\'ouvre dans la messagerie quand on clique dessus.'])}<p>Merci ! Les supporters appellent déjà pour les horaires.</p><p>Emma</p>` },
  charte: { t: 'Charte graphique', by: 'Service communication · version 3, septembre 2026', b: () => `<p>Une <b>charte graphique</b> fixe les couleurs, les polices et les règles d'usage. Elle vaut pour le site, les affiches et les e-mails.</p><h3>Couleurs</h3><div class="bw-sw">${sw('#0b5d3b', 'Vert Aurora', 'En-têtes, boutons, liens')}${sw('#f2b705', 'Jaune', 'Accents et traits. Jamais pour du texte sur fond blanc')}${sw('#22312a', 'Encre', 'Texte courant')}${sw('#ffffff', 'Blanc', 'Fond des pages, texte sur vert')}</div><h3>Police</h3><p><b>Verdana</b> pour le web, avec <code>sans-serif</code> en secours. Pas de Comic Sans MS.</p><h3>Boutons</h3><p>Fond vert Aurora, texte blanc, coins arrondis.</p><h3>Règles</h3>${li(['Contraste de 4,5:1 au moins pour tout texte courant.', 'Chaque image porte un texte alternatif.', 'Les pages se lisent sur téléphone : une seule colonne sous 600 pixels.', 'Logo : ne pas le déformer ni changer ses couleurs.'])}` },
  'demande-resa': { t: 'Demande : réservation des groupes', by: 'Thomas, commercial · mardi 5 janvier 2027', b: () => `<p>Les associations réservent de 1 à 6 places par la page « Réservation ». Aujourd'hui, la liste des matchs est écrite à la main et elle est fausse.</p>${li(['La liste doit venir du fichier <code>donnees.js</code>, que je mets à jour chaque semaine : une ligne par match, avec <b>l\'adversaire, la date et le prix</b>.', 'S\'il reste 0 place, la ligne se termine par <b>complet</b>.', 'Quand on clique sur « Calculer », le total s\'affiche : 3 places à 15 € donnent <b>45 €</b>.', 'Au-delà de 6 places, ou en dessous de 1, afficher un message clair et <b>aucun total</b>.'])}<p>Un visiteur malvoyant m\'a signalé que le champ « nombre de places » n\'est pas annoncé par son lecteur d\'écran : il lui manque une étiquette.</p>` },
  'demande-article': { t: 'Demande : annoncer le match', by: 'Emma, communication · mercredi 6 janvier 2027', b: () => `<p>On annonce le match de samedi sur le site.</p><h3>L'article</h3>${li(['Titre : <b>Aurora reçoit Lyon le 9 janvier</b>', 'Catégorie : <b>Matchs</b>', 'Image mise en avant : <code>affiche-9-janvier.webp</code> (elle est dans ton dossier, il lui faut un texte alternatif)', 'Un intertitre <b>Informations pratiques</b>, suivi d\'une liste : coup d\'envoi à 19 h ; ouverture des portes à 17 h ; tribune nord : 16 €', 'Un bouton <b>Réserver une place</b> vers la page Billetterie'])}<h3>Le reste</h3>${li(['La tribune nord passe à <b>16 €</b> : corrige aussi la page Billetterie.', 'Ajoute <b>Infos pratiques</b> au menu principal.', 'Thomas veut proposer des articles. Il écrit, <b>je relis et je publie</b>. Donne-lui le rôle qui permet cela, rien de plus.', 'Deux commentaires attendent.'])}` },
  societe: { t: 'Fiche de la société', by: 'Direction · données fictives, pour l\'exercice', b: () => `<dl class="bw-dl wide"><dt>Dénomination</dt><dd>${O.nom}</dd><dt>Forme</dt><dd>${O.forme}</dd><dt>Capital social</dt><dd>${O.capital}</dd><dt>Siège social</dt><dd>${O.siege}</dd><dt>Immatriculation</dt><dd>${O.rcs}</dd><dt>Téléphone</dt><dd>${O.tel}</dd><dt>Directeur de la publication</dt><dd>${O.dir}, présidente</dd></dl><h3>Hébergeur</h3><dl class="bw-dl wide"><dt>Nom</dt><dd>${O.host}</dd><dt>Adresse</dt><dd>${O.hostAdr}</dd><dt>Téléphone</dt><dd>${O.hostTel}</dd></dl>` },
  droit: { t: 'Aide-mémoire juridique', by: 'Karim, DSI · relu par le service juridique', b: () => `<h3>Mentions légales</h3><p>Article 1-1 de la loi n° 2004-575 du 21 juin 2004 (LCEN). Pour une société : dénomination, forme, capital, siège, téléphone, numéro d'inscription au registre, <b>directeur de la publication</b>, puis nom, adresse et téléphone de l'<b>hébergeur</b>. Une absence expose à une sanction pénale (article 1-2).</p><h3>Images</h3>${li(['Origine inconnue ou « tous droits réservés » : on n\'utilise pas sans autorisation écrite.', '<b>CC BY</b> : usage permis, même commercial, à condition de créditer. Forme du crédit : <b>Photo : prénom nom, CC BY 4.0</b>.', '<b>CC BY-NC</b> : pas d\'usage commercial. Aurora vend des billets : on évite.', 'Personne reconnaissable : son accord est nécessaire en plus des droits du photographe.'])}<h3>Mesure d'audience</h3><p>Pour mesurer sans demander l'accord (exemption CNIL) : statistiques anonymes, donc adresse IP tronquée, et aucun recoupement. Recommandations de la CNIL : traceur de 13 mois au plus, données gardées 25 mois au plus, visiteurs <b>informés</b>. Phrase type pour la politique de confidentialité : « Nous utilisons Matomo pour la mesure d'audience du site. »</p><p class="bw-mut">Sources à relire avant toute vraie mise en ligne : Légifrance et cnil.fr.</p>` },
  'demande-seo': { t: 'Demande : on ne nous trouve plus', by: 'Karim, DSI · lundi 11 janvier 2027', b: () => `<p>Depuis la maintenance de mercredi, le site a disparu des moteurs de recherche. Le standard reçoit trente appels par jour : « À quelle heure ouvre le stade ? »</p>${li(['Trouve pourquoi, et corrige.', 'La page qui donne les horaires doit sortir <b>en premier</b> sur la recherche <b>horaires stade aurora</b>. Donne-lui un titre et une description pour les moteurs.', 'L\'ancienne adresse <code>/horaires/</code>, imprimée sur les affiches, doit mener à la bonne page.', 'Renvoie le sitemap aux moteurs.', 'Au passage, l\'accueil contient un lien « cliquez ici » : dis où il mène.'])}` },
  'demande-audience': { t: 'Demande : le point de janvier', by: 'Karim, DSI · mercredi 13 janvier 2027', b: () => `<p>Je présente le site à la direction vendredi. Prépare :</p>${li(['le <b>compte rendu d\'audience</b> de décembre (formulaire dans ce dossier), avec une recommandation appuyée sur les chiffres ;', 'un <b>lien de campagne</b> vers la page Billetterie, pour la newsletter : campagne <code>match-6-fevrier</code>, source <code>newsletter</code> ;', 'une réponse à l\'avis de <b>Nadia</b>, qui a vraiment attendu ;', 'l\'avis de « Sport Discount Paris » : ce compte est celui d\'un concurrent. <b>Conserve la preuve, puis signale-le</b> avec le bon motif ;', 'la veille du nom : regarde si quelqu\'un se fait passer pour nous.'])}<p>On ne signale pas un avis parce qu'il déplaît. On y répond.</p>` },
  'avis-guide': { t: 'Répondre à un avis', by: 'Emma, communication', b: () => `<ol><li>Saluer : « Bonjour Nadia, ».</li><li>Remercier, ou présenter des excuses si l'erreur vient de nous.</li><li>Reprendre le <b>problème précis</b> : la personne voit qu'on l'a lue.</li><li>Dire ce qui est fait, et proposer un contact.</li></ol><p>Jamais de donnée du client en public (commande, téléphone), ni de reproche. Deux cents personnes liront la réponse, pas une seule.</p>` },
  'demande-finale': { t: 'Demande : samedi, tout doit marcher', by: 'Karim, DSI · jeudi 4 février 2027', b: () => `<p>Le match contre Nantes a lieu samedi 6 février. Un collègue a « juste fait deux ou trois retouches » hier soir. Depuis :</p>${li(['la page <b>Réservation</b> ne calcule plus rien (éditeur) ; au passage, certains textes sont devenus illisibles et une image a perdu son texte alternatif ;', 'la page <b>Billetterie</b> du site répond 404 ; ses liens sont imprimés partout, remets-la en ligne et ajoute la ligne <b>Aurora - Nantes : 18 €</b> ;', 'les <b>mentions légales</b> ont perdu des informations ;', 'les moteurs doivent repasser sur la Billetterie une fois réparée ;', 'Marc a laissé un avis furieux et justifié : réponds-lui.'])}<p>Vérifie chaque point toi-même avant de me dire que c'est bon. Puis écris-moi le bilan.</p>` },
};
W.FORMS = {
  audience: { t: 'Compte rendu d\'audience', d: 'Décembre 2026, comparé à novembre. Les chiffres se trouvent dans l\'outil Audience.', f: [
    { id: 'visites', l: 'Nombre de visites en décembre' }, { id: 'evol', l: 'Évolution par rapport à novembre, en %', help: 'Arrondie ou avec une décimale.' },
    { id: 'canal', l: 'Canal qui progresse le plus', o: W.stats.CH.map((c, k) => [String(k), c]) }, { id: 'mobile', l: 'Part des visites faites sur smartphone, en %' },
    { id: 'reco', l: 'Recommandation', o: [['seo', 'Payer des annonces : les moteurs de recherche ne rapportent plus rien'], ['mob', 'Tester la page Billetterie sur téléphone : le mobile progresse et son taux de sortie grimpe'], ['home', 'Refaire la page d\'accueil : c\'est la page la plus vue du site'], ['contact', 'Supprimer la page Contact : 62 % des visites s\'y terminent']] },
    { id: 'motif', l: 'Pourquoi, en une ou deux phrases', area: 3, help: 'Cite au moins un chiffre.' }] },
  bilan: { t: 'Bilan pour Karim', d: 'Un compte rendu court : le constat, la cause, la vérification.', f: [
    { id: 'cause', l: 'Cause principale de la panne de réservation', o: [['net', 'Une coupure du réseau chez l\'hébergeur'], ['js', 'Un nom mal écrit dans le script : la page s\'arrêtait à la première erreur'], ['css', 'Une couleur de texte trop claire dans la feuille de style'], ['seo', 'Un retard de passage du robot d\'indexation']] },
    { id: 'texte', l: 'Compte rendu (3 à 6 phrases)', area: 6, help: 'Qu\'est-ce qui était en panne, qu\'as-tu corrigé, comment l\'as-tu vérifié ?' },
    { id: 'suite', l: 'Mesure pour que cela ne se reproduise pas', o: [['ban', 'Interdire toute modification du site jusqu\'à la fin de la saison'], ['copy', 'Faire les retouches sur une copie de travail, les contrôler, puis publier'], ['admin', 'Donner un compte administrateur à chaque collègue pour aller plus vite'], ['mail', 'Demander à chacun de faire attention']] }] },
};

// ===================================================================== sites écrits à la main
const HEAD = (t, x = '') => `<!DOCTYPE html>\n<html lang="fr">\n<head>\n  <meta charset="utf-8">\n${x}  <title>${t}</title>\n`;
const essai = (extra, corps) => `${HEAD('Bac à sable')}${extra}</head>\n<body>\n${corps}</body>\n</html>\n`;
const F1 = {
  'index.html': `${HEAD('Page')}</head>
<body>
  <h1>Club des supporters</h1>
  <p>Bienvenue au club des supporters d'Aurora.</p>

  <h2>Permanences</h2>
  <p>Mardi : de 17 h à 19 h</p>
  <p>Jeudi : de 17 h à 19 h</p>

  <h2>Nous écrire
  <p>supporters@aurora-sport.fr</p>
</body>
</html>
`,
  'essai.html': essai('', '  <h1>Bonjour le monde</h1>\n  <p>Cette page ne sert qu\'à toi. Modifie-la sans crainte.</p>\n'),
};
const OK1 = `${HEAD('Club des supporters – Aurora')}</head>
<body>
  <h1>Club des supporters</h1>
  <p>Bienvenue au club des supporters d'Aurora.</p>

  <h2>Permanences</h2>
  <ul>
    <li>Mardi : de 18 h à 20 h</li>
    <li>Jeudi : de 18 h à 20 h</li>
    <li>Samedi de match : dès 16 h</li>
  </ul>
  <p><a href="https://www.aurora-sport.fr/billetterie/">Réserver une place</a></p>

  <h2>Nous écrire</h2>
  <p><a href="mailto:supporters@aurora-sport.fr">supporters@aurora-sport.fr</a></p>
</body>
</html>
`;
const club2 = (vp, alt) => `${HEAD('Club des supporters – Aurora', vp)}  <meta name="description" content="Permanences, déplacements et tifos : la vie du club des supporters d'Aurora.">
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header>
    <p class="site">Aurora</p>
    <p class="slogan">Le club des supporters</p>
  </header>
  <main>
    <h1>Club des supporters</h1>
    <img src="stade.webp"${alt}>
    <div class="cartes">
      <section class="carte">
        <h2>Permanences</h2>
        <p>Mardi et jeudi, de 18 h à 20 h.</p>
      </section>
      <section class="carte">
        <h2>Déplacements</h2>
        <p>Un car part avant chaque match à l'extérieur.</p>
      </section>
      <section class="carte">
        <h2>Tifos</h2>
        <p class="info">Atelier le premier samedi du mois.</p>
      </section>
    </div>
    <p><a class="bouton" href="https://www.aurora-sport.fr/billetterie/">Réserver une place</a></p>
  </main>
</body>
</html>
`;
const F2 = {
  'index.html': club2('', ''),
  'style.css': `/* Styles du club des supporters */
body {
  margin: 0;
  font-family: "Comic Sans MS", cursive;
  color: #8a9a91;
  background-color: #ffffff;
}

header {
  background-color: #9ad0b5;
  color: #ffffff;
  padding: 16px 24px;
}

main {
  max-width: 900px;
  margin: 0 auto;
  padding: 24px;
}

img {
  max-width: 100%;
  border-radius: 8px;
}

.cartes {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 16px;
}

.carte {
  border: 1px solid #d5ded9;
  border-radius: 8px;
  padding: 16px;
}

.info {
  color: #f2b705;
}

.bouton {
  display: inline-block;
  background-color: #f2b705;
  color: #ffffff;
  padding: 12px 20px;
  border-radius: 8px;
  text-decoration: none;
}
`,
  'essai.html': essai('  <link rel="stylesheet" href="essai.css">\n', '  <h1>Bac à sable</h1>\n  <p>Un paragraphe ordinaire.</p>\n  <p class="alerte">Un paragraphe qui porte la classe alerte.</p>\n'),
  'essai.css': 'h1 {\n  color: #22312a;\n}\n',
};
const VP = '  <meta name="viewport" content="width=device-width, initial-scale=1">\n', ALT = ' alt="Le stade Aurora vu depuis la tribune nord"';
const css2 = () => F2['style.css'].replace('"Comic Sans MS", cursive', 'Verdana, sans-serif').replace('#8a9a91', '#22312a').replace('#9ad0b5', '#0b5d3b').replace('.info {\n  color: #f2b705;', '.info {\n  color: #22312a;').replace('background-color: #f2b705;', 'background-color: #0b5d3b;') + '\n@media (max-width: 600px) {\n  .cartes {\n    grid-template-columns: 1fr;\n  }\n}\n';
const STYLE3 = css2() + '\nlabel,\ninput,\nbutton {\n  font-size: 16px;\n}\n\n#total {\n  font-weight: bold;\n}\n';
const resa = (lab, x = '') => `${HEAD('Réservation des groupes – Aurora', VP)}  <meta name="description" content="Associations et groupes : réservez de 1 à 6 places pour les prochains matchs d'Aurora.">
  <link rel="stylesheet" href="style.css">
  <script src="donnees.js" defer></script>
  <script src="script.js" defer></script>
</head>
<body>
  <header>
    <p class="site">Aurora</p>
  </header>
  <main>
    <h1>Réservation des groupes</h1>
${x}
    <h2>Prochains matchs</h2>
    <ul id="liste">
      <li>Aurora - Dijon, 4 octobre, 14 €</li>
    </ul>

    <h2>Calculer le prix</h2>
    <p>Tarif de groupe : 15 € la place, 6 places au plus.</p>
    ${lab}
    <button id="calculer" type="button">Calculer</button>
    <p id="total"></p>
  </main>
</body>
</html>
`;
const DATA = `// Mis à jour chaque semaine par Thomas
const matchs = [
  { adversaire: "Lyon", date: "9 janvier", prix: 16, places: 40 },
  { adversaire: "Nantes", date: "6 février", prix: 18, places: 60 },
  { adversaire: "Rennes", date: "20 février", prix: 15, places: 0 }
];
`;
const F3 = {
  'reservation.html': resa('<input id="nombre" type="number" min="1" max="6" placeholder="Nombre de places">'), 'style.css': STYLE3, 'donnees.js': DATA,
  'script.js': `// 1. Afficher la liste des matchs
const liste = document.querySelector("#list");
liste.textContent = "";

for (const match of matchs) {
  const ligne = document.createElement("li");
  ligne.textContent = \`Aurora - \${match.adversaire}\`;
  liste.append(ligne);
}

// 2. Calculer le prix d'un groupe
const champ = document.querySelector("#nombre");
const total = document.querySelector("#total");

function calculer() {
  const nombre = Number(champ.value);
  total.textContent = \`Tu demandes \${nombre} places.\`;
}
`,
  'essai.html': essai('  <script src="essai.js" defer></script>\n', '  <h1>Bac à sable</h1>\n  <button id="bouton" type="button">Clique-moi</button>\n  <p id="message">Rien pour l\'instant.</p>\n'),
  'essai.js': 'const bouton = document.querySelector("#bouton");\nconst message = document.querySelector("#message");\n\nfunction saluer() {\n  message.textContent = "Bonjour !";\n}\n',
};
const JS3 = `// 1. Afficher la liste des matchs
const liste = document.querySelector("#liste");
liste.textContent = "";

for (const match of matchs) {
  const ligne = document.createElement("li");
  let texte = \`Aurora - \${match.adversaire}, \${match.date}, \${match.prix} €\`;
  if (match.places === 0) {
    texte = texte + ", complet";
  }
  ligne.textContent = texte;
  liste.append(ligne);
}

// 2. Calculer le prix d'un groupe
const champ = document.querySelector("#nombre");
const total = document.querySelector("#total");

function calculer() {
  const nombre = Number(champ.value);
  if (nombre >= 1 && nombre <= 6) {
    total.textContent = \`Total : \${nombre * 15} €\`;
  } else {
    total.textContent = "Choisis entre 1 et 6 places.";
  }
}

document.querySelector("#calculer").addEventListener("click", calculer);
`;
const LABEL = '<label for="nombre">Nombre de places</label>\n    <input id="nombre" type="number" min="1" max="6">';

// ===================================================================== prédicats partagés
const TR = 'La trace de la mission est écrite dans le dossier : fait, pourquoi, vérifié';
const trace = { t: TR, c: L => W.traced(L) };
const online = t => ({ t, c: L => L.code.pubs > 0 && W.synced(L) });
const noErr = L => !W.site.problems(L.code.files).some(p => p.sev === 'err');
const near = (n, tag) => { const K = n.up.kids.filter(x => x.t === 'el'), k = K.indexOf(n); return K.slice(k + 1).find(x => x.tag === tag || /^h[12]$/.test(x.tag)); };
const page = (L, slug) => { const p = C.bySlug(L, slug); return p && p.status === 'publish' ? p : null; };
const total = (L, n, F = L.code.files) => { const g = W.js.open(F, 'reservation.html'); g.type('#nombre', n); g.click('#calculer'); return { t: g.flat('#total'), err: g.errors.length }; };
const rows = (L, data) => { const F = Object.assign({}, L.code.files); if (data) F['donnees.js'] = data; const g = W.js.open(F, 'reservation.html'); return g.qa('#liste li').map(x => norm(W.html.flat(x))); };
const OTHER = 'const matchs = [{ adversaire: "Brest", date: "6 février", prix: 21, places: 3 }, { adversaire: "Metz", date: "20 février", prix: 19, places: 0 }];';
const calcOK = L => total(L, 3).t.replace(/\s/g, '').includes('45€') && total(L, 5).t.replace(/\s/g, '').includes('75€') && !total(L, 3).err;
const calcKO = L => [0, 7, 12].every(n => { const x = total(L, n); return x.t.length >= 8 && !/€/.test(x.t) && !x.err; }) && calcOK(L);
const setP = (L, slug, f) => { const d = clone(C.bySlug(L, slug)); f(d); C.save(L, d); };
const legalBlocks = () => [C.h('Éditeur du site'), C.p(`${O.nom}, ${O.forme} au capital de ${O.capital}.`), C.p(`Siège social : ${O.siege}. ${O.rcs}.`), C.p(`Téléphone : ${O.tel}.`), C.p(`Directeur de la publication : ${O.dir}, président.`), C.h('Hébergeur'), C.p(`Le site est hébergé par ${O.host}, ${O.hostAdr}, téléphone ${O.hostTel}.`)];
const addPage = (L, title, blocks, x) => { const d = Object.assign(C.blank(L, 'page'), { title, blocks, status: 'publish' }, x); C.save(L, d); return d; };
const figures = L => { const n = W.stats.month('2026-12'), o = W.stats.month('2026-11'), num = s => parseFloat(String(s || '').replace(/[\s %+]/g, '').replace(',', '.')); return num(L.form.visites) === n.visits && Math.abs(num(L.form.evol) - (n.visits - o.visits) / o.visits * 100) <= 0.65 && L.form.canal === '2' && num(L.form.mobile) === n.mob; };
const RIVALS = [{ url: 'sorties-paris.example › stades', title: 'Stade Aurora : avis, plan et photos', desc: 'Le stade Aurora vu par les visiteurs. Horaires non confirmés, à vérifier auprès du club.' }, { url: 'annuaire-stades.example › aurora', title: 'Stade Aurora à Paris', desc: 'Fiche du stade Aurora : capacité, année de rénovation, accès.' }, { url: 'forum-tribunes.example › sujet', title: 'À quelle heure ouvrir les portes ?', desc: 'Discussion entre supporters sur les horaires des portes les jours de match.' }];
const PERF = [{ q: 'aurora sport', c: 412, i: 690, p: 1.2 }, { q: 'horaires stade aurora', c: 38, i: 940, p: 8.7 }, { q: 'billetterie aurora', c: 121, i: 410, p: 2.4 }, { q: 'maillot aurora 2026', c: 64, i: 380, p: 4.1 }, { q: 'visite stade paris', c: 9, i: 720, p: 14.3 }, { q: 'parking stade aurora', c: 17, i: 260, p: 6.2 }];
const code = (L, files, main, imgs) => { L.code.files = clone(files); L.code.online = clone(files); L.code.main = main; L.code.images = imgs || {}; };
const STADE = { 'stade.webp': { art: 'stade', ko: 180 } };

// ===================================================================== missions
G.LABS = [
  { id: 'btsweb-1', n: 1, title: 'La page du club', level: 'Fondation', mins: 25, routers: {}, desks: ['code', 'dossier'], firstWindow: 'c:code', docs: ['demande-club'],
    setup: L => { code(L, F1, 'index.html'); L.code.host = 'club.aurora-sport.fr'; },
    brief: `<p>Emma, à la communication, a besoin que la page du club des supporters soit corrigée. Sa demande complète est dans l'onglet <b>Dossier</b>.</p><p>Avance dans l'ordre :</p><ol><li>Lis la demande.</li><li>Dans l'<b>Éditeur</b>, ouvre <code>index.html</code> et corrige. L'aperçu se met à jour tout seul.</li><li>Regarde l'onglet <b>Problèmes</b> : une balise n'est pas fermée.</li><li>Clique sur <b>Publier</b>.</li><li>Écris ta trace dans le dossier.</li></ol><p>Tu ne peux rien casser : « Rétablir » remet la version en ligne, et « Réinitialiser » recommence la mission.</p>`,
    objectives: [
      { t: 'L\'onglet du navigateur affiche « Club des supporters – Aurora »', c: L => /^club des supporters\s*[–—|-]\s*aurora$/.test(norm(W.open(L, 'index.html').flat('title'))) },
      { t: 'Sous « Permanences », une liste à puces donne les trois créneaux demandés', c: L => { const g = W.open(L, 'index.html'), h = g.qa('h2').find(x => norm(W.html.flat(x)) === 'permanences'), u = h && near(h, 'ul'); if (!u || u.tag !== 'ul') return false; const t = u.kids.filter(k => k.tag === 'li').map(x => norm(W.html.flat(x)).replace(/\s/g, '')); return t.length === 3 && /^mardi:?de18ha20h/.test(t[0]) && /^jeudi:?de18ha20h/.test(t[1]) && /^samedidematch:?des16h/.test(t[2]); } },
      { t: 'Le lien « Réserver une place » mène à la billetterie', c: L => W.open(L, 'index.html').qa('a').some(a => norm(W.html.flat(a)) === 'reserver une place' && /^https:\/\/www\.aurora-sport\.fr\/billetterie\/?$/.test(a.attrs.href || '')) },
      { t: 'L\'adresse e-mail du club est un lien mailto:', c: L => W.open(L, 'index.html').qa('a').some(a => norm(a.attrs.href) === 'mailto:supporters@aurora-sport.fr' && W.html.flat(a)) },
      { t: 'index.html n\'a plus aucun problème signalé et garde un seul titre principal', c: L => !W.site.problems({ 'index.html': L.code.files['index.html'] || '' }).length && W.open(L, 'index.html').qa('h1').length === 1 },
      online('La page corrigée est en ligne'), trace],
    hints: ['Commence par le titre : dans <code>index.html</code>, cherche <code>&lt;title&gt;</code>. Son texte est celui de l\'onglet.', 'Une liste, c\'est <code>&lt;ul&gt;</code> autour, et un <code>&lt;li&gt;…&lt;/li&gt;</code> par ligne. Elle remplace les deux paragraphes. Pour le problème signalé, clique dessus : l\'éditeur va à la bonne ligne.', 'Un lien s\'écrit <code>&lt;a href="adresse"&gt;texte&lt;/a&gt;</code>. Pour un e-mail, l\'adresse commence par <code>mailto:</code>, sans espace.', 'La liste complète : <code>&lt;ul&gt;&lt;li&gt;Mardi : de 18 h à 20 h&lt;/li&gt;&lt;li&gt;Jeudi : de 18 h à 20 h&lt;/li&gt;&lt;li&gt;Samedi de match : dès 16 h&lt;/li&gt;&lt;/ul&gt;</code>. Le lien : <code>&lt;a href="https://www.aurora-sport.fr/billetterie/"&gt;Réserver une place&lt;/a&gt;</code>. L\'e-mail : <code>&lt;a href="mailto:supporters@aurora-sport.fr"&gt;supporters@aurora-sport.fr&lt;/a&gt;</code>. Ferme aussi <code>&lt;h2&gt;Nous écrire&lt;/h2&gt;</code>.'],
    solutionSteps: ['Éditeur, <code>index.html</code> : écrire <code>&lt;title&gt;Club des supporters – Aurora&lt;/title&gt;</code>.', 'Remplacer les deux paragraphes des permanences par une liste <code>&lt;ul&gt;</code> de trois <code>&lt;li&gt;</code>.', 'Ajouter le lien « Réserver une place », puis entourer l\'adresse e-mail d\'un lien <code>mailto:</code>.', 'Fermer <code>&lt;/h2&gt;</code> après « Nous écrire » : l\'onglet Problèmes se vide.', 'Publier, vérifier l\'onglet « En ligne », puis écrire la trace.'],
    solve: (L, api) => { L.code.files['index.html'] = OK1; W.publish(L); api.note(L, 'J\'ai corrigé la page du club : titre, liste des horaires et deux liens.', 'Parce que les supporters venaient aux mauvais horaires et appelaient le club.', 'J\'ai contrôlé la version en ligne et cliqué sur chaque lien.'); } },

  { id: 'btsweb-2', n: 2, title: 'Aux couleurs d\'Aurora', level: 'Fondation', mins: 30, routers: {}, desks: ['code', 'dossier'], firstWindow: 'c:code', docs: ['charte'],
    setup: L => { code(L, F2, 'index.html', STADE); },
    brief: `<p>La nouvelle page du club est prête, mais elle ne respecte pas la <b>charte graphique</b> (onglet Dossier). Emma refuse de la publier.</p><ul><li>Applique les couleurs et la police dans <code>style.css</code>.</li><li>Rends chaque texte lisible : l'onglet <b>Audit</b> mesure les contrastes.</li><li>Fais tenir les trois cartes sur une seule colonne sur téléphone (bouton téléphone de l'aperçu).</li><li>Dans <code>index.html</code>, il manque deux choses : la ligne <code>viewport</code> et le texte alternatif de l'image.</li></ul>`,
    objectives: [
      { t: 'L\'en-tête a le vert Aurora en fond et un texte blanc', c: L => { const g = W.open(L, 'index.html'), s = g.css(), h = g.q('header'); return !!h && s.bg(h) === '#0b5d3b' && W.css.hex(s.get(h).color) === '#ffffff'; } },
      { t: 'Le texte courant est en Verdana, couleur encre', c: L => { const g = W.open(L, 'index.html'), s = g.css().get(g.q('.carte p')); return /^["']?verdana/i.test(s['font-family'] || '') && W.css.hex(s.color) === '#22312a'; } },
      { t: 'Le bouton « Réserver une place » est vert, texte blanc', c: L => { const g = W.open(L, 'index.html'), s = g.css(), b = g.q('.bouton'); return !!b && s.bg(b) === '#0b5d3b' && W.css.hex(s.get(b).color) === '#ffffff'; } },
      { t: 'Tous les textes atteignent le contraste minimal', c: L => W.fileAudit(L, 'index.html').ok('contrast') },
      { t: 'Sur téléphone, les cartes tiennent sur une colonne ; sur ordinateur, sur trois', c: L => { const col = w => { const g = W.open(L, 'index.html', { width: w }), s = g.css().get(g.q('.cartes')); return s.display === 'grid' ? String(s['grid-template-columns'] || '1fr').trim().replace(/repeat\(\s*(\d+)\s*,\s*1fr\s*\)/, (m, n) => Array(+n).fill('1fr').join(' ')).split(/\s+/).length : 1; }; return col(390) === 1 && col(1200) === 3 && W.fileAudit(L, 'index.html').ok('viewport'); } },
      { t: 'L\'image du stade a un texte alternatif utile', c: L => { const g = W.open(L, 'index.html'), i = g.q('img'); return W.fileAudit(L, 'index.html').ok('alt') && !!i && words(i.attrs.alt).length >= 2; } },
      online('La page est en ligne'), trace],
    hints: ['Ouvre la charte dans le dossier, puis <code>style.css</code>. Repère la règle qui concerne chaque élément : <code>body</code>, <code>header</code>, <code>.bouton</code>.', 'Dans la règle <code>body</code>, change <code>font-family</code> et <code>color</code>. L\'Audit te dira quel texte manque encore de contraste : regarde la classe <code>.info</code>.', 'Pour le téléphone, il faut deux choses : la ligne <code>&lt;meta name="viewport"…&gt;</code> dans <code>index.html</code>, et une règle <code>@media (max-width: 600px)</code> dans <code>style.css</code>. L\'aide-mémoire les insère pour toi.', 'À la fin de <code>style.css</code> : <code>@media (max-width: 600px) { .cartes { grid-template-columns: 1fr; } }</code>. Vert <code>#0b5d3b</code> pour <code>header</code> et <code>.bouton</code>, encre <code>#22312a</code> pour <code>body</code> et <code>.info</code>, police <code>Verdana, sans-serif</code>. L\'image : <code>alt="Le stade Aurora vu depuis la tribune nord"</code>.'],
    solutionSteps: ['<code>style.css</code>, règle <code>body</code> : <code>font-family: Verdana, sans-serif;</code> et <code>color: #22312a;</code>.', 'Règles <code>header</code> et <code>.bouton</code> : <code>background-color: #0b5d3b;</code>. Règle <code>.info</code> : <code>color: #22312a;</code>.', 'À la fin du fichier, ajouter la règle <code>@media (max-width: 600px)</code> qui met <code>.cartes</code> sur une colonne.', '<code>index.html</code> : ajouter la ligne <code>viewport</code> dans <code>&lt;head&gt;</code> et l\'attribut <code>alt</code> de l\'image.', 'Contrôler avec l\'Audit et l\'aperçu téléphone, publier, écrire la trace.'],
    solve: (L, api) => { L.code.files['index.html'] = club2(VP, ALT); L.code.files['style.css'] = css2(); W.publish(L); api.note(L, 'J\'ai appliqué la charte graphique et adapté la page au téléphone.', 'Parce que les textes étaient illisibles et la page ne ressemblait pas à Aurora.', 'J\'ai relancé l\'audit et regardé la page en largeur téléphone.'); } },

  { id: 'btsweb-3', n: 3, title: 'Une page qui calcule', level: 'Intermédiaire', mins: 35, routers: {}, desks: ['code', 'dossier'], firstWindow: 'c:code', docs: ['demande-resa', 'charte'],
    setup: L => { code(L, F3, 'reservation.html'); L.code.host = 'groupes.aurora-sport.fr'; },
    brief: `<p>Thomas, commercial, tient à jour les matchs dans <code>donnees.js</code>. La page <code>reservation.html</code> doit les afficher, puis calculer le prix d'un groupe. Le script <code>script.js</code> est commencé, mais il s'arrête à la première erreur.</p><p>Lis la demande, puis l'onglet <b>Problèmes</b>. Le fichier <code>essai.js</code> reste à ta disposition pour essayer.</p><p>Ne recopie pas les matchs dans la page : si Thomas change ses données, la liste doit suivre.</p>`,
    objectives: [
      { t: 'La page se charge sans erreur JavaScript', c: L => !W.open(L, 'reservation.html').errors.length && noErr(L) },
      { t: 'La liste vient des données : adversaire, date et prix de chaque match', c: L => { const a = rows(L), b = rows(L, OTHER); return a.length === 3 && a[0].includes('lyon') && a[0].includes('9 janvier') && /16 ?€/.test(a[0]) && b.length === 2 && b[0].includes('brest') && b[0].includes('6 fevrier') && /21 ?€/.test(b[0]); } },
      { t: 'Un match sans place est marqué « complet », et lui seul', c: L => { const a = rows(L), b = rows(L, OTHER); return a.length === 3 && b.length === 2 && a.map(x => /complet/.test(x)).join() === 'false,false,true' && b.map(x => /complet/.test(x)).join() === 'false,true'; } },
      { t: 'Le champ « Nombre de places » a une vraie étiquette', c: L => { const g = W.open(L, 'reservation.html'); return !!g.q('#nombre') && W.fileAudit(L, 'reservation.html').ok('label'); } },
      { t: 'Un clic sur « Calculer » affiche le bon total (3 places : 45 €)', c: calcOK },
      { t: 'En dessous de 1 ou au-delà de 6 places : un message, aucun total', c: calcKO },
      online('Le site est en ligne'), trace],
    hints: ['L\'onglet Problèmes cite <code>null</code> : <code>querySelector</code> n\'a rien trouvé. Compare le nom cherché dans <code>script.js</code> avec l\'<code>id</code> de la liste dans <code>reservation.html</code>.', 'Dans la boucle, complète le texte avec <code>${match.date}</code> et <code>${match.prix}</code>. Ensuite un <code>if (match.places === 0)</code> ajoute « complet ».', 'La fonction <code>calculer</code> existe, mais personne ne l\'appelle : il manque un <code>addEventListener("click", calculer)</code> sur le bouton <code>#calculer</code>. Dans la fonction, un <code>if</code> vérifie que le nombre est entre 1 et 6.', 'Dernière ligne du script : <code>document.querySelector("#calculer").addEventListener("click", calculer);</code>. Dans la fonction : <code>if (nombre &gt;= 1 &amp;&amp; nombre &lt;= 6) { total.textContent = `Total : ${nombre * 15} €`; } else { total.textContent = "Choisis entre 1 et 6 places."; }</code> (<code>&amp;&amp;</code> veut dire « et »). Dans la page : <code>&lt;label for="nombre"&gt;Nombre de places&lt;/label&gt;</code>.'],
    solutionSteps: ['<code>script.js</code> : remplacer <code>"#list"</code> par <code>"#liste"</code>.', 'Dans la boucle : <code>Aurora - ${match.adversaire}, ${match.date}, ${match.prix} €</code>, puis ajouter « complet » si <code>match.places === 0</code>.', 'Dans <code>calculer</code> : un <code>if</code> de 1 à 6 places affiche <code>nombre * 15</code>, sinon un message.', 'Relier le bouton : <code>document.querySelector("#calculer").addEventListener("click", calculer);</code>.', '<code>reservation.html</code> : ajouter <code>&lt;label for="nombre"&gt;Nombre de places&lt;/label&gt;</code>.', 'Essayer 3, 0 et 7 dans l\'aperçu, publier, écrire la trace.'],
    solve: (L, api) => { L.code.files['script.js'] = JS3; L.code.files['reservation.html'] = resa(LABEL); W.publish(L); api.note(L, 'J\'ai relié la liste des matchs aux données et programmé le calcul du prix.', 'Parce que la liste écrite à la main était fausse et décourageait les groupes.', 'J\'ai essayé trois, zéro et sept places, puis changé les données.'); } },

  { id: 'btsweb-4', n: 4, title: 'Annoncer le match', level: 'Intermédiaire', mins: 30, routers: {}, desks: ['cms', 'dossier'], firstWindow: 'c:cms', docs: ['demande-article'],
    setup: L => { L.cms.local = [{ file: 'affiche-9-janvier.webp', art: 'maillot', title: 'Affiche du 9 janvier', ko: 140, src: 'Affiche créée par Emma', lic: 'interne' }, { file: 'IMG_4471.jpg', art: 'stade', title: 'IMG_4471', ko: 6400, src: 'Photo brute de Thomas, non retouchée', lic: 'interne' }];
      L.cms.comments = [{ id: 'k1', post: 'po-2', who: 'Samia', mail: 'samia@exemple.fr', text: 'Très beau match, bravo à l\'équipe ! À quelle heure ouvrent les portes la prochaine fois ?', status: 'pending' }, { id: 'k2', post: 'po-2', who: 'Best Shoes 24', mail: 'promo@best-shoes.example', text: 'Cheap sneakers -80 % click here http://best-shoes.example/win', status: 'pending' }]; },
    brief: `<p>Le site principal, <b>www.aurora-sport.fr</b>, tourne avec un CMS. Emma veut annoncer le match de samedi et te confie quelques réglages. Sa demande est dans le dossier.</p><ul><li>Un contenu en brouillon n'est vu par personne : pense à <b>Publier</b>, ou à <b>Enregistrer</b> si la page est déjà en ligne.</li><li>Regarde le résultat avec « Aller sur le site ».</li></ul>`,
    objectives: [
      { t: 'L\'affiche est dans la médiathèque avec un texte alternatif, et sert d\'image mise en avant', c: L => { const m = L.cms.media.find(x => x.file === 'affiche-9-janvier.webp'), p = L.cms.posts.find(x => x.type === 'post' && x.status === 'publish' && /aurora recoit lyon/.test(norm(x.title))); return !!m && words(m.alt).length >= 3 && !!p && p.feat === m.id; } },
      { t: 'L\'article « Aurora reçoit Lyon le 9 janvier » est publié dans la catégorie Matchs', c: L => L.cms.posts.some(x => x.type === 'post' && x.status === 'publish' && norm(x.title) === 'aurora recoit lyon le 9 janvier' && x.cats.includes('Matchs')) },
      { t: 'Il contient l\'intertitre, la liste des trois informations et le bouton vers la billetterie', c: L => { const p = L.cms.posts.find(x => x.status === 'publish' && /aurora recoit lyon/.test(norm(x.title))); if (!p) return false; const t = p.blocks.filter(b => b.k === 'ul').map(b => norm(b.v)).join(' '), r = p.blocks.find(b => b.k === 'btn' && b.v && C.resolve(L, b.href || '/x-vide').post === C.get(L, 'pg-billet')); return p.blocks.some(b => b.k === 'h' && norm(b.v) === 'informations pratiques') && /19 ?h/.test(t) && /17 ?h/.test(t) && /16 ?€/.test(t) && !!r; } },
      { t: 'La page Billetterie affiche la tribune nord à 16 €', c: L => { const p = page(L, 'billetterie'); return !!p && /tribune nord ?: ?16 ?€/.test(norm(C.textOf(p))) && !/15 ?€/.test(C.textOf(p)); } },
      { t: 'Le menu principal mène à Infos pratiques', c: L => L.cms.menus.main.some(i => C.resolve(L, i.to).post === C.get(L, 'pg-info')) },
      { t: 'Thomas peut écrire un article, mais pas le publier', c: L => C.user(L, 'thomas').role === 'contributor' },
      { t: 'Le commentaire utile est approuvé, la publicité est classée indésirable', c: L => L.cms.comments.find(c => c.id === 'k1').status === 'ok' && L.cms.comments.find(c => c.id === 'k2').status === 'spam' }, trace],
    hints: ['Commence par l\'image : <b>Médias</b>, « Téléverser » l\'affiche, puis remplis son texte alternatif. L\'article sera plus rapide ensuite.', '<b>Articles, Ajouter un article</b>. À droite : la catégorie et l\'image mise en avant. En bas : ajoute un bloc Titre, un bloc Liste (un élément par ligne) et un bloc Bouton.', 'L\'adresse du bouton se règle à droite, onglet <b>Bloc</b> : <code>/billetterie/</code>. Le menu est dans <b>Apparence, Menus</b>. Les rôles sont expliqués sous la liste des <b>Comptes</b>.', 'Rôle de Thomas : <b>Contributeur</b>, le seul qui écrit sans publier. Dans <b>Pages, Billetterie</b>, change « 15 € » en « 16 € » dans la liste, puis <b>Enregistrer</b>. Commentaires : Samia « Approuver », Best Shoes « Indésirable ».'],
    solutionSteps: ['Médias : téléverser <code>affiche-9-janvier.webp</code>, écrire son texte alternatif.', 'Articles, Ajouter : titre, blocs Titre, Liste et Bouton (adresse <code>/billetterie/</code>), catégorie Matchs, image mise en avant, puis Publier.', 'Pages, Billetterie : « Tribune nord : 16 € », Enregistrer.', 'Apparence, Menus : ajouter Infos pratiques au menu principal.', 'Comptes : rôle de Thomas, Contributeur. Commentaires : approuver Samia, classer la publicité en indésirable.', 'Dossier : écrire la trace.'],
    solve: (L, api) => { const m = C.addMedia(L, Object.assign(clone(L.cms.local[0]), { alt: 'Affiche du match Aurora - Lyon du 9 janvier' })); const d = C.blank(L, 'post'); Object.assign(d, { title: 'Aurora reçoit Lyon le 9 janvier', cats: ['Matchs'], feat: m.id, status: 'publish', blocks: [C.p('Premier match de l\'année au stade Aurora.'), C.h('Informations pratiques'), C.ul('Coup d\'envoi à 19 h', 'Ouverture des portes à 17 h', 'Tribune nord : 16 €'), C.btn('Réserver une place', '/billetterie/')] }); C.save(L, d); setP(L, 'billetterie', p => { p.blocks[2].v = p.blocks[2].v.replace('15 €', '16 €'); }); L.cms.menus.main.push({ label: 'Infos pratiques', to: '/infos-pratiques/' }); C.user(L, 'thomas').role = 'contributor'; L.cms.comments[0].status = 'ok'; L.cms.comments[1].status = 'spam'; api.note(L, 'J\'ai publié l\'annonce du match et mis à jour la billetterie.', 'Parce que les supporters cherchent les horaires et les tarifs avant samedi.', 'J\'ai ouvert le site public et suivi le bouton de réservation.'); } },

  { id: 'btsweb-5', n: 5, title: 'Un site en règle', level: 'Intermédiaire', mins: 35, routers: {}, desks: ['cms', 'stats', 'dossier'], firstWindow: 'c:cms', docs: ['societe', 'droit'],
    setup: L => { const m = C.addMedia(L, { file: 'tribune-ambiance.jpg', art: 'supporters', title: 'Ambiance', alt: 'Supporters dans la tribune, écharpes levées', ko: 420, src: 'Trouvée sur un moteur d\'images', lic: 'inconnue' }), n = C.addMedia(L, { file: 'supporters-lina-perrin.webp', art: 'supporters', title: 'Supporters', alt: 'Quatre supporters de dos devant une banderole', ko: 150, src: 'Banque d\'images libres, auteure : Lina Perrin', lic: 'ccby', by: 'Lina Perrin' });
      C.addMedia(L, { file: 'tifo-nc.webp', art: 'supporters', title: 'Tifo', alt: 'Tifo vert et jaune', ko: 170, src: 'Banque d\'images libres, auteur : Joël Marin', lic: 'ccbync', by: 'Joël Marin' });
      addPage(L, 'Le club des supporters', [C.img(m.id), C.p('Rejoins 600 supporters passionnés.')], { slug: 'supporters', author: 'thomas' });
      addPage(L, 'Mentions légales', [C.p('Site réalisé avec passion par Aurora.'), C.p('Tous droits réservés.')], { status: 'draft' });
      addPage(L, 'Politique de confidentialité', [C.p('Les messages envoyés par la page Contact servent à te répondre. Ils sont supprimés après un an.'), C.p('Pour consulter ou effacer tes données : contact@aurora-sport.fr.')]);
      L.stats.priv = { ip: 0, cookie: 24, keep: 36, cross: true }; void n; },
    brief: `<p>Karim prépare un contrôle interne : le site doit respecter le droit. L'<b>aide-mémoire juridique</b> et la <b>fiche de la société</b> sont dans le dossier.</p><ul><li>La page <b>Mentions légales</b> existe, mais en brouillon et presque vide.</li><li>Une photo de la page « Le club des supporters » vient d'un moteur d'images. Une photo libre l'attend dans la médiathèque.</li><li>L'outil <b>Audience</b> mesure le site sans demander l'accord des visiteurs : ses réglages doivent remplir les <b>conditions</b> de l'exemption et suivre les <b>recommandations</b> de la CNIL.</li></ul>`,
    objectives: [
      { t: 'La page Mentions légales est publiée et complète : les sept informations y sont', c: L => { const x = W.legal(L); return !!x.page && x.items.every(i => i.ok); } },
      { t: 'Elle est accessible depuis le pied de page', c: L => W.legal(L).linked },
      { t: 'Aucune page n\'utilise d\'image sans autorisation', c: L => !L.cms.media.some(m => ['inconnue', 'reserve', 'ccbync'].includes(m.lic) && C.usage(L, m.id).length) },
      { t: 'La page des supporters a une photo libre, avec un crédit complet dans sa légende', c: L => { const p = page(L, 'supporters'); return !!p && p.blocks.some(b => { const m = b.k === 'img' && C.media(L, b.m); return m && m.lic === 'ccby' && /cc by 4\.0/.test(norm(m.caption)) && norm(m.caption).includes('lina perrin'); }); } },
      { t: 'La politique de confidentialité annonce la mesure d\'audience et l\'outil utilisé', c: L => W.stats.cnil(L).find(x => x.id === 'info').ok },
      { t: 'L\'outil remplit les conditions de l\'exemption : adresses IP tronquées, aucun recoupement', c: L => W.stats.cnil(L).filter(x => !x.rec).every(x => x.ok) },
      { t: 'Il suit les durées recommandées par la CNIL : traceur de 13 mois au plus, données gardées 25 mois au plus', c: L => W.stats.cnil(L).filter(x => x.id === 'cookie' || x.id === 'keep').every(x => x.ok) }, trace],
    hints: ['Ouvre la fiche de la société d\'un côté, la page <b>Mentions légales</b> de l\'autre (Pages, Brouillons). Ajoute des blocs Paragraphe.', 'Deux parties suffisent : l\'éditeur (Aurora) et l\'hébergeur (Ondalis). N\'oublie ni le directeur de la publication, ni le téléphone de l\'hébergeur. Puis <b>Publier</b>, et <b>Apparence, Menus, Pied de page</b>.', 'Médias, onglet <b>Liste et droits</b> : une photo est « d\'origine inconnue ». Remplace-la dans la page par celle de Lina Perrin, et mets le crédit dans la <b>légende</b> de cette photo. Pas celle en « NC » : Aurora est une entreprise.', 'Légende : <b>Photo : Lina Perrin, CC BY 4.0</b>. Confidentialité, un paragraphe de plus : « Nous utilisons Matomo pour la mesure d\'audience du site. » Audience, Vie privée. Conditions : 2 octets masqués, recoupement décoché. Recommandations : 13 mois pour le traceur, 25 mois pour les données.'],
    solutionSteps: ['Pages, Mentions légales : écrire les sept informations de la fiche, puis Publier.', 'Apparence, Menus, Pied de page : ajouter Mentions légales.', 'Page « Le club des supporters » : remplacer l\'image par <code>supporters-lina-perrin.webp</code>, enregistrer.', 'Médias : légende « Photo : Lina Perrin, CC BY 4.0 ».', 'Politique de confidentialité : ajouter la phrase sur Matomo et la mesure d\'audience.', 'Audience, Vie privée : masquer 2 octets et décocher le recoupement (conditions), puis choisir 13 mois et 25 mois (recommandations). Puis la trace.'],
    solve: (L, api) => { setP(L, 'mentions-legales', p => { p.blocks = legalBlocks(); p.status = 'publish'; }); L.cms.menus.foot.push({ label: 'Mentions légales', to: '/mentions-legales/' }); const m = L.cms.media.find(x => x.by === 'Lina Perrin'); m.caption = 'Photo : Lina Perrin, CC BY 4.0'; setP(L, 'supporters', p => { p.blocks[0].m = m.id; }); setP(L, 'politique-de-confidentialite', p => { p.blocks.push(C.p('Nous utilisons Matomo pour la mesure d\'audience du site. Les données sont conservées 25 mois.')); }); L.stats.priv = { ip: 2, cookie: 13, keep: 25, cross: false }; api.note(L, 'J\'ai complété les mentions légales et remplacé une photo sans autorisation.', 'Parce que la loi oblige l\'éditeur à s\'identifier et protège les auteurs.', 'J\'ai relu la page publique et comparé avec la fiche de la société.'); } },

  { id: 'btsweb-6', n: 6, title: 'Introuvable', level: 'Avancé', mins: 35, routers: {}, desks: ['search', 'cms', 'dossier'], firstWindow: 'c:search', docs: ['demande-seo'],
    setup: L => { L.cms.set.noindex = true; L.cms.menus.foot.push({ label: 'Mentions légales', to: '/mentions-legales/' }); addPage(L, 'Mentions légales', legalBlocks()); setP(L, 'accueil', p => { p.blocks[3].v = 'Tu prépares ta visite ? Alors <a href="/infos-pratiques/">cliquez ici</a>.'; }); L.seo.rivals = RIVALS; L.seo.perf = PERF; L.now += 7 * W.DAY; Object.keys(L.seo.index).concat('mentions-legales').forEach(s => W.seo.crawl(L, '/' + s)); W.seo.crawl(L, '/horaires'); },
    brief: `<p>Le site a disparu des moteurs de recherche depuis la maintenance. Karim t'a écrit (dossier).</p><p>Travaille en enquêteur : fais d'abord la recherche d'un visiteur, puis <b>inspecte</b> une adresse, trouve la cause, corrige dans le CMS. Enfin, demande au robot de repasser : tant qu'il n'est pas revenu, son index reste l'ancien.</p>`,
    objectives: [
      { t: 'Le site autorise de nouveau l\'indexation', c: L => !L.cms.set.noindex },
      { t: 'La page des horaires a un titre SEO précis (10 à 65 caractères, avec horaires et stade)', c: L => { const p = C.get(L, 'pg-info'), t = (p.seo.title || '').trim(); return p.status === 'publish' && t.length >= 10 && t.length <= 65 && /horaires?/.test(norm(t)) && /stade/.test(norm(t)); } },
      { t: 'Elle a une méta description de 50 à 160 caractères', c: L => { const n = (C.get(L, 'pg-info').seo.desc || '').trim().length; return n >= 50 && n <= 160; } },
      { t: 'L\'ancienne adresse /horaires/ redirige vers cette page', c: L => { const r = C.resolve(L, '/horaires/'); return r.code === 301 && r.post.id === 'pg-info'; } },
      { t: 'Le lien de l\'accueil dit où il mène', c: L => { const p = C.get(L, 'pg-home'), g = C.page(L, p); return C.audit(L, p).ok('link') && g.qa('main a').some(a => C.resolve(L, a.attrs.href || '/x-vide').post === C.get(L, 'pg-info')); } },
      { t: 'Le sitemap a été envoyé et lu', c: L => L.seo.maps.some(m => m.url === W.seo.SITEMAP && m.ok) },
      { t: 'La page est première sur « horaires stade aurora »', c: L => W.seo.rank(L, 'horaires stade aurora', 'infos-pratiques') === 1 }, trace],
    hints: ['Console de recherche, <b>Inspection de l\'URL</b> : colle <code>https://www.aurora-sport.fr/infos-pratiques/</code>. Le verdict nomme la cause.', 'La balise <code>noindex</code> apparaît sur toutes les pages : c\'est un réglage du CMS entier. Cherche dans <b>Réglages, Lecture</b>.', 'Page <b>Infos pratiques</b>, panneau de droite, <b>Référencement</b>. Écris avec les mots des visiteurs. La redirection est dans <b>Outils, Redirections</b>. Ensuite seulement, envoie le sitemap : son adresse est donnée dans la page Sitemaps.', 'Titre SEO : <b>Horaires et accès du stade Aurora</b>. Description : « Horaires d\'ouverture du stade Aurora, jours de match, tramway et parking : tout pour préparer ta visite. » Redirection : <code>/horaires/</code> vers <code>/infos-pratiques/</code>. Accueil : lien « voir les horaires et l\'accès ». Sitemap : <code>wp-sitemap.xml</code>.'],
    solutionSteps: ['Inspection de l\'URL : « Exclue par la balise noindex ».', 'CMS, Réglages, Lecture : décocher « Demander aux moteurs de recherche de ne pas indexer ce site ».', 'Page Infos pratiques, Référencement : titre SEO et méta description, puis Enregistrer.', 'Outils, Redirections : <code>/horaires/</code> vers <code>/infos-pratiques/</code>.', 'Page d\'accueil : remplacer « cliquez ici » par un texte de lien explicite, Enregistrer.', 'Sitemaps : envoyer <code>wp-sitemap.xml</code>. Vérifier la position dans le moteur, puis écrire la trace.'],
    solve: (L, api) => { L.cms.set.noindex = false; setP(L, 'infos-pratiques', p => { p.seo.title = 'Horaires et accès du stade Aurora'; p.seo.desc = 'Horaires d\'ouverture du stade Aurora, jours de match, tramway et parking : tout pour préparer ta visite.'; }); L.cms.redirects.push({ from: '/horaires/', to: '/infos-pratiques/' }); setP(L, 'accueil', p => { p.blocks[3].v = 'Tu prépares ta visite ? <a href="/infos-pratiques/">Voir les horaires et l\'accès au stade</a>.'; }); W.seo.submit(L, W.seo.SITEMAP); api.note(L, 'J\'ai rendu le site visible des moteurs et réécrit le titre des horaires.', 'Parce qu\'une case cochée pendant la maintenance interdisait l\'indexation.', 'J\'ai inspecté l\'adresse puis refait la recherche d\'un visiteur.'); } },

  { id: 'btsweb-7', n: 7, title: 'L\'image et les chiffres', level: 'Avancé', mins: 40, routers: {}, desks: ['stats', 'avis', 'dossier'], firstWindow: 'c:stats', docs: ['demande-audience', 'avis-guide'],
    setup: L => { L.now += 9 * W.DAY; L.formId = 'audience'; L.form = {}; L.rep = { proofs: [], domains: [{ id: 'd1', name: 'aurora-sport.shop', reg: 'Enregistré il y a 6 jours, propriétaire masqué', d: 'Reprend notre logo et vend des « maillots officiels » à 19 €. Aucune mention légale, paiement par virement seulement.' }, { id: 'd2', name: 'aurora-sports-lannion.fr', reg: 'Enregistré en 2009', d: 'Site d\'un club de tennis breton qui s\'appelle Aurora Sports. Ses propres couleurs, son adresse, ses mentions légales.' }],
      reviews: [{ id: 'r1', who: 'Nadia B.', stars: 2, date: 'il y a 4 jours', info: '12 avis publiés', text: 'Quarante minutes d\'attente à l\'entrée de la tribune est, avec deux enfants. Une seule porte ouverte sur trois. Dommage, le match était superbe.', keys: ['attente', 'attendu', 'porte', 'entrée', 'file'] }, { id: 'r2', who: 'Sport Discount Paris', stars: 1, date: 'il y a 2 jours', info: '1 avis publié', text: 'Boutique hors de prix, n\'y allez pas. Les mêmes maillots sont bien moins chers chez Sport Discount, rue voisine !', keys: ['boutique', 'maillot', 'prix'] }, { id: 'r3', who: 'Julien', stars: 5, date: 'il y a 1 semaine', info: '4 avis publiés', text: 'Visite guidée passionnante, merci au guide.', keys: ['visite', 'guide'] }, { id: 'r4', who: 'Paul T.', stars: 3, date: 'il y a 2 semaines', info: '27 avis publiés', text: 'Bon stade, mais les frites sont froides et chères.', keys: ['frites', 'buvette', 'chères'] }] }; },
    brief: `<p>Karim présente le site à la direction vendredi. Il te demande un compte rendu d'audience, un lien de campagne, et de t'occuper des avis (dossier).</p><p>Les chiffres se <b>lisent</b> dans l'outil Audience et se <b>rapportent</b> dans le formulaire du dossier. Pense à la vue « Comparer deux mois ».</p>`,
    objectives: [
      { t: 'Le compte rendu donne les quatre bons chiffres de décembre', c: figures },
      { t: 'La recommandation est la bonne, avec un motif chiffré', c: L => L.form.reco === 'mob' && words(L.form.motif).length >= 8 && /\d/.test(L.form.motif || '') },
      { t: 'Le lien de campagne vers la billetterie est prêt pour la newsletter', c: L => L.stats.camps.some(c => c.page === 'billetterie' && c.name === 'match-6-fevrier' && c.source === 'newsletter') },
      { t: 'La réponse à Nadia passe tous les points de la relecture', c: L => { const r = W.rep.get(L, 'r1'); return !!r.reply && W.rep.good(r.reply, r); } },
      { t: 'Le faux avis est signalé avec le bon motif, preuve conservée avant', c: L => { const r = W.rep.get(L, 'r2'); return r.flag === 'fake' && r.pre && L.rep.proofs.some(p => p.id === 'r2'); } },
      { t: 'Tu as répondu, et aucun avis honnête n\'est signalé', c: L => L.rep.reviews.some(r => r.reply) && !['r1', 'r3', 'r4'].some(i => W.rep.get(L, i).flag) },
      { t: 'Le site qui usurpe le nom d\'Aurora est transmis à Karim avec une preuve ; l\'autre est laissé tranquille', c: L => { const [a, b] = L.rep.domains; return a.act === 'esc' && L.rep.proofs.some(p => p.id === 'd1') && b.act !== 'esc' && b.act !== 'angry'; } }, trace],
    hints: ['Audience, <b>Comparer deux mois</b> : visites, évolution, smartphones et canaux y sont côte à côte. Attention : le canal le plus gros n\'est pas celui qui progresse le plus.', 'Pour la recommandation, cherche <b>deux chiffres qui se confirment</b> : la part des smartphones et le taux de sortie de la billetterie montent ensemble.', 'Avis : clique sur « Répondre » sous l\'avis de Nadia. La relecture à droite passe au vert point par point. Pour le concurrent : <b>Capturer la preuve</b> d\'abord, <b>Signaler</b> ensuite.', 'Exemple : « Bonjour Nadia, merci pour ce retour et toutes nos excuses pour cette attente. Une seule porte était ouverte, c\'est une erreur de notre part. Les trois portes seront ouvertes au prochain match. Écrivez-nous à contact@aurora-sport.fr. » Chiffres : 7521 visites, +7,6 %, Réseaux sociaux, 68 %. Domaine à transmettre : <code>aurora-sport.shop</code>.'],
    solutionSteps: ['Audience, Comparer deux mois : 7 521 visites, +7,6 %, Réseaux sociaux, 68 % de smartphones.', 'Dossier, Compte rendu : reporter les chiffres, recommander de tester la billetterie sur téléphone, avec un motif chiffré.', 'Audience, Générateur d\'URL : <code>https://www.aurora-sport.fr/billetterie/</code>, <code>match-6-fevrier</code>, <code>newsletter</code>.', 'Avis : répondre à Nadia jusqu\'à ce que la relecture soit entièrement verte.', 'Avis de Sport Discount Paris : capturer la preuve, puis signaler comme avis faux ou de concurrent.', 'Veille du nom : capturer <code>aurora-sport.shop</code> et le transmettre à Karim. Écrire la trace.'],
    solve: (L, api) => { const n = W.stats.month('2026-12'); L.form = { visites: String(n.visits), evol: '7,6', canal: '2', mobile: String(n.mob), reco: 'mob', motif: 'Le mobile atteint 68 % des visites et le taux de sortie de la billetterie passe de 47 à 64 %.' }; L.stats.camps.push(W.stats.campaign('https://www.aurora-sport.fr/billetterie/', 'match-6-fevrier', 'newsletter')); W.rep.get(L, 'r1').reply = 'Bonjour Nadia, merci pour ce retour et toutes nos excuses pour cette attente. Une seule porte était ouverte, c\'est une erreur de notre part. Les trois portes seront ouvertes au prochain match. Écrivez-nous à contact@aurora-sport.fr si vous avez une question.'; W.ev(L, 'reply', { id: 'r1', ok: true }); L.rep.proofs.push({ id: 'r2', at: L.now, what: 'Avis de Sport Discount Paris', url: 'https://fiche-etablissement.example/aurora/avis/r2', txt: W.rep.get(L, 'r2').text }, { id: 'd1', at: L.now, what: 'Page d\'accueil de aurora-sport.shop', url: 'https://aurora-sport.shop/', txt: L.rep.domains[0].d }); Object.assign(W.rep.get(L, 'r2'), { flag: 'fake', pre: true }); L.rep.domains[0].act = 'esc'; api.note(L, 'J\'ai rédigé le compte rendu d\'audience et traité les avis du mois.', 'Parce que la direction décide sur des chiffres et que les clients lisent les avis.', 'J\'ai comparé chaque chiffre avec l\'outil et relu ma réponse.'); } },

  { id: 'btsweb-8', n: 8, title: 'Samedi, tout doit marcher', level: 'Avancé', mins: 45, routers: {}, desks: ['code', 'cms', 'search', 'avis', 'dossier'], firstWindow: 'c:dossier', docs: ['demande-finale', 'charte', 'societe', 'avis-guide'],
    setup: L => { L.now = Date.UTC(2027, 1, 4, 8, 30); L.formId = 'bilan'; L.form = {}; L.code.host = 'groupes.aurora-sport.fr';
      const img = a => `    <img src="stade.webp"${a}>`; code(L, { 'reservation.html': resa(LABEL, img('')), 'style.css': STYLE3.replace('main {\n', 'main {\n  color: #a8b5ae;\n'), 'donnees.js': DATA, 'script.js': JS3.replace('const champ = document.querySelector("#nombre");', 'const champs = document.querySelector("#nombre");').replace('nombre * 15', 'nombre + 15') }, 'reservation.html', STADE);
      addPage(L, 'Mentions légales', legalBlocks().filter((b, k) => k !== 4 && k !== 6)); L.cms.menus.foot.push({ label: 'Mentions légales', to: '/mentions-legales/' }); setP(L, 'billetterie', p => { p.blocks[2].v = p.blocks[2].v.replace('15 €', '16 €'); p.status = 'draft'; }); L.seo.rivals = RIVALS; L.seo.perf = PERF; ['billetterie', 'mentions-legales'].forEach(s => W.seo.crawl(L, '/' + s));
      L.rep = { proofs: [], domains: [], reviews: [{ id: 'r9', who: 'Marc D.', stars: 1, date: 'hier', info: '8 avis publiés', text: 'Impossible de réserver pour mon association : la page ne calcule rien et la billetterie affiche une erreur. J\'ai perdu ma soirée !', keys: ['réserv', 'billetterie', 'page', 'site', 'erreur'] }] }; },
    brief: `<p>Jeudi matin. Le match contre Nantes a lieu samedi, et plusieurs choses sont tombées en panne depuis hier soir. La demande de Karim est dans le <b>Dossier</b>.</p><p>Tu travailles seul : personne ne te dira où cliquer. Note l'ordre dans lequel tu traites les points, et pourquoi. Le plus gênant pour les visiteurs passe en premier.</p>`,
    objectives: [
      { t: 'La réservation calcule juste : 3 places donnent 45 €, 7 places un message', c: L => calcKO(L) && !W.open(L, 'reservation.html').errors.length },
      { t: 'La page Réservation atteint 100 en accessibilité', c: L => W.fileAudit(L, 'reservation.html').a11y === 100 && words((W.open(L, 'reservation.html').q('img') || { attrs: { alt: 'image retirée' } }).attrs.alt).length >= 2 },
      { t: 'Cette page corrigée est en ligne', c: L => L.code.pubs > 0 && W.synced(L) },
      { t: 'La page Billetterie répond de nouveau, avec le tarif du match contre Nantes', c: L => { const r = C.resolve(L, '/billetterie/'); return r.code === 200 && r.post.id === 'pg-billet' && /aurora ?[-–] ?nantes ?: ?18 ?€/.test(norm(C.textOf(r.post))); } },
      { t: 'Les mentions légales sont complètes et accessibles', c: L => { const x = W.legal(L); return !!x.page && x.items.every(i => i.ok) && x.linked; } },
      { t: 'Le moteur a relu la Billetterie : elle est indexée avec le nouveau tarif', c: L => { const e = L.seo.index.billetterie; return !!e && e.state === 'ok' && /nantes/.test(norm(e.text)); } },
      { t: 'La réponse à Marc passe tous les points de la relecture', c: L => { const r = W.rep.get(L, 'r9'); return !!r.reply && W.rep.good(r.reply, r); } },
      { t: 'Le bilan pour Karim donne la cause, le compte rendu et la mesure à prendre', c: L => L.form.cause === 'js' && L.form.suite === 'copy' && words(L.form.texte).length >= 25 }, trace],
    hints: ['Deux pannes bloquent les ventes : la page Réservation et la page Billetterie. Commence par elles. Le reste peut attendre une heure.', 'Éditeur : l\'onglet <b>Problèmes</b> ne dit pas tout, car l\'erreur ne survient qu\'au clic. Essaie le bouton dans l\'aperçu, puis lis la <b>Console</b>. Une fois le calcul relancé, vérifie le <b>résultat</b>, pas seulement l\'absence d\'erreur.', 'CMS : la Billetterie est repassée en <b>brouillon</b>. Mentions légales : compare avec la fiche, il manque deux informations. Après publication, <b>Inspection de l\'URL</b> puis « Demander une indexation ».', '<code>script.js</code> : <code>const champ</code> (sans s) et <code>nombre * 15</code>. <code>style.css</code> : retire <code>color: #a8b5ae;</code> de la règle <code>main</code>. Image : <code>alt="Le stade Aurora vu depuis la tribune nord"</code>. Mentions : « Directeur de la publication : Gérard Blanc » et « Le site est hébergé par Ondalis SAS, 8 rue des Câbles, 69000 Lyon, téléphone 04 65 71 20 00 ».'],
    solutionSteps: ['<code>script.js</code> : <code>champs</code> devient <code>champ</code>, <code>nombre + 15</code> devient <code>nombre * 15</code>. Essayer 3 et 7.', '<code>style.css</code> : retirer la couleur trop claire de <code>main</code>. <code>reservation.html</code> : écrire le texte alternatif. Audit à 100, puis Publier.', 'CMS, Billetterie : ajouter « Aurora - Nantes : 18 € » à la liste, puis Publier.', 'Mentions légales : ajouter le directeur de la publication et l\'hébergeur, Enregistrer.', 'Console de recherche : inspecter <code>/billetterie/</code>, demander une indexation.', 'Répondre à Marc, remplir le bilan, écrire la trace.'],
    solve: (L, api) => { L.code.files['script.js'] = JS3; L.code.files['style.css'] = STYLE3; L.code.files['reservation.html'] = resa(LABEL, `    <img src="stade.webp"${ALT}>`); W.publish(L); setP(L, 'billetterie', p => { p.blocks[2].v += '\nAurora - Nantes : 18 €'; p.status = 'publish'; }); setP(L, 'mentions-legales', p => { p.blocks = legalBlocks(); }); W.seo.crawl(L, '/billetterie'); W.rep.get(L, 'r9').reply = 'Bonjour Marc, toutes nos excuses pour cette soirée perdue. La page de réservation et la billetterie étaient en erreur ; elles sont corrigées depuis ce matin. Écrivez-nous à contact@aurora-sport.fr, nous réservons vos places avec vous.'; L.form = { cause: 'js', suite: 'copy', texte: 'La page de réservation ne calculait plus et la billetterie répondait 404. J\'ai corrigé le nom d\'une variable et une opération dans le script, puis remis la billetterie en ligne avec le tarif du match. J\'ai essayé trois et sept places, suivi les liens et demandé une nouvelle indexation.' }; api.note(L, 'J\'ai remis en service la réservation et la billetterie avant le match.', 'Parce que les visiteurs ne pouvaient plus acheter de places pour samedi.', 'J\'ai testé les calculs, suivi les liens et relu les pages publiques.'); } },
];
})(typeof window !== 'undefined' ? window : globalThis);

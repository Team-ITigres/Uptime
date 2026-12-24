/* Uptime — module E5 « Portfolio et oral » (#bts-e5). Page provisoire : l'épreuve, ses règles, un premier brouillon.
   Bibliothèque commune : app/bts-mod.js. Données à venir : bts/e5/. Contrat : tools/bts/MODULES.md. */
(function (G) {
'use strict';
const U = G.Uptime, BM = U.btsMod;
const MOD = 'e5';
// ready: true dès que le module a son contenu : la carte de #bts perd « À venir » et l'avancement s'affiche
BM.define({ id: MOD, ready: false, icon: 'say', kicker: 'Épreuve E5', name: 'Portfolio et oral', text: 'Préparer ton dossier en ligne, raconter ce que tu as fait et t\'entraîner aux questions du jury.' });

U.views['bts-e5'] = main => {
  main.innerHTML = BM.page(MOD, { lead: 'L\'épreuve « Support et mise à disposition de services informatiques » : tu racontes ton parcours et tes réalisations, preuves en main.', body: `
    <p class="bx-soon">${U.icon('clock')}<span><b>Contenu en préparation.</b> Les outils pour ton portfolio et l'entraînement à l'oral arrivent. Voici déjà l'épreuve, et de quoi noter tes idées.</span></p>
    ${BM.sec('exam', 'L\'épreuve', BM.facts([
      ['Forme', 'Oral de 40 minutes'], ['Coefficient', '4'],
      ['Déroulement', ['10 minutes au plus : tu présentes ton parcours et tu justifies comment tu as acquis les compétences du bloc 1.', '30 minutes d\'échange : retour sur ton parcours, puis une ou plusieurs réalisations en détail.']],
      ['Jury', 'Un enseignant de la spécialité et un professionnel (ou, à défaut, un second enseignant)'],
      ['Dossier à rendre', ['Un portfolio en ligne.', 'Le tableau de synthèse de tes réalisations, sur le modèle officiel de ta session.', 'Tes attestations de stage ou certificats de travail.']],
      ['Pénalités de la session 2026', ['Portfolio inaccessible : 10 points.', 'Tableau de synthèse absent : 2 points.']],
      ['Dossier non conforme', 'Dossier absent ou en retard, stage trop court, documents non signés : l\'épreuve est « non valide ». Tu n\'es pas interrogé et tu n\'as pas le diplôme.'],
    ]) + '<p class="mut bx-small">Règles de la session 2026. Vérifie la circulaire de ta session auprès de ton académie.</p>')}
    ${BM.real('Pour la construire chez toi : [Monter son labo](#bts-labo).')}
    ${BM.sec('idees', 'Commence maintenant', BM.editor(MOD, { key: 'idees', label: 'Mes idées de réalisations', hint: 'Une ligne par idée : ce que tu as fait, pour qui, et la preuve que tu peux montrer. Un stage, un emploi ou un service rendu à une association peuvent convenir.' }))}
    ${BM.panel()}` });
  BM.bind(main, MOD);
};
})(window);

/* Uptime — module E7 « Études de cas » (#bts-e7). Page provisoire : l'épreuve, puis une auto-évaluation du bloc 3.
   Bibliothèque commune : app/bts-mod.js. Données à venir : bts/e7/. Contrat : tools/bts/MODULES.md. */
(function (G) {
'use strict';
const U = G.Uptime, BM = U.btsMod;
const MOD = 'e7';
// ready: true dès que le module a son contenu : la carte de #bts perd « À venir » et l'avancement s'affiche
BM.define({ id: MOD, ready: false, icon: 'list', kicker: 'Épreuve E7', name: 'Études de cas', text: 'Lire un dossier, organiser tes 4 heures et rédiger des réponses, avec des corrigés.' });

U.views['bts-e7'] = main => {
  const crits = BM.COMPS.filter(c => c[0].startsWith('B3.')).map(([k, name]) => ['bilan.' + k, `${name} (${k})`]);
  main.innerHTML = BM.page(MOD, { lead: 'L\'épreuve « Cybersécurité des services informatiques » : une situation d\'entreprise, des documents, et des réponses à rédiger.', body: `
    <p class="bx-soon">${U.icon('clock')}<span><b>Contenu en préparation.</b> Les sujets d'entraînement et leurs corrigés arrivent. Voici déjà l'épreuve, et de quoi faire le point.</span></p>
    ${BM.sec('exam', 'L\'épreuve', BM.facts([
      ['Forme', 'Étude de cas écrite de 4 heures'], ['Coefficient', '4'],
      ['Date', 'Le même jour pour tous. Pour la session 2026, c\'était le 21 mai 2026.'],
      ['Le sujet', 'Une situation construite à partir d\'un cas réel, découpée en plusieurs dossiers sur des missions différentes. Un dossier documentaire donne le contexte, l\'architecture, les moyens, le cadre juridique et les besoins.'],
      ['Dossier à rendre', 'Aucun avant l\'épreuve : tu rends ta copie.'],
      ['Observé en 2022 et 2023', 'Deux ou trois dossiers, 80 points au total, 18 à 19 pages dont 12 à 13 de documents. Ce n\'est pas une règle : ta session peut être différente.'],
    ]) + '<p class="mut bx-small">Vérifie la date et les consignes de ta session sur ta convocation.</p>')}
    ${BM.sec('point', 'Fais le point sur le bloc 3', `<p class="mut u-xhint">Où en es-tu aujourd'hui ? Sois honnête : personne d'autre ne voit tes réponses. Les cinq niveaux sont ceux des grilles d'oral du BTS.</p>${BM.grid(MOD, crits)}`)}
    ${BM.panel()}` });
  BM.bind(main, MOD);
};
})(window);

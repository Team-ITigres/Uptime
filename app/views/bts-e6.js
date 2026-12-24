/* Uptime — module E6 « Épreuve pratique » (#bts-e6). Page provisoire : l'épreuve, ses règles, un premier brouillon.
   Bibliothèque commune : app/bts-mod.js. Données à venir : bts/e6/. Contrat : tools/bts/MODULES.md. */
(function (G) {
'use strict';
const U = G.Uptime, BM = U.btsMod;
const MOD = 'e6';
// ready: true dès que le module a son contenu : la carte de #bts perd « À venir » et l'avancement s'affiche
BM.define({ id: MOD, ready: false, icon: 'terminal', kicker: 'Épreuve E6', name: 'Épreuve pratique', text: 'Décrire tes deux réalisations, puis t\'exercer au rythme de l\'épreuve, chronomètre en main.' });

U.views['bts-e6'] = main => {
  main.innerHTML = BM.page(MOD, { lead: 'L\'épreuve « Administration des systèmes et des réseaux » : le jury part d\'une de tes réalisations et te demande de la faire évoluer.', body: `
    <p class="bx-soon">${U.icon('clock')}<span><b>Contenu en préparation.</b> Les fiches guidées et les épreuves d'entraînement arrivent. Voici déjà l'épreuve, et de quoi noter tes idées.</span></p>
    ${BM.sec('exam', 'L\'épreuve', BM.facts([
      ['Forme', 'Pratique et oral : 40 minutes d\'entretien au plus, et 1 h 30 de préparation'], ['Coefficient', '4'],
      ['Déroulement', ['Préparation, 30 minutes : tu étudies sur table une expression de besoins, écrite par le jury à partir d\'une de tes deux réalisations.', 'Entretien, 20 minutes au plus : ton analyse, tes choix, ta démarche.', 'Réalisation, 1 heure : tu travailles seul sur l\'environnement technique.', 'Entretien, 20 minutes au plus : tu montres que la solution fonctionne et tu réponds aux questions.']],
      ['Jury', 'Deux enseignants des blocs professionnels, dont au moins un de la spécialité SISR'],
      ['Dossier à rendre', ['Deux fiches descriptives de réalisation professionnelle, sur le modèle officiel de ta session.', 'Leurs documents : ressources, schémas, documentation.', 'Ensemble, les deux réalisations couvrent toutes les compétences du bloc 2.']],
      ['Pendant l\'épreuve', 'Internet est autorisé. Communiquer avec quelqu\'un ne l\'est pas.'],
      ['Pénalités de la session 2026', ['Une réalisation absente : 10 points. Les deux : 20 points.', 'Environnement non conforme à l\'annexe II.E : jusqu\'à 15 points.']],
      ['Dossier non conforme', 'Dossier absent ou en retard, stage trop court, documents non signés : l\'épreuve est « non valide ». Tu n\'es pas interrogé et tu n\'as pas le diplôme.'],
    ]) + '<p class="mut bx-small">Règles de la session 2026. Vérifie la circulaire de ta session auprès de ton académie. Demande tôt au centre d\'examen quel matériel sera disponible.</p>')}
    ${BM.real('Pour la construire chez toi : [Monter son labo](#bts-labo).')}
    ${BM.sec('idees', 'Commence maintenant', BM.editor(MOD, { key: 'idees', label: 'Mes deux réalisations possibles', hint: 'Pour chacune : le besoin de l\'organisation, ce que tu montes, le matériel. Des exemples : [six réalisations types](#bts-labo-realisations).' }))}
    ${BM.panel()}` });
  BM.bind(main, MOD);
};
})(window);

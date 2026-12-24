/* Module E6 : le jour J. Règles, durées et pénalités : tools/bts/SISR.md (a), circulaire de la session 2026. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6.jour = {
  run: [
    ["Préparation 1", "30 min", "Tu es à une table, avec une **expression de besoins** écrite par le jury à partir d'une de tes deux réalisations. Tu ne touches pas encore aux machines.",
      ["5 min : lis deux fois. Souligne qui demande, ce qui doit marcher, ce qui est interdit.", "10 min : schéma, adresses, équipements touchés.", "10 min : ton choix, une solution écartée, l'ordre de travail, le retour arrière.", "5 min : la liste des tests, et deux questions à poser au jury."]],
    ["Entretien 1", "20 min au plus", "Tu présentes ton analyse, tes spécifications, tes outils et ta démarche. Le jury questionne. Il peut te faire **ajuster ta démarche** : ce n'est pas une sanction.",
      ["Commence par reformuler le besoin en deux phrases.", "Montre ton schéma. Annonce ce que tu feras dans l'heure, et ce que tu laisseras de côté.", "Si le jury change une contrainte, réfléchis à voix haute, puis note le changement."]],
    ["Préparation 2", "1 h", "Tu réalises, **seul**, dans l'environnement technique.",
      ["Vérifie d'abord que l'existant marche, et sauvegarde-le.", "Une étape, un test. N'enchaîne pas trois réglages sans vérifier.", "À 45 minutes, arrête d'ajouter. Teste, enregistre, prépare ce que tu vas montrer.", "Bloqué depuis dix minutes ? Reviens en arrière, garde ce qui marche, et explique-le."]],
    ["Entretien 2", "20 min au plus", "La **recette** : tu montres que la solution répond au besoin, tu justifies, tu réponds aux questions.",
      ["Suis ton cahier de tests. Annonce ce que tu attends avant d'appuyer sur Entrée.", "Montre au moins un refus.", "Un test échoue ? Dis-le toi-même, avec ton hypothèse et la prochaine vérification.", "Termine par ce que tu ferais avec une journée de plus."]],
  ],
  rules: [
    ["Internet", "Autorisé. Prépare tes marque-pages : documentations officielles, ta propre documentation."],
    ["Communiquer avec quelqu'un", "Interdit : ni message, ni appel, ni forum où tu poserais une question. Ferme tes messageries avant de commencer."],
    ["Assistants d'intelligence artificielle", "Nos sources n'en parlent pas. Pose la question par écrit à ton centre, et ne compte pas dessus."],
    ["Tes documents", "Ton dossier numérique : les deux fiches, les schémas, la documentation. Demande au centre sous quelle forme les apporter."],
    ["Le jury", "Deux enseignants des blocs professionnels, dont au moins un de la spécialité SISR."],
    ["Coefficient", "4, comme E5 et E7."],
  ],
  gear: [
    ["Le matériel du centre", "Demande la liste tôt et par écrit : marques, versions, droits d'administration, accès à internet, façon d'importer tes machines virtuelles. Demande aussi s'il est possible de le voir avant."],
    ["Ton propre matériel", "Un candidat individuel ou à distance peut passer l'épreuve sur le matériel du centre ou sur le sien. Fais-le confirmer par écrit : ce que tu apportes, comment tu le relies, qui s'occupe de l'électricité et du réseau."],
    ["Dans les deux cas", "Un plan B : tes machines exportées sur un disque externe, tes configurations en fichiers texte, ta documentation lisible sans internet."],
  ],
  penalties: [
    ["Une réalisation absente", "10 points en moins"],
    ["Les deux réalisations absentes", "20 points en moins"],
    ["Environnement technique non conforme à l'annexe II.E", "Jusqu'à 15 points en moins"],
  ],
  invalid: "Dossier absent ou déposé en retard, stage trop court, documents non signés : l'épreuve porte la mention « non valide ». Tu n'es pas interrogé, et le diplôme ne peut pas être délivré.",
  before: [
    ["j-centre", "**Deux mois avant** : j'ai écrit au centre pour connaître le matériel, l'accès à internet et ce que je peux apporter."],
    ["j-circulaire", "**Deux mois avant** : j'ai lu la circulaire de ma session et noté les dates de dépôt."],
    ["j-eval", "**Un mois avant** : j'ai vérifié la date de fin de mes versions d'évaluation de Windows."],
    ["j-repet", "**Un mois avant** : j'ai fait une épreuve d'entraînement complète pour chacune de mes deux réalisations."],
    ["j-restaure", "**Une semaine avant** : j'ai restauré mes machines sur un autre ordinateur, pour vérifier que mes exports marchent."],
    ["j-docs", "**Une semaine avant** : ma documentation et mes configurations sont lisibles sans internet."],
    ["j-sac", "**La veille** : convocation, pièce d'identité, disque externe, clé USB, câbles réseau, adaptateurs, chargeurs, multiprise, bloc et stylos."],
    ["j-eteint", "**La veille** : tout est éteint proprement, exporté, et je ne change plus rien."],
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

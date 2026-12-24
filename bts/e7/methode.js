/* Uptime — module E7 : page « Méthode ». Textes mis en forme par BM.fmt ; blocs : voir bts-e7.js, fonction block. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7.methode = {
  lead: 'L\'épreuve ne demande pas de réciter un cours. Elle demande de lire des documents, de repérer ce qui ne va pas, et de l\'expliquer à quelqu\'un qui doit décider.',
  parties: [
    { t: 'Lire un dossier documentaire', b: [
      'Ne lis pas les documents dans l\'ordre, du premier au dernier. Tu oublierais le début avant d\'arriver aux questions.',
      { ol: [
        '**Le contexte d\'abord.** Qui est le client ? Qui est le prestataire ? Où te situes-tu, toi ? Ta réponse change si tu écris à une directrice ou à un technicien.',
        '**La liste des documents ensuite.** Lis seulement les titres. Note dans la marge : schéma, configuration, journal, contrat, loi.',
        '**Toutes les questions, une fois.** Entoure le verbe et le nombre demandé : « relever deux », « justifier », « proposer ».',
        '**Puis les documents, avec une question en tête.** Tu cherches une information précise, tu ne découvres plus.',
      ] },
      'Dans un journal, commence par trouver ce qui est normal. L\'anomalie se voit ensuite : une heure, une adresse, un volume, une répétition. Dans un contrat, cherche les délais, les « sauf », les « peut » et ce qui manque. Dans une table de filtrage, lis de haut en bas et demande-toi à chaque ligne : « qui en a besoin ? ».',
      'Un texte de loi est donné pour servir. Repère la condition (« lorsque », « sauf si ») et applique-la aux faits du sujet.',
    ] },
    { t: 'Gérer 4 heures', b: [
      'L\'épreuve dure 240 minutes. Avec un barème sur 80 points, cela donne **3 minutes par point**, lecture comprise. Voici un découpage qui tient la route :',
      { t: ['Moment', 'Durée', 'Ce que tu fais'], r: [
        ['Début', '20 min', 'Contexte, titres des documents, toutes les questions'],
        ['Premier dossier choisi', '60 min', 'Celui où tu es le plus à l\'aise, pas forcément le premier'],
        ['Deuxième dossier', '60 min', 'Une question bloque ? Laisse la place, passe à la suivante'],
        ['Troisième dossier', '60 min', 'Garde le rythme : 3 minutes par point'],
        ['Questions laissées', '25 min', 'Une réponse partielle vaut mieux qu\'un blanc'],
        ['Relecture', '15 min', 'Numéros des questions, unités, adresses recopiées'],
      ] },
      'Une question sur 2 points mérite 6 minutes, pas 20. Quand le temps est passé, écris ce que tu as et avance.',
      'Observé sur les sujets de 2022 et 2023, **sans valeur de règle** : deux ou trois dossiers découpés en missions, 80 points au total, 18 à 19 pages dont 12 à 13 de documents. Ta session peut être différente : lis d\'abord le barème qui est sous tes yeux, puis refais le calcul des minutes par point.',
      'Les recommandations de 2020 destinées aux auteurs prévoient des dossiers indépendants, et des questions qui ne dépendent pas entièrement de la réponse précédente. Tu peux donc, le plus souvent, commencer par le dossier de ton choix. Écris clairement le numéro de chaque question.',
    ] },
    { t: 'Justifier', b: [
      'Une affirmation sans preuve rapporte peu. Une justification tient en trois temps : **le fait**, **la règle**, **la conséquence**.',
      { t: ['', 'Exemple'], r: [
        ['Affirmation seule', '« La règle 6 est dangereuse. »'],
        ['Avec le fait', '« La règle 6 autorise tout le Wi-Fi public vers toutes les destinations. »'],
        ['Avec la règle', '« Or le Wi-Fi public ne doit accéder qu\'à internet (document 4). »'],
        ['Avec la conséquence', '« Un visiteur peut donc atteindre le serveur de fichiers de la mairie. »'],
      ] },
      'Cite toujours ta source : le numéro du document, de la ligne ou de l\'article. Le correcteur doit pouvoir vérifier sans chercher.',
      'Pour une question de droit, applique le texte aux faits. « Article 33 du RGPD » ne suffit pas : écris qui doit prévenir qui, dans quel délai, et à partir de quand ici.',
    ] },
    { t: 'Rédiger une réponse de trois lignes', b: [
      'Beaucoup de questions valent 2 ou 3 points et attendent quelques lignes. Un modèle simple :',
      { ol: ['**Ligne 1, la réponse.** Reprends le verbe de la question.', '**Ligne 2, la preuve.** Un élément précis du dossier.', '**Ligne 3, l\'effet.** Ce que cela évite ou permet pour l\'organisation.'] },
      { h: 'Un exemple' },
      'Question : « Proposer une mesure empêchant la réutilisation du compte d\'un salarié parti. »',
      { t: ['Réponse faible', 'Réponse solide'], r: [
        ['« Il faut mieux gérer les comptes et sensibiliser. »', '« Désactiver le compte le jour du départ, sur signalement des ressources humaines. Le document 5 montre que le compte du stagiaire est encore actif huit mois après la fin du stage. Ses droits ne pourront plus servir à un tiers, et ses fichiers restent disponibles pour le service. »'],
      ] },
      'Écris des phrases complètes, avec les mots du métier. Une liste de mots-clés oblige le correcteur à deviner le lien, et il ne devinera pas pour toi.',
      'S\'il faut écrire à un utilisateur ou à un élu, change de ton : pas de sigle sans explication, une seule action demandée, un contact.',
    ] },
    { t: 'Les erreurs qui coûtent des points', b: [
      { ul: [
        '**Répondre à côté du verbe.** « Relever » demande de citer. « Expliquer » demande un pourquoi. « Proposer » demande une solution.',
        '**Donner cinq idées quand on en demande deux.** Tu perds du temps, et une idée fausse affaiblit les bonnes.',
        '**Réciter le cours.** Une définition du pare-feu ne répond pas à « corriger la règle 3 ».',
        '**Oublier le contexte.** Une clinique ne s\'arrête pas la nuit. Une mairie de 100 agents n\'a pas d\'équipe de sécurité en continu.',
        '**Confondre les délais de 72 heures.** Celui de la CNIL part du moment où l\'organisme a connaissance de la violation. Celui de la plainte conditionne l\'indemnisation par l\'assurance.',
        '**Confondre responsable de traitement et sous-traitant.** Le sous-traitant prévient son client ; c\'est le client qui notifie la CNIL.',
        '**Se tromper de sens dans une règle de filtrage.** La source est celui qui ouvre la connexion.',
        '**Effacer les preuves en réparant.** Avant de réinstaller, on copie et on protège les journaux.',
        '**Laisser une question vide.** Zéro est alors certain.',
      ] },
    ] },
    { t: 'T\'entraîner avec ce module', b: [
      { ul: [
        'Fais les cas courts dans l\'année, un par quinzaine. Ils tiennent dans une soirée, correction comprise.',
        'Écris au moins un sujet complet **à la main**. Quatre heures de stylo fatiguent, et cela se prépare.',
        'Corrige le lendemain, critère par critère. Si tu dois te convaincre que « c\'était presque dit », choisis « En partie ».',
        'Reprends ensuite le cours lié à ta compétence la plus faible : le [bilan](#bts-e7-bilan) te l\'indique.',
      ] },
      'Pour les bases : {btsrgpd}, {btsidentite}, {btsusages}, {btsrisque}, {btsparefeu}, {btsdurcir}, {btsdetect} et {btsreponse}.',
    ] },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

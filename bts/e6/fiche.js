/* Module E6 : la fiche descriptive de réalisation professionnelle, rubrique par rubrique.
   Rubriques du modèle de la circulaire 2026, d'après tools/bts/SISR.md (a). key : clé de texte, stable ; side : recto ou verso. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6.fiche = {
  modes: [["seul", "Seul"], ["equipe", "En équipe"]],
  fields: [
    { key: "titre", label: "Intitulé de la réalisation", rows: 2, side: "recto",
      hint: "Une phrase : une action, un service, un lieu. Le jury la lit en premier.",
      weak: "Projet réseau.", strong: "Séparation du réseau d'une agence de 25 personnes en quatre zones filtrées." },
    { key: "orga", label: "Organisation support", rows: 3, side: "recto",
      hint: "L'organisation pour laquelle tu as travaillé : son activité, sa taille, ce que l'informatique y fait. Stage, atelier ou labo : dis-le honnêtement.",
      weak: "Une PME.", strong: "Aurora, billetterie et formations pour les clubs de sport, 400 salariés, trois sites. Réalisation menée sur une maquette, pour préparer le passage en production." },
    { key: "periode", label: "Période", rows: 1, side: "recto",
      hint: "Du … au …, et le nombre de jours ou d'heures réellement passés.",
      weak: "En 2026.", strong: "Du 11 janvier au 5 février 2027, environ 45 heures." },
    { key: "lieu", label: "Lieu", rows: 1, side: "recto",
      hint: "Où tu as travaillé : entreprise, centre, chez toi sur ton labo.",
      weak: "Bureau.", strong: "Service informatique du siège, puis labo personnel pour les essais de panne." },
    { key: "ressources", label: "Conditions de réalisation : ressources fournies", rows: 4, side: "recto",
      hint: "Ce qu'on t'a donné au départ : demande écrite, matériel, accès, documents, contraintes.",
      weak: "Un PC et internet.", strong: "Expression de besoins de deux pages, un switch Cisco, un PC avec Proxmox VE, le plan d'adressage existant. Interdiction de couper le réseau avant 18 h." },
    { key: "resultats", label: "Conditions de réalisation : résultats attendus", rows: 4, side: "recto",
      hint: "Ce qui devait être vrai à la fin, sous une forme vérifiable. Tes tests viennent de là.",
      weak: "Un réseau qui marche.", strong: "Les visiteurs ont le web et rien d'autre. Les salariés gardent leurs accès. Un collègue peut revenir en arrière en cinq minutes." },
    { key: "moyens", label: "Ressources utilisées", rows: 5, side: "recto",
      hint: "Matériel, logiciels et versions, documentation consultée. Regarde les versions sur tes machines, ne les devine pas.",
      weak: "Un pare-feu, un switch, un serveur.", strong: "OPNsense (version relevée sur la page d'accueil), Catalyst 2960, deux Debian 13, Wireshark. Guide de l'éditeur pour les VLAN." },
    { key: "acces", label: "Accès aux productions et à la documentation", rows: 3, side: "recto",
      hint: "Où le jury trouve tes fichiers : adresse du portfolio, dossier, identifiant de démonstration. Teste le lien depuis un autre appareil. N'écris aucun vrai mot de passe ici.",
      weak: "Sur mon PC.", strong: "Portfolio, rubrique Réalisation 1 : schéma, configurations sans mot de passe, cahier de tests, procédure. Copie sur clé USB le jour de l'épreuve." },
    { key: "descriptif", label: "Descriptif de la réalisation", rows: 14, side: "verso",
      hint: "Raconte dans l'ordre : le besoin, tes choix et ceux que tu as écartés, ce que tu as fait, comment tu l'as prouvé, ce que tu améliorerais. Écris « je » pour ta part, « nous » pour celle de l'équipe.",
      weak: "J'ai installé le pare-feu, puis j'ai configuré les VLAN, puis j'ai fait les tests.", strong: "Un visiteur pouvait joindre les postes de la comptabilité. J'ai comparé deux solutions : un second réseau câblé, plus cher, et des VLAN avec un pare-feu. J'ai choisi la seconde. J'ai écrit douze tests avant de commencer, dont six refus…" },
    { key: "schemas", label: "Schémas et explications", rows: 5, side: "verso",
      hint: "Liste ici les schémas que tu joindras, avec une phrase par schéma. Le dessin lui-même va sur le modèle officiel. Au minimum : l'architecture avant, puis après.",
      weak: "Voir annexe.", strong: "Schéma 1, avant : un seul réseau, le trajet possible d'un visiteur en rouge. Schéma 2, après : quatre zones, le pare-feu au centre, les flux autorisés avec leur port." },
  ],
  // Cases d'avancement du module
  checks: [
    ["f-modele", "J'ai récupéré le **modèle officiel de ma session** auprès de mon académie ou de mon centre."],
    ["f-recopie", "Mes deux fiches sont recopiées sur ce modèle, avec mon nom et mon numéro de candidat."],
    ["f-lien", "Le lien vers mes productions s'ouvre depuis un autre appareil, sans mon compte."],
    ["f-secret", "Aucun mot de passe, aucune clé et aucune vraie donnée personnelle dans mes documents."],
    ["f-couvre", "Mes deux réalisations couvrent ensemble toutes les compétences du bloc 2."],
    ["f-relu", "Une autre personne a lu mes fiches et m'a raconté ce qu'elle a compris."],
    ["f-depot", "Je connais la date et la façon de déposer mon dossier. Je le dépose en avance."],
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

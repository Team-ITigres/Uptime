/* Uptime — module E7, cas court « journal d'authentification ». Organisation, personnes et adresses inventées. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-journal'] = {
  id: 'cas-journal', org: 'Menuiserie Boisvif', title: 'Journal d\'authentification à analyser', minutes: 35,
  contexte: [
    'La menuiserie Boisvif fabrique des escaliers sur mesure. Ses 32 salariés consultent leur messagerie sur un site accessible de partout, avec un identifiant et un mot de passe.',
    'Son prestataire informatique, **Réseau Plaine**, t\'emploie comme technicien ou technicienne. Lundi matin, le gérant, Victor Hamon, appelle : des clients ont reçu des courriels étranges envoyés par l\'entreprise.',
  ],
  lexique: [['Verrouillage', 'Blocage temporaire d\'un compte après plusieurs mots de passe faux'], ['Transfert automatique', 'Règle qui envoie une copie de chaque courriel reçu à une autre adresse']],
  docs: [
    { id: 'journal', title: 'Journal d\'authentification de la messagerie, dimanche 23 mai 2027', body: [
      { log: [
        '02:00:00  svc-sauv     10.8.0.12        SUCCES',
        '08:12:40  a.riviere    192.0.2.15       ECHEC',
        '08:12:58  a.riviere    192.0.2.15       ECHEC',
        '08:13:21  a.riviere    192.0.2.15       SUCCES',
        '21:30:02  a.riviere    198.51.100.140   ECHEC',
        '21:30:09  b.lemoine    198.51.100.140   ECHEC',
        '21:30:16  c.duval      198.51.100.140   ECHEC',
        '21:30:23  d.nguyen     198.51.100.140   ECHEC',
        '21:30:30  e.prost      198.51.100.140   SUCCES',
        '21:30:37  f.galland    198.51.100.140   ECHEC',
        '21:34:51  e.prost      198.51.100.140   REGLE   transfert automatique vers boite77@courrier-libre.example',
        '22:05:12  e.prost      198.51.100.140   ENVOI   214 destinataires',
      ] },
      { ul: ['Colonnes : heure, compte, adresse, événement.', 'Après la ligne 10, 26 autres comptes ont été essayés une seule fois chacun, sans succès. Ces lignes ne sont pas reproduites.', '`192.0.2.15` est l\'adresse habituelle du domicile d\'Anne Rivière. `10.8.0.12` est le serveur de sauvegarde.', 'L\'éditeur de la messagerie confirme que l\'attaquant a essayé partout le même mot de passe.'] },
    ] },
    { id: 'regles', title: 'Réglages de sécurité de la messagerie', body: [
      { t: ['Réglage', 'Valeur'], r: [['Verrouillage', 'Compte bloqué 15 minutes après 5 échecs'], ['Longueur minimale du mot de passe', '8 caractères'], ['Second facteur', 'Désactivé'], ['Alertes', 'Une alerte si un même compte échoue 5 fois'], ['Transfert automatique vers l\'extérieur', 'Autorisé pour tous']] },
      'Lors de son arrivée, chaque salarié a reçu le même mot de passe provisoire, `Boisvif2027!`. Le serveur n\'oblige pas à le changer. Émilie Prost (`e.prost`), comptable, est arrivée début mai.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Analyse d\'un compte de messagerie détourné', missions: [{ title: 'Lecture du journal et réaction', docs: ['journal', 'regles'], intro: 'Tu disposes du journal de la veille et des réglages de la messagerie.', qs: [
    { id: 'A.1.1', comp: 'B3.5.e', q: 'Relever l\'adresse de l\'attaquant, le compte détourné et l\'heure de la connexion frauduleuse.',
      champs: [{ id: 'ip', label: 'Adresse de l\'attaquant', type: 'ip', ok: ['198.51.100.140'], pts: 1 }, { id: 'c', label: 'Compte détourné', type: 'txt', ok: ['e.prost', 'Émilie Prost', 'Prost'], pts: 1 }, { id: 'h', label: 'Heure de connexion', type: 'heure', ok: ['21:30:30'], pts: 1, ex: 'hh:mm:ss' }],
      rep: ['`198.51.100.140` se connecte au compte `e.prost` à 21:30:30 (ligne 9).'],
      err: ['Retenir `a.riviere` : ses deux échecs du matin viennent de son domicile et sont suivis d\'un succès. Elle s\'est trompée en tapant.', 'Retenir 21:34:51 : à cette heure, l\'attaquant est déjà entré.'], voir: ['btsdetect'] },
    { id: 'A.1.2', comp: 'B3.5.f', lignes: 4, q: 'Expliquer pourquoi ni le verrouillage ni l\'alerte ne se sont déclenchés.',
      grille: [[1, 'Les deux réglages comptent cinq échecs sur un même compte.'], [1, 'L\'attaquant essaie un seul mot de passe par compte, sur 32 comptes.']],
      rep: ['Le verrouillage et l\'alerte se déclenchent après cinq échecs **sur un même compte**. L\'attaquant a fait l\'inverse : un seul mot de passe, essayé une fois sur chaque compte. On parle de pulvérisation de mots de passe. Aucun compte n\'atteint la limite.'],
      err: ['Dire que le verrouillage est en panne : il fonctionne comme prévu.', 'Parler de force brute sur un compte : il n\'y a qu\'un essai par compte.'], voir: ['btsdetect', 'btsusages'] },
    { id: 'A.1.3', comp: 'B3.3.c', lignes: 4, q: 'Proposer deux actions immédiates sur le compte détourné, en t\'appuyant sur les lignes 11 et 12.',
      grille: [[1, 'Fermer les sessions et changer le mot de passe (ou bloquer le compte le temps de l\'analyse).'], [1, 'Supprimer la règle de transfert vers l\'adresse extérieure, après l\'avoir notée comme preuve.']],
      rep: [{ ul: ['Fermer toutes les sessions et donner un nouveau mot de passe, par téléphone ou en personne.', 'Noter puis supprimer le transfert automatique vers `boite77@courrier-libre.example`. Sans cela, l\'attaquant lirait encore les courriels, même avec un nouveau mot de passe.'] }],
      err: ['Changer seulement le mot de passe : la règle de transfert resterait active.', 'Supprimer le compte : on perdrait les courriels et les traces.'], voir: ['btsreponse', 'btsusages'] },
    { id: 'A.1.4', comp: 'B3.5.d', lignes: 5, q: 'Proposer trois mesures durables qui auraient empêché ou signalé cette attaque.',
      grille: [[1, 'Second facteur d\'authentification pour l\'accès depuis l\'extérieur.'], [1, 'Mots de passe provisoires différents, à changer à la première connexion.'], [1, 'Alerte sur le nombre d\'échecs par adresse, ou blocage du transfert vers l\'extérieur.']],
      rep: [{ ul: ['Activer un **second facteur** : le mot de passe seul ne suffirait plus.', 'Créer un mot de passe provisoire **unique** par salarié, à changer dès la première connexion.', 'Déclencher une alerte quand **une même adresse** échoue sur plusieurs comptes.', 'Interdire le transfert automatique vers l\'extérieur.'] }, 'Trois mesures suffisent.'],
      err: ['Abaisser la limite à trois échecs : l\'attaquant n\'en fait qu\'un par compte.', 'Bloquer l\'adresse et s\'arrêter là.'], voir: ['btsdurcir', 'btsusages'] },
    { id: 'A.1.5', comp: 'B3.3.a', lignes: 5, q: 'Rédiger, pour le gérant, un résumé de l\'incident en trois ou quatre lignes sans mot technique inexpliqué.',
      grille: [[1, 'Les faits sont exacts : un compte ouvert par un inconnu dimanche soir, 214 destinataires, courriels reçus copiés vers l\'extérieur.'], [1, 'Le ton convient à un gérant : clair, sans jargon, avec ce qui est fait et ce qu\'il doit décider.']],
      rep: [{ loi: ['« Dimanche à 21 h 30, un inconnu a ouvert la messagerie d\'Émilie Prost grâce au mot de passe provisoire, le même pour tous. Il a écrit à 214 personnes et fait envoyer une copie des courriels reçus vers sa propre adresse. L\'accès est fermé. Il reste à prévenir ces destinataires et à vérifier avec vous si des données de clients ont été lues : dans ce cas, la CNIL devra peut-être être informée. »'] }],
      err: ['Accuser la comptable : elle a reçu ce mot de passe de l\'entreprise.', 'Écrire « pulvérisation de mots de passe » sans l\'expliquer.'], voir: ['btsreponse'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Concevoir une solution (BTS SIO SISR) — les textes et les choix du dossier : personnes, documents, exigences,
   obligations, impact, scénarios, contrat, continuité, spécifications, essais. Aucune logique ici (voir sim.js).
   Convention : dans une liste d'options, l'indice de la bonne réponse est écrit à côté ; il n'est jamais affiché. */
(function (G) {
'use strict';
const X = G.BCC;

// ===================================================================== personnes
X.PEOPLE = {
  me: ['Toi', 'Alternance BTS SIO SISR, deuxième année'], karim: ['Karim Haddad', 'DSI, responsable du service informatique'], quentin: ['Quentin', 'Administrateur systèmes et réseaux'],
  lea: ['Léa Martin', 'Technicienne, centre de services'], hugo: ['Hugo Bernard', 'Technicien, centre de services'], ines: ['Inès Caron', 'Directrice de l\'Académie'],
  claire: ['Claire Dubois', 'Directrice administrative et financière'], nora: ['Nora Belkacem', 'Déléguée à la protection des données (DPO)'], ondalis: ['Ondalis', 'Prestataire informatique'],
};
X.who = id => (X.PEOPLE[id] || ['—'])[0];
X.DAYS = { 1: '2027-09-13', 2: '2027-09-15', 3: '2027-09-20', 4: '2027-09-27', 5: '2027-10-04', 6: '2027-10-11', 7: '2027-10-18', 8: '2027-10-25' };
X.PHASE = { 1: 'Lire le cahier des charges', 2: 'Écrire des exigences', 3: 'Mesurer l\'impact', 4: 'Comparer trois solutions', 5: 'Choisir et contractualiser', 6: 'Dessiner la solution', 7: 'Tenir en cas de panne', 8: 'Spécifier, tester, livrer le dossier' };

// ===================================================================== documents : un paragraphe est une liste de morceaux (texte, ou [idPhrase, texte])
X.DOCS = {
  d1: { n: 1, t: 'Cahier des charges de l\'Académie', k: 'Cahier des charges', from: 'ines', d: '2027-09-08', body: [
    ['L\'Académie accueillera 60 jeunes sportifs et 26 salariés dans un bâtiment rénové, à quatre kilomètres du siège.'],
    [['p1', 'Chaque salarié doit pouvoir ouvrir, depuis son poste, les dossiers de son service.'], ' ', ['p2', 'Les jeunes doivent pouvoir aller sur Internet avec leur téléphone, sans jamais atteindre nos dossiers.']],
    [['p3', 'Dossiers et planning sont disponibles du lundi au samedi, de 7 h à 21 h, et une panne ne nous arrête pas plus d\'une heure.'], ' ', ['p4', 'Après une panne, nous acceptons de ressaisir quatre heures de travail au plus.']],
    [['p5', 'Le réseau doit être rapide.'], ' ', ['p6', 'Installez le même serveur que celui du siège.']],
    [['p7', 'L\'Académie ouvre ses portes le lundi 10 janvier 2028.'], ' ', ['p8', 'Profitez-en pour refaire le site internet du club.']],
    ['Un point important : à l\'accueil, une coupure d\'Internet ne doit pas nous empêcher de consulter et de modifier le planning du jour.'],
    ['Le dossier médical des jeunes ne vous concerne pas : le cabinet du médecin le garde dans son propre outil.'] ] },
  d2: { n: 1, t: 'Visite du bâtiment', k: 'Relevé', from: 'hugo', d: '2027-09-10', body: [
    ['Local technique au rez-de-chaussée : fermé à clé, une baie vide, deux prises de courant. La fibre de l\'opérateur y arrive.'],
    ['Bureaux et salle d\'étude : à moins de 60 mètres de câble du local technique. L\'atelier du fond, encore vide, est à 130 mètres.'],
    ['À prévoir : 24 postes pour le personnel, 8 postes en salle d\'étude, 1 imprimante, 2 bornes Wi-Fi.'] ] },
  d3: { n: 1, t: 'Données des jeunes : ce que la loi demande', k: 'Courriel', from: 'nora', d: '2027-09-09', body: [
    ['Bonjour,'],
    [['p9', 'Les dossiers concernent des mineurs : seules les personnes qui en ont besoin les ouvrent, et chaque accès laisse une trace.'], ' ', ['p10', 'Si un prestataire peut lire ces données, un contrat écrit encadre ce qu\'il en fait (article 28 du RGPD).']],
    ['Appelle-moi avant de choisir un outil, pas après. Nora'] ] },
  d4: { n: 1, t: 'Enveloppe de l\'Académie', k: 'Courriel', from: 'claire', d: '2027-09-10', body: [
    [['p11', 'L\'enveloppe est de 45 000 € hors taxes au plus, sur cinq ans, achats et dépenses de chaque année compris.']],
    [['p12', 'Prévoyez aussi quelque chose pour les visiteurs, si c\'est possible.']],
    ['Le club s\'est engagé à réduire son empreinte, c\'est-à-dire son effet sur l\'environnement. Si du matériel reconditionné (déjà utilisé, remis en état et garanti) fait l\'affaire, je préfère.'] ] },
  d5: { n: 2, t: 'Entretien avec Inès Caron', k: 'Notes', from: 'lea', d: '2027-09-14', body: [
    ['Inès a classé ses demandes avec nous. « Sans ça, je n\'ouvre pas » : les postes reliés, les dossiers par service, Internet pour les jeunes mais séparé, l\'heure de panne au plus, les quatre heures de ressaisie au plus, le planning sans Internet, la protection des dossiers des mineurs, le budget et la date.'],
    ['« Ce serait bien, mais j\'ouvre quand même » : la rapidité, le Wi-Fi des visiteurs, le matériel reconditionné.'],
    ['Sa définition de « rapide » : « Un dossier de 20 Mo s\'ouvre en moins de trois secondes, même le mercredi quand tout le monde est là. »'],
    ['Pour les visiteurs : les parents, le samedi, une vingtaine de téléphones, Internet seulement.'] ] },
  d6: { n: 3, t: 'Le système du siège, aujourd\'hui', k: 'Fiche technique', from: 'quentin', d: '2027-09-17', body: [
    ['Le siège utilise le bloc d\'adresses 10.10.0.0/16. Pour l\'Académie, je réserve 10.20.0.0/16.'],
    ['Le pare-feu du siège relie déjà la boutique. L\'Académie sera une liaison de plus, avec ses règles. Je sauvegarde toujours sa configuration avant d\'y toucher, et jamais avant 20 h.'],
    ['Les comptes de l\'Académie seront créés dans l\'annuaire du siège. Les sauvegardes de l\'Académie arriveront ici chaque nuit : environ 30 Go par nuit, par la fibre à 100 Mbit/s.'],
    ['Le site web du club est chez un hébergeur. Les caisses de la boutique ont leur propre réseau. La paie tourne chez un éditeur. Rien de tout cela ne passe par l\'Académie.'] ] },
  d7: { n: 4, t: 'Trois pistes pour les dossiers et le planning', k: 'Note', from: 'quentin', d: '2027-09-24', body: [
    ['Piste A, un serveur sur place. Serveur reconditionné et stockage à côté. Le stockage reçoit une copie toutes les 4 heures et peut remplacer le serveur en 30 minutes. Droits et journal des accès chez nous. Prêt en 6 semaines.'],
    ['Piste B, le service du siège. Les postes de l\'Académie ouvrent les dossiers du siège à travers Internet, avec une deuxième liaison qui prend le relais en deux minutes. Copie toutes les heures. Droits et journal chez nous. Prêt en 2 semaines. Sans aucune liaison, plus rien ne s\'ouvre à l\'Académie, planning compris.'],
    ['Piste C, un service hébergé. Un prestataire européen garde les dossiers. Il promet 43 minutes d\'arrêt au plus par mois et une copie toutes les heures. Droits et journal inclus, mais le contrat de sous-traitance reste à signer. Sans Internet, le planning reste modifiable seulement si le poste l\'a ouvert le matin même. Prêt en 3 semaines.'],
    ['Dans les trois cas, il faut le même socle : commutateurs, pare-feu, bornes, câblage, onduleur (une batterie de secours), fibre.'] ] },
  d8: { n: 4, t: 'Prix, temps passé, électricité', k: 'Relevé de prix', from: 'claire', d: '2027-09-24', body: [
    ['Prix hors taxes, sur cinq ans. Un jour de travail interne coûte 320 € à Aurora. Le kilowattheure est compté 0,25 €.'],
    ['Piste A : la maintenance du serveur se paye chaque année. Serveur et stockage consomment 200 watts, jour et nuit, toute l\'année. Quentin y passera 6 jours par an.'],
    ['Piste B : la deuxième liaison coûte 60 € par mois. Quentin y passera 3 jours par an.'],
    ['Piste C : 26 comptes à 11 € par mois et par compte, plus 2 € par mois et par compte pour une sauvegarde indépendante. Reprise des données : 1 500 €, une seule fois. Quentin y passera 2 jours par an.'] ] },
  d9: { n: 5, t: 'Ce qui compte pour Karim', k: 'Notes', from: 'karim', d: '2027-10-01', body: [
    ['« D\'abord, on écarte ce qui ne tient pas une exigence indispensable. Même si c\'est moins cher. »'],
    ['« Ensuite, sur 100 points : la disponibilité 30, le coût 25, le temps d\'exploitation 20, le délai 15, l\'environnement 10. »'],
    ['« Et je veux lire les limites de ta solution. Si tu n\'en vois aucune, c\'est que tu n\'as pas cherché. »'] ] },
  d10: { n: 5, t: 'Projet de contrat d\'Ondalis', k: 'Contrat', from: 'ondalis', d: '2027-10-01', body: [
    ['Projet de contrat de prestation : installation et maintenance du réseau de l\'Académie. Huit clauses, à relire dans la page « Contrat ». Les travaux commencent après signature.'],
    ['Pièces annexées : le cahier des charges et le dossier de spécifications. Une fois signées, elles engagent les deux parties.'] ] },
  d11: { n: 6, t: 'Liste du matériel à dessiner', k: 'Liste', from: 'quentin', d: '2027-10-08', body: [
    ['Dans le local technique : la box de l\'opérateur, un pare-feu, deux commutateurs de 24 ports, le serveur, le stockage.'],
    ['Dans les étages : 12 postes à l\'accueil et à l\'administration, 12 postes d\'éducateurs, 8 postes en salle d\'étude, 1 imprimante pour le personnel, 2 bornes Wi-Fi, avec une trentaine de téléphones sur chacune.'],
    ['Quatre réseaux séparés, tous dans 10.20.0.0/16 : personnel, étude, serveurs, jeunes. Le numéro du VLAN dans le troisième nombre, cela aide tout le monde : VLAN 10, réseau 10.20.10.0/24.'],
    ['Le pare-feu est la passerelle de chaque réseau. Hugo a commencé le dessin : relis-le, il a recopié une adresse du siège.'] ] },
  d12: { n: 7, t: 'Et si ça casse ?', k: 'Notes', from: 'karim', d: '2027-10-15', body: [
    ['« Montre-moi que l\'arrêt d\'un seul appareil ne bloque pas l\'accueil plus d\'une heure. Et une coupure de courant de dix minutes non plus. »'],
    ['« Tu as 2 500 € pour le secours, pas un de plus. Doubler tout, c\'est facile. Doubler ce qui compte, c\'est un métier. »'],
    ['Prix : pare-feu 1 200 €, commutateur 650 €, serveur 2 600 €, stockage 1 100 €, borne 240 €. Un seul commutateur de rechange suffit pour deux commutateurs identiques.'] ] },
  d13: { n: 7, t: 'Journaux : la règle', k: 'Courriel', from: 'nora', d: '2027-10-15', body: [
    ['Journal des accès aux dossiers : la CNIL recommande de le garder entre six mois et un an. Six mois au moins pour pouvoir enquêter, un an au plus, sauf raison particulière.'],
    ['Pages consultées par les jeunes : nous n\'avons aucune raison d\'en garder le contenu. On ne collecte pas « au cas où ».'] ] },
  d14: { n: 8, t: 'Une idée de dernière minute', k: 'Courriel', from: 'ines', d: '2027-10-22', body: [
    ['Bonjour ! La mairie finance un atelier vidéo dans la salle du fond. Il faut 6 postes, qui déposent leurs films avec nos dossiers, mais je ne veux pas que l\'atelier partage le réseau des bureaux.'],
    ['Et pour les parents, le samedi : une vingtaine de téléphones sur la borne de l\'accueil, Internet seulement. On ouvre toujours le 10 janvier, bien sûr.'] ] },
  d15: { n: 8, t: 'Prix de l\'atelier et rappel de la visite', k: 'Relevé de prix', from: 'quentin', d: '2027-10-22', body: [
    ['L\'atelier est à 130 mètres du local technique. Un commutateur sur place : 650 €. Liaison en fibre posée : 900 €. Deux modules optiques à 60 € pièce. Six prises à 95 € pièce.'],
    ['Pour les visiteurs : aucun achat, la borne sait diffuser plusieurs réseaux Wi-Fi.'] ] },
};

// ===================================================================== tri du cahier des charges
X.CATS = { fonc: 'Fonction', qual: 'Qualité', cont: 'Contrainte', loi: 'Juridique', sol: 'Solution imposée', flou: 'À préciser', hors: 'Hors sujet' };
X.CATDEF = { fonc: 'Ce que quelqu\'un doit pouvoir faire.', qual: 'À quel niveau : durée, vitesse, disponibilité.', cont: 'Une limite imposée : date, argent, lieu.', loi: 'Une règle de droit à respecter.', sol: 'Un moyen, déjà choisi par le demandeur.', flou: 'Impossible à vérifier : pose une question.', hors: 'Une autre demande, à traiter ailleurs.' };
X.PHR = { p1: 'fonc', p2: 'fonc', p3: 'qual', p4: 'qual', p5: 'flou', p6: 'sol', p7: 'cont', p8: 'hors', p9: 'loi', p10: 'loi', p11: 'cont', p12: 'flou' };
X.QUEST = {
  p5: { to: 'ines', a: 2, o: [['« Une fibre à 1 Gbit/s vous conviendrait ? »', '« Euh… si vous le dites. » Tu as proposé une solution à quelqu\'un qui ne connaît pas l\'unité.'], ['« Le réseau de votre ancien site était-il lent ? »', '« Oui, parfois. » Tu sais qu\'il y a eu un problème, pas ce qu\'elle attend.'], ['« Que doit-on pouvoir faire, et en combien de temps ? »', '« Ouvrir un dossier de 20 Mo en moins de trois secondes. » Voilà une mesure.']] },
  p6: { to: 'ines', a: 0, o: [['« Qu\'est-ce qui vous plaît dans le serveur du siège ? »', '« Il ne tombe jamais en panne, et Quentin sait le réparer. » Le vrai besoin : un service fiable, que l\'équipe sait entretenir.'], ['« Quelle quantité de mémoire voulez-vous dedans ? »', '« Aucune idée. » Tu as accepté la solution sans chercher le besoin.'], ['« Savez-vous qu\'un serveur coûte cher ? »', '« J\'ai un budget, merci. » La question ferme la conversation.']] },
  p12: { to: 'claire', a: 1, o: [['« Est-ce vraiment nécessaire ? »', '« Si je l\'écris… » Elle se défend, et tu n\'apprends rien.'], ['« Qui sont ces visiteurs, et que viendraient-ils faire en ligne ? »', '« Des parents, le samedi, une vingtaine. Juste Internet. »'], ['« Je mets une borne Wi-Fi de plus ? »', '« Peut-être. » Tu parles déjà de matériel, sans savoir pour qui.']] },
};

// ===================================================================== exigences : [id, titre, famille, priorité, mesures proposées, bonne mesure]
X.PRIO = { ind: 'Indispensable', sou: 'Souhaitable' };
X.REQ = [
  ['E1', 'Relier les postes', 'fonc', 'ind', ['Tous les postes nécessaires ont le réseau', '24 postes du personnel et 8 postes d\'étude reçoivent une adresse et ouvrent Internet', 'Un commutateur de 48 ports est installé dans le local technique'], 1],
  ['E2', 'Ranger les dossiers par service', 'fonc', 'ind', ['Un salarié ouvre les dossiers de son service, et ceux d\'un autre service lui sont refusés', 'Les droits d\'accès aux dossiers sont correctement réglés sur le serveur', 'Les salariés sont satisfaits du rangement des dossiers'], 0],
  ['E3', 'Internet pour les jeunes, à part', 'fonc', 'ind', ['Le Wi-Fi des jeunes couvre l\'Académie avec un bon signal', 'Le Wi-Fi des jeunes est protégé par un mot de passe long', '60 téléphones ouvrent Internet, et aucun n\'atteint le serveur de dossiers'], 2],
  ['E4', 'Rester disponible', 'qual', 'ind', ['De 7 h à 21 h, du lundi au samedi, une panne arrête les dossiers une heure au plus', 'Les dossiers sont disponibles en permanence, sans aucune panne', 'Le matériel vient d\'un constructeur réputé pour sa fiabilité'], 0],
  ['E5', 'Limiter la ressaisie', 'qual', 'ind', ['Une sauvegarde est faite régulièrement par le service informatique', 'Après une restauration, il manque au plus quatre heures de saisie', 'Aucune donnée ne peut jamais être perdue'], 1],
  ['E6', 'Travailler sans Internet', 'qual', 'ind', ['L\'accueil est équipé d\'une deuxième liaison Internet', 'L\'accueil sait quoi faire en cas de coupure d\'Internet', 'Internet débranché, l\'accueil ouvre et modifie le planning du jour'], 2],
  ['E7', 'Ouvrir vite un dossier', 'qual', 'sou', ['Un dossier de 20 Mo s\'ouvre en moins de 3 secondes un mercredi après-midi', 'Le réseau fonctionne à 1 Gbit/s sur toutes les prises', 'Les utilisateurs trouvent le réseau plus rapide qu\'avant'], 0],
  ['E8', 'Protéger les dossiers des mineurs', 'loi', 'ind', ['L\'Académie respecte le RGPD', 'Seuls les éducateurs référents ouvrent ces dossiers, et chaque accès est inscrit au journal', 'Un antivirus à jour protège le serveur de dossiers'], 1],
  ['E9', 'Tenir le budget', 'cont', 'ind', ['Les achats coûtent moins de 45 000 € hors taxes', 'La solution est la moins chère des trois pistes', 'Achats et dépenses annuelles : 45 000 € hors taxes au plus sur cinq ans'], 2],
  ['E10', 'Ouvrir à la date prévue', 'cont', 'ind', ['Tout est installé, testé et accepté avant le lundi 10 janvier 2028', 'Le matériel est commandé avant la fin de l\'année', 'Les travaux avancent aussi vite que possible'], 0],
  ['E11', 'Réduire l\'empreinte', 'cont', 'sou', ['Le projet est écologique', 'Le serveur est reconditionné, et garanti cinq ans', 'Le matériel est recyclé à la fin'], 1],
  ['E12', 'Internet pour les visiteurs', 'fonc', 'sou', ['20 téléphones de visiteurs ouvrent Internet, et rien d\'autre', 'Les visiteurs disposent d\'une connexion agréable', 'Les visiteurs demandent le mot de passe du personnel'], 0],
];
X.LAW = [
  ['l1', 'Inscrire les dossiers des jeunes au registre des traitements', true, 'Nouveau traitement, nouvelle fiche au registre.'],
  ['l2', 'Demander l\'autorisation de la CNIL avant d\'ouvrir l\'Académie', false, 'Pour un dossier de ce type, le RGPD demande de tenir ses preuves, pas d\'attendre une autorisation préalable.'],
  ['l3', 'Informer les familles : quelles données, pourquoi, combien de temps', true, 'L\'information est due lors de la collecte, même si aucun accord n\'est demandé.'],
  ['l4', 'Signer un contrat de sous-traitance avec tout prestataire qui peut lire les dossiers', true, 'C\'est l\'article 28 du RGPD, cité par Nora.'],
  ['l5', 'Garder les dossiers sans limite, au cas où un ancien les réclame', false, 'Une durée se fixe à l\'avance, selon l\'usage. « Au cas où » n\'est pas une raison.'],
  ['l6', 'Acheter une licence pour chaque nouveau poste ou compte, selon le contrat de l\'éditeur', true, 'Installer au-delà de ses droits est une contrefaçon, même par oubli.'],
  ['l7', 'Faire certifier Aurora ISO/IEC 27001 avant d\'enregistrer le premier dossier', false, 'Cette certification est une démarche volontaire, pas une condition légale pour tenir ces dossiers.'],
];

// ===================================================================== étude d'impact
X.COMP = [ // [id, élément, touché ?, actions proposées, bonne action, indice]
  ['k1', 'Pare-feu du siège', true, ['Le remplacer par un modèle plus puissant', 'Ajouter la liaison et ses règles, un soir, après sauvegarde de sa configuration', 'Autoriser tout ce qui vient de l\'Académie'], 1],
  ['k2', 'Plan d\'adressage', true, ['Reprendre les adresses du siège, déjà connues de l\'équipe', 'Laisser la box de l\'opérateur choisir les adresses', 'Réserver un bloc qui ne chevauche pas celui du siège'], 2],
  ['k3', 'Annuaire des comptes', true, ['Créer les comptes et un groupe par service de l\'Académie', 'Créer un compte commun à toute l\'Académie', 'Donner aux arrivants les groupes du siège, on triera après'], 0],
  ['k4', 'Sauvegardes du siège', true, ['Garder les copies de l\'Académie seulement à l\'Académie', 'Sauvegarder l\'Académie à la main, une fois par mois', 'Ajouter la copie de l\'Académie la nuit, et vérifier la place libre'], 2],
  ['k5', 'Inventaire et licences', true, ['Enregistrer chaque appareil et compter les licences nécessaires', 'Faire l\'inventaire à la fin de la première année', 'Copier la liste des postes du siège'], 0],
  ['k6', 'Centre de services', true, ['Demander à l\'Académie de n\'appeler qu\'en semaine', 'Prévoir des appels le samedi et un deuxième site à dépanner', 'Confier tous les appels à l\'accueil de l\'Académie'], 1],
  ['k7', 'Site web du club', false], ['k8', 'Caisses de la boutique', false], ['k9', 'Logiciel de paie', false],
];
X.ACTORS = [['Accueil de l\'Académie', 1], ['Léa et Hugo', 3], ['Nora', 0], ['Quentin', 2]];
X.ACTCH = ['Un traitement de plus au registre, une durée de conservation à fixer', 'De nouveaux gestes : où est le planning, que faire sans Internet', 'Un pare-feu à modifier, puis un site de plus à mettre à jour', 'Des appels du samedi, un bâtiment à quatre kilomètres'];
X.RISKS = [
  ['r1', 'Le changement sur le pare-feu coupe la liaison de la boutique', ['Prévenir la boutique le lendemain si elle est coupée', 'Changer le soir, garder la configuration d\'avant, tester la boutique', 'Demander à la boutique de fermer une journée'], 1],
  ['r2', 'Un jeune accède au serveur depuis le Wi-Fi', ['Séparer les réseaux, bloquer au pare-feu, et essayer pour de vrai', 'Cacher le nom du serveur', 'Afficher une interdiction dans le hall'], 0],
  ['r3', 'La fibre n\'est pas livrée à temps', ['Attendre : l\'opérateur est responsable', 'Reporter l\'ouverture d\'un mois', 'Commander tôt, et prévoir une liaison mobile provisoire'], 2],
  ['r4', 'Une copie mal réglée ralentit Internet au siège en journée', ['Arrêter les copies', 'Copier la nuit, et surveiller la première semaine', 'Prendre une fibre dix fois plus rapide'], 1],
];
X.STEPS = ['Sauvegarder la configuration du pare-feu', 'Prévenir la boutique et le centre de services', 'Faire le changement après 20 h', 'Tester l\'Académie, puis la boutique', 'Si un test échoue, remettre la configuration d\'avant', 'Noter le changement dans la documentation'];
X.COPYMIN = 40;   // 30 Go × 8 = 240 Gbit ; à 100 Mbit/s : 2 400 s

// ===================================================================== scénarios, conformité, coût de possession
X.SCEN = { A: ['Serveur sur place', 'Reconditionné, avec un stockage qui peut le remplacer'], B: ['Service du siège', 'Les dossiers restent au siège, ouverts à distance'], C: ['Service hébergé', 'Un prestataire garde les dossiers, par abonnement'] };
X.CONFV = { ok: 'Tenue', part: 'Avec réserve', ko: 'Non tenue' };
X.CONFQ = [['E4', 'Une heure de panne au plus'], ['E5', 'Quatre heures de ressaisie au plus'], ['E6', 'Planning sans Internet'], ['E8', 'Dossiers des mineurs protégés'], ['E10', 'Prêt avant le 10 janvier']];
X.CONFOK = { A: { E4: 'ok', E5: 'ok', E6: 'ok', E8: 'ok', E10: 'ok' }, B: { E4: 'ok', E5: 'ok', E6: 'ko', E8: 'ok', E10: 'ok' }, C: { E4: 'ok', E5: 'ok', E6: 'part', E8: 'part', E10: 'ok' } };
X.FREQ = { once: 'Une fois', year: 'Chaque année' };
// socle commun aux trois pistes : [libellé, prix unitaire, quantité, fréquence]
X.BASE = [['Commutateur 24 ports, administrable', 650, 2, 'once'], ['Pare-feu', 1200, 1, 'once'], ['Borne Wi-Fi', 240, 2, 'once'], ['Onduleur', 480, 1, 'once'], ['Câblage, par prise', 95, 44, 'once'], ['Pose et réglages par Ondalis, par jour', 650, 3, 'once'], ['Fibre, par mois', 90, 12, 'year'], ['Support du pare-feu', 300, 1, 'year']];
// lignes propres à chaque piste : [id, libellé, prix, unité, quantité juste, fréquence juste, quantité du brouillon, fréquence du brouillon]
X.TCO = {
  A: [['a1', 'Serveur reconditionné', 2600, 'appareil', 1, 'once', 1, 'once'], ['a2', 'Stockage et disques', 1820, 'ensemble', 1, 'once', 1, 'once'], ['a3', 'Installation', 650, 'jour', 2, 'once', 2, 'once'], ['a4', 'Maintenance du serveur', 420, 'an', 1, 'year', 1, 'once'], ['a5', 'Électricité', 0.25, 'kWh', 1752, 'year', '', 'year'], ['a6', 'Temps de Quentin', 320, 'jour', 6, 'year', '', 'year'], ['a7', 'Retrait et effacement des disques', 150, 'ensemble', 1, 'once', 1, 'once']],
  B: [['b1', 'Disques en plus au siège', 1800, 'ensemble', 1, 'once', 1, 'once'], ['b2', 'Installation', 650, 'jour', 2, 'once', 2, 'once'], ['b3', 'Deuxième liaison', 60, 'mois', 12, 'year', 1, 'year'], ['b4', 'Temps de Quentin', 320, 'jour', 3, 'year', 3, 'year']],
  C: [['c1', 'Abonnement, par compte et par mois', 11, 'compte × mois', 312, 'year', 26, 'year'], ['c2', 'Sauvegarde indépendante, par compte et par mois', 2, 'compte × mois', 312, 'year', '', 'year'], ['c3', 'Reprise des données', 1500, 'forfait', 1, 'once', 1, 'year'], ['c4', 'Formation des salariés', 300, 'session', 2, 'once', 2, 'once'], ['c5', 'Temps de Quentin', 320, 'jour', 2, 'year', 2, 'year']],
};
X.TCOTIP = { a4: 'Relis le relevé de Claire : cette maintenance se paye-t-elle une seule fois ?', a5: '200 W = 0,2 kW, 24 heures par jour, 365 jours : combien de kWh par an ?', a6: 'Ton temps et celui de Quentin ne sont pas gratuits. Le nombre de jours est dans le relevé.', b3: 'Le prix est par mois. Combien de mois dans une année ?', c1: '26 comptes, oui, mais pendant combien de mois par an ?', c2: 'La sauvegarde indépendante se paye aussi par compte et par mois.', c3: 'On ne reprend les données qu\'une seule fois.' };

// ===================================================================== grille de choix
X.CRIT = [ // [id, critère, poids demandé par Karim, barème de 1 à 5]
  ['dis', 'Disponibilité', 30, ['S\'arrête dès qu\'Internet s\'arrête', 'S\'arrête souvent', 'Sans Internet, un usage réduit reste possible', 'Presque tout marche sans Internet', 'Tout marche sans Internet, et une copie prend le relais'], { A: 5, C: 3 }],
  ['cou', 'Coût sur cinq ans, socle compris', 25, ['Plus de 50 000 €', 'De 45 000 à 50 000 €', 'De 40 000 à 45 000 €', 'De 35 000 à 40 000 €', 'Moins de 35 000 €'], { A: 4, C: 3 }],
  ['exp', 'Temps d\'exploitation', 20, ['Plus de 8 jours par an', 'De 6 à 8 jours par an', 'De 4 à 5 jours par an', '3 jours par an', '2 jours par an ou moins'], { A: 2, C: 5 }],
  ['del', 'Délai', 15, ['Après l\'ouverture', 'De 11 à 13 semaines', 'De 7 à 10 semaines', 'De 4 à 6 semaines', '3 semaines ou moins'], { A: 4, C: 5 }],
  ['env', 'Environnement', 10, ['Tout neuf, sans garantie longue', 'Tout neuf, garanti cinq ans', 'Consommation non communiquée', 'Reconditionné et consommation connue', 'Aucun matériel de plus, consommation connue'], { A: 4, C: 3 }],
];

// ===================================================================== contrat et responsabilités
X.CLAUSES = [ // [id, titre, texte, à négocier ?, corrections, bonne correction, pourquoi]
  ['c1', 'Objet', 'Le prestataire installe et règle le réseau de l\'Académie, selon le cahier des charges et les spécifications annexés.', false],
  ['c2', 'Délai', 'Les travaux seront réalisés dans les meilleurs délais.', true, ['Demander par téléphone de faire vite', 'Écrire une date de fin, et une pénalité par jour de retard', 'Payer davantage pour obtenir une priorité'], 1, 'Sans date, rien ne permet de constater un retard.'],
  ['c3', 'Dépannage', 'Le prestataire intervient sous 4 heures ouvrées. Il répare dès que possible.', true, ['Exiger que le matériel ne tombe jamais en panne', 'Se contenter de l\'intervention sous 4 heures', 'Ajouter un délai de rétablissement garanti, et la conséquence s\'il est dépassé'], 2, 'Intervenir n\'est pas réparer : tu connais la différence entre GTI et GTR.'],
  ['c4', 'Données', 'Le prestataire peut consulter les données du client pour ses besoins, notamment statistiques.', true, ['Limiter l\'accès aux seules instructions d\'Aurora, dans un contrat de sous-traitance', 'Demander au prestataire de rester discret', 'Retirer la clause et ne plus en parler'], 0, 'L\'article 28 du RGPD exige un contrat, et un sous-traitant agit sur instruction.'],
  ['c5', 'Paiement', 'Le client verse 30 % à la commande et 70 % après la signature de la recette.', false],
  ['c6', 'Responsabilité', 'Le prestataire n\'est responsable d\'aucun dommage, quelle qu\'en soit la cause.', true, ['Accepter : tous les contrats disent cela', 'Prévoir un plafond raisonnable, sans vider le contrat de ses obligations', 'Exiger une responsabilité sans limite, même pour la foudre'], 1, 'Une clause qui prive l\'obligation essentielle de sa substance est réputée non écrite (Code civil, article 1170).'],
  ['c7', 'Fin du contrat', 'À la fin du contrat, le prestataire conserve les mots de passe et la documentation.', true, ['Prévoir la remise des accès, des configurations et de la documentation', 'Changer tous les équipements à la fin du contrat', 'Signer pour vingt ans, afin que la question ne se pose pas'], 0, 'C\'est la réversibilité : pouvoir changer de prestataire sans repartir de zéro.'],
  ['c8', 'Confidentialité', 'Chaque partie garde secrètes les informations reçues, pendant le contrat et cinq ans après.', false],
];
X.RESPV = { aurora: 'Aurora', ondalis: 'Ondalis', op: 'Opérateur' };
X.RESP = [['q1', 'Poser les prises et remettre les mesures', 'ondalis'], ['q2', 'Décider qui lit les dossiers des jeunes', 'aurora'], ['q3', 'Régler les équipements selon les spécifications', 'ondalis'], ['q4', 'Réparer la fibre coupée dans la rue', 'op'], ['q5', 'Contrôler les sauvegardes et tester une restauration', 'aurora'], ['q6', 'Prévenir par écrit qu\'une demande du client est risquée', 'ondalis'], ['q7', 'Signer la recette', 'aurora']];

// ===================================================================== qualité et continuité
X.BKF = ['Toutes les 4 heures', 'Chaque nuit', 'Chaque semaine', 'Après chaque changement'];
X.BKD = ['Stockage de l\'Académie', 'Serveur de sauvegarde du siège', 'Le même disque, dans un autre dossier'];
X.BACK = [['b1', 'Dossiers et planning, pour redémarrer vite', [0], [0]], ['b2', 'Dossiers et planning, copie loin du bâtiment', [1], [1]], ['b3', 'Réglages du pare-feu et des commutateurs', [3], [1]]];
X.LOGV = ['Garder de six mois à un an', 'Garder sans limite', 'Ne pas garder'];
X.LOGS = [['j1', 'Accès aux dossiers des jeunes : qui, quoi, quand', 0], ['j2', 'Changements de réglage du pare-feu', 0], ['j3', 'Contenu des pages lues par les jeunes', 2]];
X.ALV = ['Appel immédiat à l\'astreinte', 'Ticket traité dans la journée', 'Simple ligne au journal'];
X.ALERT = [['a1', 'Le serveur ne répond plus depuis 2 minutes', [0]], ['a2', 'Le disque des dossiers est plein à 80 %', [1]], ['a3', 'La copie de la nuit a échoué', [1]], ['a4', 'Un poste d\'étude est éteint à 20 h', [2]]];
X.DEG = ['Constater la panne et noter l\'heure', 'Prévenir l\'accueil et le centre de services', 'Ouvrir les dossiers sur le stockage, à la place du serveur', 'Réparer ou remplacer le serveur', 'Recopier vers le serveur ce qui a été saisi pendant la panne', 'Revenir sur le serveur après 21 h', 'Vérifier avec l\'accueil et écrire le compte rendu'];
X.PRICE = { fw: 1200, sw: 650, srv: 2600, nas: 1100, ap: 240, box: 150, rt: 900 };

// ===================================================================== spécifications techniques : [id, élément, options, bonne option, exigences possibles]
X.SPEC = [
  ['s1', 'Commutateurs', ['24 ports à 1 Gbit/s, sans réglage à faire', '24 ports à 1 Gbit/s, administrables, VLAN, alimentation des bornes par le câble (PoE)', 'Exactement le modèle du siège, même référence'], 1, ['E1', 'E3', 'E7', 'E13']],
  ['s2', 'Pare-feu', ['Filtrage entre les réseaux internes, journal exportable, 8 ports à 1 Gbit/s', 'Le plus puissant du catalogue', 'Celui de la box de l\'opérateur, déjà inclus'], 0, ['E3', 'E8', 'E12']],
  ['s3', 'Bornes Wi-Fi', ['Bornes discrètes, à fixer au plafond', 'Une borne puissante au centre du bâtiment', 'Plusieurs réseaux Wi-Fi séparés par VLAN, 50 appareils actifs par borne'], 2, ['E3', 'E12']],
  ['s4', 'Serveur', ['Reconditionné, disques en miroir (RAID 1), pièces garanties 5 ans', 'Neuf, renouvelé tous les deux ans', 'Un poste de bureau avec un grand disque'], 0, ['E2', 'E4', 'E11']],
  ['s5', 'Stockage', ['Copie chaque nuit vers un disque USB', 'Copie toutes les 4 heures, dossiers ouvrables si le serveur s\'arrête', 'Le plus de téraoctets possible pour le prix'], 1, ['E4', 'E5']],
  ['s6', 'Onduleur', ['Une multiprise avec parafoudre', 'Une batterie qui tient toute une journée', '15 minutes à la charge prévue, arrêt propre du serveur avant la fin'], 2, ['E4']],
  ['s7', 'Liaison vers l\'atelier', ['Cuivre de 130 mètres, plus simple à poser', 'Fibre optique de 130 mètres, 1 Gbit/s, mesurée après la pose', 'Une borne Wi-Fi dirigée vers l\'atelier'], 1, ['E13', 'E7']],
];
X.REQNEW = ['E13', 'Atelier vidéo', 'fonc', 'ind', '6 postes déposent leurs films avec les dossiers, sur un réseau séparé des bureaux'];

// ===================================================================== plan de tests : [exigence, gestes, bon, jeux d'essai, bon, résultats attendus, bon]
X.TESTS = [
  ['E2', ['Ouvrir une session et essayer deux dossiers', 'Relire la liste des droits', 'Demander aux salariés si tout va bien'], 0, ['Le compte administrateur', 'Un compte du service Hébergement, un dossier Hébergement et un dossier Sport', 'Un compte créé pour le test, sans groupe'], 1, ['Aucun message d\'erreur', 'Les deux dossiers s\'ouvrent', 'Le premier s\'ouvre, le second est refusé'], 2],
  ['E3', ['Regarder le schéma', 'Depuis le Wi-Fi des jeunes, ouvrir un site, puis l\'adresse du serveur', 'Mesurer la force du signal'], 1, ['Un téléphone relié au Wi-Fi des jeunes, le serveur 10.20.30.10', 'Un poste de l\'accueil, le serveur 10.20.30.10', 'Le téléphone de Karim, en 5G'], 0, ['Le site s\'ouvre lentement', 'Le site et le serveur s\'ouvrent', 'Le site s\'ouvre, le serveur ne répond pas'], 2],
  ['E4', ['Attendre une vraie panne', 'Arrêter le serveur et chronométrer jusqu\'au retour des dossiers', 'Lire la garantie du constructeur'], 1, ['Un dossier témoin, ouvert depuis l\'accueil', 'Un serveur déjà éteint depuis la veille', 'Tous les dossiers réels, un lundi matin'], 0, ['Le serveur redémarre', 'Quelqu\'un a été prévenu', 'Le dossier témoin est de nouveau ouvert en moins de 60 minutes'], 2],
  ['E5', ['Restaurer la dernière copie et chercher les derniers fichiers', 'Vérifier que le logiciel de copie affiche « Terminé »', 'Compter les fichiers du serveur'], 0, ['Un dossier vide', 'Les données de l\'an dernier', 'Un fichier témoin modifié toutes les heures'], 2, ['Le fichier témoin retrouvé a au plus 4 heures', 'La restauration se termine', 'La copie pèse autant que la veille'], 0],
  ['E6', ['Ralentir Internet', 'Débrancher la box, puis ouvrir et modifier le planning', 'Demander à l\'opérateur son taux de panne'], 1, ['Le planning du jour, un rendez-vous ajouté à 15 h', 'Le planning de l\'an dernier, sans modification', 'Une page web quelconque'], 0, ['Un message explique la panne', 'Le planning s\'ouvre en lecture seule', 'Le rendez-vous de 15 h est enregistré et visible d\'un autre poste'], 2],
  ['E7', ['Chronométrer l\'ouverture d\'un dossier pendant l\'heure la plus chargée', 'Lire la vitesse écrite sur le commutateur', 'Chronométrer un dimanche, quand tout est calme'], 0, ['Un fichier texte de 2 Ko', 'Un film de 40 Go', 'Un dossier de 20 Mo, ouvert depuis dix postes à la fois'], 2, ['Le plus rapide possible', 'Moins de 3 secondes sur chaque poste', 'Moins de 3 secondes en moyenne, une fois sur deux'], 1],
  ['E8', ['Ouvrir le dossier d\'un jeune avec deux comptes, puis lire le journal', 'Vérifier que le journal existe', 'Faire signer un engagement aux éducateurs'], 0, ['Le vrai dossier d\'un jeune', 'Un dossier fictif, un éducateur référent et un agent d\'accueil', 'Le compte de Quentin'], 1, ['Le journal contient des lignes', 'Accès permis puis refusé, et les deux lignes au journal', 'Les deux comptes ouvrent le dossier'], 1],
  ['E13', ['Compter les postes de l\'atelier', 'Tirer un câble provisoire pour voir', 'Déposer un film depuis l\'atelier, puis essayer d\'ouvrir l\'imprimante des bureaux'], 2, ['Un film de 2 Go et l\'adresse de l\'imprimante', 'Une photo de 100 Ko', 'Une clé USB'], 0, ['Le film est déposé et l\'imprimante répond', 'Le film est déposé, l\'imprimante ne répond pas', 'La lampe du commutateur est verte'], 1],
];
X.EVOK = [['Plan d\'adressage', true], ['Schéma réseau', true], ['Matrice de flux', true], ['Inventaire du matériel', true], ['Fibre de l\'opérateur', false], ['Contrat du site web du club', false]];
X.EVOCOST = 2240;   // 650 + 900 + 2 × 60 + 6 × 95
})(typeof window !== 'undefined' ? window : globalThis);

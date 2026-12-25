/* Uptime · Trouver les failles d'une architecture (certification CISSP, 3.5) — modèle sans DOM.
   Sommaire :
   1. utilitaires ;
   2. X.A, la « revue d'architecture » : un schéma, des lignes relevées sur chaque composant, un intrus qui avance de composant en
      composant, des contrôles qui ferment des passages et des besoins qu'il ne faut pas casser ;
   3. la grille : quinze familles de systèmes, faiblesses, responsables ;
   4. les schémas et les constats (missions 1, 5, 8 et banc d'essai) ;
   5. le portail statistique (mission 2), avec une vraie recherche de déductions ;
   6. les zones du stade (3), le partage du cloud (4), le parc d'objets (6), la nuit de crise (7), la déclaration (8) ;
   7. documents, opérations (X.act) et états de départ.
   L'état L est du JSON pur. Une erreur d'usage lève une exception dont le message s'affiche tel quel. */
(function (G) {
'use strict';
const X = G.ARV = {};

// ===================================================================== 1. utilitaires
const err = X.err = m => { const e = new Error(m); e.use = true; throw e; };
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (n, d = 0) => { const [a, b] = (+n || 0).toFixed(d).split('.'); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (b ? ',' + b : ''); };
const eur = (n, d = 0) => num(n, d) + ' €';
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const long = s => { const [y, m, d] = s.split('-').map(Number); return `${JOURS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${y}`; };
// ordre d'affichage stable mais sans rapport avec l'ordre d'écriture : la bonne correction n'est jamais « toujours la première »
const mix = (list, seed) => { const h = t => { let x = 2166136261; for (const c of String(t)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } x ^= x >>> 15; x = Math.imul(x, 2246822507); return (x ^ (x >>> 13)) >>> 0; }; return list.slice().sort((a, b) => h(seed + '/' + a[0]) - h(seed + '/' + b[0])); };
const keys = o => Object.keys(o);
X.util = { clone, esc, num, eur, norm, long, mix, keys };

// ===================================================================== 2. la revue d'architecture
/* Schéma : { vb, zones: [[titre, x, y, l, h]], nd: { id: [nom, rôle, famille, x, y, [[ligne, texte], …]] }, ln: [[a, b, étiquette]],
     start: [départs], goal: [buts], hops: [[de, vers, [lignes qui l'expliquent], récit, [contrôles qui ferment]]],
     ctl: { id: [nom, composant, euros, jours, effet] }, need: [[id, besoin, [contrôles qui le cassent], explication]] }
   Un passage n'existe que s'il est dans `hops` : un trait du schéma dit que deux composants se parlent, pas qu'un intrus passe. */
const A = X.A = {};
A.lines = S => keys(S.nd).flatMap(k => S.nd[k][5].map(l => ({ id: l[0], t: l[1], n: k })));
A.line = (S, id) => A.lines(S).find(l => l.id === id);
A.linked = (S, a, b) => S.ln.some(l => (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a));
A.near = (S, a) => keys(S.nd).filter(k => k !== a && A.linked(S, a, k));
A.open = (h, on) => !h[4].some(c => on.includes(c));
A.fresh = S => ({ from: S.start[0], steps: [], on: [], ran: '' });
A.sig = st => [st.from, st.steps.map(s => s.to + ':' + s.l).join('>'), st.on.slice().sort().join()].join('|');
// l'intrus suit le trajet dessiné ; il s'arrête au premier passage que rien n'explique
A.walk = (S, st, on = st.on) => {
  let cur = st.from; const out = [];
  for (const s of st.steps) {
    const c = S.hops.filter(h => h[0] === cur && h[1] === s.to), hit = c.find(h => h[2].includes(s.l) && A.open(h, on));
    const cut = c.find(h => h[2].includes(s.l) && !A.open(h, on)), b = S.nd[s.to][0], a = S.nd[cur][0];
    if (hit) out.push({ f: cur, to: s.to, l: s.l, ok: true, m: hit[3] });
    else {
      const why = cut ? `Passage fermé par « ${S.ctl[cut[4].find(k => on.includes(k))][0]} ».` : c.length ? `Un passage existe peut-être de « ${a} » vers « ${b} », mais la ligne citée ne l'explique pas.` : `Ces deux composants se parlent, mais rien dans cette ligne ne permet à un intrus de passer de « ${a} » à « ${b} ».`;
      out.push({ f: cur, to: s.to, l: s.l, ok: false, m: why }); return { steps: out, end: cur, stop: true, done: false };
    }
    cur = s.to;
  }
  return { steps: out, end: cur, stop: false, done: S.goal.includes(cur) && out.length > 0 };
};
// tous les composants qu'un intrus peut encore atteindre depuis tous les départs, avec un trajet pour chacun
A.reach = (S, on) => {
  const via = {}; S.start.forEach(s => { via[s] = []; }); const q = S.start.slice();
  while (q.length) { const c = q.shift(); S.hops.forEach(h => { if (h[0] === c && !via[h[1]] && A.open(h, on)) { via[h[1]] = via[c].concat([[c, h[1], h[2][0]]]); q.push(h[1]); } }); }
  return via;
};
A.left = (S, on) => { const r = A.reach(S, on); return S.goal.filter(g => r[g] && r[g].length); };
A.broken = (S, on) => S.need.filter(n => n[2].some(c => on.includes(c)));
A.cost = (S, on) => on.reduce((a, k) => ({ eur: a.eur + S.ctl[k][2], day: a.day + S.ctl[k][3] }), { eur: 0, day: 0 });
// un contrôle est inutile si aucun passage encore ouvert sans lui ne se ferme grâce à lui
A.useless = (S, on) => on.filter(k => !S.hops.some(h => h[4].includes(k)));

// ===================================================================== 3. la grille
/* Une seule grille pour quinze familles : ce qu'elle suppose, ce qui casse, qui en répond d'habitude, ce qui compense quand on ne peut pas corriger.
   Le dernier champ vaut 1 pour une famille ajoutée par le programme 2027. */
X.FAM = {
  client: ['Client-based systems', 'Postes, navigateurs, applications mobiles', 'Que la machine de l\'utilisateur dit la vérité.', 'Prix ou droits calculés chez le client, secrets dans l\'application, données laissées en cache, code ajouté.', 'L\'éditeur pour le code, l\'informatique pour le poste.', 'Tout revérifier côté serveur ; ne rien garder de secret côté client.', 0],
  server: ['Server-based systems', 'Services web, fichiers, applications', 'Que les demandes reçues sont honnêtes et peu nombreuses.', 'Injection, requête détournée (SSRF), service exposé pour rien, privilège excessif, épuisement.', 'L\'équipe applicative pour le code, l\'infrastructure pour le système.', 'Réduire les services et les sorties réseau ; un compte par service ; limites de débit.', 0],
  db: ['Database systems', 'Bases, entrepôts, portails de statistiques', 'Que celui qui interroge a le droit de comprendre la réponse.', 'Injection, déduction (inference), regroupement (aggregation), copies oubliées, accès concurrents.', 'Le propriétaire des données pour les règles, l\'administrateur pour la base.', 'Vues limitées, seuils, arrondis, rapports préparés, copies aussi protégées que l\'original.', 0],
  crypto: ['Cryptographic systems', 'Coffres de clés, bibliothèques, signatures', 'Que la clé est secrète, neuve et bien choisie.', 'Clé dans le code, hasard prévisible, vieil algorithme, mode mal choisi, clé jamais remplacée.', 'Le propriétaire du système, avec l\'équipe qui garde les clés.', 'Inventaire des clés, remplacement prévu, possibilité de changer d\'algorithme.', 0],
  ics: ['Industrial Control Systems (ICS)', 'Automates, supervision, gestion du bâtiment', 'Que seul un ami peut atteindre le réseau.', 'Commandes sans authentification, longévité, arrêt impossible, scan qui bloque un automate.', 'L\'exploitant du procédé ; l\'informatique conseille.', 'Zones et passages contrôlés, sens unique, poste de rebond, sécurité des personnes à part.', 0],
  cloud: ['Cloud-based systems (SaaS, PaaS, IaaS)', 'Services loués', 'Que chacun sait ce qui est à sa charge.', 'Mauvais réglage, comptes trop larges, frontière floue, données sans copie, sortie impossible.', 'Le contrat le dit. Données et comptes restent au client.', 'Tableau des responsabilités, réglages vérifiés en continu, copie hors du service.', 0],
  dist: ['Distributed systems', 'Plusieurs machines qui coopèrent', 'Que les messages arrivent une fois, dans l\'ordre, à l\'heure.', 'Message rejoué, horloges décalées, copies en désaccord, panne partielle, nœud menteur.', 'L\'architecte du système complet, pas chaque équipe pour son morceau.', 'Numéro unique par opération, délais et reprises bornés, authentification entre nœuds.', 0],
  iot: ['Internet of Things (IoT)', 'Capteurs, caméras, montres, serrures', 'Que quelqu\'un s\'en occupera après l\'achat.', 'Mot de passe d\'usine, pas de mise à jour, radio ouverte, fabricant disparu.', 'Celui qui l\'a acheté, même si ce n\'est pas l\'informatique.', 'Réseau à part, sorties seules, inventaire, date de fin de support exigée à l\'achat.', 0],
  micro: ['Microservices (API)', 'Petits services qui s\'appellent', 'Que l\'appelant a déjà été vérifié par quelqu\'un d\'autre.', 'Objet d\'un autre servi sans contrôle, version oubliée, confiance entre services, trop de données renvoyées.', 'L\'équipe de chaque service, et une personne pour l\'inventaire des API.', 'Autorisation dans chaque service, identité de service, passerelle, limites.', 0],
  cont: ['Containerization', 'Conteneurs et orchestrateur', 'Que le noyau partagé tient bon.', 'Image vulnérable ou inconnue, conteneur privilégié, secret dans l\'image, voisins de sensibilité différente.', 'L\'équipe qui construit l\'image, et celle qui tient la plateforme.', 'Images signées et analysées, aucun privilège, hôtes séparés par sensibilité.', 0],
  serverless: ['Serverless', 'Fonctions lancées à la demande', 'Que chaque appel est voulu, et que quelqu\'un paie.', 'Rôle trop large, événement non contrôlé, boucle, facture sans plafond, dépendance vulnérable.', 'Le client pour le code, les droits et les plafonds.', 'Un rôle par fonction, plafond d\'exécutions, budget avec alerte, événements validés.', 0],
  emb: ['Embedded systems', 'Un ordinateur dans un objet : tourniquet, imprimante, voiture', 'Qu\'on ne l\'ouvrira jamais.', 'Micrologiciel figé, port de test, clé identique partout, accès physique.', 'Le fabricant pour le correctif, l\'acheteur pour la suite.', 'Isoler, filtrer, surveiller, remplacer à date.', 0],
  hpc: ['High-Performance Computing (HPC)', 'Grappes de calcul', 'Que les utilisateurs se connaissent et que la vitesse passe d\'abord.', 'Espace de travail partagé, contrôle abandonné pour la performance, calcul détourné, données résiduelles.', 'Le responsable de la plateforme, et chaque projet pour ses données.', 'Quatre zones séparées, contrôle à l\'entrée, nettoyage entre travaux, quotas.', 0],
  edge: ['Edge computing systems', 'Calcul posé près de l\'utilisateur', 'Que la boîte est toujours où on l\'a posée.', 'Vol, accès physique, cache qui mélange les clients, coupure, centaines d\'exemplaires à tenir à jour.', 'L\'équipe centrale, avec un relais sur chaque site.', 'Disque chiffré, démarrage vérifié, données gardées peu de temps, effacement à distance.', 0],
  virt: ['Virtualized systems', 'Machines virtuelles et hyperviseur', 'Que la cloison entre deux machines est étanche.', 'Évasion, console d\'administration exposée, instantané oublié, prolifération (VM sprawl).', 'L\'équipe de virtualisation ; le fournisseur dans le cloud.', 'Réseau d\'administration à part, correctifs rapides, inventaire, instantanés datés.', 0],
  ot: ['Operational Technology (OT)', 'Tout ce qui agit sur le monde physique', 'Que la disponibilité et la sécurité des personnes priment.', 'Les défauts des ICS, étendus au bâtiment, à l\'accès, à l\'incendie.', 'L\'exploitant du procédé.', 'Comme pour les ICS : séparer, filtrer, prévoir la conduite manuelle.', 1],
  supply: ['Supply chain risk', 'Ce que d\'autres ont fabriqué', 'Que le colis est celui qui a été envoyé.', 'Composant piégé, mise à jour non vérifiée, dépendance abandonnée.', 'L\'acheteur choisit, le fournisseur prouve.', 'Signature vérifiée, liste des composants (SBOM), source de repli.', 1],
  auto: ['Autonomous systems', 'Robots, drones, véhicules', 'Que les capteurs disent vrai.', 'Signal trompé, situation jamais apprise, arrêt impossible.', 'L\'exploitant, qui garde la main.', 'Vérifier la vraisemblance, borner la zone, garder un arrêt humain.', 1],
  quantum: ['Quantum computing', 'Une menace future, un secret d\'aujourd\'hui', 'Que nos clés publiques resteront solides.', 'Données copiées aujourd\'hui, déchiffrées plus tard.', 'Celui qui garde un secret plus de dix ans.', 'Inventaire, puis passage aux algorithmes post-quantiques.', 1],
};
X.WK = {
  conf: ['Confiance donnée au client', 'Une valeur calculée ou contrôlée chez l\'utilisateur est crue par le serveur.'],
  secret: ['Secret exposé', 'Un mot de passe, une clé ou un jeton est lisible par quelqu\'un qui ne devrait pas l\'avoir.'],
  ssrf: ['Requête détournée (SSRF)', 'Le serveur va chercher une adresse choisie par l\'intrus, avec ses propres accès.'],
  inj: ['Injection', 'Une donnée reçue est exécutée comme une instruction.'],
  race: ['Vérifié, puis changé (race condition)', 'L\'état change entre le contrôle et l\'usage.'],
  autz: ['Autorisation absente', 'Personne ne vérifie que ce demandeur a droit à cet objet ou à cette fonction.'],
  priv: ['Privilège excessif', 'Un compte, un rôle ou un programme peut plus que sa tâche.'],
  expo: ['Exposition inutile', 'Un service écoute là où personne n\'en a besoin.'],
  copy: ['Copie oubliée', 'Une copie des données est moins protégée que l\'original.'],
  isol: ['Isolation insuffisante', 'Deux voisins de sensibilité différente partagent une cloison trop mince.'],
  maj: ['Plus de correctif', 'Le composant ne reçoit plus, ou ne peut plus recevoir, de mise à jour.'],
  src: ['Origine non vérifiée', 'Un code ou une image est accepté sans preuve de sa provenance.'],
  infer: ['Déduction (inference)', 'Des réponses permises révèlent une valeur interdite.'],
  algo: ['Cryptographie dépassée', 'Algorithme, mode ou clé qui ne protège plus.'],
  conso: ['Consommation sans limite', 'Rien n\'arrête une boucle ou un flot de demandes.'],
  usine: ['Réglage d\'usine', 'Le mot de passe ou l\'ouverture livrés sont toujours en place.'],
};

// ===================================================================== 4. schémas et constats
const S = X.SCH = {};
// ------------------------------------------------------------------ banc d'essai : la buvette
S.toy = {
  vb: [900, 300], zones: [['Au stade', 10, 14, 572, 270], ['Au siège', 600, 14, 290, 270]],
  nd: {
    pub: ['Un spectateur', 'sur le Wi-Fi public', 'client', 20, 118, [['p1', 'Wi-Fi public : ouvert à tous, sans mot de passe, comme prévu']]],
    tab: ['Tablette', 'commande de boissons', 'client', 208, 52, [['t1', 'Application verrouillée sur un seul écran'], ['t2', 'Le code du gérant (4821) est écrit dans l\'application']]],
    born: ['Borne Wi-Fi', 'deux réseaux', 'iot', 208, 184, [['b1', 'Les réseaux « public » et « caisse » se joignent : la séparation a été oubliée'], ['b2', 'Micrologiciel à jour, support jusqu\'en 2031']]],
    srv: ['Serveur buvette', 'reçoit et encaisse', 'server', 400, 118, [['s1', 'Page « gérant » : demande seulement le code à quatre chiffres'], ['s2', 'Sorties vers Internet : bloquées']]],
    bdd: ['Base des ventes', 'ventes et fidélité', 'db', 660, 118, [['d1', 'Le serveur de la buvette peut lire et effacer toutes les tables'], ['d2', 'Copie de nuit chiffrée, essayée en mars']]],
  },
  ln: [['pub', 'born', 'Wi-Fi'], ['tab', 'born', 'Wi-Fi'], ['born', 'srv', 'réseau caisse'], ['srv', 'bdd', 'requêtes'], ['pub', 'tab', 'comptoir']],
  start: ['pub'], goal: ['bdd'],
  hops: [
    ['pub', 'born', ['b1'], 'Le téléphone du spectateur passe du réseau public au réseau de caisse : aucune cloison.', ['cloison']],
    ['pub', 'tab', ['t2'], 'Le spectateur télécharge l\'application et y lit le code du gérant.', ['code']],
    ['born', 'srv', ['s1'], 'Depuis le réseau de caisse, quatre chiffres suffisent : dix mille essais, une heure.', ['compte']],
    ['tab', 'born', ['b1'], 'Avec le code en poche, il rejoint le réseau de caisse.', ['cloison']],
    ['srv', 'bdd', ['d1'], 'Le serveur a tous les droits sur la base. L\'intrus aussi, désormais.', ['droits']],
  ],
  ctl: {
    cloison: ['Séparer les deux réseaux Wi-Fi', 'born', 0, 1, 'Le public ne voit plus la caisse.'], code: ['Retirer le code de l\'application', 'tab', 0, 1, 'Le code n\'est plus lisible. La page du gérant, elle, reste ouverte aux essais.'],
    compte: ['Un compte par gérant, avec second facteur', 'srv', 200, 2, 'Quatre chiffres ne suffisent plus.'], droits: ['Droits limités : ajouter une vente, lire un prix', 'bdd', 0, 1, 'Le serveur ne peut plus lire les cartes de fidélité ni effacer.'],
    coupe: ['Couper le Wi-Fi de la buvette', 'born', 0, 0, 'Plus personne n\'entre. Plus personne ne commande non plus.'], audit: ['Journaliser les requêtes', 'bdd', 300, 1, 'On saura demain ce qui a été lu. Rien n\'est fermé.'],
  },
  need: [['vente', 'Commander une boisson depuis la tablette', ['coupe'], 'La tablette passe par la borne.'], ['pub', 'Offrir le Wi-Fi aux spectateurs', ['coupe'], 'C\'est promis sur les affiches.']],
};
// ------------------------------------------------------------------ mission 1 : la boutique
S.m1 = {
  vb: [900, 392], zones: [['Dehors', 10, 12, 196, 368], ['Serveurs de la boutique', 224, 12, 440, 368], ['Données', 682, 12, 208, 368]],
  nd: {
    net: ['Un inconnu', 'sur Internet', 'client', 24, 50, [['n1', 'N\'importe quel navigateur atteint le site : c\'est voulu']]],
    tel: ['Appli mobile', 'commande et retrait', 'client', 24, 168, [['a1', 'prix_total=84.90 : calculé par l\'application, repris tel quel par le serveur'], ['a2', 'Jeton de session : gardé dans l\'espace sécurisé du téléphone']]],
    poste: ['PC-BOUT02', 'caisse de la boutique', 'client', 24, 290, [['b1', 'caisse.ini : base=srv-bout-bdd  utilisateur=caisse  motdepasse=Caisse2024'], ['b2', 'Ventes hors ligne : fichier chiffré, vidé après l\'envoi'], ['b3', 'Extensions du navigateur : liste fermée, trois autorisées']]],
    web: ['srv-bout-web', 'site et images', 'server', 242, 108, [['c1', 'Aperçu d\'image : /apercu?url=, adresse fournie par le visiteur, sans filtre'], ['c2', 'Page d\'erreur : un numéro d\'incident, rien d\'autre'], ['c3', 'Fichiers reçus : renommés, rangés hors du site, jamais exécutés']]],
    app: ['srv-bout-app', 'commandes et stock', 'server', 480, 108, [['d1', 'Contrôle du stock, puis paiement : 240 ms entre les deux, sans verrou'], ['d2', 'Page /admin : ouverte sans connexion aux serveurs de la boutique'], ['d3', 'Limite : 40 demandes par minute et par compte']]],
    bdd: ['srv-bout-bdd', 'commandes, clients', 'db', 700, 108, [['e1', 'Recherche à la caisse : requête = "… WHERE nom=\'" + saisie + "\'"'], ['e2', 'Écoute : toute la plage 10.10.40.0/24, postes compris'], ['e3', 'Compte de l\'application : lecture et ajout, sur trois tables']]],
    sauve: ['srv-sauve', 'copies de nuit', 'db', 700, 276, [['f1', 'Copie de nuit : commandes.sql, en clair, partage lisible par toute machine du domaine'], ['f2', 'Dernière restauration essayée : 2 avril 2027, 41 minutes']]],
  },
  ln: [['net', 'web', 'HTTPS'], ['tel', 'web', 'HTTPS'], ['net', 'tel', 'téléchargement'], ['web', 'app', 'HTTP interne'], ['app', 'bdd', 'SQL'], ['poste', 'bdd', 'SQL direct'], ['bdd', 'sauve', 'copie de nuit'], ['app', 'sauve', 'partage']],
  start: ['net', 'poste'], goal: ['sauve', 'bdd'],
  hops: [
    ['net', 'web', ['c1'], 'L\'inconnu demande l\'aperçu d\'une adresse interne. Le serveur web y va pour lui.', []],
    ['web', 'app', ['d2'], 'La demande arrive du serveur web : la page /admin la croit et s\'ouvre.', []],
    ['app', 'sauve', ['f1'], 'La page /admin sait lire un partage. La copie de nuit est en clair, et lisible par ce serveur.', []],
    ['app', 'bdd', ['d2', 'e3'], 'La page /admin travaille avec le compte de l\'application : elle lit les commandes et les clients pour qui l\'ouvre.', []],
    ['poste', 'bdd', ['b1', 'e2'], 'Le mot de passe de la base est dans un fichier du poste, et la base écoute les postes.', []],
    ['poste', 'bdd', ['e1'], 'Une saisie bien choisie à la caisse devient une requête.', []],
  ],
  ctl: {}, need: [],
};
/* Constats : { w: faiblesse, o: responsable, fx: [[id, correction, un mois plus tard, 1 si elle supprime la cause]] }.
   Une ligne saine n'a ni w ni o : tout constat ouvert dessus est de trop. */
const F = X.FIX = {};
F.m1 = {
  n1: { fx: [['s', 'Réserver le site aux adresses françaises', 'Un supporter en déplacement ne peut plus commander, et l\'intrus loue une adresse à Lyon.', 0], ['c', 'Exiger un compte avant d\'afficher le moindre article', 'Les visites ont fondu de moitié. Le site public était un choix.', 0], ['m', 'Fermer le site entre minuit et six heures', 'Un quart des ventes a disparu, et aucun défaut avec.', 0], ['j', 'Ajouter un écran d\'attente contre les robots', 'Les clients patientent. Rien n\'était à corriger sur cette ligne.', 0]] },
  a1: { w: 'conf', o: 'dev', fx: [['s', 'Faire recalculer le prix par le serveur, d\'après son propre catalogue', 'Un client envoie 1,00 € : le serveur répond 84,90 €, et note l\'écart.', 1], ['c', 'Chiffrer le prix avant que l\'application ne l\'envoie au serveur', 'L\'application chiffre 1,00 € tout aussi bien que 84,90 €. C\'est toujours elle qui décide.', 0], ['m', 'Contrôler dans l\'application que le prix est bien celui du catalogue', 'L\'application modifiée saute son propre contrôle. Le serveur, lui, n\'a rien demandé.', 0], ['j', 'Comparer chaque lundi les commandes au catalogue, et rappeler les clients', 'Onze maillots à 1 € sont partis le samedi. On les a trouvés le lundi.', 0]] },
  a2: { fx: [['s', 'Garder plutôt le jeton dans un fichier chiffré de l\'application', 'Moins bien protégé qu\'avant : la clé du fichier est dans l\'application.', 0], ['c', 'Redemander le mot de passe à chaque commande passée', 'Trois clients sur dix abandonnent. Le jeton était déjà bien gardé.', 0], ['m', 'Donner au jeton une durée de vie de cinq minutes', 'On se reconnecte entre le panier et le paiement. Le jeton était déjà bien gardé.', 0], ['j', 'Garder le jeton sur le serveur et suivre l\'adresse IP', 'Un client qui passe du Wi-Fi à la 4G est déconnecté. Rien n\'était à corriger.', 0]] },
  b1: { w: 'secret', o: 'ond', fx: [['s', 'Faire passer la caisse par l\'application, avec un compte par vendeur', 'Le fichier volé ne contient plus rien d\'utile. La base ne connaît plus les postes.', 1], ['c', 'Remplacer le mot de passe par un mot de passe de vingt-quatre caractères', 'Vingt-quatre caractères, toujours écrits dans le fichier.', 0], ['m', 'Réserver la lecture du fichier au compte Windows du vendeur', 'Celui qui ouvre la session du vendeur, ou le disque, lit le fichier.', 0], ['j', 'Chiffrer le fichier, avec une clé livrée dans le logiciel de caisse', 'La clé est à côté du coffre. Il a fallu dix minutes de plus.', 0]] },
  b2: { fx: [['s', 'Garder les ventes locales trois mois, pour les litiges', 'Trois mois de clients sont partis avec un poste en réparation.', 0], ['c', 'Interdire toute vente quand le réseau est coupé', 'Quinze minutes de coupure, un samedi, et une file jusqu\'au trottoir.', 0], ['m', 'Copier aussi les ventes locales sur le partage de la boutique', 'Une copie de plus à protéger. Celle du poste l\'était déjà.', 0], ['j', 'Demander une saisie papier en double pendant les coupures', 'Deux heures de ressaisie. La ligne n\'avait pas de défaut.', 0]] },
  b3: { fx: [['s', 'Interdire toutes les extensions, sans exception', 'Le lecteur de badges passait par l\'une des trois. La liste était déjà tenue.', 0], ['c', 'Laisser le responsable du magasin compléter la liste', 'Une extension de météo lisait les pages de la caisse.', 0], ['m', 'Installer un second navigateur, réservé à la caisse', 'Deux navigateurs à tenir à jour, pour un défaut qui n\'existait pas.', 0], ['j', 'Relire la liste des extensions tous les matins', 'Trois lignes, relues trois cents fois par an.', 0]] },
  c1: { w: 'ssrf', o: 'dev', fx: [['s', 'N\'afficher que des images déjà déposées, et bloquer les sorties du serveur', 'La demande vers une adresse interne échoue deux fois : dans le code, puis au pare-feu.', 1], ['c', 'Refuser les adresses qui contiennent « localhost », « 10. » ou « 192.168 »', 'L\'intrus écrit la même adresse autrement. Il existe des dizaines d\'écritures.', 0], ['m', 'Réserver l\'aperçu aux visiteurs connectés, avec un compte gratuit', 'L\'intrus a créé un compte gratuit.', 0], ['j', 'Journaliser chaque adresse demandée, avec une alerte sur les adresses internes', 'L\'alerte sonne. La réponse est déjà partie.', 0]] },
  c2: { fx: [['s', 'Afficher aussi la version du serveur, pour aider le support', 'La version est dans un moteur de recherche. La page était bonne avant.', 0], ['c', 'Remplacer la page par un renvoi vers l\'accueil', 'Léa ne peut plus relier un appel à une erreur.', 0], ['m', 'Envoyer chaque erreur par courriel à l\'équipe de Thaïs', 'Quatre mille courriels un samedi. Le numéro suffisait.', 0], ['j', 'Chiffrer le numéro d\'incident affiché au visiteur', 'Un numéro ne révèle rien. Il est devenu illisible au téléphone.', 0]] },
  c3: { fx: [['s', 'Garder le nom d\'origine, plus parlant pour les vendeurs', 'Un fichier nommé photo.php attend son heure. Le renommage servait à cela.', 0], ['c', 'Ranger les fichiers dans le site, pour les afficher plus vite', 'Ils sont devenus accessibles à tous, et exécutables.', 0], ['m', 'Refuser tout envoi de fichier depuis Internet', 'Plus de photo pour les échanges. Les trois protections suffisaient.', 0], ['j', 'Convertir chaque fichier trois fois avant de le ranger', 'Le serveur peine, et la ligne était saine.', 0]] },
  d1: { w: 'race', o: 'dev', fx: [['s', 'Vérifier et réserver l\'article en une seule transaction', 'Deux clients, un maillot : le second lit « épuisé » avant de payer.', 1], ['c', 'Accélérer le paiement, pour réduire l\'écart à 50 ms', 'La collision est plus rare. Elle revient le jour des soldes.', 0], ['m', 'Vérifier le stock une seconde fois, juste avant l\'envoi du colis', 'Le client a déjà payé. On lui écrit pour s\'excuser.', 0], ['j', 'Garder cinq articles de marge avant d\'afficher « épuisé »', 'Cinq maillots invendus par modèle, et la même collision un peu plus tard.', 0]] },
  d2: { w: 'autz', o: 'dev', fx: [['s', 'Exiger une connexion et un rôle, même pour une demande venue d\'un serveur voisin', 'La demande détournée reçoit un refus, comme n\'importe quel inconnu.', 1], ['c', 'N\'autoriser que l\'adresse du serveur web, et refuser toutes les autres', 'C\'est justement de là que vient l\'intrus.', 0], ['m', 'Déplacer la page à une adresse longue, connue de l\'équipe seulement', 'L\'adresse est apparue dans un journal, puis ailleurs.', 0], ['j', 'Chiffrer l\'échange entre le serveur web et le serveur d\'application', 'La demande détournée voyage chiffrée. Et elle est acceptée.', 0]] },
  d3: { fx: [['s', 'Retirer la limite les jours de forte vente', 'Un robot commande tous les maillots en six secondes.', 0], ['c', 'Descendre la limite à dix demandes par minute', 'Une page en demande déjà douze. Quarante était un bon réglage.', 0], ['m', 'Compter par adresse IP plutôt que par compte', 'Tout le siège partage une adresse : tout le siège est bloqué.', 0], ['j', 'Bloquer le compte une journée au premier dépassement', 'Une supportrice pressée est restée dehors. La limite suffisait.', 0]] },
  e1: { w: 'inj', o: 'dev', fx: [['s', 'Utiliser des requêtes préparées, avec des paramètres', 'La saisie bizarre cherche un client au nom bizarre. Elle n\'en trouve pas.', 1], ['c', 'Refuser les apostrophes et les points-virgules dans la saisie', 'Mme D\'Angelo ne peut plus retirer sa commande. L\'injection passe autrement.', 0], ['m', 'Limiter la saisie à vingt caractères dans l\'écran de la caisse', 'Le contrôle est chez le client. Et vingt caractères suffisent parfois.', 0], ['j', 'Placer un pare-feu applicatif devant la base, avec des règles génériques', 'Il en arrête beaucoup. Pas la quatorzième variante.', 0]] },
  e2: { w: 'expo', o: 'inf', fx: [['s', 'N\'accepter de connexions que du serveur d\'application', 'Un poste infecté ne voit même plus la base.', 1], ['c', 'Changer le port d\'écoute pour un numéro moins connu', 'Un balayage de deux minutes le retrouve.', 0], ['m', 'Exiger un mot de passe plus long pour toute connexion', 'La porte est plus solide. Elle est toujours dans la rue.', 0], ['j', 'Relever chaque mois les connexions venues des postes', 'Vingt-neuf jours de tranquillité pour l\'intrus.', 0]] },
  e3: { fx: [['s', 'Ajouter la modification et l\'effacement, pour éviter les tickets', 'Une erreur de code a vidé une table. Le compte était bien réglé.', 0], ['c', 'Retirer aussi l\'ajout, et tout saisir à la main', 'Plus aucune commande en ligne n\'est enregistrée.', 0], ['m', 'Créer un compte de base pour chaque client', 'Quarante mille comptes à gérer, pour un compte qui était déjà limité.', 0], ['j', 'Changer le mot de passe de ce compte chaque semaine', 'Une panne par mois. Et rien n\'était en défaut sur cette ligne.', 0]] },
  f1: { w: 'copy', o: 'inf', fx: [['s', 'Chiffrer la copie, et réserver le partage au compte de sauvegarde', 'La copie volée est illisible, et le partage refuse les autres serveurs.', 1], ['c', 'Garder deux copies au lieu de trente, pour réduire ce qui peut être volé', 'Une seule suffit pour tout lire. Et on ne peut plus revenir à lundi.', 0], ['m', 'Cacher le partage, et ne donner son nom qu\'à l\'équipe de Quentin', 'Un serveur du domaine le trouve en une commande.', 0], ['j', 'Relever chaque semaine qui a ouvert le partage, et demander pourquoi', 'On sait qui. Il a déjà la copie.', 0]] },
  f2: { fx: [['s', 'Espacer les essais, puisque le dernier a réussi', 'La copie d\'août était vide. Personne ne l\'a vu.', 0], ['c', 'Essayer directement sur la base en service', 'La boutique a perdu une matinée de commandes.', 0], ['m', 'Demander à l\'éditeur une attestation annuelle', 'Il atteste que le produit sait restaurer. Pas que ta copie est bonne.', 0], ['j', 'Rejouer la restauration tous les jours, en entier', 'Quarante et une minutes par jour, pour une preuve qu\'on avait déjà.', 0]] },
};
X.OWN = {
  m1: { dev: 'Thaïs Oumarou, équipe de développement', inf: 'Quentin Lemaire, serveurs et réseaux', ond: 'Ondalis, éditeur de la caisse', son: 'Sonia Pereira, responsable de la boutique' },
  m8: { dev: 'Thaïs Oumarou, équipe de développement', inf: 'Quentin Lemaire, serveurs et réseaux', bas: 'Anselme Quéméré, automatismes du stade', hip: 'Hippolyte Daguin, calcul et vidéo', rh: 'Amandine Brun, ressources humaines', fou: 'Le fournisseur du service' },
};
// quatre incidents rejoués : ce qui arrive dépend de la correction choisie
X.EVENTS = [
  ['v1', 'Samedi, un maillot à 1 €', ['a1', 'd1'], 'Le prix est refait par le serveur, le stock est réservé avant le paiement. Samedi ordinaire.'],
  ['v2', 'Un visiteur curieux du site', ['c1', 'd2'], 'La demande détournée échoue, et la page d\'administration demande qui parle.'],
  ['v3', 'Une caisse volée à l\'ouverture', ['b1', 'e2', 'e1'], 'La caisse est perdue, pas la base : aucun mot de passe à l\'intérieur, aucune porte ouverte.'],
  ['v4', 'Un ancien prestataire se souvient du partage', ['f1'], 'Le partage lui refuse l\'entrée. Et la copie serait illisible.'],
];
// ------------------------------------------------------------------ mission 5 : du panier à l'hôte
S.m5 = {
  vb: [926, 430], zones: [['Dehors', 4, 12, 180, 406], ['Hôte node-02 : conteneurs', 372, 12, 362, 290], ['Données', 742, 12, 180, 406]],
  nd: {
    net: ['198.51.100.23', 'adresse inconnue', 'client', 10, 128, [['n1', '02:10  première connexion de cette adresse, jamais vue avant']]],
    gw: ['Passerelle d\'API', 'entrée unique', 'micro', 196, 128, [['g1', '01:50  GET /v1/commandes/88120  200  compte 4471 (propriétaire de la commande : 2090)'], ['g2', '02:11  POST /v1/vignettes  202  affiche.svg  depuis 198.51.100.23'], ['g3', '02:13  POST /v1/connexion  429  300 refus, depuis 198.51.100.77']]],
    pan: ['Panier', 'service, conteneur', 'cont', 380, 48, [['p1', '02:00  redémarrage prévu, 4 secondes'], ['p2', 'Démarrage : utilisateur 1000, aucun privilège']]],
    img: ['Vignettes', 'service, conteneur', 'cont', 380, 212, [['i1', '02:12  convertisseur : affiche.svg ouvert, processus /bin/sh lancé'], ['i2', '02:05  37 vignettes créées'], ['i3', 'Démarrage : privileged=true, dossier de l\'hôte monté']]],
    cpt: ['Compte', 'service, conteneur', 'cont', 558, 48, [['c1', '02:22  jeton-compte présenté par un appelant inconnu du service'], ['c2', '02:10  compte 4471 connecté, second facteur correct']]],
    node: ['node-02', 'système de l\'hôte', 'cont', 558, 212, [['h1', '02:16  nouveau processus sur l\'hôte ; parent : conteneur vignettes'], ['h2', '02:19  lecture du secret jeton-compte, dans le dossier d\'un autre conteneur'], ['h3', '02:00  rotation des journaux, terminée']]],
    reg: ['Registre d\'images', 'images publiées', 'supply', 196, 330, [['r1', 'vignettes:2.3 : importée sous dérogation, non signée ; faille haute du convertisseur, corrigée en avril'], ['r2', '22:00 à 06:00 : aucune image ajoutée cette nuit']]],
    hyp: ['Hyperviseur', 'sous node-02', 'virt', 558, 330, [['y1', '02:00 à 03:00 : aucune alerte ; correctif de mai installé le 6'], ['y2', 'Instantané de node-02 : 19 mai, 23:00']]],
    bdd: ['Base supporters', '1 204 dossiers sortis', 'db', 748, 128, [['b1', '02:24  lecture de 1 204 dossiers, avec jeton-compte'], ['b2', '02:30  sauvegarde terminée, 41 200 dossiers']]],
  },
  ln: [['net', 'gw', 'HTTPS'], ['gw', 'pan', ''], ['gw', 'img', ''], ['gw', 'cpt', ''], ['img', 'node', 'même noyau'], ['pan', 'node', 'même noyau'], ['cpt', 'node', 'même noyau'], ['cpt', 'bdd', 'SQL'], ['pan', 'bdd', 'SQL'], ['reg', 'img', 'image'], ['node', 'hyp', 'machine virtuelle']],
  start: ['net'], goal: ['bdd'],
  hops: [
    ['net', 'gw', ['g2'], '02:11. Un dessin piégé entre par la porte normale, celle des vignettes.', []],
    ['gw', 'img', ['i1'], '02:12. Le convertisseur ouvre le dessin, et lance une ligne de commande.', ['image', 'bac']],
    ['img', 'node', ['h1', 'i3'], '02:16. Le conteneur était privilégié : la cloison n\'existait pas. L\'intrus est sur l\'hôte.', ['priv']],
    ['node', 'cpt', ['h2', 'c1'], '02:19. Sur l\'hôte, il lit le secret du voisin.', ['sep']],
    ['cpt', 'bdd', ['b1', 'c1'], '02:24. Avec le jeton volé, la base répond comme d\'habitude.', ['lie']],
  ],
  ctl: {
    image: ['N\'admettre que des images signées et sans faille haute', 'reg', 0, 4, 'vignettes:2.3 n\'aurait pas démarré.'], bac: ['Convertir dans un bac à sable, sans réseau, formats limités', 'img', 0, 3, 'Le dessin piégé n\'ouvre plus rien.'],
    priv: ['Retirer le mode privilégié et le dossier de l\'hôte', 'img', 0, 1, 'Un conteneur percé reste un conteneur.'], sep: ['Services sensibles sur des hôtes à part', 'node', 900, 3, 'Les vignettes ne vivent plus à côté des comptes.'],
    lie: ['Jetons courts, liés au service qui les demande', 'cpt', 0, 4, 'Un jeton volé, présenté d\'ailleurs, est refusé.'], debit: ['Baisser la limite de connexions', 'gw', 0, 1, 'Les 300 refus de 02:13 étaient déjà des refus.'],
    stop: ['Arrêter le service des vignettes', 'img', 0, 0, 'Plus d\'intrus par là. Plus d\'images non plus.'], hyper: ['Poser en urgence le correctif de juin de l\'hyperviseur', 'hyp', 0, 2, 'Il n\'avait rien laissé passer cette nuit-là.'], ferme: ['Couper l\'accès de « compte » à la base', 'cpt', 0, 0, 'Plus aucun supporter ne se connecte.'],
  },
  need: [['vig', 'Une photo envoyée devient une vignette', ['stop'], 'Emma publie chaque jour.'], ['cx', 'Un supporter se connecte et voit ses commandes', ['ferme'], 'Neuf mille connexions par semaine.']],
};
X.STEP5 = [['gel', 'Isoler node-02 et copier son état (mémoire, disque, journaux)'], ['rev', 'Révoquer jeton-compte et en créer un autre'], ['reb', 'Reconstruire node-02 depuis une image saine'], ['eff', 'Effacer le conteneur « vignettes » et relancer le service pour Emma'], ['pub', 'Écrire dès maintenant aux 41 200 supporters, sans attendre le compte exact']];
// ------------------------------------------------------------------ mission 8 : la carte entière
S.m8 = {
  vb: [980, 560], zones: [['Dehors', 4, 12, 180, 536], ['Cloud', 192, 12, 392, 262], ['Siège', 598, 12, 372, 262], ['Stade', 192, 288, 778, 260]],
  nd: {
    net: ['Internet', 'tout le monde', 'client', 10, 150, [['n1', 'Le site et l\'application sont publics : c\'est voulu']]],
    appm: ['Appli mobile', '31 000 téléphones', 'client', 10, 52, [['m1', 'Clé d\'API « partenaire » : écrite en clair dans le paquet de l\'application'], ['m2', 'Données gardées sur le téléphone : le billet du jour, rien d\'autre']]],
    four: ['Luxarène', 'maintient l\'éclairage', 'supply', 10, 420, [['l1', 'Mises à jour publiées sur une page simple, sans signature'], ['l2', 'Contrat de maintenance : jusqu\'au 31 décembre 2029']]],
    pop: ['Relais edge', 'cache des pages', 'edge', 206, 52, [['e1', 'Page /mon-compte : gardée 10 minutes, la même copie pour tous les visiteurs'], ['e2', 'Images et affiches : gardées 24 heures']]],
    api: ['Passerelle d\'API', 'v2 en service', 'micro', 206, 176, [['a1', '/v2/supporters/{numéro} : vérifie la clé, pas le propriétaire du dossier'], ['a2', 'Inventaire des API : à jour, v1 retirée le 3 mai']]],
    fn: ['Fonction billets', 'serverless', 'serverless', 400, 52, [['f1', 'Rôle de la fonction : toutes les actions, sur tout le stockage'], ['f2', 'Plafond : 20 exécutions à la fois ; budget avec alerte']]],
    kub: ['Plateforme', 'conteneurs', 'cont', 400, 176, [['k1', 'Conteneurs : sans privilège, images signées, hôtes séparés'], ['k2', 'Console de l\'hyperviseur : réseau d\'administration seulement']]],
    bdd: ['Base supporters', '41 200 dossiers', 'db', 612, 52, [['b1', 'Rapport public des primes : effectif et moyenne, dès une personne'], ['b2', 'Copie de nuit chiffrée, essayée le 7 juin']]],
    cle: ['Service de clés', 'chiffre les dossiers', 'crypto', 796, 52, [['c1', 'Dossiers : AES en mode ECB ; clé créée en 2019, jamais remplacée'], ['c2', 'Accès à la clé : deux personnes, tracé']]],
    hpc: ['Grappe de calcul', 'analyse vidéo', 'hpc', 796, 176, [['h1', 'Espace /travail : lisible par tous les projets, jamais vidé'], ['h2', 'Entrée : un seul nœud, second facteur']]],
    iot: ['Capteurs', 'passerelle, 140 objets', 'iot', 206, 340, [['i1', 'Page de réglage ouverte sur Internet ; compte admin, mot de passe d\'usine'], ['i2', 'Support du fabricant : jusqu\'en 2031']]],
    ot: ['Supervision', 'poste d\'Anselme', 'ics', 480, 340, [['o1', 'Réseau « stade » : capteurs et supervision ensemble, sans filtre'], ['o2', 'Arrêt manuel des projecteurs : essayé le 1er juin']]],
    auto: ['Automate', 'projecteurs du stade', 'ics', 770, 340, [['u1', 'Accepte toute commande venue du réseau stade : le protocole n\'a pas de mot de passe'], ['u2', 'Installe le programme reçu, sans vérifier d\'où il vient']]],
  },
  ln: [['net', 'appm', 'téléchargement'], ['net', 'pop', 'HTTPS'], ['appm', 'api', 'clé'], ['pop', 'api', ''], ['api', 'kub', ''], ['api', 'fn', ''], ['kub', 'bdd', 'SQL'], ['fn', 'bdd', ''], ['bdd', 'cle', 'chiffrer'], ['bdd', 'hpc', 'extraits'], ['net', 'iot', '4G'], ['iot', 'ot', 'réseau stade'], ['ot', 'auto', 'commandes'], ['four', 'ot', 'mise à jour'], ['net', 'hpc', 'SSH'], ['api', 'bdd', 'lecture']],
  start: ['net', 'four'], goal: ['bdd', 'auto'],
  hops: [
    ['net', 'appm', ['m1'], 'L\'application se télécharge, s\'ouvre, et la clé s\'y lit.', []],
    ['appm', 'api', ['a1', 'm1'], 'La passerelle voit une clé valable. Elle ne demande rien d\'autre.', []],
    ['api', 'bdd', ['a1'], 'Il suffit de changer le numéro dans l\'adresse : 41 200 dossiers, un par un.', ['prop']],
    ['net', 'iot', ['i1'], 'La page de réglage répond sur Internet, et le mot de passe est dans la notice.', ['iotf']],
    ['iot', 'ot', ['o1'], 'Capteurs et supervision partagent le même réseau.', ['zone']],
    ['ot', 'auto', ['u1'], 'L\'automate obéit à qui sait lui parler.', ['liste']],
    ['four', 'ot', ['l1'], 'Une mise à jour remplacée en route arrive sur le poste de supervision.', ['sign']],
    ['ot', 'auto', ['u2'], 'L\'automate installe ce qu\'on lui donne.', ['sign', 'liste']],
    ['net', 'pop', ['e1'], 'Le relais sert à un inconnu la page de compte du visiteur précédent.', ['cache']],
  ],
  ctl: {
    prop: ['Vérifier le propriétaire à chaque demande', 'api', 0, 4, 'Changer le numéro ne donne plus rien.'], cle1: ['Retirer la clé partenaire de l\'application', 'appm', 0, 3, 'Une clé de moins à lire. Tout supporter connecté peut encore changer le numéro : le trajet reste ouvert.'],
    iotf: ['Fermer la page de réglage, changer les mots de passe', 'iot', 0, 1, 'La passerelle ne répond plus à Internet.'], zone: ['Séparer capteurs et supervision', 'ot', 1200, 4, 'Un capteur piégé reste un capteur.'],
    sign: ['Exiger des mises à jour signées, vérifiées sur un poste à part', 'four', 600, 3, 'Une mise à jour remplacée est refusée.'], liste: ['N\'accepter que le poste d\'Anselme, avec un accord pour chaque programme', 'auto', 800, 5, 'L\'automate n\'écoute plus le réseau entier.'],
    cache: ['Ne jamais garder une page personnelle en cache', 'pop', 0, 1, 'Chaque visiteur reçoit sa page.'], ecb: ['Chiffrer en mode authentifié, avec une clé neuve', 'cle', 0, 6, 'Les répétitions disparaissent, et une modification se voit.'],
    role: ['Un rôle limité au dossier des billets', 'fn', 0, 1, 'La fonction ne touche plus au reste.'], calc: ['Refaire la grappe : quatre zones, un espace par projet', 'hpc', 14000, 20, 'Chaque projet chez lui. Livraison en octobre.'],
    off: ['Débrancher l\'éclairage du réseau', 'auto', 0, 0, 'Plus d\'attaque. Plus de scénario lumineux pour la Nuit d\'Aurora.'], ferm: ['Fermer l\'API jusqu\'à lundi', 'api', 0, 0, 'Plus de fuite. Plus de billets non plus.'], sonde: ['Installer une sonde réseau de plus', 'ot', 3500, 4, 'Une alerte de plus à lire. Aucun passage fermé.'],
  },
  need: [['bil', 'Acheter et montrer un billet le 26 juin', ['ferm'], 'La billetterie passe par l\'API.'], ['lum', 'Jouer le scénario lumineux de la Nuit d\'Aurora', ['off'], 'Anselme pilote depuis la supervision.']],
};
X.CAP8 = { eur: 3000, day: 18 };
F.m8 = {
  e1: { w: 'isol', w2: ['copy', 'autz'], o: 'dev', fx: [['s', 'Interdire la mise en cache des pages propres à un visiteur', 'Chaque visiteur reçoit la sienne.', 1], ['c', 'Réduire la durée de garde à une minute sur toutes les pages', 'Une minute de foule suffit pour servir la page d\'un autre.', 0], ['m', 'Chiffrer la liaison entre le relais et la passerelle d\'API', 'La page d\'un autre arrive, bien chiffrée.', 0], ['j', 'Vider le relais à la main chaque matin, avant l\'ouverture', 'À 9 h 01, il garde déjà la page de quelqu\'un.', 0]] },
  e2: { fx: [['s', 'Interdire toute mise en cache, images comprises', 'Le site s\'écroule à l\'ouverture des ventes. Une affiche n\'est pas un secret.', 0], ['c', 'Garder les images un an au lieu d\'un jour', 'L\'affiche annulée est toujours en ligne.', 0], ['m', 'Demander une connexion pour voir les affiches', 'Personne ne voit l\'affiche. C\'était son seul rôle.', 0], ['j', 'Chiffrer chaque affiche avec une clé par visiteur', 'Le relais ne sert plus à rien. La ligne était saine.', 0]] },
  f1: { w: 'priv', o: 'dev', fx: [['s', 'Donner à la fonction un rôle limité au dossier des billets', 'Une dépendance piégée n\'atteint que des billets.', 1], ['c', 'Faire relire le code de la fonction par une seconde personne', 'Le code est bon. La bibliothèque qu\'il appelle, moins.', 0], ['m', 'Partager un même rôle entre toutes les fonctions, plus simple à contrôler', 'Une seule faille ouvre maintenant sept fonctions.', 0], ['j', 'Journaliser toutes les actions de la fonction sur le stockage', 'Le journal montre très bien l\'effacement.', 0]] },
  f2: { fx: [['s', 'Retirer le plafond pour la soirée du 26 juin', 'Souviens-toi du 6 juin.', 0], ['c', 'Descendre à une seule exécution à la fois', 'Quarante minutes d\'attente pour un billet.', 0], ['m', 'Remplacer l\'alerte par un bilan mensuel', 'La facture a prévenu à sa place.', 0], ['j', 'Doubler la fonction chez un autre fournisseur', 'Deux plafonds à tenir. Le premier suffisait.', 0]] },
  b1: { w: 'infer', o: 'rh', fx: [['s', 'Publier des moyennes arrondies, sur des groupes assez grands', 'Les moyennes utiles restent. Les personnes disparaissent.', 1], ['c', 'Retirer du rapport les noms et les prénoms des salariés concernés', 'Il n\'y en avait pas. Un groupe d\'une personne se passe de nom.', 0], ['m', 'Réserver la lecture du rapport aux quarante responsables', 'Quarante lecteurs autorisés savent toujours soustraire.', 0], ['j', 'Faire signer un engagement de discrétion aux lecteurs', 'Il est signé. Le montant est au tableau du vestiaire.', 0]] },
  b2: { fx: [['s', 'Garder la copie en clair, pour restaurer plus vite', 'Une minute gagnée, une base perdue.', 0], ['c', 'Reporter le prochain essai à l\'automne', 'La copie de juillet était incomplète.', 0], ['m', 'Déposer une seconde copie sur la grappe de calcul', 'Et voilà une troisième copie à protéger.', 0], ['j', 'Changer la clé de la copie toutes les nuits', 'Trente clés à garder. La ligne n\'avait pas de défaut.', 0]] },
  c1: { w: 'algo', o: 'inf', fx: [['s', 'Passer en AES-GCM, avec une clé neuve et datée', 'Deux dossiers identiques ne se ressemblent plus, et toute retouche se voit.', 1], ['c', 'Garder le mode ECB, avec une clé plus longue, de 256 bits', 'Les répétitions restent visibles, quelle que soit la taille de la clé.', 0], ['m', 'Chiffrer chaque dossier deux fois de suite, avec la même clé', 'Deux fois les mêmes répétitions.', 0], ['j', 'Ranger la clé de 2019 dans un module matériel (HSM)', 'La vieille clé est très bien gardée. Les répétitions aussi.', 0]] },
  c2: { fx: [['s', 'Ouvrir l\'accès à toute l\'équipe, pour les urgences', 'La clé est dans onze têtes et un tableur.', 0], ['c', 'Réserver l\'accès à une seule personne', 'En congés jusqu\'au 12. Deux était un bon chiffre.', 0], ['m', 'Alléger la trace, trop bavarde', 'Personne ne sait qui l\'a lue en mars.', 0], ['j', 'Exiger la présence de cinq personnes', 'On ne les a jamais réunies.', 0]] },
  h1: { w: 'copy', w2: ['isol', 'autz'], o: 'hip', fx: [['s', 'Un espace par projet, vidé à la fin de chaque travail', 'Le projet suivant trouve un dossier vide.', 1], ['c', 'Rappeler aux projets, chaque mois, de ranger leurs fichiers', 'Rappel envoyé. Rien n\'a bougé.', 0], ['m', 'Analyser tout l\'espace chaque nuit avec un antivirus', 'Quatre cents téraoctets : l\'analyse ne finit jamais, et les calculs ralentissent.', 0], ['j', 'Renommer les dossiers avec un code propre à chaque projet', 'Un code, lisible par tous les projets.', 0]] },
  h2: { fx: [['s', 'Ouvrir deux autres nœuds d\'entrée, pour le confort', 'Trois portes à garder au lieu d\'une.', 0], ['c', 'Dispenser les robots du second facteur', 'Un voleur s\'est présenté comme robot.', 0], ['m', 'Filtrer aussi chaque échange entre nœuds de calcul', 'Les calculs prennent deux fois plus de temps. L\'entrée était bien tenue.', 0], ['j', 'Fermer l\'entrée la nuit et le week-end', 'Les longs calculs partent le vendredi soir. Plus maintenant.', 0]] },
  a2: { fx: [['s', 'Remettre la v1 pour les téléphones anciens', 'Elle n\'avait pas de contrôle d\'accès. Elle n\'en a toujours pas.', 0], ['c', 'Refaire l\'inventaire une fois par an seulement', 'Une API oubliée répond encore en 2028.', 0], ['m', 'Publier l\'inventaire sur le site, par transparence', 'Merci pour la carte.', 0], ['j', 'Numéroter la prochaine version 7 pour brouiller les pistes', 'Thaïs s\'y perd. L\'intrus, non.', 0]] },
  k1: { fx: [['s', 'Regrouper les conteneurs sur un hôte unique, mieux suivi', 'Le jour où il tombe, tout tombe.', 0], ['c', 'Accepter les images non signées pendant les urgences', 'On sait déjà comment finit cette histoire.', 0], ['m', 'Remplacer les conteneurs par des machines virtuelles', 'Un mois de travail, pour une plateforme déjà bien tenue.', 0], ['j', 'Redémarrer tous les conteneurs chaque heure', 'Des paniers perdus toutes les heures. Rien n\'était à corriger.', 0]] },
};
// ------------------------------------------------------------------ mission 8 : déclaration à l'assureur et risque accepté
X.DECL = [
  ['q1', 'Les équipements du stade sont-ils séparés du reste du réseau ?', ['oui', 'part', 'non']],
  ['q2', 'Les données personnelles sont-elles chiffrées avec des méthodes à jour ?', ['oui', 'part', 'non']],
  ['q3', 'La plateforme de calcul sépare-t-elle les données de chaque projet ?', ['oui', 'part', 'non']],
];
X.DV = { oui: 'Oui', part: 'Pas encore, avec une date', non: 'Non' };

// ===================================================================== 5. le portail statistique (mission 2)
/* 22 personnes, un montant de prime chacune. Le portail ne donne que des effectifs et des moyennes. La console cherche vraiment
   ce qu'un curieux peut en déduire : exactement par combinaison linéaire des réponses permises, ou à peu près par soustraction de
   deux réponses arrondies. Une valeur est dite protégée quand l'incertitude dépasse 10 % (seuil choisi pour l'exercice). */
const Q = X.Q = {};
Q.AX = { s: ['Boutique', 'Billetterie', 'Commerce', 'Atelier'], t: ['Responsable', 'Employé'], a: ['Moins de 3 ans', '3 ans et plus'] };
Q.ROWS = [ // service, statut, ancienneté, prime
  [0, 0, 1, 5400], [0, 1, 1, 2300], [0, 1, 0, 1700], [0, 1, 1, 2450], [0, 1, 0, 1650], [0, 1, 0, 1800],
  [1, 0, 1, 5100], [1, 1, 1, 2250], [1, 1, 1, 2400], [1, 1, 0, 1750], [1, 1, 1, 2150], [1, 1, 0, 1600],
  [2, 0, 1, 4300], [2, 1, 1, 2700], [2, 1, 0, 2050], [2, 1, 1, 2550], [2, 1, 0, 1900],
  [3, 0, 1, 4100], [3, 1, 1, 2200], [3, 1, 1, 2350], [3, 1, 0, 1700], [3, 1, 0, 1850],
];
Q.TARGET = 0; // la responsable de la boutique
Q.set = f => Q.ROWS.map((r, i) => i).filter(i => (f.s === '' || Q.ROWS[i][0] === +f.s) && (f.t === '' || Q.ROWS[i][1] === +f.t) && (f.a === '' || Q.ROWS[i][2] === +f.a));
Q.name = f => { const p = ['s', 't', 'a'].filter(k => f[k] !== '').map(k => Q.AX[k][f[k]]); return p.length ? p.join(', ') : 'Tout le club'; };
Q.axes = f => ['s', 't', 'a'].filter(k => f[k] !== '').length;
Q.all = []; ['', 0, 1, 2, 3].forEach(s => ['', 0, 1].forEach(t => ['', 0, 1].forEach(a => Q.all.push({ s, t, a }))));
const same = (a, b) => ['s', 't', 'a'].every(k => String(a[k]) === String(b[k]));
Q.NEED = [
  ['n1', 'Claire : la moyenne de chaque service, pour le budget', [0, 1, 2, 3].map(s => ({ s, t: '', a: '' }))],
  ['n2', 'Amandine : la moyenne des responsables et celle des employés', [0, 1].map(t => ({ s: '', t, a: '' }))],
  ['n3', 'Amandine : la moyenne des employés, service par service, pour comparer', [0, 1, 2, 3].map(s => ({ s, t: 1, a: '' }))],
];
Q.PREP = Q.NEED.flatMap(n => n[2]);
Q.ROUND = [0, 10, 50, 100, 500];
Q.why = (R, f) => { const n = Q.set(f).length; if (R.mode === 'prep' && !Q.PREP.some(p => same(p, f))) return 'Ce croisement ne fait pas partie des rapports préparés.'; if (!n) return 'Aucune personne ne correspond.'; if (n < R.k) return `Refusé : ce groupe compte moins de ${R.k} personnes.`; if (Q.axes(f) > R.ax) return `Refusé : pas plus de ${R.ax} critère${R.ax > 1 ? 's' : ''} à la fois.`; return ''; };
Q.mean = f => { const s = Q.set(f); return s.reduce((a, i) => a + Q.ROWS[i][3], 0) / s.length; };
Q.ask = (R, f) => { const w = Q.why(R, f); if (w) return { ok: false, w }; const m = Q.mean(f), v = R.r ? Math.round(m / R.r) * R.r : Math.round(m * 100) / 100; return { ok: true, n: Q.set(f).length, m: v }; };
Q.who = i => `${Q.ROWS[i][1] ? 'une personne' : 'responsable'}, ${Q.AX.s[Q.ROWS[i][0]].toLowerCase()}`;
// soustraction de deux réponses : n'apprend quelque chose que si l'une contient l'autre, à une personne près
Q.sub = (R, f, g) => {
  const a = Q.ask(R, f), b = Q.ask(R, g); if (!a.ok || !b.ok) return { ok: false, w: 'Une de ces deux réponses est refusée par le portail.' };
  const A1 = Q.set(f), B1 = Q.set(g), big = A1.length >= B1.length ? [f, a, A1, g, b, B1] : [g, b, B1, f, a, A1], out = big[2].filter(i => !big[5].includes(i));
  if (!big[5].every(i => big[2].includes(i))) return { ok: false, w: 'Aucun des deux groupes ne contient l\'autre : la soustraction ne veut rien dire.' };
  const v = big[1].n * big[1].m - big[4].n * big[4].m; return { ok: true, big: big[0], small: big[3], n: out.length, who: out.length === 1 ? out[0] : -1, v, eb: (big[1].n + big[4].n) * R.r / 2, a: big[1], b: big[4] };
};
Q.leaks = R => {
  const P = Q.all.filter(f => Q.ask(R, f).ok), out = [];
  if (!R.r) { // réponses exactes : une personne est exposée si son vecteur est une combinaison des réponses permises
    const N = Q.ROWS.length, B = []; const red = v => { v = v.slice(); B.forEach(([p, b]) => { if (Math.abs(v[p]) > 1e-9) { const c = v[p]; for (let j = 0; j < N; j++) v[j] -= c * b[j]; } }); return v; };
    P.forEach(f => { const s = Q.set(f), v = red(Array.from({ length: N }, (_, i) => +s.includes(i))), p = v.findIndex(x => Math.abs(x) > 1e-9); if (p < 0) return; const d = v[p]; const b = v.map(x => x / d); B.forEach(e => { const c = e[1][p]; if (Math.abs(c) > 1e-9) e[1] = e[1].map((x, j) => x - c * b[j]); }); B.push([p, b]); });
    for (let i = 0; i < N; i++) { const v = red(Array.from({ length: N }, (_, j) => +(i === j))); if (v.every(x => Math.abs(x) < 1e-9)) out.push({ i, exact: true }); }
  } else P.forEach((f, x) => { const u = Q.set(f); if (u.length === 1 && !out.some(o => o.i === u[0])) out.push({ i: u[0], f, eb: R.r / 2 }); }), P.forEach((f, x) => P.slice(x + 1).forEach(g => { const s = Q.sub(R, f, g); if (s.ok && s.n === 1 && s.eb / Q.ROWS[s.who][3] < 0.1 && !out.some(o => o.i === s.who)) out.push({ i: s.who, f: s.big, g: s.small, eb: s.eb }); }));
  if (!R.r) out.forEach(o => { P.some((f, x) => P.slice(x + 1).some(g => { const s = Q.sub(R, f, g); if (s.ok && s.n === 1 && s.who === o.i) { o.f = s.big; o.g = s.small; return true; } return false; })); });
  return out;
};
Q.need = R => Q.NEED.map(([id, t, fs]) => { const bad = fs.map(f => { const a = Q.ask(R, f); if (!a.ok) return `${Q.name(f)} : ${a.w}`; const e = Math.abs(a.m - Q.mean(f)) / Q.mean(f); return e > 0.02 ? `${Q.name(f)} : l'arrondi fausse la moyenne de ${num(e * 100, 1)} %.` : ''; }).filter(Boolean); return { id, t, ok: !bad.length, w: bad[0] || '' }; });
Q.sig = R => [R.k, R.ax, R.r, R.mode].join('|');
// journal du portail, semaine du 12 avril : les réponses sont recalculées avec les règles d'alors (seuil de 3 personnes)
Q.OLD = { k: 3, ax: 3, r: 0, mode: 'libre' };
Q.LOG = [
  ['12/04 09:14', 'claire.dubois', { s: 0, t: '', a: '' }], ['12/04 09:15', 'claire.dubois', { s: 1, t: '', a: '' }], ['12/04 09:15', 'claire.dubois', { s: 2, t: '', a: '' }], ['12/04 09:16', 'claire.dubois', { s: 3, t: '', a: '' }],
  ['13/04 11:40', 'amandine.brun', { s: '', t: 0, a: '' }], ['13/04 11:41', 'amandine.brun', { s: '', t: 1, a: '' }],
  ['14/04 16:58', 'cabinet.remu', { s: '', t: '', a: '' }], ['14/04 17:02', 'cabinet.remu', { s: 0, t: 0, a: '' }], ['14/04 17:03', 'cabinet.remu', { s: 0, t: '', a: '' }], ['14/04 17:03', 'cabinet.remu', { s: 1, t: '', a: 0 }], ['14/04 17:06', 'cabinet.remu', { s: 0, t: 1, a: '' }],
  ['15/04 10:20', 'nadia', { s: 2, t: 1, a: '' }], ['15/04 10:22', 'nadia', { s: 3, t: '', a: 0 }], ['16/04 08:31', 'claire.dubois', { s: '', t: '', a: 1 }],
];
Q.PAIR = [8, 10];
X.CONC2 = {
  who: [['claire', 'claire.dubois'], ['amandine', 'amandine.brun'], ['cab', 'cabinet.remu'], ['nadia', 'nadia']],
  how: [['inj', 'Une injection dans le formulaire du portail'], ['agg', 'Un regroupement de fichiers publics'], ['infer', 'Une déduction à partir de réponses permises'], ['priv', 'Un accès direct à la table de la paie']],
  act: [['nadia', 'Suspendre le compte de Nadia pendant l\'enquête, puisqu\'elle voit la paie, et prévenir Nora', 'Nadia est rentrée chez elle. Son journal est vide, et les mêmes requêtes marchent toujours.'], ['regle', 'Suspendre les requêtes libres, mettre le journal de côté, prévenir Amandine et Nora', 'Plus personne ne peut déduire. Les preuves sont gardées, et Nora évalue la violation.'], ['cpt', 'Supprimer le compte cabinet.remu et son historique, puis prévenir le cabinet', 'L\'historique était la preuve. Et n\'importe quel autre compte sait soustraire.'], ['seuil', 'Monter tout de suite le seuil à cinq personnes, et reprendre le service', 'Six et cinq passent toujours. La même soustraction donne le même montant.']],
};

// ===================================================================== 6a. les zones du stade (mission 3)
const O = X.OT = {};
O.Z = { B: 'Bureaux du stade', D: 'Zone tampon', C: 'Conduite', S: 'Sécurité des personnes' };
O.CMP = { // nom, rôle
  pcb: ['PC du bureau', 'courriel, tableur, Internet'], hist: ['Historique des mesures', 'consommations, températures'], reb: ['Poste de rebond', 'passage obligé des intervenants'], maj: ['Dépôt des mises à jour', 'fichiers contrôlés avant usage'],
  ihm: ['Écran d\'Anselme', 'supervision (HMI)'], pl: ['Automate des projecteurs', 'allume, éteint, compte'], pv: ['Automate du chauffage', 'eau, air, arrosage'], des: ['Automate du désenfumage', 'ouvre les trappes en cas de feu'], det: ['Détecteurs et commande pompiers', 'fumée, bouton rouge'],
};
O.CD = { BD: ['Bureaux', 'Zone tampon'], DC: ['Zone tampon', 'Conduite'], BC: ['Bureaux', 'Conduite, en direct'], CS: ['Conduite', 'Sécurité des personnes'] };
O.MD = { non: ['Rien ne passe', 0], up: ['Les mesures sortent, rien n\'entre', 4], flux: ['Quelques échanges nommés', 3], tout: ['Tout passe', 0] };
O.PX = { non: 'Nulle part : pas d\'accès à distance', B: 'Dans les bureaux', D: 'Dans la zone tampon', C: 'Directement dans la conduite' };
O.CAP = 14;
O.SCAN = [['act', 'Balayer tout le réseau chaque lundi, conduite comprise', 'Lundi, 6 h : l\'automate du chauffage ne répond plus. Il n\'a pas supporté le balayage.', 0], ['pas', 'Écouter le trafic de la conduite, balayer seulement les bureaux', 'L\'inventaire se remplit sans qu\'un automate reçoive une seule question.', 1], ['non', 'Ne rien chercher : on connaît nos machines', 'En juin, on découvre un modem branché depuis 2021.', 0]];
O.PATCH = [['auto', 'Installer les correctifs dès leur sortie, partout', 'Vendredi, 19 h 40 : l\'automate redémarre. Le stade est plein, et noir.', 0], ['non', 'Ne jamais toucher à ce qui marche', 'La faille de mars est publique. L\'automate l\'attend toujours.', 0], ['arr', 'Essayer sur l\'automate de réserve, puis installer pendant un arrêt prévu', 'Le mardi, stade vide, retour arrière prêt. Personne n\'a rien remarqué.', 1]];
O.effort = P => keys(O.CD).reduce((a, k) => a + O.MD[P.cd[k]][1], 0) + (P.px !== 'non' && P.guard ? 2 : 0) + (P.scan === 'pas' ? 1 : 0) + (P.patch === 'arr' ? 1 : 0);
O.eval = P => { // renvoie les attaques et les besoins rejoués sur le plan
  const z = P.z, cd = P.cd, inn = (k, ...m) => m.includes(cd[k]);
  // zones qu'un programme malveillant gagne à partir d'une zone : « tout » dans les deux sens ; un échange nommé suffit s'il parle aux automates
  const spread = from => { const got = new Set([from]); const e = [['B', 'D', 'BD'], ['D', 'C', 'DC'], ['B', 'C', 'BC'], ['C', 'S', 'CS']]; let go = true; while (go) { go = false; e.forEach(([a, b, k]) => { const full = inn(k, 'tout'), risky = (k === 'BC' || k === 'CS') && inn(k, 'flux'); [[a, b], [b, a]].forEach(([x, y], back) => { if (got.has(x) && !got.has(y) && (full || (risky && !back))) { got.add(y); go = true; } }); }); } return got; };
  const holds = (set, ids) => ids.filter(i => z[i] && set.has(z[i])), nm = ids => ids.map(i => O.CMP[i][0].toLowerCase()).join(', ');
  const ready = keys(O.CMP).every(i => z[i]); if (!ready) return { ready, atk: [], need: [] };
  const a1 = holds(spread(z.pcb), ['pl', 'pv', 'des', 'ihm', 'reb', 'maj']), a3 = holds(spread(z.ihm), ['des', 'det']), a4 = holds(spread(z.pl), ['pcb']);
  const lx = P.px === 'non' ? null : spread(P.px), a2 = !lx ? [] : P.guard ? (P.px === 'D' ? [] : holds(lx, ['pcb', 'pl', 'pv', 'des', 'ihm'])) : holds(lx, ['pcb', 'pl', 'pv', 'des', 'ihm', 'reb', 'hist', 'maj']);
  const sc = O.SCAN.find(s => s[0] === P.scan), pa = O.PATCH.find(s => s[0] === P.patch);
  const atk = [
    ['Le PC du bureau ouvre une facture piégée', !a1.length, a1.length ? `L'intrus atteint : ${nm(a1)}.` : 'Un PC à refaire. Rien d\'autre.'],
    ['Le portable du prestataire est volé, avec ses accès', !a2.length, a2.length ? `Le voleur atteint : ${nm(a2)}.` : !lx ? 'Il n\'a accès à rien. Personne d\'autre non plus.' : 'Sans l\'accord d\'Anselme et sans second facteur, le poste de rebond reste fermé.'],
    ['Une clé USB infecte l\'écran d\'Anselme', !a3.length, a3.length ? `La panne gagne : ${nm(a3)}. Les trappes ne répondent plus.` : 'L\'écran est noir. Le désenfumage, lui, n\'a rien vu passer.'],
    ['Un rançongiciel remonte depuis la conduite', !a4.length, a4.length ? 'Les bureaux tombent avec la conduite.' : 'Il ne trouve aucun chemin vers les bureaux.'],
    ['Le contrôle de sécurité du lundi', !!(sc && sc[3]), sc ? sc[2] : 'Aucune méthode choisie.'], ['Un correctif sort le vendredi du match', !!(pa && pa[3]), pa ? pa[2] : 'Aucune règle choisie.'],
  ];
  const upTo = (from, to) => { if (from === to) return true; const up = ['up', 'flux', 'tout']; if (from === 'C' && to === 'D') return up.includes(cd.DC); if (from === 'D' && to === 'B') return up.includes(cd.BD); if (from === 'C' && to === 'B') return up.includes(cd.BC); return false; };
  const need = [
    ['Anselme pilote les projecteurs et le chauffage', z.ihm === z.pl && z.ihm === z.pv, 'L\'écran et ses automates doivent se trouver dans la même zone : le protocole n\'aime pas les détours.'],
    ['Les bureaux lisent les consommations', upTo(z.pl, z.hist) && upTo(z.hist, z.pcb), 'Les mesures ne remontent pas jusqu\'aux bureaux.'],
    ['Luxarène dépanne à distance, avec accord', P.px !== 'non' && P.guard && z.reb === P.px && (z.reb === z.pl || (z.reb === 'D' && inn('DC', 'flux', 'tout') && z.pl === 'C')), 'Le prestataire doit arriver sur le poste de rebond, avec un accord, puis atteindre la conduite.'],
    ['Le désenfumage marche, même si la conduite est en panne', z.des === z.det && z.des !== z.ihm && !inn('CS', 'tout'), 'Les détecteurs et leur automate doivent vivre ensemble, sans dépendre de la conduite.'],
    ['Anselme voit l\'état des trappes', z.des === z.ihm || (z.des === 'S' && z.ihm === 'C' && inn('CS', 'up', 'flux', 'tout')), 'Aucune mesure ne sort de la zone de sécurité des personnes.'],
    ['Les mises à jour contrôlées arrivent à la conduite', z.maj === 'D' && inn('BD', 'flux', 'tout') && inn('DC', 'flux', 'tout'), 'Le dépôt doit recevoir les fichiers des bureaux, puis les donner à la conduite.'],
  ];
  return { ready, atk, need };
};
O.sig = P => JSON.stringify([P.z, P.cd, P.px, P.guard, P.scan, P.patch]);
O.PH = { scan: ['m1'], patch: ['m3'], des: ['p2'] };

// ===================================================================== 6b. le partage du cloud (mission 4)
const C = X.CLD = {};
C.LAY = ['Bâtiment et énergie', 'Matériel et hyperviseur', 'Système d\'exploitation', 'Moteur d\'exécution', 'Code et dépendances', 'Réglages et comptes', 'Données'];
C.SRV = { // nom, modèle, première couche à la charge d'Aurora, phrases du contrat qui le disent
  trib: ['Tribune', 'SaaS : fichier des supporters', 5, ['t1', 't2']], sql: ['Base managée', 'PaaS : base des abonnements', 4, ['s1', 's2']], vm: ['vm-rapports', 'IaaS, avec option système', 3, ['v2', 'v3']], fn: ['billets-pdf', 'FaaS : fonction', 4, ['f1']],
};
C.F = { // service, constat, couche, phrases qui prouvent, premier geste
  k1: ['trib', 'Le compte d\'une vendeuse partie en mars exporte encore des supporters', 5, ['t1'], 'nous'], k2: ['trib', 'Le formulaire de recherche de Tribune affiche le dossier d\'un autre club', 4, ['t2'], 'eux'], k3: ['trib', 'Personne n\'a de copie du fichier des supporters hors de Tribune', 6, ['t4'], 'nous'],
  k4: ['sql', 'La base accepte les connexions du monde entier', 5, ['s3', 's1'], 'nous'], k5: ['sql', 'Le moteur de la base a deux mois de retard sur ses correctifs', 3, ['s2'], 'eux'],
  k6: ['vm', 'Le noyau Linux n\'a pas été corrigé depuis 90 jours', 2, ['v2'], 'eux'], k7: ['vm', 'L\'outil de rapports tourne sur une version de Java abandonnée', 3, ['v3'], 'nous'],
  k8: ['fn', 'La fonction embarque une bibliothèque avec une faille connue', 4, ['f1'], 'nous'],
};
C.ACT = [['nous', 'Corriger chez nous, avec un nom et une date'], ['eux', 'Exiger la correction et une preuve, et réduire l\'exposition en attendant'], ['att', 'Porter le point à la prochaine revue du contrat, avec les autres'], ['tic', 'Ouvrir un ticket chez le fournisseur, puis le laisser courir']];
C.mail = (L, id) => { // réponse reçue le lendemain, selon la frontière posée et le geste choisi
  const f = C.F[id], v = L.cl.f[id], own = f[2] >= C.SRV[f[0]][2]; if (!v || v.lay == null || !v.ph || !v.act) return ['wa', 'Dossier incomplet : rien n\'est parti.'];
  if (v.act === 'att') return ['ko', 'La revue du contrat est en novembre. Le défaut aussi, apparemment.'];
  if (own && v.act !== 'nous') return ['ko', 'Réponse du fournisseur : « Ce point est à votre charge, voir le contrat. » Trois jours de perdus.'];
  if (!own && v.act === 'nous') return ['ko', 'Quentin cherche où corriger. Il n\'a accès ni au code ni au moteur : ce n\'est pas chez nous.'];
  if (!own && v.act === 'tic') return ['wa', 'Ticket n° 48 213, « en cours ». Personne ne relance, et rien ne protège en attendant.'];
  if (v.lay !== f[2]) return ['wa', 'La demande part, mais décrit la mauvaise couche. On te demande de préciser.']; if (!f[3].includes(v.ph)) return ['wa', 'La phrase citée ne parle pas de ce défaut. Le service juridique renvoie le dossier.'];
  return ['ok', own ? 'Corrigé, vérifié, daté. Le contrat le mettait à notre charge, et on l\'a fait.' : 'Le fournisseur donne une date et enverra la preuve. En attendant, l\'accès est restreint.'];
};
C.bOk = (L, s) => L.cl.b[s] === C.SRV[s][2] && C.SRV[s][3].includes(L.cl.bp[s]);
C.fOk = (L, id) => C.mail(L, id)[0] === 'ok';
C.sig = L => JSON.stringify([L.cl.b, L.cl.bp, L.cl.f]);

// ===================================================================== 6c. le parc d'objets (mission 6)
const D = X.IOT = {};
D.CAP = { eur: 5000, day: 13 };
D.ACT = { corr: 'Corriger', isol: 'Isoler', remp: 'Remplacer', ret: 'Retirer', lais: 'Laisser' };
/* nom, famille, [lignes], { geste: [euros, jours, état, effet, [lignes qui le justifient]] ou [raison d'impossibilité] }, propriétaire, compensations admises, obligatoire */
D.DEV = {
  tour: ['Tourniquets (12)', 'emb', [['t1', 'Système de 2016, correctifs arrêtés en mars 2024'], ['t2', 'Port de maintenance ouvert sur le réseau du stade'], ['t3', 'Modèle suivant : 31 000 €, livré en septembre']], { corr: ['Le fabricant ne publie plus de correctif.'], isol: [1200, 3, 'ok', 'Seul le serveur de billets leur parle. Le port de maintenance ne répond plus.', ['t1', 't2']], remp: [31000, 60, 'ok', 'Neufs, à jour, et trois mois trop tard.', ['t1', 't3']], ret: [0, 1, 'ko', 'Huit mille personnes, et des contrôles au stylo.', []], lais: [0, 0, 'ko', 'Un visiteur trouve le port de maintenance avant toi.', []] }, 'antoine', ['cont'], 1],
  cam: ['Caméras du parvis (8)', 'iot', [['c1', 'Mot de passe d\'usine, le même sur les huit'], ['c2', 'Correctif publié le 12 mai ; support jusqu\'en 2030'], ['c3', 'Images exigées par la convention de sécurité du stade']], { corr: [0, 2, 'ok', 'Correctif posé, huit mots de passe différents dans le coffre.', ['c1', 'c2']], isol: [800, 2, 'wa', 'Moins visibles, toujours ouvertes avec le mot de passe de la notice.', ['c1']], remp: [6400, 4, 'ok', 'Des caméras neuves à la place de caméras récentes.', ['c1']], ret: [0, 1, 'ko', 'La convention n\'est plus respectée : pas d\'ouverture du stade.', []], lais: [0, 0, 'ko', 'Les images du parvis sont visibles depuis un site connu pour cela.', []] }, 'mehdi', ['cont'], 1],
  fri: ['Sondes des frigos (20)', 'iot', [['f1', 'Elles mesurent une température. Aucune commande, aucune donnée personnelle'], ['f2', 'Radio à part ; la passerelle envoie, et ne reçoit rien'], ['f3', 'Aucune mise à jour possible ; pile prévue jusqu\'en 2028']], { corr: ['La sonde n\'a aucun moyen de recevoir une mise à jour.'], isol: [500, 2, 'ok', 'Elles étaient déjà à part. C\'est fait deux fois.', ['f2']], remp: [2400, 2, 'ok', 'Vingt sondes neuves qui mesurent la même température.', ['f3']], ret: [0, 1, 'wa', 'Un relevé au thermomètre, trois fois par jour.', ['f1', 'f3']], lais: [0, 0, 'ok', 'Une sonde qui ment fait vérifier un frigo. C\'est tout.', ['f1', 'f2']] }, 'loic', ['cont', 'alert'], 0],
  gil: ['Gilets capteurs des joueurs', 'iot', [['g1', 'Mesures envoyées par radio sans appairage, lisibles à 40 mètres'], ['g2', 'Fréquence cardiaque et charge : des données de santé'], ['g3', 'Mise à jour disponible, avec appairage chiffré']], { corr: [600, 3, 'ok', 'Les mesures ne parlent plus qu\'à leur récepteur.', ['g1', 'g3', 'g2']], isol: ['Une radio ne s\'isole pas avec un pare-feu.'], remp: [9800, 5, 'ok', 'Une autre marque, le même travail d\'appairage.', ['g1', 'g2']], ret: [0, 0, 'wa', 'Pas de mesures pendant un mois. Les joueurs savent encore courir.', ['g1', 'g2']], lais: [0, 0, 'ko', 'Un parieur, un banc, un téléphone : le cœur du capitaine est en ligne.', []] }, 'solene', ['cont'], 1],
  itp: ['Interphone du quai', 'emb', [['i1', 'Ouvre le portail ; code maître 0000, imprimé dans la notice publique'], ['i2', 'Fabricant disparu en 2022'], ['i3', 'Deux livraisons par semaine, un gardien toujours présent']], { corr: ['Plus de fabricant, plus de correctif.'], isol: [900, 3, 'wa', 'Le réseau est propre. Le code 0000 ouvre toujours, au clavier.', ['i1', 'i2']], remp: [1900, 2, 'ok', 'Un modèle suivi, avec un code choisi par Mehdi.', ['i1', 'i2']], ret: [0, 1, 'ok', 'Le gardien ouvre à la main, deux fois par semaine.', ['i3', 'i1', 'i2']], lais: [0, 0, 'ko', 'Quelqu\'un lit la notice, un dimanche.', []] }, 'mehdi', ['cont'], 1],
  ecr: ['Écrans du stade (6)', 'emb', [['e1', 'Lecteur vidéo sous Android 7, jamais corrigé'], ['e2', 'Contenu envoyé depuis le poste d\'Emma, et de nulle part ailleurs'], ['e3', 'Affichent aussi les consignes d\'évacuation']], { corr: ['Le fabricant ne propose rien au-delà d\'Android 7.'], isol: [700, 2, 'ok', 'Le lecteur ne reçoit plus que les fichiers d\'Emma.', ['e1', 'e2']], remp: [5400, 3, 'ok', 'Des lecteurs neufs, et la moitié de l\'enveloppe des autres.', ['e1']], ret: [0, 1, 'ko', 'Plus de consigne d\'évacuation à l\'écran : la commission refuse l\'ouverture.', []], lais: [0, 0, 'ko', 'Un message très personnel s\'affiche devant huit mille personnes.', []] }, 'emma', ['cont'], 1],
  box: ['Boîtier d\'analyse vidéo', 'edge', [['b1', 'Dans une armoire du couloir public, disque non chiffré'], ['b2', 'Garde quatorze jours d\'images sur place'], ['b3', 'Chiffrement du disque possible depuis la version 5']], { corr: [1500, 3, 'ok', 'Disque chiffré, armoire fermée, deux jours d\'images au lieu de quatorze.', ['b1', 'b2', 'b3']], isol: [600, 2, 'wa', 'Le réseau est filtré. Le boîtier tient toujours dans un sac.', ['b1']], remp: [7200, 5, 'ok', 'Neuf, chiffré, et hors de prix.', ['b1']], ret: [0, 1, 'wa', 'Pas de comptage automatique du public. Mehdi remet deux agents.', ['b1', 'b2']], lais: [0, 0, 'ko', 'Le boîtier disparaît. Avec quatorze jours de visages.', []] }, 'mehdi', ['cont'], 1],
  arr: ['Station d\'arrosage', 'ics', [['a1', 'Modem 4G ; page de réglage ouverte sur Internet'], ['a2', 'Peut noyer la pelouse la veille d\'un match'], ['a3', 'Réglage possible sur place, dix minutes par jour']], { corr: ['Correctif promis par le fabricant, sans date.'], isol: [400, 1, 'ok', 'La page ne répond plus qu\'au poste d\'Anselme.', ['a1', 'a2']], remp: [3900, 6, 'ok', 'Une station neuve, à programmer de zéro.', ['a1']], ret: [0, 1, 'ok', 'Modem débranché, réglage à la main. Dix minutes par jour.', ['a3', 'a1', 'a2']], lais: [0, 0, 'ko', 'Vendredi, 23 h : quelqu\'un ouvre toutes les vannes.', []] }, 'loic', ['cont'], 1],
  tpe: ['Relais de paiement des buvettes', 'edge', [['p1', 'Garde les paiements quatre heures si la liaison tombe'], ['p2', 'Version à jour, clé dans un composant protégé'], ['p3', 'Contrat : le prestataire corrige sous sept jours']], { corr: ['Il est déjà à jour.'], isol: [500, 2, 'ok', 'Il l\'était déjà, par contrat.', ['p2']], remp: [6000, 3, 'ok', 'Le même, en plus neuf.', []], ret: [0, 1, 'ko', 'Buvettes sans carte bancaire. Un samedi.', []], lais: [0, 0, 'ok', 'Rien à faire, et on sait pourquoi.', ['p2', 'p3']] }, 'loic', ['cont', 'alert', 'rien'], 0],
};
D.OWN = { antoine: 'Antoine Renaud, billetterie', mehdi: 'Mehdi Bouzid, sûreté du stade', loic: 'Loïc Marchand, intendance', emma: 'Emma Fontaine, communication', solene: 'Solène Astier, médecin du club', karim: 'Karim Haddad, DSI' };
D.COMP = [['cont', 'Un contrôle fait à la main, sur place, avec un nom'], ['alert', 'Une alerte si l\'appareil parle à quelqu\'un d\'autre'], ['rien', 'Rien de plus : le risque est déjà couvert par un contrat'], ['ass', 'Une ligne de plus dans le contrat d\'assurance']];
D.REV = [['sept', '30 septembre 2027'], ['non', 'Quand on pourra'], ['ans', 'Dans trois ans']];
D.cost = L => keys(D.DEV).reduce((a, k) => { const v = L.io.d[k], x = v && v.act && D.DEV[k][3][v.act]; return x && x.length > 1 ? { eur: a.eur + x[0], day: a.day + x[1] } : a; }, { eur: 0, day: 0 });
D.out = (L, k) => { const v = L.io.d[k]; if (!v || !v.act) return ['wa', 'Aucune décision : il reste comme il est.', false]; const x = D.DEV[k][3][v.act]; return x.length > 1 ? [x[2], x[3], x[4].includes(v.l)] : ['ko', x[0], false]; };
D.signs = (L, k) => { const v = L.io.d[k]; return !!v && !!v.act && k !== 'tpe' && (['lais', 'ret'].includes(v.act) || D.out(L, k)[0] === 'wa'); }; // il reste quelque chose à accepter
D.signOk = (L, k) => { const v = L.io.d[k]; return v.who === D.DEV[k][4] && D.DEV[k][5].includes(v.comp) && v.rev === 'sept'; };
D.sig = L => JSON.stringify(L.io.d);

// ===================================================================== 6d. la nuit de crise (mission 7)
const N = X.CR = {};
N.START = 100; // 1 h 40, en minutes depuis minuit
N.LIM = { cost: 1500, dup: 40 };
N.LOG = [
  ['j1', '23:48  déploiement billets-pdf 3.4 (thais.oumarou) : sortie déplacée vers le dossier « billets »'], ['j2', '23:50  déclencheur : tout nouveau fichier du dossier « billets » lance billets-pdf'], ['j3', '23:52  billets-pdf écrit A-0001.pdf dans « billets » ; nouvelle exécution lancée par A-0001.pdf'],
  ['j4', '00:20  exécutions simultanées : 1 000, plafond du compte atteint'], ['j5', '00:31  paiement 70412 : réponse trop lente, message remis dans la file, second débit accepté'], ['j6', '01:15  sauvegarde du siège terminée'], ['j7', '01:22  connexion d\'antoine.renaud, second facteur correct'],
];
N.ACT = { // libellé, minutes, note
  fact: ['Ouvrir les compteurs et la facture du jour', 5, 'lire'], jour: ['Lire le journal des fonctions et des paiements', 5, 'lire'],
  cap: ['Plafonner billets-pdf à zéro exécution', 2, 'agir'], tout: ['Couper toutes les fonctions du compte', 2, 'agir'], supp: ['Supprimer la fonction billets-pdf', 1, 'agir'], purge: ['Vider la file des billets en attente', 2, 'agir'],
  exp: ['Copier le journal, la configuration et la version en place', 8, 'garder'], sep: ['Écrire les PDF dans un autre dossier que celui qui déclenche', 15, 'corriger'], idem: ['Donner un numéro unique à chaque paiement, et refuser les doublons', 20, 'corriger'], pau: ['Suspendre les nouveaux essais de paiement', 3, 'agir'],
  lev: ['Remettre le plafond à 20 exécutions', 2, 'agir'], rem: ['Dresser la liste des doubles débits', 15, 'corriger'], th: ['Appeler Thaïs', 3, 'prévenir'], ka: ['Appeler Karim', 3, 'prévenir'], an: ['Prévenir Antoine, billetterie', 3, 'prévenir'], cl: ['Écrire aux clients débités deux fois', 5, 'prévenir'], tous: ['Écrire à tout le personnel', 5, 'prévenir'], att: ['Attendre et observer', 15, 'lire'],
};
N.fresh = () => ({ t: N.START, cost: 880, dup: 22, q: 212, sent: 0, lost: 0, cap: 'max', all: false, fn: true, sep: false, idem: false, pau: false, rem: false, seen: {}, exp: '', h: [[100, 880]], log: [['01:40', 'Ton téléphone vibre : « Budget du mois dépassé à 480 %. »', 'wa']], done: [], end: false });
const hm = t => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; N.hm = hm;
N.NEWS = [[125, 'SMS de Gérard Blanc : « On me parle d\'une facture folle. Coupez tout ! »'], [170, 'Courriel d\'un client : « Débité deux fois pour la Nuit d\'Aurora. »'], [240, 'Antoine se lève tôt : « Les billets de cette nuit sont partis ? »']];
N.step = c => { // une minute passe
  c.t++; const run = c.fn && !c.all && c.cap !== 0; if (run && !c.sep) c.cost += 8; if (run && c.sep) { const k = Math.min(10, c.q); c.q -= k; c.sent += k; c.cost += 0.05; }
  if (!c.idem && !c.pau && !c.all && c.t % 6 === 0) c.dup++; if (c.all && c.t % 10 === 0) c.lost += 3;
  N.NEWS.forEach(n => { if (n[0] === c.t) c.log.push([hm(c.t), n[1], 'in']); });
};
N.do = (c, k) => {
  if (c.end) err('La nuit est close. Reprends-la depuis 01:40 pour essayer autrement.'); const a = N.ACT[k]; if (!a) err('Action inconnue.'); if (c.t + a[1] > 480) err('Il est presque 8 h : la nuit est finie. Clos-la, ou reprends-la.');
  const say = (m, s = '') => { c.log.push([hm(c.t), m, s]); };
  if (['sep', 'idem'].includes(k) && !c.seen.jour) err('Tu ne sais pas encore ce qu\'il faut corriger. Lis d\'abord le journal.'); if (k === 'rem' && !c.exp) err('La liste se fait à partir d\'une copie du journal. Il n\'y en a pas encore.'); if (k === 'cl' && !c.rem) err('À qui écrire ? La liste des doubles débits n\'existe pas.');
  if (['cap', 'lev', 'sep', 'exp'].includes(k) && !c.fn && k !== 'exp') err('La fonction n\'existe plus. Elle est supprimée.');
  const touched = c.sep || c.idem || c.lost > 0 || !c.fn; for (let i = 0; i < a[1]; i++) N.step(c); c.done.push([k, c.t]); c.h.push([c.t, Math.round(c.cost)]);
  if (k === 'fact') { c.seen.fact = 1; say(`billets-pdf : 8 € par minute, ${eur(c.cost)} depuis minuit moins dix. Les autres fonctions sont calmes.`); }
  if (k === 'jour') { c.seen.jour = 1; say('Le journal est ouvert. Deux histoires s\'y croisent : une fonction et des paiements.'); }
  if (k === 'cap') { c.cap = 0; say('Plafond à zéro. La courbe tombe. Les demandes de billets attendent dans la file, intactes.', 'ok'); }
  if (k === 'tout') { c.all = true; say('Tout est coupé. La facture aussi, et la vente en ligne avec elle.', 'ko'); }
  if (k === 'supp') { c.fn = false; say('Supprimée. La courbe tombe. La version fautive, ses réglages et son historique aussi.', 'ko'); }
  if (k === 'purge') { c.lost += c.q; c.q = 0; say(`${c.lost} billets payés ne seront jamais fabriqués.`, 'ko'); }
  if (k === 'exp') { c.exp = c.exp || (touched ? 'tard' : 'ok'); say(touched ? 'Copie faite, après la modification : elle montre un système déjà changé.' : 'Copie datée, rangée hors du compte. On pourra comprendre, et prouver.', touched ? 'wa' : 'ok'); }
  if (k === 'sep') { c.sep = true; say('Les PDF vont dans « billets-prets ». Ce dossier ne déclenche rien : la boucle est coupée.', 'ok'); }
  if (k === 'idem') { c.idem = true; say('Un même numéro ne se débite plus qu\'une fois, même si le message revient dix fois.', 'ok'); }
  if (k === 'pau') { c.pau = true; say('Les paiements lents attendent. Plus aucun nouveau doublon.', 'ok'); }
  if (k === 'lev') { c.cap = 20; say(c.sep ? 'Vingt exécutions au plus. Les billets en attente commencent à partir.' : 'La fonction repart. La boucle aussi.', c.sep ? 'ok' : 'ko'); }
  if (k === 'rem') { c.rem = true; say(`${c.dup} doubles débits, avec la date et le montant. Claire pourra rembourser.`, 'ok'); }
  if (k === 'th') say('Thaïs : « J\'ai changé le dossier de sortie hier soir. Oh. » Elle ouvre son ordinateur.');
  if (k === 'ka') say('Karim : « Tu plafonnes, tu gardes les preuves, tu me rappelles à 7 h. Je préviens Gérard. »');
  if (k === 'an') say('Antoine préparera une réponse pour le guichet.'); if (k === 'cl') say('Message court : l\'erreur, le remboursement, une date. Aucune excuse technique.', 'ok');
  if (k === 'tous') say('Quatre cents personnes réveillées par « incident majeur ». Onze appellent Léa.', 'ko'); if (k === 'att') say('Un quart d\'heure passe.');
};
N.at = (c, k) => { const x = c.done.find(d => d[0] === k); return x ? x[1] : Infinity; };
X.REP7 = {
  cause: [['atk', 'Une attaque extérieure a multiplié les appels'], ['boucle', 'La fonction écrit là où elle est déclenchée'], ['prix', 'Le fournisseur a changé ses tarifs'], ['foule', 'Trop de supporters ont acheté en même temps']],
  pay: [['fraude', 'Des cartes volées ont servi deux fois'], ['rejeu', 'Un message rejoué est débité à nouveau'], ['clic', 'Les clients ont cliqué deux fois'], ['banque', 'La banque a doublé les écritures']],
  mes: [['form', 'Former toute l\'équipe aux événements, et relire chaque déploiement à deux'], ['alerte', 'Abaisser l\'alerte de budget à 50 €, et la faire sonner sur deux téléphones'], ['trio', 'Plafonner chaque fonction, et chercher les boucles avant tout déploiement'], ['retour', 'Revenir à un serveur classique, dont le coût mensuel est connu d\'avance']],
};

// ===================================================================== 7. documents
/* { n: missions, from, t, b: corps HTML, ph: [[id, phrase citable]] } */
X.WHO = { karim: 'Karim Haddad, DSI', gwenola: 'Gwenola Kervran, experte de l\'assureur', thais: 'Thaïs Oumarou, développement', anselme: 'Anselme Quéméré, automatismes du stade', quentin: 'Quentin Lemaire, systèmes et réseaux', amandine: 'Amandine Brun, ressources humaines', nora: 'Nora Belkacem, déléguée à la protection des données', hippo: 'Hippolyte Daguin, calcul et vidéo', claire: 'Claire Dubois, finances', mehdi: 'Mehdi Bouzid, sûreté du stade', contrat: 'Service juridique, extraits de contrats', gerard: 'Gérard Blanc, président' };
X.DOCS = {
  d1: { n: [1], from: 'karim', t: 'On commence par la boutique', b: '<p>L\'assureur veut une revue de toute notre architecture avant le 30 juin. On apprend sur la boutique : un client, un serveur, une base. Le reste suivra.</p><p>Je ne veux pas une liste de peurs. Pour chaque défaut : la ligne qui le prouve, ce qui casse, qui en répond, et une correction qui supprime la cause.</p><p>Et montre-moi un trajet. Un seul, d\'un inconnu jusqu\'à nos clients. Gérard comprend les trajets.</p>' },
  d2: { n: [1], from: 'quentin', t: 'Qui s\'occupe de quoi, à la boutique', b: '<p>Pour éviter les tickets perdus :</p>', ph: [['q1', 'Thaïs et son équipe répondent du code : pages, calculs, requêtes, contrôles d\'accès de l\'application.'], ['q2', 'Je réponds des serveurs : ports ouverts, comptes du système, partages, sauvegardes.'], ['q3', 'Ondalis répond du logiciel de caisse installé sur les postes, et de ses fichiers de configuration.'], ['q4', 'Sonia fixe les prix et les règles de vente. Elle ne touche pas à la technique.']] },
  d3: { n: [2], from: 'amandine', t: 'Un montant sur le tableau du vestiaire', b: '<p>Ce matin, quelqu\'un a affiché le montant exact de la prime de Sonia Pereira, responsable de la boutique. Le papier ne dit rien d\'autre.</p><p>On m\'a déjà soufflé un nom : Nadia, « puisqu\'elle fait la paie ». Je ne veux accuser personne sans preuve.</p><p>Le seul endroit où ces primes existent en dehors de la paie, c\'est le portail « Repères ». Il ne montre que des moyennes, et refuse les groupes de moins de trois personnes. Donc ce n\'est pas lui. N\'est-ce pas ?</p>', ph: [['a1', 'Le portail « Repères » refuse les groupes de moins de trois personnes.'], ['a2', 'La table de la paie n\'a été ouverte par personne entre le 9 et le 19 avril, d\'après son journal.']] },
  d4: { n: [2], from: 'claire', t: 'Ne cassez pas mes moyennes', b: '<p>Avant de changer les règles du portail, retiens ceci :</p>', ph: [['c1', 'Je construis le budget avec la moyenne de chaque service. Une erreur de 2 % ne me gêne pas. Au-delà, si.'], ['c2', 'Le cabinet qui nous conseille sur les rémunérations a un compte, cabinet.remu, jusqu\'à fin avril. Il doit voir les moyennes du club, pas les personnes.'], ['c3', 'Amandine compare les employés d\'un service à l\'autre. Elle en a besoin chaque mois.'], ['c4', 'Nadia prépare la paie : elle a le droit d\'ouvrir cette table quand elle en a besoin.']] },
  d5: { n: [3], from: 'anselme', t: 'Le stade n\'est pas un bureau', b: '<p>Tout est sur le même réseau depuis 2014 : mon écran, les automates, le PC du bureau, et le désenfumage. J\'ai demandé dix fois.</p>', ph: [['m1', 'En février, un simple balayage du réseau a figé l\'automate du chauffage pendant deux heures.'], ['m2', 'Les automates ne demandent pas de mot de passe : ils obéissent à qui sait leur parler.'], ['m3', 'Un automate de réserve dort dans l\'atelier, et le stade est vide tous les mardis.'], ['m4', 'J\'ai besoin de voir l\'état des trappes de désenfumage, jamais de les commander.']] },
  d6: { n: [3], from: 'mehdi', t: 'Commission de sécurité, extrait', b: '<p>Rappel des exigences pour l\'ouverture au public :</p>', ph: [['p1', 'La régie doit pouvoir éteindre les projecteurs à la main, sur place.'], ['p2', 'Le désenfumage fonctionne même si tout le reste est en panne ou coupé.'], ['p3', 'Une porte ouverte par les secours ne dépend d\'aucun ordinateur.']] },
  d7: { n: [3], from: 'karim', t: 'Quatorze jours, pas un de plus', b: '<p>Le stade ferme du 3 au 20 mai. Quentin et Anselme ont <b>14 jours de travail</b> à eux deux.</p><p>Luxarène, qui entretient l\'éclairage, garde un accès à distance : c\'est au contrat. Mais c\'est Anselme qui dit oui, à chaque fois.</p><p>Les bureaux ont besoin des consommations pour la facture d\'énergie. De rien d\'autre.</p>' },
  d8: { n: [4], from: 'contrat', t: 'Tribune, fichier des supporters', b: '<p>Service en ligne, contrat du 4 janvier 2026, extraits.</p>', ph: [['t1', 'Le client crée, modifie et supprime les comptes de ses utilisateurs, et règle leurs droits.'], ['t2', 'L\'éditeur corrige le logiciel et cloisonne les données de chaque client.'], ['t3', 'L\'éditeur fournit un journal des exports ; le client le consulte.'], ['t4', 'L\'éditeur assure la continuité du service. La conservation d\'une copie des données incombe au client.']] },
  d9: { n: [4], from: 'contrat', t: 'Hébergeur cloud, trois services', b: '<p>Conditions particulières, extraits.</p>', ph: [['s1', 'Base managée : le client définit le schéma, les requêtes, les comptes et les accès réseau.'], ['s2', 'Base managée : l\'hébergeur installe les correctifs du système et du moteur sous 30 jours.'], ['s3', 'Base managée : l\'accès public est ouvert ou fermé par le client, dans sa console.'], ['v1', 'Machine virtuelle : l\'hébergeur fournit le matériel et l\'hyperviseur.'], ['v2', 'Option « système tenu à jour », souscrite pour vm-rapports : l\'hébergeur corrige le système d\'exploitation.'], ['v3', 'L\'option ne couvre ni les moteurs d\'exécution ni les logiciels installés par le client.'], ['f1', 'Fonctions : le client fournit le code et ses bibliothèques ; l\'hébergeur fournit le moteur d\'exécution.'], ['f2', 'Fonctions : les droits accordés à une fonction sont choisis par le client.']] },
  d10: { n: [4], from: 'karim', t: 'Huit défauts, et personne', b: '<p>L\'audit automatique a sorti huit défauts sur nos quatre services loués. Depuis deux semaines, chacun répond : « C\'est l\'autre. »</p><p>Pose la frontière de chaque service, avec la phrase du contrat. Ensuite, range chaque défaut à sa couche. Le responsable apparaîtra tout seul.</p><p>Attention à <code>vm-rapports</code> : je crois qu\'on paie une option.</p>' },
  d11: { n: [5], from: 'karim', t: 'Jeudi, 7 h 30', b: '<p>Cette nuit, 1 204 dossiers de supporters sont sortis de la base. Le compte utilisé est le bon : <code>jeton-compte</code>. Thaïs jure que personne de l\'équipe n\'était connecté.</p><p>Quentin accuse l\'API, parce qu\'il a vu une commande lue par le mauvais client. Thaïs accuse l\'hyperviseur, parce que c\'est Quentin qui s\'en occupe.</p><p>Un détail : « vignettes » vient de l\'ancien prestataire photo. En janvier, on lui a accordé une dérogation à nos règles de conteneurs, « pour deux semaines ».</p><p>Retrace le chemin. Une ligne de journal pour chaque passage. Et dis-moi si l\'histoire de la commande est liée.</p>' },
  d12: { n: [5], from: 'nora', t: 'Ce que je dois savoir aujourd\'hui', b: '<p>Des données personnelles sont sorties : l\'horloge des 72 heures tourne depuis que nous en avons connaissance.</p><p>Ne reconstruisez rien avant d\'avoir gardé une copie de l\'état de la machine. Et ne laissez pas un jeton volé en service pendant que vous copiez.</p>', ph: [['o1', 'Garder une copie de l\'état de la machine avant de la reconstruire.'], ['o2', 'Dix jours de travail sont disponibles avant le 4 juin.']] },
  d13: { n: [6], from: 'claire', t: 'Cinq mille euros', b: '<p>Neuf sortes d\'appareils, une enveloppe : <b>5 000 €</b>. Et Quentin et Anselme n\'ont que <b>13 jours</b> à deux avant la Nuit d\'Aurora du 26 juin.</p><p>Tout ne tiendra pas. Si quelque chose attend, je veux un nom, une mesure et une date.</p>' },
  d14: { n: [6], from: 'mehdi', t: 'Ce que le stade ne peut pas perdre', b: '<p>Les tourniquets, les images du parvis et les consignes d\'évacuation : sans eux, pas d\'ouverture.</p><p>Le reste se discute. J\'ai déjà vécu un match sans comptage automatique, et un quai ouvert par un gardien avec une clé.</p>' },
  d15: { n: [6], from: 'karim', t: 'Celui qui signe', b: '<p>Un risque qu\'on garde est signé par celui qui utilise l\'appareil et qui en répond, pas par moi. L\'arrosage et les buvettes : Loïc. La sûreté : Mehdi. Les gilets : Solène, ce sont des données de santé. Prochaine revue le 30 septembre.</p>' },
  d16: { n: [7], from: 'claire', t: 'Alerte automatique de budget', b: '<p>Dimanche 6 juin 2027, 01:40. Dépense du jour : <b>880 €</b>. Moyenne habituelle : 6 €.</p><p>Rappel : cette alerte, posée l\'an dernier, n\'arrête rien. Elle prévient.</p>' },
  d17: { n: [7], from: 'karim', t: 'Règles d\'astreinte', b: '<p>Écrites après l\'automne dernier, relues par Gérard.</p>', ph: [['r1', 'On limite les dégâts d\'abord. On n\'efface rien qu\'on ne puisse refaire.'], ['r2', 'On copie les preuves avant de modifier quoi que ce soit.'], ['r3', 'Karim et la personne qui connaît le système sont appelés dans la première heure. Personne n\'écrit à tout le monde.'], ['r4', 'La billetterie est prévenue avant 7 h si des billets sont en jeu.']] },
  d18: { n: [8], from: 'gwenola', t: 'Dernière étape avant la signature', b: '<p>Votre certificat ISO 27001 dit que vous savez gérer le risque. Il ne dit pas si votre architecture tient. Votre contrat se renouvelle le 30 juin. J\'ai besoin d\'une architecture relue, d\'un plan réaliste, et de trois réponses honnêtes.</p>', ph: [['z1', 'Une réponse inexacte peut réduire ou annuler la garantie. Un « pas encore », daté, ne pose aucun problème.'], ['z2', 'Je demande qu\'aucun trajet connu n\'atteigne les dossiers ni l\'éclairage le soir du 26 juin.']] },
  d19: { n: [8], from: 'karim', t: 'Dix-huit jours, trois mille euros', b: '<p>C\'est tout ce qui reste avant la Nuit d\'Aurora : <b>18 jours</b> à plusieurs et <b>3 000 €</b>.</p><p>La grappe d\'Hippolyte ne sera pas refaite d\'ici là. Il le sait, et c\'est lui qui signera. En attendant, il peut vider <code>/travail</code> après chaque calcul.</p><p>Pour les constats : Thaïs répond du code, du relais, des fonctions et de leurs droits. Quentin répond des clés et des serveurs. Amandine décide de ce qu\'on publie sur les primes.</p>', ph: [['y1', 'La grappe de calcul sera refaite en octobre 2027.'], ['y2', 'Le changement de chiffrement des dossiers demande six jours.']] },
};
X.docsOf = n => keys(X.DOCS).filter(k => X.DOCS[k].n.includes(n)).map(k => ({ id: k, ...X.DOCS[k] }));
X.phrases = n => X.docsOf(n).flatMap(d => (d.ph || []).map(p => ({ id: p[0], t: p[1], d: d.t })));
X.phrase = (n, id) => X.phrases(n).find(p => p.id === id);

// ===================================================================== 8. constats
X.faults = m => keys(F[m]).filter(k => F[m][k].w);
X.good = (m, id) => F[m][id].fx.filter(f => f[3]).map(f => f[0]);
// une ligne peut porter deux noms de faiblesse honnêtes : w2 liste les autres noms admis
X.okW = (f, v) => f.w === v || (f.w2 || []).includes(v);
X.fixed = L => id => { const m = 'm' + L.n, c = L.con[id], f = F[m] && F[m][id]; return !!c && !!f && !!f.w && X.okW(f, c.w) && c.o === f.o && X.good(m, id).includes(c.f); };
X.badCon = L => keys(L.con).filter(id => { const f = (F['m' + L.n] || {})[id]; return !f || !f.w; });
X.incident = (L, id) => { // rejoue un incident avec les corrections choisies
  const e = X.EVENTS.find(x => x[0] === id), out = e[2].map(k => { const f = F.m1[k], c = L.con[k]; const x = c && c.f && f.fx.find(q => q[0] === c.f); return x ? [x[3], x[2]] : [0, `Rien n'a changé sur « ${A.line(S.m1, k).t.split(' :')[0]} » : l'incident passe par là.`]; });
  const bad = out.find(o => !o[0]); return bad ? ['ko', bad[1]] : ['ok', e[3]];
};
X.conSig = L => JSON.stringify(L.con);

// ===================================================================== 9. opérations
const sch = (L, w) => w === 'toy' ? S.toy : S['m' + L.n] || err('Pas de schéma dans cette mission.');
const stOf = (L, w) => w === 'toy' ? L.toy : L.ar || err('Pas de schéma dans cette mission.');
const need = (c, m) => { if (!c) err(m); };
const OP = {
  read: (L, { id }) => { need(X.DOCS[id] && X.DOCS[id].n.includes(L.n), 'Document introuvable.'); L.rd[id] = 1; },
  // schéma : départ, passage, retour, essai, contrôles
  'p.from': (L, { w, id }) => { const s = sch(L, w), st = stOf(L, w); need(s.start.includes(id), 'L\'intrus ne part pas de là.'); st.from = id; st.steps = []; },
  'p.go': (L, { w, to, l }) => {
    const s = sch(L, w), st = stOf(L, w), cur = st.steps.length ? st.steps[st.steps.length - 1].to : st.from; need(s.nd[to], 'Composant inconnu.'); need(to !== cur, 'L\'intrus y est déjà.');
    need(A.linked(s, cur, to), `Aucune liaison entre « ${s.nd[cur][0]} » et « ${s.nd[to][0]} ».`); const x = A.line(s, l); need(x && (x.n === cur || x.n === to), 'Cite une ligne relevée sur l\'un des deux composants.'); need(st.steps.length < 8, 'Trajet trop long : efface-le et repars.'); st.steps.push({ to, l });
  },
  'p.back': (L, { w }) => { const st = stOf(L, w); need(st.steps.length, 'Le trajet est vide.'); st.steps.pop(); },
  'p.clear': (L, { w }) => { stOf(L, w).steps = []; },
  'p.run': (L, { w }) => { const st = stOf(L, w); need(st.steps.length, 'Dessine d\'abord un passage.'); st.ran = A.sig(st); const r = A.walk(sch(L, w), st, []); if (r.done && w !== 'toy') { const g = r.end; L.tr[st.from + '>' + g] = st.steps.map(x => ({ ...x })); } return A.walk(sch(L, w), st); },
  'c.on': (L, { w, k }) => { const s = sch(L, w), st = stOf(L, w); need(s.ctl[k], 'Contrôle inconnu.'); const i = st.on.indexOf(k); if (i >= 0) st.on.splice(i, 1); else st.on.push(k); },
  'c.run': (L, { w }) => { const st = stOf(L, w); st.play = st.on.slice().sort().join(); return A.left(sch(L, w), st.on); },
  // constats
  'con.add': (L, { id }) => { need((F['m' + L.n] || {})[id], 'Cette ligne ne se prête pas à un constat.'); if (L.con[id]) delete L.con[id]; else L.con[id] = { w: '', o: '', f: '' }; },
  con: (L, { id, k, v }) => { const c = L.con[id]; need(c, 'Ouvre d\'abord le constat.'); if (k === 'w') need(X.WK[v], 'Faiblesse inconnue.'); else if (k === 'o') need(X.OWN['m' + L.n][v], 'Responsable inconnu.'); else need(k === 'f' && F['m' + L.n][id].fx.some(f => f[0] === v), 'Correction inconnue.'); c[k] = v; },
  rep: (L, { id }) => { need(L.n === 1 && X.EVENTS.some(e => e[0] === id), 'Incident inconnu.'); const r = X.incident(L, id); L.rep[id] = [r[0], X.conSig(L)]; return r; },
  // portail statistique
  ask: (L, { s, t, a }) => { need(L.st, 'Pas de portail ici.'); const v = x => x === '' || x == null ? '' : +x, f = { s: v(s), t: v(t), a: v(a) }; need(Q.all.some(q => same(q, f)), 'Critères inconnus.'); L.st.q = L.st.q.filter(q => !same(q, f)); L.st.q.unshift(f); L.st.q = L.st.q.slice(0, 8); L.st.pick = []; L.st.sub = null; return Q.ask(L.st.R, f); },
  'st.pick': (L, { i }) => { need(L.st && L.st.q[i], 'Réponse introuvable.'); const p = L.st.pick, x = p.indexOf(+i); if (x >= 0) p.splice(x, 1); else { p.push(+i); if (p.length > 2) p.shift(); } L.st.sub = null; },
  sub: L => { need(L.st && L.st.pick.length === 2, 'Coche deux réponses.'); const [a, b] = L.st.pick.map(i => L.st.q[i]), r = Q.sub(L.st.R, a, b); L.st.sub = r; if (r.ok && r.who === Q.TARGET && !L.st.R.r) L.st.proof = [r.big, r.small]; return r; },
  'st.line': (L, { i }) => { need(L.st && Q.LOG[i], 'Ligne inconnue.'); const x = L.st.li.indexOf(+i); if (x >= 0) L.st.li.splice(x, 1); else L.st.li.push(+i); },
  'st.con': (L, { k, v }) => { need(L.st, 'Pas de portail ici.'); if (k === 'amt') L.st.c.amt = Math.round(+String(v).replace(/[^\d.,-]/g, '').replace(',', '.')) || 0; else { const o = k === 'ph' ? X.phrases(2).map(p => [p.id]) : X.CONC2[k]; need(o && o.some(x => x[0] === v), 'Choix inconnu.'); L.st.c[k] = v; } },
  'st.rule': (L, { k, v }) => { need(L.st, 'Pas de portail ici.'); const R = L.st.R; if (k === 'k') { need(+v >= 1 && +v <= 8, 'Seuil entre 1 et 8.'); R.k = +v; } else if (k === 'ax') { need(+v >= 1 && +v <= 3, 'Entre 1 et 3 critères.'); R.ax = +v; } else if (k === 'r') { need(Q.ROUND.includes(+v), 'Arrondi inconnu.'); R.r = +v; } else { need(k === 'mode' && ['libre', 'prep'].includes(v), 'Mode inconnu.'); R.mode = v; } L.st.pick = []; L.st.sub = null; },
  'st.hunt': L => { need(L.st, 'Pas de portail ici.'); L.st.hunt = Q.sig(L.st.R); return Q.leaks(L.st.R).length; },
  // zones du stade
  'ot.z': (L, { id, z }) => { need(L.ot && O.CMP[id] && O.Z[z], 'Zone ou équipement inconnu.'); L.ot.z[id] = z; }, 'ot.cd': (L, { k, v }) => { need(L.ot && O.CD[k] && O.MD[v], 'Passage inconnu.'); L.ot.cd[k] = v; },
  'ot.px': (L, { v }) => { need(L.ot && O.PX[v], 'Arrivée inconnue.'); L.ot.px = v; }, 'ot.guard': L => { need(L.ot, 'Pas de zones ici.'); L.ot.guard = !L.ot.guard; },
  'ot.set': (L, { k, v }) => { need(L.ot && (k === 'scan' ? O.SCAN : k === 'patch' ? O.PATCH : []).some(x => x[0] === v), 'Choix inconnu.'); L.ot[k] = v; }, 'ot.ph': (L, { k, v }) => { need(L.ot && O.PH[k] && X.phrase(3, v), 'Phrase inconnue.'); L.ot.ph[k] = v; },
  'ot.run': L => { need(L.ot, 'Pas de zones ici.'); need(keys(O.CMP).every(i => L.ot.z[i]), 'Range d\'abord les neuf équipements dans une zone.'); L.ot.ran = O.sig(L.ot); },
  // partage du cloud
  'cl.b': (L, { s, v }) => { need(L.cl && C.SRV[s] && +v >= 0 && +v <= 7, 'Frontière inconnue.'); L.cl.b[s] = +v; }, 'cl.bp': (L, { s, v }) => { need(L.cl && C.SRV[s] && X.phrase(4, v), 'Phrase inconnue.'); L.cl.bp[s] = v; },
  'cl.f': (L, { id, k, v }) => { need(L.cl && C.F[id], 'Défaut inconnu.'); const f = L.cl.f[id] = L.cl.f[id] || {}; if (k === 'lay') { need(C.LAY[+v], 'Couche inconnue.'); f.lay = +v; } else if (k === 'ph') { need(X.phrase(4, v), 'Phrase inconnue.'); f.ph = v; } else { need(k === 'act' && C.ACT.some(a => a[0] === v), 'Geste inconnu.'); f.act = v; } },
  'cl.run': L => { need(L.cl, 'Pas de contrat ici.'); L.cl.ran = C.sig(L); },
  // enquête de la mission 5
  'iq.apart': (L, { v }) => { need(L.iq && A.line(S.m5, v), 'Ligne inconnue.'); L.iq.apart = v; }, 'iq.apw': (L, { v }) => { need(L.iq && X.WK[v], 'Faiblesse inconnue.'); L.iq.apw = v; },
  'iq.root': (L, { v }) => { need(L.iq && A.line(S.m5, v), 'Ligne inconnue.'); L.iq.root = v; }, 'iq.rw': (L, { v }) => { need(L.iq && X.WK[v], 'Faiblesse inconnue.'); L.iq.rw = v; },
  'iq.do': (L, { v }) => { need(L.iq && X.STEP5.some(s => s[0] === v), 'Geste inconnu.'); const i = L.iq.ord.indexOf(v); if (i >= 0) L.iq.ord.splice(i, 1); else L.iq.ord.push(v); },
  // parc d'objets
  'io.act': (L, { id, v }) => { need(L.io && D.DEV[id] && D.ACT[v], 'Décision inconnue.'); const x = D.DEV[id][3][v]; if (x.length === 1) err(x[0]); const d = L.io.d[id] = L.io.d[id] || {}; d.act = v; },
  'io.set': (L, { id, k, v }) => { need(L.io && D.DEV[id], 'Appareil inconnu.'); const d = L.io.d[id] = L.io.d[id] || {}; const ok = { l: D.DEV[id][2].map(x => x[0]), who: keys(D.OWN), comp: D.COMP.map(x => x[0]), rev: D.REV.map(x => x[0]) }[k]; need(ok && ok.includes(v), 'Choix inconnu.'); d[k] = v; },
  'io.run': L => { need(L.io, 'Pas de parc ici.'); L.io.ran = D.sig(L); },
  // nuit de crise
  'cr.do': (L, { k }) => { need(L.cr, 'Pas de crise ici.'); N.do(L.cr, k); }, 'cr.end': L => { need(L.cr, 'Pas de crise ici.'); need(L.cr.done.length, 'Tu n\'as encore rien fait.'); L.cr.end = true; }, 'cr.new': L => { need(L.cr, 'Pas de crise ici.'); L.cr = N.fresh(); },
  'cr.rep': (L, { k, v }) => { need(L.rp, 'Pas de compte rendu ici.'); need((X.REP7[k] ? X.REP7[k] : ['cl', 'pl'].includes(k) ? N.LOG : []).some(x => x[0] === v), 'Choix inconnu.'); L.rp[k] = v; },
  // déclaration et risque accepté (mission 8)
  decl: (L, { id, k, v }) => { need(L.dc && X.DECL.some(q => q[0] === id), 'Question inconnue.'); need(k === 'v' ? X.DV[v] : k === 'l' && A.line(S.m8, v), 'Réponse inconnue.'); L.dc.q[id] = L.dc.q[id] || {}; L.dc.q[id][k] = v; },
  acc: (L, { k, v }) => { const o = { l: A.lines(S.m8).map(x => x.id), who: keys(X.OWN.m8), comp: ['vide', 'sonde', 'rien', 'lent'], rev: ['oct', 'non', 'ans'] }[k]; need(L.dc && o && o.includes(v), 'Choix inconnu.'); L.dc.acc[k] = v; },
};
// ce que Karim répond quand on lui soumet une conclusion : pièce par pièce, avec la raison
const R = X.REM = {
  2: L => { const c = L.st.c, w = X.CONC2; const amt = Q.ROWS[Q.TARGET][3]; return [
    ['Le compte', c.who === 'cab', { cab: 'Deux réponses, trois minutes d\'écart, le même compte.', claire: 'Claire a bien demandé « Boutique », mais jamais les employés de la boutique seuls.', amandine: 'Amandine n\'a croisé aucun service.', nadia: 'Nadia n\'a rien demandé sur la boutique.' }[c.who] || 'Aucun compte désigné.'],
    ['La méthode', c.how === 'infer', { infer: 'Chaque réponse était permise. C\'est leur différence qui parle.', inj: 'Aucune requête anormale au journal : toutes viennent du formulaire, telles quelles.', agg: 'Rien de public ici : tout vient du portail.', priv: 'La table de la paie n\'a pas été ouverte. Quelqu\'un l\'a vérifié.' }[c.how] || 'Aucune méthode retenue.'],
    ['Le montant', c.amt === amt, c.amt === amt ? 'C\'est le chiffre du vestiaire.' : c.amt ? 'Ce n\'est pas le chiffre affiché au vestiaire.' : 'Aucun montant.'],
    ['Nadia', c.ph === 'a2', c.ph === 'a2' ? 'Son accès à la paie n\'a pas servi pendant ces dix jours.' : c.ph === 'a1' ? 'Cette phrase parle du portail, pas de la paie. Elle ne dit rien de Nadia.' : c.ph === 'c4' ? 'Cette phrase dit ce que Nadia peut faire. On cherche ce qui a été fait, ou non, ces jours-là.' : c.ph ? 'Cette phrase parle des besoins ou du cabinet. Elle ne dit rien de Nadia.' : 'Aucune phrase citée.'],
    ['La décision', c.act === 'regle', (w.act.find(a => a[0] === c.act) || [0, 0, 'Aucune décision.'])[2]]]; },
  3: L => { const p = L.ot.ph, why = { m1: 'Un balayage a déjà figé un automate.', m2: 'Cette phrase dit que l\'automate obéit à tous. Elle ne dit rien de ', m3: 'Réserve et mardis vides : on peut essayer, puis installer.', m4: 'Voir sans commander justifie un sens unique. Elle ne parle pas de ', p1: 'Cette phrase parle des projecteurs, pas de ', p2: 'Même si tout le reste est en panne : il lui faut sa propre zone.', p3: 'Cette phrase parle des portes, pas de ' }; const say = (k, ok, t) => [t, ok.includes(p[k]), !p[k] ? 'Aucune phrase citée.' : ok.includes(p[k]) ? why[p[k]] : /(de |pas de )$/.test(why[p[k]]) ? why[p[k]] + t.toLowerCase() + '.' : `Exact, mais cela ne prouve pas la décision sur ${t.toLowerCase()}.`];
    return [say('scan', ['m1'], 'La recherche de failles'), say('patch', ['m3'], 'Les correctifs'), say('des', ['p2'], 'Le désenfumage')]; },
  5: L => { const q = L.iq, o = q.ord, ln = id => A.line(S.m5, id); return [
    ['Le réglage', q.root === 'i3', q.root === 'i3' ? 'Sans lui, l\'intrus serait resté dans le conteneur.' : !q.root ? 'Aucune ligne citée.' : q.root === 'r1' ? 'C\'est la faille d\'entrée. Elle donne un conteneur, pas l\'hôte. Et ce n\'est pas un réglage de démarrage.' : 'Cette ligne raconte un fait. On cherche le réglage qui l\'a rendu possible.'],
    ['Sa faiblesse', ['isol', 'priv'].includes(q.rw), !q.rw ? 'Aucune faiblesse nommée.' : ['isol', 'priv'].includes(q.rw) ? 'Privilège de trop, donc plus de cloison : les deux mots conviennent.' : 'Relis la ligne : que peut faire ce conteneur que les autres ne peuvent pas ?'],
    ['Le défaut à part', q.apart === 'g1', q.apart === 'g1' ? 'Autre compte, autre adresse, vingt minutes plus tôt : réel, et sans lien.' : !q.apart ? 'Aucune ligne citée.' : q.apart === 'g3' ? '300 refus : la défense a marché. Ce n\'est pas un défaut.' : `« ${ln(q.apart).t.slice(0, 48)}… » : soit cette ligne fait partie du chemin, soit elle est normale.`],
    ['Sa faiblesse à lui', q.apw === 'autz', !q.apw ? 'Aucune faiblesse nommée.' : q.apw === 'autz' ? 'La passerelle sait qui demande. Personne ne vérifie que la commande est à lui.' : 'Le client est bien connecté. Qu\'a-t-on oublié de vérifier ensuite ?'],
    ['Les premiers gestes', o.length === 3 && o[2] === 'reb' && o.includes('gel') && o.includes('rev'), !o.length ? 'Aucun geste.' : o.includes('eff') ? 'Effacer le conteneur efface la preuve que Nora demande.' : o.includes('pub') ? 'On écrira aux personnes concernées, quand on saura lesquelles. Nora s\'en occupe avec les faits.' : o.indexOf('reb') >= 0 && o.indexOf('reb') < o.length - 1 ? 'Reconstruire avant d\'avoir copié ou révoqué : on perd la preuve, ou on garde un jeton volé.' : o.length < 3 ? 'Il manque un geste.' : 'Preuve gardée, jeton coupé, puis reconstruction.']]; },
  7: L => { const r = L.rp, pick = (k, ok, a, b) => [a, ok.includes(r[k]), ok.includes(r[k]) ? b[0] : r[k] ? b[1] : 'Rien n\'est choisi.']; return [
    pick('cause', ['boucle'], 'La facture', ['La sortie est devenue l\'entrée.', 'Le journal ne montre ni appel extérieur, ni foule, ni nouveau tarif : la fonction se relance seule.']), pick('cl', ['j3'], 'Sa ligne', ['On y voit la fonction se relancer par son propre fichier.', ['j1', 'j2'].includes(r.cl) ? 'Cette ligne prépare la boucle. Une autre la montre en train de tourner.' : 'Cette ligne montre un effet, ou une autre histoire.']),
    pick('pay', ['rejeu'], 'Les doubles débits', ['Le message est revenu, et rien ne disait qu\'il avait déjà servi.', 'Le journal montre un seul achat, dont le message est revenu dans la file.']), pick('pl', ['j5'], 'Sa ligne ', ['Une réponse lente, une remise en file, un second débit.', 'Cette ligne ne parle pas d\'un paiement.']),
    pick('mes', ['trio'], 'La mesure durable', ['Elle arrête la dépense sans attendre un humain, et cherche la cause avant la nuit.', { form: 'Utile, et insuffisant : la prochaine erreur viendra de quelqu\'un de formé, un soir.', alerte: 'L\'alerte de cette nuit n\'a rien arrêté non plus. Relis Claire.', retour: 'On perdrait la montée en charge, et le défaut des paiements resterait.' }[r.mes] || '' ])]; },
  8: L => { const a = L.dc.acc, t = X.truth8(L), out = [['Le risque', a.l === 'h1', a.l === 'h1' ? 'C\'est bien ce que le plan ne corrige pas.' : a.l ? 'Cette ligne est saine, ou ton plan peut la traiter avant samedi.' : 'Aucune ligne citée.'], ['Le signataire', a.who === 'hip', a.who === 'hip' ? 'Il porte la grappe et ses données.' : 'Relis Karim : qui porte ce risque ?'], ['La compensation', a.comp === 'vide', { vide: 'Elle réduit ce qu\'on peut lire, dès ce soir.', sonde: 'On verrait la lecture. Les données resteraient lisibles.', lent: 'Le défaut est sur le disque partagé, pas sur le réseau.', rien: 'Un rappel ne vide aucun dossier.' }[a.comp] || 'Aucune compensation.'], ['La date', a.rev === 'oct', a.rev === 'oct' ? 'Elle suit la réfection prévue en octobre.' : 'Gwenola demande une date, et la réfection en a une.']];
    X.DECL.forEach(([id], i) => { const q = L.dc.q[id] || {}, ok = q.v === t[id][0]; out.push([`Réponse ${i + 1}`, ok, !q.v ? 'Pas de réponse.' : ok ? 'Exact aujourd\'hui, plan compris.' : q.v === 'oui' ? 'À ce jour, c\'est faux. Une réponse inexacte peut annuler la garantie.' : q.v === 'part' ? 'Une date, laquelle ? Ton plan ne contient pas ce travail.' : 'Le travail est prévu et daté : « non » cache une bonne nouvelle.'], [`Preuve ${i + 1}`, q.l === t[id][1], q.l === t[id][1] ? 'La ligne parle bien de cela.' : q.l ? 'Cette ligne ne répond pas à la question posée.' : 'Aucune ligne citée.']); });
    return out; },
};
X.truth8 = L => ({ q1: [L.ar.on.includes('zone') ? 'part' : 'non', 'o1'], q2: [L.ar.on.includes('ecb') ? 'part' : 'non', 'c1'], q3: ['part', 'h1'] });
X.chkSig = L => JSON.stringify(L.n === 2 ? L.st.c : L.n === 3 ? L.ot.ph : L.n === 5 ? L.iq : L.n === 7 ? L.rp : L.n === 8 ? [L.dc, L.ar.on.slice().sort()] : '');
OP.chk = L => { need(R[L.n], 'Rien à soumettre ici.'); L.chk = X.chkSig(L); return R[L.n](L); };
OP['con.run'] = L => { need(L.ar && F['m' + L.n], 'Pas de constat ici.'); need(keys(L.con).length, 'Aucun constat ouvert.'); L.cran = X.conSig(L); };
OP['gr.see'] = (L, { k, i }) => { need(X.FAM[k] && +i >= 0 && +i < 3, 'Point inconnu.'); L.gr[k + i] = 1; };
X.OPS = keys(OP);
X.act = (L, op, a) => { const f = OP[op]; if (!f) err('Opération inconnue : ' + op); return f(L, a || {}); };
X.ACC8 = { comp: [['vide', 'Vider /travail après chaque calcul, avec une trace'], ['sonde', 'Surveiller la grappe avec un outil de plus'], ['lent', 'Chiffrer chaque échange entre les nœuds de calcul'], ['rien', 'Rappeler chaque mois aux projets de ranger leurs fichiers']], rev: [['oct', '29 octobre 2027'], ['non', 'Dès que le budget le permettra'], ['ans', 'Au prochain renouvellement du contrat']] };

// ===================================================================== 10. départs
// jugements partagés par les objectifs et par l'écran
const DAY = { 1: '2027-04-14', 2: '2027-04-20', 3: '2027-05-03', 4: '2027-05-10', 5: '2027-05-20', 6: '2027-05-31', 7: '2027-06-06', 8: '2027-06-21' };
X.createLab = spec => {
  const n = spec.n; const L = { v: 1, n, day: DAY[n], rd: {}, con: {}, rep: {}, tr: {}, gr: {}, toy: A.fresh(S.toy), ui: { route: 'home' } };
  if (S['m' + n]) L.ar = A.fresh(S['m' + n]);
  if (n === 2) L.st = { R: clone(Q.OLD), q: [], pick: [], sub: null, proof: null, li: [], c: { who: '', how: '', amt: 0, act: '', ph: '' }, hunt: '' };
  if (n === 3) L.ot = { z: Object.fromEntries(keys(O.CMP).map(k => [k, ''])), cd: { BD: 'tout', DC: 'tout', BC: 'tout', CS: 'tout' }, px: 'C', guard: false, scan: '', patch: '', ph: {}, ran: '' };
  if (n === 4) L.cl = { b: { trib: 0, sql: 0, vm: 0, fn: 0 }, bp: {}, f: {}, ran: '' };
  if (n === 5) L.iq = { apart: '', apw: '', root: '', rw: '', ord: [] };
  if (n === 6) L.io = { d: {}, ran: '' };
  if (n === 7) { L.cr = N.fresh(); L.rp = {}; }
  if (n === 8) L.dc = { q: {}, acc: {} };
  return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || L.v !== 1 || !L.toy) throw new Error('Sauvegarde illisible'); return L; };
X.api = { act: X.act, X };
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Mettre un service à disposition (BTS SIO SISR) — modèle sans DOM, partagé par trois consoles :
   « Déploiement » (serveur d'images et de logiciels, proche de FOG 1.8), « Recette » (tests, pilote, documents, vagues)
   et « Postes » (l'écran des PC : amorçage par le réseau, Windows, invite de commandes, applications).
   L'état L est du JSON pur (snapshot = JSON.stringify). Les écrans ne décident de rien : toute modification passe par
   X.act(L, op, args), et une erreur d'usage lève une exception dont le message s'affiche tel quel. X.step fait avancer
   les tâches de déploiement (appelé chaque seconde par ENGINE.tick, ou en boucle par X.finish dans les solutions).
   Sommaire : utilitaires, dates, personnes, postes, documents, tests, installateurs, amorçage, tâches, commandes,
   relectures (mission par mission), opérations, avis de Léa, états de départ. */
(function (G) {
'use strict';
const X = G.DPL = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
const words = s => { const t = String(s || '').trim(); return t ? t.split(/\s+/).length : 0; };
const p2 = n => String(n).padStart(2, '0');
class DpError extends Error { constructor(m) { super(m); this.dp = true; } }
const err = m => { throw new DpError(m); };
X.util = { clone, esc, norm, words, p2 };

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DT = X.DT = {
  dow: s => new Date(s + 'T00:00:00Z').getUTCDay(),
  fr: s => s ? s.split('-').reverse().join('/') : '—',
  court: s => { if (!s) return '—'; const [, m, d] = s.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]}`; },
  jour: s => s ? `${JOURS[DT.dow(s)]} ${DT.court(s)}` : '—',
  long: s => s ? `${DT.jour(s)} ${s.slice(0, 4)}` : '—',
};
const log = (L, t) => { L.log.unshift({ d: L.day, t }); if (L.log.length > 60) L.log.pop(); };

// ===================================================================== personnes : [nom, fonction, équipe]
X.PEOPLE = {
  me: ['Toi', 'Alternance BTS SIO SISR', 'Service informatique'],
  lea: ['Léa Martin', 'Technicienne, centre de services', 'Service informatique'],
  hugo: ['Hugo Bernard', 'Technicien, centre de services', 'Service informatique'],
  quentin: ['Quentin', 'Administrateur systèmes et réseaux', 'Service informatique'],
  karim: ['Karim Haddad', 'DSI, responsable du service informatique', 'Service informatique'],
  sonia: ['Sonia Pereira', 'Responsable de la boutique', 'Boutique'],
  marie: ['Marie Faure', 'Vendeuse, au retrait des commandes', 'Boutique'],
  theo: ['Théo Lambert', 'Vendeur', 'Boutique'],
  julien: ['Julien Petit', 'Vendeur', 'Boutique'],
  lina: ['Lina Caron', 'Chargée des ventes', 'Billetterie'],
  ondalis: ['Ondalis', 'Prestataire, éditeur de Comptoir', 'Extérieur'],
};
X.who = id => (X.PEOPLE[id] || ['—'])[0];

// ===================================================================== postes : id = étiquette collée sur le boîtier
// [modèle, numéro de série, adresse MAC, emplacement, usage]
const NEW = 'Dell Pro Micro QCM1250', OLD = 'OptiPlex 7010 Micro', CAI = 'HP Engage One Pro';
X.PC = {
  'PC-MODELE': ['Machine virtuelle (Proxmox VE)', 'VM-131', 'BC:24:11:5E:70:31', 'Atelier, serveur de virtualisation', 'Machine de référence : elle sert de modèle'],
  'PC-TEST01': [OLD, 'J4WQ9T3', 'D0:8E:79:14:2C:01', 'Atelier', 'Poste de test, installé à la main par Hugo'],
  'PC-TEST02': [NEW, 'F2KD7W4', 'A4:BB:6D:21:07:02', 'Atelier', 'PC neuf, sans système'],
  'AUR-BTQ-01': [NEW, 'F2KD8A4', 'A4:BB:6D:21:07:11', 'Boutique, comptoir de retrait', 'Marie y traite 40 commandes par jour'],
  'AUR-BTQ-02': [NEW, 'F2KD8B4', 'A4:BB:6D:21:07:12', 'Boutique, surface de vente', 'Théo, vendeur, peu habitué à l\'informatique'],
  'AUR-BTQ-03': [NEW, 'F2KD8C4', 'A4:BB:6D:21:07:13', 'Boutique, bureau', 'Sonia, responsable : elle seule voit les statistiques'],
  'AUR-BTQ-04': [NEW, 'F2KD8D4', 'A4:BB:6D:21:07:14', 'Boutique, réserve', 'Allumé une heure par semaine, pour les colis'],
  'AUR-BTQ-05': [NEW, 'F2KD8F4', 'A4:BB:6D:21:07:15', 'Boutique, surface de vente', 'Julien, en congé jusqu\'au 11 juillet'],
  'AUR-BTQ-06': [NEW, 'F2KD8G4', 'A4:BB:6D:21:07:16', 'Boutique, vitrine', 'Écran public : aucun vendeur ne s\'en sert'],
  'AUR-CAI-01': [CAI, '8CC3140K2M', '5C:60:BA:33:19:21', 'Boutique, caisse 1', 'Caisse principale, avec imprimante de tickets'],
  'AUR-CAI-02': [CAI, '8CC3140K7D', '5C:60:BA:33:19:22', 'Boutique, caisse 2', 'Seconde caisse, avec imprimante de tickets'],
  'AUR-BIL-01': [NEW, 'F2KF1A4', 'A4:BB:6D:21:08:41', 'Billetterie, guichet 1', 'PC neuf, sans système'],
  'AUR-BIL-02': [NEW, 'F2KF1B4', 'A4:BB:6D:21:08:42', 'Billetterie, guichet 2', 'PC neuf, sans système'],
  'AUR-BIL-03': [NEW, 'F2KF1C4', 'A4:BB:6D:21:08:43', 'Billetterie, guichet 3', 'PC neuf, sans système'],
  'AUR-BIL-04': [NEW, 'F2KF1D4', 'A4:BB:6D:21:08:44', 'Billetterie, bureau de Lina', 'PC neuf, sans système'],
};
const BTQ = X.BTQ = [1, 2, 3, 4, 5, 6].map(i => 'AUR-BTQ-0' + i), CAIS = X.CAIS = ['AUR-CAI-01', 'AUR-CAI-02'], BIL = X.BIL = [1, 2, 3, 4].map(i => 'AUR-BIL-0' + i);
X.PILOT = ['AUR-BTQ-01', 'AUR-BTQ-02', 'AUR-BTQ-03'];
const W11 = 'Windows 11', W10 = 'Windows 10';
const mkpc = (id, o = {}) => Object.assign({ id, name: id, on: false, scr: 'off', net: true, order: ['net', 'disk'], os: '', gen: false, img: '', apps: {}, agent: false, dom: false, bl: false, pers: false, sid: '', pend: false, cfg: {}, prn: false, usr: '', out: [], win: '', find: null, rc: null }, o);
const sidOf = n => `S-1-5-21-${1000000000 + (n * 7919317) % 899999999}-${200000000 + (n * 104729) % 700000000}-${300000000 + (n * 15485863) % 600000000}`;
X.pc = (L, id) => L.pcs[id] || err('Poste inconnu.');
X.byMac = (L, mac) => Object.keys(L.pcs).find(id => X.PC[id][2] === mac);

// ===================================================================== documents : n = mission où ils arrivent, b = paragraphes HTML
X.DOCS = {
  d1: { n: 1, t: 'Retirer ses commandes en boutique', k: 'Courriel', from: 'Sonia Pereira', d: '2027-06-18', b: ['Bonjour,', 'Nos clients commandent sur le site et viennent chercher leur colis à la boutique. Aujourd\'hui, tout est sur un cahier, et la file s\'allonge. Voici ce que j\'attends du nouveau service :', '<b>E1.</b> Retrouver une commande avec son numéro en moins de 5 secondes.', '<b>E2.</b> Imprimer l\'étiquette du colis sur l\'imprimante du comptoir.', '<b>E3.</b> Marquer la commande « Remise » : le client reçoit un courriel aussitôt.', '<b>E4.</b> Chaque vendeur ouvre l\'application avec son compte Windows habituel, sans mot de passe de plus.', '<b>E5.</b> Je suis la seule de la boutique à voir les statistiques de vente.', '<b>E6.</b> Si le serveur ne répond pas, l\'application le dit clairement et ne se ferme pas.', 'Les soldes commencent le mercredi 30 juin : rien ne doit gêner les caisses. Sonia'] },
  d2: { n: 1, t: 'Le service « Retrait » : dossier technique', k: 'Dossier', from: 'Ondalis', d: '2027-06-18', b: ['Le service se compose de quatre morceaux.', '<b>1. Le serveur</b> srv-retrait (Debian, 10.10.20.45) : site web en HTTPS, port 443, et base de données. Les postes l\'appellent par le nom <code>retrait.aurora.local</code>.', '<b>2. L\'application Comptoir</b>, à installer sur chaque PC Windows de la boutique.', '<b>3. L\'annuaire</b> d\'Aurora (SRV-AD01) : il reconnaît le vendeur grâce à sa session Windows.', '<b>4. L\'imprimante d\'étiquettes</b> ETIQ-BTQ-01 (10.10.30.60, port 9100).', 'Commande d\'essai disponible sur la base de test : <b>CMD-1042</b>. Commande qui n\'existe pas : CMD-9999.'] },
  d3: { n: 1, t: 'Mon brouillon de tests', k: 'Notes', from: 'Hugo Bernard', d: '2027-06-21', b: ['J\'ai listé des tests en vitesse. Il manque l\'essentiel : à quoi chacun sert, avec quelles données, et ce qu\'on doit voir.', 'J\'ai aussi oublié l\'exigence E6. Je ne savais pas comment l\'essayer. En base de test, on peut éteindre le serveur srv-retrait sans gêner personne.'] },
  d4: { n: 2, t: 'L\'environnement de test est prêt', k: 'Courriel', from: 'Hugo Bernard', d: '2027-06-23', b: ['J\'ai installé Comptoir 2.4.0 à la main sur <b>PC-TEST01</b>, à l\'atelier. Le serveur contient des commandes d\'essai, aucun vrai client.', 'La session ouverte est celle d\'un compte d\'essai, <code>AURORA\\test.vendeur</code>, qui a les mêmes droits qu\'un vendeur.', 'Le logiciel de caisse est aussi installé, pour vérifier qu\'on ne casse rien. Pas d\'imprimante de tickets à l\'atelier : l\'essai s\'affiche à l\'écran.'] },
  d5: { n: 2, t: 'Qui répare quoi ?', k: 'Mémo', from: 'Léa Martin', d: '2027-06-23', b: ['<b>Quentin</b> : annuaire, DNS, droits, serveurs d\'Aurora.', '<b>Ondalis</b> : l\'application Comptoir et ses réglages. Une correction arrive sous la forme d\'une nouvelle version.', '<b>Bloquante</b> : on ne peut pas continuer. <b>Majeure</b> : une exigence n\'est pas remplie. <b>Mineure</b> : une gêne, on peut vivre avec.'] },
  d6: { n: 3, t: 'Préparer la machine de référence', k: 'Fiche', from: 'Quentin', d: '2027-06-24', b: ['PC-MODELE est une machine virtuelle : Windows 11 Pro 25H2, suite bureautique, lecteur PDF, mises à jour de juin.', 'Avant la copie, il reste quatre points. <b>1.</b> Supprimer les fichiers personnels du Bureau : j\'ai laissé mes notes. <b>2.</b> Installer l\'agent de déploiement. <b>3.</b> Déchiffrer le disque : <code>manage-bde -off C:</code>. <b>4.</b> Généraliser avec Sysprep, puis ne plus rallumer.', 'Commande de l\'agent, en une ligne :<br><code>start /wait msiexec /i \\\\srv-deploy\\sources\\fog-agent-0.1.52-x64.msi /qn SERVER=https://srv-deploy.aurora.local/fog CA=\\\\srv-deploy\\sources\\ca.cert.pem</code>', 'Comptoir n\'entre pas dans l\'image : il changera souvent de version. On l\'installera après.'] },
  d7: { n: 4, t: 'Installer Comptoir sans clic', k: 'Notice', from: 'Ondalis', d: '2027-06-25', b: ['Le fichier <code>Comptoir-2.4.1.msi</code> accepte deux propriétés, toutes deux obligatoires :', '<code>SERVEUR=retrait.aurora.local</code> : l\'adresse du service.', '<code>SITE=BOUTIQUE</code> ou <code>SITE=BILLETTERIE</code> : choisit l\'imprimante d\'étiquettes.', 'Sans elles, l\'installation silencieuse s\'arrête avec le code 1603. L\'application demande un redémarrage. La désinstallation se fait avec <code>/x</code>.', 'Le fichier <code>Comptoir-Setup-2.4.1.exe</code> est réservé à l\'installation à la main : il pose des questions.'] },
  d8: { n: 5, t: 'Les postes de la boutique pendant les soldes', k: 'Courriel', from: 'Sonia Pereira', d: '2027-06-30', b: ['Pour votre essai, voici comment nous travaillons en ce moment.', 'Les deux caisses ne doivent <b>pas</b> bouger pendant les premiers jours de soldes.', 'Marie traite presque toutes les commandes à retirer. Théo est volontaire, même s\'il n\'est pas à l\'aise : « si j\'y arrive, tout le monde y arrivera ». Moi, je veux voir les statistiques.', 'Julien est en congé jusqu\'au dimanche 11 juillet. Le poste de la réserve ne sert presque jamais, celui de la vitrine n\'a pas de vendeur.'] },
  d9: { n: 5, t: 'Retours du pilote, du 1er au 5 juillet', k: 'Relevé', from: 'Marie, Théo et Sonia', d: '2027-07-05', need: L => L.pil.seen, b: ['<b>Marie</b> : 131 commandes remises en quatre jours d\'ouverture. Une recherche prend 2 secondes. La file est deux fois plus courte.', '<b>Théo</b> : « Le premier jour, j\'ai cherché le bouton pour imprimer. Une petite fiche aurait aidé. »', '<b>Sonia</b> : « L\'étiquette est lisible et le code-barres passe, mais notre logo est coupé de 2 millimètres. »', '<b>Centre de services</b> : 3 appels, tous réglés le jour même. Aucun poste réinstallé, aucune vente perdue.'] },
  d10: { n: 6, t: 'Ce que Théo a demandé', k: 'Notes', from: 'Léa Martin', d: '2027-07-06', b: ['Trois appels de Théo, trois questions : « où est l\'application ? », « comment j\'imprime l\'étiquette ? », « j\'ai écrit le numéro et il ne trouve rien ».', 'Pour la dernière : il tapait 1042. Il faut le numéro entier, <b>CMD-1042</b>.', 'Le centre de services répond au <b>poste 4100</b>. Marie connaît déjà bien l\'application : elle accepte d\'aider ses collègues.'] },
  d11: { n: 6, t: 'Qui est là, et quand', k: 'Planning', from: 'Sonia Pereira', d: '2027-07-06', b: ['Deux créneaux possibles pour une formation, avant l\'ouverture : <b>jeudi 8 juillet à 8 h 30</b> ou <b>lundi 12 juillet à 8 h 30</b>.', 'Il me faut toujours deux personnes pour préparer la boutique : pas plus de deux en formation à la fois.', 'Julien rentre de congé le lundi 12. Théo est en repos ce lundi-là. Marie et moi pouvons les deux jours.'] },
  d12: { n: 7, t: 'Les règles de la boutique pour l\'installation', k: 'Courriel', from: 'Sonia Pereira', d: '2027-07-08', b: ['Vous pouvez travailler de 8 h à 10 h, avant l\'ouverture. Trois postes au plus par matinée.', 'Jamais le samedi : c\'est le jour le plus chargé des soldes. Le mercredi 14 juillet, la boutique est fermée et personne ne pourra vérifier.', 'Il me faut <b>toujours une caisse qui marche</b> : jamais les deux le même matin. Et Julien veut être là pour son poste : il rentre le lundi 12.'] },
  d13: { n: 7, t: 'Avant la première vague', k: 'Notes', from: 'Quentin', d: '2027-07-08', b: ['Le pilote n\'avait aucune caisse, à la demande de Sonia. C\'est donc la seule configuration que nous n\'avons <b>jamais essayée</b>. Mets une caisse dans la première vague, seule de son espèce : on saura vite.', 'Sur les caisses, on installe seulement le logiciel. <b>Déployer une image efface le disque</b>, donc le logiciel de caisse !', 'Les anciens PC de la boutique restent deux semaines dans l\'atelier, prêts à être rebranchés.'] },
  d14: { n: 7, t: 'Ticket 2027-0713 : plus de tickets de caisse !', k: 'Ticket', from: 'Sonia Pereira', d: '2027-07-09', need: L => L.vg.alert, b: ['Depuis votre passage, la caisse 1 enregistre la vente mais <b>n\'imprime plus le ticket du client</b>. À la place, l\'imprimante sort une étiquette de colis.', 'La boutique ouvre dans 40 minutes. La caisse 2, que vous n\'avez pas touchée, marche très bien.'] },
  d15: { n: 7, t: 'Comptoir 2.4.2', k: 'Courriel', from: 'Ondalis', d: '2027-07-09', need: L => !!L.files['Comptoir-2.4.2.msi'], b: ['Défaut confirmé : sur un poste équipé d\'une imprimante de tickets, Comptoir 2.4.1 la prenait pour l\'imprimante d\'étiquettes.', 'La version 2.4.2 corrige ce choix. Le fichier est déposé dans <code>\\\\srv-deploy\\sources</code>. Les propriétés d\'installation ne changent pas.', 'Une imprimante de tickets de rechange se trouve à l\'atelier, si vous voulez refaire l\'essai.'] },
  d16: { n: 8, t: 'La billetterie veut la même chose', k: 'Courriel', from: 'Lina Caron', d: '2027-07-16', b: ['Bonjour, la boutique m\'a montré Comptoir. Nous voulons le même service pour les billets achetés en ligne et retirés au guichet.', 'Quatre PC neufs sont posés sur nos bureaux. Notre imprimante d\'étiquettes s\'appelle ETIQ-BIL-01, près du guichet 2.', 'Chez nous, le numéro commence par BIL, par exemple <b>BIL-2077</b>. Nous sommes trois : Lucas, Aya et moi. Tout le monde est là le mardi 20 juillet à 8 h 30, sauf Aya, présente seulement le jeudi 22 à 8 h 30.'] },
  d17: { n: 8, t: 'Bon de livraison : quatre PC', k: 'Relevé', from: 'Hugo Bernard', d: '2027-07-19', b: ['J\'ai lancé l\'enregistrement rapide sur trois PC. Le serveur leur a donné leur adresse MAC comme nom : à renommer. Le quatrième refuse de démarrer sur le réseau, je n\'ai pas eu le temps de chercher.', '<b>AUR-BIL-01</b>, guichet 1 : A4:BB:6D:21:08:41', '<b>AUR-BIL-02</b>, guichet 2 : A4:BB:6D:21:08:42', '<b>AUR-BIL-03</b>, guichet 3 : A4:BB:6D:21:08:43', '<b>AUR-BIL-04</b>, bureau de Lina : A4:BB:6D:21:08:44'] },
  d18: { n: 8, t: 'Une semaine après : les réponses', k: 'Relevé', from: 'Billetterie', d: '2027-07-29', need: L => L.sat.sent, b: ['<b>Lucas, 5 sur 5</b> : « Simple. La fiche est à côté du clavier. »', '<b>Lina, 5 sur 5</b> : « Zéro file samedi. »', '<b>Aya, 3 sur 5</b> : « J\'ai marqué « Remise » par erreur, et je n\'ai pas su revenir en arrière. »', 'Ondalis confirme : le bouton « Annuler la remise » existe, dans le menu de la commande.'] },
};
X.docsOf = L => Object.keys(X.DOCS).filter(k => X.DOCS[k].n <= L.n && (!X.DOCS[k].need || X.DOCS[k].need(L))).map(id => Object.assign({ id }, X.DOCS[id]));

// ===================================================================== cahier de tests
X.REQ = {
  E1: 'Retrouver une commande en moins de 5 secondes', E2: 'Imprimer l\'étiquette au comptoir', E3: 'Remettre une commande et prévenir le client',
  E4: 'Ouvrir avec le compte Windows habituel', E5: 'Statistiques réservées à la responsable', E6: 'Prévenir quand le serveur ne répond pas',
  AR: 'Chaîne technique (dossier d\'Ondalis)', NR: 'Ce qui marchait avant (non-régression)',
};
// data et exp : [texte, juste ?, ce qu'en dit Léa]
X.TC = {
  T1: { t: 'Le poste trouve le serveur par son nom', type: 'int', e: 'AR', act: 'Depuis le poste, demander l\'adresse de retrait.aurora.local.', data: null, exp: [['Le nom donne une adresse', false, 'Laquelle ? Une mauvaise adresse passerait ce test.'], ['Le nom donne l\'adresse 10.10.20.45', true], ['Le DNS est bien configuré', false, 'Cela ne dit pas ce qu\'on doit voir à l\'écran.']] },
  T2: { t: 'Le poste atteint le service web', type: 'int', e: 'AR', act: 'Tester le port 443 de retrait.aurora.local.', data: null, exp: [['Le port 443 répond (TcpTestSucceeded : True)', true], ['Le serveur est allumé', false, 'Un serveur allumé peut avoir un service arrêté.'], ['La connexion est rapide', false, 'Rapide pour qui ? Donne un résultat visible.']] },
  T3: { t: 'Imprimer une étiquette depuis Comptoir', type: 'int', e: 'E2', act: 'Ouvrir une commande, puis cliquer sur « Imprimer l\'étiquette ».', data: [['La commande d\'essai CMD-1042', true], ['N\'importe quelle commande', false, 'Deux personnes ne feraient pas le même test.'], ['La commande d\'un vrai client', false, 'On ne teste pas avec les données d\'une vraie personne.']], exp: [['L\'étiquette de CMD-1042 sort sur ETIQ-BTQ-01', true], ['L\'imprimante fonctionne', false, 'Quelle imprimante, et que doit-elle imprimer ?'], ['Aucun message d\'erreur ne s\'affiche', false, 'Une étiquette peut partir ailleurs sans aucun message.']] },
  T4: { t: 'S\'ouvrir avec la session Windows', type: 'int', e: 'E4', act: 'Lancer Comptoir dans une session de vendeur.', data: [['Le compte administrateur, pour être sûr que ça passe', false, 'Un vendeur n\'a pas ces droits : le test ne prouverait rien.'], ['Le compte d\'essai test.vendeur', true], ['Le compte de Marie, avec son mot de passe', false, 'On ne demande jamais le mot de passe de quelqu\'un.']], exp: [['Le nom du vendeur s\'affiche, sans mot de passe demandé', true], ['La connexion se passe bien', false, '« Bien » ne se vérifie pas.'], ['Le vendeur est créé dans l\'annuaire', false, 'Il y est déjà. L\'application doit seulement le reconnaître.']] },
  T5: { t: 'Retrouver une commande par son numéro', type: 'acc', e: 'E1', act: 'Écrire le numéro, puis appuyer sur Entrée. Chronométrer.', data: [['CMD-1042, puis CMD-9999 qui n\'existe pas', true], ['CMD-1042 trois fois de suite', false, 'Il manque le cas d\'erreur : que se passe-t-il si le numéro est faux ?'], ['Toutes les commandes de la base', false, 'Trop long, et personne ne le refera.']], exp: [['La recherche est rapide et agréable', false, 'Combien de secondes ? E1 donne un nombre.'], ['La bonne commande s\'affiche en moins de 5 secondes ; « commande inconnue » pour l\'autre', true], ['La base de données répond à la requête', false, 'Sonia ne voit pas la base. Écris ce qu\'elle voit.']] },
  T6: { t: 'Remettre une commande au client', type: 'acc', e: 'E3', act: 'Ouvrir la commande et cliquer sur « Remise au client ».', data: [['CMD-1042, avec une boîte aux lettres d\'essai', true], ['La commande du jour d\'un vrai client', false, 'Il recevrait un courriel pour rien.'], ['Une commande déjà remise', false, 'Un cas utile, mais il ne prouve pas E3.']], exp: [['Le statut passe à « Remise » et le courriel arrive dans la boîte d\'essai', true], ['Le bouton devient vert', false, 'Et le client ? L\'exigence parle d\'un courriel.'], ['Le client est satisfait', false, 'Impossible à observer pendant un test.']] },
  T7: { t: 'Un vendeur demande les statistiques', type: 'acc', e: 'E5', act: 'Cliquer sur « Statistiques » dans une session de vendeur, puis dans celle de Sonia.', data: [['Le compte de Sonia seulement', false, 'Il faut aussi essayer avec quelqu\'un qui ne doit pas entrer.'], ['Un compte de vendeur, puis Sonia', true], ['Le compte administrateur', false, 'Il a tous les droits : il ne prouve rien.']], exp: [['Les statistiques s\'affichent', false, 'Pour qui ? L\'exigence est justement une limite.'], ['Accès refusé au vendeur, page ouverte pour Sonia', true], ['Les droits sont respectés', false, 'Décris ce que chacun voit.']] },
  T9: { t: 'La caisse enregistre toujours une vente', type: 'int', e: 'NR', act: 'Sur un poste équipé de Comptoir, enregistrer une vente d\'essai dans la caisse.', data: null, exp: [['La caisse s\'ouvre', false, 'S\'ouvrir ne suffit pas : on veut une vente complète.'], ['La vente est enregistrée et le ticket sort', true], ['La caisse n\'a pas changé', false, 'Comment le verrais-tu ?']] },
};
X.TYPES = { int: 'Intégration', acc: 'Acceptation' };
X.VAGUE = /\b(bien|correctement|rapide(ment)?|normal(ement)?|comme il faut|fonctionne|marche|satisfait|facile(ment)?)\b/;
// Champs encore à revoir dans le cahier : [test, champ, remarque]
X.cahierIssues = L => {
  const out = [];
  for (const id in X.TC) { const d = X.TC[id], c = L.cah[id] || {}; const say = (k, t) => out.push({ id, k, t: `${id} : ${t}` });
    if (c.type !== d.type) say('type', c.type ? 'relis le type. Vérifie-t-on que deux morceaux se parlent, ou que la personne obtient ce qu\'elle a demandé ?' : 'choisis un type.');
    if (c.e !== d.e) say('e', c.e ? 'ce test ne prouve pas cette exigence.' : 'à quelle exigence sert-il ?');
    if (d.data) { const o = c.data == null || c.data === '' ? null : d.data[c.data]; if (!o || !o[1]) say('data', o ? o[2] : 'choisis les données d\'essai.'); }
    const x = c.exp == null || c.exp === '' ? null : d.exp[c.exp]; if (!x || !x[1]) say('exp', x ? x[2] : 'écris le résultat attendu.'); }
  return out;
};
X.ownChecks = L => { const o = L.cah.own || {}; const a = norm(o.act), x = norm(o.exp); return [
  { k: 't', ok: words(o.t) >= 3, t: 'Un titre d\'au moins trois mots' },
  { k: 'act', ok: words(o.act) >= 5 && /(etein|arret|coup|debranch|stop)/.test(a), t: 'Une action qui rend vraiment le serveur muet, en test' },
  { k: 'exp', ok: words(o.exp) >= 6 && /(message|affich|ecran|dit|indiqu|previen)/.test(x), t: 'Un résultat visible : que doit-on lire ou voir ?' },
  { k: 'stay', ok: /(ouvert|ferme pas|se ferme|reste|plant)/.test(x), t: 'Ce que devient l\'application, d\'après E6' },
  { k: 'vag', ok: !!x && !X.VAGUE.test(x), t: 'Aucun mot flou (« bien », « correctement », « marche »…)' } ]; };
X.ownOk = L => X.ownChecks(L).every(c => c.ok);

// ===================================================================== campagnes de tests
X.CAMP = {
  int: { n: 2, t: 'Tests d\'intégration', s: 'Sur PC-TEST01, à l\'atelier. Tu exécutes chaque test toi-même.', T: ['T1', 'T2', 'T4', 'T3', 'T9'], pc: 'PC-TEST01' },
  btq: { n: 5, t: 'Acceptation, boutique', s: 'Sur les postes du pilote. Un utilisateur exécute, tu observes.', T: ['T5', 'T3', 'T6', 'T7', 'T8'], by: ['sonia', 'marie', 'theo'] },
  cor: { n: 7, t: 'Correction de Comptoir 2.4.2', s: 'Sur PC-TEST02, avant de remettre la nouvelle version en boutique.', T: ['T3', 'T5', 'T9'], pc: 'PC-TEST02' },
  bil: { n: 8, t: 'Acceptation, billetterie', s: 'Sur les postes de la billetterie. Un utilisateur exécute, tu observes.', T: ['T5', 'T3', 'T6', 'T7', 'T8'], by: ['lina'] },
};
X.tcName = (L, t) => t === 'T8' ? (L.cah.own && L.cah.own.t) || 'Serveur éteint' : X.TC[t].t;
X.tcExp = (L, t) => t === 'T8' ? (L.cah.own && L.cah.own.exp) || 'Un message clair, et l\'application reste ouverte' : (X.TC[t].exp.find(e => e[1]) || [''])[0];
// Ce qu'on observe pendant un test d'acceptation. Une fois la condition technique remplie, le résultat dépend de l'état réel.
X.measure = (L, c, t) => {
  const ids = c === 'bil' ? BIL : X.PILOT, site = c === 'bil' ? 'BILLETTERIE' : 'BOUTIQUE', prn = c === 'bil' ? 'ETIQ-BIL-01' : 'ETIQ-BTQ-01';
  const bad = ids.find(id => !X.appReady(L, id)); if (bad) err(`Comptoir n'est pas utilisable sur ${bad}. Un test d'acceptation se fait sur un poste prêt.`);
  if (t === 'T5') return { ok: true, txt: c === 'bil' ? 'BIL-2077 trouvé en 1,9 s. BIL-0000 : « Commande inconnue ».' : 'CMD-1042 trouvée en 2,1 s. CMD-9999 : « Commande inconnue ».' };
  if (t === 'T3') { const w = ids.find(id => L.pcs[id].cfg.site !== site); return w ? { ok: false, txt: `L'étiquette demandée depuis ${w} est sortie sur l'imprimante de l'autre site.` } : { ok: true, txt: `Étiquette sortie sur ${prn}, code-barres lisible.${c === 'btq' ? ' Le logo est coupé de 2 mm.' : ''}` }; }
  if (t === 'T6') return { ok: true, txt: 'Statut « Remise ». Courriel arrivé dans la boîte d\'essai au bout de 20 secondes.' };
  if (t === 'T7') return L.w.stat ? { ok: false, txt: 'Un vendeur clique sur « Statistiques » : le chiffre d\'affaires de la boutique s\'affiche. Même chose pour Sonia.' } : { ok: true, txt: 'Vendeur : « Accès refusé ». Responsable : la page s\'ouvre.' };
  return { ok: true, txt: 'Serveur de test éteint : « Le service Retrait ne répond pas. Réessayez ou appelez le 4100. » L\'application reste ouverte.' };
};
const runOf = X.runOf = (L, c, t) => (L.runs[c] || {})[t] || null;
// Un résultat compte s'il est honnête et s'il date d'après la dernière correction
X.runGood = (L, c, t) => { const r = runOf(L, c, t); return !!r && r.v !== 'blq' && r.ok === (r.v === 'ok') && r.rev === L.rev; };
X.campOk = (L, c) => X.CAMP[c].T.every(t => X.runGood(L, c, t) && runOf(L, c, t).v === 'ok');
X.campStat = (L, c) => { const o = { ok: 0, ko: 0, blq: 0, no: 0, old: 0 }; X.CAMP[c].T.forEach(t => { const r = runOf(L, c, t); if (!r) o.no++; else { o[r.v]++; if (r.rev !== L.rev) o.old++; } }); return o; };
const DEPS = { T2: 'T1', T3: 'T1', T4: 'T1' };
const prove = (L, id, t, ok, txt) => { L.proof[t] = { ok, txt, rev: L.rev, pc: id, ver: L.pcs[id].apps.comptoir || '', prn: L.pcs[id].prn }; };

// Anomalies : bonne gravité, bonne personne, et ce que change la correction
X.GRAV = { blo: 'Bloquante', maj: 'Majeure', min: 'Mineure' };
X.FAULT = {
  T1: { g: ['blo'], who: 'quentin', r: 'Quentin : « L\'enregistrement DNS n\'existait pas. Je l\'ai créé : retrait.aurora.local pointe vers 10.10.20.45. »', fix: L => { L.w.dns = true; } },
  T3: { g: ['maj'], who: 'ondalis', r: 'Ondalis : « L\'adresse de l\'imprimante était fausse dans nos réglages. Corrigé dans la version 2.4.1, installée sur PC-TEST01. »', fix: L => { L.w.prn = true; L.files['Comptoir-2.4.1.msi'] = 1; L.files['Comptoir-Setup-2.4.1.exe'] = 1; if (L.pcs['PC-TEST01'].apps.comptoir) L.pcs['PC-TEST01'].apps.comptoir = '2.4.1'; } },
  T7: { g: ['maj', 'blo'], who: 'quentin', r: 'Quentin : « Le groupe de toute la boutique avait le droit. J\'ai créé un groupe GG-Retrait-Stats, avec Sonia seule dedans. »', fix: L => { L.w.stat = false; } },
  T9: { g: ['blo'], who: 'ondalis', r: 'Ondalis : « Reproduit chez nous. La version 2.4.2 corrige le choix de l\'imprimante. Elle est dans le dossier des sources. »', fix: L => { L.files['Comptoir-2.4.2.msi'] = 1; } },
};
X.anOf = (L, t) => L.an.find(a => a.t === t);
X.anQual = a => { const f = X.FAULT[a.t]; return !!f && f.g.includes(a.g) && a.who === f.who && words(a.rep) >= 6; };

// ===================================================================== fichiers sources et installateur Windows
X.FILES = {
  'fog-agent-0.1.52-x64.msi': { n: 'FOG Agent', ver: '0.1.52', app: 'agent', s: '11 Mo' }, 'ca.cert.pem': { n: 'Certificat du serveur de déploiement', s: '2 Ko' },
  'Comptoir-2.4.0.msi': { n: 'Comptoir', ver: '2.4.0', app: 'comptoir', s: '48 Mo' }, 'Comptoir-2.4.1.msi': { n: 'Comptoir', ver: '2.4.1', app: 'comptoir', s: '48 Mo' }, 'Comptoir-2.4.2.msi': { n: 'Comptoir', ver: '2.4.2', app: 'comptoir', s: '48 Mo' },
  'Comptoir-Setup-2.4.1.exe': { n: 'Comptoir, installation à la main', ver: '2.4.1', s: '51 Mo' },
};
X.CODES = { 0: 'Réussi', 3010: 'Réussi, redémarrage nécessaire', 1641: 'Réussi, redémarrage lancé', 1603: 'Erreur fatale pendant l\'installation', 1605: 'Ce logiciel n\'est pas installé', 1618: 'Une autre installation est en cours', 1619: 'Fichier d\'installation introuvable', 1620: 'Ce fichier n\'est pas un paquet MSI', 1639: 'Ligne de commande incorrecte', 193: 'Ce n\'est pas une application Windows exécutable' };
X.COMPTOIR_ARGS = { btq: '/qn /norestart SERVEUR=retrait.aurora.local SITE=BOUTIQUE', bil: '/qn /norestart SERVEUR=retrait.aurora.local SITE=BILLETTERIE' };
const baseName = f => String(f || '').replace(/"/g, '').split(/[\\/]/).pop();
const fileKey = (L, f) => Object.keys(L.files).find(k => k.toLowerCase() === baseName(f).toLowerCase());
const props = s => { const o = {}; String(s || '').replace(/([A-Z_]+)=("[^"]*"|\S+)/gi, (m, k, v) => { o[k.toUpperCase()] = v.replace(/"/g, ''); return ''; }); return o; };
// Exécute un MSI sur un poste. Retourne { code, why } ou { hang } si une fenêtre attend un clic que personne ne fera.
X.msi = (L, id, mode, file, args) => {
  const p = L.pcs[id], k = fileKey(L, file); if (!k) return { code: 1619, why: 'Aucun fichier de ce nom dans le dossier indiqué.' };
  const f = X.FILES[k]; if (!/\.msi$/i.test(k)) return { code: 1620, why: 'msiexec n\'ouvre que les fichiers .msi.' };
  const quiet = /(^|\s)\/(qn|quiet)\b/i.test(args), nore = /\/norestart\b/i.test(args), P = props(args);
  if (!quiet) return { hang: true, why: 'Sans /qn, une fenêtre s\'ouvre et attend un clic.' };
  if (mode === '/x') { if (f.app === 'comptoir') { if (!p.apps.comptoir) return { code: 1605, why: 'Comptoir n\'est pas installé sur ce poste.' }; delete p.apps.comptoir; p.cfg = {}; p.pend = false; p.find = null; return { code: 0, why: 'Comptoir a été retiré.' }; } if (!p.agent) return { code: 1605, why: 'Pas d\'agent sur ce poste.' }; p.agent = false; delete p.apps.agent; return { code: 0, why: 'Agent retiré.' }; }
  if (f.app === 'agent') { if (!P.SERVER || !P.CA) return { code: 1603, why: 'Propriété SERVER ou CA manquante.' }; if (!/^https:\/\/srv-deploy(\.aurora\.local)?\/fog\/?$/i.test(P.SERVER)) return { code: 1603, why: 'L\'adresse du serveur n\'est pas de la forme https://srv-deploy.aurora.local/fog.' }; if (!fileKey(L, P.CA)) return { code: 1603, why: 'Le fichier du certificat (CA) est introuvable.' }; p.agent = true; p.apps.agent = f.ver; return { code: 0, why: 'Service fog-agent installé et démarré.' }; }
  if (!P.SERVEUR) return { code: 1603, why: 'Propriété SERVEUR absente.' };
  if (!/^(BOUTIQUE|BILLETTERIE)$/i.test(P.SITE || '')) return { code: 1603, why: 'Propriété SITE absente ou inconnue.' };
  p.apps.comptoir = f.ver; p.cfg = { serveur: P.SERVEUR.toLowerCase(), site: P.SITE.toUpperCase() }; p.pend = true; p.find = null;
  return { code: nore ? 3010 : 1641, why: nore ? 'Comptoir est installé. Il faut redémarrer.' : 'Comptoir est installé, et le poste redémarre tout seul.' };
};
X.appReady = (L, id) => { const p = L.pcs[id]; return !!p && p.on && p.scr === 'win' && !!p.apps.comptoir && !p.pend && p.cfg.serveur === 'retrait.aurora.local' && L.w.dns; };

// ===================================================================== amorçage d'un poste
const hostOf = X.hostOf = (L, id) => L.hosts.find(h => h.mac === X.PC[id][2]) || null;
const ACTIVE = ['q', 'c', 'r'];
const live = t => ACTIVE.includes(t.st);
X.live = live; X.imgTask = (L, h) => h && L.tasks.find(t => t.h === h.id && live(t) && t.k !== 'snap');
const toWin = p => { p.scr = p.gen ? 'oobe' : p.os ? 'win' : 'none'; if (p.scr === 'win') p.pend = false; p.win = ''; };
const toDisk = (L, p) => { if (!p.os || p.broken) { p.scr = p.broken ? 'broken' : 'none'; return; } toWin(p); };
X.boot = (L, id, force) => {
  const p = X.pc(L, id); p.on = true; p.out = []; p.win = ''; p.rc = null; const h = hostOf(L, id);
  const via = p.net && (force || p.order[0] === 'net' || !p.os); if (!via || (p.order[0] === 'disk' && !force)) { toDisk(L, p); L.sq++; return; }
  const t = X.imgTask(L, h); if (t) { t.st = 'c'; p.scr = 'fos'; } else if (force || !p.os) { p.scr = 'menu'; p.menu = ''; } else toDisk(L, p);
  L.sq++;
};
const off = p => { p.on = false; p.scr = 'off'; p.out = []; p.win = ''; };

// ===================================================================== tâches du serveur de déploiement
X.KIND = { cap: 'Capturer une image', dep: 'Déployer', multi: 'Multicast', snap: 'Snapin' };
X.STATE = { q: 'En file d’attente', c: 'Enregistrée', r: 'En cours', ok: 'Terminée', ko: 'Échec', x: 'Annulée' };
X.snapsOf = (L, h) => { const out = h.sn.slice(); L.groups.filter(g => g.hosts.includes(h.id)).sort((a, b) => a.name < b.name ? -1 : 1).forEach(g => g.sn.forEach(s => { if (!out.includes(s)) out.push(s); })); return out; };
const need = (list, id, m) => list.find(x => x.id === +id) || err(m);
X.host = (L, id) => need(L.hosts, id, 'Hôte introuvable.'); X.image = (L, id) => need(L.images, id, 'Image introuvable.'); X.snapin = (L, id) => need(L.snapins, id, 'Snapin introuvable.'); X.group = (L, id) => need(L.groups, id, 'Groupe introuvable.');
const addTask = (L, k, h, o = {}) => { const t = Object.assign({ id: L.nx++, k, h: h.id, st: 'q', pct: 0, d: L.day, msg: '', code: null, wait: 0 }, o); L.tasks.unshift(t); return t; };
const doneTask = (L, t, st, msg, code) => { t.st = st; t.msg = msg || ''; if (code != null) t.code = code; L.sq++; };
function finishImage(L, t, h, p) {
  if (t.k === 'cap') {
    const im = X.image(L, h.img);
    if (p.bl) { doneTask(L, t, 'ko', 'Found bitlocker signature in partition /dev/sda3. Please disable BITLOCKER before capturing an image'); off(p); p.why = 'La copie a été refusée : le disque est encore chiffré.'; return; }
    im.cap = { d: L.day, gen: p.gen, agent: p.agent, os: p.os, apps: clone(p.apps), pers: p.pers, sid: p.sid, name: p.name }; h.last = L.day; doneTask(L, t, 'ok', `Image « ${im.name} » capturée.`); off(p); log(L, `Image ${im.name} capturée depuis ${h.name}.`); return;
  }
  const im = X.image(L, t.im), c = im.cap;
  Object.assign(p, { os: c.os, apps: clone(c.apps), agent: c.agent, pers: c.pers, bl: false, gen: false, img: im.name, pend: false, cfg: {}, find: null, broken: im.os !== c.os });
  p.name = c.gen ? (c.agent ? h.name : 'WIN-' + String(48213 + h.id * 713)) : c.name; p.sid = c.gen ? sidOf(L.nx + h.id) : c.sid; p.dom = !!(c.gen && c.agent && h.dom); h.last = L.day;
  doneTask(L, t, 'ok', `Image « ${im.name} » déployée.`); L.rep.unshift({ d: L.day, h: h.name, w: im.name, r: 'ok' }); toDisk(L, p); log(L, `${im.name} déployée sur ${h.name}.`);
  L.tasks.filter(x => x.h === h.id && x.k === 'snap' && live(x)).forEach(x => doneTask(L, x, 'x', 'Annulée par le déploiement de l\'image.'));
  if (p.agent && !t.nosn) X.snapsOf(L, h).forEach(s => addTask(L, 'snap', h, { s }));
}
function runSnapin(L, t, h, p) {
  const s = L.snapins.find(x => x.id === t.s); if (!s) { doneTask(L, t, 'ko', 'Snapin supprimé.'); return; }
  const run = baseName(s.run).toLowerCase(); let r;
  if (run === 'msiexec.exe' && !/^\/(i|x)$/i.test(String(s.ra).trim())) r = { code: 1639, why: 'Il manque /i (installer) ou /x (désinstaller).' };
  else if (run !== 'msiexec.exe') r = !run && /\.exe$/i.test(s.file) ? { hang: true, why: 'L\'installateur attend un clic que personne ne fera.' } : { code: 193, why: 'Un fichier .msi ne s\'exécute pas seul : il faut msiexec.exe.' };
  else r = X.msi(L, X.byMac(L, h.mac), String(s.ra).trim().toLowerCase(), s.file, s.args);
  if (r.hang) { t.wait++; if (t.wait < 3) { t.st = 'r'; t.msg = 'En cours, sans nouvelle du poste…'; return; } doneTask(L, t, 'ko', 'Délai dépassé. ' + r.why); }
  else { const ok = [0, 1707, 3010, 1641].includes(r.code); doneTask(L, t, ok ? 'ok' : 'ko', r.why, r.code); if (r.code === 3010 || r.code === 1641 || s.reboot) { p.pend = false; p.win = ''; t.msg += ' L\'agent a redémarré le poste.'; } if (!ok) p.pend = false; }
  L.rep.unshift({ d: L.day, h: h.name, w: s.name, c: t.code, r: t.st }); log(L, `Snapin « ${s.name} » sur ${h.name} : ${t.code == null ? 'délai dépassé' : 'code ' + t.code}.`);
}
// Un pas de temps. Renvoie vrai si quelque chose a changé.
X.step = (L, k = 1) => {
  const s0 = L.sq; const list = L.tasks.filter(live).slice().reverse(); const busy = {};
  for (const t of list) {
    if (!live(t)) continue; const h = L.hosts.find(x => x.id === t.h); if (!h) { doneTask(L, t, 'x', 'Hôte supprimé.'); continue; } const id = X.byMac(L, h.mac), p = id && L.pcs[id]; if (!p || busy[id]) continue;
    if (t.k !== 'snap') {
      busy[id] = 1;
      if (t.st === 'q') { if (p.on && p.scr === 'win' && p.agent) { X.boot(L, id, true); } else if (p.on && p.scr === 'menu') { t.st = 'c'; p.scr = 'fos'; L.sq++; } continue; }
      if (p.scr !== 'fos') { t.st = 'q'; t.pct = 0; L.sq++; continue; }
      if (t.k === 'multi' && t.pct === 0 && L.tasks.some(o => o.g === t.g && o.k === 'multi' && o.st === 'q')) continue; // on attend tout le monde
      t.st = 'r'; t.pct = Math.min(100, t.pct + 25 * k); L.sq++; if (t.pct >= 100) finishImage(L, t, h, p);
    } else if (p.on && p.scr === 'win' && p.agent) { busy[id] = 1; t.st = 'r'; L.sq++; runSnapin(L, t, h, p); }
  }
  return L.sq !== s0;
};
X.finish = L => { for (let i = 0; i < 400 && X.step(L); i++); return L; };

// ===================================================================== invite de commandes d'un poste (cmd de Windows 11)
const SUB = id => /BIL/.test(id) ? ['10.10.40.', 40] : /BTQ|CAI/.test(id) ? ['10.10.30.', 30] : ['10.10.50.', 50];
X.ipOf = id => SUB(id)[0] + (100 + Object.keys(X.PC).indexOf(id));
const dns = (L, n) => { const b = norm(n).replace(/\.aurora\.local\.?$/, ''); return { 'srv-deploy': '10.10.20.60', 'srv-retrait': '10.10.20.45', 'srv-ad01': '10.10.20.10', 'etiq-btq-01': '10.10.30.60', 'etiq-bil-01': '10.10.40.60', retrait: L.w.dns ? '10.10.20.45' : '' }[b] || ''; };
const fqdn = n => { const b = norm(n); return b.includes('.') ? b : b + '.aurora.local'; };
const isIp = s => /^\d+\.\d+\.\d+\.\d+$/.test(s);
const nope = c => `'${c}' n'est pas reconnu en tant que commande interne\nou externe, un programme exécutable ou un fichier de commandes.`;
const CMDS = X.CMDS = {
  help: ['help', 'la liste des commandes utiles ici'], hostname: ['hostname', 'le nom du poste'], whoami: ['whoami', 'la session ouverte ; whoami /user ajoute l\'identifiant unique'],
  ipconfig: ['ipconfig', 'l\'adresse IP ; ipconfig /all montre aussi l\'adresse MAC et le DNS'], ping: ['ping nom', 'le poste répond-il ?'], nslookup: ['nslookup nom', 'quelle adresse le DNS donne-t-il à ce nom ?'],
  powershell: ['powershell Test-NetConnection nom -Port 443', 'ce port répond-il ?'], curl: ['curl -I https://nom', 'le site web répond-il ?'], dir: ['dir \\\\srv-deploy\\sources', 'les fichiers d\'installation'],
  start: ['start /wait msiexec /i fichier.msi /qn', 'installer sans clic et attendre la fin'], echo: ['echo %errorlevel%', 'le code de retour de la dernière commande'], type: ['type fichier', 'lire un fichier texte, par exemple un journal'],
  'manage-bde': ['manage-bde -status C:', 'le disque est-il chiffré ?'], sysprep: ['C:\\Windows\\System32\\Sysprep\\sysprep.exe /generalize /oobe /shutdown', 'généraliser Windows avant une copie'], shutdown: ['shutdown /r /t 0', 'redémarrer ; /s pour éteindre'], cls: ['cls', 'effacer l\'écran'],
};
const LOGMSI = (f, r) => `=== Journal d'installation : ${f} ===\nMSI (s) : Command Line: ${f}\n${r.code === 1603 ? `Action CustomAction_VerifierProprietes : retour 3.\n${r.why}\nMSI (s) : MainEngineThread is returning 1603` : `${r.why}\nMSI (s) : MainEngineThread is returning ${r.code}`}`;
X.sh = (L, id, line) => {
  const p = X.pc(L, id); const raw = String(line || '').trim(); if (!raw) return { out: '' };
  const T = raw.match(/"[^"]*"|\S+/g) || []; const strip = s => String(s || '').replace(/^"|"$/g, ''); let c = strip(T[0]).toLowerCase(); let a = T.slice(1); const ch = (o, tip) => { L.sq++; return { out: o, tip }; };
  if (c === 'cmd' || c === 'cmd.exe') return { out: 'Microsoft Windows [version 10.0.26200.6899]\n(c) Microsoft Corporation. Tous droits réservés.' };
  if (/[\\/]/.test(c) && /sysprep(\.exe)?$/.test(c)) c = 'sysprep!'; else if (/^sysprep(\.exe)?$/.test(c)) return p.cwd === 'sysprep' ? sysprep(L, p, a, ch) : { out: nope(strip(T[0])), tip: 'Sysprep n\'est pas dans les dossiers où Windows cherche. Donne son chemin complet : C:\\Windows\\System32\\Sysprep\\sysprep.exe' };
  c = c.replace(/\.exe$/, '');
  switch (c) {
    case 'help': case 'aide': return { out: Object.values(CMDS).map(([k, t]) => `${k}\n      ${t}`).join('\n') };
    case 'cls': return { clear: true };
    case 'ver': case 'winver': return { out: `\nMicrosoft Windows [version ${p.os === W10 ? '10.0.19045.6456' : '10.0.26200.6899'}]` };
    case 'hostname': return ch(p.name);
    case 'whoami': { const u = (p.dom ? 'aurora\\' : p.name.toLowerCase() + '\\') + (p.usr || 'technicien'); return /^\/user$/i.test(a[0] || '') ? { out: `\nInformations sur l'utilisateur\n------------------------------\n\nNom d'utilisateur        SID\n======================== ===============================================\n${u.padEnd(24)} ${p.sid}-1001` } : a.length ? { out: 'ERREUR : argument/option non valide.' } : { out: u }; }
    case 'ipconfig': { const [n, v] = SUB(id); const all = /^\/all$/i.test(a[0] || ''); if (a.length && !all) return { out: 'Erreur : commande non reconnue ou incomplète.' }; if (!p.net) return { out: '\nCarte Ethernet Ethernet :\n\n   Statut du média. . . . . . . . . . . . : Média déconnecté' }; return { out: `\nConfiguration IP de Windows\n${all ? `\n   Nom de l'hôte . . . . . . . . . . : ${p.name}\n   Suffixe DNS principal . . . . . . : ${p.dom ? 'aurora.local' : ''}\n` : ''}\nCarte Ethernet Ethernet :\n\n   Suffixe DNS propre à la connexion. . . : aurora.local${all ? `\n   Adresse physique . . . . . . . . . . . : ${X.PC[id][2].replace(/:/g, '-')}\n   DHCP activé. . . . . . . . . . . . . . : Oui` : ''}\n   Adresse IPv4. . . . . . . . . . . . . .: ${X.ipOf(id)}\n   Masque de sous-réseau. . . . . . . . . : 255.255.255.0\n   Passerelle par défaut. . . . . . . . . : 10.10.${v}.1${all ? '\n   Serveurs DNS. . . . . . . . . . . . . .: 10.10.20.10' : ''}` }; }
    case 'nslookup': { if (!a[0]) return { out: 'Serveur par défaut :   srv-ad01.aurora.local\nAddress:  10.10.20.10', tip: 'Ajoute un nom : nslookup retrait.aurora.local' }; const n = strip(a[0]), ip = dns(L, n); const me = 'Serveur :   srv-ad01.aurora.local\nAddress:  10.10.20.10\n\n'; if (/^retrait(\.|$)/i.test(n)) prove(L, id, 'T1', !!ip, ip ? `nslookup : ${fqdn(n)} = ${ip}` : `nslookup : ${fqdn(n)} introuvable (Non-existent domain)`); return ip ? ch(`${me}Nom :    ${fqdn(n)}\nAddress:  ${ip}`) : ch(`${me}*** srv-ad01.aurora.local ne parvient pas à trouver ${n} : Non-existent domain`, 'Le serveur DNS a répondu : « je ne connais pas ce nom ». Il marche, mais il manque un enregistrement.'); }
    case 'ping': { const n = strip(a.find(x => !/^[-/]/.test(x) && !/^\d+$/.test(x))); if (!n) return { out: 'Le nom de l\'hôte cible doit être spécifié.' }; const ip = isIp(n) ? n : dns(L, n); if (/^retrait(\.|$)/i.test(n)) prove(L, id, 'T1', !!ip, ip ? `ping : ${fqdn(n)} = ${ip}` : `ping : ${fqdn(n)} introuvable`); if (!ip) return ch(`La requête Ping n'a pas pu trouver l'hôte ${n}. Vérifiez le nom et essayez à nouveau.`, 'Aucun paquet n\'est parti : le nom n\'a pas été traduit en adresse.'); const ok = ['10.10.20.60', '10.10.20.45', '10.10.20.10', '10.10.30.60', '10.10.40.60'].includes(ip); return ch(`\nEnvoi d'une requête 'ping' sur ${isIp(n) ? n : `${fqdn(n)} [${ip}]`} avec 32 octets de données :\n${Array(4).fill(ok ? `Réponse de ${ip} : octets=32 temps<1ms TTL=${ip === '10.10.20.10' ? 127 : 63}` : 'Délai d\'attente de la demande dépassé.').join('\n')}\n\nStatistiques Ping pour ${ip}:\n    Paquets : envoyés = 4, reçus = ${ok ? 4 : 0}, perdus = ${ok ? 0 : 4} (perte ${ok ? 0 : 100}%),`); }
    case 'powershell': case 'pwsh': case 'test-netconnection': case 'tnc': return tnc(L, id, c.startsWith('p') ? a : [c].concat(a), c, ch);
    case 'curl': { const u = strip(a.find(x => /https?:\/\//.test(x))); if (!u) return { out: 'curl: try \'curl --help\' for more information' }; const n = u.replace(/^https?:\/\//, '').split(/[/:]/)[0], ip = dns(L, n); if (/^retrait/i.test(n) && ip) prove(L, id, 'T2', true, 'curl : HTTP/1.1 200 OK'); return !ip ? { out: `curl: (6) Could not resolve host: ${n}` } : ip === '10.10.20.45' || ip === '10.10.20.60' ? ch('HTTP/1.1 200 OK\nServer: nginx\nContent-Type: text/html; charset=utf-8\nConnection: keep-alive') : { out: `curl: (7) Failed to connect to ${n} port 443 after 2042 ms: Could not connect to server` }; }
    case 'dir': { const w = strip(a[0]).toLowerCase(); if (/srv-deploy\\sources/.test(w)) return { out: ` Répertoire de \\\\srv-deploy\\sources\n\n${Object.keys(L.files).sort().map(f => `${DT.fr(L.day)}  08:12    ${X.FILES[f].s.padStart(8)}  ${f}`).join('\n')}\n               ${Object.keys(L.files).length} fichier(s)` }; if (/desktop|bureau/.test(w)) return { out: ` Répertoire de C:\\Users\\Quentin\\Desktop\n\n${p.pers ? '24/06/2027  07:41             1 204  notes-quentin.txt\n               1 fichier(s)' : '               0 fichier(s)'}` }; if (!w || /^c:\\?$/.test(w)) return { out: ' Répertoire de C:\\\n\n<DIR>  Program Files\n<DIR>  Temp\n<DIR>  Users\n<DIR>  Windows' }; if (/temp/.test(w)) return { out: ` Répertoire de C:\\Temp\n\n${p.lg ? DT.fr(L.day) + '  09:20             4 318  ' + p.lg.n : ''}\n               ${p.lg ? 1 : 0} fichier(s)` }; return { out: 'Fichier introuvable' }; }
    case 'cd': { if (!a.length) return { out: p.cwd === 'sysprep' ? 'C:\\Windows\\System32\\Sysprep' : 'C:\\Users\\technicien' }; if (/sysprep\\?"?$/i.test(a.join(' '))) { p.cwd = 'sysprep'; return ch(''); } if (/^(\\|c:\\|\.\.|c:\\users.*)$/i.test(strip(a[0]))) { p.cwd = ''; return ch(''); } return { out: 'Le chemin d\'accès spécifié est introuvable.' }; }
    case 'del': case 'erase': if (/notes-quentin/i.test(a.join(' ')) && p.pers) { p.pers = false; return ch(''); } return { out: `Impossible de trouver ${strip(a[0]) || 'le fichier'}` };
    case 'type': { const f = baseName(a[0]).toLowerCase(); if (p.lg && f === p.lg.n.toLowerCase()) return { out: p.lg.t }; if (/notes-quentin/.test(f) && p.pers) return { out: 'Appeler le garage. Idées pour la salle serveur…' }; return { out: 'Le fichier spécifié est introuvable.' }; }
    case 'echo': return /%errorlevel%/i.test(raw) ? { out: String(p.rc == null ? 0 : p.rc), tip: p.rc ? `${p.rc} : ${X.CODES[p.rc] || 'code propre au programme'}.` : '' } : { out: raw.slice(5) };
    case 'start': { if (/^\/wait$/i.test(a[0] || '')) return msicmd(L, id, a.slice(1), true, ch); if (/^msiexec/i.test(a[0] || '')) return msicmd(L, id, a, false, ch); return { out: `Le fichier ${strip(a[0]) || ''} est introuvable.` }; }
    case 'msiexec': return msicmd(L, id, T, false, ch);
    case 'manage-bde': { const f = (a[0] || '').toLowerCase(); if (f === '-off') { if (!/^c:$/i.test(a[1] || '')) return { out: 'ERREUR : un nom de volume est attendu, par exemple C:' }; if (!p.bl) return { out: 'Volume C: []\nERREUR : le volume est déjà entièrement déchiffré.' }; p.bl = false; return ch('Chiffrement de lecteur BitLocker : outil de configuration version 10.0.26200\n\nLe déchiffrement est en cours.', 'Sur un vrai disque, le déchiffrement prend du temps. Vérifie toujours avec manage-bde -status C: avant de continuer.'); } if (f === '-status') return ch(`Volume C: [Windows]\n[Volume du système d'exploitation]\n\n    État de la conversion :    ${p.bl ? 'Espace utilisé uniquement chiffré' : 'Intégralement déchiffré'}\n    Pourcentage chiffré :      ${p.bl ? '100,0' : '0,0'}%\n    État de la protection :    ${p.bl ? 'Protection activée' : 'Protection désactivée'}`); return { out: 'Syntaxe : manage-bde -status C:   ou   manage-bde -off C:' }; }
    case 'shutdown': { if (a.some(x => /^\/r$/i.test(x))) { X.boot(L, id); return { out: '', gone: true }; } if (a.some(x => /^\/s$/i.test(x))) { off(p); L.sq++; return { out: '', gone: true }; } return { out: 'Syntaxe : shutdown /r /t 0 (redémarrer) ou shutdown /s /t 0 (éteindre)' }; }
    case 'sysprep!': return sysprep(L, p, a, ch);
    case 'winget': return { out: 'Cette commande n\'est pas utilisée ici : les logiciels d\'Aurora passent par le serveur de déploiement.' };
    default: return { out: nope(strip(T[0])), tip: 'Tape help pour voir les commandes utiles sur ce poste.' };
  }
};
function tnc(L, id, a, c, ch) {
  let t = a.map(x => x.replace(/^["']|["']$/g, '')).join(' ').replace(/^-Command\s+/i, ''); if (c === 'test-netconnection' || c === 'tnc') return { out: nope(c), tip: 'C\'est une commande de PowerShell. Écris powershell devant.' };
  if (!t) return { out: 'Windows PowerShell\nCopyright (C) Microsoft Corporation. Tous droits réservés.', tip: 'Ici, écris la commande à la suite : powershell Test-NetConnection retrait.aurora.local -Port 443' };
  const m = t.match(/^(?:Test-NetConnection|tnc)\s+(?:-ComputerName\s+)?(\S+)(?:\s+-Port\s+(\d+))?$/i); if (!m) return { out: `${t.split(' ')[0]} : Le terme «${t.split(' ')[0]}» n'est pas reconnu comme nom d'applet de commande, fonction, fichier de script ou programme exécutable.` };
  const ip = isIp(m[1]) ? m[1] : dns(L, m[1]), port = +(m[2] || 0); if (!ip) return ch(`AVERTISSEMENT : Name resolution of ${m[1]} failed\n\nComputerName   : ${m[1]}\nRemoteAddress  :\nInterfaceAlias :\nSourceAddress  :\nPingSucceeded  : False`, 'Le nom est inconnu : le test s\'arrête avant même d\'essayer le port.');
  const open = { '10.10.20.45': [443, 22], '10.10.20.60': [443, 80, 445], '10.10.20.10': [53, 389, 445], '10.10.30.60': [9100, 80], '10.10.40.60': [9100, 80] }[ip] || []; const ok = open.includes(port); if (port === 443 && ip === '10.10.20.45' && /^retrait/i.test(m[1])) prove(L, id, 'T2', ok, 'Test-NetConnection, port 443 : TcpTestSucceeded True');
  return ch(`${port && !ok ? `AVERTISSEMENT : TCP connect to (${ip} : ${port}) failed\n\n` : '\n'}ComputerName     : ${m[1]}\nRemoteAddress    : ${ip}\n${port ? `RemotePort       : ${port}\n` : ''}InterfaceAlias   : Ethernet\nSourceAddress    : ${X.ipOf(id)}\n${port ? `TcpTestSucceeded : ${ok ? 'True' : 'False'}` : `PingSucceeded    : ${open.length ? 'True' : 'False'}`}`);
}
function msicmd(L, id, a, wait, ch) {
  const p = L.pcs[id]; if (!/^msiexec(\.exe)?$/i.test(a[0] || '')) return { out: `Le fichier ${a[0] || ''} est introuvable.` };
  const s = a.slice(1); const i = s.findIndex(x => /^\/(i|x)$/i.test(x)); if (i < 0 || !s[i + 1]) { p.rc = 1639; return ch('', 'Une fenêtre d\'aide s\'ouvre. Il faut /i (installer) ou /x (désinstaller), puis le fichier.'); }
  const f = s[i + 1].replace(/"/g, ''); const rest = s.filter((x, k) => k !== i && k !== i + 1).join(' '); let r = X.msi(L, id, s[i].toLowerCase(), f, rest);
  if (!/^\\\\srv-deploy(\.aurora\.local)?\\sources\\/i.test(f) && !r.hang) { r = { code: 1619, why: 'Le fichier n\'est pas dans le dossier courant. Donne le chemin complet : \\\\srv-deploy\\sources\\…' }; }
  const lm = rest.match(/\/l\S*\s+(\S+)/i); if (lm && !r.hang) p.lg = { n: baseName(lm[1]), t: LOGMSI(baseName(f), r) };
  if (r.hang) { p.rc = null; return ch('', 'Une fenêtre d\'assistant s\'est ouverte : « Suivant, Suivant, Terminer ». Acceptable sur un poste, impossible sur trente. Ajoute /qn. (Fenêtre annulée.)'); }
  p.rc = wait ? r.code : 0; if (r.code === 1641) { X.boot(L, id); return { out: '', gone: true }; }
  return ch('', wait ? 'Aucun message : c\'est normal avec /qn. Lis le résultat avec echo %errorlevel%.' : 'L\'invite revient sans attendre la fin : %errorlevel% ne dira rien d\'utile. Ajoute start /wait devant msiexec.');
}
function sysprep(L, p, a, ch) {
  const f = a.map(x => x.toLowerCase().replace(/^-/, '/')); const g = f.includes('/generalize'), o = f.includes('/oobe'); const bad = f.find(x => !['/generalize', '/oobe', '/shutdown', '/reboot', '/quit', '/audit', '/quiet'].includes(x));
  if (bad) return { out: '', tip: `Sysprep ne connaît pas l'option ${bad}. Il affiche sa fenêtre d'aide.` }; if (!a.length) return { out: '', tip: 'La fenêtre « Outil de préparation du système » s\'ouvre. En ligne de commande, on lui donne trois options : /generalize /oobe /shutdown.' };
  if (!o) return { out: '', tip: 'Il manque /oobe : au prochain démarrage, Windows doit se présenter comme neuf.' };
  p.gen = g; if (f.includes('/shutdown')) { off(p); L.sq++; return { out: '', gone: true }; } if (f.includes('/reboot')) { p.scr = 'oobe'; L.sq++; return { out: '', gone: true }; } return ch('', 'Windows est généralisé. Éteins maintenant le poste sans le rallumer : shutdown /s /t 0');
}

// ===================================================================== pilote
X.CRIT = [
  ['Au moins 100 commandes remises avec Comptoir pendant le pilote', true], ['Une commande est retrouvée en moins de 5 secondes', true], ['Les utilisateurs ont l\'air contents', false, 'Un air ne se mesure pas. Que veux-tu compter ?'],
  ['Aucune vente perdue à cause du service', true], ['Moins de 5 appels au centre de services, tous réglés le jour même', true], ['Zéro remarque, sinon on arrête tout', false, 'Un pilote sert à recueillir des remarques. S\'il n\'y en a aucune, on n\'a rien appris.'], ['L\'équipe informatique est satisfaite de son travail', false, 'Celui qui livre ne juge pas son propre travail.'],
];
const PIL_NO = { 'AUR-BTQ-04': 'Presque personne n\'utilise le poste de la réserve : il ne t\'apprendra rien.', 'AUR-BTQ-05': 'Julien est en congé pendant tout le pilote.', 'AUR-BTQ-06': 'Aucun vendeur devant l\'écran de la vitrine : aucun retour.', 'AUR-CAI-01': 'Sonia a refusé que l\'on touche aux caisses pendant les premiers jours de soldes.', 'AUR-CAI-02': 'Sonia a refusé que l\'on touche aux caisses pendant les premiers jours de soldes.' };
X.pilIssues = L => { const o = []; L.pil.pcs.forEach(id => { if (PIL_NO[id]) o.push(`${id} : ${PIL_NO[id]}`); }); if (!L.pil.pcs.includes('AUR-BTQ-01')) o.push('Il manque la personne qui utilisera le plus le service.'); if (!L.pil.pcs.includes('AUR-BTQ-02')) o.push('Il manque quelqu\'un de peu à l\'aise : c\'est lui qui montrera les difficultés.'); if (!L.pil.pcs.includes('AUR-BTQ-03')) o.push('Personne n\'essaiera les droits de responsable.'); const c = L.pil.crit; c.forEach(i => { if (!X.CRIT[i][1]) o.push(`Critère « ${X.CRIT[i][0]} » : ${X.CRIT[i][2]}`); }); if (c.filter(i => X.CRIT[i][1]).length < 4) o.push('Il manque un critère mesurable : usage, vitesse, ventes, appels.'); return o; };
X.pcOk = (L, id, ver, site) => { const p = L.pcs[id]; return X.appReady(L, id) && p.apps.comptoir === ver && p.cfg.site === (site || 'BOUTIQUE') && p.name === id && (CAIS.includes(id) ? !!p.apps.caisse : p.dom); };
X.lastVer = L => L.files['Comptoir-2.4.2.msi'] ? '2.4.2' : '2.4.1';

// ===================================================================== procédure, guide, formation
// étapes : [texte, à garder ?, remarque, contrôles possibles [texte, juste ?]]
X.STEPS = {
  p1: ['Vérifier les prérequis : accord de Sonia, fichiers de l\'utilisateur sauvegardés, version testée', true, '', [['Les trois cases de la liste sont cochées', true], ['Tout a l\'air prêt', false], ['Le poste est allumé', false]]],
  p2: ['Prévenir l\'utilisateur et fermer ses applications', true, '', [['L\'utilisateur a été vu ou appelé, et le poste est libre', true], ['Un courriel a été envoyé la veille', false], ['Rien à contrôler', false]]],
  p3: ['Ajouter l\'hôte au groupe « Boutique » et choisir l\'image WIN11-BOUTIQUE', true, '', [['La fiche de l\'hôte montre la bonne image et le bon groupe', true], ['Le groupe existe', false], ['L\'image est récente', false]]],
  p4: ['Lancer la tâche « Déployer » sur le poste. Attention : le disque est effacé', true, '', [['La tâche apparaît dans « Tâches actives » avec le nom du bon poste', true], ['Le serveur ne signale rien', false], ['Le poste fait du bruit', false]]],
  p5: ['Attendre l\'état « Terminée » et lire le code de retour du snapin', true, '', [['Code 0 ou 3010', true], ['Aucun code affiché', false], ['Code 1603', false]]],
  p6: ['Contrôler le poste : nom, ouverture de Comptoir, étiquette d\'essai', true, '', [['L\'étiquette de CMD-1042 est sortie au comptoir', true], ['Le fond d\'écran s\'affiche', false], ['L\'utilisateur n\'appelle pas', false]]],
  p7: ['Rendre le poste à l\'utilisateur et noter l\'intervention dans GLPI', true, '', [['Le ticket porte le nom du poste, la date et la version', true], ['Le ticket est fermé', false], ['Hugo est prévenu', false]]],
  x1: ['Demander son mot de passe à l\'utilisateur pour tester sa session', false, 'On ne demande jamais un mot de passe. L\'utilisateur ouvre sa session lui-même, ou tu prends un compte d\'essai.', []],
  x2: ['Désactiver le pare-feu du poste pour aller plus vite', false, 'Le déploiement n\'en a pas besoin, et tu laisserais trente postes sans protection.', []],
};
const ORDER = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
X.RB = [ // retour arrière : [champ, titre, choix [texte, juste ?, remarque]]
  ['sig', 'Quand revenir en arrière ?', [['Quand l\'équipe le sent', false, 'À 9 h 50, chacun sentira autre chose. Écris un signal observable.'], ['Une vente est bloquée, ou Comptoir ne s\'ouvre pas 30 minutes avant l\'ouverture', true], ['Au premier message d\'erreur', false, 'Un message se corrige souvent en deux minutes. Vise ce qui bloque le travail.']]],
  ['log', 'Si seul le logiciel pose problème', [['Lancer le snapin « Retirer Comptoir », puis vérifier la caisse', true], ['Réinstaller Windows', false, 'Trop long, et inutile : seul Comptoir est en cause.'], ['Attendre la prochaine version', false, 'En attendant, la boutique ne vend plus.']]],
  ['pos', 'Si le poste ne démarre plus', [['Emporter le poste à l\'atelier et prévenir plus tard', false, 'Le vendeur n\'a plus rien pour travailler.'], ['Rebrancher l\'ancien PC, gardé deux semaines à l\'atelier', true], ['Relancer le déploiement jusqu\'à ce que ça passe', false, 'Sans cause trouvée, tu refais la même erreur.']]],
];
X.procIssues = L => { const P = L.proc, o = []; for (const s of P.steps) if (!X.STEPS[s][1]) o.push(`« ${X.STEPS[s][0]} » : ${X.STEPS[s][2]}`); const miss = ORDER.filter(s => !P.steps.includes(s)); if (miss.length) o.push(`Il manque une étape : ${X.STEPS[miss[0]][0].split(/[ :.]/).slice(0, 4).join(' ')}…`); const k = P.steps.filter(s => ORDER.includes(s)); const bad = k.findIndex((s, i) => i && ORDER.indexOf(s) < ORDER.indexOf(k[i - 1])); if (bad > 0) o.push(`« ${X.STEPS[k[bad]][0].slice(0, 48)}… » arrive trop tard dans la liste.`); for (const s of k) { const c = P.chk[s]; if (c == null || c === '') o.push(`Étape « ${X.STEPS[s][0].slice(0, 40)}… » : comment sait-on qu'elle a réussi ?`); else if (!X.STEPS[s][3][c][1]) o.push(`Étape « ${X.STEPS[s][0].slice(0, 40)}… » : « ${X.STEPS[s][3][c][0]} » ne prouve pas la réussite.`); } for (const [f, t, C] of X.RB) { const v = P.rb[f]; if (v == null || v === '') o.push(`${t} Ce point est vide.`); else if (!C[v][1]) o.push(`${t} ${C[v][2]}`); } if (!P.pnr) o.push('Quelle étape est le point de non-retour ? Celle après laquelle on ne peut plus simplement s\'arrêter.'); else if (P.pnr !== 'p4') o.push('Le point de non-retour est mal placé : à quelle étape perd-on ce qu\'il y avait sur le disque ?'); return o; };
X.GUIDE = [ // [titre, choix [texte, juste ?, réaction de Théo]]
  ['Ouvrir l\'application', [['Lancer le client lourd depuis le poste de travail.', false, '« Le client lourd ? Quel client ? »'], ['Double-clique sur l\'icône orange « Comptoir », en haut à gauche du Bureau.', true], ['Ouvre l\'application.', false, '« D\'accord, mais où est-elle ? »']]],
  ['Trouver une commande', [['Écris le numéro entier, par exemple CMD-1042, puis appuie sur Entrée.', true], ['Saisis l\'identifiant de la commande dans le champ de requête.', false, '« Identifiant ? J\'ai mis mon nom, ça ne marche pas. »'], ['Cherche la commande.', false, '« J\'ai tapé 1042, il ne trouve rien. »']]],
  ['Imprimer l\'étiquette', [['Lance l\'impression sur ETIQ-BTQ-01 via le port 9100.', false, '« Le port de quoi ? »'], ['Imprime l\'étiquette comme d\'habitude.', false, '« D\'habitude, je l\'écris à la main. »'], ['Clique sur « Imprimer l\'étiquette ». Elle sort à gauche du comptoir. Colle-la sur le colis.', true]]],
  ['Remettre le colis', [['Vérifie la pièce d\'identité, donne le colis, puis clique sur « Remise au client ».', true], ['Passe le statut de la commande à l\'état final.', false, '« L\'état final, c\'est lequel ? »'], ['Clique sur « Remise au client », puis va chercher le colis.', false, '« Le client a reçu le courriel avant son colis, il était furieux. »']]],
];
const JARGON = /\b(dns|serveur|port|msi|snapin|client lourd|base de donnees|https?|api|bdd|requete|ad01|protocole)\b/;
X.guideChecks = L => { const h = norm(L.guide.help); return [{ ok: words(L.guide.help) >= 8, t: 'Une ou deux phrases complètes' }, { ok: /4100/.test(h), t: 'Le numéro à appeler' }, { ok: /(message|numero de la commande|cmd|photo|note|lis)/.test(h), t: 'Ce qu\'il faut avoir sous les yeux avant d\'appeler' }, { ok: !!h && !JARGON.test(h), t: 'Aucun mot de technicien' }]; };
X.guideBad = L => X.GUIDE.findIndex((g, i) => { const v = L.guide.l[i]; return v == null || v === '' || !g[1][v][1]; });
X.guideOk = L => X.guideBad(L) < 0 && X.guideChecks(L).every(c => c.ok);
X.SLOTS = { a: ['2027-07-08', 'Jeudi 8 juillet, 8 h 30'], b: ['2027-07-12', 'Lundi 12 juillet, 8 h 30'] };
X.TRAIN = ['sonia', 'marie', 'theo', 'julien'];
X.FMT = [['Envoyer le guide par courriel et demander un accusé de lecture', false, 'Lire n\'est pas savoir faire.'], ['Atelier de 45 minutes : chacun traite deux commandes d\'essai sur un vrai poste', true], ['Une heure de diapositives sur l\'architecture du service', false, 'Les vendeurs n\'ont pas besoin de savoir comment c\'est fait.']];
X.HELP = [['Une personne du service présente en boutique le premier matin', true], ['Marie désignée comme référente pour ses collègues', true], ['Le guide imprimé et posé près de chaque poste', true], ['Une rubrique « Comptoir » au centre de services, poste 4100', true], ['Le numéro personnel de Hugo, joignable le soir', false, 'Hugo a droit à ses soirées, et aucune demande ne serait suivie.'], ['Un questionnaire court, une semaine après', true], ['Le mot de passe administrateur, en cas d\'urgence', false, 'Un droit d\'administrateur donné « au cas où » reste ouvert à tout le monde.']];
X.formIssues = L => { const F = L.form, o = []; const at = k => X.TRAIN.filter(w => F.s[w] === k); X.TRAIN.forEach(w => { if (!F.s[w]) o.push(`${X.who(w)} n'a pas encore de séance.`); }); ['a', 'b'].forEach(k => { if (at(k).length > 2) o.push(`${X.SLOTS[k][1]} : ${at(k).length} personnes. Sonia en veut deux au plus.`); }); if (F.s.julien === 'a') o.push('Julien est en congé le 8 juillet.'); if (F.s.theo === 'b') o.push('Théo est en repos le 12 juillet.'); const f = F.fmt; if (f == null || f === '') o.push('Choisis la forme de la séance.'); else if (!X.FMT[f][1]) o.push(X.FMT[f][2]); F.help.forEach(i => { if (!X.HELP[i][1]) o.push(`« ${X.HELP[i][0]} » : ${X.HELP[i][2]}`); }); if (X.HELP.some((h, i) => h[1] && !F.help.includes(i))) o.push('Après la séance, il manque une aide : le premier matin, tous les jours, ou une semaine plus tard.'); return o; };
X.msgChecks = L => { const m = norm(L.msg.t); return [{ ok: words(L.msg.t) >= 20, t: 'Un vrai message, en trois ou quatre phrases' }, { ok: /comptoir/.test(m), t: 'Le nom de l\'application' }, { ok: /(\b9\b|\b12\b|\b13\b|juillet)/.test(m), t: 'La date' }, { ok: /(cahier|commande|retrait|colis)/.test(m), t: 'Ce qui change dans leur travail' }, { ok: /(enregistr|sauvegard|ferme|eteign|allum|laisse|copie)/.test(m), t: 'Ce qu\'ils doivent faire avant' }, { ok: /4100/.test(m), t: 'Le numéro pour demander de l\'aide' }, { ok: !!m && !JARGON.test(m), t: 'Aucun mot de technicien' }]; };

// ===================================================================== vagues de déploiement
X.VPC = ['AUR-CAI-01', 'AUR-CAI-02', 'AUR-BTQ-04', 'AUR-BTQ-05', 'AUR-BTQ-06'];
X.VS = [['2027-07-09', 'Vendredi 9 juillet'], ['2027-07-10', 'Samedi 10 juillet'], ['2027-07-12', 'Lundi 12 juillet'], ['2027-07-13', 'Mardi 13 juillet'], ['2027-07-14', 'Mercredi 14 juillet']];
X.waves = L => X.VS.map(([d, t]) => ({ d, t, pcs: X.VPC.filter(id => L.vg.s[id] === d) })).filter(w => w.pcs.length);
X.vgIssues = L => { const o = [], W = X.waves(L); X.VPC.forEach(id => { if (!L.vg.s[id]) o.push(`${id} n'a pas de date.`); }); W.forEach((w, i) => { if (w.d === '2027-07-10') o.push('Samedi 10 juillet : Sonia refuse le jour le plus chargé des soldes.'); if (w.d === '2027-07-14') o.push('Mercredi 14 juillet : boutique fermée, personne ne pourra vérifier.'); if (w.pcs.length > 3) o.push(`${w.t} : ${w.pcs.length} postes, trois au plus par matinée.`); if (CAIS.every(c => w.pcs.includes(c))) o.push(`${w.t} : les deux caisses le même matin. Si elles tombent en panne, la boutique ne vend plus.`); if (w.pcs.includes('AUR-BTQ-05') && w.d < '2027-07-12') o.push('AUR-BTQ-05 : Julien rentre le lundi 12.'); if (i === 0 && !w.pcs.some(p => CAIS.includes(p))) o.push('Première vague sans caisse : la seule configuration jamais essayée arriverait en dernier.'); }); return o; };
X.VPRE = [['Les fichiers des utilisateurs et les réglages des caisses sont sauvegardés', true], ['Sonia a donné son accord sur les dates', true], ['La version à installer a réussi ses tests', true], ['Le retour arrière est prêt : snapin « Retirer Comptoir » et anciens PC', true], ['Le compte administrateur de chaque vendeur est créé', false, 'Un vendeur n\'a pas besoin d\'être administrateur pour utiliser Comptoir.']];
X.cur = L => X.waves(L)[L.vg.i] || null;

// ===================================================================== traces et bilan
X.traceOk = (L, n) => { const t = L.tr[n] || {}; return ['f', 'p', 'v'].every(k => words(t[k]) >= 6) && /\b(j'ai|j'|je|mon|ma|mes|moi)\b|\bj'/.test(norm(t.f)); };
X.bilChecks = L => { const b = L.bil; return [{ k: 'faits', ok: words(b.faits) >= 8 && /\d/.test(b.faits), t: 'Faits : ce qui est livré, avec au moins un chiffre' }, { k: 'pb', ok: words(b.pb) >= 8 && /(caisse|ticket|imprim|statisti|dns|2\.4|remise|adresse)/.test(norm(b.pb)), t: 'Problèmes : au moins une anomalie rencontrée et sa réponse' }, { k: 'plus', ok: words(b.plus) >= 6, t: 'La prochaine fois : une amélioration concrète' }]; };

// ===================================================================== opérations
const uniq = (list, name, m) => { if (list.some(x => norm(x.name) === norm(name))) err(m); };
const macOk = m => /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(m);
const chkName = v => { v = String(v || '').trim(); if (!v) err('Donne un nom.'); return v; };
const A = {
  'doc.read': (L, { id }) => { L.read[id] = 1; },
  // ---- cahier de tests
  'cah.set': (L, { t, k, v }) => { L.cah[t] = L.cah[t] || {}; L.cah[t][k] = v; },
  // ---- campagnes
  'tc.exec': (L, { c, t, who }) => { const C = X.CAMP[c]; if (!C.by) err('Ce test s\'exécute sur le poste, dans la console « Postes ».'); if (!who) err('Qui exécute le test ?'); if (!C.by.includes(who)) err('Un test d\'acceptation est exécuté par une personne qui utilisera le service. Toi, tu observes et tu notes.'); if (t === 'T7' && c === 'btq' && who === 'sonia') err('Sonia a le droit de voir les statistiques. Commence par une personne qui ne doit pas entrer.'); const m = X.measure(L, c, t); L.obs[c + t] = { ok: m.ok, txt: m.txt, who, rev: L.rev }; return m; },
  'tc.v': (L, { c, t, v }) => {
    const C = X.CAMP[c]; L.runs[c] = L.runs[c] || {}; const put = (ok, txt) => { L.runs[c][t] = { v, ok, txt, rev: L.rev, d: L.day }; log(L, `${t} : ${{ ok: 'succès', ko: 'échec', blq: 'bloqué' }[v]}.`); };
    if (v === 'blq') { const d = DEPS[t]; const r = d && runOf(L, c, d); if (!r || r.v !== 'ko') err('« Bloqué » veut dire qu\'un autre test, déjà en échec, empêche celui-ci. Ce n\'est pas le cas ici.'); put(false, `Bloqué par ${d}`); return; }
    const p = C.by ? L.obs[c + t] : L.proof[t]; if (!p || p.rev !== L.rev || (C.pc && p.pc !== C.pc)) err(C.by ? 'Fais d\'abord exécuter le test par un utilisateur.' : `Aucune observation récente pour ${t}. Exécute le test sur ${C.pc}, puis reviens noter le résultat.`);
    if (c === 'cor' && p.ver !== '2.4.2') err(`Tu as testé la version ${p.ver || '(aucune)'}. Installe d'abord Comptoir 2.4.2 sur PC-TEST02.`);
    if (c === 'cor' && t === 'T9' && !p.prn) err('Le défaut n\'apparaît qu\'avec une imprimante de tickets. Branche celle de l\'atelier sur PC-TEST02, puis refais la vente.');
    if (p.ok !== (v === 'ok')) err(`Compare l'observation au résultat attendu. Observé : ${p.txt}`); put(p.ok, p.txt);
  },
  'an.add': (L, { t, g, who, rep, ti }) => { const c = Object.keys(L.runs).find(k => (L.runs[k][t] || {}).v === 'ko') || (t === 'T9' && L.vg.alert ? 'cor' : ''); if (!t) err('Quel test a échoué ?'); if (!c) err('Une anomalie part d\'un test en échec. Note d\'abord le résultat du test.'); if (L.an.some(a => a.t === t && a.st !== 'fer')) err('Une anomalie est déjà ouverte pour ce test.'); if (words(ti) < 3) err('Donne un titre qui se comprend tout seul (trois mots au moins).'); if (!g) err('Choisis une gravité.'); if (!who) err('À qui l\'envoies-tu ?'); if (words(rep) < 6) err('Décris comment refaire le problème : où, quoi, ce qu\'on voit (six mots au moins).'); L.an.push({ id: L.nx++, t, ti, g, who, rep, st: 'ouv', d: L.day, ans: '' }); log(L, `Anomalie ouverte : ${ti}.`); },
  'an.set': (L, { id, k, v }) => { const a = L.an.find(x => x.id === +id); if (a.st !== 'ouv') err('Cette anomalie est déjà traitée.'); a[k] = v; },
  'an.fix': (L, { id }) => { const a = L.an.find(x => x.id === +id), f = X.FAULT[a.t]; if (a.st !== 'ouv') err('Déjà envoyée.'); if (!f) err('Personne ne parvient à refaire ce défaut.'); if (a.who !== f.who) err(`${X.who(a.who)} répond : « Ce n'est pas chez moi. » Relis le mémo « Qui répare quoi ? ».`); if (!f.g.includes(a.g)) err('Léa t\'arrête : la gravité ne correspond pas. Peut-on continuer les tests ? Une exigence est-elle manquée ?'); a.st = 'cor'; a.ans = f.r; f.fix(L); L.rev++; log(L, `Correction reçue pour « ${a.ti} ».`); return f.r; },
  'an.close': (L, { id }) => { const a = L.an.find(x => x.id === +id); if (a.st !== 'cor') err('Elle n\'est pas encore corrigée.'); const c = Object.keys(X.CAMP).filter(k => X.CAMP[k].T.includes(a.t)).find(k => { const r = runOf(L, k, a.t); return r && r.v === 'ok' && r.rev === L.rev; }); if (!c) err('Une correction annoncée n\'est pas une correction vérifiée. Refais le test, puis ferme.'); a.st = 'fer'; log(L, `Anomalie fermée : ${a.ti}.`); },
  'rp.set': (L, { k, v }) => { if (L.rap.sent) err('Le rapport est déjà envoyé.'); L.rap[k] = v; },
  'rp.send': L => { const b = X.rapIssues(L); if (b.length) err(b[0]); L.rap.sent = L.day; log(L, 'Rapport de test envoyé à Karim.'); },
  // ---- déploiement : images, hôtes, groupes, snapins, tâches
  'im.new': (L, { name, os, type, path }) => { name = chkName(name); if (/\s/.test(name)) err('Le nom sert aussi de dossier sur le serveur : pas d\'espace. Par exemple WIN11-BOUTIQUE.'); uniq(L.images, name, 'Une image porte déjà ce nom.'); if (!os) err('Quel système contient l\'image ?'); const id = L.nx++; L.images.push({ id, name, path: norm(path || name), os, type: type || 'Single Disk - Resizable', cap: null }); log(L, `Image ${name} créée, encore vide.`); return id; },
  'im.set': (L, { id, k, v }) => { X.image(L, id)[k] = v; },
  'im.del': (L, { id }) => { X.image(L, id); L.images = L.images.filter(i => i.id !== +id); L.hosts.forEach(h => { if (h.img === +id) h.img = 0; }); },
  'ho.new': (L, { name, mac, img, dom }) => { name = chkName(name); mac = String(mac || '').trim().toUpperCase().replace(/-/g, ':'); if (!macOk(mac)) err('Une adresse MAC compte six paires de caractères : BC:24:11:5E:70:31.'); if (!X.byMac(L, mac)) err('Aucune machine d\'Aurora ne porte cette adresse MAC. Relis-la caractère par caractère.'); uniq(L.hosts, name, 'Un hôte porte déjà ce nom.'); if (L.hosts.some(h => h.mac === mac)) err('Cette adresse MAC est déjà enregistrée.'); const id = L.nx++; L.hosts.push({ id, name, mac, img: +img || 0, dom: dom !== false, sn: [], last: '' }); log(L, `Hôte ${name} enregistré.`); return id; },
  'ho.set': (L, { id, k, v }) => { const h = X.host(L, id); if (k === 'name') { v = chkName(v); if (/\s/.test(v) || v.length > 15) err('Un nom de poste Windows a 15 caractères au plus, sans espace.'); if (L.hosts.some(x => x.id !== h.id && norm(x.name) === norm(v))) err('Un hôte porte déjà ce nom.'); } if (k === 'img') v = +v || 0; if (k === 'dom') v = !!v; h[k] = v; const id2 = X.byMac(L, h.mac), p = L.pcs[id2]; if (p && p.agent && p.on && p.scr === 'win') { if (k === 'name') p.name = v; if (k === 'dom') p.dom = v; L.sq++; } },
  'ho.del': (L, { id }) => { const h = X.host(L, id); L.hosts = L.hosts.filter(x => x !== h); L.groups.forEach(g => { g.hosts = g.hosts.filter(x => x !== h.id); }); },
  'ho.sn': (L, { id, s, on }) => { const h = X.host(L, id); h.sn = h.sn.filter(x => x !== +s); if (on) h.sn.push(+s); },
  'gr.new': (L, { name }) => { name = chkName(name); uniq(L.groups, name, 'Un groupe porte déjà ce nom.'); const id = L.nx++; L.groups.push({ id, name, hosts: [], sn: [] }); log(L, `Groupe ${name} créé.`); return id; },
  'gr.del': (L, { id }) => { L.groups = L.groups.filter(g => g.id !== +id); },
  'gr.host': (L, { id, h, on }) => { const g = X.group(L, id); g.hosts = g.hosts.filter(x => x !== +h); if (on) g.hosts.push(+h); },
  'gr.sn': (L, { id, s, on }) => { const g = X.group(L, id); g.sn = g.sn.filter(x => x !== +s); if (on) g.sn.push(+s); },
  'gr.mass': (L, { id, img }) => { const g = X.group(L, id); if (!+img) err('Choisis une image.'); if (!g.hosts.length) err('Ce groupe est vide.'); X.image(L, img); L.hosts.forEach(h => { if (g.hosts.includes(h.id)) h.img = +img; }); log(L, `Image choisie pour les ${g.hosts.length} hôtes du groupe ${g.name}.`); },
  'sn.new': (L, a) => { const name = chkName(a.name); uniq(L.snapins, name, 'Un snapin porte déjà ce nom.'); if (!a.file) err('Choisis le fichier du snapin.'); if (!L.files[a.file]) err('Fichier introuvable.'); const id = L.nx++; L.snapins.push({ id, name, file: a.file, run: a.run || '', ra: a.ra || '', args: a.args || '', reboot: !!a.reboot }); log(L, `Snapin « ${name} » créé.`); return id; },
  'sn.set': (L, { id, k, v }) => { X.snapin(L, id)[k] = v; },
  'sn.del': (L, { id }) => { L.snapins = L.snapins.filter(s => s.id !== +id); [...L.hosts, ...L.groups].forEach(o => { o.sn = o.sn.filter(x => x !== +id); }); },
  'tk.new': (L, { k, h, g, s, wol = true, nosn }) => {
    const H = g ? L.hosts.filter(x => X.group(L, g).hosts.includes(x.id)) : [X.host(L, h)]; if (!H.length) err('Ce groupe est vide.'); if (k === 'cap' && g) err('On capture un seul poste, jamais un groupe.');
    if (k !== 'snap') for (const x of H) { if (!x.img) err(`${x.name} n'a pas d'image. Choisis-la dans sa fiche.`); if (k !== 'cap' && !X.image(L, x.img).cap) err(`L'image « ${X.image(L, x.img).name} » est vide : elle n'a jamais été capturée.`); if (X.imgTask(L, x)) err(`${x.name} a déjà une tâche d'image en attente.`); }
    if (k === 'multi') { if (!g) err('Le multicast s\'adresse à un groupe.'); if (new Set(H.map(x => x.img)).size > 1) err('Multicast impossible : tous les postes doivent recevoir la même image.'); }
    let n = 0; for (const x of H) { const pid = X.byMac(L, x.mac), p = L.pcs[pid]; if (k === 'snap') { const S = s ? [+s] : X.snapsOf(L, x); if (!S.length) err(`Aucun snapin n'est associé à ${x.name}, ni à ses groupes.`); S.forEach(q => { if (!L.tasks.some(t => t.h === x.id && t.s === q && live(t))) { addTask(L, 'snap', x, { s: q }); n++; } }); } else { addTask(L, k, x, { im: x.img, g: g ? +g : 0, nosn: !!nosn }); n++; } if (wol && p && !p.on && p.net) X.boot(L, pid); }
    L.sq++; log(L, `${n} tâche${n > 1 ? 's' : ''} « ${X.KIND[k]} » créée${n > 1 ? 's' : ''}.`); return n;
  },
  'tk.x': (L, { id }) => { const t = L.tasks.find(x => x.id === +id); if (!t || !live(t)) err('Cette tâche est déjà finie.'); const h = X.host(L, t.h), p = L.pcs[X.byMac(L, h.mac)]; if (p && p.scr === 'fos') { if (t.k !== 'cap' && t.pct > 0) { p.os = ''; p.apps = {}; p.agent = false; } off(p); } doneTask(L, t, 'x', 'Annulée à la main.'); },
  // ---- postes
  'pc.on': (L, { id }) => { const p = X.pc(L, id); if (p.on) err('Ce poste est déjà allumé.'); X.boot(L, id); },
  'pc.f12': (L, { id }) => { const p = X.pc(L, id); if (!p.net) err('Le câble réseau est débranché.'); X.boot(L, id, true); },
  'pc.off': (L, { id }) => { const p = X.pc(L, id); const t = X.imgTask(L, hostOf(L, id)); if (t && t.st === 'r') err('Une copie est en cours. Éteindre maintenant laisserait un disque à moitié écrit.'); off(p); L.sq++; },
  'pc.re': (L, { id }) => { X.boot(L, id); },
  'pc.uefi': (L, { id, on }) => { const p = X.pc(L, id); p.on = true; p.scr = on ? 'uefi' : p.scr; L.sq++; },
  'pc.order': (L, { id, v }) => { X.pc(L, id).order = v === 'net' ? ['net', 'disk'] : ['disk', 'net']; log(L, `${id} : ordre de démarrage modifié.`); L.sq++; },
  'pc.menu': (L, { id, v }) => { const p = X.pc(L, id); if (v === 'sub') { p.menu = p.menu ? '' : 'reg'; return; } if (v === 'disk') { toDisk(L, p); L.sq++; return; } if (hostOf(L, id)) err('Cet hôte est déjà enregistré.'); const name = v.name ? chkName(v.name) : X.PC[id][2].replace(/:/g, ''); if (v.name && (/\s/.test(name) || name.length > 15)) err('15 caractères au plus, sans espace.'); A['ho.new'](L, { name, mac: X.PC[id][2], img: 0, dom: true }); off(p); L.sq++; },
  'pc.oobe': (L, { id }) => { const p = X.pc(L, id); p.gen = false; p.scr = 'win'; p.sid = sidOf(L.nx++); L.sq++; },
  'pc.cmd': (L, { id, line }) => { const p = X.pc(L, id); if (p.scr !== 'win') err('Windows n\'est pas démarré sur ce poste.'); const r = X.sh(L, id, line); if (r.clear) p.out = []; else if (!r.gone) { p.out.push({ i: String(line), o: r.out || '', tip: r.tip || '' }); if (p.out.length > 14) p.out.shift(); } return r; },
  'pc.win': (L, { id, w }) => { X.pc(L, id).win = w; },
  'pc.rm': (L, { id }) => { const p = X.pc(L, id); p.pers = false; log(L, `${id} : fichier personnel supprimé.`); },
  'pc.plug': (L, { id }) => { const p = X.pc(L, id); if (CAIS.includes(id)) err('Cette imprimante sert à la vente : ne la débranche pas.'); if (!/TEST/.test(id)) err('L\'imprimante de rechange reste à l\'atelier.'); p.prn = !p.prn; if (p.prn && !p.apps.caisse) p.apps.caisse = '7.3'; L.sq++; },
  'pc.save': (L, { id }) => { if (!CAIS.includes(id)) err('Pas de sauvegarde complète pour ce poste : ses fichiers sont sur le serveur, on redéploie l\'image.'); Object.assign(L.pcs[id], cashPc(id)); L.sq++; log(L, `${id} : sauvegarde restaurée.`); },
  'app.find': (L, { id, q }) => { ready(L, id); const p = L.pcs[id]; q = String(q || '').trim().toUpperCase(); if (!q) err('Écris un numéro de commande.'); const ok = ['CMD-1042', 'BIL-2077'].includes(q); p.find = { q, ok, st: ok ? 'À remettre' : '' }; prove(L, id, 'T5', true, ok ? `${q} trouvée en 2,1 s` : `${q} : commande inconnue`); return p.find; },
  'app.open': (L, { id }) => { ready(L, id); const p = L.pcs[id]; p.log = 1; prove(L, id, 'T4', true, `Comptoir affiche « Bonjour, ${p.usr || 'test.vendeur'} », sans mot de passe`); },
  'app.print': (L, { id }) => { ready(L, id); const p = L.pcs[id]; if (!p.find || !p.find.ok) err('Ouvre d\'abord une commande.'); const site = p.cfg.site === 'BILLETTERIE' ? 'ETIQ-BIL-01' : 'ETIQ-BTQ-01'; if (!L.w.prn) { prove(L, id, 'T3', false, 'Erreur d\'impression : 10.10.30.66:9100 injoignable'); err('Impression impossible : l\'imprimante 10.10.30.66, port 9100, ne répond pas.'); } if (p.prn && p.apps.comptoir === '2.4.1') { prove(L, id, 'T3', false, 'L\'étiquette est sortie sur l\'imprimante de tickets'); return 'L\'étiquette est sortie… sur l\'imprimante de tickets de la caisse.'; } prove(L, id, 'T3', true, `Étiquette de ${p.find.q} sortie sur ${site}`); return `Étiquette de ${p.find.q} imprimée sur ${site}.`; },
  'app.give': (L, { id }) => { ready(L, id); const p = L.pcs[id]; if (!p.find || !p.find.ok) err('Ouvre d\'abord une commande.'); p.find.st = 'Remise'; return 'Commande remise. Un courriel part vers la boîte d\'essai.'; },
  'app.stat': (L, { id }) => { ready(L, id); return L.w.stat; },
  'cash.sell': (L, { id }) => { const p = X.pc(L, id); if (!p.apps.caisse) err('Le logiciel de caisse n\'est pas installé sur ce poste.'); const bad = p.prn && p.apps.comptoir === '2.4.1' && !p.pend; const txt = bad ? 'Vente enregistrée, mais aucun ticket : l\'imprimante sort une étiquette de colis' : p.prn ? 'Vente enregistrée, ticket imprimé' : 'Vente enregistrée, ticket affiché à l\'écran (pas d\'imprimante sur ce poste)'; prove(L, id, 'T9', !bad, txt); p.sale = { ok: !bad, txt }; L.sq++; return p.sale; },
  // ---- pilote et décision
  'pl.pc': (L, { id }) => { if (L.pil.seen) err('Le pilote est terminé.'); const P = L.pil.pcs; if (P.includes(id)) P.splice(P.indexOf(id), 1); else P.push(id); },
  'pl.crit': (L, { i }) => { if (L.pil.seen) err('Trop tard : on fixe les critères avant de voir les résultats, sinon on choisit ceux qui arrangent.'); const C = L.pil.crit; if (C.includes(+i)) C.splice(C.indexOf(+i), 1); else C.push(+i); },
  'pl.run': L => { const b = X.pilIssues(L); if (b.length) err(b[0]); const no = X.PILOT.find(id => !X.pcOk(L, id, '2.4.1')); if (no) err(`${no} n'est pas prêt : image, nom, domaine et Comptoir 2.4.1 doivent être en place.`); L.pil.seen = true; L.day = '2027-07-05'; log(L, 'Pilote terminé : les retours sont arrivés.'); },
  'pl.res': (L, { k, v }) => { L.pil.res[k] = v; },
  'pl.dec': (L, { d }) => { if (!L.pil.seen) err('Laisse d\'abord vivre le pilote.'); if (!X.campOk(L, 'btq')) err('Karim : « Tous les tests d\'acceptation sont-ils réussis, avec la dernière correction ? »'); if (!d) err('Choisis une décision.'); if (d === 'go') err('Karim : « Et le logo coupé dont parle Sonia ? Si on l\'accepte, on l\'écrit. »'); if (d === 'no') err('Karim : « Les critères fixés avant le pilote sont tous remplis. Pour quelle raison arrêter ? »'); const r = L.pil.res; if (!/logo|etiquette/.test(norm(r.t))) err('Quelle est la réserve ? Relis la remarque de Sonia.'); if (r.who !== 'ondalis') err('Qui peut corriger le dessin de l\'étiquette ? Relis « Qui répare quoi ? ».'); if (!r.due || r.due <= L.day) err('Donne une date de correction, après aujourd\'hui.'); L.pil.dec = d; log(L, 'Décision : généralisation, avec une réserve.'); },
  'pv.sign': (L, { c, by }) => { if (!by) err('Qui signe ?'); const ok = c === 'bil' ? 'lina' : 'sonia'; if (by !== ok) err('Le procès-verbal est signé par la personne qui a demandé le service, jamais par celle qui l\'a installé.'); if (!X.campOk(L, c)) err(`${X.who(ok)} attend que tous les tests d'acceptation soient réussis.`); if (c === 'btq' && !L.pil.dec) err('Il manque la décision de Karim, avec la réserve.'); L.pv[c] = { by, d: L.day }; log(L, `Procès-verbal signé par ${X.who(by)}.`); },
  // ---- documents
  'pr.add': (L, { s }) => { if (!L.proc.steps.includes(s)) L.proc.steps.push(s); dirty(L); }, 'pr.del': (L, { s }) => { L.proc.steps = L.proc.steps.filter(x => x !== s); if (L.proc.pnr === s) L.proc.pnr = ''; dirty(L); },
  'pr.mv': (L, { s, dir }) => { const P = L.proc.steps, i = P.indexOf(s), j = i + dir; if (j < 0 || j >= P.length) return; [P[i], P[j]] = [P[j], P[i]]; dirty(L); },
  'pr.chk': (L, { s, v }) => { L.proc.chk[s] = v; dirty(L); }, 'pr.rb': (L, { k, v }) => { L.proc.rb[k] = v; dirty(L); }, 'pr.pnr': (L, { s }) => { L.proc.pnr = s; dirty(L); },
  'pr.pub': L => { const b = X.procIssues(L); if (b.length) err(b[0]); L.proc.hist.push({ v: '1.0', d: L.day, t: 'Première version' }); L.proc.ver = '1.0'; log(L, 'Procédure de déploiement publiée, version 1.0.'); },
  'pr.up': (L, { t }) => { if (!L.proc.ver) err('Publie d\'abord la version 1.0.'); if (words(t) < 5) err('Décris ce qui change, en cinq mots au moins.'); if (L.n === 7 && !/(caisse|ticket|imprim)/.test(norm(t))) err('Qu\'as-tu appris avec la caisse 1 ? C\'est ce contrôle qu\'il faut ajouter.'); if (L.n === 8 && !/(billetterie|site|bil)/.test(norm(t))) err('Qu\'est-ce qui change pour la billetterie ? Écris-le.'); const v = '1.' + L.proc.hist.length; L.proc.hist.push({ v, d: L.day, t }); L.proc.ver = v; log(L, `Procédure mise à jour, version ${v}.`); },
  'gd.set': (L, { i, v }) => { L.guide.l[i] = v; L.guide.test = 0; }, 'gd.help': (L, { v }) => { L.guide.help = v; L.guide.test = 0; },
  'gd.test': L => { const b = X.guideBad(L); if (b >= 0) { const v = L.guide.l[b]; return { ok: false, i: b, t: v == null || v === '' ? 'Théo : « Il n\'y a rien d\'écrit ici. »' : 'Théo : ' + X.GUIDE[b][1][v][2] }; } if (!X.guideChecks(L).every(c => c.ok)) return { ok: false, i: 4, t: 'Théo : « Et si ça ne marche pas, je fais quoi exactement ? »' }; L.guide.test = 1; L.guide.ver = '1.0'; log(L, 'Guide essayé par Théo : réussi sans aide.'); return { ok: true, t: 'Théo : « Commande trouvée, étiquette collée, colis remis. Je n\'ai rien demandé à personne ! »' }; },
  'gd.bil': (L, { k, v }) => { L.guide.bil[k] = v; },
  'fo.s': (L, { w, s }) => { L.form.s[w] = s; }, 'fo.fmt': (L, { v }) => { L.form.fmt = v; }, 'fo.help': (L, { i }) => { const H = L.form.help; if (H.includes(+i)) H.splice(H.indexOf(+i), 1); else H.push(+i); }, 'fo.bil': (L, { w, s }) => { L.form.bil[w] = s; },
  'ms.set': (L, { v }) => { if (L.msg.sent) err('Le message est parti.'); L.msg.t = v; }, 'ms.send': L => { const b = X.msgChecks(L).find(c => !c.ok); if (b) err('Il manque un point : ' + b.t.toLowerCase() + '.'); L.msg.sent = L.day; log(L, 'Message d\'annonce envoyé à la boutique.'); },
  // ---- vagues
  'vg.set': (L, { id, s }) => { if (L.vg.go) err('Le déploiement a commencé. Le planning ne change plus sans l\'accord de Sonia.'); L.vg.s[id] = s; }, 'vg.pre': (L, { i }) => { const P = L.vg.pre; if (P.includes(+i)) P.splice(P.indexOf(+i), 1); else P.push(+i); },
  'vg.go': L => { const b = X.vgIssues(L); if (b.length) err(b[0]); const bad = L.vg.pre.find(i => !X.VPRE[i][1]); if (bad != null) err(X.VPRE[bad][2]); if (X.VPRE.some((p, i) => p[1] && !L.vg.pre.includes(i))) err('La liste de départ n\'est pas complète. On ne commence pas une vague en espérant.'); L.vg.go = true; L.day = X.cur(L).d; log(L, `Vague ${L.vg.i + 1} commencée.`); },
  'vg.chk': L => { const w = X.cur(L); if (!L.vg.go || !w) err('Aucune vague en cours.'); if (L.vg.alert && L.vg.dec !== 'ok') err('Une alerte est ouverte : décide d\'abord de la suite.'); const v = X.lastVer(L); for (const id of w.pcs) { if (CAIS.includes(id) && !L.pcs[id].apps.caisse) err(`${id} : le logiciel de caisse a disparu ! L'image a effacé le disque. Restaure la sauvegarde depuis la console « Postes ».`); if (!X.pcOk(L, id, v)) err(`${id} n'est pas prêt : il doit être allumé, porter son nom, et ouvrir Comptoir ${v}.`); } if (!L.vg.alert && v === '2.4.1' && w.pcs.some(id => CAIS.includes(id))) { L.vg.alert = true; log(L, 'Ticket urgent de Sonia : la caisse 1 n\'imprime plus.'); return { alert: true }; } L.vg.done.push(w.d); log(L, `Vague ${L.vg.i + 1} contrôlée.`); L.vg.i++; const n = X.cur(L); if (n) L.day = n.d; else L.vg.end = L.day; return { next: n && n.t }; },
  'vg.dec': (L, { d }) => { if (!L.vg.alert) err('Tout va bien pour l\'instant.'); if (d === 'suite') err('Sonia : « Mes clients repartent sans ticket ! » Continuer mettrait la caisse 2 dans le même état.'); if (d === 'attendre') err('La boutique ouvre dans 40 minutes, et tu ne sais pas quand Ondalis répondra. Relis le signal de retour arrière de ta procédure.'); L.vg.dec = 'retour'; log(L, 'Décision : arrêt des vagues et retour arrière sur la caisse.'); },
  'vg.back': L => { if (L.vg.dec !== 'retour') err('Décide d\'abord du retour arrière.'); const id = X.cur(L).pcs.find(x => CAIS.includes(x)), p = L.pcs[id]; if (p.apps.comptoir) err(`Comptoir est encore installé sur ${id}. Lance le snapin qui le retire.`); const s = A['cash.sell'](L, { id }); if (!s.ok) err(s.txt); L.vg.back = L.day; log(L, `${id} : retour arrière vérifié, la caisse imprime ses tickets.`); },
  'vg.res': L => { if (!L.vg.back) err('Le retour arrière n\'est pas vérifié.'); if (!X.campOk(L, 'cor')) err('La version 2.4.2 n\'a pas réussi ses trois tests sur PC-TEST02.'); if (!L.snapins.some(s => s.file === 'Comptoir-2.4.2.msi' && s.ra === '/i')) err('Le snapin installe encore l\'ancienne version. Change son fichier.'); L.vg.dec = 'ok'; log(L, 'Les vagues reprennent, avec Comptoir 2.4.2.'); },
  // ---- après la mise en service
  'sat.send': L => { if (!L.pv.bil) err('Attends la fin de la recette : on interroge des gens qui utilisent vraiment le service.'); if (!X.formBilOk(L)) err('Lucas et Aya n\'ont pas encore été formés. Leurs réponses parleraient surtout de cela.'); L.sat.sent = true; L.day = '2027-07-29'; log(L, 'Questionnaire dépouillé : 13 points sur 15.'); },
  'sat.act': (L, { v }) => { L.sat.act = v; },
  'bl.set': (L, { k, v }) => { L.bil[k] = v; }, 'bl.send': L => { if (!L.sat.sent) err('Attends l\'avis des utilisateurs avant de conclure.'); const b = X.bilChecks(L).find(c => !c.ok); if (b) err('À compléter. ' + b.t + '.'); L.bil.sent = L.day; log(L, 'Bilan envoyé à Karim.'); },
  'tr.set': (L, { n, k, v }) => { L.tr[n] = L.tr[n] || {}; L.tr[n][k] = v; },
};
function dirty(L) { if (L.proc.ver === '1.0' && L.n === 6) { L.proc.ver = ''; L.proc.hist = []; } }
function ready(L, id) { const p = X.pc(L, id); if (!p.apps.comptoir) err('Comptoir n\'est pas installé sur ce poste.'); if (p.pend) err('Comptoir attend un redémarrage du poste.'); if (p.cfg.serveur !== 'retrait.aurora.local') err(`Le serveur « ${p.cfg.serveur || '(vide)'} » est introuvable.`); if (!L.w.dns) { prove(L, id, 'T1', false, 'Comptoir : serveur retrait.aurora.local introuvable'); err('Serveur retrait.aurora.local introuvable. Vérifiez votre réseau.'); } }
X.act = (L, op, a = {}) => { const f = A[op]; if (!f) err('Action inconnue : ' + op); const r = f(L, a); L.sq++; return r; };
X.rapIssues = L => { const o = []; if (!X.campOk(L, 'int')) o.push('Tous les tests doivent être réussis après la dernière correction.'); if (L.an.some(a => a.st !== 'fer')) o.push('Une anomalie n\'est pas fermée.'); if (!L.rap.avis) o.push('Donne ton avis : peut-on passer à la suite ?'); else if (L.rap.avis !== 'oui') o.push('Ton avis ne correspond pas aux résultats.'); if (words(L.rap.concl) < 12) o.push('Conclusion trop courte : douze mots au moins, avec ce qui a été corrigé.'); else if (!/(dns|nom|adresse|imprim|etiquette)/.test(norm(L.rap.concl))) o.push('La conclusion ne cite aucune des anomalies corrigées.'); if (!/(ticket|imprimante de caisse|atelier|caisse)/.test(norm(L.rap.lim))) o.push('Écris la limite de ces tests. Que n\'avais-tu pas à l\'atelier ? Relis le message de Hugo.'); return o; };
X.formBilOk = L => L.form.bil.lucas === 'a' && L.form.bil.aya === 'b';
X.GBIL = [['num', 'Exemple de numéro', ['CMD-1042', 'BIL-2077', 'Le numéro du billet papier'], 1], ['prn', 'Où sort l\'étiquette', ['À gauche du comptoir de la boutique', 'Sur l\'imprimante du bureau de Lina', 'Près du guichet 2'], 2]];
X.gbilOk = L => X.GBIL.every(([k, , , a]) => +L.guide.bil[k] === a && L.guide.bil[k] !== '');
X.SAT = [['Rappeler à Aya de faire plus attention', false], ['Ajouter « Annuler une remise » au guide, et le montrer à Aya', true], ['Retirer le bouton « Remise au client »', false]];

// ===================================================================== avis de Léa : ce qu'elle remarquerait en regardant l'écran
X.advice = (L, page) => {
  if (page === 'cahier') return X.cahierIssues(L).map(x => x.t).concat(X.ownOk(L) ? [] : ['Il manque encore un test complet pour E6 : que se passe-t-il quand le serveur ne répond plus ?']);
  if (page === 'pilote') { const o = X.pilIssues(L); return o.length || !L.pil.seen ? o : X.CAMP.btq.T.filter(t => !X.runGood(L, 'btq', t)).map(t => `${t} n'a pas de résultat à jour dans la campagne d'acceptation.`); }
  if (page === 'procedure') return X.procIssues(L);
  if (page === 'accomp') return X.formIssues(L);
  if (page === 'vagues') return X.vgIssues(L);
  if (page === 'rapport') return X.rapIssues(L);
  if (page === 'image') { const p = L.pcs['PC-MODELE'], o = []; if (p.pers) o.push('Les notes de Quentin partiraient sur tous les postes.'); if (!p.agent) o.push('Sans l\'agent, personne ne renommera les copies ni n\'installera Comptoir.'); if (p.bl) o.push('Le disque est encore chiffré : la capture sera refusée.'); if (!p.gen) o.push('La machine n\'est pas généralisée : toutes les copies auraient le même nom et le même identifiant.'); return o; }
  return [];
};

// ===================================================================== états de départ
const BASE = { bureautique: '2024', pdf: '25.1' };
const cashPc = id => mkpc(id, { on: true, scr: 'win', os: W11, order: ['disk', 'net'], agent: true, apps: Object.assign({ agent: '0.1.52', caisse: '7.3' }), prn: true, dom: true, sid: sidOf(id === 'AUR-CAI-01' ? 71 : 72), usr: 'caisse' });
function fresh() {
  const pcs = {};
  pcs['PC-MODELE'] = mkpc('PC-MODELE', { on: true, scr: 'win', os: W11, apps: clone(BASE), bl: true, pers: true, sid: sidOf(3), usr: 'quentin' });
  pcs['PC-TEST01'] = mkpc('PC-TEST01', { on: true, scr: 'win', os: W11, dom: true, apps: Object.assign({ caisse: '7.3', comptoir: '2.4.0' }, BASE), cfg: { serveur: 'retrait.aurora.local', site: 'BOUTIQUE' }, sid: sidOf(5), usr: 'test.vendeur' });
  pcs['PC-TEST02'] = mkpc('PC-TEST02', { usr: 'test.vendeur' });
  return { v: 1, n: 1, sq: 1, rev: 1, nx: 100, day: '2027-06-21', ui: { rec: 'home', dep: 'home', pc: '' }, log: [], read: {}, cah: { own: {} }, runs: {}, obs: {}, proof: {}, an: [], rap: { avis: '', concl: '', lim: '', sent: '' },
    w: { dns: false, prn: false, stat: true }, files: { 'fog-agent-0.1.52-x64.msi': 1, 'ca.cert.pem': 1, 'Comptoir-2.4.0.msi': 1 }, pcs,
    hosts: [], groups: [], images: [{ id: 1, name: 'WIN10-2022', path: 'win10-2022', os: W10, type: 'Single Disk - Resizable', cap: { d: '2022-09-14', gen: true, agent: false, os: W10, apps: { bureautique: '2019' }, pers: false, sid: '', name: 'ANCIEN' } }], snapins: [], tasks: [], rep: [],
    pil: { pcs: [], crit: [], seen: false, dec: '', res: { t: '', who: '', due: '' } }, pv: {}, proc: { steps: ['p4', 'x1', 'p6', 'p3'], chk: {}, rb: {}, pnr: '', ver: '', hist: [] }, guide: { l: {}, help: '', test: 0, ver: '', bil: {} }, form: { s: {}, fmt: '', help: [], bil: {} }, msg: { t: '', sent: '' },
    vg: { s: {}, pre: [], i: 0, go: false, alert: false, dec: '', back: '', done: [], end: '' }, sat: { sent: false, act: '' }, bil: { faits: '', pb: '', plus: '', sent: '' }, tr: {} };
}
X.DAYS = { 1: '2027-06-21', 2: '2027-06-23', 3: '2027-06-24', 4: '2027-06-25', 5: '2027-07-01', 6: '2027-07-06', 7: '2027-07-08', 8: '2027-07-19' };
X.PHASE = { 1: 'Préparer les tests', 2: 'Tester l\'intégration', 3: 'Fabriquer l\'image', 4: 'Emballer le logiciel', 5: 'Pilote et acceptation', 6: 'Documenter et former', 7: 'Déployer par vagues', 8: 'Un second service' };
const USERS = { 'AUR-BTQ-01': 'marie.faure', 'AUR-BTQ-02': 'theo.lambert', 'AUR-BTQ-03': 'sonia.pereira', 'AUR-BTQ-04': 'boutique', 'AUR-BTQ-05': 'julien.petit', 'AUR-BTQ-06': 'vitrine', 'AUR-BIL-01': 'lucas.girard', 'AUR-BIL-02': 'aya.benali', 'AUR-BIL-03': 'accueil.bil', 'AUR-BIL-04': 'lina.caron' };
// ce qui arrive entre deux missions, avant que l'apprenant reprenne la main
const ENTER = {
  5: L => { BTQ.forEach(id => { L.pcs[id] = mkpc(id, { usr: USERS[id] }); L.hosts.push({ id: L.nx++, name: id, mac: X.PC[id][2], img: 0, dom: true, sn: [], last: '' }); }); CAIS.forEach(id => { L.pcs[id] = cashPc(id); L.hosts.push({ id: L.nx++, name: id, mac: X.PC[id][2], img: 0, dom: true, sn: [], last: '' }); }); },
  8: L => { L.images[0].cap.apps = { bureautique: '2019' }; BIL.forEach((id, i) => { L.pcs[id] = mkpc(id, { usr: USERS[id] }); if (i === 2) L.pcs[id].order = ['disk', 'net']; else L.hosts.push({ id: L.nx++, name: X.PC[id][2].replace(/:/g, ''), mac: X.PC[id][2], img: 1, dom: true, sn: [], last: '' }); }); L.pcs['AUR-BIL-03'].on = true; L.pcs['AUR-BIL-03'].scr = 'none'; },
};
X.SOL = {}; // rempli par labs.js : X.SOL[n](L) résout la mission n (sert aussi à préparer les missions suivantes)
X.createLab = spec => {
  const n = (spec && spec.n) || 1, L = fresh();
  for (let k = 1; k <= n; k++) { L.n = k; if (L.day < X.DAYS[k]) L.day = X.DAYS[k]; if (ENTER[k]) ENTER[k](L); if (k < n) X.SOL[k](L); }
  L.tasks = L.tasks.filter(live); L.proof = {}; Object.values(L.pcs).forEach(p => { p.out = []; p.win = ''; p.sale = null; });
  L.log = L.log.slice(0, 12); if (n > 1) log(L, `Nouvelle étape : ${X.PHASE[n].toLowerCase()}.`);
  L.ui = { rec: (spec && spec.route) || 'home', dep: (spec && spec.droute) || 'home', pc: (spec && spec.pc) || (n < 3 ? 'PC-TEST01' : '') }; return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || L.v !== 1) throw new Error('Sauvegarde illisible'); return L; };
X.api = { act: X.act, finish: X.finish };
})(typeof window !== 'undefined' ? window : globalThis);

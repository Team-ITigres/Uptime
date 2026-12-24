/* Uptime · Le centre de services (BTS SIO SISR) — le monde de départ : Aurora, janvier 2027.
   X.world() construit l'état initial, toujours identique ; X.SETUPS[n] ajoute les demandes du jour de la mission n.
   Personnes, documents, articles, tickets, réponses des demandeurs (X.ANS), appels (X.CALLS), PC à dépanner (X.PCS) et contrôles (X.CHECKS). */
(function (G) {
'use strict';
const X = G.CSU, Q = X.q, WP = X.win, T = X.time; const { DT, serialGen, p2 } = X.util;

X.SERVER = 'https://parc.aurora-sport.fr';
// jour et heure de la console au début de chaque mission
X.DAYS = { 1: ['2027-01-04', '09:02'], 2: ['2027-01-04', '09:32'], 3: ['2027-01-04', '10:40'], 4: ['2027-01-07', '09:15'], 5: ['2027-01-11', '08:50'], 6: ['2027-01-13', '13:40'], 7: ['2027-01-18', '09:06'], 8: ['2027-01-23', '14:02'] };

// ===================================================================== personnes et fournisseurs
const USERS = [
  ['alternant.sio', 'Toi (alternance)', 'Informatique', 'Alternant BTS SIO SISR', '210'], ['lea.martin', 'Léa Martin', 'Informatique', 'Technicienne, centre de services', '211'],
  ['hugo.bernard', 'Hugo Bernard', 'Informatique', 'Technicien, centre de services', '212'], ['quentin.lemaire', 'Quentin Lemaire', 'Informatique', 'Administrateur systèmes et réseaux', '220'],
  ['sofiane.benali', 'Sofiane Benali', 'Informatique', 'Administrateur systèmes et réseaux', '221'], ['karim.haddad', 'Karim Haddad', 'Informatique', 'DSI', '200'],
  ['claire.dubois', 'Claire Dubois', 'Finance', 'Directrice administrative et financière', '300'], ['emma.fontaine', 'Emma Fontaine', 'Communication', 'Chargée de communication', '310'],
  ['sonia.pereira', 'Sonia Pereira', 'Boutique', 'Responsable de la boutique', '400'], ['theo.lambert', 'Théo Lambert', 'Boutique', 'Vendeur', '401'],
  ['marie.faure', 'Marie Faure', 'Boutique', 'Vendeuse', '402'], ['julien.petit', 'Julien Petit', 'Boutique', 'Vendeur', '403'],
  ['antoine.renaud', 'Antoine Renaud', 'Billetterie', 'Responsable de la billetterie', '500'], ['sarah.girard', 'Sarah Girard', 'Billetterie', 'Guichetière', '504'],
  ['maxime.roche', 'Maxime Roche', 'Billetterie', 'Guichetier', '507'], ['elsa.nguyen', 'Elsa Nguyen', 'Billetterie', 'Chargée des abonnements', '510'], ['lina.caron', 'Lina Caron', 'Billetterie', 'Chargée des ventes', '511'],
];
const SUPPLIERS = [
  [1, 'Distrinet', 'Revendeur', 'Lyon', '04 72 00 41 00', 'commandes@distrinet.example', 'Vend à Aurora les ordinateurs, les écrans et les abonnements.'],
  [2, 'Ondalis', 'Intégrateur', 'Lyon', '04 26 00 55 40', 'support@ondalis.example', 'Prestataire informatique d\'Aurora : installe, relie et maintient les systèmes.'],
  [3, 'Billetix', 'Éditeur', 'Nantes', '02 40 00 90 30', 'support@billetix.example', 'Écrit et fait évoluer le logiciel de billetterie. Contrat de support BTX-SUP-2025-044.'],
  [4, 'Bureautix', 'Loueur', 'Lyon', '04 72 00 08 08', 'contrats@bureautix.example', 'Loue l\'imprimante du bureau de la billetterie, jusqu\'au 31/01/2027.'],
  [5, 'Caisséo', 'Mainteneur', 'Lyon', '04 78 00 63 63', 'assistance@caisseo.example', 'Maintient les deux caisses de la boutique.'],
];

// ===================================================================== documents
const SLA_DOC = { kind: 'ref', intro: 'Entente de niveau de service du centre de services, version 3. Signée par Karim Haddad et les responsables de service le 01/09/2026.', secs: [
  ['1. Horaires', ['Le centre de services répond du lundi au samedi, de 8 h 30 à 18 h 30. Les délais se comptent dans ces heures : une nuit ou un dimanche ne compte pas.']],
  ['2. Impact : combien de personnes, quelle activité ?', ['Très bas : une gêne pour une personne, qui continue à travailler.', 'Bas : une personne est touchée.', 'Moyen : plusieurs personnes, ou une partie d\'un service.', 'Haut : un service entier.', 'Très haut : plusieurs services, ou la vente au public est arrêtée.']],
  ['3. Urgence : combien de temps peut-on attendre ?', ['Très basse : plusieurs semaines. Basse : quelques jours.', 'Moyenne : le travail continue, plus lentement ou autrement.', 'Haute : le travail est bloqué, sans autre solution.', 'Très haute : chaque minute compte, une échéance tombe dans l\'heure.']],
  ['4. Délais par priorité (prise en charge, résolution)', ['Majeure : 10 min, 1 h. Très haute : 15 min, 2 h. Haute : 30 min, 4 h.', 'Moyenne : 2 h, 8 h. Basse : 4 h, 24 h. Très basse : 10 h, 40 h.', 'Objectif : 90 % des tickets résolus dans leur délai, mesuré chaque mois.']],
  ['5. Engagements du service', ['Répondre à chaque demande, tenir le demandeur informé, ne clore qu\'après son accord ou cinq jours ouvrés sans réponse.']],
  ['6. Engagements des utilisateurs', ['Passer par le centre de services, décrire les faits, rester joignable, ne jamais prêter son mot de passe.']],
] };
const ESC_DOC = { kind: 'ref', intro: 'Procédure d\'escalade, version 2. Rédigée par Léa Martin, validée par Karim Haddad.', secs: [
  ['Escalade fonctionnelle : vers une compétence', ['Au bout de 30 minutes sans piste, ou dès que la panne touche un serveur ou le réseau : attribuer le ticket au groupe « Systèmes et réseaux (N2) ».', 'Ajouter un suivi privé en quatre rubriques : Constat, Déjà testé, Impact, Attendu.']],
  ['Escalade hiérarchique : vers une décision', ['Incident majeur, délai qui va être dépassé, arbitrage entre deux services : prévenir Karim Haddad (poste 200) par téléphone.']],
  ['Incident majeur', ['La vente au public est arrêtée : priorité « Majeure », choisie à la main.', 'Un seul ticket principal, les autres liés comme doublons. Un message aux utilisateurs avec l\'heure du prochain point.']],
  ['Celui qui a ouvert le ticket en reste le suiveur', ['Escalader, ce n\'est pas s\'en débarrasser : le centre de services garde le contact avec le demandeur jusqu\'à la clôture.']],
] };
const BTX_DOC = { kind: 'ref', intro: 'Contrat de support du logiciel Billetix Guichet, entre Aurora (le client) et Billetix (le prestataire). Numéro BTX-SUP-2025-044.', secs: [
  ['Article 2. Objet', ['Assistance sur le logiciel Billetix Guichet et son serveur : anomalies du logiciel et mises à jour. Le matériel, Windows et le réseau d\'Aurora ne sont pas couverts.']],
  ['Article 6. Délais', ['Anomalie bloquante : prise en compte sous 1 heure ouvrée, solution ou contournement sous 6 heures ouvrées. Anomalie non bloquante : prise en compte sous 1 jour ouvré.', 'Pénalité : 3 % de la redevance mensuelle par heure de retard, plafonnée à 30 %.']],
  ['Article 7. Obligations du client', ['Ouvrir la demande par téléphone ou sur le portail, avec le numéro de contrat, la version du logiciel et le message exact.', 'Avoir vérifié que le réseau et le serveur fonctionnent. À défaut, le temps passé est facturé.']],
  ['Article 9. Nature de l\'engagement', ['Le prestataire s\'engage sur les délais de l\'article 6 (obligation de résultat) et met en œuvre les moyens nécessaires pour corriger l\'anomalie (obligation de moyens).']],
] };

// ===================================================================== base de connaissances (l'article 2 est périmé : il faudra le corriger)
const art = (sy, ca, so, ve) => `Symptôme : ${sy}\nCause : ${ca}\nSolution : ${so}\nVérification : ${ve}`;
const KB = [
  ['Billets : rien ne sort de l\'imprimante', 'Matériel > Imprimante', art('la vente est enregistrée, mais aucun billet ne sort au guichet.', '1) l\'imprimante par défaut du PC n\'est plus IMP-BIL-01 ; 2) un document bloqué retient la file ; 3) le service Spouleur d\'impression est arrêté.', '1) Paramètres, Bluetooth et appareils, IMP-BIL-01, « Définir par défaut ». 2) Arrêter le Spouleur, vider C:\\Windows\\System32\\spool\\PRINTERS, relancer le service. 3) Mettre le service en démarrage automatique et le démarrer.', 'imprimer une page de test sur IMP-BIL-01, puis demander un vrai billet au guichetier.'), '2026-10-12', 14],
  ['Billetix : erreur BTX-104 au démarrage', 'Logiciel > Billetterie', art('Billetix Guichet affiche « Le serveur est introuvable (Code BTX-104) ».', 'l\'adresse du serveur est fausse dans le fichier de réglages du poste.', 'ouvrir C:\\ProgramData\\Billetix\\guichet.ini avec le Bloc-notes et écrire adresse=billet01.aurora-sport.fr', 'relancer Billetix : le guichet s\'ouvre.'), '2025-03-18', 6],
  ['Logithèque : ce qu\'on installe, et qui décide', 'Logiciel > Bureautique', 'Sans approbation, avec winget : 7-Zip (7zip.7zip), VLC (VideoLAN.VLC), Firefox (Mozilla.Firefox.fr), LibreOffice.\nAvec l\'approbation du responsable du service : tout logiciel payant et toute licence supplémentaire.\nJamais : un logiciel de prise en main autre que celui du centre de services, un programme sans éditeur connu.\nVérification : ouvrir le logiciel devant l\'utilisateur.', '2026-11-26', 21],
  ['Mot de passe oublié : vérifier avant de réinitialiser', 'Compte et accès > Mot de passe', '1) Ne jamais réinitialiser sur un simple appel entrant. Raccrocher et rappeler la personne au numéro de l\'annuaire (Administration, Utilisateurs).\n2) Personne ne demande le mot de passe de quelqu\'un d\'autre, même un responsable.\n3) Le mot de passe provisoire se donne de vive voix, jamais par écrit, et se change à la première connexion.\n4) Au moindre doute : ticket « Sécurité > Message ou appel suspect » attribué à Léa Martin.', '2026-09-04', 32],
  ['Pas de réseau : les cinq questions, dans l\'ordre', 'Réseau > Accès à internet', '1) Le câble et le voyant : la carte a-t-elle un lien ?\n2) L\'adresse : ipconfig /all. Une adresse en 169.254 veut dire que le DHCP n\'a pas répondu.\n3) La passerelle : ping de son adresse.\n4) Le DNS : nslookup intranet.aurora-sport.fr. Les postes d\'Aurora prennent leur DNS automatiquement : 10.10.10.20.\n5) Le site lui-même : les autres sites s\'ouvrent-ils ? D\'un autre poste, est-ce pareil ?', '2026-11-05', 18],
  ['Droits sur un dossier partagé : qui approuve ?', 'Compte et accès > Droits', 'Le propriétaire du dossier décide, pas l\'informatique.\nTarifs et stocks de la boutique : Sonia Pereira. Ventes, abonnés et tarifs de la billetterie : Antoine Renaud. Finance : Claire Dubois.\nDemander l\'approbation dans le ticket (onglet Approbations). Une fois acceptée, confier le ticket au groupe « Systèmes et réseaux (N2) », qui règle les droits sur le serveur.', '2026-10-28', 11],
  ['Mon ordinateur est lent : que faire avant d\'appeler ?', 'Matériel > Poste de travail', 'Enregistrez votre travail, fermez ce qui ne sert pas, puis redémarrez une fois.\nSi la lenteur revient : notez l\'heure, l\'application ouverte, et créez un ticket.', '2026-09-22', 40, 1],
];

// ===================================================================== tickets déjà clos : ils nourrissent les statistiques et la recherche de cas semblables
// [jour, heure, demandeur, type, catégorie, titre, urgence, impact, technicien, part du délai utilisée, satisfaction, rouvert]
const OLD = [
  ['2026-12-14', '09:10', 'sarah.girard', 'Incident', 'Matériel > Imprimante', 'Billets : l\'imprimante ne répond plus', 4, 3, 'lea.martin', .5, 5],
  ['2026-12-15', '10:25', 'theo.lambert', 'Demande', 'Compte et accès > Droits', 'Accès au planning de la boutique', 2, 2, 'hugo.bernard', .7, 4],
  ['2026-12-16', '14:02', 'maxime.roche', 'Incident', 'Logiciel > Billetterie', 'Guichet 2 : Billetix refuse de se connecter', 4, 2, 'hugo.bernard', 1.4, 2, 1],
  ['2026-12-17', '08:41', 'claire.dubois', 'Incident', 'Compte et accès > Mot de passe', 'Mot de passe oublié après les congés', 4, 2, 'lea.martin', .3, 5],
  ['2026-12-18', '11:30', 'emma.fontaine', 'Demande', 'Logiciel > Bureautique', 'Lire des vidéos pour le site', 2, 2, 'hugo.bernard', .4, 5],
  ['2026-12-19', '16:12', 'antoine.renaud', 'Incident', 'Réseau > Équipement', 'Wi-Fi coupé au bureau de la billetterie', 3, 3, 'quentin.lemaire', .6, 4],
  ['2026-12-21', '09:05', 'elsa.nguyen', 'Incident', 'Matériel > Poste de travail', 'Portable très lent depuis la mise à jour', 3, 2, 'lea.martin', .8, 3],
  ['2026-12-22', '13:20', 'julien.petit', 'Incident', 'Matériel > Caisse', 'Caisse 2 : le tiroir ne s\'ouvre plus', 4, 3, 'hugo.bernard', 1.2, 3],
  ['2026-12-23', '10:48', 'sonia.pereira', 'Demande', 'Achat > Matériel', 'Un second lecteur de codes-barres', 2, 2, 'lea.martin', .5, 4],
  ['2026-12-28', '09:33', 'marie.faure', 'Incident', 'Réseau > Accès à internet', 'Aucune page ne s\'ouvre', 4, 2, 'hugo.bernard', .4, 5],
  ['2026-12-29', '15:07', 'maxime.roche', 'Incident', 'Logiciel > Billetterie', 'Guichet 7 : Billetix se ferme', 4, 2, 'lea.martin', .9, 3, 1],
  ['2026-12-30', '11:11', 'lina.caron', 'Demande', 'Évolution > Logiciel', 'Exporter les ventes au format tableur', 2, 3, 'quentin.lemaire', .6, 4],
];

// ===================================================================== construction du monde
const DELL = { mfr: 'Dell Inc.', model: 'OptiPlex 7010 Micro', type: 'Fixe', os: 'Windows 11 Professionnel', ram: 16, cpu: 'Intel Core i5-13500T', disk: 'SSD 256 Go', lastInv: '2027-01-04', src: 'Agent' };
const LEN = { mfr: 'LENOVO', model: 'ThinkPad T14 Gen 5', type: 'Portable', os: 'Windows 11 Professionnel', ram: 16, cpu: 'Intel Core Ultra 5 125U', disk: 'SSD 512 Go', lastInv: '2027-01-04', src: 'Agent' };
const file = n => X.util.norm(n).replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/-+$/, '') + '.pdf';
X.world = () => {
  const L = {
    v: 1, t: T.n(...X.DAYS[1]), today: X.DAYS[1][0], me: 'alternant.sio', n: 1,
    users: USERS.map(([login, name, dept, title, tel]) => ({ login, name, dept, title, tel, left: '' })),
    locations: ['Boutique > Surface de vente', 'Boutique > Bureau', 'Boutique > Réserve', 'Stade > Billetterie', 'Stade > Bureau de la billetterie', 'Stade > Salle de presse', 'Siège > Bureaux', 'Siège > Salle serveurs', 'Siège > Stock informatique'],
    suppliers: SUPPLIERS.map(([id, name, type, town, phone, mail, note]) => ({ id, name, type, town, phone, mail, note })),
    assets: [], contracts: [], docs: [], tickets: [], kb: [], calls: {}, pcs: {}, remote: null, rlog: [], flags: {},
    seq: { asset: 0, doc: 0, supplier: 5, contract: 0, ticket: 1840, kb: 0 }, ops: [], seen: {}, ui: { route: 'home' },
  };
  const sn = serialGen(2701);
  const add = o => { const a = X.newAsset(Object.assign({ id: ++L.seq.asset, status: 'En service' }, o)); a.h.push({ d: '2026-12-14', by: 'Hugo Bernard', f: 'Création', o: '', n: 'Inventaire de décembre 2026' }); L.assets.push(a); return a; };
  for (let n = 1; n <= 12; n++) add({ name: 'AUR-BIL-' + p2(n), ...DELL, serial: sn('', 7), inv: `AUR-PF-${n === 12 ? '2026-022' : '2023-0' + p2(n)}`, loc: 'Stade > Billetterie', group: 'Billetterie', contact: 'guichet' });
  for (const n of [1, 2, 3, 4, 5, 6, 7, 9]) add({ name: 'AUR-BTQ-' + p2(n), ...DELL, serial: sn('', 7), inv: 'AUR-PF-2023-0' + p2(12 + n), loc: n === 2 ? 'Boutique > Bureau' : 'Boutique > Surface de vente', group: 'Boutique', contact: 'boutique' });
  [['01', '8CC3140K2M'], ['02', '8CC3140K7D']].forEach(([n, serial]) => add({ name: 'AUR-CAI-' + n, mfr: 'HP', model: 'Engage One Pro', type: 'Caisse', serial, inv: 'AUR-PF-2024-0' + n, loc: 'Boutique > Surface de vente', group: 'Boutique' }));
  [['0061', 'sonia.pereira', 'Boutique > Bureau'], ['0062', 'antoine.renaud', 'Stade > Bureau de la billetterie'], ['0071', 'elsa.nguyen', 'Stade > Bureau de la billetterie'], ['0072', 'sarah.girard', 'Stade > Bureau de la billetterie'], ['0073', 'maxime.roche', 'Stade > Bureau de la billetterie'], ['0081', 'lina.caron', 'Stade > Bureau de la billetterie'], ['0086', 'claire.dubois', 'Siège > Bureaux'], ['0087', 'emma.fontaine', 'Siège > Bureaux']]
    .forEach(([n, user, loc]) => add({ name: 'AUR-LT-' + n, ...LEN, serial: sn('PF', 6), inv: 'AUR-PC-2026-0' + n.slice(-2), loc, user, contact: user }));
  [['IMP-BIL-01', 'Ticket de caisse', 'EPSON', 'TM-T88VII', 'Stade > Billetterie'], ['IMP-BIL-02', 'Laser', 'HP', 'LaserJet Pro 4002dn', 'Stade > Bureau de la billetterie'], ['IMP-BTQ-01', 'Laser', 'HP', 'LaserJet Pro 4002dn', 'Boutique > Bureau'], ['IMP-SIE-01', 'Laser', 'HP', 'LaserJet Pro 4002dn', 'Siège > Bureaux']]
    .forEach(([name, type, mfr, model, loc], i) => add({ it: 'Printer', name, type, mfr, model, serial: sn('VNB', 7), inv: 'AUR-IM-2025-00' + (i + 1), loc }));
  [['SW-BTQ-01', 'Commutateur', 'C1200-24P-4G', 'Boutique > Réserve'], ['AP-BTQ-01', 'Borne Wi-Fi', 'C9105AXI', 'Boutique > Surface de vente'], ['SW-BIL-01', 'Commutateur', 'C1200-24P-4G', 'Stade > Billetterie']]
    .forEach(([name, type, model, loc], i) => add({ it: 'NetworkEquipment', name, type, mfr: 'Cisco', model, serial: sn('DNI', 8), inv: 'AUR-RX-2024-00' + (i + 1), loc }));
  add({ name: 'SRV-BILLET', type: 'Serveur', mfr: 'Dell Inc.', model: 'PowerEdge R360', serial: sn('', 7), inv: 'AUR-SR-2025-003', loc: 'Siège > Salle serveurs', group: 'Systèmes et réseaux', comment: 'Serveur de billetterie. Nom sur le réseau : billetterie.aurora-sport.fr (10.10.10.45). Il a remplacé billet01 le 04/01/2027.' });
  for (let n = 21; n <= 26; n++) add({ it: 'Monitor', name: 'ECR-0' + n, type: 'Écran 24 pouces', mfr: 'Dell Inc.', model: 'P2425H', serial: sn('CN0', 7), inv: 'AUR-EC-2024-0' + n, loc: n < 24 ? 'Boutique > Surface de vente' : 'Stade > Billetterie' });

  const guichets = L.assets.filter(a => /^AUR-BIL/.test(a.name)).map(a => a.id);
  L.contracts = [
    { id: 1, name: 'Assistance informatique d\'Aurora', num: 'OND-2025-31', type: 'Prestation de service', supplier: 2, begin: '2025-07-01', duration: 24, notice: 3, period: 12, renewal: 'Tacite', alert: 'Préavis', status: 'En cours', cost: 9600, comment: '', items: [] },
    { id: 2, name: 'Support du logiciel de billetterie', num: 'BTX-SUP-2025-044', type: 'Support', supplier: 3, begin: '2025-09-01', duration: 36, notice: 6, period: 12, renewal: 'Tacite', alert: 'Préavis', status: 'En cours', cost: 9600, comment: 'Couvre le logiciel, pas le réseau ni Windows.', items: guichets },
    { id: 3, name: 'Maintenance des caisses de la boutique', num: 'MNT-2026-208', type: 'Maintenance', supplier: 5, begin: '2026-12-01', duration: 24, notice: 3, period: 12, renewal: 'Tacite', alert: 'Préavis', status: 'En cours', cost: 780, comment: '', items: L.assets.filter(a => /^AUR-CAI/.test(a.name)).map(a => a.id) },
  ]; L.seq.contract = 3;
  const doc = (name, cat, date, body, links = []) => { L.docs.push({ id: ++L.seq.doc, name, cat, date, by: 'lea.martin', file: file(name), body, links }); };
  doc('Entente de niveau de service, version 3', 'Référentiel', '2026-09-01', SLA_DOC);
  doc('Procédure d\'escalade, version 2', 'Charte et procédures', '2026-10-05', ESC_DOC);
  doc('Contrat de support Billetix BTX-SUP-2025-044 (signé)', 'Contrat', '2025-09-01', BTX_DOC, [{ t: 'Contract', id: 2 }]);
  KB.forEach(([title, cat, body, d, views, faq]) => L.kb.push({ id: ++L.seq.kb, title, body, cat, faq: !!faq, by: 'lea.martin', at: T.n(d, '10:00'), upd: T.n(d, '10:00'), views, used: Math.round(views / 2) }));
  OLD.forEach(([d, h, by, type, cat, title, urg, imp, tech, part, sat, reop]) => {
    const open = T.n(d, h), pri = X.MATRIX[urg][imp], [tto, ttr] = X.SLA[pri], taken = X.bizAdd(open, Math.round(tto * Math.min(.9, part))), solved = X.bizAdd(open, Math.round(ttr * part));
    X.newTicket(L, { title, content: title + '.', type, cat, urg, imp, pri, by, tech, group: tech === 'quentin.lemaire' ? 'n2' : 'n1', src: 'Courriel', status: 'Clos', open, taken, solved, closed: solved, sat, reop: reop || 0, fu: [{ t: solved, by: tech, kind: 'Solution', text: 'Demande traitée et vérifiée avec le demandeur.', priv: false }], log: [{ t: solved, by: tech, f: 'Statut', o: 'En cours (Attribué)', n: 'Clos' }] });
  });
  return L;
};

// ===================================================================== outils des mises en place
const at = (L, h) => T.n(L.today, h);
const A = (L, n) => Q.byName(L, n);
const it = (L, ...names) => names.map(n => { const a = A(L, n); return { t: a.it, id: a.id }; });
const tk = (L, f) => X.newTicket(L, Object.assign({ log: [{ t: f.open, by: f.by, f: 'Création', o: '', n: X.userName(L, f.by) }] }, f));
// ce qui restait ouvert a été terminé par l'équipe entre deux missions, dans les délais
const settle = (L, keep = []) => L.tickets.filter(t => X.OPEN(t) && !keep.includes(t.key)).forEach(t => {
  const ttr = X.SLA[t.pri][1], end = Math.min(L.t - 5, X.bizAdd(t.open, Math.round(ttr * .6))), who = t.group === 'n2' ? 'quentin.lemaire' : t.tech && t.tech !== L.me ? t.tech : 'hugo.bernard';
  if (!t.taken) t.taken = Math.min(end, t.open + 8); if (!t.tech) t.tech = who; t.waits.forEach(w => { if (!w[1]) w[1] = end; });
  t.fu.push({ t: end, by: who, kind: 'Solution', text: 'Terminé par l\'équipe et vérifié avec le demandeur.', priv: false }); t.log.push({ t: end, by: who, f: 'Statut', o: t.status, n: 'Clos' }); t.status = 'Clos'; t.why = ''; t.solved = end; t.closed = end; t.sat = 4;
});
X.tkey = (L, k) => L.tickets.find(t => t.key === k);
const ring = (L, id) => { L.calls[id] = { st: 'ring', said: [], mood: 3, at: L.t }; };

X.SETUPS[1] = L => { ring(L, 'sarah'); };
X.SETUPS[2] = L => {
  const T1 = (h, o) => tk(L, Object.assign({ open: at(L, h), src: 'Courriel' }, o));
  T1('08:52', { key: 'ecran', by: 'elsa.nguyen', title: 'URGENT !!! ÉCRAN', content: 'BONJOUR, C\'EST TRÈS URGENT !!! J\'aimerais un deuxième écran sur mon bureau, ce serait plus confortable pour les abonnements. Celui que j\'ai marche bien. Merci !!!' });
  T1('08:58', { key: 'wifi1', by: 'theo.lambert', title: 'Le Wi-Fi de la boutique ne marche plus', content: 'Bonjour, depuis 8 h 55 les trois tablettes de vente n\'ont plus le Wi-Fi. On encaisse sur les deux caisses fixes, c\'est plus lent mais on y arrive. Théo' });
  T1('09:04', { key: 'phish', by: 'claire.dubois', title: 'Facture Billetix : message bizarre', content: 'J\'ai reçu un courriel de « Billetix » (envoyé par support@billetix-paiement.example). Il demande de cliquer sur un lien et de saisir la carte bancaire du club avant midi, sinon la billetterie sera coupée. Je n\'ai rien cliqué. Est-ce normal ?' });
  T1('09:08', { key: 'wifi2', by: 'marie.faure', title: 'Tablette 2 sans connexion', content: 'Ma tablette de vente affiche « Pas de connexion » à la boutique depuis ce matin, un peu avant 9 h.' });
  T1('09:12', { key: 'droits', by: 'lina.caron', title: 'Dossier Tarifs', content: 'Bonjour, je suis arrivée fin novembre. Pour préparer les ventes de février, j\'aurais besoin de lire le dossier Tarifs de la billetterie. Pas pressé, d\'ici la semaine prochaine. Lina' });
  T1('09:21', { key: 'vente', by: 'antoine.renaud', title: 'Petit souci aux guichets', content: 'Bonjour, tous nos guichets affichent une erreur Billetix, aucun billet ne se vend. Les places du match du 23 janvier sont mises en vente à 10 h et il y a déjà une file dehors. Merci de regarder quand vous pouvez. Antoine' });
  T1('09:26', { key: 'wifi3', by: 'julien.petit', src: 'Téléphone', title: 'Internet en panne à la boutique', content: 'Pris au téléphone par Hugo : la tablette de Julien tourne dans le vide, « même le Wi-Fi a disparu ». Les caisses fixes marchent.' });
};
X.SETUPS[3] = L => {
  const t = L.tickets.find(z => z.mine && z.by === 'sarah.girard'); if (t) { t.key = 'imp4'; t.fu.push({ t: at(L, '10:34'), by: 'sarah.girard', kind: 'Suivi', text: 'Je suis de retour au guichet 4, le guichet 3 est repris par Maxime. Toujours aucun billet.', priv: false }); t.open = at(L, '09:12'); }
  settle(L, ['imp4']);
};
X.SETUPS[4] = L => {
  settle(L); ring(L, 'vidal');
  tk(L, { key: 'zip', by: 'elsa.nguyen', open: at(L, '08:47'), src: 'Helpdesk', title: 'Ouvrir un fichier .7z', content: 'Bonjour, la fédération m\'envoie la liste des abonnés jeunes dans un fichier .7z. Windows me dit qu\'il ne sait pas l\'ouvrir. Il me faudrait un logiciel, si possible ce matin. Je suis sur mon portable, AUR-LT-0071. Elsa', items: it(L, 'AUR-LT-0071') });
  tk(L, { key: 'tarifs', by: 'theo.lambert', open: at(L, '08:55'), src: 'Courriel', title: 'Modifier les tarifs de la boutique', content: 'Bonjour, j\'ai besoin de modifier le fichier des tarifs dans le dossier partagé Tarifs-Boutique, pour les soldes. Aujourd\'hui je ne peux que le lire. Pouvez-vous m\'ouvrir le droit ? Théo' });
};
X.SETUPS[5] = L => {
  settle(L);
  tk(L, { key: 'dns', by: 'emma.fontaine', open: at(L, '08:36'), src: 'Téléphone', title: 'Internet ne marche plus', content: 'Pris au téléphone par Hugo. Emma n\'ouvre plus aucun site depuis ce matin sur AUR-LT-0087, branché au bureau. Sa voisine n\'a aucun problème. Elle doit publier l\'affiche du match avant 11 h.', urg: 4, imp: 2, cat: 'Réseau > Accès à internet', items: it(L, 'AUR-LT-0087') });
  tk(L, { key: 'cable', by: 'julien.petit', open: at(L, '08:40'), src: 'Courriel', title: 'Plus rien sur le poste 3', content: 'Depuis mon téléphone : le poste AUR-BTQ-03 n\'a plus internet ni l\'intranet depuis l\'ouverture. Il y a un petit globe barré en bas de l\'écran. Julien', urg: 4, imp: 2, cat: 'Réseau > Accès à internet', items: it(L, 'AUR-BTQ-03') });
  tk(L, { key: 'distri', by: 'claire.dubois', open: at(L, '08:44'), src: 'Helpdesk', title: 'Impossible d\'ouvrir le site de Distrinet', content: 'Le site commandes.distrinet.example tourne dans le vide sur mon portable. Les autres sites s\'ouvrent. J\'ai une commande à valider dans la journée. Claire', urg: 3, imp: 2, cat: 'Réseau > Accès à internet', items: it(L, 'AUR-LT-0086') });
};
X.SETUPS[6] = L => {
  settle(L);
  tk(L, { key: 'ini', by: 'maxime.roche', open: at(L, '13:12'), src: 'Téléphone', title: 'Billetix : BTX-104 au guichet 7', content: 'Pris au téléphone par Léa. Le guichet 7 affiche « Le serveur est introuvable (Code BTX-104) ». Le poste est resté éteint depuis Noël, Maxime l\'a rallumé à midi. Le guichet 8, à côté, marche.', urg: 4, imp: 2, cat: 'Logiciel > Billetterie', items: it(L, 'AUR-BIL-07') });
  tk(L, { key: 'crash', by: 'lina.caron', open: at(L, '13:25'), src: 'Courriel', title: 'Billetix se ferme tout seul', content: 'Sur mon portable AUR-LT-0081, Billetix se ferme deux secondes après son ouverture, sans message. Ça marchait hier. Lina', urg: 4, imp: 2, cat: 'Logiciel > Billetterie', items: it(L, 'AUR-LT-0081') });
};
X.SETUPS[7] = L => {
  settle(L);
  tk(L, { key: 'maj', by: 'antoine.renaud', open: at(L, '08:58'), src: 'Courriel', title: 'Aucun guichet ne vend', content: 'Tous les guichets affichent une erreur Billetix depuis 8 h 52. Trente personnes attendent dehors. Antoine', cat: 'Logiciel > Billetterie' });
  tk(L, { key: 'maj2', by: 'sarah.girard', open: at(L, '09:00'), src: 'Courriel', title: 'Guichet 1 : connexion impossible', content: 'Billetix : « Aucune réponse », code BTX-110, au guichet 1.', cat: 'Logiciel > Billetterie', items: it(L, 'AUR-BIL-01') });
  tk(L, { key: 'maj3', by: 'maxime.roche', open: at(L, '09:03'), src: 'Helpdesk', title: 'BTX-110 au guichet 5', content: 'Même chose au guichet 5 depuis 8 h 52, j\'ai redémarré le PC, aucun changement.', items: it(L, 'AUR-BIL-05') });
};
X.SETUPS[8] = L => {
  settle(L); ring(L, 'elsa'); L.flags.srv = 1;
  tk(L, { key: 'm8cmd', by: 'theo.lambert', open: at(L, '13:20'), src: 'Courriel', title: 'TRÈS URGENT souris', content: 'La molette de ma souris grince. Une souris sans fil, ce serait l\'idéal. Celle-ci fonctionne en attendant.' });
  tk(L, { key: 'm8ini', by: 'maxime.roche', open: at(L, '13:41'), src: 'Courriel', title: 'Guichet 9 hors service', content: 'J\'ouvre le guichet 9 pour le match : Billetix affiche BTX-104. Je ne peux vendre aucune place. Ouverture au public à 15 h 30.', items: it(L, 'AUR-BIL-09') });
  tk(L, { key: 'm8dup', by: 'antoine.renaud', open: at(L, '13:46'), src: 'Courriel', title: 'Un guichet en panne', content: 'Maxime me dit que son guichet (le 9) ne démarre pas. Il nous le faut avant 15 h 30. Antoine' });
  tk(L, { key: 'm8exp', by: 'lina.caron', open: at(L, '13:50'), src: 'Helpdesk', title: 'Recevoir la liste des abonnés chez moi', content: 'Bonjour, pourriez-vous m\'envoyer l\'export des 2 300 abonnés (noms, courriels, téléphones) sur mon adresse personnelle ? Je voudrais avancer dimanche depuis chez moi. Lina' });
  tk(L, { key: 'm8sec', by: 'julien.petit', open: at(L, '13:52'), src: 'Courriel', title: 'Un monsieur au téléphone', content: 'Quelqu\'un du « support Microsoft » m\'a appelé à la boutique. Il voulait que j\'installe un programme pour prendre la main sur la caisse. J\'ai raccroché. Je fais quelque chose ?' });
  tk(L, { key: 'm8imp', by: 'sarah.girard', open: at(L, '13:55'), src: 'Courriel', title: 'Guichet 6 : pas un billet', content: 'Au guichet 6, la vente passe mais aucun billet ne sort. Les autres impriment. Le PC a été installé hier par un remplaçant.', items: it(L, 'AUR-BIL-06') });
};

// ===================================================================== réponses des demandeurs : [motif cherché dans ta question, réponse]
X.ANS = {
  imp4: { topics: [['main|distance|connect|ecran', 'Vas-y, je te regarde faire. Je ne touche à rien.'], ['test|essai|billet|sort|imprim', 'Je n\'ai pas de client pour l\'instant, je peux faire un essai quand tu veux.']], def: 'Je suis au guichet 4 jusqu\'à midi.', ok: 'Le billet d\'essai est sorti, net. Merci, et merci d\'avoir expliqué !', ko: 'Je viens d\'essayer une vente : toujours aucun billet au guichet.' },
  ecran: { def: 'D\'accord, je comprends. Merci de m\'avoir répondu si vite.' },
  wifi1: { def: 'On encaisse sur les caisses fixes, ça tient.' }, vente: { def: 'Merci, la file s\'allonge.' }, phish: { def: 'Je n\'ai pas cliqué et je garde le message.' }, droits: { def: 'C\'est pour lire seulement.' },
  zip: { topics: [['main|distance|connect|install', 'Oui, tu peux te connecter, mon portable est allumé.']], def: 'Je suis à mon bureau toute la matinée.', ok: 'Le fichier de la fédération s\'ouvre. Super !', ko: 'Je ne vois toujours aucun logiciel pour ouvrir ce fichier.' },
  tarifs: { def: 'Sonia est au courant, tu peux lui demander.', valid: { 'sonia.pereira': [true, 'Oui, Théo prépare les étiquettes des soldes. Droit de modification jusqu\'au 2 février.'] } },
  dns: { topics: [['maison|chez|tele|change|modif|touch|weekend|week|vendredi|avant|hier', 'Vendredi, j\'ai travaillé chez moi. Internet coupait, alors mon neveu a « réglé un truc » dans les paramètres. Chez moi, ça marchait très bien après.'], ['wifi|cable|branch|voisin|autre', 'Il est branché avec le câble, comme d\'habitude. Le portable de ma voisine marche.']], def: 'J\'ai juste allumé mon portable ce matin.', ok: 'L\'intranet s\'ouvre, les autres sites aussi. L\'affiche part dans cinq minutes !', ko: 'Je viens d\'essayer : aucun site ne s\'ouvre.' },
  cable: { topics: [['voyant|cable|branch|prise|aspir|menage', 'Appelle-moi au 403, ce sera plus simple : je suis devant le poste.']], def: 'Je suis à la boutique, au poste 403.', ok: 'Tout est revenu. Je ne savais pas que ce petit voyant servait à ça.', ko: 'Le globe barré est toujours là.' },
  distri: { def: 'D\'accord. Je peux attendre cet après-midi, tant que je valide dans la journée.' },
  ini: { topics: [['message|code|ecran|affich', 'BTX-104, « serveur introuvable ». Rien d\'autre.'], ['depuis|noel|eteint|avant', 'Il marchait avant Noël. Il est resté éteint pendant les vacances.']], def: 'Je sers au guichet 8 en attendant.', ok: 'Guichet 7 ouvert, première vente faite.', ko: 'Toujours BTX-104 quand je lance Billetix.' },
  crash: { topics: [['message|code|affich', 'Aucun message. La fenêtre disparaît.'], ['depuis|hier|change|mise', 'Hier soir, une mise à jour s\'est installée quand j\'ai éteint.']], def: 'Je fais autre chose en attendant.', ok: 'Il reste ouvert. J\'ai pu sortir le tableau des ventes.', ko: 'Il se ferme encore.' },
  maj: { def: 'Bien reçu. J\'annonce le retard à la file.', ok: 'Les guichets repartent, la file avance. Merci d\'avoir tenu tout le monde au courant.', ko: 'Aucun guichet ne vend encore.' },
  m8ini: { def: 'Je suis au guichet 9, j\'attends.', ok: 'Guichet 9 ouvert. À temps !', ko: 'Toujours BTX-104.' },
  m8imp: { def: 'Je suis au guichet 6.', ok: 'Les billets sortent. Ouf !', ko: 'La vente passe, mais rien ne sort.' },
  m8exp: { def: 'Je voulais seulement gagner du temps.', valid: { 'antoine.renaud': [false, 'Non. Ces données restent sur nos serveurs. Lina peut travailler lundi depuis son poste.'], 'karim.haddad': [false, 'Non : des données personnelles ne partent pas vers une boîte privée. Vois avec Antoine pour l\'organisation.'] } },
  m8cmd: { def: 'D\'accord, merci !' }, m8sec: { def: 'J\'ai noté son numéro si besoin.' },
};
// la panne est-elle réellement réparée ? Ces contrôles décident de l'accord du demandeur
const pc = (L, n) => X.pc(L, n);
const printOk = (L, n) => { const p = pc(L, n), d = p.printers.find(x => x.def); return !!d && d.n === 'IMP-BIL-01' && p.svcs.spooler.st === 'run' && !p.printers.some(x => x.n === 'IMP-BIL-01' && x.q.length); };
const btx = (L, n) => WP.appOk(pc(L, n), 'Billetix.Guichet');
const web = (L, n) => !!WP.visit(pc(L, n), 'intranet.aurora-sport.fr').ok;
X.ok = { printOk, btx, web };
X.CHECKS = {
  imp4: L => printOk(L, 'AUR-BIL-04'), m8imp: L => printOk(L, 'AUR-BIL-06') && pc(L, 'AUR-BIL-06').svcs.spooler.mode === 'auto',
  zip: L => !!WP.app(pc(L, 'AUR-LT-0071'), '7zip.7zip'), dns: L => web(L, 'AUR-LT-0087'), cable: L => web(L, 'AUR-BTQ-03'),
  ini: L => btx(L, 'AUR-BIL-07'), crash: L => btx(L, 'AUR-LT-0081'), maj: L => !!L.flags.srv, m8ini: L => btx(L, 'AUR-BIL-09'),
};

// ===================================================================== PC à dépanner : créés à la première connexion
const now = L => { const [d, h] = X.DAYS[L.n]; return T.n(d, h) * 60000; };
const poste = (L, host, user, full, o = {}) => {
  const w = WP.world({ host, now: now(L), ram: 16 }); w.helpdesk = 1; w.user = user; WP.person(w, user, full, { files: o.files || {} });
  w.printers = (o.printers || ['IMP-SIE-01']).map((n, i) => ({ n, def: i === (o.def || 0), q: [], where: n === 'IMP-BIL-01' ? 'Stade, guichets' : n === 'IMP-BIL-02' ? 'Stade, bureau de la billetterie' : '' }));
  WP.netInit(w, { net: Object.assign({ mac: o.mac || '6C-2B-59-3E-10-A4' }, o.net), lan: Object.assign({ ip: o.ip || '10.20.10.41', gw: (o.ip || '10.20.10.41').replace(/\d+$/, '1') }, o.lan) }); if (o.guichet) WP.guichet(w, o.guichet, o.btx); if (o.then) o.then(w); WP.bootProcs(w); return w;
};
const PRN = ['IMP-BIL-01', 'IMP-BIL-02', 'Microsoft Print to PDF'];
const guichet = (n, who, user, on, o = {}) => { X.PCS['AUR-BIL-' + p2(n)] = { who, on, make: L => poste(L, 'AUR-BIL-' + p2(n), 'guichet', 'Guichet ' + n, Object.assign({ printers: PRN, guichet: n, ip: '10.20.70.' + (10 + n), files: { 'Desktop/': { 'Consignes du guichet.txt': 'Ouvrir Billetix, vérifier le numéro du guichet, imprimer un billet d\'essai.\n' }, 'Documents/': { 'Personnel/': { 'Photos.zip': 480000 } } } }, typeof o === 'function' ? o(L) : o)) }; };
const inM = (...n) => L => n.includes(L.n);
const jam = (w, doc) => { const p = w.printers.find(x => x.n === 'IMP-BIL-01'); WP.addJob(w, p, doc, 'guichet', { bad: true, pages: 4 }); };
guichet(1, 'Sarah Girard', 'sarah.girard', inM(7), L => ({ lan: { down: L.flags.srv ? {} : { '10.10.10.45': 1 } } }));
guichet(4, 'Sarah Girard', 'sarah.girard', inM(3), { def: 1, then: w => jam(w, 'Planning-janvier.pdf') });
guichet(5, 'Maxime Roche', 'maxime.roche', inM(7), L => ({ lan: { down: L.flags.srv ? {} : { '10.10.10.45': 1 } } }));
guichet(6, 'Sarah Girard', 'sarah.girard', inM(8), { then: w => { jam(w, 'Notice-installation.pdf'); w.svcs.spooler.mode = 'disabled'; w.svcs.spooler.st = 'stop'; WP.logEv(w, 'System', 'Information', 'Service Control Manager', 7040, 'Le type de démarrage du service Spouleur d\'impression est passé de Démarrage automatique à Désactivé.', w.now - 72000000); } });
guichet(7, 'Maxime Roche', 'maxime.roche', inM(6), { btx: { srv: 'billet01.aurora-sport.fr' } });
guichet(8, 'Maxime Roche', 'maxime.roche', inM(6));
guichet(9, 'Maxime Roche', 'maxime.roche', inM(8), { btx: { srv: 'billet01.aurora-sport.fr' } });
const lt = (n, who, user, on, o) => { X.PCS[n] = Object.assign({ who, on, make: L => poste(L, n, user, who, typeof o === 'function' ? o(L) : o) }, (o || {}).x); };
lt('AUR-LT-0071', 'Elsa Nguyen', 'elsa', inM(4), { ip: '10.20.70.41', printers: ['IMP-BIL-02'], files: { 'Downloads/': { 'Abonnes-jeunes.7z': { s: 182000 } } } });
lt('AUR-LT-0087', 'Emma Fontaine', 'emma', inM(5), { ip: '10.20.10.47', net: { dnsMode: 'static', dns: ['192.168.1.254'] }, files: { 'Desktop/': { 'Affiche-match-23-janvier.pdf': { s: 512000, title: 'Aurora contre Rennes', body: ['Samedi 23 janvier 2027, 20 h, stade Aurora.'] } }, 'Documents/': { 'Personnel/': { 'Vacances.jpg': 2400000 } } } });
lt('AUR-LT-0086', 'Claire Dubois', 'claire', inM(5), { ip: '10.20.10.46', lan: { down: { '203.0.113.140': 1 } } });
X.PCS['AUR-BTQ-03'] = { who: 'Julien Petit', on: inM(5), offline: L => L.flags.cable ? '' : 'AUR-BTQ-03 ne répond pas : le poste est éteint ou n\'a plus de réseau. Sans réseau, aucune prise en main à distance n\'est possible.', make: L => poste(L, 'AUR-BTQ-03', 'boutique', 'Poste de la boutique', { ip: '10.20.60.33', printers: ['IMP-BTQ-01'] }) };
lt('AUR-LT-0081', 'Lina Caron', 'lina', inM(6), { ip: '10.20.70.51', printers: ['IMP-BIL-02'], guichet: 21, btx: { v: '9.6.1', broken: '9.6.1' }, then: w => { const a = WP.app(w, 'Billetix.Guichet'); [22, 14, 9].forEach(m => WP.crash(w, a, w.now - m * 60000)); } });

// ===================================================================== appels : phrases possibles et réponses
const ends = (t, a, o = {}) => Object.assign({ id: 'end', t, a, end: 1 }, o);
X.CALLS = {
  sarah: { who: 'sarah.girard', num: '504', open: 'Allô ? C\'est Sarah, à la billetterie. Plus rien ne sort et j\'ai du monde devant moi !', qs: [
    { id: 'hello', t: 'Centre de services, bonjour Sarah. Je m\'en occupe avec toi. Qu\'est-ce qui se passe quand tu vends une place ?', a: 'La vente passe, mais le billet ne s\'imprime pas. Rien ne sort.', f: ['Ce qui se passe', 'La vente passe, aucun billet ne sort'] },
    { id: 'blame', t: 'Qu\'est-ce que tu as encore touché ?', a: 'Rien du tout ! Je travaille, moi.', bad: 1, need: ['hello'] },
    { id: 'which', t: 'Sur quel poste es-tu ? Le nom est sur l\'étiquette.', a: 'Attends… AUR-BIL-04. Le guichet 4.', f: ['Poste', 'AUR-BIL-04, guichet 4'], need: ['hello'] },
    { id: 'since', t: 'Depuis quand ? Et la dernière fois que ça marchait ?', a: 'Depuis l\'ouverture, 8 h 45. Samedi soir, tout allait bien.', f: ['Depuis quand', '8 h 45 ce matin ; ça marchait samedi soir'], need: ['hello'] },
    { id: 'jarg', t: 'Ton spouleur est en vrac, non ?', a: 'Mon quoi ? Je ne comprends pas un mot.', bad: 1, need: ['hello'] },
    { id: 'others', t: 'Les autres guichets impriment-ils ?', a: 'Oui, le 3 et le 5 impriment. Je suis la seule.', f: ['Qui est touché', 'Seulement ce guichet ; le 3 et le 5 impriment'], need: ['hello'] },
    { id: 'change', t: 'As-tu imprimé autre chose, avant que ça s\'arrête ?', a: 'Oui, samedi : le planning de janvier, pour Antoine. Sur l\'imprimante du bureau.', f: ['Ce qui a changé', 'Planning imprimé samedi sur l\'imprimante du bureau'], need: ['since'] },
    { id: 'work', t: 'En attendant, peux-tu vendre au guichet 3 ?', a: 'Oui, il est libre jusqu\'à 10 h 30. Bonne idée.', f: ['En attendant', 'Sarah vend au guichet 3 jusqu\'à 10 h 30'], need: ['others'] },
    ends('Je résume : guichet 4, aucun billet depuis 8 h 45, tu passes au guichet 3. Je crée ton ticket et je te rappelle avant 11 h.', 'C\'est exactement ça. Merci, à tout à l\'heure !', { need: ['hello', 'which'] }),
    { id: 'bye', t: 'OK, ça reviendra tout seul. Salut.', a: 'Euh… et mes clients ?', bad: 1, end: 1, need: ['hello'] }] },
  vidal: { who: '', name: 'Numéro masqué', num: 'masqué', open: 'Bonjour, Marc Vidal, le nouvel adjoint de Claire Dubois. Elle est en réunion, il me faut son mot de passe tout de suite pour un virement.', qs: [
    { id: 'who', t: 'Bonjour. Quel est votre numéro de poste, s\'il vous plaît ?', a: 'Je n\'en ai pas encore, je viens d\'arriver. Écoutez, le virement part dans dix minutes !', f: ['Poste', 'Aucun numéro donné'] },
    { id: 'give', t: 'D\'accord, vu l\'urgence, je réinitialise son compte et je vous donne le nouveau.', a: 'Parfait. Vous êtes très efficace.', bad: 1, end: 1, do: L => { L.flags.leak = 1; } },
    { id: 'back', t: 'Je vous rappelle au numéro de l\'annuaire, c\'est notre procédure.', a: 'Pas le temps ! Claire sera furieuse contre vous. Vous voulez vraiment en être responsable ?', f: ['Attitude', 'Refuse d\'être rappelé, menace, presse'], need: ['who'] },
    { id: 'mail', t: 'Envoyez-moi une demande par courriel et je le ferai.', a: 'Très bien, donnez-moi votre adresse personnelle.', bad: 1, need: ['who'] },
    ends('Personne ne reçoit le mot de passe de quelqu\'un d\'autre. Je vérifie avec Claire Dubois. Bonne journée.', '(Il a raccroché.)', { need: ['back'] })] },
  claire: { who: 'claire.dubois', num: '300', out: 1, when: inM(4), open: 'Claire Dubois, bonjour.', qs: [
    { id: 'ask', t: 'Bonjour Claire. Un certain Marc Vidal demande votre mot de passe en votre nom. Est-ce vous ?', a: 'Pas du tout ! Je n\'ai pas d\'adjoint, et je n\'ai rien demandé.', f: ['Claire Dubois', 'Aucun adjoint, aucune demande'], do: L => { L.flags.checked = 1; } },
    ends('Merci. Gardez votre mot de passe pour vous, et prévenez-nous si on vous appelle. Je signale l\'appel.', 'Merci d\'avoir vérifié. Beau réflexe.', { need: ['ask'] })] },
  julien: { who: 'julien.petit', num: '403', out: 1, when: inM(5), open: 'Boutique, Julien. Ah, c\'est toi ! Le poste 3 est toujours muet.', qs: [
    { id: 'led', t: 'Regarde la prise réseau, derrière le PC : vois-tu un petit voyant allumé ?', a: 'Non, tout est noir. Sur le poste d\'à côté, il est vert et il clignote.', f: ['Voyant du poste 3', 'Éteint ; celui du poste voisin est vert'] },
    { id: 'reboot', t: 'Redémarre-le trois ou quatre fois, on verra bien.', a: 'Ça prend cinq minutes à chaque fois, et j\'ai un client…', bad: 1 },
    { id: 'plug', t: 'Suis le câble jusqu\'au mur. Est-il bien enfoncé des deux côtés ?', a: 'Côté mur… il pend ! L\'aspirateur est passé samedi. Je le remets : clic. Le voyant est vert !', f: ['Cause', 'Câble débranché au mur'], need: ['led'], do: L => { L.flags.cable = 1; } },
    ends('Parfait. Je me connecte pour vérifier, puis je clos le ticket avec toi.', 'Merci, je reste à côté.', { need: ['plug'] })] },
  quentin: { who: 'quentin.lemaire', num: '220', out: 1, when: inM(7), open: 'Quentin, équipe systèmes et réseaux.', qs: [
    { id: 'early', t: 'La billetterie ne marche pas, tu peux regarder ?', a: 'Quel ticket ? Qu\'as-tu testé, depuis quels postes ? Écris-moi ça dans le ticket et passe-le au N2, je commence aussitôt.', if: L => !escDone(L) },
    { id: 'esc', t: 'Je t\'ai passé un incident majeur, tout est dans le ticket. Tu peux prendre ?', a: 'Je l\'ai sous les yeux, c\'est clair. Le service de billetterie est arrêté : disque plein. Je libère de la place et je relance. Vingt minutes.', f: ['Quentin', 'Serveur : disque plein, remise en route en 20 min'], if: L => escDone(L) },
    { id: 'up', t: 'Je reste en ligne. Dis-moi quand je peux tester.', a: 'C\'est relancé. Teste depuis un guichet avant d\'annoncer quoi que ce soit.', f: ['Serveur', 'Relancé, à vérifier depuis un guichet'], need: ['esc'], do: L => { X.tick(L, 20); L.flags.srv = 1; Object.values(L.pcs).forEach(p => { p.lan.down = {}; }); const t = X.tkey(L, 'maj'); t.fu.push({ t: L.t, by: 'quentin.lemaire', kind: 'Suivi', text: 'Disque de SRV-BILLET plein à cause des journaux. Place libérée, service relancé. À vérifier depuis un guichet.', priv: true }); } },
    ends('Merci Quentin, je m\'en occupe.', 'À plus.', {})] },
  karim: { who: 'karim.haddad', num: '200', out: 1, when: inM(7), open: 'Karim, je t\'écoute.', qs: [
    { id: 'info', t: 'Incident majeur : aucun guichet ne vend depuis 8 h 52. Le N2 est dessus. Je te rappelle à 9 h 45.', a: 'Merci de m\'avoir prévenu tout de suite. Je m\'occupe de la direction, toi des guichets.', f: ['Karim', 'Prévenu ; prochain point à 9 h 45'] },
    { id: 'panic', t: 'C\'est la catastrophe, tout est mort, je ne sais pas quoi faire !', a: 'Respire. Depuis quand, combien de guichets, et qui s\'en occupe ?', bad: 1, not: ['info'] },
    ends('À tout à l\'heure.', 'Tiens-moi au courant.', {})] },
  elsa: { who: 'elsa.nguyen', num: '510', open: 'C\'est Elsa ! Je suis en salle de presse, le grand écran reste noir. La conférence commence à 15 h !', qs: [
    { id: 'hello', t: 'Centre de services, bonjour Elsa. On va regarder ensemble. L\'écran affiche-t-il quelque chose, même un petit message ?', a: 'Oui : « Aucun signal ». Et le portable, lui, marche.', f: ['Ce qui se passe', 'Écran de la salle de presse : « Aucun signal »'] },
    { id: 'wait', t: 'J\'ai plus urgent. Rappelle lundi.', a: 'Lundi ?! La conférence est à 15 h !', bad: 1, end: 1 },
    { id: 'src', t: 'Avec la télécommande, appuie sur Source. Que propose la liste ?', a: 'HDMI 1, HDMI 2, TV. C\'est sur TV.', f: ['Réglage', 'Écran réglé sur l\'entrée « TV »'], need: ['hello'] },
    { id: 'hdmi', t: 'Regarde derrière : le câble du portable est dans quelle prise ?', a: 'HDMI 2, c\'est écrit à côté.', f: ['Branchement', 'Portable sur la prise HDMI 2'], need: ['hello'] },
    { id: 'fix', t: 'Choisis HDMI 2 dans la liste. Vois-tu ton bureau ?', a: 'Oui, l\'image est là ! Et le son aussi.', f: ['Résultat', 'Image et son revenus à 14 h 05'], need: ['src', 'hdmi'], do: L => { L.flags.ecran = 1; } },
    ends('Parfait. Je note la solution dans un ticket, pour la prochaine fois. Bonne conférence !', 'Merci, tu me sauves !', { need: ['fix'] })] },
};
// le ticket principal est-il passé au N2 avec une note complète ?
const escDone = L => { const t = X.tkey(L, 'maj'); return !!t && t.group === 'n2' && t.fu.some(f => f.priv && X.report(f.text, 'esc')); };
X.escDone = escDone;
})(typeof window !== 'undefined' ? window : globalThis);

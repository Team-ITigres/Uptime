/* Uptime · Gérer le parc informatique (BTS SIO SISR) — missions (window.LABS), 100 % console : solutionSteps + solve(L, api).
   Les objectifs relisent l'état de la console (fiches, licences, contrats, tickets), jamais la frappe. Les missions s'enchaînent :
   X.SOLVES garde la solution de chacune, et X.createLab les rejoue pour préparer la suivante. */
(function (G) {
'use strict';
const X = G.GP, Q = X.q, act = X.act;
const N = (L, n) => Q.byName(L, n), S = (L, s) => Q.bySerial(L, s)[0];
const docOf = (L, re) => L.docs.find(d => re.test(d.name)) || { id: 0, links: [] };
const linked = (L, re, t, id) => !!id && docOf(L, re).links.some(k => k.t === t && k.id === id);
const same = (a, b) => a.length === b.length && a.slice().sort().join() === b.slice().sort().join();
const set = (L, a, patch) => act(L, 'asset.set', { id: a.id, patch });
const tk = (L, cat, pred) => L.tickets.filter(t => t.cat === cat && pred(t));
const on = (t, a) => !!a && t.items.some(i => i.id === a.id && i.t === (a.it || 'Unmanaged'));
const guichets = L => Q.alive(L, 'Computer').filter(a => /^AUR-BIL-/.test(a.name));
const PORT = ['AUR-LT-0071', 'AUR-LT-0072', 'AUR-LT-0073'], NEUFS = ['AUR-LT-0081', 'AUR-LT-0082', 'AUR-LT-0083'];
const DISTRI = 1, CAISSEO = L => Q.supByName(L, 'Caisséo');
const caisseoCtr = L => L.contracts.find(c => c.num === 'MNT-2026-208');
const bilLic = L => L.lics.find(l => l.sw === 'bil');
const theo = L => Q.unmanaged(L, 2);
const facts = t => t.content.length >= 40;

// ===================================================================== solutions
function S1(L) {
  act(L, 'asset.add', { it: 'Printer', fields: { name: 'IMP-BTQ-01', status: 'En service', loc: 'Boutique > Bureau', type: 'Laser', mfr: 'HP', model: 'LaserJet Pro 4002dn', serial: 'VNB3K07215', inv: 'AUR-IM-2026-004' } });
  set(L, N(L, 'ECR-031'), { serial: 'CN07HKTR9', status: 'En stock', loc: 'Boutique > Réserve' });
}
function S2(L) {
  act(L, 'inv.conf', { on: true });
  act(L, 'host.install', { server: X.SERVER + '/' }); act(L, 'host.force');
  set(L, N(L, 'AUR-BTQ-07'), { status: 'En service', loc: 'Boutique > Surface de vente', inv: 'AUR-PF-2026-021' });
  act(L, 'inv.file', { file: L.inv.files[0].name });
  set(L, N(L, 'AUR-CAI-01'), { status: 'En service', loc: 'Boutique > Surface de vente', inv: 'AUR-PF-2024-001' });
}
function S3(L) {
  act(L, 'asset.trash', { ids: [S(L, 'H7KORT3').id] });
  set(L, S(L, 'H7K0RT3'), { status: 'En service', loc: 'Boutique > Surface de vente', inv: 'AUR-PF-2023-017' });
  set(L, S(L, '4JX9VN3'), { name: 'AUR-BTQ-09', status: 'En service', loc: 'Boutique > Surface de vente', inv: 'AUR-PF-2023-021' });
  set(L, N(L, 'AUR-BTQ-02'), { loc: 'Boutique > Bureau' });
  for (const n of ['AUR-BTQ-08', 'AUR-LT-0064']) set(L, N(L, n), { status: 'À localiser' });
  const id = act(L, 'unmanaged.convert', { id: 1, it: 'NetworkEquipment' });
  set(L, Q.asset(L, id), { name: 'SW-BTQ-02', serial: 'DNI2913C4PZ', status: 'En service', loc: 'Boutique > Réserve', inv: 'AUR-RX-2026-003' });
  const ids = PORT.map(n => N(L, n).id);
  act(L, 'asset.mass', { ids, field: 'status', value: 'En service' }); act(L, 'asset.mass', { ids, field: 'loc', value: 'Stade > Bureau de la billetterie' });
  PORT.forEach(n => set(L, N(L, n), { inv: 'AUR-PC-2026-0' + n.slice(-2) }));
}
function S4(L) {
  const ids = NEUFS.map(n => N(L, n).id);
  for (const [field, value] of [['ic.supplier', DISTRI], ['ic.order', 'CMD-2026-0147'], ['ic.value', 1090], ['ic.wStart', '20/11/2026'], ['ic.wMonths', 36], ['status', 'En stock'], ['loc', 'Siège > Stock informatique']]) act(L, 'asset.mass', { ids, field, value });
  act(L, 'doc.link', { doc: docOf(L, /^Facture F-2026-3391/).id, links: ids.map(id => ({ t: 'Computer', id })) });
  set(L, N(L, 'AUR-LT-0084'), { status: 'Retour fournisseur', loc: 'Siège > Stock informatique' });
  set(L, N(L, 'AUR-LT-0081'), { status: 'En service', user: 'lina.caron', loc: 'Stade > Bureau de la billetterie', 'ic.use': '23/11/2026' });
  const old = N(L, 'AUR-LT-0058'); act(L, 'doc.link', { doc: docOf(L, /^Certificat d'effacement/).id, links: [{ t: 'Computer', id: old.id }] });
  set(L, old, { status: 'Réformé', 'ic.decom': '23/11/2026' });
}
function S5(L) {
  const id = act(L, 'lic.add', { name: 'Billetix Guichet 9', sw: 'bil', type: 'Abonnement, par appareil', qty: 12, expire: '31/08/2027', supplier: 3 });
  act(L, 'doc.link', { doc: docOf(L, /^Facture BTX/).id, links: [{ t: 'License', id }] });
  act(L, 'lic.assign', { id, add: guichets(L).map(a => a.id) });
  act(L, 'lic.assign', { id: 2, del: ['pascal.huet'] }); act(L, 'lic.assign', { id: 2, add: ['lina.caron'] });
  act(L, 'sw.cat', { key: 'rar', cat: 'Non autorisé' }); act(L, 'sw.cat', { key: 'zip', cat: 'Autorisé, libre ou gratuit' });
  act(L, 'ticket.add', { type: 'Incident', cat: 'Logiciel', title: 'WinRAR sans licence sur deux guichets', content: 'WinRAR 7.13 est installé sur AUR-BIL-03 et AUR-BIL-07, sans licence enregistrée. Le désinstaller : 7-Zip est déjà présent.', items: ['AUR-BIL-03', 'AUR-BIL-07'].map(n => ({ t: 'Computer', id: N(L, n).id })) });
  act(L, 'ticket.add', { type: 'Incident', cat: 'Logiciel', title: 'Billetix Guichet installé sans licence sur AUR-LT-0072', content: '13 installations de Billetix Guichet 9 pour 12 licences. Désinstaller de AUR-LT-0072 ou acheter une licence.', items: [{ t: 'Computer', id: N(L, 'AUR-LT-0072').id }] });
}
function S6(L) {
  const supplier = act(L, 'supplier.add', { name: 'Caisséo', type: 'Mainteneur', town: 'Lyon', phone: '04 78 00 63 63' });
  const id = act(L, 'contract.add', { name: 'Maintenance des caisses de la boutique', num: 'MNT-2026-208', type: 'Maintenance', supplier, begin: '01/12/2026', duration: 24, notice: 3, period: 12, renewal: 'Tacite', cost: 780, alert: 'Préavis' });
  act(L, 'contract.items', { id, add: [N(L, 'AUR-CAI-01').id, N(L, 'AUR-CAI-02').id] });
  act(L, 'doc.link', { doc: docOf(L, /^Contrat Caisséo/).id, links: [{ t: 'Contract', id }] });
  act(L, 'contract.set', { id: 2, patch: { status: 'Résiliation envoyée' } });
  act(L, 'doc.link', { doc: docOf(L, /^Lettre recommandée à Bureautix/).id, links: [{ t: 'Contract', id: 2 }] });
}
function S7(L) {
  const base = { type: 'Incident', cat: 'Écart à la charte', tech: 'lea.martin' };
  act(L, 'ticket.add', Object.assign({ title: 'Logiciel de partage de fichiers sur AUR-LT-0073', content: 'qBittorrent 5.1.2 relevé par l\'inventaire du 03/12/2026 sur AUR-LT-0073. Charte, article 3.', items: [{ t: 'Computer', id: N(L, 'AUR-LT-0073').id }] }, base));
  act(L, 'ticket.add', Object.assign({ title: 'Prise en main à distance non autorisée sur AUR-BTQ-04', content: 'AnyDesk 9.5 relevé par l\'inventaire du 03/12/2026 sur AUR-BTQ-04. Charte, article 3.', items: [{ t: 'Computer', id: N(L, 'AUR-BTQ-04').id }] }, base));
  act(L, 'ticket.add', Object.assign({ title: 'Appareil inconnu sur le réseau interne', content: 'PORTABLE-THEO, adresse 10.20.60.143, vu sur le réseau interne le 17/11/2026. Charte, article 2.', items: [{ t: 'Unmanaged', id: 2 }] }, base));
  act(L, 'sw.cat', { key: 'qbt', cat: 'Non autorisé' }); act(L, 'sw.cat', { key: 'any', cat: 'Non autorisé' });
  const doc = act(L, 'doc.add', { name: 'Rapport de contrôle de la charte, décembre 2026', cat: 'Rapport', text: 'Contrôle du 03/12/2026, limité aux logiciels installés et aux appareils connectés. Trois écarts constatés : partage de fichiers (article 3), prise en main à distance (article 3), appareil personnel (article 2). Trois tickets attribués à Léa Martin.' });
  act(L, 'doc.link', { doc, links: ['AUR-LT-0073', 'AUR-BTQ-04'].map(n => ({ t: 'Computer', id: N(L, n).id })) });
}
function S8(L) {
  set(L, N(L, 'DESKTOP-5TR8KQ2'), { name: 'AUR-BIL-06' });
  set(L, N(L, 'AUR-LT-0085'), { status: 'En stock', loc: 'Siège > Stock informatique', 'ic.supplier': DISTRI, 'ic.order': 'CMD-2026-0147', 'ic.wStart': '10/12/2026', 'ic.wMonths': 36 });
  const v = N(L, 'AUR-BIL-12'); act(L, 'doc.link', { doc: docOf(L, /^Récépissé/).id, links: [{ t: 'Computer', id: v.id }] }); set(L, v, { status: 'Volé ou perdu' });
  const l = bilLic(L); act(L, 'lic.assign', { id: l.id, del: [v.id], add: [N(L, 'AUR-LT-0072').id] });
  const c = L.contracts.find(z => z.num === 'BTX-SUP-2025-044'); act(L, 'contract.set', { id: c.id, patch: { begin: '01/09/2025', duration: 36, notice: 6, period: 12, renewal: 'Tacite', alert: 'Préavis' } });
  act(L, 'ticket.add', { type: 'Incident', cat: 'Écart à la charte', tech: 'lea.martin', title: 'Prise en main à distance non autorisée sur AUR-BIL-09', content: 'AnyDesk 9.5 relevé par l\'inventaire du 14/12/2026 sur AUR-BIL-09. Charte, article 3.', items: [{ t: 'Computer', id: N(L, 'AUR-BIL-09').id }] });
  const doc = act(L, 'doc.add', { name: 'Point sur le parc de la billetterie, 14/12/2026', cat: 'Rapport', text: 'Fait : AUR-BIL-06 renommé, AUR-LT-0085 enregistré, vol du guichet 12 enregistré avec le récépissé de plainte, licence Billetix réattribuée à AUR-LT-0072. Reste à faire : traiter AnyDesk sur AUR-BIL-09 (ticket ouvert), remplacer le guichet 12.' });
  act(L, 'doc.link', { doc, links: [{ t: 'Computer', id: v.id }] });
}
X.SOLVES = { 1: S1, 2: S2, 3: S3, 4: S4, 5: S5, 6: S6, 7: S7 };

const has = (a, o) => !!a && Object.entries(o).every(([k, v]) => String(k.startsWith('ic.') ? a.ic[k.slice(3)] : a[k]) === String(v));
const trace = t => `<p class="gp-brief-trace"><b>Pour ton portfolio :</b> ${t}</p>`;

G.LABS = [
// ======================================================================= 1
{ id: 'btsparc-1', n: 1, title: 'Tes deux premières fiches', level: 'Fondation', mins: 15, routers: {}, consoles: ['parc'], firstWindow: 'c:parc', start: 'documents',
  brief: `<p>Lundi 16 novembre 2026. Hugo a photographié deux étiquettes à la boutique : une imprimante que personne n'a enregistrée, et un écran neuf dont la fiche est restée vide. À toi de les faire entrer dans le parc.</p>
  <ol><li>Ouvre <b>Gestion &gt; Documents</b>, puis « Étiquettes à enregistrer (photos de Hugo) ». Tout ce qu'il faut est dessus.</li>
  <li>Crée la fiche de l'imprimante : <b>Parc &gt; Imprimantes</b>, bouton <b>Ajouter</b>. Elle s'appelle <b>IMP-BTQ-01</b>. Le bureau de Sonia est le lieu « Boutique &gt; Bureau ».</li>
  <li>Complète la fiche de l'écran <b>ECR-031</b> : <b>Parc &gt; Moniteurs</b>. Il attend en réserve, personne ne s'en sert.</li></ol>
  <p>Tu ne peux rien casser : le bouton de réinitialisation remet la mission au départ.</p>${trace('quelles fiches tu as créées, d\'où venaient les informations, comment tu as relu le numéro de série.')}`,
  objectives: [
    { t: 'Une fiche « IMP-BTQ-01 » existe dans Parc > Imprimantes', c: L => !!N(L, 'IMP-BTQ-01') && N(L, 'IMP-BTQ-01').it === 'Printer' },
    { t: 'IMP-BTQ-01 porte le bon numéro de série et le bon numéro d\'inventaire', c: L => has(N(L, 'IMP-BTQ-01'), { serial: 'VNB3K07215', inv: 'AUR-IM-2026-004' }) },
    { t: 'IMP-BTQ-01 : fabricant HP, modèle rempli', c: L => { const a = N(L, 'IMP-BTQ-01'); return !!a && /^hp/i.test(a.mfr) && /4002/.test(a.model); } },
    { t: 'IMP-BTQ-01 : « En service », dans « Boutique > Bureau »', c: L => has(N(L, 'IMP-BTQ-01'), { status: 'En service', loc: 'Boutique > Bureau' }) },
    { t: 'ECR-031 porte le numéro de série lu sur son étiquette', c: L => has(N(L, 'ECR-031'), { serial: 'CN07HKTR9' }) },
    { t: 'ECR-031 : « En stock », dans « Boutique > Réserve »', c: L => has(N(L, 'ECR-031'), { status: 'En stock', loc: 'Boutique > Réserve' }) },
  ],
  hints: [
    'Commence par lire. Dans <b>Gestion &gt; Documents</b>, ouvre le document des étiquettes. Note pour l\'imprimante : le modèle, la ligne <b>Serial No.</b> et le numéro de la pastille « Propriété d\'Aurora ».',
    'Une étiquette porte plusieurs codes. <b>Product No.</b> désigne le modèle, le même pour des milliers d\'imprimantes. <b>Serial No.</b> (ou S/N) est unique : c\'est lui que l\'on recopie dans « Numéro de série ». La pastille d\'Aurora va dans « Numéro d\'inventaire ».',
    'Pour l\'écran, la fiche existe : ne la crée pas une seconde fois. Clique sur ECR-031 dans <b>Parc &gt; Moniteurs</b>, remplis les trois champs vides, puis <b>Sauvegarder</b>. Rangé et inutilisé, cela s\'écrit « En stock ».',
    'Imprimante : Nom <code>IMP-BTQ-01</code>, Statut En service, Lieu Boutique &gt; Bureau, Fabricant <code>HP</code>, Modèle <code>LaserJet Pro 4002dn</code>, Numéro de série <code>VNB3K07215</code>, Numéro d\'inventaire <code>AUR-IM-2026-004</code>, puis Ajouter. Écran ECR-031 : Numéro de série <code>CN07HKTR9</code>, Statut En stock, Lieu Boutique &gt; Réserve, puis Sauvegarder. Chaque valeur vient de la photo : c\'est ce qui rend la fiche vérifiable.',
  ],
  solutionSteps: ['Gestion > Documents > « Étiquettes à enregistrer » : relever modèle, numéro de série et numéro d\'inventaire.', 'Parc > Imprimantes > Ajouter : IMP-BTQ-01, En service, Boutique > Bureau, HP, LaserJet Pro 4002dn, VNB3K07215, AUR-IM-2026-004. Cliquer Ajouter.', 'Parc > Moniteurs > ECR-031 : numéro de série CN07HKTR9, En stock, Boutique > Réserve. Cliquer Sauvegarder.'],
  solve: S1 },
// ======================================================================= 2
{ id: 'btsparc-2', n: 2, title: 'Laisser l\'agent compter', level: 'Fondation', mins: 20, routers: {}, consoles: ['parc', 'poste'], firstWindow: 'c:parc', start: 'inventory',
  brief: `<p>Mardi 17 novembre. Ondalis a installé l'agent d'inventaire sur presque tous les ordinateurs, mais aucune information n'arrive. Deux machines manquent aussi : <b>AUR-BTQ-07</b>, remplacée en octobre, et <b>AUR-CAI-01</b>, une caisse volontairement coupée du réseau.</p>
  <ul><li>Fais accepter les inventaires par la console (Administration &gt; Inventaire).</li><li>Installe l'agent sur AUR-BTQ-07 : son bureau est dans l'onglet <b>Poste AUR-BTQ-07</b>. Puis demande-lui un inventaire tout de suite.</li><li>Pour la caisse, Hugo a rapporté un fichier d'inventaire sur une clé USB : il est prêt à être importé.</li><li>L'agent ignore où est la machine et si elle sert. Complète les deux fiches : elles sont « En service », sur la surface de vente. Pastilles : <b>AUR-PF-2026-021</b> pour le poste, <b>AUR-PF-2024-001</b> pour la caisse.</li></ul>${trace('comment un inventaire automatique arrive jusqu\'à la console, et comment tu as vérifié qu\'il était bien arrivé.')}`,
  objectives: [
    { t: 'La console accepte les inventaires (« Inventaire activé » : Oui)', c: L => L.inv.on },
    { t: 'L\'agent est installé sur AUR-BTQ-07 avec la bonne adresse de serveur', c: L => L.host.installed && L.host.server.replace(/\/+$/, '') === X.SERVER },
    { t: 'L\'inventaire automatique d\'AUR-BTQ-07 est arrivé dans la console', c: L => { const a = N(L, 'AUR-BTQ-07'); return !!a && !!a.lastInv && a.serial === 'C6P2WX4'; } },
    { t: 'AUR-BTQ-07 : statut, lieu et numéro d\'inventaire complétés', c: L => has(N(L, 'AUR-BTQ-07'), { status: 'En service', loc: 'Boutique > Surface de vente', inv: 'AUR-PF-2026-021' }) },
    { t: 'La caisse AUR-CAI-01 est entrée dans le parc grâce au fichier d\'inventaire', c: L => { const a = N(L, 'AUR-CAI-01'); return !!a && /fichier/.test(a.src); } },
    { t: 'AUR-CAI-01 : statut, lieu et numéro d\'inventaire complétés', c: L => has(N(L, 'AUR-CAI-01'), { status: 'En service', loc: 'Boutique > Surface de vente', inv: 'AUR-PF-2024-001' }) },
  ],
  hints: [
    'Dans l\'ordre : d\'abord la porte (activer l\'inventaire dans la console), ensuite celui qui frappe à la porte (installer l\'agent sur le poste). Une case cochée ne compte qu\'après <b>Sauvegarder</b>.',
    'Pendant l\'installation, l\'étape <b>Choose Targets</b> demande <b>Remote Targets</b> : l\'adresse du serveur. Elle est affichée dans Administration &gt; Inventaire &gt; Configuration. Recopie-la avec <code>https://</code>.',
    'Après <b>Finish</b>, ouvre « Page de l\'agent » sur le bureau et clique <b>Force an inventory</b>. Rien dans la console ? Lis le « Journal de l\'agent » : la ligne <code>[error]</code> dit pourquoi. Pour corriger l\'adresse, relance l\'installateur.',
    'Remote Targets : <code>https://parc.aurora-sport.fr/</code>. Caisse : Administration &gt; Inventaire &gt; Importer depuis un fichier, choisis <code>AUR-CAI-01-2026-11-17.json</code> (.json : un fichier de texte rangé pour être lu par un programme), puis Importer. Ensuite, Parc &gt; Ordinateurs : sur chacune des deux fiches, choisis En service, Boutique &gt; Surface de vente, tape le numéro d\'inventaire, puis Sauvegarder.',
  ],
  solutionSteps: ['Administration > Inventaire > Configuration : cocher « Inventaire activé », Sauvegarder.', 'Onglet « Poste AUR-BTQ-07 » : ouvrir le .msi, Next, accepter la licence, Typical, Remote Targets = https://parc.aurora-sport.fr/, Install, Finish.', 'Page de l\'agent : Force an inventory.', 'Administration > Inventaire > Importer depuis un fichier : AUR-CAI-01-2026-11-17.json, Importer.', 'Compléter statut, lieu et numéro d\'inventaire des deux fiches.'],
  solve: S2 },
// ======================================================================= 3
{ id: 'btsparc-3', n: 3, title: 'Compter juste', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['parc'], firstWindow: 'c:parc', start: 'documents',
  brief: `<p>Mercredi 18 novembre. Hier, tu as fait le tour de la boutique avec Hugo. Le résultat est dans le document « Relevé du tour physique ». Maintenant, l'outil et la réalité doivent dire la même chose.</p>
  <ul><li>Compare le relevé et la console, ligne par ligne. Applique le <b>référentiel de gestion du parc</b> (Gestion &gt; Documents) pour chaque décision.</li><li>Cherche : la même machine enregistrée deux fois, une machine qui a changé de place, un nom hors règle, un équipement réseau sans fiche.</li><li>Deux ordinateurs de la boutique sont dans la console mais n'ont été vus nulle part. À toi de trouver lesquels.</li><li>Trois portables de la billetterie n'ont ni statut, ni lieu : traite-les ensemble.</li></ul>
  <p>Laisse PORTABLE-THEO de côté : on s'en occupera plus tard.</p>${trace('combien d\'écarts tu as trouvés entre le terrain et l\'outil, quelle règle tu as appliquée à chacun, ton chiffre final.')}`,
  objectives: [
    { t: 'AUR-BTQ-05 n\'a plus qu\'une fiche active : celle qu\'alimente l\'inventaire automatique, l\'autre est à la corbeille', c: L => Q.alive(L, 'Computer').filter(a => a.name === 'AUR-BTQ-05').length === 1 && !!S(L, 'H7K0RT3') && L.assets.some(a => a.serial === 'H7KORT3' && a.del) },
    { t: 'La fiche gardée d\'AUR-BTQ-05 a son statut, son lieu et son numéro d\'inventaire', c: L => has(S(L, 'H7K0RT3'), { status: 'En service', loc: 'Boutique > Surface de vente', inv: 'AUR-PF-2023-017' }) },
    { t: '« PC-ACCUEIL » porte un nom conforme au référentiel, et sa fiche est complète', c: L => has(S(L, '4JX9VN3'), { name: 'AUR-BTQ-09', status: 'En service', loc: 'Boutique > Surface de vente', inv: 'AUR-PF-2023-021' }) },
    { t: 'AUR-BTQ-02 est enregistré là où il se trouve vraiment', c: L => has(N(L, 'AUR-BTQ-02'), { loc: 'Boutique > Bureau' }) },
    { t: 'Les deux ordinateurs introuvables sont « À localiser », sans aller à la corbeille', c: L => ['AUR-BTQ-08', 'AUR-LT-0064'].every(n => has(N(L, n), { status: 'À localiser' })) },
    { t: 'Le second commutateur est dans Parc > Matériels réseau : SW-BTQ-02, fiche complète', c: L => { const a = N(L, 'SW-BTQ-02'); return !!a && a.it === 'NetworkEquipment' && !X.gaps(a).length && has(a, { serial: 'DNI2913C4PZ', status: 'En service', loc: 'Boutique > Réserve' }); } },
    { t: 'Les portables AUR-LT-0071, 0072 et 0073 ont leur statut, leur lieu et leur numéro d\'inventaire', c: L => PORT.every(n => has(N(L, n), { status: 'En service', loc: 'Stade > Bureau de la billetterie', inv: 'AUR-PC-2026-0' + n.slice(-2) })) },
  ],
  hints: [
    'Une aide existe dans l\'outil : <b>Parc &gt; Tableau de bord</b>, « Voir les fiches à compléter ». Elle montre les champs vides et les noms hors règle. Elle ne voit pas, en revanche, une machine déplacée ou disparue : pour cela, il faut le relevé.',
    'Deux fiches portent le nom AUR-BTQ-05. Compare leurs numéros de série à la remarque du relevé, puis lis la règle 4 du référentiel. Pour les absents : liste les ordinateurs dont le lieu contient « Boutique » et barre ceux du relevé.',
    'Le commutateur inconnu est dans <b>Parc &gt; Actifs non gérés</b> : bouton <b>Convertir</b>, type Matériel réseau. Pour les trois portables : coche-les dans la liste, puis <b>Actions</b> &gt; Modifier &gt; Statut, et recommence avec Lieu. Le numéro d\'inventaire, lui, est différent pour chacun.',
    'À faire : 1) corbeille pour la fiche AUR-BTQ-05 au numéro <code>H7KORT3</code> ; compléter celle au numéro <code>H7K0RT3</code>. 2) PC-ACCUEIL devient <code>AUR-BTQ-09</code>. 3) AUR-BTQ-02 : Boutique &gt; Bureau. 4) AUR-BTQ-08 et AUR-LT-0064 : À localiser. 5) switch-3f9a21 converti, nommé <code>SW-BTQ-02</code>, série <code>DNI2913C4PZ</code>, inventaire <code>AUR-RX-2026-003</code>, En service, Boutique &gt; Réserve. 6) AUR-LT-0071 à 0073 : En service, Stade &gt; Bureau de la billetterie, inventaires <code>AUR-PC-2026-071</code> à <code>073</code>. Chaque geste applique une règle du référentiel : c\'est elle que tu cites si l\'on te demande pourquoi.',
  ],
  solutionSteps: ['Doublon AUR-BTQ-05 : fiche H7KORT3 à la corbeille, fiche H7K0RT3 complétée (En service, Surface de vente, AUR-PF-2023-017).', 'PC-ACCUEIL : nom AUR-BTQ-09, En service, Surface de vente, AUR-PF-2023-021.', 'AUR-BTQ-02 : lieu Boutique > Bureau. AUR-BTQ-08 et AUR-LT-0064 : statut À localiser.', 'Actifs non gérés : convertir switch-3f9a21 en matériel réseau, puis SW-BTQ-02, DNI2913C4PZ, AUR-RX-2026-003, En service, Boutique > Réserve.', 'AUR-LT-0071 à 0073 : Actions > Modifier (statut, puis lieu), et le numéro d\'inventaire fiche par fiche.'],
  solve: S3 },
// ======================================================================= 4
{ id: 'btsparc-4', n: 4, title: 'Une entrée, une sortie', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['parc'], firstWindow: 'c:parc', start: 'documents',
  brief: `<p>Lundi 23 novembre. Quatre portables neufs sont arrivés vendredi de chez Distrinet, et Lina Caron commence aujourd'hui à la billetterie. Au stock, deux vieux portables sont revenus de chez Recyclea avec leur certificat d'effacement.</p>
  <ul><li>Compare chaque portable livré (AUR-LT-0081 à 0084) au bon de livraison <b>et</b> à la règle 6 du référentiel. Un portable non conforme repart.</li><li>Pour les conformes, enregistre l'achat (onglet Gestion) : fournisseur, numéro de commande, valeur unitaire, garantie. Associe la facture. Ils sont rangés au stock informatique du siège.</li><li>Donne AUR-LT-0081 à Lina : utilisatrice, statut, lieu (bureau de la billetterie), date de mise en service.</li><li>Sors du parc ce qui peut l'être parmi AUR-LT-0058 et AUR-LT-0059, et rien de plus (règle 5).</li></ul>${trace('ce que tu as contrôlé à la livraison, pourquoi un portable est reparti, quelle preuve autorise une sortie du parc.')}`,
  objectives: [
    { t: 'AUR-LT-0081, 0082 et 0083 : fournisseur, numéro de commande et valeur enregistrés', c: L => NEUFS.every(n => has(N(L, n), { 'ic.supplier': DISTRI, 'ic.order': 'CMD-2026-0147', 'ic.value': 1090 })) },
    { t: 'Leur garantie expire le 19/11/2029, d\'après le début et la durée saisis', c: L => NEUFS.every(n => N(L, n) && X.wEnd(N(L, n).ic) === '2029-11-19') },
    { t: 'La facture est associée aux trois portables conformes', c: L => NEUFS.every(n => N(L, n) && linked(L, /^Facture F-2026-3391/, 'Computer', N(L, n).id)) },
    { t: 'Le portable non conforme est en « Retour fournisseur »', c: L => has(N(L, 'AUR-LT-0084'), { status: 'Retour fournisseur' }) },
    { t: 'AUR-LT-0081 est en service, attribué à Lina Caron, avec son lieu et sa date de mise en service', c: L => has(N(L, 'AUR-LT-0081'), { status: 'En service', user: 'lina.caron', loc: 'Stade > Bureau de la billetterie', 'ic.use': '2026-11-23' }) },
    { t: 'AUR-LT-0082 et 0083 sont « En stock » au siège', c: L => ['AUR-LT-0082', 'AUR-LT-0083'].every(n => has(N(L, n), { status: 'En stock', loc: 'Siège > Stock informatique' })) },
    { t: 'Un seul vieux portable est « Réformé » : le certificat est associé, la date de réforme remplie, et l\'autre attend toujours', c: L => { const a = N(L, 'AUR-LT-0058'); return has(a, { status: 'Réformé', 'ic.decom': '2026-11-23' }) && linked(L, /^Certificat d'effacement/, 'Computer', a.id) && has(N(L, 'AUR-LT-0059'), { status: 'En attente d\'effacement' }); } },
  ],
  hints: [
    'L\'agent a déjà lu l\'intérieur des portables. Ouvre les quatre fiches et compare le bloc « Informations d\'inventaire » (système, mémoire) à la règle 6 du référentiel.',
    'Trois portables, les mêmes informations d\'achat : coche-les, puis <b>Actions</b> &gt; Modifier, un champ à la fois. La facture s\'ajoute de la même façon : <b>Actions</b> &gt; Associer un document. La valeur est le prix <b>unitaire</b> hors taxes.',
    'Pour les vieux portables, compare lettre par lettre les numéros de série du certificat et ceux des fiches. S\'il y a une seule différence, le certificat ne prouve rien pour cette machine : elle reste « En attente d\'effacement ».',
    'AUR-LT-0084 (Windows 11 Famille, 8 Go) : Retour fournisseur. AUR-LT-0081 à 0083 : Fournisseur Distrinet, commande <code>CMD-2026-0147</code>, valeur <code>1090</code>, début de garantie <code>20/11/2026</code>, durée <code>36</code>, facture F-2026-3391, En stock, Siège &gt; Stock informatique. Puis 0081 : En service, utilisateur <code>lina.caron</code>, Stade &gt; Bureau de la billetterie, mise en service <code>23/11/2026</code>. AUR-LT-0058 : associe le certificat, statut Réformé, date de réforme <code>23/11/2026</code>. Le numéro du 0059 ne correspond pas (<code>PF2W6B8R</code> contre <code>PF2W6B3R</code>) : n\'y touche pas.',
  ],
  solutionSteps: ['AUR-LT-0084 a Windows 11 Famille et 8 Go : statut Retour fournisseur.', 'Cocher AUR-LT-0081 à 0083, Actions > Modifier : Distrinet, CMD-2026-0147, 1090, garantie 20/11/2026 pour 36 mois, En stock, Siège > Stock informatique ; Actions > Associer un document : la facture.', 'AUR-LT-0081 : En service, lina.caron, Stade > Bureau de la billetterie, mise en service 23/11/2026.', 'AUR-LT-0058 : associer le certificat d\'effacement, Réformé, date de réforme 23/11/2026. AUR-LT-0059 : ne rien changer, son numéro ne figure pas sur le certificat.'],
  solve: S4 },
// ======================================================================= 5
{ id: 'btsparc-5', n: 5, title: 'Le compte des licences', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['parc'], firstWindow: 'c:parc', start: 'software',
  brief: `<p>Mercredi 25 novembre. Claire Dubois, la directrice financière, prépare le budget. Elle veut savoir si Aurora paie ce qu'elle utilise, et utilise ce qu'elle paie.</p>
  <ul><li>La licence de <b>Billetix Guichet 9</b> n'a jamais été enregistrée. La facture BTX-2026-0905 est dans les documents : crée la licence, associe la facture, et affecte les licences aux guichets (AUR-BIL). Ne coche pas « Autoriser le dépassement ».</li><li>Une installation de Billetix n'est pas sur un guichet. Signale-la par un ticket de catégorie <b>Logiciel</b>, rattaché à l'ordinateur.</li><li><b>Adobe Acrobat Pro</b> : une licence est au nom de quelqu'un qui a quitté Aurora. Donne-la à Lina Caron.</li><li><b>WinRAR</b> est payant et n'a pas de licence. Classe WinRAR et 7-Zip dans la bonne catégorie (règle 7 du référentiel), et ouvre un ticket <b>Logiciel</b> rattaché aux deux ordinateurs qui ont WinRAR.</li></ul>${trace('comment tu as comparé achats et installations, l\'écart trouvé, et l\'argent économisé en réattribuant une licence.')}`,
  objectives: [
    { t: 'La licence Billetix Guichet 9 existe : 12, par appareil, valable jusqu\'au 31/08/2027, fournisseur Billetix', c: L => { const l = bilLic(L); return !!l && +l.qty === 12 && /par appareil/.test(l.type) && l.expire === '2027-08-31' && l.supplier === 3; } },
    { t: 'La facture BTX-2026-0905 est associée à cette licence', c: L => !!bilLic(L) && linked(L, /^Facture BTX/, 'License', bilLic(L).id) },
    { t: 'Les 12 licences sont affectées aux 12 guichets, sans dépassement', c: L => { const l = bilLic(L); return !!l && !l.over && same(l.items, guichets(L).map(a => a.id)); } },
    { t: 'La 13e installation de Billetix est signalée par un ticket rattaché à l\'ordinateur', c: L => tk(L, 'Logiciel', t => on(t, N(L, 'AUR-LT-0072'))).length > 0 },
    { t: 'Acrobat Pro : la licence de la personne partie est passée à Lina Caron', c: L => { const l = Q.lic(L, 2); return !l.users.includes('pascal.huet') && l.users.includes('lina.caron') && l.users.length === 3 && l.qty === 3; } },
    { t: 'WinRAR est « Non autorisé », 7-Zip est « Autorisé, libre ou gratuit »', c: L => L.swCat.rar === 'Non autorisé' && L.swCat.zip === 'Autorisé, libre ou gratuit' },
    { t: 'Un ticket « Logiciel » est rattaché aux deux ordinateurs où WinRAR est installé', c: L => tk(L, 'Logiciel', t => on(t, N(L, 'AUR-BIL-03')) && on(t, N(L, 'AUR-BIL-07'))).length > 0 },
  ],
  hints: [
    'Deux listes se répondent : <b>Parc &gt; Logiciels</b> dit ce qui est installé, <b>Gestion &gt; Licences</b> dit ce qui a été acheté. Pour chaque logiciel payant, compare les deux nombres.',
    'La facture précise « par poste installé » : on compte des appareils. Le type de licence est donc « Abonnement, par appareil », et le nombre est la quantité facturée. La fin de période de la facture est la date d\'expiration.',
    'Dans la licence, onglet <b>Éléments affectés</b>, bouton <b>Affecter à des ordinateurs</b> : filtre avec <code>AUR-BIL</code>, puis « Cocher les lignes affichées ». Pour Acrobat, coche d\'abord la personne partie, <b>Actions</b> &gt; Retirer de la licence, et seulement après affecte Lina : sinon l\'outil refuse, le nombre maximal est atteint.',
    'Licence : Nom <code>Billetix Guichet 9</code>, Logiciel Billetix Guichet 9, Abonnement par appareil, Nombre <code>12</code>, Expiration <code>31/08/2027</code>, Fournisseur Billetix ; onglet Documents, associer la facture BTX-2026-0905. Tickets, catégorie Logiciel : un sur AUR-LT-0072 (ouvre sa fiche, onglet Tickets, « Nouveau ticket pour cet élément »), un sur AUR-BIL-03 et AUR-BIL-07 ensemble (dans le formulaire, champ Éléments, Associer chacun des deux). Catégories : Parc &gt; Logiciels, ouvre WinRAR puis 7-Zip.',
  ],
  solutionSteps: ['Gestion > Licences > Ajouter : Billetix Guichet 9, Abonnement par appareil, 12, 31/08/2027, Billetix. Onglet Documents : associer la facture.', 'Éléments affectés > Affecter à des ordinateurs : filtre AUR-BIL, cocher les 12.', 'Ticket Logiciel rattaché à AUR-LT-0072 (installation sans licence).', 'Adobe Acrobat Pro : retirer Pascal Huet, affecter Lina Caron.', 'Logiciels : WinRAR « Non autorisé », 7-Zip « Autorisé, libre ou gratuit ». Ticket Logiciel rattaché à AUR-BIL-03 et AUR-BIL-07.'],
  solve: S5 },
// ======================================================================= 6
{ id: 'btsparc-6', n: 6, title: 'Des contrats qui préviennent', level: 'Avancé', mins: 30, routers: {}, consoles: ['parc'], firstWindow: 'c:parc', start: 'contracts',
  brief: `<p>Lundi 30 novembre. Karim, le DSI, a signé un contrat de maintenance pour les caisses avec <b>Caisséo</b>, une société qu'Aurora ne connaissait pas. Il a aussi envoyé une lettre à <b>Bureautix</b>.</p>
  <ul><li>Enregistre Caisséo parmi les fournisseurs, avec le bon type de tiers.</li><li>Lis le contrat signé (Gestion &gt; Documents) et crée sa fiche. Tout doit venir du texte : numéro, type, dates, reconduction, préavis, coût.</li><li>Associe-lui les deux caisses et le document signé, et fais en sorte que l'outil prévienne avant la date limite pour dénoncer.</li><li>Lis la lettre à Bureautix et mets le contrat de location à jour, preuve à l'appui.</li></ul>${trace('comment tu passes d\'un contrat écrit à une fiche, et à quoi sert l\'alerte de préavis.')}`,
  objectives: [
    { t: 'Le fournisseur Caisséo existe, de type « Mainteneur »', c: L => !!CAISSEO(L) && CAISSEO(L).type === 'Mainteneur' },
    { t: 'Le contrat MNT-2026-208 existe : type Maintenance, fournisseur Caisséo, coût annuel de 780 €', c: L => { const c = caisseoCtr(L); return !!c && c.type === 'Maintenance' && !!CAISSEO(L) && c.supplier === CAISSEO(L).id && c.cost === 780; } },
    { t: 'Ses dates sont justes : l\'outil calcule une fin au 30/11/2028 et un dernier jour de dénonciation au 31/08/2028', c: L => { const c = caisseoCtr(L), i = c && X.contractInfo(L, c); return !!c && i.end === '2028-11-30' && i.deadline === '2028-08-31'; } },
    { t: 'La reconduction est tacite, par périodes de 12 mois, avec une alerte de préavis', c: L => { const c = caisseoCtr(L); return !!c && c.renewal === 'Tacite' && c.period === 12 && /Préavis/.test(c.alert); } },
    { t: 'Les deux caisses et le contrat signé sont associés', c: L => { const c = caisseoCtr(L); return !!c && same(c.items, [N(L, 'AUR-CAI-01').id, N(L, 'AUR-CAI-02').id]) && linked(L, /^Contrat Caisséo/, 'Contract', c.id); } },
    { t: 'Le contrat Bureautix est en « Résiliation envoyée », avec la lettre associée', c: L => Q.contract(L, 2).status === 'Résiliation envoyée' && linked(L, /^Lettre recommandée à Bureautix/, 'Contract', 2) },
  ],
  hints: [
    'Commence par le fournisseur : la liste « Fournisseur » du contrat ne propose que ceux qui existent. L\'introduction du contrat dit quel métier exerce Caisséo.',
    'Lis le contrat avec un crayon : article 3 pour le début et la durée, article 4 pour la reconduction, sa période et le préavis, article 8 pour le prix. Toutes les durées se saisissent en mois.',
    'Après l\'ajout, regarde le bloc « Échéances calculées par l\'outil » : la fin doit tomber le 30/11/2028 et le dernier jour pour dénoncer le 31/08/2028. Sinon, relis la date de début, la durée et le préavis.',
    'Fournisseurs &gt; Ajouter : <code>Caisséo</code>, Mainteneur. Contrats &gt; Ajouter : Nom au choix, Numéro <code>MNT-2026-208</code>, Maintenance, Caisséo, début <code>01/12/2026</code>, durée <code>24</code>, préavis <code>3</code>, reconduction Tacite, période <code>12</code>, coût <code>780</code>, alertes Préavis. Onglet Éléments : AUR-CAI-01 et AUR-CAI-02. Onglet Documents : le contrat signé. Contrat de location Bureautix : statut Résiliation envoyée, onglet Documents, la lettre recommandée.',
  ],
  solutionSteps: ['Gestion > Fournisseurs > Ajouter : Caisséo, Mainteneur.', 'Gestion > Contrats > Ajouter : MNT-2026-208, Maintenance, Caisséo, 01/12/2026, 24 mois, préavis 3, Tacite, période 12, 780, alerte Préavis.', 'Onglet Éléments : AUR-CAI-01 et AUR-CAI-02. Onglet Documents : contrat signé.', 'Contrat de location Bureautix : Résiliation envoyée, et lettre recommandée associée.'],
  solve: S6 },
// ======================================================================= 7
{ id: 'btsparc-7', n: 7, title: 'Contrôler sans espionner', level: 'Avancé', mins: 30, routers: {}, consoles: ['parc'], firstWindow: 'c:parc', start: 'documents',
  brief: `<p>Jeudi 3 décembre. Léa te confie le contrôle semestriel du respect de la charte. Elle insiste : « Tu constates, tu signales, tu ne juges pas. »</p>
  <ul><li>Relis la <b>charte</b> et la <b>procédure de contrôle</b> (Gestion &gt; Documents). Elles disent quoi regarder et comment signaler.</li><li>Trouve les écarts dans la liste des logiciels et dans les actifs non gérés. Il y en a trois. Un usage toléré par la charte n'est pas un écart.</li><li>Pour chacun : un ticket conforme à la procédure, avec une description factuelle d'au moins une phrase.</li><li>Classe les logiciels en cause.</li><li>Termine par un document de rubrique <b>Rapport</b> qui résume le contrôle, associé aux deux ordinateurs d'Aurora concernés.</li></ul>${trace('sur quels textes repose ton contrôle, ce que tu as refusé de regarder, et comment tu as rédigé les constats.')}`,
  objectives: [
    { t: 'Le logiciel de partage de fichiers est signalé par un ticket conforme à la procédure', c: L => tk(L, 'Écart à la charte', t => on(t, N(L, 'AUR-LT-0073')) && t.type === 'Incident' && t.tech === 'lea.martin' && facts(t)).length === 1 },
    { t: 'L\'outil de prise en main à distance est signalé par un ticket conforme à la procédure', c: L => tk(L, 'Écart à la charte', t => on(t, N(L, 'AUR-BTQ-04')) && t.type === 'Incident' && t.tech === 'lea.martin' && facts(t)).length === 1 },
    { t: 'L\'appareil personnel est signalé par un ticket, sans être converti en élément du parc', c: L => !theo(L).to && tk(L, 'Écart à la charte', t => t.items.some(i => i.t === 'Unmanaged' && i.id === 2) && t.type === 'Incident' && t.tech === 'lea.martin' && facts(t)).length === 1 },
    { t: 'Trois écarts signalés, un ticket par constat, et aucun ticket pour un usage toléré', c: L => { const l = tk(L, 'Écart à la charte', () => true); return l.length === 3 && l.every(t => t.items.length === 1) && !l.some(t => on(t, N(L, 'AUR-LT-0071'))); } },
    { t: 'Les deux logiciels en cause sont classés « Non autorisé »', c: L => L.swCat.qbt === 'Non autorisé' && L.swCat.any === 'Non autorisé' },
    { t: 'Un document « Rapport » d\'au moins deux phrases est associé aux deux ordinateurs', c: L => L.docs.some(d => d.cat === 'Rapport' && (d.body.text || []).join(' ').length >= 80 && ['AUR-LT-0073', 'AUR-BTQ-04'].every(n => d.links.some(k => k.id === N(L, n).id))) },
  ],
  hints: [
    'Ouvre d\'abord la procédure de contrôle. Elle limite ton regard à deux listes : <b>Parc &gt; Logiciels</b> et <b>Parc &gt; Actifs non gérés</b>. Repère les logiciels « à classer », puis cherche dans la charte l\'article qui en parle.',
    'Article 3 : ni partage de fichiers, ni prise en main à distance installée soi-même. Article 2 : pas d\'appareil personnel sur le réseau interne. Article 4 : écouter de la musique est toléré, donc Spotify n\'est pas un écart.',
    'Le plus sûr pour rattacher l\'élément : pars de lui. Ouvre le logiciel, onglet Installations, puis l\'ordinateur, onglet Tickets, « Nouveau ticket pour cet élément ». Pour l\'appareil inconnu, le bouton « Nouveau ticket » est sur sa ligne. N\'oublie pas « Attribué à » : Léa Martin.',
    'Trois tickets Incident, catégorie « Écart à la charte », attribués à Léa Martin : qBittorrent sur AUR-LT-0073 (article 3), AnyDesk sur AUR-BTQ-04 (article 3), PORTABLE-THEO sur le réseau interne (article 2). Description type : « qBittorrent 5.1.2 relevé par l\'inventaire du 03/12/2026 sur AUR-LT-0073. Charte, article 3. » Dans Logiciels, classe les deux en Non autorisé. Gestion &gt; Documents &gt; Ajouter : rubrique Rapport, un court résumé ; puis associe-le depuis la fiche des deux ordinateurs, onglet Documents.',
  ],
  solutionSteps: ['Lire la charte et la procédure de contrôle.', 'Trois tickets Incident, « Écart à la charte », attribués à Léa Martin : AUR-LT-0073 (qBittorrent), AUR-BTQ-04 (AnyDesk), PORTABLE-THEO.', 'Logiciels : qBittorrent et AnyDesk « Non autorisé ».', 'Documents > Ajouter : un rapport de contrôle, associé à AUR-LT-0073 et AUR-BTQ-04.'],
  solve: S7 },
// ======================================================================= 8
{ id: 'btsparc-8', n: 8, title: 'La billetterie avant la visite d\'Ondalis', level: 'Avancé', mins: 40, routers: {}, consoles: ['parc'], firstWindow: 'c:parc', start: 'home',
  brief: `<p>Lundi 14 décembre. Demain, un consultant d'Ondalis vient vérifier que la gestion du parc respecte le référentiel. Karim te confie toute la billetterie. Le week-end a été agité : un guichet a été cambriolé, et un technicien de passage a réinstallé un poste.</p>
  <ul><li>Une machine de la billetterie a perdu son nom : l'historique de sa fiche raconte tout.</li><li>Le portable <b>AUR-LT-0085</b> remplace celui qui était reparti. Le bon de livraison BL-61544 est arrivé : enregistre l'achat (fournisseur, commande, garantie), il est au stock du siège.</li><li>Le poste du guichet 12 a été volé. Le récépissé de plainte, le reçu remis par la police, est dans les documents.</li><li>Sa licence Billetix est libre : règle enfin le cas du portable AUR-LT-0072, qui en utilisait une sans droit.</li><li>Le contrat de support de Billetix n'a aucune date : l'outil ne préviendra personne.</li><li>L'inventaire du matin a peut-être relevé un nouvel écart à la charte sur un guichet.</li><li>Termine par un <b>Rapport</b> pour Karim : ce qui est fait, ce qui reste à faire. Associe-le à la fiche du poste volé.</li></ul>${trace('la situation trouvée, tes décisions dans l\'ordre, et le chiffre de qualité des fiches avant et après.')}`,
  objectives: [
    { t: 'Le poste réinstallé a retrouvé son nom conforme au référentiel', c: L => !N(L, 'DESKTOP-5TR8KQ2') && !!N(L, 'AUR-BIL-06') },
    { t: 'AUR-LT-0085 : « En stock » au siège, fournisseur, commande et garantie jusqu\'au 09/12/2029', c: L => { const a = N(L, 'AUR-LT-0085'); return has(a, { status: 'En stock', loc: 'Siège > Stock informatique', 'ic.supplier': DISTRI, 'ic.order': 'CMD-2026-0147' }) && X.wEnd(a.ic) === '2029-12-09'; } },
    { t: 'AUR-BIL-12 est « Volé ou perdu », avec le récépissé de plainte associé', c: L => { const a = N(L, 'AUR-BIL-12'); return has(a, { status: 'Volé ou perdu' }) && linked(L, /^Récépissé/, 'Computer', a.id); } },
    { t: 'La licence Billetix du poste volé est passée à AUR-LT-0072, sans dépassement', c: L => { const l = bilLic(L); return !l.items.includes(N(L, 'AUR-BIL-12').id) && l.items.includes(N(L, 'AUR-LT-0072').id) && l.items.length === 12 && l.qty === 12 && !l.over; } },
    { t: 'Le contrat BTX-SUP-2025-044 a ses dates et une alerte de préavis : dernier jour pour dénoncer, le 29/02/2028', c: L => { const c = L.contracts.find(z => z.num === 'BTX-SUP-2025-044'); return !!c && X.contractInfo(L, c).deadline === '2028-02-29' && c.renewal === 'Tacite' && /Préavis/.test(c.alert); } },
    { t: 'Le nouvel écart à la charte est signalé par un ticket attribué à Léa Martin', c: L => tk(L, 'Écart à la charte', t => on(t, N(L, 'AUR-BIL-09')) && t.tech === 'lea.martin' && facts(t)).length === 1 },
    { t: 'Un rapport daté du jour est associé à la fiche du poste volé', c: L => L.docs.some(d => d.cat === 'Rapport' && d.date === L.today && (d.body.text || []).join(' ').length >= 80 && d.links.some(k => k.id === N(L, 'AUR-BIL-12').id)) },
  ],
  hints: [
    'Commence par le <b>tableau de bord</b> : le bloc « À surveiller » et « Voir les fiches à compléter » donnent la moitié de la liste. Ensuite, <b>Gestion &gt; Documents</b> : trois documents viennent d\'arriver.',
    'Le poste sans nom : ouvre DESKTOP-5TR8KQ2, onglet <b>Historique</b>. L\'ancien nom est barré. Pour l\'écart à la charte, <b>Parc &gt; Logiciels</b> : un logiciel « Non autorisé » a une installation de plus que la dernière fois.',
    'Licence Billetix : retire d\'abord AUR-BIL-12 (coche, Actions &gt; Retirer de la licence), puis affecte AUR-LT-0072. Contrat Billetix : tout est dans les articles 4 et 5 du contrat signé. Vérifie ensuite le bloc des échéances calculées.',
    'Dans l\'ordre : 1) DESKTOP-5TR8KQ2 devient <code>AUR-BIL-06</code>. 2) AUR-LT-0085 : En stock, Siège &gt; Stock informatique, Distrinet, <code>CMD-2026-0147</code>, garantie <code>10/12/2026</code>, <code>36</code> mois. 3) AUR-BIL-12 : associe le récépissé, statut Volé ou perdu. 4) Licence Billetix : retirer AUR-BIL-12, affecter AUR-LT-0072. 5) Contrat BTX-SUP-2025-044 : <code>01/09/2025</code>, <code>36</code>, préavis <code>6</code>, Tacite, période <code>12</code>, alertes Préavis. 6) Ticket « Écart à la charte » pour AnyDesk sur AUR-BIL-09, attribué à Léa Martin. 7) Document de rubrique Rapport, associé à AUR-BIL-12.',
  ],
  solutionSteps: ['DESKTOP-5TR8KQ2 : l\'historique montre AUR-BIL-06, remettre ce nom.', 'AUR-LT-0085 : En stock, Siège > Stock informatique, Distrinet, CMD-2026-0147, garantie 10/12/2026 pour 36 mois.', 'AUR-BIL-12 : associer le récépissé, Volé ou perdu. Licence Billetix : le retirer, affecter AUR-LT-0072.', 'Contrat Billetix : 01/09/2025, 36 mois, préavis 6, Tacite, 12 mois, alerte Préavis.', 'Ticket « Écart à la charte » (AnyDesk, AUR-BIL-09), attribué à Léa Martin.', 'Document Rapport, associé à AUR-BIL-12.'],
  solve: S8 },
];
})(typeof window !== 'undefined' ? window : globalThis);

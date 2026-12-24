/* Uptime · BTS SIO SISR — Protéger les données personnelles. Modèle métier (sans DOM) de l'outil « Aurora Vie privée » :
   serveur de fichiers, entretiens et pistes de recensement, registre des traitements (art. 30 du RGPD), formulaires de
   collecte, durées et purge, risques et mesures, demandes d'exercice de droits, violations, téléservice de notification,
   charte et supports de sensibilisation. L est du JSON pur : toute modification passe par X.act(L, op, args), qui renvoie
   true ou un message d'erreur en français. Temps : minutes depuis le 29 décembre 2026, 0 h 00 (jour 1). */
(function (G) {
'use strict';
const X = G.RGPD = {};
// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const p2 = n => String(n).padStart(2, '0');
const BASE = Date.UTC(2026, 11, 29), DAY = 1440;
const dt = t => new Date(BASE + t * 60000);
const at = (d, h = 0, m = 0) => (d - 1) * DAY + h * 60 + m;               // jour 1 = 29 décembre 2026 (14 = 11 janvier 2027, 38 = 4 février 2027)
const fmtD = t => { const d = dt(t); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
const fmt = t => { const d = dt(t); return `${fmtD(t)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const dur = m => { const a = Math.abs(Math.round(m)); if (a < 60) return `${a} min`; const h = Math.floor(a / 60); if (h < 72) return `${h} h${a % 60 ? ' ' + p2(a % 60) : ''}`; const j = Math.floor(h / 24); return `${j} jours`; };
// même quantième le mois suivant (dernier jour du mois s'il n'existe pas)
const addMonths = (t, n) => { const d = dt(t), y = d.getUTCFullYear(), mo = d.getUTCMonth() + n; const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(); return Math.round((Date.UTC(y, mo, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes()) - BASE) / 60000); };
const months = n => n == null || n === '' ? '—' : n === 999 ? 'Illimitée' : n < 24 && n % 12 ? `${n} mois` : n === 12 ? '1 an' : `${n / 12} ans`;
const same = (a, b) => a.length === b.length && a.slice().sort().join() === b.slice().sort().join();
const words = s => String(s || '').trim().split(/\s+/).filter(w => w.length > 1).length;
X.util = { clone, esc, at, fmt, fmtD, dur, addMonths, months, same, words, DAY };

// ===================================================================== vocabulaire de l'outil
X.BASES = [
  ['a', 'Consentement', 'art. 6.1.a', 'La personne a dit oui, librement, pour un but précis. Elle peut changer d\'avis à tout moment.'],
  ['b', 'Contrat', 'art. 6.1.b', 'Il faut ces données pour exécuter un contrat avec la personne, ou pour le préparer à sa demande.'],
  ['c', 'Obligation légale', 'art. 6.1.c', 'Un texte impose ce traitement à l\'organisme.'],
  ['d', 'Intérêts vitaux', 'art. 6.1.d', 'Une vie est en jeu. Base très rare en entreprise.'],
  ['e', 'Mission d\'intérêt public', 'art. 6.1.e', 'L\'organisme remplit une mission de service public.'],
  ['f', 'Intérêt légitime', 'art. 6.1.f', 'L\'organisme a un intérêt réel et raisonnable, qui ne pèse pas trop sur les droits des personnes.'],
];
X.PERS = [['sal', 'Salariés'], ['cand', 'Candidats à un emploi'], ['cli', 'Clients'], ['abo', 'Abonnés et prospects'], ['enf', 'Enfants'], ['par', 'Parents ou responsables légaux'], ['vis', 'Visiteurs'], ['fou', 'Contacts chez les fournisseurs']];
X.DATA = [['id', 'Identité (nom, prénom, âge)'], ['coord', 'Coordonnées (courriel, téléphone, adresse)'], ['pro', 'Vie professionnelle (CV, poste, horaires)'], ['fin', 'Données bancaires ou de paiement'], ['nir', 'Numéro de sécurité sociale (NIR)'], ['img', 'Images et vidéos'], ['log', 'Données de connexion (journaux, adresses IP)'], ['pass', 'Passages et déplacements'], ['achat', 'Achats et préférences']];
X.SENS = [['sante', 'Santé (allergie, handicap, arrêt de travail)'], ['relig', 'Convictions religieuses ou philosophiques'], ['polit', 'Opinions politiques'], ['synd', 'Appartenance syndicale'], ['orig', 'Origine raciale ou ethnique'], ['sexe', 'Vie ou orientation sexuelle'], ['bio', 'Biométrie servant à identifier (empreinte, visage)'], ['gen', 'Données génétiques']];
X.DEST = [['rh', 'Ressources humaines'], ['compta', 'Comptabilité'], ['com', 'Communication'], ['bout', 'Boutique'], ['bill', 'Billetterie'], ['sport', 'Encadrants sportifs'], ['sur', 'Sûreté'], ['dsi', 'Service informatique'], ['recr', 'Responsable qui recrute'], ['org', 'Organismes sociaux et administration fiscale'], ['tous', 'Tout le personnel']];
X.ST = [['', 'Aucun'], ['ondalis', 'Ondalis (maintenance informatique)'], ['mailflot', 'MailFlot (envoi des lettres d\'information)'], ['ticketplus', 'TicketPlus (billetterie en ligne)'], ['paynet', 'PayNet RH (logiciel de paie)'], ['fidelio', 'Fidélio (cartes de fidélité)']];
X.TRANSFER = [['', '— Choisir —'], ['non', 'Aucun transfert hors de l\'Union européenne'], ['adeq', 'Vers un pays reconnu adéquat (art. 45)'], ['cct', 'Encadré par des clauses types (art. 46)'], ['sans', 'Transfert sans garantie identifiée']];
X.DURS = [['', '— Choisir —'], [1, '1 mois'], [3, '3 mois'], [6, '6 mois'], [12, '1 an'], [24, '2 ans'], [36, '3 ans'], [60, '5 ans'], [120, '10 ans'], [999, 'Illimitée']];
X.FROM = [['', '— Choisir —'], ['collecte', 'à partir de l\'enregistrement'], ['contact', 'à partir du dernier contact'], ['fin', 'après la fin du contrat ou de la relation'], ['event', 'après la fin de l\'événement ou de la commande']];
X.ARCH = [['', 'Pas d\'archive'], [60, 'Archive jusqu\'à 5 ans'], [120, 'Archive jusqu\'à 10 ans']];
X.MEASURES = [
  ['acl', 'Accès réservé aux personnes habilitées', ['acces', 'modif'], 'Seul le groupe qui en a besoin ouvre le dossier.'],
  ['mfa', 'Double authentification', ['acces'], 'Un mot de passe volé ne suffit plus.'],
  ['chiff', 'Chiffrement des disques et des clés', ['acces'], 'Le contenu d\'un appareil perdu reste illisible.'],
  ['sauv', 'Sauvegarde régulière et testée', ['perte', 'modif'], 'On retrouve la dernière bonne version.'],
  ['journ', 'Journalisation des accès', ['acces', 'modif'], 'On sait qui a consulté ou modifié quoi, et quand.'],
  ['min', 'Minimisation : ne plus collecter l\'inutile', ['acces'], 'Ce qu\'on n\'a pas ne peut pas fuiter.'],
  ['purge', 'Suppression à l\'échéance', ['acces'], 'Moins de données anciennes, moins de victimes possibles.'],
  ['sens', 'Sensibilisation des utilisateurs', ['acces', 'perte'], 'Moins d\'erreurs, alertes plus rapides.'],
];
X.EVENTS = [['acces', 'Accès illégitime', 'Quelqu\'un lit des données qu\'il ne devrait pas voir', 'confidentialité'], ['modif', 'Modification non désirée', 'Les données deviennent fausses', 'intégrité'], ['perte', 'Disparition', 'Les données ne sont plus disponibles', 'disponibilité']];
X.LEVELS = ['Négligeable', 'Limitée', 'Importante', 'Maximale'];
X.lbl = (list, k) => { const x = list.find(y => String(y[0]) === String(k)); return x ? x[1] : '—'; };

// ===================================================================== registre : fiches de référence
// Valeurs attendues d'une fiche, et latitude acceptée (ok) quand plusieurs réponses se défendent.
const REF = {
  paie: { name: 'Paie et administration du personnel', service: 'Ressources humaines', fin: 'Calculer et verser les salaires, faire les déclarations sociales et gérer les dossiers du personnel.', base: 'c', pers: ['sal'], data: ['id', 'coord', 'pro', 'fin', 'nir'], sens: ['sante'], dest: ['rh', 'compta', 'org'], st: 'paynet', transfer: 'non', n: 60, from: 'fin', arch: '', mes: ['acl', 'mfa', 'sauv'] },
  video: { name: 'Vidéosurveillance de la réserve et des entrées du siège', service: 'Sûreté', fin: 'Protéger les personnes et les biens, et identifier l\'auteur d\'un vol ou d\'une agression.', base: 'f', pers: ['sal', 'vis'], data: ['img'], sens: [], dest: ['sur'], st: '', transfer: 'non', n: 1, from: 'collecte', arch: '', mes: ['acl', 'journ'] },
  billets: { name: 'Billetterie en ligne', service: 'Billetterie', fin: 'Vendre les billets, les envoyer et contrôler les entrées.', base: 'b', pers: ['cli'], data: ['id', 'coord', 'fin', 'achat'], sens: [], dest: ['bill', 'compta'], st: 'ticketplus', transfer: 'non', n: 36, from: 'fin', arch: 120, mes: ['acl', 'mfa', 'sauv'] },
  support: { name: 'Assistance informatique (tickets)', service: 'Informatique', fin: 'Traiter les demandes de dépannage des salariés et garder une trace des solutions.', base: 'f', pers: ['sal'], data: ['id', 'coord', 'log'], sens: [], dest: ['dsi'], st: 'ondalis', transfer: 'non', n: 24, from: 'event', arch: '', mes: ['acl', 'sauv'] },
  fourn: { name: 'Contacts des fournisseurs', service: 'Comptabilité', fin: 'Passer les commandes et payer les factures des fournisseurs.', base: 'f', pers: ['fou'], data: ['id', 'coord'], sens: [], dest: ['compta', 'dsi'], st: '', transfer: 'non', n: 36, from: 'fin', arch: 120, mes: ['acl', 'sauv'] },
  recrut: { name: 'Recrutement', service: 'Ressources humaines', fin: 'Étudier les candidatures reçues et choisir la personne à embaucher.', base: 'b', pers: ['cand'], data: ['id', 'coord', 'pro'], sens: [], dest: ['rh', 'recr'], st: '', transfer: 'non', n: 24, from: 'contact', arch: '', mes: ['acl', 'purge'],
    ok: { base: ['b', 'f'], n: [1, 3, 6, 12, 24] },
    w: { base: 'Le candidat a postulé de lui-même : quelle base couvre ce qu\'on fait <b>avant</b> un contrat, à la demande de la personne ? L\'intérêt légitime se défend aussi. Le consentement, non : un candidat n\'est pas vraiment libre de refuser.', data: 'Relis la réponse de Julie : que contient un dossier de candidature ? Le numéro de sécurité sociale et le RIB ne servent qu\'après l\'embauche.', dest: 'Julie cite les deux personnes qui lisent les candidatures. Les autres n\'ont pas à les voir.', n: 'La CNIL donne un repère pour une candidature non retenue : deux ans au maximum.', from: 'Le délai part du dernier échange avec le candidat.', sens: 'Rien de sensible n\'est demandé à un candidat chez Aurora. Une donnée sensible qu\'on n\'a pas à collecter ne s\'inscrit pas : elle se refuse.' } },
  news: { name: 'Lettre d\'information et offres', service: 'Communication', fin: 'Envoyer par courriel l\'actualité du club et les offres de la boutique aux personnes inscrites.', base: 'a', pers: ['abo'], data: ['id', 'coord'], sens: [], dest: ['com'], st: 'mailflot', transfer: 'adeq', n: 36, from: 'contact', arch: '', mes: ['acl', 'purge'],
    ok: { data: [['coord'], ['id', 'coord'], ['id', 'coord', 'achat']], n: [12, 24, 36] },
    w: { base: 'Une offre envoyée par courriel à un particulier qui n\'est pas déjà client : la loi demande son accord <b>avant</b> l\'envoi.' } },
  stages: { name: 'Stages sportifs d\'été (8 à 16 ans)', service: 'Sport', fin: 'Inscrire les enfants aux stages, prévenir les parents et assurer la sécurité des enfants sur place.', base: 'b', pers: ['enf', 'par'], data: ['id', 'coord'], sens: ['sante'], dest: ['sport'], st: '', transfer: 'non', n: 12, from: 'event', arch: '', mes: ['acl', 'chiff', 'sauv', 'purge'],
    ok: { n: [1, 3, 6, 12], data: [['id', 'coord'], ['id', 'coord', 'fin']], dest: [['sport'], ['sport', 'compta']] },
    w: { base: 'Les parents achètent un stage : c\'est ce lien-là qui porte l\'inscription. L\'accord demandé pour les allergies s\'ajoute, au titre de l\'article 9.', sens: 'Une allergie, c\'est une information sur la santé.', pers: 'Qui figure dans le dossier ? L\'enfant, et l\'adulte qu\'on appelle en cas de problème.' } },
  badges: { name: 'Contrôle des accès au siège (badges et parking)', service: 'Sûreté', fin: 'Limiter l\'entrée aux personnes autorisées et savoir qui était présent en cas d\'incident.', base: 'f', pers: ['sal', 'vis'], data: ['id', 'pass'], sens: [], dest: ['sur'], st: '', transfer: 'non', n: 3, from: 'collecte', arch: '', mes: ['acl', 'journ'], ok: { n: [1, 3], pers: [['sal'], ['sal', 'vis']] } },
  contact: { name: 'Formulaire de contact du site', service: 'Communication', fin: 'Répondre aux questions que les internautes posent au club depuis le site.', base: 'f', pers: ['abo'], data: ['id', 'coord'], sens: [], dest: ['com'], st: '', transfer: 'non', n: 12, from: 'contact', arch: '', mes: ['acl', 'purge'] },
  floc: { name: 'Commandes de maillots floqués (carnet papier)', service: 'Boutique', fin: 'Préparer les maillots personnalisés et prévenir le client quand la commande est prête.', base: 'b', pers: ['cli'], data: ['id', 'coord', 'achat'], sens: [], dest: ['bout'], st: '', transfer: 'non', n: 3, from: 'event', arch: '', mes: ['acl', 'purge'] },
  logs: { name: 'Journaux de connexion', service: 'Informatique', fin: 'Détecter un accès anormal et comprendre un incident de sécurité.', base: 'f', pers: ['sal'], data: ['id', 'log'], sens: [], dest: ['dsi'], st: 'ondalis', transfer: 'non', n: 6, from: 'collecte', arch: '', mes: ['acl', 'purge'], ok: { n: [6, 12] } },
  fid: { name: 'Carte de fidélité de la boutique', service: 'Boutique', fin: 'Compter les points des clients inscrits et leur donner droit aux remises promises.', base: 'b', pers: ['cli'], data: ['id', 'coord', 'achat'], sens: [], dest: ['bout'], st: 'fidelio', transfer: 'non', n: 36, from: 'contact', arch: '', mes: ['acl', 'mfa', 'purge'],
    ok: { n: [12, 24, 36], base: ['b', 'a'], from: ['contact', 'fin'], dest: [['bout']] },
    w: { base: 'Le client adhère à un programme avec des avantages promis : quelle base décrit cet engagement réciproque ?', st: 'Relis le projet : qui héberge les cartes et les points ?' } },
};
X.REF = REF;
const FIELDS = ['fin', 'base', 'pers', 'data', 'sens', 'dest', 'st', 'transfer', 'n', 'from', 'mes'];
X.FIELD_LBL = { fin: 'Finalité', base: 'Base légale', pers: 'Personnes concernées', data: 'Catégories de données', sens: 'Données sensibles', dest: 'Destinataires', st: 'Sous-traitant', transfer: 'Transferts', n: 'Durée de conservation', from: 'Point de départ', mes: 'Mesures de sécurité' };
const ASK = {
  fin: 'La finalité dit <b>pourquoi</b>, en une phrase qu\'un client comprendrait. Dix mots au moins, un verbe d\'action.',
  base: 'La base légale ne tient pas. Quelle est la vraie raison qui donne le droit de faire ce traitement ?',
  pers: 'Qui sont les gens dans ce fichier ? Il en manque, ou il y en a trop.',
  data: 'La liste des données ne correspond pas à la réalité décrite par le service.',
  sens: 'Vérifie les données sensibles : l\'article 9 en donne la liste exacte.',
  dest: 'Qui lit vraiment ces données ? Le registre décrit la réalité, pas l\'organigramme.',
  st: 'Un prestataire touche-t-il à ces données pour notre compte ?',
  transfer: 'Dis-moi si les données sortent de l\'Union européenne, et avec quelle garantie.',
  n: 'La durée ne va pas : elle doit suivre le but, un texte ou un repère de la CNIL.',
  from: 'Une durée sans point de départ ne veut rien dire : à partir de quand compte-t-on ?',
  mes: 'Je veux au moins deux mesures de sécurité, dont l\'accès réservé aux personnes habilitées.',
};
// champs d'une fiche à reprendre : [[champ, remarque de la DPO]]
X.gaps = (f, only) => {
  const r = REF[f.k]; if (!r) return []; const ok = r.ok || {}, out = [];
  const bad = (k) => out.push([k, (r.w && r.w[k]) || ASK[k]]);
  for (const k of only || FIELDS) {
    const v = f[k];
    if (k === 'fin') { if (words(v) < 8) bad(k); }
    else if (k === 'mes') { if (!(v || []).includes('acl') || v.length < 2) bad(k); }
    else if (Array.isArray(r[k])) { const sets = ok[k] || [r[k]]; if (!sets.some(s => same(s, v || []))) bad(k); }
    else { const set = ok[k] || [r[k]]; if (!set.map(String).includes(String(v == null ? '' : v))) bad(k); }
  }
  return out;
};
const seqId = L => 'T-' + p2(++L.seq.fiche);
const blank = (L, k, name, service) => ({ id: seqId(L), k, name, service, fin: '', base: '', pers: [], data: [], sens: [], dest: [], st: '', transfer: '', n: '', from: '', arch: '', mes: [], status: 'Brouillon', risk: {}, review: null });
// crée (ou complète) une fiche conforme : état de départ des missions et solutions
X.fill = (L, k, over) => { let f = L.fiches.find(x => x.k === k); const r = REF[k]; if (!f) { f = blank(L, k, r.name, r.service); L.fiches.push(f); } for (const x of ['fin', 'base', 'st', 'transfer', 'n', 'from', 'arch']) f[x] = r[x]; for (const x of ['pers', 'data', 'sens', 'dest', 'mes']) f[x] = r[x].slice(); f.status = 'Validée'; Object.assign(f, over || {}); return f; };
X.fiche = (L, k) => L.fiches.find(f => f.k === k || f.id === k);

// Compte rendu d'entretien affiché à côté de la fiche : la matière première du registre.
X.NOTES = {
  recrut: ['Julie Garnier, RH', [['Pourquoi ?', 'Pour étudier les candidatures reçues et choisir qui embaucher.'], ['Quelles données ?', 'Nom, prénom, courriel, téléphone, CV, poste visé. Le numéro de sécurité sociale et le RIB, on les demande après l\'embauche, dans le dossier de paie.'], ['Qui les lit ?', 'Moi, et la personne qui recrute dans le service. C\'est tout.'], ['Où ?', 'Dans un tableur sur notre serveur, en France. Aucun prestataire n\'y touche.'], ['Combien de temps ?', 'Je n\'ai jamais rien effacé. Il y a une règle ? Je veux bien garder les bons profils un moment après notre dernier échange.']]],
  news: ['Emma Fontaine, Communication', [['Pourquoi ?', 'Envoyer par courriel les nouvelles du club et les offres de la boutique, à des gens qui s\'inscrivent sur le site.'], ['Quelles données ?', 'Le courriel, et le prénom si la personne le donne.'], ['Qui les lit ?', 'Mon équipe. MailFlot envoie les messages pour nous.'], ['Où ?', 'Chez MailFlot, une société canadienne. Nora a vérifié : ce contrat relève de la décision d\'adéquation de la Commission européenne.'], ['Combien de temps ?', 'Je pensais trois ans après le dernier signe de vie.']]],
  stages: ['Loïc Marchand, intendant', [['Pourquoi ?', 'Inscrire les enfants, prévenir les parents, éviter un accident d\'allergie.'], ['Quelles données ?', 'Nom et date de naissance de l\'enfant, parent à prévenir, téléphone, allergies.'], ['Qui les lit ?', 'Les encadrants du stage.'], ['Où ?', 'Sur le serveur, dossier Sport. Aucun prestataire.'], ['Combien de temps ?', 'Un an après le stage, c\'est largement assez.']]],
  fid: ['Sonia Pereira, boutique', [['Pourquoi ?', 'Compter les points des clients inscrits et leur donner les remises promises par le règlement de la carte.'], ['Quelles données ?', 'Nom, courriel, achats. Le mois d\'anniversaire si le client veut un cadeau.'], ['Qui les lit ?', 'Les vendeurs de la boutique, personne d\'autre chez nous.'], ['Où ?', 'Chez Fidélio, qui héberge les cartes en France. Le contrat de sous-traitance est signé.'], ['Combien de temps ?', 'Trois ans sans passage en caisse, puis on supprime.'], ['Comment c\'est protégé ?', 'Chaque vendeur a son compte, avec double authentification.']]],
};

// ===================================================================== serveur de fichiers et ordinateurs
X.GROUPS = ['Tout le monde', 'GRP-RH', 'GRP-Sport', 'GRP-Boutique', 'GRP-Communication', 'GRP-Surete', 'GRP-Technique', 'GRP-Informatique'];
const FOLDERS = [
  { id: 'rh', name: 'RH', perms: [['GRP-RH', 'Modification'], ['GRP-Informatique', 'Contrôle total']], saved: true },
  { id: 'sport', name: 'Sport', perms: [['Tout le monde', 'Modification'], ['GRP-Sport', 'Modification'], ['GRP-Informatique', 'Contrôle total']], saved: false },
  { id: 'boutique', name: 'Boutique', perms: [['GRP-Boutique', 'Modification'], ['GRP-Informatique', 'Contrôle total']], saved: true },
  { id: 'com', name: 'Communication', perms: [['GRP-Communication', 'Modification'], ['GRP-Informatique', 'Contrôle total']], saved: true },
  { id: 'surete', name: 'Sûreté', perms: [['GRP-Surete', 'Modification'], ['GRP-Informatique', 'Contrôle total']], saved: true },
  { id: 'tech', name: 'Technique', perms: [['GRP-Technique', 'Modification'], ['GRP-Informatique', 'Contrôle total']], saved: true },
];
// truth : 'non' (aucune donnée personnelle), 'perso', 'sens' (dont des données sensibles)
X.FILES = [
  { id: 'stock', dir: 'boutique', name: 'stock-maillots.xlsx', size: '48 Ko', mod: '08/01/2027', cols: ['Référence', 'Article', 'Taille', 'Quantité'], rows: [['MD-27-M', 'Maillot domicile', 'M', '142'], ['MD-27-L', 'Maillot domicile', 'L', '96'], ['EC-26', 'Écharpe', 'unique', '310']], truth: 'non', why: 'Des articles et des quantités : aucune ligne ne parle d\'une personne.' },
  { id: 'cand', dir: 'rh', name: 'candidatures-2021-2026.xlsx', size: '1,2 Mo', mod: '11/01/2027', cols: ['Nom', 'Courriel', 'Poste visé', 'Reçue le', 'Suite'], rows: [['Adèle Morin', 'adele.morin@exemple.fr', 'Vendeuse', '03/12/2026', 'Entretien'], ['Yanis Cordier', 'y.cordier@exemple.fr', 'Agent d\'accueil', '18/05/2023', 'Refusée'], ['Lou Marchal', 'lou.marchal@exemple.fr', 'Comptable', '09/09/2021', 'Refusée']], truth: 'perso', why: 'Un nom, un courriel, un parcours : ces données désignent directement quelqu\'un.' },
  { id: 'stage', dir: 'sport', name: 'stages-ete-inscriptions.xlsx', size: '220 Ko', mod: '02/09/2026', cols: ['Enfant', 'Né le', 'Parent à prévenir', 'Téléphone', 'Santé'], rows: [['Maël G.', '14/03/2016', 'S. Garcin', '06 00 00 00 11', 'Allergie arachide, stylo d\'adrénaline'], ['Jade T.', '02/11/2014', 'P. Tessier', '06 00 00 00 12', 'RAS'], ['Ilyan B.', '27/07/2013', 'N. Bastide', '06 00 00 00 13', 'Asthme, ventoline']], truth: 'sens', why: 'Une allergie ou un asthme sont des données de santé : elles font partie des données sensibles de l\'article 9. En plus, il s\'agit d\'enfants.' },
  { id: 'temp', dir: 'tech', name: 'temperatures-salle-serveurs.csv', size: '91 Ko', mod: '11/01/2027', cols: ['Date', 'Sonde', 'Température'], rows: [['11/01/2027 08:00', 'Allée froide', '21,4 °C'], ['11/01/2027 09:00', 'Allée froide', '21,6 °C'], ['11/01/2027 10:00', 'Allée chaude', '29,8 °C']], truth: 'non', why: 'Des mesures de capteurs : personne derrière ces lignes.' },
  { id: 'export', dir: 'com', name: 'export-abonnes-2024.csv', size: '640 Ko', mod: '12/02/2024', cols: ['Courriel', 'Prénom', 'Inscrit le'], rows: [['m.oliveira@exemple.fr', 'Marta', '06/01/2022'], ['kevin.r@exemple.fr', 'Kevin', '19/03/2023'], ['anne.lise@exemple.fr', 'Anne-Lise', '30/11/2023']], truth: 'perso', why: 'Une adresse de courriel suffit à joindre et à reconnaître quelqu\'un.' },
  { id: 'badge', dir: 'surete', name: 'journal-badges-novembre.csv', size: '310 Ko', mod: '01/12/2026', cols: ['Date et heure', 'Porte', 'N° de badge'], rows: [['30/11/2026 07:52', 'Entrée siège', '004518'], ['30/11/2026 07:58', 'Réserve', '004211'], ['30/11/2026 19:47', 'Entrée siège', '004518']], truth: 'perso', why: 'Pas de nom, mais Aurora sait à qui appartient le badge 004518. La personne est identifiable <b>indirectement</b> : ce sont des données personnelles.' },
  { id: 'ventes', dir: 'boutique', name: 'ventes-par-mois-2026.xlsx', size: '22 Ko', mod: '01/12/2026', cols: ['Mois', 'Tickets', 'Chiffre d\'affaires'], rows: [['Septembre', '1 204', '58 310 €'], ['Octobre', '1 377', '66 945 €'], ['Novembre', '1 512', '74 020 €']], truth: 'non', why: 'Des totaux par mois : impossible de revenir à un client précis.' },
  { id: 'plaque', dir: 'surete', name: 'plaques-parking.xlsx', size: '18 Ko', mod: '20/11/2026', cols: ['Plaque', 'Place', 'Autorisée jusqu\'au'], rows: [['GH-000-AA', 'P12', '31/12/2027'], ['FK-000-BB', 'P13', '31/12/2027'], ['DZ-000-CC', 'Visiteur 2', '15/12/2026']], truth: 'perso', why: 'Une plaque mène au titulaire du véhicule : identification indirecte, donc donnée personnelle.' },
  { id: 'arret', dir: 'rh', name: 'arrets-de-travail-2026.xlsx', size: '64 Ko', mod: '09/12/2026', cols: ['Matricule', 'Du', 'Au', 'Type'], rows: [['A-0217', '02/11/2026', '13/11/2026', 'Maladie'], ['A-0141', '17/11/2026', '20/11/2026', 'Accident du travail'], ['A-0302', '01/12/2026', '12/12/2026', 'Maladie']], truth: 'sens', why: 'Un arrêt maladie renseigne sur la santé. Le matricule ne protège pas : les RH savent qui est A-0217.' },
  { id: 'menu', dir: 'sport', name: 'planning-terrains.xlsx', size: '35 Ko', mod: '07/01/2027', cols: ['Jour', 'Terrain', 'Créneau', 'Équipe'], rows: [['Lundi', 'Synthétique 1', '17 h - 19 h', 'U15'], ['Mardi', 'Synthétique 2', '18 h - 20 h', 'Seniors'], ['Mercredi', 'Halle', '14 h - 16 h', 'U11']], truth: 'non', why: 'Un terrain, un horaire, une catégorie d\'équipe : aucune personne n\'est désignée.' },
];
X.CLASSES = [['non', 'Aucune donnée personnelle'], ['perso', 'Données personnelles'], ['sens', 'Données personnelles, dont sensibles']];
const POSTES = [
  { id: 'PC-SPORT-04', user: 'Entraîneurs (portable prêté)', os: 'Windows 11', crypt: false, copies: ['stages-ete-inscriptions.xlsx'] },
  { id: 'PC-RH-02', user: 'Julie Garnier', os: 'Windows 11', crypt: true, copies: [] },
  { id: 'PC-BOUT-01', user: 'Caisse de la boutique', os: 'Windows 11', crypt: true, copies: [] },
];

// ===================================================================== entretiens et pistes de recensement
X.QUESTIONS = [['quoi', 'Quels fichiers ou listes utilisez-vous ?'], ['qui', 'Qui les consulte, et qui les reçoit ?'], ['temps', 'Combien de temps les gardez-vous ?'], ['papier', 'Avez-vous autre chose : papier, formulaire, caméra, appli ?']];
X.ITW = [
  { id: 'rh', who: 'Julie Garnier', role: 'Gestionnaire RH', a: {
    quoi: ['Un tableur des candidatures : nom, courriel, téléphone, CV, poste visé. Et les arrêts de travail, pour établir la paie.', ['cand', 'arret']],
    qui: ['Les candidatures : moi, et la personne qui recrute dans le service. C\'est tout. Aucun prestataire, tout reste sur notre serveur en France.', []],
    temps: ['Honnêtement ? Le tableur remonte à 2021. Je n\'ai jamais rien effacé.', []],
    papier: ['Non, j\'ai tout numérisé l\'an dernier.', []] } },
  { id: 'com', who: 'Emma Fontaine', role: 'Chargée de communication', a: {
    quoi: ['La lettre d\'information : 9 400 abonnés, avec le courriel et le prénom.', ['news']],
    qui: ['Mon équipe, et MailFlot, le prestataire qui envoie. Il est au Canada ; Nora m\'a dit que ce pays est couvert par une décision d\'adéquation.', []],
    temps: ['Tant que les gens ne se désinscrivent pas.', []],
    papier: ['Il y a le formulaire de contact du site : les messages arrivent dans une boîte commune. Et un vieil export des abonnés traîne dans notre dossier.', ['contact', 'export']] } },
  { id: 'sport', who: 'Loïc Marchand', role: 'Intendant', a: {
    quoi: ['Les inscriptions aux stages d\'été : l\'enfant, sa date de naissance, le parent à prévenir, les allergies.', ['stages']],
    qui: ['Les encadrants du stage. Le dossier est ouvert à tout le monde, c\'est plus simple.', []],
    temps: ['On garde l\'année, au cas où un parent rappelle.', []],
    papier: ['Non. Enfin si : une copie du tableur sur le portable des entraîneurs.', []] } },
  { id: 'surete', who: 'Mehdi Bouzid', role: 'Responsable sûreté', a: {
    quoi: ['Le journal des badges : chaque passage, avec l\'heure et le numéro. Et la liste des plaques du parking, pour ouvrir la barrière.', ['badges', 'plaques']],
    qui: ['Mon équipe seulement.', []],
    temps: ['Trois mois pour les badges.', []],
    papier: ['Les caméras de la réserve et des entrées, bien sûr.', ['cam']] } },
  { id: 'bout', who: 'Sonia Pereira', role: 'Responsable de la boutique', a: {
    quoi: ['L\'état du stock de maillots. Rien sur les clients dedans.', ['stock']],
    qui: ['Les vendeurs.', []],
    temps: ['Le stock est recalculé chaque soir.', []],
    papier: ['Un carnet près de la caisse : nom, téléphone et flocage choisi pour chaque maillot personnalisé. C\'est du papier, ça ne compte pas, si ?', ['floc']] } },
  { id: 'dsi', who: 'Nathalie Roux', role: 'Administratrice systèmes', a: {
    quoi: ['Les journaux de connexion : qui s\'est connecté, quand, depuis quelle machine.', ['logs']],
    qui: ['L\'équipe informatique et Ondalis, notre prestataire de maintenance.', []],
    temps: ['Six mois, puis effacement automatique.', []],
    papier: ['Les relevés de température de la salle serveurs, mais ce sont des sondes.', ['temp']] } },
];
// do : 'fiche' (nouveau traitement), 'link' (déjà couvert par la fiche k), 'hors' (aucune donnée personnelle)
X.PISTES = {
  cand: { t: 'Tableur des candidatures', src: 'Entretien RH', do: 'link', k: 'recrut', w: 'Même but que la fiche Recrutement : on rattache, on ne crée pas de doublon.' },
  arret: { t: 'Tableur des arrêts de travail', src: 'Entretien RH', do: 'link', k: 'paie', w: 'Il sert à établir la paie : la fiche existe déjà.' },
  news: { t: 'Liste des abonnés à la lettre d\'information', src: 'Entretien Communication', do: 'fiche', k: 'news', w: 'Un but propre, aucune fiche : c\'est un traitement oublié.' },
  contact: { t: 'Formulaire de contact du site', src: 'Entretien Communication', do: 'fiche', k: 'contact', w: 'Répondre à des internautes est un but différent de l\'envoi d\'une lettre.' },
  export: { t: 'Export des abonnés de 2024 (CSV)', src: 'Entretien Communication', do: 'link', k: 'news', w: 'Une copie n\'est pas un nouveau traitement : même but, mêmes personnes.' },
  stages: { t: 'Inscriptions aux stages d\'été', src: 'Entretien Sport', do: 'fiche', k: 'stages', w: 'Enfants et données de santé : le plus délicat de tous, et il manquait.' },
  badges: { t: 'Journal des passages de badge', src: 'Entretien Sûreté', do: 'fiche', k: 'badges', w: 'Un numéro de badge mène à une personne : c\'est un traitement.' },
  plaques: { t: 'Liste des plaques du parking', src: 'Entretien Sûreté', do: 'link', k: 'badges', w: 'Même but, contrôler l\'accès au siège : une seule fiche suffit.' },
  cam: { t: 'Caméras de la réserve et des entrées', src: 'Entretien Sûreté', do: 'link', k: 'video', w: 'La fiche Vidéosurveillance les décrit déjà.' },
  stock: { t: 'État du stock de maillots', src: 'Entretien Boutique', do: 'hors', w: 'Des articles, pas des personnes.' },
  floc: { t: 'Carnet papier des maillots floqués', src: 'Entretien Boutique', do: 'fiche', k: 'floc', w: 'Un carnet classé avec noms et téléphones est un fichier. Le RGPD vise aussi le papier (art. 2.1).' },
  logs: { t: 'Journaux de connexion', src: 'Entretien Informatique', do: 'fiche', k: 'logs', w: 'Même le service informatique traite des données personnelles.' },
  temp: { t: 'Températures de la salle serveurs', src: 'Entretien Informatique', do: 'hors', w: 'Des sondes, pas des personnes.' },
  fid: { t: 'Projet : carte de fidélité de la boutique', src: 'Demande de projet de Sonia', do: 'fiche', k: 'fid', w: 'Un nouveau traitement s\'inscrit au registre avant son lancement.' },
};

// ===================================================================== formulaires de collecte
// need : 'req' (indispensable), 'opt' (utile, facultatif), 'no' (à retirer)
X.MENTIONS = [['resp', 'Qui collecte (Aurora Sport) et comment joindre la DPO'], ['fin', 'Pourquoi, et sur quelle base légale'], ['dest', 'Qui recevra les données'], ['dur', 'Combien de temps elles sont gardées'], ['droits', 'Les droits de la personne, dont le retrait de son accord'], ['cnil', 'La possibilité de se plaindre à la CNIL']];
X.FORMS = {
  news: { t: 'Inscription à la lettre d\'information', url: 'aurora-sport.fr/newsletter', cta: 'Je m\'inscris', check: 'J\'accepte de recevoir par courriel l\'actualité et les offres d\'Aurora Sport.', checkNeed: true,
    fields: [['mail', 'Courriel', 'req', 'Sans courriel, pas de lettre.'], ['prenom', 'Prénom', 'opt', 'Agréable pour dire bonjour, mais la lettre part sans.'], ['naiss', 'Date de naissance', 'no', 'Rien dans la lettre ne dépend de l\'âge.'], ['adr', 'Adresse postale', 'no', 'La lettre part par courriel.'], ['tel', 'Téléphone', 'no', 'Personne n\'appelle les abonnés.']] },
  stages: { t: 'Inscription à un stage d\'été', url: 'aurora-sport.fr/stages/inscription', cta: 'Inscrire mon enfant', check: 'J\'accepte que les informations de santé de mon enfant soient transmises aux encadrants du stage, pour sa sécurité.', checkNeed: true,
    fields: [['enf', 'Nom et prénom de l\'enfant', 'req', 'On doit savoir qui participe.'], ['naiss', 'Date de naissance de l\'enfant', 'req', 'Elle détermine le groupe d\'âge.'], ['urg', 'Parent à prévenir et téléphone', 'req', 'Indispensable en cas d\'accident.'], ['all', 'Allergies ou problèmes de santé à signaler', 'opt', 'Utile pour la sécurité, avec un accord explicite. Un parent peut préférer en parler de vive voix.'], ['rel', 'Religion (pour les repas)', 'no', 'Donnée sensible inutile : un choix « repas sans viande » répond au même besoin.'], ['sante', 'Numéro de sécurité sociale du parent', 'no', 'Son usage est strictement encadré, et l\'inscription n\'en a pas besoin.'], ['metier', 'Profession des parents', 'no', 'Aucun rapport avec le stage.']] },
  fid: { t: 'Adhésion à la carte de fidélité', url: 'aurora-sport.fr/fidelite', cta: 'Créer ma carte', check: 'J\'accepte de recevoir aussi les offres de la boutique par courriel (facultatif).', checkNeed: true,
    fields: [['nom', 'Nom et prénom', 'req', 'Pour retrouver la carte en caisse.'], ['mail', 'Courriel', 'req', 'Pour confirmer la carte et le solde de points.'], ['anniv', 'Mois d\'anniversaire (cadeau du mois)', 'opt', 'Le mois suffit pour le cadeau, et rien n\'oblige à le donner.'], ['sit', 'Situation familiale', 'no', 'Sans lien avec des points de fidélité.'], ['rev', 'Tranche de revenus', 'no', 'Intrusif et inutile.'], ['id', 'Copie de la carte d\'identité', 'no', 'Très excessif pour une carte de fidélité, et très utile à un voleur d\'identité.']] },
};
const newForm = k => { const F = X.FORMS[k]; const st = {}; F.fields.forEach(([f, , , ]) => { st[f] = 'req'; }); return { k, st, pre: true, sep: false, men: k === 'news' ? ['resp'] : [], unsub: false, online: false }; };
// formulaire déjà conforme et en ligne (état de départ de certaines missions)
X.okForm = (L, k) => { const f = L.forms[k]; X.FORMS[k].fields.forEach(([id, , need]) => { f.st[id] = need === 'no' ? 'off' : need; }); f.pre = false; f.sep = true; f.unsub = true; f.men = X.MENTIONS.map(m => m[0]); f.online = true; };
X.formIssues = (L, k) => {
  const f = L.forms[k], F = X.FORMS[k], out = []; if (!f) return ['Formulaire inconnu.'];
  F.fields.forEach(([id, l, need, why]) => {
    if (need === 'no' && f.st[id] !== 'off') out.push(`« ${l} » : ${why}`);
    if (need === 'req' && f.st[id] !== 'req') out.push(`« ${l} » doit être demandé et obligatoire. ${why}`);
    if (need === 'opt' && f.st[id] === 'req') out.push(`« ${l} » ne peut pas être obligatoire. ${why}`);
  });
  if (f.pre) out.push('La case est cochée d\'avance : ce n\'est pas un accord. Il faut un geste de la personne.');
  if (!f.sep) out.push('L\'accord est noyé dans les conditions générales : il lui faut sa propre case.');
  const miss = X.MENTIONS.filter(([m]) => !f.men.includes(m)); if (miss.length) out.push(`Notice d'information incomplète : ${miss.map(m => m[1].toLowerCase()).join(' ; ')}.`);
  if (k !== 'stages' && !f.unsub) out.push('Aucun moyen simple de se désinscrire n\'est annoncé.');
  return out;
};

// ===================================================================== durées : jeux de données à purger
const DATASETS = {
  cand: { t: 'Candidatures', k: 'recrut', rows: [['c1', 'Candidatures de 2026', 64, 6], ['c2', 'Candidatures de 2025, sans suite', 81, 19], ['c3', 'Candidatures de 2023 et 2024, sans suite', 143, 34], ['c4', 'Candidatures de 2021 et 2022, sans suite', 176, 57], ['c5', 'Dossier contesté aux prud\'hommes (2024)', 1, 27, 'litige']] },
  pros: { t: 'Abonnés à la lettre d\'information', k: 'news', rows: [['p1', 'Ont cliqué ou écrit cette année', 5210, 5], ['p2', 'Dernier contact en 2025', 1830, 17], ['p3', 'Dernier contact en 2024', 1140, 30], ['p4', 'Aucun contact depuis 2022 ou avant', 1220, 52]] },
  video: { t: 'Images des caméras', k: 'video', rows: [['v1', 'Quinze derniers jours', 15, 0.5], ['v2', 'De deux à six semaines', 28, 1.4], ['v3', 'Trois mois et plus', 74, 3.5], ['v4', 'Extrait remis à la police (vol du 2 octobre)', 1, 2.5, 'litige']] },
  clients: { t: 'Commandes et factures de la billetterie', k: 'billets', rows: [['b1', 'Clients actifs', 21400, 10], ['b2', 'Clients partis depuis 3 à 10 ans', 15800, 70], ['b3', 'Factures de plus de 10 ans', 4300, 131]] },
};
X.DATASETS = DATASETS;
X.PACTS = [['', '— Choisir —'], ['sup', 'Supprimer'], ['arch', 'Déplacer vers l\'archive à accès restreint'], ['mask', 'Masquer dans l\'écran (données conservées)']];
// effet d'une règle : { ligne: 'garde' | 'sup' | 'arch' | 'gel' }
X.purgePlan = (L, k) => { const b = L.bases[k], r = b.rule, out = {}; b.rows.forEach(x => { let e = 'garde'; if (r.n !== '' && r.act && x.age > +r.n) e = r.act === 'arch' ? (x.age > +(r.n2 || 9999) ? 'sup' : 'arch') : r.act; if (x.held && e !== 'garde') e = 'gel'; out[x.id] = e; }); return out; };

// ===================================================================== parcours d'une donnée (collecte, stockage, traitement, diffusion)
// Pour chaque étape : ce qu'on observe, puis trois risques proposés dont un seul est réellement présent.
X.STAGES = [['col', 'Collecte', 'form'], ['sto', 'Stockage', 'folder'], ['tra', 'Traitement', 'users'], ['dif', 'Diffusion', 'mega']];
X.FLOWS = {
  recrut: { col: ['Les candidats envoient leur CV par courriel à une boîte des RH.', [['a', 'Des candidats donnent spontanément trop d\'informations (photo, situation de famille)', 1, 'Un CV libre déborde souvent. On ne recopie pas ce qui n\'est pas utile au choix.'], ['b', 'Le candidat ne sait pas qu\'Aurora reçoit son CV', 0, 'C\'est lui qui l\'envoie.'], ['c', 'Le formulaire de paiement n\'est pas chiffré', 0, 'Il n\'y a pas de paiement dans un recrutement.']]],
    sto: ['Un tableur sur le serveur, dossier RH. Le plus ancien dossier date de 2021.', [['a', 'Tout le personnel peut ouvrir le dossier RH', 0, 'Seul GRP-RH y accède, avec l\'informatique.'], ['b', 'Des candidatures sont gardées bien au-delà de deux ans', 1, 'Plus on garde, plus une fuite touche de monde.'], ['c', 'Le dossier n\'est pas sauvegardé', 0, 'La sauvegarde de nuit le couvre.']]],
    tra: ['Julie trie les candidatures et note un avis dans une colonne « Commentaire ».', [['a', 'Un logiciel décide seul qui est refusé', 0, 'C\'est Julie qui lit et décide.'], ['b', 'Les CV sont modifiés par les candidats', 0, 'Ils n\'ont pas accès au tableur.'], ['c', 'Un commentaire déplacé ou sans rapport avec le poste', 1, 'Le candidat a le droit de lire ce commentaire.']]],
    dif: ['Le tableur part en pièce jointe au responsable qui recrute.', [['a', 'La pièce jointe est envoyée à la mauvaise personne ou transférée', 1, 'Une fois partie, la copie échappe à tout contrôle. Un lien vers le dossier vaut mieux.'], ['b', 'Le tableur est publié sur le site', 0, 'Rien de tel ici.'], ['c', 'Le candidat reçoit sa propre fiche', 0, 'Ce serait son droit.']]] },
  stages: { col: ['Le formulaire en ligne demande l\'identité de l\'enfant, ses allergies, la religion et la profession des parents.', [['a', 'Le site n\'est pas en HTTPS', 0, 'Le cadenas est là : l\'échange est chiffré.'], ['b', 'On demande plus que nécessaire, dont une donnée sensible inutile', 1, 'La religion et la profession ne servent pas au stage.'], ['c', 'Les parents ignorent qu\'ils inscrivent leur enfant', 0, 'Ils remplissent le formulaire eux-mêmes.']]],
    sto: ['Le tableur est dans le dossier Sport du serveur, sans sauvegarde.', [['a', 'N\'importe quel compte d\'Aurora ouvre le dossier', 1, 'Le groupe « Tout le monde » a le droit de modification.'], ['b', 'Le serveur se trouve hors de l\'Union européenne', 0, 'Il est dans la salle serveurs du siège.'], ['c', 'Le tableur est trop ancien pour être lu', 0, 'Il s\'ouvre très bien.']]],
    tra: ['Pendant le stage, un encadrant corrige le tableur pour noter une nouvelle allergie.', [['a', 'La date de naissance sert à fixer un prix', 0, 'Elle sert au groupe d\'âge.'], ['b', 'Les parents sont notés selon leur métier', 0, 'Personne ne fait cela ici.'], ['c', 'Une allergie effacée ou mal saisie, sans que personne le voie', 1, 'Une erreur ici peut envoyer un enfant à l\'hôpital.']]],
    dif: ['Une copie du tableur voyage sur le portable des entraîneurs.', [['a', 'La liste est affichée au bord du terrain', 0, 'Pas observé, heureusement.'], ['b', 'Le portable, non chiffré, est perdu ou volé', 1, 'Un disque en clair se lit en cinq minutes.'], ['c', 'Les encadrants connaissent les allergies', 0, 'C\'est le but : ils sont habilités.']]] },
  news: { col: ['Un formulaire avec une case déjà cochée.', [['a', 'La personne est inscrite sans l\'avoir vraiment voulu', 1, 'Une case cochée d\'avance ne vaut pas accord.'], ['b', 'Le courriel est faux', 0, 'Gênant, mais sans danger pour elle.'], ['c', 'Le formulaire est trop court', 0, 'C\'est plutôt une qualité.']]],
    sto: ['La liste est chez MailFlot. Un export de 2024 traîne sur le serveur.', [['a', 'MailFlot n\'a pas de contrat', 0, 'Le contrat existe.'], ['b', 'Une vieille copie oubliée échappe aux désinscriptions', 1, 'Une copie hors contrôle finit par ressortir au mauvais moment.'], ['c', 'La liste contient des mots de passe', 0, 'Non : courriel et prénom.']]],
    tra: ['Emma choisit les destinataires de chaque envoi.', [['a', 'Emma lit les courriels privés des abonnés', 0, 'Elle n\'y a pas accès.'], ['b', 'Un abonné désinscrit reçoit encore des messages', 1, 'Son opposition doit être respectée tout de suite.'], ['c', 'Les abonnés voient les statistiques', 0, 'Non, et ce serait sans gravité.']]],
    dif: ['Un message urgent est parti un jour depuis Outlook, tous les abonnés en copie visible.', [['a', 'Chaque abonné découvre l\'adresse des autres', 1, 'C\'est une violation de données : le Cci existe pour cela.'], ['b', 'Le message contient une faute', 0, 'Embêtant, pas grave.'], ['c', 'Le club envoie trop peu de messages', 0, 'Aucun risque là-dedans.']]] },
};

// ===================================================================== contrats de sous-traitance et analyse d'impact
// Clauses exigées par l'article 28.3 ; clauses présentes dans chaque contrat (txt = extrait lisible).
X.CLAUSES = [['objet', 'Objet, durée, but, types de données et personnes concernées'], ['instr', 'Agir seulement sur instruction écrite d\'Aurora'], ['conf', 'Personnel tenu à la confidentialité'], ['secu', 'Mesures de sécurité (article 32)'], ['suite', 'Pas d\'autre sous-traitant sans l\'accord d\'Aurora'], ['aide', 'Aider Aurora : droits des personnes, violations'], ['fin', 'Rendre ou supprimer les données en fin de contrat'], ['audit', 'Prouver sa conformité, accepter les audits']];
X.CONTRATS = {
  ondalis: { t: 'Ondalis', role: 'Maintenance informatique', txt: ['Art. 1. Ondalis maintient les serveurs d\'Aurora pendant trois ans ; il peut voir les comptes et les journaux des salariés.', 'Art. 4. Ondalis n\'agit que sur demande écrite du service informatique.', 'Art. 5. Ses techniciens signent un engagement de confidentialité.', 'Art. 6. Accès par compte nominatif, double authentification, matériel chiffré.', 'Art. 7. Tout recours à une autre société est soumis à l\'accord préalable d\'Aurora.', 'Art. 8. Ondalis signale toute violation dès qu\'il en a connaissance et aide Aurora à répondre aux demandes des personnes.', 'Art. 11. À la fin du contrat, Ondalis supprime les données et les copies.', 'Art. 12. Ondalis fournit les preuves demandées et accepte un audit par an.'], has: ['objet', 'instr', 'conf', 'secu', 'suite', 'aide', 'fin', 'audit'] },
  mailflot: { t: 'MailFlot', role: 'Envoi de la lettre d\'information', txt: ['Art. 1. MailFlot envoie les lettres d\'Aurora aux abonnés, pendant un an renouvelable. Données : courriel, prénom.', 'Art. 2. MailFlot applique les instructions écrites données par Aurora dans l\'outil.', 'Art. 3. Le personnel de MailFlot est tenu au secret.', 'Art. 4. Les données sont chiffrées, les accès journalisés.', 'Art. 6. MailFlot informe Aurora sans délai d\'une violation et relaie les désinscriptions.', 'Art. 9. Aurora peut demander un rapport d\'audit.'], has: ['objet', 'instr', 'conf', 'secu', 'aide', 'audit'] },
};
// neuf critères de l'AIPD (lignes directrices européennes reprises par la CNIL) : deux ou plus, l'analyse est en principe requise
X.CRIT = [['score', 'Évaluer ou noter des personnes'], ['auto', 'Décision automatique avec effet important'], ['surv', 'Surveillance systématique'], ['sens', 'Données sensibles ou très personnelles'], ['large', 'Grande échelle'], ['crois', 'Croisement de fichiers'], ['vuln', 'Personnes vulnérables (enfants, patients, salariés)'], ['innov', 'Usage innovant d\'une technologie'], ['excl', 'Exclusion d\'un droit, d\'un service ou d\'un contrat']];
X.AIPD = { stages: ['sens', 'vuln'], recrut: [], news: [] };

// ===================================================================== contrôle blanc : l'état du dossier vu par un contrôleur
X.audit = L => {
  const out = [], add = (t, ok, why, r) => out.push({ t, ok, why, r }); const F = L.fiches, bad = F.filter(f => X.gaps(f).length || f.status !== 'Validée');
  add('Le registre est complet et à jour', !bad.length && !Object.values(L.pistes).some(p => !p.done), bad.length ? `À reprendre : ${bad.map(f => f.name).join(', ')}.` : Object.values(L.pistes).some(p => !p.done) ? 'Des pistes de recensement attendent.' : 'Chaque traitement connu a sa fiche validée.', 'reg');
  const forms = Object.keys(L.forms).filter(k => !L.formsOnly || L.formsOnly.includes(k)), fb = forms.filter(k => X.formIssues(L, k).length || !L.forms[k].online);
  add('Les formulaires demandent le nécessaire et informent les personnes', !fb.length, fb.length ? `À revoir : ${fb.map(k => X.FORMS[k].t).join(', ')}.` : 'Champs, accord et information sont conformes.', 'form');
  const op = L.folders.filter(d => X.q.open(L, d.id)); add('Les dossiers sont réservés aux personnes habilitées', !op.length, op.length ? `Ouvert à tout le monde : ${op.map(d => d.name).join(', ')}.` : 'Aucun dossier ouvert à tout le monde.', 'risk');
  const pc = L.postes.filter(p => !p.crypt); add('Les appareils mobiles sont chiffrés', !pc.length, pc.length ? `Disque en clair : ${pc.map(p => p.id).join(', ')}.` : 'Tous les disques sont chiffrés.', 'risk');
  const br = L.breaches.filter(b => !b.closed); add('Les violations sont documentées et suivies', !br.length, br.length ? `Dossier ouvert : ${br.map(b => b.id).join(', ')}.` : `${L.breaches.length} violation(s) au registre interne, toutes closes.`, 'br');
  const rq = L.reqs.filter(r => r.sent == null); add('Les demandes des personnes ont une réponse', !rq.length, rq.length ? `En attente : ${rq.map(r => r.id).join(', ')}.` : 'Aucune demande en attente.', 'req');
  add('Les salariés connaissent les règles', L.charte.pub && L.sups.some(x => x.ok), !L.charte.pub ? 'La charte n\'est pas publiée.' : L.sups.some(x => x.ok) ? 'Charte publiée, campagne mesurée.' : 'Aucune campagne de sensibilisation n\'a encore porté ses fruits.', 'charte');
  return out;
};

// ===================================================================== demandes d'exercice de droits
X.RIGHTS = [['acces', 'Accès', '15', 'Savoir si on me connaît, et recevoir une copie de mes données'], ['rectif', 'Rectification', '16', 'Corriger une donnée fausse ou incomplète'], ['efface', 'Effacement', '17', 'Faire supprimer mes données, sauf exception prévue'], ['limit', 'Limitation', '18', 'Geler l\'usage le temps de vérifier'], ['porta', 'Portabilité', '20', 'Récupérer mes données dans un format réutilisable'], ['oppos', 'Opposition', '21', 'Dire non à un usage, notamment à la publicité']];
X.IDCHECK = [['ok', 'Identité suffisamment établie, rien à demander'], ['num', 'Demander un élément connu d\'Aurora (numéro de client…)'], ['cni', 'Exiger d\'office une copie de la carte d\'identité']];
X.DECIS = [['oui', 'Donner suite en totalité'], ['part', 'Donner suite en partie, en expliquant'], ['non', 'Refuser, en expliquant'], ['att', 'Mettre en attente et demander une précision']];
X.REPLY = [['fait', 'Ce qui a été fait, concrètement'], ['copie', 'La copie des données, dans un format lisible'], ['info', 'Pourquoi, combien de temps, qui y accède'], ['motif', 'Le motif du refus, même partiel'], ['recours', 'La possibilité de saisir la CNIL ou un juge'], ['delai', 'Ce qu\'il manque pour répondre, et le délai'], ['pub', 'Une offre promotionnelle pour se faire pardonner']];
X.REQS = {
  d1: { id: 'D-101', from: 'Noé Perrin', via: 'Espace client (connecté)', day: [14, 9, 12], text: 'Bonjour, je veux savoir tout ce que vous avez sur moi, et en recevoir une copie. Merci.', type: 'acces', idc: ['ok'], dec: ['oui'], reply: ['copie', 'info', 'recours'], replyBan: ['pub', 'motif'],
    items: [['a', 'Commandes et factures de Noé (2024 à 2026)', 1, 'Ses propres données.'], ['b', 'Commentaire interne sur sa fiche : « échange difficile au guichet le 12/10 »', 1, 'Un commentaire sur une personne fait partie de ses données : elle a le droit de le lire.'], ['c', 'Inscription à la lettre d\'information', 1, 'Oui, même petit, c\'est un traitement le concernant.'], ['d', 'Ticket d\'un autre client, Hector Perrin', 0, 'Même nom, autre personne : le droit d\'accès s\'arrête aux données d\'autrui.'], ['e', 'Liste des mots de passe chiffrés du site', 0, 'Un secret de sécurité, et les données de tous les autres.']], act: null },
  d2: { id: 'D-102', from: 'Inès Lacombe', via: 'Courriel de l\'adresse abonnée', day: [14, 18, 40], text: 'Stop aux publicités par mail. Je ne veux plus rien recevoir.', type: 'oppos', idc: ['ok'], dec: ['oui'], reply: ['fait'], replyBan: ['pub', 'motif'], act: ['stop', 'Arrêter les envois et inscrire l\'adresse sur la liste d\'opposition'] },
  d3: { id: 'D-103', from: 'Bastien Roy', via: 'Espace client (connecté)', day: [15, 11, 5], text: 'Je ne suis plus client. Effacez absolument tout ce que vous avez sur moi, factures comprises.', type: 'efface', idc: ['ok'], dec: ['part'], reply: ['fait', 'motif', 'recours'], replyBan: ['pub'], act: ['partial', 'Supprimer le compte et les préférences, archiver les factures'] },
  d4: { id: 'D-104', from: 'camille.75@exemple.fr', via: 'Courriel d\'une adresse inconnue', day: [15, 17, 30], text: 'Envoyez-moi l\'historique complet des billets de ma femme, Rose Aubert. C\'est urgent. Son mari.', type: 'acces', idc: ['num'], dec: ['att', 'non'], reply: ['delai'], replyAlt: ['motif', 'recours'], replyBan: ['copie', 'pub'], act: null },
  d5: { id: 'D-105', from: 'Maëlys Le Goff', via: 'Remise en main propre aux RH', day: [16, 9, 0], text: 'Mon nom est mal écrit sur mes bulletins de paie : « Legof » au lieu de « Le Goff ».', type: 'rectif', idc: ['ok'], dec: ['oui'], reply: ['fait'], replyBan: ['pub', 'motif'], act: ['fix', 'Corriger la fiche et prévenir PayNet RH'] },
};
X.dueOf = r => addMonths(r.t, 1);

// ===================================================================== violations
X.NATURES = [['c', 'Perte de confidentialité', 'quelqu\'un a pu lire'], ['i', 'Perte d\'intégrité', 'des données ont été modifiées'], ['d', 'Perte de disponibilité', 'les données ne sont plus accessibles']];
X.RISKS = [['aucun', 'Aucun risque', 'Registre interne seulement'], ['risque', 'Risque', 'Registre et notification à la CNIL'], ['eleve', 'Risque élevé', 'Registre, CNIL et personnes concernées']];
X.CONSEQ = [['spam', 'Hameçonnage ciblé, appels ou messages indésirables'], ['usurp', 'Usurpation d\'identité'], ['intim', 'Divulgation d\'informations intimes'], ['phys', 'Mise en danger physique'], ['rien', 'Aucune conséquence prévisible']];
X.BMEAS = [['alerte', 'Prévenir la DPO et le responsable'], ['couper', 'Fermer l\'accès ou effacer l\'appareil à distance'], ['mdp', 'Changer les mots de passe exposés'], ['plainte', 'Déposer plainte'], ['chiff', 'Chiffrer tous les portables'], ['cacher', 'Attendre et n\'en parler à personne']];
X.INFORM = [['nature', 'Ce qui s\'est passé, en mots simples'], ['conseq', 'Ce que cela peut entraîner'], ['mesures', 'Ce qu\'Aurora a fait et ce que la personne peut faire'], ['contact', 'Qui contacter (la DPO)'], ['liste', 'La liste de toutes les victimes']];
X.BREACHES = {
  pc: { id: 'V-2027-01', t: 'Ordinateur portable perdu dans le train', facts: 'PC-RH-02 oublié dans un train. Disque entièrement chiffré, session verrouillée, clé de récupération restée chez Aurora. Tous les fichiers sont aussi sur le serveur.', truth: { nat: ['c'], natOk: [['c'], ['c', 'd'], ['d']], risk: ['aucun'], n: [1, 400] }, cats: 'Dossiers du personnel', when: [['Oubli dans le train, vendredi 8 janvier vers 19 h', [11, 19, 0]], ['Appel de Julie au centre de services, lundi 11 janvier à 8 h 15', [14, 8, 15], 1]] },
  usb: { id: 'V-2027-02', t: 'Clé USB égarée au salon du sport', facts: 'Un commercial a perdu une clé USB non chiffrée. Elle contenait un export de 1 240 clients : nom, courriel, téléphone, commandes. Une copie existe sur le serveur. La clé n\'a pas été retrouvée.', truth: { nat: ['c'], natOk: [['c']], risk: ['risque'], n: [1240, 1240] }, cats: 'Identité, coordonnées, commandes', when: [['Perte de la clé, probablement samedi 9 janvier', [12, 15, 0]], ['Signalement du commercial, lundi 11 janvier à 9 h 05', [14, 9, 5], 1], ['Fin des recherches, prévue mercredi 13 janvier', [16, 18, 0]]] },
  tablette: { id: 'V-2027-03', t: 'Vol de la tablette des stages', facts: 'Tablette des encadrants volée dans une voiture le mercredi 3 février 2027 vers 18 h. Appareil non chiffré, sans code. Elle contenait la liste des 86 enfants du stage : nom, date de naissance, téléphone du parent, allergies et traitements. Loïc l\'a signalé au centre de services le jeudi 7 à 8 h 40. Le fichier d\'origine est intact sur le serveur.', truth: { nat: ['c'], natOk: [['c']], risk: ['eleve'], n: [86, 86] }, cats: 'Enfants : identité, contact, santé', when: [['Vol, mercredi 3 février vers 18 h', [37, 18, 0]], ['Signalement de Loïc, jeudi 4 février à 8 h 40', [38, 8, 40], 1], ['Dépôt de plainte, jeudi 4 février à 11 h 30', [38, 11, 30]]] },
};
X.mkBreach = (k, o) => { const b = X.BREACHES[k]; return Object.assign({ k, id: b.id, t: b.t, aware: null, nat: [], n: '', risk: '', conseq: [], mes: [], cause: '', cnil: null, inform: null, closed: false }, o || {}); };
X.breachIssues = (b) => { const T = X.BREACHES[b.k].truth, out = []; if (b.aware == null) out.push('Note l\'heure à laquelle Aurora a su : tous les délais partent de là.'); else if (!b.awareOk) out.push('L\'heure notée n\'est pas la bonne : à quel moment Aurora a-t-elle appris l\'incident ?'); if (!T.natOk.some(s => same(s, b.nat))) out.push('La nature ne colle pas aux faits : qu\'est-ce qui a été perdu, le secret, l\'exactitude ou l\'accès ?'); if (!(+b.n >= T.n[0] && +b.n <= T.n[1])) out.push('Le nombre de personnes ne correspond pas aux faits.'); if (!T.risk.includes(b.risk)) out.push('Relis les faits et mets-toi à la place des personnes : que peut faire celui qui a ces données ?'); if (b.risk !== 'aucun' && !b.conseq.filter(x => x !== 'rien').length) out.push('Quelles conséquences pour les personnes ?'); if (b.mes.includes('cacher')) out.push('Se taire n\'est jamais une mesure.'); if (b.mes.filter(x => x !== 'cacher').length < 2) out.push('Note au moins deux mesures prises.'); return out; };

// ===================================================================== charte et supports de sensibilisation
X.CHARTE = [
  ['besoin', 'N\'ouvrir que les données utiles à son travail.', 1, 'Le besoin de connaître, écrit noir sur blanc.'],
  ['copie', 'Ne copier aucun fichier de clients, de salariés ou d\'enfants sur une clé, une messagerie ou un appareil personnel.', 1, 'La cause de presque toutes les pertes vues dans ce cours.'],
  ['signal', 'Signaler tout de suite au 5555 une perte, un vol ou un envoi à la mauvaise personne, même en cas de doute.', 1, 'Le délai de 72 heures dépend de cette rapidité.'],
  ['droits', 'Transmettre à dpo@aurora-sport.fr toute demande d\'une personne sur ses données, le jour même.', 1, 'Le délai d\'un mois court dès la réception, quel que soit le salarié qui la reçoit.'],
  ['journal', 'Informer les salariés : les connexions sont journalisées pendant six mois, pour la sécurité seulement.', 1, 'Une surveillance dont on ne parle pas est déloyale.'],
  ['sanction', 'Rappeler que le non-respect de la charte peut entraîner une sanction prévue au règlement intérieur.', 1, 'La CNIL conseille de rappeler les sanctions et de donner à la charte une force contraignante.'],
  ['total', 'Autoriser la direction à lire à tout moment tous les messages et fichiers, sans prévenir.', 0, 'Une surveillance permanente et cachée est disproportionnée.'],
  ['renonce', 'Faire renoncer chaque salarié à ses droits sur ses données.', 0, 'On ne renonce pas par une charte à un droit donné par la loi.'],
  ['mdp', 'Confier son mot de passe à son responsable pendant ses congés.', 0, 'Un compte partagé rend toute trace inutile.'],
];
X.PUBLICS = [['bout', 'Vendeurs de la boutique', ['fiche', 'ecran', 'signal'], 'Ils servent des clients au comptoir, écran visible, peu de temps devant un ordinateur.'], ['sport', 'Encadrants des stages', ['copie', 'verrou', 'signal'], 'Ils emportent une tablette au bord du terrain, avec des données d\'enfants.'], ['bureau', 'Personnel des bureaux', ['cci', 'copie', 'signal'], 'Ils envoient beaucoup de courriels et de fichiers.']];
X.GESTES = [['fiche', 'Ne note que l\'utile sur la fiche d\'un client, rien que tu ne lui lirais pas à voix haute'], ['ecran', 'Tourne l\'écran : le client suivant n\'a pas à lire'], ['copie', 'Pas de copie sur une clé ou un appareil personnel'], ['verrou', 'Tablette verrouillée par un code, jamais laissée dans une voiture'], ['cci', 'Un envoi groupé ? Les adresses en Cci (copie cachée)'], ['signal', 'Perdu, volé, mal envoyé ? Appelle le 5555 tout de suite'], ['art32', 'Respecter l\'article 32, paragraphe 1, points a à d, du règlement (UE) 2016/679'], ['vlan', 'Vérifier l\'étanchéité des sous-réseaux avant chaque utilisation']];
X.FORMATS = [['affiche', 'Affiche'], ['message', 'Message court sur l\'intranet'], ['atelier', 'Atelier de 15 minutes']];
X.TONS = [['aide', 'On vous aide, sans reproche'], ['peur', 'Menacer de sanctions'], ['droit', 'Citer les articles de loi']];
X.supScore = s => { const P = X.PUBLICS.find(p => p[0] === s.pub); if (!P) return { ok: false, notes: ['Choisis d\'abord à qui tu parles.'], pct: 0 }; const notes = []; const good = s.gest.filter(g => P[2].includes(g)).length, off = s.gest.length - good;
  if (words(s.title) < 3) notes.push('Le titre est trop court : une phrase qui donne envie de lire.');
  if (good < 3) notes.push(`Il manque un geste utile à ce public. ${P[3]}`);
  if (off) notes.push('Un des gestes ne concerne pas ce public, ou il est incompréhensible pour lui.');
  if (s.gest.length > 3) notes.push('Plus de trois messages : personne n\'en retiendra un seul.');
  if (s.ton !== 'aide') notes.push(s.ton === 'peur' ? 'La peur fait cacher les incidents. On cherche l\'inverse.' : 'Le droit rassure les juristes, pas les utilisateurs.');
  if (!s.contact) notes.push('Aucun contact : à qui signaler ?');
  if (!s.format) notes.push('Choisis un format.');
  return { ok: !notes.length, notes, pct: Math.max(8, Math.min(82, 22 + good * 18 - off * 10 - (s.ton === 'aide' ? 0 : 14) - (s.contact ? 0 : 8) - Math.max(0, s.gest.length - 3) * 6)) }; };

// ===================================================================== état initial
X.createLab = spec => {
  const L = { lab: spec && spec.id, now: at(14, 9, 0), seq: { fiche: 0, rec: 418200 }, ui: {}, ev: [], log: [], fiches: [], pistes: {}, itw: {}, cls: {}, seen: {}, folders: clone(FOLDERS), files: X.FILES.map(f => f.id), postes: clone(POSTES), forms: {}, bases: {}, reqs: [], breaches: [], charte: { on: [], cse: false, annex: false, pub: false }, sup: { pub: '', format: '', ton: '', title: '', gest: [], contact: false, sent: null }, sups: [], cnil: null, trace: null, mods: (spec && spec.mods) || null };
  ['paie', 'video', 'billets', 'support', 'fourn'].forEach(k => X.fill(L, k));
  for (const k in DATASETS) L.bases[k] = { k, rows: DATASETS[k].rows.map(([id, t, n, age, flag]) => ({ id, t, n, age, flag: flag || '', held: false })), rule: { n: '', act: '', n2: '' }, sim: false, done: [], arch: [] };
  ['news', 'stages', 'fid'].forEach(k => { L.forms[k] = newForm(k); });
  if (spec && spec.setup) spec.setup(L);
  L.ev = []; L.log = [];
  return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, s) => typeof s === 'string' ? JSON.parse(s) : clone(s);
X.addReq = (L, k) => { const r = X.REQS[k]; L.reqs.push({ k, id: r.id, t: at(...r.day), type: '', idc: '', items: [], dec: '', reply: [], act: false, sent: null }); };
X.addPiste = (L, p) => { if (!L.pistes[p]) L.pistes[p] = { done: '', k: '' }; };

// ===================================================================== actions
const TICK = 3;
const A = {
  // ---- serveur de fichiers
  'file.open': (L, a) => { L.seen[a.id] = 1; return true; },
  'file.class': (L, a) => { if (!L.seen[a.id]) return 'Ouvre d\'abord le fichier : on ne classe pas sur un nom.'; if (!X.CLASSES.some(c => c[0] === a.v)) return 'Choisis un classement.'; L.cls[a.id] = a.v; return true; },
  'perm.remove': (L, a) => { const f = L.folders.find(x => x.id === a.dir); if (!f) return 'Dossier inconnu.'; if (a.group === 'GRP-Informatique') return 'Refusé : sans ce groupe, plus personne ne pourrait administrer le dossier.'; f.perms = f.perms.filter(p => p[0] !== a.group); return true; },
  'perm.add': (L, a) => { const f = L.folders.find(x => x.id === a.dir); if (!f || !X.GROUPS.includes(a.group)) return 'Choisis un groupe.'; f.perms = f.perms.filter(p => p[0] !== a.group); f.perms.push([a.group, a.right || 'Lecture']); return true; },
  'dir.backup': (L, a) => { const f = L.folders.find(x => x.id === a.dir); if (!f) return 'Dossier inconnu.'; f.saved = !!a.on; return true; },
  'file.del': (L, a) => { const f = X.FILES.find(x => x.id === a.id); if (!f) return 'Fichier inconnu.'; if (a.id !== 'export') return 'Refusé : ce fichier est encore utilisé par le service. Demande-lui d\'abord.'; L.files = L.files.filter(x => x !== a.id); return true; },
  'pc.crypt': (L, a) => { const p = L.postes.find(x => x.id === a.id); if (!p) return 'Poste inconnu.'; if (p.crypt) return 'Ce disque est déjà chiffré.'; p.crypt = true; return true; },
  'pc.clean': (L, a) => { const p = L.postes.find(x => x.id === a.id); if (!p || !p.copies.length) return 'Aucune copie locale sur ce poste.'; p.copies = []; return true; },
  // ---- recensement
  'itw.ask': (L, a) => { const i = X.ITW.find(x => x.id === a.id); if (!i || !i.a[a.q]) return 'Question inconnue.'; (L.itw[a.id] = L.itw[a.id] || {})[a.q] = 1; i.a[a.q][1].forEach(p => X.addPiste(L, p)); return true; },
  'piste.fiche': (L, a) => { const p = L.pistes[a.id], P = X.PISTES[a.id]; if (!p) return 'Piste inconnue.'; if (p.done) return 'Cette piste est déjà traitée. Annule d\'abord ta décision.'; if (P.do === 'hors') return `Que mettrais-tu dans « Personnes concernées » ? ${P.w}`; if (X.fiche(L, P.k)) return `Une fiche couvre déjà ce but : « ${X.fiche(L, P.k).name} ». Un deuxième exemplaire ferait un doublon.`; if (P.do === 'link') return 'Cette piste ressemble à une copie ou à un complément. À quel traitement se rattache-t-elle ? S\'il n\'a pas encore de fiche, crée-la d\'abord.'; const r = X.REF[P.k]; const f = blank(L, P.k, r.name, r.service); L.fiches.push(f); p.done = 'fiche'; p.k = f.id; return true; },
  'piste.link': (L, a) => { const p = L.pistes[a.id], P = X.PISTES[a.id], f = X.fiche(L, a.fiche); if (!p) return 'Piste inconnue.'; if (!f) return 'Choisis la fiche à laquelle rattacher cette piste.'; if (P.do === 'hors') return `Rien à rattacher : ${P.w}`; if (f.k !== P.k) return `« ${f.name} » a un autre but. Compare le <b>pourquoi</b> des deux.`; if (P.do === 'fiche') return 'Cette fiche vient justement de cette piste.'; p.done = 'link'; p.k = f.id; return true; },
  'piste.hors': (L, a) => { const p = L.pistes[a.id], P = X.PISTES[a.id]; if (!p) return 'Piste inconnue.'; if (P.do !== 'hors') return `Regarde mieux : peut-on retrouver quelqu'un à partir de ces lignes, même indirectement ? ${a.id === 'floc' ? 'Le support n\'a pas d\'importance : un carnet classé est un fichier.' : ''}`; p.done = 'hors'; return true; },
  // ---- registre
  'fiche.save': (L, a) => { const f = X.fiche(L, a.id); if (!f) return 'Fiche inconnue.'; for (const k of ['fin', 'base', 'st', 'transfer', 'from']) if (a[k] !== undefined) f[k] = String(a[k]); for (const k of ['n', 'arch']) if (a[k] !== undefined) f[k] = a[k] === '' ? '' : +a[k]; for (const k of ['pers', 'data', 'sens', 'dest', 'mes']) if (a[k] !== undefined) f[k] = a[k].slice(); f.status = 'Brouillon'; f.review = null; return true; },
  'fiche.review': (L, a) => { const f = X.fiche(L, a.id); if (!f) return 'Fiche inconnue.'; const g = X.gaps(f); f.review = { t: L.now, gaps: g }; f.status = g.length ? 'À corriger' : 'Validée'; return true; },
  'risk.save': (L, a) => { const f = X.fiche(L, a.id); if (!f) return 'Fiche inconnue.'; for (const [e] of X.EVENTS) { const g = +a[e + '-g'], v = +a[e + '-v']; if (!g || !v) return 'Donne une gravité et une vraisemblance à chacun des trois événements.'; f.risk[e] = { g, v }; } return true; },
  'flow.set': (L, a) => { const f = X.fiche(L, a.id); if (!f || !X.FLOWS[f.k]) return 'Aucun parcours décrit pour cette fiche.'; f.flow = f.flow || {}; f.flow[a.s] = a.v; return true; },
  'risk.measures': (L, a) => { const f = X.fiche(L, a.id); if (!f) return 'Fiche inconnue.'; f.mes = a.mes.slice(); f.plan = true; return true; },
  // ---- formulaires
  'form.field': (L, a) => { const f = L.forms[a.k]; if (!f || !(a.f in f.st)) return 'Champ inconnu.'; f.st[a.f] = a.v; f.online = false; return true; },
  'form.opt': (L, a) => { const f = L.forms[a.k]; if (!f) return 'Formulaire inconnu.'; f[a.o] = !!a.v; f.online = false; return true; },
  'form.men': (L, a) => { const f = L.forms[a.k]; if (!f) return 'Formulaire inconnu.'; f.men = a.v.slice(); f.online = false; return true; },
  'form.publish': (L, a) => { const i = X.formIssues(L, a.k); if (i.length) return `Nora bloque la mise en ligne : ${i.length} point${i.length > 1 ? 's' : ''} à revoir.`; L.forms[a.k].online = true; return true; },
  // ---- conservation
  'purge.rule': (L, a) => { const b = L.bases[a.k]; if (!b) return 'Jeu de données inconnu.'; if (a.n === '' || !a.act) return 'Une règle a besoin d\'une durée et d\'une action.'; if (a.act === 'arch' && !a.n2) return 'Une archive a aussi une fin : choisis sa durée totale.'; if (a.act === 'arch' && +a.n2 <= +a.n) return 'La durée totale doit dépasser la durée en base active.'; b.rule = { n: +a.n, act: a.act, n2: a.act === 'arch' ? +a.n2 : '' }; b.sim = false; return true; },
  'purge.hold': (L, a) => { const r = L.bases[a.k] && L.bases[a.k].rows.find(x => x.id === a.id); if (!r) return 'Ligne inconnue.'; if (!r.flag) return 'Aucune procédure en cours sur cette ligne : rien ne justifie de la geler.'; r.held = !r.held; L.bases[a.k].sim = false; return true; },
  'purge.sim': (L, a) => { const b = L.bases[a.k]; if (!b || b.rule.n === '') return 'Enregistre d\'abord une règle.'; b.sim = true; return true; },
  'purge.run': (L, a) => { const b = L.bases[a.k]; if (!b || b.rule.n === '') return 'Enregistre d\'abord une règle.'; if (!b.sim) return 'Simule avant d\'exécuter : une suppression ne s\'annule pas.'; const plan = X.purgePlan(L, a.k); const leg = b.rows.find(r => r.flag && !r.held && plan[r.id] !== 'garde'); if (leg) return `Arrêt : « ${leg.t} » sert dans une procédure en cours. Gèle cette ligne avant de continuer.`; b.rows.forEach(r => { if (plan[r.id] === 'sup') b.done.push(r.id); if (plan[r.id] === 'arch') b.arch.push(r.id); }); b.rows = b.rows.filter(r => !['sup', 'arch'].includes(plan[r.id])); b.ran = L.now; return true; },
  // ---- droits
  'req.save': (L, a) => { const r = L.reqs.find(x => x.id === a.id); if (!r) return 'Demande inconnue.'; if (r.sent != null) return 'La réponse est déjà partie.'; for (const k of ['type', 'idc', 'dec']) if (a[k] !== undefined) r[k] = a[k] || ''; for (const k of ['items', 'reply']) if (a[k] !== undefined) r[k] = a[k].slice(); return true; },
  'req.act': (L, a) => { const r = L.reqs.find(x => x.id === a.id), R = r && X.REQS[r.k]; if (!r || !R.act) return 'Aucune opération à exécuter pour cette demande.'; if (!r.type) return 'Qualifie d\'abord la demande : quel droit est exercé ?'; r.act = true; return true; },
  'req.send': (L, a) => { const r = L.reqs.find(x => x.id === a.id); if (!r) return 'Demande inconnue.'; const i = X.reqIssues(r); if (i.length) return i[0]; r.sent = L.now; return true; },
  // ---- violations
  'breach.aware': (L, a) => { const b = L.breaches.find(x => x.id === a.id); if (!b) return 'Violation inconnue.'; if (b.cnil) return 'L\'heure figure déjà dans la notification : elle ne change plus.'; const o = X.BREACHES[b.k].when[+a.i]; if (!o) return 'Choisis un moment.'; b.aware = at(...o[1]); b.awareOk = !!o[2]; return true; },
  'breach.save': (L, a) => { const b = L.breaches.find(x => x.id === a.id); if (!b) return 'Violation inconnue.'; if (b.cnil && a.risk === 'aucun') return 'La violation est déjà notifiée.'; for (const k of ['risk', 'cause', 'n']) if (a[k] !== undefined) b[k] = a[k] || ''; for (const k of ['nat', 'conseq', 'mes']) if (a[k] !== undefined) b[k] = a[k].slice(); return true; },
  'breach.inform': (L, a) => { const b = L.breaches.find(x => x.id === a.id); if (!b) return 'Violation inconnue.'; if (b.risk !== 'eleve') return 'Prévenir individuellement est obligatoire quand le risque est élevé. Évalue d\'abord le risque.'; if (a.parts.includes('liste')) return 'Envoyer la liste des victimes à tout le monde créerait une deuxième violation.'; const miss = ['nature', 'conseq', 'mesures', 'contact'].filter(k => !a.parts.includes(k)); if (miss.length) return `Message incomplet : ${miss.map(k => X.lbl(X.INFORM, k).toLowerCase()).join(' ; ')} (art. 34.2).`; if (!a.canal || a.canal === 'reseau') return a.canal ? 'Un message public ne remplace pas un message à chaque parent : tu as leurs numéros et leurs courriels.' : 'Choisis un canal.'; b.inform = { t: L.now, parts: a.parts.slice(), canal: a.canal }; return true; },
  'breach.close': (L, a) => { const b = L.breaches.find(x => x.id === a.id); if (!b) return 'Violation inconnue.'; const i = X.breachIssues(b); if (i.length) return i[0]; if (b.risk !== 'aucun' && !b.cnil) return 'Il y a un risque pour les personnes : la CNIL doit être notifiée avant de clore.'; if (b.risk === 'eleve' && !b.inform) return 'Risque élevé : les personnes concernées n\'ont pas encore été prévenues.'; b.closed = true; return true; },
  'cnil.send': (L, a) => { const b = L.breaches.find(x => x.id === a.ref); if (!b) return 'Indique la violation concernée (référence du registre interne).'; if (b.cnil && a.type !== 'comp') return 'Une notification existe déjà : choisis « complémentaire ».'; if (!b.cnil && a.type === 'comp') return 'Aucune notification initiale à compléter.'; if (b.risk === 'aucun') return 'Registre interne : « Aucun risque ». Cette violation ne se notifie pas, elle se documente.'; const late = b.aware != null && L.now - b.aware > 72 * 60; if (late && words(a.late) < 4) return 'Délai de 72 heures dépassé : explique les motifs du retard (art. 33.1).'; L.seq.rec += 7; const rec = { t: L.now, type: a.type, no: 'SIM-' + L.seq.rec, n: +a.n, nat: a.nat.slice(), conseq: a.conseq.slice(), mes: a.mes.slice(), contact: a.contact, persons: a.persons, late }; if (b.cnil) (b.comp = b.comp || []).push(rec); else b.cnil = rec; L.cnil = null; return true; },
  // ---- sensibilisation
  'charte.set': (L, a) => { L.charte.on = a.on.slice(); L.charte.pub = false; return true; },
  'charte.step': (L, a) => { const i = X.charteIssues(L); if (a.s === 'cse') { if (i.length) return `Relecture de Nora : ${i[0]}`; L.charte.cse = true; return true; } if (a.s === 'annex') { if (!L.charte.cse) return 'Le comité social et économique (CSE) n\'a pas encore été consulté.'; L.charte.annex = true; return true; } if (!L.charte.annex) return 'Annexe d\'abord la charte au règlement intérieur, sinon elle n\'a pas de force contraignante.'; if (i.length) return `Relecture de Nora : ${i[0]}`; L.charte.pub = true; return true; },
  'sup.save': (L, a) => { Object.assign(L.sup, { pub: a.pub || '', format: a.format || '', ton: a.ton || '', title: String(a.title || ''), gest: a.gest.slice(), contact: !!a.contact }); return true; },
  'sup.send': L => { const s = L.sup; if (!s.pub || !s.format) return 'Choisis un public et un format.'; const r = X.supScore(s); const rec = { t: L.now, pub: s.pub, format: s.format, title: s.title, gest: s.gest.slice(), before: 21, after: r.pct, ok: r.ok, notes: r.notes }; L.sups.unshift(rec); if (L.sups.length > 6) L.sups.pop(); return true; },
  'st.check': (L, a) => { if (!X.CONTRATS[a.id]) return 'Contrat inconnu.'; (L.st = L.st || {})[a.id] = { found: a.found.slice(), t: L.now }; return true; },
  'st.ask': (L, a) => { const r = L.st && L.st[a.id], C = X.CONTRATS[a.id]; if (!r || !same(r.found, C.has)) return 'Relis d\'abord le contrat : ton relevé des clauses n\'est pas exact.'; if (C.has.length === X.CLAUSES.length) return 'Ce contrat est complet : aucun avenant à demander.'; r.asked = L.now; return true; },
  'aipd.save': (L, a) => { const f = X.fiche(L, a.id); if (!f) return 'Fiche inconnue.'; f.aipd = { crit: a.crit.slice(), need: a.crit.length >= 2 }; return true; },
  'web.submit': (L, a) => { const f = L.forms[a.k], F = X.FORMS[a.k]; if (!f) return 'Page introuvable.'; const miss = F.fields.find(([id]) => f.st[id] === 'req' && !String((a.v || {})[id] || '').trim()); if (miss) return `Le champ « ${miss[1]} » est obligatoire.`; (L.web = L.web || {})[a.k] = { t: L.now, v: a.v, agree: !!a.agree, asked: F.fields.filter(([id]) => f.st[id] !== 'off').length, clean: !X.formIssues(L, a.k).length }; return true; },
  'post.report': (L, a) => { if (words(a.txt) < 5) return 'Dis en une phrase ce qui s\'est passé, où et quand.'; L.alerts = (L.alerts || []).concat({ t: L.now, txt: a.txt }); return true; },
  'audit.run': L => { L.audit = { t: L.now, res: X.audit(L).map(x => ({ t: x.t, ok: x.ok, why: x.why, r: x.r })) }; return true; },
  'trace.save': (L, a) => { for (const k of ['fait', 'pourquoi', 'verif']) if (words(a[k]) < 5) return 'Chaque ligne demande une vraie phrase : cinq mots au moins, avec tes mots.'; L.trace = { fait: a.fait, pourquoi: a.pourquoi, verif: a.verif }; return true; },
};
X.charteIssues = L => { const on = L.charte.on, out = []; X.CHARTE.forEach(([k, t, good, w]) => { if (!good && on.includes(k)) out.push(`à retirer, « ${t} » ${w}`); }); X.CHARTE.forEach(([k, t, good]) => { if (good && !on.includes(k)) out.push(`il manque une règle utile : « ${t} »`); }); return out; };
X.reqIssues = r => {
  const R = X.REQS[r.k], out = [];
  if (r.type !== R.type) out.push('Le droit choisi ne correspond pas à ce que la personne demande. Relis son message.');
  if (!R.idc.includes(r.idc)) out.push(r.idc === 'cni' ? 'Pas de carte d\'identité d\'office : la CNIL la réserve au doute raisonnable, si rien d\'autre ne suffit.' : r.idc === 'ok' ? 'Qui te prouve que cette personne est bien celle qu\'elle dit être ?' : 'Le contexte suffit déjà à savoir qui écrit : inutile d\'en demander plus.');
  if (R.items) { const bad = R.items.find(([k, , ok]) => !!ok !== r.items.includes(k)); if (bad) out.push(`Vérifie le contenu de la copie : « ${bad[1]} ». ${bad[3]}`); }
  if (!R.dec.includes(r.dec)) out.push(r.k === 'd3' ? 'Une loi oblige-t-elle Aurora à garder une partie de ces données ?' : r.k === 'd4' ? 'Tu ne peux rien communiquer sur Rose Aubert à un inconnu.' : 'Rien ne justifie cette décision ici.');
  if (R.act && !r.act) out.push(`La réponse annonce une action qui n'est pas faite : ${R.act[1].toLowerCase()}.`);
  if (r.reply.some(x => (R.replyBan || []).includes(x))) out.push(r.reply.includes('pub') ? 'Une promotion dans une réponse officielle ? Non.' : 'Un élément de la réponse n\'a rien à y faire dans ce cas.');
  const need = r.k === 'd4' && r.dec === 'non' ? R.replyAlt : R.reply; const miss = need.filter(k => !r.reply.includes(k)); if (miss.length) out.push(`La réponse est incomplète. Il manque : ${miss.map(k => X.lbl(X.REPLY, k).toLowerCase()).join(' ; ')}.`);
  return out;
};
const LOG = { 'file.class': 'Fichier classé', 'perm.remove': 'Droit retiré', 'perm.add': 'Droit ajouté', 'dir.backup': 'Sauvegarde modifiée', 'file.del': 'Fichier supprimé', 'pc.crypt': 'Disque chiffré', 'pc.clean': 'Copie locale effacée', 'piste.fiche': 'Fiche créée depuis une piste', 'piste.link': 'Piste rattachée', 'piste.hors': 'Piste écartée', 'fiche.save': 'Fiche enregistrée', 'fiche.review': 'Fiche relue par la DPO', 'risk.save': 'Risques évalués', 'risk.measures': 'Plan de mesures enregistré', 'form.publish': 'Formulaire mis en ligne', 'purge.rule': 'Règle de conservation enregistrée', 'purge.run': 'Purge exécutée', 'req.send': 'Réponse envoyée', 'req.act': 'Opération exécutée', 'breach.aware': 'Prise de connaissance horodatée', 'breach.save': 'Violation documentée', 'breach.inform': 'Personnes prévenues', 'breach.close': 'Violation close', 'cnil.send': 'Notification déposée', 'charte.step': 'Charte : étape franchie', 'sup.send': 'Support diffusé', 'trace.save': 'Trace enregistrée', 'audit.run': 'Contrôle blanc lancé', 'st.check': 'Contrat relu', 'web.submit': 'Formulaire essayé comme un visiteur', 'st.ask': 'Avenant demandé', 'aipd.save': 'Besoin d\'analyse d\'impact examiné', 'post.report': 'Signalement reçu au 5555' };
X.act = (L, op, a = {}) => {
  const fn = A[op]; if (!fn) return 'Action inconnue : ' + op;
  const r = fn(L, a); if (r !== true) return r;
  L.now += op === 'file.open' || op === 'itw.ask' ? 1 : TICK;
  L.ev.push({ op, id: a.id || a.k || a.ref || a.dir || a.s || '', q: a.q }); if (L.ev.length > 300) L.ev.shift();
  if (LOG[op]) { L.log.push({ t: L.now, op, what: LOG[op], id: a.id || a.k || a.ref || a.dir || '' }); if (L.log.length > 120) L.log.shift(); }
  return true;
};
X.did = (L, op, id) => L.ev.some(e => e.op === op && (id == null || e.id === id));
// interrogations partagées par les missions et la console
X.q = {
  open: (L, dir) => (L.folders.find(f => f.id === dir) || { perms: [] }).perms.some(p => p[0] === 'Tout le monde'),
  can: (L, dir, g) => (L.folders.find(f => f.id === dir) || { perms: [] }).perms.some(p => p[0] === g),
  residual: (f, e) => { const r = f.risk[e]; if (!r) return null; const n = (f.mes || []).filter(m => (X.MEASURES.find(x => x[0] === m) || [0, 0, []])[2].includes(e)).length; return { g: r.g, v: Math.max(1, r.v - n) }; },
  valid: (L, k) => { const f = X.fiche(L, k); return !!f && f.status === 'Validée' && !X.gaps(f).length; },
};
X.api = { act: X.act, q: X.q, did: X.did, gaps: X.gaps, fiche: X.fiche };
X.flowOk = f => !!f && !!f.flow && !!X.FLOWS[f.k] && X.STAGES.every(([s]) => { const o = X.FLOWS[f.k][s][1].find(x => x[0] === f.flow[s]); return o && o[2]; });
X.lvl = r => { if (!r) return ['Non évalué', 'n']; const s = r.g * r.v; return s >= 9 ? ['Élevé', 'bad'] : s >= 4 ? ['Modéré', 'warn'] : ['Faible', 'ok']; };
})(typeof window !== 'undefined' ? window : globalThis);

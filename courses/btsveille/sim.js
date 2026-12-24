/* Uptime · BTS SIO — « Apprendre, faire sa veille, se présenter » : modèle métier (sans DOM) de « Mon espace pro ».
   Métiers et positionnement, environnement d'apprentissage, moteur de recherche d'exercice, lecteur de flux, alertes,
   fiches de veille et bulletin, CV, lettre, candidature, profil professionnel, traces en ligne, portfolio et projet.
   Toute modification passe par D.act(L, op, args) ; L est du JSON pur (snapshot = JSON.stringify).
   Les sites, articles et personnes sont fictifs, sauf quelques pages officielles réelles, signalées par « reel: true ». */
(function (G) {
'use strict';
const D = G.BV = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'").replace(/œ/g, 'oe').replace(/ | /g, ' ');
const p2 = n => String(n).padStart(2, '0');
const words = s => norm(s).replace(/[^a-z0-9']+/g, ' ').trim().split(' ').filter(Boolean);
const plur = (n, one, many) => `${n} ${n > 1 ? (many || one + 's') : one}`;
class BvError extends Error { constructor(m) { super(m); this.bv = true; } }
const err = m => { throw new BvError(m); };
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  d: s => new Date(s + 'T12:00:00Z'),
  add(s, n) { const d = DT.d(s); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  diff: (a, b) => Math.round((DT.d(b) - DT.d(a)) / 864e5),
  fr: s => (/^\d{4}-\d\d-\d\d$/.test(s || '') ? `${s.slice(8)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—'),
  long(s) { if (!s) return '—'; const d = DT.d(s); const n = d.getUTCDate(); return `${JOURS[d.getUTCDay()]} ${n === 1 ? '1er' : n} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; },
  ok: s => /^\d{4}-\d\d-\d\d$/.test(s || '') && !isNaN(DT.d(s)),
  age(s, now) { if (!s) return 'sans date'; const n = DT.diff(s, now); if (n < 1) return 'aujourd\'hui'; if (n === 1) return 'hier'; if (n < 31) return `il y a ${n} jours`; if (n < 365) return `il y a ${Math.round(n / 30.4)} mois`; const y = Math.floor(n / 365); return `il y a ${plur(y, 'an')}`; },
};
D.util = { clone, esc, norm, words, plur, DT, p2 };

// ===================================================================== contrôle des textes (aide à la rédaction)
const CONF = [
  [/\b(10|172\.(1[6-9]|2\d|3[01])|192\.168)(\.\d{1,3}){2,3}\b/, 'une adresse IP interne'],
  [/mot de passe\s*(:|est|=)\s*\S+/i, 'un mot de passe'],
  [/\b(mdp|password|pwd)\s*[:=]\s*\S+/i, 'un mot de passe'],
  [/\b0[1-9]([ .-]?\d\d){4}\b/, 'un numéro de téléphone'],
  [/\b[a-z0-9._-]+@aurora-sport\.fr\b/i, 'l\'adresse électronique d\'une personne d\'Aurora'],
  [/\bSRV-[A-Z0-9-]+\b/, 'le nom d\'un serveur interne'],
  [/\b(perrin|lefort|marchetti)\b/i, 'le nom d\'une personne qui n\'a pas donné son accord'],
];
D.confid = t => CONF.filter(([re]) => re.test(String(t || ''))).map(x => x[1]);
const CLICHES = ['dynamique et motive', 'motive et dynamique', 'depuis mon plus jeune age', 'depuis tout petit', 'votre prestigieuse entreprise', 'votre entreprise leader', 'je suis perfectionniste', 'passionne depuis toujours', 'je me permets de vous ecrire', 'force de proposition'];
D.cliches = t => { const n = norm(t); return CLICHES.filter(c => n.includes(c)); };
D.hasJe = t => /(^|[^a-z])(je|j'ai|j'|mon|ma|mes)([^a-z]|$)/.test(norm(t));
const ONLY_ON = /(^|[^a-z])(on a|on est|on doit|nous avons|l'equipe a|il a ete)([^a-z]|$)/;
D.vague = t => ONLY_ON.test(norm(t)) && !/(^|[^a-z])(je |j'ai |j')/.test(norm(t));
// Copie : une suite d'au moins n mots identiques à la source
D.copied = (text, src, n = 9) => { const a = words(text), b = ' ' + words(src).join(' ') + ' '; for (let i = 0; i + n <= a.length; i++) if (b.includes(' ' + a.slice(i, i + n).join(' ') + ' ')) return a.slice(i, i + n).join(' '); return ''; };
// Plus longue suite de mots communs entre un texte et sa source (jauge de reformulation)
D.longest = (text, src) => { const a = words(text), b = ' ' + words(src).join(' ') + ' '; let best = 0, at = 0; for (let i = 0; i < a.length; i++) { let n = best + 1; while (i + n <= a.length && b.includes(' ' + a.slice(i, i + n).join(' ') + ' ')) { best = n; at = i; n++; } } return { n: best, run: a.slice(at, at + best).join(' ') }; };
const VERBS = ['installe', 'remplace', 'redige', 'trie', 'traite', 'inventorie', 'configure', 'depanne', 'cree', 'corrige', 'teste', 'explique', 'accueilli', 'accompagne', 'prepare', 'verifie', 'signale', 'ecrit', 'resolu', 'range', 'forme', 'anime', 'encaisse', 'gere', 'trouve', 'mis en', 'realise', 'deploye', 'classe', 'recense', 'ferme', 'repare', 'automatise', 'construit', 'publie', 'tenu', 'rendu', 'compare', 'organise', 'servi'];
D.hasVerb = t => { const n = norm(t); return VERBS.some(v => new RegExp('(^|[^a-z])' + v).test(n)); };
D.hasFact = t => /\d/.test(String(t || '')) || /(aucun|sans retour|chaque|tous les|toutes les|deux|trois|quatre|cinq|six|sept|huit|dix|douze|quinze|vingt|trente|quarante|cinquante|cent)/.test(norm(t));

// ===================================================================== les personnes
D.PEOPLE = {
  me: { name: 'Camille Arnaud', role: 'Alternance au service informatique d\'Aurora, BTS SIO SISR, première année', note: 'Ton double d\'exercice : utilise ce nom, jamais tes vraies données.' },
  lea: { name: 'Léa Martin', role: 'Technicienne au centre de services, ta tutrice' },
  hugo: { name: 'Hugo Bernard', role: 'Technicien au centre de services' },
  karim: { name: 'Karim Haddad', role: 'Directeur des systèmes d\'information (DSI)' },
  mel: { name: 'Mélanie Faure', role: 'Directrice de compte chez Ondalis, le prestataire' },
};

// ===================================================================== compétences du positionnement
// max = niveau que le carnet de Camille permet de prouver ; facts = lignes du carnet qui le montrent
D.LEVELS = ['Jamais fait', 'Fait avec de l\'aide', 'Fait sans aide', 'Fait et expliqué à d\'autres'];
D.SKILLS = [
  { id: 'pc', t: 'Monter et dépanner un ordinateur', max: 3 },
  { id: 'win', t: 'Régler un poste Windows', max: 2 },
  { id: 'lin', t: 'Se servir d\'un terminal Linux', max: 1 },
  { id: 'net', t: 'Raccorder un poste au réseau', max: 2 },
  { id: 'parc', t: 'Tenir l\'inventaire du parc', max: 1 },
  { id: 'tick', t: 'Traiter un ticket du début à la fin', max: 2 },
  { id: 'prog', t: 'Lire et corriger un petit programme', max: 1 },
  { id: 'sql', t: 'Interroger une base de données', max: 2 },
  { id: 'sec', t: 'Reconnaître une menace et alerter', max: 2 },
  { id: 'com', t: 'Expliquer sans jargon', max: 2 },
  { id: 'doc', t: 'Rédiger une procédure', max: 1 },
  { id: 'srv', t: 'Installer un service du réseau', max: 0 },
];
D.skill = id => D.SKILLS.find(s => s.id === id);
D.FACTS = [
  { d: '2026-09-22', t: 'Remplacé sans aide la mémoire de six ordinateurs de la billetterie, contrôlée au démarrage.', s: ['pc'] },
  { d: '2026-10-06', t: 'Montré à deux nouveaux collègues comment lire une fiche technique et ouvrir une unité centrale.', s: ['pc'] },
  { d: '2026-10-13', t: 'Créé les comptes et installé les logiciels de huit postes Windows, sans aide.', s: ['win'] },
  { d: '2026-10-20', t: 'Tapé dans un terminal Linux les commandes que Hugo me dictait.', s: ['lin'] },
  { d: '2026-11-03', t: 'Trouvé sans aide pourquoi un poste n\'avait plus de réseau : deux machines avaient la même adresse IP.', s: ['net'] },
  { d: '2026-11-17', t: 'Recensé quarante écrans dans l\'outil de parc, avec Léa à côté de moi.', s: ['parc'] },
  { d: '2026-11-24', t: 'Corrigé le programme des étiquettes : Hugo m\'a montré la ligne, j\'ai changé la condition.', s: ['prog'] },
  { d: '2026-12-01', t: 'Écrit sans aide la requête SELECT qui liste les abonnés sans adresse électronique.', s: ['sql'] },
  { d: '2026-12-08', t: 'Repéré et signalé sans aide trois messages d\'hameçonnage.', s: ['sec'] },
  { d: '2026-12-15', t: 'Réglé par téléphone l\'imprimante de la billetterie, sans employer un mot technique.', s: ['com'] },
  { d: '2026-12-18', t: 'Clos sans aide 63 tickets sur le mois, comptes rendus relus par Léa.', s: ['tick'] },
  { d: '2026-12-22', t: 'Commencé la procédure « préparer un poste neuf » avec Léa. Il manque la fin.', s: ['doc'] },
];

// ===================================================================== métiers
// like = [contact, technique, imprévu, projet] de 0 à 3 ; need = niveau attendu à l'entrée
D.FAMS = { support: 'Aider les utilisateurs', infra: 'Faire tourner les machines', secu: 'Protéger', dev: 'Créer des logiciels', data: 'Faire parler les données', pilot: 'Piloter' };
D.AXES = ['Contact avec les gens', 'Technique approfondie', 'Imprévus et urgences', 'Projets au long cours'];
D.JOBS = [
  { id: 'tsup', t: 'Technicien ou technicienne support', fam: 'support', acc: 'Dès le BTS', sisr: 1, like: [3, 1, 3, 0], need: { pc: 2, win: 2, net: 2, tick: 2, com: 3, parc: 2, doc: 2 },
    day: ['Prendre les demandes, les trier, rassurer.', 'Dépanner sur place ou à distance.', 'Écrire ce qui a été fait, pour la prochaine fois.'], who: 'Entreprises, collectivités, prestataires informatiques.', next: 'Technicien systèmes et réseaux, responsable d\'un centre de services.' },
  { id: 'tsr', t: 'Technicien ou technicienne systèmes et réseaux', fam: 'infra', acc: 'Dès le BTS', sisr: 1, like: [1, 2, 2, 1], need: { win: 2, lin: 2, net: 2, srv: 2, sec: 2, doc: 2, tick: 2 },
    day: ['Installer et mettre à jour des serveurs.', 'Raccorder et surveiller les équipements du réseau.', 'Tenir la documentation à jour.'], who: 'Prestataires, services informatiques de taille moyenne.', next: 'Administrateur systèmes et réseaux.' },
  { id: 'exploit', t: 'Technicien ou technicienne d\'exploitation', fam: 'infra', acc: 'Dès le BTS', sisr: 1, like: [1, 2, 3, 0], need: { lin: 2, win: 2, sec: 2, tick: 2, doc: 2, net: 1 },
    day: ['Surveiller des écrans d\'alertes, parfois la nuit.', 'Appliquer la consigne prévue pour chaque alerte.', 'Transmettre à l\'équipe suivante.'], who: 'Hébergeurs, banques, hôpitaux, industrie.', next: 'Administrateur systèmes, analyste en cybersécurité.' },
  { id: 'admin', t: 'Administrateur ou administratrice systèmes et réseaux', fam: 'infra', acc: 'Après de l\'expérience ou un bac + 3', sisr: 1, like: [1, 3, 2, 2], need: { lin: 3, win: 3, net: 3, srv: 3, sec: 2, doc: 3, prog: 2 },
    day: ['Concevoir et faire évoluer les serveurs et le réseau.', 'Automatiser les tâches répétées.', 'Résoudre les pannes que le support n\'a pas pu régler.'], who: 'Toutes les organisations de plus de cent personnes environ.', next: 'Architecte, responsable d\'infrastructure.' },
  { id: 'soc', t: 'Analyste en cybersécurité', fam: 'secu', acc: 'Après de l\'expérience ou un bac + 3', sisr: 1, like: [1, 3, 3, 1], need: { lin: 3, net: 3, sec: 3, srv: 2, prog: 2, doc: 2 },
    day: ['Lire les alertes de sécurité et écarter les fausses.', 'Enquêter sur un comportement anormal.', 'Proposer une correction et la faire appliquer.'], who: 'Prestataires de sécurité, grandes entreprises, administrations.', next: 'Responsable de la réponse aux incidents.' },
  { id: 'cloud', t: 'Administrateur ou administratrice cloud', fam: 'infra', acc: 'Après de l\'expérience ou un bac + 3', sisr: 1, like: [0, 3, 1, 3], need: { lin: 3, net: 3, srv: 3, prog: 2, sec: 2, doc: 2 },
    day: ['Créer des serveurs loués chez un fournisseur, par programme.', 'Surveiller la facture autant que les machines.', 'Aider les développeurs à publier leur logiciel.'], who: 'Éditeurs de logiciels, commerce en ligne, prestataires.', next: 'Architecte cloud.' },
  { id: 'dev', t: 'Développeur ou développeuse', fam: 'dev', acc: 'Dès le BTS, plutôt option SLAM', sisr: 0, like: [1, 3, 0, 3], need: { prog: 3, sql: 3, doc: 2, com: 1 },
    day: ['Écrire et relire du code.', 'Tester avant de livrer.', 'Discuter du besoin avec les utilisateurs.'], who: 'Éditeurs, agences web, services informatiques.', next: 'Développeur confirmé, architecte logiciel.' },
  { id: 'dba', t: 'Administrateur ou administratrice de bases de données', fam: 'data', acc: 'Après de l\'expérience ou un bac + 3', sisr: 0, like: [0, 3, 2, 1], need: { sql: 3, lin: 3, srv: 2, sec: 2, doc: 2 },
    day: ['Garder les bases rapides, sauvegardées et protégées.', 'Relire les requêtes trop lentes.', 'Préparer les changements de version.'], who: 'Organisations qui vivent de leurs données.', next: 'Architecte de données.' },
  { id: 'web', t: 'Webmestre', fam: 'dev', acc: 'Dès le BTS', sisr: 0, like: [2, 1, 1, 2], need: { prog: 2, sql: 1, com: 2, doc: 2 },
    day: ['Mettre à jour le site et ses contenus.', 'Suivre l\'audience et le référencement.', 'Corriger ce qui gêne les visiteurs.'], who: 'Collectivités, associations, petites et moyennes entreprises.', next: 'Développeur, chef de projet web.' },
  { id: 'cp', t: 'Chef ou cheffe de projet informatique', fam: 'pilot', acc: 'Après de l\'expérience ou un bac + 5', sisr: 0, like: [3, 1, 1, 3], need: { com: 3, doc: 3, tick: 2, net: 1 },
    day: ['Comprendre le besoin et le faire préciser.', 'Découper le travail et suivre les délais.', 'Dire tôt ce qui ne va pas.'], who: 'Prestataires, grandes organisations.', next: 'Directeur de projet.' },
  { id: 'rssi', t: 'Responsable de la sécurité des systèmes d\'information (RSSI)', fam: 'secu', acc: 'Après plusieurs années d\'expérience', sisr: 0, like: [2, 2, 2, 3], need: { sec: 3, com: 3, doc: 3, net: 3 },
    day: ['Décider quels risques traiter d\'abord.', 'Convaincre la direction et les équipes.', 'Préparer l\'organisation au jour où ça arrive.'], who: 'Grandes organisations, établissements de santé, collectivités.', next: 'Directeur de la sécurité.' },
  { id: 'dsi', t: 'Directeur ou directrice des systèmes d\'information (DSI)', fam: 'pilot', acc: 'Après plusieurs années d\'expérience', sisr: 0, like: [3, 0, 2, 3], need: { com: 3, doc: 2, sec: 2 },
    day: ['Choisir où investir.', 'Diriger l\'équipe et les prestataires.', 'Rendre compte à la direction.'], who: 'Le poste de Karim chez Aurora.', next: 'Direction générale.' },
];
D.job = id => D.JOBS.find(j => j.id === id);
D.gaps = (L, jid) => { const j = D.job(jid || L.target); if (!j) return []; return Object.entries(j.need).map(([s, n]) => ({ s, need: n, have: L.pos[s] ? L.pos[s].lv : null, gap: n - (L.pos[s] ? L.pos[s].lv : 0) })).sort((a, b) => b.gap - a.gap); };

// situations de travail : relier un besoin de formation à un service rendu
D.SITU = [
  { id: 'w1', t: 'Hugo est absent : le site de la boutique ne répond plus sur le serveur Linux web01.', s: ['lin', 'srv'] },
  { id: 'w2', t: 'Dix postes neufs arrivent, et la procédure de préparation n\'est pas finie.', s: ['doc', 'win', 'parc'] },
  { id: 'w3', t: 'Le nouveau local de la billetterie doit recevoir ses adresses automatiquement.', s: ['srv', 'net'] },
  { id: 'w4', t: 'L\'inventaire de fin de trimestre est à rendre, sans Léa cette fois.', s: ['parc', 'doc'] },
  { id: 'w5', t: 'Le programme des étiquettes plante à chaque changement de saison.', s: ['prog', 'sql'] },
  { id: 'w6', t: 'Madame Perrin, à la billetterie, demande qu\'on lui explique la double authentification.', s: ['com', 'sec'] },
];
D.HOWS = [['cours', 'Suivre un cours, puis refaire l\'exercice sans regarder'], ['labo', 'Monter une petite maquette chez moi et la casser exprès'], ['binome', 'Faire avec Léa, puis refaire sous son regard'], ['video', 'Regarder une vidéo'], ['lire', 'Lire la documentation officielle et en faire une fiche']];
D.VERBFUZZY = ['m\'ameliorer', 'mieux connaitre', 'comprendre mieux', 'etre meilleur', 'progresser', 'devenir bon', 'maitriser linux', 'tout savoir', 'en savoir plus'];
D.goalIssues = (g, now) => {
  const out = []; const t = String(g.goal || '').trim(); const n = norm(t);
  if (t.length < 25) out.push('L\'objectif est trop court : dis ce que tu sauras faire.');
  else if (D.VERBFUZZY.some(v => n.includes(v))) out.push('L\'objectif est flou : « progresser » ne se vérifie pas. Commence par une action visible, par exemple « redémarrer », « rédiger », « installer ».');
  if (!DT.ok(g.by)) out.push('Il manque une date limite.');
  else { const k = DT.diff(now, g.by); if (k < 7) out.push('La date est trop proche : laisse-toi au moins une semaine.'); if (k > 120) out.push('La date est trop lointaine : au-delà de quatre mois, découpe l\'objectif.'); }
  if (!g.how) out.push('Choisis un moyen d\'apprendre.'); else if (g.how === 'video') out.push('Regarder une vidéo ne suffit pas : choisis un moyen où tu fais toi-même quelque chose.');
  if (!g.situ) out.push('Relie le besoin à une situation de travail chez Aurora.');
  else { const s = D.SITU.find(x => x.id === g.situ); if (s && !s.s.includes(g.sid)) out.push('Cette situation de travail ne demande pas cette compétence.'); }
  return out;
};
D.posIssues = L => {
  const out = [];
  for (const s of D.SKILLS) { const p = L.pos[s.id]; if (!p) continue;
    if (p.lv > s.max) out.push(`${s.t} : « ${D.LEVELS[p.lv]} » n'est prouvé par aucune ligne du carnet.`);
    else if (p.lv < s.max) out.push(`${s.t} : le carnet montre mieux que « ${D.LEVELS[p.lv]} ». Ne te dévalue pas.`); }
  return out;
};

// ===================================================================== environnement d'apprentissage
D.ZONES = [['learn', 'Apprendre', 'D\'où viennent les explications'], ['try', 'Pratiquer', 'Où tu peux casser sans conséquence'], ['note', 'Retenir', 'Où tu gardes une trace'], ['ask', 'Demander', 'Qui t\'aide quand tu bloques']];
D.TOOLS = [
  { id: 'cours', z: 'learn', t: 'Les cours du BTS', d: 'Tes cours à distance, tes manuels, Uptime. L\'ordre est déjà pensé pour toi.', ok: 1 },
  { id: 'doco', z: 'learn', t: 'La documentation officielle', d: 'Écrite par ceux qui fabriquent l\'outil : Microsoft Learn, manuel de Debian.', ok: 1 },
  { id: 'mooc', z: 'learn', t: 'Un cours en ligne gratuit (MOOC)', d: 'Des semaines de cours ouvertes à tous, par exemple sur FUN, la plateforme des universités françaises.', ok: 1 },
  { id: 'pirate', z: 'learn', t: 'CoursPremium-Gratuit.example', d: '« 400 formations payantes offertes. Installe notre lecteur pour commencer. »', ok: 0, why: 'Ce sont des copies illégales, et le « lecteur » à installer est un excellent moyen d\'attraper un virus.' },
  { id: 'reseau', z: 'learn', t: 'Des vidéos de trente secondes', d: 'Un réseau social qui enchaîne des astuces sans source.', ok: 0, why: 'Amusant, mais sans ordre, sans source et sans exercice. Ce n\'est pas une base pour apprendre.' },
  { id: 'vm', z: 'try', t: 'Des machines virtuelles sur mon ordinateur', d: 'Un ordinateur imité par un logiciel, à l\'intérieur du tien. S\'il casse, tu l\'effaces.', ok: 1 },
  { id: 'vieuxpc', z: 'try', t: 'Un vieil ordinateur et un switch d\'occasion', d: 'Du vrai matériel, à toi. Utile aussi pour les réalisations à présenter au jury.', ok: 1 },
  { id: 'simu', z: 'try', t: 'Un simulateur (Uptime)', d: 'Pour s\'entraîner vite. Il ne remplace pas une maquette réelle devant le jury.', ok: 1 },
  { id: 'prod', z: 'try', t: 'Le serveur web01 d\'Aurora, le soir', d: '« Il n\'y a personne après 19 h, ça ne gênera pas. »', ok: 0, why: 'web01 sert de vrais clients. On ne s\'entraîne jamais sur une machine en service, même le soir, et surtout pas sans autorisation.' },
  { id: 'notes', z: 'note', t: 'Un carnet de notes numérique', d: 'Une application de notes, avec recherche et étiquettes.', ok: 1 },
  { id: 'txt', z: 'note', t: 'Un dossier de fichiers texte', d: 'Un fichier par sujet, rangé comme tu l\'as appris sous Windows et Linux.', ok: 1 },
  { id: 'papier', z: 'note', t: 'Un cahier', d: 'Écrire à la main aide à retenir. Difficile à fouiller, impossible à copier d\'un clic.', ok: 1 },
  { id: 'postit', z: 'note', t: 'Des notes adhésives sur l\'écran', d: 'Toujours sous les yeux. Aux yeux de tout le monde aussi.', ok: 0, why: 'Elles tombent, se perdent, et finissent par porter un mot de passe à la vue de tous.' },
  { id: 'tutrice', z: 'ask', t: 'Léa, le jeudi à 17 h', d: 'Trente minutes par semaine, avec une liste de questions préparée.', ok: 1 },
  { id: 'forum', z: 'ask', t: 'Un forum d\'entraide', d: 'On y décrit le problème, ce qu\'on a essayé, et on relit les réponses avec prudence.', ok: 1 },
  { id: 'groupe', z: 'ask', t: 'Un groupe d\'autres candidats', d: 'Des gens qui préparent le même diplôme. Expliquer à un autre, c\'est apprendre deux fois.', ok: 1 },
  { id: 'ia', z: 'ask', t: 'Un assistant d\'IA, avec des règles', d: 'Pour reformuler ou s\'interroger. Jamais de donnée d\'Aurora, et tout se vérifie à la source.', ok: 1 },
  { id: 'iafuite', z: 'ask', t: 'Coller le journal du serveur dans une IA publique', d: '« Elle trouvera la panne toute seule. »', ok: 0, why: 'Un journal contient des noms, des adresses et des détails internes. Tu les enverrais hors d\'Aurora, sans accord et sans retour possible.' },
];
D.tool = id => D.TOOLS.find(t => t.id === id);
D.envIssues = L => { const out = []; D.ZONES.forEach(([z, t]) => { if (!L.tools.some(i => D.tool(i).z === z && D.tool(i).ok)) out.push(`${t} : aucune solution solide dans cette zone.`); }); L.tools.map(D.tool).filter(x => !x.ok).forEach(x => out.push(`${x.t} : ${x.why}`)); if (L.tools.length > 9) out.push('Plus de neuf outils : tu passeras ton temps à les ranger.'); return out; };
D.BACKUPS = [['aucune', 'Aucune copie, tout est sur mon ordinateur'], ['cle', 'Une copie sur une clé USB, rangée avec l\'ordinateur'], ['auto', 'Une copie automatique dans un autre endroit, testée une fois']];
D.WEEK = [['lun', 'Lundi'], ['mar', 'Mardi'], ['mer', 'Mercredi'], ['jeu', 'Jeudi'], ['ven', 'Vendredi'], ['sam', 'Samedi'], ['dim', 'Dimanche']];
D.ACTS = [['cours', 'Suivre un cours'], ['pratique', 'Pratiquer'], ['revision', 'Réviser mes cartes'], ['veille', 'Lire ma veille'], ['journal', 'Tenir mon journal']];
D.planStats = L => { const s = Object.entries(L.plan).filter(([, v]) => v && v.act && +v.min > 0); const by = {}; s.forEach(([, v]) => { by[v.act] = (by[v.act] || 0) + (+v.min); }); return { n: s.length, total: s.reduce((a, [, v]) => a + (+v.min), 0), by, max: Math.max(0, ...s.map(([, v]) => +v.min)), rev: s.filter(([, v]) => v.act === 'revision').length }; };
D.planIssues = L => {
  const p = D.planStats(L), out = [];
  if (p.n < 4) out.push(`${plur(p.n, 'séance')} dans la semaine : il en faut au moins quatre, courtes et espacées.`);
  if (p.max > 90) out.push('Une séance dépasse 90 minutes : au-delà, on lit sans retenir. Coupe-la en deux jours.');
  if (p.total < 120) out.push(`${p.total} minutes par semaine : vise au moins deux heures en tout.`);
  if (p.total > 420) out.push('Plus de sept heures en plus du travail : tu ne tiendras pas trois semaines.');
  if (!p.by.pratique) out.push('Aucune séance pour pratiquer.');
  if (p.rev < 2) out.push('Il faut au moins deux séances de révision : c\'est la répétition espacée qui fixe la mémoire.');
  if (p.n === 7) out.push('Garde au moins un jour sans rien : le repos aide aussi à retenir.');
  return out;
};

// ===================================================================== moteur de recherche d'exercice
// who : off (organisme ou fabricant), ident (auteur identifié), anon ; dt : ok, old, none ; goal : info, sell, exp ; ver : keep, check, drop
D.PAGES = [
  { id: 'ms1', h: 'learn.microsoft.com', p: '/fr-fr/lifecycle/products/windows-10-home-and-pro', t: 'Windows 10 Famille et Professionnel : cycle de vie', d: '2025-10-14', au: 'Microsoft', reel: true, ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Tableau tenu à jour par le fabricant. Windows 10, version 22H2 : fin de prise en charge le 14 octobre 2025. Après cette date, plus de mises à jour de sécurité gratuites. Un programme payant de mises à jour prolongées (ESU) existe pour les organisations qui ne peuvent pas migrer tout de suite.', w: 'C\'est la source primaire : le fabricant parle de son propre produit, avec une date précise.' },
  { id: 'pr1', h: 'lecable.example', p: '/2025/10/windows-10-fin', t: 'Windows 10 : ce qui change après la fin des mises à jour', d: '2025-10-15', au: 'Inès Morvan, journaliste', ft: 'html', who: 'ident', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Depuis hier, Windows 10 ne reçoit plus de mises à jour de sécurité gratuites. Les ordinateurs continuent de démarrer, mais chaque faille découverte restera ouverte. L\'article renvoie vers la page du cycle de vie de Microsoft et décrit trois choix : passer à Windows 11, remplacer le poste, ou payer la prolongation.', w: 'Article signé, daté, qui cite sa source primaire et la relie. Une bonne deuxième source.' },
  { id: 'bl1', h: 'blog-du-parc.example', p: '/windows-10-duree-de-vie', t: 'Windows 10 : combien de temps encore ?', d: '2019-03-12', au: 'Paul Ricard-Oger, technicien', ft: 'html', who: 'ident', dt: 'old', goal: 'info', ver: 'check',
    x: 'Bonne nouvelle : Windows 10 est pris en charge et reçoit une nouvelle version deux fois par an. Pas d\'inquiétude, vous êtes tranquille pour des années.', w: 'C\'était juste en 2019. Le sérieux de l\'auteur ne remplace pas la date : à vérifier avec une source récente.' },
  { id: 'fo1', h: 'forum-pc-entraide.example', p: '/t/88213', t: 'windows 10 encore a jour ou pas ???', d: '2026-02-08', au: 'xX_Tibo_Xx', ft: 'html', who: 'anon', dt: 'ok', goal: 'exp', ver: 'check',
    x: 'Moi j\'ai encore windows 10 et ça marche nickel, mon antivirus se met à jour donc c\'est que windows 10 est à jour. Réponse 2 : non rien à voir, l\'antivirus et windows c\'est pas les mêmes mises à jour.', w: 'Un témoignage anonyme : la première réponse confond deux choses. Il peut donner une piste, jamais une preuve.' },
  { id: 'sh1', h: 'boost-ton-pc-gratuit.example', p: '/windows-10-securite', t: 'Windows 10 plus sécurisé ? Téléchargez le correctif 2027 GRATUIT', d: '', au: '', ft: 'html', who: 'anon', dt: 'none', goal: 'sell', ver: 'drop',
    x: 'Votre Windows 10 est en DANGER ! Notre outil exclusif prolonge les mises à jour de sécurité jusqu\'en 2035. Cliquez sur le bouton vert, désactivez l\'antivirus, puis lancez l\'installation.', w: 'Ni auteur ni date, une peur, un bouton, et la demande de couper l\'antivirus : c\'est un piège. On ferme la page.' },
  { id: 'sh2', h: 'ordi-neuf-pas-cher.example', p: '/guide-fin-windows-10', t: 'Fin de Windows 10 : le guide complet pour choisir votre ordinateur neuf', d: '2026-01-20', au: 'L\'équipe commerciale', ft: 'html', who: 'anon', dt: 'ok', goal: 'sell', ver: 'check',
    x: 'Les mises à jour de sécurité de Windows 10 ont cessé en octobre 2025. Une seule solution sérieuse : un ordinateur neuf. Découvrez notre sélection. (Le guide ne dit pas que certains postes peuvent passer à Windows 11 sans être remplacés.)', w: 'La date est juste, mais le vendeur oublie la solution qui ne lui rapporte rien. À recouper.' },
  { id: 'ia1', h: 'reponse-express.example', p: '/ia/windows-10-support', t: 'Réponse générée : Windows 10 est-il encore pris en charge ?', d: '2026-11-30', au: 'Texte produit par une IA', ft: 'html', who: 'anon', dt: 'ok', goal: 'info', ver: 'check',
    x: 'Oui, Windows 10 est pris en charge jusqu\'au 10 octobre 2028 pour tous les utilisateurs, avec des mises à jour de sécurité complètes. (Aucune source citée.)', w: 'Phrase sûre d\'elle, aucune source, et une erreur : 2028 ne concerne que la prolongation payante pour les organisations. Une réponse d\'IA est une piste à vérifier.' },
  { id: 'pdf1', h: 'cooperative-des-dunes.example', p: '/doc/migration-postes.pdf', t: 'Compte rendu : passer 60 postes de Windows 10 à Windows 11', d: '2026-05-18', au: 'Service informatique de la Coopérative des Dunes', ft: 'pdf', who: 'ident', dt: 'ok', goal: 'exp', ver: 'keep',
    x: 'Document de douze pages. Après la fin des mises à jour de sécurité de Windows 10 en octobre 2025, nous avons trié les postes : 41 ont accepté Windows 11, 19 ont été remplacés. Les postes en attente ont été coupés d\'internet.', w: 'Retour d\'expérience signé et daté, avec des chiffres. Utile pour savoir comment s\'y prendre.' },
  { id: 'w11', h: 'learn.microsoft.com', p: '/fr-fr/windows/whats-new/windows-11-requirements', t: 'Configuration requise pour Windows 11', d: '2026-06-02', au: 'Microsoft', reel: true, ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Pour passer à Windows 11, l\'ordinateur doit avoir un processeur compatible, 4 Go de mémoire, 64 Go de stockage et une puce de sécurité appelée TPM 2.0. Les postes sous Windows 10 qui ne remplissent pas ces conditions ne sont pas pris en charge.', w: 'Source primaire pour savoir si le poste peut être conservé.' },
  { id: 'v1', h: 'videos-astuces.example', p: '/watch/91822', t: 'JE PROLONGE WINDOWS 10 EN 2 MINUTES (ça marche !!)', d: '2025-12-02', au: 'TechnoMax', ft: 'html', who: 'anon', dt: 'ok', goal: 'sell', ver: 'drop',
    x: 'Dans cette vidéo je vous montre la commande secrète. Lien du script dans la description, avec mon code promo. Lancez-le en administrateur, ne posez pas de questions.', w: 'Lancer en administrateur le script d\'un inconnu, c\'est lui donner les clés du poste.' },
  { id: 'c1', h: 'cert.cyber.gouv.fr', p: '/', t: 'CERT-FR : alertes et avis de sécurité', d: '2027-01-18', au: 'ANSSI', reel: true, ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Le CERT-FR est le centre de l\'État qui surveille les menaces informatiques. Il publie des avis (une faille existe et un correctif aussi) et des alertes (danger immédiat). Chaque publication existe aussi en flux RSS.', w: 'Source officielle française pour les failles de sécurité.' },
  { id: 'c2', h: 'cybermalveillance.gouv.fr', p: '/', t: 'Assistance et prévention en sécurité numérique', d: '2027-01-12', au: 'Groupement d\'intérêt public ACYMA', reel: true, ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Le service public d\'aide aux victimes de cybermalveillance. Fiches de conseils, affiches de sensibilisation et mise en relation avec des professionnels.', w: 'Officiel, pratique, écrit pour le grand public.' },
  { id: 'n1', h: 'cnil.fr', p: '/fr/comprendre-le-rgpd', t: 'Comprendre le RGPD', d: '2026-09-15', au: 'CNIL', reel: true, ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'La CNIL explique le règlement européen sur la protection des données : quelles données, quels droits, quelles obligations.', w: 'L\'autorité qui contrôle l\'application du texte en France.' },
  { id: 'deb1', h: 'debian.org', p: '/releases/trixie/', t: 'Debian 13 « trixie »', d: '2025-08-09', au: 'Projet Debian', reel: true, ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Debian 13 a été publiée le 9 août 2025. Les mises à jour de sécurité sont diffusées par le projet et annoncées sur une liste publique.', w: 'Le projet parle de son propre système.' },
  { id: 'ssh1', h: 'wiki-du-lycee.example', p: '/ssh-debutant', t: 'Se connecter en SSH : aide-mémoire pour débutants', d: '2026-10-04', au: 'Club informatique du lycée des Embruns', ft: 'html', who: 'ident', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'La commande ssh nom@machine ouvre un terminal sur un autre ordinateur. À la première connexion, vérifiez l\'empreinte affichée avec l\'administrateur.', w: 'Clair, daté, signé par un club identifiable.' },
  { id: 'ssh2', h: 'vieux-serveurs.example', p: '/telnet', t: 'Administrer un serveur Linux avec Telnet', d: '2003-05-21', au: 'Webmaster', ft: 'html', who: 'anon', dt: 'old', goal: 'info', ver: 'drop',
    x: 'Pour se connecter à distance, activez Telnet, c\'est le plus simple. Votre mot de passe voyage en clair mais qui irait l\'écouter ?', w: 'Une pratique de 2003, dangereuse aujourd\'hui.' },
  { id: 'pk1', h: 'horizon-numerique.example', p: '/cles-acces', t: 'Les clés d\'accès expliquées sans jargon', d: '2026-11-03', au: 'Salomé Kerr, ingénieure', ft: 'html', who: 'ident', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Une clé d\'accès (passkey) remplace le mot de passe. Le téléphone ou l\'ordinateur garde un secret et le site ne reçoit jamais ce secret : une fausse page ne peut donc pas le voler.', w: 'Signé, récent, et la limite du sujet est expliquée.' },
  { id: 'cv1', h: 'apec.fr', p: '/', t: 'Apec : conseils et offres pour les cadres et les jeunes diplômés', d: '2026-12-01', au: 'Association pour l\'emploi des cadres', reel: true, ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Offres d\'emploi, fiches métiers et conseils pour rédiger un CV et préparer un entretien. Accessible aux jeunes diplômés à partir de bac + 3.', w: 'Organisme connu, conseils gratuits.' },
  { id: 'cv2', h: 'francetravail.fr', p: '/', t: 'France Travail : offres et fiches métiers', d: '2027-01-05', au: 'Service public de l\'emploi', reel: true, ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Le service public de l\'emploi publie des offres et le répertoire des métiers (ROME), où chaque métier a une fiche : activités, compétences, conditions de travail.', w: 'Officiel et gratuit.' },
  { id: 'on1', h: 'onisep.fr', p: '/', t: 'Onisep : métiers et formations', d: '2026-11-20', au: 'Ministère chargé de l\'Éducation nationale', reel: true, ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Fiches métiers et formations. La fiche du BTS SIO option SISR présente les poursuites d\'études possibles : licence professionnelle, dernière année de BUT, école.', w: 'La référence publique pour l\'orientation.' },
  { id: 'rss1', h: 'horizon-numerique.example', p: '/lire-ses-flux', t: 'Lire ses flux RSS en dix minutes par jour', d: '2026-08-28', au: 'Salomé Kerr, ingénieure', ft: 'html', who: 'ident', dt: 'ok', goal: 'exp', ver: 'keep',
    x: 'Trois règles : peu de sources, une heure fixe, et on supprime sans regret un flux qu\'on ne lit plus.', w: 'Expérience signée et datée.' },
  { id: 'im1', h: 'imprimeflux.example', p: '/notes-de-version', t: 'ImprimeFlux : notes de version', d: '2027-01-14', au: 'Éditeur d\'ImprimeFlux', ft: 'html', who: 'off', dt: 'ok', goal: 'info', ver: 'keep',
    x: 'Version 8.2 : correction d\'un défaut d\'impression des billets au format long. Mise à jour conseillée.', w: 'L\'éditeur parle de son propre logiciel.' },
];
D.page = id => D.PAGES.find(p => p.id === id);
D.WHO = [['off', 'Organisme officiel ou fabricant'], ['ident', 'Personne ou équipe identifiée'], ['anon', 'Personne ne signe vraiment']];
D.DTS = [['ok', 'Récente pour ce sujet'], ['old', 'Trop ancienne pour ce sujet'], ['none', 'Aucune date']];
D.GOALS = [['info', 'Informer'], ['exp', 'Raconter une expérience'], ['sell', 'Vendre, ou faire cliquer']];
D.VERS = [['keep', 'Je peux m\'appuyer dessus'], ['check', 'Une piste, à recouper'], ['drop', 'J\'écarte']];
const STOP = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'de', 'du', 'd', 'et', 'ou', 'a', 'au', 'aux', 'en', 'est', 'il', 'que', 'qui', 'pour', 'dans', 'sur', 'par', 'ce', 'se', 'mon', 'ma', 'on', 'y', 't', 's', 'qu', 'encore', 'comment', 'pourquoi', 'je', 'mes']);
D.parseQuery = q => {
  const o = { all: [], phrases: [], not: [], site: '', ft: '', after: '', before: '', ops: [] };
  let s = norm(q).replace(/[“”«»]/g, '"');
  s = s.replace(/(-?)"([^"]+)"/g, (m, neg, p) => { const v = words(p).join(' '); if (v) { if (neg) o.not.push(v); else { o.phrases.push(v); o.ops.push('phrase'); } } return ' '; });
  for (const t of s.split(/\s+/).filter(Boolean)) {
    let m;
    if ((m = /^site:(.+)$/.exec(t))) { o.site = m[1].replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, ''); o.ops.push('site'); }
    else if ((m = /^filetype:(.+)$/.exec(t))) { o.ft = m[1]; o.ops.push('filetype'); }
    else if ((m = /^after:(\d{4}(-\d\d){0,2})$/.exec(t))) { o.after = (m[1] + '-01-01').slice(0, 10); o.ops.push('after'); }
    else if ((m = /^before:(\d{4}(-\d\d){0,2})$/.exec(t))) { o.before = (m[1] + '-01-01').slice(0, 10); o.ops.push('before'); }
    else if (/^-[a-z0-9]/.test(t)) { o.not.push(words(t.slice(1)).join(' ')); o.ops.push('minus'); }
    else words(t.replace(/^'|'$/g, '')).forEach(w => { const v = w.replace(/^[a-z]'/, ''); if (v && !STOP.has(v)) o.all.push(v); });
  }
  o.ops = [...new Set(o.ops)]; return o;
};
const stem = w => (w.length > 4 ? w.replace(/(s|x)$/, '') : w);
D.search = q => {
  const Q = D.parseQuery(q); if (!Q.all.length && !Q.phrases.length && !Q.site && !Q.ft) return { q, Q, hits: [] };
  const hits = [];
  for (const p of D.PAGES) {
    const txt = ' ' + words([p.t, p.x, p.au, p.h].join(' ')).join(' ') + ' '; const title = ' ' + words(p.t).join(' ') + ' ';
    if (Q.site && !(p.h === Q.site || p.h.endsWith('.' + Q.site) || Q.site === 'gouv.fr' && p.h.endsWith('gouv.fr'))) continue;
    if (Q.ft && p.ft !== Q.ft) continue;
    if (Q.after && !(p.d && p.d >= Q.after)) continue; if (Q.before && !(p.d && p.d < Q.before)) continue;
    if (Q.phrases.some(f => !txt.includes(' ' + f + ' '))) continue;
    if (Q.not.some(f => txt.includes(' ' + f + ' '))) continue;
    // sans guillemets, le moteur est tolérant : la moitié des mots suffit
    const n = Q.all.filter(w => txt.includes(stem(w))).length; if (Q.all.length && n < Math.ceil(Q.all.length / 2)) continue;
    // les pages « qui crient » remontent : l'ordre d'affichage n'est pas une preuve de sérieux
    const s = n * 3 + Q.all.filter(w => title.includes(stem(w))).length * 2 + (p.goal === 'sell' ? 3 : 0) + (p.who === 'off' ? 1 : 0);
    hits.push([s, p]);
  }
  hits.sort((a, b) => b[0] - a[0]); return { q, Q, hits: hits.map(h => h[1]) };
};
D.evalOk = (L, id) => { const e = L.evals[id], p = D.page(id); return !!e && !!p && e.who === p.who && e.dt === p.dt && e.goal === p.goal && e.ver === p.ver; };
D.ANSWERS = [
  { id: 'a1', t: 'Non. Les mises à jour de sécurité gratuites de Windows 10 ont cessé le 14 octobre 2025. Le poste doit passer à Windows 11 s\'il est compatible, sinon être remplacé. Je le signale à Léa.', ok: 1 },
  { id: 'a2', t: 'Oui, jusqu\'au 10 octobre 2028. Il n\'y a rien à faire avant cette date, on le notera dans l\'inventaire.', ok: 0, why: 'C\'est la date de la prolongation payante pour les organisations. Rien ne dit qu\'Aurora l\'a achetée pour ce poste.' },
  { id: 'a3', t: 'Oui, tant que l\'antivirus se met à jour chaque matin, le poste est protégé comme les autres.', ok: 0, why: 'L\'antivirus ne bouche pas les failles de Windows. Ce sont deux mises à jour différentes.' },
  { id: 'a4', t: 'Non. Depuis octobre 2025, Windows 10 ne démarre plus : il faut remplacer le poste avant qu\'il s\'éteigne.', ok: 0, why: 'Le poste continue de démarrer. C\'est justement le piège : tout semble normal.' },
];

// ===================================================================== flux, articles, alertes
D.THEMES = { secu: 'Sécurité', sys: 'Systèmes et logiciels', net: 'Réseau', droit: 'Droit et données', metier: 'Métier', techno: 'Technologies émergentes', autre: 'Autre' };
D.FKIND = { off: 'Officiel', edit: 'Éditeur', presse: 'Presse', blog: 'Blog signé', pub: 'Publicité' };
// pd : publications par jour ; mn : minutes par publication (tri et lecture)
D.FEEDS = [
  { id: 'certa', t: 'CERT-FR, alertes', site: 'cert.cyber.gouv.fr', url: 'https://www.cert.cyber.gouv.fr/alerte/feed/', reel: true, k: 'off', th: 'secu', pd: 0.1, mn: 5, last: 3, d: 'Les dangers immédiats. Rare, donc à lire tout de suite.' },
  { id: 'certv', t: 'CERT-FR, avis', site: 'cert.cyber.gouv.fr', url: 'https://www.cert.cyber.gouv.fr/avis/feed/', reel: true, k: 'off', th: 'secu', pd: 6, mn: 1.5, last: 0, d: 'Les failles corrigées, produit par produit. Beaucoup de publications : à filtrer sur ce qu\'on utilise.' },
  { id: 'cyberm', t: 'Cybermalveillance.gouv.fr', site: 'cybermalveillance.gouv.fr', url: 'https://www.cybermalveillance.gouv.fr/feed/atom-flux-actualites', reel: true, k: 'off', th: 'secu', pd: 0.3, mn: 4, last: 4, d: 'Arnaques du moment et supports de sensibilisation.' },
  { id: 'cnil', t: 'CNIL, actualités', site: 'cnil.fr', url: 'https://www.cnil.fr/fr/rss.xml', reel: true, k: 'off', th: 'droit', pd: 0.5, mn: 3, last: 1, d: 'Données personnelles : règles, conseils, sanctions.' },
  { id: 'deb', t: 'Debian, annonces de sécurité', site: 'debian.org', url: 'https://www.debian.org/security/dsa', reel: true, k: 'off', th: 'sys', pd: 2, mn: 0.5, last: 0, d: 'En anglais. Une ligne par paquet corrigé.' },
  { id: 'nova', t: 'NovaGate, bulletins de sécurité', site: 'novagate.example', url: 'https://novagate.example/bulletins.xml', k: 'edit', th: 'secu', pd: 0.1, mn: 4, last: 6, d: 'Le fabricant du boîtier d\'accès à distance du stade.' },
  { id: 'impr', t: 'ImprimeFlux, notes de version', site: 'imprimeflux.example', url: 'https://imprimeflux.example/versions.xml', k: 'edit', th: 'sys', pd: 0.05, mn: 4, last: 7, d: 'Le logiciel d\'impression des billets de la billetterie.' },
  { id: 'cable', t: 'Le Câble', site: 'lecable.example', url: 'https://lecable.example/rss', k: 'presse', th: 'sys', pd: 7, mn: 0.8, last: 0, d: 'Presse informatique généraliste, articles signés.' },
  { id: 'terrain', t: 'Réseau et terrain', site: 'reseau-terrain.example', url: 'https://reseau-terrain.example/feed/', k: 'blog', th: 'net', pd: 0.3, mn: 6, last: 5, d: 'Le blog d\'une technicienne réseau : pannes vécues et photos d\'armoires réseau.' },
  { id: 'horizon', t: 'Horizon numérique', site: 'horizon-numerique.example', url: 'https://horizon-numerique.example/atom.xml', k: 'blog', th: 'techno', pd: 0.2, mn: 8, last: 9, d: 'Ce qui arrive, expliqué lentement, par une ingénieure.' },
  { id: 'nour', t: 'Carnet de Nour', site: 'carnet-de-nour.example', url: 'https://carnet-de-nour.example/feed/', k: 'blog', th: 'metier', pd: 0.2, mn: 5, last: 8, d: 'Journal d\'une diplômée du BTS SIO : recrutement, premiers mois, erreurs.' },
  { id: 'deals', t: 'TopPromos High-Tech', site: 'toppromos.example', url: 'https://toppromos.example/rss', k: 'pub', th: 'autre', pd: 45, mn: 0.2, last: 0, d: 'Des promotions, toute la journée.' },
  { id: 'rumeur', t: 'Rumeurs Tech 24/7', site: 'rumeurstech.example', url: 'https://rumeurstech.example/feed', k: 'pub', th: 'autre', pd: 30, mn: 0.3, last: 0, d: 'Titres criards, aucune signature, beaucoup de publicité.' },
  { id: 'dimanche', t: 'L\'admin du dimanche', site: 'admin-du-dimanche.example', url: 'https://admin-du-dimanche.example/rss.xml', k: 'blog', th: 'sys', pd: 0, mn: 0, last: 1650, d: 'Bon blog en son temps. Dernière publication en 2022.' },
];
D.feed = id => D.FEEDS.find(f => f.id === id);
D.NOFEED = ['learn.microsoft.com', 'forum-pc-entraide.example', 'boost-ton-pc-gratuit.example', 'apec.fr'];
D.INVENT = [['NovaGate', 'Boîtier d\'accès à distance du stade (version 5.1)'], ['ImprimeFlux', 'Impression des billets à la billetterie (version 8.1)'], ['Debian', 'Serveur web01 (Debian 13)'], ['Windows 11', '380 postes de travail'], ['GLPI', 'Inventaire et tickets']];
// sev : 3 danger immédiat, 2 à traiter bientôt, 1 à savoir, 0 bruit ; aur : concerne Aurora
D.ARTS = [
  { id: 'x01', f: 'dimanche', d: '2022-07-10', t: 'Je fais une pause', x: 'Ce blog s\'arrête quelques semaines. Merci à toutes et à tous !', sev: 0 },
  { id: 'x02', f: 'deals', d: '2027-01-11', t: 'FLASH : -70 % sur les souris lumineuses', x: 'Offre valable deux heures. Lien partenaire.', sev: 0 },
  { id: 'x03', f: 'deals', d: '2027-01-10', t: 'Le top 10 des claviers à moins de 20 euros', x: 'Classement établi selon nos partenaires. Lien partenaire.', sev: 0 },
  { id: 'x04', f: 'rumeur', d: '2027-01-11', t: 'INCROYABLE : votre box vous écoute ?', x: 'Un ami d\'un ami aurait démonté sa box. Ce qu\'il y a trouvé va vous étonner. Cliquez page suivante.', sev: 0 },
  { id: 'x05', f: 'cyberm', d: '2027-01-08', t: 'Faux conseillers bancaires : les bons réflexes', x: 'Une personne vous appelle et se présente comme votre banque. Elle connaît votre nom et vous presse de valider une opération. Raccrochez, puis rappelez votre agence avec le numéro inscrit au dos de votre carte. Aucune banque ne demande un code au téléphone.', sev: 1, aur: 1 },
  { id: 'x06', f: 'nour', d: '2027-01-07', t: 'Mon premier mois : ce que l\'école ne m\'avait pas dit', x: 'On m\'a confié le téléphone dès le deuxième jour. J\'ai appris à dire « je ne sais pas, je vérifie et je vous rappelle à 14 h », et surtout à rappeler vraiment à 14 h.', sev: 1 },
  { id: 'x07', f: 'horizon', d: '2027-01-06', t: 'Clés d\'accès : la fin du mot de passe ?', x: 'Une clé d\'accès, passkey en anglais, remplace le mot de passe par un secret gardé dans le téléphone ou l\'ordinateur. Le site ne reçoit jamais ce secret : une fausse page ne peut pas le voler. Il reste deux questions pratiques. Que faire quand on perd son téléphone ? Et comment équiper les personnes qui partagent un même poste ? Les grandes plateformes proposent déjà cette connexion.', sev: 1, aur: 1, emerg: 1 },
  { id: 'x08', f: 'terrain', d: '2027-01-12', t: 'Le câble rongé derrière l\'armoire réseau', x: 'Trois jours de coupures aléatoires, deux switchs changés pour rien. La cause : une souris. Morale : on regarde le câble avant de toucher aux réglages.', sev: 1 },
  { id: 'x09', f: 'cnil', d: '2027-01-15', t: 'Recrutement : combien de temps garder un CV ?', x: 'Rappel aux employeurs : sauf accord ou demande du candidat, le dossier d\'une personne non retenue se conserve au plus deux ans après le dernier contact. La personne doit en être informée et peut demander l\'effacement avant.', sev: 1, aur: 1 },
  { id: 'x10', f: 'certv', d: '2027-01-20', t: 'Multiples vulnérabilités dans CobaltoCMS (exercice)', x: 'Plusieurs vulnérabilités ont été découvertes dans CobaltoCMS. Elles permettent à un attaquant de modifier des pages. Solution : installer la version 4.7. Référence : AVIS-EXERCICE-0041.', sev: 2 },
  { id: 'x11', f: 'certv', d: '2027-01-20', t: 'Vulnérabilité dans TablurPro (exercice)', x: 'Une vulnérabilité a été découverte dans TablurPro pour tablettes. Elle permet une lecture de fichiers. Solution : installer le correctif de l\'éditeur. Référence : AVIS-EXERCICE-0042.', sev: 2 },
  { id: 'x12', f: 'cable', d: '2027-01-20', t: 'Les écoles se mettent au logiciel libre', x: 'Deux régions équipent leurs lycées de suites bureautiques libres. Bilan contrasté : des économies, mais un besoin de formation sous-estimé.', sev: 1 },
  { id: 'x13', f: 'deb', d: '2027-01-20', t: 'DSA, avis de sécurité Debian (exercice) : security update for libphoto', x: 'A flaw in the libphoto package could crash programs opening a crafted image. We recommend that you upgrade your packages.', sev: 1, aur: 1 },
  { id: 'x14', f: 'certa', d: '2027-01-27', t: 'Vulnérabilité dans les boîtiers NovaGate, exploitée activement (exercice)', x: 'Le CERT-FR a connaissance de l\'exploitation active d\'une vulnérabilité dans les boîtiers d\'accès à distance NovaGate, versions antérieures à 5.3. Elle permet à une personne non identifiée de prendre le contrôle du boîtier. L\'éditeur a publié la version 5.3 qui corrige la faille. Dans l\'attente, limiter l\'accès à l\'interface d\'administration. Rechercher les traces d\'une intrusion. Référence : ALERTE-EXERCICE-0003.', sev: 3, aur: 1, prod: 'NovaGate', crit: 1 },
  { id: 'x15', f: 'nova', d: '2027-01-26', t: 'Bulletin de sécurité NG-2027-02 : version 5.3 disponible', x: 'Cette version corrige un défaut du contrôle d\'accès à la page d\'administration. Toutes les versions antérieures à 5.3 sont touchées. L\'installation demande un redémarrage de quatre minutes environ. Mesure d\'attente : n\'autoriser la page d\'administration que depuis le réseau interne.', sev: 3, aur: 1, prod: 'NovaGate', crit: 1 },
  { id: 'x16', f: 'rumeur', d: '2027-01-27', t: 'NovaGate : TOUS les stades de France piratés cette nuit ?!', x: 'Selon une source anonyme, des dizaines de stades seraient paralysés. Nous n\'avons pas pu vérifier. Partagez avant suppression !', sev: 0, prod: 'NovaGate' },
  { id: 'x17', f: 'cable', d: '2027-01-27', t: 'Faille NovaGate : l\'éditeur publie un correctif en urgence', x: 'Le fabricant NovaGate a publié mardi la version 5.3 de son boîtier d\'accès à distance. La faille corrigée est déjà utilisée par des attaquants, selon le CERT-FR. Les clients sont invités à mettre à jour sans attendre et à vérifier leurs journaux.', sev: 3, aur: 1, prod: 'NovaGate' },
  { id: 'x18', f: 'horizon', d: '2027-01-25', t: 'Des assistants d\'IA au centre de services : utile, à trois conditions', x: 'Un assistant peut proposer une première réponse à partir de la base de connaissances. Trois conditions reviennent dans les retours d\'expérience : une base à jour, une relecture humaine, et aucune donnée personnelle envoyée à un service extérieur. Sans base à jour, l\'assistant répète des erreurs avec beaucoup d\'assurance.', sev: 1, aur: 1, emerg: 1 },
  { id: 'x19', f: 'certv', d: '2027-01-27', t: 'Vulnérabilité dans RoutoMax (exercice)', x: 'Une vulnérabilité a été découverte dans les routeurs RoutoMax. Solution : installer la version 12.4. Référence : AVIS-EXERCICE-0057.', sev: 2 },
  { id: 'x20', f: 'terrain', d: '2027-01-24', t: 'Wi-Fi 7 au gymnase : ce que j\'ai mesuré', x: 'Le débit double quand on est près de la borne. À quarante mètres, plus aucune différence avec l\'ancienne. Avant d\'acheter, comptez vos murs.', sev: 1 },
  { id: 'x21', f: 'nour', d: '2027-02-02', t: 'J\'ai relu trente CV : ce qui m\'a donné envie de rappeler', x: 'Une page, des faits, et un lien qui marche. Les trois quarts disaient « motivé ». Un seul disait « 63 tickets clos en un mois ».', sev: 1 },
  { id: 'x22', f: 'cnil', d: '2027-02-09', t: 'Photos sur les réseaux : demander avant de publier', x: 'Une photo où une personne est reconnaissable est une donnée personnelle. Demandez son accord avant de la publier, et retirez-la si la personne le demande.', sev: 1, aur: 1 },
  { id: 'x23', f: 'certa', d: '2027-02-26', t: 'Vulnérabilité dans ImprimeFlux, exploitée activement (exercice)', x: 'Le CERT-FR signale l\'exploitation active d\'une vulnérabilité dans ImprimeFlux, versions antérieures à 8.4. Un fichier d\'impression piégé permet d\'exécuter un programme sur le poste. L\'éditeur a publié la version 8.4. Dans l\'attente, ne pas ouvrir de fichier d\'impression reçu par messagerie. Référence : ALERTE-EXERCICE-0009.', sev: 3, aur: 1, prod: 'ImprimeFlux', crit: 2 },
  { id: 'x24', f: 'impr', d: '2027-02-25', t: 'ImprimeFlux 8.4 : mise à jour de sécurité', x: 'La version 8.4 contrôle mieux les fichiers d\'impression reçus. Nous recommandons à tous nos clients de l\'installer cette semaine. L\'installation dure deux minutes et ne change aucun réglage.', sev: 3, aur: 1, prod: 'ImprimeFlux', crit: 2 },
  { id: 'x25', f: 'cable', d: '2027-02-25', t: 'Pourquoi les pannes du lundi matin n\'en sont pas', x: 'Mots de passe oubliés, câbles débranchés par le ménage, mises à jour du week-end : une enquête auprès de quarante centres de services.', sev: 1 },
];
D.art = id => D.ARTS.find(a => a.id === id);
D.inbox = L => D.ARTS.filter(a => a.d <= L.today && L.subs[a.f] && !(L.rules[a.f] && !norm(a.t + ' ' + a.x).includes(norm(L.rules[a.f])))).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
D.loadOf = (L, id) => { const f = D.feed(id); return f.pd * f.mn * (L.rules[id] ? 0.2 : 1); };
D.load = L => Math.round(Object.keys(L.subs).reduce((s, id) => s + D.loadOf(L, id), 0) * 10) / 10;
D.themes = L => [...new Set(Object.keys(L.subs).map(id => D.feed(id)).filter(f => f && f.pd > 0 && f.k !== 'pub').map(f => f.th))];
D.FOLDERS = ['À lire tout de suite', 'Chaque semaine', 'Quand j\'ai le temps'];
D.FREQS = [['now', 'Dès que possible'], ['day', 'Une fois par jour au maximum'], ['week', 'Une fois par semaine au maximum']];
D.alertIssues = a => {
  const Q = D.parseQuery(a.q || ''), out = []; const n = norm(a.q);
  if (!a.q || n.trim().length < 4) return ['Tape des mots à surveiller.'];
  if (!D.INVENT.some(([p]) => n.includes(norm(p)))) out.push('Aucun produit utilisé par Aurora dans cette alerte : regarde l\'inventaire à droite.');
  if (!Q.phrases.length) out.push('Mets l\'expression exacte entre guillemets, sinon l\'alerte ramènera tout et n\'importe quoi.');
  if (Q.all.length + Q.phrases.length < 2) out.push('Le nom du produit seul est trop large : ajoute ce que tu cherches, par exemple faille ou correctif.');
  if (!a.freq) out.push('Choisis une fréquence.'); if (!a.to) out.push('Choisis où recevoir les résultats.');
  return out;
};

// ===================================================================== fiches de veille et bulletin
D.FKINDS = [['menace', 'Menace ou faille'], ['techno', 'Technologie émergente'], ['droit', 'Règle ou obligation'], ['methode', 'Méthode ou astuce']];
D.ficheIssues = (L, f) => {
  const out = []; const src = f.src.map(D.art).filter(Boolean); const body = [f.res, f.imp, f.act].join(' ');
  if (String(f.t || '').trim().length < 10) out.push('Titre trop court : on doit comprendre le sujet sans ouvrir la fiche.');
  if (!src.length) out.push('Aucune source. Une information sans source est une rumeur.');
  if (src.some(a => D.feed(a.f).k === 'pub')) out.push('Une des sources est un site de rumeurs ou de publicité. Retire-la.');
  if (f.kind === 'menace' && !src.some(a => ['off', 'edit'].includes(D.feed(a.f).k))) out.push('Pour une menace, il faut une source primaire : le CERT-FR ou l\'éditeur.');
  if (f.kind === 'menace' && src.length < 2) out.push('Pour une menace, recoupe avec une deuxième source.');
  if (src.length > 1 && !src.every(a => (a.prod || a.id) === (src[0].prod || src[0].id))) out.push('Tes sources ne parlent pas du même sujet : une fiche, une idée.');
  const r = String(f.res || '').trim();
  if (r.length < 80) out.push(`Résumé : ${r.length} caractères. Il en faut au moins 80 pour dire quoi, qui et quand.`);
  if (r.length > 700) out.push('Résumé : plus de 700 caractères. Personne ne le lira, coupe.');
  for (const a of src) { const c = D.copied(r, a.x); if (c) { out.push(`Résumé recopié (« ${c}… »). Dis-le avec tes mots, ou cite entre guillemets dans le champ Citation.`); break; } }
  if (String(f.imp || '').trim().length < 25) out.push('Dis ce que cela change pour Aurora, en une phrase.');
  if (String(f.act || '').trim().length < 15) out.push('Il manque l\'action proposée, même si c\'est « rien à faire pour l\'instant ».');
  if (f.cit) { if (f.cit.length > 250) out.push('Citation trop longue : le droit de courte citation porte bien son nom.'); else if (src.length && !src.some(a => norm(a.x).includes(norm(f.cit.replace(/^[«"\s]+|[»"\s]+$/g, ''))))) out.push('La citation ne correspond à aucune des sources. On ne modifie pas une citation.'); }
  for (const c of D.confid(body)) out.push(`La fiche contient ${c}. Retire-le.`);
  return out;
};
D.AUD = [['eq', 'L\'équipe informatique d\'Aurora'], ['all', 'Tous les salariés d\'Aurora'], ['pub', 'Public, sur mon profil professionnel']];
D.bulletinIssues = L => {
  const b = L.bull, out = [];
  if (String(b.t || '').trim().length < 8) out.push('Donne un titre au bulletin.');
  if (b.items.length < 2) out.push('Choisis au moins deux fiches.'); if (b.items.length > 5) out.push('Plus de cinq sujets : le lecteur décroche. Choisir, c\'est le travail.');
  if (String(b.intro || '').trim().length < 40) out.push('Écris deux phrases d\'introduction : pourquoi ces sujets, cette semaine.');
  if (!b.to) out.push('Choisis à qui tu l\'envoies.'); else if (b.to !== 'eq' && b.items.some(id => (L.fiches.find(f => f.id === id) || {}).kind === 'menace')) out.push('Une faille qui touche un boîtier d\'Aurora ne se raconte pas hors de l\'équipe informatique tant qu\'elle n\'est pas corrigée.');
  for (const id of b.items) { const f = L.fiches.find(x => x.id === id); if (f && D.ficheIssues(L, f).length) out.push(`La fiche « ${f.t || 'sans titre'} » n'est pas terminée.`); }
  for (const c of D.confid(b.intro)) out.push(`L'introduction contient ${c}.`);
  return out;
};

// ===================================================================== l'offre d'immersion, le CV, la lettre, la candidature
D.OFFER = {
  t: 'Immersion de deux semaines, équipe infrastructure', org: 'Ondalis, prestataire informatique d\'Aurora', from: '2027-06-07', to: '2027-06-18', limit: '2027-02-12', mail: 'melanie.faure@ondalis.example',
  p: ['Ondalis accueille une personne en alternance pendant deux semaines, du 7 au 18 juin 2027, avec l\'accord d\'Aurora.', 'Tu accompagneras nos techniciens chez les clients : préparation de postes Windows, raccordement au réseau, suivi des tickets.', 'Nous cherchons quelqu\'un qui sait accueillir une demande, écrire un compte rendu clair et tenir un inventaire à jour. Des notions de Linux sont un plus.', 'Adresse ton CV et une lettre à Mélanie Faure avant le 12 février 2027. Objet du message : « Immersion juin 2027 », suivi de ton nom.'],
  kw: [['windows', 'Windows'], ['reseau', 'réseau'], ['ticket', 'tickets'], ['compte rendu|comptes rendus', 'compte rendu'], ['inventaire|recense', 'inventaire'], ['linux', 'Linux'], ['procedure', 'procédure'], ['accueil', 'accueil']],
};
D.offerHits = txt => { const n = norm(txt); return D.OFFER.kw.filter(([re]) => new RegExp(re).test(n)).map(k => k[1]); };
D.MAILS = [['camille.le.gamer06@mail.example', 'camille.le.gamer06@mail.example'], ['camille.arnaud@mail.example', 'camille.arnaud@mail.example'], ['camille@aurora-sport.fr', 'camille@aurora-sport.fr (messagerie du travail)']];
D.HEAD = [
  { k: 'mail', t: 'Adresse électronique', must: 1 }, { k: 'tel', t: 'Téléphone', must: 1 }, { k: 'city', t: 'Ville et mobilité', must: 1 }, { k: 'link', t: 'Lien vers le portfolio', must: 0 },
  { k: 'photo', t: 'Photo', must: 0, free: 1 }, { k: 'birth', t: 'Date et lieu de naissance', must: -1 }, { k: 'family', t: 'Situation familiale', must: -1 }, { k: 'secu', t: 'Numéro de Sécurité sociale', must: -1 },
];
D.SECS = { exp: 'Expériences', form: 'Formation', comp: 'Compétences', proj: 'Projets personnels', loi: 'Centres d\'intérêt' };
D.CVLV = ['—', 'notions', 'autonome', 'capable de l\'expliquer'];
const CV0 = () => ({
  title: 'CV', mail: 'camille.le.gamer06@mail.example', tel: '06 39 98 12 34', city: 'Saint-Malin, permis B', link: '',
  on: { mail: true, tel: true, city: true, link: false, photo: false, birth: true, family: true, secu: true },
  order: ['loi', 'form', 'comp', 'exp', 'proj'], skills: [{ id: 'win', lv: 3 }, { id: 'lin', lv: 3 }],
  lines: [
    { id: 'e1', s: 'exp', when: 'Depuis septembre 2026', where: 'Aurora, service informatique (alternance)', x: 'Diverses tâches informatiques', on: true },
    { id: 'e2', s: 'exp', when: 'Depuis septembre 2026', where: 'Aurora, centre de services', x: 'On a participé aux tickets', on: true },
    { id: 'e3', s: 'exp', when: 'Été 2025', where: 'Camping des Pins', x: 'Boulot d\'été', on: true },
    { id: 'f1', s: 'form', when: '2026 – 2028', where: 'BTS SIO, option SISR, à distance', x: 'En cours', on: true },
    { id: 'f2', s: 'form', when: '2025', where: 'Baccalauréat STMG, lycée des Embruns', x: 'Obtenu', on: true },
    { id: 'f3', s: 'form', when: '2022', where: 'Brevet des collèges', x: 'Obtenu avec 12,4 de moyenne', on: true },
    { id: 'p1', s: 'proj', when: '2027', where: 'Chez moi', x: 'Monté une maquette de deux ordinateurs reliés par un switch d\'occasion', on: false },
    { id: 'l1', s: 'loi', when: '', where: 'Loisirs', x: 'Cinéma, musique, sport, voyages, amis', on: true },
    { id: 'l2', s: 'loi', when: '', where: 'Handball en club', x: 'Arbitre des équipes de jeunes, un samedi sur deux', on: false },
  ],
});
D.cvText = L => { const c = L.cv; return [c.title, c.city, ...c.lines.filter(l => l.on).map(l => `${l.where} ${l.x}`), ...c.skills.map(s => D.skill(s.id).t)].join('\n'); };
D.cvLen = L => { const c = L.cv; let n = 5 + D.HEAD.filter(h => c.on[h.k]).length; for (const s of c.order) { const li = s === 'comp' ? c.skills.length : c.lines.filter(l => l.on && l.s === s).reduce((a, l) => a + 2 + Math.ceil(String(l.x).length / 80), 0); if (li) n += li + 2; } return n; };
D.CVMAX = 44;
D.lineIssues = l => {
  const out = []; if (l.s !== 'exp') return out;
  if (!D.hasVerb(l.x)) out.push('Commence par ce que tu as fait : un verbe d\'action.');
  if (!D.hasFact(l.x)) out.push('Ajoute un fait vérifiable : un nombre, une fréquence, un résultat.');
  if (D.vague(l.x)) out.push('« On », c\'est qui ? Dis ce que toi, tu as fait.');
  if (String(l.x).length > 220) out.push('Trop long : une ou deux lignes suffisent.');
  return out;
};
D.cvIssues = L => {
  const c = L.cv, out = [];
  if (norm(c.title).trim() === 'cv' || String(c.title).trim().length < 12) out.push(['head', 'Le titre « CV » n\'apprend rien. Écris ce que tu prépares et ce que tu cherches.']);
  if (/gamer/.test(c.mail)) out.push(['head', 'Cette adresse électronique fait sourire. Choisis prénom.nom.']);
  if (/aurora-sport/.test(c.mail)) out.push(['head', 'N\'utilise pas la messagerie du travail pour chercher un autre poste : elle ne t\'appartient pas.']);
  for (const h of D.HEAD) { if (h.must === 1 && !c.on[h.k]) out.push(['head', `Il manque : ${h.t.toLowerCase()}.`]); if (h.must === -1 && c.on[h.k]) out.push(['head', `Retire : ${h.t.toLowerCase()}. ${h.k === 'secu' ? 'Ce numéro ne se donne qu\'après l\'embauche.' : 'Cela n\'a pas de lien avec le poste.'}`]); }
  const exp = c.lines.filter(l => l.on && l.s === 'exp'); if (exp.length < 3) out.push(['exp', 'Garde au moins trois expériences : l\'accueil d\'un camping compte aussi.']);
  exp.forEach(l => D.lineIssues(l).forEach(t => out.push(['exp', `${l.where} : ${t}`])));
  if (c.lines.some(l => l.on && l.id === 'f3')) out.push(['form', 'Le brevet n\'apporte plus rien après le baccalauréat : retire-le.']);
  if (c.lines.some(l => l.on && l.id === 'l1')) out.push(['loi', '« Cinéma, musique, sport » pourrait figurer sur tous les CV. Un seul loisir précis vaut mieux.']);
  if (c.skills.length < 4) out.push(['comp', 'Cite au moins quatre compétences.']);
  c.skills.forEach(s => { const k = D.skill(s.id); if (s.lv > k.max) out.push(['comp', `${k.t} : « ${D.CVLV[s.lv]} » ne tiendra pas deux questions d'entretien. Ton carnet prouve « ${D.CVLV[k.max]} ».`]); });
  const ix = k => c.order.indexOf(k); if (ix('loi') !== c.order.length - 1) out.push(['order', 'Les centres d\'intérêt vont en dernier.']); if (ix('exp') > 1) out.push(['order', 'L\'expérience doit apparaître dans les deux premières rubriques : c\'est ce que le recruteur cherche.']);
  const len = D.cvLen(L); if (len > D.CVMAX) out.push(['page', `Le CV déborde sur une deuxième page (${len} lignes pour ${D.CVMAX}).`]);
  const hit = D.offerHits(D.cvText(L)); if (hit.length < 4) out.push(['offer', `Seulement ${plur(hit.length, 'mot')} de l'offre dans ton CV. Reprends son vocabulaire, quand c'est vrai.`]);
  return out;
};
D.LPARTS = [['vous', 'Vous', 'Pourquoi cette équipe, et pas une autre ?'], ['moi', 'Moi', 'Deux faits qui prouvent que je peux aider.'], ['nous', 'Nous', 'Ce que je ferai chez vous, et quand on peut se parler.']];
D.LBANK = {
  vous: [
    'Votre équipe infrastructure intervient chez des clients très différents. C\'est ce que je veux découvrir : chez Aurora, je ne connais qu\'un seul parc, et j\'aimerais voir comment vous vous adaptez.',
    'L\'informatique me passionne depuis toujours et je souhaite rejoindre votre prestigieuse entreprise leader sur son marché.',
    'Je recherche un stage pour valider mon année.',
  ],
  moi: [
    'Depuis septembre 2026, je suis en alternance au centre de services d\'Aurora. En décembre, j\'ai clos 63 tickets sans aide, chacun avec un compte rendu relu par ma tutrice. J\'ai aussi installé huit postes Windows et trouvé un conflit d\'adresses qui coupait le réseau d\'un collègue.',
    'Je suis une personne dynamique et motivée, perfectionniste, avec un excellent relationnel.',
    'J\'ai une maîtrise parfaite de Windows, de Linux et des réseaux.',
  ],
  nous: [
    'Pendant ces deux semaines, je peux préparer des postes, tenir l\'inventaire à jour et rédiger les comptes rendus de vos techniciens. J\'aimerais surtout progresser en Linux à leurs côtés. Je suis disponible pour un échange les mardis et jeudis après 16 h.',
    'Dans l\'attente de votre réponse, que j\'espère positive.',
    'Je saurai m\'adapter à toutes les tâches que vous me donnerez.',
  ],
};
D.letterIssues = L => {
  const l = L.letter, out = []; const all = [l.vous, l.moi, l.nous].join('\n'); const n = norm(all);
  if (!/faure/.test(norm(l.to))) out.push('Adresse la lettre à une personne : son nom est dans l\'offre.');
  if (!/immersion/.test(norm(l.obj))) out.push('L\'objet doit dire pour quoi tu écris.');
  if (String(l.vous).trim().length < 100) out.push('Vous : dis en deux phrases ce qui t\'intéresse chez eux.'); else if (!/ondalis|client|equipe|infrastructure/.test(norm(l.vous))) out.push('Vous : ce paragraphe pourrait partir à n\'importe quelle entreprise.');
  if (String(l.moi).trim().length < 120) out.push('Moi : raconte deux faits.'); else if (!/\d/.test(l.moi)) out.push('Moi : aucun chiffre. Un fait se compte.');
  if (String(l.nous).trim().length < 100) out.push('Nous : que feras-tu pendant ces deux semaines ?'); else if (!/disponible|echange|rencontr|appel|entretien/.test(norm(l.nous))) out.push('Nous : propose un échange, avec un moment précis.');
  D.cliches(all).forEach(c => out.push(`« ${c} » : tout le monde l'écrit. Remplace par un fait.`));
  if (/maitrise parfaite|expert|parfaitement/.test(n)) out.push('Tu t\'inventes un niveau. La première question d\'entretien portera dessus.');
  if (all.length > 1800) out.push('Plus d\'une page : coupe.');
  if (!l.end) out.push('Choisis une formule de fin.'); else if (l.end !== 'std') out.push('La formule de fin ne convient pas à un premier contact professionnel.');
  return out;
};
D.ENDS = [['std', 'Je vous prie d\'agréer, Madame Faure, mes salutations distinguées.'], ['fam', 'Bisous et à bientôt !'], ['sup', 'En vous suppliant de bien vouloir considérer ma modeste candidature.']];
D.FILESCV = ['CV_Camille_Arnaud.pdf', 'cv final V3 (2) corrigé.docx', 'Document1.pdf'];
D.FILESLM = ['Lettre_Camille_Arnaud_Ondalis.pdf', 'lettre motiv.odt', 'scan0001.jpg'];
D.applyIssues = L => {
  const a = L.apply, out = [];
  if (norm(a.to).trim() !== D.OFFER.mail) out.push('Le destinataire n\'est pas celui de l\'offre.');
  if (!/immersion juin 2027/.test(norm(a.obj)) || !/arnaud/.test(norm(a.obj))) out.push('L\'objet demandé par l\'offre : « Immersion juin 2027 », suivi de ton nom.');
  if (a.cv !== D.FILESCV[0]) out.push('Pièce jointe : un PDF, avec un nom qui dit ce que c\'est et à qui.'); if (a.lm !== D.FILESLM[0]) out.push('Lettre jointe : même règle, un PDF bien nommé.');
  if (String(a.msg || '').trim().length < 60) out.push('Écris deux phrases dans le message : on ne laisse pas un courriel vide.');
  if (D.cvIssues(L).length) out.push('Ton CV a encore des remarques.'); if (D.letterIssues(L).length) out.push('Ta lettre a encore des remarques.');
  return out;
};

// ===================================================================== profil professionnel et traces en ligne
D.PHOTOS = [['none', 'Aucune photo'], ['pro', 'Portrait simple, fond clair'], ['party', 'Photo de soirée, coupée sur l\'épaule d\'un ami'], ['cat', 'Mon chat']];
D.VIS = [['public', 'Tout le monde'], ['reseau', 'Mon réseau'], ['moi', 'Moi seulement']];
D.VISF = [['page', 'Titre et résumé du profil', 'public'], ['mail', 'Adresse électronique', 'reseau'], ['tel', 'Téléphone', 'moi'], ['birth', 'Date de naissance', 'moi'], ['home', 'Adresse postale', 'moi']];
const PROF0 = () => ({
  head: 'En formation', about: '', photo: 'party', vis: { page: 'moi', mail: 'public', tel: 'public', birth: 'public', home: 'public' }, since: '2025-09', link: '', skills: [],
  posts: [
    { id: 'o1', d: '2026-10-02', t: 'Ma nouvelle vie dans la salle des machines ! (photo de l\'armoire réseau ; sur la porte, une étiquette porte le mot de passe du switch)', bad: 'La photo montre un mot de passe et l\'intérieur d\'un local protégé.' },
    { id: 'o2', d: '2026-12-22', t: 'Premier bilan : 63 tickets clos en décembre. Le plus utile que j\'aie appris ? Rappeler les gens à l\'heure promise.', bad: '' },
    { id: 'o3', d: '2026-11-27', t: 'Madame P. de la billetterie m\'a ENCORE téléphoné pour son imprimante. Certains devraient rendre leur ordinateur.', bad: 'On reconnaît la collègue. Se moquer d\'elle en public peut coûter une sanction, et la confiance de tous.' },
  ],
  inv: [
    { id: 'i1', n: 'Mélanie Faure', r: 'Directrice de compte, Ondalis', m: 'Bonjour Camille, nous nous sommes croisés à la réunion de janvier.', ok: 'oui' },
    { id: 'i2', n: 'Nour Belaïd', r: 'Technicienne systèmes et réseaux, diplômée du BTS SIO', m: 'Merci pour ton commentaire sur mon carnet. Bon courage pour le BTS !', ok: 'oui' },
    { id: 'i3', n: 'Recrutement Express International', r: 'Compte créé il y a 3 jours, aucune relation', m: 'Félicitations, votre profil est RETENU ! Salaire 4 900 €. Envoyez votre pièce d\'identité, votre RIB et 49 € de frais de dossier.', ok: 'non' },
  ], invs: {},
});
D.profIssues = L => {
  const p = L.prof, out = []; const h = norm(p.head);
  if (String(p.head).trim().length < 25) out.push('Le titre est trop court : ce que tu prépares, où, et ce qui t\'intéresse.'); else if (!/(bts|sisr|reseau|systeme|informatique|support)/.test(h)) out.push('Le titre ne dit pas ton domaine : personne ne te trouvera par une recherche.');
  if (/expert|ninja|gourou/.test(h)) out.push('Expert, en première année ? Reste sur ce que tu peux prouver.');
  if (String(p.about).trim().length < 150) out.push(`Résumé : ${String(p.about).trim().length} caractères, vise au moins 150.`); else if (!D.hasFact(p.about) || !/\d/.test(p.about)) out.push('Résumé : ajoute un fait chiffré.');
  D.cliches(p.about).forEach(c => out.push(`Résumé : « ${c} » ne prouve rien.`)); D.confid(p.about + ' ' + p.head).forEach(c => out.push(`Le profil contient ${c}.`));
  if (p.photo === 'party' || p.photo === 'cat') out.push('Choisis une photo simple, ou aucune : les deux conviennent.');
  if (p.since !== '2026-09') out.push('La date de début chez Aurora ne correspond pas au CV (septembre 2026).');
  if (p.skills.length < 3) out.push('Ajoute au moins trois compétences.');
  p.skills.forEach(s => { if (D.skill(s).max < 1) out.push(`« ${D.skill(s).t} » : tu ne l'as jamais fait. Retire-le pour l'instant.`); });
  return out;
};
D.visIssues = L => D.VISF.filter(([k, , w]) => (k === 'page' ? L.prof.vis.page !== 'public' : L.prof.vis[k] === 'public')).map(([k, t]) => (k === 'page' ? 'Ton profil est invisible : personne ne peut le trouver.' : `${t} : visible par tout le monde.`));
D.TACT = [['keep', 'Laisser, c\'est un atout'], ['priv', 'Rendre privé moi-même'], ['del', 'Demander l\'effacement'], ['homo', 'Ce n\'est pas moi : ne rien faire']];
D.TRACES = [
  { id: 't1', h: 'le-petit-littoral.example', t: 'Handball : Camille Arnaud arbitre le tournoi des jeunes', x: 'Article de presse locale, mai 2026. Photo souriante, sifflet à la main.', ok: ['keep'], w: 'Une activité tenue dans la durée et une responsabilité : cela parle pour toi.' },
  { id: 't2', h: 'photogram.example', t: 'Album « Soirée d\'été 2024 »', x: 'Ton propre compte, album ouvert à tous. Tu peux changer le réglage.', ok: ['priv', 'del'], w: 'C\'est ton compte : le réglage de confidentialité suffit.' },
  { id: 't3', h: 'annuaire-express.example', t: 'ARNAUD Camille : adresse et téléphone', x: 'Un annuaire que tu n\'as jamais autorisé publie ton adresse personnelle.', ok: ['del'], w: 'Le RGPD te donne un droit d\'effacement. Écris au site ; sans réponse sous un mois, la CNIL peut être saisie.' },
  { id: 't4', h: 'fromages-des-aravis.example', t: 'Camille Arnaud, fromagère à Annecy', x: 'Une autre personne, même nom. Très beau reblochon.', ok: ['homo'], w: 'Un homonyme. D\'où l\'intérêt d\'un titre de profil précis, qui te distingue.' },
  { id: 't5', h: 'photogram.example', t: 'Photo publiée par Théo, où tu dors en cours', x: 'Le compte de Théo, pas le tien. Tu es reconnaissable et tu n\'as rien accepté.', ok: ['del'], w: 'Tu as un droit sur ton image. On commence par demander à Théo, poliment.' },
  { id: 't6', h: 'forum-des-embruns.example', t: 'Messages signés « camille.le.gamer06 », 2021', x: 'Ton ancien compte. L\'adresse électronique est la même que sur ton premier CV.', ok: ['del', 'priv'], w: 'Une adresse suffit à relier un pseudo à une personne : voilà comment on retrouve tes messages de 2021.' },
];

// ===================================================================== portfolio, tableau de synthèse, projet professionnel
D.B1 = [['B1.1', 'Gérer le patrimoine informatique'], ['B1.2', 'Répondre aux incidents et aux demandes d\'assistance et d\'évolution'], ['B1.3', 'Développer la présence en ligne de l\'organisation'], ['B1.4', 'Travailler en mode projet'], ['B1.5', 'Mettre à disposition des utilisateurs un service informatique'], ['B1.6', 'Organiser son développement professionnel']];
D.DOSS = [
  { id: 'ra', t: 'Huit postes pour la billetterie', per: 'Octobre à novembre 2026', raw: 'Huit ordinateurs reçus. Comptes créés, logiciels installés, postes ajoutés à l\'inventaire avec Léa. Un après-midi passé avec les vendeuses pour leur montrer. Deux semaines plus tard, aucun ticket.', must: ['B1.5', 'B1.1'], may: [], proofs: ['p2', 'p6', 'p7'] },
  { id: 'rb', t: 'Un mois de tickets au centre de services', per: 'Décembre 2026', raw: '63 tickets clos. J\'ai trié par urgence avec la grille de Léa. Le plus long : un conflit d\'adresses. Comptes rendus relus par Léa. Temps moyen passé de 50 à 35 minutes.', must: ['B1.2'], may: [], proofs: ['p1', 'p4', 'p7'] },
  { id: 'rc', t: 'La veille du service informatique', per: 'Janvier à février 2027', raw: 'Onze flux choisis, trois rendez-vous par semaine, un bulletin envoyé à l\'équipe. La faille du boîtier d\'accès à distance signalée le matin même, corrigée le soir par Karim.', must: ['B1.6'], may: [], proofs: ['p5', 'p7'] },
];
D.PROOFS = [
  { id: 'p1', t: 'Capture d\'écran de la liste des tickets, avec le nom des demandeurs', c: 1, fix: 1 }, { id: 'p2', t: 'Procédure « préparer un poste neuf », deux pages', c: 0 }, { id: 'p3', t: 'Photo de l\'armoire réseau, mot de passe lisible', c: 1, fix: 0 },
  { id: 'p4', t: 'Graphique du nombre de tickets par semaine', c: 0 }, { id: 'p5', t: 'Le bulletin de veille, version sans détail interne', c: 0 }, { id: 'p6', t: 'Extrait de l\'inventaire, avec le nom des utilisateurs', c: 1, fix: 1 }, { id: 'p7', t: 'Attestation signée par Léa', c: 0 }, { id: 'p8', t: 'Journal complet du serveur web01', c: 1, fix: 0 },
];
D.proof = id => D.PROOFS.find(p => p.id === id);
D.RF = [['ctx', 'Contexte', 'Où, quand, pour qui ?'], ['need', 'Besoin', 'Quel problème fallait-il régler ?'], ['me', 'Ce que j\'ai fait', 'Avec « je » : tes gestes, tes choix.'], ['chk', 'Vérification et résultat', 'Comment sais-tu que ça marche ? Qu\'est-ce qui a changé ?']];
D.realIssues = (L, id) => {
  const r = L.reals[id], ds = D.DOSS.find(x => x.id === id), out = []; if (!r) return ['Fiche vide.'];
  for (const [k, t] of D.RF) if (String(r[k] || '').trim().length < 40) out.push(`${t} : au moins une vraie phrase (40 caractères).`);
  if (String(r.me || '').trim().length >= 40 && !/(^|[^a-z])(je |j'ai |j')/.test(norm(r.me))) out.push('Ce que j\'ai fait : le jury évalue ta contribution personnelle. Écris « j\'ai ».');
  if (String(r.chk || '').trim().length >= 40 && !D.hasFact(r.chk)) out.push('Résultat : donne un chiffre ou un constat précis.');
  D.confid([r.ctx, r.need, r.me, r.chk].join(' ')).forEach(c => out.push(`La fiche contient ${c}.`));
  if (!r.proofs.length) out.push('Ajoute au moins une preuve.');
  r.proofs.forEach(p => { const f = D.proof(p); if (!ds.proofs.includes(p)) out.push(`« ${f.t} » n'illustre pas cette réalisation.`); if (f.c && !f.fix) out.push(`« ${f.t} » ne doit jamais sortir d'Aurora.`); else if (f.c && !L.anon[p]) out.push(`« ${f.t} » : masque les noms avant de l'utiliser.`); });
  return out;
};
D.synthIssues = L => { const out = []; for (const ds of D.DOSS) { const s = L.synth[ds.id] || []; const mis = ds.must.filter(c => !s.includes(c)), ex = s.filter(c => !ds.must.includes(c) && !ds.may.includes(c)); if (mis.length) out.push(`${ds.t} : il manque une compétence que la réalisation montre pourtant.`); if (ex.length) out.push(`${ds.t} : ${ex.join(', ')} n'est montré par rien. Une croix se défend devant le jury.`); } return out; };
D.uncovered = L => D.B1.map(b => b[0]).filter(c => !D.DOSS.some(ds => (L.synth[ds.id] || []).includes(c)));
D.GAPPLAN = [['web', 'Mettre à jour une page du site et mesurer son audience (deuxième semestre)'], ['proj', 'Suivre un petit projet avec un planning et un compte rendu (deuxième semestre)'], ['faux', 'Cocher quand même, le jury ne vérifiera pas'], ['rien', 'Ne rien prévoir']];
D.GAPOK = { 'B1.3': 'web', 'B1.4': 'proj' };
D.LINKS = [['a1', 'Page d\'accueil', true], ['a2', 'Réalisation : huit postes', true], ['a3', 'Réalisation : un mois de tickets', false], ['a4', 'Réalisation : la veille', true], ['a5', 'Tableau de synthèse', false]];
D.ACCESS = [['compte', 'Sur invitation, avec un compte'], ['public', 'Toute personne qui a le lien'], ['pc', 'Un fichier sur mon ordinateur']];
D.STEPS = {
  court: [['c1', 'Finir la procédure « préparer un poste neuf » et apprendre à redémarrer un service sous Linux'], ['c2', 'Devenir responsable de la sécurité d\'Aurora'], ['c3', 'Voir ce qui se présente']],
  moyen: [['m1', 'Obtenir le BTS SIO SISR en 2028 et tenir un petit réseau en autonomie'], ['m2', 'Obtenir le BTS, puis ne plus rien apprendre'], ['m3', 'Passer un doctorat l\'an prochain']],
  long: [['l1', 'Un bac + 3 en alternance (licence professionnelle, dernière année de BUT ou école), ou un premier poste de technicien systèmes et réseaux'], ['l2', 'Diriger une grande entreprise dans trois ans'], ['l3', 'On verra']],
};
D.projOk = L => L.proj.court === 'c1' && L.proj.moyen === 'm1' && L.proj.long === 'l1';

// ===================================================================== oral blanc (épreuve E5) : questions originales, auto-évaluées
// q : question ; look : ce que le jury cherche ; weak / solid : deux réponses possibles, présentées sans dire laquelle est solide
D.ORAL = [
  { id: 'q1', c: 'B1.6', q: 'Comment vous tenez-vous au courant de l\'actualité de votre métier ?', look: 'Une méthode régulière, des sources nommées, un exemple récent qui a servi.', weak: 'Je lis beaucoup d\'articles sur internet et je suis plusieurs comptes sur les réseaux. Dès qu\'il se passe quelque chose, je suis au courant assez vite.', solid: 'J\'ai choisi onze flux, relus trois fois par semaine pendant quinze minutes. En janvier, une alerte du CERT-FR touchait notre boîtier d\'accès à distance : j\'ai prévenu le responsable le matin même, il a corrigé le soir.' },
  { id: 'q2', c: 'B1.6', q: 'Comment vérifiez-vous qu\'une information est fiable ?', look: 'Des critères appliqués, et une source écartée avec une raison.', weak: 'Je prends les premiers résultats du moteur de recherche et je regarde si plusieurs sites disent la même chose.', solid: 'Je regarde qui parle, de quand date la page et dans quel but. Pour Windows 10, j\'ai écarté une réponse d\'IA sans source, puis recoupé la page du fabricant avec un article signé.' },
  { id: 'q3', c: 'B1.2', q: 'Dans ce mois de tickets, quelle a été votre part exacte ?', look: 'Ta contribution personnelle, distinguée de celle de l\'équipe.', weak: 'On a fermé beaucoup de tickets en décembre, l\'équipe s\'est bien organisée et les délais ont baissé.', solid: 'J\'ai clos 63 tickets sans aide. Léa a relu mes comptes rendus. Pour le conflit d\'adresses, j\'ai trouvé la cause, puis Hugo a changé le réglage du serveur.' },
  { id: 'q4', c: 'B1.5', q: 'Comment savez-vous que vos huit postes donnaient satisfaction ?', look: 'Une vérification après coup, pas une impression.', weak: 'Les vendeuses avaient l\'air contentes et tout fonctionnait à mon départ.', solid: 'J\'ai vérifié chaque poste avec une liste, puis j\'ai regardé les tickets deux semaines plus tard : aucun ne concernait ces postes.' },
  { id: 'q5', c: 'B1.6', q: 'Quelle compétence vous manque aujourd\'hui, et que faites-vous pour l\'acquérir ?', look: 'De la lucidité, un objectif daté, un moyen concret.', weak: 'Je n\'ai pas vraiment de lacune, je m\'adapte vite. S\'il faut apprendre quelque chose, je le ferai.', solid: 'Je n\'ai jamais installé un service du réseau. Je m\'entraîne sur deux machines virtuelles, avec un objectif : installer un serveur d\'adresses avant fin mars, puis le refaire sans notes.' },
  { id: 'q6', c: 'B1.6', q: 'Où vous voyez-vous trois ans après le diplôme ?', look: 'Un cap crédible et la prochaine marche, pas un rêve.', weak: 'J\'aimerais être responsable de la sécurité dans une grande entreprise, parce que le domaine recrute beaucoup.', solid: 'Technicien systèmes et réseaux, avec un an de bac + 3 en alternance si mon dossier passe. Plus tard, administrer un réseau complet : c\'est pour cela que je travaille Linux en premier.' },
];
D.GRID = [['0', 'Non évaluable'], ['1', 'Non maîtrisé'], ['2', 'Maîtrise partielle'], ['3', 'Bonne'], ['4', 'Excellente']];

// ===================================================================== état initial
D.DATES = ['2027-01-11', '2027-01-14', '2027-01-19', '2027-01-21', '2027-01-28', '2027-02-04', '2027-02-11', '2027-02-26'];
D.fresh = () => ({
  v: 1, n: 1, today: D.DATES[0], ui: { route: 'home' }, seen: {}, ev: [], log: [],
  target: null, pos: {}, needs: [], tools: [], backup: 'aucune', rule: { data: false, check: false }, plan: {}, journal: [],
  hist: [], evals: {}, kept: [], answer: null, ansSrc: [],
  subs: { dimanche: 'Quand j\'ai le temps', deals: 'À lire tout de suite', rumeur: 'À lire tout de suite' }, rules: {}, read: {}, star: {}, alerts: [], rdv: {}, warned: {},
  fiches: [], seq: 1, bull: { t: '', intro: '', items: [], to: '', sent: null },
  cv: CV0(), letter: { to: 'Madame, Monsieur', obj: '', vous: '', moi: '', nous: '', end: '' }, apply: { to: '', obj: '', cv: '', lm: '', msg: '', sent: null, relance: '' },
  prof: PROF0(), trace: {}, reals: {}, anon: {}, synth: {}, gapplan: {}, site: { access: 'compte', links: Object.fromEntries(D.LINKS.map(l => [l[0], l[2]])), tested: false, on: null }, proj: { court: '', moyen: '', long: '' },
  keep: {}, oral: {},
});
D.setDay = (L, n) => { L.n = n; L.today = D.DATES[n - 1]; };
D.createLab = (spec = {}) => {
  const L = D.fresh(); const n = spec.n || 1; const lib = D.STEPS_LAB || [];
  for (let k = 1; k < n; k++) { D.setDay(L, k); if (lib[k - 1]) lib[k - 1](L); }
  D.setDay(L, n); if (spec.setup) spec.setup(L); L.ev = []; L.seen = {}; L.log = []; L.ui = { route: spec.start || 'home' }; return L;
};
D.snapshot = L => JSON.stringify(Object.assign({}, L, { ui: { route: L.ui && L.ui.route } }));
D.restore = (spec, json) => { const L = typeof json === 'string' ? JSON.parse(json) : clone(json); L.ui = L.ui || { route: 'home' }; return L; };

// échéances réunies sur une frise : objectifs, offre, relance, immersion
D.dates = L => {
  const out = L.needs.filter(n => DT.ok(n.by)).map(n => [n.by, `Objectif : ${D.skill(n.sid).t.charAt(0).toLowerCase() + D.skill(n.sid).t.slice(1)}`, 'besoins']);
  if (L.n >= 6) { out.push([D.OFFER.limit, 'Limite de candidature chez Ondalis', 'offre']); if (DT.ok(L.apply.relance)) out.push([L.apply.relance, 'Relancer Mélanie Faure', 'cand']); if (L.apply.sent) out.push([D.OFFER.from, 'Début de l\'immersion, si la réponse est oui', 'offre']); }
  return out.filter(x => x[0] >= L.today).sort((a, b) => (a[0] < b[0] ? -1 : 1));
};

// ===================================================================== actions
const log = (L, t) => { L.log.unshift({ d: L.today, t }); if (L.log.length > 80) L.log.pop(); };
const ev = (L, k, o = {}) => { L.ev.push(Object.assign({ k }, o)); if (L.ev.length > 300) L.ev.shift(); };
D.visit = (L, r) => { L.seen[r] = (L.seen[r] || 0) + 1; const [p, id] = String(r).split('/'); if (p === 'reader' && D.art(id)) { L.read[id] = true; ev(L, 'art', { id }); } if (p === 'search' && D.page(id)) ev(L, 'page', { id }); };
const pick = (o, ks, p) => { for (const k of ks) if (p[k] !== undefined) o[k] = p[k]; };
const A = {
  'job.target': (L, { id }) => { if (!D.job(id)) err('Métier inconnu.'); L.target = id; log(L, `Métier visé : ${D.job(id).t}`); },
  'pos.set': (L, { sid, lv }) => { if (!D.skill(sid)) err('Compétence inconnue.'); if (lv === '' || lv == null) { delete L.pos[sid]; return; } L.pos[sid] = { lv: +lv }; },
  'need.add': (L, { sid }) => { if (!D.skill(sid)) err('Compétence inconnue.'); if (!L.target) err('Choisis d\'abord un métier visé : un besoin se mesure par rapport à un but.'); if (L.needs.some(n => n.sid === sid)) err('Ce besoin est déjà dans ta liste.'); if (L.needs.length >= 4) err('Quatre besoins au plus : retires-en un avant d\'en ajouter.'); L.needs.push({ sid, goal: '', by: '', how: '', situ: '' }); log(L, `Besoin ajouté : ${D.skill(sid).t}`); },
  'need.set': (L, { sid, patch }) => { const n = L.needs.find(x => x.sid === sid); if (!n) err('Ce besoin n\'est pas dans ta liste.'); pick(n, ['goal', 'by', 'how', 'situ'], patch); },
  'need.del': (L, { sid }) => { L.needs = L.needs.filter(n => n.sid !== sid); },
  'tool.toggle': (L, { id }) => { const t = D.tool(id); if (!t) err('Outil inconnu.'); if (L.tools.includes(id)) L.tools = L.tools.filter(x => x !== id); else L.tools.push(id); },
  'env.set': (L, { patch }) => { if (patch.backup !== undefined) L.backup = patch.backup; if (patch.data !== undefined) L.rule.data = !!patch.data; if (patch.check !== undefined) L.rule.check = !!patch.check; },
  'plan.set': (L, { day, act, min }) => { const p = L.plan[day] || { act: '', min: 0 }; if (act !== undefined) p.act = act; if (min !== undefined) p.min = Math.max(0, Math.min(240, +min || 0)); if (p.act && !p.min) p.min = 30; if (!p.act && min === undefined) delete L.plan[day]; else L.plan[day] = p; },
  'journal.add': (L, { did, hard, next }) => { if (String(did || '').trim().length < 20) err('Raconte ce que tu as fait en une phrase au moins (20 caractères).'); if (String(hard || '').trim().length < 20) err('Note ce qui a résisté : c\'est la ligne la plus utile dans un mois.'); if (String(next || '').trim().length < 10) err('Écris la prochaine étape.'); const c = D.confid([did, hard, next].join(' ')); if (c.length) err(`Le journal contient ${c[0]}. Retire-le avant d'enregistrer.`); L.journal.unshift({ d: L.today, did, hard, next }); log(L, 'Page ajoutée au journal d\'apprentissage'); },
  'search.run': (L, { q }) => { if (!String(q || '').trim()) err('Tape au moins un mot.'); const r = D.search(q); L.hist.unshift({ q: String(q).trim(), n: r.hits.length, ops: r.Q.ops }); if (L.hist.length > 20) L.hist.pop(); ev(L, 'search', { q, n: r.hits.length, ops: r.Q.ops }); return r; },
  'page.open': (L, { id }) => { if (!D.page(id)) err('Page introuvable.'); ev(L, 'page', { id }); },
  'eval.set': (L, { id, patch }) => { const e = L.evals[id] || (L.evals[id] = { who: '', dt: '', goal: '', ver: '' }); pick(e, ['who', 'dt', 'goal', 'ver'], patch); },
  'keep.toggle': (L, { id }) => { L.kept = L.kept.includes(id) ? L.kept.filter(x => x !== id) : L.kept.concat(id); },
  'answer.set': (L, { id }) => { L.answer = id; }, 'answer.send': (L) => {
    const a = D.ANSWERS.find(x => x.id === L.answer); if (!a) err('Choisis une réponse.'); const s = L.kept.map(D.page).filter(p => p.ver === 'keep');
    if (L.kept.length < 2) err('Garde au moins deux sources : une seule source peut se tromper.'); if (new Set(L.kept.map(k => D.page(k).h)).size < 2) err('Tes sources viennent du même site : ce n\'est pas un recoupement.');
    if (s.length < L.kept.length) err('Une des sources gardées n\'est pas assez solide. Relis ton évaluation.'); if (!a.ok) err(a.why); L.ansSrc = L.kept.slice(); L.answered = true; log(L, 'Réponse envoyée à Léa, sources jointes');
  },
  'feed.add': (L, { id, url, folder }) => {
    let f = id && D.feed(id); if (!f && url) { const u = norm(url).trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, ''); f = D.FEEDS.find(x => u === x.site || norm(x.url).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '') === u); if (!f && D.NOFEED.includes(u.split('/')[0])) err('Aucun flux RSS ou Atom trouvé à cette adresse. Tous les sites n\'en proposent pas.'); }
    if (!f) err('Adresse introuvable. Vérifie l\'adresse, ou choisis dans l\'annuaire.'); if (L.subs[f.id]) err(`Tu suis déjà « ${f.t} ».`); L.subs[f.id] = folder || D.FOLDERS[1]; log(L, `Abonnement : ${f.t}`); return f;
  },
  'feed.del': (L, { id }) => { if (!L.subs[id]) err('Tu ne suis pas ce flux.'); delete L.subs[id]; delete L.rules[id]; log(L, `Désabonnement : ${D.feed(id).t}`); },
  'feed.folder': (L, { id, folder }) => { if (!L.subs[id]) err('Tu ne suis pas ce flux.'); L.subs[id] = folder; },
  'feed.rule': (L, { id, kw }) => { if (!L.subs[id]) err('Tu ne suis pas ce flux.'); const k = String(kw || '').trim(); if (!k) { delete L.rules[id]; return; } if (k.length < 3) err('Un mot de trois lettres au moins.'); L.rules[id] = k; },
  'art.read': (L, { id }) => { L.read[id] = true; ev(L, 'art', { id }); }, 'art.all': (L) => { D.inbox(L).filter(a => !a.crit).forEach(a => { L.read[a.id] = true; }); }, 'art.star': (L, { id }) => { if (L.star[id]) delete L.star[id]; else L.star[id] = true; },
  'art.warn': (L, { id, how }) => { const a = D.art(id); if (!a) err('Article introuvable.'); if (!a.crit) err('Cette information n\'est pas urgente pour Aurora : mets-la dans le bulletin, ne dérange pas Karim.'); if (!['off', 'edit'].includes(D.feed(a.f).k)) err('Pour alerter, appuie-toi sur la source primaire.'); if (how !== 'now') err('Une faille déjà exploitée n\'attend pas : préviens tout de suite, par téléphone ou en personne.'); L.warned[a.crit] = { id, d: L.today }; log(L, `Karim prévenu tout de suite : ${a.prod}`); },
  'alert.add': (L, { q, freq, to }) => { const i = D.alertIssues({ q, freq, to }); if (!String(q || '').trim()) err(i[0]); L.alerts.push({ id: 'al' + (L.seq++), q: String(q).trim(), freq, to }); log(L, `Alerte créée : ${q}`); },
  'alert.del': (L, { id }) => { L.alerts = L.alerts.filter(a => a.id !== id); },
  'rdv.set': (L, { day, on }) => { if (on) L.rdv[day] = true; else delete L.rdv[day]; },
  'fiche.new': (L, { src } = {}) => { const id = 'f' + (L.seq++); const a = src && D.art(src); L.fiches.unshift({ id, d: L.today, kind: '', t: a ? a.t.replace(/ \(exercice\)/, '') : '', src: a ? [src] : [], res: '', cit: '', imp: '', act: '' }); return id; },
  'fiche.set': (L, { id, patch }) => { const f = L.fiches.find(x => x.id === id); if (!f) err('Fiche introuvable.'); pick(f, ['t', 'kind', 'res', 'cit', 'imp', 'act'], patch); },
  'fiche.src': (L, { id, aid }) => { const f = L.fiches.find(x => x.id === id); if (!f || !D.art(aid)) err('Fiche ou article introuvable.'); f.src = f.src.includes(aid) ? f.src.filter(x => x !== aid) : f.src.concat(aid); },
  'fiche.del': (L, { id }) => { L.fiches = L.fiches.filter(f => f.id !== id); L.bull.items = L.bull.items.filter(x => x !== id); },
  'bull.set': (L, { patch }) => pick(L.bull, ['t', 'intro', 'to'], patch), 'bull.item': (L, { id }) => { L.bull.items = L.bull.items.includes(id) ? L.bull.items.filter(x => x !== id) : L.bull.items.concat(id); },
  'bull.send': (L) => { const i = D.bulletinIssues(L); if (i.length) err(i[0]); L.bull.sent = L.today; log(L, 'Bulletin de veille envoyé'); },
  'cv.set': (L, { patch }) => pick(L.cv, ['title', 'mail', 'tel', 'city', 'link'], patch), 'cv.on': (L, { k, on }) => { L.cv.on[k] = !!on; },
  'cv.line': (L, { id, patch }) => { const l = L.cv.lines.find(x => x.id === id); if (!l) err('Ligne introuvable.'); pick(l, ['x', 'on', 'when', 'where'], patch); },
  'cv.move': (L, { k, dir }) => { const o = L.cv.order, i = o.indexOf(k), j = i + dir; if (i < 0 || j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; },
  'cv.skill': (L, { id, lv }) => { const s = L.cv.skills.find(x => x.id === id); if (!lv) L.cv.skills = L.cv.skills.filter(x => x.id !== id); else if (s) s.lv = +lv; else { if (L.cv.skills.length >= 8) err('Huit compétences au plus : choisis celles que l\'offre demande.'); L.cv.skills.push({ id, lv: +lv }); } },
  'letter.set': (L, { patch }) => pick(L.letter, ['to', 'obj', 'vous', 'moi', 'nous', 'end'], patch), 'apply.set': (L, { patch }) => pick(L.apply, ['to', 'obj', 'cv', 'lm', 'msg', 'relance', 'relmsg'], patch),
  'apply.send': (L) => { const i = D.applyIssues(L); if (i.length) err(i[0]); L.apply.sent = L.today; log(L, 'Candidature envoyée à Ondalis'); },
  'prof.set': (L, { patch }) => pick(L.prof, ['head', 'about', 'photo', 'since', 'link'], patch), 'prof.vis': (L, { k, v }) => { L.prof.vis[k] = v; }, 'prof.skill': (L, { id }) => { const p = L.prof; p.skills = p.skills.includes(id) ? p.skills.filter(x => x !== id) : p.skills.concat(id); },
  'prof.del': (L, { id }) => { L.prof.posts = L.prof.posts.filter(p => p.id !== id); }, 'prof.inv': (L, { id, v }) => { L.prof.invs[id] = v; }, 'trace.set': (L, { id, v }) => { L.trace[id] = v; },
  'real.set': (L, { id, patch }) => { const r = L.reals[id] || (L.reals[id] = { ctx: '', need: '', me: '', chk: '', proofs: [] }); pick(r, ['ctx', 'need', 'me', 'chk'], patch); },
  'real.proof': (L, { id, p }) => { const r = L.reals[id] || (L.reals[id] = { ctx: '', need: '', me: '', chk: '', proofs: [] }); r.proofs = r.proofs.includes(p) ? r.proofs.filter(x => x !== p) : r.proofs.concat(p); },
  'proof.anon': (L, { p }) => { const f = D.proof(p); if (!f.c) err('Rien à masquer dans ce document.'); if (!f.fix) err('Masquer ne suffit pas : ce document décrit l\'intérieur du système. Ne l\'utilise pas.'); L.anon[p] = !L.anon[p]; },
  'synth.set': (L, { id, c }) => { const s = L.synth[id] || []; L.synth[id] = s.includes(c) ? s.filter(x => x !== c) : s.concat(c); }, 'gap.set': (L, { c, v }) => { L.gapplan[c] = v; },
  'site.set': (L, { access }) => { L.site.access = access; L.site.tested = false; L.site.on = null; }, 'site.test': (L) => { if (L.site.access === 'pc') err('Le lien commence par C:\\ : il ne s\'ouvre que sur ton ordinateur.'); L.site.tested = true; ev(L, 'test'); },
  'site.fix': (L, { id }) => { L.site.links[id] = true; }, 'site.pub': (L) => { if (L.site.access !== 'public') err('Le jury n\'a pas de compte sur ton site : il doit pouvoir ouvrir le lien directement.'); if (!L.site.tested) err('Teste d\'abord les liens, comme si tu étais le jury.'); if (Object.values(L.site.links).some(v => !v)) err('Un lien ne mène nulle part. Répare-le.'); L.site.on = L.today; log(L, 'Portfolio publié'); },
  'oral.set': (L, { id, patch }) => { if (!D.ORAL.some(q => q.id === id)) err('Question inconnue.'); const o = L.oral[id] || (L.oral[id] = { mine: '', best: '', lv: '' }); pick(o, ['mine', 'best', 'lv'], patch); },
  'proj.set': (L, { k, v }) => { if (!(k in L.proj)) err('Étape inconnue.'); L.proj[k] = v; },
  'note.save': (L, { n, did, why, chk }) => { if (String(did || '').trim().length < 20 || !D.hasJe(did)) err('Ce que j\'ai fait : une phrase avec « je », au moins 20 caractères.'); if (String(why || '').trim().length < 15) err('Pourquoi : une demi-phrase suffit, mais il la faut.'); if (String(chk || '').trim().length < 15) err('Comment je l\'ai vérifié : c\'est la question préférée des jurys.'); const c = D.confid([did, why, chk].join(' ')); if (c.length) err(`Cette note contient ${c[0]}. Retire-le.`); L.keep[n] = { d: L.today, did, why, chk }; log(L, `Trace gardée pour le portfolio (étape ${n})`); },
};
D.OPS = Object.keys(A);
D.act = (L, op, a = {}) => { const f = A[op]; if (!f) err(`Action inconnue : ${op}`); return f(L, a); };
D.api = { act: D.act, D };

// ===================================================================== ce qui attend l'apprenant (tableau de bord)
D.todo = L => {
  const t = []; const add = (k, x, go) => t.push({ k, x, go });
  if (!L.target) add('info', 'Choisir un métier à viser', 'metiers'); if (Object.keys(L.pos).length < D.SKILLS.length) add('info', `Faire le point sur tes compétences (${Object.keys(L.pos).length} sur ${D.SKILLS.length})`, 'pos');
  if (L.n >= 2 && D.planIssues(L).length) add('info', 'Organiser ta semaine d\'apprentissage', 'env/plan');
  if (L.n >= 3 && !L.answered) add('warn', 'Léa attend une réponse : le poste d\'accueil sous Windows 10', 'search');
  if (L.n >= 4) { if (Object.keys(L.subs).some(id => ['pub'].includes(D.feed(id).k))) add('warn', 'Trop de publicité dans tes flux', 'feeds'); if (L.subs.certa) D.inbox(L).filter(a => a.crit && !L.warned[a.crit]).slice(0, 1).forEach(a => add('ko', `Alerte non transmise : ${a.prod}`, 'reader/' + a.id)); }
  if (L.n >= 6 && !L.apply.sent) add('warn', `Candidature Ondalis à envoyer avant le ${DT.fr(D.OFFER.limit)}`, 'offre');
  if (L.n >= 7) { const v = D.visIssues(L); if (v.length) add('warn', `Profil : ${plur(v.length, 'réglage')} à revoir`, 'profil/reglages'); }
  if (L.n >= 8 && !L.site.on) add('info', 'Publier le portfolio', 'publier');
  return t;
};
})(typeof window !== 'undefined' ? window : globalThis);

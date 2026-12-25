/* Uptime · La sécurité dans le cycle de développement (CISSP 8.1, 8.3, 8.4) — modèle métier sans DOM de l'outil fictif « Écluse ».
   Une version descend un canal de sept phases. Chaque contrôle posé sur une phase voit certaines familles de défauts, à partir du moment
   où ils existent. Une porte retient, note ou laisse passer. Le modèle recalcule à chaque lecture : où un défaut est né, où il est arrêté,
   ce qu'il coûte, quelle livraison sort des règles, quel risque reste, quelle clause tient. Rien n'est stocké comme « juste ».
   Toute modification passe par ECL.act(L, op, args). L est du JSON pur. Durées, prix et pertes : valeurs d'exercice. */
(function (G) {
'use strict';
const ECL = G.ECL = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').replace(/[  ]/g, ' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const grp = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const num = (x, dec = 1) => { const v = +x || 0; const [i, d] = Math.abs(v).toFixed(dec).split('.'); return (v < 0 ? '−' : '') + grp(i) + (d && +d ? ',' + d.replace(/0+$/, '') : ''); };
const eur = x => num(Math.round(x), 0) + ' €';
const days = x => `${num(x)} jour${Math.abs(x) >= 2 ? 's' : ''}`;
const frText = x => x.split(/(<[^>]*>)/).map((p, i) => (i % 2 ? p : p.replace(/(\d) (?=\d{3}(?!\d))/g, '$1 ').replace(/(\d) (?=[€%])/g, '$1 ').replace(/« /g, '« ').replace(/ (?=[»:])/g, ' ').replace(/ (?=[;?!])/g, ' '))).join('');
const frAll = o => { Object.keys(o).forEach(k => { if (typeof o[k] === 'string') o[k] = frText(o[k]); else if (o[k] && typeof o[k] === 'object') frAll(o[k]); }); return o; };
class EclError extends Error { constructor(m) { super(m); this.ecl = true; } }
const err = m => { throw new EclError(m); };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  n: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; },
  fr: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'; },
  long: s => { if (isNaN(DT.n(s))) return '—'; const [y, m, d] = s.split('-').map(Number); return `${DOW[new Date(DT.n(s) * 864e5).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; },
};
const hm = (base, add) => { const t = base + add; return `${p2(Math.floor(t / 60) % 24)} h ${p2(t % 60)}`; };
ECL.util = { clone, esc, norm, num, eur, days, DT, err, frAll, hm };

// ===================================================================== personnes
ECL.PEOPLE = {
  me: ['Toi', "Administrateur d'Aurora"], kh: ['Karim Haddad', "Directeur des systèmes d'information"], mc: ['Marion Chevalier', 'Responsable de la sécurité (RSSI)'],
  op: ['Oriane Pasquet', 'Responsable du produit Strapontin'], ml: ['Maëva Lestrade', 'Développeuse principale'], tg: ['Tanguy', 'Développeur, équipe de la billetterie'],
  ql: ['Quentin Lemaire', 'Administrateur, livre les versions'], sb: ['Sofiane Benali', 'Administrateur, exploitation'], ar: ['Antoine Renaud', 'Responsable de la billetterie'],
  en: ['Elsa Nguyen', 'Chargée des abonnements'], nb: ['Nora Belkacem', 'Déléguée à la protection des données (DPO)'], cd: ['Claire Dubois', 'Directrice administrative et financière'],
  gb: ['Gérard Blanc', 'Président et directeur général'], tv: ['Thomas Vidal', 'Commercial, chargé des partenaires'], bc: ['Bertille Coste', 'Directrice de projet, Studio Galet'],
};
ECL.who = id => (ECL.PEOPLE[id] || ['—'])[0];
ECL.role = id => (ECL.PEOPLE[id] || ['', '—'])[1];

// ===================================================================== le canal : sept phases, des contrôles, deux portes
ECL.PH = [
  ['bes', 'Besoin', 'requirements', "On écrit ce que le logiciel doit faire, et ce qu'il ne doit jamais permettre."],
  ['con', 'Conception', 'design', 'On choisit les composants, les flux et les frontières de confiance.'],
  ['cod', 'Code', 'development', 'On écrit, on relit, on fusionne.'],
  ['int', 'Assemblage', 'integration, build', "On réunit le code et les composants venus d'ailleurs."],
  ['ver', 'Vérification', 'verification, validation', 'On essaie le résultat, en usage normal et en usage hostile.'],
  ['liv', 'Livraison', 'transition, deployment', 'On installe, on règle, on ouvre au public.'],
  ['exp', 'Exploitation', 'operation and maintenance', 'On surveille, on corrige, on change, jusqu\'au retrait.'],
];
const PI = Object.fromEntries(ECL.PH.map((p, i) => [p[0], i]));
ECL.PI = PI;
/* p = phase où il agit ; d = jours de travail par version ; w = jours d'attente ; see = familles de défauts qu'il sait voir. */
ECL.CTL = {
  exi: { t: 'Exigences de sécurité écrites', p: 'bes', d: 1, see: ['droit'], w0: "Chaque demande dit qui a le droit, et ce qui doit être refusé. Un essai doit pouvoir le vérifier." },
  abu: { t: "Atelier « et si quelqu'un trichait ? »", p: 'bes', d: 1.5, see: ['droit'], w0: 'Le métier raconte comment un abonné malin abuserait de la fonction. On en tire des refus à écrire.' },
  men: { t: 'Modélisation des menaces', p: 'con', d: 2, see: ['droit', 'logique'], w0: 'Le schéma est relu, flux par flux, avant la première ligne de code.' },
  rev: { t: 'Relecture du code par un pair', p: 'cod', d: 2, see: ['droit', 'logique', 'fuite'], w0: 'Une autre personne lit le changement. Elle voit ce que le code fait, pas ce qui manque au besoin.' },
  ana: { t: 'Analyse automatique du code', p: 'cod', d: 0.5, see: ['fuite'], w0: "Un outil lit le code sans l'exécuter. Il connaît des formes, pas tes règles métier." },
  scr: { t: 'Recherche de secrets', p: 'cod', d: 0.5, see: ['secret'], w0: 'Mots de passe et clés sont repérés avant la fusion.' },
  sca: { t: 'Contrôle des composants', p: 'int', d: 0.5, see: ['compo'], w0: "La version réellement assemblée est comparée aux failles publiées." },
  fct: { t: 'Essais fonctionnels', p: 'ver', d: 0, see: [], w0: "Ils vérifient que le logiciel fait ce qu'on a écrit. Déjà payés par le projet." },
  rol: { t: 'Essais avec deux comptes', p: 'ver', d: 1, see: ['droit'], w0: "Un abonné essaie d'agir sur la place d'un autre." },
  dyn: { t: "Analyse de l'application en marche", p: 'ver', d: 1, see: ['fuite', 'conf'], w0: "Un outil interroge l'application installée en recette." },
  pen: { t: "Test d'intrusion par un cabinet", p: 'ver', d: 6, w: 12, see: ['droit', 'logique', 'fuite', 'conf'], w0: 'Des spécialistes cherchent pendant plusieurs jours.' },
  dir: { t: 'Comité de validation mensuel', p: 'liv', d: 1, w: 15, see: [], w0: 'Six responsables lisent une présentation et donnent leur accord.' },
  cfg: { t: 'Comparaison avec la configuration de référence', p: 'liv', d: 0.5, see: ['conf'], w0: "Ce qui est installé est comparé à ce qui était prévu : ports, droits, dossiers." },
  ret: { t: 'Retour arrière essayé', p: 'liv', d: 0.5, see: [], w0: "Il n'arrête aucun défaut. Il réduit la durée d'une panne." },
  sui: { t: 'Suivi des correctifs, avec un responsable', p: 'exp', d: 1, see: ['patch', 'compo'], w0: "Quelqu'un lit les avis de sécurité après la livraison, et agit." },
};
ECL.TYPE = { droit: 'Droit non vérifié', logique: 'Règle contournable', fuite: 'Information trop bavarde', secret: 'Secret exposé', compo: 'Composant vulnérable', conf: 'Réglage dangereux', patch: 'Correctif absent', doc: 'Documentation' };
ECL.RULE = { info: 'Signale seulement', crit: 'Retient le critique, note le reste', tout: 'Retient toute alerte' };
ECL.DMAX = { d14: '14 jours', d30: '30 jours', aud: "Jusqu'au prochain audit", inf: 'Sans date de fin' };
const D0 = (t, born, type, crit, w) => ({ t, born, type, crit, w });
ECL.DEF = {
  ido: D0("En changeant le numéro dans l'adresse, on voit la place d'un autre abonné", 'bes', 'droit', 1), prx: D0('Une place se reprend à 0 € en modifiant la demande envoyée', 'con', 'logique', 1), err: D0('Une page d\'erreur montre la requête et deux adresses électroniques', 'cod', 'fuite', 1),
  lib: D0("La bibliothèque d'images installée a une faille connue", 'int', 'compo', 1), adm: D0("La console d'administration répond depuis Internet", 'liv', 'conf', 1), web: D0('Le serveur web attend un correctif depuis neuf jours', 'exp', 'patch', 1),
  ann: D0("Un abonné peut annuler l'échange d'un autre", 'bes', 'droit', 1), dbl: D0('Deux demandes simultanées contournent la règle de prix', 'con', 'logique', 1), key: D0('Une clé du stockage des photos traîne dans le code', 'cod', 'secret', 1),
  pho: D0("La bibliothèque de photos a une faille déjà exploitée", 'int', 'compo', 1), dos: D0('Le dossier des photos est lisible par tous', 'liv', 'conf', 1), bav: D0("Un message d'erreur donne la version du serveur", 'cod', 'fuite', 0), aid: D0("La page d'aide oublie le nouvel écran", 'cod', 'doc', 0),
  ctr: D0("Un groupe peut lire la liste des membres d'un autre groupe", 'bes', 'droit', 1), cag: D0('La cagnotte accepte un montant négatif', 'con', 'logique', 1), jet: D0("Le jeton du paiement est écrit dans un fichier d'exemple", 'cod', 'secret', 1), mod: D0('Le module de paiement assemblé est une ancienne version', 'int', 'compo', 1), tab: D0("Le tableau de bord de la cagnotte est ouvert à Internet", 'liv', 'conf', 1), lan: D0('Un message technique reste en anglais', 'cod', 'doc', 0),
};
const ctlOf = lane => Object.keys(ECL.CTL).filter(c => lane.includes(c));
/* Première phase où un contrôle voit le défaut ET où quelqu'un est obligé d'en tenir compte. */
ECL.catchAt = (id, lane, gate) => {
  const d = ECL.DEF[id], b = PI[d.born]; let seen = false;
  const holds = i => (i <= 1 || i === 6 ? true : i <= 3 ? gate.fus !== 'info' : gate.pro !== 'info') && (d.crit || i <= 1 || i === 6 || (i <= 3 ? gate.fus : gate.pro) === 'tout');
  for (let i = 0; i < 7; i++) { const here = lane.some(c => PI[ECL.CTL[c].p] === i && ECL.CTL[c].see.includes(d.type) && b <= i); if (here) seen = true; if (seen && holds(i)) return { i, seen: true }; }
  return { i: -1, seen };
};
ECL.rework = (id, i) => 0.5 * Math.pow(2, (i < 0 ? 6 : i) - PI[ECL.DEF[id].born]);
ECL.laneDays = lane => ctlOf(lane).reduce((s, c) => s + ECL.CTL[c].d, 0);
ECL.laneWait = lane => ctlOf(lane).reduce((s, c) => Math.max(s, ECL.CTL[c].w || 0), 0);
ECL.AUTH = ['tg', 'ml', 'ql'];
ECL.laneSig = L => JSON.stringify([ctlOf(L.lane.c), L.lane.gate, L.lane.by, L.lane.max]);
ECL.laneRes = L => {
  const s = ECL.sc(L), c = L.lane.c, g = L.lane.gate, res = s.defs.map(id => { const r = ECL.catchAt(id, c, g); return { id, i: r.i, seen: r.seen, crit: ECL.DEF[id].crit, cost: ECL.DEF[id].crit ? ECL.rework(id, r.i) : 0, ok: r.i >= 0 && r.i < 6 }; });
  const days0 = ECL.laneDays(c), wait = ECL.laneWait(c), work = res.reduce((a, r) => a + r.cost, 0), all = g.fus === 'tout' || g.pro === 'tout';
  const txt = !g.fus || !g.pro ? [false, 'Une porte n\'a pas de règle : personne ne sait si la version peut partir.'] : all ? [false, 'Quatorze alertes mineures retiennent un changement de texte. Elsa attend toujours le lendemain soir.'] : wait > 2 ? [false, `Le texte attend ${wait} jours un contrôle qui ne le concerne pas.`] : [true, 'Les quatorze alertes mineures sont notées. Le texte est en ligne avant midi.'];
  const drg = !L.lane.by || !L.lane.max ? [false, "Vendredi, 18 h. Personne ne sait qui peut accorder une dérogation, ni pour combien de temps. Tanguy pousse la version."] : ECL.AUTH.includes(L.lane.by) ? [false, `${ECL.who(L.lane.by)} accorde la dérogation à son propre travail. Personne d'autre n'a regardé.`] : ['aud', 'inf'].includes(L.lane.max) ? [false, `${ECL.who(L.lane.by)} accorde la dérogation. Sans jour précis pour la fermer, elle vivra des années.`] : [true, `${ECL.who(L.lane.by)} lit le défaut, refuse la première demande, puis en accorde une pour ${ECL.DMAX[L.lane.max]}, avec un responsable.`];
  return { res, days: days0, wait, work, txt, drg };
};

// ===================================================================== pièces du dossier
const D = (t, from, d, lines, kind = 'Note') => ({ t, from, d, lines, kind });
ECL.DOCS = {
  ATE: D("Compte rendu d'atelier", 'Oriane Pasquet', '2026-09-09', ["Elsa : « Un abonné propose sa place, un autre la prend. On ne voit que ses propres places, évidemment. »", "Liste des exigences envoyée aux développeurs : proposer, chercher, prendre, annuler. Rien d'autre.", "Antoine : l'échange ferme deux heures avant le match.", "Le prix de reprise est fixé par le club. Un abonné ne peut pas le changer."], 'Compte rendu'),
  ARC: D("Schéma d'architecture, version 0.3", 'Maëva Lestrade', '2026-09-28', ['Le téléphone affiche le prix de reprise et l\'envoie. Le serveur enregistre le prix reçu.', "En cas d'erreur, l'abonné voit une phrase simple. Le détail va dans le journal du serveur.", "Bibliothèque d'images : version 4.2.1 au moins, les précédentes ont une faille connue.", "La console d'administration n'est joignable que depuis le réseau d'administration."], 'Conception'),
  DEP: D('Dépôt de Strapontin, extraits', 'Outil de gestion du code', '2026-12-11', ["14 octobre, Tanguy : « affichage complet de l'erreur, pour mettre au point, à enlever ».", "14 octobre, 18 h 20 : fusion directe. Relecteur : aucun.", "Fichier des versions : bibliothèque d'images 4.2.1.", "Page « ma place » : affiche la place dont le numéro est dans l'adresse. Toutes les exigences reçues sont couvertes."], 'Relevé'),
  ASM: D("Journal d'assemblage, version 1.0", "Serveur d'assemblage", '2026-12-18', ["Bibliothèque d'images 4.2.1 demandée. Dépôt externe injoignable.", "Reprise d'une copie locale : bibliothèque d'images 3.9.0. Assemblage terminé, sans avertissement.", 'Essais fonctionnels : 212 réussis sur 212.'], 'Journal'),
  LIV: D('Fiche de livraison, version 1.0', 'Quentin Lemaire', '2027-01-04', ["Filtrage de la console d'administration : règle non prête, reportée à lundi.", "Console d'administration essayée depuis le réseau d'administration : elle répond.", "Système et serveur web : tous les correctifs publiés au 4 janvier sont installés.", "Une erreur vue pendant l'installation affichait beaucoup de texte. Signalé à l'équipe."], 'Fiche'),
  EXP: D("Relevé d'exploitation", 'Sofiane Benali', '2027-01-15', ['Correctif du serveur web publié le 6 janvier. Toujours absent le 15.', "Responsable des correctifs de Strapontin après la livraison : case vide.", "Connexions à la console d'administration depuis Internet : 1 140 en onze jours.", "Version trouvée en production : bibliothèque d'images 3.9.0."], 'Relevé'),

  CAD: D('Cadre de livraison de Strapontin', 'Karim Haddad', '2027-02-10', ['Une version sort toutes les deux semaines. Aucun contrôle ne la fait attendre plus de deux jours.', "L'équipe consacre au plus huit jours de travail par version aux contrôles de sécurité.", 'Un défaut critique ne part jamais en production. Un défaut mineur peut partir, noté et daté.', "Une dérogation est signée par quelqu'un qui n'a ni écrit ni livré la version.", 'Toute dérogation porte un responsable et un jour de fin, à trente jours au plus.', "Refaire ce qui a été mal parti ne doit pas dépasser quatre jours par version."], 'Règle'),
  ROU: D('Contenu de la version 1.1', 'Oriane Pasquet', '2027-02-12', ['Échange entre tribunes différentes : un écran nouveau, deux règles de prix.', "Photo de la vue depuis la place : une nouvelle bibliothèque, un nouveau dossier.", "Un texte d'accueil à corriger. Elsa l'attend le jour même."], 'Note'),
  DEV: D('Devis et calendriers', 'Marion Chevalier', '2027-02-12', ["Cabinet de tests d'intrusion : douze jours d'attente, puis six jours de l'équipe pour l'accompagner.", 'Comité de validation : il se réunit une fois par mois, le premier mardi.', "Le cabinet recommande un test par an, et un autre après un changement important d'architecture."], 'Courriel'),
  RET: D('Ce que nous avons déjà essayé', 'Maëva Lestrade', '2027-02-11', ["En novembre, l'outil bloquait pour quatorze alertes mineures. L'équipe l'a débranché en une semaine.", "En décembre, l'outil envoyait seulement un message. En six semaines, personne ne l'a ouvert.", "Un oubli de droit trouvé pendant les essais : neuf jours pour refaire l'écran."], 'Retour'),

  GRI: D('Grille de maturité, version Aurora', 'Marion Chevalier', '2027-03-15', ['Niveau 0 : rien, ou rien dont on trouve la trace.', "Niveau 1 : on le fait parfois, selon la personne ou l'urgence.", 'Niveau 2 : on le fait à chaque version, de la même façon.', "Niveau 3 : on le fait partout, on le mesure, et la mesure fait changer quelque chose."], 'Règle'),
  AUT: D("Auto-évaluation de l'équipe", 'Maëva Lestrade', '2027-03-18', ['Formation et conseil : niveau 2.', 'Exigences de sécurité : niveau 1.', 'Assemblage sûr : niveau 3.', 'Gestion des défauts : niveau 2.', 'Essais de sécurité : niveau 2.', "Gestion de l'environnement : niveau 0."], 'Déclaration'),
  INC: D('Incidents de l\'année passée', 'Sofiane Benali', '2027-03-12', ["Place d'un abonné vue par un autre. Un essai de sécurité l'aurait montré. Coût : 40 000 €.", "Défaut signalé en juin, jamais attribué, exploité en octobre. Coût : 25 000 €.", 'Serveur oublié pendant trois mois de correctifs. Coût : 18 000 €.', "Un nouveau développeur recopie une clé vue dans un exemple. Coût : 6 000 €."], 'Relevé'),
  MOY: D("Moyens pour l'année", 'Karim Haddad', '2027-03-19', ["Vingt-cinq jours de travail d'ici décembre, pas un de plus.", "Une pratique monte d'un niveau, on vérifie qu'elle tient, puis on recommence l'année suivante.", 'Rejouée avec le plan, la même année ne doit pas nous coûter plus de 10 000 €.', "On ne cherche pas le niveau 3 partout. On cherche le niveau utile."], 'Règle'),
  ORG: D('Trois équipes, trois habitudes', 'Karim Haddad', '2027-03-19', ["Strapontin tient ses délais d'une version à l'autre, avec sa propre méthode.", "La boutique et le stade ont chacun la leur. Aucune façon de faire commune n'est écrite pour Aurora.", "Aucune équipe ne suit de mesure chiffrée sur son travail."], 'Note'),

  PRO: D('Procédure de changement', 'Karim Haddad', '2027-02-01', ['Changement normal : il passe devant le comité du mardi.', "Changement urgent, face à un danger grave et immédiat : Karim l'autorise seul, Marion en son absence. Le dossier s'ouvre avant le geste.", "Un changement urgent est relu par le comité dans les deux jours ouvrés.", "Un changement urgent ne contient que ce qui traite l'urgence.", "Même en urgence, une autre personne relit, et le cas d'échec est rejoué en recette."], 'Règle'),
  ENT: D("Note d'exploitation de Strapontin", 'Sofiane Benali', '2027-03-30', ["Strapontin affiche aussi le code d'entrée. Tout arrêter laisse 2 300 abonnés devant les portes.", "L'échange a son propre interrupteur. Le reste de l'application continue sans lui.", "Revenir à la version précédente : six minutes, si l'on a préparé ce retour avant de livrer.", "La prochaine livraison remplace tout. Un correctif absent de la branche principale disparaît avec elle."], 'Note'),
  ALE: D('Signalement de 16 h 05', 'Elsa Nguyen', '2027-04-09', ["Deux abonnés ont le même siège pour ce soir. Les deux échanges ont trois secondes d'écart.", 'Antoine : après 18 h 15, une place libérée ne trouve plus preneur. L\'échange doit être rouvert avant.', 'La version 1.3 est déjà assemblée. Elle partira lundi matin.'], 'Alerte'),
  BAN: D('Courriel de Thomas Vidal', 'Thomas Vidal', '2027-04-09', ["Puisque vous livrez ce soir, ajoutez la bannière de notre partenaire. Ce sont deux lignes.", 'Le partenaire a payé pour le match de ce soir.'], 'Courriel'),

  REL: D('Règles de livraison', 'Karim Haddad', '2027-02-01', ["Celui qui écrit un changement ne l'approuve pas.", "Une fusion ne contient que ce que décrit la demande.", "Une demande urgente peut être livrée à toute heure, si l'accord précède la livraison et si le comité la relit.", "L'accord précède la livraison.", "La production devrait refuser tout ce que le serveur d'assemblage n'a pas signé. Réglage prévu, non fait."], 'Règle'),
  JRN: D('Journal du serveur de livraison', 'Serveur de livraison', '2027-04-16', ['n° 4417 · 15 avril, 22 h 58 · ouverture de session · compte svc-livraison', 'n° 4419 · 15 avril, 23 h 31 · fermeture de session · compte svc-livraison', 'Conservation des journaux sur ce serveur : un an.'], 'Journal'),
  CEN: D('Copie centrale des journaux', 'Collecteur des journaux', '2027-04-16', ['n° 4418 · 15 avril, 23 h 12 · mise en production e6b0, envoyée depuis le poste PC-DEV-07', "n° 4418 · 15 avril, 23 h 29 · entrée supprimée du serveur de livraison par svc-livraison", "Entrées manquantes sur le serveur de livraison : aucune alerte prévue."], 'Journal'),
  CPT: D('Fiche du compte svc-livraison', 'Quentin Lemaire', '2027-04-16', ['Mot de passe connu de trois personnes : Tanguy, Maëva et Quentin.', "Pas de second facteur. Le compte sert aussi aux livraisons automatiques.", 'PC-DEV-07 : poste commun de la salle des développeurs, session ouverte toute la journée.'], 'Fiche'),

  RIS: D('Règle de traitement des défauts', 'Marion Chevalier', '2027-04-26', ["La note de l'outil lance l'analyse. Le classement dépend de ce que le défaut peut causer chez nous.", "Quinze jours de travail avant l'ouverture des abonnements, essais de contrôle compris.", 'Perte restante acceptable : 8 000 € sur quatre-vingt-dix jours, pour toute la liste.', "Un risque restant est accepté par le responsable du service touché, pour quatre-vingt-dix jours au plus.", "Un défaut est fermé après un nouvel essai, fait par quelqu'un d'autre que son correcteur."], 'Règle'),
  EXS: D("Relevé d'exposition", 'Sofiane Benali', '2027-04-30', ["Graphiques : poste isolé du service commercial. La fonction visée n'est jamais appelée. Service touché : Thomas Vidal.", "Fiche d'un abonné : lisible depuis Internet en changeant un numéro. 6 200 fiches, avec téléphone.", "Import de photo : ouvert à Internet. Des attaques sur cette bibliothèque sont publiées depuis mardi.", "Compte de l'ancien prestataire : droits d'administration, dernière connexion il y a six jours. Personne ne sait qui.", "File de messages : atteinte depuis Internet à travers l'application, si le message a une forme précise.", "Message d'erreur : donne la version du serveur, rien d'autre.", "Échecs de connexion : non journalisés. Une attaque par mots de passe passerait inaperçue.", "Page d'essai du paiement : fiche fermée le 12 avril. La page répond encore ce matin."], 'Relevé'),
  USA: D('Usages de Strapontin', 'Oriane Pasquet', '2027-04-29', ["Échange de places : 1 900 par mois. C'est la raison d'être de l'application.", "Photo de la place : quarante envois par mois. Une phrase la remplace très bien.", "Service touché par tout défaut de Strapontin : le mien. Pour l'outil commercial : Thomas Vidal."], 'Note'),

  BES: D('Cahier des charges : gestion des abonnements', 'Claire Dubois', '2027-05-10', ['Coût complet sur trois ans : 120 000 € au plus, travail interne compris.', 'En service le 1er juillet 2027 au plus tard.', "Données des abonnés dans l'Espace économique européen.", 'Une faille critique est corrigée en quinze jours au plus.', 'À la fin, toutes nos données reviennent dans un format ouvert, en trente jours.', 'Produit suivi par son auteur pendant trois ans au moins.', 'Une journée de travail interne compte pour 400 €.'], 'Exigences'),
  CAR: D('Carré Club, logiciel sur étagère : contrat', 'Éditeur de Carré Club', '2027-05-12', ['Licence et maintenance : 28 000 € par an. À prévoir chez vous : un serveur et son exploitation, 9 000 € par an.', 'Correctifs de sécurité : une livraison par trimestre, critiques compris.', 'Installation dans vos locaux en cinq semaines.', 'Export complet en texte structuré, format publié.'], 'Contrat'),
  PER: D('Perchoir, logiciel open source : relevé', 'Ton relevé du projet', '2027-05-13', ['Deux personnes font presque tous les changements. Dernier correctif publié il y a onze mois.', 'Suivi, adaptation et mises à jour par votre équipe : 55 jours par an. Licence : 0 €.', 'Une faille signalée en décembre attend toujours une réponse.', 'Format des données : ouvert et documenté.'], 'Relevé'),
  ABO: D('Abonéa, service en ligne : contrat', 'Éditeur d\'Abonéa', '2027-05-12', ['Abonnement : 36 000 € par an, reprise des données comprise. Aucune exploitation chez vous.', 'Données et sauvegardes : Francfort et Dublin.', 'Correctif critique : dix jours au plus.', "Fin du contrat : les données sont remises au format interne d'Abonéa, sous soixante jours.", 'Rapport SOC 2 de type 2 remis chaque année, sans supplément.', 'Mise en service : quatre semaines.'], 'Contrat'),
  PLA: D('Abonéa : la plaquette', "Service commercial d'Abonéa", '2027-04-02', ['« Vos données sont à vous : export ouvert en un clic, quand vous voulez. »', '« Une sécurité de niveau bancaire. »', '« Plus de 300 clubs nous font confiance. »'], 'Publicité'),
  OND: D('Ondalis, service managé : proposition', 'Mélanie Faure', '2027-05-12', ['Nous installons et exploitons Carré Club pour vous : 49 000 € par an, tout compris.', "Correctifs critiques posés en dix jours, grâce à un accord avec l'éditeur.", 'Mise en service : six semaines.'], 'Contrat'),
  GAL: D('Studio Galet, développement sur mesure : proposition', 'Bertille Coste', '2027-05-13', ['Livraison estimée : décembre 2027.', 'Développement : 95 000 €. Maintenance : 12 000 € par an dès la première année.', 'Le code et sa documentation vous appartiennent.'], 'Contrat'),
  NEG: D("Réponse d'Abonéa", "Direction d'Abonéa", '2027-05-18', ['Nous acceptons cinq ajouts au contrat sans changer le prix.', 'Au-delà, chaque ajout coûte 5 000 € par an.'], 'Courriel'),
  ANN: D('Abonéa, annexe 2 : partage des tâches', "Éditeur d'Abonéa", '2027-05-12', ["L'éditeur corrige l'application, le système et le réseau, et garde ses salles.", 'Le client crée, revoit et supprime les comptes de ses équipes.', "Le second facteur est fourni. Il est désactivé tant que le client ne l'active pas.", "L'éditeur sauvegarde la plateforme. Ce que le client efface lui-même n'est plus récupérable après sept jours : au client d'en garder une copie.", 'Les journaux d\'accès sont à la disposition du client, qui les surveille.'], 'Contrat'),

  C20: D('Contenu de la version 2.0', 'Oriane Pasquet', '2027-06-07', ['Échanges en groupe et cagnotte commune. Ouverture au public le 1er juillet.', "Un module de paiement venu de l'extérieur.", "Pour aller vite, Maëva s'accorde elle-même les dérogations depuis mai."], 'Note'),
  EX2: D("Relevé d'exposition, version 2.0", 'Sofiane Benali', '2027-06-10', ["Bibliothèque de dessin : utilisée pour préparer les affiches, sur un poste sans réseau. Service touché : Thomas Vidal.", "Invitation à un groupe : depuis Internet, un lien deviné donne accès à la cagnotte.", "Export des groupes : réservé aux chefs de groupe, qui peuvent lire quelques lignes de trop.", 'Alertes de la cagnotte : personne ne reçoit le message quand un retrait échoue vingt fois.', "Service touché par les défauts de Strapontin : Oriane Pasquet."], 'Relevé'),
  RI2: D('Règle pour la 2.0', 'Marion Chevalier', '2027-06-08', ["Six jours de travail pour la liste, essais de contrôle compris. Perte restante : 5 000 € au plus.", "Un risque restant est accepté par le responsable du service touché, pour quatre-vingt-dix jours au plus.", "Un défaut est fermé après un nouvel essai, par quelqu'un d'autre que son correcteur."], 'Règle'),
  BE2: D('Exigences : module de paiement', 'Claire Dubois', '2027-06-04', ['Coût complet sur trois ans : 40 000 € au plus, travail interne compris.', 'Suivi assuré par son auteur au moins jusqu\'en juin 2030.', 'Une faille critique est corrigée en quinze jours au plus.', 'Une journée de travail interne compte pour 400 €.'], 'Exigences'),
  OBO: D('Obole, module sur étagère : contrat', "Éditeur d'Obole", '2027-06-05', ['Licence : 9 000 € par an, assistance comprise. Aucun travail chez vous.', 'Correctif critique : cinq jours.', 'Cette génération est suivie jusqu\'au 31 décembre 2027. La suivante fera l\'objet d\'un nouveau contrat.'], 'Contrat'),
  TIR: D('Tirelire, module open source : relevé', 'Ton relevé du projet', '2027-06-05', ['Suivi et mises à jour par votre équipe : 20 jours par an. Licence : 0 €.', "Fondation, onze mainteneurs, calendrier de suivi publié jusqu'en 2031.", 'Trois dernières failles critiques corrigées en deux, quatre et neuf jours.', 'La nomenclature des composants est publiée avec chaque version.'], 'Relevé'),
  AGE: D('Disponibilités et rôles', 'Oriane Pasquet', '2027-06-09', ['Sofiane : en congé du 14 au 25 juin. Quentin assure l\'exploitation.', "Antoine : en déplacement. Il délègue par écrit la décision du métier à Elsa.", 'La cagnotte traite des données personnelles : l\'avis de Nora est demandé avant l\'ouverture.', "Karim et Gérard reçoivent le compte rendu. Ils ne siègent pas dans l'équipe.", "Six personnes autour de la table, pas plus."], 'Note'),
  OUV: D("Conditions d'ouverture", 'Gérard Blanc', '2027-06-11', ['Je veux une décision, et trois phrases que vous pouvez prouver.', "On ouvre sans condition si tout est réglé, y compris les écarts de livraison. S'il reste un risque accepté ou une correction à finir, on ouvre avec des conditions datées.", "Un défaut critique qui peut atteindre la production repousse l'ouverture."], 'Courriel'),
};

// ===================================================================== maturité : vérifier, noter, choisir la marche suivante
const K = (t, min, r) => ({ t, min, r });
ECL.SAM = {
  edu: { t: 'Formation et conseil', en: 'Education and Guidance', f: 'Governance', dec: 2, lv: 1, pf: ['edu2'], cost: [4, 5, 9], need: 2, inc: 3, ck: { edu1: K('Demander à Maëva', 10, '« Tout le monde a suivi la formation. »'), edu2: K("Comparer la feuille de présence et la liste de l'équipe", 30, "Formation d'octobre : quatre présents sur neuf. Les arrivés de novembre n'ont rien suivi."), edu3: K('Lire le support de formation', 15, 'Un bon support de quarante pages, daté de septembre.') } },
  exg: { t: 'Exigences de sécurité', en: 'Security Requirements', f: 'Design', dec: 1, lv: 2, pf: ['exg2'], cost: [4, 6, 8], need: 0, inc: -1, ck: { exg1: K('Demander à Oriane', 10, "« On n'écrit pas grand-chose, je crois. »"), exg2: K('Tirer au hasard huit demandes sur trois versions', 35, "Huit demandes sur huit portent une exigence de sécurité vérifiable, écrite selon le même modèle. Aucun suivi chiffré."), exg3: K("Lire trois demandes choisies par l'équipe", 15, 'Trois demandes sur trois sont exemplaires.') } },
  asm: { t: 'Assemblage sûr', en: 'Secure Build', f: 'Implementation', dec: 3, lv: 2, pf: ['asm2'], cost: [5, 7, 10], need: 0, inc: -1, ck: { asm1: K('Regarder le tableau de bord', 10, 'Le voyant est vert ce matin.'), asm2: K("Relire douze journaux d'assemblage et chercher les mesures suivies", 40, "Douze assemblages sur douze vérifient leurs composants, de la même façon. Personne ne suit de chiffre."), asm3: K("Lire la règle d'assemblage", 15, 'La règle prévoit une mesure mensuelle.') } },
  dfa: { t: 'Gestion des défauts', en: 'Defect Management', f: 'Implementation', dec: 2, lv: 1, pf: ['dfa2'], cost: [5, 8, 10], need: 2, inc: 1, ck: { dfa1: K('Lire la procédure', 15, 'Chaque défaut a un responsable et une date. La procédure est claire.'), dfa2: K('Suivre vingt défauts, de leur découverte à leur fermeture', 30, "Sept défauts sur vingt n'ont ni responsable ni date. Les autres ont avancé après une plainte."), dfa3: K('Demander à Tanguy', 10, '« Les gros, on les voit passer. »') } },
  tst: { t: 'Essais de sécurité', en: 'Security Testing', f: 'Verification', dec: 2, lv: 0, pf: ['tst2'], cost: [6, 9, 12], need: 1, inc: 0, ck: { tst1: K('Demander à Maëva', 10, "« Nous avons un rapport de test d'intrusion. »"), tst2: K('Ouvrir le rapport et chercher un essai sur Strapontin', 30, "Le rapport date de 2024 et porte sur la boutique. Aucun essai de sécurité de Strapontin n'a laissé de trace."), tst3: K('Compter les essais automatiques', 15, '212 essais, tous fonctionnels.') } },
  env: { t: "Gestion de l'environnement", en: 'Environment Management', f: 'Operations', dec: 0, lv: 1, pf: ['env2'], cost: [5, 7, 9], need: 2, inc: 2, ck: { env1: K('Demander à Sofiane', 10, "« Franchement, on ne fait rien de sérieux. »"), env2: K('Relever les correctifs des cinq serveurs', 30, "Trois serveurs sur cinq sont à jour. Sofiane s'en occupe quand un match lui laisse le temps."), env3: K('Lire la politique de correctifs', 15, 'La politique demande trente jours au plus.') } },
};
ECL.CHK = {}; Object.entries(ECL.SAM).forEach(([p, S]) => Object.entries(S.ck).forEach(([k, c]) => { ECL.CHK[k] = Object.assign({ p }, c); }));
ECL.CMM = { ini: ['Initial', 'Initial : le succès dépend des personnes'], rep: ['Repeatable', 'Repeatable : chaque projet sait refaire ce qui a marché'], dfn: ['Defined', 'Defined : une façon de faire commune, écrite pour toute l\'organisation'], man: ['Managed', 'Managed : le travail est mesuré et tenu dans des limites'], opt: ['Optimizing', 'Optimizing : les mesures servent à s\'améliorer sans cesse'] };
const INCV = [40000, 25000, 18000, 6000];
ECL.samTime = L => L.sam.runs.reduce((s, k) => s + ECL.CHK[k].min, 0);
const upCost = (p, n) => { const S = ECL.SAM[p]; let c = 0; for (let i = 0; i < n; i++) c += S.cost[Math.min(2, S.lv + i)]; return c; };
ECL.upCost = upCost;
ECL.samCost = L => Object.entries(L.sam.up).reduce((s, [p, n]) => s + upCost(p, n), 0);
ECL.samSig = L => JSON.stringify(Object.keys(ECL.SAM).map(p => L.sam.up[p] || 0));
/* Deux marches d'un coup : la seconde ne tient pas, et la première s'en ressent. */
ECL.samRes = L => Object.entries(ECL.SAM).filter(([, S]) => S.inc >= 0).sort((a, b) => a[1].inc - b[1].inc).map(([p, S]) => { const n = L.sam.up[p] || 0, held = n > 1 ? S.lv : S.lv + n, ok = held >= S.need; return { p, i: S.inc, ok, cost: ok ? 0 : INCV[S.inc], w: ok ? `${S.t} au niveau ${held} : l'incident est évité ou arrêté tôt.` : n > 1 ? `${S.t} : deux marches d'un coup. En septembre, l'équipe est revenue à ses habitudes.` : `${S.t} reste au niveau ${held} : l'incident se reproduit.` }; });

// ===================================================================== changement urgent : une fin d'après-midi rejouée
const A = (t, min, o = {}) => Object.assign({ t, min }, o);
ECL.CRI = {
  t0: 16 * 60 + 10, end: 18 * 60 + 15,
  ac: {
    dos: A("Ouvrir le dossier de changement urgent", 3, { g: 'Décider' }), aut: A("Demander l'accord de Karim, avec l'impact", 5, { g: 'Décider', pre: ['imp'] }), imp: A("Analyser l'impact avec Maëva et Quentin", 10, { g: 'Décider' }),
    cut: A("Couper l'échange avec son interrupteur", 4, { g: 'Limiter' }), all: A("Arrêter toute l'application", 4, { g: 'Limiter', bad: "À 18 h 30, 2 300 abonnés n'ont plus de code d'entrée. La file atteint le parking." }), cop: A('Copier les journaux de l\'échange', 6, { g: 'Limiter' }), msg: A('Prévenir Antoine et Elsa, avec une heure de prochain point', 5, { g: 'Limiter' }),
    fix: A('Écrire le correctif sur une branche courte (Maëva)', 35, { g: 'Corriger', pre: ['imp'] }), liv: A('Laisser Tanguy corriger directement en production', 10, { g: 'Corriger', bad: "Le correctif de Tanguy n'existe que sur le serveur. Personne ne sait plus exactement ce qui tourne." }), rel: A('Faire relire le correctif par Tanguy', 12, { g: 'Corriger', pre: ['fix'] }), ban: A('Ajouter la bannière de Thomas à la livraison', 4, { g: 'Corriger', from: 30, bad: "La bannière décale la page d'entrée. Un code sur dix ne se lit plus." }),
    tst: A("Rejouer en recette : deux demandes à trois secondes, puis l'entrée", 15, { g: 'Livrer', pre: ['fix'] }), bak: A('Préparer et essayer le retour arrière', 6, { g: 'Livrer' }), dep: A('Livrer le correctif', 8, { g: 'Livrer', pre: ['fix'] }), ctl: A('Contrôler après la livraison : échange et entrée', 10, { g: 'Livrer', pre: ['dep'] }), rou: A("Rouvrir l'échange", 2, { g: 'Livrer', pre: ['cut'] }),
    mer: A('Reporter le correctif dans la branche principale', 8, { g: 'Refermer', pre: ['fix'] }), com: A('Inscrire le dossier au comité de mardi', 3, { g: 'Refermer', pre: ['dos'] }), pub: A('Publier le détail de la faille sur les réseaux', 5, { g: 'Refermer', bad: "Le détail est public avant que tous les téléphones soient à jour. Des curieux essaient." }),
  },
  ev: [
    [0, "Elsa a déjà deux abonnés pour le même siège."], [20, 'Les échanges sont coupés. Aucun nouveau doublon.', 'cut', "Trois sièges ont deux propriétaires."], [30, "Thomas : « Puisque vous livrez, ajoutez ma bannière. Deux lignes ! »"], [38, "Tanguy : « Donnez-moi l'accès au serveur, dans dix minutes c'est réglé. »"],
    [55, "L'échange est toujours fermé, l'entrée fonctionne. Antoine répond aux questions.", 'cut', "Onze sièges ont deux propriétaires. L'accueil débordera ce soir."], [95, 'Oriane : « La 1.3 part lundi matin. Elle est déjà prête. »'], [125, "L'échange est rouvert, les places libres repartent.", 'rou', "L'échange est fermé. Les places libérées resteront vides."],
  ],
  sl: { per: ["Que se passe-t-il à l'entrée si l'on arrête toute l'application ?", ['D:ENT:1']], cou: ["Que peut-on arrêter, et que devient le reste ?", ['D:ENT:2']], aut: ["Qui a le droit d'autoriser, et quand ?", ['D:PRO:2']], ban: ['La bannière de Thomas, ce soir : quelle règle décide ?', ['D:PRO:4']], mer: ["Que deviendra lundi un correctif présent seulement en production ?", ['D:ENT:4', 'D:ALE:3']] },
};
ECL.criAt = (L, a) => { const x = L.cri.log.find(e => e.a === a); return x ? x.t : Infinity; };
ECL.criSeen = L => ECL.CRI.ev.filter(e => e[0] <= L.cri.t).map(e => [e[0], e[2] && ECL.criAt(L, e[2]) > e[0] ? e[3] : e[1]]);
ECL.criBad = L => L.cri.log.filter(e => ECL.CRI.ac[e.a].bad);

// ===================================================================== registres : demandes, fusions, livraisons
ECL.QUA = { reg: 'Régulière', aut: "L'auteur a approuvé son propre changement", per: 'Le contenu dépasse la demande', hor: 'Rien ne la relie au dépôt', apr: "L'accord est venu après la livraison" };
ECL.FIXR = {
  prot: { t: "Fusion impossible sans l'accord d'une autre personne", c: 'aut' }, cmp: { t: 'Liste des fichiers comparée à la demande avant la fusion', c: 'per' }, sig: { t: "Production fermée à ce que le serveur d'assemblage n'a pas signé", c: 'hor' }, ale: { t: "Alerte dès qu'un numéro du journal manque", c: 'eff' }, nom: { t: 'Comptes nominatifs et second facteur pour livrer', c: 'qui' }, ord: { t: "Livraison refusée tant que l'accord n'est pas daté", c: 'apr' },
  nui: { t: 'Livraisons interdites après 17 h', c: '' }, dur: { t: 'Journaux gardés cinq ans au lieu d\'un', c: '' }, san: { t: 'Droits de livraison retirés à Tanguy', c: '' }, pap: { t: 'Fiche papier signée après chaque livraison', c: '' },
};
ECL.FLT = { aut: "Un auteur peut s'approuver lui-même", per: "Une fusion peut contenir autre chose que la demande", hor: "La production accepte un fichier venu d'un poste", eff: 'Une entrée du journal disparaît sans bruit', qui: "On ne sait pas quelle personne a livré", apr: "Une version part avant l'accord" };
const T = (t, ask, by, when, o = '') => ({ t, ask, by, when, o }), F0 = (t, au, by, files) => ({ t, au, by, files }), M0 = (when, h, m, tk, q, pf) => ({ when, h, m, tk, q, pf });
ECL.REGS = {
  'cislogiciel-5': {
    T: { 'CHG-81': T('Nouveau plan des tribunes', 'Oriane', 'Karim', '2 avril'), 'CHG-83': T("Texte de la page d'accueil", 'Elsa', 'Oriane', '6 avril'), 'CHG-84': T('Urgent : place vendue deux fois', 'Elsa', 'Karim', '9 avril, 16 h 32', 'Relue par le comité le 13 avril'), 'CHG-86': T('Rappel par courriel avant le match', 'Antoine', 'Karim', '13 avril'), 'CHG-87': T("Lecteur de codes d'entrée, version 2.4", 'Tanguy', 'Oriane', '13 avril') },
    F: { a41c: F0('Plan des tribunes', 'Maëva', 'Tanguy', 'plan, sièges'), '7be2': F0("Texte d'accueil", 'Tanguy', 'Maëva', 'accueil, calcul du prix'), d093: F0('Verrou sur la place échangée', 'Maëva', 'Tanguy', 'échange'), '52f8': F0('Rappel par courriel', 'Maëva', 'Tanguy', 'courriels'), c7d5: F0('Lecteur de codes 2.4', 'Tanguy', 'Tanguy', 'entrée') },
    P: { 'MEP-31': M0('6 avril, 14 h 05', 'a41c', 'a41c', 'CHG-81', 'reg', ['F:a41c', 'T:CHG-81']), 'MEP-32': M0('7 avril, 10 h 20', '7be2', '7be2', 'CHG-83', 'per', ['F:7be2']), 'MEP-33': M0('9 avril, 17 h 54', 'd093', 'd093', 'CHG-84', 'reg', ['T:CHG-84', 'D:REL:3']), 'MEP-34': M0('14 avril, 9 h 40', '52f8', '52f8', 'CHG-86', 'reg', ['F:52f8', 'T:CHG-86']), 'MEP-35': M0('14 avril, 16 h 15', 'c7d5', 'c7d5', 'CHG-87', 'aut', ['F:c7d5']), 'MEP-36': M0('15 avril, 23 h 12', 'e6b0', '-', '-', 'hor', ['P:MEP-36', 'D:CEN:1']) },
    hyp: { pos: ["La version e6b0 n'est pas passée par le serveur d'assemblage", 'ok', ['D:CEN:1']], eff: ['Une entrée du journal a été supprimée', 'ok', ['D:CEN:2']], tan: ['Tanguy a livré e6b0', 'inc', ['D:CPT:1', 'D:CPT:3']], urg: ["Le correctif du 9 avril est parti sans accord", 'non', ['T:CHG-84']] },
    flt: ['aut', 'per', 'hor', 'eff', 'qui'],
  },
  'cislogiciel-8': {
    T: { 'CHG-112': T('Limite de la cagnotte à 500 €', 'Elsa', 'Karim', '1er juin'), 'CHG-113': T('Couleurs des groupes', 'Oriane', 'Karim', '3 juin'), 'CHG-114': T('Urgent : invitations bloquées', 'Elsa', 'Karim', '4 juin, 19 h 10', 'Relue par le comité le 8 juin'), 'CHG-116': T('Nouveau calcul de la cagnotte', 'Oriane', 'Karim', '9 juin, 11 h 00') },
    F: { b19d: F0('Limite de la cagnotte', 'Maëva', 'Tanguy', 'cagnotte'), '4ac6': F0('Couleurs des groupes', 'Maëva', 'Maëva', 'styles'), '90fe': F0('Invitations', 'Tanguy', 'Maëva', 'invitations'), e233: F0('Calcul de la cagnotte', 'Tanguy', 'Maëva', 'cagnotte') },
    P: { 'MEP-58': M0('2 juin, 10 h 00', 'b19d', 'b19d', 'CHG-112', 'reg', ['F:b19d', 'T:CHG-112']), 'MEP-59': M0('4 juin, 9 h 15', '4ac6', '4ac6', 'CHG-113', 'aut', ['F:4ac6']), 'MEP-60': M0('4 juin, 20 h 05', '90fe', '90fe', 'CHG-114', 'reg', ['T:CHG-114', 'F:90fe']), 'MEP-61': M0('8 juin, 15 h 30', 'e233', 'e233', 'CHG-116', 'apr', ['T:CHG-116', 'P:MEP-61']) },
    hyp: {}, flt: ['aut', 'apr'],
  },
};
ECL.HV = { ok: 'Établie', non: 'Écartée', inc: 'Impossible à dire' };
ECL.reg = L => ECL.REGS[ECL.sc(L).reg] || null;
ECL.regSig = L => JSON.stringify(ECL.reg(L).flt.map(f => L.reg.fx[f] || ''));
/* Le même mois, rejoué avec les règles choisies. */
ECL.regRes = L => {
  const R = ECL.reg(L), on = Object.values(L.reg.fx).filter(Boolean), has = c => on.some(x => ECL.FIXR[x].c === c);
  const rows = Object.entries(R.P).map(([id, p]) => { const late = +((/(\d+) h/.exec(p.when) || [])[1] || 0) >= 17, nui = on.includes('nui') && late, san = on.includes('san') && R.F[p.m] && R.F[p.m].au === 'Tanguy'; if (p.q === 'reg') return { id, ok: !nui && !san, w: nui ? 'Livraison urgente et régulière, bloquée par l\'horaire. Le défaut reste en production toute la nuit.' : san ? "Livraison régulière, bloquée : Tanguy n'a plus de droits." : 'Livraison régulière : elle passe.' }; const stop = has(p.q); return { id, ok: stop, w: stop ? 'Arrêtée avant la production.' : nui ? "Repoussée au lendemain matin, puis livrée telle quelle." : 'Livrée, comme la première fois.' }; });
  if (R.flt.includes('eff')) rows.push({ id: 'Journal', ok: has('eff'), w: has('eff') ? 'Le numéro 4418 manque : alerte à 23 h 30, enquête le soir même.' : 'Le trou est découvert par hasard, des jours plus tard.' });
  if (R.flt.includes('qui')) rows.push({ id: 'Attribution', ok: has('qui'), w: has('qui') ? 'Un nom et un second facteur : on sait quelle personne a ouvert la session.' : 'Trois personnes connaissent le mot de passe. On ne saura pas.' });
  return rows;
};

// ===================================================================== mur des défauts : note de l'outil, risque réel, traitement
ECL.ACT = { cor: 'Corriger', att: 'Atténuer', ret: 'Retirer la fonction', acc: 'Accepter' };
ECL.RK = { fort: 'Fort', moy: 'Moyen', fai: 'Faible' };
const W0 = (t, note, loss, rk, pf, own, by, o) => Object.assign({ t, note, loss, rk, pf, own, by }, o);
ECL.WALL = {
  graf: W0('Bibliothèque de graphiques : exécution de code', 9.8, 500, ['fai'], ['D:EXS:1'], 'tv', 'tg', { cor: 4 }),
  fich: W0("Fiche d'un abonné lisible par un autre", 6.5, 45000, ['fort'], ['D:EXS:2'], 'op', 'tg', { cor: 3, ret: [0.5, 'Fermer l\'échange de places', 0, 70000], hole: "Le correctif oubliait l'application du téléphone." }),
  phot: W0('Import de photo : exécution de code', 8.1, 60000, ['fort'], ['D:EXS:3'], 'op', 'ml', { cor: 6, att: [3, "Isoler l'import sur un serveur à part", 4000], ret: [1, "Retirer l'import de photo", 0, 0] }),
  pres: W0("Compte d'un ancien prestataire encore actif", 5.3, 38000, ['fort'], ['D:EXS:4'], 'op', 'sb', { cor: 0.5 }),
  file: W0('File de messages : version très ancienne', 9.1, 22000, ['fort', 'moy'], ['D:EXS:5'], 'op', 'ml', { cor: 9, att: [2, "Refuser les messages de cette forme, à l'entrée", 3000], hole: 'Le filtre laissait passer une seconde forme de message.' }),
  mess: W0("Message d'erreur trop bavard", 4, 1500, ['fai'], ['D:EXS:6'], 'op', 'tg', { cor: 1 }),
  jour: W0('Échecs de connexion absents du journal', 3.1, 12000, ['moy', 'fort'], ['D:EXS:7'], 'op', 'sb', { cor: 2 }),
  paie: W0("Page d'essai du paiement, déclarée fermée", 7.5, 15000, ['moy', 'fort'], ['D:EXS:8'], 'op', 'ml', { ret: [0.5, "Retirer la page d'essai", 0, 0], hole: 'La page existait aussi sous une seconde adresse.' }),
  dess: W0('Bibliothèque de dessin : exécution de code', 9.4, 400, ['fai'], ['D:EX2:1'], 'tv', 'tg', { cor: 3 }),
  invi: W0("Lien d'invitation facile à deviner", 5, 30000, ['fort'], ['D:EX2:2'], 'op', 'tg', { cor: 2, ret: [0.5, 'Fermer les groupes', 0, 50000], hole: 'Les anciens liens fonctionnaient encore.' }),
  expo: W0('Export des groupes : quelques lignes de trop', 7.2, 9000, ['moy', 'fai'], ['D:EX2:3'], 'op', 'ml', { cor: 4, att: [1, 'Limiter l\'export aux noms affichés', 2000] }),
  alec: W0('Alertes de la cagnotte sans destinataire', 3.9, 14000, ['moy', 'fort'], ['D:EX2:4'], 'op', 'sb', { cor: 1 }),
};
const wopt = (w, a) => { const W = ECL.WALL[w]; if (a === 'acc') return { d: 0, left: W.loss, side: 0, t: 'Accepter le risque tel quel' }; if (a === 'cor') return W.cor == null ? null : { d: W.cor, left: 0, side: 0, t: 'Corriger la cause' }; const x = W[a]; return x ? { d: x[0], t: x[1], left: x[2], side: x[3] || 0 } : null; };
ECL.wopt = wopt;
ECL.wList = L => ECL.sc(L).wall || [];
ECL.wDays = L => ECL.wList(L).reduce((s, w) => { const x = L.wall.w[w], o = x.a && wopt(w, x.a); return s + (o ? o.d + (x.rt && x.a !== 'acc' ? 0.5 : 0) : 0); }, 0);
ECL.wSig = L => JSON.stringify(ECL.wList(L).map(w => [L.wall.w[w].a, L.wall.w[w].rt]));
ECL.wRes = L => ECL.wList(L).map(w => { const W = ECL.WALL[w], x = L.wall.w[w], o = x.a && wopt(w, x.a); if (!o) return { w, left: W.loss, txt: 'Rien n\'est décidé. Le défaut est exploité ou découvert dans les quatre-vingt-dix jours.' }; if (x.a === 'acc') return { w, left: W.loss, txt: W.loss > 5000 ? 'Risque accepté, puis réalisé.' : 'Risque accepté. La perte attendue reste petite.' }; const self = x.rt && x.rt === W.by; if (W.hole && (!x.rt || self)) return { w, left: W.loss, side: o.side, txt: `${self ? 'Son auteur l\'a relu et trouvé bon. ' : 'Fermé sans nouvel essai. '}${W.hole}` }; return { w, left: o.left, side: o.side, txt: (o.side ? `La fonction n'existe plus : ${eur(o.side)} de ventes perdues. ` : '') + (W.hole ? `Le nouvel essai a montré un oubli, corrigé le jour même. ` : '') + (o.left ? `Il reste une exposition réduite, estimée à ${eur(o.left)}.` : 'Rien ne se passe.') }; });
ECL.wLeft = L => ECL.wRes(L).reduce((s, r) => s + r.left + (r.side || 0), 0);
ECL.wNeedOwn = (L, w) => { const x = L.wall.w[w], o = x.a && wopt(w, x.a); return !!o && o.left > 0; };

// ===================================================================== achat : candidats, contrat, partage des tâches
ECL.KIND = { cots: ['Logiciel sur étagère', 'COTS'], oss: ['Logiciel libre', 'open source'], saas: ['Service en ligne', 'SaaS'], man: ['Service managé', 'managed service'], tier: ['Développement confié à un tiers', 'third-party'] };
ECL.CAND = {
  CAR: { t: 'Carré Club', k: 'cots', cost: 111000, dec: ['non'], by: { cor: ['D:CAR:2'] } }, PER: { t: 'Perchoir', k: 'oss', cost: 66000, dec: ['non'], by: { cor: ['D:PER:3', 'D:PER:1'], dur: ['D:PER:1', 'D:PER:3'] } }, ABO: { t: 'Abonéa', k: 'saas', cost: 108000, dec: ['cond'], by: { rev: ['D:ABO:4'] } }, OND: { t: 'Ondalis, exploitation de Carré Club', k: 'man', cost: 147000, dec: ['non'], by: { eur: ['D:OND:1'] } }, GAL: { t: 'Studio Galet', k: 'tier', cost: 131000, dec: ['non'], by: { dat: ['D:GAL:1'], eur: ['D:GAL:2'] } },
  OBO: { t: 'Obole', k: 'cots', cost: 27000, dec: ['non'], by: { dur: ['D:OBO:3'] } }, TIR: { t: 'Tirelire', k: 'oss', cost: 24000, dec: ['oui', 'cond'], by: { dur: ['D:TIR:2'], cor: ['D:TIR:3'] } },
};
ECL.REQ = { eur: 'Le coût complet sur trois ans', dat: 'La date de mise en service', lieu: 'Le lieu des données', cor: 'Le délai de correction', rev: 'La récupération des données', dur: 'La durée du suivi par son auteur' };
ECL.VER = { non: 'Écarter', cond: 'Retenir si le contrat change', oui: 'Retenir tel quel' };
ECL.CLA = {
  rev: 'Données remises en format ouvert sous trente jours, avec un export d\'essai chaque année', con: "Copie hebdomadaire de nos données chez nous, et service maintenu quatre-vingt-dix jours si l'éditeur s'arrête", seq: 'Code source déposé chez un tiers, remis si l\'éditeur disparaît', not: 'Alerte sous vingt-quatre heures si un incident touche nos données', sst: "Soixante jours de préavis avant un nouveau sous-traitant, avec droit de refus", jou: "Journaux d'accès envoyés en continu vers notre collecteur", sla: 'Remise de 10 % quand le service passe sous 99,9 %', bom: 'Nomenclature des composants fournie à chaque version', pen: "Droit de lancer nous-mêmes un test d'intrusion par an", pri: 'Prix bloqué pendant trois ans', pena: 'Pénalité de 100 000 € en cas de fuite', aud: 'Visite de leurs salles, une fois par an',
};
ECL.SCN = {
  fail: { t: "L'éditeur est placé en liquidation", y: 'Mois 14', need: ['con'], ok: "Le service tient quatre-vingt-dix jours. Nos données sont déjà chez nous. On migre sans courir.", ko: L => (L.buy.cl.includes('seq') ? "Le code arrive chez nous, trois semaines plus tard. Sans les données, sans les serveurs, sans personne pour le faire tourner." : "Le service s'arrête un mardi. Nos données aussi.") },
  sous: { t: 'Un nouveau sous-traitant stocke les données hors d\'Europe', y: 'Mois 8', need: ['sst'], ok: "Prévenue soixante jours avant, Nora refuse. L'éditeur garde Dublin pour nous.", ko: () => "On l'apprend par la presse. Les données sont parties depuis cinq mois." },
  inci: { t: "Une fuite chez l'éditeur", y: 'Mois 19', need: ['not'], ok: "Alerte le jour même. Nora a le temps d'évaluer et de prévenir.", ko: L => (L.buy.cl.includes('pena') ? "La pénalité sera payée, un jour. L'alerte, elle, arrive douze jours après la fuite." : "L'alerte arrive douze jours après la fuite.") },
  volc: { t: "Le compte d'Elsa est volé", y: 'Mois 23', need: ['jou'], ok: "Notre collecteur voit une connexion à 3 h, depuis une ville inconnue. Compte fermé en vingt minutes.", ko: () => "Les journaux existaient, chez l'éditeur. Personne chez nous ne les lisait." },
  fin: { t: 'On change de solution', y: 'Mois 36', need: ['rev'], ok: 'Les données reviennent en vingt jours, dans un format que l\'on sait lire.', ko: () => "Soixante jours d'attente, puis un fichier que seul Abonéa sait ouvrir." },
};
ECL.SHR = { cor: ["Corriger l'application et le système", 'ed', ['D:ANN:1']], cpt: ['Créer, revoir et supprimer les comptes', 'nous', ['D:ANN:2']], mfa: ['Activer le second facteur', 'nous', ['D:ANN:3']], eff: ['Pouvoir récupérer une donnée effacée par erreur le mois dernier', 'nous', ['D:ANN:4']], jou: ["Surveiller les journaux d'accès", 'nous', ['D:ANN:5']] };
ECL.SHW = { nous: 'Aurora', ed: "L'éditeur" };
ECL.buyCost = L => 108000 + Math.max(0, L.buy.cl.length - 5) * 15000;
ECL.buySig = L => JSON.stringify(L.buy.cl.slice().sort());
ECL.buyRes = L => Object.entries(ECL.SCN).map(([k, s]) => { const ok = s.need.every(c => L.buy.cl.includes(c)); return { k, t: s.t, y: s.y, ok, w: ok ? s.ok : s.ko(L) }; });

// ===================================================================== équipe intégrée, méthodes, couches du cloud
ECL.IPT = { met: ['Décider pour le métier', ['ar', 'en']], pro: ['Classer les demandes du produit', ['op']], cod: ['Dire ce que le code permet', ['ml', 'tg']], sec: ['Porter les exigences de sécurité', ['mc']], exp: ['Tenir le service après la livraison', ['ql', 'sb']], don: ['Donner un avis sur les données personnelles', ['nb']] };
ECL.IPP = ['kh', 'mc', 'op', 'ml', 'tg', 'ql', 'sb', 'ar', 'en', 'nb', 'gb', 'cd'];
ECL.IPA = ['sb', 'ar'];
ECL.iptRes = L => { const m = L.ipt.m, away = ECL.sc(L).away || []; return Object.entries(ECL.IPT).map(([k, [t, l]]) => { const on = l.filter(p => m.includes(p) && !away.includes(p)); return { k, t, ok: on.length > 0, who: on, away: l.filter(p => m.includes(p) && away.includes(p)) }; }); };
ECL.iptSig = L => JSON.stringify(L.ipt.m.slice().sort());
ECL.MET = {
  wat: { t: 'Waterfall', fr: 'En cascade', first: 26, chg: 9, fix: 5, sec: [2, 22], rel: [26], w: "Chaque phase se termine et se signe avant la suivante. Le plan est stable, la première livraison est tardive." },
  agi: { t: 'Agile', fr: 'Par petites itérations', first: 4, chg: 2, fix: 2, sec: [2, 6, 10, 14, 18, 22, 26], rel: [4, 8, 12, 16, 20, 24], w: "Une petite équipe livre souvent, montre, puis corrige sa route. La sécurité entre dans chaque itération, ou elle n'entre jamais." },
  dso: { t: 'DevSecOps', fr: 'Livraison continue, contrôles compris', first: 3, chg: 1, fix: 0.2, sec: Array.from({ length: 13 }, (_, i) => 1 + i * 2), rel: Array.from({ length: 24 }, (_, i) => 3 + i), w: "Développement, sécurité et exploitation partagent la même chaîne. Beaucoup de contrôles sont automatiques, à chaque changement." },
  saf: { t: 'Scaled Agile Framework', fr: "Plusieurs équipes agiles au même rythme", first: 10, chg: 6, fix: 2, sec: [1, 5, 9, 13, 17, 21, 25], rel: [10, 20], w: "Cinquante à cent vingt-cinq personnes planifient ensemble, toutes les huit à douze semaines. Utile quand les équipes dépendent les unes des autres." },
};
ECL.MEV = { chg: ['Le besoin change en semaine 12', 12], fix: ['Une faille est publiée en semaine 17', 17] };
ECL.LAY = [['Données et comptes', 'c'], ["Code de l'application", 'a'], ['Exécution et composants', 'r'], ["Système d'exploitation", 'o'], ['Serveurs physiques, hyperviseur, salles', 'h']];
ECL.SVC = { iaas: ['IaaS', 'Tu loues des machines', ['n', 'n', 'n', 'n', 'f']], paas: ['PaaS', 'Tu apportes ton application', ['n', 'n', 'p', 'f', 'f']], faas: ['FaaS', 'Tu apportes des fonctions (programme 2027)', ['n', 'n', 'p', 'f', 'f']], saas: ['SaaS', 'Tu utilises un logiciel fini', ['n', 'f', 'f', 'f', 'f']] };

// ===================================================================== bancs d'essai : exigence, type de changement, journal, carte SAMM
ECL.RQ = {
  qui: { t: 'Qui', o: { tous: 'Tout visiteur', abo: "Un abonné connecté", tit: "L'abonné titulaire de la place, vérifié par le serveur" } },
  quoi: { t: 'Peut faire quoi', o: { ges: 'gérer les échanges', ann: "annuler l'échange de sa place", voi: 'voir les places' } },
  sin: { t: 'Et sinon', o: { rien: 'rien de prévu', mes: "l'écran cache le bouton", ref: 'le serveur refuse et garde une trace' } },
  preu: { t: 'On le vérifie comment', o: { avis: "l'équipe confirme que c'est fait", deu: "un second compte essaie : refus, et une ligne au journal", vue: 'une démonstration au comité' } },
};
ECL.rqRes = L => { const q = L.rq; return [
  { t: "Un voisin de tribune essaie d'annuler l'échange d'Elsa", ok: q.qui === 'tit' && q.sin === 'ref', w: q.qui !== 'tit' ? "L'exigence l'autorise : il est bien visiteur ou abonné." : q.sin === 'ref' ? 'Le serveur refuse.' : q.sin === 'mes' ? 'Le bouton est caché, la demande passe quand même.' : "Rien n'est écrit pour ce cas. Le développeur a choisi seul." },
  { t: "Un développeur lit l'exigence et doit choisir quoi coder", ok: q.quoi === 'ann', w: q.quoi === 'ann' ? 'Une seule action, un seul objet : il sait quoi écrire.' : q.quoi ? '« Gérer » ou « voir » : trois développeurs, trois lectures.' : "L'action manque." },
  { t: "Deux mois plus tard, Marion demande si c'est respecté", ok: q.preu === 'deu' && q.sin === 'ref', w: q.preu === 'deu' ? (q.sin === 'ref' ? "On relance l'essai. La réponse tient en une ligne de journal." : "L'essai existe, mais aucun refus n'est prévu : il ne peut rien montrer.") : "On lui répond « oui ». Elle demande la preuve, et il n'y en a pas." }]; };
ECL.CHT = { std: ['Standard', "Peu risqué, répété, déjà approuvé une fois pour toutes. On le journalise."], nor: ['Normal', 'Analyse d\'impact, accord du comité, essai, livraison, relecture.'], urg: ['Urgent', "Danger grave et immédiat. Accord d'une personne désignée, relecture après coup."] };
ECL.CHG = {
  tex: { t: "Corriger une faute dans la page d'aide", k: 'std', w: { std: "En ligne en dix minutes, avec une trace.", nor: 'Six personnes discutent une virgule mardi matin.', urg: "Karim est réveillé pour une virgule. La prochaine fois, il répondra moins vite." } },
  ftp: { t: "Ouvrir le service de fichiers à un partenaire", k: 'nor', w: { std: "Le partenaire voit aussi les dossiers voisins. Personne n'a regardé.", nor: "L'analyse trouve un droit trop large. Corrigé avant l'ouverture.", urg: "Rien ne brûlait. L'analyse a été sautée, et le droit est trop large." } },
  fai: { t: 'Fermer une faille exploitée en ce moment', k: 'urg', w: { std: "Livré sans accord ni relecture. Le correctif casse l'entrée.", nor: 'Le comité siège mardi. Nous sommes vendredi.', urg: 'Corrigé en deux heures, relu mardi.' } },
  mdp: { t: "Renouveler un certificat selon la fiche, comme chaque trimestre", k: 'std', w: { std: 'La fiche a été approuvée en janvier. On la suit, on trace.', nor: "Le comité approuve la même fiche pour la neuvième fois.", urg: "La date était connue depuis trois mois. Ce n'est pas une urgence." } },
  bas: { t: 'Changer la structure de la base des places', k: 'nor', w: { std: 'Le retour arrière ne marche plus : la base a changé de forme.', nor: "L'analyse prévoit une copie et un essai de retour.", urg: "Livré dans la hâte, sans retour arrière possible." } },
};
ECL.LGF = { qui: ['Qui', 'compte nominatif'], quoi: ['Quoi', 'fichiers et empreinte de la version'], qua: ['Quand', "heure d'une horloge commune"], ou: ["D'où", 'poste ou serveur'], res: ['Résultat', 'réussi ou refusé'], dem: ['Pourquoi', 'numéro de la demande'], mdp: ['Mot de passe saisi', "utile pour l'assistance, dit Hugo"] };
ECL.LGQ = [["Quelle personne a livré la version de 23 h 12 ?", ['qui']], ["Ce qui tourne est-il ce qui a été relu ?", ['quoi']], ["Cette livraison répond-elle à une demande ?", ['dem']], ["Le retrait de l'entrée 4418 vient-il avant ou après la livraison ?", ['qua']], ["Quelqu'un a-t-il essayé, sans réussir, avant 23 h ?", ['res', 'qua']], ["La livraison vient-elle du serveur d'assemblage ?", ['ou']]];
ECL.MAP = { Governance: ['Gouvernance', [['Strategy and Metrics', 'Fixer un but et le mesurer.'], ['Policy and Compliance', 'Savoir quelles règles s\'appliquent, et le montrer.'], ['Education and Guidance', 'Former chacun selon son travail.']]], Design: ['Conception', [['Threat Assessment', "Se demander ce qui peut mal tourner."], ['Security Requirements', 'Écrire ce que le logiciel et les fournisseurs doivent garantir.'], ['Security Architecture', 'Réutiliser des briques et des schémas sûrs.']]], Implementation: ['Réalisation', [['Secure Build', 'Assembler toujours de la même façon, composants connus.'], ['Secure Deployment', 'Livrer sans geste manuel, protéger les secrets.'], ['Defect Management', 'Suivre chaque défaut jusqu\'à sa fermeture.']]], Verification: ['Vérification', [['Architecture Assessment', 'Contrôler que le schéma tient ses promesses.'], ['Requirements-driven Testing', "Essayer les exigences, et leurs abus."], ['Security Testing', 'Chercher ce que personne n\'avait prévu.']]], Operations: ['Exploitation', [['Incident Management', 'Voir et traiter ce qui arrive.'], ['Environment Management', 'Configurer et corriger les serveurs et les composants.'], ['Operational Management', 'Protéger les données, retirer ce qui ne sert plus.']]] };

/* Analyse d'impact : ce qu'un changement touche, et les essais qui le montrent avant les abonnés. */
ECL.IMN = { ech: ['Échange', 'Proposer et prendre une place'], ent: ["Code d'entrée", 'Lu par les portiques'], pri: ['Prix de reprise', 'Calculé par le serveur'], cou: ['Courriels', 'Confirmation et rappel'], bas: ['Base des places', 'Partagée avec la billetterie'], bil: ['Billetterie', "Le logiciel d'Antoine"], jou: ['Journal', 'Preuve de chaque échange'] };
ECL.IMC = {
  ver: { t: 'Poser un verrou sur la place pendant un échange', hit: { ech: "Un abonné ferme l'application au milieu : la place reste bloquée dix minutes.", bas: 'Le verrou ralentit chaque lecture de la base.', bil: "La billetterie lit la même base : la caisse affiche « place occupée »." } },
  fmt: { t: "Changer le format du code d'entrée", hit: { ent: "Les anciens portiques ne lisent pas le nouveau code.", cou: "Le courriel de confirmation contient encore l'ancien code.", jou: "Les anciens échanges ne se retrouvent plus dans le journal." } },
  bou: { t: 'Changer la couleur du bouton « Proposer »', hit: { ech: 'Le bouton devient illisible en plein soleil.' } },
};
ECL.imRes = L => { const h = ECL.IMC[L.imp.c].hit; return { bad: Object.keys(h).filter(k => !L.imp.t.includes(k)).map(k => [k, h[k]]), good: Object.keys(h).filter(k => L.imp.t.includes(k)).map(k => [k, h[k]]), waste: L.imp.t.filter(k => !h[k]) }; };
/* Santé d'un projet open source : six signaux à lire avant de dépendre de lui. */
ECL.OSG = { qui: ['Qui le maintient ?', "Un projet tenu par une seule personne s'arrête quand elle s'arrête."], cor: ['Combien de temps pour corriger ?', 'Regarde les dernières failles, pas la page d\'accueil.'], rep: ['Que devient un signalement ?', "Une adresse dédiée et une réponse, ou le silence."], lic: ['Quelle licence ?', 'Elle dit ce que tu dois en échange. À faire lire avant, pas après.'], pub: ['Comment sort une version ?', "Signée, relue, assemblée par un serveur ? Ou envoyée depuis un portable ?"], dep: ["De quoi dépend-il ?", 'Tu hérites aussi de ses composants.'] };
ECL.OSP = {
  ama: { t: 'Amarre', d: 'Lecture de fichiers de calendrier. 18 000 étoiles.', v: 'non', s: { qui: ['Une personne, qui a écrit en mars : « je n\'ai plus le temps ».', 0], cor: ['Dernière faille : corrigée après sept mois.', 0], rep: ['Quarante signalements sans réponse.', 0], lic: ['Licence permissive, texte clair.', 1], pub: ['Versions envoyées depuis un poste personnel, non signées.', 0], dep: ['Deux composants, à jour.', 1] }, w: "Les étoiles mesurent la célébrité, pas l'entretien. Projet à éviter, ou à reprendre soi-même en connaissance de cause." },
  bou: { t: 'Bouée', d: 'Lecture de fichiers de calendrier. 900 étoiles.', v: 'oui', s: { qui: ['Six personnes, dans trois organisations.', 1], cor: ['Trois dernières failles : quatre, six et onze jours.', 1], rep: ['Adresse de sécurité publiée, réponse sous trois jours.', 1], lic: ['Licence permissive, texte clair.', 1], pub: ['Versions signées par le serveur du projet.', 1], dep: ['Cinq composants, liste publiée.', 1] }, w: 'Peu connu, bien tenu. Tu peux en dépendre, en suivant ses avis de sécurité.' },
  caj: { t: 'Cabestan', d: 'Lecture de fichiers de calendrier. 5 200 étoiles.', v: 'voir', s: { qui: ['Quatre personnes, une entreprise les paie.', 1], cor: ['Deux dernières failles : cinq et huit jours.', 1], rep: ['Réponse sous une semaine.', 1], lic: ['La licence demande de publier ton propre code, si tu distribues ton application avec ce composant.', 0], pub: ['Versions signées.', 1], dep: ['Neuf composants, liste publiée.', 1] }, w: "Bon entretien, mais la licence engage Aurora. C'est une question pour un juriste avant l'intégration, pas après." },
};
ECL.OSV = { oui: 'On peut en dépendre', voir: 'À faire examiner avant', non: 'À éviter' };
/* Recette : une exigence se constate, elle ne se croit pas. */
ECL.ACC = {
  exp: { t: 'Toutes nos données reviennent dans un format ouvert', o: { dit: ["L'éditeur l'écrit dans un courriel", "Un mois plus tard, l'export oublie l'historique des paiements."], dem: ["L'éditeur le montre sur ses données d'exemple", "Cent fiches d'exemple passent. Nos 6 200 fiches dépassent la limite."], ess: ["On exporte nos données et on les relit ailleurs", "Il manquait l'historique. L'éditeur corrige avant la signature."] }, a: 'ess' },
  dro: { t: "Un guichetier ne voit pas les coordonnées bancaires", o: { dit: ["Le guide d'administration le garantit", "Le guide décrit le réglage. Personne ne l'avait activé."], ess: ['On se connecte avec un compte de guichetier et on essaie', "L'écran cache le champ, l'export le montre. Corrigé avant l'ouverture."], dem: ['On regarde la liste des rôles', 'Le rôle a le bon nom. Il a aussi trois droits de trop.'] }, a: 'ess' },
  cor: { t: 'Une faille critique est corrigée en quinze jours', o: { ess: ["On relit les dates des trois dernières", "Quatre, neuf et douze jours. L'engagement est crédible."], dit: ["L'éditeur se dit « très réactif »", 'La première faille attend quarante jours.'], dem: ["On visite leur salle de supervision", "Beaux écrans. Aucun ne parle de délais."] }, a: 'ess' },
};

/* Planification commune de trois équipes : cinq itérations, des dépendances, une revue de sécurité qui doit servir à quelque chose. */
ECL.TRN = {
  cpt: { t: 'Compte unique', eq: 'Boutique', at: 3, need: [] }, api: { t: 'Service des places', eq: 'Billetterie', at: 1, need: ['cpt'] }, ech: { t: 'Échange de groupe', eq: 'Strapontin', at: 2, need: ['api'] },
  men: { t: 'Modèle de menaces commun', eq: 'Sécurité', at: 5, need: [], before: ['api'] }, ess: { t: 'Essais des trois ensemble', eq: 'Toutes', at: 4, need: ['ech'] },
};
ECL.trnRes = L => { const out = []; Object.entries(ECL.TRN).forEach(([k, x]) => { x.need.forEach(n => { if (L.trn[n] >= L.trn[k]) out.push([k, `« ${x.t} » attend « ${ECL.TRN[n].t} », prévu trop tard.`]); }); (x.before || []).forEach(n => { if (L.trn[k] >= L.trn[n]) out.push([k, `« ${x.t} » arrive quand le « ${ECL.TRN[n].t} » est déjà écrit. Il ne servira qu'à constater.`]); }); }); return out; };
/* Secure Software Development Framework, SP 800-218 version 1.1 : quatre groupes, dits avec nos mots, et ce qu'Aurora en fait. */
ECL.SSD = {
  PO: ["Prepare the Organization", "Préparer l'organisation", [['Écrire les exigences de sécurité du développement', "Le cadre de livraison de Karim."], ['Donner des rôles et former', "Marion, Maëva, la formation d'octobre à refaire."], ['Fournir des outils et un environnement protégé', "Le serveur d'assemblage, les postes des développeurs."], ['Fixer des critères et les vérifier', 'Les deux portes du canal.']]],
  PS: ["Protect the Software", 'Protéger le logiciel lui-même', [["Protéger le code contre l'accès et la modification", 'Des branches protégées, des comptes nominatifs.'], ["Permettre de vérifier l'intégrité d'une version", 'Une signature à l\'assemblage, contrôlée à la livraison.'], ['Archiver chaque version livrée', 'Pour analyser une faille deux ans plus tard.']]],
  PW: ["Produce Well-Secured Software", 'Produire un logiciel bien protégé', [['Concevoir contre des menaces connues, puis relire la conception', 'Le modèle de menaces, avant le code.'], ['Réutiliser des composants tenus', 'Plutôt que réécrire son propre chiffrement.'], ['Relire et essayer le code', 'La relecture, puis les essais avec deux comptes.'], ['Livrer avec des réglages sûrs par défaut', "Le second facteur activé d'office."]]],
  RV: ["Respond to Vulnerabilities", 'Répondre aux vulnérabilités', [['Chercher et confirmer les failles, sans arrêt', "L'adresse de signalement et les avis des composants."], ['Classer et corriger selon le risque', 'Le mur des défauts.'], ["Chercher la cause, pour qu'elle ne revienne pas", 'Remonter le courant, à chaque fois.']]],
};

// ===================================================================== page pour la direction
ECL.REP = { dec: { go: 'Ouvrir le 1er juillet, sans condition', cond: 'Ouvrir le 1er juillet, avec des conditions datées', non: "Repousser l'ouverture" }, st: {
  can: ['Les cinq défauts critiques connus de la 2.0 sont arrêtés avant la production.', 'lane'], liv: ["Deux livraisons sur quatre n'ont pas suivi la règle ; les deux causes sont traitées.", 'reg'], ris: ["Le risque restant tient sous 5 000 €, et chaque reste a un responsable et une date.", 'wall'],
  zer: ['La version 2.0 ne contient plus aucune faille.', ''], lib: ["Le module open source est sûr, puisque tout le monde peut lire son code.", ''], fau: ['Les écarts de livraison viennent de Tanguy et de Maëva, qui seront recadrés.', ''], dem: ["Le module Obole reste possible si son éditeur baisse son prix.", ''] } };

// ===================================================================== vocabulaire
ECL.LEX = [
  ['Software Development Life Cycle (SDLC)', 'Cycle de vie du logiciel', 'De la première demande au retrait. La sécurité a une tâche dans chaque phase.'], ['Requirement', 'Exigence', "Ce que le logiciel doit faire ou refuser, écrit de façon vérifiable."], ['Waterfall', 'Méthode en cascade', 'Chaque phase se termine avant la suivante.'], ['Agile', 'Méthode agile', 'De petites livraisons, montrées et corrigées souvent.'],
  ['DevOps', 'Développement et exploitation réunis', 'Une même chaîne, de l\'écriture à la production.'], ['DevSecOps', 'La même chaîne, contrôles de sécurité compris', "La sécurité n'est pas une étape à la fin."], ['Scaled Agile Framework (SAFe)', "Cadre agile à grande échelle", "Il coordonne plusieurs équipes agiles. Aucun rapport avec safety."], ['Shift left', 'Agir plus tôt', 'Déplacer un contrôle vers les premières phases. Programme 2027.'],
  ['Maturity model', 'Modèle de maturité', "Une échelle qui décrit des pratiques de plus en plus régulières."], ['Capability Maturity Model (CMM)', 'Modèle de maturité des processus', 'Cinq niveaux, pour toute une organisation.'], ['Software Assurance Maturity Model (SAMM)', 'Modèle de maturité de la sécurité du logiciel', 'Cinq fonctions, quinze pratiques, trois niveaux. Publié par l\'OWASP.'], ['Integrated Product Team (IPT)', 'Équipe intégrée', 'Tous les métiers utiles au produit, réunis avec un but commun.'],
  ['Operation and maintenance', 'Exploitation et maintenance', "La phase la plus longue : surveiller, corriger, faire évoluer."], ['Change management', 'Gestion des changements', 'Demander, analyser, autoriser, essayer, livrer, relire.'], ['Emergency change', 'Changement urgent', "Un chemin plus court, avec un accord et une relecture après coup."], ['Rollback', 'Retour arrière', 'Revenir à la version précédente.'], ['Release gate', 'Porte de livraison', "Une condition à remplir avant d'avancer."],
  ['Audit trail', "Piste d'audit", "La suite de traces qui relie une demande à ce qui tourne en production."], ['Logging', 'Journalisation', 'Écrire qui a fait quoi, quand, sur quoi.'], ['Risk mitigation', 'Réduction du risque', 'Baisser la probabilité ou les dégâts.'], ['Residual risk', 'Risque restant', "Ce qui demeure après le traitement. Quelqu'un l'accepte."], ['Waiver', 'Dérogation', "Une exception écrite, signée et datée."],
  ['Acquired software', 'Logiciel acquis', "Acheté, loué, téléchargé ou commandé : tu en hérites les défauts."], ['Commercial off-the-shelf (COTS)', 'Logiciel sur étagère', 'Vendu tel quel à de nombreux clients.'], ['Open source', 'Logiciel libre ou à code ouvert', "Le code est lisible. Cela n'indique pas qu'il a été lu."], ['Third-party', 'Tiers', "Une autre organisation, pas une troisième partie de contrat."], ['Managed service', 'Service managé', "Un prestataire exploite pour toi."],
  ['Software bill of materials (SBOM)', 'Nomenclature logicielle', 'La liste des composants d\'un logiciel et de leurs versions.'], ['Software escrow', 'Séquestre de code', "Le code déposé chez un tiers, remis dans des cas écrits d'avance. Terme absent du programme."], ['Acceptance', 'Acceptation, recette', 'Le client constate que ses exigences sont remplies.'], ['Exit clause', 'Clause de sortie', 'Ce qui se passe à la fin : données, délai, format, coût.'], ['Function as a Service (FaaS)', 'Fonctions à la demande', "Tu fournis le code d'une fonction, le fournisseur l'exécute. Programme 2027."],
];
frAll(ECL.DOCS); frAll(ECL.CTL); [ECL.WALL, ECL.DEF].forEach(o => Object.values(o).forEach(x => { x.t = frText(x.t); })); frAll(ECL.CHK);

['CRI', 'CHG', 'CHT', 'CLA', 'SCN', 'REP', 'IMC', 'IMN', 'OSP', 'OSG', 'ACC', 'LEX', 'QUA', 'FIXR', 'FLT', 'SHR', 'TRN', 'MET', 'RQ', 'LGQ'].forEach(k => frAll(ECL[k]));

// ===================================================================== scénarios des huit missions
ECL.SC = {
  'cislogiciel-1': { t: 'Remonter le courant', d: '2027-01-18', docs: ['ATE', 'ARC', 'DEP', 'ASM', 'LIV', 'EXP'], pages: ['origine', 'exigence'], defs: ['ido', 'prx', 'err', 'lib', 'adm', 'web'], sl: ({ why: ["« 212 essais sur 212 étaient bons. Pourquoi aucun n'a cherché la place d'un autre ? » Ce qui manquait au départ :", ['D:ATE:2']], cod: ["Ce qui montre que le code a pourtant fait ce qu'on lui demandait :", ['D:DEP:4']] }) },
  'cislogiciel-2': { t: 'Huit jours par version', d: '2027-02-15', docs: ['CAD', 'ROU', 'DEV', 'RET'], pages: ['canal', 'methodes', 'train', 'ssdf'], defs: ['ann', 'dbl', 'key', 'pho', 'dos', 'bav', 'aid'], lane: ['fct', 'dir', 'ret', 'sui'], gate: { fus: '', pro: '' }, max: 8, work: 4, keep: ['fct', 'ret', 'sui'], sl: ({ gate: ["Pourquoi cette règle aux portes ?", ['D:RET:1', 'D:RET:2', 'D:CAD:3']], tot: ["Pourquoi agir avant la première ligne de code ?", ['D:RET:3']], by: ['Dérogation : pourquoi cette personne ?', ['D:CAD:4']], dur: ['Dérogation : pourquoi cette durée ?', ['D:CAD:5']], pen: ["Test d'intrusion à chaque version : quelle ligne décide ?", ['D:DEV:1', 'D:DEV:3', 'D:CAD:1', 'D:CAD:2']], dir: ['Comité mensuel dans le canal : quelle ligne décide ?', ['D:DEV:2', 'D:CAD:1']] }) },
  'cislogiciel-3': { t: 'Le voyant est vert', d: '2027-03-22', docs: ['GRI', 'AUT', 'INC', 'MOY', 'ORG'], pages: ['maturite', 'marches', 'carte'], atime: 240, sl: ({ cmm: ['Ce qui empêche de noter plus bas', ['D:ORG:1']], cmh: ['Ce qui empêche de noter plus haut', ['D:ORG:2']] }) },
  'cislogiciel-4': { t: 'Le siège vendu deux fois', d: '2027-04-09', docs: ['ALE', 'PRO', 'ENT', 'BAN'], pages: ['crise', 'parcours', 'impact', 'equipe'], away: [], imax: 6 },
  'cislogiciel-5': { t: 'Le numéro 4418', d: '2027-04-19', docs: ['REL', 'JRN', 'CEN', 'CPT'], pages: ['registres', 'constats', 'rejeu', 'journalier'], reg: 'cislogiciel-5' },
  'cislogiciel-6': { t: 'Quinze jours pour huit défauts', d: '2027-05-03', docs: ['RIS', 'EXS', 'USA'], pages: ['mur'], wall: ['graf', 'fich', 'phot', 'pres', 'file', 'mess', 'jour', 'paie'], wmax: 15, wleft: 8000, sl: ({ fon: ["Quelle phrase rend supportable la fonction que tu retires ?", ['D:USA:2']], own: ['Quelle règle fixe qui accepte un reste, et pour combien de temps ?', ['D:RIS:4']] }) },
  'cislogiciel-7': { t: 'Acheter, c\'est hériter', d: '2027-05-19', docs: ['BES', 'CAR', 'PER', 'ABO', 'PLA', 'OND', 'GAL', 'NEG', 'ANN'], pages: ['achat', 'contrat', 'partage', 'couches', 'sante', 'recette'], cand: ['CAR', 'PER', 'ABO', 'OND', 'GAL'], req: ['eur', 'dat', 'lieu', 'cor', 'rev', 'dur'] },
  'cislogiciel-8': { t: 'La version 2.0', d: '2027-06-14', docs: ['C20', 'CAD', 'REL', 'RI2', 'EX2', 'BE2', 'OBO', 'TIR', 'AGE', 'OUV'], pages: ['canal', 'registres', 'rejeu', 'mur', 'achat', 'equipe', 'rapport'], defs: ['ctr', 'cag', 'jet', 'mod', 'tab', 'lan'], lane: ['exi', 'rev', 'scr', 'fct', 'ret'], gate: { fus: 'info', pro: 'crit' }, by: 'ml', dmax: 'inf', max: 8, work: 4, keep: ['exi', 'fct', 'ret'], reg: 'cislogiciel-8', wall: ['dess', 'invi', 'expo', 'alec'], wmax: 6, wleft: 5000, cand: ['OBO', 'TIR'], req: ['eur', 'cor', 'dur'], away: ['sb', 'ar'], imax: 6 },
};
ECL.sc = L => ECL.SC[L.lab] || ECL.SC['cislogiciel-1'];
ECL.createLab = spec => {
  const id = ECL.SC[spec.id] ? spec.id : 'cislogiciel-1', s = ECL.SC[id];
  const L = { lab: id, today: s.d, ui: { route: 'home' }, hand: null, pf: {}, ev: [], org: { d: {}, run: null }, lane: { c: (s.lane || []).slice(), gate: clone(s.gate || { fus: 'crit', pro: 'crit' }), by: s.by || '', max: s.dmax || '', run: null, h: [] }, sam: { runs: [], lv: {}, up: {}, cmm: '', run: null }, cri: { t: 0, log: [] }, reg: { ln: {}, q: {}, hv: {}, fx: {}, run: null }, wall: { w: {}, run: null }, buy: { c: {}, cl: [], sh: {}, run: null }, ipt: { m: [], run: null }, met: { m: 'wat', ev: [] }, lay: { k: 'iaas', seen: [] }, rq: { qui: 'abo', quoi: 'ges', sin: 'rien', preu: 'avis' }, chg: {}, lgf: ['qui'], map: '', imp: { c: 'ver', t: [] }, oss: { p: 'ama', see: [], v: {} }, acc: {}, mat: {}, trn: Object.fromEntries(Object.entries(ECL.TRN).map(([k, x]) => [k, x.at])), ssd: '', rep: { dec: '', st: [], sent: false } };
  (s.defs || []).forEach(d => { if (id === 'cislogiciel-1') L.org.d[d] = { born: '', ctl: '' }; });
  if (s.reg) Object.keys(ECL.REGS[s.reg].P).forEach(p => { L.reg.ln[p] = { m: '', tk: '' }; });
  (s.wall || []).forEach(w => { L.wall.w[w] = { rk: '', a: '', rt: '', own: '', max: '' }; });
  (s.cand || []).forEach(c => { L.buy.c[c] = { cost: '', dec: '', req: '' }; });
  return L;
};

// ===================================================================== preuves
ECL.ref = (L, ref) => {
  const [k, a, b] = String(ref || '').split(':'), R = ECL.reg(L);
  if (k === 'D' && ECL.DOCS[a] && ECL.sc(L).docs.includes(a) && ECL.DOCS[a].lines[+b - 1]) return { t: ECL.DOCS[a].lines[+b - 1], from: ECL.DOCS[a].t };
  if (k === 'K' && L.sam.runs.includes(a)) return { t: ECL.CHK[a].r, from: 'Ta vérification : ' + ECL.CHK[a].t };
  if (k === 'T' && R && R.T[a]) { const x = R.T[a]; return { t: `${a}, ${x.t}. Demandé par ${x.ask}, accord de ${x.by} le ${x.when}.${x.o ? ' ' + x.o + '.' : ''}`, from: 'Registre des demandes' }; }
  if (k === 'F' && R && R.F[a]) { const x = R.F[a]; return { t: `${a}, ${x.t}. Écrit par ${x.au}, approuvé par ${x.by}. Fichiers : ${x.files}.`, from: 'Dépôt, fusions' }; }
  if (k === 'P' && R && R.P[a]) { const x = R.P[a]; return { t: `${a}, le ${x.when}, empreinte ${x.h}.`, from: 'Registre des livraisons' }; }
  if (k === 'R' && ECL.sc(L).pages.includes('rapport')) return ECL.results(L)[a] || null;
  return null;
};
/* Résultats de tes propres pages : ils ne servent de preuve que s'ils sont à jour. */
ECL.results = L => {
  const o = {}, s = ECL.sc(L);
  if (s.defs && L.lane.run === ECL.laneSig(L)) { const r = ECL.laneRes(L).res.filter(x => x.crit); o.lane = { t: `Descente de la version : ${r.filter(x => x.ok).length} défauts critiques arrêtés sur ${r.length}, avant la production.`, from: 'Ton essai du canal' }; }
  if (s.reg && L.reg.run === ECL.regSig(L)) { const q = Object.values(L.reg.q), n = q.filter(x => x && x !== 'reg').length, r = ECL.regRes(L); o.reg = { t: `Livraisons du mois : ${n} écart${n > 1 ? 's' : ''} sur ${Object.keys(ECL.reg(L).P).length}. Rejeu avec les nouvelles règles : ${r.filter(x => x.ok).length} lignes correctes sur ${r.length}.`, from: 'Ton rapprochement' }; }
  if (s.wall && L.wall.run === ECL.wSig(L)) o.wall = { t: `Quatre-vingt-dix jours rejoués : ${eur(ECL.wLeft(L))} de perte restante.`, from: 'Ton rejeu des défauts' };
  return o;
};
ECL.has = (L, key, refs) => !!L.pf[key] && [].concat(refs).includes(L.pf[key]);
ECL.valid = (L, key) => {
  const [k, a] = key.split('|'), s = ECL.sc(L), R = ECL.reg(L);
  if (k === 'org') return { ido: ['D:ATE:1', 'D:ATE:2', 'D:DEP:4'], prx: ['D:ARC:1'], err: ['D:DEP:1', 'D:DEP:2'], lib: ['D:ASM:2', 'D:ASM:1'], adm: ['D:LIV:1'], web: ['D:EXP:1', 'D:EXP:2'] }[a] || [];
  if (k === 'sl') return s.sl && s.sl[a] ? s.sl[a][1] : []; if (k === 'sam') return ECL.SAM[a].pf.map(x => 'K:' + x); if (k === 'ren') return ECL.SAM[a] && ECL.SAM[a].inc >= 0 ? ['D:INC:' + (ECL.SAM[a].inc + 1)] : ['D:MOY:4']; if (k === 'cri') return ECL.CRI.sl[a][1];
  if (k === 'reg') return R.P[a].pf; if (k === 'hyp') return R.hyp[a][2]; if (k === 'wal') return ECL.WALL[a].pf; if (k === 'cand') return ECL.CAND[a].by[L.buy.c[a].req] || []; if (k === 'shr') return ECL.SHR[a][2]; if (k === 'rep') { const x = ECL.REP.st[a][1]; return x && ECL.results(L)[x] ? ['R:' + x] : []; }
  return [];
};
const NEED = { org: "il faut la trace du moment où le défaut est entré, pas celle où on l'a vu", sl: 'il faut la phrase qui répond à la question posée', sam: 'il faut un fait que tu as vu sur un échantillon, pas une déclaration ni une règle', ren: "il faut le chiffre qui rend ce renoncement supportable", cri: 'il faut la phrase qui autorise ou interdit ce geste', reg: 'il faut la ligne du registre qui montre ce point précis', hyp: "il faut le fait qui l'établit, l'écarte ou empêche de trancher", wal: "il faut ce que ce défaut permet vraiment chez nous", cand: "il faut l'engagement écrit qui touche cette exigence", shr: "il faut la ligne de l'annexe qui attribue cette tâche", rep: 'il faut un résultat à jour de tes propres pages, qui dit la même chose' };
ECL.decided = (L, key) => { const [k, a] = key.split('|'); return k === 'org' ? !!L.org.d[a].born : k === 'sam' ? L.sam.lv[a] !== undefined && L.sam.lv[a] !== '' : k === 'reg' ? !!L.reg.q[a] : k === 'hyp' ? !!L.reg.hv[a] : k === 'wal' ? !!L.wall.w[a].rk : k === 'cand' ? !!(L.buy.c[a].dec && L.buy.c[a].req) : k === 'shr' ? !!L.buy.sh[a] : true; };
/* Le retour n'apparaît qu'une fois la décision prise ; il dit ce qui manque, pas quelle ligne choisir. */
/* Les règles et les marches ne s'ouvrent qu'une fois tout jugé : leurs intitulés donneraient sinon les réponses. */
ECL.regJudged = L => Object.keys(ECL.reg(L).P).every(p => !!L.reg.q[p]);
ECL.samJudged = L => Object.keys(ECL.SAM).every(p => ECL.decided(L, 'sam|' + p));
ECL.proofNote = (L, key) => {
  const ref = L.pf[key]; if (!ref || !ECL.decided(L, key) || ECL.valid(L, key).includes(ref)) return ''; const k = key.split('|')[0], d = ref.split(':')[1];
  const src = ref[0] === 'D' && ECL.DOCS[d].kind === 'Publicité' ? "Une plaquette n'engage personne" : ref[0] === 'D' && ECL.DOCS[d].kind === 'Déclaration' ? "C'est ce que l'équipe pense d'elle-même" : ref[0] === 'D' && ['Règle', 'Exigences'].includes(ECL.DOCS[d].kind) && k !== 'sl' && k !== 'cri' ? "Cette ligne dit ce qui est attendu, pas ce qui est" : 'Cette ligne ne suffit pas';
  return `${src} : ${NEED[k]}.`;
};
ECL.usedBy = (L, ref) => Object.values(L.pf).includes(ref);

// ===================================================================== opérations
const log = (L, t) => { L.ev.push({ t }); if (L.ev.length > 120) L.ev.shift(); };
const page = (L, p) => { if (!ECL.sc(L).pages.includes(p)) err("Cette page n'est pas dans ce dossier."); };
const tog = (l, x) => (l.includes(x) ? l.filter(y => y !== x) : l.concat(x));
const OPS = {
  'hand.take': (L, a) => { if (!ECL.ref(L, a.ref)) err("Cette ligne n'est pas disponible."); L.hand = L.hand === a.ref ? null : a.ref; },
  'hand.drop': L => { L.hand = null; },
  'pf.put': (L, a) => { const r = L.hand && ECL.ref(L, L.hand); if (!r) err("Prends d'abord une ligne, puis pose-la ici."); L.pf[a.key] = L.hand; L.hand = null; log(L, `Preuve posée : « ${r.t.slice(0, 90)} »`); },
  'pf.del': (L, a) => { delete L.pf[a.key]; },
  'org.set': (L, a) => { const x = L.org.d[a.id]; if (!x) err('Défaut inconnu.'); if (a.f === 'born' && a.v && !(a.v in PI)) err('Phase inconnue.'); if (a.f === 'ctl' && a.v && !ECL.CTL[a.v]) err('Contrôle inconnu.'); if (!(a.f in x)) err('Champ inconnu.'); x[a.f] = a.v; log(L, `${ECL.DEF[a.id].t} : ${a.f === 'born' ? (a.v ? 'né en ' + ECL.PH[PI[a.v]][1] : 'origine retirée') : (a.v ? ECL.CTL[a.v].t : 'contrôle retiré')}`); },
  'org.run': L => { if (!Object.values(L.org.d).some(x => x.ctl)) err('Choisis au moins un contrôle avant de rejouer.'); L.org.run = ECL.orgSig(L); log(L, `Version 1.0 rejouée : ${ECL.orgRes(L).filter(r => r.src).length} défauts arrêtés là où ils naissent, sur 6`); },
  'lane.put': (L, a) => { page(L, 'canal'); const c = ECL.CTL[a.c]; if (!c) err('Contrôle inconnu.'); if (a.p && a.p !== c.p) err(`« ${c.t} » agit en phase ${ECL.PH[PI[c.p]][1]}. Pose-le là.`); if (L.lane.c.includes(a.c)) err('Ce contrôle est déjà posé.'); L.lane.c.push(a.c); log(L, `Posé : ${c.t}`); },
  'lane.del': (L, a) => { page(L, 'canal'); if (!L.lane.c.includes(a.c)) err("Ce contrôle n'est pas posé."); L.lane.c = L.lane.c.filter(x => x !== a.c); log(L, `Retiré : ${ECL.CTL[a.c].t}`); },
  'lane.gate': (L, a) => { page(L, 'canal'); if (!(a.g in L.lane.gate) || (a.v && !ECL.RULE[a.v])) err('Réglage inconnu.'); L.lane.gate[a.g] = a.v; log(L, `Porte « ${a.g === 'fus' ? 'avant la fusion' : 'avant la production'} » : ${ECL.RULE[a.v] || 'sans règle'}`); },
  'lane.by': (L, a) => { page(L, 'canal'); if (a.f === 'by') { if (a.v && !ECL.PEOPLE[a.v]) err('Personne inconnue.'); L.lane.by = a.v; } else { if (a.v && !ECL.DMAX[a.v]) err('Durée inconnue.'); L.lane.max = a.v; } },
  'lane.run': L => { page(L, 'canal'); L.lane.run = ECL.laneSig(L); const r = ECL.laneRes(L), c = r.res.filter(x => x.crit); L.lane.h.push({ n: (L.lane.h.length ? L.lane.h[L.lane.h.length - 1].n : 0) + 1, ok: c.filter(x => x.ok).length, tot: c.length, d: r.days, w: r.work, a: r.wait }); if (L.lane.h.length > 6) L.lane.h.shift(); log(L, `Version envoyée dans le canal : ${c.filter(x => x.ok).length} défauts critiques arrêtés sur ${c.length}`); },
  'sam.run': (L, a) => { page(L, 'maturite'); const c = ECL.CHK[a.k]; if (!c) err('Vérification inconnue.'); if (L.sam.runs.includes(a.k)) err('Déjà faite.'); if (ECL.samTime(L) + c.min > 240) err(`Il reste ${240 - ECL.samTime(L)} minutes : cette vérification en demande ${c.min}.`); L.sam.runs.push(a.k); log(L, `Vérifié : ${c.t}`); },
  'sam.reset': L => { L.sam.runs = []; Object.keys(L.pf).forEach(k => { if (String(L.pf[k]).startsWith('K:')) delete L.pf[k]; }); if (L.hand && L.hand.startsWith('K:')) L.hand = null; log(L, 'Audit recommencé'); },
  'sam.lv': (L, a) => { page(L, 'maturite'); if (!ECL.SAM[a.p]) err('Pratique inconnue.'); if (a.v !== '' && ![0, 1, 2, 3].includes(+a.v)) err('Niveau inconnu.'); L.sam.lv[a.p] = a.v === '' ? '' : +a.v; },
  'sam.cmm': (L, a) => { page(L, 'maturite'); if (a.v && !ECL.CMM[a.v]) err('Niveau inconnu.'); L.sam.cmm = a.v; },
  'sam.up': (L, a) => { page(L, 'marches'); if (!ECL.samJudged(L)) err('Note d\'abord les six pratiques dans l\'audit.'); const S = ECL.SAM[a.p], n = +a.n; if (!S || ![0, 1, 2].includes(n)) err('Marche inconnue.'); if (S.lv + n > 3) err('Cette pratique dépasserait le niveau 3.'); if (n) L.sam.up[a.p] = n; else delete L.sam.up[a.p]; },
  'sam.play': L => { page(L, 'marches'); if (!Object.keys(L.sam.up).length) err('Choisis au moins une marche avant de rejouer.'); L.sam.run = ECL.samSig(L); log(L, `Année rejouée : ${eur(ECL.samRes(L).reduce((s, r) => s + r.cost, 0))} de pertes`); },
  'cri.do': (L, a) => { page(L, 'crise'); const x = ECL.CRI.ac[a.a]; if (!x) err('Geste inconnu.'); if (L.cri.log.some(e => e.a === a.a)) err("C'est déjà fait."); if (x.from && L.cri.t < x.from) err('Personne ne le demande encore.'); const p = (x.pre || []).find(y => !L.cri.log.some(e => e.a === y)); if (p) err("Trop tôt : ce geste suppose une étape que tu n'as pas encore faite."); L.cri.t += x.min; L.cri.log.push({ a: a.a, t: L.cri.t }); log(L, `${hm(ECL.CRI.t0, L.cri.t)} : ${x.t}`); },
  'cri.reset': L => { L.cri = { t: 0, log: [] }; log(L, 'Fin de journée reprise à 16 h 10'); },
  'reg.link': (L, a) => { page(L, 'registres'); const x = L.reg.ln[a.p], R = ECL.reg(L); if (!x) err('Livraison inconnue.'); if (a.f === 'm') { if (a.v && a.v !== '-' && !R.F[a.v]) err('Fusion inconnue.'); x.m = a.v; } else { if (a.v && a.v !== '-' && !R.T[a.v]) err('Demande inconnue.'); x.tk = a.v; } },
  'reg.q': (L, a) => { page(L, 'registres'); if (!L.reg.ln[a.p] || (a.v && !ECL.QUA[a.v])) err('Constat inconnu.'); L.reg.q[a.p] = a.v; },
  'reg.hv': (L, a) => { page(L, 'constats'); if (!ECL.reg(L).hyp[a.h] || (a.v && !ECL.HV[a.v])) err('Conclusion inconnue.'); L.reg.hv[a.h] = a.v; },
  'reg.fx': (L, a) => { page(L, 'rejeu'); if (!ECL.regJudged(L)) err('Dis d\'abord ce que vaut chaque livraison, dans les trois registres.'); if (!ECL.reg(L).flt.includes(a.f) || (a.v && !ECL.FIXR[a.v])) err('Règle inconnue.'); L.reg.fx[a.f] = a.v; },
  'reg.run': L => { page(L, 'rejeu'); if (!Object.values(L.reg.fx).some(Boolean)) err('Choisis au moins une règle avant de rejouer.'); L.reg.run = ECL.regSig(L); const r = ECL.regRes(L); log(L, `Mois rejoué : ${r.filter(x => x.ok).length} lignes correctes sur ${r.length}`); },
  'wal.set': (L, a) => { page(L, 'mur'); const x = L.wall.w[a.w]; if (!x || !(a.f in x)) err('Défaut inconnu.'); if (a.f === 'a' && a.v && !wopt(a.w, a.v)) err('Ce traitement n\'existe pas pour ce défaut.'); if (a.f === 'rk' && a.v && !ECL.RK[a.v]) err('Niveau inconnu.'); if (['rt', 'own'].includes(a.f) && a.v && !ECL.PEOPLE[a.v]) err('Personne inconnue.'); x[a.f] = a.v; if (a.f === 'a') { if (!a.v || a.v === 'acc') x.rt = ''; if (!ECL.wNeedOwn(L, a.w)) { x.own = ''; x.max = ''; } } },
  'wal.run': L => { page(L, 'mur'); if (ECL.wList(L).some(w => !L.wall.w[w].a)) err('Chaque défaut doit avoir une décision avant le rejeu.'); L.wall.run = ECL.wSig(L); log(L, `Quatre-vingt-dix jours rejoués : ${eur(ECL.wLeft(L))} de perte restante`); },
  'buy.set': (L, a) => { page(L, 'achat'); const x = L.buy.c[a.c]; if (!x || !(a.f in x)) err('Candidat inconnu.'); if (a.f === 'dec' && a.v && !ECL.VER[a.v]) err('Décision inconnue.'); if (a.f === 'req' && a.v && !ECL.sc(L).req.includes(a.v)) err('Exigence inconnue.'); if (a.f === 'cost') { const v = String(a.v).replace(/[^\d]/g, ''); x.cost = v ? +v : ''; } else x[a.f] = a.v; },
  'buy.mat': (L, a) => { page(L, 'achat'); const [c, r] = String(a.k).split('|'); if (!L.buy.c[c] || !ECL.REQ[r]) err('Case inconnue.'); L.mat[a.k] = { '': 'ok', ok: 'ko', ko: '' }[L.mat[a.k] || '']; },
  'buy.cl': (L, a) => { page(L, 'contrat'); if (!ECL.CLA[a.c]) err('Clause inconnue.'); L.buy.cl = tog(L.buy.cl, a.c); },
  'buy.sh': (L, a) => { page(L, 'partage'); if (!ECL.SHR[a.k] || (a.v && !ECL.SHW[a.v])) err('Tâche inconnue.'); L.buy.sh[a.k] = a.v; },
  'buy.run': L => { page(L, 'contrat'); if (!L.buy.cl.length) err('Ajoute au moins une clause avant de rejouer.'); L.buy.run = ECL.buySig(L); log(L, `Trois ans rejoués : ${ECL.buyRes(L).filter(r => r.ok).length} épreuves tenues sur 5`); },
  'ipt.tog': (L, a) => { page(L, 'equipe'); if (!ECL.IPP.includes(a.p)) err('Personne inconnue.'); if (!L.ipt.m.includes(a.p) && L.ipt.m.length >= ECL.sc(L).imax) err('Six chaises, pas plus. Libère une place.'); L.ipt.m = tog(L.ipt.m, a.p); },
  'ipt.run': L => { page(L, 'equipe'); if (L.ipt.m.length < 2) err('Une réunion demande au moins deux personnes.'); L.ipt.run = ECL.iptSig(L); log(L, `Réunion tenue : ${ECL.iptRes(L).filter(r => r.ok).length} questions sur 6 ont trouvé une réponse`); },
  'met.set': (L, a) => { page(L, 'methodes'); if (!ECL.MET[a.m]) err('Méthode inconnue.'); L.met.m = a.m; }, 'met.ev': (L, a) => { if (!ECL.MEV[a.k]) err('Événement inconnu.'); L.met.ev = tog(L.met.ev, a.k); },
  'lay.set': (L, a) => { page(L, 'couches'); if (!ECL.SVC[a.k]) err('Service inconnu.'); L.lay.k = a.k; if (!L.lay.seen.includes(a.k)) L.lay.seen.push(a.k); },
  'rq.set': (L, a) => { page(L, 'exigence'); if (!ECL.RQ[a.k] || !ECL.RQ[a.k].o[a.v]) err('Choix inconnu.'); L.rq[a.k] = a.v; }, 'chg.set': (L, a) => { page(L, 'parcours'); if (!ECL.CHG[a.k] || !ECL.CHT[a.v]) err('Choix inconnu.'); L.chg[a.k] = a.v; },
  'lgf.set': (L, a) => { page(L, 'journalier'); if (!ECL.LGF[a.k]) err('Champ inconnu.'); L.lgf = tog(L.lgf, a.k); }, 'map.set': (L, a) => { page(L, 'carte'); if (!ECL.MAP[a.k]) err('Fonction inconnue.'); L.map = a.k; },
  'imp.set': (L, a) => { page(L, 'impact'); if (a.c) { if (!ECL.IMC[a.c]) err('Changement inconnu.'); L.imp = { c: a.c, t: [] }; } else { if (!ECL.IMN[a.t]) err('Élément inconnu.'); L.imp.t = tog(L.imp.t, a.t); } },
  'oss.set': (L, a) => { page(L, 'sante'); if (a.p) { if (!ECL.OSP[a.p]) err('Projet inconnu.'); L.oss.p = a.p; } else if (a.s) { if (!ECL.OSG[a.s]) err('Signal inconnu.'); const k = L.oss.p + a.s; if (!L.oss.see.includes(k)) L.oss.see.push(k); } else { if (!ECL.OSV[a.v]) err('Avis inconnu.'); L.oss.v[L.oss.p] = a.v; } },
  'trn.mv': (L, a) => { page(L, 'train'); if (!ECL.TRN[a.k]) err('Travail inconnu.'); const v = L.trn[a.k] + (+a.d > 0 ? 1 : -1); if (v < 1 || v > 5) err('La planification compte cinq itérations.'); L.trn[a.k] = v; }, 'ssd.set': (L, a) => { page(L, 'ssdf'); if (!ECL.SSD[a.k]) err('Groupe inconnu.'); L.ssd = a.k; },
  'acc.set': (L, a) => { page(L, 'recette'); if (!ECL.ACC[a.k] || !ECL.ACC[a.k].o[a.v]) err('Choix inconnu.'); L.acc[a.k] = a.v; },
  'rep.dec': (L, a) => { page(L, 'rapport'); if (a.v && !ECL.REP.dec[a.v]) err('Décision inconnue.'); L.rep.dec = a.v; L.rep.sent = false; },
  'rep.st': (L, a) => { page(L, 'rapport'); if (!ECL.REP.st[a.k]) err('Phrase inconnue.'); L.rep.st = tog(L.rep.st, a.k); L.rep.sent = false; },
  'rep.send': L => { page(L, 'rapport'); if (!L.rep.dec) err("La page n'a pas de décision."); if (L.rep.st.length !== 3) err('Gérard lit trois phrases. Choisis-en exactement trois.'); const no = L.rep.st.find(k => !L.pf['rep|' + k]); if (no) err(`Sans preuve, la phrase ne part pas : « ${ECL.REP.st[no][0]} »`); L.rep.sent = true; log(L, 'Page envoyée à Gérard Blanc'); },
};
ECL.act = (L, op, a) => { const f = OPS[op]; if (!f) err('Opération inconnue : ' + op); return f(L, a || {}); };
ECL.ops = Object.keys(OPS);
ECL.put = (L, key, ref) => { L.hand = null; ECL.act(L, 'hand.take', { ref }); ECL.act(L, 'pf.put', { key }); };
/* Mission 1 : chaque défaut a son contrôle ; « src » = arrêté dans la phase où il naît. */
ECL.orgSig = L => JSON.stringify(Object.keys(L.org.d).map(d => L.org.d[d].ctl));
ECL.orgRes = L => { const lane = [...new Set(Object.values(L.org.d).map(x => x.ctl).filter(Boolean))], g = { fus: 'crit', pro: 'crit' }; return Object.keys(L.org.d).map(id => { const r = ECL.catchAt(id, lane, g); return { id, i: r.i, src: r.i === PI[ECL.DEF[id].born], cost: ECL.rework(id, r.i) }; }); };

// ===================================================================== avancement : ce qui manque, jamais ce qui est faux
ECL.progress = L => {
  const s = ECL.sc(L), P = s.pages, out = [], n = l => l.filter(Boolean).length, add = (go, t, a, tot) => out.push({ go, t, n: a, tot, ok: a >= tot }), slp = l => n(l.map(k => L.pf['sl|' + k]));
  if (P.includes('origine')) { const k = s.defs; add('origine', 'Origines choisies, preuve posée', n(k.map(d => L.org.d[d].born && L.pf['org|' + d])), 6); add('origine', 'Contrôles choisis', n(k.map(d => L.org.d[d].ctl)), 6); add('origine', 'Question de Gérard', slp(['why', 'cod']), 2); add('origine', 'Version 1.0 rejouée, à jour', L.org.run && L.org.run === ECL.orgSig(L) ? 1 : 0, 1); }
  if (P.includes('canal')) { add('canal', 'Portes et dérogation réglées', n([L.lane.gate.fus, L.lane.gate.pro, L.lane.by, L.lane.max]), 4); if (s.sl) add('canal', 'Choix reliés à une pièce', slp(Object.keys(s.sl)), Object.keys(s.sl).length); add('canal', 'Version essayée, à jour', L.lane.run === ECL.laneSig(L) ? 1 : 0, 1); }
  if (P.includes('maturite')) { add('maturite', 'Pratiques notées, preuve posée', n(Object.keys(ECL.SAM).map(p => ECL.decided(L, 'sam|' + p) && L.pf['sam|' + p])), 6); add('maturite', "Niveau de l'organisation", L.sam.cmm && L.pf['sl|cmm'] && L.pf['sl|cmh'] ? 1 : 0, 1); add('marches', 'Année rejouée, à jour', L.sam.run && L.sam.run === ECL.samSig(L) ? 1 : 0, 1); add('marches', 'Renoncements expliqués', n(ECL.renList(L).map(p => L.pf['ren|' + p])), Math.max(1, ECL.renList(L).length)); }
  if (P.includes('crise')) { add('crise', 'Gestes engagés', L.cri.log.length ? 1 : 0, 1); add('crise', 'Décisions reliées à une règle', n(Object.keys(ECL.CRI.sl).map(k => L.pf['cri|' + k])), Object.keys(ECL.CRI.sl).length); }
  if (P.includes('registres')) { const k = Object.keys(L.reg.ln); add('registres', 'Livraisons rapprochées', n(k.map(p => L.reg.ln[p].m && L.reg.ln[p].tk)), k.length); add('registres', 'Constats, preuve posée', n(k.map(p => L.reg.q[p] && L.pf['reg|' + p])), k.length); if (P.includes('constats')) { const h = Object.keys(ECL.reg(L).hyp); add('constats', 'Affirmations jugées', n(h.map(x => L.reg.hv[x] && L.pf['hyp|' + x])), h.length); } add('rejeu', 'Mois rejoué, à jour', L.reg.run && L.reg.run === ECL.regSig(L) ? 1 : 0, 1); }
  if (P.includes('mur')) { const k = ECL.wList(L); add('mur', 'Risques classés, preuve posée', n(k.map(w => L.wall.w[w].rk && L.pf['wal|' + w])), k.length); add('mur', 'Traitements choisis', n(k.map(w => L.wall.w[w].a)), k.length); if (s.sl) add('mur', 'Choix reliés à une pièce', slp(Object.keys(s.sl)), Object.keys(s.sl).length); add('mur', 'Quatre-vingt-dix jours rejoués, à jour', L.wall.run && L.wall.run === ECL.wSig(L) ? 1 : 0, 1); }
  if (P.includes('achat')) add('achat', 'Candidats jugés, preuve posée', n(s.cand.map(c => L.buy.c[c].dec && L.buy.c[c].req && L.buy.c[c].cost && L.pf['cand|' + c])), s.cand.length);
  if (P.includes('contrat')) { add('contrat', 'Trois ans rejoués, à jour', L.buy.run && L.buy.run === ECL.buySig(L) ? 1 : 0, 1); add('partage', 'Tâches attribuées, preuve posée', n(Object.keys(ECL.SHR).map(k => L.buy.sh[k] && L.pf['shr|' + k])), 5); }
  if (P.includes('equipe') && P.includes('rapport')) add('equipe', 'Réunion tenue, à jour', L.ipt.run && L.ipt.run === ECL.iptSig(L) ? 1 : 0, 1);
  if (P.includes('rapport')) add('rapport', 'Page envoyée', L.rep.sent ? 1 : 0, 1);
  return out;
};
/* Pratiques dont l'incident n'est pas couvert par le plan : ce à quoi l'on renonce cette année. */
ECL.renList = L => Object.keys(ECL.SAM).filter(p => ECL.SAM[p].inc >= 0 && !L.sam.up[p]);

ECL.snapshot = L => JSON.stringify(L);
ECL.restore = (spec, json) => { const base = ECL.createLab(spec || {}); let o; try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return base; } return o && o.lab === base.lab ? Object.assign(base, clone(o)) : base; };
ECL.api = { act: ECL.act, put: ECL.put, has: ECL.has };
if (typeof module !== 'undefined') module.exports = ECL;
})(typeof window !== 'undefined' ? window : globalThis);

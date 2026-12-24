/* Uptime · BTS SIO SISR — Risques, obligations et preuves. Modèle métier (sans DOM) des outils « Aurora Risques » et
   « Coffre de preuves ». L est du JSON pur : toute modification passe par X.act(L, op, args), qui lève une erreur en français.
   Rien n'est décoratif : niveaux de risque, échéances, coûts et empreintes SHA-256 sont calculés à partir de l'état.
   Droit : chaque règle citée renvoie à X.TEXTES, avec sa source officielle (lue le 24 décembre 2026). */
(function (G) {
'use strict';
const X = G.RISQ = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/’/g, '\'');
const p2 = n => String(n).padStart(2, '0');
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
// instants : « 2027-06-21 08:10 », calculés en minutes
const T = {
  n: s => { const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)$/.exec(s); return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000; },
  s: n => { const d = new Date(n * 60000); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; },
  add: (s, min) => T.s(T.n(s) + min),
  long: s => { const d = new Date(T.n(s) * 60000); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; },
  full: s => `${T.long(s)}, ${T.h(s)}`,
  h: s => `${+s.slice(11, 13)} h ${s.slice(14, 16)}`,
  court: s => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11)}`,
  // n jours ouvrés plus tard (du lundi au vendredi ; les jours fériés ne sont pas gérés)
  ouvres: (s, n) => { let t = T.n(s); while (n > 0) { t += 1440; const j = new Date(t * 60000).getUTCDay(); if (j !== 0 && j !== 6) n--; } return T.s(t); },
};
const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const eur = n => num(n) + ' €';
const same = (a, b) => a.length === b.length && a.slice().sort().join() === b.slice().sort().join();
const words = s => String(s || '').trim().split(/\s+/).filter(w => /[a-zà-ÿ0-9]/i.test(w)).length;
class RisqErr extends Error { constructor(m) { super(m); this.rq = true; } }
const err = m => { throw new RisqErr(m); };

// SHA-256 réel (le même résultat que la commande sha256sum sur le même texte)
const SK = (() => { const k = []; let n = 2; while (k.length < 64) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) k.push((Math.pow(n, 1 / 3) % 1) * 4294967296 | 0); n++; } return k; })();
function sha(txt) {
  const b = []; for (const ch of unescape(encodeURIComponent(txt))) b.push(ch.charCodeAt(0));
  const len = b.length * 8; b.push(128); while (b.length % 64 !== 56) b.push(0);
  for (let i = 7; i >= 0; i--) b.push(Math.floor(len / Math.pow(256, i)) & 255);
  let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const rr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) {
    const w = []; for (let i = 0; i < 16; i++) w[i] = (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) { const a = w[i - 15], c = w[i - 2]; w[i] = (w[i - 16] + (rr(a, 7) ^ rr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rr(c, 17) ^ rr(c, 19) ^ (c >>> 10))) | 0; }
    let [A, B, C, D, E, F, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rr(E, 6) ^ rr(E, 11) ^ rr(E, 25)) + ((E & F) ^ (~E & g)) + SK[i] + w[i]) | 0;
      const t2 = ((rr(A, 2) ^ rr(A, 13) ^ rr(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) | 0;
      h = g; g = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
    }
    H = [A, B, C, D, E, F, g, h].map((v, i) => (v + H[i]) | 0);
  }
  return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
X.util = { clone, esc, norm, T, num, eur, same, words, sha };

// ===================================================================== personnes
X.PEOPLE = {
  me: ['Toi', 'Alternant·e, service informatique'], karim: ['Karim', 'Directeur informatique (DSI)'], quentin: ['Quentin', 'Administrateur systèmes et réseaux'],
  lea: ['Léa', 'Centre de services'], hugo: ['Hugo', 'Centre de services'], nora: ['Nora Belkacem', 'Déléguée à la protection des données (DPO)'],
  mehdi: ['Mehdi Bouzid', 'Responsable sûreté'], sarah: ['Sarah Lambert', 'Responsable de la boutique'], claire: ['Claire Dubois', 'Directrice financière'],
  julie: ['Julie Garnier', 'Gestionnaire RH'], lucas: ['Lucas', 'Billetterie'], ondalis: ['Ondalis', 'Prestataire informatique'], police: ['Enquêtrice, police nationale', 'Service enquêteur'],
};
X.who = id => (X.PEOPLE[id] || [id])[0];
X.role = id => (X.PEOPLE[id] || ['', ''])[1];
X.initials = id => { const w = X.who(id).replace(/,.*/, '').split(/\s+/); return (w[0][0] + (w[1] ? w[1][0] : '')).toUpperCase(); };

// ===================================================================== besoins de sécurité (D, I, C, P)
X.CRIT = {
  d: { t: 'Disponibilité', q: 'Combien de temps peut-on s\'en passer ?', lv: ['Une semaine d\'arrêt est supportable', 'Un jour d\'arrêt est supportable', 'Une demi-journée au plus', 'Une heure au plus'] },
  i: { t: 'Intégrité', q: 'Que coûte une donnée fausse ?', lv: ['Rien de visible', 'Une gêne, vite corrigée', 'De l\'argent', 'C\'est interdit : la loi ou la sécurité de quelqu\'un en dépend'] },
  c: { t: 'Confidentialité', q: 'Qui a le droit de lire ?', lv: ['Tout le monde', 'Tout le personnel', 'Un seul service', 'Quelques personnes nommées'] },
  p: { t: 'Preuve', q: 'Que faut-il pouvoir retrouver ensuite ?', lv: ['Rien', 'Quand', 'Qui et quand', 'Une trace protégée, qui servira de preuve'] },
};
X.SERVICES = [
  { id: 'web', name: 'Site vitrine du club', who: 'Emma, communication', want: { d: 1, i: 2, c: 1, p: 2 }, f: { d: 'Le site raconte l\'histoire du club. Une semaine d\'absence passerait presque inaperçue.', i: 'Un horaire faux agace un visiteur. On corrige dans l\'heure.', c: 'Tout est fait pour être lu par le public.', p: 'On aime savoir quand une page a changé. Qui l\'a changée importe peu.' } },
  { id: 'boutique', name: 'Boutique en ligne', who: 'Sarah Lambert, boutique', want: { d: 3, i: 3, c: 3, p: 3 }, f: { d: 'Au-delà d\'une demi-journée d\'arrêt, les commandes partent chez un autre vendeur.', i: 'Un prix faux fait perdre de l\'argent à chaque vente.', c: 'Les adresses des clients ne regardent que l\'équipe de la boutique.', p: 'Quand un prix change, il faut savoir quel compte l\'a changé, et à quelle heure.' } },
  { id: 'paie', name: 'Paie', who: 'Julie Garnier, RH', want: { d: 2, i: 4, c: 4, p: 4 }, f: { d: 'Les virements partent une fois par mois. Un jour d\'arrêt se rattrape.', i: 'Le salaire exact est dû par la loi : une erreur n\'est pas permise.', c: 'Seules Julie et Claire ont le droit d\'ouvrir les bulletins.', p: 'Le double de chaque bulletin doit rester intact plusieurs années. En cas de litige, il sert de preuve.' } },
  { id: 'billets', name: 'Billetterie', who: 'Lucas, billetterie', want: { d: 4, i: 3, c: 3, p: 3 }, f: { d: 'Un soir de match, six mille personnes attendent aux portes. Une heure d\'arrêt, pas plus.', i: 'Un billet vendu deux fois se rembourse.', c: 'Les coordonnées des acheteurs restent au sein de la billetterie.', p: 'Chaque annulation doit indiquer le compte utilisé et l\'heure.' } },
];
X.svc = id => X.SERVICES.find(s => s.id === id);
X.dicpBad = (L, id) => { const s = X.svc(id), n = L.need[id] || {}; return Object.keys(s.want).filter(k => n[k] !== s.want[k]); };

// ===================================================================== risques
X.GRAV = ['', 'Gênant : moins d\'une heure de travail perdue', 'Sensible : environ une journée de travail perdue', 'Grave : argent perdu, ou données de clients exposées', 'Très grave : plusieurs jours d\'arrêt, ou une personne en danger'];
X.VRAI = ['', 'Presque impossible', 'Possible : vu ailleurs, mais nous sommes protégés', 'Probable : la faiblesse existe chez nous', 'Déjà arrivé chez nous, ou cela arrive régulièrement'];
X.LEVELS = ['Faible', 'Modéré', 'Élevé', 'Critique'];
X.level = (g, v) => { if (!g || !v) return null; const s = g * v; return s <= 2 ? 0 : s <= 4 ? 1 : s <= 9 ? 2 : 3; };
X.SRC = [['crime', 'Cybercriminels : gagner de l\'argent'], ['ancien', 'Ancien prestataire ou ancien salarié, ou quelqu\'un qui utilise son accès'], ['activ', 'Groupe militant : faire parler de sa cause'], ['interne', 'Collègue : une erreur, sans mauvaise intention'], ['accident', 'Accident : eau, feu, panne']];
X.VULN = [['compte', 'Un compte inutile est resté ouvert'], ['sauve', 'L\'unique sauvegarde est branchée en permanence'], ['flux', 'Rien ne filtre les demandes abusives'], ['relecture', 'Personne ne relit avant de publier'], ['lieu', 'Le local est exposé'], ['mdp', 'Un mot de passe est partagé ou trop simple'], ['maj', 'Un logiciel n\'est pas à jour']];
X.TREAT = [['reduire', 'Réduire : ajouter une protection'], ['eviter', 'Éviter : supprimer l\'activité'], ['transferer', 'Transférer : partager les conséquences, par une assurance ou un contrat'], ['accepter', 'Accepter : ne rien faire, et l\'écrire']];
// effet d'une mesure : elle agit sur la vraisemblance (v) ou sur la gravité (g), seulement contre les faiblesses citées
X.MEAS = [
  { id: 'cloture', t: 'Fermer les comptes inutiles, puis les revoir chaque trimestre', on: 'v', n: 3, vs: ['compte'] },
  { id: 'mfa', t: 'Double authentification', on: 'v', n: 1, vs: ['compte', 'mdp'] },
  { id: 'horsligne', t: 'Copie de sauvegarde hors ligne, avec test de restauration', on: 'g', n: 2, vs: ['sauve'] },
  { id: 'maj', t: 'Correctifs de sécurité installés sous 7 jours', on: 'v', n: 1, vs: ['maj', 'sauve'] },
  { id: 'filtre', t: 'Filtrage des demandes abusives chez l\'hébergeur', on: 'v', n: 1, vs: ['flux'] },
  { id: 'secours', t: 'Vente et contrôle possibles sans réseau', on: 'g', n: 1, vs: ['flux'] },
  { id: 'eau', t: 'Détecteur d\'eau, et serveurs déplacés loin du tuyau', on: 'v', n: 2, vs: ['lieu'] },
  { id: 'phrase', t: 'Mots de passe longs et uniques, dans un gestionnaire', on: 'v', n: 1, vs: ['mdp'] },
  { id: 'affiche', t: 'Affiche de rappel dans la salle de pause', on: 'v', n: 0, vs: [] },
];
X.meas = id => X.MEAS.find(m => m.id === id);
const RISKS = {
  R1: { name: 'Le compte d\'un ancien prestataire ouvre la boutique', story: 'FlocPro gérait les maillots personnalisés. Son contrat est fini depuis le 31 mars, mais son compte <b>flocpro</b> ouvre toujours la boutique : les prix et la liste des 2 310 clients. Samedi soir, quelqu\'un s\'en est servi.', want: { src: ['ancien'], vuln: ['compte'], crit: [['c', 'i'], ['c', 'd', 'i'], ['c']], g: [3], v: [4], treat: ['reduire'] }, w: { v: 'Relis la dernière phrase : est-ce déjà arrivé chez nous ?', crit: 'L\'accès permet de lire la liste des clients et de changer les prix.' } },
  R2: { name: 'Un rançongiciel bloque la billetterie', story: 'Des criminels chiffrent les fichiers et réclament de l\'argent. Le serveur de la billetterie, installé en mai, n\'est pas encore dans le plan de sauvegarde : son unique copie est sur un disque branché en permanence, qui serait chiffré aussi. Reconstruire prendrait plusieurs jours.', want: { src: ['crime'], vuln: ['sauve'], crit: [['d'], ['c', 'd'], ['d', 'i'], ['c', 'd', 'i']], g: [4], v: [3], treat: ['reduire'] }, w: { g: 'Combien de temps la billetterie resterait-elle arrêtée ?', v: 'La faiblesse existe chez nous, mais l\'attaque n\'a pas encore eu lieu.' } },
  R3: { name: 'La billetterie est saturée un jour de match', story: 'Un groupe militant appelle en ligne à « faire tomber le site » le soir de la finale : des milliers de machines enverraient des demandes en même temps. Rien ne les filtre. Les ventes s\'arrêteraient, et la recette avec elles.', want: { src: ['activ'], vuln: ['flux'], crit: [['d']], g: [3], v: [3], treat: ['reduire'] }, w: { crit: 'Personne ne lit ni ne change les données : le service ne répond plus.' } },
  R4: { name: 'Une faute de frappe sur le site vitrine', story: 'Un collègue écrit « 19 h » au lieu de « 18 h » sur la page des visites. Personne n\'avait relu. Cela arrive tous les mois, et se corrige en dix minutes.', want: { src: ['interne'], vuln: ['relecture'], crit: [['i']], g: [1], v: [4], treat: ['accepter'] }, w: { treat: 'Une protection coûterait plus cher que dix minutes par mois. Accepter est une vraie décision, à condition de l\'écrire.', crit: 'Une information est fausse : quel critère est touché ?' } },
  R5: { name: 'L\'eau entre dans la salle serveurs', story: 'Un tuyau passe au-dessus des serveurs. Il montre des traces de rouille, et rien ne préviendrait en cas de fuite. Tous les services s\'arrêteraient plusieurs jours.', want: { src: ['accident'], vuln: ['lieu'], crit: [['d'], ['d', 'i']], g: [4], v: [3], treat: ['reduire'] }, w: { src: 'Personne n\'attaque : c\'est un accident.' } },
  R6: { name: 'Un mot de passe de la billetterie est deviné', story: 'Trois vendeurs partagent le compte <b>guichet</b>, avec le mot de passe « Billet2027 ». Mardi, un intrus l\'a trouvé et a copié 8 400 fiches d\'acheteurs avant de bloquer le service. Il faudra plusieurs jours pour tout reconstruire.', want: { src: ['crime'], vuln: ['mdp'], crit: [['c', 'd'], ['c', 'd', 'i']], g: [4], v: [4], treat: ['reduire'] }, w: { crit: 'Deux dégâts au moins : une copie, et un arrêt.' } },
};
X.RISKS = RISKS;
const RF = { src: 'Source', vuln: 'Faiblesse', crit: 'Critères touchés', g: 'Gravité', v: 'Vraisemblance', treat: 'Décision' };
const RHINT = { src: 'Qui, ou quoi, est à l\'origine du risque dans ce récit ?', vuln: 'Quelle faiblesse de chez nous rend cela possible ?', crit: 'Que perdrait-on : l\'accès, l\'exactitude, le secret ?', g: 'Compare les faits aux quatre niveaux de gravité, mot à mot.', v: 'Compare les faits aux quatre niveaux de vraisemblance.', treat: 'Que faire de ce risque, vu son niveau ?' };
X.RF = RF;
// champs à reprendre : [[champ, conseil]]
X.riskGaps = r => { const w = RISKS[r.id].want, h = RISKS[r.id].w || {}, out = []; for (const k of Object.keys(RF)) { const ok = k === 'crit' ? w.crit.some(s => same(s, r.crit)) : w[k].includes(r[k]); if (!ok) out.push([k, h[k] || RHINT[k]]); } if (r.treat === 'reduire' && !out.length && X.resid(r).lvl >= X.level(r.g, r.v)) out.push(['meas', 'La mesure choisie ne fait pas baisser le niveau. Contre quelle faiblesse agit-elle ?']); if (!r.owner) out.push(['owner', 'Un risque sans responsable n\'est suivi par personne.']); return out; };
X.resid = r => { let g = r.g || 0, v = r.v || 0; if (r.treat === 'reduire') for (const id of r.meas) { const m = X.meas(id); if (m && m.vs.includes(r.vuln)) { if (m.on === 'v') v -= m.n; else g -= m.n; } } g = r.g ? Math.max(1, g) : 0; v = r.v ? Math.max(1, v) : 0; return { g, v, lvl: X.level(g, v) }; };
X.risk = (L, id) => L.risks.find(r => r.id === id);

// ===================================================================== conséquences
X.FAM = [['eco', 'Économique', 'L\'argent perdu ou à dépenser'], ['jur', 'Juridique', 'Les obligations, les plaintes, les sanctions'], ['img', 'Image', 'Ce que l\'on dit de nous'], ['org', 'Organisation', 'Le travail bloqué ou refait à la main'], ['per', 'Personnes', 'Ce que subissent les gens concernés']];
const CONS = { boutique: [
  { id: 'k1', t: '58 commandes ont été payées 32 € trop peu.', fam: 'eco', crit: 'i' },
  { id: 'k2', t: 'Pendant 12 heures, la boutique n\'a rien vendu.', fam: 'eco', crit: 'd' },
  { id: 'k3', t: 'Un journal local titre : « Les clients d\'Aurora piratés ».', fam: 'img', crit: 'c' },
  { id: 'k4', t: 'Trois collègues contrôlent chaque prix et chaque commande à la main.', fam: 'org', crit: 'i' },
  { id: 'k5', t: 'La copie de la liste des clients doit être notifiée à la CNIL.', fam: 'jur', crit: 'c' },
  { id: 'k6', t: '2 310 clients peuvent recevoir de faux messages très crédibles, à cause de la liste copiée.', fam: 'per', crit: 'c' },
  { id: 'k7', t: 'Site fermé : les retraits de maillots de lundi matin sont annulés, et l\'équipe réorganise son planning.', fam: 'org', crit: 'd' },
  { id: 'k8', t: 'Une cliente demande réparation au tribunal parce que son adresse a fuité.', fam: 'jur', crit: 'c' },
], billets: [
  { id: 'm1', t: '240 billets n\'ont pas pu être vendus ce matin.', fam: 'eco', crit: 'd' },
  { id: 'm2', t: 'La copie des 8 400 fiches doit être notifiée à la CNIL.', fam: 'jur', crit: 'c' },
  { id: 'm3', t: 'Des acheteurs, dont on connaît les soirs de match, peuvent être cambriolés ou piégés par un faux message.', fam: 'per', crit: 'c' },
  { id: 'm4', t: 'Site bloqué : samedi, les guichets vendront au carnet papier, avec du personnel en renfort.', fam: 'org', crit: 'd' },
  { id: 'm5', t: 'Un journal publie : « Les fiches des supporters d\'Aurora dans la nature ».', fam: 'img', crit: 'c' },
] };
X.cons = L => CONS[L.inc.k];
X.consOK = (L, c) => { const v = L.cons[c.id] || {}; return v.fam === c.fam && v.crit === c.crit; };
const COSTS = { boutique: [
  { id: 'ventes', t: 'Ventes perdues', doc: 'Sarah : « Arrêt de dimanche 22 h à lundi 10 h. D\'habitude, la boutique rapporte 135 € de marge par heure. »', calc: '12 h × 135 €', v: 12 * 135 },
  { id: 'prix', t: 'Commandes au mauvais prix', doc: 'Sarah : « 58 commandes à 57 € au lieu de 89 €. On les honore. »', calc: '58 × (89 − 57) €', v: 58 * 32 },
  { id: 'temps', t: 'Temps de travail', doc: 'Karim : « Trois personnes, six heures chacune, à 40 € de l\'heure. »', calc: '3 × 6 h × 40 €', v: 3 * 6 * 40 },
  { id: 'expert', t: 'Aide extérieure', doc: 'Devis d\'Ondalis : « Analyse du serveur de la boutique, forfait 1 450 €. »', calc: 'forfait', v: 1450 },
], billets: [
  { id: 'ventes', t: 'Billets non vendus', doc: 'Lucas : « Arrêt de 1 h 15 à midi. Mais on ne vend rien avant 8 h. Ensuite, c\'est 60 billets par heure, à 25 €. »', calc: '4 h de vente × 60 × 25 €', v: 4 * 60 * 25 },
  { id: 'temps', t: 'Temps de travail', doc: 'Karim : « Quatre personnes, de 8 h à midi, à 40 € de l\'heure. »', calc: '4 × 4 h × 40 €', v: 4 * 4 * 40 },
  { id: 'papier', t: 'Billets papier', doc: 'Bon de commande : « Carnets numérotés, 300 €. Livraison express, 45 €. »', calc: '300 + 45 €', v: 345 },
  { id: 'expert', t: 'Aide extérieure', doc: 'Devis d\'Ondalis : « Intervention d\'urgence, forfait 2 900 €. »', calc: 'forfait', v: 2900 },
] };
X.costs = L => COSTS[L.inc.k];
X.costOK = (L, id) => +L.cost[id] === X.costs(L).find(c => c.id === id).v;
X.costTotal = L => X.costs(L).reduce((a, c) => a + (+L.cost[c.id] || 0), 0);

// ===================================================================== droit : textes et infractions
const CYB = 'https://www.cybermalveillance.gouv.fr/tous-nos-contenus/fiches-reflexes/';
const DILA = 'https://entreprendre.service-public.gouv.fr/vosdroits/F10029';
const EURGPD = 'https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32016R0679';
X.ARTS = [
  { id: 'a1', ref: 'Code pénal, article 323-1', t: 'Accès frauduleux', d: 'Entrer, ou rester, dans un système informatique sans en avoir le droit. Pas besoin de casser quoi que ce soit : entrer suffit.', p: '3 ans de prison et 100 000 €. Si des données ont été supprimées ou modifiées, ou le système perturbé : 5 ans et 150 000 €.' },
  { id: 'a2', ref: 'Code pénal, article 323-2', t: 'Entrave au fonctionnement', d: 'Empêcher un système de fonctionner, ou le faire fonctionner de travers.', p: '5 ans de prison et 150 000 €.' },
  { id: 'a3', ref: 'Code pénal, article 323-3', t: 'Atteinte aux données', d: 'Introduire, copier (« extraire »), garder, transmettre, supprimer ou modifier frauduleusement des données.', p: '5 ans de prison et 150 000 €.' },
  { id: 'ext', ref: 'Code pénal, article 312-1', t: 'Extorsion', d: 'Obtenir de l\'argent, ou tenter de l\'obtenir, par la contrainte. Bloquer des fichiers contre une rançon en est un exemple.', p: '7 ans de prison et 100 000 €.' },
  { id: 'esc', ref: 'Code pénal, article 313-1', t: 'Escroquerie', d: 'Tromper quelqu\'un, par exemple avec un faux nom, pour qu\'il remette de l\'argent ou un bien.', p: '5 ans de prison et 375 000 €.' },
  { id: 'sec', ref: 'Code pénal, article 226-15', t: 'Atteinte au secret des correspondances', d: 'Ouvrir, lire ou détourner de mauvaise foi des messages destinés à quelqu\'un d\'autre.', p: '1 an de prison et 45 000 €.' },
  { id: 'non', ref: 'Aucune infraction', t: 'Panne ou accident', d: 'Personne n\'a agi frauduleusement.', p: '' },
];
X.art = id => X.ARTS.find(a => a.id === id);
X.FACTS = {
  boutique: [
    { id: 'f1', h: 'sam. 19 juin, 21 h 47', t: 'Quelqu\'un entre dans la boutique avec le compte flocpro, sans en avoir le droit.', a: 'a1', w: 'Entrer sans droit suffit, même avec un mot de passe exact.' },
    { id: 'f2', h: 'sam. 19 juin, 21 h 58', t: 'La liste des 2 310 clients est copiée.', a: 'a3', w: 'Copier frauduleusement, c\'est « extraire » des données. On dit souvent « vol » : le code pénal a un article exprès.' },
    { id: 'f3', h: 'sam. 19 juin, 22 h 12', t: 'Quatorze prix passent volontairement de 89 à 57 €.', a: 'a3', w: 'Modifier volontairement des données : même article que la copie.' },
    { id: 'f4', h: 'dim. 20 juin, 11 h 00', t: 'La climatisation de la salle serveurs s\'arrête : une pièce usée.', a: 'non', w: 'Une panne arrivée le même week-end. La mêler aux faits affaiblirait le dossier.' },
    { id: 'f5', h: 'dim. 20 juin, 22 h 00', t: 'L\'intrus arrête la boutique, qui ne répond plus à personne.', a: 'a2', w: 'Il empêche le système de fonctionner : c\'est une entrave.' },
    { id: 'f6', h: 'lun. 21 juin, 07 h 30', t: 'Un faux message « Boutique Aurora » réclame 3 € de frais de livraison à des clients.', a: 'esc', w: 'Un faux nom, une tromperie, de l\'argent : ce sont les ingrédients de l\'escroquerie.' },
  ],
  billets: [
    { id: 'b1', h: 'mar. 29 juin, 23 h 05', t: 'Un inconnu ouvre la billetterie avec le compte guichet, dont il a deviné le mot de passe.', a: 'a1', w: 'Un mot de passe facile n\'est pas une invitation : l\'accès reste frauduleux.' },
    { id: 'b2', h: 'mar. 29 juin, 23 h 40', t: 'Il copie 8 400 fiches d\'acheteurs.', a: 'a3', w: 'Extraction frauduleuse de données.' },
    { id: 'b3', h: 'mer. 30 juin, 01 h 15', t: 'Il bloque les serveurs : la billetterie ne fonctionne plus.', a: 'a2', w: 'Il entrave le fonctionnement du système.' },
    { id: 'b4', h: 'mer. 30 juin, 01 h 20', t: 'Un message réclame 40 000 € pour tout débloquer.', a: 'ext', w: 'De l\'argent obtenu par la contrainte. Ce n\'est pas une escroquerie : il ne trompe pas, il force.' },
    { id: 'b5', h: 'mer. 30 juin, 06 h 50', t: 'L\'imprimante du guichet 3 n\'a plus d\'encre.', a: 'non', w: 'Un hasard de calendrier.' },
  ],
};
X.facts = L => X.FACTS[L.inc.k];
X.TEXTES = [
  ...X.ARTS.filter(a => a.p).map(a => ({ id: 'cp-' + a.id, g: 'Fraude informatique', ref: a.ref, t: a.t, d: a.d + ' Peine maximale : ' + a.p, src: a.id === 'esc' ? CYB + 'escroquerie-faux-ordres-virement-fovi' : a.id === 'sec' ? CYB + 'piratage-de-compte' : a.id === 'ext' || a.id === 'a3' ? CYB + 'rancongiciels-ransomwares' : CYB + 'attaque-en-deni-de-service-ddos', by: 'Cybermalveillance.gouv.fr' })),
  { id: 'cp-bande', g: 'Fraude informatique', ref: 'Code pénal, article 323-4-1', t: 'En bande organisée', d: 'Quand ces infractions sont commises en bande organisée, la peine peut monter à 10 ans de prison et 300 000 €.', src: CYB + 'rancongiciels-ransomwares', by: 'Cybermalveillance.gouv.fr' },
  { id: 'cp-tent', g: 'Fraude informatique', ref: 'Code pénal, article 323-7', t: 'La tentative', d: 'Essayer sans réussir est puni des mêmes peines.', src: CYB + 'attaque-en-deni-de-service-ddos', by: 'Cybermalveillance.gouv.fr' },
  { id: 'rgpd32', g: 'Données personnelles', ref: 'RGPD, article 32', t: 'Sécuriser', d: 'L\'organisme prend des mesures de sécurité adaptées au risque.', src: EURGPD, by: 'EUR-Lex' },
  { id: 'rgpd33', g: 'Données personnelles', ref: 'RGPD, article 33', t: 'Prévenir la CNIL', d: 'Violation avec un risque pour les personnes : notification au plus tard 72 heures après en avoir pris connaissance. Toute violation est documentée en interne.', src: EURGPD, by: 'EUR-Lex' },
  { id: 'rgpd34', g: 'Données personnelles', ref: 'RGPD, article 34', t: 'Prévenir les personnes', d: 'Risque élevé pour elles : on les informe dans les meilleurs délais.', src: EURGPD, by: 'EUR-Lex' },
  { id: 'assur', g: 'Assurance', ref: 'Code des assurances, article L. 12-10-1', t: 'Plainte sous 72 heures', d: 'Pour un professionnel, l\'indemnisation d\'une cyberattaque par l\'assurance suppose une plainte déposée au plus tard 72 heures après avoir eu connaissance de l\'atteinte.', src: CYB + 'rancongiciels-ransomwares', by: 'Cybermalveillance.gouv.fr (loi n° 2023-22 du 24 janvier 2023, article 5)' },
  { id: 'com10', g: 'Archivage', ref: 'Code de commerce, article L. 123-22', t: 'Pièces comptables : 10 ans', d: 'Livres comptables et pièces justificatives, comme les factures : 10 ans à partir de la clôture de l\'exercice.', src: DILA, by: 'Service Public Entreprendre' },
  { id: 'com5', g: 'Archivage', ref: 'Code de commerce, article L. 110-4', t: 'Contrats commerciaux : 5 ans', d: 'Contrats et courriers commerciaux : 5 ans. Pour un contrat, Aurora compte à partir de sa fin.', src: DILA, by: 'Service Public Entreprendre' },
  { id: 'trav', g: 'Archivage', ref: 'Code du travail, article L. 3243-4', t: 'Double du bulletin de paie : 5 ans', d: 'L\'employeur garde un double des bulletins pendant 5 ans.', src: DILA, by: 'Service Public Entreprendre' },
  { id: 'reg', g: 'Archivage', ref: 'Code du travail, article R. 1221-26', t: 'Registre du personnel : 5 ans', d: '5 ans à partir du départ du salarié.', src: DILA, by: 'Service Public Entreprendre' },
  { id: 'conso', g: 'Archivage', ref: 'Code de la consommation, articles L. 213-1, D. 213-1 et D. 213-2', t: 'Vente en ligne dès 120 € : 10 ans', d: 'Contrat conclu en ligne avec un consommateur, à partir de 120 € : 10 ans à partir de la livraison.', src: DILA, by: 'Service Public Entreprendre' },
  { id: 'fisc', g: 'Archivage', ref: 'Livre des procédures fiscales, article L. 102 B', t: 'Documents fiscaux : 6 ans', d: 'Les documents que l\'administration fiscale peut contrôler se gardent 6 ans.', src: DILA, by: 'Service Public Entreprendre' },
  { id: 'logs', g: 'Archivage', ref: 'CNIL, recommandation sur la journalisation (2021)', t: 'Journaux de connexion : 6 mois à 1 an', d: 'Repère pour le cas général. Une durée plus longue se justifie par écrit. C\'est une recommandation, pas un article de loi.', src: 'https://www.cnil.fr/fr/la-cnil-publie-une-recommandation-relative-aux-mesures-de-journalisation', by: 'CNIL' },
  { id: 'c1366', g: 'Preuve', ref: 'Code civil, article 1366', t: 'L\'écrit électronique', d: 'Il a la même force qu\'un papier si l\'on peut identifier son auteur, et s\'il est établi et conservé dans des conditions qui garantissent son intégrité.', src: 'https://www.legifrance.gouv.fr/codes/texte_lc/LEGITEXT000006070721/', by: 'Légifrance' },
  { id: 'c1379', g: 'Preuve', ref: 'Code civil, article 1379', t: 'La copie fiable', d: 'Une copie fiable a la même force que l\'original. Un décret du 5 décembre 2016 (n° 2016-1673) fixe les conditions pour qu\'elle soit présumée fiable.', src: 'https://affairesjuridiques.aphp.fr/textes/decret-n-2016-1673-du-5-decembre-2016-relatif-a-la-fiabilite-des-copies-et-pris-pour-lapplication-de-larticle-1379-du-code-civil', by: 'Direction des affaires juridiques de l\'AP-HP' },
  { id: 'nis2', g: 'Cybersécurité', ref: 'Directive européenne NIS 2 (UE 2022/2555)', t: 'Obligations des entités régulées', d: 'Des milliers d\'organismes de secteurs précis devront se protéger et signaler leurs incidents importants à l\'ANSSI. La loi française a été adoptée définitivement le 15 décembre 2026 ; sa publication n\'était pas confirmée le 24 décembre 2026. Vérifie l\'état du texte sur Légifrance.', src: 'https://www.senat.fr/travaux-parlementaires/textes-legislatifs/la-loi-en-clair/projet-de-loi-relatif-a-la-resilience-des-infrastructures-critiques-et-au-renforcement-de-la-cybersecurite.html', by: 'Sénat' },
];

// ===================================================================== organismes d'aide
X.ORGS = [
  { id: 'cyber17', n: '17Cyber', who: 'Police, gendarmerie et Cybermalveillance.gouv.fr', r: 'Le guichet d\'assistance en ligne, pour tous. Un diagnostic en quelques questions, des conseils, une orientation.', q: 'Tu es victime et tu ne sais pas par où commencer.', u: '17cyber.gouv.fr' },
  { id: 'plainte', n: 'Commissariat ou gendarmerie', who: 'Ministère de l\'Intérieur', r: 'Reçoit la plainte et la transmet au service enquêteur adapté. On peut aussi écrire au procureur de la République.', q: 'Tu veux qu\'une enquête soit ouverte, ou être indemnisé par l\'assurance.', u: 'sur place' },
  { id: 'cnil', n: 'CNIL', who: 'Autorité de protection des données', r: 'Reçoit les notifications de violation de données personnelles. Elle ne répare pas les serveurs et n\'arrête personne.', q: 'Des données personnelles ont été lues, changées ou perdues.', u: 'cnil.fr' },
  { id: 'csirt', n: 'CSIRT territorial', who: 'Centre de réponse aux incidents, par région', r: 'Aide les PME, les collectivités et les associations de sa région, et les oriente vers des prestataires.', q: 'Ta structure est de taille moyenne et cherche une aide technique proche.', u: 'cert.cyber.gouv.fr' },
  { id: 'anssi', n: 'ANSSI et CERT-FR', who: 'Agence nationale de la sécurité des systèmes d\'information', r: 'Publie alertes et guides. Le CERT-FR aide surtout les organismes d\'importance particulière pour le pays, et certains doivent lui déclarer leurs incidents.', q: 'Tu cherches une alerte officielle sur un logiciel, ou tu travailles pour un opérateur régulé.', u: 'cert.cyber.gouv.fr' },
  { id: 'presta', n: 'Prestataire référencé', who: 'Annuaire de Cybermalveillance.gouv.fr', r: 'Une entreprise qui intervient sur les machines : copie des disques, remise en route.', q: 'Il faut des mains expertes sur place.', u: 'cybermalveillance.gouv.fr' },
  { id: 'pharos', n: 'PHAROS', who: 'Police nationale', r: 'Reçoit le signalement d\'un contenu illicite public : une page, une vidéo, un message.', q: 'Tu tombes sur un contenu illégal en ligne, sans en être victime.', u: 'internet-signalement.gouv.fr' },
  { id: 'enq', n: 'Enquêteurs spécialisés', who: 'OFAC (police), UNCyber (gendarmerie), section J3 du parquet de Paris', r: 'Mènent les enquêtes sur les grandes affaires. On ne les appelle pas : c\'est la plainte qui arrive jusqu\'à eux.', q: 'Tu te demandes qui enquête ensuite.', u: '' },
];

// ===================================================================== archivage
X.DUR = [['', '— Choisir —'], ['0', 'Aucune : supprimer'], ['12', '1 an'], ['36', '3 ans'], ['60', '5 ans'], ['72', '6 ans'], ['120', '10 ans'], ['999', 'Sans limite']];
X.DEP = [['', '— Choisir —'], ['cloture', 'la clôture de l\'exercice comptable'], ['fin', 'la fin du contrat'], ['depart', 'le départ du salarié'], ['livraison', 'la livraison'], ['paie', 'l\'émission du bulletin'], ['enreg', 'l\'enregistrement'], ['rien', 'sans objet']];
X.LIEU = [['', '— Choisir —'], ['partage', 'Dossier partagé de l\'équipe'], ['sauve', 'Sauvegarde de la nuit'], ['coffre', 'Archives à accès restreint'], ['corbeille', 'Suppression']];
X.TXTS = [['', '— Choisir —'], ['com10', 'Code de commerce, L. 123-22'], ['com5', 'Code de commerce, L. 110-4'], ['trav', 'Code du travail, L. 3243-4'], ['reg', 'Code du travail, R. 1221-26'], ['conso', 'Code de la consommation, L. 213-1'], ['fisc', 'Livre des procédures fiscales, L. 102 B'], ['logs', 'Recommandation de la CNIL'], ['rien', 'Aucun texte']];
X.DOCS = [
  { id: 'fact', n: 'Factures des clients et des fournisseurs', ex: 'Facture F-2027-0412, 1 180 €', svc: 'Comptabilité', want: { dur: '120', dep: 'cloture', txt: 'com10', lieu: 'coffre' } },
  { id: 'paie', n: 'Double des bulletins de paie', ex: 'Bulletin de mai 2027, matricule A-0217', svc: 'Ressources humaines', want: { dur: '60', dep: 'paie', txt: 'trav', lieu: 'coffre' } },
  { id: 'contrat', n: 'Contrats avec les prestataires', ex: 'Contrat FlocPro, terminé le 31 mars 2027', svc: 'Achats', want: { dur: '60', dep: 'fin', txt: 'com5', lieu: 'coffre' } },
  { id: 'vente', n: 'Ventes en ligne de 120 € et plus à des particuliers', ex: 'Commande de 3 maillots, 267 €', svc: 'Boutique', want: { dur: '120', dep: 'livraison', txt: 'conso', lieu: 'coffre' } },
  { id: 'regis', n: 'Registre unique du personnel', ex: 'Ligne d\'un salarié parti le 30 avril 2027', svc: 'Ressources humaines', want: { dur: '60', dep: 'depart', txt: 'reg', lieu: 'coffre' } },
  { id: 'logs', n: 'Journaux de connexion des serveurs', ex: 'srv-boutique, 400 lignes par jour', svc: 'Informatique', want: { dur: '12', dep: 'enreg', txt: 'logs', lieu: 'coffre' } },
  { id: 'brouillon', n: 'Brouillons d\'affiches de l\'an dernier', ex: 'affiche-v7-finale-vraiment.png', svc: 'Communication', want: { dur: '0', dep: 'rien', txt: 'rien', lieu: 'corbeille' } },
];
X.docGaps = (L, id) => { const d = X.DOCS.find(x => x.id === id), r = L.arch.rules[id] || {}; return Object.keys(d.want).filter(k => r[k] !== d.want[k]); };
const LOTS = [
  { id: 'A-2019', n: 'Factures 2019', txt: 'Lot factures 2019 ; 3 412 fichiers PDF ; exercice clos le 31/12/2019', fmt: 'PDF/A', etat: 'ok', need: 'garder' },
  { id: 'A-2024', n: 'Bulletins de paie 2024', txt: 'Lot bulletins 2024 ; 4 806 fichiers PDF', fmt: 'PDF/A', etat: 'modifie', need: 'recopier' },
  { id: 'A-2018', n: 'Contrats 2018 à 2024', txt: 'Lot contrats ; 96 fichiers ; contrats terminés en 2024', fmt: 'Format « .wdoc » d\'un logiciel disparu', etat: 'format', need: 'convertir' },
];
X.LOTACT = [['', '— Décider —'], ['garder', 'Rien à faire'], ['recopier', 'Restaurer depuis la seconde copie'], ['convertir', 'Convertir en PDF/A et refaire l\'empreinte'], ['supprimer', 'Supprimer le lot']];
X.GRP = [['tous', 'Tout le personnel'], ['compta', 'Comptabilité'], ['rh', 'Ressources humaines'], ['dir', 'Direction'], ['dsi', 'Administrateurs du coffre'], ['stag', 'Stagiaires']];

// ===================================================================== collecte des traces
const LIGNES = {
  boutique: '19/06/2027 18:02:11 connexion acceptee compte=sarah.l ip=10.10.30.21\n19/06/2027 21:46:02 connexion refusee compte=flocpro ip=198.51.100.77\n19/06/2027 21:46:31 connexion refusee compte=flocpro ip=198.51.100.77\n19/06/2027 21:47:10 connexion acceptee compte=flocpro ip=198.51.100.77\n19/06/2027 21:58:44 export liste=clients lignes=2310 compte=flocpro\n19/06/2027 22:12:09 prix modifies articles=14 ancien=89 nouveau=57 compte=flocpro\n20/06/2027 09:15:40 connexion acceptee compte=lea.m ip=10.10.10.14\n20/06/2027 22:00:03 arret du service boutique compte=flocpro\n20/06/2027 23:30:00 sauvegarde terminee compte=svc-sauve ip=10.10.20.5\n',
  billets: '29/06/2027 17:58:40 connexion acceptee compte=guichet ip=10.10.30.42\n29/06/2027 23:05:12 connexion acceptee compte=guichet ip=203.0.113.200\n29/06/2027 23:40:55 export liste=acheteurs lignes=8400 compte=guichet\n30/06/2027 01:15:20 arret du service billetterie compte=guichet\n30/06/2027 01:20:01 fichier cree LISEZ-MOI.txt compte=guichet\n',
};
X.LIGNES = LIGNES;
// lecture guidée d'un journal : une question, la ligne attendue (repérée par un extrait), l'explication
X.LIRE = {
  boutique: [['Où est la première connexion réussie depuis l\'extérieur ?', 'acceptee compte=flocpro', 'Les adresses en 10. sont celles du réseau interne. 198.51.100.77 vient d\'internet.'], ['Quelle ligne montre la copie de la liste des clients ?', 'export liste=clients', 'Le mot « export », et le nombre de lignes : 2 310.'], ['Quelle ligne explique les maillots à 57 € ?', 'prix modifies', 'Ancien prix 89, nouveau prix 57, quatorze articles.'], ['Quelle ligne marque la fin des ventes ?', 'arret du service', 'Dimanche, 22 h 00 min 03 s. C\'est le début du calcul des ventes perdues.']],
  billets: [['Où est la première connexion venue de l\'extérieur ?', '23:05:12 connexion acceptee', 'La connexion de 17 h 58 vient du guichet, sur le réseau interne. Celle de 23 h 05 vient d\'internet.'], ['Quelle ligne montre la copie des fiches ?', 'export liste=acheteurs', '8 400 lignes d\'un coup, à 23 h 40.'], ['À partir de quand la billetterie est-elle bloquée ?', 'arret du service', 'Mercredi, 1 h 15.'], ['Quelle ligne annonce la demande d\'argent ?', 'fichier cree', 'Le fichier LISEZ-MOI.txt : la rançon.']],
};
X.lines = L => LIGNES[L.inc.k].split('\n').filter(Boolean);
X.lireOK = (L, i) => { const n = L.lire[i]; return n != null && X.lines(L)[n].includes(X.LIRE[L.inc.k][i][1]); };
X.ACTS = [
  { id: 'noter', t: 'Noter la date, l\'heure et ce que tu vois', min: 2, i: 'edit' },
  { id: 'photo', t: 'Photographier l\'écran', min: 3, i: 'eye' },
  { id: 'reseau', t: 'Débrancher le câble réseau', min: 1, i: 'plug' },
  { id: 'ram', t: 'Copier la mémoire vive sur un disque externe', min: 15, i: 'chip' },
  { id: 'journaux', t: 'Exporter les journaux du serveur central', min: 10, i: 'list' },
  { id: 'eteindre', t: 'Éteindre la machine', min: 2, i: 'power' },
  { id: 'image', t: 'Copier le disque entier, avec un bloqueur d\'écriture', min: 90, i: 'disk' },
  { id: 'fouiller', t: 'Ouvrir les fichiers pour chercher l\'intrus', min: 20, i: 'search' },
  { id: 'antivirus', t: 'Lancer un nettoyage antivirus', min: 40, i: 'shield' },
  { id: 'reinstaller', t: 'Réinstaller la machine', min: 60, i: 'trash' },
];
X.SCENES = {
  caisse: { id: 'caisse', pc: 'PC-BOUT-01', where: 'Caisse de la boutique', user: 'compte « boutique »', win: 'TéléVue · session à distance en cours', body: 'Connecté depuis 198.51.100.77. Durée : 11 h 52.', log: 'boutique', start: '2027-06-21 09:30' },
  guichet: { id: 'guichet', pc: 'PC-BILL-02', where: 'Guichet 2 de la billetterie', user: 'compte « guichet »', win: 'LISEZ-MOI.txt', body: 'Vos fichiers sont bloqués. Payez 40 000 € avant samedi pour les récupérer.', log: 'billets', start: '2027-06-30 07:30' },
};
const freshScene = k => ({ k, t: X.SCENES[k].start, on: true, net: true, expo: 0, noted: false, photo: false, ram: 'present', disk: 'intact', central: false, local: 'present', done: [], out: [] });
X.sceneLost = s => [s.ram === 'perdue' && 'la mémoire vive', s.disk === 'altere' && 'l\'état d\'origine du disque', s.disk === 'perdu' && 'le disque', s.local === 'efface' && 'le journal gardé sur le poste'].filter(Boolean);
X.sceneOK = s => !!s && s.noted && s.photo && !s.net && s.ram === 'copiee' && s.disk === 'copie' && s.central && !X.sceneLost(s).length;
const PIECES = {
  photo: s => ({ n: `photo-ecran-${s.pc}.jpg`, kind: 'Photo', txt: `Photo de l'écran de ${s.pc} : ${s.win}. ${s.body}` }),
  ram: s => ({ n: `memoire-${s.pc}.raw`, kind: 'Mémoire vive', txt: `Copie de la mémoire vive de ${s.pc}, 16 Go. Programme actif : ${s.win}` }),
  journaux: s => ({ n: `journal-${s.log}.log`, kind: 'Journal', txt: LIGNES[s.log] }),
  image: s => ({ n: `disque-${s.pc}.img`, kind: 'Image disque', txt: `Image complete du disque de ${s.pc}, 512 Go, bloqueur d'ecriture actif` }),
};

// ===================================================================== coffre
X.HOW = [['', '— Choisir —'], ['photo', 'Photographie sur place'], ['outil', 'Copie avec un outil dédié, sans modifier la source'], ['export', 'Export depuis le serveur de journaux'], ['souvenir', 'Récit de mémoire, écrit après coup']];
const HOW_OK = { Photo: 'photo', 'Mémoire vive': 'outil', Journal: 'export', 'Image disque': 'outil' };
X.piece = (L, id) => L.pieces.find(p => p.id === id);
X.intact = p => sha(p.txt) === p.sum;
// défauts d'une pièce : ce qu'un avocat adverse relèverait en premier
X.pieceIssues = p => {
  const o = [];
  if (!p.origin || words(p.origin) < 2) o.push('L\'origine n\'est pas dite : de quelle machine, de quel service ?');
  if (!p.by) o.push('On ne sait pas qui a recueilli la pièce.');
  if (!p.how) o.push('La méthode de recueil manque.'); else if (HOW_OK[p.kind] && p.how !== HOW_OK[p.kind]) o.push('La méthode indiquée ne correspond pas à ce type de pièce.');
  if (!X.intact(p) && !p.flag) o.push('L\'empreinte ne correspond plus : le contenu a changé depuis le dépôt.');
  let last = p.by; for (const t of p.moves) { if (last && t.from !== last) o.push(`Trou dans le suivi : ${X.who(last)} avait la pièce, et c'est ${X.who(t.from)} qui la remet.`); last = t.to; }
  return o;
};
X.solid = (L, id) => { const p = X.piece(L, id); return !!p && !p.flag && X.intact(p) && !X.pieceIssues(p).length; };
const mkPiece = (L, o) => { const p = Object.assign({ id: 'P-' + p2(++L.seq), origin: '', by: '', how: '', at: L.now, moves: [], checks: 0, copy: false, flag: '' }, o); if (!p.sum) p.sum = sha(p.txt); L.pieces.push(p); return p; };

// ===================================================================== obligations et échéances
X.OBL = [
  { id: 'interne', t: 'Registre interne des violations', who: 'Nora, DPO', txt: 'rgpd33' },
  { id: 'cnil', t: 'Notification à la CNIL', who: 'Nora, DPO', txt: 'rgpd33' },
  { id: 'pers', t: 'Message aux personnes concernées', who: 'Nora et la communication', txt: 'rgpd34' },
  { id: 'plainte', t: 'Dépôt de plainte', who: 'La direction', txt: 'assur' },
  { id: 'assureur', t: 'Déclaration à l\'assureur', who: 'Claire Dubois', txt: 'assur' },
  { id: 'anssi', t: 'Signalement à l\'ANSSI au titre de NIS 2', who: 'Karim', txt: 'nis2' },
];
const OBL_WANT = { interne: ['oui', 'asap'], cnil: ['oui', 'h72'], pers: ['oui', 'asap'], plainte: ['oui', 'h72'], assureur: ['oui', 'j5'], anssi: ['non', ''] };
const OBL_HELP = {
  interne: 'Toute violation de données personnelles s\'inscrit au registre, sans attendre.',
  cnil: 'Des données de clients ont été copiées. Le délai part du moment où Aurora l\'a su, pas du moment de l\'attaque.',
  pers: 'Nora a jugé le risque élevé pour ces personnes. La loi ne donne pas un nombre d\'heures.',
  plainte: 'Claire compte sur l\'assurance : relis la condition de l\'article L. 12-10-1.',
  assureur: 'Le délai est écrit dans le contrat, cité dans le message de Claire.',
  anssi: 'Relis le message de Karim : Aurora fait-elle partie des organismes concernés ?',
};
X.OBL_HELP = OBL_HELP;
X.dues = L => [['', '— Choisir —'], ['i72', `${T.full(T.add(L.inc.start, 4320))} (72 h après l'intrusion)`], ['h72', `${T.full(T.add(L.inc.known, 4320))} (72 h après la découverte)`], ['j5', `${T.long(T.ouvres(L.inc.known, 5))} (cinq jours ouvrés)`], ['asap', 'Dès que possible, sans délai chiffré'], ['mois', 'Dans un mois']];
X.oblOK = (L, id) => { const o = L.obl[id], w = OBL_WANT[id]; return o.a === w[0] && (w[0] === 'non' || o.due === w[1]); };

// ===================================================================== écrits : plainte, note, trace
const hasDate = s => /\b\d{1,2}(er)? (juin|juillet)\b|\b\d{1,2}\/0[67]\b/i.test(s), hasHour = s => /\b\d{1,2} ?(h|:|heures?)/i.test(s);
X.PLAINTE = [
  ['date', 'Une date et une heure', s => hasDate(s) && hasHour(s)],
  ['faits', 'Au moins deux faits observés', s => [/connexion|connect|acces|compte|entr(e|ee|er) /, /copi|export|extrai|liste|fiches/, /prix|modifi/, /arret|bloqu|ne fonctionn|ne repond/, /rancon|reclam|40 ?000/].filter(r => r.test(norm(s))).length >= 2],
  ['prej', 'Le dommage subi', s => /prejudice|perte|perdu|cout|€|euros?|dommage|clients|acheteurs/.test(norm(s))],
  ['preuve', 'Un renvoi aux pièces du coffre', s => /piece|p-\d|coffre|empreinte|journal|image disque|photo/.test(norm(s))],
  ['neutre', 'Aucune accusation : tu décris, l\'enquête désigne', s => words(s) >= 8 && !/(coupable|voleu|escroc|le pirate est|c'est (paul|flocpro|un ancien)|flocpro (a|nous a) |vengeance|j'accuse|surement|certainement|forcement)/.test(norm(s).replace(/compte flocpro a /g, 'compte a '))],
  ['long', 'De 30 à 160 mots', s => words(s) >= 30 && words(s) <= 160],
];
X.NOTE = [
  ['constat', 'Ce qui s\'est passé, avec une date', s => hasDate(s)],
  ['effet', 'Ce que cela nous coûte ou change', s => /clients|acheteurs|vente|€|euros?|arret|billetterie|boutique/.test(norm(s))],
  ['fait', 'Ce qui est déjà fait', s => /(avons|a ete|ont ete|est|sont|j'ai) (\w+ )?(mis|depos|ferm|coup|copi|preserv|debranch|prev|notifi|isol|gard|conserv|chang)/.test(norm(s))],
  ['reste', 'Ce qu\'il reste à décider ou à faire', s => /reste|decid|decision|propos|d'ici|avant (le|jeudi|samedi|mercredi)|il faut|a faire/.test(norm(s))],
  ['clair', 'Aucun jargon : Karim la lira à la direction', s => words(s) >= 8 && !/\b(sha|sha-256|hash|ram|dicp|stad|log|logs|ip)\b/.test(norm(s))],
  ['long', 'De 30 à 130 mots', s => words(s) >= 30 && words(s) <= 130],
];
X.missing = (list, s) => list.filter(c => !c[2](s || '')).map(c => c[0]);
X.traceOK = L => ['fait', 'pourquoi', 'verif'].every(k => words(L.trace[k]) >= 5);

// ===================================================================== contrôle des procédures (indicateurs de B3.4.e)
X.CTRL = [
  { id: 'c1', n: 'Un schéma de segmentation à jour est disponible', why: 'Sans plan des zones du réseau, personne ne sait par où un intrus peut passer.', doc: 'schema', v: 'ecart', q: 'Compare le schéma et la liste des VLAN du commutateur.', acts: ['Ajouter la zone Caméras au schéma, le dater, le ranger dans la documentation', 'Supprimer le VLAN 50 du commutateur, pour coller au schéma', 'Noter « schéma obsolète » dans un ticket, sans date'], a: 0, w: 'Le VLAN 50 (caméras) existe sur le commutateur, pas sur le schéma. Le supprimer couperait les caméras : c\'est le document qui est faux.' },
  { id: 'c2', n: 'Les connexions au réseau sont contrôlées', why: 'Une prise libre dans un hall est une porte ouverte sur la rue.', doc: { t: 'Prises réseau du rez-de-chaussée, relevé du 14 juin', cols: ['Prise', 'Lieu', 'Zone', 'État'], rows: [['RDC-01', 'Accueil, poste de l\'hôtesse', 'Bureautique', 'active'], ['RDC-02', 'Hall, derrière la plante', 'Bureautique', 'active, rien de branché'], ['RDC-03', 'Salle de réunion', 'Invités', 'active']] }, v: 'ecart', q: 'Que pourrait faire un visiteur avec un simple câble ?', acts: ['Déplacer la plante devant une autre prise', 'Couper la prise RDC-02, et vérifier les autres prises libres', 'Passer tout le rez-de-chaussée dans la zone Serveurs'], a: 1, w: 'La prise RDC-02 donne accès à la zone Bureautique depuis le hall. On coupe ce qui ne sert pas.' },
  { id: 'c3', n: 'L\'identité et le secret des échanges sont vérifiés', why: 'Un échange non chiffré se lit en chemin.', doc: { t: 'Échanges avec l\'extérieur', cols: ['Échange', 'Protocole', 'Identification'], rows: [['Boutique et clients', 'HTTPS, certificat valable', 'compte client'], ['Bulletins vers PayNet RH', 'SFTP', 'clé'], ['Factures vers le cabinet comptable', 'FTP', 'mot de passe']] }, v: 'ecart', q: 'Un des trois protocoles envoie tout en clair, mot de passe compris.', acts: ['Changer le mot de passe FTP tous les mois', 'Envoyer les factures la nuit, quand le réseau est calme', 'Remplacer FTP par SFTP avec le cabinet comptable'], a: 2, w: 'FTP ne chiffre rien, tu l\'as vu avec les services du réseau. Changer le mot de passe ne sert à rien s\'il voyage en clair.' },
  { id: 'c4', n: 'L\'administration des serveurs est protégée', why: 'Un compte administrateur volé ouvre tout.', doc: { t: 'Connexions d\'administration, juin 2027', cols: ['Qui', 'Compte', 'Méthode'], rows: [['Quentin', 'adm-ql01, distinct de son compte courant', 'SSH par clé, depuis le réseau interne'], ['Ondalis', 'adm-ondalis, ouvert à la demande', 'SSH par clé, double authentification']] }, v: 'ok', q: 'Comptes nommés, séparés, protégés ?', acts: ['Partager un seul compte administrateur, plus simple à suivre', 'Remplacer les clés par des mots de passe', 'Interdire toute administration à distance'], a: -1, w: 'Un compte par personne, distinct du compte courant, et un accès par clé : rien à reprendre.' },
  { id: 'c5', n: 'Les accès à la salle serveurs et aux comptes suivent les habilitations', why: 'Un départ oublié laisse une clé dehors.', doc: { t: 'Badges de la salle serveurs et contrats, 14 juin', cols: ['Porteur', 'Badge', 'Contrat'], rows: [['Quentin', 'actif', 'en cours'], ['Karim', 'actif', 'en cours'], ['FlocPro (technicien)', 'actif', 'terminé le 31 mars 2027']] }, v: 'ecart', q: 'Rapproche les deux dernières colonnes.', acts: ['Demander à FlocPro de rendre son badge lors de sa prochaine visite', 'Désactiver le badge et le compte de FlocPro, puis revoir les départs chaque mois', 'Changer la serrure de la salle, sans toucher aux badges'], a: 1, w: 'Le contrat est fini, le badge marche encore. Le compte flocpro avait le même défaut : c\'est la cause du week-end.' },
  { id: 'c6', n: 'L\'accès aux données est contrôlé à chaque étape d\'une vente', why: 'Une étape oubliée suffit à contourner toutes les autres.', doc: { t: 'Parcours d\'une commande dans la boutique', cols: ['Étape', 'Contrôle', 'Trace'], rows: [['Panier', 'prix relu dans la base, jamais repris du navigateur', 'oui'], ['Connexion', 'compte client et mot de passe', 'oui'], ['Paiement', 'page de la banque', 'oui'], ['Préparation', 'compte vendeur nommé', 'oui']] }, v: 'ok', q: 'Une étape est-elle sans contrôle ou sans trace ?', acts: ['Supprimer la trace du panier, trop bavarde', 'Demander le mot de passe à chaque page', 'Envoyer la commande par courriel aux vendeurs'], a: -1, w: 'Quatre étapes, quatre contrôles, quatre traces.' },
  { id: 'c7', n: 'Les systèmes sont mis à jour après une alerte de sécurité', why: 'Une faille annoncée est connue de tout le monde, attaquants compris.', doc: { t: 'Suivi des alertes, règle interne : 7 jours au plus', cols: ['Alerte', 'Logiciel', 'Annoncée le', 'Corrigée le'], rows: [['Avis A-118', 'Serveur web', '3 mai', '6 mai'], ['Avis A-131', 'Logiciel de la boutique', '10 mai', 'pas encore'], ['Avis A-140', 'Navigateur', '2 juin', '4 juin']] }, v: 'ecart', q: 'Compte les jours pour chaque ligne, jusqu\'au 21 juin.', acts: ['Attendre la version de septembre, qui contiendra tout', 'Allonger la règle interne à 60 jours', 'Tester puis installer le correctif de la boutique cette semaine, avec retour arrière prévu'], a: 2, w: 'Quarante-deux jours au lieu de sept. Changer la règle ne protège personne.' },
  { id: 'c8', n: 'Les faiblesses connues sont recherchées et suivies', why: 'Chercher soi-même vaut mieux qu\'être trouvé.', doc: { t: 'Recherches de failles, 2027', cols: ['Mois', 'Trouvées', 'Encore ouvertes'], rows: [['Avril', '9', '0'], ['Mai', '6', '0'], ['Juin', '4', '1, planifiée le 24 juin (Quentin)']] }, v: 'ok', q: 'Le contrôle est-il régulier, et chaque faille a-t-elle une suite ?', acts: ['Espacer les recherches : on trouve toujours quelque chose', 'Effacer les rapports, trop inquiétants', 'Recommencer les recherches de zéro'], a: -1, w: 'Un contrôle par mois, et la faille ouverte a une date et un responsable. Conforme ne veut pas dire « zéro faille ».' },
];
X.ctrl = id => X.CTRL.find(c => c.id === id);
X.ctrlOK = (L, id) => { const c = X.ctrl(id), r = L.proc[id]; return !!r && r.v === c.v && (c.v === 'ok' || (+r.a === c.a && r.a !== '' && !!r.who && !!r.due)); };

// ===================================================================== cas d'entraînement à l'épreuve E7
// Organisations inventées, documents originaux. L'apprenant rédige, ouvre le corrigé, puis s'évalue lui-même.
X.CAS = [
  { id: 'e1', org: 'Transports Valfret, 60 salariés', crit: 'B3.4.b', doc: { t: 'Relevé d\'incident, mardi 9 février', cols: ['Heure', 'Événement'], rows: [['05:10', 'Le planning des tournées ne s\'ouvre plus'], ['06:00', '22 camions attendent au dépôt'], ['09:40', 'Un client annule un contrat de 18 000 €'], ['11:15', 'Service rétabli']] }, q: 'Recenser trois conséquences de cet arrêt, dans trois familles différentes, et indiquer le besoin de sécurité qui a cédé.', ind: 'Le planning inaccessible de 5 h 10 à 11 h 15, soit six heures ; les camions immobilisés ; le contrat annulé.', reg: 'Besoin touché : la disponibilité. Familles : organisation (tournées bloquées), économique (contrat de 18 000 €), image (un client perd confiance). Une pénalité prévue au contrat serait juridique.', con: 'Proposer une copie du planning consultable hors connexion, imprimée ou enregistrée chaque soir.', pie: 'Écrire « l\'entreprise a perdu de l\'argent » sans citer le montant, ou parler de confidentialité alors que rien n\'a été lu.' },
  { id: 'e2', org: 'Coopérative des Trois Vallées, 140 adhérents', crit: 'B3.4.a', doc: { t: 'Extrait de l\'inventaire des comptes', cols: ['Compte', 'Titulaire', 'Dernière connexion', 'Droits'], rows: [['adm-coop', 'partagé par 4 personnes', 'hier', 'tous'], ['m.renaud', 'M. Renaud, parti en 2024', 'samedi, 23:12', 'comptabilité'], ['silo-capteur', 'sonde de température', 'il y a 1 min', 'lecture seule']] }, q: 'Caractériser le risque le plus urgent : source, faiblesse, dégât. Justifier le choix.', ind: 'Le compte m.renaud s\'est connecté samedi à 23 h 12, alors que son titulaire est parti en 2024.', reg: 'Source : une personne non identifiée qui utilise cet accès. Faiblesse : un compte jamais fermé. Dégât : lecture ou modification de la comptabilité. Vraisemblance maximale, puisque cela semble déjà arriver.', con: 'Désactiver le compte tout de suite, garder les journaux de samedi, puis traiter le compte partagé adm-coop, qui empêche de savoir qui agit.', pie: 'Accuser M. Renaud. Ou choisir le compte partagé en premier : il est mal réglé, mais rien ne montre qu\'on s\'en sert contre la coopérative.' },
  { id: 'e3', org: 'École de musique municipale, 900 élèves', crit: 'B3.4.d', doc: { t: 'Fiche de la pièce n° 3', cols: ['Champ', 'Valeur'], rows: [['Nature', 'clé USB trouvée au secrétariat'], ['Recueillie par', '(vide)'], ['Empreinte au dépôt', '(vide)'], ['Suivi', 'lundi : secrétariat ; mercredi : service informatique']] }, q: 'Relever les faiblesses de cette pièce et proposer les corrections encore possibles.', ind: 'La personne et l\'empreinte manquent. Entre lundi et mercredi, personne ne sait où était la clé.', reg: 'Une pièce solide a une origine, une personne, une date, une méthode, une empreinte et un suivi continu. Ici, on ne peut plus montrer que le contenu n\'a pas changé avant mercredi.', con: 'Interroger le secrétariat et écrire ce qu\'il a constaté, avec la mention « ajouté après coup ». Copier la clé avec un bloqueur d\'écriture, calculer l\'empreinte maintenant, travailler sur la copie.', pie: 'Inventer une empreinte « du lundi », ou remplir le nom de mémoire sans le signaler.' },
  { id: 'e4', org: 'Atelier Lumen, architectes, 12 salariés', crit: 'B3.4.c', doc: { t: 'Règle interne de conservation', cols: ['Document', 'Durée', 'Endroit'], rows: [['Factures', '5 ans après leur date', 'dossier partagé'], ['Double des bulletins de paie', '5 ans', 'archives, accès restreint'], ['CV des candidats refusés', 'sans limite', 'dossier partagé']] }, q: 'Contrôler ces trois règles et corriger celles qui ne sont pas conformes.', ind: 'Factures : cinq ans, à partir de leur date, dans un dossier que chacun peut modifier. CV : sans limite.', reg: 'Factures : dix ans à partir de la clôture de l\'exercice (code de commerce, L. 123-22). Bulletins : cinq ans, conforme (code du travail, L. 3243-4). CV : le RGPD interdit une durée illimitée ; le repère de la CNIL est de deux ans après le dernier contact.', con: 'Passer les factures à dix ans, dans l\'archive à accès restreint, avec une empreinte. Fixer deux ans au plus pour les CV, et réserver leur accès.', pie: 'Corriger la durée et oublier l\'endroit : une facture modifiable ne prouve pas grand-chose.' },
  { id: 'e5', org: 'Club nautique du Lac Bleu, 6 salariés', crit: 'B3.4.e', doc: { t: 'Contrôle interne, avril', cols: ['Point', 'Constat'], rows: [['Schéma du réseau', 'daté de ce mois-ci, complet'], ['Wi-Fi des visiteurs', 'même zone que les postes de la comptabilité'], ['Mises à jour', 'faites le lendemain de chaque alerte']] }, q: 'Identifier l\'écart, expliquer le danger en une phrase, proposer une action vérifiable.', ind: 'Le Wi-Fi des visiteurs partage la zone de la comptabilité.', reg: 'La segmentation sépare les usages. Ici, n\'importe quel visiteur atteint les postes de la comptabilité.', con: 'Créer un VLAN pour les visiteurs, limité à internet. Vérifier depuis un téléphone de visiteur que les postes ne répondent plus. Nommer un responsable et fixer une date.', pie: 'Proposer seulement de changer le mot de passe du Wi-Fi : les visiteurs le recevront aussi. Ou oublier de dire comment on vérifiera.' },
  { id: 'e6', org: 'Résidence des Pins, maison de retraite, 80 résidents', crit: 'B3.4.b', doc: { t: 'Témoignage de l\'infirmière, dimanche 14 mars', cols: ['Heure', 'Ce qui s\'est passé'], rows: [['08:00', 'Le logiciel affiche une dose de 50 mg pour M. L., au lieu de 5 mg'], ['08:05', 'Je connais M. L. : je vérifie sur l\'ordonnance papier, et je donne 5 mg'], ['08:40', 'Trois autres doses sont fausses'], ['09:00', 'Le journal montre des modifications à 3 h 12, avec un compte de l\'accueil']] }, q: 'Identifier le besoin de sécurité rompu, la conséquence possible la plus grave, et la première mesure à prendre.', ind: 'Quatre doses fausses, modifiées à 3 h 12 par un compte qui n\'a aucune raison de toucher aux traitements.', reg: 'L\'intégrité a cédé. Conséquence la plus grave : la santé, voire la vie, des résidents. C\'est une gravité maximale, même si personne n\'a été blessé cette fois.', con: 'Revenir aux ordonnances papier pour tous les résidents, tout de suite. Bloquer le compte de l\'accueil, garder les journaux, puis retirer à ce compte le droit de modifier les traitements.', pie: 'Répondre « confidentialité » par réflexe, parce qu\'il s\'agit de santé. Ou commencer par l\'enquête, avant de protéger les résidents.' },
  { id: 'e7', org: 'Imprimerie Caractère, 30 salariés', crit: 'B3.4.e', doc: { t: 'Chronologie écrite par le gérant', cols: ['Quand', 'Quoi'], rows: [['Vendredi 5 mars, 18:20', 'Une salariée signale des fichiers bloqués et une demande de rançon'], ['Samedi 6 mars, 10:00', 'Constat : le fichier du personnel et celui des clients ont été copiés'], ['Lundi 8 mars, 9:00', 'J\'appelle l\'assureur, contrat « cyber »'], ['Mercredi 10 mars', 'Je porterai plainte et je préviendrai la CNIL']] }, q: 'Vérifier le respect des délais, et dire ce que le gérant doit faire lundi matin.', ind: 'Découverte vendredi 5 mars à 18 h 20. Plainte et CNIL prévues mercredi 10.', reg: 'Plainte : 72 heures après avoir eu connaissance de l\'atteinte, donc lundi 8 mars à 18 h 20 (code des assurances, L. 12-10-1). CNIL : 72 heures après avoir eu connaissance de la violation des données, constatée samedi à 10 h, donc mardi 9 mars à 10 h (RGPD, article 33). Par prudence, on retient la date la plus proche.', con: 'Déposer plainte lundi avant 18 h 20, et envoyer le même jour une notification initiale à la CNIL, à compléter plus tard. Prévenir les personnes si le risque est élevé.', pie: 'Compter en jours ouvrés, ou croire que l\'appel à l\'assureur vaut plainte.' },
];
X.CASG = [['ind', 'J\'ai cité l\'indice du document'], ['reg', 'J\'ai donné la règle ou le besoin touché'], ['con', 'J\'ai proposé une action précise']];

// ===================================================================== messages
const M = (id, from, sub, body, at) => ({ id, from, sub, body, at, read: false });
const MSG = {
  debut: M('debut', 'sarah', 'La boutique est bizarre', ['Bonjour,', 'Le site était arrêté ce matin. Et quand je regarde les commandes du week-end, les maillots sont partis à 57 € au lieu de 89 €. Je n\'ai rien changé.', 'Il y a aussi une fenêtre que je ne connais pas sur la caisse. Je n\'ai touché à rien.', 'Sarah'], '2027-06-21 08:10'),
  karim: M('karim', 'karim', 'On fait les choses dans l\'ordre', ['Merci à tous. Quentin s\'occupe du serveur. Toi, tu tiens le dossier.', 'Je veux savoir trois choses : ce que l\'on risque, ce que la loi nous demande, et ce que l\'on peut prouver.', 'Pour NIS 2, j\'ai vérifié avec notre juriste : un club comme le nôtre ne figure pas parmi les organismes concernés. Je refais le point quand le texte français paraît.', 'Karim'], '2027-06-21 09:05'),
  nora: M('nora', 'nora', 'Mon avis sur la copie de la liste', ['La liste copiée contient les noms, adresses, téléphones et commandes de 2 310 clients. De faux messages circulent déjà.', 'Pour moi, le risque est <b>élevé</b> pour ces personnes. On inscrit, on notifie, et on les prévient.', 'Nora'], '2027-06-21 09:40'),
  claire: M('claire', 'claire', 'Ce que dit notre assurance', ['Nous avons un contrat « risque cyber ». Je compte demander une indemnisation.', 'Le contrat dit : « L\'assuré déclare le sinistre dans les cinq jours ouvrés après en avoir eu connaissance. » Et la loi ajoute une condition sur la plainte, regarde dans les textes.', 'Claire'], '2027-06-21 09:50'),
  billets: M('billets', 'lucas', 'Plus rien ne marche au guichet', ['Il est 7 h 20 et la billetterie est bloquée. Un texte à l\'écran réclame de l\'argent.', 'J\'ai laissé l\'ordinateur allumé, comme tu nous l\'avais appris la semaine dernière. Personne n\'y touche.', 'Lucas'], '2027-06-30 07:20'),
  boss: M('boss', 'karim', 'Même méthode, sans filet', ['La direction se réunit à midi. Tu connais le chemin : préserver, peser, qualifier, respecter les délais, écrire.', 'Je signerai la plainte si elle ne contient que des faits. NIS 2 : la réponse n\'a pas changé, nous ne sommes pas concernés.', 'Karim'], '2027-06-30 07:45'),
  nora2: M('nora2', 'nora', 'Les 8 400 fiches', ['Noms, téléphones, places occupées dans le stade, et dates des matchs : on sait quand ces gens ne sont pas chez eux. Risque <b>élevé</b>.', 'Nora'], '2027-06-30 08:05'),
  claire2: M('claire2', 'claire', 'Assurance, le retour', ['Même contrat, même règle : déclaration dans les cinq jours ouvrés. Et je demanderai une indemnisation.', 'Claire'], '2027-06-30 08:10'),
};

// ===================================================================== état d'une mission
const blankRisk = id => ({ id, src: '', vuln: '', crit: [], g: 0, v: 0, treat: '', meas: [], owner: '' });
const INC = {
  boutique: { k: 'boutique', n: 'Incident de la boutique', start: '2027-06-19 21:47', known: '2027-06-21 08:10' },
  billets: { k: 'billets', n: 'Incident de la billetterie', start: '2027-06-29 23:05', known: '2027-06-30 07:20' },
};
X.solveRisk = (r, over) => { const w = RISKS[r.id].want; Object.assign(r, { src: w.src[0], vuln: w.vuln[0], crit: w.crit[0].slice(), g: w.g[0], v: w.v[0], treat: w.treat[0], owner: 'quentin' }, over || {}); };
X.createLab = spec => {
  const o = (spec && spec.init) || {}, inc = clone(INC[o.inc || 'boutique']);
  const L = {
    id: (spec && spec.id) || '', now: o.now || (inc.k === 'billets' ? '2027-06-30 08:15' : '2027-06-21 10:00'), inc,
    need: {}, risks: (o.risks || ['R1', 'R2', 'R3', 'R4', 'R5']).map(blankRisk), cons: {}, cost: {}, qualif: {},
    arch: { rules: {}, lots: LOTS.map(l => ({ id: l.id, sum: sha(l.txt), txt: l.etat === 'modifie' ? l.txt + ' ; 1 fichier remplace' : l.txt, fmt: l.fmt, check: null, act: '' })), acl: ['tous', 'dsi'] },
    scene: freshScene(o.scene || (inc.k === 'billets' ? 'guichet' : 'caisse')), bac: [], pieces: [], seq: 0, vault: ['tous', 'dsi'],
    obl: {}, lire: {}, cas: {}, plainte: { txt: '', ids: [], to: '', sent: null }, note: { txt: '', sent: null }, trace: { fait: '', pourquoi: '', verif: '' }, proc: {},
    msgs: (o.msgs || ['debut', 'karim', 'nora', 'claire']).map(k => clone(MSG[k])), log: [], seen: {}, ui: {},
  };
  for (const x of X.OBL) L.obl[x.id] = { a: '', due: '', done: null };
  for (const id of o.solved || []) X.solveRisk(X.risk(L, id), { meas: X.MEAS.filter(m => m.vs.includes(RISKS[id].want.vuln[0])).slice(0, 1).map(m => m.id) });
  if (o.old) { // coffre déjà entamé : une pièce saine, une pièce retouchée, un suivi troué
    mkPiece(L, { n: 'capture-prix-boutique.png', kind: 'Photo', txt: 'Photo de la page des maillots : 57 euros, lundi 21 juin 2027 08:20', origin: 'Écran de Sarah, bureau de la boutique', by: 'lea', how: 'photo', at: '2027-06-21 08:20' });
    const j = mkPiece(L, { n: 'journal-acces-boutique.txt', kind: 'Journal', txt: LIGNES.boutique, origin: 'Serveur srv-journaux, dossier boutique', by: 'hugo', how: 'export', at: '2027-06-21 08:45' });
    j.txt = LIGNES.boutique.replace('flocpro ip=198.51.100.77\n19/06/2027 21:58', 'flocpro ip=198.51.100.77   <-- ICI !!!\n19/06/2027 21:58');
    const c = mkPiece(L, { n: 'faux-courriel-livraison.eml', kind: 'Courriel', txt: 'From: livraison@boutique-aurora.example\nSubject: Votre colis attend\nReglez 3 EUR de frais', origin: 'Boîte d\'une cliente, transmis à Léa', by: 'lea', how: 'outil', at: '2027-06-21 09:00' });
    c.moves = [{ at: '2027-06-21 09:10', from: 'hugo', to: 'me', why: 'Pour le dossier' }];
  }
  if (o.ready) for (const k of ['photo', 'ram', 'image', 'journaux']) { const s = X.SCENES[L.scene.k], b = PIECES[k](s); mkPiece(L, Object.assign(b, { origin: k === 'journaux' ? 'Serveur srv-journaux, export du matin' : `${s.pc}, ${s.where.toLowerCase()}`, by: k === 'journaux' ? 'quentin' : 'me', how: HOW_OK[b.kind] })); }
  return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, s) => { const L = typeof s === 'string' ? JSON.parse(s) : clone(s); const F = X.createLab(spec); for (const k of Object.keys(F)) if (L[k] === undefined) L[k] = F[k]; return L; };

// ===================================================================== actions
const log = (L, m) => { L.log.unshift({ t: L.now, m }); if (L.log.length > 120) L.log.pop(); };
const inList = (list, v) => list.some(x => String(x[0]) === String(v));
const A = X.A = {
  see: (L, k) => { L.seen[k] = true; },
  read: (L, id) => { const m = L.msgs.find(x => x.id === id); if (m) m.read = true; },
  need: (L, { s, k, v }) => { if (!X.svc(s) || !X.CRIT[k]) err('Service ou critère inconnu.'); (L.need[s] = L.need[s] || {})[k] = +v; delete L.seen['need-' + s]; },
  needCheck: (L, s) => { const b = X.dicpBad(L, s); log(L, `Relecture des besoins : ${X.svc(s).name}, ${b.length ? b.length + ' à revoir' : 'conforme'}`); L.seen['need-' + s] = b.length ? 'ko' : 'ok'; return b; },
  risk: (L, { id, k, v }) => { const r = X.risk(L, id); if (!r) err('Risque inconnu.'); if (k === 'g' || k === 'v') r[k] = +v; else if (k === 'crit' || k === 'meas') r[k] = r[k].includes(v) ? r[k].filter(x => x !== v) : r[k].concat(v); else r[k] = v; delete L.seen['risk-' + id]; },
  riskCheck: (L, id) => { const r = X.risk(L, id), g = X.riskGaps(r); L.seen['risk-' + id] = g.length ? 'ko' : 'ok'; log(L, `Relecture du risque ${id} : ${g.length ? g.length + ' point(s) à revoir' : 'validé'}`); return g; },
  cons: (L, { id, k, v }) => { const c = (L.cons[id] = L.cons[id] || {}); c[k] = v; },
  cost: (L, { id, v }) => { const s = String(v).replace(/[\s  €]/g, '').replace(',', '.'); if (s === '') { delete L.cost[id]; return; } if (!/^\d+(\.\d+)?$/.test(s)) err('Écris un montant en chiffres, par exemple 1620.'); L.cost[id] = +s; },
  qualif: (L, { id, v }) => { L.qualif[id] = v; },
  rule: (L, { id, k, v }) => { const r = (L.arch.rules[id] = L.arch.rules[id] || {}); r[k] = v; if (k === 'dur' && v === '0') Object.assign(r, { dep: 'rien', txt: 'rien', lieu: 'corbeille' }); },
  acl: (L, { where, g }) => { const box = where === 'vault' ? L : L.arch, key = where === 'vault' ? 'vault' : 'acl'; if (g === 'dsi') err('Les administrateurs du coffre gardent l\'accès : sans eux, plus personne ne peut l\'entretenir.'); box[key] = box[key].includes(g) ? box[key].filter(x => x !== g) : box[key].concat(g); log(L, `Accès ${where === 'vault' ? 'au coffre de preuves' : 'aux archives'} modifié`); },
  lotCheck: (L, id) => { const l = L.arch.lots.find(x => x.id === id); l.check = { sum: sha(l.txt) === l.sum, fmt: /PDF/.test(l.fmt), t: L.now }; log(L, `Contrôle du lot ${id} : empreinte ${l.check.sum ? 'identique' : 'DIFFÉRENTE'}, format ${l.check.fmt ? 'lisible' : 'ILLISIBLE'}`); },
  lot: (L, { id, v }) => { const l = L.arch.lots.find(x => x.id === id), d = LOTS.find(x => x.id === id); if (v && !l.check) err('Contrôle d\'abord le lot : on ne décide pas sans avoir regardé.'); if (v === 'supprimer') err(`Le délai de conservation du lot ${id} n'est pas terminé : le supprimer serait une faute.`); l.act = v; if (v === 'recopier' && d.need === 'recopier') { l.txt = d.txt; l.check = { sum: true, fmt: true, t: L.now }; } if (v === 'convertir' && d.need === 'convertir') { l.fmt = 'PDF/A'; l.txt = d.txt + ' ; converti en PDF/A'; l.sum = sha(l.txt); l.check = { sum: true, fmt: true, t: L.now }; } if (v) log(L, `Décision pour le lot ${id} : ${X.LOTACT.find(a => a[0] === v)[1]}`); },
  scene: (L, act) => {
    const s = L.scene, S = X.SCENES[s.k], d = X.ACTS.find(a => a.id === act); if (!d) err('Geste inconnu.');
    if (act === 'ram' && !s.on) err('La machine est éteinte : sa mémoire vive est déjà vide.');
    if (act === 'ram' && s.ram === 'copiee') err('La mémoire est déjà copiée.');
    if (act === 'photo' && !s.on) err('L\'écran est noir : il n\'y a plus rien à photographier.');
    if (act === 'image' && s.on) err('Le disque travaille encore. On le copie machine éteinte, une fois la mémoire vive mise à l\'abri.');
    if (act === 'image' && s.disk === 'copie') err('Le disque est déjà copié.');
    if (act === 'eteindre' && !s.on) err('Elle est déjà éteinte.');
    if (act === 'reseau' && !s.net) err('Le câble est déjà débranché.');
    if (['fouiller', 'antivirus', 'reinstaller'].includes(act) && !s.on) err('La machine est éteinte. Bonne nouvelle : elle ne changera plus.');
    if (s.done.includes(act) && ['noter', 'photo', 'journaux'].includes(act)) err('C\'est déjà fait.');
    s.t = T.add(s.t, d.min); s.done.push(act); const say = (m, k = '') => s.out.push({ t: s.t, m, k });
    if (s.net && act !== 'reseau') s.expo += d.min;
    if (act === 'noter') { s.noted = true; say(`Noté : ${T.court(X.SCENES[s.k].start)}, ${S.pc}, ${S.user}, fenêtre « ${S.win} ». Horloge du poste comparée à celle du téléphone : 2 minutes de retard.`, 'ok'); }
    if (act === 'photo') { s.photo = true; say('Photo prise. On y lit la fenêtre, l\'adresse et l\'heure.', 'ok'); }
    if (act === 'reseau') { s.net = false; say('Câble débranché. L\'intrus n\'a plus la main ; la machine reste allumée.', 'ok'); }
    if (act === 'ram') { s.ram = 'copiee'; say('Mémoire vive copiée : 16 Go. Elle contient les programmes actifs et les connexions en cours.', 'ok'); }
    if (act === 'journaux') { s.central = true; say('Journal exporté depuis srv-journaux. L\'intrus n\'a pas pu y toucher : il n\'a pas de compte sur ce serveur.', 'ok'); }
    if (act === 'eteindre') { s.on = false; if (s.ram === 'present') { s.ram = 'perdue'; say('Machine éteinte. La mémoire vive s\'est vidée : ce qu\'elle contenait est perdu.', 'ko'); } else say('Machine éteinte. La mémoire était déjà à l\'abri.', 'ok'); }
    if (act === 'image') { if (s.disk === 'intact') { s.disk = 'copie'; say('Disque copié en entier, fichiers effacés compris. Le bloqueur a empêché toute écriture sur l\'original.', 'ok'); } else say('Copie faite, mais le disque avait déjà été modifié : l\'état d\'origine n\'existe plus.', 'ko'); }
    if (act === 'fouiller') { if (s.disk === 'intact') s.disk = 'altere'; say('Chaque fichier ouvert a reçu une nouvelle date d\'accès. On ne sait plus ce que l\'intrus avait consulté.', 'ko'); }
    if (act === 'antivirus') { s.disk = 'altere'; say('L\'antivirus a supprimé le programme suspect. La machine est plus propre, et la preuve a disparu.', 'ko'); }
    if (act === 'reinstaller') { s.disk = 'perdu'; if (s.ram === 'present') s.ram = 'perdue'; s.local = 'efface'; say('Machine neuve. Et plus aucune trace.', 'ko'); }
    if (s.net && s.expo > 12 && s.local === 'present') { s.local = 'efface'; say('L\'intrus, encore connecté, vient d\'effacer le journal gardé sur le poste.', 'ko'); }
    if (PIECES[act]) L.bac.push(Object.assign(PIECES[act](S), { k: act }));
    L.now = T.n(s.t) > T.n(L.now) ? s.t : L.now; log(L, `${S.pc} : ${d.t.toLowerCase()}`);
  },
  sceneReset: L => { L.scene = freshScene(L.scene.k); L.bac = []; L.pieces = L.pieces.filter(p => !p.k); },
  deposit: (L, f) => {
    const b = L.bac[+f.i]; if (!b) err('Choisis l\'élément à déposer.');
    if (words(f.origin) < 2) err('Dis d\'où vient la pièce : la machine et le lieu, en deux mots au moins.');
    if (!f.by) err('Indique qui a recueilli la pièce.'); if (!f.how) err('Indique la méthode de recueil.');
    const p = mkPiece(L, Object.assign({}, b, { origin: f.origin.trim(), by: f.by, how: f.how })); L.bac.splice(+f.i, 1); log(L, `Dépôt de ${p.id}, ${p.n}`); return p.id;
  },
  fix: (L, { id, origin, by, how }) => { const p = X.piece(L, id); if (p.moves.length) err('La pièce a déjà changé de mains : on n\'écrit plus sa fiche, on ajoute une observation.'); Object.assign(p, { origin: origin == null ? p.origin : origin, by: by || p.by, how: how || p.how }); log(L, `Fiche de ${id} complétée`); },
  verify: (L, id) => { const p = X.piece(L, id); p.checks++; const ok = X.intact(p); log(L, `Vérification de ${id} : ${ok ? 'empreinte identique' : 'EMPREINTE DIFFÉRENTE'}`); return ok; },
  flag: (L, { id, txt }) => { const p = X.piece(L, id); if (!p.checks) err('Vérifie d\'abord l\'empreinte : une anomalie se constate.'); if (words(txt) < 5) err('Décris l\'anomalie en une phrase (5 mots au moins).'); p.flag = txt.trim(); log(L, `Anomalie notée sur ${id}`); },
  recollect: (L, id) => { const p = X.piece(L, id); if (p.kind !== 'Journal') err('Cette pièce n\'a pas d\'autre exemplaire à la source.'); if (!p.flag) err('Note d\'abord l\'anomalie sur la pièce actuelle : elle reste au coffre, avec son histoire.'); const q = mkPiece(L, { n: p.n.replace('.txt', '-nouvel-export.txt'), kind: 'Journal', txt: LIGNES[L.inc.k], origin: 'Serveur srv-journaux, second export', by: 'me', how: 'export' }); log(L, `Nouvel export depuis srv-journaux : ${q.id}`); return q.id; },
  copy: (L, id) => { const p = X.piece(L, id); if (p.copy) err('Une copie de travail existe déjà.'); p.copy = true; log(L, `Copie de travail de ${id} créée`); },
  move: (L, { id, to, why }) => { const p = X.piece(L, id); if (!to) err('À qui remets-tu la pièce ?'); if (words(why) < 2) err('Indique la raison, en deux mots au moins.'); const from = p.moves.length ? p.moves[p.moves.length - 1].to : p.by; if (from === to) err(`${X.who(to)} a déjà cette pièce.`); p.moves.push({ at: L.now, from, to, why: why.trim() }); log(L, `${p.id} remise à ${X.who(to)}`); },
  gap: (L, { id, txt }) => { const p = X.piece(L, id); if (words(txt) < 4) err('Explique qui a remis la pièce à qui, en une phrase.'); const i = p.moves.findIndex((m, k) => m.from !== (k ? p.moves[k - 1].to : p.by)); if (i < 0) err('Le suivi de cette pièce est complet.'); p.moves.splice(i, 0, { at: p.moves[i].at, from: i ? p.moves[i - 1].to : p.by, to: p.moves[i].from, why: `Remise retrouvée après coup : ${txt.trim()}`, late: true }); log(L, `Suivi de ${id} complété après coup, mention conservée`); },
  del: () => err('Le coffre ne supprime rien. Une pièce abîmée reste, avec son anomalie notée : la faire disparaître te rendrait suspect.'),
  obl: (L, { id, k, v }) => { const o = L.obl[id]; o[k] = v; if (k === 'a' && v !== 'oui') { o.due = ''; o.done = null; } },
  oblDone: (L, id) => { if (!X.oblOK(L, id)) err(OBL_HELP[id]); L.obl[id].done = L.now; log(L, `Transmis au responsable : ${X.OBL.find(o => o.id === id).t}`); },
  plaintePiece: (L, id) => { const a = L.plainte.ids; L.plainte.ids = a.includes(id) ? a.filter(x => x !== id) : a.concat(id); },
  plainteTo: (L, v) => { L.plainte.to = v; },
  plainte: (L, txt) => {
    L.plainte.txt = txt; const m = X.missing(X.PLAINTE, txt); if (m.length) err('Il manque : ' + X.PLAINTE.filter(c => m.includes(c[0])).map(c => c[1].toLowerCase()).join(' ; ') + '.');
    if (L.plainte.to !== 'pg') err('À qui remet-on une plainte ? La CNIL et le prestataire n\'ouvrent pas d\'enquête.');
    if (!L.plainte.ids.length) err('Joins au moins une pièce du coffre.'); const bad = L.plainte.ids.filter(id => !X.solid(L, id)); if (bad.length) err(`Pièce fragile : ${bad.join(', ')}. Ouvre sa fiche au coffre pour voir ce qui cloche.`);
    L.plainte.sent = L.now; log(L, 'Projet de plainte transmis à la direction pour signature');
  },
  note: (L, txt) => { L.note.txt = txt; const m = X.missing(X.NOTE, txt); if (m.length) err('À revoir : ' + X.NOTE.filter(c => m.includes(c[0])).map(c => c[1].toLowerCase()).join(' ; ') + '.'); L.note.sent = L.now; log(L, 'Note envoyée à Karim'); },
  lire: (L, { i, n }) => { L.lire[i] = n; if (X.lireOK(L, i)) log(L, `Journal lu : ${X.LIRE[L.inc.k][i][0]}`); },
  cas: (L, { id, k, v }) => { const c = (L.cas[id] = L.cas[id] || { txt: '', open: false, note: {} }); if (k === 'txt') c.txt = v; else if (k === 'open') { if (words(c.txt) < 12) err('Écris d\'abord ta réponse, même imparfaite (12 mots au moins). Le corrigé t\'apprendra bien plus après.'); c.open = true; } else c.note[k] = v; },
  trace: (L, { k, v }) => { L.trace[k] = v; },
  proc: (L, { id, k, v }) => { const r = (L.proc[id] = L.proc[id] || { v: '', a: '', who: '', due: '' }); r[k] = v; if (k === 'v' && v === 'ok') Object.assign(r, { a: '', who: '', due: '' }); delete L.seen['ctrl-' + id]; },
  procCheck: (L, id) => { const ok = X.ctrlOK(L, id); L.seen['ctrl-' + id] = ok ? 'ok' : 'ko'; log(L, `Relecture du contrôle ${id.slice(1)} : ${ok ? 'validé' : 'à revoir'}`); return ok; },
};
X.act = (L, op, a) => { if (!A[op]) err('Action inconnue : ' + op); return A[op](L, a); };

// ===================================================================== tableau de bord et recherche
X.todo = L => {
  const o = [], add = (c, t, app, go) => { if (c) o.push({ t, app, go }); };
  const unread = L.msgs.filter(m => !m.read).length; add(unread, `${unread} message${unread > 1 ? 's' : ''} à lire`, 'rq', 'messages');
  const crit = L.risks.filter(r => r.g && r.v && X.resid(r).lvl >= 3).length; add(crit, `${crit} risque${crit > 1 ? 's' : ''} critique${crit > 1 ? 's' : ''} sans protection suffisante`, 'rq', 'matrice');
  add(L.vault.includes('tous'), 'Le coffre de preuves est ouvert à tout le personnel', 'cp', 'acces'); add(L.bac.length, `${L.bac.length} élément(s) recueilli(s), pas encore au coffre`, 'cp', 'depot');
  const bad = L.pieces.filter(p => !p.flag && X.pieceIssues(p).length).length; add(bad, `${bad} pièce(s) fragile(s) au coffre`, 'cp', 'coffre');
  return o;
};
X.left = (L, k) => { const o = L.obl[k]; if (o.a !== 'oui' || o.due !== 'h72' || o.done) return null; return T.n(T.add(L.inc.known, 4320)) - T.n(L.now); };
X.search = (L, q, app) => {
  const s = norm(q), hit = t => norm(t).includes(s), out = [];
  if (app === 'rq') { for (const r of L.risks) if (hit(RISKS[r.id].name + r.id)) out.push(['Risque', RISKS[r.id].name, 'risques/' + r.id]); for (const x of X.TEXTES) if (hit(x.ref + x.t + x.d)) out.push(['Texte', x.ref + ' · ' + x.t, 'textes/' + x.id]); for (const g of X.ORGS) if (hit(g.n + g.r)) out.push(['Qui appeler', g.n, 'aide']); for (const c of X.CTRL) if (hit(c.n)) out.push(['Contrôle', c.n, 'proc/' + c.id]); }
  else for (const p of L.pieces) if (hit(p.n + p.id + p.kind)) out.push(['Pièce', `${p.id} · ${p.n}`, 'coffre/' + p.id]);
  return out.slice(0, 9);
};
X.LOTS = LOTS;
X.api = { X, act: X.act };
})(typeof window !== 'undefined' ? window : globalThis);

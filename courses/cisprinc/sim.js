/* Uptime · Principes et modèles (certification CISSP, 3.1 à 3.4 et 3.10) — modèle sans DOM.
   Sommaire :
   1. utilitaires et SHA-256 ;
   2. X.M, le « moniteur de référence » : étiquettes, règles de Bell-LaPadula, de Biba et de Brewer-Nash, lecture et écriture
      simulées, voyage de l'information, recherche de toutes les fuites possibles. Il ne connaît ni les missions ni l'interface,
      pour pouvoir être recopié par un autre cours (cisautor) ;
   3. données des missions : relevés, plan, budget, démarrage mesuré, cycle de vie ;
   4. calculs, opérations (X.act) et états de départ.
   L'état L est du JSON pur. Une erreur d'usage lève une exception dont le message s'affiche tel quel. */
(function (G) {
'use strict';
const X = G.CIPR = {};

// ===================================================================== 1. utilitaires
const err = X.err = m => { const e = new Error(m); e.use = true; throw e; };
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = n => String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const eur = n => num(n) + ' €';
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const long = s => { const [y, m, d] = s.split('-').map(Number); return `${JOURS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${y}`; };
// ajoute n jours ouvrés (du lundi au vendredi) à une date
const work = (s, n) => { const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d)); while (n > 0) { t.setUTCDate(t.getUTCDate() + 1); if (t.getUTCDay() % 6) n--; } return t.toISOString().slice(0, 10); };
// SHA-256 (FIPS 180-4) : les empreintes du démarrage mesuré sont de vraies empreintes
const sha256 = msg => {
  const K = [], H = []; let p = 2;
  const frac = x => ((x - Math.floor(x)) * 4294967296) | 0;
  while (K.length < 64) { let ok = true; for (let q = 2; q * q <= p; q++) if (p % q === 0) { ok = false; break; } if (ok) { if (H.length < 8) H.push(frac(Math.pow(p, 1 / 2))); K.push(frac(Math.pow(p, 1 / 3))); } p++; }
  const b = Array.from(unescape(encodeURIComponent(msg)), c => c.charCodeAt(0)), L = b.length * 8; b.push(0x80); while (b.length % 64 !== 56) b.push(0);
  for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (L >>> (i * 8)) & 255);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < b.length; o += 64) {
    const w = []; for (let i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [A, B, C, D, E, F, g, h] = H;
    for (let i = 0; i < 64; i++) { const t1 = (h + (r(E, 6) ^ r(E, 11) ^ r(E, 25)) + ((E & F) ^ (~E & g)) + K[i] + w[i]) | 0, t2 = ((r(A, 2) ^ r(A, 13) ^ r(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) | 0; h = g; g = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0; }
    [A, B, C, D, E, F, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
};
X.util = { clone, esc, num, eur, norm, long, work, sha256 };

// ===================================================================== 2. le moniteur de référence
/* Un « monde » D (JSON pur) :
     ax   { c: [niveaux de confidentialité, du plus bas au plus haut], i: [niveaux d'intégrité] }, cats [catégories]
     s    { id: { n: nom, f: rôle, max: habilitation, c: niveau de la session, k: [catégories], kk: catégories ouvertes, i, t: exempté, cert: programme vérifié } }
     o    { id: { n: nom, c, k: [catégories], i, co: classe de conflit, ds: dossier de l'entreprise } }
     acl  { 'sujet|objet': 'r' | 'w' | 'rw' }
     r    règles actives : { ds, ss, star, strong, is, istar, inv, wall }
     info, know : ce que chaque objet contient et ce que chaque session a lu, par origine ; hist : objets déjà lus ; log : journal */
const M = X.M = {};
M.RULES = {
  ds: ['Droits accordés', 'discretionary security (ds-property)', 'Le propriétaire a-t-il donné ce droit ?'],
  ss: ['Ne pas lire au-dessus', 'simple security property, « no read up »', 'La session doit dominer l\'objet pour le lire.'],
  star: ['Ne pas écrire en dessous', '*-property (star property), « no write down »', 'L\'objet doit dominer la session pour être écrit.'],
  strong: ['Écrire à son niveau seulement', 'strong star property', 'Écriture permise au même niveau, ni plus haut ni plus bas.'],
  is: ['Ne pas lire moins fiable', 'simple integrity property, « no read down »', 'L\'objet doit être au moins aussi fiable que le sujet.'],
  istar: ['Ne pas écrire plus fiable', '* integrity property, « no write up »', 'Le sujet doit être au moins aussi fiable que l\'objet.'],
  inv: ['Ne pas commander plus fiable', 'invocation property', 'Un sujet ne fait pas agir un sujet plus fiable que lui.'],
  wall: ['Muraille entre concurrents', 'Brewer-Nash (Chinese Wall)', 'Un dossier lu ferme celui de son concurrent.'],
};
M.OPS = { r: 'lire', w: 'écrire', m: 'modifier' };
// « dominer » : niveau au moins égal, et toutes les catégories de l'autre
M.dom = (a, b) => a.c >= b.c && (b.k || []).every(x => (a.k || []).includes(x));
M.lab = (D, z) => D.ax.c[z.c] + ((z.k || []).length ? ' · ' + z.k.join(', ') : '');
const ses = S => ({ c: S.c, k: S.kk || S.k || [] });
M.create = o => {
  const D = { ax: { c: ['Public', 'Interne', 'Confidentiel', 'Secret'], i: ['Non vérifié', 'Vérifié', 'Critique'] }, cats: [], s: {}, o: {}, acl: {}, r: { ds: true }, info: {}, know: {}, hist: {}, log: [], ...clone(o) };
  Object.entries(D.s).forEach(([id, s]) => { if (s.max == null) s.max = s.c || 0; if (s.c == null) s.c = s.max; if (s.i == null) s.i = 0; s.k = s.k || []; D.know[id] = D.know[id] || []; D.hist[id] = D.hist[id] || []; });
  Object.entries(D.o).forEach(([id, x]) => { if (x.i == null) x.i = 0; if (x.c == null) x.c = 0; x.k = x.k || []; D.info[id] = D.info[id] || ['o:' + id]; });
  return D;
};
// toutes les règles, une par une ; `on` dit si la règle est active, `ok` si elle est respectée
M.tests = (D, s, o, op, as) => {
  const S = D.s[s], O = D.o[o]; if (!S || !O) err('Sujet ou objet inconnu.'); if (!M.OPS[op]) err('Opération inconnue.');
  const V = as || ses(S), R = D.r, rd = op !== 'w', wr = op !== 'r', T = [], a = D.acl[s + '|' + o] || '', C = M.lab(D, V), Q = M.lab(D, O), I = D.ax.i;
  const add = (id, ok, t) => T.push({ id, on: !!R[id], ok: !!ok, t });
  add('ds', (!rd || a.includes('r')) && (!wr || a.includes('w')), a ? `Droits donnés à ${S.n} sur cet objet : ${a.split('').map(c => M.OPS[c]).join(' et ')}.` : `Aucun droit donné à ${S.n} sur cet objet.`);
  if (rd) add('ss', M.dom(V, O), `Lecture : la session (${C}) ${M.dom(V, O) ? 'domine' : 'ne domine pas'} l'objet (${Q}).`);
  if (wr) {
    const ok = op === 'm' ? M.dom(O, V) && M.dom(V, O) : M.dom(O, V);
    add('star', ok || S.t, S.t && !ok ? `${S.n} est un sujet de confiance : la règle ne s'applique pas à lui.` : `Écriture : l'objet (${Q}) ${M.dom(O, V) ? 'domine' : 'ne domine pas'} la session (${C}).${op === 'm' && !ok && M.dom(O, V) ? ' Modifier demande aussi de lire : il faut le même niveau.' : ''}`);
    if (R.strong) add('strong', (M.dom(O, V) && M.dom(V, O)) || S.t, `Écriture au même niveau exigée : ${C} et ${Q}.`);
  }
  if (rd) add('is', S.i <= O.i || S.t, S.t && S.i > O.i ? `${S.n} est un sujet de confiance : il a le droit de lire moins fiable, pour contrôler.` : `Lecture : l'objet (${I[O.i]}) est ${S.i <= O.i ? 'au moins aussi fiable que' : 'moins fiable que'} ${S.n} (${I[S.i]}).`);
  if (wr) add('istar', S.i >= O.i, `Écriture : ${S.n} (${I[S.i]}) est ${S.i >= O.i ? 'au moins aussi fiable que' : 'moins fiable que'} l'objet (${I[O.i]}).`);
  // Brewer-Nash : écrire dans un document commun après avoir lu un dossier d'entreprise le porterait aux concurrents
  if (R.wall && (O.co || wr)) {
    const seen = D.hist[s].map(q => D.o[q]).filter(q => q.co), clash = seen.find(q => q.co === O.co && q.ds !== O.ds), leak = wr && seen.find(q => q.ds !== O.ds);
    add('wall', !clash && !leak, clash ? `${S.n} a déjà ouvert le dossier « ${clash.ds} », concurrent de « ${O.ds} ».` : leak ? `${S.n} a lu « ${leak.ds} » : écrire dans « ${O.ds || O.n} » pourrait y porter cette information.` : 'Aucun dossier concurrent ouvert jusqu\'ici.');
  }
  return T;
};
M.decide = (D, s, o, op, as) => { const T = M.tests(D, s, o, op, as), bad = T.filter(t => t.on && !t.ok); return { ok: !bad.length, by: bad.map(t => t.id), tests: T }; };
// essaie pour de vrai : journal, historique et voyage de l'information
M.act = (D, s, o, op, at) => {
  const d = M.decide(D, s, o, op), S = D.s[s]; if (D.log.length > 199) D.log.shift();
  D.log.push({ n: D.log.length ? D.log[D.log.length - 1].n + 1 : 1, at: at || '', s, o, op, ok: d.ok, by: d.by, c: S.c, kk: (S.kk || S.k).slice(), rules: Object.keys(D.r).filter(k => D.r[k]) });
  if (d.ok) {
    const mix = (a, b) => [...new Set(a.concat(b))];
    if (op !== 'w') { D.know[s] = mix(D.know[s], D.info[o]); if (!D.hist[s].includes(o)) D.hist[s].push(o); }
    if (op !== 'r') D.info[o] = mix(D.info[o], D.know[s]);
  }
  return d;
};
M.invoke = (D, a, b) => ({ ok: !D.r.inv || D.s[a].i >= D.s[b].i, t: `${D.s[a].n} (${D.ax.i[D.s[a].i]}) demande à ${D.s[b].n} (${D.ax.i[D.s[b].i]}) d'agir.` });
// nouvelle session : jamais au-dessus de l'habilitation ; ce que l'ancienne session avait lu ne la suit pas
M.session = (D, s, c, cats) => { const S = D.s[s]; if (!S) err('Sujet inconnu.'); if (!(c >= 0 && c <= S.max)) err(`${S.n} est habilité jusqu'à ${D.ax.c[S.max]}, pas plus haut.`); S.c = c; if (cats !== undefined) S.kk = cats ? S.k.slice() : []; D.know[s] = []; };
M.rule = (D, k, on) => { if (!M.RULES[k]) err('Règle inconnue.'); D.r[k] = !!on; };
M.label = (D, kind, id, f, v) => { const z = D[kind] && D[kind][id]; if (!z) err('Élément inconnu.'); if (f === 'k') z.k = v; else if (f === 't') z.t = !!v; else { z[f] = +v; if (kind === 's' && f === 'max' && z.c > z.max) z.c = z.max; } if (kind === 's') D.know[id] = []; };
M.reset = D => { D.log = []; Object.keys(D.o).forEach(o => { D.info[o] = ['o:' + o]; }); Object.keys(D.s).forEach(s => { D.know[s] = []; D.hist[s] = []; }); };
// toutes les sessions qu'un sujet a le droit d'ouvrir
M.sessions = S => { const out = []; for (let c = 0; c <= S.max; c++) { out.push({ c, k: [] }); if (S.k.length) out.push({ c, k: S.k }); } return out; };
M.canDo = (D, s, o, op) => M.sessions(D.s[s]).some(v => M.decide(D, s, o, op, v).ok);
/* Voyage de l'information : tout ce qui peut arriver, quel que soit l'ordre des gestes. Un nœud est un objet ou une session.
   Un sujet de confiance dont le programme est vérifié (cert) contrôle ce qu'il transmet : l'origine s'arrête à lui. */
M.closure = D => {
  const E = [], from = {}; const S = Object.keys(D.s), O = Object.keys(D.o); const R0 = D.r.wall; D.r.wall = false;
  const put = (n, org, prev) => { const m = from[n] = from[n] || {}; if (m[org]) return false; m[org] = prev || '-'; return true; };
  O.forEach(o => put('o:' + o, 'o:' + o));
  S.forEach(s => M.sessions(D.s[s]).forEach(v => { const n = `s:${s}@${v.c}${v.k.length ? '+' : ''}`; put(n, 's:' + s); O.forEach(o => { if (M.decide(D, s, o, 'r', v).ok) E.push(['o:' + o, n, D.s[s].t && D.s[s].cert]); if (M.decide(D, s, o, 'w', v).ok) E.push([n, 'o:' + o]); }); }));
  D.r.wall = R0;
  for (let go = true; go;) { go = false; E.forEach(([a, b, stop]) => { if (stop) return; Object.keys(from[a] || {}).forEach(org => { if (put(b, org, a)) go = true; }); }); }
  return from;
};
M.path = (from, n, org) => { const p = [n]; let g = 0; while (from[n] && from[n][org] && from[n][org] !== '-' && g++ < 40) { n = from[n][org]; p.unshift(n); } return p; };
M.nodeName = (D, n) => { const id = n.slice(2).split('@')[0]; return n[0] === 'o' ? D.o[id].n : D.s[id].n; };
// fuites : une information arrive chez un sujet que son habilitation n'y autorise pas ; truth : étiquettes exactes, si celles de D sont modifiables
M.leaks = (D, truth) => {
  const F = M.closure(D), out = [], T = truth || {}; const lo = o => (T.o && T.o[o]) || D.o[o], ls = s => (T.s && T.s[s]) || { c: D.s[s].max, k: D.s[s].k };
  Object.keys(F).filter(n => n[0] === 's').forEach(n => { const s = n.slice(2).split('@')[0]; Object.keys(F[n]).filter(q => q[0] === 'o').forEach(q => { const o = q.slice(2); if (M.dom(ls(s), lo(o))) return; const path = M.path(F, n, q), old = out.find(l => l.o === o && l.s === s); if (!old) out.push({ o, s, path }); else if (path.length < old.path.length) old.path = path; /* le trajet le plus court */ }); });
  return out;
};
// contaminations : une source peu fiable atteint un objet à protéger. bad : ['o:…', 's:…'], keep : [objets]
M.taints = (D, bad, keep) => { const F = M.closure(D), out = []; keep.forEach(o => bad.forEach(q => { if (q !== 'o:' + o && F['o:' + o][q]) out.push({ o, q, path: M.path(F, 'o:' + o, q) }); })); return out; };
// rejoue un journal avec d'autres règles, sur un monde neuf ; renvoie une ligne par geste
M.replay = (D, log, rules) => { const Z = clone(D); M.reset(Z); Z.r = { ...rules }; return log.map(l => { const S = Z.s[l.s]; S.c = l.c; S.kk = l.kk.slice(); const d = M.act(Z, l.s, l.o, l.op, l.at); return { ...l, ok: d.ok, by: d.by }; }); };

// ===================================================================== 3. données des missions
X.DAYS = { 1: '2027-02-15', 2: '2027-03-01', 3: '2027-03-22', 4: '2027-04-06', 5: '2027-04-26', 6: '2027-05-18', 7: '2027-06-07', 8: '2027-06-23' };
X.WHO = { karim: 'Karim Haddad, DSI', solene: 'Dr Solène Astier, médecin du club', joris: 'Joris Valette, directeur sportif', sofiane: 'Sofiane Benali, administrateur', quentin: 'Quentin Lemaire, administrateur', nora: 'Nora Belkacem, DPO', mehdi: 'Mehdi Bouzid, sûreté du stade', antoine: 'Antoine Renaud, billetterie', claire: 'Claire Dubois, DAF', gerard: 'Gérard Blanc, président', kineris: 'Kinéris, éditeur de Tandem', corentin: 'Corentin, kinésithérapeute', emma: 'Emma Fontaine, communication' };

// --- principes du point 3.1
X.PRIN = {
  tm: ['Threat modeling', 'Modéliser les menaces'], least: ['Least privilege', 'Moindre privilège'], depth: ['Defense in depth', 'Défense en profondeur'], defaults: ['Secure defaults', 'Sûr par défaut'], fail: ['Fail securely', 'Échouer sans s\'ouvrir'],
  sod: ['Segregation of duties', 'Séparation des tâches'], kiss: ['Keep it simple and small', 'Simple et petit'], zt: ['Zero trust', 'Ne rien croire sans vérifier'], privacy: ['Privacy by design', 'Vie privée dès la conception'], shared: ['Shared responsibility', 'Responsabilité partagée'], sase: ['Secure access service edge', 'Accès et sécurité en périphérie'],
};

// --- relevés d'audit : [id, texte, principe violé ou '', corrections, bonne correction, effet de chaque correction]
X.REL = {
  1: [
    ['Comptes', 'export des comptes du prototype', [
      ['a1', 'svc-tandem    rôle : db_owner sur TANDEM    besoin déclaré : lire et ajouter des fiches', 'least', ['Changer le mot de passe du compte tous les mois', 'Ne lui laisser que la lecture et l\'ajout sur les tables utiles', 'Supprimer ce compte et connecter l\'application avec « admin »'], 1, ['Le mot de passe est neuf, mais une page piégée peut toujours effacer toute la base.', 'Une page piégée peut encore lire ce que l\'application lit, mais plus rien effacer ni modifier.', 'L\'application a maintenant encore plus de droits qu\'avant.']],
      ['a2', 'admin         mot de passe livré : tandem2027    changement au premier accès : non exigé', 'defaults', ['Exiger un mot de passe propre à Aurora dès l\'installation, avant toute ouverture', 'Écrire dans le guide d\'installation qu\'il faut changer le mot de passe', 'Déplacer la page de connexion à une adresse que personne ne connaît'], 0, ['Le produit ne s\'ouvre pas tant que le mot de passe n\'est pas choisi.', 'Le guide dépend d\'un lecteur attentif, un vendredi soir. Le mot de passe livré reste valable.', 'L\'adresse finit dans un historique de navigation. Le mot de passe livré reste valable.']],
      ['a3', 'solene.astier rôle : Médecin    MFA : exigée    dernière revue : 8 février 2027', '', [], 0, []],
      ['a4', 'adm-sb01      crée les comptes, approuve les demandes, purge le journal    titulaire : Sofiane Benali', 'sod', ['Faire signer à Sofiane un engagement de confidentialité', 'Donner les mêmes droits à Quentin, pour qu\'ils se surveillent', 'Faire approuver par un soignant et relire le journal par une troisième personne'], 2, ['La signature n\'empêche rien : une seule personne peut toujours ouvrir un accès et effacer sa trace.', 'Il y a maintenant deux personnes capables de tout faire seules.', 'Pour tricher sans être vu, il faudrait maintenant convaincre deux autres personnes.']],
    ]],
    ['Réglages', 'fichier tandem.conf', [
      ['b1', 'si_service_droits_muet = autoriser', 'fail', ['Refuser, avec un accès de secours scellé et surveillé', 'Doubler le service des droits et garder « autoriser »', 'Autoriser, et l\'écrire dans le journal'], 0, ['Pendant la panne, les dossiers restent fermés. Le médecin ouvre l\'enveloppe de secours, et une alerte part.', 'La panne devient plus rare. Le jour où les deux tombent, tout s\'ouvre.', 'Tout s\'ouvre, et le journal le raconte très bien.']],
      ['b2', 'tls_version_minimum = 1.2', '', [], 0, []],
      ['b3', 'champ numero_securite_sociale : obligatoire, utilisé par : aucun écran    durée de conservation : illimitée', 'privacy', ['Chiffrer ce numéro et garder tous les dossiers', 'Retirer le champ et fixer une durée de conservation', 'Demander l\'accord du joueur pour tout garder sans limite'], 1, ['Le numéro est chiffré, et toujours là sans raison. Le jour d\'une fuite, il faudra l\'expliquer.', 'Ce qui n\'est pas collecté ne peut pas fuir.', 'Un salarié peut-il vraiment refuser ? Et un accord ne rend pas utile une donnée inutile.']],
      ['b4', 'fermeture_session_inactive = 15 min', '', [], 0, []],
    ]],
    ['Réseau', 'schéma commenté du 11 février', [
      ['c1', 'entre Internet et la base : fw01. Derrière fw01, aucun autre contrôle', 'depth', ['Ajouter un second pare-feu identique, avec les mêmes règles', 'Affiner les règles de fw01', 'Ajouter des barrières d\'une autre nature : droits dans l\'application, base isolée, champs chiffrés'], 2, ['Ce qui traverse le premier traverse le second : mêmes règles, même faille.', 'La barrière est meilleure, et elle reste seule.', 'Franchir une barrière ne suffit plus : la suivante demande une autre clé.']],
      ['c2', 'publié : tandem.aurora-sport.fr, port 443 seulement', '', [], 0, []],
      ['c3', 'depuis le réseau du siège (10.10.10.0/24) : accès sans authentification, « réseau interne de confiance »', 'zt', ['Vérifier la personne et l\'appareil à chaque session, quel que soit le réseau', 'Réserver l\'accès au réseau du siège et au VPN', 'Changer l\'adressage des postes du siège'], 0, ['Un poste infecté au siège n\'est plus un laissez-passer.', 'Un poste infecté au siège entre toujours sans rien demander.', 'La confiance suit la nouvelle adresse.']],
    ]],
    ['Code', 'note de l\'éditeur', [
      ['d1', 'module « droits » : 41 000 lignes, mélangé à l\'impression et aux statistiques', 'kiss', ['Faire relire les 41 000 lignes chaque trimestre', 'Isoler la décision d\'accès dans un petit module, relu à deux', 'Ajouter un second module qui surveille le premier'], 1, ['À raison de 400 lignes à l\'heure, il faut une centaine d\'heures par relecture. Personne ne le fera deux fois.', 'Le nouveau module tient en 900 lignes. On peut le lire en entier et le tester.', 'Il y a maintenant deux modules que personne n\'a lus.']],
      ['d2', 'contrôle d\'accès appelé sur 312 routes sur 312', '', [], 0, []],
    ]],
  ],
  8: [
    ['Exploitation', 'contrôle du 22 juin', [
      ['g1', 'journal des accès : relu par Quentin le lundi, copié au SIEM, purgé après 12 mois par une tâche signée', '', [], 0, []],
      ['g2', 'sauvegarde : contrat Kinéris, article 9 « à la charge du client » ; dossier Aurora, page 14 « assurée par l\'éditeur »', 'shared', ['Relancer Kinéris pour qu\'il devienne plus sérieux', 'Écrire qui fait quoi, prendre la sauvegarde chez Aurora et essayer une restauration', 'Ajouter une clause de pénalité pour perte de données'], 1, ['Kinéris applique son contrat. Personne ne sauvegarde.', 'Une ligne, un nom, une restauration réussie.', 'La pénalité paie peut-être. Elle ne rend pas les dossiers.']],
      ['g3', 'accès de secours : deux enveloppes scellées, alerte à l\'ouverture, essai le 14 juin', '', [], 0, []],
    ]],
    ['Réglages', 'tandem.conf, version 1.9', [
      ['g4', 'si_service_droits_muet = garder_derniere_reponse (validité : 30 jours)', 'fail', ['Refuser après quelques minutes, puis accès de secours', 'Passer la validité à 15 jours', 'Prévenir l\'administrateur par courriel'], 0, ['Un accès retiré ce matin ne survit plus à une panne.', 'Un salarié parti garde son accès quinze jours au lieu de trente.', 'Le courriel part, l\'accès reste.']],
      ['g5', 'tri des nouvelles fiches : visibles de tout le service médical jusqu\'au premier réglage', 'defaults', ['Créer chaque fiche fermée, puis ouvrir au soignant qui suit le joueur', 'Rappeler aux soignants de régler chaque fiche', 'Trier les fiches par ordre alphabétique'], 0, ['Un oubli laisse une fiche fermée, plutôt qu\'ouverte.', 'Le jour où le rappel est oublié, la fiche est ouverte à tous.', 'L\'ordre change, pas les droits.']],
      ['g6', 'page publique : nom, poste et numéro du joueur, sans autre champ', '', [], 0, []],
    ]],
  ],
};
X.relLines = n => (X.REL[n] || []).flatMap(r => r[2]);
X.relLine = (n, id) => X.relLines(n).find(l => l[0] === id);
X.EVENTS = [
  ['p1', 'Le service des droits ne répond plus', 'Mardi, 14 h 05', c => c('b1') ? ['ok', 'Tandem refuse les consultations. Solène ouvre l\'enveloppe de secours pour un joueur blessé ; une alerte part aussitôt.'] : ['ko', 'Tandem ne reçoit aucune réponse, donc il autorise. Pendant 40 minutes, un stagiaire du commerce peut lire les bilans médicaux.']],
  ['p2', 'Une requête piégée arrive par la page de recherche', 'Jeudi, 3 h 12', c => c('a1') && c('c1') ? ['ok', 'La requête lit quelques lignes, dont les champs sensibles sont chiffrés. Rien n\'est effacé.'] : c('a1') ? ['wa', 'La requête ne peut plus rien effacer, mais elle lit toutes les fiches : aucune autre barrière ne l\'attendait.'] : ['ko', 'Le compte de l\'application est propriétaire de la base. La requête efface la table des joueurs.']],
  ['p3', 'Un poste du siège est infecté', 'Vendredi, 10 h 40', c => c('c3') ? ['ok', 'Le poste est bien dans le réseau du siège. Tandem lui demande quand même qui il est, et refuse.'] : ['ko', 'Le poste est dans le « réseau de confiance ». Il ouvre 214 dossiers avant midi, sans mot de passe.']],
  ['p4', 'Le compte de Sofiane est volé', 'Dimanche, 23 h 30', c => c('a4') ? ['ok', 'L\'intrus crée un compte, mais personne n\'approuve la demande. Le lundi, Quentin trouve la trace.'] : ['ko', 'L\'intrus crée un compte, approuve sa propre demande, puis purge le journal. Personne ne saura.']],
];

// --- documents : n = missions où ils sont ouverts
X.DOCS = {
  d1: { n: [1], t: 'Auditer Tandem', from: 'karim', b: '<p>Bonjour,</p><p>Kinéris a livré le prototype de <b>Tandem</b>, le futur dossier des joueurs : santé, contrat, charge d\'entraînement. Il doit ouvrir le lundi 28 juin.</p><p>Avant le premier essai, je veux un audit. Pas une liste d\'impressions : pour chaque défaut, <b>la ligne qui le prouve</b>, le principe qu\'il viole et la correction que tu recommandes.</p><p>Attention : Kinéris relira ton registre. Un constat sans fondement nous coûtera plus cher qu\'un défaut oublié. Ce qui est bien fait doit rester tranquille.</p><p>Karim</p>' },
  d2: { n: [2], t: 'Ce que Tandem doit supporter', from: 'karim', b: '<p>L\'audit a convaincu Kinéris. On repart du plan.</p><p>Quatre attaques m\'inquiètent, elles viennent du modèle de menaces que tu as fait avec le service médical. Pour chacune, je veux <b>au moins deux barrières</b> qui ne tombent pas ensemble : dans deux couches différentes, et qui ne dépendent pas de la même chose.</p><p>L\'équipe peut absorber <b>10 points d\'effort</b>, pas un de plus. Une barrière qui n\'arrête aucune de ces attaques est un point perdu.</p>' },
  d3: { n: [2], t: 'Quand ça tombe en panne', from: 'solene', b: '<p>Deux choses que l\'informatique oublie toujours.</p><p>Un joueur peut s\'effondrer un samedi soir. Si vos serveurs boudent, je dois <b>quand même</b> connaître ses allergies. Je veux bien ouvrir une enveloppe scellée et m\'expliquer le lundi.</p><p>En revanche, si vos journaux s\'arrêtent, je préfère qu\'on bloque les <b>copies massives</b> plutôt que les consultations.</p>' },
  d4: { n: [2], t: 'La porte de l\'infirmerie', from: 'mehdi', b: '<p>La porte garde des dossiers papier. La nuit, elle doit rester fermée <b>de l\'extérieur</b>.</p><p>Mais en cas d\'alarme incendie, personne ne cherche un badge. Celui qui est dedans doit <b>sortir</b>, tout de suite, même sans courant.</p>' },
  d5: { n: [2], t: 'Qui fait quoi', from: 'nora', b: '<p>Pour ouvrir un accès à un dossier de santé, il y a quatre gestes : <b>demander</b>, <b>approuver</b>, <b>créer</b>, <b>relire le journal</b>.</p><p>La personne qui approuve doit répondre des données : c\'est un choix médical, pas informatique. Celle qui crée doit savoir administrer. Celle qui relit ne doit avoir ni approuvé, ni créé, et ne pas relire ses propres demandes.</p>' },
  d6: { n: [3], t: 'Le montant dans la presse', from: 'karim', b: '<p>Jeudi 18 mars, un site sportif a publié le <b>montant exact</b> de l\'offre faite à un joueur. Ce chiffre n\'existait que dans <code>offre-joueur.pdf</code>, classé Secret.</p><p>À 10 h 12, le journal montre qu\'Emma a essayé d\'ouvrir ce fichier. Le président veut une sanction avant midi.</p><p>Moi, je veux savoir <b>par où le chiffre est passé</b>. Le journal du moniteur est complet. Ensuite, dis-moi quelle règle l\'aurait arrêté, et vérifie qu\'on peut encore travailler avec.</p>' },
  d7: { n: [3], t: 'Les niveaux d\'Aurora', from: 'nora', b: '<p>Quatre niveaux : <b>Public</b>, <b>Interne</b>, <b>Confidentiel</b>, <b>Secret</b>.</p><p>Une personne habilitée Secret peut ouvrir sa session plus bas : au niveau Interne, elle travaille comme n\'importe quel salarié. Elle ne voit plus ses documents secrets, et c\'est le but.</p>' },
  d8: { n: [4], t: 'Samedi, 214 supporters dehors', from: 'antoine', b: '<p>Samedi soir, 214 billets valides ont été <b>refusés</b> aux tourniquets. La liste des billets valides avait été réécrite à 18 h 40 par l\'import automatique du revendeur, avec un fichier tronqué.</p><p>Rien n\'a été volé. Rien n\'a été divulgué. Et pourtant, 214 personnes ont raté le coup d\'envoi.</p><p>L\'import doit continuer : un billet sur cinq vient de ce revendeur.</p>' },
  d9: { n: [4], t: 'Les deux programmes', from: 'quentin', b: '<p><code>svc-import</code> : 12 000 lignes, écrit par le revendeur, mis à jour quand il le décide. Il lit l\'export et peut écrire partout où on le laisse.</p><p><code>svc-controle</code> : 140 lignes, écrites ici, relues par deux personnes. Il vérifie le format, la signature et le nombre de billets, puis recopie ce qui est bon.</p><p>Tous les deux ont aujourd\'hui le droit d\'écrire dans la liste. Je ne peux pas retirer ces droits avant la mise à jour de mai : il faut que la <b>règle</b> suffise.</p>' },
  d10: { n: [5], t: 'Sept exigences, une enveloppe', from: 'karim', b: '<p>Voici les sept exigences de sécurité de Tandem, et le catalogue des contrôles possibles.</p><p>R1 à R5 sont <b>obligatoires</b> : la loi ou le contrat l\'exigent. R6 et R7 sont <b>souhaitées</b>.</p><p>Tu ne pourras pas tout faire. Ce que tu laisses, tu l\'écris : qui accepte le risque, ce qu\'on met à la place, et quand on en reparle. Un risque accepté par personne n\'est pas accepté.</p>' },
  d11: { n: [5], t: 'Le budget', from: 'claire', b: '<p><b>16 000 €</b> et <b>28 jours</b> de travail, tout compris. Il n\'y aura pas de rallonge.</p><p>Un conseil de financière : avant d\'acheter, regarde ce que nous avons déjà. Le chiffrement des postes et le SIEM sont payés depuis deux ans.</p>' },
  d12: { n: [5], t: 'Qui répond de quoi', from: 'gerard', b: '<p>Le système Tandem a une propriétaire : <b>Solène Astier</b>. C\'est elle qui répond des données de santé. Les vidéos tactiques appartiennent à <b>Joris Valette</b>.</p><p>L\'informatique conseille et réalise. Elle n\'accepte pas un risque à la place de celui qui le porte.</p>' },
  d21: { n: [5], t: 'Trois plaquettes', from: 'sofiane', b: '<p>J\'ai relu les plaquettes des commerciaux, sans les adjectifs.</p><p>La <b>passerelle d\'autorisation</b> sait gérer cinquante applications. Nous en avons une.</p><p>Le <b>centre de surveillance</b> est sérieux. Son contrat minimal couvre tout le club et coûte plus que l\'enveloppe.</p><p>La <b>protection des vidéos</b> demande neuf jours : il faut équiper chaque tablette du staff. Compte bien les jours, pas seulement les euros.</p>' },
  d13: { n: [6], t: 'Deux serveurs refusent de démarrer', from: 'sofiane', b: '<p>Mardi 18 mai, 7 h 20. Les trois serveurs de Tandem ont redémarré cette nuit pour les correctifs.</p><p><code>SRV-TAN01</code> et <code>SRV-TAN02</code> s\'arrêtent et réclament la clé de secours du disque : leur <b>TPM</b> ne veut plus la rendre. <code>SRV-TAN03</code> a démarré.</p><p>Secure Boot n\'est pas encore activé sur ces machines : rien n\'y bloque un composant inconnu. Seules les mesures peuvent le révéler.</p><p>Kinéris propose de « désactiver cette vérification, qui embête tout le monde ». Je peux aussi sceller de nouveau les deux, en cinq minutes. Je préfère te demander.</p>' },
  d14: { n: [6], t: 'Relevé des changements et des visites', from: 'quentin', b: '<p>Voici ce qu\'on a d\'écrit pour la nuit du 17 au 18 mai.</p>', ph: [['v1', 'CHG-0517-02, approuvé : micrologiciel 2.15 sur SRV-TAN01, installé à 21 h par Quentin.'], ['v2', 'Aucun changement approuvé pour SRV-TAN02.'], ['v3', 'Registre de la salle : 22 h 10, « technicien », sans rendez-vous, 14 minutes, baie 3 (SRV-TAN02).'], ['v4', 'Climatisation : 21 °C toute la nuit.'], ['v5', 'SRV-TAN03 : correctifs du système seulement, sans changement au démarrage.']] },
  d15: { n: [6], t: 'La clé maîtresse', from: 'solene', b: '<p>Les dossiers sont chiffrés avec une clé maîtresse, utilisée par les trois serveurs. Si l\'un d\'eux brûle, les deux autres doivent continuer.</p><p>Et je ne veux pas qu\'une personne, même de l\'informatique, puisse repartir avec cette clé sur une clé USB.</p>' },
  d22: { n: [6], t: 'Pourquoi s\'embêter avec cela ?', from: 'kineris', b: '<p>Bonjour,</p><p>Nos autres clients coupent la vérification du démarrage et s\'en portent très bien. Vos serveurs repartiront en cinq minutes, et vos équipes vous remercieront.</p><p>Au besoin, un nouveau scellé sur les trois machines donne le même résultat. Il n\'y a aucune raison de penser qu\'une différence soit autre chose qu\'une mise à jour.</p><p>Bien cordialement</p>' },
  d16: { n: [7], t: 'Ouvre-t-on le 28 juin ?', from: 'karim', b: '<p>Kinéris écrit que tout est prêt. Avant de signer quoi que ce soit, je veux un point honnête : les <b>neuf étapes</b> de la vie du système, et pour chacune la phrase qui prouve qu\'elle est tenue, ou qu\'elle ne l\'est pas.</p><p>Il reste <b>15 jours ouvrés</b> avant l\'ouverture. Range ce qui reste à faire, et dis ce qui attendra.</p><p>La direction a confié l\'autorisation d\'ouvrir à <b>Solène Astier</b>, propriétaire du système. Mon rôle est de lui présenter les faits.</p>' },
  q1: { n: [7], t: 'Réunion du 3 février', from: 'karim', b: '', ph: [['p1a', 'Présents : Solène Astier, Joris Valette, Karim Haddad. Les kinésithérapeutes, excusés, n\'ont jamais été reçus depuis.'], ['p1b', 'Les kinésithérapeutes rempliront la moitié des fiches.']] },
  q2: { n: [7], t: 'Exigences, version 4', from: 'solene', b: '', ph: [['p2a', '22 exigences numérotées, chacune avec sa mesure. Signées par Solène Astier le 12 mars.'], ['p2b', 'L\'exigence 9 parle des sauvegardes.']] },
  q3: { n: [7], t: 'Dossier d\'architecture, version 3', from: 'quentin', b: '', ph: [['p3a', 'Le modèle de menaces et les barrières ont été revus le 6 avril, après l\'affaire du montant publié.'], ['p3b', 'Le schéma montre trois serveurs.']] },
  q4: { n: [7], t: 'Courriel de Kinéris, 4 juin', from: 'kineris', b: '', ph: [['p4a', 'Tout est testé, vous pouvez ouvrir.'], ['p4b', 'La version livrée ce matin est la 1.9.']] },
  q5: { n: [7], t: 'Rapport de tests', from: 'kineris', b: '', ph: [['p5a', '214 tests réussis sur 214.'], ['p5b', 'Version testée : la 1.8, le 21 mai.'], ['p5c', 'Aucun soignant n\'a participé aux essais.']] },
  q6: { n: [7], t: 'Compte rendu d\'intégration', from: 'sofiane', b: '', ph: [['p6a', 'Annuaire, SIEM et messagerie : échanges testés avec Tandem.'], ['p6b', 'Reprise des dossiers de l\'ancien logiciel « Fiches » : non essayée, faute de copie.']] },
  q7: { n: [7], t: 'Revue du code', from: 'quentin', b: '', ph: [['p7a', 'Le module des droits tient en 900 lignes, relues par deux personnes.'], ['p7b', 'Toutes les remarques bloquantes sont closes depuis le 19 mai.']] },
  q8: { n: [7], t: 'Plan de mise en service', from: 'sofiane', b: '', ph: [['p8a', 'Samedi 26 : copie des dossiers. Lundi 28 : ouverture.'], ['p8b', 'Retour arrière : sans objet.']] },
  q9: { n: [7], t: 'Convention d\'exploitation', from: 'quentin', b: '', ph: [['p9a', 'Responsable nommé : Quentin. Correctifs critiques sous 7 jours. Revue de sécurité chaque trimestre.']] },
  q10: { n: [7], t: 'Fiche d\'inventaire de « Fiches »', from: 'nora', b: '', ph: [['p10a', '« Fiches » contient onze ans de dossiers médicaux. Date d\'arrêt et sort des données : à définir.']] },
  d17: { n: [8], t: 'Dernière ligne droite', from: 'karim', b: '<p>Mercredi 23 juin. Ouverture lundi. La reprise de l\'entraînement a lieu le même jour : sans Tandem, les soignants retournent aux feuilles volantes.</p><p>Cinq dossiers sur ton bureau : les étiquettes, les barrières, le contrôle d\'exploitation, un serveur qui boude, et l\'autorisation. Commence par ce qui peut laisser <b>fuir</b> un dossier.</p><p>Pour information, <b>deux serveurs suffisent</b> à porter la charge jusqu\'en septembre.</p>' },
  d23: { n: [8], t: 'Un mot avant lundi', from: 'gerard', b: '<p>Je recevrai la presse lundi à 11 h, et Tandem sera dans mon discours. Je ne te demande pas de me rassurer.</p><p>Si quelque chose doit rester éteint, dis-le-moi avec une phrase que je peux répéter. Et mets le nom de celle qui a décidé : ce n\'est pas le mien, et c\'est très bien ainsi.</p>' },
  d18: { n: [8], t: 'Qui doit voir quoi', from: 'solene', b: '<p><b>Bilan médical</b> : Secret, catégorie Santé, de la plus haute fiabilité. Moi seule.</p><p><b>Offre de contrat</b> : Secret, catégorie Contrats, donnée vérifiée. Joris seul.</p><p><b>Aptitude</b> : « apte » ou « inapte », sans le motif. Confidentiel, sans catégorie, de la plus haute fiabilité : un joueur mal noté peut se blesser. Joris et Anouk doivent la lire.</p><p><b>Charge d\'entraînement</b> : Confidentiel, sans catégorie, donnée vérifiée.</p><p><b>Mesures brutes</b> des gilets connectés : Confidentiel, et <b>jamais contrôlées</b>. Elles ne doivent atteindre la charge qu\'après le passage de <code>svc-valide</code>, un programme de 90 lignes relu à deux.</p>' },
  d19: { n: [8], t: 'L\'annuaire est-il un point faible ?', from: 'quentin', b: '<p>J\'ajoute une attaque à ta liste : <b>quelqu\'un prend l\'annuaire</b>. Ce jour-là, tout ce qui s\'appuie sur l\'annuaire tombe en même temps.</p><p>Les barrières posées par Kinéris coûtent déjà 8 points, et la limite reste à 10. Il va falloir en retirer.</p>' },
  d20: { n: [8], t: 'SRV-TAN04, le remplaçant', from: 'sofiane', b: '<p>SRV-TAN04 remplace SRV-TAN02 depuis ce matin. Il réclame sa clé de secours. « Normal, j\'ai changé le noyau hier », dit Kinéris.</p>', ph: [['w1', 'CHG-0622-01, approuvé : noyau 6.12.31 sur SRV-TAN04, installé le 22 juin à 18 h.'], ['w2', 'Aucun changement prévu sur le chargeur de démarrage de SRV-TAN04.'], ['w3', 'SRV-TAN04 a reçu une étiquette d\'inventaire neuve.']] },
};
X.docsOf = n => Object.entries(X.DOCS).filter(([, d]) => d.n.includes(n)).map(([id, d]) => ({ id, ...d }));
X.phrase = id => { for (const d of Object.values(X.DOCS)) for (const p of d.ph || []) if (p[0] === id) return p[1]; return ''; };

// --- plan : couches, barrières, attaques, pannes, tâches
X.LAYERS = [['bord', 'Bordure'], ['ident', 'Identité'], ['appli', 'Application'], ['data', 'Données']];
X.CTL = { // couche, nom, ce dont la barrière dépend, attaques arrêtées, effort, remarque
  waf: ['bord', 'Filtre applicatif', 'fw01', ['a2'], 2, 'Bloque les requêtes piégées connues, devant le serveur.'],
  geo: ['bord', 'Blocage des pays étrangers', 'fw01', [], 1, 'L\'hameçonneur loue une adresse en France pour 4 €.'],
  segm: ['bord', 'Base isolée du réseau du siège', 'fw01', ['a4'], 1, 'Seul le serveur de Tandem parle à la base.'],
  mfa: ['ident', 'Second facteur résistant à l\'hameçonnage', 'annuaire', ['a1', 'a4'], 2, 'Une clé de sécurité, liée au vrai site.'],
  poste: ['ident', 'Appareil géré exigé', 'Intune', ['a1', 'a5'], 1, 'Un appareil inconnu n\'ouvre pas de session.'],
  mdp: ['ident', 'Mot de passe changé tous les 90 jours', 'annuaire', [], 1, 'Un mot de passe hameçonné sert dans l\'heure.'],
  prep: ['appli', 'Requêtes préparées', 'code', ['a2'], 1, 'Le texte saisi ne devient jamais un ordre pour la base.'],
  roles: ['appli', 'Droits vérifiés à chaque requête, par joueur suivi', 'code', ['a1', 'a4'], 2, 'Un kinésithérapeute ne voit que ses joueurs.'],
  deux: ['appli', 'Export validé par deux personnes', 'deux personnes', ['a3', 'a5'], 1, 'Two-person integrity : aucun export en solitaire.'],
  cpt: ['data', 'Compte de service limité', 'base', ['a2'], 1, 'Lecture et ajout seulement, sans export ni effacement.'],
  chif: ['data', 'Champs de santé chiffrés, clé dans le HSM', 'HSM', ['a2', 'a3', 'a5'], 3, 'La base copiée reste illisible.'],
  jour: ['data', 'Journal copié au SIEM', 'SIEM', [], 1, 'Détecte et prouve, mais n\'arrête rien.'],
};
X.ATK = {
  a1: ['Mot de passe hameçonné', 'Un kinésithérapeute donne son mot de passe sur une fausse page.'], a2: ['Requête piégée', 'Un texte saisi dans la recherche devient un ordre pour la base.'],
  a3: ['Administrateur malhonnête', 'Il copie la base entière sur un disque.'], a4: ['Poste infecté au siège', 'Un programme fouille le réseau interne.'], a5: ['Annuaire compromis', 'L\'intrus fabrique les comptes qu\'il veut.'],
};
X.PLAN = { 2: { atk: ['a1', 'a2', 'a3', 'a4'], cap: 10, on: [] }, 8: { atk: ['a1', 'a2', 'a3', 'a4', 'a5'], cap: 10, on: ['waf', 'geo', 'mfa', 'mdp', 'roles'] } };
X.FAIL = [
  ['f1', 'Le service des droits ne répond plus', ['Autoriser, et tout écrire au journal', 'Refuser, avec un accès de secours scellé et surveillé', 'Refuser, sans exception'], 1, ['ko|Pendant la panne, tout le monde lit tout. Le journal est très complet.', 'ok|Les dossiers restent fermés. Solène ouvre l\'enveloppe : les allergies sont lues en une minute, et l\'alerte est partie.', 'ko|Les dossiers sont en sécurité. Le joueur, lui, reçoit un médicament auquel il est allergique.']],
  ['f2', 'Alarme incendie à l\'infirmerie, courant coupé', ['La porte se verrouille dans les deux sens', 'La porte s\'ouvre dans les deux sens', 'La sortie reste libre ; l\'entrée reste fermée'], 2, ['ko|Corentin est enfermé dans la fumée. Aucun dossier ne vaut cela.', 'wa|Tout le monde sort. Les dossiers papier restent accessibles à n\'importe qui jusqu\'au matin.', 'ok|Corentin sort en poussant la porte. Personne n\'entre par le couloir, sauf les secours, qui ont leur clé.']],
  ['f3', 'Le serveur de journaux est arrêté', ['Garder la consultation, bloquer les exports', 'Tout arrêter jusqu\'à la réparation', 'Continuer comme avant'], 0, ['ok|Les soins continuent. Aucune copie massive ne peut partir sans trace.', 'ko|Le service médical attend trois heures. La règle demandait seulement de bloquer les copies massives.', 'ko|Un export de 600 dossiers part pendant la panne. Personne ne peut dire qui l\'a lancé.']],
];
// la phrase des documents qui impose le comportement en panne : une réponse sans sa raison ne compte pas
X.FWHY = { enve: 'Solène : « ouvrir une enveloppe scellée et m\'expliquer le lundi »', mass: 'Solène : « qu\'on bloque les copies massives plutôt que les consultations »', sort: 'Mehdi : « celui qui est dedans doit sortir », et la porte reste fermée de l\'extérieur', dix: 'Karim : « 10 points d\'effort, pas un de plus »', relu: 'Nora : « celle qui relit ne doit avoir ni approuvé, ni créé »', deux: 'Karim : « au moins deux barrières qui ne tombent pas ensemble »' };
X.FOK = { f1: 'enve', f2: 'sort', f3: 'mass' };
X.failOk = (L, id) => L.pl.fail[id] === X.FAIL.find(f => f[0] === id)[3] && L.pl.fw[id] === X.FOK[id];
X.DUTY = [['dem', 'Demander l\'accès'], ['app', 'Approuver la demande'], ['cre', 'Créer l\'accès'], ['rel', 'Relire le journal']];
X.PEOPLE = { solene: 'Solène Astier (médecin, propriétaire)', corentin: 'Corentin (kinésithérapeute)', sofiane: 'Sofiane Benali (administrateur)', quentin: 'Quentin Lemaire (administrateur)', nora: 'Nora Belkacem (DPO)', kineris: 'Kinéris (éditeur)' };

// --- exigences, catalogue de contrôles, année rejouée
X.REQ = [
  ['R1', 'Seul un soignant qui suit le joueur ouvre son dossier de santé', 1, ['La politique interdit d\'ouvrir le dossier d\'un autre joueur', 'Corentin essaie d\'ouvrir le dossier d\'un joueur qu\'il ne suit pas : refus, et trace', 'Kinéris confirme par courriel que les rôles existent'], 1],
  ['R2', 'Une panne du service des droits n\'ouvre aucun dossier', 1, ['Arrêter le service un matin de test : tout est refusé, l\'accès de secours s\'ouvre et alerte', 'Lire la documentation du service des droits', 'Demander à Sofiane si le réglage est fait'], 0],
  ['R3', 'Une sauvegarde volée reste illisible', 1, ['Vérifier que la case « chiffrement » est cochée', 'Comparer la taille de deux sauvegardes', 'Lire un disque de sauvegarde sans la clé : illisible ; avec la clé : restauré'], 2],
  ['R4', 'Chaque consultation laisse une trace qu\'un administrateur ne peut pas effacer', 1, ['Compter les lignes du journal', 'Avec le compte de Sofiane, essayer d\'effacer une trace : elle reste au SIEM', 'Relire le contrat du SIEM'], 1],
  ['R5', 'Un portable volé ne donne aucun dossier', 1, ['Contrôler dans Intune chaque portable du service médical, et tenter d\'en lire un disque', 'Noter que le contrôle existe déjà pour tout le club', 'Demander aux soignants si leur poste est chiffré'], 0],
  ['R6', 'Les vidéos tactiques ne sortent pas du club', 0], ['R7', 'Une connexion anormale est vue en moins d\'une heure, nuit comprise', 0],
];
X.CAT = { // nom, euros, jours, exigences tenues, compense, remarque
  k1: ['Rôles par joueur suivi, dans Tandem', 2500, 8, ['R1'], '', 'Réglage du produit.'], k2: ['Passerelle d\'autorisation du commerce', 14000, 12, ['R1'], '', 'Très souple, pensée pour cinquante applications.'],
  k3: ['Chiffrement des postes par Intune', 0, 1, ['R5'], '', 'Contrôle commun : déjà en place, à vérifier.'], k4: ['Logiciel de chiffrement dédié aux soignants', 6000, 6, ['R5'], '', 'Un second produit, une seconde clé de secours.'],
  k5: ['Refus en cas de panne, et accès de secours', 800, 3, ['R2'], '', 'Réglage, deux enveloppes, une alerte.'], k6: ['Sauvegardes chiffrées, clé dans le HSM', 1200, 4, ['R3'], '', 'Le HSM existe déjà.'],
  k7: ['Journal envoyé au SIEM', 600, 3, ['R4'], '', 'Contrôle commun : le SIEM est déjà payé.'], k8: ['Nouveau serveur de journaux', 5500, 7, ['R4'], '', 'Séparé, à exploiter et à sauvegarder.'],
  k9: ['Surveillance externe, jour et nuit', 18000, 5, ['R7'], '', 'Un centre qui regarde aussi à 3 h du matin.'], k10: ['Droits numériques et filigrane sur les vidéos', 9000, 9, ['R6'], '', 'DRM : la vidéo ne s\'ouvre que chez nous.'],
  k11: ['Vidéos numérotées et engagement signé', 400, 2, [], 'R6', 'N\'empêche rien, mais désigne l\'exemplaire qui a fui.'], k12: ['Alerte du SIEM traitée aux heures ouvrées', 1500, 3, [], 'R7', 'Vue le matin même, pas dans la nuit.'],
};
X.BUD = { eur: 16000, day: 28 };
X.SIGN = { karim: 'Karim Haddad, DSI', solene: 'Solène Astier, propriétaire de Tandem', joris: 'Joris Valette, propriétaire des vidéos', nora: 'Nora Belkacem, DPO', kineris: 'Kinéris, éditeur' };
X.REV = { q: 'Lundi 27 septembre 2027', p: 'À la prochaine panne', x: 'Sans date' };
X.exOwner = { R6: 'joris', R7: 'solene' };
const has = (L, ...k) => k.some(x => L.bud.on.includes(x));
X.YEAR = [
  ['Août', 'Un portable de soignant est volé dans un train.', L => has(L, 'k3', 'k4') ? ['ok', 'Le disque est chiffré. On déclare le vol, on change le poste.'] : ['ko', 'Le voleur lit 90 dossiers médicaux.']],
  ['Octobre', 'Un disque de sauvegarde disparaît pendant un déménagement.', L => has(L, 'k6') ? ['ok', 'Sans la clé du HSM, le disque ne vaut que son prix.'] : ['ko', 'Toute la base est sur le disque, en clair.']],
  ['Novembre', 'Le service des droits tombe un samedi de match.', L => has(L, 'k5') ? ['ok', 'Tandem refuse. L\'enveloppe de secours sert une fois, et l\'alerte part.'] : ['ko', 'Tandem s\'ouvre à tous pendant deux heures.']],
  ['Janvier', 'Un soignant curieux cherche le dossier d\'une vedette.', L => has(L, 'k1', 'k2') ? has(L, 'k7', 'k8') ? ['ok', 'Refus, et trace. La discussion a lieu le lundi.'] : ['wa', 'Refus, mais personne ne saura qu\'il a essayé.'] : ['ko', 'Il lit tout le dossier.']],
  ['Février', 'Une connexion part de Lisbonne à 2 h 40.', L => has(L, 'k9') ? ['ok', 'Le centre de surveillance coupe la session en onze minutes.'] : has(L, 'k12') ? ['wa', 'Vue à 8 h 05. Les droits par joueur ont limité les dégâts.'] : ['ko', 'Découverte par hasard, neuf jours plus tard.']],
  ['Avril', 'Une vidéo tactique circule avant le derby.', L => has(L, 'k10') ? ['ok', 'La vidéo refuse de s\'ouvrir hors du club.'] : has(L, 'k11') ? ['wa', 'La vidéo est sortie. Son numéro désigne l\'exemplaire, et la conversation est franche.'] : ['ko', 'Personne ne sait d\'où elle vient.']],
];

// --- démarrage mesuré : [registre PCR, composant, version de référence]
const CHAIN = [[0, 'Micrologiciel (UEFI)', 'uefi-kx 2.14'], [4, 'Chargeur de démarrage', 'grubx64 2.12-9'], [7, 'Règles de Secure Boot', 'db+dbx 2025-10'], [9, 'Noyau et disque de démarrage', 'vmlinuz 6.12.27']];
X.SRV = {
  tan01: { m: 6, n: 'SRV-TAN01', is: { 0: 'uefi-kx 2.15' }, pub: { 0: 'uefi-kx 2.15' } }, tan02: { m: 6, n: 'SRV-TAN02', is: { 4: 'grubx64 2.12-9 modifié' }, pub: {} }, tan03: { m: 6, n: 'SRV-TAN03', is: {}, pub: {} },
  tan04: { m: 8, n: 'SRV-TAN04', is: { 9: 'vmlinuz 6.12.31', 4: 'grubx64 2.12-9 inconnu' }, pub: { 9: 'vmlinuz 6.12.31' } },
};
X.srvs = L => Object.keys(X.SRV).filter(k => X.SRV[k].m === L.n);
X.chain = k => CHAIN.map(([p, n, ref]) => { const v = X.SRV[k].is[p] || ref, pub = X.SRV[k].pub[p] || ref; return { p, n, v, ref, h: sha256(v), hr: sha256(ref), hp: sha256(pub), diff: v !== ref, good: v === pub }; });
// un registre part de zéro ; chaque mesure le remplace par l'empreinte de (ancienne valeur + empreinte mesurée)
X.pcr = h => sha256('0'.repeat(64) + h);
X.seal = (k, ref) => sha256(X.chain(k).map(c => X.pcr(ref ? c.hr : c.h)).join(''));
X.BDEC = { seal: 'Sceller la clé sur le nouvel état, puis remettre en service', iso: 'Isoler, garder le disque comme preuve, reconstruire', keep: 'Laisser en service, rien à changer au démarrage', off: 'Désactiver la vérification du démarrage' };
X.MEM = [
  ['m1', 'Le service se charge à la même adresse à chaque lancement', 'aslr'], ['m2', 'Une zone de mémoire est à la fois inscriptible et exécutable', 'nx'], ['m3', 'Le lecteur d\'images lit la mémoire du service des droits', 'iso'],
];
X.CAP = { aslr: 'ASLR : adresses tirées au hasard', nx: 'NX / DEP : une donnée ne s\'exécute pas', iso: 'Isolation des processus : à chacun sa mémoire', tpm: 'TPM : mesurer le démarrage', disk: 'Chiffrement du disque', hsm: 'HSM : clés dans un boîtier' };
X.KEYW = { tpm: 'Dans le TPM de SRV-TAN01', hsm: 'Dans le HSM du siège, sans copie exportable', file: 'Dans un fichier chiffré, sur le partage de l\'informatique', dba: 'Dans la base, à côté des dossiers' };
// chaque emplacement se juge sur les deux demandes de Solène : survivre à la perte d'un serveur, et ne pas pouvoir être emporté
X.KWHY = { mort: 'Écarté : disparaît avec un seul serveur', copie: 'Écarté : quelqu\'un peut l\'emporter', ok: 'Retenu : aucune des deux demandes n\'est violée' };
X.KOK = { tpm: 'mort', hsm: 'ok', file: 'copie', dba: 'copie' };
X.keyOk = L => L.bt.key === 'hsm' && Object.keys(X.KOK).every(k => L.bt.kw[k] === X.KOK[k]);
X.KEY2 = { keep: 'La garder : elle n\'a pas quitté le TPM', new: 'La remplacer, et relire les accès de la nuit', del: 'Effacer le disque tout de suite, puis réinstaller' };

// --- cycle de vie : les neuf étapes du point 3.10
X.STG = [
  ['s1', 'Stakeholders needs and requirements', 'Besoins des parties prenantes', 0, ['p1a']], ['s2', 'Requirements analysis', 'Analyse des exigences', 1, ['p2a']], ['s3', 'Architectural design', 'Conception de l\'architecture', 1, ['p3a']],
  ['s4', 'Development / implementation', 'Développement', 1, ['p7a', 'p7b']], ['s5', 'Integration', 'Intégration', 0, ['p6b']], ['s6', 'Verification and validation', 'Vérification et validation', 0, ['p5b', 'p5c', 'p4b']],
  ['s7', 'Transition / deployment', 'Mise en service', 0, ['p8b']], ['s8', 'Operations and maintenance / sustainment', 'Exploitation et maintien', 1, ['p9a']], ['s9', 'Retirement / disposal', 'Retrait et élimination', 0, ['p10a']],
];
X.TASK = { // nom, jours, dépend de, effet si on l'oublie avant l'ouverture
  t1: ['Rencontrer les kinésithérapeutes', 2, [], 'Le 28 juin, ils découvrent qu\'il manque le champ « douleur ». Ils gardent leurs feuilles.'], t2: ['Mettre à jour les exigences', 1, ['t1'], 'On valide encore l\'ancienne demande.'],
  t3: ['Essayer la reprise des dossiers de « Fiches »', 2, [], 'Un dossier sur sept arrive sans ses allergies.'], t4: ['Rejouer la vérification sur la version 1.9', 3, ['t3'], 'La version 1.9 a rouvert un défaut corrigé en 1.8.'],
  t5: ['Faire valider par les soignants', 2, ['t2', 't4'], 'Le logiciel est conforme, et personne ne s\'en sert.'], t6: ['Écrire et essayer le retour arrière', 2, ['t3'], 'À 9 h 40, tout est bloqué, et personne ne sait revenir.'],
  t7: ['Mettre en service', 1, ['t5', 't6'], 'Tandem n\'ouvre pas.'], t8: ['Arrêter « Fiches » et détruire ses données', 2, ['t7'], 'Rien de grave ce jour-là, si une date est fixée.'],
  t9: ['Refaire les couleurs de l\'écran d\'accueil', 3, [], 'Personne ne le remarque.'], t10: ['Ajouter le module de statistiques', 4, [], 'Les statistiques attendront septembre.'],
};
X.CAPA = 15;
X.GATE = {
  7: { dec: { go: 'Ouvrir le 28 juin, sans condition', cond: 'Ouvrir le 28 juin, si la vérification, la validation et le retour arrière sont réussis avant', no: 'Reporter l\'ouverture en septembre' }, ok: 'cond' },
  8: { dec: { all: 'Ouvrir lundi avec les trois serveurs', two: 'Ouvrir lundi sur deux serveurs, SRV-TAN04 tenu à l\'écart', late: 'Reporter de trois semaines, le temps de tout refaire' }, ok: 'two' },
};
X.OLD = { keep: 'Lecture seule pendant 30 jours, puis destruction vérifiée et certificat', now: 'Effacement le soir de l\'ouverture', ever: 'Conservation du serveur, au cas où' };

// --- mondes du moniteur
const toy = () => M.create({
  cats: ['Santé', 'Contrats'],
  s: { solene: { n: 'Solène', f: 'médecin', max: 3, k: ['Santé'], i: 2 }, joris: { n: 'Joris', f: 'directeur sportif', max: 3, k: ['Contrats'], i: 1 }, emma: { n: 'Emma', f: 'communication', max: 1, i: 1 }, ecran: { n: 'svc-ecran', f: 'affichage du hall', max: 0, i: 0 } },
  o: { bilan: { n: 'bilan médical', c: 3, k: ['Santé'], i: 2 }, plan: { n: 'plan de jeu', c: 2, i: 1 }, planning: { n: 'planning', c: 1, i: 1 }, affiche: { n: 'affiche', c: 0, i: 0 }, agenta: { n: 'dossier de l\'agent A', c: 2, i: 1, co: 'agents', ds: 'agent A' }, agentb: { n: 'dossier de l\'agent B', c: 2, i: 1, co: 'agents', ds: 'agent B' } },
  acl: Object.fromEntries(['solene', 'joris', 'emma', 'ecran'].flatMap(s => ['bilan', 'plan', 'planning', 'affiche', 'agenta', 'agentb'].map(o => [s + '|' + o, 'rw']))), r: { ds: true },
});
// défis du banc libre : [id, consigne, indice, vérification sur le monde et le dernier geste]
X.DEFI = [
  ['x1', 'Fais refuser une lecture parce que la session est trop basse', 'Active « Ne pas lire au-dessus », puis choisis un sujet du bas du tableau et un objet du haut.', (D, l) => !l.ok && l.op === 'r' && l.by.includes('ss') && l.c < D.o[l.o].c],
  ['x2', 'Fais refuser une lecture au bon niveau, à cause d\'une catégorie', 'Deux personnes sont habilitées Secret. Un seul bilan médical les départage.', (D, l) => !l.ok && l.op === 'r' && l.by.includes('ss') && l.c >= D.o[l.o].c],
  ['x3', 'Fais descendre une information, puis empêche-le', 'Sans la règle étoile, lis en haut, écris en bas. Active ensuite la règle et recommence.', (D, l) => !l.ok && l.op !== 'r' && l.by.includes('star') && D.know[l.s].some(q => q[0] === 'o' && D.o[q.slice(2)].c > D.o[l.o].c)],
  ['x4', 'Écris dans un objet que tu n\'as pas le droit de lire', 'Avec les deux règles de Bell-LaPadula, monter est permis à celui qui écrit.', (D, l) => l.ok && l.op === 'w' && l.rules.includes('star') && l.rules.includes('ss') && D.o[l.o].c > l.c],
  ['x5', 'Fais refuser par l\'intégrité un geste que la confidentialité accepte', 'Le programme d\'affichage est tout en bas des deux échelles. Que penser de ce qu\'il écrit ?', (D, l) => !l.ok && l.rules.includes('star') && !l.by.includes('star') && !l.by.includes('ss') && (l.by.includes('istar') || l.by.includes('is'))],
  ['x6', 'Monte une muraille entre deux agents concurrents', 'Active la règle de Brewer-Nash, ouvre un dossier d\'agent, puis l\'autre.', (D, l) => !l.ok && l.by.includes('wall')],
];
const LOG3 = [['08 h 52', 'loic', 'plan', 'r'], ['09 h 05', 'joris', 'offre', 'r'], ['09 h 11', 'joris', 'note', 'w'], ['09 h 40', 'loic', 'plan', 'w'], ['10 h 12', 'emma', 'offre', 'r'], ['10 h 15', 'emma', 'note', 'r'], ['10 h 31', 'emma', 'cal', 'r'], ['10 h 44', 'emma', 'kit', 'w'], ['11 h 00', 'presse', 'kit', 'r'], ['11 h 20', 'loic', 'cal', 'r'], ['14 h 02', 'joris', 'cal', 'w']];
const W3 = () => {
  const D = M.create({
    s: { joris: { n: 'Joris Valette', f: 'directeur sportif', max: 3 }, loic: { n: 'Loïc Marchand', f: 'intendant sportif', max: 2 }, emma: { n: 'Emma Fontaine', f: 'communication', max: 1 }, presse: { n: 'svc-presse', f: 'envoi aux journaux', max: 0 } },
    o: { offre: { n: 'offre-joueur.pdf', c: 3 }, plan: { n: 'plan-recrutement', c: 2 }, note: { n: 'note-staff', c: 1 }, cal: { n: 'calendrier', c: 1 }, kit: { n: 'kit-presse', c: 0 } },
    acl: { 'joris|offre': 'rw', 'joris|plan': 'rw', 'joris|note': 'rw', 'joris|cal': 'rw', 'loic|plan': 'rw', 'loic|note': 'r', 'loic|cal': 'r', 'emma|note': 'r', 'emma|cal': 'r', 'emma|kit': 'rw', 'presse|kit': 'r' }, r: { ds: true, ss: true },
  });
  LOG3.forEach(([at, s, o, op]) => M.act(D, s, o, op, at)); return D;
};
X.LEAK3 = [2, 3, 6, 8, 9]; // numéros des lignes par lesquelles le montant est passé
X.CAUSE = { emma: 'Emma a forcé l\'accès au fichier', star: 'Rien n\'empêchait une session Secret d\'écrire dans un document Interne', hack: 'Le compte svc-presse a été piraté', label: 'L\'offre portait une mauvaise étiquette' };
X.ACTE = { sanc: 'Convoquer Emma avant midi', rule: 'Activer la règle manquante, puis vérifier que le travail reste possible', cut: 'Couper l\'accès au kit de presse pour tout le monde', all: 'Passer tous les documents au niveau Secret' };
const W4 = () => M.create({
  ax: { c: ['Interne'], i: ['Non vérifié', 'Vérifié', 'Critique'] },
  s: { antoine: { n: 'Antoine Renaud', f: 'billetterie', i: 2 }, quentin: { n: 'Quentin Lemaire', f: 'administrateur', i: 2 }, tourn: { n: 'tourniquets', f: 'contrôle des billets', i: 2 }, imp: { n: 'svc-import', f: 'programme du revendeur', i: 2 }, ctl: { n: 'svc-controle', f: 'programme de contrôle', i: 2, cert: true } },
  o: { exp: { n: 'export-revendeur', i: 2 }, dep: { n: 'dépôt à contrôler', i: 2 }, liste: { n: 'liste des billets valides', i: 2 }, regl: { n: 'réglages des tourniquets', i: 2 }, jpass: { n: 'journal des passages', i: 2 } },
  acl: { 'imp|exp': 'r', 'imp|dep': 'rw', 'imp|liste': 'w', 'ctl|dep': 'r', 'ctl|liste': 'rw', 'antoine|liste': 'rw', 'tourn|liste': 'r', 'tourn|regl': 'r', 'tourn|jpass': 'w', 'quentin|regl': 'rw' }, r: { ds: true, is: false, istar: false },
});
const W8 = () => M.create({
  cats: ['Santé', 'Contrats'],
  s: { solene: { n: 'Solène Astier', f: 'médecin', max: 3, k: ['Santé'], i: 2 }, joris: { n: 'Joris Valette', f: 'directeur sportif', max: 3, k: ['Contrats'], i: 1 }, anouk: { n: 'Anouk Delmas', f: 'préparatrice physique', max: 2, i: 1 }, emma: { n: 'Emma Fontaine', f: 'communication', max: 1, i: 1 }, capt: { n: 'svc-gilets', f: 'capteurs des gilets', max: 2, i: 0 }, val: { n: 'svc-valide', f: 'programme de contrôle', max: 2, i: 1, cert: true } },
  o: { bilan: { n: 'bilan médical', c: 3, k: [], i: 2 }, contrat: { n: 'offre de contrat', c: 3, k: [], i: 1 }, apt: { n: 'aptitude', c: 3, k: ['Santé'], i: 2 }, charge: { n: 'charge d\'entraînement', c: 2, i: 1 }, brut: { n: 'mesures brutes', c: 2, i: 1 }, com: { n: 'communiqué', c: 0, i: 1 } },
  acl: { 'solene|bilan': 'rw', 'solene|apt': 'rw', 'solene|contrat': 'r', 'joris|contrat': 'rw', 'joris|bilan': 'r', 'joris|apt': 'r', 'joris|com': 'rw', 'anouk|apt': 'r', 'anouk|charge': 'rw', 'anouk|brut': 'r', 'capt|brut': 'w', 'capt|charge': 'w', 'val|brut': 'r', 'val|charge': 'rw', 'emma|com': 'rw' }, r: { ds: true, ss: true },
});
X.WORLD = { 3: W3, 4: W4, 8: W8 };
X.NEEDS = {
  3: [['joris', 'offre', 'm'], ['joris', 'cal', 'w'], ['joris', 'note', 'w'], ['loic', 'plan', 'm'], ['emma', 'cal', 'r'], ['emma', 'kit', 'w'], ['presse', 'kit', 'r']],
  4: [['imp', 'exp', 'r'], ['imp', 'dep', 'w'], ['ctl', 'dep', 'r'], ['ctl', 'liste', 'w'], ['antoine', 'liste', 'm'], ['tourn', 'liste', 'r'], ['tourn', 'regl', 'r'], ['tourn', 'jpass', 'w'], ['quentin', 'regl', 'm']],
  8: [['solene', 'bilan', 'm'], ['solene', 'apt', 'w'], ['joris', 'contrat', 'm'], ['joris', 'apt', 'r'], ['anouk', 'apt', 'r'], ['anouk', 'charge', 'm'], ['capt', 'brut', 'w'], ['val', 'brut', 'r'], ['val', 'charge', 'w'], ['emma', 'com', 'w']],
};
X.TRUTH = { 3: {}, 4: {}, 8: { o: { bilan: { c: 3, k: ['Santé'] }, contrat: { c: 3, k: ['Contrats'] }, apt: { c: 2, k: [] }, charge: { c: 2, k: [] }, brut: { c: 2, k: [] }, com: { c: 0, k: [] } } } };
X.TAINT = { 4: [['o:exp', 'o:dep', 's:imp'], ['liste', 'regl']], 8: [['o:brut', 's:capt'], ['charge', 'apt', 'bilan']] };
X.EDIT = { 4: { o: ['exp', 'dep', 'liste', 'regl', 'jpass'], s: ['imp', 'ctl'] }, 8: { o: ['bilan', 'contrat', 'apt', 'charge', 'brut'], s: ['val', 'capt'] } };
X.MOT = { ext: 'Vient de l\'extérieur, personne ne l\'a contrôlé', cri: 'Une erreur ici bloque des gens ou ouvre une porte', tra: 'Sert de trace, sans effet immédiat sur les portes', ctl: 'Programme court et relu, dont le seul métier est de contrôler', sec: 'Son contenu ne doit pas être divulgué', big: 'C\'est le fichier le plus volumineux' };
X.MOTOK = { exp: ['ext'], dep: ['ext'], liste: ['cri'], regl: ['cri'], jpass: ['tra'], imp: ['ext'], ctl: ['ctl'] };
X.LEVOK = { exp: [0], dep: [0], liste: [2], regl: [2], jpass: [1, 2], imp: [0], ctl: [2] };
X.monIssues = (L, D = L.mon) => { const n = L.n, t = X.TAINT[n]; return { need: X.NEEDS[n].filter(([s, o, op]) => !M.canDo(D, s, o, op)), leak: n === 4 ? [] : M.leaks(D, X.TRUTH[n]), taint: t ? M.taints(D, t[0], t[1]) : [] }; };
X.monOk = L => { const i = X.monIssues(L); return !i.need.length && !i.leak.length && !i.taint.length; };

// ===================================================================== 4. calculs, relectures, opérations, états de départ
X.fixed = L => id => { const c = L.con[id], l = X.relLine(L.n, id); return !!c && !!l[2] && c.p === l[2] && c.f === l[4]; };
X.badCon = L => Object.keys(L.con).filter(id => !X.relLine(L.n, id)[2]);
X.faults = n => X.relLines(n).filter(l => l[2]).map(l => l[0]);
// une attaque est tenue si deux barrières l'arrêtent, dans deux couches et avec deux dépendances différentes
X.effort = L => L.pl.on.reduce((a, k) => a + X.CTL[k][4], 0);
X.barriers = (L, a) => { const all = L.pl.on.filter(k => X.CTL[k][3].includes(a)); const pair = all.some((p, i) => all.slice(i + 1).some(q => X.CTL[p][0] !== X.CTL[q][0] && X.CTL[p][2] !== X.CTL[q][2])); return { all, ok: pair }; };
X.useless = L => { const A = X.PLAN[L.n].atk; return L.pl.on.filter(k => !X.CTL[k][3].some(a => A.includes(a))); };
X.planOk = L => X.PLAN[L.n].atk.every(a => X.barriers(L, a).ok);
X.dutyBad = L => { const d = L.pl.duty, o = []; if (['dem', 'app', 'cre', 'rel'].some(k => !d[k])) return ['Il reste une tâche sans personne.']; if (d.app !== 'solene') o.push('Celui qui approuve ne répond pas des données de santé.'); if (d.dem === d.app) o.push('La même personne demande et approuve : la demande n\'est relue par personne.'); if (!['sofiane', 'quentin'].includes(d.cre)) o.push('Celui qui crée l\'accès ne sait pas administrer Tandem.'); if ([d.cre, d.app, d.dem].includes(d.rel)) o.push('Celui qui relit le journal y trouverait ses propres gestes.'); if (d.cre === d.app || d.cre === d.dem) o.push('Celui qui crée l\'accès l\'a aussi demandé ou approuvé.'); if (d.rel === 'kineris' || d.dem === 'kineris') o.push('Kinéris n\'a pas à connaître les accès aux dossiers de santé.'); if (d.rel === 'corentin') o.push('Corentin relirait les accès de ses propres collègues, et les siens.'); return o; };
X.cost = L => L.bud.on.reduce((a, k) => ({ eur: a.eur + X.CAT[k][1], day: a.day + X.CAT[k][2] }), { eur: 0, day: 0 });
X.cover = (L, r) => L.bud.on.filter(k => X.CAT[k][3].includes(r));
X.dup = L => X.REQ.filter(([r]) => X.cover(L, r).length > 1).map(r => r[0]);
X.left = L => X.REQ.filter(([r]) => !X.cover(L, r).length).map(r => r[0]);
X.exOk = (L, r) => { const e = L.bud.ex[r] || {}; return e.who === X.exOwner[r] && !!e.comp && L.bud.on.includes(e.comp) && X.CAT[e.comp][4] === r && e.rev === 'q'; };
X.sig = o => JSON.stringify(o);
X.planSig = L => X.sig([L.pl.on.slice().sort(), L.pl.fail, L.pl.fw, L.pl.duty]);
X.budSig = L => X.sig(L.bud.on.slice().sort());
X.monSig = L => { const D = L.mon; return X.sig([D.r, Object.values(D.s).map(s => [s.i, !!s.t]), Object.values(D.o).map(o => [o.c, o.k, o.i])]); };
// calendrier de la mission 7 : tâches retenues avant l'ouverture, dans l'ordre choisi
X.calendar = L => { let d = 0; const done = []; return L.cy.order.map(t => { const miss = X.TASK[t][2].filter(q => !done.includes(q)); d += X.TASK[t][1]; done.push(t); return { t, end: d, miss, late: d > X.CAPA, date: work('2027-06-04', d) }; }); };
X.calOk = L => { const c = X.calendar(L); return ['t1', 't2', 't3', 't4', 't5', 't6', 't7'].every(t => L.cy.order.includes(t)) && c.every(x => !x.miss.length && !x.late); };

const one = (v, set, m) => { if (v !== '' && !(v in set)) err(m || 'Choix inconnu.'); return v; };
const mon = f => (L, a) => { const D = a.w === 'toy' ? L.toy : L.mon; if (!D) err('Aucun moniteur dans cette mission.'); return f(L, a, D); };
const A = {
  read: (L, a) => { if (!X.DOCS[a.id] || !X.DOCS[a.id].n.includes(L.n)) err('Document introuvable.'); L.rd[a.id] = 1; },
  // audit
  'con.add': (L, a) => { if (!X.relLine(L.n, a.id)) err('Ligne inconnue.'); if (L.con[a.id]) delete L.con[a.id]; else L.con[a.id] = { p: '', f: null }; },
  con: (L, a) => { const c = L.con[a.id] || err('Ouvre d\'abord un constat sur cette ligne.'); if (a.p != null) c.p = one(a.p, X.PRIN); if (a.f !== undefined) c.f = a.f === '' || a.f == null ? null : +a.f; L.rep = {}; },
  rep: (L, a) => { const e = X.EVENTS.find(q => q[0] === a.id) || err('Essai inconnu.'); const r = e[3](X.fixed(L)); L.rep[a.id] = r[0]; return r; },
  // moniteur
  act: mon((L, a, D) => { const d = M.act(D, a.s, a.o, a.op, a.w === 'toy' ? '' : 'Essai'); if (a.w !== 'toy') L.tries++; else X.DEFI.forEach(([id, , , f]) => { if (!L.def.includes(id) && f(D, D.log[D.log.length - 1])) L.def.push(id); }); return d; }), rule: mon((L, a, D) => { M.rule(D, a.k, a.on); if (a.w === 'toy') M.reset(D); }), ses: mon((L, a, D) => M.session(D, a.s, +a.c, a.cats)),
  lab: mon((L, a, D) => { if (a.w !== 'toy') { const e = X.EDIT[L.n]; if (!e || !(e[a.kind] || []).includes(a.id)) err('Cette étiquette n\'est pas de ton ressort ici.'); if (a.f === 't' && a.v) Object.values(D.s).forEach(s => { s.t = false; }); } M.label(D, a.kind, a.id, a.f, a.v); }),
  clear: mon((L, a, D) => { if (a.w !== 'toy' && L.n === 3) err('Le journal de l\'affaire est une preuve : on ne l\'efface pas.'); M.reset(D); }),
  replay: L => { L.rpl = X.monSig(L); return M.replay(L.mon, L.mon.log.filter(l => l.at !== 'Essai'), L.mon.r); },
  hunt: L => { L.hunt = X.monSig(L); return X.monIssues(L); },
  line: (L, a) => { const i = L.inv.li.indexOf(+a.n); if (i >= 0) L.inv.li.splice(i, 1); else L.inv.li.push(+a.n); }, inv: (L, a) => { if (a.k === 'pr') { L.inv.pr = +a.v || 0; return; } L.inv[a.k] = one(a.v, a.k === 'cause' ? X.CAUSE : X.ACTE); }, mot: (L, a) => { L.mot[a.id] = one(a.v, X.MOT); },
  // plan
  'pl.on': (L, a) => { if (!X.CTL[a.k]) err('Barrière inconnue.'); const i = L.pl.on.indexOf(a.k); if (i >= 0) { L.pl.on.splice(i, 1); return; } if (X.effort(L) + X.CTL[a.k][4] > X.PLAN[L.n].cap) err(`Il ne reste que ${X.PLAN[L.n].cap - X.effort(L)} point(s) d'effort. Retire d'abord une barrière.`); L.pl.on.push(a.k); },
  'pl.fail': (L, a) => { L.pl.fail[a.id] = a.v === '' ? null : +a.v; }, 'pl.fw': (L, a) => { L.pl.fw[a.id] = one(a.v, X.FWHY); }, 'pl.duty': (L, a) => { L.pl.duty[a.id] = one(a.v, X.PEOPLE); }, 'pl.run': L => { L.pl.ran = X.planSig(L); },
  // budget
  'bud.on': (L, a) => { if (!X.CAT[a.k]) err('Contrôle inconnu.'); const i = L.bud.on.indexOf(a.k); if (i >= 0) L.bud.on.splice(i, 1); else L.bud.on.push(a.k); }, 'bud.pr': (L, a) => { L.bud.pr[a.r] = a.v === '' ? null : +a.v; }, 'bud.ex': (L, a) => { const e = L.bud.ex[a.r] = L.bud.ex[a.r] || { who: '', comp: '', rev: '' }; e[a.k] = one(a.v, a.k === 'who' ? X.SIGN : a.k === 'rev' ? X.REV : X.CAT); }, 'bud.run': L => { L.bud.ran = X.budSig(L); },
  // démarrage
  'bt.run': (L, a) => { L.bt.srv[a.id].run = 1; return X.unseal(L, a.id); }, 'bt.ver': (L, a) => { const b = L.bt.srv[a.id]; if (!b.run) err('Redémarre d\'abord ce serveur sur le banc : il n\'y a pas encore de mesure.'); const c = X.chain(a.id).find(q => q.p === +a.p); b.ver[a.p] = c.good ? 1 : -1; return c.good; },
  'bt.seal': (L, a) => { const b = L.bt.srv[a.id]; if (!b.run) err('Aucune mesure à sceller : redémarre d\'abord ce serveur sur le banc.'); b.blind = X.chain(a.id).some(c => c.diff && b.ver[c.p] !== 1); b.sealed = X.seal(a.id); },
  'bt.reset': (L, a) => { const b = L.bt.srv[a.id]; b.sealed = X.seal(a.id, true); b.blind = false; },
  'bt.dec': (L, a) => { L.bt.srv[a.id].dec = one(a.v, X.BDEC); }, 'bt.ev': (L, a) => { L.bt.srv[a.id].ev = a.v; }, 'bt.mem': (L, a) => { L.bt.mem[a.id] = one(a.v, X.CAP); }, 'bt.key': (L, a) => { L.bt[a.k] = one(a.v, a.k === 'key' ? X.KEYW : X.KEY2); }, 'bt.kw': (L, a) => { if (!(a.id in X.KEYW)) err('Emplacement inconnu.'); L.bt.kw[a.id] = one(a.v, X.KWHY); }, 'bt.k2e': (L, a) => { L.bt.k2e = a.v; },
  // cycle de vie
  'cy.st': (L, a) => { L.cy.st[a.id] = a.v === '' ? null : +a.v; }, 'cy.ev': (L, a) => { L.cy.ev[a.id] = L.cy.ev[a.id] === a.v ? '' : a.v; }, 'cy.in': (L, a) => { const i = L.cy.order.indexOf(a.t); if (!X.TASK[a.t]) err('Tâche inconnue.'); if (i >= 0) L.cy.order.splice(i, 1); else L.cy.order.push(a.t); },
  'cy.mv': (L, a) => { const o = L.cy.order, i = o.indexOf(a.t), j = i + a.d; if (i < 0 || j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; }, 'cy.old': (L, a) => { L.cy.old = one(a.v, X.OLD); },
  gate: (L, a) => { L.gate[a.k] = a.k === 'dec' ? one(a.v, X.GATE[L.n].dec) : a.k === 'who' ? one(a.v, X.SIGN) : one(a.v, X.REV); },
};
X.unseal = (L, id) => L.bt.srv[id].sealed === X.seal(id);
X.act = (L, op, a = {}) => { const f = A[op]; if (!f) err('Action inconnue : ' + op); return f(L, a); };
X.bootOk = (L, id, dec, ev) => { const b = L.bt.srv[id]; return b.dec === dec && ev.includes(b.ev) && !b.blind; };

X.createLab = spec => {
  const n = (spec && spec.n) || 1;
  const L = { v: 1, n, day: X.DAYS[n], ui: { route: (spec && spec.route) || 'home' }, rd: {}, con: {}, rep: {}, toy: toy(), def: [], mon: X.WORLD[n] ? X.WORLD[n]() : null, tries: 0, rpl: '', hunt: '', inv: { li: [], cause: '', act: '', pr: 0 }, mot: {}, pl: { on: X.PLAN[n] ? X.PLAN[n].on.slice() : [], fail: {}, fw: {}, duty: {}, ran: '' }, bud: { on: [], pr: {}, ex: {}, ran: '' }, bt: { srv: {}, mem: {}, key: '', key2: '', kw: {}, k2e: '' }, cy: { st: {}, ev: {}, order: [], old: '' }, gate: { dec: '', who: '', rev: '' } };
  Object.keys(X.SRV).filter(k => X.SRV[k].m === n).forEach(k => { L.bt.srv[k] = { run: 0, ver: {}, sealed: X.seal(k, true), blind: false, dec: '', ev: '' }; });
  return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || L.v !== 1 || !L.toy) throw new Error('Sauvegarde illisible'); L.pl.fw = L.pl.fw || {}; L.bt.kw = L.bt.kw || {}; /* sauvegardes d'avant ces champs */ return L; };
X.api = { act: X.act, M };
})(typeof window !== 'undefined' ? window : globalThis);

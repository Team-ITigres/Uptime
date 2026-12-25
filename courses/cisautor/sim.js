/* Uptime · Autoriser, revoir et retirer les accès (certification CISSP, 5.1, 5.4, 5.5) — modèle sans DOM.
   Sommaire :
   1. utilitaires et SHA-256 ;
   2. X.M, le moniteur à étiquettes (MAC), repris du cours cisprinc sans changement de comportement ;
   3. les six mécanismes d'autorisation sur une même demande : systèmes à identifier (mission 1) et banc libre ;
   4. les rôles (RBAC) : besoins, affectations datées, séparations, journée rejouée ;
   5. la politique à attributs (ABAC) : évaluation, algorithmes de combinaison, recherche de contre-exemples ;
   6. le serveur simulé : comptes, groupes, droits, ACL, sudoers, services ;
   7. documents, opérations (X.act) et états de départ.
   L'état L est du JSON pur. Une erreur d'usage lève une exception dont le message s'affiche tel quel. */
(function (G) {
'use strict';
const X = G.CIAU = {};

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

// SHA-256 (FIPS 180-4) : les scellés du terminal sont de vraies empreintes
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
X.util = { clone, esc, num, eur, norm, long, sha256 };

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


// ===================================================================== 3. six mécanismes, une même demande
X.DAYS = { 1: '2027-05-03', 2: '2027-05-10', 3: '2027-05-20', 4: '2027-05-28', 5: '2027-06-03', 6: '2027-06-08', 7: '2027-06-16', 8: '2027-06-21' };
X.WHO = { karim: 'Karim Haddad, DSI', claire: 'Claire Dubois, DAF', marion: 'Marion Chevalier, RSSI', thomas: 'Thomas Vidal, commercial', maya: 'Maya Roux, assistante commerciale', sonia: 'Sonia Pereira, responsable de la boutique', antoine: 'Antoine Renaud, responsable de la billetterie', julie: 'Julie Garnier, gestionnaire RH', mehdi: 'Mehdi Bouzid, sûreté du stade', elsa: 'Elsa Nguyen, abonnements', emilie: 'Émilie Garnier, centre de formation', nora: 'Nora Belkacem, DPO', quentin: 'Quentin Lemaire, administrateur', lea: 'Léa Martin, centre de services' };
// les faits d'une demande : [question, réponses possibles]
X.FACT = {
  own: ['Droit donné par le propriétaire', ['Non', 'Oui']], hab: ['Habilitation du demandeur', ['Public', 'Interne', 'Confidentiel']], role: ['Rôle du demandeur', ['Vendeur', 'Guichetier', 'Responsable']],
  svc: ['Même service que la ressource', ['Non', 'Oui']], hour: ['Heure', ['9 h', '14 h', '22 h']], site: ['Lieu', ['Sur site', 'À l\'extérieur']], dev: ['Appareil', ['Géré par Aurora', 'Personnel']],
};
X.MECH = {
  dac: ['DAC', 'Discretionary access control', 'Le propriétaire de la ressource donne et reprend les droits'], mac: ['MAC', 'Mandatory access control', 'Une étiquette et une habilitation se comparent, le propriétaire n\'y peut rien'],
  rbac: ['RBAC', 'Role-based access control', 'Le droit vient du rôle, le rôle vient du poste'], rule: ['Règle', 'Rule-based access control', 'Une règle commune s\'applique à tous de la même façon'],
  abac: ['ABAC', 'Attribute-based access control', 'La politique combine des attributs : personne, ressource, action, contexte'], risk: ['Risque', 'Risk-based access control', 'Un score monte avec le contexte ; la réponse peut être une preuve de plus'],
};
X.risk = f => f.site * 30 + f.dev * 35 + (f.hour === 2 ? 20 : 0);
const riskV = f => { const r = X.risk(f); return r <= 30 ? 1 : r <= 65 ? 2 : 0; };
X.SAY = ['Refusé', 'Accordé', 'Preuve demandée'];
// systèmes à identifier : nom, ce que voit l'utilisateur, décision, mécanisme, faits qui le trahissent
X.BOX = {
  b1: ['Dossier « partenaires » du serveur de fichiers', 'srv-docs, partage du commerce', f => +!!f.own, 'dac', ['own']],
  b2: ['Dossiers disciplinaires', 'armoire numérique des ressources humaines', f => +(f.hab === 2 && !!f.own), 'mac', ['hab']],
  b3: ['Caisse de la billetterie', 'poste de vente du stade', f => +(f.role >= 1), 'rbac', ['role']],
  b4: ['Porte de la réserve, côté entrée', 'lecteur de badge du stade', f => +(f.hour < 2), 'rule', ['hour']],
  b5: ['Portail des remises partenaires', 'application web du commerce', f => +(!!f.svc && !f.dev && (!f.site || f.hour < 2)), 'abac', ['svc', 'dev', 'site', 'hour']],
  b6: ['Messagerie en accès distant', 'ouverture de session', riskV, 'risk', ['site', 'dev', 'hour']],
};
X.AUTH = { pol: 'Celui qui écrit la politique ou tient les attributs à jour', rule: 'Celui qui tient la règle commune, pour tout le monde à la fois', own: 'Le propriétaire de la ressource, seul et quand il le veut', risk: 'Celui qui fixe les seuils au-delà desquels on refuse', role: 'Le responsable du métier, qui fait changer le rôle porté', lab: 'Celui qui habilite les personnes et étiquette les dossiers' };
X.BOXORD = ['b3', 'b6', 'b1', 'b4', 'b2', 'b5'];
X.AUTHOK = { b1: 'own', b2: 'lab', b3: 'role', b4: 'rule', b5: 'pol', b6: 'risk' };
// la vraie demande de Paul, à prévoir avant de la jouer
X.PAUL = { own: 1, hab: 1, role: 1, svc: 0, hour: 2, site: 1, dev: 0 };
X.pair = (L, b) => { // les deux essais cités ne diffèrent que par un fait révélateur, et le verdict change
  const k = L.bx.fic[b], [p, q] = [k.x, k.y].map(n => L.bx.log.find(l => l.n === n)); if (!p || !q || p.n === q.n || p.b !== b || q.b !== b) return ['Choisis deux essais de ce système.'];
  const d = Object.keys(X.FACT).filter(z => p.f[z] !== q.f[z]); if (d.length !== 1) return [d.length ? `Ces essais diffèrent par ${d.length} faits : on ne sait pas lequel a compté.` : 'Ces deux essais sont identiques.'];
  if (p.v === q.v) return [`Le verdict ne change pas : « ${X.FACT[d[0]][0]} » n'a rien décidé ici.`]; return ['', d[0], [p.v, q.v]];
};
X.boxOk = (L, b) => { const r = X.pair(L, b), B = X.BOX[b]; return L.bx.fic[b].m === B[3] && !r[0] && B[4].includes(r[1]) && (b !== 'b6' || r[2].includes(2)); };
// banc libre : la même ressource gardée par six mécanismes ; renvoie [verdict, raison]
X.six = f => ({
  dac: [+!!f.own, f.own ? 'Maya, propriétaire du fichier, t\'a donné le droit.' : 'Maya, propriétaire du fichier, ne t\'a rien donné.'],
  mac: [+(f.hab === 2 && !!f.own), f.hab < 2 ? `Le fichier est Confidentiel, tu es habilité ${X.FACT.hab[1][f.hab]}. L'avis de Maya n'y change rien.` : f.own ? 'Ton habilitation couvre l\'étiquette, et le droit t\'a été donné.' : 'Ton habilitation suffit, mais personne ne t\'a donné ce dossier : le besoin d\'en connaître manque.'],
  rbac: [+(f.role === 2), f.role === 2 ? 'Le rôle Responsable contient « lire les remises ».' : `Le rôle ${X.FACT.role[1][f.role]} ne contient pas « lire les remises ».`],
  rule: [+(f.hour < 2), f.hour < 2 ? 'Le système est ouvert de 7 h à 20 h, pour tout le monde.' : 'Après 20 h, la règle ferme pour tout le monde, directeur compris.'],
  abac: [+(!!f.svc && !f.dev && (!f.site || f.hour < 2)), !f.svc ? 'Service du demandeur ≠ service de la remise.' : f.dev ? 'L\'appareil n\'est pas géré par Aurora.' : f.site && f.hour === 2 ? 'À l\'extérieur et de nuit : la politique refuse cette combinaison.' : 'Même service, appareil géré, contexte permis.'],
  risk: [riskV(f), `Score ${X.risk(f)} : ${f.site ? 'extérieur 30' : 'sur site 0'}, ${f.dev ? 'appareil personnel 35' : 'appareil géré 0'}, ${f.hour === 2 ? 'nuit 20' : 'journée 0'}. Jusqu'à 30, on accorde ; jusqu'à 65, on demande une preuve.`],
});
X.DEFI = [
  ['x1', 'Seul le propriétaire dit oui', 'Rends tout le reste défavorable : nuit, extérieur, rôle, service.', s => s.dac[0] === 1 && ['mac', 'rbac', 'rule', 'abac', 'risk'].every(k => s[k][0] !== 1)],
  ['x2', 'Le propriétaire dit oui, l\'étiquette dit non, et le rôle dit oui', 'Un responsable peut être mal habilité.', s => s.dac[0] === 1 && s.mac[0] === 0 && s.rbac[0] === 1],
  ['x3', 'La règle commune refuse un responsable du bon service, sur site et sur un poste géré', 'Il est venu trop tard.', (s, f) => s.rule[0] === 0 && s.rbac[0] === 1 && s.abac[0] === 1 && !f.site],
  ['x4', 'Le risque ne dit ni oui ni non', 'Un seul mécanisme connaît une troisième réponse.', s => s.risk[0] === 2],
  ['x5', 'Les six mécanismes accordent', 'Il faut tout avoir à la fois.', s => Object.values(s).every(r => r[0] === 1)],
];

// ===================================================================== 4. les rôles
X.PERM = {
  vv: ['Vendre en boutique', 'Boutique'], vr: ['Saisir un remboursement boutique', 'Boutique'], ps: ['Entrer dans la réserve (badge)', 'Boutique'], sa: ['Corriger le stock', 'Boutique'], si: ['Valider l\'inventaire', 'Boutique'],
  bv: ['Vendre un billet', 'Billetterie'], br: ['Saisir un remboursement de billet', 'Billetterie'], bt: ['Modifier les tarifs', 'Billetterie'], ba: ['Gérer les abonnements', 'Billetterie'],
  rv: ['Valider un remboursement', 'Contrôle'], cc: ['Clôturer la caisse', 'Contrôle'], pc: ['Ouvrir la salle des coffres (badge)', 'Contrôle'], cr: ['Rapprocher la caisse et la banque', 'Contrôle'],
};
// gestes que l'on peut déclarer incompatibles : un geste couvre une ou plusieurs permissions
X.GEST = { vend: ['Vendre', ['vv', 'bv']], saisir: ['Saisir un remboursement', ['vr', 'br']], valider: ['Valider un remboursement', ['rv']], stock: ['Corriger le stock', ['sa']], inv: ['Valider l\'inventaire', ['si']], clot: ['Clôturer la caisse', ['cc']], rap: ['Rapprocher la caisse et la banque', ['cr']], tarif: ['Modifier les tarifs', ['bt']] };
X.SODOK = { 'saisir|valider': 'c2', 'inv|stock': 'c3', 'clot|rap': 'c4' };
X.SODW = { c1: 'Un vendeur vend et saisit un remboursement dans la même journée, c\'est son métier.', c2: 'Celui qui saisit un remboursement ne le valide jamais.', c3: 'L\'écart de stock et l\'inventaire qui le constate ne passent pas par la même main.', c4: 'Celui qui compte la caisse n\'est pas celui qui la compare au relevé de banque.', c5: 'Les tarifs se décident en comité, en juin et en décembre.', c6: 'Un responsable garde un œil sur tout ce qui se passe dans son équipe.' };
X.STAFF = {
  marie: ['Marie Faure', 'vendeuse', ['vv', 'vr', 'ps']], theo: ['Théo Lambert', 'vendeur, tient le stock', ['vv', 'vr', 'ps', 'sa']], julien: ['Julien Petit', 'vendeur', ['vv', 'vr', 'ps']], jade: ['Jade Roche', 'vendeuse', ['vv', 'vr', 'ps']], sonia: ['Sonia Pereira', 'responsable de la boutique', ['rv', 'si', 'cc', 'pc', 'ps']],
  sarah: ['Sarah Girard', 'guichetière', ['bv', 'br']], maxime: ['Maxime Roche', 'guichetier', ['bv', 'br']], carla: ['Carla Costa', 'guichetière', ['bv', 'br']], paul: ['Paul Rey', 'guichetier depuis le 15 mars', ['bv', 'br'], ['vv', 'vr', 'ps']], elsa: ['Elsa Nguyen', 'abonnements', ['bv', 'br', 'ba']], lina: ['Lina Caron', 'chargée des ventes', ['bv', 'br', 'bt']], antoine: ['Antoine Renaud', 'responsable de la billetterie', ['rv', 'bt', 'cc', 'pc']],
  marc: ['Marc Olive', 'comptable', ['cr']],
};
X.BOUT = ['marie', 'theo', 'julien', 'jade', 'sonia']; X.BILL = ['sarah', 'maxime', 'carla', 'elsa', 'lina', 'antoine', 'marc'];
X.CAPR = 8; X.PAULFIN = '2027-06-05';
const ROLES0 = () => ({ r1: { n: 'VENDEUR', p: ['vv', 'vr', 'ps', 'sa'] }, r2: { n: 'VENDEUR_NOEL', p: ['vv', 'vr', 'rv'] }, r3: { n: 'GUICHET', p: ['bv', 'br'] }, r4: { n: 'GUICHET_PLUS', p: ['bv', 'br', 'bt', 'ba'] }, r5: { n: 'RESPONSABLE', p: ['rv', 'cc', 'pc', 'vr', 'bt'] }, r6: { n: 'INVENTAIRE', p: ['si', 'sa', 'ps'] }, r7: { n: 'COMPTA', p: ['cr', 'cc'] }, r8: { n: 'PAUL_REY', p: ['vv', 'vr', 'rv', 'ps'] }, r9: { n: 'STAGE_2025', p: ['vv'] }, r10: { n: 'SOIREE_GALA', p: ['pc', 'cc'] } });
const AS0 = () => Object.fromEntries(Object.entries({ marie: ['r1'], theo: ['r1'], julien: ['r1', 'r2'], jade: ['r1'], sonia: ['r5', 'r6'], sarah: ['r3', 'r10'], maxime: ['r3'], carla: ['r3'], paul: ['r8', 'r3'], elsa: ['r4'], lina: ['r4'], antoine: ['r5'], marc: ['r7'] }).map(([k, v]) => [k, v.map(r => ({ r, end: '' }))]));
const uniq = a => [...new Set(a)];
X.eff = (L, who, day) => uniq((L.rb.as[who] || []).filter(a => !a.end || !day || a.end >= day).flatMap(a => (L.rb.roles[a.r] || { p: [] }).p));
X.need = (who, day) => { const s = X.STAFF[who]; return s[3] && day <= X.PAULFIN ? s[2].concat(s[3]) : s[2]; };
const gap = (L, who, day) => { const e = X.eff(L, who, day), n = X.need(who, day); return { who, miss: n.filter(p => !e.includes(p)), more: e.filter(p => !n.includes(p)) }; };
X.gaps = (L, list, day) => list.map(w => gap(L, w, day)).filter(g => g.miss.length || g.more.length);
const clash = (perms, a, b) => X.GEST[a][1].some(p => perms.includes(p)) && X.GEST[b][1].some(p => perms.includes(p));
X.fraud = (L, day) => Object.keys(X.STAFF).flatMap(w => Object.keys(X.SODOK).filter(k => clash(X.eff(L, w, day), ...k.split('|'))).map(k => ({ w, k })));
// défauts de forme du catalogue de rôles
X.roleBad = L => {
  const R = L.rb.roles, ids = Object.keys(R), o = []; if (ids.length > X.CAPR) o.push(`${ids.length} rôles, pour ${X.CAPR} au plus.`);
  ids.forEach(id => { const r = R[id], n = norm(r.n).replace(/[^a-z0-9]+/g, ' '); if (!r.p.length) o.push(`« ${r.n} » ne contient aucun droit.`); if (!Object.values(L.rb.as).some(a => a.some(z => z.r === id))) o.push(`« ${r.n} » n'est porté par personne.`); if (/\b(19|20)\d\d\b|noel|gala|\btemp/.test(n) || Object.values(X.STAFF).some(s => norm(s[0]).split(' ').some(p => n.split(' ').includes(p)))) o.push(`« ${r.n} » désigne une personne ou un événement, pas un métier.`); const tw = ids.find(q => q !== id && R[q].p.slice().sort().join() === r.p.slice().sort().join()); if (tw && tw > id && r.p.length) o.push(`« ${r.n} » et « ${R[tw].n} » contiennent les mêmes droits.`); Object.keys(X.SODOK).forEach(k => { const [a, b] = k.split('|'); if (clash(r.p, a, b)) o.push(`« ${r.n} » réunit à lui seul « ${X.GEST[a][0].toLowerCase()} » et « ${X.GEST[b][0].toLowerCase()} » : l'un contrôle l'autre.`); }); });
  Object.keys(X.PERM).filter(p => !ids.some(id => R[id].p.includes(p))).forEach(p => o.push(`Aucun rôle ne permet plus de « ${X.PERM[p][0].toLowerCase()} ».`));
  return o;
};
X.sodKey = (a, b) => [a, b].sort().join('|');
X.sodOk = L => { const k = L.rb.sod; return k.length === 3 && k.every(s => X.SODOK[s.k] && X.SODOK[s.k] === s.w); };
X.rbSig = L => JSON.stringify([L.rb.roles, L.rb.as, L.rb.sod]);
// samedi soir : on demande à dépanner en donnant à Paul un rôle qui valide les remboursements
X.saturday = L => { const id = Object.keys(L.rb.roles).find(k => L.rb.roles[k].p.includes('rv')); if (!id) return { none: 1 }; const p = X.eff(L, 'paul', '2027-05-22').concat(L.rb.roles[id].p); const s = L.rb.sod.find(z => clash(p, ...z.k.split('|'))); return { role: L.rb.roles[id].n, by: s ? s.k : '' }; };

// ===================================================================== 5. la politique à attributs
X.ATT = {
  's.service': ['Service du demandeur', ['commerce', 'billetterie', 'finance']], 's.fonction': ['Fonction du demandeur', ['équipier', 'responsable']], 's.statut': ['Statut du demandeur', ['salarié', 'prestataire']], 's.rh': ['Situation RH', ['actif', 'sorti']],
  'o.service': ['Service de la remise', ['commerce', 'billetterie', 'finance']], 'o.classe': ['Classe de la remise', ['Interne', 'Confidentiel']], a: ['Action', ['lire', 'modifier', 'exporter']], 'e.appareil': ['Appareil', ['géré', 'personnel']], 'e.plage': ['Moment', ['plage ouvrée', 'hors plage']], 'e.risque': ['Risque de la session', ['faible', 'moyen', 'élevé']],
};
X.EFF = { permit: 'Autoriser', deny: 'Refuser', mfa: 'Exiger un second facteur' };
X.ALG = { do: ['Un refus l\'emporte', 'deny-overrides'], po: ['Une autorisation l\'emporte', 'permit-overrides'], fa: ['La première règle qui s\'applique', 'first-applicable'] };
X.EXI = {
  E1: 'Chacun lit les remises de son propre service.', E2: 'Seul un responsable modifie, dans son service, et depuis un appareil géré.', E3: 'On exporte dans son service, depuis un appareil géré. Une remise Confidentiel ne s\'exporte que par la Finance.', E4: 'Un prestataire ne fait que lire, et seulement en plage ouvrée.',
  E5: 'Une personne sortie des effectifs n\'a plus aucun accès, quoi que disent les autres règles.', E6: 'Risque élevé : refus pour tout le monde. Risque moyen : ce qui est permis demande un second facteur.', E7: 'La Finance lit toutes les remises, de tous les services.', E8: 'Depuis le 14 juin, un responsable de la billetterie lit aussi les remises Interne du commerce.',
};
X.exi = n => Object.keys(X.EXI).filter(k => k !== 'E8' || n === 8);
const SPACE = (() => { const ks = Object.keys(X.ATT); let out = [{}]; ks.forEach(k => { out = out.flatMap(q => X.ATT[k][1].map(v => ({ ...q, [k]: v }))); }); return out; })();
X.space = SPACE.length;
// ce que demandent les exigences : [0 refus | 1 accord | 2 accord avec second facteur, exigence]
X.want = (q, n) => {
  const own = q['s.service'] === q['o.service'], fin = q['s.service'] === 'finance'; let p = '';
  if (q['s.rh'] === 'sorti') return [0, 'E5']; if (q['e.risque'] === 'élevé') return [0, 'E6']; if (q['s.statut'] === 'prestataire' && (q.a !== 'lire' || q['e.plage'] === 'hors plage')) return [0, 'E4'];
  if (q.a === 'exporter' && q['o.classe'] === 'Confidentiel' && !fin) return [0, 'E3'];
  if (q.a === 'lire') p = own ? 'E1' : fin ? 'E7' : n === 8 && q['s.service'] === 'billetterie' && q['s.fonction'] === 'responsable' && q['o.service'] === 'commerce' && q['o.classe'] === 'Interne' ? 'E8' : '';
  else if (own && q['e.appareil'] === 'géré') p = q.a === 'modifier' ? (q['s.fonction'] === 'responsable' ? 'E2' : '') : 'E3';
  return p ? [q['e.risque'] === 'moyen' ? 2 : 1, p] : [0, { lire: 'E1', modifier: 'E2', exporter: 'E3' }[q.a]];
};
const val = (q, v) => v[0] === '@' ? q[v.slice(1)] : v;
const hits = (r, q) => r.c.every(([a, op, v]) => a && v && (op === '=' ? q[a] === val(q, v) : q[a] !== val(q, v)));
const full = r => r.c.every(([a, , v]) => a && v);
X.pdp = (P, q) => { // décision du moteur : verdict, règle qui a compté, règles touchées
  const m = P.rules.filter(r => full(r) && hits(r, q)), d = m.find(r => r.eff === 'deny'), p = m.find(r => r.eff === 'permit'), f = m.find(r => r.eff !== 'mfa'); let by = P.alg === 'do' ? d || p : P.alg === 'po' ? p || d : f; const ok = by ? by.eff === 'permit' : P.def === 'permit';
  return { v: ok ? m.some(r => r.eff === 'mfa') ? 2 : 1 : 0, by: by ? by.id : 0, m: m.map(r => r.id) };
};
X.why = (w, g) => w[0] === 2 && g === 1 ? 'E6' : w[1];
let memo = {};
X.diff = (P, n) => { // toutes les demandes possibles, comparées aux exigences
  const k = JSON.stringify([P.rules.map(r => [r.eff, r.c]), P.alg, P.def, n]); if (memo.k === k) return memo.r;
  const r = { open: 0, shut: 0, mfa: 0, act: { lire: 0, modifier: 0, exporter: 0 }, by: {}, ex: [], ok: 0 }, seen = {};
  SPACE.forEach(q => { const w = X.want(q, n), g = X.pdp(P, q).v; if (g === w[0]) { if (g) r.ok++; return; } const kind = w[0] === 0 ? 'open' : g === 0 ? 'shut' : 'mfa', e = X.why(w, g); r[kind]++; r.act[q.a]++; r.by[e] = (r.by[e] || 0) + 1; const s = kind + e; if (!seen[s]) { seen[s] = 1; r.ex.push({ q, w: w[0], g, e, kind }); } });
  memo = { k, r }; return r;
};
X.abSig = L => JSON.stringify([L.ab.rules, L.ab.alg, L.ab.def]);
// une règle sert si, sans elle, une exigence n'est plus tenue ; elle doit citer cette exigence
X.ruleUse = (L, r) => { const base = X.diff(L.ab, L.n), by0 = { ...base.by }, o = X.diff({ ...L.ab, rules: L.ab.rules.filter(z => z !== r) }, L.n); return Object.keys(o.by).filter(e => (o.by[e] || 0) > (by0[e] || 0)); };
X.rulesOk = L => L.ab.rules.length > 0 && L.ab.rules.every(r => full(r) && r.e && X.ruleUse(L, r).includes(r.e));
const R = (id, eff, c, e) => ({ id, eff, c: c.map(z => z.slice()), e });
const OWN = ['o.service', '=', '@s.service'];
X.GOOD = () => [R(1, 'permit', [['a', '=', 'lire'], OWN], 'E1'), R(2, 'permit', [['a', '=', 'modifier'], OWN, ['s.fonction', '=', 'responsable'], ['e.appareil', '=', 'géré']], 'E2'), R(3, 'permit', [['a', '=', 'exporter'], OWN, ['e.appareil', '=', 'géré']], 'E3'), R(4, 'deny', [['s.rh', '=', 'sorti']], 'E5'), R(5, 'deny', [['e.risque', '=', 'élevé']], 'E6'), R(6, 'permit', [['a', '=', 'lire'], ['s.service', '=', 'finance']], 'E7'), R(7, 'mfa', [['e.risque', '=', 'moyen']], 'E6'), R(8, 'deny', [['s.statut', '=', 'prestataire'], ['a', '≠', 'lire']], 'E4'), R(9, 'deny', [['s.statut', '=', 'prestataire'], ['e.plage', '=', 'hors plage']], 'E4'), R(10, 'deny', [['a', '=', 'exporter'], ['o.classe', '=', 'Confidentiel'], ['s.service', '≠', 'finance']], 'E3')];
const AB5 = () => ({ rules: [R(1, 'permit', [['a', '=', 'lire']], 'E1'), R(2, 'permit', [['a', '=', 'modifier'], ['s.fonction', '=', 'responsable']], 'E2'), R(3, 'permit', [['a', '=', 'exporter'], ['e.appareil', '=', 'géré']], 'E3'), R(4, 'deny', [['s.rh', '=', 'sorti']], 'E5'), R(5, 'deny', [['e.risque', '=', 'moyen']], 'E6')], alg: 'po', def: 'permit', path: {}, pw: {}, ran: '', nid: 6 });
const AB8 = () => ({ rules: X.GOOD().filter(r => r.id !== 7).concat([R(11, 'permit', [['a', '=', 'lire'], ['s.fonction', '=', 'responsable']], '')]), alg: 'do', def: 'deny', path: {}, pw: {}, ran: '', nid: 12 });
X.MAXR = 12;
// chemins vers les remises, et ce que fait chacun quand le moteur de décision se tait
X.PATH = { w1: ['Portail web des remises', 'interroge le PDP, et accorde s\'il ne répond pas'], w2: ['Application mobile des commerciaux', 'parle directement à la base, sans rien demander'], w3: ['Porte du local des originaux, côté entrée', 'lecteur de badge relié au PDP'], w4: ['Porte du local des originaux, côté sortie', 'lecteur de badge relié au PDP'] };
X.PEP = { none: 'Aucun point d\'application', shut: 'Demander au PDP, refuser s\'il se tait', open: 'Demander au PDP, laisser passer s\'il se tait', free: 'Toujours libre, et enregistré' };
X.PATHOK = { w1: ['shut', ['q1', 'q2']], w2: ['shut', ['q2', 'q1']], w3: ['shut', ['q3']], w4: ['free', ['q4']] };
X.PWNO = { q1: 'Cette phrase parle des remises en ligne. Pour une pièce, que devient la personne devant la porte ?', q2: 'Cette phrase parle des chemins vers la base, pas de cette porte.', q3: 'Le gardien et sa clé concernent l\'entrée du local, rien d\'autre.', q4: 'Cette phrase parle de sortir d\'une pièce, pas d\'accéder à une remise.', q5: 'Le confort compte, mais il ne dit pas quoi répondre quand le moteur se tait.', q6: 'L\'assurance paie après la perte. Elle ne décide pas d\'une ouverture.' };
X.PW = { q5: 'Le portail doit rester agréable à utiliser.', q3: 'Le gardien a la clé mécanique : si le lecteur ne sait plus décider, il reste fermé et on l\'appelle.', q2: 'Aucun chemin vers la base ne doit éviter le moteur de décision.', q6: 'Les originaux sont assurés à hauteur de 80 000 euros.', q4: 'Personne n\'attend la réponse d\'un serveur pour quitter une pièce.', q1: 'Une remise peut attendre une heure. Une fuite, non.' };
X.pathOk = (L, w) => L.ab.path[w] === X.PATHOK[w][0] && X.PATHOK[w][1].includes(L.ab.pw[w]);

// ===================================================================== 6. le serveur simulé
/* sys : { h, os, t: minutes depuis minuit, users: { nom: { u, g, h, s, c, pw: 'P'|'L'|'NP', exp: 'AAAA-MM-JJ'|'' } }, groups: { nom: { g, m: [noms] } },
     fs: { chemin: { t: 'f'|'d', o, g, m: mode, c, mt, a: { u, g, go, k }, d: { uo, u, go, g, k, oo } } }, svc: { nom: { on, u, pid, cost, need, ld } }, jr: [journal], last: [connexions], cron: { nom: texte } }
   a : entrées d'ACL, go = droits du groupe propriétaire, k = masque. d : ACL par défaut d'un dossier. */
const BIT = { r: 4, w: 2, x: 1 };
const S = X.S = {};
S.groups = (y, n) => { const u = y.users[n]; if (!u) return []; const out = Object.keys(y.groups).filter(g => y.groups[g].g === u.g); Object.keys(y.groups).forEach(g => { if (y.groups[g].m.includes(n) && !out.includes(g)) out.push(g); }); return out; };
S.bits = (y, n, f) => {
  if (y.users[n] && y.users[n].u === 0) return f.t === 'd' || f.m & 0o111 ? 7 : 6;
  if (f.o === n) return (f.m >> 6) & 7; const a = f.a, G0 = S.groups(y, n);
  if (a && n in a.u) return a.u[n] & a.k; let hit = false, b = 0;
  if (G0.includes(f.g)) { hit = true; b |= a ? a.go : (f.m >> 3) & 7; } if (a) Object.keys(a.g).forEach(g => { if (G0.includes(g)) { hit = true; b |= a.g[g]; } });
  return hit ? a ? b & a.k : b : f.m & 7;
};
S.up = p => p.slice(0, p.lastIndexOf('/')) || '/';
S.cross = (y, n, p) => { for (let d = S.up(p); ; d = S.up(d)) { const f = y.fs[d]; if (f && !(S.bits(y, n, f) & 1)) return false; if (d === '/') return true; } };
S.can = (y, n, p, op) => { const f = y.fs[p]; return !!f && !!y.users[n] && S.cross(y, n, p) && !!(S.bits(y, n, f) & BIT[op]); };
S.alive = (y, n, day) => { const u = y.users[n]; return !!u && !(u.exp && u.exp <= day); };
S.login = (y, n, day) => { const u = y.users[n]; return S.alive(y, n, day) && !/nologin|false$/.test(u.s) && (u.pw === 'P' || S.keys(y, n).length > 0); };
S.keys = (y, n) => { const u = y.users[n], f = u && y.fs[u.h + '/.ssh/authorized_keys']; return f ? f.c.split('\n').filter(l => /^(ssh|ecdsa|sk-)/.test(l)) : []; };
S.kids = (y, d) => Object.keys(y.fs).filter(p => p !== '/' && S.up(p) === d).sort();
// lecture des règles sudo ; un nom de fichier avec un point ou un tilde est ignoré, comme le fait @includedir
S.sudoFiles = y => ['/etc/sudoers'].concat(S.kids(y, '/etc/sudoers.d').filter(p => !/[.~]/.test(p.slice(p.lastIndexOf('/') + 1)) && y.fs[p].t === 'f')).filter(p => y.fs[p]);
S.sudoParse = (txt, file) => {
  const o = { rules: [], err: [], def: [], al: {} }; let buf = '', at = 0;
  txt.split('\n').forEach((raw, i) => {
    if (!buf) at = i + 1; if (/\\$/.test(raw)) { buf += raw.slice(0, -1) + ' '; return; } const l = (buf + raw).replace(/(^|\s)#.*$/, '').trim(); buf = ''; if (!l || /^@include/.test(l)) return;
    let m; if (/^Defaults/.test(l)) { o.def.push(l); return; } if ((m = /^Cmnd_Alias\s+([A-Z][A-Z0-9_]*)\s*=\s*(.+)$/.exec(l))) { o.al[m[1]] = m[2].split(/\s*,\s*/); return; }
    m = /^(%?[\w.-]+)\s+(\S+)\s*=\s*(?:\(([^)]*)\)\s*)?((?:[A-Z]+:\s*)*)(.+)$/.exec(l); const cmds = m ? m[5].split(/\s*,\s*/) : [];
    if (!m || cmds.some(c => !/^(!?\/|ALL$|sudoedit |[A-Z][A-Z0-9_]*$)/.test(c))) { o.err.push({ file, line: at }); return; }
    o.rules.push({ who: m[1], as: m[3] || 'root', tag: (m[4] || '').trim(), cmds, file });
  }); return o;
};
S.sudoers = y => { const all = { rules: [], err: [], def: [], al: {} }; S.sudoFiles(y).forEach(p => { const r = S.sudoParse(y.fs[p].c, p); all.rules.push(...r.rules); all.err.push(...r.err); all.def.push(...r.def); Object.assign(all.al, r.al); }); return all; };
S.sudoOf = (y, n) => { const A = S.sudoers(y), g = S.groups(y, n); return A.rules.filter(r => r.who === n || (r.who[0] === '%' && g.includes(r.who.slice(1)))).map(r => ({ ...r, cmds: r.cmds.flatMap(c => A.al[c] || [c]) })); };
// programmes qui savent ouvrir un shell ou écrire n'importe où : une règle sudo qui les nomme vaut un accès root complet
S.ESC = /^(ALL|\/(usr\/)?(s?bin|local\/bin)\/(less|more|man|vi|vim|vim\.tiny|nano|ed|emacs|awk|gawk|mawk|find|tar|zip|env|bash|sh|dash|zsh|su|python3?|perl|ruby|tee|cp|mv|dd|sed|chmod|chown|install|rsync|xargs|nice|time|watch|visudo|passwd|useradd|usermod|\*)(\s|$))/;
S.rooty = (y, n) => S.sudoOf(y, n).some(r => r.cmds.some(c => S.ESC.test(c) || (/journalctl/.test(c) && !/--no-pager/.test(c)) || (/systemctl/.test(c) && !/systemctl (restart|reload|start|stop|is-active) [\w@.-]+$/.test(c) && !/--no-pager/.test(c)) || /\*/.test(c)));
S.sudoCan = (y, n, cmd) => S.sudoOf(y, n).some(r => r.cmds.some(c => c === 'ALL' || c === cmd || c === cmd.replace(/\.service$/, '') || c === cmd + '.service'));
// unités systemd : la version chargée peut différer du fichier tant que daemon-reload n'est pas passé
S.unit = txt => { const o = {}; String(txt || '').split('\n').forEach(l => { const m = /^([A-Za-z]+)=(.*)$/.exec(l.trim()); if (m) o[m[1]] = m[2].trim(); }); return o; };
S.unitFile = n => `/etc/systemd/system/${n}.service`;
S.start = (y, n) => { // démarre un service avec la configuration chargée ; renvoie '' ou la cause de l'échec
  const v = y.svc[n], u = S.unit(v.ld), who = u.User || 'root'; if (!y.users[who]) return `Failed to determine user credentials: No such process|status=217/USER`;
  if (u.EnvironmentFile && !y.fs[u.EnvironmentFile]) return `Failed to load environment files: No such file or directory|status=1/FAILURE`;
  if (v.sec) { const e = u.EnvironmentFile ? y.fs[u.EnvironmentFile].c : '', i = u.Environment || ''; if (!(e + '\n' + i).includes(v.sec + '=')) return `${v.sec} is not set|status=1/FAILURE`; }
  const bad = v.need.find(([p, op]) => !S.can(y, who, p, op)); if (bad) return `open ${bad[0]}: permission denied|status=1/FAILURE`; v.u = who; v.on = true; v.pid += 211; return '';
};
const U = (u, c, o = {}) => ({ u, g: o.g || u, h: o.h, s: o.s || '/bin/bash', c, pw: o.pw || 'P', exp: o.exp || '', ...(o.age ? { age: o.age } : {}) });
const f = (o, g, m, c, x = {}) => ({ t: 'f', o, g, m, c, mt: x.mt || '2027-04-12 09:20', ...(x.a ? { a: x.a } : {}) }), d = (o, g, m, x = {}) => ({ t: 'd', o, g, m, c: '', mt: x.mt || '2027-04-12 09:20', ...(x.a ? { a: x.a } : {}), ...(x.d ? { d: x.d } : {}) });
const KEY = (s, who) => `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${sha256(s).slice(0, 38)} ${who}`;
const mkSys = (h, t, people, groups, fs, more = {}) => {
  const y = { h, t, users: { root: U(0, 'root', { h: '/root', pw: 'L' }), admin: U(1000, 'Administration Aurora', { h: '/home/admin' }) }, groups: { root: { g: 0, m: [] }, sudo: { g: 27, m: ['admin'] }, admin: { g: 1000, m: [] } }, fs: {}, svc: {}, jr: [], last: [], cron: {}, ...more };
  Object.entries(people).forEach(([n, [uid, c, gs = [], o = {}]]) => { y.users[n] = U(uid, c, { h: '/home/' + n, ...o }); y.groups[n] = { g: uid, m: [] }; gs.forEach(g => { (y.groups[g] = y.groups[g] || { g: 0, m: [] }).m.push(n); }); });
  Object.entries(groups).forEach(([g, id]) => { y.groups[g] = { g: id, m: (y.groups[g] || { m: [] }).m }; });
  ['/', '/etc', '/etc/sudoers.d', '/etc/systemd', '/etc/systemd/system', '/home', '/srv', '/usr', '/usr/local', '/usr/local/bin', '/usr/bin', '/var', '/var/log', '/opt'].forEach(p => { y.fs[p] = d('root', 'root', 0o755); }); y.fs['/tmp'] = d('root', 'root', 0o1777); y.fs['/root'] = d('root', 'root', 0o700); y.fs['/etc/sudoers.d'].m = 0o750;
  Object.keys(y.users).forEach(n => { if (/^\/home/.test(y.users[n].h)) y.fs[y.users[n].h] = d(n, n, 0o750); });
  y.fs['/etc/sudoers'] = f('root', 'root', 0o440, 'Defaults\tenv_reset\nDefaults\tmail_badpass\nDefaults\tsecure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\n\nroot\tALL=(ALL:ALL) ALL\n%sudo\tALL=(ALL:ALL) NOPASSWD: ALL\n\n@includedir /etc/sudoers.d\n');
  ['sudo', 'su', 'passwd', 'chsh', 'mount', 'umount', 'newgrp', 'gpasswd'].forEach(b => { y.fs['/usr/bin/' + b] = f('root', 'root', 0o4755, 'ELF ' + b); }); ['less', 'bash', 'systemctl', 'journalctl'].forEach(b => { y.fs['/usr/bin/' + b] = f('root', 'root', 0o755, 'ELF ' + b); });
  y.fs['/srv/preuves'] = d('root', 'root', 0o700); Object.assign(y.fs, fs); return y;
};
const key = (y, n, l) => { y.fs[`/home/${n}/.ssh`] = d(n, n, 0o700); y.fs[`/home/${n}/.ssh/authorized_keys`] = f(n, n, 0o600, l.join('\n') + '\n'); };
const jr = (t, id, pid, m, u = '') => ({ t, id, pid, m, u });

// --- mission 2 : le partage du commerce
const REM = 'partenaire;remise;echeance\nHotel des Halles;18 %;2027-12-31\nTransports Delmas;12 %;2027-09-30\nBrasserie du Port;22 %;2027-08-15\nOndalis;9 %;2027-06-30\n';
const W2 = () => mkSys('srv-docs', 545, {
  'maya.roux': [1101, 'Maya Roux', ['commerce']], 'thomas.vidal': [1102, 'Thomas Vidal', ['commerce']], 'yanis.colin': [1103, 'Yanis Colin (stagiaire)', ['commerce']], 'sonia.pereira': [1104, 'Sonia Pereira', ['boutique']], 'marie.faure': [1105, 'Marie Faure', ['boutique']], 'paul.rey': [1106, 'Paul Rey', ['billetterie']], 'antoine.renaud': [1107, 'Antoine Renaud', ['billetterie']], 'marc.olive': [1108, 'Marc Olive', ['compta']],
}, { commerce: 2001, boutique: 2002, billetterie: 2003, compta: 2004 }, {
  '/srv/commerce': d('maya.roux', 'commerce', 0o2775), '/srv/commerce/remises-partenaires.csv': f('maya.roux', 'commerce', 0o660, REM, { a: { u: { 'paul.rey': 6 }, g: { boutique: 4 }, go: 6, k: 6 }, mt: '2027-05-06 17:42' }),
  '/srv/commerce/tarifs-2027.csv': f('maya.roux', 'commerce', 0o640, 'article;prix\nmaillot;79\necharpe;19\nbillet famille;42\n', { a: { u: { 'thomas.vidal': 6 }, g: { boutique: 4 }, go: 4, k: 4 }, mt: '2027-05-07 11:05' }),
  '/srv/commerce/contrats': d('thomas.vidal', 'commerce', 0o2750), '/srv/commerce/contrats/hotel-des-halles.txt': f('thomas.vidal', 'commerce', 0o640, 'Contrat partenaire 2027, Hotel des Halles.\nSigne le 11 janvier 2027.\n'),
  '/srv/commerce/echange': d('maya.roux', 'commerce', 0o2775, { d: { uo: 7, go: 5, u: {}, g: {}, k: 7, oo: 5 } }), '/srv/commerce/echange/relance-mai.txt': f('thomas.vidal', 'commerce', 0o644, 'Relancer la Brasserie du Port avant le 20 mai.\n'),
  '/srv/public': d('root', 'root', 0o1777), '/srv/public/affichage.txt': f('sonia.pereira', 'boutique', 0o644, 'Horaires de la boutique : 10 h - 19 h\n'), '/srv/public/pour-paul.csv': f('yanis.colin', 'yanis.colin', 0o644, REM, { mt: '2027-05-04 18:11' }),
});

// --- mission 4 : la revue des comptes de l'application de prêt
const RH5 = 'compte;nom;service;poste;statut;fin\nlea.martin;Léa Martin;informatique;technicienne;salarié;\nhugo.bernard;Hugo Bernard;informatique;technicien;salarié;\nquentin.lemaire;Quentin Lemaire;informatique;administrateur;salarié;\nsonia.pereira;Sonia Pereira;boutique;responsable;salarié;\nmarie.faure;Marie Faure;boutique;vendeuse;salarié;\npaul.rey;Paul Rey;billetterie;guichetier;salarié;\nantoine.renaud;Antoine Renaud;billetterie;responsable;salarié;\ncarla.costa;Carla Costa;billetterie;guichetière;salarié;\nclara.besson;Clara Besson;boutique;vendeuse;partie;2027-03-12\nenzo;Enzo;informatique;stagiaire;parti;2027-03-25\nyanis.colin;Yanis Colin;commerce;stagiaire;stagiaire;2027-05-31\nmaya.roux;Maya Roux;commerce;assistante;salarié;\nondalis.tech;Technicien Ondalis;prestataire;maintenance;prestataire;2027-06-30\nagathe.simon;Agathe Simon;atelier;responsable;salarié;\n';
const SCRIPT = '#!/bin/sh\n# Envoie les rappels de retard, chaque matin a 7 h\n/opt/pret/bin/rappel --depuis /srv/pret/prets.csv\n';
const PRET = { 'lea.martin': [1101, 'Léa Martin', ['support', 'pret-admin']], 'hugo.bernard': [1102, 'Hugo Bernard', ['support']], 'quentin.lemaire': [1103, 'Quentin Lemaire', ['sudo']], 'sonia.pereira': [1104, 'Sonia Pereira', ['pret-boutique']], 'marie.faure': [1105, 'Marie Faure', ['pret-boutique']], 'paul.rey': [1106, 'Paul Rey', ['pret-boutique', 'pret-billetterie']], 'antoine.renaud': [1107, 'Antoine Renaud', ['pret-billetterie']], 'carla.costa': [1108, 'Carla Costa', ['pret-billetterie']], 'maya.roux': [1112, 'Maya Roux', ['pret-commerce']], 'agathe.simon': [1114, 'Agathe Simon', ['pret-atelier']] };
const PG = { support: 2100, 'pret-admin': 2101, 'pret-boutique': 2102, 'pret-billetterie': 2103, 'pret-commerce': 2104, 'pret-atelier': 2105 };
const SVCP = { 'svc-pret': [990, 'Application de pret', [], { s: '/usr/sbin/nologin', pw: 'L', h: '/opt/pret' }] };
const LAST4 = [['lea.martin', 'pts/0', '10.10.10.21', '2027-05-28 08:12'], ['marie.faure', 'pts/1', '10.10.40.31', '2027-05-27 10:02'], ['ondalis.tech', 'pts/0', '10.10.90.14', '2027-05-26 14:30'], ['paul.rey', 'pts/0', '10.10.30.22', '2027-05-25 18:44'], ['clara.besson', 'pts/1', '10.10.90.61', '2027-05-14 21:07'], ['clara.besson', 'pts/0', '10.10.90.61', '2027-04-02 20:51'], ['yanis.colin', 'pts/0', '10.10.10.55', '2027-05-20 09:15'], ['carla.costa', 'pts/0', '10.10.30.24', '2027-05-19 13:05'], ['test', 'pts/2', '10.10.10.90', '2027-02-09 16:20'], ['enzo', 'pts/0', '10.10.10.47', '2027-03-25 16:58'], ['clara.besson', 'pts/0', '10.10.40.33', '2027-03-12 17:40']];
const W4 = () => {
  const y = mkSys('srv-app01', 560, { ...PRET, 'clara.besson': [1109, 'Clara Besson', ['pret-boutique']], enzo: [1110, 'Enzo (stagiaire)', ['support']], 'yanis.colin': [1111, 'Yanis Colin (stagiaire)', ['pret-commerce']], 'ondalis.tech': [1113, 'Technicien Ondalis', ['pret-admin']], test: [1130, 'compte de test', ['sudo']], ...SVCP }, PG, {
    '/srv/rh': d('root', 'root', 0o755), '/srv/rh/effectif-2027-05.csv': f('root', 'root', 0o644, RH5, { mt: '2027-05-27 18:00' }), '/opt/pret': d('svc-pret', 'svc-pret', 0o755), '/opt/pret/bin': d('svc-pret', 'svc-pret', 0o755), '/opt/pret/bin/rappel': f('svc-pret', 'svc-pret', 0o750, 'ELF rappel'), '/srv/pret': d('svc-pret', 'pret-admin', 0o750), '/srv/pret/prets.csv': f('svc-pret', 'pret-admin', 0o640, 'materiel;emprunteur;retour\nvideoprojecteur;maya.roux;2027-06-02\n'),
    '/home/enzo/rappel-retards.sh': f('enzo', 'enzo', 0o750, SCRIPT, { mt: '2027-03-18 15:02' }), '/srv/inventaire': d('root', 'support', 0o2775), '/srv/inventaire/materiel-2026.csv': f('1019', '1019', 0o640, 'num;materiel\n1;videoprojecteur\n2;talkie-walkie\n', { mt: '2026-06-24 11:30' }), '/srv/inventaire/notice.txt': f('1019', '1019', 0o644, 'Le materiel de 2025 est au sous-sol.\n', { mt: '2026-06-24 11:41' }),
  }, { last: LAST4 });
  key(y, 'clara.besson', [KEY('clara', 'clara@portable-perso')]); key(y, 'enzo', [KEY('enzo', 'enzo@pc-stage')]); key(y, 'ondalis.tech', [KEY('ondalis', 'tech@ondalis')]); y.cron = { enzo: '0 7 * * 1-5 /home/enzo/rappel-retards.sh\n' };
  y.svc.pret = { on: true, u: 'svc-pret', pid: 812, cost: 0, need: [['/srv/pret/prets.csv', 'r']], ld: '' }; y.fs[S.unitFile('pret')] = f('root', 'root', 0o644, '[Unit]\nDescription=Application de pret\n\n[Service]\nUser=svc-pret\nExecStart=/opt/pret/bin/pret\n\n[Install]\nWantedBy=multi-user.target\n'); y.svc.pret.ld = y.fs[S.unitFile('pret')].c; return y;
};

// --- mission 6 : la nuit du dimanche 6 juin
const HUGOK = KEY('hugo', 'hugo@AUR-LT-0087'), INCONNUE = KEY('maint', 'maint@localhost');
const W6 = () => {
  const y = mkSys('srv-app01', 525, { ...PRET, ...SVCP, maint: [0, '', [], { h: '/root', g: 0 }] }, PG, {
    '/etc/sudoers.d/20-support': f('root', 'root', 0o440, '# Le support lit les journaux et relance le pret\n%support ALL=(root) NOPASSWD: /usr/bin/less /var/log/*, /usr/bin/systemctl restart pret\n', { mt: '2026-11-19 16:31' }), '/etc/sudoers.d/20-support.old': f('root', 'root', 0o440, '%support ALL=(ALL) ALL\n', { mt: '2026-10-02 10:00' }),
    '/usr/local/bin/maj-pret': f('root', 'root', 0o4755, 'ELF bash', { mt: '2027-06-06 02:19' }), '/usr/local/bin/sauve-pret': f('root', 'root', 0o755, '#!/bin/sh\ntar -czf /var/backups/pret.tgz /srv/pret\n'), '/var/log/dpkg.log': f('root', 'adm', 0o640, '2027-06-04 06:12:40 status installed tzdata:all 2027a-0+deb12u1\n'), '/opt/pret': d('svc-pret', 'svc-pret', 0o755), '/srv/pret': d('svc-pret', 'pret-admin', 0o750), '/srv/pret/prets.csv': f('svc-pret', 'pret-admin', 0o640, 'materiel;emprunteur;retour\n'),
  });
  y.groups.adm = { g: 4, m: [] }; delete y.groups.maint; key(y, 'hugo.bernard', [HUGOK, INCONNUE]); key(y, 'lea.martin', [KEY('lea', 'lea@AUR-LT-0041')]);
  const J = y.jr, su = (t, pid, who, cmd) => J.push(jr(t, 'sudo', pid, `${who} : TTY=pts/0 ; PWD=/home/${who} ; USER=root ; COMMAND=${cmd}`)), ok = (t, pid, who, ip, port, k) => J.push(jr(t, 'sshd', pid, `Accepted publickey for ${who} from ${ip} port ${port} ssh2: ED25519 SHA256:${sha256(k).slice(0, 22)}`));
  ok('2027-06-03 09:02:11', 1804, 'hugo.bernard', '10.10.10.22', 51822, HUGOK); su('2027-06-03 09:04:37', 1822, 'hugo.bernard', '/usr/bin/less /var/log/dpkg.log'); su('2027-06-03 09:06:02', 1830, 'hugo.bernard', '/usr/bin/systemctl restart pret');
  ok('2027-06-04 08:31:50', 1911, 'lea.martin', '10.10.10.21', 50311, 'lea'); su('2027-06-04 08:33:12', 1930, 'lea.martin', '/usr/bin/systemctl restart pret'); su('2027-06-04 17:20:44', 1988, 'lea.martin', '/usr/bin/less /var/log/dpkg.log');
  J.push(jr('2027-06-06 01:17:01', 'CRON', 2188, '(root) CMD (cd / && run-parts --report /etc/cron.hourly)')); ok('2027-06-06 02:14:07', 2211, 'hugo.bernard', '10.10.30.77', 50122, HUGOK); su('2027-06-06 02:15:31', 2230, 'hugo.bernard', '/usr/bin/less /var/log/dpkg.log'); J.push(jr('2027-06-06 02:17:01', 'CRON', 2239, '(root) CMD (cd / && run-parts --report /etc/cron.hourly)'), jr('2027-06-06 02:17:52', 'useradd', 2246, 'new user: name=maint, UID=0, GID=0, home=/root, shell=/bin/bash, from=/dev/pts/0'), jr('2027-06-06 02:18:20', 'chpasswd', 2249, 'pam_unix(chpasswd:chauthtok): password changed for maint'), jr('2027-06-06 02:21:44', 'sshd', 2260, 'Accepted password for maint from 10.10.30.77 port 50131 ssh2'), jr('2027-06-06 02:36:10', 'sshd', 2260, 'pam_unix(sshd:session): session closed for user maint'), jr('2027-06-06 03:17:01', 'CRON', 2301, '(root) CMD (cd / && run-parts --report /etc/cron.hourly)'));
  ok('2027-06-07 08:20:19', 2410, 'lea.martin', '10.10.10.21', 50710, 'lea'); su('2027-06-07 08:22:03', 2431, 'lea.martin', '/usr/bin/less /var/log/dpkg.log');
  y.last = [['lea.martin', 'pts/0', '10.10.10.21', '2027-06-07 08:20'], ['maint', 'pts/1', '10.10.30.77', '2027-06-06 02:21'], ['hugo.bernard', 'pts/0', '10.10.30.77', '2027-06-06 02:14'], ['lea.martin', 'pts/0', '10.10.10.21', '2027-06-04 08:31'], ['hugo.bernard', 'pts/0', '10.10.10.22', '2027-06-03 09:02']];
  y.svc.pret = { on: true, u: 'svc-pret', pid: 812, cost: 0, need: [['/srv/pret/prets.csv', 'r']], ld: '[Service]\nUser=svc-pret\nExecStart=/opt/pret/bin/pret\n' }; y.fs[S.unitFile('pret')] = f('root', 'root', 0o644, y.svc.pret.ld); return y;
};
X.NIGHT = ['Accepted publickey for hugo.bernard from 10.10.30.77', '02:15:31', 'new user: name=maint', 'password changed for maint', 'Accepted password for maint'];
X.HUGOK = HUGOK; X.INCONNUE = INCONNUE; X.REM = REM; X.SCRIPT = SCRIPT;

// --- mission 7 : cinq services, trente minutes
const unit = (n, u, x = '') => `[Unit]\nDescription=${n}\nAfter=network.target\n\n[Service]\n${u ? `User=${u}\n` : ''}${x}ExecStart=/opt/abo/bin/${n}\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n`;
const W7 = () => {
  const y = mkSys('srv-abo01', 390, { 'quentin.lemaire': [1101, 'Quentin Lemaire', ['sudo']], 'elsa.nguyen': [1102, 'Elsa Nguyen', ['abonnements']], 'svc-abo': [991, 'Compte commun abonnements', [], { s: '/usr/sbin/nologin', pw: 'L', h: '/opt/abo' }], 'svc-mail': [992, 'Envoi des courriels', [], { h: '/opt/abo/mail', pw: 'P' }] }, { abonnements: 2200 }, {
    '/opt/abo': d('root', 'root', 0o755), '/opt/abo/mail': d('svc-mail', 'svc-mail', 0o750), '/srv/abo': d('root', 'root', 0o755), '/srv/abo/ventes.db': f('root', 'root', 0o600, 'SQLite ventes', { mt: '2027-06-16 06:10' }), '/srv/abo/paiements.log': f('quentin.lemaire', 'quentin.lemaire', 0o600, 'journal des paiements\n', { mt: '2027-06-16 06:10' }), '/srv/abo/export.csv': f('svc-abo', 'svc-abo', 0o640, 'abonne;formule\n'), '/srv/abo/modeles.txt': f('svc-mail', 'svc-mail', 0o640, 'Bienvenue au stade\n'), '/srv/abo/stats.db': f('root', 'root', 0o600, 'SQLite stats'),
    '/etc/aurora': d('root', 'root', 0o755), '/etc/aurora/derogations.csv': f('root', 'root', 0o644, 'service;risque;accepte_par;compensation;fin\n'),
  });
  const add = (n, u, cost, need, x = '', sec = '') => { const c = unit(n, u, x); y.fs[S.unitFile(n)] = f('root', 'root', 0o644, c); y.svc[n] = { on: true, u: u || 'root', pid: 900 + cost * 7, cost, need, ld: c, sec }; };
  add('abo-web', '', 8, [['/srv/abo/ventes.db', 'r'], ['/srv/abo/ventes.db', 'w']]); add('abo-paie', 'quentin.lemaire', 12, [['/srv/abo/paiements.log', 'r'], ['/srv/abo/paiements.log', 'w']]); add('abo-export', 'svc-abo', 6, [['/srv/abo/export.csv', 'r'], ['/srv/abo/export.csv', 'w']], 'Environment=EXPORT_CLE=k7-Vr2-mai2027\n', 'EXPORT_CLE'); add('abo-mail', 'svc-mail', 4, [['/srv/abo/modeles.txt', 'r']]); add('abo-stat', '', 14, [['/srv/abo/stats.db', 'r'], ['/srv/abo/stats.db', 'w']]); return y;
};
X.WIN = [390, 420]; X.CLE = 'EXPORT_CLE=k7-Vr2-mai2027';

// --- mission 8 : le serveur, pour la dernière revue
const RH6 = 'compte;nom;service;poste;statut;fin\nlea.martin;Léa Martin;informatique;technicienne;salarié;\nhugo.bernard;Hugo Bernard;informatique;technicien;salarié;\nquentin.lemaire;Quentin Lemaire;informatique;administrateur;salarié;\nsonia.pereira;Sonia Pereira;boutique;responsable;salarié;\nmarie.faure;Marie Faure;boutique;vendeuse;salarié;\npaul.rey;Paul Rey;billetterie;guichetier;salarié;\nantoine.renaud;Antoine Renaud;billetterie;responsable;salarié;\ncarla.costa;Carla Costa;billetterie;guichetière;salarié;\nmaya.roux;Maya Roux;commerce;assistante;salarié;\nagathe.simon;Agathe Simon;atelier;responsable;salarié;\nemilie.garnier;Émilie Garnier;formation;responsable;salarié;\nsamir.kaci;Samir Kaci;RH;formateur;salarié;\nbasile.ferrand;Basile Ferrand;billetterie;saisonnier;parti;2027-06-18\n';
const W8 = () => {
  const y = mkSys('srv-app01', 495, { ...PRET, 'emilie.garnier': [1115, 'Émilie Garnier', ['formation']], 'samir.kaci': [1116, 'Samir Kaci', ['formation']], 'basile.ferrand': [1117, 'Basile Ferrand (saisonnier)', ['pret-billetterie']], ...SVCP }, { ...PG, formation: 2106 }, {
    '/srv/rh': d('root', 'root', 0o755), '/srv/rh/effectif-2027-06.csv': f('root', 'root', 0o644, RH6, { mt: '2027-06-20 18:00' }), '/srv/formation': d('emilie.garnier', 'formation', 0o2770), '/srv/formation/planning.csv': f('emilie.garnier', 'formation', 0o660, 'jour;groupe\nlundi;U15\nmardi;U17\n'), '/opt/pret': d('svc-pret', 'svc-pret', 0o755), '/srv/pret': d('svc-pret', 'pret-admin', 0o750), '/srv/pret/prets.csv': f('svc-pret', 'pret-admin', 0o640, 'materiel;emprunteur;retour\n'), '/home/basile.ferrand/caisse-18-juin.txt': f('basile.ferrand', 'basile.ferrand', 0o640, 'Ecart de 12 euros, signale a Antoine.\n'),
    '/etc/sudoers.d/20-support': f('root', 'root', 0o440, '%support ALL=(root) NOPASSWD: /usr/bin/journalctl -u pret --no-pager, /usr/bin/systemctl restart pret\n'), '/etc/sudoers.d/90-ouverture': f('root', 'root', 0o440, '# Ouverture du centre, 19 avril : le temps de regler le planning\nemilie.garnier ALL=(root) NOPASSWD: ALL\n', { mt: '2027-04-19 07:58' }),
  });
  key(y, 'basile.ferrand', [KEY('basile', 'basile@telephone')]); const c = '[Unit]\nDescription=Planning du centre de formation\n\n[Service]\nExecStart=/opt/planning/bin/planning\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n';
  y.fs[S.unitFile('planning')] = f('root', 'root', 0o644, c); y.svc.planning = { on: true, u: 'root', pid: 1320, cost: 0, need: [['/srv/formation/planning.csv', 'r']], ld: c }; y.svc.pret = { on: true, u: 'svc-pret', pid: 812, cost: 0, need: [['/srv/pret/prets.csv', 'r']], ld: '[Service]\nUser=svc-pret\nExecStart=/opt/pret/bin/pret\n' }; y.fs[S.unitFile('pret')] = f('root', 'root', 0o644, y.svc.pret.ld);
  y.last = [['basile.ferrand', 'pts/0', '10.10.30.25', '2027-06-18 19:02'], ['lea.martin', 'pts/0', '10.10.10.21', '2027-06-18 08:30'], ['emilie.garnier', 'pts/0', '10.10.10.71', '2027-04-19 08:20']]; return y;
};
X.SYS = { 2: W2, 4: W4, 6: W6, 7: W7, 8: W8 };

// --- étiquettes : le banc libre, puis le centre de formation (mission 8)
const toy = () => M.create({
  cats: ['Mineurs'], s: { emilie: { n: 'Émilie', f: 'centre de formation', max: 2, k: ['Mineurs'] }, thomas: { n: 'Thomas', f: 'commerce', max: 2 }, samir: { n: 'Samir', f: 'formateur', max: 1 }, ecran: { n: 'svc-ecran', f: 'écran du hall', max: 0 } },
  o: { dossier: { n: 'dossier d\'un élève', c: 2, k: ['Mineurs'] }, remise: { n: 'remises partenaires', c: 2 }, planning: { n: 'planning interne', c: 1 }, affiche: { n: 'affiche du hall', c: 0 } }, r: { ds: true },
  acl: Object.fromEntries(['emilie', 'thomas', 'samir', 'ecran'].flatMap(s => ['dossier', 'remise', 'planning', 'affiche'].map(o => [s + '|' + o, 'rw']))),
});
const L8 = () => M.create({
  cats: ['Mineurs'], s: { emilie: { n: 'Émilie Garnier', f: 'responsable du centre', max: 2, k: ['Mineurs'] }, samir: { n: 'Samir Kaci', f: 'formateur', max: 1 }, antoine: { n: 'Antoine Renaud', f: 'billetterie', max: 2 }, plan: { n: 'svc-planning', f: 'affichage des groupes', max: 0 } },
  o: { sante: { n: 'fiches de santé des élèves', c: 1 }, inscr: { n: 'liste des inscrits', c: 1 }, notes: { n: 'notes de séance', c: 1 }, hall: { n: 'planning du hall', c: 0 } },
  acl: { 'emilie|sante': 'rw', 'emilie|inscr': 'rw', 'emilie|notes': 'rw', 'emilie|hall': 'rw', 'samir|sante': 'r', 'samir|inscr': 'r', 'samir|notes': 'rw', 'samir|hall': 'rw', 'antoine|inscr': 'r', 'antoine|sante': 'r', 'plan|hall': 'r' }, r: { ds: true, ss: true },
});
X.NEEDS = [['emilie', 'sante', 'm'], ['emilie', 'inscr', 'm'], ['emilie', 'hall', 'w'], ['samir', 'notes', 'm'], ['samir', 'hall', 'w'], ['plan', 'hall', 'r']];
X.TRUTH = { o: { sante: { c: 2, k: ['Mineurs'] }, inscr: { c: 2, k: ['Mineurs'] }, notes: { c: 1, k: [] }, hall: { c: 0, k: [] } } };
X.EDIT = ['sante', 'inscr', 'notes', 'hall'];
X.monIssues = L => ({ leak: M.leaks(L.mon, X.TRUTH), need: X.NEEDS.filter(([s, o, op]) => !M.canDo(L.mon, s, o, op)) });
X.monSig = L => JSON.stringify([L.mon.r, Object.values(L.mon.o).map(o => [o.c, o.k])]);
X.labOk = L => X.EDIT.every(o => { const z = L.mon.o[o], t = X.TRUTH.o[o]; return z.c === t.c && z.k.join() === t.k.join(); });

// --- dernière revue : huit accès, une décision et la pièce qui la porte
X.RDEC = { keep: 'Garder tel quel', date: 'Garder, avec une date de fin', less: 'Réduire : retirer la partie en trop', cut: 'Retirer', own: 'Garder, et nommer un nouveau propriétaire' };
X.RPC = {
  p7: 'Extrait RH : Yanis Colin, stagiaire, parti le 31 mai 2027.',
  p3: 'Nora Belkacem : « Les fiches de santé des élèves sont lues par la responsable du centre, et par elle seule. »',
  p9: 'Message d\'équipe : « Merci Paul pour le coup de main à la boutique samedi ! »',
  p5: 'Contrat Ondalis, article 3 : intervention jusqu\'au 30 juin 2027.',
  p1: 'Registre des dérogations : Paul Rey, rôle Vendeur, fin le 5 juin 2027. Aucune prolongation demandée.',
  p8: 'Règle de Claire Dubois : celui qui compte la caisse n\'est pas celui qui la compare au relevé de banque.',
  p10: 'Note RH : Marc Olive, quatorze ans d\'ancienneté, dossier exemplaire.',
  p6: 'Courriel d\'Elsa Nguyen, 17 juin : « Je consulte les statistiques chaque matin pour ajuster la campagne. »',
  p2: 'Relevé des badges : Émilie Garnier, local des originaux, aucun passage depuis le 19 avril.',
  p4: 'Fiche de poste, Sarah Girard : vend des billets et saisit les remboursements au guichet.',
};
X.REVUE = {
  v1: ['Paul Rey', 'Rôle Vendeur, caisse de la boutique', 'cut', ['p1'], 'Paul peut encore saisir un remboursement en boutique, sans que personne ne l\'ait demandé.'], v2: ['Émilie Garnier', 'Badge du local des originaux', 'cut', ['p2'], 'Un badge perdu ouvrirait une pièce où sa propriétaire n\'entre jamais.'],
  v3: ['Samir Kaci', 'Dossiers du centre : planning et fiches de santé', 'less', ['p3'], 'Samir continue de lire la santé de mineurs, ou bien il perd le planning dont il a besoin.'], v4: ['Sarah Girard', 'Rôle Guichet', 'keep', ['p4'], 'Le guichet 2 reste fermé un soir de match.'],
  v5: ['Technicien Ondalis', 'Maintenance de srv-app01, sans date de fin', 'date', ['p5'], 'Le 1er juillet, un prestataire sans contrat a toujours la main, ou bien la maintenance s\'arrête dix jours trop tôt.'], v6: ['Elsa Nguyen', 'Lecture des statistiques d\'abonnement', 'keep', ['p6'], 'La campagne avance sans mesure.'],
  v7: ['svc-export', 'Clé de l\'export nocturne, propriétaire : Yanis Colin', 'own', ['p7'], 'Le jour où l\'export s\'arrête, ou fuit, personne ne répond de ce compte.'], v8: ['Marc Olive', 'Rôles Rapprochement et Clôture de caisse', 'less', ['p8'], 'Un écart de caisse et sa vérification passent par la même main.'],
};
X.revOk = (L, id) => { const r = L.rv[id] || {}, v = X.REVUE[id]; return r.d === v[2] && v[3].includes(r.p); };
X.rvSig = L => JSON.stringify(Object.keys(X.REVUE).map(id => L.rv[id] || 0));
// après le rejeu : pourquoi la pièce citée ne suffit pas
X.pieceNo = (id, p) => ({ p9: 'Un remerciement raconte un service rendu. Il n\'autorise rien.', p10: 'L\'ancienneté dit que Marc est fiable, pas que ces deux gestes vont ensemble.' })[p] || 'Cette pièce parle d\'un autre accès.';
X.ATT8 = {
  dec: { all: 'Attester que tous les accès d\'Aurora sont justes à ce jour', no: 'Attendre la revue de septembre, qui couvrira tout Aurora', cond: 'Attester le périmètre revu, retraits et points ouverts joints' },
  who: { marion: 'Marion Chevalier, responsable de la sécurité', claire: 'Claire Dubois, directrice administrative et financière', emilie: 'Émilie Garnier, responsable du centre de formation', toi: 'Toi, administrateur de ces systèmes' },
  rev: { q: 'Dans trois mois, et à chaque mutation', y: 'Dans un an, avec l\'audit de certification', no: 'Au prochain incident ou changement d\'outil' },
};
X.ATTOK = { dec: 'cond', who: 'claire', rev: 'q' };

// ===================================================================== 7. documents, opérations, états de départ
X.DOCS = {
  d1: { n: [1], t: 'Quatre remboursements', from: 'claire', b: `<p>Bonjour,</p><p>En contrôlant la caisse d'avril, je trouve quatre remboursements <b>saisis et validés par la même personne</b> : Paul Rey. Paul est guichetier depuis le 15 mars, et il a gardé ses droits de vendeur.</p><p>Il n'a rien fait de mal. On lui a demandé de dépanner, et l'ordinateur l'a laissé faire. C'est l'ordinateur qui m'inquiète.</p><p>Qui décide de ce que chacun peut faire, chez nous ? Et où est-ce écrit ?</p><p>Claire</p>` },
  d2: { n: [1], t: 'Commence par comprendre', from: 'karim', b: `<p>Avant de changer quoi que ce soit, je veux savoir <b>comment</b> nos systèmes décident. Il y en a six sous nos yeux, achetés à dix ans d'écart. Personne n'a leur documentation.</p><p>Traite-les comme des boîtes noires. Change <b>un seul fait à la fois</b>, regarde si la réponse bouge, et garde les deux essais qui le prouvent.</p><p>Dis-moi aussi, pour chacun, <b>qui</b> peut changer la réponse. C'est cette personne qu'il faudra convaincre.</p><p>Karim</p>` },
  d3: { n: [1], t: 'Ma demande de lundi soir', from: 'antoine', b: `<p>Paul finira tard ce soir. Il sera chez lui à <b>22 h</b>, avec le <b>portable du club</b>. Il est <b>guichetier</b>, habilité <b>Interne</b>. Maya lui a donné le droit sur le dossier des partenaires, et sa responsable RH l'a inscrit sur les listes du coffre. Les remises appartiennent au commerce, <b>pas à son service</b>.</p><p>Peux-tu me dire ce qui s'ouvrira et ce qui restera fermé, avant qu'il ne m'appelle ?</p><p>Antoine</p>` },
  d4: { n: [2], t: 'Un partenaire connaît nos remises', from: 'thomas', b: `<p>La Brasserie du Port vient de m'appeler. Elle connaît la remise accordée à l'Hôtel des Halles. Au pourcentage près.</p><p>Le fichier <code>remises-partenaires.csv</code> est sur <code>srv-docs</code>, dans <code>/srv/commerce</code>. Seul le <b>commerce</b> doit le lire et le modifier.</p><p>Autre chose : Maya m'a donné le droit de <b>modifier</b> <code>tarifs-2027.csv</code>, elle me l'a montré à l'écran. Le serveur refuse quand même. La boutique, elle, doit pouvoir le lire, pas plus.</p><p>Thomas</p>` },
  d5: { n: [2], t: 'Ce que j\'ai donné', from: 'maya', b: `<p>Je suis propriétaire de ces fichiers, alors j'ai donné des droits quand on m'en demandait. À la boutique en janvier. À Paul en mars, pour une affiche. J'ai oublié de les reprendre.</p><p>Yanis m'a dit avoir « rendu service » à Paul avec un fichier, la semaine dernière. Je ne sais pas ce que ça veut dire.</p><p>Et tout ce que l'on dépose dans <code>echange</code> est visible de n'importe qui sur le serveur. Je voudrais que les <b>nouveaux</b> fichiers y naissent fermés aux autres services, et modifiables par le commerce.</p><p>Maya</p>` },
  d6: { n: [2], t: 'Garder la copie', from: 'marion', b: `<p>Si tu trouves une copie, ne la supprime pas. <b>Déplace-la</b> dans <code>/srv/preuves</code>, sans changer son contenu, lisible par root seulement. C'est peut-être par là que la Brasserie a su, et rien ne le prouve encore.</p><p>Ne coupe pas le dossier public : l'affichage de la boutique s'en sert.</p><p>Marion</p>` },
  d7: { n: [3], t: 'Les fiches de poste', from: 'julie', b: `<h2>Boutique</h2><p><b>Vendeuses et vendeurs</b> (Marie, Julien, Jade, Théo) : vendre, saisir un remboursement, entrer dans la réserve. <b>Théo</b> tient aussi le stock et corrige les écarts.</p><p><b>Sonia</b>, responsable : valide les remboursements, valide l'inventaire, clôture la caisse, ouvre la salle des coffres, entre dans la réserve. Elle ne vend pas.</p><h2>Billetterie</h2><p><b>Guichet</b> (Sarah, Maxime, Carla, Paul, et en renfort Elsa et Lina) : vendre un billet, saisir un remboursement de billet. <b>Elsa</b> gère aussi les abonnements. <b>Lina</b> modifie aussi les tarifs.</p><p><b>Antoine</b>, responsable : valide les remboursements, modifie les tarifs, clôture la caisse, ouvre la salle des coffres.</p><h2>Comptabilité</h2><p><b>Marc</b> rapproche la caisse et la banque. Rien d'autre dans la caisse.</p>` },
  d8: { n: [3], t: 'Trois choses qui ne vont pas ensemble', from: 'claire', b: `<p>Lis bien mes phrases : trois d'entre elles sont des règles, les autres non.</p>`, ph: Object.entries(X.SODW) },
  d9: { n: [3], t: 'Paul, encore deux samedis', from: 'sonia', b: `<p>Paul m'aide encore les samedis 29 mai et 5 juin. Il fera un vrai travail de vendeur : vente, remboursements à saisir, réserve. Après le <b>5 juin</b>, il est à Antoine pour de bon.</p><p>Et samedi soir, si je suis absente, on m'a dit qu'il suffisait de lui « passer Responsable ». Tu me confirmes ?</p><p>Sonia</p>` },
  d10: { n: [3], t: 'Huit rôles, pas un de plus', from: 'karim', b: `<p>Dix rôles pour treize personnes, dont un au nom de Paul et un pour une soirée de gala. Dans deux ans, il y en aura quarante.</p><p>Je veux <b>huit rôles au plus</b>, chacun au nom d'un métier ou d'une tâche, tous portés par quelqu'un. Une personne peut en avoir plusieurs.</p><p>Karim</p>` },
  d11: { n: [4], t: 'Revue des comptes de srv-app01', from: 'marion', b: `<p>Vendredi 28 mai. Notre politique de contrôle d'accès existe, l'auditeur l'a relue, et l'annuaire a sa revue trimestrielle. Les <b>comptes locaux</b> de ce serveur n'y figurent pas. Pour eux, la politique se lit en six lignes :</p><ul><li>Le fichier des RH fait foi : <code>/srv/rh/effectif-2027-05.csv</code>. Les groupes suivent le <b>service actuel</b>.</li><li>Un compte dont la personne est partie est <b>verrouillé et expiré</b>. Jamais supprimé : ses traces servent encore.</li><li>Une connexion <b>après un départ</b> se garde dans <code>/srv/preuves</code>.</li><li>Un contrat court ou un prestataire porte une <b>date d'expiration</b>, calée sur la fin de son contrat.</li><li>Un compte sans propriétaire ne garde aucun privilège.</li><li>Un fichier sans propriétaire en retrouve un.</li></ul><p>Un compte absent du fichier des RH n'est pas forcément un intrus. Regarde à quoi il sert avant de couper.</p><p>Marion</p>` },
  d12: { n: [4], t: 'Les rappels de 7 h', from: 'lea', b: `<p>Les rappels de retard partent chaque matin à 7 h, en semaine. C'est Enzo qui avait écrit le script, pendant son stage. <b>Il ne faut pas que ça s'arrête.</b></p><p>L'application tourne avec le compte <code>svc-pret</code>. Ce serait plus logique que le rappel aussi.</p><p>L'inventaire dans <code>/srv/inventaire</code>, c'était Salma, l'alternante d'avant. Je le reprends : mets-le à mon nom.</p><p>Léa</p>` },
  d13: { n: [4], t: 'Trois précisions', from: 'julie', b: `<p>Clara Besson nous a quittés le 12 mars, en bons termes. Enzo a fini son stage le 25 mars. Yanis termine le 31 mai.</p><p>La dérogation de Paul jusqu'au 5 juin porte sur la <b>caisse</b> de la boutique, pas sur le prêt de matériel.</p><p>Je ne connais personne qui s'appelle « test ».</p><p>Julie</p>` },
  d14: { n: [5], t: 'Le portail des remises, exigence par exigence', from: 'marion', b: `<p>Ce portail remplacera le fichier de Maya. Tout ce que ces phrases ne permettent pas est <b>refusé</b>.</p>`, ph: Object.entries(X.EXI).filter(e => e[0] !== 'E8') },
  d15: { n: [5], t: 'Quand le moteur se tait', from: 'mehdi', b: `<p>Marion et moi avons fait le tour des quatre chemins qui mènent aux remises, papier compris. Voici ce qui compte pour nous :</p>`, ph: Object.entries(X.PW) },
  d16: { n: [5], t: 'Ouverture le 14 juin', from: 'karim', b: `<p>L'éditeur a livré une politique « d'exemple ». Il l'a écrite pour que la démonstration marche. Tu devines la suite.</p><p>La console sait essayer toutes les demandes possibles. Sers-t'en, mais lis les exigences d'abord : elle te dira où ça casse, pas pourquoi.</p><p>Karim</p>` },
  d17: { n: [6], t: 'Un compte que personne n\'a créé', from: 'quentin', b: `<p>Ce matin, <code>getent passwd</code> m'a sorti un compte <code>maint</code> sur <code>srv-app01</code>. Ni Sofiane ni moi ne l'avons créé. Rien ne semble cassé.</p><p>Le journal du serveur est intact. Je n'ai touché à rien.</p><p>Quentin</p>` },
  d18: { n: [6], t: 'Consignes pour l\'enquête', from: 'marion', b: `<ol class="cia-num"><li>Les lignes de la nuit du dimanche 6 juin, de <b>2 h à 3 h</b>, dans <code>/srv/preuves/escalade.log</code>. Rien d'avant, rien d'après.</li><li>Leur empreinte SHA-256 dans <code>/srv/preuves/escalade.log.sha256</code>.</li><li>Seulement ensuite, ferme : plus aucun compte d'UID 0 en dehors de root, plus aucun programme setuid qui n'était pas là avant. Garde le programme trouvé, sans son bit setuid : on l'analysera.</li><li>Le support doit toujours pouvoir <b>relancer</b> <code>pret</code> et <b>lire son journal</b>. Il ne doit plus pouvoir devenir root.</li></ol><p>Marion</p>` },
  d19: { n: [6], t: 'Hugo est au Portugal', from: 'julie', b: `<p>Hugo est en congé du vendredi 4 au mercredi 9 juin. Je l'ai eu au téléphone : son portable est resté dans son casier, au stade, et le casier était ouvert ce matin.</p><p>Il a besoin de son compte jeudi. Sa clé porte le nom de son portable, <code>AUR-LT-0087</code> ; elle est protégée par une phrase secrète qu'il change ce soir avec Léa.</p><p>Julie</p>` },
  d20: { n: [6], t: '10.10.30.77', from: 'mehdi', b: `<p>Cette adresse est un poste de la <b>salle de formation du stade</b>, en libre service. Le badge d'Hugo n'a pas servi dimanche. La porte de la salle était ouverte pour le ménage.</p><p>Je ne sais pas qui était devant l'écran. Personne ne le sait, pour l'instant.</p><p>Mehdi</p>` },
  d21: { n: [7], t: 'Trente minutes', from: 'karim', b: `<p>Mercredi 16 juin. La campagne d'abonnement ouvre à 10 h. Je te laisse <b>srv-abo01 de 6 h 30 à 7 h</b>. À 7 h, plus aucun redémarrage.</p><p>Arrêter puis relancer un service prend du temps : <code>abo-web</code> 8 minutes, <code>abo-paie</code> 12, <code>abo-export</code> 6, <code>abo-mail</code> 4, <code>abo-stat</code> 14. Un redémarrage raté coûte autant qu'un redémarrage réussi. Fais le total.</p><p>Ce que tu ne corriges pas s'écrit, avec un nom et une date.</p><p>Karim</p>` },
  d22: { n: [7], t: 'Ce que je demande aux comptes de service', from: 'marion', b: `<ul><li>Un compte <b>par service</b>, créé pour lui, sans mot de passe utilisable ni shell.</li><li>Jamais root, jamais le compte d'une personne.</li><li>Il ne lit et n'écrit que les fichiers de son service.</li><li>Un secret n'est ni dans l'unité, ni lisible par les autres comptes. Place celui de l'export dans <code>/etc/aurora/abo-export.env</code>.</li></ul><p>Par ordre de danger : ce que <b>le public</b> atteint, puis <b>l'argent</b>, puis les <b>données qui sortent</b>. <code>abo-stat</code> n'écoute aucun port et ne parle à personne.</p><p>Marion</p>` },
  d23: { n: [7], t: 'Les statistiques', from: 'elsa', b: `<p>J'ai besoin des statistiques à 10 h 05, donc <code>abo-stat</code> doit tourner.</p><p>S'il faut attendre pour le corriger, c'est moi qui en réponds, et je suis d'accord <b>jusqu'au 30 juin</b>, pas plus. D'ici là, demande à Léa de relire son journal chaque matin.</p><p>Elsa</p>` },
  d24: { n: [8], t: 'Prouve-le-moi', from: 'karim', b: `<p>Lundi 21 juin. Notre assureur vient mercredi. Le certificat de l'audit ne lui suffit pas : il veut voir un périmètre, celui-ci. Il ne demandera pas si nos accès sont bons. Il demandera <b>comment nous le savons</b>.</p><ul><li><b>srv-app01</b> : un saisonnier est parti vendredi, une règle sudo date de l'ouverture du centre, et le planning tourne en root.</li><li><b>Dossiers du centre de formation</b> : des mineurs. Étiquettes et règle à poser.</li><li><b>Portail des remises</b> : quelqu'un a touché à la politique pendant le week-end. Et il y a une exigence nouvelle.</li><li><b>Revue</b> : huit accès à juger, chacun avec sa pièce.</li></ul><p>L'attestation est signée par la personne qui répond du périmètre. Jamais par celle qui a réglé les droits, ni par quelqu'un dont les accès y figurent. Pour la caisse et le centre, c'est <b>Claire</b>. La règle de Marion prévoit une revue par trimestre, et une à chaque mutation.</p><p>Karim</p>` },
  d25: { n: [8], t: 'Le portail, mis à jour', from: 'marion', b: `<p>Les sept premières exigences n'ont pas changé. La huitième est nouvelle.</p>`, ph: Object.entries(X.EXI) },
  d26: { n: [8], t: 'Des enfants dans les dossiers', from: 'nora', b: `<p>Les <b>fiches de santé</b> et la <b>liste des inscrits</b> parlent de mineurs. Elles sont <b>Confidentiel</b>, catégorie <b>Mineurs</b>. Émilie est la seule habilitée à cette catégorie.</p><p>Les <b>notes de séance</b> restent Interne, sans catégorie : Samir y travaille. Le <b>planning du hall</b> est public.</p><p>Un droit donné par gentillesse ne doit rien y changer. Et rien de ces dossiers ne doit pouvoir glisser vers l'écran du hall, même par distraction.</p><p>Nora</p>` },
  d27: { n: [8], t: 'Le serveur, en trois lignes', from: 'quentin', b: `<ul><li>Le fichier des RH : <code>/srv/rh/effectif-2027-06.csv</code>. Compte parti : verrouillé, expiré, gardé.</li><li>Le service <code>planning</code> ne lit que <code>/srv/formation/planning.csv</code>. Il lui faut un compte à lui, et le droit de lire ce fichier, sans rien d'autre dans le dossier.</li><li>Le redémarrage est libre aujourd'hui, personne n'attend.</li></ul><p>Quentin</p>` },
};
X.docsOf = n => Object.entries(X.DOCS).filter(([, z]) => z.n.includes(n)).map(([id, z]) => ({ id, ...z }));

const one = (v, set, m) => { if (v !== '' && !(v in set)) err(m || 'Choix inconnu.'); return v; };
const need = (z, m) => z || err(m);
const bx = L => need(L.bx, 'Ces systèmes ne sont pas ouverts dans cette mission.'), rb = L => need(L.rb, 'Aucun catalogue de rôles dans cette mission.'), ab = L => need(L.ab, 'Aucune politique dans cette mission.');
const fact = (k, v) => { const z = X.FACT[k] || err('Fait inconnu.'); if (!(+v >= 0 && +v < z[1].length)) err('Valeur inconnue.'); return +v; };
const guard = L => { const t = Object.keys(X.STAFF).map(w => L.rb.sod.filter(z => clash(X.eff(L, w), ...z.k.split('|'))).map(z => w + ':' + z.k)).flat(); return new Set(t); };
const kept = (L, go) => { const b = guard(L), old = JSON.stringify([L.rb.roles, L.rb.as]); go(); const bad = [...guard(L)].find(k => !b.has(k)); if (bad) { [L.rb.roles, L.rb.as] = JSON.parse(old); const [w, k] = bad.split(':'); err(`Refusé par une séparation déclarée : ${X.STAFF[w][0]} pourrait « ${k.split('|').map(g => X.GEST[g][0].toLowerCase()).join(' » et « ')} ».`); } };
const rule = (L, id) => ab(L).rules.find(r => r.id === +id) || err('Règle introuvable.');
const mon = fn => (L, a) => fn(L, a, a.w === 'toy' ? L.toy : need(L.mon, 'Aucun moniteur dans cette mission.'));
const A = {
  read: (L, a) => { if (!X.DOCS[a.id] || !X.DOCS[a.id].n.includes(L.n)) err('Document introuvable.'); L.rd[a.id] = 1; },
  // systèmes à identifier
  'bx.f': (L, a) => { bx(L).f[a.k] = fact(a.k, a.v); },
  'bx.try': (L, a) => { const B = X.BOX[a.b] || err('Système inconnu.'), q = bx(L); const l = { n: ++q.nid, b: a.b, f: clone(q.f), v: B[2](q.f) }; q.log.push(l); if (Object.keys(X.FACT).every(k => l.f[k] === X.PAUL[k])) (q.pv = q.pv || {})[a.b] = 1; if (q.log.length > 90) { const used = Object.values(q.fic).flatMap(z => [z.x, z.y]); const i = q.log.findIndex(z => !used.includes(z.n)); if (i >= 0) q.log.splice(i, 1); } return l; },
  'bx.fic': (L, a) => { const c = bx(L).fic[a.b] || err('Système inconnu.'); if (a.k === 'm') c.m = one(a.v, X.MECH); else if (a.k === 'a') c.a = one(a.v, X.AUTH); else if (a.k === 'x' || a.k === 'y') c[a.k] = +a.v || 0; else err('Champ inconnu.'); },
  'bx.pred': (L, a) => { if (!X.BOX[a.b]) err('Système inconnu.'); bx(L).pred[a.b] = a.v === '' ? null : +a.v; },
  // banc « la même demande »
  'be.f': (L, a) => { L.be.f[a.k] = fact(a.k, a.v); const s = X.six(L.be.f); X.DEFI.forEach(([id, , , t]) => { if (!L.be.d.includes(id) && t(s, L.be.f)) L.be.d.push(id); }); },
  // rôles
  'ro.add': (L, a) => { const n = String(a.n || '').trim().slice(0, 30); if (n.length < 3) err('Donne un nom d\'au moins trois lettres à ce rôle.'); const R0 = rb(L).roles; if (Object.values(R0).some(r => norm(r.n) === norm(n))) err('Un rôle porte déjà ce nom.'); if (Object.keys(R0).length >= 14) err('Quatorze rôles : retire d\'abord ceux qui ne servent plus.'); const id = 'r' + (++L.rb.nid); R0[id] = { n, p: [] }; return id; },
  'ro.name': (L, a) => { const r = rb(L).roles[a.id] || err('Rôle introuvable.'), n = String(a.n || '').trim().slice(0, 30); if (n.length < 3) err('Un nom d\'au moins trois lettres.'); if (Object.entries(L.rb.roles).some(([id, z]) => id !== a.id && norm(z.n) === norm(n))) err('Un rôle porte déjà ce nom.'); r.n = n; },
  'ro.del': (L, a) => { if (!rb(L).roles[a.id]) err('Rôle introuvable.'); delete L.rb.roles[a.id]; Object.keys(L.rb.as).forEach(w => { L.rb.as[w] = L.rb.as[w].filter(z => z.r !== a.id); }); },
  'ro.p': (L, a) => { const r = rb(L).roles[a.id] || err('Rôle introuvable.'); if (!X.PERM[a.p]) err('Droit inconnu.'); kept(L, () => { const i = L.rb.roles[a.id].p.indexOf(a.p); if (i >= 0) r.p.splice(i, 1); else r.p.push(a.p); }); },
  'as.tog': (L, a) => { const l = rb(L).as[a.w] || err('Personne inconnue.'); if (!L.rb.roles[a.r]) err('Rôle introuvable.'); kept(L, () => { const i = l.findIndex(z => z.r === a.r); if (i >= 0) l.splice(i, 1); else l.push({ r: a.r, end: '' }); }); },
  'as.end': (L, a) => { const z = (rb(L).as[a.w] || []).find(q => q.r === a.r) || err('Cette personne ne porte pas ce rôle.'); if (a.v && !/^20\d\d-\d\d-\d\d$/.test(a.v)) err('Date attendue : jour, mois, année.'); z.end = a.v || ''; },
  'sod.add': (L, a) => { rb(L); if (!X.GEST[a.a] || !X.GEST[a.b] || a.a === a.b) err('Choisis deux gestes différents.'); if (!X.SODW[a.w]) err('Cite la phrase de Claire qui l\'impose.'); const k = X.sodKey(a.a, a.b); if (L.rb.sod.some(z => z.k === k)) err('Cette séparation est déjà déclarée.'); if (L.rb.sod.length >= 6) err('Six séparations au plus.'); L.rb.sod.push({ k, w: a.w }); },
  'sod.del': (L, a) => { rb(L).sod = L.rb.sod.filter(z => z.k !== a.k); }, 'ro.run': L => { rb(L).ran = X.rbSig(L); },
  // politique
  'ab.add': L => { if (ab(L).rules.length >= X.MAXR) err(`Douze règles au plus. Retire d'abord celle qui ne sert à rien.`); const id = L.ab.nid++; L.ab.rules.push({ id, eff: 'permit', c: [['', '=', '']], e: '' }); return id; }, 'ab.del': (L, a) => { rule(L, a.id); L.ab.rules = L.ab.rules.filter(r => r.id !== +a.id); },
  'ab.mv': (L, a) => { const r = rule(L, a.id), l = L.ab.rules, i = l.indexOf(r), j = i + a.d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; }, 'ab.eff': (L, a) => { rule(L, a.id).eff = one(a.v, X.EFF) || err('Choisis un effet.'); }, 'ab.e': (L, a) => { rule(L, a.id).e = one(a.v, X.EXI); },
  'ab.c': (L, a) => { const c = rule(L, a.id).c[a.i] || err('Condition introuvable.'); if (a.k === 0) { if (a.v !== '' && !X.ATT[a.v]) err('Attribut inconnu.'); c[0] = a.v; c[2] = ''; } else if (a.k === 1) c[1] = a.v === '≠' ? '≠' : '='; else { if (a.v !== '' && !(X.ATT[c[0]] || [0, []])[1].includes(a.v) && !(a.v[0] === '@' && X.ATT[a.v.slice(1)] && X.ATT[a.v.slice(1)][1].join() === (X.ATT[c[0]] || [0, []])[1].join())) err('Valeur impossible pour cet attribut.'); c[2] = a.v; } },
  'ab.c+': (L, a) => { const r = rule(L, a.id); if (r.c.length >= 5) err('Cinq conditions au plus par règle.'); r.c.push(['', '=', '']); }, 'ab.c-': (L, a) => { const r = rule(L, a.id); if (r.c.length < 2) err('Une règle sans condition s\'appliquerait à tout le monde. Retire plutôt la règle.'); r.c.splice(a.i, 1); },
  'ab.alg': (L, a) => { ab(L).alg = one(a.v, X.ALG) || err('Choisis un algorithme.'); }, 'ab.def': (L, a) => { ab(L).def = a.v === 'permit' ? 'permit' : 'deny'; }, 'ab.run': L => { ab(L).ran = X.abSig(L); return X.diff(L.ab, L.n); },
  'ab.path': (L, a) => { if (!X.PATH[a.w]) err('Chemin inconnu.'); ab(L).path[a.w] = one(a.v, X.PEP); }, 'ab.pw': (L, a) => { if (!X.PATH[a.w]) err('Chemin inconnu.'); ab(L).pw[a.w] = one(a.v, X.PW); },
  // moniteur à étiquettes
  act: mon((L, a, D) => M.act(D, a.s, a.o, a.op, '')), rule: mon((L, a, D) => { M.rule(D, a.k, a.on); if (a.w === 'toy') M.reset(D); }), ses: mon((L, a, D) => M.session(D, a.s, +a.c, a.cats)), clear: mon((L, a, D) => M.reset(D)),
  lab: mon((L, a, D) => { if (a.w !== 'toy' && !(a.kind === 'o' && X.EDIT.includes(a.id) && 'ck'.includes(a.f))) err('Cette étiquette n\'est pas de ton ressort.'); if (a.f === 'k' && a.v.some(k => !D.cats.includes(k))) err('Catégorie inconnue.'); M.label(D, a.kind, a.id, a.f, a.v); }), hunt: L => { need(L.mon, 'Aucun moniteur dans cette mission.'); L.hunt = X.monSig(L); return X.monIssues(L); },
  // revue finale
  rv: (L, a) => { if (L.n !== 8 || !X.REVUE[a.id]) err('Accès introuvable.'); const r = L.rv[a.id] = L.rv[a.id] || { d: '', p: '' }; if (a.k === 'd') r.d = one(a.v, X.RDEC); else r.p = one(a.v, X.RPC); }, 'rv.run': L => { if (L.n !== 8) err('Aucune revue dans cette mission.'); if (!Object.keys(X.REVUE).every(id => L.rv[id] && L.rv[id].d && L.rv[id].p)) err('Il manque une décision ou une pièce. Une revue incomplète ne se rejoue pas.'); L.rvran = X.rvSig(L); }, at: (L, a) => { if (L.n !== 8 || !X.ATT8[a.k]) err('Champ inconnu.'); L.at[a.k] = one(a.v, X.ATT8[a.k]); },
};
X.act = (L, op, a = {}) => { const fn = A[op]; if (!fn) err('Action inconnue : ' + op); return fn(L, a); };

const F0 = () => ({ own: 0, hab: 1, role: 0, svc: 1, hour: 0, site: 0, dev: 0 });
X.createLab = spec => {
  const n = (spec && spec.n) || 1;
  return {
    v: 1, n, day: X.DAYS[n], ui: { route: (spec && spec.route) || 'home' }, rd: {}, be: { f: F0(), d: [] }, toy: toy(), mon: n === 8 ? L8() : null, hunt: '', R: {}, ev: [],
    bx: n === 1 ? { f: F0(), log: [], nid: 0, pred: {}, fic: Object.fromEntries(Object.keys(X.BOX).map(b => [b, { m: '', a: '', x: 0, y: 0 }])) } : null, rb: n === 3 ? { roles: ROLES0(), as: AS0(), sod: [], ran: '', nid: 10 } : null, ab: n === 5 ? AB5() : n === 8 ? AB8() : null,
    rv: {}, rvran: '', at: { dec: '', who: '', rev: '' }, sys: X.SYS[n] ? X.SYS[n]() : null,
  };
};
X.snapshot = L => JSON.stringify({ ...L, R: {} });
X.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || L.v !== 1 || !L.toy) throw new Error('Sauvegarde illisible'); return L; };
X.api = { act: X.act, M, S };
})(typeof window !== 'undefined' ? window : globalThis);

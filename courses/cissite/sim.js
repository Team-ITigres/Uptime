/* Uptime · Le site, le bâtiment et les personnes (CISSP 3.8, 3.9, 7.14, 7.15) — modèle métier sans DOM de l'outil fictif « Enceinte ».
   Un plan de bâtiment est un graphe : des zones reliées par des passages. Un intrus cherche le chemin où il lui reste le plus de temps ;
   il est arrêté si ce qu'il lui reste à franchir APRÈS la première alerte dure au moins autant que le trajet de la garde.
   Rien n'est stocké comme « juste » : chemins, marges, feux, évacuations, voyages et crises sont recalculés à chaque lecture.
   Toute modification passe par CST.act(L, op, args). L est du JSON pur. Durées et prix : valeurs d'exercice, à mesurer sur un vrai site. */
(function (G) {
'use strict';
const CST = G.CST = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').replace(/[  ]/g, ' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const grp = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const num = (x, dec = 0) => { const v = +x || 0; const [i, d] = Math.abs(v).toFixed(dec).split('.'); return (v < 0 ? '−' : '') + grp(i) + (d && +d ? ',' + d.replace(/0+$/, '') : ''); };
const eur = x => num(Math.round(x)) + ' €';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const frText = x => x.split(/(<[^>]*>)/).map((p, i) => (i % 2 ? p : p.replace(/(\d) (?=\d{3}(?!\d))/g, '$1 ').replace(/(\d) (?=[€%])/g, '$1 ').replace(/« /g, '« ').replace(/ (?=[»:;?!])/g, ' '))).join('');
const frAll = o => { Object.keys(o).forEach(k => { if (typeof o[k] === 'string') o[k] = frText(o[k]); else if (o[k] && typeof o[k] === 'object') frAll(o[k]); }); return o; };
class CstError extends Error { constructor(m) { super(m); this.cst = true; } }
const err = m => { throw new CstError(m); };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  n: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; },
  fr: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'; },
  long: s => { if (isNaN(DT.n(s))) return '—'; const [y, m, d] = s.split('-').map(Number); return `${DOW[new Date(DT.n(s) * 864e5).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; },
};
const hm = (base, add) => { const t = base + add; return `${p2(Math.floor(t / 60) % 24)} h ${p2(t % 60)}`; };
const dur = s => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ' ' + p2(s % 60) + ' s' : ''}`);
CST.util = { clone, esc, norm, num, eur, clamp, DT, err, p2, frAll, hm, dur };

// ===================================================================== personnes
CST.PEOPLE = {
  me: ['Toi', 'Administrateur d\'Aurora'], kh: ['Karim Haddad', 'Directeur des systèmes d\'information'], mc: ['Marion Chevalier', 'Responsable de la sécurité (RSSI)'],
  gb: ['Gérard Blanc', 'Président et directeur général'], cd: ['Claire Dubois', 'Directrice administrative et financière'], mb: ['Mehdi Bouzid', 'Responsable de la sûreté du stade'],
  ar: ['Antoine Renaud', 'Responsable de la billetterie'], ab: ['Amandine Brun', 'Directrice des ressources humaines'], nb: ['Nora Belkacem', 'Déléguée à la protection des données (DPO)'],
  sb: ['Sofiane Benali', 'Administrateur systèmes et réseaux'], ql: ['Quentin Lemaire', 'Administrateur systèmes et réseaux'], bo: ['Blandine Orsel', 'Agente de sûreté, équipe de nuit'],
  pl: ['Perrine Lacaze', 'Chargée de travaux, bureau d\'études Parement'],
};
CST.who = id => (CST.PEOPLE[id] || ['—'])[0];
CST.role = id => (CST.PEOPLE[id] || ['', '—'])[1];

// ===================================================================== le plan du bâtiment Est
/* r = [x, y, largeur, hauteur] dans un dessin de 760 × 440 ; l = couche, de la rue vers le plus protégé. */
CST.ZONES = {
  RUE: { t: 'Rue', l: 0, c: [380, 424] }, TER: { t: 'Cour', l: 1, r: [34, 26, 692, 376], c: [92, 330] },
  HAL: { t: 'Accueil', l: 2, r: [150, 256, 140, 104] }, BUR: { t: 'Bureaux', l: 2, r: [290, 256, 180, 104] }, LIV: { t: 'Livraisons', l: 2, r: [150, 84, 120, 120] },
  COU: { t: 'Couloir', l: 2, r: [150, 204, 500, 52] }, E1: { t: 'Salle serveurs E1', l: 3, r: [270, 84, 150, 120] }, ARC: { t: 'Supports', l: 3, r: [420, 84, 110, 120] },
  PRE: { t: 'Preuves', l: 3, r: [530, 84, 120, 120] }, BRA: { t: 'Brassage', l: 3, r: [470, 256, 84, 104] }, TEC: { t: 'Énergie', l: 3, r: [554, 256, 96, 104] },
};
Object.values(CST.ZONES).forEach(z => { if (!z.c) z.c = [z.r[0] + z.r[2] / 2, z.r[1] + z.r[3] / 2]; });
/* d = secondes pour franchir le passage sans clé, la nuit, avec des outils courants (exercice). */
CST.PASS = {
  P1: { t: 'Portail des véhicules', a: 'RUE', b: 'TER', d: 15, xy: [250, 402], k: 'portail' }, P2: { t: 'Clôture', a: 'RUE', b: 'TER', d: 10, xy: [34, 200], k: 'cloture' },
  P3: { t: 'Entrée du public', a: 'TER', b: 'HAL', d: 30, xy: [220, 360], k: 'porte' }, P4: { t: 'Rideau des livraisons', a: 'TER', b: 'LIV', d: 40, xy: [150, 144], k: 'rideau' },
  P5: { t: 'Fenêtre des bureaux', a: 'TER', b: 'BUR', d: 20, xy: [380, 360], k: 'fenetre' }, P6: { t: 'Porte accueil-couloir', a: 'HAL', b: 'COU', d: 40, xy: [220, 256], k: 'porte' },
  P7: { t: 'Porte livraisons-couloir', a: 'LIV', b: 'COU', d: 30, xy: [210, 204], k: 'porte' }, P8: { t: 'Porte des bureaux', a: 'BUR', b: 'COU', d: 10, xy: [380, 256], k: 'porte' },
  P9: { t: 'Porte de la salle E1', a: 'COU', b: 'E1', d: 60, xy: [320, 204], k: 'porte' }, P10: { t: 'Porte des supports', a: 'COU', b: 'ARC', d: 45, xy: [475, 204], k: 'porte' },
  P11: { t: 'Porte des preuves', a: 'COU', b: 'PRE', d: 45, xy: [590, 204], k: 'porte' }, P12: { t: 'Porte du brassage', a: 'COU', b: 'BRA', d: 30, xy: [512, 256], k: 'porte' },
  P13: { t: 'Porte extérieure du local énergie', a: 'TER', b: 'TEC', d: 40, xy: [602, 360], k: 'porte' }, P14: { t: 'Porte énergie-couloir', a: 'TEC', b: 'COU', d: 40, xy: [602, 256], k: 'porte' },
  P15: { t: 'Faux plafond au-dessus de E1', a: 'COU', b: 'E1', d: 45, xy: [388, 204], k: 'plafond' }, P16: { t: 'Sortie de secours du couloir', a: 'COU', b: 'TER', d: 60, xy: [650, 230], k: 'secours' },
};
const DOORS = ['P3', 'P6', 'P7', 'P8', 'P9', 'P10', 'P11', 'P12', 'P13', 'P14', 'P16'], INNER = ['HAL', 'BUR', 'LIV', 'COU', 'E1', 'ARC', 'PRE', 'BRA', 'TEC'];
/* d = retard ajouté ; det = 'tot' (avant de franchir) ou 'tard' (une fois ouvert) ; el = verrou électrique ; g = un seul équipement par groupe. */
CST.EQ = {
  clo: { t: 'Clôture de 2,40 m avec bavolets', f: 'Retarder', c: 14000, on: ['P2'], d: 35, w: 'Elle ralentit l\'escalade. Seule, elle ne prévient personne.' },
  cable: { t: 'Détection sur la clôture', f: 'Détecter', c: 9000, on: ['P2'], det: 'tot', w: 'Elle réagit aux vibrations et à la coupe, avant le passage. Elle ne couvre pas le portail.' },
  borne: { t: 'Bornes anti-véhicule', f: 'Retarder', c: 12000, on: ['P1', 'P3'], w: 'Fixes, elles arrêtent une voiture lancée, et tout autre véhicule.' },
  lum: { t: 'Éclairage de la cour', f: 'Dissuader', c: 6000, on: ['TER'], w: 'Il gêne l\'intrus et permet aux caméras de voir la nuit.' },
  cam: { t: 'Caméra enregistrée', f: 'Enquêter', c: 2500, on: ['TER'].concat(INNER), w: 'Elle garde des images. Personne ne les regarde en direct.' },
  cama: { t: 'Caméra avec alerte au poste', f: 'Détecter', c: 5000, on: ['TER', 'HAL', 'COU', 'BUR', 'LIV'], w: 'Elle prévient le poste de garde. Dans la cour, il lui faut de la lumière.' },
  con: { t: 'Contact d\'ouverture', f: 'Détecter', c: 600, on: ['P1', 'P4'].concat(DOORS), det: 'tard', w: 'Il signale que la porte s\'est ouverte, donc une fois l\'obstacle franchi.' },
  vol: { t: 'Détecteur de mouvement', f: 'Détecter', c: 900, on: INNER, w: 'Il voit l\'intrus dans la pièce. Actif la nuit seulement.' },
  bri: { t: 'Détecteur de bris de vitre', f: 'Détecter', c: 700, on: ['P5'], det: 'tard', w: 'Il entend la vitre céder.' },
  film: { t: 'Vitrage retardateur', f: 'Retarder', c: 3500, on: ['P5'], d: 60, w: 'La vitre se fend, elle reste en place.' },
  rid: { t: 'Rideau métallique renforcé', f: 'Retarder', c: 4000, on: ['P4'], d: 80, w: 'Il double le temps passé à découper.' },
  renf: { t: 'Porte pleine et serrure renforcée', f: 'Retarder', c: 3500, on: DOORS.filter(p => p !== 'P16'), d: 90, w: 'Porte, cadre, gonds et serrure ensemble : le plus faible des quatre décide.' },
  dal: { t: 'Cloison montée jusqu\'à la dalle', f: 'Retarder', c: 5000, on: ['P15'], d: 240, w: 'Un mur arrêté au faux plafond laisse un passage au-dessus de la porte.' },
  bad: { t: 'Lecteur de badge', f: 'Empêcher', c: 1800, on: DOORS.filter(p => p !== 'P16'), g: 'id', el: true, w: 'Il identifie le badge, pas la personne qui le tient.' },
  pin: { t: 'Lecteur de badge et code', f: 'Empêcher', c: 2400, on: DOORS.filter(p => p !== 'P16'), g: 'id', el: true, w: 'Deux facteurs : un badge volé ne suffit plus.' },
  sas: { t: 'Sas à deux portes', f: 'Empêcher', c: 15000, on: ['P6', 'P9'], g: 'pas', el: true, d: 20, w: 'Une porte ne s\'ouvre que si l\'autre est fermée, et une seule personne entre à la fois.' },
  tour: { t: 'Tourniquet à hauteur de hanche', f: 'Empêcher', c: 6000, on: ['P6'], g: 'pas', w: 'Il compte et ralentit les passages. Hauteur : un mètre. Largeur : 55 centimètres.' },
  pan: { t: 'Sortie libre par simple poussée', f: 'Protéger les personnes', c: 900, on: DOORS, w: 'De l\'intérieur, la porte s\'ouvre à la main, sans badge, sans clé et sans courant.' },
  leu: { t: 'Fausse caméra', f: 'Dissuader', c: 200, on: ['TER', 'HAL'], w: 'Elle impressionne ceux qui ne savent pas la reconnaître.' },
  gar: { t: 'Agent sur place toute la nuit', f: 'Intervenir', c: 38000, on: ['TER'], w: 'L\'intervention passe de 4 minutes à 1 minute 30. Coût pour un an.' },
  cha: { t: 'Chaîne et cadenas', f: 'Retarder', c: 0, on: ['P16'], d: 120, w: 'Posée après un vol. De l\'intérieur aussi, la porte reste fermée.' },
};
const EQS = CST.EQ;
const TASK = 45, MOVE = 10;
const eqAt = (L, x) => L.plan.eq[x] || [];
const hasEq = (L, x, e) => eqAt(L, x).includes(e);
const electric = (L, p) => eqAt(L, p).some(e => EQS[e].el);
CST.hasEq = hasEq; CST.electric = electric;
CST.resp = L => (hasEq(L, 'TER', 'gar') ? 90 : L.plan.resp);
CST.planCost = L => Object.entries(L.plan.eq).reduce((s, [x, l]) => s + l.filter(e => !((CST.sc(L).eq || {})[x] || []).includes(e)).reduce((a, e) => a + EQS[e].c, 0), 0);
CST.delay = (L, p, ctx = {}) => {
  if (ctx.cut && electric(L, p) && (L.plan.fail[p] || 'safe') === 'safe') return 0;
  return CST.PASS[p].d + eqAt(L, p).reduce((s, e) => s + (EQS[e].d || 0), 0);
};
const zoneSees = (L, z) => hasEq(L, z, 'vol') || (hasEq(L, z, 'cama') && (z !== 'TER' || hasEq(L, 'TER', 'lum')));
/* Tous les chemins sans repasser deux fois au même endroit. */
const paths = target => { const out = []; const go = (z, seen, acc) => { if (z === target) { out.push(acc); return; } Object.entries(CST.PASS).forEach(([p, P]) => { const n = P.a === z ? P.b : P.b === z ? P.a : null; if (!n || seen.includes(n)) return; go(n, seen.concat(n), acc.concat([[p, n]])); }); }; go('RUE', ['RUE'], []); return out; };
const PATHS = { E1: paths('E1'), PRE: paths('PRE') };
/* Une marche : la première alerte lance le chronomètre de la garde ; m = temps qu'il reste alors à l'intrus avant de repartir. */
CST.walk = (L, path, ctx = {}) => {
  let det = null, m = 0, t = 0; const steps = [];
  path.forEach(([p, z]) => {
    const d = CST.delay(L, p, ctx), early = eqAt(L, p).some(e => EQS[e].det === 'tot'), late = eqAt(L, p).some(e => EQS[e].det === 'tard');
    if (early && !det) det = { at: p, t }; if (det) m += d; t += d; steps.push({ p, d, t });
    if (late && !det) det = { at: p, t }; if (zoneSees(L, z) && !det) det = { at: z, t }; if (det) m += MOVE; t += MOVE;
  });
  if (det) m += TASK; t += TASK;
  return { path, det, m, t, steps };
};
CST.night = (L, target, ctx = {}) => { let w = null; PATHS[target].forEach(p => { const r = CST.walk(L, p, ctx); if (!w || r.m < w.m || (r.m === w.m && r.t < w.t)) w = r; }); w.resp = CST.resp(L); w.ok = !!w.det && w.m >= w.resp; return w; };
const DAYP = [['P1', 'TER'], ['P3', 'HAL'], ['P6', 'COU'], ['P9', 'E1']];
const tell = r => (r.det ? `Première alerte : ${lab(r.det.at)}. Il lui reste ${dur(r.m)}, la garde met ${dur(r.resp)}.` : 'Personne n\'est prévenu. Il repart sans avoir été vu.');
const lab = x => (CST.PASS[x] ? CST.PASS[x].t : CST.ZONES[x] ? CST.ZONES[x].t : x).replace(/^./, c => c.toLowerCase());
CST.lab = lab;
CST.INT = {
  N1: { t: 'Cambrioleur outillé, 3 h du matin', g: 'Il veut un serveur de la salle E1. Il choisit le chemin où l\'alerte vient le plus tard.', run: L => { const r = CST.night(L, 'E1'); return Object.assign(r, { txt: tell(r) }); } },
  N2: { t: 'Le même, vers le local des preuves', g: 'Il cherche un scellé qui l\'accuse.', run: L => { const r = CST.night(L, 'PRE'); return Object.assign(r, { txt: tell(r) }); } },
  J1: { t: 'Le suiveur, 9 h 05', g: 'Il entre derrière un salarié qui lui tient la porte, des cartons plein les bras.', run: L => { const s = hasEq(L, 'P6', 'sas') ? 'P6' : hasEq(L, 'P9', 'sas') ? 'P9' : null; return { ok: !!s, path: DAYP, stop: s, txt: s ? `Le sas ne laisse entrer qu'une personne : ${lab(s)}.` : hasEq(L, 'P6', 'tour') ? 'Il enjambe le tourniquet en souriant. Il est dans E1.' : 'Chaque porte s\'est ouverte pour quelqu\'un d\'autre. Il est dans E1.' }; } },
  J2: { t: 'Badge volé, 19 h 30', g: 'Il utilise le badge d\'un agent d\'entretien, valable partout.', run: L => { const s = hasEq(L, 'P6', 'pin') ? 'P6' : hasEq(L, 'P9', 'pin') ? 'P9' : null; return { ok: !!s, path: DAYP, stop: s, txt: s ? `Le lecteur demande un code qu'il ne connaît pas : ${lab(s)}.` : 'Le lecteur reconnaît le badge. Il ne sait pas qui le tient.' }; } },
  J3: { t: 'Faux livreur, 14 h', g: 'Le rideau est levé pour une livraison. Il pose son colis et continue.', run: L => { const s = hasEq(L, 'P7', 'bad') || hasEq(L, 'P7', 'pin'); return { ok: s, path: [['P1', 'TER'], ['P4', 'LIV'], ['P7', 'COU']], stop: s ? 'P7' : null, txt: s ? 'La zone de livraison s\'arrête là : la porte du couloir demande un badge.' : 'La porte du couloir n\'est pas contrôlée. Il se promène dans le bâtiment.' }; } },
  V1: { t: 'Voiture lancée contre l\'entrée', g: 'La façade vitrée est à douze mètres de la rue, dans l\'axe du portail.', run: L => { const s = hasEq(L, 'P3', 'borne') ? 'P3' : hasEq(L, 'P1', 'borne') ? 'P1' : null; return { ok: !!s, path: [['P1', 'TER'], ['P3', 'HAL']], stop: s, txt: s ? `Les bornes arrêtent la voiture : ${lab(s)}.` : 'Elle traverse la façade et s\'arrête dans l\'accueil.' }; } },
  C1: { t: 'Courant coupé depuis la rue, 3 h', g: 'Le coffret électrique est dehors. L\'alarme tient sur batterie, pas les verrous électriques.', run: L => { const r = CST.night(L, 'E1', { cut: true }), open = electric(L, 'P9') && (L.plan.fail.P9 || 'safe') === 'safe'; r.ok = r.ok && !open; return Object.assign(r, { txt: open ? 'Sans courant, le verrou de E1 se libère : il n\'a qu\'à pousser.' : tell(r) }); } },
};
/* Sortir : de chaque pièce occupée jusqu'à la cour, sans badge ni clé. Le local énergie et le rideau ne servent pas de sortie. */
const canOut = (L, p) => { const P = CST.PASS[p]; if (P.k !== 'porte' && P.k !== 'secours') return false; if (['P13', 'P14'].includes(p)) return false; const l = eqAt(L, p); if (l.includes('cha')) return false; return !(l.some(e => EQS[e].el) || l.includes('renf')) || l.includes('pan'); };
CST.exitFrom = (L, z) => { const Q = [[z, []]], seen = new Set([z]); while (Q.length) { const [x, acc] = Q.shift(); if (x === 'TER') return acc; Object.entries(CST.PASS).forEach(([p, P]) => { const n = P.a === x ? P.b : P.b === x ? P.a : null; if (!n || n === 'RUE' || seen.has(n) || !canOut(L, p)) return; seen.add(n); Q.push([n, acc.concat([[p, n]])]); }); } return null; };
const OCC = ['HAL', 'BUR', 'LIV', 'COU', 'E1', 'ARC', 'PRE', 'BRA'];
CST.USE = {
  evac: { t: 'Tout le monde peut sortir', run: L => { const ko = OCC.filter(z => !CST.exitFrom(L, z)); const long = !CST.PASS.P16 || hasEq(L, 'P16', 'cha'); return { ok: !ko.length && !long, txt: long ? 'La sortie de secours du couloir est enchaînée.' : ko.length ? `Pas de sortie libre depuis : ${ko.map(lab).join(', ')}.` : 'De chaque pièce, on sort en poussant une porte.' }; } },
  pomp: { t: 'Les pompiers entrent dans la cour', run: L => { const k = hasEq(L, 'P1', 'borne'); return { ok: !k, txt: k ? 'Des bornes fixes barrent le portail : l\'échelle reste dans la rue.' : 'Le portail laisse passer un camion.' }; } },
  pmr: { t: 'Un visiteur en fauteuil atteint les bureaux', run: L => { const k = hasEq(L, 'P6', 'tour'); return { ok: !k, txt: k ? 'Le tourniquet bloque le fauteuil roulant.' : 'Le passage est assez large.' }; } },
  liv: { t: 'Les livraisons continuent', run: L => ({ ok: !hasEq(L, 'P1', 'borne'), txt: hasEq(L, 'P1', 'borne') ? 'Le camion ne franchit plus le portail.' : 'Le livreur décharge dans la zone de livraison.' }) },
  priv: { t: 'Personne n\'est filmé à son poste', run: L => { const k = hasEq(L, 'BUR', 'cam') || hasEq(L, 'BUR', 'cama'); return { ok: !k, txt: k ? 'Une caméra filme les salariés en continu à leur bureau.' : 'Les caméras visent les accès, pas les bureaux.' }; } },
};
CST.planSig = L => JSON.stringify([Object.keys(L.plan.eq).sort().map(k => [k, L.plan.eq[k].slice().sort()]), Object.keys(L.plan.fail).sort().map(k => [k, L.plan.fail[k]])]);
CST.planRes = L => ({ int: Object.keys(CST.INT).map(k => [k, CST.INT[k].run(L)]), use: Object.keys(CST.USE).map(k => [k, CST.USE[k].run(L)]) });

/* Où un intrus gagne-t-il du temps ? La marge la plus courte pour chaque façon d'entrer. */
CST.margins = (L, target = 'E1') => ['P1', 'P2'].flatMap(f => ['P3', 'P4', 'P5', 'P13', 'P16'].map(p => { let w = null; PATHS[target].filter(x => x[0][0] === f && x[1][0] === p).forEach(x => { const r = CST.walk(L, x); if (!w || r.m < w.m || (r.m === w.m && r.t < w.t)) w = r; }); return { f, p, m: w.m, det: w.det, path: w.path, ok: !!w.det && w.m >= CST.resp(L) }; }));
/* Sortir quand un endroit est en feu : même recherche, sans les pièces ni les portes condamnées. */
CST.escape = (L, from, fire) => { const Q = [[from, []]], seen = new Set([from]); while (Q.length) { const [x, acc] = Q.shift(); if (x === 'TER') return acc; Object.entries(CST.PASS).forEach(([p, P]) => { const n = P.a === x ? P.b : P.b === x ? P.a : null; if (!n || n === 'RUE' || seen.has(n) || n === fire || !canOut(L, p)) return; seen.add(n); Q.push([n, acc.concat([[p, n]])]); }); } return null; };

// ===================================================================== les abords : prévenir par l'aménagement (CPTED), bac à sable
CST.ABO = {
  haie: { t: 'Haie le long de la façade', p: 'vue', o: ['Deux mètres de haut', 'Un mètre de haut'], w: ['Un homme debout s\'y cache.', 'Depuis les bureaux, on voit toute la cour.'] },
  vitre: { t: 'Vitres de l\'accueil', p: 'vue', o: ['Couvertes d\'affiches', 'Dégagées'], w: ['L\'agent d\'accueil ne voit plus dehors, et personne ne le voit.', 'On voit et on est vu.'] },
  lampe: { t: 'Éclairage de la cour', p: 'vue', o: ['Un projecteur très puissant', 'Plusieurs lampes régulières'], w: ['Il éblouit et creuse des ombres noires juste à côté.', 'Peu d\'ombres : un visage se reconnaît.'] },
  allee: { t: 'Chemin des visiteurs', p: 'acces', o: ['La cour s\'ouvre de tous côtés', 'Une allée mène à l\'accueil'], w: ['Un inconnu près du rideau de livraison n\'a rien d\'étonnant.', 'Celui qui quitte l\'allée se remarque.'] },
  poub: { t: 'Conteneurs à déchets', p: 'acces', o: ['Contre le mur, sous le toit', 'À huit mètres du mur'], w: ['Un marchepied vers le toit, et du feu près de la façade.', 'Ils ne servent plus d\'échelle.'] },
  sol: { t: 'Limite entre la rue et la cour', p: 'terr', o: ['Même bitume, aucun panneau', 'Pavés, muret et panneau « Aurora »'], w: ['Personne ne sait où commence le terrain privé.', 'On sait que l\'on entre chez quelqu\'un.'] },
  soin: { t: 'Entretien', p: 'terr', o: ['Tag de l\'été dernier, lampe cassée', 'Réparé dans la semaine'], w: ['Le lieu semble abandonné : le suivant se sent libre.', 'Quelqu\'un s\'occupe de cet endroit, et cela se voit.'] },
};
CST.ABP = { vue: ['Surveillance naturelle', 'natural surveillance'], acces: ['Contrôle naturel des accès', 'natural access control'], terr: ['Affirmation du territoire', 'territorial reinforcement'] };
CST.aboScore = L => Object.keys(CST.ABP).map(p => { const k = Object.keys(CST.ABO).filter(x => CST.ABO[x].p === p); return [p, k.filter(x => L.abo[x]).length, k.length]; });

// ===================================================================== le banc d'énergie : bac à sable
CST.ENQ = { para: { t: 'Parafoudre', w: 'Détourne un pic très bref vers la terre.' }, ond: { t: 'Onduleur', w: 'Fournit une énergie propre et tient dix minutes.' }, grp: { t: 'Groupe électrogène', w: 'Démarre en quinze secondes, tient tant qu\'il a du carburant.' }, deux: { t: 'Deuxième arrivée, autre tracé', w: 'Un second chemin depuis un autre poste.' }, abv: { t: 'Double alimentation des serveurs', w: 'Chaque serveur a deux prises, sur deux circuits.' }, clim: { t: 'Climatiseur de secours, sur le groupe', w: 'Prend le relais si le premier s\'arrête.' } };
CST.ENV = {
  pic: { t: 'La foudre tombe à deux cents mètres', en: 'spike', curve: 'pic', run: e => (e.para ? [1, 'Le parafoudre encaisse le pic.'] : e.ond ? [0, 'L\'onduleur a pris le pic à la place des serveurs. Il est mort.'] : [0, 'Trois alimentations grillées.']) },
  creux: { t: 'Un ascenseur démarre, la lumière baisse une seconde', en: 'sag', curve: 'creux', run: e => (e.ond ? [1, 'L\'onduleur comble le creux.'] : [0, 'Deux serveurs redémarrent. Le groupe n\'a pas eu le temps de se réveiller.']) },
  basse: { t: 'Canicule : 200 volts au lieu de 230 pendant trois heures', en: 'brownout', curve: 'basse', run: e => (e.ond && e.grp ? [1, 'L\'onduleur corrige, puis le groupe prend le relais.'] : e.ond ? [0, 'La batterie se vide en dix minutes, puis les serveurs souffrent.'] : [0, 'Les alimentations chauffent. Une baie s\'arrête.']) },
  long: { t: 'Tout le quartier est dans le noir pendant six heures', en: 'blackout', curve: 'long', run: e => (e.ond && e.grp ? [1, 'L\'onduleur couvre les quinze secondes du démarrage, le groupe fait le reste.'] : e.grp ? [0, 'Le groupe démarre. Pendant quinze secondes, tout s\'est éteint.'] : e.ond ? [0, 'Dix minutes de sursis : assez pour arrêter proprement, pas pour continuer.'] : [0, 'Arrêt brutal.']) },
  pelle: { t: 'Une pelleteuse arrache le câble de l\'avenue', en: 'blackout', curve: 'long', run: e => (e.deux || (e.ond && e.grp) ? [1, e.deux ? 'Le courant arrive par l\'autre rue.' : 'Le groupe tient. Il faudra livrer du carburant pendant trois jours.'] : [0, 'Trois jours sans courant.']) },
  ondp: { t: 'L\'onduleur tombe en panne', en: 'fault', curve: 'creux', run: e => (e.abv ? [1, 'L\'autre circuit porte les serveurs.'] : e.ond ? [0, 'Tout passait par lui : tout s\'arrête.'] : [0, 'Tu n\'as pas d\'onduleur. La panne suivante sera directe.']) },
  chaud: { t: 'Le climatiseur s\'arrête un dimanche d\'août', en: 'HVAC failure', curve: 'chaud', run: e => (e.clim ? [1, 'Le second climatiseur tient la salle à 25 °C.'] : [0, '34 °C au bout d\'une heure. Le courant est parfait, les serveurs s\'arrêtent.']) },
};
CST.enRes = L => Object.keys(CST.ENV).map(k => { const [ok, txt] = CST.ENV[k].run(L.en.on); return { k, ok: !!ok, txt }; });

// ===================================================================== la porte d'essai : réglage, courant, incendie, côté
CST.doorTry = (D, who) => {
  const free = D.pan, open = !D.power && D.mode === 'safe';
  if (who === 'in') return free ? [1, 'La barre cède sous la main. Ni badge ni courant.'] : open ? [1, 'Le verrou est libéré : la porte s\'ouvre. Cette fois.'] : D.power ? [0, 'Il cherche son badge dans la fumée.'] : [0, 'Plus de courant, verrou fermé, pas de barre. Il est enfermé.'];
  if (who === 'badge') return D.power ? [1, 'Le lecteur reconnaît le badge.'] : open ? [1, 'La porte est ouverte à tous, badge ou pas.'] : [0, 'Le lecteur est éteint. Il faut la clé de secours, au poste de garde.'];
  return open ? [1, 'Il pousse la porte et entre.'] : [0, 'La porte reste fermée.'];
};
CST.doorNow = L => { const D = L.door; return { in: CST.doorTry(D, 'in'), badge: CST.doorTry(D, 'badge'), out: CST.doorTry(D, 'out') }; };

// ===================================================================== les tuyaux d'extinction : quatre réseaux, trois événements
CST.PIPE = { eau: { t: 'Réseau sous eau', en: 'wet pipe', full: 1, open: 0, valve: '' }, air: { t: 'Réseau sous air', en: 'dry pipe', full: 0, open: 0, valve: 'air' }, pre: { t: 'Préaction', en: 'preaction', full: 0, open: 0, valve: 'det' }, del: { t: 'Déluge', en: 'deluge', full: 0, open: 1, valve: 'det' } };
CST.pipeRes = P => { const T = CST.PIPE[P.k], fire = P.heat, broken = P.broken, smoke = P.smoke; const headOpen = T.open || fire || broken, water = T.valve === '' ? 1 : T.valve === 'air' ? (headOpen ? 1 : 0) : smoke ? 1 : 0, flow = headOpen && water;
  const w = P.k === 'eau' ? (flow ? (fire ? 'La chaleur ouvre une tête, l\'eau est déjà là. Arrosage immédiat, à cet endroit seulement.' : 'La tête est cassée, l\'eau est derrière. La salle est inondée sans feu.') : smoke ? 'La fumée ne fait rien : seule la chaleur ouvre une tête.' : 'L\'eau attend dans les tuyaux.')
    : P.k === 'air' ? (flow ? (fire ? 'La tête s\'ouvre, l\'air s\'échappe, puis l\'eau arrive. Quelques secondes de retard.' : 'La tête cassée laisse partir l\'air, puis l\'eau arrive. Elle inonde aussi.') : 'De l\'air sous pression retient l\'eau dehors. Rien ne gèle.')
    : P.k === 'pre' ? (flow ? 'Une détection et une tête ouverte : l\'eau coule.' : water ? 'La détection a rempli les tuyaux. Aucune tête n\'est ouverte : rien ne coule encore.' : headOpen ? 'La tête est ouverte, mais rien n\'a été détecté : l\'eau reste derrière la vanne.' : 'Tuyaux vides, vanne fermée.')
    : (flow ? 'La vanne s\'ouvre, toutes les têtes coulent en même temps.' : 'Toutes les têtes sont ouvertes. Seule la vanne retient l\'eau.');
  return { flow: !!flow, water: !!water, headOpen: !!headOpen, all: !!T.open, w }; };

// ===================================================================== coupes commentées : ce que chaque pièce doit avoir
CST.ROOMS = {
  srv: { t: 'Salle serveurs', en: 'server room', pt: [[96, 60, 'Murs jusqu\'à la dalle', 'Un mur arrêté au faux plafond se contourne avec un escabeau.'], [250, 40, 'Rien au-dessus', 'Ni conduite d\'eau, ni sanitaires à l\'étage. Une fuite descend toujours.'], [344, 132, 'L\'air mesuré devant les baies', 'Un thermomètre près de la porte ne dit rien de l\'air qui entre dans les serveurs.'], [470, 196, 'De l\'eau détectée sous le plancher', 'Un câble détecteur prévient avant la première prise.'], [560, 120, 'Sortie libre, bouton d\'urgence protégé', 'La coupure d\'urgence arrête tout. Un capot évite qu\'une épaule l\'actionne.']] },
  cab: { t: 'Local de brassage', en: 'wiring closet', pt: [[110, 110, 'Une porte fermée, peu de badges', 'Une prise libre ici donne accès à tout l\'étage. C\'est souvent la pièce la moins surveillée.'], [250, 90, 'Rien que du réseau', 'Pas de seau, pas de cartons, pas de produits d\'entretien.'], [380, 140, 'Des câbles repérés', 'Un branchement inconnu se voit si les autres ont une étiquette.'], [520, 80, 'De l\'air et un petit onduleur', 'Un commutateur enfermé chauffe. Sans courant, il coupe aussi les caméras.']] },
  sup: { t: 'Local des supports', en: 'media storage', pt: [[120, 90, 'Un coffre fait pour des supports', 'La plaque donne la température intérieure : 177 °C pour du papier, 66 ou 52 °C pour des supports informatiques. La notice des bandes dit laquelle il faut.'], [270, 130, 'Loin de la salle serveurs', 'Un même feu ne doit pas prendre l\'original et sa copie. Une autre copie part ailleurs.'], [410, 80, 'Un prêt signé', 'Qui a pris la bande, quand, pour quoi, et quand elle est revenue.'], [540, 140, 'Un air sec et stable', 'L\'humidité colle les bandes, la chaleur les déforme.']] },
  pre: { t: 'Local des preuves', en: 'evidence storage', pt: [[120, 100, 'Deux personnes pour ouvrir', 'Personne ne peut dire ensuite : « il était seul avec la preuve ».'], [270, 80, 'Des sacs scellés et numérotés', 'Le numéro est au registre. Un scellé changé s\'écrit, avec la raison.'], [400, 140, 'Un registre sans trou', 'Un trou d\'une journée peut suffire à faire écarter la preuve.'], [540, 90, 'Une caméra sur la porte', 'Elle confirme le registre. Elle ne le remplace pas.']] },
  tra: { t: 'Espace de travail', en: 'work area', pt: [[120, 140, 'Bureau rangé, écran verrouillé', 'Le visiteur lit ce qui traîne. En anglais : clean desk policy.'], [260, 80, 'Écrans dos à la vitre', 'Une vitre laisse voir un mot de passe depuis le trottoir.'], [400, 130, 'Imprimante qui attend le badge', 'La feuille oubliée sur le bac est une fuite sans pirate.'], [540, 90, 'Visiteur accompagné', 'Du premier pas jusqu\'à la sortie, sans exception pour « deux minutes ».']] },
  lab: { t: 'Zone restreinte', en: 'restricted area', pt: [[120, 100, 'Une liste courte, revue souvent', 'On retire un nom le jour où le besoin disparaît.'], [270, 130, 'Deux facteurs à l\'entrée', 'Le badge dit quel badge. Le code ou la biométrie dit qui.'], [400, 80, 'Pas d\'appareil qui enregistre', 'Téléphones et montres restent au casier, si la pièce le justifie.'], [540, 140, 'Entrée et sortie enregistrées', 'Une sortie sans entrée est une anomalie à regarder.']] },
};

// ===================================================================== ce que voient les caméras de la cour (bac à sable)
CST.CAMP = { a: { t: 'Angle nord-ouest de la cour', x: 44, y: 36, d: 45 }, b: { t: 'Angle nord-est de la cour', x: 716, y: 36, d: 135 }, c: { t: 'Angle sud-est de la cour', x: 716, y: 392, d: 225 }, d: { t: 'Au-dessus de l\'entrée du public', x: 220, y: 366, d: 90 }, e: { t: 'Coin ouest du bâtiment', x: 144, y: 366, d: 225 }, f: { t: 'Coin nord du bâtiment, côté livraisons', x: 144, y: 80, d: 200 } };
const BOX = { x0: 150, y0: 84, x1: 650, y1: 360 };
const crosses = (ax, ay, bx, by) => { for (let i = 1; i < 40; i++) { const x = ax + (bx - ax) * i / 40, y = ay + (by - ay) * i / 40; if (x > BOX.x0 && x < BOX.x1 && y > BOX.y0 && y < BOX.y1) return true; } return false; };
/* Grille de la cour : vue si une caméra l'a dans son angle, sans mur devant ; la nuit sans lampe, la portée tombe à 90. */
CST.camGrid = V0 => { const out = []; for (let x = 48; x < 726; x += 18) for (let y = 38; y < 402; y += 18) { if (x > BOX.x0 - 4 && x < BOX.x1 + 4 && y > BOX.y0 - 4 && y < BOX.y1 + 4) continue; const seen = V0.on.some(k => { const c = CST.CAMP[k], dx = x - c.x, dy = y - c.y, r = Math.hypot(dx, dy); if (r > (V0.lum ? 420 : 90)) return false; let a = Math.abs((Math.atan2(dy, dx) * 180 / Math.PI - c.d + 540) % 360 - 180); return a <= 50 && !crosses(c.x, c.y, x, y); }); out.push([x, y, seen]); } return out; };
CST.camPct = V0 => { const g = CST.camGrid(V0); return Math.round(g.filter(p => p[2]).length / g.length * 100); };

// ===================================================================== les traces de l'enquête, rangées par source
CST.TRK = {
  I3: { from: 13.5, to: 20.5, u: 'h', rows: [['Registre des visiteurs', [[14, 'Arrivée du visiteur V-31', 'D:VIS:1'], [17.42, 'Départ signé, badge visiteur rendu', 'D:VIS:3']]], ['Badges', [[14.03, 'V-31, entrée du public', 'D:BDG:1'], [17.43, '0288, entrée du public', 'D:BDG:2'], [18.78, '0417, porte du brassage', 'D:BDG:3'], [18.97, 'Sortie de secours, sans badge', 'D:BDG:4'], [19.67, '0102, entrée du public', 'D:BDG:5']]], ['Caméra de l\'accueil', [[17.42, 'Un homme en veste Ventalis sort', 'D:IMG:1'], [17.44, 'Le même homme entre derrière une salariée', 'D:IMG:2']]], ['Poste de garde', [[18.97, 'Alarme de la sortie de secours', 'D:ALA:1'], [18.99, 'Alarme acquittée', 'D:ALA:2']]]] },
  I8: { from: 16, to: 20, u: 'j', rows: [['Registre papier', [[17.6, 'Sorti, nom illisible', 'D:REG:3'], [19.37, 'Présent, autre numéro de scellé', 'D:REG:4']]], ['Badges, porte des preuves', [[17.59, 'Blandine Orsel entre', 'D:BD2:1'], [17.61, 'Blandine Orsel sort', 'D:BD2:2'], [18.69, 'Blandine Orsel entre', 'D:BD2:3'], [19.36, 'Marion Chevalier entre', 'D:BD2:4']]], ['Récit de Blandine', [[17.62, 'Le sac déchiré part chez Sofiane', 'D:BLA:1'], [17.8, 'Le badge reste dans un tiroir', 'D:BLA:2'], [18.7, 'Nouveau sac, nouveau scellé', 'D:BLA:3']]]] },
};

// ===================================================================== le registre du local des preuves
CST.SEALS = L => { const r = (n, o, h) => ({ n, o, h }); const l = [r('2027-009', 'Clé trouvée sous une baie', [['2027-02-11', 'mc', 'Dépôt']]), r('2027-011', 'Disque d\'un poste de la boutique', [['2027-03-02', 'mc', 'Dépôt'], ['2027-03-05', 'ql', 'Sorti pour copie'], ['2027-03-05', 'mc', 'Rendu, scellé intact']]), r('2027-012', 'Terminal de contrôle abîmé', [['2027-03-19', 'mb', 'Dépôt'], ['2027-04-06', 'mb', 'Sorti pour l\'assureur'], ['2027-04-08', 'mc', 'Rendu, nouveau scellé inscrit']]), r('2027-014', 'Badge 0417', [['2027-04-09', 'sb', 'Dépôt']]), r('2027-015', 'Page du registre des visiteurs', [['2027-04-09', 'mc', 'Dépôt']])];
  if (L.lab === 'cissite-8') l[3].h.push(['2027-05-03', 'mc', 'Sorti pour l\'audit, rendu intact'], ['2027-05-17', '', 'Sorti, nom illisible'], ['2027-05-19', 'mc', 'Présent, scellé 2027-031']); return l; };

// ===================================================================== le feu
CST.DET = { opt: { t: 'Détecteur optique de fumée', c: 1200, min: 9, w: 'Voit la fumée d\'un feu qui couve. Trompé par la vapeur et les gaz d\'échappement.' }, th: { t: 'Détecteur de chaleur', c: 900, min: 22, w: 'Réagit tard. Peu de fausses alertes dans un local sale.' }, asp: { t: 'Détection par aspiration', c: 8500, min: 2, w: 'Analyse l\'air en continu. Prévient avant la fumée visible.' } };
CST.SUP = {
  ext: { t: 'Extincteurs adaptés seulement', c: 400, w: 'Il faut quelqu\'un, formé, et un feu encore petit.' }, eau: { t: 'Sprinkleurs sous eau', c: 6000, auto: 1, wet: 1, w: 'Tuyaux pleins (wet pipe). Simple et fiable. Une tête cassée arrose.' },
  pre: { t: 'Préaction à double condition', c: 14000, auto: 1, w: 'L\'eau attend dehors : il faut une détection ET une tête ouverte.' }, del: { t: 'Déluge', c: 9000, auto: 1, wet: 1, w: 'Têtes toujours ouvertes : toute la zone est noyée d\'un coup.' },
  ine: { t: 'Gaz inerte', c: 21000, auto: 1, gas: 1, w: 'Baisse l\'oxygène dans une pièce fermée. Ne mouille rien.' }, co2: { t: 'Dioxyde de carbone', c: 15000, auto: 1, gas: 1, w: 'Étouffe le feu en profondeur, sans résidu. Le moins cher des gaz.' }, mou: { t: 'Mousse', c: 11000, auto: 1, w: 'Couvre un liquide en feu et coupe l\'air.' },
};
CST.FOPT = { pal: { t: 'Préalarme et temporisation', c: 1500, w: 'Un signal distinct laisse le temps de sortir avant l\'émission du gaz.' }, cvc: { t: 'Arrêt de l\'air et clapets', c: 2000, w: 'Sans eux, la ventilation nourrit le feu et emporte le gaz.' }, cof: { t: 'Coffre pour supports informatiques', c: 5500, only: 'ARC', w: 'Il limite à la fois la chaleur et l\'humidité à l\'intérieur.' }, cop: { t: 'Coffre pour papier', c: 2500, only: 'ARC', w: 'Il garde le papier sous la température où il brûle.' } };
CST.FROOM = ['E1', 'TEC', 'ARC', 'BUR'];
CST.FCLS = { A: 'A : bois, papier, tissu', B: 'B : liquides et gaz inflammables', C: 'C : équipement électrique sous tension', D: 'D : métaux', K: 'K : huiles et graisses de cuisson' };
const F = (L, r) => L.fire.r[r];
const detMin = (L, r) => (F(L, r).det ? CST.DET[F(L, r).det].min : 60);
const supOf = (L, r) => CST.SUP[F(L, r).sup] || {};
CST.FIRE = {
  F1: { r: 'E1', t: 'Un câble couve, dimanche 3 h', run: L => { const x = F(L, 'E1'), s = supOf(L, 'E1'); if (!x.det) return [0, 180000, 'Aucun détecteur. Un passant appelle les pompiers à 4 h.']; if (!s.auto) return [0, 120000, 'L\'alerte part, mais rien n\'éteint avant l\'arrivée des secours.']; if (s.gas && !x.o.includes('cvc')) return [0, 90000, 'La ventilation tourne encore : elle emporte le gaz, et le feu repart.']; let c = detMin(L, 'E1') * 1500; if (s.wet) c += 45000; if (x.sup === 'pre') c += x.det === 'asp' ? 0 : 15000; if (x.sup === 'mou') c += 50000; return [c <= 25000, c, c <= 25000 ? (x.det === 'asp' ? 'Alerte en deux minutes. Le câble est débranché avant la première flamme.' : 'Le gaz éteint. Quelques cartes sont à remplacer.') : 'Le feu est éteint, mais les baies sont mouillées ou noircies.']; } },
  F2: { r: 'E1', t: 'Un chariot arrache une tête d\'extinction', run: L => { const x = F(L, 'E1'); if (!x.sup) return [0, 0, 'Rien n\'est installé : l\'essai n\'a pas de sens.']; return supOf(L, 'E1').wet ? [0, 45000, 'L\'eau coule sur les serveurs. Il n\'y avait pas de feu.'] : [1, 0, x.sup === 'pre' ? 'Aucune détection de fumée : l\'eau reste derrière la vanne.' : 'Pas d\'eau dans la salle.']; } },
  F3: { r: 'E1', t: 'Quentin travaille dans E1 quand l\'alarme sonne', run: L => { const x = F(L, 'E1'), s = supOf(L, 'E1'); if (!x.sup || !x.det) return [0, 0, 'Sans détection ni extinction, personne ne le prévient.']; if (x.sup === 'co2') return [0, 0, 'Du CO2 dans une pièce où l\'on travaille : une erreur d\'une minute est mortelle.']; if (s.gas && !x.o.includes('pal')) return [0, 0, 'Le gaz part sans prévenir. Bruit, surpression, oxygène en baisse : il est piégé.']; return [1, 0, s.gas ? 'Signal distinct, compte à rebours : il sort, puis le gaz part.' : 'Il entend l\'alarme et sort.']; } },
  F4: { r: 'TEC', t: 'Gazole sur un moteur chaud', run: L => { const x = F(L, 'TEC'), s = supOf(L, 'TEC'); if (!x.det || !s.auto) return [0, 150000, 'Personne n\'est là, et rien ne se déclenche. Le local brûle.']; if (['eau', 'pre', 'del'].includes(x.sup)) return [0, 130000, 'Le gazole flotte sur l\'eau et porte le feu plus loin.']; if (s.gas && !(x.o.includes('cvc') && x.o.includes('pal'))) return [0, 90000, 'Le gaz s\'échappe par la grille d\'aération, ou part sans prévenir.']; return [1, 12000, 'Le liquide est privé d\'air. Le moteur est à réparer.']; } },
  F5: { r: 'TEC', t: 'Essai mensuel du groupe, moteur en marche', run: L => { const d = F(L, 'TEC').det; return !d ? [0, 0, 'Aucun détecteur dans ce local.'] : d === 'th' ? [1, 0, 'Le détecteur de chaleur ne réagit pas aux fumées d\'échappement.'] : [0, 6000, 'Les gaz d\'échappement déclenchent l\'alarme. Au troisième mois, quelqu\'un la débranche.']; } },
  F6: { r: 'ARC', t: 'Des cartons prennent feu près des bandes', run: L => { const x = F(L, 'ARC'), s = supOf(L, 'ARC'); if (!x.det || !s.auto) return [0, 140000, 'Le feu gagne toute la pièce avant l\'arrivée des secours.']; if (s.gas && !(x.o.includes('cvc') && x.o.includes('pal'))) return [0, 90000, 'Le gaz s\'échappe, ou part sans prévenir.']; if (!x.o.includes('cof') && !s.gas) return [0, 80000, x.o.includes('cop') ? 'Le coffre à papier est intact. À l\'intérieur, les bandes sont illisibles.' : 'Le feu est éteint. Les bandes ont chauffé et pris l\'eau.']; return [1, 6000, 'Le feu est éteint, les supports se relisent.']; } },
  F7: { r: 'BUR', t: 'Une corbeille brûle, 11 h, quatorze personnes', run: L => { const x = F(L, 'BUR'), s = supOf(L, 'BUR'); if (!x.det || !x.sup) return [0, 15000, 'L\'alerte vient de l\'odeur. Il a fallu courir chercher un extincteur.']; if (x.sup === 'co2') return [0, 0, 'Du CO2 sur quatorze personnes. Le feu n\'était pas le plus dangereux.']; if (s.gas) return [0, 0, 'Un gaz d\'extinction dans un bureau plein, pour une corbeille : tout le monde fuit dans le brouillard.']; return [1, 500, s.auto ? 'Une tête s\'ouvre au-dessus de la corbeille. Tout le monde est dehors.' : 'Deux salariées formées l\'éteignent pendant que les autres sortent.']; } },
  F8: { r: 'BUR', t: 'La même corbeille, à 23 h', run: L => { const x = F(L, 'BUR'), s = supOf(L, 'BUR'); if (x.det && s.auto && x.sup !== 'co2') return [1, 8000, 'L\'extinction automatique limite le feu à un bureau.']; return [0, 60000, 'Personne pour tenir l\'extincteur. Le mobilier est perdu, sans blessé : 60 000 €.']; } },
};
CST.fireRes = L => Object.keys(CST.FIRE).map(k => { const [ok, c, txt] = CST.FIRE[k].run(L); return { k, ok: !!ok, c, txt }; });
CST.fireCost = L => CST.FROOM.reduce((s, r) => { const x = F(L, r); return s + (x.det ? CST.DET[x.det].c : 0) + (x.sup ? CST.SUP[x.sup].c : 0) + x.o.reduce((a, o) => a + CST.FOPT[o].c, 0); }, 0);
CST.fireSig = L => JSON.stringify(CST.FROOM.map(r => [F(L, r).det, F(L, r).sup, F(L, r).o.slice().sort()]));

// ===================================================================== pièces
const D = (t, from, d, lines, kind = 'Note') => ({ t, from, d, lines, kind });
CST.DOCS = {
  // ---- mission 1 : choisir l'adresse
  CDC: D('Ce que le futur site doit garantir', 'Karim Haddad et Gérard Blanc', '2027-01-08', [
    'Les personnes d\'abord : pas de bureau à portée d\'un danger que nous ne maîtrisons pas.', 'Aucun aléa d\'inondation « moyen » ou « fort » sur la carte officielle.',
    'Nous devons pouvoir entrer jour et nuit, et y poser notre groupe électrogène.', 'Un défaut que l\'on peut corriger avant l\'ouverture n\'élimine pas un site.'], 'Exigences'),
  PLU: D('Carte officielle des risques, extrait', 'Services de l\'État, consultée en ligne', '2027-01-06', [
    'Halle des Quais : aléa d\'inondation moyen, jusqu\'à un mètre d\'eau au rez-de-chaussée.', 'Rue des Fondeurs : hors zone inondable.', 'Bâtiment Est du stade : hors zone inondable.', 'Tour Médiane : hors zone inondable.'], 'Carte'),
  VEN: D('Halle des Quais, un lieu d\'exception', 'Agence Rive Droite, vendeur', '2026-12-18', [
    'Rez-de-chaussée de 700 m², les pieds dans l\'eau, 5 000 € de moins par an que le marché.', 'Site hors zone inondable d\'après nos informations.', 'Aucune crue depuis l\'ouverture de notre agence en 2021.'], 'Brochure'),
  PPI: D('Fiche d\'information des riverains', 'Préfecture', '2026-11-20', [
    'Le dépôt de solvants de la rue des Fondeurs dispose d\'un plan d\'intervention.', 'Le n° 14 est à 90 mètres des cuves : mise à l\'abri immédiate en cas de sirène, vitres fermées.', 'Les immeubles à plus de 800 mètres ne sont pas concernés.'], 'Fiche publique'),
  FON: D('Visite du 14, rue des Fondeurs', 'Mehdi Bouzid, sûreté', '2027-01-07', [
    'Bâtiment sain, deux arrivées électriques, cour fermée.', 'Le gardien du dépôt m\'a montré la sirène. Elle a sonné pour de vrai en mars 2025.', 'Quarante de nos salariés travailleraient là chaque jour.'], 'Compte rendu'),
  BAI: D('Projet de bail, Tour Médiane, 2e sous-sol', 'Gestionnaire de la tour', '2027-01-05', [
    'Accès aux sous-sols de 7 h à 21 h. Fermé les dimanches et jours fériés.', 'Le gestionnaire détient une clé de chaque local et peut y entrer sans préavis.', 'Aucun groupe électrogène ni aucun stockage de carburant n\'est admis.', 'Le loyer comprend le chauffage et le gardiennage du hall.'], 'Bail'),
  EST: D('Visite du bâtiment Est du stade', 'Perrine Lacaze, bureau d\'études Parement', '2027-01-08', [
    'Une seule arrivée électrique, depuis le poste de l\'avenue.', 'Une conduite d\'eau de 80 mm passe au-dessus de la pièce prévue pour les serveurs.', 'Sur la façade, une enseigne de deux mètres annonce « Centre informatique ».', 'La voie réservée aux pompiers sert de parking : cinq voitures ce matin.', 'Structure saine. Rien qui ne puisse être corrigé avant l\'ouverture.'], 'Rapport'),
  ENE: D('Possibilités de raccordement', 'Gestionnaire du réseau électrique', '2027-01-07', [
    'Bâtiment Est : une deuxième arrivée est possible depuis le poste de la rue du Vélodrome, par un autre tracé.', 'Un second câble dans la tranchée existante coûterait moitié moins. Une seule pelleteuse couperait les deux.'], 'Courrier'),
  ETU: D('Étude de sûreté du quartier, 2014', 'Cabinet disparu depuis', '2014-05-12', [
    'Le bâtiment Est est entouré de terrains vagues, très exposés.', 'Aucune patrouille dans le secteur.', 'Conclusion : quartier à éviter.'], 'Étude'),
  POL: D('Statistiques du commissariat, 2026', 'Remises à Mehdi Bouzid', '2027-01-06', [
    'Secteur du stade : neuf vols dans des locaux en 2026, sous la moyenne de la ville.', 'Les terrains vagues ont disparu : le quartier est bâti et habité depuis 2020.', 'Une patrouille passe chaque nuit.'], 'Tableau'),
  // ---- mission 2 : équiper le plan
  INT: D('Essais d\'intervention', 'Mehdi Bouzid, sûreté', '2027-01-27', [
    'Entre l\'alarme et l\'arrivée d\'un agent dans le bâtiment Est : 4 minutes, mesurées trois nuits de suite.', 'Les enregistrements sont regardés le lendemain, jamais en direct.', 'Un agent sur place toute la nuit : 38 000 € par an. L\'enveloppe des travaux n\'est pas faite pour cela.'], 'Relevé'),
  USA: D('Ce qui doit continuer à marcher', 'Amandine Brun et Mehdi Bouzid', '2027-01-28', [
    'Le camion d\'échelle des pompiers passe par le portail. Rien de fixe à cet endroit.', 'Deux collègues se déplacent en fauteuil roulant et passent par l\'accueil.', 'De toute pièce, on doit sortir sans badge, sans clé et sans demander à personne.', 'Quatorze salariés travaillent dans les bureaux.'], 'Exigences'),
  DPO: D('Avis sur les caméras', 'Nora Belkacem, DPO', '2027-01-28', [
    'Filmer les accès et la cour : oui, avec une affiche et une durée de conservation écrite.', 'Filmer un salarié en continu à son poste : non.', 'Un mois de conservation au plus, sauf enquête en cours.'], 'Avis'),
  ENV: D('Enveloppe des travaux de sûreté', 'Claire Dubois, finances', '2027-01-29', [
    '58 000 € pour équiper le bâtiment, pas davantage.', 'Ce qui est déjà en place reste en place, sauf danger pour les personnes.', 'Le vol d\'un serveur de E1 nous arrêterait deux jours.'], 'Cadrage'),
  CHA: D('Mot trouvé sur la porte de secours', 'Ancien locataire', '2026-10-02', [
    'Porte forcée deux fois cet été. J\'ai mis une chaîne, comme ça on est tranquilles.', 'La clé du cadenas est dans mon bureau.'], 'Note manuscrite'),
  // ---- mission 3 : l'enquête
  BDG: D('Journal des badges, jeudi 8 avril', 'Serveur de contrôle d\'accès', '2027-04-08', [
    '14 h 02 · Entrée du public · visiteur V-31 · autorisé', '17 h 26 · Entrée du public · badge 0288 (Lina Caron) · autorisé', '18 h 47 · Porte du brassage · badge 0417 (Ludivine Carpentier) · autorisé',
    '18 h 58 · Sortie de secours du couloir · ouverture sans badge · alarme', '19 h 40 · Entrée du public · badge 0102 (Blandine Orsel) · autorisé'], 'Journal'),
  VIS: D('Registre des visiteurs, page du 8 avril', 'Accueil du bâtiment Est', '2027-04-08', [
    'V-31 · Wassim Derraz, société Ventalis, climatisation · arrivée 14 h 00 · visite : local énergie.', 'Accompagné par : (case vide).', 'Départ signé à 17 h 25. Badge visiteur V-31 rendu.'], 'Registre'),
  IMG: D('Images de l\'accueil, relevé', 'Blandine Orsel, équipe de nuit', '2027-04-09', [
    '17 h 25 : l\'homme en veste Ventalis rend son badge et sort.', '17 h 26 : une salariée entre. Le même homme passe derrière elle, avant que la porte se referme.', '17 h 27 à 20 h : il ne ressort pas par l\'accueil.', 'Le disque des caméras est plein. Les images de jeudi seront effacées ce soir à 20 h.'], 'Relevé'),
  PLA: D('Planning de l\'entretien, semaine 14', 'Société Clairval', '2027-04-05', [
    'Ludivine Carpentier : en congé du 7 au 16 avril, à l\'étranger.', 'Remplacement : badge temporaire 0533, de 6 h à 8 h seulement.'], 'Planning'),
  PER: D('Badge perdu', 'Ludivine Carpentier, par courriel à l\'accueil', '2027-04-06', [
    'Bonjour, je ne retrouve plus mon badge 0417. Je l\'avais encore vendredi au bâtiment Est.', 'Réponse automatique : l\'accueil est absent jusqu\'au 12 avril.'], 'Courriel'),
  ALA: D('Main courante de la nuit', 'Poste de garde du stade', '2027-04-08', [
    '18 h 58 : alarme de la sortie de secours, bâtiment Est.', '18 h 59 : alarme acquittée. « Sûrement un fumeur. » Pas de ronde.', '7 h 50 vendredi : Sofiane signale un disque manquant dans le local de brassage.'], 'Main courante'),
  CON: D('Constat du local de brassage', 'Sofiane Benali', '2027-04-09', [
    'Porte intacte, serrure intacte, aucune trace d\'outil.', 'Le disque de configuration du contrôleur de badges a disparu. Il contient les droits de 212 badges.', 'Un badge 0417 est au sol, sous l\'armoire. Je n\'ai rien touché.'], 'Constat'),
  PRC: D('Conservation des preuves, consigne', 'Marion Chevalier, RSSI', '2027-02-15', [
    'D\'abord ce qui va disparaître : une image effacée ne revient pas.', 'Pour un objet : photographier en place, mettre dans un sac, poser le scellé numéroté, inscrire au registre.', 'Le registre dit qui a remis quoi, à qui, quand et pourquoi. Sans trou.', 'On écrit ce que l\'on sait. On ne nomme pas de coupable.'], 'Consigne'),
  // ---- mission 4 : le feu
  LOC: D('Ce que contient chaque pièce', 'Perrine Lacaze, bureau d\'études Parement', '2027-04-07', [
    'Salle E1 : huit baies sous tension jour et nuit, un technicien présent deux heures par jour.', 'Local énergie : groupe électrogène, cuve de 500 litres de gazole, personne sur place.', 'Supports : 300 cartons d\'archives et 240 bandes de sauvegarde.', 'Bureaux : mobilier, papier, quatorze personnes en journée. Aucun document original.'], 'Inventaire'),
  BAN: D('Notice des bandes de sauvegarde', 'Fabricant des bandes', '2025-09-01', [
    'Au-delà de 52 °C, ou dans un air saturé d\'humidité, la lecture n\'est plus garantie.', 'Un coffre pour papier laisse monter l\'intérieur à 177 °C : le papier tient, la bande non.'], 'Notice'),
  FEN: D('Enveloppe de la protection incendie', 'Claire Dubois, finances', '2027-04-09', [
    '52 000 €, installation comprise. Aucune rallonge avant 2028.', 'Le mobilier des bureaux est assuré et se remplace en dix jours.', 'L\'arrêt de E1 coûterait 35 000 € par jour de match.'], 'Cadrage'),
  FAC: D('Qui peut accepter un risque sur les locaux', 'Gérard Blanc, direction', '2027-03-02', [
    'Un dégât matériel jusqu\'à 80 000 €, sans risque pour les personnes : Mehdi Bouzid peut l\'accepter, par écrit.', 'Au-delà, ou si une personne peut être blessée : personne ne l\'accepte à ma place.', 'Claire Dubois répond de l\'enveloppe, pas du risque.'], 'Délégation'),
  POM: D('Remarques des pompiers', 'Service départemental d\'incendie', '2027-03-18', [
    'Un gaz d\'extinction ne s\'emploie jamais sans signal ni délai de sortie.', 'À la concentration qui éteint, le CO2 est mortel. À réserver aux locaux sans personne.', 'L\'essai mensuel du groupe électrogène enfume le local énergie : prévoyez-le dans le choix du détecteur.', 'L\'alarme d\'évacuation existante est conforme. N\'y touchez pas.'], 'Compte rendu'),
  // ---- mission 5 : la ronde
  REF: D('Exigences du bâtiment Est', 'Marion Chevalier, RSSI', '2027-04-19', [
    'Énergie : l\'onduleur tient 15 minutes sous la charge réelle.', 'Énergie : le groupe démarre seul et reprend la charge en moins d\'une minute.', 'Air : 18 à 27 °C à l\'entrée des serveurs, sur la face avant des baies.', 'Brassage : porte fermée, passage réservé à trois personnes, rien d\'autre que du réseau.',
    'Supports : les bandes sont dans un coffre prévu pour des supports informatiques.', 'Preuves : chaque scellé est présent, et son registre n\'a aucun trou.', 'Eau : la vanne d\'arrêt est accessible et deux personnes savent la fermer.'], 'Référentiel'),
  GRA: D('Échelle des constats', 'Coline Astier, audit interne', '2027-02-01', [
    'Critique : une personne peut être blessée, ou E1 s\'arrête.', 'Majeur : une donnée ou une preuve peut être perdue ou contestée.', 'Mineur : un écart sans effet à court terme.'], 'Échelle'),
  RON: D('Règles de la ronde', 'Coline Astier, audit interne', '2027-04-30', [
    'Trois heures sur place, soit 180 minutes. Pas de seconde visite.', 'Un constat s\'appuie sur ce que tu as vu ou essayé, pas sur ce qu\'on t\'a dit.', 'Chaque écart part avec un responsable et une date.'], 'Mandat'),
  // ---- mission 6 : la règle de voyage
  VOY: D('Pourquoi une règle de voyage ?', 'Amandine Brun, ressources humaines', '2027-05-04', [
    'L\'an dernier, trois collègues sont partis sans que personne ait leur numéro.', 'La personne compte avant ses fichiers : une zone à risque reste une zone à risque, même les mains vides.', 'Un aller-retour en train ne doit pas demander plus d\'une heure de préparation.', 'Un déplacement en Europe : quatre heures de préparation au plus.'], 'Note'),
  AVI: D('Conseils aux voyageurs, relevé', 'Ministère chargé des affaires étrangères', '2027-05-05', [
    'Orvanie : vigilance renforcée. Les appareils peuvent être fouillés à la frontière.', 'Orvanie : l\'importation de logiciels de chiffrement est soumise à autorisation.', 'Sud du Kessalet : déconseillé sauf raison impérative. Manifestations violentes, hôpitaux éloignés.', 'Espagne, Belgique, France : vigilance normale.'], 'Avis officiel'),
  TRV: D('Les huit déplacements de mai et juin', 'Service des ressources humaines', '2027-05-06', [
    'Avec des données confidentielles : Thomas Vidal, Gérard Blanc, Quentin Lemaire.', 'Plus de cinq jours sur place : Loïc Marchand, avec douze stagiaires mineurs.', 'Destination sous avis renforcé : Gérard Blanc (Orvanie), Émilie Garnier (sud du Kessalet).', 'Émilie Garnier part sans ordinateur ni dossier.'], 'Tableau'),
  RET: D('Ce que nous a appris le voyage de 2025', 'Quentin Lemaire, informatique', '2027-05-05', [
    'Le portable de Thomas est resté quarante minutes hors de sa vue, à un contrôle.', 'De retour au bureau, il a été branché au réseau sans examen.', 'Ses mots de passe tapés à l\'hôtel n\'ont été changés que trois semaines plus tard.'], 'Retour d\'expérience'),
  SIG: D('Conduite à tenir devant un signal', 'Marion Chevalier, RSSI', '2027-05-03', [
    'Demandes de connexion que l\'on n\'a pas faites : refuser, changer le mot de passe, prévenir la sécurité.', 'Photo publiée qui montre un badge ou un plan : faire retirer, puis changer ce qui a été montré.', 'Départ annoncé et copies inhabituelles : prévenir les RH et la sécurité, sans accuser ni prévenir l\'intéressé.', 'Inconnu qui demande des détails sur le stade : ne rien donner, garder le message, transmettre à Mehdi.', 'Voyageur qui manque son point de contact : appeler son hôtel, puis l\'assistance, sans attendre le lendemain.'], 'Consigne'),
  // ---- mission 7 : la contrainte
  PUR: D('Plan d\'urgence du bâtiment Est', 'Mehdi Bouzid, sûreté', '2027-05-10', [
    'Phrase de contrainte : si un collègue parle d\'un « dossier bleu resté au siège », il est menacé. On répond normalement.', 'Personne ne défend l\'argent. On laisse partir la recette et on ne poursuit pas.', 'Une alarme sonore pendant une agression peut faire paniquer l\'agresseur. On éloigne d\'abord le public en silence.',
    'Si la caisse centrale est en cause, on évacue par l\'ouest et l\'accueil, jamais par le couloir est.', 'On compte au point de rassemblement. Personne ne rentre chercher un absent : on le signale aux pompiers.', 'Avant l\'entrée des pompiers dans le local énergie, le courant de la zone est coupé.'], 'Plan'),
  ROL: D('Qui fait quoi en cas d\'urgence', 'Gérard Blanc, direction', '2027-05-10', [
    'Tout salarié peut appeler le 17, le 18 ou le 112. Il n\'attend l\'accord de personne.', 'Une seule voix vers l\'extérieur : la mienne.', 'La victime d\'une agression ne rentre jamais seule. On prévient ses proches avec son accord.', 'Rien ne rouvre avant la police : la caisse est une scène d\'enquête.'], 'Délégation'),
  SOI: D('Soirée de clôture, dispositif', 'Antoine Renaud, billetterie', '2027-05-21', [
    'Caisse centrale au bâtiment Est, tenue par Carla Costa. Recette attendue : 41 000 €.', 'Douze personnes dans le bâtiment après 22 h, plus une équipe de deux au local énergie.', 'La salle E1 est en essai. L\'arrêter ferait perdre trois jours de mesures, rien d\'autre.'], 'Dispositif'),
  // ---- mission 8 : la mise en service
  OUV: D('Conditions d\'ouverture', 'Gérard Blanc, direction', '2027-06-04', [
    'Si une personne peut être blessée, on n\'ouvre pas. Je ne signe aucune exception.', 'Un écart sans danger pour les personnes peut attendre, avec un responsable et une date.', 'Il reste 8 000 € sur les travaux de sûreté.', 'Je lis une page. Dites-moi ce qui a été prouvé, pas ce qui est prévu.'], 'Cadrage'),
  TRA: D('Travaux de la dernière semaine', 'Perrine Lacaze, bureau d\'études Parement', '2027-06-09', [
    'Passage d\'une gaine : la cloison de E1 a été rouverte au-dessus du faux plafond.', 'Verrou de E1 remplacé. Le nouveau est livré réglé « ouvert sans courant ».', 'Contact du portail démonté pour le passage d\'une grue.', 'Porte de secours enchaînée le temps du chantier, à la demande du chef d\'équipe.', 'Une caméra a été posée dans les bureaux pour surveiller les outils.'], 'Compte rendu'),
  REG: D('Registre du scellé 2027-014', 'Local des preuves', '2027-06-10', [
    '9 avril, 9 h 20 : badge 0417 scellé par Marion Chevalier, déposé par Sofiane Benali.', '3 mai, 10 h 05 : sorti par Coline Astier pour l\'audit. Rendu à 10 h 40, scellé intact.', '17 mai, 14 h 10 : sorti. Nom : illisible. Motif : (vide).', '19 mai, 9 h 00 : présent dans le coffre. Le numéro du scellé est 2027-031.'], 'Registre'),
  BD2: D('Porte des preuves, du 17 au 19 mai', 'Serveur de contrôle d\'accès', '2027-06-10', [
    '17 mai, 14 h 08 · badge 0102 (Blandine Orsel) · autorisé', '17 mai, 14 h 12 · badge 0102 (Blandine Orsel) · sortie', '18 mai, 16 h 30 · badge 0102 (Blandine Orsel) · autorisé', '19 mai, 8 h 55 · badge 0007 (Marion Chevalier) · autorisé'], 'Journal'),
  BLA: D('Explications de Blandine Orsel', 'Recueillies par Marion Chevalier', '2027-06-10', [
    'Le 17 mai, le sac était déchiré. Je l\'ai porté à Sofiane pour le photographier.', 'Sofiane a gardé le badge dans son tiroir jusqu\'au lendemain. Je n\'ai rien noté.', 'Le 18, nous avons mis un nouveau sac et un nouveau scellé. Personne n\'a pensé au registre.'], 'Entretien'),
  EXE: D('Exercice d\'évacuation', 'Mehdi Bouzid, sûreté', '2027-06-08', [
    'Bâtiment vide en 2 minutes 40. Une personne de E1 a cherché son badge pour sortir.', 'Point de rassemblement : 31 présents, 32 inscrits. Personne ne l\'a signalé.', 'L\'absent était à la gare. On l\'a su le lendemain.'], 'Compte rendu'),
  CLA: D('Déplacements de juillet', 'Amandine Brun, ressources humaines', '2027-06-10', [
    'Marion Chevalier : Orvanie, deux jours, audit d\'un partenaire, dossiers confidentiels.', 'Sonia Pereira : Bruxelles, un jour, salon du textile, aucun document sensible.'], 'Tableau'),
};

// ===================================================================== mission 1 : quatre adresses
CST.CAND = {
  A: { t: 'Halle des Quais', d: '700 m² en rez-de-chaussée, au bord du fleuve', risk: 'eau', dec: 'non', pf: ['D:PLU:1'] },
  B: { t: '14, rue des Fondeurs', d: 'Ancien atelier, à côté d\'un dépôt industriel', risk: 'vois', dec: 'non', pf: ['D:PPI:2', 'D:FON:2'] },
  C: { t: 'Bâtiment Est du stade', d: 'Ancienne billetterie, 600 m², à nous depuis 2009', risk: 'elec', dec: 'cond', pf: ['D:EST:1', 'D:EST:2', 'D:EST:3', 'D:EST:4', 'D:EST:5', 'D:CDC:4'] },
  D: { t: 'Tour Médiane, 2e sous-sol', d: 'Local loué dans une tour de 300 occupants', risk: 'mait', dec: 'non', pf: ['D:BAI:1', 'D:BAI:2', 'D:BAI:3'] },
};
CST.HAZ = { eau: 'Inondation', vois: 'Voisinage dangereux', elec: 'Énergie sans secours', mait: 'Lieu que nous ne maîtrisons pas', vol: 'Vols fréquents dans le quartier', feu: 'Structure en mauvais état' };
CST.DEC = { non: 'Écarter', cond: 'Retenir sous conditions', oui: 'Retenir tel quel' };
CST.WEAK = {
  W1: { t: 'Énergie', m: 'deux', pf: ['D:ENE:1', 'D:ENE:2', 'D:EST:1'] }, W2: { t: 'Eau', m: 'dev', pf: ['D:EST:2'] },
  W3: { t: 'Discrétion', m: 'ens', pf: ['D:EST:3'] }, W4: { t: 'Secours', m: 'voie', pf: ['D:EST:4'] },
};
CST.WFIX = { deux: 'Deuxième arrivée, autre poste, autre tracé', mem: 'Second câble dans la même tranchée', dev: 'Dévier la conduite et poser un détecteur d\'eau', haut: 'Monter les serveurs en haut des baies', ens: 'Retirer l\'enseigne', film: 'Filmer l\'enseigne', voie: 'Libérer et marquer la voie des secours', barr: 'Fermer la voie avec une barrière à clé' };
CST.SRCWHY = { int: 'Son auteur a intérêt à nous convaincre', old: 'Elle décrit un lieu qui a changé', hors: 'Elle ne parle pas de nos sites' };
const EVT = [
  { t: 'Crue du fleuve, an 4', hit: (L, s) => (s === 'A' ? 'Un mètre d\'eau dans la salle. Neuf jours d\'arrêt.' : '') }, { t: 'Nuage de solvant, an 7', hit: (L, s) => (s === 'B' ? 'Quarante salariés confinés six heures, dont trois hospitalisés.' : '') },
  { t: 'Panne un dimanche, an 9', hit: (L, s) => (s === 'D' ? 'La tour est fermée. L\'équipe attend lundi, 7 h.' : '') }, { t: 'Une pelleteuse coupe la tranchée de l\'avenue, an 11', hit: (L, s) => (s === 'C' && L.site.fix.W1 !== 'deux' ? (L.site.fix.W1 === 'mem' ? 'Les deux câbles étaient dans la même tranchée. Trois jours sans courant.' : 'Trois jours sans courant.') : '') },
  { t: 'Une soudure lâche, an 14', hit: (L, s) => (s === 'C' && L.site.fix.W2 !== 'dev' ? 'L\'eau tombe sur les baies. Quatre jours d\'arrêt.' : '') }, { t: 'Repérage par des voleurs, an 16', hit: (L, s) => (s === 'C' && L.site.fix.W3 !== 'ens' ? 'L\'enseigne leur a donné l\'adresse et l\'étage.' : '') },
  { t: 'Feu dans la cour, an 21', hit: (L, s) => (s === 'C' && L.site.fix.W4 !== 'voie' ? 'Le camion attend que l\'on ouvre ou que l\'on déplace les voitures. Un blessé.' : '') },
];
CST.kept = L => Object.keys(CST.CAND).filter(k => ['cond', 'oui'].includes(L.site.c[k].dec));
CST.siteRes = L => { const s = CST.kept(L)[0]; return s ? EVT.map(e => ({ t: e.t, hit: e.hit(L, s) })) : []; };
CST.siteSig = L => JSON.stringify([CST.kept(L), Object.keys(CST.WEAK).map(w => L.site.fix[w] || '')]);

// ===================================================================== audit (missions 5 et 8) : vérifications payées en minutes
const V = (t, kind, min, r) => ({ t, kind, min, r });
CST.AUD = {
  A1: { t: 'L\'onduleur tient 15 minutes', z: 'TEC', ref: 'D:REF:1', ok: false, g: 'crit', pf: ['A1c'], fix: ['ql', 'sb', 'kh'], act: 'bat', ck: { A1a: V('Lire la fiche d\'entretien', 'Examiner', 10, 'Fiche de 2024 : « autonomie calculée : 22 minutes ». Aucune charge n\'est indiquée.'), A1b: V('Demander à l\'installateur', 'Interroger', 10, '« Il tient largement le quart d\'heure, on l\'a dimensionné pour. »'), A1c: V('Couper l\'arrivée, charge réelle en place', 'Tester', 45, 'Coupure à 9 h 12. Alarme de batterie basse à 9 h 18. L\'onduleur a tenu 6 minutes.') } },
  A2: { t: 'Le groupe électrogène reprend la charge en moins d\'une minute', z: 'TEC', ref: 'D:REF:2', ok: true, g: '', pf: ['A2b'], act: '', ck: { A2a: V('Lire le cahier des essais', 'Examiner', 10, 'Un essai par mois, moteur seul, sans reprise de charge.'), A2b: V('Regarder l\'essai de reprise, pendant la coupure', 'Tester', 25, 'Démarrage en 11 secondes, charge reprise à 38 secondes, stable une demi-heure.') } },
  A3: { t: 'L\'air entre à moins de 27 °C dans les serveurs', z: 'E1', ref: 'D:REF:3', ok: false, g: 'crit', pf: ['A3b'], act: 'air', ck: { A3a: V('Lire le thermomètre du mur', 'Examiner', 5, 'Thermomètre près de la porte : 22 °C.'), A3b: V('Mesurer devant chaque baie, en bas et en haut', 'Tester', 30, 'Bas des baies : 23 °C. Haut des baies 5 et 6 : 32 °C. Il manque des obturateurs, l\'air chaud revient devant.') } },
  A4: { t: 'Le local de brassage est fermé et réservé au réseau', z: 'BRA', ref: 'D:REF:4', ok: false, g: 'maj', pf: ['A4b', 'A4c'], act: 'bra', ck: { A4a: V('Lire la liste des droits', 'Examiner', 10, 'Trois noms autorisés : Quentin, Sofiane, Karim.'), A4b: V('Aller voir, sans prévenir', 'Examiner', 10, 'La porte est calée par un seau. Un aspirateur et des cartons de gobelets sont posés contre l\'armoire.'), A4c: V('Relever les ouvertures longues du mois', 'Examiner', 25, 'Porte ouverte plus de dix minutes : 19 fois en avril.') } },
  A5: { t: 'Les bandes sont dans un coffre prévu pour elles', z: 'ARC', ref: 'D:REF:5', ok: false, g: 'maj', pf: ['A5b'], act: 'cof', ck: { A5a: V('Demander à l\'archiviste', 'Interroger', 10, '« Oui, elles sont au coffre. Il résiste au feu, c\'est écrit dessus. »'), A5b: V('Lire la plaque du coffre', 'Examiner', 10, 'Plaque : « protection des documents papier, 60 minutes, 177 °C ». Rien sur les supports informatiques.') } },
  A6: { t: 'Le local des preuves est tenu sans trou', z: 'PRE', ref: 'D:REF:6', ok: true, g: '', pf: ['A6b'], act: '', ck: { A6a: V('Demander à Marion Chevalier', 'Interroger', 10, '« Le registre est à jour, je le tiens moi-même. »'), A6b: V('Compter les scellés et suivre trois d\'entre eux au registre', 'Tester', 35, 'Onze scellés au registre, onze au coffre. Les trois suivis ont une ligne pour chaque sortie et chaque retour.') } },
  A7: { t: 'Deux personnes savent couper l\'eau', z: 'COU', ref: 'D:REF:7', ok: false, g: 'min', pf: ['A7b'], act: 'eau', ck: { A7a: V('Lire la consigne affichée', 'Examiner', 5, 'Consigne lisible : « Vanne derrière le panneau gris ».'), A7b: V('Demander à deux agents de montrer la vanne', 'Tester', 15, 'Le premier la trouve en vingt secondes. Le second cherche dans la mauvaise pièce.') } },
  B1: { t: 'On sort de E1 sans badge', z: 'E1', ref: 'D:OUV:1', ok: true, g: '', pf: ['B1b'], act: '', ck: { B1a: V('Relire le compte rendu d\'exercice', 'Examiner', 5, '« Une personne de E1 a cherché son badge pour sortir. » Le texte ne dit pas si la porte se serait ouverte.'), B1b: V('Couper le courant du verrou et pousser la porte, de l\'intérieur', 'Tester', 25, 'La barre ouvre la porte, avec ou sans courant. Sofiane ne le savait pas : aucune affiche ne l\'explique.') } },
  B2: { t: 'Les absents d\'une évacuation sont signalés', z: 'TER', ref: 'D:OUV:1', ok: false, g: 'crit', pf: ['B2b', 'D:EXE:2'], act: 'app', ck: { B2a: V('Lire la consigne', 'Examiner', 5, 'La consigne prévoit un comptage. Elle ne dit pas à qui donner le résultat.'), B2b: V('Refaire un comptage avec les deux guides', 'Tester', 25, 'Il manque une personne sur 32. Chaque guide croit que l\'autre va prévenir les pompiers.') } },
  B3: { t: 'Le nouveau coffre protège les bandes', z: 'ARC', ref: 'D:REF:5', ok: true, g: '', pf: ['B3b'], act: '', ck: { B3a: V('Lire le bon de livraison', 'Examiner', 5, '« Coffre-fort ignifuge, 1 unité. » Aucun détail.'), B3b: V('Lire la plaque du coffre', 'Examiner', 10, 'Plaque : « supports informatiques, 60 minutes, 52 °C ». Les 240 bandes sont dedans.') } },
};
CST.CHK = {}; Object.entries(CST.AUD).forEach(([a, A]) => Object.entries(A.ck).forEach(([k, c]) => { CST.CHK[k] = Object.assign({ a }, c); }));
CST.GRV = { crit: 'Critique', maj: 'Majeur', min: 'Mineur' };
CST.FIXA = { bat: 'Remplacer les batteries, puis refaire l\'essai en charge', air: 'Poser les obturateurs et mesurer de nouveau en haut des baies', bra: 'Vider le local, poser un ferme-porte et une alarme de porte tenue ouverte', cof: 'Mettre les bandes dans un coffre pour supports informatiques', eau: 'Montrer la vanne à toute l\'équipe et refaire l\'essai', app: 'Désigner une personne qui donne le compte aux pompiers, puis refaire l\'exercice', cli: 'Ajouter un climatiseur dans la salle', aff: 'Refaire l\'affiche' };
CST.audTime = L => L.aud.runs.reduce((s, k) => s + CST.CHK[k].min, 0);
CST.audOk = (L, a) => { const A = CST.AUD[a], c = L.aud.c[a]; return c.v === (A.ok ? 'ok' : 'ko') && CST.has(L, 'aud|' + a, A.pf.map(k => (k.startsWith('D:') ? k : 'R:' + k))); };
CST.fixOk = (L, a) => { const A = CST.AUD[a], c = L.aud.c[a]; return A.ok ? !c.g && !c.act && !c.who : c.g === A.g && c.act === A.act && !!c.who && c.who !== 'me'; };

// ===================================================================== enquêtes (missions 3 et 8)
CST.INQ = {
  I3: {
    t: 'Le disque du local de brassage', steps: [['Première entrée', ['D:BDG:1', 'D:VIS:1']], ['Départ déclaré', ['D:VIS:3', 'D:IMG:1']], ['Nouvelle entrée', ['D:IMG:2']], ['Accès au local', ['D:BDG:3']], ['Sortie du bâtiment', ['D:BDG:4', 'D:ALA:1']], ['Réaction à l\'alerte', ['D:ALA:2']]],
    hyp: { H1: { t: 'Ludivine Carpentier, titulaire du badge 0417, a pris le disque', v: 'non', pf: ['D:PLA:1', 'D:PER:1'] }, H2: { t: 'Un intrus a forcé une porte pendant la nuit', v: 'non', pf: ['D:CON:1', 'D:BDG:3'] }, H3: { t: 'Le visiteur V-31 est revenu, puis a utilisé un badge trouvé', v: 'prob', pf: ['D:IMG:2', 'D:IMG:3'] } },
    fail: { X1: { t: 'Gestion des badges', m: 'rev', pf: ['D:PER:1', 'D:PER:2', 'D:BDG:3'] }, X2: { t: 'Accueil des visiteurs', m: 'esc', pf: ['D:VIS:2'] }, X3: { t: 'Réponse aux alarmes', m: 'lev', pf: ['D:ALA:2'] } },
  },
  I8: {
    t: 'Le scellé 2027-014', steps: [['Dépôt au coffre', ['D:REG:1']], ['Dernière ligne complète', ['D:REG:2']], ['Départ suivant', ['D:BD2:1', 'D:BLA:1', 'D:REG:3']], ['Où est le badge la nuit du 17 ?', ['D:BLA:2']], ['Nouveau conditionnement', ['D:BLA:3', 'D:BD2:3']]],
    hyp: { H4: { t: 'La chaîne de possession est restée complète', v: 'non', pf: ['D:REG:3', 'D:REG:4', 'D:BLA:2'] }, H5: { t: 'Le badge a été échangé', v: 'inc', pf: ['D:BLA:2', 'D:REG:4'] } },
    fail: { X4: { t: 'Mouvement des scellés', m: 'deu', pf: ['D:REG:3', 'D:BLA:3'] } },
  },
};
CST.HV = { ok: 'Établie', prob: 'Probable, à confirmer', non: 'Écartée', inc: 'Impossible à dire' };
CST.FIXI = { rev: 'Bloquer un badge dès sa perte, avec un remplaçant à l\'accueil', esc: 'Accompagner chaque visiteur jusqu\'à la sortie', lev: 'Lever le doute sur place avant de fermer une alarme', deu: 'Sortir un scellé à deux, registre signé avant et après', san: 'Sanctionner la personne en cause', cam: 'Ajouter des caméras partout' };
/* Conservation : chaque geste prend du temps, les images disparaissent à 20 h. */
CST.PRES = { t0: 17 * 60 + 40, end: 20 * 60, obj: { img: { t: 'Images de l\'accueil', kind: 'num' }, bdg: { t: 'Badge 0417, sous l\'armoire', kind: 'obj' }, reg: { t: 'Page du registre des visiteurs', kind: 'obj' } },
  g: { exp: { t: 'Exporter avec son empreinte', min: 100, on: 'num' }, pho: { t: 'Photographier en place', min: 25, on: 'obj' }, sac: { t: 'Mettre dans un sac', min: 20, on: 'obj' }, sce: { t: 'Poser le scellé numéroté', min: 15, on: 'obj' }, reg: { t: 'Inscrire au registre', min: 20, on: 'all' } } };
CST.presTime = L => L.inq.pres.reduce((s, x) => s + CST.PRES.g[x.g].min, 0);
CST.presDone = (L, o) => { const seq = L.inq.pres.filter(x => x.o === o).map(x => x.g).join(); if (CST.PRES.obj[o].kind === 'num') { let t = 0; const e = L.inq.pres.find(x => { t += CST.PRES.g[x.g].min; return x.o === o && x.g === 'exp'; }); return !!e && CST.PRES.t0 + t <= CST.PRES.end && seq === 'exp,reg'; } return seq === 'pho,sac,sce,reg'; };

// ===================================================================== voyages (missions 6 et 8)
CST.TA = { dest: 'Destination sous avis officiel renforcé', don: 'Données ou accès confidentiels emportés', dur: 'Plus de cinq jours, ou un groupe à charge', chef: 'Voyageur membre de la direction' };
CST.TM = {
  num: { t: 'Contact d\'urgence et point quotidien', h: 0.3 }, itin: { t: 'Itinéraire et hôtel déposés auprès de Mehdi', h: 0.2 }, chif: { t: 'Disque chiffré et filtre d\'écran', h: 0.3 }, disc: { t: 'Rien de public avant le retour', h: 0.1 },
  ass: { t: 'Assistance médicale et rapatriement vérifiés', h: 0.8 }, bri: { t: 'Préparation : zones à éviter, conduite en cas de contrôle', h: 1.5 }, ded: { t: 'Appareil dédié, avec les seules données du voyage', h: 3 }, droi: { t: 'Droit local vérifié sur le chiffrement', h: 1 },
  phr: { t: 'Phrase de contrainte convenue', h: 0.2 }, ret: { t: 'Au retour : appareil examiné, mots de passe changés', h: 2 }, tel: { t: 'Téléphone laissé au bureau, pour ne rien exposer', h: 0, bad: 'Sans téléphone, plus personne ne peut l\'aider.' }, esc: { t: 'Garde du corps', h: 20 },
};
CST.TRIP = {
  T1: { who: 'Maya Roux', t: 'Lyon, un jour, en train', a: [], cap: 1, need: ['num', 'chif'], ev: 'Elle oublie son ordinateur dans le train et doit prévenir vite.' },
  T2: { who: 'Thomas Vidal', t: 'Barcelone, trois jours, salon', a: ['don'], cap: 4, need: ['num', 'chif', 'disc', 'ass'], ev: 'Sa photo du stand montre l\'offre d\'un partenaire. Le soir, il se casse le poignet.' },
  T3: { who: 'Gérard Blanc', t: 'Orvanie, quatre jours, négociation', a: ['dest', 'don', 'chef'], cap: 12, need: ['num', 'itin', 'droi', 'ded', 'phr', 'ret', 'disc'], ev: 'L\'appareil est emporté par la douane, puis rendu. Un « guide » insiste pour l\'accompagner.' },
  T4: { who: 'Loïc Marchand', t: 'Annecy, six jours, douze stagiaires', a: ['dur'], cap: 4, need: ['num', 'itin', 'ass'], ev: 'Un stagiaire se blesse en montagne. Il faut joindre les secours et sa famille.' },
  T5: { who: 'Émilie Garnier', t: 'Sud du Kessalet, trois jours, visite', a: ['dest'], cap: 12, need: ['num', 'itin', 'ass', 'bri', 'phr'], ev: 'Des manifestations ferment la route de l\'aéroport. L\'hôpital est à trois heures.' },
  T6: { who: 'Quentin Lemaire', t: 'Saint-Denis, un jour, chez l\'hébergeur', a: ['don'], cap: 4, need: ['num', 'chif'], ev: 'Son sac est volé au restaurant, avec l\'ordinateur d\'administration.' },
  T7: { who: 'Nora Belkacem', t: 'Bruxelles, deux jours, conférence', a: [], cap: 1, need: ['num'], ev: 'Une grève la bloque une nuit. Elle prévient, tout va bien.' },
  T8: { who: 'Elsa Nguyen', t: 'Lille, un jour, formation', a: [], cap: 1, need: ['num'], ev: 'Rien à signaler, sinon la pluie.' },
  T9: { who: 'Marion Chevalier', t: 'Orvanie, deux jours, audit', a: ['dest', 'don'], cap: 12, need: ['num', 'itin', 'droi', 'ded', 'phr', 'ret'], ev: 'On lui demande de déverrouiller son ordinateur à la frontière.' },
  T10: { who: 'Sonia Pereira', t: 'Bruxelles, un jour, salon', a: [], cap: 1, need: ['num', 'chif'], ev: 'Elle perd son téléphone dans le tramway.' },
};
CST.tripLvl = (L, t) => CST.TRIP[t].a.reduce((m, a) => Math.max(m, L.trv.flag[a] || 1), 1);
CST.tripRes = (L, t) => { const T = CST.TRIP[t], lv = CST.tripLvl(L, t), ms = L.trv.m[lv], h = ms.reduce((s, m) => s + CST.TM[m].h, 0), miss = T.need.filter(m => !ms.includes(m)), bad = ms.find(m => CST.TM[m].bad); const heavy = h > T.cap + 1e-9; return { t, lv, h, miss, heavy, ok: !miss.length && !heavy && !bad, txt: bad ? CST.TM[bad].bad : miss.length ? `${T.ev} Il manquait ${miss.length} mesure${miss.length > 1 ? 's' : ''}.` : heavy ? `${num(h, 1)} h de préparation pour ${num(T.cap)} h admises. On contournera la règle.` : T.ev + ' La règle a suffi.' }; };
CST.trvSig = L => JSON.stringify([L.trv.flag, [1, 2, 3].map(l => L.trv.m[l].slice().sort())]);
CST.SIGN = {
  S1: { t: 'Lina reçoit onze demandes de validation à 2 h du matin. À la douzième, elle accepte pour dormir.', k: 'fat', a: 'chg', pf: ['D:SIG:1'] },
  S2: { t: 'Un stagiaire publie sa photo d\'arrivée. On lit le code-barres de son badge et, derrière lui, le plan des accès.', k: 'soc', a: 'ret', pf: ['D:SIG:2'] },
  S3: { t: 'Un technicien a donné sa démission. Trois soirs de suite, il copie des dossiers sans rapport avec son travail.', k: 'ins', a: 'rh', pf: ['D:SIG:3'] },
  S4: { t: 'Un « recruteur » félicite Blandine, puis demande combien d\'agents travaillent la nuit.', k: 'ing', a: 'tra', pf: ['D:SIG:4'] },
  S5: { t: 'Émilie devait appeler à 20 h. Il est 20 h 45, son téléphone sonne dans le vide.', k: 'urg', a: 'hot', pf: ['D:SIG:5'] },
};
CST.SK = { ins: 'Menace interne (insider threat)', soc: 'Effet des réseaux sociaux (social media)', fat: 'Lassitude du second facteur (2FA fatigue)', ing: 'Manipulation (social engineering)', urg: 'Urgence sur une personne' };
CST.SA = { chg: 'Changer le mot de passe, fermer les sessions, prévenir la sécurité', ret: 'Faire retirer l\'image, puis changer le badge montré', rh: 'Prévenir les RH et la sécurité, en silence', tra: 'Ne rien répondre et transmettre à Mehdi', hot: 'Appeler l\'hôtel, puis l\'assistance', dem: 'Lui demander des explications tout de suite', att: 'Attendre demain matin', blo: 'Couper tous ses accès devant ses collègues' };

// ===================================================================== le téléphone de Lina : second facteur sous pression (bac à sable)
CST.PUSH = [['1 h 52', 'Connexion depuis une ville inconnue', 0], ['1 h 53', 'Connexion depuis une ville inconnue', 0], ['1 h 55', 'Connexion depuis une ville inconnue', 0], ['1 h 58', 'Connexion depuis une ville inconnue', 0], ['2 h 04', 'Appel : « Service informatique. Validez, et les messages s\'arrêteront. »', 0], ['8 h 31', 'Connexion depuis le siège d\'Aurora', 1]];
CST.phoneState = L => { const P = L.phone, i = P.log.length, last = CST.PUSH[i]; return { i, cur: last || null, breach: P.log.some((a, j) => a === 'oui' && !CST.PUSH[j][2]), warned: P.warn, done: !last }; };

// ===================================================================== suivi des voyageurs : heure attendue, heure reçue
CST.FOLLOW = [['Gérard Blanc', 'Orvanie', 20, 19.8], ['Émilie Garnier', 'Sud du Kessalet', 20, null], ['Thomas Vidal', 'Barcelone', 21, 21.1], ['Loïc Marchand', 'Annecy', 20.5, 20.4], ['Nora Belkacem', 'Bruxelles', 21.5, 22.2]];
CST.STEP = [[0.25, 'Rappeler, puis écrire'], [0.75, 'Appeler l\'hôtel'], [1.5, 'Appeler l\'assistance et prévenir Mehdi'], [2.5, 'Ambassade ou consulat, famille avec Amandine']];
CST.followAt = t => CST.FOLLOW.map(([who, where, due, got]) => { const ok = got != null && got <= t, late = !ok && t > due ? t - due : 0; return { who, where, due, ok, got: ok ? got : null, late, step: late ? (CST.STEP.filter(s => s[0] <= late).pop() || [0, 'Patienter un quart d\'heure'])[1] : '' }; });

// ===================================================================== crise (missions 7 et 8)
const A = (t, min, o = {}) => Object.assign({ t, min }, o);
CST.CRI = {
  K7: { t0: 22 * 60 + 16, ev: [
    [0, 'Carla Costa appelle : « Tout va bien, je ferme la caisse. Dis à Antoine que le dossier bleu est resté au siège. »'], [2, 'Caméra du couloir est : un homme se tient tout contre Carla. Il ne regarde pas l\'argent, il regarde la porte.'], [6, 'Alarme de chaleur au local énergie. La climatisation peut l\'avoir déclenchée.'],
    [11, 'De la fumée sort de la grille du local énergie.'], [16, 'L\'homme sort par le couloir est avec un sac. Carla est assise par terre. Elle respire, elle parle.'], [19, 'Les pompiers arrivent au portail.', 'pom', 'La fumée épaissit. Personne n\'a appelé les pompiers.'], [21, 'La police entre dans la cour.', 'pol', 'Aucune patrouille en vue : la police n\'a pas été appelée.']],
  ac: {
    phr: A('Répondre à Carla : « Je lui dirai. Bonne soirée. »', 1), pol: A('Appeler le 17 ou le 112 depuis une autre ligne', 2, { pre: ['phr'] }), per: A('Éloigner le public et les agents, à voix basse', 2, { pre: ['pol'] }), fum: A('Regarder la caméra du local énergie', 1, { from: 6 }),
    eva: A('Évacuer par l\'ouest et l\'accueil', 3, { pre: ['fum'] }), pom: A('Appeler le 18 et signaler aussi l\'agression', 2, { pre: ['fum'] }), cou: A('Couper le courant de la zone énergie et de E1', 1, { pre: ['fum'] }), com: A('Compter au point de rassemblement', 3, { pre: ['eva'] }),
    man: A('Signaler l\'absent aux pompiers', 1, { pre: ['com', 'pom'] }), sou: A('Rejoindre Carla avec les secours et rester avec elle', 3, { from: 16, pre: ['pol'] }), sce: A('Fermer la caisse et garder les images pour la police', 2, { from: 16 }), dir: A('Prévenir Gérard, seule voix vers l\'extérieur', 2, { pre: ['pol'] }),
    xrap: A('Rappeler Carla : « Es-tu menacée ? »', 1, { bad: 'Le haut-parleur était ouvert. L\'homme a entendu la question.' }), xage: A('Envoyer deux agents le maîtriser', 2, { bad: 'Il se retourne, arme en main. Un agent est blessé.' }), xsir: A('Déclencher la sirène générale', 1, { bad: 'La sirène hurle. L\'homme panique et prend Carla par le bras.' }),
    xver: A('Verrouiller toutes les portes pour le retenir', 1, { bad: 'Il est enfermé avec Carla. Et la fumée arrive.' }), xser: A('Envoyer Quentin arrêter proprement les serveurs', 4, { from: 6, bad: 'Quentin est dans E1, au milieu de la fumée, pour trois jours de mesures.' }), xret: A('Renvoyer un agent chercher l\'absent', 3, { pre: ['com'], bad: 'Deux personnes manquent maintenant à l\'appel.' }), xres: A('Rassurer les abonnés sur les réseaux', 3, { bad: 'L\'agresseur lit que « la police est en route ».' }), xnet: A('Nettoyer la caisse pour rouvrir dimanche', 3, { from: 16, bad: 'Les traces ont disparu avant l\'arrivée de la police.' }) },
  ren: { arg: 'La recette du soir, 41 000 €', e1: 'Les trois jours de mesures de E1', car: 'La sécurité de Carla', abs: 'La recherche de l\'absent' },
  sl: { phr: ['Pourquoi ne pas la rappeler ?', ['D:PUR:1']], arg: ['Pourquoi laisser partir l\'argent ?', ['D:PUR:2']], man: ['Pourquoi ne pas rentrer le chercher ?', ['D:PUR:5']], e1: ['Pourquoi couper E1 ?', ['D:PUR:6', 'D:SOI:3']] } },
  K8: { t0: 9 * 60 + 30, ev: [
    [0, 'Exercice annoncé. Trente-deux personnes dans le bâtiment. Mehdi joue l\'observateur.'], [3, 'Fumée d\'exercice dans les bureaux. Les occupants attendent une consigne.'], [8, 'Un visiteur en fauteuil est dans le couloir, près de la sortie de secours.'], [9, 'Au point de rassemblement, chacun parle à son voisin. Personne ne compte encore.']],
  ac: {
    ala: A('Déclencher l\'alarme d\'évacuation', 1), sec: A('Appeler les secours, comme pour un vrai feu', 1, { pre: ['ala'] }), gui: A('Guider vers les sorties et vérifier les pièces en partant', 4, { pre: ['ala'] }), pmr: A('Accompagner le visiteur en fauteuil jusqu\'à la cour', 3, { from: 5, pre: ['ala'] }), com: A('Compter au point de rassemblement : 31 sur 32', 2, { pre: ['gui', 'pmr'] }), don: A('Une seule personne donne le compte aux pompiers', 1, { pre: ['com', 'sec'] }), rep: A('Autoriser le retour après accord des pompiers', 1, { pre: ['don'] }),
    xasc: A('Prendre l\'ascenseur de service avec le visiteur', 2, { bad: 'L\'ascenseur s\'arrête en alarme incendie. Il est bloqué dedans.' }), xbad: A('Demander à chacun de badger en sortant', 3, { bad: 'Une file se forme devant le lecteur. La fumée avance.' }), xpc: A('Laisser cinq minutes pour enregistrer son travail', 5, { bad: 'Trois personnes sont encore à leur bureau quand la fumée entre.' }), xren: A('Rentrer chercher la trente-deuxième personne', 2, { pre: ['com'], bad: 'Elle était à la gare. Celui qui la cherche est dans la fumée.' }) },
  ren: {}, sl: {} },
};
const cri = L => CST.CRI[CST.sc(L).cri];
CST.criAt = (L, a) => { const x = L.cri.log.find(e => e.a === a); return x ? x.t : Infinity; };
CST.criNow = L => cri(L).t0 + L.cri.t;
CST.criSeen = L => cri(L).ev.filter(e => e[0] <= L.cri.t).map(e => [e[0], e[2] && CST.criAt(L, e[2]) > e[0] ? e[3] : e[1]]);
CST.criBad = L => L.cri.log.filter(e => cri(L).ac[e.a].bad);
CST.criSpec = cri;

// ===================================================================== rapport final (mission 8)
CST.REP = {
  dec: { non: 'Reporter l\'ouverture jusqu\'au prochain audit', apr: 'Ouvrir lundi, corrections de sûreté déjà faites', oui: 'Ouvrir lundi, corrections de sûreté en juillet' },
  st: { chn: ['La sortie de secours s\'ouvre de nouveau', ['D:TRA:4'], 1], absn: ['Le compte d\'évacuation aura un responsable nommé', ['R:B2b', 'D:EXE:2'], 1], sce: ['La valeur du scellé 2027-014 peut être contestée', ['D:REG:3', 'D:REG:4', 'D:BLA:2'], 1], zer: ['L\'exercice du 8 juin n\'a montré aucun danger', [], 0], vol: ['Le badge scellé a été échangé entre le 17 et le 19 mai', [], 0], tou: ['Le bâtiment est conforme au plan validé en février', [], 0] },
};

// ===================================================================== lexique
CST.LEX = [
  ['access control vestibule', 'Sas à deux portes', 'Une seule porte s\'ouvre à la fois. Ancien nom courant : mantrap.'], ['bollard', 'Borne anti-véhicule', 'Un obstacle fixe ou escamotable contre un véhicule lancé.'], ['tailgating', 'Passage en suivant', 'Entrer derrière une personne autorisée, à son insu.'], ['piggybacking', 'Passage avec complicité', 'Même geste, avec l\'accord de la personne. Certains textes ne font pas la différence.'],
  ['perimeter', 'Périmètre', 'La limite du site : clôture, portail, façade.'], ['delay', 'Retarder', 'Gagner du temps après l\'alerte.'], ['deter', 'Dissuader', 'Faire renoncer avant l\'essai.'], ['deny', 'Refuser l\'accès', 'Empêcher d\'entrer.'], ['restricted area', 'Zone restreinte', 'Une pièce où peu de gens entrent, et où l\'on sait qui.'], ['work area', 'Espace de travail', 'Un endroit où l\'on travaille chaque jour.'],
  ['wiring closet', 'Local de brassage', 'Le petit local des câbles et des commutateurs.'], ['intermediate distribution facility (IDF)', 'Répartiteur d\'étage', 'Relie les prises d\'un étage au répartiteur général. Le programme 2027 écrit « frame ».'], ['main distribution frame (MDF)', 'Répartiteur général', 'Là où arrivent les liaisons de l\'opérateur.'], ['media storage', 'Local des supports', 'Bandes, disques et leurs copies.'], ['evidence storage', 'Local des preuves', 'Un coffre, un registre, très peu de clés.'], ['chain of custody', 'Chaîne de possession', 'Qui a tenu la preuve, quand et pourquoi, sans trou.'],
  ['utilities', 'Réseaux de service', 'Électricité, eau, gaz, télécoms. Pas des « utilitaires ».'], ['HVAC', 'Chauffage, ventilation, climatisation', 'Heating, ventilation, and air conditioning.'], ['uninterruptible power supply (UPS)', 'Onduleur', 'Tient quelques minutes sur batterie.'], ['generator', 'Groupe électrogène', 'Prend le relais pour des heures, tant qu\'il a du carburant.'], ['brownout', 'Baisse de tension durable', 'La lumière faiblit, les alimentations souffrent.'], ['sag', 'Creux de tension', 'Une baisse courte.'], ['surge', 'Surtension', 'Une hausse de tension qui dure.'], ['spike', 'Pic de tension', 'Une hausse très brève, par exemple la foudre.'], ['blackout', 'Coupure générale', 'Plus de courant du tout, pour longtemps.'], ['emergency power off (EPO)', 'Coupure d\'urgence', 'Le bouton qui arrête toute la salle.'],
  ['fire suppression', 'Extinction', 'Éteindre ou contenir. À ne pas confondre avec detection.'], ['wet pipe', 'Réseau sous eau', 'L\'eau est dans les tuyaux.'], ['dry pipe', 'Réseau sous air', 'L\'air retient l\'eau : utile là où il gèle.'], ['preaction', 'Préaction', 'L\'eau n\'entre qu\'après une détection.'], ['deluge', 'Déluge', 'Toutes les têtes sont ouvertes.'], ['clean agent', 'Agent propre', 'Un gaz qui ne laisse pas de résidu.'], ['incipient stage', 'Stade naissant', 'Le tout début d\'un feu, avant la fumée visible.'],
  ['fail safe', 'Sûr pour les personnes en cas de panne', 'Sans courant, la porte s\'ouvre.'], ['fail secure', 'Protégé en cas de panne', 'Sans courant, la porte reste verrouillée depuis l\'extérieur.'], ['egress', 'Sortie', 'Le chemin pour quitter un lieu. Free egress : sortie libre.'], ['safety', 'Sécurité des personnes', 'La vie et la santé, avant tout.'], ['security', 'Sûreté, sécurité', 'La protection contre la malveillance.'], ['duress', 'Contrainte', 'Agir sous la menace.'], ['duress code', 'Code de contrainte', 'Un signal discret qui dit « on me force ».'],
  ['shelter in place', 'Mise à l\'abri sur place', 'Rester dedans, quand le danger est dehors.'], ['assembly point', 'Point de rassemblement', 'Là où l\'on se compte.'], ['occupant emergency plan (OEP)', 'Plan d\'urgence des occupants', 'Protège les gens. Le plan de reprise, lui, protège les services.'], ['insider threat', 'Menace interne', 'Un salarié ou un prestataire, malveillant ou négligent.'], ['2FA fatigue', 'Lassitude du second facteur', 'Inonder quelqu\'un de demandes jusqu\'à ce qu\'il accepte.'], ['facility', 'Bâtiment, installation', 'Un lieu, pas une facilité.'],
];
[CST.DOCS, CST.EQ, CST.AUD, CST.CRI, CST.FIRE, CST.ABO, CST.ENV, CST.ROOMS, CST.TRK, CST.SIGN, CST.TRIP, CST.INT, CST.USE, CST.REP, CST.TM].forEach(o => frAll(o));

// ===================================================================== missions : ce que chacune ouvre
const EQ2 = { P3: ['bad', 'con', 'pan'], P6: ['bad'], P9: ['bad'], P16: ['cha', 'pan', 'con'], TER: ['cam'] };
CST.SC = {
  'cissite-1': { t: 'Quatre adresses', d: '2027-01-11', pages: ['sites', 'pieces'], docs: ['CDC', 'PLU', 'VEN', 'PPI', 'FON', 'BAI', 'EST', 'ENE', 'ETU', 'POL'] },
  'cissite-2': { t: 'Le bâtiment Est, sur le papier', d: '2027-02-01', pages: ['plan', 'essais', 'marges', 'sorties', 'abords', 'cameras', 'porte', 'pieces'], docs: ['INT', 'USA', 'DPO', 'ENV', 'CHA'], eq: EQ2, budget: 58000, resp: 240, sl: { resp: ['Le temps que l\'intrus doit perdre', ['D:INT:1']], pomp: ['L\'endroit où rien de fixe n\'est permis', ['D:USA:1']], sort: ['La règle de sortie', ['D:USA:3']], bur: ['L\'endroit où l\'on ne filme pas', ['D:DPO:2']] } },
  'cissite-3': { t: 'Le disque disparu', d: '2027-04-09', pages: ['traces', 'enquete', 'scelles', 'coffre', 'pieces'], docs: ['BDG', 'VIS', 'IMG', 'PLA', 'PER', 'ALA', 'CON', 'PRC'], inq: 'I3', sl: { pri: ['Par quoi commencer, et pourquoi ?', ['D:IMG:4', 'D:PRC:1']] } },
  'cissite-4': { t: 'Le feu, puis l\'argent', d: '2027-04-12', pages: ['feu', 'tuyaux', 'pieces'], docs: ['LOC', 'BAN', 'FEN', 'FAC', 'POM'], fbud: 52000 },
  'cissite-5': { t: 'La ronde de Coline', d: '2027-05-03', pages: ['ronde', 'energie', 'coupes', 'coffre', 'pieces'], docs: ['REF', 'GRA', 'RON'], aud: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'], atime: 180 },
  'cissite-6': { t: 'Partir et revenir', d: '2027-05-10', pages: ['voyages', 'suivi', 'signaux', 'telephone', 'pieces'], docs: ['VOY', 'AVI', 'TRV', 'RET', 'SIG'], trips: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'], sl: { dest: ['Pourquoi protéger quelqu\'un qui n\'emporte rien ?', ['D:VOY:2', 'D:AVI:3']], don: ['Qui emporte des données confidentielles ?', ['D:TRV:1']], ret: ['Pourquoi agir encore après le retour ?', ['D:RET:1', 'D:RET:2', 'D:RET:3']] } },
  'cissite-7': { t: 'Le dossier bleu', d: '2027-05-22', pages: ['crise', 'sorties', 'pieces'], docs: ['PUR', 'ROL', 'SOI'], cri: 'K7' },
  'cissite-8': { t: 'Ouvrir lundi', d: '2027-06-11', pages: ['plan', 'essais', 'marges', 'sorties', 'ronde', 'traces', 'enquete', 'coffre', 'voyages', 'crise', 'rapport', 'pieces'], docs: ['OUV', 'TRA', 'REG', 'BD2', 'BLA', 'EXE', 'CLA', 'USA', 'DPO', 'REF', 'PRC', 'GRA'],
    eq: { P1: [], P2: ['cable'], P3: ['bad', 'con', 'pan', 'borne'], P6: ['sas', 'bad', 'pan'], P7: ['bad', 'pan'], P9: ['pin', 'renf', 'pan'], P11: ['renf', 'pan'], P16: ['cha', 'pan', 'con'], TER: ['cam'], BUR: ['cam'] }, budget: 8000, resp: 240,
    aud: ['B1', 'B2', 'B3'], atime: 70, inq: 'I8', trips: ['T9', 'T10'], cri: 'K8' },
};
/* Le bâtiment tel qu'il est ouvert en avril, pour les missions qui ne portent pas sur le plan. */
const BUILT = { P1: ['con'], P2: ['cable'], P3: ['bad', 'con', 'pan', 'borne'], P6: ['sas', 'bad', 'pan'], P7: ['bad', 'pan'], P9: ['pin', 'renf', 'pan'], P11: ['renf', 'pan'], P12: ['bad', 'pan'], P15: ['dal'], P16: ['pan', 'con'], TER: ['cam'], HAL: ['cam'] };
CST.sc = L => CST.SC[L.lab] || CST.SC['cissite-1'];

CST.createLab = spec => {
  const id = CST.SC[spec.id] ? spec.id : 'cissite-1', s = CST.SC[id];
  const L = { lab: id, today: s.d, ui: { route: 'home' }, hand: null, pf: {}, ev: [], src: {}, site: { c: {}, fix: {}, run: null }, plan: { eq: clone(s.eq || {}), fail: {}, resp: s.resp || 240, run: null }, fire: { r: {}, cls: {}, run: null, ren: {} }, aud: { runs: [], c: {} }, inq: { v: {}, fix: {}, pres: [] }, trv: { flag: {}, m: { 1: [], 2: [], 3: [] }, run: null }, sig: {}, cri: { t: 0, log: [], ren: [] }, rep: { dec: '', st: [], sent: false }, phone: { log: [], num: false, warn: false }, clk: 19.5, view: { on: ['a'], lum: false }, door: { mode: 'safe', pan: false, power: true }, pipe: { k: 'eau', smoke: false, heat: false, broken: false }, abo: {}, en: { on: {}, run: null }, vars: [], esc: { from: 'BUR', fire: '' } };
  Object.keys(CST.CAND).forEach(k => { L.site.c[k] = { risk: '', dec: '' }; }); CST.FROOM.forEach(r => { L.fire.r[r] = { det: '', sup: '', o: [] }; }); (s.aud || []).forEach(a => { L.aud.c[a] = { v: '', g: '', act: '', who: '' }; });
  if (!s.eq && id !== 'cissite-1') L.plan.eq = clone(BUILT);
  if (s.eq && s.eq.P9) Object.keys(s.eq).forEach(p => { if (CST.PASS[p] && s.eq[p].some(e => EQS[e].el)) L.plan.fail[p] = 'safe'; });
  if (id === 'cissite-8') L.trv.m = { 1: ['num', 'chif'], 2: ['num', 'chif', 'itin', 'ass', 'disc'], 3: ['num', 'itin', 'chif', 'disc', 'ass', 'bri'] };
  if (s.setup) s.setup(L); return L;
};

// ===================================================================== preuves
CST.ref = (L, ref) => {
  const [k, a, b] = String(ref || '').split(':');
  if (k === 'D' && CST.DOCS[a] && CST.sc(L).docs.includes(a) && CST.DOCS[a].lines[+b - 1]) return { t: CST.DOCS[a].lines[+b - 1], from: CST.DOCS[a].t };
  if (k === 'R' && L.aud.runs.includes(a)) return { t: CST.CHK[a].r, from: 'Ta vérification : ' + CST.CHK[a].t };
  if (k === 'Q' && EQS[a]) return { t: EQS[a].t, from: 'Équipement', eq: a };
  return null;
};
CST.has = (L, key, refs) => !!L.pf[key] && [].concat(refs).includes(L.pf[key]);
/* Lignes qui prouvent honnêtement chaque décision, et ce que doit montrer une preuve quand la ligne posée ne suffit pas. */
CST.valid = (L, key) => {
  const [k, a] = key.split('|'), s = CST.sc(L), I = CST.INQ[s.inq], K = CST.CRI[s.cri];
  if (k === 'site') return CST.CAND[a].pf; if (k === 'fix') return CST.WEAK[a].pf; if (k === 'sl') return s.sl[a][1]; if (k === 'aud') return CST.AUD[a].pf.map(x => (x.startsWith('D:') ? x : 'R:' + x));
  if (k === 'st') return I.steps[a][1]; if (k === 'hyp') return I.hyp[a].pf; if (k === 'def') return I.fail[a].pf; if (k === 'sig') return CST.SIGN[a].pf; if (k === 'cri') return K.sl[a][1]; if (k === 'rep') return CST.REP.st[a][1];
  if (k === 'cls') return ['D:LOC:' + ({ E1: 1, TEC: 2, ARC: 3, BUR: 4 })[a]]; if (k === 'cof') return ['D:BAN:1', 'D:BAN:2']; if (k === 'ren') return a === 'why' ? ['D:FEN:2', 'D:LOC:4'] : ['D:FAC:1']; return [];
};
const NEED = { site: 'il faut un fait sur cette adresse, venu d\'une source sans intérêt dans la vente', fix: 'il faut le constat qui rend cette mesure nécessaire', sl: 'il faut la phrase qui répond à la question posée', aud: 'il faut un résultat vu ou mesuré sur place, pas une déclaration', st: 'il faut la trace de ce moment précis', hyp: 'il faut un fait qui soutient ou contredit cette hypothèse', def: 'il faut la trace qui montre le défaut lui-même',
  sig: 'il faut la consigne qui correspond à ce signal', cri: 'il faut la phrase du plan ou du dispositif qui autorise ce choix', rep: 'il faut un fait établi cette semaine qui montre cette phrase', cls: 'il faut dire ce qui brûle dans cette pièce', cof: 'il faut la limite que les bandes supportent', ren: 'il faut dire pourquoi la perte est supportable, ou qui a le droit de l\'accepter' };
const RULES = ['CDC', 'REF', 'GRA', 'RON', 'OUV', 'VOY'];
/* Le retour n'apparaît qu'une fois la décision prise ; il dit ce qui manque, pas quelle ligne choisir. */
CST.proofNote = (L, key) => {
  const ref = L.pf[key]; if (!ref || CST.valid(L, key).includes(ref)) return ''; const [k, a] = key.split('|'), d = ref.split(':')[1];
  const c = k === 'site' ? L.site.c[a].dec && L.site.c[a].risk : k === 'fix' ? L.site.fix[a] : k === 'aud' ? L.aud.c[a].v : k === 'hyp' ? L.inq.v[a] : k === 'def' ? L.inq.fix[a] : k === 'sig' ? L.sig[a] && L.sig[a].a && L.sig[a].k : true; if (!c) return '';
  const src = d === 'VEN' ? 'Le vendeur a intérêt à le dire' : d === 'ETU' ? 'Cette étude a treize ans' : RULES.includes(d) && k !== 'sl' ? 'Cette ligne dit ce qui est exigé, pas ce qui est' : ref[0] === 'R' ? 'Ce résultat ne tranche pas' : 'Cette ligne ne suffit pas'; return `${src} : ${NEED[k]}.`;
};
CST.usedBy = (L, ref) => Object.values(L.pf).includes(ref);

// ===================================================================== opérations
const log = (L, t) => { L.ev.push({ t }); if (L.ev.length > 120) L.ev.shift(); };
const inSc = (list, x, m) => { if (!list || !list.includes(x)) err(m || 'Cet élément n\'est pas dans ce dossier.'); };
const OPS = {
  'hand.take': (L, a) => { if (!CST.ref(L, a.ref)) err('Cette ligne n\'est pas disponible.'); L.hand = L.hand === a.ref ? null : a.ref; },
  'hand.drop': L => { L.hand = null; },
  'pf.put': (L, a) => { const r = L.hand && CST.ref(L, L.hand); if (!r) err('Prends d\'abord une ligne dans une pièce, puis pose-la ici.'); if (r.eq) err('Un équipement se pose sur le plan, pas ici.'); L.pf[a.key] = L.hand; L.hand = null; log(L, `Preuve posée : « ${r.t.slice(0, 90)} »`); },
  'pf.del': (L, a) => { delete L.pf[a.key]; },
  'src.set': (L, a) => { inSc(CST.sc(L).docs, a.doc); if (a.why && !CST.SRCWHY[a.why]) err('Motif inconnu.'); if (a.why) L.src[a.doc] = a.why; else delete L.src[a.doc]; log(L, `${CST.DOCS[a.doc].t} : ${a.why ? 'pièce écartée' : 'pièce gardée'}`); },
  'site.set': (L, a) => { const c = L.site.c[a.id]; if (!c) err('Adresse inconnue.'); if (a.f === 'risk' && a.v && !CST.HAZ[a.v]) err('Danger inconnu.'); if (a.f === 'dec' && a.v && !CST.DEC[a.v]) err('Décision inconnue.'); c[a.f] = a.v; log(L, `${CST.CAND[a.id].t} : ${a.f === 'dec' ? (CST.DEC[a.v] || 'sans décision') : (CST.HAZ[a.v] || 'sans danger choisi')}`); },
  'site.fix': (L, a) => { if (!CST.WEAK[a.id]) err('Faiblesse inconnue.'); if (a.v) L.site.fix[a.id] = a.v; else delete L.site.fix[a.id]; },
  'site.run': L => { const k = CST.kept(L); if (k.length !== 1) err(k.length ? 'Une seule adresse peut être retenue avant de jouer trente ans.' : 'Retiens d\'abord une adresse.'); L.site.run = CST.siteSig(L); log(L, `Trente ans joués à l'adresse : ${CST.CAND[k[0]].t}`); },
  'plan.put': (L, a) => { const e = EQS[a.eq]; if (!e || !CST.sc(L).eq) err('Équipement indisponible.'); if (!e.on.includes(a.at)) err(`« ${e.t} » ne se pose pas ici : ${lab(a.at)}.`); const l = L.plan.eq[a.at] = eqAt(L, a.at).slice(); if (l.includes(a.eq)) err('Cet équipement est déjà en place ici.'); if (a.eq === 'cha') err('Une sortie de secours ne s\'enchaîne pas.'); if (e.g) L.plan.eq[a.at] = l.filter(x => EQS[x].g !== e.g); L.plan.eq[a.at].push(a.eq); if (e.el && !L.plan.fail[a.at]) L.plan.fail[a.at] = 'safe'; log(L, `Posé : ${e.t}, ${lab(a.at)}`); },
  'plan.del': (L, a) => { if (!hasEq(L, a.at, a.eq)) err('Cet équipement n\'est pas ici.'); L.plan.eq[a.at] = eqAt(L, a.at).filter(x => x !== a.eq); if (!electric(L, a.at)) delete L.plan.fail[a.at]; log(L, `Retiré : ${EQS[a.eq].t}, ${lab(a.at)}`); },
  'plan.fail': (L, a) => { if (!electric(L, a.at)) err('Cette porte n\'a pas de verrou électrique.'); if (!['safe', 'secure'].includes(a.v)) err('Réglage inconnu.'); L.plan.fail[a.at] = a.v; log(L, `${CST.PASS[a.at].t} : sans courant, ${a.v === 'safe' ? 'elle s\'ouvre' : 'elle reste verrouillée depuis l\'extérieur'}`); },
  'plan.run': L => { L.plan.run = CST.planSig(L); const r = CST.planRes(L); log(L, `Essais du plan : ${r.int.filter(x => x[1].ok).length} intrusions arrêtées sur ${r.int.length}, ${r.use.filter(x => x[1].ok).length} usages tenus sur ${r.use.length}`); },
  'plan.save': L => { if (L.vars.length >= 3) err('Trois plans sont déjà gardés. Supprimes-en un.'); L.vars.push({ eq: clone(L.plan.eq), fail: clone(L.plan.fail), c: CST.planCost(L) }); },
  'plan.load': (L, a) => { const v = L.vars[a.i]; if (!v) err('Plan introuvable.'); L.plan.eq = clone(v.eq); L.plan.fail = clone(v.fail); log(L, 'Plan gardé repris'); },
  'plan.drop': (L, a) => { L.vars.splice(a.i, 1); },
  'esc.set': (L, a) => { if (!CST.ZONES[a.v] && a.v !== '') err('Pièce inconnue.'); L.esc[a.f === 'fire' ? 'fire' : 'from'] = a.v; },
  'abo.set': (L, a) => { if (!CST.ABO[a.k]) err('Élément inconnu.'); L.abo[a.k] = !L.abo[a.k]; },
  'phone.do': (L, a) => { const S = CST.phoneState(L), P = L.phone; if (a.a === 'num') { P.num = !P.num; P.log = []; P.warn = false; return; } if (a.a === 'reset') { P.log = []; P.warn = false; return; } if (a.a === 'warn') { P.warn = true; return; } if (!S.cur) err('Plus aucune demande.'); if (a.a === 'oui' && P.num && !S.cur[2]) err('L\'application demande le nombre affiché sur l\'écran de connexion. Lina ne voit aucun écran : elle ne peut pas valider.'); P.log.push(a.a === 'oui' ? 'oui' : 'non'); },
  'clk.set': (L, a) => { const v = +a.v; if (!(v >= 19 && v <= 24)) err('Heure hors de la soirée.'); L.clk = v; },
  'view.set': (L, a) => { if (a.k === 'lum') { L.view.lum = !L.view.lum; return; } if (!CST.CAMP[a.k]) err('Emplacement inconnu.'); const o = L.view.on; if (!o.includes(a.k) && o.length >= 3) err('Trois caméras au plus. Retires-en une.'); L.view.on = o.includes(a.k) ? o.filter(x => x !== a.k) : o.concat(a.k); },
  'door.set': (L, a) => { if (!(a.k in L.door)) err('Réglage inconnu.'); L.door[a.k] = a.k === 'mode' ? (a.v === 'secure' ? 'secure' : 'safe') : !L.door[a.k]; },
  'pipe.set': (L, a) => { if (a.k === 'k') { if (!CST.PIPE[a.v]) err('Réseau inconnu.'); L.pipe = { k: a.v, smoke: false, heat: false, broken: false }; } else if (['smoke', 'heat', 'broken'].includes(a.k)) L.pipe[a.k] = !L.pipe[a.k]; else err('Événement inconnu.'); },
  'en.set': (L, a) => { if (!CST.ENQ[a.k]) err('Équipement inconnu.'); L.en.on[a.k] = !L.en.on[a.k]; L.en.run = null; },
  'en.run': L => { L.en.run = JSON.stringify(L.en.on); log(L, `Banc d'énergie : ${CST.enRes(L).filter(x => x.ok).length} épreuves tenues sur 7`); },
  'fire.set': (L, a) => { const x = L.fire.r[a.r]; if (!x) err('Pièce inconnue.'); if (a.f === 'det') { if (a.v && !CST.DET[a.v]) err('Détecteur inconnu.'); x.det = a.v; } else if (a.f === 'sup') { if (a.v && !CST.SUP[a.v]) err('Extinction inconnue.'); x.sup = a.v; } else { const o = CST.FOPT[a.v]; if (!o || (o.only && o.only !== a.r)) err('Option indisponible dans cette pièce.'); x.o = x.o.includes(a.v) ? x.o.filter(y => y !== a.v) : x.o.concat(a.v); } log(L, `Incendie, ${lab(a.r)} : réglage modifié`); },
  'fire.cls': (L, a) => { if (!L.fire.r[a.r] || (a.v && !CST.FCLS[a.v])) err('Classe inconnue.'); L.fire.cls[a.r] = a.v; },
  'fire.run': L => { if (CST.FROOM.some(r => !L.fire.r[r].det && !L.fire.r[r].sup)) err('Chaque pièce doit avoir au moins un choix avant l\'essai.'); L.fire.run = CST.fireSig(L); log(L, `Huit essais de feu : ${CST.fireRes(L).filter(x => x.ok).length} réussis`); },
  'fire.ren': (L, a) => { if (a.f === 'room' && a.v && !L.fire.r[a.v]) err('Pièce inconnue.'); if (a.f === 'by' && a.v && !CST.PEOPLE[a.v]) err('Personne inconnue.'); L.fire.ren[a.f] = a.v; },
  'aud.run': (L, a) => { const c = CST.CHK[a.k]; if (!c) err('Vérification inconnue.'); inSc(CST.sc(L).aud, c.a); if (L.aud.runs.includes(a.k)) err('Déjà faite.'); if (CST.audTime(L) + c.min > CST.sc(L).atime) err(`Il reste ${CST.sc(L).atime - CST.audTime(L)} minutes : cette vérification en demande ${c.min}.`); L.aud.runs.push(a.k); log(L, `Vérifié : ${c.t}`); },
  'aud.reset': L => { L.aud.runs = []; Object.keys(L.pf).forEach(k => { if (String(L.pf[k]).startsWith('R:')) delete L.pf[k]; }); if (L.hand && L.hand.startsWith('R:')) L.hand = null; log(L, 'Ronde recommencée'); },
  'aud.set': (L, a) => { const c = L.aud.c[a.id]; if (!c) err('Point inconnu.'); if (a.f === 'who' && a.v && !CST.PEOPLE[a.v]) err('Personne inconnue.'); if (!(a.f in c)) err('Champ inconnu.'); c[a.f] = a.v; if (a.f === 'v' && a.v !== 'ko') { c.g = ''; c.act = ''; c.who = ''; } },
  'inq.v': (L, a) => { const I = CST.INQ[CST.sc(L).inq]; if (!I || !I.hyp[a.id]) err('Hypothèse inconnue.'); if (a.v && !CST.HV[a.v]) err('Conclusion inconnue.'); L.inq.v[a.id] = a.v; },
  'inq.fix': (L, a) => { const I = CST.INQ[CST.sc(L).inq]; if (!I || !I.fail[a.id]) err('Défaut inconnu.'); if (a.v && !CST.FIXI[a.v]) err('Correction inconnue.'); L.inq.fix[a.id] = a.v; },
  'pres.do': (L, a) => { const o = CST.PRES.obj[a.o], g = CST.PRES.g[a.g]; if (!o || !g) err('Geste inconnu.'); if (g.on !== 'all' && g.on !== o.kind) err('Ce geste ne convient pas à cette pièce.'); if (L.inq.pres.some(x => x.o === a.o && x.g === a.g)) err('Déjà fait.'); if (a.g === 'exp' && CST.PRES.t0 + CST.presTime(L) + g.min > CST.PRES.end) err('Trop tard : les images de jeudi sont effacées à 20 h, avant la fin de l\'export.'); L.inq.pres.push({ o: a.o, g: a.g }); log(L, `${o.t} : ${g.t.toLowerCase()}, fini à ${hm(CST.PRES.t0, CST.presTime(L))}`); },
  'pres.reset': L => { L.inq.pres = []; log(L, 'Conservation reprise depuis 17 h 40'); },
  'trv.flag': (L, a) => { if (!CST.TA[a.k]) err('Critère inconnu.'); const v = +a.v || 1; if (![1, 2, 3].includes(v)) err('Niveau inconnu.'); L.trv.flag[a.k] = v; },
  'trv.m': (L, a) => { const l = L.trv.m[a.l]; if (!l || !CST.TM[a.k]) err('Mesure inconnue.'); L.trv.m[a.l] = l.includes(a.k) ? l.filter(x => x !== a.k) : l.concat(a.k); },
  'trv.run': L => { L.trv.run = CST.trvSig(L); const r = CST.sc(L).trips.map(t => CST.tripRes(L, t)); log(L, `Règle essayée : ${r.filter(x => x.ok).length} voyages sur ${r.length} se passent bien`); },
  'sig.set': (L, a) => { if (!CST.SIGN[a.id]) err('Signal inconnu.'); L.sig[a.id] = L.sig[a.id] || { k: '', a: '' }; if (a.f === 'k' && a.v && !CST.SK[a.v]) err('Famille inconnue.'); if (a.f === 'a' && a.v && !CST.SA[a.v]) err('Geste inconnu.'); L.sig[a.id][a.f] = a.v; },
  'cri.do': (L, a) => { const K = cri(L), x = K && K.ac[a.a]; if (!x) err('Action inconnue.'); if (L.cri.log.some(e => e.a === a.a)) err('C\'est déjà fait.'); if (x.from && L.cri.t < x.from) err('Rien ne le demande encore.'); const p = (x.pre || []).find(y => !L.cri.log.some(e => e.a === y)); if (p) err('Trop tôt : ce geste suppose une étape que tu n\'as pas encore faite.'); L.cri.t += x.min; L.cri.log.push({ a: a.a, t: L.cri.t }); log(L, `${hm(K.t0, L.cri.t)} : ${x.t}`); },
  'cri.wait': L => { L.cri.t += 1; },
  'cri.reset': L => { const K = cri(L); L.cri = { t: 0, log: [], ren: [] }; Object.keys(K.sl).forEach(k => { delete L.pf['cri|' + k]; }); log(L, 'Cellule reprise depuis le début'); },
  'cri.ren': (L, a) => { const K = cri(L); if (!K.ren[a.k]) err('Choix inconnu.'); L.cri.ren = L.cri.ren.includes(a.k) ? L.cri.ren.filter(x => x !== a.k) : L.cri.ren.concat(a.k); },
  'rep.dec': (L, a) => { if (a.v && !CST.REP.dec[a.v]) err('Décision inconnue.'); L.rep.dec = a.v; L.rep.sent = false; },
  'rep.st': (L, a) => { if (!CST.REP.st[a.k]) err('Phrase inconnue.'); L.rep.st = L.rep.st.includes(a.k) ? L.rep.st.filter(x => x !== a.k) : L.rep.st.concat(a.k); L.rep.sent = false; },
  'rep.send': L => { if (!L.rep.dec) err('La page n\'a pas de décision.'); if (L.rep.st.length !== 3) err('Gérard lit trois phrases. Choisis-en exactement trois.'); const no = L.rep.st.find(k => !L.pf['rep|' + k]); if (no) err(`Sans preuve, la phrase ne part pas : « ${CST.REP.st[no][0]} ».`); L.rep.sent = true; log(L, 'Page envoyée à la direction'); },
};
CST.act = (L, op, a) => { const f = OPS[op]; if (!f) err('Opération inconnue : ' + op); return f(L, a || {}); };
CST.ops = Object.keys(OPS);
/* Pose directe d'une preuve : même chemin que la console, utilisée par les solutions. */
CST.put = (L, key, ref) => { L.hand = null; CST.act(L, 'hand.take', { ref }); CST.act(L, 'pf.put', { key }); };

// ===================================================================== avancement : ce qui manque, jamais ce qui est faux
CST.progress = L => {
  const s = CST.sc(L), P = s.pages, out = [], n = l => l.filter(Boolean).length; const add = (go, t, a, tot) => out.push({ go, t, n: a, tot, ok: a >= tot });
  if (P.includes('sites')) { const k = Object.keys(CST.CAND); add('sites', 'Adresses jugées, preuve posée', n(k.map(c => L.site.c[c].risk && L.site.c[c].dec && L.pf['site|' + c])), 4); add('sites', 'Faiblesses du site retenu traitées', n(Object.keys(CST.WEAK).map(w => L.site.fix[w] && L.pf['fix|' + w])), 4); add('sites', 'Trente ans joués, à jour', L.site.run && L.site.run === CST.siteSig(L) ? 1 : 0, 1); }
  if (P.includes('plan')) { if (s.sl) add('plan', 'Exigences reliées à une pièce', n(Object.keys(s.sl).map(k => L.pf['sl|' + k])), Object.keys(s.sl).length); add('essais', 'Essais à jour sur ce plan', L.plan.run === CST.planSig(L) ? 1 : 0, 1); }
  if (P.includes('feu')) { add('feu', 'Classes de feu choisies', n(CST.FROOM.map(r => L.fire.cls[r])), 4); add('feu', 'Pièces équipées', n(CST.FROOM.map(r => L.fire.r[r].det && L.fire.r[r].sup)), 4); add('feu', 'Renoncement écrit', L.fire.ren.room && L.fire.ren.by && L.pf['ren|why'] && L.pf['ren|who'] ? 1 : 0, 1); add('feu', 'Essais de feu à jour', L.fire.run && L.fire.run === CST.fireSig(L) ? 1 : 0, 1); }
  if (P.includes('ronde')) { add('ronde', 'Conclusions appuyées', n(s.aud.map(a => L.aud.c[a].v && L.pf['aud|' + a])), s.aud.length); }
  if (P.includes('enquete')) { const I = CST.INQ[s.inq]; add('enquete', 'Moments datés par une preuve', n(I.steps.map((x, i) => L.pf[`st|${i}`])), I.steps.length); add('enquete', 'Hypothèses jugées', n(Object.keys(I.hyp).map(h => L.inq.v[h] && L.pf['hyp|' + h])), Object.keys(I.hyp).length); add('enquete', 'Défauts corrigés', n(Object.keys(I.fail).map(x => L.inq.fix[x] && L.pf['def|' + x])), Object.keys(I.fail).length); }
  if (P.includes('scelles')) add('scelles', 'Éléments pris en charge', new Set(L.inq.pres.map(x => x.o)).size, 3); if (P.includes('scelles')) add('scelles', 'Ordre justifié par une pièce', L.pf['sl|pri'] ? 1 : 0, 1);
  if (P.includes('voyages')) { if (s.sl) add('voyages', 'Raisons reliées à une pièce', n(Object.keys(s.sl).map(k => L.pf['sl|' + k])), Object.keys(s.sl).length); add('voyages', 'Règle essayée, à jour', L.trv.run && L.trv.run === CST.trvSig(L) ? 1 : 0, 1); }
  if (P.includes('signaux')) add('signaux', 'Signaux traités', n(Object.keys(CST.SIGN).map(k => L.sig[k] && L.sig[k].k && L.sig[k].a && L.pf['sig|' + k])), 5);
  if (P.includes('crise')) { const K = cri(L); add('crise', 'Cellule engagée', L.cri.log.length ? 1 : 0, 1); if (Object.keys(K.sl).length) add('crise', 'Décisions reliées à une consigne', n(Object.keys(K.sl).map(k => L.pf['cri|' + k])), Object.keys(K.sl).length); }
  if (P.includes('rapport')) add('rapport', 'Page envoyée', L.rep.sent ? 1 : 0, 1);
  return out;
};

CST.snapshot = L => JSON.stringify(L);
CST.restore = (spec, json) => { const base = CST.createLab(spec || {}); let o; try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return base; } return o && o.lab === base.lab ? Object.assign(base, clone(o)) : base; };
CST.api = { act: CST.act, put: CST.put, has: CST.has };
if (typeof module !== 'undefined') module.exports = CST;
})(typeof window !== 'undefined' ? window : globalThis);

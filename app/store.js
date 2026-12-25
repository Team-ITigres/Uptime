/* Uptime — progression : profil, XP, rangs, série, succès, cartes (Leitner), export/import.
   Une seule clé localStorage « uptime-v2 » ; tout fonctionne aussi sans stockage. */
(function (G) {
'use strict';
const U = G.Uptime, KEY = 'uptime-v2', DAY = U.DAY;

const fresh = () => ({
  v: 2, created: Date.now(), name: '', onboarded: false, xp: 0,
  streak: { last: null, n: 0, best: 0 }, days: {}, courses: {}, labs: {}, cards: {}, ach: {}, chest: {},
  set: { snd: true, anim: true }, stats: { rev: 0, quizOk: 0, quizN: 0, cmds: 0, explore: 0 },
  last: null, meta: {}, ret: null,
  exams: {}, // examens blancs, par certification (app/exam.js) : examen en cours, dernier bilan, 10 dernières notes ; lab blanc : exams.ccie (app/lab.js)
  bts: {}, // avancement des modules BTS (app/bts-mod.js) : identifiants d'étapes cochées, jamais de texte personnel
  goal: 15, // objectif de rythme (minutes par jour) : 15, 30 ou 45 ; sert au plan du jour et à l'anneau d'XP
});
// Poids de la progression. La sauvegarde d'état d'une mission (rec.snap) pèse jusqu'à 250 Ko : gardées toutes, elles
// dépassent vite la taille admise par le serveur des comptes (et par le stockage du navigateur en mode local).
// On ne garde donc que les sauvegardes des missions touchées le plus récemment (3 au plus, 500 Ko au total) ; une mission
// sans sauvegarde reprend par son journal de commandes, rejoué. Les journaux des missions réussies ne sont gardés que pour
// les 20 dernières touchées : au-delà, rouvrir la mission repart d'un labo neuf (elle reste réussie).
const SNAP_MAX = 3, SNAP_BYTES = 500e3, JOURNAL_DONE_MAX = 20;
function trimLabs(p) {
  p = p || P; if (!p || !p.labs) return;
  const recs = Object.values(p.labs).filter(r => r && typeof r === 'object'), recent = (a, b) => (b.t || 0) - (a.t || 0);
  let n = 0, size = 0;
  for (const r of recs.filter(r => r.snap != null).sort(recent)) {
    let s = Infinity; try { s = JSON.stringify(r.snap).length; } catch (e) { /* sauvegarde illisible : on la retire */ }
    if (n < SNAP_MAX && size + s <= SNAP_BYTES) { n++; size += s; } else delete r.snap;
  }
  recs.filter(r => r.done && Array.isArray(r.j) && r.j.length).sort(recent).slice(JOURNAL_DONE_MAX).forEach(r => { r.j = []; });
}
function migrate(p) {
  const f = fresh();
  if (!p || typeof p !== 'object') return f;
  for (const k of Object.keys(f)) if (p[k] == null || typeof p[k] !== typeof f[k]) p[k] = f[k];
  for (const k of Object.keys(f.set)) if (p.set[k] == null) p.set[k] = f.set[k];
  for (const k of Object.keys(f.stats)) if (p.stats[k] == null) p.stats[k] = f.stats[k];
  for (const k of Object.keys(f.streak)) if (p.streak[k] == null) p.streak[k] = f.streak[k];
  if (![10, 15, 20, 30, 45, 60].includes(p.goal)) p.goal = f.goal;
  trimLabs(p);
  p.v = 2; return p;
}
// Ouvert en file:// (développement, outils de test) : progression dans localStorage, comme toujours.
// En http(s), app/account.js branche un autre support (compte sur le serveur, ou invité le temps de la visite) :
// localStorage n'est alors ni lu ni écrit.
const LOCAL = G.location.protocol === 'file:';
let P; let storageOK = true; let sink = null;
if (LOCAL) { try { P = migrate(JSON.parse(localStorage.getItem(KEY))); } catch (e) { storageOK = false; P = fresh(); } }
else P = fresh();
let saveT = 0;
const saveNow = () => { if (!LOCAL) return; try { localStorage.setItem(KEY, JSON.stringify(P)); storageOK = true; } catch (e) { storageOK = false; } };
const save = (now) => { if (sink) { sink.save(!!now); return; } if (now) { clearTimeout(saveT); saveNow(); return; } clearTimeout(saveT); saveT = setTimeout(saveNow, 120); };
G.addEventListener('pagehide', () => saveNow());

// ------------------------------------------------------------ rangs
// Repère pour les seuils : un cours entier rapporte environ 3 000 XP et le parcours complet environ 150 000 XP
// (écrans, quiz, missions). Le dernier rang demande donc à peu près les trois quarts du parcours.
const RANKS = [
  ['Stagiaire', 0, 'Tu découvres la salle serveur.'],
  ['Rebooteur en chef', 300, '« Tu as essayé d\'éteindre et de rallumer ? » Ça marche une fois sur deux.'],
  ['Technicien', 1000, 'Tu sais où sont les câbles, et pourquoi.'],
  ['Dompteur d\'imprimantes', 2500, 'Elle a senti ta peur. Tu as gagné quand même.'],
  ['Administrateur', 5000, 'On te confie la production.'],
  ['Chuchoteur de DNS', 9000, 'C\'est toujours le DNS. Maintenant, tu sais pourquoi.'],
  ['Survivant du vendredi 17 h', 14000, 'Tu ne déploies plus le vendredi. Enfin, presque plus.'],
  ['Ingénieur', 21000, 'Tu conçois, tu ne fais plus que configurer.'],
  ['Pompier de la prod', 30000, 'Tu éteins les incendies. Certains, tu les avais vus venir.'],
  ['Expert', 42000, 'On vient te chercher quand tout est cassé.'],
  ['Sorcier du terminal', 56000, 'La souris prend la poussière. Tab, Tab, Entrée.'],
  ['Architecte', 72000, 'Tu dessines l\'infra des trois prochaines années.'],
  ['Gardien du budget', 90000, 'Tu dis non avec un tableau, et on te remercie.'],
  ['Responsable d\'infra', 110000, 'L\'infra, l\'équipe et le budget : c\'est toi.'],
];
const RANK_ING = RANKS.findIndex(r => r[0] === 'Ingénieur'), RANK_LAST = RANKS.length - 1;
const rankOf = xp => { let i = 0; RANKS.forEach((r, k) => { if (xp >= r[1]) i = k; }); return i; };
const goalXP = () => (P.goal || 15) * 8; // environ 8 XP par minute d'apprentissage
const todayXP = () => P.days[U.dayKey()] || 0;
const rankInfo = (xp = P.xp) => { const i = rankOf(xp), cur = RANKS[i], nx = RANKS[i + 1]; return { i, name: cur[0], desc: cur[2], min: cur[1], next: nx ? nx[0] : null, nextAt: nx ? nx[1] : null, frac: nx ? (xp - cur[1]) / (nx[1] - cur[1]) : 1 }; };

// ------------------------------------------------------------ succès
const ACH = [
  ['first', 'Premier pas', 'Terminer ton premier chapitre.', 'flag'],
  ['combo5', 'En rythme', 'Enchaîner 5 bonnes réponses.', 'bolt'],
  ['combo10', 'Inarrêtable', 'Enchaîner 10 bonnes réponses.', 'bolt'],
  ['perfect', 'Sans faute', 'Finir un chapitre sans erreur au quiz.', 'target'],
  ['mission1', 'Sur le terrain', 'Réussir ta première mission.', 'mission'],
  ['nohint', 'Sans filet', 'Réussir une mission sans indice ni solution.', 'shield'],
  ['mission10', 'Opérateur', 'Réussir 10 missions.', 'terminal'],
  ['explore', 'Explorateur', 'Réussir une exploration de console.', 'explore'],
  ['course1', 'Service rétabli', 'Terminer un cours entier.', 'check'],
  ['phase0', 'Socle réseau', 'Terminer tous les cours de la phase 0.', 'net'],
  ['mem10', 'Mémoire vive', 'Réviser 10 cartes.', 'memory'],
  ['mem100', 'Mémoire longue', 'Réviser 100 cartes.', 'memory'],
  ['streak3', 'Régulier', '3 jours d\'affilée.', 'flame'],
  ['streak7', 'Semaine pleine', '7 jours d\'affilée.', 'flame'],
  ['streak30', 'Disponibilité 30 j', '30 jours d\'affilée.', 'pulse'],
  ['night', 'Astreinte', 'Apprendre après 22 h.', 'moon'],
  ['rank3', 'Ingénieur', 'Atteindre le rang Ingénieur.', 'star'],
  ['rank6', 'Responsable d\'infra', 'Atteindre le rang final.', 'cert'],
];
const courseAch = {}; // cid -> [[id, nom, desc]] (ids déjà préfixés par le cours, ex. vpn-adj)
const allAch = () => ACH.concat(...Object.entries(courseAch).map(([cid, l]) => l.map(a => [a[0], a[1], a[2], 'star', cid])));
function unlock(id) {
  if (P.ach[id]) return false;
  const a = allAch().find(x => x[0] === id); if (!a) return false;
  P.ach[id] = Date.now(); save();
  setTimeout(() => { U.toast(`<span class="u-flipc" aria-hidden="true"><span class="u-flipc-in"><span class="u-flipc-f">${U.icon('lock')}</span><span class="u-flipc-b">${U.icon(a[3] || 'star')}</span></span></span><span><small>Succès débloqué</small><b>${U.esc(a[1])}</b><em>${U.esc(a[2])}</em></span>`, 'ach', 4800); U.sfx && U.sfx.win(); }, 250);
  U.emit('ach', id); return true;
}

// ------------------------------------------------------------ activité, série, XP
function touch(xp = 0) {
  const d = U.dayKey();
  P.days[d] = (P.days[d] || 0) + xp;
  if (P.streak.last !== d) {
    const y = U.dayKey(Date.now() - DAY);
    P.streak.n = P.streak.last === y ? P.streak.n + 1 : 1; P.streak.last = d;
    P.streak.best = Math.max(P.streak.best, P.streak.n);
    if (P.streak.n >= 3) unlock('streak3'); if (P.streak.n >= 7) unlock('streak7'); if (P.streak.n >= 30) unlock('streak30');
  }
  if (new Date().getHours() >= 22) unlock('night');
}
// série « vivante » : si le dernier jour n'est ni aujourd'hui ni hier, elle est retombée à 0
const streakNow = () => (P.streak.last === U.dayKey() || P.streak.last === U.dayKey(Date.now() - DAY)) ? P.streak.n : 0;
function addXP(n, at, label) {
  if (!n) return;
  const before = rankOf(P.xp); P.xp += n; touch(n); save();
  if (at) U.floatXP(n, at, label);
  const after = rankOf(P.xp);
  U.emit('xp', { n, xp: P.xp });
  if (after > before) {
    setTimeout(() => { U.sfx && U.sfx.up(); if (U.fx && U.fx.rank) U.fx.rank(after); else U.toast(`<span class="u-toast-ic">${U.icon('star')}</span><span><small>Nouveau rang</small><b class="big">${U.esc(RANKS[after][0])}</b><em>${U.esc(RANKS[after][2])}</em></span>`, 'rank', 5200); }, 400);
    if (after >= RANK_ING) unlock('rank3'); if (after >= RANK_LAST) unlock('rank6');
  }
}

// ------------------------------------------------------------ enregistrements
const chRec = (cid, chid) => { const c = P.courses[cid] ||= { ch: {} }; c.ch ||= {}; return c.ch[chid] ||= { i: 0, max: 0, done: {} }; };
const chPeek = (cid, chid) => (P.courses[cid] && P.courses[cid].ch && P.courses[cid].ch[chid]) || null;
const chDone = (cid, chid) => !!(chPeek(cid, chid) || {}).fin;
const labRec = (cid, lid) => P.labs[cid + ':' + lid] ||= { got: [], j: [], done: false };
const labPeek = (cid, lid) => P.labs[cid + ':' + lid] || null;

// ------------------------------------------------------------ cartes (Leitner 1-2-4-8-16-32 j)
const IV = [0, 1, 2, 4, 8, 16, 32];
const EARLY = 3 * 3600e3; // une carte due demain est montrable dès le matin
function unlockCards(cid, ch) {
  (ch.cards || []).forEach((c, i) => { const id = `${cid}:${ch.id}:${i}`; if (!P.cards[id]) P.cards[id] = { b: 1, due: Date.now() + DAY * IV[1] - EARLY, n: 0, lapses: 0 }; });
}
// note : 0 = à revoir, 1 = difficile, 2 = bien, 3 = facile
function grade(id, g, free) {
  const m = P.cards[id]; if (!m) return;
  P.stats.rev++; touch(0);
  if (!free) {
    m.n = (m.n || 0) + 1; m.last = Date.now();
    if (g === 0) { m.b = 1; m.lapses = (m.lapses || 0) + 1; m.due = Date.now() + DAY - EARLY; }
    else if (g === 1) { m.due = Date.now() + Math.max(1, IV[m.b] / 2) * DAY - EARLY; }
    else { m.b = Math.min(6, m.b + (g === 3 ? 2 : 1)); m.due = Date.now() + IV[m.b] * DAY - EARLY; }
  }
  if (P.stats.rev >= 10) unlock('mem10'); if (P.stats.rev >= 100) unlock('mem100');
  save();
}

// ------------------------------------------------------------ export / import
function exportJSON() { const o = JSON.parse(JSON.stringify(P)); delete o.meta; o.exported = new Date().toISOString(); return JSON.stringify(o); }
// Accepte un export V2 complet, ou une sauvegarde V1 (clé *-odyssee-v1) en précisant le cours.
function importJSON(txt, v1Course) {
  let o; try { o = JSON.parse(String(txt).trim()); } catch (e) { return { ok: false, msg: 'Ce texte n\'est pas du JSON valide.' }; }
  if (o && o.v === 2 && o.courses) { const meta = P.meta; P = migrate(o); P.meta = meta; U.store.P = P; save(true); return { ok: true, msg: 'Progression importée.' }; }
  if (o && (o.ch || o.mem) && v1Course) return importV1(v1Course, o);
  if (o && (o.ch || o.mem)) return { ok: false, v1: true, msg: 'C\'est une sauvegarde V1 : choisis le cours concerné.' };
  return { ok: false, msg: 'Format non reconnu : colle un export Uptime (V2) ou une sauvegarde d\'Odyssée (V1).' };
}
function importV1(cid, o) {
  let n = 0;
  for (const chid of Object.keys(o.ch || {})) if (o.ch[chid]) { const r = chRec(cid, chid); if (!r.fin) { r.fin = Date.now(); n++; } }
  for (const [k, m] of Object.entries(o.mem || {})) { const [chid, i] = k.split(':'); const id = `${cid}:${chid}:${i}`; if (!P.cards[id] && m) P.cards[id] = { b: m.b || 1, due: m.due || Date.now(), n: 0, lapses: 0 }; }
  for (const [lid, l] of Object.entries(o.labs || {})) if (l && l.done) { const r = labRec(cid, lid); r.done = true; r.xp = true; }
  if (o.xp) P.xp += Math.round(o.xp * .5); // une partie de l'XP V1 est conservée
  save(true); return { ok: true, msg: `${U.plural(n, 'chapitre')} repris depuis la V1.` };
}
// Sauvegardes V1 trouvées dans ce navigateur (même origine)
function findV1() { const out = []; if (!LOCAL) return out; for (const cid of ['ospf', 'vpn', 'bgp', 'auto']) { try { const s = localStorage.getItem(cid + '-odyssee-v1'); if (s) { const o = JSON.parse(s); if (o && Object.keys(o.ch || {}).length) out.push({ cid, o }); } } catch (e) { /* rien */ } } return out; }
function replace(o) { const meta = P.meta; P = migrate(o); P.meta = Object.assign({}, meta, o.meta || {}); U.store.P = P; save(true); }
// Remplace la progression sans l'enregistrer (chargement d'un compte, d'une visite) ; les résumés de cours restent.
function adopt(o) { const meta = P.meta; P = migrate(o && typeof o === 'object' ? o : null); P.meta = meta; return P; }
function reset() { const meta = P.meta; P = fresh(); P.meta = meta; P.onboarded = true; U.store.P = P; save(true); }

U.store = {
  get P() { return P; }, set P(v) { P = v; },
  KEY, save, RANKS, rankOf, rankInfo, goalXP, todayXP, ACH, allAch, courseAch, unlock, addXP, touch, streakNow,
  chRec, chPeek, chDone, labRec, labPeek, trimLabs, IV, unlockCards, grade,
  exportJSON, importJSON, importV1, findV1, reset, replace, adopt, storageOK: () => storageOK,
  local: LOCAL, setSink: s => { sink = s; },
};
})(window);

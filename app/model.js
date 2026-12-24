/* Uptime — modèle : lecture du catalogue + progression (calculs purs, sans DOM). */
(function (G) {
'use strict';
const U = G.Uptime, S = () => U.store, P = () => U.store.P;
const CAT = () => U.catalog;
const M = U.model = {};

M.course = cid => CAT().courses.find(c => c.id === cid);
M.dom = id => CAT().domains.find(d => d.id === id);
// Parcours « responsable d'infra » : tous les cours sauf ceux d'une certification ou d'un diplôme (champ track), qui forment des sections à part.
M.infra = () => CAT().courses.filter(c => !c.track);
M.track = id => (CAT().tracks || []).find(t => t.id === id);
M.trackCourses = id => CAT().courses.filter(c => c.track === id);
M.isDiploma = t => !!t && t.kind === 'diplome'; // section « BTS SIO SISR » (#bts), pas une certification
M.trackName = t => `${t.name} ${t.exam.split(' ')[0]}`; // « CCNP Enterprise ENCOR »
M.phase = id => CAT().phases.find(p => p.id === id);
M.hue = cid => { const c = M.course(cid); const d = c && M.dom(c.dom); return d ? d.hue : 152; };
M.meta = cid => P().meta[cid] || null;           // résumé du cours (chapitres, missions, cartes)
M.ready = cid => { const c = M.course(cid); return !!c && c.status === 'ready'; };
M.chapter = (cid, chid) => { const m = M.meta(cid); return m ? m.ch.find(c => c.id === chid) : null; };
M.labMeta = (cid, lid) => { const m = M.meta(cid); return m ? m.labs.find(l => l.id === lid) : null; };

// Fraction d'un chapitre : 1 si terminé, sinon écrans franchis / total
M.chFrac = (cid, ch) => { const r = S().chPeek(cid, ch.id); if (!r) return 0; if (r.fin) return 1; return Math.min(.95, Object.keys(r.done || {}).length / Math.max(1, ch.ns)); };
M.courseFrac = cid => { const m = M.meta(cid); if (!m || !m.ch.length) return 0; return m.ch.reduce((a, c) => a + M.chFrac(cid, c), 0) / m.ch.length; };
M.courseDone = cid => { const m = M.meta(cid); return !!m && m.ch.length > 0 && m.ch.every(c => S().chDone(cid, c.id)); };
M.courseStarted = cid => { const c = P().courses[cid]; return !!c && Object.keys(c.ch || {}).length > 0; };
M.chDoneCount = cid => { const m = M.meta(cid); return m ? m.ch.filter(c => S().chDone(cid, c.id)).length : 0; };
M.labsDone = cid => { const m = M.meta(cid); return m ? m.labs.filter(l => (S().labPeek(cid, l.id) || {}).done).length : 0; };
M.courseMins = cid => { const m = M.meta(cid); return m ? m.ch.reduce((a, c) => a + (c.mins || 0), 0) + m.labs.reduce((a, l) => a + (l.mins || 0), 0) : 0; };
M.courseCards = cid => { const m = M.meta(cid); return m ? m.ch.reduce((a, c) => a + c.cards.length, 0) : 0; };

// Agrégats : un cours pèse autant qu'un autre ; les cours « à venir » comptent pour 0.
M.domainFrac = dom => { const cs = M.infra().filter(c => c.dom === dom); return cs.length ? cs.reduce((a, c) => a + M.courseFrac(c.id), 0) / cs.length : 0; };
M.phaseFrac = pid => { const cs = CAT().courses.filter(c => c.phase === pid); return cs.length ? cs.reduce((a, c) => a + M.courseFrac(c.id), 0) / cs.length : 0; };
M.globalFrac = () => { const cs = M.infra(); return cs.reduce((a, c) => a + M.courseFrac(c.id), 0) / cs.length; };
M.coursesDone = () => M.infra().filter(c => M.courseDone(c.id)).length;
// Certification : avancement d'un domaine de l'examen, puis préparation = moyenne des domaines pondérée par leur poids
M.xdomFrac = (t, xdom) => { const cs = M.trackCourses(t.id).filter(c => c.xdom === xdom); return cs.length ? cs.reduce((a, c) => a + M.courseFrac(c.id), 0) / cs.length : 0; };
M.trackFrac = t => { const w = t.domains.reduce((a, d) => a + d.weight, 0); return w ? t.domains.reduce((a, d) => a + d.weight * M.xdomFrac(t, d.id), 0) / w : 0; };
// Diplôme : compétences « vues », celles que porte au moins un cours terminé (jamais « acquises » : seul un jury l'évalue)
M.compsSeen = tid => new Set(M.trackCourses(tid).filter(c => M.courseDone(c.id)).flatMap(c => c.comp || []));


// Verrous : dans chaque cours, les chapitres s'ouvrent dans l'ordre et les missions une par une.
// Tous les cours jouables peuvent être commencés librement (chapitre 0 et mission 1 toujours ouverts).
M.chLock = (cid, chid) => { if (U.dev) return null; const m = M.meta(cid); if (!m) return null; const i = m.ch.findIndex(c => c.id === chid); if (i <= 0) return null; const prev = m.ch[i - 1]; return S().chDone(cid, prev.id) ? null : { kind: 'ch', ch: prev }; };
M.labList = cid => { const m = M.meta(cid); if (!m) return []; return m.labs.slice().sort((a, b) => (a.n || 0) - (b.n || 0)); };
M.labLock = (cid, lid) => {
  if (U.dev) return null;
  const m = M.meta(cid); if (!m) return null; const L = M.labList(cid); const k = L.findIndex(l => l.id === lid); if (k < 0) return null;
  for (let j = 0; j < k; j++) if (!(S().labPeek(cid, L[j].id) || {}).done) return { kind: 'lab', lab: L[j] };
  return null;
};
M.lockText = (cid, lk) => !lk ? '' : lk.kind === 'lab' ? `Termine d'abord la mission ${lk.lab.n} « ${lk.lab.title} ».` : `Termine d'abord le chapitre « ${lk.ch.title} ».`;

// Prochain chapitre conseillé dans un cours
M.nextChapter = cid => { const m = M.meta(cid); if (!m) return null; return m.ch.find(c => !S().chDone(cid, c.id)) || null; };
M.chIndex = (cid, chid) => { const m = M.meta(cid); return m ? m.ch.findIndex(c => c.id === chid) : -1; };

// Section suivie par l'apprenant : l'id du diplôme (« sisr ») s'il suit cette préparation, sinon null (parcours par défaut).
// Le dernier cours ouvert décide ; à défaut (cours tout juste terminé), celui du dernier chapitre terminé.
M.sectionCourses = tid => (tid ? M.trackCourses(tid) : M.infra());
M.section = () => {
  let cid = (P().last || {}).cid;
  if (!cid) { let t = 0; for (const [id, r] of Object.entries(P().courses)) for (const ch of Object.values(r.ch || {})) if (ch.fin > t) { t = ch.fin; cid = id; } }
  const c = M.course(cid); return c && M.isDiploma(M.track(c.track)) ? c.track : null;
};
// Cours en cours d'une section (le parcours par défaut) = commencé et pas fini ; sinon son prochain cours jouable
M.currentCourse = (tid = null) => {
  const last = P().last; if (last && M.ready(last.cid) && (M.course(last.cid).track || null) === tid && !M.courseDone(last.cid)) return last.cid;
  const ready = M.sectionCourses(tid).filter(c => c.status === 'ready');
  return (ready.find(c => M.courseStarted(c.id) && !M.courseDone(c.id)) || ready.find(c => !M.courseDone(c.id)) || ready[0] || {}).id;
};
// Reprendre exactement là où on s'est arrêté
M.resume = () => {
  const l = P().last; if (!l || !M.ready(l.cid)) return null;
  if (l.kind === 'p') { const ch = M.chapter(l.cid, l.chid); if (!ch) return null; const r = S().chPeek(l.cid, l.chid); if (r && r.fin && !(r.i > 0)) return null; return { ...l, ch, i: (r && r.i) || 0 }; }
  if (l.kind === 'm') { const lab = M.labMeta(l.cid, l.lid); const r = S().labPeek(l.cid, l.lid); if (!lab || (r && r.done)) return null; return { ...l, lab, rec: r }; }
  return null;
};
// Prochaine mission non réussie d'une section, dans l'ordre du catalogue (chapitres déjà ouverts d'abord)
M.nextMission = (tid = null) => {
  for (const c of M.sectionCourses(tid)) {
    if (c.status !== 'ready') continue; const m = M.meta(c.id); if (!m) continue;
    for (const ch of m.ch) for (const lid of ch.labs) { const r = S().labPeek(c.id, lid); if (!(r && r.done) && (S().chPeek(c.id, ch.id) || M.courseStarted(c.id)) && !M.labLock(c.id, lid)) { const lab = m.labs.find(l => l.id === lid); if (lab) return { cid: c.id, ch, lab, rec: r }; } }
  }
  return null;
};

// Cartes : id « cours:chapitre:index »
M.card = id => { const [cid, chid, i] = id.split(':'); const ch = M.chapter(cid, chid); if (!ch || !ch.cards[+i]) return null; return { id, cid, chid, ch, q: ch.cards[+i][0], a: ch.cards[+i][1] }; };
M.unlockedCards = () => Object.keys(P().cards).map(M.card).filter(Boolean);
M.dueCards = (t = Date.now()) => M.unlockedCards().filter(k => P().cards[k.id].due <= t);
M.dueCount = () => M.dueCards().length;
M.nextDue = () => { const ds = Object.values(P().cards).map(m => m.due).filter(d => d > Date.now()).sort((a, b) => a - b); return ds[0] || null; };
M.mastery = () => { const cs = Object.values(P().cards); return cs.length ? cs.filter(m => m.b >= 4).length / cs.length : 0; };

// Certifications : prochain jalon = première phase non terminée qui a une certif
M.nextCert = () => { for (const p of CAT().phases) if (p.cert && M.phaseFrac(p.id) < 1) return { phase: p, frac: M.phaseFrac(p.id) }; return null; };

// Activité : XP par jour sur n jours (du plus ancien au plus récent)
M.activity = n => Array.from({ length: n }, (_, k) => { const t = Date.now() - (n - 1 - k) * U.DAY; const d = U.dayKey(t); return { d, t, xp: P().days[d] || 0 }; });
})(window);

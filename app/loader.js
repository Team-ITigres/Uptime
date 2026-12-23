/* Uptime — chargement des cours (contrat SPEC) : fichiers listés dans catalog.courses[i].files,
   injectés dans l'ordre par <script>/<link>, une seule fois, file d'attente séquentielle
   (les cours écrivent dans des globales partagées). Marche en file://. */
(function (G) {
'use strict';
const U = G.Uptime;
const BASE = { games: G.GAMES, kit: G.GAMEKIT, rt: G.ROUTER_SVG };
U.BASE = BASE;
U.reg = {};               // cid -> { chapters, labs, engine, course, games }
const state = {};         // cid -> 'loading' | 'ok' | 'error'
const waiters = {};       // cid -> [resolve]
const queue = [];
const bg = {};            // cid -> true : demandé seulement par le préchargement (cours en cours de l'apprenant)
let busy = false;
let changed = false;      // un résumé de cours a changé depuis le dernier rendu
// Feuilles de style des cours : celles des cours déjà chargés restent en place, seule celle du cours affiché est active.
// media="not all" plutôt que disabled : la feuille est quand même téléchargée (onload), et la bascule est instantanée.
const sheets = {};        // cid -> [<link>]
let active = null;        // cours affiché (null : aucune feuille de cours active)
const sheetMedia = cid => (cid === active ? 'all' : 'not all');

const dirOf = c => (c.dir || ((U.COURSE_BASE || 'courses/') + c.id + '/'));
function inject(url, cid) {
  return new Promise((res, rej) => {
    const css = /\.css(\?|$)/.test(url);
    const el = document.createElement(css ? 'link' : 'script');
    let done = false; const t = setTimeout(() => { if (!done) { done = true; rej(new Error('délai dépassé : ' + url)); } }, 25000);
    el.onload = () => { if (!done) { done = true; clearTimeout(t); res(); } };
    el.onerror = () => { if (!done) { done = true; clearTimeout(t); rej(new Error('introuvable : ' + url)); } };
    // même identifiant de version que index.html : les fichiers d'un cours ne sortent jamais d'un cache périmé
    if (window.UPTIME_V) url += (url.includes('?') ? '&' : '?') + 'v=' + window.UPTIME_V;
    if (css) { el.rel = 'stylesheet'; el.media = sheetMedia(cid); el.href = url; (sheets[cid] ||= []).push(el); } else { el.src = url; el.async = false; }
    document.head.appendChild(el);
  });
}

// Résumé d'un cours (accueil, parcours, recherche, révision, codex, profil sans charger le cours).
// Même forme que les entrées de index-meta.js (tools/build-index.js) : ne pas modifier l'un sans l'autre.
function metaOf(r) {
  return {
    t: Date.now(),
    ch: r.chapters.map(c => ({ id: c.id, name: c.name, title: c.title, mins: c.mins || 8, ns: (c.scenes || []).length, pitch: c.pitch || '', learn: c.learn || [],
      labs: (c.scenes || []).filter(s => s.k === 'mission').map(s => s.lab), cards: c.cards || [] })),
    labs: r.labs.map(l => ({ id: l.id, n: l.n, title: l.title, level: l.level, mins: l.mins })),
  };
}

async function loadOne(cid) {
  const c = U.catalog.courses.find(x => x.id === cid);
  if (!c || c.status !== 'ready' || !(c.files || []).length) throw new Error('cours indisponible : ' + cid);
  G.GAMES = Object.create(BASE.games); G.GAMEKIT = BASE.kit; G.ROUTER_SVG = BASE.rt;
  delete G.CHAPTERS; delete G.LABS; delete G.ENGINE; delete G.COURSE;
  const errs = [];
  const onErr = e => { if (e && e.filename && e.filename.indexOf(dirOf(c)) >= 0) errs.push(e.message); };
  G.addEventListener('error', onErr);
  try { for (const f of c.files) await inject(dirOf(c) + f, cid); }
  finally { G.removeEventListener('error', onErr); }
  if (!Array.isArray(G.CHAPTERS) || !G.CHAPTERS.length) throw new Error('CHAPTERS absent' + (errs.length ? ' (' + errs[0] + ')' : ''));
  const r = { chapters: G.CHAPTERS, labs: G.LABS || [], engine: G.ENGINE || null, course: G.COURSE || {}, games: G.GAMES };
  if (errs.length) console.warn('[uptime] erreurs dans le cours', cid, errs);
  U.reg[cid] = r;
  if (r.course.ach && r.course.ach.length) U.store.courseAch[cid] = r.course.ach;
  const P = U.store.P, sig = m => JSON.stringify(m ? [m.ch.map(c => [c.id, c.ns, c.title, c.cards.length]), m.labs.map(l => l.id)] : null);
  const before = sig(P.meta[cid]); P.meta[cid] = metaOf(r); U.store.save();
  if (sig(P.meta[cid]) !== before) changed = true;
  return r;
}

async function pump() {
  if (busy) return; busy = true;
  while (queue.length) {
    const cid = queue.shift();
    if (state[cid] === 'ok' || state[cid] === 'error') { (waiters[cid] || []).splice(0).forEach(f => f()); continue; }
    state[cid] = 'loading';
    try { await loadOne(cid); state[cid] = 'ok'; }
    catch (e) {
      state[cid] = 'error';
      // Préchargement en arrière-plan : échec silencieux (un cours absent ne doit rien afficher) ; une ouverture explicite réessaiera.
      if (bg[cid] && !(waiters[cid] || []).length) { state[cid] = 'bgfail'; console.info('[uptime] préchargement ignoré :', cid, e && e.message); }
      else console.warn('[uptime] chargement impossible :', cid, e && e.message);
    }
    delete bg[cid];
    (waiters[cid] || []).splice(0).forEach(f => f());
    U.emit('course', cid);
  }
  busy = false;
  const c = changed; changed = false;
  U.emit('courses-idle', { changed: c });
}

// Résumés générés (index-meta.js) : remplis au démarrage, sans charger aucun cours.
// Le plus récent l'emporte : un résumé recalculé au chargement d'un cours modifié après la génération
// de l'index (P.meta[cid].t plus grand) reste prioritaire ; sinon l'index remplace l'ancien résumé enregistré.
(function useIndex() {
  const IX = G.UPTIME_INDEX; if (!IX) return;
  const P = U.store.P;
  for (const cid in IX) {
    const x = IX[cid];
    if (x.ach && x.ach.length && !U.store.courseAch[cid]) U.store.courseAch[cid] = x.ach;
    if (!P.meta[cid] || !(P.meta[cid].t > x.t)) P.meta[cid] = { t: x.t, ch: x.ch, labs: x.labs };
  }
})();

U.loader = {
  state: cid => state[cid] === 'bgfail' ? 'deferred' : (state[cid] || 'idle'), // deferred : préchargement en échec, réessayé à l'ouverture
  // Charge un cours (prioritaire) ; résout avec le registre, ou null en cas d'échec.
  load(cid) {
    if (state[cid] === 'ok') return Promise.resolve(U.reg[cid]);
    if (state[cid] === 'error') return Promise.resolve(null);
    return new Promise(res => {
      if (state[cid] === 'bgfail') delete state[cid]; // échec du préchargement : on réessaie à la demande
      delete bg[cid];
      (waiters[cid] ||= []).push(() => res(state[cid] === 'ok' ? U.reg[cid] : null));
      const i = queue.indexOf(cid); if (i >= 0) queue.splice(i, 1);
      queue.unshift(cid); pump();
    });
  },
  // Précharge un cours en arrière-plan (après le premier rendu) ; un échec reste silencieux.
  preload(cid) { const c = U.model.course(cid); if (c && c.status === 'ready' && (c.files || []).length && !state[cid] && queue.indexOf(cid) < 0) { bg[cid] = true; queue.push(cid); pump(); } },
  idle: () => !busy && !queue.length,
  // Fichier .js hors cours, chargé à la demande (banque de questions d'un examen blanc : app/exam.js)
  file: url => inject(url),
  // Active la feuille de style du cours affiché et neutralise celles des autres (appelé à chaque changement de vue)
  activate(cid) { cid = cid || null; if (cid === active) return; active = cid; for (const k in sheets) { const m = sheetMedia(k); sheets[k].forEach(l => { if (l.media !== m) l.media = m; }); } },
};
})(window);

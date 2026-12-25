/* Uptime — examen blanc d'une certification : banque de questions, tirage pondéré, correction, historique (sans DOM).
   La banque (certif/<id>/q-<domaine>.js, format : tools/certif/EXAMEN.md) n'est chargée qu'à l'ouverture de l'examen.
   Progression, dans P.exams[<id>] (peu de données : elle part sur le serveur) :
   - run  : examen en cours { s graine, t0 début, end fin, q [identifiants], a { n° : 'choix' }, m { n° : 1 }, i n° affiché } ;
   - last : réponses du dernier examen terminé, pour relire son bilan { t, s, q, a } ;
   - hist : 10 dernières tentatives, la plus récente d'abord { t, n, ok, sec, x temps écoulé, d { domaine : [justes, total] } } ;
   - tr   : entraînement { identifiant de question : 1 réussie la dernière fois, 0 ratée }. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model;
// Certifications qui ont une banque : domaines dont le fichier existe, ou ALL quand la banque est complète.
// Un domaine absent de la liste s'affiche « à venir » ; un fichier annoncé mais illisible bloque l'examen (réseau en panne).
const ALL = null, BANKS = { encor: ALL }; // enarsi : à déclarer quand sa banque est complète (jusque-là « Examen blanc : bientôt »)
const PACE = 100 / 120; // questions par minute : 100 questions pour 120 minutes, 75 pour 90
const HIST = 10, SERIES = 10;
const EX = U.exam = { SERIES, MARK: .8 }; // MARK : repère maison (l'éditeur ne publie pas de seuil de réussite)

EX.has = tid => tid in BANKS;
EX.max = t => Math.round(t.minutes * PACE); // nombre de questions d'un examen complet
EX.rec = tid => { const E = U.store.P.exams; const r = E[tid] && typeof E[tid] === 'object' ? E[tid] : (E[tid] = {}); if (!Array.isArray(r.hist)) r.hist = []; if (!r.tr) r.tr = {}; return r; };
EX.running = tid => { const r = EX.rec(tid).run; return !!r && r.end > Date.now(); };

// ------------------------------------------------------------ banque
const bank = tid => (G.UPTIME_EXAM || {})[tid] || {};
const index = {}; // tid -> { id de question : question } (avec q.dom)
EX.loaded = tid => !!index[tid];
EX.load = async tid => {
  if (index[tid]) return true;
  const doms = M.track(tid).domains.map(d => d.id).filter(d => !BANKS[tid] || BANKS[tid].includes(d));
  try {
    await Promise.all(doms.filter(d => !bank(tid)[d]).map(d => U.loader.file(`certif/${tid}/q-${d}.js`)));
    const ix = {};
    for (const d of doms) { if (!(bank(tid)[d] || []).length) throw new Error('banque vide : ' + d); for (const q of bank(tid)[d]) { q.dom = d; ix[q.id] = q; } }
    index[tid] = ix; return true;
  } catch (e) { console.warn('[uptime] examen', e && e.message); return false; }
};
EX.q = (tid, id) => index[tid][id];
EX.size = (tid, dom) => (bank(tid)[dom] || []).length; // 0 : domaine à venir
EX.need = q => q.pick || 1;

// ------------------------------------------------------------ hasard reproductible : une graine suffit à retrouver l'ordre des propositions
const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mix = (a, r) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
EX.seed = () => Math.floor(Math.random() * 2147483647);
EX.order = (seed, q) => { let h = seed | 0; for (const c of q.id) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return mix(q.o.map((_, i) => i), rng(h)); };

// Nombre de questions par domaine : le plus grand examen (EX.max au plus) qui respecte les poids avec la banque actuelle.
// Banque incomplète : les poids s'appliquent entre les domaines déjà écrits.
EX.plan = t => {
  const doms = t.domains.filter(d => EX.size(t.id, d.id)), max = EX.max(t);
  const W = doms.reduce((a, d) => a + d.weight, 0), tot = doms.reduce((a, d) => a + EX.size(t.id, d.id), 0);
  for (let n = Math.min(max, tot); n > 0; n--) {
    const parts = doms.map(d => { const x = n * d.weight / W; return { d: d.id, k: Math.floor(x), r: x - Math.floor(x) }; });
    let left = n - parts.reduce((a, p) => a + p.k, 0);
    parts.slice().sort((a, b) => b.r - a.r).forEach(p => { if (left > 0) { p.k++; left--; } });
    if (parts.every(p => p.k <= EX.size(t.id, p.d))) return { n, by: Object.fromEntries(parts.map(p => [p.d, p.k])), min: Math.max(1, Math.round(t.minutes * n / max)) };
  }
  return { n: 0, by: {}, min: 0 };
};

// ------------------------------------------------------------ examen
EX.start = t => {
  const rec = EX.rec(t.id), plan = EX.plan(t), s = EX.seed(), r = rng(s), seen = new Set((rec.last || {}).q || []);
  // dans chaque domaine, les questions absentes du dernier examen passent d'abord
  const ids = t.domains.filter(d => plan.by[d.id]).flatMap(d => { const all = mix(bank(t.id)[d.id].map(q => q.id), r); return all.filter(x => !seen.has(x)).concat(all.filter(x => seen.has(x))).slice(0, plan.by[d.id]); });
  rec.run = { s, t0: Date.now(), end: Date.now() + plan.min * 60e3, q: mix(ids, r), a: {}, m: {}, i: 0 };
  U.store.save(true); return rec.run;
};
// Juste si l'ensemble des choix est exactement celui des bonnes réponses (pas de point partiel)
EX.right = (q, ans) => { const a = String(ans || ''); return q.o.every((o, i) => !!o.ok === a.includes(String(i))); };
// Termine l'examen en cours (rendu, ou temps écoulé) ; renvoie vrai si un bilan vient d'être créé.
EX.settle = (t, handIn) => {
  const rec = EX.rec(t.id), run = rec.run; if (!run) return false;
  const now = Date.now(); if (!handIn && now < run.end) return false;
  const d = {}; let ok = 0, n = 0; const q = [], a = {};
  run.q.forEach((id, i) => { const x = EX.q(t.id, id); if (!x) return; // question retirée de la banque entre-temps
    const g = EX.right(x, run.a[i]); (d[x.dom] ||= [0, 0])[1]++; n++; if (g) { ok++; d[x.dom][0]++; }
    if (run.a[i]) a[q.length] = run.a[i]; q.push(id); });
  rec.run = null;
  if (n) {
    const end = Math.min(now, run.end), h = { t: end, n, ok, sec: Math.round((end - run.t0) / 1000), d }; if (now >= run.end) h.x = 1;
    rec.last = { t: end, s: run.s, q, a }; rec.hist.unshift(h); rec.hist.length = Math.min(rec.hist.length, HIST);
    U.store.touch(0); U.store.addXP(ok * 2);
  }
  U.store.save(true); return n > 0;
};
EX.drop = tid => { EX.rec(tid).run = null; U.store.save(true); };

// ------------------------------------------------------------ entraînement : jamais vues, puis ratées, puis réussies
EX.series = (tid, dom) => { const tr = EX.rec(tid).tr, r = rng(EX.seed()), all = mix(bank(tid)[dom], r), k = q => tr[q.id] === undefined ? 0 : tr[q.id] ? 2 : 1; return all.sort((a, b) => k(a) - k(b)).slice(0, SERIES); };
EX.trained = (tid, dom) => { const tr = EX.rec(tid).tr, all = bank(tid)[dom]; return { n: all.length, seen: all.filter(q => tr[q.id] !== undefined).length, ok: all.filter(q => tr[q.id]).length }; };
EX.train = (tid, q, good) => { const tr = EX.rec(tid).tr, first = good && !tr[q.id]; tr[q.id] = good ? 1 : 0; U.store.touch(0); U.store.save(); return first; };
})(window);

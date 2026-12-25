/* Uptime · CISSP domaine 2 (Asset Security) — adaptateur G.ENGINE. Cours sans terminal : trois consoles partagent l'état L.
   Aucune globale du cours n'est relue après le chargement : tout passe par l'espace G.PINF gardé ici en référence. */
(function (G) {
'use strict';
const X = G.PINF;
const icon = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const DEFS = {
  pa: { label: 'Patrimoine', host: 'patrimoine.aurora.local', first: 'home', d: 'M4 5h16v5H4z M4 14h16v5H4z M8 7.5h.01 M8 16.5h.01', mount: 'mountApp' },
  at: { label: 'Atelier des supports', host: 'atelier.aurora.local', first: 'banc', d: 'M3 7h18v10H3z M7 7v10 M11 11h6 M11 14h4', mount: 'mountBench' },
  pr: { label: 'Protection des données', host: 'protection.aurora.local', first: 'regles', d: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z M9 12l2 2 4-4', mount: 'mountProt' },
};
G.ENGINE = {
  createLab: spec => { const L = X.createLab(spec); L.cons = ((spec && spec.consoles) || ['pa']).slice(); L.mods = ((spec && spec.mods) || []).slice(); Object.assign(L.ui, (spec && spec.start) || {}); return L; },
  api: X.api,
  consoles: L => (L.cons || ['pa']).map(id => { const d = DEFS[id]; return { id, label: d.label, icon: icon(d.d), url: d.host + '/' + (L.ui[id] || d.first), mount: (el, ctx) => X[d.mount](el, Object.assign({}, ctx, { L: ctx.L || L })) }; }),
  snapshot: L => X.snapshot(L),
  restore: (spec, s) => { const L = X.restore(spec, s); L.cons = ((spec && spec.consoles) || ['pa']).slice(); L.mods = ((spec && spec.mods) || []).slice(); return L; },
};
X.HOSTS = Object.keys(DEFS).reduce((o, k) => { o[k] = DEFS[k].host; return o; }, {});
})(typeof window !== 'undefined' ? window : globalThis);

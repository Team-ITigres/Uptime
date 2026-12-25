/* Uptime · Droit, vie privée et types d'enquête — adaptateur window.ENGINE : missions 100 % console (« Le Greffe »), sans terminal (routers: {}).
   L est du JSON pur (G.DRO) ; snapshot et restore le sérialisent tel quel, route de la console comprise. */
(function (G) {
'use strict';
const DR = G.DRO; // référence gardée au chargement : l'application retire ensuite les globales du cours
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v16M7 20h10M5 7h14"/><path d="m5 7-3 7h6zM19 7l-3 7h6z"/></svg>';
G.ENGINE = {
  createLab: spec => { const L = DR.createLab(spec || {}); L.ui.route = (spec && spec.start) || 'accueil'; return L; },
  api: DR.api,
  consoles: L => [{ id: 'greffe', label: 'Le Greffe', icon: ICON, url: 'greffe.aurora-sport.fr/#/' + ((L.ui && L.ui.route) || 'accueil'), mount: (el, ctx) => DR.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  snapshot: L => DR.snapshot(L),
  restore: (spec, s) => DR.restore(spec, s),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Gouverner la sécurité — adaptateur window.ENGINE : missions 100 % console (« Le Parapheur »), sans terminal (routers: {}).
   L est du JSON pur (G.GV) ; snapshot et restore le sérialisent tel quel, route de la console comprise. */
(function (G) {
'use strict';
const GV = G.GV; // référence gardée au chargement : l'application retire ensuite les globales du cours
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h11l3 3v15H5z"/><path d="M8 9h8M8 13h5"/><path d="m13 18 2 2 4-5"/></svg>';
G.ENGINE = {
  createLab: spec => { const L = GV.createLab(spec || {}); L.ui.route = (spec && spec.start) || 'accueil'; return L; },
  api: GV.api,
  consoles: L => [{ id: 'gouv', label: 'Le Parapheur', icon: ICON, url: 'parapheur.aurora-sport.fr/#/' + ((L.ui && L.ui.route) || 'accueil'), mount: (el, ctx) => GV.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  snapshot: L => GV.snapshot(L),
  restore: (spec, s) => GV.restore(spec, s),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

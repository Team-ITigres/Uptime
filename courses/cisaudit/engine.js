/* Uptime · Auditer et mesurer un programme de sécurité — adaptateur window.ENGINE : missions 100 % console (« À l'appui »), sans terminal (routers: {}).
   L est du JSON pur (G.ADT) ; snapshot et restore le sérialisent tel quel, route de la console comprise. */
(function (G) {
'use strict';
const ADT = G.ADT; // référence gardée au chargement : l'application retire ensuite les globales du cours
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M8 9h5M8 13h2"/><circle cx="15" cy="14" r="3"/><path d="m17 16 3 4"/></svg>';
G.ENGINE = {
  createLab: spec => { const L = ADT.createLab(spec || {}); L.ui.route = (spec && spec.start) || 'accueil'; return L; },
  api: ADT.api,
  consoles: L => [{ id: 'audit', label: 'À l\'appui', icon: ICON, url: 'appui.aurora-sport.fr/#/' + ((L.ui && L.ui.route) || 'accueil'), mount: (el, ctx) => ADT.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  snapshot: L => ADT.snapshot(L),
  restore: (spec, s) => ADT.restore(spec, s),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

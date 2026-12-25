/* Uptime · La sécurité dans le cycle de développement — adaptateur window.ENGINE : missions entièrement dans la console « Écluse », sans terminal.
   L'état L est du JSON pur (G.ECL) ; snapshot et restore le sérialisent, page ouverte comprise. */
(function (G) {
'use strict';
const ECL = G.ECL;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3v18M19 3v18M5 8l7 4 7-4"/><path d="M5 17c2.300-2 4.700-2 7 0s4.700 2 7 0"/></svg>';
G.ENGINE = {
  createLab: spec => { const L = ECL.createLab(spec || {}); L.ui.route = (spec && spec.console && spec.console.start) || 'home'; return L; },
  api: ECL.api,
  consoles: L => [{ id: 'ecl', label: 'Écluse', icon: ICON, url: 'ecluse.aurora-sport.fr/#/' + ((L.ui && L.ui.route) || 'home'), mount: (el, ctx) => ECL.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  snapshot: L => ECL.snapshot(L),
  restore: (spec, json) => ECL.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

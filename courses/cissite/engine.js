/* Uptime · Le site, le bâtiment et les personnes — adaptateur window.ENGINE : missions entièrement dans la console « Enceinte », sans terminal.
   L'état L est du JSON pur (G.CST) ; snapshot et restore le sérialisent, page ouverte comprise. */
(function (G) {
'use strict';
const CST = G.CST;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21V8l9-5 9 5v13"/><path d="M3 21h18M9 21v-7h6v7"/></svg>';
G.ENGINE = {
  createLab: spec => { const L = CST.createLab(spec || {}); L.ui.route = (spec && spec.console && spec.console.start) || 'home'; return L; },
  api: CST.api,
  consoles: L => [{ id: 'ec', label: 'Enceinte', icon: ICON, url: 'enceinte.aurora-sport.fr/#/' + ((L.ui && L.ui.route) || 'home'), mount: (el, ctx) => CST.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  snapshot: L => CST.snapshot(L),
  restore: (spec, json) => CST.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

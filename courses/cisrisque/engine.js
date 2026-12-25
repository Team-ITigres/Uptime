/* Uptime · Mesurer et traiter le risque — adaptateur window.ENGINE : missions entièrement dans la console « Contrepoids », sans terminal.
   L'état L est du JSON pur (G.CRQ) ; snapshot et restore le sérialisent, page ouverte comprise. */
(function (G) {
'use strict';
const CQ = G.CRQ;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v16M7 20h10M4 8h16"/><path d="m4 8-2.500 6h5zM20 8l-2.500 6h5z"/></svg>';
G.ENGINE = {
  createLab: spec => { const L = CQ.createLab(spec || {}); L.ui.route = (spec && spec.console && spec.console.start) || 'home'; return L; },
  api: CQ.api,
  consoles: L => [{ id: 'cq', label: 'Contrepoids', icon: ICON, url: 'contrepoids.aurora-sport.fr/#/' + ((L.ui && L.ui.route) || 'home'), mount: (el, ctx) => CQ.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  snapshot: L => CQ.snapshot(L),
  restore: (spec, json) => CQ.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

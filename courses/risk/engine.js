/* Uptime · Analyse de risque et PSSI — adaptateur window.ENGINE : missions 100 % console « Atelier Risques », sans terminal (routers: {}).
   L'état L est du JSON pur (G.RK) ; snapshot/restore le sérialisent tel quel, route de la console comprise. */
(function (G) {
'use strict';
const RK = G.RK;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>';
G.ENGINE = {
  createLab: (spec) => { const L = RK.createLab(spec || {}); L.ui = L.ui || {}; L.ui.route = (spec && spec.console && spec.console.start) || 'home'; return L; },
  api: RK.api,
  consoles: (L) => [{
    id: 'risk', label: 'Atelier Risques', icon: ICON,
    url: 'risques.aurora-sport.fr/#/' + ((L.ui && L.ui.route) || 'home'),
    mount: (el, ctx) => RK.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })),
  }],
  snapshot: (L) => RK.snapshot(L),
  restore: (spec, json) => RK.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

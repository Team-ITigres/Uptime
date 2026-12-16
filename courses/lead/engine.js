/* Uptime · Piloter une équipe — adaptateur window.ENGINE : missions 100 % console « Espace manager Aurora », persistance JSON. */
(function (G) {
'use strict';
const D = G.LD;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6"/></svg>';
G.ENGINE = {
  createLab: (spec) => { const L = D.createLab(spec); if (spec && spec.console && spec.console.start) L.ui.route = spec.console.start; return L; },
  api: D.api,
  consoles: (L) => [{
    id: 'mgr', label: 'Espace manager Aurora', icon: ICON,
    url: 'manager.aurora-sport.fr/#' + ((L.ui && L.ui.route) || 'home'),
    mount: (el, ctx) => D.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })),
  }],
  snapshot: (L) => D.snapshot(L),
  restore: (spec, json) => D.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

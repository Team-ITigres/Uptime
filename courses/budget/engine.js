/* Uptime · Budget et achats — adaptateur window.ENGINE : missions 100 % console « Pilotage IT Aurora », persistance JSON. */
(function (G) {
'use strict';
const B = G.BG;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>';
G.ENGINE = {
  createLab: (spec) => { const L = B.createLab(spec); if (spec && spec.console && spec.console.start) L.ui.route = spec.console.start; return L; },
  api: B.api,
  consoles: (L) => [{
    id: 'pilot', label: 'Pilotage IT Aurora', icon: ICON,
    url: 'pilotage.aurora-sport.fr/#' + ((L.ui && L.ui.route) || 'home'),
    mount: (el, ctx) => B.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })),
  }],
  snapshot: (L) => B.snapshot(L),
  restore: (spec, json) => B.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

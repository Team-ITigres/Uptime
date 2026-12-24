/* Uptime · BTS SIO, btsveille — adaptateur window.ENGINE : cours à console (« Mon espace pro »), sans terminal, persistance JSON. */
(function (G) {
'use strict';
const D = G.BV;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14"/><circle cx="6" cy="18" r="1.4"/></svg>';
G.ENGINE = {
  createLab: spec => D.createLab(spec),
  api: D.api,
  consoles: L => [{
    id: 'esp', label: 'Mon espace pro', icon: ICON,
    url: 'espace.aurora-sport.fr/#' + ((L.ui && L.ui.route) || 'home'),
    mount: (el, ctx) => D.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })),
  }],
  snapshot: L => D.snapshot(L),
  restore: (spec, json) => D.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Continuité et reprise — adaptateur window.ENGINE : missions entièrement dans la console « Relève », sans terminal.
   L'état L est du JSON pur (G.CRL) ; snapshot et restore le sérialisent, page ouverte comprise. */
(function (G) {
'use strict';
const CRL = G.CRL;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5l2 2"/><path d="M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2"/><path d="M4 20v-5h5"/></svg>';
G.ENGINE = {
  createLab: spec => { const L = CRL.createLab(spec || {}); L.ui.route = (spec && spec.console && spec.console.start) || 'home'; return L; },
  api: CRL.api,
  consoles: L => [{ id: 'rl', label: 'Relève', icon: ICON, url: 'releve.aurora-sport.fr/#/' + ((L.ui && L.ui.route) || 'home'), mount: (el, ctx) => CRL.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }],
  snapshot: L => CRL.snapshot(L),
  restore: (spec, json) => CRL.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

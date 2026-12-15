/* Uptime · ITIL concret — adaptateur window.ENGINE (contrat du SPEC) : labs, console « Service Desk Aurora », persistance. */
(function (G) {
'use strict';
const X = G.ITSM;
G.ENGINE = {
  createLab: (spec) => { const L = X.createLab(spec); if (spec && spec.console && spec.console.start) L.ui.route = spec.console.start; return L; },
  api: X.api,
  consoles: (L) => [{
    id: 'itsm', label: 'Service Desk Aurora', icon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>',
    url: 'servicedesk.aurora-sport.fr/#' + ((L.ui && L.ui.route) || 'home'),
    mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })),
  }],
  snapshot: (L) => X.snapshot(L),
  restore: (spec, json) => X.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

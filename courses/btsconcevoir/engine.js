/* Uptime · Concevoir une solution (BTS SIO SISR) — adaptateur window.ENGINE.
   Cours sans terminal : tout se joue dans une console, « Atelier de conception ». L'état est du JSON pur. */
(function (G) {
'use strict';
const X = G.BCC;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/><path d="M6.5 9v9H14"/></svg>';
const URL = r => 'conception.aurora-sport.fr/academie/' + (r === 'home' || !r ? '' : r);
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: X.api,
  consoles: L => [{ id: 'bc', label: 'Atelier de conception', icon: ICON, url: URL(L.ui && L.ui.route), mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L, url: URL })) }],
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
};
})(typeof window !== 'undefined' ? window : globalThis);

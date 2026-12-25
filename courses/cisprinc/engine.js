/* Uptime · Principes et modèles (certification CISSP) — adaptateur window.ENGINE.
   Cours sans terminal : tout se joue dans une console, « Banc de conception sûre ». L'état est du JSON pur. */
(function (G) {
'use strict';
const X = G.CIPR;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16M12 4v16"/></svg>';
const URL = r => 'conception.aurora-sport.fr/tandem/' + (r === 'home' || !r ? '' : r);
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: X.api,
  consoles: L => [{ id: 'cip', label: 'Banc de conception sûre', icon: ICON, url: URL(L.ui && L.ui.route), mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L, url: URL })) }],
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
};
})(typeof window !== 'undefined' ? window : globalThis);

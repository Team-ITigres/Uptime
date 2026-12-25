/* Uptime · Trouver les failles d'une architecture (certification CISSP) — adaptateur window.ENGINE.
   Cours sans terminal : tout se joue dans une console, « Table de revue ». L'état est du JSON pur. */
(function (G) {
'use strict';
const X = G.ARV;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="6" height="5" rx="1"/><rect x="15" y="4" width="6" height="5" rx="1"/><rect x="9" y="15" width="6" height="5" rx="1"/><path d="M9 6.5h6M6 9l5 6M18 9l-5 6"/></svg>';
const URL = r => 'revue.aurora-sport.fr/architecture/' + (r === 'home' || !r ? '' : r);
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: X.api,
  consoles: L => [{ id: 'arv', label: 'Table de revue', icon: ICON, url: URL(L.ui && L.ui.route), mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L, url: URL })) }],
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
};
})(typeof window !== 'undefined' ? window : globalThis);

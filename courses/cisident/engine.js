/* Uptime · Prouver qui l'on est (certification CISSP) — adaptateur window.ENGINE.
   Cours sans terminal : tout se joue dans une console, « La Loge ». L'état est du JSON pur. */
(function (G) {
'use strict';
const X = G.CIID;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M15 12v2"/></svg>';
const URL = r => 'loge.aurora-sport.fr/' + (r === 'home' || !r ? '' : r);
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: X.api,
  consoles: L => [{ id: 'cii', label: 'La Loge', icon: ICON, url: URL(L.ui && L.ui.route), mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L, url: URL })) }],
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
};
})(typeof window !== 'undefined' ? window : globalThis);

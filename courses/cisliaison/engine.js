/* Uptime · Segmenter, relier et communiquer sans fuite (certification CISSP) — adaptateur window.ENGINE.
   Cours sans terminal : tout se joue dans une console, « Étanche ». L'état est du JSON pur. */
(function (G) {
'use strict';
const X = G.LIA;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c4 5 6.5 8 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 11 8 8 12 3zM9 15a3 3 0 0 0 3 3"/></svg>';
const URL = r => 'etanche.aurora-sport.fr/' + (r === 'home' || !r ? '' : r);
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: X.api,
  consoles: L => [{ id: 'lia', label: 'Étanche', icon: ICON, url: URL(L.ui && L.ui.route), mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L, url: URL })) }],
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
};
})(typeof window !== 'undefined' ? window : globalThis);

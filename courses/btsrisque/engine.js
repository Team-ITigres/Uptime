/* Uptime · BTS SIO SISR — Risques, obligations et preuves : adaptateur G.ENGINE.
   Deux consoles sans terminal (routers: {}) : « Aurora Risques » et « Coffre de preuves ». Elles partagent le même état L ;
   snapshot et restore le sérialisent tel quel, page ouverte dans chaque console comprise. */
(function (G) {
'use strict';
const X = G.RISQ;
const icon = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const DEFS = {
  rq: { label: 'Aurora Risques', host: 'risques.aurora.local', first: 'home', d: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z M12 8v5 M12 16h.01' },
  cp: { label: 'Coffre de preuves', host: 'preuves.aurora.local', first: 'coffre', d: 'M3 5h18v14H3z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M6 19v2 M18 19v2' },
};
G.ENGINE = {
  createLab: spec => { const L = X.createLab(spec || {}); Object.assign(L.ui, (spec && spec.start) || {}); L.apps = (spec && spec.consoles) || ['rq', 'cp']; return L; },
  api: X.api,
  consoles: L => (L.apps || ['rq']).map(id => { const d = DEFS[id]; return { id, label: d.label, icon: icon(d.d), url: `${d.host}/${(L.ui && L.ui[id]) || d.first}`, mount: (el, ctx) => X.mount(id)(el, Object.assign({}, ctx, { L: ctx.L || L })) }; }),
  snapshot: L => X.snapshot(L),
  restore: (spec, s) => X.restore(spec, s),
};
})(typeof window !== 'undefined' ? window : globalThis);

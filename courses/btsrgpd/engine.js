/* Uptime · BTS SIO SISR — Protéger les données personnelles : adaptateur G.ENGINE (console sans terminal). */
(function (G) {
'use strict';
const X = G.RGPD;
const icon = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const DEFS = {
  vp: { label: 'Aurora Vie privée', url: 'vieprivee.aurora.local/home', d: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z M9 12l2 2 4-4', mount: 'mountApp' },
  fs: { label: 'Fichiers', url: 'fichiers.aurora.local/rh', d: 'M3 6h7l2 2h9v11H3z', mount: 'mountFiles' },
  cn: { label: 'Téléservice de notification', url: 'notifications.simulation/accueil', d: 'M4 5h16v14H4z M4 7l8 6 8-6', mount: 'mountCnil' },
  in: { label: 'Intranet', url: 'intranet.aurora.local/accueil', d: 'M3 11l9-8 9 8v10H5V11 M10 21v-6h4v6', mount: 'mountIntranet' },
  web: { label: 'Site public', url: 'www.aurora-sport.fr/accueil', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18', mount: 'mountSite' },
};
const FIRST = { vp: 'home', fs: 'rh', cn: 'accueil', in: 'accueil', web: 'accueil' };
G.ENGINE = {
  createLab: spec => { const L = X.createLab(spec); Object.assign(L.ui, (spec && spec.start) || {}); L.cons = (spec && spec.consoles) || ['vp', 'fs', 'cn']; return L; },
  api: X.api,
  consoles: L => (L.cons || ['vp']).map(id => { const d = DEFS[id]; return { id, label: d.label, icon: icon(d.d), url: d.url.split('/')[0] + '/' + (L.ui[id] || FIRST[id]), mount: (el, ctx) => X[d.mount](el, Object.assign({}, ctx, { L: ctx.L || L })) }; }),
  snapshot: L => X.snapshot(L),
  restore: (spec, s) => X.restore(spec, s),
};
})(typeof window !== 'undefined' ? window : globalThis);

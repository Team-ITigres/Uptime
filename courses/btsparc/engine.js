/* Uptime · Gérer le parc informatique (BTS SIO SISR) — adaptateur window.ENGINE. Missions 100 % console (routers: {}) :
   « parc », la console de type GLPI, et « poste », le bureau de l'ordinateur sur lequel on installe l'agent. */
(function (G) {
'use strict';
const X = G.GP;
const svg = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const DEFS = {
  parc: L => ({ id: 'parc', label: 'Parc et assistance', icon: svg('<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>'), url: X.ui.url(L.ui.route), mount: (el, ctx) => X.ui.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }),
  poste: L => ({ id: 'poste', label: 'Poste ' + L.host.name, icon: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'), url: L.host.name.toLowerCase() + '/bureau', mount: (el, ctx) => X.ui.mountPoste(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }),
};
// la liste des consoles appartient à la mission : elle est recalculée, jamais sauvegardée
const withConsoles = (spec, L) => { L.consoles = (spec && spec.consoles) || ['parc']; return L; };
G.ENGINE = {
  createLab: spec => withConsoles(spec, X.createLab(spec)),
  api: X.api,
  consoles: L => (L.consoles || ['parc']).map(id => DEFS[id](L)),
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => withConsoles(spec, X.restore(spec, snap)),
};
})(typeof window !== 'undefined' ? window : globalThis);

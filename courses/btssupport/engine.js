/* Uptime · Le centre de services (BTS SIO SISR) — adaptateur window.ENGINE. Missions à console (routers: {}) :
   « parc », la console de type GLPI, et « poste », l'outil de prise en main qui ouvre le bureau du PC à dépanner (invite de commandes comprise). */
(function (G) {
'use strict';
const X = G.CSU;
const svg = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const DEFS = {
  parc: L => ({ id: 'parc', label: 'Assistance', icon: svg('<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="2.500" y="13" width="4.500" height="6.500" rx="1.500"/><rect x="17" y="13" width="4.500" height="6.500" rx="1.500"/>'), url: X.ui.url(L.ui.route), mount: (el, ctx) => X.ui.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }),
  poste: L => ({ id: 'poste', label: 'Prise en main', icon: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'), url: 'https://assistance.aurora-sport.fr/nouvelle-session', mount: (el, ctx) => X.ui.mountPoste(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) }),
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

/* Uptime · Mettre un service à disposition (BTS SIO SISR) — adaptateur window.ENGINE.
   Cours à consoles : « Recette » (tests, pilote, documents), « Déploiement » (images et logiciels) et « Postes » (l'écran
   des PC, avec leur invite de commandes). Les trois partagent l'état L, du JSON pur : la sauvegarde est donc directe.
   ENGINE.tick fait avancer les tâches du serveur de déploiement ; chaque console se redessine quand L.sq change. */
(function (G) {
'use strict';
const X = G.DPL;
const svg = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = { rec: svg('<path d="M9 4h6v3H9zM7 5H5v16h14V5h-2"/><path d="m8.500 14 2.500 2.500 5-5"/>'), dep: svg('<path d="M12 3v11m0 0-4-4m4 4 4-4"/><path d="M4 15v5h16v-5"/>'), pc: svg('<rect x="3" y="4" width="18" height="12" rx="1.500"/><path d="M9 20h6M12 16v4"/>') };
const HOST = { rec: 'recette.aurora.local/', dep: 'srv-deploy.aurora.local/fog/management/', pc: 'ecrans.aurora.local/poste/' };
const DEF = { rec: 'Recette', dep: 'Déploiement', pc: 'Postes' };
const url = (k, r) => HOST[k] + (k === 'pc' ? String(r || '').toLowerCase() : r === 'home' || !r ? '' : r);
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: X.api,
  tick: L => X.step(L),
  consoles: L => ['rec', 'dep', 'pc'].map(id => ({ id, label: DEF[id], icon: ICON[id], url: url(id, L.ui && L.ui[id]),
    mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L, k: id, url: r => url(id, r) })) })),
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
};
})(typeof window !== 'undefined' ? window : globalThis);

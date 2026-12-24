/* Uptime · Le site de l'organisation — adaptateur window.ENGINE : missions, consoles, sauvegarde. Pas de terminal. */
(function (G) {
'use strict';
const W = G.WEB;
G.ENGINE = {
  createLab: spec => W.createLab(spec), api: W.api,
  consoles: L => L.desks.map(id => { const K = W.desks[id], st = L.ui[id]; return { id, label: K.label, icon: W.ui.ic(K.icon, 16), url: K.url(L, (st && st.r) || K.start(L)), mount: (el, ctx) => W.mount(el, Object.assign({}, ctx, { L: ctx.L || L }), id) }; }),
  snapshot: L => W.snapshot(L), restore: (spec, s) => W.restore(spec, s),
};
})(typeof window !== 'undefined' ? window : globalThis);

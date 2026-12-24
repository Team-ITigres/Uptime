/* Uptime · L'ordinateur, de zéro — adaptateur window.ENGINE : cours sans terminal, une seule console « Atelier ».
   L'état L est un simple objet JSON (sim.js) : la sauvegarde est sa copie, la restauration repart du monde de la mission. */
(function (G) {
'use strict';
const X = G.POSTE;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.4-.6-.6-2.4z"/></svg>';
// adresse affichée dans la barre du navigateur simulé
const NAMES = { bench: 'etabli', m: 'etabli', stock: 'pieces', fiches: 'recensement', reqs: 'demandes', calc: 'convertisseur', carnet: 'releves', cahier: 'cahier' };
const url = r => { const p = String(r || 'bench').split('/'); return 'atelier.aurora-sport.fr/' + [NAMES[p[0]] || 'etabli', ...p.slice(1)].join('/').toLowerCase(); };
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: X.api,
  consoles: L => [{ id: 'atelier', label: 'Atelier Aurora', icon: ICON, url: url(L.ui && L.ui.route), mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L, url })) }],
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Travailler en mode projet (BTS SIO SISR) — adaptateur window.ENGINE.
   Cours sans terminal : les huit missions se jouent dans une console, un outil de gestion de projet proche des logiciels
   libres du marché (lots de travaux, Gantt, tableaux, backlogs). L'état est du JSON pur, la sauvegarde est donc directe. */
(function (G) {
'use strict';
const X = G.PRJ;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h9M8 12h11M6 19h8"/><path d="M3 3v18"/></svg>';
const URL = r => {
  const [p, a] = String(r || 'home').split('/'); const h = 'projets.aurora-sport.fr/projects/salle/';
  const map = { home: '', docs: 'documents', analyse: 'analyse', fiche: 'charter', lots: 'work_packages', gantt: 'gantt', equipe: 'team_planner', risques: 'risks', tableaux: 'boards', backlogs: 'backlogs', suivi: 'progress', budget: 'budgets', cr: 'meetings', recette: 'acceptance', dossier: 'files', traces: 'journal', activite: 'activity', params: 'settings', aide: 'help' };
  return h + (map[p] == null ? p : map[p]) + (a ? '/' + a : '');
};
G.ENGINE = {
  createLab: spec => X.createLab(spec),
  api: X.api,
  consoles: L => [{ id: 'prj', label: 'Projets Aurora', icon: ICON, url: URL(L.ui && L.ui.route),
    mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L, url: URL })) }],
  snapshot: L => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
};
})(typeof window !== 'undefined' ? window : globalThis);

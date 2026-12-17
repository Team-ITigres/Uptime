/* Uptime · Entra ID — adaptateur window.ENGINE (contrat du SPEC) : labs, terminal PowerShell, console Entra, persistance. */
(function (G) {
'use strict';
const X = G.ENTRA;
G.ENGINE = {
  createLab: (spec) => X.createLab(spec),
  api: X.api,
  // ---------- terminal PowerShell (onglet « PS » : lab.routers = { PS: {} })
  session: (L, name) => {
    L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] };
    const S = X.ps.session(L, name);
    return S;
  },
  exec: (S, line) => {
    const r = X.ps.exec(S, line);
    return { out: r.out || '', clear: r.clear || undefined, err: r.err || undefined };
  },
  prompt: (S) => X.ps.prompt(S),
  help: (S, line) => X.ps.help(S, line),
  complete: (S, line) => X.ps.complete(S, line),
  classify: (line) => X.ps.classify(line),
  noHelpKey: true,
  tabInfo: (L, name) => ({ ok: !!(L.ps && L.ps.connected), label: L.ps && L.ps.connected ? 'PowerShell 7.5 · Graph connecté' : 'PowerShell 7.5 · Microsoft Graph' }),
  termBanner: 'PowerShell 7.5.4 · Microsoft Graph PowerShell 2.41 (simulé).\nCommence par Connect-MgGraph -Scopes "…".\nTab complète, ↑↓ historique, Get-Help <commande> -Examples.',
  // ---------- console graphique
  consoles: (L) => [{
    id: 'entra', label: 'Centre d\'administration Microsoft Entra', icon: 'shield',
    url: 'entra.microsoft.com/#home',
    mount: (el, ctx) => X.mount(el, Object.assign({ L }, ctx, { L: ctx && ctx.L || L })),
  }],
  // ---------- persistance (journal d'opérations rejouable)
  snapshot: (L) => X.snapshot(L),
  restore: (spec, json) => X.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

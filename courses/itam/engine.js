/* Uptime · Gestion du parc et des licences — adaptateur window.ENGINE : missions 100 % console (outil de gestion de parc
   d'Aurora, structure et vocabulaire d'un GLPI 11), persistance par journal d'opérations. */
(function (G) {
'use strict';
const X = G.ITAM;
const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
// adresse affichée dans la barre du navigateur simulé, calquée sur les pages du vrai produit (front/*.php)
const URL = r => {
  const p = String(r || 'home').split('/'); const h = 'parc.aurora-sport.fr/front/';
  const map = { home: 'central.php', unmanaged: 'unmanaged.php', software: 'software.php', licenses: 'softwarelicense.php', contracts: 'contract.php', suppliers: 'supplier.php', budgets: 'budget.php', documents: 'document.php', tickets: 'ticket.php', changes: 'change.php', projects: 'project.php', reports: 'report.php', users: 'user.php', blacklist: 'blacklist.php', statuses: 'state.php' };
  if (p[0] === 'list' || p[0] === 'trash') return h + ({ Computer: 'computer', Monitor: 'monitor', NetworkEquipment: 'networkequipment', Peripheral: 'peripheral' }[p[1]] || 'computer') + '.php' + (p[0] === 'trash' ? '?is_deleted=1' : '');
  if (p[0] === 'asset') return h + 'computer.form.php?id=' + p[1];
  if (p[0] === 'license') return h + 'softwarelicense.form.php?id=' + String(p[1] || '').replace(/\D/g, '');
  if (p[0] === 'contract') return h + 'contract.form.php?id=' + String(p[1] || '').replace(/\D/g, '');
  if (p[0] === 'document') return h + 'document.form.php?id=' + String(p[1] || '').replace(/\D/g, '');
  if (p[0] === 'rules') return h + (p[1] === 'dict' ? 'ruledictionnarysoftware.php' : p[1] === 'import' ? 'ruleimportasset.php' : 'rule.php');
  if (p[0] === 'dropdowns') return h + 'dropdown.php';
  if (p[0] === 'asset' && p[1] === 'new') return h + ({ Monitor: 'monitor', NetworkEquipment: 'networkequipment', Peripheral: 'peripheral' }[p[2]] || 'computer') + '.form.php';
  if (p[0] === 'report') return h + 'report.php?report=' + (p[1] || '');
  if (p[0] === 'software' && p[1]) return h + 'software.form.php?name=' + p[1];
  if (/^(ticket|change|project|user|supplier)$/.test(p[0])) return h + p[0] + '.form.php?id=' + encodeURIComponent(p[1] || '');
  return h + (map[p[0]] || 'central.php');
};
G.ENGINE = {
  createLab: (spec) => X.createLab(spec),
  api: X.api,
  consoles: (L) => [{
    id: 'parc', label: 'Gestion de parc Aurora', icon: ICON, url: URL(L.ui && L.ui.route),
    mount: (el, ctx) => X.mount(el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L, url: URL })),
  }],
  snapshot: (L) => X.snapshot(L),
  restore: (spec, snap) => X.restore(spec, snap),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

(function (G) {
'use strict';
// Consoles d'administration simulées : une console MMC (DNS, DHCP, Gestion de stratégie de groupe et son éditeur,
// serveur de fichiers, FSRM, clichés instantanés, Gestion DFS, Services WSUS) et le Gestionnaire de serveur.
// Elles lisent et modifient le même état L que le terminal PowerShell.
const W = G.WS;
const { low, same } = W;
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
const enc = encodeURIComponent, dec = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
const OU = (p) => p + ',DC=aurora,DC=local';

// ---------------------------------------------------------------- icônes 16 × 16 (dessins maison)
const IC = {
  root: '<rect x="1.5" y="3.5" width="13" height="10" rx="1" fill="#f3d27a" stroke="#b8902a"/><path d="M1.5 5.5h13" stroke="#b8902a"/>',
  folder: '<path d="M1.5 4.5h5l1.2 1.3h6.8v7.7h-13z" fill="#f3d27a" stroke="#b8902a"/>',
  server: '<rect x="3" y="1.5" width="10" height="13" rx="1.2" fill="#dfe6ee" stroke="#5b6b7d"/><path d="M5 4.5h6M5 7h6M5 9.5h3" stroke="#5b6b7d"/><circle cx="11" cy="12" r=".9" fill="#2e9e4f"/>',
  serverOff: '<rect x="3" y="1.5" width="10" height="13" rx="1.2" fill="#dfe6ee" stroke="#5b6b7d"/><path d="M5 4.5h6M5 7h6" stroke="#5b6b7d"/><circle cx="11" cy="12" r="2.4" fill="#d13438"/><path d="M11 10.8v2.4M9.9 12.6l1.1 1 1.1-1" stroke="#fff" fill="none"/>',
  dns: '<circle cx="8" cy="8" r="6.3" fill="#d8ecfb" stroke="#2b6cb0"/><path d="M1.8 8h12.4M8 1.7c2.3 2.2 2.3 10.4 0 12.6M8 1.7c-2.3 2.2-2.3 10.4 0 12.6" stroke="#2b6cb0" fill="none"/>',
  zone: '<rect x="2" y="2.5" width="12" height="11" rx="1" fill="#fff" stroke="#2b6cb0"/><path d="M4 5.5h8M4 8h8M4 10.5h5" stroke="#2b6cb0"/>',
  zoneAd: '<rect x="2" y="2.5" width="12" height="11" rx="1" fill="#e3f0fb" stroke="#2b6cb0"/><path d="M4 5.5h8M4 8h5" stroke="#2b6cb0"/><circle cx="11.5" cy="11" r="2.6" fill="#2b6cb0"/><path d="M10.3 11h2.4M11.5 9.8v2.4" stroke="#fff"/>',
  record: '<rect x="2.5" y="4" width="11" height="8" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M4.5 7h7M4.5 9.5h4" stroke="#6b7a8c"/>',
  dhcp: '<rect x="1.5" y="2.5" width="13" height="9" rx="1" fill="#e7f5ea" stroke="#2e7d32"/><path d="M5 14h6M8 11.5V14" stroke="#2e7d32"/><path d="M4 6l2 2-2 2M7.5 10h4" stroke="#2e7d32" fill="none"/>',
  scope: '<rect x="2" y="2" width="12" height="12" rx="1" fill="#fff" stroke="#2e7d32"/><path d="M4 5h8M4 8h8M4 11h8" stroke="#2e7d32" stroke-dasharray="1.5 1"/>',
  opts: '<rect x="2" y="2.5" width="12" height="11" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M4 5h2M4 8h2M4 11h2M7.5 5h4.5M7.5 8h4.5M7.5 11h4.5" stroke="#6b7a8c"/>',
  lease: '<rect x="3" y="2" width="10" height="12" rx="1" fill="#fff" stroke="#2e7d32"/><path d="M5 5h6M5 7.5h6M5 10h3" stroke="#2e7d32"/>',
  gpmc: '<rect x="1.5" y="2" width="9" height="12" rx="1" fill="#fff5d6" stroke="#a6781c"/><path d="M3.5 5h5M3.5 7.5h5M3.5 10h3" stroke="#a6781c"/><rect x="8" y="7" width="6.5" height="7" rx="1" fill="#e8f1fb" stroke="#2b6cb0"/>',
  forest: '<path d="M5 2l3.5 5H6.8l2.7 4H1.3L4 7H2.4zM11 4l2.6 4h-1.3l2 3.2H8.7L10.7 8H9.4z" fill="#3f8f4a"/><path d="M5 12v2M11.5 11v3" stroke="#7a5230"/>',
  domain: '<rect x="2" y="3" width="12" height="9" rx="1" fill="#e8f1fb" stroke="#2b6cb0"/><path d="M5.5 14h5M8 12v2" stroke="#2b6cb0"/><circle cx="8" cy="7.5" r="2.2" fill="#2b6cb0"/>',
  ou: '<path d="M1.5 4.5h5l1.2 1.3h6.8v7.7h-13z" fill="#f3d27a" stroke="#b8902a"/><rect x="9" y="8.5" width="4" height="3.5" fill="#fff" stroke="#6b7a8c"/>',
  gpo: '<rect x="3" y="1.5" width="10" height="13" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M5 4.5h6M5 7h6M5 9.5h4" stroke="#6b7a8c"/><circle cx="11.5" cy="12" r="2.3" fill="#a6781c"/>',
  link: '<rect x="3" y="1.5" width="9" height="12" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M5 4.5h5M5 7h5" stroke="#6b7a8c"/><path d="M8.5 10.5l3-3M10 13l1.5-1.5a1.6 1.6 0 0 0-2.3-2.3L7.7 10.7a1.6 1.6 0 0 0 2.3 2.3" stroke="#2b6cb0" fill="#fff"/>',
  linkoff: '<rect x="3" y="1.5" width="9" height="12" rx="1" fill="#f1f1f1" stroke="#9aa4b0"/><path d="M5 4.5h5M5 7h5" stroke="#9aa4b0"/><circle cx="11.5" cy="11.5" r="2.4" fill="#9aa4b0"/><path d="M10.4 11.5h2.2" stroke="#fff"/>',
  linkenf: '<rect x="3" y="1.5" width="9" height="12" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M5 4.5h5M5 7h5" stroke="#6b7a8c"/><rect x="9" y="9" width="5" height="5" rx="1" fill="#c47f00"/><path d="M10.5 9V8a1 1 0 0 1 2 0v1" stroke="#c47f00" fill="none"/>',
  block: '<path d="M1.5 4.5h5l1.2 1.3h6.8v7.7h-13z" fill="#f3d27a" stroke="#b8902a"/><circle cx="11" cy="11" r="3" fill="#1d5fbf"/><path d="M9.6 11h2.8" stroke="#fff" stroke-width="1.4"/>',
  wmi: '<rect x="2" y="3" width="12" height="10" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M4 6l1.2 4 1.3-3 1.3 3 1.2-4M10.5 6h1.5v4" stroke="#7b4ab0" fill="none"/>',
  rsop: '<rect x="2" y="2" width="12" height="12" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M4 11l2.5-3 2 2L12 5" stroke="#2e7d32" fill="none" stroke-width="1.3"/>',
  model: '<rect x="2" y="2" width="12" height="12" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M4 11l2.5-3 2 2L12 5" stroke="#7b4ab0" fill="none" stroke-dasharray="1.5 1"/>',
  share: '<path d="M1.5 4.5h5l1.2 1.3h6.8v7.7h-13z" fill="#f3d27a" stroke="#b8902a"/><path d="M4 14.5c1-2 3-2.5 4.5-2.5M8.5 10.5l2 1.5-2 1.5" stroke="#2b6cb0" fill="none"/>',
  shield: '<path d="M8 1.5l5.5 2v4c0 3.3-2.3 5.8-5.5 7-3.2-1.2-5.5-3.7-5.5-7v-4z" fill="#e8f1fb" stroke="#2b6cb0"/><path d="M5.5 8l1.8 1.8L10.8 6" stroke="#2b6cb0" fill="none"/>',
  quota: '<rect x="2" y="9" width="2.5" height="5" fill="#2e7d32"/><rect x="6" y="6" width="2.5" height="8" fill="#c47f00"/><rect x="10" y="3" width="2.5" height="11" fill="#d13438"/>',
  screen: '<path d="M2 3h12l-4.5 5.5V13l-3 1.5V8.5z" fill="#fff" stroke="#6b7a8c"/><circle cx="12" cy="12" r="2.5" fill="#d13438"/><path d="M10.8 12h2.4" stroke="#fff"/>',
  vss: '<rect x="2" y="4" width="9" height="9" rx="1" fill="#fff" stroke="#6b7a8c"/><rect x="5" y="2" width="9" height="9" rx="1" fill="#e8f1fb" stroke="#2b6cb0"/><path d="M7.5 6.5a2 2 0 1 1 1 1.7" stroke="#2b6cb0" fill="none"/>',
  dfs: '<circle cx="4" cy="8" r="2.4" fill="#e8f1fb" stroke="#2b6cb0"/><circle cx="12" cy="4" r="2.4" fill="#e8f1fb" stroke="#2b6cb0"/><circle cx="12" cy="12" r="2.4" fill="#e8f1fb" stroke="#2b6cb0"/><path d="M6.2 7l3.6-2M6.2 9l3.6 2" stroke="#2b6cb0"/>',
  ns: '<rect x="2" y="2" width="12" height="12" rx="6" fill="#e8f1fb" stroke="#2b6cb0"/><path d="M5 8h6M8 5v6" stroke="#2b6cb0"/>',
  repl: '<path d="M3 6a5 5 0 0 1 9-2M13 10a5 5 0 0 1-9 2" stroke="#2e7d32" fill="none" stroke-width="1.3"/><path d="M12 1.5V4H9.5M4 14.5V12h2.5" stroke="#2e7d32" fill="none" stroke-width="1.3"/>',
  wsus: '<circle cx="8" cy="8" r="6.3" fill="#e7f5ea" stroke="#2e7d32"/><path d="M8 4v5M5.8 7l2.2 2.3L10.2 7" stroke="#2e7d32" fill="none" stroke-width="1.3"/><path d="M5 11.5h6" stroke="#2e7d32"/>',
  update: '<rect x="2.5" y="2" width="11" height="12" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M8 4.5v5M6 7.5l2 2 2-2" stroke="#2e7d32" fill="none"/>',
  computer: '<rect x="1.5" y="2.5" width="13" height="8.5" rx="1" fill="#e8f1fb" stroke="#5b6b7d"/><path d="M5 14h6M8 11v3" stroke="#5b6b7d"/>',
  options: '<circle cx="8" cy="8" r="2.3" fill="#fff" stroke="#5b6b7d"/><path d="M8 1.5v2.2M8 12.3v2.2M1.5 8h2.2M12.3 8h2.2M3.4 3.4l1.6 1.6M11 11l1.6 1.6M3.4 12.6L5 11M11 5l1.6-1.6" stroke="#5b6b7d"/>',
  user: '<circle cx="8" cy="5" r="3" fill="#e8f1fb" stroke="#2b6cb0"/><path d="M2.5 14.5c.6-3.2 2.7-4.8 5.5-4.8s4.9 1.6 5.5 4.8" fill="#e8f1fb" stroke="#2b6cb0"/>',
  group: '<circle cx="5.5" cy="5.5" r="2.4" fill="#e8f1fb" stroke="#2b6cb0"/><circle cx="10.8" cy="5" r="2.2" fill="#e8f1fb" stroke="#2b6cb0"/><path d="M1.5 14c.5-2.6 2-3.9 4-3.9s3.5 1.3 4 3.9M9.3 9.8c2.2-.4 4.4.6 5.2 3.7" fill="none" stroke="#2b6cb0"/>',
  policy: '<rect x="2.5" y="2" width="11" height="12" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M4.5 5h7M4.5 7.5h7M4.5 10h5" stroke="#6b7a8c"/>',
  setting: '<rect x="2.5" y="3" width="11" height="10" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M4.5 6h7M4.5 8.5h7M4.5 11h4" stroke="#2b6cb0"/>',
  drive: '<rect x="2" y="5" width="12" height="6.5" rx="1" fill="#dfe6ee" stroke="#5b6b7d"/><circle cx="11.5" cy="8.3" r=".9" fill="#2e9e4f"/><path d="M4 8.3h4.5" stroke="#5b6b7d"/>',
  ok: '<circle cx="8" cy="8" r="6.5" fill="#2e7d32"/><path d="M4.8 8.2l2.2 2.2 4.2-4.4" stroke="#fff" fill="none" stroke-width="1.6"/>',
  warn: '<path d="M8 1.5l7 12.5H1z" fill="#f2b705" stroke="#a37800"/><path d="M8 6v4" stroke="#000" stroke-width="1.4"/><circle cx="8" cy="11.8" r=".8"/>',
  err: '<circle cx="8" cy="8" r="6.5" fill="#d13438"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" stroke-width="1.6"/>',
  info: '<circle cx="8" cy="8" r="6.5" fill="#2b6cb0"/><path d="M8 7v4.5" stroke="#fff" stroke-width="1.6"/><circle cx="8" cy="4.7" r="1" fill="#fff"/>',
  't-back': '<path d="M10 3L5 8l5 5" stroke="#2b6cb0" fill="none" stroke-width="1.8"/>',
  't-fwd': '<path d="M6 3l5 5-5 5" stroke="#2b6cb0" fill="none" stroke-width="1.8"/>',
  't-up': '<path d="M2.5 5h4l1 1.2h6v7.3h-11z" fill="#f3d27a" stroke="#b8902a"/><path d="M8 13V7.5M5.8 9.5L8 7.3l2.2 2.2" stroke="#2b6cb0" fill="none" stroke-width="1.3"/>',
  't-tree': '<rect x="1.5" y="2.5" width="13" height="11" rx="1" fill="#fff" stroke="#5b6b7d"/><rect x="1.5" y="2.5" width="4.5" height="11" fill="#dfe6ee" stroke="#5b6b7d"/>',
  't-refresh': '<path d="M12.5 7a4.6 4.6 0 1 0-1.3 4" stroke="#2e7d32" fill="none" stroke-width="1.6"/><path d="M13 3.2V7H9.2" stroke="#2e7d32" fill="none" stroke-width="1.6"/>',
  't-export': '<rect x="2" y="2" width="9" height="12" rx="1" fill="#fff" stroke="#5b6b7d"/><path d="M8 8h6.5M12.3 5.8L14.5 8l-2.2 2.2" stroke="#2b6cb0" fill="none" stroke-width="1.3"/>',
  't-props': '<rect x="2.5" y="2" width="11" height="12" rx="1" fill="#fff" stroke="#5b6b7d"/><path d="M4.5 5h7M4.5 7.5h7M4.5 10h4" stroke="#5b6b7d"/><path d="M10 10.5l1.5 1.5 2.5-3" stroke="#2e7d32" fill="none" stroke-width="1.3"/>',
  't-help': '<circle cx="8" cy="8" r="6.3" fill="#e8f1fb" stroke="#2b6cb0"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.7 1.7c-.6.3-.9.7-.9 1.4" stroke="#2b6cb0" fill="none" stroke-width="1.3"/><circle cx="8" cy="11.6" r=".9" fill="#2b6cb0"/>',
  't-actions': '<rect x="1.5" y="2.5" width="13" height="11" rx="1" fill="#fff" stroke="#5b6b7d"/><rect x="10" y="2.5" width="4.5" height="11" fill="#dfe6ee" stroke="#5b6b7d"/>',
  't-del': '<path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.7 9h5.6l.7-9" stroke="#d13438" fill="none" stroke-width="1.3"/>',
  mmc: '<rect x="1.5" y="2.5" width="13" height="11" rx="1" fill="#fff" stroke="#5b7fa8"/><path d="M1.5 5h13" stroke="#5b7fa8"/><path d="M4 8h3M4 10.5h5" stroke="#3a6ea5"/>',
};
const icon = (n, cls) => '<svg class="ws-i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + (IC[n] || IC.folder) + '</svg>';
W.icon = icon;

// ---------------------------------------------------------------- libellés français
const DYNFR = { None: 'Aucune', NonsecureAndSecure: 'Non sécurisé et sécurisé', Secure: 'Sécurisé uniquement' };
const REPFR = { Forest: 'Tous les serveurs DNS de cette forêt', Domain: 'Tous les serveurs DNS de ce domaine', Legacy: 'Tous les contrôleurs de domaine de ce domaine (compatibilité Windows 2000)', None: 'Aucune (zone stockée dans un fichier)' };
const RRFR = { A: 'Hôte (A)', NS: 'Serveur de noms (NS)', SOA: 'Source de nom (SOA)', CNAME: 'Alias (CNAME)', SRV: 'Emplacement du service (SRV)', PTR: 'Pointeur (PTR)' };
const STATUSFR = { AllSettingsEnabled: 'Activé', AllSettingsDisabled: 'Tous les paramètres désactivés', ComputerSettingsDisabled: 'Paramètres de configuration de l’ordinateur désactivés', UserSettingsDisabled: 'Paramètres de configuration utilisateur désactivés' };
const PERMFR = { GpoRead: 'Lire', GpoApply: 'Lire (à partir du filtrage de sécurité)', GpoEdit: 'Modifier les paramètres', GpoEditDeleteModifySecurity: 'Modifier les paramètres, supprimer, modifier la sécurité' };
const WHYFR = { 'Denied (Security)': 'Refusé (sécurité)', 'Denied (WMI Filter)': 'Refusé (filtre WMI)', 'Not Applied (Empty)': 'Vide', 'Disabled (Link)': 'Désactivé (lien)', 'Disabled (GPO)': 'Désactivé (objet GPO)' };
const FOSTATEFR = { Normal: 'Normal', CommunicationInterrupted: 'Communication interrompue', PartnerDown: 'Partenaire arrêté', Recover: 'Récupération' };
const trustee = (t) => { const s = W.short(t); return W.FRNAMES[s] ? W.FRNAMES[s] : (s in W.WELLKNOWN ? s : 'AURORA\\' + s); };
const ntfsName = (p, host) => { const s = W.short(p); if (/^BUILTIN\\/i.test(p) && W.FRNAMES[s]) return W.FRNAMES[s] + ' (' + (host || 'BUILTIN') + '\\' + W.FRNAMES[s] + ')'; if (W.FRNAMES[s]) return W.FRNAMES[s]; return s + ' (' + p + ')'; };
const sizeFr = (b) => (b >= W.GB ? (Math.round(b / W.GB * 10) / 10).toString().replace('.', ',') + ' Go' : b >= W.MB ? Math.round(b / W.MB) + ' Mo' : b + ' octets');
const leaseFr = (s) => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return [d ? d + ' j' : '', h ? h + ' h' : '', m ? m + ' min' : ''].filter(Boolean).join(' ') || '0 min'; };
const dnName = (dn) => W.ouName(dn);

// ================================================================ cadre MMC
W.mount = function (el, ctx) {
  const L = ctx.L;
  L.ui = L.ui || {};
  const ui = (L.ui.mmc = L.ui.mmc || { tree: true, actions: true, open: ['', 'dns', 'dhcp', 'gp', 'gp/forest', 'gp/dom', 'gp/som/' + enc(W.DN), 'gp/gpos', 'fs', 'dfs', 'dfs/ns', 'wsus', 'wsus/srv'] });
  let route = L.ui.route || '';
  const hist = { list: [route], at: 0 };
  const cmds = new Map(); let cid = 0;
  const local = { sort: {}, sel: {}, tab: {}, filter: { appr: 'Unapproved', stat: 'FailedOrNeeded' } };
  let dlg = null, live = '', liveKind = 'info';
  const root = document.createElement('div');
  root.className = 'ws-root ws-mmcroot';
  el.appendChild(root);
  const fn = (f) => { const id = 'f' + (++cid); cmds.set(id, f); return id; };
  const btn = (label, f, o = {}) => '<button type="button" class="ws-btn' + (o.primary ? ' ws-btn-p' : '') + (o.cls ? ' ' + o.cls : '') + '" data-do="run" data-val="' + fn(f) + '"' + (o.disabled ? ' disabled' : '') + (o.title ? ' title="' + esc(o.title) + '"' : '') + '>' + (o.icon ? icon(o.icon) : '') + esc(label) + '</button>';
  const link = (label, r, ic) => '<button type="button" class="ws-lnk" data-do="nav" data-val="' + esc(r) + '">' + (ic ? icon(ic) : '') + esc(label) + '</button>';
  function say(msg, kind = 'info') { live = msg; liveKind = kind; }
  function commit(f, msg) {
    try { const r = f(); W.touch(L); ctx.changed(); if (msg) say(typeof msg === 'function' ? msg(r) : msg, 'ok'); }
    catch (e) { say(e.message, 'err'); }
    paint();
  }
  // ---------- tableaux génériques (tri, sélection, ouverture par double-clic)
  function grid(id, cols, rows, o = {}) {
    const s = local.sort[id] || {};
    let data = rows.slice();
    if (s.k != null) data.sort((a, b) => { const x = a.cells[s.k], y = b.cells[s.k]; const nx = parseFloat(String(x.v ?? x).replace(',', '.')), ny = parseFloat(String(y.v ?? y).replace(',', '.')); const r = !isNaN(nx) && !isNaN(ny) ? nx - ny : String(x.v ?? x).localeCompare(String(y.v ?? y), 'fr', { numeric: true }); return s.d ? -r : r; });
    const sel = local.sel[id];
    const head = '<tr>' + cols.map((c, i) => '<th scope="col"' + (c.w ? ' style="width:' + c.w + '"' : '') + '><button type="button" data-do="sort" data-val="' + esc(id + '|' + i) + '">' + esc(c.t) + (s.k === i ? '<span aria-hidden="true">' + (s.d ? ' ▾' : ' ▴') + '</span>' : '') + '</button></th>').join('') + '</tr>';
    const body = data.length ? data.map((r) => '<tr class="' + (sel === r.key ? 'is-sel' : '') + (r.cls ? ' ' + r.cls : '') + '" data-do="sel" data-val="' + esc(id + '|' + r.key) + '"' + (r.open ? ' data-open="' + esc(r.open) + '"' : '') + ' tabindex="0" aria-selected="' + (sel === r.key) + '">' + r.cells.map((c) => '<td>' + (c && c.h != null ? c.h : esc(c && c.v != null ? c.v : c)) + '</td>').join('') + '</tr>').join('')
      : '<tr><td colspan="' + cols.length + '" class="ws-empty">' + esc(o.empty || 'Il n’y a aucun élément à afficher dans cet affichage.') + '</td></tr>';
    return '<div class="ws-grid' + (o.cls ? ' ' + o.cls : '') + '"><table><caption class="ws-sr">' + esc(o.caption || 'Liste') + '</caption><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
  }
  const cellIc = (ic, text) => ({ h: icon(ic) + '<span>' + esc(text) + '</span>', v: text });
  const selOf = (id) => local.sel[id];
  const tabs = (key, list, cur) => '<div class="ws-tabs" role="tablist">' + list.map(([k, l]) => '<button type="button" role="tab" aria-selected="' + (k === cur) + '" class="ws-tab' + (k === cur ? ' on' : '') + '" data-do="tab" data-val="' + esc(key + '|' + k) + '">' + esc(l) + '</button>').join('') + '</div>';
  const tabOf = (key, def) => local.tab[key] || def;
  const field = (label, html) => '<label class="ws-f"><span>' + esc(label) + '</span>' + html + '</label>';
  const inp = (name, value = '', o = {}) => '<input class="ws-in" name="' + name + '" value="' + esc(value) + '"' + (o.type ? ' type="' + o.type + '"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.req ? ' required' : '') + (o.ro ? ' readonly' : '') + ' autocomplete="off">';
  const sel = (name, opts, cur) => '<select class="ws-in" name="' + name + '">' + opts.map(([v, l]) => '<option value="' + esc(v) + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
  const chk = (name, label, on) => '<label class="ws-chk"><input type="checkbox" name="' + name + '"' + (on ? ' checked' : '') + '> <span>' + esc(label) + '</span></label>';
  const radio = (name, v, label, on) => '<label class="ws-chk"><input type="radio" name="' + name + '" value="' + esc(v) + '"' + (on ? ' checked' : '') + '> <span>' + esc(label) + '</span></label>';
  const box = (title, html) => '<fieldset class="ws-box"><legend>' + esc(title) + '</legend>' + html + '</fieldset>';
  const kv = (rows) => '<dl class="ws-kv">' + rows.map(([k, v]) => '<dt>' + esc(k) + '</dt><dd>' + v + '</dd>').join('') + '</dl>';
  // ---------- boîtes de dialogue
  function dialog(title, body, ok, o = {}) { dlg = { title, body, ok, wide: o.wide, okLabel: o.okLabel || 'OK', noCancel: o.noCancel, ic: o.ic }; paint(); setTimeout(() => { const f = root.querySelector('.ws-dlg input:not([type=hidden]):not([readonly]), .ws-dlg select, .ws-dlg textarea, .ws-dlg button'); if (f) f.focus(); }, 0); }
  function closeDlg() { dlg = null; paint(); }
  function info(title, html) { dialog(title, html, () => true, { noCancel: true }); }
  // ---------- arborescence
  const dhcpSrv = ['SRV-AD01', 'SRV-AD02'];
  function treeModel() {
    const dnsNode = (s) => ({ r: 'dns/' + s, l: s, i: 'server', kids: [
      { r: 'dns/' + s + '/fwd', l: 'Zones de recherche directe', i: 'folder', kids: W.zonesOn(L, s).filter((z) => !z.rev && z.kind === 'Primary').map((z) => ({ r: 'dns/' + s + '/z/' + enc(z.name), l: z.name, i: z.ad ? 'zoneAd' : 'zone' })) },
      { r: 'dns/' + s + '/rev', l: 'Zones de recherche inversée', i: 'folder', kids: W.zonesOn(L, s).filter((z) => z.rev).map((z) => ({ r: 'dns/' + s + '/z/' + enc(z.name), l: z.name, i: z.ad ? 'zoneAd' : 'zone' })) },
      { r: 'dns/' + s + '/ta', l: 'Points d’approbation', i: 'folder' },
      { r: 'dns/' + s + '/cf', l: 'Redirecteurs conditionnels', i: 'folder' },
    ] });
    const dhcpNode = (s) => ({ r: 'dhcp/' + s, l: low(s) + '.aurora.local', i: W.dhcpLive(L, s) ? 'server' : 'serverOff', kids: [{ r: 'dhcp/' + s + '/v4', l: 'IPv4', i: 'dhcp', kids: [{ r: 'dhcp/' + s + '/opts', l: 'Options de serveur', i: 'opts' }].concat(Object.values(L.dhcp[s].scopes).map((sc) => ({ r: 'dhcp/' + s + '/s/' + sc.id, l: 'Étendue [' + sc.id + '] ' + sc.name, i: 'scope', kids: [
      { r: 'dhcp/' + s + '/s/' + sc.id + '/pool', l: 'Pool d’adresses', i: 'folder' }, { r: 'dhcp/' + s + '/s/' + sc.id + '/leases', l: 'Baux d’adresses', i: 'lease' },
      { r: 'dhcp/' + s + '/s/' + sc.id + '/res', l: 'Réservations', i: 'folder' }, { r: 'dhcp/' + s + '/s/' + sc.id + '/opts', l: 'Options d’étendue', i: 'opts' }] }))).concat([{ r: 'dhcp/' + s + '/filters', l: 'Filtres', i: 'folder' }]) }] });
    const ouKids = (parent) => W.OUS.filter((o) => same(o[1].split(',').slice(1).join(','), parent)).map((o) => ({ r: 'gp/som/' + enc(o[1]), l: o[0], i: L.gp.block[o[1]] ? 'block' : 'ou', kids: W.linksOf(L, o[1]).map((k) => ({ r: 'gp/gpo/' + enc(k.gpo), l: k.gpo, i: !k.on ? 'linkoff' : k.enf ? 'linkenf' : 'link', key: 'l:' + o[1] + ':' + k.gpo })).concat(ouKids(o[1])) }));
    const fsNode = (s) => ({ r: 'fs/' + s, l: s, i: 'server', kids: [
      { r: 'fs/' + s + '/shares', l: 'Dossiers partagés', i: 'share' },
      { r: 'fs/' + s + '/dirs', l: 'Dossiers (sécurité NTFS)', i: 'folder' },
      { r: 'fs/' + s + '/fsrm', l: 'Gestionnaire de ressources du serveur de fichiers', i: 'quota', kids: [
        { r: 'fs/' + s + '/quotas', l: 'Quotas', i: 'quota' }, { r: 'fs/' + s + '/qt', l: 'Modèles de quotas', i: 'folder' },
        { r: 'fs/' + s + '/screens', l: 'Filtres de fichiers', i: 'screen' }, { r: 'fs/' + s + '/groups', l: 'Groupes de fichiers', i: 'folder' }] },
      { r: 'fs/' + s + '/vss', l: 'Clichés instantanés', i: 'vss' }] });
    return { r: '', l: 'Racine de la console', i: 'root', kids: [
      { r: 'dns', l: 'DNS', i: 'dns', kids: ['SRV-AD01', 'SRV-AD02'].map(dnsNode) },
      { r: 'dhcp', l: 'DHCP', i: 'dhcp', kids: dhcpSrv.map(dhcpNode) },
      { r: 'gp', l: 'Gestion de stratégie de groupe', i: 'gpmc', kids: [{ r: 'gp/forest', l: 'Forêt : aurora.local', i: 'forest', kids: [
        { r: 'gp/dom', l: 'Domaines', i: 'folder', kids: [{ r: 'gp/som/' + enc(W.DN), l: 'aurora.local', i: 'domain', kids: W.linksOf(L, W.DN).map((k) => ({ r: 'gp/gpo/' + enc(k.gpo), l: k.gpo, i: 'link', key: 'l:dom:' + k.gpo })).concat(ouKids(W.DN), [
          { r: 'gp/gpos', l: 'Objets de stratégie de groupe', i: 'folder', kids: Object.keys(L.gp.gpos).sort().map((n) => ({ r: 'gp/gpo/' + enc(n), l: n, i: 'gpo' })) },
          { r: 'gp/wmi', l: 'Filtres WMI', i: 'folder', kids: Object.keys(L.gp.wmi).map((n) => ({ r: 'gp/wmi/' + enc(n), l: n, i: 'wmi' })) },
          { r: 'gp/starter', l: 'Objets GPO Starter', i: 'folder' }]) }] },
        { r: 'gp/sites', l: 'Sites', i: 'folder' },
        { r: 'gp/model', l: 'Modélisation de stratégie de groupe', i: 'model' },
        { r: 'gp/results', l: 'Résultats de stratégie de groupe', i: 'rsop' }] }] },
      { r: 'fs', l: 'Gestion du serveur de fichiers', i: 'share', kids: ['SRV-FICHIERS01', 'SRV-FICHIERS02'].map(fsNode) },
      { r: 'dfs', l: 'Gestion DFS', i: 'dfs', kids: [
        { r: 'dfs/ns', l: 'Espaces de noms', i: 'folder', kids: Object.keys(L.dfsn.roots).map((p) => ({ r: 'dfs/root/' + enc(p), l: p, i: 'ns', kids: Object.keys(L.dfsn.folders).filter((f) => low(f).startsWith(low(p) + '\\')).map((f) => ({ r: 'dfs/f/' + enc(f), l: f.slice(p.length + 1), i: 'folder' })) })) },
        { r: 'dfs/rg', l: 'Réplication', i: 'repl', kids: Object.keys(L.dfsr).map((n) => ({ r: 'dfs/rg/' + enc(n), l: n, i: 'repl' })) }] },
      { r: 'wsus', l: 'Services WSUS (Update Services)', i: 'wsus', kids: [{ r: 'wsus/srv', l: 'SRV-WSUS01', i: 'server', kids: [
        { r: 'wsus/upd', l: 'Mises à jour', i: 'folder', kids: [{ r: 'wsus/upd/all', l: 'Toutes les mises à jour', i: 'update' }, { r: 'wsus/upd/crit', l: 'Mises à jour critiques', i: 'update' }, { r: 'wsus/upd/sec', l: 'Mises à jour de sécurité', i: 'update' }] },
        { r: 'wsus/comp', l: 'Ordinateurs', i: 'folder', kids: [{ r: 'wsus/comp/Tous les ordinateurs', l: 'Tous les ordinateurs', i: 'computer', kids: L.wsus.groups.slice(1).map((g) => ({ r: 'wsus/comp/' + enc(g), l: g, i: 'computer' })) }] },
        { r: 'wsus/sync', l: 'Synchronisations', i: 'repl' }, { r: 'wsus/opt', l: 'Options', i: 'options' }] }] },
    ] };
  }
  function locate(model) {
    let best = null;
    const walk = (n, trail) => {
      const k = trail != null ? trail + '>' + (n.key || n.r) : (n.key || n.r);
      const score = n.r === route ? 1000 - (n.key ? 1 : 0) : route.startsWith(n.r + '/') ? n.r.length : n.r === '' ? 0 : -1;
      if (score >= 0 && (!best || score > best.score)) best = { score, k, n };
      for (const c of n.kids || []) walk(c, k);
    };
    walk(model, null);
    return best;
  }
  function treeHtml(model, chosen) {
    const open = new Set(ui.open);
    if (chosen) chosen.k.split('>').reduce((acc, x) => { const k = acc == null ? x : acc + '>' + x; open.add(k); return k; }, null);
    const item = (n, trail, depth) => {
      const k = trail != null ? trail + '>' + (n.key || n.r) : (n.key || n.r);
      const kids = n.kids || [], isOpen = kids.length && (open.has(k) || ui.open.includes(n.r)) && !(ui.closed || []).includes(k), isSel = chosen && chosen.k === k;
      return '<li role="treeitem" aria-level="' + (depth + 1) + '"' + (kids.length ? ' aria-expanded="' + !!isOpen + '"' : '') + ' aria-selected="' + !!isSel + '"><div class="ws-row' + (isSel ? ' is-sel' : '') + '" style="--d:' + depth + '">' + (kids.length ? '<button type="button" class="ws-tw" data-do="tog" data-val="' + esc(k) + '" aria-label="' + (isOpen ? 'Réduire ' : 'Développer ') + esc(n.l) + '">' + (isOpen ? '▾' : '▸') + '</button>' : '<span class="ws-tw"></span>') + '<button type="button" class="ws-node" data-do="nav" data-val="' + esc(n.r) + '" title="' + esc(n.l) + '">' + icon(n.i) + '<span>' + esc(n.l) + '</span></button></div>' + (isOpen ? '<ul role="group">' + kids.map((c) => item(c, k, depth + 1)).join('') + '</ul>' : '') + '</li>';
    };
    return '<ul role="tree" aria-label="Arborescence de la console">' + item(model, null, 0) + '</ul>';
  }
  function trailOf(model, chosen) {
    if (!chosen) return ['Racine de la console'];
    const keys = chosen.k.split('>'); const out = []; let n = model;
    out.push(n.l);
    for (const key of keys.slice(1)) { n = (n.kids || []).find((c) => (c.key || c.r) === key) || n; out.push(n.l); }
    return out;
  }
  // ---------- navigation
  function go(r, fromHist) {
    route = r; L.ui.route = r; dlg = null; live = '';
    if (!fromHist) { hist.list = hist.list.slice(0, hist.at + 1); hist.list.push(r); hist.at = hist.list.length - 1; }
    ctx.setUrl(W.base + r);
    paint();
    const h = root.querySelector('.ws-head h3'); if (h) h.focus({ preventScroll: true });
  }
  // ================================================================ vues
  function view() {
    const p = route.split('/');
    const area = p[0];
    if (area === 'dns') return viewDns(p);
    if (area === 'dhcp') return viewDhcp(p);
    if (area === 'gp') return viewGp(p);
    if (area === 'fs') return viewFs(p);
    if (area === 'dfs') return viewDfs(p);
    if (area === 'wsus') return viewWsus(p);
    return { body: '<div class="ws-welcome"><h4>Outils d’administration · AURORA\\adm-ql01</h4><p>Cette console regroupe les composants logiciels enfichables du socle Windows Server d’Aurora. Chaque modification est écrite dans le même état que les sessions PowerShell ouvertes sur les serveurs.</p>' + grid('home', [{ t: 'Nom' }, { t: 'Type' }, { t: 'Serveurs ciblés' }], [
      ['dns', 'DNS', 'dns', 'Gestionnaire DNS', 'SRV-AD01, SRV-AD02'], ['dhcp', 'DHCP', 'dhcp', 'Gestionnaire DHCP', 'srv-ad01, srv-ad02'], ['gp', 'Gestion de stratégie de groupe', 'gpmc', 'GPMC', 'aurora.local'],
      ['fs', 'Gestion du serveur de fichiers', 'share', 'Dossiers partagés, FSRM, clichés instantanés', 'SRV-FICHIERS01, SRV-FICHIERS02'], ['dfs', 'Gestion DFS', 'dfs', 'Espaces de noms et réplication', 'aurora.local'], ['wsus', 'Services WSUS (Update Services)', 'wsus', 'Windows Server Update Services', 'SRV-WSUS01']]
      .map(([r, l, i, t, s]) => ({ key: r, open: r, cells: [cellIc(i, l), t, s] }))) + '</div>', actions: [] };
  }
  // ---------------------------------------------------------------- DNS
  function zoneDialog(s, z) {
    const g = 'gen';
    dialog('Propriétés de : ' + z.name, tabs('zdlg', [['gen', 'Général'], ['soa', 'Source de nom (SOA)'], ['ns', 'Serveurs de noms'], ['xfr', 'Transferts de zone']], g) + kv([
      ['État :', 'En cours d’exécution'],
      ['Type :', '<span class="ws-inline">' + esc(z.ad ? 'Intégrée à Active Directory' : 'Principale') + ' ' + btn('Modifier…', () => typeDialog(s, z)) + '</span>'],
      ['Réplication :', '<span class="ws-inline">' + esc(z.ad ? REPFR[z.scope] : REPFR.None) + ' ' + btn('Modifier…', () => repDialog(s, z), { disabled: !z.ad }) + '</span>'],
      ['Nom du fichier de zone :', z.ad ? '<span class="ws-muted">(sans objet pour une zone intégrée)</span>' : esc(z.name + '.dns')],
    ]) + field('Mises à jour dynamiques :', sel('dyn', (z.ad ? ['None', 'NonsecureAndSecure', 'Secure'] : ['None', 'NonsecureAndSecure']).map((k) => [k, DYNFR[k]]), z.dyn)) + (z.dyn === 'NonsecureAndSecure' ? '<p class="ws-note ws-warn">' + icon('warn') + 'Autoriser les mises à jour dynamiques non sécurisées constitue une vulnérabilité, car des mises à jour peuvent être acceptées à partir de sources non approuvées.</p>' : '') + (!z.ad ? '<p class="ws-note">' + icon('info') + 'La mise à jour sécurisée n’est proposée que pour une zone intégrée à Active Directory.</p>' : ''),
    (f) => commit(() => { const z2 = W.zoneOn(L, s, z.name); W.need(z2, 'Zone introuvable.'); if (f.dyn === 'Secure' && !z2.ad) throw Error('Zone non intégrée à Active Directory.'); z2.dyn = f.dyn; W.log(L, 'zone', { name: z2.name, ui: true }); }, 'Propriétés de la zone ' + z.name + ' enregistrées.'));
  }
  function typeDialog(s, z) {
    dialog('Modifier le type de zone', '<p>Sélectionnez un type de zone :</p>' + radio('t', 'Primary', 'Zone principale', true) + radio('t', 'Secondary', 'Zone secondaire', false) + radio('t', 'Stub', 'Zone de stub', false) + '<hr>' + chk('ad', 'Enregistrer la zone dans Active Directory (disponible uniquement si le serveur DNS est un contrôleur de domaine)', z.ad),
      (f) => {
        if (f.t !== 'Primary') { say('Ce labo ne convertit pas les zones d’Aurora en zones secondaires ou de stub.', 'err'); return; }
        const want = !!f.ad;
        if (want === z.ad) return;
        dialog('DNS', '<p class="ws-note">' + icon('info') + (want ? 'Voulez-vous que la zone ' + esc(z.name) + ' soit intégrée à Active Directory ?' : 'Voulez-vous stocker la zone dans un fichier ? Elle ne sera plus répliquée par Active Directory.') + '</p>', () => commit(() => {
          const z2 = W.zoneOn(L, s, z.name);
          if (want) { W.need(W.isDC(s), 'Le serveur doit être un contrôleur de domaine.'); Object.assign(z2, { ad: true, scope: 'Domain', srv: [] }); }
          else Object.assign(z2, { ad: false, scope: null, srv: [s], dyn: z2.dyn === 'Secure' ? 'None' : z2.dyn });
          W.log(L, 'zone', { name: z2.name, convert: true });
        }, 'La zone ' + z.name + ' est ' + (want ? 'désormais stockée dans Active Directory (réplication : tous les serveurs DNS de ce domaine).' : 'désormais stockée dans un fichier.')), { okLabel: 'Oui' });
      });
  }
  function repDialog(s, z) {
    dialog('Modifier l’étendue de réplication de zone', '<p>Choisissez la façon dont les données de zone doivent être répliquées :</p>' +
      radio('sc', 'Forest', 'Vers tous les serveurs DNS exécutés sur des contrôleurs de domaine dans cette forêt : aurora.local', z.scope === 'Forest') +
      radio('sc', 'Domain', 'Vers tous les serveurs DNS exécutés sur des contrôleurs de domaine dans ce domaine : aurora.local', z.scope === 'Domain') +
      radio('sc', 'Legacy', 'Vers tous les contrôleurs de domaine dans ce domaine (pour la compatibilité Windows 2000) : aurora.local', z.scope === 'Legacy'),
    (f) => commit(() => { W.zoneOn(L, s, z.name).scope = f.sc; W.log(L, 'zone', { name: z.name }); }, 'Étendue de réplication de ' + z.name + ' : ' + REPFR[f.sc] + '.'));
  }
  function newZoneDialog(s, rev) {
    dialog('Assistant Nouvelle zone', '<p class="ws-wiz">Type de zone · Étendue de réplication · Nom · Mise à jour dynamique</p>' + box('Type de zone', radio('kind', 'Primary', 'Zone principale', true) + chk('ad', 'Enregistrer la zone dans Active Directory (disponible uniquement si le serveur DNS est un contrôleur de domaine accessible en écriture)', true)) +
      box('Étendue de réplication de zone Active Directory', sel('sc', [['Forest', 'Vers tous les serveurs DNS de cette forêt'], ['Domain', 'Vers tous les serveurs DNS de ce domaine'], ['Legacy', 'Vers tous les contrôleurs de domaine de ce domaine (Windows 2000)']], 'Domain')) +
      (rev ? field('ID réseau (trois premiers octets) :', inp('net', '', { ph: '10.10.40', req: true })) : field('Nom de la zone :', inp('name', '', { req: true }))) +
      box('Mise à jour dynamique', radio('dyn', 'Secure', 'N’autoriser que les mises à jour dynamiques sécurisées (recommandé pour Active Directory)', true) + radio('dyn', 'NonsecureAndSecure', 'Autoriser à la fois les mises à jour dynamiques sécurisées et non sécurisées', false) + radio('dyn', 'None', 'Ne pas autoriser les mises à jour dynamiques', false)),
    (f) => commit(() => {
      let name = f.name;
      if (rev) { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec((f.net || '').trim()); W.need(m, 'ID réseau non valide : saisis trois octets, par exemple 10.10.40.'); name = m[3] + '.' + m[2] + '.' + m[1] + '.in-addr.arpa'; }
      W.need(name && !Object.keys(L.dns.zones).some((k) => same(k, name)), 'La zone existe déjà ou son nom est vide.');
      const ad = !!f.ad;
      W.need(!(f.dyn === 'Secure' && !ad), 'La mise à jour sécurisée exige une zone intégrée à Active Directory.');
      L.dns.zones[name] = { name, kind: 'Primary', ad, scope: ad ? f.sc : null, srv: ad ? [] : [s], dyn: f.dyn, rev: !!rev, recs: [{ n: '@', t: 'NS', d: low(s) + '.aurora.local', ttl: 3600, ts: null }].concat(name === '40.10.10.in-addr.arpa' ? [{ n: '30', t: 'PTR', d: 'srv-fichiers02.aurora.local', ttl: 1200, ts: 'dyn' }, { n: '107', t: 'PTR', d: 'pc-stade07.aurora.local', ttl: 1200, ts: 'dyn' }] : []), aging: false, master: [], auto: false };
      W.log(L, 'zone', { name });
      return name;
    }, (n) => 'Zone ' + n + ' créée.'));
  }
  function viewDns(p) {
    const s = p[1];
    if (!s) return { body: grid('dnssrv', [{ t: 'Nom' }, { t: 'Adresse' }, { t: 'Zones' }], ['SRV-AD01', 'SRV-AD02'].map((h) => ({ key: h, open: 'dns/' + h, cells: [cellIc('server', h), W.hostInfo(h).ip, String(W.zonesOn(L, h).length)] }))), actions: [] };
    if (!p[2]) return { body: kv([['Serveur :', esc(low(s) + '.aurora.local')], ['Adresse :', esc(W.hostInfo(s).ip)], ['Redirecteurs :', esc(L.dns.fwd.join(', '))], ['Client DNS de la carte :', esc(L.nic[s].dns.join(', '))]]) + (L.nic[s].dns[0] === '127.0.0.1' ? '<p class="ws-note ws-warn">' + icon('warn') + 'La carte de ce contrôleur interroge d’abord sa propre boucle locale. Microsoft recommande d’indiquer en premier un autre contrôleur de domaine, puis 127.0.0.1.</p>' : ''), actions: [['Lancer nslookup', () => say('Utilise nslookup ou Resolve-DnsName dans le terminal pour interroger ce serveur.')]] };
    if (p[2] === 'fwd' || p[2] === 'rev') {
      const list = W.zonesOn(L, s).filter((z) => (p[2] === 'rev') === z.rev && z.kind === 'Primary');
      return { body: grid('zones' + p[2], [{ t: 'Nom' }, { t: 'Type' }, { t: 'État' }, { t: 'Mises à jour dynamiques' }], list.map((z) => ({ key: z.name, open: 'dns/' + s + '/z/' + enc(z.name), cells: [cellIc(z.ad ? 'zoneAd' : 'zone', z.name), z.ad ? 'Principale intégrée à Active Directory' : 'Zone principale standard', 'En cours d’exécution', DYNFR[z.dyn]] }))),
        actions: [['Nouvelle zone…', () => newZoneDialog(s, p[2] === 'rev')]] };
    }
    if (p[2] === 'cf') return { body: grid('cf', [{ t: 'Nom' }, { t: 'Type' }, { t: 'Serveurs maîtres' }], Object.values(L.dns.zones).filter((z) => z.kind === 'Forwarder').map((z) => ({ key: z.name, cells: [z.name, 'Redirecteur conditionnel', z.master.join(', ')] })), { empty: 'Aucun redirecteur conditionnel n’est configuré sur ce serveur.' }), actions: [] };
    if (p[2] === 'ta') return { body: '<p class="ws-muted">Aucun point d’approbation DNSSEC : les zones d’Aurora ne sont pas signées.</p>', actions: [] };
    if (p[2] === 'z') {
      const z = W.zoneOn(L, s, dec(p[3]));
      if (!z) return { body: '<p class="ws-note ws-warn">' + icon('warn') + 'Cette zone n’est pas chargée sur ' + esc(s) + '. Une zone stockée dans un fichier n’existe que sur le serveur qui la porte.</p>', actions: [] };
      const id = 'rec:' + z.name;
      const rows = z.recs.map((r, i) => ({ key: String(i), cells: [cellIc('record', r.n === '@' ? '(identique au dossier parent)' : r.n), RRFR[r.t] || r.t, r.t === 'SRV' ? '[' + r.d.split(' ').slice(0, 3).join('][') + '] ' + r.d.split(' ')[3] + '.' : r.t === 'A' ? r.d : r.t === 'SOA' ? r.d.replace(/\]\[/g, '], [') : r.d + '.', r.ts ? '12/12/2026 03:00:00' : 'statique'] }));
      const pick = z.recs[Number(selOf(id))];
      return { body: (z.dyn === 'NonsecureAndSecure' ? '<p class="ws-note ws-warn">' + icon('warn') + 'Mises à jour dynamiques : non sécurisées et sécurisées.</p>' : '') + grid(id, [{ t: 'Nom' }, { t: 'Type' }, { t: 'Données' }, { t: 'Horodateur' }], rows),
        actions: [['Propriétés de la zone…', () => zoneDialog(s, z)], ['Nouvel hôte (A ou AAAA)…', () => dialog('Nouvel hôte', field('Nom (utilise le domaine parent si ce champ est vide) :', inp('n', '', { req: true })) + field('Nom de domaine pleinement qualifié (FQDN) :', '<span class="ws-muted">nom.' + esc(z.name) + '</span>') + field('Adresse IP :', inp('ip', '', { req: true })) + chk('ptr', 'Créer un pointeur d’enregistrement PTR associé', false), (f) => commit(() => { W.need(W.isIp(f.ip), 'Adresse IP non valide.'); W.need(!z.recs.some((r) => same(r.n, f.n) && r.d === f.ip), 'Cet enregistrement existe déjà.'); W.zoneOn(L, s, z.name).recs.push({ n: low(f.n), t: 'A', d: f.ip, ttl: 3600, ts: null }); W.log(L, 'record', { zone: z.name }); }, 'L’enregistrement d’hôte ' + f.n + '.' + z.name + ' a été créé.'), { okLabel: 'Ajouter un hôte' })],
          pick ? ['Supprimer « ' + (pick.n === '@' ? '(parent)' : pick.n) + ' »', () => dialog('DNS', '<p>Voulez-vous supprimer l’enregistrement <b>' + esc(pick.n) + ' ' + esc(pick.t) + ' ' + esc(pick.d) + '</b> du serveur ?</p>', () => commit(() => { W.need(pick.t !== 'SOA' && !(pick.t === 'NS' && pick.n === '@'), 'Les enregistrements SOA et NS de la zone ne se suppriment pas ici.'); const z2 = W.zoneOn(L, s, z.name); z2.recs.splice(z2.recs.indexOf(z2.recs.find((r) => r.n === pick.n && r.t === pick.t && r.d === pick.d)), 1); local.sel[id] = null; W.log(L, 'record', { removed: true }); }, 'Enregistrement supprimé.'), { okLabel: 'Oui' })] : null].filter(Boolean) };
    }
    return { body: '', actions: [] };
  }
  // ---------------------------------------------------------------- DHCP
  function optsTable(id, o, scopeLevel) {
    return grid(id, [{ t: 'Nom de l’option' }, { t: 'Fournisseur' }, { t: 'Valeur' }, { t: 'Nom de la stratégie' }], Object.entries(o).map(([k, v]) => ({ key: k, cells: [cellIc('opts', String(k).padStart(3, '0') + ' ' + (W.OPTFR[k] || 'Option ' + k)), 'Standard', Array.isArray(v) ? v.join(', ') : v, 'Aucun'] })), { empty: scopeLevel ? 'Aucune option n’est définie au niveau de l’étendue : les clients reçoivent les options du serveur.' : 'Aucune option de serveur.' });
  }
  function optsDialog(s, scope) {
    const d = L.dhcp[s]; const o = scope ? d.scopes[scope].opts : d.sopts;
    dialog(scope ? 'Options d’étendue' : 'Options de serveur', '<p class="ws-muted">Options disponibles (Standard) : 003 Routeur, 006 Serveurs DNS, 015 Nom de domaine DNS.</p>' + field('003 Routeur (adresses séparées par des virgules) :', inp('r', (o[3] || []).join(', '))) + field('006 Serveurs DNS :', inp('dns', (o[6] || []).join(', '))) + field('015 Nom de domaine DNS :', inp('dom', o[15] || '')),
      (f) => commit(() => {
        const list = (x) => x.split(/[,; ]+/).map((y) => y.trim()).filter(Boolean);
        const r = list(f.r), dns = list(f.dns);
        for (const ip of r.concat(dns)) W.need(W.isIp(ip), 'Adresse IP non valide : ' + ip);
        const t = scope ? L.dhcp[s].scopes[scope].opts : L.dhcp[s].sopts;
        if (r.length) t[3] = r; else delete t[3];
        if (dns.length) t[6] = dns; else delete t[6];
        if (f.dom.trim()) t[15] = f.dom.trim(); else delete t[15];
        W.log(L, 'options', { host: s, scope: scope || null, ui: true });
      }, 'Options enregistrées sur ' + low(s) + '.aurora.local.'));
  }
  function newScopeDialog(s) {
    dialog('Assistant Nouvelle étendue', '<p class="ws-wiz">Nom · Plage d’adresses IP · Exclusions · Durée du bail · Options</p>' + field('Nom :', inp('name', '', { req: true })) + field('Description :', inp('desc', '')) +
      '<div class="ws-two">' + field('Adresse IP de début :', inp('st', '', { req: true })) + field('Adresse IP de fin :', inp('en', '', { req: true })) + '</div>' + field('Masque de sous-réseau :', inp('mask', '255.255.255.0')) +
      '<div class="ws-two">' + field('Exclusion : adresse de début', inp('xs', '')) + field('Exclusion : adresse de fin', inp('xe', '')) + '</div>' +
      '<div class="ws-three">' + field('Durée du bail : jours', inp('dd', '8', { type: 'number' })) + field('Heures', inp('hh', '0', { type: 'number' })) + field('Minutes', inp('mm', '0', { type: 'number' })) + '</div>' + field('Routeur (passerelle par défaut) :', inp('gw', '')) + chk('act', 'Activer cette étendue maintenant', true),
    (f) => commit(() => {
      for (const k of ['st', 'en', 'mask']) W.need(W.isIp(f[k]), 'Adresse IP non valide : ' + f[k]);
      const id = W.netOf(f.st, f.mask); W.need(W.netOf(f.en, f.mask) === id, 'Les adresses de début et de fin doivent appartenir au même sous-réseau.');
      W.need(W.ip2n(f.st) <= W.ip2n(f.en), 'L’adresse de début doit précéder l’adresse de fin.');
      W.need(!L.dhcp[s].scopes[id], 'L’étendue ' + id + ' existe déjà.');
      const lease = (Number(f.dd) || 0) * 86400 + (Number(f.hh) || 0) * 3600 + (Number(f.mm) || 0) * 60; W.need(lease > 0, 'Durée de bail non valide.');
      const sc = { id, name: f.name.trim(), start: f.st, end: f.en, mask: f.mask, lease, state: f.act ? 'Active' : 'Inactive', excl: [], res: [], opts: {}, desc: f.desc };
      if (f.xs && f.xe) { W.need(W.isIp(f.xs) && W.isIp(f.xe), 'Plage d’exclusion non valide.'); sc.excl.push([f.xs, f.xe]); }
      if (f.gw) { W.need(W.isIp(f.gw), 'Adresse de routeur non valide.'); sc.opts[3] = [f.gw]; }
      L.dhcp[s].scopes[id] = sc; W.log(L, 'scope', { host: s, id, ui: true });
      return id;
    }, (id) => 'Étendue [' + id + '] créée.'), { wide: true, okLabel: 'Terminer' });
  }
  function failoverDialog(s, id) {
    const others = dhcpSrv.filter((x) => x !== s);
    dialog('Configurer un basculement', '<p class="ws-wiz">Étendue : ' + esc(id) + '</p>' + field('Serveur partenaire :', sel('partner', others.map((x) => [x, low(x) + '.aurora.local']), others[0])) + field('Nom de la relation :', inp('name', low(s).replace('srv-', '').toUpperCase() + '-' + others[0].replace('SRV-', '') + '-' + (L.dhcp[s].scopes[id].name || id))) +
      field('Délai de transition maximal du client (MCLT), en minutes :', inp('mclt', '60', { type: 'number' })) +
      field('Mode :', sel('mode', [['HotStandby', 'Serveur de secours'], ['LoadBalance', 'Équilibrage de charge']], 'HotStandby')) +
      '<div class="ws-two">' + field('Rôle du serveur partenaire :', sel('role', [['Standby', 'En attente'], ['Active', 'Actif']], 'Standby')) + field('Adresses réservées pour le serveur de secours (%) :', inp('res', '5', { type: 'number' })) + '</div>' +
      field('Pourcentage d’équilibrage de charge (serveur local) :', inp('lb', '50', { type: 'number' })) +
      chk('auto', 'Intervalle de basculement d’état : activer', true) + field('Minutes :', inp('ssi', '60', { type: 'number' })) + chk('auth', 'Activer l’authentification des messages', true) + field('Secret partagé :', inp('secret', '', { type: 'password' })),
    (f) => commit(() => {
      const p = f.partner;
      W.need(W.dhcpLive(L, p), 'Le serveur partenaire ' + p + ' ne répond pas (service arrêté ou non autorisé).');
      W.need(!W.foFor(L, s, id), 'Cette étendue fait déjà partie d’une relation de basculement.');
      W.need(!L.dhcp[p].scopes[id], 'L’étendue existe déjà sur le serveur partenaire.');
      W.need(!f.auth || f.secret, 'Saisis le secret partagé.');
      const hot = f.mode === 'HotStandby';
      const fo = { name: f.name.trim(), partner: p, mode: f.mode, role: hot ? (f.role === 'Standby' ? 'Active' : 'Standby') : null, lb: hot ? null : Number(f.lb) || 50, reserve: hot ? Number(f.res) || 5 : 0, mclt: (Number(f.mclt) || 60) * 60, ssi: (Number(f.ssi) || 60) * 60, auto: !!f.auto, scopes: [id], state: 'Normal', since: null, secret: !!f.secret };
      L.dhcp[s].fo[fo.name] = fo;
      L.dhcp[p].fo[fo.name] = Object.assign(W.copy(fo), { partner: s, role: hot ? (fo.role === 'Active' ? 'Standby' : 'Active') : null });
      L.dhcp[p].scopes[id] = W.copy(L.dhcp[s].scopes[id]);
      W.log(L, 'failover', { host: s, name: fo.name, ui: true });
    }, 'Configuration du basculement terminée : la relation est créée et l’étendue répliquée sur le partenaire.'), { wide: true, okLabel: 'Terminer' });
  }
  function ipv4Props(s) {
    const d = L.dhcp[s].dns;
    dialog('Propriétés de IPv4', tabs('v4', [['dns', 'DNS'], ['adv', 'Avancé']], 'dns') + chk('en', 'Activer les mises à jour dynamiques DNS en fonction des paramètres ci-dessous :', d.dyn !== 'Never') +
      radio('dyn', 'OnClientRequest', 'Mettre à jour dynamiquement les enregistrements DNS A et PTR uniquement si demandé par les clients DHCP', d.dyn === 'OnClientRequest') +
      radio('dyn', 'Always', 'Toujours mettre à jour dynamiquement les enregistrements DNS A et PTR', d.dyn === 'Always') +
      chk('del', 'Ignorer les enregistrements A et PTR lorsque le bail est supprimé', d.del) +
      chk('older', 'Mettre à jour dynamiquement les enregistrements DNS pour les clients DHCP qui ne demandent pas de mises à jour', d.older) +
      chk('np', 'Protection de nom : activer la protection de nom', d.nameprot) +
      box('Avancé : informations d’identification de mise à jour dynamique DNS', '<div class="ws-three">' + field('Nom d’utilisateur :', inp('cu', L.dhcp[s].cred ? L.dhcp[s].cred.split('\\')[1] : '')) + field('Domaine :', inp('cd', 'AURORA')) + field('Mot de passe :', inp('cp', '', { type: 'password' })) + '</div>'),
    (f) => commit(() => {
      const t = L.dhcp[s].dns;
      t.dyn = f.en ? f.dyn || 'OnClientRequest' : 'Never'; t.del = !!f.del; t.older = !!f.older; t.nameprot = !!f.np;
      if (f.cu && f.cu.trim()) { const u = W.user(f.cu.trim()); W.need(u, 'Nom d’utilisateur ou mot de passe incorrect.'); W.need(f.cp, 'Saisis le mot de passe du compte.'); L.dhcp[s].cred = 'AURORA\\' + u; }
      W.log(L, 'dhcpdns', { host: s, ui: true });
    }, 'Paramètres DNS du serveur DHCP enregistrés.'), { wide: true });
  }
  function viewDhcp(p) {
    const s = p[1];
    if (!s) return { body: grid('dhcpsrv', [{ t: 'Contenu de DHCP' }, { t: 'État' }], dhcpSrv.map((h) => ({ key: h, open: 'dhcp/' + h, cells: [cellIc(W.dhcpLive(L, h) ? 'server' : 'serverOff', low(h) + '.aurora.local [' + W.hostInfo(h).ip + ']'), L.dhcp[h].svc !== 'Running' ? 'Service arrêté' : L.dhcp[h].auth ? 'Autorisé' : 'Non autorisé'] }))), actions: [['Gérer les serveurs autorisés…', () => info('Gérer les serveurs autorisés', grid('auth', [{ t: 'Nom' }, { t: 'Adresse IP' }], dhcpSrv.filter((h) => L.dhcp[h].auth).map((h) => ({ key: h, cells: [low(h) + '.aurora.local', W.hostInfo(h).ip] }))))]] };
    const d = L.dhcp[s];
    if (d.svc !== 'Running') return { body: '<p class="ws-note ws-err">' + icon('err') + 'Impossible de se connecter au serveur DHCP ' + esc(low(s)) + '.aurora.local : le service Serveur DHCP est arrêté. Démarre-le depuis le Gestionnaire de serveur ou avec Start-Service.</p>', actions: [] };
    if (!p[2] || p[2] === 'v4') return { body: kv([['Serveur :', esc(low(s) + '.aurora.local')], ['Autorisation :', d.auth ? icon('ok') + ' Autorisé dans Active Directory' : icon('err') + ' Non autorisé']]) + grid('scopes:' + s, [{ t: 'Contenu de IPv4' }, { t: 'État' }, { t: 'Description' }], Object.values(d.scopes).map((sc) => ({ key: sc.id, open: 'dhcp/' + s + '/s/' + sc.id, cells: [cellIc('scope', 'Étendue [' + sc.id + '] ' + sc.name), sc.state === 'Active' ? '** Active **' : '** Inactive **', sc.desc || ''] }))),
      actions: [['Nouvelle étendue…', () => newScopeDialog(s)], ['Propriétés…', () => ipv4Props(s)], [d.auth ? 'Annuler l’autorisation' : 'Autoriser', () => commit(() => { d.auth = !d.auth; }, d.auth ? 'Autorisation retirée.' : 'Serveur autorisé.')]] };
    if (p[2] === 'opts') return { body: optsTable('sopts:' + s, d.sopts, false) + '<p class="ws-note">' + icon('info') + 'Les options de serveur ne sont pas répliquées par le basculement DHCP : configure-les sur chaque partenaire.</p>', actions: [['Configurer les options…', () => optsDialog(s, null)]] };
    if (p[2] === 'filters') return { body: '<p class="ws-muted">Filtres d’autorisation et de refus par adresse MAC : désactivés.</p>', actions: [] };
    if (p[2] === 's') {
      const id = p[3], sc = d.scopes[id];
      if (!sc) return { body: '<p class="ws-muted">Cette étendue n’existe pas sur ' + esc(s) + '.</p>', actions: [] };
      const fo = W.foFor(L, s, id);
      const base = [['Configurer un basculement…', () => failoverDialog(s, id)]];
      if (fo) base.splice(0, 1, ['Répliquer l’étendue', () => commit(() => { W.need(W.dhcpLive(L, fo.partner), 'Le partenaire ' + fo.partner + ' est injoignable.'); L.dhcp[fo.partner].scopes[id] = W.copy(sc); W.log(L, 'foreplicate', { host: s, scopes: [id], ui: true }); }, 'L’étendue ' + id + ' a été répliquée sur ' + fo.partner + '.')], ['Supprimer le basculement', () => dialog('DHCP', '<p>Supprimer la relation ' + esc(fo.name) + ' ? L’étendue sera retirée du serveur partenaire.</p>', () => commit(() => { delete L.dhcp[s].fo[fo.name]; delete L.dhcp[fo.partner].fo[fo.name]; delete L.dhcp[fo.partner].scopes[id]; }, 'Relation supprimée.'), { okLabel: 'Oui' })]);
      base.push([sc.state === 'Active' ? 'Désactiver' : 'Activer', () => commit(() => { sc.state = sc.state === 'Active' ? 'Inactive' : 'Active'; }, 'État de l’étendue modifié.')]);
      if (!p[4]) {
        const total = W.ip2n(sc.end) - W.ip2n(sc.start) + 1 - sc.excl.reduce((a, [x, y]) => a + W.ip2n(y) - W.ip2n(x) + 1, 0);
        return { body: kv([['Étendue :', esc('[' + id + '] ' + sc.name)], ['Plage :', esc(sc.start + ' – ' + sc.end + ' (' + sc.mask + ')')], ['Durée du bail :', esc(leaseFr(sc.lease))], ['Adresses distribuables :', String(total)], ['Basculement :', fo ? esc(fo.name + ' · ' + (fo.mode === 'HotStandby' ? 'Serveur de secours' : 'Équilibrage de charge') + ' · ' + (fo.mode === 'HotStandby' ? 'rôle local ' + (fo.role === 'Active' ? 'Actif' : 'En attente') + ', réserve ' + fo.reserve + ' %' : fo.lb + ' / ' + (100 - fo.lb) + ' %') + ' · MCLT ' + leaseFr(fo.mclt) + ' · état : ' + (FOSTATEFR[fo.state] || fo.state)) : '<span class="ws-muted">non configuré</span>']]) + (fo && fo.state !== 'Normal' ? '<p class="ws-note ws-err">' + icon('err') + 'Basculement : ' + esc(FOSTATEFR[fo.state]) + '. Les modifications faites sur ce serveur ne sont pas transmises au partenaire tant que la relation n’est pas rétablie puis répliquée.</p>' : ''), actions: base };
      }
      if (p[4] === 'pool') return { body: grid('pool:' + id, [{ t: 'Adresse IP de début' }, { t: 'Adresse IP de fin' }, { t: 'Description' }], [{ key: 'r', cells: [cellIc('scope', sc.start), sc.end, 'Plage d’adresses pour la distribution'] }].concat(sc.excl.map(([a, b], i) => ({ key: 'x' + i, cells: [cellIc('err', a), b, 'Adresses IP exclues de la distribution'] })))), actions: [['Nouvelle plage d’exclusion…', () => dialog('Ajouter une exclusion', '<div class="ws-two">' + field('Adresse IP de début :', inp('a', '', { req: true })) + field('Adresse IP de fin :', inp('b', '')) + '</div>', (f) => commit(() => { const b = f.b || f.a; W.need(W.isIp(f.a) && W.isIp(b) && W.netOf(f.a, sc.mask) === id && W.netOf(b, sc.mask) === id, 'Plage hors de l’étendue.'); sc.excl.push([f.a, b]); }, 'Exclusion ajoutée.'), { okLabel: 'Ajouter' })]].concat(base) };
      if (p[4] === 'leases') { W.log(L, 'leases', { scope: id, ui: true }); return { body: grid('leases:' + id, [{ t: 'Adresse IP du client' }, { t: 'Nom' }, { t: 'Expiration du bail' }, { t: 'Type' }, { t: 'ID unique' }], W.leases(L, id).map((l) => ({ key: l.ip, cells: [cellIc('lease', l.ip), l.name, l.state === 'ActiveReservation' ? 'Réservation (active)' : W.fr(new Date(W.date(L).getTime() + sc.lease * 1000)), 'DHCP', low(l.mac).replace(/-/g, '')] })), { empty: 'Aucun bail : vérifie l’autorisation, l’état de l’étendue et le relais DHCP.' }), actions: base }; }
      if (p[4] === 'res') { const rid = 'res:' + id; const pk = sc.res.find((r) => r.ip === selOf(rid)); return { body: grid(rid, [{ t: 'Réservations' }, { t: 'Adresse MAC' }, { t: 'Description' }], sc.res.map((r) => ({ key: r.ip, cells: [cellIc('lease', '[' + r.ip + '] ' + r.name), r.mac, r.desc || ''] }))), actions: [['Nouvelle réservation…', () => dialog('Nouvelle réservation', field('Nom de réservation :', inp('n', '', { req: true })) + field('Adresse IP :', inp('ip', id.replace(/\.0$/, '.'), { req: true })) + field('Adresse MAC :', inp('mac', '', { req: true, ph: '2c-41-38-aa-60-01' })) + field('Description :', inp('desc', '')), (f) => commit(() => { const mac = low(f.mac.trim()).replace(/[:.]/g, '-'); W.need(/^([0-9a-f]{2}-){5}[0-9a-f]{2}$/.test(mac), 'Adresse MAC non valide.'); W.need(W.isIp(f.ip) && W.netOf(f.ip, sc.mask) === id, 'L’adresse n’appartient pas à l’étendue.'); W.need(!sc.res.some((r) => r.ip === f.ip || r.mac === mac), 'Adresse ou client déjà réservé.'); sc.res.push({ ip: f.ip, mac, name: f.n.trim(), desc: f.desc }); W.log(L, 'reservation', { host: s, ip: f.ip, ui: true }); }, 'Réservation ' + f.n + ' ajoutée.'), { okLabel: 'Ajouter' })]].concat(pk ? [['Supprimer « ' + pk.name + ' »', () => commit(() => { sc.res.splice(sc.res.indexOf(pk), 1); }, 'Réservation supprimée.')]] : [], base) }; }
      if (p[4] === 'opts') return { body: optsTable('scopts:' + id, sc.opts, true), actions: [['Configurer les options…', () => optsDialog(s, id)]].concat(base) };
    }
    return { body: '', actions: [] };
  }
  // ---------------------------------------------------------------- Gestion de stratégie de groupe
  function linkedGrid(som) {
    const id = 'lnk:' + som;
    return grid(id, [{ t: 'Ordre des liens' }, { t: 'Objet de stratégie de groupe' }, { t: 'Appliqué' }, { t: 'Lien activé' }, { t: 'État GPO' }, { t: 'Filtre WMI' }, { t: 'Modifié' }, { t: 'Domaine' }],
      W.linksOf(L, som).map((k) => { const g = L.gp.gpos[k.gpo] || {}; return { key: k.gpo, open: 'gp/gpo/' + enc(k.gpo), cells: [String(k.order), cellIc(!k.on ? 'linkoff' : k.enf ? 'linkenf' : 'link', k.gpo), k.enf ? 'Oui' : 'Non', k.on ? 'Oui' : 'Non', STATUSFR[g.status] || '', g.wmi || 'Aucun', (g.modified || '').split(' ')[0], 'aurora.local'] }; }),
      { empty: 'Aucun objet de stratégie de groupe n’est lié à ce conteneur.' });
  }
  function gpUpdateDialog(som) {
    const hosts = W.hostsUnder(som).filter((h) => W.HOSTS[h][2] !== 2);
    dialog('Forcer la mise à jour de la stratégie de groupe', '<p>Voulez-vous vraiment forcer une actualisation de la stratégie de groupe sur tous les ordinateurs dans « ' + esc(dnName(som)) + ' » et ses unités d’organisation enfants ? Cette opération met à jour la stratégie d’ordinateur et la stratégie utilisateur de chaque session ouverte.</p><p class="ws-muted">' + hosts.length + ' ordinateur(s) concerné(s).</p>', () => {
      const res = hosts.map((h) => { W.gpupdate(L, h, 'both', 'remote'); W.log(L, 'gpupdate', { host: h, now: true, ui: true }); return h; });
      W.touch(L); ctx.changed();
      dialog('Résultats de la mise à jour à distance de la stratégie de groupe', '<p>' + icon('ok') + ' Succès : ' + res.length + ' · Échec : 0</p>' + grid('gpur', [{ t: 'Nom de l’ordinateur' }, { t: 'Erreur' }, { t: 'ID de l’erreur' }], res.map((h) => ({ key: h, cells: [cellIc('computer', 'AURORA\\' + h), 'Aucune', '0'] }))), () => true, { noCancel: true });
    }, { okLabel: 'Oui' });
  }
  function linkExistingDialog(som) {
    const have = W.linksOf(L, som).map((k) => k.gpo);
    dialog('Sélectionner un objet GPO', field('Rechercher dans ce domaine : aurora.local', '') + sel('g', Object.keys(L.gp.gpos).filter((n) => !have.includes(n)).sort().map((n) => [n, n]), ''), (f) => commit(() => { W.need(f.g, 'Choisis un objet GPO.'); W.linkGpo(L, f.g, som); W.log(L, 'link', { gpo: f.g, som, ui: true }); }, 'Lien créé.'));
  }
  function newGpoDialog(som) {
    dialog('Nouvel objet GPO', field('Nom :', inp('n', 'Nouvel objet GPO', { req: true })) + field('Objet GPO Starter source :', sel('st', [['', '(aucun)']], '')), (f) => commit(() => {
      const n = f.n.trim(); W.need(n && !W.gpo(L, n), 'Un objet GPO portant ce nom existe déjà.');
      L.gp.gpos[n] = W.newGpo(n, { created: W.us(W.date(L)), modified: W.us(W.date(L)) });
      if (som) W.linkGpo(L, n, som);
      W.log(L, 'gpo', { name: n, ui: true });
    }, 'Objet GPO ' + f.n + ' créé' + (som ? ' et lié.' : '.')));
  }
  function inheritGrid(som) {
    const list = W.processing(L, W.chain(som)).slice().reverse();
    const seen = new Set();
    return grid('inh:' + som, [{ t: 'Priorité' }, { t: 'Objet de stratégie de groupe' }, { t: 'Emplacement' }, { t: 'État GPO' }, { t: 'Filtre WMI' }], list.filter((e) => { if (seen.has(e.k.gpo)) return false; seen.add(e.k.gpo); return e.k.on; }).map((e, i) => ({ key: e.k.gpo + i, open: 'gp/gpo/' + enc(e.k.gpo), cells: [String(i + 1), cellIc(e.k.enf ? 'linkenf' : 'link', e.k.gpo), dnName(e.som), STATUSFR[(L.gp.gpos[e.k.gpo] || {}).status] || '', (L.gp.gpos[e.k.gpo] || {}).wmi || 'Aucun'] })), { empty: 'Aucun objet GPO hérité.' });
  }
  function viewGp(p) {
    if (p[1] === 'som') {
      const som = dec(p[2]);
      const isDom = same(som, W.DN);
      const t = tabOf('som', 'linked');
      const id = 'lnk:' + som, pick = W.linksOf(L, som).find((k) => k.gpo === selOf(id));
      const body = tabs('som', [['linked', 'Objets de stratégie de groupe liés'], ['inh', 'Héritage de stratégie de groupe'], ['del', 'Délégation']], t) +
        (t === 'linked' ? linkedGrid(som) : t === 'inh' ? (L.gp.block[som] ? '<p class="ws-note">' + icon('block') + 'L’héritage est bloqué sur ce conteneur : seuls ses propres liens et les liens « Appliqué » des conteneurs parents s’appliquent.</p>' : '') + inheritGrid(som) : grid('dlg:' + som, [{ t: 'Nom' }, { t: 'Paramètre' }, { t: 'Hérité' }], [['Domain Admins', 'Lier les objets GPO', 'Non'], ['Enterprise Admins', 'Lier les objets GPO', 'Oui'], ['Système', 'Lier les objets GPO', 'Oui']].map((r, i) => ({ key: String(i), cells: [cellIc('group', r[0]), r[1], r[2]] }))));
      const acts = [['Créer un objet GPO dans ce domaine, et le lier ici…', () => newGpoDialog(som)], ['Lier un objet de stratégie de groupe existant…', () => linkExistingDialog(som)]];
      if (!isDom) acts.push([(L.gp.block[som] ? '✓ ' : '') + 'Bloquer l’héritage', () => commit(() => { if (L.gp.block[som]) delete L.gp.block[som]; else L.gp.block[som] = true; W.log(L, 'inherit', { som, ui: true }); }, L.gp.block[som] ? 'Blocage de l’héritage retiré.' : 'Héritage bloqué sur ce conteneur.')]);
      acts.push(['Mise à jour de la stratégie de groupe…', () => gpUpdateDialog(som)], ['Assistant Modélisation de stratégie de groupe…', () => modelDialog(som)]);
      const linkActs = pick ? [
        ['Modifier…', () => editor(pick.gpo)],
        [(pick.enf ? '✓ ' : '') + 'Appliqué', () => commit(() => { pick.enf = !pick.enf; W.log(L, 'link', { gpo: pick.gpo, som, ui: true }); }, 'Option « Appliqué » modifiée pour ' + pick.gpo + '.')],
        [(pick.on ? '✓ ' : '') + 'Lien activé', () => commit(() => { pick.on = !pick.on; W.log(L, 'link', { gpo: pick.gpo, som, ui: true }); }, 'Lien ' + (pick.on ? 'désactivé' : 'activé') + ' pour ' + pick.gpo + '.')],
        ['Monter', () => commit(() => { const list = W.linksOf(L, som); const i = list.indexOf(pick); if (i > 0) { list[i - 1].order++; pick.order--; } }, 'Ordre des liens modifié.')],
        ['Descendre', () => commit(() => { const list = W.linksOf(L, som); const i = list.indexOf(pick); if (i < list.length - 1) { list[i + 1].order--; pick.order++; } }, 'Ordre des liens modifié.')],
        ['Supprimer le lien', () => dialog('Gestion de stratégie de groupe', '<p>Voulez-vous supprimer ce lien ? L’objet GPO lui-même ne sera pas supprimé.</p>', () => commit(() => { W.unlink(L, pick.gpo, som); local.sel[id] = null; }, 'Lien supprimé.'), { okLabel: 'OK' })],
      ] : [];
      return { body, actions: acts, sel: pick ? ['Lien : ' + pick.gpo, linkActs] : null };
    }
    if (p[1] === 'gpos') {
      const id = 'gpos'; const pk = selOf(id);
      return { body: grid(id, [{ t: 'Nom' }, { t: 'État GPO' }, { t: 'Filtre WMI' }, { t: 'Modifié' }, { t: 'Propriétaire' }], Object.values(L.gp.gpos).map((g) => ({ key: g.name, open: 'gp/gpo/' + enc(g.name), cells: [cellIc('gpo', g.name), STATUSFR[g.status], g.wmi || 'Aucun', g.modified.split(' ')[0], g.owner] }))),
        actions: [['Nouveau…', () => newGpoDialog(null)], ['Sauvegarder tout…', () => dialog('Sauvegarde d’un objet de stratégie de groupe', field('Emplacement :', inp('path', 'C:\\Sauvegardes\\GPO', { req: true })) + field('Description :', inp('c', '')), (f) => commit(() => { L.gp.backups.push({ id: W.guid('bk' + L.clock), path: f.path, at: W.us(W.date(L)), all: true, count: Object.keys(L.gp.gpos).length, comment: f.c }); W.log(L, 'backup', { path: f.path, ui: true }); }, Object.keys(L.gp.gpos).length + ' objets GPO sauvegardés avec succès.'), { okLabel: 'Sauvegarder' })]].concat(pk ? [['Modifier « ' + pk + ' »…', () => editor(pk)]] : []) };
    }
    if (p[1] === 'gpo') {
      const g = W.gpo(L, dec(p[2]));
      if (!g) return { body: '<p class="ws-muted">Cet objet GPO n’existe plus.</p>', actions: [] };
      const t = tabOf('gpo', 'scope');
      let body = tabs('gpo', [['scope', 'Étendue'], ['details', 'Détails'], ['settings', 'Paramètres'], ['deleg', 'Délégation']], t);
      const actions = [['Modifier…', () => editor(g.name)], ['Enregistrer le rapport…', () => commit(() => { W.log(L, 'gporeport', { gpo: [g.name], ui: true }); }, 'Rapport enregistré dans C:\\Users\\adm-ql01\\Documents\\' + g.name + '.htm.')], ['Sauvegarder…', () => commit(() => { L.gp.backups.push({ id: W.guid('bk' + g.name + L.clock), path: 'C:\\Sauvegardes\\GPO', at: W.us(W.date(L)), all: false, count: 1 }); }, 'Objet GPO sauvegardé dans C:\\Sauvegardes\\GPO.')]];
      if (t === 'scope') {
        const sid = 'sf:' + g.name, pk = g.perms.find((x) => x.l === 'GpoApply' && x.t === selOf(sid));
        body += box('Liaisons', '<p class="ws-muted">Afficher les liaisons à cet emplacement : aurora.local</p>' + grid('gl:' + g.name, [{ t: 'Emplacement' }, { t: 'Appliqué' }, { t: 'Lien activé' }, { t: 'Chemin d’accès' }], L.gp.links.filter((k) => k.gpo === g.name).map((k) => ({ key: k.som, open: 'gp/som/' + enc(k.som), cells: [cellIc(same(k.som, W.DN) ? 'domain' : 'ou', dnName(k.som)), k.enf ? 'Oui' : 'Non', k.on ? 'Oui' : 'Non', k.som.replace(/,DC=aurora,DC=local$/, '').split(',').reverse().map((x) => x.replace(/^OU=/, '')).join('/').replace(/^DC=aurora$/, '') || 'aurora.local'] })), { empty: 'Cet objet GPO n’est lié à aucun conteneur.' })) +
          box('Filtrage de sécurité', '<p class="ws-muted">Les paramètres dans cet objet GPO s’appliquent uniquement aux groupes, utilisateurs et ordinateurs suivants :</p>' + grid(sid, [{ t: 'Nom' }], g.perms.filter((x) => x.l === 'GpoApply').map((x) => ({ key: x.t, cells: [cellIc(W.user(x.t) ? 'user' : W.host(x.t) ? 'computer' : 'group', trustee(x.t))] })), { empty: 'Aucun : l’objet GPO ne s’applique à personne.' }) + '<div class="ws-actrow">' + btn('Ajouter…', () => dialog('Sélectionnez l’utilisateur, l’ordinateur ou le groupe', field('Entrez le nom de l’objet à sélectionner :', inp('t', '', { req: true, ph: 'GG-Support, Domain Computers, Authenticated Users…' })), (f) => commit(() => { const tt = W.short(f.t.trim().replace(/^Utilisateurs authentifiés$/i, 'Authenticated Users').replace(/^Ordinateurs du domaine$/i, 'Domain Computers')); W.need(W.principalExists(L, tt), 'Nom introuvable : « ' + f.t + ' ».'); W.setPerm(L, g, tt, 'GpoApply', true); W.log(L, 'gpperm', { gpo: g.name, t: tt, ui: true }); }, 'Filtrage de sécurité mis à jour.'))) + btn('Supprimer', () => dialog('Gestion de stratégie de groupe', '<p>Voulez-vous supprimer ce privilège de délégation ?</p>' + (/Authenticated Users/i.test(pk.t) ? '<p class="ws-note ws-warn">' + icon('warn') + 'Si tu retires « Utilisateurs authentifiés », vérifie que les ordinateurs peuvent toujours lire cet objet GPO (onglet Délégation) : depuis MS16-072, les paramètres utilisateur sont lus avec le compte de l’ordinateur.</p>' : ''), () => commit(() => { W.setPerm(L, g, pk.t, 'None'); local.sel[sid] = null; W.log(L, 'gpperm', { gpo: g.name, ui: true }); }, 'Entrée supprimée du filtrage de sécurité.'), { okLabel: 'OK' }), { disabled: !pk }) + '</div>') +
          box('Filtrage WMI', '<p class="ws-muted">Cet objet GPO est lié au filtre WMI suivant :</p><form class="ws-inline" data-form="' + fn((f) => commit(() => { g.wmi = f.w || null; g.modified = W.us(W.date(L)); W.log(L, 'wmilink', { gpo: g.name, w: g.wmi, ui: true }); }, f.w ? 'Filtre WMI « ' + f.w + ' » lié à ' + g.name + '.' : 'Plus aucun filtre WMI sur ' + g.name + '.')) + '">' + sel('w', [['', '<aucun>']].concat(Object.keys(L.gp.wmi).map((n) => [n, n])), g.wmi || '') + '<button type="submit" class="ws-btn">Appliquer</button>' + (g.wmi ? link('Ouvrir', 'gp/wmi/' + enc(g.wmi)) : '') + '</form>');
      } else if (t === 'details') {
        body += '<form data-form="' + fn((f) => commit(() => { g.status = f.st; g.comment = f.c; g.modified = W.us(W.date(L)); W.log(L, 'gpostatus', { gpo: g.name, st: f.st, ui: true }); }, 'Détails de ' + g.name + ' enregistrés.')) + '">' + kv([['Domaine :', 'aurora.local'], ['Propriétaire :', esc(g.owner)], ['Créé :', esc(g.created)], ['Modifié :', esc(g.modified)], ['Version de l’utilisateur :', esc(g.ver.u + ' (AD), ' + g.ver.u + ' (SYSVOL)')], ['Version de l’ordinateur :', esc(g.ver.c + ' (AD), ' + g.ver.c + ' (SYSVOL)')], ['ID unique :', esc('{' + g.id + '}')]]) + field('État GPO :', sel('st', Object.entries(STATUSFR), g.status)) + field('Commentaire :', inp('c', g.comment)) + '<div class="ws-actrow"><button type="submit" class="ws-btn ws-btn-p">Appliquer</button></div></form>';
      } else if (t === 'settings') body += report(g);
      else {
        const did = 'dl:' + g.name, pk = g.perms.find((x) => x.t === selOf(did));
        body += grid(did, [{ t: 'Groupes et utilisateurs' }, { t: 'Autorisations autorisées' }, { t: 'Hérité' }], g.perms.map((x) => ({ key: x.t, cells: [cellIc(W.user(x.t) ? 'user' : 'group', trustee(x.t)), PERMFR[x.l] || x.l, 'Non'] }))) + '<div class="ws-actrow">' + btn('Ajouter…', () => dialog('Ajouter un groupe ou un utilisateur', field('Nom du groupe ou de l’utilisateur :', inp('t', '', { req: true, ph: 'Authenticated Users, Domain Computers…' })) + field('Autorisations :', sel('l', [['GpoRead', 'Lire'], ['GpoEdit', 'Modifier les paramètres'], ['GpoEditDeleteModifySecurity', 'Modifier les paramètres, supprimer, modifier la sécurité']], 'GpoRead')), (f) => commit(() => { const tt = W.short(f.t.trim().replace(/^Utilisateurs authentifiés$/i, 'Authenticated Users').replace(/^Ordinateurs du domaine$/i, 'Domain Computers')); W.need(W.principalExists(L, tt), 'Nom introuvable : « ' + f.t + ' ».'); const ex = g.perms.find((x) => same(W.short(x.t), tt)); if (ex && ex.l === 'GpoApply' && f.l === 'GpoRead') return; W.setPerm(L, g, tt, f.l, true); W.log(L, 'gpperm', { gpo: g.name, t: tt, ui: true }); }, 'Délégation mise à jour.'))) + btn('Supprimer', () => commit(() => { W.need(!/^(Domain Admins|Enterprise Admins|SYSTEM|ENTERPRISE DOMAIN CONTROLLERS)$/.test(pk.t), 'Les autorisations des administrateurs et du système ne se retirent pas dans ce labo.'); W.setPerm(L, g, pk.t, 'None'); local.sel[did] = null; }, 'Autorisation supprimée.'), { disabled: !pk }) + btn('Avancé…', () => info('Paramètres de sécurité pour ' + g.name, grid('adv:' + g.name, [{ t: 'Groupe ou utilisateur' }, { t: 'Lecture' }, { t: 'Appliquer la stratégie de groupe' }, { t: 'Écriture' }], g.perms.map((x) => ({ key: x.t, cells: [trustee(x.t), x.l !== 'None' ? 'Autoriser' : '', x.l === 'GpoApply' ? 'Autoriser' : '', /Edit/.test(x.l) ? 'Autoriser' : ''] }))))) + '</div>';
      }
      return { body, actions };
    }
    if (p[1] === 'wmi' && !p[2]) return { body: grid('wmis', [{ t: 'Nom' }, { t: 'Description' }, { t: 'Auteur' }], Object.values(L.gp.wmi).map((w) => ({ key: w.name, open: 'gp/wmi/' + enc(w.name), cells: [cellIc('wmi', w.name), w.desc, w.author] }))), actions: [['Nouveau…', () => dialog('Nouveau filtre WMI', field('Nom :', inp('n', '', { req: true })) + field('Description :', inp('d', '')) + field('Requête (espace de noms root\\CIMv2) :', '<textarea class="ws-in" name="q" rows="3">SELECT * FROM Win32_OperatingSystem WHERE </textarea>'), (f) => commit(() => { W.need(f.n.trim() && !L.gp.wmi[f.n.trim()], 'Nom vide ou déjà utilisé.'); const r = W.wql(f.q, 'PC-LEA'); W.need(r.ok, 'La requête n’est pas valide : ' + (r.err || '')); L.gp.wmi[f.n.trim()] = { name: f.n.trim(), desc: f.d, q: f.q.trim(), author: 'adm-ql01@aurora.local' }; }, 'Filtre WMI créé.'), { okLabel: 'Enregistrer' })]] };
    if (p[1] === 'wmi') {
      const w = L.gp.wmi[dec(p[2])];
      if (!w) return { body: '', actions: [] };
      const used = Object.values(L.gp.gpos).filter((g) => g.wmi === w.name);
      const test = ['PC-LEA', 'PC-STADE07', 'CAISSE-01', 'PC-TEST', 'SRV-FICHIERS01', 'SRV-AD01'].map((h) => { const r = W.wql(w.q, h); return { key: h, cells: [cellIc('computer', h), W.hostInfo(h).caption.replace('Microsoft ', ''), W.hostInfo(h).version + ' · type ' + W.hostInfo(h).pt, r.ok ? (r.v ? { h: icon('ok') + 'Vrai', v: 'Vrai' } : { h: icon('err') + 'Faux', v: 'Faux' }) : 'Erreur'] }; });
      return { body: kv([['Nom :', esc(w.name)], ['Description :', esc(w.desc)], ['Auteur :', esc(w.author)]]) + box('Requêtes', grid('wq:' + w.name, [{ t: 'Espace de noms' }, { t: 'Requête' }], [{ key: 'q', cells: ['root\\CIMv2', { h: '<code>' + esc(w.q) + '</code>', v: w.q }] }])) + box('Objets GPO qui utilisent ce filtre WMI', grid('wu:' + w.name, [{ t: 'Objet GPO' }, { t: 'Domaine' }], used.map((g) => ({ key: g.name, open: 'gp/gpo/' + enc(g.name), cells: [cellIc('gpo', g.name), 'aurora.local'] })), { empty: 'Aucun objet GPO n’utilise ce filtre.' })) + box('Évaluation sur les machines d’Aurora (aide du labo)', grid('wt:' + w.name, [{ t: 'Ordinateur' }, { t: 'Système' }, { t: 'Version · ProductType' }, { t: 'Résultat' }], test)),
        actions: [['Modifier la requête…', () => dialog('Requête WMI', field('Espace de noms :', inp('ns', 'root\\CIMv2', { ro: true })) + field('Requête :', '<textarea class="ws-in" name="q" rows="3">' + esc(w.q) + '</textarea>'), (f) => commit(() => { const r = W.wql(f.q, 'PC-LEA'); W.need(r.ok, 'La requête n’est pas valide : ' + (r.err || '')); w.q = f.q.trim(); W.log(L, 'wmi', { name: w.name, ui: true }); }, 'Requête enregistrée.'), { okLabel: 'Enregistrer' })]] };
    }
    if (p[1] === 'results') {
      const done = L.ui.rsopView;
      return { body: '<p>Les résultats de stratégie de groupe lisent ce qu’un ordinateur a <b>réellement appliqué</b> lors de sa dernière actualisation (mode journalisation).</p>' + (done ? rsopView(done.h, done.u) : '<p class="ws-muted">Lance l’assistant pour choisir un ordinateur et un utilisateur.</p>'), actions: [['Assistant Résultats de stratégie de groupe…', resultsDialog]] };
    }
    if (p[1] === 'model') {
      const m = L.ui.modelView;
      return { body: '<p>La modélisation simule l’application des stratégies à partir de l’état <b>actuel</b> de l’annuaire, sans interroger les machines : utile pour prévoir l’effet d’un changement.</p>' + (m ? modelView(m) : '<p class="ws-muted">Lance l’assistant de modélisation.</p>'), actions: [['Assistant Modélisation de stratégie de groupe…', () => modelDialog(null)]] };
    }
    if (p[1] === 'forest' || p[1] === 'dom' || !p[1]) return { body: kv([['Forêt :', 'aurora.local'], ['Niveau fonctionnel :', 'Windows Server 2016'], ['Contrôleurs :', 'SRV-AD01 (émulateur PDC), SRV-AD02'], ['Magasin central ADMX :', L.gp.store ? icon('ok') + ' \\\\aurora.local\\SYSVOL\\aurora.local\\Policies\\PolicyDefinitions' : icon('warn') + ' absent : chaque console lit les modèles de son poste']]), actions: [] };
    return { body: '<p class="ws-muted">Aucun élément.</p>', actions: [] };
  }
  function resultsDialog() {
    const comps = Object.keys(W.HOSTS);
    dialog('Assistant Résultats de stratégie de groupe', '<p class="ws-wiz">Sélection de l’ordinateur · Sélection de l’utilisateur · Résumé</p>' + field('Ordinateur :', sel('h', comps.map((h) => [h, 'AURORA\\' + h]), 'PC-LEA')) + field('Utilisateur (session ouverte sur cet ordinateur) :', sel('u', [['', 'Ne pas afficher les paramètres utilisateur']].concat(Object.keys(W.HOSTS).filter((h) => W.HOSTS[h][6]).map((h) => [W.HOSTS[h][6], 'AURORA\\' + W.HOSTS[h][6] + ' (' + h + ')'])), 'lea')),
      (f) => {
        const ap = L.applied[f.h];
        if (f.u && (!ap || !ap.u || ap.u.user !== f.u)) { say('L’utilisateur AURORA\\' + f.u + ' n’a pas ouvert de session sur ' + f.h + ' : aucune donnée de résultat.', 'err'); paint(); return; }
        L.ui.rsopView = { h: f.h, u: f.u || null };
        W.log(L, 'rsop', { host: f.h, user: f.u || null, how: 'gpmc' });
        W.touch(L); ctx.changed(); say('Résultats de stratégie de groupe : ' + (f.u ? f.u + ' sur ' : '') + f.h + '.', 'ok'); paint();
      }, { okLabel: 'Terminer' });
  }
  function resSection(title, res) {
    return box(title, '<h5 class="ws-h5">Objets de stratégie de groupe appliqués</h5>' + grid('ra:' + title, [{ t: 'Nom' }, { t: 'Lien' }], res.applied.slice().reverse().map((a) => ({ key: a.n, cells: [cellIc('gpo', a.n), dnName(a.som)] })), { empty: 'Aucun.' }) +
      '<h5 class="ws-h5">Objets de stratégie de groupe refusés</h5>' + grid('rd:' + title, [{ t: 'Nom' }, { t: 'Lien' }, { t: 'Raison du refus' }], res.denied.map((a) => ({ key: a.n, cls: /Security|WMI/.test(a.why) ? 'ws-bad' : '', cells: [cellIc('gpo', a.n), a.som === 'Local' ? 'Local' : dnName(a.som), WHYFR[a.why] || a.why] })), { empty: 'Aucun.' }));
  }
  function settingsList(set) {
    const rows = Object.values(set).map((x) => { const a = W.admxFor(x.key, x.val); return { key: x.key + x.val, cells: [x.key === 'drive' ? 'Mappage de lecteur ' + x.val + ': → ' + x.value : a ? a.name : x.key + '\\' + x.val, x.key === 'drive' ? 'Créé' : String(x.value), x.gpo] }; });
    return grid('set' + Object.keys(set).length + rows.length, [{ t: 'Paramètre' }, { t: 'Valeur' }, { t: 'Objet GPO gagnant' }], rows, { empty: 'Aucun paramètre.' });
  }
  function rsopView(h, u) {
    const ap = L.applied[h];
    if (!ap) return '';
    return '<div class="ws-report"><h4>' + icon('rsop') + (u ? 'AURORA\\' + esc(u) + ' sur ' : '') + 'AURORA\\' + esc(h) + '</h4><p class="ws-muted">Données collectées le ' + esc(W.fr(W.date(L))) + ' · dernière application : ' + esc(W.fr(W.date(L, L.clock - (ap.at || 0)))) + '</p>' +
      resSection('Configuration ordinateur', ap.c) + box('Paramètres de l’ordinateur', settingsList(ap.c.set || {})) + (u && ap.u ? (ap.u.loopback ? '<p class="ws-note">' + icon('info') + 'Mode de bouclage : ' + (ap.u.loopback === 2 ? 'Remplacer' : 'Fusionner') + '</p>' : '') + resSection('Configuration utilisateur', ap.u) + box('Paramètres de l’utilisateur', settingsList(ap.u.set || {})) : '') + '</div>';
  }
  function modelDialog(som) {
    dialog('Assistant Modélisation de stratégie de groupe', '<p class="ws-wiz">Contrôleur de domaine · Sélection des utilisateurs et des ordinateurs · Résumé</p>' + field('Ordinateur :', sel('h', Object.keys(W.HOSTS).map((h) => [h, 'AURORA\\' + h]), som ? (W.hostsUnder(som)[0] || 'PC-LEA') : 'PC-LEA')) + field('Utilisateur :', sel('u', [['', '(aucun)']].concat(Object.keys(W.USERS).map((u) => [u, 'AURORA\\' + u])), 'lea')),
      (f) => { L.ui.modelView = { h: f.h, u: f.u || null }; W.log(L, 'model', { host: f.h }); go('gp/model'); }, { okLabel: 'Terminer' });
  }
  function modelView(m) {
    const r = W.rsop(L, m.h, m.u);
    return '<div class="ws-report"><h4>' + icon('model') + 'Modélisation : ' + (m.u ? 'AURORA\\' + esc(m.u) + ' sur ' : '') + 'AURORA\\' + esc(m.h) + '</h4>' + resSection('Configuration ordinateur (simulée)', r.c) + (r.u ? resSection('Configuration utilisateur (simulée)', r.u) : '') + '<p class="ws-note">' + icon('info') + 'La modélisation suppose un jeton à jour : un ordinateur qui n’a pas redémarré peut encore porter ses anciens groupes.</p></div>';
  }
  function report(g) {
    const sec = (title, list) => box(title, list.length ? '<table class="ws-rep">' + list.map(([a, b]) => '<tr><th>' + esc(a) + '</th><td>' + esc(b) + '</td></tr>').join('') + '</table>' : '<p class="ws-muted">Aucun paramètre défini.</p>');
    const rows = (side) => g.reg.filter((r) => r.side === side).map((r) => { const a = W.admxFor(r.key, r.val); return [a ? a.path.join(' / ') + ' / ' + a.name : r.key + '\\' + r.val, a ? W.admxState(g, a).state + (a.opts ? ' (' + (a.opts.values.find((v) => String(v[0]) === String(r.value)) || [0, r.value])[1] + ')' : '') : String(r.value)]; });
    return '<div class="ws-report"><h4>' + icon('gpo') + esc(g.name) + '</h4><p class="ws-muted">Données collectées le ' + esc(W.fr(W.date(L))) + '</p>' +
      sec('Configuration ordinateur (' + (W.sideOff(g, 'c') ? 'désactivée' : 'activée') + ')', g.sec.map((s) => [s[0] + ' / ' + s[1], s[2]]).concat(rows('c'))) +
      sec('Configuration utilisateur (' + (W.sideOff(g, 'u') ? 'désactivée' : 'activée') + ')', rows('u').concat(g.prefs.map((p) => ['Préférences / Paramètres Windows / Mappages de lecteurs / ' + p.letter + ':', p.action + ' · ' + p.path + ' · « ' + p.label + ' »']))) + '</div>';
  }
  // --- Éditeur de gestion des stratégies de groupe
  function editor(name) {
    L.ui.ed = { gpo: name, node: 'c' };
    paint();
  }
  function edTree(g) {
    const cats = (side) => { const m = {}; for (const a of W.ADMX.filter((x) => x.side === side)) { let cur = ''; for (const seg of a.path) { const k = cur ? cur + '/' + seg : seg; m[side + ':' + k] = { side, path: k, l: seg, depth: k.split('/').length }; cur = k; } } return Object.values(m).sort((a, b) => a.path.localeCompare(b.path, 'fr')); };
    const node = (k, l, depth, ic) => '<li><button type="button" class="ws-ednode' + (L.ui.ed.node === k ? ' is-sel' : '') + '" style="--d:' + depth + '" data-do="ednode" data-val="' + esc(k) + '">' + icon(ic) + '<span>' + esc(l) + '</span></button></li>';
    const admxLabel = L.gp.store ? 'Modèles d’administration : définitions de stratégies (fichiers ADMX) récupérées à partir du magasin central.' : 'Modèles d’administration : définitions de stratégies (fichiers ADMX) récupérées à partir de l’ordinateur local.';
    let h = '<ul class="ws-edtree" role="tree" aria-label="Arborescence de l’éditeur">' + node('root', 'Stratégie ' + g.name + ' [SRV-AD01.aurora.local]', 0, 'gpo');
    for (const side of ['c', 'u']) {
      h += node(side, side === 'c' ? 'Configuration ordinateur' : 'Configuration utilisateur', 1, side === 'c' ? 'computer' : 'user') + node(side + ':pol', 'Stratégies', 2, 'folder') + node(side + ':sw', 'Paramètres du logiciel', 3, 'folder') + node(side + ':win', 'Paramètres Windows', 3, 'folder') + node(side + ':adm', admxLabel.split(' :')[0], 3, 'folder');
      for (const c of cats(side)) h += node(side + ':' + c.path, c.l, 3 + c.depth, 'folder');
      h += node(side + ':pref', 'Préférences', 2, 'folder');
      if (side === 'u') h += node('u:drive', 'Mappages de lecteurs', 4, 'drive');
    }
    return h + '</ul>';
  }
  function edPane(g) {
    const n = L.ui.ed.node;
    const side = n[0];
    if (n === 'root' || n === 'c' || n === 'u' || /:(pol|sw|win|pref)$/.test(n)) return '<p class="ws-muted">Sélectionne un élément pour afficher sa description. Les modèles d’administration se trouvent sous « Stratégies ». ' + (L.gp.store ? 'Les définitions ADMX proviennent du magasin central.' : 'Sans magasin central, chaque administrateur édite avec les modèles installés sur son propre poste : versions et langues peuvent diverger.') + '</p>';
    if (n === 'u:drive') return grid('drv:' + g.name, [{ t: 'Nom' }, { t: 'Ordre' }, { t: 'Action' }, { t: 'Chemin d’accès' }, { t: 'Reconnecter' }], g.prefs.map((p, i) => ({ key: p.letter, cells: [cellIc('drive', p.letter + ':'), String(i + 1), p.action, p.path, p.reconnect ? 'Oui' : 'Non'] })), { empty: 'Il n’y a aucun élément à afficher dans cet affichage.' }) + '<div class="ws-actrow">' + btn('Nouveau lecteur mappé…', () => dialog('Propriétés de Nouveau lecteur mappé', field('Action :', sel('a', [['Mettre à jour', 'Mettre à jour'], ['Créer', 'Créer'], ['Remplacer', 'Remplacer']], 'Mettre à jour')) + field('Emplacement :', inp('p', '\\\\aurora.local\\Partages\\Commun', { req: true })) + field('Nommer :', inp('l', 'Commun')) + field('Lettre de lecteur :', sel('d', 'GHIJKLMNOPQRSTUVWXYZ'.split('').map((x) => [x, x + ':']), 'S')) + chk('r', 'Reconnecter', true), (f) => commit(() => { const ex = g.prefs.find((x) => x.letter === f.d); const v = { kind: 'drive', letter: f.d, path: f.p.trim(), label: f.l.trim(), action: f.a, reconnect: !!f.r }; if (ex) Object.assign(ex, v); else g.prefs.push(v); W.bump(L, g, 'u'); }, 'Mappage de lecteur ' + f.d + ': enregistré.'))) + '</div>';
    if (/:adm$/.test(n)) return '<p class="ws-muted">Ouvre une catégorie pour voir ses paramètres.</p>';
    const path = n.slice(2);
    const list = W.ADMX.filter((a) => a.side === side && a.path.join('/') === path);
    return '<p class="ws-muted">' + esc(path.split('/').pop()) + '</p>' + grid('adm:' + g.name + ':' + n, [{ t: 'Paramètre' }, { t: 'État' }, { t: 'Commentaire' }], list.map((a) => ({ key: a.id, open: '#admx:' + a.id, cells: [cellIc('setting', a.name), W.admxState(g, a).state, 'Non'] })), { empty: 'Aucun paramètre dans cette catégorie.' }) + '<p class="ws-muted">Double-clique (ou Entrée) sur un paramètre pour le modifier.</p>';
  }
  function admxDialog(g, a) {
    const st = W.admxState(g, a);
    dlg = null;
    dialog(a.name, '<div class="ws-admx"><div>' + radio('st', 'Non configuré', 'Non configuré', st.state === 'Non configuré') + radio('st', 'Activé', 'Activé', st.state === 'Activé') + radio('st', 'Désactivé', 'Désactivé', st.state === 'Désactivé') + '</div><div>' + field('Commentaire :', '<textarea class="ws-in" rows="2" name="cm"></textarea>') + field('Pris en charge sur :', '<span class="ws-muted">Au minimum Windows Server 2012, Windows 8 ou Windows RT</span>') + '</div></div>' +
      '<div class="ws-two">' + box('Options :', a.opts ? field(a.opts.label + ' :', sel('v', a.opts.values.map((x) => [x[0], x[1]]), st.value != null && st.state === 'Activé' ? st.value : a.on)) : '<p class="ws-muted">Aucune option.</p>') + box('Aide :', '<p>' + esc(a.help) + '</p><p class="ws-muted">Registre : ' + esc(a.key + '\\' + a.val) + '</p>') + '</div>',
    (f) => commit(() => { const v = a.opts ? (typeof a.on === 'number' ? Number(f.v) : f.v) : null; W.setAdmx(L, g, a, f.st, v); W.log(L, 'gpreg', { gpo: g.name, key: a.key, val: a.val, ui: true }); }, '« ' + a.name + ' » : ' + f.st + '.'), { wide: true });
  }
  function edFrame(g) {
    return '<div class="ws-ed" role="dialog" aria-modal="true" aria-label="Éditeur de gestion des stratégies de groupe"><div class="ws-cap">' + icon('gpo') + '<span>Éditeur de gestion des stratégies de groupe</span><button type="button" class="ws-x" data-do="edclose" aria-label="Fermer l’éditeur">✕</button></div><div class="ws-menubar"><span>Fichier</span><span>Action</span><span>Affichage</span><span>?</span></div><div class="ws-edbody"><nav>' + edTree(g) + '</nav><section>' + edPane(g) + '</section></div><div class="ws-status"><span>' + esc(g.name) + '</span><span>Version de l’ordinateur ' + g.ver.c + ' · utilisateur ' + g.ver.u + '</span></div></div>';
  }
  // ---------------------------------------------------------------- serveur de fichiers
  const PERM3 = [['F', 'Contrôle total', 255], ['M', 'Modification', W.MASK.M], ['RX', 'Lecture et exécution', 3], ['R', 'Lecture', 1], ['W', 'Écriture', W.MASK.W]];
  function viewFs(p) {
    const s = p[1];
    if (!s) return { body: grid('fssrv', [{ t: 'Serveur' }, { t: 'Site' }, { t: 'Partages' }], ['SRV-FICHIERS01', 'SRV-FICHIERS02'].map((h) => ({ key: h, open: 'fs/' + h, cells: [cellIc('server', h), W.siteOf(h), String(Object.keys(L.fs[h].shares).length)] }))), actions: [] };
    const fs = L.fs[s];
    if (!p[2]) return { body: kv(Object.entries(fs.vols).map(([v, x]) => [v, esc(sizeFr(x.size - x.used) + ' libres sur ' + sizeFr(x.size))])), actions: [] };
    if (p[2] === 'shares') {
      const id = 'sh:' + s, pk = selOf(id);
      return { body: grid(id, [{ t: 'Nom du partage' }, { t: 'Chemin d’accès du dossier' }, { t: 'Type' }, { t: 'Nombre de connexions client' }, { t: 'Description' }], [['ADMIN$', 'C:\\Windows', 'Administration à distance'], ['C$', 'C:\\', 'Partage par défaut'], ['D$', 'D:\\', 'Partage par défaut'], ['IPC$', '', 'IPC distant']].map((x) => ({ key: x[0], cells: [cellIc('share', x[0]), x[1], 'Windows', '0', x[2]] })).concat(Object.entries(fs.shares).map(([n, x]) => ({ key: n, open: 'fs/' + s + '/sh/' + enc(n), cells: [cellIc('share', n), x.path, 'Windows', n === 'Commun' ? '23' : n === 'Compta' ? '4' : '0', x.desc] })))),
        actions: [['Nouveau partage…', () => dialog('Assistant Création d’un dossier partagé', field('Chemin d’accès du dossier :', inp('p', 'D:\\Partages\\', { req: true })) + field('Nom du partage :', inp('n', '', { req: true })) + field('Description :', inp('d', '')) + box('Autorisations du dossier partagé', radio('a', 'r', 'Tous les utilisateurs ont un accès en lecture seule', true) + radio('a', 'c', 'Les utilisateurs authentifiés peuvent modifier', false) + radio('a', 'f', 'Tout le monde : contrôle total (NTFS filtre)', false)), (f) => commit(() => { const k = W.dirKey(fs, f.p); W.need(k, 'Le chemin d’accès n’existe pas.'); W.need(f.n.trim() && !W.shareKey(L, s, f.n.trim()), 'Nom de partage vide ou déjà utilisé.'); fs.shares[f.n.trim()] = { path: k, desc: f.d, abe: false, cache: 'Manual', acc: f.a === 'r' ? [{ a: 'Everyone', r: 'Read' }] : f.a === 'c' ? [{ a: 'Authenticated Users', r: 'Change' }] : [{ a: 'Everyone', r: 'Full' }] }; W.log(L, 'share', { host: s, ui: true }); }, 'Partage ' + f.n + ' créé.'), { okLabel: 'Terminer' })]].concat(pk && fs.shares[pk] ? [['Propriétés de « ' + pk + ' »', () => go('fs/' + s + '/sh/' + enc(pk))], ['Arrêter le partage', () => dialog('Dossiers partagés', '<p>Voulez-vous vraiment arrêter le partage de ' + esc(pk) + ' ?</p>', () => commit(() => { delete fs.shares[pk]; local.sel[id] = null; }, 'Partage arrêté.'), { okLabel: 'Oui' })]] : []) };
    }
    if (p[2] === 'sh') {
      const n = dec(p[3]), x = fs.shares[n];
      if (!x) return { body: '', actions: [] };
      const t = tabOf('sh', 'perm');
      const aid = 'sa:' + s + n, pk = x.acc.find((a) => a.a === selOf(aid));
      let body = tabs('sh', [['gen', 'Général'], ['perm', 'Autorisations du partage'], ['sec', 'Sécurité']], t);
      if (t === 'gen') body += kv([['Nom du partage :', esc(n)], ['Chemin d’accès :', esc(x.path)], ['Description :', esc(x.desc)], ['Paramètres hors connexion :', esc(x.cache === 'None' ? 'Aucun fichier ni programme n’est disponible hors connexion' : 'Seuls les fichiers et les programmes spécifiés par les utilisateurs sont disponibles hors connexion')], ['Énumération basée sur l’accès :', x.abe ? 'Activée' : 'Désactivée <span class="ws-muted">(se règle dans le Gestionnaire de serveur, propriétés du partage &gt; Paramètres)</span>']]);
      else if (t === 'perm') body += grid(aid, [{ t: 'Noms de groupes ou d’utilisateurs' }, { t: 'Contrôle total' }, { t: 'Modifier' }, { t: 'Lecture' }], x.acc.map((a) => ({ key: a.a, cells: [cellIc('group', trustee(a.a)), a.r === 'Full' ? (a.deny ? 'Refuser' : 'Autoriser') : '', ['Full', 'Change'].includes(a.r) ? (a.deny ? 'Refuser' : 'Autoriser') : '', (a.deny ? 'Refuser' : 'Autoriser')] }))) + '<div class="ws-actrow">' + btn('Ajouter…', () => dialog('Sélectionnez des utilisateurs ou des groupes', field('Nom :', inp('t', '', { req: true, ph: 'Authenticated Users, GG-Compta…' })) + field('Autorisation :', sel('r', [['Read', 'Lecture'], ['Change', 'Modifier (+ lecture)'], ['Full', 'Contrôle total']], 'Change')), (f) => commit(() => { const tt = W.short(f.t.trim().replace(/^Utilisateurs authentifiés$/i, 'Authenticated Users').replace(/^Tout le monde$/i, 'Everyone')); W.need(W.principalExists(L, tt), 'Nom introuvable.'); x.acc = x.acc.filter((a) => !same(a.a, tt)); x.acc.push({ a: tt, r: f.r }); W.log(L, 'shareacc', { host: s, ui: true }); }, 'Autorisations du partage mises à jour.'))) + btn('Supprimer', () => commit(() => { x.acc.splice(x.acc.indexOf(pk), 1); local.sel[aid] = null; W.log(L, 'shareacc', { host: s, ui: true }); }, 'Entrée supprimée.'), { disabled: !pk }) + '</div>';
      else body += '<p>' + link('Ouvrir la sécurité NTFS de ' + x.path, 'fs/' + s + '/dir/' + enc(x.path), 'shield') + '</p>';
      return { body, actions: [], title: 'Propriétés de ' + n };
    }
    if (p[2] === 'dirs') return { body: grid('dirs:' + s, [{ t: 'Dossier' }, { t: 'Héritage' }, { t: 'Propriétaire' }], Object.keys(fs.dirs).filter((k) => /^D:\\Partages/.test(k)).sort().map((k) => ({ key: k, open: 'fs/' + s + '/dir/' + enc(k), cells: [cellIc('folder', k), fs.dirs[k].prot ? 'Désactivé' : 'Activé', fs.dirs[k].owner] }))), actions: [] };
    if (p[2] === 'dir') {
      const k = W.dirKey(fs, dec(p[3])); if (!k) return { body: '', actions: [] };
      const d = fs.dirs[k], list = W.acl(fs, k);
      const t = tabOf('dir', 'perm');
      const aid = 'acl:' + s + k, pkI = Number(selOf(aid)), pk = !isNaN(pkI) ? list[pkI] : null;
      let body = '<p>Nom : <b>' + esc(k) + '</b> · Propriétaire : ' + esc(d.owner.replace(/^BUILTIN/, s)) + '</p>' + tabs('dir', [['perm', 'Autorisations'], ['eff', 'Accès effectif']], t);
      if (t === 'perm') {
        body += grid(aid, [{ t: 'Type' }, { t: 'Principal' }, { t: 'Accès' }, { t: 'Hérité de' }, { t: 'S’applique à' }], list.map((a, i) => ({ key: String(i), cells: [a.t === 'D' ? 'Refuser' : 'Autoriser', cellIc(/\\GG-|\\DL-|Users|Admin|Everyone|Authenticated/i.test(a.p) ? 'group' : 'user', ntfsName(a.p, s)), W.rightsFr(a.m), a.inh ? (W.parentOf(k) === 'D:\\' || /^D:\\$/.test(W.parentOf(k) || '') ? 'D:\\' : 'Parent') : 'Aucun', a.io ? 'Sous-dossiers et fichiers uniquement' : a.oi && a.ci ? 'Ce dossier, les sous-dossiers et les fichiers' : a.ci ? 'Ce dossier et les sous-dossiers' : 'Ce dossier seulement'] })));
        body += '<div class="ws-actrow">' + btn('Ajouter…', () => dialog('Entrée d’autorisation pour ' + k, field('Principal :', inp('t', '', { req: true, ph: 'AURORA\\DL-Compta-Modif' })) + field('Type :', sel('ty', [['A', 'Autoriser'], ['D', 'Refuser']], 'A')) + field('S’applique à :', sel('ap', [['oc', 'Ce dossier, les sous-dossiers et les fichiers'], ['c', 'Ce dossier et les sous-dossiers'], ['n', 'Ce dossier seulement']], 'oc')) + field('Autorisations de base :', sel('m', PERM3.map((x) => [x[0], x[1]]), 'M')), (f) => commit(() => { W.need(!d.prot || true, ''); const pr = W.qualify(f.t.trim().replace(/^AURORA\\/i, '')); W.need(W.principalExists(L, pr), 'Nom introuvable.'); d.aces.push({ p: pr, m: PERM3.find((x) => x[0] === f.m)[2], t: f.ty, oi: f.ap === 'oc', ci: f.ap !== 'n', io: false }); W.log(L, 'icacls', { host: s, path: k, ui: true }); }, 'Autorisation ajoutée.'))) +
          btn('Supprimer', () => commit(() => { W.need(pk && !pk.inh, 'Cette entrée est héritée : désactive d’abord l’héritage pour la modifier.'); d.aces = d.aces.filter((a) => !(a.p === pk.p && a.m === pk.m && a.t === pk.t && a.oi === pk.oi && a.ci === pk.ci && a.io === pk.io)); local.sel[aid] = null; W.log(L, 'icacls', { host: s, path: k, ui: true }); }, 'Autorisation supprimée.'), { disabled: !pk }) +
          (d.prot ? btn('Activer l’héritage', () => commit(() => { d.prot = false; }, 'Héritage activé.')) : btn('Désactiver l’héritage', () => dialog('Bloquer l’héritage', '<p>Que voulez-vous faire des autorisations héritées actuelles ?</p><p class="ws-muted">Vous êtes sur le point de bloquer l’héritage pour cet objet, ce qui signifie que les autorisations héritées d’un objet parent ne seront plus appliquées.</p>' + radio('m', 'conv', 'Convertir les autorisations héritées en autorisations explicites sur cet objet', true) + radio('m', 'del', 'Supprimer toutes les autorisations héritées de cet objet', false), (f) => commit(() => { if (f.m === 'conv') d.aces = W.acl(fs, k).map((a) => ({ p: a.p, m: a.m, t: a.t, oi: a.oi, ci: a.ci, io: a.io })); d.prot = true; W.log(L, 'icacls', { host: s, path: k, ui: true }); }, 'Héritage désactivé.')))) + '</div>';
      } else {
        const who = L.ui.effUser || 'lea';
        const m = W.ntfs(L, s, k, who);
        const share = Object.entries(fs.shares).find(([, x]) => same(x.path, k) || low(k).startsWith(low(x.path) + '\\'));
        const net = share ? W.effective(L, s, share[0], k.length > share[1].path.length ? k.slice(share[1].path.length + 1) : '', who) : null;
        const row = (lab, bit) => ({ key: lab, cells: [lab, (m & bit) === bit ? { h: icon('ok') + 'Oui', v: 'Oui' } : { h: icon('err') + 'Non', v: 'Non' }, net == null ? '—' : (net & bit) === bit ? 'Oui' : 'Non'] });
        body += '<form class="ws-inline" data-form="' + fn((f) => { L.ui.effUser = f.u; paint(); }) + '">' + field('Utilisateur ou groupe :', sel('u', Object.keys(W.USERS).map((u) => [u, 'AURORA\\' + u]), who)) + '<button type="submit" class="ws-btn">Afficher l’accès effectif</button></form>' +
          grid('eff:' + k + who, [{ t: 'Autorisation' }, { t: 'NTFS' }, { t: share ? 'Par le partage « ' + share[0] + ' »' : 'Par un partage' }], [row('Parcourir le dossier / exécuter', 2), row('Lister le dossier / lire les données', 1), row('Créer des fichiers / écrire', 4), row('Supprimer', 8), row('Modifier les autorisations', 16), row('Appropriation', 32)]) + '<p class="ws-note">' + icon('info') + 'Par le réseau, l’accès effectif est l’intersection des autorisations du partage et des autorisations NTFS.</p>';
      }
      return { body, actions: [], title: 'Paramètres de sécurité avancés pour ' + k.slice(k.lastIndexOf('\\') + 1) };
    }
    if (p[2] === 'fsrm') return { body: '<p>Gestionnaire de ressources du serveur de fichiers (local) : quotas, filtrage de fichiers, rapports de stockage.</p>', actions: [] };
    if (p[2] === 'quotas') {
      const id = 'q:' + s, pk = fs.fsrm.quotas.find((q) => q.path === selOf(id));
      const qDlg = (q) => dialog(q ? 'Propriétés du quota ' + q.path : 'Créer un quota', field('Chemin d’accès du quota :', inp('p', q ? q.path : 'D:\\Partages\\', { req: true, ro: !!q })) + field('Limite (Go) :', inp('g', q ? String(q.size / W.GB).replace('.', ',') : '20', { req: true })) + box('Type de quota', radio('t', 'hard', 'Quota inconditionnel : ne pas autoriser les utilisateurs à dépasser la limite', q ? !q.soft : true) + radio('t', 'soft', 'Quota conditionnel : autoriser les utilisateurs à dépasser la limite (utilisation pour l’analyse)', q ? q.soft : false)) + field('Description :', inp('d', q ? q.desc : '')),
        (f) => commit(() => { const size = Math.round(parseFloat(String(f.g).replace(',', '.')) * W.GB); W.need(size > 0, 'Limite non valide.'); if (q) { q.size = size; q.soft = f.t === 'soft'; q.desc = f.d; q.tmpl = ''; } else { const k = W.dirKey(fs, f.p); W.need(k, 'Le chemin d’accès n’existe pas.'); W.need(!W.quota(L, s, k), 'Un quota existe déjà sur ce chemin.'); fs.fsrm.quotas.push({ path: k, size, soft: f.t === 'soft', tmpl: '', desc: f.d, disabled: false }); } W.log(L, 'quota', { host: s, ui: true }); }, 'Quota enregistré.'), { okLabel: q ? 'OK' : 'Créer' });
      return { body: grid(id, [{ t: 'Chemin d’accès du quota' }, { t: '% utilisé' }, { t: 'Limite' }, { t: 'Type de quota' }, { t: 'Modèle source' }, { t: 'Description' }], fs.fsrm.quotas.map((q) => { const pct = Math.round(W.usage(L, s, q.path) * 100 / q.size); return { key: q.path, cls: pct >= 100 ? 'ws-bad' : '', cells: [cellIc('quota', q.path), { h: '<span class="ws-bar"><i style="width:' + Math.min(100, pct) + '%"></i></span> ' + pct + ' %', v: pct }, sizeFr(q.size), q.soft ? 'Conditionnel' : 'Inconditionnel', q.tmpl || '', q.desc || ''] }; }), { empty: 'Aucun quota. Utilise « Créer un quota… ».' }),
        actions: [['Créer un quota…', () => qDlg(null)]].concat(pk ? [['Modifier les propriétés du quota…', () => qDlg(pk)], ['Supprimer le quota', () => commit(() => { fs.fsrm.quotas.splice(fs.fsrm.quotas.indexOf(pk), 1); local.sel[id] = null; }, 'Quota supprimé.')]] : []) };
    }
    if (p[2] === 'qt') return { body: grid('qt', [{ t: 'Nom du modèle de quota' }, { t: 'Limite' }, { t: 'Type de quota' }], W.QTEMPLATES.map((t) => ({ key: t[0], cells: [cellIc('quota', t[0]), sizeFr(t[1]), t[2] ? 'Conditionnel' : 'Inconditionnel'] }))), actions: [] };
    if (p[2] === 'screens') {
      const id = 'fsc:' + s, pk = fs.fsrm.screens.find((x) => x.path === selOf(id));
      return { body: grid(id, [{ t: 'Chemin d’accès du filtre de fichiers' }, { t: 'Type de filtrage' }, { t: 'Groupes de fichiers' }, { t: 'Modèle source' }], fs.fsrm.screens.map((x) => ({ key: x.path, cells: [cellIc('screen', x.path), x.active ? 'Actif' : 'Passif', x.groups.join(', '), ''] })), { empty: 'Aucun filtre de fichiers.' }),
        actions: [['Créer un filtre de fichiers…', () => dialog('Créer un filtre de fichiers', field('Chemin d’accès du filtre de fichiers :', inp('p', 'D:\\Partages', { req: true })) + box('Groupes de fichiers à bloquer', Object.keys(fs.fsrm.groups).map((g) => chk('g:' + g, g, g === 'Fichiers exécutables')).join('')) + box('Type de filtrage', radio('t', 'a', 'Filtrage actif : ne pas autoriser les utilisateurs à enregistrer des fichiers non autorisés', true) + radio('t', 'p', 'Filtrage passif : autoriser les utilisateurs à enregistrer des fichiers (utilisation pour l’analyse)', false)), (f) => commit(() => { const k = W.dirKey(fs, f.p); W.need(k, 'Le chemin d’accès n’existe pas.'); W.need(!fs.fsrm.screens.some((x) => same(x.path, k)), 'Un filtre existe déjà sur ce chemin.'); const groups = Object.keys(f).filter((x) => x.startsWith('g:')).map((x) => x.slice(2)); W.need(groups.length, 'Choisis au moins un groupe de fichiers.'); fs.fsrm.screens.push({ path: k, groups, active: f.t === 'a', desc: '' }); W.log(L, 'screen', { host: s, ui: true }); }, 'Filtre de fichiers créé.'), { okLabel: 'Créer' })]].concat(pk ? [[pk.active ? 'Passer en filtrage passif' : 'Passer en filtrage actif', () => commit(() => { pk.active = !pk.active; }, 'Type de filtrage modifié.')], ['Supprimer', () => commit(() => { fs.fsrm.screens.splice(fs.fsrm.screens.indexOf(pk), 1); local.sel[id] = null; }, 'Filtre supprimé.')]] : []) };
    }
    if (p[2] === 'groups') return { body: grid('fg:' + s, [{ t: 'Groupe de fichiers' }, { t: 'Fichiers à inclure' }], Object.entries(fs.fsrm.groups).map(([n, x]) => ({ key: n, cells: [cellIc('folder', n), x.join(', ')] }))), actions: [] };
    if (p[2] === 'vss') {
      const id = 'vss:' + s, pk = selOf(id) || 'D:';
      const v = fs.vss[pk];
      return { body: '<p>Les clichés instantanés permettent aux utilisateurs de restaurer une version précédente d’un fichier (onglet « Versions précédentes »). Ce n’est <b>pas</b> une sauvegarde : ils vivent sur le même volume.</p>' + grid(id, [{ t: 'Volume' }, { t: 'Prochaine exécution' }, { t: 'Partages' }, { t: 'Utilisé' }], Object.entries(fs.vss).map(([vol, x]) => ({ key: vol, cells: [cellIc('vss', vol + '\\'), x.max != null ? 'Lundi au vendredi, 7:00 et 12:00' : 'Désactivé', String(Object.values(fs.shares).filter((sh) => sh.path.startsWith(vol)).length), x.shadows.length ? '412 Mo sur ' + vol : '0 octet'] }))) + box('Clichés instantanés du volume sélectionné (' + pk + ')', grid('vl:' + s + pk, [{ t: 'Date' }, { t: 'Identifiant' }], (v ? v.shadows : []).map((x) => ({ key: x.id, cells: [x.at, x.id] })), { empty: 'Aucun cliché.' })),
        actions: [['Activer', () => commit(() => { if (v.max == null) v.max = 10; v.shadows.push({ id: '{' + low(W.guid(s + pk + L.clock)) + '}', at: W.us(W.date(L)), n: v.shadows.length + 1 }); W.log(L, 'vss', { host: s, ui: true }); }, 'Clichés instantanés activés sur ' + pk + ' (10 % par défaut) ; un premier cliché a été créé.')], ['Créer maintenant', () => commit(() => { W.need(v.max != null, 'Active d’abord les clichés instantanés sur ce volume.'); v.shadows.push({ id: '{' + low(W.guid(s + pk + L.clock + 'n')) + '}', at: W.us(W.date(L)), n: v.shadows.length + 1 }); W.log(L, 'vss', { host: s, ui: true }); }, 'Cliché instantané créé.')], ['Paramètres…', () => dialog('Paramètres', field('Zone de stockage : volume', inp('on', pk, { ro: true })) + field('Taille maximale (% du volume) :', inp('pct', String(v.max == null ? 10 : v.max), { type: 'number' })), (f) => commit(() => { const n = Number(f.pct); W.need(n > 0 && n <= 100, 'Valeur non valide.'); v.max = n; W.log(L, 'vss', { host: s, ui: true }); }, 'Limite du stockage des clichés : ' + f.pct + ' %.'))]] };
    }
    return { body: '', actions: [] };
  }
  // ---------------------------------------------------------------- DFS
  function viewDfs(p) {
    if (p[1] === 'ns') return { body: grid('ns', [{ t: 'Espace de noms' }, { t: 'Type' }], Object.keys(L.dfsn.roots).map((r) => ({ key: r, open: 'dfs/root/' + enc(r), cells: [cellIc('ns', r), L.dfsn.roots[r].type === 'DomainV2' ? 'Basé sur un domaine (mode Windows Server 2008)' : L.dfsn.roots[r].type] })), { empty: 'Aucun espace de noms n’est affiché. Utilise « Nouvel espace de noms… » ou « Ajouter des espaces de noms à afficher… ».' }),
      actions: [['Nouvel espace de noms…', () => dialog('Assistant Nouvel espace de noms', field('Serveur d’espaces de noms :', sel('srv', [['SRV-FICHIERS01', 'SRV-FICHIERS01'], ['SRV-FICHIERS02', 'SRV-FICHIERS02']], 'SRV-FICHIERS01')) + field('Nom :', inp('n', 'Partages', { req: true })) + box('Type d’espace de noms', radio('t', 'DomainV2', 'Espace de noms de domaine · activer le mode Windows Server 2008', true) + radio('t', 'Standalone', 'Espace de noms autonome', false)) + '<p class="ws-muted">L’assistant crée le dossier C:\\DFSRoots\\&lt;nom&gt; et son partage sur le serveur choisi.</p>', (f) => commit(() => {
        const h = f.srv, n = f.n.trim(); W.need(W.feature(L, h, 'FS-DFS-Namespace'), 'Le service Espaces de noms DFS n’est pas installé sur ' + h + '.');
        const path = f.t === 'DomainV2' ? '\\\\aurora.local\\' + n : '\\\\' + h + '\\' + n; W.need(!W.dfsRoot(L, path), 'Cet espace de noms existe déjà.');
        const fs = L.fs[h]; const dir = 'C:\\DFSRoots\\' + n; fs.dirs[dir] = fs.dirs[dir] || { aces: [], prot: false, owner: 'BUILTIN\\Administrators' }; if (!fs.shares[n]) fs.shares[n] = { path: dir, desc: '', abe: false, cache: 'Manual', acc: [{ a: 'Everyone', r: 'Read' }] };
        L.dfsn.roots[path] = { type: f.t, state: 'Online', ttl: 300, sitecost: false, targets: [{ path: '\\\\' + h + '\\' + n, state: 'Online' }] }; W.log(L, 'dfsn', { path, ui: true });
      }, 'Espace de noms créé.'), { okLabel: 'Créer' })]] };
    if (p[1] === 'root') {
      const r = W.dfsRoot(L, dec(p[2])); if (!r) return { body: '', actions: [] };
      const t = tabOf('ns', 'folders');
      const body = tabs('ns', [['folders', 'Espace de noms'], ['servers', 'Serveurs d’espaces de noms'], ['deleg', 'Délégation']], t) + (t === 'folders' ? grid('nf', [{ t: 'Nom' }, { t: 'Cibles' }], Object.keys(L.dfsn.folders).filter((f) => low(f).startsWith(low(r.path) + '\\')).map((f) => ({ key: f, open: 'dfs/f/' + enc(f), cells: [cellIc('folder', f.slice(r.path.length + 1)), String(L.dfsn.folders[f].targets.length)] })), { empty: 'Aucun dossier.' }) : t === 'servers' ? grid('nsrv', [{ t: 'Type' }, { t: 'État de la référence' }, { t: 'Site' }, { t: 'Chemin d’accès' }], r.targets.map((x) => { const h = W.host(W.parseUnc(x.path).server); return { key: x.path, cells: ['Serveur d’espaces de noms', x.state === 'Online' ? 'Activé' : 'Désactivé', W.siteOf(h), cellIc('server', x.path)] }; })) : '<p class="ws-muted">Domain Admins : gérer l’espace de noms.</p>');
      return { body, actions: [['Nouveau dossier…', () => dialog('Nouveau dossier', field('Nom :', inp('n', '', { req: true })) + field('Cible de dossier (chemin UNC d’un partage existant) :', inp('t', '\\\\SRV-FICHIERS01\\', { req: true })) + field('Deuxième cible (facultatif) :', inp('t2', '')), (f) => commit(() => { const fp = r.path + '\\' + f.n.trim(); W.need(!W.dfsFolder(L, fp), 'Ce dossier existe déjà.'); const ts = [f.t, f.t2].filter((x) => x && x.trim()).map((x) => W.unc(x.trim())); for (const x of ts) W.need(W.uncOk(L, x), 'Le chemin ' + x + ' n’est pas un partage existant.'); L.dfsn.folders[fp] = { ttl: 1800, state: 'Online', targets: ts.map((x) => ({ path: x, state: 'Online' })) }; W.log(L, 'dfsn', { path: fp, ui: true }); }, 'Dossier créé.'), { okLabel: 'OK' })], ['Ajouter un serveur d’espaces de noms…', () => dialog('Ajouter un serveur d’espaces de noms', field('Serveur :', sel('h', [['SRV-FICHIERS01', 'SRV-FICHIERS01'], ['SRV-FICHIERS02', 'SRV-FICHIERS02']], 'SRV-FICHIERS02')), (f) => commit(() => { const name = r.path.split('\\').pop(); W.need(W.feature(L, f.h, 'FS-DFS-Namespace'), 'Le service Espaces de noms DFS n’est pas installé sur ' + f.h + '.'); const tp = '\\\\' + f.h + '\\' + name; W.need(!r.targets.some((x) => same(x.path, tp)), 'Ce serveur héberge déjà l’espace de noms.'); const fs = L.fs[f.h]; const dir = 'C:\\DFSRoots\\' + name; fs.dirs[dir] = fs.dirs[dir] || { aces: [], prot: false, owner: 'BUILTIN\\Administrators' }; if (!fs.shares[name]) fs.shares[name] = { path: dir, desc: '', abe: false, cache: 'Manual', acc: [{ a: 'Everyone', r: 'Read' }] }; L.dfsn.roots[r.path].targets.push({ path: tp, state: 'Online' }); W.log(L, 'dfsn', { path: r.path, ui: true }); }, 'Serveur d’espaces de noms ajouté.'))]] };
    }
    if (p[1] === 'f') {
      const fp = dec(p[2]), f = W.dfsFolder(L, fp); if (!f) return { body: '', actions: [] };
      const id = 'ft:' + fp, pk = f.targets.find((x) => x.path === selOf(id));
      const lea = W.referral(L, fp, 'PC-LEA'), st = W.referral(L, fp, 'PC-STADE07');
      return { body: grid(id, [{ t: 'Type' }, { t: 'État de la référence' }, { t: 'Site' }, { t: 'Chemin d’accès' }, { t: 'Coût de la référence' }], f.targets.map((x) => { const h = W.host(W.parseUnc(x.path).server); return { key: x.path, cls: x.state === 'Online' ? '' : 'ws-bad', cells: ['Cible de dossier', x.state === 'Online' ? 'Activé' : 'Désactivé', W.siteOf(h), cellIc('share', x.path), x.cls ? x.cls : 'Coût du site (normal)'] }; })) + box('Références reçues par les clients (aide du labo)', kv([['PC-LEA (site Siege) :', esc(lea.map((x) => x.path).join('  puis  ') || 'aucune cible joignable')], ['PC-STADE07 (site Stade) :', esc(st.map((x) => x.path).join('  puis  ') || 'aucune cible joignable')]])),
        actions: [['Ajouter une cible de dossier…', () => dialog('Nouvelle cible de dossier', field('Chemin d’accès à la cible de dossier :', inp('t', '\\\\SRV-FICHIERS02\\', { req: true })), (x) => commit(() => { const tp = W.unc(x.t.trim()); W.need(W.uncOk(L, tp), 'Le chemin ' + tp + ' n’est pas un partage existant.'); W.need(!f.targets.some((y) => same(y.path, tp)), 'Cette cible existe déjà.'); L.dfsn.folders[f.path].targets.push({ path: tp, state: 'Online' }); W.log(L, 'dfsn', { path: f.path, ui: true }); }, 'Cible ajoutée.'))]].concat(pk ? [[pk.state === 'Online' ? 'Désactiver la cible du dossier' : 'Activer la cible du dossier', () => commit(() => { const t = L.dfsn.folders[f.path].targets.find((y) => y.path === pk.path); t.state = t.state === 'Online' ? 'Offline' : 'Online'; W.log(L, 'dfsn', { path: f.path, ui: true }); }, 'État de la référence modifié pour ' + pk.path + '.')], ['Supprimer la cible', () => commit(() => { const T = L.dfsn.folders[f.path].targets; T.splice(T.findIndex((y) => y.path === pk.path), 1); local.sel[id] = null; }, 'Cible supprimée.')]] : []) };
    }
    if (p[1] === 'rg' && !p[2]) return { body: grid('rgs', [{ t: 'Groupe de réplication' }, { t: 'Membres' }, { t: 'Dossiers répliqués' }], Object.values(L.dfsr).map((g) => ({ key: g.name, open: 'dfs/rg/' + enc(g.name), cells: [cellIc('repl', g.name), g.members.join(', '), Object.keys(g.folders).join(', ')] })), { empty: 'Aucun groupe de réplication affiché.' }), actions: [['Nouveau groupe de réplication…', newRgDialog]] };
    if (p[1] === 'rg') {
      const g = W.dfsrGroup(L, dec(p[2])); if (!g) return { body: '', actions: [] };
      const t = tabOf('rg', 'memb');
      const mid = 'mb:' + g.name, pk = selOf(mid);
      let body = tabs('rg', [['memb', 'Appartenances'], ['conn', 'Connexions'], ['rf', 'Dossiers répliqués']], t);
      if (t === 'memb') body += grid(mid, [{ t: 'Chemin d’accès local' }, { t: 'Membre' }, { t: 'Dossier répliqué' }, { t: 'Taille du quota de transit' }, { t: 'État de l’appartenance' }, { t: 'Lecture seule' }], Object.entries(g.memb).map(([k, m]) => { const [h, n] = k.split('|'); return { key: k, cells: [cellIc('folder', m.path || '(non défini)'), h, n, m.staging + ' Mo', m.path ? 'Activé' : 'Désactivé', m.ro ? 'Oui' : 'Non'] }; }));
      else if (t === 'conn') body += grid('cn:' + g.name, [{ t: 'Membre d’envoi' }, { t: 'Membre de réception' }, { t: 'Site d’envoi' }, { t: 'État de la connexion' }], g.conns.map((c, i) => ({ key: String(i), cells: [cellIc('server', c.src), c.dst, W.siteOf(c.src), c.on ? 'Activé' : 'Désactivé'] })));
      else body += grid('rf:' + g.name, [{ t: 'Dossier répliqué' }, { t: 'Chemin d’accès de l’espace de noms' }, { t: 'Filtre de fichiers' }], Object.entries(g.folders).map(([n, f]) => ({ key: n, cells: [cellIc('folder', n), f.dfsn || '', '~*, *.bak, *.tmp'] })));
      return { body, actions: [['Créer un rapport de diagnostic…', () => { const res = Object.keys(g.folders).flatMap((n) => g.members.map((h) => [h, n, W.dfsrState(L, g, n, h)])); const bl = Object.keys(g.folders).flatMap((n) => g.conns.map((c) => [c.src, c.dst, W.backlog(L, g, n, c.src, c.dst)])); bl.forEach(([, , n]) => W.log(L, 'backlog', { group: g.name, n, ui: true })); W.touch(L); ctx.changed(); info('Rapport d’intégrité de la réplication DFS', grid('diag', [{ t: 'Membre' }, { t: 'Dossier' }, { t: 'État' }], res.map(([h, n, st]) => ({ key: h + n, cells: [cellIc(st === 'Normal' ? 'ok' : 'warn', h), n, st === 'Normal' ? 'Réplication normale' : st === 'Waiting' ? 'En attente de la réplication initiale (événement 4102)' : 'Configuration non lue depuis Active Directory'] }))) + grid('diagb', [{ t: 'Envoi' }, { t: 'Réception' }, { t: 'Fichiers en attente' }], bl.map(([a, b, n], i) => ({ key: String(i), cells: [a, b, String(n)] })))); }]].concat(pk && t === 'memb' ? [['Propriétés de l’appartenance…', () => { const m = g.memb[pk]; dialog('Propriétés de ' + pk.replace('|', ' · '), field('Chemin d’accès local :', inp('p', m.path || 'D:\\Partages\\Commun')) + field('Taille du quota de transit (Mo) :', inp('q', String(m.staging), { type: 'number' })) + chk('ro', 'Rendre le dossier répliqué sélectionné en lecture seule', m.ro), (f) => commit(() => { const h = pk.split('|')[0]; const k = W.dirKey(L.fs[h], f.p); W.need(k, 'Le chemin d’accès n’existe pas sur ' + h + '.'); m.path = k; m.staging = Number(f.q) || 4096; m.ro = !!f.ro; W.log(L, 'dfsr', { g: g.name, ui: true }); }, 'Appartenance mise à jour. Les membres liront la nouvelle configuration à leur prochaine interrogation d’Active Directory.')); }]] : []) };
    }
    return { body: '<p>Gestion DFS : espaces de noms (un chemin unique pour des partages répartis) et réplication (copies synchronisées par DFS-R).</p>', actions: [] };
  }
  function newRgDialog() {
    dialog('Assistant Nouveau groupe de réplication', '<p class="ws-wiz">Type · Nom · Membres · Membre principal · Dossiers à répliquer</p>' + field('Nom du groupe de réplication :', inp('n', 'RG-Commun', { req: true })) + box('Membres', chk('m1', 'SRV-FICHIERS01', true) + chk('m2', 'SRV-FICHIERS02', true)) + field('Membre principal :', sel('pm', [['SRV-FICHIERS01', 'SRV-FICHIERS01'], ['SRV-FICHIERS02', 'SRV-FICHIERS02']], 'SRV-FICHIERS01')) + field('Dossier répliqué (nom) :', inp('f', 'Commun')) + field('Chemin d’accès local sur chaque membre :', inp('p', 'D:\\Partages\\Commun')) + field('Taille du quota de transit (Mo) :', inp('q', '4096', { type: 'number' })) + '<p class="ws-muted">Topologie : maille pleine. Planification : réplication continue, bande passante complète.</p>',
      (f) => commit(() => {
        const n = f.n.trim(); W.need(n && !W.dfsrGroup(L, n), 'Nom vide ou groupe existant.');
        const members = [f.m1 && 'SRV-FICHIERS01', f.m2 && 'SRV-FICHIERS02'].filter(Boolean); W.need(members.length === 2, 'Choisis au moins deux membres.');
        for (const h of members) { W.need(W.feature(L, h, 'FS-DFS-Replication'), 'Le service Réplication DFS n’est pas installé sur ' + h + '.'); W.need(W.dirKey(L.fs[h], f.p), 'Le chemin ' + f.p + ' n’existe pas sur ' + h + '.'); }
        const fo = f.f.trim(); const g = { name: n, members, folders: { [fo]: { dfsn: '' } }, conns: [], memb: {}, polled: [] };
        for (const a of members) for (const b of members) if (a !== b) g.conns.push({ src: a, dst: b, on: true });
        for (const h of members) g.memb[h + '|' + fo] = { path: W.dirKey(L.fs[h], f.p), primary: h === f.pm, staging: Number(f.q) || 4096, ro: false };
        L.dfsr[n] = g; W.log(L, 'dfsr', { g: n, ui: true });
      }, 'Groupe de réplication créé. La réplication commencera lorsque chaque membre aura interrogé Active Directory (Update-DfsrConfigurationFromAD ou dfsrdiag pollad).'), { wide: true, okLabel: 'Créer' });
  }
  // ---------------------------------------------------------------- WSUS
  const CLSFR = { 'Security Updates': 'Mises à jour de sécurité', 'Critical Updates': 'Mises à jour critiques', Updates: 'Mises à jour', 'Definition Updates': 'Mises à jour de définitions', Drivers: 'Pilotes' };
  function viewWsus(p) {
    if (p[1] === 'upd' && p[2]) {
      const fl = local.filter;
      const cls = p[2] === 'crit' ? 'Critical Updates' : p[2] === 'sec' ? 'Security Updates' : null;
      const rows = L.wsus.updates.filter((u) => (!cls || u.cls === cls) && (fl.appr === 'Any' || (fl.appr === 'Unapproved' ? !u.declined && !Object.keys(u.approvals).length : fl.appr === 'Approved' ? !u.declined && Object.keys(u.approvals).length : fl.appr === 'Declined' ? u.declined : !u.declined)) && (fl.stat === 'Any' || (fl.stat === 'FailedOrNeeded' ? u.pilot : !u.pilot)));
      const chosen = (local.wsel = local.wsel || new Set());
      const body = '<form class="ws-filter" data-form="' + fn((f) => { local.filter = { appr: f.a, stat: f.s }; paint(); }) + '">' + field('Approbation :', sel('a', [['Unapproved', 'Non approuvées'], ['Approved', 'Approuvées'], ['Declined', 'Refusées'], ['AnyExceptDeclined', 'Toutes sauf les refusées'], ['Any', 'Toutes']], fl.appr)) + field('État :', sel('s', [['FailedOrNeeded', 'Échec ou nécessaire'], ['Installed', 'Installées/non applicables'], ['Any', 'Tout']], fl.stat)) + '<button type="submit" class="ws-btn">Actualiser</button></form>' +
        '<div class="ws-grid"><table><caption class="ws-sr">Mises à jour</caption><thead><tr><th scope="col" style="width:2.4em"><span class="ws-sr">Sélection</span></th><th scope="col">Titre</th><th scope="col">Classification</th><th scope="col">Installé/Non applicable</th><th scope="col">Approbation</th><th scope="col">Remplacée par</th></tr></thead><tbody>' +
        (rows.length ? rows.map((u) => '<tr' + (chosen.has(u.kb) ? ' class="is-sel"' : '') + '><td><input type="checkbox" data-do="wchk" data-val="' + esc(u.kb) + '"' + (chosen.has(u.kb) ? ' checked' : '') + ' aria-label="Sélectionner ' + esc(u.kb) + '"></td><td>' + icon(u.by ? 'warn' : 'update') + esc(u.title) + '</td><td>' + esc(CLSFR[u.cls] || u.cls) + '</td><td>' + (u.pilot ? '62 %' : '100 %') + '</td><td>' + (u.declined ? 'Refusé' : Object.keys(u.approvals).length ? 'Installer (' + esc(Object.keys(u.approvals).join(', ')) + ')' : 'Non approuvé') + '</td><td>' + esc(u.by || '') + '</td></tr>').join('') : '<tr><td colspan="6" class="ws-empty">Aucune mise à jour ne correspond au filtre.</td></tr>') + '</tbody></table></div><p class="ws-muted">' + chosen.size + ' mise(s) à jour sélectionnée(s).</p>';
      const picked = () => L.wsus.updates.filter((u) => chosen.has(u.kb));
      return { body, actions: [['Approuver…', () => { W.need(picked().length, ''); dialog('Approuver les mises à jour', '<p>' + picked().length + ' mise(s) à jour.</p>' + field('Groupe d’ordinateurs :', sel('g', L.wsus.groups.slice(1).map((g) => [g, g]), 'Serveurs-Pilote')) + field('Approbation :', sel('a', [['Install', 'Approuvé pour l’installation'], ['NotApproved', 'Non approuvé']], 'Install')), (f) => commit(() => { for (const u of picked()) { if (u.declined) continue; if (f.a === 'Install') u.approvals[f.g] = 'Install'; else delete u.approvals[f.g]; } chosen.clear(); W.log(L, 'wsusapprove', { grp: f.g, ui: true }); }, 'Progression de l’approbation : terminée.')); }], ['Refuser', () => dialog('Refuser la mise à jour', '<p>Voulez-vous vraiment refuser les ' + picked().length + ' mise(s) à jour sélectionnée(s) ? Une mise à jour refusée n’est plus proposée aux ordinateurs.</p>', () => commit(() => { for (const u of picked()) { u.declined = true; u.approvals = {}; } chosen.clear(); W.log(L, 'wsusdeny', { ui: true }); }, 'Mises à jour refusées.'), { okLabel: 'Oui' })], ['Sélectionner les mises à jour remplacées', () => { L.wsus.updates.filter((u) => u.by && !u.declined).forEach((u) => chosen.add(u.kb)); paint(); }], ['Tout désélectionner', () => { chosen.clear(); paint(); }]] };
    }
    if (p[1] === 'comp' && p[2]) {
      const g = dec(p[2]);
      return { body: grid('wc:' + g, [{ t: 'Nom' }, { t: 'Système d’exploitation' }, { t: 'Groupe' }, { t: 'Dernier rapport d’état' }], L.wsus.computers.filter((c) => g === 'Tous les ordinateurs' || c.group === g).map((c) => ({ key: c.name, cls: c.last > 30 ? 'ws-bad' : '', cells: [cellIc('computer', c.name), c.ver, c.group, c.last ? 'il y a ' + c.last + ' jours' : 'aujourd’hui'] })), { empty: 'Aucun ordinateur dans ce groupe.' }), actions: [] };
    }
    if (p[1] === 'opt') return { body: '<p>Options de WSUS. L’Assistant Nettoyage du serveur supprime les mises à jour inutilisées, les ordinateurs disparus et les fichiers devenus inutiles. Lance-le chaque mois : une base WID qui grossit sans fin finit par rendre la console inutilisable.</p>' + kv([['Mises à jour obsolètes :', String(L.wsus.obsolete)], ['Contenu sur le disque :', String(L.wsus.content).replace('.', ',') + ' Go'], ['Dernière synchronisation :', esc(L.wsus.sync)]]),
      actions: [['Assistant Nettoyage du serveur…', () => dialog('Assistant Nettoyage du serveur', chk('a', 'Mises à jour et révisions de mises à jour inutilisées', true) + chk('b', 'Ordinateurs qui n’ont pas contacté le serveur depuis au moins 30 jours', true) + chk('c', 'Fichiers de mise à jour inutiles', true) + chk('d', 'Mises à jour expirées', true) + chk('e', 'Mises à jour remplacées', true), (f) => commit(() => { const w = L.wsus; if (f.e) for (const u of w.updates) if (u.by && !Object.keys(u.approvals).length && W.wsusUpdate(L, u.by) && Object.keys(W.wsusUpdate(L, u.by).approvals).length) u.declined = true; if (f.a) w.obsolete = 0; if (f.b) w.computers = w.computers.filter((c) => !(c.last > 30)); if (f.c) w.content = 23.8; if (f.a && f.c) w.cleaned = true; W.log(L, 'wsusclean', { done: w.cleaned, ui: true }); }, 'Nettoyage terminé.'), { okLabel: 'Suivant' })]] };
    if (p[1] === 'sync') return { body: kv([['Dernière synchronisation :', esc(L.wsus.sync)], ['Résultat :', 'Opération réussie'], ['Source :', 'Microsoft Update']]), actions: [] };
    return { body: '<p class="ws-note ws-warn">' + icon('warn') + 'Windows Server Update Services est déprécié depuis septembre 2024 : il reste pris en charge mais ne reçoit plus de nouvelles fonctionnalités. Microsoft oriente les serveurs vers Azure Update Manager (via Azure Arc) et les postes vers Windows Autopatch et Intune.</p>' + kv([['Serveur :', 'SRV-WSUS01 (Windows Server 2019)'], ['Port :', '8530 (HTTP)'], ['Ordinateurs :', String(L.wsus.computers.length)], ['Mises à jour non approuvées et nécessaires :', String(L.wsus.updates.filter((u) => u.pilot && !u.declined && !Object.keys(u.approvals).length).length)]]), actions: [] };
  }
  // ================================================================ peinture et événements
  let side = [];
  function frame(v, model, chosen) {
    const trail = trailOf(model, chosen), title = v.title || trail[trail.length - 1];
    const acts = (v.actions || []).filter(Boolean);
    const section = (t, list) => '<section><h5>' + esc(t) + '</h5>' + list.map(([l, f]) => '<button type="button" class="ws-act" data-do="run" data-val="' + fn(f) + '">' + esc(l) + '</button>').join('') + '</section>';
    const actionsHtml = section(title, acts.concat([['Actualiser', () => { say('Affichage actualisé.'); paint(); }], ['Aide', () => info('Aide', '<p>Les modifications faites ici et au terminal PowerShell portent sur le même état. Utilise l’arborescence pour naviguer, le volet Actions pour agir, et double-clique sur une ligne pour l’ouvrir.</p>')]])) + (v.sel ? section(v.sel[0], v.sel[1]) : '');
    const menu = (label, items) => '<details class="ws-menu"><summary>' + esc(label) + '</summary><div class="ws-drop" role="menu">' + items + '</div></details>';
    const tb = (name, t, f, dis, pressed) => '<button type="button" class="ws-tool" data-do="run" data-val="' + fn(f) + '" title="' + esc(t) + '" aria-label="' + esc(t) + '"' + (dis ? ' disabled' : '') + (pressed != null ? ' aria-pressed="' + !!pressed + '"' : '') + '>' + icon('t-' + name) + '</button>';
    const up = chosen ? chosen.k.split('>').slice(-2, -1)[0] : '';
    return '<div class="ws-mmc" data-tree="' + ui.tree + '" data-actions="' + ui.actions + '">' +
      '<div class="ws-cap">' + icon('mmc') + '<span>Outils d’administration - [' + esc(trail.join('\\')) + ']</span><i aria-hidden="true">─ ☐ ✕</i></div>' +
      '<div class="ws-menubar">' + menu('Fichier', '<span class="ws-off">Ajouter/Supprimer un composant logiciel enfichable…</span><span class="ws-off">Options…</span>') + menu('Action', acts.map(([l, f]) => '<button type="button" data-do="run" data-val="' + fn(f) + '">' + esc(l) + '</button>').join('') || '<span class="ws-off">(aucune action)</span>') + menu('Affichage', '<button type="button" data-do="run" data-val="' + fn(() => { ui.tree = !ui.tree; paint(); }) + '">' + (ui.tree ? '✓ ' : '') + 'Arborescence de la console</button><button type="button" data-do="run" data-val="' + fn(() => { ui.actions = !ui.actions; paint(); }) + '">' + (ui.actions ? '✓ ' : '') + 'Volet Actions</button>') + menu('Fenêtre', '<span class="ws-off">Nouvelle fenêtre à partir d’ici</span>') + menu('?', '<span class="ws-off">Rubriques d’aide</span>') + '</div>' +
      '<div class="ws-toolbar" role="toolbar" aria-label="Barre d’outils standard">' + tb('back', 'Précédent', () => { if (hist.at > 0) { hist.at--; go(hist.list[hist.at], true); } }, hist.at === 0) + tb('fwd', 'Suivant', () => { if (hist.at < hist.list.length - 1) { hist.at++; go(hist.list[hist.at], true); } }, hist.at >= hist.list.length - 1) + tb('up', 'Monter d’un niveau', () => go(up && !up.startsWith('l:') ? up : ''), !chosen || chosen.k === '') + '<i class="ws-sep"></i>' + tb('tree', 'Afficher/Masquer l’arborescence de la console', () => { ui.tree = !ui.tree; paint(); }, false, ui.tree) + tb('refresh', 'Actualiser', () => { say('Affichage actualisé.'); paint(); }) + tb('export', 'Exporter la liste', () => say('Liste exportée dans C:\\Users\\adm-ql01\\Documents\\liste.txt.', 'ok')) + '<i class="ws-sep"></i>' + tb('help', 'Aide', () => info('Aide', '<p>Double-clique sur un élément pour l’ouvrir ; le volet Actions propose les commandes de l’élément sélectionné.</p>')) + tb('actions', 'Afficher/Masquer le volet Actions', () => { ui.actions = !ui.actions; paint(); }, false, ui.actions) + '</div>' +
      '<div class="ws-body"><nav class="ws-tree" aria-label="Arborescence de la console">' + treeHtml(model, chosen) + '</nav>' +
      '<main class="ws-pane"><div class="ws-head"><h3 tabindex="-1">' + icon(chosen ? chosen.n.i : 'root') + esc(title) + '</h3></div><div class="ws-live ws-live-' + liveKind + '" role="status" aria-live="polite">' + (live ? icon(liveKind === 'err' ? 'err' : liveKind === 'ok' ? 'ok' : 'info') + '<span>' + esc(live) + '</span>' : '') + '</div><div class="ws-content">' + v.body + '</div></main>' +
      '<aside class="ws-actions" aria-label="Actions"><div class="ws-actions-t">Actions</div>' + actionsHtml + '</aside></div>' +
      '<div class="ws-status"><span>' + esc(title) + '</span><span>Connecté en tant que AURORA\\adm-ql01 · SRV-AD01</span></div>' +
      (L.ui.ed && W.gpo(L, L.ui.ed.gpo) ? '<div class="ws-back ws-edback">' + edFrame(W.gpo(L, L.ui.ed.gpo)) + '</div>' : '') +
      (dlg ? '<div class="ws-back"><form class="ws-dlg' + (dlg.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="ws-dlg-t" data-form="' + fn((f) => { const d = dlg; dlg = null; const r = d.ok(f); if (r === true || r === undefined) { if (!dlg) paint(); } }) + '"><div class="ws-cap"><span id="ws-dlg-t">' + esc(dlg.title) + '</span><button type="button" class="ws-x" data-do="close" aria-label="Fermer">✕</button></div><div class="ws-dlgbody">' + dlg.body + '</div><div class="ws-dlgfoot"><button type="submit" class="ws-btn ws-btn-p">' + esc(dlg.okLabel) + '</button>' + (dlg.noCancel ? '' : '<button type="button" class="ws-btn" data-do="close">Annuler</button>') + '</div></form></div>' : '') + '</div>';
  }
  function paint() {
    cmds.clear(); cid = 0;
    let v;
    try { v = view(); } catch (e) { console.error(e); v = { body: '<p class="ws-note ws-err">' + icon('err') + esc(e.message) + '</p>', actions: [] }; }
    const model = treeModel(), chosen = locate(model);
    const scroll = root.querySelector('.ws-content') ? root.querySelector('.ws-content').scrollTop : 0;
    const tscroll = root.querySelector('.ws-tree') ? root.querySelector('.ws-tree').scrollTop : 0;
    root.innerHTML = frame(v, model, chosen);
    const c = root.querySelector('.ws-content'); if (c) c.scrollTop = scroll;
    const t = root.querySelector('.ws-tree'); if (t) t.scrollTop = tscroll;
  }
  function formData(form) {
    const o = {};
    for (const e of form.elements) {
      if (!e.name) continue;
      if (e.type === 'checkbox') { if (e.checked) o[e.name] = true; }
      else if (e.type === 'radio') { if (e.checked) o[e.name] = e.value; }
      else o[e.name] = e.value;
    }
    return o;
  }
  function onClick(e) {
    const b = e.target.closest('[data-do]');
    if (!b || !root.contains(b)) { if (!e.target.closest('.ws-menu')) root.querySelectorAll('.ws-menu[open]').forEach((m) => m.removeAttribute('open')); return; }
    const v = b.dataset.val, d = b.dataset.do;
    if (d === 'wchk') { const s = (local.wsel = local.wsel || new Set()); if (b.checked) s.add(v); else s.delete(v); paint(); return; }
    e.preventDefault();
    root.querySelectorAll('.ws-menu[open]').forEach((m) => m.removeAttribute('open'));
    if (d === 'nav') return go(v);
    if (d === 'run') { const f = cmds.get(v); if (f) { try { f(); } catch (er) { if (er.message) { say(er.message, 'err'); paint(); } } } return; }
    if (d === 'close') return closeDlg();
    if (d === 'edclose') { L.ui.ed = null; return paint(); }
    if (d === 'ednode') { L.ui.ed.node = v; return paint(); }
    if (d === 'tog') { ui.closed = ui.closed || []; const open = ui.open.includes(v) && !ui.closed.includes(v); if (open || (root.querySelector('[data-do="tog"][data-val="' + CSS.escape(v) + '"]') || {}).textContent === '▾') { ui.closed.push(v); ui.open = ui.open.filter((x) => x !== v); } else { ui.closed = ui.closed.filter((x) => x !== v); ui.open.push(v); } return paint(); }
    if (d === 'tab') { const [k, t] = v.split('|'); local.tab[k] = t; return paint(); }
    if (d === 'sort') { const i = v.lastIndexOf('|'); const id = v.slice(0, i), k = Number(v.slice(i + 1)); const s = local.sort[id] || {}; local.sort[id] = { k, d: s.k === k ? !s.d : false }; return paint(); }
    if (d === 'sel') {
      const i = v.indexOf('|'); const id = v.slice(0, i), key = v.slice(i + 1);
      const tr = b.closest('tr');
      if (local.sel[id] === key && e.detail >= 2 && tr && tr.dataset.open) return openRow(tr.dataset.open);
      local.sel[id] = key; paint();
      const again = root.querySelector('[data-do="sel"][data-val="' + CSS.escape(v) + '"]'); if (again) again.focus();
    }
  }
  function openRow(o) {
    if (o.startsWith('#admx:')) { const g = W.gpo(L, L.ui.ed.gpo); const a = W.admx(o.slice(6)); if (g && a) admxDialog(g, a); return; }
    go(o);
  }
  function onDbl(e) { const tr = e.target.closest('tr[data-open]'); if (tr && root.contains(tr)) openRow(tr.dataset.open); }
  function onKey(e) {
    if (e.key === 'Escape') { if (dlg) { e.stopPropagation(); closeDlg(); } else if (L.ui.ed) { e.stopPropagation(); L.ui.ed = null; paint(); } return; }
    if (e.key === 'Enter') { const tr = e.target.closest && e.target.closest('tr[data-open]'); if (tr && root.contains(tr) && e.target === tr) { e.preventDefault(); openRow(tr.dataset.open); } }
  }
  function onSubmit(e) {
    const f = e.target.closest('form[data-form]'); if (!f || !root.contains(f)) return;
    e.preventDefault();
    const h = cmds.get(f.dataset.form); if (!h) return;
    try { h(formData(f)); } catch (er) { say(er.message, 'err'); paint(); }
  }
  root.addEventListener('click', onClick);
  root.addEventListener('dblclick', onDbl);
  root.addEventListener('keydown', onKey);
  root.addEventListener('submit', onSubmit);
  ctx.setUrl(W.base + route);
  paint();
  return {
    destroy() { root.remove(); },
    go(r) { route = r || ''; dlg = null; paint(); },
  };
};

// ================================================================ Gestionnaire de serveur
const SMNAV = [['dashboard', 'Tableau de bord', 'chart'], ['local', 'Serveur local', 'server'], ['all', 'Tous les serveurs', 'server'], ['adds', 'AD DS', 'domain'], ['dhcp', 'DHCP', 'dhcp'], ['dns', 'DNS', 'dns'], ['files', 'Services de fichiers et de stockage', 'share'], ['wsus', 'WSUS', 'wsus']];
const SMROLES = { adds: ['SRV-AD01', 'SRV-AD02'], dhcp: ['SRV-AD01', 'SRV-AD02'], dns: ['SRV-AD01', 'SRV-AD02'], files: ['SRV-FICHIERS01', 'SRV-FICHIERS02'], wsus: ['SRV-WSUS01'] };
W.mountSM = function (el, ctx) {
  const L = ctx.L;
  L.ui = L.ui || {};
  let page = L.ui.sm || 'dashboard';
  let dlg = null, msg = '';
  const cmds = new Map(); let cid = 0;
  const fn = (f) => { const id = 's' + (++cid); cmds.set(id, f); return id; };
  const root = document.createElement('div'); root.className = 'ws-root ws-smroot'; el.appendChild(root);
  const servers = W.servers();
  const svcIssues = (h) => (h === 'SRV-AD02' || h === 'SRV-AD01') && L.dhcp[h] && L.dhcp[h].svc !== 'Running' ? ['DHCPServer'] : [];
  const evIssues = (h) => W.events(L, h, 'System').filter((x) => x.LevelDisplayName === 'Error').length;
  const tile = (title, hosts, color) => {
    const svc = hosts.reduce((a, h) => a + svcIssues(h).length, 0), ev = hosts.reduce((a, h) => a + evIssues(h), 0);
    const row = (l, n) => '<li class="' + (n ? 'bad' : '') + '"><span>' + (n ? '<b>' + n + '</b>' : '') + '</span>' + esc(l) + '</li>';
    return '<section class="ws-tile" style="--c:' + color + '"><h4>' + esc(title) + ' <span>' + hosts.length + '</span></h4><ul>' + row('Facilité de gestion', 0) + row('Événements', ev) + row('Services', svc) + row('Performances', 0) + row('Résultats BPA', 0) + '</ul></section>';
  };
  function sharesOf() { return ['SRV-FICHIERS01', 'SRV-FICHIERS02'].flatMap((h) => Object.entries(L.fs[h].shares).map(([n, s]) => ({ h, n, s }))); }
  function body() {
    if (page === 'dashboard') return '<div class="ws-smwelcome"><h3>BIENVENUE DANS GESTIONNAIRE DE SERVEUR</h3><ol><li>Configurer ce serveur local</li><li><button type="button" class="ws-lnk" data-sm="run" data-val="' + fn(addRoles) + '">Ajouter des rôles et des fonctionnalités</button></li><li>Ajouter d’autres serveurs à gérer</li><li>Créer un groupe de serveurs</li></ol></div><h4 class="ws-smh">RÔLES ET GROUPES DE SERVEURS <small>Rôles : 5 | Groupes de serveurs : 1 | Nombre total de serveurs : ' + servers.length + '</small></h4><div class="ws-tiles">' +
      tile('AD DS', SMROLES.adds, '#2b6cb0') + tile('DHCP', SMROLES.dhcp, '#2e7d32') + tile('DNS', SMROLES.dns, '#2b6cb0') + tile('Services de fichiers et de stockage', SMROLES.files, '#a6781c') + tile('WSUS', SMROLES.wsus, '#2e7d32') + tile('Tous les serveurs', servers, '#5b6b7d') + '</div>';
    if (page === 'local') { const h = 'SRV-AD01', i = W.hostInfo(h); return '<h4 class="ws-smh">PROPRIÉTÉS <small>Pour ' + h + '</small></h4><dl class="ws-kv">' + [['Nom de l’ordinateur', h], ['Domaine', 'aurora.local'], ['Pare-feu Windows Defender', 'Domaine : actif'], ['Gestion à distance', 'Activé'], ['Bureau à distance', 'Désactivé'], ['Association de cartes réseau', 'Désactivé'], ['Ethernet', i.ip], ['Version du système d’exploitation', i.caption.replace('Microsoft ', '') + ' (' + i.version + ')'], ['Dernières mises à jour installées', 'Aujourd’hui à 03:12'], ['Windows Update', 'Télécharger les mises à jour uniquement, à l’aide de Windows Update'], ['Antivirus Microsoft Defender', 'Protection en temps réel : activée']].map(([k, v]) => '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>').join('') + '</dl>'; }
    if (page === 'all' || SMROLES[page] && page !== 'files') {
      const hosts = page === 'all' ? servers : SMROLES[page];
      const selH = L.ui.smSel && hosts.includes(L.ui.smSel) ? L.ui.smSel : hosts[0];
      const svcs = Object.keys(W.SVC).filter((k) => W.svcExists(selH, k));
      return '<h4 class="ws-smh">SERVEURS <small>' + esc(page === 'all' ? 'Tous les serveurs' : SMNAV.find((x) => x[0] === page)[1]) + ' | ' + hosts.length + ' au total</small></h4><div class="ws-grid"><table><thead><tr><th>Nom du serveur</th><th>Adresse IPv4</th><th>Facilité de gestion</th><th>Dernière mise à jour</th><th>Activation de Windows</th></tr></thead><tbody>' +
        hosts.map((h) => '<tr class="' + (h === selH ? 'is-sel' : '') + '" tabindex="0" data-sm="pick" data-val="' + esc(h) + '"><td>' + W.icon('server') + esc(h) + '</td><td>' + esc(W.hostInfo(h).ip) + '</td><td>' + (svcIssues(h).length ? 'En ligne - Compteurs de performances non démarrés' : 'En ligne') + '</td><td>' + esc(W.fr(W.date(L, 120))) + '</td><td>00454-60000-00001-AA' + (h.length * 37 % 900 + 100) + ' (Activé)</td></tr>').join('') + '</tbody></table></div>' +
        '<h4 class="ws-smh">SERVICES <small>Services de ' + esc(selH) + '</small></h4><div class="ws-grid"><table><thead><tr><th>Nom du serveur</th><th>Nom complet</th><th>Nom du service</th><th>État</th><th>Type de démarrage</th><th><span class="ws-sr">Action</span></th></tr></thead><tbody>' +
        svcs.map((k) => { const st = W.svcState(L, selH, k); return '<tr class="' + (st !== 'Running' ? 'ws-bad' : '') + '"><td>' + esc(selH) + '</td><td>' + esc(W.SVC[k][0]) + '</td><td>' + esc(k) + '</td><td>' + (st === 'Running' ? 'En cours d’exécution' : 'Arrêté') + '</td><td>Automatique</td><td>' + (st === 'Running' ? (k === 'DHCPServer' ? '<button type="button" class="ws-btn" data-sm="svc" data-val="' + esc(selH + '|' + k + '|stop') + '">Arrêter</button>' : '') : '<button type="button" class="ws-btn ws-btn-p" data-sm="svc" data-val="' + esc(selH + '|' + k + '|start') + '">Démarrer le service</button>') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
        '<h4 class="ws-smh">ÉVÉNEMENTS <small>Erreurs et avertissements | 24 dernières heures</small></h4><div class="ws-grid"><table><thead><tr><th>Nom du serveur</th><th>ID</th><th>Gravité</th><th>Source</th><th>Journal</th></tr></thead><tbody>' + (W.events(L, selH, 'System').filter((x) => x.LevelDisplayName !== 'Information').map((x) => '<tr class="ws-bad"><td>' + esc(selH) + '</td><td>' + x.Id + '</td><td>Erreur</td><td>' + esc(x.ProviderName) + '</td><td>Système</td></tr>').join('') || '<tr><td colspan="5" class="ws-empty">Aucun événement d’erreur.</td></tr>') + '</tbody></table></div>';
    }
    if (page === 'files') {
      const list = sharesOf(); const pick = L.ui.smShare;
      return '<h4 class="ws-smh">PARTAGES <small>Tous les partages | ' + list.length + ' au total</small></h4><div class="ws-grid"><table><thead><tr><th>Partage</th><th>Chemin d’accès local</th><th>Protocole</th><th>Type de disponibilité</th><th>Serveur</th></tr></thead><tbody>' +
        list.map((x) => '<tr class="' + (pick === x.h + '|' + x.n ? 'is-sel' : '') + '" tabindex="0" data-sm="share" data-val="' + esc(x.h + '|' + x.n) + '"><td>' + W.icon('share') + esc(x.n) + '</td><td>' + esc(x.s.path) + '</td><td>SMB</td><td>Non-cluster</td><td>' + esc(x.h) + '</td></tr>').join('') + '</tbody></table></div><p class="ws-muted">Double-clique sur un partage (ou bouton Propriétés) pour ouvrir ses propriétés.</p>' + (pick ? '<p><button type="button" class="ws-btn ws-btn-p" data-sm="props" data-val="' + esc(pick) + '">Propriétés de ' + esc(pick.split('|')[1]) + '</button></p>' : '') +
        '<h4 class="ws-smh">VOLUMES</h4><div class="ws-grid"><table><thead><tr><th>Serveur</th><th>Volume</th><th>Capacité</th><th>Espace libre</th></tr></thead><tbody>' + ['SRV-FICHIERS01', 'SRV-FICHIERS02'].flatMap((h) => Object.entries(L.fs[h].vols).map(([v, x]) => '<tr><td>' + esc(h) + '</td><td>' + esc(v) + '</td><td>' + sizeFr(x.size) + '</td><td>' + sizeFr(x.size - x.used) + '</td></tr>')).join('') + '</tbody></table></div>';
    }
    return '';
  }
  function shareProps(key) {
    const [h, n] = key.split('|'); const s = L.fs[h].shares[n];
    dlg = { title: 'Propriétés de ' + n, body: '<nav class="ws-smdnav"><span>Général</span><span>Autorisations</span><b>Paramètres</b><span>Gestion</span></nav><div><p><b>Paramètres</b></p><label class="ws-chk"><input type="checkbox" name="abe"' + (s.abe ? ' checked' : '') + '> <span>Activer l’énumération basée sur l’accès</span></label><p class="ws-muted">L’énumération basée sur l’accès affiche uniquement les fichiers et dossiers pour lesquels l’utilisateur possède des autorisations d’accès. Si l’utilisateur ne possède pas d’autorisations de lecture (ou équivalentes) pour un dossier, Windows masque le dossier dans l’affichage de l’utilisateur.</p><label class="ws-chk"><input type="checkbox" name="cache"' + (s.cache !== 'None' ? ' checked' : '') + '> <span>Autoriser la mise en cache du partage</span></label><label class="ws-chk"><input type="checkbox" name="enc"> <span>Chiffrer l’accès aux données</span></label></div>',
      ok: (f) => { s.abe = !!f.abe; s.cache = f.cache ? 'Manual' : 'None'; W.log(L, 'share', { host: h, name: n, ui: true }); W.touch(L); ctx.changed(); msg = 'Propriétés du partage ' + n + ' enregistrées.'; } };
    paint();
  }
  function addRoles() {
    const feats = ['FS-DFS-Namespace', 'FS-DFS-Replication', 'FS-Resource-Manager', 'FS-VSS-Agent', 'Windows-Server-Backup'];
    dlg = { title: 'Assistant Ajout de rôles et de fonctionnalités', body: '<p class="ws-wiz">Avant de commencer · Type d’installation · Sélection du serveur · Rôles de serveurs · Fonctionnalités · Confirmation · Résultats</p><label class="ws-f"><span>Sélectionner un serveur du pool de serveurs :</span><select class="ws-in" name="h">' + servers.map((h) => '<option>' + esc(h) + '</option>').join('') + '</select></label><fieldset class="ws-box"><legend>Rôles de serveurs · Services de fichiers et iSCSI</legend>' + feats.map((f) => '<label class="ws-chk"><input type="checkbox" name="f:' + f + '"> <span>' + esc(W.FEATURES.find((x) => x[0] === f)[1]) + '</span></label>').join('') + '<label class="ws-chk"><input type="checkbox" name="tools" checked> <span>Inclure les outils de gestion (si applicable)</span></label></fieldset>',
      ok: (f) => { const h = f.h; const want = Object.keys(f).filter((k) => k.startsWith('f:')).map((k) => k.slice(2)); if (!want.length) { msg = 'Aucune fonctionnalité sélectionnée.'; return; } for (const x of want) { if (!W.feature(L, h, x)) L.feat[h].push(x); if (f.tools && W.TOOLS[x] && !W.feature(L, h, W.TOOLS[x])) L.feat[h].push(W.TOOLS[x]); } W.log(L, 'feature', { host: h, names: want, ui: true }); W.touch(L); ctx.changed(); msg = 'Installation réussie sur ' + h + ' : ' + want.join(', ') + '.'; } };
    paint();
  }
  function paint() {
    cmds.clear(); cid = 0;
    const title = (SMNAV.find((x) => x[0] === page) || SMNAV[0])[1];
    root.innerHTML = '<div class="ws-sm"><header class="ws-smtop"><span class="ws-smtitle">Gestionnaire de serveur <b>▸ ' + esc(title) + '</b></span><span class="ws-smmenu"><button type="button" data-sm="refresh" aria-label="Actualiser">⟳</button><span class="ws-flag" title="Notifications">⚑</span><button type="button" data-sm="run" data-val="' + fn(addRoles) + '">Gérer</button><span>Outils</span><span>Afficher</span><span>Aide</span></span></header><div class="ws-smbody"><nav class="ws-smnav" aria-label="Navigation du Gestionnaire de serveur">' +
      SMNAV.map(([k, l, i]) => '<button type="button" class="' + (k === page ? 'on' : '') + '" data-sm="nav" data-val="' + k + '">' + W.icon(i === 'chart' ? 'rsop' : i) + '<span>' + esc(l) + '</span></button>').join('') + '</nav><main class="ws-smmain">' + (msg ? '<p class="ws-live ws-live-ok" role="status">' + W.icon('ok') + '<span>' + esc(msg) + '</span></p>' : '<p class="ws-live" role="status"></p>') + body() + '</main></div>' +
      (dlg ? '<div class="ws-back"><form class="ws-dlg wide" role="dialog" aria-modal="true" aria-label="' + esc(dlg.title) + '" data-smform="1"><div class="ws-cap"><span>' + esc(dlg.title) + '</span><button type="button" class="ws-x" data-sm="close" aria-label="Fermer">✕</button></div><div class="ws-dlgbody ws-smdlg">' + dlg.body + '</div><div class="ws-dlgfoot"><button type="submit" class="ws-btn ws-btn-p">OK</button><button type="button" class="ws-btn" data-sm="close">Annuler</button></div></form></div>' : '') + '</div>';
  }
  function nav(p) { page = p; L.ui.sm = p; msg = ''; ctx.setUrl('servermanager.aurora.local/#' + p); paint(); }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sm]'); if (!b || !root.contains(b)) return;
    const v = b.dataset.val, d = b.dataset.sm;
    if (d === 'nav') return nav(v);
    if (d === 'refresh') { msg = 'Actualisation terminée.'; return paint(); }
    if (d === 'close') { dlg = null; return paint(); }
    if (d === 'run') { const f = cmds.get(v); if (f) f(); return; }
    if (d === 'pick') { L.ui.smSel = v; W.touch(L); ctx.changed(); return paint(); }
    if (d === 'share') { if (L.ui.smShare === v && e.detail >= 2) return shareProps(v); L.ui.smShare = v; return paint(); }
    if (d === 'props') return shareProps(v);
    if (d === 'svc') {
      const [h, k, verb] = v.split('|');
      try { W.exec({ L, name: h, host: h, home: 'C:\\', cwd: 'C:\\', vars: {}, env: {}, code: 0, remote: null }, (verb === 'start' ? 'Start-Service' : 'Stop-Service') + ' -Name ' + k); }
      catch (er) { /* rien */ }
      ctx.changed(); msg = 'Service ' + W.SVC[k][0] + (verb === 'start' ? ' démarré' : ' arrêté') + ' sur ' + h + '.';
      return paint();
    }
  });
  root.addEventListener('dblclick', (e) => { const tr = e.target.closest('[data-sm="share"]'); if (tr) shareProps(tr.dataset.val); });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dlg) { e.stopPropagation(); dlg = null; paint(); } if (e.key === 'Enter' && e.target.dataset && e.target.dataset.sm === 'share') shareProps(e.target.dataset.val); });
  root.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-smform]'); if (!f) return; e.preventDefault();
    const o = {}; for (const x of f.elements) { if (!x.name) continue; if (x.type === 'checkbox') { if (x.checked) o[x.name] = true; } else o[x.name] = x.value; }
    const d = dlg; dlg = null; try { d.ok(o); } catch (er) { msg = er.message; } paint();
  });
  ctx.setUrl('servermanager.aurora.local/#' + page);
  paint();
  return { destroy() { root.remove(); }, go(r) { page = (L.ui.sm = L.ui.sm || 'dashboard'); paint(); } };
};
})(typeof window !== 'undefined' ? window : globalThis);

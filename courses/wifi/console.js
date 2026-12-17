/* Wi-Fi entreprise — console web simulée du contrôleur wlc01 (interface de gestion d'un Catalyst 9800).
   Même état L que le terminal : toute modification passe par le modèle G.WF puis W.settle(L) et ctx.changed(). */
(function (G) {
'use strict';
const W = G.WF;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const BL = { 24: '2.4 GHz', 5: '5 GHz', 6: '6 GHz' };
const ICON = {
  dash: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  mon: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  cfg: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  adm: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  ts: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  ap: '<rect x="4" y="9" width="16" height="6" rx="3"/><path d="M8 5a6 6 0 0 1 8 0M10 7a3 3 0 0 1 4 0"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
};
const svgI = (k, cls) => '<svg class="wf-i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>';
// Menu latéral : mêmes rubriques et mêmes regroupements que la WebUI du Catalyst 9800 (IOS XE 17.x).
const NAV = [
  ['Dashboard', 'dashboard', 'dash'],
  ['Monitoring', [['Wireless', [['AP Statistics', 'mon/aps'], ['Clients', 'mon/clients'], ['Radio Statistics', 'mon/radio/5'], ['RF Map', 'mon/map']]]], 'mon'],
  ['Configuration', [['Tags & Profiles', [['WLANs', 'cfg/wlans'], ['Policy', 'cfg/policy'], ['Tags', 'cfg/tags/policy'], ['RF/Radio', 'cfg/rf'], ['Flex', 'cfg/flex'], ['AP Join', 'cfg/apjoin']]],
    ['Security', [['AAA', 'cfg/aaa/servers'], ['Web Auth', 'cfg/webauth']]], ['Radio Configurations', [['RRM', 'cfg/rrm/5']]], ['Layer2', [['VLAN', 'cfg/vlan']]], ['Wireless Setup', [['Advanced', 'cfg/setup']]]], 'cfg'],
  ['Administration', [['', [['Command Line Interface', 'adm/cli']]]], 'adm'],
  ['Troubleshooting', [['', [['Syslog', 'ts/logs'], ['Radioactive Trace', 'ts/trace']]]], 'ts'],
];
const TITLES = { dashboard: 'Dashboard', 'mon/aps': 'Monitoring » Wireless » AP Statistics', 'mon/clients': 'Monitoring » Wireless » Clients', 'mon/radio': 'Monitoring » Wireless » Radio Statistics', 'mon/map': 'Monitoring » Wireless » RF Map',
  'cfg/wlans': 'Configuration » Tags & Profiles » WLANs', 'cfg/policy': 'Configuration » Tags & Profiles » Policy', 'cfg/tags': 'Configuration » Tags & Profiles » Tags', 'cfg/rf': 'Configuration » Tags & Profiles » RF/Radio',
  'cfg/flex': 'Configuration » Tags & Profiles » Flex', 'cfg/aaa': 'Configuration » Security » AAA', 'cfg/webauth': 'Configuration » Security » Web Auth', 'cfg/rrm': 'Configuration » Radio Configurations » RRM',
  'cfg/vlan': 'Configuration » Layer2 » VLAN', 'cfg/apjoin': 'Configuration » Tags & Profiles » AP Join', 'ts/logs': 'Troubleshooting » Syslog' };

// ------------------------------------------------------------------ petits composants
const badge = (t, k) => '<span class="wf-badge ' + (k || '') + '">' + esc(t) + '</span>';
const stateBadge = s => badge(s, s === 'Run' ? 'ok' : s === 'Webauth Pending' ? 'info' : s === 'Probing' ? '' : 'bad');
const btn = (label, act, data, cls, extra) => '<button type="button" class="wf-btn ' + (cls || '') + '" data-wf-act="' + act + '"' + Object.entries(data || {}).map(([k, v]) => ' data-wf-' + k + '="' + esc(v) + '"').join('') + (extra || '') + '>' + label + '</button>';
const link = (label, route) => '<button type="button" class="wf-link" data-wf-act="go" data-wf-to="' + esc(route) + '">' + esc(label) + '</button>';
const toggle = (name, on, label) => '<label class="wf-tog"><input type="checkbox" data-wf-f="' + name + '"' + (on ? ' checked' : '') + '><span class="wf-tog-ui" aria-hidden="true"></span><span>' + esc(label) + '</span></label>';
const check = (name, on, label, dis) => '<label class="wf-chk"><input type="checkbox" data-wf-f="' + name + '"' + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '><span>' + esc(label) + '</span></label>';
const input = (name, val, opts) => { opts = opts || {}; return '<input class="wf-in" data-wf-f="' + name + '" value="' + esc(val) + '"' + (opts.type ? ' type="' + opts.type + '"' : '') + (opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '') + (opts.ro ? ' readonly' : '') + ' aria-label="' + esc(opts.label || name) + '">'; };
const select = (name, options, val, label) => '<select class="wf-in" data-wf-f="' + name + '" aria-label="' + esc(label || name) + '">' + options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(v) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>';
const row = (label, inner, help) => '<div class="wf-row"><span class="wf-lab">' + esc(label) + '</span><div class="wf-ctl">' + inner + (help ? '<small class="wf-help">' + help + '</small>' : '') + '</div></div>';
const card = (title, inner, cls) => '<section class="wf-card ' + (cls || '') + '"><h3>' + esc(title) + '</h3>' + inner + '</section>';
const tabs = (items, cur, base) => '<div class="wf-tabs" role="tablist">' + items.map(([k, t]) => '<button type="button" role="tab" aria-selected="' + (k === cur) + '" class="wf-tab' + (k === cur ? ' on' : '') + '" data-wf-act="go" data-wf-to="' + esc(base + '/' + k) + '">' + esc(t) + '</button>').join('') + '</div>';
function table(id, cols, rows, st, opts) {
  opts = opts || {};
  const q = (st.q[id] || '').toLowerCase(), sort = st.sort[id] || { k: 0, d: 1 };
  let list = rows.filter(r => !q || r.cells.some(c => String(c.t != null ? c.t : c).toLowerCase().includes(q)));
  list = list.slice().sort((a, b) => { const x = a.cells[sort.k], y = b.cells[sort.k]; const xs = x && x.t != null ? x.t : x, ys = y && y.t != null ? y.t : y; return (typeof xs === 'number' && typeof ys === 'number' ? xs - ys : String(xs).localeCompare(String(ys), 'fr', { numeric: true })) * sort.d; });
  const head = cols.map((c, i) => '<th scope="col"><button type="button" class="wf-th" data-wf-act="sort" data-wf-t="' + id + '" data-wf-k="' + i + '" aria-label="Trier par ' + esc(c) + '">' + esc(c) + (sort.k === i ? (sort.d > 0 ? ' ▲' : ' ▼') : '') + '</button></th>').join('');
  const body = list.map(r => '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + '>' + r.cells.map(c => '<td>' + (c && c.h != null ? c.h : esc(c)) + '</td>').join('') + '</tr>').join('');
  return '<div class="wf-tblbar">' + (opts.tools || '') + '<span class="wf-sp"></span><label class="wf-search">' + svgI('search') + '<input data-wf-q="' + id + '" value="' + esc(st.q[id] || '') + '" placeholder="Filtrer…" aria-label="Filtrer le tableau"></label></div>' +
    '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr>' + head + '</tr></thead><tbody>' + (body || '<tr><td colspan="' + cols.length + '" class="wf-empty">' + (q ? 'No items match the filter' : 'No items to display') + '</td></tr>') + '</tbody></table>' +
    '<div class="wf-pager"><span class="wf-pg" aria-hidden="true">◂◂ ◂ <b>1</b> ▸ ▸▸</span><span>25 ▾ items per page</span><span class="wf-sp"></span><span class="wf-count">' + (list.length ? '1 - ' + list.length + ' of ' + list.length + ' items' : '0 - 0 of 0 items') + (q && list.length !== rows.length ? ' (' + rows.length + ' au total)' : '') + '</span></div></div>';
}
const cell = (h, t) => ({ h, t });

// ------------------------------------------------------------------ tableau de bord
function dashboard(L) {
  const aps = W.aps(L), cl = Object.values(L.clients).filter(c => c.ap);
  const byBand = { 24: 0, 5: 0, 6: 0 }; cl.forEach(c => { byBand[c.band]++; });
  const crowd = L.match ? aps.reduce((s, a) => s + a.crowd, 0) : 0;
  const bad = cl.filter(c => c.state !== 'Run' && c.state !== 'Webauth Pending');
  const rad = Object.values(W.rf(L));
  const alerts = [];
  ['24', '5', '6'].forEach(b => W.cciPairs(L, b).forEach(([p, q, rs, ch]) => alerts.push(['bad', 'Interférence co-canal ' + BL[b] + ' : ' + p + ' ↔ ' + q + ' sur le canal ' + ch + ' (' + Math.round(rs) + ' dBm)', 'mon/map'])));
  rad.filter(x => x.util >= 50).forEach(x => alerts.push(['warn', 'Utilisation du canal ' + x.ch + ' à ' + x.util + ' % sur ' + x.ap + ' (' + BL[x.band] + ')', 'mon/radio/' + x.band]));
  Object.entries(L.wlc.aaa.servers).forEach(([n, s]) => { const e = Object.values(L.nps).find(x => x.ip === s.ip); if (!e || !e.up || e.keys[L.wlc.mgmt] !== s.key) alerts.push(['bad', 'Serveur RADIUS ' + n + ' (' + s.ip + ') : DEAD', 'cfg/aaa/servers']); });
  bad.forEach(c => alerts.push(['warn', 'Client ' + c.mac + ' (' + c.name + ') bloqué en ' + c.state + ' : ' + c.why, 'mon/clients/' + c.mac]));
  if (W.dirty(L)) alerts.push(['info', 'Configuration modifiée non sauvegardée (running ≠ startup)', '']);
  const top = rad.filter(x => x.band === '5').sort((a, b) => b.util - a.util).slice(0, 6);
  const chans = {}; rad.filter(x => x.band === '5').forEach(x => { chans[x.ch] = (chans[x.ch] || 0) + 1; });
  const models = {}; aps.forEach(a => { models[a.model] = (models[a.model] || 0) + 1; });
  return '<div class="wf-grid4">' +
    '<div class="wf-kpi">' + svgI('ap') + '<b>' + aps.length + '</b><span>Access Points joints</span><small>' + Object.entries(models).map(([m, n]) => esc(m) + ' × ' + n).join(' · ') + '</small></div>' +
    '<div class="wf-kpi"><b>' + cl.length + '</b><span>Clients détaillés</span><small>' + (crowd ? crowd + ' terminaux du public en plus' : 'hors soir de match') + '</small></div>' +
    '<div class="wf-kpi"><b>' + Object.values(L.wlc.wlans).filter(w => w.enabled).length + ' / ' + Object.keys(L.wlc.wlans).length + '</b><span>WLAN actifs</span><small>' + Object.values(L.wlc.wlans).map(w => esc(w.ssid)).join(' · ') + '</small></div>' +
    '<div class="wf-kpi ' + (bad.length ? 'bad' : 'ok') + '"><b>' + bad.length + '</b><span>Clients en échec</span><small>' + (bad.length ? 'voir les alertes' : 'tous en Run ou en portail') + '</small></div></div>' +
    '<div class="wf-grid2">' + card('Clients par bande', '<div class="wf-bars">' + ['24', '5', '6'].map(b => '<div class="wf-bar"><span>' + BL[b] + '</span><i style="--v:' + (cl.length ? Math.round(100 * byBand[b] / cl.length) : 0) + '%"></i><b>' + byBand[b] + '</b></div>').join('') + '</div><p class="wf-note">Les terminaux 6 GHz exigent WPA3 ou OWE avec PMF obligatoire : un SSID WPA2 n\'y est jamais diffusé.</p>') +
    card('Utilisation de canal 5 GHz (top 6)', '<div class="wf-bars">' + top.map(x => '<div class="wf-bar ' + (x.util >= 50 ? 'hot' : '') + '"><span>' + esc(x.ap) + ' · ch ' + x.ch + '</span><i style="--v:' + x.util + '%"></i><b>' + x.util + ' %</b></div>').join('') + '</div>') + '</div>' +
    '<div class="wf-grid2">' + card('Alertes', alerts.length ? '<ul class="wf-alerts">' + alerts.map(([k, t, r]) => '<li class="' + k + '">' + (r ? '<button type="button" class="wf-link" data-wf-act="go" data-wf-to="' + esc(r) + '">' + esc(t) + '</button>' : esc(t)) + '</li>').join('') + '</ul>' : '<p class="wf-ok">Aucune alerte active.</p>') +
    card('Répartition des canaux 5 GHz', '<div class="wf-chips">' + Object.entries(chans).sort((a, b) => a[0] - b[0]).map(([c, n]) => '<span class="wf-chip' + (n > 1 ? ' dup' : '') + (W.isDfs(+c) ? ' dfs' : '') + '">' + c + (n > 1 ? ' ×' + n : '') + '</span>').join('') + '</div><p class="wf-note">Canaux DFS (52-140) en pointillé. Un canal répété n\'est un problème que si les AP s\'entendent au-dessus de -82 dBm.</p>') + '</div>';
}

// ------------------------------------------------------------------ Monitoring : AP
function apList(L, st) {
  const rows = W.aps(L).map(a => {
    const n = Object.values(L.clients).filter(c => c.ap === a.name).length;
    return { cells: [cell(link(a.name, 'mon/aps/' + a.name), a.name), a.model, Object.keys(a.radios).length, cell(badge('Registered', 'ok'), 'Registered'), a.ip, a.rmac, a.eth, W.apMode(L, a) === 'Flex' ? 'Flex' : 'Local', n, a.ptag, a.stag, a.rtag, a.loc] };
  });
  return table('aps', ['AP Name', 'AP Model', 'Slots', 'Status', 'IP Address', 'Base Radio MAC', 'Ethernet MAC', 'AP Mode', 'Clients', 'Policy Tag', 'Site Tag', 'RF Tag', 'Location'], rows, st);
}
function apDetail(L, name, tab) {
  const a = L.aps[name]; if (!a) return '<p class="wf-empty">AP introuvable.</p>';
  const T = [['general', 'General'], ['interfaces', 'Interfaces'], ['neighbors', 'RF Neighbors'], ['clients', 'Clients']];
  tab = tab || 'general';
  let body = '';
  if (tab === 'general') {
    body = '<div class="wf-grid2">' + card('General', row('AP Name', input('name', a.name, { ro: true })) + row('Location', input('loc', a.loc, { ro: true })) + row('Base Radio MAC', esc(a.rmac)) + row('Ethernet MAC', esc(a.eth)) + row('IP Address', esc(a.ip)) + row('AP Mode', esc(W.isFlex(L, a) ? 'FlexConnect' : 'Local'), 'Le mode découle du tag de site : un tag « no local-site » fait passer l\'AP en FlexConnect (redémarrage).') + row('Model', esc(a.model))) +
      card('Tags', '<div data-wf-form="aptags" data-wf-id="' + esc(a.name) + '">' + row('Policy', select('ptag', Object.keys(L.wlc.ptags), a.ptag, 'Policy tag')) + row('Site', select('stag', Object.keys(L.wlc.stags), a.stag, 'Site tag')) + row('RF', select('rtag', Object.keys(L.wlc.rtags), a.rtag, 'RF tag')) +
        '<p class="wf-warn">Changer un tag provoque la reconnexion de l\'AP au contrôleur : ses clients sont déconnectés quelques secondes.</p>' + btn('Update &amp; Apply to Device', 'ap-tags', { id: a.name }, 'pri') + '</div>') + '</div>';
  } else if (tab === 'interfaces') {
    body = card('Radio Interfaces', '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>Slot</th><th>Interface</th><th>Band</th><th>Admin Status</th><th>Oper Status</th><th>Width</th><th>Channel</th><th>Tx Power</th><th>Assignment</th></tr></thead><tbody>' +
      ['24', '5', '6'].filter(b => a.radios[b]).map(b => { const x = W.rf(L)[a.name + '|' + b], r = a.radios[b]; return '<tr><td>' + W.BAND[b].slot + '</td><td>' + esc(W.BAND[b].radio) + '</td><td>' + BL[b] + '</td><td>' + badge(r.admin ? 'Enabled' : 'Disabled', r.admin ? 'ok' : '') + '</td><td>' + badge(x ? 'Up' : 'Down', x ? 'ok' : 'bad') + '</td><td>' + (x ? x.width + ' MHz' : '-') + '</td><td>' + (x ? x.ch + (x.auto ? '*' : '') : '-') + '</td><td>' + (x ? x.level + ' (' + x.dbm + ' dBm)' + (x.pauto ? '*' : '') : '-') + '</td><td>' + (r.chMode === 'auto' ? 'Global' : 'Custom') + ' / ' + (r.pwrMode === 'auto' ? 'Global' : 'Custom') + '</td></tr>'; }).join('') + '</tbody></table></div><p class="wf-note">* = valeur attribuée par RRM (DCA pour le canal, TPC pour la puissance).</p>') +
      '<div class="wf-grid3">' + ['24', '5', '6'].filter(b => a.radios[b]).map(b => radioForm(L, a, b)).join('') + '</div>';
  } else if (tab === 'neighbors') {
    body = ['24', '5', '6'].filter(b => a.radios[b]).map(b => {
      const x = W.rf(L)[a.name + '|' + b];
      if (!x) return card(BL[b], '<p class="wf-empty">Radio désactivée : elle n\'écoute pas ses voisins.</p>');
      const rows = x.nb.slice().sort((p, q) => q.rssi - p.rssi).map(n => { const co = x.cci.some(c => c.ap === n.ap); return '<tr class="' + (co ? 'wf-rowbad' : '') + '"><td>' + esc(n.ap) + '</td><td>' + esc(n.mac) + '</td><td>' + n.ch + '</td><td>' + Math.round(n.rssi) + ' dBm</td><td>' + (co ? badge('co-canal', 'bad') : n.rssi >= -82 ? badge('entendu, autre canal', 'ok') : badge('sous le seuil CCA', '')) + '</td></tr>'; }).join('');
      return card(BL[b] + ' · canal ' + x.ch + ' · ' + x.dbm + ' dBm', rows ? '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>Voisin</th><th>Radio MAC</th><th>Canal</th><th>RSSI reçu</th><th>Effet</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<p class="wf-empty">Aucun voisin entendu au-dessus de -90 dBm.</p>');
    }).join('') + '<p class="wf-note">Les AP s\'écoutent par des trames NDP (Neighbor Discovery Packets) : c\'est la matière première de DCA et de TPC. Un voisin sur un canal qui recouvre le tien et entendu au-dessus de -82 dBm partage ton temps d\'antenne.</p>';
  } else {
    const cl = Object.values(L.clients).filter(c => c.ap === a.name);
    body = card('Clients associés (' + cl.length + ')', cl.length ? '<ul class="wf-list">' + cl.map(c => '<li>' + link(c.mac, 'mon/clients/' + c.mac) + ' ' + esc(c.name) + ' · ' + esc(c.wlan) + ' · ' + BL[c.band] + ' · ' + Math.round(c.rssi) + ' dBm · ' + stateBadge(c.state) + '</li>').join('') + '</ul>' : '<p class="wf-empty">Aucun client détaillé.</p>');
  }
  return '<div class="wf-detailhead">' + link('« AP Statistics', 'mon/aps') + '<h2 tabindex="-1">' + esc(a.name) + '</h2><span>' + esc(a.loc) + '</span></div>' + tabs(T, tab, 'mon/aps/' + a.name) + body;
}
function radioForm(L, a, b) {
  const r = a.radios[b], cfg = W.bandCfg(L, a, b);
  const widths = b === '24' ? [20] : [20, 40, 80, 160];
  return card(BL[b] + ' · slot ' + W.BAND[b].slot, '<div data-wf-form="radio" data-wf-id="' + esc(a.name) + '" data-wf-band="' + b + '">' +
    row('Admin Status', toggle('admin', r.admin, r.admin ? 'Enabled' : 'Disabled')) +
    row('Channel Assignment', select('chMode', [['auto', 'Global (DCA)'], ['custom', 'Custom']], r.chMode, 'Assignation du canal')) +
    row('Channel', select('ch', W.BAND[b].chans.map(c => [c, c + (W.isDfs(c) && b === '5' ? ' (DFS)' : '')]), r.chMode === 'auto' ? r.dca : r.ch, 'Canal'), 'Liste DCA en vigueur : ' + cfg.channels.join(', ')) +
    (b === '24' ? '' : row('Channel Width', select('width', widths, r.width, 'Largeur'))) +
    row('Power Assignment', select('pwrMode', [['auto', 'Global (TPC)'], ['custom', 'Custom']], r.pwrMode, 'Assignation de puissance')) +
    row('Power Level', select('level', [1, 2, 3, 4, 5, 6, 7, 8].map(l => [l, l + ' (' + W.levelDbm(b, l) + ' dBm)']), r.level, 'Niveau de puissance')) +
    btn('Update &amp; Apply to Device', 'radio', { id: a.name, band: b }, 'pri') + '</div>');
}

// ------------------------------------------------------------------ Monitoring : clients
function clientList(L, st) {
  const rows = Object.values(L.clients).filter(c => c.ap).map(c => ({ cls: c.state === 'Run' ? '' : 'wf-rowwarn', cells: [cell(link(c.mac, 'mon/clients/' + c.mac), c.mac), c.ip || '0.0.0.0', c.ap, c.wlan, L.wlc.wlans[c.wlan].id, cell(stateBadge(c.state), c.state), BL[c.band], cell(Math.round(c.rssi) + ' dBm', c.rssi), cell(Math.round(c.snr) + ' dB', c.snr), c.akm, c.user || 'N/A', c.kind + ' (' + c.os + ')'] }));
  const off = Object.values(L.clients).filter(c => !c.ap && c.on && c.profile);
  return table('clients', ['Client MAC', 'IPv4 Address', 'AP Name', 'SSID', 'WLAN ID', 'State', 'Band', 'RSSI', 'SNR', 'AKM', 'User Name', 'Device Type'], rows, st) +
    (off.length ? card('Terminaux qui sondent sans s\'associer (' + off.length + ')', '<ul class="wf-list">' + off.map(c => '<li><b>' + esc(c.name) + '</b> cherche « ' + esc(c.profile.ssid) + ' » : ' + esc(c.why || 'aucune réponse') + '</li>').join('') + '</ul>', 'wf-muted') : '');
}
function clientDetail(L, mac) {
  const c = W.findClient(L, mac); if (!c) return '<p class="wf-empty">Client introuvable.</p>';
  const w = c.wlan && L.wlc.wlans[c.wlan], a = c.ap && L.aps[c.ap];
  const head = '<div class="wf-detailhead">' + link('« Clients', 'mon/clients') + '<h2 tabindex="-1">' + esc(c.mac) + '</h2><span>' + esc(c.name) + ' · ' + esc(c.kind) + ' · ' + esc(c.os) + '</span></div>';
  if (!c.ap) return head + card('État', '<p>Non associé : ' + esc(c.why || 'sondage en cours') + '</p>');
  const sec = card('Security Information', row('Policy Type', w.sec.wpa ? (w.sec.wpa3 && !w.sec.wpa2 ? 'WPA3' : 'WPA2') : 'N/A') + row('AKM', esc(c.akm)) + row('Cipher', c.akm === 'Open' ? 'None' : 'CCMP (AES)') + row('PMF (802.11w)', c.pmf && w.sec.pmf !== 'disabled' ? 'Yes' : 'No') + row('EAP Type', /802/.test(c.akm) ? 'EAP-TLS' : 'N/A') + row('RADIUS', c.server ? esc(c.server + ' (' + L.wlc.aaa.servers[c.server].ip + ')') : 'N/A') + row('Web Auth', w.sec.webauth ? (c.state === 'Webauth Pending' ? 'En attente du consentement' : 'Validé') : 'N/A'));
  const prop = card('Client Properties', row('State', stateBadge(c.state) + (c.why ? ' <small>' + esc(c.why) + '</small>' : '')) + row('IPv4 Address', esc(c.ip || '0.0.0.0')) + row('VLAN', esc(c.vlan || '-')) + row('Policy Profile', esc(c.policy || '-')) + row('Switching', c.local ? 'Local (FlexConnect)' : 'Central') + row('User Name', esc(c.user || 'N/A')) + row('Capacités', esc((c.wpa3 ? 'WPA3 ' : '') + (c.pmf ? 'PMF ' : '') + (c.ft ? '802.11r ' : '') + (c.k ? '802.11k ' : '') + (c.v ? '802.11v' : ''))));
  const radio = card('AP Properties', row('AP Name', link(a.name, 'mon/aps/' + a.name)) + row('BSSID', esc(W.bssid(a, c.band, w.id))) + row('SSID', esc(w.ssid)) + row('Band / Channel', BL[c.band] + ' / ' + c.ch + ' (' + c.width + ' MHz)') + row('RSSI (downlink)', Math.round(c.rssi) + ' dBm') + row('RSSI vu par l\'AP (uplink)', Math.round(c.uplink) + ' dBm', c.uplink < c.rssi - 4 ? 'Lien asymétrique : l\'AP émet plus fort que le client. Le client croit la cellule bonne, l\'AP l\'entend mal.' : '') + row('SNR', Math.round(c.snr) + ' dB') + row('Débit PHY', 'MCS ' + Math.max(0, c.mcs) + ' · ' + (c.nssUsed || 1) + ' flux · ' + c.rate + ' Mb/s'));
  const roams = card('Mobility History', c.roams.length ? '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>Heure</th><th>De</th><th>Vers</th><th>Type</th><th>Durée</th><th>11k / 11v</th></tr></thead><tbody>' + c.roams.map(r => '<tr><td>' + W.clock({ time: r.t }).hms + '</td><td>' + esc(r.from) + '</td><td>' + esc(r.to) + '</td><td>' + esc(r.type) + '</td><td>' + r.ms + ' ms</td><td>' + (r.k ? 'oui' : 'non') + ' / ' + (r.v ? 'oui' : 'non') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="wf-empty">Aucune itinérance depuis l\'association.</p>');
  const hear = W.heard(L, c).filter(n => n.w.name === c.wlan);
  const ear = card('Ce que le client entend sur ' + w.ssid, '<div class="wf-bars">' + hear.map(n => '<div class="wf-bar' + (n.x.ap === c.ap && n.x.band === c.band ? ' cur' : n.rssi > c.rssi + 6 ? ' hot' : '') + '"><span>' + esc(n.x.ap) + ' · ' + BL[n.x.band] + ' ch ' + n.x.ch + '</span><i style="--v:' + Math.max(2, Math.min(100, Math.round((n.rssi + 95) * 2.2))) + '%"></i><b>' + Math.round(n.rssi) + ' dBm</b></div>').join('') + '</div>' +
    (hear.some(n => n.rssi > c.rssi + 6) ? '<p class="wf-warn">Un AP est entendu plus de 6 dB au-dessus de l\'AP courant : le client devrait changer d\'AP mais attend son propre seuil (' + c.roam + ' dBm). C\'est une itinérance « collante ».</p>' : '<p class="wf-note">Le client est sur le meilleur AP disponible (marge de 6 dB).</p>'));
  return head + '<div class="wf-actions">' + btn('Deauthenticate', 'deauth', { mac: c.mac }, 'danger') + '</div><div class="wf-grid2">' + prop + radio + sec + ear + roams + '</div>';
}

// ------------------------------------------------------------------ Monitoring : radios et plan RF
function radioStats(L, b, st) {
  const rows = W.radiosOf(L, b).map(x => ({ cls: x.cci.length ? 'wf-rowbad' : x.util >= 50 ? 'wf-rowwarn' : '', cells: [cell(link(x.ap, 'mon/aps/' + x.ap + '/interfaces'), x.ap), x.a.floor, cell(x.ch + (x.auto ? '*' : ''), x.ch), x.width + ' MHz', cell(x.level + ' (' + x.dbm + ' dBm)' + (x.pauto ? '*' : ''), x.dbm), x.profile || 'Global Config', cell(x.util + ' %', x.util), x.clients.length + (L.match && b === '5' ? x.a.crowd : 0), cell(x.cci.length ? x.cci.map(c => c.ap + ' (' + Math.round(c.rssi) + ')').join(', ') : '—', x.cci.length), x.ss.map(s => s.wlan).join(', ') || '—'] }));
  return tabs([['24', '2.4 GHz'], ['5', '5 GHz'], ['6', '6 GHz']], b, 'mon/radio') + table('radio' + b, ['AP Name', 'Site', 'Channel', 'Width', 'Tx Power', 'RF Profile', 'Channel Util.', 'Clients', 'Co-channel APs (dBm)', 'WLANs diffusés'], rows, st);
}
function rfMap(L, floor, band, sel) {
  const F = W.FLOORS[floor], b = band;
  const sc = Math.min(720 / F.w, 330 / F.h), X = x => 20 + x * sc, Y = y => 20 + y * sc;
  const layer = L.ui.layer || 'coverage';
  let s = '';
  F.rooms.forEach(([x, y, w, h, n]) => { s += '<rect x="' + X(x) + '" y="' + Y(y) + '" width="' + w * sc + '" height="' + h * sc + '" class="wf-mroom"/><text x="' + (X(x) + 6) + '" y="' + (Y(y + h) - 6) + '" class="wf-mrl">' + esc(n) + '</text>'; });
  const rad = W.radiosOf(L, b).filter(x => x.a.floor === floor);
  if (layer !== 'clients') rad.forEach(x => {
    const d = Math.pow(10, (x.dbm + 67 - W.BAND[b].pl1) / (10 * F.n)), d82 = Math.pow(10, (x.dbm + 82 - W.BAND[b].pl1) / (10 * F.n));
    const hue = b === '24' ? ({ 1: 200, 6: 130, 11: 30 })[x.ch] || 300 : (x.ch * 37) % 360;
    if (layer === 'cci') s += '<circle cx="' + X(x.a.x) + '" cy="' + Y(x.a.y) + '" r="' + d82 * sc + '" class="wf-m82" style="--hue:' + hue + '"/>';
    s += '<circle cx="' + X(x.a.x) + '" cy="' + Y(x.a.y) + '" r="' + d * sc + '" class="wf-mcov' + (sel === x.ap ? ' sel' : '') + '" style="--hue:' + hue + '"/>';
  });
  const pairs = W.cciPairs(L, b, floor);
  pairs.forEach(([p, q, rs, ch]) => { const A = L.aps[p], B = L.aps[q]; s += '<line x1="' + X(A.x) + '" y1="' + Y(A.y) + '" x2="' + X(B.x) + '" y2="' + Y(B.y) + '" class="wf-mcci"/>' + (pairs.length > 5 ? '' : '<text x="' + (X(A.x) + X(B.x)) / 2 + '" y="' + ((Y(A.y) + Y(B.y)) / 2 - 5) + '" class="wf-mccit">ch ' + ch + ' · ' + Math.round(rs) + ' dBm</text>'); });
  if (pairs.length > 5) s += '<text x="24" y="' + (36 + F.h * sc) + '" class="wf-mccit" style="text-anchor:start">' + pairs.length + ' paires d\'AP en interférence co-canal : détail dans Radio Statistics</text>';
  if (layer === 'clients' || layer === 'coverage') Object.values(L.clients).filter(c => c.floor === floor).forEach(c => {
    const a = c.ap && L.aps[c.ap];
    if (a && c.band === b) s += '<line x1="' + X(c.x) + '" y1="' + Y(c.y) + '" x2="' + X(a.x) + '" y2="' + Y(a.y) + '" class="wf-mlink"/>';
    s += '<circle cx="' + X(c.x) + '" cy="' + Y(c.y) + '" r="4" class="wf-mcl ' + (c.state === 'Run' ? 'ok' : c.ap ? 'warn' : 'off') + '"><title>' + esc(c.name + ' · ' + (c.ap ? c.ap + ' · ' + BL[c.band] + ' · ' + Math.round(c.rssi) + ' dBm · ' + c.state : 'non associé')) + '</title></circle>';
  });
  W.aps(L).filter(a => a.floor === floor).forEach(a => {
    const x = rad.find(r => r.a === a);
    s += '<g class="wf-map-ap' + (sel === a.name ? ' sel' : '') + (x && x.cci.length ? ' bad' : '') + (x ? '' : ' off') + '" data-wf-act="map-sel" data-wf-id="' + esc(a.name) + '" tabindex="0" role="button" aria-label="' + esc(a.name + (x ? ', canal ' + x.ch + ', ' + x.dbm + ' dBm' : ', radio coupée')) + '"><rect x="' + (X(a.x) - 11) + '" y="' + (Y(a.y) - 11) + '" width="22" height="22" rx="6"/><circle cx="' + X(a.x) + '" cy="' + Y(a.y) + '" r="3.5"/><text x="' + X(a.x) + '" y="' + (Y(a.y) - 16) + '" class="wf-mapn">' + esc(a.name) + '</text><text x="' + X(a.x) + '" y="' + (Y(a.y) + 25) + '" class="wf-maps">' + (x ? 'ch ' + x.ch + (x.width > 20 ? '/' + x.width : '') + ' · ' + x.dbm + ' dBm' : 'off') + '</text></g>';
  });
  const fs = Object.keys(W.FLOORS).map(k => [k, W.FLOORS[k].name]);
  const x = sel && W.rf(L)[sel + '|' + b], ap = sel && L.aps[sel];
  let side = '<p class="wf-note">Clique sur un point d\'accès pour l\'inspecter et régler sa radio.</p>';
  if (ap && ap.floor === floor) {
    const r = ap.radios[b];
    side = '<h3>' + esc(ap.name) + '</h3><p class="wf-note">' + esc(ap.loc) + '</p>' + (x ? '<dl class="wf-dl"><dt>Canal</dt><dd>' + x.ch + (x.auto ? ' (DCA)' : ' (custom)') + (W.isDfs(x.ch) && b === '5' ? ' · DFS' : '') + '</dd><dt>Largeur</dt><dd>' + x.width + ' MHz</dd><dt>Puissance</dt><dd>' + x.dbm + ' dBm, niveau ' + x.level + (x.pauto ? ' (TPC)' : ' (custom)') + '</dd><dt>Utilisation</dt><dd>' + x.util + ' %</dd><dt>Voisins co-canal</dt><dd>' + (x.cci.map(c => esc(c.ap) + ' ' + Math.round(c.rssi) + ' dBm').join('<br>') || 'aucun') + '</dd><dt>Voisins entendus</dt><dd>' + x.nb.length + '</dd><dt>WLAN</dt><dd>' + (x.ss.map(z => esc(z.wlan)).join(', ') || 'aucun') + '</dd></dl>' : '<p>Radio ' + BL[b] + ' désactivée.</p>') +
      (r ? '<div data-wf-form="radio" data-wf-id="' + esc(ap.name) + '" data-wf-band="' + b + '">' + row('Admin', toggle('admin', r.admin, r.admin ? 'Enabled' : 'Disabled')) + row('Canal', select('chMode', [['auto', 'Global (DCA)'], ['custom', 'Custom']], r.chMode, 'Assignation du canal') + select('ch', W.BAND[b].chans, r.chMode === 'auto' ? r.dca : r.ch, 'Canal')) + (b === '24' ? '' : row('Largeur', select('width', [20, 40, 80, 160], r.width, 'Largeur'))) + row('Puissance', select('pwrMode', [['auto', 'Global (TPC)'], ['custom', 'Custom']], r.pwrMode, 'Assignation de puissance') + select('level', [1, 2, 3, 4, 5, 6, 7, 8].map(l => [l, l + ' · ' + W.levelDbm(b, l) + ' dBm']), r.level, 'Niveau')) + btn('Appliquer', 'radio', { id: ap.name, band: b }, 'pri') + '</div>' : '');
  }
  return '<div class="wf-maptools"><label>Étage ' + '<select class="wf-in" data-wf-act-change="map-floor" aria-label="Étage">' + fs.map(([k, n]) => '<option value="' + k + '"' + (k === floor ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></label>' +
    tabs([['24', '2.4 GHz'], ['5', '5 GHz'], ['6', '6 GHz']], b, 'mon/map/' + floor) +
    '<div class="wf-seg" role="group" aria-label="Calque">' + [['coverage', 'Couverture -67 dBm'], ['cci', 'Portée CCA -82 dBm'], ['clients', 'Clients']].map(([k, t]) => '<button type="button" class="wf-segb' + (layer === k ? ' on' : '') + '" aria-pressed="' + (layer === k) + '" data-wf-act="map-layer" data-wf-id="' + k + '">' + t + '</button>').join('') + '</div></div>' +
    '<div class="wf-mapwrap"><svg class="wf-map" viewBox="0 0 ' + (40 + F.w * sc) + ' ' + (40 + F.h * sc) + '" role="img" aria-label="Plan RF ' + esc(F.name) + '">' + s + '</svg><aside class="wf-mapside" aria-live="polite">' + side + '</aside></div>' +
    '<p class="wf-note">Modèle de propagation : perte à 1 m + 10·n·log10(d), n = ' + F.n + ' pour ce bâtiment. Deux AP sur des canaux qui se recouvrent et qui s\'entendent au-dessus de -82 dBm partagent le temps d\'antenne : c\'est l\'interférence co-canal (trait rouge).</p>';
}

// ------------------------------------------------------------------ Configuration : WLANs
function wlanList(L, st) {
  const rows = Object.values(L.wlc.wlans).sort((a, b) => a.id - b.id).map(w => ({ cells: [cell(badge(w.enabled ? 'UP' : 'DOWN', w.enabled ? 'ok' : 'bad') + ' ' + btn(w.enabled ? 'Disable' : 'Enable', 'wlan-toggle', { id: w.name }, 'sm'), w.enabled ? 1 : 0), cell(link(w.name, 'cfg/wlans/' + w.name + '/general'), w.name), w.id, w.ssid, W.secStr(w), ['24', '5', '6'].filter(b => w.radio[b]).map(b => BL[b]).join(', ')] }));
  return table('wlans', ['Status', 'Name', 'ID', 'SSID', 'Security', 'Radio Policy'], rows, st, { tools: btn('+ Add', 'modal', { id: 'wlan-new' }, 'pri') });
}
function wlanEdit(L, name, tab, sub) {
  const w = L.wlc.wlans[name]; if (!w) return '<p class="wf-empty">WLAN introuvable.</p>';
  const s = w.sec, T = [['general', 'General'], ['security', 'Security'], ['advanced', 'Advanced']];
  tab = tab || 'general';
  let body = '';
  const where = Object.values(W.rf(L)).filter(x => x.ss.some(z => z.wlan === w.name));
  const diff = card('Diffusion effective', where.length ? '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>AP</th><th>Bande</th><th>Canal</th><th>Policy profile appliqué</th><th>Tag</th></tr></thead><tbody>' + where.sort((p, q) => p.ap.localeCompare(q.ap) || p.band.localeCompare(q.band)).map(x => { const z = x.ss.find(y => y.wlan === w.name); return '<tr class="' + (z.policy === 'default-policy-profile' ? 'wf-rowwarn' : '') + '"><td>' + esc(x.ap) + '</td><td>' + BL[x.band] + '</td><td>' + x.ch + '</td><td>' + esc(z.policy) + '</td><td>' + esc(x.a.ptag) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="wf-note">Ligne orange : SSID diffusé via le default-policy-tag, donc dans le VLAN du default-policy-profile.</p>' : '<p class="wf-empty">Ce WLAN n\'est diffusé par aucune radio (WLAN DOWN, absent des policy tags ou profil de stratégie désactivé).</p>');
  if (tab === 'general') body = diff + card('General', row('Profile Name', input('name', w.name, { ro: true })) + row('SSID', input('ssid', w.ssid, { ro: true })) + row('WLAN ID', input('id', w.id, { ro: true })) + row('Status', toggle('enabled', w.enabled, 'Enabled')) + row('Broadcast SSID', toggle('bcast', !w.hidden, 'Enabled'), 'Masquer un SSID ne protège rien : il reste visible dans les requêtes de sonde des clients.') +
    row('Radio Policy', ['24', '5', '6'].map(b => check('r' + b, w.radio[b], BL[b])).join(' '), w.radio[6] && !W.sixOk(w) ? '<b>Attention</b> : le 6 GHz exige WPA3 (ou OWE) avec PMF obligatoire. Ce WLAN n\'y sera pas diffusé.' : 'Le 6 GHz n\'accepte que WPA3-Personal (SAE), WPA3-Enterprise ou OWE, PMF obligatoire.'));
  if (tab === 'security') {
    sub = sub || 'layer2';
    const st2 = tabs([['layer2', 'Layer2'], ['layer3', 'Layer3'], ['aaa', 'AAA']], sub, 'cfg/wlans/' + w.name + '/security');
    let inner = '';
    if (sub === 'layer2') inner = row('Layer 2 Security Mode', select('mode', [['wpa', 'WPA + WPA2 / WPA3'], ['none', 'None']], s.wpa ? 'wpa' : 'none', 'Mode de sécurité de couche 2')) +
      row('Protected Management Frame', select('pmf', [['disabled', 'Disabled'], ['optional', 'Optional'], ['mandatory', 'Required']], s.pmf, 'PMF')) +
      row('WPA Parameters', check('wpa2', s.wpa2, 'WPA2 Policy') + ' ' + check('wpa3', s.wpa3, 'WPA3 Policy'), 'Mode transition = WPA2 + WPA3 cochés (PSK + SAE). WPA3 seul impose PMF Required.') +
      row('Auth Key Mgmt', [['dot1x', '802.1X'], ['dot1x-sha256', '802.1X-SHA256'], ['psk', 'PSK'], ['sae', 'SAE'], ['owe', 'OWE'], ['ft-dot1x', 'FT + 802.1X'], ['ft-sae', 'FT + SAE'], ['ft-psk', 'FT + PSK']].map(([k, t]) => check('akm-' + k, !!s.akm[k], t)).join(' ')) +
      row('Pre-Shared Key', input('psk', s.psk, { type: 'password', label: 'Clé pré-partagée', ph: '8 à 63 caractères' })) +
      row('Fast Transition', select('ft', [['off', 'Disabled'], ['on', 'Enabled']], s.ft ? 'on' : 'off', '802.11r') + ' ' + check('ftds', s.ftds, 'Over the DS'), '802.11r pré-calcule les clés du prochain AP : itinérance en ~20 ms au lieu d\'un 802.1X complet.');
    if (sub === 'layer3') inner = row('Web Policy', toggle('webauth', s.webauth, 'Enabled'), 'Redirige le client vers un portail captif tant qu\'il n\'a pas consenti ou ne s\'est pas authentifié.') +
      row('Web Auth Parameter Map', select('pmap', [''].concat(Object.keys(L.wlc.pmaps)), s.pmap, 'Parameter map')) + row('Authentication List', input('waList', s.waList, { ph: 'vide pour un portail de consentement' }));
    if (sub === 'aaa') inner = row('Authentication List', select('authList', [''].concat(Object.keys(L.wlc.aaa.authn)), s.authList, 'Liste d\'authentification 802.1X'), 'Liste créée par « aaa authentication dot1x ». Sans elle, aucun client 802.1X ne passe.') + row('Local EAP Authentication', toggle('leap', false, 'Disabled'));
    body = st2 + card('Security » ' + sub, '<div data-wf-form="wlan-sec" data-wf-id="' + esc(w.name) + '" data-wf-sub="' + sub + '">' + inner + '</div>') + (w.enabled ? '<p class="wf-warn">Le WLAN est actif : la modification de sécurité le désactive puis le réactive (déconnexion des clients).</p>' : '');
  }
  if (tab === 'advanced') body = card('Advanced', row('802.11k Neighbor List', toggle('k', w.k, 'Enabled'), 'Le client reçoit à l\'association la liste des AP voisins : il scanne moins de canaux avant de changer d\'AP.') + row('Dual Band Neighbor List', toggle('kDual', w.kDual, 'Enabled')) +
    row('BSS Transition (802.11v)', toggle('bss', w.bss, 'Enabled'), 'Permet au réseau de suggérer un meilleur AP au client (BSS Transition Management).') +
    row('P2P Blocking Action', select('peer', [['', 'Disabled'], ['drop', 'Drop'], ['forward-upstream', 'Forward-UpStream']], w.peer, 'Blocage pair à pair'), 'Drop : deux clients du même SSID ne peuvent pas se parler via le contrôleur (isolation des invités).'));
  const form = tab === 'security' ? body : '<div data-wf-form="wlan-' + tab + '" data-wf-id="' + esc(w.name) + '">' + body + '</div>';
  return '<div class="wf-detailhead">' + link('« WLANs', 'cfg/wlans') + '<h2 tabindex="-1">Edit WLAN · ' + esc(w.name) + '</h2>' + badge(w.enabled ? 'UP' : 'DOWN', w.enabled ? 'ok' : 'bad') + '</div>' + tabs(T, tab, 'cfg/wlans/' + w.name) + form +
    '<div class="wf-actions">' + btn('Update &amp; Apply to Device', 'wlan-apply', { id: w.name, tab, sub: sub || '' }, 'pri') + btn('Delete', 'wlan-del', { id: w.name }, 'danger') + '</div>';
}

// ------------------------------------------------------------------ Configuration : profils de stratégie
function policyList(L, st) {
  const rows = Object.values(L.wlc.policies).map(p => ({ cells: [cell(badge(p.enabled ? 'Enabled' : 'Disabled', p.enabled ? 'ok' : 'bad'), p.enabled ? 1 : 0), cell(link(p.name, 'cfg/policy/' + p.name), p.name), p.desc, p.vlan, p.central ? 'Central' : 'Local', p.aaaOverride ? 'Oui' : 'Non', Object.entries(L.wlc.ptags).filter(([, t]) => t.some(e => e[1] === p.name)).map(([n]) => n).join(', ') || '—'] }));
  return table('policy', ['Status', 'Policy Profile Name', 'Description', 'VLAN', 'Switching', 'AAA Override', 'Utilisé par'], rows, st, { tools: btn('+ Add', 'modal', { id: 'policy-new' }, 'pri') });
}
function policyEdit(L, name) {
  const p = L.wlc.policies[name]; if (!p) return '<p class="wf-empty">Profil introuvable.</p>';
  return '<div class="wf-detailhead">' + link('« Policy', 'cfg/policy') + '<h2 tabindex="-1">Edit Policy Profile · ' + esc(p.name) + '</h2></div><div data-wf-form="policy" data-wf-id="' + esc(p.name) + '"><div class="wf-grid2">' +
    card('General', row('Description', input('desc', p.desc)) + row('Status', toggle('enabled', p.enabled, 'Enabled')) + row('WLAN Switching Policy', check('central', p.central, 'Central Switching') + ' ' + check('centralDhcp', p.centralDhcp, 'Central DHCP'), 'Décoché = commutation locale FlexConnect : le trafic sort sur le VLAN du port de l\'AP, sans remonter au contrôleur. Le changement exige un profil désactivé.')) +
    card('Access Policies', row('VLAN/VLAN Group', input('vlan', p.vlan, { label: 'VLAN' }), 'Numéro ou nom de VLAN. En commutation locale, un nom doit être traduit par le profil Flex du site.')) +
    card('Advanced', row('Session Timeout (sec)', input('session', p.session, { type: 'number' })) + row('Idle Timeout (sec)', input('idle', p.idle, { type: 'number' }))) +
    card('AAA Policy', row('Allow AAA Override', toggle('aaaOverride', p.aaaOverride, 'Enabled'), 'Laisse le serveur RADIUS imposer VLAN, ACL ou durée de session par utilisateur.') + row('NAC State', toggle('nac', p.nac, 'Enabled'), 'Indispensable pour accepter les changements d\'autorisation (CoA) de l\'ISE ou du NAC.')) +
    '</div></div><div class="wf-actions">' + btn('Update &amp; Apply to Device', 'policy-apply', { id: p.name }, 'pri') + btn('Delete', 'policy-del', { id: p.name }, 'danger') + '</div>';
}

// ------------------------------------------------------------------ Configuration : tags
function tagsView(L, kind, name, st) {
  const T = [['policy', 'Policy'], ['site', 'Site'], ['rf', 'RF'], ['ap', 'AP']];
  let body = '';
  if (kind === 'ap') {
    const rows = W.aps(L).map(a => ({ cells: [cell(link(a.name, 'mon/aps/' + a.name), a.name), a.eth, a.ptag, a.stag, a.rtag, a.src] }));
    body = '<p class="wf-note">Affectation statique des tags par adresse MAC Ethernet (équivalent CLI : <code>ap &lt;mac&gt;</code> puis <code>policy-tag</code>, <code>site-tag</code>, <code>rf-tag</code>). Pour modifier, ouvre la fiche de l\'AP.</p>' + table('aptags', ['AP Name', 'Ethernet MAC', 'Policy Tag', 'Site Tag', 'RF Tag', 'Source'], rows, st);
  } else if (!name) {
    const src = kind === 'policy' ? L.wlc.ptags : kind === 'site' ? L.wlc.stags : L.wlc.rtags, key = kind === 'policy' ? 'ptag' : kind === 'site' ? 'stag' : 'rtag';
    const rows = Object.entries(src).map(([n, t]) => ({ cells: [cell(link(n, 'cfg/tags/' + kind + '/' + n), n), kind === 'policy' ? (n === 'default-policy-tag' && !t.length ? 'WLAN ID 1-16 → default-policy-profile (implicite)' : t.map(e => e[0] + ' → ' + e[1]).join(', ')) : kind === 'site' ? (t.local ? 'Local · ' : 'Flex (' + t.flex + ') · ') + t.ap : ['24', '5', '6'].map(b => BL[b] + ' : ' + (t[b] || 'Global')).join(' · '), Object.values(L.aps).filter(a => a[key] === n).length] }));
    body = table('tag' + kind, ['Name', 'Contenu', 'AP'], rows, st, { tools: btn('+ Add', 'modal', { id: 'tag-new', kind }, 'pri') });
  } else if (kind === 'policy') {
    const t = L.wlc.ptags[name] || [];
    body = card('WLAN-POLICY Maps · ' + name, (name === 'default-policy-tag' ? '<p class="wf-warn">Le tag par défaut, tant qu\'il est vide, associe implicitement chaque WLAN d\'ID 1 à 16 au default-policy-profile (VLAN 1). Un AP qui rejoint sans tag diffuse donc vos SSID… dans le mauvais VLAN.</p>' : '') +
      '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>WLAN Profile</th><th>Policy Profile</th><th></th></tr></thead><tbody>' + t.map(([wn, pn]) => '<tr><td>' + esc(wn) + '</td><td>' + esc(pn) + '</td><td>' + btn('Remove', 'ptag-del', { id: name, w: wn, p: pn }, 'sm danger') + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="wf-inline" data-wf-form="ptag-add" data-wf-id="' + esc(name) + '">' + select('w', Object.keys(L.wlc.wlans), '', 'WLAN') + select('p', Object.keys(L.wlc.policies), '', 'Policy') + btn('+ Map', 'ptag-add', { id: name }, 'pri') + '</div>');
  } else if (kind === 'site') {
    const t = L.wlc.stags[name];
    body = card('Edit Site Tag · ' + name, '<div data-wf-form="stag" data-wf-id="' + esc(name) + '">' + row('Description', input('desc', t.desc)) + row('AP Join Profile', select('ap', Object.keys(L.wlc.apProfiles), t.ap, 'Profil de jonction')) + row('Enable Local Site', toggle('local', t.local, 'Enabled'), 'Désactivé = site distant : les AP passent en FlexConnect et appliquent le profil Flex.') + row('Flex Profile', select('flex', Object.keys(L.wlc.flex), t.flex, 'Profil Flex')) + btn('Update &amp; Apply to Device', 'stag', { id: name }, 'pri') + '</div>');
  } else {
    const t = L.wlc.rtags[name], opts = b => [['', 'Global Config']].concat(Object.values(L.wlc.rfp).filter(p => p.band === b).map(p => [p.name, p.name + (p.enabled ? '' : ' (shutdown)')]));
    body = card('Edit RF Tag · ' + name, '<div data-wf-form="rtag" data-wf-id="' + esc(name) + '">' + row('Description', input('desc', t.desc)) + ['5', '24', '6'].map(b => row(BL[b] + ' Band RF Profile', select('b' + b, opts(b), t[b], 'Profil RF ' + BL[b]))).join('') + '<p class="wf-note">Un profil RF à l\'état shutdown est ignoré : les radios retombent sur la configuration globale.</p>' + btn('Update &amp; Apply to Device', 'rtag', { id: name }, 'pri') + '</div>');
  }
  return tabs(T, kind, 'cfg/tags') + (name ? link('« liste des tags ' + kind, 'cfg/tags/' + kind) : '') + body;
}

// ------------------------------------------------------------------ Configuration : profils RF
function rfList(L, st) {
  const rows = Object.values(L.wlc.rfp).map(p => ({ cells: [cell(badge(p.enabled ? 'Up' : 'Down', p.enabled ? 'ok' : 'bad'), p.enabled ? 1 : 0), cell(link(p.name, 'cfg/rf/' + p.name), p.name), BL[p.band], p.desc, p.band === '24' ? 20 : p.width, p.channels.length, p.txMin + ' / ' + p.txMax + ' dBm', p.builtin ? 'Défaut' : 'Personnalisé'] }));
  return table('rf', ['State', 'RF Profile Name', 'Band', 'Description', 'Width', 'DCA channels', 'TPC min / max', 'Type'], rows, st, { tools: btn('+ Add', 'modal', { id: 'rf-new' }, 'pri') });
}
function rfEdit(L, name) {
  const p = L.wlc.rfp[name]; if (!p) return '<p class="wf-empty">Profil RF introuvable.</p>';
  const ro = p.builtin;
  const rates = '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>Data Rate</th><th>État</th></tr></thead><tbody>' + W.RATES[p.band].map(r => '<tr><td>' + r + ' Mbps</td><td>' + select('rate-' + r, [['mandatory', 'Mandatory'], ['supported', 'Supported'], ['disable', 'Disabled']], p.rates[r], 'Débit ' + r) + '</td></tr>').join('') + '</tbody></table></div>';
  const chans = W.BAND[p.band].chans.map(c => check('ch-' + c, p.channels.includes(c), String(c) + (p.band === '5' && W.isDfs(c) ? '*' : '') + (p.band === '5' && W.isWeather(c) ? '⛈' : ''))).join(' ');
  return '<div class="wf-detailhead">' + link('« RF', 'cfg/rf') + '<h2 tabindex="-1">Edit RF Profile · ' + esc(p.name) + '</h2>' + (ro ? badge('profil par défaut, lecture seule', 'info') : '') + '</div><div data-wf-form="rf" data-wf-id="' + esc(p.name) + '"><div class="wf-grid2">' +
    card('General', row('Name', input('name', p.name, { ro: true })) + row('Radio Band', BL[p.band]) + row('Status', toggle('enabled', p.enabled, 'Enabled'), 'Un profil créé en CLI est à l\'état shutdown tant qu\'on ne fait pas « no shutdown ».') + row('Description', input('desc', p.desc))) +
    card('802.11 · Operational Rates', rates + '<p class="wf-note">Désactiver les débits bas réduit la taille effective des cellules et le temps d\'antenne des beacons ; les clients en bord de cellule changent d\'AP plus tôt.</p>') +
    card('RRM · DCA', row('Channel Width', p.band === '24' ? '20 MHz' : select('width', [20, 40, 80, 160, 'best'], p.width, 'Largeur')) + '<div class="wf-chans">' + chans + '</div><p class="wf-note">* canal DFS · ⛈ canaux 120-128 (radars météo, CAC de 10 minutes en ETSI).</p>') +
    card('RRM · TPC', row('Minimum Power Level Assignment (dBm)', input('txMin', p.txMin, { type: 'number' })) + row('Maximum Power Level Assignment (dBm)', input('txMax', p.txMax, { type: 'number' }), 'Plafonner la puissance des AP à celle des clients (≈ 14-15 dBm pour un smartphone) évite les liens asymétriques.')) +
    '</div></div><div class="wf-actions">' + (ro ? '' : btn('Update &amp; Apply to Device', 'rf-apply', { id: p.name }, 'pri') + btn('Delete', 'rf-del', { id: p.name }, 'danger')) + '</div>';
}

// ------------------------------------------------------------------ Configuration : Flex
function flexList(L, st) {
  const rows = Object.entries(L.wlc.flex).map(([n, f]) => ({ cells: [cell(link(n, 'cfg/flex/' + n), n), f.desc, f.native, Object.entries(f.vlans).map(([k, v]) => k + ' → ' + v).join(', ') || '—', Object.entries(L.wlc.stags).filter(([, t]) => !t.local && t.flex === n).map(([k]) => k).join(', ') || '—'] }));
  return table('flex', ['Flex Profile Name', 'Description', 'Native VLAN', 'VLAN name → ID', 'Site tags'], rows, st, { tools: btn('+ Add', 'modal', { id: 'flex-new' }, 'pri') });
}
function flexEdit(L, name) {
  const f = L.wlc.flex[name]; if (!f) return '<p class="wf-empty">Profil Flex introuvable.</p>';
  return '<div class="wf-detailhead">' + link('« Flex', 'cfg/flex') + '<h2 tabindex="-1">Edit Flex Profile · ' + esc(name) + '</h2></div><div class="wf-grid2">' +
    card('General', '<div data-wf-form="flex" data-wf-id="' + esc(name) + '">' + row('Description', input('desc', f.desc)) + row('Native VLAN ID', input('native', f.native, { type: 'number' }), 'VLAN non étiqueté du port de l\'AP : celui de son adresse de gestion.') + btn('Update &amp; Apply to Device', 'flex-apply', { id: name }, 'pri') + '</div>') +
    card('VLAN', '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>VLAN Name</th><th>VLAN ID</th><th></th></tr></thead><tbody>' + Object.entries(f.vlans).map(([k, v]) => '<tr><td>' + esc(k) + '</td><td>' + v + '</td><td>' + btn('Remove', 'flexvlan-del', { id: name, v: k }, 'sm danger') + '</td></tr>').join('') + '</tbody></table></div><div class="wf-inline" data-wf-form="flexvlan" data-wf-id="' + esc(name) + '">' + input('vn', '', { ph: 'VLAN0060', label: 'Nom du VLAN' }) + input('vid', '', { ph: '60', type: 'number', label: 'ID du VLAN' }) + btn('+ Add', 'flexvlan-add', { id: name }, 'pri') + '</div><p class="wf-note">Le VLAN doit aussi être autorisé sur le trunk du commutateur qui alimente l\'AP.</p>') + '</div>';
}

// ------------------------------------------------------------------ Configuration : AAA
function aaaView(L, tab, st) {
  const A = L.wlc.aaa, T = [['servers', 'Servers / Groups'], ['methods', 'AAA Method List'], ['advanced', 'AAA Advanced']];
  let body = '';
  if (tab === 'servers') {
    const srv = Object.entries(A.servers).map(([n, s]) => { const e = Object.values(L.nps).find(x => x.ip === s.ip); const up = e && e.up && e.keys[L.wlc.mgmt] === s.key; return { cells: [n, s.ip, s.auth, s.acct, cell(badge(up ? 'UP' : 'DEAD', up ? 'ok' : 'bad'), up ? 1 : 0), cell(btn('Edit', 'modal', { id: 'radius-edit', name: n }, 'sm') + btn('Delete', 'radius-del', { id: n }, 'sm danger'), '')] }; });
    body = card('RADIUS Servers', table('radius', ['Name', 'Address', 'Auth Port', 'Acct Port', 'State', ''], srv, st, { tools: btn('+ Add', 'modal', { id: 'radius-edit', name: '' }, 'pri') })) +
      card('Server Groups', Object.entries(A.groups).map(([g, m]) => '<div class="wf-group"><h4>' + esc(g) + '</h4><ol class="wf-ord">' + m.map((sn, i) => '<li><span>' + esc(sn) + '</span>' + btn('▲', 'sg-up', { id: g, i }, 'sm', ' aria-label="Monter ' + esc(sn) + '"' + (i ? '' : ' disabled')) + btn('Retirer', 'sg-del', { id: g, s: sn }, 'sm danger') + '</li>').join('') + '</ol><div class="wf-inline" data-wf-form="sg-add" data-wf-id="' + esc(g) + '">' + select('s', Object.keys(A.servers), '', 'Serveur') + btn('+ Assigned', 'sg-add', { id: g }, 'pri') + '</div></div>').join('') +
        '<div class="wf-inline" data-wf-form="sg-new">' + input('g', '', { ph: 'RG-NPS', label: 'Nom du groupe' }) + btn('+ Add Group', 'sg-new', {}, 'pri') + '</div><p class="wf-note">L\'ordre compte : le contrôleur interroge le premier serveur et ne passe au suivant que s\'il ne répond pas. Un refus (Access-Reject) n\'entraîne jamais de bascule.</p>');
  } else if (tab === 'methods') {
    const list = (title, key, label) => card(title, '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>Name</th><th>Type</th><th>Group Type</th><th>Group1</th><th>Group2</th><th></th></tr></thead><tbody>' + (Object.entries(A[key]).map(([n, g]) => '<tr><td>' + esc(n) + '</td><td>' + label + '</td><td>group</td><td>' + esc(g) + '</td><td>N/A</td><td>' + btn('Delete', 'ml-del', { k: key, id: n }, 'sm danger') + '</td></tr>').join('') || '<tr><td colspan="6" class="wf-empty">No items to display</td></tr>') + '</tbody></table></div><div class="wf-inline" data-wf-form="ml-add" data-wf-k="' + key + '">' + input('n', '', { ph: 'Nom de la liste', label: 'Nom' }) + select('g', ['radius'].concat(Object.keys(A.groups)), Object.keys(A.groups)[0] || 'radius', 'Groupe') + btn('+ Add', 'ml-add', { k: key }, 'pri') + '</div>');
    body = list('Authentication', 'authn', 'dot1x') + list('Authorization', 'authz', 'network') + list('Accounting', 'acct', 'identity (start-stop)');
  } else {
    body = card('AAA Interface · Dynamic Authorization (CoA)', '<p class="wf-note">Équivalent CLI : <code>aaa server radius dynamic-author</code>. Seuls les serveurs déclarés ici peuvent envoyer un changement d\'autorisation ou une déconnexion.</p><div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>Client</th><th>Server Key</th><th></th></tr></thead><tbody>' + Object.entries(A.coa).map(([ip]) => '<tr><td>' + esc(ip) + '</td><td>••••••</td><td>' + btn('Delete', 'coa-del', { id: ip }, 'sm danger') + '</td></tr>').join('') + '</tbody></table></div><div class="wf-inline" data-wf-form="coa-add">' + input('ip', '', { ph: '10.20.0.22', label: 'Adresse IP' }) + input('key', '', { type: 'password', ph: 'Clé', label: 'Clé' }) + btn('+ Add', 'coa-add', {}, 'pri') + '</div>') +
      card('Global', row('AAA new-model', toggle('newModel', A.newModel, A.newModel ? 'Enabled' : 'Disabled')) + btn('Apply', 'aaa-global', {}, 'pri'));
    body = '<div data-wf-form="aaa-global">' + body + '</div>';
  }
  return tabs(T, tab, 'cfg/aaa') + body;
}
function webauthView(L, name) {
  const P = L.wlc.pmaps;
  if (!name) return card('Parameter Maps', '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>Name</th><th>Type</th><th>Virtual IPv4</th><th>WLAN</th></tr></thead><tbody>' + Object.entries(P).map(([n, p]) => '<tr><td>' + link(n, 'cfg/webauth/' + n) + '</td><td>' + esc(p.type) + '</td><td>' + esc(n === 'global' ? p.vip || '— (non défini)' : 'hérite de global') + '</td><td>' + esc(Object.values(L.wlc.wlans).filter(w => w.sec.webauth && (w.sec.pmap || 'global') === n).map(w => w.name).join(', ') || '—') + '</td></tr>').join('') + '</tbody></table></div><div class="wf-inline" data-wf-form="pmap-new">' + input('n', '', { ph: 'PM-INVITES', label: 'Nom' }) + btn('+ Add', 'pmap-new', {}, 'pri') + '</div><p class="wf-note">L\'IP virtuelle (souvent 192.0.2.1, non routée) est l\'adresse du portail vue par les clients : sans elle, pas de redirection.</p>');
  const p = P[name]; if (!p) return '<p class="wf-empty">Parameter map introuvable.</p>';
  return link('« Web Auth', 'cfg/webauth') + card('Edit Web Auth Parameter · ' + name, '<div data-wf-form="pmap" data-wf-id="' + esc(name) + '">' + row('Type', name === 'global' ? 'webauth' : select('type', [['webauth', 'webauth'], ['consent', 'consent'], ['webconsent', 'webconsent']], p.type, 'Type')) + (name === 'global' ? row('Virtual IPv4 Address', input('vip', p.vip, { ph: '192.0.2.1' })) : '') + btn('Update &amp; Apply', 'pmap', { id: name }, 'pri') + '</div>');
}
function rrmView(L, b) {
  const g = L.wlc.global[b], rad = W.radiosOf(L, b);
  return tabs([['24', '2.4 GHz'], ['5', '5 GHz'], ['6', '6 GHz']], b, 'cfg/rrm') + '<div class="wf-grid2">' +
    card('Dynamic Channel Assignment', row('Channel Assignment Mode', 'Automatic · intervalle 10 min · ancre 0 h') + row('Global DCA list', esc(g.channels.join(', '))) + row('Radios en DCA', rad.filter(x => x.auto).length + ' / ' + rad.length) + btn('Invoke Channel Update once', 'dca', { band: b }, 'pri') + '<p class="wf-note">Équivalent CLI : <code>ap dot11 ' + W.BAND[b].cli + ' rrm channel-update</code>. DCA recalcule les canaux de toutes les radios en mode Global à partir des voisins entendus.</p>') +
    card('Transmit Power Control', row('Version', 'TPCv1 (seuil -70 dBm)') + row('Radios en TPC', rad.filter(x => x.pauto).length + ' / ' + rad.length) + '<p class="wf-note">TPC baisse la puissance tant que le voisin le plus proche reste entendu à -70 dBm, dans les bornes min/max du profil RF.</p>') + '</div>' +
    card('DCA Channel List (Global Config)', '<div data-wf-form="gdca" data-wf-band="' + b + '"><div class="wf-chans">' + W.BAND[b].chans.map(c => check('ch-' + c, g.channels.includes(c), String(c) + (b === '5' && W.isDfs(c) ? '*' : '') + (b === '5' && W.isWeather(c) ? '⛈' : ''))).join(' ') + '</div>' + (b === '24' ? '' : row('Channel Width (global)', select('width', [20, 40, 80, 160], g.width, 'Largeur globale'))) + btn('Apply', 'gdca', { band: b }, 'pri') + '<p class="wf-note">Liste utilisée par les AP dont le tag RF pointe sur « Global Config ». Un profil RF actif la remplace pour ses AP. En 2,4 GHz, seuls 1, 6 et 11 ne se recouvrent pas.</p></div>') +
    card('Canaux en service', '<div class="wf-chips">' + rad.map(x => '<span class="wf-chip' + (x.cci.length ? ' dup' : '') + '">' + esc(x.ap) + ' · ' + x.ch + (x.width > 20 ? '/' + x.width : '') + '</span>').join('') + '</div>');
}
function apJoinView(L, name) {
  const P = L.wlc.apProfiles;
  if (!name) return card('AP Join Profiles', '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>Name</th><th>SSH</th><th>NTP</th><th>Site tags</th><th>AP</th></tr></thead><tbody>' + Object.entries(P).map(([n, p]) => { const tags = Object.entries(L.wlc.stags).filter(([, t]) => t.ap === n).map(([k]) => k); return '<tr><td>' + link(n, 'cfg/apjoin/' + n) + '</td><td>' + (p.ssh ? badge('Enabled', 'ok') : badge('Disabled', '')) + '</td><td>' + esc(p.ntp || '—') + '</td><td>' + esc(tags.join(', ') || '—') + '</td><td>' + Object.values(L.aps).filter(a => tags.includes(a.stag)).length + '</td></tr>'; }).join('') + '</tbody></table></div><p class="wf-note">Le profil de jonction règle l\'AP lui-même (accès SSH de dépannage, NTP, CAPWAP, LED…) ; il est porté par le tag de site.</p>');
  const p = P[name]; if (!p) return '<p class="wf-empty">Profil introuvable.</p>';
  return link('« AP Join', 'cfg/apjoin') + card('Edit AP Join Profile · ' + name, '<div data-wf-form="apjoin" data-wf-id="' + esc(name) + '">' + row('SSH', toggle('ssh', p.ssh, p.ssh ? 'Enabled' : 'Disabled'), 'Accès SSH aux AP pour le dépannage (show capwap client rcb, debug) ; à restreindre au VLAN d\'administration.') + row('NTP Server', input('ntp', p.ntp, { ph: '10.20.0.5' }), 'Une horloge juste sur l\'AP conditionne la validité des certificats (jonction DTLS) et la lisibilité des journaux.') + (name === 'default-ap-profile' ? '<p class="wf-note">Le profil par défaut reste modifiable, mais un profil dédié évite d\'impacter les AP qui rejoignent sans tag.</p>' : '') + btn('Update &amp; Apply to Device', 'apjoin', { id: name }, 'pri') + '</div>');
}
function vlanView(L) {
  const t = L.wlc.trunk['Port-channel1'];
  return '<div class="wf-grid2">' + card('VLAN', '<div class="wf-tblwrap"><table class="wf-tbl"><thead><tr><th>VLAN ID</th><th>Name</th><th>Sur Po1</th></tr></thead><tbody>' + Object.entries(L.wlc.vlans).map(([id, n]) => '<tr><td>' + id + '</td><td>' + esc(n) + '</td><td>' + (t.allowed === 'all' || t.allowed.includes(+id) ? badge('autorisé', 'ok') : badge('absent', 'bad')) + '</td></tr>').join('') + '</tbody></table></div><div class="wf-inline" data-wf-form="vlan-add">' + input('id', '', { type: 'number', ph: '199', label: 'VLAN ID' }) + input('n', '', { ph: 'INVITES', label: 'Nom' }) + btn('+ Add', 'vlan-add', {}, 'pri') + '</div>') +
    card('Ethernet · Port-channel1 (uplink vers sw-coeur01)', '<div data-wf-form="trunk">' + row('Description', esc(t.desc)) + row('Native VLAN', input('native', t.native, { type: 'number' })) + row('Allowed VLAN', input('allowed', t.allowed === 'all' ? 'all' : W.vlist(t.allowed), { label: 'VLAN autorisés' }), 'Chaque VLAN client commuté centralement doit exister sur le contrôleur ET être autorisé sur ce trunk, sinon les clients restent en IP Learn.') + btn('Update &amp; Apply to Device', 'trunk', {}, 'pri') + '</div>') + '</div>';
}
function logsView(L) {
  const lines = W.show.logging(L).split('\n').slice(4).filter(Boolean);
  return card('Syslog (' + lines.length + ' messages)', lines.length ? '<pre class="wf-log">' + lines.map(l => '<span class="' + (/FAIL|DEAD|failed/.test(l) ? 'bad' : /RUN_STATE|ROAM/.test(l) ? 'ok' : '') + '">' + esc(l) + '</span>').join('\n') + '</pre>' : '<p class="wf-empty">Aucun message depuis l\'ouverture de la session.</p>') + '<p class="wf-note">Les messages apparaissent au fil de tes actions (terminal ou console).</p>';
}

// ------------------------------------------------------------------ Wireless Setup (assistant avancé) : étapes vérifiées sur l'état réel
function setupView(L) {
  const C = L.wlc, aps = W.aps(L);
  const steps = [
    ['WLAN Profile', 'Créer les profils WLAN (SSID, sécurité).', Object.keys(C.wlans).length > 0, 'cfg/wlans', Object.values(C.wlans).map(w => w.name + (w.enabled ? '' : ' (DOWN)')).join(', ')],
    ['Policy Profile', 'VLAN, commutation, AAA override, timeouts.', Object.keys(C.policies).length > 1, 'cfg/policy', Object.keys(C.policies).filter(n => n !== 'default-policy-profile').join(', ') || 'seulement default-policy-profile'],
    ['Policy Tag', 'Associer chaque WLAN à un profil de stratégie.', Object.entries(C.ptags).some(([n, t]) => n !== 'default-policy-tag' && t.length), 'cfg/tags/policy', Object.entries(C.ptags).filter(([n]) => n !== 'default-policy-tag').map(([n, t]) => n + ' (' + t.length + ')').join(', ') || 'aucun'],
    ['AP Join Profile', 'SSH, NTP, CAPWAP : réglages des AP eux-mêmes.', Object.keys(C.apProfiles).length > 1, 'cfg/tags/site', Object.keys(C.apProfiles).join(', ')],
    ['Site Tag', 'Profil de jonction + mode local ou FlexConnect.', Object.keys(C.stags).length > 1, 'cfg/tags/site', Object.entries(C.stags).filter(([n]) => n !== 'default-site-tag').map(([n, t]) => n + (t.local ? '' : ' (Flex)')).join(', ') || 'aucun'],
    ['RF Profile', 'Canaux DCA, largeur, débits, bornes TPC.', Object.values(C.rfp).some(p => !p.builtin && p.enabled), 'cfg/rf', Object.values(C.rfp).filter(p => !p.builtin).map(p => p.name + (p.enabled ? '' : ' (shutdown)')).join(', ') || 'aucun profil personnalisé'],
    ['RF Tag', 'Un profil RF par bande.', Object.keys(C.rtags).length > 1, 'cfg/tags/rf', Object.keys(C.rtags).filter(n => n !== 'default-rf-tag').join(', ') || 'aucun'],
    ['Apply · Tag APs', 'Affecter policy, site et RF tags aux AP.', aps.every(a => a.ptag !== 'default-policy-tag'), 'cfg/tags/ap', aps.filter(a => a.ptag === 'default-policy-tag').map(a => a.name).join(', ') ? 'Encore sur le tag par défaut : ' + aps.filter(a => a.ptag === 'default-policy-tag').map(a => a.name).join(', ') : 'tous les AP ont un tag de stratégie'],
  ];
  const done = steps.filter(s => s[2]).length;
  return '<p class="wf-note">Le modèle « Tags &amp; Profiles » du Catalyst 9800 sépare <b>ce qui est diffusé</b> (policy tag : WLAN + policy profile), <b>où et comment l\'AP fonctionne</b> (site tag : join profile + Flex) et <b>comment sa radio se comporte</b> (RF tag : profils RF). Un AP ne porte que trois étiquettes.</p>' +
    '<div class="wf-progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + steps.length + '" aria-valuenow="' + done + '"><i style="--v:' + Math.round(100 * done / steps.length) + '%"></i><span>' + done + ' / ' + steps.length + ' étapes en place</span></div>' +
    '<ol class="wf-steps">' + steps.map(([t, d, ok, r, v]) => '<li class="' + (ok ? 'ok' : 'todo') + '"><b>' + esc(t) + '</b><span>' + esc(d) + '</span><small>' + esc(v) + '</small>' + link(ok ? 'Voir' : 'Configurer', r) + '</li>').join('') + '</ol>';
}

// ------------------------------------------------------------------ Radioactive Trace : déroulé reconstruit à partir de l'état du client
function traceView(L, mac, st) {
  const c = mac && W.findClient(L, mac);
  const opts = Object.values(L.clients).filter(x => x.on && x.profile).map(x => [x.mac, x.mac + ' · ' + x.name]);
  let out = '';
  if (c) {
    const w = Object.values(L.wlc.wlans).find(x => x.ssid === (c.profile && c.profile.ssid));
    const t = W.clock(L).hms, ln = [];
    const p = (lvl, mod, msg) => ln.push('2026/12/16 ' + t + '.' + String(100 + ln.length * 37).slice(-3) + ' {wncd_x_R0-' + (c.id % 4) + '}{1}: [' + mod + '] [' + (20000 + c.id * 7) + ']: (' + lvl + '): MAC: ' + c.mac + '  ' + msg);
    if (!w) p('note', 'client-orch-sm', 'Probe request for SSID ' + (c.profile ? c.profile.ssid : '?') + ' — no matching WLAN profile');
    else if (!c.ap) { p('note', 'client-orch-sm', 'Probe request received on WLAN ' + w.name); p('info', 'client-orch-sm', 'Association not attempted: ' + (c.why || 'no BSS in range')); }
    else {
      const a = L.aps[c.ap];
      p('note', 'client-orch-sm', 'Association received. BSSID ' + W.dotted(W.bssid(a, c.band, w.id)) + ', WLAN ' + w.name + ', Slot ' + W.BAND[c.band].slot + ' AP ' + a.rmac + ', ' + a.name);
      p('info', 'dot11-validate', 'Dot11 ie validate ext/supp rates. Validation Passed for Supported rates radio_type ' + (c.band === '24' ? 1 : c.band === '5' ? 2 : 3));
      p('info', 'dot11', 'Client capabilities: WPA3=' + (c.wpa3 ? 'Y' : 'N') + ' PMF=' + (c.pmf ? 'Y' : 'N') + ' 11r=' + (c.ft ? 'Y' : 'N') + ' 11k=' + (c.k ? 'Y' : 'N') + ' 11v=' + (c.v ? 'Y' : 'N'));
      p('note', 'dot11', 'dot11 send association response. Sending association response with resp_status_code: 0, AKM ' + c.akm);
      p('info', 'client-orch-state', 'Client state transition: S_CO_ASSOCIATING -> S_CO_L2_AUTH_IN_PROGRESS');
      if (/802\.1X/.test(c.akm)) {
        p('info', 'dot1x', 'Sending EAP Request Identity, EAPOL version 3');
        p('info', 'radius', 'Send Access-Request to ' + (c.server ? L.wlc.aaa.servers[c.server].ip : '(no server)') + ':1812 id 0/' + (40 + c.id) + ', len 389');
        if (c.state === 'Authenticating') {
          if (/certificat/.test(c.why)) { p('info', 'radius', 'Received from id 1812/' + (40 + c.id) + ' ' + L.wlc.aaa.servers[c.server].ip + ':0, Access-Challenge, len 1116 (EAP-TLS server hello + certificate)'); p('info', 'dot1x', 'Received EAPOL packet - Version: 3, EAPOL Type: EAP, EAP Type: TLS, Alert: certificate_expired (45)'); p('err', 'dot1x', 'EAP authentication failed: supplicant rejected server certificate (' + (L.nps[c.server] ? L.nps[c.server].cert : '?') + ', expired)'); p('err', 'dot1x', 'Received EAP-Failure. Authc failure reason: EAP Fail'); }
          else p('err', 'radius', c.why + ' — retransmissions exhausted, no failover candidate left');
        } else { p('info', 'radius', 'Received from ' + L.wlc.aaa.servers[c.server].ip + ', Access-Accept, len 252 (MS-MPPE keys, Session-Timeout)'); p('info', 'dot1x', 'Sending EAP Success. 4-way handshake: M1 sent, M2 received, M3 sent, M4 received'); }
      } else if (c.akm === 'SAE' || c.akm === 'FT-SAE') p('info', 'dot11', 'SAE commit/confirm exchange completed (group 19, H2E)');
      else if (c.akm === 'BADKEY') p('err', 'client-keymgmt', 'Received M2 with invalid MIC: wrong pre-shared key');
      if (c.state !== 'Authenticating') {
        p('info', 'client-orch-state', 'Client state transition: S_CO_L2_AUTH_IN_PROGRESS -> S_CO_IP_LEARN_IN_PROGRESS');
        p('info', 'client-iplearn', 'Policy profile ' + c.policy + ', VLAN ' + c.vlan + (c.local ? ' (FlexConnect local switching)' : ' (central switching)'));
        if (c.state === 'IP Learn') p('err', 'client-iplearn', 'No DHCP offer received: ' + c.why);
        else { p('note', 'client-iplearn', 'Client IP learn successful. Method: DHCP IP: ' + c.ip); p('info', 'client-orch-state', 'Client state transition: S_CO_IP_LEARN_IN_PROGRESS -> ' + (c.state === 'Run' ? 'S_CO_RUN' : 'S_CO_WEBAUTH_PENDING')); }
      }
      c.roams.slice(0, 3).forEach(r => p('info', 'mobility', 'Roam ' + r.from + ' -> ' + r.to + ' (' + r.type + ', ' + r.ms + ' ms)'));
    }
    out = '<pre class="wf-log">' + ln.map(l => '<span class="' + (/\(err\)/.test(l) ? 'bad' : /S_CO_RUN|Accept|successful/.test(l) ? 'ok' : '') + '">' + esc(l) + '</span>').join('\n') + '</pre>';
  }
  return card('Radioactive Trace', '<p class="wf-note">Trace conditionnelle par adresse MAC : le contrôleur journalise chaque étape du client (association, clés, RADIUS, DHCP). C\'est le premier réflexe quand « le Wi-Fi ne marche pas pour un seul utilisateur ».</p><div class="wf-inline" data-wf-form="trace">' + select('mac', [['', 'Choisir une adresse MAC…']].concat(opts), mac || '', 'Adresse MAC') + btn('Generate', 'trace', {}, 'pri') + '</div>' + out);
}

// ------------------------------------------------------------------ Administration : interface de ligne de commande intégrée
function cliView(L, st) {
  return card('Command Line Interface', '<p class="wf-note">Exécute une commande sur wlc01 depuis le navigateur (mode Exec ou Configure). C\'est le même interpréteur que le terminal SSH.</p><div data-wf-form="cli"><div class="wf-seg" role="group" aria-label="Mode">' + ['Exec', 'Configure'].map(m => '<button type="button" class="wf-segb' + (st.cliMode === m ? ' on' : '') + '" aria-pressed="' + (st.cliMode === m) + '" data-wf-act="cli-mode" data-wf-id="' + m + '">' + m + '</button>').join('') + '</div>' +
    '<textarea class="wf-in wf-ta" data-wf-f="cmd" rows="4" aria-label="Commandes" placeholder="' + (st.cliMode === 'Exec' ? 'show wireless summary' : 'wlan Aurora-Interne\n assisted-roaming neighbor-list') + '">' + esc(st.cliText || '') + '</textarea>' + btn('Run Command', 'cli-run', {}, 'pri') + '</div>' + (st.cliOut ? '<pre class="wf-log">' + esc(st.cliOut) + '</pre>' : ''));
}

// ------------------------------------------------------------------ fenêtres modales
function modal(L, id, data) {
  if (id === 'wlan-new') return ['Add WLAN', row('Profile Name', input('name', '', { ph: 'Aurora-Billet' })) + row('SSID', input('ssid', '', { ph: 'Aurora-Billet' })) + row('WLAN ID', input('id', '', { type: 'number', ph: '3' })) + '<p class="wf-note">Un WLAN créé est à l\'état DOWN, en WPA2 + 802.1X par défaut. Règle la sécurité, puis active-le.</p>', 'wlan-create'];
  if (id === 'policy-new') return ['Add Policy Profile', row('Name', input('name', '', { ph: 'PP-INTERNE' })) + row('VLAN', input('vlan', '', { ph: '30' })) + row('Description', input('desc', '')), 'policy-create'];
  if (id === 'tag-new') return ['Add ' + data.kind + ' Tag', row('Name', input('name', '', { ph: data.kind === 'policy' ? 'PT-SIEGE' : data.kind === 'site' ? 'ST-SIEGE' : 'RT-STADE' })) + '<input type="hidden" data-wf-f="kind" value="' + esc(data.kind) + '">', 'tag-create'];
  if (id === 'rf-new') return ['Add RF Profile', row('Name', input('name', '', { ph: 'RF-STADE-5' })) + row('Radio Band', select('band', [['5', '5 GHz'], ['24', '2.4 GHz'], ['6', '6 GHz']], '5', 'Bande')) + row('Description', input('desc', '')), 'rf-create'];
  if (id === 'flex-new') return ['Add Flex Profile', row('Name', input('name', '', { ph: 'FP-BOUTIQUE' })) + row('Native VLAN ID', input('native', '1', { type: 'number' })), 'flex-create'];
  if (id === 'radius-edit') { const s = data.name && L.wlc.aaa.servers[data.name] || { ip: '', auth: 1812, acct: 1813 }; return [(data.name ? 'Edit' : 'Add') + ' RADIUS Server', row('Name', input('name', data.name || '', { ro: !!data.name, ph: 'SRV-NPS02' })) + row('Server Address (IPv4)', input('ip', s.ip, { ph: '10.20.0.22' })) + row('Key', input('key', '', { type: 'password', ph: data.name ? '(inchangée si vide)' : 'secret partagé' })) + row('Auth Port', input('auth', s.auth, { type: 'number' })) + row('Acct Port', input('acct', s.acct, { type: 'number' })), 'radius-save']; }
  return null;
}

// ------------------------------------------------------------------ rendu de page
function page(L, route, st) {
  const P = route.split('/');
  const key = P[0] === 'dashboard' ? 'dashboard' : P[0] + '/' + (P[1] || '');
  let body = '';
  if (key === 'dashboard') body = dashboard(L);
  else if (key === 'mon/aps') body = P[2] ? apDetail(L, P[2], P[3]) : apList(L, st);
  else if (key === 'mon/clients') body = P[2] ? clientDetail(L, P[2]) : clientList(L, st);
  else if (key === 'mon/radio') body = radioStats(L, P[2] || '5', st);
  else if (key === 'mon/map') body = rfMap(L, P[2] || L.ui.floor || 'stade', P[3] || L.ui.band || '5', L.ui.sel);
  else if (key === 'cfg/wlans') body = P[2] ? wlanEdit(L, P[2], P[3], P[4]) : wlanList(L, st);
  else if (key === 'cfg/policy') body = P[2] ? policyEdit(L, P[2]) : policyList(L, st);
  else if (key === 'cfg/tags') body = tagsView(L, P[2] || 'policy', P[3], st);
  else if (key === 'cfg/rf') body = P[2] ? rfEdit(L, P[2]) : rfList(L, st);
  else if (key === 'cfg/flex') body = P[2] ? flexEdit(L, P[2]) : flexList(L, st);
  else if (key === 'cfg/aaa') body = aaaView(L, P[2] || 'servers', st);
  else if (key === 'cfg/webauth') body = webauthView(L, P[2]);
  else if (key === 'cfg/rrm') body = rrmView(L, P[2] || '5');
  else if (key === 'cfg/vlan') body = vlanView(L);
  else if (key === 'cfg/apjoin') body = apJoinView(L, P[2]);
  else if (key === 'cfg/setup') body = setupView(L);
  else if (key === 'ts/logs') body = logsView(L);
  else if (key === 'ts/trace') body = traceView(L, P[2], st);
  else if (key === 'adm/cli') body = cliView(L, st);
  else body = dashboard(L);
  return { title: TITLES[key] || (key === 'cfg/setup' ? 'Configuration » Wireless Setup » Advanced' : key === 'ts/trace' ? 'Troubleshooting » Radioactive Trace' : key === 'adm/cli' ? 'Administration » Command Line Interface' : 'Dashboard'), body };
}
function nav(L, route, st) {
  const q = (st.menu || '').toLowerCase(), cur = route.split('/').slice(0, 2).join('/');
  const hit = (...t) => !q || t.some(x => x.toLowerCase().includes(q));
  return '<label class="wf-menusearch">' + svgI('search') + '<input data-wf-menu value="' + esc(st.menu || '') + '" placeholder="Search Menu Items" aria-label="Rechercher dans le menu"></label>' + NAV.map(([t, sub, ic]) => {
    if (typeof sub === 'string') return hit(t) ? '<button type="button" class="wf-nav' + (route === sub ? ' on' : '') + '" data-wf-act="go" data-wf-to="' + sub + '">' + svgI(ic) + '<span>' + esc(t) + '</span></button>' : '';
    const groups = sub.map(([g, items]) => [g, items.filter(([n]) => hit(t, g, n))]).filter(([, items]) => items.length);
    if (!groups.length) return '';
    return '<div class="wf-navg"><span class="wf-navh">' + svgI(ic) + esc(t) + '</span>' + groups.map(([g, items]) => (g ? '<span class="wf-navsub">' + esc(g) + '</span>' : '') +
      items.map(([n, r]) => '<button type="button" class="wf-nav sub' + (cur === r.split('/').slice(0, 2).join('/') ? ' on' : '') + '"' + (cur === r.split('/').slice(0, 2).join('/') ? ' aria-current="page"' : '') + ' data-wf-act="go" data-wf-to="' + r + '">' + esc(n) + '</button>').join('')).join('') + '</div>';
  }).join('');
}
function shell(L, st) {
  const route = L.ui.route || 'dashboard', pg = page(L, route, st), dirty = W.dirty(L);
  const m = st.modal && modal(L, st.modal.id, st.modal);
  return '<div class="wf-top"><span class="wf-brand">Catalyst 9800-40 Wireless Controller</span><span class="wf-host">wlc01 · IOS XE 17.15.3 · ' + esc(W.clock(L).hms) + ' CET</span><span class="wf-sp"></span>' +
    '<label class="wf-gsearch">' + svgI('search') + '<input data-wf-gsearch placeholder="Search APs and Clients" aria-label="Rechercher un AP ou un client (nom, MAC, IP), Entrée pour ouvrir"></label>' +
    '<span class="wf-user">Welcome <b>adm-ql01</b></span>' +
    '<button type="button" class="wf-save" data-wf-act="go" data-wf-to="dashboard" aria-label="Home" title="Home">' + svgI('home') + '</button>' +
    '<button type="button" class="wf-save' + (dirty ? ' dirty' : '') + '" data-wf-act="save" aria-label="Save Configuration' + (dirty ? ' (modifications non sauvegardées)' : '') + '" title="Save Configuration">' + svgI('save') + (dirty ? '<i aria-hidden="true"></i>' : '') + '</button></div>' +
    '<div class="wf-body"><nav class="wf-side" aria-label="Menu du contrôleur">' + nav(L, route, st) + '</nav><main class="wf-main"><div class="wf-crumb">' + esc(pg.title) + '</div><div class="wf-page">' + pg.body + '</div></main></div>' +
    '<div class="wf-live" role="status" aria-live="polite">' + esc(st.live || '') + '</div>' +
    (m ? '<div class="wf-back"><div class="wf-modal" role="dialog" aria-modal="true" aria-labelledby="wf-mt"><div class="wf-mhead"><h3 id="wf-mt">' + esc(m[0]) + '</h3><button type="button" class="wf-x" data-wf-act="close" aria-label="Fermer">' + svgI('close') + '</button></div><div data-wf-form="modal">' + m[1] + '</div>' + (st.modal.err ? '<p class="wf-err" role="alert">' + esc(st.modal.err) + '</p>' : '') + '<div class="wf-mfoot">' + btn('Cancel', 'close', {}, '') + btn('Apply to Device', m[2], {}, 'pri') + '</div></div></div>' : '') +
    (st.confirm ? '<div class="wf-back"><div class="wf-modal" role="dialog" aria-modal="true" aria-labelledby="wf-ct"><div class="wf-mhead"><h3 id="wf-ct">Confirmation</h3></div><p>' + st.confirm.text + '</p><div class="wf-mfoot">' + btn('No', 'close', {}, '') + btn('Yes', 'confirm', {}, 'pri') + '</div></div></div>' : '');
}

// ------------------------------------------------------------------ actions
function tagAp(L, ap, key, name) {
  if (ap[key] === name) return false;
  ap[key] = name; ap.src = 'Static';
  if (key === 'rtag') ['24', '5', '6'].forEach(b => { if (ap.radios[b] && ap.radios[b].chMode === 'auto') W.dcaOne(L, ap, b); });
  for (const c of Object.values(L.clients)) if (c.ap === ap.name) { c.ap = null; c.state = 'Probing'; }
  W.event(L, 'disjoin', { ap: ap.name }); W.event(L, 'join', { ap: ap.name });
  return true;
}
function vals(form) {
  const o = {};
  if (!form) return o;
  form.querySelectorAll('[data-wf-f]').forEach(x => { o[x.dataset.wfF] = x.type === 'checkbox' ? x.checked : x.value.trim(); });
  return o;
}
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,31}$/;
function mount(el, ctx) {
  const L = ctx.L;
  const doc = el.ownerDocument;
  const st = { q: {}, sort: {}, modal: null, confirm: null, live: '', menu: '', cliMode: 'Exec', cliText: '', cliOut: '' };
  const root = doc.createElement('div'); root.className = 'wf-root'; el.appendChild(root);
  let lastV = -1, alive = true;
  const url = r => 'https://wlc01.aurora.local/webui/#/' + r;
  const form = (k, id) => root.querySelector('[data-wf-form="' + k + '"]' + (id != null ? '[data-wf-id="' + CSS.escape(id) + '"]' : ''));
  function render(focus) {
    const view = root.querySelector('.wf-main'), top = view ? view.scrollTop : 0;
    root.innerHTML = shell(L, st);
    const v = root.querySelector('.wf-main'); if (v && !focus) v.scrollTop = top;
    lastV = L.v;
    if (focus === 'head') { const h = root.querySelector('.wf-page h2') || root.querySelector('.wf-crumb'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
    if (st.modal || st.confirm) { const f = root.querySelector('.wf-modal input:not([readonly]), .wf-modal button'); if (f) f.focus(); }
  }
  function announce(msg, bad) { st.live = msg; if (ctx.toast) ctx.toast((bad ? '⚠ ' : '') + esc(msg)); const z = root.querySelector('.wf-live'); if (z) z.textContent = msg; }
  function go(r, keep) {
    if (typeof r !== 'string' || !r) r = 'dashboard';
    r = r.replace(/^https?:\/\/[^#]*#\//, '');
    L.ui.route = r; if (!keep) { st.modal = null; st.confirm = null; }
    const P = r.split('/');
    if (P[0] === 'mon' && P[1] === 'map') { if (P[2] && W.FLOORS[P[2]]) L.ui.floor = P[2]; if (P[3]) L.ui.band = P[3]; }
    ctx.setUrl(url(r)); render('head');
  }
  function done(msg, bad) { W.settle(L); ctx.changed(); render(); if (msg) announce(msg, bad); }
  function err(msg) { announce(msg, true); }
  function applyRadio(apName, b, f) {
    const ap = L.aps[apName], r = ap && ap.radios[b]; if (!r) return err('Radio introuvable');
    r.admin = !!f.admin;
    if (f.chMode === 'auto') { if (r.chMode !== 'auto') { r.chMode = 'auto'; r.dca = r.ch; } if (r.admin) W.dcaOne(L, ap, b); }
    else { r.chMode = 'custom'; r.ch = +f.ch; r.width = b === '24' ? 20 : W.fitWidth(b, r.ch, +(f.width || 20)); }
    if (f.pwrMode === 'auto') r.pwrMode = 'auto'; else { r.pwrMode = 'custom'; r.level = +f.level; }
    done(apName + ' · ' + BL[b] + ' : configuration radio appliquée');
  }
  function wlanSec(w, sub, f) {
    const s = w.sec;
    if (sub === 'layer2') {
      s.wpa = f.mode === 'wpa'; s.wpa2 = s.wpa && f.wpa2; s.wpa3 = s.wpa && f.wpa3; s.pmf = f.pmf;
      s.akm = {}; ['dot1x', 'dot1x-sha256', 'psk', 'sae', 'owe', 'ft-dot1x', 'ft-sae', 'ft-psk'].forEach(k => { if (s.wpa && f['akm-' + k]) s.akm[k] = true; });
      if (f.psk) { if (f.psk.length < 8 || f.psk.length > 63) return 'La clé pré-partagée doit compter 8 à 63 caractères'; s.psk = f.psk; }
      s.ft = f.ft === 'on'; s.ftds = s.ft && f.ftds;
    } else if (sub === 'layer3') { s.webauth = !!f.webauth; s.pmap = s.webauth ? f.pmap : ''; s.waList = f.waList; }
    else if (sub === 'aaa') s.authList = f.authList;
    return '';
  }
  const A = {
    go: b => go(b.dataset.wfTo),
    sort: b => { const id = b.dataset.wfT, k = +b.dataset.wfK, s = st.sort[id] || { k: 0, d: 1 }; st.sort[id] = { k, d: s.k === k ? -s.d : 1 }; render(); },
    modal: b => { st.modal = { id: b.dataset.wfId, kind: b.dataset.wfKind, name: b.dataset.wfName }; render(); },
    close: () => { st.modal = null; st.confirm = null; render(); },
    confirm: () => { const c = st.confirm; st.confirm = null; if (c) c.fn(); },
    save: () => { W.save(L); done('Configuration sauvegardée (copy running-config startup-config) : [OK]'); },
    'ap-tags': b => {
      const ap = L.aps[b.dataset.wfId], f = vals(form('aptags', ap.name)); let n = 0;
      n += tagAp(L, ap, 'ptag', f.ptag) ? 1 : 0; n += tagAp(L, ap, 'stag', f.stag) ? 1 : 0; n += tagAp(L, ap, 'rtag', f.rtag) ? 1 : 0;
      done(n ? ap.name + ' : tags appliqués, l\'AP se reconnecte au contrôleur' : 'Aucun changement');
    },
    radio: b => applyRadio(b.dataset.wfId, b.dataset.wfBand, vals(form('radio', b.dataset.wfId) && root.querySelector('[data-wf-form="radio"][data-wf-id="' + CSS.escape(b.dataset.wfId) + '"][data-wf-band="' + b.dataset.wfBand + '"]'))),
    deauth: b => { const c = W.findClient(L, b.dataset.wfMac); if (c) { c.ap = null; c.state = 'Probing'; W.event(L, 'deauth', { client: c.name }); } done('Client désauthentifié : il va se réassocier'); },
    'wlan-toggle': b => {
      const w = L.wlc.wlans[b.dataset.wfId];
      if (w.enabled) { w.enabled = false; return done(w.name + ' désactivé'); }
      const v = W.validateWlan(L, w); if (typeof v === 'string') return err(v.replace(/^% /, ''));
      w.enabled = true; done(w.name + ' activé' + (v && v.warn ? ' — ' + v.warn.replace(/%Warning: /g, '') : ''));
    },
    'wlan-apply': b => {
      const w = L.wlc.wlans[b.dataset.wfId], tab = b.dataset.wfTab, sub = b.dataset.wfSub;
      if (tab === 'general') {
        const f = vals(form('wlan-general', w.name));
        const radioChange = ['24', '5', '6'].some(k => !!f['r' + k] !== !!w.radio[k]);
        const apply = () => {
          w.hidden = !f.bcast; ['24', '5', '6'].forEach(k => { w.radio[k] = !!f['r' + k]; });
          if (f.enabled) { const v = W.validateWlan(L, w); if (typeof v === 'string') { w.enabled = false; return done(v.replace(/^% /, ''), true); } w.enabled = true; return done(w.name + ' mis à jour' + (v && v.warn ? ' — ' + v.warn.replace(/%Warning: /g, '') : '')); }
          w.enabled = false; done(w.name + ' mis à jour (désactivé)');
        };
        if (radioChange && w.enabled) { st.confirm = { text: 'Modifier la radio policy impose de désactiver <b>' + esc(w.name) + '</b> : les clients seront déconnectés. Continuer ?', fn: () => { w.enabled = false; apply(); } }; return render(); }
        return apply();
      }
      if (tab === 'security') {
        const f = vals(root.querySelector('[data-wf-form="wlan-sec"]'));
        const apply = () => {
          const was = w.enabled; w.enabled = false;
          const e = wlanSec(w, sub, f); if (e) return done(e, true);
          if (was) { const v = W.validateWlan(L, w); if (typeof v === 'string') return done(v.replace(/^% /, '') + ' — le WLAN reste désactivé', true); w.enabled = true; return done(w.name + ' : sécurité appliquée, WLAN réactivé' + (v && v.warn ? ' — ' + v.warn.replace(/%Warning: /g, '') : '')); }
          done(w.name + ' : sécurité appliquée');
        };
        if (w.enabled) { st.confirm = { text: 'Les paramètres de sécurité ne se modifient que sur un WLAN désactivé. <b>' + esc(w.name) + '</b> va être désactivé puis réactivé : ses clients seront déconnectés. Continuer ?', fn: apply }; return render(); }
        return apply();
      }
      const f = vals(form('wlan-advanced', w.name));
      w.k = !!f.k; w.kDual = !!f.kDual; w.bss = !!f.bss; w.peer = f.peer;
      done(w.name + ' : paramètres avancés appliqués');
    },
    'wlan-create': () => {
      const f = vals(root.querySelector('[data-wf-form="modal"]')), id = +f.id;
      if (!NAME_RE.test(f.name) || !f.ssid) { st.modal.err = 'Nom de profil et SSID obligatoires (lettres, chiffres, . _ -)'; return render(); }
      if (!(id >= 1 && id <= 4096)) { st.modal.err = 'WLAN ID entre 1 et 4096'; return render(); }
      if (L.wlc.wlans[f.name] || Object.values(L.wlc.wlans).some(w => w.id === id)) { st.modal.err = 'Ce nom ou cet ID est déjà utilisé'; return render(); }
      L.wlc.wlans[f.name] = W.mkWlan(f.name, id, f.ssid); st.modal = null;
      go('cfg/wlans/' + f.name + '/security'); done('WLAN ' + f.name + ' créé (DOWN, WPA2 + 802.1X par défaut)');
    },
    'wlan-del': b => {
      const n = b.dataset.wfId;
      if (Object.values(L.wlc.ptags).some(t => t.some(e => e[0] === n))) return err('WLAN encore référencé par un policy tag : retire d\'abord le mapping');
      st.confirm = { text: 'Supprimer le WLAN <b>' + esc(n) + '</b> ?', fn: () => { delete L.wlc.wlans[n]; L.ui.route = 'cfg/wlans'; ctx.setUrl(url('cfg/wlans')); done('WLAN supprimé'); } }; render();
    },
    'policy-create': () => {
      const f = vals(root.querySelector('[data-wf-form="modal"]'));
      if (!NAME_RE.test(f.name) || L.wlc.policies[f.name]) { st.modal.err = 'Nom invalide ou déjà utilisé'; return render(); }
      const p = W.mkPolicy(f.name, f.vlan || '1'); p.desc = f.desc; L.wlc.policies[f.name] = p; st.modal = null;
      go('cfg/policy/' + f.name); done('Profil ' + f.name + ' créé (désactivé : active-le après réglage)');
    },
    'policy-apply': b => {
      const p = L.wlc.policies[b.dataset.wfId], f = vals(form('policy', p.name));
      const sw = !!f.central !== p.central || !!f.centralDhcp !== p.centralDhcp;
      if (sw && p.enabled && f.enabled) return err('Désactive le profil (Status) avant de changer la commutation : le contrôleur l\'exige');
      if (!/^[A-Za-z0-9_-]+$/.test(f.vlan)) return err('VLAN invalide');
      const ses = +f.session, idl = +f.idle; if (!(ses >= 20 && ses <= 86400) || !(idl >= 15 && idl <= 100000)) return err('Timeouts hors plage (session 20-86400 s, idle 15-100000 s)');
      Object.assign(p, { desc: f.desc, central: !!f.central, centralDhcp: !!f.centralDhcp, vlan: f.vlan, session: ses, idle: idl, aaaOverride: !!f.aaaOverride, nac: !!f.nac, enabled: !!f.enabled });
      done(p.name + ' mis à jour');
    },
    'policy-del': b => { const n = b.dataset.wfId; if (n === 'default-policy-profile') return err('Le profil par défaut ne peut pas être supprimé'); if (Object.values(L.wlc.ptags).some(t => t.some(e => e[1] === n))) return err('Profil utilisé par un policy tag'); delete L.wlc.policies[n]; go('cfg/policy'); done('Profil supprimé'); },
    'tag-create': () => {
      const f = vals(root.querySelector('[data-wf-form="modal"]')), T = f.kind === 'policy' ? L.wlc.ptags : f.kind === 'site' ? L.wlc.stags : L.wlc.rtags;
      if (!NAME_RE.test(f.name) || T[f.name]) { st.modal.err = 'Nom invalide ou déjà utilisé'; return render(); }
      T[f.name] = f.kind === 'policy' ? [] : f.kind === 'site' ? { ap: 'default-ap-profile', local: true, flex: 'default-flex-profile', desc: '' } : { 24: '', 5: '', 6: '', desc: '' };
      st.modal = null; go('cfg/tags/' + f.kind + '/' + f.name); done('Tag ' + f.name + ' créé');
    },
    'ptag-add': b => {
      const n = b.dataset.wfId, f = vals(form('ptag-add', n)), t = L.wlc.ptags[n];
      if (!f.w || !f.p) return err('Choisis un WLAN et un profil');
      const i = t.findIndex(e => e[0] === f.w); if (i >= 0) t.splice(i, 1); t.push([f.w, f.p]);
      done(f.w + ' → ' + f.p + ' ajouté à ' + n);
    },
    'ptag-del': b => { const t = L.wlc.ptags[b.dataset.wfId], i = t.findIndex(e => e[0] === b.dataset.wfW && e[1] === b.dataset.wfP); if (i >= 0) t.splice(i, 1); done('Mapping retiré'); },
    stag: b => {
      const n = b.dataset.wfId, t = L.wlc.stags[n], f = vals(form('stag', n)), was = t.local;
      Object.assign(t, { desc: f.desc, ap: f.ap, local: !!f.local, flex: f.flex });
      if (was !== t.local) Object.values(L.aps).filter(a => a.stag === n).forEach(a => { for (const c of Object.values(L.clients)) if (c.ap === a.name) { c.ap = null; c.state = 'Probing'; } W.event(L, 'disjoin', { ap: a.name }); W.event(L, 'join', { ap: a.name }); });
      done(n + ' mis à jour' + (was !== t.local ? ' : les AP redémarrent en mode ' + (t.local ? 'Local' : 'FlexConnect') : ''));
    },
    rtag: b => {
      const n = b.dataset.wfId, t = L.wlc.rtags[n], f = vals(form('rtag', n));
      t.desc = f.desc; ['24', '5', '6'].forEach(k => { t[k] = f['b' + k] || ''; });
      done(n + ' mis à jour');
    },
    'rf-create': () => {
      const f = vals(root.querySelector('[data-wf-form="modal"]'));
      if (!NAME_RE.test(f.name) || L.wlc.rfp[f.name]) { st.modal.err = 'Nom invalide ou déjà utilisé'; return render(); }
      const p = W.mkRf(f.name, f.band); p.desc = f.desc; p.enabled = true; L.wlc.rfp[f.name] = p; st.modal = null;
      go('cfg/rf/' + f.name); done('Profil RF ' + f.name + ' créé');
    },
    'rf-apply': b => {
      const p = L.wlc.rfp[b.dataset.wfId], f = vals(form('rf', p.name));
      const rates = {}; W.RATES[p.band].forEach(r => { rates[r] = f['rate-' + r]; });
      if (!W.RATES[p.band].some(r => rates[r] === 'mandatory')) return err('Au moins un débit doit rester Mandatory');
      const ch = W.BAND[p.band].chans.filter(c => f['ch-' + c]); if (!ch.length) return err('La liste DCA ne peut pas être vide');
      const mn = +f.txMin, mx = +f.txMax; if (!(mn >= -10 && mx <= 30 && mn <= mx)) return err('Bornes TPC invalides (-10 à 30 dBm, min ≤ max)');
      Object.assign(p, { enabled: !!f.enabled, desc: f.desc, rates, channels: ch, txMin: mn, txMax: mx }); if (p.band !== '24') p.width = f.width === 'best' ? 'best' : +f.width;
      done(p.name + ' mis à jour');
    },
    'rf-del': b => { const n = b.dataset.wfId; if (Object.values(L.wlc.rtags).some(t => t[24] === n || t[5] === n || t[6] === n)) return err('Profil RF utilisé par un RF tag'); delete L.wlc.rfp[n]; go('cfg/rf'); done('Profil RF supprimé'); },
    'flex-create': () => { const f = vals(root.querySelector('[data-wf-form="modal"]')); if (!NAME_RE.test(f.name) || L.wlc.flex[f.name]) { st.modal.err = 'Nom invalide ou déjà utilisé'; return render(); } L.wlc.flex[f.name] = { native: +f.native || 1, vlans: {}, desc: '' }; st.modal = null; go('cfg/flex/' + f.name); done('Profil Flex créé'); },
    'flex-apply': b => { const n = b.dataset.wfId, f = vals(form('flex', n)), v = +f.native; if (!(v >= 1 && v <= 4094)) return err('VLAN natif invalide'); Object.assign(L.wlc.flex[n], { desc: f.desc, native: v }); done(n + ' mis à jour'); },
    'flexvlan-add': b => { const n = b.dataset.wfId, f = vals(form('flexvlan', n)), v = +f.vid; if (!f.vn || !(v >= 1 && v <= 4094)) return err('Nom et ID de VLAN obligatoires'); L.wlc.flex[n].vlans[f.vn] = v; done(f.vn + ' → ' + v + ' ajouté'); },
    'flexvlan-del': b => { delete L.wlc.flex[b.dataset.wfId].vlans[b.dataset.wfV]; done('VLAN retiré'); },
    'radius-save': () => {
      const f = vals(root.querySelector('[data-wf-form="modal"]')), S = L.wlc.aaa.servers;
      if (!NAME_RE.test(f.name)) { st.modal.err = 'Nom invalide'; return render(); }
      if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(f.ip)) { st.modal.err = 'Adresse IPv4 invalide'; return render(); }
      if (!S[f.name] && !f.key) { st.modal.err = 'Le secret partagé est obligatoire'; return render(); }
      S[f.name] = Object.assign(S[f.name] || {}, { ip: f.ip, auth: +f.auth || 1812, acct: +f.acct || 1813 }); if (f.key) S[f.name].key = f.key;
      st.modal = null; done('Serveur RADIUS ' + f.name + ' enregistré');
    },
    'radius-del': b => { const n = b.dataset.wfId; delete L.wlc.aaa.servers[n]; Object.values(L.wlc.aaa.groups).forEach(g => { const i = g.indexOf(n); if (i >= 0) g.splice(i, 1); }); done('Serveur supprimé'); },
    'sg-up': b => { const g = L.wlc.aaa.groups[b.dataset.wfId], i = +b.dataset.wfI; if (i > 0) { [g[i - 1], g[i]] = [g[i], g[i - 1]]; } done('Ordre du groupe ' + b.dataset.wfId + ' : ' + g.join(' puis ')); },
    'sg-del': b => { const g = L.wlc.aaa.groups[b.dataset.wfId], i = g.indexOf(b.dataset.wfS); if (i >= 0) g.splice(i, 1); done('Serveur retiré du groupe'); },
    'sg-add': b => { const g = L.wlc.aaa.groups[b.dataset.wfId], f = vals(form('sg-add', b.dataset.wfId)); if (f.s && !g.includes(f.s)) g.push(f.s); done('Serveur ajouté en fin de groupe'); },
    'sg-new': () => { const f = vals(root.querySelector('[data-wf-form="sg-new"]')); if (!NAME_RE.test(f.g) || L.wlc.aaa.groups[f.g]) return err('Nom de groupe invalide ou existant'); L.wlc.aaa.groups[f.g] = []; done('Groupe ' + f.g + ' créé'); },
    'ml-add': b => { const k = b.dataset.wfK, f = vals(root.querySelector('[data-wf-form="ml-add"][data-wf-k="' + k + '"]')); if (!NAME_RE.test(f.n)) return err('Nom de liste invalide'); L.wlc.aaa[k][f.n] = f.g; done('Liste ' + f.n + ' → ' + f.g); },
    'ml-del': b => { delete L.wlc.aaa[b.dataset.wfK][b.dataset.wfId]; done('Liste supprimée'); },
    'coa-add': () => { const f = vals(root.querySelector('[data-wf-form="coa-add"]')); if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(f.ip) || !f.key) return err('Adresse IP et clé obligatoires'); L.wlc.aaa.coa[f.ip] = f.key; done('Client CoA ' + f.ip + ' ajouté'); },
    'coa-del': b => { delete L.wlc.aaa.coa[b.dataset.wfId]; done('Client CoA retiré'); },
    'aaa-global': () => { const f = vals(root.querySelector('[data-wf-form="aaa-global"]')); L.wlc.aaa.newModel = !!f.newModel; done('AAA new-model ' + (L.wlc.aaa.newModel ? 'activé' : 'désactivé')); },
    'pmap-new': () => { const f = vals(root.querySelector('[data-wf-form="pmap-new"]')); if (!NAME_RE.test(f.n) || L.wlc.pmaps[f.n]) return err('Nom invalide ou existant'); L.wlc.pmaps[f.n] = { type: 'webauth', vip: '' }; go('cfg/webauth/' + f.n); done('Parameter map ' + f.n + ' créée'); },
    pmap: b => { const n = b.dataset.wfId, f = vals(form('pmap', n)), p = L.wlc.pmaps[n]; if (n === 'global') { if (f.vip && !/^(\d{1,3}\.){3}\d{1,3}$/.test(f.vip)) return err('Adresse IPv4 invalide'); p.vip = f.vip; } else p.type = f.type; done(n + ' mis à jour'); },
    dca: b => { const k = b.dataset.wfBand, n = W.dca(L, k); W.event(L, 'dca', { band: k === '24' ? '2.4' : k, n }); done('DCA ' + BL[k] + ' : ' + n + ' radios réévaluées'); },
    'vlan-add': () => { const f = vals(root.querySelector('[data-wf-form="vlan-add"]')), id = +f.id; if (!(id >= 2 && id <= 4094)) return err('VLAN ID entre 2 et 4094'); L.wlc.vlans[id] = f.n || 'VLAN' + String(id).padStart(4, '0'); done('VLAN ' + id + ' créé'); },
    trunk: () => {
      const f = vals(root.querySelector('[data-wf-form="trunk"]')), t = L.wlc.trunk['Port-channel1'];
      if (f.allowed !== 'all' && !/^\d+([,-]\d+)*$/.test(f.allowed)) return err('Liste de VLAN invalide (ex. 20,25,30,120,199)');
      t.native = +f.native || 20;
      if (f.allowed === 'all') t.allowed = 'all'; else { const out = []; f.allowed.split(',').forEach(p => { const m = /^(\d+)-(\d+)$/.exec(p); if (m) for (let i = +m[1]; i <= +m[2]; i++) out.push(i); else out.push(+p); }); t.allowed = [...new Set(out)].sort((x, y) => x - y); }
      done('Port-channel1 : VLAN autorisés ' + (t.allowed === 'all' ? 'all' : W.vlist(t.allowed)));
    },
    apjoin: b => { const n = b.dataset.wfId, f = vals(form('apjoin', n)); if (f.ntp && !/^(\d{1,3}\.){3}\d{1,3}$/.test(f.ntp)) return err('Adresse NTP invalide'); Object.assign(L.wlc.apProfiles[n], { ssh: !!f.ssh, ntp: f.ntp }); done(n + ' mis à jour : les AP concernés reçoivent la nouvelle configuration'); },
    gdca: b => {
      const k = b.dataset.wfBand, f = vals(root.querySelector('[data-wf-form="gdca"][data-wf-band="' + k + '"]')), g = L.wlc.global[k];
      const ch = W.BAND[k].chans.filter(c => f['ch-' + c]); if (!ch.length) return err('La liste DCA globale ne peut pas être vide');
      g.channels = ch; if (k !== '24') g.width = +f.width || 20;
      done('Liste DCA globale ' + BL[k] + ' : ' + ch.join(', ') + ' — lance « Invoke Channel Update once » pour l\'appliquer');
    },
    'map-sel': b => { L.ui.sel = b.dataset.wfId; ctx.changed(); render(); },
    'map-layer': b => { L.ui.layer = b.dataset.wfId; render(); },
    trace: () => { const f = vals(root.querySelector('[data-wf-form="trace"]')); if (!f.mac) return err('Choisis une adresse MAC'); go('ts/trace/' + f.mac); },
    'cli-mode': b => { st.cliMode = b.dataset.wfId; render(); },
    'cli-run': () => {
      const f = vals(root.querySelector('[data-wf-form="cli"]')); st.cliText = f.cmd;
      const E = W.engine || G.ENGINE; if (!E) return err('Interpréteur indisponible');
      const S = E.session(L, 'wlc01'), out = [];
      const lines = f.cmd.split('\n').filter(x => x.trim());
      if (st.cliMode === 'Configure') E.exec(S, 'configure terminal');
      for (const l of lines) { const r = E.exec(S, l); out.push(E.prompt(S) + l); if (r.out) out.push(r.out); }
      if (st.cliMode === 'Configure') E.exec(S, 'end');
      st.cliOut = out.join('\n'); done(lines.length + ' commande(s) exécutée(s)');
    },
  };
  function act(name, b) { const f = A[name]; if (f) { try { f(b); } catch (e) { err('Erreur : ' + e.message); } } }
  root.addEventListener('click', e => { const b = e.target.closest('[data-wf-act]'); if (!b || !root.contains(b) || b.disabled) return; if (b.tagName === 'SELECT') return; act(b.dataset.wfAct, b); });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (st.modal || st.confirm)) { e.preventDefault(); st.modal = null; st.confirm = null; render(); return; }
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-wf-gsearch]')) {
      e.preventDefault();
      const v = e.target.value.trim().toLowerCase(); if (!v) return;
      const ap = W.aps(L).find(a => a.name.toLowerCase() === v || a.ip === v || a.rmac === v || a.eth === v) || W.aps(L).find(a => a.name.toLowerCase().includes(v));
      if (ap) return go('mon/aps/' + ap.name);
      const cl = Object.values(L.clients).filter(c => c.ap);
      const c = cl.find(x => x.mac.toLowerCase() === v || x.ip === v) || cl.find(x => (x.name + ' ' + x.mac + ' ' + (x.user || '')).toLowerCase().includes(v));
      if (c) return go('mon/clients/' + c.mac);
      return err('Aucun AP ni client associé ne correspond à « ' + e.target.value.trim() + ' ».');
    }
    const g = e.target.closest && e.target.closest('g[data-wf-act]');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); act(g.dataset.wfAct, g); }
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.matches('[data-wf-q]') || t.matches('[data-wf-menu]')) {
      const pos = t.selectionStart, sel = t.matches('[data-wf-q]') ? '[data-wf-q="' + t.dataset.wfQ + '"]' : '[data-wf-menu]';
      if (t.matches('[data-wf-q]')) st.q[t.dataset.wfQ] = t.value; else st.menu = t.value;
      render(); const n = root.querySelector(sel); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { /* champ sans sélection */ } }
    }
  });
  root.addEventListener('change', e => { const t = e.target; if (t.matches('[data-wf-act-change="map-floor"]')) go('mon/map/' + t.value + '/' + (L.ui.band || '5')); });
  const timer = setInterval(() => {
    if (!alive || L.v === lastV) return;
    const a = doc.activeElement; if (a && root.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) return;
    render();
  }, 1200);
  go(L.ui.route || 'dashboard');
  return { destroy() { alive = false; clearInterval(timer); root.remove(); }, go(r) { go(r); } };
}
W.mount = mount;
W.consoleViews = { page, shell, dashboard, setupView, traceView };
})(typeof window !== 'undefined' ? window : globalThis);

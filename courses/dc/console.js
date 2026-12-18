/* Uptime · Datacenter physique — console DCIM « dcim.aurora.local ».
   Structure et vocabulaire d'une DCIM open source du marché (NetBox 4, interface en français) : organisation, baies et élévations,
   équipements, ports et prises d'alimentation, câbles, circuits, panneaux et arrivées d'alimentation, journal, journal des modifications,
   plus un module « Énergie et froid » (tableau de bord, plan de salle, plan de capacité, simulation de panne, essai de bascule).
   Aucun logo ni marque graphique : seulement la disposition et les libellés. Toute mutation passe par DC.act puis ctx.changed(). */
(function (G) {
'use strict';
const DC = G.DCX;
const T = DC.TYPES;
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = (v, d) => Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d || 0, maximumFractionDigits: d == null ? 1 : d });
const kw = w => nf(w / 1000, 2) + ' kW';
const W = w => nf(Math.round(w), 0) + ' W';
const dt = t => { const d = new Date(t * 1000); const off = (d.getUTCMonth() >= 3 && d.getUTCMonth() <= 9) ? 2 : 1; const x = new Date(+d + off * 3600000); return x.toISOString().slice(0, 10) + ' ' + x.toISOString().slice(11, 16); };

// ------------------------------------------------------------------ pictogrammes (traits simples, aucun logo)
const IC = {
  home: '<path d="m3 11 9-7 9 7M5 9.5V20h5v-6h4v6h5V9.5"/>',
  org: '<path d="M4 21V5l8-3 8 3v16M9 21v-5h6v5M8 8h1m3 0h1m3 0h1M8 12h1m3 0h1m3 0h1"/>',
  rack: '<rect x="5" y="2" width="14" height="20" rx="1.5"/><path d="M8 6h8M8 10h8M8 14h8M8 18h8"/>',
  dev: '<rect x="3" y="5" width="18" height="6" rx="1.5"/><rect x="3" y="13" width="18" height="6" rx="1.5"/><path d="M7 8h1m-1 8h1"/>',
  cable: '<path d="M4 18c4 0 4-12 8-12s4 12 8 12M4 18v3M20 18v3"/>',
  circuit: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
  power: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  ops: '<path d="M6 3h9l4 4v14H6zM9 10h6M9 14h6M9 18h4"/>',
  plug: '<path d="M9 3v5m6-5v5M7 8h10v3a5 5 0 0 1-10 0zm5 8v5"/>',
  snow: '<path d="M12 2v20M4 7l16 10M20 7 4 17M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="m5 16-1 4 4-1L19 8l-3-3L5 16zm9-9 3 3"/>',
  del: '<path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  unlink: '<path d="M10 14a4 4 0 0 0 5.7 0l1.2-1.2M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7M3 3l18 18"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  warn: '<path d="M12 3 2 20h20zM12 9v5m0 3v.5"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  err: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-9v.5"/>',
  map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15m6-12v15"/>',
  gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 14 4-5"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  test: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  book: '<path d="M4 4h10a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 4v16"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  sort: '<path d="M8 4v16m0 0-3-3m3 3 3-3M16 20V4m0 0-3 3m3-3 3 3"/>',
  blank: '<rect x="4" y="9" width="16" height="6" rx="1"/><path d="M7 12h10"/>',
};
const ic = (n, c) => '<svg class="dcx-ic ' + (c || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || '') + '</svg>';

// ------------------------------------------------------------------ navigation (regroupement et libellés d'une DCIM de type NetBox 4)
const NAV = [
  { g: 'Organisation', i: 'org', items: [['dcim/sites', 'Sites'], ['dcim/locations', 'Emplacements']] },
  { g: 'Baies', i: 'rack', items: [['dcim/racks', 'Baies'], ['dcim/rack-elevations', 'Élévations'], ['dcim/rack-reservations', 'Réservations']] },
  { g: 'Équipements', i: 'dev', items: [['dcim/devices', 'Équipements'], ['dcim/device-types', 'Types d\'équipements'], ['dcim/device-roles', 'Rôles d\'équipement']] },
  { g: 'Connexions', i: 'cable', items: [['dcim/cables', 'Câbles'], ['dcim/power-connections', 'Connexions d\'alimentation'], ['dcim/interface-connections', 'Connexions d\'interface']] },
  { g: 'Circuits', i: 'circuit', items: [['circuits/circuits', 'Circuits'], ['circuits/providers', 'Fournisseurs']] },
  { g: 'Alimentation', i: 'power', items: [['dcim/power-panels', 'Panneaux d\'alimentation'], ['dcim/power-feeds', 'Arrivées d\'alimentation']] },
  { g: 'Opérations', i: 'ops', items: [['extras/journal-entries', 'Entrées de journal'], ['core/changelog', 'Journal des modifications']] },
  { g: 'Énergie et froid', i: 'snow', plugin: true, items: [['plugins/energie', 'Tableau de bord'], ['plugins/energie/plan', 'Plan de salle'], ['plugins/energie/capacite', 'Plan de capacité'], ['plugins/energie/simulation', 'Simulation de panne'], ['plugins/energie/essai', 'Essai de bascule']] },
];
const ROLE_CLS = { hyp: 'r-hyp', srv: 'r-srv', sto: 'r-sto', bak: 'r-bak', fw: 'r-fw', sw: 'r-sw', oob: 'r-oob', pp: 'r-pp', pdu: 'r-pdu', ats: 'r-ats', db: 'r-db' };
const SIDE_NAME = { siege: 'Siège — salle S1', stdenis: 'Saint-Denis — Ondalis SDN2', stade: 'Stade — local technique LT-1' };
const siteBySlug = (L, slug) => Object.keys(L.sites).find(k => L.sites[k].slug === slug) || (L.sites[slug] ? slug : null);

// ------------------------------------------------------------------ composants
const badge = (t, k) => '<span class="dcx-badge ' + (k || '') + '">' + esc(t) + '</span>';
const statusBadge = s => badge(DC.STATUS[s] || s, { active: 'ok', planned: 'info', staged: 'info', offline: 'mute', inventory: 'mute', decommissioning: 'warn', failed: 'ko' }[s] || '');
const lk = (t, go) => '<a href="#" class="dcx-lk" data-go="' + esc(go) + '">' + esc(t) + '</a>';
const devLk = n => lk(n, 'dcim/devices/' + n);
const rackLk = r => r ? lk(r, 'dcim/racks/' + r) : '<span class="dcx-mut">—</span>';
const card = (title, body, o) => '<section class="dcx-card' + (o && o.cls ? ' ' + o.cls : '') + '"><header class="dcx-ch"><h2>' + title + '</h2>' + (o && o.right ? '<div class="dcx-chr">' + o.right + '</div>' : '') + '</header><div class="dcx-cb' + (o && o.flush ? ' flush' : '') + '">' + body + '</div></section>';
const attrs = rows => '<table class="dcx-attr"><tbody>' + rows.filter(Boolean).map(([k, v]) => '<tr><th scope="row">' + esc(k) + '</th><td>' + (v === '' || v == null ? '<span class="dcx-mut">—</span>' : v) + '</td></tr>').join('') + '</tbody></table>';
const bar = (pct, label) => { const p = Math.max(0, Math.min(100, pct)); const k = pct > 100 ? 'ko' : pct > 80 ? 'warn' : 'ok'; return '<div class="dcx-bar ' + k + '" role="img" aria-label="' + esc(label || (pct + ' %')) + '"><span style="width:' + p + '%"></span><em>' + nf(pct, 0) + ' %</em></div>'; };
const ban = (k, html) => '<div class="dcx-ban ' + k + '" role="' + (k === 'ko' ? 'alert' : 'status') + '">' + ic(k === 'ko' ? 'err' : k === 'warn' ? 'warn' : k === 'ok' ? 'ok' : 'info') + '<div>' + html + '</div></div>';
const btn = (label, a, o) => '<button type="button" class="dcx-btn ' + ((o && o.k) || '') + '" data-a="' + a + '"' + (o && o.x != null ? ' data-x="' + esc(o.x) + '"' : '') + (o && o.dis ? ' disabled' : '') + (o && o.title ? ' title="' + esc(o.title) + '"' : '') + '>' + (o && o.i ? ic(o.i) : '') + '<span>' + esc(label) + '</span></button>';
const goBtn = (label, go, o) => '<button type="button" class="dcx-btn ' + ((o && o.k) || '') + '" data-go="' + esc(go) + '">' + (o && o.i ? ic(o.i) : '') + '<span>' + esc(label) + '</span></button>';
const field = (form, name, label, V, o) => {
  o = o || {}; const id = 'dcx-' + form + '-' + name; const v = V.fv(form, name, o.v != null ? o.v : '');
  let input;
  if (o.opts) input = '<select id="' + id + '" data-k="' + form + '|' + name + '"' + (o.req ? ' required' : '') + '>' + (o.blank !== false ? '<option value="">' + esc(o.blank || '---------') + '</option>' : '') + o.opts.map(([val, t]) => '<option value="' + esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>';
  else if (o.area) input = '<textarea id="' + id + '" data-k="' + form + '|' + name + '" rows="3">' + esc(v) + '</textarea>';
  else input = '<input id="' + id + '" type="' + (o.type || 'text') + '" data-k="' + form + '|' + name + '" value="' + esc(v) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.req ? ' required' : '') + ' autocomplete="off">';
  return '<div class="dcx-f"><label for="' + id + '">' + esc(label) + (o.req ? ' <b aria-hidden="true">*</b>' : '') + '</label><div>' + input + (o.help ? '<small>' + o.help + '</small>' : '') + '</div></div>';
};
function sortable(V, key, cols, rows, o) {
  o = o || {};
  const st = V.ui.sort[key] || { c: o.c != null ? o.c : 0, d: 1 };
  const q = String(V.ui.q[key] || '').toLowerCase();
  let rs = rows.filter(r => !q || r.txt.toLowerCase().includes(q));
  const c = cols[st.c]; if (c && c.k) rs = rs.slice().sort((a, b) => { const x = a.s[st.c], y = b.s[st.c]; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { numeric: true })) * st.d; });
  const head = cols.map((c2, i) => '<th scope="col"' + (c2.n ? ' class="num"' : '') + (c2.k ? ' aria-sort="' + (st.c === i ? (st.d > 0 ? 'ascending' : 'descending') : 'none') + '"' : '') + '>' + (c2.k ? '<button type="button" class="dcx-sort" data-a="sort" data-x="' + key + ':' + i + '">' + esc(c2.t) + (st.c === i ? (st.d > 0 ? ' ▲' : ' ▼') : '') + '</button>' : esc(c2.t)) + '</th>').join('');
  const body = rs.length ? rs.map(r => '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + '>' + r.h.map((h, i) => '<td' + (cols[i].n ? ' class="num"' : '') + '>' + h + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + cols.length + '" class="dcx-empty">— Aucun résultat —</td></tr>';
  const tools = o.noTools ? '' : '<div class="dcx-tt"><div class="dcx-qs">' + ic('search') + '<input type="search" data-k="' + key + '" value="' + esc(V.ui.q[key] || '') + '" placeholder="Recherche rapide" aria-label="Recherche rapide"></div><span class="dcx-mut">' + (rs.length ? 'Affichage de 1 à ' + rs.length + ' sur ' + rs.length : '0 résultat') + '</span></div>';
  return tools + '<div class="dcx-tw"><table class="dcx-t dcx-t-' + key + '"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
}
function pageHead(V, crumbs, title, buttons, sub) {
  return '<div class="dcx-ph"><nav class="dcx-crumbs" aria-label="Fil d\'Ariane">' + crumbs.map(([t, go]) => go ? lk(t, go) : '<span>' + esc(t) + '</span>').join('<i aria-hidden="true">/</i>') + '</nav><div class="dcx-phr"><div><h1>' + title + '</h1>' + (sub ? '<p class="dcx-sub">' + sub + '</p>' : '') + '</div><div class="dcx-acts">' + (buttons || '') + '</div></div></div>';
}
const tabs = (list, cur) => '<div class="dcx-tabs" role="tablist">' + list.map(([go, t, n]) => '<button type="button" role="tab" aria-selected="' + (cur === go) + '" class="' + (cur === go ? 'on' : '') + '" data-go="' + esc(go) + '">' + esc(t) + (n != null ? '<em>' + n + '</em>' : '') + '</button>').join('') + '</div>';

// ------------------------------------------------------------------ élévation de baie (SVG, face avant ou arrière)
function elevation(L, rack, face, o) {
  o = o || {};
  const R = L.racks[rack]; const U = 16, X = 30, Wd = 200, H = R.u * U;
  const blanks = new Set(R.blanks || []); const free = new Set(DC.freeUnits(L, rack));
  const resv = {}; for (const r of L.reservations.filter(x => x.rack === rack)) for (const u of r.units) resv[u] = r;
  const y = u => 12 + (R.u - u) * U;
  let s = '<svg class="dcx-elev" viewBox="0 0 ' + (Wd + X * 2) + ' ' + (H + 24) + '" role="img" aria-label="Élévation ' + (face === 'rear' ? 'arrière' : 'avant') + ' de ' + rack + '"><title>' + rack + ' — ' + (face === 'rear' ? 'arrière' : 'avant') + '</title>';
  s += '<rect x="' + (X - 6) + '" y="8" width="' + (Wd + 12) + '" height="' + (H + 8) + '" rx="4" class="dcx-ef"/>';
  for (let u = 1; u <= R.u; u++) {
    s += '<text x="' + (X - 10) + '" y="' + (y(u) + 11) + '" class="dcx-eu">' + u + '</text><text x="' + (X + Wd + 10) + '" y="' + (y(u) + 11) + '" class="dcx-eu">' + u + '</text>';
    if (free.has(u)) {
      const r = resv[u];
      if (blanks.has(u)) s += '<rect x="' + X + '" y="' + y(u) + '" width="' + Wd + '" height="' + U + '" class="dcx-eb"><title>U' + u + ' : obturateur</title></rect>';
      else s += '<rect x="' + X + '" y="' + y(u) + '" width="' + Wd + '" height="' + U + '" class="dcx-eo' + (o.highlightOpen && L.racks[rack].site === 'siege' ? ' leak' : '') + '"' + (o.clickable ? ' data-a="elevadd" data-x="' + rack + ':' + u + ':' + face + '" tabindex="0" role="button" aria-label="Ajouter un équipement en U' + u + '"' : '') + '><title>U' + u + ' libre' + (L.racks[rack].site === 'siege' ? ', sans obturateur' : '') + '</title></rect>';
      if (r) s += '<rect x="' + (X + 1) + '" y="' + (y(u) + 1) + '" width="' + (Wd - 2) + '" height="' + (U - 2) + '" class="dcx-er"><title>Réservé #' + r.id + ' : ' + esc(r.desc) + '</title></rect>';
    }
  }
  for (const d of Object.values(L.dev)) {
    if (d.rack !== rack || d.pos == null) continue;
    const Tt = T[d.type]; if (!Tt.u) continue;
    const top = y(d.pos + Tt.u - 1); const h = Tt.u * U;
    const onFace = d.face === face; const full = Tt.depth >= 600;
    if (!onFace && !full) continue;
    const c = DC.compute(L).dev[d.name];
    const off = c && !c.running && !Tt.passive;
    s += '<g class="dcx-ed ' + (ROLE_CLS[d.role] || '') + (onFace ? '' : ' back') + (off ? ' off' : '') + '" data-go="dcim/devices/' + esc(d.name) + '" tabindex="0" role="link" aria-label="' + esc(d.name) + '"><rect x="' + (X + 1) + '" y="' + (top + 1) + '" width="' + (Wd - 2) + '" height="' + (h - 2) + '" rx="2"/>' + (onFace ? '' : '<rect x="' + (X + 1) + '" y="' + (top + 1) + '" width="' + (Wd - 2) + '" height="' + (h - 2) + '" class="dcx-ehatch"/>') + '<text x="' + (X + Wd / 2) + '" y="' + (top + h / 2 + 4) + '">' + esc(d.name) + (off ? ' (éteint)' : '') + '</text><title>' + esc(d.name) + ' — ' + esc(Tt.model) + ' (' + Tt.u + 'U)</title></g>';
  }
  return s + '</svg>';
}

// ------------------------------------------------------------------ cadre
function mount(el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { f: {}, q: {}, sort: {}, modal: null, toasts: [], nav: null, gq: '', acct: false, open: {} };
  const root = document.createElement('div'); root.className = 'dcx-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  const url = () => 'dcim.aurora.local/' + L.ui.route.replace(/^home$/, '') + (L.ui.route === 'home' ? '' : '/');
  const emit = () => ctx.setUrl && ctx.setUrl(url());
  V.go = r => { ui.modal = null; ui.acct = false; L.ui.route = r; render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.dcx-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, okMsg) => {
    try { const r = DC.act(L, op, a); if (okMsg) V.toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'ok'); ctx.changed && ctx.changed(); render(); return r === undefined ? true : r; }
    catch (e) { if (!e.dc) console.error(e); V.toast(esc(e.message), 'ko'); render(); return undefined; }
  };
  V.toast = (h, k) => { const t = { h, k: k || 'info' }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, t.k === 'ko' ? 7000 : 4000); };
  V.F = key => (ui.f[key] = ui.f[key] || {});
  V.fv = (key, f, d) => { const o = ui.f[key]; return o && o[f] !== undefined ? o[f] : d; };
  V.paint = () => render();
  function paintToasts() { const t = root.querySelector('.dcx-toasts'); if (t) t.innerHTML = ui.toasts.map(x => '<div class="dcx-toast ' + x.k + '" role="status">' + ic(x.k === 'ok' ? 'ok' : x.k === 'ko' ? 'err' : 'info') + '<div>' + x.h + '</div></div>').join(''); }
  function navHTML() {
    const cur = L.ui.route;
    const counts = alerts(L).length;
    return '<div class="dcx-brand" data-go="home">' + ic('rack', 'lg') + '<div><b>dcim.aurora.local</b><small>Inventaire des salles</small></div></div>' + NAV.map(g => {
      const active = g.items.some(([go]) => cur === go || cur.startsWith(go + '/'));
      const open = ui.open[g.g] != null ? ui.open[g.g] : active || g.plugin;
      return '<div class="dcx-ng' + (open ? ' open' : '') + '"><button type="button" class="dcx-ngh" data-a="navgrp" data-x="' + esc(g.g) + '" aria-expanded="' + open + '">' + ic(g.i) + '<span>' + esc(g.g) + '</span>' + (g.plugin && counts ? '<em class="dcx-nb" aria-label="' + counts + ' alertes">' + counts + '</em>' : '') + ic('chev', 'xs') + '</button>' + (open ? '<div class="dcx-ngi">' + g.items.map(([go, t]) => { const on = cur === go || (cur.startsWith(go + '/') && !g.items.some(([o]) => o !== go && o.length > go.length && cur.startsWith(o))); return '<button type="button" class="dcx-ni' + (on ? ' on' : '') + '" data-go="' + go + '"' + (on ? ' aria-current="page"' : '') + '>' + esc(t) + '</button>'; }).join('') + '</div>' : '') + '</div>';
    }).join('');
  }
  function topHTML() {
    const res = ui.gq.trim().length >= 2 ? search(L, ui.gq) : null;
    return '<header class="dcx-top"><button type="button" class="dcx-ib dcx-burger" data-a="burger" aria-label="Menu">' + ic('menu') + '</button>' +
      '<div class="dcx-gs">' + ic('search') + '<input type="search" data-k="__gs" value="' + esc(ui.gq) + '" placeholder="Rechercher" aria-label="Recherche globale" autocomplete="off">' +
      (res ? '<div class="dcx-gsr" role="listbox">' + (res.length ? res.slice(0, 12).map(([k, t, go]) => '<button type="button" role="option" data-go="' + esc(go) + '"><small>' + esc(k) + '</small><span>' + esc(t) + '</span></button>').join('') : '<p>Aucun résultat.</p>') + '</div>' : '') + '</div>' +
      '<span class="dcx-ver" title="Version simulée">v4.4 · Simulation</span><span class="dcx-mew"><button type="button" class="dcx-me" data-a="acct" aria-haspopup="true" aria-expanded="' + ui.acct + '">' + ic('user') + '<span>quentin</span>' + ic('chev', 'xs') + '</button>' +
      (ui.acct ? '<div class="dcx-acm" role="menu"><p><b>Quentin</b><small>Exploitation · groupe « dcim-admins »</small></p><button type="button" role="menuitem" data-go="core/changelog">' + ic('clock') + '<span>Mon activité</span></button><button type="button" role="menuitem" data-go="extras/journal-entries">' + ic('book') + '<span>Entrées de journal</span></button><button type="button" role="menuitem" disabled>' + ic('user') + '<span>Se déconnecter</span></button></div>' : '') + '</span></header>';
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae) && ae.dataset && ae.dataset.k) { fsel = '[data-k="' + ae.dataset.k + '"]'; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } }
    const sc = (root.querySelector('.dcx-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 820; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 520);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { page = PAGE(V); } catch (e) { console.error(e); page = ban('ko', 'Erreur serveur 500 : ' + esc(e.message)); }
    root.innerHTML = '<div class="dcx-shell' + (navOpen ? '' : ' navc') + '"><nav class="dcx-side" aria-label="Navigation principale">' + navHTML() + '</nav>' + (narrow && navOpen ? '<div class="dcx-scrim" data-a="burger"></div>' : '') + '<div class="dcx-col">' + topHTML() + '<main class="dcx-main"><div class="dcx-pg">' + page + '</div><footer class="dcx-foot"><span>dcim.aurora.local · ' + esc(dt(L.now)) + '</span><span>Documentation interne · Wiki exploitation</span></footer></main></div></div>' + (ui.modal ? modalHTML(V) : '') + '<div class="dcx-toasts" aria-live="polite"></div>';
    paintToasts(); const m = root.querySelector('.dcx-main'); if (m) m.scrollTop = sc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
    if (ui.modal) { const d = root.querySelector('.dcx-modal [data-autofocus]') || root.querySelector('.dcx-modal select, .dcx-modal input, .dcx-modal button'); if (d && !root.querySelector('.dcx-modal').contains(document.activeElement)) d.focus(); }
  }
  root.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); const a = e.target.closest('[data-a]');
    if (ui.acct && !e.target.closest('.dcx-mew')) { ui.acct = false; if (!g && !a) { render(); return; } }
    if (a && root.contains(a) && !a.disabled && a.tagName !== 'SELECT' && a.tagName !== 'INPUT') { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (g && root.contains(g)) { e.preventDefault(); ui.gq = ''; if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (!t.dataset.k) return; store(t); if (t.dataset.k === '__gs' || !t.dataset.k.includes('|')) render(); });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.k) { store(t); if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio') render(); } });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.acct) { ui.acct = false; render(); } else if (ui.modal) { ui.modal = null; render(); } else if (ui.gq) { ui.gq = ''; render(); } return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('g[data-go], rect[data-a], g[data-a]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.k === '__gs') { const b = root.querySelector('.dcx-gsr [data-go]'); if (b) b.click(); }
  });
  function store(t) {
    const k = t.dataset.k; if (k === '__gs') { ui.gq = t.value; return; }
    const [form, f] = k.split('|'); if (!f) { ui.q[k] = t.value; return; }
    V.F(form)[f] = t.type === 'checkbox' ? t.checked : t.value;
  }
  let ro = null; try { ro = new ResizeObserver(() => { const w = root.clientWidth; if ((w < 820) !== root.classList.contains('narrow')) render(); }); ro.observe(root); } catch (e) { /* sans ResizeObserver */ }
  const refresh = setInterval(() => { if (V.ver !== L.ver && !ui.modal && !root.contains(document.activeElement)) { V.ver = L.ver; render(); } }, 1500);
  V.ver = L.ver; render(); emit();
  return { go: r => { L.ui.route = r; ui.modal = null; render(); emit(); }, destroy() { clearInterval(refresh); try { ro && ro.disconnect(); } catch (e) { /* rien */ } }, V };
}

// ------------------------------------------------------------------ recherche globale
function search(L, q) {
  q = q.toLowerCase(); const out = [];
  for (const d of Object.values(L.dev)) if ((d.name + ' ' + d.serial + ' ' + d.asset + ' ' + T[d.type].model).toLowerCase().includes(q)) out.push(['Équipement', d.name + ' · ' + T[d.type].model, 'dcim/devices/' + d.name]);
  for (const r of Object.keys(L.racks)) if (r.toLowerCase().includes(q)) out.push(['Baie', r + ' · ' + L.sites[L.racks[r].site].name, 'dcim/racks/' + r]);
  for (const f of Object.keys(L.feeds)) if (f.toLowerCase().includes(q)) out.push(['Arrivée d\'alimentation', f, 'dcim/power-feeds/' + f]);
  for (const [k, s] of Object.entries(L.sites)) if ((s.name + ' ' + k).toLowerCase().includes(q)) out.push(['Site', s.name, 'dcim/sites/' + s.slug]);
  for (const c of Object.values(L.circuits)) if (c.cid.toLowerCase().includes(q)) out.push(['Circuit', c.cid, 'circuits/circuits/' + c.cid]);
  for (const cb of Object.values(L.cables)) if ((cb.label || '').toLowerCase().includes(q)) out.push(['Câble', '#' + cb.id + ' ' + cb.label, 'dcim/cables/' + cb.id]);
  return out;
}

// ------------------------------------------------------------------ alertes calculées (module Énergie et froid)
function alerts(L) {
  const c = DC.compute(L); const out = [];
  for (const [u, U] of Object.entries(L.ups)) { if (U.mode !== 'online') out.push(['ko', u + ' en mode ' + (U.mode === 'bypass' ? 'by-pass : la charge n\'est plus protégée' : U.mode), 'plugins/energie']); if (U.test === 'Failed') out.push(['warn', u + ' : test batterie en échec, remplacement à planifier', 'plugins/energie']); }
  for (const [n, u] of Object.entries(L.cool.units)) if (u.state !== 'run') out.push(['ko', n + ' à l\'arrêt' + (u.alarm ? ' : ' + u.alarm : ''), 'plugins/energie']);
  if (!c.cool.n1) out.push(['warn', 'Froid : redondance N+1 non tenue (' + nf(c.cool.it, 1) + ' kW pour ' + nf(c.cool.capN1, 1) + ' kW après perte d\'une unité)', 'plugins/energie']);
  for (const [f, F] of Object.entries(c.feed)) for (const g of F.legs) if (g.pct > 100) out.push(['ko', f + ' ' + g.leg + ' : ' + g.pct + ' % de la puissance disponible', 'dcim/power-feeds/' + f]);
  for (const [n, x] of Object.entries(c.dev)) {
    const d = L.dev[n]; if (!d.rack || d.status === 'inventory' || d.status === 'decommissioning' || T[d.type].pdu) continue;
    if (x.running && x.inlet > 27 && d.site === 'siege') out.push(['ko', n + ' : ' + nf(x.inlet, 1) + ' °C en entrée d\'air', 'dcim/devices/' + n]);
    if (T[d.type].psu.length >= 2 && x.connected < 2) out.push(['warn', n + ' : une seule alimentation raccordée', 'dcim/devices/' + n]);
    else if (x.connected >= 1 && !DC.api.fedAB(L, n) && L.racks[d.rack].site !== 'stade') out.push(['warn', n + ' : alimenté par une seule voie', 'dcim/devices/' + n]);
  }
  return out;
}
DC.alerts = alerts;

// ------------------------------------------------------------------ routeur
const PAGES = {};
function PAGE(V) {
  const r = V.L.ui.route; const p = r.split('/');
  if (r === 'home' || r === '') return PAGES.home(V);
  if (p[0] === 'plugins') return PAGES.plugin(V, p[2] || 'dash');
  const key = p[0] + '/' + p[1];
  const f = PAGES[key];
  if (!f) return pageHead(V, [['Accueil', 'home']], 'Page introuvable') + ban('warn', 'La page « ' + esc(r) + ' » n\'existe pas (erreur 404).');
  return f(V, p[2], p[3]);
}

// ------------------------------------------------------------------ accueil (widgets)
PAGES.home = V => {
  const L = V.L; const c = DC.compute(L); const al = alerts(L);
  const count = (t, n, go, i) => '<button type="button" class="dcx-cnt" data-go="' + go + '">' + ic(i) + '<span>' + esc(t) + '</span><b>' + n + '</b></button>';
  const sites = Object.keys(L.sites).length, racks = Object.keys(L.racks).length, devs = Object.values(L.dev).filter(d => !T[d.type].pdu).length;
  const s = c.site.siege;
  return pageHead(V, [['Accueil']], 'Tableau de bord', btn('Ajouter un widget', 'nop', { i: 'add', k: 'ghost', title: 'Personnalisation désactivée dans la simulation' })) +
  '<div class="dcx-grid g4">' +
    card('Organisation', '<div class="dcx-cnts">' + count('Sites', sites, 'dcim/sites', 'org') + count('Emplacements', 3, 'dcim/locations', 'map') + '</div>') +
    card('DCIM', '<div class="dcx-cnts">' + count('Baies', racks, 'dcim/racks', 'rack') + count('Équipements', devs, 'dcim/devices', 'dev') + count('Câbles', Object.keys(L.cables).length, 'dcim/cables', 'cable') + '</div>') +
    card('Alimentation', '<div class="dcx-cnts">' + count('Panneaux', Object.keys(L.panels).length, 'dcim/power-panels', 'power') + count('Arrivées', Object.keys(L.feeds).length, 'dcim/power-feeds', 'plug') + '</div>') +
    card('Circuits', '<div class="dcx-cnts">' + count('Fournisseurs', 3, 'circuits/providers', 'circuit') + count('Circuits', Object.keys(L.circuits).length, 'circuits/circuits', 'circuit') + '</div>') +
  '</div><div class="dcx-grid g2">' +
    card('Énergie et froid · salle S1', '<div class="dcx-kpis">' + kpi('Charge IT', nf(s.it, 2) + ' kW', 'mesurée aux PDU') + kpi('PUE instantané', nf(s.pue, 2), 'IT + froid + pertes') + kpi('Soufflage', nf(c.cool.supply, 1) + ' °C', c.cool.n1 ? 'N+1 tenu' : 'N+1 non tenu', c.cool.n1 ? '' : 'warn') + kpi('Onduleurs', Object.entries(L.ups).map(([u, U]) => U.mode === 'online' ? 'OK' : U.mode.toUpperCase()).join(' / '), Object.entries(c.ups).map(([u, x]) => x.load + ' %').join(' / '), Object.values(L.ups).every(U => U.mode === 'online') ? '' : 'ko') + '</div>', { right: lk('Ouvrir le module', 'plugins/energie') }) +
    card('Alertes', al.length ? '<ul class="dcx-al">' + al.slice(0, 8).map(([k, t, go]) => '<li class="' + k + '">' + ic(k === 'ko' ? 'err' : 'warn') + '<span>' + esc(t) + '</span>' + lk('Voir', go) + '</li>').join('') + '</ul>' + (al.length > 8 ? '<p class="dcx-mut">… et ' + (al.length - 8) + ' autre(s).</p>' : '') : ban('ok', 'Aucune alerte : alimentation, froid et redondance conformes.'), { right: badge(al.length + ' active(s)', al.length ? 'ko' : 'ok') }) +
  '</div>' + card('Journal des modifications', changeTable(L.changelog.slice(0, 6)), { right: lk('Tout voir', 'core/changelog'), flush: true });
};
const kpi = (t, v, s, k) => '<div class="dcx-kpi ' + (k || '') + '"><span>' + esc(t) + '</span><b>' + v + '</b><small>' + esc(s || '') + '</small></div>';
function changeTable(rows) {
  if (!rows.length) return '<p class="dcx-pad dcx-mut">Aucune modification enregistrée.</p>';
  return '<div class="dcx-tw"><table class="dcx-t"><thead><tr><th>Heure</th><th>Utilisateur</th><th>Action</th><th>Type</th><th>Objet</th><th>Détail</th></tr></thead><tbody>' + rows.map(r => '<tr><td>' + esc(dt(r.time)) + '</td><td>' + esc(r.user) + '</td><td>' + badge(r.action, r.action === 'Créé' ? 'ok' : r.action === 'Supprimé' ? 'ko' : 'info') + '</td><td>' + esc(r.type) + '</td><td>' + esc(r.obj) + '</td><td class="dcx-mut">' + esc(r.msg) + '</td></tr>').join('') + '</tbody></table></div>';
}

// ------------------------------------------------------------------ sites et emplacements
PAGES['dcim/sites'] = (V, slug, tab) => {
  const L = V.L;
  if (slug) return siteView(V, siteBySlug(L, slug), tab);
  const rows = Object.entries(L.sites).map(([k, s]) => ({ txt: s.name + ' ' + s.facility, s: [s.name, s.status, s.region, s.facility, Object.values(L.racks).filter(r => r.site === k).length, Object.values(L.dev).filter(d => d.site === k).length], h: [lk(s.name, 'dcim/sites/' + s.slug), statusBadge(s.status), esc(s.region), esc(s.facility), String(Object.values(L.racks).filter(r => r.site === k).length), String(Object.values(L.dev).filter(d => d.site === k).length)] }));
  return pageHead(V, [['Organisation'], ['Sites']], 'Sites', btn('Ajouter', 'nop', { i: 'add', k: 'pri', title: 'Création de site réservée aux administrateurs' })) + card('Sites', sortable(V, 'sites', [{ t: 'Nom', k: 1 }, { t: 'Statut', k: 1 }, { t: 'Région', k: 1 }, { t: 'Installation', k: 1 }, { t: 'Baies', k: 1, n: 1 }, { t: 'Équipements', k: 1, n: 1 }], rows), { flush: true });
};
function siteView(V, k, tab) {
  const L = V.L; if (!k) return ban('ko', 'Site introuvable (404).');
  const s = L.sites[k]; const c = DC.compute(L);
  const racks = Object.values(L.racks).filter(r => r.site === k);
  const ents = L.journal.filter(j => j.obj === 'site:' + k);
  const head = pageHead(V, [['Organisation'], ['Sites', 'dcim/sites'], [s.name]], esc(s.name), goBtn('Plan de capacité', 'plugins/energie/capacite', { i: 'gauge', k: 'ghost' }), 'Site · ' + esc(s.facility)) + tabs([['dcim/sites/' + s.slug, 'Site'], ['dcim/sites/' + s.slug + '/journal', 'Journal', ents.length], ['dcim/sites/' + s.slug + '/changelog', 'Journal des modifications']], tab ? 'dcim/sites/' + s.slug + '/' + tab : 'dcim/sites/' + s.slug);
  if (tab === 'journal') return head + journalTab(V, 'site:' + k, ents);
  if (tab === 'changelog') return head + card('Journal des modifications', changeTable(L.changelog.filter(x => racks.some(r => x.obj.includes(r.id)) || x.obj.includes(k))), { flush: true });
  const it = k === 'siege' ? c.site.siege.it : c.site[k].it;
  return head + '<div class="dcx-grid g2"><div>' + card('Site', attrs([['Région', esc(s.region)], ['Statut', statusBadge(s.status)], ['Locataire', esc(s.tenant)], ['Installation', esc(s.facility)], ['Fuseau horaire', esc(s.tz)], ['Description', esc(s.desc)], ['Charge admissible du sol', nf(s.floor, 0) + ' kg/m²'], ['Contacts', esc(s.contacts || 'Quentin (exploitation)')]])) +
    card('Champs personnalisés', attrs([['Charge IT mesurée', nf(it, 2) + ' kW'], k === 'siege' ? ['PUE (instantané)', nf(c.site.siege.pue, 2)] : null, k === 'stdenis' ? ['Puissance engagée au contrat', '2 × 3 kW (une ligne par baie)'] : null, k === 'siege' ? ['Groupe électrogène', esc(L.grid.genset.model) + ' · réservoir ' + L.grid.genset.fuel + ' % · dernier essai ' + esc(L.grid.genset.lastTest)] : null])) + '</div><div>' +
    card('Baies', '<div class="dcx-tw"><table class="dcx-t"><thead><tr><th>Baie</th><th>Rangée</th><th>Rôle</th><th class="num">U occupés</th><th class="num">kW mesurés</th></tr></thead><tbody>' + racks.map(r => '<tr><td>' + rackLk(r.id) + '</td><td>' + esc(r.row) + '</td><td>' + esc(r.desc || r.role) + '</td><td class="num">' + c.rack[r.id].used + ' / ' + r.u + '</td><td class="num">' + nf(c.rack[r.id].w / 1000, 2) + '</td></tr>').join('') + '</tbody></table></div>', { flush: true, right: lk('Élévations', 'dcim/rack-elevations/' + s.slug) }) +
    card('Panneaux d\'alimentation', '<ul class="dcx-ul">' + Object.entries(L.panels).filter(([, p]) => p.site === k).map(([n, p]) => '<li>' + lk(n, 'dcim/power-panels/' + n) + ' <span class="dcx-mut">' + esc(p.desc) + '</span></li>').join('') + '</ul>') + '</div></div>';
}
PAGES['dcim/locations'] = V => {
  const L = V.L;
  const rows = [['Salle S1', 'siege', 'Salle serveurs, plancher technique 1 000 kg/m², allée froide confinée'], ['Cage C12', 'stdenis', 'Cage grillagée, salle 2 d\'Ondalis SDN2, accès badge + biométrie'], ['LT-1', 'stade', 'Local technique, tribune nord, niveau -1']].map(([n, s, d]) => ({ txt: n + d, s: [n, L.sites[s].name, d], h: [esc(n), lk(L.sites[s].name, 'dcim/sites/' + L.sites[s].slug), esc(d)] }));
  return pageHead(V, [['Organisation'], ['Emplacements']], 'Emplacements') + card('Emplacements', sortable(V, 'locs', [{ t: 'Nom', k: 1 }, { t: 'Site', k: 1 }, { t: 'Description' }], rows), { flush: true });
};

// ------------------------------------------------------------------ baies
PAGES['dcim/racks'] = (V, id, tab) => {
  const L = V.L; const c = DC.compute(L);
  if (id) return rackView(V, id, tab);
  const rows = Object.values(L.racks).map(R => {
    const cr = c.rack[R.id]; const fa = c.feed[(R.site === 'stdenis' ? 'SDN2-' : '') + R.id + '-A'];
    return { txt: R.id + ' ' + R.desc + ' ' + L.sites[R.site].name, s: [R.id, L.sites[R.site].name, R.row, R.status, R.desc, cr.used, cr.w, cr.open], h: [rackLk(R.id), esc(L.sites[R.site].name), esc(R.row), statusBadge(R.status), esc(R.desc), bar(Math.round(100 * cr.used / R.u), cr.used + ' U sur ' + R.u), nf(cr.w / 1000, 2) + ' kW', cr.open && R.site === 'siege' ? badge(cr.open + ' U', 'warn') : '<span class="dcx-mut">0</span>'] };
  });
  return pageHead(V, [['Baies'], ['Baies']], 'Baies', btn('Ajouter', 'nop', { i: 'add', k: 'pri', title: 'Création de baie réservée aux administrateurs' })) + card('Baies', sortable(V, 'racks', [{ t: 'Nom', k: 1 }, { t: 'Site', k: 1 }, { t: 'Rangée', k: 1 }, { t: 'Statut', k: 1 }, { t: 'Description', k: 1 }, { t: 'Espace utilisé', k: 1 }, { t: 'Puissance mesurée', k: 1, n: 1 }, { t: 'U sans obturateur', k: 1, n: 1 }], rows), { flush: true });
};
function rackView(V, id, tab) {
  const L = V.L; const R = L.racks[id]; if (!R) return ban('ko', 'Baie introuvable (404).');
  const c = DC.compute(L); const cr = c.rack[id]; const site = L.sites[R.site];
  const pref = R.site === 'stdenis' ? 'SDN2-' : '';
  const feeds = ['A', 'B'].map(s => pref + id + '-' + s).filter(f => L.feeds[f]);
  const free = DC.freeUnits(L, id); let best = 0, run = 0; for (let u = 1; u <= R.u; u++) { if (free.includes(u)) { run++; best = Math.max(best, run); } else run = 0; }
  const res = L.reservations.filter(r => r.rack === id);
  const zeroU = Object.values(L.dev).filter(d => d.rack === id && T[d.type].u === 0);
  const ents = L.journal.filter(j => j.obj === 'rack:' + id);
  const head = pageHead(V, [['Baies'], ['Baies', 'dcim/racks'], [site.name, 'dcim/sites/' + site.slug], [id]], 'Baie ' + esc(id), (R.site === 'siege' ? btn('Poser des obturateurs', 'blanks', { x: id, i: 'blank', k: 'ghost', dis: !DC.openUnits(L, id).length, title: DC.openUnits(L, id).length ? 'Poser un obturateur sur chaque U libre' : 'Tous les U libres sont déjà obturés' }) : '') + goBtn('Réserver des U', 'dcim/rack-reservations/add?' + id, { i: 'add', k: 'ghost' }) + goBtn('Ajouter un équipement', 'dcim/devices/add?' + id, { i: 'add', k: 'pri' }), esc(R.desc)) +
    tabs([['dcim/racks/' + id, 'Baie'], ['dcim/racks/' + id + '/reservations', 'Réservations', res.length], ['dcim/racks/' + id + '/journal', 'Journal', ents.length]], tab ? 'dcim/racks/' + id + '/' + tab : 'dcim/racks/' + id);
  if (tab === 'journal') return head + journalTab(V, 'rack:' + id, ents);
  if (tab === 'reservations') return head + card('Réservations', resTable(V, res), { flush: true, right: goBtn('Ajouter', 'dcim/rack-reservations/add?' + id, { i: 'add', k: 'ghost' }) });
  const kgMax = Math.min(R.maxKg, R.floorKg);
  return head + '<div class="dcx-grid rk"><div>' +
    card('Baie', attrs([['Site', lk(site.name, 'dcim/sites/' + site.slug)], ['Emplacement', esc(R.loc)], ['Rangée', esc(R.row)], ['Statut', statusBadge(R.status)], ['Rôle', esc(R.role)], ['Locataire', esc(R.tenant)], ['Numéro de série', esc(R.serial || '')], ['Hauteur', R.u + ' U (numérotation ascendante)'], ['Largeur', '19 pouces · ' + R.width + ' mm hors tout'], ['Profondeur hors tout', R.depth + ' mm'], ['Flux d\'air', 'Avant vers arrière'], ['Poids de la baie vide', nf(R.kg, 0) + ' kg'], ['Charge maximale', nf(R.maxKg, 0) + ' kg (constructeur) · ' + nf(R.floorKg, 0) + ' kg (plancher)'], R.engagedKW ? ['Puissance engagée', nf(R.engagedKW, 1) + ' kW (contrat Ondalis)'] : null])) +
    card('Utilisation', '<p class="dcx-lbl">Espace</p>' + bar(Math.round(100 * cr.used / R.u), cr.used + ' U sur ' + R.u) + '<p class="dcx-mut">' + cr.free + ' U libres · plus grand bloc contigu : ' + best + ' U</p><p class="dcx-lbl">Poids</p>' + bar(Math.round(100 * cr.kg / kgMax), cr.kg + ' kg') + '<p class="dcx-mut">' + nf(cr.kg, 1) + ' kg sur ' + nf(kgMax, 0) + ' kg admissibles (limite la plus basse entre baie et plancher)</p>' + (R.engagedKW ? '<p class="dcx-lbl">Puissance allouée / engagée</p>' + bar(Math.round(100 * cr.alloc / (R.engagedKW * 1000)), kw(cr.alloc)) + '<p class="dcx-mut">' + kw(cr.alloc) + ' alloués sur ' + nf(R.engagedKW, 1) + ' kW engagés</p>' : '')) +
    card('Utilisation électrique', feeds.map(f => feedLegsHTML(L, c, f)).join(''), { flush: true }) +
    card('Équipements 0U', zeroU.length ? '<ul class="dcx-ul">' + zeroU.map(d => '<li>' + devLk(d.name) + ' <span class="dcx-mut">' + esc(T[d.type].model) + '</span></li>').join('') + '</ul>' : '<p class="dcx-mut">Aucun.</p>') +
    (R.site === 'siege' ? card('Environnement', attrs([['Température d\'entrée d\'air', cr.w > 0 ? '<b class="' + (cr.inlet > 27 ? 'dcx-kot' : '') + '">' + nf(cr.inlet, 1) + ' °C</b> (recommandé ASHRAE : 18 à 27 °C)' : '—'], ['U libres sans obturateur', cr.open ? badge(cr.open + ' U', 'warn') + ' recirculation d\'air chaud possible' : badge('0', 'ok')]])) : '') +
    '</div><div class="dcx-elevs">' + card('Avant', elevation(L, id, 'front', { clickable: true, highlightOpen: true }), { cls: 'el' }) + card('Arrière', elevation(L, id, 'rear', { clickable: true }), { cls: 'el' }) + '</div></div>';
}
function feedLegsHTML(L, c, f) {
  const F = c.feed[f]; const D = L.feeds[f]; if (!F) return '';
  return '<div class="dcx-fl"><p class="dcx-flh">' + lk(f, 'dcim/power-feeds/' + f) + ' <span class="dcx-mut">' + (D.phase === 'three' ? 'triphasé ' : 'monophasé ') + D.volts + ' V · ' + D.amps + ' A · ' + F.avail + ' W disponibles</span>' + (F.live ? '' : ' ' + badge('Hors tension', 'ko')) + '</p><table class="dcx-t sm"><thead><tr><th>Phase</th><th class="num">Alloué</th><th>Utilisation</th><th class="num">Mesuré</th></tr></thead><tbody>' + F.legs.map(g => '<tr><td>' + g.leg + '</td><td class="num">' + W(g.alloc) + ' / ' + W(F.perLeg) + '</td><td>' + bar(g.pct) + '</td><td class="num">' + nf(g.a, 1) + ' A</td></tr>').join('') + '</tbody></table></div>';
}
PAGES['dcim/rack-elevations'] = (V, slug) => {
  const L = V.L; const k = siteBySlug(L, slug || 'siege') || 'siege'; const face = V.ui.q.elevface || 'front';
  const racks = Object.values(L.racks).filter(r => r.site === k);
  return pageHead(V, [['Baies'], ['Élévations']], 'Élévations de baies', '') +
    '<div class="dcx-filt">' + Object.entries(L.sites).map(([sk, s]) => '<button type="button" class="dcx-chip' + (sk === k ? ' on' : '') + '" data-go="dcim/rack-elevations/' + s.slug + '">' + esc(s.name) + '</button>').join('') + '<span class="dcx-sep"></span><button type="button" class="dcx-chip' + (face === 'front' ? ' on' : '') + '" data-a="elevface" data-x="front">Avant</button><button type="button" class="dcx-chip' + (face === 'rear' ? ' on' : '') + '" data-a="elevface" data-x="rear">Arrière</button></div>' +
    '<div class="dcx-elevrow">' + racks.map(r => '<div class="dcx-elevcol"><h3>' + rackLk(r.id) + '</h3>' + elevation(L, r.id, face, { highlightOpen: true }) + '</div>').join('') + '</div>';
};
function resTable(V, rows) {
  const L = V.L;
  if (!rows.length) return '<p class="dcx-pad dcx-mut">Aucune réservation.</p>';
  return '<div class="dcx-tw"><table class="dcx-t"><thead><tr><th>ID</th><th>Baie</th><th>Unités</th><th>Utilisateur</th><th>Locataire</th><th>Description</th><th>Créée</th><th></th></tr></thead><tbody>' + rows.map(r => '<tr><td>#' + r.id + '</td><td>' + rackLk(r.rack) + '</td><td>U' + r.units[0] + (r.units.length > 1 ? '–U' + r.units[r.units.length - 1] : '') + ' (' + r.units.length + ' U)</td><td>' + esc(r.user) + '</td><td>' + esc(r.tenant) + '</td><td>' + esc(r.desc) + '</td><td>' + esc(dt(r.created)) + '</td><td>' + btn('Supprimer', 'resdel', { x: r.id, k: 'sm danger', i: 'del' }) + '</td></tr>').join('') + '</tbody></table></div>';
}
PAGES['dcim/rack-reservations'] = (V, sub) => {
  const L = V.L;
  if (sub && sub.startsWith('add')) {
    const pre = sub.split('?')[1] || '';
    return pageHead(V, [['Baies'], ['Réservations', 'dcim/rack-reservations'], ['Ajouter']], 'Ajouter une réservation de baie') +
      card('Réservation', '<div class="dcx-form">' + field('res', 'rack', 'Baie', V, { req: true, v: pre, opts: Object.keys(L.racks).map(r => [r, r + ' — ' + L.sites[L.racks[r].site].name]) }) + field('res', 'units', 'Unités', V, { req: true, ph: '30-33', help: 'Liste ou plage d\'U, par exemple « 30-33 » ou « 12,13 ».' }) + field('res', 'tenant', 'Locataire', V, { v: 'Aurora' }) + field('res', 'desc', 'Description', V, { req: true, ph: 'Extension stockage fin 2027' }) + '</div>' +
      '<div class="dcx-formacts">' + goBtn('Annuler', 'dcim/rack-reservations', { k: 'ghost' }) + btn('Créer', 'rescreate', { k: 'pri' }) + '</div>');
  }
  return pageHead(V, [['Baies'], ['Réservations']], 'Réservations de baies', goBtn('Ajouter', 'dcim/rack-reservations/add', { i: 'add', k: 'pri' })) + card('Réservations', resTable(V, L.reservations), { flush: true });
};

// ------------------------------------------------------------------ équipements
PAGES['dcim/devices'] = (V, name, tab) => {
  const L = V.L;
  if (name && name.startsWith('add')) return deviceForm(V, null, name.split('?')[1] || '');
  if (name) return deviceView(V, name, tab);
  const c = DC.compute(L);
  const fSite = V.ui.q.devsite || '', fRole = V.ui.q.devrole || '', fStat = V.ui.q.devstat || '';
  const rows = Object.values(L.dev).filter(d => (!fSite || d.site === fSite) && (!fRole || d.role === fRole) && (!fStat || d.status === fStat)).map(d => {
    const Tt = T[d.type]; const x = c.dev[d.name];
    const pw = Tt.passive ? '<span class="dcx-mut">—</span>' : Tt.pdu ? W(c.pdu[d.name] ? c.pdu[d.name].w : 0) : x ? W(x.draw) : '—';
    return { txt: d.name + ' ' + Tt.model + ' ' + d.serial + ' ' + d.asset + ' ' + (d.rack || ''), s: [d.name, DC.STATUS[d.status], L.sites[d.site].name, d.rack || '', d.pos || 0, DC.ROLES[d.role], Tt.mfr, Tt.model, x ? x.draw : 0], h: [devLk(d.name), statusBadge(d.status), esc(L.sites[d.site].name), rackLk(d.rack), d.pos ? 'U' + d.pos : Tt.u === 0 && d.rack ? '0U' : '<span class="dcx-mut">—</span>', '<span class="dcx-role ' + (ROLE_CLS[d.role] || '') + '">' + esc(DC.ROLES[d.role]) + '</span>', esc(Tt.mfr), esc(Tt.model), pw] };
  });
  const sel = (k, label, opts) => '<label class="dcx-fsel"><span>' + label + '</span><select data-k="' + k + '"><option value="">Tous</option>' + opts.map(([v, t]) => '<option value="' + esc(v) + '"' + (V.ui.q[k] === v ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>';
  return pageHead(V, [['Équipements'], ['Équipements']], 'Équipements', goBtn('Ajouter', 'dcim/devices/add', { i: 'add', k: 'pri' })) +
    '<div class="dcx-filt">' + ic('filter') + sel('devsite', 'Site', Object.entries(L.sites).map(([k, s]) => [k, s.name])) + sel('devrole', 'Rôle', Object.entries(DC.ROLES)) + sel('devstat', 'Statut', Object.entries(DC.STATUS)) + '</div>' +
    card('Équipements', sortable(V, 'devs', [{ t: 'Nom', k: 1 }, { t: 'Statut', k: 1 }, { t: 'Site', k: 1 }, { t: 'Baie', k: 1 }, { t: 'Position', k: 1, n: 1 }, { t: 'Rôle', k: 1 }, { t: 'Fabricant', k: 1 }, { t: 'Type', k: 1 }, { t: 'Consommation', k: 1, n: 1 }], rows), { flush: true });
};
function deviceView(V, name, tab) {
  const L = V.L; const d = L.dev[name]; if (!d) return pageHead(V, [['Équipements', 'dcim/devices']], 'Équipement introuvable') + ban('ko', 'Aucun équipement nommé « ' + esc(name) + ' » (404).');
  const Tt = T[d.type]; const c = DC.compute(L); const x = c.dev[d.name];
  const base = 'dcim/devices/' + name; const ents = L.journal.filter(j => j.obj === 'device:' + name);
  const ifaces = DC.portsOf(L, name);
  const tl = [[base, 'Équipement']];
  if (Tt.psu.length) tl.push([base + '/power-ports', 'Ports d\'alimentation', Tt.psu.length]);
  if (Tt.pdu || Tt.ats) tl.push([base + '/power-outlets', 'Prises d\'alimentation', Tt.outlets]);
  if (ifaces.length) tl.push([base + '/' + (Tt.passive ? 'front-ports' : 'interfaces'), Tt.passive ? 'Ports avant' : 'Interfaces', ifaces.length]);
  tl.push([base + '/journal', 'Journal', ents.length], [base + '/changelog', 'Journal des modifications']);
  const head = pageHead(V, [['Équipements'], ['Équipements', 'dcim/devices'], [SIDE_NAME[d.site] || d.site, 'dcim/sites/' + L.sites[d.site].slug]].concat(d.rack ? [[d.rack, 'dcim/racks/' + d.rack]] : []).concat([[name]]), esc(name) + ' ' + statusBadge(d.status), goBtn('Modifier', base + '/edit', { i: 'edit', k: 'warn' }) + btn('Supprimer', 'devdel', { x: name, i: 'del', k: 'danger' }), esc(Tt.mfr + ' ' + Tt.model)) + tabs(tl, tab ? base + '/' + tab : base);
  if (tab === 'edit') return deviceForm(V, d);
  if (tab === 'power-ports') return head + powerPortsCard(V, d, c);
  if (tab === 'power-outlets') return head + outletsCard(V, d, c);
  if (tab === 'interfaces' || tab === 'front-ports') return head + ifaceCard(V, d);
  if (tab === 'journal') return head + journalTab(V, 'device:' + name, ents);
  if (tab === 'changelog') return head + card('Journal des modifications', changeTable(L.changelog.filter(r => r.obj.includes(name))), { flush: true });
  const powerSummary = Tt.passive ? '' : card('Alimentation', Tt.pdu ? feedLegsHTML(L, c, L.pdu[name].feed) : attrs([['État', x && x.running ? badge('En marche', 'ok') : x && x.powered ? badge('Éteint (veille BMC)', 'warn') : badge('Hors tension', 'ko')], ['Consommation mesurée', x ? W(x.draw) : '—'], ['Puissance allouée (budget)', W(Tt.alloc || 0)], ['Alimentations', (x ? x.live.length : 0) + ' sous tension sur ' + Tt.psu.length + (Tt.psu.length >= 2 ? (x && x.redundant ? ' · ' + badge('Redondant', 'ok') : ' · ' + badge('Redondance perdue', 'ko')) : ' · ' + badge('Alimentation unique', 'warn'))], ['Voies', DC.api.fedAB(L, name) ? 'A et B' : Object.values(d.power).some(Boolean) ? 'une seule voie' : '—']]), { right: Tt.psu.length && !Tt.pdu ? lk('Ports d\'alimentation', base + '/power-ports') : '' });
  const env = x && x.inlet != null && !Tt.passive && !Tt.pdu ? card('Environnement', attrs([['Entrée d\'air', '<b class="' + (x.inlet > 27 ? 'dcx-kot' : '') + '">' + nf(x.inlet, 1) + ' °C</b>'], ['Sortie d\'air', nf(x.exhaust, 1) + ' °C (ΔT ' + nf(x.exhaust - x.inlet, 1) + ' K)']])) : '';
  return head + '<div class="dcx-grid g2"><div>' +
    card('Équipement', attrs([['Région', 'Île-de-France'], ['Site', lk(L.sites[d.site].name, 'dcim/sites/' + L.sites[d.site].slug)], ['Emplacement', d.rack ? esc(L.racks[d.rack].loc) : ''], ['Baie', rackLk(d.rack)], ['Position', d.pos ? 'U' + d.pos + (Tt.u > 1 ? ' – U' + (d.pos + Tt.u - 1) : '') + ' / ' + (d.face === 'rear' ? 'Arrière' : 'Avant') : Tt.u === 0 && d.rack ? '0U (latéral arrière)' : ''], ['Type d\'équipement', esc(Tt.mfr + ' ' + Tt.model) + ' (' + Tt.u + 'U)'], ['Rôle', '<span class="dcx-role ' + (ROLE_CLS[d.role] || '') + '">' + esc(DC.ROLES[d.role]) + '</span>'], ['Numéro de série', esc(d.serial)], ['Numéro d\'inventaire', esc(d.asset)], ['Flux d\'air', Tt.passive ? '' : 'Avant vers arrière'], ['Poids', nf(Tt.kg, 1) + ' kg'], d.bmc ? ['Contrôleur de gestion', esc(Tt.bmc) + ' · ' + (d.bmc.ip !== '0.0.0.0' ? '<code>' + esc(d.bmc.ip) + '</code>' : '<span class="dcx-mut">adresse non configurée</span>')] : null])) +
    (d.comments ? card('Commentaires', '<p>' + esc(d.comments) + '</p>') : '') + '</div><div>' + powerSummary + env +
    (d.rack && Tt.u ? card('Position dans la baie', '<div class="dcx-mini">' + elevation(L, d.rack, d.face) + '</div>') : '') + '</div></div>';
}
function powerPortsCard(V, d, c) {
  const L = V.L; const x = c.dev[d.name] || { ports: {} }; const Tt = T[d.type];
  const rows = Tt.psu.map(p => {
    const ref = d.power[p]; const r = ref ? DC.parseRef(ref) : null; const pt = x.ports[p] || {};
    const leg = r && L.pdu[r.dev] ? L.pdu[r.dev].outlets[r.n - 1].leg : r && L.ats[r.dev] ? 'via ATS' : '';
    const side = r && L.pdu[r.dev] ? L.pdu[r.dev].side : r && L.ats[r.dev] ? 'A/B (ATS)' : '';
    return '<tr><td><b>' + esc(p) + '</b></td><td>' + (Tt.ats ? 'IEC-60320-C20' : Tt.psuW > 1100 ? 'IEC-60320-C20' : 'IEC-60320-C14') + '</td><td class="num">' + W(Tt.ats ? 0 : Tt.psuW) + '</td><td class="num">' + W(Tt.ats ? 0 : Tt.alloc) + '</td><td>' + (r ? devLk(r.dev) + ' › prise ' + r.n : '<span class="dcx-mut">Non raccordé</span>') + '</td><td>' + esc(side) + '</td><td>' + esc(leg) + '</td><td>' + (ref ? (pt.live ? badge('Sous tension', 'ok') : badge('Hors tension', 'ko')) : '') + '</td><td class="num">' + (pt.live ? W(pt.w) : '—') + '</td><td class="dcx-ra">' + btn(ref ? 'Reconnecter' : 'Connecter', 'pconn', { x: d.name + '|' + p, i: 'link', k: 'sm' + (ref ? '' : ' pri') }) + (ref ? btn('Déconnecter', 'pdisc', { x: d.name + '|' + p, i: 'unlink', k: 'sm danger' }) : '') + '</td></tr>';
  }).join('');
  return card('Ports d\'alimentation', '<div class="dcx-tw"><table class="dcx-t"><thead><tr><th>Nom</th><th>Type</th><th class="num">Maximum</th><th class="num">Alloué</th><th>Connecté à</th><th>Voie</th><th>Phase</th><th>État</th><th class="num">Mesuré</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' + (Tt.psu.length === 1 && !Tt.ats ? '<div class="dcx-pad">' + ban('warn', 'Équipement à <b>alimentation unique</b> : pour le rendre tolérant à la perte d\'une voie, branche-le derrière un commutateur de transfert (ATS) raccordé aux voies A et B.') + '</div>' : ''), { flush: true });
}
function outletsCard(V, d, c) {
  const L = V.L; const Tt = T[d.type]; const isPdu = !!Tt.pdu;
  const outs = isPdu ? L.pdu[d.name].outlets : L.ats[d.name].outlets;
  const cp = isPdu ? c.pdu[d.name] : null;
  const users = {}; for (const x of Object.values(L.dev)) for (const [p, ref] of Object.entries(x.power || {})) if (ref && DC.parseRef(ref).dev === d.name) users[DC.parseRef(ref).n] = [x.name, p];
  const rows = outs.map(o => {
    const u = users[o.n]; const slot = cp ? cp.outlets[o.n - 1] : null;
    return '<tr><td>' + o.n + '</td><td>' + (isPdu ? o.kind : 'C13') + '</td><td>' + (isPdu ? o.leg : '—') + '</td><td>' + (o.on ? badge('Allumée', 'ok') : badge('Éteinte', 'ko')) + '</td><td>' + (u ? devLk(u[0]) + ' › ' + esc(u[1]) : '<span class="dcx-mut">Libre</span>') + '</td><td class="num">' + (slot ? W(slot.alloc) : '—') + '</td><td class="num">' + (slot ? W(slot.w) + ' · ' + nf(slot.a, 1) + ' A' : '—') + '</td></tr>';
  }).join('');
  return (isPdu ? card('Utilisation électrique', feedLegsHTML(L, c, L.pdu[d.name].feed), { flush: true }) : card('Commutateur de transfert', attrs([['Source préférée', 'Voie ' + L.ats[d.name].pref + ' ' + btn('Basculer la préférence', 'atspref', { x: d.name, k: 'sm ghost' })], ['Entrée A', c.ats[d.name] && c.ats[d.name].aLive ? badge('Sous tension', 'ok') : badge('Hors tension', 'ko')], ['Entrée B', c.ats[d.name] && c.ats[d.name].bLive ? badge('Sous tension', 'ok') : badge('Hors tension', 'ko')], ['Source active', c.ats[d.name] && c.ats[d.name].active ? 'Voie ' + c.ats[d.name].active : badge('Aucune', 'ko')]]))) +
    card('Prises d\'alimentation', '<div class="dcx-tw"><table class="dcx-t"><thead><tr><th>N°</th><th>Type</th><th>Phase</th><th>État</th><th>Raccordée à</th><th class="num">Alloué</th><th class="num">Mesuré</th></tr></thead><tbody>' + rows + '</tbody></table></div><p class="dcx-pad dcx-mut">' + (isPdu ? 'Prises 1–8 : phase L1 · 9–16 : L2 · 17–24 : L3. La commutation des prises se fait sur la carte réseau du PDU (SNMP), pas depuis la DCIM.' : '') + '</p>', { flush: true });
}
function ifaceCard(V, d) {
  const L = V.L; const ports = DC.portsOf(L, d.name);
  const circ = Object.values(L.circuits).filter(x => x.termA && x.termA.dev === d.name);
  const rows = ports.map(p => {
    const cb = DC.cableOf(L, d.name, p); const peer = cb ? (cb.a.dev === d.name && cb.a.port === p ? cb.b : cb.a) : null; const ci = circ.find(x => x.termA.port === p);
    return '<tr><td><b>' + esc(p) + '</b></td><td>' + (/iDRAC|iLO|mgmt|Gi0\/0/.test(p) ? 'Gestion (hors bande)' : /^Gi/.test(p) ? '1000BASE-T' : /^Te/.test(p) ? 'SFP+ 10GE' : /^FP/.test(p) ? 'LC duplex OS2' : /^P\d/.test(p) ? 'RJ45 Cat 6A' : 'SFP28 25GE') + '</td><td>' + (cb ? lk('#' + cb.id, 'dcim/cables/' + cb.id) + (cb.label ? ' <code>' + esc(cb.label) + '</code>' : '') : ci ? lk(ci.cid, 'circuits/circuits/' + ci.cid) : '<span class="dcx-mut">—</span>') + '</td><td>' + (peer ? devLk(peer.dev) + ' › ' + esc(peer.port) : ci ? esc(ci.termZ) : '') + '</td><td class="dcx-ra">' + (cb ? btn('Modifier le câble', 'cabedit', { x: cb.id, i: 'edit', k: 'sm' }) + btn('Supprimer', 'cabdel', { x: cb.id, i: 'unlink', k: 'sm danger' }) : ci ? '' : btn('Connecter', 'iconn', { x: d.name + '|' + p, i: 'link', k: 'sm pri' })) + '</td></tr>';
  }).join('');
  return card(T[d.type].passive ? 'Ports avant' : 'Interfaces', '<div class="dcx-tw"><table class="dcx-t"><thead><tr><th>Nom</th><th>Type</th><th>Câble</th><th>Extrémité</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>', { flush: true });
}
function journalTab(V, obj, ents) {
  const form = 'jr-' + obj;
  return '<div class="dcx-grid g2"><div>' + card('Nouvelle entrée de journal', '<div class="dcx-form">' + field(form, 'kind', 'Type', V, { v: 'info', blank: false, opts: [['info', 'Info'], ['success', 'Succès'], ['warning', 'Avertissement'], ['danger', 'Danger']] }) + field(form, 'comment', 'Commentaire', V, { area: true, req: true, help: 'Markdown accepté. Au moins 10 caractères.' }) + '</div><div class="dcx-formacts">' + btn('Enregistrer', 'jradd', { x: obj, k: 'pri' }) + '</div>') + '</div><div>' +
    card('Entrées de journal', ents.length ? '<ul class="dcx-jl">' + ents.map(j => '<li class="' + j.kind + '"><p>' + badge({ info: 'Info', success: 'Succès', warning: 'Avertissement', danger: 'Danger' }[j.kind], j.kind === 'success' ? 'ok' : j.kind === 'danger' ? 'ko' : j.kind === 'warning' ? 'warn' : 'info') + ' <small>' + esc(dt(j.time)) + ' · ' + esc(j.user) + '</small></p><div>' + esc(j.comment) + '</div></li>').join('') + '</ul>' : '<p class="dcx-mut">Aucune entrée.</p>') + '</div></div>';
}
function deviceForm(V, d, pre) {
  const L = V.L; const form = d ? 'edit-' + d.name : 'devadd';
  const preRack = !d && pre ? pre.split(':')[0] : ''; const preU = !d && pre ? pre.split(':')[1] || '' : ''; const preFace = !d && pre ? pre.split(':')[2] || 'front' : 'front';
  const site = V.fv(form, 'site', d ? d.site : (preRack ? L.racks[preRack].site : 'siege'));
  const racks = Object.values(L.racks).filter(r => r.site === site).map(r => [r.id, r.id + ' — ' + r.desc]);
  const type = V.fv(form, 'type', d ? d.type : '');
  const rack = V.fv(form, 'rack', d ? d.rack || '' : preRack);
  const posOpts = []; if (rack && type && T[type]) { for (let u = 1; u <= L.racks[rack].u; u++) if (!DC.fits(L, rack, u, type, d && d.name)) posOpts.push([u, 'U' + u + (T[type].u > 1 ? '–U' + (u + T[type].u - 1) : '')]); }
  const title = d ? 'Modifier ' + esc(d.name) : 'Ajouter un équipement';
  const crumbs = d ? [['Équipements'], ['Équipements', 'dcim/devices'], [d.name, 'dcim/devices/' + d.name], ['Modifier']] : [['Équipements'], ['Équipements', 'dcim/devices'], ['Ajouter']];
  return (d ? '' : pageHead(V, crumbs, title)) +
    card('Équipement', '<div class="dcx-form">' + (d ? field(form, 'name', 'Nom', V, { v: d.name, help: 'Le nom ne se modifie pas dans cette simulation.' }).replace('<input', '<input disabled') : field(form, 'name', 'Nom', V, { req: true, ph: 'pve04' })) +
      field(form, 'role', 'Rôle de l\'équipement', V, { req: true, v: d ? d.role : '', opts: Object.entries(DC.ROLES).filter(([k]) => k !== 'pdu') }) +
      (d ? field(form, 'typeRO', 'Type d\'équipement', V, { v: T[d.type].mfr + ' ' + T[d.type].model }).replace('<input', '<input disabled') : field(form, 'type', 'Type d\'équipement', V, { req: true, opts: Object.entries(T).filter(([, t]) => !t.pdu).map(([k, t]) => [k, t.mfr + ' ' + t.model + ' (' + t.u + 'U)']) })) +
      field(form, 'serial', 'Numéro de série', V, { v: d ? d.serial : '' }) + field(form, 'asset', 'Numéro d\'inventaire', V, { v: d ? d.asset : '', help: 'Identifiant unique, ex. AUR-SRV-0144.' }) + '</div>') +
    card('Emplacement', '<div class="dcx-form">' + field(form, 'site', 'Site', V, { req: true, v: site, blank: false, opts: Object.entries(L.sites).map(([k, s]) => [k, s.name]) }) + field(form, 'rack', 'Baie', V, { v: rack, opts: racks }) + field(form, 'face', 'Face', V, { v: d ? d.face : preFace, blank: false, opts: [['front', 'Avant'], ['rear', 'Arrière']] }) +
      field(form, 'pos', 'Position', V, { v: d ? (d.pos || '') : preU, opts: posOpts, blank: rack && type ? '— choisir un U libre —' : '— choisir d\'abord un type et une baie —', help: rack && type ? 'Seules les positions où l\'équipement tient entièrement sont proposées (U le plus bas).' : '' }) + '</div>') +
    card('Gestion', '<div class="dcx-form">' + field(form, 'status', 'Statut', V, { v: d ? d.status : 'active', blank: false, opts: Object.entries(DC.STATUS) }) + field(form, 'comments', 'Commentaires', V, { area: true, v: d ? d.comments : '' }) + '</div>') +
    '<div class="dcx-formacts">' + goBtn('Annuler', d ? 'dcim/devices/' + d.name : 'dcim/devices', { k: 'ghost' }) + btn(d ? 'Enregistrer' : 'Créer', d ? 'devsave' : 'devcreate', { x: d ? d.name : '', k: 'pri' }) + '</div>';
}
PAGES['dcim/device-types'] = V => {
  const L = V.L;
  const rows = Object.entries(T).map(([k, t]) => ({ txt: t.mfr + ' ' + t.model, s: [t.mfr, t.model, t.u, t.depth, t.kg, t.psu.length, t.alloc || 0, Object.values(L.dev).filter(d => d.type === k).length], h: [esc(t.mfr), '<b>' + esc(t.model) + '</b>', t.u + ' U', t.depth ? t.depth + ' mm' : '—', nf(t.kg, 1) + ' kg', t.psu.length ? t.psu.length + (t.psuW ? ' × ' + t.psuW + ' W' : '') : '—', t.alloc ? W(t.alloc) : '—', String(Object.values(L.dev).filter(d => d.type === k).length)] }));
  return pageHead(V, [['Équipements'], ['Types d\'équipements']], 'Types d\'équipements') + card('Types d\'équipements', sortable(V, 'dtypes', [{ t: 'Fabricant', k: 1 }, { t: 'Modèle', k: 1 }, { t: 'Hauteur', k: 1, n: 1 }, { t: 'Profondeur', k: 1, n: 1 }, { t: 'Poids', k: 1, n: 1 }, { t: 'Alimentations', k: 1 }, { t: 'Puissance allouée', k: 1, n: 1 }, { t: 'Instances', k: 1, n: 1 }], rows), { flush: true }) + '<p class="dcx-mut">La puissance allouée est le budget retenu pour le plan de capacité : ce que <b>chaque</b> alimentation doit pouvoir porter seule si l\'autre voie tombe. Elle est inférieure à la puissance nominale des blocs, supérieure à la consommation moyenne mesurée.</p>';
};
PAGES['dcim/device-roles'] = V => {
  const L = V.L;
  const rows = Object.entries(DC.ROLES).map(([k, t]) => ({ txt: t, s: [t, Object.values(L.dev).filter(d => d.role === k).length], h: ['<span class="dcx-role ' + (ROLE_CLS[k] || '') + '">' + esc(t) + '</span>', String(Object.values(L.dev).filter(d => d.role === k).length)] }));
  return pageHead(V, [['Équipements'], ['Rôles d\'équipement']], 'Rôles d\'équipement') + card('Rôles', sortable(V, 'roles', [{ t: 'Nom', k: 1 }, { t: 'Équipements', k: 1, n: 1 }], rows), { flush: true });
};

// ------------------------------------------------------------------ connexions et câbles
PAGES['dcim/cables'] = (V, id) => {
  const L = V.L;
  if (id) {
    const cb = L.cables[id]; if (!cb) return ban('ko', 'Câble introuvable (404).');
    return pageHead(V, [['Connexions'], ['Câbles', 'dcim/cables'], ['#' + cb.id]], 'Câble #' + cb.id + (cb.label ? ' · ' + esc(cb.label) : ''), btn('Modifier', 'cabedit', { x: cb.id, i: 'edit', k: 'warn' }) + btn('Supprimer', 'cabdel', { x: cb.id, i: 'del', k: 'danger' })) +
      '<div class="dcx-grid g2">' + card('Câble', attrs([['Type', esc(CABLE_TYPES[cb.type] || cb.type)], ['Statut', badge('Connecté', 'ok')], ['Étiquette', cb.label ? '<code>' + esc(cb.label) + '</code>' : ''], ['Couleur', esc(cb.color)]])) + card('Tracé', '<div class="dcx-trace"><div>' + devLk(cb.a.dev) + '<small>' + esc(cb.a.port) + '</small></div><span class="dcx-trl ' + esc(cb.type) + '">' + esc(CABLE_TYPES[cb.type] || cb.type) + '</span><div>' + devLk(cb.b.dev) + '<small>' + esc(cb.b.port) + '</small></div></div>') + '</div>';
  }
  const rows = Object.values(L.cables).map(cb => ({ txt: cb.label + ' ' + cb.a.dev + ' ' + cb.b.dev + ' ' + cb.a.port + ' ' + cb.b.port, s: [cb.id, cb.label, cb.a.dev, cb.a.port, cb.b.dev, cb.b.port, cb.type], h: [lk('#' + cb.id, 'dcim/cables/' + cb.id), cb.label ? '<code>' + esc(cb.label) + '</code>' : '<span class="dcx-mut">—</span>', devLk(cb.a.dev), esc(cb.a.port), devLk(cb.b.dev), esc(cb.b.port), esc(CABLE_TYPES[cb.type] || cb.type)] }));
  return pageHead(V, [['Connexions'], ['Câbles']], 'Câbles') + card('Câbles de données', sortable(V, 'cables', [{ t: 'ID', k: 1, n: 1 }, { t: 'Étiquette', k: 1 }, { t: 'Équipement A', k: 1 }, { t: 'Port A', k: 1 }, { t: 'Équipement B', k: 1 }, { t: 'Port B', k: 1 }, { t: 'Type', k: 1 }], rows), { flush: true }) + '<p class="dcx-mut">Les cordons d\'alimentation sont listés dans ' + lk('Connexions d\'alimentation', 'dcim/power-connections') + '.</p>';
};
const CABLE_TYPES = { cat6a: 'Cat 6A (U/FTP)', dac: 'Twinax passif (DAC)', aoc: 'Câble optique actif (AOC)', om4: 'Fibre multimode OM4', os2: 'Fibre monomode OS2', mpo: 'Trunk MPO-12 OM4', power: 'Cordon d\'alimentation' };
PAGES['dcim/power-connections'] = V => {
  const L = V.L; const c = DC.compute(L); const rows = [];
  for (const d of Object.values(L.dev)) for (const [p, ref] of Object.entries(d.power || {})) {
    if (!ref) continue; const r = DC.parseRef(ref); const leg = L.pdu[r.dev] ? L.pdu[r.dev].outlets[r.n - 1].leg : 'ATS';
    const live = c.dev[d.name] && c.dev[d.name].ports[p] && c.dev[d.name].ports[p].live;
    rows.push({ txt: d.name + ' ' + r.dev + ' ' + (d.rack || ''), s: [d.name, p, r.dev, r.n, leg, d.rack || '', live ? 1 : 0], h: [devLk(d.name), esc(p), devLk(r.dev), 'Prise ' + r.n, esc(leg), rackLk(d.rack), live ? badge('Sous tension', 'ok') : badge('Hors tension', 'ko')] });
  }
  return pageHead(V, [['Connexions'], ['Connexions d\'alimentation']], 'Connexions d\'alimentation') + card('Connexions d\'alimentation', sortable(V, 'pconns', [{ t: 'Équipement', k: 1 }, { t: 'Port d\'alimentation', k: 1 }, { t: 'PDU / ATS', k: 1 }, { t: 'Prise', k: 1, n: 1 }, { t: 'Phase', k: 1 }, { t: 'Baie', k: 1 }, { t: 'État', k: 1 }], rows), { flush: true });
};
PAGES['dcim/interface-connections'] = V => {
  const L = V.L;
  const rows = Object.values(L.cables).map(cb => ({ txt: cb.a.dev + cb.b.dev + cb.label, s: [cb.a.dev, cb.a.port, cb.b.dev, cb.b.port], h: [devLk(cb.a.dev), esc(cb.a.port), devLk(cb.b.dev), esc(cb.b.port)] }));
  return pageHead(V, [['Connexions'], ['Connexions d\'interface']], 'Connexions d\'interface') + card('Connexions', sortable(V, 'iconns', [{ t: 'Équipement A', k: 1 }, { t: 'Interface A', k: 1 }, { t: 'Équipement B', k: 1 }, { t: 'Interface B', k: 1 }], rows), { flush: true });
};

// ------------------------------------------------------------------ circuits
PAGES['circuits/circuits'] = (V, cid) => {
  const L = V.L;
  if (cid === 'add') {
    const site = V.fv('circ', 'site', 'stdenis');
    const devs = Object.values(L.dev).filter(d => d.site === site && T[d.type].passive).map(d => [d.name, d.name + ' (' + (d.rack || '—') + ')']);
    const td = V.fv('circ', 'termDev', '');
    const ports = td ? DC.portsOf(L, td).filter(p => !DC.cableOf(L, td, p) && !Object.values(L.circuits).some(x => x.termA && x.termA.dev === td && x.termA.port === p)).map(p => [p, p]) : [];
    return pageHead(V, [['Circuits'], ['Circuits', 'circuits/circuits'], ['Ajouter']], 'Ajouter un circuit') +
      card('Circuit', '<div class="dcx-form">' + field('circ', 'cid', 'Identifiant du circuit (CID)', V, { req: true, ph: 'OND-XC-55821', help: 'Référence exacte fournie par le prestataire : c\'est elle qu\'on cite au support.' }) + field('circ', 'provider', 'Fournisseur', V, { req: true, opts: Object.entries(DC.PROVIDERS) }) + field('circ', 'type', 'Type', V, { req: true, v: 'cross-connect', blank: false, opts: [['cross-connect', 'Cross-connect (interconnexion en salle)'], ['transit', 'Transit IP'], ['l2', 'Lien de niveau 2 (opérateur)'], ['dark-fiber', 'Fibre noire']] }) + field('circ', 'status', 'Statut', V, { v: 'active', blank: false, opts: [['planned', 'Planifié'], ['provisioning', 'En cours de livraison'], ['active', 'Actif']] }) + field('circ', 'commit', 'Débit engagé (kbit/s)', V, { type: 'number', ph: '10000000' }) + field('circ', 'desc', 'Description', V, { ph: 'Fibre OS2 vers la cage Telvia' }) + '</div>') +
      card('Terminaisons', '<div class="dcx-form">' + field('circ', 'site', 'Site (terminaison A)', V, { v: site, blank: false, opts: Object.entries(L.sites).map(([k, s]) => [k, s.name]) }) + field('circ', 'termDev', 'Panneau de brassage (A)', V, { v: td, opts: devs }) + field('circ', 'termPort', 'Port avant (A)', V, { opts: ports, blank: td ? '— choisir —' : '— choisir d\'abord un panneau —' }) + field('circ', 'termZ', 'Extrémité Z', V, { ph: 'Telvia, MMR SDN2, baie M12', help: 'Réseau du fournisseur ou point de démarcation distant.' }) + '</div>') +
      '<div class="dcx-formacts">' + goBtn('Annuler', 'circuits/circuits', { k: 'ghost' }) + btn('Créer', 'circcreate', { k: 'pri' }) + '</div>';
  }
  if (cid) {
    const x = L.circuits[cid]; if (!x) return ban('ko', 'Circuit introuvable (404).');
    return pageHead(V, [['Circuits'], ['Circuits', 'circuits/circuits'], [cid]], 'Circuit ' + esc(cid)) + '<div class="dcx-grid g2">' + card('Circuit', attrs([['Fournisseur', esc(DC.PROVIDERS[x.provider])], ['Type', esc(x.type)], ['Statut', statusBadge(x.status)], ['Date d\'installation', esc(x.install)], ['Débit engagé', x.commit ? nf(x.commit / 1000, 0) + ' Mbit/s' : ''], ['Description', esc(x.desc)]])) + card('Terminaisons', attrs([['Terminaison A', x.termA ? devLk(x.termA.dev) + ' › ' + esc(x.termA.port) + ' (' + esc(L.sites[x.site].name) + ')' : ''], ['Terminaison Z', esc(x.termZ)]])) + '</div>';
  }
  const rows = Object.values(L.circuits).map(x => ({ txt: x.cid + x.provider + x.desc, s: [x.cid, DC.PROVIDERS[x.provider], x.type, x.status, x.termA ? x.termA.dev : ''], h: [lk(x.cid, 'circuits/circuits/' + x.cid), esc(DC.PROVIDERS[x.provider]), esc(x.type), statusBadge(x.status), x.termA ? devLk(x.termA.dev) + ' › ' + esc(x.termA.port) : '—', esc(x.termZ)] }));
  return pageHead(V, [['Circuits'], ['Circuits']], 'Circuits', goBtn('Ajouter', 'circuits/circuits/add', { i: 'add', k: 'pri' })) + card('Circuits', sortable(V, 'circs', [{ t: 'Circuit', k: 1 }, { t: 'Fournisseur', k: 1 }, { t: 'Type', k: 1 }, { t: 'Statut', k: 1 }, { t: 'Terminaison A', k: 1 }, { t: 'Terminaison Z' }], rows), { flush: true });
};
PAGES['circuits/providers'] = V => {
  const rows = [['ondalis', 'Colocation SDN2 : cage C12, énergie 2N, remote hands 24×7, cross-connects'], ['telvia', 'Opérateur : liaisons du siège et du stade, présence en salle de rencontre (MMR) SDN2'], ['enedis', 'Gestionnaire du réseau de distribution : arrivée tarif jaune du siège']].map(([k, d]) => ({ txt: DC.PROVIDERS[k] + d, s: [DC.PROVIDERS[k], d, Object.values(V.L.circuits).filter(x => x.provider === k).length], h: ['<b>' + esc(DC.PROVIDERS[k]) + '</b>', esc(d), String(Object.values(V.L.circuits).filter(x => x.provider === k).length)] }));
  return pageHead(V, [['Circuits'], ['Fournisseurs']], 'Fournisseurs') + card('Fournisseurs', sortable(V, 'prov', [{ t: 'Nom', k: 1 }, { t: 'Description' }, { t: 'Circuits', k: 1, n: 1 }], rows), { flush: true });
};

// ------------------------------------------------------------------ alimentation : panneaux et arrivées
PAGES['dcim/power-panels'] = (V, name) => {
  const L = V.L;
  if (name) {
    const P = L.panels[name]; if (!P) return ban('ko', 'Panneau introuvable (404).');
    const c = DC.compute(L); const feeds = Object.values(L.feeds).filter(f => f.panel === name);
    return pageHead(V, [['Alimentation'], ['Panneaux d\'alimentation', 'dcim/power-panels'], [name]], 'Panneau ' + esc(name)) + '<div class="dcx-grid g2">' + card('Panneau d\'alimentation', attrs([['Site', esc(L.sites[P.site].name)], ['Emplacement', esc(P.loc)], ['Source', P.ups ? lk(P.ups.toUpperCase() + ' (onduleur Galaxy VS 40 kW)', 'plugins/energie') : esc(P.src)], ['Description', esc(P.desc)]])) +
      card('Arrivées', '<div class="dcx-tw"><table class="dcx-t"><thead><tr><th>Arrivée</th><th>Baie</th><th>Disjoncteur</th><th>Utilisation (allouée)</th><th class="num">Mesuré</th></tr></thead><tbody>' + feeds.map(f => '<tr><td>' + lk(f.name, 'dcim/power-feeds/' + f.name) + '</td><td>' + rackLk(f.rack) + '</td><td>' + esc(f.cb) + ' · ' + f.amps + ' A</td><td>' + bar(c.feed[f.name].pct) + '</td><td class="num">' + W(c.feed[f.name].w) + '</td></tr>').join('') + '</tbody></table></div>', { flush: true }) + '</div>';
  }
  const rows = Object.entries(L.panels).map(([n, P]) => ({ txt: n + P.desc, s: [n, L.sites[P.site].name, P.loc, Object.values(L.feeds).filter(f => f.panel === n).length], h: [lk(n, 'dcim/power-panels/' + n), esc(L.sites[P.site].name), esc(P.loc), String(Object.values(L.feeds).filter(f => f.panel === n).length)] }));
  return pageHead(V, [['Alimentation'], ['Panneaux d\'alimentation']], 'Panneaux d\'alimentation') + card('Panneaux', sortable(V, 'panels', [{ t: 'Nom', k: 1 }, { t: 'Site', k: 1 }, { t: 'Emplacement', k: 1 }, { t: 'Arrivées', k: 1, n: 1 }], rows), { flush: true });
};
PAGES['dcim/power-feeds'] = (V, name) => {
  const L = V.L; const c = DC.compute(L);
  if (name) {
    const F = L.feeds[name]; if (!F) return ban('ko', 'Arrivée introuvable (404).'); const cf = c.feed[name];
    const pduName = cf.pdu;
    return pageHead(V, [['Alimentation'], ['Arrivées d\'alimentation', 'dcim/power-feeds'], [name]], 'Arrivée ' + esc(name) + ' ' + (cf.live ? badge('Actif', 'ok') : badge('Hors tension', 'ko'))) + '<div class="dcx-grid g2"><div>' +
      card('Arrivée d\'alimentation', attrs([['Panneau', lk(F.panel, 'dcim/power-panels/' + F.panel)], ['Baie', rackLk(F.rack)], ['Type', F.type === 'primary' ? 'Principale' : 'Redondante'], ['Statut', cf.live ? badge('Actif', 'ok') : badge('Hors tension', 'ko')], ['Alimentation', 'Courant alternatif'], ['Phase', F.phase === 'three' ? 'Triphasé' : 'Monophasé'], ['Tension', F.volts + ' V'], ['Intensité', F.amps + ' A'], ['Utilisation maximale', F.maxUtil + ' %'], ['Puissance disponible', W(cf.avail) + (F.phase === 'three' ? ' (' + F.volts + ' V × ' + F.amps + ' A × √3 × ' + F.maxUtil + ' %)' : ' (' + F.volts + ' V × ' + F.amps + ' A × ' + F.maxUtil + ' %)')], ['Disjoncteur', esc(F.cb)], ['Raccordée à', devLk(pduName) + ' › Entrée']])) + '</div><div>' +
      card('Utilisation électrique', feedLegsHTML(L, c, name) + '<div class="dcx-pad"><p class="dcx-mut">« Alloué » additionne la puissance allouée de chaque port raccordé, comme le fait la DCIM pour le plan de capacité : en 2N, chaque voie doit pouvoir porter seule toute la baie. « Mesuré » vient du PDU (SNMP, rPDU2PhaseStatusCurrent). ' + (cf.imbalance > 35 ? '<b>Déséquilibre entre phases : ' + cf.imbalance + ' %.</b>' : 'Déséquilibre entre phases : ' + cf.imbalance + ' %.') + '</p></div>', { flush: true }) + '</div></div>';
  }
  const fs = V.ui.q.feedsite || 'siege';
  const rows = Object.values(L.feeds).filter(f => !fs || L.racks[f.rack].site === fs).map(f => { const cf = c.feed[f.name]; return { txt: f.name + f.panel + f.rack, s: [f.name, f.panel, f.rack, f.type, f.volts, f.amps, cf.pct, cf.maxLegPct, cf.w], cls: cf.maxLegPct > 100 ? 'ko' : '', h: [lk(f.name, 'dcim/power-feeds/' + f.name), lk(f.panel, 'dcim/power-panels/' + f.panel), rackLk(f.rack), f.type === 'primary' ? 'Principale' : 'Redondante', (f.phase === 'three' ? '3Ø ' : '1Ø ') + f.volts + ' V', f.amps + ' A', bar(cf.pct), bar(cf.maxLegPct), W(cf.w)] }; });
  return pageHead(V, [['Alimentation'], ['Arrivées d\'alimentation']], 'Arrivées d\'alimentation') + '<div class="dcx-filt">' + Object.entries(L.sites).filter(([k]) => k !== 'stade').map(([k, s]) => '<button type="button" class="dcx-chip' + (fs === k ? ' on' : '') + '" data-a="feedsite" data-x="' + k + '">' + esc(s.name) + '</button>').join('') + '</div>' +
    card('Arrivées', sortable(V, 'feeds', [{ t: 'Nom', k: 1 }, { t: 'Panneau', k: 1 }, { t: 'Baie', k: 1 }, { t: 'Type', k: 1 }, { t: 'Tension', k: 1 }, { t: 'Intensité', k: 1 }, { t: 'Utilisation', k: 1 }, { t: 'Phase la plus chargée', k: 1 }, { t: 'Mesuré', k: 1, n: 1 }], rows), { flush: true });
};

// ------------------------------------------------------------------ opérations
PAGES['extras/journal-entries'] = V => {
  const L = V.L;
  const rows = L.journal.map(j => ({ txt: j.obj + j.comment, s: [j.time, j.obj, j.kind, j.comment], h: [esc(dt(j.time)), objLk(L, j.obj), badge({ info: 'Info', success: 'Succès', warning: 'Avertissement', danger: 'Danger' }[j.kind], j.kind === 'success' ? 'ok' : j.kind === 'danger' ? 'ko' : j.kind === 'warning' ? 'warn' : 'info'), esc(j.comment)] }));
  return pageHead(V, [['Opérations'], ['Entrées de journal']], 'Entrées de journal') + card('Entrées', sortable(V, 'journal', [{ t: 'Créée', k: 1 }, { t: 'Objet', k: 1 }, { t: 'Type', k: 1 }, { t: 'Commentaire' }], rows, { c: 0 }), { flush: true }) + '<p class="dcx-mut">Une entrée se crée depuis l\'onglet <b>Journal</b> de l\'objet concerné (site, baie ou équipement).</p>';
};
const objLk = (L, obj) => { const [t, n] = obj.split(':'); return t === 'site' ? lk(L.sites[n] ? L.sites[n].name : n, 'dcim/sites/' + (L.sites[n] ? L.sites[n].slug : n)) : t === 'rack' ? rackLk(n) : devLk(n); };
PAGES['core/changelog'] = V => pageHead(V, [['Opérations'], ['Journal des modifications']], 'Journal des modifications') + card('Modifications', changeTable(V.L.changelog), { flush: true });

// ------------------------------------------------------------------ module « Énergie et froid »
PAGES.plugin = (V, sub) => {
  const f = PLUG[sub.split('?')[0]] || PLUG.dash;
  const tabsList = [['plugins/energie', 'Tableau de bord'], ['plugins/energie/plan', 'Plan de salle'], ['plugins/energie/capacite', 'Plan de capacité'], ['plugins/energie/simulation', 'Simulation de panne'], ['plugins/energie/essai', 'Essai de bascule']];
  const cur = sub === 'dash' ? 'plugins/energie' : 'plugins/energie/' + sub;
  return pageHead(V, [['Plugins'], ['Énergie et froid', 'plugins/energie']], f.t, '', 'Module d\'extension · données SNMP des PDU et onduleurs, sondes BMC, climatiseurs') + tabs(tabsList, cur) + f.r(V);
};
const PLUG = {};
PLUG.dash = { t: 'Tableau de bord énergie et froid', r: V => {
  const L = V.L; const c = DC.compute(L); const s = c.site.siege; const al = alerts(L);
  const upsCard = (u) => { const U = L.ups[u]; const cu = c.ups[u]; const k = U.mode === 'online' ? 'ok' : 'ko'; return '<div class="dcx-ups ' + k + '"><h3>' + u.toUpperCase() + ' <small>' + esc(U.model) + ' · voie ' + U.side + '</small></h3>' + attrs([['Mode', U.mode === 'online' ? badge('Double conversion', 'ok') : U.mode === 'bypass' ? badge('By-pass', 'ko') : badge(U.mode, 'ko')], ['Charge', bar(cu.load) ], ['Phases (A)', cu.phaseA.map((a, i) => 'L' + (i + 1) + ' ' + nf(a, 1)).join(' · ')], ['Autonomie estimée', cu.runtime ? nf(cu.runtime / 60, 0) + ' min' : badge('aucune', 'ko')], ['Batteries', 'installées le ' + esc(U.battDate) + (U.test === 'Failed' ? ' · ' + badge('test en échec', 'ko') : U.test === 'Ok' ? ' · ' + badge('test OK', 'ok') : '')], ['Seuil batterie faible', U.lowRt + ' s']]) + '</div>'; };
  const units = Object.entries(L.cool.units).map(([n, u]) => '<tr><td><b>' + n + '</b><br><small class="dcx-mut">' + esc(u.pos) + '</small></td><td>' + (u.state === 'run' ? badge('En marche', 'ok') : badge(u.state === 'alarm' ? 'En défaut' : 'Arrêt', 'ko')) + (u.alarm ? '<br><small>' + esc(u.alarm) + '</small>' : '') + '</td><td class="num">' + nf(u.cap * (u.state === 'run' ? u.derate : 0), 1) + ' / ' + nf(u.cap, 0) + ' kW</td></tr>').join('');
  return '<div class="dcx-kpis big">' + kpi('Charge IT (salle S1)', nf(s.it, 2) + ' kW', 'somme des PDU') + kpi('Puissance totale', nf(s.facility, 2) + ' kW', 'IT + froid + pertes onduleurs + éclairage') + kpi('PUE instantané', nf(s.pue, 2), 'ISO/IEC 30134-2 : moyenne annuelle attendue', s.pue > 1.7 ? 'warn' : '') + kpi('Soufflage', nf(c.cool.supply, 1) + ' °C', 'consigne ' + L.cool.setpoint + ' °C', c.cool.supply > 24 ? 'ko' : '') + kpi('Froid N+1', c.cool.n1 ? 'Tenu' : 'Non tenu', nf(c.cool.it, 1) + ' kW pour ' + nf(c.cool.capN1, 1) + ' kW', c.cool.n1 ? '' : 'warn') + kpi('Température extérieure', nf(L.cool.outdoor, 0) + ' °C', L.cool.outdoor <= 15 ? 'free cooling possible' : 'compresseurs sollicités') + '</div>' +
    '<div class="dcx-grid g2">' + card('Onduleurs', '<div class="dcx-upsg">' + upsCard('ups-a') + upsCard('ups-b') + '</div>') + '<div>' + card('Climatisation (in-row)', '<div class="dcx-tw"><table class="dcx-t"><thead><tr><th>Unité</th><th>État</th><th class="num">Puissance frigorifique</th></tr></thead><tbody>' + units + '</tbody></table></div><p class="dcx-pad dcx-mut">Capacité disponible ' + nf(c.cool.cap, 1) + ' kW pour ' + nf(c.cool.it, 2) + ' kW de chaleur IT. ' + (c.cool.deficit > 0 ? '<b class="dcx-kot">Déficit ' + nf(c.cool.deficit, 2) + ' kW : la salle se réchauffe.</b>' : 'Bilan thermique positif.') + '</p>', { flush: true }) +
    card('Groupe électrogène et arrivée', attrs([['Arrivée Enedis', L.grid.mains ? badge('Présente', 'ok') : badge('Absente', 'ko')], ['Inverseur de sources', L.grid.ats === 'normal' ? 'Position NORMAL' : 'Position SECOURS'], ['Groupe', esc(L.grid.genset.model) + ' · ' + (L.grid.genset.state === 'stopped' ? 'à l\'arrêt, prêt' : L.grid.genset.state)], ['Réservoir', L.grid.genset.fuel + ' % (environ ' + nf(L.grid.genset.fuel * 0.24, 0) + ' h à la charge actuelle)'], ['Dernier essai en charge', esc(L.grid.genset.lastTest)]])) + '</div></div>' +
    card('Alertes', al.length ? '<ul class="dcx-al">' + al.map(([k, t, go]) => '<li class="' + k + '">' + ic(k === 'ko' ? 'err' : 'warn') + '<span>' + esc(t) + '</span>' + lk('Voir', go) + '</li>').join('') + '</ul>' : ban('ok', 'Aucune alerte.'));
} };
PLUG.plan = { t: 'Plan de salle', r: V => {
  const L = V.L;
  return card('Salle S1 et cage C12', '<svg class="dcx-plan" viewBox="0 0 760 300" role="img" aria-label="Plan de la salle S1 et de la cage C12">' + (DC.plan ? DC.plan(L, { esc }) : '') + '</svg><div class="dcx-leg"><span class="dcx-lg up">voie sous tension</span><span class="dcx-lg warn">phase &gt; 80 %</span><span class="dcx-lg over">phase &gt; 100 %</span><span class="dcx-lg hot">entrée d\'air &gt; 27 °C</span><span class="dcx-lg down">voie perdue</span><span class="dcx-lg open">U sans obturateur</span></div><p class="dcx-pad dcx-mut">Clique sur une baie pour ouvrir sa fiche. Les traits bleus partent de l\'onduleur A, les orange de l\'onduleur B.</p>', { flush: true });
} };
PLUG.capacite = { t: 'Plan de capacité', r: V => {
  const L = V.L; const c = DC.compute(L);
  const rows = Object.values(L.racks).filter(R => R.site !== 'stade').map(R => {
    const cr = c.rack[R.id]; const pref = R.site === 'stdenis' ? 'SDN2-' : ''; const fa = c.feed[pref + R.id + '-A'], fb = c.feed[pref + R.id + '-B'];
    const budget = R.engagedKW ? R.engagedKW * 1000 : Math.min(fa.avail, fb.avail);
    const free = DC.freeUnits(L, R.id); let best = 0, run = 0; for (let u = 1; u <= R.u; u++) { if (free.includes(u)) { run++; best = Math.max(best, run); } else run = 0; }
    const kgMax = Math.min(R.maxKg, R.floorKg); const pct = Math.round(100 * cr.alloc / budget);
    return { txt: R.id, s: [R.id, L.sites[R.site].name, cr.free, best, cr.kg, pct, Math.max(fa.maxLegPct, fb.maxLegPct)], cls: pct > 100 ? 'ko' : '', h: [rackLk(R.id), esc(L.sites[R.site].name), cr.free + ' U', best + ' U', nf(cr.kg, 0) + ' / ' + nf(kgMax, 0) + ' kg', kw(cr.alloc) + ' / ' + kw(budget) + bar(pct), bar(Math.max(fa.maxLegPct, fb.maxLegPct))] };
  });
  const oobFree = DC.portsOf(L, 'sw-oob01').filter(p => !DC.cableOf(L, 'sw-oob01', p)).length;
  const sim = capacitySim(V);
  return '<div class="dcx-kpis">' + kpi('Ports hors bande libres', oobFree + ' / 48', 'sw-oob01 (VLAN 98)') + kpi('Froid : marge N+1', nf(c.cool.capN1 - c.cool.it, 2) + ' kW', 'capacité après perte d\'une unité − charge IT', c.cool.capN1 - c.cool.it < 1 ? 'warn' : '') + kpi('Onduleurs : marge 2N', nf(Math.min(...Object.values(L.ups).map(u => u.kw)) * 0.8 - (c.ups['ups-a'].w + c.ups['ups-b'].w) / 1000, 1) + ' kW', 'une seule machine doit porter toute la salle à 80 % de sa puissance') + kpi('Cage C12', nf(Object.values(L.racks).filter(r => r.site === 'stdenis').reduce((s, r) => s + c.rack[r.id].alloc, 0) / 1000, 2) + ' / 6 kW', 'alloués / engagés') + '</div>' +
    card('Capacité par baie', sortable(V, 'cap', [{ t: 'Baie', k: 1 }, { t: 'Site', k: 1 }, { t: 'U libres', k: 1, n: 1 }, { t: 'Plus grand bloc', k: 1, n: 1 }, { t: 'Poids', k: 1 }, { t: 'Puissance allouée / budget par voie', k: 1 }, { t: 'Phase la plus chargée', k: 1 }], rows, { noTools: true }), { flush: true }) + sim +
    '<p class="dcx-mut">Budget d\'une baie du siège : la puissance disponible d\'<b>une</b> voie (règle des 80 % déjà appliquée), puisqu\'en 2N chaque voie doit pouvoir porter seule la baie. Cage C12 : la puissance engagée au contrat Ondalis.</p>';
} };
function capacitySim(V) {
  const L = V.L; const type = V.fv('capsim', 'type', 'r760'); const qty = Math.max(1, Math.min(12, +V.fv('capsim', 'qty', 2) || 1)); const site = V.fv('capsim', 'site', 'siege');
  const Tt = T[type]; const c = DC.compute(L);
  const res = Object.values(L.racks).filter(R => R.site === site).map(R => {
    const pref = R.site === 'stdenis' ? 'SDN2-' : ''; const fa = c.feed[pref + R.id + '-A'], fb = c.feed[pref + R.id + '-B'];
    const budget = R.engagedKW ? R.engagedKW * 1000 : Math.min(fa.avail, fb.avail);
    let slots = 0; const free = DC.freeUnits(L, R.id); let run = 0;
    for (let u = 1; u <= R.u + 1; u++) { if (free.includes(u)) run++; else { slots += Math.floor(run / Tt.u); run = 0; } }
    const byPower = Math.floor((budget - c.rack[R.id].alloc) / (Tt.alloc || 1));
    const byKg = Math.floor((Math.min(R.maxKg, R.floorKg) - c.rack[R.id].kg) / Tt.kg);
    const n = Math.max(0, Math.min(slots, byPower, byKg));
    const lim = n === slots ? 'espace' : n === byPower ? 'puissance' : 'poids';
    return [R.id, n, lim];
  });
  const total = res.reduce((s, r) => s + r[1], 0);
  return card('Simulation d\'ajout', '<div class="dcx-form inline">' + field('capsim', 'type', 'Type', V, { v: type, blank: false, opts: Object.entries(T).filter(([, t]) => t.psu.length && !t.pdu && !t.ats).map(([k, t]) => [k, t.mfr + ' ' + t.model]) }) + field('capsim', 'qty', 'Quantité', V, { v: qty, type: 'number' }) + field('capsim', 'site', 'Site', V, { v: site, blank: false, opts: Object.entries(L.sites).filter(([k]) => k !== 'stade').map(([k, s]) => [k, s.name]) }) + '</div>' +
    '<div class="dcx-tw"><table class="dcx-t sm"><thead><tr><th>Baie</th><th class="num">Équipements qui tiennent encore</th><th>Facteur limitant</th></tr></thead><tbody>' + res.map(([r, n, lim]) => '<tr><td>' + rackLk(r) + '</td><td class="num">' + n + '</td><td>' + esc(lim) + '</td></tr>').join('') + '</tbody></table></div>' +
    '<div class="dcx-pad">' + (total >= qty ? ban('ok', qty + ' × ' + esc(Tt.model) + ' : <b>ça tient</b> (' + total + ' emplacements possibles au total). Vérifie aussi le froid : +' + nf(qty * Tt.meas / 1000, 2) + ' kW de chaleur.') : ban('warn', qty + ' × ' + esc(Tt.model) + ' : <b>ne tient pas</b> (' + total + ' possibles). Il faut libérer de la place, de la puissance ou une baie.')) + '</div>', { flush: true });
}
PLUG.simulation = { t: 'Simulation de panne', r: V => {
  const L = V.L; const last = L.whatif;
  const hist = (L.ev || []).filter(e => e.k === 'whatif').slice(-6).reverse();
  return '<div class="dcx-grid g2"><div>' + card('Scénarios', '<ul class="dcx-scn">' + Object.entries(DC.scenarios).map(([k, s]) => '<li><div><b>' + esc(s.label) + '</b><small>' + esc(L.sites[s.site].name) + '</small></div>' + btn('Lancer', 'whatif', { x: k, k: 'sm pri', i: 'test' }) + '</li>').join('') + '</ul><p class="dcx-pad dcx-mut">La simulation recalcule l\'état de la salle sans rien couper : équipements qui perdraient l\'alimentation, phases qui dépasseraient 80 % de leur calibre en reprenant la charge, points chauds.</p>', { flush: true }) + '</div><div>' +
    card('Dernier résultat', last ? (last.ok ? ban('ok', '<b>' + esc(last.label) + '</b> : la salle tient. Aucun équipement perdu, aucune phase en surcharge, aucun point chaud.') : ban('ko', '<b>' + esc(last.label) + '</b> : échec.')) + (last.ok ? '' : attrs([['Équipements perdus', last.lost.length ? last.lost.map(devLk).join(', ') : 'aucun'], ['Phases en surcharge', last.over.length ? esc(last.over.join(' · ')) : 'aucune'], ['Points chauds', last.hot.length ? esc(last.hot.join(', ')) : 'aucun']])) : '<p class="dcx-mut">Aucune simulation lancée.</p>') +
    card('Historique', hist.length ? '<ul class="dcx-ul">' + hist.map(e => '<li>' + badge(e.ok ? 'OK' : 'Échec', e.ok ? 'ok' : 'ko') + ' ' + esc(e.label) + ' <small class="dcx-mut">' + esc(dt(e.t)) + '</small></li>').join('') + '</ul>' : '<p class="dcx-mut">—</p>') + '</div></div>';
} };
PLUG.essai = { t: 'Essai de bascule secteur → groupe', r: V => {
  const L = V.L; const c = DC.compute(L);
  const checks = [
    ['Onduleurs en double conversion', Object.values(L.ups).every(u => u.mode === 'online'), Object.entries(L.ups).map(([u, U]) => u + ' : ' + ({ online: 'double conversion', bypass: 'by-pass', off: 'arrêt' }[U.mode] || U.mode)).join(', ')],
    ['Chaque équipement actif alimenté par les deux voies (ou derrière un ATS)', !Object.entries(c.dev).some(([n, x]) => L.dev[n].site === 'siege' && L.dev[n].rack && x.running && !T[L.dev[n].type].ats && !DC.api.fedAB(L, n)), Object.entries(c.dev).filter(([n, x]) => L.dev[n].site === 'siege' && L.dev[n].rack && x.running && !T[L.dev[n].type].ats && !DC.api.fedAB(L, n)).map(([n]) => n).join(', ') || 'conforme'],
    ['Aucun U libre sans obturateur dans la salle', Object.values(L.racks).filter(r => r.site === 'siege').every(r => !DC.openUnits(L, r.id).length), Object.values(L.racks).filter(r => r.site === 'siege' && DC.openUnits(L, r.id).length).map(r => r.id + ' (' + DC.openUnits(L, r.id).length + ' U)').join(', ') || 'conforme'],
    ['Réservoir du groupe ≥ 50 %', L.grid.genset.fuel >= 50, L.grid.genset.fuel + ' %'],
    ['Climatiseurs en marche', Object.values(L.cool.units).every(u => u.state === 'run'), Object.entries(L.cool.units).map(([n, u]) => n + ' : ' + (u.state === 'run' ? 'en marche' : 'à l\'arrêt')).join(', ')],
  ];
  const last = L.tests[L.tests.length - 1];
  return '<div class="dcx-grid g2"><div>' + card('Conditions préalables', '<ul class="dcx-chk">' + checks.map(([t, ok, d]) => '<li class="' + (ok ? 'ok' : 'ko') + '">' + ic(ok ? 'ok' : 'warn') + '<div><b>' + esc(t) + '</b><small>' + esc(d) + '</small></div></li>').join('') + '</ul><div class="dcx-pad">' + btn('Lancer l\'essai', 'genset', { k: 'pri', i: 'bolt' }) + '<p class="dcx-mut">L\'essai ouvre réellement l\'arrivée Enedis : les onduleurs tiennent la charge sur batteries le temps que le groupe démarre (≈ 10 s), puis le groupe reprend la salle. Les climatiseurs, non secourus par les onduleurs, redémarrent après une temporisation de 180 s.</p></div>') + '</div><div>' +
    card('Dernier essai', last ? (last.ok ? ban('ok', 'Essai réussi : aucun équipement éteint, températures restées sous 29 °C.') : ban('ko', 'Essai en échec' + (last.dropped.length ? ' : ' + esc(last.dropped.join(', ')) + ' a perdu son alimentation' : '') + (last.hotPeak.length ? ' ; pics de température : ' + esc(last.hotPeak.join(', ')) : '') + '.')) + '<ol class="dcx-tl">' + last.steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>' : '<p class="dcx-mut">Aucun essai réalisé depuis la prise de poste.</p>') + '</div></div>';
} };

// ------------------------------------------------------------------ fenêtres modales
function modalHTML(V) {
  const m = V.ui.modal; const L = V.L;
  let title = '', body = '', foot = '';
  if (m.kind === 'pconn') {
    const d = L.dev[m.dev]; const srcs = Object.values(L.dev).filter(x => x.rack && x.rack === d.rack && (T[x.type].pdu || (T[x.type].ats && x.name !== d.name && !T[d.type].ats)));
    const src = V.fv('pconn', 'src', m.src || ''); const S = src && L.dev[src];
    const used = new Set(); for (const x of Object.values(L.dev)) for (const [p, ref] of Object.entries(x.power || {})) if (ref && DC.parseRef(ref).dev === src && !(x.name === d.name && p === m.port)) used.add(DC.parseRef(ref).n);
    const outs = S ? (T[S.type].pdu ? L.pdu[src].outlets : L.ats[src].outlets).map(o => [o.n, 'Prise ' + o.n + (T[S.type].pdu ? ' · ' + o.leg + ' · ' + o.kind : ' · C13') + (used.has(o.n) ? ' (occupée)' : '') + (o.on ? '' : ' · éteinte')]).filter(([n]) => !used.has(n)) : [];
    const cf = S && T[S.type].pdu ? DC.compute(L).feed[L.pdu[src].feed] : null;
    title = 'Connecter ' + esc(m.dev) + ' › ' + esc(m.port);
    body = '<div class="dcx-form">' + field('pconn', 'src', 'PDU ou ATS (même baie)', V, { v: src, opts: srcs.map(x => [x.name, x.name + ' — ' + (T[x.type].pdu ? 'voie ' + L.pdu[x.name].side : 'ATS')]), req: true }) + field('pconn', 'outlet', 'Prise d\'alimentation', V, { opts: outs, req: true, blank: S ? '— choisir une prise libre —' : '— choisir d\'abord un PDU —' }) + '</div>' + (cf ? '<p class="dcx-lbl">Charge actuelle de ' + esc(L.pdu[src].feed) + '</p><table class="dcx-t sm"><tbody>' + cf.legs.map(g => '<tr><td>' + g.leg + '</td><td>' + bar(g.pct) + '</td></tr>').join('') + '</tbody></table>' : '');
    foot = btn('Annuler', 'mclose', { k: 'ghost' }) + btn('Connecter', 'pconnok', { k: 'pri' });
  } else if (m.kind === 'iconn') {
    const peers = Object.values(L.dev).filter(x => x.name !== m.dev && DC.portsOf(L, x.name).length && !T[x.type].pdu).map(x => [x.name, x.name + ' (' + (x.rack || x.site) + ')']);
    const peer = V.fv('iconn', 'peer', m.dev.startsWith('pve') ? 'sw-oob01' : '');
    const pp = peer ? DC.portsOf(L, peer).filter(p => !DC.cableOf(L, peer, p)).map(p => [p, p]) : [];
    title = 'Connecter ' + esc(m.dev) + ' › ' + esc(m.port);
    body = '<div class="dcx-form">' + field('iconn', 'peer', 'Équipement B', V, { v: peer, opts: peers, req: true }) + field('iconn', 'peerPort', 'Interface B', V, { opts: pp, req: true, blank: peer ? '— choisir un port libre —' : '— choisir d\'abord un équipement —' }) + field('iconn', 'type', 'Type de câble', V, { v: 'cat6a', blank: false, opts: Object.entries(CABLE_TYPES).filter(([k]) => k !== 'power') }) + field('iconn', 'label', 'Étiquette', V, { ph: 'R02-U26-BMC', help: 'Même texte aux deux extrémités du câble. Convention : baie-U-port.' }) + field('iconn', 'color', 'Couleur', V, { v: 'bleu', blank: false, opts: [['bleu', 'Bleu (hors bande)'], ['jaune', 'Jaune (production)'], ['vert', 'Vert (stockage)'], ['noir', 'Noir'], ['rouge', 'Rouge (sécurité)']] }) + '</div>';
    foot = btn('Annuler', 'mclose', { k: 'ghost' }) + btn('Créer le câble', 'iconnok', { k: 'pri' });
  } else if (m.kind === 'cabedit') {
    const cb = L.cables[m.id];
    title = 'Modifier le câble #' + cb.id;
    body = '<div class="dcx-form">' + field('cabedit', 'label', 'Étiquette', V, { v: cb.label }) + field('cabedit', 'type', 'Type', V, { v: cb.type, blank: false, opts: Object.entries(CABLE_TYPES).filter(([k]) => k !== 'power') }) + field('cabedit', 'color', 'Couleur', V, { v: cb.color, blank: false, opts: [['bleu', 'Bleu'], ['jaune', 'Jaune'], ['vert', 'Vert'], ['noir', 'Noir'], ['rouge', 'Rouge']] }) + '</div>';
    foot = btn('Annuler', 'mclose', { k: 'ghost' }) + btn('Enregistrer', 'cabeditok', { x: cb.id, k: 'pri' });
  } else if (m.kind === 'confirm') {
    title = esc(m.title); body = '<p>' + m.html + '</p>'; foot = btn('Annuler', 'mclose', { k: 'ghost' }) + btn(m.ok || 'Confirmer', 'confirmok', { k: m.danger ? 'danger' : 'pri' });
  }
  return '<div class="dcx-mbg" data-a="mclose"></div><div class="dcx-modal" role="dialog" aria-modal="true" aria-labelledby="dcx-mt"><header><h2 id="dcx-mt">' + title + '</h2><button type="button" class="dcx-ib" data-a="mclose" aria-label="Fermer">' + ic('close') + '</button></header><div class="dcx-mb">' + body + '</div><footer>' + foot + '</footer></div>';
}

// ------------------------------------------------------------------ actions
const ACT = {
  nop: (V, x, el) => V.toast(esc(el.title || 'Action indisponible dans la simulation.'), 'info'),
  burger: V => { const narrow = V.root.classList.contains('narrow'); V.ui.nav = !(V.ui.nav == null ? !narrow : V.ui.nav); V.paint(); },
  navgrp: (V, x) => { const g = NAV.find(n => n.g === x); const active = g && g.items.some(([go]) => V.L.ui.route.startsWith(go)); const cur = V.ui.open[x] != null ? V.ui.open[x] : active || (g && g.plugin); V.ui.open[x] = !cur; V.paint(); },
  acct: V => { V.ui.acct = !V.ui.acct; V.paint(); },
  sort: (V, x) => { const [k, i] = x.split(':'); const s = V.ui.sort[k] || { c: 0, d: 1 }; V.ui.sort[k] = { c: +i, d: s.c === +i ? -s.d : 1 }; V.paint(); },
  elevface: (V, x) => { V.ui.q.elevface = x; V.paint(); },
  feedsite: (V, x) => { V.ui.q.feedsite = x; V.paint(); },
  elevadd: (V, x) => { V.ui.f.devadd = { rack: x.split(':')[0], pos: x.split(':')[1], face: x.split(':')[2], site: V.L.racks[x.split(':')[0]].site }; V.go('dcim/devices/add?' + x); },
  mclose: V => { V.ui.modal = null; V.paint(); },
  pconn: (V, x) => { const [dev, port] = x.split('|'); const ref = V.L.dev[dev].power[port]; delete V.ui.f.pconn; if (!V.L.dev[dev].rack) { V.toast(esc(dev) + ' n\'est pas installé dans une baie : renseigne d\'abord sa baie et sa position.', 'ko'); return; } V.ui.modal = { kind: 'pconn', dev, port, src: ref ? DC.parseRef(ref).dev : '' }; if (ref) V.F('pconn').src = DC.parseRef(ref).dev; V.paint(); },
  pconnok: V => { const m = V.ui.modal; const src = V.fv('pconn', 'src', m.src); const outlet = V.fv('pconn', 'outlet', ''); if (!src || !outlet) { V.toast('Choisis un PDU et une prise.', 'ko'); return; } V.ui.modal = null; V.act('power.connect', { device: m.dev, port: m.port, src, outlet: +outlet }, esc(m.dev) + ' › ' + esc(m.port) + ' raccordé à ' + esc(src) + ' prise ' + outlet + '.'); },
  pdisc: (V, x) => { const [dev, port] = x.split('|'); V.ui.modal = { kind: 'confirm', title: 'Déconnecter le cordon', html: 'Débrancher <b>' + esc(dev) + ' › ' + esc(port) + '</b> ? Si c\'est la dernière alimentation sous tension, l\'équipement s\'éteint.', ok: 'Déconnecter', danger: true, run: () => V.act('power.disconnect', { device: dev, port }, 'Cordon débranché.') }; V.paint(); },
  iconn: (V, x) => { const [dev, port] = x.split('|'); delete V.ui.f.iconn; V.ui.modal = { kind: 'iconn', dev, port }; V.paint(); },
  iconnok: V => { const m = V.ui.modal; const peer = V.fv('iconn', 'peer', m.dev.startsWith('pve') ? 'sw-oob01' : ''); const peerPort = V.fv('iconn', 'peerPort', ''); if (!peer || !peerPort) { V.toast('Choisis l\'équipement et l\'interface B.', 'ko'); return; } V.ui.modal = null; V.act('iface.connect', { device: m.dev, port: m.port, peer, peerPort, type: V.fv('iconn', 'type', 'cat6a'), label: V.fv('iconn', 'label', ''), color: V.fv('iconn', 'color', 'bleu') }, 'Câble créé.'); },
  cabedit: (V, x) => { delete V.ui.f.cabedit; V.ui.modal = { kind: 'cabedit', id: +x }; V.paint(); },
  cabeditok: (V, x) => { const cb = V.L.cables[x]; V.ui.modal = null; V.act('cable.edit', { id: +x, label: V.fv('cabedit', 'label', cb.label), type: V.fv('cabedit', 'type', cb.type), color: V.fv('cabedit', 'color', cb.color) }, 'Câble modifié.'); },
  cabdel: (V, x) => { V.ui.modal = { kind: 'confirm', title: 'Supprimer le câble #' + x, html: 'Le câble sera retiré de la documentation. Pense à le retirer physiquement.', ok: 'Supprimer', danger: true, run: () => V.act('cable.delete', { id: +x }, 'Câble supprimé.') }; V.paint(); },
  confirmok: V => { const m = V.ui.modal; V.ui.modal = null; if (m && m.run) m.run(); else V.paint(); },
  devcreate: V => {
    const f = V.ui.f.devadd || {}; const r = V.act('device.create', { name: f.name, type: f.type, role: f.role, site: f.site || 'siege', rack: f.rack || null, pos: f.pos || null, face: f.face || 'front', status: f.status || 'active', serial: f.serial || '', asset: f.asset || '', comments: f.comments || '' }, d => 'Équipement ' + esc(d.name) + ' créé.');
    if (r) { delete V.ui.f.devadd; V.go('dcim/devices/' + r.name); }
  },
  devsave: (V, x) => {
    const d = V.L.dev[x]; const f = V.ui.f['edit-' + x] || {};
    const a = { name: x }; for (const k of ['role', 'serial', 'asset', 'site', 'rack', 'face', 'status', 'comments']) if (f[k] !== undefined) a[k] = f[k];
    if (f.pos !== undefined) a.pos = f.pos; else if (f.rack !== undefined && f.rack !== d.rack) a.pos = null;
    if (f.site !== undefined && f.site !== d.site && f.rack === undefined) { a.rack = null; a.pos = null; }
    const r = V.act('device.edit', a, 'Équipement ' + esc(x) + ' modifié.');
    if (r) { delete V.ui.f['edit-' + x]; V.go('dcim/devices/' + x); }
  },
  devdel: (V, x) => { V.ui.modal = { kind: 'confirm', title: 'Supprimer ' + x, html: 'Supprimer <b>' + esc(x) + '</b> de la DCIM ? Ses câbles seront supprimés avec lui.', ok: 'Supprimer', danger: true, run: () => { if (V.act('device.delete', { name: x }, 'Équipement supprimé.')) V.go('dcim/devices'); } }; V.paint(); },
  rescreate: V => { const f = V.ui.f.res || {}; const pre = (V.L.ui.route.split('?')[1] || ''); const r = V.act('reservation.add', { rack: f.rack || pre, units: f.units, desc: f.desc, tenant: f.tenant || 'Aurora' }, x => 'Réservation #' + x.id + ' créée.'); if (r) { delete V.ui.f.res; V.go('dcim/racks/' + r.rack + '/reservations'); } },
  resdel: (V, x) => V.act('reservation.delete', { id: +x }, 'Réservation supprimée.'),
  circcreate: V => { const f = V.ui.f.circ || {}; const r = V.act('circuit.add', { cid: f.cid, provider: f.provider, type: f.type || 'cross-connect', status: f.status || 'active', site: f.site || 'stdenis', termDev: f.termDev || null, termPort: f.termPort || null, termZ: f.termZ, desc: f.desc, commit: f.commit }, x => 'Circuit ' + esc(x.cid) + ' créé.'); if (r) { delete V.ui.f.circ; V.go('circuits/circuits/' + r.cid); } },
  jradd: (V, x) => { const form = 'jr-' + x; const f = V.ui.f[form] || {}; const r = V.act('journal.add', { obj: x, kind: f.kind || 'info', comment: f.comment }, 'Entrée de journal enregistrée.'); if (r) { delete V.ui.f[form]; V.paint(); } },
  blanks: (V, x) => { const n = DC.openUnits(V.L, x).length; V.ui.modal = { kind: 'confirm', title: 'Poser des obturateurs dans ' + x, html: n + ' U libres de <b>' + esc(x) + '</b> recevront un obturateur 1U. L\'air froid ne passera plus que par les équipements, l\'air chaud ne reviendra plus vers l\'avant.', ok: 'Poser ' + n + ' obturateurs', run: () => V.act('rack.blanks', { rack: x, units: 'all' }, n + ' obturateurs posés dans ' + esc(x) + '.') }; V.paint(); },
  atspref: (V, x) => V.act('ats.pref', { name: x, pref: V.L.ats[x].pref === 'A' ? 'B' : 'A' }, 'Source préférée modifiée.'),
  whatif: (V, x) => { const r = V.act('whatif', { key: x }); if (r) V.toast(r.ok ? 'Simulation au vert : ' + esc(r.label) : 'Simulation en échec : ' + esc(r.label), r.ok ? 'ok' : 'ko'); },
  genset: V => { V.ui.modal = { kind: 'confirm', title: 'Lancer l\'essai de bascule', html: 'L\'arrivée Enedis va être ouverte pour de vrai. Les conditions préalables non remplies peuvent éteindre des équipements de production. Continuer ?', ok: 'Lancer l\'essai', danger: true, run: () => { const r = V.act('genset.test', {}); if (r) V.toast(r.ok ? 'Essai réussi.' : 'Essai en échec : voir le compte rendu.', r.ok ? 'ok' : 'ko'); } }; V.paint(); },
};

// ------------------------------------------------------------------ enregistrement
const tabIcon = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC.rack + '</svg>';
DC.consoles = L => [{ id: 'netbox', label: 'DCIM · dcim.aurora.local', url: 'dcim.aurora.local/' + (L.ui && L.ui.route && L.ui.route !== 'home' ? L.ui.route + '/' : ''), icon: tabIcon, mount }];
DC.elevation = elevation;
})(typeof window !== 'undefined' ? window : globalThis);

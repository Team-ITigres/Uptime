/* Uptime · Cloud et conteneurs (BTS SIO SISR) — cadre du portail Azure simulé, repris du cours « Azure » : barre du haut, recherche, menu,
   lames avec menu de ressource, barre de commandes, tableaux filtrables, assistants à onglets, volets, notifications et déploiements.
   Icônes maison, aucun logo. Les pages sont dans console-portail.js. Même état que le terminal ; chaque action appelle ctx.changed(). */
(function (G) {
'use strict';
const X = G.BCL, OP = X.op;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const enc = s => encodeURIComponent(s), dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
const URLB = 'https://portal.azure.com/#@aurora-sport.fr/';
const PAGES = [], page = (re, fn) => PAGES.push([re, fn]), A = {};
const NOTES = new WeakMap(), DEPS = new WeakMap(), SEEN = new WeakMap(); // par mission : survivent à la fermeture du navigateur simulé
// ===================================================================== icônes maison (traits fins, 16 × 16)
const IC = {
  home: '<path d="M2.5 7.5 8 2.8l5.5 4.7V13a.8.8 0 0 1-.8.8H3.3a.8.8 0 0 1-.8-.8z"/><path d="M6.5 13.8V9.5h3v4.3"/>',
  tree: '<rect x="6" y="1.8" width="4" height="3" rx=".6"/><rect x="1.8" y="11" width="4" height="3" rx=".6"/><rect x="10.2" y="11" width="4" height="3" rx=".6"/><path d="M8 4.8v3M3.8 11V7.8h8.4V11"/>',
  key: '<circle cx="5.2" cy="10.6" r="2.6"/><path d="m7.1 8.7 6.1-6.1M11 4.8l1.6 1.6M9.6 6.2l1.2 1.2"/>',
  rg: '<rect x="1.8" y="2.6" width="12.4" height="10.8" rx="1.4"/><path d="M4.6 6h6.8M4.6 8.6h6.8M4.6 11.2h4"/>',
  user: '<circle cx="8" cy="5.4" r="2.6"/><path d="M2.6 14c.4-3 2.6-4.6 5.4-4.6s5 1.6 5.4 4.6"/>',
  users: '<circle cx="6" cy="5.6" r="2.2"/><path d="M1.8 13.4c.3-2.5 2-3.8 4.2-3.8s3.9 1.3 4.2 3.8"/><path d="M10.4 3.6a2.1 2.1 0 1 1 0 4.1M11.6 9.8c1.5.4 2.4 1.6 2.6 3.6"/>',
  shield: '<path d="M8 1.8 13.2 3.6v4.1c0 3-2.2 5.4-5.2 6.5-3-1.1-5.2-3.5-5.2-6.5V3.6z"/><path d="m5.8 8 1.6 1.6 3-3.2"/>',
  net: '<path d="M3 4.6 1.4 8 3 11.4M13 4.6 14.6 8 13 11.4"/><circle cx="5.4" cy="8" r=".9"/><circle cx="8" cy="8" r=".9"/><circle cx="10.6" cy="8" r=".9"/>',
  wall: '<rect x="1.8" y="2.6" width="12.4" height="10.8" rx="1"/><path d="M1.8 6.2h12.4M1.8 9.8h12.4M6 2.6v3.6M10 6.2v3.6M6 9.8v3.6"/>',
  eye: '<path d="M1.6 8s2.4-4.4 6.4-4.4 6.4 4.4 6.4 4.4-2.4 4.4-6.4 4.4S1.6 8 1.6 8z"/><circle cx="8" cy="8" r="2"/>',
  vm: '<rect x="1.8" y="2.4" width="12.4" height="8.6" rx="1.2"/><path d="M5.6 14h4.8M8 11v3"/>',
  bastion: '<path d="M3 14V6l5-3.6L13 6v8"/><path d="M6 14v-4h4v4M3 6h10"/>',
  vault: '<rect x="2" y="2" width="12" height="12" rx="1.6"/><circle cx="8" cy="8" r="2.6"/><path d="M8 5.4V4M8 12v-1.4M10.6 8H12M4 8h1.4"/>',
  policy: '<path d="M4 1.8h6l2.4 2.4v10H4z"/><path d="M6 7.4h4.4M6 9.8h4.4M6 12.2h2.6"/><path d="M10 1.8v2.4h2.4"/>',
  log: '<path d="M3 2.4h10v11.2H3z"/><path d="M5.4 5.4h5.2M5.4 8h5.2M5.4 10.6h3.4"/>',
  lock: '<rect x="3.2" y="7" width="9.6" height="7" rx="1.2"/><path d="M5.4 7V5a2.6 2.6 0 0 1 5.2 0v2"/>',
  tag: '<path d="M2.2 8.4V2.8h5.6l6 6-5.6 5.6z"/><circle cx="5.2" cy="5.8" r="1"/>',
  plus: '<path d="M8 3v10M3 8h10"/>', trash: '<path d="M3 4.4h10M6.2 4.4V2.6h3.6v1.8M4.4 4.4l.6 9h6l.6-9"/>', x: '<path d="m4 4 8 8M12 4l-8 8"/>',
  play: '<path d="M5 3.2v9.6L12.6 8z"/>', stop: '<rect x="4" y="4" width="8" height="8" rx="1"/>', power: '<path d="M8 1.8v5.4"/><path d="M4.6 4.2a5 5 0 1 0 6.8 0"/>',
  ok: '<circle cx="8" cy="8" r="6"/><path d="m5.2 8.2 1.9 1.9 3.8-4"/>', warn: '<path d="M8 2 14.6 13.6H1.4z"/><path d="M8 6.4v3.4M8 11.6v.1"/>', info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.2v4M8 5v.1"/>', err: '<circle cx="8" cy="8" r="6"/><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4"/>',
  search: '<circle cx="7" cy="7" r="4.4"/><path d="m10.4 10.4 3.4 3.4"/>', menu: '<path d="M2.4 4.4h11.2M2.4 8h11.2M2.4 11.6h11.2"/>', up: '<path d="M4 9l4-4 4 4"/>', down: '<path d="M4 7l4 4 4-4"/>', chev: '<path d="m6 4 4 4-4 4"/>', chevl: '<path d="m10 4-4 4 4 4"/>',
  refresh: '<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M13 2.6V5h-2.4"/>', check: '<path d="m3.2 8.4 3 3 6.6-6.8"/>', id: '<rect x="1.8" y="3" width="12.4" height="10" rx="1.2"/><circle cx="5.6" cy="7.4" r="1.4"/><path d="M3.8 11c.4-1 1-1.6 1.8-1.6s1.4.6 1.8 1.6M9 6.6h3.4M9 9h3.4"/>',
  bell: '<path d="M4 11.4V7.2a4 4 0 0 1 8 0v4.2l1.2 1.2H2.8z"/><path d="M6.6 13.8a1.5 1.5 0 0 0 2.8 0"/>', gear: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.8M8 12.6v1.8M1.6 8h1.8M12.6 8h1.8M3.5 3.5l1.3 1.3M11.2 11.2l1.3 1.3M3.5 12.5l1.3-1.3M11.2 4.8l1.3-1.3"/>',
  help: '<circle cx="8" cy="8" r="6"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.4M8 11.4v.1"/>', shell: '<rect x="1.8" y="2.6" width="12.4" height="10.8" rx="1.2"/><path d="m4.4 6 2.2 2-2.2 2M8 10.4h3.6"/>',
  star: '<path d="m8 2.2 1.8 3.7 4 .6-2.9 2.8.7 4L8 11.4l-3.6 1.9.7-4L2.2 6.5l4-.6z"/>', more: '<circle cx="3.6" cy="8" r=".9"/><circle cx="8" cy="8" r=".9"/><circle cx="12.4" cy="8" r=".9"/>',
  grid: '<rect x="2" y="2" width="5" height="5" rx=".6"/><rect x="9" y="2" width="5" height="5" rx=".6"/><rect x="2" y="9" width="5" height="5" rx=".6"/><rect x="9" y="9" width="5" height="5" rx=".6"/>',
  globe: '<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c1.8 1.8 2.6 3.8 2.6 6S9.8 12.2 8 14M8 2C6.2 3.8 5.4 5.8 5.4 8s.8 4.2 2.6 6"/>',
  nic: '<rect x="1.8" y="4" width="12.4" height="8" rx="1"/><path d="M4.4 12v1.6M6.8 12v1.6M9.2 12v1.6M11.6 12v1.6M4.4 7h3.2v2.2H4.4z"/>',
  bulb: '<path d="M5.6 10.4A4.2 4.2 0 1 1 10.4 10.4V12H5.6z"/><path d="M6.2 14h3.6"/>', ext: '<path d="M3 5.4h3V4a1.4 1.4 0 0 1 2.8 0v1.4h3v3h-1.4a1.4 1.4 0 0 0 0 2.8h1.4V14H3z"/>',
  disk: '<ellipse cx="8" cy="4" rx="5.4" ry="2"/><path d="M2.6 4v8c0 1.1 2.4 2 5.4 2s5.4-.9 5.4-2V4"/>', size: '<rect x="1.8" y="1.8" width="12.4" height="12.4" rx="1"/><path d="M9 4.4h2.6V7M7 11.6H4.4V9M11.6 4.4 8.6 7.4M4.4 11.6l3-3"/>',
  plug: '<path d="M6 1.8v3M10 1.8v3M4.4 4.8h7.2v3a3.6 3.6 0 0 1-7.2 0z"/><path d="M8 11.4v2.8"/>', edit: '<path d="m10.6 2.6 2.8 2.8-7.6 7.6H3v-2.8z"/>', copy: '<rect x="5" y="5" width="8.4" height="8.4" rx="1"/><path d="M11 5V3.4a.8.8 0 0 0-.8-.8H3.4a.8.8 0 0 0-.8.8v6.8a.8.8 0 0 0 .8.8H5"/>',
  cols: '<rect x="2" y="2.6" width="12" height="10.8" rx="1"/><path d="M6 2.6v10.8M10 2.6v10.8"/>', props: '<path d="M2.6 4h10.8M2.6 8h10.8M2.6 12h10.8"/><circle cx="5.4" cy="4" r="1.1"/><circle cx="10.6" cy="8" r="1.1"/><circle cx="7" cy="12" r="1.1"/>',
  deploy: '<path d="M8 1.8 13.4 5v6L8 14.2 2.6 11V5z"/><path d="M2.6 5 8 8.2 13.4 5M8 8.2v6"/>', dash: '<rect x="1.8" y="1.8" width="5.6" height="7" rx=".6"/><rect x="8.6" y="1.8" width="5.6" height="4" rx=".6"/><rect x="8.6" y="7.2" width="5.6" height="7" rx=".6"/><rect x="1.8" y="10" width="5.6" height="4.2" rx=".6"/>',
  wrench: '<path d="M10.6 1.8a3.4 3.4 0 0 0-3.2 4.6L2.2 11.6a1.5 1.5 0 0 0 2.2 2.2l5.2-5.2a3.4 3.4 0 0 0 4.6-3.2l-2 2-2-.4-.4-2z"/>', flow: '<path d="M2 5h9M8.4 2.4 11 5 8.4 7.6M14 11H5M7.6 8.4 5 11l2.6 2.6"/>',
  feedback: '<circle cx="8" cy="8" r="6"/><path d="M5.6 9.6c.6.9 1.4 1.3 2.4 1.3s1.8-.4 2.4-1.3"/><path d="M6 6.4v.1M10 6.4v.1"/>', arrowr: '<path d="M3 8h10M9 4l4 4-4 4"/>', filter: '<path d="M2.4 3h11.2L9.4 8.2V13l-2.8-1.4V8.2z"/>',
};
const ic = (n, c) => `<svg class="bcl-ic ${c || ''}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
// icône de service : pastille colorée (couleurs génériques, pas les icônes officielles)
const svc = (n, tone, big) => `<span class="bcl-si bcl-t-${tone || 'b'}${big ? ' bcl-si-l' : ''}" aria-hidden="true">${ic(n)}</span>`;

// ===================================================================== catalogue des services (libellés du portail français)
const SVC = {
  create: ['Créer une ressource', 'plus', 'create', 'b', null], all: ['Toutes les ressources', 'grid', 'all', 'b', 'Général'], rgs: ['Groupes de ressources', 'rg', 'rgs', 'b', 'Général'],
  vms: ['Machines virtuelles', 'vm', 'vms', 'b', 'Calcul'], webs: ['App Services', 'globe', 'webs', 'g', 'Web'], disks: ['Disques', 'disk', 'disks', 'b', 'Stockage'],
  vnets: ['Réseaux virtuels', 'net', 'vnets', 'g', 'Mise en réseau'], nsgs: ['Groupes de sécurité réseau', 'wall', 'nsgs', 'b', 'Mise en réseau'], pips: ['Adresses IP publiques', 'globe', 'pips', 'b', 'Mise en réseau'], nics: ['Interfaces réseau', 'nic', 'nics', 'g', 'Mise en réseau'],
  cost: ['Gestion des coûts', 'dash', 'cost', 'g', 'Gestion et gouvernance'], advisor: ['Advisor', 'bulb', 'advisor', 'b', 'Gestion et gouvernance'], activity: ['Journal d\'activité', 'log', 'activity', 'b', 'Surveillance'],
};
const FAV = ['all', 'rgs', 'vms', 'webs', 'disks', 'vnets', 'nsgs', 'pips', 'cost', 'advisor', 'activity'], TYPES = Object.fromEntries(Object.entries(X.TYPES).map(([k, t]) => [k, [t[1], t[2], t[3]]])), typeOf = t => TYPES[t] || [t, 'rg', 'b'], routeOf = r => `r/${r.type}/${enc(r.rg)}/${enc(r.name)}`;
const SECT = { rg: 'rgs', calc: 'cost', budget: 'cost' }, LISTK = { vm: 'vms', web: 'webs', asp: 'webs', disk: 'disks', vnet: 'vnets', nsg: 'nsgs', pip: 'pips', nic: 'nics' }, sect = r => { const p = String(r || 'home').split('/'); return p[0] === 'r' ? LISTK[p[1]] : p[0]; };

// ===================================================================== composants
const h = {
  btn: (t, o = {}) => `<button type="button" class="bcl-btn${o.primary ? ' bcl-pri' : ''}${o.danger ? ' bcl-dng' : ''}${o.link ? ' bcl-lnk' : ''}${o.sm ? ' bcl-sm' : ''}"${o.a ? ` data-a="${o.a}"` : ''}${o.go ? ` data-go="${esc(o.go)}"` : ''}${o.x != null ? ` data-x="${esc(o.x)}"` : ''}${o.y != null ? ` data-y="${esc(o.y)}"` : ''}${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.d ? ' disabled' : ''}>${o.ic ? ic(o.ic) : ''}<span>${t}</span></button>`,
  link: (t, go) => `<button type="button" class="bcl-btn bcl-lnk" data-go="${esc(go)}">${t}</button>`,
  badge: (t, tone) => `<span class="bcl-bdg bcl-${tone || 'n'}">${t}</span>`,
  alert: (k, html) => `<div class="bcl-al bcl-al-${k}" role="${k === 'err' ? 'alert' : 'status'}">${ic(k === 'err' ? 'err' : k === 'warn' ? 'warn' : k === 'ok' ? 'ok' : 'info')}<div>${html}</div></div>`,
  card: (title, body, o = {}) => `<section class="bcl-card ${o.cls || ''}">${title || o.actions ? `<header>${title ? `<h2>${title}</h2>` : ''}${o.sub ? `<small>${o.sub}</small>` : ''}<div class="bcl-ca">${o.actions || ''}</div></header>` : ''}<div class="bcl-cb">${body}</div></section>`,
  kv: rows => `<dl class="bcl-kv">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v == null || v === '' ? '<span class="bcl-mut">—</span>' : v}</dd></div>`).join('')}</dl>`,
  // panneau « Essentiel » d'une vue d'ensemble : deux colonnes de paires clé / valeur
  ess: (left, right, json) => `<section class="bcl-ess"><header><b>${ic('down')}Essentiel</b>${json ? `<button type="button" class="bcl-btn bcl-lnk" data-go="${esc(json)}">Vue JSON</button>` : ''}</header><div class="bcl-ess-g">${h.kv(left)}${h.kv(right || [])}</div></section>`,
  head: (t, sub, actions, kind) => `<div class="bcl-ph"><div>${kind ? `<small class="bcl-kind">${kind}</small>` : ''}<h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div><div class="bcl-pa">${actions || ''}</div></div>`,
  field: (l, ctl, o = {}) => `<label class="bcl-fld${o.err ? ' bcl-bad' : ''}"><span>${l}${o.req ? ' <b aria-hidden="true">*</b>' : ''}</span>${ctl}${o.hint ? `<small>${o.hint}</small>` : ''}${o.err ? `<em role="alert">${o.err}</em>` : ''}</label>`,
  // ligne de formulaire d'assistant : libellé à gauche, contrôle à droite (comme les lames « Créer »)
  frow: (l, ctl, o = {}) => { const tag = o.group ? 'div' : 'label'; return `<${tag} class="bcl-fr${o.err ? ' bcl-bad' : ''}"${o.group ? ` role="group" aria-label="${esc(String(l).replace(/<[^>]+>/g, ''))}"` : ''}><span class="bcl-frl">${l}${o.req ? ' <b aria-hidden="true">*</b>' : ''}${o.info ? `<i class="bcl-inf" title="${esc(o.info)}">${ic('info')}</i>` : ''}</span><span class="bcl-frc">${ctl}${o.hint ? `<small>${o.hint}</small>` : ''}${o.err ? `<em role="alert">${ic('err')}${o.err}</em>` : ''}</span></${tag}>`; },
  sec: (t, p) => `<div class="bcl-sec"><h3>${t}</h3>${p ? `<p>${p}</p>` : ''}</div>`,
  input: (f, v, o = {}) => `<input class="bcl-in" data-f="${f}" value="${esc(v == null ? '' : v)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''} type="${o.type || 'text'}"${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.live ? ' data-live="1"' : ''}${o.d ? ' disabled' : ''} autocomplete="off" spellcheck="false">`,
  area: (f, v, o = {}) => `<textarea class="bcl-in bcl-ta" data-f="${f}"${o.label ? ` aria-label="${esc(o.label)}"` : ''} rows="${o.rows || 6}" spellcheck="false"${o.ro ? ' readonly' : ''}>${esc(v == null ? '' : v)}</textarea>`,
  select: (f, v, opts, o = {}) => `<select class="bcl-in" data-f="${f}" data-live="1"${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.d ? ' disabled' : ''}>${opts.map(x => { const [val, lab] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`,
  check: (f, v, lab, hint, o = {}) => `<label class="bcl-chk"><input type="checkbox" data-f="${f}" data-live="1"${v ? ' checked' : ''}${o.d ? ' disabled' : ''}><span>${lab}${hint ? `<small>${hint}</small>` : ''}</span></label>`,
  radio: (f, v, opts) => `<span class="bcl-rad">${opts.map(([val, lab, hint, d]) => `<label><input type="radio" name="${esc(f)}" data-f="${f}" data-live="1" value="${esc(val)}"${String(val) === String(v) ? ' checked' : ''}${d ? ' disabled' : ''}><span>${lab}${hint ? `<small>${hint}</small>` : ''}</span></label>`).join('')}</span>`,
  tabs: (a, cur, items) => `<div class="bcl-tabs" role="tablist">${items.map(([k, l, n]) => `<button type="button" role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}" data-go="${esc(a + k)}">${l}${n != null ? `<i>${n}</i>` : ''}</button>`).join('')}</div>`,
  // onglets d'état local (sans changer d'URL) : data-a="utab"
  utabs: (path, cur, items) => `<div class="bcl-tabs" role="tablist">${items.map(([k, l, n]) => `<button type="button" role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}" data-a="utab" data-x="${esc(path)}" data-y="${esc(k)}">${l}${n != null ? `<i>${n}</i>` : ''}</button>`).join('')}</div>`,
  empty: (t, s, b, icon) => `<div class="bcl-empty">${svc(icon || 'info', 'n', true)}<b>${t}</b><p>${s || ''}</p>${b || ''}</div>`,
  code: s => `<code class="bcl-code">${esc(s)}</code>`,
  state: s => { const x = { running: ['En cours d\'exécution', 'ok'], stopped: ['Arrêté (toujours facturé)', 'warn'], deallocated: ['Arrêté (libéré)', 'n'], Allow: ['Autoriser', 'ok'], Deny: ['Refuser', 'err'] }[s] || [s, 'n']; return `<span class="bcl-st bcl-st-${x[1]}"><i aria-hidden="true"></i>${x[0]}</span>`; },
  // barre de commandes en haut de lame : [libellé, options] ou '|' (séparateur)
  cmd: items => `<div class="bcl-cmd" role="toolbar" aria-label="Commandes">${items.filter(Boolean).map(x => x === '|' ? '<span class="bcl-cmd-s" aria-hidden="true"></span>' : `<button type="button" class="bcl-cb-b${x[1].danger ? ' bcl-cb-d' : ''}"${x[1].a ? ` data-a="${x[1].a}"` : ''}${x[1].go ? ` data-go="${esc(x[1].go)}"` : ''}${x[1].x != null ? ` data-x="${esc(x[1].x)}"` : ''}${x[1].y != null ? ` data-y="${esc(x[1].y)}"` : ''}${x[1].d ? ' disabled' : ''}${x[1].pop ? ' aria-haspopup="menu"' : ''}>${ic(x[1].ic || 'chev')}<span>${x[0]}</span>${x[1].pop ? ic('down', 'bcl-cb-dd') : ''}</button>${x[1].menu || ''}`).join('')}</div>`,
};
const st = (l, tone) => `<span class="bcl-st bcl-st-${tone}"><i aria-hidden="true"></i>${l}</span>`;
// pastille de filtre (« Abonnement : Tous ») : data-a="pop" ouvre la liste, data-a="pset" choisit une valeur
function pill(V, path, label, cur, opts) {
  const open = V.ui.pop === path; const curLab = (opts.find(o => String(o[0]) === String(cur == null ? '' : cur)) || opts[0] || ['', 'Tous'])[1];
  return `<span class="bcl-pw"><button type="button" class="bcl-pill${cur ? ' bcl-pill-on' : ''}" data-a="pop" data-x="${esc(path)}" aria-expanded="${open}" aria-haspopup="listbox">${label} : <b>${esc(curLab)}</b>${ic('down')}</button>${open ? `<div class="bcl-pop" role="listbox" aria-label="${esc(label)}">${opts.map(([v, l]) => `<button type="button" role="option" aria-selected="${String(v) === String(cur == null ? '' : cur)}" data-a="pset" data-x="${esc(path)}" data-y="${esc(v)}">${String(v) === String(cur == null ? '' : cur) ? ic('check') : '<i class="bcl-sp"></i>'}${esc(l)}</button>`).join('')}</div>` : ''}</span>`;
}
// menu déroulant d'une commande (« + Ajouter ▾ ») : items [libellé, route] ou [libellé, action, x]
const popMenu = (V, path, items) => V.ui.pop === path ? `<div class="bcl-pop bcl-pop-m" role="menu">${items.map(([l, go, a, x]) => `<button type="button" role="menuitem"${go ? ` data-go="${esc(go)}"` : ''}${a ? ` data-a="${a}"` : ''}${x != null ? ` data-x="${esc(x)}"` : ''}>${l}</button>`).join('')}</div>` : '';

// tableau : filtre texte, pastilles, tri, sélection par cases à cocher, pagination
function table(V, id, c) {
  const t = V.tb(id); let rows = c.rows.slice();
  if (t.q && c.search) rows = rows.filter(r => c.search(r).toLowerCase().includes(t.q.toLowerCase()));
  for (const p of c.pills || []) { const v = t.pf[p.k]; if (v) rows = rows.filter(r => String(p.get(r)) === v); }
  if (t.sort != null && c.cols[t.sort[0]] && c.cols[t.sort[0]].s) { const f = c.cols[t.sort[0]].s; rows.sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * (t.sort[1] === 'desc' ? -1 : 1); }); }
  const per = c.per || 15; const pages = Math.max(1, Math.ceil(rows.length / per)); if (t.page > pages) t.page = pages; const cur = rows.slice((t.page - 1) * per, t.page * per);
  const keys = c.sel ? rows.filter(r => !c.selOff || !c.selOff(r)).map(c.sel) : []; t.sel = t.sel.filter(k => keys.includes(k)); const all = keys.length && keys.every(k => t.sel.includes(k));
  const from = rows.length ? (t.page - 1) * per + 1 : 0;
  const filt = c.search || (c.pills || []).length ? `<div class="bcl-flt">${c.search ? `<div class="bcl-sr">${ic('search')}<input type="search" data-tq="${id}" value="${esc(t.q || '')}" placeholder="${esc(c.ph || 'Filtrer pour n\'importe quel champ...')}" aria-label="${esc(c.ph || 'Filtrer le tableau')}" autocomplete="off"></div>` : ''}${(c.pills || []).map(p => pill(V, `tb:${id}:${p.k}`, p.t, t.pf[p.k] || '', [['', p.all || 'Tous']].concat(p.opts))).join('')}${(c.pills || []).some(p => t.pf[p.k]) || t.q ? `<button type="button" class="bcl-btn bcl-lnk bcl-sm" data-a="treset" data-x="${id}">Réinitialiser les filtres</button>` : ''}</div>` : '';
  return `<div class="bcl-tw">${filt}<div class="bcl-tn">${c.count ? c.count(rows) : `Affichage de ${from} à ${from ? from + cur.length - 1 : 0} sur ${rows.length} enregistrement${rows.length > 1 ? 's' : ''}.`}${c.sel && t.sel.length ? ` <b>${t.sel.length} sélectionné(s)</b>` : ''}</div>
  <div class="bcl-ts"><table class="bcl-t"><thead><tr>${c.sel ? `<th class="bcl-cbx"><input type="checkbox" data-a="tselall" data-x="${id}" aria-label="Tout sélectionner"${all ? ' checked' : ''}${keys.length ? '' : ' disabled'}></th>` : ''}${c.cols.map((k, i) => `<th${k.right ? ' class="r"' : ''}${t.sort && t.sort[0] === i ? ` aria-sort="${t.sort[1] === 'desc' ? 'descending' : 'ascending'}"` : ''}>${k.s ? `<button type="button" data-a="tsort" data-x="${id}" data-y="${i}">${k.t}<span class="bcl-so">${t.sort && t.sort[0] === i ? ic(t.sort[1] === 'desc' ? 'down' : 'up') : ic('up', 'bcl-so0')}</span></button>` : k.t}</th>`).join('')}</tr></thead><tbody>${cur.length ? cur.map(r => { const key = c.sel ? c.sel(r) : null; const on = c.sel && t.sel.includes(key); return `<tr class="${on ? 'bcl-on ' : ''}${c.rowCls ? c.rowCls(r) || '' : ''}">${c.sel ? `<td class="bcl-cbx">${c.selOff && c.selOff(r) ? '' : `<input type="checkbox" data-a="tsel" data-x="${id}" data-y="${esc(key)}" aria-label="Sélectionner"${on ? ' checked' : ''}>`}</td>` : ''}${c.cols.map(k => `<td${k.right ? ' class="r"' : ''}>${k.r(r)}</td>`).join('')}</tr>`; }).join('') : `<tr><td colspan="${c.cols.length + (c.sel ? 1 : 0)}" class="bcl-none">${c.empty || 'Aucun élément à afficher.'}</td></tr>`}</tbody></table></div>
  ${pages > 1 ? `<div class="bcl-pg"><button type="button" class="bcl-btn bcl-sm" data-a="tpage" data-x="${id}" data-y="-1"${t.page <= 1 ? ' disabled' : ''}>${ic('chevl')}<span>Précédent</span></button><span>Page ${t.page} sur ${pages}</span><button type="button" class="bcl-btn bcl-sm" data-a="tpage" data-x="${id}" data-y="1"${t.page >= pages ? ' disabled' : ''}><span>Suivant</span>${ic('chev')}</button></div>` : ''}</div>`;
}

// ===================================================================== lames
const crumbs = list => `<nav class="bcl-crumb" aria-label="Fil d'Ariane">${[['Accueil', 'home']].concat(list || []).map(([l, r]) => r ? `<button type="button" data-go="${esc(r)}">${esc(l)}</button>` : `<span>${esc(l)}</span>`).join(ic('chev'))}</nav>`;
// o : { crumbs, icon, tone, title, kind, menu: [[groupe|null, [[clé, libellé, icône, route]]]], tab, cmds, body, close }
function blade(V, o) {
  const items = (o.menu || []).flatMap(([, it]) => it); const curIt = items.find(x => x[0] === o.tab);
  const q = (V.ui.rmq || '').toLowerCase(); const shut = V.ui.rmc;
  const menu = o.menu ? `<nav class="bcl-rm" aria-label="Menu de la ressource"><div class="bcl-rm-s">${ic('search')}<input type="search" data-rmq="1" value="${esc(V.ui.rmq || '')}" placeholder="Rechercher" aria-label="Rechercher dans le menu" autocomplete="off"><button type="button" class="bcl-btn bcl-lnk" data-a="rmfold" aria-label="Réduire le menu">${ic('chevl')}${ic('chevl')}</button></div>${o.menu.map(([g, it]) => { const vis = it.filter(x => !q || x[1].toLowerCase().includes(q)); if (!vis.length) return ''; const closed = g && shut[g] && !q; return `<div class="bcl-rmg">${g ? `<button type="button" class="bcl-rmh" data-a="rmgrp" data-x="${esc(g)}" aria-expanded="${!closed}">${ic(closed ? 'chev' : 'down')}<span>${g}</span></button>` : ''}${closed ? '' : vis.map(([k, l, i, r]) => `<button type="button" data-go="${esc(r)}" class="bcl-rmi${k === o.tab ? ' on' : ''}${g ? ' bcl-rmin' : ''}"${k === o.tab ? ' aria-current="page"' : ''}>${ic(i)}<span>${l}</span></button>`).join('')}</div>`; }).join('')}</nav>` : '';
  const title = `${esc(o.title)}${curIt && curIt[0] !== (o.home || 'overview') ? ` <span class="bcl-bsep">|</span> ${curIt[1]}` : ''}`;
  return `${crumbs(o.crumbs)}<div class="bcl-bl"><div class="bcl-bh">${svc(o.icon || 'rg', o.tone, true)}<div class="bcl-bt"><h1>${title}</h1>${o.kind ? `<small>${o.kind}</small>` : ''}</div><span class="bcl-bha"><button type="button" class="bcl-btn bcl-lnk bcl-ib" data-a="fav" aria-label="Ajouter aux favoris" aria-pressed="false">${ic('star')}</button><button type="button" class="bcl-btn bcl-lnk bcl-ib" data-a="more" aria-label="Plus d'actions">${ic('more')}</button></span><button type="button" class="bcl-btn bcl-lnk bcl-ib bcl-bx" data-go="${esc(o.close || 'home')}" aria-label="Fermer la lame">${ic('x')}</button></div>
  <div class="bcl-bb${o.menu && !V.ui.rmoff ? '' : ' bcl-nomenu'}">${o.menu && !V.ui.rmoff ? menu : ''}${o.menu && V.ui.rmoff ? `<button type="button" class="bcl-rm-open" data-a="rmfold" aria-label="Développer le menu">${ic('chev')}${ic('chev')}</button>` : ''}<section class="bcl-bc">${o.cmds ? h.cmd(o.cmds) : ''}<div class="bcl-bcc">${V.flashHTML()}${o.body}</div></section></div></div>`;
}
// lame de liste (« Groupes de ressources ☆ … / Aurora ») sans menu
const listBlade = (V, o) => blade(V, Object.assign({ kind: `${X.TENANT.name} (${X.TENANT.domain})` }, o));
// ===================================================================== assistant de création à onglets
// o : { id, title, crumbs, close, tabs: [{ k, t, r(f) }], errors(f) → [[clé d'onglet, message]], summary(f) → [[section, [[k, v]]]], create(V, f), createLabel }
function wizard(V, o) {
  WZ[o.id] = { n: o.tabs.length, create: o.create };
  const f = V.get(o.id); const tabs = o.tabs.concat([{ k: 'review', t: o.reviewLabel || 'Vérifier + créer' }]); const i = Math.min(f._t || 0, tabs.length - 1); const cur = tabs[i];
  const errs = o.errors(f); const errTabs = new Set(errs.map(e => e[0])); const last = i === tabs.length - 1;
  let body;
  if (last) body = `${errs.length ? h.alert('err', `<b>Échec de la validation.</b> Corrige les erreurs ci-dessous avant de continuer.<ul class="bcl-errl">${errs.map(([k, m]) => `<li><button type="button" class="bcl-btn bcl-lnk" data-a="wzt" data-x="${o.id}" data-y="${tabs.findIndex(t => t.k === k)}">${esc((tabs.find(t => t.k === k) || {}).t || k)}</button> : ${m}</li>`).join('')}</ul>`) : h.alert('ok', '<b>Validation réussie</b>')}${o.summary(f).map(([s, rows]) => `<div class="bcl-rv"><h3>${s}</h3>${h.kv(rows)}</div>`).join('')}`;
  else body = cur.r(f);
  const next = tabs[i + 1];
  return `${crumbs(o.crumbs)}<div class="bcl-bl bcl-wz"><div class="bcl-bh"><div class="bcl-bt"><h1>${esc(o.title)}</h1>${o.kind ? `<small>${o.kind}</small>` : ''}</div><span class="bcl-bha"><button type="button" class="bcl-btn bcl-lnk bcl-ib" data-a="more" aria-label="Plus d'actions">${ic('more')}</button></span><button type="button" class="bcl-btn bcl-lnk bcl-ib bcl-bx" data-go="${esc(o.close || 'home')}" aria-label="Fermer">${ic('x')}</button></div>
  <div class="bcl-wzt" role="tablist">${tabs.map((t, j) => `<button type="button" role="tab" aria-selected="${j === i}" class="${j === i ? 'on' : ''}" data-a="wzt" data-x="${o.id}" data-y="${j}">${t.t}${f._v && errTabs.has(t.k) ? '<i class="bcl-wze" aria-label="erreur"></i>' : ''}</button>`).join('')}</div>
  <div class="bcl-wzb">${V.flashHTML()}${body}</div>
  <footer class="bcl-wzf">${last ? h.btn(o.createLabel || 'Créer', { a: 'wzgo', x: o.id, primary: true, d: errs.length > 0 }) : h.btn(o.reviewLabel || 'Vérifier + créer', { a: 'wzt', x: o.id, y: tabs.length - 1, primary: true })}${h.btn('&lt; Précédent', { a: 'wzt', x: o.id, y: i - 1, d: i === 0 })}${h.btn(next ? `Suivant : ${next.t} &gt;` : 'Suivant &gt;', { a: 'wzt', x: o.id, y: i + 1, d: !next })}${last ? '' : `<button type="button" class="bcl-btn bcl-lnk bcl-wzc" data-go="${esc(o.close || 'home')}">Abandonner</button>`}</footer></div>`;
}
const WZ = {}; // id → spécification (pour le bouton Créer)

// ===================================================================== montage
X.mountPortal = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { f: {}, tb: {}, flash: [], dlg: null, menu: false, dock: false, panel: null, pop: null, q: '', qOpen: false, rmq: '', rmc: {}, rmoff: false, gone: false };
  const root = document.createElement('div'); root.className = 'bcl-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  if (!NOTES.has(L)) NOTES.set(L, { list: [], unread: 0 }); if (!DEPS.has(L)) DEPS.set(L, []); if (!SEEN.has(L)) SEEN.set(L, []);
  V.notes = () => NOTES.get(L); V.deps = () => DEPS.get(L); V.seen = () => SEEN.get(L);
  V.f = (k, init) => { if (ui.f[k] == null) ui.f[k] = typeof init === 'function' ? init() : JSON.parse(JSON.stringify(init || {})); return ui.f[k]; };
  V.tb = id => ui.tb[id] = ui.tb[id] || { q: '', sort: null, page: 1, pf: {}, sel: [] };
  V.get = p => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ui.f);
  V.set = (p, v) => { const ks = p.split('.'); let o = ui.f; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; };
  V.notify = (k, title, body, go) => { const n = V.notes(); const x = { id: Date.now() + '-' + n.list.length, k, title, body: body || '', at: Date.now(), go: go || null }; n.list.unshift(x); n.list.splice(30); if (ui.panel !== 'notes') n.unread++; return x; };
  V.flash = (kind, msg) => { if (kind === 'ok') { V.notify('ok', msg); if (ctx.toast) ctx.toast(msg); return; } ui.flash = [{ kind, msg }].concat(ui.flash).slice(0, 3); if (kind === 'err') V.notify('err', 'Échec de l\'opération', msg); };
  V.flashHTML = () => ui.flash.length ? `<div class="bcl-fls" aria-live="polite">${ui.flash.map(f => `<div class="bcl-fl bcl-fl-${f.kind}" role="${f.kind === 'err' ? 'alert' : 'status'}">${ic(f.kind === 'err' ? 'err' : f.kind === 'ok' ? 'ok' : 'info')}<span>${f.msg}</span><button type="button" class="bcl-btn bcl-lnk" data-a="flx" aria-label="Fermer le message">${ic('x')}</button></div>`).join('')}</div>` : '';
  let mounting = true; // pendant l'ouverture, l'espace de mission n'est pas encore prêt à enregistrer : on le prévient juste après
  V.changed = () => { if (!ctx.changed) return; if (mounting) setTimeout(() => { if (!ui.gone) ctx.changed(); }, 0); else ctx.changed(); };
  V.ev = (t, o) => { const last = L.ev[L.ev.length - 1]; const x = Object.assign({ t }, o || {}); if (last && JSON.stringify(last) === JSON.stringify(x)) return; X.ev(L, t, o); V.changed(); };
  // exécute une opération du modèle avec message de succès ou d'erreur ARM
  V.act = (fn, ok) => {
    if (!L.d.login) { V.flash('err', 'Session expirée : reconnecte-toi (<code>az login</code> dans le terminal, ou « Se connecter » en haut à droite).'); render(); return false; }
    try { const r = fn(); if (ok) V.flash('ok', typeof ok === 'function' ? ok(r) : ok); V.changed(); render(); return r === undefined ? true : r; }
    catch (e) { if (!(e instanceof X.Err)) throw e; V.flash('err', `<b>${esc(e.code)}</b> : ${esc(e.message)}${e.aide ? `<br><i>${esc(e.aide)}</i>` : ''}`); V.changed(); render(); return false; }
  };
  // déploiement : l'opération s'applique tout de suite (l'état est la source de vérité), l'affichage passe « en cours » puis « terminé »
  V.deploy = (name, rgLabel, fn, target) => {
    if (!L.d.login) { V.flash('err', 'Session expirée : reconnecte-toi avant de déployer.'); render(); return; }
    const dep = { name, rg: rgLabel, t: Date.now(), st: 'run', items: [], err: null, go: null };
    try { const out = fn(); dep.items = out.items || []; dep.go = out.go || null; } catch (e) { if (!(e instanceof X.Err)) throw e; dep.err = `${e.code} : ${e.message}${e.aide ? ' (' + e.aide + ')' : ''}`; }
    V.deps().unshift(dep); const n = V.notify('run', 'Déploiement en cours...', `Le déploiement vers le groupe de ressources « ${esc(rgLabel)} » est en cours.`, 'deploy/' + enc(name));
    V.changed(); ui.flash = []; V.go('deploy/' + enc(name), { keepFlash: true });
    setTimeout(() => { dep.st = dep.err ? 'fail' : 'ok'; Object.assign(n, dep.err ? { k: 'err', title: 'Échec du déploiement', body: `Le déploiement « ${esc(name)} » a échoué. Clique ici pour plus de détails.` } : { k: 'ok', title: 'Déploiement réussi', body: `Le déploiement « ${esc(name)} » vers le groupe de ressources « ${esc(rgLabel)} » a réussi.` }); if (ui.panel !== 'notes') V.notes().unread++; if (!dep.err && ctx.toast) ctx.toast(`Déploiement réussi : ${esc(name)}`); if (!ui.gone) render(); }, 1400);
  };
  V.go = (route, o = {}) => { ui.dlg = null; ui.pop = null; ui.menu = false; if (ui.panel !== 'shell') ui.panel = null; ui.qOpen = false; if (!o.keepFlash) ui.flash = []; if (!o.keepForm) for (const k of Object.keys(ui.f)) if (!k.startsWith('~')) delete ui.f[k]; if (bladeKey(route) !== bladeKey(L.ui.route)) { ui.tb = {}; ui.rmq = ''; } L.ui.route = route; ctx.setUrl && ctx.setUrl(URLB + route); entered(route); render(); const m = root.querySelector('.bcl-main'); if (m) m.scrollTop = 0; };
  V.dialog = d => { ui.dlg = d; render(); };
  V.pane = d => { ui.dlg = Object.assign({ pane: true }, d); render(); };
  V.close = () => { ui.dlg = null; render(); };
  V.confirm = (title, body, label, fn, danger) => V.dialog({ title, body, label, fn, danger });
  V.render = () => render();
  V.sel = id => V.tb(id).sel.slice();
  const bladeKey = r => { const p = String(r || 'home').split('/'); return p[0] === 'iam' ? 'iam' : p.slice(0, 2).join('/'); };
  function entered(route) { // consulter une page compte comme une observation (objectifs « lire », « lister »)
    const p = route.split('/').map(dec), s = p[0]; V.ev('page', { r: route }); if (/^(all|vms|rgs|disks|webs)$/.test(s)) V.ev('list', { by: 'portail', k: { all: 'res', vms: 'vm', disks: 'disk', rgs: 'rg', webs: 'web' }[s] }); if (s === 'rg' && p[1]) V.ev('list', { by: 'portail', k: 'res' });
    if (s === 'r' && p[1] === 'vm') V.ev('vm-read', { name: p[3] }); if (s === 'r' && p[1] === 'nsg') V.ev('rules-read', { nsg: p[3] }); if (s === 'cost') V.ev('cost', { tab: p[1] || 'analyse' });
    if ((s === 'r' && p[3]) || (s === 'rg' && p[1])) { const key = route.split('/').slice(0, s === 'rg' ? 2 : 4).join('/'), sn = V.seen(), i = sn.findIndex(x => x.r === key); if (i >= 0) sn.splice(i, 1); sn.unshift({ r: key, t: Date.now() }); sn.splice(8); }
  }
  function pageOf(r) {
    for (const [re, fn] of PAGES) { const m = re.exec(r); if (m) { try { return fn(V, m.slice(1).map(x => x == null ? x : dec(x))); } catch (e) { if (e instanceof X.Err) return crumbs([]) + h.alert('err', esc(e.message)); console.error(e); return crumbs([]) + h.alert('err', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)); } } }
    return crumbs([]) + h.empty('Page introuvable', 'Cette page n\'existe pas dans le portail simulé.', h.btn('Accueil', { go: 'home', primary: true }));
  }
  // ---------------------------------------------------------------- barre du haut, recherche globale, panneaux
  function searchHTML() {
    const q = ui.q.trim().toLowerCase(); if (!ui.qOpen || !q) return '';
    const svcs = Object.entries(SVC).filter(([k, s]) => k !== 'create' && s[0].toLowerCase().includes(q)).slice(0, 6);
    const res = L.d.res.filter(r => r.name.toLowerCase().includes(q)).slice(0, 7).map(r => [r.name, typeOf(r.type)[0], routeOf(r), typeOf(r.type)[1]]);
    const rgs = L.d.rgs.filter(g => g.name.toLowerCase().includes(q)).slice(0, 4).map(g => [g.name, 'Groupe de ressources', 'rg/' + enc(g.name), 'rg']);
    const out = [];
    if (svcs.length) out.push(`<div class="bcl-gsg"><b>Services</b>${svcs.map(([, s]) => `<button type="button" data-go="${s[2]}">${svc(s[1], s[3])}<span>${esc(s[0])}</span></button>`).join('')}</div>`);
    const rr = res.concat(rgs); if (rr.length) out.push(`<div class="bcl-gsg"><b>Ressources</b>${rr.map(([n, t, r, i]) => `<button type="button" data-go="${esc(r)}">${ic(i)}<span>${esc(n)}<small>${esc(t)}</small></span></button>`).join('')}</div>`);
    if (!out.length) out.push(`<p class="bcl-gsn">Aucun résultat pour « ${esc(ui.q)} ».</p>`);
    return `<div class="bcl-gsr" role="listbox" aria-label="Résultats de la recherche">${out.join('')}<div class="bcl-gsf">Recherche dans l'abonnement Aurora - Projets</div></div>`;
  }
  function topHTML() {
    const n = V.notes(); const me = L.d.login ? { user: X.TENANT.user } : null, ini = 'AL';
    return `<header class="bcl-top"><button type="button" class="bcl-tb bcl-burger" data-a="menu" aria-label="Afficher le menu du portail" aria-expanded="${ui.menu}">${ic('menu')}</button><button type="button" class="bcl-brand" data-go="home">Microsoft Azure</button><span class="bcl-simb">Simulation</span>
    <div class="bcl-gs">${ic('search')}<input type="search" data-gq="1" value="${esc(ui.q)}" placeholder="Rechercher des ressources, services et documents (G+/)" aria-label="Recherche globale" autocomplete="off" spellcheck="false">${searchHTML()}</div>
    <div class="bcl-tis"><button type="button" class="bcl-tb${ui.panel === 'shell' ? ' on' : ''}" data-a="panel" data-x="shell" aria-label="Cloud Shell" title="Cloud Shell">${ic('shell')}</button><button type="button" class="bcl-tb${ui.panel === 'notes' ? ' on' : ''}" data-a="panel" data-x="notes" aria-label="Notifications${n.unread ? ` (${n.unread} non lues)` : ''}" title="Notifications">${ic('bell')}${n.unread ? `<i class="bcl-nb">${n.unread}</i>` : ''}</button><button type="button" class="bcl-tb${ui.panel === 'help' ? ' on' : ''}" data-a="panel" data-x="help" aria-label="Aide et support" title="Aide + support">${ic('help')}</button></div>
    ${me ? `<button type="button" class="bcl-acct${ui.panel === 'account' ? ' on' : ''}" data-a="panel" data-x="account" aria-label="Compte : ${esc(me.user)}"><span><b>${esc(me.user)}</b><small>AURORA (AURORA-SPORT.FR)</small></span><i class="bcl-av" aria-hidden="true">${esc(ini)}</i></button>` : `<button type="button" class="bcl-btn bcl-pri bcl-sm bcl-login" data-a="login">Se connecter</button>`}</header>`;
  }
  function menuHTML(docked) {
    const it = (k, extra) => { const s = SVC[k]; const on = sect(L.ui.route) === s[2] || (SECT[sect(L.ui.route)] === s[2]); return `<button type="button" data-go="${s[2]}" class="${on ? 'on' : ''}${extra || ''}"${on ? ' aria-current="page"' : ''}>${svc(s[1], s[3])}<span>${s[0]}</span></button>`; };
    return `<nav class="bcl-pm${docked ? ' bcl-pm-d' : ''}" aria-label="Menu du portail">${docked ? '' : `<button type="button" class="bcl-tb bcl-pm-x" data-a="menu" aria-label="Fermer le menu du portail">${ic('x')}</button>`}
    <button type="button" data-go="create" class="bcl-pm-c">${ic('plus')}<span>Créer une ressource</span></button><button type="button" data-go="home" class="${L.ui.route === 'home' ? 'on' : ''}">${ic('home')}<span>Accueil</span></button><button type="button" data-go="services" class="${L.ui.route === 'services' ? 'on' : ''}">${ic('menu')}<span>Tous les services</span></button>
    <b class="bcl-pm-h">${ic('star')}FAVORIS</b>${FAV.map(k => it(k)).join('')}</nav>`;
  }
  function panelHTML() {
    const p = ui.panel; if (!p) return ''; const n = V.notes(); let body = '', title = '';
    if (p === 'shell') return `<section class="bcl-shell" aria-label="Cloud Shell"><header><span class="bcl-shs">${ic('shell')}<b>Cloud Shell</b></span><button type="button" class="bcl-tb" data-a="panel" data-x="shell" aria-label="Fermer Cloud Shell">${ic('x')}</button></header><div class="bcl-shb"><p>Le vrai portail ouvre ici un terminal. Dans cette simulation, sers-toi de l'onglet <code>poste</code>, à côté : la commande <code>az</code> y agit sur le même abonnement.</p></div></section>`;
    if (p === 'notes') { title = 'Notifications'; body = `<div class="bcl-pnh"><button type="button" class="bcl-btn bcl-lnk" data-a="notesclear"${n.list.length ? '' : ' disabled'}>Ignorer tout</button></div>${n.list.length ? `<ul class="bcl-nl">${n.list.map(x => `<li class="bcl-nl-${x.k}">${x.k === 'run' ? '<span class="bcl-spin" aria-hidden="true"></span>' : ic(x.k === 'err' ? 'err' : x.k === 'ok' ? 'ok' : 'info')}<div>${x.go ? `<button type="button" class="bcl-btn bcl-lnk bcl-nlt" data-go="${esc(x.go)}">${x.title}</button>` : `<b>${x.title}</b>`}${x.body ? `<p>${x.body}</p>` : ''}<small>${ago(x.at)}</small></div><button type="button" class="bcl-btn bcl-lnk bcl-ib" data-a="notedel" data-x="${esc(x.id)}" aria-label="Ignorer la notification">${ic('x')}</button></li>`).join('')}</ul>` : '<p class="bcl-mut bcl-pnp">Aucune nouvelle notification de cette session.</p>'}`; }
    else if (p === 'help') { title = 'Aide + support'; body = `<ul class="bcl-pnl"><li>${ic('bulb')}<div><b>Rien n'est vrai ici</b><p>Aucune machine n'est louée, aucun euro n'est dépensé. « Réinitialiser », en haut de la mission, remet tout à neuf.</p></div></li><li>${ic('search')}<div><b>Tu ne trouves pas une ressource ?</b><p>Tape son nom dans la barre de recherche, en haut.</p></div></li><li>${ic('log')}<div><b>Qui a fait quoi ?</b><p>Le journal d'activité garde chaque création et chaque suppression.</p><button type="button" class="bcl-btn bcl-lnk" data-go="activity">Ouvrir le journal d'activité</button></div></li></ul>`; }
    else { title = 'Compte'; body = `<div class="bcl-acc"><i class="bcl-av bcl-av-l" aria-hidden="true">AL</i><div><b>${X.TENANT.user}</b><small>Aurora · ${X.TENANT.domain}</small><small>Abonnement : ${X.TENANT.sub}</small></div></div><ul class="bcl-pnl"><li>${ic('users')}<div><b>Ton rôle</b><p>Contributeur : tu crées et supprimes des ressources, sans pouvoir donner de droits à d'autres.</p></div></li></ul>`; }
    return `<aside class="bcl-pn" aria-label="${esc(title)}"><header><h2>${title}</h2><button type="button" class="bcl-tb" data-a="panel" data-x="${p}" aria-label="Fermer">${ic('x')}</button></header><div class="bcl-pnb">${body}</div></aside>`;
  }
  function dlgHTML() {
    const d = ui.dlg; if (!d) return '';
    const body = typeof d.body === 'function' ? d.body(V) : d.body;
    if (d.pane) return `<div class="bcl-mod bcl-mod-p" data-a="dlgbg"><div class="bcl-dlg bcl-cpane" role="dialog" aria-modal="true" aria-label="${esc(d.title)}" tabindex="-1"><header><h2>${d.title}</h2><button type="button" class="bcl-btn bcl-lnk bcl-ib" data-a="dlgx" aria-label="Fermer">${ic('x')}</button></header><div class="bcl-db">${V.flashHTML()}${body}</div><footer>${d.fn ? h.btn(d.label || 'Enregistrer', { a: 'dlgok', primary: true }) : ''}${h.btn(d.fn ? 'Annuler' : 'Fermer', { a: 'dlgx' })}</footer></div></div>`;
    return `<div class="bcl-mod" data-a="dlgbg"><div class="bcl-dlg" role="dialog" aria-modal="true" aria-label="${esc(d.title)}" tabindex="-1"><header><h2>${d.title}</h2><button type="button" class="bcl-btn bcl-lnk bcl-ib" data-a="dlgx" aria-label="Fermer">${ic('x')}</button></header><div class="bcl-db">${body}</div><footer>${d.fn ? h.btn(d.label || 'Confirmer', { a: 'dlgok', primary: !d.danger, danger: d.danger }) : ''}${h.btn('Annuler', { a: 'dlgx' })}</footer></div></div>`;
  }
  function render() {
    if (ui.gone) return;
    const ae = document.activeElement; let fk = null; if (ae && root.contains(ae) && ae.dataset) fk = ae.dataset.f ? '[data-f="' + ae.dataset.f + '"]' : ae.dataset.tq ? '[data-tq="' + ae.dataset.tq + '"]' : ae.dataset.gq ? '[data-gq]' : ae.dataset.rmq ? '[data-rmq]' : null;
    const SCR = ['.bcl-main', '.bcl-bc', '.bcl-wzb', '.bcl-rm', '.bcl-db', '.bcl-pnb']; const tops = SCR.map(q => { const n = root.querySelector(q); return n ? n.scrollTop : 0; }); const same = ui.lastRoute === L.ui.route; ui.lastRoute = L.ui.route;
    const body = pageOf(L.ui.route);
    root.innerHTML = `${topHTML()}<div class="bcl-body">${ui.dock ? menuHTML(true) : ''}<main class="bcl-main" tabindex="-1">${body}</main></div>${ui.menu && !ui.dock ? `<div class="bcl-scrim" data-a="menu"></div>${menuHTML(false)}` : ''}${panelHTML()}${dlgHTML()}`;
    SCR.forEach((q, i) => { const n = root.querySelector(q); if (n && (same || q === '.bcl-rm')) n.scrollTop = tops[i]; });
    if (fk) { const n = root.querySelector(fk); if (n && n.focus && n.type !== 'checkbox' && n.type !== 'radio') { n.focus(); if (n.setSelectionRange && n.value != null && (n.type === 'text' || n.type === 'search' || n.tagName === 'TEXTAREA')) try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) { /* champ sans sélection */ } } }
    else if (ui.dlg) { const d = root.querySelector('.bcl-dlg'); if (d) d.focus(); }
  }
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); const g = e.target.closest('[data-go]');
    if (ui.pop && !e.target.closest('.bcl-pop') && !(a && /^(pop|cmdpop)$/.test(a.dataset.a))) { ui.pop = null; if (!a && !g) { render(); return; } }
    if (ui.qOpen && !e.target.closest('.bcl-gs')) { ui.qOpen = false; if (!a && !g) { render(); return; } }
    if (a && root.contains(a)) { const n = a.dataset.a; if (n === 'dlgbg') { if (e.target === a) V.close(); return; } if (A[n]) { if (a.type !== 'checkbox' && a.type !== 'radio') e.preventDefault(); A[n](V, a.dataset, a); return; } }
    if (g && root.contains(g)) { e.preventDefault(); if (ui.q && g.closest('.bcl-gs')) ui.q = ''; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (t.dataset.tq) { const tb = V.tb(t.dataset.tq); tb.q = t.value; tb.page = 1; render(); return; } if (t.dataset.gq) { ui.q = t.value; ui.qOpen = true; render(); return; } if (t.dataset.rmq) { ui.rmq = t.value; render(); return; } if (t.dataset.f != null && !t.dataset.live) V.set(t.dataset.f, t.value); else if (t.dataset.f != null && t.tagName === 'INPUT' && /^(text|search|password|number)$/.test(t.type)) { V.set(t.dataset.f, t.value); render(); } });
  root.addEventListener('focusin', e => { if (e.target.dataset && e.target.dataset.gq && !ui.qOpen && ui.q) { ui.qOpen = true; render(); } });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.snnsg != null) { const p = L.ui.route.split('/'), v = X.res(L, 'vnet', dec(p[3]), dec(p[2])); if (v) V.act(() => OP.subnetSet(L, v, { name: t.dataset.snnsg, nsg: t.value || null }), t.value ? `Groupe de sécurité réseau associé au sous-réseau ${esc(t.dataset.snnsg)}.` : `Sous-réseau ${esc(t.dataset.snnsg)} : plus aucun filtrage.`); return; } if (t.dataset.f === '~dock') { ui.dock = t.checked; ui.menu = false; render(); return; } if (t.dataset.f != null) { V.set(t.dataset.f, t.type === 'checkbox' ? t.checked : t.value); if (t.dataset.live && !/^(text|search|password|number)$/.test(t.type)) render(); } });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.dlg) { e.preventDefault(); V.close(); return; } if (ui.pop || ui.qOpen || ui.menu || (ui.panel && ui.panel !== 'shell')) { e.preventDefault(); ui.pop = null; ui.qOpen = false; ui.menu = false; if (ui.panel !== 'shell') ui.panel = null; render(); return; } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.gq) { const b = root.querySelector('.bcl-gsr [data-go]'); if (b) { e.preventDefault(); ui.q = ''; V.go(b.dataset.go); } return; }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter && A[e.target.dataset.enter]) { e.preventDefault(); A[e.target.dataset.enter](V, e.target.dataset, e.target); }
    if (e.key === '/' && ui.gKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); const s = root.querySelector('[data-gq]'); if (s) s.focus(); }
    ui.gKey = e.key === 'g' || e.key === 'G';
  });
  Object.assign(A, {
    dlgx: V0 => { V0.close(); }, dlgok: V0 => { const d = ui.dlg; if (d && d.fn) { if (d.pane) { if (d.fn(V0) !== false && ui.dlg === d) { ui.dlg = null; render(); } } else { ui.dlg = null; d.fn(V0); } } else { ui.dlg = null; render(); } },
    flx: () => { ui.flash = []; render(); }, menu: () => { if (ui.dock) { ui.dock = false; } else ui.menu = !ui.menu; ui.panel = ui.panel === 'shell' ? 'shell' : null; render(); },
    panel: (V0, d) => { ui.panel = ui.panel === d.x ? null : d.x; ui.menu = false; if (d.x === 'notes') V0.notes().unread = 0; render(); },
    notesclear: V0 => { V0.notes().list = []; V0.notes().unread = 0; render(); }, notedel: (V0, d) => { const n = V0.notes(); n.list = n.list.filter(x => x.id !== d.x); render(); },
    fav: (V0, d, el) => { el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); el.classList.toggle('on'); },
    more: () => { if (ctx.toast) ctx.toast('Actions supplémentaires : non disponibles dans la simulation.'); },
    pop: (V0, d) => { ui.pop = ui.pop === d.x ? null : d.x; render(); },
    pset: (V0, d) => { const p = d.x; if (p.startsWith('tb:')) { const [, id, k] = p.split(':'); const t = V0.tb(id); t.pf[k] = d.y; t.page = 1; } else V0.set(p, d.y); ui.pop = null; render(); },
    utab: (V0, d) => { V0.set(d.x, d.y); render(); },
    rmgrp: (V0, d) => { ui.rmc[d.x] = !ui.rmc[d.x]; render(); }, rmfold: () => { ui.rmoff = !ui.rmoff; render(); },
    tsort: (V0, d) => { const t = V0.tb(d.x); const i = +d.y; t.sort = t.sort && t.sort[0] === i ? [i, t.sort[1] === 'asc' ? 'desc' : 'asc'] : [i, 'asc']; render(); },
    tpage: (V0, d) => { const t = V0.tb(d.x); t.page = Math.max(1, t.page + +d.y); render(); },
    treset: (V0, d) => { const t = V0.tb(d.x); t.q = ''; t.pf = {}; t.page = 1; render(); },
    tsel: (V0, d) => { const t = V0.tb(d.x); t.sel = t.sel.includes(d.y) ? t.sel.filter(k => k !== d.y) : t.sel.concat([d.y]); render(); },
    tselall: (V0, d, el) => { const t = V0.tb(d.x); if (!el.checked) t.sel = []; else t.sel = [...root.querySelectorAll(`[data-a="tsel"][data-x="${d.x}"]`)].map(n => n.dataset.y); render(); },
    wzt: (V0, d) => { const f = V0.get(d.x); const i = +d.y; if (!f || i < 0) return; f._t = i; if (WZ[d.x] && i >= WZ[d.x].n) f._v = true; ui.flash = []; render(); const b = root.querySelector('.bcl-wzb'); if (b) b.scrollTop = 0; },
    wzgo: (V0, d) => { const w = WZ[d.x]; const f = V0.get(d.x); if (w && f) w.create(V0, f); },
    login: V0 => { OP.login(L); V0.notify('ok', 'Connexion réussie', `Connecté en tant que ${X.TENANT.user}.`); if (ctx.toast) ctx.toast('Connexion réussie.'); V0.changed(); render(); },
    noop: () => {},
  });
  render(); ctx.setUrl && ctx.setUrl(URLB + L.ui.route); entered(L.ui.route); mounting = false;
  return { view: V, destroy() { ui.gone = true; root.remove(); }, go(route) { if (route) L.ui.route = String(route).replace(URLB, ''); ctx.setUrl && ctx.setUrl(URLB + L.ui.route); render(); } };
};

const ago = t => { const n = Math.max(0, Math.round((Date.now() - t) / 1000)); return n < 45 ? 'il y a quelques secondes' : n < 90 ? 'il y a une minute' : n < 3600 ? `il y a ${Math.round(n / 60)} minutes` : `il y a ${Math.round(n / 3600)} heure(s)`; };
X.ui = { h, ic, svc, esc, enc, dec, st, pill, popMenu, table, crumbs, blade, listBlade, wizard, page, A, SVC, TYPES, typeOf, routeOf, ago, URLB };
X.consoles = L => { const all = [{ id: 'portail', label: 'Portail Azure', url: URLB + ((L.ui && L.ui.route) || 'home'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 11.5 3.3 3.3 0 0 0 7 18z"/></svg>', mount: (el, ctx) => X.mountPortal(el, ctx) }].concat(X.moreConsoles ? X.moreConsoles(L) : []); const lab = (X.LABS || []).find(l => l.id === L.id), keep = lab && lab.consoles; return keep ? all.filter(c => keep.includes(c.id)) : all; };
})(typeof window !== 'undefined' ? window : globalThis);

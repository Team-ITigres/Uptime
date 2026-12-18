/* Uptime · Azure — portail Azure simulé, version française (structure et vocabulaire du vrai portail, icônes maison,
   aucune ressource graphique propriétaire). Cadre : barre du haut (recherche globale, Cloud Shell, notifications,
   paramètres, aide, compte et annuaire), menu du portail volant ou ancré, lames avec menu de ressource, barre de
   commandes, fil d'Ariane, tableaux à pastilles de filtre, volets contextuels, assistants de création à onglets avec
   validation finale, volet des notifications et pages de déploiement. Pages : accueil, tous les services, créer une
   ressource, toutes les ressources, groupes d'administration, abonnements, groupes de ressources, IAM à toute portée
   (attributions, rôles, rôle personnalisé), réseaux virtuels, NSG, Network Watcher, Bastion, IP publiques, cartes
   réseau, machines virtuelles, coffres de clés, Azure Policy, journal d'activité, Advisor, Entra ID et identités
   managées. Même état L.d que le terminal ; chaque action appelle ctx.changed(). */
(function (G) {
'use strict';
const AZ = G.AZ; const OP = AZ.op; const { eq } = AZ.util;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const enc = s => encodeURIComponent(s), dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
const URLB = 'https://portal.azure.com/#@aurora-sport.fr/';
const PAGES = []; const page = (re, fn) => PAGES.push([re, fn]); const A = {};
const NOTES = new WeakMap(), DEPS = new WeakMap(), SEEN = new WeakMap(); // par lab : survivent à la fermeture du navigateur simulé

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
const ic = (n, c) => `<svg class="az-ic ${c || ''}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
// icône de service : pastille colorée (couleurs génériques, pas les icônes officielles)
const svc = (n, tone, big) => `<span class="az-si az-t-${tone || 'b'}${big ? ' az-si-l' : ''}" aria-hidden="true">${ic(n)}</span>`;

// ===================================================================== catalogue des services (libellés du portail français)
const SVC = {
  create: ['Créer une ressource', 'plus', 'create', 'b', null], all: ['Toutes les ressources', 'grid', 'all', 'b', 'Général'],
  rgs: ['Groupes de ressources', 'rg', 'rgs', 'b', 'Général'], subs: ['Abonnements', 'key', 'subs', 'y', 'Général'],
  vms: ['Machines virtuelles', 'vm', 'vms', 'b', 'Calcul'],
  vnets: ['Réseaux virtuels', 'net', 'vnets', 'g', 'Mise en réseau'], nsgs: ['Groupes de sécurité réseau', 'wall', 'nsgs', 'b', 'Mise en réseau'],
  pips: ['Adresses IP publiques', 'globe', 'pips', 'b', 'Mise en réseau'], nics: ['Interfaces réseau', 'nic', 'nics', 'g', 'Mise en réseau'],
  bastions: ['Bastions', 'bastion', 'bastions', 'p', 'Mise en réseau'], watcher: ['Network Watcher', 'eye', 'watcher', 'b', 'Mise en réseau'],
  kvs: ['Coffres de clés', 'vault', 'kvs', 'y', 'Sécurité'], entra: ['Microsoft Entra ID', 'users', 'entra', 'b', 'Identité'], mis: ['Identités managées', 'id', 'mis', 'y', 'Identité'],
  mg: ['Groupes d\'administration', 'tree', 'mg', 'b', 'Gestion et gouvernance'], policy: ['Stratégie', 'policy', 'policy', 'p', 'Gestion et gouvernance'],
  activity: ['Journal d\'activité', 'log', 'activity', 'b', 'Surveillance'], advisor: ['Advisor', 'bulb', 'advisor', 'b', 'Gestion et gouvernance'],
};
const FAV = ['all', 'rgs', 'vms', 'vnets', 'nsgs', 'bastions', 'kvs', 'entra', 'mis', 'subs', 'mg', 'policy', 'activity', 'watcher', 'advisor'];
const TYPES = { // type ARM → [libellé, icône, teinte, clé de route]
  'Microsoft.Network/virtualNetworks': ['Réseau virtuel', 'net', 'g', 'vnet'], 'Microsoft.Network/networkSecurityGroups': ['Groupe de sécurité réseau', 'wall', 'b', 'nsg'],
  'Microsoft.Network/publicIPAddresses': ['Adresse IP publique', 'globe', 'b', 'res'], 'Microsoft.Network/networkInterfaces': ['Interface réseau', 'nic', 'g', 'res'],
  'Microsoft.Compute/virtualMachines': ['Machine virtuelle', 'vm', 'b', 'vm'], 'Microsoft.KeyVault/vaults': ['Coffre de clés', 'vault', 'y', 'kv'],
  'Microsoft.Network/bastionHosts': ['Bastion', 'bastion', 'p', 'res'], 'Microsoft.ManagedIdentity/userAssignedIdentities': ['Identité managée', 'id', 'y', 'res'],
};
const TYPEFR = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, v[0]]));
const typeOf = t => TYPES[t] || [t.split('/').pop(), 'rg', 'b', 'res'];

// ===================================================================== composants
const h = {
  btn: (t, o = {}) => `<button type="button" class="az-btn${o.primary ? ' az-pri' : ''}${o.danger ? ' az-dng' : ''}${o.link ? ' az-lnk' : ''}${o.sm ? ' az-sm' : ''}"${o.a ? ` data-a="${o.a}"` : ''}${o.go ? ` data-go="${esc(o.go)}"` : ''}${o.x != null ? ` data-x="${esc(o.x)}"` : ''}${o.y != null ? ` data-y="${esc(o.y)}"` : ''}${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.d ? ' disabled' : ''}>${o.ic ? ic(o.ic) : ''}<span>${t}</span></button>`,
  link: (t, go) => `<button type="button" class="az-btn az-lnk" data-go="${esc(go)}">${t}</button>`,
  badge: (t, tone) => `<span class="az-bdg az-${tone || 'n'}">${t}</span>`,
  alert: (k, html) => `<div class="az-al az-al-${k}" role="${k === 'err' ? 'alert' : 'status'}">${ic(k === 'err' ? 'err' : k === 'warn' ? 'warn' : k === 'ok' ? 'ok' : 'info')}<div>${html}</div></div>`,
  card: (title, body, o = {}) => `<section class="az-card ${o.cls || ''}">${title || o.actions ? `<header>${title ? `<h2>${title}</h2>` : ''}${o.sub ? `<small>${o.sub}</small>` : ''}<div class="az-ca">${o.actions || ''}</div></header>` : ''}<div class="az-cb">${body}</div></section>`,
  kv: rows => `<dl class="az-kv">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v == null || v === '' ? '<span class="az-mut">—</span>' : v}</dd></div>`).join('')}</dl>`,
  // panneau « Essentiel » d'une vue d'ensemble : deux colonnes de paires clé / valeur
  ess: (left, right, json) => `<section class="az-ess"><header><b>${ic('down')}Essentiel</b>${json ? `<button type="button" class="az-btn az-lnk" data-go="${esc(json)}">Vue JSON</button>` : ''}</header><div class="az-ess-g">${h.kv(left)}${h.kv(right || [])}</div></section>`,
  head: (t, sub, actions, kind) => `<div class="az-ph"><div>${kind ? `<small class="az-kind">${kind}</small>` : ''}<h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div><div class="az-pa">${actions || ''}</div></div>`,
  field: (l, ctl, o = {}) => `<label class="az-fld${o.err ? ' az-bad' : ''}"><span>${l}${o.req ? ' <b aria-hidden="true">*</b>' : ''}</span>${ctl}${o.hint ? `<small>${o.hint}</small>` : ''}${o.err ? `<em role="alert">${o.err}</em>` : ''}</label>`,
  // ligne de formulaire d'assistant : libellé à gauche, contrôle à droite (comme les lames « Créer »)
  frow: (l, ctl, o = {}) => { const tag = o.group ? 'div' : 'label'; return `<${tag} class="az-fr${o.err ? ' az-bad' : ''}"${o.group ? ` role="group" aria-label="${esc(String(l).replace(/<[^>]+>/g, ''))}"` : ''}><span class="az-frl">${l}${o.req ? ' <b aria-hidden="true">*</b>' : ''}${o.info ? `<i class="az-inf" title="${esc(o.info)}">${ic('info')}</i>` : ''}</span><span class="az-frc">${ctl}${o.hint ? `<small>${o.hint}</small>` : ''}${o.err ? `<em role="alert">${ic('err')}${o.err}</em>` : ''}</span></${tag}>`; },
  sec: (t, p) => `<div class="az-sec"><h3>${t}</h3>${p ? `<p>${p}</p>` : ''}</div>`,
  input: (f, v, o = {}) => `<input class="az-in" data-f="${f}" value="${esc(v == null ? '' : v)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''} type="${o.type || 'text'}"${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.live ? ' data-live="1"' : ''}${o.d ? ' disabled' : ''} autocomplete="off" spellcheck="false">`,
  area: (f, v, o = {}) => `<textarea class="az-in az-ta" data-f="${f}"${o.label ? ` aria-label="${esc(o.label)}"` : ''} rows="${o.rows || 6}" spellcheck="false"${o.ro ? ' readonly' : ''}>${esc(v == null ? '' : v)}</textarea>`,
  select: (f, v, opts, o = {}) => `<select class="az-in" data-f="${f}" data-live="1"${o.label ? ` aria-label="${esc(o.label)}"` : ''}${o.d ? ' disabled' : ''}>${opts.map(x => { const [val, lab] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`,
  check: (f, v, lab, hint, o = {}) => `<label class="az-chk"><input type="checkbox" data-f="${f}" data-live="1"${v ? ' checked' : ''}${o.d ? ' disabled' : ''}><span>${lab}${hint ? `<small>${hint}</small>` : ''}</span></label>`,
  radio: (f, v, opts) => `<span class="az-rad">${opts.map(([val, lab, hint, d]) => `<label><input type="radio" name="${esc(f)}" data-f="${f}" data-live="1" value="${esc(val)}"${String(val) === String(v) ? ' checked' : ''}${d ? ' disabled' : ''}><span>${lab}${hint ? `<small>${hint}</small>` : ''}</span></label>`).join('')}</span>`,
  tabs: (a, cur, items) => `<div class="az-tabs" role="tablist">${items.map(([k, l, n]) => `<button type="button" role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}" data-go="${esc(a + k)}">${l}${n != null ? `<i>${n}</i>` : ''}</button>`).join('')}</div>`,
  // onglets d'état local (sans changer d'URL) : data-a="utab"
  utabs: (path, cur, items) => `<div class="az-tabs" role="tablist">${items.map(([k, l, n]) => `<button type="button" role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}" data-a="utab" data-x="${esc(path)}" data-y="${esc(k)}">${l}${n != null ? `<i>${n}</i>` : ''}</button>`).join('')}</div>`,
  empty: (t, s, b, icon) => `<div class="az-empty">${svc(icon || 'info', 'n', true)}<b>${t}</b><p>${s || ''}</p>${b || ''}</div>`,
  code: s => `<code class="az-code">${esc(s)}</code>`,
  state: s => { const m = { running: ['En cours d\'exécution', 'ok'], stopped: ['Arrêtée (toujours allouée)', 'warn'], deallocated: ['Arrêtée (désallouée)', 'n'], Connected: ['Connecté', 'ok'], Initiated: ['Initié', 'warn'], Disconnected: ['Déconnecté', 'err'], Allow: ['Autoriser', 'ok'], Deny: ['Refuser', 'err'] }; const x = m[s] || [s, 'n']; return `<span class="az-st az-st-${x[1]}"><i aria-hidden="true"></i>${x[0]}</span>`; },
  json: o => `<pre class="az-json">${esc(JSON.stringify(o, null, 2))}</pre>`,
  // barre de commandes en haut de lame : [libellé, options] ou '|' (séparateur)
  cmd: items => `<div class="az-cmd" role="toolbar" aria-label="Commandes">${items.filter(Boolean).map(x => x === '|' ? '<span class="az-cmd-s" aria-hidden="true"></span>' : `<button type="button" class="az-cb-b${x[1].danger ? ' az-cb-d' : ''}"${x[1].a ? ` data-a="${x[1].a}"` : ''}${x[1].go ? ` data-go="${esc(x[1].go)}"` : ''}${x[1].x != null ? ` data-x="${esc(x[1].x)}"` : ''}${x[1].y != null ? ` data-y="${esc(x[1].y)}"` : ''}${x[1].d ? ' disabled' : ''}${x[1].pop ? ' aria-haspopup="menu"' : ''}>${ic(x[1].ic || 'chev')}<span>${x[0]}</span>${x[1].pop ? ic('down', 'az-cb-dd') : ''}</button>${x[1].menu || ''}`).join('')}</div>`,
};
const st = (l, tone) => `<span class="az-st az-st-${tone}"><i aria-hidden="true"></i>${l}</span>`;
// pastille de filtre (« Abonnement : Tous ») : data-a="pop" ouvre la liste, data-a="pset" choisit une valeur
function pill(V, path, label, cur, opts) {
  const open = V.ui.pop === path; const curLab = (opts.find(o => String(o[0]) === String(cur == null ? '' : cur)) || opts[0] || ['', 'Tous'])[1];
  return `<span class="az-pw"><button type="button" class="az-pill${cur ? ' az-pill-on' : ''}" data-a="pop" data-x="${esc(path)}" aria-expanded="${open}" aria-haspopup="listbox">${label} : <b>${esc(curLab)}</b>${ic('down')}</button>${open ? `<div class="az-pop" role="listbox" aria-label="${esc(label)}">${opts.map(([v, l]) => `<button type="button" role="option" aria-selected="${String(v) === String(cur == null ? '' : cur)}" data-a="pset" data-x="${esc(path)}" data-y="${esc(v)}">${String(v) === String(cur == null ? '' : cur) ? ic('check') : '<i class="az-sp"></i>'}${esc(l)}</button>`).join('')}</div>` : ''}</span>`;
}
// menu déroulant d'une commande (« + Ajouter ▾ ») : items [libellé, route] ou [libellé, action, x]
const popMenu = (V, path, items) => V.ui.pop === path ? `<div class="az-pop az-pop-m" role="menu">${items.map(([l, go, a, x]) => `<button type="button" role="menuitem"${go ? ` data-go="${esc(go)}"` : ''}${a ? ` data-a="${a}"` : ''}${x != null ? ` data-x="${esc(x)}"` : ''}>${l}</button>`).join('')}</div>` : '';

// tableau : filtre texte, pastilles, tri, sélection par cases à cocher, pagination
function table(V, id, c) {
  const t = V.tb(id); let rows = c.rows.slice();
  if (t.q && c.search) rows = rows.filter(r => c.search(r).toLowerCase().includes(t.q.toLowerCase()));
  for (const p of c.pills || []) { const v = t.pf[p.k]; if (v) rows = rows.filter(r => String(p.get(r)) === v); }
  if (t.sort != null && c.cols[t.sort[0]] && c.cols[t.sort[0]].s) { const f = c.cols[t.sort[0]].s; rows.sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * (t.sort[1] === 'desc' ? -1 : 1); }); }
  const per = c.per || 15; const pages = Math.max(1, Math.ceil(rows.length / per)); if (t.page > pages) t.page = pages; const cur = rows.slice((t.page - 1) * per, t.page * per);
  const keys = c.sel ? rows.filter(r => !c.selOff || !c.selOff(r)).map(c.sel) : []; t.sel = t.sel.filter(k => keys.includes(k)); const all = keys.length && keys.every(k => t.sel.includes(k));
  const from = rows.length ? (t.page - 1) * per + 1 : 0;
  const filt = c.search || (c.pills || []).length ? `<div class="az-flt">${c.search ? `<div class="az-sr">${ic('search')}<input type="search" data-tq="${id}" value="${esc(t.q || '')}" placeholder="${esc(c.ph || 'Filtrer pour n\'importe quel champ...')}" aria-label="${esc(c.ph || 'Filtrer le tableau')}" autocomplete="off"></div>` : ''}${(c.pills || []).map(p => pill(V, `tb:${id}:${p.k}`, p.t, t.pf[p.k] || '', [['', p.all || 'Tous']].concat(p.opts))).join('')}${(c.pills || []).some(p => t.pf[p.k]) || t.q ? `<button type="button" class="az-btn az-lnk az-sm" data-a="treset" data-x="${id}">Réinitialiser les filtres</button>` : ''}</div>` : '';
  return `<div class="az-tw">${filt}<div class="az-tn">${c.count ? c.count(rows) : `Affichage de ${from} à ${from ? from + cur.length - 1 : 0} sur ${rows.length} enregistrement${rows.length > 1 ? 's' : ''}.`}${c.sel && t.sel.length ? ` <b>${t.sel.length} sélectionné(s)</b>` : ''}</div>
  <div class="az-ts"><table class="az-t"><thead><tr>${c.sel ? `<th class="az-cbx"><input type="checkbox" data-a="tselall" data-x="${id}" aria-label="Tout sélectionner"${all ? ' checked' : ''}${keys.length ? '' : ' disabled'}></th>` : ''}${c.cols.map((k, i) => `<th${k.right ? ' class="r"' : ''}${t.sort && t.sort[0] === i ? ` aria-sort="${t.sort[1] === 'desc' ? 'descending' : 'ascending'}"` : ''}>${k.s ? `<button type="button" data-a="tsort" data-x="${id}" data-y="${i}">${k.t}<span class="az-so">${t.sort && t.sort[0] === i ? ic(t.sort[1] === 'desc' ? 'down' : 'up') : ic('up', 'az-so0')}</span></button>` : k.t}</th>`).join('')}</tr></thead><tbody>${cur.length ? cur.map(r => { const key = c.sel ? c.sel(r) : null; const on = c.sel && t.sel.includes(key); return `<tr class="${on ? 'az-on ' : ''}${c.rowCls ? c.rowCls(r) || '' : ''}">${c.sel ? `<td class="az-cbx">${c.selOff && c.selOff(r) ? '' : `<input type="checkbox" data-a="tsel" data-x="${id}" data-y="${esc(key)}" aria-label="Sélectionner"${on ? ' checked' : ''}>`}</td>` : ''}${c.cols.map(k => `<td${k.right ? ' class="r"' : ''}>${k.r(r)}</td>`).join('')}</tr>`; }).join('') : `<tr><td colspan="${c.cols.length + (c.sel ? 1 : 0)}" class="az-none">${c.empty || 'Aucun élément à afficher.'}</td></tr>`}</tbody></table></div>
  ${pages > 1 ? `<div class="az-pg"><button type="button" class="az-btn az-sm" data-a="tpage" data-x="${id}" data-y="-1"${t.page <= 1 ? ' disabled' : ''}>${ic('chevl')}<span>Précédent</span></button><span>Page ${t.page} sur ${pages}</span><button type="button" class="az-btn az-sm" data-a="tpage" data-x="${id}" data-y="1"${t.page >= pages ? ' disabled' : ''}><span>Suivant</span>${ic('chev')}</button></div>` : ''}</div>`;
}

// ===================================================================== lames
const crumbs = list => `<nav class="az-crumb" aria-label="Fil d'Ariane">${[['Accueil', 'home']].concat(list || []).map(([l, r]) => r ? `<button type="button" data-go="${esc(r)}">${esc(l)}</button>` : `<span>${esc(l)}</span>`).join(ic('chev'))}</nav>`;
// o : { crumbs, icon, tone, title, kind, menu: [[groupe|null, [[clé, libellé, icône, route]]]], tab, cmds, body, close }
function blade(V, o) {
  const items = (o.menu || []).flatMap(([, it]) => it); const curIt = items.find(x => x[0] === o.tab);
  const q = (V.ui.rmq || '').toLowerCase(); const shut = V.ui.rmc;
  const menu = o.menu ? `<nav class="az-rm" aria-label="Menu de la ressource"><div class="az-rm-s">${ic('search')}<input type="search" data-rmq="1" value="${esc(V.ui.rmq || '')}" placeholder="Rechercher" aria-label="Rechercher dans le menu" autocomplete="off"><button type="button" class="az-btn az-lnk" data-a="rmfold" aria-label="Réduire le menu">${ic('chevl')}${ic('chevl')}</button></div>${o.menu.map(([g, it]) => { const vis = it.filter(x => !q || x[1].toLowerCase().includes(q)); if (!vis.length) return ''; const closed = g && shut[g] && !q; return `<div class="az-rmg">${g ? `<button type="button" class="az-rmh" data-a="rmgrp" data-x="${esc(g)}" aria-expanded="${!closed}">${ic(closed ? 'chev' : 'down')}<span>${g}</span></button>` : ''}${closed ? '' : vis.map(([k, l, i, r]) => `<button type="button" data-go="${esc(r)}" class="az-rmi${k === o.tab ? ' on' : ''}${g ? ' az-rmin' : ''}"${k === o.tab ? ' aria-current="page"' : ''}>${ic(i)}<span>${l}</span></button>`).join('')}</div>`; }).join('')}</nav>` : '';
  const title = `${esc(o.title)}${curIt && curIt[0] !== (o.home || 'overview') ? ` <span class="az-bsep">|</span> ${curIt[1]}` : ''}`;
  return `${crumbs(o.crumbs)}<div class="az-bl"><div class="az-bh">${svc(o.icon || 'rg', o.tone, true)}<div class="az-bt"><h1>${title}</h1>${o.kind ? `<small>${o.kind}</small>` : ''}</div><span class="az-bha"><button type="button" class="az-btn az-lnk az-ib" data-a="fav" aria-label="Ajouter aux favoris" aria-pressed="false">${ic('star')}</button><button type="button" class="az-btn az-lnk az-ib" data-a="more" aria-label="Plus d'actions">${ic('more')}</button></span><button type="button" class="az-btn az-lnk az-ib az-bx" data-go="${esc(o.close || 'home')}" aria-label="Fermer la lame">${ic('x')}</button></div>
  <div class="az-bb${o.menu && !V.ui.rmoff ? '' : ' az-nomenu'}">${o.menu && !V.ui.rmoff ? menu : ''}${o.menu && V.ui.rmoff ? `<button type="button" class="az-rm-open" data-a="rmfold" aria-label="Développer le menu">${ic('chev')}${ic('chev')}</button>` : ''}<section class="az-bc">${o.cmds ? h.cmd(o.cmds) : ''}<div class="az-bcc">${V.flashHTML()}${o.body}</div></section></div></div>`;
}
// lame de liste (« Groupes de ressources ☆ … / Aurora ») sans menu
const listBlade = (V, o) => blade(V, Object.assign({ kind: `${esc(AZ.TENANT.name || 'Aurora')} (${esc(AZ.TENANT.domain)})` }, o));
// menu standard d'une ressource : Vue d'ensemble, Journal d'activité, Contrôle d'accès (IAM), Balises, puis les sections propres
const stdMenu = (base, scope, extra, o = {}) => [[null, [['overview', 'Vue d\'ensemble', o.icon || 'home', base + 'overview'], ['activity', 'Journal d\'activité', 'log', base + 'activity'], ['iam', 'Contrôle d\'accès (IAM)', 'users', 'iam/' + enc(scope)]].concat(o.noTags ? [] : [['tags', 'Balises', 'tag', base + 'tags']])]].concat(extra || []);

// ===================================================================== assistant de création à onglets
// o : { id, title, crumbs, close, tabs: [{ k, t, r(f) }], errors(f) → [[clé d'onglet, message]], summary(f) → [[section, [[k, v]]]], create(V, f), createLabel }
function wizard(V, o) {
  WZ[o.id] = { n: o.tabs.length, create: o.create };
  const f = V.get(o.id); const tabs = o.tabs.concat([{ k: 'review', t: o.reviewLabel || 'Vérifier + créer' }]); const i = Math.min(f._t || 0, tabs.length - 1); const cur = tabs[i];
  const errs = o.errors(f); const errTabs = new Set(errs.map(e => e[0])); const last = i === tabs.length - 1;
  let body;
  if (last) body = `${errs.length ? h.alert('err', `<b>Échec de la validation.</b> Corrige les erreurs ci-dessous avant de continuer.<ul class="az-errl">${errs.map(([k, m]) => `<li><button type="button" class="az-btn az-lnk" data-a="wzt" data-x="${o.id}" data-y="${tabs.findIndex(t => t.k === k)}">${esc((tabs.find(t => t.k === k) || {}).t || k)}</button> : ${m}</li>`).join('')}</ul>`) : h.alert('ok', '<b>Validation réussie</b>')}${o.summary(f).map(([s, rows]) => `<div class="az-rv"><h3>${s}</h3>${h.kv(rows)}</div>`).join('')}`;
  else body = cur.r(f);
  const next = tabs[i + 1];
  return `${crumbs(o.crumbs)}<div class="az-bl az-wz"><div class="az-bh"><div class="az-bt"><h1>${esc(o.title)}</h1>${o.kind ? `<small>${o.kind}</small>` : ''}</div><span class="az-bha"><button type="button" class="az-btn az-lnk az-ib" data-a="more" aria-label="Plus d'actions">${ic('more')}</button></span><button type="button" class="az-btn az-lnk az-ib az-bx" data-go="${esc(o.close || 'home')}" aria-label="Fermer">${ic('x')}</button></div>
  <div class="az-wzt" role="tablist">${tabs.map((t, j) => `<button type="button" role="tab" aria-selected="${j === i}" class="${j === i ? 'on' : ''}" data-a="wzt" data-x="${o.id}" data-y="${j}">${t.t}${f._v && errTabs.has(t.k) ? '<i class="az-wze" aria-label="erreur"></i>' : ''}</button>`).join('')}</div>
  <div class="az-wzb">${V.flashHTML()}${body}</div>
  <footer class="az-wzf">${last ? h.btn(o.createLabel || 'Créer', { a: 'wzgo', x: o.id, primary: true, d: errs.length > 0 }) : h.btn(o.reviewLabel || 'Vérifier + créer', { a: 'wzt', x: o.id, y: tabs.length - 1, primary: true })}${h.btn('&lt; Précédent', { a: 'wzt', x: o.id, y: i - 1, d: i === 0 })}${h.btn(next ? `Suivant : ${next.t} &gt;` : 'Suivant &gt;', { a: 'wzt', x: o.id, y: i + 1, d: !next })}${last ? '' : `<button type="button" class="az-btn az-lnk az-wzc" data-go="${esc(o.close || 'home')}">Abandonner</button>`}</footer></div>`;
}
const WZ = {}; // id → spécification (pour le bouton Créer)

// ===================================================================== montage
AZ.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { f: {}, tb: {}, flash: [], dlg: null, menu: false, dock: false, panel: null, pop: null, q: '', qOpen: false, rmq: '', rmc: {}, rmoff: false, gone: false };
  const root = document.createElement('div'); root.className = 'az-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  if (!NOTES.has(L)) NOTES.set(L, { list: [], unread: 0 }); if (!DEPS.has(L)) DEPS.set(L, []); if (!SEEN.has(L)) SEEN.set(L, []);
  V.notes = () => NOTES.get(L); V.deps = () => DEPS.get(L); V.seen = () => SEEN.get(L);
  V.f = (k, init) => { if (ui.f[k] == null) ui.f[k] = typeof init === 'function' ? init() : JSON.parse(JSON.stringify(init || {})); return ui.f[k]; };
  V.tb = id => ui.tb[id] = ui.tb[id] || { q: '', sort: null, page: 1, pf: {}, sel: [] };
  V.get = p => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ui.f);
  V.set = (p, v) => { const ks = p.split('.'); let o = ui.f; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; };
  V.notify = (k, title, body, go) => { const n = V.notes(); const x = { id: Date.now() + '-' + n.list.length, k, title, body: body || '', at: Date.now(), go: go || null }; n.list.unshift(x); n.list.splice(30); if (ui.panel !== 'notes') n.unread++; return x; };
  V.flash = (kind, msg) => { if (kind === 'ok') { V.notify('ok', msg); if (ctx.toast) ctx.toast(msg); return; } ui.flash = [{ kind, msg }].concat(ui.flash).slice(0, 3); if (kind === 'err') V.notify('err', 'Échec de l\'opération', msg); };
  V.flashHTML = () => ui.flash.length ? `<div class="az-fls" aria-live="polite">${ui.flash.map(f => `<div class="az-fl az-fl-${f.kind}" role="${f.kind === 'err' ? 'alert' : 'status'}">${ic(f.kind === 'err' ? 'err' : f.kind === 'ok' ? 'ok' : 'info')}<span>${f.msg}</span><button type="button" class="az-btn az-lnk" data-a="flx" aria-label="Fermer le message">${ic('x')}</button></div>`).join('')}</div>` : '';
  V.changed = () => { if (ctx.changed) ctx.changed(); };
  V.ev = (n, data) => { const last = L.ev[L.ev.length - 1]; const x = Object.assign({ n }, data || {}); if (last && JSON.stringify(last) === JSON.stringify(x)) return; L.ev.push(x); V.changed(); };
  // exécute une opération du modèle avec message de succès ou d'erreur ARM
  V.act = (fn, ok) => {
    if (!L.d.login) { V.flash('err', 'Session expirée : reconnecte-toi (<code>az login</code> dans le terminal, ou « Se connecter » en haut à droite).'); render(); return false; }
    try { const r = fn(); if (ok) V.flash('ok', typeof ok === 'function' ? ok(r) : ok); V.changed(); render(); return r === undefined ? true : r; }
    catch (e) { if (!(e instanceof AZ.Err)) throw e; V.flash('err', `<b>${esc(e.code)}</b> — ${esc(e.message.split('\nTarget')[0]).replace(/\n/g, '<br>')}`); V.changed(); render(); return false; }
  };
  // déploiement : l'opération s'applique tout de suite (l'état est la source de vérité), l'affichage passe « en cours » puis « terminé »
  V.deploy = (name, rgLabel, fn, target) => {
    if (!L.d.login) { V.flash('err', 'Session expirée : reconnecte-toi avant de déployer.'); render(); return; }
    const dep = { name, rg: rgLabel, t: Date.now(), st: 'run', items: [], err: null, go: null };
    try { const out = fn(); dep.items = out.items || []; dep.go = out.go || null; } catch (e) { if (!(e instanceof AZ.Err)) throw e; dep.err = `${e.code} — ${e.message.split('\nTarget')[0]}`; }
    V.deps().unshift(dep); const n = V.notify('run', 'Déploiement en cours...', `Le déploiement vers le groupe de ressources « ${esc(rgLabel)} » est en cours.`, 'deploy/' + enc(name));
    V.changed(); ui.flash = []; V.go('deploy/' + enc(name), { keepFlash: true });
    setTimeout(() => { dep.st = dep.err ? 'fail' : 'ok'; Object.assign(n, dep.err ? { k: 'err', title: 'Échec du déploiement', body: `Le déploiement « ${esc(name)} » a échoué. Clique ici pour plus de détails.` } : { k: 'ok', title: 'Déploiement réussi', body: `Le déploiement « ${esc(name)} » vers le groupe de ressources « ${esc(rgLabel)} » a réussi.` }); if (ui.panel !== 'notes') V.notes().unread++; if (!dep.err && ctx.toast) ctx.toast(`Déploiement réussi : ${esc(name)}`); if (!ui.gone) render(); }, 1400);
  };
  V.go = (route, o = {}) => { ui.dlg = null; ui.pop = null; ui.menu = false; if (ui.panel !== 'shell') ui.panel = null; ui.qOpen = false; if (!o.keepFlash) ui.flash = []; if (!o.keepForm) for (const k of Object.keys(ui.f)) if (!k.startsWith('~')) delete ui.f[k]; if (bladeKey(route) !== bladeKey(L.ui.route)) { ui.tb = {}; ui.rmq = ''; } L.ui.route = route; ctx.setUrl && ctx.setUrl(URLB + route); entered(route); render(); const m = root.querySelector('.az-main'); if (m) m.scrollTop = 0; };
  V.dialog = d => { ui.dlg = d; render(); };
  V.pane = d => { ui.dlg = Object.assign({ pane: true }, d); render(); };
  V.close = () => { ui.dlg = null; render(); };
  V.confirm = (title, body, label, fn, danger) => V.dialog({ title, body, label, fn, danger });
  V.render = () => render();
  V.sel = id => V.tb(id).sel.slice();
  const bladeKey = r => { const p = String(r || 'home').split('/'); return p[0] === 'iam' ? 'iam' : p.slice(0, 2).join('/'); };
  function entered(route) {
    const parts = route.split('/'); const s = parts[0];
    if (s === 'iam') V.ev('portal_iam', { scope: dec(parts.slice(1).join('/')) });
    else if (s === 'mg') V.ev('portal_mg', { name: parts[1] || null });
    else if (s === 'activity') V.ev('portal_activity', {});
    else if (s === 'policy') V.ev('portal_policy', { tab: parts[1] || 'assign' });
    else if (s === 'nsg') V.ev('portal_nsg', { id: dec(parts[1] || '') });
    else if (s === 'vnet') V.ev('portal_vnet', { id: dec(parts[1] || ''), tab: parts[2] || 'overview' });
    else if (s === 'kv') V.ev('portal_kv', { name: parts[1] || null, tab: parts[2] || 'overview' });
    else if (s === 'vm') V.ev('portal_vm', { id: dec(parts[1] || ''), tab: parts[2] || 'overview' });
    else if (s === 'watcher') V.ev('portal_watcher', {});
    // ressources récentes de l'accueil
    if (/^(rg|sub|mg|vnet|nsg|vm|kv|res)$/.test(s) && parts[1]) { const key = parts.slice(0, s === 'rg' ? 3 : 2).join('/'); const sn = V.seen(); const i = sn.findIndex(x => x.r === key); if (i >= 0) sn.splice(i, 1); sn.unshift({ r: key, t: Date.now() }); sn.splice(12); }
  }
  function pageOf(r) {
    for (const [re, fn] of PAGES) { const m = re.exec(r); if (m) { try { return fn(V, m.slice(1).map(x => x == null ? x : dec(x))); } catch (e) { if (e instanceof AZ.Err) return crumbs([]) + h.alert('err', esc(e.message)); console.error(e); return crumbs([]) + h.alert('err', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)); } } }
    return crumbs([]) + h.empty('Page introuvable', 'Cette page n\'existe pas dans le portail simulé.', h.btn('Accueil', { go: 'home', primary: true }));
  }
  // ---------------------------------------------------------------- barre du haut, recherche globale, panneaux
  function searchHTML() {
    const q = ui.q.trim().toLowerCase(); if (!ui.qOpen || !q) return '';
    const svcs = Object.entries(SVC).filter(([k, s]) => k !== 'create' && s[0].toLowerCase().includes(q)).slice(0, 6);
    const res = L.d.res.filter(r => r.name.toLowerCase().includes(q)).slice(0, 6).map(r => [r.name, typeOf(r.type)[0], routeOf(r), typeOf(r.type)[1]]);
    const rgs = L.d.rgs.filter(g => g.name.toLowerCase().includes(q)).slice(0, 4).map(g => [g.name, 'Groupe de ressources', `rg/${enc(g.sub)}/${enc(g.name)}`, 'rg']);
    const subs = L.d.subs.filter(s => s.name.toLowerCase().includes(q)).slice(0, 3).map(s => [s.name, 'Abonnement', 'sub/' + enc(s.id), 'key']);
    const out = [];
    if (svcs.length) out.push(`<div class="az-gsg"><b>Services</b>${svcs.map(([, s]) => `<button type="button" data-go="${s[2]}">${svc(s[1], s[3])}<span>${esc(s[0])}</span></button>`).join('')}</div>`);
    const rr = res.concat(rgs, subs); if (rr.length) out.push(`<div class="az-gsg"><b>Ressources</b>${rr.map(([n, t, r, i]) => `<button type="button" data-go="${esc(r)}">${ic(i)}<span>${esc(n)}<small>${esc(t)}</small></span></button>`).join('')}</div>`);
    if (!out.length) out.push(`<p class="az-gsn">Aucun résultat pour « ${esc(ui.q)} ».</p>`);
    return `<div class="az-gsr" role="listbox" aria-label="Résultats de la recherche">${out.join('')}<div class="az-gsf">Recherche dans le locataire Aurora (aurora-sport.fr)</div></div>`;
  }
  function topHTML() {
    const n = V.notes(); const me = L.d.login; const ini = me ? me.user.split('@')[0].slice(0, 2).toUpperCase() : '';
    return `<header class="az-top"><button type="button" class="az-tb az-burger" data-a="menu" aria-label="Afficher le menu du portail" aria-expanded="${ui.menu}">${ic('menu')}</button><button type="button" class="az-brand" data-go="home">Microsoft Azure</button><span class="az-simb">Simulation</span>
    <div class="az-gs">${ic('search')}<input type="search" data-gq="1" value="${esc(ui.q)}" placeholder="Rechercher des ressources, services et documents (G+/)" aria-label="Recherche globale" autocomplete="off" spellcheck="false">${searchHTML()}</div>
    <div class="az-tis"><button type="button" class="az-tb${ui.panel === 'shell' ? ' on' : ''}" data-a="panel" data-x="shell" aria-label="Cloud Shell" title="Cloud Shell">${ic('shell')}</button><button type="button" class="az-tb${ui.panel === 'notes' ? ' on' : ''}" data-a="panel" data-x="notes" aria-label="Notifications${n.unread ? ` (${n.unread} non lues)` : ''}" title="Notifications">${ic('bell')}${n.unread ? `<i class="az-nb">${n.unread}</i>` : ''}</button><button type="button" class="az-tb${ui.panel === 'settings' ? ' on' : ''}" data-a="panel" data-x="settings" aria-label="Paramètres" title="Paramètres">${ic('gear')}</button><button type="button" class="az-tb${ui.panel === 'help' ? ' on' : ''}" data-a="panel" data-x="help" aria-label="Aide et support" title="Aide + support">${ic('help')}</button></div>
    ${me ? `<button type="button" class="az-acct${ui.panel === 'account' ? ' on' : ''}" data-a="panel" data-x="account" aria-label="Compte : ${esc(me.user)}"><span><b>${esc(me.user)}</b><small>AURORA (${esc(AZ.TENANT.domain.toUpperCase())})</small></span><i class="az-av" aria-hidden="true">${esc(ini)}</i></button>` : `<button type="button" class="az-btn az-pri az-sm az-login" data-a="login">Se connecter</button>`}</header>`;
  }
  function menuHTML(docked) {
    const it = (k, extra) => { const s = SVC[k]; const on = sect(L.ui.route) === s[2] || (SECT[sect(L.ui.route)] === s[2]); return `<button type="button" data-go="${s[2]}" class="${on ? 'on' : ''}${extra || ''}"${on ? ' aria-current="page"' : ''}>${svc(s[1], s[3])}<span>${s[0]}</span></button>`; };
    return `<nav class="az-pm${docked ? ' az-pm-d' : ''}" aria-label="Menu du portail">${docked ? '' : `<button type="button" class="az-tb az-pm-x" data-a="menu" aria-label="Fermer le menu du portail">${ic('x')}</button>`}
    <button type="button" data-go="create" class="az-pm-c">${ic('plus')}<span>Créer une ressource</span></button><button type="button" data-go="home" class="${L.ui.route === 'home' ? 'on' : ''}">${ic('home')}<span>Accueil</span></button><button type="button" data-go="services" class="${L.ui.route === 'services' ? 'on' : ''}">${ic('menu')}<span>Tous les services</span></button>
    <b class="az-pm-h">${ic('star')}FAVORIS</b>${FAV.map(k => it(k)).join('')}</nav>`;
  }
  function panelHTML() {
    const p = ui.panel; if (!p) return ''; const n = V.notes(); const me = L.d.login;
    if (p === 'shell') return `<section class="az-shell" aria-label="Cloud Shell"><header><span class="az-shs">${ic('shell')}<b>Cloud Shell</b><select class="az-in az-sm" aria-label="Environnement" data-a="noop"><option>Bash</option><option>PowerShell</option></select></span><button type="button" class="az-tb" data-a="panel" data-x="shell" aria-label="Fermer Cloud Shell">${ic('x')}</button></header><div class="az-shb"><p><b>Requesting a Cloud Shell…</b> Dans cette simulation, Cloud Shell partage la session du poste <code>adm-ql01</code> : ouvre l'onglet du terminal à côté du portail. Azure CLI (<code>az</code>) et Az PowerShell (<code>pwsh</code>, puis <code>Connect-AzAccount</code>) y agissent sur le même locataire que ce portail.</p></div></section>`;
    let body = '', title = '';
    if (p === 'notes') { title = 'Notifications'; body = `<div class="az-pnh"><button type="button" class="az-btn az-lnk" data-a="notesclear"${n.list.length ? '' : ' disabled'}>Ignorer tout</button></div>${n.list.length ? `<ul class="az-nl">${n.list.map(x => `<li class="az-nl-${x.k}">${x.k === 'run' ? '<span class="az-spin" aria-hidden="true"></span>' : ic(x.k === 'err' ? 'err' : x.k === 'ok' ? 'ok' : 'info')}<div>${x.go ? `<button type="button" class="az-btn az-lnk az-nlt" data-go="${esc(x.go)}">${x.title}</button>` : `<b>${x.title}</b>`}${x.body ? `<p>${x.body}</p>` : ''}<small>${ago(x.at)}</small></div><button type="button" class="az-btn az-lnk az-ib" data-a="notedel" data-x="${esc(x.id)}" aria-label="Ignorer la notification">${ic('x')}</button></li>`).join('')}</ul>` : `<p class="az-mut az-pnp">Aucune nouvelle notification de cette session.</p>`}`; }
    else if (p === 'settings') { title = 'Paramètres du portail | Annuaires + abonnements'; body = `<p class="az-pnp"><b>Annuaire actuel :</b> Aurora (${esc(AZ.TENANT.domain)})</p><div class="az-pnp"><h3>Filtre d'abonnement par défaut</h3><p class="az-help">Abonnement utilisé par défaut par le terminal (<code>az account set</code>) et proposé en premier dans les formulaires.</p>${L.d.subs.map(s => `<label class="az-chk"><input type="radio" name="az-defsub" data-a="defsub" data-x="${esc(s.id)}"${L.d.ctxSub === s.id ? ' checked' : ''}${me ? '' : ' disabled'}><span>${esc(s.name)}<small>${esc(s.id)}</small></span></label>`).join('')}</div><div class="az-pnp"><h3>Apparence</h3><p class="az-help">Le thème du portail suit celui d'Uptime (clair ou sombre).</p>${h.check('~dock', ui.dock, 'Menu du portail ancré', 'Par défaut, le menu du portail est un menu volant.')}</div>`; }
    else if (p === 'help') { title = 'Aide + support'; body = `<ul class="az-pnl"><li>${ic('help')}<div><b>Raccourcis clavier</b><p><kbd>G</kbd> puis <kbd>/</kbd> : recherche globale · <kbd>Échap</kbd> : fermer un volet</p></div></li><li>${ic('log')}<div><b>Journal d'activité</b><p>Toute écriture faite ici ou au terminal y apparaît.</p><button type="button" class="az-btn az-lnk" data-go="activity">Ouvrir le journal d'activité</button></div></li><li>${ic('bulb')}<div><b>Recommandations Advisor</b><p>Calculées sur l'état réel du locataire.</p><button type="button" class="az-btn az-lnk" data-go="advisor">Ouvrir Advisor</button></div></li></ul>`; }
    else if (p === 'account') { title = me ? esc(me.user) : 'Compte'; const roles = me ? AZ.effectiveAssignments(L, AZ.mePid(L), '/subscriptions/' + (L.d.ctxSub || '')) : []; body = me ? `<div class="az-acc"><i class="az-av az-av-l" aria-hidden="true">${esc(me.user.slice(0, 2).toUpperCase())}</i><div><b>${esc(me.user)}</b><small>Aurora · ${esc(AZ.TENANT.domain)}</small><small>MFA validée · ${esc((AZ.curSub(L) || {}).name || '')}</small></div></div><ul class="az-pnl"><li>${ic('users')}<div><b>Mes autorisations</b><p>${roles.length ? roles.map(a => esc((AZ.roleOf(L, a.role) || {}).roleName)).join(', ') + ' sur l\'abonnement par défaut' : 'Aucun rôle sur l\'abonnement par défaut.'}</p><button type="button" class="az-btn az-lnk" data-go="iam/${enc('/subscriptions/' + (L.d.ctxSub || ''))}">Contrôle d'accès de l'abonnement</button></div></li><li>${ic('gear')}<div><b>Changer d'annuaire</b><p>Un seul annuaire est disponible : Aurora.</p><button type="button" class="az-btn az-lnk" data-a="panel" data-x="settings">Annuaires + abonnements</button></div></li></ul>` : ''; }
    return `<aside class="az-pn" aria-label="${esc(title.replace(/<[^>]+>/g, ''))}"><header><h2>${title}</h2><button type="button" class="az-tb" data-a="panel" data-x="${p}" aria-label="Fermer">${ic('x')}</button></header><div class="az-pnb">${body}</div></aside>`;
  }
  function dlgHTML() {
    const d = ui.dlg; if (!d) return '';
    const body = typeof d.body === 'function' ? d.body(V) : d.body;
    if (d.pane) return `<div class="az-mod az-mod-p" data-a="dlgbg"><div class="az-dlg az-cpane" role="dialog" aria-modal="true" aria-label="${esc(d.title)}" tabindex="-1"><header><h2>${d.title}</h2><button type="button" class="az-btn az-lnk az-ib" data-a="dlgx" aria-label="Fermer">${ic('x')}</button></header><div class="az-db">${V.flashHTML()}${body}</div><footer>${d.fn ? h.btn(d.label || 'Enregistrer', { a: 'dlgok', primary: true }) : ''}${h.btn(d.fn ? 'Annuler' : 'Fermer', { a: 'dlgx' })}</footer></div></div>`;
    return `<div class="az-mod" data-a="dlgbg"><div class="az-dlg" role="dialog" aria-modal="true" aria-label="${esc(d.title)}" tabindex="-1"><header><h2>${d.title}</h2><button type="button" class="az-btn az-lnk az-ib" data-a="dlgx" aria-label="Fermer">${ic('x')}</button></header><div class="az-db">${body}</div><footer>${d.fn ? h.btn(d.label || 'Confirmer', { a: 'dlgok', primary: !d.danger, danger: d.danger }) : ''}${h.btn('Annuler', { a: 'dlgx' })}</footer></div></div>`;
  }
  function render() {
    if (ui.gone) return;
    const ae = document.activeElement; let fk = null; if (ae && root.contains(ae) && ae.dataset) fk = ae.dataset.f ? '[data-f="' + ae.dataset.f + '"]' : ae.dataset.tq ? '[data-tq="' + ae.dataset.tq + '"]' : ae.dataset.gq ? '[data-gq]' : ae.dataset.rmq ? '[data-rmq]' : null;
    const SCR = ['.az-main', '.az-bc', '.az-wzb', '.az-rm', '.az-db', '.az-pnb']; const tops = SCR.map(q => { const n = root.querySelector(q); return n ? n.scrollTop : 0; }); const same = ui.lastRoute === L.ui.route; ui.lastRoute = L.ui.route;
    const body = pageOf(L.ui.route);
    root.innerHTML = `${topHTML()}<div class="az-body">${ui.dock ? menuHTML(true) : ''}<main class="az-main" tabindex="-1">${body}</main></div>${ui.menu && !ui.dock ? `<div class="az-scrim" data-a="menu"></div>${menuHTML(false)}` : ''}${panelHTML()}${dlgHTML()}`;
    SCR.forEach((q, i) => { const n = root.querySelector(q); if (n && (same || q === '.az-rm')) n.scrollTop = tops[i]; });
    if (fk) { const n = root.querySelector(fk); if (n && n.focus && n.type !== 'checkbox' && n.type !== 'radio') { n.focus(); if (n.setSelectionRange && n.value != null && (n.type === 'text' || n.type === 'search' || n.tagName === 'TEXTAREA')) try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) { /* champ sans sélection */ } } }
    else if (ui.dlg) { const d = root.querySelector('.az-dlg'); if (d) d.focus(); }
  }
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); const g = e.target.closest('[data-go]');
    if (ui.pop && !e.target.closest('.az-pop') && !(a && /^(pop|cmdpop)$/.test(a.dataset.a))) { ui.pop = null; if (!a && !g) { render(); return; } }
    if (ui.qOpen && !e.target.closest('.az-gs')) { ui.qOpen = false; if (!a && !g) { render(); return; } }
    if (a && root.contains(a)) { const n = a.dataset.a; if (n === 'dlgbg') { if (e.target === a) V.close(); return; } if (A[n]) { if (a.type !== 'checkbox' && a.type !== 'radio') e.preventDefault(); A[n](V, a.dataset, a); return; } }
    if (g && root.contains(g)) { e.preventDefault(); if (ui.q && g.closest('.az-gs')) ui.q = ''; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (t.dataset.tq) { const tb = V.tb(t.dataset.tq); tb.q = t.value; tb.page = 1; render(); return; } if (t.dataset.gq) { ui.q = t.value; ui.qOpen = true; render(); return; } if (t.dataset.rmq) { ui.rmq = t.value; render(); return; } if (t.dataset.f != null && !t.dataset.live) V.set(t.dataset.f, t.value); else if (t.dataset.f != null && t.tagName === 'INPUT' && /^(text|search|password|number)$/.test(t.type)) { V.set(t.dataset.f, t.value); render(); } });
  root.addEventListener('focusin', e => { if (e.target.dataset && e.target.dataset.gq && !ui.qOpen && ui.q) { ui.qOpen = true; render(); } });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.snnsg != null) { const vid = dec(L.ui.route.split('/')[1] || ''); const v = AZ.byId(L, vid); if (v) V.act(() => OP.subnetNsg(L, v, t.dataset.snnsg, t.value || null), t.value ? `NSG associé au sous-réseau ${esc(t.dataset.snnsg)}.` : `NSG dissocié du sous-réseau ${esc(t.dataset.snnsg)}.`); return; } if (t.dataset.f === '~dock') { ui.dock = t.checked; ui.menu = false; render(); return; } if (t.dataset.f != null) { V.set(t.dataset.f, t.type === 'checkbox' ? t.checked : t.value); if (t.dataset.live && !/^(text|search|password|number)$/.test(t.type)) render(); } });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.dlg) { e.preventDefault(); V.close(); return; } if (ui.pop || ui.qOpen || ui.menu || (ui.panel && ui.panel !== 'shell')) { e.preventDefault(); ui.pop = null; ui.qOpen = false; ui.menu = false; if (ui.panel !== 'shell') ui.panel = null; render(); return; } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.gq) { const b = root.querySelector('.az-gsr [data-go]'); if (b) { e.preventDefault(); ui.q = ''; V.go(b.dataset.go); } return; }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter && A[e.target.dataset.enter]) { e.preventDefault(); A[e.target.dataset.enter](V, e.target.dataset, e.target); }
    if (e.key === '/' && ui.gKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); const s = root.querySelector('[data-gq]'); if (s) s.focus(); }
    ui.gKey = e.key === 'g' || e.key === 'G';
  });
  Object.assign(A, {
    dlgx: V0 => { V0.close(); }, dlgok: V0 => { const d = ui.dlg; if (d && d.fn) { if (d.pane) { if (d.fn(V0) !== false && ui.dlg === d) { ui.dlg = null; render(); } } else { ui.dlg = null; d.fn(V0); } } else { ui.dlg = null; render(); } },
    flx: () => { ui.flash = []; render(); }, menu: () => { if (ui.dock) { ui.dock = false; } else ui.menu = !ui.menu; ui.panel = ui.panel === 'shell' ? 'shell' : null; render(); },
    panel: (V0, d) => { ui.panel = ui.panel === d.x ? null : d.x; ui.menu = false; if (d.x === 'notes') V0.notes().unread = 0; render(); },
    notesclear: V0 => { V0.notes().list = []; V0.notes().unread = 0; render(); }, notedel: (V0, d) => { const n = V0.notes(); n.list = n.list.filter(x => x.id !== d.x); render(); },
    defsub: (V0, d) => { V0.act(() => OP.setSub(V0.L, d.x), s => `Abonnement par défaut : ${esc(s.name)}.`); },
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
    wzt: (V0, d) => { const f = V0.get(d.x); const i = +d.y; if (!f || i < 0) return; f._t = i; if (WZ[d.x] && i >= WZ[d.x].n) f._v = true; ui.flash = []; render(); const b = root.querySelector('.az-wzb'); if (b) b.scrollTop = 0; },
    wzgo: (V0, d) => { const w = WZ[d.x]; const f = V0.get(d.x); if (w && f) w.create(V0, f); },
    login: V0 => { OP.login(L); V0.notify('ok', 'Connexion réussie', `Connecté en tant que ${esc(L.d.login.user)} (MFA validée).`); if (ctx.toast) ctx.toast(`Connecté en tant que ${esc(L.d.login.user)}.`); V0.changed(); render(); },
    noop: () => {},
  });
  render(); ctx.setUrl && ctx.setUrl(URLB + L.ui.route); entered(L.ui.route);
  return { view: V, destroy() { ui.gone = true; root.remove(); }, go(route) { if (route) L.ui.route = String(route).replace(URLB, ''); ctx.setUrl && ctx.setUrl(URLB + L.ui.route); render(); } };
};
AZ.consoles = L => [{ id: 'portal', label: 'Portail Azure', url: URLB + ((L.ui && L.ui.route) || 'home'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 18 11 5l3 6-4 7z"/><path d="M12.5 18H20l-4.5-8z"/></svg>', mount: (el, ctx) => AZ.mount(el, ctx) }];

// ===================================================================== utilitaires de page
const sect = r => String(r || 'home').split('/')[0];
const SECT = { sub: 'subs', rg: 'rgs', vnet: 'vnets', nsg: 'nsgs', vm: 'vms', kv: 'kvs', role: 'subs', ranew: 'subs', rolenew: 'subs' };
const ago = t => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 45 ? 'il y a quelques secondes' : s < 90 ? 'il y a une minute' : s < 3600 ? `il y a ${Math.round(s / 60)} minutes` : `il y a ${Math.round(s / 3600)} heure(s)`; };
const subName = (L, id) => (AZ.subOf(L, id) || { name: id }).name;
function routeOf(r) { const k = typeOf(r.type)[3]; return k === 'kv' ? 'kv/' + enc(r.name) : `${k}/${enc(r.id)}`; }
const resLink = r => `<button type="button" class="az-btn az-lnk az-rl" data-go="${esc(routeOf(r))}">${ic(typeOf(r.type)[1])}<span>${esc(r.name)}</span></button>`;
const rgLink = (L, sub, rg) => h.link(esc(rg), `rg/${enc(sub)}/${enc(rg)}`);
const subLink = (L, id) => h.link(esc(subName(L, id)), 'sub/' + enc(id));
const tagsHTML = t => Object.keys(t || {}).length ? Object.entries(t).map(([k, v]) => `<span class="az-tag">${esc(k)} : ${esc(v)}</span>`).join(' ') : '<span class="az-mut">Aucune balise</span>';
const regionOpts = () => Object.entries(AZ.REGIONS).map(([k, r]) => [k, `(${r.geo === 'France' ? 'Europe' : r.geo === 'États-Unis' ? 'États-Unis' : 'Europe'}) ${r.name}${r.restricted ? ' — accès restreint' : ''}`]);
const regName = k => (AZ.REGIONS[k] || { name: k }).name;
const subOpts = L => L.d.subs.map(s => [s.id, s.name]);
const rgOpts = (L, sub) => L.d.rgs.filter(g => !sub || g.sub === sub).map(g => [g.sub + '|' + g.name, `${g.name} (${subName(L, g.sub)})`]);
const rgNames = (L, sub) => L.d.rgs.filter(g => g.sub === sub).map(g => [g.name, g.name]);
const scopeOpts = L => L.d.mgs.map(m => [AZ.mgId(m.name), (m.parent ? 'Groupe d\'administration · ' : '') + m.display]).concat(L.d.subs.map(s => [`/subscriptions/${s.id}`, 'Abonnement · ' + s.name])).concat(L.d.rgs.map(g => [AZ.rgIdOf(g.sub, g.name), `Groupe de ressources · ${g.name}`]));
const principalOpts = L => L.d.groups.map(g => [g.id, 'Groupe · ' + g.name]).concat(L.d.users.map(u => [u.id, `${u.type === 'Guest' ? 'Invité' : 'Utilisateur'} · ${u.name} (${u.type === 'Guest' ? u.mail : u.upn})`])).concat(L.d.sps.map(s => [s.id, 'Identité managée · ' + s.name]));
const defSub = L => L.d.ctxSub || L.d.subs[0].id;
const defRg = L => L.d.rgs.find(g => g.sub === defSub(L)) || L.d.rgs[0];
const when = t => esc(AZ.iso(t || 0).slice(0, 19).replace('T', ' '));
const TAGKEYS = ['env', 'owner', 'cost-center', 'service'];
const TAGPH = { env: 'prod', owner: 'lea.martin', 'cost-center': 'CC-200', service: 'billetterie' };
// grille de balises (nom / valeur) d'un assistant
const tagGrid = (path, rows) => `<table class="az-t az-tsm az-tg"><thead><tr><th>Nom</th><th>Valeur</th><th></th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${h.input(`${path}.${i}.k`, r.k, { label: 'Nom de balise', ph: i < TAGKEYS.length ? TAGKEYS[i] : '' })}</td><td>${h.input(`${path}.${i}.v`, r.v, { label: 'Valeur de balise', ph: TAGPH[r.k] || '' })}</td><td>${rows.length > 1 ? `<button type="button" class="az-btn az-lnk az-ib" data-a="tagrm" data-x="${esc(path)}" data-y="${i}" aria-label="Supprimer la balise">${ic('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table><button type="button" class="az-btn az-lnk az-sm" data-a="tagadd" data-x="${esc(path)}">${ic('plus')}<span>Ajouter une balise</span></button>`;
const tagRows = t => Object.entries(t || {}).map(([k, v]) => ({ k, v })).concat([{ k: '', v: '' }]);
const tagObj = rows => Object.fromEntries((rows || []).filter(r => r.k && r.k.trim()).map(r => [r.k.trim(), (r.v || '').trim()]));
Object.assign(A, {
  tagadd: (V, d) => { V.get(d.x).push({ k: '', v: '' }); V.render(); },
  tagrm: (V, d) => { V.get(d.x).splice(+d.y, 1); V.render(); },
});

// ===================================================================== onglets communs à toutes les ressources
// o : { scope, tags?, saveTags?(V, tags), noLocks }
function stdTab(V, tab, o) {
  const L = V.L; const sc = String(o.scope).toLowerCase();
  if (tab === 'activity') {
    const rows = L.d.act.filter(a => String(a.rid || '').toLowerCase().startsWith(sc)).sort((a, b) => b.t - a.t);
    return `${table(V, 'ract', { rows, per: 15, search: a => (AZ.OPNAMES[a.op] || a.op) + ' ' + a.caller, ph: 'Rechercher', noun: 'événement(s)', pills: [{ k: 'st', t: 'État', opts: [['Succeeded', 'Réussi'], ['Failed', 'Échec']], get: a => a.status }, { k: 'who', t: 'Événement initié par', opts: [...new Set(rows.map(a => a.caller))].map(c => [c, c]), get: a => a.caller }], empty: 'Aucun événement sur cette portée.', rowCls: a => (AZ.userOf(L, a.caller) || {}).type === 'Guest' ? 'az-risk' : '', cols: [{ t: 'Nom de l\'opération', r: a => `<b>${esc(AZ.OPNAMES[a.op] || a.op)}</b>` }, { t: 'État', r: a => h.badge(a.status === 'Succeeded' ? 'Réussi' : 'Échec', a.status === 'Succeeded' ? 'ok' : 'err') }, { t: 'Horodatage (UTC)', s: a => a.t, r: a => when(a.t) }, { t: 'Événement initié par', r: a => esc(a.caller) + ((AZ.userOf(L, a.caller) || {}).type === 'Guest' ? ' ' + h.badge('invité', 'warn') : '') }] })}<p class="az-help">Le journal d'activité conserve 90 jours d'écritures sur le plan de contrôle. Vue complète et filtres : ${h.link('Moniteur | Journal d\'activité', 'activity')}.</p>`;
  }
  if (tab === 'tags') {
    if (!o.saveTags) return h.alert('info', 'Les balises de cette portée se gèrent depuis le terminal.');
    const f = V.f('tg', () => ({ rows: tagRows(o.tags) }));
    return `<p class="az-help">Les balises sont des paires nom / valeur qui permettent de classer les ressources et de consolider la facturation. Elles ne se transmettent pas automatiquement aux ressources contenues : il faut une stratégie (« Inherit a tag from the resource group »).</p>${tagGrid('tg.rows', f.rows)}<div class="az-bar az-bar-l">${h.btn('Appliquer', { a: 'tgsave', primary: true })}${h.btn('Ignorer les modifications', { a: 'tgreset' })}</div>`;
  }
  if (tab === 'locks') {
    const locks = L.d.locks.filter(k => AZ.scopeCovers(L, k.scope, o.scope) || AZ.scopeCovers(L, o.scope, k.scope));
    return `<p class="az-help">Un verrou s'applique à toutes les personnes, Owner compris, et à tout ce qui est en dessous. <b>Supprimer</b> (CanNotDelete) empêche les suppressions ; <b>Lecture seule</b> (ReadOnly) bloque aussi les écritures, et certaines lectures qui passent par une opération POST (lister des clés).</p>${locks.length ? `<div class="az-tw"><div class="az-ts"><table class="az-t"><thead><tr><th>Nom du verrou</th><th>Type de verrou</th><th>Étendue</th><th>Notes</th><th></th></tr></thead><tbody>${locks.map(k => `<tr><td>${ic('lock')} ${esc(k.name)}</td><td>${k.level === 'CanNotDelete' ? 'Supprimer' : 'Lecture seule'}</td><td>${esc(AZ.scopeLabel(L, k.scope))}${eq(k.scope, o.scope) ? '' : ' <small>(hérité)</small>'}</td><td>${esc(k.notes || '')}</td><td>${eq(k.scope, o.scope) ? h.btn('Supprimer', { a: 'lockdel', x: k.scope, y: k.name, sm: true, link: true }) : ''}</td></tr>`).join('')}</tbody></table></div></div>` : h.empty('Aucun verrou', 'Rien n\'empêche de supprimer cette ressource, et tout ce qu\'elle contient, en une seule commande.', '', 'lock')}`;
  }
  if (tab === 'props') return h.card('', h.kv((o.props || []).concat([['ID de ressource', h.code(o.scope)]])));
  return '';
}
const stdCmds = (tab, scope) => tab === 'locks' ? [['Ajouter', { a: 'locknew', x: scope, ic: 'plus' }], ['Actualiser', { a: 'refresh', ic: 'refresh' }]] : tab === 'activity' ? [['Actualiser', { a: 'refresh', ic: 'refresh' }], ['Ouvrir le journal complet', { go: 'activity', ic: 'log' }]] : null;
Object.assign(A, {
  refresh: V => { V.render(); },
  tgsave: (V, d) => { const fn = V.ui.tagSave; const rows = V.get('tg').rows; if (fn && V.act(() => fn(tagObj(rows)), 'Balises mises à jour.')) { delete V.ui.f.tg; V.render(); } },
  tgreset: V => { delete V.ui.f.tg; V.render(); },
  locknew: (V, d) => { V.set('~lk', { name: '', level: 'CanNotDelete', notes: '' }); V.pane({ title: 'Ajouter un verrou', label: 'OK', body: V0 => { const f = V0.get('~lk'); return `${h.field('Nom du verrou', h.input('~lk.name', f.name, { ph: 'lock-nodelete' }), { req: true })}${h.field('Type de verrou', h.select('~lk.level', f.level, [['CanNotDelete', 'Supprimer'], ['ReadOnly', 'Lecture seule']]))}${h.field('Notes', h.input('~lk.notes', f.notes))}`; }, fn: V0 => { const f = V0.get('~lk'); if (!f.name.trim()) { V0.flash('err', 'Le nom du verrou est obligatoire.'); V0.render(); return false; } return !!V0.act(() => OP.lockCreate(V0.L, d.x, f.name.trim(), f.level, f.notes), `Verrou « ${esc(f.name.trim())} » créé.`); } }); },
  lockdel: (V, d) => V.confirm('Supprimer le verrou', `<p>Supprimer le verrou <b>${esc(d.y)}</b> ? La ressource redevient supprimable par toute personne qui en a le droit.</p>`, 'Supprimer', V0 => V0.act(() => OP.lockDelete(V0.L, d.x, d.y), 'Verrou supprimé.'), true),
});

// ===================================================================== Accueil
function recos(L) {
  const d = L.d; const out = [];
  const vms = d.res.filter(r => r.type === 'Microsoft.Compute/virtualMachines'); const exposed = vms.filter(v => AZ.managementExposed(L, v));
  const stopped = vms.filter(v => v.p.power === 'stopped'); const guests = d.ras.filter(a => (AZ.userOf(L, a.pid) || {}).type === 'Guest');
  const direct = d.ras.filter(a => a.ptype === 'User' && /^\/subscriptions\/[^/]+$/.test(a.scope));
  if (!d.login) out.push(['err', 'Sécurité', 'Tu n\'es pas connecté : le portail est en lecture seule. Connecte-toi avec ton compte d\'administration.', null]);
  if (d.subs.some(x => x.mg === AZ.TENANT.id)) out.push(['warn', 'Gouvernance', `${d.subs.filter(x => x.mg === AZ.TENANT.id).length} abonnement(s) accroché(s) directement au Tenant Root Group : aucune gouvernance ne peut s'appliquer par périmètre.`, 'mg']);
  if (direct.length) out.push(['warn', 'Sécurité', `${direct.length} attribution(s) de rôle faite(s) directement à une personne sur un abonnement entier.`, 'subs']);
  if (guests.some(a => ['Owner', 'Contributor'].includes((AZ.roleOf(L, a.role) || {}).roleName))) out.push(['err', 'Sécurité', 'Un compte invité dispose d\'un rôle Owner ou Contributor.', 'subs']);
  if (exposed.length) out.push(['err', 'Sécurité', `${exposed.length} VM avec un port d'administration (22/3389) ouvert depuis Internet : ${exposed.map(v => esc(v.name)).join(', ')}.`, 'vms']);
  if (stopped.length) out.push(['warn', 'Coût', `${stopped.length} VM arrêtée(s) mais toujours allouée(s), donc facturée(s) : ${stopped.map(v => esc(v.name)).join(', ')}.`, 'vms']);
  if (!d.pas.length) out.push(['info', 'Gouvernance', 'Aucune attribution Azure Policy : rien n\'empêche de créer des ressources hors de France.', 'policy']);
  return out;
}
const recoList = rs => rs.length ? `<ul class="az-recos">${rs.map(([k, c, t, go]) => `<li class="az-r-${k}">${ic(k === 'info' ? 'info' : k === 'err' ? 'err' : 'warn')}<span>${t}<small>${c}${k === 'err' ? ' · impact élevé' : k === 'warn' ? ' · impact moyen' : ' · impact faible'}</small></span>${go ? h.btn('Afficher', { go, sm: true, link: true }) : ''}</li>`).join('')}</ul>` : h.alert('ok', 'Aucune recommandation : la maison est tenue.');
page(/^home$/, V => {
  const L = V.L; const d = L.d;
  const svcs = ['create', 'rgs', 'vms', 'vnets', 'nsgs', 'kvs', 'subs', 'mg', 'policy'];
  const seen = V.seen().map(x => ({ x, info: seenInfo(L, x.r) })).filter(y => y.info);
  const fill = seen.length >= 6 ? [] : d.rgs.filter(g => !seen.some(y => y.x.r === `rg/${enc(g.sub)}/${enc(g.name)}`)).slice(0, 6 - seen.length).map(g => ({ x: { r: `rg/${enc(g.sub)}/${enc(g.name)}`, t: 0 }, info: seenInfo(L, `rg/${enc(g.sub)}/${enc(g.name)}`) }));
  const tab = V.f('~home', { t: 'recent' }).t;
  return `<div class="az-home">${d.login ? '' : h.alert('warn', `Tu n'es pas connecté : le portail est en lecture seule. ${h.btn('Se connecter', { a: 'login', primary: true, sm: true })}`)}
  <h2 class="az-hh">Services Azure</h2><div class="az-svcs">${svcs.map(k => { const s = SVC[k]; return `<button type="button" class="az-svc" data-go="${s[2]}">${k === 'create' ? `<span class="az-si az-si-l az-si-c" aria-hidden="true">${ic('plus')}</span>` : svc(s[1], s[3], true)}<span>${s[0]}</span></button>`; }).join('')}<button type="button" class="az-svc" data-go="services"><span class="az-si az-si-l az-si-c" aria-hidden="true">${ic('arrowr')}</span><span>Plus de services</span></button></div>
  <h2 class="az-hh">Ressources</h2><div class="az-card az-hres">${h.utabs('~home.t', tab, [['recent', 'Récentes'], ['fav', 'Favorites']])}${tab === 'recent' ? `<table class="az-t"><thead><tr><th>Nom</th><th>Type</th><th>Dernière consultation</th></tr></thead><tbody>${seen.concat(fill).map(({ x, info }) => `<tr><td><button type="button" class="az-btn az-lnk az-rl" data-go="${esc(x.r)}">${ic(info[1])}<span>${esc(info[0])}</span></button></td><td>${esc(info[2])}</td><td>${x.t ? ago(x.t) : 'il y a plus d\'un jour'}</td></tr>`).join('')}</tbody></table><div class="az-hres-f">${h.link('Afficher tout', 'all')}</div>` : h.empty('Aucune ressource favorite', 'Ajoute une ressource aux favoris avec l\'étoile à côté de son nom.', '', 'star')}</div>
  <h2 class="az-hh">Naviguer</h2><div class="az-nav4">${[['subs', 'Abonnements'], ['rgs', 'Groupes de ressources'], ['all', 'Toutes les ressources'], ['mg', 'Groupes d\'administration']].map(([k, l]) => `<button type="button" data-go="${SVC[k][2]}">${svc(SVC[k][1], SVC[k][3])}<span>${l}</span></button>`).join('')}</div>
  <h2 class="az-hh">Outils</h2><div class="az-tools">${[['activity', 'Moniteur', 'Journal d\'activité : qui a fait quoi, quand, sur quelle ressource.'], ['advisor', 'Advisor', `${recos(L).length} recommandation(s) calculée(s) sur l'état réel du locataire.`], ['watcher', 'Network Watcher', 'Diagnostiquer un flux refusé ou autorisé par un NSG.'], ['policy', 'Stratégie', 'Garde-fous de conformité : régions, balises, SKU.']].map(([k, l, p]) => `<button type="button" data-go="${SVC[k][2]}">${svc(SVC[k][1], SVC[k][3], true)}<span><b>${l}</b><small>${p}</small></span></button>`).join('')}</div>
  <h2 class="az-hh">Recommandations Advisor</h2><div class="az-card"><div class="az-cb">${recoList(recos(L))}</div></div></div>`;
});
function seenInfo(L, r) {
  const p = r.split('/'); const id = dec(p[1] || '');
  if (p[0] === 'rg') { const g = AZ.rgOf(L, dec(p[1]), dec(p[2] || '')); return g && [g.name, 'rg', 'Groupe de ressources']; }
  if (p[0] === 'sub') { const s = AZ.subOf(L, id); return s && [s.name, 'key', 'Abonnement']; }
  if (p[0] === 'mg') { const m = AZ.mgOf(L, id); return m && [m.display, 'tree', 'Groupe d\'administration']; }
  if (p[0] === 'kv') { const k = AZ.api.kv(L, id); return k && [k.name, 'vault', 'Coffre de clés']; }
  const x = AZ.byId(L, id); return x && [x.name, typeOf(x.type)[1], typeOf(x.type)[0]];
}

// ===================================================================== Tous les services, Créer une ressource, Advisor
page(/^services$/, V => {
  const f = V.f('~svc', { q: '', c: '' }); const q = f.q.toLowerCase(); const cats = [...new Set(Object.values(SVC).map(s => s[4]).filter(Boolean))];
  const list = Object.entries(SVC).filter(([, s]) => s[4] && (!f.c || s[4] === f.c) && (!q || s[0].toLowerCase().includes(q)));
  return `${crumbs([])}<div class="az-bl"><div class="az-bh"><div class="az-bt"><h1>Tous les services</h1></div><button type="button" class="az-btn az-lnk az-ib az-bx" data-go="home" aria-label="Fermer">${ic('x')}</button></div><div class="az-bb"><nav class="az-rm" aria-label="Catégories"><div class="az-rm-s">${ic('search')}<input type="search" data-f="~svc.q" data-live="1" value="${esc(f.q)}" placeholder="Filtrer les services" aria-label="Filtrer les services" autocomplete="off"></div><div class="az-rmg"><button type="button" class="az-rmi${f.c ? '' : ' on'}" data-a="utab" data-x="~svc.c" data-y="">${ic('grid')}<span>Tout</span></button>${cats.map(c => `<button type="button" class="az-rmi${f.c === c ? ' on' : ''}" data-a="utab" data-x="~svc.c" data-y="${esc(c)}">${ic('chev')}<span>${esc(c)}</span></button>`).join('')}</div></nav><section class="az-bc"><div class="az-bcc">${cats.filter(c => list.some(([, s]) => s[4] === c)).map(c => `<h2 class="az-hh">${esc(c)}</h2><div class="az-sgrid">${list.filter(([, s]) => s[4] === c).map(([, s]) => `<button type="button" data-go="${s[2]}">${svc(s[1], s[3])}<span>${s[0]}</span></button>`).join('')}</div>`).join('') || h.empty('Aucun service', `Aucun service ne correspond à « ${esc(f.q)} ».`)}</div></section></div></div>`;
});
const OFFERS = [['Machine virtuelle', 'vm', 'b', 'Calcul', 'vms/new', 'Linux (Ubuntu, Debian, RHEL) ou Windows Server, à la demande.'], ['Réseau virtuel', 'net', 'g', 'Mise en réseau', 'vnets/new', 'Réseau privé isolé, découpé en sous-réseaux.'], ['Groupe de sécurité réseau', 'wall', 'b', 'Mise en réseau', 'nsgs/new', 'Filtrage de couche 4 pour sous-réseaux et cartes réseau.'], ['Bastion', 'bastion', 'p', 'Mise en réseau', 'bastions/new', 'Accès RDP/SSH sans IP publique sur les VM.'], ['Coffre de clés', 'vault', 'y', 'Sécurité', 'kvs/new', 'Secrets, clés et certificats, avec RBAC Azure.'], ['Groupe de ressources', 'rg', 'b', 'Général', 'rgs/new', 'Conteneur logique au cycle de vie commun.']];
page(/^create$/, V => {
  const f = V.f('~cr', { c: '' }); const cats = [...new Set(OFFERS.map(o => o[3]))]; const list = OFFERS.filter(o => !f.c || o[3] === f.c);
  return `${crumbs([])}<div class="az-bl"><div class="az-bh"><div class="az-bt"><h1>Créer une ressource</h1></div><button type="button" class="az-btn az-lnk az-ib az-bx" data-go="home" aria-label="Fermer">${ic('x')}</button></div><div class="az-bb"><nav class="az-rm" aria-label="Catégories"><div class="az-rmg"><b class="az-rmt">Catégories</b><button type="button" class="az-rmi${f.c ? '' : ' on'}" data-a="utab" data-x="~cr.c" data-y="">${ic('star')}<span>Populaire</span></button>${cats.map(c => `<button type="button" class="az-rmi${f.c === c ? ' on' : ''}" data-a="utab" data-x="~cr.c" data-y="${esc(c)}">${ic('chev')}<span>${esc(c)}</span></button>`).join('')}</div></nav><section class="az-bc"><div class="az-bcc"><h2 class="az-hh">Offres de produits Azure populaires</h2><div class="az-offers">${list.map(([t, i, tone, , go, p]) => `<div class="az-offer">${svc(i, tone, true)}<div><b>${t}</b><small>${p}</small><span>${h.btn('Créer', { go, link: true, sm: true })}</span></div></div>`).join('')}</div></div></section></div></div>`;
});
page(/^advisor$/, V => listBlade(V, { icon: 'bulb', title: 'Advisor | Recommandations', close: 'home', cmds: [['Actualiser', { a: 'refresh', ic: 'refresh' }]], body: `<p class="az-help">Advisor analyse la configuration et l'utilisation : fiabilité, sécurité, performances, coût et excellence opérationnelle. Ici, chaque recommandation est recalculée sur l'état réel du locataire à chaque affichage.</p>${h.card('', recoList(recos(V.L)))}` }));

// ===================================================================== Toutes les ressources (et listes par type)
const resCols = (L, extra) => [{ t: 'Nom', s: r => r.name, r: r => resLink(r) }, { t: 'Type', s: r => typeOf(r.type)[0], r: r => esc(typeOf(r.type)[0]) }, { t: 'Groupe de ressources', s: r => r.rg, r: r => rgLink(L, r.sub, r.rg) }, { t: 'Emplacement', s: r => r.location, r: r => esc(regName(r.location)) + (!['francecentral', 'francesouth'].includes(r.location) ? ' ' + h.badge('hors France', 'err') : '') }, { t: 'Abonnement', s: r => subName(L, r.sub), r: r => subLink(L, r.sub) }].concat(extra || []);
const resPills = (L, rows, noType) => [{ k: 'sub', t: 'Abonnement', all: 'Tous', opts: L.d.subs.map(s => [s.id, s.name]), get: r => r.sub }, { k: 'rg', t: 'Groupe de ressources', all: 'Tous', opts: [...new Set(rows.map(r => r.rg))].map(n => [n, n]), get: r => r.rg }].concat(noType ? [] : [{ k: 'type', t: 'Type', all: 'Tous', opts: [...new Set(rows.map(r => r.type))].map(t => [t, typeOf(t)[0]]), get: r => r.type }]).concat([{ k: 'loc', t: 'Emplacement', all: 'Tous', opts: [...new Set(rows.map(r => r.location))].map(l => [l, regName(l)]), get: r => r.location }]);
page(/^all$/, V => { const L = V.L; const rows = L.d.res;
  return listBlade(V, { icon: 'grid', title: 'Toutes les ressources', close: 'home', cmds: [['Créer', { go: 'create', ic: 'plus' }], ['Actualiser', { a: 'refresh', ic: 'refresh' }], '|', ['Supprimer', { a: 'resdelsel', x: 'all', ic: 'trash', d: !V.sel('all').length }]], body: table(V, 'all', { rows, search: r => r.name + ' ' + r.rg, sel: r => r.id, pills: resPills(L, rows), cols: resCols(L) }) }); });
const simpleList = (key, type, more) => page(new RegExp('^' + key + '$'), V => { const L = V.L; const rows = L.d.res.filter(r => r.type === type); const s = SVC[key];
  return listBlade(V, { icon: s[1], tone: s[3], title: s[0], close: 'home', cmds: [more && more.create ? ['Créer', { go: more.create, ic: 'plus' }] : null, ['Actualiser', { a: 'refresh', ic: 'refresh' }], '|', ['Supprimer', { a: 'resdelsel', x: key, ic: 'trash', d: !V.sel(key).length }]], body: `${more && more.help ? `<p class="az-help">${more.help}</p>` : ''}${table(V, key, { rows, search: r => r.name + ' ' + r.rg, sel: r => r.id, pills: resPills(L, rows, true), empty: more && more.empty, cols: resCols(L, more && more.cols ? more.cols(L) : []) })}` }); });
simpleList('pips', 'Microsoft.Network/publicIPAddresses', { help: 'Une adresse IP publique Standard est statique et facturée tant que la ressource existe, même dissociée. Elle ne se supprime qu\'une fois détachée de sa carte réseau.', cols: L => [{ t: 'Adresse IP', r: p => `<code>${esc(p.p.ip)}</code>` }, { t: 'Associée à', r: p => { const n = p.p.assoc && AZ.byId(L, p.p.assoc); return n ? resLink(n) : h.badge('non associée', 'warn'); } }] });
simpleList('nics', 'Microsoft.Network/networkInterfaces', { help: 'Chaque VM a au moins une interface réseau, ressource à part entière : elle porte l\'IP privée, l\'IP publique éventuelle et un NSG de carte.', cols: L => [{ t: 'IP privée', r: n => `<code>${esc(n.p.ip)}</code>` }, { t: 'Machine virtuelle', r: n => { const v = n.p.vm && AZ.byId(L, n.p.vm); return v ? resLink(v) : h.badge('orpheline', 'warn'); } }] });
Object.assign(A, {
  resdelsel: (V, d) => { const ids = V.sel(d.x); const rs = ids.map(i => AZ.byId(V.L, i)).filter(Boolean); if (!rs.length) return; V.confirm('Supprimer des ressources', `<p>Supprimer ${rs.length} ressource(s) ? Cette action est irréversible.</p><ul class="az-list">${rs.map(r => `<li>${ic(typeOf(r.type)[1])}<b>${esc(r.name)}</b><small>${esc(typeOf(r.type)[0])}</small></li>`).join('')}</ul><p class="az-help">Supprimer une VM laisse en place sa carte réseau, son disque et son IP publique.</p>`, 'Supprimer', V0 => { for (const r of rs) if (!V0.act(() => delRes(V0.L, r), `${esc(r.name)} supprimé(e).`)) break; V0.tb(d.x).sel = []; V0.render(); }, true); },
  resdel: (V, d) => { const r = AZ.byId(V.L, d.x); if (!r) return; V.confirm(`Supprimer ${esc(typeOf(r.type)[0].toLowerCase())}`, `<p>Supprimer <b>${esc(r.name)}</b> ? Cette action est irréversible.${r.type === 'Microsoft.Compute/virtualMachines' ? ' Sa carte réseau, son disque et son IP publique resteront en place.' : ''}</p>`, 'Supprimer', V0 => { if (V0.act(() => delRes(V0.L, r), `${esc(r.name)} supprimé(e).`)) V0.go(`rg/${enc(r.sub)}/${enc(r.rg)}`, { keepFlash: true }); }, true); },
});
function delRes(L, r) { const m = { 'Microsoft.Compute/virtualMachines': OP.vmDelete, 'Microsoft.Network/networkInterfaces': OP.nicDelete, 'Microsoft.Network/publicIPAddresses': OP.pipDelete, 'Microsoft.Network/networkSecurityGroups': OP.nsgDelete, 'Microsoft.Network/virtualNetworks': OP.vnetDelete, 'Microsoft.KeyVault/vaults': OP.kvDelete }[r.type]; if (m) return m(L, r); AZ.guardLock(L, r.id, 'delete'); L.d.res = L.d.res.filter(x => x !== r); AZ.log(L.d, r.type + '/delete', r.id); }

// ===================================================================== Déploiements
page(/^deploy\/(.+)$/, (V, [name]) => {
  const dep = V.deps().find(x => x.name === name);
  if (!dep) return `${crumbs([])}${h.empty('Déploiement introuvable', 'Les déploiements suivis ici sont ceux de cette session du portail.', h.btn('Accueil', { go: 'home' }), 'deploy')}`;
  const dst = dep.st; const head = dst === 'run' ? `<div class="az-dph az-dph-run"><span class="az-spin" aria-hidden="true"></span><div><h2>Le déploiement est en cours</h2><p>Nom du déploiement : ${esc(dep.name)} · Groupe de ressources : ${esc(dep.rg)} · Heure de début : ${new Date(dep.t).toLocaleTimeString('fr-FR')}</p></div></div>` : dst === 'ok' ? `<div class="az-dph az-dph-ok">${ic('ok')}<div><h2>Votre déploiement est terminé</h2><p>Nom du déploiement : ${esc(dep.name)} · Groupe de ressources : ${esc(dep.rg)} · Heure de début : ${new Date(dep.t).toLocaleTimeString('fr-FR')}</p></div></div>` : `<div class="az-dph az-dph-err">${ic('err')}<div><h2>Votre déploiement a échoué</h2><p>Nom du déploiement : ${esc(dep.name)} · Groupe de ressources : ${esc(dep.rg)}</p></div></div>`;
  return blade(V, { crumbs: [], icon: 'deploy', title: dep.name, kind: 'Déploiement', close: 'home', tab: 'overview', menu: [[null, [['overview', 'Vue d\'ensemble', 'home', 'deploy/' + enc(name)]]]], cmds: [['Supprimer', { ic: 'trash', d: true }], ['Annuler', { ic: 'x', d: dst !== 'run' }], ['Redéployer', { ic: 'refresh', d: true }], ['Actualiser', { a: 'refresh', ic: 'refresh' }]],
    body: `${head}${dst === 'fail' ? h.alert('err', `<b>Erreur de déploiement.</b> ${esc(dep.err)}`) : ''}${dst !== 'fail' ? `<details class="az-dd" open><summary>${ic('down')}Détails du déploiement</summary><table class="az-t"><thead><tr><th>Ressource</th><th>Type</th><th>État</th></tr></thead><tbody>${dep.items.map(([n, t]) => `<tr><td>${esc(n)}</td><td>${esc(t)}</td><td>${dst === 'run' ? '<span class="az-spin az-spin-s" aria-hidden="true"></span> En cours' : st('Créé', 'ok')}</td></tr>`).join('')}</tbody></table></details>` : ''}${dst === 'ok' && dep.go ? `<div class="az-bar az-bar-l">${h.btn('Accéder à la ressource', { go: dep.go, primary: true })}</div>` : ''}` });
});

// ===================================================================== Groupes d'administration
function mgRows(L, m, depth, out) { out.push({ m, depth }); for (const k of L.d.mgs.filter(x => x.parent === m.name)) mgRows(L, k, depth + 1, out); for (const s of L.d.subs.filter(x => x.mg === m.name)) out.push({ s, depth: depth + 1 }); return out; }
const subCount = (L, m) => L.d.subs.filter(s => s.mg === m.name).length + L.d.mgs.filter(x => x.parent === m.name).reduce((n, k) => n + subCount(L, k), 0);
page(/^mg$/, V => {
  const L = V.L; const root = L.d.mgs.find(m => !m.parent); const rows = mgRows(L, root, 0, []);
  return listBlade(V, { icon: 'tree', title: 'Groupes d\'administration', close: 'home', cmds: [['Créer', { a: 'mgnew', x: root.name, ic: 'plus' }], ['Actualiser', { a: 'refresh', ic: 'refresh' }]], body: `<p class="az-help">Les groupes d'administration organisent les abonnements en arbre (six niveaux au plus sous la racine). Une attribution de rôle ou de stratégie posée sur un groupe s'applique à tout ce qu'il contient.</p><div class="az-tw"><div class="az-ts"><table class="az-t az-tree"><thead><tr><th>Nom</th><th>Type</th><th>ID</th><th class="r">Total des abonnements</th></tr></thead><tbody>${rows.map(x => x.m ? `<tr><td><span class="az-ind" style="--d:${x.depth}">${ic('tree', 'az-c-b')}<button type="button" class="az-btn az-lnk" data-go="mg/${enc(x.m.name)}">${esc(x.m.display)}</button></span></td><td>Groupe d'administration</td><td><code>${esc(x.m.name)}</code></td><td class="r">${subCount(L, x.m)}</td></tr>` : `<tr><td><span class="az-ind" style="--d:${x.depth}">${ic('key', 'az-c-y')}<button type="button" class="az-btn az-lnk" data-go="sub/${enc(x.s.id)}">${esc(x.s.name)}</button></span></td><td>Abonnement</td><td><code>${esc(x.s.id)}</code></td><td class="r"></td></tr>`).join('')}</tbody></table></div></div>` });
});
const mgMenu = (m) => { const base = `mg/${enc(m.name)}/`; return stdMenu(base, AZ.mgId(m.name), [['Gouvernance', [['policies', 'Stratégies', 'policy', base + 'policies']]], ['Paramètres', [['props', 'Propriétés', 'props', base + 'props']]]], { noTags: true }); };
function mgBlade(V, m, tab) {
  const L = V.L; const id = AZ.mgId(m.name); tab = tab || 'overview'; let body = '', cmds = stdCmds(tab, id);
  const kids = L.d.mgs.filter(x => x.parent === m.name); const subs = L.d.subs.filter(s => s.mg === m.name);
  if (tab === 'overview') { cmds = [['Ajouter un abonnement', { a: 'mgaddsub', x: m.name, ic: 'plus' }], ['Créer', { a: 'mgnew', x: m.name, ic: 'plus' }], ['Actualiser', { a: 'refresh', ic: 'refresh' }], '|', ['Supprimer', { a: 'mgdel', x: m.name, ic: 'trash', d: !m.parent }]];
    body = `${h.ess([['ID', h.code(m.name)], ['Nom d\'affichage', esc(m.display)]], [['Groupe d\'administration parent', m.parent ? h.link(esc((L.d.mgs.find(x => x.name === m.parent) || {}).display), 'mg/' + enc(m.parent)) : 'Aucun (racine du locataire)'], ['Total des abonnements', String(subCount(L, m))]])}<div class="az-tw"><div class="az-ts"><table class="az-t"><thead><tr><th>Nom</th><th>Type</th><th>ID</th></tr></thead><tbody>${kids.map(k => `<tr><td><span class="az-rl">${ic('tree')}<button type="button" class="az-btn az-lnk" data-go="mg/${enc(k.name)}">${esc(k.display)}</button></span></td><td>Groupe d'administration</td><td><code>${esc(k.name)}</code></td></tr>`).join('')}${subs.map(s => `<tr><td><span class="az-rl">${ic('key')}<button type="button" class="az-btn az-lnk" data-go="sub/${enc(s.id)}">${esc(s.name)}</button></span></td><td>Abonnement</td><td><code>${esc(s.id)}</code></td></tr>`).join('') || ''}${kids.length || subs.length ? '' : '<tr><td colspan="3" class="az-none">Ce groupe est vide. Ajoute un abonnement ou crée un groupe enfant.</td></tr>'}</tbody></table></div></div>`; }
  else if (tab === 'policies') body = policyScopeHTML(V, id);
  else if (tab === 'props') body = stdTab(V, 'props', { scope: id, props: [['Nom d\'affichage', esc(m.display)], ['ID du groupe d\'administration', h.code(m.name)], ['Groupe parent', esc(m.parent || '—')]] });
  else if (tab !== 'iam') body = stdTab(V, tab, { scope: id });
  if (tab === 'iam') { const x = AZ.ui.iamTab(V, id); body = x.body; cmds = x.cmds; }
  return blade(V, { crumbs: [['Groupes d\'administration', 'mg']], icon: 'tree', title: m.display, kind: 'Groupe d\'administration', close: 'mg', menu: mgMenu(m), tab, cmds, body });
}
page(/^mg\/([^/]+)(?:\/(\w+))?$/, (V, [name, tab]) => { const m = AZ.mgOf(V.L, name); if (!m) return crumbs([['Groupes d\'administration', 'mg']]) + h.empty('Groupe introuvable', 'Il a peut-être été supprimé.', h.btn('Groupes d\'administration', { go: 'mg' }), 'tree'); return mgBlade(V, m, tab); });
Object.assign(A, {
  mgnew: (V, d) => { V.set('~mgn', { name: '', display: '', parent: d.x }); V.pane({ title: 'Créer un groupe d\'administration', label: 'Envoyer', body: V0 => { const f = V0.get('~mgn'); return `${h.field('ID du groupe d\'administration (ne peut pas être mis à jour après la création)', h.input('~mgn.name', f.name, { ph: 'mg-aurora' }), { req: true, hint: 'Lettres, chiffres, tirets. C\'est le nom utilisé dans les ID de portée.' })}${h.field('Nom d\'affichage du groupe d\'administration', h.input('~mgn.display', f.display, { ph: 'Aurora' }))}${h.field('Groupe d\'administration parent', h.select('~mgn.parent', f.parent, V0.L.d.mgs.map(m => [m.name, m.display])))}`; }, fn: V0 => { const f = V0.get('~mgn'); if (!f.name.trim()) { V0.flash('err', 'L\'ID du groupe d\'administration est obligatoire.'); V0.render(); return false; } return !!V0.act(() => OP.mgCreate(V0.L, f.name.trim(), f.display.trim() || f.name.trim(), f.parent), m => `Groupe d'administration « ${esc(m.display)} » créé.`); } }); },
  mgaddsub: (V, d) => { const L = V.L; V.set('~mgs', { sub: (L.d.subs.find(s => s.mg !== d.x) || {}).id || '' }); V.pane({ title: 'Ajouter un abonnement', label: 'Enregistrer', body: V0 => `<p class="az-help">Déplacer un abonnement exige Owner (ou l'écriture des attributions) sur l'abonnement et le droit d'écrire sur le groupe cible. L'abonnement quitte son ancien parent : les stratégies et rôles hérités changent immédiatement.</p>${h.field('Abonnement', h.select('~mgs.sub', V0.get('~mgs').sub, L.d.subs.map(s => [s.id, `${s.name} (actuellement : ${(AZ.mgOf(L, s.mg) || {}).display})`])), { req: true })}`, fn: V0 => !!V0.act(() => OP.mgMoveSub(V0.L, d.x, V0.get('~mgs').sub), s => `${esc(s.name)} est désormais sous ${esc(d.x)}.`) }); },
  mgdel: (V, d) => V.confirm('Supprimer le groupe d\'administration', `<p>Supprimer <b>${esc(d.x)}</b> ? Il doit être vide (ni groupe enfant, ni abonnement).</p>`, 'Supprimer', V0 => { if (V0.act(() => OP.mgDelete(V0.L, d.x), 'Groupe d\'administration supprimé.')) V0.go('mg', { keepFlash: true }); }, true),
});

// ===================================================================== Abonnements
page(/^subs$/, V => { const L = V.L; const me = AZ.mePid(L);
  return listBlade(V, { icon: 'key', tone: 'y', title: 'Abonnements', close: 'home', cmds: [['Actualiser', { a: 'refresh', ic: 'refresh' }]], body: `<p class="az-help">L'abonnement est l'unité de facturation et une frontière de quotas et d'accès. Aurora en sépare quatre par usage.</p>${table(V, 'subs', { rows: L.d.subs, search: s => s.name + ' ' + s.id, cols: [{ t: 'Nom de l\'abonnement', s: s => s.name, r: s => `<span class="az-rl">${ic('key')}<button type="button" class="az-btn az-lnk" data-go="sub/${enc(s.id)}">${esc(s.name)}</button></span>` }, { t: 'ID d\'abonnement', r: s => `<code>${esc(s.id)}</code>` }, { t: 'Mon rôle', r: s => esc([...new Set(me ? AZ.effectiveAssignments(L, me, '/subscriptions/' + s.id).map(a => (AZ.roleOf(L, a.role) || {}).roleName) : [])].join(', ') || '—') }, { t: 'Groupe d\'administration parent', s: s => s.mg, r: s => esc((AZ.mgOf(L, s.mg) || {}).display) }, { t: 'État', r: s => st(s.state === 'Enabled' ? 'Actif' : esc(s.state), 'ok') }] })}` }); });
function subBlade(V, s, tab) {
  const L = V.L; const id = '/subscriptions/' + s.id; const base = `sub/${enc(s.id)}/`; tab = tab || 'overview'; let body = '', cmds = stdCmds(tab, id);
  const rgs = L.d.rgs.filter(g => g.sub === s.id); const prov = L.d.providers[s.id] || {};
  if (tab === 'overview') { cmds = [['Actualiser', { a: 'refresh', ic: 'refresh' }]]; const me = AZ.mePid(L); body = `${h.ess([['ID d\'abonnement', h.code(s.id)], ['Annuaire', `Aurora (${esc(AZ.TENANT.domain)})`], ['Mon rôle', esc([...new Set(me ? AZ.effectiveAssignments(L, me, id).map(a => (AZ.roleOf(L, a.role) || {}).roleName) : [])].join(', ') || '—')]], [['Groupe d\'administration parent', h.link(esc((AZ.mgOf(L, s.mg) || {}).display), 'mg/' + enc(s.mg))], ['État', 'Actif'], ['Usage', esc(s.desc || '')], ['Abonnement par défaut du CLI', L.d.ctxSub === s.id ? 'Oui' : 'Non']])}<div class="az-g2">${h.card('Groupes de ressources', rgs.length ? `<ul class="az-list">${rgs.map(g => `<li>${ic('rg')}${rgLink(L, g.sub, g.name)}<small>${esc(regName(g.location))}</small></li>`).join('')}</ul>` : '<p class="az-mut">Aucun groupe de ressources.</p>')}${h.card('Ressources par type', `<ul class="az-list">${Object.entries(L.d.res.filter(r => r.sub === s.id).reduce((o, r) => (o[r.type] = (o[r.type] || 0) + 1, o), {})).map(([t, n]) => `<li>${ic(typeOf(t)[1])}<span>${esc(typeOf(t)[0])}</span><small>${n}</small></li>`).join('') || '<li class="az-mut">Aucune ressource.</li>'}</ul>`)}</div>`; }
  else if (tab === 'rgs') { cmds = [['Créer', { go: 'rgs/new', ic: 'plus' }], ['Actualiser', { a: 'refresh', ic: 'refresh' }]]; body = table(V, 'srgs', { rows: rgs, search: g => g.name, cols: [{ t: 'Nom', s: g => g.name, r: g => `<span class="az-rl">${ic('rg')}${rgLink(L, g.sub, g.name)}</span>` }, { t: 'Emplacement', r: g => esc(regName(g.location)) }] }); }
  else if (tab === 'res') body = table(V, 'sres', { rows: L.d.res.filter(r => r.sub === s.id), search: r => r.name, cols: resCols(L).filter(c => c.t !== 'Abonnement') });
  else if (tab === 'prov') body = `<p class="az-help">Un type de ressource n'est utilisable que si son fournisseur est inscrit dans l'abonnement (<code>az provider register</code>).</p><div class="az-tw"><div class="az-ts"><table class="az-t"><thead><tr><th>Fournisseur</th><th>État</th><th></th></tr></thead><tbody>${Object.entries(prov).map(([k, v]) => `<tr><td><code>${esc(k)}</code></td><td>${v === 'Registered' ? st('Inscrit', 'ok') : st('Non inscrit', 'warn')}</td><td>${v !== 'Registered' ? h.btn('Inscrire', { a: 'provreg', x: s.id, y: k, sm: true }) : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
  else if (tab === 'policies') body = policyScopeHTML(V, id);
  else if (tab === 'props') body = stdTab(V, 'props', { scope: id, props: [['Nom de l\'abonnement', esc(s.name)], ['ID d\'abonnement', h.code(s.id)], ['ID d\'annuaire', h.code(AZ.TENANT.id)]] });
  else if (tab !== 'iam') body = stdTab(V, tab, { scope: id });
  if (tab === 'iam') { const x = AZ.ui.iamTab(V, id); body = x.body; cmds = x.cmds; }
  return blade(V, { crumbs: [['Abonnements', 'subs']], icon: 'key', tone: 'y', title: s.name, kind: 'Abonnement', close: 'subs', tab, cmds, body, menu: stdMenu(base, id, [['Paramètres', [['rgs', 'Groupes de ressources', 'rg', base + 'rgs'], ['res', 'Ressources', 'grid', base + 'res'], ['prov', 'Fournisseurs de ressources', 'props', base + 'prov'], ['policies', 'Stratégies', 'policy', base + 'policies'], ['props', 'Propriétés', 'props', base + 'props'], ['locks', 'Verrous de ressources', 'lock', base + 'locks']]]], { noTags: true }) });
}
page(/^sub\/([^/]+)(?:\/(\w+))?$/, (V, [id, tab]) => { const s = AZ.subOf(V.L, id); if (!s) return crumbs([['Abonnements', 'subs']]) + h.empty('Abonnement introuvable', '', '', 'key'); return subBlade(V, s, tab); });
A.provreg = (V, d) => V.act(() => OP.providerRegister(V.L, d.x, d.y), k => `Fournisseur ${esc(k)} inscrit.`);
// stratégies qui s'appliquent à une portée (héritées comprises)
function policyScopeHTML(V, scope) {
  const L = V.L; const pas = L.d.pas.filter(p => AZ.scopeCovers(L, p.scope, scope));
  return `${pas.length ? `<div class="az-tw"><div class="az-ts"><table class="az-t"><thead><tr><th>Nom de l'attribution</th><th>Étendue</th><th>Effet</th><th>État de conformité</th></tr></thead><tbody>${pas.map(pa => { const c = AZ.compliance(L, pa).filter(x => AZ.scopeCovers(L, scope, x.id)); const non = c.filter(x => !x.ok).length; return `<tr><td><b>${esc(pa.display)}</b></td><td>${esc(AZ.scopeLabel(L, pa.scope))}${eq(pa.scope, scope) ? '' : ' <small>(hérité)</small>'}</td><td>${h.badge(AZ.effectOf(pa), AZ.effectOf(pa) === 'deny' ? 'err' : 'n')}</td><td>${non ? st(`Non conforme (${non})`, 'err') : st('Conforme', 'ok')}</td></tr>`; }).join('')}</tbody></table></div></div>` : h.empty('Aucune stratégie', 'Aucune attribution Azure Policy ne s\'applique à cette étendue.', h.btn('Attribuer une stratégie', { go: 'policy/new', primary: true }), 'policy')}`;
}

// ===================================================================== Groupes de ressources
page(/^rgs$/, V => { const L = V.L; const rows = L.d.rgs;
  return listBlade(V, { icon: 'rg', title: 'Groupes de ressources', close: 'home', cmds: [['Créer', { go: 'rgs/new', ic: 'plus' }], ['Actualiser', { a: 'refresh', ic: 'refresh' }]], body: table(V, 'rgs', { rows, search: g => g.name + ' ' + subName(L, g.sub), pills: [{ k: 'sub', t: 'Abonnement', opts: L.d.subs.map(s => [s.id, s.name]), get: g => g.sub }, { k: 'loc', t: 'Emplacement', opts: [...new Set(rows.map(g => g.location))].map(l => [l, regName(l)]), get: g => g.location }], cols: [{ t: 'Nom', s: g => g.name, r: g => `<span class="az-rl">${ic('rg')}${rgLink(L, g.sub, g.name)}</span>${L.d.locks.some(k => eq(k.scope, AZ.rgIdOf(g.sub, g.name))) ? ' ' + ic('lock', 'az-lk') : ''}` }, { t: 'Abonnement', s: g => subName(L, g.sub), r: g => subLink(L, g.sub) }, { t: 'Emplacement', s: g => g.location, r: g => esc(regName(g.location)) }, { t: 'Balises', r: g => tagsHTML(g.tags) }] }) }); });
page(/^rgs\/new$/, V => {
  const L = V.L; V.f('rgw', () => ({ sub: defSub(L), name: '', loc: 'francecentral', tags: TAGKEYS.map(k => ({ k, v: '' })).concat([{ k: '', v: '' }]) }));
  return wizard(V, { id: 'rgw', title: 'Créer un groupe de ressources', crumbs: [['Groupes de ressources', 'rgs']], close: 'rgs', createLabel: 'Créer',
    tabs: [{ k: 'basics', t: 'De base', r: f => `<p class="az-help">Un groupe de ressources est un conteneur qui regroupe les ressources d'une solution au cycle de vie commun. Convention Aurora : <code>rg-&lt;service&gt;-&lt;env&gt;-&lt;région courte&gt;</code>.</p>${h.sec('Détails du projet')}${h.frow('Abonnement', h.select('rgw.sub', f.sub, subOpts(L)), { req: true, info: 'Tous les groupes de ressources doivent appartenir à un abonnement.' })}${h.frow('Groupe de ressources', h.input('rgw.name', f.name, { ph: 'rg-billetterie-prod-frc', live: true }), { req: true, err: f._v && rgErr(L, f) })}${h.sec('Détails de la ressource')}${h.frow('Région', h.select('rgw.loc', f.loc, regionOpts()), { req: true, hint: 'Région des métadonnées du groupe. France Central (Paris) pour Aurora ; France South (Marseille) est à accès restreint, réservée à la reprise.' })}` },
      { k: 'tags', t: 'Balises', r: f => `<p class="az-help">Les balises sont des paires nom / valeur qui permettent de classer les ressources et de consolider la facturation. Aurora en exige quatre : <code>env</code>, <code>owner</code>, <code>cost-center</code>, <code>service</code>.</p>${tagGrid('rgw.tags', f.tags)}` }],
    errors: f => { const e = rgErr(L, f); return e ? [['basics', e]] : []; },
    summary: f => [['De base', [['Abonnement', esc(subName(L, f.sub))], ['Groupe de ressources', esc(f.name)], ['Région', esc(regName(f.loc))]]], ['Balises', Object.entries(tagObj(f.tags)).map(([k, v]) => [esc(k), esc(v)])]],
    create: (V0, f) => { const r = V0.act(() => OP.rgCreate(V0.L, f.sub, f.name.trim(), f.loc, tagObj(f.tags)), g => `Groupe de ressources « ${esc(g.name)} » créé.`); if (r) V0.go(`rg/${enc(r.sub)}/${enc(r.name)}`, { keepFlash: true }); } });
});
const rgErr = (L, f) => !f.name.trim() ? 'La valeur ne doit pas être vide.' : !/^[-\w.()]{1,90}$/.test(f.name.trim()) || /\.$/.test(f.name.trim()) ? 'Le nom ne peut contenir que des lettres, chiffres, traits d\'union, points, parenthèses et traits de soulignement, et ne peut pas se terminer par un point.' : AZ.rgOf(L, f.sub, f.name.trim()) ? 'Un groupe de ressources portant ce nom existe déjà dans l\'abonnement sélectionné.' : '';
function rgBlade(V, g, tab) {
  const L = V.L; const id = AZ.rgIdOf(g.sub, g.name); const base = `rg/${enc(g.sub)}/${enc(g.name)}/`; tab = tab || 'overview'; let body = '', cmds = stdCmds(tab, id);
  const res = L.d.res.filter(r => r.sub === g.sub && eq(r.rg, g.name)); V.ui.tagSave = tags => OP.rgTags(L, g.sub, g.name, tags, 'replace');
  if (tab === 'overview') { cmds = [['Créer', { go: 'create', ic: 'plus' }], ['Actualiser', { a: 'refresh', ic: 'refresh' }], '|', ['Supprimer le groupe de ressources', { a: 'rgdel', x: g.sub, y: g.name, ic: 'trash' }], ['Supprimer', { a: 'resdelsel', x: 'rgres', ic: 'trash', d: !V.sel('rgres').length }]];
    const deps = V.deps().filter(d => d.rg === g.name); body = `${h.ess([['Abonnement', subLink(L, g.sub)], ['ID d\'abonnement', h.code(g.sub)], ['Balises', `${tagsHTML(g.tags)} ${h.link('Modifier', base + 'tags')}`]], [['Déploiements', deps.length ? `${deps.filter(d => d.st !== 'fail').length} réussi(s)` : 'Aucun déploiement dans cette session'], ['Emplacement', esc(regName(g.location))]], base + 'json')}${table(V, 'rgres', { rows: res, search: r => r.name + ' ' + r.type, sel: r => r.id, pills: [{ k: 'type', t: 'Type', opts: [...new Set(res.map(r => r.type))].map(t => [t, typeOf(t)[0]]), get: r => r.type }, { k: 'loc', t: 'Emplacement', opts: [...new Set(res.map(r => r.location))].map(l => [l, regName(l)]), get: r => r.location }], empty: 'Aucune ressource à afficher. Crée une ressource ou déplace-en une ici.', cols: [{ t: 'Nom', s: r => r.name, r: r => resLink(r) }, { t: 'Type', s: r => typeOf(r.type)[0], r: r => esc(typeOf(r.type)[0]) }, { t: 'Emplacement', s: r => r.location, r: r => esc(regName(r.location)) + (!['francecentral', 'francesouth'].includes(r.location) ? ' ' + h.badge('hors France', 'err') : '') }] })}`; }
  else if (tab === 'deploys') body = `${V.deps().filter(d => d.rg === g.name).length ? `<div class="az-tw"><div class="az-ts"><table class="az-t"><thead><tr><th>Nom du déploiement</th><th>État</th><th>Dernière modification</th></tr></thead><tbody>${V.deps().filter(d => d.rg === g.name).map(d => `<tr><td>${h.link(esc(d.name), 'deploy/' + enc(d.name))}</td><td>${d.st === 'run' ? 'En cours' : d.st === 'ok' ? st('Réussi', 'ok') : st('Échec', 'err')}</td><td>${new Date(d.t).toLocaleTimeString('fr-FR')}</td></tr>`).join('')}</tbody></table></div></div>` : h.empty('Aucun déploiement', 'Les déploiements lancés depuis les assistants « Créer » de cette session apparaissent ici. Ceux faits au terminal figurent dans le journal d\'activité.', '', 'deploy')}`;
  else if (tab === 'policies') body = policyScopeHTML(V, id);
  else if (tab === 'json') body = h.json({ id, location: g.location, managedBy: null, name: g.name, properties: { provisioningState: 'Succeeded' }, tags: g.tags, type: 'Microsoft.Resources/resourceGroups' });
  else if (tab === 'props') body = stdTab(V, 'props', { scope: id, props: [['Nom', esc(g.name)], ['Emplacement', esc(regName(g.location))], ['Abonnement', esc(subName(L, g.sub))]] });
  else if (tab !== 'iam') body = stdTab(V, tab, { scope: id, tags: g.tags, saveTags: true });
  if (tab === 'iam') { const x = AZ.ui.iamTab(V, id); body = x.body; cmds = x.cmds; }
  return blade(V, { crumbs: [['Groupes de ressources', 'rgs']], icon: 'rg', title: g.name, kind: 'Groupe de ressources', close: 'rgs', tab, cmds, body, menu: stdMenu(base, id, [['Paramètres', [['deploys', 'Déploiements', 'deploy', base + 'deploys'], ['policies', 'Stratégies', 'policy', base + 'policies'], ['props', 'Propriétés', 'props', base + 'props'], ['locks', 'Verrous', 'lock', base + 'locks']]], ['Automatisation', [['json', 'Exporter le modèle', 'copy', base + 'json']]]]) });
}
page(/^rg\/([^/]+)\/([^/]+)(?:\/(\w+))?$/, (V, [sub, name, tab]) => { const g = AZ.rgOf(V.L, sub, name); if (!g) return crumbs([['Groupes de ressources', 'rgs']]) + h.empty('Groupe introuvable', 'Il a peut-être été supprimé.', h.btn('Groupes de ressources', { go: 'rgs' }), 'rg'); return rgBlade(V, g, tab); });
A.rgdel = (V, d) => { V.set('~rgd', ''); V.dialog({ title: 'Supprimer un groupe de ressources', body: V0 => `${h.alert('warn', `Toutes les ressources de <b>${esc(d.y)}</b> seront supprimées. Cette action est irréversible.`)}${h.field('Entrez le nom du groupe de ressources pour confirmer la suppression', h.input('~rgd', V0.get('~rgd') || '', { ph: d.y }))}`, label: 'Supprimer', danger: true, fn: V0 => { if ((V0.get('~rgd') || '').trim() !== d.y) { V0.flash('err', 'Le nom saisi ne correspond pas au groupe de ressources.'); V0.render(); return; } if (V0.act(() => OP.rgDelete(V0.L, d.x, d.y), `Groupe de ressources « ${esc(d.y)} » supprimé.`)) V0.go('rgs', { keepFlash: true }); } }); };

const depStamp = () => { const d = new Date(); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

// composants et pages partagés avec pages.js (chargé après ce fichier)
AZ.ui = { h, ic, svc, esc, enc, dec, st, pill, popMenu, table, crumbs, blade, listBlade, stdMenu, wizard, page, A, SVC, TYPES, TYPEFR, typeOf, sect, ago, subName, routeOf, resLink, rgLink, subLink, tagsHTML, regionOpts, regName, subOpts, rgOpts, rgNames, scopeOpts, principalOpts, defSub, defRg, when, TAGKEYS, tagGrid, tagRows, tagObj, stdTab, stdCmds, recos, resCols, resPills, simpleList, delRes, mgBlade, subBlade, rgBlade, policyScopeHTML, depStamp };
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Microsoft 365 et collaboration — consoles web simulées (1/2) : cadre commun des centres d'administration
   (en-tête de suite, lanceur d'applications, navigation repliable, fil d'Ariane, barre de commandes, volets latéraux,
   boîtes de dialogue, notifications), composants Fluent, puis le Centre d'administration Microsoft 365 et le Centre
   d'administration Exchange. SharePoint, Teams et Purview sont dans console-pages.js. Tout agit sur l'état L de sim.js. */
(function (G) {
'use strict';
const X = G.M365; const { lc, norm, D, H, MIN, T0 } = X.util;
const K = X.con = X.con || { pages: {}, panels: {}, actions: {}, centers: {} };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = n => String(n).padStart(2, '0');
const PARIS = H;
const fdt = t => { if (!t) return '—'; const d = new Date(t + PARIS); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const fday = t => { if (!t) return '—'; const d = new Date(t + PARIS); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
const ago = (L, t) => { if (!t) return 'Jamais'; const s = (L.now - t) / 1000; if (s < 90) return 'à l\'instant'; if (s < 3600) return `il y a ${Math.round(s / 60)} min`; if (s < 86400) return `il y a ${Math.round(s / 3600)} h`; return `il y a ${Math.round(s / 86400)} j`; };
const initials = n => String(n || '?').replace(/\(.*\)/, '').replace(/^ADM /, '').split(/[\s.\-_]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const AVC = ['#0f6cbd', '#8764b8', '#038387', '#ca5010', '#498205', '#c239b3', '#986f0b', '#4f6bed', '#e3008c', '#00727c'];
const avColor = s => AVC[X.util.hash(s || '') % AVC.length];
const gb = mb => (mb / 1024).toFixed(2).replace('.', ',');
K.util = { esc, fdt, fday, ago, initials, gb };

// ===================================================================== icônes (SVG maison, trait 1,4)
const IC = {
  home: '<path d="M3 9.2 10 3l7 6.2V17a.8.8 0 0 1-.8.8H12.5v-5h-5v5H3.8A.8.8 0 0 1 3 17z"/>', user: '<circle cx="10" cy="6.4" r="3.3"/><path d="M3.6 17.2c.8-3.5 3.3-5.2 6.4-5.2s5.6 1.7 6.4 5.2"/>',
  users: '<circle cx="7.5" cy="6.8" r="2.8"/><path d="M2.4 16.5c.6-3 2.6-4.5 5.1-4.5s4.5 1.5 5.1 4.5"/><circle cx="13.8" cy="7.6" r="2.3"/><path d="M13.2 12.1c2.2-.1 3.9 1.2 4.4 3.8"/>',
  teams: '<rect x="2.5" y="5" width="9.5" height="9.5" rx="1.4"/><path d="M5 8h4.5M7.25 8v4.5"/><circle cx="15" cy="6.2" r="1.9"/><path d="M13.5 9.5h3.2a1 1 0 0 1 1 1v2.6a2.6 2.6 0 0 1-4.2 2"/>',
  card: '<rect x="2.5" y="4.5" width="15" height="11" rx="1.4"/><path d="M2.5 8h15M5.5 12.5h3"/>', gear: '<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
  chart: '<path d="M3 17h14M5.5 14V9M9 14V5M12.5 14v-3M16 14V7"/>', heart: '<path d="M10 16.5S3 12.6 3 7.8A3.6 3.6 0 0 1 10 6a3.6 3.6 0 0 1 7 1.8c0 4.8-7 8.7-7 8.7z"/>', apps: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>',
  waffle: '<circle cx="4.5" cy="4.5" r="1.2"/><circle cx="10" cy="4.5" r="1.2"/><circle cx="15.5" cy="4.5" r="1.2"/><circle cx="4.5" cy="10" r="1.2"/><circle cx="10" cy="10" r="1.2"/><circle cx="15.5" cy="10" r="1.2"/><circle cx="4.5" cy="15.5" r="1.2"/><circle cx="10" cy="15.5" r="1.2"/><circle cx="15.5" cy="15.5" r="1.2"/>',
  role: '<circle cx="8" cy="6.5" r="3"/><path d="M2.8 16.5c.6-3.1 2.6-4.6 5.2-4.6 1 0 1.9.2 2.6.6"/><path d="M14.5 10.5l3 1.2v2.2c0 1.8-1.3 3-3 3.6-1.7-.6-3-1.8-3-3.6v-2.2z"/>', mail: '<rect x="2.5" y="4.5" width="15" height="11" rx="1.4"/><path d="M3 5.5l7 5.5 7-5.5"/>',
  mailbox: '<path d="M3 8.5h14v7.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 8.5 6 3.5h8l3 5M7.5 11.5h5"/>', flow: '<path d="M3 6h9M9 3l3 3-3 3M17 14H8M11 11l-3 3 3 3"/>', trace: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3l4.4 4.4M6.5 8.5h4M8.5 6.5v4"/>',
  rules: '<path d="M4 4.5h12M4 10h12M4 15.5h7"/><circle cx="15" cy="15.5" r="1.6"/>', connector: '<circle cx="5" cy="10" r="2.2"/><circle cx="15" cy="10" r="2.2"/><path d="M7.2 10h5.6"/>', domain: '<circle cx="10" cy="10" r="7.3"/><path d="M2.7 10h14.6M10 2.7c2 2.1 2.9 4.5 2.9 7.3s-.9 5.2-2.9 7.3c-2-2.1-2.9-4.5-2.9-7.3s.9-5.2 2.9-7.3z"/>',
  sites: '<rect x="3" y="3.5" width="14" height="13" rx="1.3"/><path d="M3 7.5h14M7 7.5v9"/>', trash: '<path d="M4 5.5h12M8 5.5V3.8h4v1.7M5.6 5.5l.8 11.2h7.2l.8-11.2"/>', policy: '<path d="M10 2.6l6 2.2v4.6c0 3.8-2.6 6.6-6 7.8-3.4-1.2-6-4-6-7.8V4.8z"/><path d="M7.4 10l1.8 1.8L13 8"/>',
  share: '<circle cx="14.5" cy="5" r="2.2"/><circle cx="5.5" cy="10" r="2.2"/><circle cx="14.5" cy="15" r="2.2"/><path d="M7.5 9l5-3M7.5 11l5 3"/>', lock: '<rect x="4" y="8.5" width="12" height="9" rx="1.5"/><path d="M6.8 8.5V6.2a3.2 3.2 0 0 1 6.4 0v2.3"/>',
  meeting: '<rect x="2.5" y="4.5" width="11" height="10" rx="1.3"/><path d="M13.5 8.5l4-2.5v8l-4-2.5"/>', chat: '<path d="M3.5 4.5h13v9H8l-4.5 3z"/>', phone: '<path d="M5 3h3l1.5 4-2 1.3a9 9 0 0 0 4.2 4.2L13 10.5l4 1.5v3a1.6 1.6 0 0 1-1.7 1.6C8.6 16.2 3.8 11.4 3.4 4.7A1.6 1.6 0 0 1 5 3z"/>',
  globe: '<circle cx="10" cy="10" r="7.3"/><path d="M2.7 10h14.6M10 2.7c2 2.1 2.9 4.5 2.9 7.3s-.9 5.2-2.9 7.3c-2-2.1-2.9-4.5-2.9-7.3s.9-5.2 2.9-7.3z"/>', guest: '<circle cx="9" cy="6.5" r="3"/><path d="M3 16.5c.6-3.1 2.8-4.6 6-4.6"/><path d="M14.5 11v6M11.5 14h6"/>',
  audit: '<path d="M5 2.8h7.2L15.5 6v11.2H5z"/><path d="M12 2.8V6h3.5M7.5 9.5h5.5M7.5 12h5.5M7.5 14.5h3.5"/>', case: '<rect x="2.5" y="6" width="15" height="10.5" rx="1.3"/><path d="M7 6V4.2a.8.8 0 0 1 .8-.8h4.4a.8.8 0 0 1 .8.8V6M2.5 10.5h15"/>',
  retention: '<circle cx="10" cy="10" r="7.3"/><path d="M10 5.8V10l2.8 1.8"/>', label: '<path d="M3 3h7l7 7-7 7-7-7z"/><circle cx="7" cy="7" r="1.3"/>', dlp: '<rect x="4" y="8.5" width="12" height="9" rx="1.5"/><path d="M6.8 8.5V6.2a3.2 3.2 0 0 1 6.4 0v2.3M10 12v2.5"/>',
  info: '<circle cx="10" cy="10" r="7.3"/><path d="M10 9v5M10 6.3v.2"/>', ok: '<circle cx="10" cy="10" r="7.3"/><path d="M6.8 10.2l2.2 2.2 4.4-4.6"/>', err: '<circle cx="10" cy="10" r="7.3"/><path d="M7.3 7.3l5.4 5.4M12.7 7.3l-5.4 5.4"/>', warn: '<path d="M10 3l7.6 13.4H2.4z"/><path d="M10 8.2v3.8M10 14v.2"/>',
  chev: '<path d="M5.5 8l4.5 4.5L14.5 8"/>', chevr: '<path d="M8 5.5l4.5 4.5L8 14.5"/>', chevl: '<path d="M12 5.5L7.5 10l4.5 4.5"/>', plus: '<path d="M10 4v12M4 10h12"/>', refresh: '<path d="M15.8 9.5a5.8 5.8 0 1 1-1.9-4.3"/><path d="M15.6 2.8v3.6H12"/>',
  edit: '<path d="M3.5 16.5l.7-3.2 9-9a1.6 1.6 0 0 1 2.3 2.3l-9 9z"/><path d="M11.8 5.7l2.5 2.5"/>', search: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3l4.4 4.4"/>', filter: '<path d="M3 4.5h14l-5.3 6.2v5l-3.4 1.6v-6.6z"/>', x: '<path d="M5 5l10 10M15 5L5 15"/>',
  more: '<circle cx="4.5" cy="10" r=".9"/><circle cx="10" cy="10" r=".9"/><circle cx="15.5" cy="10" r=".9"/>', bell: '<path d="M5.2 13.8V9a4.8 4.8 0 0 1 9.6 0v4.8l1.4 1.6H3.8z"/><path d="M8.2 16.8a1.9 1.9 0 0 0 3.6 0"/>', help: '<circle cx="10" cy="10" r="7.3"/><path d="M7.8 7.8a2.3 2.3 0 0 1 4.4.8c0 1.6-2.2 1.9-2.2 3.4"/><path d="M10 14.4v.2"/>',
  download: '<path d="M10 3v9.5M6 9l4 4 4-4M3.5 16.5h13"/>', check: '<path d="M4.5 10.5l3.5 3.5 7.5-8"/>', block: '<circle cx="10" cy="10" r="7.3"/><path d="M4.8 15.2L15.2 4.8"/>', key: '<circle cx="6.5" cy="12.5" r="3.5"/><path d="M9 10l7-7M13.5 5.5l2 2M11.5 7.5l1.5 1.5"/>',
  backup: '<path d="M5.8 15.5a3.6 3.6 0 0 1-.5-7.2 4.8 4.8 0 0 1 9.3 1 3.1 3.1 0 0 1-.3 6.2z"/><path d="M10 9v5M7.8 11.2 10 9l2.2 2.2"/>', cols: '<rect x="3" y="3.5" width="14" height="13" rx="1"/><path d="M7.7 3.5v13M12.3 3.5v13"/>', menu: '<path d="M3 5.5h14M3 10h14M3 14.5h14"/>',
  ext: '<path d="M11.5 3.5h5v5M16.5 3.5L9 11M14.5 11.5v4.5a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V6a.5.5 0 0 1 .5-.5h4.5"/>', restore: '<path d="M4.2 9.5a5.8 5.8 0 1 1 1.9 4.3"/><path d="M4.4 16.2v-3.6H8"/><path d="M10 6.5V10l2.5 1.5"/>', copy: '<rect x="6.5" y="6.5" width="10" height="10" rx="1"/><path d="M13.5 6.5V4.5a1 1 0 0 0-1-1h-8a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2"/>',
  smile: '<circle cx="10" cy="10" r="7.3"/><path d="M7 11.8c1.6 1.7 4.4 1.7 6 0M7.5 8h.01M12.5 8h.01"/>', library: '<path d="M3.5 3.5h3v13h-3zM8 3.5h3v13H8zM12.6 4.2l2.9-.8 3 12.6-2.9.7z"/>', calendar: '<rect x="3" y="4" width="14" height="13" rx="1.3"/><path d="M3 8h14M7 2.5v3M13 2.5v3"/>',
  sparkle: '<path d="M10 2.5l1.5 4.5 4.5 1.5-4.5 1.5L10 14.5 8.5 10 4 8.5l4.5-1.5z"/>', play: '<path d="M6.5 4.5l9 5.5-9 5.5z"/>', exchange: '<rect x="2.5" y="5" width="10" height="10" rx="1.3"/><path d="M5 8h4.5M5 10h4.5M5 12h3"/><path d="M12.5 7.5h3a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2h-3"/>',
};
const ic = (n, cls = '') => `<svg class="m3-ic ${cls}" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${IC[n] || IC.info}</svg>`;
K.ic = ic; K.IC = IC;

// ===================================================================== composants
const h = K.h = {
  btn: (label, a, o = {}) => `<button type="button" class="m3-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${o.go ? `data-go="${esc(o.go)}"` : `data-a="${esc(a)}"`} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''}>${o.icon ? ic(o.icon) : ''}<span>${label}</span></button>`,
  cmd: items => `<div class="m3-cmd" role="toolbar">${items.filter(Boolean).map(it => it === '|' ? '<span class="m3-cmd-sep"></span>' : it.right ? `<div class="m3-cmd-r">${it.right}</div>` : `<button type="button" class="m3-cbtn ${it.cls || ''}" ${it.go ? `data-go="${esc(it.go)}"` : `data-a="${esc(it.a || 'noop')}"`} ${it.x != null ? `data-x="${esc(it.x)}"` : ''} ${it.dis ? 'disabled' : ''}>${ic(it.i || 'plus')}<span>${it.t}</span>${it.dd ? ic('chev', 'sm') : ''}</button>`).join('')}</div>`,
  tabs: (list, active, a, x = '') => `<div class="m3-tabs" role="tablist">${list.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === active}" class="${k === active ? 'on' : ''}" data-a="${a}" data-x="${esc(x + k)}">${t}</button>`).join('')}</div>`,
  link: (t, go, o = {}) => `<a class="m3-link ${o.cls || ''}" href="javascript:void 0" ${go ? `data-go="${esc(go)}"` : ''} ${o.a ? `data-a="${esc(o.a)}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''}>${t}</a>`,
  field: (label, inner, o = {}) => `<div class="m3-field ${o.cls || ''}"><label class="m3-flabel">${label}${o.req ? '<span class="m3-req" aria-hidden="true"> *</span>' : ''}</label><div class="m3-fctl">${inner}${o.help ? `<div class="m3-fhelp">${o.help}</div>` : ''}${o.err ? `<div class="m3-ferr" role="alert">${ic('err', 'sm')}${o.err}</div>` : ''}</div></div>`,
  inp: (k, v, o = {}) => `<input class="m3-inp ${o.cls || ''}" type="${o.type || 'text'}" data-k="${esc(k)}" value="${esc(v == null ? '' : v)}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.live ? 'data-live' : ''} ${o.dis ? 'disabled' : ''} ${o.num ? 'data-num' : ''} ${o.enter ? `data-enter="${esc(o.enter)}"` : ''} autocomplete="off" spellcheck="false" aria-label="${esc(o.aria || o.ph || k)}">`,
  sel: (k, v, opts, o = {}) => `<div class="m3-selw ${o.cls || ''}"><select class="m3-sel" data-k="${esc(k)}" ${o.dis ? 'disabled' : ''} ${o.num ? 'data-num' : ''} aria-label="${esc(o.aria || k)}">${opts.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${ic('chev', 'sm')}</div>`,
  chk: (k, on, label, o = {}) => `<label class="m3-chk ${o.dis ? 'dis' : ''} ${o.cls || ''}"><input type="checkbox" data-k="${esc(k)}" ${o.arr != null ? `data-arr="${esc(o.arr)}"` : ''} ${on ? 'checked' : ''} ${o.dis ? 'disabled' : ''}><span class="m3-box">${ic('check')}</span><span class="m3-chkl">${label}</span></label>`,
  rad: (k, v, opts, o = {}) => `<div class="m3-rads ${o.inline ? 'inline' : ''}" role="radiogroup">${opts.map(([val, t, sub]) => `<label class="m3-rad ${o.dis ? 'dis' : ''}"><input type="radio" name="${esc(k)}" data-k="${esc(k)}" value="${esc(val)}" ${String(val) === String(v) ? 'checked' : ''} ${o.dis ? 'disabled' : ''}><span class="m3-dot"></span><span class="m3-radl">${t}${sub ? `<small>${sub}</small>` : ''}</span></label>`).join('')}</div>`,
  tgl: (k, on, o = {}) => `<label class="m3-tgl ${o.dis ? 'dis' : ''}"><input type="checkbox" role="switch" data-k="${esc(k)}" ${on ? 'checked' : ''} ${o.dis ? 'disabled' : ''}><span class="m3-track"><span class="m3-thumb"></span></span><span>${on ? (o.on || 'Activé') : (o.off || 'Désactivé')}</span></label>`,
  banner: (kind, html, o = {}) => `<div class="m3-bar ${kind} ${o.cls || ''}" ${kind === 'err' ? 'role="alert"' : ''}>${ic(kind === 'warn' ? 'warn' : kind === 'err' ? 'err' : kind === 'ok' ? 'ok' : 'info')}<div class="m3-bart">${html}</div>${o.act ? `<div class="m3-bara">${o.act}</div>` : ''}</div>`,
  st: (kind, t) => `<span class="m3-st ${kind}">${ic(kind === 'ok' ? 'ok' : kind === 'err' ? 'err' : kind === 'warn' ? 'warn' : kind === 'off' ? 'block' : 'info')}${t}</span>`,
  av: (name, o = {}) => `<span class="m3-av ${o.cls || ''}" style="--av:${avColor(name)}" aria-hidden="true">${esc(initials(name))}</span>`,
  kv: (rows, o = {}) => `<dl class="m3-kv ${o.cls || ''}">${rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '<span class="m3-mut">—</span>' : v}</dd>`).join('')}</dl>`,
  card: (title, body, o = {}) => `<section class="m3-card ${o.cls || ''}">${title ? `<header>${o.icon ? ic(o.icon) : ''}<h3>${title}</h3>${o.right || ''}</header>` : ''}<div class="m3-cardb">${body}</div></section>`,
  chip: (t, a, x) => `<span class="m3-chip">${t}${a ? `<button type="button" data-a="${a}" data-x="${esc(x)}" aria-label="Retirer ${esc(String(t).replace(/<[^>]+>/g, ''))}">${ic('x')}</button>` : ''}</span>`,
  search: (k, v, ph = 'Rechercher') => `<div class="m3-search">${ic('search')}<input type="search" data-k="${esc(k)}" data-live value="${esc(v || '')}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off" spellcheck="false"></div>`,
  count: (n, what) => `<div class="m3-count">${n} ${what}</div>`,
  empty: (title, body, act) => `<div class="m3-empty">${ic('info', 'big')}<h3>${title}</h3>${body ? `<p>${body}</p>` : ''}${act || ''}</div>`,
  sect: (t, sub) => `<h3 class="m3-sect">${t}</h3>${sub ? `<p class="m3-sectp">${sub}</p>` : ''}`,
  table: (o) => {
    const { cols, rows, sel, empty = 'Aucun élément à afficher.', go, rowA, limit } = o;
    const shown = limit ? rows.slice(0, limit) : rows;
    const sk = o.sortKey, sd = o.sortDir;
    const head = `<tr>${sel ? `<th class="m3-tsel"><label class="m3-chk"><input type="checkbox" data-a="selall" data-x="${esc(sel.key)}" ${rows.length && rows.every(r => sel.set.has(r.id)) ? 'checked' : ''} aria-label="Tout sélectionner"><span class="m3-box">${ic('check')}</span></label></th>` : ''}${cols.map((c, i) => `<th scope="col" style="${c.w ? `width:${c.w}` : ''}">${c.sort && o.sortA ? `<button type="button" class="m3-th" data-a="${o.sortA}" data-x="${i}">${c.t}${sk === i ? ic('chev', 'sm ' + (sd < 0 ? 'down' : 'up')) : ''}</button>` : c.t}</th>`).join('')}</tr>`;
    const body = shown.length ? shown.map(r => `<tr class="${go || rowA ? 'm3-rowgo' : ''} ${sel && sel.set.has(r.id) ? 'on' : ''}" ${go ? `data-go="${esc(go(r))}"` : ''} ${rowA ? `data-a="${rowA}" data-x="${esc(r.id)}"` : ''}>${sel ? `<td class="m3-tsel" data-stop><label class="m3-chk"><input type="checkbox" data-a="selone" data-x="${esc(sel.key + '|' + r.id)}" ${sel.set.has(r.id) ? 'checked' : ''} aria-label="Sélectionner"><span class="m3-box">${ic('check')}</span></label></td>` : ''}${cols.map(c => `<td>${c.r(r)}</td>`).join('')}</tr>`).join('') : `<tr class="m3-tempty"><td colspan="${cols.length + (sel ? 1 : 0)}">${empty}</td></tr>`;
    return `<div class="m3-tablew"><table class="m3-table ${o.cls || ''}"><thead>${head}</thead><tbody>${body}</tbody></table>${limit && rows.length > limit ? `<div class="m3-more">${h.btn('Charger plus', 'more', { x: o.moreKey || '' })}<span class="m3-mut">${limit} sur ${rows.length} affichés</span></div>` : ''}</div>`;
  },
  steps: (list, cur) => `<ol class="m3-wsteps">${list.map((t, i) => `<li class="${i < cur ? 'done' : i === cur ? 'on' : ''}"><span>${i < cur ? ic('check') : i + 1}</span>${t}</li>`).join('')}</ol>`,
};
K.sortRows = (V, key, rows, cols) => { const s = V.ui.sort[key]; if (!s) return rows; const c = cols[s.i]; if (!c || !c.sort) return rows; const f = c.sort; return rows.slice().sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * s.d; }); };
K.sortA = (V, key) => { V.ui._sortKey = key; const s = V.ui.sort[key]; return { sortA: 'sort', sortKey: s ? s.i : -1, sortDir: s ? s.d : 1 }; };
K.sel = (V, key, rows) => { V.ui._rows[key] = rows.map(r => r.id); return { key, set: V.ui.sel[key] = V.ui.sel[key] || new Set() }; };
K.tab = (V, k, def) => (V.d._tab && V.d._tab[k]) || def;

// ===================================================================== montage d'un centre d'administration
const CEN = K.centers;
X.consoleDefs = L => (L.consoles || Object.keys(CEN)).filter(id => CEN[id]).map(id => ({
  id, label: CEN[id].label, url: CEN[id].host + CEN[id].url(CEN[id].home), icon: `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[CEN[id].icon]}</svg>`,
  mount: (el, ctx) => mountCenter(id, el, ctx),
}));
function mountCenter(cid, el, ctx) {
  const L = ctx.L; const C = CEN[cid];
  L.ui = L.ui || {}; L.ui.r = L.ui.r || {}; if (!L.ui.r[cid]) L.ui.r[cid] = C.home;
  const ui = { d: {}, panel: null, panels: [], dlg: null, menu: null, toasts: [], notifs: [], navOpen: null, sec: Object.assign({}, C.open || {}), sel: {}, lim: {}, sort: {}, search: '', _rows: {} };
  const root = document.createElement('div'); root.className = `m3-root m3-c-${cid}`; root.setAttribute('data-m3', cid);
  el.innerHTML = ''; el.appendChild(root);
  const V = { L, cid, C, ui, ctx, root, h, X, K };
  V.d = ui.d;
  V.dget = p => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ui.d);
  V.dset = (p, val) => { const ks = p.split('.'); let o = ui.d; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = val; };
  V.route = () => L.ui.r[cid];
  const emitUrl = () => { const r = L.ui.r[cid]; L.ui.route = cid + '|' + r; ctx.setUrl && ctx.setUrl(C.host + C.url(r)); };
  V.go = (r, o = {}) => { ui.panel = null; ui.panels = []; ui.dlg = null; ui.menu = null; ui.search = ''; L.ui.r[cid] = r; L.ui.route = cid + '|' + r; render(); emitUrl(); ctx.changed && ctx.changed(); const c = root.querySelector('.m3-content'); if (c && !o.keep) c.scrollTop = 0; };
  V.changed = () => { L.ui.route = cid + '|' + L.ui.r[cid]; ctx.changed && ctx.changed(); };
  V.try = (fn, okT, okB) => { try { const r = fn(); if (okT) V.toast(okT, okB || '', 'ok'); V.changed(); return r === undefined ? true : r; } catch (e) { V.toast('L\'opération a échoué', esc(e.message), 'err'); return false; } };
  V.toast = (title, body, kind = 'info') => {
    const t = { id: Math.random().toString(36).slice(2), title, body, kind, at: L.now };
    ui.toasts.push(t); ui.notifs.unshift(t); if (ui.notifs.length > 30) ui.notifs.length = 30; renderToasts();
    setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); renderToasts(); }, kind === 'err' ? 9000 : 5000);
  };
  V.open = (kind, arg, o = {}) => { if (o.stack && ui.panel) ui.panels.push(ui.panel); else ui.panels = []; ui.panel = { kind, arg }; L.ui.panel = { cid, kind, arg: typeof arg === 'string' ? arg : null }; render(); V.changed(); };
  V.closePanel = () => { ui.panel = ui.panels.pop() || null; L.ui.panel = ui.panel ? { cid, kind: ui.panel.kind, arg: typeof ui.panel.arg === 'string' ? ui.panel.arg : null } : null; render(); V.changed(); };
  V.dialog = d => { ui.dlg = d; render(); };
  V.render = () => render();
  V.me = () => X.U(L, 'adm-quentin');
  V.event = (k, f) => { X.log(L, k, f); V.changed(); };

  function pageOf(r) {
    const parts = r.split('/'); const f = K.pages[cid + ':' + parts[0]];
    let p; try { p = f ? f(V, parts) : null; } catch (e) { console.error(e); p = { title: 'Erreur', body: h.banner('err', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)) }; }
    return p || { title: 'Page indisponible', crumbs: [], body: h.empty('Cette page n\'est pas reproduite dans la simulation', 'Utilise le menu de gauche pour revenir aux pages simulées.') };
  }
  function navHTML(active) {
    const item = (it, d) => `<button type="button" class="m3-ni d${d} ${it.k === active ? 'on' : ''}" ${it.go ? `data-go="${esc(it.go)}"` : `data-a="${esc(it.a || 'noop')}" ${it.x ? `data-x="${esc(it.x)}"` : ''}`} ${it.k === active ? 'aria-current="page"' : ''}>${d === 0 ? ic(it.i || 'info') : ''}<span>${it.t}</span>${it.ext ? ic('ext', 'sm m3-niext') : ''}</button>`;
    return C.nav.map(n => {
      if (n.items) { const open = ui.sec[n.k] != null ? ui.sec[n.k] : n.items.some(x => x.k === active); return `<div class="m3-nsec"><button type="button" class="m3-ni d0 m3-nhead ${!open && n.items.some(x => x.k === active) ? 'on' : ''}" data-a="navsec" data-x="${n.k}" aria-expanded="${!!open}">${ic(n.i)}<span>${n.t}</span>${ic('chev', 'sm m3-chev ' + (open ? 'open' : ''))}</button>${open ? `<div class="m3-nitems">${n.items.map(x => item(x, 1)).join('')}</div>` : ''}</div>`; }
      if ('sep' in n) return n.sep ? `<div class="m3-nsep">${n.sep}</div>` : '<div class="m3-nfoot"></div>';
      return item(n, 0);
    }).join('') + `<div class="m3-nfoot">${item({ k: '_custom', t: 'Personnaliser la navigation', i: 'edit', a: 'noop' }, 0)}${C.showAll ? item({ k: '_all', t: 'Afficher tout', i: 'more', a: 'noop' }, 0) : ''}</div>`;
  }
  function headerHTML() {
    const n = ui.notifs.length; const q = ui.search.trim(); const sugg = q.length > 1 ? (C.search ? C.search(V, q) : []) : null;
    const others = Object.keys(CEN).filter(k => k !== cid);
    return `<header class="m3-top">
      <button type="button" class="m3-ib m3-waffle" data-a="waffle" aria-label="Lanceur d'applications" aria-expanded="${ui.menu === 'waffle'}">${ic('waffle')}</button>
      <div class="m3-brand"><span class="m3-brandt">${C.title}</span><span class="m3-simtag" title="Console simulée dans Uptime : aucune donnée réelle, aucune connexion à Microsoft.">Simulation</span></div>
      <div class="m3-gsearch">${ic('search')}<input type="search" data-k="__gsearch" value="${esc(ui.search)}" placeholder="${esc(C.searchPh || 'Rechercher')}" aria-label="${esc(C.searchPh || 'Rechercher')}" autocomplete="off" spellcheck="false">${sugg ? `<div class="m3-gsugg" role="listbox">${sugg.length ? sugg.map(s => `<button type="button" role="option" data-go="${esc(s.go)}">${ic(s.i || 'search')}<span><b>${esc(s.t)}</b><small>${esc(s.k)}</small></span></button>`).join('') : '<div class="m3-mut m3-gs-none">Aucun résultat.</div>'}</div>` : ''}</div>
      <div class="m3-topr">
        <button type="button" class="m3-ib m3-topi" data-a="notifs" aria-label="Notifications" aria-expanded="${ui.menu === 'notifs'}">${ic('bell')}${n ? `<span class="m3-badge">${Math.min(9, n)}</span>` : ''}</button>
        <button type="button" class="m3-ib m3-topi" data-a="noop" aria-label="Paramètres">${ic('gear')}</button>
        <button type="button" class="m3-ib m3-topi" data-a="noop" aria-label="Aide et support">${ic('help')}</button>
        <button type="button" class="m3-acct" data-a="acct" aria-label="Compte adm-quentin@${esc(X.DOMAIN)}" aria-expanded="${ui.menu === 'acct'}">${h.av('Quentin Lemaire', { cls: 'sm' })}</button>
      </div>
      ${ui.menu === 'waffle' ? `<div class="m3-pop m3-waffm" role="menu"><b>Centres d'administration</b>${Object.keys(CEN).map(k => `<button type="button" role="menuitem" class="${k === cid ? 'on' : ''}" data-a="switch" data-x="${k}">${ic(CEN[k].icon)}<span>${CEN[k].label}</span></button>`).join('')}<p class="m3-mut">Chaque centre s'ouvre dans son propre onglet de la barre des fenêtres.</p></div>` : ''}
      ${ui.menu === 'notifs' ? `<div class="m3-pop m3-notifs" role="dialog" aria-label="Notifications"><header><b>Notifications</b>${n ? h.link('Tout ignorer', null, { a: 'clearnotifs' }) : ''}</header>${n ? ui.notifs.map(t => `<div class="m3-notif ${t.kind}">${ic(t.kind === 'ok' ? 'ok' : t.kind === 'err' ? 'err' : 'info')}<div><b>${t.title}</b><p>${t.body || ''}</p><small>${ago(L, t.at)}</small></div></div>`).join('') : '<p class="m3-mut">Aucune nouvelle notification.</p>'}</div>` : ''}
      ${ui.menu === 'acct' ? `<div class="m3-pop m3-acctm" role="dialog" aria-label="Compte"><div class="m3-acctt"><span>AURORA</span>${h.link('Se déconnecter', null, { a: 'noop' })}</div><div class="m3-accti">${h.av('Quentin Lemaire', { cls: 'lg' })}<div><b>ADM Quentin Lemaire</b><small>adm-quentin@${esc(X.DOMAIN)}</small>${h.link('Afficher le compte', null, { a: 'noop' })}</div></div></div>` : ''}
    </header>`;
    void others;
  }
  function crumbsHTML(cr) { return cr && cr.length ? `<nav class="m3-crumbs" aria-label="Fil d'Ariane">${cr.map(([t, go], i) => (i ? ic('chevr', 'sm') : '') + (go ? `<a href="javascript:void 0" data-go="${esc(go)}">${esc(t)}</a>` : `<span aria-current="page">${esc(t)}</span>`)).join('')}</nav>` : ''; }
  function panelHTML() {
    const p = ui.panel; if (!p) return '';
    const f = K.panels[p.kind]; let d;
    try { d = f ? f(V, p.arg) : { title: 'Volet', body: '' }; } catch (e) { console.error(e); d = { title: 'Erreur', body: h.banner('err', esc(e.message)) }; }
    return `<div class="m3-scrim" data-a="closepanel"></div><aside class="m3-panel ${d.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(String(d.title).replace(/<[^>]+>/g, ''))}"><header class="m3-ph">${ui.panels.length ? `<button type="button" class="m3-ib" data-a="closepanel" aria-label="Retour">${ic('chevl')}</button>` : ''}${d.head || ''}<div class="m3-pht"><h2>${d.title}</h2>${d.sub ? `<p>${d.sub}</p>` : ''}</div><button type="button" class="m3-ib m3-pclose" data-a="closepanel" aria-label="Fermer">${ic('x')}</button></header>${d.tabs || ''}<div class="m3-pb" data-scroll="panel">${d.body}</div>${d.foot ? `<footer class="m3-pf">${d.foot}</footer>` : ''}</aside>`;
  }
  function dlgHTML() { const d = ui.dlg; if (!d) return ''; return `<div class="m3-scrim dlg"></div><div class="m3-dlg" role="alertdialog" aria-modal="true" aria-label="${esc(d.title)}"><h2>${d.title}</h2><div class="m3-dlgb">${d.body}</div><footer>${h.btn(d.okT || 'Confirmer', 'dlgok', { pri: true })}${h.btn(d.noT || 'Annuler', 'dlgno')}</footer></div>`; }
  function renderToasts() { const t = root.querySelector('.m3-toasts'); if (!t) return; t.innerHTML = ui.toasts.map(x => `<div class="m3-toast ${x.kind}" role="status">${ic(x.kind === 'ok' ? 'ok' : x.kind === 'err' ? 'err' : 'info')}<div><b>${x.title}</b>${x.body ? `<p>${x.body}</p>` : ''}</div><button type="button" class="m3-ib" data-a="toastx" data-x="${x.id}" aria-label="Fermer">${ic('x')}</button></div>`).join(''); }
  function render() {
    const ae = document.activeElement; let fk = null, fs = null, fe = null, fa = null;
    if (ae && root.contains(ae) && ae.dataset) { if (ae.dataset.k != null) { fk = ae.dataset.k + '|' + (ae.type === 'checkbox' || ae.type === 'radio' ? (ae.dataset.arr || ae.value) : ''); try { fs = ae.selectionStart; fe = ae.selectionEnd; } catch (e) { /* */ } } else if (ae.dataset.a || ae.dataset.go) fa = (ae.dataset.a || '') + '|' + (ae.dataset.x || '') + '|' + (ae.dataset.go || ''); }
    const sc = {}; root.querySelectorAll('[data-scroll]').forEach(n => { sc[n.dataset.scroll] = n.scrollTop; });
    const r = L.ui.r[cid]; const p = pageOf(r); const nk = C.navKey(r);
    const w = root.clientWidth || 1200; const navC = ui.navOpen == null ? w < 980 : !ui.navOpen;
    root.classList.toggle('navc', navC); root.classList.toggle('narrow', w < 700);
    root.innerHTML = `${headerHTML()}<div class="m3-body"><nav class="m3-nav" data-scroll="nav" aria-label="Navigation">${`<button type="button" class="m3-ni d0 m3-burger" data-a="burger" aria-label="Réduire ou développer la navigation">${ic('menu')}</button>`}${navHTML(nk)}</nav>
      <main class="m3-main" data-scroll="main">${crumbsHTML(p.crumbs)}<div class="m3-page ${p.cls || ''}">
        <div class="m3-phead">${p.icon ? `<span class="m3-picon">${ic(p.icon)}</span>` : ''}<div class="m3-ptitle"><h1>${p.title}</h1>${p.sub ? `<p>${p.sub}</p>` : ''}</div>${p.right || ''}</div>
        ${p.tabs || ''}${p.cmds || ''}<div class="m3-content">${p.body}</div></div></main></div>${panelHTML()}${dlgHTML()}<div class="m3-toasts" aria-live="polite"></div>`;
    renderToasts();
    root.querySelectorAll('[data-scroll]').forEach(n => { if (sc[n.dataset.scroll] != null) n.scrollTop = sc[n.dataset.scroll]; });
    if (fk) { const [k, v] = fk.split('|'); const cand = [...root.querySelectorAll('[data-k]')].find(n => n.dataset.k === k && (!v || (n.dataset.arr || n.value) === v)); if (cand) { cand.focus({ preventScroll: true }); try { if (fs != null && cand.setSelectionRange) cand.setSelectionRange(fs, fe); } catch (e) { /* */ } } }
    else if (fa) { const [a, x, go] = fa.split('|'); const cand = [...root.querySelectorAll('[data-a],[data-go]')].find(n => (n.dataset.a || '') === a && (n.dataset.x || '') === x && (n.dataset.go || '') === go); if (cand) cand.focus({ preventScroll: true }); }
    else if (ui.panel && !root.querySelector('.m3-panel').contains(document.activeElement)) { const f = root.querySelector('.m3-panel .m3-pclose'); if (f && ui._focusPanel !== ui.panel) { ui._focusPanel = ui.panel; f.focus({ preventScroll: true }); } }
  }
  V._render = render;
  const A = K.actions;
  const onClick = e => {
    const t = e.target.closest('[data-go],[data-a]');
    if (!t || !root.contains(t)) { if (ui.menu) { ui.menu = null; render(); } return; }
    if (t.disabled) return;
    if (t.tagName === 'INPUT' && t.dataset.a) { const f = A[t.dataset.a]; if (f) f(V, t.dataset.x, t, e); return; }
    if (t.matches('tr') && e.target.closest('[data-stop]')) return;
    if (t.dataset.go != null) { e.preventDefault(); V.go(t.dataset.go); return; }
    const f = A[t.dataset.a]; if (f) { e.preventDefault(); f(V, t.dataset.x, t, e); }
  };
  const onInput = e => {
    const t = e.target; if (!t.dataset || t.dataset.k == null) return;
    if (t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT') return;
    if (t.dataset.k === '__gsearch') { ui.search = t.value; ui.menu = null; render(); return; }
    V.dset(t.dataset.k, t.dataset.num != null ? +t.value : t.value);
    if (t.dataset.live != null) render();
  };
  let pdown = false, soonT = 0;
  const onPDown = () => { pdown = true; }, onPUp = () => { pdown = false; };
  const renderSoon = () => { clearTimeout(soonT); const go = () => { clearTimeout(soonT); soonT = setTimeout(() => { if (root.isConnected) render(); }, 0); }; if (pdown) G.addEventListener('pointerup', go, { once: true }); else go(); };
  const onChange = e => {
    const t = e.target; if (!t.dataset || t.dataset.k == null || t.dataset.k === '__gsearch') return;
    if (t.type === 'text' || t.type === 'search' || t.type === 'number' || t.type === 'datetime-local' || t.type === 'date' || t.tagName === 'TEXTAREA') { if (t.dataset.live == null) { V.dset(t.dataset.k, t.dataset.num != null ? +t.value : t.value); renderSoon(); } return; }
    let v;
    if (t.type === 'checkbox') { if (t.dataset.arr != null) { const cur = (V.dget(t.dataset.k) || []).slice(); const i = cur.indexOf(t.dataset.arr); if (t.checked && i < 0) cur.push(t.dataset.arr); if (!t.checked && i >= 0) cur.splice(i, 1); v = cur; } else v = t.checked; }
    else v = t.value;
    if (t.dataset.num != null) v = +v; if (v === 'true') v = true; else if (v === 'false') v = false;
    V.dset(t.dataset.k, v); const hook = A['change:' + t.dataset.k.split('.')[0]]; if (hook) hook(V, t.dataset.k, v);
    render();
  };
  const onKey = e => {
    if (e.key === 'Escape') { if (ui.dlg) { ui.dlg = null; render(); } else if (ui.panel) V.closePanel(); else if (ui.menu || ui.search) { ui.menu = null; ui.search = ''; render(); } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) { const f = A[e.target.dataset.enter]; if (f) { e.preventDefault(); f(V, e.target.dataset.x, e.target, e); } }
  };
  root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('change', onChange); root.addEventListener('keydown', onKey);
  G.addEventListener('pointerdown', onPDown, true); G.addEventListener('pointerup', onPUp, true);
  let ro = null; if (typeof ResizeObserver !== 'undefined') { let lw = 0; ro = new ResizeObserver(() => { const w = root.clientWidth; if ((lw < 980) !== (w < 980) || (lw < 700) !== (w < 700)) { lw = w; render(); } else lw = w; }); ro.observe(root); }
  render(); emitUrl();
  return {
    destroy() { clearTimeout(soonT); G.removeEventListener('pointerdown', onPDown, true); G.removeEventListener('pointerup', onPUp, true); if (ro) ro.disconnect(); el.innerHTML = ''; },
    go(route) { const s = String(route || ''); const i = s.indexOf('|'); if (i < 0) { V.go(s || C.home); return; } if (s.slice(0, i) === cid) V.go(s.slice(i + 1)); else render(); },
    refresh() { render(); },
  };
}
K.mount = mountCenter;

// ===================================================================== actions communes
Object.assign(K.actions, {
  noop: V => V.toast('Non disponible dans la simulation', 'Cette commande existe dans le vrai centre d\'administration mais n\'est pas reproduite ici.', 'info'),
  burger: V => { V.ui.navOpen = V.root.classList.contains('navc'); V.render(); },
  navsec: (V, k) => { const it = V.C.nav.find(n => n.k === k); const cur = V.ui.sec[k] != null ? V.ui.sec[k] : !!(it && it.items.some(x => x.k === V.C.navKey(V.route()))); V.ui.sec[k] = !cur; V.render(); },
  waffle: V => { V.ui.menu = V.ui.menu === 'waffle' ? null : 'waffle'; V.render(); },
  notifs: V => { V.ui.menu = V.ui.menu === 'notifs' ? null : 'notifs'; V.render(); },
  acct: V => { V.ui.menu = V.ui.menu === 'acct' ? null : 'acct'; V.render(); },
  clearnotifs: V => { V.ui.notifs = []; V.ui.menu = null; V.render(); },
  switch: (V, k) => { V.ui.menu = null; if (k === V.cid) { V.go(V.C.home); return; } const on = (V.L.consoles || []).includes(k); V.toast(CEN[k].label, on ? 'Il est ouvert dans son propre onglet : clique sur son nom dans la barre des fenêtres, à côté du terminal.' : 'Ce centre d\'administration n\'est pas utile pour cette mission.', 'info'); V.render(); },
  closepanel: V => V.closePanel(),
  toastx: (V, id) => { V.ui.toasts = V.ui.toasts.filter(t => t.id !== id); V.render(); },
  tab: (V, x) => { const i = x.indexOf(':'); V.dset('_tab.' + x.slice(0, i), x.slice(i + 1)); V.render(); },
  setk: (V, x) => { const i = x.indexOf('='); let v = x.slice(i + 1); if (v === 'true') v = true; else if (v === 'false') v = false; V.dset(x.slice(0, i), v); V.render(); },
  selall: (V, key, el) => { const set = V.ui.sel[key] = V.ui.sel[key] || new Set(); const rows = V.ui._rows[key] || []; if (el.checked) rows.forEach(id => set.add(id)); else set.clear(); V.render(); },
  selone: (V, x, el) => { const i = x.indexOf('|'); const key = x.slice(0, i), id = x.slice(i + 1); const set = V.ui.sel[key] = V.ui.sel[key] || new Set(); if (el.checked) set.add(id); else set.delete(id); V.render(); },
  sort: (V, i) => { const key = V.ui._sortKey; const s = V.ui.sort[key]; V.ui.sort[key] = s && s.i === +i ? { i: +i, d: -s.d } : { i: +i, d: 1 }; V.render(); },
  more: (V, k) => { V.ui.lim[k] = (V.ui.lim[k] || 100) + 100; V.render(); },
  dlgok: V => { const d = V.ui.dlg; V.ui.dlg = null; if (d && d.ok) d.ok(V); V.render(); },
  dlgno: V => { V.ui.dlg = null; V.render(); },
  copy: (V, x) => { try { navigator.clipboard && navigator.clipboard.writeText(x); } catch (e) { /* */ } V.toast('Copié dans le Presse-papiers', esc(x), 'ok'); },
});
// sélecteur de personnes (volet empilé) : arg = { title, key (chemin brouillon, tableau d'ids), multi, what: 'users'|'members'|'mailboxes'|'groups', filter(u), done }
K.panels.picker = (V, o) => {
  const L = V.L; const q = norm(V.dget('_pick.q') || ''); const cur = new Set(V.dget(o.key) || []);
  let list = [];
  if (o.what === 'groups') list = L.groups.map(g => ({ id: g.id, t: g.name, s: g.mail || (g.type === 'security' ? 'Groupe de sécurité' : ''), grp: true }));
  else if (o.what === 'mailboxes') list = X.mbxList(L).filter(m => !m.soft && m.type === 'UserMailbox').map(m => ({ id: m.smtp, t: m.name, s: m.smtp, dept: (X.mbxUser(L, m) || {}).dept }));
  else list = L.users.filter(u => !u.tech && (o.filter ? o.filter(u) : u.type === 'Member')).map(u => ({ id: o.byUpn ? u.upn : u.id, t: u.name, s: u.type === 'Guest' ? u.mail : u.upn, dept: u.dept }));
  const shown = list.filter(x => !q || norm(x.t).includes(q) || norm(x.s).includes(q) || norm(x.dept || '').includes(q));
  const rows = shown.slice(0, 50).map(x => `<label class="m3-pick ${cur.has(x.id) ? 'on' : ''}"><input type="${o.multi === false ? 'radio' : 'checkbox'}" name="m3pick" data-a="pickt" data-x="${esc(x.id)}" ${cur.has(x.id) ? 'checked' : ''}>${x.grp ? `<span class="m3-av grp">${ic('users')}</span>` : h.av(x.t)}<span class="m3-pickt"><b>${esc(x.t)}</b><small>${esc(x.s)}${x.dept ? ' · ' + esc(x.dept) : ''}</small></span></label>`).join('');
  return { title: o.title || 'Sélectionner', sub: o.sub || '', wide: false,
    body: `${h.search('_pick.q', V.dget('_pick.q'), o.ph || 'Rechercher par nom, adresse ou service')}<div class="m3-mut m3-pickc">${shown.length} résultat${shown.length > 1 ? 's' : ''}${shown.length > 50 ? ' (50 premiers : affine la recherche)' : ''}</div><div class="m3-picklist">${rows || '<p class="m3-mut">Aucun résultat.</p>'}</div>${cur.size ? `<div class="m3-picksel"><b>Sélection (${cur.size})</b><div>${[...cur].map(id => h.chip(esc((list.find(x => x.id === id) || { t: id }).t), 'pickt', id)).join('')}</div></div>` : ''}`,
    foot: h.btn(o.okT || 'Ajouter', 'pickdone', { pri: true, dis: !cur.size && !o.allowEmpty }) + h.btn('Annuler', 'closepanel') };
};
K.actions.pickt = (V, id) => { const o = V.ui.panel.arg; const cur = (V.dget(o.key) || []).slice(); const i = cur.indexOf(id); if (o.multi === false) V.dset(o.key, i >= 0 ? [] : [id]); else { if (i >= 0) cur.splice(i, 1); else cur.push(id); V.dset(o.key, cur); } V.render(); };
K.actions.pickdone = V => { const o = V.ui.panel.arg; V.dset('_pick.q', ''); V.closePanel(); if (o.done && K.actions[o.done]) K.actions[o.done](V, o.doneX); };
K.pick = (V, o) => { V.dset('_pick.q', ''); if (!o.keep) V.dset(o.key, []); V.open('picker', o, { stack: !!V.ui.panel }); };

// ===================================================================== Centre d'administration Microsoft 365
const skuName = id => (X.SKUS.find(s => s.id === id) || { name: id }).name;
const licText = (L, u, ls) => { const a = X.userLic(L, u, ls).filter(x => x.state === 'Active'); return a.length ? a.map(x => skuName(x.sku)).join(', ') : 'Sans licence'; };
CEN.admin = {
  label: 'Centre d\'administration Microsoft 365', title: 'Centre d\'administration Microsoft 365', host: 'admin.microsoft.com', icon: 'apps', home: 'home', searchPh: 'Rechercher', showAll: true,
  url: r => '/Adminportal/Home#/' + ({ home: 'homepage', users: 'users', guests: 'users/guests', groups: 'groups', roles: 'rbac/directory', licenses: 'licenses', products: 'subscriptions', domains: 'Domains', org: 'Settings/Services', backup: 'Settings/enhancedRestore', health: 'servicehealth', svc: 'servicehealth', msgc: 'MessageCenter', reports: 'reportsUsage' }[r.split('/')[0]] || r.split('/')[0]) + (r.split('/')[1] ? '/' + r.split('/').slice(1).join('/') : ''),
  open: { },
  nav: [
    { k: 'home', t: 'Accueil', i: 'home', go: 'home' },
    { k: 'users_s', t: 'Utilisateurs', i: 'user', items: [{ k: 'users', t: 'Utilisateurs actifs', go: 'users' }, { k: 'contacts', t: 'Contacts', a: 'noop' }, { k: 'guests', t: 'Utilisateurs invités', go: 'guests' }, { k: 'deleted', t: 'Utilisateurs supprimés', a: 'noop' }] },
    { k: 'teams_s', t: 'Équipes et groupes', i: 'users', items: [{ k: 'groups', t: 'Équipes et groupes actifs', go: 'groups' }, { k: 'gdel', t: 'Groupes supprimés', a: 'noop' }, { k: 'res', t: 'Ressources partagées', a: 'noop' }] },
    { k: 'roles_s', t: 'Rôles', i: 'role', items: [{ k: 'roles', t: 'Attributions de rôles', go: 'roles' }, { k: 'admu', t: 'Unités administratives', a: 'noop' }] },
    { k: 'bill_s', t: 'Facturation', i: 'card', items: [{ k: 'products', t: 'Vos produits', go: 'products' }, { k: 'licenses', t: 'Licences', go: 'licenses' }, { k: 'bills', t: 'Factures et paiements', a: 'noop' }, { k: 'accounts', t: 'Comptes de facturation', a: 'noop' }] },
    { k: 'set_s', t: 'Paramètres', i: 'gear', items: [{ k: 'domains', t: 'Domaines', go: 'domains' }, { k: 'org', t: 'Paramètres de l\'organisation', go: 'org' }, { k: 'backup', t: 'Microsoft 365 Backup', go: 'backup' }, { k: 'intapps', t: 'Applications intégrées', a: 'noop' }] },
    { k: 'rep_s', t: 'Rapports', i: 'chart', items: [{ k: 'reports', t: 'Utilisation', go: 'reports' }] },
    { k: 'health_s', t: 'Santé', i: 'heart', items: [{ k: 'health', t: 'Tableau de bord de santé', go: 'health' }, { k: 'svc', t: 'État du service', go: 'svc' }, { k: 'msgc', t: 'Centre de messages', go: 'msgc' }] },
    { sep: 'Centres d\'administration' },
    { k: 'c_exo', t: 'Exchange', i: 'exchange', a: 'switch', x: 'exo', ext: true }, { k: 'c_spo', t: 'SharePoint', i: 'sites', a: 'switch', x: 'spo', ext: true }, { k: 'c_teams', t: 'Teams', i: 'teams', a: 'switch', x: 'teams', ext: true }, { k: 'c_pv', t: 'Conformité (Purview)', i: 'policy', a: 'switch', x: 'purview', ext: true },
  ],
  navKey: r => ({ user: 'users', group: 'groups', license: 'licenses' })[r.split('/')[0]] || r.split('/')[0],
  search: (V, q) => { const L = V.L, n = norm(q), out = []; for (const [t, go] of [['Utilisateurs actifs', 'users'], ['Licences', 'licenses'], ['Équipes et groupes actifs', 'groups'], ['Microsoft 365 Backup', 'backup'], ['État du service', 'svc'], ['Attributions de rôles', 'roles'], ['Domaines', 'domains']]) if (norm(t).includes(n)) out.push({ t, go, k: 'Page', i: 'apps' }); for (const u of L.users) { if (out.length > 9) break; if (!u.tech && (norm(u.name).includes(n) || norm(u.upn).includes(n))) out.push({ t: u.name, go: 'user/' + u.id, k: u.upn, i: 'user' }); } return out; },
};
const AP = (name, f) => { K.pages['admin:' + name] = f; };
const adminCrumbs = (...c) => [['Accueil', 'home']].concat(c);
AP('home', V => {
  const L = V.L; const ls = X.licState(L); const e3 = X.SKUS[0]; const free = (L.prepaid[e3.id] || 0) - X.consumed(L, e3.id, ls);
  const issues = L.health.issues.filter(i => i.status !== 'serviceRestored'); const errs = X.licErrors(L, ls);
  return { title: 'Accueil', crumbs: [], sub: 'Aurora · ' + X.DOMAIN, cls: 'm3-home',
    body: `${errs.length ? h.banner('warn', `<b>${errs.length} utilisateur${errs.length > 1 ? 's' : ''}</b> n'${errs.length > 1 ? 'ont' : 'a'} pas reçu la licence attribuée à leur groupe (licences insuffisantes ou conflit).`, { act: h.link('Afficher les licences', 'licenses') }) : ''}
      <div class="m3-grid">
      ${h.card('Utilisateur', `<div class="m3-hstat">${ic('user', 'lg')}<div><b>${L.users.filter(u => u.type === 'Member' && !u.tech).length}</b><span>utilisateurs actifs</span></div></div><ul class="m3-hlinks"><li>${h.link('Ajouter un utilisateur', null, { a: 'noop' })}</li><li>${h.link('Réinitialiser le mot de passe', null, { a: 'noop' })}</li><li>${h.link('Afficher tous les utilisateurs', 'users')}</li></ul>`, { icon: 'user' })}
      ${h.card('Facturation', `<div class="m3-hstat">${ic('card', 'lg')}<div><b class="${free <= 0 ? 'm3-red' : ''}">${free}</b><span>licence${free > 1 ? 's' : ''} Microsoft 365 E3 disponible${free > 1 ? 's' : ''}</span></div></div><ul class="m3-hlinks"><li>${h.link('Licences', 'licenses')}</li><li>${h.link('Vos produits', 'products')}</li></ul>`, { icon: 'card' })}
      ${h.card('Intégrité du service', issues.length ? `<p>${ic('warn', 'c-warn')} <b>${issues.length} incident${issues.length > 1 ? 's' : ''}</b> en cours</p><ul class="m3-hlist">${issues.map(i => `<li>${esc(i.service)} — ${esc(i.title)}</li>`).join('')}</ul>${h.link('Afficher l\'état du service', 'svc')}` : `<p>${ic('ok', 'c-ok')} Tous les services sont sains.</p>`, { icon: 'heart' })}
      ${h.card('Centre de messages', `<ul class="m3-hlist">${L.health.messages.slice(0, 3).map(m => `<li><b>${esc(m.id)}</b> ${esc(m.title)}</li>`).join('')}</ul>${h.link('Afficher le Centre de messages', 'msgc')}`, { icon: 'mail' })}
      ${h.card('Microsoft 365 Backup', L.backup.policies.length ? `<p>${ic('ok', 'c-ok')} ${L.backup.policies.length} stratégie${L.backup.policies.length > 1 ? 's' : ''} de protection active${L.backup.policies.length > 1 ? 's' : ''}.</p>${h.link('Gérer', 'backup')}` : `<p>Aucune stratégie de protection. La facturation à l'utilisation est configurée.</p>${h.link('Configurer Microsoft 365 Backup', 'backup')}`, { icon: 'backup' })}
      ${h.card('Équipes et groupes', `<div class="m3-hstat">${ic('users', 'lg')}<div><b>${L.groups.length}</b><span>groupes</span></div></div>${h.link('Équipes et groupes actifs', 'groups')}`, { icon: 'users' })}
      </div>` };
});
// ---------- utilisateurs actifs
const userCols = (V, ls) => [
  { t: 'Nom d\'affichage', r: u => `<span class="m3-namecell">${h.av(u.name)}<span class="m3-link">${esc(u.name)}</span>${!u.enabled ? `<span class="m3-tag off">Connexion bloquée</span>` : ''}</span>`, sort: u => norm(u.name) },
  { t: 'Nom d\'utilisateur', r: u => esc(u.upn), sort: u => u.upn },
  { t: 'Licences', r: u => { const e = X.userLic(V.L, u, ls).some(a => a.state === 'Error'); return (e ? h.st('err', 'Erreur de licence') + ' ' : '') + esc(licText(V.L, u, ls)); }, sort: u => licText(V.L, u, ls) },
];
AP('users', V => {
  const L = V.L; const ls = X.licState(L); const q = norm(V.dget('uq') || ''); const flt = V.dget('ufilt') || 'all';
  let rows = L.users.filter(u => u.type === 'Member' && !u.tech);
  if (flt === 'lic') rows = rows.filter(u => X.userLic(L, u, ls).some(a => a.state === 'Active')); if (flt === 'unlic') rows = rows.filter(u => !X.userLic(L, u, ls).some(a => a.state === 'Active')); if (flt === 'blocked') rows = rows.filter(u => !u.enabled); if (flt === 'admins') rows = rows.filter(u => u.roles.length); if (flt === 'err') rows = rows.filter(u => X.userLic(L, u, ls).some(a => a.state === 'Error'));
  if (q) rows = rows.filter(u => norm(u.name).includes(q) || norm(u.upn).includes(q));
  const cols = userCols(V, ls); rows = K.sortRows(V, 'users', rows, cols);
  return { title: 'Utilisateurs actifs', crumbs: adminCrumbs(['Utilisateurs actifs']), icon: 'user',
    cmds: h.cmd([{ t: 'Ajouter un utilisateur', i: 'plus', a: 'noop' }, { t: 'Modèles d\'utilisateur', i: 'user', a: 'noop' }, { t: 'Ajouter plusieurs utilisateurs', i: 'users', a: 'noop' }, { t: 'Authentification multifacteur', i: 'key', a: 'noop' }, { t: 'Supprimer un utilisateur', i: 'trash', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Exporter les utilisateurs', i: 'download', a: 'noop' }, { right: `${h.sel('ufilt', flt, [['all', 'Tous les utilisateurs'], ['lic', 'Utilisateurs sous licence'], ['unlic', 'Utilisateurs sans licence'], ['blocked', 'Connexion bloquée'], ['admins', 'Administrateurs'], ['err', 'Erreurs de licence']], { aria: 'Filtrer' })}${h.search('uq', V.dget('uq'), 'Rechercher des utilisateurs actifs')}` }]),
    body: `${h.count(rows.length, 'élément' + (rows.length > 1 ? 's' : ''))}${h.table(Object.assign({ cols, rows, sel: K.sel(V, 'users', rows), rowA: 'openuser', limit: V.ui.lim.users || 100, moreKey: 'users' }, K.sortA(V, 'users')))}` };
});
AP('guests', V => { const L = V.L; const rows = L.users.filter(u => u.type === 'Guest'); return { title: 'Utilisateurs invités', crumbs: adminCrumbs(['Utilisateurs invités']), icon: 'guest', cmds: h.cmd([{ t: 'Supprimer un utilisateur', i: 'trash', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: `${h.banner('info', 'Les invités se gèrent aussi dans le Centre d\'administration Microsoft Entra (cours Entra ID). Leur accès aux sites SharePoint dépend des paramètres de partage externe.')}${h.table({ cols: [{ t: 'Nom d\'affichage', r: u => `<span class="m3-namecell">${h.av(u.name)}${esc(u.name)}</span>` }, { t: 'Adresse e-mail', r: u => esc(u.mail) }, { t: 'Société', r: u => esc(u.company) }, { t: 'Dernière connexion', r: u => ago(L, u.lastSignIn) }], rows })}` }; });
K.actions.refresh = V => { V.toast('Actualisé', '', 'ok'); V.render(); };
K.actions.openuser = (V, id) => V.open('user', id);
const UTAB = (V) => K.tab(V, 'user', 'account');
K.panels.user = (V, id) => {
  const L = V.L; const u = L.users.find(x => x.id === id); if (!u) return { title: 'Utilisateur introuvable', body: '' };
  const ls = X.licState(L); const tab = UTAB(V); const m = u.mbx ? X.mbx(L, u.upn) : null;
  const tabs = h.tabs([['account', 'Compte'], ['devices', 'Appareils'], ['lic', 'Licences et applications'], ['mail', 'Courrier'], ['od', 'OneDrive']], tab, 'tab', 'user:');
  let body = '';
  if (tab === 'account') {
    body = `${h.kv([['Nom d\'utilisateur et e-mail', esc(u.upn)], ['Alias', esc(u.upn.split('@')[0])], ['Groupes', esc(L.groups.filter(g => X.isMember(L, g, u.id)).map(g => g.name).slice(0, 6).join(', ')) || 'Aucun'], ['Rôles', u.roles.length ? esc(u.roles.map(X.roleFr).join(', ')) : 'Utilisateur (pas d\'accès au Centre d\'administration)'], ['', h.link('Gérer les rôles', null, { a: 'roleopen', x: u.id })], ['Responsable', '—'], ['Informations de contact', `${esc(u.name)}<br>${esc(u.job || '')}${u.dept ? ' · ' + esc(u.dept) : ''}`], ['Source', u.src === 'ad' ? 'Synchronisé depuis Active Directory local' : 'Créé dans le cloud'], ['Déconnexion', `<span class="m3-mut">Déconnecte l'utilisateur de toutes les sessions Microsoft 365 sur tous les appareils. Cela peut prendre jusqu'à 15 minutes.</span><br>${h.link('Se déconnecter de toutes les sessions', null, { a: 'usignout', x: u.id })}${u.revokedAt >= T0 ? '<br>' + h.st('ok', 'Sessions révoquées ' + ago(L, u.revokedAt)) : ''}`], ['Dernière connexion', ago(L, u.lastSignIn)]])}`;
  } else if (tab === 'devices') body = h.empty('Aucun appareil', 'Les appareils gérés se pilotent dans Intune (cours « Postes modernes avec Intune »).');
  else if (tab === 'lic') {
    const loc = V.dget('lic.' + u.id + '.ul'); const ul = loc != null ? loc : (u.ul || '');
    const st = X.userLic(L, u, ls);
    body = `${st.some(a => a.state === 'Error') ? h.banner('err', 'Une licence attribuée par groupe n\'a pas pu être appliquée : ' + esc(st.filter(a => a.state === 'Error').map(a => skuName(a.sku) + ' (' + (a.err === 'CountViolation' ? 'licences insuffisantes' : a.err) + ')').join(', '))) : ''}
      ${h.field('Sélectionner un emplacement', h.sel('lic.' + u.id + '.ul', ul, [['', '—'], ['FR', 'France'], ['BE', 'Belgique'], ['CH', 'Suisse'], ['ES', 'Espagne'], ['DE', 'Allemagne']], { aria: 'Emplacement d\'utilisation' }), { req: true, help: 'L\'emplacement d\'utilisation détermine les services disponibles. Il est obligatoire pour attribuer une licence directement.' })}
      ${h.sect('Licences (' + st.filter(a => a.state === 'Active').length + ')')}
      ${X.SKUS.map(s => { const a = st.find(x => x.sku === s.id); const direct = u.direct.some(d => d.sku === s.id); const viaG = a && a.via.filter(v => v !== 'direct'); const key = 'lic.' + u.id + '.sku.' + s.id; const want = V.dget(key); const on = want != null ? want : direct; const free = (L.prepaid[s.id] || 0) - X.consumed(L, s.id, ls); return `<div class="m3-licrow">${h.chk(key, on, `<b>${esc(s.name)}</b> <span class="m3-mut">${free} sur ${L.prepaid[s.id] || 0} licences disponibles</span>`)}${viaG && viaG.length ? `<div class="m3-licvia">${ic('users', 'sm')} Hérité de : ${esc(viaG.map(g => (L.groups.find(x => x.id === g) || {}).name).join(', '))}</div>` : ''}</div>`; }).join('')}`;
  } else if (tab === 'mail') {
    if (!m) body = h.empty('Aucune boîte aux lettres', 'Cet utilisateur n\'a pas de licence Exchange Online, ou sa boîte n\'est pas encore créée.');
    else body = `${m.soft ? h.banner('err', 'Boîte aux lettres déconnectée : la licence Exchange a été retirée. Elle sera supprimée définitivement 30 jours après le retrait.') : ''}${h.kv([['Type', m.type === 'SharedMailbox' ? 'Boîte aux lettres partagée' : 'Boîte aux lettres utilisateur'], ['Utilisation', `${m.sizeGB.toFixed(2).replace('.', ',')} Go`], ['Autorisations de boîte aux lettres', `Lire et gérer (${m.full.length}) · Envoyer en tant que (${m.sendAs.length}) · Envoyer de la part de (${m.sobo.length})<br><span class="m3-mut">Gérer dans le Centre d'administration Exchange.</span>`], ['Transfert de courrier', m.fwdSmtp ? `<span class="m3-red">Tous les e-mails sont transférés vers ${esc(m.fwdSmtp)}</span>` : 'Aucun'], ['Conversion', m.type === 'UserMailbox' ? h.link('Convertir en boîte aux lettres partagée', null, { a: 'uconvert', x: u.id }) : 'Boîte aux lettres partagée']])}`;
  } else if (tab === 'od') {
    const od = X.site(L, X.odUrl(u.upn));
    body = od ? `${h.kv([['Stockage utilisé', `${gb(od.usedMB)} Go sur ${gb(od.quotaMB)} Go`], ['Partage externe', esc(X.SHARING_FR[od.sharing])], ['Administrateurs du OneDrive', od.admins.length ? esc(od.admins.join(', ')) : 'Aucun en plus du propriétaire']])}${h.sect('Accès aux fichiers', 'Donne à un autre utilisateur (en général le responsable) un accès administrateur au OneDrive, par exemple après un départ.')}${h.btn('Accorder l\'accès à un autre utilisateur', 'odgrant', { x: u.id, icon: 'user' })}` : h.empty('OneDrive non approvisionné', 'Le OneDrive est créé à la première connexion de l\'utilisateur.');
  }
  const head = `<div class="m3-uhead">${h.av(u.name, { cls: 'xl' })}<div><h2>${esc(u.name)}</h2><p>${esc(u.upn)}</p><div class="m3-uacts">${h.link(u.enabled ? 'Bloquer la connexion' : 'Débloquer la connexion', null, { a: 'ublock', x: u.id })}${h.link('Réinitialiser le mot de passe', null, { a: 'noop' })}${h.link('Supprimer l\'utilisateur', null, { a: 'noop' })}</div></div></div>`;
  const foot = tab === 'lic' ? h.btn('Enregistrer les modifications', 'usavelic', { pri: true, x: u.id }) + h.btn('Annuler', 'closepanel') : '';
  return { title: esc(u.name), sub: '', head, tabs, body, foot, wide: true };
};
K.actions.ublock = (V, id) => { const u = V.L.users.find(x => x.id === id); if (u.src === 'ad') { V.toast('Modification impossible', 'Cet utilisateur est synchronisé depuis l\'Active Directory local : bloque-le dans l\'AD (Utilisateurs et ordinateurs Active Directory).', 'err'); return; } V.try(() => X.blockUser(V.L, id, u.enabled), u.enabled ? 'Connexion bloquée' : 'Connexion débloquée', esc(u.name)); V.render(); };
K.actions.usignout = (V, id) => { V.try(() => X.revoke(V.L, id), 'Déconnexion lancée', 'L\'utilisateur sera déconnecté de toutes les sessions dans les 15 minutes.'); V.render(); };
K.actions.uconvert = (V, id) => { const u = V.L.users.find(x => x.id === id); V.dialog({ title: 'Convertir en boîte aux lettres partagée ?', body: `<p>La boîte de <b>${esc(u.name)}</b> deviendra une boîte partagée. Une boîte partagée de moins de 50 Go n'a pas besoin de licence : tu pourras retirer la licence <b>après</b> la conversion.</p>`, okT: 'Convertir', ok: V2 => { V2.try(() => X.setMbx(V2.L, u.upn, { type: 'Shared' }), 'Conversion terminée', esc(u.name)); } }); };
K.actions.usavelic = (V, id) => {
  const L = V.L; const u = L.users.find(x => x.id === id); const ul = V.dget('lic.' + id + '.ul');
  const add = [], rem = [];
  for (const s of X.SKUS) { const want = V.dget('lic.' + id + '.sku.' + s.id); if (want == null) continue; const has = u.direct.some(d => d.sku === s.id); if (want && !has) add.push({ sku: s.id, dis: [] }); if (!want && has) rem.push(s.id); }
  const ok = V.try(() => { if (ul != null && ul !== (u.ul || '')) X.setUser(L, id, { ul }); if (add.length || rem.length) X.assignUser(L, u, add, rem); }, 'Licences mises à jour', esc(u.name));
  if (ok) { V.dset('lic.' + id, undefined); V.render(); }
};
K.actions.roleopen = (V, id) => V.open('roles', id, { stack: true });
K.panels.roles = (V, id) => {
  const L = V.L; const u = L.users.find(x => x.id === id); const key = 'roles.' + id; let cur = V.dget(key); if (!cur) { cur = u.roles.slice(); V.dset(key, cur); }
  const mode = V.dget(key + '_m') || (cur.length ? 'admin' : 'user');
  return { title: 'Gérer les rôles d\'administrateur', sub: esc(u.name), body: `${h.rad(key + '_m', mode, [['user', 'Utilisateur (pas d\'accès au Centre d\'administration)'], ['admin', 'Accès au Centre d\'administration', 'Les rôles choisis donnent des droits sur l\'ensemble du locataire : applique le moindre privilège.']])}${mode === 'admin' ? `<div class="m3-rolelist">${X.ROLES.map(([en, fr]) => `<div>${h.chk(key, cur.includes(en), esc(fr), { arr: en })}</div>`).join('')}</div>` : ''}`, foot: h.btn('Enregistrer les modifications', 'rolesave', { pri: true, x: id }) + h.btn('Annuler', 'closepanel') };
};
K.actions.rolesave = (V, id) => { const L = V.L; const u = L.users.find(x => x.id === id); const key = 'roles.' + id; const mode = V.dget(key + '_m') || (u.roles.length ? 'admin' : 'user'); const want = mode === 'user' ? [] : (V.dget(key) || []); V.try(() => { for (const r of u.roles.slice()) if (!want.includes(r)) X.addRole(L, u.upn, r, false); for (const r of want) if (!u.roles.includes(r)) X.addRole(L, u.upn, r, true); }, 'Rôles mis à jour', esc(u.name)); V.dset(key, undefined); V.dset(key + '_m', undefined); V.closePanel(); };
K.actions.odgrant = (V, id) => K.pick(V, { title: 'Accorder l\'accès aux fichiers OneDrive', key: '_odg', multi: false, byUpn: true, okT: 'Accorder l\'accès', done: 'odgrantdo', doneX: id });
K.actions.odgrantdo = (V, id) => { const L = V.L; const u = L.users.find(x => x.id === id); const who = (V.dget('_odg') || [])[0]; if (!who) return; V.try(() => X.siteAdmin(L, X.odUrl(u.upn), who, true), 'Accès accordé', `${esc(who)} est administrateur du OneDrive de ${esc(u.name)}.`); V.render(); };
// ---------- équipes et groupes
const gType = g => ({ m365: 'Microsoft 365', security: 'Sécurité', distribution: 'Liste de distribution' })[g.type];
AP('groups', V => {
  const L = V.L; const tab = K.tab(V, 'grp', 'm365'); const q = norm(V.dget('gq') || '');
  let rows = L.groups.filter(g => tab === 'all' || (tab === 'm365' ? g.type === 'm365' : tab === 'dl' ? g.type === 'distribution' : g.type === 'security'));
  if (q) rows = rows.filter(g => norm(g.name).includes(q) || norm(g.mail).includes(q));
  const cols = [{ t: 'Nom', r: g => `<span class="m3-link">${esc(g.name)}</span>${!g.owners.length && g.type === 'm365' ? ' <span class="m3-tag warn">Sans propriétaire</span>' : ''}`, sort: g => norm(g.name) }, { t: 'E-mail', r: g => esc(g.mail || '') }, { t: 'Synchronisé depuis le local', r: g => g.src === 'ad' ? ic('check', 'c-ok') : '' }, { t: 'Teams', r: g => g.team ? ic('teams', 'c-teams') : '' }, { t: 'Confidentialité', r: g => g.type === 'm365' ? (g.vis === 'Private' ? 'Privé' : 'Public') : '' }, { t: 'Date de création', r: g => fday(g.created), sort: g => g.created }];
  rows = K.sortRows(V, 'groups', rows, cols);
  return { title: 'Équipes et groupes actifs', crumbs: adminCrumbs(['Équipes et groupes actifs']), icon: 'users',
    tabs: h.tabs([['m365', 'Équipes et groupes Microsoft 365'], ['dl', 'Listes de distribution'], ['sec', 'Groupes de sécurité']], tab, 'tab', 'grp:'),
    cmds: h.cmd([{ t: 'Ajouter un groupe Microsoft 365', i: 'plus', a: 'noop' }, { t: 'Exporter', i: 'download', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, { right: h.search('gq', V.dget('gq'), 'Rechercher dans tous les groupes') }]),
    body: `${h.count(rows.length, 'groupe' + (rows.length > 1 ? 's' : ''))}${h.table(Object.assign({ cols, rows, rowA: 'opengroup' }, K.sortA(V, 'groups')))}` };
});
K.actions.opengroup = (V, id) => V.open('group', id);
K.panels.group = (V, id) => {
  const L = V.L; const g = L.groups.find(x => x.id === id); const tab = K.tab(V, 'g', 'gen');
  const owners = g.owners.map(o => L.users.find(u => u.id === o)).filter(Boolean); const mem = X.members(L, g);
  let body = '';
  if (tab === 'gen') body = h.kv([['Nom', esc(g.name)], ['Description', esc(g.desc)], ['Type', gType(g) + (g.dyn ? ' (appartenance dynamique)' : '')], ['Adresse e-mail', esc(g.mail || '—')], ['Règle d\'appartenance', g.rule ? `<code>${esc(g.rule)}</code>` : null], ['Licences attribuées', (g.lic || []).length ? esc(g.lic.map(a => skuName(a.sku)).join(', ')) : 'Aucune'], ['Créé le', fday(g.created)], ['Dernier renouvellement', g.type === 'm365' ? fday(g.renewed) : null], ['Expiration', g.type === 'm365' ? (L.lifecycle ? fday(g.renewed + L.lifecycle.days * D) : 'Aucune stratégie d\'expiration') : null]]);
  else if (tab === 'mem') body = `${h.sect(`Propriétaires (${owners.length})`)}${!owners.length && g.type === 'm365' ? h.banner('warn', 'Ce groupe n\'a pas de propriétaire : personne ne recevra les avis d\'expiration ni ne gérera ses membres.') : ''}<ul class="m3-plist">${owners.map(u => `<li>${h.av(u.name, { cls: 'sm' })}<span>${esc(u.name)}<small>${esc(u.upn)}</small></span></li>`).join('')}</ul>${g.src === 'ad' ? h.banner('info', 'Groupe synchronisé : gère-le dans l\'Active Directory local.') : h.btn('Ajouter des propriétaires', 'gaddowner', { x: g.id, icon: 'plus' })}${h.sect(`Membres (${mem.length})`)}${g.dyn ? h.banner('info', 'Appartenance dynamique : les membres sont calculés par la règle.') : ''}<ul class="m3-plist">${mem.slice(0, 30).map(i => L.users.find(u => u.id === i)).filter(Boolean).map(u => `<li>${h.av(u.name, { cls: 'sm' })}<span>${esc(u.name)}<small>${esc(u.upn)}</small></span></li>`).join('')}</ul>${mem.length > 30 ? `<p class="m3-mut">… et ${mem.length - 30} autres.</p>` : ''}`;
  else if (tab === 'set') body = h.kv([['Confidentialité', g.type === 'm365' ? (g.vis === 'Private' ? 'Privé : seuls les membres voient le contenu' : 'Public') : '—'], ['Envoyer des copies des conversations et événements aux membres', 'Non'], ['Autoriser les expéditeurs externes à envoyer des e-mails à ce groupe', 'Non'], ['Masquer dans la liste d\'adresses globale', g.hidden ? 'Oui' : 'Non']]);
  else body = g.team ? h.kv([['Équipe Microsoft Teams', 'Oui'], ['Gérer', 'Centre d\'administration Teams &gt; Gérer les équipes']]) : h.empty('Pas d\'équipe', 'Ce groupe n\'est pas associé à une équipe Microsoft Teams.');
  return { title: esc(g.name), sub: gType(g) + (g.mail ? ' · ' + esc(g.mail) : ''), tabs: h.tabs([['gen', 'Général'], ['mem', 'Membres'], ['set', 'Paramètres'], ['teams', 'Microsoft Teams']], tab, 'tab', 'g:'), body, wide: true };
};
K.actions.gaddowner = (V, id) => K.pick(V, { title: 'Ajouter des propriétaires', key: '_gow', done: 'gaddownerdo', doneX: id });
K.actions.gaddownerdo = (V, id) => { const L = V.L; const g = L.groups.find(x => x.id === id); const ids = V.dget('_gow') || []; V.try(() => ids.forEach(uid => { if (!g.owners.includes(uid)) X.groupOwner(L, g, uid, true); }), 'Propriétaires ajoutés', esc(g.name)); V.render(); };
// ---------- rôles
AP('roles', V => { const L = V.L; const rows = X.ROLES.map(([en, fr]) => ({ id: en, en, fr, n: L.users.filter(u => u.roles.includes(en)).length })); return { title: 'Attributions de rôles', crumbs: adminCrumbs(['Attributions de rôles']), icon: 'role', tabs: h.tabs([['entra', 'Microsoft Entra ID'], ['exo', 'Exchange'], ['intune', 'Intune']], 'entra', 'noop'), body: `${h.banner('info', 'Applique le moindre privilège : un rôle de charge de travail (Exchange, SharePoint, Teams) plutôt qu\'Administrateur général. Les comptes d\'administration sont distincts des comptes de travail (adm-…).')}${h.table({ cols: [{ t: 'Rôle', r: r => `<span class="m3-link">${esc(r.fr)}</span>` }, { t: 'Utilisateurs attribués', r: r => r.n }, { t: 'Description', r: r => esc(r.en) }], rows, rowA: 'openrole' })}` }; });
K.actions.openrole = (V, en) => V.open('roleusers', en);
K.panels.roleusers = (V, en) => { const L = V.L; const us = L.users.filter(u => u.roles.includes(en)); return { title: esc(X.roleFr(en)), sub: 'Attribué', body: us.length ? `<ul class="m3-plist">${us.map(u => `<li>${h.av(u.name, { cls: 'sm' })}<span>${esc(u.name)}<small>${esc(u.upn)}</small></span>${h.link('Supprimer', null, { a: 'roleremove', x: u.id + '|' + en })}</li>`).join('')}</ul>` : h.empty('Personne n\'a ce rôle', '') }; };
K.actions.roleremove = (V, x) => { const [id, en] = x.split('|'); const u = V.L.users.find(y => y.id === id); V.try(() => X.addRole(V.L, u.upn, en, false), 'Rôle retiré', `${esc(X.roleFr(en))} — ${esc(u.name)}`); V.render(); };
// ---------- facturation : licences et produits
AP('licenses', V => {
  const L = V.L; const ls = X.licState(L); const errs = X.licErrors(L, ls);
  const rows = X.SKUS.map(s => ({ id: s.id, s, used: X.consumed(L, s.id, ls), total: L.prepaid[s.id] || 0 }));
  return { title: 'Licences', crumbs: adminCrumbs(['Facturation'], ['Licences']), icon: 'card', tabs: h.tabs([['sub', 'Abonnements'], ['req', 'Demandes']], 'sub', 'noop'),
    cmds: h.cmd([{ t: 'Exporter', i: 'download', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]),
    body: `${errs.length ? h.banner('warn', `${errs.length} utilisateur${errs.length > 1 ? 's' : ''} en erreur d'attribution de licence de groupe.`) : ''}${h.table({ cols: [{ t: 'Nom', r: r => `<span class="m3-link">${esc(r.s.name)}</span>` }, { t: 'Licences disponibles', r: r => `<b class="${r.total - r.used <= 0 ? 'm3-red' : ''}">${r.total - r.used}</b>/${r.total}` }, { t: 'Licences attribuées', r: r => `<div class="m3-meter"><span style="width:${Math.min(100, Math.round(100 * r.used / (r.total || 1)))}%"></span></div>${r.used}` }], rows, go: r => 'license/' + r.id })}` };
});
AP('license', (V, parts) => {
  const L = V.L; const s = X.SKUS.find(x => x.id === parts[1]); const ls = X.licState(L); const tab = K.tab(V, 'lic', 'users');
  const used = X.consumed(L, s.id, ls), total = L.prepaid[s.id] || 0;
  let body;
  if (tab === 'users') { const rows = L.users.filter(u => X.userLic(L, u, ls).some(a => a.sku === s.id)); const q = norm(V.dget('lq') || ''); const r2 = q ? rows.filter(u => norm(u.name + u.upn).includes(q)) : rows; body = `${h.cmd([{ t: 'Attribuer des licences', i: 'plus', a: 'noop' }, { t: 'Annuler l\'attribution des licences', i: 'trash', a: 'licunassign', x: s.id, dis: !(V.ui.sel['lic' + s.id] || new Set()).size }, { right: h.search('lq', V.dget('lq'), 'Rechercher des utilisateurs') }])}${h.count(r2.length, 'utilisateur' + (r2.length > 1 ? 's' : ''))}${h.table({ cols: [{ t: 'Nom', r: u => `${esc(u.name)}${!u.enabled ? ' <span class="m3-tag off">Bloqué</span>' : ''}` }, { t: 'Adresse e-mail', r: u => esc(u.upn) }, { t: 'Attribuée', r: u => { const a = X.userLic(L, u, ls).find(x => x.sku === s.id); return a.state === 'Error' ? h.st('err', a.err === 'CountViolation' ? 'Erreur : licences insuffisantes' : 'Erreur') : a.via.map(v => v === 'direct' ? 'Directement' : 'Par groupe').join(', '); } }], rows: r2, sel: K.sel(V, 'lic' + s.id, r2), limit: V.ui.lim['lic'] || 100, moreKey: 'lic' })}`; }
  else { const gs = L.groups.filter(g => (g.lic || []).some(a => a.sku === s.id)); body = `${h.cmd([{ t: 'Attribuer des licences', i: 'plus', a: 'licgroupadd', x: s.id }, { t: 'Annuler l\'attribution des licences', i: 'trash', a: 'noop' }])}${h.banner('info', 'Avec l\'attribution par groupe, chaque membre reçoit la licence tant qu\'il est dans le groupe. Les licences sont prises sur le même stock : sans licence libre, les nouveaux membres restent en erreur.')}${h.table({ cols: [{ t: 'Nom du groupe', r: g => esc(g.name) }, { t: 'Membres', r: g => X.members(L, g).length }, { t: 'Applications désactivées', r: g => { const a = g.lic.find(x => x.sku === s.id); return a.dis.length ? esc(a.dis.map(p => (s.plans.find(q => q.id === p) || {}).friendly).join(', ')) : 'Aucune'; } }, { t: 'Erreurs', r: g => { const n = X.members(L, g).filter(id => X.userLic(L, L.users.find(u => u.id === id), ls).some(a => a.sku === s.id && a.state === 'Error' && a.via.includes(g.id))).length; return n ? h.st('err', n + ' utilisateur' + (n > 1 ? 's' : '')) : h.st('ok', 'Aucune'); } }], rows: gs, empty: 'Aucun groupe n\'a cette licence.' })}`; }
  return { title: esc(s.name), crumbs: adminCrumbs(['Licences', 'licenses'], [s.name]), icon: 'card', sub: `<b>${total - used}</b> licences disponibles sur ${total} · ${used} attribuées`, tabs: h.tabs([['users', 'Utilisateurs'], ['groups', 'Groupes']], tab, 'tab', 'lic:'), body };
});
K.actions.licunassign = (V, sku) => { const L = V.L; const set = V.ui.sel['lic' + sku] || new Set(); const us = [...set].map(id => L.users.find(u => u.id === id)).filter(u => u && u.direct.some(d => d.sku === sku)); V.dialog({ title: 'Annuler l\'attribution des licences ?', body: `<p>${us.length} utilisateur${us.length > 1 ? 's' : ''} perdront la licence attribuée directement. Les attributions par groupe ne sont pas touchées.</p><p class="m3-mut">Une boîte utilisateur sans licence Exchange est déconnectée et supprimée au bout de 30 jours : convertis d'abord les boîtes à conserver.</p>`, okT: 'Annuler l\'attribution', ok: V2 => { V2.try(() => us.forEach(u => X.assignUser(V2.L, u, [], [sku])), 'Licences retirées', `${us.length} utilisateur(s)`); set.clear(); } }); };
K.actions.licgroupadd = (V, sku) => { V.dset('lg', { sku, dis: [], on: X.SKUS.find(x => x.id === sku).plans.map(p => p.id) }); V.open('licgroup', sku); };
K.panels.licgroup = (V, sku) => {
  const s = X.SKUS.find(x => x.id === sku); const g = V.dget('lg.grp') || []; const dis = V.dget('lg.dis') || [];
  return { title: 'Attribuer des licences à un groupe', sub: esc(s.name), body: `${h.field('Groupe', `${g.length ? h.chip(esc((V.L.groups.find(x => x.id === g[0]) || {}).name), null) : '<span class="m3-mut">Aucun groupe sélectionné</span>'} ${h.link('Sélectionner un groupe', null, { a: 'lgpick' })}`, { req: true })}${h.sect('Applications', 'Décoche les applications à ne pas fournir aux membres du groupe.')}<div class="m3-applist">${s.plans.map(p => `<div>${h.chk('lg.on', (V.dget('lg.on') || []).includes(p.id), esc(p.friendly), { arr: p.id, cls: 'm3-plan' })}</div>`).join('')}</div>`, foot: h.btn('Attribuer', 'lgsave', { pri: true, dis: !g.length, x: sku }) + h.btn('Annuler', 'closepanel') };
};
K.actions['change:lg'] = (V, k, v) => { if (k !== 'lg.on') return; const s = X.SKUS.find(x => x.id === V.dget('lg.sku')); V.dset('lg.dis', s.plans.map(p => p.id).filter(id => !v.includes(id))); };
K.actions.lgpick = V => K.pick(V, { title: 'Sélectionner un groupe', key: 'lg.grp', what: 'groups', multi: false, okT: 'Sélectionner', keep: true });
K.actions.lgsave = (V, sku) => { const L = V.L; const g = L.groups.find(x => x.id === (V.dget('lg.grp') || [])[0]); if (!g) return; const dis = V.dget('lg.dis') || []; if (V.try(() => X.assignGroup(L, g, [{ sku, dis }], []), 'Licences attribuées au groupe', esc(g.name))) { V.closePanel(); V.dset('_tab.lic', 'groups'); V.render(); } };
AP('products', V => { const L = V.L; const ls = X.licState(L); return { title: 'Vos produits', crumbs: adminCrumbs(['Facturation'], ['Vos produits']), icon: 'card', body: h.table({ cols: [{ t: 'Nom du produit', r: r => esc(r.name) }, { t: 'Licences attribuées', r: r => `${X.consumed(L, r.id, ls)} sur ${L.prepaid[r.id] || 0}` }, { t: 'Prix mensuel (HT, par licence)', r: r => r.price.toFixed(2).replace('.', ',') + ' €' }, { t: 'État', r: () => h.st('ok', 'Actif') }, { t: 'Renouvellement', r: () => '01/07/2027' }], rows: X.SKUS.map(s => Object.assign({ id: s.id }, s)) }) }; });
AP('domains', V => ({ title: 'Domaines', crumbs: adminCrumbs(['Domaines']), icon: 'domain', cmds: h.cmd([{ t: 'Ajouter un domaine', i: 'plus', a: 'noop' }, { t: 'Acheter un domaine', i: 'card', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: h.table({ cols: [{ t: 'Nom de domaine', r: r => esc(r.n) + (r.def ? ' <span class="m3-tag">Par défaut</span>' : '') }, { t: 'État', r: () => h.st('ok', 'Sain') }, { t: 'Choisir des services', r: r => r.svc }], rows: [{ id: 1, n: X.DOMAIN, def: true, svc: 'Exchange, Exchange Online Protection, Intune' }, { id: 2, n: 'billetterie.' + X.DOMAIN, svc: 'Exchange' }, { id: 3, n: X.INITIAL, svc: 'Exchange' }] }) }));
AP('org', V => ({ title: 'Paramètres de l\'organisation', crumbs: adminCrumbs(['Paramètres de l\'organisation']), icon: 'gear', tabs: h.tabs([['svc', 'Services'], ['sec', 'Sécurité et confidentialité'], ['prof', 'Profil de l\'organisation']], 'svc', 'noop'), body: h.table({ cols: [{ t: 'Nom', r: r => `<b>${r.n}</b>` }, { t: 'Description', r: r => r.d }], rows: [['Calendrier', 'Partage du calendrier avec les personnes extérieures à l\'organisation.'], ['Groupes Microsoft 365', 'Accès invité aux groupes : les propriétaires peuvent ajouter des invités.'], ['Microsoft Forms', 'Collecte des noms, phishing : analyse des formulaires.'], ['Microsoft Teams', 'Gérer dans le Centre d\'administration Teams.'], ['OneDrive', 'Gérer dans le Centre d\'administration SharePoint.'], ['Rapports', 'Masquer les noms d\'utilisateur dans les rapports : activé (RGPD).'], ['Services de résumé et de recherche', 'Microsoft Search.'], ['Viva Engage', 'Désactivé par la stratégie de licences (plan retiré par groupe).']].map(([n, d], i) => ({ id: i, n, d })), rowA: 'noop' }) }));
// ---------- Microsoft 365 Backup
AP('backup', V => {
  const L = V.L; const P = L.backup.policies; const card = (svc, icn, what) => { const p = P.find(x => x.service === svc); return h.card(svc === 'Exchange' ? 'Exchange' : svc, p ? `<p>${h.st('ok', 'Actif')}</p>${h.kv([['Stratégie', esc(p.name)], ['Éléments protégés', p.items.length + ' ' + what], ['Fréquence de restauration', 'Toutes les ' + p.rpo], ['Rétention', p.keep]])}${h.btn('Modifier', 'noop')}` : `<p class="m3-mut">Aucune stratégie de protection.</p>${h.btn('Configurer', 'bkopen', { pri: true, x: svc })}`, { icon: icn }); };
  return { title: 'Microsoft 365 Backup', crumbs: adminCrumbs(['Paramètres'], ['Microsoft 365 Backup']), icon: 'backup', tabs: h.tabs([['ov', 'Vue d\'ensemble'], ['rest', 'Restaurations']], 'ov', 'noop'),
    body: `${h.banner('info', 'Microsoft 365 Backup copie les boîtes Exchange, les comptes OneDrive et les sites SharePoint dans la limite de sécurité Microsoft, avec des points de restauration fréquents conservés un an. Facturation à l\'utilisation : <b>configurée</b> (abonnement Azure « Aurora-Production »).')}<div class="m3-grid3">${card('SharePoint', 'sites', 'sites')}${card('Exchange', 'mailbox', 'boîtes aux lettres')}${card('OneDrive', 'backup', 'comptes')}</div>${h.sect('Responsabilité partagée', 'Microsoft garantit la disponibilité du service et la redondance de ses centres de données. La protection contre une suppression, un rançongiciel ou une erreur d\'administration reste à la charge du client : corbeilles, rétention, puis sauvegarde.')}` };
});
K.actions.bkopen = (V, svc) => { V.dset('bk', { svc, step: 0, items: [], name: `Stratégie de sauvegarde ${svc}` }); V.open('backupwiz', svc); };
K.panels.backupwiz = (V, svc) => {
  const step = V.dget('bk.step') || 0; const items = V.dget('bk.items') || [];
  const steps = ['Vue d\'ensemble', 'Choisir les éléments', 'Vérifier et terminer'];
  let body = h.steps(steps, step);
  if (step === 0) body += `<p>Une stratégie de protection ${esc(svc)} sauvegarde les éléments choisis en continu. Les points de restauration couvrent l'année écoulée.</p>${h.field('Nom de la stratégie', h.inp('bk.name', V.dget('bk.name')), { req: true })}`;
  else if (step === 1) { const L = V.L; const dir = X.mbxList(L).filter(m => m.type === 'UserMailbox' && !m.soft); body += `<p>Ajoute des boîtes aux lettres une par une, ou par service.</p><div class="m3-row">${h.btn('Ajouter des boîtes aux lettres', 'bkpick', { icon: 'plus' })}${h.btn('Ajouter le service Direction', 'bkdir', { icon: 'users' })}</div>${items.length ? `<ul class="m3-plist">${items.map(s => { const m = dir.find(x => x.smtp === s) || { name: s }; return `<li>${h.av(m.name, { cls: 'sm' })}<span>${esc(m.name)}<small>${esc(s)}</small></span>${h.link('Retirer', null, { a: 'bkrm', x: s })}</li>`; }).join('')}</ul>` : h.empty('Aucun élément', 'Ajoute au moins une boîte aux lettres.')}`; }
  else body += h.kv([['Nom', esc(V.dget('bk.name'))], ['Service', esc(svc)], ['Éléments', items.length + ' boîte(s) aux lettres'], ['Facturation', 'À l\'utilisation, environ 0,15 $ par Go protégé et par mois, sur l\'abonnement Azure relié']]);
  const foot = (step > 0 ? h.btn('Précédent', 'bkstep', { x: step - 1 }) : '') + (step < 2 ? h.btn('Suivant', 'bkstep', { pri: true, x: step + 1, dis: step === 1 && !items.length }) : h.btn('Créer la stratégie', 'bkcreate', { pri: true, x: svc })) + h.btn('Annuler', 'closepanel');
  return { title: `Configurer la sauvegarde ${esc(svc)}`, body, foot, wide: true };
};
K.actions.bkstep = (V, s) => { V.dset('bk.step', +s); V.render(); };
K.actions.bkpick = V => K.pick(V, { title: 'Ajouter des boîtes aux lettres', key: '_bkp', what: 'mailboxes', done: 'bkpickdo' });
K.actions.bkpickdo = V => { const cur = V.dget('bk.items') || []; for (const s of V.dget('_bkp') || []) if (!cur.includes(s)) cur.push(s); V.dset('bk.items', cur); V.render(); };
K.actions.bkdir = V => { const L = V.L; const cur = V.dget('bk.items') || []; for (const u of L.users.filter(x => x.dept === 'Direction' && x.mbx)) if (!cur.includes(u.upn)) cur.push(u.upn); V.dset('bk.items', cur); V.render(); };
K.actions.bkrm = (V, s) => { V.dset('bk.items', (V.dget('bk.items') || []).filter(x => x !== s)); V.render(); };
K.actions.bkcreate = (V, svc) => { if (V.try(() => X.newBackupPolicy(V.L, { service: svc, name: V.dget('bk.name'), items: V.dget('bk.items') || [] }), 'Stratégie de protection créée', `${esc(svc)} : la première sauvegarde démarre.`)) V.closePanel(); };
// ---------- santé, centre de messages, rapports
const SVC_FR = { serviceOperational: ['ok', 'Sain'], serviceDegradation: ['warn', 'Service dégradé'], serviceRestored: ['ok', 'Service restauré'], investigating: ['warn', 'Enquête en cours'] };
AP('health', V => { const L = V.L; const bad = L.health.services.filter(s => s[1] !== 'serviceOperational'); return { title: 'Tableau de bord de santé', crumbs: adminCrumbs(['Santé']), icon: 'heart', body: `<div class="m3-grid">${h.card('État du service', bad.length ? `<p>${ic('warn', 'c-warn')} ${bad.length} service${bad.length > 1 ? 's' : ''} avec un problème</p>${h.link('Afficher l\'état du service', 'svc')}` : '<p>Tous les services sont sains.</p>', { icon: 'heart' })}${h.card('Problèmes signalés par les utilisateurs', '<p>Aucun problème signalé ces 7 derniers jours.</p>', { icon: 'smile' })}${h.card('Centre de messages', `<p>${L.health.messages.length} messages, dont 1 action requise.</p>${h.link('Ouvrir', 'msgc')}`, { icon: 'mail' })}</div>` }; });
AP('svc', V => {
  const L = V.L; const tab = K.tab(V, 'svc', 'ov');
  const body = tab === 'ov' ? h.table({ cols: [{ t: 'Service', r: s => `<b>${esc(s[0])}</b>` }, { t: 'État', r: s => h.st(...SVC_FR[s[1]]) }, { t: 'Problèmes', r: s => { const n = L.health.issues.filter(i => i.service === s[0] && i.status !== 'serviceRestored').length; return n ? `${n} incident${n > 1 ? 's' : ''}` : ''; } }], rows: L.health.services.map(s => Object.assign(s.slice(), { id: s[0] })) })
    : h.table({ cols: [{ t: 'Titre', r: i => `<span class="m3-link">${esc(i.title)}</span>` }, { t: 'ID', r: i => esc(i.id) }, { t: 'Service concerné', r: i => esc(i.service) }, { t: 'Classification', r: i => i.cls === 'incident' ? 'Incident' : 'Avis' }, { t: 'État', r: i => h.st(...SVC_FR[i.status]) }, { t: 'Début', r: i => fdt(i.start) }, { t: 'Dernière mise à jour', r: i => fdt(i.updated) }], rows: L.health.issues, rowA: 'openissue' });
  return { title: 'État du service', crumbs: adminCrumbs(['Santé'], ['État du service']), icon: 'heart', tabs: h.tabs([['ov', 'Vue d\'ensemble'], ['iss', 'Historique des problèmes']], tab, 'tab', 'svc:'), cmds: h.cmd([{ t: 'Signaler un problème', i: 'warn', a: 'noop' }, { t: 'Personnaliser', i: 'gear', a: 'noop' }]), body };
});
K.actions.openissue = (V, id) => { V.open('issue', id); X.log(V.L, 'health', { id }); V.changed(); };
K.panels.issue = (V, id) => { const i = V.L.health.issues.find(x => x.id === id); return { title: esc(i.title), sub: `${esc(i.id)} · ${esc(i.service)}`, body: `${h.kv([['État', h.st(...SVC_FR[i.status])], ['Classification', i.cls === 'incident' ? 'Incident' : 'Avis'], ['Fonctionnalité', esc(i.feature)], ['Début', fdt(i.start)], ['Impact pour l\'utilisateur', esc(i.impact)]])}${h.sect('Toutes les mises à jour')}<div class="m3-upd"><b>${fdt(i.updated)}</b><p>Titre : ${esc(i.title)}<br>Impact utilisateur : ${esc(i.impact)}<br>État actuel : nous analysons les journaux de service pour identifier la cause et appliquer une correction.<br>Prochaine mise à jour prévue : dans 2 heures.</p></div>` }; };
AP('msgc', V => ({ title: 'Centre de messages', crumbs: adminCrumbs(['Santé'], ['Centre de messages']), icon: 'mail', tabs: h.tabs([['inbox', 'Boîte de réception'], ['arch', 'Archive']], 'inbox', 'noop'), body: h.table({ cols: [{ t: 'Titre du message', r: m => `<span class="m3-link">${esc(m.title)}</span>` }, { t: 'Service', r: m => esc(m.service) }, { t: 'Catégorie', r: m => esc(m.cat) }, { t: 'Action requise avant', r: m => m.act ? fday(m.act) : '' }, { t: 'Dernière mise à jour', r: m => fday(m.at) }, { t: 'ID', r: m => esc(m.id) }], rows: V.L.health.messages, rowA: 'noop' }) }));
AP('reports', V => { const L = V.L; const n = L.users.filter(u => u.type === 'Member' && !u.tech && u.enabled).length; const bars = (vals, lab) => `<div class="m3-bars" role="img" aria-label="${esc(lab)}">${vals.map(v => `<span style="height:${v}%"></span>`).join('')}</div>`; return { title: 'Utilisation', crumbs: adminCrumbs(['Rapports'], ['Utilisation']), icon: 'chart', body: `${h.banner('info', 'Les noms d\'utilisateur sont masqués dans les rapports (paramètre RGPD de l\'organisation).')}<div class="m3-grid">${h.card('Utilisateurs actifs (30 jours)', `<div class="m3-hstat"><div><b>${n - 11}</b><span>sur ${n} utilisateurs</span></div></div>${bars([62, 70, 68, 74, 30, 22, 71, 75, 77, 72, 70, 28, 20, 76], 'Activité quotidienne')}`, { icon: 'user' })}${h.card('E-mail', `<div class="m3-hstat"><div><b>48 312</b><span>messages envoyés</span></div></div>${bars([55, 60, 58, 66, 20, 12, 61, 64, 70, 63, 59, 18, 10, 68], 'E-mails envoyés par jour')}`, { icon: 'mail' })}${h.card('OneDrive', `<div class="m3-hstat"><div><b>${(L.spo.tenant.usedTB).toFixed(2).replace('.', ',')} To</b><span>utilisés sur ${L.spo.tenant.storageTB.toFixed(1).replace('.', ',')} To</span></div></div>`, { icon: 'backup' })}${h.card('Teams', `<div class="m3-hstat"><div><b>2 940</b><span>réunions ce mois-ci</span></div></div>${bars([40, 52, 50, 61, 18, 8, 55, 58, 63, 57, 54, 16, 9, 60], 'Réunions par jour')}`, { icon: 'teams' })}</div>` }; });

// ===================================================================== Centre d'administration Exchange
CEN.exo = {
  label: 'Centre d\'administration Exchange', title: 'Centre d\'administration Exchange', host: 'admin.exchange.microsoft.com', icon: 'exchange', home: 'mailboxes', searchPh: 'Rechercher',
  url: r => '/#/' + ({ home: 'homepage', mailboxes: 'mailboxes', mbx: 'mailboxes', groups: 'groups', resources: 'resources', trace: 'messagetrace', rules: 'transportrules', connectors: 'connectors', accepted: 'accepteddomains', remote: 'remotedomains', roles: 'adminRoles' }[r.split('/')[0]] || r),
  nav: [
    { k: 'home', t: 'Accueil', i: 'home', go: 'home' },
    { k: 'rcpt', t: 'Destinataires', i: 'user', items: [{ k: 'mailboxes', t: 'Boîtes aux lettres', go: 'mailboxes' }, { k: 'groups', t: 'Groupes', go: 'groups' }, { k: 'resources', t: 'Ressources', go: 'resources' }, { k: 'contacts', t: 'Contacts', a: 'noop' }, { k: 'mig', t: 'Migration', go: 'migration' }] },
    { k: 'flow', t: 'Flux de courrier', i: 'flow', items: [{ k: 'trace', t: 'Suivi des messages', go: 'trace' }, { k: 'rules', t: 'Règles', go: 'rules' }, { k: 'remote', t: 'Domaines distants', a: 'noop' }, { k: 'accepted', t: 'Domaines acceptés', go: 'accepted' }, { k: 'connectors', t: 'Connecteurs', go: 'connectors' }, { k: 'alerts', t: 'Alertes', a: 'noop' }] },
    { k: 'roles_s', t: 'Rôles', i: 'role', items: [{ k: 'roles', t: 'Rôles d\'administrateur', a: 'noop' }, { k: 'uroles', t: 'Rôles d\'utilisateur', a: 'noop' }] },
    { k: 'rep', t: 'Rapports', i: 'chart', items: [{ k: 'rflow', t: 'Flux de courrier', a: 'noop' }, { k: 'rmig', t: 'Migration', a: 'noop' }] },
    { k: 'insights', t: 'Insights', i: 'sparkle', a: 'noop' },
    { k: 'orgs', t: 'Organisation', i: 'domain', items: [{ k: 'sharing', t: 'Partage', a: 'noop' }, { k: 'addins', t: 'Compléments', a: 'noop' }] },
    { k: 'pf', t: 'Dossiers publics', i: 'library', a: 'noop' },
    { k: 'set', t: 'Paramètres', i: 'gear', a: 'noop' },
  ],
  navKey: r => ({ mbx: 'mailboxes', traceres: 'trace', rule: 'rules', newconn: 'connectors' })[r.split('/')[0]] || r.split('/')[0],
  search: (V, q) => { const n = norm(q); return X.mbxList(V.L).filter(m => !m.soft && (norm(m.name).includes(n) || norm(m.smtp).includes(n))).slice(0, 8).map(m => ({ t: m.name, k: m.smtp, go: 'mailboxes', i: 'mailbox' })); },
};
const EP = (name, f) => { K.pages['exo:' + name] = f; };
const exoCrumbs = (...c) => [['Exchange', 'home']].concat(c);
const RTD_FR = { UserMailbox: 'Boîte aux lettres utilisateur', SharedMailbox: 'Boîte aux lettres partagée', RoomMailbox: 'Boîte aux lettres de salle', EquipmentMailbox: 'Boîte aux lettres d\'équipement' };
EP('home', V => { const L = V.L; const fwd = X.mbxList(L).filter(m => m.fwdSmtp); return { title: 'Accueil', crumbs: [], icon: 'home', body: `<div class="m3-grid">${h.card('Boîtes aux lettres', `<div class="m3-hstat">${ic('mailbox', 'lg')}<div><b>${X.mbxList(L).filter(m => !m.soft).length}</b><span>destinataires</span></div></div>${h.link('Gérer les boîtes aux lettres', 'mailboxes')}`, { icon: 'mailbox' })}${h.card('Suivi des messages', `<p>Trace un message pour savoir s'il a été remis, retardé ou rejeté, et par quelle règle.</p>${h.link('Démarrer un suivi', 'trace')}`, { icon: 'trace' })}${h.card('Recommandations', fwd.length ? `<p>${ic('warn', 'c-warn')} ${fwd.length} boîte(s) transfèrent leur courrier vers l'extérieur.</p>` : '<p>Aucune recommandation.</p>', { icon: 'sparkle' })}${h.card('Intégrité du service', L.health.issues.filter(i => i.service === 'Exchange Online' && i.status !== 'serviceRestored').map(i => `<p>${ic('warn', 'c-warn')} <b>${esc(i.id)}</b> ${esc(i.title)}</p>`).join('') || '<p>Exchange Online est sain.</p>', { icon: 'heart' })}</div>` }; });
EP('mailboxes', V => {
  const L = V.L; const q = norm(V.dget('mq') || ''); const f = V.dget('mf') || 'all';
  let rows = X.mbxList(L).filter(m => !m.soft && ['UserMailbox', 'SharedMailbox'].includes(m.type));
  if (f !== 'all') rows = rows.filter(m => m.type === f); if (q) rows = rows.filter(m => norm(m.name + ' ' + m.smtp).includes(q));
  rows = rows.map(m => Object.assign({ id: m.smtp }, m));
  const cols = [{ t: 'Nom d\'affichage', r: m => `<span class="m3-namecell">${h.av(m.name)}<span class="m3-link">${esc(m.name)}</span></span>`, sort: m => norm(m.name) }, { t: 'Adresse de messagerie', r: m => esc(m.smtp), sort: m => m.smtp }, { t: 'Type de destinataire', r: m => RTD_FR[m.type], sort: m => m.type }, { t: 'Archive', r: m => m.archive === 'Active' ? 'Active' : 'Aucune' }, { t: 'Transfert', r: m => m.fwdSmtp ? h.st('warn', esc(m.fwdSmtp)) : '' }];
  rows = K.sortRows(V, 'mbx', rows, cols);
  return { title: 'Gérer les boîtes aux lettres', crumbs: exoCrumbs(['Boîtes aux lettres']), icon: 'mailbox',
    cmds: h.cmd([{ t: 'Ajouter une boîte aux lettres partagée', i: 'plus', a: 'shnew' }, { t: 'Exporter', i: 'download', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, { right: `${h.sel('mf', f, [['all', 'Tous les destinataires'], ['UserMailbox', 'Boîtes aux lettres utilisateur'], ['SharedMailbox', 'Boîtes aux lettres partagées']], { aria: 'Filtrer' })}${h.search('mq', V.dget('mq'), 'Rechercher')}` }]),
    body: `${h.count(rows.length, 'élément' + (rows.length > 1 ? 's' : ''))}${h.table(Object.assign({ cols, rows, rowA: 'openmbx', limit: V.ui.lim.mbx || 100, moreKey: 'mbx' }, K.sortA(V, 'mbx')))}` };
});
K.actions.openmbx = (V, smtp) => V.open('mbx', smtp);
const nameOf = (L, id) => { const u = L.users.find(x => x.id === id) || L.groups.find(x => x.id === id); return u ? (u.name) : id; };
K.panels.mbx = (V, smtp) => {
  const L = V.L; const m = X.mbx(L, smtp); if (!m) return { title: 'Boîte introuvable', body: '' }; const tab = K.tab(V, 'mbx', 'gen');
  const tabs = h.tabs([['gen', 'Général'], ['deleg', 'Délégation'], ['mbx', 'Boîte aux lettres'], ['others', 'Autres']], tab, 'tab', 'mbx:');
  let body;
  if (tab === 'gen') body = `${h.kv([['Nom d\'affichage', esc(m.name)], ['Adresse de messagerie principale', esc(m.smtp)], ['Adresses de messagerie', m.proxies.map(esc).join('<br>')], ['Type', RTD_FR[m.type]], ['Utilisation', `${m.sizeGB.toFixed(2).replace('.', ',')} Go utilisés · ${m.items.toLocaleString('fr-FR')} éléments`], ['Masquée de la liste d\'adresses globale', m.hidden ? 'Oui' : 'Non']])}${h.sect('Convertir la boîte aux lettres')}<p class="m3-mut">${m.type === 'UserMailbox' ? 'Une boîte partagée n\'a pas besoin de licence tant qu\'elle reste sous 50 Go et sans archive.' : 'Convertir en boîte utilisateur exige une licence Exchange Online pour le compte.'}</p>${h.btn(m.type === 'UserMailbox' ? 'Convertir en boîte aux lettres partagée' : 'Convertir en boîte aux lettres normale', 'mconvert', { x: m.smtp })}`;
  else if (tab === 'deleg') { const row = (k, t, d, list) => `<div class="m3-deleg"><div><b>${t}</b><p class="m3-mut">${d}</p><div class="m3-delegl">${list.length ? list.map(id => h.chip(esc(nameOf(L, id)), 'mdelrm', k + '|' + m.smtp + '|' + id)).join('') : '<span class="m3-mut">Aucun utilisateur</span>'}</div></div>${h.btn('Modifier', 'mdeledit', { x: k + '|' + m.smtp, icon: 'edit' })}</div>`; body = row('full', 'Lire et gérer (accès total)', 'Les membres peuvent ouvrir cette boîte aux lettres, lire et gérer son contenu. La boîte apparaît automatiquement dans leur Outlook (mappage automatique).', m.full.map(f => f.u)) + row('sendas', 'Envoyer en tant que', 'Les messages envoyés semblent provenir directement de cette boîte aux lettres.', m.sendAs) + row('sobo', 'Envoyer de la part de', 'Le destinataire voit « Nadia Ziani de la part de Service client ».', m.sobo); }
  else if (tab === 'mbx') body = `${h.sect('Paramètres de la boîte aux lettres')}<div class="m3-setlist">
    <div><b>Transfert du courrier</b><p>${m.fwdSmtp ? `<span class="m3-red">Transfert vers <b>${esc(m.fwdSmtp)}</b>${m.deliverFwd ? ' (conserve une copie)' : ''}</span>` : m.fwd ? `Transfert vers ${esc(m.fwd)}` : 'Aucun transfert'}</p>${h.link('Gérer le transfert du courrier', null, { a: 'mfwd', x: m.smtp })}</div>
    <div><b>Éléments envoyés</b><p>Copier les éléments envoyés en tant que cette boîte : <b>${m.copySentAs ? 'Activé' : 'Désactivé'}</b> · de la part de cette boîte : <b>${m.copySobo ? 'Activé' : 'Désactivé'}</b></p>${h.link('Modifier', null, { a: 'msent', x: m.smtp })}</div>
    <div><b>Conservation pour litige</b><p>${m.hold ? 'Activée depuis le ' + fday(m.holdSince) : 'Désactivée'}</p>${h.link('Gérer la conservation pour litige', null, { a: 'mhold', x: m.smtp })}</div>
    <div><b>Archive</b><p>${m.archive === 'Active' ? 'Active' : 'Aucune'}</p>${h.link('Gérer l\'archive', null, { a: 'noop' })}</div>
    <div><b>Applications de messagerie</b><p>Outlook sur le web, POP, IMAP, ActiveSync : activés.</p>${h.link('Gérer les applications de messagerie', null, { a: 'noop' })}</div></div>${h.banner('info', 'Les règles de boîte de réception créées par l\'utilisateur ne s\'affichent pas ici : utilise <code>Get-InboxRule -Mailbox</code> en PowerShell.')}`;
  else body = h.kv([['Audit de boîte aux lettres', m.audit ? 'Activé' : 'Désactivé'], ['Conserver les éléments supprimés pendant', m.retainDays + ' jours'], ['Base de données', esc(m.db)]]);
  return { title: esc(m.name), sub: RTD_FR[m.type], head: h.av(m.name, { cls: 'lg' }), tabs, body, wide: true };
};
K.actions.mconvert = (V, smtp) => { const m = X.mbx(V.L, smtp); const to = m.type === 'UserMailbox' ? 'Shared' : 'Regular'; V.dialog({ title: to === 'Shared' ? 'Convertir en boîte aux lettres partagée ?' : 'Convertir en boîte aux lettres normale ?', body: `<p>${esc(m.name)} (${esc(m.smtp)})</p>${to === 'Shared' ? '<p class="m3-mut">Pense ensuite à retirer la licence du compte, et à bloquer sa connexion.</p>' : ''}`, okT: 'Confirmer', ok: V2 => { V2.try(() => X.setMbx(V2.L, smtp, { type: to }), 'Conversion terminée', esc(m.name)); } }); };
K.actions.mdelrm = (V, x) => { const [k, smtp, id] = x.split('|'); const L = V.L; V.try(() => { if (k === 'full') X.removeFull(L, smtp, id); else if (k === 'sendas') X.removeSendAs(L, smtp, id); else { const m = X.mbx(L, smtp, { write: true }); m.sobo = m.sobo.filter(y => y !== id); } }, 'Autorisation supprimée', ''); V.render(); };
K.actions.mdeledit = (V, x) => { const [k] = x.split('|'); K.pick(V, { title: { full: 'Lire et gérer (accès total)', sendas: 'Envoyer en tant que', sobo: 'Envoyer de la part de' }[k] + ' : ajouter des membres', key: '_deleg', done: 'mdeladd', doneX: x }); };
K.actions.mdeladd = (V, x) => { const [k, smtp] = x.split('|'); const L = V.L; const ids = V.dget('_deleg') || []; V.try(() => ids.forEach(id => { if (k === 'full') X.addFull(L, smtp, id, true); else if (k === 'sendas') X.addSendAs(L, smtp, id); else { const m = X.mbx(L, smtp, { write: true }); if (!m.sobo.includes(id)) m.sobo.push(id); X.log(L, 'sobo', { mbx: smtp }); } }), 'Autorisations mises à jour', `${ids.length} membre(s) ajouté(s)`); V.render(); };
K.actions.mfwd = (V, smtp) => { const m = X.mbx(V.L, smtp); V.dset('fw', { on: !!(m.fwdSmtp || m.fwd), to: m.fwdSmtp || m.fwd || '', keep: m.deliverFwd }); V.open('fwd', smtp, { stack: true }); };
K.panels.fwd = (V, smtp) => { const on = V.dget('fw.on'); return { title: 'Gérer le transfert du courrier', sub: esc(smtp), body: `${h.chk('fw.on', on, 'Transférer tous les e-mails envoyés à cette boîte aux lettres')}${on ? h.field('Adresse de transfert', h.inp('fw.to', V.dget('fw.to'), { ph: 'adresse@domaine' })) + h.chk('fw.keep', V.dget('fw.keep'), 'Conserver une copie des e-mails transférés') : ''}${h.banner('warn', 'Le transfert vers une adresse externe est aussi contrôlé par la stratégie de courrier indésirable sortant (portail Microsoft Defender) : en mode « Désactivé », il est bloqué quel que soit ce réglage.')}`, foot: h.btn('Enregistrer', 'fwdsave', { pri: true, x: smtp }) + h.btn('Annuler', 'closepanel') }; };
K.actions.fwdsave = (V, smtp) => { const on = V.dget('fw.on'); if (V.try(() => X.setMbx(V.L, smtp, on ? { fwdSmtp: V.dget('fw.to'), deliverFwd: !!V.dget('fw.keep') } : { fwdSmtp: null, fwd: null, deliverFwd: false }), 'Transfert du courrier mis à jour', esc(smtp))) V.closePanel(); };
K.actions.msent = (V, smtp) => { const m = X.mbx(V.L, smtp); V.dset('st', { a: m.copySentAs, b: m.copySobo }); V.open('sent', smtp, { stack: true }); };
K.panels.sent = (V, smtp) => ({ title: 'Gérer les éléments envoyés', sub: esc(smtp), body: `<p>Quand un délégué envoie un message depuis cette boîte, une copie peut être placée dans ses Éléments envoyés <b>et</b> dans ceux de la boîte partagée.</p>${h.chk('st.a', V.dget('st.a'), 'Copier les éléments envoyés en tant que cette boîte aux lettres')}${h.chk('st.b', V.dget('st.b'), 'Copier les éléments envoyés de la part de cette boîte aux lettres')}`, foot: h.btn('Enregistrer', 'sentsave', { pri: true, x: smtp }) + h.btn('Annuler', 'closepanel') });
K.actions.sentsave = (V, smtp) => { if (V.try(() => X.setMbx(V.L, smtp, { copySentAs: !!V.dget('st.a'), copySobo: !!V.dget('st.b') }), 'Éléments envoyés mis à jour', esc(smtp))) V.closePanel(); };
K.actions.mhold = (V, smtp) => { const m = X.mbx(V.L, smtp); V.dialog({ title: m.hold ? 'Désactiver la conservation pour litige ?' : 'Activer la conservation pour litige ?', body: `<p>${esc(m.name)}</p><p class="m3-mut">La conservation pour litige garde tout le contenu, y compris les éléments supprimés, sans limite de durée. Pour un dossier précis, préfère une conservation eDiscovery (Microsoft Purview).</p>`, okT: 'Confirmer', ok: V2 => { V2.try(() => X.setMbx(V2.L, smtp, { hold: !m.hold }), 'Conservation pour litige mise à jour', ''); } }); };
// nouvelle boîte partagée
K.actions.shnew = V => { V.dset('sh', { name: '', alias: '', dom: X.DOMAIN, created: null }); V.open('shnew', null); };
K.panels.shnew = V => {
  const c = V.dget('sh.created');
  if (c) { const m = X.mbx(V.L, c); return { title: 'Boîte aux lettres partagée créée', body: `${h.banner('ok', `<b>${esc(m.name)}</b> (${esc(m.smtp)}) a été créée.`)}<p>Étapes suivantes : ajoute les personnes qui utiliseront cette boîte. Elles auront l'accès total (lire et gérer) ; « Envoyer en tant que » se règle ensuite dans l'onglet Délégation.</p>${h.btn('Ajouter des utilisateurs à cette boîte aux lettres', 'mdeledit', { x: 'full|' + m.smtp, pri: true, icon: 'plus' })}`, foot: h.btn('Fermer', 'closepanel') }; }
  const name = V.dget('sh.name') || ''; const alias = V.dget('sh.alias') || norm(name).replace(/[^a-z0-9]/g, '');
  return { title: 'Ajouter une boîte aux lettres partagée', body: `${h.field('Nom d\'affichage', h.inp('sh.name', name, { live: true }), { req: true })}${h.field('Adresse de messagerie', `<div class="m3-row">${h.inp('sh.alias', alias, { ph: 'alias' })}<span>@</span>${h.sel('sh.dom', V.dget('sh.dom'), [[X.DOMAIN, X.DOMAIN], ['billetterie.' + X.DOMAIN, 'billetterie.' + X.DOMAIN], [X.INITIAL, X.INITIAL]])}</div>`, { req: true })}${h.field('Alias', h.inp('sh.alias2', V.dget('sh.alias2') != null ? V.dget('sh.alias2') : alias))}`, foot: h.btn('Créer', 'shcreate', { pri: true, dis: !name.trim() }) + h.btn('Annuler', 'closepanel') };
};
K.actions.shcreate = V => { const name = V.dget('sh.name').trim(); const alias = (V.dget('sh.alias') || norm(name).replace(/[^a-z0-9]/g, '')).trim(); const m = V.try(() => X.newShared(V.L, { name, display: name, alias: V.dget('sh.alias2') || alias, smtp: alias + '@' + V.dget('sh.dom') }), 'Boîte aux lettres partagée créée', esc(name)); if (m && m.smtp) { V.dset('sh.created', m.smtp); V.render(); } };
EP('groups', V => { const L = V.L; const tab = K.tab(V, 'eg', 'm365'); const rows = L.groups.filter(g => tab === 'm365' ? g.type === 'm365' : g.type === 'distribution'); return { title: 'Groupes', crumbs: exoCrumbs(['Groupes']), icon: 'users', tabs: h.tabs([['m365', 'Microsoft 365'], ['dl', 'Liste de distribution'], ['mesg', 'Sécurité à extension messagerie'], ['dyn', 'Liste de distribution dynamique']], tab, 'tab', 'eg:'), cmds: h.cmd([{ t: 'Ajouter un groupe', i: 'plus', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: h.table({ cols: [{ t: 'Nom du groupe', r: g => esc(g.name) }, { t: 'Adresse e-mail du groupe', r: g => esc(g.mail) }, { t: 'Membres', r: g => X.members(L, g).length }, { t: 'Propriétaires', r: g => g.owners.length ? esc(g.owners.map(o => nameOf(L, o)).join(', ')) : '<span class="m3-tag warn">Aucun</span>' }], rows }) }; });
EP('resources', V => ({ title: 'Ressources', crumbs: exoCrumbs(['Ressources']), icon: 'calendar', cmds: h.cmd([{ t: 'Ajouter une ressource', i: 'plus', a: 'noop' }]), body: h.table({ cols: [{ t: 'Nom', r: m => esc(m.name) }, { t: 'Adresse e-mail', r: m => esc(m.smtp) }, { t: 'Type', r: m => RTD_FR[m.type] }], rows: X.mbxList(V.L).filter(m => m.type === 'RoomMailbox').map(m => Object.assign({ id: m.smtp }, m)) }) }));
EP('migration', V => ({ title: 'Migration', crumbs: exoCrumbs(['Migration']), icon: 'flow', cmds: h.cmd([{ t: 'Ajouter un lot de migration', i: 'plus', a: 'noop' }]), body: `${h.banner('info', 'Aurora a migré son Exchange 2016 local vers Exchange Online en 2023 (migration hybride complète). Le dernier serveur Exchange local sert uniquement à la gestion des attributs des comptes synchronisés.')}${h.table({ cols: [{ t: 'Nom', r: r => r.n }, { t: 'État', r: r => h.st('ok', r.s) }, { t: 'Type', r: r => r.t }, { t: 'Boîtes', r: r => r.b }], rows: [{ id: 1, n: 'Lot-03-Logistique', s: 'Terminé', t: 'Migration à distance (hybride)', b: 74 }, { id: 2, n: 'Lot-02-Ventes', s: 'Terminé', t: 'Migration à distance (hybride)', b: 121 }, { id: 3, n: 'Lot-01-Pilote-IT', s: 'Terminé', t: 'Migration à distance (hybride)', b: 12 }] })}` }));
EP('accepted', V => ({ title: 'Domaines acceptés', crumbs: exoCrumbs(['Domaines acceptés']), icon: 'domain', body: h.table({ cols: [{ t: 'Nom', r: r => r.n }, { t: 'Nom de domaine', r: r => r.n }, { t: 'Type de domaine', r: () => 'Faisant autorité' }, { t: 'Par défaut', r: r => r.d ? ic('check', 'c-ok') : '' }], rows: [{ id: 1, n: X.DOMAIN, d: true }, { id: 2, n: 'billetterie.' + X.DOMAIN }, { id: 3, n: X.INITIAL }] }) }));
// ---------- suivi des messages
EP('trace', V => {
  const L = V.L; const res = V.dget('tr.res');
  if (res) {
    const rows = res.map(id => L.msgs.find(m => m.id === id)).filter(Boolean).map(m => Object.assign({}, m));
    const STF = { Delivered: ['ok', 'Remis'], Failed: ['err', 'Échec'], FilteredAsSpam: ['warn', 'Filtré comme courrier indésirable'], Quarantined: ['warn', 'Mis en quarantaine'], Pending: ['info', 'En attente'], Expanded: ['info', 'Développé'] };
    return { title: 'Résultats du suivi des messages', crumbs: exoCrumbs(['Suivi des messages', 'trace'], ['Résultats']), icon: 'trace', cmds: h.cmd([{ t: 'Modifier la recherche', i: 'edit', a: 'trnew' }, { t: 'Exporter les résultats', i: 'download', a: 'noop' }, { t: 'Retour', i: 'chevl', a: 'trback' }]),
      body: `${h.count(rows.length, 'message' + (rows.length > 1 ? 's' : ''))}${h.table({ cols: [{ t: 'Date (UTC)', r: m => { const d = new Date(m.at); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; } }, { t: 'Expéditeur', r: m => esc(m.from) }, { t: 'Destinataire', r: m => esc(m.to) }, { t: 'Objet', r: m => `<span class="m3-link">${esc(m.subject)}</span>` }, { t: 'État', r: m => h.st(...(STF[m.status] || ['info', m.status])) }], rows, rowA: 'trdetail', empty: 'Aucun message ne correspond à ces critères.' })}` };
  }
  return { title: 'Suivi des messages', crumbs: exoCrumbs(['Suivi des messages']), icon: 'trace', tabs: h.tabs([['def', 'Requêtes par défaut'], ['saved', 'Requêtes enregistrées'], ['auto', 'Requêtes enregistrées automatiquement'], ['dl', 'Rapports téléchargeables']], 'def', 'noop'),
    cmds: h.cmd([{ t: 'Démarrer un suivi', i: 'plus', a: 'trnew' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]),
    body: `${h.table({ cols: [{ t: 'Nom', r: r => `<span class="m3-link">${r.n}</span>` }, { t: 'Description', r: r => r.d }], rows: [{ id: 'q1', n: 'Messages envoyés depuis mon domaine principal au cours du dernier jour', d: `Expéditeurs : *@${X.DOMAIN}` }, { id: 'q2', n: 'Messages reçus par mon domaine principal au cours du dernier jour', d: `Destinataires : *@${X.DOMAIN}` }, { id: 'q3', n: 'Messages en échec au cours des 2 derniers jours', d: 'État de remise : Échec' }], rowA: 'trquick' })}${h.banner('info', 'Depuis septembre 2025, le suivi des messages repose sur <code>Get-MessageTraceV2</code> : 90 jours d\'historique, par tranches de 10 jours au plus.')}` };
});
K.actions.trback = V => { V.dset('tr.res', null); V.render(); };
K.actions.trquick = (V, id) => { const L = V.L; const f = id === 'q1' ? { sender: ['*@' + X.DOMAIN], start: L.now - D } : id === 'q2' ? { recipient: ['*@' + X.DOMAIN], start: L.now - D } : { status: ['Failed'] }; const r = V.try(() => X.trace(L, f)); if (r) { V.dset('tr.res', r.map(m => m.id)); V.render(); } };
K.actions.trnew = V => { if (!V.dget('tq')) V.dset('tq', { snd: '', rcp: '', per: '2', st: 'all' }); V.open('trq', null); };
K.panels.trq = V => ({ title: 'Nouvelle recherche de suivi des messages', body: `${h.field('Expéditeurs', h.inp('tq.snd', V.dget('tq.snd'), { ph: 'ex. *@ondalis.example' }), { help: 'Adresses séparées par des virgules ; le caractère générique * est accepté.' })}${h.field('Destinataires', h.inp('tq.rcp', V.dget('tq.rcp'), { ph: 'ex. factures@aurora-sport.fr' }))}${h.field('Période', h.rad('tq.per', V.dget('tq.per'), [['1', 'Dernier jour'], ['2', '2 derniers jours'], ['7', '7 derniers jours'], ['10', '10 derniers jours']], { inline: true }))}${h.field('État de remise', h.sel('tq.st', V.dget('tq.st'), [['all', 'Tous'], ['Delivered', 'Remis'], ['Failed', 'Échec'], ['Pending', 'En attente'], ['Quarantined', 'Mis en quarantaine'], ['FilteredAsSpam', 'Filtré comme courrier indésirable']]))}`, foot: h.btn('Rechercher', 'trrun', { pri: true }) + h.btn('Annuler', 'closepanel') });
K.actions.trrun = V => { const L = V.L; const sp = s => String(s || '').split(/[,;\s]+/).filter(Boolean); const st = V.dget('tq.st'); const r = V.try(() => X.trace(L, { sender: sp(V.dget('tq.snd')).length ? sp(V.dget('tq.snd')) : null, recipient: sp(V.dget('tq.rcp')).length ? sp(V.dget('tq.rcp')) : null, status: st && st !== 'all' ? [st] : null, start: L.now - (+V.dget('tq.per') || 2) * D })); if (r) { V.dset('tr.res', r.map(m => m.id)); V.closePanel(); } };
K.actions.trdetail = (V, id) => { const m = V.L.msgs.find(x => x.id === id); X.log(V.L, 'tracedetail', { id: m.id, status: m.status, from: m.from, to: m.to }); V.changed(); V.open('trd', id); };
K.panels.trd = (V, id) => { const m = V.L.msgs.find(x => x.id === id); const u = t => { const d = new Date(t); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; }; return { title: 'Détails du suivi des messages', sub: esc(m.subject), wide: true, body: `${h.kv([['Expéditeur', esc(m.from)], ['Destinataire', esc(m.to)], ['ID du message', `<code>${esc(m.mid)}</code>`], ['ID de suivi', `<code>${esc(m.id)}</code>`], ['Taille', Math.round(m.size / 1024) + ' Ko'], ['Adresse IP source', esc(m.ip || '—')]])}${h.sect('Événements de message')}<ol class="m3-events">${m.events.map(e => `<li class="${e.event === 'Fail' ? 'ko' : /rule|Spam|Quarantine/i.test(e.event) ? 'warn' : 'ok'}"><b>${esc(e.event)}</b><small>${u(e.at)} UTC</small><p>${esc(e.detail)}</p></li>`).join('')}</ol>` }; };
// ---------- règles de flux
EP('rules', V => { const L = V.L; const rows = L.trules.slice().sort((a, b) => a.prio - b.prio); return { title: 'Règles', crumbs: exoCrumbs(['Règles']), icon: 'rules', cmds: h.cmd([{ t: 'Ajouter une règle', i: 'plus', dd: true, a: 'noop' }, { t: 'Modifier', i: 'edit', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: `${h.banner('info', 'Les règles de flux s\'appliquent dans l\'ordre de priorité (0 = la plus haute). Avant d\'activer une règle de rejet, teste-la en mode Audit.')}${h.table({ cols: [{ t: 'État', r: r => r.state === 'Enabled' ? h.st('ok', 'Activé') : h.st('off', 'Désactivé') }, { t: 'Règle', r: r => `<span class="m3-link">${esc(r.name)}</span>` }, { t: 'Priorité', r: r => r.prio }, { t: 'Mode', r: r => ({ Enforce: 'Appliquer', Audit: 'Tester sans conseils de stratégie', AuditAndNotify: 'Tester avec conseils de stratégie' })[r.mode] }], rows, rowA: 'openrule' })}` }; });
K.actions.openrule = (V, id) => V.open('rule', id);
K.panels.rule = (V, id) => {
  const L = V.L; const r = L.trules.find(x => x.id === id); const ed = V.dget('re.id') === id;
  const desc = [r.cond.fromScope ? `L'expéditeur se trouve <b>${r.cond.fromScope === 'NotInOrganization' ? 'en dehors de l\'organisation' : 'dans l\'organisation'}</b>` : null, r.cond.sentToScope ? `Est envoyé à <b>${r.cond.sentToScope === 'NotInOrganization' ? 'en dehors de l\'organisation' : 'dans l\'organisation'}</b>` : null, r.cond.attExt.length ? `L'extension de fichier de la pièce jointe inclut ces mots : ${r.cond.attExt.map(e => `<b>${esc(e)}</b>`).join(' ou ')}` : null].filter(Boolean);
  const acts = [r.act.reject ? `Rejeter le message en incluant l'explication « ${esc(r.act.reject)} » avec le code d'état 5.7.1` : null, r.act.disclaimer ? `Ajouter la mention : « ${esc(r.act.disclaimer.text)} »` : null, r.act.prepend ? `Ajouter « ${esc(r.act.prepend)} » au début de l'objet` : null].filter(Boolean);
  const body = ed ? `${h.field('Les extensions de fichier de pièce jointe incluent ces mots', `<div class="m3-chips">${(V.dget('re.ext') || []).map(e => h.chip(esc(e), 'reextrm', e)).join('')}</div><div class="m3-row">${h.inp('re.new', V.dget('re.new'), { ph: 'ex. exe', enter: 'reextadd' })}${h.btn('Ajouter', 'reextadd')}</div>`, { help: 'Saisis l\'extension sans le point.' })}` : `${h.tgl('_rstate', r.state === 'Enabled', { on: 'Activée', off: 'Désactivée' })}${h.sect('Conditions')}<ul class="m3-rdesc">${desc.map(d => `<li>${d}</li>`).join('')}</ul>${h.sect('Actions')}<ul class="m3-rdesc">${acts.map(d => `<li>${d}</li>`).join('')}</ul>${h.kv([['Priorité', r.prio], ['Mode', r.mode], ['Commentaires', esc(r.comments)], ['Modifiée par', esc(r.by)], ['Dernière modification', fdt(r.created)]])}`;
  return { title: esc(r.name), sub: 'Règle de flux de messagerie', wide: true, body, foot: ed ? h.btn('Enregistrer', 'resave', { pri: true, x: id }) + h.btn('Annuler', 'recancel') : h.btn('Modifier les conditions de la règle', 'reedit', { x: id, icon: 'edit' }) };
};
K.actions['change:_rstate'] = (V, k, v) => { const p = V.ui.panel; const r = V.L.trules.find(x => x.id === p.arg); V.try(() => X.setRule(V.L, r.name, { state: v ? 'Enabled' : 'Disabled' }), v ? 'Règle activée' : 'Règle désactivée', esc(r.name)); };
K.actions.reedit = (V, id) => { const r = V.L.trules.find(x => x.id === id); V.dset('re', { id, ext: r.cond.attExt.slice(), new: '' }); V.render(); };
K.actions.recancel = V => { V.dset('re', {}); V.render(); };
K.actions.reextrm = (V, e) => { V.dset('re.ext', (V.dget('re.ext') || []).filter(x => x !== e)); V.render(); };
K.actions.reextadd = V => { const v = lc(String(V.dget('re.new') || '').trim().replace(/^\*?\./, '')); if (!v) return; const cur = V.dget('re.ext') || []; if (!cur.includes(v)) cur.push(v); V.dset('re.ext', cur); V.dset('re.new', ''); V.render(); };
K.actions.resave = (V, id) => { const r = V.L.trules.find(x => x.id === id); if (V.try(() => X.setRule(V.L, r.name, { attExt: V.dget('re.ext') || [] }), 'Règle mise à jour', esc(r.name))) { V.dset('re', {}); V.render(); } };
// ---------- connecteurs
EP('connectors', V => { const L = V.L; const rows = L.conn.in.map(c => Object.assign({ id: 'in:' + c.name, dir: 'De : Votre organisation · À : Office 365' }, c)).concat(L.conn.out.map(c => Object.assign({ id: 'out:' + c.name, dir: 'De : Office 365 · À : Organisation partenaire' }, c))); return { title: 'Connecteurs', crumbs: exoCrumbs(['Connecteurs']), icon: 'connector', cmds: h.cmd([{ t: 'Ajouter un connecteur', i: 'plus', a: 'cnnew' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: h.table({ cols: [{ t: 'État', r: c => c.enabled ? h.st('ok', 'Activé') : h.st('off', 'Désactivé') }, { t: 'Nom', r: c => `<b>${esc(c.name)}</b>` }, { t: 'De / À', r: c => c.dir }, { t: 'Sécurité TLS', r: c => c.tls ? esc({ EncryptionOnly: 'TLS (chiffrement)', CertificateValidation: 'TLS, certificat d\'une autorité de confiance', DomainValidation: 'TLS, certificat émis pour ' + c.tlsDomain }[c.tls]) : c.requireTls ? 'TLS requis' : 'Opportuniste' }], rows, empty: 'Aucun connecteur.' }) }; });
K.actions.cnnew = V => { V.dset('cn', { step: 0, from: 'o365', to: 'partner', name: '', desc: '', on: true, scope: 'domains', domains: [], newd: '', route: 'mx', hosts: '', tls: true, tlsmode: 'ca', tlsdom: '' }); V.open('cn', null); };
K.panels.cn = V => {
  const step = V.dget('cn.step'); const S = ['Mode de connexion', 'Nom du connecteur', 'Utilisation', 'Routage', 'Restrictions de sécurité', 'Vérifier'];
  let b = h.steps(S, step);
  if (step === 0) b += `${h.field('Connexion depuis', h.rad('cn.from', V.dget('cn.from'), [['o365', 'Office 365'], ['org', 'Serveur de messagerie de votre organisation'], ['partner', 'Organisation partenaire']]))}${h.field('Connexion à', h.rad('cn.to', V.dget('cn.to'), [['partner', 'Organisation partenaire'], ['org', 'Serveur de messagerie de votre organisation']]))}`;
  else if (step === 1) b += `${h.field('Nom', h.inp('cn.name', V.dget('cn.name'), { live: true }), { req: true })}${h.field('Description', h.inp('cn.desc', V.dget('cn.desc')))}${h.chk('cn.on', V.dget('cn.on'), 'Activer le connecteur')}`;
  else if (step === 2) b += `${h.rad('cn.scope', V.dget('cn.scope'), [['rule', 'Uniquement lorsque j\'ai une règle de transport configurée qui redirige les messages vers ce connecteur'], ['domains', 'Uniquement lorsque les e-mails sont envoyés à ces domaines']])}${V.dget('cn.scope') === 'domains' ? `<div class="m3-row">${h.inp('cn.newd', V.dget('cn.newd'), { ph: 'ex. contoso.com', enter: 'cnadd' })}${h.btn('Ajouter', 'cnadd', { icon: 'plus' })}</div><div class="m3-chips">${(V.dget('cn.domains') || []).map(d => h.chip(esc(d), 'cnrm', d)).join('')}</div>` : ''}`;
  else if (step === 3) b += h.rad('cn.route', V.dget('cn.route'), [['mx', 'Utiliser l\'enregistrement MX associé au domaine du partenaire'], ['hosts', 'Acheminer les e-mails via ces hôtes actifs']]) + (V.dget('cn.route') === 'hosts' ? h.field('Hôtes actifs', h.inp('cn.hosts', V.dget('cn.hosts'), { ph: 'mx.partenaire.example' })) : '');
  else if (step === 4) b += `${h.chk('cn.tls', V.dget('cn.tls'), 'Toujours utiliser le protocole TLS (Transport Layer Security) pour sécuriser la connexion (recommandé)')}${V.dget('cn.tls') ? `<div class="m3-indent">${h.rad('cn.tlsmode', V.dget('cn.tlsmode'), [['any', 'Toute autorité de certification numérique, y compris les certificats auto-signés'], ['ca', 'Émis par une autorité de certification approuvée'], ['dom', 'Émis par une autorité approuvée, et le nom d\'objet ou un autre nom d\'objet (SAN) correspond à ce nom de domaine :']])}${V.dget('cn.tlsmode') === 'dom' ? h.inp('cn.tlsdom', V.dget('cn.tlsdom'), { ph: 'mail.partenaire.example' }) : ''}</div>` : ''}`;
  else b += h.kv([['Nom', esc(V.dget('cn.name'))], ['Mode', 'Office 365 vers organisation partenaire'], ['Utilisation', V.dget('cn.scope') === 'domains' ? esc((V.dget('cn.domains') || []).join(', ')) : 'Règle de transport'], ['Routage', V.dget('cn.route') === 'mx' ? 'Enregistrement MX' : esc(V.dget('cn.hosts'))], ['Sécurité', !V.dget('cn.tls') ? 'Aucune exigence TLS' : { any: 'TLS', ca: 'TLS, autorité approuvée', dom: 'TLS, certificat émis pour ' + esc(V.dget('cn.tlsdom')) }[V.dget('cn.tlsmode')]]]);
  const nextDis = (step === 1 && !String(V.dget('cn.name') || '').trim()) || (step === 2 && V.dget('cn.scope') === 'domains' && !(V.dget('cn.domains') || []).length);
  return { title: 'Ajouter un connecteur', wide: true, body: b, foot: (step > 0 ? h.btn('Précédent', 'cnstep', { x: step - 1 }) : '') + (step < 5 ? h.btn('Suivant', 'cnstep', { pri: true, x: step + 1, dis: nextDis }) : h.btn('Créer le connecteur', 'cncreate', { pri: true })) + h.btn('Annuler', 'closepanel') };
};
K.actions.cnstep = (V, s) => { if (+s === 1 && (V.dget('cn.from') !== 'o365' || V.dget('cn.to') !== 'partner')) { V.toast('Mode non simulé', 'Seul le connecteur Office 365 vers organisation partenaire est reproduit ici.', 'info'); return; } V.dset('cn.step', +s); V.render(); };
K.actions.cnadd = V => { const d = lc(String(V.dget('cn.newd') || '').trim()); if (!d) return; const cur = V.dget('cn.domains') || []; if (!cur.includes(d)) cur.push(d); V.dset('cn.domains', cur); V.dset('cn.newd', ''); V.render(); };
K.actions.cnrm = (V, d) => { V.dset('cn.domains', (V.dget('cn.domains') || []).filter(x => x !== d)); V.render(); };
K.actions.cncreate = V => { const tls = V.dget('cn.tls') ? { any: 'EncryptionOnly', ca: 'CertificateValidation', dom: 'DomainValidation' }[V.dget('cn.tlsmode')] : null; if (V.try(() => X.newOutbound(V.L, { name: V.dget('cn.name').trim(), type: 'Partner', domains: V.dget('cn.scope') === 'domains' ? V.dget('cn.domains') : [], useMX: V.dget('cn.route') === 'mx', hosts: V.dget('cn.route') === 'hosts' ? [V.dget('cn.hosts')] : [], tls, tlsDomain: tls === 'DomainValidation' ? lc(V.dget('cn.tlsdom') || '') : null, enabled: !!V.dget('cn.on'), comment: V.dget('cn.desc') || '' }), 'Connecteur créé', esc(V.dget('cn.name')))) V.closePanel(); };
})(typeof window !== 'undefined' ? window : globalThis);

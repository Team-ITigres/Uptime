/* Uptime · Entra ID — console « Centre d'administration Microsoft Entra » simulée : cadre, navigation, composants
   et pages Accueil, Vue d'ensemble, Utilisateurs, Groupes, Rôles, PIM, Appareils, ID Protection, Réinitialisation du mot de passe.
   Aucune image distante, aucun logo officiel : structure, vocabulaire et parcours du portail (localisé en français). */
(function (G) {
'use strict';
const X = G.ENTRA; const Q = X.q; const { D, H, MIN, norm, gid } = X.util;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = n => String(n).padStart(2, '0');
const fdt = t => { if (!t) return '—'; const d = new Date(t); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const fday = t => { if (!t) return '—'; const d = new Date(t); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const ago = (L, t) => { if (!t) return 'Jamais'; const s = (X.now(L) - t) / 1000; if (s < 60) return 'il y a quelques secondes'; if (s < 3600) return `il y a ${Math.round(s / 60)} min`; if (s < 86400) return `il y a ${Math.round(s / 3600)} h`; return `il y a ${Math.round(s / 86400)} j`; };
const initials = n => String(n || '?').replace(/\(.*\)/, '').replace(/^ADM /, '').split(/[\s.\-_]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const AVC = ['#0078d4', '#8764b8', '#038387', '#ca5010', '#498205', '#c239b3', '#986f0b', '#4f6bed', '#e3008c', '#00b7c3'];
const avColor = s => AVC[X.util.hash(s || '') % AVC.length];

// ===================================================================== icônes maison (SVG 20×20, trait)
const IC = {
  home: '<path d="M3 9.2 10 3l7 6.2V17a.8.8 0 0 1-.8.8H12.5v-5h-5v5H3.8A.8.8 0 0 1 3 17z"/>',
  news: '<path d="M10 2.5l1.6 4.2 4.4.3-3.4 2.8 1.1 4.3L10 11.7 6.3 14.1l1.1-4.3L4 7l4.4-.3z"/><path d="M15.5 13.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/>',
  diag: '<path d="M12.6 3.2a4 4 0 0 0-4.8 5.2L3.4 12.8a1.6 1.6 0 0 0 2.3 2.3l4.4-4.4a4 4 0 0 0 5.2-4.8l-2.4 2.4-2.2-.6-.6-2.2z"/>',
  star: '<path d="M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z"/>',
  user: '<circle cx="10" cy="6.4" r="3.3"/><path d="M3.6 17.2c.8-3.5 3.3-5.2 6.4-5.2s5.6 1.7 6.4 5.2"/>',
  users: '<circle cx="7.5" cy="6.8" r="2.8"/><path d="M2.4 16.5c.6-3 2.6-4.5 5.1-4.5s4.5 1.5 5.1 4.5"/><circle cx="13.8" cy="7.6" r="2.3"/><path d="M13.2 12.1c2.2-.1 3.9 1.2 4.4 3.8"/>',
  device: '<rect x="3.5" y="4" width="13" height="9" rx="1"/><path d="M1.8 16h16.4"/>',
  phone: '<rect x="6" y="2.5" width="8" height="15" rx="1.6"/><path d="M9 15h2"/>',
  apps: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>',
  appreg: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><path d="M14 11v6M11 14h6"/>',
  role: '<circle cx="8" cy="6.5" r="3"/><path d="M2.8 16.5c.6-3.1 2.6-4.6 5.2-4.6 1 0 1.9.2 2.6.6"/><path d="M14.5 10.5l3 1.2v2.2c0 1.8-1.3 3-3 3.6-1.7-.6-3-1.8-3-3.6v-2.2z"/>',
  key: '<circle cx="6.5" cy="12.5" r="3.5"/><path d="M9 10l7-7M13.5 5.5l2 2M11.5 7.5l1.5 1.5"/>',
  lock: '<rect x="4" y="8.5" width="12" height="9" rx="1.5"/><path d="M6.8 8.5V6.2a3.2 3.2 0 0 1 6.4 0v2.3"/>',
  ca: '<path d="M10 2.6l6 2.2v4.6c0 3.8-2.6 6.6-6 7.8-3.4-1.2-6-4-6-7.8V4.8z"/><path d="M7.4 10l1.8 1.8L13 8"/>',
  shield: '<path d="M10 2.6l6 2.2v4.6c0 3.8-2.6 6.6-6 7.8-3.4-1.2-6-4-6-7.8V4.8z"/>',
  sync: '<path d="M16.2 8.2A6.3 6.3 0 0 0 4.6 6.5M3.8 11.8a6.3 6.3 0 0 0 11.6 1.7"/><path d="M4.4 3.2v3.6h3.6M15.6 16.8v-3.6H12"/>',
  log: '<path d="M5 2.8h7.2L15.5 6v11.2H5z"/><path d="M12 2.8V6h3.5M7.5 9.5h5.5M7.5 12h5.5M7.5 14.5h3.5"/>',
  monitor: '<path d="M2.5 10h3l2-5 3 10 2-5h5"/>',
  gov: '<circle cx="8" cy="6.5" r="3"/><path d="M2.8 16.5c.6-3.1 2.6-4.6 5.2-4.6 1.3 0 2.4.4 3.3 1"/><path d="M12.5 14.2l1.8 1.8 3.4-3.6"/>',
  verified: '<path d="M10 2.5l1.9 1.4 2.3-.1.7 2.2 1.9 1.4-.8 2.2.8 2.2-1.9 1.4-.7 2.2-2.3-.1L10 17.5l-1.9-1.4-2.3.1-.7-2.2-1.9-1.4.8-2.2-.8-2.2 1.9-1.4.7-2.2 2.3.1z"/><path d="M7.4 10.2l1.8 1.8 3.5-3.6"/>',
  globe: '<circle cx="10" cy="10" r="7.3"/><path d="M2.7 10h14.6M10 2.7c2 2.1 2.9 4.5 2.9 7.3s-.9 5.2-2.9 7.3c-2-2.1-2.9-4.5-2.9-7.3s.9-5.2 2.9-7.3z"/>',
  chev: '<path d="M5.5 8l4.5 4.5L14.5 8"/>', chevr: '<path d="M8 5.5l4.5 4.5L8 14.5"/>', chevl: '<path d="M12 5.5L7.5 10l4.5 4.5"/>',
  plus: '<path d="M10 4v12M4 10h12"/>', refresh: '<path d="M15.8 9.5a5.8 5.8 0 1 1-1.9-4.3"/><path d="M15.6 2.8v3.6H12"/>',
  trash: '<path d="M4 5.5h12M8 5.5V3.8h4v1.7M5.6 5.5l.8 11.2h7.2l.8-11.2"/>', edit: '<path d="M3.5 16.5l.7-3.2 9-9a1.6 1.6 0 0 1 2.3 2.3l-9 9z"/><path d="M11.8 5.7l2.5 2.5"/>',
  search: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3l4.4 4.4"/>', filter: '<path d="M3 4.5h14l-5.3 6.2v5l-3.4 1.6v-6.6z"/>',
  cols: '<rect x="3" y="3.5" width="14" height="13" rx="1"/><path d="M7.7 3.5v13M12.3 3.5v13"/>', x: '<path d="M5 5l10 10M15 5L5 15"/>',
  more: '<circle cx="4.5" cy="10" r=".9"/><circle cx="10" cy="10" r=".9"/><circle cx="15.5" cy="10" r=".9"/>', bell: '<path d="M5.2 13.8V9a4.8 4.8 0 0 1 9.6 0v4.8l1.4 1.6H3.8z"/><path d="M8.2 16.8a1.9 1.9 0 0 0 3.6 0"/>',
  gear: '<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
  help: '<circle cx="10" cy="10" r="7.3"/><path d="M7.8 7.8a2.3 2.3 0 0 1 4.4.8c0 1.6-2.2 1.9-2.2 3.4"/><path d="M10 14.4v.2"/>', smile: '<circle cx="10" cy="10" r="7.3"/><path d="M7 11.8c1.6 1.7 4.4 1.7 6 0M7.5 8h.01M12.5 8h.01"/>',
  copy: '<rect x="6.5" y="6.5" width="10" height="10" rx="1"/><path d="M13.5 6.5V4.5a1 1 0 0 0-1-1h-8a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2"/>', download: '<path d="M10 3v9.5M6 9l4 4 4-4M3.5 16.5h13"/>', upload: '<path d="M10 13.5V4M6 7.5l4-4 4 4M3.5 16.5h13"/>',
  check: '<path d="M4.5 10.5l3.5 3.5 7.5-8"/>', ok: '<circle cx="10" cy="10" r="7.3"/><path d="M6.8 10.2l2.2 2.2 4.4-4.6"/>', err: '<circle cx="10" cy="10" r="7.3"/><path d="M7.3 7.3l5.4 5.4M12.7 7.3l-5.4 5.4"/>',
  warn: '<path d="M10 3l7.6 13.4H2.4z"/><path d="M10 8.2v3.8M10 14v.2"/>', info: '<circle cx="10" cy="10" r="7.3"/><path d="M10 9v5M10 6.3v.2"/>', block: '<circle cx="10" cy="10" r="7.3"/><path d="M4.8 15.2L15.2 4.8"/>',
  play: '<path d="M6.5 4.5l9 5.5-9 5.5z"/>', flask: '<path d="M8 2.8h4M8.6 2.8v5L4 15.6a1.2 1.2 0 0 0 1 1.7h10a1.2 1.2 0 0 0 1-1.7l-4.6-7.8v-5"/><path d="M6 12.5h8"/>', bulb: '<path d="M7.2 14.2h5.6M7.8 16.8h4.4M6.6 12c-1.3-1-2.1-2.5-2.1-4.2a5.5 5.5 0 0 1 11 0c0 1.7-.8 3.2-2.1 4.2l-.4 2.2H7z"/>',
  pin: '<path d="M10 17.5s5.5-5.2 5.5-9.3a5.5 5.5 0 0 0-11 0c0 4.1 5.5 9.3 5.5 9.3z"/><circle cx="10" cy="8.2" r="2"/>', list: '<path d="M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01"/>',
  useradd: '<circle cx="8" cy="6.5" r="3"/><path d="M2.8 16.5c.6-3.1 2.6-4.6 5.2-4.6s4.6 1.5 5.2 4.6M15.5 6v5M13 8.5h5"/>', eye: '<path d="M1.8 10S4.8 4.5 10 4.5 18.2 10 18.2 10 15.2 15.5 10 15.5 1.8 10 1.8 10z"/><circle cx="10" cy="10" r="2.5"/>',
  menu: '<path d="M3 5.5h14M3 10h14M3 14.5h14"/>', ext: '<path d="M11.5 3.5h5v5M16.5 3.5L9 11M14.5 11.5v4.5a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V6a.5.5 0 0 1 .5-.5h4.5"/>',
  clock: '<circle cx="10" cy="10" r="7.3"/><path d="M10 5.8V10l2.8 1.8"/>', cloud: '<path d="M5.8 15.5a3.6 3.6 0 0 1-.5-7.2 4.8 4.8 0 0 1 9.3 1 3.1 3.1 0 0 1-.3 6.2z"/>', server: '<rect x="3.5" y="3" width="13" height="5.5" rx="1"/><rect x="3.5" y="11.5" width="13" height="5.5" rx="1"/><path d="M6.5 5.8h.01M6.5 14.2h.01"/>',
  fingerprint: '<path d="M6 16c1.2-1.7 1.8-3.8 1.8-6a2.2 2.2 0 0 1 4.4 0c0 2.6-.6 5-1.8 7"/><path d="M4 12.5c.4-1 .6-1.9.6-2.9a5.4 5.4 0 0 1 10.8 0c0 2.4-.4 4.6-1.2 6.6"/><path d="M10 10c0 2.6-.8 5-2.2 7"/>',
  ticket: '<path d="M3 6.5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v2a1.5 1.5 0 0 0 0 3v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a1.5 1.5 0 0 0 0-3z"/><path d="M12 5.5v9" stroke-dasharray="1.5 1.5"/>',
  arrowr: '<path d="M3.5 10h13M12 5.5l4.5 4.5-4.5 4.5"/>', domain: '<path d="M3 5.5h14v9H3z"/><path d="M6 8.5h3M6 11h6"/>', license: '<rect x="3" y="4" width="14" height="12" rx="1.2"/><path d="M6.5 8h7M6.5 11h4"/><circle cx="14" cy="12.5" r="1.4"/>',
  sparkle: '<path d="M10 2.5l1.5 4.5 4.5 1.5-4.5 1.5L10 14.5 8.5 10 4 8.5l4.5-1.5z"/>', hybrid: '<rect x="2.5" y="10" width="6.5" height="6" rx="1"/><path d="M12.2 9.8a2.8 2.8 0 0 1-.3-5.6 3.8 3.8 0 0 1 7.2 1 2.4 2.4 0 0 1-.2 4.6z"/><path d="M9 13h2.5a1.5 1.5 0 0 0 1.5-1.5v-1.6"/>',
};
const ic = (n, cls = '') => `<svg class="ent-ic ${cls}" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${IC[n] || IC.info}</svg>`;
X.ic = ic; X.IC = IC;

// ===================================================================== composants
const H_ = X.h = {
  esc, ic, fdt, fday, ago, initials, avColor,
  btn: (label, a, o = {}) => `<button type="button" class="ent-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${o.go ? `data-go="${esc(o.go)}"` : `data-a="${esc(a)}"`} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''}>${o.icon ? ic(o.icon) : ''}<span>${label}</span></button>`,
  cmd: items => `<div class="ent-cmd" role="toolbar">${items.filter(Boolean).map(it => it === '|' ? '<span class="ent-cmd-sep"></span>' : `<button type="button" class="ent-cbtn ${it.cls || ''}" ${it.go ? `data-go="${esc(it.go)}"` : `data-a="${esc(it.a || 'noop')}"`} ${it.x != null ? `data-x="${esc(it.x)}"` : ''} ${it.dis ? 'disabled' : ''} ${it.title ? `title="${esc(it.title)}"` : ''}>${ic(it.i || 'info')}<span>${it.t}</span>${it.menu ? ic('chev', 'sm') : ''}</button>`).join('')}</div>`,
  tabs: (list, active, a, x = '') => `<div class="ent-tabs" role="tablist">${list.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === active}" class="${k === active ? 'on' : ''}" data-a="${a}" data-x="${esc(x + k)}">${t}</button>`).join('')}</div>`,
  link: (t, go, o = {}) => `<a class="ent-link ${o.cls || ''}" href="javascript:void 0" ${go ? `data-go="${esc(go)}"` : ''} ${o.a ? `data-a="${esc(o.a)}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''}>${t}</a>`,
  field: (label, inner, o = {}) => `<div class="ent-field ${o.cls || ''}"><label class="ent-flabel">${label}${o.req ? '<span class="ent-req">*</span>' : ''}${o.info ? `<span class="ent-finfo" title="${esc(o.info)}">${ic('info', 'sm')}</span>` : ''}</label><div class="ent-fctl">${inner}${o.help ? `<div class="ent-fhelp">${o.help}</div>` : ''}${o.err ? `<div class="ent-ferr">${ic('err', 'sm')}${o.err}</div>` : ''}</div></div>`,
  inp: (k, v, o = {}) => `<input class="ent-inp ${o.cls || ''}" type="${o.type || 'text'}" data-k="${esc(k)}" value="${esc(v == null ? '' : v)}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.live ? 'data-live' : ''} ${o.dis ? 'disabled' : ''} ${o.num ? 'data-num' : ''} autocomplete="off" spellcheck="false" ${o.aria ? `aria-label="${esc(o.aria)}"` : ''}>`,
  area: (k, v, o = {}) => `<textarea class="ent-inp ent-area ${o.cls || ''}" data-k="${esc(k)}" ${o.live ? 'data-live' : ''} ${o.dis ? 'disabled' : ''} rows="${o.rows || 3}" spellcheck="false" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}>${esc(v || '')}</textarea>`,
  sel: (k, v, opts, o = {}) => `<div class="ent-selw ${o.cls || ''}"><select class="ent-sel" data-k="${esc(k)}" ${o.dis ? 'disabled' : ''} ${o.num ? 'data-num' : ''} ${o.aria ? `aria-label="${esc(o.aria)}"` : ''}>${opts.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${ic('chev', 'sm')}</div>`,
  chk: (k, on, label, o = {}) => `<label class="ent-chk ${o.dis ? 'dis' : ''} ${o.cls || ''}"><input type="checkbox" data-k="${esc(k)}" ${o.arr != null ? `data-arr="${esc(o.arr)}"` : ''} ${on ? 'checked' : ''} ${o.dis ? 'disabled' : ''}><span class="ent-box">${ic('check')}</span><span class="ent-chkl">${label}</span></label>`,
  rad: (k, v, opts, o = {}) => `<div class="ent-rads ${o.inline ? 'inline' : ''}" role="radiogroup">${opts.map(([val, t, sub]) => `<label class="ent-rad ${o.dis ? 'dis' : ''}"><input type="radio" name="${esc(k)}${o.uid || ''}" data-k="${esc(k)}" value="${esc(val)}" ${String(val) === String(v) ? 'checked' : ''} ${o.dis ? 'disabled' : ''}><span class="ent-dot"></span><span class="ent-radl">${t}${sub ? `<small>${sub}</small>` : ''}</span></label>`).join('')}</div>`,
  tgl: (k, on, o = {}) => `<label class="ent-tgl ${o.dis ? 'dis' : ''}"><input type="checkbox" data-k="${esc(k)}" ${on ? 'checked' : ''} ${o.dis ? 'disabled' : ''}><span class="ent-track"><span class="ent-thumb"></span></span><span>${on ? (o.on || 'Activé') : (o.off || 'Désactivé')}</span></label>`,
  seg: (k, v, opts, o = {}) => `<div class="ent-seg ${o.cls || ''}" role="radiogroup">${opts.map(([val, t]) => `<button type="button" role="radio" aria-checked="${String(val) === String(v)}" class="${String(val) === String(v) ? 'on' : ''}" data-a="setk" data-x="${esc(k + '=' + val)}" ${o.dis ? 'disabled' : ''}>${t}</button>`).join('')}</div>`,
  yesno: (k, v, o = {}) => H_.seg(k, v ? 'true' : 'false', [['true', o.yes || 'Oui'], ['false', o.no || 'Non']], o),
  banner: (kind, html, o = {}) => `<div class="ent-bar ${kind} ${o.cls || ''}">${ic(kind === 'warn' ? 'warn' : kind === 'err' ? 'err' : kind === 'ok' ? 'ok' : kind === 'lock' ? 'lock' : 'info')}<div class="ent-bart">${html}</div>${o.act ? `<div class="ent-bara">${o.act}</div>` : ''}${o.close ? `<button type="button" class="ent-x" data-a="${o.close}" aria-label="Fermer">${ic('x')}</button>` : ''}</div>`,
  st: (kind, t) => `<span class="ent-st ${kind}">${ic(kind === 'ok' ? 'ok' : kind === 'err' ? 'err' : kind === 'warn' ? 'warn' : kind === 'off' ? 'block' : kind === 'ro' ? 'eye' : 'info')}${t}</span>`,
  av: (name, o = {}) => `<span class="ent-av ${o.cls || ''}" style="--av:${avColor(name)}">${esc(initials(name))}</span>`,
  appTile: (a, o = {}) => `<span class="ent-apptile ${o.cls || ''}" style="--ac:${a.color || '#5c2d91'}">${esc(initials(a.name.replace(/^(Palo Alto Networks|Microsoft) - ?/, '')) || 'A')}</span>`,
  kv: (rows, o = {}) => `<dl class="ent-kv ${o.cls || ''}">${rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '<span class="ent-mut">—</span>' : v}</dd>`).join('')}</dl>`,
  card: (title, body, o = {}) => `<section class="ent-card ${o.cls || ''}">${title ? `<header>${o.icon ? ic(o.icon) : ''}<h3>${title}</h3>${o.right || ''}</header>` : ''}<div class="ent-cardb">${body}</div></section>`,
  copyv: v => `<span class="ent-copyv"><span>${esc(v)}</span><button type="button" class="ent-ib" data-a="copy" data-x="${esc(v)}" title="Copier dans le Presse-papiers" aria-label="Copier">${ic('copy')}</button></span>`,
  chip: (t, a, x) => `<span class="ent-chip">${t}${a ? `<button type="button" data-a="${a}" data-x="${esc(x)}" aria-label="Retirer">${ic('x')}</button>` : ''}</span>`,
  pill: (label, k, v, opts) => `<label class="ent-pill"><span>${label} :</span><select data-k="${esc(k)}">${opts.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${ic('chev', 'sm')}</label>`,
  search: (k, v, ph = 'Rechercher') => `<div class="ent-search">${ic('search')}<input type="search" data-k="${esc(k)}" data-live value="${esc(v || '')}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off" spellcheck="false"></div>`,
  table: (o) => {
    const { cols, rows, sel, empty = 'Aucun résultat.', go, limit, more } = o;
    const shown = limit ? rows.slice(0, limit) : rows;
    const head = `<tr>${sel ? `<th class="ent-tsel"><label class="ent-chk"><input type="checkbox" data-a="selall" data-x="${esc(sel.key)}" ${rows.length && rows.every(r => sel.set.has(r.id)) ? 'checked' : ''} aria-label="Tout sélectionner"><span class="ent-box">${ic('check')}</span></label></th>` : ''}${cols.map(c => `<th style="${c.w ? `width:${c.w}` : ''}">${c.t}${c.sort ? ic('chev', 'sm sort') : ''}</th>`).join('')}</tr>`;
    const body = shown.length ? shown.map(r => `<tr class="${go ? 'ent-rowgo' : ''} ${r._cls || ''}" ${go ? `data-go="${esc(go(r))}"` : ''} ${o.rowA ? `data-a="${o.rowA}" data-x="${esc(r.id)}"` : ''}>${sel ? `<td class="ent-tsel" data-stop><label class="ent-chk"><input type="checkbox" data-a="selone" data-x="${esc(sel.key + '|' + r.id)}" ${sel.set.has(r.id) ? 'checked' : ''} aria-label="Sélectionner"><span class="ent-box">${ic('check')}</span></label></td>` : ''}${cols.map(c => `<td>${c.r(r)}</td>`).join('')}</tr>`).join('') : `<tr class="ent-empty"><td colspan="${cols.length + (sel ? 1 : 0)}">${empty}</td></tr>`;
    return `<div class="ent-tablew"><table class="ent-table ${o.cls || ''}"><thead>${head}</thead><tbody>${body}</tbody></table>${limit && rows.length > limit ? `<div class="ent-more">${H_.btn('Charger plus', more || 'more', { x: o.moreX || '' })}<span class="ent-mut">${limit} sur ${rows.length} affichés</span></div>` : ''}</div>`;
  },
  lockBox: (title, body, act) => `<div class="ent-lockbox">${ic('lock', 'big')}<h3>${title}</h3><p>${body}</p>${act || ''}</div>`,
  steps: list => `<ol class="ent-steps">${list.map(([t, ok, d]) => `<li class="${ok === true ? 'ok' : ok === false ? 'ko' : 'na'}">${ic(ok === true ? 'ok' : ok === false ? 'err' : 'info')}<div><b>${t}</b>${d ? `<span>${d}</span>` : ''}</div></li>`).join('')}</ol>`,
};
const h = H_;

// ===================================================================== registres
const PG = X.pages = X.pages || {};      // tête de route → (V, parts) => page
const PN = X.panels = X.panels || {};    // panneaux latéraux
const A = X.actions = X.actions || {};   // actions (V, x, el, e)
X.ROUTE_URL = X.ROUTE_URL || {};

// ===================================================================== navigation de gauche
const NAV = () => [
  { k: 'home', t: 'Accueil', i: 'home', c: 'blue', go: 'home' },
  { k: 'whatsnew', t: 'Nouveautés', i: 'news', c: 'blue', go: 'whatsnew' },
  { k: 'diag', t: 'Diagnostiquer et résoudre les problèmes', i: 'diag', c: 'blue', go: 'diag' },
  { sec: 'fav', t: 'Favoris', i: 'star', c: 'gold', items: [] },
  { sec: 'entra', t: 'Entra ID', i: 'sparkle', c: 'blue', items: [
    { k: 'overview', t: 'Vue d\'ensemble', go: 'overview' }, { k: 'users', t: 'Utilisateurs', go: 'users' }, { k: 'groups', t: 'Groupes', go: 'groups' },
    { k: 'devices', t: 'Appareils', go: 'devices' }, { k: 'apps', t: 'Applications d\'entreprise', go: 'apps' }, { k: 'appregs', t: 'Inscriptions d\'applications', go: 'appregs' },
    { k: 'roles', t: 'Rôles et administrateurs', go: 'roles' }, { k: 'authm', t: 'Méthodes d\'authentification', go: 'authm/policies' }, { k: 'sspr', t: 'Réinitialisation du mot de passe', go: 'sspr' },
    { k: 'ca', t: 'Accès conditionnel', go: 'ca/overview' }, { k: 'connect', t: 'Entra Connect', go: 'connect' }, { k: 'domains', t: 'Noms de domaine personnalisés', go: 'domains' },
    { k: 'licenses', t: 'Licences', go: 'licenses' },
    { sub: 'mon', t: 'Surveillance et intégrité', items: [{ k: 'signins', t: 'Journaux de connexion', go: 'signins' }, { k: 'audit', t: 'Journaux d\'audit', go: 'audit' }, { k: 'provlogs', t: 'Journaux d\'approvisionnement', go: 'provlogs' }, { k: 'regdetails', t: 'Détails de l\'inscription des utilisateurs', go: 'authm/regdetails' }] },
  ] },
  { sec: 'idp', t: 'ID Protection', i: 'shield', c: 'teal', items: [{ k: 'idp', t: 'Tableau de bord', go: 'idp' }, { k: 'idp-users', t: 'Utilisateurs à risque', go: 'idp/users' }, { k: 'idp-signins', t: 'Connexions à risque', go: 'idp/signins' }] },
  { sec: 'gov', t: 'ID Governance', i: 'gov', c: 'purple', items: [{ k: 'gov', t: 'Tableau de bord', go: 'gov' }, { k: 'pim', t: 'Privileged Identity Management', go: 'pim' }, { k: 'reviews', t: 'Révisions d\'accès', go: 'gov/reviews' }, { k: 'lcw', t: 'Workflows de cycle de vie', go: 'gov/lcw' }] },
  { sec: 'vid', t: 'Verified ID', i: 'verified', c: 'green', items: [{ k: 'vid', t: 'Vue d\'ensemble', go: 'verified' }] },
  { sec: 'gsa', t: 'Global Secure Access', i: 'globe', c: 'blue', items: [{ k: 'gsa', t: 'Tableau de bord', go: 'gsa' }] },
];
const NAV_KEY = r => {
  const p = r.split('/'); const m = { user: 'users', newuser: 'users', group: 'groups', newgroup: 'groups', role: 'roles', device: 'devices', devsettings: 'devices', app: 'apps', gallery: 'apps', appreg: 'appregs', newappreg: 'appregs', cloudsync: 'connect', authm: p[1] === 'regdetails' ? 'regdetails' : 'authm', ca: 'ca', idp: p[1] ? 'idp-' + p[1] : 'idp', gov: p[1] === 'reviews' ? 'reviews' : p[1] === 'lcw' ? 'lcw' : 'gov', verified: 'vid' };
  return m[p[0]] || p[0];
};

// ===================================================================== montage
X.mount = function (el, ctx) {
  const L = ctx.L;
  L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { d: {}, panel: null, panels: [], dlg: null, menu: null, toasts: [], notifs: [], navOpen: null, sec: { entra: true, mon: true, idp: false, gov: false, fav: false, vid: false, gsa: false }, sel: {}, lim: {}, q: '', search: '' };
  const root = document.createElement('div'); root.className = 'ent'; root.setAttribute('data-ent', '');
  el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, h, X, Q, root };
  V.d = ui.d;
  V.dget = (path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ui.d);
  V.dset = (path, val) => { const ks = path.split('.'); let o = ui.d; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = val; };
  V.route = () => L.ui.route;
  V.go = (r, o = {}) => { if (!o.keepPanel) { ui.panel = null; ui.panels = []; L.ui.panel = null; } ui.menu = null; ui.search = ''; L.ui.route = r; render(); emitUrl(); ctx.changed && ctx.changed(); const c = root.querySelector('.ent-content'); if (c && !o.keepScroll) c.scrollTop = 0; };
  V.act = (op, a, okMsg) => { try { const r = X.act(L, op, a); if (okMsg) V.toast(okMsg[0], okMsg[1], 'ok'); ctx.changed && ctx.changed(); return r; } catch (e) { V.toast('Échec de l\'opération', esc(e.message), 'err'); return undefined; } };
  V.try = (f, title) => { try { const r = f(); ctx.changed && ctx.changed(); return r; } catch (e) { V.toast(title || 'Échec de l\'opération', esc(e.message), 'err'); return undefined; } };
  V.toast = (title, body, kind = 'info') => {
    const t = { id: Math.random().toString(36).slice(2), title, body, kind, at: X.now(L) };
    ui.toasts.push(t); ui.notifs.unshift(t); if (ui.notifs.length > 30) ui.notifs.length = 30;
    renderToasts();
    setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); renderToasts(); }, kind === 'err' ? 9000 : 5200);
    if (ctx.toast && kind === 'err') { /* la coquille peut aussi afficher ses propres toasts */ }
  };
  const syncPanel = () => { L.ui.panel = ui.panel ? { kind: ui.panel.kind, arg: typeof ui.panel.arg === 'string' ? ui.panel.arg : null, tab: ui.panel.tab || null } : null; ctx.changed && ctx.changed(); };
  V.open = (kind, arg, o = {}) => { const p = { kind, arg, tab: o.tab || null }; if (o.stack) ui.panels.push(ui.panel); else ui.panels = []; ui.panel = p; render(); syncPanel(); };
  V.closePanel = () => { ui.panel = ui.panels.pop() || null; render(); syncPanel(); };
  V.syncPanel = syncPanel;
  V.dialog = (d) => { ui.dlg = d; render(); };
  V.render = () => render();
  V.event = (name, data = {}) => { if (!L.events.some(e => e.name === name && JSON.stringify(Object.assign({}, e, { t: 0 })) === JSON.stringify(Object.assign({ name }, data, { t: 0 })))) { try { X.act(L, 'event', Object.assign({ name }, data)); } catch (e) { /* */ } ctx.changed && ctx.changed(); } };
  V.me = () => L.users.find(u => u.id === L.me);
  const emitUrl = () => { const r = L.ui.route; const head = r.split('/')[0]; const f = X.ROUTE_URL[head]; const url = 'entra.microsoft.com/#' + (typeof f === 'function' ? f(r.split('/'), L) : f || 'home'); ctx.setUrl && ctx.setUrl(url); };

  // ---------- rendu
  function pageOf(r) {
    const parts = r.split('/'); const f = PG[parts[0]];
    let p; try { p = f ? f(V, parts) : null; } catch (e) { console.error(e); p = { title: 'Erreur', body: h.banner('err', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)) }; }
    return p || PG.notfound(V, parts);
  }
  function navHTML(active) {
    const item = (it, depth) => `<button type="button" class="ent-ni d${depth} ${it.k === active ? 'on' : ''}" data-go="${esc(it.go)}" ${it.k === active ? 'aria-current="page"' : ''}>${it.i ? ic(it.i, 'c-' + (it.c || 'blue')) : '<span class="ent-nidot"></span>'}<span>${it.t}</span></button>`;
    return NAV().map(n => {
      if (n.sec) {
        const open = ui.sec[n.sec];
        const inner = n.sec === 'fav' ? `<div class="ent-nempty">Aucun favori pour l'instant</div>` : n.items.map(it => it.sub ? `<button type="button" class="ent-ni d1 ent-nsub" data-a="navsec" data-x="${it.sub}" aria-expanded="${!!ui.sec[it.sub]}"><span class="ent-nidot"></span><span>${it.t}</span>${ic('chev', 'sm ent-chev ' + (ui.sec[it.sub] ? 'open' : ''))}</button>${ui.sec[it.sub] ? it.items.map(x => item(x, 2)).join('') : ''}` : item(it, 1)).join('');
        return `<div class="ent-nsec"><button type="button" class="ent-ni ent-nhead" data-a="navsec" data-x="${n.sec}" aria-expanded="${!!open}">${ic(n.i, 'c-' + n.c)}<span>${n.t}</span>${ic('chev', 'sm ent-chev ' + (open ? 'open' : ''))}</button>${open ? `<div class="ent-nitems">${inner}</div>` : ''}</div>`;
      }
      return item(n, 0);
    }).join('') + `<div class="ent-nsec ent-nhelp"><div class="ent-nlab">Besoin d'aide ?</div>${item({ k: 'diag2', t: 'Learn et support', i: 'help', c: 'gray', go: 'learn' }, 0)}</div>`;
  }
  function headerHTML() {
    const me = V.me(); const n = ui.notifs.length;
    const sugg = ui.search.trim().length > 1 ? globalSearch(ui.search) : null;
    return `<header class="ent-top">
      <button type="button" class="ent-ib ent-burger" data-a="burger" aria-label="Afficher/masquer le menu du portail">${ic('menu')}</button>
      <div class="ent-brand"><span class="ent-brandt">Centre d'administration Microsoft Entra</span><span class="ent-simtag" title="Console simulée dans Uptime : aucune donnée réelle, aucune connexion à Microsoft.">Simulation</span></div>
      <div class="ent-gsearch">${ic('search')}<input type="search" data-k="__gsearch" value="${esc(ui.search)}" placeholder="Rechercher des ressources, des services et des documents (G+/)" aria-label="Rechercher" autocomplete="off" spellcheck="false">${sugg ? `<div class="ent-gsugg" role="listbox">${sugg.length ? sugg.map(s => `<button type="button" data-go="${esc(s.go)}" role="option">${ic(s.i)}<span><b>${esc(s.t)}</b><small>${esc(s.k)}</small></span></button>`).join('') : '<div class="ent-mut ent-gs-none">Aucun résultat.</div>'}</div>` : ''}</div>
      <div class="ent-topr">
        <button type="button" class="ent-simbtn" data-a="sim" title="Outil du labo : simuler une tentative de connexion d'un utilisateur">${ic('flask')}<span>Simuler une connexion</span></button>
        <button type="button" class="ent-ib ent-topi" data-a="notifs" aria-label="Notifications">${ic('bell')}${n ? `<span class="ent-badge">${Math.min(9, n)}</span>` : ''}</button>
        <button type="button" class="ent-ib ent-topi" data-a="noop" aria-label="Paramètres">${ic('gear')}</button>
        <button type="button" class="ent-ib ent-topi" data-go="learn" aria-label="Aide et support">${ic('help')}</button>
        <button type="button" class="ent-ib ent-topi" data-a="noop" aria-label="Commentaires">${ic('smile')}</button>
        <div class="ent-acct" title="${esc(me.upn)}"><span class="ent-accttx"><b>${esc(me.upn)}</b><small>AURORA (${esc(X.DOMAIN.toUpperCase())})</small></span>${h.av(me.displayName, { cls: 'sm' })}</div>
      </div>
      ${ui.menu === 'notifs' ? `<div class="ent-notifs"><header><b>Notifications</b>${n ? h.link('Tout ignorer', null, { a: 'clearnotifs' }) : ''}</header>${n ? ui.notifs.map(t => `<div class="ent-notif ${t.kind}">${ic(t.kind === 'ok' ? 'ok' : t.kind === 'err' ? 'err' : 'info')}<div><b>${t.title}</b><p>${t.body || ''}</p><small>${ago(L, t.at)}</small></div></div>`).join('') : '<p class="ent-mut">Aucune nouvelle notification.</p>'}</div>` : ''}
    </header>`;
  }
  function globalSearch(q) {
    const n = norm(q); const out = [];
    const pages = [['Utilisateurs', 'users', 'user'], ['Groupes', 'groups', 'users'], ['Accès conditionnel', 'ca/overview', 'ca'], ['Méthodes d\'authentification', 'authm/policies', 'key'], ['Journaux de connexion', 'signins', 'log'], ['Journaux d\'audit', 'audit', 'log'], ['Rôles et administrateurs', 'roles', 'role'], ['Applications d\'entreprise', 'apps', 'apps'], ['Inscriptions d\'applications', 'appregs', 'appreg'], ['Appareils', 'devices', 'device'], ['Entra Connect', 'connect', 'sync'], ['Privileged Identity Management', 'pim', 'gov'], ['Emplacements nommés', 'ca/locations', 'pin'], ['What If', 'ca/whatif', 'bulb'], ['Paramètres de sécurité par défaut', 'overview/props', 'shield'], ['Forces d\'authentification', 'authm/strengths', 'key'], ['ID Protection', 'idp', 'shield'], ['Synchronisation cloud', 'connect/cloud', 'sync']];
    for (const [t, go, i] of pages) if (norm(t).includes(n)) out.push({ t, go, i, k: 'Service' });
    for (const u of L.users) { if (out.length > 9) break; if (!u.deleted && (norm(u.displayName).includes(n) || norm(u.upn).includes(n))) out.push({ t: u.displayName, go: 'user/' + u.id, i: 'user', k: 'Utilisateur · ' + u.upn }); }
    for (const g of L.groups) { if (out.length > 11) break; if (!g.deleted && norm(g.name).includes(n)) out.push({ t: g.name, go: 'group/' + g.id, i: 'users', k: 'Groupe' }); }
    for (const a of L.apps) if (norm(a.name).includes(n) && out.length < 13) out.push({ t: a.name, go: 'app/' + a.id, i: 'apps', k: 'Application d\'entreprise' });
    return out.slice(0, 10);
  }
  function crumbsHTML(cr) { return `<nav class="ent-crumbs" aria-label="Fil d'Ariane">${cr.map(([t, go], i) => (i ? ic('chevr', 'sm') : '') + (go ? `<a href="javascript:void 0" data-go="${esc(go)}">${esc(t)}</a>` : `<span>${esc(t)}</span>`)).join('')}</nav>`; }
  function menuHTML(m) {
    return `<aside class="ent-rmenu" aria-label="Menu de la ressource">${m.search !== false ? `<div class="ent-rsearch">${ic('search')}<span>Rechercher</span><span class="ent-kbd">«</span></div>` : ''}${m.items.map(it => it[0] === 'sep' ? `<div class="ent-rsep">${it[1] ? `<span>${it[1]}</span>` : ''}${it[1] ? ic('chev', 'sm') : ''}</div>` : `<button type="button" class="ent-ri ${it[0] === m.active ? 'on' : ''}" ${it[3] ? `data-go="${esc(it[3])}"` : 'data-a="noop"'} ${it[4] ? 'disabled' : ''}>${ic(it[2] || 'info', 'c-' + (it[5] || 'blue'))}<span>${it[1]}</span></button>`).join('')}</aside>`;
  }
  function panelHTML() {
    const p = ui.panel; if (!p) return '';
    const f = PN[p.kind]; let d;
    try { d = f ? f(V, p.arg, p) : { title: 'Panneau', body: '' }; } catch (e) { console.error(e); d = { title: 'Erreur', body: h.banner('err', esc(e.message)) }; }
    return `<div class="ent-scrim" data-a="closepanel"></div><aside class="ent-panel ${d.wide ? 'wide' : ''} ${d.xwide ? 'xwide' : ''}" role="dialog" aria-label="${esc(d.title)}"><header class="ent-ph">${ui.panels.length ? `<button type="button" class="ent-ib" data-a="closepanel" aria-label="Retour">${ic('chevl')}</button>` : ''}<div><h2>${d.title}</h2>${d.sub ? `<p>${d.sub}</p>` : ''}</div><button type="button" class="ent-ib ent-pclose" data-a="closepanel" aria-label="Fermer">${ic('x')}</button></header><div class="ent-pb">${d.body}</div>${d.foot ? `<footer class="ent-pf">${d.foot}</footer>` : ''}</aside>`;
  }
  function dlgHTML() {
    const d = ui.dlg; if (!d) return '';
    return `<div class="ent-scrim dlg"></div><div class="ent-dlg" role="alertdialog" aria-label="${esc(d.title)}"><h2>${d.icon ? ic(d.icon) : ''}${d.title}</h2><div class="ent-dlgb">${d.body}</div><footer>${d.ok ? h.btn(d.okT || 'Oui', 'dlgok', { pri: true, dis: d.okDis && d.okDis(V) }) : ''}${h.btn(d.cancelT || 'Non', 'dlgno')}</footer></div>`;
  }
  function renderToasts() { const t = root.querySelector('.ent-toasts'); if (!t) return; t.innerHTML = ui.toasts.map(x => `<div class="ent-toast ${x.kind}" role="status">${ic(x.kind === 'ok' ? 'ok' : x.kind === 'err' ? 'err' : 'info')}<div><b>${x.title}</b>${x.body ? `<p>${x.body}</p>` : ''}</div><button type="button" class="ent-x" data-a="toastx" data-x="${x.id}" aria-label="Fermer">${ic('x')}</button></div>`).join(''); }
  function render() {
    const ae = document.activeElement; let fk = null, fs = null, fe = null, fsel = null;
    if (ae && root.contains(ae) && ae.dataset && (ae.dataset.k != null)) { fk = ae.dataset.k + '|' + (ae.dataset.arr || ae.value || ''); if (ae.type === 'checkbox' || ae.type === 'radio') fk = ae.dataset.k + '|' + (ae.dataset.arr || ae.value); else fk = ae.dataset.k + '|'; try { fs = ae.selectionStart; fe = ae.selectionEnd; } catch (e) { /* */ } }
    if (ae && root.contains(ae) && !fk && ae.dataset && ae.dataset.a) fsel = ae.dataset.a + '|' + (ae.dataset.x || '');
    const sc = {}; root.querySelectorAll('[data-scroll]').forEach(n => { sc[n.dataset.scroll] = n.scrollTop; });
    const r = L.ui.route; const p = pageOf(r); const nk = NAV_KEY(r);
    const w = root.clientWidth || 1200;
    const navCollapsed = ui.navOpen == null ? w < 1200 : !ui.navOpen;
    root.classList.toggle('navc', navCollapsed); root.classList.toggle('narrow', w < 760);
    root.innerHTML = `${headerHTML()}<div class="ent-body"><nav class="ent-nav" data-scroll="nav" aria-label="Navigation du portail">${navHTML(nk)}</nav>${navCollapsed && ui.navOpen === true ? '' : ''}
      <main class="ent-main">${crumbsHTML(p.crumbs || [['Accueil', 'home']])}
        <div class="ent-blade ${p.cls || ''}">
          <div class="ent-bhead">${p.icon ? `<span class="ent-bicon c-${p.ic || 'blue'}">${ic(p.icon)}</span>` : ''}<div class="ent-btitle"><h1>${p.title}${p.dots !== false ? `<button type="button" class="ent-ib ent-dots" data-a="noop" aria-label="Plus d'options">${ic('more')}</button>` : ''}</h1>${p.sub ? `<p>${p.sub}</p>` : ''}</div>${p.close ? `<button type="button" class="ent-ib ent-bclose" data-go="${esc(p.close)}" aria-label="Fermer">${ic('x')}</button>` : ''}</div>
          <div class="ent-bbody">${p.menu ? menuHTML(p.menu) : ''}<div class="ent-content ${p.menu ? 'withmenu' : ''} ${p.pad === false ? 'nopad' : ''}" data-scroll="content">${p.cmds || ''}<div class="ent-cin">${p.body}</div></div></div>
          ${p.foot ? `<footer class="ent-bfoot">${p.foot}</footer>` : ''}
        </div>
      </main></div>${panelHTML()}${dlgHTML()}<div class="ent-toasts" aria-live="polite"></div>`;
    renderToasts();
    root.querySelectorAll('[data-scroll]').forEach(n => { if (sc[n.dataset.scroll] != null) n.scrollTop = sc[n.dataset.scroll]; });
    if (fk) { const [k, v] = fk.split('|'); const cand = [...root.querySelectorAll('[data-k]')].find(n => n.dataset.k === k && (!v || (n.dataset.arr || n.value) === v || n.type === 'text' || n.type === 'search' || n.tagName === 'TEXTAREA')); if (cand) { cand.focus({ preventScroll: true }); try { if (fs != null && cand.setSelectionRange) cand.setSelectionRange(fs, fe); } catch (e) { /* */ } } }
    else if (fsel) { const [a, x] = fsel.split('|'); const cand = [...root.querySelectorAll('[data-a]')].find(n => n.dataset.a === a && (n.dataset.x || '') === x); if (cand) cand.focus({ preventScroll: true }); }
  }
  V._render = render;

  // ---------- événements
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
  // Un champ texte validé au moment où l'on clique ailleurs (bouton, autre champ) : rendre APRÈS le clic,
  // sinon l'élément visé est remplacé entre mousedown et mouseup et le clic (ou la saisie) est perdu.
  let pdown = false, soonT = 0;
  const onPDown = () => { pdown = true; }, onPUp = () => { pdown = false; };
  const renderSoon = () => { clearTimeout(soonT); const go = () => { clearTimeout(soonT); soonT = setTimeout(() => { if (root.isConnected) render(); }, 0); }; if (pdown) G.addEventListener('pointerup', go, { once: true }); else go(); };
  const onChange = e => {
    const t = e.target; if (!t.dataset || t.dataset.k == null || t.dataset.k === '__gsearch') return;
    if (t.type === 'text' || t.type === 'search' || t.tagName === 'TEXTAREA' || t.type === 'number') { if (t.dataset.live == null) { V.dset(t.dataset.k, t.dataset.num != null ? +t.value : t.value); renderSoon(); } return; }
    let v;
    if (t.type === 'checkbox') {
      if (t.dataset.arr != null) { const cur = (V.dget(t.dataset.k) || []).slice(); const i = cur.indexOf(t.dataset.arr); if (t.checked && i < 0) cur.push(t.dataset.arr); if (!t.checked && i >= 0) cur.splice(i, 1); v = cur; } else v = t.checked;
    } else v = t.value;
    if (t.dataset.num != null) v = +v;
    if (v === 'true') v = true; else if (v === 'false') v = false;
    V.dset(t.dataset.k, v);
    const hook = A['change:' + t.dataset.k.split('.')[0]]; if (hook) hook(V, t.dataset.k, v);
    render();
  };
  const onKey = e => {
    if (e.key === 'Escape') { if (ui.dlg) { ui.dlg = null; render(); } else if (ui.panel) { V.closePanel(); } else if (ui.search) { ui.search = ''; render(); } else if (ui.menu) { ui.menu = null; render(); } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) { const f = A[e.target.dataset.enter]; if (f) { e.preventDefault(); f(V, e.target.dataset.x, e.target, e); } }
  };
  root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('change', onChange); root.addEventListener('keydown', onKey); G.addEventListener('pointerdown', onPDown, true); G.addEventListener('pointerup', onPUp, true);
  let ro = null; if (typeof ResizeObserver !== 'undefined') { let lw = 0; ro = new ResizeObserver(() => { const w = root.clientWidth; if ((lw < 1200) !== (w < 1200) || (lw < 760) !== (w < 760)) { lw = w; render(); } else lw = w; }); ro.observe(root); }
  render(); emitUrl();
  X._last = { V, root };
  return {
    destroy() { clearTimeout(soonT); G.removeEventListener('pointerdown', onPDown, true); G.removeEventListener('pointerup', onPUp, true); root.removeEventListener('click', onClick); root.removeEventListener('input', onInput); root.removeEventListener('change', onChange); root.removeEventListener('keydown', onKey); if (ro) ro.disconnect(); el.innerHTML = ''; },
    go(r) { V.go(r); },
    refresh() { render(); },
    V,
  };
};

// ===================================================================== actions génériques
Object.assign(A, {
  noop: (V) => V.toast('Non disponible dans la simulation', 'Cette commande existe dans le vrai portail mais n\'est pas simulée ici.', 'info'),
  burger: (V) => { V.ui.navOpen = V.root.classList.contains('navc'); V.render(); },
  navsec: (V, k) => { V.ui.sec[k] = !V.ui.sec[k]; V.render(); },
  closepanel: (V) => V.closePanel(),
  toastx: (V, id) => { V.ui.toasts = V.ui.toasts.filter(t => t.id !== id); V.render(); },
  notifs: (V) => { V.ui.menu = V.ui.menu === 'notifs' ? null : 'notifs'; V.render(); },
  clearnotifs: (V) => { V.ui.notifs = []; V.ui.menu = null; V.render(); },
  copy: (V, x) => { try { navigator.clipboard && navigator.clipboard.writeText(x); } catch (e) { /* */ } V.toast('Copié dans le Presse-papiers', esc(x), 'ok'); },
  setk: (V, x) => { const i = x.indexOf('='); const k = x.slice(0, i); let v = x.slice(i + 1); if (v === 'true') v = true; else if (v === 'false') v = false; V.dset(k, v); const hook = A['change:' + k.split('.')[0]]; if (hook) hook(V, k, v); V.render(); },
  tab: (V, x) => { const [k, v] = x.split(':'); V.dset('_tab.' + k, v); V.render(); },
  selall: (V, key, el) => { const set = V.ui.sel[key] = V.ui.sel[key] || new Set(); const rows = (V.ui._rows || {})[key] || []; if (el.checked) rows.forEach(id => set.add(id)); else set.clear(); V.render(); },
  selone: (V, x, el) => { const [key, id] = x.split('|'); const set = V.ui.sel[key] = V.ui.sel[key] || new Set(); if (el.checked) set.add(id); else set.delete(id); V.render(); },
  more: (V, k) => { V.ui.lim[k] = (V.ui.lim[k] || 50) + 100; V.render(); },
  dlgok: (V) => { const d = V.ui.dlg; V.ui.dlg = null; if (d && d.ok) d.ok(V); V.render(); },
  dlgno: (V) => { V.ui.dlg = null; V.render(); },
});
X.sel = (V, key, rows) => { V.ui._rows = V.ui._rows || {}; V.ui._rows[key] = rows.map(r => r.id); return { key, set: V.ui.sel[key] = V.ui.sel[key] || new Set() }; };
X.tabOf = (V, k, def) => (V.d._tab && V.d._tab[k]) || def;

// ===================================================================== sélecteurs (panneaux de choix)
// arg = { what: 'users'|'groups'|'principals'|'roles'|'apps'|'locs', key: chemin du brouillon (tableau d'ids), multi, title, filter, done: action }
PN.picker = (V, o) => {
  const L = V.L; const q = norm(V.dget('_pick.q') || '');
  const cur = new Set(V.dget(o.key) || []);
  let list = [];
  if (o.what === 'users' || o.what === 'principals' || o.what === 'usersgroups') list = list.concat(L.users.filter(u => !u.deleted).map(u => ({ id: u.id, t: u.displayName, s: u.upn, kind: 'Utilisateur', av: u.displayName })));
  if (o.what === 'groups' || o.what === 'principals' || o.what === 'usersgroups') list = list.concat(L.groups.filter(g => !g.deleted && (!o.roleAssignable || g.roleAssignable) && (!o.assignedOnly || g.membership === 'assigned') && g.kind !== 'device').map(g => ({ id: g.id, t: g.name, s: g.desc || (g.membership === 'dynamic' ? 'Groupe dynamique' : 'Groupe'), kind: 'Groupe', grp: true })));
  if (o.what === 'roles') list = X.ROLE_DEFS.map(r => ({ id: r.id, t: r.name, s: r.desc, kind: 'Rôle intégré', role: true }));
  if (o.what === 'devices') list = L.devices.map(d => ({ id: d.id, t: d.name, s: d.os, kind: 'Appareil' }));
  if (o.exclude) list = list.filter(x => !o.exclude.includes(x.id));
  const shown = list.filter(x => !q || norm(x.t).includes(q) || norm(x.s).includes(q));
  const total = shown.length;
  const rows = shown.slice(0, 60).map(x => `<label class="ent-pick ${cur.has(x.id) ? 'on' : ''}"><input type="${o.multi === false ? 'radio' : 'checkbox'}" name="pick" data-a="pickt" data-x="${esc(x.id)}" ${cur.has(x.id) ? 'checked' : ''}>${x.grp ? `<span class="ent-av grp">${ic('users')}</span>` : x.role ? `<span class="ent-av role">${ic('role')}</span>` : V.h.av(x.av || x.t)}<span class="ent-pickt"><b>${esc(x.t)}</b><small>${esc(x.s || '')}</small></span><span class="ent-pickk">${x.kind}</span></label>`).join('');
  const chosen = [...cur].map(id => { const o2 = list.find(x => x.id === id) || { t: Q.name(L, id) }; return V.h.chip(esc(o2.t), 'pickt', id); }).join('');
  return {
    title: o.title || 'Sélectionner', sub: o.sub || '', wide: true,
    body: `${V.h.search('_pick.q', V.dget('_pick.q'), o.ph || 'Rechercher par nom ou adresse e-mail')}<div class="ent-mut ent-pickc">${total} résultat${total > 1 ? 's' : ''}${total > 60 ? ' (60 premiers affichés : affine la recherche)' : ''}</div><div class="ent-picklist">${rows || '<p class="ent-mut">Aucun résultat.</p>'}</div>${cur.size ? `<div class="ent-picksel"><b>Éléments sélectionnés (${cur.size})</b><div>${chosen}</div></div>` : ''}`,
    foot: V.h.btn('Sélectionner', 'pickdone', { pri: true }) + V.h.btn('Annuler', 'closepanel'),
  };
};
A.pickt = (V, id, el) => { const o = V.ui.panel.arg; const cur = (V.dget(o.key) || []).slice(); const i = cur.indexOf(id); if (o.multi === false) { V.dset(o.key, i >= 0 ? [] : [id]); } else { if (i >= 0) cur.splice(i, 1); else cur.push(id); V.dset(o.key, cur); } V.render(); };
A.pickdone = (V) => { const o = V.ui.panel.arg; V.dset('_pick.q', ''); V.closePanel(); if (o.done && A[o.done]) A[o.done](V, o.doneX); };
X.openPicker = (V, o) => { V.dset('_pick.q', ''); V.open('picker', o, { stack: !!V.ui.panel }); };

// ===================================================================== pages simples
X.ROUTE_URL.home = 'home'; X.ROUTE_URL.overview = 'view/Microsoft_AAD_IAM/TenantOverview.ReactView';
PG.notfound = (V, parts) => ({ crumbs: [['Accueil', 'home']], title: 'Page indisponible', body: h.banner('info', 'Cette page du portail n\'est pas reproduite dans la simulation. Utilise le menu de gauche.') });
const tenantCounts = L => ({ users: L.users.filter(u => !u.deleted).length, groups: L.groups.filter(g => !g.deleted).length, apps: L.apps.length, devices: L.devices.length });
const licenseName = L => L.tenant.p2 ? 'Microsoft Entra ID P2' + (L.tenant.p2 === 'trial' ? ' (essai)' : '') : 'Microsoft Entra ID P1';
PG.home = (V) => {
  const L = V.L, c = tenantCounts(L), t = L.tenant;
  const score = secureScore(L);
  return {
    crumbs: [], title: 'Accueil', icon: null, dots: false, cls: 'ent-home', pad: true,
    body: `<div class="ent-hero"><div class="ent-heroL"><span class="ent-tenantmark">${ic('sparkle')}</span><div><h2>${esc(t.name)}</h2><p>${esc(licenseName(L))} · ${esc(t.domain)}</p></div></div><div class="ent-heroR">${h.kv([['ID de locataire', h.copyv(t.id)], ['Domaine principal', esc(t.domain)]], { cls: 'compact' })}</div></div>
    <div class="ent-grid4">${[['Utilisateurs', c.users, 'user', 'users'], ['Groupes', c.groups, 'users', 'groups'], ['Applications', c.apps, 'apps', 'apps'], ['Appareils', c.devices, 'device', 'devices']].map(([n, v, i, go]) => `<button type="button" class="ent-stat" data-go="${go}">${ic(i, 'c-blue')}<span><b>${v}</b><small>${n}</small></span></button>`).join('')}</div>
    <div class="ent-grid2">
      ${h.card('Score d\'identité sécurisée', `<div class="ent-score"><div class="ent-ring" style="--p:${score.pct}"><b>${score.pct} %</b></div><div><p>Ton score reflète l'adoption des bonnes pratiques d'identité recommandées.</p><ul class="ent-reco">${score.items.slice(0, 4).map(i => `<li class="${i.ok ? 'ok' : ''}">${ic(i.ok ? 'ok' : 'warn')}<span>${i.t}</span></li>`).join('')}</ul></div></div>`, { icon: 'shield' })}
      ${h.card('Alertes', alerts(L).map(a => h.banner(a[0], a[1])).join('') || '<p class="ent-mut">Aucune alerte.</p>', { icon: 'bell' })}
    </div>
    <div class="ent-grid3">
      ${h.card('Accès rapide', `<div class="ent-quick">${[['Ajouter un utilisateur', 'newuser', 'useradd'], ['Créer un groupe', 'newgroup', 'users'], ['Nouvelle stratégie d\'accès conditionnel', 'ca/policy/new', 'ca'], ['Journaux de connexion', 'signins', 'log'], ['Méthodes d\'authentification', 'authm/policies', 'key'], ['Entra Connect', 'connect', 'sync']].map(([t2, go, i]) => `<button type="button" data-go="${go}">${ic(i, 'c-blue')}<span>${t2}</span></button>`).join('')}</div>`, { icon: 'arrowr' })}
      ${h.card('Licences', h.kv([['Microsoft 365 E3', `${L.users.filter(u => !u.deleted && u.licenses.includes('M365_E3')).length} / ${L.skus[0].total} attribuées`], ['Inclut', 'Microsoft Entra ID P1 (accès conditionnel, groupes dynamiques, Cloud Sync)'], ['Non inclus', 'Microsoft Entra ID P2 : PIM, ID Protection basée sur le risque, révisions d\'accès']].concat(L.tenant.p2 === 'trial' ? [['Essai', 'Microsoft Entra ID P2 — 30 jours']] : [])), { icon: 'license' })}
      ${h.card('Activité récente', `<ul class="ent-feed">${L.audit.slice(0, 5).map(a => `<li>${ic('log')}<span><b>${esc(a.activity)}</b><small>${esc(a.targets[0] || '')} · ${ago(L, a.time)}</small></span></li>`).join('') || '<li class="ent-mut">Aucune activité récente.</li>'}</ul>`, { icon: 'clock' })}
    </div>`,
  };
};
function secureScore(L) {
  const items = [
    { t: 'Exiger la MFA pour les rôles d\'administration', ok: L.ca.some(p => p.state === 'enabled' && (p.users.inc.roles.length || p.users.inc.mode === 'all') && (p.grant.mfa || p.grant.strength)) },
    { t: 'Utiliser au moins 2 et au plus 4 administrateurs généraux', ok: (() => { const n = Q.gaUsers(L).length; return n >= 2 && n <= 4; })() },
    { t: 'Bloquer l\'authentification héritée', ok: L.ca.some(p => p.state === 'enabled' && p.grant.mode === 'block' && p.cond.client.configured && p.cond.client.list.includes('other')) },
    { t: 'Activer les clés d\'accès (FIDO2)', ok: L.authm.methods.fido2.enabled },
    { t: 'Terminer la migration vers la stratégie de méthodes d\'authentification', ok: L.authm.migration === 'complete' },
    { t: 'Exiger une MFA résistante à l\'hameçonnage pour les administrateurs', ok: L.ca.some(p => p.state === 'enabled' && p.grant.strength === X.PHISH) },
    { t: 'Ne pas laisser les utilisateurs consentir aux applications non vérifiées', ok: L.tenant.userConsent !== 'all' },
  ];
  const pct = Math.round(38 + 62 * items.filter(i => i.ok).length / items.length);
  return { pct, items: items.sort((a, b) => a.ok - b.ok) };
}
X.secureScore = secureScore;
function alerts(L) {
  const a = [];
  if (L.authm.migration !== 'complete') a.push(['warn', '<b>Stratégies MFA et SSPR héritées.</b> Depuis le 30 septembre 2025, les méthodes d\'authentification ne se gèrent plus dans ces stratégies : termine la migration vers la stratégie de méthodes d\'authentification. ' + h.link('Gérer la migration', 'authm/policies')]);
  const ga = Q.gaUsers(L).length; if (ga > 4) a.push(['warn', `<b>${ga} administrateurs généraux.</b> Microsoft recommande d'en avoir moins de 5. ` + h.link('Rôles et administrateurs', 'role/' + X.GA)]);
  const exp = L.appRegs.flatMap(r => r.secrets.filter(s => s.exp - X.now(L) < 30 * D).map(s => r.name)); if (exp.length) a.push(['info', `Secret client bientôt expiré : <b>${esc(exp[0])}</b>. ` + h.link('Inscriptions d\'applications', 'appregs')]);
  const sc = L.sync.cloud.configs.find(c => c.status === 'warning' || c.status === 'quarantine'); if (sc) a.push(['err', `Synchronisation cloud : la configuration <b>${esc(sc.domain)}</b> signale des erreurs. ` + h.link('Voir', 'cloudsync/' + sc.id)]);
  return a;
}
PG.whatsnew = () => ({ crumbs: [['Accueil', 'home']], title: 'Nouveautés', icon: 'news', body: `<div class="ent-news">${[
  ['Novembre 2026', 'Préversion publique', 'Plans de stratégies d\'accès conditionnel : des affectations partagées, puis des règles d\'accès, avec des modèles (y compris pour les agents IA).'],
  ['Septembre 2026', 'Disponibilité générale', 'Synchronisation des appareils avec Microsoft Entra Cloud Sync, une étape clé de la transition depuis Connect Sync.'],
  ['Juillet 2026', 'Changement planifié', 'Transition de Microsoft Entra Connect Sync vers Cloud Sync : les organisations sont notifiées de leur fenêtre de transition, par vagues.'],
  ['Mai 2026', 'Disponibilité générale', 'Clés d\'accès dans les campagnes d\'inscription ; jusqu\'à 10 profils de clés d\'accès.'],
  ['Mars 2026', 'Disponibilité générale', 'Clés d\'accès synchronisées (iCloud, Gestionnaire de mots de passe Google…) gérées avec des profils de clés d\'accès.'],
  ['30 septembre 2025', 'Retrait', 'Les méthodes d\'authentification ne se gèrent plus dans les stratégies MFA et SSPR héritées.'],
].map(([d, k, t]) => `<article><small>${d} · ${k}</small><p>${t}</p></article>`).join('')}</div>` });
PG.diag = () => ({ crumbs: [['Accueil', 'home']], title: 'Diagnostiquer et résoudre les problèmes', icon: 'diag', body: `<p>Résous les problèmes courants : connexion d'un utilisateur, MFA, accès conditionnel, synchronisation.</p><div class="ent-quick">${[['Problème de connexion d\'un utilisateur', 'signins', 'log'], ['Tester une stratégie avec What If', 'ca/whatif', 'bulb'], ['Erreurs de synchronisation', 'connect/cloud', 'sync'], ['Inscription aux méthodes', 'authm/regdetails', 'key']].map(([t, go, i]) => `<button type="button" data-go="${go}">${ic(i, 'c-blue')}<span>${t}</span></button>`).join('')}</div>` });
PG.learn = () => ({ crumbs: [['Accueil', 'home']], title: 'Learn et support', icon: 'help', body: h.banner('info', 'Dans la simulation, l\'aide est dans ton cours Uptime : chaque chapitre et chaque mission contiennent les explications et les indices.') });
PG.gsa = () => ({ crumbs: [['Accueil', 'home']], title: 'Global Secure Access', icon: 'globe', body: h.lockBox('Global Secure Access', 'Microsoft Entra Internet Access et Private Access (SSE) nécessitent des licences dédiées (Microsoft Entra Suite). Hors du périmètre de ce cours : Aurora utilise GlobalProtect.') });
PG.verified = () => ({ crumbs: [['Accueil', 'home']], title: 'Verified ID', icon: 'verified', body: h.banner('info', 'Microsoft Entra Verified ID (justificatifs vérifiables) : les fonctions de base sont incluses dans toutes les éditions. Non utilisé par Aurora.') });
PG.domains = (V) => ({ crumbs: [['Accueil', 'home']], title: 'Noms de domaine personnalisés', icon: 'domain', cmds: h.cmd([{ t: 'Ajouter un domaine personnalisé', i: 'plus' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: h.table({ cols: [{ t: 'Nom', r: d => esc(d.name) }, { t: 'État', r: d => /Vérifié|Disponible/.test(d.status) ? h.st('ok', d.status) : h.st('warn', d.status) }, { t: 'Fédéré', r: d => d.fed ? 'Oui' : '' }, { t: 'Principal', r: d => d.primary ? h.st('ok', '') : '' }], rows: V.L.tenant.domains.map(d => Object.assign({ id: d.name }, d)) }) + h.banner('info', '<b>aurora.local</b> est le suffixe UPN historique de l\'AD : non routable, il ne peut pas être vérifié. Les comptes synchronisés utilisent le suffixe <b>aurora-sport.fr</b>.') });
PG.licenses = (V) => { const L = V.L; return { crumbs: [['Accueil', 'home']], title: 'Licences | Tous les produits', icon: 'license', cmds: h.cmd([{ t: 'Essayer/Acheter', i: 'plus', a: 'p2trial' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: h.table({ cols: [{ t: 'Nom', r: s => `<b>${esc(s.name)}</b>` }, { t: 'Total', r: s => s.total }, { t: 'Attribuées', r: s => L.users.filter(u => !u.deleted && u.licenses.includes(s.id)).length }, { t: 'Disponibles', r: s => s.total - L.users.filter(u => !u.deleted && u.licenses.includes(s.id)).length }, { t: 'Inclut', r: s => esc(s.includes.join(', ')) }], rows: L.skus.filter(s => s.total > 0) }) + (L.tenant.p2 ? '' : h.banner('info', 'Microsoft 365 E3 inclut <b>Microsoft Entra ID P1</b>. Les fonctions P2 (PIM, ID Protection basée sur le risque, révisions d\'accès) demandent Entra ID P2, ID Governance, Entra Suite ou Microsoft 365 E5/E7. ' + h.link('Démarrer un essai P2 (30 jours)', null, { a: 'p2trial' }))) }; };
A.refresh = (V) => { V.toast('Actualisé', '', 'info'); V.render(); };
A.p2trial = (V) => V.dialog({ title: 'Activer un essai Microsoft Entra ID P2 ?', icon: 'license', body: '<p>L\'essai gratuit de 30 jours débloque <b>Privileged Identity Management</b>, les rapports et stratégies d\'<b>ID Protection</b> basées sur le risque et les <b>révisions d\'accès</b> (100 licences).</p><p class="ent-mut">Dans la vraie vie, à la fin de l\'essai ces fonctions s\'arrêtent : ne construis pas ta sécurité de production sur un essai.</p>', okT: 'Activer l\'essai', cancelT: 'Annuler', ok: V2 => V2.act('tenant.p2trial', {}, ['Essai activé', 'Microsoft Entra ID P2 (essai, 30 jours) est actif sur le tenant Aurora.']) });

// ---------- Entra ID > Vue d'ensemble
PG.overview = (V, parts) => {
  const L = V.L, t = L.tenant, c = tenantCounts(L); const tab = parts[1] || 'overview';
  let body = '';
  if (tab === 'overview') body = `${h.card('Informations de base', h.kv([['Nom', esc(t.name)], ['ID de locataire', h.copyv(t.id)], ['Domaine principal', esc(t.domain)], ['Licence', esc(licenseName(L))], ['Utilisateurs', c.users], ['Groupes', c.groups], ['Applications', c.apps], ['Appareils', c.devices]], { cls: 'two' }))}${h.card('Alertes', alerts(L).map(a => h.banner(a[0], a[1])).join('') || '<p class="ent-mut">Aucune alerte.</p>')}`;
  else if (tab === 'props') body = h.card('Propriétés du locataire', h.kv([['Nom', esc(t.name)], ['Pays ou région', 'France'], ['Emplacement des données', 'Centres de données de l\'UE'], ['Langue de notification', 'Français'], ['ID de locataire', h.copyv(t.id)], ['Contact technique', 'quentin.lemaire@' + X.DOMAIN], ['URL de la déclaration de confidentialité', '']])) + h.card('Paramètres de sécurité par défaut', `<p>Les paramètres de sécurité par défaut sont des mécanismes de sécurité de base recommandés par Microsoft : MFA pour tous, blocage de l\'authentification héritée, protection des actions privilégiées. Ils conviennent aux organisations <b>sans</b> accès conditionnel.</p>${h.kv([['État', t.securityDefaults ? h.st('ok', 'Activés') : h.st('off', 'Désactivés')]])}<p>${h.link('Gérer les paramètres de sécurité par défaut', null, { a: 'secdef' })}</p>`, { icon: 'shield' });
  else if (tab === 'monitor') body = h.card('Connexions (24 dernières heures)', h.kv([['Réussies', L.signins.filter(s => s.status === 'success').length], ['Échecs', L.signins.filter(s => s.status === 'failure').length], ['Interrompues', L.signins.filter(s => s.status === 'interrupted').length]]) + `<p>${h.link('Ouvrir les journaux de connexion', 'signins')}</p>`);
  else body = `<div class="ent-reclist">${secureScore(L).items.map(i => `<div class="ent-recitem">${ic(i.ok ? 'ok' : 'warn', i.ok ? 'c-green' : 'c-gold')}<span>${i.t}</span><b>${i.ok ? 'Terminé' : 'À faire'}</b></div>`).join('')}</div>`;
  return { crumbs: [['Accueil', 'home']], title: 'Vue d\'ensemble', sub: 'Entra ID', icon: 'sparkle', cmds: h.cmd([{ t: 'Ajouter', i: 'plus', menu: true }, { t: 'Gérer les locataires', i: 'gear' }, { t: 'Nouveautés', i: 'news', go: 'whatsnew' }, '|', { t: 'Aperçu des fonctionnalités', i: 'sparkle' }, { t: 'Des commentaires ?', i: 'smile' }]) + h.tabs([['overview', 'Vue d\'ensemble'], ['monitor', 'Surveillance'], ['props', 'Propriétés'], ['reco', 'Recommandations']], tab, 'ovtab'), body };
};
A.ovtab = (V, x) => V.go('overview/' + x);
A.secdef = (V) => { V.dset('sd', { on: V.L.tenant.securityDefaults, reason: '' }); V.open('secdef'); };
PN.secdef = (V) => {
  const d = V.d.sd || {};
  return { title: 'Paramètres de sécurité par défaut', body: `<p>Les paramètres de sécurité par défaut facilitent la protection de ton organisation contre les attaques liées à l'identité (pulvérisation de mots de passe, rejeu, hameçonnage) avec des paramètres préconfigurés :</p><ul><li>Inscription obligatoire de tous les utilisateurs à l'authentification multifacteur (14 jours)</li><li>MFA exigée pour les administrateurs, et pour les utilisateurs quand c'est nécessaire</li><li>Blocage des protocoles d'authentification héritée</li><li>Protection des activités privilégiées (portails d'administration)</li></ul>${h.field('Paramètres de sécurité par défaut', h.sel('sd.on', String(!!d.on), [['true', 'Activé (recommandé)'], ['false', 'Désactivé (non recommandé)']]))}${!d.on ? h.field('Raison de la désactivation', h.rad('sd.reason', d.reason, [['ca', 'Mon organisation utilise l\'accès conditionnel'], ['plan', 'Mon organisation prévoit d\'utiliser l\'accès conditionnel'], ['mfa', 'Trop de demandes de connexion MFA'], ['other', 'Autre']]), { req: true }) : ''}${V.L.ca.some(p => p.state === 'enabled' && !p.ms) ? h.banner('info', 'Ton tenant a des stratégies d\'accès conditionnel activées : les deux mécanismes sont incompatibles. Avec Microsoft Entra ID P1, l\'accès conditionnel est le bon choix.') : ''}`, foot: h.btn('Enregistrer', 'secdefsave', { pri: true }) + h.btn('Annuler', 'closepanel') };
};
A.secdefsave = (V) => { const d = V.d.sd; if (!d.on && !d.reason && V.L.tenant.securityDefaults) { V.toast('Champ obligatoire', 'Indique la raison de la désactivation.', 'err'); return; } if (d.on === V.L.tenant.securityDefaults) { V.closePanel(); return; } if (V.act('tenant.securityDefaults', { on: !!d.on, reason: d.reason }, ['Paramètres enregistrés', 'Paramètres de sécurité par défaut ' + (d.on ? 'activés.' : 'désactivés.')]) !== undefined || true) V.closePanel(); };

// ===================================================================== UTILISATEURS
X.ROUTE_URL.users = 'view/Microsoft_AAD_UsersAndTenants/UserManagementMenuBlade/~/AllUsers';
X.ROUTE_URL.user = (p) => `view/Microsoft_AAD_UsersAndTenants/UserProfileMenuBlade/~/${p[2] || 'overview'}/userId/${p[1]}`;
X.ROUTE_URL.newuser = 'view/Microsoft_AAD_UsersAndTenants/CreateUser.ReactView';
const usersMenu = active => ({ active, items: [['all', 'Tous les utilisateurs', 'user', 'users'], ['audit', 'Journaux d\'audit', 'log', 'audit'], ['signins', 'Journaux de connexion', 'log', 'signins'], ['diag', 'Diagnostiquer et résoudre les problèmes', 'diag', 'diag'], ['sep', 'Gérer'], ['deleted', 'Utilisateurs supprimés', 'trash', 'users/deleted'], ['settings', 'Paramètres utilisateur', 'gear', 'users/settings'], ['sep', 'Dépannage + support'], ['support', 'Nouvelle demande de support', 'help']] });
PG.users = (V, parts) => {
  const L = V.L; const sub = parts[1] || 'all';
  if (sub === 'settings') return { crumbs: [['Accueil', 'home'], ['Utilisateurs', 'users']], title: 'Utilisateurs | Paramètres utilisateur', icon: 'user', menu: usersMenu('settings'), body: h.field('Les utilisateurs peuvent inscrire des applications', h.yesno('_us.reg', L.tenant.userCanRegisterApps, { dis: true })) + h.field('Restreindre l\'accès non-administrateur au centre d\'administration Microsoft Entra', h.yesno('_us.restrict', true, { dis: true })) + h.field('Les utilisateurs peuvent créer des groupes de sécurité', h.yesno('_us.grp', false, { dis: true })) + h.banner('info', 'Paramètres en lecture seule dans la simulation.') };
  const f = V.d.uf = V.d.uf || { q: '', type: 'all', sync: 'all', enabled: 'all', dept: 'all' };
  let rows = L.users.filter(u => sub === 'deleted' ? u.deleted : !u.deleted);
  const q = norm(f.q);
  if (q) rows = rows.filter(u => norm(u.displayName).includes(q) || norm(u.upn).includes(q) || norm(u.mail).includes(q));
  if (f.type !== 'all') rows = rows.filter(u => u.userType === f.type);
  if (f.sync !== 'all') rows = rows.filter(u => (u.source === 'ad') === (f.sync === 'yes'));
  if (f.enabled !== 'all') rows = rows.filter(u => u.enabled === (f.enabled === 'yes'));
  if (f.dept !== 'all') rows = rows.filter(u => (u.department || '') === f.dept);
  rows = rows.slice().sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'));
  const sel = X.sel(V, 'users', rows);
  const depts = Array.from(new Set(L.users.map(u => u.department).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'fr'));
  const lim = V.ui.lim.users || 50;
  return {
    crumbs: [['Accueil', 'home']], title: sub === 'deleted' ? 'Utilisateurs supprimés' : 'Utilisateurs', icon: 'user', menu: usersMenu(sub),
    cmds: h.cmd(sub === 'deleted' ? [{ t: 'Restaurer les utilisateurs', i: 'refresh', a: 'restoreusers', dis: !sel.set.size }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }] : [{ t: 'Nouvel utilisateur', i: 'plus', a: 'newusermenu', menu: true }, { t: 'Télécharger les utilisateurs', i: 'download' }, { t: 'Opérations en bloc', i: 'list', menu: true }, '|', { t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Gérer la vue', i: 'cols', menu: true }, '|', { t: 'Supprimer', i: 'trash', a: 'delusers', dis: !sel.set.size }, { t: 'Authentification multifacteur par utilisateur', i: 'lock' }, '|', { t: 'Aperçu des fonctionnalités', i: 'sparkle' }]) + (V.ui.menu === 'newuser' ? `<div class="ent-dropdown" style="--x:0"><button type="button" data-go="newuser">${ic('useradd')}<span><b>Créer un nouvel utilisateur</b><small>Créer un utilisateur interne dans votre organisation</small></span></button><button type="button" data-a="inviteuser">${ic('ext')}<span><b>Inviter un utilisateur externe</b><small>Inviter un utilisateur invité externe dans votre organisation</small></span></button></div>` : ''),
    body: `<div class="ent-filters">${h.search('uf.q', f.q, 'Rechercher')}${h.pill('Type d\'utilisateur', 'uf.type', f.type, [['all', 'Tous'], ['Member', 'Membre'], ['Guest', 'Invité']])}${h.pill('Synchronisation locale activée', 'uf.sync', f.sync, [['all', 'Tous'], ['yes', 'Oui'], ['no', 'Non']])}${h.pill('Compte activé', 'uf.enabled', f.enabled, [['all', 'Tous'], ['yes', 'Oui'], ['no', 'Non']])}${h.pill('Service', 'uf.dept', f.dept, [['all', 'Tous']].concat(depts.map(d => [d, d])))}</div>
    <div class="ent-count">${rows.length} utilisateur${rows.length > 1 ? 's' : ''} trouvé${rows.length > 1 ? 's' : ''}</div>
    ${h.table({ sel, rows, limit: lim, more: 'more', moreX: 'users', go: u => 'user/' + u.id, cols: [
      { t: 'Nom d\'affichage', sort: 1, r: u => `<span class="ent-namecell">${h.av(u.displayName, { cls: 'xs' })}<span class="ent-link">${esc(u.displayName)}</span></span>` },
      { t: 'Nom d\'utilisateur principal', r: u => esc(u.upn) },
      { t: 'Type d\'utilisateur', r: u => u.userType === 'Guest' ? 'Invité' : 'Membre' },
      { t: 'Synchronisation locale activée', r: u => u.source === 'ad' ? 'Oui' : 'Non' },
      { t: 'Service', r: u => esc(u.department || '') },
      { t: 'Compte activé', r: u => u.enabled ? 'Oui' : h.st('off', 'Non') },
    ] })}`,
  };
};
A.newusermenu = (V) => { V.ui.menu = V.ui.menu === 'newuser' ? null : 'newuser'; V.render(); };
A.inviteuser = (V) => { V.ui.menu = null; V.toast('Inviter un utilisateur externe', 'L\'invitation B2B n\'est pas simulée dans ce labo. Utilise « Créer un nouvel utilisateur ».', 'info'); };
A.delusers = (V) => { const set = V.ui.sel.users; const n = set.size; V.dialog({ title: `Supprimer ${n} utilisateur${n > 1 ? 's' : ''} ?`, icon: 'trash', body: '<p>Les utilisateurs supprimés restent restaurables pendant 30 jours (Utilisateurs supprimés).</p>', okT: 'OK', cancelT: 'Annuler', ok: V2 => { let ok = 0; for (const id of [...set]) { if (V2.act('user.delete', { id }) !== undefined || V2.L.users.find(u => u.id === id).deleted) ok++; } set.clear(); if (ok) V2.toast('Utilisateurs supprimés', `${ok} utilisateur(s) supprimé(s).`, 'ok'); } }); };
A.restoreusers = (V) => { for (const id of [...V.ui.sel.users]) V.act('user.restore', { id }); V.ui.sel.users.clear(); V.toast('Utilisateurs restaurés', '', 'ok'); V.render(); };

// ---------- assistant de création
const genPwd = (L) => { const s = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; let p = ''; let h2 = X.util.hash('pwd' + L.seq + Date.now()); for (let i = 0; i < 12; i++) { h2 = Math.imul(h2 ^ (h2 >>> 13), 1103515245) >>> 0; p += s[h2 % s.length]; } return p.slice(0, 4) + '-' + p.slice(4, 8) + '!' + p.slice(8, 11); };
PG.newuser = (V) => {
  const L = V.L;
  const d = V.d.nu = V.d.nu || { tab: 'basics', upnLocal: '', domain: X.DOMAIN, derive: true, nick: '', displayName: '', autoPwd: true, pwd: genPwd(L), enabled: true, givenName: '', surname: '', jobTitle: '', companyName: 'Aurora', department: '', employeeId: '', city: '', office: '', usageLocation: '', groups: [], roles: [], showPwd: false };
  const tabs = [['basics', 'Informations de base'], ['props', 'Propriétés'], ['assign', 'Affectations'], ['review', 'Vérifier + créer']];
  const upn = d.upnLocal ? d.upnLocal + '@' + d.domain : '';
  const nick = d.derive ? d.upnLocal : d.nick;
  const dupe = upn && L.users.some(u => !u.deleted && u.upn.toLowerCase() === upn.toLowerCase());
  let body = '';
  if (d.tab === 'basics') body = `<p class="ent-lead">Créez un nouvel utilisateur interne dans votre organisation. Cet utilisateur aura un nom d'utilisateur comme alice@contoso.com. ${h.link('En savoir plus', null, { a: 'noop' })}</p>
    <h3 class="ent-h3">Identité</h3>
    ${h.field('Nom d\'utilisateur principal', `<div class="ent-upn">${h.inp('nu.upnLocal', d.upnLocal, { live: true, aria: 'Nom d\'utilisateur principal' })}<span>@</span>${h.sel('nu.domain', d.domain, L.tenant.domains.filter(x => !x.hidden).map(x => [x.name, x.name]))}</div>`, { req: true, info: 'Le nom avec lequel l\'utilisateur se connecte.', err: dupe ? 'Ce nom d\'utilisateur principal est déjà utilisé.' : '' })}
    ${h.field('Surnom du courrier', `${h.inp('nu.nick', nick, { dis: d.derive })}${h.chk('nu.derive', d.derive, 'Dériver du nom d\'utilisateur principal')}`, { req: true })}
    ${h.field('Nom complet', h.inp('nu.displayName', d.displayName, { live: true }), { req: true })}
    ${h.field('Mot de passe', `<div class="ent-pwd">${h.inp('nu.pwd', d.pwd, { type: d.showPwd ? 'text' : 'password', dis: d.autoPwd })}<button type="button" class="ent-ib" data-a="nupwdeye" aria-label="Afficher le mot de passe">${ic('eye')}</button></div>${h.chk('nu.autoPwd', d.autoPwd, 'Générer automatiquement le mot de passe')}`, { req: true })}
    ${h.field('Compte activé', h.chk('nu.enabled', d.enabled, ''), { info: 'Décoche pour empêcher toute connexion (anciennement « Bloquer la connexion »).' })}`;
  else if (d.tab === 'props') body = `<p class="ent-lead">Catégorisez l'utilisateur, ajoutez ses informations professionnelles et de contact.</p>
    <h3 class="ent-h3">Identité</h3>${h.field('Prénom', h.inp('nu.givenName', d.givenName))}${h.field('Nom', h.inp('nu.surname', d.surname))}${h.field('Type d\'utilisateur', h.sel('nu.userType', 'Member', [['Member', 'Membre']], { dis: true }))}
    <h3 class="ent-h3">Informations sur le travail</h3>${h.field('Poste', h.inp('nu.jobTitle', d.jobTitle))}${h.field('Nom de la société', h.inp('nu.companyName', d.companyName))}${h.field('Service', h.inp('nu.department', d.department, { live: true }), { info: 'Attribut user.department : utilisé par les règles d\'appartenance dynamique.' })}${h.field('ID d\'employé', h.inp('nu.employeeId', d.employeeId))}${h.field('Nom du bureau', h.inp('nu.office', d.office))}
    <h3 class="ent-h3">Informations de contact</h3>${h.field('Ville', h.inp('nu.city', d.city))}${h.field('Pays ou région', h.inp('nu.country', 'France', { dis: true }))}
    <h3 class="ent-h3">Paramètres</h3>${h.field('Emplacement d\'utilisation', h.sel('nu.usageLocation', d.usageLocation, [['', 'Sélectionner un emplacement'], ['FR', 'France'], ['BE', 'Belgique'], ['CH', 'Suisse'], ['ES', 'Espagne'], ['DE', 'Allemagne']]), { info: 'Obligatoire avant d\'attribuer une licence.' })}`;
  else if (d.tab === 'assign') body = `<p class="ent-lead">Ajoutez l'utilisateur à des groupes ou attribuez-lui des rôles d'administration.</p>
    <div class="ent-inline">${h.btn('Ajouter une unité administrative', 'noop', { icon: 'plus' })}${h.btn('Ajouter un groupe', 'nuaddgroup', { icon: 'plus' })}${h.btn('Ajouter un rôle', 'nuaddrole', { icon: 'plus' })}</div>
    ${h.table({ rows: d.groups.map(id => Object.assign({ id, k: 'g' }, Q.group(L, id))).concat(d.roles.map(id => Object.assign({ id, k: 'r' }, Q.role(L, id)))), empty: 'Aucune affectation.', cols: [{ t: 'Nom', r: r => esc(r.name) }, { t: 'Type', r: r => r.k === 'g' ? 'Groupe' : 'Rôle d\'annuaire' }, { t: '', w: '60px', r: r => `<button type="button" class="ent-ib" data-a="nurm" data-x="${r.k}:${r.id}" aria-label="Retirer">${ic('trash')}</button>` }] })}
    ${d.groups.some(id => (Q.group(L, id) || {}).membership === 'dynamic') ? h.banner('warn', 'Un groupe dynamique ne peut pas recevoir de membre manuellement.') : ''}`;
  else body = `${upn && d.displayName ? h.banner('ok', 'Validation réussie.') : h.banner('err', 'Validation échouée : renseigne au minimum le nom d\'utilisateur principal et le nom complet (onglet Informations de base).')}
    <h3 class="ent-h3">Informations de base</h3>${h.kv([['Nom d\'utilisateur principal', esc(upn)], ['Nom complet', esc(d.displayName)], ['Surnom du courrier', esc(nick)], ['Mot de passe', d.autoPwd ? '••••••••• (généré)' : '•••••••••'], ['Compte activé', d.enabled ? 'Oui' : 'Non']])}
    <h3 class="ent-h3">Propriétés</h3>${h.kv([['Prénom', esc(d.givenName)], ['Nom', esc(d.surname)], ['Poste', esc(d.jobTitle)], ['Service', esc(d.department)], ['Nom de la société', esc(d.companyName)], ['Ville', esc(d.city)], ['Emplacement d\'utilisation', esc(d.usageLocation)]])}
    <h3 class="ent-h3">Affectations</h3>${h.kv([['Groupes', d.groups.map(id => esc((Q.group(L, id) || {}).name)).join(', ')], ['Rôles', d.roles.map(id => esc((Q.role(L, id) || {}).name)).join(', ')]])}`;
  const idx = tabs.findIndex(t => t[0] === d.tab);
  return {
    crumbs: [['Accueil', 'home'], ['Utilisateurs', 'users']], title: 'Créer un nouvel utilisateur', dots: false, close: 'users',
    cmds: h.tabs(tabs, d.tab, 'nutab'), body,
    foot: `${d.tab === 'review' ? h.btn('Créer', 'nucreate', { pri: true, dis: !upn || !d.displayName || dupe }) : h.btn('Vérifier + créer', 'nutab', { pri: true, x: 'review' })}${h.btn('&lt; Précédent', 'nutab', { x: tabs[Math.max(0, idx - 1)][0], dis: idx === 0 })}${d.tab !== 'review' ? h.btn(`Suivant : ${tabs[idx + 1][1]} &gt;`, 'nutab', { x: tabs[idx + 1][0] }) : ''}`,
  };
};
A.nutab = (V, x) => { V.d.nu.tab = x; V.render(); };
A.nupwdeye = (V) => { V.d.nu.showPwd = !V.d.nu.showPwd; V.render(); };
A['change:nu'] = (V, k, v) => { if (k === 'nu.autoPwd' && v) V.d.nu.pwd = genPwd(V.L); };
A.nuaddgroup = (V) => { X.openPicker(V, { what: 'groups', key: 'nu.groups', title: 'Ajouter des groupes', assignedOnly: true }); };
A.nuaddrole = (V) => { X.openPicker(V, { what: 'roles', key: 'nu.roles', title: 'Rôles d\'annuaire', ph: 'Rechercher un rôle' }); };
A.nurm = (V, x) => { const [k, id] = x.split(':'); const arr = k === 'g' ? V.d.nu.groups : V.d.nu.roles; arr.splice(arr.indexOf(id), 1); V.render(); };
A.nucreate = (V) => {
  const d = V.d.nu; const upn = d.upnLocal + '@' + d.domain;
  const u = V.act('user.create', { upn, displayName: d.displayName.trim(), mailNickname: d.derive ? d.upnLocal : d.nick, givenName: d.givenName, surname: d.surname, jobTitle: d.jobTitle, companyName: d.companyName, department: d.department.trim(), employeeId: d.employeeId, city: d.city, office: d.office, usageLocation: d.usageLocation, enabled: d.enabled, groups: d.groups, roles: d.roles, licenses: [] });
  if (!u) return;
  V.toast('Création de l\'utilisateur réussie', `L'utilisateur « ${esc(u.displayName)} » a été créé.`, 'ok');
  delete V.d.nu; V.go('users');
};

// ---------- fiche utilisateur
const userMenu = (u, active) => ({ active, items: [['overview', 'Vue d\'ensemble', 'user', `user/${u.id}`], ['audit', 'Journaux d\'audit', 'log', `user/${u.id}/audit`], ['signins', 'Journaux de connexion', 'log', `user/${u.id}/signins`], ['diag', 'Diagnostiquer et résoudre les problèmes', 'diag', 'diag'], ['csa', 'Attributs de sécurité personnalisés', 'list'], ['sep', 'Gérer'], ['roles', 'Rôles attribués', 'role', `user/${u.id}/roles`], ['au', 'Unités administratives', 'domain'], ['groups', 'Groupes', 'users', `user/${u.id}/groups`], ['apps', 'Applications', 'apps', `user/${u.id}/apps`], ['licenses', 'Licences', 'license', `user/${u.id}/licenses`], ['devices', 'Appareils', 'device', `user/${u.id}/devices`], ['azure', 'Autorisations Azure', 'key'], ['methods', 'Méthodes d\'authentification', 'key', `user/${u.id}/methods`]] });
PG.user = (V, parts) => {
  const L = V.L; const u = L.users.find(x => x.id === parts[1]); if (!u) return PG.notfound(V, parts);
  const tab = parts[2] || 'overview';
  const base = { crumbs: [['Accueil', 'home'], ['Utilisateurs', 'users']], title: esc(u.displayName), sub: 'Utilisateur', icon: 'user', menu: userMenu(u, tab) };
  const f = UTABS[tab] || UTABS.overview;
  return Object.assign(base, f(V, u, parts));
};
const UTABS = {};
UTABS.overview = (V, u) => {
  const L = V.L; const sub = X.tabOf(V, 'uov', 'overview'); const groups = Q.groupsOf(L, u.id); const roles = Q.rolesOf(L, u.id, 'any');
  const edit = V.d.ue && V.d.ue.id === u.id;
  if (edit) return UTABS.edit(V, u);
  let body;
  if (sub === 'props') body = `${u.source === 'ad' ? h.banner('info', 'Cet utilisateur est synchronisé à partir d\'Active Directory local (aurora.local). La plupart de ses propriétés ne peuvent être modifiées que dans l\'annuaire local.') : ''}${[
    ['Identité', [['Nom complet', esc(u.displayName)], ['Prénom', esc(u.givenName)], ['Nom', esc(u.surname)], ['Nom d\'utilisateur principal', esc(u.upn)], ['ID d\'objet', h.copyv(u.id)], ['Type d\'utilisateur', u.userType === 'Guest' ? 'Invité' : 'Membre'], ['Créé le', fdt(u.created)], ['Source', u.source === 'ad' ? 'Windows Server AD' : u.userType === 'Guest' ? 'Utilisateur invité' : 'Microsoft Entra ID'], ['Compte activé', u.enabled ? 'Oui' : 'Non']]],
    ['Informations sur le travail', [['Poste', esc(u.jobTitle)], ['Nom de la société', esc(u.companyName)], ['Service', esc(u.department)], ['ID d\'employé', esc(u.employeeId)], ['Nom du bureau', esc(u.office)], ['Responsable', u.manager ? esc(Q.name(L, u.manager)) : '']]],
    ['Informations de contact', [['Ville', esc(u.city)], ['Pays ou région', esc(u.country)], ['E-mail', esc(u.mail)]]],
    ['Paramètres', [['Emplacement d\'utilisation', esc(u.usageLocation)], ['Synchronisation locale activée', u.source === 'ad' ? 'Oui' : 'Non'], ['Nom unique local', u.source === 'ad' ? esc(u.onPremDn || `CN=${u.displayName},OU=${u.city || 'Paris'},OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local`) : '']]],
  ].map(([t, rows]) => `<section class="ent-propsec"><header><h3>${t}</h3><button type="button" class="ent-ib" data-a="uedit" data-x="${u.id}" aria-label="Modifier">${ic('edit')}</button></header>${h.kv(rows, { cls: 'two' })}</section>`).join('')}`;
  else if (sub === 'monitor') body = h.card('Connexions', h.kv([['Dernière connexion interactive', u.lastSignIn ? fdt(u.lastSignIn) + ' · ' + ago(L, u.lastSignIn) : 'Jamais'], ['Échecs (24 h)', L.signins.filter(s => s.userId === u.id && s.status !== 'success').length]]) + `<p>${h.link('Voir tous les journaux de connexion', `user/${u.id}/signins`)}</p>`);
  else body = `<div class="ent-uhead">${h.av(u.displayName, { cls: 'xl' })}<div><h2>${esc(u.displayName)}</h2><p>${esc(u.upn)}</p><p class="ent-mut">${u.userType === 'Guest' ? 'Invité' : 'Membre'}${u.source === 'ad' ? ' · Synchronisé depuis l\'AD' : ''}${!u.enabled ? ' · <b class="ent-red">Compte désactivé</b>' : ''}</p></div></div>
    <div class="ent-grid2">${h.card('Informations de base', h.kv([['Nom d\'utilisateur principal', h.copyv(u.upn)], ['ID d\'objet', h.copyv(u.id)], ['Créé le', fdt(u.created)], ['Type d\'utilisateur', u.userType === 'Guest' ? 'Invité' : 'Membre'], ['Identités', esc(u.ext ? u.ext : X.INITIAL)], ['Poste', esc(u.jobTitle)], ['Service', esc(u.department)]]))}
    ${h.card('Mon flux', `<div class="ent-feedtiles"><div>${ic('log', 'c-blue')}<span><small>Dernière connexion</small><b>${u.lastSignIn ? ago(L, u.lastSignIn) : 'Jamais'}</b></span></div><div>${ic('users', 'c-blue')}<span><small>Appartenances aux groupes</small><b>${h.link(String(groups.length), `user/${u.id}/groups`)}</b></span></div><div>${ic('role', 'c-blue')}<span><small>Rôles attribués</small><b>${h.link(String(roles.length), `user/${u.id}/roles`)}</b></span></div><div>${ic('license', 'c-blue')}<span><small>Licences</small><b>${h.link(String(u.licenses.length), `user/${u.id}/licenses`)}</b></span></div><div>${ic('key', 'c-blue')}<span><small>Méthodes d'authentification</small><b>${h.link(String(u.methods.length), `user/${u.id}/methods`)}</b></span></div><div>${ic(u.enabled ? 'ok' : 'block', u.enabled ? 'c-green' : 'c-red')}<span><small>Compte activé</small><b>${u.enabled ? 'Oui' : 'Non'}</b></span></div></div>`)}</div>`;
  return {
    cmds: h.cmd([{ t: 'Modifier les propriétés', i: 'edit', a: 'uedit', x: u.id }, { t: 'Supprimer', i: 'trash', a: 'udel', x: u.id }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Réinitialiser le mot de passe', i: 'key', a: 'upwd', x: u.id }, { t: 'Révoquer des sessions', i: 'block', a: 'urevoke', x: u.id }, '|', { t: 'Gérer la vue', i: 'cols', menu: true }, { t: 'Des commentaires ?', i: 'smile' }]) + h.tabs([['overview', 'Vue d\'ensemble'], ['monitor', 'Surveillance'], ['props', 'Propriétés']], sub, 'tab', 'uov:'),
    body,
  };
};
UTABS.edit = (V, u) => {
  const d = V.d.ue; const ad = u.source === 'ad'; const dis = { dis: ad };
  return {
    cmds: '', body: `${ad ? h.banner('info', 'Cet utilisateur est synchronisé depuis Active Directory local : seules les propriétés gérées dans le cloud (emplacement d\'utilisation) sont modifiables ici. Le compte se désactive dans l\'AD.') : ''}
    <h3 class="ent-h3">Identité</h3>${h.field('Nom complet', h.inp('ue.displayName', d.displayName, dis), { req: true })}${h.field('Prénom', h.inp('ue.givenName', d.givenName, dis))}${h.field('Nom', h.inp('ue.surname', d.surname, dis))}
    <h3 class="ent-h3">Informations sur le travail</h3>${h.field('Poste', h.inp('ue.jobTitle', d.jobTitle, dis))}${h.field('Nom de la société', h.inp('ue.companyName', d.companyName, dis))}${h.field('Service', h.inp('ue.department', d.department, dis))}${h.field('ID d\'employé', h.inp('ue.employeeId', d.employeeId, dis))}${h.field('Nom du bureau', h.inp('ue.office', d.office, dis))}
    <h3 class="ent-h3">Informations de contact</h3>${h.field('Ville', h.inp('ue.city', d.city, dis))}
    <h3 class="ent-h3">Paramètres</h3>${h.field('Compte activé', h.chk('ue.enabled', d.enabled, '', dis))}${h.field('Emplacement d\'utilisation', h.sel('ue.usageLocation', d.usageLocation, [['', 'Aucun'], ['FR', 'France'], ['BE', 'Belgique'], ['CH', 'Suisse'], ['ES', 'Espagne'], ['DE', 'Allemagne']]))}`,
    foot: h.btn('Enregistrer', 'uesave', { pri: true }) + h.btn('Annuler', 'uecancel'),
  };
};
A.uedit = (V, id) => { const u = V.L.users.find(x => x.id === id); V.d.ue = { id, displayName: u.displayName, givenName: u.givenName, surname: u.surname, jobTitle: u.jobTitle, companyName: u.companyName, department: u.department, employeeId: u.employeeId, office: u.office, city: u.city, enabled: u.enabled, usageLocation: u.usageLocation }; if (!/^user\/[^/]+$/.test(V.route())) V.go('user/' + id); else V.render(); };
A.uecancel = (V) => { delete V.d.ue; V.render(); };
A.uesave = (V) => {
  const d = V.d.ue; const u = V.L.users.find(x => x.id === d.id); const patch = {};
  for (const k of ['displayName', 'givenName', 'surname', 'jobTitle', 'companyName', 'department', 'employeeId', 'office', 'city', 'enabled', 'usageLocation']) if ((d[k] ?? '') !== (u[k] ?? '')) patch[k] = typeof d[k] === 'string' ? d[k].trim() : d[k];
  if (!Object.keys(patch).length) { delete V.d.ue; V.render(); return; }
  if (V.act('user.update', { id: u.id, patch }) === undefined) return;
  V.toast('Utilisateur mis à jour', `Les propriétés de « ${esc(u.displayName)} » ont été enregistrées.`, 'ok'); delete V.d.ue; V.render();
};
A.udel = (V, id) => { const u = V.L.users.find(x => x.id === id); V.dialog({ title: `Supprimer « ${esc(u.displayName)} » ?`, icon: 'trash', body: '<p>L\'utilisateur pourra être restauré pendant 30 jours.</p>', okT: 'Supprimer', cancelT: 'Annuler', ok: V2 => { if (V2.act('user.delete', { id }, ['Utilisateur supprimé', esc(u.displayName)]) !== undefined || u.deleted) V2.go('users'); } }); };
A.upwd = (V, id) => { const u = V.L.users.find(x => x.id === id); V.dialog({ title: 'Réinitialiser le mot de passe', icon: 'key', body: `<p>Un mot de passe temporaire sera généré pour <b>${esc(u.displayName)}</b>, qui devra le changer à la prochaine connexion.</p>${u.source === 'ad' ? h.banner('warn', 'Compte synchronisé : sans réécriture du mot de passe, la réinitialisation se fait dans Active Directory.') : ''}`, okT: 'Réinitialiser le mot de passe', cancelT: 'Annuler', ok: V2 => { const p = V2.act('user.resetPassword', { id }); if (p) V2.dialog({ title: 'Mot de passe temporaire', icon: 'key', body: `<p>Mot de passe temporaire de ${esc(u.displayName)} :</p><p>${h.copyv(p)}</p><p class="ent-mut">Transmets-le par un canal sûr.</p>`, cancelT: 'Fermer' }); } }); };
A.urevoke = (V, id) => { const u = V.L.users.find(x => x.id === id); V.dialog({ title: 'Révoquer les sessions ?', icon: 'block', body: `<p>Toutes les sessions et jetons d'actualisation de <b>${esc(u.displayName)}</b> seront invalidés : l'utilisateur devra se reconnecter partout.</p>`, okT: 'Oui', cancelT: 'Non', ok: V2 => V2.act('user.revokeSessions', { id }, ['Sessions révoquées', esc(u.displayName)]) }); };
UTABS.groups = (V, u) => {
  const L = V.L; const direct = L.groups.filter(g => !g.deleted && g.members.includes(u.id)); const trans = Q.groupsOf(L, u.id).filter(id => !direct.some(g => g.id === id)).map(id => Q.group(L, id)).filter(Boolean);
  return { cmds: h.cmd([{ t: 'Ajouter des appartenances', i: 'plus', a: 'uaddgroups', x: u.id }, { t: 'Supprimer des appartenances', i: 'trash', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: h.table({ rows: direct.map(g => Object.assign({ via: 'Direct' }, g)).concat(trans.map(g => Object.assign({ via: 'Transitif' }, g))), go: g => 'group/' + g.id, empty: 'Aucune appartenance.', cols: [{ t: 'Nom', r: g => `<span class="ent-link">${esc(g.name)}</span>` }, { t: 'Type de groupe', r: g => g.type === 'm365' ? 'Microsoft 365' : 'Sécurité' }, { t: 'Type d\'appartenance', r: g => g.membership === 'dynamic' ? 'Dynamique' : 'Attribué' }, { t: 'Appartenance', r: g => g.via }, { t: 'Source', r: g => g.source === 'ad' ? 'Windows Server AD' : 'Cloud' }] }) };
};
A.uaddgroups = (V, id) => { V.d.uag = { id, sel: [] }; X.openPicker(V, { what: 'groups', key: 'uag.sel', title: 'Ajouter des appartenances', assignedOnly: true, done: 'uaddgroupsdone' }); };
A.uaddgroupsdone = (V) => { const d = V.d.uag; let n = 0; for (const g of d.sel) if (V.act('group.addMember', { id: g, member: d.id }) !== undefined) n++; if (n) V.toast('Appartenances ajoutées', `${n} groupe(s).`, 'ok'); V.render(); };
UTABS.roles = (V, u) => {
  const L = V.L; const list = Q.rolesOf(L, u.id, 'any');
  return { cmds: h.cmd([{ t: 'Ajouter des attributions', i: 'plus', a: 'uaddrole', x: u.id }, { t: 'Supprimer les attributions', i: 'trash', a: 'uremroles', x: u.id, dis: !(V.ui.sel.uroles && V.ui.sel.uroles.size) }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]) + (L.tenant.p2 ? '' : h.banner('info', 'Les attributions <b>éligibles</b> (juste-à-temps) nécessitent Privileged Identity Management : licence Microsoft Entra ID P2 ou ID Governance. Ton tenant (P1) ne gère que des attributions actives permanentes. ' + h.link('En savoir plus', 'pim'))),
    body: h.table({ sel: X.sel(V, 'uroles', list), rows: list, empty: 'Aucun rôle attribué.', cols: [{ t: 'Rôle', r: a => `<b>${esc(Q.role(L, a.roleId).name)}</b>${Q.role(L, a.roleId).priv ? ' <span class="ent-tag priv">PRIVILÉGIÉ</span>' : ''}` }, { t: 'Étendue', r: () => 'Annuaire' }, { t: 'Type d\'attribution', r: a => a.type === 'eligible' ? 'Éligible' : 'Actif' }, { t: 'Appartenance', r: a => a.principalId === u.id ? 'Direct' : 'Groupe : ' + esc(Q.name(L, a.principalId)) }, { t: 'Fin', r: a => a.end ? fdt(a.end) : 'Permanent' }] }) };
};
A.uaddrole = (V, id) => { V.d.uar = { id, sel: [] }; X.openPicker(V, { what: 'roles', key: 'uar.sel', title: 'Ajouter des attributions', ph: 'Rechercher un rôle', done: 'uaddroledone' }); };
A.uaddroledone = (V) => { const d = V.d.uar; let n = 0; for (const r of d.sel) if (V.act('role.assign', { roleId: r, principal: d.id }) !== undefined) n++; if (n) V.toast('Attribution ajoutée', `${n} rôle(s) attribué(s).`, 'ok'); V.render(); };
A.uremroles = (V, uid) => { const set = V.ui.sel.uroles; const ids = [...set]; V.dialog({ title: 'Supprimer les attributions ?', icon: 'trash', body: `<p>${ids.length} attribution(s) de rôle seront supprimées.</p>`, okT: 'Oui', cancelT: 'Non', ok: V2 => { for (const id of ids) V2.act('role.unassign', { id }); set.clear(); V2.toast('Attributions supprimées', '', 'ok'); } }); };
UTABS.licenses = (V, u) => { const L = V.L; return { cmds: h.cmd([{ t: 'Affectations', i: 'plus', a: 'ulic', x: u.id }, { t: 'Retraiter', i: 'refresh', a: 'refresh' }]), body: (!u.usageLocation ? h.banner('warn', 'Aucun <b>emplacement d\'utilisation</b> défini : une licence ne peut pas être attribuée tant que ce paramètre est vide (Modifier les propriétés > Paramètres).') : '') + h.table({ rows: u.licenses.map(id => Object.assign({ id }, L.skus.find(s => s.id === id) || { name: id })), empty: 'Aucune licence attribuée.', cols: [{ t: 'Produits', r: s => `<b>${esc(s.name)}</b>` }, { t: 'Chemin d\'affectation', r: () => 'Direct' }, { t: 'État', r: () => h.st('ok', 'Actif') }] }) }; };
A.ulic = (V, id) => { const u = V.L.users.find(x => x.id === id); V.d.ul = { id, sel: u.licenses.slice() }; V.open('ulic', id); };
PN.ulic = (V, id) => { const L = V.L; const u = L.users.find(x => x.id === id); return { title: 'Mettre à jour les attributions de licence', sub: esc(u.displayName), body: L.skus.filter(s => s.total > 0).map(s => h.chk('ul.sel', V.d.ul.sel.includes(s.id), `<b>${esc(s.name)}</b><small>${s.total - L.users.filter(x => x.licenses.includes(s.id)).length} disponibles</small>`, { arr: s.id })).join(''), foot: h.btn('Enregistrer', 'ulicsave', { pri: true }) + h.btn('Annuler', 'closepanel') }; };
A.ulicsave = (V) => { const d = V.d.ul; const u = V.L.users.find(x => x.id === d.id); if (d.sel.length && !u.usageLocation) { V.toast('Échec de l\'attribution de licence', 'License cannot be assigned to a user without a usage location specified. Définis d\'abord l\'emplacement d\'utilisation.', 'err'); return; } if (V.act('user.update', { id: u.id, patch: { licenses: d.sel.slice() } }) !== undefined) { V.toast('Licences mises à jour', esc(u.displayName), 'ok'); V.closePanel(); } };
UTABS.devices = (V, u) => ({ cmds: '', body: h.table({ rows: V.L.devices.filter(d => d.owner === u.id), go: d => 'device/' + d.id, empty: 'Aucun appareil.', cols: devCols(V) }) });
UTABS.apps = (V, u) => { const L = V.L; const gs = Q.groupsOf(L, u.id); const rows = L.apps.filter(a => a.assigned.some(x => x.id === u.id || gs.includes(x.id))); return { body: h.table({ rows, go: a => 'app/' + a.id, empty: 'Aucune application affectée.', cols: [{ t: 'Nom', r: a => `<span class="ent-namecell">${h.appTile(a, { cls: 'xs' })}<span class="ent-link">${esc(a.name)}</span></span>` }, { t: 'Rôle', r: () => 'Accès par défaut' }, { t: 'Affecté via', r: a => a.assigned.some(x => x.id === u.id) ? 'Direct' : 'Groupe' }] }) }; };
UTABS.signins = (V, u) => ({ body: X.signinTable ? X.signinTable(V, V.L.signins.filter(s => s.userId === u.id)) : '' });
UTABS.audit = (V, u) => ({ body: X.auditTable ? X.auditTable(V, V.L.audit.filter(a => a.targets.includes(u.upn) || a.by === u.upn)) : '' });
// méthodes d'authentification de l'utilisateur
UTABS.methods = (V, u) => {
  const L = V.L; const usable = new Set(X.usableMethods(L, u));
  const det = m => m.type === 'authenticator' ? esc(m.device) : m.type === 'sms' || m.type === 'voice' ? esc(m.phone) : m.type === 'fido2' ? esc(m.model) + (m.kind === 'synced' ? ' (synchronisée)' : ' (liée à l\'appareil)') : m.type === 'whfb' ? esc(m.device) : m.type === 'tap' ? `Valide jusqu'au ${fdt(m.start + m.life * MIN)}${m.oneTime ? ' · usage unique' : ''}` : m.type === 'email' ? esc(m.email) : '';
  const rowsU = u.methods.filter(m => m.type !== 'password' && usable.has(m.type) && (m.type !== 'tap' || m.start + m.life * MIN > X.now(L)));
  const rowsN = u.methods.filter(m => m.type !== 'password' && !rowsU.includes(m));
  const tcol = [{ t: 'Méthode d\'authentification', r: m => `${ic(m.type === 'fido2' ? 'fingerprint' : m.type === 'tap' ? 'ticket' : m.type === 'whfb' ? 'device' : 'phone', 'c-blue')} ${X.USER_METHOD_LABEL[m.type]}` }, { t: 'Détail', r: det }, { t: '', w: '48px', r: m => `<button type="button" class="ent-ib" data-a="umdel" data-x="${u.id}|${m.id}" aria-label="Supprimer">${ic('trash')}</button>` }];
  return {
    cmds: h.cmd([{ t: 'Ajouter une méthode d\'authentification', i: 'plus', a: 'umadd', x: u.id }, { t: 'Réinitialiser le mot de passe', i: 'key', a: 'upwd', x: u.id }, { t: 'Exiger la réinscription de l\'authentification multifacteur', i: 'refresh', a: 'umrereg', x: u.id }, { t: 'Révoquer les sessions d\'authentification multifacteur', i: 'block', a: 'urevoke', x: u.id }]),
    body: `${h.banner('info', 'Les méthodes « utilisables » sont celles que l\'utilisateur a inscrites <b>et</b> que la stratégie de méthodes d\'authentification l\'autorise à utiliser.')}<h3 class="ent-h3">Méthodes d'authentification utilisables</h3>${h.table({ rows: rowsU, cols: tcol, empty: 'Aucune méthode utilisable : l\'utilisateur ne peut pas faire de MFA.' })}<h3 class="ent-h3">Méthodes d'authentification non utilisables</h3>${h.table({ rows: rowsN, cols: tcol, empty: 'Aucune.' })}<h3 class="ent-h3">Paramètres de méthode de connexion préférée par le système</h3>${h.kv([['Méthode de connexion préférée par le système', h.st('ok', 'Activée (gérée par Microsoft)')], ['Méthode préférée', rowsU.some(m => m.type === 'fido2') ? 'Clé d\'accès (FIDO2)' : rowsU.some(m => m.type === 'authenticator') ? 'Notification push Microsoft Authenticator' : rowsU.some(m => m.type === 'sms') ? 'SMS' : '—']])}`,
  };
};
A.umdel = (V, x) => { const [uid, mid] = x.split('|'); V.dialog({ title: 'Supprimer la méthode ?', icon: 'trash', body: '<p>L\'utilisateur ne pourra plus utiliser cette méthode.</p>', okT: 'Oui', cancelT: 'Non', ok: V2 => V2.act('user.removeMethod', { id: uid, methodId: mid }, ['Méthode supprimée', '']) }); };
A.umrereg = (V, id) => V.dialog({ title: 'Exiger la réinscription de l\'authentification multifacteur ?', icon: 'refresh', body: '<p>Les méthodes MFA inscrites (Authenticator, téléphone, OATH logiciel) seront supprimées : l\'utilisateur devra en inscrire de nouvelles à sa prochaine connexion. Pratique quand il a changé de téléphone. Pense au <b>passe d\'accès temporaire</b> pour l\'aider à se réinscrire.</p>', okT: 'OK', cancelT: 'Annuler', ok: V2 => V2.act('user.requireReregister', { id }, ['Réinscription exigée', '']) });
A.umadd = (V, id) => { V.d.uma = { id, type: '', life: V.L.authm.methods.tap.defLife, oneTime: V.L.authm.methods.tap.oneTime, phone: '+33 6 ', email: '' }; V.open('umadd', id); };
PN.umadd = (V, id) => {
  const L = V.L, d = V.d.uma; const u = L.users.find(x => x.id === id);
  if (d.created) { const m = d.created; return { title: 'Passe d\'accès temporaire', sub: esc(u.displayName), body: `${h.banner('ok', 'Passe d\'accès temporaire créé.')}<div class="ent-tapcode"><small>Passe d'accès temporaire</small><b>${esc(m.code)}</b>${h.btn('Copier', 'copy', { x: m.code, icon: 'copy' })}</div>${h.kv([['Valide à partir de', fdt(m.start)], ['Expire le', fdt(m.start + m.life * MIN)], ['Usage unique', m.oneTime ? 'Oui' : 'Non']])}<p class="ent-mut">Communique-le à l'utilisateur par un canal sûr (en personne, appel vidéo vérifié). Il lui servira à se connecter sans mot de passe pour inscrire sa clé d'accès.</p>`, foot: h.btn('OK', 'closepanel', { pri: true }) }; }
  const tap = L.authm.methods.tap;
  let extra = '';
  if (d.type === 'tap') extra = (X.methodEnabledFor(L, 'tap', u) && tap.enabled ? '' : h.banner('err', 'La méthode <b>Passe d\'accès temporaire</b> n\'est pas activée pour cet utilisateur dans la stratégie de méthodes d\'authentification.')) + h.field('Heure de début', h.inp('uma.startTxt', 'Maintenant', { dis: true })) + h.field('Durée d\'activation (minutes)', h.inp('uma.life', d.life, { num: true, type: 'number' }), { help: `Entre ${tap.minLife} et ${tap.maxLife} minutes (stratégie).` }) + h.field('Utilisation unique', h.yesno('uma.oneTime', d.oneTime));
  if (d.type === 'sms') extra = h.field('Numéro de téléphone', h.inp('uma.phone', d.phone), { req: true });
  if (d.type === 'email') extra = h.field('Adresse e-mail', h.inp('uma.email', d.email), { req: true });
  return { title: 'Ajouter une méthode d\'authentification', sub: esc(u.displayName), body: h.field('Choisir une méthode', h.sel('uma.type', d.type, [['', 'Choisir une méthode'], ['tap', 'Passe d\'accès temporaire'], ['sms', 'Numéro de téléphone'], ['email', 'E-mail']])) + extra, foot: h.btn('Ajouter', 'umaddgo', { pri: true, dis: !d.type }) + h.btn('Annuler', 'closepanel') };
};
A.umaddgo = (V) => { const d = V.d.uma; const r = V.act('user.addMethod', { id: d.id, type: d.type, life: +d.life, oneTime: !!d.oneTime, phone: d.phone, email: d.email }); if (r === undefined && d.type === 'tap') return; if (d.type === 'tap') { d.created = r; V.toast('Passe d\'accès temporaire créé', '', 'ok'); V.render(); } else { V.toast('Méthode ajoutée', '', 'ok'); V.closePanel(); } };

// ===================================================================== GROUPES
X.ROUTE_URL.groups = 'view/Microsoft_AAD_IAM/GroupsManagementMenuBlade/~/AllGroups';
X.ROUTE_URL.group = (p) => `view/Microsoft_AAD_IAM/GroupDetailsMenuBlade/~/${p[2] || 'Overview'}/groupId/${p[1]}`;
X.ROUTE_URL.newgroup = 'view/Microsoft_AAD_IAM/AddGroupBlade';
const groupsMenu = active => ({ active, items: [['all', 'Tous les groupes', 'users', 'groups'], ['deleted', 'Groupes supprimés', 'trash'], ['diag', 'Diagnostiquer et résoudre les problèmes', 'diag', 'diag'], ['sep', 'Paramètres'], ['general', 'Général', 'gear'], ['expiration', 'Expiration', 'clock'], ['naming', 'Stratégie de nommage', 'list'], ['sep', 'Activité'], ['reviews', 'Révisions d\'accès', 'gov', 'gov/reviews'], ['audit', 'Journaux d\'audit', 'log', 'audit']] });
PG.groups = (V) => {
  const L = V.L; const f = V.d.gf = V.d.gf || { q: '', type: 'all', mem: 'all' };
  let rows = L.groups.filter(g => !g.deleted); const q = norm(f.q);
  if (q) rows = rows.filter(g => norm(g.name).includes(q) || norm(g.desc).includes(q) || g.id.startsWith(q));
  if (f.type !== 'all') rows = rows.filter(g => g.type === f.type);
  if (f.mem !== 'all') rows = rows.filter(g => g.membership === f.mem);
  rows = rows.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const sel = X.sel(V, 'groups', rows);
  return {
    crumbs: [['Accueil', 'home']], title: 'Groupes | Tous les groupes', icon: 'users', menu: groupsMenu('all'),
    cmds: h.cmd([{ t: 'Nouveau groupe', i: 'plus', go: 'newgroup' }, { t: 'Télécharger les groupes', i: 'download' }, '|', { t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Gérer la vue', i: 'cols', menu: true }, '|', { t: 'Supprimer', i: 'trash', a: 'delgroups', dis: !sel.set.size }, '|', { t: 'Des commentaires ?', i: 'smile' }]),
    body: `<div class="ent-filters">${h.search('gf.q', f.q, 'Rechercher')}${h.pill('Type de groupe', 'gf.type', f.type, [['all', 'Tous'], ['security', 'Sécurité'], ['m365', 'Microsoft 365']])}${h.pill('Type d\'appartenance', 'gf.mem', f.mem, [['all', 'Tous'], ['assigned', 'Attribué'], ['dynamic', 'Dynamique']])}</div><div class="ent-count">${rows.length} groupe${rows.length > 1 ? 's' : ''} trouvé${rows.length > 1 ? 's' : ''}</div>
    ${h.table({ sel, rows, go: g => 'group/' + g.id, cols: [{ t: 'Nom', sort: 1, r: g => `<span class="ent-namecell"><span class="ent-av grp xs">${ic('users')}</span><span class="ent-link">${esc(g.name)}</span></span>` }, { t: 'ID d\'objet', r: g => `<span class="ent-mono">${g.id}</span>` }, { t: 'Type de groupe', r: g => g.type === 'm365' ? 'Microsoft 365' : 'Sécurité' }, { t: 'Type d\'appartenance', r: g => g.membership === 'dynamic' ? 'Dynamique' : 'Attribué' }, { t: 'E-mail', r: g => esc(g.mail) }, { t: 'Source', r: g => g.source === 'ad' ? 'Windows Server AD' : 'Cloud' }] })}`,
  };
};
A.delgroups = (V) => { const set = V.ui.sel.groups; V.dialog({ title: 'Supprimer les groupes sélectionnés ?', icon: 'trash', body: `<p>${set.size} groupe(s).</p>`, okT: 'Oui', cancelT: 'Non', ok: V2 => { for (const id of [...set]) V2.act('group.delete', { id }); set.clear(); V2.toast('Groupes supprimés', '', 'ok'); } }); };
PG.newgroup = (V) => {
  const L = V.L; const d = V.d.ng = V.d.ng || { type: 'security', name: '', desc: '', roleAssignable: false, membership: 'assigned', owners: [L.me], members: [], rule: '' };
  const memLabel = d.membership === 'assigned' ? (d.members.length ? `${d.members.length} membre(s) sélectionné(s)` : 'Aucun membre sélectionné') : '';
  return {
    crumbs: [['Accueil', 'home'], ['Groupes', 'groups']], title: 'Nouveau groupe', dots: false, close: 'groups',
    body: `${h.field('Type de groupe', h.sel('ng.type', d.type, [['security', 'Sécurité'], ['m365', 'Microsoft 365']]), { req: true })}
    ${h.field('Nom du groupe', h.inp('ng.name', d.name, { live: true }), { req: true })}
    ${h.field('Description du groupe', h.inp('ng.desc', d.desc))}
    ${h.field('Des rôles Microsoft Entra peuvent être attribués au groupe', h.yesno('ng.roleAssignable', d.roleAssignable, { dis: d.membership !== 'assigned' }), { info: 'Uniquement à la création, et seulement pour un groupe à appartenance attribuée.' })}
    ${h.field('Type d\'appartenance', h.sel('ng.membership', d.membership, [['assigned', 'Attribué'], ['dynamic', 'Utilisateur dynamique'], ['dyndev', 'Appareil dynamique']], { dis: d.roleAssignable }), { req: true })}
    ${h.field('Propriétaires', h.link(d.owners.length ? `${d.owners.length} propriétaire(s) sélectionné(s)` : 'Aucun propriétaire sélectionné', null, { a: 'ngowners' }))}
    ${d.membership === 'assigned' ? h.field('Membres', h.link(memLabel, null, { a: 'ngmembers' })) : h.field(d.membership === 'dyndev' ? 'Membres d\'appareils dynamiques' : 'Membres d\'utilisateurs dynamiques', `${h.link(d.rule ? 'Modifier la requête dynamique' : 'Ajouter une requête dynamique', null, { a: 'ngrule' })}${d.rule ? `<pre class="ent-rulepre">${esc(d.rule)}</pre>` : ''}`, { req: true })}
    ${d.membership !== 'assigned' ? h.banner('info', 'L\'appartenance dynamique nécessite Microsoft Entra ID P1 (inclus dans ta licence Microsoft 365 E3) pour chaque membre.') : ''}`,
    foot: h.btn('Créer', 'ngcreate', { pri: true, dis: !d.name.trim() || (d.membership !== 'assigned' && !d.rule) }),
  };
};
A.ngowners = (V) => X.openPicker(V, { what: 'users', key: 'ng.owners', title: 'Ajouter des propriétaires' });
A.ngmembers = (V) => X.openPicker(V, { what: 'principals', key: 'ng.members', title: 'Ajouter des membres' });
A.ngrule = (V) => { const d = V.d.ng; X.openRule(V, { key: 'ng.rule', kind: d.membership === 'dyndev' ? 'device' : 'user' }); };
A.ngcreate = (V) => {
  const d = V.d.ng;
  const g = V.act('group.create', { name: d.name.trim(), desc: d.desc, type: d.type, membership: d.membership === 'assigned' ? 'assigned' : 'dynamic', rule: d.rule, roleAssignable: d.roleAssignable, owners: d.owners, members: d.members });
  if (!g) return; V.toast('Groupe créé', `Le groupe « ${esc(g.name)} » a été créé.`, 'ok'); delete V.d.ng; V.go('groups');
};
// ---------- éditeur de règle d'appartenance dynamique
const ruleToRows = (rule) => {
  try { const ast = X.parseRule(rule); const rows = []; let ok = true;
    const walk = (n, conn) => { if (n.k === 'and' || n.k === 'or') { walk(n.a, conn); walk(n.b, n.k === 'and' ? 'And' : 'Or'); } else if (n.k === 'cmp') rows.push({ conn: rows.length ? conn : '', prop: n.prop, op: n.op, v: Array.isArray(n.v) ? JSON.stringify(n.v) : String(n.v) }); else ok = false; };
    walk(ast, 'And'); return ok ? rows : null; } catch (e) { return null; }
};
const rowsToRule = (rows, kind) => rows.filter(r => r.prop).map((r, i) => { const propName = (X.RULE_PROP_NAMES[kind].find(p => p.toLowerCase() === r.prop) || r.prop); const opName = (X.RULE_OPS.find(o => o[0].toLowerCase() === r.op) || [r.op])[0]; const bool = X.RULE_PROPS[kind][r.prop] === 'bool'; const val = bool ? (String(r.v).toLowerCase() === 'true' ? 'true' : 'false') : /^-(not)?in$/.test(r.op) ? (String(r.v).trim().startsWith('[') ? r.v : '[' + String(r.v).split(',').map(s => '"' + s.trim() + '"').join(',') + ']') : '"' + String(r.v).replace(/"/g, '') + '"'; return (i ? ` -${(r.conn || 'And').toLowerCase()} ` : '') + `(${kind}.${propName} ${opName} ${val})`; }).join('');
X.openRule = (V, o) => {
  const cur = V.dget(o.key) || '';
  V.d.rb = { key: o.key, kind: o.kind, text: cur, mode: 'builder', rows: (cur && ruleToRows(cur)) || [{ conn: '', prop: o.kind === 'device' ? 'deviceostype' : 'department', op: '-eq', v: '' }], tab: 'cfg', val: [], save: o.save || null };
  if (cur && !ruleToRows(cur)) V.d.rb.mode = 'text';
  V.open('rule', o, { stack: !!V.ui.panel });
};
PN.rule = (V) => {
  const L = V.L, d = V.d.rb; const kind = d.kind;
  const ruleText = d.mode === 'text' ? d.text : rowsToRule(d.rows, kind);
  let err = null, matches = null;
  if (ruleText.trim()) { try { const ast = X.parseRule(ruleText); matches = kind === 'device' ? L.devices.filter(x => X.evalRule(ast, x)) : L.users.filter(u => !u.deleted && X.evalRule(ast, u)); } catch (e) { err = e; } }
  let body;
  if (d.tab === 'cfg') {
    body = `<p class="ent-lead">Vous pouvez utiliser le générateur de règles ou la zone de texte de syntaxe de règle pour créer ou modifier une règle d'appartenance dynamique. ${h.link('En savoir plus', null, { a: 'noop' })}</p>
    ${d.mode === 'builder' ? `<div class="ent-rb"><div class="ent-rbh"><span>Et/Ou</span><span>Propriété</span><span>Opérateur</span><span>Valeur</span><span></span></div>${d.rows.map((r, i) => `<div class="ent-rbr">${i ? h.sel(`rb.rows.${i}.conn`, r.conn || 'And', [['And', 'Et'], ['Or', 'Ou']]) : '<span></span>'}${h.sel(`rb.rows.${i}.prop`, r.prop, X.RULE_PROP_NAMES[kind].map(p => [p.toLowerCase(), p]))}${h.sel(`rb.rows.${i}.op`, r.op, X.RULE_OPS.map(([v, t]) => [v.toLowerCase(), t]))}${X.RULE_PROPS[kind][r.prop] === 'bool' ? h.sel(`rb.rows.${i}.v`, String(r.v || 'true').toLowerCase(), [['true', 'true'], ['false', 'false']]) : h.inp(`rb.rows.${i}.v`, r.v, { live: true, ph: 'Ajouter une valeur', aria: 'Valeur' })}<button type="button" class="ent-ib" data-a="rbdel" data-x="${i}" aria-label="Supprimer l'expression" ${d.rows.length < 2 ? 'disabled' : ''}>${ic('trash')}</button></div>`).join('')}</div>${h.btn('Ajouter une expression', 'rbadd', { icon: 'plus' })}` : ''}
    <div class="ent-rbsyn"><div class="ent-rbsynh"><b>Syntaxe de la règle</b>${h.link(d.mode === 'builder' ? 'Modifier' : 'Revenir au générateur', null, { a: 'rbmode' })}</div>${d.mode === 'text' ? h.area('rb.text', d.text, { live: true, rows: 4 }) : `<pre class="ent-rulepre">${esc(ruleText) || '<span class="ent-mut">(vide)</span>'}</pre>`}</div>
    ${err ? h.banner('err', `Règle non valide : ${esc(err.message)}`) : matches ? h.banner('info', `Aperçu : <b>${matches.length}</b> ${kind === 'device' ? 'appareil(s)' : 'utilisateur(s)'} correspond(ent) actuellement à cette règle. Teste des cas précis dans l'onglet « Valider les règles ».`) : ''}`;
  } else {
    const val = d.val.map(id => kind === 'device' ? L.devices.find(x => x.id === id) : L.users.find(u => u.id === id)).filter(Boolean);
    body = `<p class="ent-lead">Ajoutez des utilisateurs pour vérifier s'ils seraient membres du groupe avec cette règle.</p>${h.btn('Ajouter des ' + (kind === 'device' ? 'appareils' : 'utilisateurs'), 'rbvaladd', { icon: 'plus' })}${err ? h.banner('err', esc(err.message)) : ''}${h.table({ rows: val, empty: 'Aucun élément à valider.', cols: [{ t: 'Nom', r: x => esc(x.displayName || x.name) }, { t: kind === 'device' ? 'Système' : 'Service', r: x => esc(kind === 'device' ? x.os : x.department) }, { t: 'État d\'appartenance', r: x => { if (err || !ruleText) return '—'; const ok = X.evalRule(X.parseRule(ruleText), x); return ok ? h.st('ok', 'Membre') : h.st('err', 'Non membre'); } }] })}`;
  }
  return { title: 'Règles d\'appartenance dynamique', xwide: true, body: h.tabs([['cfg', 'Configurer les règles'], ['val', 'Valider les règles']], d.tab, 'rbtab') + body, foot: h.btn('Enregistrer', 'rbsave', { pri: true, dis: !!err || !ruleText.trim() }) + h.btn('Ignorer', 'closepanel') };
};
A.rbtab = (V, x) => { V.d.rb.tab = x; V.render(); };
A.rbadd = (V) => { V.d.rb.rows.push({ conn: 'And', prop: V.d.rb.kind === 'device' ? 'deviceostype' : 'department', op: '-eq', v: '' }); V.render(); };
A.rbdel = (V, i) => { V.d.rb.rows.splice(+i, 1); if (V.d.rb.rows[0]) V.d.rb.rows[0].conn = ''; V.render(); };
A.rbmode = (V) => { const d = V.d.rb; if (d.mode === 'builder') { d.text = rowsToRule(d.rows, d.kind); d.mode = 'text'; } else { const r = ruleToRows(d.text); if (!r) { V.toast('Retour impossible', 'Cette règle est trop complexe pour le générateur (parenthèses imbriquées, -not…). Continue dans la zone de texte.', 'err'); return; } d.rows = r; d.mode = 'builder'; } V.render(); };
A.rbvaladd = (V) => X.openPicker(V, { what: V.d.rb.kind === 'device' ? 'devices' : 'users', key: 'rb.val', title: 'Sélectionner les éléments à valider' });
A.rbsave = (V) => { const d = V.d.rb; const text = d.mode === 'text' ? d.text.trim() : rowsToRule(d.rows, d.kind); try { X.parseRule(text); } catch (e) { V.toast('Règle non valide', esc(e.message), 'err'); return; } if (d.save) { const ok = A[d.save](V, text); if (ok === false) return; } else V.dset(d.key, text); V.closePanel(); };
// ---------- fiche groupe
const groupMenu = (g, active) => ({ active, items: [['overview', 'Vue d\'ensemble', 'users', `group/${g.id}`], ['diag', 'Diagnostiquer et résoudre les problèmes', 'diag', 'diag'], ['sep', 'Gérer'], ['props', 'Propriétés', 'list', `group/${g.id}/props`], ['members', 'Membres', 'user', `group/${g.id}/members`], ['owners', 'Propriétaires', 'user', `group/${g.id}/owners`], ['roles', 'Rôles et administrateurs', 'role', `group/${g.id}/roles`], ['au', 'Unités administratives', 'domain'], ['memberof', 'Appartenances aux groupes', 'users'], ['apps', 'Applications', 'apps', `group/${g.id}/apps`], ['licenses', 'Licences', 'license'], ['azure', 'Accès Azure', 'key']].concat(g.membership === 'dynamic' ? [['rules', 'Règles d\'appartenance dynamique', 'gear', `group/${g.id}/rules`]] : []).concat([['sep', 'Activité'], ['reviews', 'Révisions d\'accès', 'gov', 'gov/reviews'], ['audit', 'Journaux d\'audit', 'log', `group/${g.id}/audit`]]) });
PG.group = (V, parts) => {
  const L = V.L; const g = L.groups.find(x => x.id === parts[1] && !x.deleted); if (!g) return PG.notfound(V, parts);
  const tab = parts[2] || 'overview';
  const base = { crumbs: [['Accueil', 'home'], ['Groupes', 'groups']], title: esc(g.name), sub: 'Groupe', icon: 'users', menu: groupMenu(g, tab) };
  const mem = g.members.map(id => Q.obj(L, id)).filter(Boolean);
  let r = {};
  if (tab === 'members') {
    const sel = X.sel(V, 'gmem', mem);
    r = { cmds: h.cmd([{ t: 'Ajouter des membres', i: 'plus', a: 'gaddm', x: g.id, dis: g.membership === 'dynamic' || g.source === 'ad' }, { t: 'Supprimer', i: 'trash', a: 'gremm', x: g.id, dis: !sel.set.size || g.membership === 'dynamic' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Opérations en bloc', i: 'list', menu: true }]) + (g.membership === 'dynamic' ? h.banner('info', 'L\'appartenance à ce groupe est <b>dynamique</b> : les membres sont calculés par la règle. Pour ajouter quelqu\'un, modifie ses attributs (par exemple son service) ou la règle.') : '') + (g.source === 'ad' ? h.banner('info', 'Groupe synchronisé depuis Windows Server AD : gère ses membres dans l\'Active Directory local.') : ''),
      body: `<div class="ent-count">${mem.length} membre${mem.length > 1 ? 's' : ''} direct${mem.length > 1 ? 's' : ''}</div>` + h.table({ sel: g.membership === 'dynamic' ? null : sel, rows: mem, limit: V.ui.lim.gmem || 100, moreX: 'gmem', go: o => o.upn ? 'user/' + o.id : o.members ? 'group/' + o.id : 'device/' + o.id, empty: 'Aucun membre.', cols: [{ t: 'Nom', r: o => `<span class="ent-namecell">${o.upn ? h.av(o.displayName, { cls: 'xs' }) : `<span class="ent-av grp xs">${ic(o.members ? 'users' : 'device')}</span>`}<span class="ent-link">${esc(o.displayName || o.name)}</span></span>` }, { t: 'Type', r: o => o.upn ? 'Utilisateur' : o.members ? 'Groupe' : 'Appareil' }, { t: 'E-mail', r: o => esc(o.mail || '') }, { t: 'Type d\'utilisateur', r: o => o.upn ? (o.userType === 'Guest' ? 'Invité' : 'Membre') : '' }] }) };
  } else if (tab === 'owners') r = { cmds: h.cmd([{ t: 'Ajouter des propriétaires', i: 'plus', a: 'gaddo', x: g.id }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: h.table({ rows: g.owners.map(id => Q.obj(L, id)).filter(Boolean), go: o => 'user/' + o.id, cols: [{ t: 'Nom', r: o => esc(o.displayName) }, { t: 'Nom d\'utilisateur principal', r: o => esc(o.upn) }] }) };
  else if (tab === 'rules') {
    let err = null; try { X.parseRule(g.rule); } catch (e) { err = e.message; }
    r = { cmds: h.cmd([{ t: 'Enregistrer', i: 'check', a: 'noop', dis: true }, { t: 'Ignorer', i: 'x', a: 'noop', dis: true }, '|', { t: 'Des commentaires ?', i: 'smile' }]), body: `<p class="ent-lead">Règle d'appartenance dynamique actuelle de ce groupe. Le traitement est continu : chaque modification d'un attribut utilisateur est réévaluée.</p><pre class="ent-rulepre lg">${esc(g.rule)}</pre>${err ? h.banner('err', esc(err)) : ''}${h.kv([['État du traitement de l\'appartenance', h.st('ok', g.processing)], ['Dernière mise à jour de l\'appartenance', fdt(X.now(L) - 4 * MIN)], ['Membres actuels', g.members.length]])}<p>${h.btn('Modifier la règle', 'geditrule', { pri: true, x: g.id, icon: 'edit', dis: g.source === 'ad' })}</p>` };
  } else if (tab === 'roles') { const list = L.assign.filter(a => a.principalId === g.id); r = { cmds: h.cmd([{ t: 'Ajouter des attributions', i: 'plus', a: 'gaddrole', x: g.id, dis: !g.roleAssignable }]), body: (g.roleAssignable ? '' : h.banner('info', 'Ce groupe n\'a pas été créé avec l\'option « Des rôles Microsoft Entra peuvent être attribués au groupe » : il ne peut pas recevoir de rôle (option non modifiable après création).')) + h.table({ rows: list, empty: 'Aucun rôle attribué.', cols: [{ t: 'Rôle', r: a => esc(Q.role(L, a.roleId).name) }, { t: 'Type', r: a => a.type === 'eligible' ? 'Éligible' : 'Actif' }] }) }; }
  else if (tab === 'apps') r = { body: h.table({ rows: L.apps.filter(a => a.assigned.some(x => x.id === g.id)), go: a => 'app/' + a.id, empty: 'Aucune application.', cols: [{ t: 'Nom', r: a => `<span class="ent-namecell">${h.appTile(a, { cls: 'xs' })}<span class="ent-link">${esc(a.name)}</span></span>` }, { t: 'Rôle', r: () => 'Accès par défaut' }] }) };
  else if (tab === 'audit') r = { body: X.auditTable ? X.auditTable(V, L.audit.filter(a => a.targets.includes(g.name))) : '' };
  else if (tab === 'props') r = { cmds: h.cmd([{ t: 'Enregistrer', i: 'check', a: 'noop', dis: true }, { t: 'Ignorer', i: 'x', a: 'noop', dis: true }]), body: h.kv([['Nom du groupe', esc(g.name)], ['Description', esc(g.desc)], ['Type de groupe', g.type === 'm365' ? 'Microsoft 365' : 'Sécurité'], ['Type d\'appartenance', g.membership === 'dynamic' ? (g.kind === 'device' ? 'Appareil dynamique' : 'Utilisateur dynamique') : 'Attribué'], ['Des rôles Microsoft Entra peuvent être attribués au groupe', g.roleAssignable ? 'Oui' : 'Non'], ['ID d\'objet', h.copyv(g.id)]]) };
  else {
    const users = mem.filter(o => o.upn).length, groups = mem.filter(o => o.members).length, devs = mem.filter(o => o.os).length;
    r = { cmds: h.cmd([{ t: 'Supprimer', i: 'trash', a: 'gdel', x: g.id, dis: g.source === 'ad' }, '|', { t: 'Des commentaires ?', i: 'smile' }]), body: `<div class="ent-uhead"><span class="ent-av grp xl">${ic('users')}</span><div><h2>${esc(g.name)}</h2><p>${esc(g.desc)}</p></div></div>${h.card('', h.kv([['Type d\'appartenance', g.membership === 'dynamic' ? 'Dynamique' : 'Attribué'], ['Source', g.source === 'ad' ? 'Windows Server AD' : 'Cloud'], ['Type', g.type === 'm365' ? 'Microsoft 365' : 'Sécurité'], ['ID d\'objet', h.copyv(g.id)], ['Créé le', fdt(g.created)], ['Peut recevoir des rôles', g.roleAssignable ? 'Oui' : 'Non']].concat(g.membership === 'dynamic' ? [['État du traitement de l\'appartenance', h.st('ok', g.processing)], ['Règle', `<code>${esc(g.rule)}</code>`]] : []), { cls: 'two' }))}<div class="ent-grid4">${[['Membres directs', mem.length], ['Utilisateurs', users], ['Groupes', groups], ['Appareils', devs], ['Propriétaires', g.owners.length]].map(([t, v]) => `<div class="ent-stat sm"><span><b>${v}</b><small>${t}</small></span></div>`).join('')}</div>` };
  }
  return Object.assign(base, r);
};
A.gaddm = (V, id) => { V.d.gam = { id, sel: [] }; X.openPicker(V, { what: 'principals', key: 'gam.sel', title: 'Ajouter des membres', exclude: [id].concat(V.L.groups.find(g => g.id === id).members), done: 'gaddmdone' }); };
A.gaddmdone = (V) => { const d = V.d.gam; let n = 0; for (const m of d.sel) if (V.act('group.addMember', { id: d.id, member: m }) !== undefined) n++; if (n) V.toast('Membres ajoutés', `${n} membre(s) ajouté(s) au groupe.`, 'ok'); V.render(); };
A.gremm = (V, id) => { const set = V.ui.sel.gmem; const ids = [...set]; V.dialog({ title: 'Supprimer les membres sélectionnés ?', icon: 'trash', body: `<p>${ids.length} membre(s).</p>`, okT: 'Oui', cancelT: 'Non', ok: V2 => { for (const m of ids) V2.act('group.removeMember', { id, member: m }); set.clear(); V2.toast('Membres supprimés', '', 'ok'); } }); };
A.gaddo = (V, id) => { V.d.gao = { id, sel: [] }; X.openPicker(V, { what: 'users', key: 'gao.sel', title: 'Ajouter des propriétaires', done: 'gaddodone' }); };
A.gaddodone = (V) => { for (const u of V.d.gao.sel) V.act('group.addOwner', { id: V.d.gao.id, owner: u }); V.render(); };
A.gdel = (V, id) => { const g = V.L.groups.find(x => x.id === id); V.dialog({ title: `Supprimer « ${esc(g.name)} » ?`, icon: 'trash', body: '<p>Les groupes de sécurité supprimés ne peuvent pas être restaurés.</p>', okT: 'Oui', cancelT: 'Non', ok: V2 => { if (V2.act('group.delete', { id }, ['Groupe supprimé', esc(g.name)]) !== undefined || g.deleted) V2.go('groups'); } }); };
A.geditrule = (V, id) => { const g = V.L.groups.find(x => x.id === id); V.d.gr = { id, rule: g.rule }; X.openRule(V, { key: 'gr.rule', kind: g.kind === 'device' ? 'device' : 'user', save: 'gsaverule' }); };
A.gsaverule = (V, text) => { const r = V.act('group.update', { id: V.d.gr.id, patch: { rule: text } }); if (r === undefined && V.L.groups.find(g => g.id === V.d.gr.id).rule !== text) return false; V.toast('Règle enregistrée', 'Le traitement de l\'appartenance dynamique a démarré.', 'ok'); return true; };
A.gaddrole = (V, id) => { V.d.uar = { id, sel: [] }; X.openPicker(V, { what: 'roles', key: 'uar.sel', title: 'Ajouter des attributions', done: 'uaddroledone' }); };

// ===================================================================== RÔLES ET ADMINISTRATEURS
X.ROUTE_URL.roles = 'view/Microsoft_AAD_IAM/AllRolesBlade';
X.ROUTE_URL.role = (p) => `view/Microsoft_AAD_IAM/RoleMenuBlade/~/RoleMembers/objectId/${p[1]}/roleName/${encodeURIComponent((X.ROLE_DEFS.find(r => r.id === p[1]) || {}).en || '')}`;
PG.roles = (V) => {
  const L = V.L; const f = V.d.rf = V.d.rf || { q: '' }; const q = norm(f.q);
  const rows = X.ROLE_DEFS.filter(r => !q || norm(r.name).includes(q) || norm(r.desc).includes(q));
  return {
    crumbs: [['Accueil', 'home']], title: 'Rôles et administrateurs | Tous les rôles', icon: 'role', menu: { active: 'all', items: [['all', 'Tous les rôles', 'role', 'roles'], ['diag', 'Diagnostiquer et résoudre les problèmes', 'diag', 'diag'], ['sep', 'Activité'], ['audit', 'Journaux d\'audit', 'log', 'audit'], ['sep', 'Dépannage + support'], ['support', 'Nouvelle demande de support', 'help']] },
    cmds: h.cmd([{ t: 'Nouveau rôle personnalisé', i: 'plus' }, { t: 'Supprimer un rôle personnalisé', i: 'trash', dis: true }, { t: 'Télécharger les attributions', i: 'download' }, '|', { t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Aperçu des fonctionnalités', i: 'sparkle' }]),
    body: `${L.tenant.p2 ? h.banner('info', 'Privileged Identity Management est disponible : préfère des attributions <b>éligibles</b> pour les rôles privilégiés. ' + h.link('Ouvrir PIM', 'pim')) : h.banner('info', 'Obtenez un accès juste-à-temps à un rôle quand vous en avez besoin avec Privileged Identity Management (Microsoft Entra ID P2). ' + h.link('En savoir plus sur PIM', 'pim'))}
    <p class="ent-lead">Votre rôle : <b>Administrateur général</b> et 0 autre(s) rôle(s). Les administrateurs généraux peuvent tout faire : limite leur nombre et utilise le rôle le moins privilégié pour chaque tâche.</p>
    <div class="ent-filters">${h.search('rf.q', f.q, 'Rechercher par nom ou description')}</div>
    ${h.table({ rows, go: r => 'role/' + r.id, cols: [{ t: 'Rôle', r: r => `<span class="ent-link">${esc(r.name)}</span>${r.priv ? ' <span class="ent-tag priv" title="Rôle privilégié">PRIVILÉGIÉ</span>' : ''}` }, { t: 'Description', r: r => `<span class="ent-desc">${esc(r.desc)}</span>` }, { t: 'Type', r: () => 'Intégré' }, { t: 'Attributions', w: '110px', r: r => { const n = Q.roleMembers(L, r.id).length + (L.tenant.p2 ? Q.roleMembers(L, r.id, 'eligible').length : 0); return n ? `<b>${n}</b>` : ''; } }] })}`,
  };
};
PG.role = (V, parts) => {
  const L = V.L; const r = Q.role(L, parts[1]); if (!r) return PG.notfound(V, parts);
  const tab = parts[2] || 'members';
  const p2 = !!L.tenant.p2; const at = X.tabOf(V, 'roleasg', 'active');
  const list = L.assign.filter(a => a.roleId === r.id && (p2 ? a.type === (at === 'eligible' ? 'eligible' : 'active') && (at !== 'expired') : a.type === 'active'));
  const sel = X.sel(V, 'rasg', list);
  const body = tab === 'desc' ? `<h3 class="ent-h3">Résumé</h3><p>${esc(r.desc)}</p>${h.kv([['Nom', esc(r.name)], ['Nom dans Microsoft Graph', `<code>${esc(r.en)}</code>`], ['ID de modèle', h.copyv(r.id)], ['Privilégié', r.priv ? 'Oui' : 'Non']])}` : `${p2 ? h.tabs([['eligible', 'Attributions éligibles'], ['active', 'Attributions actives'], ['expired', 'Attributions expirées']], at, 'tab', 'roleasg:') : ''}${r.id === X.GA ? h.banner(Q.gaUsers(L).length > 4 ? 'warn' : 'info', `<b>${Q.gaUsers(L).length} administrateur(s) général(aux).</b> Garde au moins 2 comptes d'accès d'urgence (cloud uniquement, exclus de l'accès conditionnel, protégés par clé FIDO2) et moins de 5 administrateurs généraux au total.`) : ''}
    ${h.table({ sel, rows: list, empty: 'Aucune attribution.', cols: [{ t: 'Nom', r: a => { const o = Q.obj(L, a.principalId); return o ? `<span class="ent-namecell">${o.upn ? h.av(o.displayName, { cls: 'xs' }) : `<span class="ent-av grp xs">${ic('users')}</span>`}<a class="ent-link" href="javascript:void 0" data-go="${o.upn ? 'user/' : 'group/'}${o.id}">${esc(o.displayName || o.name)}</a></span>` : esc(a.principalId); } }, { t: 'Nom d\'utilisateur principal', r: a => esc((Q.obj(L, a.principalId) || {}).upn || '') }, { t: 'Type', r: a => (Q.obj(L, a.principalId) || {}).upn ? ((Q.obj(L, a.principalId) || {}).userType === 'Guest' ? 'Invité' : 'Utilisateur') : 'Groupe' }, { t: 'Étendue', r: () => 'Annuaire' }, { t: 'Fin', r: a => a.end ? fdt(a.end) : 'Permanent' }] })}`;
  return {
    crumbs: [['Accueil', 'home'], ['Rôles et administrateurs', 'roles']], title: (tab === 'desc' ? 'Description' : 'Attributions') + ' | ' + esc(r.name), sub: 'Rôle intégré', icon: 'role',
    menu: { active: tab, items: [['members', 'Attributions', 'user', `role/${r.id}`], ['desc', 'Description', 'info', `role/${r.id}/desc`], ['settings', 'Paramètres de rôle', 'gear', p2 ? 'pim/roles' : null]] },
    cmds: tab === 'desc' ? '' : h.cmd([{ t: 'Ajouter des attributions', i: 'plus', a: 'raddasg', x: r.id }, { t: 'Supprimer les attributions', i: 'trash', a: 'rremasg', x: r.id, dis: !sel.set.size }, '|', { t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Gérer la vue', i: 'cols', menu: true }, { t: 'Des commentaires ?', i: 'smile' }]),
    body,
  };
};
A.raddasg = (V, rid) => { V.d.ra = { rid, sel: [], type: V.L.tenant.p2 ? 'eligible' : 'active', just: '', perm: true, days: 30 }; V.open('raddasg', rid); };
PN.raddasg = (V, rid) => {
  const L = V.L, d = V.d.ra, r = Q.role(L, rid);
  return { title: 'Ajouter des attributions', sub: 'Privileged Identity Management | Rôles Microsoft Entra', wide: true, body: `${h.field('Rôle', `<b>${esc(r.name)}</b>`)}${h.field('Étendue', 'Annuaire')}${h.field('Sélectionner un ou plusieurs membres', `${h.link(d.sel.length ? `${d.sel.length} membre(s) sélectionné(s)` : 'Aucun membre sélectionné', null, { a: 'rapick' })}<div class="ent-chips">${d.sel.map(id => h.chip(esc(Q.name(L, id)), 'rarm', id)).join('')}</div>`, { req: true })}
    ${L.tenant.p2 ? h.field('Type d\'attribution', h.rad('ra.type', d.type, [['eligible', 'Éligible', 'Le membre doit activer le rôle (juste-à-temps, avec justification et MFA)'], ['active', 'Actif', 'Le rôle est utilisable immédiatement']])) + h.field('Attribuer de manière permanente', h.chk('ra.perm', d.perm, '')) + (!d.perm ? h.field('Durée (jours)', h.inp('ra.days', d.days, { num: true, type: 'number' })) : '') + h.field('Justification', h.inp('ra.just', d.just)) : h.banner('lock', 'Sans licence P2, l\'attribution est <b>active et permanente</b> : le membre détient le rôle en continu. Les attributions éligibles et limitées dans le temps relèvent de Privileged Identity Management (Microsoft Entra ID P2).')}`,
    foot: h.btn('Attribuer', 'radddone', { pri: true, dis: !d.sel.length }) + h.btn('Annuler', 'closepanel') };
};
A.rapick = (V) => X.openPicker(V, { what: 'principals', key: 'ra.sel', title: 'Sélectionner un membre', roleAssignable: true });
A.rarm = (V, id) => { V.d.ra.sel = V.d.ra.sel.filter(x => x !== id); V.render(); };
A.radddone = (V) => { const d = V.d.ra; let n = 0; for (const p of d.sel) if (V.act('role.assign', { roleId: d.rid, principal: p, type: d.type, days: !d.perm && V.L.tenant.p2 ? +d.days : null, just: d.just }) !== undefined) n++; if (n) { V.toast('Attribution ajoutée', `${n} membre(s) ajouté(s) au rôle ${esc(Q.role(V.L, d.rid).name)}.`, 'ok'); V.closePanel(); } };
A.rremasg = (V, rid) => {
  const set = V.ui.sel.rasg; const ids = [...set]; const L = V.L;
  const self = ids.some(id => (L.assign.find(a => a.id === id) || {}).principalId === L.me) && rid === X.GA;
  V.dialog({ title: 'Supprimer les attributions ?', icon: 'trash', body: `<p>${ids.length} attribution(s) au rôle <b>${esc(Q.role(L, rid).name)}</b> seront supprimées.</p>${self ? h.banner('err', '<b>Attention :</b> tu retires ton propre rôle d\'Administrateur général. Tu perdrais l\'accès à ces paramètres.') : ''}`, okT: 'Oui', cancelT: 'Non', ok: V2 => { let n = 0; for (const id of ids) if (V2.act('role.unassign', { id }) !== undefined || !L.assign.some(a => a.id === id)) n++; set.clear(); if (n) V2.toast('Attributions supprimées', `${n} attribution(s) supprimée(s).`, 'ok'); } });
};

// ===================================================================== PIM / ID Governance
X.ROUTE_URL.pim = 'view/Microsoft_Azure_PIMCommon/CommonMenuBlade/~/quickStart'; X.ROUTE_URL.gov = 'view/Microsoft_AAD_ERM/DashboardBlade';
const P2LOCK = (V, what) => h.lockBox(`${what} nécessite Microsoft Entra ID P2`, `Ton tenant dispose de <b>Microsoft Entra ID P1</b> (inclus dans Microsoft 365 E3). ${what} fait partie de Microsoft Entra ID P2 / Microsoft Entra ID Governance. Tu peux démarrer un essai gratuit de 30 jours pour le découvrir.`, h.btn('Démarrer un essai gratuit', 'p2trial', { pri: true }) + h.btn('Voir les licences', null, { go: 'licenses' }));
PG.gov = (V, parts) => {
  const L = V.L; const sub = parts[1];
  if (sub === 'reviews') return { crumbs: [['Accueil', 'home'], ['ID Governance', 'gov']], title: 'Révisions d\'accès', icon: 'gov', ic: 'purple', body: L.tenant.p2 ? h.banner('info', 'Les révisions d\'accès complètes (y compris pour les invités et les groupes) relèvent de Microsoft Entra ID Governance ; une partie est disponible avec P2. Non simulées ici.') : P2LOCK(V, 'Les révisions d\'accès') };
  if (sub === 'lcw') return { crumbs: [['Accueil', 'home'], ['ID Governance', 'gov']], title: 'Workflows de cycle de vie', icon: 'gov', ic: 'purple', body: h.lockBox('Microsoft Entra ID Governance requis', 'Les workflows de cycle de vie (arrivées, mobilités, départs) automatisent le traitement des comptes. Licence ID Governance (incluse dans Microsoft Entra Suite et Microsoft 365 E7).') };
  return { crumbs: [['Accueil', 'home']], title: 'Identity Governance | Tableau de bord', icon: 'gov', ic: 'purple', body: `<div class="ent-grid3">${[['Privileged Identity Management', 'Accès juste-à-temps aux rôles privilégiés', 'pim', 'P2'], ['Révisions d\'accès', 'Recertifier régulièrement qui a accès à quoi', 'gov/reviews', 'P2 / Governance'], ['Workflows de cycle de vie', 'Automatiser arrivées, mobilités et départs', 'gov/lcw', 'Governance']].map(([t, d, go, lic]) => `<button type="button" class="ent-tile" data-go="${go}">${ic('gov', 'c-purple')}<b>${t}</b><span>${d}</span><small>${L.tenant.p2 && lic.startsWith('P2') ? 'Disponible (essai)' : 'Licence : ' + lic}</small></button>`).join('')}</div>` };
};
PG.pim = (V, parts) => {
  const L = V.L; const sub = parts[1] || 'quick';
  const menu = { active: sub, items: [['quick', 'Démarrage rapide', 'sparkle', 'pim'], ['sep', 'Tâches'], ['my', 'Mes rôles', 'user', 'pim/my'], ['approvals', 'Approbations en attente', 'check'], ['sep', 'Gérer'], ['roles', 'Rôles Microsoft Entra', 'role', 'pim/roles'], ['groups', 'Groupes', 'users'], ['azure', 'Ressources Azure', 'cloud']] };
  const base = { crumbs: [['Accueil', 'home'], ['Identity Governance', 'gov']], title: 'Privileged Identity Management | ' + ({ quick: 'Démarrage rapide', my: 'Mes rôles', roles: 'Rôles Microsoft Entra' }[sub] || 'Démarrage rapide'), icon: 'gov', ic: 'purple', menu };
  if (!L.tenant.p2) return Object.assign(base, { body: P2LOCK(V, 'Privileged Identity Management') + `<div class="ent-pimwhy"><h3 class="ent-h3">Ce que PIM apporterait à Aurora</h3><ul><li><b>Attributions éligibles</b> : personne n'est administrateur en permanence ; on active le rôle quand on en a besoin.</li><li><b>Activation encadrée</b> : durée limitée (ex. 4 h), justification, MFA ou contexte d'authentification, approbation éventuelle.</li><li><b>Traçabilité</b> : alertes et historique des activations dans les journaux d'audit.</li></ul><p class="ent-mut">Sans P2 : limite le nombre d'administrateurs généraux, utilise des comptes d'administration dédiés et le rôle le moins privilégié pour chaque tâche.</p></div>` });
  if (sub === 'my') {
    const me = L.me; const elig = L.assign.filter(a => a.principalId === me && a.type === 'eligible'); const act = L.assign.filter(a => a.principalId === me && a.via === 'pim-activation' && a.end > X.now(L));
    return Object.assign(base, { body: h.banner('info', 'Essai Microsoft Entra ID P2 actif.') + `<h3 class="ent-h3">Attributions éligibles</h3>${h.table({ rows: elig, empty: 'Aucune attribution éligible pour ton compte.', cols: [{ t: 'Rôle', r: a => esc(Q.role(L, a.roleId).name) }, { t: 'Étendue', r: () => 'Annuaire' }, { t: 'Action', r: a => h.link('Activer', null, { a: 'pimact', x: a.id }) }] })}<h3 class="ent-h3">Attributions actives (activées)</h3>${h.table({ rows: act, empty: 'Aucune.', cols: [{ t: 'Rôle', r: a => esc(Q.role(L, a.roleId).name) }, { t: 'Fin', r: a => fdt(a.end) }, { t: 'Justification', r: a => esc(a.just) }] })}` });
  }
  if (sub === 'roles') return Object.assign(base, { body: h.banner('info', 'Essai Microsoft Entra ID P2 actif.') + h.table({ rows: X.ROLE_DEFS, go: r => 'role/' + r.id, cols: [{ t: 'Rôle', r: r => `<span class="ent-link">${esc(r.name)}</span>` }, { t: 'Éligibles', r: r => Q.roleMembers(L, r.id, 'eligible').length || '' }, { t: 'Actives', r: r => Q.roleMembers(L, r.id).length || '' }] }) });
  return Object.assign(base, { body: h.banner('ok', 'Privileged Identity Management est disponible (essai Microsoft Entra ID P2).') + `<div class="ent-grid3">${[['Attribuer des rôles éligibles', 'pim/roles', 'role'], ['Activer mes rôles', 'pim/my', 'user'], ['Voir l\'historique (audit)', 'audit', 'log']].map(([t, go, i]) => `<button type="button" class="ent-tile" data-go="${go}">${ic(i, 'c-purple')}<b>${t}</b></button>`).join('')}</div>` });
};
A.pimact = (V, id) => { V.d.pa = { id, hours: 4, just: '' }; V.open('pimact', id); };
PN.pimact = (V, id) => { const L = V.L, a = L.assign.find(x => x.id === id); return { title: 'Activer : ' + esc(Q.role(L, a.roleId).name), body: `${h.banner('info', 'Une vérification MFA supplémentaire est demandée à l\'activation.')}${h.field('Durée (heures)', h.sel('pa.hours', V.d.pa.hours, [[1, '1'], [2, '2'], [4, '4'], [8, '8']], { num: true }))}${h.field('Raison', h.area('pa.just', V.d.pa.just, { ph: 'Ex. : ticket INC-4821, création de la stratégie CA de test' }), { req: true })}`, foot: h.btn('Activer', 'pimactgo', { pri: true }) + h.btn('Annuler', 'closepanel') }; };
A.pimactgo = (V) => { const d = V.d.pa; if (V.act('pim.activate', { id: d.id, hours: +d.hours, just: d.just }, ['Rôle activé', 'Activation réussie pour ' + d.hours + ' h.']) !== undefined) V.closePanel(); };

// ===================================================================== APPAREILS
X.ROUTE_URL.devices = 'view/Microsoft_AAD_Devices/DevicesMenuBlade/~/Devices/menuId/Devices';
const JOIN = { AzureAD: 'Joint à Microsoft Entra', ServerAD: 'Joint à Microsoft Entra hybride', Workplace: 'Inscrit auprès de Microsoft Entra' };
X.JOIN = JOIN;
const devCols = (V) => [{ t: 'Nom', r: d => `<span class="ent-namecell">${ic(d.os === 'Windows' || d.os === 'macOS' ? 'device' : 'phone', 'c-blue')}<span class="ent-link">${esc(d.name)}</span></span>` }, { t: 'Activé', r: d => d.enabled ? h.st('ok', 'Oui') : h.st('off', 'Non') }, { t: 'Système d\'exploitation', r: d => esc(d.os) }, { t: 'Version', r: d => esc(d.osVer) }, { t: 'Type de jointure', r: d => JOIN[d.join] }, { t: 'Propriétaire', r: d => esc(Q.name(V.L, d.owner)) }, { t: 'MDM', r: d => esc(d.mdm || 'Aucun') }, { t: 'Conforme', r: d => d.compliant == null ? 'N/A' : d.compliant ? h.st('ok', 'Oui') : h.st('err', 'Non') }, { t: 'Activité', r: d => fday(d.last) }];
const devMenu = active => ({ active, items: [['overview', 'Vue d\'ensemble', 'device', 'devices/overview'], ['all', 'Tous les appareils', 'device', 'devices'], ['sep', 'Gérer'], ['settings', 'Paramètres de l\'appareil', 'gear', 'devsettings'], ['esr', 'Paramètres d\'état d\'entreprise', 'sync'], ['bitlocker', 'Clés BitLocker (préversion)', 'key'], ['laps', 'Récupération du mot de passe administrateur local', 'lock'], ['sep', 'Activité'], ['audit', 'Journaux d\'audit', 'log', 'audit'], ['bulk', 'Résultats des opérations en bloc', 'list']] });
PG.devices = (V, parts) => {
  const L = V.L;
  if (parts[1] === 'overview') { const c = k => L.devices.filter(d => d.join === k).length; return { crumbs: [['Accueil', 'home']], title: 'Appareils | Vue d\'ensemble', icon: 'device', ic: 'teal', menu: devMenu('overview'), body: `<div class="ent-grid4">${[['Joints à Microsoft Entra', c('AzureAD')], ['Joints à Microsoft Entra hybride', c('ServerAD')], ['Inscrits', c('Workplace')], ['Non conformes', L.devices.filter(d => d.compliant === false).length]].map(([t, v]) => `<div class="ent-stat"><span><b>${v}</b><small>${t}</small></span></div>`).join('')}</div>${h.banner('info', 'Les appareils joints à Microsoft Entra (nouveaux PC Autopilot) n\'ont plus besoin de l\'AD local ; les joints hybrides le sont aux deux. La <b>conformité</b> est calculée par Intune et lue par l\'accès conditionnel.')}` }; }
  const f = V.d.df = V.d.df || { q: '', join: 'all', os: 'all', comp: 'all' };
  let rows = L.devices; const q = norm(f.q);
  if (q) rows = rows.filter(d => norm(d.name).includes(q) || norm(Q.name(L, d.owner)).includes(q));
  if (f.join !== 'all') rows = rows.filter(d => d.join === f.join);
  if (f.os !== 'all') rows = rows.filter(d => d.os === f.os);
  if (f.comp !== 'all') rows = rows.filter(d => String(d.compliant) === f.comp);
  const sel = X.sel(V, 'devs', rows);
  return { crumbs: [['Accueil', 'home']], title: 'Appareils | Tous les appareils', icon: 'device', ic: 'teal', menu: devMenu('all'),
    cmds: h.cmd([{ t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Gérer la vue', i: 'cols', menu: true }, '|', { t: 'Activer', i: 'ok', a: 'devenable', x: '1', dis: !sel.set.size }, { t: 'Désactiver', i: 'block', a: 'devenable', x: '0', dis: !sel.set.size }, { t: 'Supprimer', i: 'trash', dis: !sel.set.size }, '|', { t: 'Aperçu des fonctionnalités', i: 'sparkle' }]),
    body: `<div class="ent-filters">${h.search('df.q', f.q, 'Rechercher par nom ou ID d\'appareil, ou ID d\'objet')}${h.pill('Type de jointure', 'df.join', f.join, [['all', 'Tous'], ['AzureAD', 'Joint à Microsoft Entra'], ['ServerAD', 'Joint à Microsoft Entra hybride'], ['Workplace', 'Inscrit auprès de Microsoft Entra']])}${h.pill('Système d\'exploitation', 'df.os', f.os, [['all', 'Tous'], ['Windows', 'Windows'], ['iOS', 'iOS'], ['Android', 'Android']])}${h.pill('Conforme', 'df.comp', f.comp, [['all', 'Tous'], ['true', 'Oui'], ['false', 'Non']])}</div><div class="ent-count">${rows.length} appareil${rows.length > 1 ? 's' : ''} trouvé${rows.length > 1 ? 's' : ''}</div>${h.table({ sel, rows, limit: V.ui.lim.devs || 50, moreX: 'devs', go: d => 'device/' + d.id, cols: devCols(V) })}` };
};
A.devenable = (V, x) => { for (const id of [...V.ui.sel.devs]) V.act('device.update', { id, patch: { enabled: x === '1' } }); V.ui.sel.devs.clear(); V.toast(x === '1' ? 'Appareils activés' : 'Appareils désactivés', '', 'ok'); V.render(); };
PG.device = (V, parts) => { const L = V.L; const d = L.devices.find(x => x.id === parts[1]); if (!d) return PG.notfound(V, parts); return { crumbs: [['Accueil', 'home'], ['Appareils', 'devices']], title: esc(d.name), sub: 'Appareil', icon: 'device', ic: 'teal', cmds: h.cmd([{ t: d.enabled ? 'Désactiver' : 'Activer', i: d.enabled ? 'block' : 'ok', a: 'devone', x: d.id }, { t: 'Supprimer', i: 'trash' }, { t: 'Gérer', i: 'gear' }, '|', { t: 'Actualiser', i: 'refresh', a: 'refresh' }]), body: h.kv([['Nom', esc(d.name)], ['ID d\'appareil', h.copyv(d.id)], ['Activé', d.enabled ? 'Oui' : 'Non'], ['Système d\'exploitation', esc(d.os + ' ' + d.osVer)], ['Type de jointure', JOIN[d.join]], ['Propriétaire', h.link(esc(Q.name(L, d.owner)), 'user/' + d.owner)], ['MDM', esc(d.mdm || 'Aucun')], ['Conforme', d.compliant == null ? 'N/A' : d.compliant ? 'Oui' : 'Non'], ['Inscrit le', fdt(d.registered)], ['Activité', fdt(d.last)], ['Propriété', d.ownership === 'Personal' ? 'Personnel' : 'Entreprise']], { cls: 'two' }) + (d.join === 'ServerAD' ? h.banner('info', 'Appareil joint hybride : il est joint à l\'AD local <b>et</b> enregistré dans Microsoft Entra ID via la synchronisation (Connect Sync, ou désormais Cloud Sync).') : '') }; };
A.devone = (V, id) => { const d = V.L.devices.find(x => x.id === id); V.act('device.update', { id, patch: { enabled: !d.enabled } }, [d.enabled ? 'Appareil activé' : 'Appareil désactivé', esc(d.name)]); V.render(); };
PG.devsettings = (V) => {
  const L = V.L; const d = V.d.ds = V.d.ds || { join: L.tenant.deviceJoin, mfa: L.tenant.deviceMfa, max: L.tenant.maxDevices, laps: L.tenant.laps };
  return { crumbs: [['Accueil', 'home'], ['Appareils', 'devices']], title: 'Appareils | Paramètres de l\'appareil', icon: 'device', ic: 'teal', menu: devMenu('settings'), cmds: h.cmd([{ t: 'Enregistrer', i: 'check', a: 'dssave' }, { t: 'Ignorer', i: 'x', a: 'dsreset' }]),
    body: `<h3 class="ent-h3">Joindre et inscrire Microsoft Entra</h3>${h.field('Les utilisateurs peuvent joindre des appareils à Microsoft Entra', h.seg('ds.join', d.join, [['all', 'Tous'], ['selected', 'Sélectionné'], ['none', 'Aucun']]))}${h.field('Les utilisateurs peuvent inscrire leurs appareils auprès de Microsoft Entra', h.seg('ds.reg', 'all', [['all', 'Tous'], ['none', 'Aucun']], { dis: true }), { help: 'Gérable par Intune pour les appareils mobiles.' })}${h.field('Exiger l\'authentification multifacteur pour inscrire ou joindre des appareils à Microsoft Entra', h.yesno('ds.mfa', d.mfa), { help: 'Recommandé : utiliser plutôt l\'action utilisateur « Inscrire ou joindre des appareils » dans l\'accès conditionnel (et laisser ce paramètre sur Non).' })}${h.field('Nombre maximal d\'appareils par utilisateur', h.sel('ds.max', d.max, [[5, '5'], [10, '10'], [20, '20'], [50, '50'], [100, '100']], { num: true }))}
    <h3 class="ent-h3">Paramètres d'administrateur local</h3>${h.field('Activer Microsoft Entra Local Administrator Password Solution (LAPS)', h.yesno('ds.laps', d.laps))}${h.field('Empêcher les utilisateurs non administrateurs de récupérer la ou les clés BitLocker de leurs appareils', h.yesno('ds.bl', true, { dis: true }))}` };
};
A.dssave = (V) => { const d = V.d.ds, t = V.L.tenant; const patch = {}; if (d.join !== t.deviceJoin) patch.deviceJoin = d.join; if (d.mfa !== t.deviceMfa) patch.deviceMfa = d.mfa; if (d.max !== t.maxDevices) patch.maxDevices = d.max; if (d.laps !== t.laps) patch.laps = d.laps; if (Object.keys(patch).length) V.act('tenant.update', { patch }, ['Paramètres enregistrés', 'Paramètres de l\'appareil mis à jour.']); V.render(); };
A.dsreset = (V) => { delete V.d.ds; V.render(); };
X.devCols = devCols;

// ===================================================================== ID PROTECTION
X.ROUTE_URL.idp = 'view/Microsoft_AAD_IAM/IdentityProtectionMenuBlade/~/Overview';
PG.idp = (V, parts) => {
  const L = V.L; const sub = parts[1] || 'dash';
  const menu = { active: sub, items: [['dash', 'Tableau de bord', 'shield', 'idp'], ['sep', 'Rapports'], ['users', 'Utilisateurs à risque', 'user', 'idp/users'], ['signins', 'Connexions à risque', 'log', 'idp/signins'], ['wi', 'Identités de charge de travail à risque', 'apps'], ['det', 'Détections de risques', 'warn'], ['sep', 'Paramètres'], ['mfareg', 'Stratégie d\'inscription multifacteur', 'key'], ['notif', 'Notifications', 'bell']] };
  const base = { crumbs: [['Accueil', 'home']], title: 'ID Protection | ' + ({ dash: 'Tableau de bord', users: 'Utilisateurs à risque', signins: 'Connexions à risque' }[sub] || 'Tableau de bord'), icon: 'shield', ic: 'teal', menu };
  const risky = [{ id: 'r1', u: Q.user(L, 'nadia.ziani'), lvl: 'Moyen', det: 'Pulvérisation de mots de passe', when: X.now(L) - 5 * H, ip: '102.89.34.12', loc: 'Lagos, NG' }, { id: 'r2', u: Q.user(L, 'olivier.masson'), lvl: 'Faible', det: 'Voyage inhabituel', when: X.now(L) - 26 * H, ip: '95.165.8.140', loc: 'Moscou, RU' }].filter(r => r.u);
  if (!L.tenant.p2) {
    return Object.assign(base, { body: h.banner('lock', '<b>Fonctionnalités limitées.</b> Avec Microsoft Entra ID P1, les rapports d\'utilisateurs et de connexions à risque n\'affichent pas le détail des détections, et les <b>stratégies d\'accès conditionnel basées sur le risque</b> (risque utilisateur, risque de connexion) ne sont pas disponibles. Il faut Microsoft Entra ID P2. ' + h.link('Démarrer un essai', null, { a: 'p2trial' })) + (sub === 'dash' ? `<div class="ent-grid3 dim">${['Utilisateurs à risque élevé', 'Utilisateurs à risque moyen', 'Détections de risque (7 jours)'].map(t => `<div class="ent-stat">${ic('lock', 'c-gray')}<span><b>—</b><small>${t}</small></span></div>`).join('')}</div>` : h.table({ rows: risky, empty: 'Aucun.', cols: [{ t: 'Utilisateur', r: r => esc(r.u.displayName) }, { t: 'État du risque', r: () => 'À risque' }, { t: 'Niveau de risque', r: () => `<span class="ent-mut">${ic('lock', 'sm')} P2 requis</span>` }, { t: 'Dernière mise à jour', r: r => fdt(r.when) }] })) });
  }
  if (sub === 'users') return Object.assign(base, { cmds: h.cmd([{ t: 'Réinitialiser le mot de passe', i: 'key' }, { t: 'Confirmer la compromission de l\'utilisateur', i: 'warn' }, { t: 'Ignorer le risque utilisateur', i: 'x' }, { t: 'Bloquer l\'utilisateur', i: 'block' }]), body: h.table({ rows: risky, cols: [{ t: 'Utilisateur', r: r => esc(r.u.displayName) }, { t: 'État du risque', r: () => 'À risque' }, { t: 'Niveau de risque', r: r => `<span class="ent-risk ${r.lvl === 'Moyen' ? 'med' : 'low'}">${r.lvl}</span>` }, { t: 'Détection', r: r => esc(r.det) }, { t: 'Dernière mise à jour', r: r => fdt(r.when) }] }) });
  if (sub === 'signins') return Object.assign(base, { body: h.table({ rows: risky, cols: [{ t: 'Date', r: r => fdt(r.when) }, { t: 'Utilisateur', r: r => esc(r.u.displayName) }, { t: 'Adresse IP', r: r => r.ip }, { t: 'Emplacement', r: r => r.loc }, { t: 'Risque', r: r => `<span class="ent-risk ${r.lvl === 'Moyen' ? 'med' : 'low'}">${r.lvl}</span>` }, { t: 'Détection', r: r => esc(r.det) }] }) });
  return Object.assign(base, { body: h.banner('info', 'Essai Microsoft Entra ID P2 actif : les détections et les stratégies d\'accès conditionnel basées sur le risque sont disponibles.') + `<div class="ent-grid3">${[['Utilisateurs à risque élevé', 0], ['Utilisateurs à risque moyen', risky.filter(r => r.lvl === 'Moyen').length], ['Détections de risque (7 jours)', risky.length]].map(([t, v]) => `<div class="ent-stat">${ic('shield', 'c-teal')}<span><b>${v}</b><small>${t}</small></span></div>`).join('')}</div>${h.banner('info', 'Bonne pratique : crée des stratégies d\'accès conditionnel « Risque de connexion moyen et élevé → exiger MFA » et « Risque utilisateur élevé → modification sécurisée du mot de passe ».')}` });
};

// ===================================================================== RÉINITIALISATION DU MOT DE PASSE
X.ROUTE_URL.sspr = 'view/Microsoft_AAD_IAM/PasswordResetMenuBlade/~/Properties';
PG.sspr = (V, parts) => {
  const L = V.L; const sub = parts[1] || 'props'; const d = V.d.sp = V.d.sp || { v: L.tenant.sspr };
  const menu = { active: sub, items: [['props', 'Propriétés', 'list', 'sspr'], ['methods', 'Méthodes d\'authentification', 'key', 'sspr/methods'], ['reg', 'Inscription', 'useradd', 'sspr/reg'], ['notif', 'Notifications', 'bell'], ['custom', 'Personnalisation', 'edit'], ['onprem', 'Intégration locale', 'hybrid', 'sspr/onprem']] };
  let body;
  if (sub === 'methods') body = h.banner('warn', 'Depuis le 30 septembre 2025, les méthodes utilisables pour la réinitialisation du mot de passe se gèrent dans la <b>stratégie de méthodes d\'authentification</b>. Seuls le nombre de méthodes requises et les questions de sécurité restent ici. ' + h.link('Ouvrir la stratégie', 'authm/policies')) + h.field('Nombre de méthodes requises pour la réinitialisation', h.seg('sp.n', '1', [['1', '1'], ['2', '2']], { dis: true }));
  else if (sub === 'reg') body = h.field('Exiger que les utilisateurs s\'inscrivent lors de la connexion', h.yesno('sp.reg', true, { dis: true })) + h.field('Nombre de jours avant que les utilisateurs soient invités à reconfirmer leurs informations d\'authentification', h.inp('sp.days', '180', { dis: true }));
  else if (sub === 'onprem') body = h.kv([['Réécriture du mot de passe', h.st('ok', 'Activée (Microsoft Entra Connect Sync)')], ['Autoriser les utilisateurs à déverrouiller des comptes sans réinitialiser leur mot de passe', 'Oui']]) + h.banner('info', 'Avec la réécriture, un mot de passe réinitialisé dans le cloud est écrit dans l\'AD local : les utilisateurs synchronisés peuvent faire du libre-service. Cloud Sync sait aussi le faire.');
  else body = h.field('Réinitialisation du mot de passe en libre-service activée', h.seg('sp.v', d.v, [['none', 'Aucun'], ['selected', 'Sélectionné'], ['all', 'Tous']])) + h.banner('info', 'Les administrateurs bénéficient toujours de la réinitialisation en libre-service avec une stratégie renforcée (deux méthodes), quel que soit ce paramètre.');
  return { crumbs: [['Accueil', 'home']], title: 'Réinitialisation du mot de passe | ' + ({ props: 'Propriétés', methods: 'Méthodes d\'authentification', reg: 'Inscription', onprem: 'Intégration locale' }[sub] || 'Propriétés'), icon: 'lock', menu, cmds: sub === 'props' ? h.cmd([{ t: 'Enregistrer', i: 'check', a: 'spsave' }, { t: 'Ignorer', i: 'x', a: 'spreset' }]) : '', body };
};
A.spsave = (V) => { if (V.d.sp.v !== V.L.tenant.sspr) V.act('tenant.update', { patch: { sspr: V.d.sp.v } }, ['Paramètres enregistrés', 'Réinitialisation du mot de passe en libre-service mise à jour.']); V.render(); };
A.spreset = (V) => { delete V.d.sp; V.render(); };
})(typeof window !== 'undefined' ? window : globalThis);

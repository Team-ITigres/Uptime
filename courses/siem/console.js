/* Uptime · Journaux et SIEM — console « Microsoft Defender » simulée, section Microsoft Sentinel (classes .snt-*).
   Cadre du portail (barre du haut, navigation de gauche, volets, dialogues), composants, puis pages :
   Accueil, Incidents (file + page d'incident), Alertes, Repérage avancé (KQL), Chasse, Analytique (+ assistant de règle),
   Connecteurs de données, Tables (rétention), Automatisation, Watchlists, Comportement des entités, MITRE ATT&CK,
   Classeurs, Hub de contenu, Référentiels, Paramètres. Aucune image distante, aucun logo : structure et vocabulaire du portail.
   Partage l'état L avec le terminal log01 (Azure CLI). */
(function (G) {
'use strict';
const SM = G.SM; const AZ = SM.AZ;
const { fmtHM, fmtHMS, fmtDT } = SM.util;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fdt = iso => { if (!iso) return '—'; const d = new Date(iso); const p = n => String(n).padStart(2, '0'); return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`; };
const nf = n => Number(n || 0).toLocaleString('fr-FR');
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const AVC = ['#0078d4', '#8764b8', '#038387', '#ca5010', '#498205', '#c239b3', '#986f0b', '#4f6bed'];
const initials = n => String(n || '?').split(/[\s.\-_]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

// ===================================================================== icônes maison (SVG 20×20, trait)
const IC = {
  home: '<path d="M3 9.2 10 3l7 6.2V17a.8.8 0 0 1-.8.8H12.5v-5h-5v5H3.8A.8.8 0 0 1 3 17z"/>',
  waffle: '<path d="M4 4h.01M10 4h.01M16 4h.01M4 10h.01M10 10h.01M16 10h.01M4 16h.01M10 16h.01M16 16h.01" stroke-width="2.6"/>',
  inv: '<path d="M10 2.6l6 2.2v4.6c0 3.8-2.6 6.6-6 7.8-3.4-1.2-6-4-6-7.8V4.8z"/><circle cx="9.5" cy="9.3" r="2.3"/><path d="M11.2 11l2 2"/>',
  inc: '<path d="M10 2.6l6 2.2v4.6c0 3.8-2.6 6.6-6 7.8-3.4-1.2-6-4-6-7.8V4.8z"/><path d="M10 6.5v4M10 13v.2"/>',
  alert: '<path d="M5.2 13.8V9a4.8 4.8 0 0 1 9.6 0v4.8l1.4 1.6H3.8z"/><path d="M8.2 16.8a1.9 1.9 0 0 0 3.6 0"/>',
  hunt: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3l4.4 4.4M8.5 6v5M6 8.5h5"/>',
  sentinel: '<path d="M10 2.5l6.5 3.7v7.6L10 17.5l-6.5-3.7V6.2z"/><path d="M10 6.2l3.2 1.9v3.8L10 13.8l-3.2-1.9V8.1z"/>',
  workbook: '<rect x="3" y="3" width="14" height="14" rx="1.2"/><path d="M6.5 13.5V10M10 13.5V7M13.5 13.5v-5"/>',
  entity: '<circle cx="10" cy="6.4" r="3.3"/><path d="M3.6 17.2c.8-3.5 3.3-5.2 6.4-5.2s5.6 1.7 6.4 5.2"/>',
  mitre: '<rect x="2.8" y="3.5" width="14.4" height="13" rx="1"/><path d="M2.8 7.8h14.4M7.6 3.5v13M12.4 3.5v13"/>',
  content: '<path d="M3 6.5l7-3.5 7 3.5-7 3.5z"/><path d="M3 10l7 3.5 7-3.5M3 13.5l7 3.5 7-3.5"/>',
  repo: '<circle cx="6" cy="5" r="1.8"/><circle cx="6" cy="15" r="1.8"/><circle cx="14" cy="8" r="1.8"/><path d="M6 6.8v6.4M14 9.8c0 2.6-3.5 2.2-8 3.6"/>',
  connector: '<path d="M7 3v4M13 3v4M5 7h10v3a5 5 0 0 1-10 0zM10 15v2.5"/>',
  analytics: '<path d="M3 16.5h14"/><path d="M5 13l3.5-4.5 3 3L16 5.5"/><path d="M13 5.5h3v3"/>',
  watchlist: '<path d="M6.5 5h10M6.5 10h10M6.5 15h10"/><path d="M3 5h.01M3 10h.01M3 15h.01" stroke-width="2.4"/>',
  automation: '<path d="M11 2.5L4.5 11.5H10l-1 6 6.5-9H10z"/>',
  table: '<rect x="3" y="3.5" width="14" height="13" rx="1"/><path d="M3 7.5h14M3 11.5h14M8 7.5v9"/>',
  settings: '<circle cx="10" cy="10" r="2.6"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
  search: '<circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3l4.4 4.4"/>', filter: '<path d="M3 4.5h14l-5.3 6.2v5l-3.4 1.6v-6.6z"/>',
  chev: '<path d="M5.5 8l4.5 4.5L14.5 8"/>', chevr: '<path d="M8 5.5l4.5 4.5L8 14.5"/>', chevl: '<path d="M12 5.5L7.5 10l4.5 4.5"/>',
  plus: '<path d="M10 4v12M4 10h12"/>', refresh: '<path d="M15.8 9.5a5.8 5.8 0 1 1-1.9-4.3"/><path d="M15.6 2.8v3.6H12"/>',
  edit: '<path d="M3.5 16.5l.7-3.2 9-9a1.6 1.6 0 0 1 2.3 2.3l-9 9z"/><path d="M11.8 5.7l2.5 2.5"/>', trash: '<path d="M4 5.5h12M8 5.5V3.8h4v1.7M5.6 5.5l.8 11.2h7.2l.8-11.2"/>',
  x: '<path d="M5 5l10 10M15 5L5 15"/>', more: '<circle cx="4.5" cy="10" r=".9"/><circle cx="10" cy="10" r=".9"/><circle cx="15.5" cy="10" r=".9"/>',
  bell: '<path d="M5.2 13.8V9a4.8 4.8 0 0 1 9.6 0v4.8l1.4 1.6H3.8z"/><path d="M8.2 16.8a1.9 1.9 0 0 0 3.6 0"/>',
  help: '<circle cx="10" cy="10" r="7.3"/><path d="M7.8 7.8a2.3 2.3 0 0 1 4.4.8c0 1.6-2.2 1.9-2.2 3.4"/><path d="M10 14.4v.2"/>',
  copy: '<rect x="6.5" y="6.5" width="10" height="10" rx="1"/><path d="M13.5 6.5V4.5a1 1 0 0 0-1-1h-8a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2"/>',
  download: '<path d="M10 3v9.5M6 9l4 4 4-4M3.5 16.5h13"/>', upload: '<path d="M10 13.5V4M6 7.5l4-4 4 4M3.5 16.5h13"/>',
  check: '<path d="M4.5 10.5l3.5 3.5 7.5-8"/>', ok: '<circle cx="10" cy="10" r="7.3"/><path d="M6.8 10.2l2.2 2.2 4.4-4.6"/>', err: '<circle cx="10" cy="10" r="7.3"/><path d="M7.3 7.3l5.4 5.4M12.7 7.3l-5.4 5.4"/>',
  warn: '<path d="M10 3l7.6 13.4H2.4z"/><path d="M10 8.2v3.8M10 14v.2"/>', info: '<circle cx="10" cy="10" r="7.3"/><path d="M10 9v5M10 6.3v.2"/>', block: '<circle cx="10" cy="10" r="7.3"/><path d="M4.8 15.2L15.2 4.8"/>',
  play: '<path d="M6.5 4.5l9 5.5-9 5.5z"/>', save: '<path d="M4 3.5h9.5L16.5 6.5v10H4z"/><path d="M7 3.5v4h6v-4M7 16.5v-5h6v5"/>', share: '<circle cx="14.5" cy="5" r="2"/><circle cx="5.5" cy="10" r="2"/><circle cx="14.5" cy="15" r="2"/><path d="M7.3 9l5.4-3M7.3 11l5.4 3"/>',
  clock: '<circle cx="10" cy="10" r="7.3"/><path d="M10 5.8V10l2.8 1.8"/>', user: '<circle cx="10" cy="6.4" r="3.3"/><path d="M3.6 17.2c.8-3.5 3.3-5.2 6.4-5.2s5.6 1.7 6.4 5.2"/>',
  device: '<rect x="3.5" y="4" width="13" height="9" rx="1"/><path d="M1.8 16h16.4"/>', ip: '<circle cx="10" cy="10" r="7.3"/><path d="M2.7 10h14.6M10 2.7c2 2.1 2.9 4.5 2.9 7.3s-.9 5.2-2.9 7.3c-2-2.1-2.9-4.5-2.9-7.3s.9-5.2 2.9-7.3z"/>',
  server: '<rect x="3.5" y="3" width="13" height="5.5" rx="1"/><rect x="3.5" y="11.5" width="13" height="5.5" rx="1"/><path d="M6.5 5.8h.01M6.5 14.2h.01"/>',
  cloud: '<path d="M5.8 15.5a3.6 3.6 0 0 1-.5-7.2 4.8 4.8 0 0 1 9.3 1 3.1 3.1 0 0 1-.3 6.2z"/>', code: '<path d="M7 6l-4 4 4 4M13 6l4 4-4 4"/>',
  tag: '<path d="M3 3h6.5l7.5 7.5-6.5 6.5L3 9.5z"/><circle cx="6.5" cy="6.5" r="1"/>', link: '<path d="M8.5 11.5l3-3M7 9.5l-1.8 1.8a2.5 2.5 0 0 0 3.5 3.5L10.5 13M13 10.5l1.8-1.8a2.5 2.5 0 0 0-3.5-3.5L9.5 7"/>',
  menu: '<path d="M3 5.5h14M3 10h14M3 14.5h14"/>', cols: '<rect x="3" y="3.5" width="14" height="13" rx="1"/><path d="M7.7 3.5v13M12.3 3.5v13"/>',
  chart: '<path d="M3 16.5h14M5.5 13.5V9M9 13.5V5.5M12.5 13.5V8M16 13.5v-3"/>', key: '<circle cx="6.5" cy="12.5" r="3.5"/><path d="M9 10l7-7M13.5 5.5l2 2M11.5 7.5l1.5 1.5"/>',
  ext: '<path d="M11.5 3.5h5v5M16.5 3.5L9 11M14.5 11.5v4.5a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V6a.5.5 0 0 1 .5-.5h4.5"/>',
};
const ic = (n, cls = '') => `<svg class="snt-ic ${cls}" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${IC[n] || IC.info}</svg>`;

// ===================================================================== composants
const h = {
  btn: (label, a, o = {}) => `<button type="button" class="snt-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${o.go ? `data-go="${esc(o.go)}"` : `data-a="${esc(a)}"`} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''}>${o.icon ? ic(o.icon) : ''}<span>${label}</span></button>`,
  cmd: items => `<div class="snt-cmd" role="toolbar">${items.filter(Boolean).map(it => it === '|' ? '<span class="snt-cmd-sep"></span>' : `<button type="button" class="snt-cbtn ${it.cls || ''}" ${it.go ? `data-go="${esc(it.go)}"` : `data-a="${esc(it.a || 'noop')}"`} ${it.x != null ? `data-x="${esc(it.x)}"` : ''} ${it.dis ? 'disabled' : ''}>${ic(it.i || 'info')}<span>${it.t}</span>${it.menu ? ic('chev', 'sm') : ''}</button>`).join('')}</div>`,
  tabs: (list, active, a, x = '') => `<div class="snt-tabs" role="tablist">${list.map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === active}" class="${k === active ? 'on' : ''}" data-a="${a}" data-x="${esc(x + k)}">${t}</button>`).join('')}</div>`,
  link: (t, go, o = {}) => `<a class="snt-link ${o.cls || ''}" href="javascript:void 0" ${go ? `data-go="${esc(go)}"` : ''} ${o.a ? `data-a="${esc(o.a)}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''}>${t}</a>`,
  field: (label, inner, o = {}) => `<div class="snt-field ${o.cls || ''}"><label class="snt-flabel">${label}${o.req ? '<span class="snt-req">*</span>' : ''}${o.info ? `<span class="snt-finfo" title="${esc(o.info)}">${ic('info', 'sm')}</span>` : ''}</label><div class="snt-fctl">${inner}${o.help ? `<div class="snt-fhelp">${o.help}</div>` : ''}${o.err ? `<div class="snt-ferr">${ic('err', 'sm')}${o.err}</div>` : ''}</div></div>`,
  inp: (k, v, o = {}) => `<input class="snt-inp ${o.cls || ''}" type="${o.type || 'text'}" data-k="${esc(k)}" value="${esc(v == null ? '' : v)}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.live ? 'data-live' : ''} ${o.num ? 'data-num' : ''} autocomplete="off" spellcheck="false" ${o.aria ? `aria-label="${esc(o.aria)}"` : ''}>`,
  area: (k, v, o = {}) => `<textarea class="snt-inp snt-area ${o.cls || ''}" data-k="${esc(k)}" ${o.live ? 'data-live' : ''} rows="${o.rows || 3}" spellcheck="false" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.aria ? `aria-label="${esc(o.aria)}"` : ''}>${esc(v || '')}</textarea>`,
  sel: (k, v, opts, o = {}) => `<div class="snt-selw ${o.cls || ''}"><select class="snt-sel" data-k="${esc(k)}" ${o.num ? 'data-num' : ''} ${o.aria ? `aria-label="${esc(o.aria)}"` : ''}>${opts.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${ic('chev', 'sm')}</div>`,
  tgl: (k, on, o = {}) => `<label class="snt-tgl"><input type="checkbox" data-k="${esc(k)}" ${on ? 'checked' : ''}><span class="snt-track"><span class="snt-thumb"></span></span><span>${on ? (o.on || 'Activé') : (o.off || 'Désactivé')}</span></label>`,
  seg: (k, v, opts) => `<div class="snt-seg" role="radiogroup">${opts.map(([val, t]) => `<button type="button" role="radio" aria-checked="${String(val) === String(v)}" class="${String(val) === String(v) ? 'on' : ''}" data-a="setk" data-x="${esc(k + '=' + val)}">${t}</button>`).join('')}</div>`,
  rad: (k, v, opts) => `<div class="snt-rads" role="radiogroup">${opts.map(([val, t, sub]) => `<label class="snt-rad"><input type="radio" name="${esc(k)}" data-k="${esc(k)}" value="${esc(val)}" ${String(val) === String(v) ? 'checked' : ''}><span class="snt-dot"></span><span class="snt-radl">${t}${sub ? `<small>${sub}</small>` : ''}</span></label>`).join('')}</div>`,
  banner: (kind, html, o = {}) => `<div class="snt-bar ${kind} ${o.cls || ''}">${ic(kind === 'warn' ? 'warn' : kind === 'err' ? 'err' : kind === 'ok' ? 'ok' : 'info')}<div class="snt-bart">${html}</div>${o.act ? `<div class="snt-bara">${o.act}</div>` : ''}</div>`,
  st: (kind, t) => `<span class="snt-st ${kind}">${ic(kind === 'ok' ? 'ok' : kind === 'err' ? 'err' : kind === 'warn' ? 'warn' : kind === 'off' ? 'block' : 'info')}${t}</span>`,
  av: (name, o = {}) => `<span class="snt-av ${o.cls || ''}" style="--av:${AVC[hash(name) % AVC.length]}">${esc(initials(name))}</span>`,
  kv: rows => `<dl class="snt-kv">${rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '<span class="snt-mut">—</span>' : v}</dd>`).join('')}</dl>`,
  card: (title, body, o = {}) => `<section class="snt-card ${o.cls || ''}">${title ? `<header>${o.icon ? ic(o.icon) : ''}<h3>${title}</h3>${o.right || ''}</header>` : ''}<div class="snt-cardb">${body}</div></section>`,
  chip: (t, a, x) => `<span class="snt-chip">${t}${a ? `<button type="button" data-a="${a}" data-x="${esc(x)}" aria-label="Retirer">${ic('x')}</button>` : ''}</span>`,
  pill: (label, k, v, opts) => `<label class="snt-pill"><span>${label} :</span><select data-k="${esc(k)}">${opts.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${ic('chev', 'sm')}</label>`,
  search: (k, v, ph = 'Rechercher') => `<div class="snt-search">${ic('search')}<input type="search" data-k="${esc(k)}" data-live value="${esc(v || '')}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off" spellcheck="false"></div>`,
  mono: t => `<span class="snt-mono">${esc(t)}</span>`,
  sev: s => `<span class="snt-sev ${({ 'Élevée': 'hi', 'Moyenne': 'me', 'Faible': 'lo' })[s] || 'in'}"><i></i>${esc(s)}</span>`,
  table: (o) => {
    const { cols, rows, empty = 'Aucun élément à afficher.', sel } = o;
    const head = `<tr>${sel ? `<th class="snt-tsel"><span class="snt-chkbox ${rows.length && rows.every(r => sel.set.has(r.id)) ? 'on' : ''}" data-a="selall" data-x="${esc(sel.key)}" role="checkbox" aria-checked="${rows.length && rows.every(r => sel.set.has(r.id))}" aria-label="Tout sélectionner">${ic('check')}</span></th>` : ''}${o.expand ? '<th class="snt-texp"></th>' : ''}${cols.map(c => `<th style="${c.w ? `width:${c.w}` : ''}">${c.t}${c.sort ? ic('chev', 'sm sort') : ''}</th>`).join('')}</tr>`;
    const body = rows.length ? rows.map(r => {
      const open = o.expand && o.expanded && o.expanded.has(String(r.id));
      return `<tr class="${o.rowA ? 'snt-rowgo' : ''} ${o.cur != null && String(o.cur) === String(r.id) ? 'cur' : ''} ${r._cls || ''}" ${o.rowA ? `data-a="${o.rowA}" data-x="${esc(r.id)}"` : ''}>${sel ? `<td class="snt-tsel" data-stop><span class="snt-chkbox ${sel.set.has(r.id) ? 'on' : ''}" data-a="selone" data-x="${esc(sel.key + '|' + r.id)}" role="checkbox" aria-checked="${sel.set.has(r.id)}" aria-label="Sélectionner">${ic('check')}</span></td>` : ''}${o.expand ? `<td class="snt-texp" data-stop><button type="button" class="snt-ib sm" data-a="${o.expand}" data-x="${esc(r.id)}" aria-expanded="${!!open}" aria-label="Développer la ligne">${ic(open ? 'chev' : 'chevr', 'sm')}</button></td>` : ''}${cols.map(c => `<td>${c.r(r)}</td>`).join('')}</tr>${open ? `<tr class="snt-texprow"><td colspan="${cols.length + 1 + (sel ? 1 : 0)}">${o.detail(r)}</td></tr>` : ''}`;
    }).join('') : `<tr class="snt-empty"><td colspan="${cols.length + (sel ? 1 : 0) + (o.expand ? 1 : 0)}">${empty}</td></tr>`;
    return `<div class="snt-tablew ${o.wcls || ''}"><table class="snt-table ${o.cls || ''}"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  },
  bars: (items, o = {}) => {
    const w = o.w || 560, hh = o.h || 150;
    if (!items.length) return '<p class="snt-mut snt-pad">Aucune donnée à tracer.</p>';
    const maxV = Math.max(1, ...items.map(x => x.val));
    const padL = 36, padB = 24, padT = 10, padR = 8, cw = w - padL - padR, ch = hh - padT - padB;
    const step = cw / items.length, bw = Math.max(6, Math.min(38, step - 6));
    const every = Math.ceil(items.length / 14);
    return `<svg class="snt-chart" viewBox="0 0 ${w} ${hh}" role="img" aria-label="${esc(o.aria || 'Graphique')}">
      ${(maxV < 4 ? [0, 1] : [0, 0.5, 1]).map(f => `<line x1="${padL}" x2="${w - padR}" y1="${padT + ch * (1 - f)}" y2="${padT + ch * (1 - f)}" class="snt-grid"/><text x="${padL - 6}" y="${padT + ch * (1 - f) + 3}" text-anchor="end" class="snt-axl">${Math.round(maxV * f)}</text>`).join('')}
      ${items.map((it, i) => { const x = padL + i * step + (step - bw) / 2, bh = Math.max(1.5, it.val / maxV * ch); return `<rect x="${x.toFixed(1)}" y="${(padT + ch - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" class="snt-barr ${it.cls || ''}"><title>${esc(it.label)} : ${it.val}</title></rect>${i % every === 0 ? `<text x="${(x + bw / 2).toFixed(1)}" y="${hh - 7}" text-anchor="middle" class="snt-axl">${esc(String(it.short || it.label).slice(0, 12))}</text>` : ''}`; }).join('')}
    </svg>`;
  },
  donut: (parts, center, sub) => {
    const tot = parts.reduce((a, p) => a + p.v, 0) || 1; let acc = 0; const r = 32, c = 2 * Math.PI * r;
    return `<div class="snt-donut"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${r}" class="snt-donut-bg"/>${parts.map(p => { const len = p.v / tot * c; const s = `<circle cx="42" cy="42" r="${r}" style="stroke:${p.c}" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}" transform="rotate(-90 42 42)"/>`; acc += len; return s; }).join('')}<text x="42" y="44" text-anchor="middle" class="snt-donut-n">${center}</text><text x="42" y="56" text-anchor="middle" class="snt-donut-s">${sub || ''}</text></svg><ul>${parts.map(p => `<li><i style="background:${p.c}"></i>${p.t}<b>${p.v}</b></li>`).join('')}</ul></div>`;
  },
};

// ===================================================================== vocabulaire du portail
const INC_ST = { new: ['Nouveau', 'info'], investigating: ['Actif', 'warn'], contained: ['Actif', 'warn'], closed: ['Résolu', 'ok'] };
const AL_ST = { open: ['Nouveau', 'info'], ack: ['En cours', 'warn'], fp: ['Résolu', 'ok'], closed: ['Résolu', 'ok'] };
const incSt = i => { const [t, k] = INC_ST[i.status] || ['Actif', 'warn']; return h.st(k, t); };
const alSt = a => { const [t, k] = AL_ST[a.status] || ['Nouveau', 'info']; return h.st(k, t); };
const CLASSIF = { '': 'Non définie', TruePositive: 'Vrai positif', FalsePositive: 'Faux positif', BenignPositive: 'Positif bénin', Undetermined: 'Indéterminée', truePositive: 'Vrai positif', informationalExpectedActivity: 'Informationnel, activité attendue' };
const PB_LA = { 'PB-01': 'pb-enrichissement-ti', 'PB-02': 'pb-revoquer-sessions-entra', 'PB-03': 'pb-bloquer-ip-fw01', 'PB-04': 'pb-isoler-poste-edr' };
const tacticName = t => (SM.MITRE[t] || {}).fr || t;
const entKind = e => /^\d+\.\d+\.\d+\.\d+$/.test(e) ? 'ip' : /^(PC|SRV|PAW)-|^(web01|bastion|log01|mon01|fw01|proxy01)$/i.test(e) ? 'device' : 'user';
const ENT_LBL = { ip: 'Adresse IP', device: 'Appareil', user: 'Utilisateur' };
const incAlerts = (L, i) => i.alerts.map(id => L.alerts.find(a => a.id === id)).filter(Boolean);
const incTactics = (L, i) => [...new Set(incAlerts(L, i).map(a => tacticName(a.tactic)))];
const ruleSources = r => { const m = /^\s*([A-Za-z_]+)/.exec(r.kql || ''); return m ? m[1] : ''; };

// ===================================================================== registres
const PG = {}; const PN = {}; const A = {};
const URL_OF = { home: 'homepage', incidents: 'incidents', incident: 'incidents', alerts: 'alerts', search: 'v2/advanced-hunting', hunt: 'sentinel/hunting', rules: 'sentinel/analytics', rule: 'sentinel/analytics/wizard', sources: 'sentinel/connectors', ueba: 'sentinel/entity-behavior', graph: 'sentinel/mitre', dac: 'sentinel/repositories', soc: 'sentinel/workbooks', audit: 'sentinel/settings', retention: 'sentinel/tables', guide: 'sentinel/contenthub', watchlists: 'sentinel/watchlists', automation: 'sentinel/automation' };

// ===================================================================== navigation de gauche (portail Microsoft Defender)
const NAV = [
  { k: 'home', t: 'Accueil', i: 'home', go: 'home' },
  { sec: 'ir', t: 'Investigation et réponse', i: 'inv', items: [
    { sub: 'ia', t: 'Incidents et alertes', items: [{ k: 'incidents', t: 'Incidents', go: 'incidents' }, { k: 'alerts', t: 'Alertes', go: 'alerts' }] },
    { sub: 'hu', t: 'Chasse', items: [{ k: 'search', t: 'Repérage avancé', go: 'search' }] },
  ] },
  { sec: 'sen', t: 'Microsoft Sentinel', i: 'sentinel', items: [
    { sub: 'tm', t: 'Gestion des menaces', items: [{ k: 'soc', t: 'Classeurs', go: 'soc' }, { k: 'hunt', t: 'Chasse', go: 'hunt' }, { k: 'ueba', t: 'Comportement des entités', go: 'ueba' }, { k: 'graph', t: 'MITRE ATT&CK', go: 'graph' }] },
    { sub: 'cm', t: 'Gestion du contenu', items: [{ k: 'guide', t: 'Hub de contenu', go: 'guide' }, { k: 'dac', t: 'Référentiels', go: 'dac' }] },
    { sub: 'cf', t: 'Configuration', items: [{ k: 'sources', t: 'Connecteurs de données', go: 'sources' }, { k: 'rules', t: 'Analytique', go: 'rules' }, { k: 'watchlists', t: 'Watchlists', go: 'watchlists' }, { k: 'automation', t: 'Automatisation', go: 'automation' }, { k: 'retention', t: 'Tables', go: 'retention' }, { k: 'audit', t: 'Paramètres', go: 'audit' }] },
  ] },
];
const NAV_KEY = r => { const p = r.split('/')[0]; return ({ incident: 'incidents', rule: 'rules' })[p] || p; };
const ROUTES = ['home', 'incidents', 'incident', 'alerts', 'search', 'hunt', 'rules', 'rule', 'sources', 'ueba', 'graph', 'dac', 'soc', 'audit', 'retention', 'guide', 'watchlists', 'automation'];

// ===================================================================== montage
function mountSIEM(el, ctx) {
  const L = ctx.L;
  L.ui = L.ui || {}; if (!L.ui.route || !ROUTES.includes(String(L.ui.route).split('/')[0])) L.ui.route = 'home';
  const ui = { d: {}, panel: null, dlg: null, menu: null, toasts: [], notifs: [], navOpen: null, sec: { ir: true, ia: true, hu: true, sen: true, tm: true, cm: false, cf: true }, sel: {}, exp: new Set(), search: '' };
  const root = document.createElement('div'); root.className = 'snt';
  el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  V.d = ui.d;
  V.dget = path => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ui.d);
  V.dset = (path, val) => { const ks = path.split('.'); let o = ui.d; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = val; };
  const emitUrl = () => { const head = L.ui.route.split('/')[0]; ctx.setUrl && ctx.setUrl(`https://security.microsoft.com/${URL_OF[head] || 'homepage'}${head === 'incident' ? '/' + L.ui.route.split('/')[1] + '/overview' : ''}?tid=${AZ.tenantId.slice(0, 8)}…`); };
  V.go = (r, o = {}) => { if (!o.keepPanel) ui.panel = null; ui.menu = null; ui.search = ''; L.ui.route = r; render(); emitUrl(); ctx.changed && ctx.changed(); const c = root.querySelector('.snt-content'); if (c) c.scrollTop = 0; };
  V.act = (op, a, okMsg) => { try { const r = SM.act(L, op, a); if (okMsg) V.toast(okMsg[0], okMsg[1], 'ok'); ctx.changed && ctx.changed(); return r; } catch (e) { V.toast('Échec de l\'opération', esc(e.message), 'err'); return undefined; } };
  V.toast = (title, body, kind = 'info') => {
    const t = { id: Math.random().toString(36).slice(2), title, body, kind, at: L.now };
    ui.toasts.push(t); ui.notifs.unshift(t); if (ui.notifs.length > 20) ui.notifs.length = 20;
    renderToasts();
    setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); renderToasts(); }, kind === 'err' ? 8000 : 4800);
  };
  V.open = (kind, arg) => { ui.panel = { kind, arg }; render(); };
  V.closePanel = () => { ui.panel = null; render(); };
  V.dialog = d => { ui.dlg = d; render(); };
  V.render = () => render();

  function pageOf(r) {
    const parts = r.split('/'); const f = PG[parts[0]];
    try { return (f && f(V, parts)) || PG.notfound(V); } catch (e) { if (G.console) G.console.error(e); return { title: 'Erreur', body: h.banner('err', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)) }; }
  }
  function navHTML(active) {
    const item = (it, depth) => `<button type="button" class="snt-ni d${depth} ${it.k === active ? 'on' : ''}" data-go="${esc(it.go)}" ${it.k === active ? 'aria-current="page"' : ''}>${it.i ? ic(it.i) : '<span class="snt-nidot"></span>'}<span>${it.t}</span></button>`;
    return NAV.map(n => {
      if (!n.sec) return item(n, 0);
      const open = ui.sec[n.sec];
      const inner = n.items.map(it => it.sub ? `<button type="button" class="snt-ni d1 snt-nsub" data-a="navsec" data-x="${it.sub}" aria-expanded="${!!ui.sec[it.sub]}"><span>${it.t}</span>${ic('chev', 'sm snt-chev ' + (ui.sec[it.sub] ? 'open' : ''))}</button>${ui.sec[it.sub] ? it.items.map(x => item(x, 2)).join('') : ''}` : item(it, 1)).join('');
      return `<div class="snt-nsec"><button type="button" class="snt-ni snt-nhead" data-a="navsec" data-x="${n.sec}" aria-expanded="${!!open}">${ic(n.i)}<span>${n.t}</span>${ic('chev', 'sm snt-chev ' + (open ? 'open' : ''))}</button>${open ? inner : ''}</div>`;
    }).join('') + `<div class="snt-nsep"></div>${item({ k: 'x-settings', t: 'Paramètres', i: 'settings', go: 'audit' }, 0)}`;
  }
  function headerHTML() {
    const n = ui.notifs.length;
    const sugg = ui.search.trim().length > 1 ? globalSearch(ui.search) : null;
    return `<header class="snt-top">
      <button type="button" class="snt-ib snt-burger" data-a="burger" aria-label="Afficher/masquer la navigation">${ic('menu')}</button>
      <div class="snt-brand"><span class="snt-brandt">Microsoft Defender</span><span class="snt-simtag" title="Console simulée dans Uptime : aucune donnée réelle, aucune connexion à Microsoft.">Simulation</span></div>
      <div class="snt-gsearch">${ic('search')}<input type="search" data-k="__gsearch" value="${esc(ui.search)}" placeholder="Rechercher" aria-label="Rechercher dans le portail" autocomplete="off" spellcheck="false">${sugg ? `<div class="snt-gsugg" role="listbox">${sugg.length ? sugg.map(s => `<button type="button" data-go="${esc(s.go)}" role="option">${ic(s.i)}<span><b>${esc(s.t)}</b><small>${esc(s.k)}</small></span></button>`).join('') : '<div class="snt-mut snt-gs-none">Aucun résultat.</div>'}</div>` : ''}</div>
      <div class="snt-topr">
        <button type="button" class="snt-ib snt-topi" data-a="notifs" aria-label="Notifications">${ic('bell')}${n ? `<span class="snt-badge">${Math.min(9, n)}</span>` : ''}</button>
        <button type="button" class="snt-ib snt-topi" data-go="audit" aria-label="Paramètres">${ic('settings')}</button>
        <button type="button" class="snt-ib snt-topi" data-a="noop" aria-label="Aide">${ic('help')}</button>
        <div class="snt-acct" title="adm-quentin@${AZ.tenant}"><span class="snt-accttx"><b>adm-quentin@${AZ.tenant}</b><small>AURORA SPORT</small></span>${h.av('Quentin Lemaire', { cls: 'sm' })}</div>
      </div>
      ${ui.menu === 'notifs' ? `<div class="snt-notifs"><header><b>Notifications</b>${n ? h.link('Tout ignorer', null, { a: 'clearnotifs' }) : ''}</header>${n ? ui.notifs.map(t => `<div class="snt-notif ${t.kind}">${ic(t.kind === 'ok' ? 'ok' : t.kind === 'err' ? 'err' : 'info')}<div><b>${t.title}</b><p>${t.body || ''}</p></div></div>`).join('') : '<p class="snt-mut">Aucune nouvelle notification.</p>'}</div>` : ''}
    </header>`;
  }
  function globalSearch(q) {
    const n = norm(q); const out = [];
    const pages = [['Incidents', 'incidents', 'inc'], ['Alertes', 'alerts', 'alert'], ['Repérage avancé', 'search', 'hunt'], ['Chasse (Microsoft Sentinel)', 'hunt', 'hunt'], ['Analytique', 'rules', 'analytics'], ['Connecteurs de données', 'sources', 'connector'], ['Tables', 'retention', 'table'], ['Automatisation', 'automation', 'automation'], ['Watchlists', 'watchlists', 'watchlist'], ['Comportement des entités', 'ueba', 'entity'], ['MITRE ATT&CK', 'graph', 'mitre'], ['Classeurs', 'soc', 'workbook'], ['Hub de contenu', 'guide', 'content'], ['Référentiels', 'dac', 'repo'], ['Paramètres', 'audit', 'settings']];
    for (const [t, go, i] of pages) if (norm(t).includes(n)) out.push({ t, go, i, k: 'Page' });
    for (const i of L.incidents) if (norm(i.title + ' ' + i.id).includes(n)) out.push({ t: i.title, go: 'incident/' + i.id, i: 'inc', k: 'Incident · ' + i.id });
    for (const r of L.rules) if (norm(r.name + ' ' + r.id).includes(n)) out.push({ t: r.name, go: 'rules', i: 'analytics', k: 'Règle d\'analyse · ' + r.id });
    return out.slice(0, 9);
  }
  function crumbsHTML(cr) { return cr ? `<nav class="snt-crumbs" aria-label="Fil d'Ariane">${cr.map(([t, go], i) => (i ? ic('chevr', 'sm') : '') + (go ? `<a href="javascript:void 0" data-go="${esc(go)}">${esc(t)}</a>` : `<span>${esc(t)}</span>`)).join('')}</nav>` : ''; }
  function panelHTML() {
    const p = ui.panel; if (!p) return '';
    let d; try { d = PN[p.kind] ? PN[p.kind](V, p.arg) : { title: 'Volet', body: '' }; } catch (e) { d = { title: 'Erreur', body: h.banner('err', esc(e.message)) }; }
    if (!d) { ui.panel = null; return ''; }
    return `<div class="snt-scrim" data-a="closepanel"></div><aside class="snt-panel ${d.wide ? 'wide' : ''}" role="dialog" aria-label="${esc(d.plain || d.title)}"><header class="snt-ph"><div>${d.pre ? `<div class="snt-phpre">${d.pre}</div>` : ''}<h2>${d.title}</h2>${d.sub ? `<p>${d.sub}</p>` : ''}</div><button type="button" class="snt-ib snt-pclose" data-a="closepanel" aria-label="Fermer">${ic('x')}</button></header>${d.cmds ? `<div class="snt-pcmds">${d.cmds}</div>` : ''}<div class="snt-pb">${d.body}</div>${d.foot ? `<footer class="snt-pf">${d.foot}</footer>` : ''}</aside>`;
  }
  function dlgHTML() {
    const d = ui.dlg; if (!d) return '';
    return `<div class="snt-scrim dlg"></div><div class="snt-dlg" role="alertdialog" aria-label="${esc(d.title)}"><h2>${d.title}</h2><div class="snt-dlgb">${d.body}</div><footer>${h.btn(d.okT || 'Confirmer', 'dlgok', { pri: true })}${h.btn('Annuler', 'dlgno')}</footer></div>`;
  }
  function renderToasts() { const t = root.querySelector('.snt-toasts'); if (!t) return; t.innerHTML = ui.toasts.map(x => `<div class="snt-toast ${x.kind}" role="status">${ic(x.kind === 'ok' ? 'ok' : x.kind === 'err' ? 'err' : 'info')}<div><b>${x.title}</b>${x.body ? `<p>${x.body}</p>` : ''}</div><button type="button" class="snt-ib sm" data-a="toastx" data-x="${x.id}" aria-label="Fermer">${ic('x')}</button></div>`).join(''); }
  function render() {
    const ae = document.activeElement; let fk = null, fs = null, fe = null;
    if (ae && root.contains(ae) && ae.dataset && ae.dataset.k != null) { fk = ae.dataset.k; try { fs = ae.selectionStart; fe = ae.selectionEnd; } catch (e) { /* */ } }
    const sc = {}; root.querySelectorAll('[data-scroll]').forEach(n => { sc[n.dataset.scroll] = n.scrollTop; });
    const r = L.ui.route; const p = pageOf(r);
    const w = root.clientWidth || 1200;
    const navCollapsed = ui.navOpen == null ? w < 1100 : !ui.navOpen;
    root.classList.toggle('navc', navCollapsed); root.classList.toggle('narrow', w < 760);
    root.innerHTML = `${headerHTML()}<div class="snt-body"><nav class="snt-nav" data-scroll="nav" aria-label="Navigation du portail">${navHTML(NAV_KEY(r))}</nav>
      <main class="snt-main ${p.cls || ''}" data-scroll="content">${crumbsHTML(p.crumbs)}
        ${p.head !== false ? `<div class="snt-phead"><div class="snt-ptitle"><h1>${p.title}</h1>${p.badge || ''}</div>${p.sub ? `<p class="snt-psub">${p.sub}</p>` : ''}</div>` : ''}
        ${p.cmds || ''}${p.menu || ''}<div class="snt-content">${p.body}</div>
      </main></div>${panelHTML()}${dlgHTML()}<div class="snt-toasts" aria-live="polite"></div>`;
    renderToasts();
    root.querySelectorAll('[data-scroll]').forEach(n => { if (sc[n.dataset.scroll] != null) n.scrollTop = sc[n.dataset.scroll]; });
    if (fk) { const cand = [...root.querySelectorAll('[data-k]')].find(n => n.dataset.k === fk && n.type !== 'checkbox' && n.type !== 'radio'); if (cand) { cand.focus({ preventScroll: true }); try { if (fs != null && cand.setSelectionRange) cand.setSelectionRange(fs, fe); } catch (e) { /* */ } } }
  }

  // ---------- événements
  const onClick = e => {
    const t = e.target.closest('[data-go],[data-a]');
    if (!t || !root.contains(t)) { if (ui.menu) { ui.menu = null; render(); } return; }
    if (t.disabled) return;
    if (t.dataset.go != null) { e.preventDefault(); V.go(t.dataset.go); return; }
    const f = A[t.dataset.a]; if (f) { e.preventDefault(); e.stopPropagation(); f(V, t.dataset.x, t, e); }
  };
  const onInput = e => {
    const t = e.target; if (!t.dataset || t.dataset.k == null) return;
    if (t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT') return;
    if (t.dataset.k === '__gsearch') { ui.search = t.value; render(); return; }
    V.dset(t.dataset.k, t.dataset.num != null ? +t.value : t.value);
    if (t.dataset.live != null) render();
  };
  const onChange = e => {
    const t = e.target; if (!t.dataset || t.dataset.k == null || t.dataset.k === '__gsearch') return;
    if (t.type === 'text' || t.type === 'search' || t.tagName === 'TEXTAREA') { V.dset(t.dataset.k, t.value); return; }
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.num != null) v = +v;
    V.dset(t.dataset.k, v);
    const hook = A['change:' + t.dataset.k.split('.')[0]]; if (hook) hook(V, t.dataset.k, v);
    render();
  };
  const onKey = e => {
    if (e.key === 'Escape') { if (ui.dlg) { ui.dlg = null; render(); } else if (ui.panel) V.closePanel(); else if (ui.search) { ui.search = ''; render(); } }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && e.target.dataset && e.target.dataset.k === 'kql') { e.preventDefault(); V.dset('kql', e.target.value); A.runkql(V); }
    if (e.shiftKey && e.key === 'Enter' && e.target.dataset && e.target.dataset.k === 'kql') { e.preventDefault(); V.dset('kql', e.target.value); A.runkql(V); }
  };
  root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('change', onChange); root.addEventListener('keydown', onKey);
  let ro = null; if (typeof ResizeObserver !== 'undefined') { let lw = 0; ro = new ResizeObserver(() => { const w = root.clientWidth; if ((lw < 1100) !== (w < 1100) || (lw < 760) !== (w < 760)) { lw = w; render(); } else lw = w; }); ro.observe(root); }
  render(); emitUrl();
  SM._last = { V, root };
  return {
    destroy() { root.removeEventListener('click', onClick); root.removeEventListener('input', onInput); root.removeEventListener('change', onChange); root.removeEventListener('keydown', onKey); if (ro) ro.disconnect(); el.innerHTML = ''; },
    go(r) { V.go(r); },
    refresh() { render(); },
  };
}

// ===================================================================== actions génériques
Object.assign(A, {
  noop: V => V.toast('Non disponible dans la simulation', 'Cette commande existe dans le vrai portail mais n\'est pas reproduite ici.', 'info'),
  burger: V => { V.ui.navOpen = V.root.classList.contains('navc'); V.render(); },
  navsec: (V, k) => { V.ui.sec[k] = !V.ui.sec[k]; V.render(); },
  closepanel: V => V.closePanel(),
  toastx: (V, id) => { V.ui.toasts = V.ui.toasts.filter(t => t.id !== id); V.render(); },
  notifs: V => { V.ui.menu = V.ui.menu === 'notifs' ? null : 'notifs'; V.render(); },
  clearnotifs: V => { V.ui.notifs = []; V.ui.menu = null; V.render(); },
  setk: (V, x) => { const i = x.indexOf('='); let v = x.slice(i + 1); if (v === 'true') v = true; else if (v === 'false') v = false; V.dset(x.slice(0, i), v); V.render(); },
  tab: (V, x) => { const [k, v] = x.split(':'); V.dset('_tab.' + k, v); V.render(); },
  selall: (V, key) => { const set = V.ui.sel[key] = V.ui.sel[key] || new Set(); const rows = (V.ui._rows || {})[key] || []; if (rows.every(id => set.has(id))) set.clear(); else rows.forEach(id => set.add(id)); V.render(); },
  selone: (V, x) => { const [key, id] = x.split('|'); const set = V.ui.sel[key] = V.ui.sel[key] || new Set(); if (set.has(id)) set.delete(id); else set.add(id); V.render(); },
  exp: (V, id) => { if (V.ui.exp.has(id)) V.ui.exp.delete(id); else V.ui.exp.add(id); V.render(); },
  dlgok: V => { const d = V.ui.dlg; V.ui.dlg = null; if (d && d.ok) d.ok(V); V.render(); },
  dlgno: V => { V.ui.dlg = null; V.render(); },
  copy: (V, x) => { try { navigator.clipboard && navigator.clipboard.writeText(x); } catch (e) { /* */ } V.toast('Copié dans le Presse-papiers', esc(x), 'ok'); },
});
const selOf = (V, key, rows) => { V.ui._rows = V.ui._rows || {}; V.ui._rows[key] = rows.map(r => String(r.id)); return { key, set: V.ui.sel[key] = V.ui.sel[key] || new Set() }; };
const tabOf = (V, k, def) => (V.d._tab && V.d._tab[k]) || def;
PG.notfound = () => ({ title: 'Page indisponible', body: h.banner('info', 'Cette page du portail n\'est pas reproduite dans la simulation. Utilise la navigation de gauche.') });

// ===================================================================== Accueil (Microsoft Defender)
PG.home = V => {
  const L = V.L; const m = SM.socMetrics(L); const ret = SM.calcRetentionStats(L);
  const actInc = L.incidents.filter(i => i.status !== 'closed');
  const bySev = s => actInc.filter(i => i.severity === s).length;
  const newAl = L.alerts.filter(a => a.status === 'open');
  const buckets = new Map();
  for (const e of L.events) { const k = fmtHM(Math.floor(e._ts / SM.util.H) * SM.util.H).slice(0, 2) + ' h'; buckets.set(k, (buckets.get(k) || 0) + 1); }
  const C = L.collector;
  const issues = [];
  if (!C.forwardingOk) issues.push(`Le connecteur <b>Syslog via AMA</b> ne reçoit plus rien de <code>log01</code> : transfert rsyslog en échec (TLS 6514 requis).`);
  if (!C.ntpSynced) issues.push(`Horloge de <code>log01</code> décalée de <b>+${(C.ntpOffsetMs / 1000).toFixed(1)} s</b> : la chronologie des incidents est faussée.`);
  return {
    title: 'Accueil', sub: `Bonjour Quentin. Espace de travail Microsoft Sentinel connecté : <b>${AZ.ws}</b> (${AZ.region === 'francecentral' ? 'France Centre' : AZ.region}).`,
    body: `${issues.map(t => h.banner('warn', t, { act: h.btn('Connecteurs de données', null, { go: 'sources' }) })).join('')}
      <div class="snt-grid3">
        ${h.card('Incidents actifs', `<div class="snt-big">${actInc.length}</div>${h.donut([{ t: 'Élevée', v: bySev('Élevée'), c: '#d13438' }, { t: 'Moyenne', v: bySev('Moyenne'), c: '#ca5010' }, { t: 'Faible', v: bySev('Faible'), c: '#c19c00' }], actInc.length, 'actifs')}`, { icon: 'inc', right: h.link('Afficher tous les incidents', 'incidents') })}
        ${h.card('Alertes à trier', `<div class="snt-big">${newAl.length}</div><p class="snt-mut">alerte(s) à l'état <b>Nouveau</b> sur ${L.alerts.length}.</p><ul class="snt-mini">${L.alerts.slice(0, 4).map(a => `<li>${h.sev(a.severity)}<span>${esc(a.title)}</span></li>`).join('') || '<li class="snt-mut">Aucune alerte.</li>'}</ul>`, { icon: 'alert', right: h.link('Afficher les alertes', 'alerts') })}
        ${h.card('Intégrité des connecteurs', `<div class="snt-big">${m.healthySources}/${m.totalSources}</div><p class="snt-mut">connecteurs à l'état <b>Connecté</b>.</p><ul class="snt-mini">${L.sources.map(s => `<li>${s.status === 'ok' ? h.st('ok', '') : h.st('err', '')}<span>${esc(SM.SRC_META[s.id].connector)}</span></li>`).join('')}</ul>`, { icon: 'connector', right: h.link('Connecteurs', 'sources') })}
      </div>
      <div class="snt-grid2">
        ${h.card('Microsoft Sentinel : événements ingérés par heure (UTC)', h.bars([...buckets.entries()].map(([k, v]) => ({ label: k, short: k, val: v })), { aria: 'Événements par heure' }) + `<p class="snt-mut snt-tiny">${nf(L.events.length)} événements sur la fenêtre · ${ret.totalGbDay} Go/jour ingérés · ${nf(m.totalEps)} événements/s en moyenne</p>`, { icon: 'chart' })}
        ${h.card('Conformité et coûts', `<ul class="snt-checks">${m.nis2Checks.map(c => `<li>${c.ok ? h.st('ok', '') : h.st('warn', '')}<span>${esc(c.label)}</span></li>`).join('')}</ul><p class="snt-mut snt-tiny">Coût mensuel estimé : <b>${nf(ret.monthlyCost)} €</b> (plafond ${nf(ret.budgetMax)} €).</p>`, { icon: 'table', right: h.link('Tables', 'retention') })}
      </div>
      <div class="snt-grid2">
        ${h.card('Règles d\'analyse', `<p><b>${L.rules.filter(r => r.enabled).length}</b> règles actives · taux moyen de faux positifs <b>${m.avgFp} %</b></p>${h.table({ cols: [{ t: 'Règle', r: r => esc(r.name) }, { t: 'Alertes', r: r => r.hits }, { t: 'Bruit', r: r => `<span class="${r.fpRate > 30 ? 'snt-red' : ''}">${r.fpRate} %</span>` }], rows: L.rules.slice(0, 6) })}`, { icon: 'analytics', right: h.link('Analytique', 'rules') })}
        ${h.card('Playbooks exécutés', L.playbookLog.length ? `<ul class="snt-mini">${L.playbookLog.slice(0, 6).map(p => `<li>${h.st('ok', '')}<span><b>${esc(PB_LA[p.playbookId])}</b> · ${esc(p.target)} <span class="snt-mut">(${esc(p.at)} UTC)</span></span></li>`).join('')}</ul>` : '<p class="snt-mut">Aucun playbook exécuté pour l\'instant.</p>', { icon: 'automation', right: h.link('Automatisation', 'automation') })}
      </div>`,
  };
};

// ===================================================================== Incidents (file d'attente)
const incRow = (L, i) => Object.assign({}, i, { id: i.id });
PG.incidents = V => {
  const L = V.L; const f = V.d.fi || {};
  const q = norm(f.q || '');
  const rows = L.incidents.filter(i => (!f.sev || f.sev === 'all' || i.severity === f.sev) && (!f.st || f.st === 'all' || (f.st === 'active' ? i.status !== 'closed' : i.status === f.st)) && (!q || norm(i.title + ' ' + i.id + ' ' + i.entities.join(' ')).includes(q))).slice().reverse().map(i => incRow(L, i));
  const sel = selOf(V, 'inc', rows);
  return {
    title: 'Incidents', sub: 'Les incidents regroupent les alertes liées à une même attaque. Microsoft Sentinel crée un incident à partir des alertes des règles d\'analyse, ou tu peux en créer un manuellement.',
    cmds: h.cmd([{ t: 'Créer un incident', i: 'plus', a: 'newinc' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, '|', { t: 'Exporter', i: 'download', a: 'noop' }, { t: 'Gérer l\'incident', i: 'edit', a: 'incmanagesel', dis: sel.set.size !== 1 }]),
    body: `<div class="snt-filters">${h.search('fi.q', f.q, 'Rechercher un nom ou un ID d\'incident')}${h.pill('Gravité', 'fi.sev', f.sev || 'all', [['all', 'Toutes'], ['Élevée', 'Élevée'], ['Moyenne', 'Moyenne'], ['Faible', 'Faible']])}${h.pill('État', 'fi.st', f.st || 'all', [['all', 'Tous'], ['active', 'Nouveau, Actif'], ['closed', 'Résolu']])}</div>
      <p class="snt-count">${rows.length} incident${rows.length > 1 ? 's' : ''}</p>
      ${h.table({ sel, rowA: 'incpanel', cur: V.ui.panel && V.ui.panel.kind === 'inc' ? V.ui.panel.arg : null, empty: 'Aucun incident. Ouvre une alerte et lie-la à un incident, ou utilise « Créer un incident ».', rows, cols: [
        { t: 'Nom de l\'incident', r: i => `<span class="snt-link">${esc(i.title)}</span>` },
        { t: 'ID d\'incident', r: i => h.mono(i.armName || i.id) },
        { t: 'Balises', r: i => (i.tags || []).map(t => `<span class="snt-tag">${esc(t)}</span>`).join('') || '<span class="snt-mut">—</span>' },
        { t: 'Gravité', r: i => h.sev(i.severity) },
        { t: 'État', r: i => incSt(i) },
        { t: 'Catégories', r: i => esc(incTactics(L, i).join(', ') || '—') },
        { t: 'Alertes actives', r: i => `${incAlerts(L, i).filter(a => a.status !== 'fp' && a.status !== 'closed').length}/${i.alerts.length}` },
        { t: 'Ressources touchées', r: i => esc(i.entities.slice(0, 2).join(', ') || '—') },
        { t: 'Attribué à', r: i => esc(i.assignee) },
        { t: 'Heure de création', r: i => fdt(i.created) },
      ] })}`,
  };
};
A.refresh = V => { SM.evaluateRules(V.L); V.toast('Actualisé', 'Les données ont été rechargées.', 'info'); V.render(); };
A.incpanel = (V, id) => V.open('inc', id);
A.incmanagesel = V => { const id = [...(V.ui.sel.inc || [])][0]; if (id) A.incmanage(V, id); };
PN.inc = (V, id) => {
  const L = V.L; const i = L.incidents.find(x => x.id === id); if (!i) return null;
  return {
    pre: `${h.sev(i.severity)} ${incSt(i)}`, title: esc(i.title), plain: i.title, wide: true,
    cmds: h.cmd([{ t: 'Ouvrir la page de l\'incident', i: 'ext', go: 'incident/' + i.id }, { t: 'Gérer l\'incident', i: 'edit', a: 'incmanage', x: i.id }, { t: 'Exécuter le playbook', i: 'automation', a: 'incpb', x: i.id }]),
    body: `${h.kv([['ID d\'incident', h.mono(i.armName || i.id)], ['Attribué à', esc(i.assignee)], ['Classification', esc(CLASSIF[i.classification || ''] || i.classification)], ['Balises', (i.tags || []).map(t => `<span class="snt-tag">${esc(t)}</span>`).join('')], ['Catégories', esc(incTactics(L, i).join(', '))], ['Heure de création', fdt(i.created)]])}
      <h4 class="snt-h4">Alertes (${i.alerts.length})</h4>${incAlerts(L, i).map(a => `<div class="snt-alrow">${h.sev(a.severity)}<span><b>${esc(a.title)}</b><small>${esc(a.id)} · ${esc(a.technique)} · ${a.count} occurrence(s)</small></span>${alSt(a)}</div>`).join('') || '<p class="snt-mut">Aucune alerte liée. Rattache une alerte depuis la page Alertes (« Lier à un incident »).</p>'}
      <h4 class="snt-h4">Entités</h4><div class="snt-ents">${i.entities.map(e => `<span class="snt-ent">${ic(entKind(e))}<span><b>${esc(e)}</b><small>${ENT_LBL[entKind(e)]}</small></span></span>`).join('') || '<span class="snt-mut">Aucune entité.</span>'}</div>
      <h4 class="snt-h4">Activités récentes</h4><ul class="snt-tl">${i.timeline.slice().reverse().slice(0, 5).map(t => `<li><span>${esc(t.at)}</span>${esc(t.text)}</li>`).join('')}</ul>`,
  };
};

// ---------- Créer un incident (volet)
A.newinc = (V, alertId) => { V.dset('ni', { title: alertId ? (V.L.alerts.find(a => a.id === alertId) || {}).title || '' : '', sev: alertId ? (V.L.alerts.find(a => a.id === alertId) || {}).severity || 'Moyenne' : 'Moyenne', owner: 'adm-quentin', desc: '', st: 'investigating', alert: alertId || '' }); V.open('newinc'); };
PN.newinc = V => {
  const d = V.d.ni || {};
  return {
    title: 'Créer un incident', sub: 'Incident Microsoft Sentinel créé manuellement',
    body: `${d.alert ? h.banner('info', `L'alerte <b>${esc(d.alert)}</b> sera liée à ce nouvel incident.`) : ''}
      ${h.field('Titre', h.inp('ni.title', d.title, { ph: 'Ex. Password spray et compromission d\'un compte' }), { req: true })}
      ${h.field('Description', h.area('ni.desc', d.desc, { rows: 3 }))}
      ${h.field('Gravité', h.sel('ni.sev', d.sev, [['Élevée', 'Élevée'], ['Moyenne', 'Moyenne'], ['Faible', 'Faible'], ['Informative', 'Informative']]), { req: true })}
      ${h.field('État', h.sel('ni.st', d.st, [['new', 'Nouveau'], ['investigating', 'Actif']]), { req: true })}
      ${h.field('Propriétaire', h.sel('ni.owner', d.owner, [['adm-quentin', 'Quentin Lemaire (adm-quentin)'], ['k.benali', 'Karim Benali (k.benali)'], ['mssp-n2', 'Analyste MSSP N2']]))}`,
    foot: h.btn('Créer', 'newincok', { pri: true, dis: !String(d.title || '').trim() }) + h.btn('Annuler', 'closepanel'),
  };
};
A.newincok = V => {
  const d = V.d.ni || {}; if (!String(d.title || '').trim()) return;
  const al = d.alert ? V.L.alerts.find(a => a.id === d.alert) : null;
  const inc = V.act('incident.create', { title: d.title, severity: d.sev, assignee: d.owner, desc: d.desc, alertIds: al ? [al.id] : [], entities: al && al.entity ? [al.entity] : [] });
  if (!inc) return;
  if (d.st === 'new') inc.status = 'new';
  V.toast('Incident créé', `${esc(inc.title)} (${inc.id})${al ? ` · alerte ${al.id} liée` : ''}`, 'ok');
  V.go('incident/' + inc.id);
};

// ---------- Gérer l'incident (volet)
A.incmanage = (V, id) => { const i = V.L.incidents.find(x => x.id === id); if (!i) return; V.dset('mi', { id, st: i.status === 'closed' ? 'closed' : i.status === 'new' ? 'new' : 'investigating', owner: i.assignee, sev: i.severity, cls: i.classification || '', tags: (i.tags || []).join(', '), note: '' }); V.open('incmanage', id); };
PN.incmanage = (V, id) => {
  const d = V.d.mi || {}; const i = V.L.incidents.find(x => x.id === id); if (!i) return null;
  return {
    title: 'Gérer l\'incident', sub: esc(i.title),
    body: `${h.field('État', h.sel('mi.st', d.st, [['new', 'Nouveau'], ['investigating', 'Actif'], ['closed', 'Résolu']]))}
      ${h.field('Attribué à', h.sel('mi.owner', d.owner, [['adm-quentin', 'Quentin Lemaire (adm-quentin)'], ['k.benali', 'Karim Benali (k.benali)'], ['mssp-n2', 'Analyste MSSP N2']]))}
      ${h.field('Gravité', h.sel('mi.sev', d.sev, [['Élevée', 'Élevée'], ['Moyenne', 'Moyenne'], ['Faible', 'Faible'], ['Informative', 'Informative']]))}
      ${h.field('Balises', h.inp('mi.tags', d.tags, { ph: 'Ex. Contenu, NIS2-notifiable' }), { help: 'Séparées par des virgules. Aurora pose la balise <b>Contenu</b> quand le confinement est effectif.' })}
      ${h.field('Classification', h.sel('mi.cls', d.cls, [['', 'Sélectionner une classification'], ['TruePositive', 'Vrai positif'], ['BenignPositive', 'Positif bénin'], ['FalsePositive', 'Faux positif'], ['Undetermined', 'Indéterminée']]), { req: d.st === 'closed', err: d.st === 'closed' && !d.cls ? 'La classification est obligatoire pour résoudre un incident.' : '' })}
      ${h.field('Commentaire', h.area('mi.note', d.note, { rows: 3, ph: 'Ajouter un commentaire au journal d\'activité' }))}`,
    foot: h.btn('Enregistrer', 'incmanageok', { pri: true, dis: d.st === 'closed' && !d.cls }) + h.btn('Annuler', 'closepanel'),
  };
};
A.incmanageok = V => {
  const d = V.d.mi || {}; const i = V.L.incidents.find(x => x.id === d.id); if (!i) return;
  const tags = String(d.tags || '').split(',').map(s => s.trim()).filter(Boolean);
  V.act('incident.update', { id: i.id, assignee: d.owner, severity: d.sev, tags, classification: d.cls });
  const contained = tags.some(t => /^contenu$/i.test(t));
  const target = d.st === 'closed' ? 'closed' : d.st === 'new' ? 'new' : contained ? 'contained' : 'investigating';
  if (target !== i.status || d.note) V.act('incident.status', { id: i.id, status: target, note: d.note, classification: d.cls });
  V.closePanel(); V.toast('Incident mis à jour', esc(i.title), 'ok');
};

// ---------- Exécuter le playbook (volet)
A.incpb = (V, id) => V.open('incpb', id);
PN.incpb = (V, id) => {
  const L = V.L; const i = L.incidents.find(x => x.id === id); if (!i) return null;
  return {
    title: 'Exécuter le playbook sur l\'incident', sub: esc(i.title), wide: true,
    body: `${h.tabs([['pb', 'Playbooks'], ['runs', 'Exécutions']], tabOf(V, 'pb', 'pb'), 'tab', 'pb:')}
      ${tabOf(V, 'pb', 'pb') === 'pb' ? `<p class="snt-mut">Playbooks avec un déclencheur d'incident Microsoft Sentinel dans <code>${AZ.rg}</code>.</p>${h.table({ rows: L.playbooks, cols: [
        { t: 'Nom du playbook', r: p => `<b>${esc(PB_LA[p.id])}</b><div class="snt-mut snt-tiny">${esc(p.name)}</div>` },
        { t: 'Déclencheur', r: () => 'Incident Microsoft Sentinel' },
        { t: 'Groupe de ressources', r: () => h.mono(AZ.rg) },
        { t: '', r: p => h.btn(i.playbookRun.includes(p.id) ? 'Réexécuter' : 'Exécuter', 'runpb', { x: i.id + '|' + p.id, icon: 'play' }) },
      ] })}` : (L.playbookLog.filter(p => p.incidentId === i.id).map(p => `<div class="snt-alrow">${h.st('ok', 'Réussite')}<span><b>${esc(PB_LA[p.playbookId])}</b><small>${esc(p.at)} UTC · cible ${esc(p.target)}</small></span></div>`).join('') || '<p class="snt-mut">Aucune exécution pour cet incident.</p>')}`,
  };
};
A.runpb = (V, x) => {
  const [incId, pbId] = x.split('|'); const L = V.L; const i = L.incidents.find(z => z.id === incId); if (!i) return;
  const ents = i.entities || [];
  const target = pbId === 'PB-03' ? (ents.find(e => /^\d+\.\d+\.\d+\.\d+$/.test(e) && !/^10\./.test(e)) || (L.scenario === 'spray' ? '185.220.101.47' : '91.214.124.88'))
    : pbId === 'PB-04' ? (ents.find(e => /^(PC|SRV)-/.test(e)) || 'PC-TDURAND') : pbId === 'PB-02' ? (ents.find(e => /^[a-z]+[.-][a-z]+$/.test(e)) || 't.durand') : (ents[0] || i.title);
  const r = V.act('playbook.run', { incidentId: incId, playbookId: pbId, target });
  if (r) { V.toast('Playbook déclenché', `${esc(PB_LA[pbId])} sur ${esc(i.armName || i.id)} (cible : ${esc(target)}). Exécution réussie.`, 'ok'); V.render(); }
};

// ===================================================================== Page d'un incident
PG.incident = (V, parts) => {
  const L = V.L; const i = L.incidents.find(x => x.id === parts[1]);
  if (!i) return { crumbs: [['Incidents', 'incidents'], ['Introuvable']], title: 'Incident introuvable', body: h.banner('warn', 'Cet incident n\'existe pas (ou plus) dans l\'espace de travail.') };
  const tab = tabOf(V, 'inc', 'story');
  const als = incAlerts(L, i);
  let body = '';
  if (tab === 'story') {
    const ents = i.entities.slice(0, 5); const W = 640, H = 220;
    const nodes = ents.map((e, k) => ({ e, x: 110 + k * ((W - 220) / Math.max(1, ents.length - 1 || 1)), y: 170 }));
    const anodes = als.map((a, k) => ({ a, x: 110 + k * ((W - 220) / Math.max(1, als.length - 1 || 1)), y: 56 }));
    if (ents.length === 1) nodes[0].x = W / 2; if (als.length === 1) anodes[0].x = W / 2;
    const graph = `<svg class="snt-igraph" viewBox="0 0 ${W} ${H}" role="img" aria-label="Graphe de l'incident">
      ${anodes.map(an => nodes.filter(n => n.e === an.a.entity || n.e === an.a.host).map(n => `<line x1="${an.x}" y1="${an.y}" x2="${n.x}" y2="${n.y}" class="snt-gedge"/>`).join('')).join('')}
      ${anodes.map(an => `<g><circle cx="${an.x}" cy="${an.y}" r="20" class="snt-gnode al ${({ 'Élevée': 'hi', 'Moyenne': 'me' })[an.a.severity] || 'lo'}"/><text x="${an.x}" y="${an.y + 4}" text-anchor="middle" class="snt-gtx">!</text><text x="${an.x}" y="${an.y - 28}" text-anchor="middle" class="snt-glbl">${esc(an.a.title.slice(0, 30))}</text></g>`).join('')}
      ${nodes.map(n => `<g><circle cx="${n.x}" cy="${n.y}" r="18" class="snt-gnode ${entKind(n.e)}"/><text x="${n.x}" y="${n.y + 36}" text-anchor="middle" class="snt-glbl">${esc(n.e)}</text></g>`).join('')}
      ${!als.length && !ents.length ? `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="snt-glbl">Aucune alerte ni entité liée pour l'instant.</text>` : ''}
    </svg>`;
    body = `<div>${h.card('Graphe de l\'incident', graph, { icon: 'link' })}${h.card(`Alertes (${als.length})`, als.map(a => `<div class="snt-alrow">${h.sev(a.severity)}<span><b>${esc(a.title)}</b><small>${fdt(a.created)} · ${esc(tacticName(a.tactic))} · ${esc(a.entity)}</small></span>${alSt(a)}</div>`).join('') || '<p class="snt-mut">Aucune alerte liée.</p>', { icon: 'alert' })}</div>`;
  } else if (tab === 'alerts') {
    body = h.table({ rows: als, empty: 'Aucune alerte liée à cet incident.', cols: [{ t: 'Nom de l\'alerte', r: a => `<b>${esc(a.title)}</b>` }, { t: 'ID', r: a => h.mono(a.id) }, { t: 'Gravité', r: a => h.sev(a.severity) }, { t: 'État', r: a => alSt(a) }, { t: 'Technique', r: a => h.mono(a.technique) }, { t: 'Entité', r: a => esc(a.entity) }, { t: 'Source de détection', r: () => 'Règle d\'analyse planifiée' }] });
  } else if (tab === 'assets') {
    body = h.table({ rows: i.entities.map(e => ({ id: e, e })), empty: 'Aucune ressource.', cols: [{ t: 'Entité', r: r => `${ic(entKind(r.e))} <b>${esc(r.e)}</b>` }, { t: 'Type', r: r => ENT_LBL[entKind(r.e)] }, { t: 'Détails', r: r => { const u = SM.USERS[r.e], hh = SM.HOSTS[r.e], ti = SM.THREAT_INTEL[r.e]; return esc(u ? `${u.display} · ${u.dept}` : hh ? `${hh.role} · ${hh.ip}` : ti ? `Réputation ${ti.score}/100 · ${ti.asn}` : '—'); } }] });
  } else if (tab === 'activity') {
    body = `<ul class="snt-tl big">${i.timeline.slice().reverse().map(t => `<li><span>${esc(t.at)} UTC</span>${esc(t.text)}</li>`).join('')}</ul>`;
  } else {
    body = L.playbookLog.filter(p => p.incidentId === i.id).length ? h.table({ rows: L.playbookLog.filter(p => p.incidentId === i.id).map((p, k) => Object.assign({ id: k }, p)), cols: [{ t: 'Playbook', r: p => `<b>${esc(PB_LA[p.playbookId])}</b>` }, { t: 'Cible', r: p => h.mono(p.target) }, { t: 'Heure (UTC)', r: p => esc(p.at) }, { t: 'État', r: () => h.st('ok', 'Réussite') }] }) : '<p class="snt-mut">Aucun playbook exécuté. Utilise « Exécuter le playbook ».</p>';
  }
  return {
    crumbs: [['Incidents', 'incidents'], [i.title]], title: esc(i.title), badge: `${h.sev(i.severity)} ${incSt(i)}${(i.tags || []).map(t => `<span class="snt-tag">${esc(t)}</span>`).join('')}`,
    cmds: h.cmd([{ t: 'Gérer l\'incident', i: 'edit', a: 'incmanage', x: i.id }, { t: 'Exécuter le playbook', i: 'automation', a: 'incpb', x: i.id }, '|', { t: 'Actualiser', i: 'refresh', a: 'refresh' }]),
    body: `<div class="snt-incwrap"><div class="snt-incmain">${h.tabs([['story', 'Histoire de l\'attaque'], ['alerts', `Alertes (${als.length})`], ['assets', `Ressources (${i.entities.length})`], ['activity', 'Journal d\'activité'], ['pb', 'Playbooks']], tab, 'tab', 'inc:')}${body}</div>
      <aside class="snt-incside">${h.card('Détails de l\'incident', h.kv([['État', incSt(i)], ['Gravité', h.sev(i.severity)], ['ID d\'incident', h.mono(i.armName || i.id)], ['Attribué à', esc(i.assignee)], ['Classification', esc(CLASSIF[i.classification || ''] || i.classification)], ['Catégories', esc(incTactics(L, i).join(', '))], ['Première activité', fdt(i.created)], ['Description', esc(i.desc || '')]]))}</aside></div>`,
  };
};

// ===================================================================== Alertes
PG.alerts = V => {
  const L = V.L; const f = V.d.fa || {}; const q = norm(f.q || '');
  const rows = L.alerts.filter(a => (!f.sev || f.sev === 'all' || a.severity === f.sev) && (!f.st || f.st === 'all' || AL_ST[a.status][0] === f.st) && (!q || norm(a.title + ' ' + a.id + ' ' + a.entity).includes(q)));
  return {
    title: 'Alertes', sub: 'Alertes générées par les règles d\'analyse Microsoft Sentinel. Trie-les, documente les faux positifs et rattache les vrais positifs à un incident.',
    cmds: h.cmd([{ t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Exporter', i: 'download', a: 'noop' }, '|', { t: 'Personnaliser les colonnes', i: 'cols', a: 'noop' }]),
    body: `<div class="snt-filters">${h.search('fa.q', f.q, 'Rechercher un nom, un ID ou une entité')}${h.pill('Gravité', 'fa.sev', f.sev || 'all', [['all', 'Toutes'], ['Élevée', 'Élevée'], ['Moyenne', 'Moyenne'], ['Faible', 'Faible']])}${h.pill('État', 'fa.st', f.st || 'all', [['all', 'Tous'], ['Nouveau', 'Nouveau'], ['En cours', 'En cours'], ['Résolu', 'Résolu']])}</div>
      <p class="snt-count">${rows.length} alerte${rows.length > 1 ? 's' : ''}</p>
      ${h.table({ rowA: 'alpanel', cur: V.ui.panel && V.ui.panel.kind === 'al' ? V.ui.panel.arg : null, rows, empty: 'Aucune alerte pour ces filtres.', cols: [
        { t: 'Nom de l\'alerte', r: a => `<span class="snt-link">${esc(a.title)}</span>` },
        { t: 'ID', r: a => h.mono(a.id) },
        { t: 'Gravité', r: a => h.sev(a.severity) },
        { t: 'État', r: a => alSt(a) },
        { t: 'Classification', r: a => a.status === 'fp' ? 'Faux positif' : esc(CLASSIF[a.classification || ''] || '—') },
        { t: 'Catégorie', r: a => esc(tacticName(a.tactic)) },
        { t: 'Ressources touchées', r: a => `${ic(entKind(a.entity), 'sm')} ${esc(a.entity)}` },
        { t: 'Incident', r: a => a.incidentId ? h.link(esc(a.incidentId), 'incident/' + a.incidentId) : '<span class="snt-mut">—</span>' },
        { t: 'Source de détection', r: () => 'Analytique planifiée' },
        { t: 'Première activité', r: a => fdt(a.created) },
      ] })}`,
  };
};
A.alpanel = (V, id) => V.open('al', id);
PN.al = (V, id) => {
  const L = V.L; const a = L.alerts.find(x => x.id === id); if (!a) return null;
  const r = L.rules.find(x => x.id === a.ruleId) || {}; const t = SM.TECHNIQUES[a.technique] || {};
  const ti = SM.THREAT_INTEL[a.entity];
  return {
    pre: `${h.sev(a.severity)} ${alSt(a)}`, title: esc(a.title), plain: a.title, wide: true,
    cmds: h.cmd([{ t: 'Gérer l\'alerte', i: 'edit', a: 'almanage', x: a.id }, { t: 'Lier à un incident', i: 'link', a: 'allink', x: a.id }, { t: 'Rechercher l\'entité', i: 'hunt', a: 'pivot', x: a.entity }]),
    body: `${a.incidentId ? h.banner('info', `Cette alerte fait partie de l'incident ${h.link(esc(a.incidentId), 'incident/' + a.incidentId)}.`) : ''}
      ${h.kv([['ID d\'alerte', h.mono(a.id)], ['Règle d\'analyse', `${esc(r.name || a.ruleId)} <span class="snt-mut">(${esc(a.ruleId)})</span>`], ['Catégorie', esc(tacticName(a.tactic))], ['Technique MITRE ATT&CK', `${h.mono(a.technique)} ${esc(t.name || '')}`], ['Entité principale', `${ic(entKind(a.entity), 'sm')} ${esc(a.entity)}`], ['Appareil', esc(a.host)], ['Événements', a.count], ['Classification', a.status === 'fp' ? 'Faux positif' : esc(CLASSIF[a.classification || ''] || 'Non définie')], ['Commentaire', esc(a.fpReason || a.notes || '')], ['Première activité', fdt(a.created)]])}
      ${ti ? h.card('Renseignement sur les menaces', `<p><b>${esc(a.entity)}</b> · score ${ti.score}/100 · ${esc(ti.country)} · ${esc(ti.asn)}</p><p class="snt-mut">${esc(ti.summary)}</p>`, { icon: 'ip' }) : ''}
      <h4 class="snt-h4">Requête de la règle</h4><pre class="snt-code">${esc(r.kql || '')}</pre>`,
  };
};
A.pivot = (V, ent) => { const q = /^\d+\.\d+\.\d+\.\d+$/.test(ent) ? `SecurityEvent\n| where SourceIP == "${ent}"\n| project TimeGenerated, Host, User, EventID` : `SecurityEvent\n| where User == "${ent}" or Host == "${ent}"\n| project TimeGenerated, Host, User, EventID`; V.dset('kql', q); V.go('search'); };
A.almanage = (V, id) => { const a = V.L.alerts.find(x => x.id === id); if (!a) return; V.dset('ma', { id, st: AL_ST[a.status][0], cls: a.status === 'fp' ? 'falsePositive' : (a.classification || ''), cmt: '' }); V.open('almanage', id); };
PN.almanage = (V, id) => {
  const d = V.d.ma || {}; const a = V.L.alerts.find(x => x.id === id); if (!a) return null;
  return {
    title: 'Gérer l\'alerte', sub: esc(a.title),
    body: `${h.field('État', h.sel('ma.st', d.st, [['Nouveau', 'Nouveau'], ['En cours', 'En cours'], ['Résolu', 'Résolu']]))}
      ${h.field('Classification', h.sel('ma.cls', d.cls, [['', 'Choisir une classification'], ['truePositive', 'Vrai positif'], ['informationalExpectedActivity', 'Informationnel, activité attendue'], ['falsePositive', 'Faux positif']]))}
      ${h.field('Commentaire', h.area('ma.cmt', d.cmt, { rows: 4, ph: 'Ex. Script de sauvegarde planifié svc-backup' }), { help: 'Un faux positif doit être documenté : le commentaire alimente le réglage de la règle.', err: d.cls === 'falsePositive' && String(d.cmt || '').trim().length < 4 && !a.fpReason ? 'Ajoute un commentaire qui justifie le faux positif.' : '' })}`,
    foot: h.btn('Enregistrer', 'almanageok', { pri: true }) + h.btn('Annuler', 'closepanel'),
  };
};
A.almanageok = V => {
  const d = V.d.ma || {}; const a = V.L.alerts.find(x => x.id === d.id); if (!a) return;
  const cmt = String(d.cmt || '').trim();
  if (cmt) a.notes = cmt;
  const status = d.cls === 'falsePositive' ? 'fp' : d.st === 'Résolu' ? 'closed' : d.st === 'En cours' ? 'ack' : 'open';
  V.act('alert.status', { id: a.id, status, fpReason: status === 'fp' ? (cmt || a.fpReason) : undefined });
  if (d.cls && d.cls !== 'falsePositive') a.classification = d.cls;
  V.closePanel(); V.toast('Alerte mise à jour', `${esc(a.title)} : ${AL_ST[a.status][0]}${status === 'fp' ? ' (faux positif)' : ''}`, 'ok');
};
A.allink = (V, id) => { V.dset('li', { id, inc: (V.L.incidents[V.L.incidents.length - 1] || {}).id || '__new' }); V.open('allink', id); };
PN.allink = (V, id) => {
  const d = V.d.li || {}; const a = V.L.alerts.find(x => x.id === id); if (!a) return null;
  return {
    title: 'Lier l\'alerte à un incident', sub: esc(a.title),
    body: `${h.rad('li.inc', d.inc, [['__new', 'Créer un incident', 'Un nouvel incident est créé avec cette alerte et ses entités.']].concat(V.L.incidents.map(i => [i.id, `Incident existant : ${esc(i.title)}`, `${esc(i.armName || i.id)} · ${INC_ST[i.status][0]}`])))}`,
    foot: h.btn(d.inc === '__new' ? 'Suivant' : 'Lier', 'allinkok', { pri: true }) + h.btn('Annuler', 'closepanel'),
  };
};
A.allinkok = V => {
  const d = V.d.li || {};
  if (d.inc === '__new') { A.newinc(V, d.id); return; }
  if (V.act('incident.link', { id: d.inc, alertId: d.id })) { V.closePanel(); V.toast('Alerte liée', `${esc(d.id)} rattachée à ${esc(d.inc)}.`, 'ok'); }
};

// ===================================================================== Repérage avancé (éditeur KQL)
const SCHEMA = [
  ['Microsoft Sentinel', [
    ['SecurityEvent', 'Événements de sécurité Windows (WEF / AMA)', ['TimeGenerated:datetime', 'EventID:int', 'Host:string', 'User:string', 'SourceIP:string', 'LogonType:int', 'TicketEncryption:string', 'ServiceName:string', 'ProcessName:string', 'CommandLine:string', 'Status:string', 'Outcome:string']],
    ['SigninLogs', 'Connexions Microsoft Entra ID', ['TimeGenerated:datetime', 'User:string', 'App:string', 'SourceIP:string', 'Country:string', 'ResultCode:string', 'MFA:string', 'ClientApp:string', 'RiskLevel:string', 'Outcome:string']],
    ['Syslog', 'Journaux Linux (log01, web01, bastion, mon01)', ['TimeGenerated:datetime', 'Host:string', 'Facility:string', 'Severity:string', 'Program:string', 'User:string', 'SourceIP:string', 'Message:string']],
    ['CommonSecurityLog', 'CEF du pare-feu fw01 (PAN-OS)', ['TimeGenerated:datetime', 'Host:string', 'Action:string', 'App:string', 'SourceIP:string', 'DestinationIP:string', 'DestinationPort:int', 'BytesOut:long', 'BytesIn:long']],
    ['SquidProxy_CL', 'Proxy sortant proxy01 (table personnalisée)', ['TimeGenerated:datetime', 'User:string', 'SourceIP:string', 'Method:string', 'Domain:string', 'Url:string', 'Status:int', 'Category:string', 'BytesOut:long']],
    ['Event', 'Journaux d\'événements Windows (dont Sysmon)', ['TimeGenerated:datetime', 'EventID:int', 'Host:string', 'User:string', 'Image:string', 'ParentImage:string', 'CommandLine:string', 'DestinationIP:string', 'DestinationPort:int']],
    ['AWSCloudTrail', 'Journal CloudTrail AWS (eu-west-3)', ['TimeGenerated:datetime', 'User:string', 'Service:string', 'EventName:string', 'SourceIP:string', 'ErrorCode:string', 'Resource:string']],
  ]],
];
const FUNCS = [
  ['Sysmon', 'Analyseur Sysmon sur la table Event'], ['Firewall', 'Analyseur PAN-OS sur CommonSecurityLog'], ['Proxy', 'Analyseur Squid sur SquidProxy_CL'],
  ['CloudAudit', 'Analyseur CloudTrail sur AWSCloudTrail'], ['AllEvents', 'Vue unifiée normalisée ECS (toutes les sources)'],
];
const SHARED_Q = [
  ['Échecs 4625 par IP source', 'SecurityEvent\n| where EventID == 4625\n| summarize tentatives = count(), comptes = dcount(User) by SourceIP\n| sort by tentatives desc'],
  ['Connexions Entra ID sans MFA', 'SigninLogs\n| where MFA == "none"\n| project TimeGenerated, User, SourceIP, Country, ClientApp, Outcome'],
  ['Kerberoasting (4769 en RC4)', 'SecurityEvent\n| where EventID == 4769 and TicketEncryption == "0x17"\n| project TimeGenerated, Host, User, SourceIP, ServiceName'],
  ['PowerShell encodé (Sysmon 1)', 'Sysmon\n| where EventID == 1 and CommandLine contains "EncodedCommand"\n| project TimeGenerated, Host, User, ParentImage, CommandLine'],
  ['Entra ID à risque + proxy (join)', 'SigninLogs\n| where RiskLevel == "high"\n| join kind=inner (Proxy | where BytesOut > 10000000) on User\n| project User, Country, SourceIP, Domain, BytesOut'],
  ['Volume horaire (bin)', 'AllEvents\n| summarize events = count() by bin(@timestamp, 1h)\n| sort by @timestamp asc'],
  ['Échecs par source (ECS)', 'AllEvents\n| where event.outcome == "failure"\n| summarize total = count() by event.dataset, user.name\n| sort by total desc'],
  ['Sorties > 10 Mo (pare-feu)', 'Firewall\n| where BytesOut > 10000000\n| project TimeGenerated, SourceIP, DestinationIP, DestinationPort, App, BytesOut'],
];
PG.search = V => {
  const L = V.L; const side = tabOf(V, 'ahs', 'schema'); const rtab = tabOf(V, 'ahr', 'res');
  if (V.d.kql == null) V.d.kql = (L.ui && L.ui.kqlText) || SHARED_Q[0][1];
  const res = V.ui.kres; const err = V.ui.kerr;
  const lines = String(V.d.kql).split('\n').length;
  const openT = V.d.schemaOpen || 'SecurityEvent';
  const sideBody = side === 'schema' ? SCHEMA.map(([grp, tabs]) => `<div class="snt-sgrp">${ic('chev', 'sm')}<b>${grp}</b></div>${tabs.map(([t, desc, cols]) => `<button type="button" class="snt-stab ${openT === t ? 'on' : ''}" data-a="schemaopen" data-x="${t}" title="${esc(desc)}">${ic(openT === t ? 'chev' : 'chevr', 'sm')}${ic('table', 'sm')}<span>${t}</span></button>${openT === t ? `<div class="snt-scols">${cols.map(c => { const [n, ty] = c.split(':'); return `<button type="button" class="snt-scol" data-a="inscol" data-x="${n}" title="Insérer dans la requête"><span>${n}</span><small>${ty}</small></button>`; }).join('')}</div>` : ''}`).join('')}`).join('')
    : side === 'funcs' ? `<div class="snt-sgrp">${ic('chev', 'sm')}<b>Fonctions de l'espace de travail</b></div>${FUNCS.map(([n, d]) => `<button type="button" class="snt-stab" data-a="instab" data-x="${n}" title="${esc(d)}">${ic('code', 'sm')}<span>${n}<small>${esc(d)}</small></span></button>`).join('')}${(L.savedSearches || []).filter(s => s.functionAlias).map(s => `<button type="button" class="snt-stab" data-a="instab" data-x="${esc(s.functionAlias)}">${ic('code', 'sm')}<span>${esc(s.functionAlias)}<small>${esc(s.displayName)}</small></span></button>`).join('')}`
      : `<div class="snt-sgrp">${ic('chev', 'sm')}<b>Requêtes partagées</b></div>${SHARED_Q.map(([n], k) => `<button type="button" class="snt-stab" data-a="loadq" data-x="${k}">${ic('search', 'sm')}<span>${esc(n)}</span></button>`).join('')}${L.kqlHistory.length ? `<div class="snt-sgrp">${ic('chev', 'sm')}<b>Historique</b></div>${L.kqlHistory.slice(0, 8).map((x, k) => `<button type="button" class="snt-stab" data-a="loadh" data-x="${k}">${ic('clock', 'sm')}<span>${esc(x.query.replace(/\s+/g, ' ').slice(0, 46))}<small>${x.at} · ${x.total} résultat(s)</small></span></button>`).join('')}` : ''}`;
  let results = '';
  if (err) results = h.banner('err', `<b>Échec de la requête.</b> ${esc(err)}`);
  else if (!res) results = `<div class="snt-empty-st">${ic('search', 'big')}<p>Exécute une requête pour afficher les résultats.</p><small>Raccourci : Maj+Entrée</small></div>`;
  else {
    const fq = norm(V.d.rf || '');
    const rows = res.rows.map((r, k) => Object.assign({ id: String(k) }, r)).filter(r => !fq || norm(Object.values(r).join(' ')).includes(fq));
    const head = `<div class="snt-reshead">${h.tabs([['res', 'Résultats'], ['chart', 'Graphique']], rtab, 'tab', 'ahr:')}<span class="snt-mut">${nf(res.total)} élément${res.total > 1 ? 's' : ''} · ${res.elapsedMs} ms</span><span class="snt-grow"></span>${h.search('rf', V.d.rf, 'Rechercher dans les résultats')}${h.btn('Exporter', 'noop', { icon: 'download' })}</div>`;
    if (rtab === 'chart') {
      const num = res.cols.find(c => res.rows.length && res.rows.every(r => typeof r[c] === 'number'));
      const lbl = res.cols.find(c => c !== num);
      results = head + (num && lbl ? `<div class="snt-pad">${h.bars(res.rows.slice(0, 40).map(r => ({ label: String(r[lbl]), short: String(r[lbl]).replace(/^\d{4}-\d\d-\d\dT/, '').replace(/:00Z$/, ''), val: r[num] })), { w: 760, h: 210, aria: 'Graphique des résultats' })}<p class="snt-mut snt-tiny">Histogramme : <b>${esc(num)}</b> par <b>${esc(lbl)}</b>.</p></div>` : h.banner('info', 'Pour tracer un graphique, la requête doit produire une colonne numérique (par exemple <code>summarize count() by …</code>).'));
    } else {
      results = head + h.table({ rows: rows.slice(0, 100), expand: 'exp', expanded: V.ui.exp, wcls: 'snt-restbl', empty: 'Aucun résultat trouvé pour cette requête.',
        detail: r => `<dl class="snt-kv tight">${res.cols.map(c => `<dt>${esc(c)}</dt><dd>${esc(r[c] == null ? '' : r[c])}</dd>`).join('')}</dl>`,
        cols: res.cols.map(c => ({ t: esc(c), r: r => `<span class="snt-cell">${esc(r[c] == null ? '' : r[c])}</span>` })) });
    }
  }
  return {
    title: 'Repérage avancé', cls: 'ah', sub: `Requêtes KQL sur l'espace de travail <b>${AZ.ws}</b> : tables Microsoft Sentinel et fonctions d'analyse.`,
    body: `<div class="snt-ah">
      <aside class="snt-ahside">${h.tabs([['schema', 'Schéma'], ['funcs', 'Fonctions'], ['queries', 'Requêtes']], side, 'tab', 'ahs:')}<div class="snt-ahlist" data-scroll="ahlist">${sideBody}</div></aside>
      <section class="snt-ahmain">
        <div class="snt-qtabs"><span class="on">${ic('search', 'sm')}Nouvelle requête 1</span><button type="button" class="snt-ib sm" data-a="noop" aria-label="Nouvel onglet de requête">${ic('plus', 'sm')}</button></div>
        <div class="snt-ahbar">${h.btn('Exécuter la requête', 'runkql', { pri: true, icon: 'play' })}${h.sel('ahtime', V.d.ahtime || '24h', [['24h', 'Plage de temps : 24 heures'], ['1h', 'Plage de temps : 1 heure'], ['7d', 'Plage de temps : 7 jours'], ['30d', 'Plage de temps : 30 jours']], { aria: 'Plage de temps' })}<span class="snt-grow"></span>${h.btn('Enregistrer', 'noop', { icon: 'save' })}${h.btn('Partager le lien', 'noop', { icon: 'share' })}${h.btn('Créer une règle de détection', 'kqlrule', { icon: 'analytics' })}</div>
        <div class="snt-editor"><div class="snt-gutter" aria-hidden="true">${Array.from({ length: Math.max(6, lines) }, (_, k) => `<span>${k + 1}</span>`).join('')}</div><textarea class="snt-kql" data-k="kql" spellcheck="false" aria-label="Éditeur de requête KQL" rows="${Math.max(6, lines)}">${esc(V.d.kql)}</textarea></div>
        <div class="snt-results">${results}</div>
      </section></div>`,
  };
};
A.runkql = V => {
  const L = V.L; const q = String(V.d.kql || '').trim();
  L.ui.kqlText = q; V.ui.exp = new Set(); V.d.rf = '';
  try { V.ui.kres = SM.act(L, 'kql', { query: q }); V.ui.kerr = ''; } catch (e) { V.ui.kres = null; V.ui.kerr = e.message; }
  V.ctx.changed && V.ctx.changed(); V.render();
};
A.schemaopen = (V, t) => { V.d.schemaOpen = V.d.schemaOpen === t ? '' : t; V.render(); };
A.inscol = (V, c) => { V.d.kql = String(V.d.kql || '').replace(/\s*$/, '') + (/\|\s*project\s+[^\n|]*$/.test(V.d.kql) ? ', ' + c : '\n| project ' + c); V.render(); };
A.instab = (V, t) => { V.d.kql = t + '\n| take 50'; V.render(); };
A.loadq = (V, k) => { V.d.kql = SHARED_Q[+k][1]; V.render(); };
A.loadh = (V, k) => { V.d.kql = V.L.kqlHistory[+k].query; V.render(); };
A.kqlrule = V => { startWizard(V, null, { kql: String(V.d.kql || '') }); };

// ===================================================================== Chasse (Microsoft Sentinel)
const huntRows = L => SM.HUNT_NOTEBOOKS.flatMap(nb => nb.steps.map((st, k) => {
  let n = 0; try { n = SM.kql(L, st.kql).total; } catch (e) { n = 0; }
  return { id: `${nb.id}-${k + 1}`, name: st.title.replace(/^\d+\.\s*/, ''), nb, kql: st.kql, n, src: (/^\s*(\w+)/.exec(st.kql) || [])[1] };
}));
PG.hunt = V => {
  const L = V.L; const rows = huntRows(L); const cur = rows.find(r => r.id === V.d.hsel) || null;
  const withRes = rows.filter(r => r.n > 0).length;
  return {
    title: 'Chasse', sub: 'Requêtes de chasse proactive (modèles et requêtes Aurora) classées par tactique MITRE ATT&CK.',
    cmds: h.cmd([{ t: 'Exécuter toutes les requêtes', i: 'play', a: 'refresh' }, { t: 'Nouvelle requête', i: 'plus', a: 'noop' }, '|', { t: 'Actualiser', i: 'refresh', a: 'refresh' }]),
    body: `<div class="snt-stats"><div><b>${rows.length}</b><span>Requêtes actives</span></div><div><b>${withRes}</b><span>Requêtes avec résultats</span></div><div><b>${L.kqlHistory.length}</b><span>Exécutions de session</span></div><div><b>${new Set(rows.map(r => r.nb.tactic)).size}</b><span>Tactiques couvertes</span></div></div>
      ${h.tabs([['q', 'Requêtes'], ['b', 'Signets (0)']], tabOf(V, 'hu', 'q'), 'tab', 'hu:')}
      <div class="snt-split"><div>${h.table({ rows, rowA: 'hsel', cur: cur && cur.id, cols: [
        { t: 'Requête', r: r => `<b>${esc(r.name)}</b>` }, { t: 'Fournisseur', r: () => 'Aurora SOC' }, { t: 'Source de données', r: r => h.mono(r.src) },
        { t: 'Résultats', r: r => r.n ? `<b>${r.n}</b>` : '<span class="snt-mut">0</span>' }, { t: 'Tactiques', r: r => esc(tacticName(r.nb.tactic)) }, { t: 'Techniques', r: r => h.mono(r.nb.technique) },
      ] })}</div>
      <aside class="snt-detail">${cur ? `<h3>${esc(cur.name)}</h3><p class="snt-mut">${esc(cur.nb.summary)}</p>${h.kv([['Résultats', cur.n], ['Tactique', esc(tacticName(cur.nb.tactic))], ['Technique', h.mono(cur.nb.technique)], ['Cahier', esc(cur.nb.title)]])}<h4 class="snt-h4">Requête</h4><pre class="snt-code">${esc(cur.kql)}</pre><div class="snt-btnrow">${h.btn('Exécuter la requête', 'huntrun', { pri: true, icon: 'play', x: cur.id })}${h.btn('Afficher les résultats', 'huntopen', { x: cur.id, icon: 'ext' })}</div>` : `<p class="snt-mut snt-pad">Sélectionne une requête pour afficher ses détails.</p>`}</aside></div>`,
  };
};
A.hsel = (V, id) => { V.d.hsel = id; V.render(); };
A.huntrun = (V, id) => { const r = huntRows(V.L).find(x => x.id === id); if (!r) return; const res = V.act('kql', { query: r.kql }); if (res) V.toast('Requête exécutée', `${esc(r.name)} : ${res.total} résultat(s).`, 'ok'); V.render(); };
A.huntopen = (V, id) => { const r = huntRows(V.L).find(x => x.id === id); if (!r) return; V.d.kql = r.kql.replace(/ \| /g, '\n| '); A.runkql(V); V.go('search'); };

// ===================================================================== Analytique (règles) + assistant
const TEMPLATES = [
  { name: 'Kerberoasting RC4 (4769)', desc: 'Demandes de tickets de service Kerberos chiffrées en RC4-HMAC (0x17), signature du Kerberoasting.', sev: 'Élevée', tactic: 'TA0006', technique: 'T1558.003', kql: 'SecurityEvent\n| where EventID == 4769 and TicketEncryption == "0x17"', sigma: 'title: Kerberoasting RC4-HMAC (EventID 4769)\nlogsource:\n  product: windows\n  service: security\ndetection:\n  selection:\n    EventID: 4769\n    TicketEncryption: \'0x17\'\n  condition: selection\nlevel: high' },
  { name: 'PowerShell EncodedCommand (Sysmon 1)', desc: 'Lancement de PowerShell avec une commande encodée en Base64, fréquent après une macro Office.', sev: 'Élevée', tactic: 'TA0002', technique: 'T1059.001', kql: 'Sysmon\n| where EventID == 1 and CommandLine contains "EncodedCommand"', sigma: 'title: PowerShell EncodedCommand via Sysmon\nlogsource:\n  product: windows\n  category: process_creation\ndetection:\n  selection:\n    CommandLine|contains: EncodedCommand\n  condition: selection\nlevel: high' },
  { name: 'Connexion Entra ID à haut risque', desc: 'Connexion réussie évaluée à haut risque par Microsoft Entra ID Protection.', sev: 'Moyenne', tactic: 'TA0001', technique: 'T1078.004', kql: 'SigninLogs\n| where RiskLevel == "high" and Outcome == "success"', sigma: 'title: Connexion Entra ID a haut risque\nlogsource:\n  product: azure\n  service: signinlogs\ndetection:\n  selection:\n    RiskLevel: high\n  condition: selection\nlevel: medium' },
  { name: 'Effacement du journal Security (1102)', desc: 'Le journal de sécurité Windows a été effacé : tentative de masquer des traces.', sev: 'Élevée', tactic: 'TA0005', technique: 'T1070.001', kql: 'SecurityEvent\n| where EventID == 1102', sigma: 'title: Effacement du journal de securite Windows (1102)\nlogsource:\n  product: windows\n  service: security\ndetection:\n  selection:\n    EventID: 1102\n  condition: selection\nlevel: high' },
];
const SEV_OPTS = [['Élevée', 'Élevée'], ['Moyenne', 'Moyenne'], ['Faible', 'Faible'], ['Informative', 'Informative']];
PG.rules = V => {
  const L = V.L; const tab = tabOf(V, 'an', 'active');
  const cnt = s => L.rules.filter(r => r.enabled && r.severity === s).length;
  let body;
  if (tab === 'active') {
    const q = norm(V.d.rq || '');
    const rows = L.rules.filter(r => !q || norm(r.name + ' ' + r.id + ' ' + r.technique).includes(q));
    const sel = selOf(V, 'rules', rows);
    body = `<div class="snt-filters">${h.search('rq', V.d.rq, 'Rechercher par nom ou technique')}</div>${h.table({ sel, rowA: 'rpanel', cur: V.ui.panel && V.ui.panel.kind === 'rule' ? V.ui.panel.arg : null, rows, cols: [
      { t: 'Gravité', r: r => h.sev(r.severity) },
      { t: 'Nom', r: r => `<span class="snt-link">${esc(r.name)}</span>` },
      { t: 'Type de règle', r: () => 'Planifiée' },
      { t: 'État', r: r => r.enabled ? h.st('ok', 'Activé') : h.st('off', 'Désactivé') },
      { t: 'Tactiques', r: r => esc(tacticName(r.tactic)) },
      { t: 'Techniques', r: r => h.mono(r.technique) },
      { t: 'Sources de données', r: r => h.mono(ruleSources(r)) },
      { t: 'Alertes (24 h)', r: r => r.enabled ? `<b>${r.hits}</b>` : '<span class="snt-mut">—</span>' },
      { t: 'Faux positifs', r: r => `<span class="${r.fpRate > 30 ? 'snt-red' : ''}">${r.fpRate} %</span>` },
    ] })}`;
  } else {
    body = h.table({ rows: TEMPLATES.map((t, k) => Object.assign({ id: String(k) }, t)), cols: [
      { t: 'Gravité', r: t => h.sev(t.sev) }, { t: 'Nom', r: t => `<b>${esc(t.name)}</b><div class="snt-mut snt-tiny">${esc(t.desc)}</div>` }, { t: 'Type de règle', r: () => 'Planifiée' },
      { t: 'Sources de données', r: t => h.mono(/^\s*(\w+)/.exec(t.kql)[1]) }, { t: 'Tactiques', r: t => esc(tacticName(t.tactic)) },
      { t: 'Utilisée', r: t => L.rules.some(r => r.kql.replace(/\s+/g, ' ') === t.kql.replace(/\s+/g, ' ')) ? h.st('ok', 'En cours d\'utilisation') : '' },
      { t: '', r: t => h.btn('Créer une règle', 'tplrule', { x: t.id }) },
    ] });
  }
  return {
    title: 'Analytique', sub: 'Règles d\'analyse planifiées : une requête KQL exécutée à intervalle régulier qui génère des alertes et des incidents.',
    cmds: h.cmd([{ t: 'Créer', i: 'plus', a: 'createmenu', menu: true }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }, '|', { t: 'Activer', i: 'play', a: 'rulesbulk', x: 'on', dis: tab !== 'active' || !(V.ui.sel.rules && V.ui.sel.rules.size) }, { t: 'Désactiver', i: 'block', a: 'rulesbulk', x: 'off', dis: tab !== 'active' || !(V.ui.sel.rules && V.ui.sel.rules.size) }, '|', { t: 'Importer', i: 'upload', a: 'noop' }, { t: 'Exporter', i: 'download', a: 'noop' }]),
    body: `<div class="snt-stats"><div><b>${L.rules.filter(r => r.enabled).length}</b><span>Règles actives</span></div><div class="hi"><b>${cnt('Élevée')}</b><span>Élevée</span></div><div class="me"><b>${cnt('Moyenne')}</b><span>Moyenne</span></div><div class="lo"><b>${cnt('Faible')}</b><span>Faible</span></div><div><b>${cnt('Informative')}</b><span>Informative</span></div></div>
      ${h.tabs([['active', 'Règles actives'], ['tpl', 'Modèles de règle']], tab, 'tab', 'an:')}${body}`,
    menu: V.ui.menu === 'create' ? `<div class="snt-dropdown" role="menu"><button type="button" role="menuitem" data-a="newrule">${ic('clock')}<span><b>Règle de requête planifiée</b><small>Requête KQL exécutée à intervalle régulier</small></span></button><button type="button" role="menuitem" data-a="noop">${ic('automation')}<span><b>Règle de requête NRT</b><small>Quasi temps réel, exécutée chaque minute</small></span></button></div>` : '',
  };
};
A.createmenu = V => { V.ui.menu = V.ui.menu === 'create' ? null : 'create'; V.render(); };
A.newrule = V => { V.ui.menu = null; startWizard(V, null, {}); };
A.tplrule = (V, k) => { const t = TEMPLATES[+k]; startWizard(V, null, { name: t.name, desc: t.desc, sev: t.sev, tactic: t.tactic, technique: t.technique, kql: t.kql }); };
A.rulesbulk = (V, on) => { for (const id of [...(V.ui.sel.rules || [])]) V.act('rule.update', { id, enabled: on === 'on' }); V.ui.sel.rules = new Set(); V.toast(on === 'on' ? 'Règles activées' : 'Règles désactivées', '', 'ok'); V.render(); };
A.rpanel = (V, id) => V.open('rule', id);
PN.rule = (V, id) => {
  const r = V.L.rules.find(x => x.id === id); if (!r) return null;
  return {
    pre: `${h.sev(r.severity)} ${r.enabled ? h.st('ok', 'Activé') : h.st('off', 'Désactivé')}`, title: esc(r.name), plain: r.name, wide: true,
    cmds: h.cmd([{ t: 'Modifier', i: 'edit', a: 'editrule', x: r.id }, { t: r.enabled ? 'Désactiver' : 'Activer', i: r.enabled ? 'block' : 'play', a: 'toggrule', x: r.id }, { t: 'Dupliquer', i: 'copy', a: 'noop' }]),
    body: `${h.kv([['ID de règle', h.mono(r.armName || r.id)], ['Type de règle', 'Planifiée'], ['Tactiques', esc(tacticName(r.tactic))], ['Techniques', `${h.mono(r.technique)} ${esc((SM.TECHNIQUES[r.technique] || {}).name || '')}`], ['Fréquence', 'Toutes les heures, sur les données de la dernière heure'], ['Seuil d\'alerte', 'Nombre de résultats supérieur à 0'], ['Alertes (24 h)', r.hits], ['Taux de faux positifs', `${r.fpRate} %`], ['Exclusions', r.exclusions.map(x => `<span class="snt-tag">${esc(x)}</span>`).join('')]])}
      ${r.fpRate > 30 ? h.banner('warn', 'Règle bruyante : affine la requête (exclusion ciblée d\'un compte ou d\'une IP) plutôt que de la désactiver.') : ''}
      <h4 class="snt-h4">Requête de la règle</h4><pre class="snt-code">${esc(r.kql)}</pre>`,
  };
};
A.toggrule = (V, id) => { const r = V.L.rules.find(x => x.id === id); if (!r) return; V.act('rule.update', { id, enabled: !r.enabled }, [r.enabled ? 'Règle désactivée' : 'Règle activée', esc(r.name)]); V.render(); };
A.editrule = (V, id) => { const r = V.L.rules.find(x => x.id === id); if (!r) return; startWizard(V, id, { name: r.name, desc: '', sev: r.severity, tactic: r.tactic, technique: r.technique, kql: r.kql.replace(/ \| /g, '\n| '), enabled: r.enabled }); };
function startWizard(V, editId, o) {
  V.dset('wz', Object.assign({ step: 'gen', edit: editId || '', name: '', desc: '', sev: 'Moyenne', tactic: 'TA0006', technique: 'T1558.003', enabled: true, kql: '', freq: 1, frequ: 'h', per: 1, peru: 'h', op: 'gt', thr: 0, grp: 'all', supp: false, inc: true, igrp: false, test: null }, o));
  V.go('rule/' + (editId ? 'edit' : 'new'));
}
const WZ_STEPS = [['gen', 'Général'], ['logic', 'Définir la logique de la règle'], ['inc', 'Paramètres d\'incident'], ['auto', 'Réponse automatisée'], ['review', 'Vérifier et créer']];
const wzErrors = (V, d) => {
  const e = [];
  if (!String(d.name || '').trim()) e.push(['gen', 'Le nom de la règle est obligatoire.']);
  if (!String(d.kql || '').trim()) e.push(['logic', 'La requête de la règle est obligatoire.']);
  else { try { SM.kql(V.L, d.kql); } catch (err) { e.push(['logic', 'Requête non valide : ' + err.message]); } }
  return e;
};
PG.rule = V => {
  const d = V.d.wz; if (!d) { return { title: 'Assistant de règle', body: h.banner('info', 'Ouvre l\'assistant depuis Analytique > Créer.') }; }
  const step = d.step; const errs = wzErrors(V, d);
  const TECHS = Object.keys(SM.TECHNIQUES).filter(t => SM.TECHNIQUES[t].tactic === d.tactic);
  let body = '';
  if (step === 'gen') {
    body = `<p class="snt-mut">Crée une règle d'analyse qui s'exécute sur tes données pour détecter les menaces.</p><h3 class="snt-h3">Détails de la règle d'analyse</h3>
      ${h.field('Nom', h.inp('wz.name', d.name, { ph: 'Ex. Kerberoasting RC4-HMAC (4769)' }), { req: true })}
      ${h.field('Description', h.area('wz.desc', d.desc, { rows: 3 }))}
      ${h.field('Gravité', h.sel('wz.sev', d.sev, SEV_OPTS))}
      ${h.field('MITRE ATT&CK', h.sel('wz.tactic', d.tactic, Object.keys(SM.MITRE).map(k => [k, `${SM.MITRE[k].fr} (${k})`])) + h.sel('wz.technique', TECHS.includes(d.technique) ? d.technique : TECHS[0] || '', TECHS.map(t => [t, `${t} – ${SM.TECHNIQUES[t].name}`])), { cls: 'two' })}
      ${h.field('État', h.seg('wz.enabled', String(d.enabled), [['true', 'Activé'], ['false', 'Désactivé']]))}`;
  } else if (step === 'logic') {
    const t = d.test;
    body = `<div class="snt-wzlogic"><div><h3 class="snt-h3">Requête de la règle</h3><p class="snt-mut">Toute modification des données renvoyées par la requête affecte les alertes. Aurora ajoute ses exclusions directement dans la requête.</p>
      <div class="snt-editor small"><textarea class="snt-kql" data-k="wz.kql" spellcheck="false" rows="7" aria-label="Requête de la règle">${esc(d.kql)}</textarea></div>
      ${h.link('Afficher les résultats de la requête', null, { a: 'wztest' })}
      <h3 class="snt-h3">Mappage d'entités</h3><p class="snt-mut">Compte → <code>User</code> · Hôte → <code>Host</code> · IP → <code>SourceIP</code></p>
      <h3 class="snt-h3">Planification de requête</h3>
      ${h.field('Exécuter la requête toutes les', h.inp('wz.freq', d.freq, { num: true, cls: 'short' }) + h.sel('wz.frequ', d.frequ, [['m', 'Minutes'], ['h', 'Heures'], ['d', 'Jours']]), { cls: 'two' })}
      ${h.field('Rechercher les données à partir des dernières', h.inp('wz.per', d.per, { num: true, cls: 'short' }) + h.sel('wz.peru', d.peru, [['m', 'Minutes'], ['h', 'Heures'], ['d', 'Jours']]), { cls: 'two' })}
      <h3 class="snt-h3">Seuil d'alerte</h3>${h.field('Générer une alerte quand le nombre de résultats de la requête', h.sel('wz.op', d.op, [['gt', 'Est supérieur à'], ['lt', 'Est inférieur à'], ['eq', 'Est égal à']]) + h.inp('wz.thr', d.thr, { num: true, cls: 'short' }), { cls: 'two' })}
      <h3 class="snt-h3">Regroupement d'événements</h3>${h.rad('wz.grp', d.grp, [['all', 'Regrouper tous les événements dans une seule alerte'], ['each', 'Déclencher une alerte pour chaque événement']])}
      <h3 class="snt-h3">Suppression</h3>${h.field('Arrêter l\'exécution de la requête après la génération de l\'alerte', h.tgl('wz.supp', d.supp, { on: 'Activé', off: 'Désactivé' }))}
      </div><aside class="snt-wzsim">${h.card('Simulation des résultats', (t ? (t.err ? h.banner('err', esc(t.err)) : `<div class="snt-big">${t.n}</div><p class="snt-mut">résultat(s) sur la période testée : la règle ${t.n > 0 ? 'aurait généré une alerte' : 'n\'aurait rien généré'}.</p>`) : `<p class="snt-mut">Estime le nombre d'alertes que la règle aurait générées sur les données actuelles.</p>`) + h.btn('Tester avec les données actuelles', 'wztest', { icon: 'play' }))}</aside></div>`;
  } else if (step === 'inc') {
    body = `<h3 class="snt-h3">Paramètres d'incident</h3>${h.field('Créer des incidents à partir des alertes déclenchées par cette règle d\'analyse', h.tgl('wz.inc', d.inc))}
      <h3 class="snt-h3">Regroupement d'alertes</h3>${h.field('Regrouper les alertes associées, déclenchées par cette règle d\'analyse, dans des incidents', h.tgl('wz.igrp', d.igrp))}
      ${h.banner('info', 'Chez Aurora, les alertes sont d\'abord triées dans la file <b>Alertes</b> ; l\'analyste les rattache à un incident (« Lier à un incident »).')}`;
  } else if (step === 'auto') {
    body = `<h3 class="snt-h3">Règles d'automatisation</h3><p class="snt-mut">Les règles d'automatisation s'exécutent quand un incident est créé ou mis à jour.</p>
      ${h.table({ rows: [{ id: 'ar1', n: 'Attribuer les incidents élevés à l\'astreinte', t: 'Quand un incident est créé', a: 'Attribuer le propriétaire', s: true }, { id: 'ar2', n: 'Enrichissement TI automatique', t: 'Quand un incident est créé', a: 'Exécuter le playbook pb-enrichissement-ti', s: false }], cols: [{ t: 'Ordre', r: r => r.id === 'ar1' ? 1 : 2 }, { t: 'Nom de la règle d\'automatisation', r: r => esc(r.n) }, { t: 'Déclencheur', r: r => esc(r.t) }, { t: 'Action', r: r => esc(r.a) }, { t: 'État', r: r => r.s ? h.st('ok', 'Activé') : h.st('off', 'Désactivé') }] })}
      ${h.btn('Ajouter', 'noop', { icon: 'plus' })}`;
  } else {
    body = `${errs.length ? h.banner('err', `<b>La validation a échoué.</b> ${errs.map(e => esc(e[1])).join(' ')}`) : h.banner('ok', '<b>Validation réussie.</b>')}
      <h3 class="snt-h3">Analytique · Règle de requête planifiée</h3>${h.kv([['Nom', esc(d.name)], ['Description', esc(d.desc)], ['Gravité', h.sev(d.sev)], ['Tactiques et techniques', `${esc(tacticName(d.tactic))} · ${h.mono(d.technique)}`], ['État', d.enabled ? 'Activé' : 'Désactivé'], ['Requête de la règle', `<pre class="snt-code">${esc(d.kql)}</pre>`], ['Fréquence d\'exécution', `${d.freq} ${({ m: 'minute(s)', h: 'heure(s)', d: 'jour(s)' })[d.frequ]}`], ['Période de recherche', `${d.per} ${({ m: 'minute(s)', h: 'heure(s)', d: 'jour(s)' })[d.peru]}`], ['Seuil d\'alerte', `${({ gt: 'Est supérieur à', lt: 'Est inférieur à', eq: 'Est égal à' })[d.op]} ${d.thr}`], ['Créer des incidents', d.inc ? 'Activé' : 'Désactivé']])}`;
  }
  const idx = WZ_STEPS.findIndex(s => s[0] === step);
  const nxt = WZ_STEPS[idx + 1], prv = WZ_STEPS[idx - 1];
  return {
    crumbs: [['Analytique', 'rules'], [d.edit ? 'Modifier la règle' : 'Assistant de règle d\'analyse']], title: d.edit ? `Assistant de règle d'analyse – Modifier une règle existante` : 'Assistant de règle d\'analyse – Créer une règle planifiée', cls: 'wz',
    body: `<div class="snt-wzsteps" role="tablist">${WZ_STEPS.map(([k, t], i) => `<button type="button" role="tab" class="${k === step ? 'on' : ''} ${errs.some(e => e[0] === k) && step === 'review' ? 'bad' : ''}" data-a="wzstep" data-x="${k}" aria-selected="${k === step}"><span class="n">${i + 1}</span>${t}</button>`).join('')}</div>
      <div class="snt-wzbody">${body}</div>
      <footer class="snt-wzfoot">${prv ? h.btn('Précédent', 'wzstep', { x: prv[0] }) : ''}${nxt ? h.btn(`Suivant : ${nxt[1]}`, 'wzstep', { x: nxt[0], pri: true }) : h.btn('Enregistrer', 'wzsave', { pri: true, dis: errs.length > 0 })}${h.btn('Annuler', null, { go: 'rules' })}</footer>`,
  };
};
A.wzstep = (V, k) => { V.d.wz.step = k; V.render(); };
A['change:wz'] = (V, k, v) => { if (k === 'wz.enabled') V.d.wz.enabled = v === true || v === 'true'; if (k === 'wz.tactic') { const t = Object.keys(SM.TECHNIQUES).find(x => SM.TECHNIQUES[x].tactic === v); V.d.wz.technique = t || ''; } };
A.wztest = V => { const d = V.d.wz; try { d.test = { n: SM.kql(V.L, d.kql).total }; } catch (e) { d.test = { err: e.message }; } V.render(); };
A.wzsave = V => {
  const d = V.d.wz; if (wzErrors(V, d).length) return;
  const kql = String(d.kql).split('\n').map(s => s.trim()).filter(Boolean).join(' ');
  if (d.edit) {
    const r = V.act('rule.update', { id: d.edit, kql, name: d.name, severity: d.sev, enabled: d.enabled, tactic: d.tactic, technique: d.technique });
    if (!r) return; V.toast('Règle d\'analyse mise à jour', `${esc(r.name)} · ${r.hits} alerte(s) sur la dernière période · bruit ${r.fpRate} %`, 'ok');
  } else {
    const r = V.act('rule.create', { name: d.name, kql, severity: d.sev, tactic: d.tactic, technique: d.technique, enabled: d.enabled });
    if (!r) return; V.toast('Règle d\'analyse créée', `${esc(r.name)} (${r.id}) · ${r.hits} résultat(s) sur la dernière période`, 'ok');
  }
  V.d.wz = null; V.go('rules');
};

// ===================================================================== Connecteurs de données
const lastLog = (L, s) => { const ev = L.events.filter(e => e._table === s.table).pop(); return s.status === 'ok' && ev ? fdt(ev.timestamp) : s.status === 'ok' ? fdt(SM.util.fmtISO(L.now)) : '—'; };
PG.sources = V => {
  const L = V.L; const ok = L.sources.filter(s => s.status === 'ok').length;
  return {
    title: 'Connecteurs de données', sub: 'Connecteurs installés depuis le Hub de contenu. Chaque connecteur alimente une table de l\'espace de travail.',
    cmds: h.cmd([{ t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Hub de contenu', i: 'content', go: 'guide' }]),
    body: `<div class="snt-stats"><div><b>${L.sources.length}</b><span>Connecteurs</span></div><div class="ok"><b>${ok}</b><span>Connectés</span></div><div class="${ok < L.sources.length ? 'hi' : ''}"><b>${L.sources.length - ok}</b><span>Déconnectés / en erreur</span></div><div><b>${SM.calcRetentionStats(L).totalGbDay} Go</b><span>Ingérés par jour</span></div></div>
      ${!L.collector.forwardingOk ? h.banner('err', '<b>Syslog via AMA :</b> aucune donnée reçue de <code>log01</code> depuis 09:00 UTC. rsyslog tente un envoi UDP 514 en clair, refusé par le point de collecte (TLS 6514 exigé).') : ''}
      ${h.table({ rowA: 'srcpanel', cur: V.ui.panel && V.ui.panel.kind === 'src' ? V.ui.panel.arg : null, rows: L.sources, cols: [
        { t: 'Nom du connecteur', r: s => `<span class="snt-namecell">${ic('connector', 'c-blue')}<span class="snt-link">${esc(SM.SRC_META[s.id].connector)}</span></span>` },
        { t: 'État', r: s => s.status === 'ok' ? h.st('ok', 'Connecté') : h.st('err', 'Déconnecté') },
        { t: 'Fournisseur', r: s => esc(SM.SRC_META[s.id].vendor) },
        { t: 'Dernier journal reçu', r: s => lastLog(L, s) },
        { t: 'Types de données', r: s => h.mono(SM.SRC_META[s.id].table) },
        { t: 'Normalisation', r: s => s.ecs ? h.st('ok', 'ECS') : h.st('warn', 'Brut') },
        { t: 'Transformation', r: s => s.noisyFilter ? h.st('ok', 'Filtrage du bruit') : (SM.SRC_META[s.id].dcr ? '<span class="snt-mut">Aucune</span>' : '<span class="snt-mut">—</span>') },
      ] })}`,
  };
};
A.srcpanel = (V, id) => V.open('src', id);
PN.src = (V, id) => {
  const L = V.L; const s = L.sources.find(x => x.id === id); if (!s) return null; const m = SM.SRC_META[id];
  const diag = id === 'src-linux' ? SM.collectorDiagnostics(L) : null;
  const evs = L.events.filter(e => e._table === s.table); const b = new Map();
  for (const e of evs) { const k = fmtHM(Math.floor(e._ts / SM.util.H) * SM.util.H).slice(0, 2) + ' h'; b.set(k, (b.get(k) || 0) + 1); }
  const canFilter = !!m.dcr && id !== 'src-ad' && id !== 'src-sysmon';
  return {
    pre: s.status === 'ok' ? h.st('ok', 'Connecté') : h.st('err', 'Déconnecté'), title: esc(m.connector), plain: m.connector, wide: true,
    cmds: h.cmd([{ t: 'Ouvrir la page du connecteur', i: 'ext', a: 'noop' }, { t: 'Interroger la table', i: 'hunt', a: 'srcquery', x: id }]),
    body: `${h.kv([['Fournisseur', esc(m.vendor)], ['Source Aurora', esc(s.name)], ['Table', h.mono(m.table) + (m.fn ? ` · fonction ${h.mono(m.fn)}` : '')], ['Transport', esc(s.protocol)], ['Règle de collecte (DCR)', m.dcr ? h.mono(m.dcr) : '—'], ['Dernier journal reçu', lastLog(L, s)], ['Débit', `${nf(s.eps)} événements/s · ${s.gbDay} Go/jour`]])}
      ${diag ? h.card('Redirecteur log01', `${h.kv([['rsyslog', diag.services.rsyslog === 'active' ? h.st('ok', 'active') : h.st('err', diag.services.rsyslog)], ['Transfert TLS', diag.tls.enabled ? `${h.st('ok', diag.tls.cipher)} · port ${diag.tls.port}` : h.st('err', 'aucun (UDP 514 en clair)')], ['File d\'attente', `${nf(diag.queue.queuedEvents)} événement(s) en attente · ${diag.queue.usedDiskMb} Mo`], ['NTP', diag.ntp.synced ? h.st('ok', `${diag.ntp.server} · décalage ${diag.ntp.offsetMs} ms`) : h.st('err', `non synchronisé (+${(diag.ntp.offsetMs / 1000).toFixed(1)} s)`)]])}<p class="snt-mut snt-tiny">Le diagnostic se corrige au terminal de <code>log01</code> (rsyslog, chrony).</p>`, { icon: 'server' }) : ''}
      ${h.card('Données reçues', h.bars([...b.entries()].map(([k, v]) => ({ label: k, short: k, val: s.status === 'ok' || k < '09' ? v : 0 })), { w: 520, h: 120, aria: 'Données reçues par heure' }), { icon: 'chart' })}
      ${h.card('Normalisation (analyseur ECS)', `<p class="snt-mut">Un analyseur est une fonction KQL de l'espace de travail qui renomme les champs du fournisseur vers le schéma commun (<code>source.ip</code>, <code>user.name</code>, <code>event.outcome</code>…). La fonction <code>AllEvents</code> n'inclut que les sources normalisées.</p><p>${s.ecs ? h.st('ok', 'Analyseur déployé') : h.st('warn', 'Aucun analyseur : champs bruts du fournisseur')}</p>${h.btn(s.ecs ? 'Retirer l\'analyseur' : 'Déployer l\'analyseur ECS', 'srcecs', { x: id, pri: !s.ecs })}`, { icon: 'code' })}
      ${canFilter ? h.card(`Transformation à l'ingestion (${esc(m.dcr)})`, `<p class="snt-mut">Une transformation KQL dans la règle de collecte écarte les événements sans valeur (sondes de santé, multicast, CDN) avant leur facturation.</p><pre class="snt-code">${esc(s.noisyFilter ? (id === 'src-proxy' ? 'source\n| where Url !has "/healthz" and Category != "cdn"' : 'source\n| where DestinationPort != 5353 and Activity !has "healthcheck"') : 'source')}</pre>${h.field('Filtrer le bruit (environ -42 % de volume)', h.tgl('srcflt.' + id, s.noisyFilter))}`, { icon: 'filter' }) : ''}`,
  };
};
A.srcquery = (V, id) => { const m = SM.SRC_META[id]; V.d.kql = `${m.fn || m.table}\n| take 50`; A.runkql(V); V.go('search'); };
A.srcecs = (V, id) => { const s = V.L.sources.find(x => x.id === id); if (!s) return; V.act('source.update', { id, ecs: !s.ecs }, [s.ecs ? 'Analyseur ECS déployé' : 'Analyseur retiré', esc(SM.SRC_META[id].connector)]); V.render(); };
A['change:srcflt'] = (V, k, v) => { const id = k.split('.')[1]; V.act('source.update', { id, noisyFilter: !!v }, [v ? 'Transformation enregistrée' : 'Transformation retirée', `${esc(SM.SRC_META[id].dcr)} : ${v ? 'filtrage du bruit actif' : 'tout est ingéré'}`]); };

// ===================================================================== Tables (rétention et coûts)
const tableRows = L => { const by = {}; for (const s of L.sources) { const t = SM.SRC_META[s.id].table; (by[t] = by[t] || []).push(s); } const st = SM.calcRetentionStats(L); return Object.keys(by).map(t => { const srcs = by[t]; const det = st.details.filter(x => srcs.some(s => s.id === x.id)); return { id: t, srcs, hot: srcs[0].hotDays, tot: srcs[0].coldDays, gb: det.reduce((a, x) => a + x.effGbDay, 0), cost: det.reduce((a, x) => a + x.cost, 0), ok: det.every(x => x.compliant), custom: /_CL$/.test(t) }; }); };
PG.retention = V => {
  const L = V.L; const st = SM.calcRetentionStats(L); const rows = tableRows(L);
  return {
    title: 'Tables', sub: `Rétention des tables de l'espace de travail <b>${AZ.ws}</b> : interactive (requêtes rapides, la plus chère) puis longue durée jusqu'à la rétention totale.`,
    cmds: h.cmd([{ t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Gérer la table', i: 'edit', a: 'tblsel', dis: !V.d.tsel }]),
    body: `<div class="snt-stats"><div class="${st.monthlyCost > st.budgetMax ? 'hi' : 'ok'}"><b>${nf(st.monthlyCost)} €</b><span>Coût mensuel estimé (plafond ${nf(st.budgetMax)} €)</span></div><div class="${st.nis2Ok ? 'ok' : 'hi'}"><b>${st.nis2Ok ? 'Conforme' : 'Non conforme'}</b><span>NIS2 : 30 j interactifs, 365 j au total</span></div><div><b>${st.totalGbDay} Go</b><span>Ingestion par jour</span></div><div><b>${rows.length}</b><span>Tables</span></div></div>
      ${h.table({ rowA: 'tblpanel', cur: V.d.tsel, rows, cols: [
        { t: 'Nom de la table', r: r => `<span class="snt-namecell">${ic('table', 'c-blue')}<span class="snt-link">${esc(r.id)}</span></span>` },
        { t: 'Type', r: r => r.custom ? 'Personnalisée' : 'Microsoft' },
        { t: 'Plan', r: () => 'Analytique' },
        { t: 'Rétention interactive', r: r => `${r.hot} jours` },
        { t: 'Rétention totale', r: r => `${r.tot} jours` },
        { t: 'Ingestion / jour', r: r => `${Math.round(r.gb * 10) / 10} Go` },
        { t: 'Coût estimé / mois', r: r => `${nf(Math.round(r.cost))} €` },
        { t: 'NIS2', r: r => r.ok ? h.st('ok', 'OK') : h.st('err', 'À corriger') },
      ] })}
      <p class="snt-mut snt-tiny">Modèle de coût Aurora (tarif négocié) : ingestion ${String(st.price.ingest).replace('.', ',')} €/Go, rétention interactive ${String(st.price.interactive).replace('.', ',')} €/Go/mois, rétention longue ${String(st.price.archive).replace('.', ',')} €/Go/mois. Le filtrage du bruit se règle dans les transformations des <b>Connecteurs de données</b>.</p>`,
  };
};
A.tblpanel = (V, t) => { V.d.tsel = t; const r = tableRows(V.L).find(x => x.id === t); V.dset('tb', { t, hot: r.hot, tot: r.tot }); V.open('tbl', t); };
A.tblsel = V => { if (V.d.tsel) A.tblpanel(V, V.d.tsel); };
PN.tbl = (V, t) => {
  const d = V.d.tb || {}; const opts = n => n.map(x => [x, `${x} jours`]);
  const ok = +d.hot >= 30 && +d.tot >= 365;
  return {
    title: `Gérer la table`, sub: esc(t),
    body: `${h.field('Rétention interactive', h.sel('tb.hot', d.hot, opts([30, 60, 90, 120, 180, 270, 365, 730]), { num: true }), { help: 'Période pendant laquelle les données restent interrogeables rapidement (règles d\'analyse, repérage avancé).' })}
      ${h.field('Rétention totale', h.sel('tb.tot', Math.max(d.tot, d.hot), opts([90, 180, 270, 365, 730, 1095, 2556, 4383]).filter(x => x[0] >= d.hot), { num: true }), { help: 'Au-delà de la rétention interactive, les données passent en rétention longue (moins chère, restauration ou travail de recherche nécessaire).' })}
      ${ok ? h.banner('ok', 'Réglage conforme à la politique NIS2 d\'Aurora.') : h.banner('warn', 'La politique Aurora exige au moins 30 jours interactifs et 365 jours de rétention totale.')}`,
    foot: h.btn('Enregistrer', 'tblok', { pri: true }) + h.btn('Annuler', 'closepanel'),
  };
};
A.tblok = V => { const d = V.d.tb; const r = tableRows(V.L).find(x => x.id === d.t); if (!r) return; const hot = +d.hot, tot = Math.max(+d.tot, hot); for (const s of r.srcs) V.act('source.update', { id: s.id, hotDays: hot, warmDays: hot, coldDays: tot }); V.closePanel(); V.toast('Table mise à jour', `${esc(d.t)} : ${hot} j interactifs, ${tot} j au total.`, 'ok'); };

// ===================================================================== Automatisation
PG.automation = V => {
  const L = V.L; const tab = tabOf(V, 'au', 'pb');
  const runs = id => L.playbookLog.filter(p => p.playbookId === id).length;
  const body = tab === 'rules' ? h.table({ rows: [{ id: 1, n: 'Attribuer les incidents élevés à l\'astreinte', t: 'Quand un incident est créé', c: 'Gravité égale à Élevée', a: 'Attribuer le propriétaire : adm-quentin', s: true }, { id: 2, n: 'Enrichissement TI automatique', t: 'Quand un incident est créé', c: '—', a: 'Exécuter le playbook pb-enrichissement-ti', s: false }], cols: [{ t: 'Ordre', r: r => r.id }, { t: 'Nom de la règle d\'automatisation', r: r => `<b>${esc(r.n)}</b>` }, { t: 'Déclencheur', r: r => esc(r.t) }, { t: 'Conditions', r: r => esc(r.c) }, { t: 'Actions', r: r => esc(r.a) }, { t: 'État', r: r => r.s ? h.st('ok', 'Activé') : h.st('off', 'Désactivé') }] })
    : tab === 'pb' ? h.table({ rowA: 'pbpanel', rows: L.playbooks, cols: [{ t: 'Nom', r: p => `<span class="snt-link">${esc(PB_LA[p.id])}</span><div class="snt-mut snt-tiny">${esc(p.name)}</div>` }, { t: 'État', r: () => h.st('ok', 'Activé') }, { t: 'Type de déclencheur', r: () => 'Incident Microsoft Sentinel' }, { t: 'Mode', r: p => esc((SM.PLAYBOOK_SPECS[p.id] || {}).mode || '') }, { t: 'Groupe de ressources', r: () => h.mono(AZ.rg) }, { t: 'Exécutions', r: p => runs(p.id) }] })
      : L.playbookLog.length ? h.table({ rows: L.playbookLog.map((p, k) => Object.assign({ id: k }, p)), cols: [{ t: 'Heure (UTC)', r: p => esc(p.at) }, { t: 'Playbook', r: p => `<b>${esc(PB_LA[p.playbookId])}</b>` }, { t: 'Incident', r: p => p.incidentId ? h.link(esc(p.incidentId), 'incident/' + p.incidentId) : '—' }, { t: 'Cible', r: p => h.mono(p.target) }, { t: 'État', r: () => h.st('ok', 'Réussite') }] }) : '<p class="snt-mut snt-pad">Aucune exécution pour l\'instant.</p>';
  return {
    title: 'Automatisation', sub: 'Règles d\'automatisation et playbooks (Logic Apps) qui orchestrent la réponse : enrichissement, révocation, blocage, isolement.',
    cmds: h.cmd([{ t: 'Créer', i: 'plus', a: 'noop', menu: true }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]),
    body: `<div class="snt-stats"><div><b>2</b><span>Règles d'automatisation</span></div><div><b>${L.playbooks.length}</b><span>Playbooks actifs</span></div><div><b>${L.playbookLog.length}</b><span>Exécutions</span></div></div>
      ${h.tabs([['rules', 'Règles d\'automatisation'], ['pb', 'Playbooks actifs'], ['runs', 'Historique des exécutions']], tab, 'tab', 'au:')}${body}`,
  };
};
A.pbpanel = (V, id) => V.open('pb', id);
PN.pb = (V, id) => {
  const p = V.L.playbooks.find(x => x.id === id); if (!p) return null; const sp = SM.PLAYBOOK_SPECS[id] || {};
  return { title: esc(PB_LA[id]), sub: esc(p.name), body: `${h.kv([['Description', esc(p.desc)], ['Déclencheur', 'Incident Microsoft Sentinel'], ['Mode', esc(sp.mode)], ['Durée cible', `${sp.slaSec} s`], ['Ressource', h.mono(`/subscriptions/${AZ.subId.slice(0, 8)}…/workflows/${PB_LA[id]}`)]])}<h4 class="snt-h4">Étapes du flux</h4><ol class="snt-steps">${(sp.steps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>${h.banner('info', 'Un playbook se lance depuis un incident (« Exécuter le playbook ») ou par une règle d\'automatisation.')}` };
};

// ===================================================================== Watchlists
const WATCHLISTS = [
  { id: 'ComptesDeService', n: 'Comptes de service Aurora', key: 'Compte', src: 'Aurora SOC', items: [['svc-backup', 'Sauvegarde Veeam (tâches nocturnes)'], ['svc-centreon', 'Sonde de supervision Centreon (mon01)'], ['svc-sql', 'Moteur SQL (SPN Kerberos)']] },
  { id: 'ActifsCritiques', n: 'Actifs critiques (Tier 0/1)', key: 'Hote', src: 'Aurora SOC', items: [['SRV-AD01', 'Contrôleur de domaine (Tier 0)'], ['SRV-FICHIERS01', 'Serveur de fichiers (Tier 1)'], ['fw01', 'Pare-feu périmétrique (Tier 0)'], ['bastion', 'Bastion SSH (Tier 0)']] },
  { id: 'IocAurora', n: 'Indicateurs de compromission', key: 'Indicateur', src: 'Renseignement sur les menaces', items: Object.keys(SM.THREAT_INTEL).map(k => [k, SM.THREAT_INTEL[k].tags.join(', ')]) },
];
PG.watchlists = V => ({
  title: 'Watchlists', sub: 'Listes de référence utilisables dans les requêtes avec <code>_GetWatchlist(\'Alias\')</code> : comptes de service, actifs critiques, indicateurs.',
  cmds: h.cmd([{ t: 'Nouveau', i: 'plus', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]),
  body: h.table({ rowA: 'wlpanel', rows: WATCHLISTS, cols: [{ t: 'Nom', r: w => `<span class="snt-link">${esc(w.n)}</span>` }, { t: 'Alias', r: w => h.mono(w.id) }, { t: 'Source', r: w => esc(w.src) }, { t: 'Éléments', r: w => w.items.length }, { t: 'Clé de recherche', r: w => h.mono(w.key) }, { t: 'Dernière mise à jour', r: () => '12/11/2026' }] }),
});
A.wlpanel = (V, id) => V.open('wl', id);
PN.wl = (V, id) => { const w = WATCHLISTS.find(x => x.id === id); return w && { title: esc(w.n), sub: `Alias ${esc(w.id)}`, wide: true, body: `${h.table({ rows: w.items.map(([k, v]) => ({ id: k, k, v })), cols: [{ t: w.key, r: r => h.mono(r.k) }, { t: 'Description', r: r => esc(r.v) }] })}<h4 class="snt-h4">Utilisation dans une requête</h4><pre class="snt-code">let exclus = _GetWatchlist('${esc(w.id)}') | project SearchKey;\nSecurityEvent\n| where User !in (exclus)</pre>` }; };

// ===================================================================== Comportement des entités (UEBA)
PG.ueba = V => {
  const L = V.L; const q = norm(V.d.uq || '');
  const rows = L.ueba.filter(u => !q || norm(u.entity + ' ' + u.dept).includes(q)).slice().sort((a, b) => b.score - a.score).map(u => Object.assign({ id: u.entity }, u));
  const top = rows.filter(u => u.score >= 60);
  return {
    title: 'Comportement des entités', sub: 'Analyse du comportement des utilisateurs et des appareils (UEBA) : anomalies par rapport à leur activité habituelle et score de priorité d\'investigation.',
    body: `<div class="snt-filters">${h.search('uq', V.d.uq, 'Rechercher un utilisateur ou un appareil')}</div>
      <div class="snt-grid3">${(top.length ? top : rows.slice(0, 3)).slice(0, 3).map(u => h.card(`${ic(u.kind === 'host' ? 'device' : 'user')} ${esc(u.entity)}`, `<div class="snt-score ${u.score >= 80 ? 'hi' : u.score >= 50 ? 'me' : 'lo'}"><b>${u.score}</b><span>/ 100 · priorité d'investigation</span></div><ul class="snt-mini">${u.signals.map(s => `<li>${h.st(u.score >= 60 ? 'warn' : 'info', '')}<span>${esc(s)}</span></li>`).join('')}</ul>`, { right: h.link('Détails', null, { a: 'uebapanel', x: u.entity }) })).join('')}</div>
      ${h.table({ rowA: 'uebapanel', rows, cols: [{ t: 'Entité', r: u => `${ic(u.kind === 'host' ? 'device' : 'user')} <span class="snt-link">${esc(u.entity)}</span>` }, { t: 'Type', r: u => u.kind === 'host' ? 'Appareil' : 'Compte' }, { t: 'Service', r: u => esc(u.dept) }, { t: 'Score de priorité', r: u => `<span class="snt-meter"><i style="width:${u.score}%" class="${u.score >= 80 ? 'hi' : u.score >= 50 ? 'me' : 'lo'}"></i></span> <b>${u.score}</b>` }, { t: 'Anomalies', r: u => u.signals.length }] })}`,
  };
};
A.uebapanel = (V, id) => V.open('ueba', id);
PN.ueba = (V, id) => {
  const u = V.L.ueba.find(x => x.entity === id); if (!u) return null; const usr = SM.USERS[id], hst = SM.HOSTS[id];
  return { pre: `<span class="snt-score inline ${u.score >= 80 ? 'hi' : u.score >= 50 ? 'me' : 'lo'}"><b>${u.score}</b>/100</span>`, title: esc(id), plain: id, wide: true,
    cmds: h.cmd([{ t: 'Rechercher l\'entité', i: 'hunt', a: 'pivot', x: id }]),
    body: `${h.kv(usr ? [['Nom complet', esc(usr.display)], ['UPN', h.mono(usr.upn)], ['Service', esc(usr.dept)], ['Rôle', esc(usr.role)]] : hst ? [['FQDN', h.mono(hst.fqdn)], ['Adresse IP', h.mono(hst.ip)], ['Système', esc(hst.os)], ['Rôle', esc(hst.role)], ['Niveau', `Tier ${hst.tier}`]] : [['Service', esc(u.dept)]])}<h4 class="snt-h4">Anomalies et observations</h4><ul class="snt-tl">${u.signals.map(s => `<li><span>${u.score >= 60 ? 'Anomalie' : 'Info'}</span>${esc(s)}</li>`).join('')}</ul>` };
};

// ===================================================================== MITRE ATT&CK
PG.graph = V => {
  const L = V.L; const act = L.rules.filter(r => r.enabled);
  const hunt = SM.HUNT_NOTEBOOKS;
  const cols = Object.keys(SM.MITRE).map(t => ({ t, techs: Object.keys(SM.TECHNIQUES).filter(x => SM.TECHNIQUES[x].tactic === t) }));
  return {
    title: 'MITRE ATT&CK', sub: 'Couverture de la matrice par les règles d\'analyse actives et les requêtes de chasse de l\'espace de travail.',
    body: `<div class="snt-legend">${h.st('ok', 'Règle active')} ${h.st('info', 'Requête de chasse uniquement')} <span class="snt-mut">Gris : aucune couverture</span></div>
      <div class="snt-matrix" style="--n:${cols.length}">${cols.map(c => `<div class="snt-mcol"><div class="snt-mh">${esc(SM.MITRE[c.t].fr)}<small>${c.t}</small></div>${c.techs.map(x => { const nr = act.filter(r => r.technique === x).length; const nh = hunt.filter(n => n.technique === x).length; return `<div class="snt-mcell ${nr ? 'r' : nh ? 'h' : ''}" title="${nr} règle(s) active(s), ${nh} cahier(s) de chasse"><b>${x}</b><span>${esc(SM.TECHNIQUES[x].name)}</span>${nr ? `<i>${nr}</i>` : ''}</div>`; }).join('') || '<div class="snt-mcell none">—</div>'}</div>`).join('')}</div>
      <p class="snt-mut snt-tiny">${new Set(act.map(r => r.technique)).size} technique(s) couverte(s) par ${act.length} règle(s) active(s).</p>`,
  };
};

// ===================================================================== Classeurs
const WB = [['soc', 'Efficacité des opérations de sécurité', 'Incidents, délais de détection et de traitement, classification.'], ['rules', 'Analytique : efficacité des règles', 'Volume d\'alertes et taux de faux positifs par règle.'], ['ingest', 'Utilisation des données', 'Volume ingéré par table et par heure, coût estimé.']];
PG.soc = V => {
  const L = V.L; const cur = V.d.wb || 'soc'; const m = SM.socMetrics(L); let view = '';
  if (cur === 'soc') {
    const st = ['new', 'investigating', 'contained', 'closed'].map(s => ({ label: s, short: ({ new: 'Nouveau', investigating: 'Actif', contained: 'Contenu', closed: 'Résolu' })[s], val: L.incidents.filter(i => i.status === s).length }));
    view = `<div class="snt-stats"><div><b>${L.incidents.length}</b><span>Incidents</span></div><div><b>${m.mttd} min</b><span>Délai moyen de détection (objectif ${L.mttdTargetMin} min)</span></div><div><b>${m.closedIncCount}</b><span>Contenus ou résolus</span></div><div><b>${m.fpCount}</b><span>Alertes faux positifs</span></div></div><div class="snt-grid2">${h.card('Incidents par état', h.bars(st, { w: 460, h: 150 }))}${h.card('Alertes par gravité', h.donut(['Élevée', 'Moyenne', 'Faible'].map((s, k) => ({ t: s, v: L.alerts.filter(a => a.severity === s).length, c: ['#d13438', '#ca5010', '#c19c00'][k] })), L.alerts.length, 'alertes'))}</div>`;
  } else if (cur === 'rules') {
    view = h.card('Alertes et bruit par règle', h.table({ rows: L.rules, cols: [{ t: 'Règle', r: r => esc(r.name) }, { t: 'Gravité', r: r => h.sev(r.severity) }, { t: 'Alertes (24 h)', r: r => r.hits }, { t: 'Faux positifs', r: r => `<span class="snt-meter"><i style="width:${r.fpRate}%" class="${r.fpRate > 30 ? 'hi' : 'lo'}"></i></span> ${r.fpRate} %` }, { t: 'État', r: r => r.enabled ? h.st('ok', 'Activé') : h.st('off', 'Désactivé') }] }));
  } else {
    const st = SM.calcRetentionStats(L);
    view = `<div class="snt-grid2">${h.card('Volume ingéré par source (Go/jour)', h.bars(st.details.map(x => ({ label: x.name, short: SM.SRC_META[x.id].table.replace('CommonSecurityLog', 'CSL'), val: Math.round(x.effGbDay) })), { w: 460, h: 170 }))}${h.card('Coût estimé par source (€/mois)', h.bars(st.details.map(x => ({ label: x.name, short: SM.SRC_META[x.id].table.replace('CommonSecurityLog', 'CSL'), val: Math.round(x.cost) })), { w: 460, h: 170 }))}</div>`;
  }
  return {
    title: 'Classeurs', sub: 'Tableaux de bord interactifs construits sur les données de l\'espace de travail.',
    cmds: h.cmd([{ t: 'Ajouter un classeur', i: 'plus', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]),
    body: `${h.tabs([['mine', 'Mes classeurs'], ['tpl', 'Modèles']], 'mine', 'noop')}<div class="snt-wb"><aside>${WB.map(([k, t, d]) => `<button type="button" class="snt-wbi ${cur === k ? 'on' : ''}" data-a="wbsel" data-x="${k}">${ic('workbook', 'c-blue')}<span><b>${t}</b><small>${d}</small></span></button>`).join('')}</aside><section><h2 class="snt-h3">${WB.find(w => w[0] === cur)[1]}</h2>${view}</section></div>`,
  };
};
A.wbsel = (V, k) => { V.d.wb = k; V.render(); };

// ===================================================================== Hub de contenu
const SOLUTIONS = [['Windows Security Events', 'Microsoft', '3.0.8', 'Connecteur, 12 règles, 6 classeurs'], ['Syslog', 'Microsoft', '3.0.6', 'Connecteur, 7 règles, 1 classeur'], ['Microsoft Entra ID', 'Microsoft', '3.3.1', 'Connecteur, 64 règles, 3 classeurs'], ['Palo Alto PAN-OS (CEF)', 'Palo Alto Networks', '3.1.2', 'Connecteur, analyseurs ASIM, 4 règles'], ['Squid Proxy', 'Communauté', '3.0.1', 'Connecteur, analyseur, 2 classeurs'], ['Amazon Web Services', 'Microsoft', '3.0.4', 'Connecteur, 51 règles, 2 classeurs'], ['Microsoft Sentinel UEBA essentials', 'Microsoft', '3.0.0', 'Requêtes de chasse, classeur'], ['SOC Handbook', 'Communauté', '3.0.3', 'Classeurs, playbooks']];
PG.guide = V => ({
  title: 'Hub de contenu', sub: 'Solutions empaquetées (connecteurs, analyseurs, règles, classeurs, playbooks) installées dans l\'espace de travail.',
  cmds: h.cmd([{ t: 'Actualiser', i: 'refresh', a: 'refresh' }, { t: 'Installer/Mettre à jour', i: 'download', a: 'noop' }]),
  body: `<div class="snt-stats"><div><b>${SOLUTIONS.length}</b><span>Solutions installées</span></div><div><b>0</b><span>Mises à jour disponibles</span></div></div>${h.table({ rows: SOLUTIONS.map(s => ({ id: s[0], s })), cols: [{ t: 'Nom du contenu', r: r => `<span class="snt-namecell">${ic('content', 'c-blue')}<b>${esc(r.s[0])}</b></span>` }, { t: 'État', r: () => h.st('ok', 'Installé') }, { t: 'Fournisseur', r: r => esc(r.s[1]) }, { t: 'Version', r: r => h.mono(r.s[2]) }, { t: 'Contenu', r: r => esc(r.s[3]) }] })}`,
});

// ===================================================================== Référentiels (detection-as-code)
PG.dac = V => {
  const L = V.L; const suite = SM.runSigmaSuite(L); const tpl = TEMPLATES[+(V.d.sg || 0)];
  return {
    title: 'Référentiels', sub: 'Déploiement continu du contenu Microsoft Sentinel depuis un dépôt Git : les règles Sigma sont converties en KQL puis déployées.',
    cmds: h.cmd([{ t: 'Ajouter', i: 'plus', a: 'noop' }, { t: 'Actualiser', i: 'refresh', a: 'refresh' }]),
    body: `${h.table({ rows: [{ id: 1 }], cols: [{ t: 'Nom', r: () => '<b>aurora-detections</b>' }, { t: 'Type de source', r: () => 'GitHub' }, { t: 'Référentiel', r: () => h.mono('aurora-sport/aurora-detections') }, { t: 'Branche', r: () => h.mono('main') }, { t: 'Types de contenu', r: () => 'Règles d\'analyse, Playbooks, Analyseurs' }, { t: 'Dernier déploiement', r: () => h.st('ok', 'Réussi · 14/11/2026 18:02') }] })}
      <div class="snt-grid2">${h.card('Conversion Sigma → KQL (pipeline CI)', `${h.sel('sg', V.d.sg || 0, TEMPLATES.map((t, k) => [k, t.name]), { num: true, aria: 'Règle Sigma' })}<div class="snt-duo"><div><small>Sigma (YAML)</small><pre class="snt-code">${esc(tpl.sigma)}</pre></div><div><small>KQL généré</small><pre class="snt-code">${esc(tpl.kql)}</pre></div></div><p class="snt-mut snt-tiny">Étape de CI : <code>sigma convert -t kusto -p microsoft_xdr regles/*.yml</code> (pySigma), puis tests sur un jeu d'événements et déploiement.</p>`, { icon: 'repo' })}
      ${h.card('Tests de la dernière exécution', h.table({ rows: suite, cols: [{ t: 'Règle', r: s => esc(s.name) }, { t: 'Précision', r: s => `${s.precision} %` }, { t: 'Rappel', r: s => `${s.recall} %` }, { t: 'Verdict', r: s => s.verdict === 'pass' ? h.st('ok', 'Réussi') : s.verdict === 'noisy' ? h.st('warn', 'Bruyante') : s.verdict === 'disabled' ? h.st('off', 'Désactivée') : h.st('err', 'Échec') }] }), { icon: 'check' })}</div>`,
  };
};

// ===================================================================== Paramètres
PG.audit = V => {
  const L = V.L; const tab = tabOf(V, 'st', 'ws'); const m = SM.socMetrics(L);
  const body = tab === 'ws' ? h.card('Espace de travail', h.kv([['Nom', h.mono(AZ.ws)], ['ID de l\'espace de travail', h.mono(AZ.wsId)], ['Abonnement', `${esc(AZ.sub)} (${h.mono(AZ.subId)})`], ['Groupe de ressources', h.mono(AZ.rg)], ['Région', 'France Centre']]) + `<p class="snt-mut snt-tiny">L'ID de l'espace de travail est le <code>customerId</code> attendu par <code>az monitor log-analytics query -w</code>.</p>`, { icon: 'settings' })
    : tab === 'ueba' ? h.card('Analyse du comportement des entités', `<p>${h.st('ok', 'Activé')}</p>${h.kv([['Annuaire synchronisé', 'Microsoft Entra ID + Active Directory (aurora.local)'], ['Sources de données', 'SigninLogs, SecurityEvent, AuditLogs']])}`, { icon: 'entity' })
      : `${h.card('Intégrité et audit', `<p>${h.st('ok', 'Activé')} · table <code>SentinelHealth</code></p>${h.table({ rows: L.sources, cols: [{ t: 'Connecteur', r: s => esc(SM.SRC_META[s.id].connector) }, { t: 'Dernier état', r: s => s.status === 'ok' ? h.st('ok', 'Réussite') : h.st('err', 'Échec') }, { t: 'Détail', r: s => s.status === 'ok' ? `${nf(s.eps)} événements/s` : esc(s.protocol) }] })}`, { icon: 'check' })}${h.card('Contrôles Aurora', `<ul class="snt-checks">${m.nis2Checks.map(c => `<li>${c.ok ? h.st('ok', '') : h.st('warn', '')}<span>${esc(c.label)}</span></li>`).join('')}</ul>`, { icon: 'info' })}`;
  return { title: 'Paramètres', sub: 'Paramètres Microsoft Sentinel de l\'espace de travail.', body: `${h.tabs([['ws', 'Espace de travail'], ['ueba', 'Comportement des entités'], ['health', 'Intégrité et audit']], tab, 'tab', 'st:')}${body}` };
};

SM.mountSIEM = mountSIEM;
})(typeof window !== 'undefined' ? window : globalThis);

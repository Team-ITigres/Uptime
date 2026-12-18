/* Uptime · AWS 2 — Console de gestion AWS simulée, multicomptes (style Cloudscape, localisée en français, sans logo officiel).
   Même cadre et mêmes composants que la console du cours AWS 1 : barre de navigation unifiée (services, recherche, CloudShell,
   notifications, région, menu du compte avec ID de compte et identité assumée), barre des favoris, volet de navigation par service,
   fil d'Ariane, tableaux (sélection, filtre, tri, pagination, bouton Actions), assistants en étapes, pages de détail à onglets.
   Services : Organizations, Control Tower (évaluation), IAM Identity Center, IAM, CloudTrail, GuardDuty, KMS, S3, EC2
   (instances, groupes de sécurité, modèles, équilibreurs de charge, groupes cibles, Auto Scaling), Aurora and RDS, Route 53.
   Toutes les actions passent par X.call avec l'identité de la session console (L.con) : IAM et SCP s'appliquent comme en CLI.
   Ce fichier : cadre et composants communs (icônes, composants, services, navigation, URL, montage, actions communes,
   accueil). Pages des services : console-identite.js puis console-services.js. */
(function (G) {
'use strict';
const X = G.AWS2; const Q = X.q;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = n => String(n).padStart(2, '0');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const loc = t => new Date(t + 3600000); // heure de Paris (UTC+01:00 en décembre), indépendante du fuseau du navigateur
const fdt = t => { if (!t) return '–'; const d = loc(t); return `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} (UTC+01:00)`; };
const ago = (L, t) => { if (!t) return 'Jamais'; const s = (L.clock - t) / 1000; if (s < 90) return 'Maintenant'; if (s < 3600) return `Il y a ${Math.round(s / 60)} minutes`; if (s < 86400) return `Il y a ${Math.round(s / 3600)} heures`; return `Il y a ${Math.round(s / 86400)} jours`; };
const days = (L, t) => t ? Math.max(0, Math.floor((L.clock - t) / X.util.D)) : null;
const acctFmt = a => String(a).replace(/(\d{4})(\d{4})(\d{4})/, '$1-$2-$3');
const nameOf = (L, id) => (L.accts[id] || { name: id }).name;
const REG = 'eu-west-3';

// ===================================================================== icônes (traits fins, 16 px, dessinées pour Uptime)
const IC = {
  grid: '<rect x="2" y="2" width="4" height="4" rx=".6"/><rect x="10" y="2" width="4" height="4" rx=".6"/><rect x="2" y="10" width="4" height="4" rx=".6"/><rect x="10" y="10" width="4" height="4" rx=".6"/>',
  search: '<circle cx="7" cy="7" r="4.6"/><path d="M10.5 10.5 14 14"/>', caret: '<path d="m4 6 4 4 4-4"/>', caretr: '<path d="m6 4 4 4-4 4"/>', close: '<path d="m3.5 3.5 9 9M12.5 3.5l-9 9"/>',
  ok: '<circle cx="8" cy="8" r="6.2"/><path d="m5.2 8.2 1.9 1.9 3.8-4"/>', err: '<circle cx="8" cy="8" r="6.2"/><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4"/>', warn: '<path d="M8 1.8 14.6 13.6H1.4z"/><path d="M8 6v3.6M8 11.6v.2"/>', info: '<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4M8 4.8v.2"/>', stop: '<circle cx="8" cy="8" r="6.2"/><path d="M5.6 8h4.8"/>', pend: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.4 1.6"/>',
  shell: '<rect x="1.6" y="2.6" width="12.8" height="10.8" rx="1.4"/><path d="m4.4 6.4 2 1.8-2 1.8M8 10.4h3.4"/>', bell: '<path d="M4 11.5V7.2a4 4 0 0 1 8 0v4.3l1.2 1.2H2.8z"/><path d="M6.6 14.2a1.5 1.5 0 0 0 2.8 0"/>', help: '<circle cx="8" cy="8" r="6.2"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.4"/><circle cx="8" cy="11.6" r=".3"/>', gear: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M3.5 12.5l1.1-1.1M11.4 4.6l1.1-1.1"/>',
  star: '<path d="m8 1.8 1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>', menu: '<path d="M2 4h12M2 8h12M2 12h12"/>', ext: '<path d="M9 2.5h4.5V7M13.5 2.5 7 9M11.5 9.5v4h-9v-9h4"/>', copy: '<rect x="5" y="5" width="8.5" height="8.5" rx="1"/><path d="M3 10.5H2.5v-8h8V3"/>', max: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>', min: '<path d="M2.5 9.5h4v4M13.5 6.5h-4v-4"/>',
  folder: '<path d="M1.8 4.2h4.4l1.4 1.6h6.6v7.4H1.8z"/>', acct: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.6"/><path d="M5.2 6h5.6M5.2 8.5h5.6M5.2 11h3"/>', root: '<circle cx="8" cy="4" r="2"/><path d="M8 6v3M4 12.5a2 2 0 1 0 0 .1M12 12.5a2 2 0 1 0 0 .1M8 9 4 10.5M8 9l4 1.5"/>',
  user: '<circle cx="8" cy="5.4" r="2.8"/><path d="M2.6 14c.6-2.9 2.8-4.3 5.4-4.3s4.8 1.4 5.4 4.3"/>', key: '<circle cx="5" cy="10.5" r="2.8"/><path d="m7 8.5 5.5-5.5M10.5 5l1.6 1.6M9 6.5l1.2 1.2"/>', shield: '<path d="M8 1.8 13.5 4v4c0 3.2-2.3 5.4-5.5 6.4C4.8 13.4 2.5 11.2 2.5 8V4z"/>',
  plus: '<path d="M8 3v10M3 8h10"/>', refresh: '<path d="M13.2 7.5A5.3 5.3 0 1 1 11.6 4"/><path d="M13 1.8V5H9.8"/>', move: '<path d="M2 8h12M10.5 4.5 14 8l-3.5 3.5"/>', tree: '<path d="M3 3v10M3 6h4M3 11h4"/><rect x="8" y="4.5" width="5" height="3" rx=".6"/><rect x="8" y="9.5" width="5" height="3" rx=".6"/>',
};
const ic = (n, cls = '') => `<svg class="aw2-ic ${cls}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${IC[n] || IC.info}</svg>`;

// ===================================================================== composants (Cloudscape, mêmes classes qu'AWS 1 avec le préfixe aw2-)
const h = {
  btn: (t, o = {}) => `<button type="button" class="aw2-btn ${o.primary ? 'pri' : ''} ${o.link ? 'lnk' : ''} ${o.icon && !t ? 'ico' : ''} ${o.cls || ''}" ${o.act ? `data-act="${o.act}"` : ''} ${o.go ? `data-go="${esc(o.go)}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.disabled ? 'disabled' : ''} ${o.label ? `aria-label="${esc(o.label)}"` : ''}>${o.icon ? ic(o.icon) : ''}${t ? `<span>${t}</span>` : ''}${o.caret ? ic('caret', 'sm') : ''}${o.ext ? ic('ext', 'sm') : ''}</button>`,
  link: (t, go, ext) => `<a class="aw2-a" ${go ? `data-go="${esc(go)}"` : ''} tabindex="0" role="link">${t}${ext ? ' ' + ic('ext', 'sm') : ''}</a>`,
  info: x => `<a class="aw2-info" data-act="info" data-x="${esc(x || '')}" tabindex="0" role="button">Info</a>`,
  header: (t, o = {}) => `<div class="aw2-hd"><div class="aw2-hd-l"><h1>${t}${o.counter != null ? ` <span class="aw2-cnt">(${o.counter})</span>` : ''}${o.info ? ' ' + h.info(o.info) : ''}</h1>${o.desc ? `<p class="aw2-hdd">${o.desc}</p>` : ''}</div>${o.actions ? `<div class="aw2-hd-a">${o.actions}</div>` : ''}</div>`,
  box: (t, body, o = {}) => `<section class="aw2-box ${o.cls || ''}">${t ? `<div class="aw2-boxh"><div><h2>${t}${o.counter != null ? ` <span class="aw2-cnt">(${o.counter})</span>` : ''}${o.info ? ' ' + h.info(o.info) : ''}</h2>${o.desc ? `<p class="aw2-boxd">${o.desc}</p>` : ''}</div>${o.actions ? `<div class="aw2-boxa">${o.actions}</div>` : ''}</div>` : ''}<div class="aw2-boxb ${o.flush ? 'flush' : ''}">${body}</div>${o.foot ? `<div class="aw2-boxf">${o.foot}</div>` : ''}</section>`,
  kv: cols => `<div class="aw2-kv" style="--n:${cols.length}">${cols.map(c => `<div class="aw2-kvc">${c.map(([k, v]) => `<div class="aw2-kvi"><div class="aw2-kvk">${k}</div><div class="aw2-kvv">${v == null || v === '' ? '–' : v}</div></div>`).join('')}</div>`).join('')}</div>`,
  st: (kind, t) => `<span class="aw2-st ${kind}">${ic({ ok: 'ok', err: 'err', warn: 'warn', info: 'info', pend: 'pend', stop: 'stop', off: 'stop' }[kind] || 'info')}<span>${t}</span></span>`,
  alert: (kind, body, title, o = {}) => `<div class="aw2-alert ${kind}" role="${kind === 'err' ? 'alert' : 'status'}">${ic({ ok: 'ok', err: 'err', warn: 'warn', info: 'info' }[kind] || 'info')}<div class="aw2-alertb">${title ? `<b>${title}</b>` : ''}<div>${body || ''}</div></div>${o.action ? `<div class="aw2-alerta">${o.action}</div>` : ''}</div>`,
  copy: t => `<span class="aw2-copy"><button type="button" class="aw2-cpb" data-act="copy" data-x="${esc(t)}" aria-label="Copier">${ic('copy', 'sm')}</button><span>${esc(t)}</span></span>`,
  field: (label, ctl, o = {}) => `<div class="aw2-field ${o.cls || ''}"><label class="aw2-lbl">${label}${o.opt ? ' <i>- facultatif</i>' : ''}${o.info ? ' ' + h.info(o.info) : ''}</label>${o.desc ? `<div class="aw2-fdesc">${o.desc}</div>` : ''}<div class="aw2-ctl">${ctl}</div>${o.err ? `<div class="aw2-ferr">${ic('err', 'sm')}${o.err}</div>` : ''}${o.hint ? `<div class="aw2-fhint">${o.hint}</div>` : ''}</div>`,
  input: (k, v, o = {}) => `<input class="aw2-in ${o.mono ? 'mono' : ''} ${o.err ? 'bad' : ''}" data-k="${k}" value="${esc(v == null ? '' : v)}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} type="${o.type || 'text'}" ${o.rr ? 'data-rr="1"' : ''} ${o.rc ? 'data-rc="1"' : ''} ${o.list ? `list="${o.list}"` : ''} ${o.disabled ? 'disabled' : ''} autocomplete="off" spellcheck="false" ${o.label ? `aria-label="${esc(o.label)}"` : ''}>`,
  select: (k, v, opts, o = {}) => `<span class="aw2-sel"><select class="aw2-in" data-k="${k}" ${o.rr !== false ? 'data-rr="1"' : ''} ${o.disabled ? 'disabled' : ''} ${o.label ? `aria-label="${esc(o.label)}"` : ''}>${o.ph ? `<option value="" ${!v ? 'selected' : ''} disabled>${esc(o.ph)}</option>` : ''}${opts.map(op => { const [val, lab] = Array.isArray(op) ? op : [op, op]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>${ic('caret', 'sm')}</span>`,
  radios: (k, v, opts, o = {}) => `<div class="aw2-radios ${o.tiles ? 'tiles' : ''} ${o.row ? 'row' : ''}" role="radiogroup">${opts.map(([val, lab, desc]) => `<label class="aw2-radio ${String(val) === String(v) ? 'on' : ''}"><input type="radio" name="r-${k}" data-k="${k}" value="${esc(val)}" data-rr="1" ${String(val) === String(v) ? 'checked' : ''}><span class="aw2-rdot"></span><span><b>${lab}</b>${desc ? `<small>${desc}</small>` : ''}</span></label>`).join('')}</div>`,
  check: (k, on, lab, desc, o = {}) => `<label class="aw2-check ${o.cls || ''}"><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''} ${o.rr !== false ? 'data-rr="1"' : ''} ${o.disabled ? 'disabled' : ''}><span class="aw2-cbox">${ic('ok')}</span><span><span class="aw2-cl">${lab}</span>${desc ? `<small>${desc}</small>` : ''}</span></label>`,
  textarea: (k, v, o = {}) => `<textarea class="aw2-in aw2-ta ${o.code ? 'code' : ''}" data-k="${k}" rows="${o.rows || 6}" spellcheck="false" ${o.rr ? 'data-rr="1"' : ''} ${o.label ? `aria-label="${esc(o.label)}"` : ''}>${esc(v || '')}</textarea>`,
  tabs: (id, tabs, active) => `<div class="aw2-tabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" class="aw2-tab ${k === active ? 'on' : ''}" aria-selected="${k === active}" data-tab="${id}" data-x="${k}">${t}</button>`).join('')}</div>`,
  steps: (list, cur) => `<nav class="aw2-steps" aria-label="Étapes">${list.map((t, i) => `<div class="aw2-step ${i === cur ? 'on' : i < cur ? 'done' : ''}"><small>Étape ${i + 1}</small><b>${t}</b></div>`).join('')}</nav>`,
  wiz: (list, cur, body, foot) => `<div class="aw2-wiz">${h.steps(list, cur)}<div class="aw2-wizb">${body}<div class="aw2-wizf">${foot}</div></div></div>`,
  badge: (t, kind = '') => `<span class="aw2-badge ${kind}">${t}</span>`,
  empty: (t, d, act) => `<div class="aw2-empty"><b>${t}</b>${d ? `<p>${d}</p>` : ''}${act || ''}</div>`,
  code: t => `<pre class="aw2-code">${esc(t)}</pre>`,
  mono: t => `<code>${esc(t)}</code>`,
  // bouton à menu déroulant (« Actions », « Créer… ») : items = [[libellé, act, x, désactivé], '§' = séparateur]
  dd: (V, id, label, items, o = {}) => `<span class="aw2-ddw">${h.btn(label, { act: 'menu', x: 'dd:' + id, caret: true, primary: o.primary, disabled: o.disabled })}${V.ui.menu === 'dd:' + id ? `<div class="aw2-dd aw2-ddact" role="menu">${items.map(it => it === '§' ? '<div class="aw2-ddsep"></div>' : `<button type="button" role="menuitem" data-act="${it[1]}" ${it[2] != null ? `data-x="${esc(it[2])}"` : ''} ${it[3] ? 'disabled' : ''}>${it[0]}</button>`).join('')}</div>` : ''}</span>`,
};

// tableau : o = { id, cols:[{ t, r(row), s?(row) valeur de tri, w? }], rows, key(row), sel: 'single'|'multi'|null, filterPh, title, counter, actions, empty, desc, info, text(row), noFilter, tools, per }
function table(V, o) {
  const st = V.tbl(o.id); const q = (st.q || '').toLowerCase();
  let rows = o.rows; if (q) rows = rows.filter(r => (o.text ? o.text(r) : o.cols.map(c => String(c.r(r))).join(' ').replace(/<[^>]+>/g, ' ')).toLowerCase().includes(q));
  if (st.sort != null && o.cols[st.sort] && o.cols[st.sort].s) { const f = o.cols[st.sort].s; rows = rows.slice().sort((a, b) => String(f(a)).localeCompare(String(f(b)), 'fr', { numeric: true }) * (st.desc ? -1 : 1)); }
  const key = o.key || (r => r.id); const sel = o.sel ? (st.sel || []) : [];
  const per = o.per || 25, pages = Math.max(1, Math.ceil(rows.length / per)); const pg = Math.min(st.pg || 1, pages); const shown = rows.slice((pg - 1) * per, pg * per);
  const th = (c, i) => c.s ? `<button type="button" class="aw2-th ${st.sort === i ? 'on' : ''}" data-tsort="${o.id}" data-x="${i}" aria-label="Trier par ${esc(c.t.replace(/<[^>]+>/g, ''))}">${c.t}${ic('caret', 'sm' + (st.sort === i && !st.desc ? ' up' : ''))}</button>` : c.t;
  const head = `<tr>${o.sel ? `<th class="aw2-thsel">${o.sel === 'multi' ? `<label class="aw2-check sm"><input type="checkbox" data-tsall="${o.id}" ${shown.length && shown.every(r => sel.includes(key(r))) ? 'checked' : ''} aria-label="Tout sélectionner"><span class="aw2-cbox">${ic('ok')}</span></label>` : ''}</th>` : ''}${o.cols.map((c, i) => `<th ${c.w ? `style="width:${c.w}"` : ''}>${th(c, i)}</th>`).join('')}</tr>`;
  const body = shown.length ? shown.map(r => { const k = key(r); const on = sel.includes(k); return `<tr class="${on ? 'sel' : ''}" ${o.sel ? `data-trow="${o.id}" data-k="${esc(k)}" data-m="${o.sel === 'multi' ? 1 : 0}"` : ''}>${o.sel ? `<td class="aw2-tdsel">${o.sel === 'multi' ? `<label class="aw2-check sm"><input type="checkbox" ${on ? 'checked' : ''} tabindex="-1" aria-label="Sélectionner"><span class="aw2-cbox">${ic('ok')}</span></label>` : `<span class="aw2-rsel ${on ? 'on' : ''}" role="radio" aria-checked="${on}" tabindex="0" aria-label="Sélectionner"></span>`}</td>` : ''}${o.cols.map(c => `<td>${c.r(r)}</td>`).join('')}</tr>`; }).join('') : `<tr><td colspan="${o.cols.length + (o.sel ? 1 : 0)}" class="aw2-tdempty">${o.empty || h.empty('Aucune ressource', 'Aucune ressource à afficher.')}</td></tr>`;
  const tools = `<div class="aw2-ttools"><div class="aw2-tfilter">${ic('search', 'sm')}<input class="aw2-in" data-tq="${o.id}" value="${esc(st.q || '')}" placeholder="${esc(o.filterPh || 'Rechercher')}" aria-label="${esc(o.filterPh || 'Rechercher')}" autocomplete="off" spellcheck="false"></div>${o.tools || ''}<div class="aw2-pg"><button type="button" data-tpg="${o.id}" data-x="${pg - 1}" ${pg <= 1 ? 'disabled' : ''} aria-label="Page précédente">${ic('caret', 'sm l')}</button><span class="on">${pg}</span>${pages > 1 ? `<span>/ ${pages}</span>` : ''}<button type="button" data-tpg="${o.id}" data-x="${pg + 1}" ${pg >= pages ? 'disabled' : ''} aria-label="Page suivante">${ic('caret', 'sm r')}</button><button type="button" class="aw2-tset" data-act="noop" aria-label="Préférences">${ic('gear', 'sm')}</button></div></div>`;
  const html = `${o.noFilter ? (o.tools ? `<div class="aw2-ttools">${o.tools}</div>` : '') : tools}<div class="aw2-tw"><table class="aw2-t ${o.sel ? 'selectable' : ''}"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  return h.box(o.title || '', html, { counter: o.counter != null ? o.counter : o.title ? (sel.length && o.sel === 'multi' ? `${sel.length}/${o.rows.length}` : o.rows.length) : null, actions: o.actions, desc: o.desc, info: o.info, flush: true, cls: 'aw2-tbox' });
}
X.h = h; X.icon = ic; X.esc = esc; X.table = table;

// ===================================================================== services, navigation, URL
const SERVICES = [
  { k: 'org', n: 'AWS Organizations', d: 'Gérer de manière centralisée plusieurs comptes AWS', cat: 'Gestion et gouvernance', go: 'org', kw: 'organisation compte ou scp stratégie contrôle multicompte' },
  { k: 'ct', n: 'AWS Control Tower', d: 'Configurer et gouverner un environnement multicompte sécurisé', cat: 'Gestion et gouvernance', go: 'ct', kw: 'zone atterrissage landing zone contrôles account factory' },
  { k: 'cloudtrail', n: 'CloudTrail', d: 'Suivre l\'activité des utilisateurs et l\'utilisation des API', cat: 'Gestion et gouvernance', go: 'cloudtrail', kw: 'audit journal piste événement trail' },
  { k: 'sso', n: 'IAM Identity Center', d: 'Gérer l\'accès des employés à plusieurs comptes AWS et applications', cat: 'Sécurité, identité et conformité', go: 'sso', kw: 'sso fédération entra scim ensemble autorisations portail' },
  { k: 'iam', n: 'IAM', d: 'Gérer l\'accès aux ressources AWS', cat: 'Sécurité, identité et conformité', go: 'iam', kw: 'utilisateur rôle clé accès stratégie' },
  { k: 'guardduty', n: 'GuardDuty', d: 'Service de détection des menaces intelligent', cat: 'Sécurité, identité et conformité', go: 'guardduty', kw: 'menace résultat constat détection' },
  { k: 'kms', n: 'Key Management Service', d: 'Créer et contrôler les clés de chiffrement des données', cat: 'Sécurité, identité et conformité', go: 'kms', kw: 'chiffrement clé kms' },
  { k: 'ec2', n: 'EC2', d: 'Serveurs virtuels dans le cloud', cat: 'Calcul', go: 'ec2', kw: 'instance serveur équilibreur alb auto scaling groupe cible' },
  { k: 'rds', n: 'Aurora and RDS', d: 'Base de données relationnelle gérée', cat: 'Base de données', go: 'rds', kw: 'postgres base de données multi-az' },
  { k: 'route53', n: 'Route 53', d: 'Système de noms de domaine (DNS) évolutif', cat: 'Mise en réseau et diffusion de contenu', go: 'route53', kw: 'dns zone enregistrement basculement' },
  { k: 's3', n: 'S3', d: 'Stockage évolutif dans le cloud', cat: 'Stockage', go: 's3', kw: 'compartiment bucket objet' },
  { k: 'cs', n: 'CloudShell', d: 'Shell dans le navigateur', cat: 'Outils pour développeurs', go: '@cloudshell', kw: 'cli terminal ligne de commande' },
];
const FEATURES = [
  ['Comptes AWS', 'AWS Organizations', 'org'], ['Stratégies de contrôle des services', 'AWS Organizations', 'org/scp'], ['Services AWS', 'AWS Organizations', 'org/services'],
  ['Évaluation des prérequis', 'AWS Control Tower', 'ct/prereq'], ['Ensembles d\'autorisations', 'IAM Identity Center', 'sso/ps'], ['Source d\'identité', 'IAM Identity Center', 'sso/settings'], ['Comptes AWS (affectations)', 'IAM Identity Center', 'sso/accounts'],
  ['Utilisateurs', 'IAM', 'iam/users'], ['Rôles', 'IAM', 'iam/roles'], ['Historique des événements', 'CloudTrail', 'cloudtrail/events'], ['Pistes', 'CloudTrail', 'cloudtrail/trails'],
  ['Résultats', 'GuardDuty', 'guardduty'], ['Comptes', 'GuardDuty', 'guardduty/accounts'], ['Instances', 'EC2', 'ec2'], ['Groupes de sécurité', 'EC2', 'ec2/sg'], ['Équilibreurs de charge', 'EC2', 'ec2/lbs'], ['Groupes cibles', 'EC2', 'ec2/tg'], ['Groupes Auto Scaling', 'EC2', 'ec2/asg'],
  ['Bases de données', 'Aurora and RDS', 'rds'], ['Zones hébergées', 'Route 53', 'route53'], ['Contrôles de santé', 'Route 53', 'route53/hc'], ['Clés gérées par le client', 'Key Management Service', 'kms'],
];
const NA = t => 'na/' + t;
const NAVS = {
  org: { t: 'AWS Organizations', items: [['org', 'Comptes AWS'], ['org/invites', ' Invitations'], ['org/services', 'Services AWS'], ['org/policies', 'Stratégies'], ['org/settings', 'Paramètres'], ['§', 'Ressources connexes'], ['sso', 'IAM Identity Center'], ['ct', 'AWS Control Tower']] },
  ct: { t: 'AWS Control Tower', items: [['ct', 'Tableau de bord'], ['ct/prereq', 'Évaluation des prérequis'], ['§', 'Organisation'], [NA('Organisation (Control Tower)'), 'Organisation'], [NA('Account Factory'), 'Account Factory'], ['§', 'Bibliothèque de contrôles'], ['ct/controls', 'Tous les contrôles'], [NA('Catégories de contrôles'), 'Catégories'], ['§', 'Paramètres de la zone d\'atterrissage'], [NA('Paramètres de la zone d\'atterrissage'), 'Paramètres']] },
  sso: { t: 'IAM Identity Center', items: [['sso', 'Tableau de bord'], ['sso/users', 'Utilisateurs'], ['sso/groups', 'Groupes'], ['sso/settings', 'Paramètres'], ['§', 'Autorisations multicomptes'], ['sso/accounts', 'Comptes AWS'], ['sso/ps', 'Ensembles d\'autorisations'], ['§', 'Affectations d\'applications'], [NA('Applications'), 'Applications'], ['§', 'Consoles associées'], ['org', 'AWS Organizations ↗']] },
  iam: { t: 'Identity and Access Management (IAM)', items: [['iam', 'Tableau de bord'], ['§', 'Gestion des accès'], [NA('Groupes d\'utilisateurs'), 'Groupes d\'utilisateurs'], ['iam/users', 'Utilisateurs'], ['iam/roles', 'Rôles'], [NA('Stratégies'), 'Stratégies'], [NA('Fournisseurs d\'identité'), 'Fournisseurs d\'identité'], [NA('Paramètres du compte'), 'Paramètres du compte'], [NA('Gestion des accès racine'), 'Gestion des accès racine'], ['§', 'Rapports d\'accès'], [NA('Analyseur d\'accès'), 'Analyseur d\'accès'], [NA('Rapport sur les informations d\'identification'), 'Rapport sur les informations d\'identification'], [NA('Activité de l\'organisation'), 'Activité de l\'organisation'], ['org/scp', 'Stratégies de contrôle des services'], ['§', 'Ressources connexes'], ['sso', 'IAM Identity Center ↗'], ['org', 'AWS Organizations ↗']] },
  cloudtrail: { t: 'CloudTrail', items: [['cloudtrail', 'Tableau de bord'], ['cloudtrail/events', 'Historique des événements'], [NA('CloudTrail Insights'), 'Insights'], ['§', 'Lake'], [NA('Tableau de bord Lake'), 'Tableau de bord'], [NA('Requête'), 'Requête'], [NA('Magasins de données d\'événements'), 'Magasins de données d\'événements'], [NA('Intégrations'), 'Intégrations'], ['§', ''], ['cloudtrail/trails', 'Pistes'], [NA('Paramètres CloudTrail'), 'Paramètres']] },
  guardduty: { t: 'GuardDuty', items: [['guardduty/summary', 'Récapitulatif'], ['guardduty', 'Résultats'], [NA('Utilisation'), 'Utilisation'], ['§', 'Plans de protection'], [NA('Protection S3'), 'Protection S3'], [NA('Détection étendue des menaces'), 'Détection étendue des menaces'], [NA('Surveillance de l\'exécution'), 'Surveillance de l\'exécution'], [NA('Protection contre les programmes malveillants pour EC2'), 'Protection contre les programmes malveillants pour EC2'], [NA('Protection RDS'), 'Protection RDS'], ['§', 'Paramètres'], ['guardduty/settings', 'Paramètres'], ['guardduty/accounts', 'Comptes'], [NA('Listes'), 'Listes']] },
  kms: { t: 'Key Management Service (KMS)', items: [[NA('Clés gérées par AWS'), 'Clés gérées par AWS'], ['kms', 'Clés gérées par le client'], [NA('Magasins de clés personnalisés'), 'Magasins de clés personnalisés']] },
  ec2: { t: 'EC2', items: [['ec2/dash', 'Tableau de bord'], [NA('Vue globale EC2'), 'Vue globale EC2 ↗'], [NA('Événements'), 'Événements'], ['§', 'Instances'], ['ec2', 'Instances'], [NA('Types d\'instances'), 'Types d\'instances'], ['ec2/lt', 'Modèles de lancement'], [NA('Demandes Spot'), 'Demandes Spot'], [NA('Savings Plans'), 'Savings Plans'], [NA('Réservations de capacité'), 'Réservations de capacité'], ['§', 'Images'], [NA('AMI'), 'AMI'], ['§', 'Elastic Block Store'], [NA('Volumes'), 'Volumes'], [NA('Instantanés'), 'Instantanés'], ['§', 'Réseau et sécurité'], ['ec2/sg', 'Groupes de sécurité'], [NA('Adresses IP Elastic'), 'Adresses IP Elastic'], [NA('Paires de clés'), 'Paires de clés'], [NA('Interfaces réseau'), 'Interfaces réseau'], ['§', 'Équilibrage de charge'], ['ec2/lbs', 'Équilibreurs de charge'], ['ec2/tg', 'Groupes cibles'], [NA('Trust Stores'), 'Trust Stores'], ['§', 'Auto Scaling'], ['ec2/asg', 'Groupes Auto Scaling'], ['§', 'Paramètres'], [NA('Paramètres EC2'), 'Paramètres']] },
  rds: { t: 'Aurora and RDS', items: [[NA('Tableau de bord RDS'), 'Tableau de bord'], ['rds', 'Bases de données'], [NA('Éditeur de requêtes'), 'Éditeur de requêtes'], [NA('Performance Insights'), 'Performance Insights'], [NA('Instantanés'), 'Instantanés'], [NA('Sauvegardes automatisées'), 'Sauvegardes automatisées'], [NA('Instances réservées'), 'Instances réservées'], [NA('Proxys'), 'Proxys'], ['§', ''], [NA('Groupes de sous-réseaux'), 'Groupes de sous-réseaux'], [NA('Groupes de paramètres'), 'Groupes de paramètres'], [NA('Groupes d\'options'), 'Groupes d\'options'], ['§', ''], ['rds/events', 'Événements'], [NA('Abonnements aux événements'), 'Abonnements aux événements'], [NA('Recommandations'), 'Recommandations'], [NA('Certificats'), 'Certificats']] },
  route53: { t: 'Route 53', items: [[NA('Tableau de bord Route 53'), 'Tableau de bord'], ['route53', 'Zones hébergées'], ['route53/hc', 'Contrôles de santé'], [NA('Profils'), 'Profils'], ['§', 'IP-based routing'], [NA('Collections CIDR'), 'Collections CIDR'], ['§', 'Traffic flow'], [NA('Politiques de trafic'), 'Politiques de trafic'], ['§', 'Domaines'], [NA('Domaines enregistrés'), 'Domaines enregistrés'], [NA('Requêtes'), 'Requêtes'], ['§', 'Resolver'], [NA('Points de terminaison entrants'), 'Points de terminaison'], [NA('Règles Resolver'), 'Règles']] },
  s3: { t: 'Amazon S3', items: [['s3', 'Compartiments à usage général'], [NA('Compartiments de répertoire'), 'Compartiments de répertoire'], [NA('Compartiments de tables'), 'Compartiments de tables'], [NA('Compartiments vectoriels'), 'Compartiments vectoriels'], [NA('Points d\'accès'), 'Points d\'accès'], ['§', 'Paramètres'], [NA('Blocage de l\'accès public pour ce compte'), 'Paramètres de blocage de l\'accès public pour ce compte'], ['§', 'Storage Lens'], [NA('Tableaux de bord Storage Lens'), 'Tableaux de bord']] },
};
const GLOBAL_SVC = ['org', 'iam', 'route53', 's3'];
const NAVALIAS = { 'org/scp': 'org/policies', 'org/pt': 'org/policies', 'org/acct': 'org', 'org/add': 'org', 'sso/assign': 'sso/accounts', 'sso/source': 'sso/settings', 'cloudtrail/trail': 'cloudtrail/trails', 'ec2/lb': 'ec2/lbs', 'iam/user': 'iam/users', 'rds/db': 'rds', 'rds/modify': 'rds', 'route53/zone': 'route53', 'kms/key': 'kms' };
const svcOf = r => { const s = String(r || 'home').split('/')[0]; return NAVS[s] ? s : null; };
X.consoleUrl = (L, r) => {
  const reg = (L.ui && L.ui.region) || REG; const p = String(r || 'home').split('/'); const q = `?region=${reg}`;
  switch (p[0]) {
    case 'org': return `us-east-1.console.aws.amazon.com/organizations/v2/home/${{ invites: 'invitations', services: 'services', policies: 'policies', scp: 'policies/service-control-policy' + (p[2] && p[2] !== 'new' ? '/' + p[2] : p[2] === 'new' ? '/create' : ''), pt: 'policies/' + String(p[2] || '').toLowerCase().replace(/_/g, '-'), settings: 'settings', acct: 'accounts/' + (p[2] || ''), add: 'accounts/add' }[p[1]] || 'accounts'}`;
    case 'ct': return `${reg}.console.aws.amazon.com/controltower/home/${p[1] === 'prereq' ? 'landingzone/prerequisites' : p[1] === 'controls' ? 'controls' : 'dashboard'}${q}`;
    case 'sso': return `${reg}.console.aws.amazon.com/singlesignon/home${q}#!/${{ users: 'users', groups: 'groups', settings: 'settings', source: 'settings/identity-source/change', accounts: 'organization/accounts', assign: 'organization/accounts/assign', ps: p[2] === 'new' ? 'permissionsets/create' : p[2] ? 'permissionsets/' + p[2] : 'permissionsets' }[p[1]] || 'dashboard'}`;
    case 'iam': return `us-east-1.console.aws.amazon.com/iam/home#/${p[1] === 'user' ? 'users/details/' + p[2] + (p[3] ? '?section=' + p[3] : '') : p[1] || 'home'}`;
    case 'cloudtrail': return `${reg}.console.aws.amazon.com/cloudtrailv2/home${q}#/${p[1] === 'trail' ? 'trails/arn:aws:cloudtrail:' + REG + ':' + (L.con || X.who.QM).acct + ':trail/' + p[2] : p[1] || 'dashboard'}`;
    case 'guardduty': return `${reg}.console.aws.amazon.com/guardduty/home${q}#/${p[1] || 'findings'}`;
    case 'kms': return `${reg}.console.aws.amazon.com/kms/home${q}#/kms/keys${p[2] ? '/' + p[2] : ''}`;
    case 'ec2': return `${reg}.console.aws.amazon.com/ec2/home${q}#${{ dash: 'Home:', sg: p[2] ? 'SecurityGroup:groupId=' + p[2] + (p[3] ? ';' : '') : 'SecurityGroups:', lt: 'LaunchTemplates:', lbs: 'LoadBalancers:', lb: 'LoadBalancer:loadBalancerArn=' + (p[2] || ''), tg: p[2] ? 'TargetGroup:targetGroupArn=' + p[2] : 'TargetGroups:', asg: p[2] ? 'AutoScalingGroupDetails:id=' + p[2] : 'AutoScalingGroups:' }[p[1]] || 'Instances:'}`;
    case 'rds': return `${reg}.console.aws.amazon.com/rds/home${q}#${p[1] === 'db' ? 'database:id=' + p[2] + ';is-cluster=false' : p[1] === 'modify' ? 'modify-instance:id=' + p[2] : p[1] === 'events' ? 'events:' : 'databases:'}`;
    case 'route53': return p[1] === 'hc' ? 'us-east-1.console.aws.amazon.com/route53/healthchecks/home#/' : `us-east-1.console.aws.amazon.com/route53/v2/hostedzones${q}#${p[1] === 'zone' ? 'ListRecordSets/' + p[2] + (p[3] === 'new' ? '/create' : '') : ''}`;
    case 's3': return `${reg}.console.aws.amazon.com/s3/buckets${q}`;
    case 'switchrole': return 'signin.aws.amazon.com/switchrole';
    default: return `${reg}.console.aws.amazon.com/console/home${q}#`;
  }
};

// ===================================================================== montage
const PAGES = []; const page = (re, fn) => PAGES.push([re, fn]);
const ACTS = {};
X.CONSOLE = { ACTS, PAGES, page, SERVICES, REG, fdt, ago, days, acctFmt, nameOf };
X.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home'; if (!L.ui.region) L.ui.region = REG;
  const ui = { f: {}, tb: {}, tabs: {}, menu: null, flash: [], notifs: [], dlg: null, nav: true, cs: false, csLines: [], csHist: [], csPos: -1, gq: '', recent: [] };
  const root = document.createElement('div'); root.className = 'aw2'; el.innerHTML = ''; el.appendChild(root); if ((el.clientWidth || 1200) < 900) ui.nav = false; // en vue étroite, le volet de navigation se superpose : fermé par défaut
  const V = { L, ui, ctx, h, root };
  V.route = () => L.ui.route;
  V.region = () => L.ui.region || REG;
  V.who = () => L.con || X.who.QM;
  V.acct = () => L.accts[V.who().acct];
  V.f = (k, init) => { if (ui.f[k] == null) ui.f[k] = typeof init === 'function' ? init() : JSON.parse(JSON.stringify(init == null ? {} : init)); return ui.f[k]; };
  V.tbl = id => ui.tb[id] = ui.tb[id] || { q: '', sel: [], pg: 1 };
  V.sel = id => V.tbl(id).sel || [];
  V.sel1 = id => V.sel(id)[0];
  V.tab = (id, def) => ui.tabs[id] || def;
  V.set = (path, val) => { const ks = path.split('.'); let o = ui.f; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = val; };
  V.get = path => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ui.f);
  V.go = (r, o = {}) => {
    if (r === '@cloudshell') { openCs(); return; }
    ui.menu = null; if (!o.keepFlash) ui.flash = ui.flash.filter(f => f.sticky); L.ui.route = r; if (root.clientWidth && root.clientWidth < 900) ui.nav = false;
    const s = svcOf(r); if (s && !ui.recent.includes(s)) { ui.recent.unshift(s); ui.recent = ui.recent.slice(0, 6); }
    if (!o.keepForm) for (const k of Object.keys(ui.f)) if (k.startsWith('~')) delete ui.f[k];
    render(); emitUrl(); ctx.changed && ctx.changed(); const m = root.querySelector('.aw2-main'); if (m) m.scrollTop = 0;
  };
  V.flash = (kind, title, body, o = {}) => { ui.flash = [{ id: Math.random().toString(36).slice(2), kind, title, body, sticky: !!o.sticky }].concat(o.replace ? [] : ui.flash).slice(0, 3); ui.notifs.unshift({ kind, title, body, t: L.clock }); ui.notifs = ui.notifs.slice(0, 30); };
  V.call = (svc, op, p, ok, region) => {
    try { const r = X.call(L, V.who(), svc, op, p, region || V.region()); if (ok) V.flash('ok', typeof ok === 'function' ? ok(r) : ok); ctx.changed && ctx.changed(); return r === '' || r == null ? true : r; }
    catch (e) { if (!(e instanceof X.AwsError)) { console.error(e); V.flash('err', 'Erreur inattendue', esc(e.message)); } else V.flash('err', e.http === 403 ? 'Vous n\'êtes pas autorisé à effectuer cette opération.' : 'Échec de l\'opération', esc(`${e.code} : ${e.message}`)); return null; }
  };
  V.read = (svc, op, p, region) => { try { return X.call(L, V.who(), svc, op, p || {}, region || V.region()); } catch (e) { return { __err: e }; } };
  V.denied = e => h.alert('err', esc(`${e.code} : ${e.message}`), e.http === 403 ? 'Vous n\'êtes pas autorisé à effectuer cette opération.' : 'Erreur');
  V.dialog = d => { ui.dlg = d; render(); setTimeout(() => { const f = root.querySelector('.aw2-dlg input, .aw2-dlg select, .aw2-dlg textarea'); f && f.focus({ preventScroll: true }); }, 20); };
  V.render = () => render();
  V.changed = () => { ctx.changed && ctx.changed(); };
  const emitUrl = () => { ctx.setUrl && ctx.setUrl(X.consoleUrl(L, L.ui.route)); };

  // ---------- identité affichée (barre du haut, menu du compte)
  V.ident = () => {
    const w = V.who(); const A = L.accts[w.acct] || { id: w.acct, name: w.acct }; const P = X.principal(L, w);
    if (w.k === 'sso') { const role = (P.arn || '').split('/')[1] || ('AWSReservedSSO_' + w.pset); return { top: `${w.pset}/quentin.lemaire @ ${A.name}`, kind: 'Utilisateur fédéré', val: `${role}/quentin.lemaire@aurora-sport.fr`, A }; }
    if (w.k === 'role') return { top: `${w.role} @ ${A.name}`, kind: 'Rôle assumé', val: `${w.role} (session ${w.session || 'quentin.lemaire'})`, A };
    if (w.k === 'user') return { top: `${w.name} @ ${A.name}`, kind: 'Utilisateur IAM', val: w.name, A };
    return { top: A.name, kind: 'Utilisateur racine', val: A.email, A };
  };

  function pageOf(r) {
    for (const [re, fn] of PAGES) { const m = re.exec(r); if (m) { try { return fn(V, m) || {}; } catch (e) { console.error(e); return { body: h.alert('err', esc(e.message), 'Cette page n\'a pas pu s\'afficher') }; } } }
    return { body: h.box('', h.empty('Page introuvable', 'Cette page n\'existe pas dans la console simulée.', h.btn('Accueil de la console', { go: 'home' }))) };
  }
  function topHTML() {
    const s = svcOf(L.ui.route); const global = GLOBAL_SVC.includes(s); const n = ui.notifs.length; const id = V.ident();
    return `<header class="aw2-top">
      <button type="button" class="aw2-tb aw2-svcbtn" data-act="menu" data-x="services" aria-expanded="${ui.menu === 'services'}" aria-label="Services">${ic('grid')}</button>
      <div class="aw2-gs">${ic('search', 'sm')}<input type="search" data-gq="1" value="${esc(ui.gq)}" placeholder="Rechercher" aria-label="Rechercher des services, des fonctionnalités, des blogs et de la documentation" autocomplete="off" spellcheck="false"><kbd>[Alt+S]</kbd>${ui.gq.trim() ? `<div class="aw2-gsugg" role="listbox">${search(ui.gq)}</div>` : ''}</div>
      <span class="aw2-sim" title="Console simulée dans Uptime : aucune donnée réelle, aucune connexion à AWS.">Simulation</span>
      <div class="aw2-topr">
        <button type="button" class="aw2-tb" data-act="cs" aria-label="AWS CloudShell" title="CloudShell">${ic('shell')}</button>
        <button type="button" class="aw2-tb" data-act="menu" data-x="notifs" aria-label="Notifications">${ic('bell')}${n ? `<i class="aw2-dot">${Math.min(9, n)}</i>` : ''}</button>
        <button type="button" class="aw2-tb" data-act="menu" data-x="help" aria-label="Aide">${ic('help')}</button>
        <button type="button" class="aw2-tb" data-act="menu" data-x="settings" aria-label="Paramètres">${ic('gear')}</button>
        <button type="button" class="aw2-tb aw2-tbt ${global ? 'dim' : ''}" data-act="menu" data-x="region" aria-label="Région">${global ? 'Global' : esc(X.regionName(V.region()))}${ic('caret', 'sm')}</button>
        <button type="button" class="aw2-tb aw2-tbt aw2-me" data-act="menu" data-x="account" aria-label="Compte : ${esc(id.top)}" title="${esc(id.top)}"><span>${esc(id.top)}</span>${ic('caret', 'sm')}</button>
      </div>${menuHTML()}</header>
      <div class="aw2-fav">${ic('star', 'sm')}${['org', 'sso', 'cloudtrail', 'guardduty', 'ec2', 'rds', 'route53'].map(k => { const s = SERVICES.find(x => x.k === k); return `<button type="button" data-go="${s.go}" class="aw2-favb">${svcIcon(k)}<span>${s.n.replace('AWS ', '')}</span></button>`; }).join('')}</div>`;
  }
  function menuHTML() {
    const m = ui.menu; if (!m || m.startsWith('dd:')) return '';
    if (m === 'services') { const cats = [...new Set(SERVICES.map(s => s.cat))]; return `<div class="aw2-dd aw2-ddsvc" role="menu"><div class="aw2-ddsl"><b>Récemment consultés</b>${(ui.recent.length ? ui.recent : ['org', 'sso', 'cloudtrail']).map(k => { const s = SERVICES.find(x => x.k === k); return s ? `<button type="button" data-go="${s.go}">${svcIcon(k)}<span>${s.n}</span></button>` : ''; }).join('')}<b>Favoris</b>${['org', 'sso', 'ec2', 'rds'].map(k => { const s = SERVICES.find(x => x.k === k); return `<button type="button" data-go="${s.go}">${svcIcon(k)}<span>${s.n}</span></button>`; }).join('')}</div><div class="aw2-ddsr">${cats.map(c => `<div class="aw2-ddcat"><h4>${c}</h4>${SERVICES.filter(s => s.cat === c).map(s => `<button type="button" data-go="${s.go}">${svcIcon(s.k)}<span><b>${s.n}</b><small>${s.d}</small></span></button>`).join('')}</div>`).join('')}</div></div>`; }
    if (m === 'region') { const s = svcOf(L.ui.route); if (GLOBAL_SVC.includes(s)) return `<div class="aw2-dd aw2-ddr" role="menu"><p class="aw2-ddnote">${{ org: 'AWS Organizations est un service global', iam: 'IAM est un service global', route53: 'Route 53 est un service global', s3: 'La liste des compartiments S3' }[s]} : la console ne nécessite pas de sélection de région.</p></div>`; return `<div class="aw2-dd aw2-ddr" role="menu">${[['Amérique du Nord', ['us-east-1', 'us-east-2', 'us-west-2']], ['Europe', ['eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-central-1', 'eu-north-1']], ['Asie-Pacifique', ['ap-northeast-1']]].map(([g, rs]) => `<b>${g}</b>${rs.map(r => `<button type="button" data-act="region" data-x="${r}" role="menuitemradio" aria-checked="${r === V.region()}" class="${r === V.region() ? 'on' : ''}"><span>${esc(X.regionName(r))}</span><code>${r}</code></button>`).join('')}`).join('')}<div class="aw2-ddfoot">${h.link('Gérer les régions', NA('Gérer les régions'))}</div></div>`; }
    if (m === 'account') {
      const w = V.who(); const id = V.ident(); const portal = L.sso.instance && Q.ssoUser(L, 'quentin.lemaire') ? X.ssoPortal(L, 'quentin.lemaire') : [];
      const hasUser = !!Q.user(L.accts[X.MGMT], 'quentin.lemaire');
      return `<div class="aw2-dd aw2-dda" role="menu"><div class="aw2-ddacc"><div><small>ID de compte</small><b>${acctFmt(id.A.id)} <button type="button" class="aw2-cpb" data-act="copy" data-x="${id.A.id}" aria-label="Copier l'ID de compte">${ic('copy', 'sm')}</button></b></div><div><small>${id.kind}</small><b class="aw2-brk">${esc(id.val)}</b></div></div>
        <button type="button" data-go="${NA('Compte')}">Compte</button><button type="button" data-go="org">Organisation</button><button type="button" data-go="${NA('Service Quotas')}">Service Quotas</button><button type="button" data-go="${NA('Billing and Cost Management')}">Billing and Cost Management</button><button type="button" data-go="${w.k === 'user' ? 'iam/user/' + w.name + '/creds' : NA('Informations d\'identification de sécurité')}">Informations d'identification de sécurité</button>
        <div class="aw2-ddsep"></div><button type="button" data-go="switchrole">Changer de rôle</button><button type="button" data-act="signout">Se déconnecter</button>
        <div class="aw2-ddsep"></div><div class="aw2-ddlab">${ic('user', 'sm')}Outil du labo : portail d'accès AWS (Identity Center)</div>
        ${portal.length ? portal.map(p => `<button type="button" data-act="portal" data-x="${p.acct}|${p.ps}" role="menuitem" class="${w.k === 'sso' && w.acct === p.acct && w.pset === p.ps ? 'on' : ''}">${ic('acct')}<span>${esc(nameOf(L, p.acct))}</span><small class="aw2-ddr2">${esc(p.ps)}</small></button>`).join('') : `<p class="aw2-ddnote">${L.sso.instance ? 'Aucune affectation Identity Center pour quentin.lemaire.' : 'IAM Identity Center n\'est pas encore activé : connexion par utilisateur IAM.'}</p>`}
        ${hasUser ? `<button type="button" data-act="iamuser" role="menuitem" class="${w.k === 'user' ? 'on' : ''}">${ic('user')}<span>Utilisateur IAM quentin.lemaire</span><small class="aw2-ddr2">aurora-gestion</small></button>` : ''}</div>`;
    }
    if (m === 'notifs') return `<div class="aw2-dd aw2-ddn" role="menu"><b>Notifications</b>${ui.notifs.length ? ui.notifs.map(n => `<div class="aw2-ddni ${n.kind}">${ic(n.kind === 'err' ? 'err' : n.kind === 'ok' ? 'ok' : 'info', 'sm')}<span><b>${n.title}</b>${n.body ? `<small>${n.body}</small>` : ''}</span></div>`).join('') : '<p class="aw2-ddnote">Aucune notification.</p>'}</div>`;
    if (m === 'help') return `<div class="aw2-dd aw2-ddh" role="menu"><b>Aide</b><button type="button" data-act="noop">Documentation ${ic('ext', 'sm')}</button><button type="button" data-act="noop">Formation ${ic('ext', 'sm')}</button><button type="button" data-act="noop">Centre de support</button><p class="aw2-ddnote">Simulation Uptime : la documentation AWS n'est pas accessible depuis cette console.</p></div>`;
    if (m === 'settings') return `<div class="aw2-dd aw2-ddh" role="menu"><b>Paramètres de l'utilisateur</b><div class="aw2-ddkv"><span>Langue</span><b>Français</b></div><div class="aw2-ddkv"><span>Mode visuel</span><b>Suit le thème d'Uptime</b></div><div class="aw2-ddkv"><span>Région par défaut</span><b>Europe (Paris)</b></div><button type="button" data-act="noop">Afficher tous les paramètres utilisateur</button></div>`;
    return '';
  }
  function search(q) {
    const n = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); const qq = n(q);
    const svcs = SERVICES.filter(s => n(s.n + ' ' + s.d + ' ' + s.kw).includes(qq)).slice(0, 5);
    const feats = FEATURES.filter(f => n(f[0] + ' ' + f[1]).includes(qq)).slice(0, 6);
    if (!svcs.length && !feats.length) return `<div class="aw2-gsempty">Aucun résultat pour « ${esc(q)} »</div>`;
    return (svcs.length ? `<b>Services</b>${svcs.map(s => `<button type="button" data-go="${s.go}" role="option">${svcIcon(s.k)}<span><b>${s.n}</b><small>${s.d}</small></span></button>`).join('')}` : '') + (feats.length ? `<b>Fonctionnalités</b>${feats.map(f => `<button type="button" data-go="${f[2]}" role="option"><span class="aw2-fi">${ic('caretr', 'sm')}</span><span><b>${f[0]}</b><small>Fonctionnalité de ${f[1]}</small></span></button>`).join('')}` : '');
  }
  function navHTML(svc, route) {
    const N = NAVS[svc]; if (!N) return '';
    const base = route.split('/').slice(0, 2).join('/'); route = NAVALIAS[base] || route;
    const cur = N.items.filter(i => i[0] !== '§').map(i => i[0]).filter(k => route === k || (k !== svc && route.startsWith(k + '/'))).sort((a, b) => b.length - a.length)[0] || (N.items.some(i => i[0] === svc) ? svc : null);
    return `<nav class="aw2-side ${ui.nav ? '' : 'closed'}" aria-label="${esc(N.t)}"><div class="aw2-sideh"><a data-go="${N.items[0][0]}" class="aw2-sidet" tabindex="0" role="link">${esc(N.t)}</a><button type="button" class="aw2-tb" data-act="nav" aria-label="Fermer le volet de navigation">${ic('close', 'sm')}</button></div>${N.items.map(([k, t]) => k === '§' ? `<div class="aw2-sides ${t ? '' : 'sep'}">${t}</div>` : `<a class="aw2-sidei ${k === cur ? 'on' : ''}" data-go="${esc(k)}" tabindex="0" role="link" ${k === cur ? 'aria-current="page"' : ''}>${esc(t)}</a>`).join('')}</nav>`;
  }
  function crumbs(c) { return c && c.length ? `<nav class="aw2-bc" aria-label="Fil d'Ariane">${c.map(([t, r], i) => i < c.length - 1 ? `<a data-go="${esc(r)}" tabindex="0" role="link">${esc(t)}</a>${ic('caretr', 'sm')}` : `<span>${esc(t)}</span>`).join('')}</nav>` : ''; }
  // ---------- CloudShell : environnement du navigateur, identifié avec la session de la console
  const csPrompt = () => `[cloudshell-user@ip-10-132-${40 + (X.util.hash(V.who().acct) % 50)}-${12 + (X.util.hash(V.region()) % 200)} ${V.csS && V.csS.fs && V.csS.fs.cwd !== '/home/cloudshell-user' ? V.csS.fs.cwd.split('/').pop() : '~'}]$ `;
  function csHTML() {
    if (!ui.cs) return '';
    return `<div class="aw2-cs ${ui.csMax ? 'max' : ''}" role="region" aria-label="CloudShell"><div class="aw2-csh"><b>CloudShell</b><span class="aw2-cstab">${esc(V.region())}</span><span class="aw2-csacct">${esc(V.ident().top)}</span><span class="aw2-csr"><button type="button" class="aw2-tb" data-act="csmax" aria-label="${ui.csMax ? 'Réduire' : 'Agrandir'}">${ic(ui.csMax ? 'min' : 'max', 'sm')}</button><button type="button" class="aw2-tb" data-act="cs" aria-label="Fermer CloudShell">${ic('close', 'sm')}</button></span></div><div class="aw2-csb" tabindex="-1">${ui.csLines.map(l => `<div class="${l.c || ''}">${l.p ? `<span class="aw2-csp">${esc(l.p)}</span>` : ''}${esc(l.t) || '&nbsp;'}</div>`).join('')}<div class="aw2-csl"><span class="aw2-csp">${esc(csPrompt())}</span><input class="aw2-csi" data-csi="1" autocomplete="off" spellcheck="false" aria-label="Commande CloudShell"></div></div></div>`;
  }
  function openCs() { ui.cs = !ui.cs; ui.menu = null; if (ui.cs && !ui.csLines.length) ui.csLines.push({ c: 'sys', t: 'Preparing your terminal...' }, { c: 'sys', t: 'Try these commands to get started:' }, { c: 'sys', t: 'aws help  or  aws <command> help  or  aws <command> --cli-auto-prompt' }, { c: 'sys', t: '[Simulation] CloudShell utilise les informations d\'identification de la console (' + V.ident().top + '), sans profil.' }); render(); if (ui.cs) setTimeout(() => { const i = root.querySelector('.aw2-csi'); i && i.focus({ preventScroll: true }); }, 30); }
  V.openCs = openCs;
  function csRun(line) {
    ui.csLines.push({ p: csPrompt(), t: line, c: 'cmd' }); if (line.trim()) ui.csHist.push(line); ui.csPos = -1;
    if (!V.csS) V.csS = X.engine.cloudshell(L, () => V.who(), () => V.region());
    const r = X.engine.exec(V.csS, line); if (r.clear) ui.csLines = [];
    if (r.out) for (const l of String(r.out).split('\n')) ui.csLines.push({ t: l, c: X.engine.classify(l) || '' });
    if (ui.csLines.length > 600) ui.csLines.splice(0, ui.csLines.length - 600);
    render(); ctx.changed && ctx.changed();
  }
  function dlgHTML() { const d = ui.dlg; return `<div class="aw2-scrim" data-act="dlgx"></div><div class="aw2-dlg" role="dialog" aria-modal="true" aria-label="${esc(String(d.title).replace(/<[^>]+>/g, ''))}"><div class="aw2-dlgh"><h2>${d.title}</h2><button type="button" class="aw2-tb" data-act="dlgx" aria-label="Fermer">${ic('close')}</button></div><div class="aw2-dlgb">${typeof d.body === 'function' ? d.body(V) : d.body}</div><div class="aw2-dlgf">${h.btn('Annuler', { act: 'dlgx', link: true })}${d.ok ? h.btn(d.okLabel || 'Confirmer', { act: 'dlgok', primary: true, disabled: d.okDisabled && d.okDisabled(V) }) : ''}</div></div>`; }
  function render() {
    const r = L.ui.route; const p = pageOf(r) || {}; const svc = svcOf(r);
    const ae = document.activeElement; const focus = ae && root.contains(ae) ? { k: ae.getAttribute('data-k') || ae.getAttribute('data-tq') || (ae.hasAttribute('data-gq') ? '__gq' : null) || (ae.hasAttribute('data-csi') ? '__csi' : null), s: ae.selectionStart } : null;
    const main = root.querySelector('.aw2-main'); const sc = main ? main.scrollTop : 0;
    const csv = root.querySelector('.aw2-csi'); const csVal = csv ? csv.value : '';
    const flash = ui.flash.map(f => `<div class="aw2-fl ${f.kind}" role="${f.kind === 'err' ? 'alert' : 'status'}">${ic(f.kind === 'err' ? 'err' : f.kind === 'ok' ? 'ok' : f.kind === 'warn' ? 'warn' : 'info')}<div><b>${f.title}</b>${f.body ? `<div>${f.body}</div>` : ''}</div><button type="button" class="aw2-tb" data-act="flashx" data-x="${f.id}" aria-label="Ignorer">${ic('close', 'sm')}</button></div>`).join('');
    root.innerHTML = `${topHTML()}<div class="aw2-body">${svc && !p.noNav ? navHTML(svc, r) : ''}${svc && !ui.nav && !p.noNav ? `<button type="button" class="aw2-navopen" data-act="nav" aria-label="Ouvrir le volet de navigation">${ic('menu')}</button>` : ''}<main class="aw2-main ${p.wide ? 'wide' : ''} ${svc && !ui.nav && !p.noNav ? 'navx' : ''}"><div class="aw2-flash">${flash}</div>${crumbs(p.crumbs)}<div class="aw2-page">${p.body || ''}</div>${p.split ? `<div class="aw2-split">${p.split}</div>` : ''}</main></div>${csHTML()}${ui.dlg ? dlgHTML() : ''}`;
    const nm = root.querySelector('.aw2-main'); if (nm && main) nm.scrollTop = sc;
    if (csVal) { const ci = root.querySelector('.aw2-csi'); if (ci) ci.value = csVal; }
    const csb = root.querySelector('.aw2-csb'); if (csb) csb.scrollTop = csb.scrollHeight;
    if (focus && focus.k) { const sel = focus.k === '__gq' ? '[data-gq]' : focus.k === '__csi' ? '.aw2-csi' : `[data-k="${CSS.escape(focus.k)}"],[data-tq="${CSS.escape(focus.k)}"]`; const n = root.querySelector(sel); if (n && n.type !== 'radio' && n.type !== 'checkbox') { n.focus({ preventScroll: true }); try { if (focus.s != null && n.setSelectionRange) n.setSelectionRange(focus.s, focus.s); } catch (e) { /* */ } } }
    V.lastRev = L.rev; V.lastRoute = L.ui.route; V.lastCon = JSON.stringify(L.con || null);
  }

  // ---------- événements
  const onInput = e => {
    const t = e.target;
    if (t.hasAttribute('data-gq')) { ui.gq = t.value; const box = root.querySelector('.aw2-gs'); const old = box.querySelector('.aw2-gsugg'); if (old) old.remove(); if (ui.gq.trim()) box.insertAdjacentHTML('beforeend', `<div class="aw2-gsugg" role="listbox">${search(ui.gq)}</div>`); return; }
    if (t.hasAttribute('data-tq')) { const s = V.tbl(t.getAttribute('data-tq')); s.q = t.value; s.pg = 1; render(); return; }
    const k = t.getAttribute('data-k'); if (!k) return;
    V.set(k, t.type === 'checkbox' ? t.checked : t.value);
    if (t.hasAttribute('data-rc')) { if (e.type === 'change') { render(); V.changed(); } return; } // un filtre appliqué (CloudTrail…) peut remplir une consigne d'exploration
    if (t.hasAttribute('data-rr') && (e.type === 'change' || t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT')) render();
    else if (ui.dlg && ui.dlg.okDisabled) { const b = root.querySelector('[data-act="dlgok"]'); if (b) b.disabled = !!ui.dlg.okDisabled(V); }
    else if (t.hasAttribute('data-rr') && e.type === 'input' && t.tagName !== 'SELECT') { clearTimeout(V._rt); V._rt = setTimeout(render, 350); }
  };
  const onClick = e => {
    const t = e.target;
    const row = t.closest('[data-trow]');
    if (row && !t.closest('a,button,input[type=text],select,[data-act]')) { const id = row.getAttribute('data-trow'), k = row.getAttribute('data-k'); const s = V.tbl(id); if (row.getAttribute('data-m') === '1') s.sel = s.sel.includes(k) ? s.sel.filter(x => x !== k) : s.sel.concat([k]); else s.sel = s.sel[0] === k ? [] : [k]; ui.menu = null; render(); return; }
    const all = t.closest('[data-tsall]'); if (all) { const id = all.getAttribute('data-tsall'); const s = V.tbl(id); const rows = [...root.querySelectorAll(`[data-trow="${id}"]`)].map(r => r.getAttribute('data-k')); s.sel = rows.every(k => s.sel.includes(k)) ? [] : rows; render(); return; }
    const pg = t.closest('[data-tpg]'); if (pg && !pg.disabled) { V.tbl(pg.getAttribute('data-tpg')).pg = +pg.getAttribute('data-x'); render(); return; }
    const so = t.closest('[data-tsort]'); if (so) { const s = V.tbl(so.getAttribute('data-tsort')); const i = +so.getAttribute('data-x'); s.desc = s.sort === i ? !s.desc : false; s.sort = i; render(); return; }
    const tab = t.closest('[data-tab]'); if (tab) { ui.tabs[tab.getAttribute('data-tab')] = tab.getAttribute('data-x'); render(); return; }
    const go = t.closest('[data-go]'); if (go && !go.disabled) { e.preventDefault(); ui.gq = ''; V.go(go.getAttribute('data-go')); return; }
    const a = t.closest('[data-act]');
    if (a && !a.disabled) { const fn = ACTS[a.getAttribute('data-act')]; if (fn) { e.preventDefault(); const inDd = !!a.closest('.aw2-ddact'); if (inDd) ui.menu = null; try { fn(V, a.getAttribute('data-x'), a); } catch (er) { console.error(er); V.flash('err', 'Erreur', esc(er.message)); V.render(); } } return; }
    if (ui.menu && !t.closest('.aw2-dd')) { ui.menu = null; render(); }
    if (ui.gq && !t.closest('.aw2-gs')) { ui.gq = ''; const s = root.querySelector('.aw2-gsugg'); if (s) s.remove(); }
  };
  const onKey = e => {
    const t = e.target;
    if (t.classList && t.classList.contains('aw2-csi')) {
      if (e.key === 'Enter') { e.preventDefault(); const line = t.value; t.value = ''; csRun(line); return; }
      if (e.key === 'Tab') { e.preventDefault(); if (!V.csS) V.csS = X.engine.cloudshell(L, () => V.who(), () => V.region()); const c = X.engine.complete(V.csS, t.value); if (c) t.value = c; return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); if (!ui.csHist.length) return; ui.csPos = ui.csPos < 0 ? ui.csHist.length - 1 : Math.max(0, ui.csPos - 1); t.value = ui.csHist[ui.csPos]; return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); if (ui.csPos < 0) return; ui.csPos++; if (ui.csPos >= ui.csHist.length) { ui.csPos = -1; t.value = ''; } else t.value = ui.csHist[ui.csPos]; return; }
      if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); ui.csLines = []; render(); return; }
      e.stopPropagation(); return;
    }
    if (e.key === 'Escape') { if (ui.dlg) { ui.dlg = null; render(); } else if (ui.menu) { ui.menu = null; render(); } else if (ui.gq) { ui.gq = ''; render(); } return; }
    if (e.key === 'Enter' && t.hasAttribute && t.hasAttribute('data-rc')) { e.preventDefault(); t.blur(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && t.classList && t.classList.contains('aw2-rsel')) { e.preventDefault(); const row = t.closest('[data-trow]'); if (row) row.click(); return; }
    if (e.key === 'Enter' && t.tagName === 'A' && t.closest('[data-go],[data-act]')) { e.preventDefault(); t.click(); return; }
    if (e.key === 'Enter' && t.hasAttribute && t.hasAttribute('data-gq')) { const b = root.querySelector('.aw2-gsugg [data-go]'); if (b) { ui.gq = ''; V.go(b.getAttribute('data-go')); } return; }
    if (e.altKey && (e.key === 's' || e.key === 'S')) { const g = root.querySelector('[data-gq]'); if (g) { e.preventDefault(); g.focus(); } }
  };
  root.addEventListener('input', onInput); root.addEventListener('change', onInput); root.addEventListener('click', onClick); root.addEventListener('keydown', onKey);
  // l'état peut changer depuis le terminal de la mission : on se redessine quand on n'est pas en train de saisir
  const iv = setInterval(() => {
    if (!root.isConnected) { clearInterval(iv); return; }
    if (V.lastRev !== L.rev || V.lastRoute !== L.ui.route || V.lastCon !== JSON.stringify(L.con || null)) { const ae = document.activeElement; if (ae && root.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && !ae.classList.contains('aw2-csi')) return; render(); }
  }, 800);
  render(); emitUrl();
  return { destroy() { clearInterval(iv); root.removeEventListener('input', onInput); root.removeEventListener('change', onInput); root.removeEventListener('click', onClick); root.removeEventListener('keydown', onKey); root.remove(); }, go(r) { V.go(r); } };
};
// pictogrammes de service : pastilles neutres avec initiales (aucun logo officiel)
const SVC_HUE = { org: '#d6306e', ct: '#d6306e', cloudtrail: '#d6306e', sso: '#d6304a', iam: '#d6304a', guardduty: '#d6304a', kms: '#d6304a', ec2: '#e8710a', rds: '#3f66d6', route53: '#7b4fd6', s3: '#2e9e4f', cs: '#5c6a7a' };
const SVC_TXT = { org: 'OR', ct: 'CT', cloudtrail: 'TR', sso: 'IC', iam: 'IAM', guardduty: 'GD', kms: 'KMS', ec2: 'EC2', rds: 'DB', route53: '53', s3: 'S3', cs: '>_' };
function svcIcon(k) { return `<span class="aw2-svci" style="--c:${SVC_HUE[k] || '#5c6a7a'}">${SVC_TXT[k] || '?'}</span>`; }

// ===================================================================== actions communes
Object.assign(ACTS, {
  noop: V => { V.flash('info', 'Fonction non simulée', 'Cette fonction de la console n\'est pas reproduite dans le labo Uptime.', { replace: true }); V.render(); },
  info: (V, x) => V.dialog({ title: 'Info', body: `<p>${INFO[x] || 'Aide contextuelle de la console : les panneaux « Info » donnent la définition du champ et un lien vers la documentation (non disponible hors ligne).'}</p>` }),
  copy: (V, x) => { try { navigator.clipboard && navigator.clipboard.writeText(x); } catch (e) { /* */ } V.ctx.toast && V.ctx.toast('Copié : ' + esc(x)); },
  menu: (V, x) => { V.ui.menu = V.ui.menu === x ? null : x; V.render(); },
  nav: V => { V.ui.nav = !V.ui.nav; V.render(); },
  cs: V => V.openCs(), csmax: V => { V.ui.csMax = !V.ui.csMax; V.render(); },
  flashx: (V, x) => { V.ui.flash = V.ui.flash.filter(f => f.id !== x); V.render(); },
  dlgx: V => { V.ui.dlg = null; V.render(); },
  dlgok: V => { const d = V.ui.dlg; if (!d) return; const r = d.ok(V); if (r !== false) V.ui.dlg = null; V.render(); },
  region: (V, x) => { V.ui.menu = null; V.L.ui.region = x; if (x !== REG) V.flash('info', `Région : ${X.regionName(x)} (${x})`, 'Les ressources régionales d\'Aurora sont à Paris (eu-west-3) : ici, les listes montrent ce qui existe dans cette région, et seulement cela.', { replace: true }); V.go(V.route(), { keepFlash: true, keepForm: true }); },
  signout: V => { V.flash('info', 'Déconnexion non simulée', 'Dans le labo, la session console reste ouverte. Utilise le portail d\'accès ou « Changer de rôle » pour changer d\'identité.', { replace: true }); V.ui.menu = null; V.render(); },
  portal: (V, x) => { const L = V.L; const [acct, ps] = x.split('|'); V.ui.menu = null; if (!X.ssoAccess(L, 'quentin.lemaire', acct, ps)) V.flash('err', 'Accès refusé par le portail', 'Cette affectation n\'est pas (encore) provisionnée dans le compte.'); else { L.con = { k: 'sso', acct, pset: ps, session: 'quentin.lemaire@aurora-sport.fr' }; V.flash('ok', `Connecté à ${esc(nameOf(L, acct))} avec ${esc(ps)}`, `Session fédérée par IAM Identity Center (rôle AWSReservedSSO_${esc(ps)}_…).`); X.ev(L, 'console.portal', { acct, ps }); } V.go('home', { keepFlash: true }); },
  iamuser: V => { V.L.con = X.who.QM; V.ui.menu = null; V.flash('info', 'Session IAM', 'Connecté en tant qu\'utilisateur IAM quentin.lemaire dans aurora-gestion.'); V.go('home', { keepFlash: true }); },
});
const INFO = {
  scp: 'Une stratégie de contrôle des services (SCP) définit le maximum d\'autorisations des principaux IAM des comptes membres. Elle n\'accorde rien : une action doit être autorisée par IAM et par chaque SCP du chemin (racine, OU, compte). Les SCP ne s\'appliquent jamais au compte de gestion.',
  ps: 'Un ensemble d\'autorisations est un modèle : IAM Identity Center le déploie dans chaque compte affecté sous la forme d\'un rôle IAM AWSReservedSSO_<nom>_<suffixe>. Toute modification doit être reprovisionnée dans les comptes.',
  source: 'La source d\'identité est l\'annuaire d\'où viennent les utilisateurs et les groupes : l\'annuaire Identity Center, Active Directory, ou un fournisseur d\'identité externe (SAML 2.0, avec SCIM pour l\'approvisionnement automatique).',
  trail: 'Une piste livre les événements CloudTrail dans un compartiment S3. Une piste d\'organisation, créée dans le compte de gestion, journalise tous les comptes membres ; ils la voient sans pouvoir la modifier.',
  gdadmin: 'L\'administrateur délégué GuardDuty gère les détecteurs et les résultats de tous les comptes de l\'organisation. Bonne pratique : le compte Audit (Security Tooling), jamais le compte de gestion.',
  sg: 'Un groupe de sécurité agit comme un pare-feu virtuel avec état : les règles entrantes autorisent le trafic, les réponses sont automatiquement autorisées. Une source peut être un bloc CIDR ou un autre groupe de sécurité.',
  multiaz: 'Un déploiement Multi-AZ maintient une instance de secours synchrone dans une autre zone de disponibilité. En cas de panne, le point de terminaison DNS bascule vers elle, en général en une à deux minutes.',
  failover: 'Avec une stratégie de routage par basculement, Route 53 répond avec l\'enregistrement principal tant qu\'il est sain, sinon avec le secondaire. Un alias vers un ALB peut « évaluer l\'état de la cible » sans contrôle de santé dédié.',
  accesskey: 'Une clé d\'accès est une information d\'identification à long terme. Désactiver une clé coupe immédiatement les appels qui l\'utilisent, tout en gardant la possibilité de la réactiver ; la supprimer est définitif.',
};
// page générique « non simulée »
page(/^na\/(.+)$/, (V, m) => ({ noNav: true, crumbs: [['Console', 'home'], [decodeURIComponent(m[1]), '']], body: h.header(esc(decodeURIComponent(m[1]))) + h.box('', h.empty('Cette page n\'est pas reproduite dans le labo', 'La console simulée couvre Organizations, Control Tower (évaluation), IAM Identity Center, IAM (utilisateurs et rôles), CloudTrail, GuardDuty, KMS, S3, EC2 (dont équilibrage de charge et Auto Scaling), Aurora and RDS et Route 53.', h.btn('Accueil de la console', { go: 'home' }))) }));

// ===================================================================== accueil de la console
page(/^home$/, V => {
  const { L } = V; const id = V.ident(); const org = L.org; const trail = Q.orgTrail(L);
  const recent = (V.ui.recent.length ? V.ui.recent : ['org', 'sso', 'cloudtrail', 'guardduty', 'ec2']).map(k => SERVICES.find(s => s.k === k)).filter(Boolean);
  const health = [
    ['Organisation', org ? h.st('ok', `${Object.keys(org.accounts).length} comptes, ${org.ous.length} OU`) : h.st('warn', 'Aucune organisation')],
    ['Stratégies de contrôle des services', Q.scpOn(L) ? h.st('ok', 'Activées') : h.st('off', 'Désactivées')],
    ['IAM Identity Center', L.sso.instance ? h.st('ok', L.sso.instance.source === 'EXTERNAL_IDP' ? 'Fédéré à Entra ID' : 'Annuaire Identity Center') : h.st('off', 'Non activé')],
    ['Piste d\'organisation', trail ? (trail.logging ? h.st('ok', 'Journalisation active') : h.st('err', 'Journalisation arrêtée')) : h.st('off', 'Aucune')],
    ['GuardDuty (administrateur délégué)', Q.gdAdmin(L) ? h.st('ok', esc(nameOf(L, Q.gdAdmin(L)))) : h.st('off', 'Non configuré')],
  ];
  return { body: `${h.header('Accueil de la console', { actions: h.btn('Réinitialiser à la disposition par défaut', { act: 'noop' }) + h.btn('Ajouter des widgets', { act: 'noop', primary: true }) })}
    ${trail && !trail.logging ? h.alert('err', 'La piste <b>aurora-org-trail</b> ne livre plus d\'événements : plus aucune trace des appels d\'API de l\'organisation n\'est conservée.', 'Piste d\'organisation arrêtée', { action: h.btn('Ouvrir CloudTrail', { go: 'cloudtrail/trails' }) }) : ''}
    <div class="aw2-grid3">
      ${h.box('Récemment consultés', `<div class="aw2-recent">${recent.map(s => `<button type="button" data-go="${s.go}">${svcIcon(s.k)}<span>${s.n}</span></button>`).join('')}</div>`, { foot: `<a class="aw2-a" data-act="menu" data-x="services" tabindex="0" role="button">Afficher tous les services</a>` })}
      ${h.box('Zone d\'atterrissage d\'Aurora', `<dl class="aw2-lz">${health.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`, { desc: 'Widget du labo : état des briques posées dans ce cours.' })}
      ${h.box('Informations sur le compte', h.kv([[['Compte', `<b>${esc(id.A.name)}</b>`], ['ID de compte', h.copy(acctFmt(id.A.id))], [id.kind, `<span class="aw2-brk">${esc(id.val)}</span>`], ['Région', `${esc(X.regionName(V.region()))} <code>${V.region()}</code>`]]]))}
      ${h.box('Santé AWS', `<div class="aw2-counts aw2-c3s"><div><small>Problèmes en cours</small><b class="aw2-big">0</b></div><div><small>Modifications planifiées</small><b class="aw2-big">${L.accts[X.PROD] && L.accts[X.PROD].rds.dbs.some(d => Object.keys(d.pending || {}).length) ? 1 : 0}</b></div><div><small>Autres notifications</small><b class="aw2-big">0</b></div></div>`, { foot: h.link('Accéder à AWS Health', NA('AWS Health')) })}
      ${h.box('Bienvenue dans AWS', `<div class="aw2-welcome"><div>${h.link('Organiser plusieurs comptes AWS', 'org')}<p>Comptes, unités d'organisation et stratégies de contrôle des services.</p></div><div>${h.link('Centraliser l\'accès des employés', 'sso')}<p>Une seule identité, fédérée, pour tous les comptes.</p></div><div>${h.link('Concevoir pour la haute disponibilité', 'ec2/lbs')}<p>Plusieurs zones de disponibilité, équilibreur de charge et Auto Scaling.</p></div></div>`)}
    </div>` };
});
})(typeof window !== 'undefined' ? window : globalThis);

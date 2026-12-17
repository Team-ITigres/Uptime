/* Uptime · AWS 1 — Console de gestion AWS simulée (style Cloudscape, localisée en français) : cadre et composants.
   Barre de navigation unifiée (services, recherche, CloudShell, notifications, région, compte), composants communs,
   montage, accueil de la console, panneau CloudShell intégré. Pages par service : console-iam.js, console-ec2.js
   (EC2 et VPC), console-s3.js (S3, CloudWatch, Billing and Cost Management). Aucun logo officiel, aucune connexion réelle. */
(function (G) {
'use strict';
const X = G.AWS1; const Q = X.q; const { clone } = X.util;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = n => String(n).padStart(2, '0');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const fdt = t => { if (!t) return '–'; const d = new Date(t); return `${pad(d.getDate())} ${MOIS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} (UTC+01:00)`; };
const usd = n => (n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
const acctFmt = a => a.replace(/(\d{4})(\d{4})(\d{4})/, '$1-$2-$3');
X.esc = esc; X.fmt = X.fmt || {}; X.fmt.fdt = fdt;

// ===================================================================== icônes (traits fins, 16 px, dessinées pour Uptime)
const IC = {
  grid: '<rect x="2" y="2" width="4" height="4" rx=".6"/><rect x="10" y="2" width="4" height="4" rx=".6"/><rect x="2" y="10" width="4" height="4" rx=".6"/><rect x="10" y="10" width="4" height="4" rx=".6"/>',
  search: '<circle cx="7" cy="7" r="4.6"/><path d="M10.5 10.5 14 14"/>', shell: '<rect x="1.6" y="2.6" width="12.8" height="10.8" rx="1.4"/><path d="m4.4 6.4 2 1.8-2 1.8M8 10.4h3.4"/>',
  bell: '<path d="M4 11.5V7.2a4 4 0 0 1 8 0v4.3l1.2 1.2H2.8z"/><path d="M6.6 14.2a1.5 1.5 0 0 0 2.8 0"/>', help: '<circle cx="8" cy="8" r="6.2"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.4"/><circle cx="8" cy="11.6" r=".3"/>',
  gear: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M3.5 12.5l1.1-1.1M11.4 4.6l1.1-1.1"/>',
  caret: '<path d="m4 6 4 4 4-4"/>', caretr: '<path d="m6 4 4 4-4 4"/>', menu: '<path d="M2 4h12M2 8h12M2 12h12"/>', close: '<path d="m3.5 3.5 9 9M12.5 3.5l-9 9"/>',
  ext: '<path d="M9 2.5h4.5V7M13.5 2.5 7 9M11.5 9.5v4h-9v-9h4"/>', copy: '<rect x="5" y="5" width="8.5" height="8.5" rx="1"/><path d="M3 10.5H2.5v-8h8V3"/>', refresh: '<path d="M13.2 7.5A5.3 5.3 0 1 1 11.6 4"/><path d="M13 1.8V5H9.8"/>',
  ok: '<circle cx="8" cy="8" r="6.2"/><path d="m5.2 8.2 1.9 1.9 3.8-4"/>', err: '<circle cx="8" cy="8" r="6.2"/><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4"/>', warn: '<path d="M8 1.8 14.6 13.6H1.4z"/><path d="M8 6v3.6M8 11.6v.2"/>',
  info: '<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4M8 4.8v.2"/>', pend: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.4 1.6"/>', stop: '<circle cx="8" cy="8" r="6.2"/><path d="M5.6 8h4.8"/>',
  star: '<path d="m8 1.8 1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>',
  user: '<circle cx="8" cy="5.4" r="2.8"/><path d="M2.6 14c.6-2.9 2.8-4.3 5.4-4.3s4.8 1.4 5.4 4.3"/>', key: '<circle cx="5" cy="10.5" r="2.8"/><path d="m7 8.5 5.5-5.5M10.5 5l1.6 1.6M9 6.5l1.2 1.2"/>', 
  upload: '<path d="M8 11V2.5M4.8 5.6 8 2.4l3.2 3.2M2.5 11v2.5h11V11"/>', file: '<path d="M3.5 1.8h5.6l3.4 3.4v9H3.5z"/><path d="M9 1.8v3.6h3.5"/>',
  route: '<circle cx="3.5" cy="12.5" r="1.6"/><circle cx="12.5" cy="3.5" r="1.6"/><path d="M5 12.5h4a2.5 2.5 0 0 0 0-5H7a2.5 2.5 0 0 1 0-5h4"/>', 
  max: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>', min: '<path d="M2.5 9.5h4v4M13.5 6.5h-4v-4"/>',
};
const ic = (n, cls = '') => `<svg class="aws-ic ${cls}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${IC[n] || IC.info}</svg>`;
X.ic = ic;

// ===================================================================== composants Cloudscape
const h = {
  btn: (t, o = {}) => `<button type="button" class="aws-btn ${o.primary ? 'pri' : ''} ${o.link ? 'lnk' : ''} ${o.icon && !t ? 'ico' : ''} ${o.cls || ''}" ${o.a ? `data-a="${o.a}"` : ''} ${o.go ? `data-go="${esc(o.go)}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.disabled ? 'disabled' : ''} ${o.label ? `aria-label="${esc(o.label)}"` : ''}>${o.icon ? ic(o.icon) : ''}${t ? `<span>${t}</span>` : ''}${o.caret ? ic('caret', 'sm') : ''}${o.ext ? ic('ext', 'sm') : ''}</button>`,
  link: (t, go, ext) => `<a class="aws-a" ${go ? `data-go="${esc(go)}"` : ''} tabindex="0" role="link">${t}${ext ? ' ' + ic('ext', 'sm') : ''}</a>`,
  info: (x) => `<a class="aws-info" data-a="info" data-x="${esc(x || '')}" tabindex="0" role="button">Info</a>`,
  header: (t, o = {}) => `<div class="aws-hd ${o.cls || ''}"><div class="aws-hd-l"><h1>${t}${o.counter != null ? ` <span class="aws-cnt">(${o.counter})</span>` : ''}${o.info !== false ? ' ' + h.info(o.info) : ''}</h1>${o.desc ? `<p class="aws-hdd">${o.desc}</p>` : ''}</div>${o.actions ? `<div class="aws-hd-a">${o.actions}</div>` : ''}</div>`,
  box: (t, body, o = {}) => `<section class="aws-box ${o.cls || ''}">${t ? `<div class="aws-boxh"><div><h2>${t}${o.counter != null ? ` <span class="aws-cnt">(${o.counter})</span>` : ''}${o.info ? ' ' + h.info(o.info) : ''}</h2>${o.desc ? `<p class="aws-boxd">${o.desc}</p>` : ''}</div>${o.actions ? `<div class="aws-boxa">${o.actions}</div>` : ''}</div>` : ''}<div class="aws-boxb ${o.flush ? 'flush' : ''}">${body}</div>${o.foot ? `<div class="aws-boxf">${o.foot}</div>` : ''}</section>`,
  kv: (cols) => `<div class="aws-kv" style="--n:${cols.length}">${cols.map(c => `<div class="aws-kvc">${c.map(([k, v]) => `<div class="aws-kvi"><div class="aws-kvk">${k}</div><div class="aws-kvv">${v == null || v === '' ? '–' : v}</div></div>`).join('')}</div>`).join('')}</div>`,
  st: (kind, t) => `<span class="aws-st ${kind}">${ic({ ok: 'ok', err: 'err', warn: 'warn', info: 'info', pend: 'pend', stop: 'stop', off: 'stop' }[kind] || 'info')}<span>${t}</span></span>`,
  alert: (kind, body, title, o = {}) => `<div class="aws-alert ${kind}" role="${kind === 'err' ? 'alert' : 'status'}">${ic({ ok: 'ok', err: 'err', warn: 'warn', info: 'info' }[kind] || 'info')}<div class="aws-alertb">${title ? `<b>${title}</b>` : ''}<div>${body}</div></div>${o.action ? `<div class="aws-alerta">${o.action}</div>` : ''}</div>`,
  copy: (t) => `<span class="aws-copy"><button type="button" class="aws-cpb" data-a="copy" data-x="${esc(t)}" aria-label="Copier">${ic('copy', 'sm')}</button><span>${esc(t)}</span></span>`,
  field: (label, ctl, o = {}) => `<div class="aws-field ${o.cls || ''}"><label class="aws-lbl">${label}${o.opt ? ' <i>- facultatif</i>' : ''}${o.info ? ' ' + h.info(o.info) : ''}</label>${o.desc ? `<div class="aws-fdesc">${o.desc}</div>` : ''}<div class="aws-ctl">${ctl}</div>${o.err ? `<div class="aws-ferr">${ic('err', 'sm')}${o.err}</div>` : ''}${o.hint ? `<div class="aws-fhint">${o.hint}</div>` : ''}</div>`,
  input: (k, v, o = {}) => `<input class="aws-in ${o.mono ? 'mono' : ''} ${o.err ? 'bad' : ''}" data-k="${k}" value="${esc(v == null ? '' : v)}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} type="${o.type || 'text'}" ${o.rr ? 'data-rr="1"' : ''} ${o.disabled ? 'disabled' : ''} autocomplete="off" spellcheck="false" ${o.label ? `aria-label="${esc(o.label)}"` : ''}>`,
  select: (k, v, opts, o = {}) => `<span class="aws-sel"><select class="aws-in" data-k="${k}" ${o.rr !== false ? 'data-rr="1"' : ''} ${o.disabled ? 'disabled' : ''} ${o.label ? `aria-label="${esc(o.label)}"` : ''}>${o.ph ? `<option value="" ${!v ? 'selected' : ''} disabled>${esc(o.ph)}</option>` : ''}${opts.map(op => { const [val, lab] = Array.isArray(op) ? op : [op, op]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>${ic('caret', 'sm')}</span>`,
  radios: (k, v, opts, o = {}) => `<div class="aws-radios ${o.tiles ? 'tiles' : ''} ${o.row ? 'row' : ''}" role="radiogroup">${opts.map(([val, lab, desc]) => `<label class="aws-radio ${String(val) === String(v) ? 'on' : ''}"><input type="radio" name="r-${k}" data-k="${k}" value="${esc(val)}" data-rr="1" ${String(val) === String(v) ? 'checked' : ''}><span class="aws-rdot"></span><span><b>${lab}</b>${desc ? `<small>${desc}</small>` : ''}</span></label>`).join('')}</div>`,
  check: (k, on, lab, desc, o = {}) => `<label class="aws-check ${o.cls || ''}"><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''} ${o.rr !== false ? 'data-rr="1"' : ''} ${o.disabled ? 'disabled' : ''}><span class="aws-cbox">${ic('ok')}</span><span><span class="aws-cl">${lab}</span>${desc ? `<small>${desc}</small>` : ''}</span></label>`,
  textarea: (k, v, o = {}) => `<textarea class="aws-in aws-ta ${o.code ? 'code' : ''}" data-k="${k}" rows="${o.rows || 6}" spellcheck="false" ${o.label ? `aria-label="${esc(o.label)}"` : ''}>${esc(v || '')}</textarea>`,
  tabs: (id, tabs, active) => `<div class="aws-tabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" class="aws-tab ${k === active ? 'on' : ''}" aria-selected="${k === active}" data-tab="${id}" data-x="${k}">${t}</button>`).join('')}</div>`,
  steps: (list, cur) => `<nav class="aws-steps" aria-label="Étapes">${list.map((t, i) => `<div class="aws-step ${i === cur ? 'on' : i < cur ? 'done' : ''}"><small>Étape ${i + 1}${i ? '' : ''}</small><b>${t}</b></div>`).join('')}</nav>`,
  badge: (t, kind = '') => `<span class="aws-badge ${kind}">${t}</span>`,
  empty: (t, d, act) => `<div class="aws-empty"><b>${t}</b>${d ? `<p>${d}</p>` : ''}${act || ''}</div>`,
  code: (t) => `<pre class="aws-code">${esc(t)}</pre>`,
};
X.h = h;
// tableau : o = { id, cols:[{t, r(o), w?}], rows, key(o), sel: 'single'|'multi'|null, filterPh, title, counter, actions, empty, desc, info }
function table(V, o) {
  const st = V.tbl(o.id); const q = (st.q || '').toLowerCase();
  let rows = o.rows; if (q) rows = rows.filter(r => (o.text ? o.text(r) : JSON.stringify(r)).toLowerCase().includes(q));
  const key = o.key || (r => r.id); const sel = o.sel ? (st.sel || []) : [];
  const per = o.per || 25, pages = Math.max(1, Math.ceil(rows.length / per)); const pg = Math.min(st.pg || 1, pages); const shown = rows.slice((pg - 1) * per, pg * per);
  const head = `<tr>${o.sel ? `<th class="aws-thsel">${o.sel === 'multi' ? `<label class="aws-check sm"><input type="checkbox" data-tsall="${o.id}" ${shown.length && shown.every(r => sel.includes(key(r))) ? 'checked' : ''} aria-label="Tout sélectionner"><span class="aws-cbox">${ic('ok')}</span></label>` : ''}</th>` : ''}${o.cols.map(c => `<th ${c.w ? `style="width:${c.w}"` : ''}>${c.t}</th>`).join('')}</tr>`;
  const body = shown.length ? shown.map(r => { const k = key(r); const on = sel.includes(k); return `<tr class="${on ? 'sel' : ''}" ${o.sel ? `data-trow="${o.id}" data-k="${esc(k)}"` : ''}>${o.sel ? `<td class="aws-tdsel">${o.sel === 'multi' ? `<label class="aws-check sm"><input type="checkbox" ${on ? 'checked' : ''} tabindex="-1" aria-label="Sélectionner"><span class="aws-cbox">${ic('ok')}</span></label>` : `<span class="aws-rsel ${on ? 'on' : ''}"></span>`}</td>` : ''}${o.cols.map(c => `<td>${c.r(r)}</td>`).join('')}</tr>`; }).join('') : `<tr><td colspan="${o.cols.length + (o.sel ? 1 : 0)}" class="aws-tdempty">${o.empty || h.empty('Aucune ressource', 'Aucune ressource à afficher.')}</td></tr>`;
  const tools = `<div class="aws-ttools"><div class="aws-tfilter">${ic('search', 'sm')}<input class="aws-in" data-tq="${o.id}" value="${esc(st.q || '')}" placeholder="${esc(o.filterPh || 'Rechercher')}" aria-label="${esc(o.filterPh || 'Rechercher')}" autocomplete="off" spellcheck="false"></div>${o.tools || ''}<div class="aws-pg"><button type="button" data-tpg="${o.id}" data-x="${pg - 1}" ${pg <= 1 ? 'disabled' : ''} aria-label="Page précédente">${ic('caret', 'sm l')}</button><span class="on">${pg}</span>${pages > 1 ? `<span>/ ${pages}</span>` : ''}<button type="button" data-tpg="${o.id}" data-x="${pg + 1}" ${pg >= pages ? 'disabled' : ''} aria-label="Page suivante">${ic('caret', 'sm r')}</button><button type="button" class="aws-tset" data-a="noop" aria-label="Préférences">${ic('gear', 'sm')}</button></div></div>`;
  const bodyHtml = `${o.noFilter ? '' : tools}<div class="aws-tw"><table class="aws-t ${o.sel ? 'selectable' : ''}">${'<thead>' + head + '</thead>'}<tbody>${body}</tbody></table></div>`;
  return h.box(o.title || '', bodyHtml, { counter: o.counter != null ? o.counter : o.title ? (sel.length && o.sel === 'multi' ? `${sel.length}/${o.rows.length}` : o.rows.length) : null, actions: o.actions, desc: o.desc, info: o.info, flush: true, cls: 'aws-tbox' });
}
X.table = table;

// ===================================================================== services, navigation, recherche
const SERVICES = [
  { k: 'ec2', n: 'EC2', d: 'Serveurs virtuels dans le cloud', cat: 'Calcul', go: 'ec2', kw: 'instance serveur ami machine virtuelle' },
  { k: 's3', n: 'S3', d: 'Stockage évolutif dans le cloud', cat: 'Stockage', go: 's3', kw: 'compartiment bucket objet stockage' },
  { k: 'vpc', n: 'VPC', d: 'Ressources cloud isolées', cat: 'Mise en réseau et diffusion de contenu', go: 'vpc', kw: 'réseau sous-réseau subnet routage passerelle nat acl' },
  { k: 'iam', n: 'IAM', d: 'Gérer l\'accès aux ressources AWS', cat: 'Sécurité, identité et conformité', go: 'iam', kw: 'utilisateur groupe rôle stratégie mfa accès' },
  { k: 'sso', n: 'IAM Identity Center', d: 'Gérer l\'accès des employés à plusieurs comptes AWS et applications', cat: 'Sécurité, identité et conformité', go: 'na/IAM Identity Center', kw: 'sso fédération entra' },
  { k: 'cw', n: 'CloudWatch', d: 'Surveiller les ressources et les applications', cat: 'Gestion et gouvernance', go: 'cw', kw: 'alarme métrique supervision logs' },
  { k: 'cs', n: 'CloudShell', d: 'Shell dans le navigateur', cat: 'Outils pour développeurs', go: '@cloudshell', kw: 'cli terminal ligne de commande' },
  { k: 'bill', n: 'Billing and Cost Management', d: 'Afficher et payer les factures, analyser et gérer les coûts', cat: 'Gestion des coûts financiers dans le cloud', go: 'bill', kw: 'facture coût facturation budget' },
  { k: 'budgets', n: 'AWS Budgets', d: 'Définir des budgets de coûts et d\'utilisation personnalisés', cat: 'Gestion des coûts financiers dans le cloud', go: 'bill/budgets', kw: 'budget alerte dépense' },
  { k: 'ct', n: 'CloudTrail', d: 'Suivre l\'activité des utilisateurs et l\'utilisation des API', cat: 'Gestion et gouvernance', go: 'na/CloudTrail', kw: 'audit journal' },
  { k: 'rds', n: 'Aurora and RDS', d: 'Base de données relationnelle gérée', cat: 'Base de données', go: 'na/Aurora and RDS', kw: 'mysql postgres sql' },
  { k: 'lambda', n: 'Lambda', d: 'Exécuter du code sans se soucier des serveurs', cat: 'Calcul', go: 'na/Lambda', kw: 'serverless fonction' },
];
const FEATURES = [
  ['Utilisateurs', 'IAM', 'iam/users'], ['Groupes d\'utilisateurs', 'IAM', 'iam/groups'], ['Rôles', 'IAM', 'iam/roles'], ['Stratégies', 'IAM', 'iam/policies'], ['Simulateur de stratégie', 'IAM', 'iam/sim'],
  ['Instances', 'EC2', 'ec2/instances'], ['Groupes de sécurité', 'EC2', 'ec2/sgs'], ['Paires de clés', 'EC2', 'ec2/keys'], ['Adresses IP Elastic', 'EC2', 'ec2/eips'], ['Lancer une instance', 'EC2', 'ec2/launch'],
  ['Vos VPC', 'VPC', 'vpc/vpcs'], ['Sous-réseaux', 'VPC', 'vpc/subnets'], ['Tables de routage', 'VPC', 'vpc/rts'], ['Passerelles Internet', 'VPC', 'vpc/igws'], ['Passerelles NAT', 'VPC', 'vpc/nats'], ['ACL réseau', 'VPC', 'vpc/nacls'], ['Analyseur d\'accessibilité', 'VPC', 'vpc/reach'],
  ['Compartiments', 'S3', 's3'], ['Blocage de l\'accès public (compte)', 'S3', 's3/bpa'], ['Alarmes', 'CloudWatch', 'cw'], ['Budgets', 'Billing and Cost Management', 'bill/budgets'], ['Préférences de facturation', 'Billing and Cost Management', 'bill/prefs'],
];
const NAVS = {
  iam: { t: 'Identity and Access Management (IAM)', items: [['iam', 'Tableau de bord'], ['§', 'Gestion des accès'], ['iam/groups', 'Groupes d\'utilisateurs'], ['iam/users', 'Utilisateurs'], ['iam/roles', 'Rôles'], ['iam/policies', 'Stratégies'], ['na/Fournisseurs d\'identité', 'Fournisseurs d\'identité'], ['na/Paramètres du compte', 'Paramètres du compte'], ['na/Gestion des accès racine', 'Gestion des accès racine'], ['§', 'Rapports d\'accès'], ['na/Analyseur d\'accès', 'Analyseur d\'accès'], ['na/Accès externe', '\u2003Accès externe'], ['na/Accès non utilisé', '\u2003Accès non utilisé'], ['na/Paramètres de l\'analyseur', '\u2003Paramètres de l\'analyseur'], ['na/Rapport sur les informations d\'identification', 'Rapport sur les informations d\'identification'], ['na/Activité de l\'organisation', 'Activité de l\'organisation'], ['na/Stratégies de contrôle des services', 'Stratégies de contrôle des services'], ['§', 'Outils'], ['iam/sim', 'Simulateur de stratégie'], ['§', 'Ressources connexes'], ['na/IAM Identity Center', 'IAM Identity Center ↗'], ['na/AWS Organizations', 'AWS Organizations ↗']] },
  ec2: { t: 'EC2', items: [['ec2', 'Tableau de bord'], ['na/Vue globale EC2', 'Vue globale EC2 ↗'], ['na/Événements', 'Événements'], ['na/Console-to-Code', 'Console-to-Code'], ['§', 'Instances'], ['ec2/instances', 'Instances'], ['na/Types d\'instances', 'Types d\'instances'], ['na/Modèles de lancement', 'Modèles de lancement'], ['na/Demandes Spot', 'Demandes Spot'], ['na/Savings Plans', 'Savings Plans'], ['na/Instances réservées', 'Instances réservées'], ['na/Hôtes dédiés', 'Hôtes dédiés'], ['na/Réservations de capacité', 'Réservations de capacité'], ['§', 'Images'], ['ec2/amis', 'AMI'], ['ec2/amis', 'Catalogue d\'AMI'], ['§', 'Elastic Block Store'], ['na/Volumes', 'Volumes'], ['na/Instantanés', 'Instantanés'], ['na/Gestionnaire de cycle de vie', 'Gestionnaire de cycle de vie'], ['§', 'Réseau et sécurité'], ['ec2/sgs', 'Groupes de sécurité'], ['ec2/eips', 'Adresses IP Elastic'], ['na/Groupes de placement', 'Groupes de placement'], ['ec2/keys', 'Paires de clés'], ['na/Interfaces réseau', 'Interfaces réseau'], ['§', 'Équilibrage de charge'], ['na/Équilibreurs de charge', 'Équilibreurs de charge'], ['na/Groupes cibles', 'Groupes cibles'], ['na/Trust Stores', 'Trust Stores'], ['§', 'Auto Scaling'], ['na/Groupes Auto Scaling', 'Groupes Auto Scaling'], ['§', 'Paramètres'], ['na/Paramètres EC2', 'Paramètres']] },
  vpc: { t: 'Tableau de bord VPC', items: [['vpc', 'Tableau de bord VPC'], ['§', 'Cloud privé virtuel'], ['vpc/vpcs', 'Vos VPC'], ['vpc/subnets', 'Sous-réseaux'], ['vpc/rts', 'Tables de routage'], ['vpc/igws', 'Passerelles Internet'], ['na/Passerelles Internet de sortie uniquement', 'Passerelles Internet de sortie uniquement'], ['na/Passerelles d\'opérateur', 'Passerelles d\'opérateur'], ['na/Ensembles d\'options DHCP', 'Ensembles d\'options DHCP'], ['ec2/eips', 'IP Elastic'], ['na/Listes de préfixes gérées', 'Listes de préfixes gérées'], ['na/Points de terminaison', 'Points de terminaison'], ['na/Services de point de terminaison', 'Services de point de terminaison'], ['vpc/nats', 'Passerelles NAT'], ['na/Connexions d\'appairage', 'Connexions d\'appairage'], ['§', 'Sécurité'], ['vpc/nacls', 'ACL réseau'], ['ec2/sgs', 'Groupes de sécurité'], ['na/Blocage de l\'accès public au VPC', 'Blocage de l\'accès public'], ['§', 'Analyse réseau'], ['vpc/reach', 'Analyseur d\'accessibilité'], ['na/Network Access Analyzer', 'Network Access Analyzer'], ['§', 'Réseau privé virtuel (VPN)'], ['na/Passerelles client', 'Passerelles client'], ['na/Passerelles réseau privé virtuel', 'Passerelles réseau privé virtuel'], ['na/Connexions Site-to-Site VPN', 'Connexions Site-to-Site VPN'], ['na/Points de terminaison Client VPN', 'Points de terminaison Client VPN'], ['§', 'Transit Gateways'], ['na/Passerelles de transit', 'Passerelles de transit'], ['na/Attachements de passerelle de transit', 'Attachements de passerelle de transit'], ['na/Tables de routage de passerelle de transit', 'Tables de routage de passerelle de transit']] },
  s3: { t: 'Amazon S3', items: [['s3', 'Compartiments à usage général'], ['na/Compartiments de répertoire', 'Compartiments de répertoire'], ['na/Compartiments de tables', 'Compartiments de tables'], ['na/Compartiments vectoriels', 'Compartiments vectoriels'], ['na/Points d\'accès', 'Points d\'accès'], ['§', 'Paramètres'], ['s3/bpa', 'Paramètres de blocage de l\'accès public pour ce compte'], ['§', 'Storage Lens'], ['na/Tableaux de bord', 'Tableaux de bord'], ['na/IAM Access Analyzer for S3', 'IAM Access Analyzer for S3']] },
  cw: { t: 'CloudWatch', items: [['na/Tableaux de bord CloudWatch', 'Tableaux de bord'], ['§', 'Alarmes'], ['cw', 'Toutes les alarmes'], ['na/Journaux', 'Journaux'], ['na/Métriques', 'Métriques'], ['na/Application Signals', 'Application Signals']] },
  bill: { t: 'Billing and Cost Management', items: [['bill', 'Accueil'], ['§', 'Facturation et paiements'], ['na/Factures', 'Factures'], ['na/Paiements', 'Paiements'], ['na/Crédits', 'Crédits'], ['§', 'Analyse des coûts et de l\'utilisation'], ['na/Cost Explorer', 'Cost Explorer'], ['§', 'Budgets et planification'], ['bill/budgets', 'Budgets'], ['§', 'Préférences et paramètres'], ['bill/prefs', 'Préférences de facturation']] },
};
// URL affichée dans la barre d'adresse du cadre
function urlOf(L, r) {
  const reg = L.region; const p = r.split('/');
  switch (p[0]) {
    case 'home': return `${reg}.console.aws.amazon.com/console/home?region=${reg}`;
    case 'iam': return `us-east-1.console.aws.amazon.com/iam/home?region=${reg}#/${p[1] === 'user' ? 'users/details/' + p[2] : p[1] === 'group' ? 'groups/details/' + p[2] : p[1] === 'policy' ? 'policies/details/' + encodeURIComponent(p.slice(2).join('/')) : p[1] === 'root' ? 'security_credentials' : p[1] || 'home'}`;
    case 'ec2': return `${reg}.console.aws.amazon.com/ec2/home?region=${reg}#${{ instances: 'Instances:', instance: 'InstanceDetails:instanceId=' + (p[2] || ''), launch: 'LaunchInstances:', sgs: 'SecurityGroups:', sg: 'SecurityGroup:groupId=' + (p[2] || ''), keys: 'KeyPairs:', eips: 'Addresses:', amis: 'AMICatalog:' }[p[1]] || 'Home:'}`;
    case 'vpc': return `${reg}.console.aws.amazon.com/vpcconsole/home?region=${reg}#${{ vpcs: 'vpcs:', new: 'CreateVpc:createMode=vpcWithResources', subnets: 'subnets:', subnet: 'SubnetDetails:subnetId=' + (p[2] || ''), rts: 'RouteTables:', rt: 'RouteTableDetails:RouteTableId=' + (p[2] || ''), igws: 'igws:', nats: 'NatGateways:', nacls: 'acls:', nacl: 'NetworkAclDetails:networkAclId=' + (p[2] || ''), reach: 'ReachabilityAnalyzer:' }[p[1]] || 'Home:'}`;
    case 's3': return p[1] === 'b' ? `${reg}.console.aws.amazon.com/s3/buckets/${p[2]}?region=${(Q.bucket(L, p[2]) || {}).region || reg}&tab=${p[3] || 'objects'}` : p[1] === 'new' ? `${reg}.console.aws.amazon.com/s3/bucket/create?region=${reg}` : p[1] === 'bpa' ? `${reg}.console.aws.amazon.com/s3/settings?region=${reg}` : `${reg}.console.aws.amazon.com/s3/buckets?region=${reg}`;
    case 'cw': return `${reg}.console.aws.amazon.com/cloudwatch/home?region=${reg}#alarmsV2:${p[1] === 'new' ? 'create' : ''}`;
    case 'bill': return `us-east-1.console.aws.amazon.com/costmanagement/home#/${p[1] === 'budgets' ? 'budgets' : p[1] === 'prefs' ? 'billing/preferences' : p[1] === 'newbudget' ? 'budgets/create' : 'home'}`;
    default: return `${reg}.console.aws.amazon.com/console/home?region=${reg}`;
  }
}
X.urlOf = urlOf;
const svcOf = r => { const s = r.split('/')[0]; return s === 'na' ? null : NAVS[s] ? s : null; };
const GLOBAL_SVC = ['iam', 's3', 'bill'];

// ===================================================================== montage
const PAGES = []; // [regex, fn(V, m)]
X.page = (re, fn) => PAGES.push([re, fn]);
X.ACTIONS = {};
const A = X.ACTIONS;
X.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { f: {}, tb: {}, tabs: {}, menu: null, flash: [], notifs: [], dlg: null, nav: true, cs: false, csLines: [], csHist: [], csPos: -1, gq: '', recent: [] };
  const root = document.createElement('div'); root.className = 'aws'; el.innerHTML = ''; el.appendChild(root); if ((el.clientWidth || 1200) < 760) ui.nav = false;
  const V = { L, ui, ctx, h, X, Q, root };
  V.route = () => L.ui.route;
  V.f = (k, init) => { if (ui.f[k] == null) ui.f[k] = typeof init === 'function' ? init() : clone(init || {}); return ui.f[k]; };
  V.tbl = id => ui.tb[id] = ui.tb[id] || { q: '', sel: [], pg: 1 };
  V.sel = id => (V.tbl(id).sel || []);
  V.tab = (id, def) => ui.tabs[id] || def;
  V.go = (r, o = {}) => { if (r === '@cloudshell') { openCs(); return; } ui.menu = null; if (!o.keepFlash) ui.flash = ui.flash.filter(f => f.sticky); L.ui.route = r; const s = svcOf(r); if (s && !ui.recent.includes(s)) { ui.recent.unshift(s); ui.recent = ui.recent.slice(0, 6); } if (!o.keepForm) { for (const k of Object.keys(ui.f)) if (k.startsWith('~')) delete ui.f[k]; } render(); emitUrl(); ctx.changed && ctx.changed(); const c = root.querySelector('.aws-main'); if (c) c.scrollTop = 0; };
  V.flash = (kind, title, body, o = {}) => { ui.flash = [{ id: Math.random().toString(36).slice(2), kind, title, body, sticky: !!o.sticky }].concat(ui.flash.filter(f => !o.replace)).slice(0, 3); ui.notifs.unshift({ kind, title, body, t: X.now(L) }); ui.notifs = ui.notifs.slice(0, 30); };
  V.act = (op, a, ok) => { try { const r = X.act(L, op, a); if (ok) V.flash('ok', typeof ok === 'function' ? ok(r) : ok); ctx.changed && ctx.changed(); return r === undefined ? true : r; } catch (e) { if (!(e instanceof X.AwsError) && !/Opération/.test(e.message)) console.error(e); V.flash('err', e instanceof X.AwsError ? (e.http === 403 ? 'Vous n\'êtes pas autorisé à effectuer cette opération.' : 'Échec de l\'opération') : 'Échec de l\'opération', esc(e instanceof X.AwsError ? `${e.code} : ${e.message}` : e.message)); render(); return null; } };
  V.render = () => render();
  V.dialog = d => { ui.dlg = d; render(); };
  V.event = (name, data = {}) => { if (!L.events.some(e => e.name === name && Object.keys(data).every(k => e[k] === data[k]))) { try { X.act(L, 'event', Object.assign({ name }, data)); } catch (e) { /* */ } ctx.changed && ctx.changed(); } };
  V.set = (path, val) => { const ks = path.split('.'); let o = ui.f; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = val; };
  V.get = (path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ui.f);
  V.whoLabel = () => L.who.type === 'root' ? 'Compte racine' : L.who.name;
  const emitUrl = () => { ctx.setUrl && ctx.setUrl(urlOf(L, L.ui.route)); };

  function pageOf(r) {
    for (const [re, fn] of PAGES) { const m = re.exec(r); if (m) { try { return fn(V, m) || null; } catch (e) { console.error(e); return { body: h.alert('err', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)) }; } } }
    return { body: h.box('', h.empty('Page introuvable', 'Cette page n\'existe pas dans la console simulée.', h.btn('Accueil de la console', { go: 'home' }))) };
  }
  function topHTML() {
    const reg = svcOf(L.ui.route); const global = GLOBAL_SVC.includes(reg);
    const sugg = ui.gq.trim().length > 0 ? search(ui.gq) : null; const n = ui.notifs.length;
    return `<header class="aws-top">
      <button type="button" class="aws-tb aws-svcbtn" data-a="menu" data-x="services" aria-expanded="${ui.menu === 'services'}" aria-label="Services">${ic('grid')}</button>
      <div class="aws-gs">${ic('search', 'sm')}<input type="search" data-gq="1" value="${esc(ui.gq)}" placeholder="Rechercher" aria-label="Rechercher des services, des fonctionnalités, des blogs et de la documentation" autocomplete="off" spellcheck="false"><kbd>[Alt+S]</kbd>${sugg ? `<div class="aws-gsugg" role="listbox">${sugg}</div>` : ''}</div>
      <span class="aws-sim" title="Console simulée dans Uptime : aucune donnée réelle, aucune connexion à AWS.">Simulation</span>
      <div class="aws-topr">
        <button type="button" class="aws-tb" data-a="cs" aria-label="AWS CloudShell" title="CloudShell">${ic('shell')}</button>
        <button type="button" class="aws-tb" data-a="menu" data-x="notifs" aria-label="Notifications">${ic('bell')}${n ? `<i class="aws-dot">${Math.min(9, n)}</i>` : ''}</button>
        <button type="button" class="aws-tb" data-a="menu" data-x="help" aria-label="Aide">${ic('help')}</button>
        <button type="button" class="aws-tb" data-a="menu" data-x="settings" aria-label="Paramètres">${ic('gear')}</button>
        <button type="button" class="aws-tb aws-tbt ${global ? 'dim' : ''}" data-a="menu" data-x="region" aria-label="Région">${global ? 'Global' : esc(X.regionName(L.region))}${ic('caret', 'sm')}</button>
        <button type="button" class="aws-tb aws-tbt" data-a="menu" data-x="account" aria-label="Compte">${esc(L.who.type === 'root' ? 'Aurora Sport' : L.who.name + ' @ ' + acctFmt(X.ACCT))}${ic('caret', 'sm')}</button>
      </div>${menuHTML()}</header>
      <div class="aws-fav">${ic('star', 'sm')}${['ec2', 'vpc', 's3', 'iam', 'cw', 'bill'].map(k => { const s = SERVICES.find(x => x.k === k); return `<button type="button" data-go="${s.go}" class="aws-favb">${svcIcon(k)}<span>${s.n === 'Billing and Cost Management' ? 'Billing' : s.n}</span></button>`; }).join('')}</div>`;
  }
  function menuHTML() {
    const m = ui.menu; if (!m) return '';
    if (m === 'services') { const cats = [...new Set(SERVICES.map(s => s.cat))]; return `<div class="aws-dd aws-ddsvc" role="menu"><div class="aws-ddsl"><b>Récemment consultés</b>${(ui.recent.length ? ui.recent : ['ec2', 'vpc', 's3']).map(k => { const s = SERVICES.find(x => x.k === k); return s ? `<button type="button" data-go="${s.go}">${svcIcon(k)}<span>${s.n}</span></button>` : ''; }).join('')}<b>Favoris</b>${['ec2', 'vpc', 's3', 'iam'].map(k => { const s = SERVICES.find(x => x.k === k); return `<button type="button" data-go="${s.go}">${svcIcon(k)}<span>${s.n}</span></button>`; }).join('')}</div><div class="aws-ddsr">${cats.map(c => `<div class="aws-ddcat"><h4>${c}</h4>${SERVICES.filter(s => s.cat === c).map(s => `<button type="button" data-go="${s.go}">${svcIcon(s.k)}<span><b>${s.n}</b><small>${s.d}</small></span></button>`).join('')}</div>`).join('')}</div></div>`; }
    if (m === 'region') { const svc = svcOf(L.ui.route); if (GLOBAL_SVC.includes(svc)) return `<div class="aws-dd aws-ddr" role="menu"><p class="aws-ddnote">${svc === 'iam' ? 'IAM' : svc === 's3' ? 'La liste des compartiments S3' : 'La facturation'} ne nécessite pas de sélection de région : la console affiche les ressources de toutes les régions.</p></div>`; return `<div class="aws-dd aws-ddr" role="menu">${[['Amérique du Nord', ['us-east-1', 'us-east-2', 'us-west-2']], ['Europe', ['eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-central-1', 'eu-south-2', 'eu-north-1']], ['Asie-Pacifique', ['ap-northeast-1']]].map(([g, rs]) => `<b>${g}</b>${rs.map(r => `<button type="button" data-a="region" data-x="${r}" class="${r === L.region ? 'on' : ''}"><span>${esc(X.regionName(r))}</span><code>${r}</code></button>`).join('')}`).join('')}<div class="aws-ddfoot">${h.link('Gérer les régions', 'na/Gérer les régions')}</div></div>`; }
    if (m === 'account') { const users = L.iam.users.filter(u => u.console); return `<div class="aws-dd aws-dda" role="menu"><div class="aws-ddacc"><div><small>ID de compte</small><b>${acctFmt(X.ACCT)} ${h.copy(X.ACCT).replace(/<span>[^<]*<\/span><\/span>$/, '</span>')}</b></div><div><small>${L.who.type === 'root' ? 'Compte racine' : 'Utilisateur IAM'}</small><b>${esc(L.who.type === 'root' ? L.acct.email : L.who.name)}</b></div></div><button type="button" data-go="na/Compte">Compte</button><button type="button" data-go="na/Organisation">Organisation</button><button type="button" data-go="na/Service Quotas">Service Quotas</button><button type="button" data-go="bill">Billing and Cost Management</button><button type="button" data-go="iam/root">Informations d'identification de sécurité</button><div class="aws-ddsep"></div><div class="aws-ddlab">${ic('user', 'sm')}Outil du labo : se connecter avec une autre identité</div><button type="button" data-a="switch" data-x="root" class="${L.who.type === 'root' ? 'on' : ''}">Utilisateur racine (${esc(L.acct.email)})</button>${users.map(u => `<button type="button" data-a="switch" data-x="${esc(u.name)}" class="${L.who.name === u.name ? 'on' : ''}">Utilisateur IAM ${esc(u.name)}</button>`).join('')}${users.length ? '' : '<p class="aws-ddnote">Aucun utilisateur IAM avec accès console pour l\'instant.</p>'}<div class="aws-ddsep"></div><button type="button" data-a="noop">Ajouter une session</button><button type="button" data-a="noop" class="aws-out">Se déconnecter</button></div>`; }
    if (m === 'notifs') return `<div class="aws-dd aws-ddn" role="menu"><b>Notifications</b>${ui.notifs.length ? ui.notifs.map(n => `<div class="aws-ddni ${n.kind}">${ic(n.kind === 'err' ? 'err' : n.kind === 'ok' ? 'ok' : 'info', 'sm')}<span><b>${n.title}</b>${n.body ? `<small>${n.body}</small>` : ''}</span></div>`).join('') : '<p class="aws-ddnote">Aucune notification.</p>'}</div>`;
    if (m === 'help') return `<div class="aws-dd aws-ddh" role="menu"><b>Aide</b><button type="button" data-a="noop">Documentation ${ic('ext', 'sm')}</button><button type="button" data-a="noop">Formation ${ic('ext', 'sm')}</button><button type="button" data-a="noop">Centre de support</button><p class="aws-ddnote">Simulation Uptime : la documentation AWS n'est pas accessible depuis cette console.</p></div>`;
    if (m === 'settings') return `<div class="aws-dd aws-ddh" role="menu"><b>Paramètres de l'utilisateur</b><div class="aws-ddkv"><span>Langue</span><b>Français</b></div><div class="aws-ddkv"><span>Mode visuel</span><b>Suit le thème d'Uptime</b></div><div class="aws-ddkv"><span>Région par défaut</span><b>Europe (Paris)</b></div><button type="button" data-a="noop">Afficher tous les paramètres utilisateur</button></div>`;
    if (m.startsWith('act:')) { const items = (ui.menuItems || []); return ''; }
    return '';
  }
  function search(q) {
    const n = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); const qq = n(q);
    const svcs = SERVICES.filter(s => n(s.n + ' ' + s.d + ' ' + s.kw).includes(qq)).slice(0, 5);
    const feats = FEATURES.filter(f => n(f[0] + ' ' + f[1]).includes(qq)).slice(0, 6);
    if (!svcs.length && !feats.length) return `<div class="aws-gsempty">Aucun résultat pour « ${esc(q)} »</div>`;
    return (svcs.length ? `<b>Services</b>${svcs.map(s => `<button type="button" data-go="${s.go}" role="option">${svcIcon(s.k)}<span><b>${s.n}</b><small>${s.d}</small></span></button>`).join('')}` : '') + (feats.length ? `<b>Fonctionnalités</b>${feats.map(f => `<button type="button" data-go="${f[2]}" role="option"><span class="aws-fi">${ic('caretr', 'sm')}</span><span><b>${f[0]}</b><small>Fonctionnalité de ${f[1]}</small></span></button>`).join('')}` : '');
  }
  function navHTML(svc, route) {
    const N = NAVS[svc]; if (!N) return '';
    const base = route.split('/').slice(0, 2).join('/');
    const cur = N.items.filter(i => i[0] !== '§').map(i => i[0]).filter(k => route === k || (k !== svc && (base === k || route.startsWith(k + '/')))).sort((a, b) => b.length - a.length)[0];
    return `<nav class="aws-side ${ui.nav ? '' : 'closed'}" aria-label="${esc(N.t)}"><div class="aws-sideh"><a data-go="${N.items[0][0]}" class="aws-sidet">${esc(N.t)}</a><button type="button" class="aws-tb" data-a="nav" aria-label="Fermer le volet de navigation">${ic('close', 'sm')}</button></div>${N.items.map(([k, t]) => k === '§' ? `<div class="aws-sides">${t}</div>` : `<a class="aws-sidei ${k === cur ? 'on' : ''}" data-go="${esc(k)}" tabindex="0" role="link">${esc(t)}</a>`).join('')}</nav>`;
  }
  function crumbs(c) { return c && c.length ? `<nav class="aws-bc" aria-label="Fil d'Ariane">${c.map(([t, r], i) => i < c.length - 1 ? `<a data-go="${esc(r)}" tabindex="0" role="link">${esc(t)}</a>${ic('caretr', 'sm')}` : `<span>${esc(t)}</span>`).join('')}</nav>` : ''; }
  function csHTML() {
    if (!ui.cs) return '';
    return `<div class="aws-cs ${ui.csMax ? 'max' : ''}" role="region" aria-label="CloudShell"><div class="aws-csh"><b>CloudShell</b><span class="aws-cstab">${esc(L.region)}</span><span class="aws-csr"><button type="button" class="aws-tb" data-a="csmax" aria-label="Agrandir">${ic(ui.csMax ? 'min' : 'max', 'sm')}</button><button type="button" class="aws-tb" data-a="cs" aria-label="Fermer CloudShell">${ic('close', 'sm')}</button></span></div><div class="aws-csb" tabindex="-1">${ui.csLines.map(l => `<div class="${l.c || ''}">${l.p ? `<span class="aws-csp">${esc(l.p)}</span>` : ''}${esc(l.t) || '&nbsp;'}</div>`).join('')}<div class="aws-csl"><span class="aws-csp">${esc(X.shell.prompt())}</span><input class="aws-csi" data-csi="1" autocomplete="off" spellcheck="false" aria-label="Commande CloudShell"></div></div></div>`;
  }
  function openCs() { ui.cs = !ui.cs; if (ui.cs && !ui.csLines.length) { ui.csLines.push({ c: 'sys', t: 'Preparing your terminal…' }, { c: 'sys', t: 'Try these commands to get started:' }, { c: 'sys', t: 'aws help  or  aws <command> help  or  aws <command> --cli-auto-prompt' }); V.event('cloudshell.open'); } render(); if (ui.cs) setTimeout(() => { const i = root.querySelector('.aws-csi'); i && i.focus({ preventScroll: true }); }, 30); }
  V.openCs = openCs;
  function render() {
    const r = L.ui.route; const p = pageOf(r) || {}; const svc = svcOf(r);
    const focus = document.activeElement && root.contains(document.activeElement) ? { k: document.activeElement.getAttribute('data-k') || document.activeElement.getAttribute('data-tq') || (document.activeElement.hasAttribute('data-gq') ? '__gq' : null) || (document.activeElement.hasAttribute('data-csi') ? '__csi' : null), s: document.activeElement.selectionStart } : null;
    const main = root.querySelector('.aws-main'); const st = main ? main.scrollTop : 0;
    const csv = root.querySelector('.aws-csi'); const csVal = csv ? csv.value : '';
    root.innerHTML = `${topHTML()}<div class="aws-body ${ui.cs ? 'cs' : ''}">${svc && !p.noNav ? navHTML(svc, r) : ''}${svc && !ui.nav && !p.noNav ? `<button type="button" class="aws-navopen" data-a="nav" aria-label="Ouvrir le volet de navigation">${ic('menu')}</button>` : ''}<main class="aws-main ${p.wide ? 'wide' : ''}"><div class="aws-flash">${ui.flash.map(f => `<div class="aws-fl ${f.kind}" role="${f.kind === 'err' ? 'alert' : 'status'}">${ic(f.kind === 'err' ? 'err' : f.kind === 'ok' ? 'ok' : f.kind === 'warn' ? 'warn' : 'info')}<div><b>${f.title}</b>${f.body ? `<div>${f.body}</div>` : ''}</div><button type="button" class="aws-tb" data-a="flashx" data-x="${f.id}" aria-label="Ignorer">${ic('close', 'sm')}</button></div>`).join('')}</div>${crumbs(p.crumbs)}<div class="aws-page">${p.body || ''}</div>${p.split ? `<div class="aws-split">${p.split}</div>` : ''}</main></div>${csHTML()}${ui.dlg ? dlgHTML() : ''}`;
    const nm = root.querySelector('.aws-main'); if (nm && main) nm.scrollTop = st;
    if (csVal) { const ci = root.querySelector('.aws-csi'); if (ci) ci.value = csVal; }
    const csb = root.querySelector('.aws-csb'); if (csb) csb.scrollTop = csb.scrollHeight;
    if (focus && focus.k) { const sel = focus.k === '__gq' ? '[data-gq]' : focus.k === '__csi' ? '.aws-csi' : `[data-k="${CSS.escape(focus.k)}"],[data-tq="${CSS.escape(focus.k)}"]`; const n = root.querySelector(sel); if (n && n.type !== 'radio' && n.type !== 'checkbox') { n.focus({ preventScroll: true }); try { if (focus.s != null && n.setSelectionRange) n.setSelectionRange(focus.s, focus.s); } catch (e) { /* */ } } }
    V.lastRev = L.rev;
  }
  function dlgHTML() { const d = ui.dlg; return `<div class="aws-scrim" data-a="dlgx"></div><div class="aws-dlg" role="dialog" aria-modal="true" aria-label="${esc(d.title)}"><div class="aws-dlgh"><h2>${d.title}</h2><button type="button" class="aws-tb" data-a="dlgx" aria-label="Fermer">${ic('close')}</button></div><div class="aws-dlgb">${typeof d.body === 'function' ? d.body(V) : d.body}</div><div class="aws-dlgf">${h.btn('Annuler', { a: 'dlgx', link: true })}${d.ok ? h.btn(d.okLabel || 'Confirmer', { a: 'dlgok', primary: true, disabled: d.okDisabled && d.okDisabled(V) }) : ''}</div></div>`; }

  // ---------- événements
  const onInput = e => {
    const t = e.target;
    if (t.hasAttribute('data-gq')) { ui.gq = t.value; const box = root.querySelector('.aws-gs'); const old = box.querySelector('.aws-gsugg'); if (old) old.remove(); if (ui.gq.trim()) box.insertAdjacentHTML('beforeend', `<div class="aws-gsugg" role="listbox">${search(ui.gq)}</div>`); return; }
    if (t.hasAttribute('data-tq')) { const s = V.tbl(t.getAttribute('data-tq')); s.q = t.value; s.pg = 1; render(); return; }
    const k = t.getAttribute('data-k'); if (!k) return;
    const val = t.type === 'checkbox' ? t.checked : t.value;
    V.set(k, val);
    if (t.hasAttribute('data-rr') && (e.type === 'change' || t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT')) render();
    else if (ui.dlg && ui.dlg.okDisabled) { const b = root.querySelector('[data-a="dlgok"]'); if (b) b.disabled = !!ui.dlg.okDisabled(V); }
    else if (t.hasAttribute('data-rr') && e.type === 'input' && t.tagName !== 'SELECT') { clearTimeout(V._rt); V._rt = setTimeout(render, 350); }
  };
  root.addEventListener('input', onInput); root.addEventListener('change', onInput);
  root.addEventListener('click', e => {
    const t = e.target;
    const row = t.closest('[data-trow]');
    if (row && !t.closest('a,button:not(.aws-rsel),input[type=text],select')) { const id = row.getAttribute('data-trow'), k = row.getAttribute('data-k'); const s = V.tbl(id); const multi = !!row.querySelector('input[type=checkbox]'); if (multi) s.sel = s.sel.includes(k) ? s.sel.filter(x => x !== k) : s.sel.concat([k]); else s.sel = s.sel[0] === k ? [] : [k]; L.ui.sel = s.sel.slice(); render(); ctx.changed && ctx.changed(); return; }
    const all = t.closest('[data-tsall]'); if (all) { const id = all.getAttribute('data-tsall'); const s = V.tbl(id); const rows = [...root.querySelectorAll(`[data-trow="${id}"]`)].map(r => r.getAttribute('data-k')); s.sel = rows.every(k => s.sel.includes(k)) ? [] : rows; render(); return; }
    const pg = t.closest('[data-tpg]'); if (pg) { V.tbl(pg.getAttribute('data-tpg')).pg = +pg.getAttribute('data-x'); render(); return; }
    const tab = t.closest('[data-tab]'); if (tab) { ui.tabs[tab.getAttribute('data-tab')] = tab.getAttribute('data-x'); L.ui.tab = tab.getAttribute('data-x'); render(); ctx.changed && ctx.changed(); return; }
    const go = t.closest('[data-go]'); if (go) { e.preventDefault(); ui.gq = ''; V.go(go.getAttribute('data-go')); return; }
    const a = t.closest('[data-a]');
    if (a && !a.disabled) { const f = A[a.getAttribute('data-a')]; if (f) { e.preventDefault(); f(V, a.getAttribute('data-x'), a); } return; }
    if (ui.menu && !t.closest('.aws-dd')) { ui.menu = null; render(); }
    if (ui.gq && !t.closest('.aws-gs')) { ui.gq = ''; const s = root.querySelector('.aws-gsugg'); if (s) s.remove(); }
  });
  root.addEventListener('keydown', e => {
    const t = e.target;
    if (t.classList && t.classList.contains('aws-csi')) {
      if (e.key === 'Enter') { e.preventDefault(); const line = t.value; t.value = ''; ui.csLines.push({ p: X.shell.prompt(), t: line, c: 'cmd' }); if (line.trim()) ui.csHist.push(line); ui.csPos = -1; const S = V.csS || (V.csS = X.shell.session(L, '__console')); const r = X.shell.exec(S, line); if (r.clear) ui.csLines = []; if (r.out) for (const l of String(r.out).split('\n')) ui.csLines.push({ t: l, c: X.shell.classify(l) || '' }); if (ui.csLines.length > 600) ui.csLines.splice(0, ui.csLines.length - 600); render(); ctx.changed && ctx.changed(); return; }
      if (e.key === 'Tab') { e.preventDefault(); const c = X.shell.complete({ L }, t.value); if (c) t.value = c; return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); if (!ui.csHist.length) return; ui.csPos = ui.csPos < 0 ? ui.csHist.length - 1 : Math.max(0, ui.csPos - 1); t.value = ui.csHist[ui.csPos]; return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); if (ui.csPos < 0) return; ui.csPos++; if (ui.csPos >= ui.csHist.length) { ui.csPos = -1; t.value = ''; } else t.value = ui.csHist[ui.csPos]; return; }
      e.stopPropagation(); return;
    }
    if (e.key === 'Escape') { if (ui.dlg) { ui.dlg = null; render(); } else if (ui.menu) { ui.menu = null; render(); } else if (ui.gq) { ui.gq = ''; render(); } }
    if (e.key === 'Enter' && t.closest && t.closest('[data-go],[data-a]') && t.tagName === 'A') { t.click(); }
    if (e.key === 'Enter' && t.hasAttribute && t.hasAttribute('data-gq')) { const b = root.querySelector('.aws-gsugg [data-go]'); if (b) { ui.gq = ''; V.go(b.getAttribute('data-go')); } }
    if (e.altKey && (e.key === 's' || e.key === 'S')) { const g = root.querySelector('[data-gq]'); if (g) { e.preventDefault(); g.focus(); } }
  });
  // l'état peut changer depuis le terminal CloudShell de la mission : on se redessine quand on n'est pas en train de saisir
  const iv = setInterval(() => { if (!root.isConnected) { clearInterval(iv); return; } if (V.lastRev !== L.rev) { const ae = document.activeElement; if (ae && root.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && !ae.classList.contains('aws-csi')) return; render(); } }, 700);
  render(); emitUrl();
  return { destroy() { clearInterval(iv); root.remove(); }, go(r) { V.go(r); } };
};
// pictogrammes de service : pastilles neutres avec initiales (pas de logo officiel)
const SVC_HUE = { ec2: '#e8710a', vpc: '#7b4fd6', s3: '#2e9e4f', iam: '#d6304a', cw: '#d6306e', bill: '#3b8a3f', budgets: '#3b8a3f', cs: '#5c6a7a', sso: '#d6304a', ct: '#d6306e', rds: '#3f66d6', lambda: '#e8710a' };
const SVC_TXT = { ec2: 'EC2', vpc: 'VPC', s3: 'S3', iam: 'IAM', cw: 'CW', bill: '$', budgets: 'B', cs: '>_', sso: 'IC', ct: 'CT', rds: 'DB', lambda: 'λ' };
function svcIcon(k) { return `<span class="aws-svci" style="--c:${SVC_HUE[k] || '#5c6a7a'}">${SVC_TXT[k] || '?'}</span>`; }
X.svcIcon = svcIcon;

// ===================================================================== actions communes
Object.assign(A, {
  noop: (V) => { V.flash('info', 'Fonction non simulée', 'Cette fonction de la console n\'est pas reproduite dans le labo Uptime.', { replace: true }); V.render(); },
  info: (V, x) => { V.dialog({ title: 'Info', body: `<p>${X.INFO[x] || 'Aide contextuelle de la console : les panneaux « Info » donnent la définition du champ et un lien vers la documentation (non disponible hors ligne).'}</p>` }); },
  copy: (V, x) => { try { navigator.clipboard && navigator.clipboard.writeText(x); } catch (e) { /* */ } V.ctx.toast && V.ctx.toast('Copié : ' + esc(x)); },
  menu: (V, x) => { V.ui.menu = V.ui.menu === x ? null : x; V.render(); },
  nav: (V) => { V.ui.nav = !V.ui.nav; V.render(); },
  cs: (V) => V.openCs(), csmax: (V) => { V.ui.csMax = !V.ui.csMax; V.render(); },
  flashx: (V, x) => { V.ui.flash = V.ui.flash.filter(f => f.id !== x); V.render(); },
  dlgx: (V) => { V.ui.dlg = null; V.render(); },
  dlgok: (V) => { const d = V.ui.dlg; if (!d) return; const r = d.ok(V); if (r !== false) { V.ui.dlg = null; } V.render(); },
  region: (V, x) => { V.ui.menu = null; if (V.act('region', { region: x })) { V.flash('info', `Région : ${X.regionName(x)} (${x})`, x !== X.REGION ? 'Les ressources EC2 et VPC d\'Aurora sont à Paris (eu-west-3) : dans cette région, les listes seront vides.' : '', { replace: true }); } V.go(V.route(), { keepFlash: true }); },
  switch: (V, x) => { V.ui.menu = null; if (x === 'root') { if (V.act('session.switch', { to: 'root' })) V.flash('warn', 'Connecté avec l\'utilisateur racine', V.L.acct.root.mfa.length ? 'MFA vérifiée. Réserve l\'utilisateur racine aux quelques tâches qui l\'exigent.' : 'Aucune MFA sur l\'utilisateur racine : un simple mot de passe protège tout le compte.', { replace: true }); } else { if (V.act('session.switch', { to: x })) V.flash('ok', `Connecté en tant qu'utilisateur IAM ${esc(x)}`, `URL de connexion : https://${V.L.acct.alias}.signin.aws.amazon.com/console`, { replace: true }); } V.go('home', { keepFlash: true }); },
});
X.INFO = {
  root: 'L\'utilisateur racine est l\'identité créée avec le compte : il a un accès complet et non restreignable par IAM. Protège-le par MFA, supprime ses clés d\'accès et ne l\'utilise que pour les tâches qui l\'exigent.',
  sg: 'Un groupe de sécurité agit comme un pare-feu virtuel avec état pour vos instances : les règles entrantes autorisent le trafic, et les réponses sont automatiquement autorisées.',
  nacl: 'Une ACL réseau est une couche de sécurité facultative sans état au niveau du sous-réseau. Les règles sont évaluées dans l\'ordre, en commençant par le numéro le plus bas.',
  bpa: 'Le blocage de l\'accès public S3 fournit des paramètres qui remplacent les stratégies et les ACL pour empêcher l\'accès public, au niveau du compte ou du compartiment.',
  rt: 'Une table de routage contient des règles (routes) qui déterminent où est dirigé le trafic réseau de vos sous-réseaux. Un sous-réseau est « public » si sa table de routage a une route vers une passerelle Internet.',
  pubip: 'Sans adresse IPv4 publique (ou IP Elastic), une instance n\'est pas joignable depuis Internet, même dans un sous-réseau public. Les IPv4 publiques sont facturées à l\'heure.',
};
// page générique « non simulée »
X.page(/^na\/(.+)$/, (V, m) => ({ crumbs: [['Console', 'home'], [decodeURIComponent(m[1]), '']], body: h.header(esc(decodeURIComponent(m[1])), { info: false }) + h.box('', h.empty('Cette page n\'est pas reproduite dans le labo', 'La console simulée d\'Uptime couvre IAM, EC2, VPC, S3, CloudWatch (alarmes), CloudShell et Billing and Cost Management (budgets).', h.btn('Accueil de la console', { go: 'home' }))) }));

// ===================================================================== accueil de la console
X.page(/^home$/, (V) => {
  const L = V.L; const c = X.costs(L);
  const recent = (V.ui.recent.length ? V.ui.recent : ['ec2', 'vpc', 's3', 'iam']).map(k => SERVICES.find(s => s.k === k)).filter(Boolean);
  const top = Object.entries(c.lines.reduce((m, l) => { m[l.svc] = (m[l.svc] || 0) + l.m * c.frac; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const max = Math.max(1, ...top.map(t => t[1]));
  const rootWarn = !L.acct.root.mfa.length || L.acct.root.keys.length;
  return { body: `${h.header('Accueil de la console', { info: false, actions: h.btn('Réinitialiser à la disposition par défaut', { a: 'noop' }) + h.btn('Ajouter des widgets', { a: 'noop', primary: true }) })}
    ${rootWarn ? h.alert('warn', `${!L.acct.root.mfa.length ? 'L\'utilisateur racine n\'a pas de MFA. ' : ''}${L.acct.root.keys.length ? (L.acct.root.keys.some(k => k.status === 'Active') ? 'L\'utilisateur racine possède des clés d\'accès actives. ' : 'L\'utilisateur racine possède encore une clé d\'accès (inactive) : supprime-la. ') : ''}Consulte les recommandations de sécurité du tableau de bord IAM.`, 'Recommandations de sécurité', { action: h.btn('Ouvrir IAM', { go: 'iam' }) }) : ''}
    <div class="aws-grid3">
      ${h.box('Récemment consultés', `<div class="aws-recent">${recent.map(s => `<button type="button" data-go="${s.go}">${svcIcon(s.k)}<span>${s.n}</span></button>`).join('')}</div>`, { info: true, foot: h.link('Afficher tous les services', null).replace('<a', '<a data-a="menu" data-x="services"') })}
      ${h.box('Bienvenue dans AWS', `<div class="aws-welcome"><div><b>Premiers pas avec AWS</b><p>Découvrez les fondamentaux et les informations utiles pour tirer le meilleur parti d'AWS.</p></div><div><b>Formation et certification</b><p>Apprenez auprès d'experts AWS et développez vos compétences.</p></div><div><b>Quoi de neuf avec AWS ?</b><p>Découvrez les nouveaux services, fonctionnalités et régions AWS.</p></div></div>`)}
      ${h.box('Santé AWS', `<div class="aws-health"><div><b>0</b><span>Problèmes ouverts</span><small>Derniers 7 jours</small></div><div><b>0</b><span>Changements planifiés</span><small>À venir et 7 derniers jours</small></div><div><b>0</b><span>Autres notifications</span><small>Derniers 7 jours</small></div></div>`, { info: true })}
      ${h.box('Coût et utilisation', `<div class="aws-cost"><div class="aws-costk"><div><small>Coût du mois en cours</small><b>${usd(c.mtd)}</b></div><div><small>Coût prévisionnel pour le mois en cours</small><b>${usd(c.forecast)}</b></div></div><div class="aws-bars">${top.map(([s, v]) => `<div class="aws-bar"><span>${esc(s)}</span><i><i style="width:${Math.max(2, v / max * 100)}%"></i></i><b>${usd(v)}</b></div>`).join('')}</div></div>`, { info: true, foot: h.link('Accéder à Billing and Cost Management', 'bill') })}
      ${h.box('Sécurité', `<div class="aws-sechome">${[['MFA de l\'utilisateur racine', L.acct.root.mfa.length ? h.st('ok', 'Activée') : h.st('err', 'Non activée')], ['Clés d\'accès de l\'utilisateur racine', L.acct.root.keys.length ? h.st('err', L.acct.root.keys.some(k => k.status === 'Active') ? L.acct.root.keys.filter(k => k.status === 'Active').length + ' active(s)' : L.acct.root.keys.length + ' inactive(s)') : h.st('ok', 'Aucune')], ['Session actuelle', L.who.type === 'root' ? h.st('warn', 'Utilisateur racine') : h.st('ok', 'Utilisateur IAM ' + esc(L.who.name))]].map(([k, v]) => `<div><span>${k}</span>${v}</div>`).join('')}</div>`, { foot: h.link('Tableau de bord IAM', 'iam') })}
      ${h.box('Compte', h.kv([[['ID de compte', h.copy(X.ACCT)], ['Alias', esc(L.acct.alias)], ['Région par défaut', 'Europe (Paris) eu-west-3']]]))}
    </div>` };
});
})(typeof window !== 'undefined' ? window : globalThis);

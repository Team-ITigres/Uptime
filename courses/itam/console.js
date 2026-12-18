/* Uptime · Gestion du parc et des licences — console « Gestion de parc Aurora » : outil de gestion des actifs simulé, qui reprend
   la structure et le vocabulaire de GLPI 11 en français (Parc, Assistance, Gestion, Outils, Administration, Configuration ;
   listes avec critères de recherche et actions massives, fiches à onglets, tableau de bord), sans logo ni marque graphique.
   Monté par ENGINE.consoles(L).mount(el, ctx). Toute mutation passe par X.act (sim.js). Classes préfixées .am- (course.css). */
(function (G) {
'use strict';
const X = G.ITAM, Q = X.q; const { esc, norm, num, eur, DT } = X.util;
const P = d => `<path d="${d}"/>`;
const IC = {
  box: P('M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z') + P('M3 7.5 12 12l9-4.5M12 12v9'), pc: '<rect x="3" y="4" width="18" height="12" rx="2"/>' + P('M8 20h8M12 16v4'),
  screen: '<rect x="2" y="4" width="20" height="13" rx="1.5"/>' + P('M9 21h6'), net: '<rect x="3" y="14" width="18" height="6" rx="1.5"/>' + P('M7 17h.01M11 17h.01M12 14V9M8 9h8M8 9V5M16 9V5'),
  plug: P('M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4'), apps: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>' + P('M12 12l6-6'), headset: P('M4 14v-2a8 8 0 0 1 16 0v2') + '<rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/>' + P('M3 10h18M16 15h2'), key: '<circle cx="8" cy="15" r="4"/>' + P('m11 12 9-9M17 6l3 3M15 8l2 2'),
  doc: P('M6 2h9l5 5v15H6z') + P('M14 2v6h6M9 13h8M9 17h6'), sign: P('M6 2h9l5 5v15H6z') + P('M14 2v6h6') + P('m9 17 2-2 2 2 3-4'), truck: P('M2 6h12v10H2zM14 10h4l3 3v3h-7z') + '<circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  euro: '<circle cx="12" cy="12" r="9"/>' + P('M15.5 8.5a4 4 0 1 0 0 7M7 11h6M7 13.5h6'), tool: P('M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.4-.6-.6-2.4z'),
  chart: P('M4 20V4M4 20h16') + P('M8 16v-5M12 16V8M16 16v-8'), folder: P('M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z'),
  shield: P('M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z'), gear: '<circle cx="12" cy="12" r="3"/>' + P('M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1'),
  users: '<circle cx="9" cy="8" r="3"/>' + P('M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6') + P('M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6'), user: '<circle cx="12" cy="8" r="4"/>' + P('M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8'),
  list: P('M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'), ban: '<circle cx="12" cy="12" r="9"/>' + P('m5.6 5.6 12.8 12.8'), tag: P('M3 3h8l10 10-8 8L3 11z') + P('M7.5 7.5h.01'),
  search: '<circle cx="11" cy="11" r="6"/>' + P('m20 20-4.5-4.5'), plus: P('M12 5v14M5 12h14'), x: P('M6 6l12 12M18 6 6 18'), chev: P('m6 9 6 6 6-6'), chevr: P('m9 6 6 6-6 6'), chevl: P('m15 6-6 6 6 6'),
  trash: P('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'), undo: P('M4 9h11a5 5 0 0 1 0 10H9') + P('M8 5 4 9l4 4'), save: P('M5 3h11l3 3v15H5z') + P('M8 3v5h7V3M8 21v-7h8v7'), filter: P('M4 5h16l-6 8v6l-4-2v-4z'),
  ok: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), warn: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), err: '<circle cx="12" cy="12" r="9"/>' + P('m9 9 6 6M15 9l-6 6'), info: '<circle cx="12" cy="12" r="9"/>' + P('M12 11v6M12 7.5h.01'),
  menu: P('M4 6h16M4 12h16M4 18h16'), home: P('M3 11 12 4l9 7') + P('M5 10v10h14V10'), up: P('m6 15 6-6 6 6'), down: P('m6 9 6 6 6-6'), link: P('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1') + P('M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
  clock: '<circle cx="12" cy="12" r="9"/>' + P('M12 7v5l3 2'), play: P('m8 5 11 7-11 7z'), lock: '<rect x="5" y="11" width="14" height="10" rx="2"/>' + P('M8 11V7a4 4 0 0 1 8 0v4'), export: P('M12 3v12M7 8l5-5 5 5') + P('M5 15v5h14v-5'),
  bell: P('M6 16V11a6 6 0 0 1 12 0v5l2 2H4z') + P('M10 20a2 2 0 0 0 4 0'), star: P('m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z'), chg: P('M4 8h13l-3-3') + P('M20 16H7l3 3'),
  hist: P('M3 12a9 9 0 1 0 3-6.7L3 8') + P('M3 3v5h5M12 7v5l3 2'), cpu: '<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="9.5" y="9.5" width="5" height="5"/>' + P('M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4'),
};
const ic = (n, c = '') => `<svg class="am-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = `<svg class="am-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="3" width="26" height="26" rx="7" fill="currentColor" opacity=".18"/><path d="M9 21V11l7-4 7 4v10l-7 4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 11l7 4 7-4M16 15v10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`;

// ===================================================================== navigation (menu latéral, vocabulaire GLPI 11)
const NAV = [
  { sec: 'parc', t: 'Parc', i: 'box', items: [['Tableau de bord', 'home', 'chart'], ['Ordinateurs', 'list/Computer', 'pc'], ['Moniteurs', 'list/Monitor', 'screen'], ['Logiciels', 'software', 'apps'], ['Matériels réseau', 'list/NetworkEquipment', 'net'], ['Périphériques', 'list/Peripheral', 'plug'], ['Équipements non gérés', 'unmanaged', 'radar']] },
  { sec: 'assist', t: 'Assistance', i: 'headset', items: [['Tickets', 'tickets', 'list'], ['Créer un ticket', 'ticket/new', 'plus'], ['Changements', 'changes', 'chg']] },
  { sec: 'gest', t: 'Gestion', i: 'wallet', items: [['Licences', 'licenses', 'key'], ['Budgets', 'budgets', 'euro'], ['Fournisseurs', 'suppliers', 'truck'], ['Contrats', 'contracts', 'sign'], ['Documents', 'documents', 'doc']] },
  { sec: 'outils', t: 'Outils', i: 'tool', items: [['Projets', 'projects', 'folder'], ['Rapports', 'reports', 'chart']] },
  { sec: 'admin', t: 'Administration', i: 'shield', items: [['Utilisateurs', 'users', 'users'], ['Règles', 'rules', 'list']] },
  { sec: 'conf', t: 'Configuration', i: 'gear', items: [['Intitulés', 'dropdowns', 'tag']] },
];
const SECT = { list: 'parc', trash: 'parc', asset: 'parc', software: 'parc', unmanaged: 'parc', home: 'parc', tickets: 'assist', ticket: 'assist', changes: 'assist', change: 'assist', licenses: 'gest', license: 'gest', budgets: 'gest', suppliers: 'gest', supplier: 'gest', contracts: 'gest', contract: 'gest', documents: 'gest', document: 'gest', projects: 'outils', project: 'outils', reports: 'outils', report: 'outils', users: 'admin', user: 'admin', rules: 'admin', dropdowns: 'conf', blacklist: 'conf', statuses: 'conf' };
const navKey = (L, r) => {
  const p = String(r || 'home').split('/');
  if (p[0] === 'list' || p[0] === 'trash') return 'list/' + p[1];
  if (p[0] === 'asset') { if (p[1] === 'new') return 'list/' + (p[2] || 'Computer'); const a = Q.asset(L, p[1]); return 'list/' + (a ? a.it : 'Computer'); }
  if (p[0] === 'unmanagedone') return 'unmanaged';
  if (p[0] === 'ticket') return p[1] === 'new' ? 'ticket/new' : 'tickets';
  const m = { software: 'software', license: 'licenses', contract: 'contracts', supplier: 'suppliers', document: 'documents', change: 'changes', project: 'projects', report: 'reports', user: 'users', rules: 'rules', blacklist: 'dropdowns', statuses: 'dropdowns' };
  return m[p[0]] || p[0];
};
const crumbs = (L, r) => {
  const p = String(r || 'home').split('/'); const nk = navKey(L, r); let out = [['Accueil', 'home']];
  for (const n of NAV) for (const [t, go] of n.items) if (go === nk) out.push([n.t, null], [t, go]);
  if (p[0] === 'rules' && p[1]) out.push([p[1] === 'dict' ? 'Dictionnaire des logiciels' : 'Règles d\'import et de liaison des équipements', null]);
  if (p[0] === 'blacklist') out.push(['Listes noires', null]); if (p[0] === 'statuses') out.push(['Statuts des éléments', null]);
  if (p[0] === 'trash') out.push(['Corbeille', null]);
  if (p[0] === 'asset' && p[1] !== 'new') { const a = Q.asset(L, p[1]); if (a) out.push([a.name, null]); }
  if ((p[0] === 'license' || p[0] === 'contract' || p[0] === 'document') && p[1] && p[1] !== 'new') out.push([p[1], null]);
  return out;
};

// ===================================================================== petits composants
const btn = (t, a, o = {}) => `<button type="button" class="am-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}"` : ''} ${o.aria ? `aria-label="${esc(o.aria)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const lk = (t, go) => `<a href="javascript:void 0" class="am-lk" data-go="${esc(go)}">${t}</a>`;
const banner = (k, h) => `<div class="am-ban ${k}" role="${k === 'err' ? 'alert' : 'note'}">${ic(k === 'ok' ? 'ok' : k === 'err' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const opts = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
const fld = (label, ctl, o = {}) => `<div class="am-f ${o.full ? 'full' : ''} ${o.ro ? 'ro' : ''}"><label>${esc(label)}${o.req ? '<i class="am-req" title="Champ obligatoire">*</i>' : ''}</label><div class="am-fc">${ctl}${o.help ? `<small>${o.help}</small>` : ''}</div></div>`;
const ro = v => `<span class="am-rov">${v === '' || v == null ? '<i class="am-mut">—</i>' : v}</span>`;
const dfr = s => DT.ok(s) ? DT.fr(s) : '';
const stCls = s => ({ 'En service': 'ok', 'En stock': 'info', 'En prêt': 'info', 'En réparation': 'warn', 'Retour fournisseur': 'warn', 'À localiser': 'ko', 'En attente d\'effacement': 'warn', 'Réformé': 'mut', 'Cédé': 'mut', 'Volé ou perdu': 'ko' })[s] || 'none';
const stat = s => s ? `<span class="am-st ${stCls(s)}"><i></i>${esc(s)}</span>` : '<span class="am-mut">—</span>';
const badge = (t, k = '') => `<span class="am-badge ${k}">${t}</span>`;
const cnt = n => `<span class="am-cnt">${n}</span>`;
const TYPE_IC = { Computer: 'pc', Monitor: 'screen', NetworkEquipment: 'net', Peripheral: 'plug' };
const LINK_T = { Computer: 'Ordinateur', Contract: 'Contrat', License: 'Licence', Project: 'Projet', Unmanaged: 'Équipement non géré', Monitor: 'Moniteur' };
const itemName = (L, t, id) => { if (t === 'Computer' || t === 'Monitor') { const a = Q.asset(L, id); return a ? a.name : '#' + id; } if (t === 'Contract') { const c = Q.contract(L, id); return c ? c.name : id; } if (t === 'License') { const l = Q.lic(L, id); return l ? l.name : id; } if (t === 'Project') { const p = Q.project(L, id); return p ? p.name : id; } if (t === 'Unmanaged') { const u = Q.unmanaged(L, id); return u ? u.name : id; } return String(id); };
const itemGo = (t, id) => t === 'Computer' || t === 'Monitor' ? 'asset/' + id : t === 'Contract' ? 'contract/' + id : t === 'License' ? 'license/' + id : t === 'Project' ? 'project/' + id : t === 'Unmanaged' ? 'unmanaged' : 'home';
const uname = (L, login) => { if (!login) return ''; const u = Q.user(L, login); return u ? u.name : X.userName(login); };
const USERS_DL = L => `<datalist id="am-users">${L.users.map(u => `<option value="${esc(u.login)}">${esc(u.name)}${u.dept ? ' · ' + esc(u.dept) : ''}</option>`).join('')}</datalist>`;
const vnc = (ic0, at) => { const v = +ic0.value || 0; const y = +ic0.amortYears || 0; const start = DT.ok(ic0.use) ? ic0.use : DT.ok(ic0.buy) ? ic0.buy : ''; if (!v || !y || !start) return null; const d = Math.max(0, DT.diff(start, at)); const tot = y * 365; if (ic0.amort === 'Dégressif') { const k = y <= 4 ? 1.25 : y <= 6 ? 1.75 : 2.25; let vv = v; const full = Math.floor(d / 365); for (let i = 0; i < full && i < y; i++) { const lin = vv / (y - i); vv -= Math.max(vv * k / y, lin); } return Math.max(0, Math.round(vv)); } return Math.max(0, Math.round(v * (1 - Math.min(1, d / tot)))); };

// ===================================================================== montage
X.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { open: { parc: true, assist: true, gest: true, outils: true, admin: true, conf: true }, crit: {}, critA: {}, sort: {}, page: {}, size: {}, sel: {}, cache: {}, mass: {}, modal: null, menu: null, toasts: [], nav: null, dr: {}, q: {}, gq: '' };
  const root = document.createElement('div'); root.className = 'am-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  const toUrl = r => (ctx.url ? ctx.url(r) : 'parc.aurora-sport.fr/#' + r);
  const emit = () => ctx.setUrl && ctx.setUrl(toUrl(L.ui.route));
  V.go = r => { ui.menu = null; ui.modal = null; ui.gq = ''; L.ui.route = r; render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.am-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, ok) => { try { const r = X.act(L, op, a); if (ok) V.toast(typeof ok === 'function' ? ok(r) : ok, 'ok'); ctx.changed && ctx.changed(); render(); return r === undefined ? true : r; } catch (e) { if (!e.itam) console.error(e); V.toast(esc(e.message), 'err'); render(); return undefined; } };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'err' ? 7000 : 4000); };
  V.draft = key => (ui.dr[key] = ui.dr[key] || {});
  V.val = (key, rec, f) => { const d = ui.dr[key]; if (d && d[f] !== undefined) return d[f]; if (!rec) return undefined; if (f.startsWith('ic.')) return rec.ic ? rec.ic[f.slice(3)] : undefined; return rec[f]; };
  V.dirty = key => !!ui.dr[key] && Object.keys(ui.dr[key]).length > 0;
  V.seen = k => { X.seen(L, k); ctx.changed && ctx.changed(); };
  function paintToasts() { const t = root.querySelector('.am-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="am-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'err' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }

  function navHTML() {
    const cur = navKey(L, L.ui.route); const sec = SECT[String(L.ui.route).split('/')[0]];
    return `<div class="am-brand" data-go="home">${LOGO}<span><b>Aurora</b><small>Gestion de parc</small></span></div><div class="am-navs">` + NAV.map(n => {
      const open = ui.open[n.sec];
      return `<div class="am-nsec ${sec === n.sec ? 'cur' : ''}"><button type="button" class="am-nh" data-a="navsec" data-x="${n.sec}" aria-expanded="${!!open}">${ic(n.i)}<span>${esc(n.t)}</span>${ic('chev', 'sm ' + (open ? 'open' : ''))}</button>${open ? `<div class="am-nitems">${n.items.map(([t, go, i]) => `<button type="button" class="am-ni ${cur === go ? 'on' : ''}" data-go="${esc(go)}" ${cur === go ? 'aria-current="page"' : ''}>${ic(i, 'sm')}<span>${esc(t)}</span></button>`).join('')}</div>` : ''}</div>`;
    }).join('') + `</div><div class="am-navf"><span>${ic('clock', 'sm')}${esc(DT.long(L.today))}</span></div>`;
  }
  function topHTML() {
    const cr = crumbs(L, L.ui.route);
    return `<header class="am-top"><button type="button" class="am-ib am-burger" data-a="burger" aria-label="Afficher ou masquer le menu">${ic('menu')}</button>
      <nav class="am-crumbs" aria-label="Fil d'Ariane">${cr.map(([t, go], k) => (k ? ic('chevr', 'xs') : '') + (go && k < cr.length - 1 ? lk(esc(t), go) : `<span>${esc(t)}</span>`)).join('')}</nav>
      <div class="am-gs">${ic('search')}<input type="search" data-q="__gs" value="${esc(ui.gq)}" placeholder="Rechercher" aria-label="Recherche globale (nom, numéro de série, contrat, licence, document, utilisateur)" autocomplete="off">${gsHTML()}</div>
      <span class="am-sim" title="Outil de gestion de parc simulé dans Uptime : aucune donnée réelle">Simulation</span>
      <div class="am-acc"><button type="button" class="am-accb" data-a="accmenu" aria-haspopup="menu" aria-expanded="${ui.menu === 'acc'}"><span class="am-av" aria-hidden="true">RI</span><span class="am-accn"><b>Responsable infrastructure</b><small>Entité racine (arborescence)</small></span>${ic('chev', 'sm')}</button>
      ${ui.menu === 'acc' ? `<div class="am-menu" role="menu"><p><b>Profil</b> Admin</p><p><b>Entité</b> Entité racine (arborescence) : Aurora SAS, Fondation Aurora</p><button type="button" role="menuitem" data-go="users">Mes préférences</button><button type="button" role="menuitem" data-go="home">Tableau de bord</button></div>` : ''}</div></header>`;
  }
  function gsHTML() {
    const q = ui.gq.trim(); if (q.length < 2) return '';
    const res = X.find(L, q);
    return `<div class="am-gsr" role="listbox">${res.length ? res.map(([t, label, go]) => `<button type="button" role="option" data-go="${esc(go)}"><small>${esc(t)}</small><span>${esc(label)}</span></button>`).join('') : '<p>Aucun élément trouvé</p>'}</div>`;
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae)) { for (const k of ['q', 'm', 'c']) if (ae.dataset[k]) fsel = `[data-${k}="${ae.dataset[k]}"]`; if (!fsel && ae.dataset.f && ae.closest('[data-rec]')) fsel = `[data-rec="${ae.closest('[data-rec]').dataset.rec}"] [data-f="${ae.dataset.f}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* */ } }
    const sc = (root.querySelector('.am-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 880; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 560);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { page = PAGE(V); } catch (e) { console.error(e); page = `<div class="am-pg">${banner('err', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message))}</div>`; }
    root.innerHTML = `<div class="am-shell ${navOpen ? '' : 'navc'}"><aside class="am-nav" aria-label="Menu principal">${navHTML()}</aside>${narrow && navOpen ? '<div class="am-scrim" data-a="burger"></div>' : ''}<div class="am-col">${topHTML()}<main class="am-main">${page}</main></div></div>${ui.modal ? modalHTML(V) : ''}<div class="am-toasts" aria-live="polite"></div>${USERS_DL(L)}`;
    paintToasts();
    const m = root.querySelector('.am-main'); if (m) m.scrollTop = sc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* */ } } }
    if (ui.modal) { const f = root.querySelector('.am-modal [data-m]:not([type=checkbox]), .am-modal select'); if (f && !fsel) f.focus(); }
  }
  V.paint = render;

  // ---------- événements
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); const g = e.target.closest('[data-go]');
    const field = a && (a.tagName === 'SELECT' || (a.tagName === 'INPUT' && a.type !== 'checkbox' && a.type !== 'radio'));
    if (a && !field && root.contains(a) && !a.disabled) { const f = ACT[a.dataset.a]; if (f) { if (a.tagName !== 'INPUT' && a.tagName !== 'LABEL') e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (field) return;
    if (g && root.contains(g)) { e.preventDefault(); if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); return; }
    if (ui.menu && !e.target.closest('.am-menu') && !e.target.closest('[data-a="accmenu"],[data-a="massmenu"]')) { ui.menu = null; render(); }
  });
  const onField = (e, live) => {
    const t = e.target;
    if (t.dataset.q) { const k = t.dataset.q; if (t.type === 'checkbox') ui.q[k] = t.checked ? 'on' : ''; else if (k === '__gs') ui.gq = t.value; else ui.q[k] = t.value; if (t.dataset.rr != null || t.tagName === 'SELECT' || t.type === 'checkbox' || k === '__gs' || !live) render(); return; }
    if (t.dataset.c) { const [it, i, k] = t.dataset.c.split('|'); const cr = ui.crit[it] = ui.crit[it] || []; const c = cr[+i] = cr[+i] || {}; c[k] = t.value; if (k === 'f') { c.op = ''; c.v = ''; c.rel = ''; } if (k === 'rel') c.v = t.value; if (t.tagName === 'SELECT') render(); return; }
    if (t.dataset.m && ui.modal) { const d = ui.modal.d; if (t.type === 'checkbox') { if (t.dataset.one != null) d[t.dataset.m] = t.checked; else { const arr = d[t.dataset.m] = Array.isArray(d[t.dataset.m]) ? d[t.dataset.m] : []; if (t.checked && !arr.includes(t.value)) arr.push(t.value); if (!t.checked) d[t.dataset.m] = arr.filter(v => v !== t.value); } } else d[t.dataset.m] = t.value; if (t.dataset.rr != null || t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio') render(); return; }
    const recEl = t.closest('[data-rec]'); if (!t.dataset.f || !recEl) return;
    const d = V.draft(recEl.dataset.rec); d[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
    if (t.tagName === 'SELECT' || t.type === 'checkbox' || !live) render(); else { const b = root.querySelector(`[data-rec="${recEl.dataset.rec}"] .am-dirty`); if (!b) render(); }
  };
  root.addEventListener('input', e => onField(e, true));
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.a && ACT[t.dataset.a] && (t.tagName === 'SELECT' || t.tagName === 'INPUT') && t.type !== 'checkbox') { ACT[t.dataset.a](V, t.dataset.x, t, e); return; } if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio') onField(e, false); });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.modal) { ui.modal = null; render(); } else if (ui.menu) { ui.menu = null; render(); } else if (ui.gq) { ui.gq = ''; render(); } }
    if (e.key === 'Enter') { const t = e.target; if (t.dataset.q === '__gs') { const b = root.querySelector('.am-gsr [data-go]'); if (b) b.click(); } else if (t.dataset.c) { e.preventDefault(); ACT.search(V, t.dataset.c.split('|')[0]); } else if (t.dataset.enter) { e.preventDefault(); const f = ACT[t.dataset.enter]; if (f) f(V, t.dataset.x, t, e); } }
  });
  let ro0 = null; try { ro0 = new ResizeObserver(() => { const w = root.clientWidth; if ((w < 880) !== root.classList.contains('narrow')) render(); }); ro0.observe(root); } catch (e) { /* */ }
  render(); emit();
  return { go: r => { L.ui.route = r; ui.modal = null; render(); emit(); }, destroy() { try { ro0 && ro0.disconnect(); } catch (e) { /* */ } }, V };
};

// ===================================================================== tableau générique : tri, pagination, sélection, actions massives
// cols : [{ t, s?(row) → valeur de tri, v(row) → HTML, cls? }] ; o : { key, sel?: true, id(row), mass?: genre d'action massive, empty?, size? }
function table(V, rows, cols, o) {
  const ui = V.ui, key = o.key; const st = ui.sort[key] || {};
  let R = rows;
  if (st.c != null && cols[st.c] && cols[st.c].s) { const f = cols[st.c].s; R = R.slice().sort((a, b) => { const x = f(a), y = f(b); const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x == null ? '' : x).localeCompare(String(y == null ? '' : y), 'fr', { numeric: true }); return st.d ? -r : r; }); }
  const size = ui.size[key] || o.size || 20; const n = R.length; const pages = Math.max(1, Math.ceil(n / size)); const pg = Math.min(ui.page[key] || 0, pages - 1);
  const view = R.slice(pg * size, pg * size + size);
  const sel = o.sel ? (ui.sel[key] = ui.sel[key] || new Set()) : null;
  if (o.sel) { ui.cache[key] = R.map(r => String(o.id(r))); ui.mass[key] = o.mass; for (const s of [...sel]) if (!ui.cache[key].includes(s)) sel.delete(s); }
  const pageIds = view.map(r => String(o.id ? o.id(r) : ''));
  const allPage = o.sel && view.length > 0 && pageIds.every(i => sel.has(i));
  const head = `<tr>${o.sel ? `<th class="am-cb"><input type="checkbox" data-a="selpage" data-x="${esc(key)}" ${allPage ? 'checked' : ''} aria-label="Sélectionner les éléments de la page"></th>` : ''}${cols.map((c, k) => c.s ? `<th class="${c.cls || ''}" aria-sort="${st.c === k ? (st.d ? 'descending' : 'ascending') : 'none'}"><button type="button" data-a="sort" data-x="${esc(key)}|${k}">${esc(c.t)}${st.c === k ? ic(st.d ? 'down' : 'up', 'xs') : ''}</button></th>` : `<th class="${c.cls || ''}">${esc(c.t)}</th>`).join('')}</tr>`;
  const body = view.length ? view.map(r => { const id = o.id ? String(o.id(r)) : ''; return `<tr class="${o.sel && sel.has(id) ? 'sel' : ''} ${o.rowCls ? o.rowCls(r) : ''}">${o.sel ? `<td class="am-cb"><input type="checkbox" data-a="selrow" data-x="${esc(key)}|${esc(id)}" ${sel.has(id) ? 'checked' : ''} aria-label="Sélectionner"></td>` : ''}${cols.map(c => `<td class="${c.cls || ''}">${c.v(r)}</td>`).join('')}</tr>`; }).join('') : `<tr><td colspan="${cols.length + (o.sel ? 1 : 0)}" class="am-empty">${o.empty || 'Aucun élément trouvé'}</td></tr>`;
  const nsel = sel ? sel.size : 0;
  const allBan = o.sel && allPage && n > view.length && nsel < n ? `<div class="am-selall">Les ${view.length} éléments de cette page sont sélectionnés. <button type="button" class="am-lk" data-a="selall" data-x="${esc(key)}">Tout sélectionner (${n})</button></div>` : o.sel && nsel === n && n > view.length ? `<div class="am-selall">Les ${n} éléments sont sélectionnés. <button type="button" class="am-lk" data-a="selnone" data-x="${esc(key)}">Désélectionner tout</button></div>` : '';
  const pager = `<div class="am-pager"><span>Affichage (nombre d'éléments) <select data-a="psize" data-x="${esc(key)}" aria-label="Nombre d'éléments par page">${opts([10, 20, 50, 100, 200].map(x => [x, x]), size)}</select></span><span class="am-pgi">${n ? `De ${pg * size + 1} à ${Math.min(n, pg * size + size)} sur ${n}` : 'Aucun élément'}</span><span class="am-pgb">${btn('', 'pg', { x: key + '|0', i: 'chevl', dis: pg === 0, aria: 'Première page', cls: 'ghost dbl' })}${btn('', 'pg', { x: key + '|' + (pg - 1), i: 'chevl', dis: pg === 0, aria: 'Page précédente', cls: 'ghost' })}<b>${pg + 1} / ${pages}</b>${btn('', 'pg', { x: key + '|' + (pg + 1), i: 'chevr', dis: pg >= pages - 1, aria: 'Page suivante', cls: 'ghost' })}${btn('', 'pg', { x: key + '|' + (pages - 1), i: 'chevr', dis: pg >= pages - 1, aria: 'Dernière page', cls: 'ghost dbl' })}</span></div>`;
  const bar = o.sel ? `<div class="am-tbar">${btn('Actions', 'massmenu', { x: key, i: 'list', dis: !nsel, cls: 'pri' })}<span class="am-mut">${nsel ? `${nsel} élément${nsel > 1 ? 's' : ''} sélectionné${nsel > 1 ? 's' : ''}` : 'Coche des lignes pour agir en masse'}</span>${o.extra || ''}</div>` : (o.extra ? `<div class="am-tbar">${o.extra}</div>` : '');
  return `${bar}${allBan}<div class="am-tw"><table class="am-t ${o.compact ? 'compact' : ''}"><thead>${head}</thead><tbody>${body}</tbody></table></div>${n > 10 || o.pager ? pager : ''}`;
}
X.amTable = table;

// ===================================================================== recherche multicritère (listes du parc)
const critHTML = (V, it) => {
  const cr = V.ui.crit[it] = V.ui.crit[it] || [{ f: 'name', op: 'contains', v: '' }];
  const FS = X.FIELDS[it] || X.FIELDS.Computer;
  const rows = cr.map((c, i) => {
    const f = FS.find(x => x.k === c.f) || FS[0]; const ops = X.OPS[f.type] || X.OPS.text; const op = c.op || ops[0][0];
    let val;
    if (f.type === 'select' && (op === 'is' || op === 'isnot')) val = `<select data-c="${it}|${i}|v" aria-label="Valeur">${opts(f.opts(), c.v, '----- (vide)')}</select>`;
    else if (f.type === 'date' && (op === 'before' || op === 'after')) val = `<select data-c="${it}|${i}|rel" aria-label="Date relative">${opts(X.RELDATES, c.rel || '')}</select>${!c.rel ? `<input type="text" data-c="${it}|${i}|v" value="${esc(c.v || '')}" placeholder="JJ/MM/AAAA" aria-label="Date">` : ''}`;
    else val = `<input type="text" data-c="${it}|${i}|v" value="${esc(c.v || '')}" aria-label="Valeur" ${f.k === 'user' ? 'list="am-users"' : ''}>`;
    return `<div class="am-crit">${i ? `<select class="am-clink" data-c="${it}|${i}|link" aria-label="Lien logique">${opts([['AND', 'ET'], ['OR', 'OU'], ['AND NOT', 'ET PAS'], ['OR NOT', 'OU PAS']], c.link || 'AND')}</select>` : '<span class="am-clink first">Critère</span>'}<select data-c="${it}|${i}|f" aria-label="Champ">${opts(FS.map(x => [x.k, x.t]), c.f)}</select><select data-c="${it}|${i}|op" aria-label="Opérateur">${opts(ops, op)}</select><div class="am-cval">${val}</div>${btn('', 'critdel', { x: it + '|' + i, i: 'x', aria: 'Retirer ce critère', cls: 'ghost', dis: cr.length < 2 })}</div>`;
  }).join('');
  return `<section class="am-search" aria-label="Critères de recherche">${rows}<div class="am-sbtn">${btn('règle', 'critadd', { x: it, i: 'plus', cls: 'ghost' })}${btn('Rechercher', 'search', { x: it, i: 'search', pri: 1 })}${btn('', 'critreset', { x: it, i: 'undo', aria: 'Réinitialiser la recherche', title: 'Réinitialiser', cls: 'ghost' })}</div></section>`;
};
const applied = (V, it) => (V.ui.critA[it] || []).filter(c => c && c.f).map(c => Object.assign({}, c, { op: c.op || ((X.OPS[(X.field(it, c.f) || {}).type] || X.OPS.text)[0][0]) }));

// ===================================================================== pages
const PAGES = {};
function PAGE(V) { const p = String(V.L.ui.route || 'home').split('/'); const f = PAGES[p[0]] || PAGES.home; return f(V, p); }
X.amPages = PAGES; X.amCmp = { btn, lk, banner, opts, fld, ro, dfr, stat, badge, cnt, ic, table, uname, itemName, itemGo, LINK_T, vnc };
const head = (title, i, right = '', sub = '') => `<div class="am-ph"><h1>${ic(i)}<span>${title}</span>${sub ? `<small>${sub}</small>` : ''}</h1><div class="am-phr">${right}</div></div>`;
const tabsHTML = (base, cur, list) => `<nav class="am-tabs" role="tablist" aria-label="Onglets">${list.map(([k, t, n]) => `<button type="button" role="tab" aria-selected="${cur === k}" class="${cur === k ? 'on' : ''}" data-go="${esc(base + (k ? '/' + k : ''))}"><span>${esc(t)}</span>${n != null && n !== '' ? cnt(n) : ''}</button>`).join('')}</nav>`;

// ---------------------------------------------------------------- tableau de bord
PAGES.home = V => {
  const L = V.L; const d = X.dash(L);
  const tile = (n, t, i, go, k = '') => `<button type="button" class="am-tile ${k}" data-go="${go}">${ic(i)}<b>${num(n)}</b><span>${esc(t)}</span></button>`;
  const max = Math.max(1, ...Object.values(d.byStatus));
  const order = X.STATUSES.concat(['(sans statut)']).filter(s => d.byStatus[s]);
  const lic = L.lics.map(l => { const used = l.metric === 'Utilisateur' ? l.users.length : l.items.length; const pct = l.qty ? Math.round(100 * used / l.qty) : 0; return `<tr><td>${lk(esc(l.name), 'license/' + l.id)}</td><td class="num">${l.metric === 'Cœur' ? `<span class="am-mut" title="Métrique par cœur : voir la position de licences">${num(l.qty)} cœurs</span>` : `${num(used)} / ${num(l.qty)}`}</td><td>${l.metric === 'Cœur' ? '' : `<span class="am-bar ${pct > 100 ? 'ko' : pct >= 95 ? 'warn' : ''}"><i style="width:${Math.min(100, pct)}%"></i></span>`}</td></tr>`; }).join('');
  const ctr = d.ctr.map(([c, i]) => `<li class="${i.lvl}">${ic(i.lvl === 'ko' ? 'err' : 'warn', 'sm')}<div>${lk(esc(c.name), 'contract/' + c.id)}<small>${esc(i.state)}</small></div></li>`).join('');
  return `<div class="am-pg">${head('Tableau de bord', 'chart', `<span class="am-dsel">${ic('chart', 'sm')}Parc · Aurora</span>`)}
    <div class="am-tiles">${tile(d.total, 'Ordinateurs', 'pc', 'list/Computer')}${tile(d.monitors, 'Moniteurs', 'screen', 'list/Monitor')}${tile(d.sw, 'Logiciels', 'apps', 'software')}${tile(L.lics.length, 'Licences', 'key', 'licenses')}${tile(L.contracts.length, 'Contrats', 'sign', 'contracts')}${tile(d.unmanaged, 'Équipements non gérés', 'radar', 'unmanaged', d.unmanaged ? 'warn' : '')}${tile(L.tickets.filter(t => t.status !== 'Clos' && t.status !== 'Résolu').length, 'Tickets en cours', 'headset', 'tickets')}</div>
    <div class="am-dgrid">
      <section class="am-card"><h2>Ordinateurs par statut</h2><div class="am-hbars">${order.map(s => `<div><span>${esc(s)}</span><i class="${stCls(s === '(sans statut)' ? '' : s)}" style="width:${Math.max(2, Math.round(100 * d.byStatus[s] / max))}%"></i><b>${d.byStatus[s]}</b></div>`).join('')}</div></section>
      <section class="am-card"><h2>Alertes</h2><ul class="am-alerts"><li class="${d.ghosts ? 'warn' : 'ok'}">${ic(d.ghosts ? 'warn' : 'ok', 'sm')}<div>${lk(`${d.ghosts} poste(s) sans inventaire depuis plus de ${X.GHOST_DAYS} jours`, 'report/recon')}<small>Politique de gestion du parc, revue mensuelle</small></div></li><li class="${d.wSoon ? 'warn' : 'ok'}">${ic(d.wSoon ? 'warn' : 'ok', 'sm')}<div>${lk(`${d.wSoon} matériel(s) en service dont la garantie expire dans 90 jours`, 'report/warranty')}<small>${d.wOut} portable(s) en service déjà hors garantie</small></div></li>${ctr}</ul></section>
      <section class="am-card wide"><h2>Licences : consommation</h2><table class="am-t compact"><thead><tr><th>Licence</th><th class="num">Affectées / acquises</th><th></th></tr></thead><tbody>${lic}</tbody></table><p class="am-mut am-note">Une affectation n'est pas une installation : seule la position de licences (Outils &gt; Rapports) croise droits et déploiements.</p></section>
    </div></div>`;
};

// ---------------------------------------------------------------- listes du parc (Ordinateurs, Moniteurs, Matériels réseau, Périphériques)
PAGES.list = (V, p) => listPage(V, p[1] || 'Computer', false);
PAGES.trash = (V, p) => listPage(V, p[1] || 'Computer', true);
function listPage(V, it, trash) {
  const L = V.L; if (!X.ITEMTYPES[it]) it = 'Computer';
  const st = V.ui.sort['a.' + it + (trash ? '.t' : '')] || {};
  const COLS = X.COLS[it];
  const rows = X.search(L, it, applied(V, it), { trash });
  const cols = COLS.map(k => { const f = X.field(it, k); return { t: f.t, s: a => { const v = f.get(a, L); return k === 'lastInv' ? (v || '0') : v; }, v: a => { const v = f.get(a, L); if (k === 'name') return lk(`<b>${esc(v || '(sans nom)')}</b>`, 'asset/' + a.id); if (k === 'status') return stat(v); if (f.type === 'date') return esc(dfr(v)); return esc(v); }, cls: k === 'serial' ? 'mono' : k === 'name' ? 'nm' : '' }; });
  void st;
  const right = trash ? btn('Retour à la liste', null, {}).replace('<button', `<button data-go="list/${it}"`) : `${btn('Ajouter', null, { i: 'plus', pri: 1 }).replace('<button', `<button data-go="asset/new/${it}"`)}${btn('', null, { i: 'trash', aria: 'Afficher la corbeille', title: 'Afficher la corbeille' }).replace('<button', `<button data-go="trash/${it}"`)}`;
  return `<div class="am-pg">${head((trash ? 'Corbeille : ' : '') + X.ITEMTYPES[it], TYPE_IC[it], right)}${trash ? banner('info', 'Les éléments mis à la corbeille restent restaurables. Ils ne sont plus comptés dans le parc ni dans les licences.') : ''}${critHTML(V, it)}${table(V, rows, cols, { key: 'a.' + it + (trash ? '.t' : ''), sel: true, id: a => a.id, mass: trash ? 'trash' : 'asset', empty: 'Aucun élément trouvé' })}</div>`;
}

// ---------------------------------------------------------------- fiche d'un élément du parc
PAGES.asset = (V, p) => {
  const L = V.L;
  if (p[1] === 'new') return newAsset(V, p[2] || 'Computer');
  const a = Q.asset(L, p[1]); if (!a) return `<div class="am-pg">${banner('err', 'Élément introuvable (il a peut-être été supprimé).')}</div>`;
  const tab = p[2] || ''; const base = 'asset/' + a.id;
  const docs = Q.docsOf(L, 'Computer', a.id); const tk = Q.ticketsOf(L, 'Computer', a.id).length + Q.changesOf(L, 'Computer', a.id).length;
  const sw = a.it === 'Computer' ? (a.sw ? a.sw.split(',').filter(Boolean).map(k => X.normalize(L.dictApplied, k)).filter(n => n && !n.ignore).length : 0) : null;
  const T = [['', X.ITEMTYPE1[a.it]]];
  if (a.it === 'Computer') T.push(['sw', 'Logiciels', sw]);
  T.push(['mgmt', 'Gestion'], ['contracts', 'Contrats', (a.contracts || []).length], ['docs', 'Documents', docs.length], ['itil', 'Assistance', tk], ['hist', 'Historique', a.h.length]);
  const body = (ASSET_TABS[tab] || ASSET_TABS[''])(V, a);
  const title = `${esc(a.name)}${a.del ? ' ' + badge('Dans la corbeille', 'ko') : ''}`;
  const right = a.del ? btn('Restaurer', 'restore1', { x: a.id, i: 'undo' }) : btn('Mettre à la corbeille', 'trash1', { x: a.id, i: 'trash', cls: 'danger' });
  return `<div class="am-pg">${head(title, TYPE_IC[a.it], right, `${esc(X.ITEMTYPE1[a.it])} · ${esc(X.ENT_FULL[a.ent] || '')} · ID ${a.id}`)}<div class="am-form">${tabsHTML(base, tab, T)}<div class="am-tabb">${body}</div></div></div>`;
};
const saveBar = (V, key, act, x) => V.dirty(key) ? `<div class="am-dirty">${ic('info', 'sm')}<span>Modifications non enregistrées</span>${btn('Annuler', 'drop', { x: key, cls: 'ghost' })}${btn('Sauvegarder', act, { x, i: 'save', pri: 1 })}</div>` : `<div class="am-savebar">${btn('Sauvegarder', act, { x, i: 'save', pri: 1, dis: true })}</div>`;
const inp = (V, key, rec, f, o = {}) => { const v = V.val(key, rec, f); return `<input type="${o.type || 'text'}" data-f="${esc(f)}" value="${esc(v == null ? '' : (o.date ? dfr(v) || v : v))}" ${o.ph ? `placeholder="${esc(o.ph)}"` : o.date ? 'placeholder="JJ/MM/AAAA"' : ''} ${o.list ? `list="${o.list}"` : ''} aria-label="${esc(o.label || f)}">`; };
const sel = (V, key, rec, f, list, o = {}) => `<select data-f="${esc(f)}" aria-label="${esc(o.label || f)}">${opts(list, V.val(key, rec, f), o.empty == null ? '-----' : o.empty)}</select>`;
const ASSET_TABS = {
  '': (V, a) => {
    const L = V.L; const k = 'asset:' + a.id; const T = X.TYPES[a.it] || [];
    const u = a.user ? Q.user(L, a.user) : null;
    const inv = a.it === 'Computer' ? `<section class="am-box"><h3>${ic('radar', 'sm')}Inventaire</h3><div class="am-grid">${fld('Source de mise à jour', ro(esc(a.src || '')), { ro: 1 })}${fld('Dernier inventaire', ro(`${esc(dfr(a.lastInv))}${a.lastInv && DT.diff(a.lastInv, L.today) > X.GHOST_DAYS ? ' ' + badge(`il y a ${DT.diff(a.lastInv, L.today)} j`, 'ko') : ''}`), { ro: 1 })}${fld('UUID', ro(`<code>${esc(a.uuid || '')}</code>`), { ro: 1 })}${fld('Système d\'exploitation', ro(esc(a.os || '')), { ro: 1 })}${fld('Dernière synchronisation Intune', ro(a.mdm ? esc(dfr(a.mdm)) : '<span class="am-mut">absent d\'Intune</span>'), { ro: 1 })}${fld('Dernière connexion à l\'annuaire', ro(esc(dfr(a.ad) || '')), { ro: 1 })}${a.created ? fld('Date de création', ro(esc(dfr(a.created))), { ro: 1 }) : ''}${a.uip ? fld('Adresse IP vue', ro(`<code>${esc(a.uip)}</code>`), { ro: 1 }) : ''}</div></section>` : '';
    const virt = a.type === 'Machine virtuelle' ? `<section class="am-box"><h3>${ic('cpu', 'sm')}Virtualisation</h3><div class="am-grid">${fld('Hôte', ro(lk(esc(a.host), 'asset/' + ((Q.byName(L, a.host) || {}).id || ''))), { ro: 1 })}${fld('Processeurs virtuels (vCPU)', ro(`<b>${a.vcpu}</b>`), { ro: 1 })}${fld('Rôle', ro(esc(a.role || '')), { ro: 1, full: 1 })}${fld('Pic d\'utilisation CPU (30 jours)', ro(a.cpuPeak != null ? a.cpuPeak + ' %' : ''), { ro: 1 })}${a.sql ? fld('Microsoft SQL Server', ro(`<b>SQL Server ${esc(a.sql.ver)} ${esc(a.sql.ed)}</b>`), { ro: 1 }) : ''}</div></section>` : a.sockets ? `<section class="am-box"><h3>${ic('cpu', 'sm')}Processeurs</h3><div class="am-grid">${fld('Processeurs physiques', ro(`<b>${a.sockets}</b>`), { ro: 1 })}${fld('Cœurs par processeur', ro(`<b>${a.cores}</b>`), { ro: 1 })}${fld('Cœurs physiques au total', ro(`<b>${a.sockets * a.cores}</b>`), { ro: 1 })}${fld('Machines virtuelles hébergées', ro(esc(L.assets.filter(v => !v.del && v.host === a.name).map(v => v.name).join(', ') || '—')), { ro: 1, full: 1 })}</div></section>` : '';
    return `<div data-rec="${k}"><div class="am-grid">
      ${fld('Nom', inp(V, k, a, 'name', { label: 'Nom' }), { req: 1 })}${fld('Statut', sel(V, k, a, 'status', X.STATUSES, { label: 'Statut' }))}
      ${fld('Entité', ro(esc(X.ENT_FULL[a.ent] || '')), { ro: 1 })}${fld('Lieu', sel(V, k, a, 'loc', X.LOCATIONS, { label: 'Lieu' }))}
      ${fld('Type', ro(esc(a.type || '')), { ro: 1 })}${fld('Fabricant', ro(esc(a.mfr || '')), { ro: 1 })}
      ${fld('Modèle', ro(esc(a.model || '')), { ro: 1 })}${fld('Numéro de série', inp(V, k, a, 'serial', { label: 'Numéro de série' }))}
      ${fld('Numéro d\'inventaire', inp(V, k, a, 'inv', { label: 'Numéro d\'inventaire' }))}${fld('Utilisateur', inp(V, k, a, 'user', { label: 'Utilisateur (identifiant)', list: 'am-users', ph: 'identifiant, ex. prenom.nom' }), { help: u ? esc(u.name) + (u.dept ? ' · ' + esc(u.dept) : '') + (u.left ? ` · <b class="am-ko">parti le ${esc(dfr(u.left))}</b>` : '') : '' })}
      ${fld('Groupe', inp(V, k, a, 'group', { label: 'Groupe' }))}${fld('Commentaires', `<textarea data-f="comment" rows="2" aria-label="Commentaires">${esc(V.val(k, a, 'comment') || '')}</textarea>`, { full: 1 })}
      </div>${saveBar(V, k, 'assetsave', a.id)}</div>${virt}${inv}`;
  },
  sw: (V, a) => {
    const L = V.L; const keys = (a.sw || '').split(',').filter(Boolean);
    const rows = keys.map(k => { const raw = X.RAW[k] || [k, '', '']; const n = X.normalize(L.dictApplied, k); return { k, raw, n }; });
    const lics = Q.licsOfAsset(L, a);
    return `<section class="am-box"><h3>Installations</h3><table class="am-t compact"><thead><tr><th>Logiciel</th><th>Version</th><th>Éditeur</th><th>Nom remonté par l'agent</th></tr></thead><tbody>${rows.map(r => r.n && r.n.ignore ? `<tr class="dim"><td colspan="3"><i class="am-mut">Non importé (dictionnaire)</i></td><td class="am-raw">${esc(r.raw[0])}</td></tr>` : `<tr><td>${lk(esc(r.n.name), 'software/' + encodeURIComponent(r.n.name))}</td><td class="mono">${esc(r.n.version)}</td><td>${esc(r.n.publisher)}</td><td class="am-raw">${esc(r.raw[0])}</td></tr>`).join('') || '<tr><td colspan="4" class="am-empty">Aucun logiciel</td></tr>'}</tbody></table></section>
      <section class="am-box"><h3>Licences affectées</h3>${lics.length ? `<ul class="am-ul">${lics.map(l => `<li>${ic('key', 'sm')}${lk(esc(l.name), 'license/' + l.id)} <span class="am-mut">${esc(l.metric)}</span></li>`).join('')}</ul>` : '<p class="am-mut">Aucune licence affectée à cet élément.</p>'}</section>`;
  },
  mgmt: (V, a) => {
    const L = V.L; const k = 'asset:' + a.id; const ic0 = a.ic; const we = X.wEnd(ic0); const v = vnc(ic0, L.today);
    return `<div data-rec="${k}"><section class="am-box"><h3>Informations financières et administratives</h3><div class="am-grid">
      ${fld('Fournisseur', sel(V, k, a, 'ic.supplier', Object.entries(X.SUPPLIERS).map(([id, s]) => [id, s.name]), { label: 'Fournisseur' }))}${fld('Numéro de commande', inp(V, k, a, 'ic.order', { label: 'Numéro de commande' }))}
      ${fld('Bon de livraison', inp(V, k, a, 'ic.bl', { label: 'Bon de livraison' }))}${fld('Numéro de facture', inp(V, k, a, 'ic.invoice', { label: 'Numéro de facture' }))}
      ${fld('Date d\'achat', inp(V, k, a, 'ic.buy', { date: 1, label: 'Date d\'achat' }))}${fld('Date de livraison', inp(V, k, a, 'ic.delivery', { date: 1, label: 'Date de livraison' }))}
      ${fld('Date de mise en service', inp(V, k, a, 'ic.use', { date: 1, label: 'Date de mise en service' }))}${fld('Valeur', inp(V, k, a, 'ic.value', { label: 'Valeur (€ HT)' }), { help: 'Montant hors taxes, en euros' })}
      ${fld('Date de réforme', inp(V, k, a, 'ic.decom', { date: 1, label: 'Date de réforme' }))}${fld('Valeur nette comptable', ro(v == null ? '<span class="am-mut">non calculable (valeur, durée ou date manquante)</span>' : `<b>${eur(v)}</b> <span class="am-mut">au ${esc(dfr(L.today))}</span>`), { ro: 1 })}
    </div></section><section class="am-box"><h3>Garantie et amortissement</h3><div class="am-grid">
      ${fld('Date de début de garantie', inp(V, k, a, 'ic.wStart', { date: 1, label: 'Date de début de garantie' }))}${fld('Durée de garantie (mois)', inp(V, k, a, 'ic.wMonths', { label: 'Durée de garantie (mois)' }))}
      ${fld('Date de fin de garantie', ro(we ? `${esc(dfr(we))} ${we < L.today ? badge('expirée', 'ko') : DT.diff(L.today, we) <= 90 ? badge('expire bientôt', 'warn') : badge('active', 'ok')}` : ''), { ro: 1 })}${fld('Type d\'amortissement', sel(V, k, a, 'ic.amort', X.AMORT, { label: 'Type d\'amortissement' }))}
      ${fld('Durée d\'amortissement (années)', inp(V, k, a, 'ic.amortYears', { label: 'Durée d\'amortissement (années)' }))}${fld('Coût total de possession', ro(`${eur((+ic0.value || 0) + Q.contractsOf(L, a).reduce((s, c) => s + (c.maxItems ? (+c.annual || 0) / c.maxItems : 0), 0))} <span class="am-mut">(achat + quote-part des contrats chiffrés)</span>`), { ro: 1 })}
    </div></section>${saveBar(V, k, 'assetsave', a.id)}</div>`;
  },
  contracts: (V, a) => {
    const L = V.L; const cs = Q.contractsOf(L, a);
    return `<section class="am-box"><h3>Ajouter un contrat</h3><div class="am-inline"><select data-q="actr.${a.id}" aria-label="Contrat">${opts(L.contracts.filter(c => !cs.includes(c)).map(c => [c.id, `${c.id} · ${c.name}`]), V.ui.q['actr.' + a.id], '-----')}</select>${btn('Ajouter', 'assetctr', { x: a.id, i: 'plus', pri: 1 })}</div></section>
      <table class="am-t"><thead><tr><th>Nom</th><th>Numéro</th><th>Type</th><th>Fournisseur</th><th>Échéance</th><th></th></tr></thead><tbody>${cs.map(c => { const i = X.contractInfo(L, c); return `<tr><td>${lk(esc(c.name), 'contract/' + c.id)}</td><td class="mono">${esc(c.num)}</td><td>${esc(c.type)}</td><td>${esc(X.supName(c.supplier))}</td><td><span class="am-due ${i.lvl}">${esc(i.state)}</span></td><td>${btn('', 'assetctrdel', { x: c.id + '|' + a.id, i: 'x', aria: 'Retirer ce contrat', cls: 'ghost' })}</td></tr>`; }).join('') || '<tr><td colspan="6" class="am-empty">Aucun contrat lié</td></tr>'}</tbody></table>`;
  },
  docs: (V, a) => docsTab(V, 'Computer', a.id),
  itil: (V, a) => {
    const L = V.L; const tk = Q.ticketsOf(L, 'Computer', a.id), ch = Q.changesOf(L, 'Computer', a.id);
    return `<div class="am-btnrow">${btn('Nouveau ticket pour cet élément', 'newticket', { x: 'Computer|' + a.id, i: 'plus', pri: 1 })}${btn('Nouveau changement pour cet élément', 'newchange', { x: 'Computer|' + a.id, i: 'chg' })}</div>
      <section class="am-box"><h3>Tickets</h3>${ticketRows(L, tk)}</section><section class="am-box"><h3>Changements</h3>${changeRows(L, ch)}</section>`;
  },
  hist: (V, a) => `<table class="am-t compact"><thead><tr><th>Date</th><th>Utilisateur</th><th>Champ</th><th>Modification</th></tr></thead><tbody>${a.h.slice().reverse().map(h => `<tr><td>${esc(dfr(h.d))}</td><td>${esc(h.by)}</td><td>${esc(h.f)}</td><td>${h.o !== '' ? `<s>${esc(h.o)}</s> ${ic('chevr', 'xs')} ` : ''}${esc(h.n)}</td></tr>`).join('') || '<tr><td colspan="4" class="am-empty">Aucun historique</td></tr>'}</tbody></table>`,
};
function newAsset(V, it) {
  if (!X.ITEMTYPES[it]) it = 'Computer'; const k = 'new:' + it; const d = V.draft(k);
  return `<div class="am-pg">${head('Nouvel élément : ' + X.ITEMTYPE1[it], TYPE_IC[it])}<div class="am-form solo" data-rec="${k}"><div class="am-grid">
    ${fld('Nom', `<input type="text" data-f="name" value="${esc(d.name || '')}" aria-label="Nom">`, { req: 1 })}${fld('Statut', `<select data-f="status" aria-label="Statut">${opts(X.STATUSES, d.status, '-----')}</select>`)}
    ${fld('Entité', `<select data-f="ent" aria-label="Entité">${opts(Object.entries(X.ENTITIES), d.ent || 'aurora')}</select>`)}${fld('Lieu', `<select data-f="loc" aria-label="Lieu">${opts(X.LOCATIONS, d.loc, '-----')}</select>`)}
    ${fld('Type', `<select data-f="type" aria-label="Type">${opts(X.TYPES[it] || [], d.type, '-----')}</select>`)}${fld('Fabricant', `<input type="text" data-f="mfr" value="${esc(d.mfr || '')}" aria-label="Fabricant">`)}
    ${fld('Modèle', `<input type="text" data-f="model" value="${esc(d.model || '')}" aria-label="Modèle">`)}${fld('Numéro de série', `<input type="text" data-f="serial" value="${esc(d.serial || '')}" aria-label="Numéro de série">`)}
    ${fld('Numéro d\'inventaire', `<input type="text" data-f="inv" value="${esc(d.inv || '')}" aria-label="Numéro d'inventaire">`)}${fld('Commentaires', `<textarea data-f="comment" rows="2" aria-label="Commentaires">${esc(d.comment || '')}</textarea>`, { full: 1 })}
  </div><div class="am-savebar">${btn('Ajouter', 'assetadd', { x: it, i: 'plus', pri: 1 })}</div></div></div>`;
}
function docsTab(V, t, id) {
  const L = V.L; const ds = Q.docsOf(L, t, id); const key = `adoc.${t}.${id}`;
  return `<section class="am-box"><h3>Ajouter un document existant</h3><div class="am-inline"><select data-q="${esc(key)}" aria-label="Document">${opts(L.docs.filter(d => !ds.includes(d)).map(d => [d.id, `${d.name} (${d.cat || 'sans rubrique'})`]), V.ui.q[key], '-----')}</select>${btn('Ajouter', 'doclinkq', { x: `${t}|${id}`, i: 'link', pri: 1 })}</div></section>
    <table class="am-t"><thead><tr><th>Nom</th><th>Rubrique</th><th>Date</th><th>Fichier</th><th></th></tr></thead><tbody>${ds.map(d => `<tr><td>${lk(esc(d.name), 'document/' + d.id)}</td><td>${esc(d.cat)}</td><td>${esc(dfr(d.date))}</td><td class="am-file">${ic('doc', 'xs')}${esc(d.file)}</td><td>${btn('', 'docunlink', { x: `${d.id}|${t}|${id}`, i: 'x', aria: 'Retirer ce document', cls: 'ghost' })}</td></tr>`).join('') || '<tr><td colspan="5" class="am-empty">Aucun document lié</td></tr>'}</tbody></table>`;
}
const tStat = s => `<span class="am-st ${s === 'Nouveau' ? 'info' : s === 'Clos' || s === 'Résolu' || s === 'Appliqué' ? 'ok' : s === 'Annulé' ? 'mut' : 'warn'}"><i></i>${esc(s)}</span>`;
function ticketRows(L, list) { return `<table class="am-t compact"><thead><tr><th>ID</th><th>Titre</th><th>Type</th><th>Statut</th><th>Ouverture</th></tr></thead><tbody>${list.map(t => `<tr><td class="mono">${t.id}</td><td>${lk(esc(t.title), 'ticket/' + t.id)}</td><td>${esc(t.type)}</td><td>${tStat(t.status)}</td><td>${esc(dfr(t.date))}</td></tr>`).join('') || '<tr><td colspan="5" class="am-empty">Aucun ticket</td></tr>'}</tbody></table>`; }
function changeRows(L, list) { return `<table class="am-t compact"><thead><tr><th>ID</th><th>Titre</th><th>Statut</th><th>Éléments</th><th>Ouverture</th></tr></thead><tbody>${list.map(c => `<tr><td class="mono">${c.id}</td><td>${lk(esc(c.title), 'change/' + c.id)}</td><td>${tStat(c.status)}</td><td class="num">${c.items.length}</td><td>${esc(dfr(c.date))}</td></tr>`).join('') || '<tr><td colspan="5" class="am-empty">Aucun changement</td></tr>'}</tbody></table>`; }
X.amRows = { ticketRows, changeRows, docsTab, head, tabsHTML, saveBar, inp, sel, critHTML };

// ---------------------------------------------------------------- équipements non gérés
PAGES.unmanaged = V => {
  const L = V.L;
  const rows = L.unmanaged;
  const cols = [
    { t: 'Nom', s: u => u.name, v: u => `<b>${esc(u.name)}</b>` }, { t: 'Adresse IP', s: u => u.ip, v: u => `<code>${esc(u.ip)}</code>` }, { t: 'Adresse MAC', s: u => u.mac, v: u => `<code>${esc(u.mac)}</code>` },
    { t: 'Fabricant (OUI)', s: u => u.mfr, v: u => esc(u.mfr) }, { t: 'Type détecté', v: u => esc(u.kind) }, { t: 'Dernière détection', s: u => u.seen, v: u => esc(dfr(u.seen)) },
    { t: 'Tickets', v: u => { const n = Q.ticketsOf(L, 'Unmanaged', u.id).length; return n ? badge(n + ' ticket' + (n > 1 ? 's' : ''), 'info') : '<span class="am-mut">—</span>'; } },
    { t: 'Actions', v: u => u.done ? (u.to ? `${badge('Converti', 'ok')} ${lk('Ouvrir la fiche', 'asset/' + u.to)}` : badge('Converti', 'ok')) : `<div class="am-rowb">${btn('Convertir', 'umconvert', { x: u.id, i: 'chg', title: 'Créer la fiche correspondante dans le parc' })}${btn('Nouveau ticket pour cet élément', 'newticket', { x: 'Unmanaged|' + u.id, i: 'plus', cls: 'ghost' })}</div>` },
  ];
  return `<div class="am-pg">${head('Équipements non gérés', 'radar', '', 'Vus par la découverte réseau, sans agent ni fiche dans le parc')}${banner('info', 'La découverte réseau (SNMP, NetBIOS, ARP) voit ce qui répond sur le réseau. Convertir crée une fiche dans le parc ; un appareil qui n\'a rien à faire là ne se convertit pas, il se signale.')}${table(V, rows, cols, { key: 'unm' })}</div>`;
};

// ---------------------------------------------------------------- logiciels
PAGES.software = (V, p) => {
  const L = V.L; if (p[1]) return swPage(V, decodeURIComponent(p[1]), p[2] || '');
  const q = norm(V.ui.q['sw.q'] || ''); const cf = V.ui.q['sw.cat'] || '';
  const all = X.catalog(L); const rows = all.filter(s => (!q || norm(s.name + ' ' + s.publisher).includes(q)) && (!cf || (cf === '-' ? !s.cat : s.cat === cf)));
  const changed = JSON.stringify(L.dict) !== JSON.stringify(L.dictApplied);
  const cols = [
    { t: 'Nom', s: s => s.name, v: s => lk(`<b>${esc(s.name)}</b>`, 'software/' + encodeURIComponent(s.name)) }, { t: 'Éditeur', s: s => s.publisher, v: s => esc(s.publisher) },
    { t: 'Versions', s: s => Object.keys(s.versions).length, v: s => esc(Object.keys(s.versions).length), cls: 'num' }, { t: 'Installations', s: s => s.n, v: s => `<b>${num(s.n)}</b>`, cls: 'num' },
    { t: 'Catégorie', s: s => s.cat, v: s => s.cat ? badge(esc(s.cat), s.cat === 'Interdit' ? 'ko' : s.cat === 'Catalogue : sous licence' ? 'info' : '') : '<span class="am-mut">—</span>' },
    { t: 'Licences', s: s => s.lics.length, v: s => s.lics.length ? s.lics.map(l => lk(esc(l.id), 'license/' + l.id)).join(', ') : '<span class="am-mut">—</span>' },
  ];
  return `<div class="am-pg">${head('Logiciels', 'apps', `${btn('Dictionnaire des logiciels', null, { i: 'list' }).replace('<button', '<button data-go="rules/dict"')}`, `${all.length} logiciels au catalogue · ${num(X.installs(L).length)} installations`)}
    ${changed ? banner('warn', `Les règles du dictionnaire ont changé depuis le dernier rejeu : le catalogue ci-dessous montre encore l'ancien résultat. ${lk('Ouvrir le dictionnaire', 'rules/dict')}`) : ''}
    <div class="am-filters"><div class="am-fs">${ic('search')}<input type="search" data-q="sw.q" value="${esc(V.ui.q['sw.q'] || '')}" placeholder="Filtrer par nom ou éditeur" aria-label="Filtrer les logiciels"></div><select data-q="sw.cat" aria-label="Catégorie">${opts([['-', 'Sans catégorie']].concat(X.SW_CATS.map(c => [c, c])), cf, 'Toutes les catégories')}</select></div>
    ${table(V, rows, cols, { key: 'sw', empty: 'Aucun logiciel' })}</div>`;
};
function swPage(V, name, tab) {
  const L = V.L; const s = X.catalog(L).find(x => x.name === name);
  if (!s) return `<div class="am-pg">${banner('warn', `Le logiciel « ${esc(name)} » n'existe plus au catalogue (le dictionnaire l'a peut-être renommé ou exclu). ${lk('Retour aux logiciels', 'software')}`)}</div>`;
  const base = 'software/' + encodeURIComponent(name);
  const T = [['', 'Logiciel'], ['versions', 'Versions', Object.keys(s.versions).length], ['inst', 'Installations', s.n], ['lics', 'Licences', s.lics.length]];
  let body = '';
  if (tab === 'versions') body = `<table class="am-t"><thead><tr><th>Version</th><th class="num">Installations</th></tr></thead><tbody>${Object.entries(s.versions).sort((a, b) => b[1] - a[1]).map(([v, n]) => `<tr><td class="mono">${esc(v)}</td><td class="num">${n}</td></tr>`).join('')}</tbody></table>`;
  else if (tab === 'inst') {
    const ins = X.swInstalls(L, name).map(i => ({ i, a: Q.asset(L, i.a) })).filter(r => r.a);
    const cols = [{ t: 'Ordinateur', s: r => r.a.name, v: r => lk(`<b>${esc(r.a.name)}</b>`, 'asset/' + r.a.id), cls: 'nm' }, { t: 'Version', s: r => r.i.version, v: r => `<span class="mono">${esc(r.i.version)}</span>` }, { t: 'Nom remonté', v: r => `<span class="am-raw">${esc((X.RAW[r.i.key] || [''])[0])}</span>` }, { t: 'Utilisateur', s: r => uname(L, r.a.user), v: r => esc(uname(L, r.a.user)) }, { t: 'Statut', s: r => r.a.status, v: r => stat(r.a.status) }, { t: 'Lieu', s: r => r.a.loc, v: r => esc(r.a.loc) }];
    body = table(V, ins, cols, { key: 'inst.' + name, sel: true, id: r => r.a.id, mass: 'inst' });
  } else if (tab === 'lics') body = s.lics.length ? `<table class="am-t"><thead><tr><th>Licence</th><th>Métrique</th><th class="num">Nombre</th><th class="num">Affectées</th><th>Expiration</th></tr></thead><tbody>${s.lics.map(l => `<tr><td>${lk(esc(l.name), 'license/' + l.id)}</td><td>${esc(l.metric)}</td><td class="num">${l.qty}</td><td class="num">${l.metric === 'Utilisateur' ? l.users.length : l.items.length}</td><td>${esc(dfr(l.expire)) || '<span class="am-mut">perpétuelle</span>'}</td></tr>`).join('')}</tbody></table>` : `<p class="am-mut">Aucune licence n'est rattachée à ce logiciel. Une licence se rattache au logiciel normalisé : si le dictionnaire change le nom, le lien change aussi.</p>`;
  else { const k = 'swcat.' + name; const cur = V.ui.q[k] != null ? V.ui.q[k] : s.cat;
    body = `<div class="am-grid">${fld('Nom', ro(`<b>${esc(s.name)}</b>`), { ro: 1 })}${fld('Éditeur', ro(esc(s.publisher)), { ro: 1 })}${fld('Catégorie', `<select data-q="${esc(k)}" aria-label="Catégorie">${opts(X.SW_CATS, cur, '-----')}</select>`)}${fld('Installations', ro(`<b>${s.n}</b> sur ${new Set(s.assets).size} ordinateur(s)`), { ro: 1 })}</div><div class="am-savebar">${btn('Sauvegarder', 'swcat', { x: name, i: 'save', pri: 1, dis: cur === s.cat })}</div>`; }
  return `<div class="am-pg">${head(esc(name), 'apps', '', esc(s.publisher))}<div class="am-form">${tabsHTML(base, tab, T)}<div class="am-tabb">${body}</div></div></div>`;
}

// ---------------------------------------------------------------- licences
const licUsed = l => l.metric === 'Utilisateur' ? l.users.length : l.items.length;
const expBadge = (L, d) => !d ? '<span class="am-mut">perpétuelle</span>' : d < L.today ? `${esc(dfr(d))} ${badge('expirée', 'ko')}` : DT.diff(L.today, d) <= 60 ? `${esc(dfr(d))} ${badge(`dans ${DT.diff(L.today, d)} j`, 'warn')}` : esc(dfr(d));
PAGES.licenses = (V, p) => {
  const L = V.L;
  const cols = [
    { t: 'Nom', s: l => l.name, v: l => lk(`<b>${esc(l.name)}</b>`, 'license/' + l.id) }, { t: 'Logiciel', s: l => l.sw, v: l => esc(l.sw) }, { t: 'Type', s: l => l.type, v: l => esc(l.type) }, { t: 'Métrique', s: l => l.metric, v: l => esc(l.metric) },
    { t: 'Nombre', s: l => +l.qty, v: l => `<b>${num(l.qty)}</b>`, cls: 'num' }, { t: 'Affectées', s: l => licUsed(l), v: l => l.metric === 'Cœur' ? '<span class="am-mut">voir ELP</span>' : `${num(licUsed(l))}${licUsed(l) > l.qty ? ' ' + badge('dépassement', 'ko') : ''}`, cls: 'num' },
    { t: 'Date d\'expiration', s: l => l.expire || '9999', v: l => expBadge(L, l.expire) }, { t: 'Fournisseur', s: l => X.supName(l.supplier), v: l => esc(X.supName(l.supplier)) },
  ];
  return `<div class="am-pg">${head('Licences', 'key', '', 'Droits acquis : ce que prouvent les factures, pas ce qui est installé')}${table(V, L.lics, cols, { key: 'lics' })}</div>`;
};
PAGES.license = (V, p) => {
  const L = V.L; const l = Q.lic(L, p[1]); if (!l) return `<div class="am-pg">${banner('err', 'Licence introuvable.')}</div>`;
  const tab = p[2] || ''; const base = 'license/' + l.id; const byUser = l.metric === 'Utilisateur';
  const T = [['', 'Licence'], byUser ? ['users', 'Utilisateurs', l.users.length] : ['items', 'Éléments', l.items.length], ['docs', 'Documents', Q.docsOf(L, 'License', l.id).length]];
  let body;
  if (tab === 'items' && !byUser) {
    const rows = l.items.map(i => Q.asset(L, i)).filter(Boolean);
    const cols = [{ t: 'Nom', s: a => a.name, v: a => lk(`<b>${esc(a.name)}</b>`, 'asset/' + a.id), cls: 'nm' }, { t: 'Statut', s: a => a.status, v: a => stat(a.status) }, { t: 'Utilisateur', s: a => uname(L, a.user), v: a => esc(uname(L, a.user)) }, { t: 'Lieu', s: a => a.loc, v: a => esc(a.loc) }, { t: 'Installé', v: a => { const has = X.installs(L).some(x => x.a === a.id && x.name === l.sw); return has ? badge('oui', 'ok') : badge('non', 'warn'); } }];
    body = `<div class="am-usage"><b>${l.items.length}</b> affectée(s) sur <b>${l.qty}</b>${l.metric === 'Cœur' ? ' cœurs acquis' : ''}${l.allowOver ? ' · dépassement autorisé' : ''}</div>${table(V, rows, cols, { key: 'licitems.' + l.id, sel: true, id: a => a.id, mass: 'licitems', extra: btn('Ajouter des éléments', 'licadd', { x: l.id, i: 'plus' }) })}`;
  } else if (tab === 'users' && byUser) {
    const f = V.ui.q['lu.f.' + l.id] || ''; const q = norm(V.ui.q['lu.q.' + l.id] || '');
    const rows = l.users.map(u => Q.user(L, u) || { login: u, name: u }).filter(u => (!q || norm(u.name + ' ' + u.login).includes(q)) && (f === 'left' ? !!u.left && u.left <= L.today : f === 'active' ? !u.left || u.left > L.today : true));
    const cols = [{ t: 'Identifiant', s: u => u.login, v: u => lk(esc(u.login), 'user/' + u.login) }, { t: 'Nom', s: u => u.name, v: u => esc(u.name) }, { t: 'Service', s: u => u.dept, v: u => esc(u.dept || '') }, { t: 'Valide jusqu\'au', s: u => u.left || '', v: u => u.left ? `${esc(dfr(u.left))} ${u.left <= L.today ? badge('parti', 'ko') : ''}` : '' }];
    body = `<div class="am-usage"><b>${l.users.length}</b> affectée(s) sur <b>${l.qty}</b>${l.allowOver ? ' · dépassement autorisé' : ' · dépassement non autorisé'}</div><div class="am-filters"><div class="am-fs">${ic('search')}<input type="search" data-q="lu.q.${l.id}" value="${esc(V.ui.q['lu.q.' + l.id] || '')}" placeholder="Filtrer par nom" aria-label="Filtrer les utilisateurs"></div><select data-q="lu.f.${l.id}" aria-label="Filtre">${opts([['', 'Tous les utilisateurs'], ['left', 'Partis (date de validité passée)'], ['active', 'Actifs']], f)}</select></div>${table(V, rows, cols, { key: 'licusers.' + l.id, sel: true, id: u => u.login, mass: 'licusers', extra: btn('Ajouter des utilisateurs', 'licuadd', { x: l.id, i: 'plus' }) })}`;
  } else if (tab === 'docs') body = docsTab(V, 'License', l.id);
  else { const k = 'lic:' + l.id; const over = V.val(k, l, 'allowOver');
    body = `<div data-rec="${k}"><div class="am-grid">${fld('Nom', ro(`<b>${esc(l.name)}</b>`), { ro: 1 })}${fld('Logiciel', ro(lk(esc(l.sw), 'software/' + encodeURIComponent(l.sw))), { ro: 1 })}${fld('Type', ro(esc(l.type)), { ro: 1 })}${fld('Métrique', ro(esc(l.metric)), { ro: 1 })}
      ${fld('Nombre', inp(V, k, l, 'qty', { label: 'Nombre' }), { help: l.metric === 'Cœur' ? 'En cœurs (un pack de 2 cœurs = 2)' : '' })}${fld('Date d\'expiration', inp(V, k, l, 'expire', { date: 1, label: 'Date d\'expiration' }), { help: 'Vide = licence perpétuelle' })}
      ${fld('Date d\'achat', ro(esc(dfr(l.buy))), { ro: 1 })}${fld('Fournisseur', ro(esc(X.supName(l.supplier))), { ro: 1 })}${fld('Entité', ro(esc(X.ENT_FULL[l.ent] || '')), { ro: 1 })}
      ${fld('Autoriser le dépassement', `<label class="am-chk"><input type="checkbox" data-f="allowOver" ${over ? 'checked' : ''}> <span>Oui</span></label>`)}${fld('Commentaires', ro(esc(l.comment)), { ro: 1, full: 1 })}</div>${saveBar(V, k, 'licsave', l.id)}</div>`; }
  return `<div class="am-pg">${head(esc(l.name), 'key', '', `${esc(l.id)} · ${esc(l.metric)} · ${esc(l.type)}`)}<div class="am-form">${tabsHTML(base, tab, T)}<div class="am-tabb">${body}</div></div></div>`;
};

// ---------------------------------------------------------------- contrats
PAGES.contracts = V => {
  const L = V.L;
  const cols = [
    { t: 'Nom', s: c => c.name, v: c => lk(`<b>${esc(c.name)}</b>`, 'contract/' + c.id), cls: 'w200' }, { t: 'Numéro', s: c => c.num, v: c => `<span class="mono">${esc(c.num) || '<i class="am-mut">—</i>'}</span>` }, { t: 'Type', s: c => c.type, v: c => esc(c.type) },
    { t: 'Fournisseur', s: c => X.supName(c.supplier), v: c => esc(X.supName(c.supplier)) }, { t: 'Date de début', s: c => c.begin, v: c => esc(dfr(c.begin)) || '<i class="am-mut">—</i>' }, { t: 'Durée initiale', s: c => +c.duration, v: c => c.duration ? c.duration + ' mois' : '<i class="am-mut">—</i>' },
    { t: 'Renouvellement', s: c => c.renewal, v: c => esc(c.renewal) }, { t: 'Statut', s: c => c.status, v: c => esc(c.status) }, { t: 'Alerte', s: c => c.alert, v: c => esc(c.alert) || '<i class="am-mut">aucune</i>' },
  ];
  cols.splice(1, 0, { t: 'Échéance', s: c => { const i = X.contractInfo(L, c); return ({ ko: 0, warn: 1, ok: 2, done: 3 })[i.lvl] + (i.curEnd || ''); }, v: c => { const i = X.contractInfo(L, c); return `<span class="am-due ${i.lvl}">${esc(i.state)}</span>`; }, cls: 'wrap' });
  return `<div class="am-pg">${head('Contrats', 'sign', '', 'Échéances calculées au ' + esc(dfr(L.today)))}${table(V, L.contracts, cols, { key: 'ctrs', size: 20 })}</div>`;
};
PAGES.contract = (V, p) => {
  const L = V.L; const c = Q.contract(L, p[1]); if (!c) return `<div class="am-pg">${banner('err', 'Contrat introuvable.')}</div>`;
  const tab = p[2] || ''; const base = 'contract/' + c.id; const items = Q.itemsOfContract(L, c.id);
  const T = [['', 'Contrat'], ['items', 'Éléments', items.length], ['costs', 'Coûts', c.costs.length], ['docs', 'Documents', Q.docsOf(L, 'Contract', c.id).length]];
  let body;
  if (tab === 'items') {
    const cols = [{ t: 'Nom', s: a => a.name, v: a => lk(`<b>${esc(a.name)}</b>`, 'asset/' + a.id) }, { t: 'Type', s: a => X.ITEMTYPE1[a.it], v: a => esc(X.ITEMTYPE1[a.it]) }, { t: 'Numéro de série', s: a => a.serial, v: a => `<span class="mono">${esc(a.serial)}</span>` }, { t: 'Statut', s: a => a.status, v: a => stat(a.status) }];
    const k = 'ci.' + c.id;
    body = `<div class="am-usage"><b>${items.length}</b> élément(s)${c.maxItems ? ` sur un maximum de <b>${c.maxItems}</b>` : ' (pas de maximum)'}</div><section class="am-box"><h3>Ajouter un élément</h3><div class="am-inline"><input type="text" data-q="${k}" data-enter="ctritemadd" data-x="${c.id}" value="${esc(V.ui.q[k] || '')}" placeholder="Nom exact de l'élément, ex. SRV-BACKUP01" aria-label="Nom de l'élément" list="am-assets">${btn('Ajouter', 'ctritemadd', { x: c.id, i: 'plus', pri: 1 })}</div><datalist id="am-assets">${L.assets.filter(a => !a.del && (a.type === 'Serveur' || a.it !== 'Computer')).map(a => `<option value="${esc(a.name)}">`).join('')}</datalist></section>${table(V, items, cols, { key: 'ctritems.' + c.id, sel: true, id: a => a.id, mass: 'ctritems' })}`;
  } else if (tab === 'costs') {
    const q = V.ui.q; const k = 'cc.' + c.id + '.';
    body = `<table class="am-t"><thead><tr><th>Nom</th><th>Date de début</th><th>Date de fin</th><th class="num">Coût</th><th>Budget</th><th></th></tr></thead><tbody>${c.costs.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(dfr(x.begin))}</td><td>${esc(dfr(x.end))}</td><td class="num">${eur(x.value)}</td><td>${esc((X.BUDGETS.find(b => b[0] === x.budget) || ['', ''])[1])}</td><td>${btn('', 'costdel', { x: c.id + '|' + x.id, i: 'x', aria: 'Supprimer ce coût', cls: 'ghost' })}</td></tr>`).join('') || '<tr><td colspan="6" class="am-empty">Aucun coût</td></tr>'}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num"><b>${eur(c.costs.reduce((s, x) => s + x.value, 0))}</b></td><td colspan="2"></td></tr></tfoot></table>
      <section class="am-box"><h3>Ajouter un coût</h3><div class="am-grid">${fld('Nom', `<input type="text" data-q="${k}name" value="${esc(q[k + 'name'] || '')}" aria-label="Nom du coût">`, { req: 1 })}${fld('Budget', `<select data-q="${k}budget" aria-label="Budget">${opts(X.BUDGETS.map(b => [b[0], b[1]]), q[k + 'budget'], '-----')}</select>`)}${fld('Date de début', `<input type="text" data-q="${k}begin" value="${esc(q[k + 'begin'] || '')}" placeholder="JJ/MM/AAAA" aria-label="Date de début">`, { req: 1 })}${fld('Date de fin', `<input type="text" data-q="${k}end" value="${esc(q[k + 'end'] || '')}" placeholder="JJ/MM/AAAA" aria-label="Date de fin">`, { req: 1 })}${fld('Coût', `<input type="text" data-q="${k}value" value="${esc(q[k + 'value'] || '')}" placeholder="0,00" aria-label="Coût (€ HT)">`, { req: 1, help: '€ HT' })}</div><div class="am-savebar">${btn('Ajouter', 'costadd', { x: c.id, i: 'plus', pri: 1 })}</div></section>`;
  } else if (tab === 'docs') body = docsTab(V, 'Contract', c.id);
  else {
    const k = 'ctr:' + c.id; const i = X.contractInfo(L, Object.assign({}, c, { begin: DT.parse(V.val(k, c, 'begin')) || (V.val(k, c, 'begin') === '' ? '' : c.begin), duration: +V.val(k, c, 'duration') || 0, notice: +V.val(k, c, 'notice') || 0, renewal: V.val(k, c, 'renewal'), period: +V.val(k, c, 'period') || 0, status: V.val(k, c, 'status') }));
    body = `<div data-rec="${k}"><div class="am-grid">
      ${fld('Nom', ro(`<b>${esc(c.name)}</b>`), { ro: 1 })}${fld('Numéro', inp(V, k, c, 'num', { label: 'Numéro' }))}
      ${fld('Type de contrat', ro(esc(c.type)), { ro: 1 })}${fld('Fournisseur', ro(lk(esc(X.supName(c.supplier)), 'supplier/' + c.supplier)), { ro: 1 })}
      ${fld('Date de début', inp(V, k, c, 'begin', { date: 1, label: 'Date de début' }))}${fld('Durée initiale (mois)', inp(V, k, c, 'duration', { label: 'Durée initiale (mois)' }))}
      ${fld('Préavis (mois)', inp(V, k, c, 'notice', { label: 'Préavis (mois)' }), { help: '0 = aucun préavis prévu' })}${fld('Renouvellement', sel(V, k, c, 'renewal', X.RENEWALS, { label: 'Renouvellement', empty: '' }).replace('<option value=""></option>', ''))}
      ${fld('Période de reconduction (mois)', inp(V, k, c, 'period', { label: 'Période de reconduction (mois)' }))}${fld('Nombre maximal d\'éléments', inp(V, k, c, 'maxItems', { label: 'Nombre maximal d\'éléments' }), { help: '0 = illimité' })}
      ${fld('Statut', sel(V, k, c, 'status', X.CONTRACT_STATES, { label: 'Statut', empty: '' }).replace('<option value=""></option>', ''))}${fld('Alerte', `<select data-f="alert" aria-label="Alerte">${opts(X.ALERTS.map(a => [a, a || 'Aucune']), V.val(k, c, 'alert'))}</select>`, { help: 'Notification envoyée avant la fin et/ou avant la date limite de préavis' })}
      ${fld('Coût annuel', ro(c.annual ? eur(c.annual) : '<span class="am-mut">non renseigné</span>'), { ro: 1 })}${fld('Commentaires', ro(esc(c.comment)), { ro: 1, full: 1 })}
    </div>${saveBar(V, k, 'ctrsave', c.id)}</div>
    <section class="am-box am-calc"><h3>${ic('clock', 'sm')}Échéances calculées</h3>${i.missing ? banner('warn', 'Date de début ou durée manquante : l\'outil ne peut calculer ni la fin, ni la date limite de dénonciation, ni envoyer d\'alerte.') : `<dl class="am-dl"><dt>Fin de la période initiale</dt><dd>${esc(dfr(i.end))}</dd>${i.renewed ? `<dt>Reconductions déjà acquises</dt><dd>${i.renewed}</dd>` : ''}<dt>Échéance de la période en cours</dt><dd><b>${esc(dfr(i.curEnd))}</b></dd>${i.deadline ? `<dt>Date limite de dénonciation</dt><dd><b>${esc(dfr(i.deadline))}</b></dd>` : ''}<dt>État</dt><dd><span class="am-due ${i.lvl}">${esc(i.state)}</span></dd></dl>`}</section>`;
  }
  return `<div class="am-pg">${head(esc(c.name), 'sign', '', `${esc(c.id)} · ${esc(c.type)} · ${esc(X.supName(c.supplier))}`)}<div class="am-form">${tabsHTML(base, tab, T)}<div class="am-tabb">${body}</div></div></div>`;
};

// ---------------------------------------------------------------- fournisseurs et budgets
PAGES.suppliers = V => { const L = V.L; const rows = Object.entries(X.SUPPLIERS).map(([id, s]) => Object.assign({ id }, s));
  const cols = [{ t: 'Nom', s: s => s.name, v: s => lk(`<b>${esc(s.name)}</b>`, 'supplier/' + s.id) }, { t: 'Type de fournisseur', s: s => s.type, v: s => esc(s.type) }, { t: 'Ville', s: s => s.town, v: s => esc(s.town) }, { t: 'Téléphone', v: s => esc(s.phone) }, { t: 'Contrats', s: s => L.contracts.filter(c => c.supplier === s.id).length, v: s => L.contracts.filter(c => c.supplier === s.id).length, cls: 'num' }];
  return `<div class="am-pg">${head('Fournisseurs', 'truck')}${table(V, rows, cols, { key: 'sups' })}</div>`; };
PAGES.supplier = (V, p) => { const L = V.L; const s = X.SUPPLIERS[p[1]]; if (!s) return `<div class="am-pg">${banner('err', 'Fournisseur introuvable.')}</div>`;
  const cs = L.contracts.filter(c => c.supplier === p[1]); const as = L.assets.filter(a => !a.del && a.ic && a.ic.supplier === p[1]).length; const ls = L.lics.filter(l => l.supplier === p[1]);
  return `<div class="am-pg">${head(esc(s.name), 'truck', '', esc(s.type))}<div class="am-form solo"><div class="am-grid">${fld('Ville', ro(esc(s.town)), { ro: 1 })}${fld('Téléphone', ro(esc(s.phone)), { ro: 1 })}${fld('Site web', ro(esc(s.web)), { ro: 1 })}${fld('Éléments achetés chez ce fournisseur', ro(`<b>${as}</b>`), { ro: 1 })}${fld('Commentaires', ro(esc(s.note)), { ro: 1, full: 1 })}</div></div>
    <section class="am-box"><h3>Contrats</h3><ul class="am-ul">${cs.map(c => `<li>${ic('sign', 'sm')}${lk(esc(c.name), 'contract/' + c.id)} <span class="am-mut">${esc(c.status)}</span></li>`).join('') || '<li class="am-mut">Aucun contrat</li>'}</ul></section><section class="am-box"><h3>Licences</h3><ul class="am-ul">${ls.map(l => `<li>${ic('key', 'sm')}${lk(esc(l.name), 'license/' + l.id)}</li>`).join('') || '<li class="am-mut">Aucune licence</li>'}</ul></section></div>`; };
PAGES.budgets = V => { const L = V.L; const used = id => L.contracts.reduce((s, c) => s + c.costs.filter(x => x.budget === id).reduce((a, x) => a + x.value, 0), 0);
  return `<div class="am-pg">${head('Budgets', 'euro', '', 'Montants HT, alimentés par les coûts des contrats')}<table class="am-t"><thead><tr><th>Nom</th><th>Exercice</th><th class="num">Montant</th><th class="num">Engagé (coûts de contrats)</th><th class="num">Reste</th><th></th></tr></thead><tbody>${X.BUDGETS.map(([id, n, y, v]) => { const u = used(id); const pct = Math.round(100 * u / v); return `<tr><td><b>${esc(n)}</b> <span class="am-mut mono">${esc(id)}</span></td><td>${y}</td><td class="num">${eur(v)}</td><td class="num">${eur(u)}</td><td class="num">${eur(v - u)}</td><td><span class="am-bar"><i style="width:${Math.min(100, pct)}%"></i></span></td></tr>`; }).join('')}</tbody></table><p class="am-mut am-note">Le détail par poste budgétaire et l'atterrissage de l'année se suivent dans le cours « Budget et achats ». Ici, l'outil de parc ne voit que ce que tu as rattaché.</p></div>`; };

// ---------------------------------------------------------------- documents
const DOC_IC = { 'Preuve d\'achat': 'euro', Contrat: 'sign', Avenant: 'sign', Courrier: 'doc', Rapport: 'chart', Devis: 'doc', Procédure: 'list' };
PAGES.documents = V => {
  const L = V.L; const q = norm(V.ui.q['doc.q'] || ''); const cat = V.ui.q['doc.cat'] || '';
  const rows = L.docs.filter(d => (!q || norm(d.name + ' ' + d.file).includes(q)) && (!cat || d.cat === cat));
  const cols = [{ t: 'Nom', s: d => d.name, v: d => lk(`${ic(DOC_IC[d.cat] || 'doc', 'sm')}<b>${esc(d.name)}</b>`, 'document/' + d.id) }, { t: 'Rubrique', s: d => d.cat, v: d => esc(d.cat) }, { t: 'Date', s: d => d.date, v: d => esc(dfr(d.date)) }, { t: 'Fichier', s: d => d.file, v: d => `<span class="am-file">${esc(d.file)}</span>` }, { t: 'Éléments liés', s: d => d.links.length, v: d => d.links.length, cls: 'num' }];
  return `<div class="am-pg">${head('Documents', 'doc', btn('Ajouter', null, { i: 'plus', pri: 1 }).replace('<button', '<button data-go="document/new"'))}<div class="am-filters"><div class="am-fs">${ic('search')}<input type="search" data-q="doc.q" value="${esc(V.ui.q['doc.q'] || '')}" placeholder="Filtrer par nom" aria-label="Filtrer les documents"></div><select data-q="doc.cat" aria-label="Rubrique">${opts(X.DOC_CATS, cat, 'Toutes les rubriques')}</select></div>${table(V, rows, cols, { key: 'docs' })}</div>`;
};
function docBody(L, d) {
  const b = d.body || {};
  if (b.kind === 'bl') return `<div class="am-paper"><h4>BON DE LIVRAISON ${esc(d.name.split(' ')[3] || '')}</h4><p>Distrinet · Livraison du ${esc(dfr(d.date))} · Commande ${esc(X.NEWLOT.order)} · ${b.serials.length} × ${esc(X.NEWLOT.mfr)} ${esc(X.NEWLOT.model)}</p><ol class="am-serials">${b.serials.map(s => `<li><code>${esc(s)}</code></li>`).join('')}</ol>${b.note ? banner('warn', '<b>Réserves à la réception :</b> ' + esc(b.note)) : ''}</div>`;
  if (b.kind === 'wave') return `<div class="am-paper"><h4>Plan de déploiement : vague 1</h4><table class="am-t compact"><thead><tr><th>Utilisateur</th><th>Service</th><th>Nouveau poste</th></tr></thead><tbody>${b.rows.map(([u, n]) => `<tr><td>${esc(uname(L, u))} <span class="am-mut">(${esc(u)})</span></td><td>${esc((Q.user(L, u) || {}).dept || '')}</td><td class="mono">${esc(n)}</td></tr>`).join('')}</tbody></table><p>${esc(b.note)}</p></div>`;
  if (b.kind === 'invoice') { const tot = b.lines.reduce((s, l) => s + l[1] * l[2], 0); return `<div class="am-paper"><h4>${esc(d.cat === 'Devis' ? 'DEVIS' : d.name.startsWith('Bon de commande') ? 'BON DE COMMANDE' : 'FACTURE')}</h4><table class="am-t compact"><thead><tr><th>Désignation</th><th class="num">Qté</th><th class="num">PU HT</th><th class="num">Total HT</th></tr></thead><tbody>${b.lines.map(l => `<tr><td>${esc(l[0])}</td><td class="num">${l[1]}</td><td class="num">${eur(l[2])}</td><td class="num">${eur(l[1] * l[2])}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Total HT</td><td class="num"><b>${eur(tot)}</b></td></tr></tfoot></table>${b.note ? `<p>${esc(b.note)}</p>` : ''}</div>`; }
  if (b.kind === 'erase') return `<div class="am-paper"><h4>CERTIFICAT D'EFFACEMENT DES DONNÉES</h4><p>Recyclea certifie avoir effacé, le 12/03/2027, les supports de stockage des équipements ci-dessous, par commande d'assainissement du contrôleur (NVMe Sanitize, effacement cryptographique et effacement des blocs), vérifiée par échantillonnage, conformément au niveau « Purge » de la norme NIST SP 800-88. Un certificat par numéro de série.</p><ol class="am-serials">${b.serials.map(s => `<li><code>${esc(s)}</code></li>`).join('')}</ol><p class="am-mut">${b.serials.length} équipement(s).</p></div>`;
  if (b.kind === 'cession') return `<div class="am-paper"><h4>ATTESTATIONS DE CESSION</h4><table class="am-t compact"><thead><tr><th>Salarié</th><th>N° de série du poste</th><th class="num">Prix TTC</th></tr></thead><tbody>${b.rows.map(([u, s, pr]) => `<tr><td>${esc(uname(L, u))}</td><td class="mono">${esc(s)}</td><td class="num">${eur(pr)}</td></tr>`).join('')}</tbody></table><p>Postes vendus en l'état, après effacement certifié, au prix forfaitaire prévu par la politique de gestion du parc. Les droits logiciels (Windows OEM préinstallé mis à part) ne sont pas cédés.</p></div>`;
  if (b.kind === 'elp') { const f = b.frozen; return `<div class="am-paper"><h4>POSITION DE LICENCES FIGÉE AU ${esc(dfr(f.date))}</h4><table class="am-t compact"><thead><tr><th>Serveur</th><th>Mode</th><th>Édition</th><th class="num">Cœurs</th></tr></thead><tbody>${Object.entries(f.rows).map(([s, r]) => `<tr><td>${esc(s)}</td><td>${esc((X.ELP_MODES.find(m => m[0] === r.mode) || ['', ''])[1])}</td><td>${esc(r.ed || '—')}</td><td class="num">${+r.cores || 0}</td></tr>`).join('')}</tbody></table><p>SQL Server Standard : besoin ${f.tot.req.Standard} cœurs, droits ${f.tot.own.Standard}, écart ${f.tot.gap.Standard} · Enterprise : besoin ${f.tot.req.Enterprise}, droits ${f.tot.own.Enterprise}, écart ${f.tot.gap.Enterprise}.</p><p>CAL Windows Server ${esc(f.cal.ver)} : ${f.cal.p1qty} × CAL ${esc(norm(f.cal.p1type))}, ${f.cal.p2qty} × CAL ${esc(norm(f.cal.p2type))}.</p></div>`; }
  if (b.kind === 'audit') return `<div class="am-paper"><h4>EXPORT DE DÉPLOIEMENT</h4><p>Entité : <b>${esc(b.ent === 'all' ? 'toutes les entités (Aurora SAS et Fondation Aurora)' : X.ENTITIES[b.ent])}</b></p><p>Produits : ${b.products.map(x => `<b>${esc(x)}</b>`).join(', ')}</p><p class="am-mut">Le fichier joint liste, pour chaque produit retenu, les serveurs, les éditions, les cœurs et les utilisateurs du périmètre choisi. Tout ce qui figure ici sera lu par l'auditeur.</p></div>`;
  return `<div class="am-paper">${b.text ? `<p>${esc(b.text)}</p>` : '<p class="am-mut">Document sans aperçu texte.</p>'}</div>`;
}
PAGES.document = (V, p) => {
  const L = V.L;
  if (p[1] === 'new') { const q = V.ui.q; return `<div class="am-pg">${head('Nouveau document', 'doc')}<div class="am-form solo"><div class="am-grid">${fld('Nom', `<input type="text" data-q="nd.name" value="${esc(q['nd.name'] || '')}" aria-label="Nom du document">`, { req: 1, full: 1 })}${fld('Rubrique', `<select data-q="nd.cat" aria-label="Rubrique">${opts(X.DOC_CATS, q['nd.cat'], '-----')}</select>`)}${fld('Date', `<input type="text" data-q="nd.date" value="${esc(q['nd.date'] || dfr(L.today))}" placeholder="JJ/MM/AAAA" aria-label="Date du document">`)}${fld('Commentaires', `<textarea data-q="nd.text" rows="3" aria-label="Commentaires">${esc(q['nd.text'] || '')}</textarea>`, { full: 1 })}${fld('Fichier', `<span class="am-drop">${ic('export', 'sm')}Le fichier PDF est généré à partir du nom (simulation)</span>`, { full: 1 })}</div><div class="am-savebar">${btn('Ajouter', 'docadd', { i: 'plus', pri: 1 })}</div></div></div>`; }
  const d = Q.doc(L, p[1]); if (!d) return `<div class="am-pg">${banner('err', 'Document introuvable.')}</div>`;
  const tab = p[2] || ''; const base = 'document/' + d.id;
  let body;
  if (tab === 'items') {
    const t = V.ui.q['dl.t.' + d.id] || 'Computer'; const cand = t === 'Computer' ? L.assets.filter(a => !a.del && a.it === 'Computer').slice(0, 900).map(a => a.name) : t === 'Contract' ? L.contracts.map(c => c.id) : t === 'License' ? L.lics.map(l => l.id) : L.projects.map(x => String(x.id));
    body = `<section class="am-box"><h3>Lier un élément</h3><div class="am-inline"><select data-q="dl.t.${d.id}" aria-label="Type d'élément">${opts([['Computer', 'Ordinateur'], ['Contract', 'Contrat'], ['License', 'Licence'], ['Project', 'Projet']], t)}</select><input type="text" data-q="dl.v.${d.id}" data-enter="doclinkadd" data-x="${d.id}" value="${esc(V.ui.q['dl.v.' + d.id] || '')}" list="am-dlc" placeholder="${t === 'Computer' ? 'Nom de l\'ordinateur' : t === 'Project' ? 'Numéro du projet' : 'Identifiant, ex. ' + (t === 'Contract' ? 'CTR-0004' : 'LIC-001')}" aria-label="Élément">${btn('Ajouter', 'doclinkadd', { x: d.id, i: 'link', pri: 1 })}</div><datalist id="am-dlc">${cand.map(x => `<option value="${esc(x)}">`).join('')}</datalist><p class="am-mut">Pour rattacher un document à de nombreux postes d'un coup, passe par la liste du parc : sélection, puis Actions &gt; Ajouter un document.</p></section>
      <table class="am-t compact"><thead><tr><th>Type</th><th>Élément</th><th></th></tr></thead><tbody>${d.links.map(k => `<tr><td>${esc(LINK_T[k.t] || k.t)}</td><td>${lk(esc(itemName(L, k.t, k.id)), itemGo(k.t, k.id))}${k.t === 'Computer' ? ` <span class="am-mut mono">${esc((Q.asset(L, k.id) || {}).serial || '')}</span>` : ''}</td><td>${btn('', 'docunlink', { x: `${d.id}|${k.t}|${k.id}`, i: 'x', aria: 'Délier', cls: 'ghost' })}</td></tr>`).join('') || '<tr><td colspan="3" class="am-empty">Aucun élément lié</td></tr>'}</tbody></table>`;
  } else body = `<div class="am-grid">${fld('Nom', ro(`<b>${esc(d.name)}</b>`), { ro: 1, full: 1 })}${fld('Rubrique', ro(esc(d.cat)), { ro: 1 })}${fld('Date', ro(esc(dfr(d.date))), { ro: 1 })}${fld('Fichier', ro(`<span class="am-file">${ic('doc', 'xs')}${esc(d.file)}</span>`), { ro: 1 })}${fld('Ajouté par', ro(esc(d.by === 'Import' ? 'Import' : uname(L, d.by))), { ro: 1 })}</div><h3 class="am-h3">Aperçu</h3>${docBody(L, d)}`;
  return `<div class="am-pg">${head(esc(d.name), DOC_IC[d.cat] || 'doc', '', `${esc(d.id)} · ${esc(d.cat)}`)}<div class="am-form">${tabsHTML(base, tab, [['', 'Document'], ['items', 'Éléments', d.links.length]])}<div class="am-tabb">${body}</div></div></div>`;
};

// ---------------------------------------------------------------- assistance : tickets et changements
const TK_CATS = ['Poste de travail', 'Sécurité', 'Fournisseur', 'Inventaire', 'Licences', 'Impression', 'Arrivée d\'un collaborateur'];
PAGES.tickets = V => { const L = V.L;
  const cols = [{ t: 'ID', s: t => t.id, v: t => `<span class="mono">${t.id}</span>`, cls: 'num' }, { t: 'Titre', s: t => t.title, v: t => lk(`<b>${esc(t.title)}</b>`, 'ticket/' + t.id) }, { t: 'Type', s: t => t.type, v: t => esc(t.type) }, { t: 'Catégorie', s: t => t.cat, v: t => esc(t.cat) }, { t: 'Statut', s: t => t.status, v: t => tStat(t.status) }, { t: 'Date d\'ouverture', s: t => t.date, v: t => esc(dfr(t.date)) }, { t: 'Demandeur', s: t => uname(L, t.by), v: t => esc(uname(L, t.by)) }, { t: 'Éléments', v: t => t.items.map(i => esc(itemName(L, i.t, i.id))).join(', ') }];
  return `<div class="am-pg">${head('Tickets', 'headset', btn('Créer un ticket', null, { i: 'plus', pri: 1 }).replace('<button', '<button data-go="ticket/new"'))}${table(V, L.tickets.slice().sort((a, b) => b.id - a.id), cols, { key: 'tks' })}</div>`; };
PAGES.ticket = (V, p) => { const L = V.L; const q = V.ui.q;
  if (p[1] === 'new') return `<div class="am-pg">${head('Créer un ticket', 'headset')}<div class="am-form solo"><div class="am-grid">${fld('Type', `<select data-q="nt.type" aria-label="Type">${opts(['Incident', 'Demande'], q['nt.type'] || 'Incident')}</select>`)}${fld('Catégorie', `<select data-q="nt.cat" aria-label="Catégorie">${opts(TK_CATS, q['nt.cat'], '-----')}</select>`)}${fld('Titre', `<input type="text" data-q="nt.title" value="${esc(q['nt.title'] || '')}" aria-label="Titre">`, { req: 1, full: 1 })}${fld('Description', `<textarea data-q="nt.content" rows="4" aria-label="Description">${esc(q['nt.content'] || '')}</textarea>`, { full: 1 })}${fld('Élément concerné', `<input type="text" data-q="nt.item" value="${esc(q['nt.item'] || '')}" placeholder="Nom de l'ordinateur (facultatif)" aria-label="Élément concerné">`, { full: 1, help: 'Le plus sûr : ouvrir la fiche de l\'élément, onglet Assistance, « Nouveau ticket pour cet élément ».' })}</div><div class="am-savebar">${btn('Ajouter', 'ticketnew', { i: 'plus', pri: 1 })}</div></div></div>`;
  const t = Q.ticket(L, p[1]); if (!t) return `<div class="am-pg">${banner('err', 'Ticket introuvable.')}</div>`; const k = 'tk.' + t.id;
  return `<div class="am-pg">${head(esc(t.title), 'headset', '', `Ticket ${t.id} · ${esc(t.type)}`)}<div class="am-form solo"><div class="am-grid">${fld('Statut', `<select data-q="${k}" aria-label="Statut">${opts(X.TICKET_STATES, q[k] || t.status)}</select>`)}${fld('Catégorie', ro(esc(t.cat)), { ro: 1 })}${fld('Date d\'ouverture', ro(esc(dfr(t.date))), { ro: 1 })}${fld('Demandeur', ro(esc(uname(L, t.by))), { ro: 1 })}${fld('Description', ro(esc(t.content) || '<span class="am-mut">—</span>'), { ro: 1, full: 1 })}${fld('Éléments', ro(t.items.map(i => lk(esc(itemName(L, i.t, i.id)), itemGo(i.t, i.id))).join(', ') || '<span class="am-mut">aucun</span>'), { ro: 1, full: 1 })}</div><div class="am-savebar">${btn('Sauvegarder', 'ticketsave', { x: t.id, i: 'save', pri: 1, dis: !q[k] || q[k] === t.status })}</div></div></div>`; };
PAGES.changes = V => { const L = V.L;
  const cols = [{ t: 'ID', s: c => c.id, v: c => `<span class="mono">${c.id}</span>`, cls: 'num' }, { t: 'Titre', s: c => c.title, v: c => lk(`<b>${esc(c.title)}</b>`, 'change/' + c.id) }, { t: 'Statut', s: c => c.status, v: c => tStat(c.status) }, { t: 'Date d\'ouverture', s: c => c.date, v: c => esc(dfr(c.date)) }, { t: 'Éléments', s: c => c.items.length, v: c => c.items.length, cls: 'num' }];
  return `<div class="am-pg">${head('Changements', 'chg', '', 'Un changement se crée depuis la fiche d\'un élément (onglet Assistance) ou depuis une sélection')}${table(V, L.changes.slice().sort((a, b) => b.id - a.id), cols, { key: 'chgs', empty: 'Aucun changement' })}</div>`; };
PAGES.change = (V, p) => { const L = V.L; const c = Q.change(L, p[1]); if (!c) return `<div class="am-pg">${banner('err', 'Changement introuvable.')}</div>`; const k = 'ch.' + c.id; const q = V.ui.q;
  return `<div class="am-pg">${head(esc(c.title), 'chg', '', `Changement ${c.id}`)}<div class="am-form solo"><div class="am-grid">${fld('Statut', `<select data-q="${k}" aria-label="Statut">${opts(X.CHANGE_STATES, q[k] || c.status)}</select>`, { help: 'Clore un changement appliqué déclenche la remontée d\'inventaire des éléments liés.' })}${fld('Date d\'ouverture', ro(esc(dfr(c.date))), { ro: 1 })}${fld('Description', ro(esc(c.content) || '<span class="am-mut">—</span>'), { ro: 1, full: 1 })}</div><div class="am-savebar">${btn('Sauvegarder', 'changesave', { x: c.id, i: 'save', pri: 1, dis: !q[k] || q[k] === c.status })}</div></div>
    <section class="am-box"><h3>Éléments liés (${c.items.length})</h3><div class="am-chips">${c.items.map(i => lk(esc(itemName(L, i.t, i.id)), itemGo(i.t, i.id))).join('') || '<span class="am-mut">aucun</span>'}</div></section></div>`; };

// ---------------------------------------------------------------- projets
PAGES.projects = V => { const L = V.L;
  const cols = [{ t: 'Nom', s: x => x.name, v: x => lk(`<b>${esc(x.name)}</b>`, 'project/' + x.id) }, { t: 'Code', s: x => x.code, v: x => esc(x.code) }, { t: 'Statut', s: x => x.status, v: x => tStat(x.status) }, { t: 'Gestionnaire', s: x => uname(L, x.manager), v: x => esc(uname(L, x.manager)) }, { t: 'Date de fin prévue', s: x => x.end, v: x => esc(dfr(x.end)) }, { t: 'Équipe', v: x => x.team.length, cls: 'num' }];
  return `<div class="am-pg">${head('Projets', 'folder', btn('Ajouter', null, { i: 'plus', pri: 1 }).replace('<button', '<button data-go="project/new"'))}${table(V, L.projects, cols, { key: 'prjs', empty: 'Aucun projet' })}</div>`; };
const MGRS = L => L.users.filter(u => u.dept === 'Informatique' || u.dept === 'Finance' || u.dept === 'Direction').map(u => [u.login, u.name]);
PAGES.project = (V, p) => { const L = V.L; const q = V.ui.q;
  if (p[1] === 'new') return `<div class="am-pg">${head('Nouveau projet', 'folder')}<div class="am-form solo"><div class="am-grid">${fld('Nom', `<input type="text" data-q="np.name" value="${esc(q['np.name'] || '')}" aria-label="Nom du projet">`, { req: 1 })}${fld('Code', `<input type="text" data-q="np.code" value="${esc(q['np.code'] || '')}" aria-label="Code">`)}${fld('Gestionnaire', `<select data-q="np.manager" aria-label="Gestionnaire">${opts(MGRS(L), q['np.manager'], '-----')}</select>`)}${fld('Date de début prévue', `<input type="text" data-q="np.start" value="${esc(q['np.start'] || dfr(L.today))}" placeholder="JJ/MM/AAAA" aria-label="Date de début prévue">`)}${fld('Date de fin prévue', `<input type="text" data-q="np.end" value="${esc(q['np.end'] || '')}" placeholder="JJ/MM/AAAA" aria-label="Date de fin prévue">`)}${fld('Description', `<textarea data-q="np.content" rows="3" aria-label="Description">${esc(q['np.content'] || '')}</textarea>`, { full: 1 })}</div><div class="am-savebar">${btn('Ajouter', 'projadd', { i: 'plus', pri: 1 })}</div></div></div>`;
  const x = Q.project(L, p[1]); if (!x) return `<div class="am-pg">${banner('err', 'Projet introuvable.')}</div>`;
  const tab = p[2] || ''; const base = 'project/' + x.id; let body;
  if (tab === 'team') body = `<section class="am-box"><h3>Ajouter un membre</h3><div class="am-inline"><input type="text" data-q="pt.${x.id}" data-enter="teamadd" data-x="${x.id}" value="${esc(q['pt.' + x.id] || '')}" list="am-users" placeholder="Identifiant, ex. prenom.nom" aria-label="Membre de l'équipe">${btn('Ajouter', 'teamadd', { x: x.id, i: 'plus', pri: 1 })}</div></section><table class="am-t"><thead><tr><th>Nom</th><th>Fonction</th><th>Service</th><th></th></tr></thead><tbody>${x.team.map(u => { const us = Q.user(L, u) || {}; return `<tr><td>${esc(us.name || u)}</td><td>${esc(us.title || '')}</td><td>${esc(us.dept || '')}</td><td>${btn('', 'teamdel', { x: x.id + '|' + u, i: 'x', aria: 'Retirer', cls: 'ghost' })}</td></tr>`; }).join('') || '<tr><td colspan="4" class="am-empty">Équipe vide</td></tr>'}</tbody></table>`;
  else if (tab === 'tasks') body = `<section class="am-box"><h3>Ajouter une tâche</h3><div class="am-inline"><input type="text" data-q="ptk.${x.id}" value="${esc(q['ptk.' + x.id] || '')}" placeholder="Intitulé" aria-label="Intitulé de la tâche"><input type="text" data-q="ptke.${x.id}" value="${esc(q['ptke.' + x.id] || '')}" placeholder="Fin JJ/MM/AAAA" aria-label="Date de fin"  class="am-w120">${btn('Ajouter', 'taskadd', { x: x.id, i: 'plus', pri: 1 })}</div></section><table class="am-t"><thead><tr><th>Tâche</th><th>Fin prévue</th><th class="num">Avancement</th></tr></thead><tbody>${x.tasks.map(t => `<tr><td>${esc(t.name)}</td><td>${esc(dfr(t.end))}</td><td class="num">${t.pct} %</td></tr>`).join('') || '<tr><td colspan="3" class="am-empty">Aucune tâche</td></tr>'}</tbody></table>`;
  else if (tab === 'docs') body = docsTab(V, 'Project', String(x.id));
  else { const k = 'prj:' + x.id; body = `<div data-rec="${k}"><div class="am-grid">${fld('Nom', ro(`<b>${esc(x.name)}</b>`), { ro: 1 })}${fld('Code', ro(esc(x.code)), { ro: 1 })}${fld('Gestionnaire', sel(V, k, x, 'manager', MGRS(L), { label: 'Gestionnaire' }))}${fld('Statut', sel(V, k, x, 'status', ['Nouveau', 'En cours', 'Clos'], { label: 'Statut' }))}${fld('Date de début prévue', ro(esc(dfr(x.start))), { ro: 1 })}${fld('Date de fin prévue', inp(V, k, x, 'end', { date: 1, label: 'Date de fin prévue' }))}${fld('Description', ro(esc(x.content)), { ro: 1, full: 1 })}</div>${saveBar(V, k, 'projsave', x.id)}</div>`; }
  return `<div class="am-pg">${head(esc(x.name), 'folder', '', `Projet ${x.id}${x.code ? ' · ' + esc(x.code) : ''}`)}<div class="am-form">${tabsHTML(base, tab, [['', 'Projet'], ['team', 'Équipe projet', x.team.length], ['tasks', 'Tâches', x.tasks.length], ['docs', 'Documents', Q.docsOf(L, 'Project', x.id).length]])}<div class="am-tabb">${body}</div></div></div>`; };

// ---------------------------------------------------------------- rapports
const REPORTS = [
  ['recon', 'Rapprochement GLPI / Intune / annuaire', 'radar', 'Croise le dernier inventaire de l\'agent, la dernière synchronisation Intune et la dernière connexion à l\'annuaire pour chaque poste.'],
  ['warranty', 'Garanties', 'shield', 'Matériels en service dont la garantie expire dans les 90 jours ou est déjà expirée.'],
  ['elp', 'Position de licences (ELP)', 'key', 'Droits acquis contre besoins, serveur par serveur, pour SQL Server, Windows Server et les CAL. Se fige et s\'exporte.'],
  ['audit', 'Export pour l\'auditeur', 'export', 'Génère l\'export de déploiement à transmettre à un éditeur ou à son cabinet, limité à un périmètre.'],
  ['ind', 'Indicateurs ITAM', 'chart', 'Compose le rapport trimestriel d\'indicateurs pour le comité de pilotage.'],
];
PAGES.reports = V => `<div class="am-pg">${head('Rapports', 'chart')}<div class="am-cards">${REPORTS.map(([k, t, i, d]) => `<button type="button" class="am-rcard" data-go="report/${k}">${ic(i)}<b>${esc(t)}</b><span>${esc(d)}</span></button>`).join('')}<button type="button" class="am-rcard" data-go="contracts">${ic('sign')}<b>Contrats : échéances</b><span>Liste des contrats avec la date limite de dénonciation calculée.</span></button></div></div>`;
PAGES.report = (V, p) => { const f = REP[p[1]]; return f ? f(V, p) : PAGES.reports(V); };
const REP = {};
REP.recon = V => {
  const L = V.L; const all = X.recon(L); const f = V.ui.q['rc.sig'] || '';
  const sigs = [...new Set(all.flatMap(r => r.sig))].sort();
  const rows = all.filter(r => !f ? true : f === '-' ? !r.sig.length : r.sig.includes(f));
  const okN = all.filter(r => !r.sig.length).length;
  const cols = [
    { t: 'Nom', s: r => r.name, v: r => r.a ? lk(`<b>${esc(r.name)}</b>`, 'asset/' + r.a.id) : `<b>${esc(r.name)}</b> ${lk('(équipement non géré)', 'unmanaged')}`, cls: 'nm' }, { t: 'Numéro de série', s: r => r.serial, v: r => `<span class="mono">${esc(r.serial)}</span>` },
    { t: 'Statut', s: r => r.a ? r.a.status : '', v: r => r.a ? stat(r.a.status) : '<span class="am-mut">—</span>' }, { t: 'Inventaire (agent)', s: r => r.glpi || '0', v: r => esc(dfr(r.glpi)) || '<span class="am-mut">—</span>' },
    { t: 'Intune', s: r => r.intune || '0', v: r => r.intune ? esc(dfr(r.intune)) : '<span class="am-mut">absent</span>' }, { t: 'Annuaire', s: r => r.ad || '0', v: r => esc(dfr(r.ad)) || '<span class="am-mut">—</span>' },
    { t: 'Signaux', s: r => r.sig.length, v: r => r.sig.map(s => badge(esc(s), /double|Absent de GLPI|générique/.test(s) ? 'ko' : 'warn')).join(' ') || badge('rapproché', 'ok') },
  ];
  return `<div class="am-pg">${head('Rapprochement GLPI / Intune / annuaire', 'radar', '', 'Postes de l\'entité Aurora SAS (portables et fixes)')}<div class="am-kpis"><div><b>${all.length}</b><span>postes croisés</span></div><div><b>${okN}</b><span>rapprochés sans signal</span></div><div class="${all.length - okN ? 'warn' : ''}"><b>${all.length - okN}</b><span>avec au moins un signal</span></div><div><b>${Math.round(100 * okN / Math.max(1, all.length))} %</b><span>taux de rapprochement</span></div></div>
    <div class="am-filters"><select data-q="rc.sig" aria-label="Filtrer par signal">${opts([['-', 'Rapprochés sans signal']].concat(sigs.map(s => [s, s])), f, 'Tous les postes')}</select><span class="am-mut">Un signal n'est pas un verdict : c'est une question à poser à la fiche.</span></div>${table(V, rows, cols, { key: 'recon', size: 20 })}</div>`;
};
REP.warranty = V => {
  const L = V.L; const f = V.ui.q['wr.f'] || 'soon';
  const rows = L.assets.filter(a => !a.del && a.status === 'En service' && X.wEnd(a.ic)).filter(a => { const w = X.wEnd(a.ic); return f === 'soon' ? w >= L.today && DT.diff(L.today, w) <= 90 : w < L.today; });
  const cols = [{ t: 'Nom', s: a => a.name, v: a => lk(`<b>${esc(a.name)}</b>`, 'asset/' + a.id + '/mgmt') }, { t: 'Modèle', s: a => a.model, v: a => esc(a.model) }, { t: 'Utilisateur', s: a => uname(L, a.user), v: a => esc(uname(L, a.user)) }, { t: 'Fin de garantie', s: a => X.wEnd(a.ic), v: a => esc(dfr(X.wEnd(a.ic))) }, { t: 'Valeur nette comptable', s: a => vnc(a.ic, L.today) || 0, v: a => { const v = vnc(a.ic, L.today); return v == null ? '—' : eur(v); }, cls: 'num' }];
  return `<div class="am-pg">${head('Garanties', 'shield')}<div class="am-filters"><select data-q="wr.f" aria-label="Filtre">${opts([['soon', 'Expire dans les 90 jours'], ['out', 'Déjà expirée (en service)']], f)}</select><span class="am-mut">${rows.length} élément(s)</span></div>${table(V, rows, cols, { key: 'wr.' + f })}</div>`;
};
REP.elp = V => {
  const L = V.L; const tot = X.elpTotals(L); const ws = X.WS_POS(L); const cal = L.elp.cal || {}; const own3 = Q.lic(L, 'LIC-003') || { qty: 0 }; const l1 = Q.lic(L, 'LIC-001') || {};
  const row = srv => { const a = Q.byName(L, srv); const r = L.elp.rows[srv] || {}; if (!a) return '';
    return `<tr><td>${lk(`<b>${esc(srv)}</b>`, 'asset/' + a.id)}<small class="am-role">${esc(a.role || '')}</small></td><td>${esc(a.host)}</td><td><b>${esc(a.sql.ed)}</b> ${esc(a.sql.ver)}</td><td class="num">${a.vcpu}</td><td class="num">${a.cpuPeak} %</td>
      <td><select data-a="elprow" data-x="${srv}|mode" aria-label="Mode de licence de ${srv}">${opts(X.ELP_MODES, r.mode, '-- Choisir --')}</select></td>
      <td><select data-a="elprow" data-x="${srv}|ed" aria-label="Édition à licencier pour ${srv}">${opts(['Standard', 'Enterprise'], r.ed, '—')}</select></td>
      <td><input type="number" min="0" step="1" class="am-w70" data-a="elprow" data-x="${srv}|cores" value="${esc(r.cores == null ? '' : r.cores)}" aria-label="Cœurs à licencier pour ${srv}"></td></tr>`; };
  const gapC = n => n < 0 ? 'ko' : n === 0 ? 'ok' : 'info';
  const fz = L.elp.frozen;
  return `<div class="am-pg">${head('Position de licences (ELP)', 'key', `${btn('Figer la position', 'elpfreeze', { i: 'lock', pri: 1 })}${btn('Exporter en document', 'elpexport', { i: 'export', dis: !fz })}`, fz ? `Position figée au ${esc(dfr(fz.date))}` : 'Brouillon : non figé')}
    ${banner('info', 'Le rapport rapproche les droits (licences acquises, Gestion &gt; Licences) et les besoins que tu détermines serveur par serveur. Il ne choisit rien à ta place : lis chaque fiche avant de décider.')}
    <section class="am-box"><h3>Microsoft SQL Server : cluster VMware esx01 à esx03</h3><div class="am-tw"><table class="am-t am-elp"><thead><tr><th>Serveur</th><th>Hôte</th><th>Édition installée</th><th class="num">vCPU</th><th class="num">Pic CPU</th><th>Mode de licence</th><th>Édition à licencier</th><th>Cœurs</th></tr></thead><tbody>${X.SQL_SERVERS.map(row).join('')}</tbody></table></div>
      <div class="am-pos"><div class="${gapC(tot.gap.Standard)}"><span>SQL Server Standard</span><b>${tot.req.Standard} cœurs requis</b><small>Droits : ${tot.own.Standard} cœurs (LIC-001, ${l1.expire ? 'abonnement jusqu\'au ' + esc(dfr(l1.expire)) : 'perpétuel'}) · Écart : <b>${tot.gap.Standard > 0 ? '+' : ''}${tot.gap.Standard}</b></small></div><div class="${gapC(tot.gap.Enterprise)}"><span>SQL Server Enterprise</span><b>${tot.req.Enterprise} cœurs requis</b><small>Droits : ${tot.own.Enterprise} cœur · Écart : <b>${tot.gap.Enterprise > 0 ? '+' : ''}${tot.gap.Enterprise}</b></small></div></div></section>
    <section class="am-box"><h3>Windows Server 2025 Datacenter : hôtes</h3><p>${ws.hosts} hôtes, chacun licencié sur tous ses cœurs physiques (minimum 8 par processeur et 16 par serveur) : <b>${ws.req} cœurs requis</b>, ${ws.own} acquis (LIC-002), écart <b class="am-${gapC(ws.gap)}">${ws.gap > 0 ? '+' : ''}${ws.gap}</b>. Datacenter couvre un nombre illimité de machines virtuelles Windows Server sur l'hôte licencié.</p><p class="am-mut">SRV-BACKUP01 (serveur physique) : Windows Server 2025 Standard OEM livré avec le serveur, 16 cœurs, preuve sur la facture du constructeur. Hors de ce calcul.</p></section>
    <section class="am-box"><h3>CAL Windows Server</h3><dl class="am-dl"><dt>Comptes nominatifs actifs dans l'annuaire</dt><dd><b>${X.CAL_FACTS.accounts}</b></dd><dt>dont agents de terrain qui n'utilisent que des postes partagés</dt><dd><b>${X.CAL_FACTS.field}</b> (billetterie, boutique)</dd><dt>Postes partagés (AUR-BIL, AUR-BTQ)</dt><dd><b>${X.CAL_FACTS.shared}</b></dd><dt>Version des serveurs du domaine</dt><dd>Windows Server 2025</dd><dt>Droits enregistrés</dt><dd>${lk(esc(own3.name || ''), 'license/LIC-003')} : <b>${own3.qty}</b></dd></dl>
      <div class="am-grid am-cal">${fld('Population 1 : type de CAL', `<select data-a="elpcal" data-x="p1type" aria-label="Population 1, type de CAL">${opts(['Utilisateur', 'Appareil'], cal.p1type, '-----')}</select>`)}${fld('Population 1 : quantité', `<input type="number" min="0" data-a="elpcal" data-x="p1qty" value="${esc(cal.p1qty == null ? '' : cal.p1qty)}" aria-label="Population 1, quantité">`)}${fld('Population 2 : type de CAL', `<select data-a="elpcal" data-x="p2type" aria-label="Population 2, type de CAL">${opts(['Utilisateur', 'Appareil'], cal.p2type, '-----')}</select>`)}${fld('Population 2 : quantité', `<input type="number" min="0" data-a="elpcal" data-x="p2qty" value="${esc(cal.p2qty == null ? '' : cal.p2qty)}" aria-label="Population 2, quantité">`)}${fld('Version de CAL requise', `<select data-a="elpcal" data-x="ver" aria-label="Version de CAL requise">${opts(['2019', '2022', '2025'], cal.ver, '-----')}</select>`, { help: 'La CAL doit être de version égale ou supérieure à celle du serveur auquel on accède.' })}</div></section>
    ${fz ? banner('ok', `Position figée le ${esc(dfr(fz.date))}. Toute modification la repasse en brouillon.${L.elp.docId ? ` Export : ${lk(esc(L.elp.docId), 'document/' + L.elp.docId)}.` : ''}`) : ''}</div>`;
};
REP.audit = V => {
  const L = V.L; const q = V.ui.q; const ent = q['au.ent'] || 'aurora';
  const prods = X.AUDIT_PRODUCTS.filter(p => q['au.p.' + p] === 'on');
  return `<div class="am-pg">${head('Export pour l\'auditeur', 'export')}${banner('warn', 'Tout ce que contient l\'export sera lu, et pourra être utilisé. Limite-le au périmètre de la lettre : entité juridique et produits nommés.')}
    <section class="am-box"><h3>Périmètre</h3><div class="am-grid">${fld('Entité', `<select data-q="au.ent" aria-label="Entité">${opts([['aurora', 'Aurora SAS'], ['all', 'Entité racine (arborescence) : toutes les entités']], ent)}</select>`)}${fld('Produits', `<div class="am-checks">${X.AUDIT_PRODUCTS.map(p => `<label class="am-chk"><input type="checkbox" data-q="au.p.${esc(p)}" ${q['au.p.' + p] === 'on' ? 'checked' : ''}> <span>${esc(p)}</span></label>`).join('')}</div>`, { full: 1 })}</div><div class="am-savebar">${btn('Générer l\'export', 'auditexp', { i: 'export', pri: 1, dis: !prods.length })}</div></section>
    <section class="am-box"><h3>Exports générés</h3><table class="am-t compact"><thead><tr><th>Date</th><th>Entité</th><th>Produits</th><th>Document</th></tr></thead><tbody>${L.auditExports.map(e => `<tr><td>${esc(dfr(e.date))}</td><td>${esc(e.ent === 'all' ? 'Toutes' : X.ENTITIES[e.ent])}</td><td>${esc(e.products.join(', '))}</td><td>${lk(esc(e.doc), 'document/' + e.doc)}</td></tr>`).join('') || '<tr><td colspan="4" class="am-empty">Aucun export</td></tr>'}</tbody></table></section></div>`;
};
const indVal = (L, k) => { const d = X.dash(L); if (k === 'recon') { const r = X.recon(L); return Math.round(100 * r.filter(x => !x.sig.length).length / Math.max(1, r.length)) + ' %'; } if (k === 'warranty') return d.wOut + ' poste(s)'; if (k === 'elp') { const t = X.elpTotals(L); return `SQL Std ${t.gap.Standard >= 0 ? '+' : ''}${t.gap.Standard} · Ent ${t.gap.Enterprise >= 0 ? '+' : ''}${t.gap.Enterprise}`; } if (k === 'reclaim') return `${L.log.filter(x => x.kind === 'lic' && /retirée/.test(x.msg)).length} opération(s) ce trimestre`; if (k === 'disposal') return 'médiane 9 jours'; if (k === 'count') return num(L.assets.filter(a => !a.del).length) + ' fiches'; if (k === 'tickets') return L.tickets.length + ' tickets'; if (k === 'installs') return num(X.installs(L).length) + ' installations'; if (k === 'spend') return '1 148 000 €'; return ''; };
REP.ind = V => {
  const L = V.L; const q = V.ui.q; const chosen = X.INDICATORS.filter(i => q['ind.' + i[0]] === 'on').map(i => i[0]);
  return `<div class="am-pg">${head('Indicateurs ITAM', 'chart', '', 'Rapport trimestriel pour le comité de pilotage')}<section class="am-box"><h3>Indicateurs disponibles</h3><div class="am-indl">${X.INDICATORS.map(([k, t]) => `<label class="am-ind"><input type="checkbox" data-q="ind.${k}" ${q['ind.' + k] === 'on' ? 'checked' : ''}><span><b>${esc(t)}</b><small>Valeur actuelle : ${esc(indVal(L, k))}</small></span></label>`).join('')}</div>
    <div class="am-grid">${fld('Nom du rapport', `<input type="text" data-q="ind.name" value="${esc(q['ind.name'] || '')}" placeholder="Ex. Indicateurs ITAM du 1er trimestre 2027" aria-label="Nom du rapport">`, { req: 1, full: 1 })}</div><div class="am-savebar"><span class="am-mut">${chosen.length} indicateur(s) retenu(s)</span>${btn('Enregistrer le rapport', 'repsave', { i: 'save', pri: 1, dis: !chosen.length })}</div></section>
    <section class="am-box"><h3>Rapports enregistrés</h3><ul class="am-ul">${L.reports.map(r => `<li>${ic('chart', 'sm')}<b>${esc(r.name)}</b> <span class="am-mut">${esc(dfr(r.date))} · ${r.ind.length} indicateur(s)</span></li>`).join('') || '<li class="am-mut">Aucun rapport</li>'}</ul></section></div>`;
};

// ---------------------------------------------------------------- administration : utilisateurs
PAGES.users = V => {
  const L = V.L; const q = norm(V.ui.q['u.q'] || ''); const f = V.ui.q['u.f'] || '';
  const licN = login => L.lics.filter(l => l.users.includes(login)).length;
  const rows = L.users.filter(u => (!q || norm(u.name + ' ' + u.login + ' ' + u.dept).includes(q)) && (f === 'left' ? !!u.left && u.left <= L.today : f === 'arr' ? !!u.arrival : f === 'lic' ? !!u.left && u.left <= L.today && licN(u.login) > 0 : true));
  const cols = [{ t: 'Identifiant', s: u => u.login, v: u => lk(`<b>${esc(u.login)}</b>`, 'user/' + u.login) }, { t: 'Nom', s: u => u.name, v: u => esc(u.name) }, { t: 'Service', s: u => u.dept, v: u => esc(u.dept) }, { t: 'Valide depuis', s: u => u.since, v: u => esc(dfr(u.since)) }, { t: 'Valide jusqu\'au', s: u => u.left || '', v: u => u.left ? `${esc(dfr(u.left))}${u.left <= L.today ? ' ' + badge('parti', 'ko') : ''}` : '' }, { t: 'Licences', s: u => licN(u.login), v: u => licN(u.login) || '', cls: 'num' }];
  return `<div class="am-pg">${head('Utilisateurs', 'users', '', 'Synchronisés depuis l\'annuaire ; dates de validité transmises par les RH')}<div class="am-filters"><div class="am-fs">${ic('search')}<input type="search" data-q="u.q" value="${esc(V.ui.q['u.q'] || '')}" placeholder="Filtrer par nom, identifiant, service" aria-label="Filtrer les utilisateurs"></div><select data-q="u.f" aria-label="Filtre">${opts([['left', 'Partis (date de validité passée)'], ['lic', 'Partis avec une licence encore affectée'], ['arr', 'Arrivées annoncées']], f, 'Tous les utilisateurs')}</select></div>${table(V, rows, cols, { key: 'users' })}</div>`;
};
PAGES.user = (V, p) => { const L = V.L; const u = Q.user(L, p[1]); if (!u) return `<div class="am-pg">${banner('err', 'Utilisateur introuvable.')}</div>`;
  const ls = L.lics.filter(l => l.users.includes(u.login)); const as = L.assets.filter(a => !a.del && a.user === u.login);
  return `<div class="am-pg">${head(esc(u.name), 'user', '', esc(u.login))}<div class="am-form solo"><div class="am-grid">${fld('Identifiant', ro(`<code>${esc(u.login)}</code>`), { ro: 1 })}${fld('Service', ro(esc(u.dept)), { ro: 1 })}${fld('Fonction', ro(esc(u.title)), { ro: 1 })}${fld('Valide depuis', ro(esc(dfr(u.since))), { ro: 1 })}${fld('Valide jusqu\'au', ro(u.left ? `${esc(dfr(u.left))}${u.left <= L.today ? ' ' + badge('parti', 'ko') : ''}` : ''), { ro: 1 })}${u.arrival ? fld('Arrivée prévue', ro(esc(dfr(u.arrival))), { ro: 1 }) : ''}</div></div>
    <section class="am-box"><h3>Licences affectées</h3><ul class="am-ul">${ls.map(l => `<li>${ic('key', 'sm')}${lk(esc(l.name), 'license/' + l.id + '/users')}</li>`).join('') || '<li class="am-mut">Aucune</li>'}</ul></section><section class="am-box"><h3>Matériels</h3><ul class="am-ul">${as.map(a => `<li>${ic(TYPE_IC[a.it], 'sm')}${lk(esc(a.name), 'asset/' + a.id)} <span class="am-mut">${esc(a.model)}</span></li>`).join('') || '<li class="am-mut">Aucun</li>'}</ul></section></div>`; };

// ---------------------------------------------------------------- administration : règles
PAGES.rules = (V, p) => {
  if (p[1] === 'dict') return dictPage(V); if (p[1] === 'import') return importRules(V);
  const coll = [['rules/import', 'Règles d\'import et de liaison des équipements', 'Décident si un inventaire crée une fiche, met à jour une fiche existante ou est refusé.'], ['rules/dict', 'Dictionnaire des logiciels', 'Renomme, regroupe ou exclut les logiciels remontés par l\'inventaire.']];
  const off = ['Règles d\'affectation d\'un élément à une entité', 'Règles métier pour les tickets', 'Dictionnaire des fabricants', 'Dictionnaire des modèles d\'ordinateurs'];
  return `<div class="am-pg">${head('Règles', 'list')}<div class="am-cards">${coll.map(([go, t, d]) => `<button type="button" class="am-rcard" data-go="${go}">${ic('list')}<b>${esc(t)}</b><span>${esc(d)}</span></button>`).join('')}${off.map(t => `<div class="am-rcard dis" aria-disabled="true">${ic('list')}<b>${esc(t)}</b><span>Non utilisé dans ce cours.</span></div>`).join('')}</div></div>`;
};
function importRules(V) {
  const L = V.L;
  return `<div class="am-pg">${head('Règles d\'import et de liaison des équipements', 'list')}${banner('info', 'Les règles sont évaluées dans l\'ordre ; la première qui s\'applique décide. Les règles de mise à jour par matériel (numéro de série, UUID) relient un nouvel inventaire à la fiche existante. Sans elles, chaque réinstallation crée une nouvelle fiche.')}
    <table class="am-t"><thead><tr><th class="num">Position</th><th>Nom</th><th>Description</th><th>Actif</th><th>Commentaire</th><th></th></tr></thead><tbody>${L.rules.map((r, k) => `<tr class="${r.active ? '' : 'dim'}"><td class="num">${k + 1}</td><td><b>${esc(r.name)}</b></td><td>${esc(r.desc)}</td><td>${r.active ? badge('Oui', 'ok') : badge('Non', 'mut')}</td><td class="am-small">${esc(r.off || '')}</td><td>${btn(r.active ? 'Désactiver' : 'Activer', 'ruletoggle', { x: r.id + '|' + (r.active ? 0 : 1), cls: r.active ? 'ghost' : '' })}</td></tr>`).join('')}</tbody></table>
    <p class="am-mut am-note">Listes noires appliquées avant ces règles : ${lk('Configuration &gt; Intitulés &gt; Listes noires', 'blacklist')}.</p></div>`;
}
const OPL = [['contains', 'contient'], ['is', 'est'], ['starts', 'commence par'], ['notcontains', 'ne contient pas'], ['regex', 'expression rationnelle']];
const ruleSum = r => r.crit.map(c => `${c.f === 'publisher' ? 'Éditeur' : 'Logiciel'} ${(OPL.find(o => o[0] === c.op) || ['', c.op])[1]} « ${esc(c.v)} »`).join(r.cond === 'OR' ? ' <b>OU</b> ' : ' <b>ET</b> ');
const actSum = r => r.act.ignore ? '<b>Ne pas importer</b>' : `Logiciel = « ${esc(r.act.name)} »${r.act.publisher ? `, Éditeur = « ${esc(r.act.publisher)} »` : ''}`;
function dictPage(V) {
  const L = V.L; const q = V.ui.q; const ed = q['de.id'];
  const changed = JSON.stringify(L.dict) !== JSON.stringify(L.dictApplied);
  const editor = ed ? (() => { const n = +(q['de.n'] || 1); return `<section class="am-box am-editor"><h3>${ed === 'new' ? 'Nouvelle règle' : 'Modifier la règle'}</h3><div class="am-grid">${fld('Nom', `<input type="text" data-q="de.name" value="${esc(q['de.name'] || '')}" aria-label="Nom de la règle">`, { req: 1 })}${fld('Opérateur logique', `<select data-q="de.cond" aria-label="Opérateur logique">${opts([['AND', 'ET (tous les critères)'], ['OR', 'OU (au moins un critère)']], q['de.cond'] || 'AND')}</select>`)}${fld('Active', `<label class="am-chk"><input type="checkbox" data-q="de.active" ${q['de.active'] !== '' ? 'checked' : ''}> <span>Oui</span></label>`)}${ed === 'new' ? fld('Position', `<label class="am-chk"><input type="checkbox" data-q="de.top" ${q['de.top'] === 'on' ? 'checked' : ''}> <span>Placer en première position</span></label>`) : ''}</div>
    <h4 class="am-h4">Critères</h4>${Array.from({ length: n }, (_, i) => `<div class="am-crit"><select data-q="de.c${i}f" aria-label="Champ du critère ${i + 1}">${opts([['name', 'Logiciel'], ['publisher', 'Éditeur']], q['de.c' + i + 'f'] || 'name')}</select><select data-q="de.c${i}op" aria-label="Condition du critère ${i + 1}">${opts(OPL, q['de.c' + i + 'op'] || 'contains')}</select><div class="am-cval"><input type="text" data-q="de.c${i}v" value="${esc(q['de.c' + i + 'v'] || '')}" aria-label="Valeur du critère ${i + 1}"></div></div>`).join('')}${btn('critère', 'dictcadd', { i: 'plus', cls: 'ghost' })}
    <h4 class="am-h4">Actions</h4><div class="am-grid">${fld('Logiciel', `<input type="text" data-q="de.an" value="${esc(q['de.an'] || '')}" aria-label="Nom du logiciel à affecter">`)}${fld('Éditeur', `<input type="text" data-q="de.ap" value="${esc(q['de.ap'] || '')}" aria-label="Éditeur à affecter">`)}${fld('Ne pas importer', `<label class="am-chk"><input type="checkbox" data-q="de.ai" ${q['de.ai'] === 'on' ? 'checked' : ''}> <span>Oui</span></label>`)}</div>
    <div class="am-savebar">${btn('Annuler', 'dictcancel', { cls: 'ghost' })}${btn(ed === 'new' ? 'Ajouter' : 'Sauvegarder', 'dictsave', { i: 'save', pri: 1 })}</div></section>`; })() : '';
  const test = X.RAW_KEYS.map(k => { const raw = X.RAW[k]; const now = X.normalize(L.dict, k), cur = X.normalize(L.dictApplied, k); const t = n => !n ? '' : n.ignore ? '<i class="am-mut">non importé</i>' : esc(n.name); return `<tr class="${t(now) !== t(cur) ? 'chg' : ''}"><td class="am-raw">${esc(raw[0])}</td><td>${esc(raw[1])}</td><td>${t(cur)}</td><td>${t(now)}${now && now.rule ? ` <span class="am-mut">(règle ${now.rule})</span>` : ''}</td></tr>`; }).join('');
  return `<div class="am-pg">${head('Dictionnaire des logiciels', 'list', `${btn('Ajouter', 'dictnew', { i: 'plus' })}${btn('Rejouer les règles du dictionnaire', 'dictreplay', { i: 'play', pri: 1 })}`, L.dictReplayed ? `Dernier rejeu : ${esc(dfr(L.dictReplayed))}` : 'Jamais rejoué depuis la création des règles actuelles')}
    ${banner('info', 'La première règle active dont les critères correspondent s\'applique ; les suivantes sont ignorées pour ce logiciel. Une règle ne touche les installations déjà inventoriées qu\'après <b>Rejouer les règles du dictionnaire</b>.')}${changed ? banner('warn', 'Les règles ont changé depuis le dernier rejeu : le catalogue des logiciels n\'en tient pas encore compte.') : ''}
    ${editor}<table class="am-t"><thead><tr><th class="num">Position</th><th>Nom</th><th>Critères</th><th>Action</th><th>Actif</th><th></th></tr></thead><tbody>${L.dict.map((r, k) => `<tr class="${r.active ? '' : 'dim'}"><td class="num">${k + 1}</td><td><b>${esc(r.name)}</b><small class="am-role">${esc(uname(L, r.by))} · ${esc(dfr(r.date))}</small></td><td>${ruleSum(r)}</td><td>${actSum(r)}</td><td>${r.active ? badge('Oui', 'ok') : badge('Non', 'mut')}</td><td><div class="am-rowb">${btn('', 'dictmove', { x: r.id + '|up', i: 'up', aria: 'Monter', cls: 'ghost', dis: k === 0 })}${btn('', 'dictmove', { x: r.id + '|down', i: 'down', aria: 'Descendre', cls: 'ghost', dis: k === L.dict.length - 1 })}${btn('Modifier', 'dictedit', { x: r.id, cls: 'ghost' })}${btn(r.active ? 'Désactiver' : 'Activer', 'dicttoggle', { x: r.id, cls: 'ghost' })}${btn('', 'dictdel', { x: r.id, i: 'trash', aria: 'Supprimer la règle', cls: 'ghost danger' })}</div></td></tr>`).join('') || '<tr><td colspan="6" class="am-empty">Aucune règle</td></tr>'}</tbody></table>
    <section class="am-box"><h3>Tester les règles</h3><p class="am-mut">Résultat de chaque nom brut remonté par l'agent, avec les règles appliquées au dernier rejeu et avec les règles telles qu'elles sont maintenant. Les lignes surlignées changeront au prochain rejeu.</p><div class="am-tw"><table class="am-t compact"><thead><tr><th>Nom remonté</th><th>Éditeur remonté</th><th>Résultat actuel</th><th>Après rejeu</th></tr></thead><tbody>${test}</tbody></table></div></section></div>`;
}

// ---------------------------------------------------------------- configuration : intitulés
PAGES.dropdowns = V => {
  const g = [['Général', [['Lieux', null, X.LOCATIONS.length], ['Statuts des éléments', 'statuses', X.STATUSES.length], ['Types de documents', null, X.DOC_CATS.length]]], ['Inventaire', [['Listes noires', 'blacklist', V.L.blacklist.length], ['Fabricants', null, ''], ['Types d\'ordinateurs', null, X.TYPES.Computer.length]]], ['Gestion', [['Types de contrats', null, X.CONTRACT_TYPES.length], ['Types de fournisseurs', null, '']]]];
  return `<div class="am-pg">${head('Intitulés', 'tag')}<div class="am-dds">${g.map(([t, items]) => `<section class="am-card"><h2>${esc(t)}</h2><ul class="am-ddl">${items.map(([n, go, c]) => `<li>${go ? lk(esc(n), go) : `<span class="am-mut">${esc(n)}</span>`}${c !== '' ? cnt(c) : ''}</li>`).join('')}</ul></section>`).join('')}</div></div>`;
};
const BL_TYPES = ['Numéro de série', 'UUID', 'Adresse MAC', 'Adresse IP', 'Modèle', 'Fabricant'];
PAGES.blacklist = V => {
  const L = V.L; const q = V.ui.q;
  return `<div class="am-pg">${head('Listes noires', 'ban')}${banner('info', 'Une valeur en liste noire est ignorée par l\'inventaire : elle ne sert plus à reconnaître un équipement. On y place les valeurs que les constructeurs ou les réparateurs mettent partout par défaut.')}
    <section class="am-box"><h3>Ajouter</h3><div class="am-inline"><select data-q="bl.t" aria-label="Type">${opts(BL_TYPES, q['bl.t'] || 'Numéro de série')}</select><input type="text" data-q="bl.v" data-enter="bladd" value="${esc(q['bl.v'] || '')}" placeholder="Valeur exacte" aria-label="Valeur">${btn('Ajouter', 'bladd', { i: 'plus', pri: 1 })}</div></section>
    <table class="am-t"><thead><tr><th>Type</th><th>Valeur</th><th></th></tr></thead><tbody>${L.blacklist.map(b => `<tr><td>${esc(b.type)}</td><td><code>${esc(b.value)}</code></td><td>${btn('', 'bldel', { x: b.type + '|' + b.value, i: 'x', aria: 'Supprimer', cls: 'ghost' })}</td></tr>`).join('')}</tbody></table></div>`;
};
PAGES.statuses = V => { const L = V.L; const n = s => L.assets.filter(a => !a.del && a.status === s).length;
  return `<div class="am-pg">${head('Statuts des éléments', 'tag')}<table class="am-t"><thead><tr><th>Statut</th><th>Signification à Aurora</th><th class="num">Éléments</th></tr></thead><tbody>${X.STATUSES.map(s => `<tr><td>${stat(s)}</td><td>${esc(({ 'En stock': 'Neuf ou reconditionné, prêt à être affecté', 'En service': 'Affecté et utilisé', 'En prêt': 'Pool de prêt du Service Desk', 'En réparation': 'Chez le constructeur ou en intervention', 'Retour fournisseur': 'Renvoyé au fournisseur (RMA, erreur de livraison)', 'À localiser': 'Plus vu depuis plus de 90 jours : enquête en cours', 'En attente d\'effacement': 'Restitué, données encore présentes', 'Réformé': 'Sorti du parc : recyclé ou détruit, preuve rattachée', 'Cédé': 'Sorti du parc : vendu ou donné, attestation rattachée', 'Volé ou perdu': 'Sorti du parc : déclaration rattachée' })[s])}</td><td class="num">${n(s)}</td></tr>`).join('')}</tbody></table></div>`; };

// ===================================================================== modales
const MODALS = {
  mass: (V, m) => {
    const L = V.L; const key = m.arg; const kind = V.ui.mass[key]; const ids = [...(V.ui.sel[key] || [])]; const d = m.d;
    const ACTS = { asset: [['edit', 'Modifier'], ['trash', 'Mettre à la corbeille'], ['contract', 'Ajouter un contrat'], ['doc', 'Ajouter un document'], ['lic', 'Affecter une licence'], ['change', 'Lier à un changement']], trash: [['restore', 'Restaurer']], inst: [['change', 'Lier à un changement'], ['lic', 'Affecter une licence'], ['doc', 'Ajouter un document']], licitems: [['licdel', 'Retirer de la licence']], licusers: [['licudel', 'Retirer de la licence']], ctritems: [['ctrdel', 'Retirer du contrat']] }[kind] || [];
    const a = d.action || ''; let more = '';
    if (a === 'edit') {
      const FS = (X.FIELDS.Computer).filter(f => f.edit && f.k !== 'name');
      const f = FS.find(x => x.k === d.field);
      let ctl = '';
      if (f) {
        if (f.edit === 'status') ctl = `<select data-m="value" aria-label="Nouvelle valeur">${opts(X.STATUSES, d.value, '-----')}</select>`;
        else if (f.edit === 'loc') ctl = `<select data-m="value" aria-label="Nouvelle valeur">${opts(X.LOCATIONS, d.value, '-----')}</select>`;
        else if (f.edit === 'supplier') ctl = `<select data-m="value" aria-label="Nouvelle valeur">${opts(Object.entries(X.SUPPLIERS).map(([id, s]) => [id, s.name]), d.value, '-----')}</select>`;
        else if (f.edit === 'amort') ctl = `<select data-m="value" aria-label="Nouvelle valeur">${opts(X.AMORT, d.value, '-----')}</select>`;
        else if (f.edit === 'date') ctl = `<input type="text" data-m="value" value="${esc(d.value || '')}" placeholder="JJ/MM/AAAA" aria-label="Nouvelle valeur">`;
        else if (f.edit === 'user') ctl = `<input type="text" data-m="value" value="${esc(d.value || '')}" list="am-users" placeholder="Identifiant (vide = aucun)" aria-label="Nouvelle valeur">`;
        else ctl = `<input type="text" data-m="value" value="${esc(d.value || '')}" aria-label="Nouvelle valeur">`;
      }
      more = `${fld('Champ', `<select data-m="field" aria-label="Champ à modifier">${opts(FS.map(x => [x.k, x.t]), d.field, '-----')}</select>`, { full: 1 })}${f ? fld('Valeur', ctl, { full: 1, help: f.edit === 'date' ? 'Format JJ/MM/AAAA. Vide pour effacer.' : '' }) : ''}`;
    } else if (a === 'contract') more = fld('Contrat', `<select data-m="contract" aria-label="Contrat">${opts(L.contracts.map(c => [c.id, `${c.id} · ${c.name}`]), d.contract, '-----')}</select>`, { full: 1 });
    else if (a === 'doc') more = fld('Document', `<select data-m="doc" aria-label="Document">${opts(L.docs.map(x => [x.id, `${x.name} (${x.cat || 'sans rubrique'})`]), d.doc, '-----')}</select>`, { full: 1 });
    else if (a === 'lic') more = fld('Licence', `<select data-m="lic" aria-label="Licence">${opts(L.lics.filter(l => l.metric !== 'Utilisateur').map(l => [l.id, `${l.id} · ${l.name} (${l.items.length}/${l.qty})`]), d.lic, '-----')}</select>`, { full: 1 });
    else if (a === 'change') more = `${fld('Changement', `<select data-m="change" aria-label="Changement">${opts([['new', 'Nouveau changement…']].concat(L.changes.filter(c => c.status !== 'Clos' && c.status !== 'Annulé').map(c => [c.id, `${c.id} · ${c.title}`])), d.change, '-----')}</select>`, { full: 1 })}${d.change === 'new' ? fld('Titre du changement', `<input type="text" data-m="ctitle" value="${esc(d.ctitle || '')}" aria-label="Titre du changement">`, { full: 1, req: 1 }) + fld('Description', `<textarea data-m="ccontent" rows="3" aria-label="Description du changement">${esc(d.ccontent || '')}</textarea>`, { full: 1 }) : ''}`;
    const ready = a && (a !== 'edit' || d.field) && (a !== 'contract' || d.contract) && (a !== 'doc' || d.doc) && (a !== 'lic' || d.lic) && (a !== 'change' || (d.change && (d.change !== 'new' || String(d.ctitle || '').trim())));
    return { title: `Actions : ${ids.length} élément${ids.length > 1 ? 's' : ''} sélectionné${ids.length > 1 ? 's' : ''}`, body: `<div class="am-grid">${fld('Action', `<select data-m="action" aria-label="Action">${opts(ACTS, a, '-----')}</select>`, { full: 1 })}${more}</div>`, ok: 'Envoyer', dis: !ready, run: () => {
      const lid = key.split('.').slice(1).join('.'); let r;
      if (a === 'edit') r = V.act('mass', { ids: ids.map(Number), field: d.field, value: d.value == null ? '' : d.value }, n => `Opération réussie : ${n} élément(s) modifié(s) sur ${ids.length}.`);
      else if (a === 'trash') r = V.act('asset.trash', { ids: ids.map(Number) }, n => `${n} élément(s) mis à la corbeille.`);
      else if (a === 'restore') r = V.act('asset.restore', { ids: ids.map(Number) }, n => `${n} élément(s) restauré(s).`);
      else if (a === 'contract') r = V.act('contract.item.add', { id: d.contract, ids: ids.map(Number) }, n => `${n} élément(s) ajouté(s) au contrat.`);
      else if (a === 'doc') r = V.act('doc.link', { doc: d.doc, t: 'Computer', ids: ids.map(Number) }, n => `Document lié à ${n} élément(s).`);
      else if (a === 'lic') r = V.act('lic.item.add', { id: d.lic, ids: ids.map(Number) }, n => `${n} élément(s) affecté(s) à la licence.`);
      else if (a === 'change') { const items = ids.map(i => ({ t: 'Computer', id: +i })); r = d.change === 'new' ? V.act('change.add', { title: d.ctitle, content: d.ccontent || '', items }, id => `Changement ${id} créé avec ${items.length} élément(s).`) : V.act('change.items', { id: +d.change, items }, n => `${n} élément(s) lié(s) au changement.`); }
      else if (a === 'licdel') r = V.act('lic.item.del', { id: lid, ids: ids.map(Number) }, n => `${n} affectation(s) retirée(s).`);
      else if (a === 'licudel') r = V.act('lic.user.del', { id: lid, logins: ids }, n => `${n} utilisateur(s) retiré(s).`);
      else if (a === 'ctrdel') r = V.act('contract.item.del', { id: lid, ids: ids.map(Number) }, () => `${ids.length} élément(s) retiré(s) du contrat.`);
      if (r !== undefined) V.ui.sel[key] = new Set();
    } };
  },
  ticket: (V, m) => { const [t, id] = m.arg.split('|'); const d = m.d; const L = V.L;
    return { title: 'Nouveau ticket : ' + esc(itemName(L, t, id)), body: `<div class="am-grid">${fld('Type', `<select data-m="type" aria-label="Type">${opts(['Incident', 'Demande'], d.type || 'Incident')}</select>`)}${fld('Catégorie', `<select data-m="cat" aria-label="Catégorie">${opts(TK_CATS, d.cat, '-----')}</select>`)}${fld('Titre', `<input type="text" data-m="title" value="${esc(d.title || '')}" aria-label="Titre">`, { full: 1, req: 1 })}${fld('Description', `<textarea data-m="content" rows="4" aria-label="Description">${esc(d.content || '')}</textarea>`, { full: 1 })}${fld('Élément associé', ro(`${esc(LINK_T[t])} · <b>${esc(itemName(L, t, id))}</b>`), { full: 1, ro: 1 })}</div>`, ok: 'Ajouter', run: () => { const r = V.act('ticket.add', { type: d.type || 'Incident', title: d.title, content: d.content, cat: d.cat, items: [{ t, id }] }, n => `Ticket ${n} créé.`); void r; } }; },
  change: (V, m) => { const [t, id] = m.arg.split('|'); const d = m.d; const L = V.L;
    return { title: 'Nouveau changement : ' + esc(itemName(L, t, id)), body: `<div class="am-grid">${fld('Titre', `<input type="text" data-m="title" value="${esc(d.title || '')}" aria-label="Titre">`, { full: 1, req: 1 })}${fld('Description (justification, plan, retour arrière)', `<textarea data-m="content" rows="4" aria-label="Description">${esc(d.content || '')}</textarea>`, { full: 1 })}${fld('Élément associé', ro(`${esc(LINK_T[t])} · <b>${esc(itemName(L, t, id))}</b>`), { full: 1, ro: 1 })}</div>`, ok: 'Ajouter', run: () => V.act('change.add', { title: d.title, content: d.content, items: [{ t, id }] }, n => `Changement ${n} créé.`) }; },
  licadd: (V, m) => { const L = V.L; const l = Q.lic(L, m.arg); const d = m.d; const q = norm(d.q || '');
    const res = q.length < 2 ? [] : L.assets.filter(a => !a.del && a.it === 'Computer' && !l.items.includes(a.id) && norm(a.name + ' ' + a.serial + ' ' + uname(L, a.user)).includes(q)).slice(0, 40);
    return { title: 'Ajouter des éléments à ' + esc(l.name), wide: 1, body: `<p class="am-mut">${l.items.length} affectée(s) sur ${l.qty}${l.allowOver ? '' : ', dépassement non autorisé'}.</p><div class="am-fs">${ic('search')}<input type="search" data-m="q" data-rr value="${esc(d.q || '')}" placeholder="Nom, numéro de série ou utilisateur (2 caractères minimum)" aria-label="Rechercher un ordinateur"></div><div class="am-picks">${res.map(a => `<label class="am-chk"><input type="checkbox" data-m="ids" value="${a.id}" ${(d.ids || []).includes(String(a.id)) ? 'checked' : ''}> <span><b>${esc(a.name)}</b> <span class="am-mut">${esc(a.model)} · ${esc(uname(L, a.user) || a.status)}</span></span></label>`).join('') || '<p class="am-mut">Tape un nom pour chercher.</p>'}</div>`, ok: 'Ajouter', dis: !(d.ids || []).length, run: () => V.act('lic.item.add', { id: l.id, ids: (d.ids || []).map(Number) }, n => `${n} élément(s) affecté(s).`) }; },
  licuadd: (V, m) => { const L = V.L; const l = Q.lic(L, m.arg); const d = m.d; const q = norm(d.q || '');
    const res = L.users.filter(u => !l.users.includes(u.login) && (d.arr === true ? !!u.arrival : q.length >= 2 && norm(u.name + ' ' + u.login).includes(q))).slice(0, 40);
    return { title: 'Ajouter des utilisateurs à ' + esc(l.name), wide: 1, body: `<p class="am-mut">${l.users.length} affectée(s) sur ${l.qty}${l.allowOver ? '' : ', dépassement non autorisé'}.</p><div class="am-inline"><div class="am-fs">${ic('search')}<input type="search" data-m="q" data-rr value="${esc(d.q || '')}" placeholder="Nom ou identifiant" aria-label="Rechercher un utilisateur"></div><label class="am-chk"><input type="checkbox" data-m="arr" data-one ${d.arr ? 'checked' : ''}> <span>Arrivées annoncées seulement</span></label></div><div class="am-picks">${res.map(u => `<label class="am-chk"><input type="checkbox" data-m="ids" value="${esc(u.login)}" ${(d.ids || []).includes(u.login) ? 'checked' : ''}> <span><b>${esc(u.name)}</b> <span class="am-mut">${esc(u.login)} · ${esc(u.dept)}${u.arrival ? ' · arrivée le ' + esc(dfr(u.arrival)) : ''}</span></span></label>`).join('') || '<p class="am-mut">Tape un nom, ou coche « Arrivées annoncées seulement ».</p>'}</div>`, ok: 'Ajouter', dis: !(d.ids || []).length, run: () => V.act('lic.user.add', { id: l.id, logins: d.ids || [] }, n => `${n} utilisateur(s) affecté(s).`) }; },
  confirm: (V, m) => ({ title: m.d.title, body: `<p>${m.d.text}</p>`, ok: m.d.ok, run: m.d.run }),
};
function modalHTML(V) { const m = V.ui.modal; const f = MODALS[m.kind]; if (!f) return ''; let d; try { d = f(V, m); } catch (e) { console.error(e); return ''; } return `<div class="am-mscrim" data-a="mclose"></div><div class="am-modal ${d.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(d.title)}"><header><h2>${d.title}</h2><button type="button" class="am-ib" data-a="mclose" aria-label="Fermer">${ic('x')}</button></header><div class="am-mb">${d.body}</div><footer>${btn('Annuler', 'mclose', { cls: 'ghost' })}${d.ok ? btn(d.ok, 'mok', { pri: 1, dis: d.dis }) : ''}</footer></div>`; }
X.amModals = MODALS;

// ===================================================================== actions de l'interface
const today = V => V.L.today;
const ACT = {
  navsec: (V, x) => { V.ui.open[x] = !V.ui.open[x]; V.paint(); },
  burger: V => { const narrow = V.root.classList.contains('narrow'); V.ui.nav = !(V.ui.nav == null ? !narrow : V.ui.nav); V.paint(); },
  accmenu: V => { V.ui.menu = V.ui.menu === 'acc' ? null : 'acc'; V.paint(); },
  // tableaux
  sort: (V, x) => { const [k, c] = x.split('|'); const s = V.ui.sort[k] || {}; V.ui.sort[k] = s.c === +c ? { c: +c, d: !s.d } : { c: +c, d: false }; V.paint(); },
  pg: (V, x) => { const i = x.lastIndexOf('|'); V.ui.page[x.slice(0, i)] = Math.max(0, +x.slice(i + 1)); V.paint(); const m = V.root.querySelector('.am-main'); if (m) m.scrollTop = 0; },
  psize: (V, x, el) => { V.ui.size[x] = +el.value; V.ui.page[x] = 0; V.paint(); },
  selpage: (V, x, el) => { const s = V.ui.sel[x] = V.ui.sel[x] || new Set(); const rows = [...V.root.querySelectorAll(`[data-a="selrow"]`)].map(b => b.dataset.x).filter(v => v.startsWith(x + '|')).map(v => v.slice(x.length + 1)); rows.forEach(id => el.checked ? s.add(id) : s.delete(id)); if (!el.checked) s.clear(); V.paint(); },
  selrow: (V, x, el) => { const i = x.lastIndexOf('|'); const k = x.slice(0, i), id = x.slice(i + 1); const s = V.ui.sel[k] = V.ui.sel[k] || new Set(); if (el.checked) s.add(id); else s.delete(id); V.paint(); },
  selall: (V, x) => { V.ui.sel[x] = new Set(V.ui.cache[x] || []); V.paint(); },
  selnone: (V, x) => { V.ui.sel[x] = new Set(); V.paint(); },
  massmenu: (V, x) => { V.ui.modal = { kind: 'mass', arg: x, d: {} }; V.paint(); },
  mclose: V => { V.ui.modal = null; V.paint(); },
  mok: V => { const m = V.ui.modal; const f = MODALS[m.kind]; const d = f(V, m); if (d.dis) return; V.ui.modal = null; d.run(); V.paint(); },
  // recherche
  critadd: (V, x) => { (V.ui.crit[x] = V.ui.crit[x] || []).push({ link: 'AND', f: 'name', op: '', v: '' }); V.paint(); },
  critdel: (V, x) => { const [it, i] = x.split('|'); const c = V.ui.crit[it] || []; c.splice(+i, 1); V.paint(); },
  critreset: (V, x) => { V.ui.crit[x] = [{ f: 'name', op: 'contains', v: '' }]; V.ui.critA[x] = []; V.ui.page['a.' + x] = 0; V.ui.sel['a.' + x] = new Set(); V.paint(); },
  search: (V, x) => { V.ui.critA[x] = JSON.parse(JSON.stringify((V.ui.crit[x] || []).filter(c => c.f && (String(c.v || '') !== '' || ['is', 'isnot'].includes(c.op || ((X.OPS[(X.field(x, c.f) || {}).type] || X.OPS.text)[0][0])))))); V.ui.page['a.' + x] = 0; V.ui.sel['a.' + x] = new Set(); V.paint(); },
  drop: (V, x) => { delete V.ui.dr[x]; V.paint(); },
  // fiches du parc
  assetsave: (V, x) => { const k = 'asset:' + x; const d = Object.assign({}, V.ui.dr[k] || {}); if (V.act('asset.set', { id: +x, patch: d }, n => n ? `Élément modifié (${n} champ${n > 1 ? 's' : ''}).` : 'Aucune modification.') !== undefined) { delete V.ui.dr[k]; V.paint(); } },
  assetadd: (V, x) => { const k = 'new:' + x; const d = V.ui.dr[k] || {}; const id = V.act('asset.add', { it: x, fields: d }, 'Élément ajouté.'); if (id !== undefined) { delete V.ui.dr[k]; V.go('asset/' + id); } },
  trash1: (V, x) => { V.ui.modal = { kind: 'confirm', d: { title: 'Mettre à la corbeille', text: `L'élément <b>${esc(Q.asset(V.L, x).name)}</b> sortira des listes, des licences et des rapports. Il restera restaurable depuis la corbeille.`, ok: 'Mettre à la corbeille', run: () => V.act('asset.trash', { ids: [+x] }, 'Élément mis à la corbeille.') } }; V.paint(); },
  restore1: (V, x) => V.act('asset.restore', { ids: [+x] }, 'Élément restauré.'),
  assetctr: (V, x) => { const c = V.ui.q['actr.' + x]; if (!c) { V.toast('Choisis un contrat.', 'err'); return; } if (V.act('contract.item.add', { id: c, ids: [+x] }, 'Contrat ajouté.') !== undefined) V.ui.q['actr.' + x] = ''; },
  assetctrdel: (V, x) => { const [c, a] = x.split('|'); V.act('contract.item.del', { id: c, ids: [+a] }, 'Contrat retiré.'); },
  newticket: (V, x) => { V.ui.modal = { kind: 'ticket', arg: x, d: {} }; V.paint(); },
  newchange: (V, x) => { V.ui.modal = { kind: 'change', arg: x, d: {} }; V.paint(); },
  umconvert: (V, x) => { const u = Q.unmanaged(V.L, x); V.ui.modal = { kind: 'confirm', d: { title: 'Convertir l\'équipement non géré', text: `Une fiche sera créée dans le parc pour <b>${esc(u.name)}</b> (${esc(u.kind)}), dans l'entité Aurora SAS. Convertir, c'est déclarer que cet appareil appartient au parc d'Aurora.`, ok: 'Convertir', run: () => { const id = V.act('unmanaged.convert', { id: +x }, 'Équipement converti.'); if (id && id !== true) V.go('asset/' + id); } } }; V.paint(); },
  // documents
  doclinkq: (V, x) => { const [t, id] = x.split('|'); const k = `adoc.${t}.${id}`; const d = V.ui.q[k]; if (!d) { V.toast('Choisis un document.', 'err'); return; } if (V.act('doc.link', { doc: d, t, ids: [t === 'Computer' ? +id : id] }, 'Document lié.') !== undefined) V.ui.q[k] = ''; },
  docunlink: (V, x) => { const [d, t, id] = x.split('|'); V.act('doc.unlink', { doc: d, t, id: t === 'Computer' ? +id : id }, 'Document délié.'); },
  docadd: V => { const q = V.ui.q; const id = V.act('doc.add', { name: q['nd.name'], cat: q['nd.cat'], date: q['nd.date'], text: q['nd.text'] }, 'Document ajouté.'); if (id !== undefined) { ['nd.name', 'nd.cat', 'nd.date', 'nd.text'].forEach(k => delete q[k]); V.go('document/' + id); } },
  doclinkadd: (V, x) => { const L = V.L; const t = V.ui.q['dl.t.' + x] || 'Computer'; const v = String(V.ui.q['dl.v.' + x] || '').trim(); if (!v) { V.toast('Indique l\'élément à lier.', 'err'); return; }
    let id = v; if (t === 'Computer') { const a = Q.byName(L, v, 'Computer'); if (!a) { V.toast(`Aucun ordinateur actif nommé « ${esc(v)} ».`, 'err'); return; } id = a.id; } else if (t === 'Contract' && !Q.contract(L, v)) { V.toast('Contrat introuvable.', 'err'); return; } else if (t === 'License' && !Q.lic(L, v)) { V.toast('Licence introuvable.', 'err'); return; } else if (t === 'Project' && !Q.project(L, v)) { V.toast('Projet introuvable.', 'err'); return; }
    if (V.act('doc.link', { doc: x, t, ids: [id] }, 'Élément lié.') !== undefined) V.ui.q['dl.v.' + x] = ''; },
  // logiciels
  swcat: (V, x) => V.act('sw.set', { name: x, patch: { cat: V.ui.q['swcat.' + x] || '' } }, 'Catégorie enregistrée.'),
  // licences
  licsave: (V, x) => { const k = 'lic:' + x; const d = Object.assign({}, V.ui.dr[k] || {}); if (V.act('lic.set', { id: x, patch: d }, 'Licence modifiée.') !== undefined) { delete V.ui.dr[k]; V.paint(); } },
  licadd: (V, x) => { V.ui.modal = { kind: 'licadd', arg: x, d: { ids: [] } }; V.paint(); },
  licuadd: (V, x) => { V.ui.modal = { kind: 'licuadd', arg: x, d: { ids: [] } }; V.paint(); },
  // contrats
  ctrsave: (V, x) => { const k = 'ctr:' + x; const d = Object.assign({}, V.ui.dr[k] || {}); if (V.act('contract.set', { id: x, patch: d }, 'Contrat modifié.') !== undefined) { delete V.ui.dr[k]; V.paint(); } },
  ctritemadd: (V, x) => { const n = String(V.ui.q['ci.' + x] || '').trim(); const a = Q.byName(V.L, n); if (!a) { V.toast(`Aucun élément actif nommé « ${esc(n)} ».`, 'err'); return; } if (V.act('contract.item.add', { id: x, ids: [a.id] }, `${esc(a.name)} ajouté au contrat.`) !== undefined) V.ui.q['ci.' + x] = ''; },
  costadd: (V, x) => { const q = V.ui.q; const k = 'cc.' + x + '.'; if (V.act('contract.cost.add', { id: x, cost: { name: q[k + 'name'], begin: q[k + 'begin'], end: q[k + 'end'], value: q[k + 'value'], budget: q[k + 'budget'] } }, 'Coût ajouté.') !== undefined) ['name', 'begin', 'end', 'value', 'budget'].forEach(f => delete q[k + f]); V.paint(); },
  costdel: (V, x) => { const [c, id] = x.split('|'); V.act('contract.cost.del', { id: c, cost: +id }, 'Coût supprimé.'); },
  // assistance
  ticketnew: V => { const q = V.ui.q; const items = []; if (q['nt.item']) { const a = Q.byName(V.L, q['nt.item'].trim()); if (!a) { V.toast(`Aucun élément actif nommé « ${esc(q['nt.item'])} ».`, 'err'); return; } items.push({ t: 'Computer', id: a.id }); }
    const id = V.act('ticket.add', { type: q['nt.type'] || 'Incident', title: q['nt.title'], content: q['nt.content'], cat: q['nt.cat'], items }, n => `Ticket ${n} créé.`); if (id !== undefined) { ['nt.type', 'nt.title', 'nt.content', 'nt.cat', 'nt.item'].forEach(k => delete q[k]); V.go('ticket/' + id); } },
  ticketsave: (V, x) => { if (V.act('ticket.set', { id: +x, patch: { status: V.ui.q['tk.' + x] } }, 'Ticket modifié.') !== undefined) delete V.ui.q['tk.' + x]; V.paint(); },
  changesave: (V, x) => { if (V.act('change.set', { id: +x, patch: { status: V.ui.q['ch.' + x] } }, 'Changement modifié.') !== undefined) delete V.ui.q['ch.' + x]; V.paint(); },
  // projets
  projadd: V => { const q = V.ui.q; const id = V.act('project.add', { name: q['np.name'], code: q['np.code'], manager: q['np.manager'], start: q['np.start'] || today(V), end: q['np.end'], content: q['np.content'] }, 'Projet créé.'); if (id !== undefined) { ['np.name', 'np.code', 'np.manager', 'np.start', 'np.end', 'np.content'].forEach(k => delete q[k]); V.go('project/' + id); } },
  projsave: (V, x) => { const k = 'prj:' + x; if (V.act('project.set', { id: +x, patch: Object.assign({}, V.ui.dr[k] || {}) }, 'Projet modifié.') !== undefined) { delete V.ui.dr[k]; V.paint(); } },
  teamadd: (V, x) => { const l = String(V.ui.q['pt.' + x] || '').trim(); if (V.act('project.team', { id: +x, login: l }, 'Membre ajouté.') !== undefined) V.ui.q['pt.' + x] = ''; V.paint(); },
  teamdel: (V, x) => { const [p, l] = x.split('|'); V.act('project.team', { id: +p, login: l, del: true }, 'Membre retiré.'); },
  taskadd: (V, x) => { if (V.act('project.task', { id: +x, name: V.ui.q['ptk.' + x], end: V.ui.q['ptke.' + x] }, 'Tâche ajoutée.') !== undefined) { V.ui.q['ptk.' + x] = ''; V.ui.q['ptke.' + x] = ''; } V.paint(); },
  // règles et listes noires
  ruletoggle: (V, x) => { const [id, on] = x.split('|'); V.act('rule.toggle', { id: +id, on: on === '1' }, on === '1' ? 'Règle activée.' : 'Règle désactivée.'); },
  bladd: V => { const q = V.ui.q; if (V.act('blacklist.add', { type: q['bl.t'] || 'Numéro de série', value: q['bl.v'] }, 'Valeur ajoutée en liste noire.') !== undefined) q['bl.v'] = ''; V.paint(); },
  bldel: (V, x) => { const i = x.indexOf('|'); V.act('blacklist.del', { type: x.slice(0, i), value: x.slice(i + 1) }, 'Valeur retirée de la liste noire.'); },
  dictnew: V => { const q = V.ui.q; Object.keys(q).filter(k => k.startsWith('de.')).forEach(k => delete q[k]); q['de.id'] = 'new'; q['de.n'] = '1'; V.paint(); },
  dictedit: (V, x) => { const q = V.ui.q; const r = V.L.dict.find(z => z.id === +x); if (!r) return; Object.keys(q).filter(k => k.startsWith('de.')).forEach(k => delete q[k]); Object.assign(q, { 'de.id': String(r.id), 'de.name': r.name, 'de.cond': r.cond, 'de.active': r.active ? 'on' : '', 'de.n': String(r.crit.length), 'de.an': r.act.name, 'de.ap': r.act.publisher, 'de.ai': r.act.ignore ? 'on' : '' }); r.crit.forEach((c, i) => { q['de.c' + i + 'f'] = c.f; q['de.c' + i + 'op'] = c.op; q['de.c' + i + 'v'] = c.v; }); V.paint(); const m = V.root.querySelector('.am-main'); if (m) m.scrollTop = 0; },
  dictcancel: V => { delete V.ui.q['de.id']; V.paint(); },
  dictcadd: V => { V.ui.q['de.n'] = String(Math.min(4, +(V.ui.q['de.n'] || 1) + 1)); V.paint(); },
  dictsave: V => { const q = V.ui.q; const n = +(q['de.n'] || 1); const crit = Array.from({ length: n }, (_, i) => ({ f: q['de.c' + i + 'f'] || 'name', op: q['de.c' + i + 'op'] || 'contains', v: q['de.c' + i + 'v'] || '' }));
    const rule = { name: q['de.name'], cond: q['de.cond'] || 'AND', crit, act: { name: q['de.an'] || '', publisher: q['de.ap'] || '', ignore: q['de.ai'] === 'on' }, active: q['de.active'] !== '' };
    const r = q['de.id'] === 'new' ? V.act('dict.add', { rule: Object.assign(rule, { top: q['de.top'] === 'on' }) }, 'Règle ajoutée. Rejoue le dictionnaire pour l\'appliquer aux installations existantes.') : V.act('dict.set', { id: +q['de.id'], patch: { name: rule.name, cond: rule.cond, crit, act: rule.act, active: rule.active } }, 'Règle modifiée. Rejoue le dictionnaire pour l\'appliquer aux installations existantes.');
    if (r !== undefined) { delete q['de.id']; V.paint(); } },
  dictmove: (V, x) => { const [id, dir] = x.split('|'); V.act('dict.move', { id: +id, dir }); },
  dicttoggle: (V, x) => { const r = V.L.dict.find(z => z.id === +x); V.act('dict.set', { id: +x, patch: { active: !r.active } }, r.active ? 'Règle désactivée.' : 'Règle activée.'); },
  dictdel: (V, x) => { const r = V.L.dict.find(z => z.id === +x); V.ui.modal = { kind: 'confirm', d: { title: 'Supprimer la règle', text: `Supprimer définitivement la règle « ${esc(r.name)} » ?`, ok: 'Supprimer', run: () => V.act('dict.del', { id: +x }, 'Règle supprimée.') } }; V.paint(); },
  dictreplay: V => { V.ui.modal = { kind: 'confirm', d: { title: 'Rejouer les règles du dictionnaire', text: 'Toutes les installations déjà inventoriées vont être renommées, regroupées ou exclues selon les règles actuelles. Les licences restent rattachées au nom normalisé.', ok: 'Rejouer', run: () => V.act('dict.replay', {}, n => `Dictionnaire rejoué : ${num(n)} installations retenues.`) } }; V.paint(); },
  // position de licences, audit, indicateurs
  elprow: (V, x, el) => { const [srv, f] = x.split('|'); V.act('elp.row', { srv, patch: { [f]: el.value } }); },
  elpcal: (V, x, el) => V.act('elp.cal', { patch: { [x]: el.value } }),
  elpfreeze: V => V.act('elp.freeze', {}, 'Position figée au ' + dfr(V.L.today) + '.'),
  elpexport: V => { const id = V.act('elp.export', {}, d => `Document ${d} créé.`); if (id !== undefined) V.paint(); },
  auditexp: V => { const q = V.ui.q; const prods = X.AUDIT_PRODUCTS.filter(p => q['au.p.' + p] === 'on'); const id = V.act('audit.export', { ent: q['au.ent'] || 'aurora', products: prods }, d => `Export généré : document ${d}.`); void id; },
  repsave: V => { const q = V.ui.q; V.act('report.save', { name: q['ind.name'], ind: X.INDICATORS.filter(i => q['ind.' + i[0]] === 'on').map(i => i[0]) }, 'Rapport enregistré.'); },
};
X.amAct = ACT;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Le centre de services (BTS SIO SISR) — cadre de la console de type GLPI : menu latéral, en-tête, fil d'Ariane, recherche,
   tableaux triables avec sélection et actions, fiches à onglets, formulaires, fenêtres et notifications. Structure et vocabulaire
   français du vrai produit, sans logo ni marque graphique. Aucune page métier ici : console-parc.js et console-tickets.js s'y inscrivent.

   Trois registres, à utiliser depuis n'importe quel fichier chargé après celui-ci :
     X.ui.nav(section, [libellé, route, icône])          une entrée du menu
     X.ui.page(nom, { nav, crumb, url, v(V, p) })        une page ; p = la route découpée (« asset/12/mgmt » → ['asset', '12', 'mgmt'])
     X.ui.ACT[nom] = (V, x, el) => …                     un geste, déclenché par data-a="nom" data-x="…"
     X.ui.MODALS[nom] = (V, m) => ({ title, body, ok, dis, run })
   Saisies : data-f dans un data-rec="clé" (brouillon d'une fiche, V.ui.dr[clé]), data-q (filtres, V.ui.q), data-m (fenêtre).
   Toute modification passe par V.act(op, args, message) → X.act. Classes préfixées .csu- (course.css). */
(function (G) {
'use strict';
const X = G.CSU, Q = X.q, UI = X.ui = {}; const { esc, norm, DT } = X.util;

// ===================================================================== icônes (dessinées pour Uptime)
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
  printer: P('M7 8V3h10v5M7 17H4v-7h16v7h-3') + '<rect x="7" y="14" width="10" height="7"/>', phone: '<rect x="7" y="2" width="10" height="20" rx="2"/>' + P('M11 18h2'), send: P('M4 12 20 4l-5 16-3-7z'), reply: P('M9 8 4 13l5 5') + P('M4 13h10a6 6 0 0 1 6 6'), file: P('M12 3v12M7 10l5 5 5-5') + P('M4 19h16'),
  hist: P('M3 12a9 9 0 1 0 3-6.7L3 8') + P('M3 3v5h5M12 7v5l3 2'), cpu: '<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="9.5" y="9.5" width="5" height="5"/>' + P('M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4'),
};
const ic = (n, c = '') => `<svg class="csu-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = `<svg class="csu-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="3" width="26" height="26" rx="7" fill="currentColor" opacity=".18"/><path d="M9 21V11l7-4 7 4v10l-7 4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 11l7 4 7-4M16 15v10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`;


// ===================================================================== petits composants
const btn = (t, a, o = {}) => `<button type="button" class="csu-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}"` : ''} ${o.aria ? `aria-label="${esc(o.aria)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const lk = (t, go) => `<a href="javascript:void 0" class="csu-lk" data-go="${esc(go)}">${t}</a>`;
const banner = (k, h) => `<div class="csu-ban ${k}" role="${k === 'err' ? 'alert' : 'note'}">${ic(k === 'ok' ? 'ok' : k === 'err' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const opts = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
const fld = (label, ctl, o = {}) => `<div class="csu-f ${o.full ? 'full' : ''} ${o.ro ? 'ro' : ''}"><label>${esc(label)}${o.req ? '<i class="csu-req" title="Champ obligatoire">*</i>' : ''}</label><div class="csu-fc">${ctl}${o.help ? `<small>${o.help}</small>` : ''}</div></div>`;
const ro = v => `<span class="csu-rov">${v === '' || v == null ? '<i class="csu-mut">—</i>' : v}</span>`;
const dfr = s => DT.ok(s) ? DT.fr(s) : '';
const badge = (t, k = '') => `<span class="csu-badge ${k}">${t}</span>`;
const cnt = n => `<span class="csu-cnt">${n}</span>`;

const USERS_DL = L => `<datalist id="csu-users">${L.users.map(u => `<option value="${esc(u.login)}">${esc(u.name)} · ${esc(u.dept)}</option>`).join('')}</datalist>`;

// ===================================================================== registres : menu, pages, gestes, fenêtres
const NAV = UI.NAV = [
  { sec: 'parc', t: 'Parc', i: 'box', items: [] }, { sec: 'assist', t: 'Assistance', i: 'headset', items: [] }, { sec: 'gest', t: 'Gestion', i: 'wallet', items: [] }, { sec: 'tools', t: 'Outils', i: 'tool', items: [] },
  { sec: 'admin', t: 'Administration', i: 'shield', items: [] }, { sec: 'conf', t: 'Configuration', i: 'gear', items: [] },
];
const PAGES = UI.PAGES = {}, ACT = UI.ACT = {}, MODALS = UI.MODALS = {};
UI.nav = (sec, item) => NAV.find(n => n.sec === sec).items.push(item);
UI.page = (name, def) => { PAGES[name] = def; };
const split = r => String(r || 'home').split('/');
const pageOf = r => PAGES[split(r)[0]] || PAGES.home;
const navKey = (L, r) => { const d = pageOf(r); return typeof d.nav === 'function' ? d.nav(L, split(r)) : d.nav || split(r)[0]; };
UI.url = r => X.SERVER.replace(/^https:\/\//, '') + '/front/' + (pageOf(r).url ? pageOf(r).url(split(r)) : split(r)[0] + '.php');
const crumbs = (L, r) => {
  const key = navKey(L, r), out = [['Accueil', 'home']];
  for (const n of NAV) for (const [t, go] of n.items) if (go === key) out.push([n.t, null], [t, go]);
  const last = pageOf(r).crumb && pageOf(r).crumb(L, split(r)); if (last) out.push([last, null]);
  return out;
};
const head = (title, i, right = '', sub = '') => `<div class="csu-ph"><h1>${ic(i)}<span>${title}</span>${sub ? `<small>${sub}</small>` : ''}</h1><div class="csu-phr">${right}</div></div>`;
const page = (...h) => `<div class="csu-pg">${h.join('')}</div>`;
const box = (t, i, body) => `<section class="csu-box"><h3>${ic(i, 'sm')}${t}</h3>${body}</section>`;
const goBtn = (t, go, o = {}) => btn(t, null, o).replace('<button', `<button data-go="${esc(go)}"`);
const missing = what => page(banner('err', `${what} introuvable. ${lk('Retour à l\'accueil', 'home')}`));
const tabsHTML = (base, cur, list) => `<nav class="csu-tabs" role="tablist" aria-label="Onglets">${list.map(([k, t, n]) => `<button type="button" role="tab" aria-selected="${cur === k}" class="${cur === k ? 'on' : ''}" data-go="${esc(base + (k ? '/' + k : ''))}"><span>${esc(t)}</span>${n != null && n !== '' ? cnt(n) : ''}</button>`).join('')}</nav>`;
// fiche à onglets : tabs = [[clé, libellé, nombre]], la clé vide est l'onglet principal
const sheet = (base, cur, tabs, body) => `<div class="csu-form">${tabsHTML(base, cur, tabs)}<div class="csu-tabb">${body}</div></div>`;
const rows = (heads, list, empty = 'Aucun élément trouvé') => `<div class="csu-tw"><table class="csu-t compact"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${list.length ? list.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${heads.length}" class="csu-empty">${empty}</td></tr>`}</tbody></table></div>`;

// ---------------------------------------------------------------- champs de formulaire liés à un brouillon (data-rec / data-f)
// valeur affichée : le brouillon s'il existe, sinon la fiche (« ic.value » lit rec.ic.value)
const val = (V, key, rec, f) => { const d = V.ui.dr[key]; if (d && d[f] !== undefined) return d[f]; const v = f.startsWith('ic.') ? ((rec || {}).ic || {})[f.slice(3)] : (rec || {})[f]; return v == null ? '' : v; };
const inp = (V, key, rec, f, o = {}) => { const v = val(V, key, rec, f); return `<input type="text" data-f="${esc(f)}" value="${esc(o.date ? dfr(v) || v : v)}" placeholder="${esc(o.ph || (o.date ? 'JJ/MM/AAAA' : ''))}" ${o.list ? `list="${o.list}"` : ''} aria-label="${esc(o.label || f)}" autocomplete="off">`; };
const sel = (V, key, rec, f, list, o = {}) => `<select data-f="${esc(f)}" aria-label="${esc(o.label || f)}">${opts(list, val(V, key, rec, f), o.noempty ? null : '-----')}</select>`;
const area = (V, key, rec, f, o = {}) => `<textarea data-f="${esc(f)}" rows="${o.rows || 3}" placeholder="${esc(o.ph || '')}" aria-label="${esc(o.label || f)}">${esc(val(V, key, rec, f))}</textarea>`;
const dirty = (V, key) => !!V.ui.dr[key] && Object.keys(V.ui.dr[key]).length > 0;
const saveBar = (V, key, act, x) => `<div class="csu-savebar ${dirty(V, key) ? 'dirty' : ''}" data-save="${esc(key)}"><span class="csu-dmsg">${ic('info', 'sm')}Modifications non enregistrées</span>${btn('Sauvegarder', act, { x, i: 'save', pri: 1, dis: !dirty(V, key) })}</div>`;
const addBar = (act, x) => `<div class="csu-savebar">${btn('Ajouter', act, { x, i: 'plus', pri: 1 })}</div>`;
// enregistre le brouillon « key » avec l'opération op ; le brouillon n'est effacé que si elle réussit
UI.save = (V, key, op, args, msg) => { const r = V.act(op, args(Object.assign({}, V.ui.dr[key])), msg); if (r !== undefined) { delete V.ui.dr[key]; V.paint(); } return r; };

// ===================================================================== montage
UI.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { open: Object.fromEntries(NAV.map(n => [n.sec, true])), crit: {}, critA: {}, sort: {}, page: {}, size: {}, sel: {}, cache: {}, mass: {}, modal: null, menu: null, toasts: [], nav: null, dr: {}, q: {}, gq: '' };
  const root = document.createElement('div'); root.className = 'csu-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root }; const me = () => Q.user(L, L.me) || { name: L.me, title: '' };
  const emit = () => ctx.setUrl && ctx.setUrl(UI.url(L.ui.route));
  V.go = r => { ui.menu = null; ui.modal = null; ui.gq = ''; L.ui.route = r; render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.csu-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, ok) => { try { const r = X.act(L, op, a); if (ok) V.toast(typeof ok === 'function' ? ok(r) : ok, 'ok'); ctx.changed && ctx.changed(); render(); return r === undefined ? true : r; } catch (e) { if (!e.gp) console.error(e); V.toast(esc(e.message), 'err'); render(); return undefined; } };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'err' ? 7000 : 4000); };
  V.see = k => { if (!L.seen[k]) { X.see(L, k); ctx.changed && ctx.changed(); } };
  function paintToasts() { const t = root.querySelector('.csu-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="csu-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'err' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }

  function navHTML() {
    const cur = navKey(L, L.ui.route);
    return `<div class="csu-brand" data-go="home">${LOGO}<span><b>Aurora</b><small>Parc et assistance</small></span></div><div class="csu-navs">` + NAV.map(n => {
      const open = ui.open[n.sec], here = n.items.some(i => i[1] === cur); if (!n.items.length) return '';
      return `<div class="csu-nsec ${here ? 'cur' : ''}"><button type="button" class="csu-nh" data-a="navsec" data-x="${n.sec}" aria-expanded="${!!open}">${ic(n.i)}<span>${esc(n.t)}</span>${ic('chev', 'sm ' + (open ? 'open' : ''))}</button>${open ? `<div class="csu-nitems">${n.items.map(([t, go, i]) => `<button type="button" class="csu-ni ${cur === go ? 'on' : ''}" data-go="${esc(go)}" ${cur === go ? 'aria-current="page"' : ''}>${ic(i, 'sm')}<span>${esc(t)}</span></button>`).join('')}</div>` : ''}</div>`;
    }).join('') + `</div><div class="csu-navf"><span>${ic('clock', 'sm')}${esc(DT.long(L.today))}, ${X.time.hm(L.t)}</span></div>`;
  }
  function topHTML() {
    const cr = crumbs(L, L.ui.route);
    return `<header class="csu-top"><button type="button" class="csu-ib csu-burger" data-a="burger" aria-label="Afficher ou masquer le menu">${ic('menu')}</button>
      <nav class="csu-crumbs" aria-label="Fil d'Ariane">${cr.map(([t, go], k) => (k ? ic('chevr', 'xs') : '') + (go && k < cr.length - 1 ? lk(esc(t), go) : `<span>${esc(t)}</span>`)).join('')}</nav>
      <div class="csu-gs">${ic('search')}<input type="search" data-q="__gs" value="${esc(ui.gq)}" placeholder="Rechercher" aria-label="Recherche dans toute la console" autocomplete="off">${gsHTML()}</div>
      ${UI.topCall ? UI.topCall(V) : ''}<span class="csu-sim" title="Console simulée dans Uptime : rien n'est réel, et « Réinitialiser » remet tout au départ">Simulation</span>
      <div class="csu-acc"><button type="button" class="csu-accb" data-a="accmenu" aria-haspopup="menu" aria-expanded="${ui.menu === 'acc'}"><span class="csu-av" aria-hidden="true">${esc(X.initials(me().name))}</span><span class="csu-accn"><b>${esc(me().name)}</b><small>${esc(X.ENTITY)}</small></span>${ic('chev', 'sm')}</button>
      ${ui.menu === 'acc' ? `<div class="csu-menu" role="menu"><p><b>Profil</b> Technicien, centre de services</p><p><b>Fonction</b> ${esc(me().title)}</p><button type="button" role="menuitem" data-go="user/${esc(L.me)}">Ma fiche</button><button type="button" role="menuitem" data-go="home">Tableau de bord</button></div>` : ''}</div></header>`;
  }
  function gsHTML() {
    const q = ui.gq.trim(); if (q.length < 2) return '';
    const res = X.find(L, q);
    return `<div class="csu-gsr" role="listbox">${res.length ? res.map(([t, label, go]) => `<button type="button" role="option" data-go="${esc(go)}"><small>${esc(t)}</small><span>${esc(label)}</span></button>`).join('') : '<p>Aucun élément trouvé</p>'}</div>`;
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae)) { for (const k of ['q', 'm', 'c']) if (ae.dataset[k]) fsel = `[data-${k}="${ae.dataset[k]}"]`; if (!fsel && ae.dataset.f && ae.closest('[data-rec]')) fsel = `[data-rec="${ae.closest('[data-rec]').dataset.rec}"] [data-f="${ae.dataset.f}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* */ } }
    const sc = (root.querySelector('.csu-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 880; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 560);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { const d = pageOf(L.ui.route), p = split(L.ui.route); if (d.see) X.see(L, d.see(L, p)); page = d.v(V, p); } catch (e) { console.error(e); page = `<div class="csu-pg">${banner('err', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message))}</div>`; }
    root.innerHTML = `<div class="csu-shell ${navOpen ? '' : 'navc'}"><aside class="csu-nav" aria-label="Menu principal">${navHTML()}</aside>${narrow && navOpen ? '<div class="csu-scrim" data-a="burger"></div>' : ''}<div class="csu-col">${topHTML()}<main class="csu-main">${page}</main></div></div>${ui.modal ? modalHTML(V) : ''}<div class="csu-toasts" aria-live="polite"></div>${USERS_DL(L)}`;
    paintToasts();
    const m = root.querySelector('.csu-main'); if (m) m.scrollTop = sc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* */ } } }
    if (ui.modal) { const f = root.querySelector('.csu-modal [data-m]:not([type=checkbox]), .csu-modal select'); if (f && !fsel) f.focus(); }
  }
  V.paint = render;

  // ---------- événements
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'); const g = e.target.closest('[data-go]');
    const field = a && (a.tagName === 'SELECT' || (a.tagName === 'INPUT' && a.type !== 'checkbox' && a.type !== 'radio'));
    if (a && !field && root.contains(a) && !a.disabled) { const f = ACT[a.dataset.a]; if (f) { if (a.tagName !== 'INPUT' && a.tagName !== 'LABEL') e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (field) return;
    if (g && root.contains(g)) { e.preventDefault(); if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); return; }
    if (ui.menu && !e.target.closest('.csu-menu') && !e.target.closest('[data-a="accmenu"],[data-a="massmenu"]')) { ui.menu = null; render(); }
  });
  const onField = (e, live) => {
    const t = e.target;
    if (t.dataset.q) { const k = t.dataset.q; if (t.type === 'checkbox') ui.q[k] = t.checked ? 'on' : ''; else if (k === '__gs') ui.gq = t.value; else ui.q[k] = t.value; if (t.dataset.rr != null || t.tagName === 'SELECT' || t.type === 'checkbox' || k === '__gs' || !live) render(); return; }
    if (t.dataset.c) { const [it, i, k] = t.dataset.c.split('|'); const cr = ui.crit[it] = ui.crit[it] || []; const c = cr[+i] = cr[+i] || {}; c[k] = t.value; if (k === 'f') { c.op = ''; c.v = ''; c.rel = ''; } if (k === 'rel') c.v = t.value; if (t.tagName === 'SELECT') render(); return; }
    if (t.dataset.m && ui.modal) { const d = ui.modal.d; if (t.type === 'checkbox') { if (t.dataset.one != null) d[t.dataset.m] = t.checked; else { const arr = d[t.dataset.m] = Array.isArray(d[t.dataset.m]) ? d[t.dataset.m] : []; if (t.checked && !arr.includes(t.value)) arr.push(t.value); if (!t.checked) d[t.dataset.m] = arr.filter(v => v !== t.value); } } else d[t.dataset.m] = t.value; if (t.dataset.rr != null || t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio') render(); return; }
    const rec = t.closest('[data-rec]'); if (!t.dataset.f || !rec) return;
    const key = rec.dataset.rec; (ui.dr[key] = ui.dr[key] || {})[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value;
    // pendant la frappe, on n'actualise que la barre d'enregistrement ; une liste ou une case redessine la page
    if (live && t.tagName !== 'SELECT' && t.type !== 'checkbox') { const bar = root.querySelector(`[data-save="${key}"]`); if (bar) { bar.classList.add('dirty'); bar.querySelector('button').disabled = false; } if (UI.live) UI.live(V, key, t); } else render();
  };
  root.addEventListener('input', e => onField(e, true));
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.a && ACT[t.dataset.a] && (t.tagName === 'SELECT' || t.tagName === 'INPUT') && t.type !== 'checkbox') { ACT[t.dataset.a](V, t.dataset.x, t, e); return; } if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio') onField(e, false); });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.modal) { ui.modal = null; render(); } else if (ui.menu) { ui.menu = null; render(); } else if (ui.gq) { ui.gq = ''; render(); } }
    if (e.key === 'Enter') { const t = e.target; if (t.dataset.q === '__gs') { const b = root.querySelector('.csu-gsr [data-go]'); if (b) b.click(); } else if (t.dataset.c) { e.preventDefault(); ACT.search(V, t.dataset.c.split('|')[0]); } else if (t.dataset.enter) { e.preventDefault(); const f = ACT[t.dataset.enter]; if (f) f(V, t.dataset.x, t, e); } }
  });
  let ro0 = null; try { ro0 = new ResizeObserver(() => { const w = root.clientWidth; if ((w < 880) !== root.classList.contains('narrow')) render(); }); ro0.observe(root); } catch (e) { /* */ }
  render(); emit();
  return { go: r => { L.ui.route = r; ui.modal = null; render(); emit(); }, destroy() { try { ro0 && ro0.disconnect(); } catch (e) { /* */ } }, V };
};

// ===================================================================== tableau générique : tri, pagination, sélection, actions massives
// cols : [{ t, s?(row) → valeur de tri, v(row) → HTML, cls? }] ; o : { key, sel?: true, id(row), mass?: genre d'action massive, empty?, size? }
function table(V, list, cols, o) {
  const ui = V.ui, key = o.key; const st = ui.sort[key] || {};
  let R = list;
  if (st.c != null && cols[st.c] && cols[st.c].s) { const f = cols[st.c].s; R = R.slice().sort((a, b) => { const x = f(a), y = f(b); const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x == null ? '' : x).localeCompare(String(y == null ? '' : y), 'fr', { numeric: true }); return st.d ? -r : r; }); }
  const size = ui.size[key] || o.size || 15; const n = R.length; const pages = Math.max(1, Math.ceil(n / size)); const pg = Math.min(ui.page[key] || 0, pages - 1);
  const view = R.slice(pg * size, pg * size + size);
  const sel = o.sel ? (ui.sel[key] = ui.sel[key] || new Set()) : null;
  if (o.sel) { ui.cache[key] = R.map(r => String(o.id(r))); ui.mass[key] = o.mass; for (const s of [...sel]) if (!ui.cache[key].includes(s)) sel.delete(s); }
  const pageIds = view.map(r => String(o.id ? o.id(r) : ''));
  const allPage = o.sel && view.length > 0 && pageIds.every(i => sel.has(i));
  const head = `<tr>${o.sel ? `<th class="csu-cb"><input type="checkbox" data-a="selpage" data-x="${esc(key)}" ${allPage ? 'checked' : ''} aria-label="Sélectionner les éléments de la page"></th>` : ''}${cols.map((c, k) => c.s ? `<th class="${c.cls || ''}" aria-sort="${st.c === k ? (st.d ? 'descending' : 'ascending') : 'none'}"><button type="button" data-a="sort" data-x="${esc(key)}|${k}">${esc(c.t)}${st.c === k ? ic(st.d ? 'down' : 'up', 'xs') : ''}</button></th>` : `<th class="${c.cls || ''}">${esc(c.t)}</th>`).join('')}</tr>`;
  const body = view.length ? view.map(r => { const id = o.id ? String(o.id(r)) : ''; return `<tr class="${o.sel && sel.has(id) ? 'sel' : ''} ${o.rowCls ? o.rowCls(r) : ''}">${o.sel ? `<td class="csu-cb"><input type="checkbox" data-a="selrow" data-x="${esc(key)}|${esc(id)}" ${sel.has(id) ? 'checked' : ''} aria-label="Sélectionner"></td>` : ''}${cols.map(c => `<td class="${c.cls || ''}">${c.v(r)}</td>`).join('')}</tr>`; }).join('') : `<tr><td colspan="${cols.length + (o.sel ? 1 : 0)}" class="csu-empty">${o.empty || 'Aucun élément trouvé'}</td></tr>`;
  const nsel = sel ? sel.size : 0;
  const allBan = o.sel && allPage && n > view.length && nsel < n ? `<div class="csu-selall">Les ${view.length} éléments de cette page sont sélectionnés. <button type="button" class="csu-lk" data-a="selall" data-x="${esc(key)}">Tout sélectionner (${n})</button></div>` : o.sel && nsel === n && n > view.length ? `<div class="csu-selall">Les ${n} éléments sont sélectionnés. <button type="button" class="csu-lk" data-a="selnone" data-x="${esc(key)}">Désélectionner tout</button></div>` : '';
  const pager = `<div class="csu-pager"><span>Affichage (nombre d'éléments) <select data-a="psize" data-x="${esc(key)}" aria-label="Nombre d'éléments par page">${opts([5, 10, 15, 20, 50, 100].map(x => [x, x]), size)}</select></span><span class="csu-pgi">${n ? `De ${pg * size + 1} à ${Math.min(n, pg * size + size)} sur ${n}` : 'Aucun élément'}</span><span class="csu-pgb">${btn('', 'pg', { x: key + '|0', i: 'chevl', dis: pg === 0, aria: 'Première page', cls: 'ghost dbl' })}${btn('', 'pg', { x: key + '|' + (pg - 1), i: 'chevl', dis: pg === 0, aria: 'Page précédente', cls: 'ghost' })}<b>${pg + 1} / ${pages}</b>${btn('', 'pg', { x: key + '|' + (pg + 1), i: 'chevr', dis: pg >= pages - 1, aria: 'Page suivante', cls: 'ghost' })}${btn('', 'pg', { x: key + '|' + (pages - 1), i: 'chevr', dis: pg >= pages - 1, aria: 'Dernière page', cls: 'ghost dbl' })}</span></div>`;
  const bar = o.sel ? `<div class="csu-tbar">${btn('Actions', 'massmenu', { x: key, i: 'list', dis: !nsel, cls: 'pri' })}<span class="csu-mut">${nsel ? `${nsel} élément${nsel > 1 ? 's' : ''} sélectionné${nsel > 1 ? 's' : ''}` : 'Coche des lignes pour agir sur plusieurs éléments à la fois'}</span>${o.extra || ''}</div>` : (o.extra ? `<div class="csu-tbar">${o.extra}</div>` : '');
  return `${bar}${allBan}<div class="csu-tw"><table class="csu-t ${o.compact ? 'compact' : ''}"><thead>${head}</thead><tbody>${body}</tbody></table></div>${n > 10 || o.pager ? pager : ''}`;
}

// ===================================================================== recherche multicritère des listes du parc
const critHTML = (V, it) => {
  const cr = V.ui.crit[it] = V.ui.crit[it] || [{ f: 'name', op: 'contains', v: '' }], FS = X.fieldsOf(it);
  const line = (c, i) => {
    const f = X.field(c.f) || FS[0], ops = X.OPS[f.type], at = k => `data-c="${it}|${i}|${k}"`;
    const v = f.type === 'select' ? `<select ${at('v')} aria-label="Valeur">${opts(f.opts(V.L), c.v, '----- (vide)')}</select>` : `<input type="text" ${at('v')} value="${esc(c.v || '')}" ${f.type === 'date' ? 'placeholder="JJ/MM/AAAA"' : ''} aria-label="Valeur" autocomplete="off">`;
    return `<div class="csu-crit">${i ? `<select class="csu-clink" ${at('link')} aria-label="Lien entre les critères">${opts([['AND', 'ET'], ['OR', 'OU'], ['AND NOT', 'ET PAS']], c.link || 'AND')}</select>` : '<span class="csu-clink first">Critère</span>'}<select ${at('f')} aria-label="Champ">${opts(FS.map(x => [x.k, x.t]), c.f)}</select><select ${at('op')} aria-label="Opérateur">${opts(ops, c.op || ops[0][0])}</select><div class="csu-cval">${v}</div>${btn('', 'critdel', { x: it + '|' + i, i: 'x', aria: 'Retirer ce critère', cls: 'ghost', dis: cr.length < 2 })}</div>`;
  };
  return `<section class="csu-search" aria-label="Critères de recherche">${cr.map(line).join('')}<div class="csu-sbtn">${btn('règle', 'critadd', { x: it, i: 'plus', cls: 'ghost', title: 'Ajouter un critère' })}${btn('Rechercher', 'search', { x: it, i: 'search', pri: 1 })}${btn('', 'critreset', { x: it, i: 'undo', aria: 'Réinitialiser la recherche', title: 'Réinitialiser la recherche', cls: 'ghost' })}</div></section>`;
};
const applied = (V, it) => V.ui.critA[it] || [];

// ===================================================================== fenêtres
function modalHTML(V) {
  const m = V.ui.modal, f = MODALS[m.kind]; if (!f) return ''; const d = f(V, m);
  return `<div class="csu-mscrim" data-a="mclose"></div><div class="csu-modal ${d.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(d.title)}"><header><h2>${esc(d.title)}</h2><button type="button" class="csu-ib" data-a="mclose" aria-label="Fermer">${ic('x')}</button></header><div class="csu-mb">${d.body}</div><footer>${btn('Annuler', 'mclose', { cls: 'ghost' })}${d.ok ? btn(d.ok, 'mok', { pri: 1, dis: d.dis }) : ''}</footer></div>`;
}
MODALS.confirm = (V, m) => ({ title: m.d.title, body: `<p>${m.d.text}</p>`, ok: m.d.ok, run: m.d.run });
UI.open = (V, kind, arg, d = {}) => { V.ui.modal = { kind, arg, d }; V.paint(); };

// ===================================================================== gestes communs
Object.assign(ACT, {
  navsec: (V, x) => { V.ui.open[x] = !V.ui.open[x]; V.paint(); },
  burger: V => { const narrow = V.root.classList.contains('narrow'); V.ui.nav = !(V.ui.nav == null ? !narrow : V.ui.nav); V.paint(); },
  accmenu: V => { V.ui.menu = V.ui.menu === 'acc' ? null : 'acc'; V.paint(); },
  // tableaux : tri, pages, cases à cocher, actions
  sort: (V, x) => { const [k, c] = x.split('|'), s = V.ui.sort[k] || {}; V.ui.sort[k] = { c: +c, d: s.c === +c && !s.d }; V.paint(); },
  pg: (V, x) => { const i = x.lastIndexOf('|'); V.ui.page[x.slice(0, i)] = Math.max(0, +x.slice(i + 1)); V.paint(); },
  psize: (V, x, el) => { V.ui.size[x] = +el.value; V.ui.page[x] = 0; V.paint(); },
  selpage: (V, x, el) => { const s = V.ui.sel[x] = V.ui.sel[x] || new Set(); if (el.checked) V.root.querySelectorAll('[data-a="selrow"]').forEach(b => { if (b.dataset.x.startsWith(x + '|')) s.add(b.dataset.x.slice(x.length + 1)); }); else s.clear(); V.paint(); },
  selrow: (V, x, el) => { const i = x.lastIndexOf('|'), k = x.slice(0, i), s = V.ui.sel[k] = V.ui.sel[k] || new Set(); if (el.checked) s.add(x.slice(i + 1)); else s.delete(x.slice(i + 1)); V.paint(); },
  selall: (V, x) => { V.ui.sel[x] = new Set(V.ui.cache[x] || []); V.paint(); },
  selnone: (V, x) => { V.ui.sel[x] = new Set(); V.paint(); },
  massmenu: (V, x) => UI.open(V, V.ui.mass[x], x),
  mclose: V => { V.ui.modal = null; V.paint(); },
  mok: V => { const m = V.ui.modal; if (!m) return; const d = MODALS[m.kind](V, m); if (d.dis) return; V.ui.modal = null; d.run(); V.paint(); },
  // critères de recherche
  critadd: (V, x) => { V.ui.crit[x].push({ link: 'AND', f: 'name', op: 'contains', v: '' }); V.paint(); },
  critdel: (V, x) => { const [it, i] = x.split('|'); V.ui.crit[it].splice(+i, 1); V.paint(); },
  critreset: (V, x) => { delete V.ui.crit[x]; V.ui.critA[x] = []; V.ui.sel['a.' + x] = new Set(); V.paint(); },
  search: (V, x) => { const c = (V.ui.crit[x] || []).map(z => Object.assign({}, z, { op: z.op || X.OPS[X.field(z.f).type][0][0] })).filter(z => String(z.v || '') !== '' || X.field(z.f).type === 'select' || z.op === 'is'); V.ui.critA[x] = c; V.ui.page['a.' + x] = 0; V.ui.sel['a.' + x] = new Set(); X.see(V.L, 'search'); c.forEach(z => X.see(V.L, 'search:' + z.f)); V.paint(); V.ctx.changed && V.ctx.changed(); },
});
UI.c = { ic, btn, goBtn, lk, banner, opts, fld, ro, dfr, badge, cnt, head, page, box, missing, sheet, tabsHTML, rows, inp, sel, area, val, saveBar, addBar, table, critHTML, applied };
})(typeof window !== 'undefined' ? window : globalThis);

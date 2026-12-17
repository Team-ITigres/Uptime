/* Uptime · Piloter une équipe — console « Espace manager Aurora » (outil RH et pilotage d'équipe simulé, sans marque réelle).
   Monté par ENGINE.consoles(L).mount(el, ctx). Toute mutation passe par D.act puis ctx.changed(). Classes préfixées .ld- (course.css). */
(function (G) {
'use strict';
const D = G.LD, Q = D.q, U = D.util; const { esc, eur, num, DT, HM, parseNum, norm } = U;
const P = d => `<path d="${d}"/>`;
const IC = {
  home: P('M3 11 12 4l9 7') + P('M5 10v10h14V10'), users: '<circle cx="9" cy="8" r="3"/>' + P('M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6') + P('M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6'),
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  cap: P('M2 9 12 4l10 5-10 5z') + P('M6 11v5c3 2 9 2 12 0v-5'), sun: '<circle cx="12" cy="12" r="4"/>' + P('M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'),
  phone: P('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'), clock: '<circle cx="12" cy="12" r="9"/>' + P('M12 7v5l3 2'),
  chat: P('M4 5h16v11H8l-4 4z') + P('M8 9h8M8 12h5'), badge: '<rect x="4" y="3" width="16" height="18" rx="2"/>' + '<circle cx="12" cy="10" r="3"/>' + P('M8 17c1-2 7-2 8 0'),
  hand: P('M7 11V6a2 2 0 0 1 4 0v5M11 10V4a2 2 0 0 1 4 0v6M15 10V6a2 2 0 0 1 4 0v8a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3l-2-4a2 2 0 0 1 3-2l1 2'),
  chart: P('M4 20V10M10 20V4M16 20v-7M22 20H2'), scale: P('M12 3v18') + P('M5 7h14') + P('M5 7 2 14h6zM19 7l-3 7h6z') + P('M8 21h8'), gauge: P('M4 18a8 8 0 1 1 16 0') + P('M12 18l4-6') + '<circle cx="12" cy="18" r="1.2"/>',
  heart: P('M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'), book: P('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z') + P('M4 19V5') + P('M9 7h6'), list: P('M8 6h13M8 12h13M8 18h13') + P('M3 6h.01M3 12h.01M3 18h.01'),
  search: '<circle cx="11" cy="11" r="6"/>' + P('m20 20-4.5-4.5'), menu: P('M4 6h16M4 12h16M4 18h16'), x: P('M6 6l12 12M18 6 6 18'), plus: P('M12 5v14M5 12h14'), trash: P('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'),
  ok: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), warn: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), err: '<circle cx="12" cy="12" r="9"/>' + P('m9 9 6 6M15 9l-6 6'), info: '<circle cx="12" cy="12" r="9"/>' + P('M12 11v6M12 7.5h.01'),
  send: P('M3 11 21 3l-8 18-2-8z'), lock: '<rect x="5" y="11" width="14" height="10" rx="2"/>' + P('M8 11V7a4 4 0 0 1 8 0v4'), mail: '<rect x="3" y="5" width="18" height="14" rx="2"/>' + P('m3 7 9 6 9-6'), cal: '<rect x="3" y="5" width="18" height="16" rx="2"/>' + P('M3 10h18M8 3v4M16 3v4'),
  bell: P('M6 16V11a6 6 0 0 1 12 0v5l2 2H4z') + P('M10 21h4'), help: '<circle cx="12" cy="12" r="9"/>' + P('M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01'), chev: P('m6 9 6 6 6-6'),
  sort: P('m8 9 4-4 4 4M8 15l4 4 4-4'), up: P('m6 15 6-6 6 6'),
  doc: P('M6 3h9l4 4v14H6z') + P('M14 3v5h5') + P('M9 13h7M9 17h5'), flag: P('M5 21V4h11l-2 4 2 4H5'), shield: P('M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z'),
};
const ic = (n, c = '') => `<svg class="ld-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = '<svg class="ld-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity=".16"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="21" cy="14" r="3" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M6 25c1-4 4-6 6-6s5 2 6 6M17 24c.6-2.5 2.2-4 4-4s3.4 1.5 4 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

// ===================================================================== navigation
const NAV = [
  { k: 'home', t: 'Tableau de bord', i: 'home' },
  { sec: 'Équipe', items: [['team', 'Effectif', 'users'], ['skills', 'Compétences', 'grid'], ['training', 'Formation', 'cap'], ['load', 'Charge', 'gauge'], ['leave', 'Congés et absences', 'sun']] },
  { sec: 'Organisation', items: [['oncall', 'Astreintes', 'phone'], ['time', 'Temps et repos', 'clock']] },
  { sec: 'Management', items: [['reviews', 'Entretiens', 'chat'], ['hiring', 'Recrutement', 'badge'], ['situations', 'Situations', 'heart']] },
  { sec: 'Pilotage', items: [['vendor', 'Prestataires', 'hand'], ['report', 'Reporting', 'chart'], ['portfolio', 'Arbitrage', 'scale']] },
  { sec: 'Aide', items: [['ref', 'Référentiel', 'book'], ['journal', 'Journal', 'list']] },
];
const TITLES = { home: 'Tableau de bord', team: 'Effectif', skills: 'Compétences', training: 'Formation', load: 'Charge', leave: 'Congés et absences', oncall: 'Astreintes', time: 'Temps et repos', reviews: 'Entretiens', hiring: 'Recrutement', situations: 'Situations', vendor: 'Prestataires', report: 'Reporting', portfolio: 'Arbitrage', ref: 'Référentiel', journal: 'Journal' };

// ===================================================================== petits composants
const btn = (t, a, o = {}) => `<button type="button" class="ld-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const lk = (t, go) => `<a href="javascript:void 0" class="ld-lk" data-go="${esc(go)}">${t}</a>`;
const pill = (t, k = '') => `<span class="ld-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="ld-ban ${k}" role="${k === 'ko' ? 'alert' : 'note'}">${ic(k === 'ok' ? 'ok' : k === 'ko' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="ld-card ${o.cls || ''}">${t ? `<header class="ld-ch"><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="ld-cb">${body}</div></section>`;
const kpi = (label, val, sub, k = '') => `<div class="ld-kpi ${k}"><small>${esc(label)}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const fld = (label, inner, hint) => `<label class="ld-f"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const opt = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
const av = (L, pid, sm) => { const n = D.who(L, pid); const ini = n.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase(); return `<span class="ld-av ${sm ? 'sm' : ''} h${(n.charCodeAt(0) + n.length) % 6}" aria-hidden="true">${esc(ini)}</span>`; };
const who = (L, pid) => `<span class="ld-who">${av(L, pid, 1)}<span>${esc(D.who(L, pid))}</span></span>`;
const chk = (on, a, x, label, o = {}) => `<label class="ld-chk ${o.cls || ''}"><input type="checkbox" data-c="${a}" data-x="${esc(x)}" ${on ? 'checked' : ''} ${o.dis ? 'disabled' : ''}><span>${label}</span></label>`;
const lvlCell = v => `<span class="ld-lv l${v}" title="${esc(D.LEVELS[v])}">${v}</span>`;
const issues = list => list.length ? `<ul class="ld-iss">${list.map(t => `<li>${ic('warn')}<span>${esc(t)}</span></li>`).join('')}</ul>` : ban('ok', 'Aucune anomalie.');
const tabs = (list, cur) => `<div class="ld-tabs" role="tablist">${list.map(([go, t, n]) => `<button type="button" role="tab" class="${cur === go ? 'on' : ''}" aria-selected="${cur === go}" data-go="${go}">${esc(t)}${n ? `<em>${n}</em>` : ''}</button>`).join('')}</div>`;
const bar = (v, max, k = '') => { const p = Math.max(0, Math.min(100, max ? v / max * 100 : 0)); return `<span class="ld-bar ${k}" role="img" aria-label="${Math.round(p)} %"><i style="width:${p}%"></i></span>`; };
const fmtDate = s => `<span class="ld-d">${esc(DT.fr(s))}</span>`;

// ===================================================================== montage
D.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { f: {}, q: {}, modal: null, toasts: [], nav: null, gq: '', pop: null, sort: {} };
  const root = document.createElement('div'); root.className = 'ld-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  const emit = () => ctx.setUrl && ctx.setUrl('manager.aurora-sport.fr/#' + L.ui.route);
  V.go = r => { ui.modal = null; ui.pop = null; L.ui.route = r; render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.ld-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, okMsg) => { try { const r = D.act(L, op, a); if (okMsg) V.toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'ok'); ctx.changed && ctx.changed(); render(); return r === undefined ? true : r; } catch (e) { if (!e.ld) console.error(e); V.toast(esc(e.message), 'ko'); render(); return undefined; } };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'ko' ? 8000 : 4000); };
  V.F = key => (ui.f[key] = ui.f[key] || {});
  V.fv = (key, f, d) => { const o = ui.f[key]; return o && o[f] !== undefined ? o[f] : d; };
  V.clear = key => { delete ui.f[key]; };
  V.paint = () => render();
  function paintToasts() { const t = root.querySelector('.ld-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="ld-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  function badgeFor(k) {
    let n = 0;
    if (k === 'skills') n = D.spofs(L).filter(s => !L.spof.flagged.includes(s)).length;
    if (k === 'oncall') n = D.quarterIssues(L, 'T1').length + (L.today >= '2027-04-01' ? D.quarterIssues(L, 'T2').length : 0);
    if (k === 'time' && L.today >= '2027-02-01' && L.today < '2027-03-01') n = D.violations(L).filter(v => !v.past || !L.time.acks[v.id]).length;
    if (k === 'leave') n = L.leaves.filter(a => a.state === 'Demandé').length;
    if (k === 'load' && L.today >= '2027-04-12') n = ['ql', 'sb', 'jp'].filter(p => D.load(L, p) > 100).length;
    return n ? `<em class="ld-nb" aria-label="${n} à traiter">${n}</em>` : '';
  }
  function navHTML() {
    const cur = L.ui.route.split('/')[0];
    const item = (k, t, i) => `<button type="button" class="ld-ni ${cur === k ? 'on' : ''}" data-go="${k}" ${cur === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${esc(t)}</span>${badgeFor(k)}</button>`;
    return NAV.map(n => n.sec ? `<div class="ld-nsec"><p>${esc(n.sec)}</p>${n.items.map(([k, t, i]) => item(k, t, i)).join('')}</div>` : item(n.k, n.t, n.i)).join('');
  }
  function topHTML() {
    const res = ui.gq.trim().length >= 2 ? D.search(L, ui.gq) : null;
    return `<header class="ld-top"><button type="button" class="ld-ib ld-burger" data-a="burger" aria-label="Menu">${ic('menu')}</button>
      <div class="ld-brand" data-go="home">${LOGO}<b>Aurora</b><span>Espace manager</span></div><span class="ld-sim" title="Outil simulé dans Uptime : données fictives">Simulation</span>
      <div class="ld-gs">${ic('search')}<input type="search" data-k="__gs" value="${esc(ui.gq)}" placeholder="Rechercher une personne, une semaine, un ticket…" aria-label="Recherche globale" autocomplete="off">
      ${res ? `<div class="ld-gsr" role="listbox">${res.length ? res.map(([k, t, go]) => `<button type="button" role="option" data-go="${esc(go)}"><small>${esc(k)}</small><span>${esc(t)}</span></button>`).join('') : '<p>Aucun résultat.</p>'}</div>` : ''}</div>
      <div class="ld-topr"><span class="ld-date" title="Date simulée">${ic('clock')}<span>${esc(DT.long(L.today))}${L.now && L.now !== '09:00' ? ', ' + esc(HM.fr(L.now)) : ''}</span></span>
      ${popHTML()}</div></header>`;
  }
  // Notifications, aide et menu du compte : petits volets déroulants de la barre du haut (état d'interface seulement).
  function popHTML() {
    const al = D.alerts(L); const n = al.length;
    const bell = `<div class="ld-pop"><button type="button" class="ld-ib ld-tb" data-a="pop" data-x="notif" aria-haspopup="true" aria-expanded="${ui.pop === 'notif'}" title="Notifications" aria-label="Notifications${n ? ` (${n} à traiter)` : ''}">${ic('bell')}${n ? `<em class="ld-dot">${n}</em>` : ''}</button>
      ${ui.pop === 'notif' ? `<div class="ld-menu ld-notif" role="menu"><header><b>Notifications</b><small>${n ? `${n} à traiter` : 'Tout est traité'}</small></header>${n ? al.map(a => `<button type="button" role="menuitem" class="${a.lvl}" data-go="${esc(a.go)}">${ic(a.lvl === 'ko' ? 'err' : a.lvl === 'warn' ? 'warn' : 'info')}<span>${esc(a.t)}</span></button>`).join('') : '<p>Aucune notification.</p>'}<footer>${lk('Voir le tableau de bord', 'home')}</footer></div>` : ''}</div>`;
    const help = `<button type="button" class="ld-ib ld-tb" data-go="ref" title="Aide : référentiel" aria-label="Aide : référentiel">${ic('help')}</button>`;
    const me = `<div class="ld-pop"><button type="button" class="ld-me" data-a="pop" data-x="me" aria-haspopup="true" aria-expanded="${ui.pop === 'me'}"><span class="ld-av h3" aria-hidden="true">RI</span><span class="ld-mel"><b>Responsable infrastructure</b><small>DSI · Aurora</small></span>${ic('chev')}</button>
      ${ui.pop === 'me' ? `<div class="ld-menu ld-acct" role="menu"><header><span class="ld-av h3" aria-hidden="true">RI</span><div><b>Responsable infrastructure</b><small>Manager · équipe infrastructure (7 personnes)</small></div></header><button type="button" role="menuitem" data-go="team">${ic('users')}<span>Mon équipe</span></button><button type="button" role="menuitem" data-go="journal">${ic('list')}<span>Journal des actions</span></button><button type="button" role="menuitem" data-go="ref">${ic('book')}<span>Référentiel et aide</span></button><footer><small>Session de simulation : aucune donnée réelle.</small></footer></div>` : ''}</div>`;
    return bell + help + me;
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae) && ae.dataset && ae.dataset.k) { fsel = `[data-k="${ae.dataset.k}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } }
    const sc = (root.querySelector('.ld-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 860; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 540);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { page = PAGE(V); } catch (e) { console.error(e); page = `<div class="ld-pg">${ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message))}</div>`; }
    root.innerHTML = `${topHTML()}<div class="ld-body ${navOpen ? '' : 'navc'}"><nav class="ld-nav" aria-label="Navigation">${navHTML()}</nav>${narrow && navOpen ? '<div class="ld-scrim" data-a="burger"></div>' : ''}<main class="ld-main">${page}</main></div>${ui.modal ? modalHTML(V) : ''}<div class="ld-toasts" aria-live="polite"></div>`;
    paintToasts(); applySort(); const m = root.querySelector('.ld-main'); if (m) m.scrollTop = sc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
    if (ui.modal) { const d = root.querySelector('.ld-modal [data-autofocus], .ld-modal button'); if (d && !root.querySelector('.ld-modal').contains(document.activeElement)) d.focus(); }
  }
  root.addEventListener('click', e => {
    const th = e.target.closest('table[data-st] thead th[data-si]');
    if (th && root.contains(th)) { const st = th.closest('table').dataset.st, i = +th.dataset.si, o = ui.sort[st]; ui.sort[st] = { i, d: o && o.i === i ? -o.d : 1 }; applySort(); return; }
    const g = e.target.closest('[data-go]'); const a = e.target.closest('[data-a]');
    if (ui.pop && !e.target.closest('.ld-pop')) { ui.pop = null; if (!a && !g) { render(); return; } }
    if (a && root.contains(a) && !a.disabled && a.tagName !== 'SELECT' && a.type !== 'checkbox' && a.type !== 'radio') { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (g && root.contains(g)) { e.preventDefault(); ui.gq = ''; if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (!t.dataset.k) return; store(t); if (t.dataset.k === '__gs' || t.dataset.rr != null) render(); });
  root.addEventListener('change', e => {
    const t = e.target; if (t.dataset.k) { store(t); if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio' || t.dataset.rr != null) render(); }
    if (t.dataset.c) { const f = CH[t.dataset.c]; if (f) f(V, t.dataset.x, t); }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.modal) { ui.modal = null; render(); } else if (ui.pop) { const k = ui.pop; ui.pop = null; render(); const b = root.querySelector(`[data-a="pop"][data-x="${k}"]`); if (b) b.focus(); } else if (ui.gq) { ui.gq = ''; render(); } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.si != null) { e.preventDefault(); e.target.click(); const st = e.target.closest('table').dataset.st, i = e.target.dataset.si; const h = root.querySelector(`table[data-st="${st}"] th[data-si="${i}"]`); if (h) h.focus(); }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.k === '__gs') { const b = root.querySelector('.ld-gsr [data-go]'); if (b) b.click(); }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) { const b = root.querySelector(`[data-a="${e.target.dataset.enter}"]`); if (b) { e.preventDefault(); b.click(); } }
  });
  // Tri des tableaux marqués data-st : en-têtes cliquables, ordre gardé dans ui.sort (interface seulement, rien dans L).
  function applySort() {
    root.querySelectorAll('table[data-st]').forEach(t => {
      const ths = t.querySelectorAll('thead th'); const s = ui.sort[t.dataset.st];
      ths.forEach((h, i) => { if (!h.textContent.trim() || h.classList.contains('ns')) return; h.dataset.si = i; h.tabIndex = 0; h.classList.add('ld-so'); h.setAttribute('aria-sort', s && s.i === i ? (s.d > 0 ? 'ascending' : 'descending') : 'none'); if (!h.querySelector('.ld-sa')) h.insertAdjacentHTML('beforeend', `<span class="ld-sa" aria-hidden="true">${ic(s && s.i === i ? 'up' : 'sort')}</span>`); });
      if (!s) return; const tb = t.tBodies[0]; if (!tb) return;
      const rows = [...tb.rows].filter(r => r.cells.length > s.i);
      rows.map((r, k) => [sortKey(cellText(r.cells[s.i])), k, r]).sort((x, y) => cmp(x[0], y[0]) * s.d || x[1] - y[1]).forEach(x => tb.appendChild(x[2]));
    });
  }
  function store(t) {
    const k = t.dataset.k; if (k === '__gs') { ui.gq = t.value; return; }
    const [form, f] = k.split('|'); if (!f) { ui.q[k] = t.type === 'checkbox' ? t.checked : t.value; return; }
    const o = V.F(form); if (t.type === 'checkbox') o[f] = t.checked; else o[f] = t.value;
  }
  let ro = null; try { ro = new ResizeObserver(() => { const w = root.clientWidth; if ((w < 860) !== root.classList.contains('narrow')) render(); }); ro.observe(root); } catch (e) { /* navigateur sans ResizeObserver */ }
  render(); emit();
  return { go: r => { L.ui.route = r; ui.modal = null; render(); emit(); }, destroy() { try { ro && ro.disconnect(); } catch (e) { /* rien */ } }, V };
};

// ---------------------------------------------------------------- clés de tri : dates JJ/MM/AAAA, durées « 1 h 30 », nombres « 6 200 € », sinon texte
function sortKey(txt) {
  const t = String(txt || '').replace(/\s+/g, ' ').trim(); let m;
  if ((m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t))) return [0, +(m[3] + m[2] + m[1])];
  if ((m = /^(?:[a-zé]{3}\. )?(\d{1,2})\/(\d{2})$/.exec(t))) return [0, +m[2] * 100 + +m[1]];
  if ((m = /^(\d+) h(?: (\d{2}))?\b/.exec(t))) return [0, +m[1] * 60 + (+m[2] || 0)];
  if ((m = /^(\d+) min\b/.exec(t))) return [0, +m[1]];
  const n = parseNum(t.replace(/[^\d,\s −-]/g, '').trim()); if (/^[−-]?\d[\d\s ]*(,\d+)?\s*(€|%|j|jours?)?$/.test(t) && !isNaN(n)) return [0, n];
  return [t === '—' || t === '' ? 2 : 1, norm(t)];
}
const cellText = c => { const f = c.querySelector('select, input:not([type=checkbox]):not([type=radio])'); return f ? (f.tagName === 'SELECT' ? (f.selectedOptions[0] || {}).textContent || '' : f.value) : c.textContent; };
const cmp = (a, b) => a[0] !== b[0] ? a[0] - b[0] : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;

// ===================================================================== routeur
function PAGE(V) {
  const p = V.L.ui.route.split('/'); const f = PAGES[p[0]] || PAGES.home;
  const body = f(V, p[1], p[2]); const on = /<button type="button" role="tab" class="on"[^>]*>([^<]+)/.exec(body);
  return `<div class="ld-pg">${crumbs(V, p, on && on[1])}${body}</div>`;
}
const unesc = h => String(h).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function crumbs(V, p, tabLabel) {
  if (p[0] === 'home' || !TITLES[p[0]]) return '';
  const sub = p[1] ? (D.person(V.L, p[1]) ? D.who(V.L, p[1]) : tabLabel ? unesc(tabLabel) : p[1]) : '';
  return `<nav class="ld-crumbs" aria-label="Fil d'Ariane">${lk('Accueil', 'home')}<span>›</span>${p[1] ? lk(TITLES[p[0]], p[0]) : `<b>${esc(TITLES[p[0]])}</b>`}${p[1] ? `<span>›</span><b>${esc(sub)}</b>` : ''}</nav>`;
}
const h1 = (t, sub, right = '') => `<div class="ld-h1"><div><h1>${esc(t)}</h1>${sub ? `<p class="ld-sub">${sub}</p>` : ''}</div>${right ? `<div class="ld-h1r">${right}</div>` : ''}</div>`;
const PAGES = {};

// ===================================================================== tableau de bord
PAGES.home = (V) => {
  const L = V.L; const al = D.alerts(L); const staff = D.staff(L);
  const cur = L.oncall.weeks.find(w => w.from <= L.today && D.weekEnd(w) >= L.today); const next = L.oncall.weeks.find(w => w.from > L.today);
  const sp = D.spofs(L); const abs = staff.filter(p => D.absentOn(L, p.id, L.today));
  return `${h1('Tableau de bord', `${esc(DT.long(L.today))} · équipe infrastructure d'Aurora · ${staff.length} personnes, dont un alternant`)}
  <div class="ld-kpis">
    ${kpi('Effectif présent aujourd\'hui', `${staff.length - abs.length} / ${staff.length}`, abs.length ? 'absent(e)s : ' + abs.map(p => esc(p.name.split(' ')[0])).join(', ') : 'tout le monde est là', abs.length ? 'w' : 'o')}
    ${kpi('Dépendances humaines', String(sp.length), `${sp.filter(k => D.covered(L, k)).length} avec relève planifiée`, sp.length && sp.some(k => !D.covered(L, k)) ? 'k' : 'o')}
    ${kpi('Astreinte en cours', cur && cur.pid ? esc(D.who(L, cur.pid)) : '—', cur ? `${cur.w}, du ${DT.fr(cur.from)} au ${DT.fr(D.weekEnd(cur))}` : (next ? `prochaine : ${next.w} (${DT.fr(next.from)})` : ''), 'a')}
    ${kpi('Plan de formation', eur(D.trainCost(L)), `${L.training.items.length} inscription(s) · enveloppe ${eur(D.TRAIN_BUDGET)}`, D.trainCost(L) > D.TRAIN_BUDGET ? 'k' : 'b')}
  </div>
  <div class="ld-g2">
    ${card('À traiter', al.length ? `<ul class="ld-al">${al.map(a => `<li class="${a.lvl}">${ic(a.lvl === 'ko' ? 'err' : a.lvl === 'warn' ? 'warn' : 'info')}<span>${esc(a.t)}</span>${lk('Ouvrir', a.go)}</li>`).join('')}</ul>` : ban('ok', 'Rien d\'urgent. Profites-en pour un point individuel.'))}
    ${card('L\'équipe en un coup d\'œil', `<ul class="ld-people">${staff.map(p => `<li>${av(L, p.id)}<div><b>${lk(esc(p.name), 'team/' + p.id)}</b><small>${esc(p.role)}</small></div>${D.absentOn(L, p.id, L.today) ? pill('Absent(e)', 'warn') : p.status === 'app' ? pill('Alternant', 'info') : ''}${p.status !== 'app' && L.today >= '2027-04-12' && ['ql', 'sb', 'jp', 'nr'].includes(p.id) && !D.absentOn(L, p.id, L.today) ? `<span class="ld-ld">${bar(D.load(L, p.id), 100, D.load(L, p.id) > 100 ? 'ko' : '')}<small>${D.load(L, p.id)} %</small></span>` : ''}</li>`).join('')}</ul>`)}
  </div>
  <div class="ld-g2">
    ${card('Prochaines échéances', `<ul class="ld-tl">${timeline(L).map(([d, t, go]) => `<li><span>${fmtDate(d)}</span><span>${esc(t)}</span>${go ? lk('Voir', go) : ''}</li>`).join('')}</ul>`)}
    ${card('Rappels du référentiel', `<ul class="ld-rules"><li><b>11 h</b> de repos consécutives avant chaque prise de poste, même après une intervention d'astreinte.</li><li><b>15 jours</b> de prévenance pour la programmation individuelle d'astreinte.</li><li><b>Une semaine sur deux</b> au plus d'astreinte (accord d'Aurora), deux par trimestre.</li><li><b>Tous les 4 ans</b> : entretien de parcours professionnel.</li></ul>${lk('Tout le référentiel', 'ref')}`)}
  </div>`;
};
function timeline(L) {
  const t = [['2027-01-11', 'Début de la rotation d\'astreinte du T1 (S2)', 'oncall'], ['2027-02-28', 'Fin de la campagne d\'entretiens annuels', 'reviews'], ['2027-04-04', 'Date limite de notification des pénalités Ondalis de février', 'vendor/pen'], ['2027-04-06', 'Comité de direction : bilan du T1', 'report'], ['2027-05-03', 'Arrivée de la nouvelle recrue (si retenue)', 'hiring/onb'], ['2027-06-30', 'Échéance des relèves de compétences critiques', 'skills']];
  L.training.items.forEach(i => t.push([i.date, `Formation de ${D.who(L, i.pid)} : ${D.training(i.tid).t.split(' :')[0]}`, 'training']));
  return t.filter(x => x[0] >= L.today).sort((a, b) => a[0] < b[0] ? -1 : 1).slice(0, 7);
}

// ===================================================================== effectif
PAGES.team = (V, pid) => {
  const L = V.L; if (pid && D.person(L, pid)) return personPage(V, pid);
  const list = L.people.filter(p => p.team || p.status === 'ext');
  const f = (V.ui.q.tf || ''); const rows = list.filter(p => !f || norm(p.name + ' ' + p.role).includes(norm(f)));
  return `${h1('Effectif', 'Équipe infrastructure et intervenants réguliers. Cliquer sur un nom ouvre la fiche.')}
  ${card('', `<div class="ld-tools"><input type="search" data-k="tf" data-rr value="${esc(f)}" placeholder="Filtrer par nom ou poste" aria-label="Filtrer"><span class="ld-cnt">${rows.length === list.length ? `${list.length} personnes` : `${rows.length} sur ${list.length}`}</span></div>
  <div class="ld-tw"><table class="ld-t" data-st="team"><thead><tr><th scope="col">Personne</th><th scope="col">Poste</th><th scope="col">Statut</th><th scope="col">Entrée</th><th scope="col">Astreinte</th><th scope="col">Parcours pro.</th></tr></thead><tbody>
  ${rows.map(p => { const due = D.proDue(p); const late = p.status !== 'ext' && p.status !== 'app' && due < L.today && !(L.reviews.pro[p.id] && L.reviews.pro[p.id].state === 'Réalisé');
    return `<tr class="${p.status === 'ext' ? 'ext' : ''}"><td><span class="ld-who">${av(L, p.id, 1)}${lk(esc(p.name), 'team/' + p.id)}</span></td><td>${esc(p.role)}</td><td><small>${esc(D.STATUS[p.status])}</small></td><td>${fmtDate(p.since)}</td><td>${p.oncall ? pill('Habilité(e)', 'ok') : pill('Non', '')}</td><td>${p.status === 'ext' || p.status === 'app' ? '—' : late ? pill('En retard · ' + DT.fr(due), 'ko') : fmtDate(due)}</td></tr>`; }).join('')}
  ${rows.length ? '' : `<tr><td colspan="6" class="ld-empty">Aucune personne ne correspond à « ${esc(f)} ».</td></tr>`}</tbody></table></div>`)}
  ${ban('info', 'Bastien Guérin apparaît ici parce que l\'annuaire l\'a importé dans l\'équipe : il est salarié d\'Ondalis. Voir <b>Prestataires › Présence sur site</b>.')}`;
};
function personPage(V, pid) {
  const L = V.L; const p = D.person(L, pid); const rv = L.reviews.annual[pid];
  const notes = D.ONE2ONE.filter(n => n[0] === pid && n[1] <= L.today);
  const lv = L.leaves.filter(a => a.pid === pid);
  const tr = L.training.items.filter(i => i.pid === pid);
  const wk = L.oncall.weeks.filter(w => w.pid === pid);
  return `${h1(p.name, `${esc(p.role)} · ${esc(D.STATUS[p.status])}`, av(L, pid))}
  <div class="ld-g2">
    ${card('Fiche de poste', `<ul class="ld-dots">${(D.JOBS[pid] || []).map(m => `<li>${esc(m)}</li>`).join('')}</ul><dl class="ld-dl"><dt>Entrée</dt><dd>${esc(DT.long(p.since))}</dd><dt>Astreinte</dt><dd>${p.oncall ? 'habilité(e)' : 'non'}</dd>${p.account ? `<dt>Compte</dt><dd><code>${esc(p.account)}</code></dd>` : ''}${p.status !== 'ext' && p.status !== 'app' ? `<dt>Parcours professionnel</dt><dd>dernier : ${p.lastPro ? esc(DT.fr(p.lastPro)) : '—'} · prochain : ${esc(DT.fr(D.proDue(p)))}</dd>` : ''}</dl>`)}
    ${card('Compétences', p.status === 'ext' ? '<p>Évaluées par Ondalis, son employeur.</p>' : `<ul class="ld-skl">${D.SKILLS.map(k => `<li>${lvlCell(D.lvl(L, pid, k.id))}<span>${esc(k.t)}</span>${k.crit ? pill('critique', 'info') : ''}</li>`).join('')}</ul>`)}
  </div>
  <div class="ld-g2">
    ${card('Absences et astreintes', `${lv.length ? `<ul class="ld-tl">${lv.map(a => `<li><span>${fmtDate(a.from)} → ${fmtDate(a.to)}</span><span>${esc(a.type)}</span>${pill(a.state, a.state === 'Validé' ? 'ok' : a.state === 'Refusé' ? 'ko' : 'warn')}</li>`).join('')}</ul>` : '<p>Aucune absence enregistrée.</p>'}${wk.length ? `<p class="ld-muted">Astreinte : ${wk.map(w => `${w.w} (${DT.fr(w.from)})`).join(', ')}</p>` : ''}`)}
    ${card('Formation et entretiens', `${tr.length ? `<ul class="ld-tl">${tr.map(i => `<li><span>${fmtDate(i.date)}</span><span>${esc(D.training(i.tid).t.split(' :')[0])}</span>${i.done ? pill('Terminée', 'ok') : pill('Planifiée', 'info')}</li>`).join('')}</ul>` : '<p>Aucune formation planifiée.</p>'}${rv ? `<p>Entretien annuel 2027 : ${pill(rv.state, rv.state === 'Signé' ? 'ok' : 'warn')} ${lk('Ouvrir', 'reviews/annual')}</p>` : ''}`)}
  </div>
  ${card('Points individuels (1:1)', notes.length ? `<ul class="ld-notes">${notes.map(n => `<li><span>${fmtDate(n[1])}</span><p>${esc(n[2])}</p></li>`).join('')}</ul>` : '<p>Aucune note de point individuel à cette date. Un 1:1 régulier (toutes les deux à quatre semaines, 30 minutes, l\'ordre du jour appartient au collaborateur) se prépare et se note ici.</p>')}`;
}

// ===================================================================== compétences
PAGES.skills = (V) => {
  const L = V.L; const ppl = D.staff(L).filter(p => p.team);
  const head = `<tr><th scope="col">Compétence</th>${ppl.map(p => `<th scope="col" class="ld-vh" title="${esc(p.name)}"><span>${esc(p.name.split(' ')[0])}</span></th>`).join('')}<th scope="col">Autonomes</th><th scope="col">Projeté au 30/06</th><th scope="col">Registre</th></tr>`;
  const rows = D.SKILLS.map(k => {
    const h = D.holders(L, k.id).length, ph = D.projHolders(L, k.id).length; const sp = D.isSpof(L, k.id); const fl = L.spof.flagged.includes(k.id);
    return `<tr class="${sp ? 'spof' : ''}"><th scope="row">${esc(k.t)} ${k.crit ? pill('critique', 'info') : ''}</th>${ppl.map(p => `<td class="ld-c">${lvlCell(D.lvl(L, p.id, k.id))}${D.projLvl(L, p.id, k.id) > D.lvl(L, p.id, k.id) ? '<sup title="Formation planifiée">↑</sup>' : ''}</td>`).join('')}
      <td class="ld-c"><b class="${k.crit && h < 2 ? 'ld-ko' : ''}">${h}</b></td><td class="ld-c"><b class="${k.crit && ph < 2 ? 'ld-ko' : 'ld-okk'}">${ph}</b></td>
      <td>${chk(fl, 'spof', k.id, fl ? 'Inscrite' : 'Inscrire', { dis: !k.crit })}${fl ? `<select data-c="mitig" data-x="${k.id}" aria-label="Mesure transitoire pour ${esc(k.t)}">${opt(D.MITIG.map(m => [m[0], m[1]]), L.spof.mitig[k.id], 'Mesure transitoire…')}</select>` : ''}</td></tr>`;
  }).join('');
  return `${h1('Compétences', 'Évaluations validées en entretien en novembre 2026. Niveaux : 0 aucune · 1 notions · 2 autonome · 3 référent.')}
  ${ban('info', 'Une compétence <b>critique</b> doit être tenue en autonomie (niveau 2 ou 3) par <b>au moins deux salariés permanents</b>. Sinon, c\'est une dépendance humaine : un arrêt, un départ ou de simples congés suffisent à bloquer un service vital. L\'alternant ne compte pas : il ne peut pas être le seul recours.')}
  ${card('Matrice de compétences', `<div class="ld-tw"><table class="ld-t ld-mx"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
    <p class="ld-muted">« Projeté » tient compte des formations planifiées avant le ${DT.fr(D.TRAIN_DEADLINE)} dont le prérequis est atteint. ${lk('Ouvrir le plan de formation', 'training')}</p>`)}
  ${card('Registre des dépendances humaines', L.spof.flagged.length ? `<div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Compétence</th><th scope="col">Référent(s)</th><th scope="col">Mesure transitoire</th><th scope="col">Relève</th></tr></thead><tbody>${L.spof.flagged.map(k => { const s = D.skill(k); const m = L.spof.mitig[k]; return `<tr><td>${esc(s.t)}</td><td>${D.holders(L, k).map(p => who(L, p)).join(' ') || '—'}</td><td>${m ? (D.mitigOk(k, m) ? pill('Adaptée', 'ok') : pill('Inadaptée', 'ko')) + ' ' + esc(D.MITIG.find(x => x[0] === m)[1]) : pill('À définir', 'warn')}</td><td>${D.covered(L, k) || D.holders(L, k).length >= 2 ? pill('Planifiée', 'ok') : pill('Aucune', 'ko')}</td></tr>`; }).join('')}</tbody></table></div>` : '<p>Registre vide. Coche « Inscrire » sur les lignes concernées.</p>')}`;
};

// ===================================================================== formation
PAGES.training = (V) => {
  const L = V.L; const f = V.ui.f.tr || {}; const t = f.tid ? D.training(f.tid) : null; const cost = D.trainCost(L); const sent = !!L.training.sent;
  const elig = D.staff(L).filter(p => p.team);
  return `${h1('Formation', `Plan de développement des compétences 2027 · enveloppe ${eur(D.TRAIN_BUDGET)} HT (ligne B20 du budget)`, sent ? pill('Transmis à RH le ' + DT.fr(L.training.sent.date), 'ok') : btn('Transmettre à RH', 'trsend', { pri: true, i: 'send' }))}
  <div class="ld-kpis">${kpi('Engagé', eur(cost), bar(cost, D.TRAIN_BUDGET, cost > D.TRAIN_BUDGET ? 'ko' : ''), cost > D.TRAIN_BUDGET ? 'k' : 'a')}${kpi('Reste', eur(D.TRAIN_BUDGET - cost), '', 'b')}${kpi('Relèves critiques couvertes', `${D.spofs(L).filter(k => D.covered(L, k)).length} / ${D.spofs(L).length}`, 'au 30 juin 2027', 'c')}</div>
  ${sent ? '' : card('Nouvelle inscription', `<div class="ld-form">
    ${fld('Formation', `<select data-k="tr|tid" data-rr>${opt(D.TRAININGS.map(x => [x.id, x.t.split(' :')[0] + (x.cost ? ' · ' + eur(x.cost) : ' · interne')]), f.tid, 'Choisir…')}</select>`)}
    ${fld('Participant', `<select data-k="tr|pid" data-rr>${opt(elig.map(p => [p.id, p.name + (t && t.skill ? ` (niveau ${D.lvl(L, p.id, t.skill)})` : '')]), f.pid, 'Choisir…')}</select>`, t && t.skill ? `Prérequis : niveau ${t.req} sur « ${esc(D.skill(t.skill).t)} »` : '')}
    ${t && t.sessions.length ? fld('Session', `<select data-k="tr|date">${opt(t.sessions.map(d => [d, DT.long(d)]), f.date, 'Choisir…')}</select>`, `${t.days} jour(s), ${esc(t.kind.toLowerCase())}`) : fld('Date de début', `<input type="date" data-k="tr|date" value="${esc(f.date || '')}">`, 'Formation interne : un jour ouvré, au moins une semaine à l\'avance')}
    <div class="ld-fa">${btn('Inscrire', 'tradd', { pri: true, i: 'plus' })}</div></div>${t ? `<p class="ld-muted">${esc(t.t)}</p>` : ''}`)}
  ${card('Plan 2027', L.training.items.length ? `<div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Participant</th><th scope="col">Formation</th><th scope="col">Dates</th><th scope="col">Compétence</th><th scope="col">Coût HT</th><th scope="col"><span class="ld-sr">Actions</span></th></tr></thead><tbody>
    ${L.training.items.map(i => { const x = D.training(i.tid); return `<tr><td>${who(L, i.pid)}</td><td>${esc(x.t.split(' :')[0])}</td><td>${fmtDate(i.date)} → ${fmtDate(D.trainEnd(i))}</td><td>${x.skill ? esc(D.skill(x.skill).t) + ` ${lvlCell(D.lvl(L, i.pid, x.skill))} → ${lvlCell(x.to)}` : '—'}</td><td class="ld-n">${eur(x.cost)}</td><td>${i.done ? pill('Terminée', 'ok') : sent ? pill('Planifiée', 'info') : btn('', 'trdel', { x: i.id, i: 'trash', title: 'Retirer' })}</td></tr>`; }).join('')}
    </tbody><tfoot><tr><th colspan="4" scope="row">Total</th><td class="ld-n"><b>${eur(cost)}</b></td><td></td></tr></tfoot></table></div>` : '<p>Aucune inscription.</p>')}
  ${card('Catalogue et sessions', `<div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Formation</th><th scope="col">Type</th><th scope="col">Durée</th><th scope="col">Sessions</th><th scope="col">Coût HT</th></tr></thead><tbody>${D.TRAININGS.map(x => `<tr><td>${esc(x.t)}</td><td>${esc(x.kind)}</td><td>${x.days} j</td><td>${x.sessions.length ? x.sessions.map(d => DT.fr(d)).join(', ') : 'à la demande'}</td><td class="ld-n">${x.cost ? eur(x.cost) : 'interne'}</td></tr>`).join('')}</tbody></table></div>
    <p class="ld-muted">Le plan de développement des compétences est arrêté par l'employeur après consultation du CSE ; RH l'intègre et le finance. Une formation obligatoire pour tenir le poste se suit sur le temps de travail.</p>`)}`;
};

// ===================================================================== charge (avril)
PAGES.load = (V) => {
  const L = V.L; const ppl = ['ql', 'sb', 'nr', 'jp'];
  if (L.today < '2027-04-01') return `${h1('Charge', 'Répartition du temps de l\'équipe entre exploitation et projets.')}${ban('info', 'La répartition du deuxième trimestre sera ouverte début avril, une fois le portefeuille de projets connu.')}${loadTable(V, ppl, true)}`;
  return `${h1('Charge', 'Répartition du temps en avril 2027 (en % d\'un temps plein). Les projets non retenus dans l\'arbitrage ne comptent pas.')}
  ${ban('info', 'Au-delà de 100 %, la charge déborde sur les soirées, puis sur la santé. Un absent ne porte rien. Les sauvegardes ne se confient qu\'à une personne autonome sur la compétence.')}
  ${loadTable(V, ppl, false)}
  ${card('Activités d\'exploitation', `<ul class="ld-tl">${D.ACTS.filter(a => a[2] === 'run').map(a => { const o = D.actOwners(L, a[0]); return `<li><span>${esc(a[1])}</span><span>${o.length ? o.map(p => who(L, p)).join(' ') : pill('Sans titulaire présent', 'ko')}</span></li>`; }).join('')}</ul>`)}`;
};
function loadTable(V, ppl, ro) {
  const L = V.L;
  return card('Allocations', `<div class="ld-tw"><table class="ld-t ld-load"><thead><tr><th scope="col">Activité</th>${ppl.map(p => `<th scope="col">${esc(D.first(L, p))}${D.absentOn(L, p, L.today) ? ' ' + pill('absente', 'warn') : ''}</th>`).join('')}</tr></thead><tbody>
  ${D.ACTS.map(a => `<tr class="${D.actActive(L, a[0]) ? '' : 'off'}"><th scope="row">${esc(a[1])}${a[2] !== 'run' ? ` <small>${esc(L.pf[a[2]] || '')}</small>` : ''}</th>${ppl.map(p => { const v = (L.alloc[p] || {})[a[0]] || 0; return `<td>${ro || D.absentOn(L, p, L.today) ? (v ? v + ' %' : '·') : `<input type="number" min="0" max="100" step="5" class="ld-pct" value="${v}" data-c="alloc" data-x="${p}:${a[0]}" aria-label="${esc(D.first(L, p))}, ${esc(a[1])}">`}</td>`; }).join('')}</tr>`).join('')}
  </tbody><tfoot><tr><th scope="row">Total</th>${ppl.map(p => { const t = D.load(L, p); return `<td><b class="${t > 100 ? 'ld-ko' : ''}">${t} %</b>${bar(t, 100, t > 100 ? 'ko' : '')}</td>`; }).join('')}</tr></tfoot></table></div>`);
}

// ===================================================================== congés
PAGES.leave = (V) => {
  const L = V.L; const from = DT.monday(L.today), days = DT.range(from, DT.add(from, 41)); const ppl = D.staff(L).filter(p => p.team);
  const req = L.leaves.filter(a => a.state === 'Demandé');
  const cell = (p, d) => { const a = L.leaves.find(x => x.pid === p.id && d >= x.from && d <= x.to && x.state !== 'Refusé'); const oc = L.oncall.weeks.find(w => w.pid === p.id && d >= w.from && d <= D.weekEnd(w)); return `<td class="${DT.workday(d) ? '' : 'we'} ${a ? (a.type === 'Arrêt de travail' ? 'sick' : a.state === 'Demandé' ? 'req' : 'cp') : ''} ${oc ? 'oc' : ''} ${d === L.today ? 'td' : ''}" title="${esc(DT.long(d))}${a ? ' · ' + esc(a.type) + ' (' + esc(a.state) + ')' : ''}${oc ? ' · astreinte' : ''}"></td>`; };
  return `${h1('Congés et absences', 'Six semaines à partir de cette semaine. Les week-ends sont grisés, l\'astreinte est soulignée.')}
  ${req.length ? card('Demandes à traiter', req.map(a => { const f = V.ui.f['lv.' + a.id] || {}; const sd = ['lm', 'hb'].includes(a.pid);
    return `<div class="ld-req"><div>${who(L, a.pid)} <b>${esc(a.type)}</b> du ${fmtDate(a.from)} au ${fmtDate(a.to)}${sd ? `<p class="ld-muted">Service Desk : ${['lm', 'hb'].filter(p => p !== a.pid).map(p => `${esc(D.first(L, p))} ${L.leaves.some(x => x.pid === p && x.id !== a.id && x.state !== 'Refusé' && DT.overlap(x.from, x.to, a.from, a.to)) ? 'a aussi demandé ou posé cette période' : 'présent(e)'}`).join('')}</p>` : ''}</div>
    <div class="ld-form">${fld('Motif en cas de refus', `<input type="text" data-k="lv.${a.id}|motif" value="${esc(f.motif || '')}" placeholder="Nécessités du service…">`)}${fld('Autre période proposée (début)', `<input type="date" data-k="lv.${a.id}|alt" value="${esc(f.alt || '')}">`)}
    <div class="ld-fa">${btn('Valider', 'lvok', { x: a.id, pri: true })}${btn('Refuser', 'lvko', { x: a.id })}</div></div></div>`; }).join('')) : ''}
  ${card('Calendrier', `<div class="ld-tw"><table class="ld-cal"><thead><tr><th scope="col">Personne</th>${days.map(d => `<th scope="col" class="${DT.workday(d) ? '' : 'we'}" title="${esc(DT.long(d))}">${+d.slice(8)}</th>`).join('')}</tr></thead><tbody>${ppl.map(p => `<tr><th scope="row">${esc(p.name.split(' ')[0])}</th>${days.map(d => cell(p, d)).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="ld-leg"><span><i class="cp"></i>Congés validés</span><span><i class="req"></i>Demande en attente</span><span><i class="sick"></i>Arrêt de travail</span><span><i class="oc"></i>Astreinte</span></div>`)}
  ${card('Toutes les absences', `<div class="ld-tw"><table class="ld-t" data-st="abs"><thead><tr><th scope="col">Personne</th><th scope="col">Type</th><th scope="col">Du</th><th scope="col">Au</th><th scope="col">État</th></tr></thead><tbody>${L.leaves.map(a => `<tr><td>${who(L, a.pid)}</td><td>${esc(a.type)}</td><td>${fmtDate(a.from)}</td><td>${fmtDate(a.to)}</td><td>${pill(a.state, a.state === 'Validé' ? 'ok' : a.state === 'Refusé' ? 'ko' : 'warn')}${a.motif ? `<small class="ld-muted"> ${esc(a.motif)} Proposé : ${esc(DT.fr(a.alt))}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`)}`;
};

// ===================================================================== astreintes
PAGES.oncall = (V, sub) => {
  const L = V.L; const tab = sub || (L.today >= '2027-04-01' ? 'T2' : 'T1');
  const t = tabs([['oncall/T1', 'Planning T1', D.quarterIssues(L, 'T1').length], ['oncall/T2', 'Planning T2', L.today >= '2027-04-01' ? D.quarterIssues(L, 'T2').length : 0], ['oncall/esc', 'Escalade', D.escIssues(L).length], ['oncall/comp', 'Compensation', D.compIssues(L).length], ['oncall/rules', 'Règles']], 'oncall/' + tab);
  let body = '';
  if (tab === 'T1' || tab === 'T2') body = planning(V, tab);
  else if (tab === 'esc') body = escalation(V);
  else if (tab === 'comp') body = compensation(V);
  else body = card('Accord d\'astreinte d\'Aurora (2024) et Code du travail', `<ol class="ld-ol">
    <li><b>Périmètre</b> : astreinte d'infrastructure, du lundi 8 h au lundi suivant 8 h, en dehors de la plage ouvrée (8 h – 18 h en semaine), soit ${D.ONCALL_HOURS} heures par semaine complète.</li>
    <li><b>Habilitation</b> : salariés permanents ayant suivi la formation interne d'astreinte (bastion, supervision, procédures). Les apprentis n'en font pas partie. Un prestataire n'entre jamais dans une organisation interne : il intervient au titre de son contrat.</li>
    <li><b>Rythme</b> : jamais deux semaines consécutives, deux semaines au plus par trimestre et par personne.</li>
    <li><b>Prévenance</b> : programmation individuelle communiquée quinze jours avant, sauf circonstances exceptionnelles et au moins un jour franc avant (art. L. 3121-12).</li>
    <li><b>Contrepartie</b> : 180 € brut par semaine complète ; les interventions, trajets compris, sont du temps de travail effectif payé ou récupéré en plus (art. L. 3121-9).</li>
    <li><b>Repos</b> : hors intervention, l'astreinte compte dans le repos ; après une intervention qui interrompt le repos, 11 heures consécutives avant la reprise (art. L. 3121-10, L. 3131-1).</li>
    <li><b>Récapitulatif</b> : remis en fin de mois à chaque salarié concerné (art. R. 3121-2).</li></ol>`);
  return `${h1('Astreintes', 'Rotation d\'astreinte d\'infrastructure (téléphone, accès bastion, véhicule de service).')}${t}${body}`;
};
function planning(V, q) {
  const L = V.L; const ws = L.oncall.weeks.filter(w => w.q === q); const pub = L.oncall.pub[q];
  const cand = L.people.filter(p => p.team || p.status === 'ext');
  const cnt = {}; ws.forEach(w => { if (w.pid) cnt[w.pid] = (cnt[w.pid] || 0) + 1; });
  const first = ws.map(w => w.from).sort()[0]; const days = DT.diff(L.today, first);
  return `<div class="ld-g2 wide">${card(`Planning ${q} ${pub ? pill('Publié le ' + DT.fr(pub), 'ok') : pill('Brouillon', 'warn')}`, `<div class="ld-tw"><table class="ld-t ld-oc"><thead><tr><th scope="col">Semaine</th><th scope="col">Du lundi 8 h</th><th scope="col">Au lundi 8 h</th><th scope="col">Personne d'astreinte</th><th scope="col">Contrôles</th><th scope="col">Prévenu(e)</th></tr></thead><tbody>
    ${ws.map(w => { const is = D.weekIssues(L, w); const past = w.from <= L.today; return `<tr class="${is.length ? 'bad' : ''}"><th scope="row">${esc(w.w)}</th><td>${fmtDate(w.from)}</td><td>${fmtDate(DT.add(w.from, 7))}</td>
      <td>${past ? who(L, w.pid) : `<select data-c="ocassign" data-x="${w.w}" aria-label="Astreinte ${esc(w.w)}">${opt(cand.map(p => [p.id, p.name + (p.status === 'ext' ? ' (Ondalis)' : p.status === 'app' ? ' (alternant)' : '')]), w.pid, '— non couverte —')}</select>`}${w.changed ? ' ' + pill('Modifiée', 'warn') : ''}</td>
      <td>${is.length ? `<span class="ld-ko" title="${esc(is.join(' · '))}">${ic('warn')} ${esc(is[0])}${is.length > 1 ? ` (+${is.length - 1})` : ''}</span>` : `<span class="ld-okk">${ic('ok')} conforme</span>`}</td><td>${L.oncall.notified[w.w] ? fmtDate(L.oncall.notified[w.w]) : '—'}</td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="ld-fa">${btn(pub ? 'Republier' : 'Publier le planning', 'ocpub', { x: q, pri: !pub, i: 'cal' })}${btn('Envoyer la programmation individuelle', 'ocnotify', { x: q, i: 'mail', pri: !!pub })}</div>
    <p class="ld-muted">${days > 0 ? `Première semaine dans ${days} jours (délai de prévenance : ${D.NOTICE_DAYS} jours).` : 'Trimestre commencé : toute modification est une circonstance exceptionnelle, à notifier au moins un jour franc avant.'}</p>`)}
    ${card('Répartition', `<ul class="ld-tl">${Object.entries(cnt).map(([p, n]) => `<li>${who(L, p)}<span>${n} semaine(s)</span>${n > 2 ? pill('Trop', 'ko') : ''}</li>`).join('') || '<li>Aucune affectation.</li>'}</ul>
    <h3 class="ld-h3">Congés et absences du trimestre</h3><ul class="ld-tl">${L.leaves.filter(a => a.state === 'Validé' && ws.some(w => DT.overlap(a.from, D.leaveEnd(a), w.from, D.weekEnd(w)))).map(a => `<li>${who(L, a.pid)}<span>${fmtDate(a.from)} → ${fmtDate(a.to)}</span><small>${esc(a.type)}</small></li>`).join('') || '<li>Aucune.</li>'}</ul>`)}</div>`;
}
function escalation(V) {
  const L = V.L; const e = L.oncall.esc; const ppl = D.staff(L).filter(p => p.team);
  const n2opts = k => k === 'wifi' ? [['ONDA', 'Hotline Ondalis (contrat 24 h/24)'], ['bg', 'Bastien Guérin (portable personnel)']].concat(ppl.map(p => [p.id, p.name])) : ppl.map(p => [p.id, p.name]);
  return `${card('Matrice d\'escalade', `<p>Niveau 1 : la personne d'astreinte de la semaine. Elle escalade au niveau 2 quand l'incident dépasse son autonomie ou deux heures d'intervention de nuit, et au niveau 3 dès qu'une décision métier ou une communication est nécessaire.</p>
    <div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Domaine</th><th scope="col">Niveau 2 (expert)</th><th scope="col">Autonomie</th></tr></thead><tbody>
    ${D.ESC_DOMAINS.map(([k, t, sk]) => `<tr><th scope="row">${esc(t)}</th><td><select data-c="esc" data-x="${k}" aria-label="Niveau 2 ${esc(t)}">${opt(n2opts(k), e.n2[k], 'Choisir…')}</select></td><td>${e.n2[k] && sk.length && D.person(L, e.n2[k]) ? sk.map(s => lvlCell(D.lvl(L, e.n2[k], s))).join(' ') : '—'}</td></tr>`).join('')}
    <tr><th scope="row">Niveau 3 · décision et communication de crise</th><td><select data-c="esc" data-x="n3" aria-label="Niveau 3">${opt([['kh', 'Karim Haddad (DSI)'], ['gb2', 'Gérard Blanc (DG)'], ['ql', 'Quentin Lemaire']], e.n3, 'Choisir…')}</select></td><td>—</td></tr>
    </tbody></table></div>`)}
  ${card('Contrôles', issues(D.escIssues(L)))}`;
}
function compensation(V) {
  const L = V.L; const c = L.oncall.comp; const f = V.ui.f.comp || {};
  return `${card('Contrepartie de l\'astreinte', `<div class="ld-form">
    ${fld('Forfait par semaine complète (€ brut)', `<input type="text" inputmode="decimal" data-k="comp|forfait" value="${esc(f.forfait != null ? f.forfait : c.forfait)}">`, `Minimum de l'accord d'entreprise : ${D.ONCALL_FORFAIT_MIN} €`)}
    ${fld('Interventions', `<select data-k="comp|interv">${opt(D.INTERV_OPTS, f.interv != null ? f.interv : c.interv)}</select>`)}
    <label class="ld-chk"><input type="checkbox" data-k="comp|trajet" ${(f.trajet != null ? f.trajet : c.trajet) ? 'checked' : ''}><span>Le trajet aller-retour vers le site fait partie de l'intervention</span></label>
    <div class="ld-fa">${btn('Enregistrer', 'compsave', { pri: true })}</div></div>`)}
  ${card('Contrôles', issues(D.compIssues(L)))}`;
}

// ===================================================================== temps et repos
PAGES.time = (V, sub) => {
  const L = V.L; const tab = sub || 'interv'; const vs = D.violations(L);
  const t = tabs([['time/interv', 'Interventions'], ['time/days', 'Journées'], ['time/gaps', 'Écarts', vs.filter(v => !v.past || !L.time.acks[v.id]).length], ['time/comp', 'Compensation'], ['time/recap', 'Récapitulatifs'], ['time/week', 'Synthèse hebdomadaire'], ['time/params', 'Paramètres']], 'time/' + tab);
  const intro = L.today < '2027-02-01' ? ban('info', 'Les relevés d\'interventions de janvier arriveront de l\'application d\'astreinte en fin de mois.') : '';
  const B = { interv: intervTab, days: daysTab, gaps: gapsTab, comp: compTab, recap: recapTab, week: weekTab, params: paramsTab }[tab] || intervTab;
  return `${h1('Temps et repos', 'Temps de travail effectif, interventions d\'astreinte, repos et durées maximales.')}${t}${intro}${B(V, vs)}`;
};
function intervTab(V) {
  const L = V.L;
  return card('Interventions remontées par l\'application d\'astreinte', `<div class="ld-ivs">${L.time.interv.map(iv => `<article class="ld-iv"><header>${who(L, iv.pid)}<b>${esc(iv.id)}</b><span>${esc(DT.long(iv.date))}</span><em>${HM.dur(D.intervMinutes(iv))} décomptées / ${HM.dur(D.intervMinutes(iv, true))} au total</em></header><p>${esc(iv.t)}</p>
    <ul>${iv.segs.map((s, k) => `<li class="${s.k}"><span>${esc(D.SEG[s.k])}</span><span>${esc(HM.fr(s.from))} – ${esc(HM.fr(s.to))}</span><span>${HM.dur(HM.m(s.to) - HM.m(s.from))}</span>${chk(s.tte, 'seg', iv.id + ':' + k, 'Travail effectif')}</li>`).join('')}</ul></article>`).join('')}</div>
    <p class="ld-muted">Paramétrage hérité de l'ancien outil : les trajets étaient exclus par défaut.</p>`);
}
function daysTab(V) {
  const L = V.L; const now = HM.at(L.today, L.now || '00:00');
  const rows = []; for (const [pid, days] of Object.entries(L.time.days)) for (const [d, x] of Object.entries(days)) rows.push([pid, d, x]);
  rows.sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] < b[0] ? -1 : 1);
  return card('Journées planifiées et réalisées', `<div class="ld-tw"><table class="ld-t ld-days"><thead><tr><th scope="col">Date</th><th scope="col">Personne</th><th scope="col">Début</th><th scope="col">Fin</th><th scope="col">Pause</th><th scope="col">Travail (journée + interventions)</th><th scope="col"><span class="ld-sr">Actions</span></th></tr></thead><tbody>
    ${rows.map(([pid, d, x]) => { const fut = HM.at(d, x.s) > now; const key = `day.${pid}.${d}`; const f = V.ui.f[key] || {}; const tot = D.dayTotal(L, pid, d);
      return `<tr class="${fut ? 'fut' : ''}"><td>${esc(DT.short(d))}</td><td>${esc(D.first(L, pid))}</td>${fut ? `<td><input type="time" data-k="${key}|s" value="${esc(f.s || x.s)}" aria-label="Début"></td><td><input type="time" data-k="${key}|e" value="${esc(f.e || x.e)}" aria-label="Fin"></td><td><input type="number" class="ld-pct" data-k="${key}|p" value="${esc(f.p != null ? f.p : x.p)}" aria-label="Pause en minutes"> min</td>` : `<td>${esc(HM.fr(x.s))}</td><td>${esc(HM.fr(x.e))}</td><td>${x.p} min</td>`}<td><b class="${D.person(L, pid).status === '35h' && tot > 600 ? 'ld-ko' : ''}">${HM.dur(tot)}</b></td><td>${fut ? btn('Enregistrer', 'daysave', { x: `${pid}|${d}` }) : '<small class="ld-muted">réalisé</small>'}</td></tr>`; }).join('')}
    </tbody></table></div>`);
}
function gapsTab(V, vs) {
  const L = V.L; const fut = vs.filter(v => !v.past), past = vs.filter(v => v.past);
  return `${L.time.idle !== 'repos' ? ban('ko', 'Les heures d\'astreinte sans intervention sont comptées comme du travail : les totaux hebdomadaires sont faux. Voir l\'onglet <b>Paramètres</b>.') : ''}
  ${card('À venir : à corriger dans le planning', fut.length ? `<ul class="ld-gaps">${fut.map(v => `<li class="ko">${ic('err')}<div><b>${esc(D.who(L, v.pid))}</b><p>${esc(v.t)}</p>${v.earliest ? `<small>Reprise possible au plus tôt à ${esc(HM.fr(v.earliest))}.</small>` : ''}</div>${lk('Journées', 'time/days')}</li>`).join('')}</ul>` : ban('ok', 'Aucun écart à venir.'))}
  ${card('Passés : à consigner', past.length ? `<ul class="ld-gaps">${past.map(v => { const a = L.time.acks[v.id]; return `<li class="${a ? 'done' : 'warn'}">${ic(a ? 'ok' : 'warn')}<div><b>${esc(D.who(L, v.pid))}</b><p>${esc(v.t)}</p>${a ? `<small>Consigné le ${esc(DT.fr(a.d))} : ${esc(D.ACK_OPTS.find(o => o[0] === a.action)[1])}</small>` : ''}</div>${a ? '' : `<select data-c="ack" data-x="${esc(v.id)}" aria-label="Action corrective">${opt(D.ACK_OPTS, '', 'Consigner avec…')}</select>`}</li>`; }).join('')}</ul>
    <div class="ld-fa">${L.time.rh ? pill('Transmis à RH le ' + DT.fr(L.time.rh.d), 'ok') : btn('Transmettre à RH', 'timerh', { pri: true, i: 'send' })}</div>` : ban('ok', 'Aucun écart passé.'))}`;
}
function compTab(V) {
  const L = V.L; const ppl = [...new Set(L.time.interv.map(i => i.pid))];
  return card('Compensation des interventions de janvier', `<div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Personne</th><th scope="col">Statut</th><th scope="col">Interventions</th><th scope="col">Heures au-delà de 35 h</th><th scope="col">Traitement</th></tr></thead><tbody>
    ${ppl.map(p => { const pe = D.person(L, p); const ivs = L.time.interv.filter(i => i.pid === p); const ot = [...new Set(ivs.map(i => DT.monday(i.date)))].reduce((s, m) => s + D.overtime(L, p, m), 0);
      return `<tr><td>${who(L, p)}</td><td><small>${esc(D.STATUS[pe.status])}</small></td><td>${ivs.length} · ${HM.dur(ivs.reduce((s, i) => s + D.intervMinutes(i), 0))}</td><td>${pe.status === '35h' ? HM.dur(L.time.idle === 'repos' ? ot : 0) : '<small>sans objet (forfait jours)</small>'}</td><td><select data-c="tcomp" data-x="${p}" aria-label="Compensation ${esc(pe.name)}">${opt(D.COMP_OPTS.map(o => [o[0], o[1]]), L.time.comp[p], 'Choisir…')}</select>${L.time.comp[p] ? (D.compOk(L, p) ? ' ' + pill('Conforme', 'ok') : ' ' + pill('Non conforme', 'ko')) : ''}</td></tr>`; }).join('')}
    </tbody></table></div><p class="ld-muted">Le forfait d'astreinte rémunère la disponibilité, pas le travail fourni pendant les interventions.</p>`);
}
function recapTab(V) {
  const L = V.L; const ppl = D.staff(L).filter(p => p.oncall);
  return card('Récapitulatif mensuel d\'astreinte (art. R. 3121-2)', `<p>À remettre en fin de mois à <b>chaque</b> salarié qui a été d'astreinte : heures d'astreinte, interventions, compensation.</p>
    <div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Personne</th><th scope="col">Semaines en janvier</th><th scope="col">Heures d'astreinte</th><th scope="col">Forfait</th><th scope="col">Remis</th></tr></thead><tbody>
    ${ppl.map(p => { const ws = D.oncallWeeksIn(L, p.id, '2027-01'); const r = L.time.recaps[p.id]; return `<tr><td>${who(L, p.id)}</td><td>${ws.map(w => w.w).join(', ') || '—'}</td><td>${ws.length ? ws.length * D.ONCALL_HOURS + ' h' : '—'}</td><td>${ws.length ? eur(ws.length * (parseNum(L.oncall.comp.forfait) || 0)) : '—'}</td><td>${r ? pill('Remis le ' + DT.fr(r.d), 'ok') : btn('Remettre', 'recap', { x: p.id, i: 'doc', dis: L.today < '2027-01-31' })}</td></tr>`; }).join('')}
    </tbody></table></div>`);
}
function weekTab(V) {
  const L = V.L; const rows = [];
  for (const pid of Object.keys(L.time.days)) { const mons = [...new Set(Object.keys(L.time.days[pid]).concat(L.time.interv.filter(i => i.pid === pid).map(i => i.date)).map(DT.monday))].sort(); mons.forEach(m => rows.push([pid, m])); }
  rows.sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : a[0] < b[0] ? -1 : 1);
  return card('Synthèse par semaine civile', `<div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Semaine du</th><th scope="col">Personne</th><th scope="col">Statut</th><th scope="col">Travail effectif décompté</th><th scope="col">Au-delà de 35 h</th><th scope="col">Astreinte</th><th scope="col">Contrôle 48 h</th></tr></thead><tbody>
    ${rows.map(([pid, m]) => { const st = D.person(L, pid).status; const t = D.weekTotal(L, pid, m); const oc = L.oncall.weeks.find(w => w.pid === pid && w.from === m);
      return `<tr><td>${esc(DT.short(m))}</td><td>${who(L, pid)}</td><td><small>${st === 'fj' ? 'forfait jours' : 'horaire'}</small></td><td class="ld-n">${HM.dur(t)}</td><td class="ld-n">${st === '35h' ? HM.dur(Math.max(0, t - 35 * 60)) : '—'}</td><td>${oc ? pill(oc.w, 'info') : '—'}</td><td>${st !== '35h' ? '<small class="ld-muted">non applicable</small>' : t > 48 * 60 ? pill('Dépassé', 'ko') : pill('Conforme', 'ok')}</td></tr>`; }).join('')}
    </tbody></table></div><p class="ld-muted">Les cadres au forfait jours ne relèvent pas des durées maximales, mais l'outil contrôle leurs repos dans l'onglet Écarts. La moyenne de 44 heures sur 12 semaines se suit dans le module de paie.</p>`);
}
function paramsTab(V) {
  const L = V.L;
  return card('Paramètres de décompte', `<fieldset class="ld-fs"><legend>Heures d'astreinte sans intervention</legend>
    <label class="ld-chk"><input type="radio" name="idle" data-c="idle" data-x="repos" ${L.time.idle === 'repos' ? 'checked' : ''}><span>Temps de repos (prises en compte dans les repos quotidien et hebdomadaire)</span></label>
    <label class="ld-chk"><input type="radio" name="idle" data-c="idle" data-x="travail" ${L.time.idle === 'travail' ? 'checked' : ''}><span>Temps de travail effectif</span></label></fieldset>
    <p class="ld-muted">Hérité de l'ancien outil : « travail ». Conséquence : chaque semaine d'astreinte affiche plus de 150 heures.</p>`);
}

// ===================================================================== entretiens
PAGES.reviews = (V, sub) => {
  const L = V.L; const tab = sub || 'annual';
  const t = tabs([['reviews/annual', 'Entretiens annuels'], ['reviews/pro', 'Parcours professionnel'], ['reviews/recad', 'Recadrage'], ['reviews/one', 'Points individuels']], 'reviews/' + tab);
  let body;
  if (tab === 'pro') body = proTab(V);
  else if (tab === 'recad') body = recadTab(V);
  else if (tab === 'one') body = card('Points individuels (1:1)', `<p>Trente minutes toutes les deux à quatre semaines. L'ordre du jour appartient au collaborateur : charge, blocages, envies, retours dans les deux sens. Le manager note les engagements, pas des jugements.</p><ul class="ld-notes">${D.ONE2ONE.filter(n => n[1] <= L.today).sort((a, b) => a[1] < b[1] ? 1 : -1).map(n => `<li><span>${fmtDate(n[1])}</span>${who(L, n[0])}<p>${esc(n[2])}</p></li>`).join('') || '<li>Aucune note à cette date.</li>'}</ul>`);
  else body = Object.keys(L.reviews.annual).map(pid => annualCard(V, pid)).join('');
  return `${h1('Entretiens', 'Campagne 2027 : entretiens annuels avant fin février, entretiens de parcours professionnel selon l\'échéancier légal.')}${t}${body}`;
};
function annualCard(V, pid) {
  const L = V.L; const r = L.reviews.annual[pid]; const p = D.person(L, pid); const lock = r.state === 'Signé'; const key = 'obj.' + pid; const f = V.ui.f[key] || {}; const lib = f.lib ? D.obj(f.lib) : null;
  const iss = D.reviewIssues(L, pid);
  return card(`${esc(p.name)} ${pill(r.state, r.state === 'Signé' ? 'ok' : r.state === 'Réalisé' ? 'info' : 'warn')}`, `
    <p class="ld-muted">${esc(p.role)} · ${esc(D.STATUS[p.status])}</p>
    <div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Objectif 2027</th><th scope="col">Indicateur</th><th scope="col">Cible</th><th scope="col">Échéance</th><th scope="col">Qualité</th><th scope="col"><span class="ld-sr">Actions</span></th></tr></thead><tbody>
    ${r.objs.map((o, k) => { const x = D.obj(o.lib) || {}; const e = D.objIssue(L, pid, o); return `<tr><td>${esc(x.t || o.lib)} ${x.kind === 'dev' ? pill('développement', 'info') : ''}</td><td><small>${esc(x.ind || '—')}</small></td><td>${esc(o.target || '—')} <small>${esc(x.unit || '')}</small></td><td>${o.due ? fmtDate(o.due) : '—'}</td><td>${e ? `<span class="ld-ko">${ic('warn')} ${esc(e)}</span>` : `<span class="ld-okk">${ic('ok')} SMART</span>`}</td><td>${lock ? '' : btn('', 'objdel', { x: pid + ':' + k, i: 'trash', title: 'Supprimer' })}</td></tr>`; }).join('') || '<tr><td colspan="6">Aucun objectif.</td></tr>'}
    </tbody></table></div>
    ${lock ? '' : `<div class="ld-form">${fld('Objectif', `<select data-k="${key}|lib" data-rr>${opt(D.OBJ_LIB.filter(o => o.who.includes(pid)).map(o => [o.id, o.t]), f.lib, 'Choisir dans la bibliothèque…')}</select>`, lib ? esc(lib.ind || 'pas d\'indicateur') : '')}
      ${fld('Cible', `<input type="text" inputmode="decimal" data-k="${key}|target" value="${esc(f.target || '')}">`, lib && lib.unit ? esc(lib.unit) : '')}${fld('Échéance', `<input type="date" data-k="${key}|due" value="${esc(f.due || '')}">`)}<div class="ld-fa">${btn('Ajouter', 'objadd', { x: pid, i: 'plus' })}</div></div>`}
    ${p.status === 'fj' ? `<fieldset class="ld-fs"><legend>Thèmes abordés (forfait annuel en jours)</legend>${D.FJ_THEMES.map(([k, t]) => chk(r.themes.includes(k), 'theme', pid + ':' + k, esc(t), { dis: lock })).join('')}</fieldset>` : ''}
    ${r.state === 'À préparer' ? `<h3 class="ld-h3">Contrôles</h3>${issues(iss)}` : ''}
    ${r.comment ? `<blockquote class="ld-q">${esc(r.comment)}<cite>${esc(p.name)}, en signant</cite></blockquote>` : ''}
    <div class="ld-fa">${r.state === 'À préparer' ? btn('Mener l\'entretien', 'revhold', { x: pid, pri: true, i: 'chat' }) : ''}${r.state === 'Réalisé' ? btn('Partager le compte rendu', 'revshare', { x: pid, pri: true, i: 'send' }) : ''}</div>`);
}
function proTab(V) {
  const L = V.L; const r = L.reviews.pro.lm; const p = D.person(L, 'lm'); const done = r.state === 'Réalisé';
  return `${ban('warn', `Dernier entretien professionnel de Léa : ${esc(DT.fr(p.lastPro))}. Depuis la loi du 24 octobre 2025, l'entretien de parcours professionnel a lieu tous les quatre ans : échéance au ${esc(DT.fr(D.proDue(p)))}.`)}
  ${card(`Entretien de parcours professionnel · Léa Martin ${pill(r.state, done ? 'ok' : 'ko')}`, `<div class="ld-form">
    ${fld('Projet exprimé par la salariée', `<select data-c="proset" data-x="project" ${done ? 'disabled' : ''}>${opt(D.PRO_PROJECTS, r.project, 'Choisir…')}</select>`)}
    ${fld('Action de formation associée', `<select data-c="proset" data-x="training" ${done ? 'disabled' : ''}>${opt(D.TRAININGS.map(t => [t.id, t.t.split(' :')[0]]), r.training, 'Choisir…')}</select>`)}</div>
    <fieldset class="ld-fs"><legend>Informations délivrées (art. L. 6315-1)</legend>${D.PRO_INFO.map(([k, t]) => chk(r.info.includes(k), 'proinfo', k, esc(t), { dis: done })).join('')}</fieldset>
    <fieldset class="ld-fs"><legend>Contenu</legend>${chk(r.eval, 'proeval', 'eval', 'Évaluer la performance de l\'année écoulée', { dis: done })}</fieldset>
    <div class="ld-fa">${done ? (r.copy ? pill('Copie remise', 'ok') : btn('Remettre la copie à Léa', 'procopy', { pri: true, i: 'doc' })) : btn('Mener l\'entretien', 'prohold', { pri: true, i: 'chat' })}</div>`)}`;
}
function recadTab(V) {
  const L = V.L; const r = L.reviews.recad.hb;
  return `${card(`Recadrage · Hugo Bernard ${pill(r.state, r.state === 'Réalisé' ? 'ok' : 'warn')}`, `
    <p>Préparé avec Laura Bonnet. Le compte rendu sera remis à Hugo : il ne doit contenir que ce que tu peux montrer.</p>
    <fieldset class="ld-fs"><legend>Ce que tu lui exposes</legend>${D.FACTS.map(([k, t]) => chk(r.facts.includes(k), 'rfact', k, esc(t))).join('')}</fieldset>
    <fieldset class="ld-fs"><legend>Ce que tu attends à partir de maintenant</legend>${D.EXPECT.map(([k, t]) => chk(r.expect.includes(k), 'rexp', k, esc(t))).join('')}</fieldset>
    <div class="ld-form">${fld('Forme de l\'échange', `<select data-c="rformat" data-x="format">${opt(D.RECAD_FORMATS, r.format, 'Choisir…')}</select>`)}${fld('Point de suivi', `<input type="date" data-c="rfollow" data-x="follow" value="${esc(r.follow || '')}">`)}</div>
    <div class="ld-fa">${btn(r.state === 'Réalisé' ? 'Mettre à jour le compte rendu' : 'Mener l\'entretien', 'recadhold', { pri: true, i: 'chat' })}</div>`)}
    ${card('Méthode', `<ol class="ld-ol"><li><b>Décrire</b> les faits, datés, sans adjectif.</li><li><b>Exprimer</b> leurs conséquences pour le service (utilisateurs, billetterie, équipe).</li><li><b>Écouter</b> la version de la personne avant de conclure.</li><li><b>Spécifier</b> le comportement attendu, observable.</li><li><b>Convenir</b> d'un point de suivi et dire ce qui se passerait si rien ne change.</li></ol>`)}`;
}

// ===================================================================== recrutement
PAGES.hiring = (V, sub) => {
  const L = V.L; const H = L.hiring; const tab = sub || 'job';
  const t = tabs([['hiring/job', 'Fiche de poste'], ['hiring/ad', 'Annonce'], ['hiring/grid', 'Grille d\'entretien'], ['hiring/cands', 'Candidats'], ['hiring/onb', 'Intégration']], 'hiring/' + tab);
  const B = { job: jobTab, ad: adTab, grid: gridTab, cands: candsTab, onb: onbTab }[tab] || jobTab;
  return `${h1('Recrutement', 'Administrateur systèmes et cloud (H/F) · CDI · arrivée souhaitée le 3 mai 2027', pill(H.chosen ? 'Candidat retenu' : H.ad.state === 'Publiée' ? 'Annonce publiée' : 'Préparation', H.chosen ? 'ok' : 'info'))}${t}${B(V)}`;
};
function jobTab(V) {
  const L = V.L; const j = L.hiring.job; const lock = j.state === 'Validée';
  return `${card(`Fiche de poste ${pill(j.state, lock ? 'ok' : 'warn')}`, `<fieldset class="ld-fs"><legend>Missions</legend>${D.JOB_MISSIONS.map(([k, t]) => chk(j.missions.includes(k), 'jmis', k, esc(t), { dis: lock })).join('')}</fieldset>
    <div class="ld-form">${fld('Statut', `<select data-c="jset" data-x="statut" ${lock ? 'disabled' : ''}>${opt(D.STATUTS, j.statut, 'Choisir…')}</select>`, j.statut && D.GRID_SAL[j.statut] ? `Grille interne : ${num(D.GRID_SAL[j.statut][0])} à ${num(D.GRID_SAL[j.statut][1])} € brut annuel` : '')}
    ${fld('Rémunération minimale (€ brut annuel)', `<input type="text" inputmode="numeric" data-c="jset" data-x="salMin" value="${esc(j.salMin)}" ${lock ? 'disabled' : ''}>`)}${fld('Rémunération maximale', `<input type="text" inputmode="numeric" data-c="jset" data-x="salMax" value="${esc(j.salMax)}" ${lock ? 'disabled' : ''}>`)}
    ${fld('Période d\'essai (mois)', `<select data-c="jset" data-x="trial" ${lock ? 'disabled' : ''}>${opt([['2', '2 mois'], ['3', '3 mois'], ['4', '4 mois'], ['6', '6 mois']], j.trial, 'Choisir…')}</select>`)}</div>
    <div class="ld-fa">${lock ? btn('Repasser en brouillon', 'jreopen') : btn('Valider avec RH', 'jvalid', { pri: true, i: 'ok' })}</div>`)}
    ${lock ? '' : card('Contrôles', issues(D.jobIssues(L)))}`;
}
function adTab(V) {
  const L = V.L; const ad = L.hiring.ad; const pub = ad.state === 'Publiée';
  return `<div class="ld-g2 wide">${card(`Rédaction ${pill(ad.state, pub ? 'ok' : 'warn')}`, `<p class="ld-muted">Coche les phrases à conserver dans l'annonce.</p><fieldset class="ld-fs"><legend>Phrases proposées</legend>${D.SNIPS.map(([k, t]) => chk(ad.on.includes(k), 'snip', k, esc(t.replace('{SAL}', D.salText(L))), { dis: pub })).join('')}</fieldset>
    <div class="ld-fa">${pub ? pill('Publiée le ' + DT.fr(ad.at), 'ok') : btn('Publier', 'adpub', { pri: true, i: 'send' })}</div>`)}
    ${card('Aperçu', `<article class="ld-ad"><header>${LOGO}<div><b>Aurora</b><small>Club et stade · siège</small></div></header>${D.SNIPS.filter(s => ad.on.includes(s[0])).map((s, k) => k === 0 && s[0] === 's1' ? `<h3>${esc(s[1])}</h3>` : `<p>${esc(s[1].replace('{SAL}', D.salText(L)))}</p>`).join('')}<footer>Candidature : carrieres.aurora-sport.fr</footer></article>`)}</div>`;
}
function gridTab(V) {
  const L = V.L; const g = L.hiring.grid; const lock = L.hiring.gridLocked; const tot = D.CRIT.reduce((s, c) => s + (parseNum(g[c[0]]) || 0), 0);
  const cat = { tech: 'Technique', soft: 'Savoir-être', autre: 'Pratique', illicite: '' };
  return `${card(`Grille d'entretien ${lock ? pill('Verrouillée', 'ok') : pill('Brouillon', 'warn')}`, `<p>Mêmes critères, mêmes questions, deux recruteurs (toi et Nathalie) : la grille se fixe <b>avant</b> de comparer les candidats.</p>
    <div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Critère</th><th scope="col">Nature</th><th scope="col">Pondération</th></tr></thead><tbody>
    ${D.CRIT.map(([k, t, c]) => `<tr><td>${esc(t)}</td><td>${esc(cat[c] || '—')}</td><td>${lock ? `${g[k] || 0} %` : `<input type="number" min="0" max="100" step="5" class="ld-pct" data-c="gridw" data-x="${k}" value="${g[k] || 0}" aria-label="Pondération ${esc(t)}"> %`}</td></tr>`).join('')}
    </tbody><tfoot><tr><th scope="row" colspan="2">Total</th><td><b class="${tot !== 100 ? 'ld-ko' : ''}">${tot} %</b></td></tr></tfoot></table></div>
    <div class="ld-fa">${lock ? '' : btn('Verrouiller la grille', 'gridlock', { pri: true, i: 'lock' })}</div>`)}
    ${lock ? '' : card('Contrôles', issues(D.gridIssues(L)))}`;
}
function candsTab(V) {
  const L = V.L; const H = L.hiring; const rk = D.ranking(L); const crit = D.CRIT.filter(c => c[2] !== 'illicite');
  return `${H.gridLocked ? '' : ban('warn', 'La grille n\'est pas verrouillée : le classement ci-dessous change à chaque réglage. Verrouille-la avant de décider.')}
  ${card('Candidats reçus en entretien', `<div class="ld-tw"><table class="ld-t"><thead><tr><th scope="col">Rang</th><th scope="col">Candidat</th>${crit.map(c => `<th scope="col" title="${esc(c[1])}">${esc(c[1].split(' (')[0].split(' et ')[0])}</th>`).join('')}<th scope="col">Score</th><th scope="col"><span class="ld-sr">Décision</span></th></tr></thead><tbody>
    ${rk.map((x, k) => `<tr class="${H.chosen === x.c.id ? 'sel' : ''}"><td>${k + 1}</td><td><b>${esc(x.c.name)}</b><small class="ld-muted"> ${esc(x.c.cv)}</small><p class="ld-muted">${esc(x.c.comment)}</p></td>${crit.map(c => `<td class="ld-c">${x.c.notes[c[0]]}/5</td>`).join('')}<td><b>${num(x.s, 1)}</b></td><td>${H.chosen ? (H.chosen === x.c.id ? pill('Retenu', 'ok') : (H.letters ? pill('Réponse envoyée', '') : '')) : btn('Retenir', 'choose', { x: x.c.id, dis: !H.gridLocked })}</td></tr>`).join('')}
    </tbody></table></div><div class="ld-fa">${H.chosen && !H.letters ? btn('Envoyer une réponse personnalisée aux autres candidats', 'letters', { i: 'mail', pri: true }) : ''}</div>`)}`;
}
function onbTab(V) {
  const L = V.L; const o = L.hiring.onb; const lock = o.state === 'Validé'; const c = D.CANDS.find(x => x.id === L.hiring.chosen);
  return `${c ? '' : ban('info', 'Aucune recrue pour l\'instant : le plan peut se préparer, il se validera quand un candidat aura accepté.')}
  ${card(`Plan d'intégration ${c ? '· ' + esc(c.name) : ''} ${pill(o.state, lock ? 'ok' : 'warn')}`, `<p class="ld-muted">Arrivée le ${esc(DT.long(L.hiring.start))} · fin de la période d'essai le ${esc(DT.fr(D.trialEnd(L)))}.</p>
    <ul class="ld-onb">${D.ONBOARD.map(([k, j, t]) => `<li>${chk(o.on.includes(k), 'onb', k, `<b>${esc(j)}</b> ${esc(t)}`, { dis: lock })}</li>`).join('')}</ul>
    <div class="ld-form">${fld('Parrain', `<select data-c="parrain" data-x="p" ${lock ? 'disabled' : ''}>${opt([['me', 'Toi (manager)']].concat(L.people.filter(p => p.team).map(p => [p.id, p.name])), o.parrain, 'Choisir…')}</select>`)}</div>
    <div class="ld-fa">${lock ? '' : btn('Valider le plan', 'onbval', { pri: true, i: 'ok' })}</div>`)}
  ${lock ? '' : card('Contrôles', issues(D.onbIssues(L)))}`;
}

// ===================================================================== situations (conflit, santé, note)
PAGES.situations = (V, sub) => {
  const L = V.L; const tab = sub || 'conflict';
  const t = tabs([['situations/conflict', 'Conflit'], ['situations/health', 'Santé au travail'], ['situations/note', 'Note de situation']], 'situations/' + tab);
  if (L.today < '2027-04-12') return `${h1('Situations', 'Dossiers sensibles : conflit, santé au travail, situation de crise.')}${t}${ban('info', 'Aucun dossier ouvert. Ce module sert le jour où il faut agir vite sans improviser.')}`;
  let body;
  if (tab === 'health') body = `${card('Nathalie Roux · arrêt de travail du 12 au 30 avril', `<p>RH a saisi l'arrêt ce matin. Tu ne connais pas le motif et tu n'as pas à le connaître. Tes notes de points individuels de mars relèvent pourtant des signaux de surcharge (soirées, « je n'en peux plus », points annulés).</p>
      <ul class="ld-acts">${D.HEALTH.map(([k, t]) => `<li class="${L.crisis.health.includes(k) ? 'done' : ''}">${L.crisis.health.includes(k) ? ic('ok') : ''}<span>${esc(t)}</span>${L.crisis.health.includes(k) ? '' : btn('Faire', 'health', { x: k })}</li>`).join('')}
      ${D.HEALTH_BAD.map(([k, t]) => `<li class="${L.crisis.warned.includes(k) ? 'warned' : ''}"><span>${esc(t)}</span>${btn('Faire', 'health', { x: k })}</li>`).join('')}</ul>`)}
    ${card('Repères', `<ul class="ld-dots"><li>Visite de reprise obligatoire après 60 jours d'arrêt pour maladie non professionnelle (art. R. 4624-31) : pas ici.</li><li>Rendez-vous de liaison possible à partir de 30 jours d'arrêt, à l'initiative de l'employeur ou du salarié, jamais imposé (art. L. 1226-1-3).</li><li>Visite à la demande du salarié ou de l'employeur, à tout moment (art. R. 4624-34).</li><li>Les risques psychosociaux s'évaluent dans le document unique (art. R. 4121-1).</li></ul>`)}`;
  else if (tab === 'note') { const n = L.crisis.note; const sent = n.state === 'Envoyée';
    body = card(`Note de situation ${pill(n.state, sent ? 'ok' : 'warn')}`, `<fieldset class="ld-fs"><legend>Contenu</legend>${D.CRISIS_NOTE.map(([k, t]) => chk(n.items.includes(k), 'cnote', k, esc(t), { dis: sent })).join('')}</fieldset>
      <div class="ld-form">${fld('Destinataire', `<select data-c="cnoteto" data-x="to" ${sent ? 'disabled' : ''}>${opt([['kh', 'Karim Haddad (DSI)'], ['gb2', 'Gérard Blanc (DG)'], ['team', 'Toute l\'équipe']], n.to, 'Choisir…')}</select>`)}</div>
      <div class="ld-fa">${sent ? pill('Envoyée le ' + DT.fr(n.at), 'ok') : btn('Envoyer', 'cnotesend', { pri: true, i: 'send' })}</div>`); }
  else body = `${card('Quentin Lemaire – Sofiane Benali', `<blockquote class="ld-q">« Sofiane bricole encore le pare-feu sans passer en CAB. Bravo. »<cite>Quentin, canal #infra, 23 h 48</cite></blockquote><blockquote class="ld-q">« Le changement était validé par Karim en urgence, renseigne-toi avant d'humilier les gens. »<cite>Sofiane, 23 h 55</cite></blockquote>
      <p>Faits vérifiés dans l'outil de changement : le changement de Sofiane a bien été approuvé en urgence par Karim, mais sans revue de Quentin, référent du pare-feu. Il a coupé le VPN de la boutique 12 minutes.</p>
      <ol class="ld-steps">${D.CONFLICT_STEPS.map(([k, t]) => `<li class="${L.crisis.steps.includes(k) ? 'done' : ''}">${L.crisis.steps.includes(k) ? ic('ok') : ''}<span>${esc(t)}</span>${L.crisis.steps.includes(k) ? '' : btn('Faire', 'cstep', { x: k })}</li>`).join('')}</ol>
      <h3 class="ld-h3">Autres options</h3><ul class="ld-acts">${D.CONFLICT_BAD.map(([k, t]) => `<li class="${L.crisis.warned.includes(k) ? 'warned' : ''}"><span>${esc(t)}</span>${btn('Faire', 'cstep', { x: k })}</li>`).join('')}</ul>`)}`;
  return `${h1('Situations', 'Dossiers sensibles : conflit, santé au travail, situation de crise.')}${t}${body}`;
};

// ===================================================================== prestataires
PAGES.vendor = (V, sub) => {
  const L = V.L; const tab = sub || 'ct';
  const t = tabs([['vendor/ct', 'Contrat'], ['vendor/report', 'Rapport mensuel'], ['vendor/pen', 'Pénalités'], ['vendor/pres', 'Présence sur site'], ['vendor/copil', 'Comités'], ['vendor/rev', 'Réversibilité']], 'vendor/' + tab);
  const B = { ct: ctTab, report: repTab, pen: penTab, pres: presTab, copil: copilTab, rev: revTab }[tab] || ctTab;
  return `${h1('Prestataires', `Ondalis · ${esc(D.CT_ONDA.title)} · contrat ${esc(D.CT_ONDA.ref)} depuis le ${esc(DT.fr(D.CT_ONDA.start))}`)}${t}${B(V)}`;
};
function ctTab() {
  const C = D.CT_ONDA;
  return `<div class="ld-g2">${card('Engagements de service', `<dl class="ld-dl"><dt>Redevance mensuelle</dt><dd>${eur(C.fee)} HT</dd><dt>Garantie de temps d'intervention (P1)</dt><dd>${C.gti} minutes, 24 h/24</dd><dt>Garantie de temps de rétablissement</dt><dd>P1 : ${C.gtr.P1 / 60} h, 24 h/24 · P2 : ${C.gtr.P2 / 60} h · P3 : ${C.gtr.P3 / 60} h</dd><dt>Pénalités</dt><dd>${C.penPct} % de la redevance par P1 rétabli hors délai, plafond ${C.capPct} % par mois</dd><dt>Notification</dt><dd>lettre recommandée avec accusé de réception, ${C.noticeDays} jours après la réception du rapport (art. 11.4)</dd><dt>Rapport</dt><dd>mensuel, avant le ${C.reportDay} du mois suivant</dd></dl>`)}
    ${card('Matrice de priorité (annexe 2)', `<dl class="ld-dl">${Object.entries(C.prio).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl><p class="ld-muted">La priorité est fixée selon l'impact constaté par Aurora, pas selon la cause.</p><h3 class="ld-h3">Exclusions (art. 7)</h3><p>${esc(C.excl)}</p><h3 class="ld-h3">Fin de contrat</h3><p>${esc(C.rev)}</p>`)}</div>
    ${card('Gouvernance prévue au contrat', `<ul class="ld-dots"><li><b>Comité opérationnel</b> mensuel : tickets, changements à venir, calendrier des matchs.</li><li><b>Comité de pilotage</b> trimestriel : indicateurs, pénalités, plan d'amélioration, réversibilité, évolution du périmètre.</li><li>Interlocuteur unique côté Ondalis : la directrice de compte. Les intervenants d'Ondalis reçoivent leurs consignes d'Ondalis.</li></ul>`)}`;
}
function repTab(V) {
  const L = V.L; const lock = !!L.vendor.penalty;
  return `${ban('info', `Rapport d'Ondalis pour février 2027, ${esc(L.vendor.report.toLowerCase())}. Affiché : « GTR P1 respectée : 100 % ».`)}
  ${card('Tickets du mois', `<div class="ld-tw"><table class="ld-t ld-tk" data-st="tk"><thead><tr><th scope="col">Ticket</th><th scope="col">Ouverture</th><th scope="col">Durée</th><th scope="col">Description et cause</th><th scope="col">Priorité</th><th scope="col">Exclusion</th><th scope="col">GTR</th></tr></thead><tbody>
    ${D.TICKETS.map(t => { const q = D.tkQual(L, t); const br = D.tkBreach(L, t); return `<tr><td><b>${esc(t.id)}</b></td><td>${esc(DT.short(t.d1))} ${esc(HM.fr(t.h1))}</td><td>${HM.dur(D.tkDur(t))}</td><td>${esc(t.t)}<small class="ld-muted"> Cause : ${esc(t.cause)}.</small></td>
      <td><select data-c="tkprio" data-x="${t.id}" ${lock ? 'disabled' : ''} aria-label="Priorité ${esc(t.id)}">${opt(['P1', 'P2', 'P3'], q.prio)}</select>${q.prio !== t.prio ? ' <small>(Ondalis : ' + t.prio + ')</small>' : ''}</td>
      <td>${t.claim || q.excl ? `<select data-c="tkexcl" data-x="${t.id}" ${lock ? 'disabled' : ''} aria-label="Exclusion ${esc(t.id)}">${opt([['1', 'Exclu du calcul'], ['0', 'Exclusion non fondée']], q.excl ? '1' : '0')}</select>` : '—'}</td>
      <td>${q.excl ? pill('Exclu', '') : br ? pill('Dépassée', 'ko') : pill('Respectée', 'ok')}</td></tr>`; }).join('')}
    </tbody></table></div>
    <div class="ld-kpis">${['P1', 'P2'].map(p => kpi('Respect de la GTR ' + p + ' recalculé', num(100 * D.gtrRate(L, p), 0) + ' %', p === 'P1' ? 'Ondalis annonce 100 %' : '', D.gtrRate(L, p) < 1 ? 'k' : 'o')).join('')}</div>
    <div class="ld-fa">${/^Contesté/.test(L.vendor.report) ? pill(L.vendor.report, 'warn') : btn('Contester le rapport', 'contest', { pri: true, i: 'flag' })}</div>`)}`;
}
function penTab(V) {
  const L = V.L; const p = D.penalty(L); const f = V.ui.f.pen || {}; const dl = DT.add('2027-03-05', D.CT_ONDA.noticeDays);
  return `${card('Calcul des pénalités de février', `<dl class="ld-dl"><dt>P1 rétablis hors GTR (qualification actuelle)</dt><dd>${p.n}</dd><dt>Montant brut</dt><dd>${p.n} × ${D.CT_ONDA.penPct} % × ${eur(D.CT_ONDA.fee)} = ${eur(p.raw)}</dd><dt>Plafond mensuel</dt><dd>${eur(p.cap)}</dd><dt>Montant dû</dt><dd><b>${eur(p.amount)}</b></dd><dt>Notification possible jusqu'au</dt><dd>${esc(DT.long(dl))}</dd></dl>`)}
  ${L.vendor.penalty ? ban('ok', `Pénalités notifiées le ${esc(DT.fr(L.vendor.penalty.d))} : ${eur(L.vendor.penalty.amount)}.`) : card('Notification', `<div class="ld-form">${fld('Montant notifié (€ HT)', `<input type="text" inputmode="decimal" data-k="pen|amount" value="${esc(f.amount || '')}">`)}${fld('Mode d\'envoi', `<select data-k="pen|via">${opt([['LRAR', 'Lettre recommandée avec accusé de réception'], ['mail', 'Courriel à la directrice de compte'], ['oral', 'Oralement en comité opérationnel']], f.via, 'Choisir…')}</select>`)}<div class="ld-fa">${btn('Notifier', 'pennotify', { pri: true, i: 'send' })}</div></div>`)}`;
}
function presTab(V) {
  const L = V.L;
  return `${ban('warn', 'Marion Chevalier (RSSI) : « Bastien a un compte interne, il est dans votre planning, Quentin lui donne ses ordres. Si Ondalis le licencie demain, il peut revendiquer un contrat avec Aurora. »')}
  ${card('Indices relevés sur la présence de Bastien Guérin', `<ul class="ld-pres">${D.PRES.map(([k, t, fix, bad]) => { const done = L.vendor.pres[k]; return `<li class="${done ? 'done' : bad ? 'bad' : ''}">${ic(done ? 'ok' : bad ? 'warn' : 'info')}<div><p>${esc(t)}</p>${done ? `<small>Corrigé le ${esc(DT.fr(done))} : ${esc(fix)}.</small>` : ''}</div>${done ? '' : btn('Corriger', 'presfix', { x: k })}</li>`; }).join('')}</ul>`)}
  ${card('Pourquoi', `<p>Un contrat de prestation achète un <b>résultat</b> à une entreprise qui garde l'autorité sur ses salariés. Si le client commande directement l'intervenant, l'intègre à ses équipes et le paie au temps passé, l'opération devient une fourniture de main-d'œuvre : prêt de main-d'œuvre illicite (art. L. 8241-1), voire délit de marchandage (art. L. 8231-1), puni de deux ans d'emprisonnement et 30 000 € d'amende, 150 000 € pour une personne morale. Le juge peut aussi reconnaître un contrat de travail avec Aurora.</p>`)}`;
}
function copilTab(V) {
  const L = V.L; const c = L.vendor.copil; const sent = c.state === 'Convoqué';
  return `${card(`Comité de pilotage du T1 ${pill(c.state, sent ? 'ok' : 'warn')}`, `<div class="ld-form">${fld('Date', `<input type="date" data-c="copildate" data-x="date" value="${esc(c.date)}" ${sent ? 'disabled' : ''}>`)}</div>
    <fieldset class="ld-fs"><legend>Participants</legend>${D.COPIL_WHO.map(([k, t]) => chk(c.who.includes(k), 'copilwho', k, esc(t), { dis: sent })).join('')}</fieldset>
    <fieldset class="ld-fs"><legend>Ordre du jour</legend>${D.COPIL_ITEMS.map(([k, t]) => chk(c.items.includes(k), 'copilitem', k, esc(t), { dis: sent })).join('')}</fieldset>
    <div class="ld-fa">${sent ? '' : btn('Convoquer', 'copilsend', { pri: true, i: 'cal' })}</div>`)}${sent ? '' : card('Contrôles', issues(D.copilIssues(L)))}`;
}
function revTab(V) {
  const L = V.L; const r = L.vendor.rev; const f = V.ui.f.rev || {}; const sel = f.items || r.items || [];
  return card(`Plan de réversibilité ${r.state ? pill(r.state + ' le ' + DT.fr(r.d), 'ok') : pill('Jamais livré', 'ko')}`, `<p>Le contrat prévoit trois mois d'assistance en fin de contrat, mais aucun plan. Sans plan testé, changer de prestataire (ou reprendre en interne) le Wi-Fi d'un stade est un saut dans le vide.</p>
    <fieldset class="ld-fs"><legend>Livrables exigés</legend>${D.REV_ITEMS.map(([k, t]) => chk(sel.includes(k), 'revitem', k, esc(t), { dis: !!r.state })).join('')}</fieldset>
    <div class="ld-form">${fld('Exercice de réversibilité', `<input type="date" data-k="rev|test" value="${esc(f.test || r.test || '')}" ${r.state ? 'disabled' : ''}>`, 'Reprise à blanc d\'une zone du stade par l\'équipe d\'Aurora')}<div class="ld-fa">${r.state ? '' : btn('Demander le plan à Ondalis', 'revreq', { pri: true, i: 'send' })}</div></div>`);
}

// ===================================================================== reporting
PAGES.report = (V, sub) => {
  const L = V.L; const tab = sub || 'dash';
  const t = tabs([['report/dash', 'Tableau de bord'], ['report/incidents', 'Incidents'], ['report/servers', 'Inventaire'], ['report/budget', 'Budget'], ['report/risks', 'Risques'], ['report/note', 'Note de synthèse']], 'report/' + tab);
  const B = { dash: dashTab, incidents: incTab, servers: srvTab, budget: budTab, risks: riskTab, note: noteTab }[tab] || dashTab;
  return `${h1('Reporting', 'Bilan du premier trimestre 2027 pour le comité de direction du mardi 6 avril.')}${t}${B(V)}`;
};
function dashTab(V) {
  const L = V.L; const sent = L.report.note.state === 'Envoyée'; const f = V.ui.f.tadd || {};
  const kind = { dir: 'Direction', tech: 'Technique', mauvais: 'Nominatif' };
  return `${card('Tuiles du tableau de bord', `<div class="ld-tiles">${L.report.tiles.map(t => { const d = D.TILES.find(x => x[0] === t.id); return `<div class="ld-tile ${d[3]}"><small>${esc(d[1])}</small><div class="ld-tv"><input type="text" inputmode="decimal" data-c="tval" data-x="${t.id}" value="${esc(t.v)}" ${sent ? 'disabled' : ''} aria-label="Valeur ${esc(d[1])}"><em>${esc(d[2] === 'nb' ? '' : d[2])}</em></div><span>${pill(kind[d[3]], d[3] === 'dir' ? 'info' : 'warn')}</span>${sent ? '' : btn('', 'tdel', { x: t.id, i: 'x', title: 'Retirer la tuile' })}</div>`; }).join('')}</div>
    ${sent ? '' : `<div class="ld-form">${fld('Ajouter un indicateur', `<select data-k="tadd|id">${opt(D.TILES.filter(x => !Q.tile(L, x[0])).map(x => [x[0], x[1]]), f.id, 'Choisir…')}</select>`)}<div class="ld-fa">${btn('Ajouter', 'tadd', { i: 'plus' })}</div></div>`}
    <p class="ld-muted">Saisis chaque valeur à partir des onglets Incidents, Inventaire, Budget et Risques. Format : nombre seul (ex. 99,86).</p>`)}`;
}
function incTab(V) {
  const L = V.L;
  return card('Journal des incidents du T1 (1er janvier – 31 mars 2027, 90 jours)', `<div class="ld-tw"><table class="ld-t" data-st="inc"><thead><tr><th scope="col">Référence</th><th scope="col">Service</th><th scope="col">Date</th><th scope="col">Début</th><th scope="col">Rétablissement</th><th scope="col">Durée</th><th scope="col">Type</th></tr></thead><tbody>
    ${D.INCIDENTS.map(i => `<tr class="${i.planned ? 'off' : ''}"><td>${esc(i.id)}</td><td>${esc(i.svc)}</td><td>${esc(DT.short(i.d))}</td><td>${esc(HM.fr(i.a))}</td><td>${esc(HM.fr(i.b))}</td><td class="ld-n">${i.min} min</td><td>${i.planned ? pill('Maintenance planifiée', '') : i.major ? pill('Incident majeur', 'ko') : pill('Incident', 'warn')}</td></tr>`).join('')}
    </tbody></table></div><p class="ld-muted">Les maintenances planifiées ont été annoncées une semaine avant aux métiers concernés.</p>`);
}
function srvTab() {
  return card('Inventaire des serveurs au 31 mars 2027', `<div class="ld-tw"><table class="ld-t" data-st="srv"><thead><tr><th scope="col">Serveur</th><th scope="col">Système</th><th scope="col">Fin des correctifs de sécurité</th><th scope="col">Support étendu payé</th></tr></thead><tbody>
    ${D.SERVERS.map(s => `<tr><td><code>${esc(s.n)}</code></td><td>${esc(s.os)}</td><td>${fmtDate(s.eos)}</td><td>${s.esu ? pill('Oui (ESU)', 'ok') : 'Non'}</td></tr>`).join('')}
    </tbody></table></div><p class="ld-muted">Windows Server 2012 R2 : support étendu terminé le 10 octobre 2023, ESU de trois ans non souscrites pour SRV-PAIE01. Windows Server 2016 : support étendu jusqu'au 12 janvier 2027, ESU souscrites pour SRV-IMPR01 en attendant sa migration. Debian 11 : support à long terme (LTS) terminé le 31 août 2026.</p>`);
}
function budTab() {
  const b = D.BUDGET;
  return card('Budget de fonctionnement 2027 (OPEX)', `<dl class="ld-dl"><dt>Budget voté</dt><dd>${eur(b.opex)} HT</dd><dt>Consommé au 31 mars</dt><dd>${eur(b.spent)} HT</dd><dt>Prorata temporis attendu</dt><dd>25 % (trois mois sur douze)</dd></dl><p class="ld-muted">L'écart vient des abonnements annuels payés en début d'exercice (Microsoft 365, EDR, support du pare-feu) : il n'annonce pas un dépassement.</p>`);
}
function riskTab(V) {
  const L = V.L; const sent = L.report.note.state === 'Envoyée';
  return card('Registre des risques', `<div class="ld-tw"><table class="ld-t" data-st="risk"><thead><tr><th scope="col">Comité</th><th scope="col">Risque</th><th scope="col">Probabilité</th><th scope="col">Impact</th><th scope="col">Criticité</th><th scope="col">Porteur</th></tr></thead><tbody>
    ${D.RISKS.map(r => `<tr><td>${chk(L.report.top.includes(r.id), 'rtop', r.id, '<span class="ld-sr">Présenter</span>', { dis: sent })}</td><td>${esc(r.id)} · ${esc(r.t)}</td><td class="ld-c">${r.p}</td><td class="ld-c">${r.i}</td><td class="ld-c"><b class="ld-crit c${Math.min(4, Math.ceil(r.s / 4))}">${r.s}</b></td><td>${esc(r.owner)}</td></tr>`).join('')}
    </tbody></table></div><p class="ld-muted">Criticité = probabilité × impact, chacun de 1 à 4. Trois risques au plus en comité.</p>`);
}
function noteTab(V) {
  const L = V.L; const n = L.report.note; const sent = n.state === 'Envoyée';
  return `<div class="ld-g2 wide">${card(`Note de synthèse ${pill(n.state, sent ? 'ok' : 'warn')}`, `<fieldset class="ld-fs"><legend>Message principal</legend>${D.HEADLINES.map(([k, t]) => `<label class="ld-chk"><input type="radio" name="nh" data-c="nh" data-x="${k}" ${n.h === k ? 'checked' : ''} ${sent ? 'disabled' : ''}><span>${esc(t)}</span></label>`).join('')}</fieldset>
    <fieldset class="ld-fs"><legend>Messages clés (trois au plus)</legend>${D.MESSAGES.map(([k, t]) => chk(n.msgs.includes(k), 'nmsg', k, esc(t), { dis: sent })).join('')}</fieldset>
    <fieldset class="ld-fs"><legend>Décision demandée</legend>${D.DECISIONS.map(([k, t]) => `<label class="ld-chk"><input type="radio" name="nd" data-c="nd" data-x="${k}" ${n.dec === k ? 'checked' : ''} ${sent ? 'disabled' : ''}><span>${esc(t)}</span></label>`).join('')}</fieldset>
    <fieldset class="ld-fs"><legend>Destinataires</legend>${D.CODIR.map(([k, t]) => chk(n.to.includes(k), 'nto', k, esc(t), { dis: sent })).join('')}</fieldset>
    <div class="ld-fa">${sent ? pill('Envoyée le ' + DT.fr(n.at), 'ok') : btn('Envoyer', 'notesend', { pri: true, i: 'send' })}</div>`)}
  ${card('Aperçu (une page)', `<article class="ld-memo"><header><b>Note au comité de direction</b><small>Bilan informatique du T1 2027 · ${esc(DT.fr(L.today))}</small></header>${n.h ? `<h3>${esc(D.HEADLINES.find(x => x[0] === n.h)[1])}</h3>` : '<p class="ld-muted">Message principal…</p>'}<ol>${n.msgs.map(m => `<li>${esc(D.MESSAGES.find(x => x[0] === m)[1])}</li>`).join('')}</ol>${n.dec ? `<p class="ld-dec"><b>Décision demandée :</b> ${esc(D.DECISIONS.find(x => x[0] === n.dec)[1])}</p>` : ''}<footer>En annexe : tableau de bord (${L.report.tiles.length} indicateurs) et registre des risques.</footer></article>`)}</div>`;
}

// ===================================================================== arbitrage
PAGES.portfolio = (V) => {
  const L = V.L; const cap = D.capacity(L), load = D.pfLoad(L);
  return `${h1('Arbitrage', 'Portefeuille de projets du deuxième trimestre face à la capacité réelle de l\'équipe (jours-homme hors exploitation).')}
  <div class="ld-kpis">${kpi('Capacité projet T2', cap + ' j-h', cap < D.CAP_NOMINAL ? `${D.CAP_NOMINAL} nominaux, moins l'absence de Nathalie` : 'nominale', 'a')}${kpi('Retenu', load + ' j-h', bar(load, cap, load > cap ? 'ko' : ''), load > cap ? 'k' : 'o')}${kpi('Marge', (cap - load) + ' j-h', '', cap - load < 0 ? 'k' : 'b')}</div>
  ${card('Demandes', `<div class="ld-tw"><table class="ld-t" data-st="pf"><thead><tr><th scope="col">Projet</th><th scope="col">Demandeur</th><th scope="col">Nature</th><th scope="col">Effort T2</th><th scope="col">Décision</th></tr></thead><tbody>
    ${D.PORTF.map(p => `<tr><td><b>${esc(p.id)}</b> ${esc(p.t)}</td><td>${esc(p.by)}</td><td>${pill(p.nat, p.nat === 'sécurité' ? 'ko' : p.nat === 'engagé' ? 'info' : '')}</td><td class="ld-n">${p.effort} j-h${p.reph ? `<small> (rephasé : ${p.reph})</small>` : ''}</td><td><select data-c="pf" data-x="${p.id}" aria-label="Décision ${esc(p.id)}">${opt(D.PF_STATES, L.pf[p.id])}</select></td></tr>`).join('')}
    </tbody></table></div>`)}
  ${card('Effort et nature', pfChart(L))}
  ${card('Règles d\'arbitrage', `<ul class="ld-dots"><li>Ce qui réduit un risque critique (sécurité, dette) passe d'abord ; le reporter revient à accepter le risque, ce qui appartient à la direction.</li><li>Une demande métier ne se refuse pas seul : on présente au comité de direction la capacité, les options et leur coût, il tranche.</li><li>Un projet engagé se rephase plutôt que de surcharger l'équipe : nouvelle date annoncée, périmètre inchangé.</li></ul>`)}`;
};

function pfChart(L) {
  const W = 560, H = 210, max = Math.max(...D.PORTF.map(p => p.effort)); const col = { 'sécurité': '#dc2626', 'engagé': '#2563eb', service: '#0d9488', 'métier': '#a16207' };
  return `<svg class="ld-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Effort par projet et décision"><line x1="150" y1="8" x2="150" y2="${H - 22}" stroke="currentColor" opacity=".25"/>
    ${D.PORTF.map((p, k) => { const y = 14 + k * 30; const w = Math.round(p.effort / max * 330); const e = D.pfEffort(L, p); const we = Math.round(e / max * 330);
      return `<text x="140" y="${y + 13}" text-anchor="end" font-size="12" fill="currentColor">${esc(p.id)} · ${esc(p.nat)}</text><rect x="150" y="${y}" width="${w}" height="18" rx="3" fill="${col[p.nat]}" opacity=".22"/><rect x="150" y="${y}" width="${we}" height="18" rx="3" fill="${col[p.nat]}"/><text x="${156 + w}" y="${y + 13}" font-size="12" fill="currentColor">${e}/${p.effort} j-h</text>`; }).join('')}
    <text x="150" y="${H - 6}" font-size="11" fill="currentColor" opacity=".7">Barre pleine : effort retenu au T2 · barre pâle : effort demandé</text></svg>`;
}

// ===================================================================== référentiel et journal
PAGES.ref = (V) => {
  const s = V.ui.q.refq || '';
  const sec = D.REF.map(([t, items]) => [t, items.filter(([k, v]) => !s || norm(k + ' ' + v).includes(norm(s)))]).filter(x => x[1].length);
  return `${h1('Référentiel', 'Règles appliquées par l\'outil : Code du travail, accord d\'entreprise d\'Aurora, contrat Ondalis, méthodes de reporting.')}
  ${card('', `<div class="ld-tools"><input type="search" data-k="refq" data-rr value="${esc(s)}" placeholder="Rechercher (repos, essai, marchandage…)" aria-label="Rechercher dans le référentiel"></div>${sec.map(([t, items]) => `<details class="ld-ref" open><summary>${esc(t)}</summary><dl class="ld-dl">${items.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></details>`).join('') || '<p>Aucun résultat.</p>'}`)}`;
};
PAGES.journal = (V) => {
  const L = V.L;
  return `${h1('Journal', 'Toutes les actions enregistrées dans l\'Espace manager, la plus récente en haut.')}${card('', L.log.length ? `<ol class="ld-log">${L.log.slice().reverse().map(e => `<li><span>${fmtDate(e.d)}</span><code>${esc(e.op)}</code><span>${esc(e.msg)}</span></li>`).join('')}</ol>` : '<p>Rien pour l\'instant.</p>')}`;
};

// ===================================================================== fenêtre modale (confirmation des actions sensibles)
function modalHTML(V) {
  const m = V.ui.modal; if (!m) return '';
  return `<div class="ld-mb" data-a="mclose"></div><div class="ld-modal" role="dialog" aria-modal="true" aria-labelledby="ld-mt"><header><h2 id="ld-mt">${esc(m.t)}</h2>${btn('', 'mclose', { i: 'x', title: 'Fermer' })}</header><div class="ld-mc">${m.h}</div><footer>${btn('Annuler', 'mclose', { data: 1 })}${btn(m.ok || 'Confirmer', 'mok', { pri: true })}</footer></div>`;
}
const confirm = (V, t, h, ok, run) => { V.ui.modal = { t, h, ok, run }; V.paint(); };

// ===================================================================== actions (boutons)
const ACT = {
  burger: (V) => { V.ui.nav = V.ui.nav == null ? V.root.classList.contains('narrow') : !V.ui.nav; V.paint(); },
  mclose: (V) => { V.ui.modal = null; V.paint(); },
  pop: (V, k) => { V.ui.pop = V.ui.pop === k ? null : k; V.paint(); const f = V.root.querySelector('.ld-menu [role=menuitem]'); if (V.ui.pop && f) f.focus(); },
  mok: (V) => { const m = V.ui.modal; V.ui.modal = null; if (m && m.run) m.run(); else V.paint(); },
  // formation
  tradd: (V) => { const f = V.ui.f.tr || {}; if (V.act('training.add', { tid: f.tid, pid: f.pid, date: f.date }, 'Inscription ajoutée au plan.')) { V.clear('tr'); V.paint(); } },
  trdel: (V, id) => V.act('training.remove', { id }, 'Inscription retirée.'),
  trsend: (V) => confirm(V, 'Transmettre le plan à RH', `<p>Le plan sera figé : ${V.L.training.items.length} inscription(s), ${eur(D.trainCost(V.L))} HT. Laura Bonnet l'intègre au plan de développement des compétences présenté au CSE.</p>`, 'Transmettre', () => V.act('training.send', {}, 'Plan transmis à RH.')),
  // astreintes
  ocpub: (V, q) => V.act('oncall.publish', { q }, `Planning ${q} publié.`),
  ocnotify: (V, q) => V.act('oncall.notify', { q }, 'Programmation individuelle envoyée.'),
  compsave: (V) => { const f = V.ui.f.comp || {}; if (V.act('oncall.comp', { patch: f }, 'Compensation enregistrée.')) { V.clear('comp'); V.paint(); } },
  // temps
  daysave: (V, x) => { const [pid, d] = x.split('|'); const key = `day.${pid}.${d}`; const f = V.ui.f[key] || {}; const cur = V.L.time.days[pid][d]; if (V.act('time.day', { pid, d, s: f.s || cur.s, e: f.e || cur.e, p: f.p != null ? f.p : cur.p }, 'Journée mise à jour.')) { V.clear(key); V.paint(); } },
  timerh: (V) => V.act('time.rh', {}, 'Écarts transmis à RH.'),
  recap: (V, pid) => V.act('time.recap', { pid, month: '2027-01' }, 'Récapitulatif remis.'),
  // entretiens
  objadd: (V, pid) => { const key = 'obj.' + pid; const f = V.ui.f[key] || {}; if (V.act('review.obj.add', { pid, lib: f.lib, target: f.target, due: f.due }, 'Objectif ajouté.')) { V.clear(key); V.paint(); } },
  objdel: (V, x) => { const [pid, k] = x.split(':'); V.act('review.obj.remove', { pid, k }, 'Objectif supprimé.'); },
  revhold: (V, pid) => V.act('review.hold', { pid }, 'Entretien réalisé.'),
  revshare: (V, pid) => V.act('review.share', { pid }, 'Compte rendu partagé et signé.'),
  prohold: (V) => V.act('pro.hold', { pid: 'lm' }, 'Entretien de parcours professionnel réalisé.'),
  procopy: (V) => V.act('pro.copy', { pid: 'lm' }, 'Copie remise.'),
  recadhold: (V) => V.act('recad.hold', { pid: 'hb' }, 'Entretien de recadrage réalisé.'),
  // recrutement
  jvalid: (V) => V.act('job.validate', {}, 'Fiche de poste validée.'),
  jreopen: (V) => V.act('job.reopen', {}, 'Fiche repassée en brouillon.'),
  adpub: (V) => V.act('ad.publish', {}, 'Annonce publiée.'),
  gridlock: (V) => V.act('grid.lock', {}, 'Grille verrouillée.'),
  choose: (V, id) => confirm(V, 'Retenir ce candidat', `<p>Une proposition d'embauche sera envoyée à <b>${esc(D.CANDS.find(c => c.id === id).name)}</b>.</p>`, 'Retenir', () => V.act('hire.choose', { id }, 'Proposition envoyée.')),
  letters: (V) => V.act('hire.letters', {}, 'Réponses envoyées.'),
  onbval: (V) => V.act('onb.validate', {}, 'Plan d\'intégration validé.'),
  // prestataire
  contest: (V) => V.act('report.contest', {}, 'Rapport contesté.'),
  pennotify: (V) => { const f = V.ui.f.pen || {}; V.act('pen.notify', { amount: f.amount, via: f.via }, 'Pénalités notifiées.'); },
  presfix: (V, id) => V.act('pres.fix', { id }, 'Correction enregistrée.'),
  copilsend: (V) => V.act('copil.send', {}, 'COPIL convoqué.'),
  revreq: (V) => { const f = V.ui.f.rev || {}; V.act('rev.request', { items: f.items || [], test: f.test }, 'Plan de réversibilité demandé.'); },
  // reporting
  tadd: (V) => { const f = V.ui.f.tadd || {}; if (!f.id) { V.toast('Choisis un indicateur.', 'ko'); return; } if (V.act('tile.add', { id: f.id }, 'Tuile ajoutée.')) { V.clear('tadd'); V.paint(); } },
  tdel: (V, id) => V.act('tile.remove', { id }, 'Tuile retirée.'),
  notesend: (V) => confirm(V, 'Envoyer la note au comité', '<p>La note et le tableau de bord seront figés et envoyés.</p>', 'Envoyer', () => V.act('note.send', {}, 'Note envoyée.')),
  // situations
  cstep: (V, id) => V.act('conflict.step', { id }, 'Étape réalisée.'),
  health: (V, id) => V.act('health.act', { id }, 'Fait.'),
  cnotesend: (V) => V.act('cnote.send', {}, 'Note envoyée à Karim.'),
  // congés
  lvok: (V, id) => V.act('leave.decide', { id, ok: true }, 'Congés validés.'),
  lvko: (V, id) => { const f = V.ui.f['lv.' + id] || {}; V.act('leave.decide', { id, ok: false, motif: f.motif, alt: f.alt }, 'Refus motivé envoyé.'); },
};

// ===================================================================== actions (changement de valeur)
const toggleIn = (arr, v, on) => on ? [...new Set(arr.concat(v))] : arr.filter(x => x !== v);
const CH = {
  spof: (V, kid, el) => V.act('spof.flag', { kid, on: el.checked }, el.checked ? 'Inscrite au registre.' : 'Retirée du registre.'),
  mitig: (V, kid, el) => { if (el.value) V.act('spof.mitig', { kid, m: el.value }, 'Mesure enregistrée.'); },
  alloc: (V, x, el) => { const [pid, a] = x.split(':'); V.act('alloc.set', { pid, act: a, v: el.value }); },
  ocassign: (V, w, el) => V.act('oncall.assign', { w, pid: el.value }),
  esc: (V, k, el) => V.act('oncall.esc', { k, v: el.value }),
  seg: (V, x, el) => { const [iv, k] = x.split(':'); V.act('time.seg', { iv, k, tte: el.checked }); },
  ack: (V, id, el) => { if (el.value) V.act('time.ack', { id, action: el.value }, 'Écart consigné.'); },
  tcomp: (V, pid, el) => { if (el.value) V.act('time.comp', { pid, v: el.value }, 'Compensation enregistrée.'); },
  idle: (V, v) => V.act('time.idle', { v }, 'Paramètre enregistré.'),
  theme: (V, x, el) => { const [pid, t] = x.split(':'); V.act('review.theme', { pid, t, on: el.checked }); },
  proset: (V, f, el) => V.act('pro.set', { pid: 'lm', patch: { [f]: el.value } }),
  proinfo: (V, k, el) => V.act('pro.set', { pid: 'lm', patch: { info: toggleIn(V.L.reviews.pro.lm.info, k, el.checked) } }),
  proeval: (V, k, el) => V.act('pro.set', { pid: 'lm', patch: { eval: el.checked } }),
  rfact: (V, k, el) => V.act('recad.set', { pid: 'hb', patch: { facts: toggleIn(V.L.reviews.recad.hb.facts, k, el.checked) } }),
  rexp: (V, k, el) => V.act('recad.set', { pid: 'hb', patch: { expect: toggleIn(V.L.reviews.recad.hb.expect, k, el.checked) } }),
  rformat: (V, f, el) => V.act('recad.set', { pid: 'hb', patch: { format: el.value } }),
  rfollow: (V, f, el) => V.act('recad.set', { pid: 'hb', patch: { follow: el.value } }),
  jmis: (V, k, el) => V.act('job.set', { patch: { missions: toggleIn(V.L.hiring.job.missions, k, el.checked) } }),
  jset: (V, f, el) => V.act('job.set', { patch: { [f]: f === 'trial' ? +el.value : el.value } }),
  snip: (V, id, el) => V.act('ad.snip', { id, on: el.checked }),
  gridw: (V, id, el) => V.act('grid.set', { id, w: el.value }),
  onb: (V, id, el) => V.act('onb.toggle', { id, on: el.checked }),
  parrain: (V, x, el) => V.act('onb.parrain', { pid: el.value }),
  tkprio: (V, id, el) => V.act('tk.qual', { id, prio: el.value }),
  tkexcl: (V, id, el) => V.act('tk.qual', { id, excl: el.value === '1' }),
  copildate: (V, f, el) => V.act('copil.set', { patch: { date: el.value } }),
  copilwho: (V, k, el) => V.act('copil.set', { patch: { who: toggleIn(V.L.vendor.copil.who, k, el.checked) } }),
  copilitem: (V, k, el) => V.act('copil.set', { patch: { items: toggleIn(V.L.vendor.copil.items, k, el.checked) } }),
  revitem: (V, k, el) => { const f = V.F('rev'); f.items = toggleIn(f.items || V.L.vendor.rev.items || [], k, el.checked); V.paint(); },
  tval: (V, id, el) => V.act('tile.val', { id, v: el.value }),
  rtop: (V, id, el) => V.act('risk.top', { id, on: el.checked }),
  nh: (V, k) => V.act('note.set', { patch: { h: k } }),
  nd: (V, k) => V.act('note.set', { patch: { dec: k } }),
  nmsg: (V, k, el) => V.act('note.set', { patch: { msgs: toggleIn(V.L.report.note.msgs, k, el.checked) } }),
  nto: (V, k, el) => V.act('note.set', { patch: { to: toggleIn(V.L.report.note.to, k, el.checked) } }),
  pf: (V, id, el) => V.act('pf.set', { id, state: el.value }, `${id} : ${el.value}.`),
  cnote: (V, k, el) => V.act('cnote.set', { patch: { items: toggleIn(V.L.crisis.note.items, k, el.checked) } }),
  cnoteto: (V, f, el) => V.act('cnote.set', { patch: { to: el.value } }),
};
})(typeof window !== 'undefined' ? window : globalThis);

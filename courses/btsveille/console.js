/* Uptime · BTS SIO, btsveille — console « Mon espace pro » : apprendre, faire sa veille, se présenter (outil d'exercice, sans marque réelle).
   Cadre repris du cours « Piloter une équipe » (navigation, fil d'Ariane, tri, notifications), pages neuves.
   Monté par ENGINE.consoles(L).mount(el, ctx). Toute mutation passe par D.act puis ctx.changed(). Classes préfixées .bv- (course.css). */
(function (G) {
'use strict';
const D = G.BV, U = D.util; const { esc, DT, norm, plur, clone } = U;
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
  rss: P('M5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14') + '<circle cx="6" cy="18" r="1.4"/>', star: P('m12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.2-5.6 3.2 1.3-6.2L3 9.5l6.3-.7z'), folder: P('M3 6h7l2 2h9v11H3z'), eye: P('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z') + '<circle cx="12" cy="12" r="3"/>', web: '<circle cx="12" cy="12" r="9"/>' + P('M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'), pen: P('m4 20 1-5L16 4l4 4L9 19z'), down: P('m6 9 6 6 6-6'), target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', tool: P('M14 6a4 4 0 0 0-5 5L3 17l4 4 6-6a4 4 0 0 0 5-5l-3 3-3-3z'), case: '<rect x="3" y="7" width="18" height="13" rx="2"/>' + P('M9 7V4h6v3M3 12h18'),
  search: '<circle cx="11" cy="11" r="6"/>' + P('m20 20-4.5-4.5'), menu: P('M4 6h16M4 12h16M4 18h16'), x: P('M6 6l12 12M18 6 6 18'), plus: P('M12 5v14M5 12h14'), trash: P('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'),
  ok: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), warn: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), err: '<circle cx="12" cy="12" r="9"/>' + P('m9 9 6 6M15 9l-6 6'), info: '<circle cx="12" cy="12" r="9"/>' + P('M12 11v6M12 7.5h.01'),
  send: P('M3 11 21 3l-8 18-2-8z'), lock: '<rect x="5" y="11" width="14" height="10" rx="2"/>' + P('M8 11V7a4 4 0 0 1 8 0v4'), mail: '<rect x="3" y="5" width="18" height="14" rx="2"/>' + P('m3 7 9 6 9-6'), cal: '<rect x="3" y="5" width="18" height="16" rx="2"/>' + P('M3 10h18M8 3v4M16 3v4'),
  bell: P('M6 16V11a6 6 0 0 1 12 0v5l2 2H4z') + P('M10 21h4'), help: '<circle cx="12" cy="12" r="9"/>' + P('M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01'), chev: P('m6 9 6 6 6-6'),
  sort: P('m8 9 4-4 4 4M8 15l4 4 4-4'), up: P('m6 15 6-6 6 6'),
  doc: P('M6 3h9l4 4v14H6z') + P('M14 3v5h5') + P('M9 13h7M9 17h5'), flag: P('M5 21V4h11l-2 4 2 4H5'), shield: P('M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z'),
};
const ic = (n, c = '') => `<svg class="bv-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = '<svg class="bv-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity=".16"/><path d="M8 23V10l8 7 8-7v13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ===================================================================== navigation
// Le troisième nombre d'un élément = première étape où il apparaît : le menu grandit avec le cours, un débutant ne voit pas vingt entrées d'un coup.
const NAV = [
  { k: 'home', t: 'Accueil', i: 'home' },
  { sec: 'Apprendre', items: [['metiers', 'Métiers', 'case', 1], ['pos', 'Où j\'en suis', 'gauge', 1], ['besoins', 'Mes besoins', 'target', 1], ['env', 'Mon environnement', 'tool', 2], ['journal', 'Mon journal', 'book', 2]] },
  { sec: 'Veille', items: [['search', 'Recherche', 'search', 3], ['reader', 'Lecteur de flux', 'rss', 4], ['feeds', 'Abonnements', 'folder', 4], ['alerts', 'Alertes', 'bell', 4], ['fiches', 'Fiches de veille', 'doc', 5], ['bulletin', 'Bulletin', 'send', 5]] },
  { sec: 'Se présenter', items: [['offre', 'Offre d\'immersion', 'flag', 6], ['cv', 'CV', 'badge', 6], ['lettre', 'Lettre', 'pen', 6], ['cand', 'Candidature', 'mail', 6], ['profil', 'Profil professionnel', 'users', 7], ['traces', 'Mes traces en ligne', 'web', 7]] },
  { sec: 'Portfolio', items: [['notes', 'Traces gardées', 'list', 1], ['port', 'Réalisations', 'grid', 8], ['synth', 'Tableau de synthèse', 'cap', 8], ['publier', 'Publication', 'lock', 8], ['projet', 'Mon projet', 'chart', 8], ['oral', 'Oral blanc', 'chat', 8]] },
  { sec: 'Aide', items: [['memo', 'Mémo', 'help', 1], ['hist', 'Historique', 'clock', 1]] },
];
const TITLES = { home: 'Accueil' }; const FROM = { home: 1 }; NAV.forEach(n => (n.items || []).forEach(([k, t, , f]) => { TITLES[k] = t; FROM[k] = f; }));

// ===================================================================== petits composants
const btn = (t, a, o = {}) => `<button type="button" class="bv-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const lk = (t, go) => `<a href="javascript:void 0" class="bv-lk" data-go="${esc(go)}">${t}</a>`;
const pill = (t, k = '') => `<span class="bv-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="bv-ban ${k}" role="${k === 'ko' ? 'alert' : 'note'}">${ic(k === 'ok' ? 'ok' : k === 'ko' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="bv-card ${o.cls || ''}">${t ? `<header class="bv-ch"><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="bv-cb">${body}</div></section>`;
const kpi = (label, val, sub, k = '') => `<div class="bv-kpi ${k}"><small>${esc(label)}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const fld = (label, inner, hint) => `<label class="bv-f"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const opt = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
const av = (n, sm) => `<span class="bv-av ${sm ? 'sm' : ''} h${(n.charCodeAt(0) + n.length) % 6}" aria-hidden="true">${esc(n.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase())}</span>`;
const chk = (on, a, x, label, o = {}) => `<label class="bv-chk ${o.cls || ''}"><input type="checkbox" data-c="${a}" data-x="${esc(x)}" ${on ? 'checked' : ''} ${o.dis ? 'disabled' : ''}><span>${label}</span></label>`;
const issues = list => list.length ? `<ul class="bv-iss">${list.map(t => `<li>${ic('warn')}<span>${esc(t)}</span></li>`).join('')}</ul>` : ban('ok', 'Rien à redire.');
const tabs = (list, cur) => `<div class="bv-tabs" role="tablist">${list.map(([go, t, n]) => `<button type="button" role="tab" class="${cur === go ? 'on' : ''}" aria-selected="${cur === go}" data-go="${go}">${esc(t)}${n ? `<em>${n}</em>` : ''}</button>`).join('')}</div>`;
const bar = (v, max, k = '') => { const p = Math.max(0, Math.min(100, max ? v / max * 100 : 0)); return `<span class="bv-bar ${k}" role="img" aria-label="${Math.round(p)} %"><i style="width:${p}%"></i></span>`; };
const fmtDate = s => `<span class="bv-d">${esc(DT.fr(s))}</span>`;

// ===================================================================== montage
D.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { f: {}, q: {}, rev: {}, modal: null, toasts: [], nav: null, gq: '', pop: null, sort: {} };
  const root = document.createElement('div'); root.className = 'bv-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  const emit = () => ctx.setUrl && ctx.setUrl('espace.aurora-sport.fr/#' + L.ui.route);
  V.go = r => { ui.modal = null; ui.pop = null; L.ui.route = r; D.visit(L, r); render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.bv-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, okMsg) => { try { const r = D.act(L, op, a); if (okMsg) V.toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'ok'); ctx.changed && ctx.changed(); render(); return r === undefined ? true : r; } catch (e) { if (!e.bv) console.error(e); V.toast(esc(e.message), 'ko'); render(); return undefined; } };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'ko' ? 8000 : 4000); };
  V.F = key => (ui.f[key] = ui.f[key] || {});
  V.fv = (key, f, d) => { const o = ui.f[key]; return o && o[f] !== undefined ? o[f] : d; };
  V.clear = key => { delete ui.f[key]; };
  V.paint = () => render();
  function paintToasts() { const t = root.querySelector('.bv-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="bv-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  function badgeFor(k) {
    let n = 0;
    if (k === 'reader') n = D.inbox(L).filter(a => !L.read[a.id]).length;
    if (k === 'traces') n = D.TRACES.filter(t => !L.trace[t.id]).length;
    if (k === 'profil') n = D.visIssues(L).length;
    return n ? `<em class="bv-nb" aria-label="${n} à traiter">${n}</em>` : '';
  }
  function navHTML() {
    const cur = L.ui.route.split('/')[0];
    const item = (k, t, i) => `<button type="button" class="bv-ni ${cur === k ? 'on' : ''}" data-go="${k}" ${cur === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${esc(t)}</span>${badgeFor(k)}</button>`;
    return NAV.map(n => { if (!n.sec) return item(n.k, n.t, n.i); const it = n.items.filter(x => x[3] <= L.n); return it.length ? `<div class="bv-nsec"><p>${esc(n.sec)}</p>${it.map(([k, t, i]) => item(k, t, i)).join('')}</div>` : ''; }).join('');
  }
  function topHTML() {
    const res = ui.gq.trim().length >= 2 ? find(L, ui.gq) : null;
    return `<header class="bv-top"><button type="button" class="bv-ib bv-burger" data-a="burger" aria-label="Menu">${ic('menu')}</button>
      <div class="bv-brand" data-go="home">${LOGO}<b>Mon espace pro</b></div><span class="bv-sim" title="Outil d'exercice : personnes, sites et articles fictifs">Exercice</span>
      <div class="bv-gs">${ic('search')}<input type="search" data-k="__gs" value="${esc(ui.gq)}" placeholder="Trouver une page, un métier, un flux" aria-label="Recherche dans l'espace" autocomplete="off">
      ${res ? `<div class="bv-gsr" role="listbox">${res.length ? res.map(([k, t, go]) => `<button type="button" role="option" data-go="${esc(go)}"><small>${esc(k)}</small><span>${esc(t)}</span></button>`).join('') : '<p>Aucun résultat.</p>'}</div>` : ''}</div>
      <div class="bv-topr"><span class="bv-date" title="Date simulée">${ic('cal')}<span>${esc(DT.long(L.today))}</span></span>${popHTML()}</div></header>`;
  }
  function popHTML() {
    const al = D.todo(L), n = al.length;
    return `<div class="bv-pop"><button type="button" class="bv-ib bv-tb" data-a="pop" data-x="notif" aria-haspopup="true" aria-expanded="${ui.pop === 'notif'}" title="À faire" aria-label="À faire${n ? ` (${n})` : ''}">${ic('bell')}${n ? `<em class="bv-dot">${n}</em>` : ''}</button>
      ${ui.pop === 'notif' ? `<div class="bv-menu bv-notif" role="menu"><header><b>À faire</b><small>${n ? plur(n, 'point') : 'Tout est à jour'}</small></header>${n ? al.map(a => `<button type="button" role="menuitem" class="${a.k}" data-go="${esc(a.go)}">${ic(a.k === 'ko' ? 'err' : a.k === 'warn' ? 'warn' : 'info')}<span>${esc(a.x)}</span></button>`).join('') : '<p>Rien en attente.</p>'}</div>` : ''}</div>
      <div class="bv-pop"><button type="button" class="bv-me" data-a="pop" data-x="me" aria-haspopup="true" aria-expanded="${ui.pop === 'me'}">${av('Camille Arnaud')}<span class="bv-mel"><b>Camille Arnaud</b><small>Alternance, Aurora</small></span>${ic('chev')}</button>
      ${ui.pop === 'me' ? `<div class="bv-menu bv-acct" role="menu"><header>${av('Camille Arnaud')}<div><b>Camille Arnaud</b><small>${esc(D.PEOPLE.me.note)}</small></div></header><button type="button" role="menuitem" data-go="notes">${ic('list')}<span>Mes traces gardées</span></button><button type="button" role="menuitem" data-go="hist">${ic('clock')}<span>Historique de mes actions</span></button><button type="button" role="menuitem" data-go="memo">${ic('help')}<span>Mémo du vocabulaire</span></button></div>` : ''}</div>`;
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae) && ae.dataset && ae.dataset.k) { fsel = `[data-k="${ae.dataset.k}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } }
    const sc = (root.querySelector('.bv-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 860; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 540);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { page = PAGE(V); } catch (e) { console.error(e); page = `<div class="bv-pg">${ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message))}</div>`; }
    root.innerHTML = `${topHTML()}<div class="bv-body ${navOpen ? '' : 'navc'}"><nav class="bv-nav" aria-label="Navigation">${navHTML()}</nav>${narrow && navOpen ? '<div class="bv-scrim" data-a="burger"></div>' : ''}<main class="bv-main">${page}</main></div>${ui.modal ? modalHTML(V) : ''}<div class="bv-toasts" aria-live="polite"></div>`;
    paintToasts(); applySort(); const m = root.querySelector('.bv-main'); if (m) m.scrollTop = sc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
    if (ui.modal) { const d = root.querySelector('.bv-modal [data-autofocus], .bv-modal button'); if (d && !root.querySelector('.bv-modal').contains(document.activeElement)) d.focus(); }
  }
  root.addEventListener('click', e => {
    const th = e.target.closest('table[data-st] thead th[data-si]');
    if (th && root.contains(th)) { const st = th.closest('table').dataset.st, i = +th.dataset.si, o = ui.sort[st]; ui.sort[st] = { i, d: o && o.i === i ? -o.d : 1 }; applySort(); return; }
    const g = e.target.closest('[data-go]'); const a = e.target.closest('[data-a]');
    if (ui.pop && !e.target.closest('.bv-pop')) { ui.pop = null; if (!a && !g) { render(); return; } }
    if (a && root.contains(a) && !a.disabled && a.tagName !== 'SELECT' && a.type !== 'checkbox' && a.type !== 'radio') { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (g && root.contains(g)) { e.preventDefault(); ui.gq = ''; if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); }
  });
  // Texte libre (data-w) : l'état est mis à jour à chaque frappe, la page se redessine après une pause, jamais pendant un clic.
  let typing = null, down = false;
  const settle = () => { clearTimeout(typing); typing = setTimeout(() => { if (down) { settle(); return; } ctx.changed && ctx.changed(); render(); }, 700); };
  root.addEventListener('pointerdown', () => { down = true; }); const up = () => { setTimeout(() => { down = false; }, 30); }; root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('pointerleave', up);
  root.addEventListener('input', e => { const t = e.target; if (t.dataset.w) { try { WR[t.dataset.w](L, t.dataset.x, t.dataset.f, t.value); } catch (x) { if (!x.bv) console.error(x); } const c = t.parentElement.querySelector('.bv-count'); if (c) c.textContent = plur(t.value.trim().length, 'caractère'); settle(); return; } if (!t.dataset.k) return; store(t); if (t.dataset.k === '__gs' || t.dataset.rr != null) render(); });
  root.addEventListener('change', e => {
    const t = e.target; if (t.dataset.w) { ctx.changed && ctx.changed(); return; } if (t.dataset.k) { store(t); if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio' || t.dataset.rr != null) render(); }
    if (t.dataset.c) { const f = CH[t.dataset.c]; if (f) f(V, t.dataset.x, t); }
  });
  root.addEventListener('keydown', e => {
    // Raccourcis habituels des lecteurs de flux : J article suivant, K précédent, S favori.
    if (L.ui.route.startsWith('reader') && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && /^[jks]$/i.test(e.key)) {
      const all = D.inbox(L), id = L.ui.route.split('/')[1], i = all.findIndex(a => a.id === id), k = e.key.toLowerCase(); e.preventDefault(); e.stopPropagation();
      if (k === 's') { if (i >= 0) V.act('art.star', { id }); } else { const n = all[k === 'j' ? i + 1 : Math.max(0, i - 1)]; if (n) { V.go('reader/' + n.id); const b = root.querySelector('.bv-list .on'); if (b) b.focus(); } } return;
    }
    if (e.key === 'Escape') { if (ui.modal) { ui.modal = null; render(); } else if (ui.pop) { const k = ui.pop; ui.pop = null; render(); const b = root.querySelector(`[data-a="pop"][data-x="${k}"]`); if (b) b.focus(); } else if (ui.gq) { ui.gq = ''; render(); } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.si != null) { e.preventDefault(); e.target.click(); const st = e.target.closest('table').dataset.st, i = e.target.dataset.si; const h = root.querySelector(`table[data-st="${st}"] th[data-si="${i}"]`); if (h) h.focus(); }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.k === '__gs') { const b = root.querySelector('.bv-gsr [data-go]'); if (b) b.click(); }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) { const b = root.querySelector(`[data-a="${e.target.dataset.enter}"]`); if (b) { e.preventDefault(); b.click(); } }
  });
  // Tri des tableaux marqués data-st : en-têtes cliquables, ordre gardé dans ui.sort (interface seulement, rien dans L).
  function applySort() {
    root.querySelectorAll('table[data-st]').forEach(t => {
      const ths = t.querySelectorAll('thead th'); const s = ui.sort[t.dataset.st];
      ths.forEach((h, i) => { if (!h.textContent.trim() || h.classList.contains('ns')) return; h.dataset.si = i; h.tabIndex = 0; h.classList.add('bv-so'); h.setAttribute('aria-sort', s && s.i === i ? (s.d > 0 ? 'ascending' : 'descending') : 'none'); if (!h.querySelector('.bv-sa')) h.insertAdjacentHTML('beforeend', `<span class="bv-sa" aria-hidden="true">${ic(s && s.i === i ? 'up' : 'sort')}</span>`); });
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
  return { go: r => { L.ui.route = r; ui.modal = null; render(); emit(); }, destroy() { clearTimeout(typing); clearInterval(ui.ti); try { ro && ro.disconnect(); } catch (e) { /* rien */ } }, V };
};

// ---------------------------------------------------------------- clés de tri : dates JJ/MM/AAAA, nombres, sinon texte
function sortKey(txt) {
  const t = String(txt || '').replace(/\s+/g, ' ').trim(); let m;
  if ((m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t))) return [0, +(m[3] + m[2] + m[1])];
  if ((m = /^(\d+([,.]\d+)?)\b/.exec(t))) return [0, +m[1].replace(',', '.')];
  return [t === '—' || t === '' ? 2 : 1, norm(t)];
}
const cellText = c => { const f = c.querySelector('select, input:not([type=checkbox]):not([type=radio])'); return f ? (f.tagName === 'SELECT' ? (f.selectedOptions[0] || {}).textContent || '' : f.value) : c.textContent; };
const cmp = (a, b) => a[0] !== b[0] ? a[0] - b[0] : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;

// ===================================================================== routeur
function PAGE(V) {
  const p = V.L.ui.route.split('/'); const k = PAGES[p[0]] ? p[0] : 'home';
  if ((FROM[k] || 1) > V.L.n) return `<div class="bv-pg">${ban('info', `Cette page s'ouvre plus tard dans le cours. ${lk('Revenir à l\'accueil', 'home')}`)}</div>`;
  const body = PAGES[k](V, p[1], p[2]); const on = /<button type="button" role="tab" class="on"[^>]*>([^<]+)/.exec(body);
  return `<div class="bv-pg ${k === 'reader' ? 'full' : ''}">${crumbs(V, p, on && on[1])}${body}</div>`;
}
const unesc = h => String(h).replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function crumbs(V, p, tabLabel) {
  if (p[0] === 'home' || !TITLES[p[0]]) return '';
  const nm = { metiers: x => (D.job(x) || {}).t, search: x => (D.page(x) || {}).h, reader: x => (D.art(x) || {}).t, fiches: x => (V.L.fiches.find(f => f.id === x) || {}).t, port: x => (x === 'apercu' ? 'Vu par le jury' : (D.DOSS.find(d => d.id === x) || {}).t) }[p[0]];
  const sub = p[1] ? ((nm && nm(p[1])) || (tabLabel ? unesc(tabLabel) : 'Détail')) : '';
  return `<nav class="bv-crumbs" aria-label="Fil d'Ariane">${lk('Accueil', 'home')}<span>›</span>${p[1] ? lk(TITLES[p[0]], p[0]) : `<b>${esc(TITLES[p[0]])}</b>`}${p[1] ? `<span>›</span><b>${esc(sub)}</b>` : ''}</nav>`;
}
const h1 = (t, sub, right = '') => `<div class="bv-h1"><div><h1>${esc(t)}</h1>${sub ? `<p class="bv-sub">${sub}</p>` : ''}</div>${right ? `<div class="bv-h1r">${right}</div>` : ''}</div>`;
const PAGES = {};

// ===================================================================== écritures : champ -> action du modèle
const WR = {
  need: (L, x, f, v) => D.act(L, 'need.set', { sid: x, patch: { [f]: v } }),
  fiche: (L, x, f, v) => D.act(L, 'fiche.set', { id: x, patch: { [f]: v } }),
  bull: (L, x, f, v) => D.act(L, 'bull.set', { patch: { [f]: v } }),
  cv: (L, x, f, v) => D.act(L, 'cv.set', { patch: { [f]: v } }),
  line: (L, x, f, v) => D.act(L, 'cv.line', { id: x, patch: { [f]: v } }),
  letter: (L, x, f, v) => D.act(L, 'letter.set', { patch: { [f]: v } }),
  apply: (L, x, f, v) => D.act(L, 'apply.set', { patch: { [f]: v } }),
  prof: (L, x, f, v) => D.act(L, 'prof.set', { patch: { [f]: v } }),
  real: (L, x, f, v) => D.act(L, 'real.set', { id: x, patch: { [f]: v } }),
  env: (L, x, f, v) => D.act(L, 'env.set', { patch: { [f]: v } }),
  eval: (L, x, f, v) => D.act(L, 'eval.set', { id: x, patch: { [f]: v } }),
  plan: (L, x, f, v) => D.act(L, 'plan.set', { day: x, [f]: v }),
  pos: (L, x, f, v) => D.act(L, 'pos.set', { sid: x, lv: v }),
  folder: (L, x, f, v) => D.act(L, 'feed.folder', { id: x, folder: v }),
  vis: (L, x, f, v) => D.act(L, 'prof.vis', { k: x, v }),
  trace: (L, x, f, v) => D.act(L, 'trace.set', { id: x, v }),
  gap: (L, x, f, v) => D.act(L, 'gap.set', { c: x, v }),
  proj: (L, x, f, v) => D.act(L, 'proj.set', { k: f, v }),
  site: (L, x, f, v) => D.act(L, 'site.set', { access: v }),
  oral: (L, x, f, v) => D.act(L, 'oral.set', { id: x, patch: { [f]: v } }),
  answer: (L, x, f, v) => D.act(L, 'answer.set', { id: v }),
  cvskill: (L, x, f, v) => D.act(L, 'cv.skill', { id: x, lv: +v }),
};
const doB = (t, op, a, o = {}) => `<button type="button" class="bv-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" data-a="do" data-op="${op}" data-arg="${esc(JSON.stringify(a || {}))}" ${o.ok ? `data-ok="${esc(o.ok)}"` : ''} ${o.go2 ? `data-go2="${esc(o.go2)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.on != null ? `aria-pressed="${!!o.on}"` : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const low1 = t => t.charAt(0).toLowerCase() + t.slice(1);
const count = v => `<em class="bv-count">${plur(String(v || '').trim().length, 'caractère')}</em>`;
const ta = (w, x, f, v, o = {}) => `<div class="bv-f big"><label for="bv-${w}-${x}-${f}"><span>${o.t}</span>${o.h ? `<small>${o.h}</small>` : ''}</label><textarea id="bv-${w}-${x}-${f}" rows="${o.rows || 3}" data-w="${w}" data-x="${x}" data-f="${f}" data-k="${w}|${x}-${f}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}>${esc(v)}</textarea>${count(v)}</div>`;
const inp = (w, x, f, v, o = {}) => `<label class="bv-f"><span>${o.t}</span><input type="${o.type || 'text'}" data-w="${w}" data-x="${x}" data-f="${f}" data-k="${w}|${x}-${f}" value="${esc(v)}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} autocomplete="off">${o.h ? `<small>${o.h}</small>` : ''}</label>`;
const sel = (w, x, f, list, v, o = {}) => { const s = `<select data-c="sel" data-op="${w}" data-x="${x}" data-f="${f}" data-k="${w}|${x}-${f}" ${o.lab ? `aria-label="${esc(o.lab)}"` : ''}>${opt(list, v, o.empty === undefined ? 'Choisir…' : o.empty)}</select>`; return o.t ? fld(o.t, s, o.h) : s; };
const radios = (w, x, f, list, v) => `<div class="bv-rad" role="radiogroup">${list.map(([k, t, h]) => `<label class="${v === k ? 'on' : ''}"><input type="radio" name="bv-${w}-${x}-${f}" value="${esc(k)}" data-c="rad" data-op="${w}" data-x="${x}" data-f="${f}" ${v === k ? 'checked' : ''}><span>${esc(t)}${h ? `<small>${esc(h)}</small>` : ''}</span></label>`).join('')}</div>`;
// Relecture à la demande : l'apprenant écrit d'abord, puis demande l'avis de Léa. Une fois ouverte, la liste suit ses corrections.
const review = (V, key, list, good) => V.ui.rev[key] ? card(`${av('Léa Martin', 1)} L'avis de Léa`, list.length ? issues(list) : ban('ok', good || 'C\'est bon pour moi.'), { cls: 'bv-lea' }) : `<div class="bv-fa">${btn('Demander l\'avis de Léa', 'rev', { x: key, i: 'chat' })}</div>`;
const facts = (list) => `<ul class="bv-facts">${list.map(f => `<li><time>${esc(DT.fr(f.d))}</time><span>${esc(f.t)}</span></li>`).join('')}</ul>`;
const lvDots = (n, max = 3) => `<span class="bv-lvd" role="img" aria-label="niveau ${n} sur ${max}">${[1, 2, 3].slice(0, max).map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
function find(L, q) {
  const n = norm(q), out = []; const add = (k, t, go) => { if (out.length < 9 && norm(t).includes(n)) out.push([k, t, go]); };
  Object.entries(TITLES).forEach(([k, t]) => { if ((FROM[k] || 1) <= L.n) add('Page', t, k); }); D.JOBS.forEach(j => add('Métier', j.t, 'metiers/' + j.id));
  if (L.n >= 4) { D.FEEDS.forEach(f => add('Flux', f.t, 'feeds')); D.inbox(L).forEach(a => add('Article', a.t, 'reader/' + a.id)); } if (L.n >= 5) L.fiches.forEach(f => add('Fiche', f.t, 'fiches/' + f.id)); return out;
}

// ===================================================================== accueil
PAGES.home = V => {
  const L = V.L, td = D.todo(L); const posN = Object.keys(L.pos).length; const unread = D.inbox(L).filter(a => !L.read[a.id]).length;
  const tiles = [['Métier visé', L.target ? esc(D.job(L.target).t) : 'Pas encore choisi', L.target ? `${D.gaps(L).filter(g => g.gap > 0).length} écarts à combler` : 'commence par là', 'metiers', L.target ? 'o' : 'w'],
    ['Compétences évaluées', `${posN} / ${D.SKILLS.length}`, `${plur(L.needs.length, 'besoin')} de formation`, 'pos', posN === D.SKILLS.length ? 'o' : '']];
  if (L.n >= 2) tiles.push(['Ma semaine', `${D.planStats(L).total} min`, `${plur(D.planStats(L).n, 'séance')} prévue${D.planStats(L).n > 1 ? 's' : ''}`, 'env/plan', D.planIssues(L).length ? 'w' : 'o']);
  if (L.n >= 4) tiles.push(['Veille', `${String(D.load(L)).replace('.', ',')} min/jour`, `${plur(unread, 'article')} à lire`, 'reader', D.load(L) > 20 ? 'w' : 'o']);
  if (L.n >= 6) tiles.push(['Candidature', L.apply.sent ? 'Envoyée' : 'À envoyer', L.apply.sent ? 'le ' + DT.fr(L.apply.sent) : 'avant le ' + DT.fr(D.OFFER.limit), 'offre', L.apply.sent ? 'o' : 'w']);
  tiles.push(['Portfolio', plur(Object.keys(L.keep).length, 'trace'), L.site.on ? 'publié' : 'en préparation', 'notes', '']);
  return `${h1('Bonjour Camille', `${esc(DT.long(L.today))} · ton espace pour apprendre, te tenir au courant et te présenter`)}
  <div class="bv-kpis">${tiles.map(([a, b, c, go, k]) => `<button type="button" class="bv-kpi ${k}" data-go="${go}"><small>${a}</small><b>${b}</b><span>${c}</span></button>`).join('')}</div>
  <div class="bv-g2">${card('À faire', td.length ? `<ul class="bv-al">${td.map(a => `<li class="${a.k}">${ic(a.k === 'ko' ? 'err' : a.k === 'warn' ? 'warn' : 'info')}<span>${esc(a.x)}</span>${lk('Ouvrir', a.go)}</li>`).join('')}</ul>` : ban('ok', 'Rien en attente. C\'est le bon moment pour relire tes cartes.'))}
  ${card('Le carnet de Camille', `<p class="bv-muted">Ce que tu as vraiment fait depuis septembre. Tout ce que tu écriras ici doit s'appuyer sur ces lignes.</p>${facts(D.FACTS.slice(-5).reverse())}${lk('Voir tout le carnet', 'pos')}`)}</div>
  ${dates(L)}
  ${ban('info', 'Camille est ton double d\'exercice. N\'écris jamais tes vraies coordonnées dans cet espace. Et tu ne peux rien casser : le bouton « Réinitialiser » de la mission remet tout à zéro.')}`;
};

// Frise des échéances : la distance entre deux points est proportionnelle au temps qui les sépare.
function dates(L) {
  const ds = D.dates(L); if (!ds.length) return '';
  const end = Math.max(30, DT.diff(L.today, ds[ds.length - 1][0])); const pos = d => Math.round(DT.diff(L.today, d) / end * 100);
  return card('Mes échéances', `<div class="bv-line-t" aria-hidden="true"><i class="now"></i>${ds.map(([d]) => `<i style="left:${pos(d)}%"></i>`).join('')}</div><ul class="bv-tl">${ds.map(([d, t, go]) => `<li>${fmtDate(d)}<span>${esc(t)}</span><small>${DT.diff(L.today, d) ? 'dans ' + plur(DT.diff(L.today, d), 'jour') : 'aujourd\'hui'}</small>${lk('Voir', go)}</li>`).join('')}</ul>`);
}

// ===================================================================== métiers
PAGES.metiers = (V, id) => {
  const L = V.L; if (id && D.job(id)) return jobPage(V, D.job(id));
  const fam = V.ui.q.fam || '', only = !!V.ui.q.only; const list = D.JOBS.filter(j => (!fam || j.fam === fam) && (!only || j.acc.startsWith('Dès le BTS')));
  return `${h1('Métiers de l\'informatique', 'Douze métiers, six familles. Ouvre une fiche pour voir une journée type et ce qu\'on attend à l\'entrée.')}
  <div class="bv-tools"><label class="bv-f"><span>Famille</span><select data-k="fam" data-rr>${opt(Object.entries(D.FAMS), fam, 'Toutes les familles')}</select></label><label class="bv-chk"><input type="checkbox" data-k="only" ${only ? 'checked' : ''}><span>Accessibles dès le BTS</span></label><span class="bv-cnt">${plur(list.length, 'métier')}</span></div>
  <div class="bv-jobs">${list.map(j => `<button type="button" class="bv-job f-${j.fam} ${L.target === j.id ? 'on' : ''}" data-go="metiers/${j.id}"><small>${esc(D.FAMS[j.fam])}</small><b>${esc(j.t)}</b><span>${esc(j.acc)}</span>${L.target === j.id ? pill('Métier visé', 'ok') : ''}</button>`).join('')}</div>
  ${compareCard(V)}`;
};
// Comparer deux métiers côte à côte : ce qui change dans la journée et dans les compétences attendues.
function compareCard(V) {
  const a = D.job(V.ui.q.cmpa || 'tsup'), b = D.job(V.ui.q.cmpb || 'tsr'); const list = D.JOBS.map(j => [j.id, j.t]);
  const ks = [...new Set([...Object.keys(a.need), ...Object.keys(b.need)])];
  const row = (t, x, y, d) => `<tr class="${d ? 'dif' : ''}"><th scope="row">${t}</th><td>${x}</td><td>${y}</td></tr>`;
  return card('Comparer deux métiers', `<div class="bv-form">${fld('Premier métier', `<select data-k="cmpa">${opt(list, a.id)}</select>`)}${fld('Second métier', `<select data-k="cmpb">${opt(list, b.id)}</select>`)}</div>
  <div class="bv-tw"><table class="bv-t bv-cmp"><thead><tr><th scope="col"></th><th scope="col">${esc(a.t)}</th><th scope="col">${esc(b.t)}</th></tr></thead><tbody>${row('Accès', esc(a.acc), esc(b.acc), a.acc !== b.acc)}${D.AXES.map((x, i) => row(esc(x), bar(a.like[i], 3), bar(b.like[i], 3), Math.abs(a.like[i] - b.like[i]) > 1)).join('')}${ks.map(k => row(esc(D.skill(k).t), a.need[k] ? lvDots(a.need[k]) : 'non demandé', b.need[k] ? lvDots(b.need[k]) : 'non demandé', !a.need[k] !== !b.need[k])).join('')}</tbody></table></div><p class="bv-muted">Les lignes surlignées sont celles où les deux métiers se séparent vraiment.</p>`);
}
function jobPage(V, j) {
  const L = V.L; const g = Object.entries(j.need);
  return `${h1(j.t, `${esc(D.FAMS[j.fam])} · ${esc(j.acc)}`, L.target === j.id ? pill('Métier visé', 'ok') : doB('Viser ce métier', 'job.target', { id: j.id }, { pri: 1, i: 'target', ok: 'Métier visé enregistré.' }))}
  <div class="bv-g2">${card('Une journée type', `<ol class="bv-ol">${j.day.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`)}
  ${card('Le quotidien, en quatre curseurs', `<dl class="bv-axes">${D.AXES.map((a, i) => `<dt>${esc(a)}</dt><dd>${bar(j.like[i], 3)}</dd>`).join('')}</dl>`)}
  ${card('Attendu à l\'entrée', `<table class="bv-t"><thead><tr><th scope="col">Compétence</th><th scope="col">Niveau attendu</th></tr></thead><tbody>${g.map(([s, n]) => `<tr><td>${esc(D.skill(s).t)}</td><td>${lvDots(n)} ${esc(D.LEVELS[n])}</td></tr>`).join('')}</tbody></table>`)}
  ${card('Où, et ensuite', `<dl class="bv-dl"><dt>Qui recrute</dt><dd>${esc(j.who)}</dd><dt>Et après</dt><dd>${esc(j.next)}</dd></dl>${j.sisr ? '' : ban('info', 'Ce métier s\'éloigne de l\'option SISR. Possible, mais il faudra apprendre autre chose à côté.')}`)}</div>`;
}

// ===================================================================== positionnement et besoins
PAGES.pos = V => {
  const L = V.L; const n = Object.keys(L.pos).length;
  return `${h1('Où j\'en suis', 'Donne ton niveau pour chaque compétence, en t\'appuyant sur le carnet. Ni modestie, ni vantardise.', pill(`${n} sur ${D.SKILLS.length}`, n === D.SKILLS.length ? 'ok' : 'warn'))}
  <div class="bv-g2 wide">${card('Mon niveau', `<table class="bv-t bv-pos"><thead><tr><th scope="col">Compétence</th><th scope="col">Mon niveau</th></tr></thead><tbody>${D.SKILLS.map(s => `<tr><th scope="row">${esc(s.t)}</th><td><div class="bv-seg" role="group" aria-label="${esc(s.t)}">${D.LEVELS.map((t, i) => `<button type="button" class="${L.pos[s.id] && L.pos[s.id].lv === i ? 'on' : ''}" aria-pressed="${!!(L.pos[s.id] && L.pos[s.id].lv === i)}" data-a="do" data-op="pos.set" data-arg="${esc(JSON.stringify({ sid: s.id, lv: i }))}">${esc(t)}</button>`).join('')}</div></td></tr>`).join('')}</tbody></table>`)}
  ${card('Le carnet de Camille', facts(D.FACTS))}</div>
  ${review(V, 'pos', D.posIssues(L).concat(n < D.SKILLS.length ? [`Il reste ${plur(D.SKILLS.length - n, 'compétence')} sans réponse. Si le carnet n'en parle pas, c'est « Jamais fait ».`] : []), 'Chaque niveau est prouvé par le carnet. Tu pourrais le défendre devant un jury.')}
  ${n === D.SKILLS.length ? `<div class="bv-fa">${btn('Passer à mes besoins', 'goto', { x: 'besoins', pri: 1 })}</div>` : ''}`;
};
PAGES.besoins = V => {
  const L = V.L; if (!L.target) return `${h1('Mes besoins de formation', '')}${ban('warn', `Un besoin se mesure par rapport à un but. ${lk('Choisis d\'abord un métier visé', 'metiers')}.`)}`;
  const gp = D.gaps(L);
  return `${h1('Mes besoins de formation', `Écart entre ce que tu sais faire et ce que demande le métier : ${esc(D.job(L.target).t)}`)}
  ${card('L\'écart, compétence par compétence', `<table class="bv-t" data-st="gap"><thead><tr><th scope="col">Compétence</th><th scope="col">Attendu</th><th scope="col">Aujourd'hui</th><th scope="col">Écart</th><th scope="col" class="ns"></th></tr></thead><tbody>${gp.map(g => `<tr class="${g.gap > 0 ? '' : 'off'}"><td>${esc(D.skill(g.s).t)}</td><td>${lvDots(g.need)}</td><td>${g.have == null ? pill('à évaluer', 'warn') : lvDots(g.have)}</td><td>${g.gap > 0 ? `<b>${g.gap}</b>` : '0'}</td><td>${L.needs.some(n => n.sid === g.s) ? pill('Dans ma liste', 'ok') : g.gap > 0 ? doB('Retenir', 'need.add', { sid: g.s }, { i: 'plus' }) : ''}</td></tr>`).join('')}</tbody></table>`)}
  ${L.needs.length ? L.needs.map(n => needCard(V, n)).join('') : ban('info', 'Retiens deux ou trois compétences, pas toutes. On n\'avance pas sur six fronts à la fois.')}`;
};
function needCard(V, n) {
  const L = V.L; const is = D.goalIssues(n, L.today);
  return card(`${esc(D.skill(n.sid).t)} ${is.length ? pill('à préciser', 'warn') : pill('objectif clair', 'ok')}`, `${ta('need', n.sid, 'goal', n.goal, { t: 'Objectif', h: 'Commence par « Je sais… » et une action que quelqu\'un pourrait regarder.', rows: 2, ph: 'Je sais…' })}
  <div class="bv-form">${inp('need', n.sid, 'by', n.by, { t: 'Date limite', type: 'date' })}${sel('need', n.sid, 'how', D.HOWS, n.how, { t: 'Moyen d\'apprendre' })}${sel('need', n.sid, 'situ', D.SITU.map(s => [s.id, s.t]), n.situ, { t: 'Situation de travail chez Aurora' })}</div>
  ${V.ui.rev['need' + n.sid] ? (is.length ? issues(is) : ban('ok', 'On saura, à la date dite, si c\'est fait ou non. C\'est un bon objectif.')) : ''}`, { right: `<span class="bv-fa">${btn('Relire', 'rev', { x: 'need' + n.sid, i: 'chat' })}${doB('', 'need.del', { sid: n.sid }, { i: 'trash', title: 'Retirer ce besoin' })}</span>` });
}

// ===================================================================== environnement d'apprentissage
PAGES.env = (V, sub) => {
  const L = V.L, tab = sub || 'outils';
  const t = tabs([['env/outils', 'Mes outils'], ['env/plan', 'Ma semaine'], ['env/regles', 'Mes règles']], 'env/' + tab);
  const B = { outils: envTools, plan: envPlan, regles: envRules }[tab] || envTools;
  return `${h1('Mon environnement d\'apprentissage', 'Où tu apprends, où tu t\'entraînes, où tu notes, à qui tu demandes.')}${t}${B(V)}`;
};
function envTools(V) {
  const L = V.L;
  return `<div class="bv-zones">${D.ZONES.map(([z, t, d]) => { const on = D.TOOLS.filter(x => x.z === z); const n = on.filter(x => L.tools.includes(x.id)).length;
    return `<section class="bv-zone z-${z}"><header><h2>${esc(t)}</h2><small>${esc(d)}</small><em>${n}</em></header>${on.map(x => { const sel = L.tools.includes(x.id); return `<button type="button" class="bv-toolc ${sel ? 'on' : ''}" aria-pressed="${sel}" data-a="do" data-op="tool.toggle" data-arg="${esc(JSON.stringify({ id: x.id }))}"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></button>`; }).join('')}</section>`; }).join('')}</div>
  ${review(V, 'tools', D.envIssues(L), 'Quatre zones servies, rien de dangereux. Tu peux commencer ce soir.')}`;
}
function envPlan(V) {
  const L = V.L, p = D.planStats(L), mx = 120;
  return `<div class="bv-week">${D.WEEK.map(([d, t]) => { const s = L.plan[d] || { act: '', min: 0 }; return `<div class="bv-day ${s.act ? 'a-' + s.act : ''}"><b>${t}</b><div class="bv-col" aria-hidden="true"><i style="height:${s.act ? Math.max(6, Math.min(100, s.min / mx * 100)) : 0}%"></i></div>${sel('plan', d, 'act', D.ACTS, s.act, { empty: 'Repos', lab: 'Activité du ' + t.toLowerCase() })}<label class="bv-min"><input type="number" min="0" max="240" step="5" data-c="sel" data-op="plan" data-x="${d}" data-f="min" value="${s.min || ''}" ${s.act ? '' : 'disabled'} aria-label="Minutes le ${t.toLowerCase()}"> min</label></div>`; }).join('')}</div>
  <div class="bv-kpis">${kpi('Séances', String(p.n), 'par semaine', p.n >= 4 ? 'o' : 'w')}${kpi('Durée totale', `${Math.floor(p.total / 60)} h ${String(p.total % 60).padStart(2, '0')}`, 'en plus du travail', p.total >= 120 && p.total <= 420 ? 'o' : 'w')}${kpi('Révisions', String(p.rev), 'séances espacées', p.rev >= 2 ? 'o' : 'w')}</div>
  ${review(V, 'plan', D.planIssues(L), 'Des séances courtes, de la pratique, des révisions espacées et du repos. Tu peux tenir.')}`;
}
function envRules(V) {
  const L = V.L;
  return `${card('Mes notes survivront-elles à une panne ?', radios('env', 'x', 'backup', D.BACKUPS, L.backup))}
  ${card('Mes règles', `${chk(L.rule.data, 'rule', 'data', 'Je ne mets aucune donnée d\'Aurora (nom, adresse, journal, mot de passe) dans un outil extérieur.')}${chk(L.rule.check, 'rule', 'check', 'Je vérifie à la source ce que dit une IA, un forum ou une vidéo avant de l\'appliquer.')}`)}`;
}
PAGES.journal = V => {
  const L = V.L;
  return `${h1('Mon journal d\'apprentissage', 'Trois lignes par séance. Dans un an, ce sera la matière première de ton oral.')}
  ${card('Nouvelle page', `${ftext(V, 'jr', 'did', 'Ce que j\'ai fait', 'J\'ai…')}${ftext(V, 'jr', 'hard', 'Ce qui a résisté', 'Le message d\'erreur, le point que je n\'ai pas compris')}${ftext(V, 'jr', 'next', 'Ma prochaine étape', 'Demain, je…')}<div class="bv-fa">${btn('Enregistrer la page', 'jadd', { pri: 1, i: 'ok' })}</div>`)}
  ${L.journal.length ? card('Pages précédentes', L.journal.map(j => `<article class="bv-jr"><time>${esc(DT.long(j.d))}</time><p>${esc(j.did)}</p><p><b>A résisté :</b> ${esc(j.hard)}</p><p><b>Ensuite :</b> ${esc(j.next)}</p></article>`).join('')) : ban('info', 'Aucune page pour l\'instant.')}`;
};
const ftext = (V, form, f, t, ph, rows = 2) => `<div class="bv-f big"><label for="bv-${form}-${f}"><span>${t}</span></label><textarea id="bv-${form}-${f}" rows="${rows}" data-k="${form}|${f}" placeholder="${esc(ph || '')}">${esc(V.fv(form, f, ''))}</textarea></div>`;

// ===================================================================== moteur de recherche
PAGES.search = (V, id) => {
  const L = V.L; if (id && D.page(id)) return webPage(V, D.page(id));
  const q = V.ui.q.sq != null ? V.ui.q.sq : (L.hist[0] ? L.hist[0].q : ''); const last = L.hist[0]; const r = last ? D.search(last.q) : null;
  const chips = [['"  "', 'expression exacte'], ['-mot', 'sans ce mot'], ['site:', 'un seul site'], ['filetype:pdf', 'des documents'], ['after:2025', 'depuis une date']];
  return `<div class="bv-se ${r ? 'has' : ''}"><div class="bv-sel"><b>Cherche</b><small>moteur d'exercice, ${D.PAGES.length} pages indexées</small></div>
  <div class="bv-sbox">${ic('search')}<input type="search" data-k="sq" data-enter="srun" value="${esc(q)}" placeholder="Tape ta recherche, puis Entrée" aria-label="Recherche" autocomplete="off">${btn('Rechercher', 'srun', { pri: 1 })}</div>
  <div class="bv-ops">${chips.map(([o, t]) => `<button type="button" data-a="sop" data-x="${esc(o)}" title="Ajouter à la recherche"><code>${esc(o)}</code> ${esc(t)}</button>`).join('')}</div>${advanced(V)}</div>
  <div class="bv-g2 wide"><div class="bv-res">${r ? `<p class="bv-muted">${plur(r.hits.length, 'page')} pour <b>${esc(last.q)}</b></p>${r.hits.map(p => `<article class="bv-hit"><small>${p.goal === 'sell' && p.who === 'anon' ? '<em>Annonce</em> ' : ''}${esc(p.h)}<span>${esc(p.p)}</span></small><h3>${lk(esc(p.t), 'search/' + p.id)}</h3><p>${p.d ? `<time>${esc(DT.fr(p.d))}</time> · ` : ''}${esc(p.x.slice(0, 150))}…</p><div class="bv-fa">${L.kept.includes(p.id) ? pill('Source gardée', 'ok') : ''}${L.evals[p.id] && L.evals[p.id].ver ? pill(D.VERS.find(v => v[0] === L.evals[p.id].ver)[1], L.evals[p.id].ver === 'keep' ? 'ok' : L.evals[p.id].ver === 'drop' ? 'ko' : 'warn') : ''}</div></article>`).join('') || ban('warn', 'Aucune page. Enlève un mot ou un opérateur, puis recommence.')}` : ban('info', 'Commence large, regarde combien de pages reviennent, puis resserre avec un opérateur.')}</div>
  <div>${answerCard(V)}${L.hist.length ? card('Mes dernières recherches', `<ul class="bv-hist">${L.hist.slice(0, 6).map(h => `<li><button type="button" data-a="sre" data-x="${esc(h.q)}">${esc(h.q)}</button><span>${plur(h.n, 'page')}</span></li>`).join('')}</ul>`) : ''}</div></div>`;
};
// Recherche avancée : un formulaire qui écrit la requête à ta place, pour voir naître la syntaxe.
const ADV = [['all', 'Tous ces mots', 'windows mises à jour'], ['ex', 'Cette expression exacte', 'mises à jour de sécurité'], ['no', 'Aucun de ces mots', 'gratuit'], ['site', 'Site', 'learn.microsoft.com'], ['after', 'Publié depuis (année)', '2025']];
const advQuery = f => [String(f.all || '').trim(), String(f.ex || '').trim() ? `"${f.ex.trim().replace(/"/g, '')}"` : '', ...String(f.no || '').trim().split(/\s+/).filter(Boolean).map(w => '-' + w.replace(/^-/, '')), String(f.site || '').trim() ? 'site:' + f.site.trim() : '', /^\d{4}$/.test(String(f.after || '').trim()) ? 'after:' + f.after.trim() : '', f.ft ? 'filetype:' + f.ft : ''].filter(Boolean).join(' ');
function advanced(V) {
  const f = V.F('adv'), q = advQuery(f);
  return `<details class="bv-adv" ${V.ui.q.advo ? 'open' : ''}><summary data-a="advt">Recherche avancée</summary><div class="bv-form">${ADV.map(([k, t, ph]) => `<label class="bv-f"><span>${t}</span><input type="text" data-k="adv|${k}" data-rr data-enter="advgo" value="${esc(f[k] || '')}" placeholder="${esc(ph)}" autocomplete="off"></label>`).join('')}${fld('Type de document', `<select data-k="adv|ft">${opt([['pdf', 'PDF'], ['html', 'Page web']], f.ft, 'Tous')}</select>`)}</div><p>Requête écrite : <code>${esc(q || 'rien pour l\'instant')}</code></p><div class="bv-fa">${btn('Lancer cette recherche', 'advgo', { pri: 1, i: 'search' })}</div></details>`;
}
function answerCard(V) {
  const L = V.L;
  return card(`${av('Léa Martin', 1)} La question de Léa`, `<p>« Le poste d'accueil de la boutique est resté sous Windows 10. Est-il encore mis à jour ? Réponds-moi avec tes sources. »</p>
  <p class="bv-muted">Sources gardées : ${L.kept.length ? L.kept.map(k => esc(D.page(k).h)).join(', ') : 'aucune'}</p>
  ${L.answered ? ban('ok', 'Réponse envoyée. Léa ouvre un ticket pour le remplacement du poste.') : `${radios('answer', 'x', 'id', D.ANSWERS.map(a => [a.id, a.t]), L.answer)}<div class="bv-fa">${doB('Répondre à Léa', 'answer.send', {}, { pri: 1, i: 'send', ok: 'Réponse envoyée, sources jointes.' })}</div>`}`);
}
function webPage(V, p) {
  const L = V.L, e = L.evals[p.id] || {}; const full = e.who && e.dt && e.goal && e.ver; const ok = D.evalOk(L, p.id); const kept = L.kept.includes(p.id);
  return `<div class="bv-fa">${btn('Retour aux résultats', 'goto', { x: 'search' })}</div><div class="bv-g2 wide"><article class="bv-web k-${p.goal} w-${p.who}"><header><span>${ic(p.who === 'off' ? 'shield' : 'web')}${esc(p.h)}${esc(p.p)}</span></header><div>${p.goal === 'sell' ? '<div class="bv-pub" aria-hidden="true">PUBLICITÉ</div>' : ''}<h2>${esc(p.t)}</h2><p class="bv-by">${p.au ? esc(p.au) : 'Aucun auteur indiqué'} · ${p.d ? `${esc(DT.fr(p.d))} (${esc(DT.age(p.d, L.today))})` : 'aucune date'}</p><p>${esc(p.x)}</p>${p.goal === 'sell' && p.who === 'anon' ? '<span class="bv-fakeb" aria-hidden="true">TÉLÉCHARGER MAINTENANT</span>' : ''}<details class="bv-bank"><summary>Référence à recopier dans mes notes</summary><p><code>${esc([p.au || 'auteur non indiqué', p.t, p.h, p.d ? DT.fr(p.d) : 'sans date', 'consulté le ' + DT.fr(L.today)].join(', '))}</code></p></details>${p.reel ? '<p class="bv-muted">Cette page officielle existe vraiment. Son contenu est résumé ici.</p>' : '<p class="bv-muted">Site fictif, créé pour l\'exercice.</p>'}</div></article>
  <div>${card('J\'évalue cette page', `${sel('eval', p.id, 'who', D.WHO, e.who, { t: 'Qui parle ?' })}${sel('eval', p.id, 'dt', D.DTS, e.dt, { t: 'De quand ?' })}${sel('eval', p.id, 'goal', D.GOALS, e.goal, { t: 'Dans quel but ?' })}${sel('eval', p.id, 'ver', D.VERS, e.ver, { t: 'Mon verdict' })}
  ${full ? (ok ? ban('ok', esc(p.w)) : ban('warn', `Un de tes quatre choix ne colle pas : ${evalHint(p, e)}`)) : ''}<div class="bv-fa">${doB(kept ? 'Ne plus garder' : 'Garder comme source', 'keep.toggle', { id: p.id }, { i: kept ? 'x' : 'star', pri: !kept, on: kept })}</div>`)}</div></div>`;
}
const evalHint = (p, e) => (e.who !== p.who ? 'regarde qui signe la page.' : e.dt !== p.dt ? 'regarde la date, et demande-toi si le sujet a changé depuis.' : e.goal !== p.goal ? 'demande-toi ce que l\'auteur gagne si tu le crois.' : 'relis ta réponse aux trois premières questions : que t\'autorisent-elles à conclure ?');

// ===================================================================== lecteur de flux
PAGES.reader = (V, id) => {
  const L = V.L; const flt = V.ui.q.rf || 'all'; const all = D.inbox(L);
  const list = all.filter(a => flt === 'all' ? true : flt === 'new' ? !L.read[a.id] : flt === 'star' ? L.star[a.id] : L.subs[a.f] === flt || a.f === flt); const a = id && D.art(id);
  const side = (k, t, n, i) => `<button type="button" class="${flt === k ? 'on' : ''}" data-a="rf" data-x="${esc(k)}">${i ? ic(i) : ''}<span>${esc(t)}</span>${n ? `<em>${n}</em>` : ''}</button>`;
  const un = f => all.filter(x => f(x) && !L.read[x.id]).length;
  return `<div class="bv-rd ${a ? 'open' : ''}"><nav aria-label="Dossiers et flux">${side('all', 'Tous les articles', un(() => 1), 'rss')}${side('new', 'Non lus', un(() => 1), 'eye')}${side('star', 'Favoris', Object.keys(L.star).length, 'star')}
    ${D.FOLDERS.map(fo => { const fs = Object.keys(L.subs).filter(f => L.subs[f] === fo); return fs.length ? `<div>${side(fo, fo, un(x => L.subs[x.f] === fo), 'folder')}${fs.map(f => `<div class="sub">${side(f, D.feed(f).t, un(x => x.f === f))}</div>`).join('')}</div>` : ''; }).join('')}
    <p>${lk('Gérer mes abonnements', 'feeds')}</p></nav>
  <div class="bv-list" role="list"><div class="bv-lh"><b>${plur(list.length, 'article')}</b>${doB('Tout marquer comme lu', 'art.all', {}, { ok: 'Marqués comme lus, sauf les alertes qui concernent Aurora.' })}</div>${list.length ? list.map(x => `<button type="button" role="listitem" class="${L.read[x.id] ? 'rd' : ''} ${id === x.id ? 'on' : ''}" data-go="reader/${x.id}"><small>${esc(D.feed(x.f).t)}<time>${esc(DT.age(x.d, L.today))}</time></small><b>${esc(x.t)}</b><span>${esc(x.x.slice(0, 90))}…</span></button>`).join('') : `<p class="bv-empty">Aucun article ici. ${Object.keys(L.rules).length ? 'Un filtre garde seulement ce qui parle de tes produits : ce silence est normal.' : ''}</p>`}</div>
  <article class="bv-art">${a && all.includes(a) ? artView(V, a) : '<p class="bv-empty">Choisis un article dans la liste.</p>'}</article></div>`;
};
function artView(V, a) {
  const all = D.inbox(V.L), ix = all.indexOf(a); const nx = all[ix + 1], pv = all[ix - 1]; const mins = Math.max(1, Math.round(a.x.split(/\s+/).length / 180));
  const L = V.L, f = D.feed(a.f); const fi = L.fiches.find(x => x.src.includes(a.id));
  return `<div class="bv-nx"><button type="button" class="bv-ib" data-go="${pv ? 'reader/' + pv.id : ''}" ${pv ? '' : 'disabled'} aria-label="Article précédent" title="Article précédent (touche K)">${ic('up')}</button><button type="button" class="bv-ib" data-go="${nx ? 'reader/' + nx.id : ''}" ${nx ? '' : 'disabled'} aria-label="Article suivant" title="Article suivant (touche J)">${ic('down')}</button><small>${ix + 1} sur ${all.length} · ${plur(mins, 'minute')} de lecture</small></div><header><small>${esc(f.t)} · ${pill(D.FKIND[f.k], f.k === 'off' || f.k === 'edit' ? 'ok' : f.k === 'pub' ? 'ko' : 'info')} · ${esc(DT.long(a.d))}</small><h2>${esc(a.t)}</h2></header><p>${esc(a.x)}</p>
  <div class="bv-fa">${doB(L.star[a.id] ? 'Retirer des favoris' : 'Mettre en favori', 'art.star', { id: a.id }, { i: 'star', on: !!L.star[a.id] })}${L.n >= 5 ? (fi ? btn('Ouvrir ma fiche', 'goto', { x: 'fiches/' + fi.id, i: 'doc' }) : btn('En faire une fiche', 'fnew', { x: a.id, i: 'doc' })) : ''}</div>
  ${L.n >= 5 ? `<div class="bv-warnb">${a.crit && L.warned[a.crit] ? ban('ok', `Karim est prévenu depuis le ${DT.fr(L.warned[a.crit].d)}.`) : `<b>Cela ne peut pas attendre ?</b><p class="bv-muted">Une faille déjà exploitée, dans un produit d'Aurora : on prévient, puis on écrit.</p><div class="bv-fa">${doB('Prévenir Karim tout de suite', 'art.warn', { id: a.id, how: 'now' }, { i: 'phone', ok: 'Karim décroche : « Merci. Je m\'en occupe dans l\'heure. »' })}${doB('Garder pour le bulletin', 'art.warn', { id: a.id, how: 'later' }, { i: 'send' })}</div>`}</div>` : ''}
  ${card('Ce qu\'Aurora utilise', invent())}`;
}
const invent = () => `<ul class="bv-inv">${D.INVENT.map(([p, d]) => `<li><b>${esc(p)}</b><span>${esc(d)}</span></li>`).join('')}</ul>`;

// ===================================================================== abonnements, rythme
// Ce que reçoit vraiment un lecteur : un fichier texte, balisé, que le site met à jour. Construit à partir des articles de l'exercice.
function rawFeed(id) {
  const f = D.feed(id), it = D.ARTS.filter(a => a.f === id).slice(-2).reverse(); const T = (n, x) => `<span class="t">&lt;${n}&gt;</span>${x}<span class="t">&lt;/${n}&gt;</span>`; const day = d => { const x = DT.d(d); return x.toUTCString().replace(/ GMT/, ' +0000'); };
  return `<pre class="bv-xml"><span class="t">&lt;rss version="2.0"&gt;</span>\n<span class="t">&lt;channel&gt;</span>\n  ${T('title', esc(f.t))}\n  ${T('link', 'https://' + esc(f.site) + '/')}\n${it.map(a => `  <span class="t">&lt;item&gt;</span>\n    ${T('title', esc(a.t))}\n    ${T('pubDate', day(a.d))}\n    ${T('description', esc(a.x.slice(0, 80)) + '…')}\n  <span class="t">&lt;/item&gt;</span>`).join('\n')}\n<span class="t">&lt;/channel&gt;</span>\n<span class="t">&lt;/rss&gt;</span></pre>`;
}
PAGES.feeds = (V, sub) => {
  const L = V.L, tab = sub || 'mes'; const load = D.load(L);
  const t = tabs([['feeds/mes', 'Mes flux', 0], ['feeds/annuaire', 'Annuaire'], ['feeds/rythme', 'Mon rythme']], 'feeds/' + tab);
  const mes = () => `${card('Ajouter un flux par son adresse', `<div class="bv-form"><label class="bv-f"><span>Adresse du site ou du flux</span><input type="text" data-k="nf|url" data-enter="fadd" value="${esc(V.fv('nf', 'url', ''))}" placeholder="cnil.fr" autocomplete="off"></label>${fld('Dossier', `<select data-k="nf|folder">${opt(D.FOLDERS, V.fv('nf', 'folder', D.FOLDERS[1]))}</select>`)}${btn('S\'abonner', 'fadd', { pri: 1, i: 'plus' })}</div>`)}
  ${card(`Mes abonnements ${pill(plur(Object.keys(L.subs).length, 'flux', 'flux'))}`, `<div class="bv-tw"><table class="bv-t" data-st="subs"><thead><tr><th scope="col">Flux</th><th scope="col">Dossier</th><th scope="col">Dernière publication</th><th scope="col">Par jour</th><th scope="col">Temps</th><th scope="col" class="ns">Filtre</th><th scope="col" class="ns"></th></tr></thead><tbody>${Object.keys(L.subs).map(D.feed).map(f => `<tr class="${f.k === 'pub' || !f.pd ? 'bad' : ''}"><td><b>${esc(f.t)}</b><small>${esc(D.FKIND[f.k])} · ${esc(D.THEMES[f.th])}</small></td><td>${sel('folder', f.id, 'f', D.FOLDERS, L.subs[f.id], { empty: null, lab: 'Dossier de ' + f.t })}</td><td>${f.last > 365 ? `<span class="bv-ko">${esc(DT.age(DT.add(L.today, -f.last), L.today))}</span>` : esc(DT.age(DT.add(L.today, -f.last), L.today))}</td><td>${String(f.pd).replace('.', ',')}</td><td>${String(Math.round(D.loadOf(L, f.id) * 10) / 10).replace('.', ',')} min</td><td>${L.rules[f.id] ? `${pill('garde : ' + L.rules[f.id], 'info')} ${doB('', 'feed.rule', { id: f.id, kw: '' }, { i: 'x', title: 'Retirer le filtre' })}` : btn('Filtrer', 'rule', { x: f.id })}</td><td class="bv-nw">${btn('', 'xml', { x: f.id, i: 'eye', title: 'Voir le fichier du flux ' + f.t })}${doB('', 'feed.del', { id: f.id }, { i: 'trash', title: 'Se désabonner de ' + f.t, ok: 'Abonnement supprimé.' })}</td></tr>`).join('') || '<tr><td colspan="7" class="bv-empty">Aucun abonnement.</td></tr>'}</tbody></table></div>`)}`;
  const ann = () => `<div class="bv-ann">${D.FEEDS.filter(f => f.k !== 'pub' && f.pd > 0).map(f => `<section class="t-${f.th}"><small>${esc(D.THEMES[f.th])}</small><b>${esc(f.t)}</b>${pill(D.FKIND[f.k], f.k === 'off' || f.k === 'edit' ? 'ok' : 'info')}<p>${esc(f.d)}</p><code>${esc(f.url)}</code><footer><span>${String(f.pd).replace('.', ',')} par jour</span>${L.subs[f.id] ? pill('Abonnement actif', 'ok') : doB('S\'abonner', 'feed.add', { id: f.id }, { i: 'plus', ok: 'Flux ajouté au dossier « Chaque semaine ».' })}</footer></section>`).join('')}</div><p class="bv-muted">Les flux du CERT-FR, de Cybermalveillance.gouv.fr, de la CNIL et de Debian existent vraiment, à ces adresses. Les autres sont fictifs, comme tous les articles de l'exercice.</p>`;
  const ry = () => `${card('Mes rendez-vous de veille', `<p>Une veille régulière, c'est une heure fixe, pas une bonne intention. Choisis tes jours, dix à vingt minutes chaque fois.</p><div class="bv-days">${D.WEEK.map(([d, x]) => `<button type="button" class="${L.rdv[d] ? 'on' : ''}" aria-pressed="${!!L.rdv[d]}" data-a="do" data-op="rdv.set" data-arg="${esc(JSON.stringify({ day: d, on: !L.rdv[d] }))}">${x}</button>`).join('')}</div>`)}${card('Où va ton temps de lecture', chart(L))}`;
  return `${h1('Abonnements', 'Peu de sources, bien choisies, bien rangées.')}<div class="bv-meter ${load > 20 ? 'ko' : 'ok'}"><span>Temps de lecture estimé</span>${bar(load, 40, load > 20 ? 'ko' : '')}<b>${String(load).replace('.', ',')} min par jour</b><small>${load > 20 ? 'au-dessus de ta limite de 20 minutes' : 'sous ta limite de 20 minutes'}</small></div>${t}${{ mes, annuaire: ann, rythme: ry }[tab] ? { mes, annuaire: ann, rythme: ry }[tab]() : mes()}`;
};
// Répartition du temps de lecture par thème : barres horizontales, valeurs écrites, une seule couleur.
function chart(L) {
  const by = {}; Object.keys(L.subs).forEach(id => { const th = D.feed(id).th; by[th] = (by[th] || 0) + D.loadOf(L, id); }); const rows = Object.entries(by).sort((a, b) => b[1] - a[1]); const mx = Math.max(1, ...rows.map(r => r[1]));
  const miss = ['secu', 'sys', 'net', 'droit'].filter(t => !D.themes(L).includes(t));
  return `<div class="bv-ch2" role="img" aria-label="${esc(rows.map(([k, v]) => `${D.THEMES[k]} ${Math.round(v * 10) / 10} minutes`).join(', '))}">${rows.map(([k, v]) => `<div><span>${esc(D.THEMES[k])}</span><i style="--w:${v / mx * 100}%"></i><b>${String(Math.round(v * 10) / 10).replace('.', ',')} min</b></div>`).join('')}</div>${miss.length ? ban('info', `Pas encore de source pour : ${miss.map(t => D.THEMES[t].toLowerCase()).join(', ')}.`) : ban('ok', 'Tes quatre thèmes de base ont chacun au moins une source.')}`;
}
PAGES.alerts = V => {
  const L = V.L; const f = V.F('al'); const chkd = V.ui.rev.al; const is = D.alertIssues({ q: f.q, freq: f.freq, to: f.to });
  return `${h1('Alertes par mots-clés', 'Le moteur de recherche surveille le web à ta place et te prévient quand une nouvelle page contient tes mots.')}
  <div class="bv-g2 wide"><div>${card('Créer une alerte', `<label class="bv-f"><span>Mots à surveiller</span><input type="text" data-k="al|q" value="${esc(f.q || '')}" placeholder="&quot;nom du produit&quot; faille" autocomplete="off"><small>Les opérateurs de la recherche fonctionnent aussi ici.</small></label><div class="bv-form">${fld('Fréquence', `<select data-k="al|freq">${opt(D.FREQS, f.freq, 'Choisir…')}</select>`)}${fld('Envoyer à', `<select data-k="al|to">${opt([['rss', 'Flux RSS, dans mon lecteur'], ['mail', 'Ma messagerie d\'apprentissage']], f.to, 'Choisir…')}</select>`)}</div><div class="bv-fa">${btn('Relire', 'rev', { x: 'al', i: 'chat' })}${btn('Créer l\'alerte', 'aladd', { pri: 1, i: 'bell' })}</div>${chkd ? issues(is) : ''}`)}
  ${card('Mes alertes', L.alerts.length ? `<ul class="bv-al">${L.alerts.map(a => { const n = D.alertIssues(a).length; return `<li class="${n ? 'warn' : 'info'}">${ic('bell')}<span><code>${esc(a.q)}</code><small>${esc((D.FREQS.find(x => x[0] === a.freq) || ['', 'fréquence non choisie'])[1])}</small></span>${n ? pill('trop large', 'warn') : pill('précise', 'ok')}${doB('', 'alert.del', { id: a.id }, { i: 'trash', title: 'Supprimer l\'alerte' })}</li>`; }).join('')}</ul>` : ban('info', 'Aucune alerte.'))}</div>
  ${card('Ce qu\'Aurora utilise', `<p class="bv-muted">Une alerte utile porte sur un produit de cette liste.</p>${invent()}`)}</div>`;
};

// ===================================================================== fiches et bulletin
PAGES.fiches = (V, id) => {
  const L = V.L; const f = id && L.fiches.find(x => x.id === id); if (f) return fichePage(V, f);
  return `${h1('Fiches de veille', 'Une fiche, une idée : l\'information, ce qu\'elle change ici, ce qu\'on fait.', btn('Nouvelle fiche', 'fnew', { x: '', pri: 1, i: 'plus' }))}
  ${L.fiches.length ? `<div class="bv-cards">${L.fiches.map(x => { const n = D.ficheIssues(L, x).length; return `<button type="button" class="bv-fc" data-go="fiches/${x.id}"><small>${esc((D.FKINDS.find(k => k[0] === x.kind) || ['', 'Sans catégorie'])[1])} · ${esc(DT.fr(x.d))}</small><b>${esc(x.t || 'Sans titre')}</b>${n ? pill(`${plur(n, 'point')} à revoir`, 'warn') : pill('Terminée', 'ok')}</button>`; }).join('')}</div>` : ban('info', `Aucune fiche. Ouvre un article dans le ${lk('lecteur de flux', 'reader')}, puis choisis « En faire une fiche ».`)}`;
};
function fichePage(V, f) {
  const L = V.L; const src = f.src.map(D.art); const prod = src[0]; const more = D.inbox(L).filter(a => !f.src.includes(a.id) && prod && a.prod && a.prod === prod.prod).concat(prod ? [] : D.inbox(L).filter(a => a.sev > 0).slice(0, 8));
  return `${h1(f.t || 'Nouvelle fiche', `Créée le ${esc(DT.fr(f.d))}`, doB('Supprimer', 'fiche.del', { id: f.id }, { i: 'trash', go2: 'fiches' }))}
  <div class="bv-g2 wide"><div>${card('La fiche', `${inp('fiche', f.id, 't', f.t, { t: 'Titre' })}${sel('fiche', f.id, 'kind', D.FKINDS, f.kind, { t: 'Catégorie' })}
  ${ta('fiche', f.id, 'res', f.res, { t: 'Résumé, avec mes mots', h: 'Quoi, qui est touché, depuis quand. Entre 80 et 700 caractères.', rows: 5 })}${likeness(f)}${ta('fiche', f.id, 'cit', f.cit, { t: 'Citation (facultative)', h: 'Une phrase exacte de la source, courte, sans la modifier.', rows: 2 })}
  ${ta('fiche', f.id, 'imp', f.imp, { t: 'Ce que cela change pour Aurora', rows: 2 })}${ta('fiche', f.id, 'act', f.act, { t: 'Action proposée', rows: 2 })}`)}${review(V, 'f' + f.id, D.ficheIssues(L, f).concat(f.kind ? [] : ['Choisis une catégorie.']), 'Claire, sourcée, avec tes mots. On peut l\'envoyer.')}</div>
  <div>${card(`Sources ${pill(String(src.length))}`, `${src.map(a => `<div class="bv-src"><b>${lk(esc(a.t), 'reader/' + a.id)}</b><small>${esc(D.feed(a.f).t)} · ${esc(DT.fr(a.d))} · ${esc(D.FKIND[D.feed(a.f).k])}</small>${doB('Retirer', 'fiche.src', { id: f.id, aid: a.id }, { i: 'x' })}</div>`).join('') || ban('warn', 'Aucune source.')}${more.length ? `<h3 class="bv-h3">Articles sur le même sujet</h3>${more.map(a => `<div class="bv-src add"><b>${esc(a.t)}</b><small>${esc(D.feed(a.f).t)} · ${esc(D.FKIND[D.feed(a.f).k])}</small>${doB('Ajouter', 'fiche.src', { id: f.id, aid: a.id }, { i: 'plus' })}</div>`).join('')}` : ''}`)}
  ${src.length ? card('Relire la source', src.map(a => `<blockquote class="bv-q">${esc(a.x)}<cite>${esc(D.feed(a.f).t)}, ${esc(DT.fr(a.d))}</cite></blockquote>`).join('')) : ''}</div></div>`;
}
// Jauge de reformulation : la plus longue suite de mots que le résumé partage avec une source.
function likeness(f) {
  if (!f.src.length || String(f.res).trim().length < 30) return '';
  const r = f.src.map(a => D.longest(f.res, D.art(a).x)).sort((x, y) => y.n - x.n)[0]; const k = r.n >= 9 ? 'ko' : r.n >= 6 ? 'warn' : 'ok';
  return `<div class="bv-like ${k}"><span>Mots d'affilée identiques à la source</span>${bar(r.n, 12, k)}<b>${r.n}</b><small>${k === 'ok' ? 'C\'est bien ta phrase.' : `Passage trop proche : « ${esc(r.run)} ». ${k === 'ko' ? 'À partir de neuf mots, Léa parle de recopie.' : 'Tourne-le autrement.'}`}</small></div>`;
}
PAGES.bulletin = V => {
  const L = V.L, b = L.bull; const items = b.items.map(id => L.fiches.find(f => f.id === id)).filter(Boolean);
  return `${h1('Bulletin de veille', 'Choisir, trier et transmettre : la curation. Deux à cinq sujets, pas un de plus.', b.sent ? pill('Envoyé le ' + DT.fr(b.sent), 'ok') : pill('Brouillon', 'warn'))}
  <div class="bv-g2">${card('Composer', `${inp('bull', 'x', 't', b.t, { t: 'Titre' })}${ta('bull', 'x', 'intro', b.intro, { t: 'Introduction', h: 'Pourquoi ces sujets, cette semaine ?', rows: 3 })}<fieldset class="bv-fs"><legend>Fiches à inclure</legend>${L.fiches.map(f => chk(b.items.includes(f.id), 'bit', f.id, `${esc(f.t || 'Sans titre')} ${D.ficheIssues(L, f).length ? pill('inachevée', 'warn') : ''}`)).join('') || '<p class="bv-muted">Aucune fiche.</p>'}</fieldset>${sel('bull', 'x', 'to', D.AUD, b.to, { t: 'Destinataires' })}<div class="bv-fa">${doB('Envoyer le bulletin', 'bull.send', {}, { pri: 1, i: 'send', ok: 'Bulletin envoyé.' })}</div>`)}
  ${card('Aperçu', `<article class="bv-memo"><header><b>${esc(b.t || 'Titre du bulletin')}</b><small>${esc(DT.long(L.today))} · par Camille Arnaud</small></header><p>${esc(b.intro || 'Introduction…')}</p>${items.map(f => `<section><h3>${esc(f.t)}</h3><p>${esc(f.res)}</p>${f.cit ? `<p><q>${esc(f.cit.replace(/^[«"\s]+|[»"\s]+$/g, ''))}</q></p>` : ''}<p><b>Chez nous :</b> ${esc(f.imp)}</p><p><b>À faire :</b> ${esc(f.act)}</p><small>${plur(f.src.length, 'source')} : ${f.src.map(s => esc(D.feed(D.art(s).f).t)).join(', ')}</small></section>`).join('')}</article>`)}</div>${b.sent ? '' : review(V, 'bull', D.bulletinIssues(L), 'Prêt à partir.')}`;
};

// ===================================================================== offre, CV
PAGES.offre = V => {
  const O = D.OFFER, L = V.L, hit = D.offerHits(D.cvText(L));
  return `${h1(O.t, esc(O.org), L.apply.sent ? pill('Candidature envoyée', 'ok') : pill('À envoyer avant le ' + DT.fr(O.limit), 'warn'))}
  <div class="bv-g2 wide">${card('L\'annonce', `<div class="bv-offer">${O.p.map(p => `<p>${esc(p)}</p>`).join('')}</div>`)}
  ${card('Les mots de l\'offre dans ton CV', `<ul class="bv-kw">${O.kw.map(([, t]) => `<li class="${hit.includes(t) ? 'on' : ''}">${ic(hit.includes(t) ? 'ok' : 'x')}${esc(t)}</li>`).join('')}</ul><p class="bv-muted">Reprends un mot de l'offre seulement si tu peux raconter quand tu l'as fait.</p>`)}</div>`;
};
PAGES.cv = V => {
  const L = V.L, c = L.cv; const is = D.cvIssues(L); const len = D.cvLen(L);
  const lines = s => c.lines.filter(l => l.s === s);
  const secEd = s => s === 'comp' ? `<div class="bv-sk">${D.SKILLS.filter(k => k.id !== 'com').map(k => { const x = c.skills.find(y => y.id === k.id); return `<div><span>${esc(k.t)}</span>${sel('cvskill', k.id, 'lv', [['0', 'Ne pas citer'], ['1', 'notions'], ['2', 'autonome'], ['3', 'capable de l\'expliquer']], x ? x.lv : 0, { empty: null, lab: k.t })}</div>`; }).join('')}</div>`
    : lines(s).map(l => `<div class="bv-line ${l.on ? '' : 'off'}">${chk(l.on, 'cvl', l.id, `<b>${esc(l.where)}</b> <small>${esc(l.when)}</small>`)}${l.on ? ta('line', l.id, 'x', l.x, { t: s === 'exp' ? 'Ce que tu as fait, et le résultat' : 'Précision', rows: 2 }) : ''}</div>`).join('');
  return `${h1('CV', 'Une page. Trente secondes de lecture. Des faits.', pill(len > D.CVMAX ? 'Déborde sur 2 pages' : 'Tient sur une page', len > D.CVMAX ? 'ko' : 'ok'))}
  <div class="bv-g2 cv"><div>${card('En-tête', `${inp('cv', 'x', 'title', c.title, { t: 'Titre du CV' })}${sel('cv', 'x', 'mail', D.MAILS, c.mail, { t: 'Adresse électronique', empty: null })}<fieldset class="bv-fs"><legend>Informations affichées</legend>${D.HEAD.map(h => chk(c.on[h.k], 'cvon', h.k, esc(h.t))).join('')}</fieldset>${c.on.link ? inp('cv', 'x', 'link', c.link, { t: 'Adresse du portfolio', ph: 'camille-arnaud.example' }) : ''}`)}
  ${c.order.map((s, i) => card(D.SECS[s], secEd(s), { right: `<span class="bv-mv"><button type="button" class="bv-ib" data-a="do" data-op="cv.move" data-arg="${esc(JSON.stringify({ k: s, dir: -1 }))}" ${i ? '' : 'disabled'} aria-label="Monter ${esc(D.SECS[s])}">${ic('up')}</button><button type="button" class="bv-ib" data-a="do" data-op="cv.move" data-arg="${esc(JSON.stringify({ k: s, dir: 1 }))}" ${i < c.order.length - 1 ? '' : 'disabled'} aria-label="Descendre ${esc(D.SECS[s])}">${ic('down')}</button></span>` })).join('')}</div>
  <div class="bv-stick">${chk(!!V.ui.q.scan, 'scan', 'scan', 'Lire comme un recruteur pressé : surligner les faits et les verbes d\'action')}${cvSheet(L, V.ui.q.scan)}${V.ui.q.scan ? `<p class="bv-muted">${scanNote(L)}</p>` : ''}${review(V, 'cv', is.map(x => x[1]), 'Je te rappellerais. Et je saurais quelles questions te poser.')}</div></div>`;
};
// Ce qui accroche l'œil en trente secondes : nombres et verbes d'action. Le reste défile.
const mark = t => esc(t).replace(/(^|[\s(])(\d[\d\u00a0 ]*\d|\d)/g, '$1<mark>$2</mark>').replace(/(^|[\s,;])([A-Za-zÀ-ÿ]+)/g, (m, a, w) => (D.hasVerb(w) ? `${a}<mark class="v">${w}</mark>` : m));
const scanNote = L => { const n = L.cv.lines.filter(l => l.on && l.s === 'exp').reduce((a, l) => a + (mark(l.x).match(/<mark/g) || []).length, 0); return n < 6 ? `${plur(n, 'point d\'accroche', 'points d\'accroche')} dans tes expériences : le regard glisse sans s'arrêter.` : `${n} points d'accroche dans tes expériences : il y a de quoi poser des questions.`; };
function cvSheet(L, scan) {
  const c = L.cv, on = c.on; const info = [on.mail && c.mail, on.tel && c.tel, on.city && c.city, on.link && (c.link || 'lien à compléter'), on.birth && 'Né·e le 14/05/2007 à Saint-Malin', on.family && 'Célibataire, sans enfant', on.secu && 'N° de Sécurité sociale : (renseigné)'].filter(Boolean);
  const S = { comp: () => c.skills.length ? `<ul class="two">${c.skills.map(s => `<li>${esc(D.skill(s.id).t)} <i>${esc(D.CVLV[s.lv])}</i></li>`).join('')}</ul>` : '' };
  const body = s => S[s] ? S[s]() : c.lines.filter(l => l.on && l.s === s).map(l => `<div class="l"><b>${esc(l.where)}</b>${l.when ? `<time>${esc(l.when)}</time>` : ''}<p>${scan ? mark(l.x) : esc(l.x)}</p></div>`).join('');
  return `<article class="bv-sheet ${D.cvLen(L) > D.CVMAX ? 'over' : ''}" aria-label="Aperçu du CV"><header>${on.photo ? `<span class="ph" aria-hidden="true">${ic('users')}</span>` : ''}<div><h2>Camille Arnaud</h2><p>${esc(c.title)}</p></div><ul>${info.map(x => `<li>${esc(x)}</li>`).join('')}</ul></header>${c.order.map(s => { const h = body(s); return h ? `<section><h3>${esc(D.SECS[s])}</h3>${h}</section>` : ''; }).join('')}</article>`;
}

// ===================================================================== lettre et candidature
PAGES.lettre = V => {
  const L = V.L, l = L.letter;
  return `${h1('Lettre de motivation', 'Vous, moi, nous. Trois paragraphes, une page au plus.')}
  <div class="bv-g2">${card('Écrire', `<div class="bv-form">${inp('letter', 'x', 'to', l.to, { t: 'À qui ?' })}${inp('letter', 'x', 'obj', l.obj, { t: 'Objet' })}</div>${D.LPARTS.map(([k, t, h]) => `${ta('letter', 'x', k, l[k], { t, h, rows: 5 })}<details class="bv-bank"><summary>Voir trois exemples (tous ne se valent pas)</summary>${D.LBANK[k].map((x, i) => `<div><p>${esc(x)}</p>${btn('Partir de cet exemple', 'bank', { x: k + '|' + i })}</div>`).join('')}</details>`).join('')}${sel('letter', 'x', 'end', D.ENDS, l.end, { t: 'Formule de fin' })}`)}
  <div>${card('Aperçu', `<article class="bv-memo letter"><p class="r">Saint-Malin, le ${esc(DT.long(L.today).replace(/^\S+ /, ''))}</p><p>${esc(l.to)},</p><p><b>Objet : ${esc(l.obj || '…')}</b></p>${['vous', 'moi', 'nous'].map(k => l[k] ? `<p>${esc(l[k])}</p>` : '').join('')}<p>${esc((D.ENDS.find(e => e[0] === l.end) || ['', '…'])[1])}</p><p class="r">Camille Arnaud</p></article>`)}${review(V, 'letter', D.letterIssues(L), 'On sent que la lettre est écrite pour eux. Envoie-la.')}</div></div>`;
};
PAGES.cand = V => {
  const L = V.L, a = L.apply, O = D.OFFER;
  if (a.sent) return `${h1('Candidature', 'Ondalis, immersion de juin 2027', pill('Envoyée le ' + DT.fr(a.sent), 'ok'))}${card('Et maintenant ?', `<p>Pas de nouvelles au bout d'une semaine ? C'est courant, et cela ne veut pas dire non. Programme une relance courte et polie, sept à dix jours après l'envoi.</p><div class="bv-form">${inp('apply', 'x', 'relance', a.relance, { t: 'Date de relance', type: 'date' })}</div>${a.relance ? relanceMsg(L) : ''}${a.relmsg != null && a.relmsg !== '' ? ta('apply', 'x', 'relmsg', a.relmsg, { t: 'Message de relance', rows: 5 }) : `<div class="bv-fa">${btn('Préparer le message', 'relcopy', { i: 'pen' })}</div>`}`)}${card('Questions probables en entretien', likely(L))}${card('Tableau de suivi', `<div class="bv-tw"><table class="bv-t"><thead><tr><th scope="col">Organisation</th><th scope="col">Envoyée</th><th scope="col">Contact</th><th scope="col">Relance</th><th scope="col">Réponse</th></tr></thead><tbody><tr><td>Ondalis</td><td>${esc(DT.fr(a.sent))}</td><td>Mélanie Faure</td><td>${esc(DT.fr(a.relance))}</td><td>${pill('En attente', 'info')}</td></tr></tbody></table></div><p class="bv-muted">Pour une personne non retenue, l'employeur garde en principe le dossier deux ans au plus après le dernier contact. Tu peux demander son effacement avant (CNIL, guide du recrutement).</p>`)}`;
  return `${h1('Candidature', 'Le message qui accompagne ton dossier')}<div class="bv-g2 wide">${card('Nouveau message', `<div class="bv-mailf">${inp('apply', 'x', 'to', a.to, { t: 'À' })}${inp('apply', 'x', 'obj', a.obj, { t: 'Objet' })}</div>${ta('apply', 'x', 'msg', a.msg, { t: 'Message', rows: 5 })}<div class="bv-form">${sel('apply', 'x', 'cv', D.FILESCV, a.cv, { t: 'Pièce jointe 1' })}${sel('apply', 'x', 'lm', D.FILESLM, a.lm, { t: 'Pièce jointe 2' })}</div><div class="bv-fa">${doB('Envoyer', 'apply.send', {}, { pri: 1, i: 'send', ok: 'Message envoyé à Mélanie Faure.' })}</div>`)}${card('Ce que demande l\'offre', `<p>${esc(O.p[3])}</p><p class="bv-muted">Adresse indiquée : <code>${esc(O.mail)}</code></p>`)}</div>${review(V, 'cand', D.applyIssues(L), 'Tout est là. Envoie.')}`;
};
const relText = L => `Bonjour Madame Faure,\n\nJe vous ai adressé le ${DT.fr(L.apply.sent)} ma candidature pour l'immersion de juin 2027. Je reste disponible pour un échange les mardis et jeudis après 16 h.\n\nJe vous remercie de votre attention.\nCamille Arnaud`;
// Un recruteur prépare ses questions en lisant le CV : chaque niveau annoncé et chaque chiffre en appelle une.
function likely(L) {
  const c = L.cv, q = []; c.skills.slice().sort((a, b) => b.lv - a.lv).slice(0, 3).forEach(s => q.push([`Vous écrivez « ${D.CVLV[s.lv]} » pour « ${low1(D.skill(s.id).t)} ». Racontez-moi la dernière fois.`, (D.FACTS.find(f => f.s.includes(s.id)) || {}).t]));
  c.lines.filter(l => l.on && l.s === 'exp' && /\d/.test(l.x)).slice(0, 1).forEach(l => q.push([`« ${l.x} » : d'où vient ce chiffre ?`, 'Dis comment tu l\'as compté, et qui peut le confirmer.'])); q.push(['Que ne savez-vous pas encore faire ?', L.needs.length ? `Ton besoin « ${low1(D.skill(L.needs[0].sid).t)} », avec sa date.` : 'Un besoin de formation, avec sa date.']);
  return `<ul class="bv-qs">${q.map(([a, b]) => `<li><details><summary>${esc(a)}</summary><p>${esc(b || 'Rien dans ton carnet : retire cette compétence du CV.')}</p></details></li>`).join('')}</ul>`;
}
const relanceMsg = L => { const n = DT.diff(L.apply.sent, L.apply.relance); return !DT.ok(L.apply.relance) ? '' : n < 5 ? ban('warn', 'Trop tôt : laisse-leur le temps d\'ouvrir le message.') : n > 14 ? ban('warn', 'Trop tard : après deux semaines, le choix est souvent fait.') : ban('ok', 'Bon délai. Un message de trois lignes suffira.'); };

// ===================================================================== profil professionnel, traces en ligne
PAGES.profil = (V, sub) => {
  const L = V.L, p = L.prof, tab = sub || 'page';
  const t = tabs([['profil/page', 'Mon profil'], ['profil/reglages', 'Confidentialité', D.visIssues(L).length], ['profil/posts', 'Publications', p.posts.filter(x => x.bad).length], ['profil/inv', 'Invitations', p.inv.filter(i => !p.invs[i.id]).length]], 'profil/' + tab);
  const page = () => `<div class="bv-g2">${card('Modifier', `${inp('prof', 'x', 'head', p.head, { t: 'Titre du profil', h: 'Affiché partout à côté de ton nom.' })}${ta('prof', 'x', 'about', p.about, { t: 'Résumé', h: 'Qui je suis, ce que j\'ai fait, ce que je cherche.', rows: 5 })}<div class="bv-form">${sel('prof', 'x', 'photo', D.PHOTOS, p.photo, { t: 'Photo', empty: null })}${sel('prof', 'x', 'since', [['2025-09', 'septembre 2025'], ['2026-09', 'septembre 2026'], ['2026-01', 'janvier 2026']], p.since, { t: 'Chez Aurora depuis', empty: null })}</div>${inp('prof', 'x', 'link', p.link, { t: 'Lien vers le portfolio (facultatif)' })}<fieldset class="bv-fs"><legend>Compétences affichées</legend>${D.SKILLS.map(s => chk(p.skills.includes(s.id), 'psk', s.id, esc(s.t))).join('')}</fieldset>`)}
  <div>${card('Vu par un recruteur', `<article class="bv-pro"><div class="ban"></div><span class="pic p-${p.photo}" aria-hidden="true">${p.photo === 'none' ? 'CA' : p.photo === 'cat' ? '=^.^=' : ic('users')}</span><h2>Camille Arnaud</h2><p>${esc(p.head)}</p><small>${p.skills.length} compétences · ${Object.values(p.invs).filter(v => v === 'oui').length + 14} relations${p.link ? ' · ' + esc(p.link) : ''}</small><h3>À propos</h3><p>${esc(p.about || 'Cette personne n\'a rien écrit.')}</p><h3>Expérience</h3><p>Alternance, service informatique, Aurora. Depuis ${esc({ '2025-09': 'septembre 2025', '2026-09': 'septembre 2026', '2026-01': 'janvier 2026' }[p.since])}</p>${p.skills.length ? `<h3>Compétences</h3><p class="chips">${p.skills.map(s => pill(D.skill(s).t)).join(' ')}</p>` : ''}</article>`)}${review(V, 'prof', D.profIssues(L), 'Précis, honnête, en accord avec le CV.')}</div></div>`;
  const reg = () => card('Qui peut voir quoi ?', `<table class="bv-t"><tbody>${D.VISF.map(([k, x]) => `<tr><th scope="row">${esc(x)}</th><td>${sel('vis', k, 'v', D.VIS, p.vis[k], { empty: null, lab: x })}</td></tr>`).join('')}</tbody></table>${D.visIssues(L).length ? issues(D.visIssues(L)) : ban('ok', 'Ton métier est public, ta vie privée ne l\'est pas.')}`);
  const posts = () => p.posts.length ? p.posts.map(x => card(`Publié le ${DT.fr(x.d)}`, `<p>${esc(x.t)}</p>${V.ui.rev['po' + x.id] ? (x.bad ? ban('warn', esc(x.bad)) : ban('ok', 'Un fait, une leçon, personne n\'est visé : garde-le.')) : ''}<div class="bv-fa">${btn('Relire', 'rev', { x: 'po' + x.id, i: 'eye' })}${doB('Supprimer', 'prof.del', { id: x.id }, { i: 'trash', ok: 'Publication supprimée. Des copies peuvent subsister : mieux vaut relire avant de publier.' })}</div>`)).join('') : ban('info', 'Aucune publication.');
  const inv = () => p.inv.map(x => card(`${av(x.n, 1)} ${esc(x.n)}`, `<p class="bv-muted">${esc(x.r)}</p><blockquote class="bv-q">${esc(x.m)}</blockquote><div class="bv-fa">${doB('Accepter', 'prof.inv', { id: x.id, v: 'oui' }, { i: 'ok', on: p.invs[x.id] === 'oui', pri: p.invs[x.id] === 'oui' })}${doB('Refuser et signaler', 'prof.inv', { id: x.id, v: 'non' }, { i: 'flag', on: p.invs[x.id] === 'non', pri: p.invs[x.id] === 'non' })}</div>${p.invs[x.id] ? (p.invs[x.id] === x.ok ? ban('ok', x.ok === 'oui' ? 'Tu sais d\'où vous vous connaissez : c\'est le bon critère.' : 'Un employeur ne demande ni argent ni pièce d\'identité avant un entretien. Bien vu.') : ban('ko', x.ok === 'oui' ? 'Cette personne t\'a rencontré ou lu : un contact utile, et vérifiable.' : 'Attention : compte tout neuf, promesse énorme, argent demandé d\'avance.')) : ''}`)).join('');
  return `${h1('Profil professionnel', 'Ta page publique sur un réseau social professionnel')}${t}${({ page, reglages: reg, posts, inv }[tab] || page)()}`;
};
PAGES.traces = V => {
  const L = V.L; const done = D.TRACES.filter(t => L.trace[t.id]).length;
  return `${h1('Mes traces en ligne', 'Ce qu\'un recruteur trouve quand il tape ton nom. Décide pour chaque résultat.', pill(`${done} sur ${D.TRACES.length}`, done === D.TRACES.length ? 'ok' : 'warn'))}
  <div class="bv-sbox ro">${ic('search')}<b>"Camille Arnaud"</b></div>
  <div class="bv-res">${D.TRACES.map(t => { const v = L.trace[t.id], ok = v && t.ok.includes(v); return `<article class="bv-hit"><small>${esc(t.h)}</small><h3>${esc(t.t)}</h3><p>${esc(t.x)}</p>${radios('trace', t.id, 'v', D.TACT, v)}${v ? (ok ? ban('ok', esc(t.w)) : ban('warn', 'Demande-toi : est-ce bien toi ? Est-ce ton compte ? Est-ce que cela te sert ?')) : ''}</article>`; }).join('')}</div>`;
};

// ===================================================================== portfolio
PAGES.notes = V => {
  const L = V.L, n = L.n; const k = L.keep[n];
  return `${h1('Traces gardées', 'Après chaque mission, trois lignes pour toi : ce que j\'ai fait, pourquoi, comment je l\'ai vérifié.')}
  ${card(`Étape ${n} ${k ? pill('Gardée', 'ok') : pill('À écrire', 'warn')}`, `${ftext(V, 'nt', 'did', 'Ce que j\'ai fait', 'J\'ai…')}${ftext(V, 'nt', 'why', 'Pourquoi', 'Parce que… Pour que…')}${ftext(V, 'nt', 'chk', 'Comment je l\'ai vérifié', 'J\'ai relu, comparé, testé…')}<div class="bv-fa">${btn(k ? 'Remplacer' : 'Garder cette trace', 'nsave', { pri: 1, i: 'ok' })}</div>`)}
  ${Object.keys(L.keep).length ? card('Mes traces', Object.keys(L.keep).sort((a, b) => b - a).map(x => { const t = L.keep[x]; return `<article class="bv-jr"><time>Étape ${x}, ${esc(DT.fr(t.d))}</time><p>${esc(t.did)}</p><p><b>Pourquoi :</b> ${esc(t.why)}</p><p><b>Vérifié :</b> ${esc(t.chk)}</p></article>`; }).join('')) : ''}
  ${ban('info', 'Uptime t\'entraîne. Les réalisations présentées au jury doivent être faites sur du matériel ou des machines réels.')}`;
};
PAGES.port = (V, id) => {
  const L = V.L, ds = D.DOSS.find(d => d.id === id); if (ds) return realPage(V, ds); if (id === 'apercu') return juryView(V);
  return `${h1('Réalisations', 'Trois dossiers du carnet, à transformer en fiches qu\'un jury peut comprendre sans toi.', btn('Voir comme le jury', 'goto', { x: 'port/apercu', i: 'eye' }))}<div class="bv-cards">${D.DOSS.map(d => { const n = D.realIssues(L, d.id).length; return `<button type="button" class="bv-fc" data-go="port/${d.id}"><small>${esc(d.per)}</small><b>${esc(d.t)}</b>${n ? pill(`${plur(n, 'point')} à revoir`, 'warn') : pill('Prête', 'ok')}</button>`; }).join('')}</div>`;
};
// Le portfolio tel que le jury l'ouvre : ce qui n'est pas écrit n'existe pas pour lui.
function juryView(V) {
  const L = V.L; const has = d => L.reals[d.id] && D.RF.some(([k]) => String(L.reals[d.id][k] || '').trim());
  return `<div class="bv-fa">${btn('Retour à mes réalisations', 'goto', { x: 'port' })}</div><div class="bv-site"><div class="bar"><span></span><code>camille-arnaud.example</code></div><header><h1>Camille Arnaud</h1><p>${esc(L.prof.head)}</p><nav>${D.DOSS.map(d => `<span>${esc(d.t)}</span>`).join('')}<span>Synthèse</span></nav></header>
  ${D.DOSS.map(d => { const r = L.reals[d.id]; return `<section><h2>${esc(d.t)}</h2><small>${esc(d.per)} · ${(L.synth[d.id] || []).join(', ') || 'compétences non précisées'}</small>${has(d) ? D.RF.map(([k, t]) => `<h3>${esc(t)}</h3><p>${esc(r[k] || 'Non renseigné')}</p>`).join('') + `<h3>Preuves</h3><ul>${r.proofs.map(p => `<li>${esc(D.proof(p).t)}${D.proof(p).c ? (L.anon[p] ? ' (noms masqués)' : ' <b class="bv-ko">noms visibles !</b>') : ''}</li>`).join('') || '<li>Aucune</li>'}</ul>` : '<p class="bv-muted">Page vide. Le jury passe à la suite.</p>'}</section>`; }).join('')}</div>`;
}
function realPage(V, d) {
  const L = V.L, r = L.reals[d.id] || { ctx: '', need: '', me: '', chk: '', proofs: [] };
  return `${h1(d.t, esc(d.per))}<div class="bv-g2 wide"><div>${card('La fiche de réalisation', D.RF.map(([k, t, h]) => ta('real', d.id, k, r[k], { t, h, rows: 3 })).join(''))}${review(V, 'r' + d.id, D.realIssues(L, d.id), 'Je comprends ce que tu as fait, toi, et comment tu le sais.')}</div>
  <div>${card('Tes notes brutes', `<blockquote class="bv-q">${esc(d.raw)}</blockquote>`)}${card('Preuves', `<ul class="bv-pr">${D.PROOFS.map(p => { const on = r.proofs.includes(p.id); return `<li class="${on ? 'on' : ''}">${chk(on, 'rpf', d.id + '|' + p.id, esc(p.t))}${p.c && p.fix ? doB(L.anon[p.id] ? 'Noms masqués' : 'Masquer les noms', 'proof.anon', { p: p.id }, { i: 'eye', on: !!L.anon[p.id] }) : ''}</li>`; }).join('')}</ul>`)}</div></div>`;
}
PAGES.synth = V => {
  const L = V.L, un = D.uncovered(L);
  return `${h1('Tableau de synthèse', 'Une ligne par réalisation, une croix par compétence du bloc 1 que tu peux défendre.')}
  ${card('Réalisations et compétences', `<div class="bv-tw"><table class="bv-t bv-syn"><thead><tr><th scope="col">Réalisation</th><th scope="col">Période</th>${D.B1.map(([c, t]) => `<th scope="col" title="${esc(t)}">${c}</th>`).join('')}</tr></thead><tbody>${D.DOSS.map(d => `<tr><th scope="row">${esc(d.t)}</th><td>${esc(d.per)}</td>${D.B1.map(([c]) => { const on = (L.synth[d.id] || []).includes(c); return `<td><button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" aria-label="${esc(d.t)}, ${c}" data-a="do" data-op="synth.set" data-arg="${esc(JSON.stringify({ id: d.id, c }))}">${on ? '✕' : ''}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table></div><dl class="bv-dl sm">${D.B1.map(([c, t]) => `<dt>${c}</dt><dd>${esc(t)}</dd>`).join('')}</dl>`)}
  ${card('Compétences pas encore couvertes', un.length ? `<p>C'est normal au premier semestre. Dis comment tu vas les couvrir.</p>${un.map(c => `<div class="bv-form"><b>${c}</b>${sel('gap', c, 'v', D.GAPPLAN, L.gapplan[c], { lab: 'Plan pour ' + c })}</div>`).join('')}` : ban('info', 'Toutes les cases sont cochées. Es-tu sûr de pouvoir toutes les défendre ?'))}
  ${review(V, 'syn', D.synthIssues(L).concat(un.filter(c => L.gapplan[c] !== D.GAPOK[c]).map(c => `${c} : le plan ne permet pas de la couvrir.`)), 'Aucune croix en trop, aucun oubli.')}${ban('info', 'Le jour de l\'épreuve, c\'est le modèle officiel de la session qui compte : ce tableau t\'apprend à le remplir.')}`;
};
PAGES.publier = V => {
  const L = V.L, s = L.site;
  return `${h1('Publication du portfolio', 'Ce que le jury verra en cliquant sur ton lien', s.on ? pill('Publié le ' + DT.fr(s.on), 'ok') : pill('Non publié', 'warn'))}
  <div class="bv-g2">${card('Qui peut l\'ouvrir ?', radios('site', 'x', 'access', D.ACCESS, s.access))}${card('Les liens', `<div class="bv-fa">${doB('Tester comme si j\'étais le jury', 'site.test', {}, { i: 'eye' })}</div><ul class="bv-pr">${D.LINKS.map(([k, t]) => `<li>${ic('web')}<span>${esc(t)}</span>${s.tested ? (s.links[k] ? pill('s\'ouvre', 'ok') : `${pill('erreur 404 : page introuvable', 'ko')} ${doB('Corriger le lien', 'site.fix', { id: k }, { i: 'pen' })}`) : pill('non testé')}</li>`).join('')}</ul><div class="bv-fa">${doB('Publier', 'site.pub', {}, { pri: 1, i: 'send', ok: 'Portfolio publié. Envoie le lien à Léa pour un dernier essai.' })}</div>`)}</div>
  ${ban('info', 'À la session 2026, un portfolio inaccessible coûtait 10 points à l\'épreuve E5, et un tableau de synthèse absent, 2 points. Vérifie la règle de ta session.')}`;
};
PAGES.projet = V => {
  const L = V.L, p = L.proj;
  return `${h1('Mon projet professionnel', L.target ? `Cap : ${esc(D.job(L.target).t)}` : '')}<div class="bv-g3">${[['court', 'Dans les trois mois'], ['moyen', 'À la fin du BTS'], ['long', 'Un à trois ans après']].map(([k, t]) => card(t, radios('proj', 'x', k, D.STEPS[k], p[k]))).join('')}</div>${review(V, 'proj', D.projOk(L) ? [] : ['Au moins une étape est vide, trop vague ou hors d\'atteinte. Chaque étape doit rendre la suivante possible.'], 'Chaque étape prépare la suivante. Tu sauras répondre à « où vous voyez-vous dans trois ans ? ».')}`;
};

// ===================================================================== oral blanc de l'épreuve E5
PAGES.oral = (V, id) => {
  const L = V.L, i = Math.max(0, D.ORAL.findIndex(q => q.id === id)), Q = D.ORAL[i], o = L.oral[Q.id] || {}; const seen = V.ui.rev['or' + Q.id]; const flip = i % 2 === 0;
  const two = flip ? [['weak', Q.weak], ['solid', Q.solid]] : [['solid', Q.solid], ['weak', Q.weak]];
  return `${h1('Oral blanc', 'Six questions de jury. Réponds à voix haute, puis compare.', `<span class="bv-chr" role="timer">${chrono(V)}</span>${btn(V.ui.t0 ? 'Arrêter le chronomètre' : 'Lancer le chronomètre', 'chr', { i: 'clock' })}`)}
  <div class="bv-stepper">${D.ORAL.map((q, k) => `<button type="button" class="${k === i ? 'on' : ''} ${L.oral[q.id] && L.oral[q.id].lv ? 'done' : ''}" data-go="oral/${q.id}" aria-label="Question ${k + 1}">${k + 1}</button>`).join('')}</div>
  ${card(`Question ${i + 1} ${pill(Q.c, 'info')}`, `<p class="bv-qj">« ${esc(Q.q)} »</p>${ta('oral', Q.id, 'mine', o.mine || '', { t: 'Ma réponse, en quelques mots-clés', h: 'Vise une minute à voix haute : un fait, ce que tu as fait, comment tu l\'as vérifié.', rows: 4 })}${seen ? '' : `<div class="bv-fa">${btn('J\'ai répondu : comparer', 'rev', { x: 'or' + Q.id, pri: 1, i: 'eye' })}</div>`}`)}
  ${seen ? `${card('Laquelle convaincrait un jury ?', `${radios('oral', Q.id, 'best', two, o.best)}${o.best ? (o.best === 'solid' ? ban('ok', `Oui. ${esc(Q.look)}`) : ban('warn', `Elle se laisse écouter, mais rien ne s'y vérifie. Le jury cherche ceci : ${esc(Q.look.charAt(0).toLowerCase() + Q.look.slice(1))}`)) : ''}`)}
  ${card('Je m\'évalue', `<p class="bv-muted">Relis ta réponse, pas l'exemple. L'échelle est celle de la grille du jury.</p><div class="bv-seg" role="group" aria-label="Mon niveau">${D.GRID.map(([k, t]) => `<button type="button" class="${o.lv === k ? 'on' : ''}" aria-pressed="${o.lv === k}" data-a="do" data-op="oral.set" data-arg="${esc(JSON.stringify({ id: Q.id, patch: { lv: k } }))}">${esc(t)}</button>`).join('')}</div>${o.lv && i < D.ORAL.length - 1 ? `<div class="bv-fa">${btn('Question suivante', 'goto', { x: 'oral/' + D.ORAL[i + 1].id, pri: 1 })}</div>` : ''}`)}` : ''}`;
};
const chrono = V => { const s = V.ui.t0 ? Math.floor((Date.now() - V.ui.t0) / 1000) : V.ui.tv || 0; return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ===================================================================== aide
const MEMO = [['Veille', 'Surveiller régulièrement des sources choisies, pour ne pas découvrir trop tard ce qui te concerne.'], ['Flux RSS', 'Une adresse qui publie la liste des nouveautés d\'un site. Un lecteur de flux les rassemble au même endroit.'], ['Source primaire', 'Celle qui a produit l\'information : le fabricant, l\'organisme officiel, l\'auteur de la mesure.'], ['Recouper', 'Vérifier une information avec une deuxième source, indépendante de la première.'], ['Curation', 'Choisir, trier et transmettre ce qui compte pour quelqu\'un.'], ['CERT-FR', 'Centre de l\'État qui publie des avis et des alertes sur les failles informatiques.'], ['Portfolio', 'Un site qui montre ce que tu as fait, avec des preuves.'], ['Tableau de synthèse', 'Le tableau qui relie tes réalisations aux compétences du bloc 1.'], ['Traces en ligne', 'Tout ce qui apparaît quand on cherche ton nom.']];
PAGES.memo = () => `${h1('Mémo', 'Les mots du cours, en une phrase chacun')}${card('', `<dl class="bv-dl">${MEMO.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`)}`;
PAGES.hist = V => `${h1('Historique', 'Ce que tu as fait dans cet espace')}${card('', V.L.log.length ? `<ul class="bv-log">${V.L.log.map(l => `<li>${fmtDate(l.d)}<span>${esc(l.t)}</span></li>`).join('')}</ul>` : '<p class="bv-empty">Rien pour l\'instant.</p>')}`;

// ===================================================================== fenêtre de saisie, actions
function modalHTML(V) {
  const m = V.ui.modal; if (!m) return '';
  return `<div class="bv-mb" data-a="mclose"></div><div class="bv-modal" role="dialog" aria-modal="true" aria-labelledby="bv-mt"><header><h2 id="bv-mt">${esc(m.t)}</h2>${btn('', 'mclose', { i: 'x', title: 'Fermer' })}</header><div class="bv-mc">${m.h}</div><footer>${btn('Annuler', 'mclose')}${btn(m.ok || 'Confirmer', 'mok', { pri: true })}</footer></div>`;
}
const ACT = {
  do: (V, x, el) => { const op = el.dataset.op, a = JSON.parse(el.dataset.arg || '{}'); const r = V.act(op, a, el.dataset.ok); if (r !== undefined && el.dataset.go2) V.go(el.dataset.go2); },
  rev: (V, x) => { V.ui.rev[x] = true; V.paint(); },
  goto: (V, x) => V.go(x),
  burger: V => { const w = V.root.classList.contains('narrow'); V.ui.nav = V.ui.nav == null ? w : !V.ui.nav; V.paint(); },
  pop: (V, x) => { V.ui.pop = V.ui.pop === x ? null : x; V.paint(); },
  mclose: V => { V.ui.modal = null; V.paint(); }, mok: V => { const m = V.ui.modal; if (m && m.run) m.run(V); },
  jadd: V => { const f = V.F('jr'); if (V.act('journal.add', { did: f.did, hard: f.hard, next: f.next }, 'Page enregistrée.')) { V.clear('jr'); V.paint(); } },
  nsave: V => { const f = V.F('nt'); if (V.act('note.save', { n: V.L.n, did: f.did, why: f.why, chk: f.chk }, 'Trace gardée.')) { V.clear('nt'); V.paint(); } },
  srun: V => { const q = V.ui.q.sq != null ? V.ui.q.sq : (V.L.hist[0] || {}).q; V.act('search.run', { q }); },
  sop: (V, x) => { const q = V.ui.q.sq != null ? V.ui.q.sq : (V.L.hist[0] || {}).q || ''; V.ui.q.sq = x === '"  "' ? (q.trim() ? `"${q.trim().replace(/"/g, '')}"` : '""') : `${q.trim()} ${x === '-mot' ? '-' : x}`.trimStart(); V.paint(); const i = V.root.querySelector('[data-k="sq"]'); if (i) { i.focus(); const n = i.value.endsWith('"') ? i.value.length - 1 : i.value.length; try { i.setSelectionRange(n, n); } catch (e) { /* champ sans sélection */ } } },
  sre: (V, x) => { V.ui.q.sq = x; V.act('search.run', { q: x }); },
  rf: (V, x) => { V.ui.q.rf = x; V.paint(); },
  fadd: V => { const f = V.F('nf'); if (V.act('feed.add', { url: f.url, folder: f.folder }, r => `Flux trouvé : ${esc(r.t)}. Ajouté.`)) { V.clear('nf'); V.paint(); } },
  rule: (V, x) => { V.ui.modal = { t: 'Filtrer « ' + D.feed(x).t + ' »', ok: 'Appliquer le filtre', h: `<p>Ne garder que les articles qui contiennent ce mot. Choisis un produit utilisé par Aurora.</p><label class="bv-f"><span>Mot à garder</span><input type="text" data-k="ru|kw" data-enter="mok" data-autofocus autocomplete="off" value="${esc(V.L.rules[x] || '')}"></label>${invent()}`, run: W => { const kw = W.F('ru').kw; if (!String(kw || '').trim()) { W.toast('Tape un mot à garder.', 'ko'); return; } W.ui.modal = null; W.act('feed.rule', { id: x, kw }, 'Filtre actif : le bruit est coupé.'); W.clear('ru'); } }; V.paint(); },
  advt: V => { V.ui.q.advo = !V.ui.q.advo; V.paint(); },
  advgo: V => { const q = advQuery(V.F('adv')); V.ui.q.sq = q; V.act('search.run', { q }); },
  chr: V => { if (V.ui.t0) { V.ui.tv = Math.floor((Date.now() - V.ui.t0) / 1000); V.ui.t0 = 0; clearInterval(V.ui.ti); } else { V.ui.t0 = Date.now(); clearInterval(V.ui.ti); V.ui.ti = setInterval(() => { const n = V.root.isConnected && V.root.querySelector('.bv-chr'); if (!V.root.isConnected) clearInterval(V.ui.ti); else if (n) n.textContent = chrono(V); }, 500); } V.paint(); },
  xml: (V, x) => { V.ui.modal = { t: 'Ce que reçoit ton lecteur', ok: 'Compris', h: `<p>Un flux RSS est un simple fichier. Chaque balise <code>item</code> est un article : un titre, une date, un résumé.</p>${rawFeed(x)}`, run: W => { W.ui.modal = null; W.paint(); } }; V.paint(); },
  relcopy: V => { const L = V.L; V.act('apply.set', { patch: { relmsg: relText(L) } }, 'Message de relance préparé : relis-le avant l\'envoi.'); },
  aladd: V => { const f = V.F('al'); if (V.act('alert.add', { q: f.q, freq: f.freq, to: f.to }, 'Alerte créée.')) { V.clear('al'); V.ui.rev.al = false; V.paint(); } },
  fnew: (V, x) => { const id = V.act('fiche.new', { src: x || null }); if (id) V.go('fiches/' + id); },
  bank: (V, x) => { const [k, i] = x.split('|'); V.act('letter.set', { patch: { [k]: D.LBANK[k][+i] } }, 'Exemple recopié : à toi de le relire et de le changer.'); },
};
const setSel = (V, t) => { try { WR[t.dataset.op](V.L, t.dataset.x, t.dataset.f, t.value); } catch (e) { if (!e.bv) console.error(e); V.toast(esc(e.message), 'ko'); } V.ctx.changed && V.ctx.changed(); V.paint(); };
const CH = {
  sel: (V, x, t) => setSel(V, t), rad: (V, x, t) => setSel(V, t),
  rule: (V, x, t) => V.act('env.set', { patch: { [x]: t.checked } }), cvon: (V, x, t) => V.act('cv.on', { k: x, on: t.checked }), cvl: (V, x, t) => V.act('cv.line', { id: x, patch: { on: t.checked } }),
  scan: (V, x, t) => { V.ui.q.scan = t.checked; V.paint(); }, bit: (V, x) => V.act('bull.item', { id: x }), psk: (V, x) => V.act('prof.skill', { id: x }), rpf: (V, x) => { const [id, p] = x.split('|'); V.act('real.proof', { id, p }); },
};
})(typeof window !== 'undefined' ? window : globalThis);

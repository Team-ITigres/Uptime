/* Uptime · Analyse de risque et PSSI — console « Atelier Risques » (outil de gestion des risques simulé, sans marque réelle).
   Structure inspirée des outils d'analyse de risque du marché : une étude, ses cinq ateliers, des bibliothèques, un registre,
   la conformité et la gouvernance. Monté par ENGINE.consoles(L).mount(el, ctx). Toute mutation passe par RK.act puis ctx.changed().
   Classes préfixées .rk- (course.css). Aucun niveau n'est figé : tout est recalculé par G.RK à chaque affichage. */
(function (G) {
'use strict';
const RK = G.RK, Q = RK.q, U = RK.util; const { esc, eur, num, DT, parseNum, norm } = U;
const P = d => `<path d="${d}"/>`;
const IC = {
  home: P('M3 11 12 4l9 7') + P('M5 10v10h14V10'), flag: P('M5 21V4') + P('M5 4h11l-2 4 2 4H5'), layers: P('m12 3 9 5-9 5-9-5z') + P('m3 13 9 5 9-5'),
  bolt: P('M13 2 4 14h7l-1 8 9-12h-7z'), shield: P('M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z'), target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  users: '<circle cx="9" cy="8" r="3"/>' + P('M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6') + P('M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6'), route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/>' + P('M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6'),
  graph: '<circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="12" r="2"/>' + P('M7 6h4l6 5M7 18h4l6-5'), grid: '<rect x="3" y="3" width="18" height="18" rx="2"/>' + P('M3 9h18M3 15h18M9 3v18M15 3v18'),
  list: P('M8 6h13M8 12h13M8 18h13') + P('M3 6h.01M3 12h.01M3 18h.01'), check: P('m5 12 5 5 9-10'), doc: P('M6 3h9l4 4v14H6z') + P('M14 3v5h5') + P('M9 13h7M9 17h5'),
  book: P('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z') + P('M4 19V5') + P('M9 7h6'), stamp: P('M8 21h8') + P('M6 17h12v-3H6z') + P('M10 14V9a2 2 0 1 1 4 0v5'), ban: '<circle cx="12" cy="12" r="9"/>' + P('m6 6 12 12'),
  chart: P('M4 20V10M10 20V4M16 20v-7M22 20H2'), mail: '<rect x="3" y="5" width="18" height="14" rx="2"/>' + P('m3 7 9 6 9-6'), clock: '<circle cx="12" cy="12" r="9"/>' + P('M12 7v5l3 2'),
  search: '<circle cx="11" cy="11" r="6"/>' + P('m20 20-4.5-4.5'), menu: P('M4 6h16M4 12h16M4 18h16'), x: P('M6 6l12 12M18 6 6 18'), plus: P('M12 5v14M5 12h14'), chev: P('m6 9 6 6 6-6'), right: P('m9 6 6 6-6 6'),
  ok: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), warn: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), err: '<circle cx="12" cy="12" r="9"/>' + P('m9 9 6 6M15 9l-6 6'), info: '<circle cx="12" cy="12" r="9"/>' + P('M12 11v6M12 7.5h.01'),
  trash: P('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'), edit: P('M4 20h4L19 9l-4-4L4 16z'), link: P('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1') + P('M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/>' + P('M8 11V7a4 4 0 0 1 8 0v4'), send: P('M3 11 21 3l-8 18-2-8z'), eye: P('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12') + '<circle cx="12" cy="12" r="3"/>',
};
const ic = (n, c = '') => `<svg class="rk-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = '<svg class="rk-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity=".15"/><path d="M16 6 8 9.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12.5 16.5 15 19l4.5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ===================================================================== navigation
const NAV = [
  { k: 'home', t: 'Tableau de bord', i: 'home' },
  { sec: 'Étude', items: [['study', 'Cadre et participants', 'flag']] },
  { sec: 'Atelier 1 · Socle', items: [['vm', 'Valeurs métier et biens supports', 'layers'], ['er', 'Événements redoutés', 'bolt'], ['socle', 'Socle de sécurité', 'shield']] },
  { sec: 'Atelier 2', items: [['sr', 'Sources de risque', 'target']] },
  { sec: 'Atelier 3', items: [['eco', 'Cartographie de l\'écosystème', 'users'], ['ss', 'Scénarios stratégiques', 'route']] },
  { sec: 'Atelier 4', items: [['so', 'Scénarios opérationnels', 'graph']] },
  { sec: 'Atelier 5', items: [['matrix', 'Synthèse des risques', 'grid'], ['pacs', 'Plan de traitement (PACS)', 'check'], ['register', 'Registre des risques', 'list']] },
  { sec: 'Conformité', items: [['soa', 'Déclaration d\'applicabilité', 'doc'], ['homol', 'Homologation', 'stamp']] },
  { sec: 'Gouvernance', items: [['pssi', 'PSSI', 'book'], ['drg', 'Dérogations', 'ban'], ['comite', 'Comité de direction', 'chart']] },
  { sec: 'Référentiels', items: [['lib', 'Bibliothèques', 'book'], ['inbox', 'Messages', 'mail'], ['journal', 'Journal', 'clock']] },
];
const TITLES = { home: 'Tableau de bord', study: 'Cadre et participants', vm: 'Valeurs métier et biens supports', er: 'Événements redoutés', socle: 'Socle de sécurité', sr: 'Sources de risque', eco: 'Cartographie de l\'écosystème', ss: 'Scénarios stratégiques', so: 'Scénarios opérationnels', matrix: 'Synthèse des risques', pacs: 'Plan de traitement (PACS)', register: 'Registre des risques', soa: 'Déclaration d\'applicabilité', homol: 'Homologation', pssi: 'PSSI', drg: 'Dérogations', comite: 'Comité de direction', lib: 'Bibliothèques', inbox: 'Messages', journal: 'Journal' };
const SUB = { 'vm/bs': 'Biens supports', 'lib/acts': 'Actions élémentaires', 'lib/meas': 'Mesures de sécurité', 'lib/scales': 'Échelles et grille', 'ss/new': 'Nouveau scénario', 'pssi/new': 'Nouvelle règle', 'pssi/doc': 'Aperçu du document', 'comite/kpi': 'Indicateurs' };
const ATELIER_OF = { study: 'a1', vm: 'a1', er: 'a1', socle: 'a1', sr: 'a2', eco: 'a3', ss: 'a3', so: 'a4', matrix: 'a5', pacs: 'a5', register: 'a5' };

// ===================================================================== composants
const btn = (t, a, o = {}) => `<button type="button" class="rk-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const lk = (t, go) => `<a href="javascript:void 0" class="rk-lk" data-go="${esc(go)}">${t}</a>`;
const pill = (t, k = '') => `<span class="rk-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="rk-ban ${k}" role="${k === 'ko' ? 'alert' : 'note'}">${ic(k === 'ok' ? 'ok' : k === 'ko' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="rk-card ${o.cls || ''}">${t ? `<header class="rk-ch"><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="rk-cb">${body}</div></section>`;
const kpi = (label, val, sub, k = '') => `<div class="rk-kpi ${k}"><small>${esc(label)}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const fld = (label, inner, hint) => `<label class="rk-f"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const opt = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
const peopleOpts = (v, empty = 'Choisir…', excl = ['me']) => opt(Object.keys(RK.PEOPLE).filter(k => !excl.includes(k)).map(k => [k, `${RK.who(k)} · ${RK.role(k)}`]), v, empty);
const lvlPill = l => (l == null ? '<span class="rk-dim">—</span>' : `<span class="rk-lvl rk-l${l}">${RK.LEVELS[l]}</span>`);
const gChip = g => (g ? `<span class="rk-g rk-g${g}" title="${esc(RK.GLAB[g])}">G${g}</span>` : '<span class="rk-g rk-g0">G?</span>');
const vChip = v => (v ? `<span class="rk-v rk-v${v}" title="${esc(RK.VLAB[v])}">V${v}</span>` : '<span class="rk-v rk-v0">V?</span>');
const avatar = id => `<span class="rk-av" title="${esc(RK.who(id))}" aria-hidden="true">${esc(RK.initials(id))}</span>`;
const person = id => (id ? `<span class="rk-per">${avatar(id)}<span>${esc(RK.who(id))}</span></span>` : '<span class="rk-dim">Non désigné</span>');
const wkPill = s => pill(s, s === 'Validé' ? 'ok' : s === 'En cours' ? 'info' : '');
const zonePill = z => pill(RK.ZONES[z], z === 'danger' ? 'ko' : z === 'control' ? 'warn' : 'ok');
const tabs = (V, items, cur) => `<div class="rk-tabs" role="tablist">${items.map(([go, t]) => `<button type="button" role="tab" aria-selected="${cur === go}" class="${cur === go ? 'on' : ''}" data-go="${go}">${esc(t)}</button>`).join('')}</div>`;
const head = (t, sub, right = '') => `<div class="rk-ph"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="rk-phr">${right}</div></div>`;
const crumbs = route => { const parts = route.split('/'); const out = [['home', 'Atelier Risques']]; if (parts[0] !== 'home') out.push([parts[0], TITLES[parts[0]] || parts[0]]); if (parts[1]) out.push([route, SUB[route] || parts[1]]); return `<nav class="rk-bc" aria-label="Fil d'Ariane">${out.map(([g, t], i) => (i < out.length - 1 ? `<a href="javascript:void 0" data-go="${esc(g)}">${esc(t)}</a>${ic('right', 'xs')}` : `<span aria-current="page">${esc(t)}</span>`)).join('')}</nav>`; };
const scale = (name, labels, cur, x, c, dis) => `<div class="rk-scale" role="radiogroup" aria-label="${esc(name)}">${labels.map((t, i) => `<label class="rk-sc ${cur === i + 1 ? 'on' : ''} ${dis ? 'dis' : ''}" title="${esc(t)}"><input type="radio" name="${esc(name + x)}" value="${i + 1}" data-c="${c}" data-x="${esc(x)}" ${cur === i + 1 ? 'checked' : ''} ${dis ? 'disabled' : ''}><b>${i + 1}</b><span>${esc(t)}</span></label>`).join('')}</div>`;

// ===================================================================== montage
RK.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { f: {}, q: {}, modal: null, toasts: [], nav: null, gq: '', resid: { matrix: false, eco: false }, sel: null };
  const root = document.createElement('div'); root.className = 'rk-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  const emit = () => ctx.setUrl && ctx.setUrl('risques.aurora-sport.fr/#/' + L.ui.route);
  V.go = r => { ui.modal = null; ui.acct = false; ui.sel = null; L.ui.route = r; render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.rk-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, okMsg) => { try { const r = RK.act(L, op, a); if (okMsg) V.toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'ok'); ctx.changed && ctx.changed(); render(); return r === undefined ? true : r; } catch (e) { if (!e.rk) console.error(e); V.toast(esc(e.message), 'ko'); render(); return undefined; } };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'ko' ? 7000 : 4000); };
  V.F = key => (ui.f[key] = ui.f[key] || {});
  V.fv = (key, f, d) => { const o = ui.f[key]; return o && o[f] !== undefined ? o[f] : d; };
  V.clear = key => { delete ui.f[key]; };
  V.paint = () => render();
  function paintToasts() { const t = root.querySelector('.rk-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="rk-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  function badgeFor(k) {
    let n = 0;
    if (k === 'drg') n = L.drg.filter(d => d.state === 'À instruire').length + RK.kpi(L).drgExpired;
    if (k === 'inbox') n = L.inbox.filter(m => !m.read).length;
    if (k === 'er') n = L.er.filter(e => !RK.erG(L, e.id)).length;
    if (k === 'matrix') n = RK.kpi(L).above;
    return n ? `<em class="rk-nb" aria-label="${n} à traiter">${n}</em>` : '';
  }
  function navHTML() {
    const cur = L.ui.route.split('/')[0];
    const item = (k, t, i) => `<button type="button" class="rk-ni ${cur === k ? 'on' : ''}" data-go="${k}" ${cur === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${esc(t)}</span>${badgeFor(k)}</button>`;
    return `<div class="rk-nstudy"><small>Étude</small><b>${esc(L.study.name)}</b><span>${esc(L.study.ref)} · ${esc(L.study.state)}</span></div>` +
      NAV.map(n => n.sec ? `<div class="rk-nsec"><p>${esc(n.sec)}${(() => { const a = { 'Atelier 1 · Socle': 'a1', 'Atelier 2': 'a2', 'Atelier 3': 'a3', 'Atelier 4': 'a4', 'Atelier 5': 'a5' }[n.sec]; return a ? `<i class="rk-wkd ${L.wk[a] === 'Validé' ? 'ok' : L.wk[a] === 'En cours' ? 'run' : ''}" title="${esc(L.wk[a])}"></i>` : ''; })()}</p>${n.items.map(([k, t, i]) => item(k, t, i)).join('')}</div>` : item(n.k, n.t, n.i)).join('');
  }
  function topHTML() {
    const res = ui.gq.trim().length >= 2 ? RK.search(L, ui.gq) : null;
    return `<header class="rk-top"><button type="button" class="rk-ib rk-burger" data-a="burger" aria-label="Menu">${ic('menu')}</button>
      <div class="rk-brand" data-go="home">${LOGO}<b>Atelier Risques</b><span>Aurora</span></div><span class="rk-sim" title="Outil simulé dans Uptime : données fictives">Simulation</span>
      <div class="rk-gs">${ic('search')}<input type="search" data-k="__gs" value="${esc(ui.gq)}" placeholder="Rechercher un risque, une mesure, une règle…" aria-label="Recherche globale" autocomplete="off">
      ${res ? `<div class="rk-gsr" role="listbox">${res.length ? res.map(([k, t, go]) => `<button type="button" role="option" data-go="${esc(go)}"><small>${esc(k)}</small><span>${esc(t)}</span></button>`).join('') : '<p>Aucun résultat.</p>'}</div>` : ''}</div>
      <div class="rk-topr"><span class="rk-date" title="Date simulée">${ic('clock')}<span>${esc(DT.long(L.today))}</span></span><span class="rk-mew"><button type="button" class="rk-me" data-a="acct" aria-haspopup="true" aria-expanded="${!!ui.acct}">${avatar('me')}<span>Responsable infrastructure</span>${ic('chev', 'xs')}</button>
      ${ui.acct ? `<div class="rk-acm" role="menu"><div class="rk-acmh">${avatar('me')}<div><b>Responsable infrastructure</b><small>DSI · Aurora Sport</small></div></div>
        <dl><dt>Rôle dans l'étude</dt><dd>Expert technique, rédacteur du dossier</dd><dt>Méthode</dt><dd>EBIOS Risk Manager (guide ANSSI, version 1.5)</dd><dt>Espace</dt><dd>aurora-sport.fr</dd></dl>
        <button type="button" role="menuitem" data-go="journal">${ic('clock')}<span>Mon activité</span></button><button type="button" role="menuitem" disabled title="Indisponible dans la simulation">${ic('lock')}<span>Se déconnecter</span></button></div>` : ''}</span></div></header>`;
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae) && ae.dataset && ae.dataset.k) { fsel = `[data-k="${ae.dataset.k}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } }
    const sc = (root.querySelector('.rk-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 900; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 560);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { page = PAGE(V); } catch (e) { console.error(e); page = `<div class="rk-pg">${ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message))}</div>`; }
    root.innerHTML = `${topHTML()}<div class="rk-body ${navOpen ? '' : 'navc'}"><nav class="rk-nav" aria-label="Navigation">${navHTML()}</nav>${narrow && navOpen ? '<div class="rk-scrim" data-a="burger"></div>' : ''}<main class="rk-main"><div class="rk-pg">${crumbs(L.ui.route)}${page}</div></main></div>${ui.modal ? modalHTML(V) : ''}<div class="rk-toasts" aria-live="polite"></div>`;
    paintToasts(); const m = root.querySelector('.rk-main'); if (m) m.scrollTop = sc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
    if (ui.modal) { const d = root.querySelector('.rk-modal [data-autofocus], .rk-modal button'); if (d && !root.querySelector('.rk-modal').contains(document.activeElement)) d.focus(); }
  }
  root.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); const a = e.target.closest('[data-a]');
    if (ui.acct && !e.target.closest('.rk-mew')) { ui.acct = false; if (!g && !a) { render(); return; } }
    if (a && root.contains(a) && !a.disabled && a.tagName !== 'SELECT' && a.type !== 'checkbox' && a.type !== 'radio') { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (g && root.contains(g)) { e.preventDefault(); ui.gq = ''; if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (!t.dataset.k) return; store(t); if (t.dataset.k === '__gs' || t.dataset.rr != null) render(); });
  root.addEventListener('change', e => {
    const t = e.target; if (t.dataset.k) { store(t); if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio' || t.type === 'date' || t.dataset.rr != null) render(); }
    if (t.dataset.c) { const f = CH[t.dataset.c]; if (f) f(V, t.dataset.x, t); }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.acct) { ui.acct = false; render(); } else if (ui.modal) { ui.modal = null; render(); } else if (ui.gq) { ui.gq = ''; render(); } else if (ui.sel) { ui.sel = null; render(); } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.k === '__gs') { const b = root.querySelector('.rk-gsr [data-go]'); if (b) b.click(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.tagName !== 'BUTTON') { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  function store(t) {
    const k = t.dataset.k; if (k === '__gs') { ui.gq = t.value; return; }
    const [form, f] = k.split('|'); if (!f) { ui.q[k] = t.type === 'checkbox' ? t.checked : t.value; return; }
    const o = V.F(form);
    if (t.type === 'checkbox' && t.dataset.arr != null) { const cur = Array.isArray(o[f]) ? o[f] : (t.dataset.init ? JSON.parse(t.dataset.init) : []); o[f] = t.checked ? [...new Set(cur.concat(t.value))] : cur.filter(v => v !== t.value); }
    else if (t.type === 'checkbox') o[f] = t.checked; else o[f] = t.value;
  }
  let ro = null; try { ro = new ResizeObserver(() => { const w = root.clientWidth; if ((w < 900) !== root.classList.contains('narrow')) render(); }); ro.observe(root); } catch (e) { /* navigateur sans ResizeObserver */ }
  render(); emit();
  return { destroy() { if (ro) ro.disconnect(); }, go(r) { if (r) { L.ui.route = String(r).replace(/^.*#\/?/, '') || 'home'; render(); } } };
};

// champ de formulaire mémorisé (data-k = "form|champ")
const inp = (V, form, f, d, o = {}) => `<input type="${o.type || 'text'}" data-k="${form}|${f}" value="${esc(V.fv(form, f, d == null ? '' : d))}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.attrs || ''} aria-label="${esc(o.label || f)}">`;
const sel = (V, form, f, list, d, empty, o = {}) => `<select data-k="${form}|${f}" aria-label="${esc(o.label || f)}" ${o.attrs || ''}>${opt(list, V.fv(form, f, d), empty)}</select>`;
const txt = (V, form, f, d, o = {}) => `<textarea data-k="${form}|${f}" rows="${o.rows || 3}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} aria-label="${esc(o.label || f)}">${esc(V.fv(form, f, d == null ? '' : d))}</textarea>`;
const chk = (V, form, f, val, init, label) => { const cur = V.fv(form, f, init); return `<label class="rk-chk"><input type="checkbox" data-k="${form}|${f}" data-arr value="${esc(val)}" data-init='${esc(JSON.stringify(init || []))}' ${(cur || []).includes(val) ? 'checked' : ''}><span>${label}</span></label>`; };

// ===================================================================== pages
function PAGE(V) {
  const [p, a, b] = V.L.ui.route.split('/');
  const f = PAGES[p] || PAGES.home; return f(V, a, b);
}
const PAGES = {};

// ---------------------------------------------------------------- tableau de bord
PAGES.home = V => {
  const L = V.L; const k = RK.kpi(L); const al = RK.alerts(L);
  const go = { a1: 'study', a2: 'sr', a3: 'eco', a4: 'so', a5: 'matrix' };
  const steps = RK.ATELIERS.map(([id, n, t]) => `<li class="${L.wk[id] === 'Validé' ? 'ok' : L.wk[id] === 'En cours' ? 'run' : ''}" data-go="${go[id]}" role="button" tabindex="0"><span class="rk-stn">${n.slice(-1)}</span><div><b>${esc(n)}</b><small>${esc(t)}</small></div>${wkPill(L.wk[id])}</li>`).join('');
  return head(`${esc(L.study.name)}`, `Étude EBIOS Risk Manager ${esc(L.study.ref)} · commanditaire ${L.study.sponsor ? esc(RK.who(L.study.sponsor)) : 'non désigné'} · ouverte le ${DT.fr(L.study.start)}`, btn('Synthèse des risques', '', { i: 'grid' }).replace('<button', '<button data-go="matrix"'))
  + `<ol class="rk-steps">${steps}</ol>`
  + `<div class="rk-kpis">${kpi('Risques retenus', L.risks.length, `${k.brut[2] + k.brut[3]} élevé(s) ou critique(s) avant traitement`)}${kpi('Risques résiduels élevés ou critiques', k.above, k.above ? 'à traiter ou à faire accepter' : 'aucun', k.above ? 'ko' : 'ok')}
     ${kpi('Plan de traitement', `${k.nMeas} mesure${k.nMeas > 1 ? 's' : ''}`, `${eur(k.cost)} sur ${eur(RK.ENVELOPE)}`, k.over ? 'warn' : '')}${kpi('Avancement du plan', `${k.pctDone} %`, k.late ? `${k.late} mesure(s) en retard` : 'aucun retard', k.late ? 'warn' : '')}
     ${kpi('Dérogations actives', k.drgActive, k.drgExpired ? `${k.drgExpired} échue(s) à clôturer` : 'aucune échue', k.drgExpired ? 'ko' : '')}${kpi('Prochaine revue PSSI', DT.fr(L.pssi.next), L.pssi.next < L.today ? 'dépassée' : `version ${L.pssi.version}`, L.pssi.next < L.today ? 'ko' : '')}</div>`
  + `<div class="rk-two">${card('À traiter', al.length ? `<ul class="rk-al">${al.map(x => `<li class="${x.lvl}">${ic(x.lvl === 'ko' ? 'err' : x.lvl === 'warn' ? 'warn' : 'info')}<span>${esc(x.t)}</span>${lk('Ouvrir', x.go)}</li>`).join('')}</ul>` : ban('ok', 'Rien à traiter pour l\'instant.'))}
     ${card('Risques résiduels', miniMatrix(L, true), { right: lk('Synthèse', 'matrix') })}</div>`
  + card('Ce que dit la méthode', `<div class="rk-idg"><div><b>Cycle stratégique</b><span>Ateliers 1 à 3 et 5 : revus tous les ${L.study.cycleS || '…'} mois, ou après un changement majeur (nouveau prestataire, nouvelle activité).</span></div><div><b>Cycle opérationnel</b><span>Atelier 4 et suivi du plan : revus tous les ${L.study.cycleO || '…'} mois, ou après un incident ou une nouvelle menace.</span></div><div><b>Règle de calcul</b><span>Gravité = impact le plus fort de l'événement redouté. Vraisemblance = chemin d'attaque le plus probable, chaque chemin valant sa maille la plus faible.</span></div></div>`);
};
function miniMatrix(L, resid) {
  const cell = (g, v) => { const rs = L.risks.filter(r => { const i = RK.riskInfo(L, r); return resid ? i.gr === g && i.vr === v : i.gb === g && i.vb === v; }); return `<td class="rk-m${RK.level(g, v)}">${rs.map(r => `<span class="rk-mchip" data-go="register/${r.id}" role="button" tabindex="0">${r.id}</span>`).join('')}</td>`; };
  return `<table class="rk-mini" aria-label="Matrice ${resid ? 'résiduelle' : 'brute'}"><tbody>${[4, 3, 2, 1].map(g => `<tr><th>G${g}</th>${[1, 2, 3, 4].map(v => cell(g, v)).join('')}</tr>`).join('')}<tr><th></th>${[1, 2, 3, 4].map(v => `<th>V${v}</th>`).join('')}</tr></tbody></table>`;
}

// ---------------------------------------------------------------- étude
PAGES.study = V => {
  const L = V.L, s = L.study; const chks = RK.a1Checks(L);
  const parts = L.parts.map(p => `<tr><td>${person(p.who)}<small class="rk-dim">${esc(RK.role(p.who))}</small></td><td>${esc(RK.PROLES.find(r => r[0] === p.role)[1].split(' (')[0])}</td>${RK.ATELIERS.map(([a]) => `<td class="rk-c">${p.at.includes(a) ? `<span class="rk-dot on" title="Participe">●</span>` : '<span class="rk-dot">·</span>'}</td>`).join('')}<td>${btn('', 'part-edit', { x: p.who, i: 'edit', title: 'Modifier' })}${btn('', 'part-del', { x: p.who, i: 'trash', title: 'Retirer', cls: 'ghost' })}</td></tr>`).join('');
  const fp = 'part'; const who = V.fv(fp, 'who', ''); const cur = L.parts.find(p => p.who === who);
  return head('Cadre et participants', 'Atelier 1, première étape : à quoi sert l\'étude, sur quoi elle porte, qui décide et qui participe.', wkPill(L.wk.a1))
  + `<div class="rk-two">${card('Cadre de l\'étude', `
      ${fld('Nom de l\'étude', `<input type="text" value="${esc(s.name)}" data-c="study" data-x="name" aria-label="Nom de l'étude">`)}
      ${fld('Objectif de l\'étude', `<select data-c="study" data-x="obj" aria-label="Objectif">${opt(RK.OBJECTIVES, s.obj, 'Choisir l\'objectif…')}</select>`, 'Une étude sert à décider : son objectif dit quelle décision elle éclaire.')}
      ${fld('Périmètre métier et technique', `<select data-c="study" data-x="scope" aria-label="Périmètre">${opt(RK.SCOPES, s.scope, 'Choisir le périmètre…')}</select>`)}
      ${fld('Commanditaire', `<select data-c="study" data-x="sponsor" aria-label="Commanditaire">${peopleOpts(s.sponsor)}</select>`, 'La personne qui valide le cadre, le plan de traitement et les risques résiduels.')}
      <div class="rk-row2">${fld('Cycle stratégique (mois)', `<input type="number" min="1" max="120" value="${s.cycleS == null ? '' : s.cycleS}" data-c="study" data-x="cycleS" aria-label="Cycle stratégique en mois">`, 'Ateliers 1, 2, 3 et 5')}${fld('Cycle opérationnel (mois)', `<input type="number" min="1" max="120" value="${s.cycleO == null ? '' : s.cycleO}" data-c="study" data-x="cycleO" aria-label="Cycle opérationnel en mois">`, 'Atelier 4 et suivi du plan')}</div>
      <div class="rk-row2">${fld('Seuil de la zone de danger', `<input type="text" inputmode="decimal" value="${num(s.thr.danger, 1)}" data-c="thr" data-x="danger" aria-label="Seuil de danger">`, 'Niveau de menace d\'une partie prenante')}${fld('Seuil de la zone de contrôle', `<input type="text" inputmode="decimal" value="${num(s.thr.control, 1)}" data-c="thr" data-x="control" aria-label="Seuil de contrôle">`)}</div>`)}
    ${card('Contrôles avant validation de l\'atelier 1', chks.length ? `<ul class="rk-chks">${chks.map(([k, t]) => `<li class="${k}">${ic(k === 'ko' ? 'err' : 'warn')}<span>${esc(t)}</span></li>`).join('')}</ul>` : ban('ok', 'Atelier 1 complet.'), { right: btn('Valider l\'atelier 1', 'wk-validate', { x: 'a1', pri: true, dis: L.wk.a1 === 'Validé' }) })}</div>`
  + card('Participants', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>Personne</th><th>Rôle dans l'étude</th>${RK.ATELIERS.map(a => `<th class="rk-c" title="${esc(a[2])}">A${a[0].slice(1)}</th>`).join('')}<th></th></tr></thead><tbody>${parts}</tbody></table></div>
      <form class="rk-form rk-inline" data-form="${fp}" onsubmit="return false"><h3>${cur ? 'Modifier' : 'Ajouter'} un participant</h3>
      <div class="rk-row3">${fld('Personne', `<select data-k="${fp}|who" aria-label="Personne">${peopleOpts(who)}</select>`)}${fld('Rôle', sel(V, fp, 'role', RK.PROLES.map(r => [r[0], r[1].split(' (')[0]]), cur ? cur.role : '', 'Choisir…', { label: 'Rôle' }))}
      <div class="rk-f"><span>Ateliers</span><div class="rk-chks-h">${RK.ATELIERS.map(([a, n]) => chk(V, fp, 'at', a, cur ? cur.at : [], n.replace('Atelier ', 'A'))).join('')}</div></div></div>
      <div class="rk-fa">${btn(cur ? 'Enregistrer' : 'Ajouter', 'part-save', { pri: true, i: 'plus' })}</div>
      <details class="rk-help"><summary>Qui fait quoi ?</summary><p>Le guide EBIOS RM recommande d'associer la direction (cadrage et décision finale), les métiers (valeurs métier, gravité, acceptation), la DSI et les experts techniques (biens supports, scénarios opérationnels), le RSSI (animation) et, selon les sujets, le DPO, les achats et les finances. Un atelier sans les bonnes personnes produit des cotations que personne n'assume.</p></details></form>`);
};

// ---------------------------------------------------------------- valeurs métier et biens supports
PAGES.vm = (V, sub) => {
  const L = V.L; const t = tabs(V, [['vm', 'Valeurs métier'], ['vm/bs', 'Biens supports']], sub ? 'vm/' + sub : 'vm');
  if (sub === 'bs') {
    const vms = RK.VM0.filter(v => Q.vm(L, v.id).keep !== false);
    return head('Biens supports', 'Ce sur quoi reposent les valeurs métier : systèmes, logiciels, réseaux, accès, données et prestataires. Les attaques visent les biens supports.') + t
    + card('', `<div class="rk-tw"><table class="rk-t rk-tx"><thead><tr><th>Bien support</th><th>Type</th><th>Détenteur</th>${vms.map(v => `<th class="rk-c" title="${esc(v.label)}">${v.id}</th>`).join('')}</tr></thead><tbody>
      ${RK.BS0.map(b0 => { const b = Q.bs(L, b0.id); return `<tr><td><b>${b0.id}</b> ${esc(b0.label)}</td><td>${esc(b0.type)}</td><td class="rk-dim">${esc(b0.holder)}</td>${vms.map(v => `<td class="rk-c"><input type="checkbox" data-c="bslink" data-x="${b0.id}|${v.id}" ${b.vm.includes(v.id) ? 'checked' : ''} aria-label="${b0.id} supporte ${v.id}"></td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
      <p class="rk-note">Coche chaque valeur métier qu'un bien support sert. Un bien support non rattaché ne sera jamais analysé ; une valeur métier sans bien support n'a pas de chemin d'attaque.</p>`);
  }
  return head('Valeurs métier', 'Ce qui compte pour Aurora : les processus et les informations dont l\'atteinte ferait mal. On les retient, ou on les écarte en le justifiant.', wkPill(L.wk.a1)) + t
  + `<div class="rk-cards">${RK.VM0.map(v0 => { const v = Q.vm(L, v0.id); const fk = 'vm-' + v0.id;
    return `<section class="rk-card rk-vm ${v.keep === true ? 'kept' : v.keep === false ? 'out' : ''}"><header class="rk-ch"><h2><span class="rk-id">${v0.id}</span>${esc(v0.label)}</h2>${pill(v0.nat)}</header><div class="rk-cb"><p>${esc(v0.desc)}</p>
      <div class="rk-row2">${fld('Décision', `<select data-c="vmkeep" data-x="${v0.id}" aria-label="Décision ${v0.id}"><option value="" ${v.keep == null ? 'selected' : ''}>À qualifier</option><option value="1" ${v.keep === true ? 'selected' : ''}>Retenue dans le périmètre</option><option value="0" ${v.keep === false ? 'selected' : ''}>Écartée</option></select>`)}
      ${fld('Propriétaire', `<select data-c="vmowner" data-x="${v0.id}" ${v.keep === false ? 'disabled' : ''} aria-label="Propriétaire ${v0.id}">${peopleOpts(v.owner)}</select>`, 'Responsable métier de cette valeur')}</div>
      ${fld('Justification (obligatoire pour écarter)', `<textarea rows="2" data-k="${fk}|why" aria-label="Justification ${v0.id}">${esc(V.fv(fk, 'why', v.why))}</textarea>`)}
      <div class="rk-fa">${btn('Écarter avec cette justification', 'vm-out', { x: v0.id, cls: 'ghost', dis: v.keep === false })}</div>
      <p class="rk-dim">Biens supports : ${L.bs.filter(b => b.vm.includes(v0.id)).map(b => b.id).join(', ') || 'aucun'}</p></div></section>`; }).join('')}</div>`;
};

// ---------------------------------------------------------------- événements redoutés
PAGES.er = (V, id) => {
  const L = V.L;
  if (id && Q.er(L, id)) {
    const e0 = Q.er0(id), e = Q.er(L, id); const g = RK.erG(L, id); const vm = Q.vm0(e0.vm);
    return head(`${id} · ${esc(e0.label)}`, `Valeur métier ${e0.vm} : ${esc(vm.label)}`, `<span class="rk-big">${gChip(g)}<span>${g ? esc(RK.GSHORT[g]) : 'Cotation incomplète'}</span></span>`)
    + `<div class="rk-two">${card('Ce que l\'on sait', `<ul class="rk-facts">${e0.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul><p class="rk-note">Les faits viennent de l'atelier avec Antoine Renaud, Mehdi Bouzid et Claire Dubois. On cote l'impact <b>le plus défavorable réaliste</b>, sans tenir compte de la probabilité.</p>`)}
      ${card('Gravité calculée', g ? `<p class="rk-gcalc">${gChip(g)} <b>${esc(RK.GLAB[g])}</b></p><p>La gravité est l'impact le plus fort parmi les cinq dimensions : ${RK.erDriver(L, id).map(esc).join(', ')}.</p>` : ban('info', 'Cote les cinq dimensions : la gravité se calcule ensuite toute seule.'))}</div>`
    + card('Cotation des impacts', RK.DIMS.map(([k, t, lab]) => `<div class="rk-dim-row"><h3>${esc(t)}</h3>${scale(t, lab, e.imp[k], id + '|' + k, 'er')}</div>`).join(''), { right: lk('Revenir à la liste', 'er') });
  }
  return head('Événements redoutés', 'Ce qui peut arriver aux valeurs métier, et à quel point ce serait grave. Échelle de l\'étude : G1 à G4.', wkPill(L.wk.a1))
  + card('', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>ID</th><th>Événement redouté</th><th>Valeur métier</th>${RK.DIMS.map(d => `<th class="rk-c" title="${esc(d[1])}">${esc(d[1].split(' ')[0])}</th>`).join('')}<th>Gravité</th></tr></thead><tbody>
    ${RK.ER0.map(e0 => { const e = Q.er(L, e0.id); const g = RK.erG(L, e0.id); return `<tr class="rk-click" data-go="er/${e0.id}"><td><b>${e0.id}</b></td><td>${esc(e0.label)}</td><td>${e0.vm}</td>${RK.DIMS.map(([k]) => `<td class="rk-c">${e.imp[k] || '<span class="rk-dim">—</span>'}</td>`).join('')}<td>${gChip(g)}</td></tr>`; }).join('')}</tbody></table></div>`)
  + card('Échelle de gravité de l\'étude', `<div class="rk-tw"><table class="rk-t rk-scaletab"><thead><tr><th>Dimension</th>${[1, 2, 3, 4].map(g => `<th>${gChip(g)} ${esc(RK.GSHORT[g])}</th>`).join('')}</tr></thead><tbody>${RK.DIMS.map(([, t, lab]) => `<tr><th>${esc(t)}</th>${lab.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
};

// ---------------------------------------------------------------- socle de sécurité
PAGES.socle = V => {
  const L = V.L; const fk = 'gap'; const gid = V.fv(fk, 'id', '');
  return head('Socle de sécurité', 'Les référentiels qui s\'appliquent déjà au périmètre, leur état d\'application et les écarts constatés. Le socle couvre les menaces « classiques » ; les ateliers suivants traitent les scénarios ciblés.', wkPill(L.wk.a1))
  + card('Référentiels applicables', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>Référentiel</th><th>Type</th><th>Constat</th><th>État d'application</th></tr></thead><tbody>
    ${RK.REFS0.map(r0 => { const r = L.refs.find(x => x.id === r0.id); return `<tr><td><b>${esc(r0.label)}</b></td><td>${esc(r0.type)}</td><td class="rk-dim">${esc(r0.note)}</td><td><select data-c="ref" data-x="${r0.id}" aria-label="État ${esc(r0.label)}">${opt(RK.REF_STATUS, r.status, 'À renseigner…')}</select></td></tr>`; }).join('')}</tbody></table></div>`)
  + card('Écarts au socle', `${L.gaps.length ? `<div class="rk-tw"><table class="rk-t"><thead><tr><th>ID</th><th>Écart</th><th>Référentiel</th><th>Justification ou conséquence</th><th></th></tr></thead><tbody>${L.gaps.map(g => { const g0 = RK.GAPS.find(x => x.id === g.id); return `<tr><td><b>${g.id}</b></td><td>${esc(g0.label)}</td><td>${esc(g0.ref)}</td><td>${esc(g.why)}</td><td>${btn('', 'gap-del', { x: g.id, i: 'trash', title: 'Retirer', cls: 'ghost' })}</td></tr>`; }).join('')}</tbody></table></div>` : ban('info', 'Aucun écart enregistré.')}
    <form class="rk-form rk-inline" onsubmit="return false"><h3>Enregistrer un écart</h3><p class="rk-note">Constats remontés par l'audit interne et par Nathalie Roux. Tous ne concernent pas le périmètre de l'étude.</p>
    <div class="rk-row2">${fld('Constat', sel(V, fk, 'id', RK.GAPS.filter(g => !L.gaps.some(x => x.id === g.id)).map(g => [g.id, `${g.id} · ${g.label}`]), gid, 'Choisir un constat…', { label: 'Constat' }))}${fld('Justification ou conséquence', inp(V, fk, 'why', '', { ph: 'Ex. : ouvre un accès permanent à un tiers', label: 'Justification' }))}</div>
    <div class="rk-fa">${btn('Enregistrer l\'écart', 'gap-add', { pri: true, i: 'plus' })}</div></form>`);
};

// ---------------------------------------------------------------- atelier 2
PAGES.sr = (V, id) => {
  const L = V.L;
  if (id && Q.cp(L, id)) {
    const c0 = Q.cp0(id), c = Q.cp(L, id); const p = RK.pert(c); const fk = 'cp-' + id;
    return head(`${id} · ${esc(c0.sr)}`, `Objectif visé : ${esc(c0.ov)}`, p ? `<span class="rk-big"><span class="rk-pert p${p.lvl}">${esc(p.t)}</span><span>score ${p.s} / 12</span></span>` : '')
    + card('Cotation du couple', Object.entries(RK.CRIT).map(([k, [t, lab]]) => `<div class="rk-dim-row"><h3>${esc(t)}</h3><p class="rk-ev">${ic('info', 'xs')} ${esc(c0.ev[k])}</p>${scale(t, lab, c[k], id + '|' + k, 'cp')}</div>`).join(''), { right: lk('Revenir aux couples', 'sr') })
    + card('Décision', `<p>Règle de sélection de l'étude : score = motivation + ressources + activité. <b>Élevée</b> à partir de 10, <b>moyenne</b> de 7 à 9, <b>faible</b> en dessous. On retient les couples de pertinence moyenne ou élevée ; écarter ou retenir contre la règle demande une justification.</p>
      ${fld('Justification', `<textarea rows="2" data-k="${fk}|why" aria-label="Justification">${esc(V.fv(fk, 'why', c.why))}</textarea>`)}
      <div class="rk-fa">${btn('Retenir le couple', 'cp-keep', { x: id + '|1', pri: c.keep !== true, dis: !p })}${btn('Écarter le couple', 'cp-keep', { x: id + '|0', dis: !p })}${c.keep != null ? pill(c.keep ? 'Retenu' : 'Écarté', c.keep ? 'ok' : '') : ''}</div>`);
  }
  return head('Sources de risque et objectifs visés', 'Atelier 2 : qui pourrait attaquer la billetterie, pour obtenir quoi, et avec quelle pertinence. On raisonne en couples SR/OV.', `${wkPill(L.wk.a2)}${btn('Valider l\'atelier 2', 'wk-validate', { x: 'a2', pri: true, dis: L.wk.a2 === 'Validé' })}`)
  + card('', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>Couple</th><th>Source de risque</th><th>Objectif visé</th><th class="rk-c">Motiv.</th><th class="rk-c">Ress.</th><th class="rk-c">Activ.</th><th>Pertinence</th><th>Décision</th></tr></thead><tbody>
    ${RK.CP0.map(c0 => { const c = Q.cp(L, c0.id); const p = RK.pert(c); return `<tr class="rk-click" data-go="sr/${c0.id}"><td><b>${c0.id}</b></td><td>${esc(c0.sr)}</td><td>${esc(c0.ov)}</td><td class="rk-c">${c.m || '—'}</td><td class="rk-c">${c.r || '—'}</td><td class="rk-c">${c.a || '—'}</td><td>${p ? `<span class="rk-pert p${p.lvl}">${esc(p.t)} · ${p.s}</span>` : '<span class="rk-dim">À coter</span>'}</td><td>${c.keep == null ? '<span class="rk-dim">—</span>' : pill(c.keep ? 'Retenu' : 'Écarté', c.keep ? 'ok' : '')}</td></tr>`; }).join('')}</tbody></table></div>`)
  + (RK.wkChecks(L, 'a2').length ? card('Points à compléter', `<ul class="rk-chks">${RK.wkChecks(L, 'a2').map(([k, t]) => `<li class="${k}">${ic('err')}<span>${esc(t)}</span></li>`).join('')}</ul>`) : '');
};

// ---------------------------------------------------------------- atelier 3 : cartographie
function ecoSVG(L, resid) {
  const W = 560, C = 280, R1 = 86, R2 = 172, R3 = 262; const thr = L.study.thr;
  const rad = men => { if (men >= thr.danger) return R1 - Math.min(1, (men - thr.danger) / 4) * (R1 - 26); if (men >= thr.control) return R2 - (men - thr.control) / (thr.danger - thr.control) * (R2 - R1); return R3 - 8 - Math.min(1, men / thr.control) * (R3 - R2 - 16); };
  const sectors = { Prestataire: [292, 472], Partenaire: [100, 160], 'Fournisseur de service': [180, 240] }; // le haut de la cible (250° à 290°) reste libre pour les libellés des zones
  const byCat = {}; RK.PP0.forEach(p => { (byCat[p.cat] = byCat[p.cat] || []).push(p.id); });
  const pos = {}; Object.entries(byCat).forEach(([cat, ids]) => { const [a0, a1] = sectors[cat]; ids.forEach((id, k) => { pos[id] = (a0 + (a1 - a0) * (k + 0.5) / ids.length) * Math.PI / 180; }); });
  const node = (id, res, ghost) => { const t = RK.ppThreat(L, id, res); const v = RK.ppVals(L, id, res); const r = rad(t.men); const x = C + r * Math.cos(pos[id]), y = C + r * Math.sin(pos[id]); const s = 12 + v.d * v.p * 0.75; return { x, y, s, t }; };
  const rings = `<circle cx="${C}" cy="${C}" r="${R3}" class="rk-z3"/><circle cx="${C}" cy="${C}" r="${R2}" class="rk-z2"/><circle cx="${C}" cy="${C}" r="${R1}" class="rk-z1"/>
    <text x="${C}" y="${C - R1 + 16}" class="rk-zt" text-anchor="middle">Danger ≥ ${num(thr.danger, 1)}</text><text x="${C}" y="${C - R2 + 16}" class="rk-zt" text-anchor="middle">Contrôle ≥ ${num(thr.control, 1)}</text><text x="${C}" y="${C - R3 + 18}" class="rk-zt" text-anchor="middle">Veille</text>
    <circle cx="${C}" cy="${C}" r="16" class="rk-core"/><text x="${C}" y="${C + 4}" text-anchor="middle" class="rk-coret">Aurora</text>`;
  const arrows = resid ? RK.PP0.map(p => { const a = node(p.id, false), b = node(p.id, true); return Math.hypot(a.x - b.x, a.y - b.y) > 4 ? `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="rk-mv" marker-end="url(#rkarr)"/><circle cx="${a.x}" cy="${a.y}" r="${a.s}" class="rk-ghost"/>` : ''; }).join('') : '';
  const nodes = RK.PP0.map(p => { const n = node(p.id, resid); const pp = Q.pp(L, p.id); return `<g class="rk-pp rk-pz-${n.t.zone} ${pp.crit ? 'crit' : ''}" data-go="eco/${p.id}" role="button" tabindex="0" aria-label="${esc(p.name)} : menace ${num(n.t.men, 2)}, ${esc(RK.ZONES[n.t.zone])}"><circle cx="${n.x}" cy="${n.y}" r="${n.s}"/><text x="${n.x}" y="${n.y + n.s + 13}" text-anchor="middle">${esc(p.name.length > 18 ? p.name.slice(0, 17) + '…' : p.name)}</text><text x="${n.x}" y="${n.y + 4}" text-anchor="middle" class="rk-ppv">${num(n.t.men, 1)}</text></g>`; }).join('');
  return `<svg class="rk-eco" viewBox="0 0 ${W} ${W}" role="img" aria-label="Cartographie de la menace numérique de l'écosystème"><defs><marker id="rkarr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" class="rk-arrh"/></marker></defs>${rings}${arrows}${nodes}</svg>`;
}
PAGES.eco = (V, id) => {
  const L = V.L; const resid = V.ui.resid.eco;
  if (id && Q.pp(L, id)) {
    const p0 = Q.pp0(id), p = Q.pp(L, id); const tb = RK.ppThreat(L, id, false), tr = RK.ppThreat(L, id, true);
    const ms = RK.MEAS.filter(m => m.eff.pp && m.eff.pp[id]);
    return head(esc(p0.name), `${esc(p0.role)} · ${esc(p0.cat)}`, `<span class="rk-big">${zonePill(tb.zone)}<span>menace ${num(tb.men, 2)}</span></span>`)
    + `<div class="rk-two">${card('Cotation', Object.entries(RK.PPCRIT).map(([k, [t, lab]]) => `<div class="rk-dim-row"><h3>${esc(t)}</h3><p class="rk-ev">${ic('info', 'xs')} ${esc(p0.ev[k])}</p>${scale(t, lab, p[k], id + '|' + k, 'pp')}</div>`).join(''), { right: lk('Revenir à la cartographie', 'eco') })}
      ${card('Niveau de menace', `<div class="rk-formula"><div><small>Exposition</small><b>${tb.expo}</b><span>dépendance ${p.d} × pénétration ${p.p}</span></div><i>÷</i><div><small>Fiabilité cyber</small><b>${tb.fiab}</b><span>maturité ${p.m} × confiance ${p.c}</span></div><i>=</i><div class="z-${tb.zone}"><small>Menace</small><b>${num(tb.men, 2)}</b><span>${esc(RK.ZONES[tb.zone])}</span></div></div>
        <label class="rk-chk"><input type="checkbox" data-c="ppcrit" data-x="${id}" ${p.crit ? 'checked' : ''}><span>Partie prenante critique (retenue pour les scénarios stratégiques)</span></label>
        <h3>Mesures sur l'écosystème</h3>${ms.length ? `<ul class="rk-mlist">${ms.map(m => { const on = Q.pacs(L, m.id) && Q.pacs(L, m.id).status !== 'Abandonnée'; return `<li><div><b>${m.id}</b> ${esc(m.t)}<small>${Object.entries(m.eff.pp[id]).map(([k, d]) => `${RK.PPCRIT[k][0]} ${d > 0 ? '+' : ''}${d}`).join(', ')} · ${eur(m.cost)}</small></div>${on ? pill('Au plan', 'ok') : btn('Ajouter au plan', 'meas-add', { x: m.id, i: 'plus' })}</li>`; }).join('')}</ul>` : '<p class="rk-dim">Aucune mesure de la bibliothèque ne cible cette partie prenante.</p>'}
        <p class="rk-note">Menace résiduelle avec les mesures du plan : <b>${num(tr.men, 2)}</b> (${esc(RK.ZONES[tr.zone])}).</p>`)}</div>`;
  }
  const rows = RK.PP0.map(p0 => { const p = Q.pp(L, p0.id); const t = RK.ppThreat(L, p0.id, false), r = RK.ppThreat(L, p0.id, true);
    return `<tr class="rk-click" data-go="eco/${p0.id}"><td><b>${esc(p0.name)}</b><small class="rk-dim">${esc(p0.role)}</small></td><td>${esc(p0.cat)}</td><td class="rk-c">${p.d}</td><td class="rk-c">${p.p}</td><td class="rk-c">${p.m}</td><td class="rk-c">${p.c}</td><td class="rk-c"><b>${num(t.men, 2)}</b></td><td>${zonePill(t.zone)}</td><td class="rk-c">${num(r.men, 2)}</td><td>${p.crit ? pill('Critique', 'ko') : ''}</td></tr>`; }).join('');
  return head('Cartographie de l\'écosystème', 'Atelier 3 : qui, autour d\'Aurora, peut servir de porte d\'entrée. Niveau de menace = exposition (dépendance × pénétration) ÷ fiabilité cyber (maturité × confiance).', `${wkPill(L.wk.a3)}${btn('Valider l\'atelier 3', 'wk-validate', { x: 'a3', pri: true, dis: L.wk.a3 === 'Validé' })}`)
  + `<div class="rk-ecow">${card('Cartographie de la menace', `<div class="rk-seg" role="group" aria-label="Vue">${['Initiale', 'Résiduelle (avec les mesures du plan)'].map((t, i) => `<button type="button" data-a="eco-resid" data-x="${i}" aria-pressed="${resid === !!i}" class="${resid === !!i ? 'on' : ''}">${t}</button>`).join('')}</div>${ecoSVG(L, resid)}<div class="rk-leg"><span><i class="rk-lz1"></i>Danger : à traiter</span><span><i class="rk-lz2"></i>Contrôle : à surveiller</span><span><i class="rk-lz3"></i>Veille</span><span>Taille du disque : exposition</span></div>`)}
    ${card('Parties prenantes', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>Partie prenante</th><th>Catégorie</th><th class="rk-c" title="Dépendance">D</th><th class="rk-c" title="Pénétration">P</th><th class="rk-c" title="Maturité cyber">M</th><th class="rk-c" title="Confiance">C</th><th class="rk-c">Menace</th><th>Zone</th><th class="rk-c" title="Avec les mesures du plan">Résid.</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="rk-note">Les valeurs de départ viennent d'un premier tableau rempli par Karim. Ouvre chaque fiche et vérifie-les contre les constats.</p>`)}</div>`;
};

// ---------------------------------------------------------------- atelier 3 : scénarios stratégiques
function chainSVG(L, ss) {
  const c0 = Q.cp0(ss.cp); const items = [{ t: c0.sr, k: 'sr' }].concat(ss.path.map(id => ({ t: Q.pp0(id).name, k: 'pp' })), ss.er.map(id => ({ t: id + ' · ' + Q.er0(id).label, k: 'er' })));
  const w = 168, gap = 34, W = items.length * (w + gap); const wrap = s => { const words = s.split(' '); const lines = ['']; words.forEach(x => { if ((lines[lines.length - 1] + ' ' + x).length > 24) lines.push(x); else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + x).trim(); }); return lines.slice(0, 3); };
  return `<svg class="rk-chain" viewBox="0 0 ${W} 96" style="max-width:${W}px" role="img" aria-label="Chemin du scénario ${esc(ss.id)}">${items.map((it, i) => { const x = i * (w + gap); return `<rect x="${x}" y="8" width="${w}" height="76" rx="10" class="rk-cn-${it.k}"/>${wrap(it.t).map((ln, j) => `<text x="${x + 10}" y="${30 + j * 17}">${esc(ln)}</text>`).join('')}${i < items.length - 1 ? `<path d="M${x + w + 4} 46h${gap - 10}" class="rk-cl" marker-end="url(#rkarr2)"/>` : ''}`; }).join('')}<defs><marker id="rkarr2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 10 5 0 10z" class="rk-arrh"/></marker></defs></svg>`;
}
PAGES.ss = (V, sub) => {
  const L = V.L;
  if (sub === 'new') {
    const fk = 'ss'; const kept = L.cp.filter(c => c.keep === true);
    return head('Nouveau scénario stratégique', 'Un scénario stratégique raconte, en une phrase, comment une source de risque atteint son objectif : directement, ou en passant par une partie prenante.')
    + card('', kept.length ? `${fld('Couple source de risque / objectif visé', sel(V, fk, 'cp', kept.map(c => [c.id, `${c.id} · ${Q.cp0(c.id).sr} → ${Q.cp0(c.id).ov}`]), '', 'Choisir un couple retenu…', { label: 'Couple' }))}
      <div class="rk-f"><span>Chemin par l'écosystème (vide = attaque directe)</span><div class="rk-chks-h">${RK.PP0.map(p => chk(V, fk, 'path', p.id, [], `${esc(p.name)}${Q.pp(L, p.id).crit ? ' <em class="rk-crit">critique</em>' : ''}`)).join('')}</div></div>
      <div class="rk-f"><span>Événements redoutés atteints</span><div class="rk-chks-h">${RK.ER0.map(e => chk(V, fk, 'er', e.id, [], `${e.id} · ${esc(e.label)}`)).join('')}</div></div>
      ${fld('Scénario en une phrase', inp(V, fk, 't', '', { ph: 'Ex. : un groupe criminel compromet l\'éditeur et chiffre la billetterie avant le derby', label: 'Scénario' }))}
      <div class="rk-fa">${btn('Créer le scénario', 'ss-add', { pri: true, i: 'plus' })}${btn('Annuler', '', { cls: 'ghost' }).replace('<button', '<button data-go="ss"')}</div>` : ban('warn', 'Aucun couple n\'est retenu à l\'atelier 2 : un scénario stratégique part toujours d\'un couple retenu.'));
  }
  return head('Scénarios stratégiques', 'Atelier 3 : chemins de haut niveau, de la source de risque à l\'événement redouté. Leur gravité est celle des événements redoutés atteints.', btn('Nouveau scénario', '', { pri: true, i: 'plus' }).replace('<button', '<button data-go="ss/new"'))
  + L.ss.map(ss => { const g = Math.max(0, ...ss.er.map(e => RK.erG(L, e) || 0)); const so = L.so.find(s => s.ss === ss.id);
    return card(`<span class="rk-id">${ss.id}</span>${esc(ss.t)}`, `${chainSVG(L, ss)}<div class="rk-meta"><span>Couple ${ss.cp}</span><span>Gravité ${gChip(g || null)}</span><span>Scénario opérationnel : ${so ? lk(so.id, 'so/' + so.id) : '<span class="rk-dim">aucun</span>'}</span><span>Établi par ${esc(RK.who(ss.by))}</span></div>`, { right: ss.by === 'me' ? btn('', 'ss-del', { x: ss.id, i: 'trash', title: 'Supprimer', cls: 'ghost' }) : '' });
  }).join('');
};

// ---------------------------------------------------------------- atelier 4 : graphe d'attaque
function soSVG(L, so, sel) {
  const colW = 200, W = colW * 4 + 20; const cols = { C: [], R: [], T: [], E: [] }; so.nodes.forEach(id => cols[Q.act(id).ph].push(id));
  const H = Math.max(3, ...Object.values(cols).map(c => c.length)) * 92 + 50; const pos = {};
  RK.PHASES.forEach(([ph], i) => cols[ph].forEach((id, k) => { pos[id] = { x: 10 + i * colW + 10, y: 44 + k * 92 }; }));
  const best = (() => { const ps = RK.paths(so); if (!ps.length || RK.soCheck(L, so).length) return []; let b = null, bv = -1; ps.forEach(p => { const v = Math.min(...p.map(a => RK.actV(L, a, true))); if (v > bv) { bv = v; b = p; } }); return b || []; })();
  const onBest = (f, t) => { const i = best.indexOf(f); return i >= 0 && best[i + 1] === t; };
  const heads = RK.PHASES.map(([, t], i) => `<rect x="${10 + i * colW}" y="0" width="${colW - 8}" height="${H}" rx="10" class="rk-col"/><text x="${10 + i * colW + 12}" y="24" class="rk-colt">${esc(t)}</text>`).join('');
  const edges = so.edges.map(([f, t]) => { const a = pos[f], b = pos[t]; if (!a || !b) return ''; const x1 = a.x + 172, y1 = a.y + 32, x2 = b.x, y2 = b.y + 32; const same = Q.act(f).ph === Q.act(t).ph; const d = same ? `M${a.x + 86} ${a.y + 66} C${a.x + 86} ${a.y + 80} ${b.x + 86} ${b.y - 14} ${b.x + 86} ${b.y}` : `M${x1} ${y1} C${x1 + 30} ${y1} ${x2 - 30} ${y2} ${x2} ${y2}`; return `<path d="${d}" class="rk-edge ${onBest(f, t) ? 'best' : ''}" marker-end="url(#rkarr3)"/>`; }).join('');
  const nodes = so.nodes.map(id => { const a = Q.act(id), p = pos[id]; const vb = RK.actV(L, id, false), vr = RK.actV(L, id, true); const words = a.t.split(' '); const lines = ['']; words.forEach(w => { if ((lines[lines.length - 1] + ' ' + w).length > 27) lines.push(w); else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + w).trim(); });
    return `<g class="rk-node ${sel === id ? 'sel' : ''} ${best.includes(id) ? 'best' : ''}" data-a="so-pick" data-x="${id}" role="button" tabindex="0" aria-label="${esc(id + ' ' + a.t)}"><rect x="${p.x}" y="${p.y}" width="172" height="66" rx="8"/><text x="${p.x + 8}" y="${p.y + 15}" class="rk-nid">${id} · ${esc(a.tech)}</text>${lines.slice(0, 2).map((l, j) => `<text x="${p.x + 8}" y="${p.y + 32 + j * 14}">${esc(l)}${j === 1 && lines.length > 2 ? '…' : ''}</text>`).join('')}<text x="${p.x + 164}" y="${p.y + 15}" text-anchor="end" class="rk-nv v${vr}">V${vr}${vr !== vb ? ` (${vb})` : ''}</text></g>`; }).join('');
  return `<svg class="rk-so" viewBox="0 0 ${W} ${H}" role="img" aria-label="Graphe d'attaque ${esc(so.id)}"><defs><marker id="rkarr3" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z" class="rk-arrh"/></marker></defs>${heads}${edges}${nodes}</svg>`;
}
PAGES.so = (V, id) => {
  const L = V.L;
  if (id && Q.so(L, id)) {
    const so = Q.so(L, id); const ro = id !== 'SO-01'; const ss = so.ss && Q.ss(L, so.ss); const errs = RK.soCheck(L, so); const vb = RK.soV(L, so, false), vr = RK.soV(L, so, true);
    const r = Q.riskBySo(L, id); const lib = RK.ACTS.filter(a => a.so === id); const fk = 'risk-' + id;
    const pal = lib.map(a => `<li class="${so.nodes.includes(a.id) ? 'in' : ''}"><span class="rk-ph-${a.ph}">${esc(RK.PHASES[RK.phIdx(a.ph)][1])}</span><div><b>${a.id}</b> ${esc(a.t)}<small>${esc(a.tech)} · ${esc(RK.VLAB[a.v])}</small></div>${ro ? '' : so.nodes.includes(a.id) ? btn('', 'so-node', { x: a.id + '|0', i: 'trash', title: 'Retirer du graphe', cls: 'ghost' }) : btn('', 'so-node', { x: a.id + '|1', i: 'plus', title: 'Ajouter au graphe' })}</li>`).join('');
    return head(`${id} · mode opératoire`, ss ? `Rattaché à ${ss.id} : ${esc(ss.t)}` : 'Pas encore rattaché à un scénario stratégique', `<span class="rk-big">${vChip(vb)}<span>${vb ? esc(RK.VSHORT[vb]) : 'Graphe incomplet'}</span></span>`)
    + (ro ? ban('info', 'Graphe établi et validé en atelier avec Marion Chevalier : lecture seule.') : '')
    + (!ss && !ro ? card('Rattachement', `<div class="rk-row2">${fld('Scénario stratégique', sel(V, 'solink', 'ss', L.ss.filter(s => s.path.length).map(s => [s.id, `${s.id} · ${s.t}`]), '', 'Choisir…', { label: 'Scénario stratégique' }))}<div class="rk-fa">${btn('Rattacher', 'ss-link', { x: id, pri: true, i: 'link' })}</div></div>`) : '')
    + card('Graphe d\'attaque', `${so.nodes.length ? soSVG(L, so, V.ui.sel) : ban('info', 'Ajoute des actions élémentaires depuis la bibliothèque ci-dessous.')}
      ${ro ? '' : `<p class="rk-note">${V.ui.sel ? `<b>${esc(V.ui.sel)}</b> sélectionnée : clique sur une autre action pour créer (ou supprimer) le lien ${esc(V.ui.sel)} → action. Échap pour annuler.` : 'Clique sur une action, puis sur la suivante, pour tracer un lien. Les liens vont de gauche à droite (ou dans la même phase).'}</p>`}
      ${errs.length ? `<ul class="rk-chks">${errs.map(t => `<li class="ko">${ic('err')}<span>${esc(t)}</span></li>`).join('')}</ul>` : ban('ok', `Graphe cohérent. Vraisemblance ${vb ? esc(RK.VLAB[vb]) : '—'} ; avec les mesures du plan : ${vr ? esc(RK.VLAB[vr]) : '—'}. Le chemin le plus vraisemblable est surligné.`)}
      ${so.edges.length ? `<div class="rk-edges">${so.edges.map(([f, t]) => `<span class="rk-etag">${f} → ${t}${ro ? '' : `<button type="button" data-a="so-unlink" data-x="${f}|${t}" aria-label="Supprimer le lien ${f} vers ${t}">${ic('x', 'xs')}</button>`}</span>`).join('')}</div>` : ''}`, { right: lk('Tous les scénarios', 'so') })
    + card('Bibliothèque d\'actions élémentaires (MITRE ATT&CK)', `<ul class="rk-pal">${pal}</ul>`)
    + card('Risque issu du scénario', r ? `<p>${lk(`<b>${r.id}</b> · ${esc(r.t)}`, 'register/' + r.id)}</p><div class="rk-meta"><span>Gravité ${gChip(RK.riskInfo(L, r).gb)}</span><span>Vraisemblance ${vChip(RK.riskInfo(L, r).vb)}</span><span>Niveau ${lvlPill(RK.riskInfo(L, r).lb)}</span><span>Propriétaire ${person(r.owner)}</span></div>`
      : `<div class="rk-row2">${fld('Intitulé du risque', inp(V, fk, 't', 'Rançongiciel sur la billetterie par la télémaintenance de l\'éditeur', { label: 'Intitulé' }))}${fld('Propriétaire du risque', sel(V, fk, 'owner', Object.keys(RK.PEOPLE).filter(k => k !== 'me').map(k => [k, `${RK.who(k)} · ${RK.role(k)}`]), '', 'Choisir…', { label: 'Propriétaire' }), 'Celui qui a l\'autorité et le budget pour décider du traitement')}</div><div class="rk-fa">${btn('Créer le risque', 'risk-create', { x: id, pri: true, dis: !!errs.length || !ss })}</div>`);
  }
  return head('Scénarios opérationnels', 'Atelier 4 : comment, techniquement, la source de risque déroule son attaque. Séquence Connaître → Rentrer → Trouver → Exploiter, références MITRE ATT&CK.', `${wkPill(L.wk.a4)}${btn('Valider l\'atelier 4', 'wk-validate', { x: 'a4', pri: true, dis: L.wk.a4 === 'Validé' })}`)
  + card('', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>Scénario</th><th>Scénario stratégique</th><th class="rk-c">Actions</th><th>Vraisemblance</th><th>Avec le plan</th><th>Risque</th></tr></thead><tbody>${L.so.map(so => { const ss = so.ss && Q.ss(L, so.ss); const r = Q.riskBySo(L, so.id); return `<tr class="rk-click" data-go="so/${so.id}"><td><b>${so.id}</b></td><td>${ss ? esc(ss.id + ' · ' + ss.t) : '<span class="rk-dim">Non rattaché</span>'}</td><td class="rk-c">${so.nodes.length}</td><td>${vChip(RK.soV(L, so, false))}</td><td>${vChip(RK.soV(L, so, true))}</td><td>${r ? r.id : '—'}</td></tr>`; }).join('')}</tbody></table></div>`)
  + card('Échelle de vraisemblance', `<div class="rk-idg">${[1, 2, 3, 4].map(v => `<div><b>${vChip(v)} ${esc(RK.VSHORT[v])}</b><span>${esc(['L\'action demande des moyens hors de portée de la source, ou n\'a que peu de chances de réussir.', 'L\'action peut réussir avec des moyens significatifs.', 'L\'action a de fortes chances de réussir.', 'L\'action réussira presque certainement : aucune barrière efficace.'][v - 1])}</span></div>`).join('')}</div>`);
};

// ---------------------------------------------------------------- atelier 5 : synthèse des risques (matrice)
PAGES.matrix = V => {
  const L = V.L; const resid = V.ui.resid.matrix;
  const cell = (g, v) => { const rs = L.risks.filter(r => { const i = RK.riskInfo(L, r); return resid ? i.gr === g && i.vr === v : i.gb === g && i.vb === v; }); const lv = RK.level(g, v);
    return `<td class="rk-m${lv}" aria-label="G${g} V${v} : ${RK.LEVELS[lv]}">${rs.map(r => `<button type="button" class="rk-rchip" data-go="register/${r.id}" title="${esc(r.t)}">${r.id}</button>`).join('')}</td>`; };
  const rows = L.risks.map(r => { const i = RK.riskInfo(L, r); return `<tr class="rk-click" data-go="register/${r.id}"><td><b>${r.id}</b></td><td>${esc(r.t)}</td><td>${gChip(i.gb)} ${vChip(i.vb)}</td><td>${lvlPill(i.lb)}</td><td>${r.opt ? esc(r.opt) : '<span class="rk-dim">—</span>'}</td><td>${gChip(i.gr)} ${vChip(i.vr)}</td><td>${lvlPill(i.lr)}</td></tr>`; }).join('');
  return head('Synthèse des risques', 'Atelier 5 : la cartographie des risques, avant et après le plan de traitement. Niveaux calculés à partir de la gravité et de la vraisemblance, selon la grille de l\'étude.', `${wkPill(L.wk.a5)}`)
  + `<div class="rk-two">${card('Matrice gravité × vraisemblance', `<div class="rk-seg" role="group" aria-label="Vue">${['Risques bruts', 'Risques résiduels'].map((t, i) => `<button type="button" data-a="mx-resid" data-x="${i}" aria-pressed="${resid === !!i}" class="${resid === !!i ? 'on' : ''}">${t}</button>`).join('')}</div>
      <table class="rk-mx"><tbody>${[4, 3, 2, 1].map(g => `<tr><th scope="row">${gChip(g)}<small>${esc(RK.GSHORT[g])}</small></th>${[1, 2, 3, 4].map(v => cell(g, v)).join('')}</tr>`).join('')}<tr><td></td>${[1, 2, 3, 4].map(v => `<th scope="col">${vChip(v)}<small>${esc(RK.VSHORT[v])}</small></th>`).join('')}</tr></tbody></table>
      <div class="rk-leg">${RK.LEVELS.map((t, i) => `<span><i class="rk-m${i}"></i>${t}</span>`).join('')}</div>`)}
    ${card('Règle d\'acceptation', `<ul class="rk-rules">${RK.ACCEPT_RULE.map((t, i) => `<li>${lvlPill(i)}<span>${esc(t.split(' : ')[1])}</span></li>`).join('')}</ul><div class="rk-tip">${ic('info')}<p>La matrice résume, elle ne décide pas : deux risques dans la même case n'appellent pas forcément la même réponse. Garde toujours, à côté, le scénario, le propriétaire et la mesure.</p></div>`)}</div>`
  + card('Risques', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>ID</th><th>Risque</th><th>Brut</th><th>Niveau</th><th>Option</th><th>Résiduel</th><th>Niveau</th></tr></thead><tbody>${rows}</tbody></table></div>`);
};

// ---------------------------------------------------------------- PACS
PAGES.pacs = V => {
  const L = V.L; const cost = RK.pacsCost(L); const over = cost - RK.ENVELOPE; const fq = V.ui.q.pacsf || '';
  const rows = L.pacs.map(p => { const m = Q.meas(p.m); const fk = 'pm-' + p.m; const late = p.status !== 'Terminée' && p.status !== 'Abandonnée' && p.due && p.due < L.today;
    const risks = L.risks.filter(r => RK.measFor(L, r).includes(p.m)).map(r => r.id); const drg = L.drg.find(d => d.meas === p.m && d.state === 'Accordée' && d.end >= L.today);
    return `<tr class="${p.status === 'Abandonnée' ? 'off' : ''}"><td><b>${p.m}</b></td><td>${esc(m.t)}${drg ? `<small class="rk-warnt">Effet suspendu par ${lk(drg.id, 'drg/' + drg.id)} jusqu'au ${DT.fr(drg.end)}</small>` : ''}</td><td>${m.kind === 'eco' ? 'Écosystème' : 'Opérationnelle'}</td><td>${risks.join(', ') || (Object.keys(m.eff.pp || {}).map(k => Q.pp0(k).name).join(', ') || '—')}</td>
      <td><select data-c="pmset" data-x="${p.m}|owner" aria-label="Responsable ${p.m}">${peopleOpts(p.owner)}</select></td><td><input type="date" value="${esc(p.due)}" data-c="pmset" data-x="${p.m}|due" aria-label="Échéance ${p.m}" class="${late ? 'bad' : ''}"></td>
      <td><select data-c="pmset" data-x="${p.m}|status" aria-label="Statut ${p.m}">${opt(RK.PACS_STATUS, p.status)}</select></td><td class="rk-r">${eur(m.cost)}</td>
      <td><input type="text" data-k="${fk}|frein" value="${esc(V.fv(fk, 'frein', p.frein))}" placeholder="Freins, difficultés" aria-label="Freins ${p.m}"> ${btn('', 'pm-frein', { x: p.m, i: 'check', title: 'Enregistrer le frein' })}</td><td>${btn('', 'meas-del', { x: p.m, i: 'trash', title: 'Retirer du plan', cls: 'ghost', dis: p.status === 'Terminée' })}</td></tr>`; }).join('');
  const cat = RK.MEAS.filter(m => !Q.pacs(L, m.id) || Q.pacs(L, m.id).status === 'Abandonnée').filter(m => !fq || norm(m.id + m.t).includes(norm(fq)));
  return head('Plan d\'amélioration continue de la sécurité (PACS)', 'Les mesures retenues pour traiter les risques, avec un responsable, une échéance, un coût et un état d\'avancement.', `${wkPill(L.wk.a5)}${btn('Faire valider par le commanditaire', 'pacs-validate', { pri: true, i: 'stamp', dis: !!L.validated && L.wk.a5 === 'Validé' })}`)
  + (L.validated ? ban('ok', `Plan et risques résiduels validés par ${esc(RK.who(L.validated.by))} le ${DT.fr(L.validated.at)} (${eur(L.validated.cost)}).`) : '')
  + `<div class="rk-kpis">${kpi('Coût 2027 du plan', eur(cost), `enveloppe ${eur(RK.ENVELOPE)}`, over > 0 ? 'ko' : 'ok')}${kpi('Marge', eur(Math.max(0, -over)), over > 0 ? `dépassement de ${eur(over)}` : 'disponible', over > 0 ? 'ko' : '')}${kpi('Mesures', L.pacs.filter(p => p.status !== 'Abandonnée').length, `${L.pacs.filter(p => p.status === 'Terminée').length} terminée(s)`)}${kpi('Risques résiduels', RK.LEVELS.map((t, i) => `${L.risks.filter(r => RK.riskInfo(L, r).lr === i).length}`).join(' · '), 'faible · moyen · élevé · critique')}</div>`
  + card('Mesures du plan', L.pacs.length ? `<div class="rk-tw"><table class="rk-t rk-pacs"><thead><tr><th>ID</th><th>Mesure</th><th>Type</th><th>Traite</th><th>Responsable</th><th>Échéance</th><th>Statut</th><th class="rk-r">Coût 2027</th><th>Freins</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : ban('info', 'Le plan est vide : ajoute des mesures depuis le catalogue.'))
  + card('Traitement par risque', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>Risque</th><th>Propriétaire</th><th>Option</th><th>Mesures du catalogue qui agissent</th><th>Brut</th><th>Résiduel</th></tr></thead><tbody>${L.risks.map(r => { const i = RK.riskInfo(L, r); return `<tr><td><b>${r.id}</b> ${esc(r.t)}</td><td>${person(r.owner)}</td><td><select data-c="riskopt" data-x="${r.id}" aria-label="Option ${r.id}">${opt(RK.OPTS, r.opt, 'Choisir…')}</select></td><td>${RK.measFor(L, r).map(m => `<span class="rk-mtag ${Q.pacs(L, m) && Q.pacs(L, m).status !== 'Abandonnée' ? 'on' : ''}">${m}</span>`).join(' ')}</td><td>${lvlPill(i.lb)}</td><td>${lvlPill(i.lr)}</td></tr>`; }).join('')}</tbody></table></div>`)
  + card('Catalogue des mesures', `<div class="rk-filter">${ic('search')}<input type="search" data-k="pacsf" value="${esc(fq)}" data-rr placeholder="Filtrer le catalogue" aria-label="Filtrer le catalogue"></div><ul class="rk-mlist">${cat.map(m => `<li><div><b>${m.id}</b> ${esc(m.t)}<small>${m.kind === 'eco' ? 'Écosystème' : 'Opérationnelle'} · ${eur(m.cost)} · annexe A ${m.iso.join(', ')} · ${effText(m)}</small></div>${btn('Ajouter au plan', 'meas-add', { x: m.id, i: 'plus' })}</li>`).join('') || '<li class="rk-dim">Aucune mesure disponible.</li>'}</ul>`);
};
function effText(m) {
  const o = []; Object.entries(m.eff.act || {}).forEach(([a, v]) => o.push(`${a} plafonnée à V${v}`)); Object.entries(m.eff.g || {}).forEach(([r, d]) => o.push(`gravité de ${r} ${d}`)); Object.entries(m.eff.pp || {}).forEach(([p, e]) => o.push(`${Q.pp0(p).name} : ${Object.entries(e).map(([k, d]) => RK.PPCRIT[k][0].toLowerCase() + ' ' + (d > 0 ? '+' : '') + d).join(', ')}`));
  return o.join(' ; ') || 'aucun effet direct sur la cotation (mesure de contrôle)';
}

// ---------------------------------------------------------------- registre des risques et fiche
PAGES.register = (V, id) => {
  const L = V.L;
  if (id && Q.risk(L, id)) {
    const r = Q.risk(L, id); const i = RK.riskInfo(L, r); const so = Q.so(L, r.so); const ss = so && Q.ss(L, so.ss); const fa = 'acc-' + id, ft = 'ins-' + id;
    const need = RK.requiredAcceptor(L, r); const ms = RK.measFor(L, r);
    return head(`${id} · ${esc(r.t)}`, ss ? `Scénario ${ss.id} (${esc(ss.t)}) · mode opératoire ${so.id}` : '', `<span class="rk-big">${lvlPill(i.lr)}<span>niveau résiduel</span></span>`)
    + `<div class="rk-kpis">${kpi('Gravité brute', i.gb ? `G${i.gb}` : '—', i.gb ? RK.GSHORT[i.gb] : '')}${kpi('Vraisemblance brute', i.vb ? `V${i.vb}` : '—', i.vb ? RK.VSHORT[i.vb] : '')}${kpi('Niveau brut', i.lb == null ? '—' : RK.LEVELS[i.lb], '', `l${i.lb}`)}${kpi('Résiduel', i.lr == null ? '—' : `${RK.LEVELS[i.lr]}`, i.gr ? `G${i.gr} × V${i.vr}` : '', `l${i.lr}`)}</div>`
    + `<div class="rk-two">${card('Fiche', `<div class="rk-row2">${fld('Propriétaire du risque', `<select data-c="riskowner" data-x="${id}" aria-label="Propriétaire">${peopleOpts(r.owner)}</select>`)}${fld('Option de traitement', `<select data-c="riskopt" data-x="${id}" aria-label="Option">${opt(RK.OPTS, r.opt, 'Choisir…')}</select>`)}</div>
        ${fld('Prochaine revue', `<input type="date" value="${esc(r.review)}" data-c="riskreview" data-x="${id}" aria-label="Prochaine revue">`)}
        <h3>Mesures qui agissent sur ce risque</h3><ul class="rk-mlist">${ms.map(m => { const p = Q.pacs(L, m); return `<li><div><b>${m}</b> ${esc(Q.meas(m).t)}<small>${effText(Q.meas(m))}</small></div>${p ? pill(p.status, p.status === 'Terminée' ? 'ok' : p.status === 'En retard' ? 'ko' : 'info') : btn('Ajouter au plan', 'meas-add', { x: m, i: 'plus' })}</li>`; }).join('')}</ul>`, { right: lk('Registre', 'register') })}
      ${card('Acceptation du risque résiduel', `${r.acc ? ban('ok', `Accepté par <b>${esc(RK.who(r.acc.by))}</b> le ${DT.fr(r.acc.at)}, au niveau ${esc(RK.LEVELS[r.acc.lvl])}, valable jusqu'au ${DT.fr(r.acc.until)}.${r.acc.cond ? ` Conditions : ${esc(r.acc.cond)}` : ''}`) : ''}
        ${r.acc && r.acc.lvl !== i.lr ? ban('warn', 'Le niveau résiduel a changé depuis l\'acceptation : elle doit être renouvelée.') : ''}
        <p class="rk-note">${need === 'any' ? 'Niveau faible : acceptable en l\'état, une acceptation formelle reste possible.' : need === 'owner' ? `Niveau moyen : acceptation par le propriétaire (${esc(RK.who(r.owner))}) ou la direction générale, 12 mois au plus.` : need === 'gb' ? 'Niveau élevé : acceptation temporaire par le directeur général seulement, 6 mois au plus.' : need === 'none' ? 'Niveau critique : aucune acceptation possible.' : 'Niveau non calculable.'}</p>
        <div class="rk-row2">${fld('Accepté par', sel(V, fa, 'by', Object.keys(RK.PEOPLE).filter(k => k !== 'me').map(k => [k, `${RK.who(k)} · ${RK.role(k)}`]), r.owner, 'Choisir…', { label: 'Accepté par' }))}${fld('Valable jusqu\'au', inp(V, fa, 'until', DT.addMonths(L.today, 12), { type: 'date', label: 'Valable jusqu\'au' }))}</div>
        ${fld('Conditions', inp(V, fa, 'cond', '', { ph: 'Ex. : revue si une mesure prend plus d\'un mois de retard', label: 'Conditions' }))}
        <div class="rk-fa">${btn('Enregistrer l\'acceptation', 'risk-accept', { x: id, pri: true, i: 'stamp' })}</div>`)}</div>`
    + card('Transfert (assurance, contrat)', `${r.ins ? ban('info', `Transfert partiel : ${esc(r.ins.insurer)}, plafond ${eur(r.ins.cap)}, franchise ${eur(r.ins.ded)}. Conditions : ${r.ins.cond.map(esc).join(' ; ') || 'aucune'}.`) : ''}
      <p class="rk-note">Le transfert couvre une partie des conséquences financières ; il ne réduit ni la vraisemblance, ni l'atteinte aux personnes ou à l'image. Lis les conditions d'indemnisation.</p>
      <div class="rk-row3">${fld('Assureur ou contrat', inp(V, ft, 'insurer', r.ins ? r.ins.insurer : 'Contrat cyber (courtier d\'Aurora)', { label: 'Assureur' }))}${fld('Plafond de garantie (€)', inp(V, ft, 'cap', r.ins ? r.ins.cap : '', { label: 'Plafond' }))}${fld('Franchise (€)', inp(V, ft, 'ded', r.ins ? r.ins.ded : '', { label: 'Franchise' }))}</div>
      <div class="rk-f"><span>Conditions du contrat à respecter</span><div class="rk-chks-v">${[['plainte72', 'Dépôt de plainte dans les 72 heures après la découverte de l\'attaque (Code des assurances, art. L12-10-1)'], ['notif', 'Déclaration du sinistre à l\'assureur dans le délai du contrat'], ['socle', 'Mesures minimales déclarées au questionnaire : MFA des accès distants, sauvegardes hors ligne'], ['rancon', 'Paiement de la rançon couvert sans condition']].map(([k, t]) => chk(V, ft, 'cond', k, r.ins ? r.ins.cond : [], esc(t))).join('')}</div></div>
      <div class="rk-fa">${btn('Enregistrer le transfert', 'risk-transfer', { x: id, i: 'check' })}</div>`);
  }
  const fq = V.ui.q.regf || '';
  const rs = L.risks.filter(r => !fq || norm(r.id + r.t + RK.who(r.owner)).includes(norm(fq)));
  return head('Registre des risques', 'Le document de référence : un propriétaire, une option, des mesures, un niveau résiduel, une acceptation et une date de revue par risque.')
  + card('', `<div class="rk-filter">${ic('search')}<input type="search" data-k="regf" value="${esc(fq)}" data-rr placeholder="Filtrer par identifiant, intitulé, propriétaire" aria-label="Filtrer le registre"></div>
    <div class="rk-tw"><table class="rk-t"><thead><tr><th>ID</th><th>Risque</th><th>Propriétaire</th><th>Brut</th><th>Option</th><th>Mesures au plan</th><th>Résiduel</th><th>Acceptation</th><th>Prochaine revue</th></tr></thead><tbody>
    ${rs.map(r => { const i = RK.riskInfo(L, r); const ms = RK.measFor(L, r).filter(m => Q.pacs(L, m) && Q.pacs(L, m).status !== 'Abandonnée'); return `<tr class="rk-click" data-go="register/${r.id}"><td><b>${r.id}</b></td><td>${esc(r.t)}${r.ins ? ' <span class="rk-mtag on">assuré</span>' : ''}</td><td>${person(r.owner)}</td><td>${lvlPill(i.lb)}</td><td>${esc(r.opt || '—')}</td><td>${ms.join(', ') || '—'}</td><td>${lvlPill(i.lr)}</td><td>${r.acc ? `${esc(RK.who(r.acc.by))}<small class="rk-dim">jusqu'au ${DT.fr(r.acc.until)}</small>` : '<span class="rk-dim">—</span>'}</td><td class="${!r.review || r.review < L.today ? 'rk-kot' : ''}">${r.review ? DT.fr(r.review) : 'Non planifiée'}</td></tr>`; }).join('')}</tbody></table></div>`);
};

// ---------------------------------------------------------------- déclaration d'applicabilité
PAGES.soa = V => {
  const L = V.L; const linked = {}; L.pacs.filter(p => p.status !== 'Abandonnée').forEach(p => Q.meas(p.m).iso.forEach(c => { (linked[c] = linked[c] || []).push(p.m); }));
  const ctrls = Object.keys(RK.ISO).sort((a, b) => { const [x1, y1] = a.split('.').map(Number), [x2, y2] = b.split('.').map(Number); return x1 - x2 || y1 - y2; });
  return head('Déclaration d\'applicabilité (extrait)', 'ISO/IEC 27001:2022, 6.1.3 d : pour chaque mesure de l\'annexe A, applicable ou exclue, et pourquoi. Ici, les mesures qui touchent le périmètre de la billetterie.')
  + ban('info', 'La déclaration d\'applicabilité relie l\'analyse de risque au SMSI : chaque mesure du plan de traitement doit apparaître comme applicable, justifiée par le risque qu\'elle traite. La version complète (93 mesures) est tenue dans le cours Conformité.')
  + card('', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>Mesure</th><th>Intitulé (annexe A)</th><th>Mesures du plan</th><th>Applicabilité</th><th>Justification</th></tr></thead><tbody>
    ${ctrls.map(c => { const s = L.soa[c] || {}; const ln = linked[c] || []; const bad = ln.length && (s.app !== true || s.just !== RK.SOA_JUST[0]);
      return `<tr class="${bad ? 'warnrow' : ''}"><td><b>${c}</b></td><td>${esc(RK.ISO[c])}</td><td>${ln.map(m => `<span class="rk-mtag on">${m}</span>`).join(' ') || '<span class="rk-dim">—</span>'}</td><td><select data-c="soaapp" data-x="${c}" aria-label="Applicabilité ${c}"><option value="" ${s.app == null ? 'selected' : ''}>À qualifier</option><option value="1" ${s.app === true ? 'selected' : ''}>Applicable</option><option value="0" ${s.app === false ? 'selected' : ''}>Exclue</option></select></td><td><select data-c="soajust" data-x="${c}" aria-label="Justification ${c}">${opt(RK.SOA_JUST, s.just, 'Choisir…')}</select></td></tr>`; }).join('')}</tbody></table></div>`);
};

// ---------------------------------------------------------------- homologation
PAGES.homol = V => {
  const L = V.L; const h = L.homol; const fk = 'homol'; const pend = L.pacs.filter(p => p.status !== 'Terminée' && p.status !== 'Abandonnée');
  return head('Homologation de sécurité', 'La décision formelle, par une autorité qui engage l\'organisation, de mettre ou maintenir un système en service en connaissance des risques résiduels.')
  + `<div class="rk-two">${card('Dossier', `<ul class="rk-dossier">${[
      ['Étude de risque (ateliers 1 à 5)', Object.values(L.wk).every(x => x === 'Validé') || L.wk.a5 === 'Validé'], ['Plan de traitement validé', !!L.validated], ['Risques résiduels acceptés', L.risks.every(r => { const l = RK.riskInfo(L, r).lr; return l === 0 || (r.acc && r.acc.lvl === l); })],
      ['Déclaration d\'applicabilité à jour', L.pacs.every(p => Q.meas(p.m).iso.every(c => L.soa[c] && L.soa[c].app === true))], ['Mesures du plan réalisées', !pend.length]].map(([t, ok]) => `<li class="${ok ? 'ok' : 'ko'}">${ic(ok ? 'ok' : 'warn')}<span>${esc(t)}</span></li>`).join('')}</ul>
      <p class="rk-note">Pour les administrations, l'homologation est une obligation (référentiel général de sécurité, politique de sécurité des systèmes d'information de l'État). Aurora la pratique volontairement pour la billetterie : la décision a la même valeur de preuve devant un auditeur, un assureur ou un client.</p>`)}
    ${card('Décision', h ? `${ban(h.decision === 'Refus d\'homologation' ? 'ko' : 'ok', `<b>${esc(h.decision)}</b> signée par ${esc(RK.who(h.by))} le ${DT.fr(h.at)}${h.until ? `, valable jusqu'au ${DT.fr(h.until)}` : ''}.`)}${h.cond ? `<p><b>Réserves :</b> ${esc(h.cond)}</p>` : ''}` : `
      ${fld('Décision', sel(V, fk, 'decision', ['Homologation', 'Homologation provisoire (avec réserves)', 'Refus d\'homologation'], '', 'Choisir…', { label: 'Décision' }))}
      <div class="rk-row2">${fld('Autorité d\'homologation', sel(V, fk, 'by', Object.keys(RK.PEOPLE).filter(k => k !== 'me').map(k => [k, `${RK.who(k)} · ${RK.role(k)}`]), '', 'Choisir…', { label: 'Autorité' }))}${fld('Durée de validité (mois)', inp(V, fk, 'months', '', { type: 'number', label: 'Durée' }))}</div>
      ${fld('Réserves et conditions', txt(V, fk, 'cond', '', { ph: 'Ex. : réalisation des mesures M01 et M05 avant le 31 mars ; revue anticipée en cas d\'incident', label: 'Réserves' }))}
      <div class="rk-fa">${btn('Signer la décision', 'homol', { pri: true, i: 'stamp' })}</div>`)}</div>`;
};

// ---------------------------------------------------------------- PSSI
PAGES.pssi = (V, id) => {
  const L = V.L; const P = L.pssi; const draft = P.draft;
  const actions = `${draft ? '' : btn('Nouvelle version', 'pssi-draft', { i: 'edit' })}${draft ? btn('Ajouter une règle', '', { i: 'plus' }).replace('<button', '<button data-go="pssi/new"') : ''}${btn('Aperçu du document', '', { i: 'eye' }).replace('<button', '<button data-go="pssi/doc"')}`;
  if (id === 'doc') {
    return head(`Politique de sécurité des systèmes d'information · version ${esc(P.version)}`, `${esc(P.state)} · approuvée le ${DT.fr(P.approved)} par ${esc(RK.who(P.approver))} · prochaine revue le ${DT.fr(P.next)}`, lk('Revenir à l\'éditeur', 'pssi'))
    + `<article class="rk-docv">${RK.PSSI_SECTIONS.map(([n, t, d]) => `<h2>${n}. ${esc(t)}</h2><p>${esc(d)}</p>${n === '4' ? RK.DOMAINS.map(dm => { const rs = P.rules.filter(r => r.dom === dm && r.status === 'En vigueur'); return rs.length ? `<h3>${esc(dm)}</h3><ul>${rs.map(r => `<li><b>${r.id}</b> ${esc(r.text)}${r.sla ? ` (P1 : ${r.sla.P1} h, P2 : ${r.sla.P2} h, P3 : ${r.sla.P3} h, P4 : ${r.sla.P4} h)` : ''} <small>Responsable : ${esc(RK.who(r.owner))}${r.docs.length ? ` · déclinée par ${r.docs.join(', ')}` : ''}</small></li>`).join('')}</ul>` : ''; }).join('') : ''}${n === '7' ? `<ul>${RK.DOCS.map(d => `<li><b>${d[0]}</b> ${esc(d[1])} : ${esc(d[2])}</li>`).join('')}</ul>` : ''}`).join('')}</article>`;
  }
  if (id === 'new' || (id && Q.rule(L, id))) {
    const r = id === 'new' ? null : Q.rule(L, id); const fk = 'rule-' + (id || 'new'); const ro = !draft;
    const sla = r && r.id === 'R-MAJ-01';
    return head(r ? `Règle ${r.id}` : 'Nouvelle règle', r ? esc(r.dom) : 'Une règle de PSSI est courte, vérifiable, portée par un responsable et déclinée en procédures ou chartes.', lk('Revenir à la PSSI', 'pssi'))
    + (ro ? ban('info', 'La version publiée est en lecture seule. Crée une nouvelle version pour modifier les règles.') : '')
    + card('', `${fld('Domaine', sel(V, fk, 'dom', RK.DOMAINS, r ? r.dom : '', 'Choisir…', { label: 'Domaine', attrs: r ? 'disabled' : '' }))}
      ${fld('Énoncé de la règle', txt(V, fk, 'text', r ? r.text : '', { rows: 3, label: 'Énoncé' }))}
      ${sla ? `<div class="rk-f"><span>Délais de correction par priorité (heures, depuis la première détection)</span><div class="rk-row4">${['P1', 'P2', 'P3', 'P4'].map(k => fld(k, inp(V, fk, 'sla' + k, r.sla ? r.sla[k] : '', { label: 'Délai ' + k, type: 'number' }))).join('')}</div><small>Procédure de référence : PR-VUL-01 (cours Vulnérabilités).</small></div>` : ''}
      ${fld('Responsable de la règle', sel(V, fk, 'owner', Object.keys(RK.PEOPLE).filter(k => k !== 'me').map(k => [k, `${RK.who(k)} · ${RK.role(k)}`]), r ? r.owner : '', 'Choisir…', { label: 'Responsable' }))}
      <div class="rk-f"><span>Exigences (pour les règles d'accès)</span><div class="rk-chks-h">${RK.REQS.map(([k, t]) => chk(V, fk, 'req', k, r ? r.req : [], esc(t))).join('')}</div></div>
      <div class="rk-f"><span>Déclinée par</span><div class="rk-chks-h">${RK.DOCS.map(([k, ty, t]) => chk(V, fk, 'docs', k, r ? r.docs : [], `<b>${k}</b> ${esc(t)}`)).join('')}</div></div>
      <div class="rk-f"><span>Mesures du plan liées</span><div class="rk-chks-h">${RK.MEAS.map(m => chk(V, fk, 'meas', m.id, r ? r.meas : [], `<b>${m.id}</b> ${esc(m.t.length > 60 ? m.t.slice(0, 58) + '…' : m.t)}`)).join('')}</div></div>
      <div class="rk-fa">${btn(r ? 'Enregistrer la règle' : 'Ajouter la règle', 'rule-save', { x: id, pri: true, dis: ro })}${r ? btn(r.status === 'Retirée' ? 'Remettre en vigueur' : 'Retirer la règle', 'rule-retire', { x: r.id, cls: 'ghost', dis: ro }) : ''}</div>`);
  }
  const fq = V.ui.q.pssif || '';
  const rules = P.rules.filter(r => !fq || norm(r.id + r.text + r.dom).includes(norm(fq)));
  return head('PSSI', `Version ${esc(P.version)} · ${esc(P.state)}${P.state !== 'Brouillon' ? ` · approuvée le ${DT.fr(P.approved)} par ${esc(RK.who(P.approver))}` : ''} · prochaine revue ${DT.fr(P.next)}${P.diffused ? ` · diffusée le ${DT.fr(P.diffused)}` : ''}`, actions)
  + (P.next < L.today ? ban('warn', `Revue annuelle dépassée depuis le ${DT.fr(P.next)} : une PSSI qui n'est pas revue décrit un SI qui n'existe plus.`) : '')
  + (draft ? card('Approbation de la version ' + esc(P.version), `<div class="rk-row3">${fld('Approuvée par', sel(V, 'pssiap', 'by', Object.keys(RK.PEOPLE).filter(k => k !== 'me').map(k => [k, `${RK.who(k)} · ${RK.role(k)}`]), '', 'Choisir…', { label: 'Approuvée par' }))}${fld('Prochaine revue', inp(V, 'pssiap', 'next', DT.addMonths(L.today, 12), { type: 'date', label: 'Prochaine revue' }))}<div class="rk-fa">${btn('Approuver', 'pssi-approve', { pri: true, i: 'stamp' })}</div></div>`) : '')
  + (P.state === 'Approuvée' ? ban('info', `Version ${esc(P.version)} approuvée, pas encore diffusée. ${btn('Publier et diffuser', 'pssi-diffuse', { pri: true, i: 'send' })}`) : '')
  + card('Structure', `<ol class="rk-sections">${RK.PSSI_SECTIONS.map(([n, t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ol>`)
  + card('Règles', `<div class="rk-filter">${ic('search')}<input type="search" data-k="pssif" value="${esc(fq)}" data-rr placeholder="Filtrer les règles" aria-label="Filtrer les règles"></div><div class="rk-tw"><table class="rk-t"><thead><tr><th>ID</th><th>Domaine</th><th>Règle</th><th>Responsable</th><th>Déclinaison</th><th>État</th></tr></thead><tbody>
    ${rules.map(r => `<tr class="rk-click ${r.status === 'Retirée' ? 'off' : ''}" data-go="pssi/${r.id}"><td><b>${r.id}</b>${r.isNew ? ' <span class="rk-mtag on">nouvelle</span>' : r.edited ? ' <span class="rk-mtag">modifiée</span>' : ''}</td><td>${esc(r.dom)}</td><td>${esc(r.text)}</td><td>${r.owner ? person(r.owner) : '<span class="rk-kot">Aucun</span>'}</td><td>${r.docs.join(', ') || '<span class="rk-dim">—</span>'}</td><td>${pill(r.status, r.status === 'Retirée' ? '' : 'ok')}</td></tr>`).join('')}</tbody></table></div>`);
};

// ---------------------------------------------------------------- dérogations
PAGES.drg = (V, id) => {
  const L = V.L;
  if (id && Q.drg(L, id)) {
    const d = Q.drg(L, id); const rule = Q.rule(L, d.rule); const r = d.risk ? Q.risk(L, d.risk) : null; const fk = 'drg-' + id;
    const comp = V.fv(fk, 'comp', d.comp || []); const during = r && d.meas ? RK.riskDuringDrg(L, r, Object.assign({}, d, { comp })) : null; const now = r ? RK.riskInfo(L, r) : null;
    return head(`${id}`, `Demandée par ${esc(RK.who(d.from))} (${esc(d.for)}) le ${DT.fr(d.at)}`, pill(d.state, d.state === 'Accordée' ? 'ok' : d.state === 'Refusée' ? 'ko' : d.state === 'Clôturée' ? '' : 'warn'))
    + `<div class="rk-two">${card('Demande', `<dl class="rk-dl"><dt>Règle concernée</dt><dd>${rule ? `<b>${rule.id}</b> ${esc(rule.text)}` : esc(d.rule)}</dd><dt>Demande</dt><dd>${esc(d.ask)}</dd><dt>Motif invoqué</dt><dd>${esc(d.why)}</dd>${d.meas ? `<dt>Mesure du plan suspendue</dt><dd><b>${d.meas}</b> ${esc(Q.meas(d.meas).t)}</dd>` : ''}${r ? `<dt>Risque lié</dt><dd>${lk(`<b>${r.id}</b> ${esc(r.t)}`, 'register/' + r.id)}</dd>` : ''}${d.end ? `<dt>Fin</dt><dd>${DT.fr(d.end)}${d.end < L.today && d.state === 'Accordée' ? ' <span class="rk-kot">échue</span>' : ''}</dd>` : ''}${d.comp && d.comp.length && d.state !== 'À instruire' ? `<dt>Compensations</dt><dd>${d.comp.map(k => esc((RK.COMP.find(c => c[0] === k) || [k, k])[1])).join(' ; ')}</dd>` : ''}${d.approvers && d.approvers.length ? `<dt>Approuvée par</dt><dd>${d.approvers.map(a => esc(RK.who(a))).join(', ')}</dd>` : ''}${d.motif ? `<dt>Motivation</dt><dd>${esc(d.motif)}</dd>` : ''}${d.alt ? `<dt>Alternative proposée</dt><dd>${esc(d.alt)}</dd>` : ''}</dl>`, { right: lk('Registre des dérogations', 'drg') })}
      ${card('Analyse du risque', r && d.meas ? `<div class="rk-formula"><div><small>Aujourd'hui (${esc(r.id)})</small><b>${lvlPill(now.lr)}</b><span>${now.gr ? `G${now.gr} × V${now.vr}` : ''}</span></div><i>→</i><div class="z-${during && during.l >= 2 ? 'danger' : during && during.l === 1 ? 'control' : 'watch'}"><small>Pendant la dérogation</small><b>${during ? lvlPill(during.l) : '—'}</b><span>${during ? `G${during.g} × V${during.v}` : ''}</span></div></div><p class="rk-note">Calcul : effet de ${d.meas} retiré, compensations cochées appliquées. Le niveau change en direct quand tu coches ou décoches une compensation.</p>`
        : r ? `<p>La demande ne suspend pas une mesure du plan, mais elle viole directement la règle ${esc(d.rule)} et augmente l'exposition du risque ${lk(r.id, 'register/' + r.id)}.</p>` : '<p class="rk-dim">Aucun risque de l\'étude n\'est lié à cette demande.</p>')}</div>`
    + (d.state === 'À instruire' ? card('Instruction', `${d.meas ? `<div class="rk-f"><span>Mesures compensatoires</span><div class="rk-chks-v">${RK.COMP.map(([k, t, e]) => chk(V, fk, 'comp', k, d.comp || [], `${esc(t)}${Object.keys(e).length ? ` <small class="rk-dim">(${Object.entries(e).map(([a, v]) => `${a} → V${v}`).join(', ')})</small>` : ' <small class="rk-dim">(sans effet sur la vraisemblance)</small>'}`)).join('')}</div></div>` : ''}
      <div class="rk-row2">${fld('Date de fin (si accordée)', inp(V, fk, 'end', '', { type: 'date', label: 'Date de fin' }), '6 mois au plus')}<div class="rk-f"><span>Approbateurs</span><div class="rk-chks-h">${['mc', 'ar', 'mb', 'kh', 'gb', 'dpo'].map(k => chk(V, fk, 'appr', k, [], esc(RK.who(k)))).join('')}</div></div></div>
      ${fld('Motivation de la décision', txt(V, fk, 'motif', '', { rows: 2, label: 'Motivation' }))}${fld('Alternative proposée (obligatoire en cas de refus)', txt(V, fk, 'alt', '', { rows: 2, label: 'Alternative' }))}
      <div class="rk-fa">${btn('Accorder', 'drg-decide', { x: id + '|Accordée', pri: true, i: 'check' })}${btn('Refuser', 'drg-decide', { x: id + '|Refusée', i: 'ban' })}</div>`)
    : d.state === 'Accordée' ? card('Suivi', `<div class="rk-row3">${fld('Nouvelle date de fin', inp(V, fk, 'end2', '', { type: 'date', label: 'Nouvelle fin' }))}<div class="rk-f"><span>Approbateurs</span><div class="rk-chks-h">${['mc', 'ar', 'mb', 'gb'].map(k => chk(V, fk, 'appr2', k, [], esc(RK.who(k)))).join('')}</div></div>${fld('Motif', inp(V, fk, 'motif2', '', { label: 'Motif' }))}</div>
      <div class="rk-fa">${btn('Prolonger', 'drg-extend', { x: id, i: 'clock' })}${btn('Clôturer la dérogation', 'drg-close', { x: id, i: 'check' })}</div>`) : '');
  }
  return head('Dérogations', 'Registre des exceptions à la PSSI : chaque dérogation est demandée par écrit, analysée, compensée, limitée dans le temps et approuvée au bon niveau.')
  + card('', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>ID</th><th>Demandeur</th><th>Règle</th><th>Demande</th><th>Fin</th><th>Risque</th><th>État</th></tr></thead><tbody>
    ${L.drg.map(d => `<tr class="rk-click" data-go="drg/${d.id}"><td><b>${d.id}</b></td><td>${person(d.from)}</td><td>${esc(d.rule)}</td><td>${esc(d.ask.length > 90 ? d.ask.slice(0, 88) + '…' : d.ask)}</td><td class="${d.state === 'Accordée' && d.end < L.today ? 'rk-kot' : ''}">${d.end ? DT.fr(d.end) : '—'}</td><td>${d.risk || '—'}</td><td>${pill(d.state, d.state === 'Accordée' ? (d.end < L.today ? 'ko' : 'ok') : d.state === 'Refusée' ? 'ko' : d.state === 'À instruire' ? 'warn' : '')}</td></tr>`).join('')}</tbody></table></div>`);
};

// ---------------------------------------------------------------- comité de direction
PAGES.comite = (V, sub) => {
  const L = V.L; const C = L.cmt; const k = RK.kpi(L); const t = tabs(V, [['comite', 'Synthèse'], ['comite/kpi', 'Indicateurs']], sub ? 'comite/' + sub : 'comite');
  if (sub === 'kpi') {
    const bar = (lab, a, b, cls) => `<div class="rk-bar"><span>${esc(lab)}</span><div><i class="${cls}" style="width:${b ? Math.round(a / b * 100) : 0}%"></i></div><b>${a} / ${b}</b></div>`;
    return head('Indicateurs', 'Ce que le comité doit pouvoir suivre d\'une séance à l\'autre : peu d\'indicateurs, toujours les mêmes, avec une tendance.') + t
    + `<div class="rk-kpis">${kpi('Avancement du plan', `${k.pctDone} %`, `${k.done} terminée(s) sur ${k.nMeas}`)}${kpi('Mesures en retard', k.late, k.lateIds.join(', ') || 'aucune', k.late ? 'warn' : 'ok')}${kpi('Coût du plan', eur(k.cost), k.over ? `dépassement ${eur(k.over)}` : `enveloppe ${eur(RK.ENVELOPE)}`, k.over ? 'ko' : '')}${kpi('Dérogations', k.drgActive, k.drgExpired ? `${k.drgExpired} échue(s)` : 'aucune échue', k.drgExpired ? 'ko' : '')}${kpi('Risques sans propriétaire', k.noOwner, '', k.noOwner ? 'ko' : 'ok')}${kpi('Revues dépassées ou non planifiées', k.reviewLate, '', k.reviewLate ? 'warn' : 'ok')}</div>`
    + card('Risques par niveau', `${RK.LEVELS.map((t2, i) => bar(t2, k.res[i], L.risks.length, 'rk-m' + i)).join('')}<p class="rk-note">Avant traitement : ${RK.LEVELS.map((t2, i) => `${k.brut[i]} ${t2.toLowerCase()}`).join(', ')}.</p>`);
  }
  const top = RK.topRisks(L);
  return head('Comité de direction', `Séance du ${DT.long(C.date)} · 15 minutes à l'ordre du jour · ${C.state === 'Présentée' ? `présentée le ${DT.fr(C.at)}` : 'synthèse en préparation'}`, btn('Présenter au comité', 'cmt-present', { pri: true, i: 'send' })) + t
  + `<div class="rk-two">${card('Préparer la synthèse', `<div class="rk-f"><span>Risques à présenter (3 au plus)</span><div class="rk-chks-v">${L.risks.map(r => { const i = RK.riskInfo(L, r); return `<label class="rk-chk"><input type="checkbox" data-c="cmttop" data-x="${r.id}" ${C.top.includes(r.id) ? 'checked' : ''}><span><b>${r.id}</b> ${esc(r.t)} · ${lvlPill(i.lr)}</span></label>`; }).join('')}</div><small>Classement calculé par niveau résiduel : ${top.join(', ')}.</small></div>
      <div class="rk-f"><span>Message clé</span><div class="rk-chks-v">${RK.MSGS.map(([kk, tt]) => `<label class="rk-chk"><input type="radio" name="cmtmsg" data-c="cmtmsg" data-x="${kk}" ${C.msg === kk ? 'checked' : ''}><span>${esc(tt)}</span></label>`).join('')}</div></div>
      <div class="rk-f"><span>Décisions demandées</span><div class="rk-chks-v">${RK.ASKS.map(([kk, tt]) => { const a = C.asks.find(x => x.k === kk); return `<div class="rk-ask"><label class="rk-chk"><input type="checkbox" data-c="cmtask" data-x="${kk}" ${a ? 'checked' : ''}><span>${esc(tt)}</span></label>${kk === 'budget' ? `<input type="text" inputmode="decimal" data-k="cmt|amount" value="${esc(V.fv('cmt', 'amount', a ? a.amount : ''))}" placeholder="Montant (€)" aria-label="Montant demandé">` : ''}</div>`; }).join('')}</div><small>Dépassement actuel de l'enveloppe : ${eur(k.over)}.</small></div>`)}
    ${card('Aperçu de la diapositive', slide(L), { cls: 'rk-slidec' })}</div>`;
};
function slide(L) {
  const C = L.cmt; const k = RK.kpi(L); const msg = RK.MSGS.find(m => m[0] === C.msg);
  return `<div class="rk-slide"><header><small>Comité de direction · ${DT.fr(C.date)}</small><h3>Billetterie : risques de sécurité et décisions</h3></header>
    <p class="rk-sm">${msg ? esc(msg[1]) : '<span class="rk-dim">Message clé à choisir</span>'}</p>
    <div class="rk-sg">${C.top.map(id => { const r = Q.risk(L, id); const i = RK.riskInfo(L, r); return `<div><b>${id}</b><span>${esc(r.t)}</span><span>${lvlPill(i.lb)} → ${lvlPill(i.lr)}</span><small>Propriétaire : ${esc(RK.who(r.owner))}</small></div>`; }).join('') || '<p class="rk-dim">Aucun risque sélectionné.</p>'}</div>
    <ul class="rk-sk"><li><b>${k.pctDone} %</b> du plan réalisé</li><li><b>${k.late}</b> mesure(s) en retard</li><li><b>${eur(k.cost)}</b> engagés sur ${eur(RK.ENVELOPE)}</li><li><b>${k.drgActive}</b> dérogation(s) active(s)</li></ul>
    <footer><b>Décisions demandées :</b> ${C.asks.map(a => esc(RK.ASKS.find(x => x[0] === a.k)[1]) + (a.amount ? ` (${eur(a.amount)})` : '')).join(' ; ') || '<span class="rk-dim">aucune</span>'}</footer></div>`;
}

// ---------------------------------------------------------------- bibliothèques, messages, journal
PAGES.lib = (V, sub) => {
  const L = V.L; const cur = sub ? 'lib/' + sub : 'lib'; const t = tabs(V, [['lib', 'Sources de risque'], ['lib/acts', 'Actions élémentaires'], ['lib/meas', 'Mesures de sécurité'], ['lib/scales', 'Échelles et grille']], cur);
  if (sub === 'acts') return head('Actions élémentaires', 'Bibliothèque des actions utilisées dans les modes opératoires, avec leurs techniques MITRE ATT&CK.') + t + card('', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>ID</th><th>Phase</th><th>Action</th><th>ATT&amp;CK</th><th>Vraisemblance de base</th><th>Scénario</th></tr></thead><tbody>${RK.ACTS.map(a => `<tr><td><b>${a.id}</b></td><td><span class="rk-ph-${a.ph}">${esc(RK.PHASES[RK.phIdx(a.ph)][1])}</span></td><td>${esc(a.t)}</td><td><code>${esc(a.tech)}</code></td><td>${vChip(RK.actV(L, a.id, false))}</td><td>${a.so}</td></tr>`).join('')}</tbody></table></div>`);
  if (sub === 'meas') return head('Mesures de sécurité', 'Catalogue des mesures disponibles pour le plan de traitement, avec leur coût 2027 et leur effet sur la cotation.') + t + card('', `<ul class="rk-mlist">${RK.MEAS.map(m => `<li><div><b>${m.id}</b> ${esc(m.t)}<small>${eur(m.cost)} · annexe A ${m.iso.join(', ')} · ${effText(m)}</small></div>${Q.pacs(L, m.id) ? pill('Au plan', 'ok') : ''}</li>`).join('')}</ul>`);
  if (sub === 'scales') return head('Échelles et grille', 'Les règles de cotation de l\'étude, validées par le commanditaire à l\'atelier 1.') + t
    + card('Gravité', `<div class="rk-tw"><table class="rk-t rk-scaletab"><thead><tr><th></th>${[1, 2, 3, 4].map(g => `<th>${gChip(g)} ${esc(RK.GSHORT[g])}</th>`).join('')}</tr></thead><tbody>${RK.DIMS.map(([, tt, lab]) => `<tr><th>${esc(tt)}</th>${lab.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)
    + card('Pertinence des couples SR/OV', `<div class="rk-tw"><table class="rk-t rk-scaletab"><thead><tr><th></th>${[1, 2, 3, 4].map(n => `<th>${n}</th>`).join('')}</tr></thead><tbody>${Object.values(RK.CRIT).map(([tt, lab]) => `<tr><th>${esc(tt)}</th>${lab.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="rk-note">Score = somme des trois critères. Élevée ≥ 10, moyenne 7 à 9, faible ≤ 6.</p>`)
    + card('Parties prenantes', `<div class="rk-tw"><table class="rk-t rk-scaletab"><thead><tr><th></th>${[1, 2, 3, 4].map(n => `<th>${n}</th>`).join('')}</tr></thead><tbody>${Object.values(RK.PPCRIT).map(([tt, lab]) => `<tr><th>${esc(tt)}</th>${lab.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)
    + card('Grille de niveau de risque', `${miniMatrix({ risks: [] }, true)}<ul class="rk-rules">${RK.ACCEPT_RULE.map((tt, i) => `<li>${lvlPill(i)}<span>${esc(tt.split(' : ')[1])}</span></li>`).join('')}</ul>`);
  return head('Sources de risque', 'Bibliothèque des couples source de risque / objectif visé étudiés pour la billetterie.') + t
  + card('', `<ul class="rk-mlist">${RK.CP0.map(c => `<li><div><b>${c.id}</b> ${esc(c.sr)} → ${esc(c.ov)}<small>${esc(c.ev.a)}</small></div>${lk('Coter', 'sr/' + c.id)}</li>`).join('')}</ul>`);
};
PAGES.inbox = V => {
  const L = V.L; const ms = L.inbox.slice().reverse();
  return head('Messages', 'Informations reçues depuis la dernière séance : menaces, retards, résultats de tests.')
  + (ms.length ? ms.map(m => card(`${m.read ? '' : '<i class="rk-unread" aria-label="Non lu"></i>'}${esc(m.t)}`, `<p class="rk-dim">${esc(m.from)} · ${DT.fr(m.d)}</p>${m.b}${m.read ? '' : `<div class="rk-fa">${btn('Marquer comme lu', 'inbox-read', { x: m.id, i: 'check' })}</div>`}`)).join('') : card('', ban('info', 'Aucun message.')));
};
PAGES.journal = V => head('Journal', 'Toutes les modifications de l\'étude, horodatées : c\'est la trace qu\'un auditeur demandera.')
  + card('', `<div class="rk-tw"><table class="rk-t"><thead><tr><th>Date</th><th>Objet</th><th>Événement</th></tr></thead><tbody>${V.L.log.slice().reverse().map(l => `<tr><td>${DT.fr(l.d)}</td><td><code>${esc(l.op)}</code></td><td>${esc(l.msg)}</td></tr>`).join('') || '<tr><td colspan="3" class="rk-dim">Aucun événement.</td></tr>'}</tbody></table></div>`);

// ===================================================================== modales (confirmation)
function modalHTML(V) {
  const m = V.ui.modal; return `<div class="rk-ov" data-a="modal-close"></div><div class="rk-modal" role="dialog" aria-modal="true" aria-labelledby="rkmt"><header><h2 id="rkmt">${esc(m.t)}</h2><button type="button" class="rk-ib" data-a="modal-close" aria-label="Fermer">${ic('x')}</button></header><div class="rk-mb">${m.b}</div><footer>${btn('Annuler', 'modal-close', { cls: 'ghost' })}${btn(m.ok || 'Confirmer', 'modal-ok', { pri: true, cls: 'dang' }).replace('<button', '<button data-autofocus')}</footer></div>`;
}
const confirm = (V, t, b, fn, ok) => { V.ui.modal = { t, b, fn, ok }; V.paint(); };

// ===================================================================== actions (clics)
const ACT = {
  burger: V => { const narrow = V.root.classList.contains('narrow'); const open = V.ui.nav == null ? !narrow : V.ui.nav; V.ui.nav = !open; V.paint(); },
  acct: V => { V.ui.acct = !V.ui.acct; V.paint(); },
  'modal-close': V => { V.ui.modal = null; V.paint(); },
  'modal-ok': V => { const m = V.ui.modal; V.ui.modal = null; if (m && m.fn) m.fn(); else V.paint(); },
  'wk-validate': (V, a) => V.act('wk.validate', { a }, `${RK.ATELIERS.find(x => x[0] === a)[1]} validé.`),
  'part-save': V => { const f = V.F('part'); const cur = V.L.parts.find(p => p.who === f.who); if (V.act('part.set', { who: f.who, role: f.role || (cur && cur.role), at: f.at || (cur && cur.at) || [] }, 'Participant enregistré.')) { V.clear('part'); V.paint(); } },
  'part-edit': (V, who) => { const p = V.L.parts.find(x => x.who === who); V.ui.f.part = { who, role: p.role, at: p.at.slice() }; V.paint(); },
  'part-del': (V, who) => confirm(V, 'Retirer ce participant ?', `<p>${esc(RK.who(who))} ne sera plus associé à l'étude.</p>`, () => V.act('part.del', { who }, 'Participant retiré.'), 'Retirer'),
  'vm-out': (V, id) => { const why = V.fv('vm-' + id, 'why', Q.vm(V.L, id).why); V.act('vm.set', { id, keep: false, why }, `${id} écartée.`); },
  'gap-add': V => { const f = V.F('gap'); if (V.act('gap.add', { id: f.id, why: f.why }, 'Écart enregistré.')) { V.clear('gap'); V.paint(); } },
  'gap-del': (V, id) => V.act('gap.del', { id }, 'Écart retiré.'),
  'cp-keep': (V, x) => { const [id, k] = x.split('|'); V.act('cp.keep', { id, keep: k === '1', why: V.fv('cp-' + id, 'why', Q.cp(V.L, id).why) }, k === '1' ? `${id} retenu.` : `${id} écarté.`); },
  'eco-resid': (V, x) => { V.ui.resid.eco = x === '1'; V.paint(); },
  'mx-resid': (V, x) => { V.ui.resid.matrix = x === '1'; V.paint(); },
  'meas-add': (V, id) => V.act('meas.add', { id }, `${id} ajoutée au plan.`),
  'meas-del': (V, id) => confirm(V, `Retirer ${id} du plan ?`, `<p>${esc(Q.meas(id).t)}</p><p>Les niveaux résiduels seront recalculés sans cette mesure.</p>`, () => V.act('meas.del', { id }, `${id} retirée.`), 'Retirer'),
  'pm-frein': (V, id) => V.act('meas.set', { id, patch: { frein: V.fv('pm-' + id, 'frein', Q.pacs(V.L, id).frein) } }, 'Frein enregistré.'),
  'ss-add': V => { const f = V.F('ss'); const r = V.act('ss.add', { cp: f.cp, path: f.path || [], er: f.er || [], t: f.t }, s => `${s.id} créé.`); if (r) { V.clear('ss'); V.go('ss'); } },
  'ss-del': (V, id) => confirm(V, `Supprimer ${id} ?`, '<p>Le scénario et son rattachement à un scénario opérationnel seront supprimés.</p>', () => V.act('ss.del', { id }, `${id} supprimé.`), 'Supprimer'),
  'ss-link': (V, so) => V.act('ss.link', { ss: V.fv('solink', 'ss', ''), so }, 'Scénario rattaché.'),
  'so-node': (V, x) => { const [a, on] = x.split('|'); const so = V.L.ui.route.split('/')[1]; V.act('so.node', { so, a, on: on === '1' }); },
  'so-unlink': (V, x) => { const [from, to] = x.split('|'); const so = V.L.ui.route.split('/')[1]; V.act('so.edge', { so, from, to, on: false }, 'Lien supprimé.'); },
  'so-pick': (V, id) => {
    const so = Q.so(V.L, V.L.ui.route.split('/')[1]); if (!so || so.id !== 'SO-01') return;
    if (!V.ui.sel) { V.ui.sel = id; V.paint(); return; }
    if (V.ui.sel === id) { V.ui.sel = null; V.paint(); return; }
    const from = V.ui.sel; V.ui.sel = null; const exists = so.edges.some(e => e[0] === from && e[1] === id);
    V.act('so.edge', { so: so.id, from, to: id, on: !exists }, exists ? `Lien ${from} → ${id} supprimé.` : `Lien ${from} → ${id} créé.`);
  },
  'risk-create': (V, so) => { const f = V.F('risk-' + so); V.act('risk.create', { so, owner: f.owner, t: f.t || 'Rançongiciel sur la billetterie par la télémaintenance de l\'éditeur' }, r => `${r.id} créé.`); },
  'risk-accept': (V, id) => { const r = Q.risk(V.L, id); const f = V.F('acc-' + id); V.act('risk.accept', { id, by: f.by || r.owner, until: f.until || DT.addMonths(V.L.today, 12), cond: f.cond }, 'Acceptation enregistrée.'); },
  'risk-transfer': (V, id) => { const r = Q.risk(V.L, id); const f = V.F('ins-' + id); V.act('risk.transfer', { id, insurer: f.insurer || (r.ins ? r.ins.insurer : 'Contrat cyber (courtier d\'Aurora)'), cap: f.cap != null ? f.cap : r.ins && r.ins.cap, ded: f.ded != null ? f.ded : r.ins && r.ins.ded, cond: f.cond || (r.ins ? r.ins.cond : []) }, 'Transfert enregistré.'); },
  'pacs-validate': V => confirm(V, 'Faire valider le plan ?', `<p>Le plan (${eur(RK.pacsCost(V.L))}) et les niveaux résiduels seront soumis au commanditaire, ${esc(RK.who(V.L.study.sponsor || 'gb'))}.</p>`, () => V.act('pacs.validate', { by: V.L.study.sponsor || 'gb' }, 'Plan et risques résiduels validés.'), 'Soumettre'),
  homol: V => { const f = V.F('homol'); V.act('homol.decide', { decision: f.decision, by: f.by, months: f.months, cond: f.cond }, 'Décision enregistrée.'); },
  'pssi-draft': V => V.act('pssi.draft', {}, 'Nouvelle version ouverte en brouillon.'),
  'pssi-approve': V => { const f = V.F('pssiap'); V.act('pssi.approve', { by: f.by, next: f.next || DT.addMonths(V.L.today, 12) }, 'PSSI approuvée.'); },
  'pssi-diffuse': V => V.act('pssi.diffuse', {}, 'PSSI publiée et diffusée.'),
  'rule-save': (V, id) => {
    const fk = 'rule-' + (id || 'new'); const f = V.F(fk); const r = id && id !== 'new' ? Q.rule(V.L, id) : null;
    if (!r) { const x = V.act('rule.add', { dom: f.dom, text: f.text, owner: f.owner, req: f.req || [], docs: f.docs || [], meas: f.meas || [] }, y => `Règle ${y.id} ajoutée.`); if (x) { V.clear(fk); V.go('pssi'); } return; }
    const patch = {}; ['text', 'owner', 'req', 'docs', 'meas'].forEach(k => { if (f[k] !== undefined) patch[k] = f[k]; });
    if (r.id === 'R-MAJ-01' && ['P1', 'P2', 'P3', 'P4'].some(k => f['sla' + k] !== undefined)) patch.sla = { P1: V.fv(fk, 'slaP1', r.sla && r.sla.P1), P2: V.fv(fk, 'slaP2', r.sla && r.sla.P2), P3: V.fv(fk, 'slaP3', r.sla && r.sla.P3), P4: V.fv(fk, 'slaP4', r.sla && r.sla.P4) };
    if (V.act('rule.set', { id: r.id, patch }, `Règle ${r.id} enregistrée.`)) V.clear(fk);
  },
  'rule-retire': (V, id) => V.act('rule.retire', { id }),
  'drg-decide': (V, x) => { const [id, decision] = x.split('|'); const fk = 'drg-' + id; const f = V.F(fk); V.act('drg.decide', { id, decision, end: f.end, comp: f.comp || [], approvers: f.appr || [], motif: f.motif, alt: f.alt }, `${id} : décision enregistrée.`); },
  'drg-extend': (V, id) => { const f = V.F('drg-' + id); V.act('drg.extend', { id, end: f.end2, approvers: f.appr2 || [], motif: f.motif2 }, `${id} prolongée.`); },
  'drg-close': (V, id) => confirm(V, `Clôturer ${id} ?`, '<p>La dérogation cesse : la règle s\'applique de nouveau pleinement.</p>', () => V.act('drg.close', { id }, `${id} clôturée.`), 'Clôturer'),
  'inbox-read': (V, id) => V.act('inbox.read', { id }),
  'cmt-present': V => { const a = V.L.cmt.asks.find(x => x.k === 'budget'); if (a) { const n = parseNum(V.fv('cmt', 'amount', a.amount)); if (n !== a.amount && n > 0) RK.act(V.L, 'cmt.set', { field: 'ask', value: { k: 'budget', on: true, amount: n } }); } V.act('cmt.present', {}, 'Synthèse présentée au comité.'); },
};
// ===================================================================== actions (changements de champ)
const CH = {
  study: (V, field, t) => V.act('study.set', { field, value: t.value }),
  thr: (V, k, t) => { const thr = Object.assign({}, V.L.study.thr); thr[k] = t.value; V.act('study.set', { field: 'thr', value: thr }); },
  vmkeep: (V, id, t) => V.act('vm.set', { id, keep: t.value === '' ? null : t.value === '1', why: V.fv('vm-' + id, 'why', Q.vm(V.L, id).why) }),
  vmowner: (V, id, t) => V.act('vm.set', { id, owner: t.value }),
  bslink: (V, x, t) => { const [id, vm] = x.split('|'); V.act('bs.link', { id, vm, on: t.checked }); },
  er: (V, x, t) => { const [id, dim] = x.split('|'); V.act('er.rate', { id, dim, v: +t.value }); },
  ref: (V, id, t) => V.act('ref.set', { id, status: t.value }),
  cp: (V, x, t) => { const [id, crit] = x.split('|'); V.act('cp.rate', { id, crit, v: +t.value }); },
  pp: (V, x, t) => { const [id, crit] = x.split('|'); V.act('pp.rate', { id, crit, v: +t.value }); },
  ppcrit: (V, id, t) => V.act('pp.crit', { id, on: t.checked }),
  pmset: (V, x, t) => { const [id, f] = x.split('|'); V.act('meas.set', { id, patch: { [f]: t.value } }); },
  riskopt: (V, id, t) => V.act('risk.set', { id, patch: { opt: t.value } }),
  riskowner: (V, id, t) => V.act('risk.set', { id, patch: { owner: t.value } }),
  riskreview: (V, id, t) => V.act('risk.set', { id, patch: { review: t.value } }),
  soaapp: (V, c, t) => V.act('soa.set', { ctrl: c, app: t.value === '' ? null : t.value === '1' }),
  soajust: (V, c, t) => V.act('soa.set', { ctrl: c, just: t.value }),
  cmttop: (V, id, t) => { const cur = V.L.cmt.top; V.act('cmt.set', { field: 'top', value: t.checked ? cur.concat(id) : cur.filter(x => x !== id) }); },
  cmtmsg: (V, k) => V.act('cmt.set', { field: 'msg', value: k }),
  cmtask: (V, k, t) => V.act('cmt.set', { field: 'ask', value: { k, on: t.checked, amount: k === 'budget' ? V.fv('cmt', 'amount', '') || RK.kpi(V.L).over : undefined } }),
};
})(typeof window !== 'undefined' ? window : globalThis);

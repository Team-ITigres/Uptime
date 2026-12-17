/* Uptime · Budget et achats — console « Pilotage IT Aurora » (outil de gestion budgétaire et achats simulé, sans marque réelle).
   Monté par ENGINE.consoles(L).mount(el, ctx). Toute mutation passe par B.act puis ctx.changed(). Classes préfixées .bg- (course.css). */
(function (G) {
'use strict';
const B = G.BG, Q = B.q, U = B.util; const { esc, eur, num, pct, DT, r2, sum, parseNum, norm } = U;
const P = (d) => `<path d="${d}"/>`;
const IC = {
  home: P('M3 11 12 4l9 7') + P('M5 10v10h14V10'), wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/>' + P('M3 10h18') + P('M16 15h2'), box: P('M3 7 12 3l9 4-9 4z') + P('M3 7v10l9 4 9-4V7') + P('M12 11v10'),
  trend: P('M3 17 9 11l4 4 8-8') + P('M15 7h6v6'), scale: P('M12 3v18') + P('M5 7h14') + P('M5 7 2 14h6zM19 7l-3 7h6z') + P('M8 21h8'), cal: '<rect x="3" y="5" width="18" height="16" rx="2"/>' + P('M3 10h18M8 3v4M16 3v4'),
  doc: P('M6 3h9l4 4v14H6z') + P('M14 3v5h5') + P('M9 13h7M9 17h5'), pen: P('M4 20h4L19 9l-4-4L4 16z') + P('M13 7l4 4'), users: '<circle cx="9" cy="8" r="3"/>' + P('M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6') + P('M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6'),
  gauge: P('M4 18a8 8 0 1 1 16 0') + P('M12 18l4-6') + '<circle cx="12" cy="18" r="1.2"/>', book: P('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z') + P('M4 19V5') + P('M9 7h6'), list: P('M8 6h13M8 12h13M8 18h13') + P('M3 6h.01M3 12h.01M3 18h.01'),
  search: '<circle cx="11" cy="11" r="6"/>' + P('m20 20-4.5-4.5'), menu: P('M4 6h16M4 12h16M4 18h16'), x: P('M6 6l12 12M18 6 6 18'), plus: P('M12 5v14M5 12h14'), chev: P('m6 9 6 6 6-6'), back: P('M19 12H5') + P('m11 6-6 6 6 6'),
  ok: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), warn: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), err: '<circle cx="12" cy="12" r="9"/>' + P('m9 9 6 6M15 9l-6 6'), info: '<circle cx="12" cy="12" r="9"/>' + P('M12 11v6M12 7.5h.01'),
  send: P('M3 11 21 3l-8 18-2-8z'), trash: P('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'), edit: P('M4 20h4L19 9l-4-4L4 16z'), bolt: P('M13 2 4 14h7l-1 8 9-12h-7z'), lock: '<rect x="5" y="11" width="14" height="10" rx="2"/>' + P('M8 11V7a4 4 0 0 1 8 0v4'),
  clock: '<circle cx="12" cy="12" r="9"/>' + P('M12 7v5l3 2'), mail: '<rect x="3" y="5" width="18" height="14" rx="2"/>' + P('m3 7 9 6 9-6'), eye: P('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12') + '<circle cx="12" cy="12" r="3"/>', calc: '<rect x="5" y="3" width="14" height="18" rx="2"/>' + P('M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18h2M12 18h2M16 15v3'),
};
const ic = (n, c = '') => `<svg class="bg-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = '<svg class="bg-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity=".16"/><path d="M8 23V15M13 23V9M18 23v-5M23 23V12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';

// ===================================================================== navigation
const NAV = [
  { k: 'home', t: 'Tableau de bord', i: 'home' },
  { sec: 'Budget', items: [['budget', 'Budget 2027', 'wallet'], ['assets', 'Immobilisations', 'box'], ['var', 'Suivi et reprévision', 'trend']] },
  { sec: 'Décider', items: [['tco', 'Coût complet (TCO)', 'scale']] },
  { sec: 'Achats', items: [['renew', 'Renouvellements', 'cal'], ['rfp', 'Consultations', 'doc'], ['contract', 'Contrats', 'pen'], ['vendors', 'Fournisseurs', 'users']] },
  { sec: 'Service', items: [['sla', 'Niveaux de service', 'gauge']] },
  { sec: 'Aide', items: [['ref', 'Référentiel', 'book'], ['journal', 'Journal', 'list']] },
];
// libellés des sous-pages (onglets, étapes) pour le fil d'Ariane ; les fiches (B01, R03, IMM-…) gardent leur identifiant
const SUBTITLES = { 'rfp/cdc': 'Cahier des charges', 'rfp/offers': 'Offres et conformité', 'rfp/grid': 'Grille d\'analyse', 'rfp/nego': 'Négociation', 'rfp/award': 'Attribution',
  'sla/month': 'Relevé et crédit', 'sla/chain': 'Chaîne de service', 'sla/ola': 'Accords internes (OLA)', 'sla/calc': 'Calculateur de disponibilité', 'renew/cal': 'Calendrier',
  'tco/cmp': 'Comparaison', 'tco/energy': 'Calcul de l\'énergie', 'tco/reco': 'Recommandation', 'var/inbox': 'Informations reçues', 'var/lines': 'Atterrissage par ligne', 'var/options': 'Options d\'économie', 'var/note': 'Note à la direction' };
const TITLES = { home: 'Tableau de bord', budget: 'Budget 2027', assets: 'Immobilisations', var: 'Suivi et reprévision', tco: 'Coût complet (TCO)', renew: 'Renouvellements', rfp: 'Consultations', contract: 'Contrats', vendors: 'Fournisseurs', sla: 'Niveaux de service', ref: 'Référentiel', journal: 'Journal' };

// ===================================================================== petits composants
const btn = (t, a, o = {}) => `<button type="button" class="bg-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const lk = (t, go) => `<a href="javascript:void 0" class="bg-lk" data-go="${esc(go)}">${t}</a>`;
const pill = (t, k = '') => `<span class="bg-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="bg-ban ${k}">${ic(k === 'ok' ? 'ok' : k === 'ko' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="bg-card ${o.cls || ''}">${t ? `<header class="bg-ch"><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="bg-cb">${body}</div></section>`;
const kpi = (label, val, sub, k = '') => `<div class="bg-kpi ${k}"><small>${esc(label)}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const money = (x, k = '') => `<span class="bg-n ${k}">${eur(x)}</span>`;
const signed = x => `<span class="bg-n ${x > 0.004 ? 'up' : x < -0.004 ? 'down' : ''}">${x > 0.004 ? '+' : ''}${eur(x)}</span>`;
const fld = (label, inner, hint, id) => `<label class="bg-f" ${id ? `for="${id}"` : ''}><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const opt = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
// État d'un engagement : pastille courte, précision en dessous (« Préavis dépassé » / « reconduit jusqu'au … »)
const statePill = (t, k) => { const m = /^(.+?)(?: : | \(| · )(.+?)\)?$/.exec(t); return m ? `${pill(m[1], k)}<small class="bg-dim">${esc(m[2])}</small>` : pill(t, k); };
const lvlK = l => ({ ko: 'ko', warn: 'warn', ok: 'ok', done: 'done', info: 'info', err: 'ko' })[l] || '';
function hbars(items, o = {}) {
  // échelle 1:1 (max-width = largeur du viewBox) : le texte garde sa taille réelle quelle que soit la largeur de la carte
  const max = Math.max(1, ...items.map(x => Math.abs(x.v))); const h = 26;
  return `<svg class="bg-chart" viewBox="0 0 720 ${items.length * h + 8}" style="max-width:720px" role="img" aria-label="${esc(o.label || 'Graphique')}">${items.map((x, k) => { const w = Math.round(Math.abs(x.v) / max * 380); const y = 4 + k * h;
    return `<text x="0" y="${y + 16}" class="bg-cl">${esc(x.label.length > 40 ? x.label.slice(0, 39) + '…' : x.label)}</text><rect x="240" y="${y + 4}" width="${Math.max(2, w)}" height="16" rx="3" class="bg-cb-${x.cls || 'a'}"/><text x="${246 + w}" y="${y + 16}" class="bg-cv">${esc(o.fmt ? o.fmt(x.v) : eur(x.v))}</text>`; }).join('')}</svg>`;
}
function stack(series, cats, o = {}) {
  // barres empilées : series = [{ label, parts: [v par catégorie] }]
  const max = Math.max(1, ...series.map(s => s.parts.reduce((a, b) => a + b, 0))); const W = 120, gap = 40, H = 180;
  const width = series.length * (W + gap) + 20;
  return `<svg class="bg-chart" viewBox="0 0 ${width} ${H + 60}" style="max-width:${width}px" role="img" aria-label="${esc(o.label || 'Comparaison')}">${series.map((s, k) => { let y = H + 10; const x = 10 + k * (W + gap);
    const rects = s.parts.map((v, c) => { const h = Math.round(v / max * H); y -= h; return h > 0 ? `<rect x="${x}" y="${y}" width="${W}" height="${h}" class="bg-st${c % 8}"><title>${esc(cats[c])} : ${eur(v)}</title></rect>` : ''; }).join('');
    const tot = s.parts.reduce((a, b) => a + b, 0); return `${rects}<text x="${x + W / 2}" y="${y - 6}" text-anchor="middle" class="bg-cv">${eur(r2(tot))}</text><text x="${x + W / 2}" y="${H + 30}" text-anchor="middle" class="bg-cl">${esc(s.label)}</text>`; }).join('')}</svg>
    <div class="bg-leg">${cats.map((c, k) => `<span><i class="bg-st${k % 8}"></i>${esc(c)}</span>`).join('')}</div>`;
}

// ===================================================================== montage
B.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { f: {}, q: {}, sort: {}, modal: null, toasts: [], nav: null, gq: '' };
  const root = document.createElement('div'); root.className = 'bg-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  const emit = () => ctx.setUrl && ctx.setUrl('pilotage.aurora-sport.fr/#' + L.ui.route);
  V.go = (r) => { ui.modal = null; ui.acct = false; L.ui.route = r; render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.bg-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, okMsg) => { try { const r = B.act(L, op, a); if (okMsg) V.toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'ok'); ctx.changed && ctx.changed(); render(); return r === undefined ? true : r; } catch (e) { if (!e.bg) console.error(e); V.toast(esc(e.message), 'ko'); render(); return undefined; } };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'ko' ? 7000 : 4000); };
  V.F = key => (ui.f[key] = ui.f[key] || {});
  V.fv = (key, f, d) => { const o = ui.f[key]; return o && o[f] !== undefined ? o[f] : d; };
  V.clear = key => { delete ui.f[key]; };
  V.paint = () => render();
  function paintToasts() { const t = root.querySelector('.bg-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="bg-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  function navHTML() {
    const cur = L.ui.route.split('/')[0];
    const item = (k, t, i) => `<button type="button" class="bg-ni ${cur === k ? 'on' : ''}" data-go="${k}" ${cur === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${esc(t)}</span>${badgeFor(k)}</button>`;
    return NAV.map(n => n.sec ? `<div class="bg-nsec"><p>${esc(n.sec)}</p>${n.items.map(([k, t, i]) => item(k, t, i)).join('')}</div>` : item(n.k, n.t, n.i)).join('');
  }
  function badgeFor(k) {
    let n = 0;
    if (k === 'budget' && L.budget.state === 'Brouillon') n = B.budgetChecks(L).filter(c => c.sev === 'err').length;
    if (k === 'renew') n = L.renew.filter(r => { const i = B.renewInfo(L, r); return i.lvl === 'ko'; }).length;
    if (k === 'sla') n = L.sla.events.filter(e => !e.cls).length;
    if (k === 'var') n = L.var.events.filter(e => !e.done).length;
    return n ? `<em class="bg-nb" aria-label="${n} à traiter">${n}</em>` : '';
  }
  function topHTML() {
    const res = ui.gq.trim().length >= 2 ? B.search(L, ui.gq) : null;
    return `<header class="bg-top"><button type="button" class="bg-ib bg-burger" data-a="burger" aria-label="Menu">${ic('menu')}</button>
      <div class="bg-brand" data-go="home">${LOGO}<b>Aurora</b><span>Pilotage IT</span></div><span class="bg-sim" title="Outil simulé dans Uptime : données fictives">Simulation</span>
      <div class="bg-gs">${ic('search')}<input type="search" data-k="__gs" value="${esc(ui.gq)}" placeholder="Rechercher une ligne, un contrat…" aria-label="Recherche globale" autocomplete="off">
      ${res ? `<div class="bg-gsr" role="listbox">${res.length ? res.map(([k, t, go]) => `<button type="button" role="option" data-go="${esc(go)}" data-a="gsclose"><small>${esc(k)}</small><span>${esc(t)}</span></button>`).join('') : '<p>Aucun résultat.</p>'}</div>` : ''}</div>
      <div class="bg-topr"><span class="bg-date" title="Date simulée">${ic('clock')}<span>${esc(DT.long(L.today))}</span></span><span class="bg-mew"><button type="button" class="bg-me" data-a="acct" aria-haspopup="true" aria-expanded="${!!ui.acct}"><span class="bg-av" aria-hidden="true">RI</span><span>Responsable infrastructure</span>${ic('chev', 'xs')}</button>
      ${ui.acct ? `<div class="bg-acm" role="menu"><div class="bg-acmh"><span class="bg-av" aria-hidden="true">RI</span><div><b>Responsable infrastructure</b><small>DSI · Aurora Sport</small></div></div>
        <dl><dt>Profil</dt><dd>Gestionnaire budgétaire (DSI)</dd><dt>Exercice</dt><dd>2027 (ouvert)</dd><dt>Devise</dt><dd>EUR, montants hors taxes</dd></dl>
        <button type="button" role="menuitem" data-go="journal" data-a="acct">${ic('list')}<span>Mon activité</span></button><button type="button" role="menuitem" disabled title="Indisponible dans la simulation">${ic('lock')}<span>Se déconnecter</span></button></div>` : ''}</span></div></header>`;
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae) && ae.dataset && ae.dataset.k) { fsel = `[data-k="${ae.dataset.k}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } }
    const sc = (root.querySelector('.bg-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 860; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 540);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { page = PAGE(V); } catch (e) { console.error(e); page = `<div class="bg-pg">${ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message))}</div>`; }
    root.innerHTML = `${topHTML()}<div class="bg-body ${navOpen ? '' : 'navc'}"><nav class="bg-nav" aria-label="Navigation">${navHTML()}</nav>${narrow && navOpen ? '<div class="bg-scrim" data-a="burger"></div>' : ''}<main class="bg-main">${page}</main></div>${ui.modal ? modalHTML(V) : ''}<div class="bg-toasts" aria-live="polite"></div>`;
    paintToasts(); const m = root.querySelector('.bg-main'); if (m) m.scrollTop = sc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
    if (ui.modal) { const d = root.querySelector('.bg-modal [data-autofocus], .bg-modal button'); if (d && !root.querySelector('.bg-modal').contains(document.activeElement)) d.focus(); }
  }
  root.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); const a = e.target.closest('[data-a]');
    if (ui.acct && !e.target.closest('.bg-mew')) { ui.acct = false; if (!g && !a) { render(); return; } }
    if (a && root.contains(a) && !a.disabled && a.tagName !== 'SELECT' && a.type !== 'checkbox' && a.type !== 'radio') { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (g && root.contains(g)) { e.preventDefault(); ui.gq = ''; if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (!t.dataset.k) return; store(t); if (t.dataset.k === '__gs' || t.dataset.rr != null) render(); });
  root.addEventListener('change', e => {
    const t = e.target; if (t.dataset.k) { store(t); if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio' || t.type === 'date' || t.dataset.rr != null) render(); }
    if (t.dataset.c) { const f = CH[t.dataset.c]; if (f) f(V, t.dataset.x, t); }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.acct) { ui.acct = false; render(); } else if (ui.modal) { ui.modal = null; render(); } else if (ui.gq) { ui.gq = ''; render(); } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.k === '__gs') { const b = root.querySelector('.bg-gsr [data-go]'); if (b) b.click(); }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) { const b = root.querySelector(`[data-a="${e.target.dataset.enter}"]`); if (b) { e.preventDefault(); b.click(); } }
  });
  function store(t) {
    const k = t.dataset.k; if (k === '__gs') { ui.gq = t.value; return; }
    const [form, f] = k.split('|'); if (!f) { ui.q[k] = t.type === 'checkbox' ? t.checked : t.value; return; }
    const o = V.F(form);
    if (t.type === 'checkbox' && t.dataset.arr != null) { const cur = Array.isArray(o[f]) ? o[f] : (t.dataset.init ? JSON.parse(t.dataset.init) : []); o[f] = t.checked ? [...new Set(cur.concat(t.value))] : cur.filter(v => v !== t.value); }
    else if (t.type === 'checkbox') o[f] = t.checked; else o[f] = t.value;
  }
  let ro = null; try { ro = new ResizeObserver(() => { const w = root.clientWidth; if ((w < 860) !== root.classList.contains('narrow')) render(); }); ro.observe(root); } catch (e) { /* navigateur sans ResizeObserver */ }
  render(); emit();
  return { go: r => { L.ui.route = r; ui.modal = null; render(); emit(); }, destroy() { try { ro && ro.disconnect(); } catch (e) { /* rien */ } }, V };
};

// ===================================================================== routeur de pages
function PAGE(V) {
  const p = V.L.ui.route.split('/'); const f = PAGES[p[0]] || PAGES.home;
  return `<div class="bg-pg">${crumbs(p)}${f(V, p[1], p[2])}</div>`;
}
function crumbs(p) {
  if (p[0] === 'home' || !TITLES[p[0]]) return '';
  const sub = p[1] && (SUBTITLES[p[0] + '/' + p[1]] || (p[0] === 'tco' && /^[A-Z]$/.test(p[1]) ? 'Scénario ' + p[1] : p[1]));
  return `<nav class="bg-crumbs" aria-label="Fil d'Ariane">${lk('Accueil', 'home')}<span>›</span>${p[1] ? lk(TITLES[p[0]], p[0]) : `<b>${esc(TITLES[p[0]])}</b>`}${p[1] ? `<span>›</span><b>${esc(sub)}</b>` : ''}</nav>`;
}
const tabs = (list, cur) => `<div class="bg-tabs" role="tablist">${list.map(([go, t, n]) => `<button type="button" role="tab" class="${cur === go ? 'on' : ''}" aria-selected="${cur === go}" data-go="${go}">${esc(t)}${n ? `<em>${n}</em>` : ''}</button>`).join('')}</div>`;
const PAGES = {};

// ===================================================================== tableau de bord
PAGES.home = (V) => {
  const L = V.L; const t = B.budgetTotals(L); const al = B.alerts(L); const dot = B.dotTotal(L, 2027);
  const next = L.renew.map(r => [r, B.renewInfo(L, r)]).filter(([, i]) => i.lvl !== 'done').sort((a, b) => (a[1].dleft != null ? a[1].dleft : a[1].left) - (b[1].dleft != null ? b[1].dleft : b[1].left)).slice(0, 6);
  const s = B.slaCalc(L.sla);
  const cats = Object.entries(t.byCat).sort((a, b) => b[1] - a[1]).map(([label, v], k) => ({ label, v, cls: 'c' + (k % 6) }));
  return `<div class="bg-h1"><div><h1>Tableau de bord</h1><p class="bg-sub">${esc(DT.long(L.today))} · exercice budgétaire 2027 · comité budgétaire le vendredi 18 décembre</p></div></div>
  <div class="bg-kpis">
    ${kpi('Budget de fonctionnement (OPEX)', eur(t.OPEX), L.budget.state === 'Brouillon' ? 'brouillon' : 'soumis à la DAF', 'a')}
    ${kpi('Budget d\'investissement (CAPEX)', eur(t.CAPEX), `${L.budget.lines.filter(l => l.nature === 'CAPEX').length} lignes`, 'b')}
    ${t.none ? kpi('Non qualifié', eur(t.none), 'nature à renseigner', 'w') : kpi('Dotations aux amortissements 2027', eur(dot), `${L.assets.list.length} immobilisations`, 'c')}
    ${kpi('Billetterie (Nuvalia), ' + DT.monthLabel(L.sla.month), s.unclassified ? 'À qualifier' : pct(s.avail, 3), `objectif ${num(L.sla.contract.target, 1)} %`, s.unclassified ? 'w' : s.avail * 100 < L.sla.contract.target ? 'k' : 'o')}
  </div>
  <div class="bg-g2">
    ${card('À traiter', al.length ? `<ul class="bg-al">${al.map(a => `<li class="${lvlK(a.lvl)}">${ic(a.lvl === 'ko' ? 'err' : a.lvl === 'warn' ? 'warn' : 'info')}<span>${esc(a.t)}</span>${lk('Ouvrir', a.go)}</li>`).join('')}</ul>` : ban('ok', 'Rien d\'urgent. Profites-en pour relire tes contrats.'))}
    ${card('Prochaines échéances', `<table class="bg-t"><thead><tr><th>Engagement</th><th>Échéance</th><th>À faire avant</th></tr></thead><tbody>${next.map(([r, i]) => `<tr class="bg-rowlk" data-go="renew/${r.id}"><td>${esc(r.label)}</td><td>${DT.fr(r.end)}</td><td>${pill(i.dl ? DT.fr(i.dl) : DT.fr(r.end), lvlK(i.lvl))}</td></tr>`).join('')}</tbody></table>`, { right: lk('Tout voir', 'renew') })}
  </div>
  ${card('Budget 2027 par catégorie (HT)', hbars(cats, { label: 'Budget par catégorie' }), { right: lk('Ouvrir le budget', 'budget') })}
  ${card('Activité récente', L.log.length ? `<ol class="bg-log">${L.log.slice(-6).reverse().map(x => `<li><time>${DT.fr(x.d)}</time><span>${esc(x.msg)}</span></li>`).join('')}</ol>` : '<p class="bg-muted">Aucune action enregistrée pour l\'instant.</p>', { right: lk('Journal', 'journal') })}`;
};

// ===================================================================== budget
PAGES.budget = (V, id) => (id ? budgetLine(V, id) : budgetList(V));
function budgetList(V) {
  const L = V.L; const t = B.budgetTotals(L); const ch = B.budgetChecks(L); const q = V.ui.q;
  const fcat = q.bcat || '', fnat = q.bnat || '', fq = norm(q.bq || ''); const srt = V.ui.sort.budget || 'id';
  let rows = L.budget.lines.filter(l => (!fcat || l.cat === fcat) && (!fnat || (fnat === 'none' ? !l.nature : l.nature === fnat)) && (!fq || norm(l.id + ' ' + l.label + ' ' + B.vname(l.vendor)).includes(fq)));
  if (srt === 'amount') rows = rows.slice().sort((a, b) => B.lineHT(b) - B.lineHT(a)); else if (srt === 'cat') rows = rows.slice().sort((a, b) => a.cat.localeCompare(b.cat));
  const errN = ch.filter(c => c.sev === 'err').length, warnN = ch.filter(c => c.sev === 'warn').length;
  const sub = L.budget.state !== 'Brouillon';
  return `<div class="bg-h1"><div><h1>Budget 2027</h1><p class="bg-sub">Tableur de Karim importé le 10 décembre · montants à exprimer <b>hors taxes</b> · ${pill(L.budget.state, sub ? 'done' : 'warn')}</p></div>
    <div class="bg-acts">${btn('Exporter (CSV)', 'csv', { i: 'doc' })}${sub ? btn('Repasser en brouillon', 'blreopen') : btn('Soumettre à la DAF', 'blsubmit', { pri: 1, i: 'send', dis: errN > 0, title: errN ? 'Corrige d\'abord les anomalies bloquantes' : 'Soumettre le budget' })}</div></div>
  <div class="bg-kpis">${kpi('OPEX', eur(t.OPEX), 'fonctionnement, charges de l\'exercice', 'a')}${kpi('CAPEX', eur(t.CAPEX), 'investissement, amorti sur plusieurs années', 'b')}${kpi('Non qualifié', eur(t.none), t.none ? 'à classer' : 'tout est classé', t.none ? 'w' : 'o')}${kpi('Total HT', eur(t.all), `soit ${eur(r2(t.all * 1.2))} TTC décaissés`, '')}</div>
  ${errN || warnN ? card(`Contrôles de cohérence <small>${errN} bloquante(s), ${warnN} avertissement(s)</small>`, `<ul class="bg-chk">${ch.map(c => `<li class="${c.sev}">${ic(c.sev === 'err' ? 'err' : c.sev === 'warn' ? 'warn' : 'info')}<span>${esc(c.t)}</span>${lk('Corriger', 'budget/' + c.id)}</li>`).join('')}</ul>`, { cls: 'bg-chkc' }) : ban('ok', 'Aucune anomalie : le budget peut être soumis.')}
  <div class="bg-tools"><div class="bg-fs">${ic('search')}<input type="search" data-k="bq" data-rr value="${esc(q.bq || '')}" placeholder="Filtrer (libellé, fournisseur…)" aria-label="Filtrer les lignes"></div>
    <label class="bg-inl">Catégorie <select data-k="bcat">${opt(B.BL_CATS, fcat, 'Toutes')}</select></label>
    <label class="bg-inl">Nature <select data-k="bnat">${opt([['OPEX', 'OPEX'], ['CAPEX', 'CAPEX'], ['none', 'Non qualifiée']], fnat, 'Toutes')}</select></label>
    <label class="bg-inl">Tri <select data-c="bsort">${opt([['id', 'Numéro'], ['amount', 'Montant décroissant'], ['cat', 'Catégorie']], srt)}</select></label></div>
  <div class="bg-tw"><table class="bg-t bg-tb"><thead><tr><th>N°</th><th>Libellé</th><th class="r">Qté</th><th class="r">Prix unitaire</th><th>Base</th><th class="r">Montant HT</th><th>Nature</th><th>Compte</th><th><span class="bg-sr">État</span></th></tr></thead><tbody>
  ${rows.map(l => { const c = ch.filter(x => x.id === l.id); const k = c.some(x => x.sev === 'err') ? 'err' : c.some(x => x.sev === 'warn') ? 'warn' : '';
    return `<tr class="${k ? 'bg-r' + k : ''}"><td><b>${esc(l.id)}</b></td><td>${lk(esc(l.label), 'budget/' + l.id)}<small class="bg-dim">${esc(l.cat)} · ${esc(B.vname(l.vendor))}${l.prot ? ' · ' + ic('lock', 'xs') + ' protégée' : ''}${l.attach ? ' · rattachée à ' + esc(l.attach) : ''}</small></td><td class="r">${num(l.qty)}</td><td class="r">${eur(l.unit)}</td><td>${pill(l.basis, l.basis === 'TTC' ? 'ko' : '')}</td><td class="r">${money(B.lineHT(l))}</td>
      <td><select data-c="blnat" data-x="${l.id}" aria-label="Nature de ${esc(l.id)}">${opt([['OPEX', 'OPEX'], ['CAPEX', 'CAPEX']], l.nature, '—')}</select></td>
      <td><select data-c="blacct" data-x="${l.id}" aria-label="Compte de ${esc(l.id)}">${opt(B.ACCT_LIST.filter(a => a !== '6811' && (!l.nature || B.ACCOUNTS[a].nat === l.nature)).map(a => [a, a + ' · ' + B.ACCOUNTS[a].t.slice(0, 34)]), l.acct, '—')}</select></td>
      <td>${k ? ic(k === 'err' ? 'err' : 'warn', k) : ic('ok', 'okc')}</td></tr>`; }).join('')}
  </tbody><tfoot><tr><td colspan="5">Total affiché (${rows.length} lignes)</td><td class="r">${money(sum(rows.map(l => B.lineHT(l))))}</td><td colspan="3"></td></tr></tfoot></table></div>
  ${card('Politique comptable d\'Aurora', `<ol class="bg-pol">${B.POLICY.map(p => `<li>${esc(p)}</li>`).join('')}</ol>`)}`;
}
function budgetLine(V, id) {
  const L = V.L; const l = Q.line(L, id); if (!l) return ban('ko', 'Ligne introuvable.') + lk('Retour au budget', 'budget');
  const k = 'bl.' + id; const ch = B.budgetChecks(L).filter(c => c.id === id); const caps = L.budget.lines.filter(x => x.id !== id && x.nature === 'CAPEX');
  const nat = l.nature; const acctList = B.ACCT_LIST.filter(a => a !== '6811' && (!nat || B.ACCOUNTS[a].nat === nat));
  return `<div class="bg-h1"><div><h1>${esc(l.id)} · ${esc(l.label)}</h1><p class="bg-sub">${esc(l.cat)} · ${esc(B.vname(l.vendor))} ${l.prot ? pill('Ligne protégée (sécurité ou formation)', 'info') : ''}</p></div><div class="bg-acts">${btn('Retour', null, { i: 'back' }).replace('<button', `<button data-go="budget"`)}</div></div>
  ${ch.map(c => ban(c.sev === 'err' ? 'ko' : c.sev === 'warn' ? 'warn' : 'info', esc(c.t))).join('')}
  <div class="bg-g2">
  ${card('Montant', `<div class="bg-form">
    ${fld('Quantité', `<input type="number" min="1" step="1" data-k="${k}|qty" value="${esc(V.fv(k, 'qty', l.qty))}">`)}
    ${fld('Prix unitaire', `<input type="text" inputmode="decimal" data-k="${k}|unit" value="${esc(V.fv(k, 'unit', l.unit))}">`, 'Montant figurant sur le devis.')}
    ${fld('Base de saisie', `<select data-k="${k}|basis">${opt([['HT', 'Hors taxes (HT)'], ['TTC', 'Toutes taxes comprises (TTC)']], V.fv(k, 'basis', l.basis))}</select>`)}
    ${fld('Rattacher le coût à l\'immobilisation', `<select data-k="${k}|attach">${opt(caps.map(x => [x.id, x.id + ' · ' + x.label]), V.fv(k, 'attach', l.attach), 'Aucun rattachement')}</select>`, 'Frais accessoires (livraison, installation, intégration) nécessaires à la mise en service d\'un bien.')}
    ${fld('Commentaire', `<textarea rows="2" data-k="${k}|note">${esc(V.fv(k, 'note', l.note))}</textarea>`)}
    <div class="bg-row">${btn('Enregistrer', 'blsave', { pri: 1, x: id })}${l.basis === 'TTC' ? btn('Convertir en HT (÷ 1,20)', 'bltoht', { x: id }) : ''}</div></div>`)}
  ${card('Classement comptable', `<div class="bg-form">
    ${fld('Nature', `<select data-c="blnat" data-x="${id}">${opt([['OPEX', 'OPEX : charge de l\'exercice'], ['CAPEX', 'CAPEX : immobilisation']], nat, '— À qualifier —')}</select>`)}
    ${fld('Compte', `<select data-c="blacct" data-x="${id}">${opt(acctList.map(a => [a, a + ' · ' + B.ACCOUNTS[a].t]), l.acct, '—')}</select>`)}
    <dl class="bg-dl"><dt>Prix unitaire HT</dt><dd>${eur(B.unitHT(l))}</dd><dt>Montant HT</dt><dd>${eur(B.lineHT(l))}</dd><dt>TVA (20 %)</dt><dd>${eur(r2(B.lineTTC(l) - B.lineHT(l)))}</dd><dt>Montant TTC</dt><dd>${eur(B.lineTTC(l))}</dd></dl>
    <p class="bg-muted">Seuil de la politique d'Aurora : en dessous de <b>500 € HT par unité</b>, le bien va en charges (6063), même acheté par 60.</p></div>`)}
  </div>`;
}

// ===================================================================== immobilisations
PAGES.assets = (V, id) => (id === 'new' ? assetNew(V) : id ? assetOne(V, id) : assetList(V));
function assetList(V) {
  const L = V.L; const y = 2027; const ch = B.assetChecks(L); const tot = B.dotTotal(L, y);
  return `<div class="bg-h1"><div><h1>Immobilisations et amortissements</h1><p class="bg-sub">Registre du matériel et des logiciels immobilisés de la DSI · base 30/360, linéaire par défaut</p></div>
    <div class="bg-acts">${btn('Nouvelle immobilisation', null, { i: 'plus' }).replace('<button', '<button data-go="assets/new"')}${btn('Transmettre le plan 2027 à la comptabilité', 'assend', { pri: 1, i: 'send' })}</div></div>
  ${L.assets.sent ? ban('ok', `Plan transmis à Paul Leroy le ${DT.fr(L.assets.sent.d)} : dotations ${L.assets.sent.y} = <b>${eur(L.assets.sent.total)}</b>.`) : ''}
  ${ch.length ? `<ul class="bg-chk">${ch.map(c => `<li class="${c.sev}">${ic(c.sev === 'err' ? 'err' : c.sev === 'warn' ? 'warn' : 'info')}<span>${esc(c.t)}</span>${lk('Ouvrir', 'assets/' + c.id)}</li>`).join('')}</ul>` : ''}
  <div class="bg-kpis">${kpi('Dotations 2027', eur(tot), 'compte 6811', 'a')}${kpi('Valeur brute en service', eur(sum(L.assets.list.filter(a => !a.out).map(a => a.base))), 'hors sorties', 'b')}${kpi('VNC au 31/12/2027', eur(sum(L.assets.list.filter(a => !a.out).map(a => B.vncAt(a, 2027)))), 'valeur nette comptable', 'c')}</div>
  <div class="bg-tw"><table class="bg-t bg-twrap"><thead><tr><th>N°</th><th>Libellé</th><th class="r">Base HT</th><th>Mise en service</th><th>Plan</th><th class="r">Dotation 2027</th><th class="r">VNC fin 2027</th><th>Statut</th></tr></thead><tbody>
  ${L.assets.list.map(a => `<tr class="bg-rowlk" data-go="assets/${a.id}"><td class="bg-nw"><b>${esc(a.id)}</b></td><td>${esc(a.label)}<small class="bg-dim">Compte ${esc(a.acct)}</small></td><td class="r">${money(a.base)}</td><td class="bg-nw">${DT.fr(a.start)}</td><td>${a.mode === 'deg' ? 'Dégressif' : 'Linéaire'} · ${a.years} ans</td><td class="r">${money(B.dotation(a, y))}</td><td class="r">${money(B.vncAt(a, y))}</td><td>${a.out ? pill('Sortie le ' + DT.fr(a.out), 'done') : B.vncAt(a, DT.y(L.today)) === 0 ? pill('Totalement amortie', 'warn') : pill('En service', 'ok')}</td></tr>`).join('')}
  </tbody><tfoot><tr><td colspan="5">Total</td><td class="r">${money(tot)}</td><td colspan="2"></td></tr></tfoot></table></div>
  ${card('Pièces reçues pour les acquisitions 2027', acqHTML(V))}`;
}
function acqHTML(V) {
  return `<p class="bg-muted">Bons de commande, bons de livraison et procès-verbaux de mise en service transmis par les équipes. À toi de déterminer la base et la date de départ de l'amortissement.</p><div class="bg-acq">${B.ACQ.map(a => `<article><h3>${esc(a.label)}</h3><dl class="bg-dl"><dt>Ligne budgétaire</dt><dd>${esc(a.line)}</dd><dt>Commande</dt><dd>${DT.fr(a.ordered)}</dd><dt>Livraison</dt><dd>${DT.fr(a.delivered)}</dd><dt>PV de mise en service</dt><dd>${DT.fr(a.inService)}</dd><dt>Prix unitaire HT</dt><dd>${eur(a.unit)}</dd>${a.key === 'core' ? '<dt>Facture d\'intégration</dt><dd>4 500 € HT (ligne B09)</dd><dt>Facture matériel</dt><dd>43 200 € TTC pour 2 commutateurs</dd>' : ''}</dl>${btn('Préparer la fiche', 'asprep', { x: a.key, i: 'plus' })}</article>`).join('')}</div>`;
}
function assetNew(V) {
  const k = 'asnew'; const v = (f, d) => V.fv(k, f, d);
  const prev = { label: v('label', ''), acct: v('acct', '2183'), base: parseNum(v('base', '')), start: v('start', ''), years: parseNum(v('years', '')), mode: v('mode', 'lin') };
  const rows = B.amort(prev);
  return `<div class="bg-h1"><div><h1>Nouvelle immobilisation</h1><p class="bg-sub">La fiche crée le plan d'amortissement ; elle se transmet ensuite à la comptabilité.</p></div></div>
  <div class="bg-g2">${card('Fiche', `<div class="bg-form">
    ${fld('Libellé', `<input type="text" data-k="${k}|label" value="${esc(prev.label)}" data-autofocus>`)}
    ${fld('Compte', `<select data-k="${k}|acct">${opt([['2183', '2183 · Matériel de bureau et informatique'], ['205', '205 · Logiciels, licences']], prev.acct)}</select>`)}
    ${fld('Quantité', `<input type="number" min="1" data-k="${k}|qty" value="${esc(v('qty', '1'))}">`)}
    ${fld('Base amortissable HT (€)', `<input type="text" inputmode="decimal" data-k="${k}|base" data-rr value="${esc(v('base', ''))}">`, 'Coût d\'acquisition hors taxes, frais accessoires inclus.')}
    ${fld('Date de mise en service', `<input type="date" data-k="${k}|start" value="${esc(prev.start)}">`, 'Point de départ de l\'amortissement linéaire.')}
    ${fld('Durée (années)', `<input type="number" min="1" max="20" data-k="${k}|years" data-rr value="${esc(v('years', ''))}">`)}
    ${fld('Mode', `<select data-k="${k}|mode">${opt([['lin', 'Linéaire'], ['deg', 'Dégressif (fiscal)']], prev.mode)}</select>`)}
    <div class="bg-row">${btn('Créer l\'immobilisation', 'asadd', { pri: 1, i: 'plus' })}${btn('Annuler', null).replace('<button', '<button data-go="assets"')}</div></div>`)}
  ${card('Aperçu du plan', rows.length ? schedHTML(rows) : '<p class="bg-muted">Renseigne la base, la date et la durée pour voir le plan.</p>')}</div>
  ${card('Durées d\'usage retenues par Aurora', `<table class="bg-t"><thead><tr><th>Bien</th><th class="r">Durée</th><th>Compte</th></tr></thead><tbody>${B.LIFETIMES.map(([t, n, a]) => `<tr><td>${esc(t)}</td><td class="r">${n} ans</td><td>${a}</td></tr>`).join('')}</tbody></table>`)}`;
}
function schedHTML(rows) {
  const max = Math.max(1, ...rows.map(r => r.dot));
  return `<table class="bg-t"><thead><tr><th>Exercice</th><th class="r">Dotation</th><th class="r">Cumul</th><th class="r">VNC fin d'exercice</th><th aria-hidden="true"></th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.y}</td><td class="r">${money(r.dot)}</td><td class="r">${money(r.cum)}</td><td class="r">${money(r.vnc)}</td><td class="bg-spark"><i style="width:${Math.round(r.dot / max * 100)}%"></i></td></tr>`).join('')}</tbody></table>`;
}
function assetOne(V, id) {
  const L = V.L; const a = Q.asset(L, id); if (!a) return ban('ko', 'Immobilisation introuvable.');
  const rows = B.amort(a); const k = 'asout.' + id;
  return `<div class="bg-h1"><div><h1>${esc(a.id)} · ${esc(a.label)}</h1><p class="bg-sub">Compte ${esc(a.acct)} · ${a.mode === 'deg' ? `dégressif, coefficient ${num(B.degCoef(a.years), 2)}` : 'linéaire'} · ${a.years} ans</p></div><div class="bg-acts">${/^IMM-2027/.test(a.id) ? btn('Supprimer', 'asdel', { x: id, i: 'trash', cls: 'dan' }) : ''}</div></div>
  <div class="bg-kpis">${kpi('Base HT', eur(a.base))}${kpi('Mise en service', DT.fr(a.start))}${kpi('Fin d\'amortissement', DT.fr(DT.addDays(DT.addMonths(a.start, 12 * a.years), -1)))}${kpi('VNC au 31/12/' + DT.y(L.today), eur(B.vncAt(a, DT.y(L.today))))}</div>
  <div class="bg-g2">${card('Plan d\'amortissement', schedHTML(rows))}
  ${card('Sortie de l\'actif', a.out ? ban('done', `Sortie enregistrée le ${DT.fr(a.out)} (${esc(a.outReason)}).`) : `<p class="bg-muted">Mise au rebut, cession ou vol : la sortie arrête les dotations et retire la valeur nette restante du bilan (perte si la VNC n'est pas nulle).</p><div class="bg-form">
    ${fld('Date de sortie', `<input type="date" data-k="${k}|date" value="${esc(V.fv(k, 'date', ''))}">`)}
    ${fld('Motif', `<select data-k="${k}|reason">${opt(['Mise au rebut', 'Cession', 'Vol ou destruction'], V.fv(k, 'reason', ''), '—')}</select>`)}
    <div class="bg-row">${btn('Enregistrer la sortie', 'asout', { x: id, pri: 1 })}</div></div>`)}</div>`;
}

// ===================================================================== coût complet (TCO)
PAGES.tco = (V, sc) => {
  const L = V.L, st = L.tco; const cur = sc && Q.sc(L, sc) ? sc : 'cmp';
  const list = [['tco/cmp', 'Comparaison']].concat(st.scenarios.map(s => ['tco/' + s.id, s.name])).concat([['tco/energy', 'Calcul de l\'énergie'], ['tco/reco', 'Recommandation']]);
  const body = sc === 'energy' ? tcoEnergy(V) : sc === 'reco' ? tcoReco(V) : cur === 'cmp' ? tcoCmp(V) : tcoScenario(V, cur);
  return `<div class="bg-h1"><div><h1>Étude de coût complet : avenir de la virtualisation</h1><p class="bg-sub">Abonnement VMware à échéance le 28 février 2027 · horizon ${st.horizon} ans (${st.y0}-${st.y0 + st.horizon - 1}) · ${pill(st.state, st.state === 'Présentée' ? 'done' : 'warn')}</p></div>
    <div class="bg-acts"><label class="bg-inl">Horizon <select data-c="tcoh">${opt([3, 4, 5, 6, 7].map(n => [n, n + ' ans']), st.horizon)}</select></label><label class="bg-inl">Actualisation <input type="text" class="bg-w5" inputmode="decimal" data-k="tco|rate" value="${esc(V.fv('tco', 'rate', st.rate))}" aria-label="Taux d'actualisation en %"> %</label>${btn('Appliquer', 'tcorate')}</div></div>
  ${tabs(list, sc ? 'tco/' + sc : 'tco/cmp')}${body}`;
};
function tcoCmp(V) {
  const st = V.L.tco; const T = st.scenarios.map(s => [s, B.tco(st, s)]); const ys = B.tcoYears(st); const ch = B.tcoChecks(st);
  const best = T.slice().sort((a, b) => a[1].total - b[1].total)[0];
  return `${ch.length ? `<ul class="bg-chk">${ch.map(c => `<li class="warn">${ic('warn')}<span>${esc(c.t)}</span>${c.sc ? lk('Ouvrir', 'tco/' + c.sc) : ''}</li>`).join('')}</ul>` : ''}
  <div class="bg-tw"><table class="bg-t"><thead><tr><th>Scénario</th>${ys.map(y => `<th class="r">${y}</th>`).join('')}<th class="r">Total ${st.horizon} ans</th>${st.rate ? `<th class="r">Valeur actualisée (${num(st.rate, 1)} %)</th>` : ''}</tr></thead><tbody>
  ${T.map(([s, t]) => `<tr class="${s === best[0] ? 'bg-best' : ''}"><td>${lk(esc(s.name), 'tco/' + s.id)}</td>${t.byYear.map(v => `<td class="r">${money(v)}</td>`).join('')}<td class="r"><b>${money(t.total)}</b></td>${st.rate ? `<td class="r">${money(t.npv)}</td>` : ''}</tr>`).join('')}
  </tbody></table></div>
  ${card('Répartition par nature de coût', stack(T.map(([s, t]) => ({ label: s.name.split('·')[0].trim() + ' · ' + s.name.split('·')[1].trim().split(' ').slice(0, 3).join(' '), parts: B.TCO_CATS.map(c => t.byCat[c] || 0) })), B.TCO_CATS, { label: 'Coût complet par scénario' }))}
  ${card('Lecture', `<ul class="bg-ul"><li>Un TCO compare des <b>scénarios</b> sur le même horizon : seuls les coûts qui <b>diffèrent</b> d'un scénario à l'autre servent la décision.</li><li>Le temps de l'équipe est un coût réel : 1 ETP d'administrateur chargé coûte environ 70 000 € par an chez Aurora.</li><li>Le moins cher sur le papier n'est pas forcément le bon choix : la recommandation doit citer les risques et leur traitement.</li></ul>`)}`;
}
function tcoScenario(V, id) {
  const L = V.L, st = L.tco, s = Q.sc(L, id); const t = B.tco(st, s); const ys = B.tcoYears(st); const k = 'tconew.' + id; const ed = V.ui.q['tco.edit'];
  const row = it => { if (ed === id + ':' + it.id) { const e = 'tcoed.' + id + '.' + it.id; const v = (f, d) => V.fv(e, f, d);
      return `<tr class="bg-edit"><td><input type="text" data-k="${e}|label" value="${esc(v('label', it.label))}" aria-label="Libellé"></td><td><select data-k="${e}|cat">${opt(B.TCO_CATS, v('cat', it.cat))}</select></td><td><select data-k="${e}|kind">${opt([['once', 'Ponctuel'], ['rec', 'Récurrent (annuel)']], v('kind', it.kind))}</select></td><td><input type="text" inputmode="decimal" class="bg-w8" data-k="${e}|amount" value="${esc(v('amount', it.amount))}" aria-label="Montant"></td>
        <td>${v('kind', it.kind) === 'once' ? `<input type="number" class="bg-w6" data-k="${e}|year" value="${esc(v('year', it.year || st.y0))}" aria-label="Année">` : `<input type="number" class="bg-w6" data-k="${e}|from" value="${esc(v('from', it.from || st.y0))}" aria-label="De"> → <input type="number" class="bg-w6" data-k="${e}|to" value="${esc(v('to', it.to || st.y0 + st.horizon - 1))}" aria-label="À">`}</td><td colspan="2">${btn('Valider', 'tcoitsave', { x: id + ':' + it.id, pri: 1 })}${btn('', 'tcoitcancel', { i: 'x', title: 'Annuler' })}</td></tr>`; }
    return `<tr><td>${esc(it.label)}</td><td>${esc(it.cat)}</td><td>${it.kind === 'once' ? 'Ponctuel' : 'Récurrent'}</td><td class="r">${money(it.amount)}</td><td>${it.kind === 'once' ? it.year : it.from + ' → ' + it.to}</td><td class="r">${money(sum(ys.map(y => B.itemYear(it, y))))}</td><td class="bg-nowrap">${btn('', 'tcoitedit', { x: id + ':' + it.id, i: 'edit', title: 'Modifier ' + it.label })}${btn('', 'tcoitdel', { x: id + ':' + it.id, i: 'trash', title: 'Retirer ' + it.label })}</td></tr>`; };
  return `<div class="bg-kpis">${kpi('Total sur ' + st.horizon + ' ans', eur(t.total), '', 'a')}${kpi('Dont investissement', eur(t.capex), '', 'b')}${kpi('Moyenne annuelle', eur(r2(t.total / st.horizon)), '', 'c')}</div>
  <div class="bg-tw"><table class="bg-t"><thead><tr><th>Poste</th><th>Catégorie</th><th>Type</th><th class="r">Montant annuel HT</th><th>Année(s)</th><th class="r">Sur l'horizon</th><th><span class="bg-sr">Actions</span></th></tr></thead><tbody>${s.items.map(row).join('')}</tbody>
  <tfoot><tr><td colspan="5">Total ${esc(s.name)}</td><td class="r">${money(t.total)}</td><td></td></tr></tfoot></table></div>
  ${card('Ajouter un poste', `<div class="bg-form bg-fgrid">
    ${fld('Libellé', `<input type="text" data-k="${k}|label" value="${esc(V.fv(k, 'label', ''))}">`)}
    ${fld('Catégorie', `<select data-k="${k}|cat">${opt(B.TCO_CATS, V.fv(k, 'cat', 'Temps humain'))}</select>`)}
    ${fld('Type', `<select data-k="${k}|kind">${opt([['rec', 'Récurrent (montant annuel)'], ['once', 'Ponctuel']], V.fv(k, 'kind', 'rec'))}</select>`)}
    ${fld('Montant HT (€)', `<input type="text" inputmode="decimal" data-k="${k}|amount" value="${esc(V.fv(k, 'amount', ''))}">`, 'Pour un récurrent : montant par an.')}
    ${V.fv(k, 'kind', 'rec') === 'once' ? fld('Année', `<input type="number" data-k="${k}|year" value="${esc(V.fv(k, 'year', st.y0))}">`) : fld('De', `<input type="number" data-k="${k}|from" value="${esc(V.fv(k, 'from', st.y0))}">`) + fld('À', `<input type="number" data-k="${k}|to" value="${esc(V.fv(k, 'to', st.y0 + st.horizon - 1))}">`)}
    <div class="bg-row">${btn('Ajouter', 'tcoadd', { x: id, pri: 1, i: 'plus' })}</div></div>`)}
  ${card('Données de l\'étude', `<dl class="bg-dl"><dt>Coût chargé d'un administrateur</dt><dd>70 000 € par an (1 ETP)</dd><dt>Charge d'exploitation estimée</dt><dd>VMware : 0,3 ETP · Proxmox VE : 0,35 ETP · IaaS : 0,25 ETP</dd><dt>Temps interne de migration</dt><dd>Proxmox VE : 0,2 ETP la première année (en plus de l'exploitation)</dd><dt>Garantie constructeur des hôtes</dt><dd>3 ans, puis support 900 € par hôte et par an</dd><dt>Énergie des hôtes</dt><dd>1,25 kW, PUE 1,6, 0,20 € HT le kWh (voir l'onglet Calcul de l'énergie)</dd><dt>Sauvegarde externalisée</dt><dd>Contrat existant de 7 800 € par an, identique quel que soit le scénario</dd></dl>`)}`;
}
function tcoEnergy(V) {
  const k = 'energy'; const kw = parseNum(V.fv(k, 'kw', '1,25')), pue = parseNum(V.fv(k, 'pue', '1,6')), pr = parseNum(V.fv(k, 'price', '0,20'));
  const ok = kw > 0 && pue >= 1 && pr > 0; const kwh = ok ? r2(kw * 8760 * pue) : 0; const cost = ok ? B.energy(kw, pue, pr) : 0;
  return `<div class="bg-g2">${card('Calculateur', `<div class="bg-form">
    ${fld('Puissance informatique moyenne (kW)', `<input type="text" inputmode="decimal" data-k="${k}|kw" data-rr value="${esc(V.fv(k, 'kw', '1,25'))}">`, 'Consommation mesurée des équipements (pas la puissance des alimentations).')}
    ${fld('PUE de la salle', `<input type="text" inputmode="decimal" data-k="${k}|pue" data-rr value="${esc(V.fv(k, 'pue', '1,6'))}">`, 'Power Usage Effectiveness : énergie totale du site ÷ énergie informatique (climatisation, onduleurs…).')}
    ${fld('Prix du kWh HT (€)', `<input type="text" inputmode="decimal" data-k="${k}|price" data-rr value="${esc(V.fv(k, 'price', '0,20'))}">`)}
    <div class="bg-row"><label class="bg-inl">Ajouter au scénario <select data-k="${k}|sc">${opt(V.L.tco.scenarios.filter(s => s.onprem).map(s => [s.id, s.name]), V.fv(k, 'sc', 'A'))}</select></label>${btn('Ajouter comme poste annuel', 'tcoenergy', { pri: 1, dis: !ok })}</div></div>`)}
  ${card('Résultat', ok ? `<div class="bg-calc"><p>${num(kw, 2)} kW × 8 760 h × ${num(pue, 2)} = <b>${num(kwh, 0)} kWh</b> par an</p><p>${num(kwh, 0)} kWh × ${num(pr, 3)} € = <b class="bg-big">${eur(cost)}</b> HT par an</p></div>` : ban('warn', 'Valeurs incomplètes.'))}</div>`;
}
function tcoReco(V) {
  const L = V.L, st = L.tco; const k = 'reco'; const reco = V.fv(k, 'reco', st.reco); const risks = V.fv(k, 'risks', st.risks); const note = V.fv(k, 'note', st.note);
  return `${st.state === 'Présentée' ? ban('ok', `Étude présentée le ${DT.fr(st.presented.d)} : recommandation <b>${esc(Q.sc(L, st.reco).name)}</b>.`) : ''}
  <div class="bg-g2">${card('Recommandation', `<fieldset class="bg-fs2"><legend>Scénario recommandé</legend>${st.scenarios.map(s => `<label class="bg-radio"><input type="radio" name="bg-reco" data-k="${k}|reco" value="${s.id}" ${reco === s.id ? 'checked' : ''}> ${esc(s.name)} <span class="bg-dim">${eur(B.tco(st, s).total)}</span></label>`).join('')}</fieldset>
    <fieldset class="bg-fs2"><legend>Risques identifiés et traités dans la note</legend>${B.RISKS.map(r => `<label class="bg-chkl"><input type="checkbox" data-k="${k}|risks" data-arr data-init='${esc(JSON.stringify(st.risks))}' value="${esc(r)}" ${risks.includes(r) ? 'checked' : ''}> ${esc(r)}</label>`).join('')}</fieldset>
    ${fld('Note pour le CODIR', `<textarea rows="4" data-k="${k}|note">${esc(note)}</textarea>`)}
    <div class="bg-row">${btn('Enregistrer', 'tcorecosave')}${btn('Présenter au CODIR', 'tcopresent', { pri: 1, i: 'send' })}</div>`)}
  ${card('Rappel', `<ul class="bg-ul"><li>Le CODIR décide entre des scénarios chiffrés, pas sur une intuition technique.</li><li>Un écart de quelques pour cent sur 5 ans est dans la marge d'erreur : c'est alors le risque qui tranche.</li><li>Quitter VMware ne se fait pas en deux mois : prévois le pont de renouvellement.</li></ul>`)}</div>`;
}

// ===================================================================== renouvellements
PAGES.renew = (V, id) => (id === 'cal' ? renewCal(V) : id ? renewOne(V, id) : renewList(V));
function renewList(V) {
  const L = V.L; const f = V.ui.q.rkind || ''; const rows = L.renew.filter(r => !f || r.kind === f).map(r => [r, B.renewInfo(L, r)]);
  const kinds = [...new Set(L.renew.map(r => r.kind))];
  return `<div class="bg-h1"><div><h1>Renouvellements</h1><p class="bg-sub">Licences, abonnements, contrats, supports, certificats et noms de domaine · ${L.renew.length} engagements suivis</p></div><div class="bg-acts">${btn('Calendrier', null, { i: 'cal' }).replace('<button', '<button data-go="renew/cal"')}</div></div>
  <div class="bg-tools"><label class="bg-inl">Type <select data-k="rkind">${opt(kinds, f, 'Tous')}</select></label></div>
  <div class="bg-tw"><table class="bg-t bg-twrap"><thead><tr><th>Engagement</th><th>Échéance</th><th>Reconduction</th><th>Date limite</th><th class="r">Montant annuel HT</th><th>État</th></tr></thead><tbody>
  ${rows.length ? rows.map(([r, i]) => `<tr class="bg-rowlk" data-go="renew/${r.id}"><td class="bg-wide"><b>${esc(r.label)}</b><small class="bg-dim">${esc(r.kind)} · ${esc(B.vname(r.vendor))}</small></td><td class="bg-nw">${DT.fr(r.end)}</td><td>${r.tacit ? `Tacite<small class="bg-dim">préavis ${r.noticeM} mois</small>` : r.kind === 'Fin de support' ? '—' : 'Non'}</td><td class="bg-nw">${i.dl ? DT.fr(i.dl) : '—'}</td><td class="r">${r.annual ? money(r.annual) : '—'}</td><td class="bg-st">${statePill(i.t, lvlK(i.lvl))}</td></tr>`).join('') : `<tr><td colspan="6" class="bg-empty">Aucun engagement de ce type.</td></tr>`}
  </tbody></table></div>`;
}
function renewCal(V) {
  const L = V.L; const start = '2026-12-01'; const months = Array.from({ length: 8 }, (_, k) => DT.addMonths(start, k));
  const W = 760, x0 = 210, span = DT.diff(start, DT.addMonths(start, 8)); const X = d => x0 + Math.max(0, Math.min(1, DT.diff(start, d) / span)) * (W - x0 - 10);
  const rows = L.renew.filter(r => r.end < '2027-08-01');
  return `<div class="bg-h1"><div><h1>Calendrier des échéances</h1><p class="bg-sub">Décembre 2026 à juillet 2027 · losange = date limite de dénonciation, rond = échéance</p></div></div>
  <div class="bg-tw">${`<svg class="bg-chart bg-cal" viewBox="0 0 ${W} ${rows.length * 30 + 40}" role="img" aria-label="Calendrier des échéances">
    ${months.map(m => `<line x1="${X(m)}" x2="${X(m)}" y1="20" y2="${rows.length * 30 + 30}" class="bg-grid"/><text x="${X(m) + 3}" y="14" class="bg-cl">${esc(DT.short(m).split(' ')[1])}</text>`).join('')}
    <line x1="${X(L.today)}" x2="${X(L.today)}" y1="16" y2="${rows.length * 30 + 34}" class="bg-today"/>
    ${rows.map((r, k) => { const y = 36 + k * 30; const i = B.renewInfo(L, r); return `<g data-go="renew/${r.id}" class="bg-calr"><text x="0" y="${y + 4}" class="bg-cl">${esc(r.label.length > 30 ? r.label.slice(0, 29) + '…' : r.label)}</text><line x1="${x0}" x2="${X(r.end)}" y1="${y}" y2="${y}" class="bg-cline ${lvlK(i.lvl)}"/>${i.dl ? `<path d="M${X(i.dl)} ${y - 6} l6 6 -6 6 -6 -6z" class="bg-dia ${lvlK(i.lvl)}"><title>Date limite ${DT.fr(i.dl)}</title></path>` : ''}<circle cx="${X(r.end)}" cy="${y}" r="5" class="bg-dot ${lvlK(i.lvl)}"><title>Échéance ${DT.fr(r.end)}</title></circle></g>`; }).join('')}
  </svg>`}</div>`;
}
function renewOne(V, id) {
  const L = V.L; const r = Q.renew(L, id); if (!r) return ban('ko', 'Engagement introuvable.'); const i = B.renewInfo(L, r);
  let act = '';
  if (r.status === 'Dénoncé') act = ban('done', `Dénoncé le ${DT.fr(r.denounced.date)} par ${esc(r.denounced.via)}${r.denounced.conform ? '' : ' : <b>forme non conforme au contrat</b>, qui exige une lettre recommandée avec accusé de réception'}.`);
  else if (r.kind === 'Contrat' && r.tacit) {
    const k = 'den.' + id;
    act = `<p>Ce contrat se reconduit tacitement par périodes de <b>${r.renewM} mois</b>. Pour en sortir, il faut le dénoncer au moins <b>${r.noticeM} mois</b> avant l'échéance du ${DT.fr(r.end)}, soit au plus tard le <b>${DT.fr(i.dl)}</b> (${esc(r.form)}).</p>${r.unused ? ban('warn', 'Plus aucun poste n\'utilise ce produit depuis le déploiement de l\'EDR (juin 2026).') : ''}
    <div class="bg-form">${fld('Mode d\'envoi', `<select data-k="${k}|via">${opt(['Lettre recommandée avec accusé de réception', 'Courriel au commercial', 'Appel téléphonique'], V.fv(k, 'via', ''), '—')}</select>`)}<div class="bg-row">${btn('Prévisualiser la lettre', 'denprev', { x: id, i: 'eye' })}${btn('Dénoncer', 'denounce', { x: id, pri: 1, i: 'send' })}</div></div>`;
  } else if (r.kind === 'Licence' && r.vendor === 'MS') {
    const u = B.m365Usage[r.line]; const k = 'm365.' + id; const q = V.fv(k, 'qty', r.plan ? r.plan.qty : r.qty); const term = V.fv(k, 'term', r.plan ? r.plan.term : 'P1Y'); const qn = parseNum(q);
    const unit = term === 'P1M' ? r2(r.unit * 1.2) : r.unit; const yr = qn > 0 ? r2(qn * unit * 12) : 0;
    act = `${r.plan ? ban('done', `Renouvellement planifié au ${DT.fr(DT.addDays(r.end, 1))} : <b>${r.plan.qty}</b> licences, ${esc(B.NCE.terms[r.plan.term])}.`) : ''}
    <div class="bg-g2 bg-inner"><div><h3>Rapport d'utilisation (Centre d'administration Microsoft 365, 10 décembre)</h3><dl class="bg-dl"><dt>Licences attribuées</dt><dd>${u.assigned}</dd><dt>Comptes actifs (30 derniers jours)</dt><dd>${u.active}</dd><dt>Attribuées à des comptes désactivés depuis plus de 90 jours</dt><dd>${u.disabled90}</dd></dl>
    <h3>Règles NCE (abonnements via CSP)</h3><ul class="bg-ul"><li>Engagement annuel : la quantité ne peut <b>baisser qu'au renouvellement</b> (ou dans les 7 jours, 168 h, suivant l'achat).</li><li>Abonnement mensuel sans engagement : <b>+20 %</b> sur le prix.</li><li>Business Premium : <b>300 utilisateurs maximum</b>.</li></ul></div>
    <div class="bg-form">${fld('Quantité au renouvellement', `<input type="number" min="1" data-k="${k}|qty" data-rr value="${esc(q)}">`)}${fld('Durée d\'engagement', `<select data-k="${k}|term">${opt(Object.entries(B.NCE.terms), term)}</select>`)}
      <p class="bg-calc">Prix unitaire ${eur(unit)} HT par mois · coût annuel ${eur(yr)} HT ${qn > 0 && qn !== r.qty ? `(${qn < r.qty ? 'économie' : 'surcoût'} de ${eur(Math.abs(r2(r.annual - yr)))} par an)` : ''}</p>
      <div class="bg-row">${btn('Planifier le renouvellement', 'm365plan', { x: id, pri: 1 })}${btn('Réduire dès maintenant', 'm365now', { x: id })}</div></div></div>`;
  } else if (r.kind === 'Certificat') {
    const k = 'cert.' + id; const max = B.certMaxDays(L.today);
    act = `${r.status === 'Renouvellement planifié' ? ban('done', `Émission ${r.mode === 'acme' ? 'automatisée (ACME)' : 'manuelle'} : validité ${r.days} jours${r.mode === 'acme' ? `, renouvellement automatique tous les ${r.plan.renewEvery} jours environ` : ''}.`) : ''}
    <table class="bg-t"><thead><tr><th>Certificat émis à partir du</th><th class="r">Validité maximale (CA/B Forum, SC-081)</th></tr></thead><tbody><tr><td>15 mars 2026</td><td class="r">200 jours</td></tr><tr><td>15 mars 2027</td><td class="r">100 jours</td></tr><tr><td>15 mars 2029</td><td class="r">47 jours</td></tr></tbody></table>
    <p>Aujourd'hui, la durée maximale est de <b>${max} jours</b>. Le certificat actuel (${r.days} jours) a été émis avant la réduction.</p>
    <div class="bg-form">${fld('Mode d\'émission', `<select data-k="${k}|mode">${opt([['acme', 'Automatisé (protocole ACME, renouvellement par le serveur)'], ['manuel', 'Manuel (commande et installation à la main)']], V.fv(k, 'mode', ''), '—')}</select>`)}${fld('Validité demandée (jours)', `<input type="number" data-k="${k}|days" value="${esc(V.fv(k, 'days', '365'))}">`)}<div class="bg-row">${btn('Commander', 'certorder', { x: id, pri: 1 })}</div></div>`;
  } else if (r.kind === 'Nom de domaine') {
    act = `${r.status === 'Renouvelé' ? ban('done', `Renouvelé jusqu'au ${DT.fr(r.end)}.`) : ban(i.lvl === 'ko' ? 'ko' : 'warn', 'Un nom de domaine expiré, c\'est la messagerie, le site et la billetterie qui tombent, et le nom qui peut être racheté par un tiers après la période de rédemption.')}
    <div class="bg-row"><label class="bg-chkl"><input type="checkbox" data-c="domauto" data-x="${id}" ${r.auto ? 'checked' : ''}> Renouvellement automatique</label></div>
    <div class="bg-row">${[12, 24, 36].map(m => btn(`Renouveler ${m / 12} an${m > 12 ? 's' : ''}`, 'renewm', { x: id + ':' + m })).join('')}</div>`;
  } else if (r.kind === 'Fin de support') {
    const k = 'eos.' + id;
    act = `<p>Le support étendu de Windows Server 2016 se termine le <b>12 janvier 2027</b> : plus aucun correctif de sécurité au-delà, sauf souscription aux mises à jour de sécurité étendues (ESU), payantes et temporaires.</p>${r.decision ? ban('done', 'Décision : ' + esc(r.decision)) : ''}
    <div class="bg-form">${fld('Décision', `<select data-k="${k}|decision">${opt(['Migrer vers Windows Server 2025 (projet planifié en janvier, ESU en filet de sécurité)', 'Souscrire aux ESU et migrer dans l\'année', 'Isoler les serveurs et ne rien faire'], V.fv(k, 'decision', r.decision || ''), '—')}</select>`)}${fld('Note', `<textarea rows="2" data-k="${k}|note">${esc(V.fv(k, 'note', r.dnote || ''))}</textarea>`)}<div class="bg-row">${btn('Enregistrer la décision', 'eosdecide', { x: id, pri: 1 })}</div></div>`;
  } else {
    act = `${r.plan ? ban('done', `Renouvellement planifié : ${r.plan.months} mois, du ${DT.fr(r.plan.start)} au ${DT.fr(r.plan.end)}.`) : ''}<p>Engagement sans reconduction tacite : sans action, il s'arrête le ${DT.fr(r.end)}.${r.kind === 'Support' ? ' Un support échu se rétablit en général avec des frais de réintégration rétroactifs.' : ''}${r.vendor === 'BRC' ? ' Broadcom ne vend plus que des souscriptions ; un engagement de 3 ans fige le prix mais aussi la plateforme.' : ''}</p>
    <div class="bg-row">${[12, 24, 36].map(m => btn(`Renouveler ${m} mois`, 'renewm', { x: id + ':' + m, pri: m === 12 })).join('')}</div>`;
  }
  return `<div class="bg-h1"><div><h1>${esc(r.label)}</h1><p class="bg-sub">${esc(B.vname(r.vendor))} · ${esc(r.kind)} · ${pill(i.t, lvlK(i.lvl))}</p></div><div class="bg-acts">${btn('Retour', null, { i: 'back' }).replace('<button', '<button data-go="renew"')}</div></div>
  <div class="bg-kpis">${kpi('Début', DT.fr(r.start))}${kpi('Échéance', DT.fr(r.end))}${kpi('Date limite d\'action', i.dl ? DT.fr(i.dl) : DT.fr(r.end), i.dl ? `J-${i.dleft}` : `J-${i.left}`)}${kpi('Montant annuel HT', r.annual ? eur(r.annual) : '—', r.line ? 'ligne ' + r.line : 'hors budget 2027')}</div>
  ${card('Action', act)}`;
}

// ===================================================================== consultations
PAGES.rfp = (V, tab) => {
  const L = V.L, R = L.rfp; const t = tab || 'cdc';
  const body = { cdc: rfpCdc, offers: rfpOffers, grid: rfpGrid, nego: rfpNego, award: rfpAward }[t] || rfpCdc;
  return `<div class="bg-h1"><div><h1>${esc(R.id)} · ${esc(R.title)}</h1><p class="bg-sub">Consultation privée (Aurora n'est pas soumise au Code de la commande publique) · ${pill(R.state, R.state === 'Attribuée' ? 'done' : 'warn')}</p></div></div>
  <ol class="bg-steps">${[['cdc', 'Cahier des charges'], ['offers', 'Offres et conformité'], ['grid', 'Grille d\'analyse'], ['nego', 'Négociation'], ['award', 'Attribution']].map(([k, n], j) => `<li class="${t === k ? 'on' : ''}"><button type="button" data-go="rfp/${k}"><em>${j + 1}</em>${esc(n)}</button></li>`).join('')}</ol>
  ${body(V)}`;
};
function rfpCdc(V) {
  const R = V.L.rfp; const lock = R.state !== 'Rédaction'; const s = B.rfpWeightSum(R);
  return `${lock ? ban('info', `Consultation publiée le ${DT.fr(R.published)} : le cahier des charges et les critères sont figés et connus des candidats.`) : ''}
  <div class="bg-g2">${card('Exigences', `<p class="bg-muted">Une exigence <b>éliminatoire</b> écarte toute offre qui ne la satisfait pas, quel que soit son prix. Elle doit exprimer un besoin réel, sans fermer la concurrence.</p><table class="bg-t"><thead><tr><th>N°</th><th>Exigence</th><th>Éliminatoire</th></tr></thead><tbody>${R.reqs.map(q => `<tr><td>${q.id}</td><td>${esc(q.t)}</td><td><label class="bg-sw"><input type="checkbox" data-c="rfpreq" data-x="${q.id}" ${q.must ? 'checked' : ''} ${lock ? 'disabled' : ''}><span>${q.must ? 'Oui' : 'Non'}</span></label></td></tr>`).join('')}</tbody></table>`)}
  ${card('Critères de jugement', `<table class="bg-t"><thead><tr><th>Critère</th><th class="r">Pondération</th></tr></thead><tbody>${R.crit.map(c => `<tr><td>${esc(c.t)}</td><td class="r"><input type="number" min="0" max="100" class="bg-w5" data-c="rfpw" data-x="${c.id}" value="${c.w}" ${lock ? 'disabled' : ''} aria-label="Pondération ${esc(c.t)}"> %</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="r ${s === 100 ? 'okc' : 'koc'}"><b>${s} %</b></td></tr></tfoot></table>
    <p class="bg-muted">Note de prix = 10 × prix de l'offre conforme la moins chère ÷ prix de l'offre (coût total sur 36 mois, frais d'accès inclus). Consigne de la DAF : le prix pèse au moins 40 %.</p>
    <div class="bg-row">${btn('Publier la consultation', 'rfppub', { pri: 1, i: 'send', dis: lock })}</div>`)}</div>`;
}
function rfpOffers(V) {
  const L = V.L, R = L.rfp; if (R.state === 'Rédaction') return ban('info', 'Les offres arriveront une fois la consultation publiée.');
  return `<div class="bg-tw"><table class="bg-t bg-matrix"><thead><tr><th>Exigence</th>${R.offers.map(o => `<th>${esc(B.vname(o.vendor))}<small class="bg-dim">${o.id}</small></th>`).join('')}</tr></thead><tbody>
  ${R.reqs.map((q, k) => `<tr><td>${q.must ? '<b>' : ''}${q.id} · ${esc(q.t)}${q.must ? '</b> ' + pill('éliminatoire', 'info') : ''}</td>${R.offers.map(o => { const a = o.ans[k]; return `<td class="${a === 'Oui' ? 'okc' : a === 'Non' ? (q.must ? 'koc' : 'dimc') : 'warnc'}">${esc(a)}</td>`; }).join('')}</tr>`).join('')}
  <tr><td>Mensualité HT · frais d'accès</td>${R.offers.map(o => `<td>${eur(o.monthly)} · ${eur(o.fas)}</td>`).join('')}</tr>
  <tr><td><b>Coût total 36 mois HT</b></td>${R.offers.map(o => `<td><b>${eur(B.rfpPrice(o))}</b></td>`).join('')}</tr>
  <tr><td>Analyse de Sofiane</td>${R.offers.map(o => `<td><small>${esc(o.comment)}</small></td>`).join('')}</tr>
  <tr><td>Conformité</td>${R.offers.map(o => { const k = 'conf.' + o.id; return `<td>${o.conform === true ? pill('Conforme', 'ok') : o.conform === false ? pill('Écartée : ' + o.why, 'ko') : pill('À statuer', 'warn')}${R.awarded ? '' : `<div class="bg-mini"><input type="text" data-k="${k}|why" value="${esc(V.fv(k, 'why', ''))}" placeholder="Motif si écartée" aria-label="Motif d'écartement ${esc(o.id)}"><div class="bg-row">${btn('Conforme', 'rfpok', { x: o.id })}${btn('Écarter', 'rfpko', { x: o.id, cls: 'dan' })}</div></div>`}</td>`; }).join('')}</tr>
  </tbody></table></div>`;
}
function rfpGrid(V) {
  const R = V.L.rfp; if (R.state === 'Rédaction') return ban('info', 'Publie d\'abord la consultation.');
  const sc = B.rfpScores(R); const rows = sc.rows; const und = R.offers.filter(o => o.conform == null).length;
  return `${und ? ban('warn', `${und} offre(s) sans décision de conformité.`) : ''}
  <div class="bg-tw"><table class="bg-t"><thead><tr><th>Offre</th><th class="r">Coût 36 mois</th><th class="r">Note prix</th>${R.crit.filter(c => c.id !== 'prix').map(c => `<th class="r">${esc(c.t.split(' (')[0])}</th>`).join('')}<th class="r">Note pondérée /10</th><th>Rang</th></tr></thead><tbody>
  ${rows.map(r => { const o = R.offers.find(x => x.id === r.id); return `<tr class="${r.rank === 1 ? 'bg-best' : r.out ? 'bg-out' : ''}"><td>${esc(B.vname(o.vendor))}</td><td class="r">${money(r.price)}</td><td class="r">${r.out ? '—' : num(r.np, 2)}</td><td class="r">${o.notes.tech}</td><td class="r">${o.notes.svc}</td><td class="r">${o.notes.acc}</td><td class="r"><b>${r.out ? 'écartée' : num(r.total, 2)}</b></td><td>${r.rank ? pill(r.rank + (r.rank === 1 ? 'er' : 'e'), r.rank === 1 ? 'ok' : '') : '—'}</td></tr>`; }).join('')}
  </tbody></table></div>
  ${card('Visualisation', hbars(rows.filter(r => !r.out).sort((a, b) => b.total - a.total).map((r, k) => ({ label: B.vname(Q.offer(V.L, r.id).vendor), v: r.total, cls: k === 0 ? 'c1' : 'c4' })), { fmt: v => num(v, 2) + ' / 10', label: 'Notes pondérées' }))}
  <div class="bg-row">${btn(R.analyzed ? 'Recalculer et revalider' : 'Valider la grille d\'analyse', 'rfpanalyze', { pri: 1, dis: !!R.awarded })}${R.analyzed ? `<span class="bg-muted">Grille validée le ${DT.fr(R.analyzed.d)}.</span>` : ''}</div>`;
}
function rfpNego(V) {
  const L = V.L, R = L.rfp; if (!R.analyzed) return ban('info', 'Valide d\'abord la grille d\'analyse : on négocie avec les candidats les mieux classés.');
  const ok = R.offers.filter(o => o.conform === true); const k = 'nego'; const cur = V.fv(k, 'id', (R.analyzed.rows.find(r => r.rank === 1) || {}).id || ok[0].id); const o = Q.offer(L, cur);
  return `<div class="bg-g2">${card('Échange avec un candidat', `<div class="bg-form">${fld('Candidat', `<select data-k="${k}|id">${opt(ok.map(x => [x.id, B.vname(x.vendor)]), cur)}</select>`)}
    <dl class="bg-dl"><dt>Offre initiale</dt><dd>${eur(o.monthly)} HT par mois · frais d'accès ${eur(o.fas)}</dd><dt>Après négociation</dt><dd>${o.final ? `${eur(o.final.monthly)} HT par mois · frais d'accès ${eur(o.final.fas)}` : '—'}</dd>${R.counter[cur] ? `<dt>Contre-proposition</dt><dd>${num(R.counter[cur] * 100)} % de remise</dd>` : ''}</dl>
    <div class="bg-nego">${B.NEGO_ASKS.map(([a, t]) => btn(t, 'negoask', { x: cur + ':' + a, dis: !!R.awarded })).join('')}</div></div>`)}
  ${card('Historique des échanges', R.nego.length ? `<ol class="bg-log">${R.nego.slice().reverse().map(n => `<li class="${n.ok ? 'ok' : ''}"><time>${esc(B.vname(Q.offer(L, n.id).vendor))}</time><span>${esc(n.t)}</span></li>`).join('')}</ol>` : '<p class="bg-muted">Aucun échange pour l\'instant. Prépare tes leviers : volume, durée d\'engagement, frais annexes, calendrier.</p>')}</div>`;
}
function rfpAward(V) {
  const L = V.L, R = L.rfp; if (!R.analyzed) return ban('info', 'Valide d\'abord la grille d\'analyse.');
  const ok = R.offers.filter(o => o.conform === true); const k = 'award';
  return `${R.awarded ? ban('ok', `Attribuée à <b>${esc(B.vname(Q.offer(L, R.awarded.id).vendor))}</b> le ${DT.fr(R.awarded.d)} : ${eur(R.awarded.monthly)} HT par mois, frais d'accès ${eur(R.awarded.fas)}, soit ${eur(R.awarded.total)} HT sur 36 mois.`) : ''}
  <div class="bg-g2">${card('Décision', R.awarded ? `<p>Prochaine étape : ${lk('relire et négocier le contrat', 'contract')}.</p>` : `<div class="bg-form">${fld('Attributaire', `<select data-k="${k}|id">${opt(ok.map(x => [x.id, `${B.vname(x.vendor)} (rang ${(R.analyzed.rows.find(r => r.id === x.id) || {}).rank || '?'})`]), V.fv(k, 'id', ''), '—')}</select>`)}<div class="bg-row">${btn('Attribuer', 'rfpaward', { pri: 1 })}</div></div>`)}
  ${card('Lettres aux candidats non retenus', `<p class="bg-muted">Bonne pratique (et obligation en commande publique) : informer chaque candidat évincé, avec les motifs et son classement. Cela préserve la relation pour les prochaines consultations.</p><ul class="bg-ul">${R.offers.filter(o => !R.awarded || o.id !== R.awarded.id).map(o => `<li>${esc(B.vname(o.vendor))} : ${o.letter ? pill('envoyée', 'ok') : pill('à envoyer', 'warn')}</li>`).join('')}</ul><div class="bg-row">${btn('Envoyer les lettres', 'rfpletters', { i: 'mail', dis: !R.awarded })}</div>`)}</div>`;
}

// ===================================================================== contrat
PAGES.contract = (V) => {
  const L = V.L, c = L.contract; const iss = B.ctIssues(c); const lock = c.state === 'Signé'; const end = B.ctEnd(c), dl = B.ctDeadline(c); const aw = L.rfp.awarded;
  const cr = V.ui.q.credits || (c.sla.credits.length ? c.sla.credits.map(x => x.slice()) : [['', ''], ['', ''], ['', '']]); V.ui.q.credits = cr;
  const D = (k, inner) => `<div class="bg-clause"><h3>${esc(B.CLAUSES.find(x => x.k === k).t)}</h3><p class="bg-muted">${esc(B.CLAUSES.find(x => x.k === k).why)}</p>${inner}</div>`;
  return `<div class="bg-h1"><div><h1>Contrat ${esc(c.ref)}</h1><p class="bg-sub">${esc(B.vname(c.vendor))} · ${esc(c.object)} · ${pill(c.state, lock ? 'done' : 'warn')}</p></div><div class="bg-acts">${btn('Aperçu du contrat', 'ctprev', { i: 'eye' })}</div></div>
  ${aw && aw.monthly !== c.monthly ? ban('warn', `Le projet reprend la mensualité de l'offre initiale (${eur(c.monthly)}), pas le prix négocié (${eur(aw.monthly)}).`) : ''}
  <div class="bg-kpis">${kpi('Début', DT.fr(c.start))}${kpi('Fin de la période ferme', DT.fr(end), c.termM + ' mois')}${kpi('Date limite de dénonciation', DT.fr(dl), 'préavis ' + c.noticeM + ' mois', 'w')}${kpi('Alerte calendrier', c.alert ? DT.fr(c.alert) : 'aucune', '', c.alert ? 'o' : 'k')}</div>
  <div class="bg-g2"><div>
  ${D('term', `<div class="bg-form bg-fgrid">${fld('Mensualité HT (€)', `<input type="text" inputmode="decimal" data-c="ctmonthly" value="${esc(c.monthly)}" ${lock ? 'disabled' : ''}>`)}${fld('Frais d\'accès HT (€)', `<input type="text" inputmode="decimal" data-c="ctfas" value="${esc(c.fas)}" ${lock ? 'disabled' : ''}>`)}<p>Engagement ferme : <b>${c.termM} mois</b> à compter du ${DT.fr(c.start)}.</p></div>`)}
  ${D('renew', fld('Reconduction tacite par périodes de', `<select data-c="ctset" data-x="renewM" ${lock ? 'disabled' : ''}>${opt([[0, 'Pas de reconduction'], [1, '1 mois'], [12, '12 mois'], [24, '24 mois'], [36, '36 mois']], c.renewM)}</select>`))}
  ${D('notice', fld('Préavis (mois)', `<select data-c="ctset" data-x="noticeM" ${lock ? 'disabled' : ''}>${opt([1, 2, 3, 4, 6, 9, 12].map(n => [n, n + ' mois']), c.noticeM)}</select>`))}
  ${D('index', `<div class="bg-form bg-fgrid">${fld('Indexation', `<select data-c="ctset" data-x="indexType" ${lock ? 'disabled' : ''}>${opt(['Syntec', 'Prix fixe', 'Aucune'], c.index.type)}</select>`)}${c.index.type === 'Syntec' ? fld('Plafond annuel (%)', `<input type="text" inputmode="decimal" data-c="ctset" data-x="indexCap" value="${esc(c.index.cap == null ? '' : c.index.cap)}" placeholder="aucun" ${lock ? 'disabled' : ''}>`) : ''}</div>`)}
  ${D('sla', `<div class="bg-form bg-fgrid">${fld('Disponibilité mensuelle (%)', `<input type="text" inputmode="decimal" data-c="ctset" data-x="avail" value="${esc(c.sla.avail)}" ${lock ? 'disabled' : ''}>`)}${fld('GTR', `<select data-c="ctset" data-x="gtr" ${lock ? 'disabled' : ''}>${opt([['4h-24x7', '4 h, 24×7'], ['4h-ho', '4 h, heures ouvrées'], ['8h-ho', '8 h, heures ouvrées'], ['J+1', 'J+1 ouvré']], c.sla.gtr)}</select>`)}</div>
    <h4>Crédits de service (en % de la redevance mensuelle)</h4><table class="bg-t bg-cred"><thead><tr><th>Si la disponibilité est inférieure à (%)</th><th>Crédit (%)</th><th></th></tr></thead><tbody>${cr.map((x, k) => `<tr><td><input type="text" inputmode="decimal" data-k="cr|${k}a" value="${esc(V.fv('cr', k + 'a', x[0]))}" ${lock ? 'disabled' : ''} aria-label="Seuil ${k + 1}"></td><td><input type="text" inputmode="decimal" data-k="cr|${k}b" value="${esc(V.fv('cr', k + 'b', x[1]))}" ${lock ? 'disabled' : ''} aria-label="Crédit ${k + 1}"></td><td>${btn('', 'crdel', { x: k, i: 'trash', title: 'Retirer le palier', dis: lock })}</td></tr>`).join('')}</tbody></table>
    <div class="bg-row">${btn('Ajouter un palier', 'cradd', { i: 'plus', dis: lock })}${btn('Enregistrer les paliers', 'crsave', { pri: 1, dis: lock })}</div>`)}
  ${D('liab', fld('Plafond (mois de redevance)', `<select data-c="ctset" data-x="liabM" ${lock ? 'disabled' : ''}>${opt([1, 3, 6, 12, 24].map(n => [n, n + ' mois']), c.liabM)}</select>`, `soit ${eur(r2(c.liabM * c.monthly))} HT`))}
  ${D('rev', `<label class="bg-chkl"><input type="checkbox" data-c="ctrev" data-x="on" ${c.rev.on ? 'checked' : ''} ${lock ? 'disabled' : ''}> Clause de réversibilité</label>${c.rev.on || V.ui.q.revOpen ? `<div class="bg-form bg-fgrid">${fld('Durée de l\'assistance (mois)', `<input type="number" min="1" max="12" data-k="rev|months" value="${esc(V.fv('rev', 'months', c.rev.months || ''))}" ${lock ? 'disabled' : ''}>`)}<label class="bg-chkl"><input type="checkbox" data-k="rev|assist" ${V.fv('rev', 'assist', c.rev.assist) ? 'checked' : ''} ${lock ? 'disabled' : ''}> Maintien du service et assistance pendant la transition</label><label class="bg-chkl"><input type="checkbox" data-k="rev|formats" ${V.fv('rev', 'formats', c.rev.formats) ? 'checked' : ''} ${lock ? 'disabled' : ''}> Restitution des configurations et données dans un format exploitable</label><div class="bg-row">${btn('Enregistrer la réversibilité', 'revsave', { dis: lock })}</div></div>` : ''}`)}
  ${D('dpa', `<label class="bg-chkl"><input type="checkbox" data-c="ctbool" data-x="dpa" ${c.dpa ? 'checked' : ''} ${lock ? 'disabled' : ''}> Annexe de sous-traitance des données personnelles (article 28 du RGPD)</label>`)}
  ${D('exit', `<label class="bg-chkl"><input type="checkbox" data-c="ctbool" data-x="exit" ${c.exit ? 'checked' : ''} ${lock ? 'disabled' : ''}> Résiliation sans frais si les engagements de service ne sont pas tenus 3 mois sur 12 consécutifs</label>`)}
  ${D('pen', `<p>Délai de paiement : <select data-c="ctset" data-x="pay" ${lock ? 'disabled' : ''} aria-label="Délai de paiement">${opt([[30, '30 jours'], [45, '45 jours fin de mois'], [60, '60 jours']], c.pay)}</select> · juridiction : ${esc(c.juris)}</p>`)}
  </div><div class="bg-side">
  ${card('Points d\'attention', iss.length ? `<ul class="bg-chk">${iss.map(x => `<li class="${x.sev === 'ko' ? 'err' : 'warn'}">${ic(x.sev === 'ko' ? 'err' : 'warn')}<span>${esc(x.t)}</span></li>`).join('')}</ul>` : ban('ok', 'Aucun point bloquant.'))}
  ${card('Alerte de dénonciation', `<p class="bg-muted">Programme un rappel <b>avant</b> la date limite (${DT.fr(dl)}) pour avoir le temps de comparer et de renégocier.</p><div class="bg-form">${fld('Date du rappel', `<input type="date" data-k="alert|date" value="${esc(V.fv('alert', 'date', c.alert || ''))}" ${lock ? 'disabled' : ''}>`)}<div class="bg-row">${btn('Programmer', 'ctalert', { dis: lock, i: 'cal' })}</div></div>`)}
  ${card('Signature', lock ? ban('done', `Signé le ${DT.fr(c.signed)}.`) : `<p class="bg-muted">Signer engage Aurora pour ${c.termM} mois. Vérifie le prix, les clauses et l'alerte.</p><div class="bg-row">${btn('Signer le contrat', 'ctsign', { pri: 1, i: 'pen' })}</div>`)}
  </div></div>`;
};

// ===================================================================== niveaux de service
PAGES.sla = (V, tab) => {
  const t = tab || 'month'; const body = { month: slaMonth, chain: slaChain, ola: slaOla, calc: slaCalcV }[t] || slaMonth;
  return `<div class="bg-h1"><div><h1>Niveaux de service</h1><p class="bg-sub">SLA fournisseurs, SLA internes et OLA · relevé mensuel de l'hébergement de la billetterie (Nuvalia)</p></div></div>
  ${tabs([['sla/month', 'Relevé et crédit', V.L.sla.events.filter(e => !e.cls).length || ''], ['sla/chain', 'Chaîne de service'], ['sla/ola', 'Accords internes (OLA)'], ['sla/calc', 'Calculateur de disponibilité']], 'sla/' + t)}${body(V)}`;
};
function slaMonth(V) {
  const L = V.L, S = L.sla; const c = B.slaCalc(S); const dl = B.claimDeadline(S); const lock = !!S.claim; const k = 'claim';
  return `<div class="bg-g2"><div>
  ${card(`Contrat Nuvalia : engagement et paliers`, `<dl class="bg-dl"><dt>Engagement</dt><dd>Disponibilité mensuelle ≥ ${num(S.contract.target, 1)} %, mesurée 24×7</dd><dt>Exclusions</dt><dd>Maintenances planifiées notifiées au moins ${S.contract.noticeH} h à l'avance ; causes imputables au client ; force majeure</dd><dt>Redevance mensuelle</dt><dd>${eur(S.contract.fee)} HT</dd><dt>Crédits</dt><dd>${S.contract.tiers.map(([t, p]) => `${p} % si &lt; ${num(t, 1)} %`).join(' · ')}</dd><dt>Réclamation</dt><dd>Par ticket, dans les ${S.contract.claimDays} jours suivant la fin du mois, soit avant le ${DT.fr(dl)}</dd></dl>`)}
  </div><div class="bg-side">
  ${card('Calcul du mois', `<dl class="bg-dl"><dt>Minutes du mois</dt><dd>${c.days} j × 1 440 = ${num(c.total)}</dd><dt>Indisponibilité tolérée à ${num(S.contract.target, 1)} %</dt><dd>${num(c.budget, 1)} min</dd><dt>Indisponibilité comptée</dt><dd>${num(c.counted)} min</dd><dt>Disponibilité mesurée</dt><dd><b>${c.unclassified ? '—' : pct(c.avail, 3)}</b></dd><dt>Palier atteint</dt><dd>${c.unclassified ? 'à calculer' : c.pct ? c.pct + ' % de crédit' : 'aucun crédit'}</dd></dl>
    <div class="bg-gauge"><i style="width:${Math.min(100, c.counted / Math.max(1, c.budget) * 100)}%" class="${c.counted > c.budget ? 'ko' : ''}"></i></div><small class="bg-dim">Budget d'erreur consommé : ${num(c.counted / Math.max(1, c.budget) * 100, 0)} %</small>`)}
  ${card('Demande de crédit de service', lock ? ban('done', `Envoyée le ${DT.fr(S.claim.d)} : ${eur(S.claim.amount)} HT.`) : `<div class="bg-form">${fld('Montant réclamé HT (€)', `<input type="text" inputmode="decimal" data-k="${k}|amount" value="${esc(V.fv(k, 'amount', ''))}">`, 'À calculer toi-même à partir du palier atteint.')}${fld('Référence', `<input type="text" data-k="${k}|ref" value="${esc(V.fv(k, 'ref', 'Contrat NUVA-2023-07, annexe 2'))}">`)}<div class="bg-row">${btn('Envoyer la réclamation', 'slaclaim', { pri: 1, i: 'send' })}</div></div>`)}
  </div></div>
  ${card(`Événements de ${DT.monthLabel(S.month)}`, `<div class="bg-tw"><table class="bg-t"><thead><tr><th>Date</th><th>Durée</th><th>Nature déclarée</th><th>Description</th><th>Classement</th></tr></thead><tbody>${S.events.map(e => `<tr><td>${DT.fr(e.date)} ${esc(e.time)}</td><td>${e.dur} min</td><td>${esc(e.kind)}${e.notice != null ? `<small class="bg-dim">notifiée ${e.notice} h avant</small>` : ''}</td><td><small>${esc(e.desc)}</small></td><td><select data-c="slacls" data-x="${e.id}" ${lock ? 'disabled' : ''} aria-label="Classement ${e.id}">${opt(Object.entries(B.SLA_CLS), e.cls, '— À qualifier —')}</select></td></tr>`).join('')}</tbody></table></div>`)}`;
}
function slaChain(V) {
  const L = V.L, S = L.sla; const comp = B.composite(B.CHAIN.map(x => x[1])); const k = 'int';
  return `<div class="bg-g2">${card('Composants en série de la billetterie en ligne', `<table class="bg-t"><thead><tr><th>Composant</th><th class="r">Disponibilité garantie</th><th class="r">Indisponibilité tolérée par mois (30 j)</th></tr></thead><tbody>${B.CHAIN.map(([n, a]) => `<tr><td>${esc(n)}</td><td class="r">${num(a, 2)} %</td><td class="r">${num(B.availMinutes(a, 30), 1)} min</td></tr>`).join('')}</tbody><tfoot><tr><td>Chaîne complète (produit des disponibilités)</td><td class="r"><b>${num(comp, 2)} %</b></td><td class="r">${num(B.availMinutes(comp, 30), 1)} min</td></tr></tfoot></table>
    <p class="bg-muted">En série, les indisponibilités s'additionnent : la chaîne est toujours moins disponible que son maillon le plus faible. En parallèle (redondance), deux éléments à 99 % donnent ${num(B.parallel(99), 2)} %… si leurs pannes sont indépendantes.</p>`)}
  ${card('SLA interne de la billetterie', `${S.internal ? ban(S.internal.target <= comp ? 'ok' : 'ko', `Objectif actuel : <b>${num(S.internal.target, 2)} %</b> ${S.internal.target <= comp ? '(tenable avec les engagements fournisseurs)' : '(supérieur à ce que garantissent les fournisseurs : promesse intenable)'}.`) : ''}<p>Antoine Renaud (billetterie) demande « du 99,9 % comme l'hébergeur ». Quel engagement peux-tu réellement prendre ?</p><div class="bg-form">${fld('Objectif de disponibilité mensuelle (%)', `<input type="text" inputmode="decimal" data-k="${k}|t" value="${esc(V.fv(k, 't', S.internal ? S.internal.target : ''))}">`)}<div class="bg-row">${btn('Fixer l\'objectif', 'slaint', { pri: 1 })}</div></div>`)}</div>`;
}
function slaOla(V) {
  const S = V.L.sla; const k = 'ola';
  return `<div class="bg-g2">${card('Nouvel accord de niveau opérationnel', `<p class="bg-muted">Un OLA engage une équipe <b>interne</b> envers une autre, pour que le SLA promis aux métiers soit tenable. Exemple : la GTR de l'opérateur ne démarre qu'à l'ouverture du ticket chez lui.</p><div class="bg-form">
    ${fld('Intitulé', `<input type="text" data-k="${k}|name" value="${esc(V.fv(k, 'name', ''))}" placeholder="Ex. Escalade d'une coupure de lien vers l'opérateur">`)}
    ${fld('Équipe engagée', `<select data-k="${k}|team">${opt(B.OLA_TEAMS, V.fv(k, 'team', ''), '—')}</select>`)}
    ${fld('Délai maximal (minutes)', `<input type="number" min="1" data-k="${k}|delay" value="${esc(V.fv(k, 'delay', ''))}">`)}
    ${fld('Plage', `<select data-k="${k}|hours">${opt([['24x7', '24×7'], ['HO', 'Heures ouvrées']], V.fv(k, 'hours', ''), '—')}</select>`)}
    <div class="bg-row">${btn('Créer l\'OLA', 'olaadd', { pri: 1, i: 'plus' })}</div></div>`)}
  ${card('Accords en vigueur', S.olas.length ? `<table class="bg-t"><thead><tr><th>Accord</th><th>Équipe</th><th class="r">Délai</th><th>Plage</th><th></th></tr></thead><tbody>${S.olas.map(o => `<tr><td>${esc(o.name)}</td><td>${esc(o.team)}</td><td class="r">${o.delay} min</td><td>${o.hours === '24x7' ? '24×7' : 'Heures ouvrées'}</td><td>${btn('', 'oladel', { x: o.id, i: 'trash', title: 'Supprimer ' + o.name })}</td></tr>`).join('')}</tbody></table>` : '<p class="bg-muted">Aucun OLA défini.</p>')}</div>`;
}
function slaCalcV(V) {
  const k = 'nines'; const t = parseNum(V.fv(k, 't', '99,9')); const per = V.fv(k, 'p', '30'); const days = per === 'y' ? 365 : +per; const ok = t > 0 && t < 100;
  const min = ok ? B.availMinutes(t, days) : 0; const h = Math.floor(min / 60), m = Math.floor(min % 60), s = Math.round((min - Math.floor(min)) * 60);
  return `<div class="bg-g2">${card('Calculateur', `<div class="bg-form">${fld('Disponibilité (%)', `<input type="text" inputmode="decimal" data-k="${k}|t" data-rr value="${esc(V.fv(k, 't', '99,9'))}">`)}${fld('Période', `<select data-k="${k}|p">${opt([['28', 'Mois de 28 jours'], ['30', 'Mois de 30 jours'], ['31', 'Mois de 31 jours'], ['y', 'Année de 365 jours']], per)}</select>`)}</div>
    ${ok ? `<p class="bg-calc">${num(days)} j × 1 440 min × (1 − ${num(t, 3)} %) = <b class="bg-big">${num(min, 2)} min</b><br>soit ${h} h ${String(m).padStart(2, '0')} min ${String(s).padStart(2, '0')} s d'indisponibilité tolérée</p>` : ban('warn', 'Disponibilité invalide.')}`)}
  ${card('Repères', `<table class="bg-t"><thead><tr><th>Disponibilité</th><th class="r">Par mois de 30 j</th><th class="r">Par an</th></tr></thead><tbody>${[99, 99.5, 99.9, 99.95, 99.99].map(a => `<tr><td>${num(a, 2)} %</td><td class="r">${num(B.availMinutes(a, 30), 1)} min</td><td class="r">${num(B.availMinutes(a, 365) / 60, 2)} h</td></tr>`).join('')}</tbody></table>`)}</div>`;
}

// ===================================================================== reprévision
PAGES.var = (V, tab) => {
  const L = V.L; const t = tab || 'inbox'; const T = B.varTotals(L); const body = { inbox: varInbox, lines: varLinesV, options: varOptions, note: varNote }[t] || varInbox;
  return `<div class="bg-h1"><div><h1>Revue budgétaire de mi-année</h1><p class="bg-sub">Réel à fin ${esc(DT.monthLabel(L.var.month))} · atterrissage 2027 · ${pill(L.var.note.state, L.var.note.state === 'Soumise' ? 'done' : 'warn')}</p></div></div>
  <div class="bg-kpis">${kpi('OPEX budget', eur(T.OPEX.budget), '', 'a')}${kpi('OPEX atterrissage', eur(T.OPEX.after), `écart ${T.OPEX.after - T.OPEX.budget > 0 ? '+' : ''}${eur(r2(T.OPEX.after - T.OPEX.budget))}`, T.OPEX.after > T.OPEX.budget ? 'k' : 'o')}${kpi('CAPEX budget', eur(T.CAPEX.budget), '', 'b')}${kpi('CAPEX atterrissage', eur(T.CAPEX.after), `écart ${T.CAPEX.after - T.CAPEX.budget > 0 ? '+' : ''}${eur(r2(T.CAPEX.after - T.CAPEX.budget))}`, T.CAPEX.after > T.CAPEX.budget ? 'k' : 'o')}</div>
  ${tabs([['var/inbox', 'Informations reçues', L.var.events.filter(e => !e.done).length || ''], ['var/lines', 'Atterrissage par ligne'], ['var/options', 'Options d\'économie'], ['var/note', 'Note à la direction']], 'var/' + t)}${body(V)}`;
};
function varInbox(V) {
  const L = V.L; const lock = L.var.note.state === 'Soumise';
  const lines = L.budget.lines.map(l => [l.id, `${l.id} · ${l.label}`]).concat([['HB', 'Hors budget (dépense non prévue)']]);
  return `<p class="bg-muted">Chaque information doit être traduite en <b>écart sur l'année</b> : montant en plus (positif) ou en moins (négatif) par rapport au budget de la ligne, sur l'exercice 2027 complet.</p>
  <div class="bg-inbox">${L.var.events.map(e => { const k = 'vev.' + e.id; const ln = V.fv(k, 'line', e.done ? e.done.line : '');
    return `<article class="${e.done ? 'done' : ''}"><header><time>${DT.fr(e.date)}</time><b>${esc(e.t)}</b><small>${esc(e.from)}</small></header><p>${esc(e.d)}</p>
    ${e.done ? `<div class="bg-row">${pill(`${e.done.line === 'HB' ? 'Hors budget ' + e.done.nature : e.done.line} · ${e.done.amount > 0 ? '+' : ''}${eur(e.done.amount)}`, 'ok')}${lock ? '' : btn('Modifier', 'vevundo', { x: e.id })}</div>` :
    `<div class="bg-form bg-fgrid">${fld('Ligne', `<select data-k="${k}|line">${opt(lines, ln, '—')}</select>`)}${ln === 'HB' ? fld('Nature', `<select data-k="${k}|nature">${opt(['OPEX', 'CAPEX'], V.fv(k, 'nature', ''), '—')}</select>`) : ''}${fld('Écart sur l\'année (€ HT)', `<input type="text" inputmode="decimal" data-k="${k}|amount" value="${esc(V.fv(k, 'amount', ''))}" placeholder="ex. -1200 ou 850,50">`)}<div class="bg-row">${btn('Intégrer à la reprévision', 'vevok', { x: e.id, pri: 1, dis: lock })}</div></div>`}</article>`; }).join('')}</div>`;
}
function varLinesV(V) {
  const L = V.L; const ls = B.varLines(L).filter(x => x.budget || x.ev || x.opt); const lock = L.var.note.state === 'Soumise';
  return `<div class="bg-tw"><table class="bg-t"><thead><tr><th>Ligne</th><th>Nature</th><th class="r">Budget</th><th class="r">Écarts connus</th><th class="r">Atterrissage avant mesures</th><th class="r">Mesures</th><th class="r">Atterrissage final</th><th>Explication de l'écart</th></tr></thead><tbody>
  ${ls.map(x => `<tr class="${Math.abs(x.gap) >= 1000 ? 'bg-rwarn' : ''}"><td><b>${esc(x.id)}</b> ${esc(x.label)}${x.prot ? ' ' + ic('lock', 'xs') : ''}</td><td>${esc(x.nature)}</td><td class="r">${money(x.budget)}</td><td class="r">${x.ev ? signed(x.ev) : '—'}</td><td class="r">${money(x.before)}</td><td class="r">${x.opt ? signed(x.opt) : '—'}</td><td class="r"><b>${money(x.after)}</b></td>
    <td>${Math.abs(x.gap) >= 1000 || x.comment ? `<input type="text" data-k="vc|${x.id}" value="${esc(V.fv('vc', x.id, x.comment))}" placeholder="Pourquoi cet écart ?" ${lock ? 'disabled' : ''} aria-label="Explication ${esc(x.id)}">${lock ? '' : btn('', 'vcsave', { x: x.id, i: 'ok', title: 'Enregistrer l\'explication' })}` : ''}</td></tr>`).join('')}
  </tbody></table></div><p class="bg-muted">Règle de la DAF : tout écart d'au moins 1 000 € sur une ligne doit être expliqué en une phrase.</p>`;
}
function varOptions(V) {
  const L = V.L; const T = B.varTotals(L); const lock = L.var.note.state === 'Soumise';
  return `<div class="bg-kpis">${kpi('Écart OPEX à couvrir', eur(T.OPEX.gap), `marge après mesures : ${eur(T.OPEX.margin)}`, T.OPEX.margin < 0 ? 'k' : 'o')}${kpi('Écart CAPEX à couvrir', eur(T.CAPEX.gap), `marge après mesures : ${eur(T.CAPEX.margin)}`, T.CAPEX.margin < 0 ? 'k' : 'o')}</div>
  <div class="bg-opts">${B.VAR_OPTIONS.map(([id, t, line, dO, dC, risk, sec, prot, , grp, brk, why]) => { const on = L.var.chosen.includes(id);
    return `<article class="${on ? 'on' : ''}"><label class="bg-chkl"><input type="checkbox" data-c="varopt" data-x="${id}" ${on ? 'checked' : ''} ${lock ? 'disabled' : ''}> <b>${id} · ${esc(t)}</b></label>
    <p class="bg-dim">Ligne ${esc(line)} · ${dO ? `OPEX ${dO > 0 ? '+' : ''}${eur(dO)}` : ''}${dO && dC ? ' · ' : ''}${dC ? `CAPEX ${dC > 0 ? '+' : ''}${eur(dC)}` : ''} · risque ${esc(risk.toLowerCase())}${grp ? ' · exclusive des autres options « hôtes »' : ''}</p><p>${esc(why.split(' : ')[0] === 'Impossible' ? 'Économie annoncée par le service achats.' : why)}</p></article>`; }).join('')}</div>`;
}
function varNote(V) {
  const L = V.L, n = L.var.note; const lock = n.state === 'Soumise'; const k = 'vnote'; const alts = V.fv(k, 'alts', n.alts); const reco = V.fv(k, 'reco', n.reco); const msg = V.fv(k, 'msg', n.msg); const to = V.fv(k, 'to', n.to);
  const msgs = [['calm', B.MSG.calm], ['ask', B.MSG.ask], ['truth', B.truthText(L)]];
  return `${lock ? ban('ok', `Note soumise le ${DT.fr(n.at)}.`) : ''}<div class="bg-g2"><div>
  ${card('Options présentées', `<p class="bg-muted">Une note d'arbitrage expose les voies possibles, leurs coûts et leurs risques, puis recommande.</p>${B.ALT.map(([id, t]) => `<label class="bg-chkl"><input type="checkbox" data-k="${k}|alts" data-arr data-init='${esc(JSON.stringify(n.alts))}' value="${id}" ${alts.includes(id) ? 'checked' : ''} ${lock ? 'disabled' : ''}> ${esc(t)}</label>`).join('')}
    ${fld('Recommandation', `<select data-k="${k}|reco" ${lock ? 'disabled' : ''}>${opt(B.ALT, reco, '—')}</select>`)}`)}
  ${card('Message de synthèse', msgs.map(([id, t]) => `<label class="bg-radio bg-msg"><input type="radio" name="bg-msg" data-k="${k}|msg" value="${id}" ${msg === id ? 'checked' : ''} ${lock ? 'disabled' : ''}> <span>${esc(t)}</span></label>`).join(''))}
  ${card('Destinataires', ['DAF', 'DG', 'Comité de direction'].map(d => `<label class="bg-chkl"><input type="checkbox" data-k="${k}|to" data-arr data-init='${esc(JSON.stringify(n.to))}' value="${d}" ${to.includes(d) ? 'checked' : ''} ${lock ? 'disabled' : ''}> ${d === 'DAF' ? 'Claire Dubois (DAF)' : d === 'DG' ? 'Gérard Blanc (DG)' : d}</label>`).join('') + `<div class="bg-row">${btn('Enregistrer', 'vnotesave', { dis: lock })}${btn('Soumettre la note', 'vnotesubmit', { pri: 1, i: 'send', dis: lock })}</div>`)}
  </div>${card('Aperçu', `<article class="bg-paper"><h3>Note à l'attention de la direction</h3><p><b>Objet :</b> revue budgétaire de mi-année, informatique</p><p>${esc(msg ? (msgs.find(m => m[0] === msg) || [])[1] : 'Choisis un message de synthèse.')}</p><p><b>Voies étudiées :</b> ${alts.length ? alts.map(a => esc(B.ALT.find(x => x[0] === a)[1])).join(' ; ') : '—'}</p><p><b>Recommandation :</b> ${reco ? esc(B.ALT.find(x => x[0] === reco)[1]) : '—'}</p><p><b>Mesures retenues :</b> ${L.var.chosen.length ? L.var.chosen.map(id => esc(B.VAR_OPTIONS.find(o => o[0] === id)[1])).join(' ; ') : 'aucune'}</p></article>`)}</div>`;
}

// ===================================================================== fournisseurs
PAGES.vendors = (V, id) => {
  const L = V.L; const m = B.vendorSpend(L);
  if (id) { const v = B.VENDORS[id]; if (!v) return ban('ko', 'Fournisseur inconnu.'); const s = m[id] || { budget: 0, lines: [], renew: [], share: 0 };
    return `<div class="bg-h1"><div><h1>${esc(v.name)}</h1><p class="bg-sub">${esc(v.role)}${v.since ? ` · fournisseur depuis ${v.since}` : ' · candidat'}</p></div></div>
    <div class="bg-kpis">${kpi('Budget 2027 HT', eur(s.budget))}${kpi('Part du budget IT', pct(s.share, 1))}${kpi('Engagements suivis', String(s.renew.length))}</div>
    ${card('Lignes budgétaires', s.lines.length ? `<ul class="bg-ul">${s.lines.map(x => `<li>${lk(esc(x + ' · ' + Q.line(L, x).label), 'budget/' + x)}</li>`).join('')}</ul>` : '<p class="bg-muted">Aucune.</p>')}
    ${card('Engagements', s.renew.length ? `<ul class="bg-ul">${s.renew.map(x => `<li>${lk(esc(Q.renew(L, x).label), 'renew/' + x)}</li>`).join('')}</ul>` : '<p class="bg-muted">Aucun.</p>')}`; }
  const rows = Object.entries(B.VENDORS).map(([k, v]) => [k, v, m[k] || { budget: 0, lines: [], renew: [], share: 0 }]).sort((a, b) => b[2].budget - a[2].budget);
  return `<div class="bg-h1"><div><h1>Fournisseurs</h1><p class="bg-sub">Concentration des dépenses et dépendances</p></div></div>
  <div class="bg-tw"><table class="bg-t"><thead><tr><th>Fournisseur</th><th>Rôle</th><th class="r">Budget 2027 HT</th><th>Part</th><th class="r">Engagements</th></tr></thead><tbody>${rows.map(([k, v, s]) => `<tr class="bg-rowlk" data-go="vendors/${k}"><td><b>${esc(v.name)}</b></td><td>${esc(v.role)}</td><td class="r">${money(s.budget)}</td><td class="bg-spark"><i style="width:${Math.round(s.share * 100)}%" class="${s.share > 0.25 ? 'ko' : ''}"></i><small>${pct(s.share, 1)}</small></td><td class="r">${s.renew.length}</td></tr>`).join('')}</tbody></table></div>
  <p class="bg-muted">Un fournisseur qui pèse plus d'un quart du budget est une dépendance : prépare sa réversibilité et une alternative.</p>`;
};

// ===================================================================== référentiel et journal
PAGES.ref = () => `<div class="bg-h1"><div><h1>Référentiel</h1><p class="bg-sub">Règles comptables, fiscales, contractuelles et techniques utilisées par l'outil (France, 2026)</p></div></div>
  <div class="bg-g2">${card('Plan de comptes utilisé', `<table class="bg-t"><thead><tr><th>Compte</th><th>Intitulé</th><th>Nature</th></tr></thead><tbody>${B.ACCT_LIST.map(a => `<tr><td>${a}</td><td>${esc(B.ACCOUNTS[a].t)}</td><td>${B.ACCOUNTS[a].nat}</td></tr>`).join('')}</tbody></table>`)}
  ${card('Amortissement', `<ul class="bg-ul"><li>Linéaire : annuité = base HT ÷ durée, prorata temporis la première année à partir de la <b>date de mise en service</b> (base 30/360).</li><li>Dégressif fiscal (biens corporels neufs, 3 ans et plus) : taux linéaire × coefficient (1,25 pour 3-4 ans, 1,75 pour 5-6 ans, 2,25 au-delà), prorata en mois entiers depuis le mois d'acquisition ; bascule en linéaire quand celui-ci devient supérieur.</li><li>Biens de moins de 500 € HT : charges (tolérance administrative).</li><li>Valeur nette comptable = base − amortissements cumulés.</li></ul>`)}
  ${card('Contrats entre professionnels', `<ul class="bg-ul"><li>Reconduction tacite : aucune obligation légale d'information du client professionnel ; le calendrier de préavis est ta responsabilité.</li><li>Clause pénale (art. 1231-5 du Code civil) : modérable par le juge.</li><li>Rupture brutale d'une relation commerciale établie (art. L442-1 du Code de commerce) : préavis écrit raisonnable.</li><li>Délais de paiement (art. L441-10 du Code de commerce) : 60 jours date de facture ou 45 jours fin de mois au maximum ; indemnité forfaitaire de 40 € en cas de retard.</li><li>Facturation électronique : réception obligatoire pour toutes les entreprises depuis le 1er septembre 2026 ; émission obligatoire pour les grandes entreprises et ETI à cette date, pour les PME et micro-entreprises au 1er septembre 2027.</li><li>Règlement (UE) 2023/2854 (Data Act) : droits de changement de fournisseur cloud depuis le 12 septembre 2025 ; frais de changement supprimés à partir du 12 janvier 2027.</li></ul>`)}
  ${card('Disponibilité', `<ul class="bg-ul"><li>Indisponibilité tolérée = durée de la période × (1 − objectif).</li><li>99,9 % sur 30 jours : 43,2 minutes ; sur 31 jours : 44,64 minutes ; sur un an : 8 h 45 min 36 s.</li><li>Composants en série : produit des disponibilités. En parallèle : 1 − produit des indisponibilités.</li><li>GTI : délai garanti d'<b>intervention</b> ; GTR : délai garanti de <b>rétablissement</b>.</li></ul>`)}</div>`;
PAGES.journal = (V) => `<div class="bg-h1"><div><h1>Journal</h1><p class="bg-sub">Toutes les actions enregistrées dans l'outil</p></div></div>${V.L.log.length ? `<ol class="bg-log">${V.L.log.slice().reverse().map(x => `<li><time>${DT.fr(x.d)}</time><span>${esc(x.msg)}</span></li>`).join('')}</ol>` : '<p class="bg-muted">Journal vide.</p>'}`;

// ===================================================================== modales
function modalHTML(V) {
  const m = V.ui.modal; const L = V.L; let t = '', body = '';
  if (m.kind === 'den') { const r = Q.renew(L, m.id); const via = V.fv('den.' + m.id, 'via', ''); t = 'Aperçu de la lettre de dénonciation';
    body = `<article class="bg-paper"><p>Aurora Sport, Direction des systèmes d'information<br>${esc(B.vname(r.vendor))}, service clients</p><p><b>Objet : dénonciation du contrat « ${esc(r.label)} »</b>${via ? `<br><small>Envoi : ${esc(via)}</small>` : ''}</p><p>Madame, Monsieur,</p><p>Conformément aux conditions du contrat qui nous lie depuis le ${DT.fr(r.start)}, nous vous notifions par la présente notre décision de ne pas le reconduire à son échéance du ${DT.fr(r.end)}. Le préavis contractuel de ${r.noticeM} mois est respecté.</p><p>Nous vous remercions de nous confirmer la date de fin de service et les modalités de restitution du matériel le cas échéant.</p><p>Veuillez agréer, Madame, Monsieur, nos salutations distinguées.</p></article>`; }
  if (m.kind === 'ct') { const c = L.contract; t = 'Aperçu du contrat';
    body = `<article class="bg-paper"><h3>Contrat de services ${esc(c.ref)}</h3><p>Entre ${esc(B.vname(c.vendor))} (le Prestataire) et Aurora Sport (le Client).</p><p><b>Article 1. Objet.</b> ${esc(c.object)}.</p><p><b>Article 2. Durée.</b> ${c.termM} mois fermes à compter du ${DT.fr(c.start)}. ${c.renewM ? `Reconduction tacite par périodes de ${c.renewM} mois, sauf dénonciation par lettre recommandée avec accusé de réception au moins ${c.noticeM} mois avant l'échéance.` : 'Pas de reconduction tacite.'}</p><p><b>Article 3. Prix.</b> ${eur(c.monthly)} HT par mois ; frais d'accès ${eur(c.fas)} HT. ${c.index.type === 'Syntec' ? `Révision annuelle selon l'indice Syntec${c.index.cap ? `, plafonnée à ${num(c.index.cap, 1)} % par an` : ''}.` : c.index.type === 'Prix fixe' ? 'Prix ferme pendant toute la durée.' : ''} Paiement à ${c.pay} jours.</p><p><b>Article 4. Niveaux de service.</b> Disponibilité mensuelle ${num(c.sla.avail, 2)} %, GTR ${esc({ '4h-24x7': '4 h 24×7', '4h-ho': '4 h en heures ouvrées', '8h-ho': '8 h en heures ouvrées', 'J+1': 'J+1 ouvré' }[c.sla.gtr])}. ${c.sla.credits.length ? 'Crédits : ' + c.sla.credits.map(([a, b]) => `${num(b)} % si disponibilité &lt; ${num(a, 2)} %`).join(', ') + '.' : 'Aucun crédit de service.'}</p><p><b>Article 5. Responsabilité.</b> Plafonnée à ${c.liabM} mois de redevance.</p><p><b>Article 6. Réversibilité.</b> ${c.rev.on ? `Assistance de ${c.rev.months} mois${c.rev.assist ? ', maintien du service pendant la transition' : ''}${c.rev.formats ? ', restitution des configurations dans un format exploitable' : ''}.` : 'Non prévue.'}</p><p><b>Article 7. Données personnelles.</b> ${c.dpa ? 'Annexe de sous-traitance conforme à l\'article 28 du RGPD.' : 'Non traité.'}</p><p><b>Article 8. Résiliation.</b> ${c.exit ? 'Résiliation sans frais par le Client si les engagements de service ne sont pas tenus trois mois sur douze consécutifs.' : 'Résiliation anticipée : paiement des mensualités restant à courir.'}</p><p><b>Article 9. Juridiction.</b> ${esc(c.juris)}.</p></article>`; }
  if (m.kind === 'csv') { t = 'Export CSV du budget'; body = `<p class="bg-muted">Copie ce contenu dans un tableur (séparateur point-virgule).</p><textarea class="bg-csv" rows="12" readonly aria-label="Contenu CSV">${esc(['N°;Libellé;Fournisseur;Catégorie;Quantité;Prix unitaire;Base;Montant HT;Nature;Compte'].concat(L.budget.lines.map(l => [l.id, l.label, B.vname(l.vendor), l.cat, l.qty, String(l.unit).replace('.', ','), l.basis, String(B.lineHT(l)).replace('.', ','), l.nature, l.acct].join(';'))).join('\n'))}</textarea>`; }
  return `<div class="bg-mbg" data-a="mclose"></div><div class="bg-modal" role="dialog" aria-modal="true" aria-label="${esc(t)}"><header><h2>${esc(t)}</h2>${btn('', 'mclose', { i: 'x', title: 'Fermer' })}</header><div class="bg-mb">${body}</div><footer>${btn('Fermer', 'mclose', { pri: 1 })}</footer></div>`;
}

// ===================================================================== actions (clic)
const pick = (V, key, fields) => { const o = V.ui.f[key] || {}; const r = {}; fields.forEach(f => { if (o[f] !== undefined) r[f] = o[f]; }); return r; };
const ACT = {
  burger: (V) => { const narrow = V.root.classList.contains('narrow'); V.ui.nav = V.ui.nav == null ? narrow : !V.ui.nav; V.paint(); },
  gsclose: (V) => { V.ui.gq = ''; },
  acct: (V) => { V.ui.acct = !V.ui.acct; V.paint(); },
  mclose: (V) => { V.ui.modal = null; V.paint(); },
  csv: (V) => { V.ui.modal = { kind: 'csv' }; V.paint(); },
  // budget
  blsave: (V, id) => { const p = pick(V, 'bl.' + id, ['qty', 'unit', 'basis', 'attach', 'note']); if (!Object.keys(p).length) { V.toast('Aucune modification.'); return; } if (V.act('bl.set', { id, patch: p }, 'Ligne enregistrée.')) { V.clear('bl.' + id); V.paint(); } },
  bltoht: (V, id) => { if (V.act('bl.toHT', { id }, 'Montant converti en hors taxes.')) { V.clear('bl.' + id); V.paint(); } },
  blsubmit: (V) => V.act('bl.submit', {}, r => `Budget soumis à Claire Dubois : OPEX ${eur(r.submitted.opex)}, CAPEX ${eur(r.submitted.capex)}.`),
  blreopen: (V) => V.act('bl.reopen', {}, 'Budget repassé en brouillon.'),
  // immobilisations
  asprep: (V, key) => { const a = B.ACQ.find(x => x.key === key); V.ui.f.asnew = { label: a.label, acct: a.acct, src: a.line, ordered: a.ordered }; V.go('assets/new'); },
  asadd: (V) => { const f = V.ui.f.asnew || {}; const r = V.act('asset.add', { label: f.label, acct: f.acct || '2183', qty: f.qty || 1, base: f.base, start: f.start, years: f.years, mode: f.mode || 'lin', src: f.src, ordered: f.ordered }, a => `Immobilisation ${a.id} créée.`); if (r) { V.clear('asnew'); V.go('assets/' + r.id); } },
  asdel: (V, id) => { if (V.act('asset.remove', { id }, 'Immobilisation supprimée.')) V.go('assets'); },
  asout: (V, id) => { const f = V.ui.f['asout.' + id] || {}; const r = V.act('asset.out', { id, date: f.date, reason: f.reason }); if (r) { V.toast(`Sortie enregistrée, VNC ${eur(r.vnc)}.`, 'ok'); V.clear('asout.' + id); V.paint(); } },
  assend: (V) => V.act('asset.send', { year: 2027 }, r => `Plan transmis : dotations 2027 = ${eur(r.total)}.`),
  // TCO
  tcorate: (V) => { const f = V.ui.f.tco || {}; if (f.rate !== undefined) V.act('tco.params', { rate: f.rate }, 'Taux d\'actualisation appliqué.'); },
  tcoadd: (V, sc) => { const f = V.ui.f['tconew.' + sc] || {}; const r = V.act('tco.item.add', { sc, item: { label: f.label, cat: f.cat || 'Temps humain', kind: f.kind || 'rec', amount: f.amount, year: f.year, from: f.from, to: f.to } }, 'Poste ajouté.'); if (r) { V.clear('tconew.' + sc); V.paint(); } },
  tcoitedit: (V, x) => { V.ui.q['tco.edit'] = x; V.paint(); },
  tcoitcancel: (V) => { V.ui.q['tco.edit'] = null; V.paint(); },
  tcoitsave: (V, x) => { const [sc, id] = x.split(':'); const p = pick(V, `tcoed.${sc}.${id}`, ['label', 'cat', 'kind', 'amount', 'year', 'from', 'to']); if (V.act('tco.item.set', { sc, id, patch: p }, 'Poste modifié.')) { V.ui.q['tco.edit'] = null; V.clear(`tcoed.${sc}.${id}`); V.paint(); } },
  tcoitdel: (V, x) => { const [sc, id] = x.split(':'); V.act('tco.item.remove', { sc, id }, 'Poste retiré.'); },
  tcoenergy: (V) => { const f = V.ui.f.energy || {}; const kw = parseNum(f.kw || '1,25'), pue = parseNum(f.pue || '1,6'), pr = parseNum(f.price || '0,20'); const sc = f.sc || 'A'; V.act('tco.item.add', { sc, item: { label: 'Énergie de la salle serveurs', cat: 'Énergie', kind: 'rec', amount: B.energy(kw, pue, pr), from: V.L.tco.y0, to: V.L.tco.y0 + V.L.tco.horizon - 1 } }, `Poste énergie ajouté au scénario ${sc}.`); },
  tcorecosave: (V) => { const f = V.ui.f.reco || {}; V.act('tco.reco', { reco: f.reco, risks: f.risks, note: f.note }, 'Recommandation enregistrée.'); },
  tcopresent: (V) => { const f = V.ui.f.reco || {}; if (Object.keys(f).length && !V.act('tco.reco', { reco: f.reco, risks: f.risks, note: f.note })) return; if (V.act('tco.present', {}, 'Étude présentée au CODIR.')) { V.clear('reco'); V.paint(); } },
  // renouvellements
  denprev: (V, id) => { V.ui.modal = { kind: 'den', id }; V.paint(); },
  denounce: (V, id) => { const f = V.ui.f['den.' + id] || {}; V.act('renew.denounce', { id, via: f.via }, 'Dénonciation envoyée.'); },
  m365plan: (V, id) => { const r = Q.renew(V.L, id); const f = V.ui.f['m365.' + id] || {}; V.act('renew.m365', { id, qty: f.qty != null ? f.qty : r.qty, term: f.term || 'P1Y' }, 'Renouvellement planifié.'); },
  m365now: (V, id) => V.act('renew.m365.reduceNow', { id }),
  certorder: (V, id) => { const f = V.ui.f['cert.' + id] || {}; V.act('renew.cert', { id, mode: f.mode, days: f.days != null ? f.days : 365 }, 'Certificat commandé.'); },
  renewm: (V, x) => { const [id, m] = x.split(':'); V.act('renew.renew', { id, months: m }, 'Renouvellement enregistré.'); },
  eosdecide: (V, id) => { const f = V.ui.f['eos.' + id] || {}; V.act('renew.decide', { id, decision: f.decision, note: f.note }, 'Décision enregistrée.'); },
  // consultation
  rfppub: (V) => V.act('rfp.publish', {}, 'Consultation publiée.'),
  rfpok: (V, id) => V.act('rfp.conform', { id, ok: true }, 'Offre déclarée conforme.'),
  rfpko: (V, id) => { const f = V.ui.f['conf.' + id] || {}; V.act('rfp.conform', { id, ok: false, why: f.why }, 'Offre écartée.'); },
  rfpanalyze: (V) => V.act('rfp.analyze', {}, 'Grille d\'analyse validée.'),
  negoask: (V, x) => { const [id, ask] = x.split(':'); const r = V.act('rfp.nego', { id, ask }); if (r) V.toast(esc(r.t), r.ok ? 'ok' : 'info'); },
  rfpaward: (V) => { const f = V.ui.f.award || {}; V.act('rfp.award', { id: f.id }, 'Consultation attribuée.'); },
  rfpletters: (V) => V.act('rfp.letters', {}, n => `${n} lettre(s) envoyée(s).`),
  // contrat
  ctprev: (V) => { V.ui.modal = { kind: 'ct' }; V.paint(); },
  cradd: (V) => { V.ui.q.credits = readCredits(V).concat([['', '']]); V.paint(); },
  crdel: (V, k) => { const c = readCredits(V); c.splice(+k, 1); V.ui.q.credits = c; V.clear('cr'); V.paint(); },
  crsave: (V) => { const c = readCredits(V).filter(x => String(x[0]).trim() !== '' && String(x[1]).trim() !== ''); if (V.act('ct.set', { field: 'credits', value: c }, 'Paliers de crédits enregistrés.')) { V.ui.q.credits = null; V.clear('cr'); V.paint(); } },
  revsave: (V) => { const c = V.L.contract; const f = V.ui.f.rev || {}; if (V.act('ct.set', { field: 'rev', value: { on: true, months: parseNum(f.months != null ? f.months : c.rev.months), assist: f.assist != null ? !!f.assist : c.rev.assist, formats: f.formats != null ? !!f.formats : c.rev.formats } }, 'Clause de réversibilité enregistrée.')) { V.clear('rev'); V.ui.q.revOpen = false; V.paint(); } },
  ctalert: (V) => { const f = V.ui.f.alert || {}; V.act('ct.alert', { date: f.date }, 'Alerte programmée.'); },
  ctsign: (V) => V.act('ct.sign', {}, 'Contrat signé.'),
  // niveaux de service
  slaclaim: (V) => { const f = V.ui.f.claim || {}; V.act('sla.claim', { amount: f.amount, ref: f.ref != null ? f.ref : 'Contrat NUVA-2023-07, annexe 2' }, 'Réclamation envoyée à Nuvalia.'); },
  slaint: (V) => { const f = V.ui.f.int || {}; V.act('sla.internal', { target: f.t }, 'Objectif interne enregistré.'); },
  olaadd: (V) => { const f = V.ui.f.ola || {}; if (V.act('sla.ola', { name: f.name, team: f.team, delay: f.delay, hours: f.hours }, 'OLA créé.')) { V.clear('ola'); V.paint(); } },
  oladel: (V, id) => V.act('sla.ola.remove', { id }, 'OLA supprimé.'),
  // reprévision
  vevok: (V, id) => { const f = V.ui.f['vev.' + id] || {}; if (V.act('var.event', { id, line: f.line, nature: f.nature, amount: f.amount }, 'Écart intégré à la reprévision.')) { V.clear('vev.' + id); V.paint(); } },
  vevundo: (V, id) => { const e = Q.vev(V.L, id); V.ui.f['vev.' + id] = { line: e.done.line, nature: e.done.nature, amount: String(e.done.amount).replace('.', ',') }; V.act('var.event.undo', { id }); },
  vcsave: (V, line) => { const t = V.fv('vc', line, ''); V.act('var.comment', { line, text: t }, 'Explication enregistrée.'); },
  vnotesave: (V) => { const f = V.ui.f.vnote || {}; V.act('var.note', { patch: f }, 'Note enregistrée.'); },
  vnotesubmit: (V) => { const f = V.ui.f.vnote || {}; if (Object.keys(f).length && !V.act('var.note', { patch: f })) return; if (V.act('var.submit', {}, 'Note soumise à la direction.')) { V.clear('vnote'); V.paint(); } },
};
function readCredits(V) { const cur = V.ui.q.credits || []; return cur.map((x, k) => [V.fv('cr', k + 'a', x[0]), V.fv('cr', k + 'b', x[1])]); }

// ===================================================================== actions (changement de valeur immédiat)
const CH = {
  bsort: (V, x, el) => { V.ui.sort.budget = el.value; V.paint(); },
  blnat: (V, id, el) => V.act('bl.set', { id, patch: { nature: el.value } }, `${id} : nature ${el.value || 'effacée'}.`),
  blacct: (V, id, el) => V.act('bl.set', { id, patch: { acct: el.value } }, `${id} : compte ${el.value || 'effacé'}.`),
  tcoh: (V, x, el) => V.act('tco.params', { horizon: el.value }, `Horizon de ${el.value} ans.`),
  domauto: (V, id, el) => V.act('renew.auto', { id, on: el.checked }, el.checked ? 'Renouvellement automatique activé.' : 'Renouvellement automatique désactivé.'),
  rfpreq: (V, id, el) => V.act('rfp.req', { id, must: el.checked }),
  rfpw: (V, id, el) => V.act('rfp.weight', { id, w: el.value }),
  ctset: (V, field, el) => V.act('ct.set', { field, value: el.value }, 'Clause mise à jour.'),
  ctmonthly: (V, x, el) => V.act('ct.set', { field: 'monthly', value: el.value }, 'Mensualité mise à jour.'),
  ctfas: (V, x, el) => V.act('ct.set', { field: 'fas', value: el.value }, 'Frais d\'accès mis à jour.'),
  ctbool: (V, field, el) => V.act('ct.set', { field, value: el.checked }, 'Clause mise à jour.'),
  ctrev: (V, x, el) => { if (el.checked) { V.ui.q.revOpen = true; V.paint(); } else V.act('ct.set', { field: 'rev', value: { on: false, months: 0, assist: false, formats: false } }, 'Réversibilité retirée.'); },
  slacls: (V, id, el) => V.act('sla.classify', { id, cls: el.value }),
  varopt: (V, id, el) => V.act('var.option', { id, on: el.checked }, el.checked ? `Option ${id} retenue.` : `Option ${id} retirée.`),
};
})(typeof window !== 'undefined' ? window : globalThis);

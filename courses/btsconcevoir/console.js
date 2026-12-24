/* Uptime · Concevoir une solution (BTS SIO SISR) — console « Atelier de conception » : cadre, composants, montage.
   Le cadre vient de la console de btsprojet (elle-même tirée de `project`), copiée puis adaptée. Les pages sont dans
   console-pages.js et console-outils.js, l'éditeur de schéma dans console-schema.js. Toute modification passe par X.act, puis ctx.changed(). */
(function (G) {
'use strict';
const X = G.BCC; const { esc, norm, num, long } = X.util;

// ===================================================================== icônes et petits composants
const P = d => `<path d="${d}"/>`;
const IC = {
  home: P('M3 11 12 4l9 7') + P('M5 10v10h14V10'), doc: P('M6 3h8l4 4v14H6z') + P('M14 3v4h4M9 12h6M9 16h6'), search: '<circle cx="11" cy="11" r="6"/>' + P('m20 20-4.5-4.5'),
  sheet: P('M5 4h14v16H5z') + P('M8 9h8M8 13h8M8 17h4'), tree: P('M4 5h9M8 12h11M8 19h11') + P('M4 5v14h4M4 12h4'), gantt: P('M4 5h8M8 10h9M12 15h8M4 20h16'), team: '<circle cx="9" cy="8" r="3"/>' + P('M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6') + P('M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6'),
  risk: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), board: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/>', back: P('M4 6h16M4 12h16M4 18h9') + P('m16 17 2 2 4-4'),
  chart: P('M4 4v16h16') + P('m7 15 4-5 3 3 5-7'), coin: '<circle cx="12" cy="12" r="9"/>' + P('M15 8.5a4 4 0 1 0 0 7M7 11h6M7 13.5h5'), mail: '<rect x="3" y="5" width="18" height="14" rx="2"/>' + P('m4 7 8 6 8-6'), check: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'),
  folder: P('M3 6h7l2 2h9v11H3z'), pen: P('M4 20h4L19 9l-4-4L4 16z'), clock: '<circle cx="12" cy="12" r="9"/>' + P('M12 7v5l3 2'), gear: '<circle cx="12" cy="12" r="3"/>' + P('M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1'), book: P('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z') + P('M4 19V5'),
  menu: P('M4 6h16M4 12h16M4 18h16'), x: P('M6 6l12 12M18 6 6 18'), plus: P('M12 5v14M5 12h14'), trash: P('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'), up: P('m6 15 6-6 6 6'), down: P('m6 9 6 6 6-6'), right: P('m9 6 6 6-6 6'), info: '<circle cx="12" cy="12" r="9"/>' + P('M12 11v6M12 7.5h.01'), err: '<circle cx="12" cy="12" r="9"/>' + P('m9 9 6 6M15 9l-6 6'),
  flag: P('M5 21V4h11l-2 4 2 4H5'), bulb: P('M9 18h6M10 21h4') + P('M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z'), lock: '<rect x="5" y="11" width="14" height="9" rx="2"/>' + P('M8 11V8a4 4 0 0 1 8 0v3'), send: P('M3 11 21 3l-8 18-2-8z'), play: P('M7 5v14l11-7z'), eye: P('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z') + '<circle cx="12" cy="12" r="3"/>',
};
const ic = (n, c = '') => `<svg class="bc-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const btn = (t, a, o = {}) => `<button type="button" class="bc-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" data-a="${a}" ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.on != null ? `aria-pressed="${!!o.on}"` : ''}>${o.i ? ic(o.i) : ''}<span>${t}</span></button>`;
const ibtn = (i, a, x, title, o = {}) => `<button type="button" class="bc-ib ${o.cls || ''}" data-a="${a}" data-x="${esc(x)}" title="${esc(title)}" aria-label="${esc(title)}" ${o.dis ? 'disabled' : ''}>${ic(i)}</button>`;
const pill = (t, k = '') => `<span class="bc-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="bc-ban ${k}" role="${k === 'ko' ? 'alert' : 'status'}">${ic(k === 'ok' ? 'check' : k === 'ko' ? 'err' : k === 'warn' ? 'risk' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="bc-card ${o.cls || ''}">${t ? `<header><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="bc-cb">${body}</div></section>`;
const kpi = (label, val, sub, k = '') => `<div class="bc-kpi ${k}"><small>${label}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const sel = (opts, cur, attrs, empty) => `<select ${attrs}>${empty != null ? `<option value="">${esc(empty)}</option>` : ''}${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(cur == null ? '' : cur) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
const fld = (l, h, o = {}) => `<label class="bc-f ${o.cls || ''}"><span>${l}</span>${h}${o.help ? `<em>${o.help}</em>` : ''}</label>`;

const head = (t, sub, right = '') => `<div class="bc-hd"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right ? `<div class="bc-tools">${right}</div>` : ''}</div>`;
const empty = (t, s) => `<div class="bc-empty">${ic('info')}<b>${t}</b><span>${s}</span></div>`;
const pl = (n, w) => `${num(n)} ${w}${Math.abs(n) > 1 ? 's' : ''}`;
const LOGO = '<svg class="bc-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="7" fill="currentColor" opacity=".2"/><path d="M8 10h8M12 16h10M8 22h6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

// ===================================================================== pages du dossier : [route, titre, première mission où elle sert, icône, relectures]
const NAV = X.NAV = [
  ['home', 'Vue d\'ensemble', 1, 'home'],
  ['#', 'Comprendre', 1], ['docs', 'Documents', 1, 'doc', ['docs']], ['exigences', 'Exigences', 1, 'check', { 1: ['ask'], 2: ['req', 'law'] }], ['impact', 'Impact', 3, 'risk', { 3: ['comp', 'act', 'risk', 'step', 'copy'] }], ['evolution', 'Évolution', 8, 'flag', { 8: ['evo'] }],
  ['#', 'Choisir', 4], ['scenarios', 'Scénarios', 4, 'coin', { 4: ['conf', 'tco', 'out'] }], ['choix', 'Choix et contrat', 5, 'sheet', { 5: ['grid', 'sens', 'pick', 'ct', 'resp', 'arg'] }],
  ['#', 'Concevoir', 6], ['schema', 'Schéma réseau', 6, 'tree', { 6: ['sch'], 8: ['sch'] }], ['continuite', 'Continuité', 7, 'clock', { 7: ['back', 'logs', 'deg'] }], ['specs', 'Spécifications', 8, 'pen', { 8: ['spec'] }], ['tests', 'Plan de tests', 8, 'search', { 8: ['test'] }], ['trace', 'Traçabilité', 8, 'back'], ['synthese', 'Synthèse', 8, 'mail', { 8: ['syn'] }],
  ['#', 'Garder', 1], ['dossier', 'Dossier complet', 2, 'folder'], ['traces', 'Traces (portfolio)', 1, 'team'], ['aide', 'Lexique', 1, 'book'],
];
const TITLES = X.TITLES = Object.fromEntries(NAV.filter(n => n[0] !== '#').map(n => [n[0], n[1]]));
const unlocked = (L, k) => { const m = NAV.find(n => n[0] === k); return !!m && L.n >= m[2]; };
// pastille : combien de points restent à revoir, dans une page dont c'est l'étape
const badge = (L, k) => { const m = NAV.find(n => n[0] === k); const w = Array.isArray(m[4]) ? m[4] : (m[4] || {})[L.n] || []; const n = k === 'traces' ? (X.traceOk(L, L.n) ? 0 : 1) : w.reduce((a, r) => a + X.IS[r](L).length, 0); return n ? `<em class="bc-nb" aria-label="${n} à traiter">${n}</em>` : ''; };
const crumb = (p, sub) => p === 'docs' ? (X.DOCS[sub] || { t: sub }).t : ((X.SUBS[p] || []).find(s => s[0] === sub) || ['', sub])[1];

const PAGES = X.PAGES = {}, CHG = X.CHG = {}, LIVE = X.LIVE = {}, ACT = X.ACT = {};
X.SUBS = {};
const mountSchema = (V, slot, sub) => {
  if (!V.ed) V.ed = X.schemaEditor(slot, X.schemaOptions(V, sub)); else { slot.appendChild(V.ed.el); if (sub && V.ed.ui.tab !== sub) V.ed.tab(sub); else V.ed.draw(); }
};

// ===================================================================== montage
X.mount = (el, ctx) => {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { toasts: [], nav: null, adv: {}, gq: '', open: {}, f: {} }; let down = false, pend = false, alive = true;
  const root = document.createElement('div'); root.className = 'bc-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  const emit = () => ctx.setUrl && ctx.setUrl(ctx.url ? ctx.url(L.ui.route) : L.ui.route);
  V.go = r => { L.ui.route = r; ui.gq = ''; V.paint(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.bc-main'); if (m) m.scrollTop = 0; };
  // exécute une opération ; renvoie undefined si elle est refusée, et affiche le motif
  V.act = (op, a, okMsg, quiet) => { let r; try { r = X.act(L, op, a); } catch (e) { if (!e.use) console.error(e); V.toast(esc(e.message), 'ko'); V.paint(); return undefined; } if (okMsg) V.toast(okMsg, 'ok'); ctx.changed && ctx.changed(); if (!quiet) V.paint(); return r === undefined ? true : r; };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts = ui.toasts.slice(-2).concat(t); toasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); if (alive) toasts(); }, k === 'ko' ? 8000 : 3600); };
  V.badges = () => root.querySelectorAll('.bc-ni').forEach(b => { const o = b.querySelector('.bc-nb'); if (o) o.remove(); b.insertAdjacentHTML('beforeend', badge(L, b.dataset.go)); });
  V.F = k => (ui.f[k] = ui.f[k] || {});
  function toasts() { const t = root.querySelector('.bc-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="bc-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'check' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  function navHTML() {
    const cur = L.ui.route.split('/')[0];
    return `<div class="bc-pj"><small>Dossier</small><b>Académie Aurora</b><span>Ouverture le 10 janvier 2028</span></div>` + NAV.filter(n => L.n >= n[2]).map(([k, t, , i]) => k === '#' ? `<p>${esc(t)}</p>` : `<button type="button" class="bc-ni ${cur === k ? 'on' : ''}" data-go="${k}" ${cur === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${esc(t)}</span>${badge(L, k)}</button>`).join('') + (L.n < 8 ? '<div class="bc-later">D\'autres pages s\'ouvriront au fil du dossier.</div>' : '');
  }
  function results() {
    const q = norm(ui.gq); if (q.length < 2) return ''; const out = [];
    X.reqs(L).forEach(([id, t]) => { if (norm(id + ' ' + t).includes(q)) out.push(['Exigence', `${id} · ${t}`, 'exigences']); });
    if (L.n >= 6) L.sch.nodes.forEach(n => { if (norm(n.name).includes(q)) out.push([X.S.T(n).n, n.name, 'schema/dessin']); });
    X.docsOf(L).forEach(d => { if (norm(d.t + ' ' + X.who(d.from)).includes(q)) out.push(['Document', d.t, 'docs/' + d.id]); });
    X.LEX.forEach(([t]) => { if (norm(t).includes(q)) out.push(['Lexique', t, 'aide']); });
    return `<div class="bc-res" role="listbox">${out.slice(0, 7).map(([k, t, go]) => `<button type="button" role="option" aria-selected="false" data-go="${esc(go)}"><small>${k}</small>${esc(t)}</button>`).join('') || '<p>Aucun résultat.</p>'}</div>`;
  }
  // espace insécable avant « : ; ? ! » et après « « », pour ne pas laisser un signe seul en début de ligne
  const glue = () => { const it = document.createTreeWalker(root, 4); let t; while ((t = it.nextNode())) { if (t.parentNode.tagName !== 'TEXTAREA' && / [:;?!»]|« /.test(t.data)) t.data = t.data.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0'); } };
  function draw() {
    if (!alive) return; const held = V.ed && V.ed.el.parentNode; // l'éditeur de schéma garde son état d'un affichage à l'autre
    if (held) held.removeChild(V.ed.el); const ae = document.activeElement; let fs = null, s0 = null, s1 = null;
    if (ae && root.contains(ae)) { const k = ['c', 'a', 'go'].find(z => ae.dataset[z]); fs = ae.id ? '#' + ae.id : k ? `[data-${k}="${ae.dataset[k]}"]${ae.dataset.x ? `[data-x="${ae.dataset.x}"]` : ''}` : null; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection de texte */ } }
    const old = [...root.querySelectorAll('[data-sc]')].map(n => [n.dataset.sc, n.scrollLeft, n.scrollTop]);
    const w = root.clientWidth || 1200; const nar = w < 880; root.classList.toggle('nar', nar); root.classList.toggle('tiny', w < 560);
    const nav = ui.nav == null ? !nar : ui.nav; const [p, sub] = L.ui.route.split('/'); const f = PAGES[p] && unlocked(L, p) ? PAGES[p] : PAGES.home;
    let page; try { page = f(V, sub); } catch (e) { console.error(e); page = ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)); }
    root.innerHTML = `<header class="bc-top"><button type="button" class="bc-ib bc-burger" data-a="burger" aria-label="Afficher ou masquer le menu" aria-expanded="${nav}">${ic('menu')}</button><button type="button" class="bc-brand" data-go="home">${LOGO}<b>Conception</b><span>Aurora</span></button>
      <div class="bc-gs">${ic('search')}<input id="bc-gs" type="search" data-gs value="${esc(ui.gq)}" placeholder="Rechercher" aria-label="Rechercher dans le dossier" autocomplete="off"><div class="bc-gsr">${results()}</div></div>
      <span class="bc-date" title="Date du dossier">${ic('clock')}<span>${esc(long(L.day))}</span></span><span class="bc-me"><i class="bc-av">Toi</i></span></header>
      <div class="bc-body ${nav ? '' : 'nonav'}"><nav class="bc-nav" aria-label="Pages du dossier" data-sc="nav">${navHTML()}</nav>${nar && nav ? '<div class="bc-scrim" data-a="burger"></div>' : ''}<main class="bc-main" data-sc="main"><div class="bc-pg pg-${p}"><nav class="bc-crumb" aria-label="Fil d'Ariane"><button type="button" data-go="home">Académie Aurora</button>${ic('right')}${sub ? `<button type="button" data-go="${p}">${esc(TITLES[p] || '')}</button>${ic('right')}<b>${esc(crumb(p, sub))}</b>` : `<b>${esc(TITLES[p] || '')}</b>`}</nav>${page}</div></main></div><div class="bc-toasts" aria-live="polite"></div>`;
    const slot = root.querySelector('[data-schema]'); if (slot) mountSchema(V, slot, sub);
    glue(); if (ui.focus) { fs = ui.focus; ui.focus = null; s0 = null; }
    toasts(); old.forEach(([k, x, y]) => { const n = root.querySelector(`[data-sc="${k}"]`); if (n) { n.scrollLeft = x; n.scrollTop = y; } });
    if (fs) { const n = root.querySelector(fs); if (n) { n.focus({ preventScroll: true }); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
  }
  // Un champ validé redessine la page. On attend la fin du clic, ou le passage au champ suivant avec Tab, pour ne pas
  // retirer un bouton sous le doigt ni perdre le curseur.
  let wait = 0; V.paint = () => { if (down) { pend = true; return; } if (!wait) wait = setTimeout(() => { wait = 0; if (down) pend = true; else draw(); }, 0); };
  const onDown = () => { down = true; }, onUp = () => setTimeout(() => { down = false; if (pend) { pend = false; draw(); } }, 0);
  root.addEventListener('pointerdown', onDown); document.addEventListener('pointerup', onUp); document.addEventListener('pointercancel', onUp);
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'), g = e.target.closest('[data-go]');
    if (a && root.contains(a) && !a.disabled) { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a); return; } }
    if (g && root.contains(g)) { e.preventDefault(); if (root.classList.contains('nar')) ui.nav = false; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.gs != null) { ui.gq = t.value; const r = root.querySelector('.bc-gsr'); if (r) r.innerHTML = results(); return; }
    if (t.dataset.f) { const [k, f] = t.dataset.f.split('|'); V.F(k)[f] = t.type === 'checkbox' ? t.checked : t.value; }
    if (t.dataset.live) { const f = LIVE[t.dataset.live]; if (f) f(V, t.dataset.x, t); }
  });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.f && (t.tagName === 'SELECT' || t.type === 'radio' || t.type === 'checkbox')) { V.paint(); return; } if (t.dataset.c) { const f = CHG[t.dataset.c]; if (f) f(V, t.dataset.x, t); } });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.gq) { ui.gq = ''; draw(); } else if (ui.nav && root.classList.contains('nar')) { ui.nav = false; draw(); } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.gs != null) { const b = root.querySelector('.bc-gsr [data-go]'); if (b) b.click(); }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.dataset.c) { e.preventDefault(); e.target.blur(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && !e.target.type) { e.preventDefault(); if (e.target.dataset.a) ACT[e.target.dataset.a](V, e.target.dataset.x, e.target); else if (e.target.dataset.go) V.go(e.target.dataset.go); }
  });
  let ro = null; try { ro = new ResizeObserver(() => { if ((root.clientWidth < 880) !== root.classList.contains('nar') || (root.clientWidth < 560) !== root.classList.contains('tiny')) draw(); }); ro.observe(root); } catch (e) { /* navigateur ancien */ }
  draw(); emit();
  return { go: r => { L.ui.route = r; draw(); emit(); }, destroy() { alive = false; if (V.ed) V.ed.destroy(); document.removeEventListener('pointerup', onUp); document.removeEventListener('pointercancel', onUp); if (ro) ro.disconnect(); } };
};
X.ui = { P, IC, ic, btn, ibtn, pill, ban, card, kpi, sel, fld, head, empty, pl };
})(typeof window !== 'undefined' ? window : globalThis);

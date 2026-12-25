/* Uptime · Mesurer et traiter le risque — console « Contrepoids » (outil fictif de gestion du risque, sans marque réelle).
   Cadre repris de la console « Atelier Risques » du cours `risk` (barre, navigation, composants), puis transformé autour d'un geste :
   prendre une ligne dans une pièce, la garder « en main », la poser sur une décision. Les pièces restent ouvertes à droite.
   Toute mutation passe par CQ.act ; tout ce qui s'affiche est recalculé par G.CRQ. Classes préfixées .cq- (course.css). */
(function (G) {
'use strict';
const CQ = G.CRQ; const { esc, eur, num, DT, clamp } = CQ.util;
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
Object.assign(IC, {
  scale: P('M12 4v16M7 20h10') + P('M4 8h16') + P('m4 8-2.5 6h5zM20 8l-2.5 6h5z'), hand: P('M8 12V6a1.6 1.6 0 0 1 3.2 0v5M11.2 11V4.6a1.6 1.6 0 0 1 3.2 0V11M14.4 11V6.4a1.6 1.6 0 0 1 3.2 0V14c0 4-2.4 7-6 7-3 0-4.300-1.500-5.800-4.200L3.700 13a1.500 1.500 0 0 1 2.600-1.500L8 14'),
  pin: P('M9 3h6l-1 7 3 3H7l3-3z') + P('M12 13v8'), play: P('M7 4v16l13-8z'), box: P('m12 3 9 5v8l-9 5-9-5V8z') + P('m3 8 9 5 9-5M12 13v8'), tree: '<circle cx="12" cy="5" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>' + P('M12 7v4M6 16v-3h12v3'),
  siren: P('M6 19v-6a6 6 0 0 1 12 0v6') + P('M4 19h16M12 3v2M4 6l1.500 1.500M20 6l-1.500 1.500'), gauge: P('M4 18a9 9 0 1 1 16 0') + P('m12 14 4-5'), chip: '<rect x="7" y="7" width="10" height="10" rx="1.500"/>' + P('M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4'), undo: P('M4 9h10a5 5 0 0 1 0 10H8') + P('m8 5-4 4 4 4'),
  chart: P('M4 20V4') + P('M4 20h16') + P('M8 16v-4M12 16V8M16 16v-6'), folder: P('M3 6h6l2 2h10v11H3z'),
});
const ic = (n, c = '') => `<svg class="cq-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = '<svg class="cq-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity=".16"/><path d="M16 7v18M11 25h10M7 12l18-3" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><circle cx="7" cy="17" r="3.500" fill="none" stroke="currentColor" stroke-width="2"/><rect x="22" y="11.500" width="6" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

// ===================================================================== navigation
const TITLES = { home: 'Le dossier', risques: 'Chiffrage des risques', plan: 'Plan de traitement', rejeu: 'Rejeu de dix ans', audit: 'Mesures de sécurité', schema: 'Schéma de menaces', arbre: 'Arbre d\'attaque', lot: 'Réception du lot 4', regle: 'Règle des fournisseurs', crise: 'Cellule de crise', nomen: 'Nomenclatures logicielles', suivi: 'Indicateurs de risque', rapport: 'Synthèse et envois', pieces: 'Pièces du dossier', journal: 'Journal', etsi: 'Et si on se trompait ?', cadres: 'Cadres de gestion du risque', lexique: 'Lexique anglais-français', registre: 'Registre des risques' };
const ICN = { home: 'home', risques: 'scale', plan: 'check', rejeu: 'chart', audit: 'shield', schema: 'graph', arbre: 'tree', lot: 'box', regle: 'book', crise: 'siren', nomen: 'chip', suivi: 'gauge', rapport: 'send', pieces: 'folder', journal: 'clock', etsi: 'gauge', cadres: 'layers', lexique: 'search', registre: 'list' };
const GROUPS = [['Dossier', ['home']], ['Mesurer', ['risques', 'etsi', 'registre', 'audit', 'suivi']], ['Traiter', ['plan', 'rejeu', 'rapport']], ['Modéliser', ['schema', 'arbre']], ['Fournisseurs', ['lot', 'regle', 'nomen']], ['Agir', ['crise']], ['Références', ['pieces', 'cadres', 'lexique', 'journal']]];
const pagesOf = L => { const p = CQ.sc(L).pages; return p.concat('cadres', 'lexique', CQ.sc(L).risks ? ['etsi', 'registre'] : []); };

// ===================================================================== composants
const btn = (t, a, o = {}) => `<button type="button" class="cq-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.go ? `data-go="${o.go}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const pill = (t, k = '') => `<span class="cq-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="cq-ban ${k}" role="${k === 'ko' ? 'alert' : 'note'}">${ic(k === 'ok' ? 'ok' : k === 'ko' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="cq-card ${o.cls || ''}">${t ? `<header class="cq-ch"><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="cq-cb">${body}</div></section>`;
const kpi = (label, val, sub, k = '') => `<div class="cq-kpi ${k}"><small>${esc(label)}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const fld = (label, inner, hint) => `<label class="cq-f"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const opt = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const sel = (c, x, list, v, empty, label, dis) => `<select data-c="${c}" data-x="${esc(x)}" data-fk="${esc(c + '|' + x)}" aria-label="${esc(label)}" ${dis ? 'disabled' : ''}>${opt(list, v, empty)}</select>`;
const people = (ids, v, empty, c, x, label) => sel(c, x, (ids || Object.keys(CQ.PEOPLE).filter(k => k !== 'me')).map(k => [k, `${CQ.who(k)}, ${low(CQ.role(k))}`]), v, empty, label);
const head = (t, sub, right = '') => `<div class="cq-ph"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="cq-phr">${right}</div></div>`;
const en = t => `<i class="cq-en" lang="en">${esc(t)}</i>`;
const low = s => (/^[A-ZÉÈÀ][a-zéèà]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);

/* Une ligne que l'on peut prendre. */
const line = (V, ref, html, o = {}) => { const L = V.L, on = L.hand === ref, used = CQ.usedBy(L, ref); return `<button type="button" class="cq-line ${on ? 'on' : ''} ${used ? 'used' : ''} ${o.cls || ''}" data-a="take" data-x="${esc(ref)}" aria-pressed="${on}"><span class="cq-line-t">${html}</span><span class="cq-line-k">${on ? `${ic('hand', 'xs')}En main` : used ? `${ic('pin', 'xs')}Posée` : 'Prendre'}</span></button>`; };
/* Un emplacement où l'on pose la ligne tenue en main. */
const slot = (V, key, label) => { const L = V.L, ref = L.pf[key], r = ref && CQ.ref(L, ref);
  if (r) return `<div class="cq-slot full"><button type="button" class="cq-slot-b" data-a="drop" data-x="${esc(key)}" title="${esc(r.t)}" aria-label="${esc(label)} : ${esc(r.t)}. Remplacer par la ligne en main">${ic('pin', 'xs')}<span><small>${esc(r.from)}</small>${esc(cut(r.t, 86))}</span></button><button type="button" class="cq-slot-x" data-a="undrop" data-x="${esc(key)}" aria-label="Retirer la preuve">${ic('x', 'xs')}</button></div>`;
  return `<button type="button" class="cq-slot ${L.hand ? 'ready' : ''}" data-a="drop" data-x="${esc(key)}" aria-label="${esc(label)} : poser la preuve">${ic(L.hand ? 'hand' : 'pin', 'xs')}<span>${L.hand ? 'Poser ici' : esc(label)}</span></button>`; };

// ===================================================================== montage
CQ.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { nav: null, dock: null, toasts: [], modal: null, f: {}, doc: null, card: null, pick: null, unit: 'U1', q: '', gq: '', wid: null, what: {}, frame: 'rmf', fstep: 0, lq: '', lpt: '', lhide: '', lshow: null };
  const root = document.createElement('div'); root.className = 'cq-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root }; const sc = CQ.sc(L); let down = false, wait = false, lw = 0;
  const emit = () => ctx.setUrl && ctx.setUrl('contrepoids.aurora-sport.fr/#/' + L.ui.route);
  V.go = r => { ui.modal = null; L.ui.route = r; render(); emit(); if (ctx.changed) ctx.changed(); const m = root.querySelector('.cq-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, msg) => { let r; try { r = CQ.act(L, op, a); if (msg) V.toast(msg, 'ok'); if (ctx.changed) ctx.changed(); } catch (e) { if (!e.cq) console.error(e); V.toast(esc(e.message), 'ko'); r = undefined; later(); return false; } later(); return r === undefined ? true : r; };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts = ui.toasts.slice(-2).concat(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'ko' ? 8000 : 3500); };
  V.paint = () => render();
  /* Un champ quitté en cliquant ailleurs déclenche « change » avant le clic : on attend que le pointeur soit relevé pour redessiner. */
  const later = () => { if (down) { wait = true; return; } wait = false; setTimeout(render, 0); };
  const up = () => { down = false; if (wait) { wait = false; setTimeout(render, 0); } };
  function paintToasts() { const t = root.querySelector('.cq-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="cq-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  const badge = k => { const p = CQ.progress(L).filter(x => x.go === k); if (!p.length) return ''; return p.every(x => x.ok) ? `<em class="cq-nb ok" title="Complet">${ic('check', 'xs')}</em>` : `<em class="cq-nb" title="Lignes à compléter">${p.filter(x => !x.ok).length}</em>`; };
  const navHTML = () => { const cur = L.ui.route.split('/')[0]; return `<div class="cq-nstudy"><small>Dossier</small><b>${esc(sc.t)}</b><span>${DT.fr(L.today)}</span></div>` + GROUPS.map(([g, ks]) => { const it = ks.filter(k => pagesOf(L).includes(k)); return it.length ? `<div class="cq-nsec"><p>${esc(g)}</p>${it.map(k => `<button type="button" class="cq-ni ${cur === k ? 'on' : ''}" data-go="${k}" ${cur === k ? 'aria-current="page"' : ''}>${ic(ICN[k])}<span>${esc(TITLES[k])}</span>${badge(k)}</button>`).join('')}</div>` : ''; }).join(''); };
  const topHTML = () => `<header class="cq-top"><button type="button" class="cq-ib cq-burger" data-a="burger" aria-label="Menu">${ic('menu')}</button><button type="button" class="cq-brand" data-go="home">${LOGO}<b>Contrepoids</b><span>Aurora</span></button><span class="cq-sim" title="Outil simulé dans Uptime : données fictives">Simulation</span>
    <div class="cq-gs">${ic('search')}<input type="search" data-u="gq" data-fk="gq" value="${esc(ui.gq)}" placeholder="Chercher dans le dossier" aria-label="Chercher dans le dossier" autocomplete="off">${ui.gq.trim().length > 1 ? `<div class="cq-gsr">${search(V, ui.gq).map(([k, t, a, x]) => `<button type="button" data-a="${a}" data-x="${esc(x)}"><small>${esc(k)}</small><span>${esc(cut(t, 110))}</span></button>`).join('') || '<p>Aucun résultat.</p>'}</div>` : ''}</div>
    <div class="cq-topr"><span class="cq-date">${ic('clock')}<span>${esc(DT.long(L.today))}</span></span><button type="button" class="cq-dockb ${dockOpen() ? 'on' : ''}" data-a="dock" aria-expanded="${dockOpen()}">${ic('folder')}<span>Pièces</span><em>${sc.docs.length}</em></button></div></header>`;
  const width = () => root.clientWidth || 1200;
  const dockOpen = () => (ui.dock == null ? width() >= 1040 && L.ui.route !== 'pieces' && L.ui.route !== 'home' : ui.dock) && L.ui.route !== 'pieces';
  const handHTML = () => { const r = L.hand && CQ.ref(L, L.hand); return r ? `<div class="cq-hand" role="status">${ic('hand')}<div><small>En main · ${esc(r.from)}</small><b>${esc(cut(r.t, 150))}</b></div><button type="button" class="cq-btn ghost" data-a="drophand">Reposer</button></div>` : ''; };
  function render() {
    if (!root.isConnected && root.innerHTML) return;
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae)) { const d = ae.dataset || {}; if (d.fk) { fsel = `[data-fk="${CSS.escape(d.fk)}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } } else if (d.a) fsel = `[data-a="${CSS.escape(d.a)}"]${d.x != null ? `[data-x="${CSS.escape(d.x)}"]` : ''}`; else if (d.go) fsel = `[data-go="${CSS.escape(d.go)}"]`; }
    const keep = ['.cq-main', '.cq-dock-b', '.cq-nav'].map(s => [s, (root.querySelector(s) || {}).scrollTop || 0]);
    const w = width(), narrow = w < 860; lw = w; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 560); root.classList.toggle('mid', w < 1240);
    const navOpen = ui.nav == null ? w >= 1000 : ui.nav, dock = dockOpen();
    let page; const key = L.ui.route.split('/')[0]; try { page = (PAGES[pagesOf(L).includes(key) ? key : 'home'])(V, L.ui.route.split('/')[1]); } catch (e) { console.error(e); page = ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)); }
    root.innerHTML = `${topHTML()}<div class="cq-body ${navOpen ? '' : 'navc'} ${dock ? 'dock' : ''}"><nav class="cq-nav" aria-label="Navigation">${navHTML()}</nav>${narrow && (navOpen || dock) ? '<div class="cq-scrim" data-a="scrim"></div>' : ''}<main class="cq-main"><div class="cq-pg">${page}</div></main>${dock ? `<aside class="cq-dock" aria-label="Pièces du dossier">${dockHTML(V)}</aside>` : ''}</div>${handHTML()}${ui.modal ? modalHTML(ui.modal) : ''}<div class="cq-toasts" aria-live="polite"></div>`;
    paintToasts(); keep.forEach(([s, t]) => { const n = root.querySelector(s); if (n) n.scrollTop = t; });
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus({ preventScroll: true }); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
    if (ui.modal) { const d = root.querySelector('.cq-modal [data-autofocus]'); if (d) d.focus(); }
  }
  root.addEventListener('pointerdown', () => { down = true; }, true); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'), g = e.target.closest('[data-go]');
    if (a && root.contains(a) && !a.disabled) { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a); return; } }
    if (g && root.contains(g)) { e.preventDefault(); if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (t.dataset.u) { ui[t.dataset.u] = t.value; render(); } if (t.dataset.f) ui.f[t.dataset.f] = t.value; if (t.dataset.w) { const [id, k] = t.dataset.w.split('|'); ui.what[id][k] = +t.value; L.ui.what = true; if (ctx.changed) ctx.changed(); render(); } });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.c) { const f = CHG[t.dataset.c]; if (f) f(V, t.dataset.x, t); } else if (t.dataset.f) { ui.f[t.dataset.f] = t.value; } });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.gq) { ui.gq = ''; render(); } else if (ui.modal) { ui.modal = null; render(); } else if (ui.card || ui.pick) { ui.card = null; ui.pick = null; render(); } else if (L.hand) V.act('hand.drop', {}); }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.c && e.target.tagName === 'INPUT') e.target.blur();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.tagName !== 'BUTTON') { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  let ro = null; try { ro = new ResizeObserver(() => { const w = root.clientWidth; const z = x => (x < 560 ? 0 : x < 860 ? 1 : x < 1000 ? 2 : x < 1040 ? 3 : x < 1240 ? 4 : 5); if (w && z(w) !== z(lw)) render(); }); ro.observe(root); } catch (e) { /* navigateur sans ResizeObserver */ }
  render(); emit();
  return { destroy() { if (ro) ro.disconnect(); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }, go(r) { if (r) { L.ui.route = String(r).replace(/^.*#\/?/, '') || 'home'; render(); } } };
};

// ===================================================================== pièces : dock de droite et page complète
function docHTML(V, id, full) {
  const L = V.L, d = CQ.DOCS[id]; const isSrc = !!CQ.sc(L).src;
  return `<article class="cq-doc ${L.src[id] ? 'off' : ''}"><header><div><small>${esc(d.kind)} · ${DT.fr(d.d)}</small><h3>${esc(d.t)}</h3><p>${esc(d.from)}</p></div>${L.src[id] ? pill('Écartée', 'warn') : ''}</header>
    <div class="cq-lines">${d.lines.map((t, i) => line(V, `D:${id}:${i + 1}`, esc(t))).join('')}</div>
    ${isSrc ? `<footer>${fld('Cette pièce est-elle utilisable ?', sel('src', id, Object.entries(CQ.SRCWHY), L.src[id], 'Oui, je la garde', 'Utiliser ou écarter : ' + d.t))}</footer>` : ''}${full ? '' : ''}</article>`;
}
function dockHTML(V) {
  const L = V.L, ds = CQ.sc(L).docs; const cur = ds.includes(V.ui.doc) ? V.ui.doc : ds[0];
  return `<header class="cq-dock-h"><b>Pièces</b><button type="button" class="cq-ib" data-a="dock" aria-label="Fermer les pièces">${ic('x')}</button></header>
    <div class="cq-dock-b"><div class="cq-dtabs" role="tablist">${ds.map(id => `<button type="button" role="tab" aria-selected="${id === cur}" class="${id === cur ? 'on' : ''} ${L.src[id] ? 'off' : ''}" data-a="doc" data-x="${id}">${ic('doc', 'xs')}<span>${esc(CQ.DOCS[id].t)}</span></button>`).join('')}</div>${docHTML(V, cur)}<p class="cq-tipline">Prends une ligne, puis pose-la sur la décision qu'elle prouve. Échap la repose.</p></div>`;
}
const PAGES = {};
PAGES.pieces = V => head('Pièces du dossier', 'Une décision sans pièce est une opinion. Prends une ligne ici : elle reste en main quand tu changes de page.') + `<div class="cq-docs">${CQ.sc(V.L).docs.map(id => docHTML(V, id, true)).join('')}</div>`;

// ===================================================================== accueil du dossier
const WHO = [
  ['gb', 'Fixe la tolérance et l\'enveloppe. Lui seul peut faire une exception à la règle.'], ['ar', 'Répond des entrées, de la vente et des données de la billetterie. Il accepte ces risques, dans la limite fixée.'],
  ['mb', 'Répond du matériel du stade et garde les scellés.'], ['mc', 'Définit les exigences et vérifie qu\'elles tiennent. Elle n\'accepte pas le risque à la place du métier.'],
  ['nb', 'Conseille et contrôle sur les données personnelles. Elle ne corrige pas l\'application elle-même.'], ['kh', 'Dirige l\'informatique, ouvre la cellule de crise et répartit les corrections entre Quentin et Sofiane.'],
];
PAGES.home = V => {
  const L = V.L, sc = CQ.sc(L), p = CQ.progress(L), done = p.filter(x => x.ok).length;
  const first = p.find(x => !x.ok);
  return head(esc(sc.t), 'Contrepoids met en balance ce qu\'un risque coûte et ce qu\'il en coûte de s\'en protéger.', first ? btn('Continuer', '', { go: first.go, pri: true, i: 'right' }) : '')
  + `<div class="cq-two">${card('Où en est le dossier', `<ul class="cq-prog">${p.map(x => `<li class="${x.ok ? 'ok' : ''}"><button type="button" data-go="${x.go}">${ic(x.ok ? 'ok' : 'info')}<span>${esc(x.t)}</span><b>${x.n} / ${x.tot}</b></button><i style="--p:${Math.round(100 * Math.min(1, x.n / (x.tot || 1)))}%"></i></li>`).join('')}</ul><p class="cq-note">Cette liste compte ce qui est rempli. Elle ne dit pas si c'est juste.</p>`, { right: pill(`${done} sur ${p.length}`, done === p.length ? 'ok' : '') })}
    ${card('Comment travailler ici', `<ol class="cq-how"><li>${ic('folder')}<div><b>Ouvre une pièce</b><span>Politique, facture, journal : elles sont à droite, ou dans Pièces du dossier.</span></div></li><li>${ic('hand')}<div><b>Prends une ligne</b><span>Elle s'affiche en bas, « en main ». Tu peux changer de page sans la perdre.</span></div></li><li>${ic('pin')}<div><b>Pose-la sur une décision</b><span>Chaque emplacement en pointillé attend la ligne qui prouve ce que tu affirmes.</span></div></li></ol>`)}</div>`
  + card('Qui peut décider de quoi', `<ul class="cq-who">${WHO.map(([id, t]) => `<li><b>${esc(CQ.who(id))}</b><small>${esc(CQ.role(id))}</small><span>${esc(t)}</span></li>`).join('')}</ul>`);
};

// ===================================================================== chiffrage : AV × EF × ARO, preuves et seuils
const gauge = (v, lim, label) => { const p = lim ? clamp(v / (lim * 1.6) * 100, 0, 100) : 0; return `<div class="cq-gauge ${v > lim ? 'over' : ''}" role="img" aria-label="${esc(label)} : ${eur(v)}, seuil ${eur(lim)}"><i style="width:${p}%"></i><u style="left:${100 / 1.6}%"></u><span>${eur(v)}</span></div>`; };
function riskCard(V, id) {
  const L = V.L, R = CQ.RISKS[id], r = L.risks[id], c = CQ.calc(r), sc = CQ.sc(L);
  if (R.closed) return `<section class="cq-card cq-closed"><div class="cq-cb"><span class="cq-id">${id}</span><b>${esc(R.t)}</b><span>${esc(R.closed)}</span><span>Perte unique ${eur(c.sle)}, perte annuelle ${eur(c.ale)}</span></div></section>`;
  const f = (k, t, enT, unit, ph) => `<div class="cq-fac"><span class="cq-fac-t">${t} ${en(enT)}</span><div class="cq-fac-i"><input type="text" inputmode="decimal" data-c="risk" data-x="${id}|${k}" data-fk="risk|${id}|${k}" value="${r[k] == null ? '' : esc(num(r[k], 4))}" placeholder="${ph}" aria-label="${esc(R.t)} : ${esc(t)}"><em>${unit}</em></div>${slot(V, `risk|${id}|${k}`, 'Source du chiffre')}</div>`;
  return card(`<span class="cq-id">${id}</span>${esc(R.t)}`, `<div class="cq-eq">${f('av', 'Valeur en jeu', 'asset value (AV)', '€', 'ex. 50 000')}<b class="cq-op">×</b>${f('ef', 'Part perdue', 'exposure factor (EF)', '%', 'ex. 15')}<b class="cq-op">×</b>${f('aro', 'Fois par an', 'annualized rate of occurrence (ARO)', '/ an', 'ex. 0,1 ou 1/10')}</div>
    <div class="cq-res"><div class="${c.sle == null ? 'nul' : ''}"><small>Perte unique ${en('single loss expectancy (SLE)')}</small>${c.sle == null ? '<b>—</b>' : gauge(c.sle, sc.lim.sle, 'Perte unique')}</div><div class="${c.ok ? '' : 'nul'}"><small>Perte annuelle attendue ${en('annualized loss expectancy (ALE)')}</small>${c.ok ? gauge(c.ale, sc.lim.ale, 'Perte annuelle attendue') : '<b>—</b>'}</div></div>
    <div class="cq-row2">${fld('Comparé à la politique, ce risque', sel('over', id, [['ale', 'dépasse le seuil de perte annuelle'], ['sle', 'dépasse le seuil de perte unique'], ['none', 'reste sous les deux seuils']], r.over, 'À comparer…', 'Comparaison aux seuils : ' + R.t))}<div class="cq-f"><span>Règle qui le dit</span>${slot(V, `over|${id}`, 'Ligne de la politique')}</div></div>`);
}
PAGES.risques = V => { const L = V.L; const ids = Object.keys(L.risks);
  return head('Chiffrage des risques', 'Valeur en jeu × part perdue = perte unique. Perte unique × fréquence annuelle = perte annuelle attendue. Chaque chiffre porte sa source.', btn('Et si on se trompait ?', '', { go: 'etsi', i: 'gauge' }) + btn('Rejouer dix ans', 'peek10', { i: 'play', dis: !ids.some(r => CQ.calc(L.risks[r]).ok) }))
  + ids.filter(r => !CQ.RISKS[r].closed).map(r => riskCard(V, r)).join('') + ids.filter(r => CQ.RISKS[r].closed).map(r => riskCard(V, r)).join(''); };

// ===================================================================== balance : gain à gauche, coût à droite
function balance(gain, cost, big) {
  const tot = Math.max(gain + cost, 1), tilt = clamp((cost - gain) / tot, -1, 1) * 14; const w = 200, h = big ? 120 : 92, cx = w / 2, cy = 26, arm = 66, rad = tilt * Math.PI / 180;
  const lx = cx - arm * Math.cos(rad), ly = cy - arm * Math.sin(rad), rx = cx + arm * Math.cos(rad), ry = cy + arm * Math.sin(rad); const s = v => 8 + Math.sqrt(v / 36000) * 22;
  const a = clamp(s(gain), 8, 32), b = clamp(s(cost), 8, 32);
  return `<svg class="cq-bal ${gain >= cost ? 'win' : 'lose'}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Perte évitée ${eur(gain)}, coût ${eur(cost)}"><path class="b" d="M${cx} ${cy}V${h - 6}M${cx - 18} ${h - 6}h36"/><path class="arm" d="M${lx} ${ly}L${rx} ${ry}"/><circle class="b" cx="${cx}" cy="${cy}" r="3.500"/>
    <path class="s" d="M${lx} ${ly}v14M${rx} ${ry}v14"/><circle class="g" cx="${lx}" cy="${ly + 14 + a / 2}" r="${a / 2}"/><rect class="c" x="${rx - b / 2}" y="${ry + 14}" width="${b}" height="${b}" rx="3"/></svg>`;
}
PAGES.plan = V => {
  const L = V.L, sc = CQ.sc(L), cost = CQ.cost(L), tot = CQ.totalAle(L), base = CQ.totalAle(L, []); const over = cost > sc.budget;
  const ready = Object.keys(L.risks).every(r => CQ.calc(L.risks[r]).ok); if (!ready) return head('Plan de traitement') + ban('info', `Chiffre d'abord le risque : le plan se compare à sa perte annuelle. ${btn('Ouvrir le chiffrage', '', { go: 'risques' })}`);
  const rk = Object.keys(L.risks).map(id => { const R = CQ.RISKS[id], b = CQ.calc(L.risks[id]), a = CQ.after(L, id), acts = L.ctrl.filter(c => CQ.CTRL[c].eff[id]), acc = L.acc[id], ko = CQ.optOk(L, id); const f = V.ui.f;
    return `<section class="cq-rk"><header><span class="cq-id">${id}</span><h3>${esc(R.t)}</h3>${sel('opt', id, Object.entries(CQ.OPTS).map(([k, t]) => [k, `${t[0]} (${t[1]})`]), L.opt[id], 'Décision…', 'Décision pour ' + R.t)}</header>
      <div class="cq-ba"><div><small>Avant (risque inhérent)</small><b>${eur(b.ale)}<em> / an</em></b><span>${eur(b.sle)} par événement</span></div>${ic('right')}<div class="${a.sle > sc.lim.sle ? 'ko' : ''}"><small>Après (risque résiduel)</small><b>${eur(a.ale)}<em> / an</em></b><span>${a.avoided ? 'Service supprimé' : `${eur(a.sle)} ${a.ded ? 'à notre charge' : 'par événement'}`}</span></div></div>
      <p class="cq-acts">${acts.length ? acts.map(c => pill(c)).join(' ') : a.avoided ? `Marge perdue : ${eur(sc.avoid[id])} par an` : 'Aucune mesure sur ce risque'}${L.opt[id] && !ko ? `<span class="cq-warnt">${ic('warn', 'xs')}La décision ne correspond pas aux mesures retenues.</span>` : ''}</p>
      ${a.avoided ? '' : `<div class="cq-accf"><label><span>Risque restant accepté par</span><select data-f="acc-${id}" data-fk="acc-${id}" aria-label="Personne qui accepte ${id}">${opt(Object.keys(CQ.PEOPLE).filter(k => k !== 'me').map(k => [k, `${CQ.who(k)}, ${low(CQ.role(k))}`]), f['acc-' + id] != null ? f['acc-' + id] : acc && acc.by, 'Choisir…')}</select></label><label><span>Jusqu'au</span><input type="date" data-f="unt-${id}" data-fk="unt-${id}" value="${esc(f['unt-' + id] || (acc && acc.until) || '')}" aria-label="Date de fin pour ${id}"></label>${btn('Faire accepter', 'accept', { x: id })}</div>
      ${acc ? `<p class="cq-accs ${acc.ale !== Math.round(a.ale) ? 'old' : ''}">${ic(acc.ale !== Math.round(a.ale) ? 'warn' : 'stamp', 'xs')}${esc(CQ.who(acc.by))}, jusqu'au ${DT.fr(acc.until)}, pour ${eur(acc.ale)} par an${acc.ale !== Math.round(a.ale) ? '. Le chiffre a changé depuis : à faire accepter de nouveau.' : ''}</p>` : ''}`}</section>`; }).join('');
  const cs = sc.ctrl.map(c => { const C = CQ.CTRL[c], on = L.ctrl.includes(c), v = CQ.value(L, c); const why = L.renon[c];
    return `<li class="${on ? 'on' : ''}"><label class="cq-ctl"><input type="checkbox" data-c="ctrl" data-x="${c}" data-fk="ctrl|${c}" ${on ? 'checked' : ''}><span><b><span class="cq-id">${c}</span>${esc(C.t)}</b><small>${esc(C.w)}</small></span></label><div class="cq-val">${balance(Math.max(0, v.gain), v.cost)}<dl><dt>Évite</dt><dd>${eur(v.gain)}</dd><dt>Coûte</dt><dd>${eur(v.cost)}</dd><dt>Valeur</dt><dd class="${v.val >= 0 ? 'ok' : 'ko'}">${v.val > 0 ? '+' : ''}${eur(v.val)}</dd></dl></div>
      ${on ? `<p class="cq-in">${ic('check', 'xs')}Dans le plan</p>` : `<div class="cq-out">${sel('renon', c, Object.entries(CQ.RENON), why, 'Pourquoi y renoncer ?', 'Motif du renoncement : ' + C.t)}</div>`}</li>`; }).join('');
  return head('Plan de traitement', 'La valeur d\'une mesure se calcule dans le plan : ce qu\'elle évite en plus des autres, moins ce qu\'elle coûte par an.', btn('Rejouer dix ans', '', { go: 'rejeu', i: 'chart' }))
  + `<div class="cq-kpis">${kpi('Coût annuel du plan', eur(cost), `enveloppe ${eur(sc.budget)}`, over ? 'ko' : 'ok')}${kpi('Perte annuelle avant', eur(base), 'tous risques réunis')}${kpi('Perte annuelle après', eur(tot), `cible ${eur(sc.target)} au plus`, tot > sc.target ? 'warn' : 'ok')}${kpi('Plus forte perte unique', eur(Math.max(...Object.keys(L.risks).map(r => CQ.after(L, r).sle))), `seuil ${eur(sc.lim.sle)}`, Object.keys(L.risks).some(r => CQ.after(L, r).sle > sc.lim.sle) ? 'ko' : '')}</div>`
  + card('Mesures proposées', `<ul class="cq-ctls">${cs}</ul>`) + savedPlans(V) + card('Décision par risque', `<div class="cq-rks">${rk}</div>`);
};

// ===================================================================== rejeu : dix années avec et sans le plan
PAGES.rejeu = V => {
  const L = V.L; if (!Object.keys(L.risks).some(r => CQ.calc(L.risks[r]).ok)) return head('Rejeu de dix ans') + ban('info', 'Aucun risque chiffré pour l\'instant.');
  const a = CQ.years(L, null), b = CQ.years(L, L.ctrl), fresh = L.replay === CQ.sig(L); const mx = Math.max(...a.rows.map(r => r.sum), 1), W = 720, H = 250, bw = 26; const cost = CQ.cost(L) * 10;
  const y = v => H - 34 - (v / mx) * (H - 60);
  const bars = a.rows.map((r, i) => { const x = 44 + i * 66, q = b.rows[i]; return `<rect class="a" x="${x}" y="${y(r.sum)}" width="${bw}" height="${H - 34 - y(r.sum)}" rx="3"><title>An ${r.y} sans le plan : ${eur(r.sum)}</title></rect><rect class="b" x="${x + bw + 3}" y="${y(q.sum)}" width="${bw}" height="${H - 34 - y(q.sum)}" rx="3"><title>An ${r.y} avec le plan : ${eur(q.sum)}</title></rect><text x="${x + bw}" y="${H - 14}" text-anchor="middle">An ${r.y}</text>`; }).join('');
  return head('Rejeu de dix ans', 'Le même tirage d\'événements, joué deux fois : sans aucune mesure, puis avec ton plan.', btn(fresh ? 'Rejoué' : 'Lancer le rejeu', 'replay', { pri: !fresh, i: 'play', dis: fresh }))
  + (fresh ? `<div class="cq-kpis">${kpi('Pertes sans mesure', eur(a.total), 'en dix ans', 'ko')}${kpi('Pertes avec le plan', eur(b.total), 'en dix ans', 'ok')}${kpi('Coût du plan', eur(cost), 'en dix ans')}${kpi('Bilan', `${a.total - b.total - cost >= 0 ? '+' : ''}${eur(a.total - b.total - cost)}`, 'pertes évitées moins coût', a.total - b.total - cost >= 0 ? 'ok' : 'ko')}</div>
    ${card('Pertes par année', `<svg class="cq-yrs" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pertes par année, sans et avec le plan"><path class="ax" d="M36 ${H - 34}H${W - 6}"/>${bars}</svg><p class="cq-leg"><span><i class="a"></i>Sans mesure</span><span><i class="b"></i>Avec le plan</span></p>`)}
    ${card('Ce qui est arrivé', `<ul class="cq-ev">${a.rows.filter(r => r.ev.length).map(r => { const q = b.rows[r.y - 1]; return `<li><b>An ${r.y}</b><span>${r.ev.map(([id, s]) => { const z = q.ev.find(e => e[0] === id); return `${esc(CQ.RISKS[id].t)} : ${eur(s)} sans mesure, ${z ? eur(z[1]) + ' avec le plan' : 'évité par le plan'}`; }).filter((t, i, arr) => arr.indexOf(t) === i).join('<br>')}</span></li>`; }).join('')}</ul><p class="cq-note">Une moyenne n'est pas une prédiction. Un événement « une fois tous les vingt ans » peut tomber dès la première année, ou jamais.</p>`)}` : ban('info', L.replay ? 'Le plan ou les chiffres ont changé depuis le dernier rejeu. Relance-le.' : 'Lance le rejeu pour voir dix saisons défiler.'));
};

// ===================================================================== mesures de sécurité : examiner, interroger, tester
PAGES.audit = (V, id) => {
  const L = V.L, sc = CQ.sc(L), used = CQ.hours(L), left = sc.hours - used; const cur = sc.aud.includes(id) ? id : sc.aud[0], K = CQ.AUD[cur], S = L.aud.ctl[cur];
  const list = sc.aud.map(k => { const s = L.aud.ctl[k]; return `<button type="button" class="cq-al ${k === cur ? 'on' : ''}" data-go="audit/${k}" ${k === cur ? 'aria-current="true"' : ''}><span class="cq-id">${k}</span><span>${esc(CQ.AUD[k].t)}</span>${s.concl ? pill(s.concl === 'ok' ? 'Efficace' : 'Inefficace', s.concl === 'ok' ? 'ok' : 'ko') : pill('À évaluer')}</button>`; }).join('');
  const procs = Object.keys(CQ.PROC).filter(p => p.startsWith(cur)).map(p => { const Q = CQ.PROC[p], r = L.aud.runs[p]; const h = Q.sample ? (L.aud.sample.n > 15 ? 6 : 3) : Q.h;
    const smp = Q.sample ? `<div class="cq-smp"><label><span>Qui choisit les appareils ?</span>${sel('smpk', 'k', [['equipe', 'L\'équipe qui les a préparés'], ['hasard', 'Moi, par tirage au sort']], L.aud.sample.k, null, 'Choix de l\'échantillon', !!r)}</label><label><span>Combien sur 90 ?</span><input type="number" min="1" max="90" value="${L.aud.sample.n}" data-c="smpn" data-x="n" data-fk="smpn" aria-label="Taille de l'échantillon" ${r ? 'disabled' : ''}></label></div>` : '';
    return `<li class="${r ? 'done' : ''}"><div class="cq-pr"><span class="cq-meth m${p[2]}">${CQ.METH[p[2]][0]} ${en(CQ.METH[p[2]][1])}</span><b>${esc(Q.t)}</b>${r ? pill(`${r.h} h`, '') : btn(`Faire (${h} h)`, 'run', { x: p, dis: h > left })}</div>${smp}${r ? line(V, `P:${p}`, esc(r.r)) : ''}</li>`; }).join('');
  const ko = S.concl === 'ko', fx = L.aud.fix[cur], f = V.ui.f;
  return head('Mesures de sécurité', 'Une mesure écrite n\'est pas une mesure efficace. Choisis comment vérifier, puis conclus sur ce que tu as constaté.', btn('Recommencer la campagne', 'audreset', { i: 'undo', dis: !used }))
  + `<div class="cq-kpis">${kpi('Temps restant', `${left} h`, `sur ${sc.hours} h`, left ? '' : 'warn')}${kpi('Risque inhérent', eur(sc.base), 'par an, sans aucune mesure')}${kpi('Risque résiduel affiché', eur(CQ.residual(L)), 'avec les mesures dont l\'effet est compté')}</div>`
  + `<div class="cq-split"><div class="cq-als">${list}</div><div>${card(`<span class="cq-id">${cur}</span>${esc(K.t)}`, `<p class="cq-d">${esc(K.d)}</p><ul class="cq-procs">${procs}</ul>`)}
    ${card('Fiche d\'évaluation', `<div class="cq-row3">${fld(`Nature ${en('type')}`, sel('aud', cur + '|nat', Object.entries(CQ.NAT).map(([k, t]) => [k, t[0]]), S.nat, 'Choisir…', 'Nature de la mesure'))}${fld(`Fonction ${en('function')}`, sel('aud', cur + '|fun', Object.entries(CQ.FUN).map(([k, t]) => [k, t[0]]), S.fun, 'Choisir…', 'Fonction de la mesure'))}${fld('Conclusion', sel('aud', cur + '|concl', [['ok', 'Efficace : elle fait ce qu\'elle promet'], ['ko', 'Inefficace : elle ne le fait pas']], S.concl, 'Choisir…', 'Conclusion'))}</div>
      <div class="cq-row2"><div class="cq-f"><span>Constat qui le prouve</span>${slot(V, 'aud|' + cur, 'Constat')}</div><label class="cq-chk"><input type="checkbox" data-c="credit" data-x="${cur}" data-fk="credit|${cur}" ${L.aud.credit[cur] ? 'checked' : ''}><span>Compter l'effet de cette mesure dans le risque résiduel</span></label></div>
      ${ko ? `<div class="cq-accf"><label><span>Correction confiée à</span><select data-f="fw-${cur}" data-fk="fw-${cur}" aria-label="Responsable de la correction">${opt(Object.keys(CQ.PEOPLE).filter(k => k !== 'me').map(k => [k, `${CQ.who(k)}, ${low(CQ.role(k))}`]), f['fw-' + cur] != null ? f['fw-' + cur] : fx && fx.who, 'Choisir…')}</select></label><label><span>Pour le</span><input type="date" data-f="fd-${cur}" data-fk="fd-${cur}" value="${esc(f['fd-' + cur] || (fx && fx.due) || '')}" aria-label="Échéance de la correction"></label>${btn('Confier', 'fix', { x: cur })}</div>${fx ? `<p class="cq-accs">${ic('check', 'xs')}${esc(CQ.who(fx.who))}, pour le ${DT.fr(fx.due)}</p>` : ''}` : ''}`)}</div></div>` + gridCtl(V);
};

// ===================================================================== schéma de menaces : poser des cartes sur un dessin
const ZC = { net: 'zn', stade: 'zs', dmz: 'zd', int: 'zi', tiers: 'zt' };
function dfdSVG(V, o = {}) {
  const L = V.L, ui = V.ui; const E = CQ.EL; const aim = !!(ui.card || ui.mit); const fresh = L.dfd.replay && L.dfd.replay === CQ.dfdSig(L);
  const cnt = el => Object.keys(L.dfd.cards).filter(c => L.dfd.cards[c].el === el); const mits = el => L.dfd.mit.filter(m => m.el === el);
  const mk = (el, x, y) => { const cs = cnt(el), ms = mits(el); let i = 0; return cs.map(c => { const s = L.dfd.cards[c].l; const st = fresh && !L.dfd.acc[c] ? (CQ.cardOk(L, c) && CQ.stopped(L, c) ? 'stop' : 'pass') : ''; const r = `<g class="thr ${st}" transform="translate(${x + i * 23},${y})"><circle r="10"/><text y="4" text-anchor="middle">${s}</text></g>`; i++; return r; }).join('') + (ms.length ? `<g class="mit" transform="translate(${x + i * 23 + 2},${y})"><path d="M0-10 9-6v7c0 5-4 8-9 10-5-2-9-5-9-10v-7z"/><text y="4" text-anchor="middle">${ms.length}</text></g>` : ''); };
  const attr = el => `data-a="el" data-x="${el}" role="button" tabindex="0" aria-label="${esc(CQ.KIND[E[el].k])} : ${esc(E[el].t)}${ui.pick === el ? ', choisi' : ''}"`;
  const pt = (a, b) => { const A = E[a], B = E[b]; const dx = B.x - A.x, dy = B.y - A.y, n = Math.hypot(dx, dy); const ra = A.k === 'proc' ? 48 : Math.min(70 / Math.abs(dx / n || .001), 27 / Math.abs(dy / n || .001)), rb = B.k === 'proc' ? 50 : Math.min(72 / Math.abs(dx / n || .001), 30 / Math.abs(dy / n || .001)); return [A.x + dx / n * ra, A.y + dy / n * ra, B.x - dx / n * rb, B.y - dy / n * rb]; };
  const flows = Object.keys(E).filter(f => E[f].k === 'flow').map(f => { const [x1, y1, x2, y2] = pt(E[f].a, E[f].b); const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; const w = E[f].t.length * 5.9 + 14; return `<g class="cq-flux ${CQ.crossing(L, f) ? 'bord' : ''} ${ui.pick === f ? 'pick' : ''}" ${attr(f)}><path class="hit" d="M${x1} ${y1}L${x2} ${y2}"/><path class="ln" d="M${x1} ${y1}L${x2} ${y2}" marker-end="url(#cq-ar)"/><rect x="${mx - w / 2}" y="${my - 10}" width="${w}" height="20" rx="10"/><text x="${mx}" y="${my + 4}" text-anchor="middle">${esc(E[f].t)}</text>${mk(f, mx - 12, my + 22)}</g>`; }).join('');
  const nodes = Object.keys(E).filter(e => E[e].k !== 'flow').map(e => { const N = E[e], z = L.dfd.zone[e]; const shape = N.k === 'proc' ? `<circle cx="${N.x}" cy="${N.y}" r="46"/>` : N.k === 'store' ? `<path d="M${N.x - 68} ${N.y - 24}h136M${N.x - 68} ${N.y + 24}h136"/><rect class="fill" x="${N.x - 68}" y="${N.y - 24}" width="136" height="48"/>` : `<rect x="${N.x - 68}" y="${N.y - 24}" width="136" height="48" rx="4"/>`;
    return `<g class="nd k-${N.k} ${z ? ZC[z] : ''} ${ui.pick === e ? 'pick' : ''}" ${attr(e)}>${shape}<text x="${N.x}" y="${N.y + (z ? -1 : 4)}" text-anchor="middle">${esc(N.t)}</text>${z ? `<text class="z" x="${N.x}" y="${N.y + 13}" text-anchor="middle">${esc(CQ.ZONES[z])}</text>` : ''}${mk(e, N.x - 50, N.y + (N.k === 'proc' ? 58 : 38))}</g>`; }).join('');
  return `<svg class="cq-dfd ${aim ? 'aim' : ''}" viewBox="0 0 740 430" role="group" aria-label="Schéma de l'application">${'<defs><marker id="cq-ar" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z"/></marker></defs>'}${flows}${nodes}</svg>${o.legend === false ? '' : `<p class="cq-leg"><span><i class="k-ext"></i>Entité externe</span><span><i class="k-proc"></i>Traitement</span><span><i class="k-store"></i>Stockage</span><span><i class="k-cross"></i>Flux qui franchit une frontière de confiance ${en('trust boundary')}</span></p>`}`;
}
PAGES.schema = V => {
  const L = V.L, ui = V.ui, sc = CQ.sc(L); const el = ui.pick && CQ.EL[ui.pick]; const fresh = L.dfd.replay && L.dfd.replay === CQ.dfdSig(L); const used = CQ.days(L);
  const deck = sc.cards.map(c => { const p = L.dfd.cards[c]; const acc = L.dfd.acc[c]; const st = fresh ? (acc ? pill('Acceptée', 'info') : CQ.cardOk(L, c) && CQ.stopped(L, c) ? pill('Arrêtée', 'ok') : pill('Passe', 'ko')) : ''; return `<li class="${ui.card === c ? 'on' : ''} ${p ? 'set' : ''}"><button type="button" data-a="card" data-x="${c}" aria-pressed="${ui.card === c}"><span class="cq-id">${c}</span><span>${esc(CQ.CARDS[c].t)}</span></button><footer>${p ? `<span>${p.l}, ${esc(CQ.EL[p.el].t)}</span>` : '<span class="cq-dim">À poser</span>'}${st}${p ? `<button type="button" class="cq-mini" data-a="uncard" data-x="${c}">Reprendre</button>` : ''}</footer>${p ? `<label class="cq-accl"><span>Accepter ce risque</span>${people(null, acc, 'Non, une parade l\'arrête', 'dacc', c, 'Accepter la menace ' + c)}</label>` : ''}</li>`; }).join('');
  const mits = sc.mit.map(m => { const M = CQ.MIT[m], on = L.dfd.mit.find(x => x.id === m); return `<li class="${on ? 'set' : ''} ${ui.mit === m ? 'on' : ''}"><button type="button" data-a="mit" data-x="${m}" aria-pressed="${ui.mit === m}" ${on ? 'disabled' : ''}><span>${esc(M.t)}</span><b>${M.j} j</b></button>${on ? `<footer><span>${ic('shield', 'xs')}${esc(CQ.EL[on.el].t)}</span><button type="button" class="cq-mini" data-a="unmit" data-x="${m}">Retirer</button></footer>` : ''}</li>`; }).join('');
  let side = '<p class="cq-dim">Clique un élément ou un flux du schéma pour voir ce qu\'il porte.</p>';
  if (el) {
    const letters = ui.card ? `<p class="cq-note">Menace <b>${ui.card}</b> sur <b>${esc(el.t)}</b>. Quelle lettre ?</p><div class="cq-letters">${Object.entries(CQ.STRIDE).map(([k, s]) => `<button type="button" data-a="letter" data-x="${k}"><b>${k}</b><span>${esc(s[0])}</span><small>${esc(s[1])}</small></button>`).join('')}</div>` : '';
    side = `<p><span class="cq-dim">${esc(CQ.KIND[el.k])}</span> <b>${esc(el.t)}</b></p>${el.k === 'flow' ? `<p class="cq-note">${CQ.crossing(L, ui.pick) ? 'Ce flux franchit une frontière de confiance : il relie deux zones différentes.' : 'Ce flux reste dans une même zone, ou les zones ne sont pas encore choisies.'}</p>` : fld('Zone de confiance', sel('zone', ui.pick, Object.entries(CQ.ZONES), L.dfd.zone[ui.pick], 'À choisir…', 'Zone de ' + el.t))}${letters}`;
  }
  const leg = Object.keys(CQ.LEGIT).map(k => `<li class="${CQ.legitOk(L, k) ? 'ok' : 'ko'}">${ic(CQ.legitOk(L, k) ? 'ok' : 'err')}<span>${esc(CQ.LEGIT[k])}</span><b>${CQ.legitOk(L, k) ? 'Marche' : 'Bloqué'}</b></li>`).join('');
  return head('Schéma de menaces', 'Range les éléments en zones, pose chaque menace là où elle frappe, puis place les parades.', btn(fresh ? 'Cas rejoués' : 'Rejouer les cas', 'dfdreplay', { pri: !fresh, i: 'play', dis: fresh }))
  + `<div class="cq-kpis">${kpi('Menaces posées', `${Object.keys(L.dfd.cards).length} / ${sc.cards.length}`, '')}${kpi('Développement', `${used} j`, `sur ${sc.days} jours`, used > sc.days ? 'ko' : '')}${kpi('Flux qui franchissent une frontière', Object.keys(CQ.EL).filter(f => CQ.EL[f].k === 'flow' && CQ.crossing(L, f)).length, 'sur 6')}</div>`
  + (ui.card || ui.mit ? `<div class="cq-aimb">${ic('target')}<span>${ui.card ? `Menace ${ui.card} en main` : `Parade en main : ${esc(CQ.MIT[ui.mit].t)}`}. Clique l'élément visé sur le schéma.</span>${btn('Annuler', 'noaim', { cls: 'ghost' })}</div>` : '')
  + `<div class="cq-dfdw">${card('Schéma', `<div class="cq-dfds">${dfdSVG(V)}</div>`)}${card('Élément choisi', side)}</div>`
  + (fresh ? card('Résultat du rejeu', `<ul class="cq-legit">${leg}</ul><p class="cq-note">Les menaces arrêtées et celles qui passent sont marquées sur les cartes et sur le schéma.</p>`) : '')
  + `<div class="cq-two">${card('Menaces', `<ul class="cq-deck">${deck}</ul>`)}${card('Parades', `<ul class="cq-deck mitl">${mits}</ul>`)}</div>`;
};

// ===================================================================== arbre d'attaque
PAGES.arbre = V => {
  const L = V.L, T = CQ.TREE, ch = CQ.cheapest(L), total = CQ.node(L, T.root); const pos = { O: [360, 34], A: [130, 128], B: [360, 128], C: [600, 128], a1: [72, 226], a2: [216, 226], b1: [360, 226], b2: [508, 226] };
  const it = []; const walk = (n, par) => { const [x, y] = pos[n.id]; const on = ch.includes(n.id); if (par) { const [px, py] = pos[par.id]; it.unshift(`<path class="e ${on && ch.includes(par.id) ? 'on' : ''}" d="M${px} ${py + 22}V${(py + y) / 2}H${x}V${y - 22}"/>`); } const v = CQ.node(L, n); const w = n.t.split(' '); const l1 = [], l2 = []; w.forEach(k => { ((l1.join(' ') + ' ' + k).length <= 21 && !l2.length ? l1 : l2).push(k); }); it.push(`<g class="n ${on ? 'on' : ''} ${n.c ? 'in' : 'leaf'}"><rect x="${x - 68}" y="${y - 24}" width="136" height="${n.c ? 48 : 56}" rx="8"/><text x="${x}" y="${y - (l2.length ? 8 : 2)}" text-anchor="middle">${esc(l1.join(' '))}</text><text x="${x}" y="${y + 5}" text-anchor="middle">${esc(l2.join(' '))}</text><text class="v" x="${x}" y="${y + (n.c ? 19 : 24)}" text-anchor="middle">${n.op ? n.op + ' · ' : ''}${num(v)} j</text></g>`); (n.c || []).forEach(c => walk(c, n)); }; walk(T.root);
  return head('Arbre d\'attaque', 'Le nombre indique les jours de travail de l\'attaquant. « ET » additionne toutes les étapes. « OU » retient la moins chère.')
  + `<div class="cq-kpis">${kpi('Chemin le moins cher', `${num(total)} jours`, 'pour l\'attaquant', total > T.budget ? 'ok' : 'ko')}${kpi('Ce qu\'il est prêt à dépenser', `${T.budget} jours`, 'au-delà, il cherche une autre cible')}${kpi('Mesures', `${L.tree.length} / ${T.max}`, 'deux au plus')}</div>`
  + card('Arbre', `<div class="cq-dfds"><svg class="cq-tree" viewBox="0 0 720 270" role="img" aria-label="Arbre d'attaque, chemin le moins cher : ${num(total)} jours">${it.join('')}</svg></div>`)
  + card('Mesures possibles', `<ul class="cq-chks">${Object.entries(T.def).map(([k, d]) => `<li><label class="cq-chk"><input type="checkbox" data-c="tree" data-x="${k}" data-fk="tree|${k}" ${L.tree.includes(k) ? 'checked' : ''}><span>${esc(d.t)}</span></label></li>`).join('')}</ul>`);
};

// ===================================================================== réception du lot 4
PAGES.lot = V => {
  const L = V.L, u = V.ui.unit, runs = L.lot.runs[u] || [], xr = Object.values(L.lot.runs).filter(r => r.includes('xray')).length;
  const shelf = Object.keys(CQ.UNITS).map(k => { const v = L.lot.v[k]; return `<button type="button" class="cq-unit ${k === u ? 'on' : ''} v-${v || 'no'}" data-a="unit" data-x="${k}" aria-pressed="${k === u}"><svg viewBox="0 0 48 60" aria-hidden="true"><rect x="8" y="3" width="32" height="54" rx="6"/><rect class="scr" x="12" y="8" width="24" height="20" rx="2"/><path d="M14 35h4M22 35h4M30 35h4M14 42h4M22 42h4M30 42h4M14 49h4M22 49h4M30 49h4"/></svg><b>${k}</b><small>${v ? esc(CQ.VERD[v][0]) : `${(L.lot.runs[k] || []).length} contrôle${(L.lot.runs[k] || []).length > 1 ? 's' : ''}`}</small>${L.lot.sealed[k] ? `<em title="Sous scellé">${ic('lock', 'xs')}</em>` : ''}</button>`; }).join('');
  const checks = Object.entries(CQ.CHECKS).map(([c, [t, m]]) => `<li class="${runs.includes(c) ? 'done' : ''}"><b>${esc(t)}</b>${runs.includes(c) ? line(V, `U:${u}:${c}`, esc(CQ.UNITS[u].c[c])) : btn(`Contrôler (${m} min)`, 'check', { x: c, dis: c === 'xray' && xr >= 2 })}</li>`).join('');
  const or = (k, t) => `<div class="cq-row2">${fld(t, sel('orig', k, Object.entries(CQ.STEPS), L.lot.orig[k], 'Quelle étape ?', t))}<div class="cq-f"><span>Ligne qui le montre</span>${slot(V, 'orig|' + k, 'Pièce de transport ou d\'achat')}</div></div>`;
  return head('Réception du lot 4', 'Huit appareils sur trente sont sortis de leur carton. Aucun n\'a encore touché le réseau d\'Aurora.', xr ? btn('Rendre les radiographies', 'xreset', { i: 'undo' }) : '')
  + card('Table d\'examen', `<div class="cq-shelf">${shelf}</div>`, { right: pill(`Radiographies : ${xr} sur 2`, xr >= 2 ? 'warn' : '') })
  + `<div class="cq-two">${card(`Appareil ${u}`, `<ul class="cq-checks">${checks}</ul>`)}${card('Verdict', `${fld('Cet appareil est', sel('verd', u, Object.entries(CQ.VERD).map(([k, t]) => [k, `${t[0]} (${t[1]})`]), L.lot.v[u], 'À juger…', 'Verdict pour ' + u))}<div class="cq-f"><span>Contrôle qui le prouve</span>${slot(V, 'lot|' + u, 'Résultat de contrôle')}</div>
      <label class="cq-chk"><input type="checkbox" data-c="seal" data-x="${u}" data-fk="seal|${u}" ${L.lot.sealed[u] ? 'checked' : ''}><span>Sous scellé, daté, remis à Mehdi Bouzid contre signature</span></label>`)}</div>`
  + card('Où le problème est-il entré ?', or('cf', 'Les contrefaçons sont entrées') + or('imp', 'Les appareils modifiés l\'ont été'))
  + card('Décisions sur le lot entier', `<ul class="cq-chks">${Object.entries(CQ.LOTACT).map(([a, d]) => { const on = L.lot.acts.includes(a); return `<li><label class="cq-chk"><input type="checkbox" data-c="lotact" data-x="${a}" data-fk="lotact|${a}" ${on ? 'checked' : ''}><span>${esc(d.t)}</span></label>${on && d.bad ? `<p class="cq-warnt">${ic('warn', 'xs')}${esc(d.bad)}</p>` : ''}</li>`; }).join('')}</ul>`);
};

// ===================================================================== règle des fournisseurs : écrire, puis essayer
PAGES.regle = V => {
  const L = V.L, T = ['crit', 'imp', 'cour'], fresh = L.pol.replay === CQ.polSig(L);
  const flags = Object.entries(CQ.FLAGS).map(([f, t]) => `<li><span>${esc(t)}</span><div class="cq-seg" role="radiogroup" aria-label="${esc(t)}">${T.map(k => `<label class="${L.pol.flag[f] === k ? 'on' : ''} t-${k}"><input type="radio" name="fl-${f}" data-c="flag" data-x="${f}|${k}" data-fk="flag|${f}|${k}" ${L.pol.flag[f] === k ? 'checked' : ''}>${esc(CQ.TIERS[k][0])}</label>`).join('')}</div></li>`).join('');
  const req = Object.entries(CQ.REQS).map(([r, R]) => `<tr><th scope="row">${esc(R.t)}${r === 'notif' || r === 'gtr' ? `<div class="cq-just">${slot(V, 'pol|' + r, 'Pièce qui justifie le délai')}</div>` : ''}</th>${T.map(t => `<td data-l="${esc(CQ.TIERS[t][0])}">${sel('req', `${t}|${r}`, R.o, L.pol.req[t][r], null, `${R.t}, niveau ${CQ.TIERS[t][0]}`)}</td>`).join('')}</tr>`).join('');
  const rev = `<tr><th scope="row">Nouveau contrôle du fournisseur</th>${T.map(t => `<td data-l="${esc(CQ.TIERS[t][0])}">${sel('rev', t, [[0, 'Jamais'], [36, 'Tous les 3 ans'], [12, 'Chaque année'], [6, 'Tous les 6 mois'], [3, 'Chaque trimestre']], L.pol.rev[t], null, 'Rythme de contrôle, niveau ' + CQ.TIERS[t][0])}</td>`).join('')}</tr>`;
  const decl = (r, v) => (v === 9 ? 'sans objet' : (CQ.REQS[r].o.find(o => o[0] === v) || [0, 'non'])[1].replace(/^Exigée?$/, 'Fourni').replace(/^(Non demandée?|Aucun délai|Aucune)$/, 'Rien'));
  const res = Object.entries(CQ.SUP).map(([s, S]) => { const j = CQ.judge(L, s); return `<li class="${j.keep ? 'keep' : 'out'}"><div><b>${esc(S.t)}</b><small>${esc(S.d)}</small></div>${pill(CQ.TIERS[j.t][0], j.t === 'crit' ? 'ko' : j.t === 'imp' ? 'warn' : '')}<span>${j.keep ? `${ic('ok', 'xs')}Retenu` : `${ic('err', 'xs')}Écarté : ${j.miss.map(r => low(CQ.REQS[r].t)).join(', ')}`}</span><details data-d="${s}"><summary>Ce que l'entreprise propose</summary><p class="cq-dim">${S.f.map(f => esc(CQ.FLAGS[f])).join(' · ')}</p><dl class="cq-dl">${Object.keys(CQ.REQS).map(r => `<dt>${esc(CQ.REQS[r].t)}</dt><dd class="${j.miss.includes(r) ? 'ko' : ''}">${esc(decl(r, S.h[r]))}</dd>`).join('')}</dl></details></li>`; }).join('');
  return head('Règle des fournisseurs', 'Ce qui rend un fournisseur critique, ce qu\'on exige à chaque niveau, puis l\'essai sur neuf entreprises réelles d\'Aurora.', btn(fresh ? 'Règle essayée' : 'Essayer la règle', 'polreplay', { pri: !fresh, i: 'play', dis: fresh }))
  + card('1. Qui est critique, important, courant ?', `<ul class="cq-flags">${flags}</ul><p class="cq-note">Un fournisseur prend le niveau le plus haut parmi ce qui le décrit.</p>`)
  + card('2. Exigences minimales', `<div class="cq-tw"><table class="cq-t cq-req"><thead><tr><th></th>${T.map(t => `<th>${esc(CQ.TIERS[t][0])} <span class="cq-dim">(${CQ.nReq(L, t)})</span></th>`).join('')}</tr></thead><tbody>${req}${rev}</tbody></table></div>`)
  + card('3. Essai sur les fournisseurs', fresh ? `<ul class="cq-sup">${res}</ul>` : ban('info', L.pol.replay ? 'La règle a changé depuis le dernier essai.' : 'Essaie ta règle : tu verras qui elle garde et qui elle écarte, et pourquoi.'));
};

// ===================================================================== nomenclatures logicielles (SBOM)
PAGES.nomen = V => {
  const L = V.L, sc = CQ.sc(L), q = V.ui.q, hits = q.trim().length > 1 ? CQ.findComp(L, q) : null;
  return head('Nomenclatures logicielles', `La liste des composants de chaque produit ${en('software bill of materials (SBOM)')}. Cherche un nom, une version ou une empreinte.`)
  + `<div class="cq-find">${ic('search')}<input type="search" data-u="q" data-fk="q" value="${esc(q)}" placeholder="Nom, version ou empreinte" aria-label="Rechercher un composant" autocomplete="off">${hits ? `<b>${hits.length} composant${hits.length > 1 ? 's' : ''}</b>` : ''}</div>`
  + `<div class="cq-prods">${sc.prod.map(p => { const R = CQ.PROD[p]; return card(esc(R.t), `<p class="cq-dim">${esc(R.by)}</p><div class="cq-lines">${R.none ? line(V, `S:${p}:0`, esc(R.none)) : R.c.map((c, i) => line(V, `S:${p}:${i + 1}`, `<b>${esc(c.n)}</b> ${esc(c.v)} <code>${esc(c.h)}</code> <small>${esc(c.sup)}</small>`, { cls: hits ? (hits.some(x => x[0] === p && x[1] === i + 1) ? 'hit' : 'dimm') : '' })).join('')}${R.vex ? line(V, `S:${p}:${R.c.length + 1}`, esc(R.vex)) : ''}</div>
      <div class="cq-row2">${fld('État face à l\'alerte', sel('st', p, Object.entries(CQ.PST), L.st[p], 'À qualifier…', 'État de ' + R.t))}<div class="cq-f"><span>Ligne qui le prouve</span>${slot(V, 'st|' + p, 'Composant ou avis')}</div></div>`); }).join('')}</div>`;
};

// ===================================================================== cellule de crise
/* Ce que donnent ces décisions samedi soir : la suite se voit, bonne ou mauvaise. */
function saturday(L) {
  const did = a => !!CQ.did(L, a), out = []; const t = L.cri.t;
  if (did('ann')) out.push(['ko', 'Le match est reporté. Huit mille spectateurs à rembourser, pour une faille que l\'on savait contourner.']);
  else if (did('ouv')) out.push(['ko', 'Les portes sont ouvertes à tous. Mehdi fait évacuer une tribune trop pleine.']);
  else if (did('dir')) out.push(['ko', '90 terminaux corrigés sans essai. Personne ne sait encore s\'ils liront les billets à 18 h 30.']);
  else if (did('dep')) out.push([t <= CQ.DOORS ? 'ok' : 'warn', t <= CQ.DOORS ? `Les 90 terminaux sont prêts ${CQ.clock(t)}, essayés sur cent billets.` : 'Le correctif s\'installe encore quand les premiers spectateurs arrivent.']);
  if (!did('cont')) out.push(['warn', 'Aucun contournement n\'a été posé : les terminaux sont restés exposés jusqu\'au correctif.']);
  out.push(did('borne') ? ['ok', 'Les bornes de la boutique sont éteintes : Sonia vend au comptoir.'] : ['ko', 'Les bornes de la boutique lisent toujours les QR codes de n\'importe qui.']);
  out.push(did('port') ? ['ok', 'Les portiques sud s\'ouvrent à la main, hors réseau.'] : ['warn', 'Les portiques sud sont en service, et personne ne sait ce qu\'ils contiennent.']);
  if (did('com')) out.push(['ko', 'La presse titre sur un piratage qui n\'a pas eu lieu.']);
  if (!did('log')) out.push(['warn', 'Les journaux n\'ont pas été copiés : impossible de dire si un appareil a été attaqué avant le correctif.']);
  return card('Samedi soir, avec ces décisions', out.map(([k, m]) => ban(k, esc(m))).join(''));
}
PAGES.crise = V => {
  const L = V.L, t = L.cri.t, d = L.cri.done; const W = 720, x = m => 30 + (m <= 180 ? m / 180 * 300 : m < CQ.NIGHT ? 330 + (m - 180) / (CQ.NIGHT - 180) * 60 : 390 + Math.min(1.05, (m - CQ.NIGHT) / (CQ.DOORS - CQ.NIGHT)) * 262);
  const open = d.some(k => CQ.CRI[k.a].bad); const patched = d.some(k => k.a === 'dep' || k.a === 'dir'), held = d.some(k => k.a === 'cont');
  return head('Cellule de crise', 'Chaque décision prend du temps. L\'horloge avance quand tu agis.', `${btn('Passer à samedi, 9 h', 'night', { i: 'clock', dis: t >= CQ.NIGHT })}${btn('Recommencer', 'crireset', { i: 'undo', dis: !d.length && !t })}`)
  + `<div class="cq-clock ${t > CQ.DOORS ? 'late' : ''}"><div><small>Maintenant</small><b>${CQ.clock(t)}</b></div><div><small>Ouverture des portes</small><b>${t < CQ.DOORS ? `dans ${Math.floor((CQ.DOORS - t) / 60)} h ${CQ.util.p2((CQ.DOORS - t) % 60)}` : 'passée'}</b></div><div><small>Terminaux</small><b>${patched ? 'Corrigés' : held ? 'Protégés par contournement' : 'Exposés'}</b></div></div>`
  + card('Déroulé', `<svg class="cq-tl" viewBox="0 0 ${W} 92" role="img" aria-label="Frise de la crise"><path class="ax" d="M30 46H678"/><path class="nt" d="M330 46H390"/>${[[0, 'Alerte'], [60, '1 h'], [CQ.NIGHT, 'Samedi 9 h'], [CQ.DOORS, 'Portes']].map(([m, l]) => `<path class="tk" d="M${x(m)} 38v16"/><text x="${x(m)}" y="74" text-anchor="middle">${l}</text>`).join('')}${d.map((k, i) => `<circle class="${CQ.CRI[k.a].bad ? 'bad' : ''}" cx="${x(k.t)}" cy="${46 - (i % 2 ? 0 : 0)}" r="6"><title>${esc(CQ.clock(k.t) + ' : ' + CQ.CRI[k.a].t)}</title></circle>`).join('')}<path class="now" d="M${x(t)} 14v44"/></svg>${d.length ? `<ol class="cq-log">${d.map(k => `<li class="${CQ.CRI[k.a].bad ? 'bad' : ''}"><time>${CQ.clock(k.t)}</time><div><b>${esc(CQ.CRI[k.a].t)}</b><span>${esc(CQ.CRI[k.a].r || CQ.CRI[k.a].bad)}</span></div></li>`).join('')}</ol>` : '<p class="cq-dim">Aucune décision prise.</p>'}${open ? ban('warn', 'Une décision a aggravé la situation. Tu peux recommencer depuis l\'alerte.') : ''}`)
  + (patched || open || t >= CQ.DOORS ? saturday(L) : '')
  + card('Décisions possibles', `<ul class="cq-dec">${Object.entries(CQ.CRI).filter(([a]) => !CQ.did(L, a)).map(([a, C]) => `<li><button type="button" data-a="cri" data-x="${a}"><span>${esc(C.t)}</span><b>${C.m >= 60 ? `${Math.floor(C.m / 60)} h${C.m % 60 ? ' ' + CQ.util.p2(C.m % 60) : ''}` : C.m + ' min'}</b></button></li>`).join('')}</ul>`);
};

// ===================================================================== indicateurs de risque : poser un seuil, voir quand il sonne
PAGES.suivi = V => {
  const L = V.L; const M = ['juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.', 'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin'];
  return head('Indicateurs de risque', `Un indicateur de risque ${en('key risk indicator (KRI)')} doit sonner avant le problème, et se taire quand tout va bien. Voici les douze derniers mois.`)
  + CQ.sc(L).kri.map(k => { const K = CQ.KRI[k], s = L.kri[k], mx = Math.max(...K.v) * 1.12, W = 700, H = 170; const x = i => 30 + i * 58, y = v => 134 - v / mx * 112; const thr = s && !s.off ? s.thr : null; const at = thr != null ? CQ.alertAt(k, thr) : -1; const st = CQ.kriState(L, k);
    const msg = { vide: 'Aucun seuil.', ok: s && s.off ? 'Retiré du suivi.' : `Sonne en ${M[at]}, avant le problème et sans fausse alerte.`, perdu: 'Tu te prives du signal qui annonçait le problème.', inutile: 'Ce chiffre varie avec le calendrier des matchs. Il n\'annonce aucun problème.', tard: at < 0 ? 'Ne sonne jamais.' : `Sonne en ${M[at]} : il ne reste plus le temps d'agir.`, faux: `Sonne dès ${M[at]}, alors que tout allait bien : on cessera de l'écouter.` }[st];
    return card(esc(K.t), `<svg class="cq-kri" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(K.t)}, douze mois : ${K.v.join(', ')}"><path class="ax" d="M22 134H${W - 10}"/>${K.inc >= 0 ? `<rect class="inc" x="${x(K.inc) - 24}" y="14" width="48" height="120" rx="6"/><text class="il" x="${x(K.inc)}" y="12" text-anchor="middle">Problème</text>` : ''}<path class="ln" d="M${K.v.map((v, i) => `${x(i)} ${y(v)}`).join('L')}"/>${K.v.map((v, i) => `<circle class="${thr != null && v >= thr ? 'al' : ''}" cx="${x(i)}" cy="${y(v)}" r="4"><title>${M[i]} : ${num(v)}</title></circle><text x="${x(i)}" y="154" text-anchor="middle">${M[i]}</text>`).join('')}${thr != null && thr <= mx ? `<path class="th" d="M22 ${y(thr)}H${W - 10}"/>` : ''}</svg>
      <div class="cq-kf"><label><span>Alerter à partir de</span><input type="text" inputmode="numeric" data-c="kri" data-x="${k}" data-fk="kri|${k}" value="${thr == null ? '' : num(thr, 1)}" placeholder="seuil" aria-label="Seuil : ${esc(K.t)}"></label><label class="cq-chk"><input type="checkbox" data-c="krioff" data-x="${k}" data-fk="krioff|${k}" ${s && s.off ? 'checked' : ''}><span>Ce n'est pas un indicateur de risque, je le retire</span></label><p>${s ? ic(st === 'ok' ? 'ok' : 'warn', 'xs') : ''}${msg}</p></div>`); }).join('');
};

// ===================================================================== synthèse : une page pour chaque lecteur
/* Le contenu réel de chaque élément : la feuille montre ce que le lecteur recevra, avec les chiffres du dossier. */
function repText(L, k) {
  const id = Object.keys(L.risks).find(r => !CQ.RISKS[r].closed), b = CQ.calc(L.risks[id]), a = b.ok ? CQ.after(L, id) : null, acc = L.acc[id]; const runs = L.aud.order.filter(p => p[2] === 't'); const kr = Object.keys(L.kri).filter(x => !L.kri[x].off);
  const kept = L.ctrl.map(c => low(CQ.CTRL[c].t));
  return { ale: b.ok ? `Sans mesure, ce risque coûte ${eur(b.ale)} par an en moyenne. Avec le plan : ${eur(a.ale)}. Sources jointes : ${['av', 'ef', 'aro'].filter(f => L.pf[`risk|${id}|${f}`]).length} sur 3.` : 'Le risque n\'est pas encore chiffré.',
    ask: L.ctrl.length ? `Nous demandons ${eur(CQ.cost(L))} par an, décision attendue le 21 juin 2027.` : 'Aucune mesure retenue : il n\'y a rien à demander.',
    res: acc ? `Il reste ${eur(acc.ale)} par an. ${CQ.who(acc.by)} l'assume jusqu'au ${DT.fr(acc.until)}.` : 'Personne n\'a encore accepté le risque restant.',
    kri: kr.length ? `Alertes réglées : ${kr.map(x => `${low(CQ.KRI[x].t)} (à partir de ${num(L.kri[x].thr)})`).join(' ; ')}.` : 'Aucun seuil réglé.',
    mes: kept.length ? `Mesures décidées : ${kept.join(' ; ')}. ${runs.length ? `Dernier essai le ${DT.fr(L.today)}.` : 'Aucun essai réalisé.'}` : 'Aucune mesure en place.', own: `Responsable du risque : ${acc ? CQ.who(acc.by) : 'non désigné'}.`,
    vul: 'signkit 0.9.3 laisse la clé dans un fichier temporaire : voici où le lire.', cvss: 'Annexe de 11 pages : 214 failles et leur score.', sup: 'Les noms des deux anciens salariés de Vesperal.' }[k];
}
PAGES.rapport = V => {
  const L = V.L; const pg = (w, t, who) => { const a = L.rep[w]; return card(t, `<div class="cq-sheet"><small>À l'attention de ${esc(who)}</small>${a.length ? `<ul>${a.map(k => `<li>${esc(repText(L, k))}</li>`).join('')}</ul>` : '<p class="cq-dim">Page blanche.</p>'}</div><ul class="cq-chks">${Object.entries(CQ.REP).map(([k, x]) => `<li><label class="cq-chk"><input type="checkbox" data-c="rep" data-x="${w}|${k}" data-fk="rep|${w}|${k}" ${a.includes(k) ? 'checked' : ''}><span>${esc(x)}</span></label></li>`).join('')}</ul>`); };
  return head('Synthèse et envois', 'La direction doit pouvoir décider. L\'assureur doit pouvoir vérifier. Ce ne sont pas les mêmes pages.', btn(L.rep.sent ? 'Remise' : 'Remettre les deux envois', 'repsend', { pri: !L.rep.sent, i: 'send', dis: !!L.rep.sent }))
  + card('Où en est notre gestion du risque ?', `<div class="cq-row2">${fld(`Niveau de rigueur ${en('CSF Tier')}`, sel('mat', 'v', Object.entries(CQ.MATU).map(([k, t]) => [k, `Niveau ${k} : ${t[0]} (${t[1]})`]), L.rep.mat, 'Choisir…', 'Niveau de rigueur'))}<div class="cq-f"><span>Ligne qui le montre</span>${slot(V, 'rep|mat', 'Bilan interne')}</div></div>`)
  + `<div class="cq-two">${pg('int', 'Pour la direction', 'Gérard Blanc et du comité')}${pg('ext', 'Pour l\'assureur', 'notre courtier')}</div>`;
};

PAGES.journal = V => head('Journal', 'Ce que tu as fait dans ce dossier, dans l\'ordre. C\'est cette trace qu\'on relira si une décision est contestée.') + card('', `<div class="cq-tw"><table class="cq-t"><thead><tr><th>Date</th><th>Objet</th><th>Événement</th></tr></thead><tbody>${V.L.log.slice().reverse().map(l => `<tr><td>${DT.fr(l.d)}</td><td>${esc(l.op)}</td><td>${esc(l.msg)}</td></tr>`).join('') || '<tr><td colspan="3" class="cq-dim">Rien pour l\'instant.</td></tr>'}</tbody></table></div>`);

// ===================================================================== et si… : faire varier un chiffre incertain, voir si la décision change
PAGES.etsi = V => {
  const L = V.L, sc = CQ.sc(L), ids = Object.keys(L.risks).filter(r => !CQ.RISKS[r].closed && CQ.calc(L.risks[r]).ok); if (!ids.length) return head('Et si on se trompait ?') + ban('info', `Chiffre un premier risque : cette page fait varier ses trois facteurs. ${btn('Ouvrir le chiffrage', '', { go: 'risques' })}`);
  const id = ids.includes(V.ui.wid) ? V.ui.wid : ids[0], r = L.risks[id], w = V.ui.what[id] = V.ui.what[id] || { av: 100, ef: 100, aro: 100 }; const FN = [['av', 'Valeur en jeu', v => eur(v)], ['ef', 'Part perdue', v => num(v, 1) + ' %'], ['aro', 'Fois par an', v => num(v, 3)]];
  const val = k => { const x = r[k] * w[k] / 100; return k === 'ef' ? Math.min(100, x) : x; }; const c = CQ.calc({ av: val('av'), ef: val('ef'), aro: val('aro') }), b = CQ.calc(r);
  const verdict = x => (x.sle > sc.lim.sle && x.ale > sc.lim.ale ? 'dépasse les deux seuils' : x.sle > sc.lim.sle ? 'dépasse le seuil de perte unique' : x.ale > sc.lim.ale ? 'dépasse le seuil de perte annuelle' : 'reste sous les deux seuils');
  const span = FN.map(([k, t]) => { const lo = CQ.calc(Object.assign({}, r, { [k]: r[k] * 0.5 })).ale, hi = CQ.calc(Object.assign({}, r, { [k]: k === 'ef' ? Math.min(100, r[k] * 2) : r[k] * 2 })).ale; return [t, lo, hi]; }); const mx = Math.max(...span.map(s => s[2]), sc.lim.ale) * 1.08;
  const flip = verdict(c) !== verdict(b);
  return head('Et si on se trompait ?', 'Un chiffre estimé a une marge d\'erreur. Fais-le varier : si la décision change, il faut mieux le mesurer. Sinon, il suffit.')
  + (ids.length > 1 ? `<div class="cq-seg wide" role="group" aria-label="Risque étudié">${ids.map(x => `<button type="button" class="${x === id ? 'on' : ''}" data-a="wid" data-x="${x}" aria-pressed="${x === id}">${x} · ${esc(cut(CQ.RISKS[x].t, 38))}</button>`).join('')}</div>` : '')
  + `<div class="cq-two">${card('Curseurs', FN.map(([k, t, f]) => `<label class="cq-sl"><span>${t}<b>${f(val(k))}</b></span><input type="range" min="25" max="400" step="5" value="${w[k]}" data-w="${id}|${k}" data-fk="w|${id}|${k}" aria-label="${t}, en pourcentage du chiffre retenu"><small>${w[k] === 100 ? 'Chiffre retenu' : `${num(w[k] / 100, 2)} fois le chiffre retenu`}</small></label>`).join('') + btn('Revenir aux chiffres retenus', 'wreset', { x: id, i: 'undo', dis: FN.every(([k]) => w[k] === 100) }))}
    ${card('Effet sur la décision', `<div class="cq-res one"><div><small>Perte unique</small>${gauge(c.sle, sc.lim.sle, 'Perte unique')}</div><div><small>Perte annuelle attendue</small>${gauge(c.ale, sc.lim.ale, 'Perte annuelle attendue')}</div></div>${ban(flip ? 'warn' : 'ok', flip ? `<b>La décision change.</b> Avec les chiffres retenus, le risque ${verdict(b)}. Ici, il ${verdict(c)}. Ce chiffre mérite une meilleure source.` : `<b>La décision tient.</b> Le risque ${verdict(c)}, comme avec les chiffres retenus.`)}`)}</div>`
  + card('Quel chiffre pèse le plus ?', `<svg class="cq-tor" viewBox="0 0 700 150" role="img" aria-label="Perte annuelle si chaque facteur est divisé ou multiplié par deux">${span.map(([t, lo, hi], i) => { const X = v => 150 + v / mx * 520; return `<text x="140" y="${32 + i * 36}" text-anchor="end">${t}</text><rect x="${X(lo)}" y="${18 + i * 36}" width="${Math.max(2, X(hi) - X(lo))}" height="20" rx="4"><title>De ${eur(lo)} à ${eur(hi)}</title></rect><path class="m" d="M${X(b.ale)} ${14 + i * 36}v28"/>`; }).join('')}<path class="l" d="M${150 + sc.lim.ale / mx * 520} 8V122"/><text x="${150 + sc.lim.ale / mx * 520}" y="140" text-anchor="middle">Seuil ${eur(sc.lim.ale)}</text></svg><p class="cq-note">Chaque barre va du chiffre divisé par deux au chiffre multiplié par deux. Comme les trois se multiplient, l'effet est le même tant que la part perdue ne bute pas sur 100 % : la question utile est donc « de combien puis-je me tromper ? ».</p>`);
};

// ===================================================================== cadres de gestion du risque
const FRAMES = [
  { id: 'rmf', t: 'NIST Risk Management Framework', ref: 'SP 800-37 Rév. 2, décembre 2018', who: 'Systèmes d\'information fédéraux américains, et toute organisation qui veut une démarche par système', use: 'Conduire un système de sa préparation à son autorisation, puis le surveiller.', steps: [['Prepare', 'Préparer l\'organisation : rôles, tolérance, mesures communes'], ['Categorize', 'Classer le système selon l\'impact d\'une atteinte'], ['Select', 'Choisir les mesures et les adapter'], ['Implement', 'Les mettre en place et le documenter'], ['Assess', 'Vérifier qu\'elles existent et qu\'elles marchent'], ['Authorize', 'Un responsable accepte le risque restant et autorise l\'usage'], ['Monitor', 'Surveiller en continu et recommencer au besoin']], tip: 'Son étape d\'autorisation ressemble à l\'homologation du cours Analyse de risque.' },
  { id: 's39', t: 'NIST, gestion du risque à trois étages', ref: 'SP 800-39, mars 2011', who: 'Direction, métiers et équipes techniques d\'une même organisation', use: 'Relier la décision de la direction au réglage d\'un serveur.', steps: [['Frame', 'Poser le cadre : hypothèses, contraintes, tolérance, priorités'], ['Assess', 'Apprécier : menaces, vulnérabilités, impact, vraisemblance'], ['Respond', 'Répondre : accepter, éviter, réduire, partager ou transférer'], ['Monitor', 'Surveiller : conformité, efficacité, changements']], tip: 'Les trois étages : l\'organisation, les missions et processus, les systèmes.' },
  { id: 's30', t: 'NIST, guide d\'appréciation du risque', ref: 'SP 800-30 Rév. 1, septembre 2012', who: 'La personne qui mène l\'analyse', use: 'Conduire une appréciation du risque, étape par étape.', steps: [['Prepare', 'But, périmètre, hypothèses, sources'], ['Conduct', 'Menaces, vulnérabilités, vraisemblance, impact, risque'], ['Communicate', 'Donner les résultats à ceux qui décident'], ['Maintain', 'Tenir l\'appréciation à jour']], tip: 'Il distingue les menaces adverses, accidentelles, structurelles et environnementales.' },
  { id: 'csf', t: 'NIST Cybersecurity Framework 2.0', ref: 'CSWP 29, février 2024', who: 'Toute organisation, de toute taille', use: 'Décrire où l\'on en est, où l\'on veut aller, et en parler avec la direction.', steps: [['Govern', 'Gouverner : stratégie, rôles, politique, fournisseurs'], ['Identify', 'Identifier : actifs, risques, améliorations'], ['Protect', 'Protéger'], ['Detect', 'Détecter'], ['Respond', 'Répondre'], ['Recover', 'Rétablir']], tip: 'Ses quatre niveaux (Tiers) décrivent la rigueur des pratiques : Partial, Risk Informed, Repeatable, Adaptive.' },
  { id: 'iso', t: 'ISO 31000 et ISO/IEC 27005', ref: 'ISO 31000:2018 et ISO/IEC 27005:2022', who: 'Entreprises du monde entier', use: 'La première parle de tous les risques. La seconde applique la démarche à l\'information, au service d\'ISO/IEC 27001.', steps: [['Contexte', 'But, périmètre, critères d\'acceptation'], ['Appréciation', 'Identifier, analyser, évaluer'], ['Traitement', 'Choisir, planifier, faire accepter le reste'], ['Suivi et échanges', 'Communiquer, enregistrer, surveiller, revoir']], tip: 'ISO/IEC 27001 est la norme que l\'on certifie. Ni ISO 31000 ni ISO/IEC 27005 ne donnent un certificat à l\'entreprise.' },
  { id: 'cob', t: 'COBIT', ref: 'COBIT 2019, publié par ISACA', who: 'Direction, audit interne, direction informatique', use: 'Gouverner l\'informatique : séparer ce que la direction oriente de ce que les équipes gèrent. Le risque a sa place des deux côtés.', steps: [['Gouvernance', 'Évaluer, orienter, surveiller'], ['Management', 'Planifier, construire, exploiter, mesurer']], tip: 'Utile pour parler de responsabilités, moins pour régler un pare-feu.' },
  { id: 'sab', t: 'SABSA', ref: 'Méthode de l\'institut SABSA', who: 'Architectes de sécurité', use: 'Partir des objectifs de l\'entreprise et les traduire, couche après couche, jusqu\'aux composants. Chaque mesure remonte à un besoin.', steps: [['Pourquoi', 'Le besoin métier et le risque'], ['Quoi et comment', 'Les services et mécanismes qui y répondent'], ['Avec quoi', 'Les composants et leur exploitation']], tip: 'La question clé : quel besoin de l\'entreprise justifie cette mesure ?' },
  { id: 'pci', t: 'PCI DSS', ref: 'Version 4.0.1, juin 2024', who: 'Quiconque stocke, traite ou transmet des données de carte, et ceux qui peuvent en affecter la sécurité', use: 'Une norme contractuelle et précise. Elle dit quoi faire pour les données de carte, et demande une analyse de risque ciblée pour certains rythmes de contrôle.', steps: [['Périmètre', 'Savoir où passent les données de carte'], ['Exigences', 'Appliquer les douze familles d\'exigences'], ['Preuve', 'Auto-évaluation ou audit, selon le volume']], tip: 'Ne pas toucher à la carte réduit le périmètre : c\'est ce qu\'on obtient en évitant la saisie manuelle.' },
  { id: 'hip', t: 'HIPAA, règle de sécurité', ref: 'Droit américain, cité par le programme 2027', who: 'Acteurs de santé américains et leurs sous-traitants', use: 'Elle impose une analyse de risque sur les données de santé électroniques. Aurora n\'y est pas soumise.', steps: [['Analyser', 'Risques et vulnérabilités des données de santé électroniques'], ['Réduire', 'Des mesures raisonnables et adaptées'], ['Revoir', 'Suivre l\'activité et réévaluer']], tip: 'Programme 2027 : ce cadre ne figure pas dans le programme 2024 pour ce point.' },
];
PAGES.cadres = V => {
  const f = FRAMES.find(x => x.id === V.ui.frame) || FRAMES[0]; const n = f.steps.length, R = 92, cx = 130, cy = 124; const st = Math.min(V.ui.fstep || 0, n - 1);
  const arc = f.steps.map((s, i) => { const a = -Math.PI / 2 + i / n * 2 * Math.PI; return `<g class="st ${i === st ? 'on' : ''}" data-a="fstep" data-x="${i}" role="button" tabindex="0" aria-label="${esc(s[0])}" transform="translate(${cx + R * Math.cos(a)},${cy + R * Math.sin(a)})"><circle r="19"/><text y="5" text-anchor="middle">${i + 1}</text></g>`; }).join('');
  return head('Cadres de gestion du risque', 'Ils ne se concurrencent pas : chacun répond à une question différente. Révisions vérifiées en décembre 2026.')
  + `<div class="cq-split"><div class="cq-als">${FRAMES.map(x => `<button type="button" class="cq-al ${x.id === f.id ? 'on' : ''}" data-a="frame" data-x="${x.id}" aria-pressed="${x.id === f.id}"><span>${esc(x.t)}</span></button>`).join('')}</div>
    <div>${card(esc(f.t), `<p class="cq-dim">${esc(f.ref)}</p><dl class="cq-dl"><dt>À quoi il sert</dt><dd>${esc(f.use)}</dd><dt>À qui</dt><dd>${esc(f.who)}</dd></dl><div class="cq-wheel"><svg viewBox="0 0 260 250" role="group" aria-label="Étapes de ${esc(f.t)}"><circle class="tr" cx="${cx}" cy="${cy}" r="${R}"/>${arc}</svg><div><small>Étape ${st + 1} sur ${n}</small><b>${esc(f.steps[st][0])}</b><p>${esc(f.steps[st][1])}</p></div></div>${ban('info', esc(f.tip))}`)}</div></div>`;
};

// ===================================================================== lexique anglais-français : l'examen n'existe pas en français
const LEX = [
  ['accountability', 'obligation de rendre des comptes', 'Une seule personne en répond. Ne se délègue pas, contrairement à la tâche.', '1.9'],
  ['annualized loss expectancy (ALE)', 'perte annuelle attendue', 'Perte unique × fréquence annuelle.', '1.9'],
  ['annualized rate of occurrence (ARO)', 'fréquence annuelle', 'Nombre moyen d\'événements par an. Une fois tous les vingt ans : 0,05.', '1.9'],
  ['asset value (AV)', 'valeur en jeu', 'Ce que vaut l\'actif pour l\'organisation, pas seulement son prix d\'achat.', '1.9'],
  ['attack tree', 'arbre d\'attaque', 'But au sommet, façons d\'y arriver en dessous, reliées par ET et OU.', '1.10'],
  ['avoid', 'éviter', 'Renoncer à l\'activité qui crée le risque.', '1.9'],
  ['compensating control', 'mesure compensatoire', 'Remplace une mesure prévue par une protection comparable.', '1.9'],
  ['control', 'mesure de sécurité', 'Faux ami : un « control » n\'est pas une vérification, c\'est ce qui protège.', '1.9'],
  ['control assessment', 'évaluation d\'une mesure', 'Vérifier qu\'elle est en place, qu\'elle marche et qu\'elle produit l\'effet voulu.', '1.9'],
  ['corrective control', 'mesure corrective', 'Répare ou remet en service après l\'événement.', '1.9'],
  ['counterfeit', 'contrefaçon', 'Copie vendue comme un produit d\'origine.', '1.11'],
  ['countermeasure, safeguard', 'contre-mesure, protection', 'Deux mots proches de « control ».', '1.9'],
  ['cybersecurity insurance', 'assurance cyber', 'Partage une partie des pertes financières. Ne réduit pas la probabilité.', '1.9'],
  ['data flow diagram (DFD)', 'schéma de flux de données', 'Entités, traitements, stockages et flux, avec les frontières de confiance.', '1.10'],
  ['detective control', 'mesure détective', 'Signale qu\'un événement a lieu ou a eu lieu. Le programme écrit « detection ».', '1.9'],
  ['deterrent control', 'mesure dissuasive', 'Fait renoncer. Usage courant, absent de la liste du programme.', '1.9'],
  ['directive control', 'mesure directive', 'Une consigne qui dit quoi faire. Usage des manuels, absent du programme.', '1.9'],
  ['DREAD', 'notation des menaces en cinq critères', 'Classe des menaces déjà trouvées. STRIDE, lui, aide à les trouver.', '1.10'],
  ['evidence', 'preuve, élément probant', 'Faux ami : ce qui prouve, pas ce qui est évident.', '1.9'],
  ['exposure factor (EF)', 'part perdue', 'Pourcentage de la valeur perdu lors d\'un événement.', '1.9'],
  ['implant', 'implant, élément ajouté en secret', 'Composant ou code placé dans un vrai produit.', '1.11'],
  ['inherent risk', 'risque inhérent', 'Avant de compter l\'effet des mesures.', '1.9'],
  ['key risk indicator (KRI)', 'indicateur de risque', 'Prévient que le risque monte, avant le problème.', '1.9'],
  ['likelihood', 'vraisemblance', 'La chance que l\'événement arrive, sur une échelle ou en chiffre.', '1.9'],
  ['minimum security requirements', 'exigences minimales de sécurité', 'Le plancher demandé à tout fournisseur d\'un même niveau.', '1.11'],
  ['mitigate', 'réduire', 'Baisser la fréquence ou les conséquences.', '1.9'],
  ['physically unclonable function (PUF)', 'fonction physique non clonable', 'Empreinte née des petits défauts de fabrication d\'une puce.', '1.11'],
  ['policy', 'politique', 'Faux ami : la règle décidée par la direction, pas l\'action publique.', '1.9'],
  ['preventive control', 'mesure préventive', 'Empêche l\'événement ou le rend plus rare.', '1.9'],
  ['product tampering', 'altération d\'un produit', 'Modification d\'un vrai produit entre l\'usine et toi.', '1.11'],
  ['provenance', 'provenance', 'L\'histoire d\'un produit : qui l\'a fait, qui l\'a eu, qui l\'a modifié.', '1.11'],
  ['qualitative analysis', 'analyse qualitative', 'Des niveaux : faible, moyen, élevé.', '1.9'],
  ['quantitative analysis', 'analyse quantitative', 'Des montants et des fréquences.', '1.9'],
  ['recovery control', 'mesure de récupération', 'Rétablit le service après l\'événement. Souvent rangée avec « corrective ».', '1.9'],
  ['residual risk', 'risque résiduel', 'Ce qui reste une fois les mesures en place.', '1.9'],
  ['risk appetite', 'appétence au risque', 'Ce que l\'on accepte de courir, en général, pour atteindre ses objectifs.', '1.9'],
  ['risk maturity modeling', 'modèle de maturité du risque', 'Une échelle pour savoir où l\'on en est et quoi améliorer.', '1.9'],
  ['risk owner', 'propriétaire du risque', 'Celui qui décide du traitement et assume le reste.', '1.9'],
  ['risk register', 'registre des risques', 'La liste tenue à jour : risque, décision, propriétaire, date.', '1.9'],
  ['risk tolerance', 'tolérance au risque', 'La limite mesurable, pour un objectif donné.', '1.9'],
  ['root of trust', 'racine de confiance', 'Le composant auquel on se fie par construction, et qui vérifie les autres.', '1.11'],
  ['safety', 'sûreté des personnes', 'Faux ami : protéger la vie et la santé. « Security » protège contre la malveillance.', '1.9'],
  ['service level requirements (SLR)', 'niveaux de service exigés', 'Le besoin chiffré, avant de signer le contrat.', '1.11'],
  ['single loss expectancy (SLE)', 'perte unique', 'Valeur en jeu × part perdue.', '1.9'],
  ['software bill of materials (SBOM)', 'nomenclature logicielle', 'La liste des composants d\'un logiciel et de leurs liens.', '1.11'],
  ['standard', 'standard, règle obligatoire', 'Faux ami : dans les documents internes, c\'est une exigence, pas un usage habituel.', '1.9'],
  ['supply chain risk management (SCRM)', 'gestion du risque des fournisseurs', 'De la matière première à la mise au rebut, sous-traitants compris.', '1.11'],
  ['third-party assessment', 'évaluation d\'un tiers', 'Vérifier un fournisseur, avant puis pendant le contrat.', '1.11'],
  ['threat', 'menace', 'Ce qui peut causer un dommage.', '1.9'],
  ['threat modeling', 'modélisation des menaces', 'Chercher sur un dessin ce qui peut mal tourner, avant de construire.', '1.10'],
  ['transfer, share', 'transférer, partager', 'Faire porter une partie des conséquences à un autre. On en répond toujours.', '1.9'],
  ['trust boundary', 'frontière de confiance', 'L\'endroit où une donnée change de niveau de confiance.', '1.10'],
  ['vulnerability', 'vulnérabilité', 'La faiblesse que la menace utilise.', '1.9'],
];
PAGES.lexique = V => {
  const ui = V.ui, q = CQ.util.norm(ui.lq), pt = ui.lpt; const rows = LEX.filter(r => (!pt || r[3] === pt) && (!q || CQ.util.norm(r.join(' ')).includes(q)));
  return head('Lexique anglais-français', 'L\'examen n\'existe pas en français. Cache une colonne et retrouve l\'autre.')
  + `<div class="cq-find">${ic('search')}<input type="search" data-u="lq" data-fk="lq" value="${esc(ui.lq)}" placeholder="Un mot, en français ou en anglais" aria-label="Chercher dans le lexique" autocomplete="off"><b>${rows.length}</b></div>
    <div class="cq-lexb"><div class="cq-seg" role="group" aria-label="Point du programme">${[['', 'Tout'], ['1.9', '1.9 Risque'], ['1.10', '1.10 Menaces'], ['1.11', '1.11 Fournisseurs']].map(([k, t]) => `<button type="button" class="${pt === k ? 'on' : ''}" data-a="lpt" data-x="${k}" aria-pressed="${pt === k}">${t}</button>`).join('')}</div><div class="cq-seg" role="group" aria-label="Colonne cachée">${[['', 'Tout voir'], ['fr', 'Cacher le français'], ['en', 'Cacher l\'anglais']].map(([k, t]) => `<button type="button" class="${ui.lhide === k ? 'on' : ''}" data-a="lhide" data-x="${k}" aria-pressed="${ui.lhide === k}">${t}</button>`).join('')}</div></div>`
  + (rows.length ? `<ul class="cq-lex">${rows.map(r => { const shown = !ui.lhide || ui.lshow === r[0]; const hid = '<span class="cq-hid">Montrer</span>'; return `<li><button type="button" data-a="lshow" data-x="${esc(r[0])}" aria-expanded="${shown}"><b lang="en">${ui.lhide === 'en' && !shown ? hid : esc(r[0])}</b><span>${ui.lhide === 'fr' && !shown ? hid : esc(r[1])}</span></button><p>${ui.lhide === 'en' && !shown ? '' : esc(r[2])}</p></li>`; }).join('')}</ul>` : ban('info', 'Aucun terme ne correspond.'));
};

// ===================================================================== recherche dans tout le dossier
function search(V, q) {
  const n = CQ.util.norm(q), L = V.L, sc = CQ.sc(L), out = []; if (n.length < 2) return out;
  sc.docs.forEach(d => { const D = CQ.DOCS[d]; if (CQ.util.norm(D.t + ' ' + D.from).includes(n)) out.push(['Pièce', D.t, 'gdoc', d]); D.lines.forEach(t => { if (CQ.util.norm(t).includes(n)) out.push([D.t, t, 'gdoc', d]); }); });
  (sc.risks || []).forEach(r => { if (CQ.util.norm(r + ' ' + CQ.RISKS[r].t).includes(n)) out.push(['Risque ' + r, CQ.RISKS[r].t, 'gpage', sc.pages.includes('risques') ? 'risques' : 'plan']); });
  (sc.ctrl || []).forEach(c => { if (CQ.util.norm(c + ' ' + CQ.CTRL[c].t).includes(n)) out.push(['Mesure ' + c, CQ.CTRL[c].t, 'gpage', 'plan']); });
  (sc.aud || []).forEach(k => { if (CQ.util.norm(k + ' ' + CQ.AUD[k].t).includes(n)) out.push(['Mesure de sécurité ' + k, CQ.AUD[k].t, 'gpage', 'audit/' + k]); });
  if (sc.pages.includes('regle')) Object.values(CQ.SUP).forEach(s => { if (CQ.util.norm(s.t + ' ' + s.d).includes(n)) out.push(['Fournisseur', `${s.t} : ${low(s.d)}`, 'gpage', 'regle']); });
  (sc.prod || []).forEach(p => { if (CQ.util.norm(CQ.PROD[p].t).includes(n)) out.push(['Produit', CQ.PROD[p].t, 'gpage', 'nomen']); });
  FRAMES.forEach(f => { if (CQ.util.norm(f.t + ' ' + f.ref).includes(n)) out.push(['Cadre', f.t, 'gframe', f.id]); });
  LEX.forEach(r => { if (CQ.util.norm(r[0] + ' ' + r[1]).includes(n)) out.push(['Lexique', `${r[0]} : ${r[1]}`, 'glex', r[0]]); });
  return out.slice(0, 9);
}

// ===================================================================== registre : une ligne par risque, avec qui en répond
PAGES.registre = V => {
  const L = V.L, sc = CQ.sc(L), ids = Object.keys(L.risks); const hasPlan = sc.pages.includes('plan');
  const rows = ids.map(id => { const R = CQ.RISKS[id], b = CQ.calc(L.risks[id]), a = b.ok && hasPlan && !R.closed ? CQ.after(L, id) : null, acc = L.acc[id]; const pr = ['av', 'ef', 'aro'].filter(f => L.pf[`risk|${id}|${f}`]).length;
    return `<tr class="${R.closed ? 'off' : ''}"><td><span class="cq-id">${id}</span></td><td>${esc(R.t)}<small class="cq-dim">${esc(R.a)}</small></td><td class="r">${b.sle == null ? '—' : eur(b.sle)}</td><td class="r">${b.ok ? eur(b.ale) : '—'}</td><td class="r">${a ? eur(a.ale) : '—'}</td><td>${R.closed ? esc(R.closed) : L.opt[id] ? esc(CQ.OPTS[L.opt[id]][0]) : hasPlan ? pill('À décider', 'warn') : '—'}</td><td>${acc ? `${esc(CQ.who(acc.by))}<small class="cq-dim">jusqu'au ${DT.fr(acc.until)}</small>` : '—'}</td><td>${R.closed || sc.given ? '—' : `${pr} / 3`}</td></tr>`; }).join('');
  const open = ids.filter(id => !CQ.RISKS[id].closed && CQ.calc(L.risks[id]).ok); const byAle = open.slice().sort((x, y) => CQ.calc(L.risks[y]).ale - CQ.calc(L.risks[x]).ale), bySle = open.slice().sort((x, y) => CQ.calc(L.risks[y]).sle - CQ.calc(L.risks[x]).sle);
  const rank = (t, arr, f) => `<div><h3>${t}</h3><ol class="cq-rank">${arr.map(id => { const v = CQ.calc(L.risks[id])[f]; return `<li><span class="cq-id">${id}</span><i style="width:${Math.round(100 * v / Math.max(CQ.calc(L.risks[arr[0]])[f], 1))}%"></i><b>${eur(v)}</b></li>`; }).join('')}</ol></div>`;
  return head('Registre des risques', `Une ligne par risque ${en('risk register')}. C'est la mémoire des décisions : qui, combien, jusqu'à quand.`)
  + card('Risques suivis', `<div class="cq-tw"><table class="cq-t"><thead><tr><th></th><th>Risque</th><th class="r">Perte unique</th><th class="r">Perte annuelle</th><th class="r">Après le plan</th><th>Décision</th><th>Accepté par</th><th>Preuves</th></tr></thead><tbody>${rows}</tbody></table></div>`)
  + (byAle.length > 1 ? card('Deux façons de classer', `<div class="cq-two flat">${rank('Par perte annuelle attendue', byAle, 'ale')}${rank('Par perte unique', bySle, 'sle')}</div><p class="cq-note">${byAle[0] === bySle[0] ? 'Les deux classements mettent le même risque en tête.' : 'Le premier change selon le classement. Un risque rare et ruineux disparaît d\'une moyenne : regarde toujours les deux.'}</p>`) : '');
};

// ===================================================================== plans mis de côté, pour comparer avant de choisir
function savedPlans(V) {
  const L = V.L, sc = CQ.sc(L); const cur = { on: L.ctrl.slice(), opt: Object.assign({}, L.opt) }; const all = [['Plan en cours', cur, null]].concat((L.saved || []).map((s, i) => [`Plan gardé ${i + 1}`, s, i]));
  const met = s => { const X = Object.assign({}, L, { ctrl: s.on, opt: s.opt }); const ids = Object.keys(L.risks); return { cost: CQ.cost(X), ale: CQ.totalAle(X), sle: Math.max(...ids.map(r => CQ.after(X, r).sle)), neg: s.on.filter(c => CQ.value(X, c).val < 0) }; };
  return card('Comparer plusieurs plans', `<div class="cq-tw"><table class="cq-t"><thead><tr><th></th><th>Mesures</th><th class="r">Coût annuel</th><th class="r">Perte annuelle restante</th><th class="r">Plus forte perte unique</th><th>Mesures à perte</th><th></th></tr></thead><tbody>${all.map(([t, s, i]) => { const m = met(s); return `<tr><td><b>${t}</b></td><td>${s.on.length ? s.on.map(c => pill(c)).join(' ') : 'Aucune'}</td><td class="r ${m.cost > sc.budget ? 'ko' : ''}">${eur(m.cost)}</td><td class="r ${m.ale > sc.target ? 'ko' : ''}">${eur(m.ale)}</td><td class="r ${m.sle > sc.lim.sle ? 'ko' : ''}">${eur(m.sle)}</td><td>${m.neg.length ? m.neg.join(', ') : 'Aucune'}</td><td>${i == null ? '' : `${btn('Reprendre', 'pload', { x: i })} ${btn('', 'pdel', { x: i, i: 'trash', title: 'Oublier ce plan', cls: 'ghost' })}`}</td></tr>`; }).join('')}</tbody></table></div>`, { right: btn('Garder ce plan', 'psave', { i: 'plus', dis: !L.ctrl.length || (L.saved || []).length >= 3 }) });
}

// ===================================================================== grille nature × fonction : ce que l'on a, ce qui manque
function gridCtl(V) {
  const L = V.L, ids = CQ.sc(L).aud; if (ids.length < 3) return ''; const fs = Object.entries(CQ.FUN), ns = Object.entries(CQ.NAT);
  return card('Vue d\'ensemble', `<div class="cq-tw"><table class="cq-t cq-grid"><thead><tr><th></th>${fs.map(([, t]) => `<th>${esc(t[0])}<small>${en(t[1])}</small></th>`).join('')}</tr></thead><tbody>${ns.map(([n, t]) => `<tr><th scope="row">${esc(t[0])}<small>${en(t[1])}</small></th>${fs.map(([f]) => { const here = ids.filter(k => L.aud.ctl[k].nat === n && L.aud.ctl[k].fun === f); return `<td>${here.map(k => { const c = L.aud.ctl[k].concl; return `<button type="button" class="cq-gc ${c}" data-go="audit/${k}" title="${esc(CQ.AUD[k].t)}">${k}</button>`; }).join('')}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div><p class="cq-note">Une case vide n'est pas une faute. Une fonction entière vide pose question : si tout est préventif, qui verra l'attaque qui passe ?</p>`);
}

// ===================================================================== fenêtre de confirmation
const modalHTML = m => `<div class="cq-ov" data-a="mno"></div><div class="cq-modal" role="dialog" aria-modal="true" aria-labelledby="cqmt"><header><h2 id="cqmt">${esc(m.t)}</h2></header><div class="cq-mb">${m.b}</div><footer>${btn('Annuler', 'mno', { cls: 'ghost' })}${btn(m.ok, 'myes', { pri: true }).replace('<button', '<button data-autofocus')}</footer></div>`;
const ask = (V, t, b, ok, fn) => { V.ui.modal = { t, b, ok, fn }; V.paint(); };

// ===================================================================== actions (clics)
const ACT = {
  burger: V => { const open = V.ui.nav == null ? (V.root.clientWidth || 1200) >= 1000 : V.ui.nav; V.ui.nav = !open; if (V.ui.nav && V.root.classList.contains('narrow')) V.ui.dock = false; V.paint(); },
  dock: (V, x, el) => { const open = !!V.root.querySelector('.cq-dock'); V.ui.dock = !open; if (!open && V.root.classList.contains('narrow')) V.ui.nav = false; if (V.L.ui.route === 'pieces') { V.go('home'); return; } V.paint(); },
  scrim: V => { V.ui.nav = false; V.ui.dock = false; V.paint(); },
  doc: (V, id) => { V.ui.doc = id; V.paint(); },
  take: (V, ref) => { V.act('hand.take', { ref }); if (V.L.hand && V.root.classList.contains('narrow') && V.root.querySelector('.cq-dock')) V.ui.dock = false; },
  drophand: V => V.act('hand.drop', {}),
  drop: (V, slot) => { if (!V.L.hand) { if (!V.root.querySelector('.cq-dock') && V.L.ui.route !== 'pieces') { V.ui.dock = true; V.paint(); } V.toast('Prends d\'abord une ligne : dans les pièces, ou dans un résultat affiché sur la page.', 'info'); return; } V.act('proof.set', { slot }, 'Preuve posée.'); },
  undrop: (V, slot) => V.act('proof.del', { slot }),
  peek10: V => { if (CQ.sc(V.L).pages.includes('rejeu')) { V.go('rejeu'); return; } const y = CQ.years(V.L, null); ask(V, 'Dix ans sans aucune mesure', `<p>Pertes cumulées : <b>${eur(y.total)}</b>.</p><ul class="cq-ev">${y.rows.filter(r => r.ev.length).map(r => `<li><b>An ${r.y}</b><span>${[...new Set(r.ev.map(e => e[0]))].map(id => `${esc(CQ.RISKS[id].t)}${r.ev.filter(e => e[0] === id).length > 1 ? ' (deux fois)' : ''}`).join('<br>')} : ${eur(r.sum)}</span></li>`).join('')}</ul><p class="cq-note">Le tirage est écrit d'avance. Dans la vraie vie, l'événement rare peut tomber dès la première année.</p>`, 'Compris', () => V.act('replay', {})); },
  replay: V => V.act('replay', {}),
  accept: (V, id) => { const f = V.ui.f, a = V.L.acc[id] || {}; V.act('acc.set', { id, by: f['acc-' + id] != null ? f['acc-' + id] : a.by, until: f['unt-' + id] || a.until }, 'Acceptation enregistrée.'); },
  run: (V, p) => V.act('aud.run', { p }), audreset: V => ask(V, 'Recommencer la campagne ?', '<p>Tes vérifications et les constats posés seront effacés. Les fiches restent remplies.</p>', 'Recommencer', () => V.act('aud.reset', {})),
  fix: (V, id) => { const f = V.ui.f, x = V.L.aud.fix[id] || {}; V.act('aud.fix', { id, who: f['fw-' + id] != null ? f['fw-' + id] : x.who, due: f['fd-' + id] || x.due }, 'Correction confiée.'); },
  card: (V, c) => { V.ui.mit = null; V.ui.card = V.ui.card === c ? null : c; V.ui.pick = null; V.paint(); }, uncard: (V, c) => V.act('dfd.card', { c }),
  mit: (V, m) => { V.ui.card = null; V.ui.pick = null; V.ui.mit = V.ui.mit === m ? null : m; V.paint(); }, unmit: (V, id) => V.act('dfd.mit', { id, el: 'P1', on: false }),
  wid: (V, id) => { V.ui.wid = id; V.paint(); }, wreset: (V, id) => { V.ui.what[id] = { av: 100, ef: 100, aro: 100 }; V.paint(); },
  frame: (V, id) => { V.ui.frame = id; V.ui.fstep = 0; V.L.ui.frame = id; if (V.ctx.changed) V.ctx.changed(); V.paint(); }, fstep: (V, i) => { V.ui.fstep = +i; V.paint(); },
  lpt: (V, k) => { V.ui.lpt = k; V.paint(); }, lhide: (V, k) => { V.ui.lhide = k; V.ui.lshow = null; V.L.ui.hide = k; if (V.ctx.changed) V.ctx.changed(); V.paint(); }, lshow: (V, t) => { V.ui.lshow = V.ui.lshow === t ? null : t; V.paint(); },
  gdoc: (V, d) => { V.ui.gq = ''; V.ui.doc = d; V.ui.dock = true; if (V.L.ui.route === 'pieces') V.go('home'); else V.paint(); }, gpage: (V, r) => { V.ui.gq = ''; V.go(r); }, gframe: (V, id) => { V.ui.gq = ''; V.ui.frame = id; V.ui.fstep = 0; V.go('cadres'); }, glex: (V, t) => { V.ui.gq = ''; V.ui.lq = t; V.ui.lpt = ''; V.ui.lhide = ''; V.go('lexique'); },
  psave: V => V.act('plan.save', {}, 'Plan gardé.'), pload: (V, i) => V.act('plan.load', { i: +i }, 'Plan repris.'), pdel: (V, i) => V.act('plan.del', { i: +i }),
  noaim: V => { V.ui.card = null; V.ui.mit = null; V.paint(); },
  el: (V, e) => { if (V.ui.mit) { const id = V.ui.mit; if (V.act('dfd.mit', { id, el: e })) V.ui.mit = null; V.ui.pick = e; V.paint(); return; } V.ui.pick = V.ui.pick === e && !V.ui.card ? null : e; V.paint(); },
  letter: (V, l) => { const c = V.ui.card; if (!c) return; if (V.act('dfd.card', { c, el: V.ui.pick, l })) V.ui.card = null; V.paint(); },
  dfdreplay: V => V.act('dfd.replay', {}, 'Cas rejoués.'),
  unit: (V, u) => { V.ui.unit = u; V.paint(); }, check: (V, c) => V.act('lot.check', { u: V.ui.unit, c }), xreset: V => V.act('lot.xreset', {}),
  polreplay: V => V.act('pol.replay', {}),
  cri: (V, a) => { const C = CQ.CRI[a]; if (C.bad || ['cont', 'borne', 'port', 'dep'].includes(a)) ask(V, C.t + ' ?', '<p>Cette décision se voit : elle touche les abonnés, les entrées ou les appareils. Confirme-la si tu en es sûr.</p>', 'Confirmer', () => V.act('cri.do', { a })); else V.act('cri.do', { a }); },
  night: V => V.act('cri.night', {}), crireset: V => V.act('cri.reset', {}),
  repsend: V => V.act('rep.send', {}, 'Les deux envois sont remis.'),
  mno: V => { V.ui.modal = null; V.paint(); }, myes: V => { const m = V.ui.modal; V.ui.modal = null; m.fn(); V.paint(); },
};
// ===================================================================== actions (changements de champ)
const CHG = {
  src: (V, doc, t) => V.act('src.set', { doc, why: t.value }),
  risk: (V, x, t) => { const [id, f] = x.split('|'); V.act('risk.set', { id, f, v: t.value }); }, over: (V, id, t) => V.act('risk.over', { id, v: t.value }),
  ctrl: (V, id, t) => V.act('ctrl.toggle', { id, on: t.checked }), renon: (V, id, t) => V.act('ctrl.renon', { id, why: t.value }), opt: (V, id, t) => V.act('opt.set', { id, v: t.value }),
  aud: (V, x, t) => { const [id, f] = x.split('|'); V.act('aud.set', { id, f, v: t.value }); }, credit: (V, id, t) => V.act('aud.credit', { id, on: t.checked }), smpk: (V, x, t) => V.act('aud.sample', { k: t.value }), smpn: (V, x, t) => V.act('aud.sample', { n: t.value }),
  zone: (V, el, t) => V.act('dfd.zone', { el, z: t.value }), dacc: (V, c, t) => V.act('dfd.accept', { c, by: t.value }), tree: (V, id) => V.act('tree.toggle', { id }),
  verd: (V, u, t) => V.act('lot.verdict', { u, v: t.value }), orig: (V, k, t) => V.act('lot.orig', { k, v: t.value }), seal: (V, u, t) => V.act('lot.seal', { u, on: t.checked }), lotact: (V, a, t) => V.act('lot.act', { a, on: t.checked }),
  flag: (V, x) => { const [f, k] = x.split('|'); V.act('pol.flag', { f, t: k }); }, req: (V, x, t) => { const [k, r] = x.split('|'); V.act('pol.req', { t: k, r, v: t.value }); }, rev: (V, k, t) => V.act('pol.rev', { t: k, v: t.value }),
  st: (V, p, t) => V.act('st.set', { p, v: t.value }), kri: (V, k, t) => V.act('kri.set', { k, thr: t.value }), krioff: (V, k, t) => V.act('kri.set', t.checked ? { k, off: true } : { k, thr: '' }),
  rep: (V, x) => { const [w, k] = x.split('|'); V.act('rep.toggle', { w, k }); }, mat: (V, x, t) => V.act('rep.mat', { v: t.value }),
};
CQ.dfdSVG = dfdSVG; CQ.balance = balance;
})(typeof window !== 'undefined' ? window : globalThis);


/* Uptime · Principes et modèles (certification CISSP) — console « Banc de conception sûre ».
   Le cadre (barre, menu, fil d'Ariane, recherche, reprise du focus) vient de la console de btsconcevoir, copié puis adapté.
   Sommaire : composants ; menu par mission ; montage ; moniteur de référence (tableau, verdict, matrice, fuites, étiquettes) ;
   audit ; plan ; budget ; démarrage mesuré ; cycle de vie ; note de décision ; fiches et lexique.
   Toute modification passe par X.act, puis ctx.changed(). */
(function (G) {
'use strict';
const X = G.CIPR, M = X.M; const { esc, norm, num, eur, long } = X.util;

// ===================================================================== petits composants
const P = d => `<path d="${d}"/>`;
const IC = {
  home: P('M3 11 12 4l9 7') + P('M5 10v10h14V10'), doc: P('M6 3h8l4 4v14H6z') + P('M14 3v4h4M9 12h6M9 16h6'), search: '<circle cx="11" cy="11" r="6"/>' + P('m20 20-4.5-4.5'), eye: P('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z') + '<circle cx="12" cy="12" r="3"/>',
  pen: P('M4 20h4L19 9l-4-4L4 16z'), swap: P('M4 8h14l-3-3M20 16H6l3 3'), lock: '<rect x="5" y="11" width="14" height="9" rx="2"/>' + P('M8 11V8a4 4 0 0 1 8 0v3'), tag: P('M3 12V4h8l10 10-7 7z') + '<circle cx="7.5" cy="8.5" r="1.2"/>', flow: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="12" r="2.5"/><circle cx="5" cy="18" r="2.5"/>' + P('M7.5 7 16.6 11M7.5 17l9.1-4'),
  layers: P('m12 3 9 5-9 5-9-5z') + P('m3 13 9 5 9-5'), coin: '<circle cx="12" cy="12" r="9"/>' + P('M15 8.5a4 4 0 1 0 0 7M7 11h6M7 13.5h5'), chip: '<rect x="7" y="7" width="10" height="10" rx="1"/>' + P('M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4'), loop: P('M20 11a8 8 0 1 0-2 6') + P('M20 5v6h-6'),
  check: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), err: '<circle cx="12" cy="12" r="9"/>' + P('m9 9 6 6M15 9l-6 6'), warn: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), info: '<circle cx="12" cy="12" r="9"/>' + P('M12 11v6M12 7.5h.01'), play: P('M7 5v14l11-7z'), book: P('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z') + P('M4 19V5'),
  menu: P('M4 6h16M4 12h16M4 18h16'), right: P('m9 6 6 6-6 6'), up: P('m6 15 6-6 6 6'), down: P('m6 9 6 6 6-6'), plus: P('M12 5v14M5 12h14'), minus: P('M5 12h14'), team: '<circle cx="9" cy="8" r="3"/>' + P('M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6') + P('M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6'), clock: '<circle cx="12" cy="12" r="9"/>' + P('M12 7v5l3 2'), flag: P('M5 21V4h11l-2 4 2 4H5'), list: P('M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01'), mail: '<rect x="3" y="5" width="18" height="14" rx="2"/>' + P('m4 7 8 6 8-6'), scale: P('M12 4v16M7 20h10M5 7h14') + P('M5 7l-3 7h6zM19 7l-3 7h6z'),
};
const ic = (n, c = '') => `<svg class="cip-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const btn = (t, a, o = {}) => `<button type="button" class="cip-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" data-a="${a}" ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.on != null ? `aria-pressed="${!!o.on}"` : ''}>${o.i ? ic(o.i) : ''}<span>${t}</span></button>`;
const ibtn = (i, a, x, title, o = {}) => `<button type="button" class="cip-ib" data-a="${a}" data-x="${esc(x)}" title="${esc(title)}" aria-label="${esc(title)}" ${o.dis ? 'disabled' : ''}>${ic(i)}</button>`;
const pill = (t, k = '') => `<span class="cip-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="cip-ban ${k}" role="${k === 'ko' ? 'alert' : 'status'}">${ic(k === 'ok' ? 'check' : k === 'ko' ? 'err' : k === 'wa' ? 'warn' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="cip-card ${o.cls || ''}">${t ? `<header><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="cip-cb">${body}</div></section>`;
const kpi = (label, val, sub, k = '') => `<div class="cip-kpi ${k}"><small>${label}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const sel = (opts, cur, attrs, empty) => `<select ${attrs}>${empty != null ? `<option value="">${esc(empty)}</option>` : ''}${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(cur == null ? '' : cur) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
const fld = (l, h, o = {}) => `<label class="cip-f ${o.cls || ''}"><span>${l}</span>${h}${o.help ? `<em>${o.help}</em>` : ''}</label>`;
const head = (t, sub, right = '') => `<div class="cip-hd"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right ? `<div class="cip-tools">${right}</div>` : ''}</div>`;
const empty = (t, s) => `<div class="cip-empty">${ic('info')}<b>${t}</b><span>${s}</span></div>`;
const LOGO = '<svg class="cip-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="7" fill="currentColor" opacity=".2"/><path d="M8 10h16M8 16h16M8 22h16M16 7v18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const radios = (name, act, x, opts, cur) => `<div class="cip-radios" role="radiogroup" aria-label="${esc(name)}">${opts.map(([v, t]) => `<label class="${String(v) === String(cur == null ? '' : cur) ? 'on' : ''}"><input type="radio" name="${esc(act + x)}" data-c="${act}" data-x="${esc(x)}" value="${esc(v)}" ${String(v) === String(cur == null ? '' : cur) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>`;

// ===================================================================== menu : pages ouvertes à chaque mission
const T = X.TITLES = { home: ['Vue d\'ensemble', 'home'], docs: ['Documents', 'mail'], releves: ['Relevés et constats', 'list'], essais: ['Incidents rejoués', 'play'], moniteur: ['Moniteur', 'lock'], etiquettes: ['Étiquettes', 'tag'], fuites: ['Fuites et besoins', 'flow'], enquete: ['Journal de l\'affaire', 'clock'], couches: ['Barrières', 'layers'], pannes: ['Pannes', 'warn'], taches: ['Qui fait quoi', 'team'], controles: ['Contrôles', 'coin'], preuves: ['Preuves', 'check'], ecarts: ['Risques acceptés', 'flag'], annee: ['Une année de plus', 'loop'], demarrage: ['Démarrage mesuré', 'chip'], memoire: ['Mémoire et clés', 'lock'], etapes: ['Les neuf étapes', 'loop'], calendrier: ['Avant l\'ouverture', 'clock'], porte: ['Autorisation', 'flag'], note: ['Note de décision', 'doc'], banc: ['Banc d\'essai libre', 'play'], principes: ['Principes', 'layers'], modeles: ['Modèles', 'scale'], operations: ['Opérations certifiées', 'check'], partage: ['Partage avec le fournisseur', 'team'], lexique: ['Lexique', 'book'] };
const WORK = X.WORK = { 1: ['docs', 'releves', 'essais'], 2: ['docs', 'couches', 'pannes', 'taches'], 3: ['docs', 'enquete', 'moniteur', 'fuites'], 4: ['docs', 'etiquettes', 'moniteur', 'fuites'], 5: ['docs', 'controles', 'preuves', 'ecarts', 'annee'], 6: ['docs', 'demarrage', 'memoire'], 7: ['docs', 'etapes', 'calendrier', 'porte'], 8: ['docs', 'etiquettes', 'moniteur', 'fuites', 'couches', 'releves', 'demarrage', 'porte'] };
const REF = ['banc', 'principes', 'modeles', 'operations', 'partage', 'lexique'];
const allowed = (L, p) => p === 'home' || p === 'note' || REF.includes(p) || WORK[L.n].includes(p);
const TOPIC = { 1: 'Audit du prototype', 2: 'Plan de protection', 3: 'Le montant publié', 4: 'La liste des billets', 5: 'Exigences et budget', 6: 'Trois serveurs au réveil', 7: 'Le dossier d\'ouverture', 8: 'Dernière ligne droite' };
const badge = (L, p) => { const n = p === 'docs' ? X.docsOf(L.n).filter(d => !L.rd[d.id]).length : 0; return n ? `<em class="cip-nb" aria-label="${n} non lus">${n}</em>` : ''; };
const PAGES = X.PAGES = {}, CHG = X.CHG = {}, ACT = X.CACT = {}, LIVE = X.LIVE = {};
const crumb = (p, s) => p === 'docs' && X.DOCS[s] ? X.DOCS[s].t : p === 'demarrage' && X.SRV[s] ? X.SRV[s].n : p === 'principes' && X.PRIN[s] ? X.PRIN[s][1] : '';

// ===================================================================== montage
X.mount = (el, ctx) => {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { toasts: [], nav: null, gq: '', f: {}, sel: { toy: {}, mon: {} }, ax: {} }; let down = false, pend = false, alive = true, wait = 0;
  const root = document.createElement('div'); root.className = 'cip-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  const emit = () => ctx.setUrl && ctx.setUrl(ctx.url ? ctx.url(L.ui.route) : L.ui.route);
  V.go = r => { L.ui.route = r; ui.gq = ''; const [p, s] = r.split('/'); if (p === 'docs' && s) try { X.act(L, 'read', { id: s }); } catch (e) { /* document d'une autre mission */ } draw(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.cip-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, okMsg, quiet) => { let r; try { r = X.act(L, op, a); } catch (e) { if (!e.use) console.error(e); V.toast(esc(e.message), 'ko'); V.paint(); return undefined; } if (okMsg) V.toast(okMsg, 'ok'); ctx.changed && ctx.changed(); if (!quiet) V.paint(); return r === undefined ? true : r; };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts = ui.toasts.slice(-2).concat(t); toasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); if (alive) toasts(); }, k === 'ko' ? 7000 : 3600); };
  function toasts() { const t = root.querySelector('.cip-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="cip-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'check' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  const item = (p, cur) => `<button type="button" class="cip-ni ${cur === p ? 'on' : ''}" data-go="${p}" ${cur === p ? 'aria-current="page"' : ''}>${ic(T[p][1])}<span>${esc(T[p][0])}</span>${badge(L, p)}</button>`;
  const navHTML = cur => `<div class="cip-pj"><small>Mission ${L.n}</small><b>${TOPIC[L.n]}</b></div>${item('home', cur)}<p>Travailler</p>${WORK[L.n].map(p => item(p, cur)).join('')}${item('note', cur)}<p>S'exercer et vérifier</p>${REF.map(p => item(p, cur)).join('')}`;
  function results() {
    const q = norm(ui.gq); if (q.length < 2) return ''; const out = [];
    X.docsOf(L.n).forEach(d => { if (norm(d.t + ' ' + d.b + ' ' + (d.ph || []).map(p => p[1]).join(' ')).includes(q)) out.push(['Document', d.t, 'docs/' + d.id]); });
    Object.entries(X.PRIN).forEach(([k, p]) => { if (norm(p.join(' ')).includes(q)) out.push(['Principe', `${p[1]} (${p[0]})`, 'principes/' + k]); });
    LEX.forEach(([a, b]) => { if (norm(a + ' ' + b).includes(q)) out.push(['Lexique', `${a} : ${b}`, 'lexique']); });
    [...WORK[L.n], ...REF].forEach(p => { if (norm(T[p][0]).includes(q)) out.push(['Page', T[p][0], p]); });
    return `<div class="cip-res">${out.slice(0, 7).map(([k, t, go]) => `<button type="button" data-go="${esc(go)}"><small>${k}</small>${esc(t)}</button>`).join('') || '<p>Aucun résultat.</p>'}</div>`;
  }
  // espace insécable devant « : ; ? ! » et à l'intérieur des guillemets français
  const glue = () => { const it = document.createTreeWalker(root, 4); let t; while ((t = it.nextNode())) if (!/^(TEXTAREA|CODE|OPTION)$/.test(t.parentNode.tagName) && / [:;?!»]|« /.test(t.data)) t.data = t.data.replace(/ ([:;?!»])/g, ' $1').replace(/« /g, '« '); };
  function draw() {
    if (!alive) return; const ae = document.activeElement; let fs = null, s0 = null;
    if (ae && root.contains(ae) && ae.dataset) { const k = ['c', 'a', 'go'].find(z => ae.dataset[z]); fs = ae.id ? '#' + ae.id : k ? `[data-${k}="${ae.dataset[k]}"]${ae.dataset.x ? `[data-x="${ae.dataset.x}"]` : ''}${ae.type === 'radio' ? `[value="${ae.value}"]` : ''}` : null; try { s0 = ae.selectionStart; } catch (e) { /* champ sans sélection */ } }
    const old = [...root.querySelectorAll('[data-sc]')].map(n => [n.dataset.sc, n.scrollLeft, n.scrollTop]);
    const w = root.clientWidth || 1200, nar = w < 860; root.classList.toggle('nar', nar); root.classList.toggle('tiny', w < 560);
    const nav = ui.nav == null ? !nar : ui.nav; let [p, sub] = L.ui.route.split('/'); if (!PAGES[p] || !allowed(L, p)) { p = 'home'; sub = ''; }
    let page; try { page = PAGES[p](V, sub); } catch (e) { console.error(e); page = ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)); }
    const c = crumb(p, sub);
    root.innerHTML = `<header class="cip-top"><button type="button" class="cip-ib" data-a="burger" aria-label="Afficher ou masquer le menu" aria-expanded="${nav}">${ic('menu')}</button><button type="button" class="cip-brand" data-go="home">${LOGO}<b>Banc de conception sûre</b></button>
      <div class="cip-gs">${ic('search')}<input id="cip-gs" type="search" data-gs value="${esc(ui.gq)}" placeholder="Rechercher" aria-label="Rechercher dans la console" autocomplete="off"><div class="cip-gsr">${results()}</div></div><span class="cip-date">${ic('clock')}<span>${esc(long(L.day))}</span></span></header>
      <div class="cip-body ${nav ? '' : 'nonav'}"><nav class="cip-nav" aria-label="Pages" data-sc="nav">${navHTML(p)}</nav>${nar && nav ? '<div class="cip-scrim" data-a="burger"></div>' : ''}<main class="cip-main" data-sc="main"><div class="cip-pg pg-${p}">${p === 'home' ? '' : `<nav class="cip-crumb" aria-label="Fil d'Ariane"><button type="button" data-go="home">${esc(TOPIC[L.n])}</button>${ic('right')}${c ? `<button type="button" data-go="${p}">${esc(T[p][0])}</button>${ic('right')}<b>${esc(c)}</b>` : `<b>${esc(T[p][0])}</b>`}</nav>`}${page}</div></main></div><div class="cip-toasts" aria-live="polite"></div>`;
    glue(); toasts(); old.forEach(([k, x, y]) => { const n = root.querySelector(`[data-sc="${k}"]`); if (n) { n.scrollLeft = x; n.scrollTop = y; } });
    if (fs) { let n = null; try { n = root.querySelector(fs); } catch (e) { /* sélecteur vide */ } if (n) { n.focus({ preventScroll: true }); try { if (s0 != null) n.setSelectionRange(s0, s0); } catch (e) { /* idem */ } } }
  }
  // on attend la fin du clic avant de redessiner, pour ne pas retirer un bouton sous le doigt
  V.paint = () => { if (down) { pend = true; return; } if (!wait) wait = setTimeout(() => { wait = 0; if (down) pend = true; else draw(); }, 0); };
  const onDown = () => { down = true; }, onUp = () => setTimeout(() => { down = false; if (pend) { pend = false; draw(); } }, 0);
  root.addEventListener('pointerdown', onDown); document.addEventListener('pointerup', onUp); document.addEventListener('pointercancel', onUp);
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'), g = e.target.closest('[data-go]');
    if (a && root.contains(a) && !a.disabled) { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a); return; } }
    if (g && root.contains(g)) { e.preventDefault(); if (root.classList.contains('nar')) ui.nav = false; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (t.dataset.gs != null) { ui.gq = t.value; const r = root.querySelector('.cip-gsr'); if (r) r.innerHTML = results(); } else if (t.dataset.live) LIVE[t.dataset.live](V, t.dataset.x, t); });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.c && CHG[t.dataset.c]) CHG[t.dataset.c](V, t.dataset.x, t); });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.gq) { ui.gq = ''; draw(); } else if (ui.nav && root.classList.contains('nar')) { ui.nav = false; draw(); } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.gs != null) { const b = root.querySelector('.cip-gsr [data-go]'); if (b) b.click(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && !e.target.type) { e.preventDefault(); if (e.target.dataset.a) ACT[e.target.dataset.a](V, e.target.dataset.x, e.target); else if (e.target.dataset.go) V.go(e.target.dataset.go); }
  });
  let ro = null; try { ro = new ResizeObserver(() => { if ((root.clientWidth < 860) !== root.classList.contains('nar') || (root.clientWidth < 560) !== root.classList.contains('tiny')) draw(); }); ro.observe(root); } catch (e) { /* navigateur ancien */ }
  { const [p, s] = L.ui.route.split('/'); if (p === 'docs' && s && X.DOCS[s] && X.DOCS[s].n.includes(L.n)) L.rd[s] = 1; }
  draw(); emit();
  return { go: r => { L.ui.route = r; draw(); emit(); }, destroy() { alive = false; document.removeEventListener('pointerup', onUp); document.removeEventListener('pointercancel', onUp); if (ro) ro.disconnect(); } };
};
ACT.burger = V => { const open = V.root.querySelector('[data-a=burger]').getAttribute('aria-expanded') === 'true'; V.ui.nav = !open; V.paint(); };

// ===================================================================== vue d'ensemble et documents
const ASK = {
  1: ['Quel principe cette ligne viole-t-elle, et quelle correction supprime la cause ?', 'Un constat s\'ouvre sur une ligne précise. Une ligne saine n\'en mérite aucun.'], 2: ['Que se passe-t-il quand une barrière cède, ou quand un service tombe ?', 'La console rejoue les attaques et les pannes sur ton plan.'],
  3: ['Par où le montant est-il passé, et quelle règle l\'aurait arrêté ?', 'Le journal est complet. Une tentative refusée n\'a rien laissé sortir.'], 4: ['À quoi peut-on se fier, et qui a le droit d\'y toucher ?', 'Ici, personne ne craint une divulgation. On craint une donnée fausse.'],
  5: ['Qu\'est-ce qu\'on protège, avec quoi, et qui accepte le reste ?', 'L\'enveloppe ne suffit pas à tout. C\'est normal.'], 6: ['Qu\'est-ce qui a changé au démarrage, et quelqu\'un l\'avait-il prévu ?', 'Une mesure différente n\'est ni une panne ni une preuve d\'attaque : c\'est une question.'],
  7: ['Quelle phrase prouve que l\'étape est tenue ?', 'Une affirmation n\'est pas une preuve, même au passé composé.'], 8: ['Qu\'est-ce qui doit être réglé avant lundi, et qu\'est-ce qui peut attendre ?', 'Cinq dossiers, un seul système.'],
};
const status = L => { // avancement affiché sans dire si les choix sont bons
  const D = L.mon, o = [];
  if (WORK[L.n].includes('releves')) o.push(['Constats ouverts', Object.keys(L.con).length, 'releves']);
  if (L.n === 1) o.push(['Incidents rejoués', `${Object.keys(L.rep).length} sur 4`, 'essais']);
  if (WORK[L.n].includes('couches')) o.push(['Effort engagé', `${X.effort(L)} sur ${X.PLAN[L.n].cap}`, 'couches']);
  if (L.n === 2) o.push(['Pannes décidées', `${Object.values(L.pl.fail).filter(v => v != null).length} sur 3`, 'pannes'], ['Tâches attribuées', `${Object.values(L.pl.duty).filter(Boolean).length} sur 4`, 'taches']);
  if (D) o.push(['Règles actives', Object.keys(D.r).filter(k => D.r[k]).length, 'moniteur'], ['Dernière recherche', !L.hunt ? 'Jamais' : L.hunt === X.monSig(L) ? 'À jour' : 'Périmée', 'fuites']);
  if (L.n === 3) o.push(['Lignes retenues', L.inv.li.length, 'enquete']);
  if (L.n === 5) { const c = X.cost(L); o.push(['Dépense', eur(c.eur), 'controles'], ['Travail', `${c.day} jours`, 'controles'], ['Exigences sans contrôle', X.left(L).length, 'ecarts']); }
  if (WORK[L.n].includes('demarrage')) o.push(['Serveurs tranchés', `${Object.values(L.bt.srv).filter(b => b.dec).length} sur ${X.srvs(L).length}`, 'demarrage']);
  if (L.n === 7) o.push(['Étapes jugées', `${Object.values(L.cy.st).filter(v => v != null).length} sur 9`, 'etapes'], ['Jours planifiés', `${X.calendar(L).reduce((a, x) => x.end, 0)} sur ${X.CAPA}`, 'calendrier']);
  if (L.n >= 7) o.push(['Autorisation', L.gate.dec ? 'Rédigée' : 'À écrire', 'porte']);
  return o;
};
PAGES.home = V => {
  const L = V.L, unread = X.docsOf(L.n).filter(d => !L.rd[d.id]);
  return `<div class="cip-hero"><p>${esc(long(L.day))}</p><h1>${ASK[L.n][0]}</h1><span>${ASK[L.n][1]}</span></div><div class="cip-kpis">${status(L).map(([a, b, go]) => `<button type="button" class="cip-kpi" data-go="${go}"><small>${a}</small><b>${b}</b></button>`).join('')}</div>` +
    card('Pour commencer', `<ol class="cip-steps">${WORK[L.n].map(p => `<li><button type="button" data-go="${p}">${ic(T[p][1])}<span><b>${esc(T[p][0])}</b>${esc(HINT[p] || '')}</span>${ic('right')}</button></li>`).join('')}</ol>`) +
    (unread.length ? card('À lire', `<ul class="cip-mails">${unread.map(d => `<li><button type="button" data-go="docs/${d.id}">${ic('mail')}<span><b>${esc(d.t)}</b>${esc(X.WHO[d.from])}</span></button></li>`).join('')}</ul>`) : '');
};
const HINT = { docs: 'Ce qu\'on te demande, et ce qu\'on sait.', releves: 'Clique sur une ligne pour ouvrir un constat.', essais: 'Rejoue un incident avec tes corrections.', moniteur: 'Un sujet, un objet, un geste : le moniteur répond et explique.', etiquettes: 'Donne un niveau à chaque élément, et dis pourquoi.', fuites: 'Tous les trajets possibles de l\'information, et le travail qui doit rester possible.', enquete: 'Coche les lignes par lesquelles le montant est passé.', couches: 'Pose des barrières, puis rejoue les attaques.', pannes: 'Ce qui se passe quand un service ne répond plus.', taches: 'Quatre gestes, plusieurs personnes.', controles: 'Un catalogue, une enveloppe, sept exigences.', preuves: 'Comment saura-t-on que le contrôle marche ?', ecarts: 'Ce que tu laisses, qui l\'accepte, et jusqu\'à quand.', annee: 'Douze mois rejoués avec ton choix.', demarrage: 'Mesurer, comparer, vérifier, décider.', memoire: 'Protections de la mémoire, et place de la clé maîtresse.', etapes: 'Du premier entretien à la destruction des données.', calendrier: 'Quinze jours ouvrés, pas un de plus.', porte: 'Ce que la propriétaire du système va signer.' };
PAGES.docs = (V, id) => {
  const L = V.L, D = X.docsOf(L.n), d = D.find(x => x.id === id);
  const list = `<ul class="cip-mails">${D.map(x => `<li><button type="button" class="${x.id === id ? 'on' : ''} ${L.rd[x.id] ? '' : 'new'}" data-go="docs/${x.id}">${ic('mail')}<span><b>${esc(x.t)}</b>${esc(X.WHO[x.from])}</span></button></li>`).join('')}</ul>`;
  const body = d ? `<article class="cip-doc"><header><h1>${esc(d.t)}</h1><p>${esc(X.WHO[d.from])}</p></header>${d.b}${d.ph ? `<ul class="cip-ph">${d.ph.map(([, t]) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</article>` : empty('Choisis un document', 'Les documents non lus portent un point.');
  return `<div class="cip-two docs">${card('Documents', list)}<div>${body}</div></div>`;
};

// ===================================================================== moniteur de référence
const world = (V, w) => w === 'toy' ? V.L.toy : V.L.mon;
const lines = (t, n) => { const o = ['']; t.split(' ').forEach(m => { const c = o[o.length - 1]; if ((c + ' ' + m).trim().length > n && c) o.push(m); else o[o.length - 1] = (c + ' ' + m).trim(); }); return o; };
/* Le tableau : une bande par niveau, les sujets à gauche, les objets à droite, le dernier geste au milieu.
   Un cran en haut d'un sujet rappelle son habilitation quand sa session est plus basse. */
const board = (V, w) => {
  const D = world(V, w), s = V.ui.sel[w], ax = V.ui.ax[w] || (V.L.n === 4 && w === 'mon' ? 'i' : 'c'), LV = D.ax[ax], lv = z => z[ax]; const last = D.log[D.log.length - 1];
  const H = 46; let y = 8; const pos = { s: {}, o: {} }; let bands = '', chips = '';
  for (let l = LV.length - 1; l >= 0; l--) {
    const A = Object.keys(D.s).filter(k => lv(D.s[k]) === l), B = Object.keys(D.o).filter(k => lv(D.o[k]) === l), h = Math.max(1, A.length, B.length) * H + 14;
    bands += `<rect class="band b${l}" x="4" y="${y}" width="752" height="${h}" rx="8"/><text class="lv" x="380" y="${y + 19}">${esc(LV[l])}</text>`;
    A.forEach((k, i) => { pos.s[k] = y + 7 + i * H + H / 2; }); B.forEach((k, i) => { pos.o[k] = y + 7 + i * H + H / 2; }); y += h + 6;
  }
  const chip = (kind, k) => {
    const z = D[kind][k], yy = pos[kind][k], x = kind === 's' ? 14 : 516, on = s[kind] === k, cats = kind === 's' ? (z.kk || z.k) : z.k; const extra = kind === 'o' ? D.info[k].filter(q => q !== 'o:' + k) : D.know[k]; const bad = kind === 'o' && extra.some(q => q[0] === 'o' && !M.dom(z, D.o[q.slice(2)]));
    const sub = kind === 's' ? z.f : cats.length ? cats.join(', ') : ''; const low = kind === 's' && ax === 'c' && z.c < z.max;
    return `<g class="ch ${kind} ${on ? 'on' : ''}" data-a="pickZ" data-x="${w}|${kind}|${k}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${kind === 's' ? 'Sujet' : 'Objet'} ${esc(z.n)}, ${esc(LV[lv(z)])}${cats.length ? ', ' + esc(cats.join(', ')) : ''}"><rect x="${x}" y="${yy - 20}" width="230" height="40" rx="${kind === 's' ? 20 : 6}"/><text class="n" x="${x + 16}" y="${yy + (sub || low ? -2 : 5)}">${esc(z.n)}</text>${sub || low ? `<text class="s" x="${x + 16}" y="${yy + 13}">${esc(low ? 'habilité ' + D.ax.c[z.max] : sub)}${kind === 's' && cats.length ? ' · ' + esc(cats.join(', ')) : ''}</text>` : ''}${extra.length ? `<g class="dot ${bad ? 'bad' : ''}"><circle cx="${x + 212}" cy="${yy}" r="10"/><text x="${x + 212}" y="${yy + 4}">${extra.length}</text></g>` : ''}${z.t ? `<text class="tr" x="${x + 196}" y="${yy + 5}">✓</text>` : ''}</g>`;
  };
  Object.keys(D.s).forEach(k => { chips += chip('s', k); }); Object.keys(D.o).forEach(k => { chips += chip('o', k); });
  let arrow = '';
  if (last && pos.s[last.s] && pos.o[last.o]) { const y1 = pos.s[last.s], y2 = pos.o[last.o], a = last.op === 'r' ? [514, y2, 248, y1] : [248, y1, 514, y2], mx = 381, my = (y1 + y2) / 2, dx = a[2] - a[0], dy = a[3] - a[1], n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n; const tip = (x, yy, u, v) => `<path class="tip" d="M${x} ${yy}L${x - u * 12 - v * 6} ${yy - v * 12 + u * 6}L${x - u * 12 + v * 6} ${yy - v * 12 - u * 6}z"/>`; arrow = `<g class="ar ${last.ok ? 'ok' : 'ko'}"><line x1="${a[0]}" y1="${a[1]}" x2="${a[2] - ux * 8}" y2="${a[3] - uy * 8}"/>${last.ok ? tip(a[2], a[3], ux, uy) + (last.op === 'm' ? tip(a[0], a[1], -ux, -uy) : '') : `<circle cx="${mx}" cy="${my}" r="13"/><path class="x" d="M${mx - 5} ${my - 5}l10 10M${mx + 5} ${my - 5}l-10 10"/>`}</g>`; }
  return `<div class="cip-bd" data-sc="bd${w}"><svg viewBox="0 0 760 ${y + 4}" role="group" aria-label="Sujets à gauche, objets à droite, rangés par niveau"><g>${bands}</g>${arrow}${chips}</svg></div><p class="cip-leg"><span class="s">sujet</span><span class="o">objet</span><span class="d">nombre d'informations venues d'ailleurs</span></p>`;
};
const verdict = (V, w) => {
  const D = world(V, w), l = D.log[D.log.length - 1]; if (!l) return empty('Aucun geste pour l\'instant', 'Choisis un sujet et un objet sur le tableau, puis un geste.');
  const T0 = M.tests({ ...D, r: Object.fromEntries(Object.keys(M.RULES).map(k => [k, l.rules.includes(k)])), hist: { ...D.hist, [l.s]: D.hist[l.s].filter(o => o !== l.o) } }, l.s, l.o, l.op, { c: l.c, k: l.kk });
  return `<div class="cip-vd ${l.ok ? 'ok' : 'ko'}" aria-live="polite"><h3>${ic(l.ok ? 'check' : 'err')}${l.ok ? 'Accordé' : 'Refusé'} : ${esc(D.s[l.s].n)} veut ${M.OPS[l.op]} « ${esc(D.o[l.o].n)} »</h3><ul>${T0.map(t => `<li class="${t.on ? t.ok ? 'ok' : 'ko' : 'off'}">${ic(t.on ? t.ok ? 'check' : 'err' : 'minus')}<div><b>${M.RULES[t.id][0]}</b> <em lang="en">${esc(M.RULES[t.id][1])}</em><span>${esc(t.t)}${t.on ? '' : t.ok ? ' Règle inactive.' : ' Règle inactive : elle aurait refusé.'}</span></div></li>`).join('')}</ul></div>`;
};
const rulesPanel = (V, w, keys) => { const D = world(V, w); return `<div class="cip-rules">${keys.map(k => `<label class="${D.r[k] ? 'on' : ''}"><input type="checkbox" role="switch" data-c="rule" data-x="${w}|${k}" ${D.r[k] ? 'checked' : ''} ${k === 'ds' || (w === 'mon' && k === 'ss') ? 'disabled' : ''}><i aria-hidden="true"></i><span><b>${M.RULES[k][0]}</b><em lang="en">${esc(M.RULES[k][1])}</em></span></label>`).join('')}</div>`; };
const RK = { 3: ['ds', 'ss', 'star', 'strong'], 4: ['ds', 'is', 'istar'], 8: ['ds', 'ss', 'star', 'is', 'istar'], toy: ['ds', 'ss', 'star', 'strong', 'is', 'istar', 'wall'] };
const picked = (V, w) => {
  const D = world(V, w), s = V.ui.sel[w], S = D.s[s.s], O = D.o[s.o]; const org = q => q[0] === 'o' ? D.o[q.slice(2)].n : D.s[q.slice(2)].n;
  const sess = S && D.ax.c.length > 1 ? `<div class="cip-ses">${fld('Session de ' + esc(S.n), sel(D.ax.c.slice(0, S.max + 1).map((t, i) => [i, t]), S.c, `data-c="ses" data-x="${w}|${s.s}"`))}${S.k.length ? `<label class="cip-ck"><input type="checkbox" data-c="sesk" data-x="${w}|${s.s}" ${(S.kk || S.k).length ? 'checked' : ''}><span>Avec la catégorie ${esc(S.k.join(', '))}</span></label>` : ''}</div>` : '';
  const kn = S && D.know[s.s].length ? `<p>Cette session a lu : ${D.know[s.s].map(q => esc(org(q))).join(', ')}.</p>` : ''; const ex = O ? D.info[s.o].filter(q => q !== 'o:' + s.o) : [];
  return `<div class="cip-pk"><div class="who"><span>${S ? esc(S.n) : 'Choisis un sujet'}</span>${ic('swap')}<span>${O ? esc(O.n) : 'Choisis un objet'}</span></div><div class="cip-acts">${[['r', 'Lire', 'eye'], ['w', 'Écrire', 'pen'], ['m', 'Modifier', 'swap']].map(([o, t, i]) => btn(t, 'try', { x: w + '|' + o, i, dis: !S || !O })).join('')}</div>${sess}${kn}${ex.length ? `<p>« ${esc(O.n)} » contient maintenant des informations de : ${ex.map(q => esc(org(q))).join(', ')}.</p>` : ''}</div>`;
};
const matrix = (V, w) => { const D = world(V, w), O = Object.keys(D.o); return `<div class="cip-tw"><table class="cip-t mx"><thead><tr><th scope="col">Session en cours</th>${O.map(o => `<th scope="col">${esc(D.o[o].n)}</th>`).join('')}</tr></thead><tbody>${Object.keys(D.s).map(s => `<tr><th scope="row">${esc(D.s[s].n)}<small>${esc(M.lab(D, { c: D.s[s].c, k: D.s[s].kk || D.s[s].k }))}</small></th>${O.map(o => { const r = M.decide(D, s, o, 'r').ok, q = M.decide(D, s, o, 'w').ok; return `<td class="${r || q ? 'y' : ''}">${r ? '<b>lire</b>' : ''}${q ? '<b>écrire</b>' : ''}${r || q ? '' : '<span>rien</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`; };
const journal = (D, n = 12) => D.log.length ? `<div class="cip-tw"><table class="cip-t"><thead><tr><th scope="col">N°</th><th scope="col">Heure</th><th scope="col">Sujet</th><th scope="col">Session</th><th scope="col">Geste</th><th scope="col">Objet</th><th scope="col">Résultat</th></tr></thead><tbody>${D.log.slice(-n).reverse().map(l => `<tr><td>${l.n}</td><td>${esc(l.at || '—')}</td><td>${esc(D.s[l.s].n)}</td><td>${esc(M.lab(D, { c: l.c, k: l.kk }))}</td><td>${M.OPS[l.op]}</td><td>${esc(D.o[l.o].n)}</td><td>${l.ok ? pill('Accordé', 'ok') : pill('Refusé', 'ko')} ${l.ok ? '' : l.by.map(k => M.RULES[k][0]).join(', ')}</td></tr>`).join('')}</tbody></table></div>` : empty('Journal vide', 'Chaque geste, accordé ou refusé, laisse une ligne.');
const monitor = (V, w) => {
  const D = world(V, w), ax = V.ui.ax[w] || (V.L.n === 4 && w === 'mon' ? 'i' : 'c'), two = D.ax.c.length > 1 && (w === 'toy' || V.L.n === 8), tab = V.ui['tab' + w] || 'v';
  return `${two ? `<div class="cip-seg" role="group" aria-label="Échelle affichée">${[['c', 'Confidentialité'], ['i', 'Intégrité']].map(([k, t]) => `<button type="button" data-a="axis" data-x="${w}|${k}" aria-pressed="${ax === k}">${t}</button>`).join('')}</div>` : ''}<div class="cip-mon"><div>${card('', board(V, w) + picked(V, w))}</div><div>${card('Verdict', verdict(V, w))}${card('Règles actives', rulesPanel(V, w, RK[w === 'toy' ? 'toy' : V.L.n]))}</div></div>` +
    card(`<span class="cip-seg in">${[['v', 'Matrice des droits effectifs'], ['j', 'Journal']].map(([k, t]) => `<button type="button" data-a="mtab" data-x="${w}|${k}" aria-pressed="${tab === k}">${t}</button>`).join('')}</span>`, tab === 'v' ? matrix(V, w) : journal(D), { right: w === 'toy' ? btn('Remettre à zéro', 'clear', { x: w, i: 'loop' }) : '' });
};
const toyLabel = V => { const D = V.L.toy, o = V.ui.sel.toy.o; if (!o) return ''; const z = D.o[o]; return card(`Étiquette de « ${esc(z.n)} »`, `<div class="cip-row">${fld('Confidentialité', sel(D.ax.c.map((t, i) => [i, t]), z.c, `data-c="tlab" data-x="${o}|c"`))}${fld('Intégrité', sel(D.ax.i.map((t, i) => [i, t]), z.i, `data-c="tlab" data-x="${o}|i"`))}${D.cats.map(k => `<label class="cip-ck"><input type="checkbox" data-c="tcat" data-x="${o}|${k}" ${z.k.includes(k) ? 'checked' : ''}><span>${esc(k)}</span></label>`).join('')}</div>`); };
PAGES.banc = V => head('Banc d\'essai libre', 'Un petit monde pour essayer sans rien casser. Tout le monde y a tous les droits : seules les règles que tu actives refusent.') + monitor(V, 'toy') + toyLabel(V);
PAGES.moniteur = V => head('Moniteur', V.L.n === 4 ? 'L\'échelle est ici celle de l\'intégrité : à quel point peut-on se fier à cet élément ?' : 'Chaque geste passe par ici. Le moniteur répond, dit pourquoi, et l\'écrit.') + (V.L.n === 3 ? ban('info', 'Active une règle, puis va dans « Journal de l\'affaire » rejouer la journée. Le journal des preuves n\'est jamais modifié : tes essais s\'y ajoutent.') : '') + monitor(V, 'mon');
ACT.pickZ = (V, x) => { const [w, k, id] = x.split('|'); const s = V.ui.sel[w]; s[k] = s[k] === id ? null : id; V.paint(); };
ACT.try = (V, x) => { const [w, op] = x.split('|'), s = V.ui.sel[w]; V.act('act', { w, s: s.s, o: s.o, op }); };
ACT.axis = (V, x) => { const [w, k] = x.split('|'); V.ui.ax[w] = k; V.paint(); }; ACT.mtab = (V, x) => { const [w, k] = x.split('|'); V.ui['tab' + w] = k; V.paint(); }; ACT.clear = (V, w) => V.act('clear', { w }, 'Le banc est remis à zéro.');
CHG.rule = (V, x, t) => { const [w, k] = x.split('|'); V.act('rule', { w, k, on: t.checked }); };
CHG.ses = (V, x, t) => { const [w, s] = x.split('|'); const D = world(V, w), S = D.s[s]; V.act('ses', { w, s, c: t.value, cats: (S.kk || S.k).length > 0 }, `Nouvelle session : ${esc(S.n)} travaille au niveau ${esc(D.ax.c[t.value])}.`); };
CHG.sesk = (V, x, t) => { const [w, s] = x.split('|'); V.act('ses', { w, s, c: world(V, w).s[s].c, cats: t.checked }); };
CHG.tlab = (V, x, t) => { const [id, f] = x.split('|'); V.act('lab', { w: 'toy', kind: 'o', id, f, v: t.value }); };
CHG.tcat = (V, x, t) => { const [id, k] = x.split('|'), z = V.L.toy.o[id]; V.act('lab', { w: 'toy', kind: 'o', id, f: 'k', v: t.checked ? z.k.concat(k) : z.k.filter(q => q !== k) }); };

// étiquettes : le niveau, les catégories, et le motif
PAGES.etiquettes = V => {
  const L = V.L, D = L.mon, E = X.EDIT[L.n], conf = L.n === 8; const row = (kind, id) => {
    const z = D[kind][id], lab = t => `aria-label="${esc(t + ' de ' + z.n)}"`;
    return `<tr><th scope="row">${esc(z.n)}<small>${kind === 's' ? esc(z.f) : 'objet'}</small></th>${conf ? `<td>${kind === 'o' ? sel(D.ax.c.map((t, i) => [i, t]), z.c, `data-c="lab" data-x="o|${id}|c" ${lab('Confidentialité')}`) : esc(D.ax.c[z.max])}</td><td>${kind === 'o' ? D.cats.map(k => `<label class="cip-ck"><input type="checkbox" data-c="cat" data-x="${id}|${k}" ${z.k.includes(k) ? 'checked' : ''}><span>${esc(k)}</span></label>`).join('') : '—'}</td>` : ''}<td>${sel(D.ax.i.map((t, i) => [i, t]), z.i, `data-c="lab" data-x="${kind}|${id}|i" ${lab('Intégrité')}`)}</td>${L.n === 4 ? `<td>${sel(Object.entries(X.MOT), L.mot[id], `data-c="mot" data-x="${id}" ${lab('Motif')}`, 'Pourquoi ce niveau ?')}</td>` : ''}</tr>`;
  };
  const progs = Object.keys(D.s).filter(k => /^svc-/.test(D.s[k].n) || (L.n === 4 && k === 'antoine')); const cur = progs.find(k => D.s[k].t) || '';
  return head('Étiquettes', L.n === 4 ? 'Au départ, tout est marqué « Critique » : c\'est comme ne rien marquer. Donne un niveau, puis la raison.' : 'Kinéris a posé ces étiquettes un vendredi. Compare-les au document de Solène.') +
    card('Éléments à classer', `<div class="cip-tw"><table class="cip-t"><thead><tr><th scope="col">Élément</th>${conf ? '<th scope="col">Confidentialité</th><th scope="col">Catégories</th>' : ''}<th scope="col">Intégrité</th>${L.n === 4 ? '<th scope="col">Motif</th>' : ''}</tr></thead><tbody>${E.o.map(o => row('o', o)).join('')}${E.s.map(s => row('s', s)).join('')}</tbody></table></div>`) +
    card('Sujet de confiance', `<p>Un <b lang="en">trusted subject</b> est exempté d'une règle, parce que son travail l'exige. On lui fait confiance à la place de la règle : il doit donc être court, relu et surveillé. Un seul par système, si possible.</p>${radios('Sujet de confiance', 'trust', '', [['', 'Personne']].concat(progs.map(k => [k, `${D.s[k].n} (${D.s[k].f})`])), cur)}`);
};
CHG.lab = (V, x, t) => { const [kind, id, f] = x.split('|'); V.act('lab', { w: 'mon', kind, id, f, v: t.value }); };
CHG.cat = (V, x, t) => { const [id, k] = x.split('|'), z = V.L.mon.o[id]; V.act('lab', { w: 'mon', kind: 'o', id, f: 'k', v: t.checked ? z.k.concat(k) : z.k.filter(q => q !== k) }); };
CHG.mot = (V, id, t) => V.act('mot', { id, v: t.value });
CHG.trust = (V, x, t) => { const D = V.L.mon; if (t.value) V.act('lab', { w: 'mon', kind: 's', id: t.value, f: 't', v: true }); else { const k = Object.keys(D.s).find(s => D.s[s].t); if (k) V.act('lab', { w: 'mon', kind: 's', id: k, f: 't', v: false }); } };

// fuites : tous les trajets possibles, puis le travail quotidien
const trail = (D, path) => `<ol class="cip-trail">${path.map((n, i) => `<li class="${n[0]}">${i ? `<i>${n[0] === 's' ? 'lu par' : 'écrit dans'}</i>` : ''}<span>${esc(M.nodeName(D, n))}</span></li>`).join('')}</ol>`;
PAGES.fuites = V => {
  const L = V.L, D = L.mon, fresh = L.hunt === X.monSig(L); let body;
  if (!L.hunt) body = empty('Recherche jamais lancée', 'La console essaie tous les enchaînements de lectures et d\'écritures, pas seulement ceux du journal.');
  else if (!fresh) body = ban('wa', 'Les règles ou les étiquettes ont changé depuis la dernière recherche. Relance-la.');
  else {
    const r = X.monIssues(L), n = r.leak.length + r.taint.length;
    body = (n ? ban('ko', `${n} trajet${n > 1 ? 's' : ''} interdit${n > 1 ? 's' : ''} ${n > 1 ? 'restent possibles' : 'reste possible'}.`) : ban('ok', 'Aucun trajet interdit n\'est possible, dans aucun ordre.')) +
      r.leak.slice(0, 8).map(l => `<div class="cip-lk"><p><b>${esc(D.o[l.o].n)}</b> peut arriver chez <b>${esc(D.s[l.s].n)}</b>, qui n'y est pas habilité.</p>${trail(D, l.path)}</div>`).join('') + r.taint.slice(0, 8).map(l => `<div class="cip-lk"><p>Une donnée non vérifiée (<b>${esc(M.nodeName(D, l.q))}</b>) peut finir dans <b>${esc(D.o[l.o].n)}</b>.</p>${trail(D, l.path)}</div>`).join('');
    const nd = X.NEEDS[L.n]; body += `<h3 class="cip-h3">Le travail qui doit rester possible</h3><ul class="cip-need">${nd.map(([s, o, op]) => { const ok = M.canDo(D, s, o, op); return `<li class="${ok ? 'ok' : 'ko'}">${ic(ok ? 'check' : 'err')}<span>${esc(D.s[s].n)} doit pouvoir ${M.OPS[op]} « ${esc(D.o[o].n)} »${ok ? '' : ' : bloqué, quelle que soit la session'}</span></li>`; }).join('')}</ul>`;
  }
  return head('Fuites et besoins', 'Une règle sûre qui empêche de travailler sera contournée avant vendredi. On vérifie donc les deux à la fois.', btn('Chercher tous les trajets', 'hunt', { pri: true, i: 'flow' })) + card('', body);
};
ACT.hunt = V => V.act('hunt');

// enquête de la mission 3 : le journal, et la même journée rejouée avec les règles actuelles
PAGES.enquete = V => {
  const L = V.L, D = L.mon, log = D.log.filter(l => l.at !== 'Essai'), ran = L.rpl && L.rpl === X.monSig(L), R = ran ? M.replay(D, log, D.r) : null;
  return head('Journal de l\'affaire', 'Jeudi 18 mars. Coche seulement les lignes par lesquelles le montant est passé, de l\'offre jusqu\'au site.', btn('Rejouer la journée avec les règles actuelles', 'replay', { i: 'play', pri: true })) +
    card('', `<div class="cip-tw"><table class="cip-t log"><thead><tr><th scope="col">Trajet</th><th scope="col">Heure</th><th scope="col">Sujet et session</th><th scope="col">Geste</th><th scope="col">Objet</th><th scope="col">Ce jour-là</th>${ran ? '<th scope="col">Rejoué</th>' : ''}</tr></thead><tbody>${log.map((l, i) => `<tr class="${L.inv.li.includes(l.n) ? 'on' : ''}"><td><input type="checkbox" data-c="line" data-x="${l.n}" ${L.inv.li.includes(l.n) ? 'checked' : ''} aria-label="Retenir la ligne de ${esc(l.at)}"></td><td>${esc(l.at)}</td><td>${esc(D.s[l.s].n)}<small>${esc(M.lab(D, { c: l.c, k: l.kk }))}</small></td><td>${M.OPS[l.op]}</td><td>${esc(D.o[l.o].n)}<small>${esc(M.lab(D, D.o[l.o]))}</small></td><td>${l.ok ? pill('Accordé', 'ok') : pill('Refusé', 'ko')}</td>${ran ? `<td>${R[i].ok ? pill('Accordé', 'ok') : pill('Refusé', 'ko')}${R[i].ok ? '' : `<small>${R[i].by.map(k => M.RULES[k][0]).join(', ')}</small>`}</td>` : ''}</tr>`).join('')}</tbody></table></div>${ran && !D.r.star && !D.r.strong ? ban('wa', 'Avec ces règles, la journée se déroule exactement comme la première fois.') : ''}`) +
    card('Conclusion', `<div class="cip-stack">${fld('Cause de la fuite', sel(Object.entries(X.CAUSE), L.inv.cause, 'data-c="inv" data-x="cause"', 'À choisir'))}${fld('Ligne du journal qui prouve cette cause', sel(log.map(l => [l.n, `${l.at} · ${D.s[l.s].n}, ${M.OPS[l.op]}, ${D.o[l.o].n}`]), L.inv.pr || '', 'data-c="inv" data-x="pr"', 'À choisir'))}${fld('Première décision à prendre', sel(Object.entries(X.ACTE), L.inv.act, 'data-c="inv" data-x="act"', 'À choisir'))}</div>`) +
    card('Essais ajoutés depuis', journal({ ...D, log: D.log.filter(l => l.at === 'Essai') }, 8));
};
CHG.line = (V, n) => V.act('line', { n }); CHG.inv = (V, k, t) => V.act('inv', { k, v: t.value }); ACT.replay = V => V.act('replay');

// ===================================================================== audit : des lignes, puis des constats
const conForm = (V, l) => { const c = V.L.con[l[0]]; const opts = l[3].length ? l[3] : ['Refaire ce réglage', 'Demander une explication à Kinéris', 'Surveiller cette ligne']; return `<div class="cip-con">${fld('Principe mis en défaut', sel(Object.entries(X.PRIN).map(([k, p]) => [k, `${p[1]} (${p[0]})`]), c.p, `data-c="conp" data-x="${l[0]}"`, 'À choisir'))}<fieldset><legend>Correction recommandée</legend>${radios('Correction', 'conf', l[0], opts.map((t, i) => [i, t]), c.f)}</fieldset>${c.f != null && l[5].length ? `<p class="fx">${ic('right')}<span><b>Un mois plus tard.</b> ${esc(l[5][c.f])}</span></p>` : ''}</div>`; };
PAGES.releves = V => {
  const L = V.L; return head('Relevés et constats', 'Ouvre un constat sur la ligne qui prouve un défaut. Laisse en paix ce qui est bien fait.', pill(`${Object.keys(L.con).length} constat${Object.keys(L.con).length > 1 ? 's' : ''}`)) +
    X.REL[L.n].map(([t, s, ls]) => card(`${esc(t)} <small>${esc(s)}</small>`, `<ul class="cip-ev">${ls.map(l => `<li class="${L.con[l[0]] ? 'on' : ''}"><button type="button" data-a="con" data-x="${l[0]}" aria-expanded="${!!L.con[l[0]]}"><code>${esc(l[1])}</code><span>${L.con[l[0]] ? 'Retirer le constat' : 'Ouvrir un constat'}</span></button>${L.con[l[0]] ? conForm(V, l) : ''}</li>`).join('')}</ul>`)).join('');
};
ACT.con = (V, id) => V.act('con.add', { id }); CHG.conp = (V, id, t) => V.act('con', { id, p: t.value }); CHG.conf = (V, id, t) => V.act('con', { id, f: t.value });
PAGES.essais = V => {
  const L = V.L; return head('Incidents rejoués', 'Quatre situations, jouées sur le prototype avec tes corrections. Change une correction, et il faut rejouer.', btn('Tout rejouer', 'repAll', { i: 'play', pri: true })) +
    `<div class="cip-inc">${X.EVENTS.map(([id, t, at, f]) => { const r = L.rep[id] ? f(X.fixed(L)) : null; return `<section class="cip-card ${r ? r[0] : ''}"><header><h2>${esc(t)}</h2><small>${esc(at)}</small></header><div class="cip-cb">${r ? `<p>${esc(r[1])}</p>` : '<p class="cip-dim">Pas encore rejoué avec ces corrections.</p>'}${btn(r ? 'Rejouer' : 'Rejouer cet incident', 'rep', { x: id, i: 'play' })}</div></section>`; }).join('')}</div>`;
};
ACT.rep = (V, id) => V.act('rep', { id }); ACT.repAll = V => { X.EVENTS.forEach(e => V.act('rep', { id: e[0] }, '', true)); V.paint(); };

// ===================================================================== plan : barrières, pannes, tâches
/* La coupe : quatre couches de gauche à droite. Le trait d'une attaque s'arrête à la deuxième barrière indépendante. */
const slice = (L, a) => {
  const b = X.barriers(L, a), xs = [130, 270, 410, 550], first = b.all.length ? Math.min(...b.all.map(k => X.LAYERS.findIndex(l => l[0] === X.CTL[k][0]))) : 4; const by = i => b.all.filter(k => X.CTL[k][0] === X.LAYERS[i][0]).length;
  const depth = b.ok ? xs.findIndex((x, i) => by(i) && b.all.some(k => X.LAYERS.findIndex(l => l[0] === X.CTL[k][0]) < i)) : 4; const end = depth < 0 ? 550 : depth === 4 ? 648 : xs[depth];
  return `<svg class="cip-sl" viewBox="0 0 700 76" role="img" aria-label="${esc(X.ATK[a][0])} : ${b.ok ? 'arrêtée par au moins deux barrières indépendantes' : b.all.length ? 'une seule barrière indépendante' : 'aucune barrière'}">${xs.map((x, i) => `<rect class="${by(i) ? 'y' : ''}" x="${x - 7}" y="12" width="14" height="42" rx="3"/><text x="${x}" y="70">${X.LAYERS[i][1]}</text>`).join('')}<path class="${b.ok ? 'ok' : 'ko'}" d="M20 33H${end - 12}"/><circle class="${b.ok ? 'ok' : 'ko'}" cx="20" cy="33" r="6"/>${first < 4 ? `<circle class="hit" cx="${xs[first] - 13}" cy="33" r="5"/>` : ''}<rect class="${b.ok ? 'safe' : 'lost'}" x="652" y="18" width="34" height="30" rx="4"/></svg>`;
};
PAGES.couches = V => {
  const L = V.L, PL = X.PLAN[L.n], ran = L.pl.ran === X.planSig(L), ef = X.effort(L);
  return head('Barrières', 'Deux barrières comptent pour deux seulement si elles sont dans des couches différentes et ne dépendent pas de la même chose.', btn('Rejouer les attaques', 'plrun', { i: 'play', pri: true })) + `<div class="cip-meter"><span>Effort : <b>${ef}</b> sur ${PL.cap}</span><i><i style="width:${ef / PL.cap * 100}%"></i></i></div>` +
    `<div class="cip-lay">${X.LAYERS.map(([id, t]) => `<section><h3>${t}</h3>${Object.keys(X.CTL).filter(k => X.CTL[k][0] === id).map(k => { const c = X.CTL[k], on = L.pl.on.includes(k); return `<button type="button" class="${on ? 'on' : ''}" data-a="ctl" data-x="${k}" aria-pressed="${on}"><b>${esc(c[1])}</b><span>${esc(c[5])}</span><small>Dépend de : ${esc(c[2])} · effort ${c[4]}</small></button>`; }).join('')}</section>`).join('')}</div>` +
    card('Attaques rejouées', L.pl.ran && !ran ? ban('wa', 'Le plan a changé depuis le dernier essai. Rejoue les attaques.') : !ran ? empty('Rien n\'a été rejoué', 'Pose tes barrières, puis lance les attaques.') : `<ul class="cip-atk">${PL.atk.map(a => { const b = X.barriers(L, a); const dep = [...new Set(b.all.map(k => X.CTL[k][2]))], lay = [...new Set(b.all.map(k => X.CTL[k][0]))]; return `<li><div><h3>${esc(X.ATK[a][0])}</h3><p>${esc(X.ATK[a][1])}</p></div>${slice(L, a)}<p class="${b.ok ? 'ok' : 'ko'}">${b.ok ? `Tenue par : ${b.all.map(k => esc(X.CTL[k][1])).join(', ')}.` : !b.all.length ? 'Rien ne l\'arrête.' : b.all.length === 1 ? `Une seule barrière : ${esc(X.CTL[b.all[0]][1])}. Le jour où elle cède, il n'y a plus rien.` : lay.length < 2 ? 'Les barrières sont toutes dans la même couche.' : dep.length < 2 ? `Les barrières dépendent toutes de la même chose (${esc(dep[0])}) : elles tombent ensemble.` : 'Aucun couple de barrières n\'est indépendant.'}</p></li>`; }).join('')}</ul>${X.useless(L).length ? ban('wa', `Effort sans effet sur ces attaques : ${X.useless(L).map(k => esc(X.CTL[k][1])).join(', ')}.`) : ''}`);
};
ACT.ctl = (V, k) => V.act('pl.on', { k }); ACT.plrun = V => V.act('pl.run');
PAGES.pannes = V => {
  const L = V.L, ran = L.pl.ran === X.planSig(L); return head('Pannes', 'Un mécanisme de sécurité finit toujours par tomber. Décide de ce qu\'il fait ce jour-là, cite la phrase qui l\'impose, puis rejoue la panne.', btn('Rejouer les pannes', 'plrun', { i: 'play', pri: true })) + X.FAIL.map(([id, t, o, , fx]) => { const v = L.pl.fail[id], r = v != null && ran ? fx[v].split('|') : null; return card(esc(t), radios(t, 'fail', id, o.map((x, i) => [i, x]), v) + fld('Phrase des documents qui l\'impose', sel(Object.entries(X.FWHY), L.pl.fw[id], `data-c="fw" data-x="${id}"`, 'À choisir')) + (r ? ban(r[0] === 'ok' ? 'ok' : r[0] === 'wa' ? 'wa' : 'ko', esc(r[1])) : '')); }).join('');
};
CHG.fw = (V, id, t) => V.act('pl.fw', { id, v: t.value });
CHG.fail = (V, id, t) => V.act('pl.fail', { id, v: t.value });
PAGES.taches = V => {
  const L = V.L, d = L.pl.duty, all = X.DUTY.every(([k]) => d[k]), bad = X.dutyBad(L); const count = {}; X.DUTY.forEach(([k]) => { if (d[k]) (count[d[k]] = count[d[k]] || []).push(k); });
  return head('Qui fait quoi', 'Personne ne doit pouvoir ouvrir un accès et en effacer la trace, seul.') + card('Les quatre gestes', `<div class="cip-duty">${X.DUTY.map(([k, t], i) => `<div><i>${i + 1}</i>${fld(t, sel(Object.entries(X.PEOPLE), d[k], `data-c="duty" data-x="${k}"`, 'Personne'))}</div>`).join('')}</div>`) +
    card('Essai : une personne veut s\'ouvrir un accès en douce', !all ? empty('Il manque quelqu\'un', 'Attribue les quatre gestes pour jouer l\'essai.') : bad.length ? bad.map(b => ban('ko', esc(b))).join('') : ban('ok', 'Il lui faudrait convaincre au moins deux autres personnes. Et la dernière relit le journal.')) +
    card('Qui tient combien de gestes', `<ul class="cip-hold">${Object.entries(X.PEOPLE).map(([k, n]) => `<li><span>${esc(n)}</span>${(count[k] || []).map(q => pill(X.DUTY.find(z => z[0] === q)[1], count[k].length > 1 ? 'ko' : 'in')).join('') || '<em>aucun</em>'}</li>`).join('')}</ul>`);
};
CHG.duty = (V, id, t) => V.act('pl.duty', { id, v: t.value });

// ===================================================================== exigences, contrôles et budget
const meter = (t, v, max, u) => `<div class="cip-meter ${v > max ? 'over' : ''}"><span>${t} : <b>${u === '€' ? eur(v) : num(v) + ' ' + u}</b> sur ${u === '€' ? eur(max) : max + ' ' + u}</span><i><i style="width:${Math.min(100, v / max * 100)}%"></i></i></div>`;
PAGES.controles = V => {
  const L = V.L, c = X.cost(L), dup = X.dup(L);
  return head('Contrôles', 'Pars de l\'exigence, jamais du produit. Un contrôle commun, déjà payé par le club, compte autant qu\'un achat.') + `<div class="cip-mets">${meter('Dépense', c.eur, X.BUD.eur, '€')}${meter('Travail', c.day, X.BUD.day, 'jours')}</div>` +
    card('Exigences', `<ul class="cip-req">${X.REQ.map(([r, t, m]) => { const k = X.cover(L, r); return `<li class="${k.length ? 'ok' : m ? 'ko' : 'wa'}"><b>${r}</b><span>${esc(t)}<small>${m ? 'Obligatoire' : 'Souhaitée'}</small></span><em>${k.length ? k.map(q => esc(X.CAT[q][0])).join(' + ') : 'Rien pour l\'instant'}</em></li>`; }).join('')}</ul>${dup.length ? ban('wa', `${dup.join(', ')} : deux contrôles pour la même exigence. Lequel est de trop ?`) : ''}`) +
    card('Catalogue', `<div class="cip-tw"><table class="cip-t"><thead><tr><th scope="col">Retenir</th><th scope="col">Contrôle</th><th scope="col">Sert</th><th scope="col">Coût</th><th scope="col">Travail</th></tr></thead><tbody>${Object.entries(X.CAT).map(([k, x]) => `<tr class="${L.bud.on.includes(k) ? 'on' : ''}"><td><input type="checkbox" data-c="cat5" data-x="${k}" ${L.bud.on.includes(k) ? 'checked' : ''} aria-label="Retenir ${esc(x[0])}"></td><th scope="row">${esc(x[0])}<small>${esc(x[5])}</small></th><td>${x[3].join(', ') || `compense ${x[4]}`}</td><td class="n">${eur(x[1])}</td><td class="n">${x[2]} j</td></tr>`).join('')}</tbody></table></div>`);
};
CHG.cat5 = (V, k) => V.act('bud.on', { k });
PAGES.preuves = V => head('Preuves', 'Un contrôle que personne n\'a vérifié est une intention. Pour chaque exigence obligatoire, choisis la vérification qui pourrait échouer.') + X.REQ.filter(r => r[2]).map(([r, t, , p]) => card(`${r} <small>${esc(t)}</small>`, radios('Preuve de ' + r, 'proof', r, p.map((x, i) => [i, x]), V.L.bud.pr[r]))).join('');
CHG.proof = (V, r, t) => V.act('bud.pr', { r, v: t.value });
PAGES.ecarts = V => {
  const L = V.L, left = X.left(L), comp = Object.entries(X.CAT).filter(([, x]) => x[4]);
  return head('Risques acceptés', 'Une exigence que tu ne tiens pas devient un risque. Il lui faut un propriétaire, une compensation et une date.') + (left.length ? left.map(r => { const e = L.bud.ex[r] || {}, q = X.REQ.find(z => z[0] === r); return card(`${r} <small>${esc(q[1])}</small>`, (q[2] ? ban('ko', 'Cette exigence est obligatoire : elle ne s\'accepte pas, elle se traite.') : '') + `<div class="cip-stack">${fld('Qui accepte ce risque ?', sel(Object.entries(X.SIGN), e.who, `data-c="ex" data-x="${r}|who"`, 'À choisir'))}${fld('Mesure de compensation', sel(comp.map(([k, x]) => [k, x[0]]), e.comp, `data-c="ex" data-x="${r}|comp"`, 'Aucune'), { help: e.comp && !L.bud.on.includes(e.comp) ? 'Cette mesure n\'est pas retenue dans tes contrôles.' : '' })}${fld('Prochaine revue', sel(Object.entries(X.REV), e.rev, `data-c="ex" data-x="${r}|rev"`, 'À choisir'))}</div>`); }).join('') : empty('Aucun écart', 'Toutes les exigences ont un contrôle. Regarde quand même le budget.'));
};
CHG.ex = (V, x, t) => { const [r, k] = x.split('|'); V.act('bud.ex', { r, k, v: t.value }); };
PAGES.annee = V => {
  const L = V.L, ran = L.bud.ran === X.budSig(L); const res = ran ? X.YEAR.map(y => [y[0], y[1], ...y[2](L)]) : [];
  return head('Une année de plus', 'Six événements ordinaires, d\'août 2027 à avril 2028, joués avec les contrôles retenus.', btn('Rejouer l\'année', 'budrun', { i: 'play', pri: true })) + (ran ? `<ol class="cip-year">${res.map(([m, t, k, r]) => `<li class="${k}"><b>${m}</b><div><h3>${esc(t)}</h3><p>${esc(r)}</p></div></li>`).join('')}</ol>` : L.bud.ran ? ban('wa', 'Tes contrôles ont changé. Rejoue l\'année.') : empty('L\'année n\'a pas commencé', 'Retiens des contrôles, puis rejoue.'));
};
ACT.budrun = V => V.act('bud.run');

// ===================================================================== démarrage mesuré
const sh = h => `<code title="${h}">${h.slice(0, 12)}…</code>`;
const chainSvg = (L, k) => { const b = L.bt.srv[k], C = X.chain(k); return `<svg class="cip-chain" viewBox="0 0 720 128" role="img" aria-label="Chaîne de démarrage de ${esc(X.SRV[k].n)}">${C.map((c, i) => `<g class="${b.run ? c.diff ? 'df' : 'eq' : ''}"><rect x="${8 + i * 142}" y="14" width="124" height="52" rx="8"/><text x="${70 + i * 142}" y="36">${['Micrologiciel', 'Chargeur', 'Secure Boot', 'Noyau'][i]}</text><text class="s" x="${70 + i * 142}" y="54">PCR ${c.p}</text><path d="M${132 + i * 142} 40h14"/><path class="dn" d="M${70 + i * 142} 66v22"/></g>`).join('')}<rect class="tpm" x="8" y="88" width="550" height="32" rx="8"/><text x="283" y="109">TPM : garde les mesures, et rend la clé si elles sont celles du scellé</text><g class="key ${b.run ? X.unseal(L, k) ? 'ok' : 'ko' : ''}"><rect x="584" y="40" width="128" height="62" rx="10"/><text x="648" y="68">Clé du disque</text><text class="s" x="648" y="87">${b.run ? X.unseal(L, k) ? 'rendue' : 'refusée' : 'pas demandée'}</text></g></svg>`; };
PAGES.demarrage = (V, id) => {
  const L = V.L, ks = X.srvs(L), k = ks.includes(id) ? id : ks[0], b = L.bt.srv[k], C = X.chain(k), docs = X.docsOf(L.n).filter(d => d.ph && d.ph.some(p => /^[vw]\d/.test(p[0]))); const ev = docs.flatMap(d => d.ph);
  return head('Démarrage mesuré', 'Chaque étape du démarrage mesure la suivante avant de lui donner la main. Le TPM garde ces mesures : il ne juge pas, il compare.') + (ks.length > 1 ? `<div class="cip-seg" role="group" aria-label="Serveur">${ks.map(q => `<button type="button" data-go="demarrage/${q}" aria-pressed="${q === k}">${X.SRV[q].n}</button>`).join('')}</div>` : '') +
    card(X.SRV[k].n, chainSvg(L, k) + (b.run ? `<div class="cip-tw"><table class="cip-t"><thead><tr><th scope="col">Composant</th><th scope="col">Empreinte attendue</th><th scope="col">Empreinte mesurée</th><th scope="col">Chez l'éditeur</th></tr></thead><tbody>${C.map(c => `<tr class="${c.diff ? 'df' : ''}"><th scope="row">${esc(c.n)}<small>PCR ${c.p}</small></th><td>${sh(c.hr)}</td><td>${sh(c.h)} ${c.diff ? pill('Différente', 'wa') : pill('Identique', 'ok')}</td><td>${b.ver[c.p] ? pill(b.ver[c.p] > 0 ? 'Version publiée et signée' : 'Inconnue de l\'éditeur', b.ver[c.p] > 0 ? 'ok' : 'ko') : btn('Comparer', 'ver', { x: k + '|' + c.p })}</td></tr>`).join('')}</tbody></table></div>` : '<p class="cip-dim">Aucune mesure sur le banc. Redémarre le serveur pour lire ses empreintes.</p>'), { right: btn('Redémarrer sur le banc', 'boot', { x: k, i: 'loop', pri: !b.run }) }) +
    (b.run ? card('Registres PCR', `<p>Un registre ne s'écrit pas : il s'<b>étend</b>. Nouvelle valeur = empreinte de (ancienne valeur + mesure). Impossible de revenir en arrière sans redémarrer.</p><ul class="cip-pcr">${C.map(c => `<li><b>PCR ${c.p}</b>${sh(X.pcr(c.h))}</li>`).join('')}</ul><div class="cip-acts">${btn('Sceller la clé sur ces mesures', 'seal', { x: k, i: 'lock' })}${b.sealed !== X.seal(k, true) ? btn('Revenir au scellé d\'origine', 'unseal', { x: k }) : ''}</div>${b.sealed !== X.seal(k, true) ? b.blind ? ban('ko', 'La clé est maintenant rendue à un démarrage que personne n\'a vérifié. Si un composant a été remplacé, il la reçoit comme les autres.') : ban('ok', 'La clé est scellée sur un état vérifié.') : ''}`) : '') +
    card('Décision', `<div class="cip-stack">${fld('Que fait-on de ce serveur ?', sel(Object.entries(X.BDEC), b.dec, `data-c="bdec" data-x="${k}"`, 'À choisir'))}${fld('Ligne qui le justifie', sel(ev, b.ev, `data-c="bev" data-x="${k}"`, 'À choisir'))}</div>${b.dec === 'off' ? ban('ko', 'Sans vérification, le prochain chargeur piégé démarrera sans un bruit, avec la clé.') : ''}`);
};
ACT.boot = (V, id) => { const r = V.act('bt.run', { id }); if (r !== undefined) V.toast(X.unseal(V.L, id) ? 'Les mesures sont celles du scellé : le TPM rend la clé.' : 'Les mesures ont changé : le TPM garde la clé.', X.unseal(V.L, id) ? 'ok' : 'info'); };
ACT.ver = (V, x) => { const [id, p] = x.split('|'); V.act('bt.ver', { id, p }); }; ACT.seal = (V, id) => V.act('bt.seal', { id }); ACT.unseal = (V, id) => V.act('bt.reset', { id }, 'Le scellé d\'origine est rétabli.');
CHG.bdec = (V, id, t) => V.act('bt.dec', { id, v: t.value }); CHG.bev = (V, id, t) => V.act('bt.ev', { id, v: t.value });
const memMap = L => { const on = id => L.bt.mem[id] === X.MEM.find(m => m[0] === id)[2]; const zones = on('m1') ? [['0x7f3a…', 'bibliothèques'], ['0x55d1…', 'programme'], ['0x7ffc…', 'pile']] : [['0x0040…', 'programme'], ['0x0080…', 'bibliothèques'], ['0x00c0…', 'pile']]; return `<div class="cip-mem"><section><h3>Service des droits</h3>${zones.map(([a, t]) => `<p><code>${a}</code><span>${t}</span></p>`).join('')}<p class="${on('m2') ? 'ok' : 'ko'}"><code>tampon</code><span>${on('m2') ? 'inscriptible, non exécutable' : 'inscriptible et exécutable'}</span></p></section><i class="${on('m3') ? 'wall' : 'open'}">${on('m3') ? 'mur' : 'lecture libre'}</i><section><h3>Lecteur d'images</h3><p><code>0x0040…</code><span>programme</span></p><p><code>0x0090…</code><span>radiographie ouverte</span></p></section></div>`; };
PAGES.memoire = V => {
  const L = V.L; return head('Mémoire et clés', 'SRV-TAN03 a démarré normalement. Le relevé de sa mémoire montre pourtant trois protections absentes.') +
    card('Relevé de SRV-TAN03', memMap(L) + `<div class="cip-stack">${X.MEM.map(([id, t]) => fld(esc(t), sel(Object.entries(X.CAP), L.bt.mem[id], `data-c="mem" data-x="${id}"`, 'Quelle capacité répond à ce défaut ?'))).join('')}</div>`) +
    card('La clé maîtresse des dossiers', `<p>Trois serveurs l'utilisent. Relis la demande de Solène avant de choisir.</p>${radios('Où garder la clé maîtresse', 'key', 'key', Object.entries(X.KEYW), L.bt.key)}<h3 class="cip-h3">Juge les quatre emplacements</h3><p>Solène a deux demandes. Pour chaque emplacement, dis laquelle il viole, ou aucune.</p><div class="cip-stack">${Object.entries(X.KEYW).map(([k, t]) => fld(esc(t), sel(Object.entries(X.KWHY), L.bt.kw[k], `data-c="kw" data-x="${k}"`, 'À juger'))).join('')}</div>`) +
    card('La clé du disque de SRV-TAN02', radios('Clé de SRV-TAN02', 'key', 'key2', Object.entries(X.KEY2), L.bt.key2) + fld('Ligne qui le justifie', sel(X.DOCS.d14.ph, L.bt.k2e, 'data-c="k2e" data-x="k2e"', 'À choisir')));
};
CHG.mem = (V, id, t) => V.act('bt.mem', { id, v: t.value }); CHG.kw = (V, id, t) => V.act('bt.kw', { id, v: t.value }); CHG.k2e = (V, k, t) => V.act('bt.k2e', { v: t.value }); CHG.key = (V, k, t) => V.act('bt.key', { k, v: t.value });

// ===================================================================== cycle de vie et autorisation
PAGES.etapes = V => {
  const L = V.L, ph = X.docsOf(7).filter(d => d.ph); const j = L.cy;
  return head('Les neuf étapes', 'Pour chaque étape : tenue ou à reprendre, et la phrase qui le prouve. Une affirmation générale ne prouve rien.') + `<ol class="cip-stg">${X.STG.map(([id, en, fr]) => { const v = j.st[id], e = j.ev[id]; return `<li class="${v == null ? '' : v ? 'ok' : 'ko'}"><header><h3>${esc(fr)}</h3><em lang="en">${esc(en)}</em></header>${radios('État de l\'étape ' + fr, 'stg', id, [[1, 'Tenue'], [0, 'À reprendre']], v)}<label class="cip-f"><span>Phrase qui le prouve</span><select data-c="stev" data-x="${id}"><option value="">À choisir</option>${ph.map(d => `<optgroup label="${esc(d.t)}">${d.ph.map(([k, t]) => `<option value="${k}" ${k === e ? 'selected' : ''}>${esc(t)}</option>`).join('')}</optgroup>`).join('')}</select></label>${e ? `<blockquote>${esc(X.phrase(e))}</blockquote>` : ''}</li>`; }).join('')}</ol>`;
};
CHG.stg = (V, id, t) => V.act('cy.st', { id, v: t.value }); CHG.stev = (V, id, t) => { V.L.cy.ev[id] = ''; if (t.value) V.act('cy.ev', { id, v: t.value }); else V.act('cy.ev', { id, v: '' }); };
PAGES.calendrier = V => {
  const L = V.L, C = X.calendar(L), out = Object.keys(X.TASK).filter(t => !L.cy.order.includes(t)); const tot = C.length ? C[C.length - 1].end : 0, max = Math.max(X.CAPA, tot), px = d => 10 + d * 680 / max;
  const gantt = C.length ? `<svg class="cip-gantt" viewBox="0 0 700 ${C.length * 26 + 28}" role="img" aria-label="Calendrier : ${tot} jours sur ${X.CAPA}">${C.map((x, i) => `<rect class="${x.miss.length || x.late ? 'ko' : 'ok'}" x="${px(x.end - X.TASK[x.t][1])}" y="${i * 26 + 4}" width="${px(x.end) - px(x.end - X.TASK[x.t][1]) - 2}" height="20" rx="4"/>`).join('')}<path d="M${px(X.CAPA)} 0V${C.length * 26 + 8}"/><text x="${px(X.CAPA) - 6}" y="${C.length * 26 + 22}">vendredi 25 juin</text></svg>` : '';
  return head('Avant l\'ouverture', 'Quinze jours ouvrés, du 7 au 25 juin, une tâche à la fois. Ce que tu laisses ici se fera après.') + meter('Travail prévu', tot, X.CAPA, 'jours') +
    `<div class="cip-two">${card('Avant le 28 juin, dans cet ordre', C.length ? gantt + `<ol class="cip-ord">${C.map((x, i) => `<li class="${x.miss.length || x.late ? 'ko' : ''}"><span><b>${esc(X.TASK[x.t][0])}</b><small>${X.TASK[x.t][1]} j, fini le ${esc(long(x.date))}${x.miss.length ? `. Il fallait d'abord : ${x.miss.map(m => esc(X.TASK[m][0].toLowerCase())).join(', ')}` : ''}${x.late ? '. Trop tard pour l\'ouverture' : ''}</small></span>${ibtn('up', 'cyup', x.t, 'Monter', { dis: !i })}${ibtn('down', 'cydn', x.t, 'Descendre', { dis: i === C.length - 1 })}${ibtn('minus', 'cyin', x.t, 'Repousser après l\'ouverture')}</li>`).join('')}</ol>` : empty('Rien de prévu', 'Ajoute les tâches une à une.'))}` +
    card('Après l\'ouverture', out.length ? `<ul class="cip-ord">${out.map(t => `<li><span><b>${esc(X.TASK[t][0])}</b><small>${X.TASK[t][1]} j. ${esc(X.TASK[t][3])}</small></span>${ibtn('plus', 'cyin', t, 'Faire avant l\'ouverture')}</li>`).join('')}</ul>` : empty('Tout est avant', 'Est-ce que tout doit vraiment l\'être ?')) + '</div>' +
    card('Le sort de l\'ancien logiciel « Fiches »', radios('Sort de Fiches', 'old', '', Object.entries(X.OLD), L.cy.old) + (L.cy.old === 'now' ? ban('wa', 'Si la reprise a oublié un dossier, il n\'existe plus nulle part.') : L.cy.old === 'ever' ? ban('wa', 'Onze ans de dossiers médicaux, sur un serveur que plus personne ne corrige.') : ''));
};
ACT.cyin = (V, t) => V.act('cy.in', { t }); ACT.cyup = (V, t) => V.act('cy.mv', { t, d: -1 }); ACT.cydn = (V, t) => V.act('cy.mv', { t, d: 1 }); CHG.old = (V, x, t) => V.act('cy.old', { v: t.value });
PAGES.porte = V => {
  const L = V.L, g = L.gate, D = X.GATE[L.n].dec; const eff = { all: 'Un serveur dont le chargeur est inconnu entre en production, avec les dossiers.', late: 'Trois semaines de feuilles volantes, en pleine reprise, alors que deux serveurs sains attendent.', go: 'La version 1.9 ouvre sans avoir été testée, et sans chemin de retour.', no: 'Les soignants commencent la saison sans outil, pour un travail qui tenait en treize jours.' };
  return head('Autorisation', 'Trois lignes : ce qu\'on fait, qui en répond, et quand on y revient. Les faits viennent de toi, la signature vient d\'ailleurs.') + card('Proposition', `${radios('Décision proposée', 'gate', 'dec', Object.entries(D), g.dec)}${eff[g.dec] ? ban('wa', eff[g.dec]) : ''}<div class="cip-stack">${fld('Qui signe l\'autorisation et accepte le risque restant ?', sel(Object.entries(X.SIGN), g.who, 'data-c="gate" data-x="who"', 'À choisir'))}${fld('Prochaine revue de sécurité', sel(Object.entries(X.REV), g.rev, 'data-c="gate" data-x="rev"', 'À choisir'))}</div>`);
};
CHG.gate = (V, k, t) => V.act('gate', { k, v: t.value });

// ===================================================================== note de décision : relue dans l'état, jamais recopiée
PAGES.note = V => {
  const L = V.L, D = L.mon, S = []; const sec = (t, l) => S.push(`<h2>${t}</h2>${l.length ? `<ul>${l.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="cip-dim">Rien pour l\'instant.</p>'}`);
  if (WORK[L.n].includes('releves')) sec('Constats', Object.entries(L.con).map(([id, c]) => { const l = X.relLine(L.n, id); return `<b>${c.p ? esc(X.PRIN[c.p][1]) : 'Principe à préciser'}</b> : ${c.f != null && l[3][c.f] ? esc(l[3][c.f]) : 'correction à préciser'}. Preuve : <code>${esc(l[1].replace(/\s{2,}/g, ' '))}</code>`; }));
  if (L.n === 3) { sec('Trajet du montant', D.log.filter(l => L.inv.li.includes(l.n)).map(l => `${esc(l.at)} : ${esc(D.s[l.s].n)}, ${M.OPS[l.op]}, ${esc(D.o[l.o].n)}`)); sec('Cause et décision', [L.inv.cause, L.inv.act].filter(Boolean).map((k, i) => esc((i ? X.ACTE : X.CAUSE)[k] || X.ACTE[k] || X.CAUSE[k]))); }
  if (D) { sec('Règles du moniteur', Object.keys(D.r).filter(k => D.r[k]).map(k => `${M.RULES[k][0]} (<span lang="en">${esc(M.RULES[k][1])}</span>)`)); if (X.EDIT[L.n]) sec('Étiquettes', X.EDIT[L.n].o.map(o => `${esc(D.o[o].n)} : ${L.n === 8 ? esc(M.lab(D, D.o[o])) + ', ' : ''}${esc(D.ax.i[D.o[o].i]).toLowerCase()}${L.mot[o] ? `. ${esc(X.MOT[L.mot[o]])}` : ''}`)); }
  if (WORK[L.n].includes('couches')) sec('Barrières', L.pl.on.map(k => `${esc(X.CTL[k][1])} (${esc(X.LAYERS.find(l => l[0] === X.CTL[k][0])[1]).toLowerCase()})`));
  if (L.n === 2) { sec('Comportement en panne', X.FAIL.filter(f => L.pl.fail[f[0]] != null).map(f => `${esc(f[1])} : ${esc(f[2][L.pl.fail[f[0]]]).toLowerCase()}`)); sec('Séparation des tâches', X.DUTY.filter(([k]) => L.pl.duty[k]).map(([k, t]) => `${t} : ${esc(X.PEOPLE[L.pl.duty[k]])}`)); }
  if (L.n === 5) { const c = X.cost(L); sec('Contrôles retenus', L.bud.on.map(k => `${esc(X.CAT[k][0])} (${X.CAT[k][3].join(', ') || 'compense ' + X.CAT[k][4]})`).concat(`Total : ${eur(c.eur)} et ${c.day} jours`)); sec('Risques acceptés', X.left(L).map(r => { const e = L.bud.ex[r] || {}; return `${r} : ${e.who ? esc(X.SIGN[e.who]) : 'personne ne l\'accepte'}${e.comp ? `, compensé par « ${esc(X.CAT[e.comp][0])} »` : ', sans compensation'}${e.rev ? `, revue : ${esc(X.REV[e.rev]).toLowerCase()}` : ''}`; })); }
  if (WORK[L.n].includes('demarrage')) sec('Serveurs', X.srvs(L).filter(k => L.bt.srv[k].dec).map(k => `${X.SRV[k].n} : ${esc(X.BDEC[L.bt.srv[k].dec]).toLowerCase()}. ${esc(X.phrase(L.bt.srv[k].ev))}`));
  if (L.n === 7) { sec('Étapes à reprendre', X.STG.filter(s => L.cy.st[s[0]] === 0).map(s => `${esc(s[2])} : « ${esc(X.phrase(L.cy.ev[s[0]]) || 'preuve à citer')} »`)); sec('Avant l\'ouverture', X.calendar(L).map(x => `${esc(X.TASK[x.t][0])}, fini le ${esc(long(x.date))}`)); }
  if (L.n >= 7) sec('Autorisation', [L.gate.dec && esc(X.GATE[L.n].dec[L.gate.dec]), L.gate.who && `Signature : ${esc(X.SIGN[L.gate.who])}`, L.gate.rev && `Revue : ${esc(X.REV[L.gate.rev]).toLowerCase()}`].filter(Boolean));
  return head('Note de décision', 'Ce que Karim lira. Elle se remplit avec tes choix : relis-la avant de conclure, comme si tu ne savais rien du dossier.') + `<article class="cip-doc note"><header><h1>${TOPIC[L.n]}</h1><p>${esc(long(L.day))}, pour Karim Haddad</p></header>${S.join('')}</article>`;
};

// ===================================================================== fiches : principes, modèles, lexique
const FICHE = {
  tm: ['Qui pourrait vouloir quoi, et par où passerait-il ?', 'On découvre les menaces le jour de l\'incident.', 'Avant de dessiner Tandem, Solène a dit ce qui lui ferait le plus peur : une fausse aptitude, pas un vol.', 'On le refait à chaque changement important, pas une fois pour toutes.'],
  least: ['Que se passe-t-il si je retire ce droit ?', '« On lui a donné administrateur, c\'était plus simple. »', 'svc-tandem lit et ajoute. Il ne supprime pas.', 'Vaut aussi pour les programmes, les ports ouverts et la durée d\'un accès.'],
  depth: ['Si cette barrière cède, qu\'est-ce qui reste ?', 'Deux barrières qui tombent pour la même raison.', 'Un mot de passe volé rencontre encore les droits par joueur.', 'La profondeur demande de la diversité. Deux exemplaires du même pare-feu donnent surtout de la disponibilité.'],
  defaults: ['Que fait le produit si personne ne le règle ?', 'Un mot de passe livré, un partage ouvert « pour démarrer ».', 'Une nouvelle fiche est fermée. On l\'ouvre au soignant qui suit le joueur.', 'Ouvrir demande un geste. Oublier ne doit rien ouvrir.'],
  fail: ['Que fait le mécanisme quand il ne sait plus ?', '« En cas d\'erreur : autoriser. »', 'Le service des droits se tait : Tandem refuse, et l\'enveloppe de secours existe.', 'Pour une issue de secours, c\'est l\'inverse : la vie d\'abord, la porte s\'ouvre.'],
  sod: ['Une personne peut-elle tout faire seule, et l\'effacer ?', 'Le même nom sur la demande, l\'accord et le journal.', 'Solène approuve, Sofiane crée, Nora relit.', 'Ne protège pas contre une entente. La rotation des postes aide à la découvrir.'],
  kiss: ['Peut-on encore lire tout ce qui décide ?', 'Un module de sécurité que personne n\'ose toucher.', 'Le module des droits est passé de 41 000 à 900 lignes.', 'Ce qui n\'est pas là ne tombe pas en panne et n\'est pas attaqué.'],
  zt: ['Sur quoi repose la confiance : une preuve, ou un emplacement ?', 'Le « réseau interne de confiance ».', 'Au siège ou à l\'hôtel, la même vérification à chaque session.', 'Trust but verify accorde d\'abord, puis contrôle. Zero trust vérifie avant, et recommence.'],
  privacy: ['A-t-on besoin de cette donnée, et jusqu\'à quand ?', 'Un champ obligatoire que personne n\'utilise.', 'Joris voit « apte », jamais le diagnostic.', 'Dans l\'Union européenne, l\'article 25 du RGPD en fait une obligation.'],
  shared: ['Où est écrit le nom de celui qui le fait ?', '« Je croyais que c\'était vous. »', 'La sauvegarde de Tandem : chacun pensait que l\'autre la faisait.', 'On peut déléguer la tâche. On garde la responsabilité devant les personnes concernées.'],
  sase: ['Où se trouvent les utilisateurs et les applications ?', 'Tout le trafic du monde repasse par le siège.', 'Un recruteur à Lisbonne passe par un point d\'accès proche, avec les mêmes règles.', 'Réunit le réseau étendu et les contrôles d\'accès dans un service proche de l\'utilisateur.'],
};
PAGES.principes = (V, id) => { const k = X.PRIN[id] ? id : 'least', p = X.PRIN[k], f = FICHE[k]; return head('Principes', 'Onze principes, une question à se poser pour chacun.') + `<div class="cip-two docs">${card('', `<ul class="cip-mails">${Object.entries(X.PRIN).map(([q, z]) => `<li><button type="button" class="${q === k ? 'on' : ''}" data-go="principes/${q}"><span><b>${esc(z[1])}</b><i lang="en">${esc(z[0])}</i></span></button></li>`).join('')}</ul>`)}<article class="cip-doc"><header><h1>${esc(p[1])}</h1><p lang="en">${esc(p[0])}</p></header><p class="q">${esc(f[0])}</p><h2>On le reconnaît à</h2><p>${esc(f[1])}</p><h2>Chez Aurora</h2><p>${esc(f[2])}</p><h2>À ne pas oublier</h2><p>${esc(f[3])}</p></article></div>`; };
PAGES.modeles = V => {
  const f = V.ui.f; const s = f.s == null ? 2 : +f.s, o = f.o == null ? 1 : +f.o, LV = ['Public', 'Interne', 'Confidentiel', 'Secret'], IV = ['Non vérifié', 'Vérifié', 'Critique', 'Vital']; const yes = (b, t) => `<td class="${b ? 'y' : 'no'}"><b>${b ? 'Oui' : 'Non'}</b><span>${t}</span></td>`;
  const rel = s > o ? 'au-dessus de' : s < o ? 'en dessous de' : 'au même niveau que';
  return head('Modèles', 'La même question posée à deux modèles. Ils répondent presque toujours l\'inverse : l\'un craint la divulgation, l\'autre la falsification.') + card('Calculette', `<div class="cip-row">${fld('Niveau du sujet', `<input type="range" min="0" max="3" value="${s}" id="cip-ms" data-c="mcalc" data-x="s">`)}${fld('Niveau de l\'objet', `<input type="range" min="0" max="3" value="${o}" id="cip-mo" data-c="mcalc" data-x="o">`)}</div><p>Le sujet est <b>${rel}</b> l'objet.</p><div class="cip-tw"><table class="cip-t calc"><thead><tr><th scope="col">Modèle</th><th scope="col">Lire</th><th scope="col">Écrire</th></tr></thead><tbody><tr><th scope="row">Bell-LaPadula<small>confidentialité : ${LV[s]} et ${LV[o]}</small></th>${yes(s >= o, s >= o ? 'le sujet domine' : 'lire au-dessus divulgue')}${yes(s <= o, s <= o ? 'rien ne descend' : 'écrire en dessous divulgue')}</tr><tr><th scope="row">Biba<small>intégrité : ${IV[s]} et ${IV[o]}</small></th>${yes(s <= o, s <= o ? 'la source est assez fiable' : 'lire moins fiable contamine')}${yes(s >= o, s >= o ? 'l\'auteur est assez fiable' : 'écrire plus fiable contamine')}</tr></tbody></table></div>`) +
    card('Ce que chaque modèle protège', `<div class="cip-tw"><table class="cip-t"><thead><tr><th scope="col">Modèle</th><th scope="col">Il protège</th><th scope="col">Son idée</th><th scope="col">Sa limite</th></tr></thead><tbody>${MOD.map(r => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
};
CHG.mcalc = (V, k, t) => { V.ui.f[k] = t.value; V.paint(); };
const MOD = [
  ['Bell-LaPadula', 'La confidentialité', 'Des niveaux : on ne lit pas au-dessus, on n\'écrit pas en dessous.', 'Un sujet peut écrire plus haut que lui, donc abîmer ce qu\'il ne voit pas.'], ['Biba', 'L\'intégrité', 'Les mêmes niveaux, retournés : on ne lit pas moins fiable, on n\'écrit pas plus fiable.', 'Il ne dit rien du secret.'],
  ['Clark-Wilson', 'L\'intégrité des opérations', 'On ne touche la donnée que par un programme certifié, et à deux.', 'Il faut certifier les programmes, et recommencer à chaque version.'], ['Brewer-Nash', 'Contre les conflits d\'intérêts', 'Ce qu\'on a déjà lu décide de ce qu\'on peut encore lire.', 'Il faut connaître les concurrents, et garder l\'historique.'],
  ['Non-interférence', 'Contre les canaux cachés', 'Ce que fait le niveau haut ne doit rien changer à ce que voit le niveau bas.', 'Très difficile à démontrer sur un vrai système.'], ['Graham-Denning, HRU, Take-Grant', 'Les droits eux-mêmes', 'Comment un droit se crée, se transmet et se retire.', 'Ils décrivent des droits, pas des niveaux.'],
];
const LEX = X.LEX = [
  ['access control matrix', 'matrice des droits : qui peut quoi, sur quoi'], ['accountability', 'imputabilité : pouvoir dire qui a fait quoi, et lui en demander compte'], ['accreditation / authorization to operate', 'autorisation d\'exploiter, signée par celui qui répond du risque'], ['assurance', 'degré de confiance dans le fait qu\'un contrôle marche'], ['attestation', 'preuve signée de l\'état d\'une machine, donnée à un tiers'],
  ['baseline', 'socle de contrôles de départ'], ['break-glass account', 'accès de secours, scellé et surveillé'], ['certification', 'évaluation technique d\'un système, avant l\'autorisation'], ['clearance', 'habilitation d\'une personne'], ['common control', 'contrôle commun, partagé par plusieurs systèmes'], ['compensating control', 'mesure de compensation'], ['complete mediation', 'médiation complète : chaque accès est vérifié'], ['confinement', 'enfermer un programme dans ce qu\'il a le droit de toucher'], ['control', 'mesure de sécurité, et non vérification'], ['covert channel', 'canal caché'],
  ['defense in depth', 'défense en profondeur'], ['discretionary access control (DAC)', 'le propriétaire distribue les droits'], ['disposal', 'élimination d\'un système et de ses données'], ['evidence', 'preuve, élément de preuve ; « évidence » se dit obviousness'], ['fail secure', 'en panne, l\'état sûr est gardé'], ['fail safe', 'en panne, les personnes et les biens sont protégés'], ['fail open', 'en panne, le passage reste ouvert'], ['fail closed', 'en panne, le passage se ferme'], ['hardware security module (HSM)', 'boîtier dédié qui garde les clés et calcule avec elles'],
  ['label', 'étiquette de sécurité'], ['least privilege', 'moindre privilège'], ['mandatory access control (MAC)', 'le système impose les étiquettes'], ['need to know', 'besoin d\'en connaître'], ['object', 'ce qui est lu ou modifié'], ['policy', 'politique, règle décidée par la direction ; jamais une police'], ['privacy-enhancing technologies (programme 2027)', 'techniques qui réduisent l\'exposition des données personnelles'],
  ['reference monitor', 'moniteur de référence : l\'idée d\'un gardien par lequel tout passe'], ['requirement', 'exigence'], ['residual risk', 'risque résiduel'], ['rings of protection', 'anneaux de protection du processeur'], ['safety', 'sûreté des personnes et des biens'], ['security', 'sécurité face aux actes malveillants'], ['scoping', 'retirer du socle ce qui ne s\'applique pas'], ['security kernel', 'noyau de sécurité : le moniteur, réalisé pour de vrai'], ['segregation of duties', 'séparation des tâches'], ['stakeholder', 'partie prenante, et non actionnaire'], ['standard', 'règle interne obligatoire et mesurable, ou norme publiée'], ['star property', 'on n\'écrit pas en dessous de son niveau ; le programme dit « Star Model »'], ['strong star property', 'on n\'écrit qu\'à son propre niveau'], ['subject', 'personne ou programme qui agit'], ['sustainment', 'maintien en condition, dans la durée'],
  ['tailoring', 'adapter les contrôles du socle au contexte'], ['tranquility', 'une étiquette ne change pas pendant qu\'on s\'en sert'], ['trusted computing base (TCB)', 'tout ce qui doit marcher pour que la politique tienne'], ['trusted platform module (TPM)', 'puce de la machine qui garde des mesures et des clés'], ['two-person integrity (programme 2027)', 'aucun geste critique en solitaire'], ['validation', 'a-t-on construit le bon système ?'], ['verification', 'a-t-on construit le système correctement ?'],
];
PAGES.lexique = V => { const q = norm(V.ui.f.lex || ''); return head('Lexique', 'L\'examen n\'existe pas en français : reconnais le mot anglais, pense avec le sens français.', `<label class="cip-lx">${ic('search')}<input id="cip-lx" type="search" data-live="lex" value="${esc(V.ui.f.lex || '')}" placeholder="Filtrer" aria-label="Filtrer le lexique"></label>`) + card('', `<dl class="cip-dl">${lexRows(q)}</dl>`); };
const lexRows = q => LEX.filter(([a, b]) => norm(a + ' ' + b).includes(q)).map(([a, b]) => `<div><dt lang="en">${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('') || '<p class="cip-dim">Aucun terme.</p>';
LIVE.lex = (V, x, t) => { V.ui.f.lex = t.value; const d = V.root.querySelector('.cip-dl'); if (d) d.innerHTML = lexRows(norm(t.value)); };

// ===================================================================== compléments : défis, trajet retenu, dépendances, treillis, boucle de vie, attestation
const defis = V => { const L = V.L; return card('Six défis', `<p>Chacun se vérifie sur ton dernier geste. Un défi réussi le reste.</p><ol class="cip-def">${X.DEFI.map(([id, t, h]) => { const ok = L.def.includes(id), open = V.ui.f.def === id; return `<li class="${ok ? 'ok' : ''}">${ic(ok ? 'check' : 'flag')}<div><b>${esc(t)}</b>${ok ? '<span>Réussi</span>' : open ? `<span>${esc(h)}</span>` : `<button type="button" data-a="defi" data-x="${id}">Un coup de pouce</button>`}</div></li>`; }).join('')}</ol>`, { right: pill(`${L.def.length} sur 6`, L.def.length === 6 ? 'ok' : 'in') }); };
ACT.defi = (V, id) => { V.ui.f.def = id; V.paint(); };
{ const base = PAGES.banc; PAGES.banc = V => base(V) + defis(V); }

/* Trajet retenu dans l'enquête : on relie les lignes cochées dans l'ordre. Un maillon tient si l'objet ou le sujet est
   commun au geste précédent, dans le bon sens : ce qu'on lit entre dans la session, ce qu'on écrit entre dans l'objet. */
const routeOf = L => {
  const D = L.mon, ls = D.log.filter(l => L.inv.li.includes(l.n)).sort((a, b) => a.n - b.n), out = []; let here = null;
  ls.forEach(l => { const from = l.op === 'r' ? 'o:' + l.o : 's:' + l.s, to = l.op === 'r' ? 's:' + l.s : 'o:' + l.o; out.push({ l, from, to, gap: here != null && here !== from, no: !l.ok }); here = to; }); return out;
};
const routeSvg = L => {
  const D = L.mon, R = routeOf(L); if (!R.length) return empty('Aucune ligne retenue', 'Coche une première ligne du journal : le trajet se dessine ici.');
  const N = [{ id: R[0].from }]; R.forEach(r => { if (r.gap) N.push({ id: r.from, gap: true }); N.push({ id: r.to, at: r.l.at, no: r.no }); }); const W = 118, w = Math.max(700, N.length * W + 8);
  const nm = id => lines(M.nodeName(D, id), 14).slice(0, 2);
  const bad = R.find(r => r.no), gap = R.find(r => r.gap), first = R[0].from !== 'o:offre', last = R[R.length - 1].to !== 's:presse';
  const msg = bad ? `À ${bad.l.at}, le geste a été refusé : rien n'a pu passer par là.` : gap ? `Il manque un maillon avant ${gap.l.at} : comment l'information est-elle arrivée jusque-là ?` : first ? 'Le trajet ne part pas de l\'offre. D\'où vient le montant ?' : last ? 'Le trajet s\'arrête avant l\'envoi aux journaux.' : 'Le trajet est continu, de l\'offre aux journaux. Chaque ligne cochée est-elle nécessaire ?';
  return `<div class="cip-bd"><svg class="cip-rt" viewBox="0 0 ${w} 92" style="min-width:${Math.min(w, 900)}px" role="img" aria-label="Trajet reconstitué">${N.map((n, i) => { const x = 6 + i * W; return `<g class="${n.id[0]} ${n.no ? 'no' : ''}">${i ? `<path class="${n.gap ? 'gap' : ''}" d="M${x - 18} 46h16"/>` : ''}<rect x="${x}" y="24" width="98" height="44" rx="${n.id[0] === 's' ? 22 : 6}"/>${nm(n.id).map((t, k, A) => `<text x="${x + 49}" y="${50 + (k - (A.length - 1) / 2) * 15}">${esc(t)}</text>`).join('')}${n.at ? `<text class="h" x="${x + 49}" y="84">${esc(n.at)}</text>` : ''}</g>`; }).join('')}</svg></div>${ban(bad || gap || first || last ? 'wa' : 'info', esc(msg))}`;
};
{ const base = PAGES.enquete; PAGES.enquete = V => { const h = base(V), i = h.indexOf('<section', h.indexOf('</section>')); return h.slice(0, i) + card('Le trajet que tu as retenu', routeSvg(V.L)) + h.slice(i); }; }

// une dépendance tombe : combien de barrières restent devant chaque attaque ?
const depTest = V => {
  const L = V.L, A = X.PLAN[L.n].atk, deps = [...new Set(L.pl.on.map(k => X.CTL[k][2]))], cur = deps.includes(V.ui.f.dep) ? V.ui.f.dep : deps[0]; if (!deps.length) return '';
  const lost = L.pl.on.filter(k => X.CTL[k][2] === cur), rest = a => X.barriers(L, a).all.filter(k => X.CTL[k][2] !== cur);
  return card('Et si une dépendance tombait ?', `<p>Choisis ce qui tombe. Toutes les barrières qui s'appuient dessus tombent avec.</p><div class="cip-seg" role="group" aria-label="Dépendance perdue">${deps.map(d => `<button type="button" data-a="dep" data-x="${esc(d)}" aria-pressed="${d === cur}">${esc(d)}</button>`).join('')}</div><p>Perdu : ${lost.map(k => esc(X.CTL[k][1])).join(', ')}.</p><ul class="cip-need">${A.map(a => { const r = rest(a); return `<li class="${r.length ? 'ok' : 'ko'}">${ic(r.length ? 'check' : 'err')}<span><b>${esc(X.ATK[a][0])}</b> : ${r.length ? 'il reste ' + r.map(k => esc(X.CTL[k][1]).toLowerCase()).join(', ') : 'plus rien devant'}</span></li>`; }).join('')}</ul>`);
};
ACT.dep = (V, d) => { V.ui.f.dep = d; V.paint(); };
{ const base = PAGES.couches; PAGES.couches = V => base(V) + depTest(V); }

/* Treillis : tous les couples (niveau, catégories) pour deux niveaux et deux catégories. Un trait monte vers ce qui domine.
   Deux étiquettes peuvent être incomparables : ni l'une ni l'autre ne domine. */
const LAT = [[3, ['Santé', 'Contrats'], 350, 26], [3, ['Santé'], 150, 96], [3, ['Contrats'], 550, 96], [2, ['Santé', 'Contrats'], 350, 96], [3, [], 350, 166], [2, ['Santé'], 150, 166], [2, ['Contrats'], 550, 166], [2, [], 350, 236]];
const latDom = (a, b) => M.dom({ c: LAT[a][0], k: LAT[a][1] }, { c: LAT[b][0], k: LAT[b][1] });
const latTxt = i => `${LAT[i][0] === 3 ? 'Secret' : 'Confidentiel'}${LAT[i][1].length ? ' · ' + LAT[i][1].join(', ') : ''}`;
const lattice = V => {
  const P2 = V.ui.f.lat || [1, 2], [a, b] = P2; let e = '';
  LAT.forEach((x, i) => LAT.forEach((y, j) => { if (i !== j && latDom(i, j) && !LAT.some((z, k) => k !== i && k !== j && latDom(i, k) && latDom(k, j))) e += `<path d="M${x[2]} ${x[3] + 16}L${y[2]} ${y[3] - 16}"/>`; }));
  const up = LAT.map((x, i) => i).filter(i => latDom(i, a) && latDom(i, b)), join = up.find(i => up.every(j => latDom(j, i))), ab = latDom(a, b), ba = latDom(b, a);
  const msg = a === b ? 'La même étiquette : lire et écrire sont permis dans les deux sens.' : ab ? `« ${latTxt(a)} » domine « ${latTxt(b)} ». Un sujet du premier niveau lit le second, sans pouvoir y écrire.` : ba ? `« ${latTxt(b)} » domine « ${latTxt(a)} ». Un sujet du premier niveau peut écrire dans le second, sans pouvoir le lire.` : 'Aucune des deux ne domine l\'autre : elles sont incomparables. Ni lecture, ni écriture, dans aucun sens.';
  return card('Treillis : qui domine qui ?', `<p>Clique sur deux étiquettes. En anglais, cette figure s'appelle un <b lang="en">lattice</b>.</p><div class="cip-bd"><svg class="cip-lat" viewBox="0 0 700 264" role="group" aria-label="Treillis des étiquettes">${e}${LAT.map((x, i) => `<g class="${P2.includes(i) ? 'on' : ''} ${i === join && a !== b ? 'jn' : ''}" data-a="lat" data-x="${i}" role="button" tabindex="0" aria-pressed="${P2.includes(i)}" aria-label="${esc(latTxt(i))}"><rect x="${x[2] - 94}" y="${x[3] - 17}" width="188" height="34" rx="8"/><text x="${x[2]}" y="${x[3] + 4}">${esc(latTxt(i))}</text></g>`).join('')}</svg></div>${ban('info', esc(msg) + (a !== b ? `<br>Un document qui mélange les deux doit porter l'étiquette <b>${esc(latTxt(join))}</b>.` : ''))}`);
};
ACT.lat = (V, i) => { const p = V.ui.f.lat || [1, 2]; V.ui.f.lat = [p[1], +i]; V.paint(); };
{ const base = PAGES.modeles; PAGES.modeles = V => { const h = base(V), i = h.lastIndexOf('<section'); return h.slice(0, i) + lattice(V) + h.slice(i); }; }

// la boucle de vie : neuf étapes sur un cercle, colorées par ton jugement
const loopSvg = L => { const N = X.STG.length; return `<svg class="cip-loop" viewBox="0 0 700 220" role="img" aria-label="Neuf étapes : ${X.STG.map(s => s[2] + (L.cy.st[s[0]] == null ? ', à juger' : L.cy.st[s[0]] ? ', tenue' : ', à reprendre')).join(' ; ')}">${X.STG.map((s, i) => { const t = Math.PI * (1 + 2 * i / N) + .35, x = 350 + 250 * Math.cos(t), y = 110 + 74 * Math.sin(t), v = L.cy.st[s[0]]; const t2 = t + 2 * Math.PI / N, x2 = 350 + 250 * Math.cos(t2), y2 = 110 + 74 * Math.sin(t2); return `${i < N - 1 ? `<path d="M${x.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}"/>` : ''}<g class="${v == null ? '' : v ? 'ok' : 'ko'}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="17"/><text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}">${i + 1}</text></g>`; }).join('')}<text class="m" x="350" y="106">Security review</text><text class="s" x="350" y="126">à chaque étape, sans fin (programme 2027)</text></svg>`; };
{ const base = PAGES.etapes; PAGES.etapes = V => base(V).replace('<ol class="cip-stg">', `${card('', loopSvg(V.L))}<ol class="cip-stg">`); }

/* Attestation à distance : le vérificateur tire un nombre au hasard, le TPM signe ses registres avec ce nombre, le
   vérificateur compare. Le nombre empêche de rejouer une vieille réponse. */
const attest = (V, k) => {
  const f = V.ui.f, st = f.att && f.att.k === k ? f.att : null; const same = X.seal(k) === X.seal(k, true), old = st && st.replay;
  const step = (n, a, t) => `<li><i>${n}</i><div><b>${a}</b><span>${t}</span></div></li>`;
  return card('Attestation à distance', `<p>Le HSM pourrait refuser de parler à une machine douteuse. Pour cela, il doit pouvoir vérifier son démarrage <b>de loin</b>.</p>${st ? `<ol class="cip-att">${step(1, 'Le vérificateur envoie un nombre tiré au hasard', `<code>${st.n.slice(0, 16)}</code>`)}${step(2, `${X.SRV[k].n} renvoie ses mesures, signées par son TPM`, old ? 'Réponse enregistrée la semaine dernière, avec l\'ancien nombre.' : `Empreinte de l'ensemble : ${sh(X.seal(k))}`)}${step(3, 'Le vérificateur compare', old ? 'La signature est vraie, mais elle porte un autre nombre. Refusé.' : same ? 'Bon nombre, bonnes mesures. Accepté.' : 'Bon nombre, mais des mesures inattendues. Refusé, et une alerte part.')}</ol>` : ''}<div class="cip-acts">${btn('Demander une attestation', 'att', { x: k, i: 'check' })}${btn('Rejouer une vieille réponse', 'attold', { x: k, i: 'loop' })}</div>`);
};
ACT.att = (V, k) => { V.ui.f.att = { k, n: X.util.sha256(k + (V.ui.f.attn = (V.ui.f.attn || 0) + 1)) }; V.paint(); }; ACT.attold = (V, k) => { ACT.att(V, k); V.ui.f.att.replay = true; };
{ const base = PAGES.demarrage; PAGES.demarrage = (V, id) => { const ks = X.srvs(V.L), k = ks.includes(id) ? id : ks[0]; return base(V, id) + (V.L.bt.srv[k].run ? attest(V, k) : ''); }; }

/* Points à relire : ce qui manque ou date d'avant ta dernière modification. La console ne dit pas si un choix est bon, seulement
   si la note tient debout : une décision sans preuve ou un essai périmé se voient ici. */
const loose = L => {
  const o = [], add = (t, go) => o.push([t, go]), w = WORK[L.n], unread = X.docsOf(L.n).filter(d => !L.rd[d.id]);
  if (unread.length) add(`${unread.length} document${unread.length > 1 ? 's ne sont pas lus' : ' n\'est pas lu'} : « ${unread[0].t} »${unread.length > 1 ? ' et la suite' : ''}.`, 'docs/' + unread[0].id);
  if (w.includes('releves')) Object.entries(L.con).forEach(([id, c]) => { if (!c.p || c.f == null) add(`Le constat sur « ${X.relLine(L.n, id)[1].trim().split(/\s{2,}/)[0]} » n'a pas ${!c.p ? 'de principe' : 'de correction'}.`, 'releves'); });
  if (w.includes('essais') && Object.keys(L.rep).length < 4) add('Les incidents n\'ont pas tous été rejoués avec les dernières corrections.', 'essais');
  if (w.includes('fuites') && L.hunt !== X.monSig(L)) add(L.hunt ? 'La recherche de trajets date d\'avant tes derniers changements.' : 'La recherche de trajets n\'a jamais été lancée.', 'fuites');
  if (w.includes('couches') && L.pl.ran !== X.planSig(L)) add(L.pl.ran ? 'Le plan a changé depuis les dernières attaques rejouées.' : 'Les attaques n\'ont pas été rejouées sur ce plan.', 'couches');
  if (w.includes('annee') && L.bud.ran !== X.budSig(L)) add('L\'année n\'a pas été rejouée avec ces contrôles.', 'annee');
  if (w.includes('ecarts')) X.left(L).forEach(r => { const e = L.bud.ex[r] || {}; if (!e.who || !e.comp || !e.rev) add(`${r} n'a pas de contrôle, et le risque n'est pas entièrement décrit.`, 'ecarts'); });
  if (w.includes('demarrage')) X.srvs(L).forEach(k => { const b = L.bt.srv[k]; if (b.dec && !b.ev) add(`La décision sur ${X.SRV[k].n} ne cite aucune preuve.`, 'demarrage/' + k); if (b.blind) add(`La clé de ${X.SRV[k].n} a été scellée sur un état non vérifié.`, 'demarrage/' + k); });
  if (w.includes('etapes')) X.STG.forEach(([id, , fr]) => { if (L.cy.st[id] != null && !L.cy.ev[id]) add(`« ${fr} » est jugée sans phrase à l'appui.`, 'etapes'); });
  if (w.includes('porte') && L.gate.dec && (!L.gate.who || !L.gate.rev)) add('L\'autorisation n\'a pas de signature ou pas de date de revue.', 'porte');
  return o;
};
{ const base = PAGES.note; PAGES.note = V => { const l = loose(V.L); return base(V) + card('Avant de l\'envoyer', l.length ? `<ul class="cip-mails">${l.map(([t, go]) => `<li><button type="button" data-go="${go}">${ic('warn')}<span><b>${esc(t)}</b></span>${ic('right')}</button></li>`).join('')}</ul>` : `<p>Rien ne manque et rien n'est périmé. Cela ne dit pas que tes choix sont bons : relis-les une dernière fois.</p>`, { right: pill(l.length ? `${l.length} à relire` : 'Complète', l.length ? 'wa' : 'ok') }); }; }

// comparer deux enveloppes : garder une variante de côté, puis lire les écarts
const variant = V => {
  const L = V.L, a = V.ui.f.va, c = X.cost(L); if (!a) return card('Comparer deux choix', `<p>Garde ton choix actuel de côté, modifie-le, puis compare.</p>${btn('Garder ce choix de côté', 'keep', { dis: !L.bud.on.length })}`);
  const F = { bud: { on: a } }, d = X.cost(F), row = (t, x, y) => `<tr><th scope="row">${t}</th><td>${x}</td><td>${y}</td></tr>`; const names = l => l.map(k => esc(X.CAT[k][0])).join('<br>') || 'aucun', left = o => X.left(o).join(', ') || 'aucune';
  return card('Comparer deux choix', `<div class="cip-tw"><table class="cip-t"><thead><tr><th scope="col"></th><th scope="col">Gardé de côté</th><th scope="col">Choix actuel</th></tr></thead><tbody>${row('Dépense', eur(d.eur), eur(c.eur))}${row('Travail', d.day + ' jours', c.day + ' jours')}${row('Exigences sans contrôle', left(F), left(L))}${row('Seulement ici', names(a.filter(k => !L.bud.on.includes(k))), names(L.bud.on.filter(k => !a.includes(k))))}</tbody></table></div><div class="cip-acts">${btn('Reprendre le choix gardé', 'back')}${btn('Garder le choix actuel à la place', 'keep')}</div>`);
};
ACT.keep = V => { V.ui.f.va = V.L.bud.on.slice(); V.toast('Choix gardé de côté.', 'ok'); V.paint(); };
ACT.back = V => { const a = V.ui.f.va, cur = V.L.bud.on.slice(); cur.filter(k => !a.includes(k)).concat(a.filter(k => !cur.includes(k))).forEach(k => V.act('bud.on', { k }, '', true)); V.paint(); };
{ const base = PAGES.controles; PAGES.controles = V => base(V) + variant(V); }

/* Clark-Wilson : la donnée protégée (CDI) ne se touche que par un programme certifié (TP). La politique est une liste de
   triplets (personne, programme, donnée) ; un triplet peut être bien formé et refusé quand même, pour séparer les tâches. */
const CW = {
  who: { antoine: 'Antoine, billetterie', lina: 'Lina, chargée des ventes', quentin: 'Quentin, administrateur' }, tp: { rem: 'Rembourser un billet', val: 'Valider un remboursement', sql: 'Éditeur de base de données' }, cdi: { caisse: 'Journal de caisse', liste: 'Liste des billets valides' },
  ok: ['lina|rem|caisse', 'lina|rem|liste', 'antoine|val|caisse', 'antoine|rem|caisse', 'antoine|rem|liste'], cert: ['rem', 'val'],
};
const cwAsk = f => {
  const { who, tp, cdi } = f, R = []; R.push([CW.cert.includes(tp), 'Le programme est-il certifié ?', CW.cert.includes(tp) ? 'Oui : relu, testé, et il écrit une trace.' : 'Non : un éditeur libre peut écrire n\'importe quoi, sans contrôle ni trace.']);
  R.push([CW.ok.includes([who, tp, cdi].join('|')), 'Le triplet est-il dans la liste ?', CW.ok.includes([who, tp, cdi].join('|')) ? 'Oui : cette personne, par ce programme, sur cette donnée.' : 'Non : le droit porte sur les trois à la fois, pas sur la donnée seule.']);
  if (tp === 'val') R.push([f.last !== who, 'Une autre personne a-t-elle fait la première moitié ?', !f.last ? 'Aucun remboursement n\'attend une validation.' : f.last !== who ? `Oui : ${esc(CW.who[f.last])} a saisi le remboursement.` : 'Non : la même personne saisirait et validerait.']);
  if (tp === 'val' && !f.last) R[R.length - 1][0] = false; return R;
};
PAGES.operations = V => {
  const f = V.ui.f.cw = V.ui.f.cw || { who: 'lina', tp: 'rem', cdi: 'caisse', last: '', log: [] }; const pick = (k, t) => `<fieldset><legend>${t}</legend>${radios(t, 'cw', k, Object.entries(CW[k]), f[k])}</fieldset>`;
  return head('Opérations certifiées', 'Clark-Wilson ne parle pas de niveaux. Il demande : par quel programme, et avec qui d\'autre ?', btn('Tenter l\'opération', 'cwgo', { i: 'play', pri: true })) +
    card('', `<div class="cip-three">${pick('who', 'Personne')}${pick('tp', 'Programme (transformation procedure)')}${pick('cdi', 'Donnée (constrained data item)')}</div>`) +
    card('Résultat', f.res ? `<div class="cip-vd ${f.res.every(r => r[0]) ? 'ok' : 'ko'}" aria-live="polite"><h3>${ic(f.res.every(r => r[0]) ? 'check' : 'err')}${f.res.every(r => r[0]) ? 'Accordé' : 'Refusé'}</h3><ul>${f.res.map(r => `<li class="${r[0] ? 'ok' : 'ko'}">${ic(r[0] ? 'check' : 'err')}<div><b>${r[1]}</b><span>${r[2]}</span></div></li>`).join('')}</ul></div>` : empty('Rien n\'a été tenté', 'Fais saisir un remboursement par Lina, puis essaie de le faire valider.')) +
    (f.log.length ? card('Trace, écrite par les programmes', `<ol class="cip-tr">${f.log.map(l => `<li>${esc(l)}</li>`).join('')}</ol>`) : '');
};
CHG.cw = (V, k, t) => { V.ui.f.cw[k] = t.value; V.ui.f.cw.res = null; V.paint(); };
ACT.cwgo = V => { const f = V.ui.f.cw; f.res = cwAsk(f); if (f.res.every(r => r[0])) { f.log = f.log.concat(`${CW.who[f.who]} : ${CW.tp[f.tp].toLowerCase()}, ${CW.cdi[f.cdi].toLowerCase()}`).slice(-6); f.last = f.tp === 'rem' ? f.who : ''; } V.paint(); };

// Responsabilité partagée : ce qui reste au client selon la formule achetée
const SHR = {
  mode: { onp: 'Chez soi (on-premises)', iaas: 'IaaS : on loue des machines', paas: 'PaaS : on loue une plateforme', saas: 'SaaS : on loue un logiciel' },
  rows: [['Données et leur classement', 'cccc', 'Toujours au client. Aucun contrat ne fait du fournisseur le propriétaire du risque.'], ['Comptes, droits et second facteur', 'cccc', 'Le fournisseur donne l\'outil, le client choisit qui entre.'], ['Application', 'ccct', 'En PaaS, le code reste au client. En SaaS, il lui reste les réglages.'], ['Système et correctifs', 'ccff', 'En IaaS, une machine louée se corrige comme une machine achetée.'], ['Réseau virtuel et filtrage', 'cctf', 'En PaaS, la règle est souvent partagée : à lire dans le contrat.'], ['Matériel et bâtiment', 'cfff', 'Le client demande une preuve (rapport d\'audit), il ne visite pas.'], ['Sauvegarde des données', 'cctt', 'La ligne la plus souvent mal comprise : la haute disponibilité n\'est pas une sauvegarde.']],
};
PAGES.partage = V => {
  const k = V.ui.f.shr || 'onp', i = Object.keys(SHR.mode).indexOf(k), W = { c: ['Client', 'in'], f: ['Fournisseur', ''], t: ['Partagé, à écrire au contrat', 'wa'] };
  return head('Partage avec le fournisseur', 'Ce partage est un cas courant, pas une loi : le contrat signé fait foi.') + `<div class="cip-seg" role="group" aria-label="Formule">${Object.entries(SHR.mode).map(([q, t]) => `<button type="button" data-a="shr" data-x="${q}" aria-pressed="${q === k}">${esc(t)}</button>`).join('')}</div>` +
    card('Qui s\'en occupe ?', `<div class="cip-tw"><table class="cip-t"><thead><tr><th scope="col">Sujet</th><th scope="col">Qui</th><th scope="col">À savoir</th></tr></thead><tbody>${SHR.rows.map(([t, m, n]) => `<tr><th scope="row">${t}</th><td>${pill(...W[m[i]])}</td><td>${n}</td></tr>`).join('')}</tbody></table></div>`) + ban('info', `En ${k === 'onp' ? 'gardant tout chez soi' : k === 'saas' ? 'louant un logiciel' : k === 'paas' ? 'louant une plateforme' : 'louant l\'infrastructure'}, il reste ${SHR.rows.filter(r => r[1][i] !== 'f').length} sujets sur ${SHR.rows.length} où Aurora a quelque chose à faire.`);
};
ACT.shr = (V, k) => { V.ui.f.shr = k; V.paint(); };
})(typeof window !== 'undefined' ? window : globalThis);

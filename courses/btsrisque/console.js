/* Uptime · BTS SIO SISR — Risques, obligations et preuves : deux applications d'Aurora dans le même cadre.
   « Aurora Risques » (besoins, risques, conséquences, droit, archives, échéances, procédures) et « Coffre de preuves »
   (collecte, dépôt, suivi, plainte). Cadre et composants repris du cours « Analyse de risque et PSSI », simplifiés pour un
   débutant. Montage : X.mount(app)(el, ctx). Toute mutation passe par X.act puis ctx.changed(). Classes préfixées .rq-. */
(function (G) {
'use strict';
const X = G.RISQ, U = X.util; const { esc, T, eur, num, words } = U;
const P = d => `<path d="${d}"/>`;
const IC = {
  plug: P('M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5'), power: P('M12 3v9') + P('M6.5 7a8 8 0 1 0 11 0'), disk: '<ellipse cx="12" cy="6" rx="8" ry="3"/>' + P('M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'), chip: '<rect x="7" y="7" width="10" height="10" rx="1"/>' + P('M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4'), scale: P('M12 4v16M7 20h10M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z'), box: P('M3 7h18v13H3zM5 3h14l2 4H3zM10 12h4'), phone: P('M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'),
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
const ic = (n, c = '') => `<svg class="rq-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = '<svg class="rq-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity=".15"/><path d="M16 6 8 9.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12.5 16.5 15 19l4.5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PAL = '<svg class="rq-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="5" width="26" height="22" rx="4" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="16" cy="16" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16 11v3M16 18v3M11 16h3M18 16h3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

// ===================================================================== navigation des deux applications
const APPS = {
  rq: { name: 'Aurora Risques', host: 'risques.aurora.local', logo: LOGO, ph: 'Chercher un risque, un texte, un organisme…', home: 'home', nav: [
    { k: 'home', t: 'Tableau de bord', i: 'home' }, { k: 'dossier', t: 'Dossier complet', i: 'layers' }, { k: 'messages', t: 'Messages', i: 'mail' },
    { sec: 'Peser', items: [['besoins', 'Besoins de sécurité', 'scale'], ['risques', 'Registre des risques', 'list'], ['matrice', 'Matrice', 'grid'], ['effets', 'Conséquences', 'bolt'], ['chemin', 'Le chemin de l\'intrus', 'route']] },
    { sec: 'Respecter la loi', items: [['qualif', 'Qualifier les faits', 'flag'], ['echeances', 'Obligations et délais', 'clock'], ['archives', 'Archivage légal', 'box'], ['finarchive', 'Jusqu\'à quand ?', 'chart'], ['proc', 'Contrôle des procédures', 'check']] },
    { sec: 'S\'appuyer', items: [['textes', 'Textes et sources', 'book'], ['aide', 'Qui appeler ?', 'phone'], ['lexique', 'Lexique', 'search'], ['modeles', 'Modèles commentés', 'doc'], ['cas', 'Cas d\'entraînement', 'flag']] },
    { sec: 'Rendre compte', items: [['note', 'Note à la direction', 'send'], ['trace', 'Ma trace', 'edit'], ['journal', 'Journal', 'doc']] },
  ] },
  cp: { name: 'Coffre de preuves', host: 'preuves.aurora.local', logo: PAL, ph: 'Chercher une pièce…', home: 'coffre', nav: [
    { sec: 'Recueillir', items: [['scene', 'Sur place', 'eye'], ['traces', 'Où chercher ?', 'search'], ['lire', 'Lire un journal', 'list'], ['depot', 'Déposer une pièce', 'plus']] },
    { sec: 'Conserver', items: [['coffre', 'Pièces du coffre', 'lock'], ['acces', 'Accès au coffre', 'users'], ['journal', 'Journal du coffre', 'doc']] },
    { sec: 'Remettre', items: [['plainte', 'Projet de plainte', 'stamp']] },
  ] },
};
const TITLES = {}; for (const a of Object.values(APPS)) for (const n of a.nav) for (const [k, t] of n.items || [[n.k, n.t]]) TITLES[k] = t;
const SUB = { 'effets/cout': 'La facture', 'archives/lots': 'Lots archivés', 'archives/acces': 'Accès aux archives', 'proc/schema': 'Schéma et commutateur' };

// ===================================================================== composants
const btn = (t, a, o = {}) => `<button type="button" class="rq-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const lk = (t, go) => `<a href="javascript:void 0" class="rq-lk" data-go="${esc(go)}">${t}</a>`;
const pill = (t, k = '') => `<span class="rq-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="rq-ban ${k}" role="${k === 'ko' ? 'alert' : 'note'}">${ic(k === 'ok' ? 'ok' : k === 'ko' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="rq-card ${o.cls || ''}">${t ? `<header class="rq-ch"><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="rq-cb">${body}</div></section>`;
const kpi = (label, val, sub, k = '') => `<div class="rq-kpi ${k}"><small>${esc(label)}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const fld = (label, inner, hint) => `<label class="rq-f"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const opt = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
const avatar = id => `<span class="rq-av" title="${esc(X.who(id))}" aria-hidden="true">${esc(X.initials(id))}</span>`;
const person = id => (id ? `<span class="rq-per">${avatar(id)}<span>${esc(X.who(id))}</span></span>` : '<span class="rq-dim">Non désigné</span>');
const tabs = (V, items, cur) => `<div class="rq-tabs" role="tablist">${items.map(([go, t]) => `<button type="button" role="tab" aria-selected="${cur === go}" class="${cur === go ? 'on' : ''}" data-go="${go}">${esc(t)}</button>`).join('')}</div>`;
const head = (t, sub, right = '') => `<div class="rq-ph"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="rq-phr">${right}</div></div>`;
const x = a => esc(JSON.stringify(a));
// bouton et liste déroulante reliés à une action du modèle : [action, arguments, message de réussite]
const act = (t, op, args, ok, o = {}) => btn(t, 'do', Object.assign({}, o, { x: JSON.stringify([op, args, ok || '']) }));
const pick = (op, args, list, v, label, o = {}) => `<select data-c="do" data-x="${x([op, args])}" aria-label="${esc(label)}" class="${o.cls || ''}" ${o.dis ? 'disabled' : ''}>${opt(list, v, o.empty)}</select>`;
const lvl = l => (l == null ? '<span class="rq-dim">à noter</span>' : `<span class="rq-lvl rq-l${l}">${X.LEVELS[l]}</span>`);
const chipG = g => `<span class="rq-g rq-g${g || 0}" title="Gravité ${g ? esc(X.GRAV[g]) : 'à noter'}">G${g || '?'}</span>`;
const chipV = v => `<span class="rq-v rq-v${v || 0}" title="Vraisemblance ${v ? esc(X.VRAI[v]) : 'à noter'}">V${v || '?'}</span>`;
const crumbs = (app, route) => { const A = APPS[app], p = route.split('/'), out = [[A.home, A.name]]; if (p[0] !== A.home) out.push([p[0], TITLES[p[0]] || p[0]]); if (p[1]) out.push([route, SUB[route] || p[1]]); return `<nav class="rq-bc" aria-label="Fil d'Ariane">${out.map(([g, t], i) => (i < out.length - 1 ? `<a href="javascript:void 0" data-go="${esc(g)}">${esc(t)}</a>${ic('right', 'xs')}` : `<span aria-current="page">${esc(t)}</span>`)).join('')}</nav>`; };
// échelle de 1 à 4 : boutons radio avec le texte complet de chaque niveau
const scale4 = (name, labels, cur, op, args) => `<div class="rq-scale" role="radiogroup" aria-label="${esc(name)}">${labels.map((t, i) => `<label class="rq-sc ${cur === i + 1 ? 'on' : ''}"><input type="radio" name="${esc(name)}" value="${i + 1}" data-c="do" data-x="${x([op, args])}" ${cur === i + 1 ? 'checked' : ''}><b>${i + 1}</b><span>${esc(t)}</span></label>`).join('')}</div>`;
const table = (cols, rows, cls = '') => `<div class="rq-tw"><table class="rq-t ${cls}"><thead><tr>${cols.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const tr = (cells, a = '') => `<tr ${a}>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
const src = t => `<a class="rq-src" href="${esc(t.src)}" target="_blank" rel="noopener noreferrer">${esc(t.by)}</a>`;
const texte = id => X.TEXTES.find(t => t.id === id);
const goBtn = (t, go, o = {}) => btn(t, '', o).replace('<button', `<button data-go="${esc(go)}"`);
const hashTxt = h => `<code class="rq-hash" title="${esc(h)}">${h.slice(0, 16)}…${h.slice(-8)}</code>`;
// critères d'un texte rédigé : coche verte dès que le critère est rempli
const crits = (list, s) => { const m = X.missing(list, s); return `<ul class="rq-crits" aria-label="Critères">${list.map(c => `<li class="${m.includes(c[0]) ? '' : 'ok'}">${ic(m.includes(c[0]) ? 'clock' : 'ok')}<span>${esc(c[1])}</span></li>`).join('')}</ul>`; };

// ===================================================================== montage
X.mount = app => function (el, ctx) {
  const APP = APPS[app], L = ctx.L; L.ui = L.ui || {}; if (!L.ui[app]) L.ui[app] = APP.home;
  const ui = { f: {}, q: {}, modal: null, toasts: [], nav: null, gq: '', acct: false };
  const root = document.createElement('div'); root.className = 'rq-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root, app };
  const emit = () => ctx.setUrl && ctx.setUrl(APP.host + '/' + L.ui[app]);
  V.go = r => { ui.modal = null; ui.acct = false; L.ui[app] = r; render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.rq-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, okMsg) => { try { const r = X.act(L, op, a); if (okMsg) V.toast(typeof okMsg === 'function' ? okMsg(r) : okMsg, 'ok'); ctx.changed && ctx.changed(); render(); return r === undefined ? true : r; } catch (e) { if (!e.rq) console.error(e); V.toast(esc(e.message), 'ko'); render(); return undefined; } };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'ko' ? 7000 : 4000); };
  V.F = key => (ui.f[key] = ui.f[key] || {});
  V.fv = (key, f, d) => { const o = ui.f[key]; return o && o[f] !== undefined ? o[f] : d; };
  V.clear = key => { delete ui.f[key]; };
  V.paint = () => render();
  function paintToasts() { const t = root.querySelector('.rq-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="rq-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  function badgeFor(k) {
    let n = 0;
    if (k === 'messages') n = L.msgs.filter(m => !m.read).length;
    if (k === 'depot') n = L.bac.length;
    if (k === 'coffre') n = L.pieces.filter(p => !p.flag && X.pieceIssues(p).length).length;
    return n ? `<em class="rq-nb" aria-label="${n} à traiter">${n}</em>` : '';
  }
  function navHTML() {
    const cur = L.ui[app].split('/')[0];
    const item = (k, t, i) => `<button type="button" class="rq-ni ${cur === k ? 'on' : ''}" data-go="${k}" ${cur === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${esc(t)}</span>${badgeFor(k)}</button>`;
    return `<div class="rq-nstudy"><small>Dossier ouvert</small><b>${esc(L.inc.n)}</b><span>Découvert ${esc(T.long(L.inc.known).replace(/ 20\d\d/, ''))}, ${T.h(L.inc.known)}</span></div>` + APP.nav.map(n => (n.sec ? `<div class="rq-nsec"><p>${esc(n.sec)}</p>${n.items.map(([k, t, i]) => item(k, t, i)).join('')}</div>` : item(n.k, n.t, n.i))).join('');
  }
  function topHTML() {
    const res = ui.gq.trim().length >= 2 ? X.search(L, ui.gq, app) : null;
    return `<header class="rq-top"><button type="button" class="rq-ib rq-burger" data-a="burger" aria-label="Menu">${ic('menu')}</button>
      <div class="rq-brand" data-go="${APP.home}">${APP.logo}<b>${APP.name}</b></div><span class="rq-sim" title="Outil simulé : personnes, entreprises et données fictives">Simulation</span>
      <div class="rq-gs">${ic('search')}<input type="search" data-k="__gs" value="${esc(ui.gq)}" placeholder="${APP.ph}" aria-label="Rechercher" autocomplete="off">
      ${res ? `<div class="rq-gsr" role="listbox">${res.length ? res.map(([k, t, go]) => `<button type="button" role="option" data-go="${esc(go)}"><small>${esc(k)}</small><span>${esc(t)}</span></button>`).join('') : '<p>Aucun résultat.</p>'}</div>` : ''}</div>
      <div class="rq-topr"><span class="rq-date" title="Date et heure simulées">${ic('clock')}<span>${esc(T.long(L.now))}, ${T.h(L.now)}</span></span><span class="rq-mew"><button type="button" class="rq-me" data-a="acct" aria-haspopup="true" aria-expanded="${!!ui.acct}">${avatar('me')}<span>Alternant·e</span>${ic('chev', 'xs')}</button>
      ${ui.acct ? `<div class="rq-acm" role="menu"><div class="rq-acmh">${avatar('me')}<div><b>Alternant·e</b><small>Service informatique, Aurora</small></div></div><dl><dt>Rôle</dt><dd>Tient le dossier, sous la responsabilité de Karim</dd><dt>Ne signe pas</dt><dd>La plainte et les notifications</dd></dl><button type="button" role="menuitem" data-go="journal">${ic('clock')}<span>Voir le journal</span></button></div>` : ''}</span></div></header>`;
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae) && ae.dataset && ae.dataset.c) { fsel = `[data-x="${CSS.escape(ae.dataset.x)}"]${ae.type === 'radio' ? `[value="${CSS.escape(ae.value)}"]` : ''}`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } } else if (ae && root.contains(ae) && ae.dataset && ae.dataset.k) { fsel = `[data-k="${ae.dataset.k}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } }
    const sc = (root.querySelector('.rq-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 900; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 560);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { page = PAGE(V); } catch (e) { console.error(e); page = `<div class="rq-pg">${ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message))}</div>`; }
    root.innerHTML = `${topHTML()}<div class="rq-body ${navOpen ? '' : 'navc'}"><nav class="rq-nav" aria-label="Navigation">${navHTML()}</nav>${narrow && navOpen ? '<div class="rq-scrim" data-a="burger"></div>' : ''}<main class="rq-main"><div class="rq-pg">${typo(crumbs(app, L.ui[app]) + page + helpBox(L.ui[app].split("/")[0]))}</div></main></div>${ui.modal ? modalHTML(V) : ''}<div class="rq-toasts" aria-live="polite"></div>`;
    paintToasts(); const m = root.querySelector('.rq-main'); if (m) m.scrollTop = sc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
    if (ui.modal) { const d = root.querySelector('.rq-modal [data-autofocus], .rq-modal button'); if (d && !root.querySelector('.rq-modal').contains(document.activeElement)) d.focus(); }
  }
  // critères d'un texte en cours de frappe : mis à jour sans redessiner la page
  function paintLive(t) { const box = root.querySelector('.rq-live'); if (box) box.innerHTML = crits(X[t.dataset.live], t.value); }
  root.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); const a = e.target.closest('[data-a]');
    if (ui.acct && !e.target.closest('.rq-mew')) { ui.acct = false; if (!g && !a) { render(); return; } }
    if (a && root.contains(a) && !a.disabled && a.tagName !== 'SELECT' && a.type !== 'checkbox' && a.type !== 'radio') { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (g && root.contains(g)) { e.preventDefault(); ui.gq = ''; if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (!t.dataset.k) return; store(t); if (t.dataset.k === '__gs' || t.dataset.k === 'lex') render(); else if (t.dataset.live) paintLive(t); });
  root.addEventListener('change', e => {
    const t = e.target; if (t.dataset.k) { store(t); if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio' || t.type === 'date') render(); }
    if (t.dataset.c) { const f = CH[t.dataset.c]; if (f) f(V, t.dataset.x, t); }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.acct) { ui.acct = false; render(); } else if (ui.modal) { ui.modal = null; render(); } else if (ui.gq) { ui.gq = ''; render(); } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.k === '__gs') { const b = root.querySelector('.rq-gsr [data-go]'); if (b) b.click(); }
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
  return { destroy() { if (ro) ro.disconnect(); }, go(r) { if (r) { L.ui[app] = String(r).replace(APP.host + '/', '') || APP.home; render(); } } };
};

// champ de formulaire mémorisé (data-k = "form|champ")
const inp = (V, form, f, d, o = {}) => `<input type="${o.type || 'text'}" data-k="${form}|${f}" value="${esc(V.fv(form, f, d == null ? '' : d))}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.attrs || ''} aria-label="${esc(o.label || f)}">`;
const sel = (V, form, f, list, d, empty, o = {}) => `<select data-k="${form}|${f}" aria-label="${esc(o.label || f)}" ${o.attrs || ''}>${opt(list, V.fv(form, f, d), empty)}</select>`;
const txt = (V, form, f, d, o = {}) => `<textarea data-k="${form}|${f}" rows="${o.rows || 3}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} aria-label="${esc(o.label || f)}">${esc(V.fv(form, f, d == null ? '' : d))}</textarea>`;
const chk = (V, form, f, val, init, label) => { const cur = V.fv(form, f, init); return `<label class="rq-chk"><input type="checkbox" data-k="${form}|${f}" data-arr value="${esc(val)}" data-init='${esc(JSON.stringify(init || []))}' ${(cur || []).includes(val) ? 'checked' : ''}><span>${label}</span></label>`; };
// ===================================================================== modales (confirmation)
function modalHTML(V) {
  const m = V.ui.modal; return `<div class="rq-ov" data-a="modal-close"></div><div class="rq-modal" role="dialog" aria-modal="true" aria-labelledby="rqmt"><header><h2 id="rqmt">${esc(m.t)}</h2><button type="button" class="rq-ib" data-a="modal-close" aria-label="Fermer">${ic('x')}</button></header><div class="rq-mb">${m.b}</div><footer>${btn('Annuler', 'modal-close', { cls: 'ghost' })}${btn(m.ok || 'Confirmer', 'modal-ok', { pri: true, cls: 'dang' }).replace('<button', '<button data-autofocus')}</footer></div>`;
}
const confirm = (V, t, b, fn, ok) => { V.ui.modal = { t, b, fn, ok }; V.paint(); };const area = (V, form, f, d, live, o = {}) => `<textarea data-k="${form}|${f}" data-live="${live}" rows="${o.rows || 8}" placeholder="${esc(o.ph || '')}" aria-label="${esc(o.label || f)}">${esc(V.fv(form, f, d))}</textarea>`;

// ===================================================================== pages
const PAGES = { rq: {}, cp: {} };
function PAGE(V) { const [p, a, b] = V.L.ui[V.app].split('/'); const set = PAGES[V.app]; return (set[p] || set[APPS[V.app].home])(V, a, b); }
const RQ = PAGES.rq, CP = PAGES.cp;

// ---------------------------------------------------------------- tableau de bord
RQ.home = V => {
  const L = V.L, td = X.todo(L), noted = L.risks.filter(r => r.g && r.v), crit = noted.filter(r => X.resid(r).lvl >= 3).length;
  const oui = X.OBL.filter(o => L.obl[o.id].a === 'oui'), fait = oui.filter(o => L.obl[o.id].done).length;
  const age = T.n(L.now) - T.n(L.inc.known);
  const hh = m => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
  const reste = 4320 - age;
  return head(esc(L.inc.n), `Découvert ${esc(T.full(L.inc.known))}. Tout ce que tu fais ici reste dans la simulation.`, goBtn('Lire les messages', 'messages', { i: 'mail' }))
    + `<div class="rq-kpis">${kpi('Depuis la découverte', hh(age), 'le temps des obligations court déjà')}${kpi('Avant la 72e heure', hh(Math.max(0, reste)), 'CNIL et plainte pour l\'assurance', reste < 1440 ? 'warn' : '')}${kpi('Risques notés', `${noted.length} / ${L.risks.length}`, crit ? `${crit} critique(s) après mesures` : 'aucun critique après mesures', crit ? 'ko' : '')}${kpi('Obligations transmises', `${fait} / ${oui.length || '?'}`, oui.length ? 'retenues dans ce dossier' : 'à trier dans « Obligations et délais »')}</div>`
    + `<div class="rq-two">${card('À traiter', td.length ? `<ul class="rq-al">${td.map(t => `<li>${ic('warn')}<span>${esc(t.t)}</span>${t.app === V.app ? lk('Ouvrir', t.go) : '<small class="rq-dim">onglet Coffre de preuves</small>'}</li>`).join('')}</ul>` : ban('ok', 'Rien en attente.'))}${card('Où en est la matrice', matrix(L, true), { right: lk('Ouvrir', 'matrice') })}</div>`
    + card('Ce que l\'on sait déjà', `<ol class="rq-tl">${X.facts(L).map(f => `<li><time>${esc(f.h)}</time><span>${f.t}</span></li>`).join('')}</ol><p class="rq-note">Heures relevées dans les journaux. « On sait » ne veut pas dire « on sait qui » : aucun journal ne donne le nom de la personne derrière un compte.</p>`);
};

// ---------------------------------------------------------------- messages
RQ.messages = (V, id) => {
  const L = V.L, cur = L.msgs.find(m => m.id === id);
  const list = `<ul class="rq-ml">${L.msgs.map(m => `<li class="${m.read ? '' : 'new'} ${cur === m ? 'on' : ''}"><button type="button" data-a="msg" data-x="${m.id}">${avatar(m.from)}<span><b>${esc(X.who(m.from))}</b><em>${esc(m.sub)}</em></span><time>${esc(m.at.slice(11))}</time></button></li>`).join('')}</ul>`;
  const read = cur ? `<article class="rq-msg"><header><h2>${esc(cur.sub)}</h2><p>${person(cur.from)} <span class="rq-dim">${esc(X.role(cur.from))}</span></p><time>${esc(T.full(cur.at))}</time></header>${cur.body.map(p => `<p>${p}</p>`).join('')}</article>` : '<div class="rq-empty">Choisis un message à gauche.</div>';
  return head('Messages', 'Les collègues te donnent les faits dont tu auras besoin. Prends-les au mot.') + `<div class="rq-mail">${list}${read}</div>`;
};

// ---------------------------------------------------------------- besoins de sécurité
const gaugeSVG = n => `<svg class="rq-gauge" viewBox="0 0 120 84" role="img" aria-label="Besoins : ${Object.keys(X.CRIT).map(k => `${X.CRIT[k].t} ${n[k] || 'à noter'}`).join(', ')}">${Object.keys(X.CRIT).map((k, i) => { const v = n[k] || 0, px = 10 + i * 28; return `<g>${[1, 2, 3, 4].map(j => `<rect x="${px}" y="${66 - j * 14}" width="18" height="11" rx="2" class="${j <= v ? 'on l' + v : ''}"/>`).join('')}<text x="${px + 9}" y="80" text-anchor="middle">${k.toUpperCase()}</text></g>`; }).join('')}</svg>`;
RQ.besoins = (V, id) => {
  const L = V.L, s = id && X.svc(id);
  if (!s) return head('Besoins de sécurité', 'Pour chaque service : de quoi a-t-il besoin, et jusqu\'où ? Quatre lettres, quatre notes de 1 à 4.')
    + `<div class="rq-cards">${X.SERVICES.map(v => { const n = L.need[v.id] || {}, k = Object.keys(n).filter(q => n[q]).length, st = L.seen['need-' + v.id]; return `<section class="rq-card rq-svc"><div class="rq-cb">${gaugeSVG(n)}<div><h2>${esc(v.name)}</h2><p>${esc(v.who)}</p><p>${st === 'ok' ? pill('Relu et validé', 'ok') : st === 'ko' ? pill('À reprendre', 'ko') : k ? pill(`${k} note(s) sur 4`, 'info') : pill('Pas commencé')}</p>${goBtn(k ? 'Continuer' : 'Noter', 'besoins/' + v.id, { pri: !k })}</div></div></section>`; }).join('')}</div>`
    + card('Les quatre lettres', `<dl class="rq-dl">${Object.keys(X.CRIT).map(k => `<dt>${k.toUpperCase()} · ${X.CRIT[k].t}</dt><dd>${X.CRIT[k].q}</dd>`).join('')}</dl>`);
  const n = L.need[s.id] || {}, st = L.seen['need-' + s.id], bad = st ? X.dicpBad(L, s.id) : [], full = Object.keys(X.CRIT).every(k => n[k]);
  return head(esc(s.name), `Propos recueillis auprès de : ${esc(s.who)}`, goBtn('Tous les services', 'besoins', { i: 'list' }))
    + (st === 'ok' ? ban('ok', 'Relu par Karim : les quatre notes suivent les propos recueillis.') : st === 'ko' ? ban('warn', `Karim te renvoie la fiche. À reprendre : <b>${bad.map(k => X.CRIT[k].t.toLowerCase()).join(', ')}</b>. Relis la phrase, puis les niveaux, mot à mot.`) : '')
    + Object.keys(X.CRIT).map(k => `<section class="rq-card ${st === 'ko' && bad.includes(k) ? 'bad' : ''}"><header class="rq-ch"><h2><span class="rq-let">${k.toUpperCase()}</span>${X.CRIT[k].t}</h2><small>${X.CRIT[k].q}</small></header><div class="rq-cb"><blockquote class="rq-q">${s.f[k]}</blockquote>${scale4(X.CRIT[k].t + s.id, X.CRIT[k].lv, n[k], 'need', { s: s.id, k })}</div></section>`).join('')
    + `<div class="rq-foot">${act('Faire relire par Karim', 'needCheck', s.id, '', { pri: true, dis: !full, i: 'check' })}${full ? '' : '<small class="rq-dim">Donne les quatre notes d\'abord.</small>'}</div>`;
};

// ---------------------------------------------------------------- risques
function matrix(L, resid) {
  const at = (g, v) => L.risks.filter(r => { if (!r.g || !r.v) return false; const q = resid ? X.resid(r) : r; return q.g === g && q.v === v; });
  return `<div class="rq-mxw"><table class="rq-mx"><caption>${resid ? 'Après mesures' : 'Avant mesures'}</caption><tbody>${[4, 3, 2, 1].map(g => `<tr><th scope="row" title="${esc(X.GRAV[g])}">G${g}</th>${[1, 2, 3, 4].map(v => `<td class="rq-m${X.level(g, v)}">${at(g, v).map(r => `<button type="button" class="rq-mchip" data-go="risques/${r.id}" title="${esc(X.RISKS[r.id].name)}">${r.id}</button>`).join('')}</td>`).join('')}</tr>`).join('')}<tr><th></th>${[1, 2, 3, 4].map(v => `<th scope="col" title="${esc(X.VRAI[v])}">V${v}</th>`).join('')}</tr></tbody></table></div>`;
}
RQ.risques = (V, id) => {
  const L = V.L, r = id && X.risk(L, id);
  if (!r) return head('Registre des risques', 'Un risque, une ligne. Clique pour décrire, noter et décider.', goBtn('Voir la matrice', 'matrice', { i: 'grid' }))
    + table(['Risque', 'Source', 'Avant', 'Décision', 'Après', 'Responsable', 'Relecture'], L.risks.map(q => { const st = L.seen['risk-' + q.id], w = X.resid(q); return tr([`<span class="rq-id">${q.id}</span>${lk(esc(X.RISKS[q.id].name), 'risques/' + q.id)}`, q.src ? esc(X.SRC.find(s => s[0] === q.src)[1].split(' : ')[0].split(',')[0]) : '<span class="rq-dim">à décrire</span>', `${chipG(q.g)} ${chipV(q.v)} ${lvl(X.level(q.g, q.v))}`, q.treat ? esc(X.TREAT.find(t => t[0] === q.treat)[1].split(' :')[0]) : '<span class="rq-dim">—</span>', lvl(w.lvl), q.owner ? person(q.owner) : '<span class="rq-dim">personne</span>', st === 'ok' ? pill('validé', 'ok') : st === 'ko' ? pill('à reprendre', 'ko') : pill('en attente')]); }), 'wide')
    + `<p class="rq-note">Un risque est une phrase entière : <b>quelqu'un ou quelque chose</b> profite d'une <b>faiblesse</b>, et cela touche <b>un service</b>. « Internet » n'est pas un risque.</p>`;
  const R = X.RISKS[r.id], st = L.seen['risk-' + r.id], gaps = st === 'ko' ? X.riskGaps(r) : [], bad = k => (gaps.some(g => g[0] === k) ? 'bad' : ''), a = X.level(r.g, r.v), w = X.resid(r);
  const sel1 = (k, list) => pick('risk', { id: r.id, k }, list, r[k], X.RF[k] || 'Responsable', { empty: '— Choisir —' });
  return head(`<span class="rq-id">${r.id}</span> ${esc(R.name)}`, '', goBtn('Tous les risques', 'risques', { i: 'list' }))
    + `<blockquote class="rq-q big">${R.story}</blockquote>`
    + (st === 'ok' ? ban('ok', 'Quentin a relu : la fiche tient debout.') : gaps.length ? ban('warn', `<b>Quentin te renvoie la fiche.</b><ul>${gaps.map(g => `<li><b>${X.RF[g[0]] || (g[0] === 'owner' ? 'Responsable' : 'Mesure')}</b> : ${g[1]}</li>`).join('')}</ul>`) : '')
    + `<div class="rq-two">${card('1. Décrire', `<div class="rq-fs"><div class="${bad('src')}">${fld('Source du risque', sel1('src', X.SRC), 'Qui, ou quoi, est à l\'origine ?')}</div><div class="${bad('vuln')}">${fld('Faiblesse', sel1('vuln', X.VULN), 'Ce qui, chez nous, rend cela possible.')}</div><fieldset class="${bad('crit')}"><legend>Critères touchés</legend>${['d', 'i', 'c'].map(k => `<label class="rq-chk"><input type="checkbox" data-c="do" data-x="${x(['risk', { id: r.id, k: 'crit', v: k }])}" ${r.crit.includes(k) ? 'checked' : ''}><span>${X.CRIT[k].t}</span></label>`).join('')}</fieldset></div>`)}
      ${card('Résultat', `<div class="rq-res"><div><small>Avant mesures</small>${chipG(r.g)} ${chipV(r.v)} ${lvl(a)}</div>${ic('right')}<div><small>Après mesures</small>${chipG(w.g)} ${chipV(w.v)} ${lvl(w.lvl)}</div></div>${matrixOne(r)}<p class="rq-note">Niveau = gravité × vraisemblance. 1 ou 2 : faible. 3 ou 4 : modéré. De 6 à 9 : élevé. 12 et plus : critique.</p>`)}</div>`
    + `<div class="rq-two">${card('2. Gravité', scale4('Gravité' + r.id, X.GRAV.slice(1), r.g, 'risk', { id: r.id, k: 'g' }), { cls: bad('g') })}${card('3. Vraisemblance', scale4('Vraisemblance' + r.id, X.VRAI.slice(1), r.v, 'risk', { id: r.id, k: 'v' }), { cls: bad('v') })}</div>`
    + card('4. Décider', `<div class="rq-fs two"><div class="${bad('treat')}">${fld('Que fait-on de ce risque ?', sel1('treat', X.TREAT))}</div><div class="${bad('owner')}">${fld('Qui le suit ?', sel1('owner', ['quentin', 'karim', 'mehdi', 'sarah', 'lucas', 'claire', 'hugo'].map(p => [p, `${X.who(p)} · ${X.role(p)}`])))}</div></div>${r.treat === 'reduire' ? `<fieldset class="${bad('meas')}"><legend>Mesures</legend>${X.MEAS.map(m => { const on = r.meas.includes(m.id), eff = r.vuln && m.vs.includes(r.vuln); return `<label class="rq-chk wide"><input type="checkbox" data-c="do" data-x="${x(['risk', { id: r.id, k: 'meas', v: m.id }])}" ${on ? 'checked' : ''}><span>${esc(m.t)}${on ? (eff && m.n ? `<em class="ok">agit sur la ${m.on === 'v' ? 'vraisemblance' : 'gravité'}</em>` : '<em class="ko">sans effet sur cette faiblesse</em>') : ''}</span></label>`; }).join('')}</fieldset>` : r.treat === 'accepter' ? ban('info', 'Accepter, c\'est décider de vivre avec. La décision, son responsable et sa date restent écrits ici.') : r.treat === 'transferer' ? ban('info', 'Une assurance rembourse une partie des pertes. Elle n\'empêche pas l\'attaque, et ne rend pas les données copiées.') : r.treat === 'eviter' ? ban('info', 'Éviter, c\'est arrêter l\'activité qui crée le risque. Aurora peut-elle s\'en passer ?') : ''}`)
    + `<div class="rq-foot">${act('Faire relire par Quentin', 'riskCheck', r.id, '', { pri: true, i: 'check' })}</div>`;
};
function matrixOne(r) {
  const w = X.resid(r); if (!r.g || !r.v) return '<p class="rq-empty sm">Donne une gravité et une vraisemblance : le risque se placera ici.</p>';
  const c = (v, g) => [34 + (v - 1) * 46 + 23, 6 + (4 - g) * 30 + 15], [x1, y1] = c(r.v, r.g), [x2, y2] = c(w.v, w.g), mv = x1 !== x2 || y1 !== y2;
  return `<svg class="rq-one" viewBox="0 0 224 146" role="img" aria-label="Avant : gravité ${r.g}, vraisemblance ${r.v}. Après : gravité ${w.g}, vraisemblance ${w.v}.">${[4, 3, 2, 1].map(g => [1, 2, 3, 4].map(v => `<rect x="${34 + (v - 1) * 46}" y="${6 + (4 - g) * 30}" width="44" height="28" rx="3" class="m${X.level(g, v)}"/>`).join('')).join('')}${[4, 3, 2, 1].map(g => `<text x="16" y="${25 + (4 - g) * 30}" text-anchor="middle">G${g}</text>`).join('')}${[1, 2, 3, 4].map(v => `<text x="${57 + (v - 1) * 46}" y="140" text-anchor="middle">V${v}</text>`).join('')}${mv ? `<path d="M${x1} ${y1}L${x2} ${y2}" class="mv"/>` : ''}<circle cx="${x1}" cy="${y1}" r="8" class="a"/>${mv ? `<circle cx="${x2}" cy="${y2}" r="8" class="b"/>` : ''}</svg>`;
}
RQ.matrice = V => {
  const L = V.L, no = L.risks.filter(r => !r.g || !r.v);
  return head('Matrice des risques', 'La même carte, avant et après les mesures. On traite d\'abord ce qui reste en haut à droite.') + `<div class="rq-two">${card('Avant mesures', matrix(L, false))}${card('Après mesures', matrix(L, true))}</div>`
    + (no.length ? ban('info', `Pas encore notés : ${no.map(r => lk(r.id, 'risques/' + r.id)).join(', ')}.`) : '')
    + card('Lire les notes', `<div class="rq-two flat"><dl class="rq-dl">${[4, 3, 2, 1].map(i => `<dt>G${i}</dt><dd>${X.GRAV[i]}</dd>`).join('')}</dl><dl class="rq-dl">${[4, 3, 2, 1].map(i => `<dt>V${i}</dt><dd>${X.VRAI[i]}</dd>`).join('')}</dl></div>`);
};

// ---------------------------------------------------------------- conséquences
RQ.effets = (V, sub) => {
  const L = V.L, tb = tabs(V, [['effets', 'Qui est touché, et comment'], ['effets/cout', 'La facture']], sub ? 'effets/cout' : 'effets');
  if (sub) {
    const tot = X.costTotal(L), done = X.costs(L).every(c => X.costOK(L, c.id)), mx = Math.max(1, ...X.costs(L).map(c => +L.cost[c.id] || 0));
    return head('Conséquences', 'Un montant se calcule à partir d\'un document. Sinon, c\'est une impression.') + tb
      + card(L.inc.k === 'boutique' ? 'La facture du week-end' : 'La facture de la matinée', `<div class="rq-costs">${X.costs(L).map(c => { const v = L.cost[c.id], ok = X.costOK(L, c.id); return `<div class="rq-cost ${v == null ? '' : ok ? 'ok' : 'ko'}"><div><b>${c.t}</b><p>${c.doc}</p></div><label><span>Montant (€)</span><input type="text" inputmode="numeric" value="${v == null ? '' : v}" data-c="do" data-x="${x(['cost', { id: c.id }])}" aria-label="${esc(c.t)}, en euros"></label><div class="rq-bar"><i style="width:${v == null ? 0 : Math.max(3, Math.round(100 * v / mx))}%"></i></div><small>${v == null ? 'Tape ton résultat, puis Entrée.' : ok ? `Juste : ${c.calc}` : 'Le compte n\'y est pas. Repose le calcul avec les chiffres du document.'}</small></div>`; }).join('')}</div>`, { right: `<b class="rq-total">${eur(tot)}</b>` })
      + (done ? ban('ok', `Total : <b>${eur(tot)}</b>. Il manque encore ce qui ne se chiffre pas facilement : la confiance de ${L.inc.k === 'boutique' ? '2 310 clients' : '8 400 acheteurs'}.`) : '');
  }
  const ok = c => X.consOK(L, c), n = X.cons(L).filter(ok).length;
  return head('Conséquences', 'Pour chaque fait, deux questions : quelle famille de dégât, et quel critère a cédé ?') + tb
    + `<div class="rq-famgrid">${X.FAM.map(f => `<div><b>${f[1]}</b><span>${f[2]}</span></div>`).join('')}</div>`
    + card(`Conséquences relevées <small>${n} / ${X.cons(L).length} bien classées</small>`, table(['Fait', 'Famille', 'À cause d\'une perte de…', ''], X.cons(L).map(c => { const v = L.cons[c.id] || {}; const half = v.fam && v.crit; return tr([c.t, pick('cons', { id: c.id, k: 'fam' }, X.FAM.map(f => [f[0], f[1]]), v.fam, 'Famille', { empty: '— Choisir —' }), pick('cons', { id: c.id, k: 'crit' }, ['d', 'i', 'c'].map(k => [k, X.CRIT[k].t]), v.crit, 'Critère', { empty: '— Choisir —' }), !half ? '' : ok(c) ? `<span class="rq-ok">${ic('ok')}</span>` : `<small class="rq-kot">${v.fam !== c.fam ? 'revois la famille' : 'revois le critère'}</small>`]); }), 'wide'));
};

// ---------------------------------------------------------------- qualification des faits
RQ.qualif = V => {
  const L = V.L, F = X.facts(L), done = F.filter(f => L.qualif[f.id] === f.a).length;
  return head('Qualifier les faits', 'Relier un fait à un article du code pénal. Tu proposes ; le procureur, puis le juge, décident.')
    + ban('info', 'Les peines affichées sont des <b>maximums</b> pour une personne. Le juge en fixe une, selon les circonstances.')
    + `<div class="rq-qf">${F.map(f => { const v = L.qualif[f.id], ok = v === f.a, A0 = v && X.art(v); return `<section class="rq-card ${v ? (ok ? 'good' : 'bad') : ''}"><div class="rq-cb"><time>${esc(f.h)}</time><p class="rq-fact">${f.t}</p>${pick('qualif', { id: f.id }, X.ARTS.map(a => [a.id, `${a.t}${a.p ? ' · ' + a.ref.replace('Code pénal, article', 'art.') : ''}`]), v, 'Qualification du fait', { empty: '— Quelle qualification ? —' })}${A0 ? `<div class="rq-artx"><b>${esc(A0.ref)}</b><p>${esc(A0.d)}</p>${A0.p ? `<p class="rq-dim">Au plus : ${esc(A0.p)}</p>` : ''}</div><p class="${ok ? 'rq-okt' : 'rq-kot'}">${ok ? f.w : 'Relis la définition affichée : décrit-elle vraiment ce fait ?'}</p>` : ''}</div></section>`; }).join('')}</div>`
    + `<p class="rq-note">${done} fait(s) sur ${F.length} bien qualifié(s). Les définitions complètes et leurs sources sont dans ${lk('Textes et sources', 'textes')}.</p>`;
};

// ---------------------------------------------------------------- textes, organismes
RQ.textes = (V, id) => {
  const gs = [...new Set(X.TEXTES.map(t => t.g))];
  return head('Textes et sources', 'Chaque règle utilisée dans l\'outil, en français courant, avec la page officielle qui a servi de source.')
    + ban('warn', 'Résumés écrits pour ce cours, vérifiés le 24 décembre 2026. Une loi change : avant d\'agir pour de vrai, relis le texte en vigueur sur Légifrance.')
    + gs.map(g => card(g, `<div class="rq-txs">${X.TEXTES.filter(t => t.g === g).map(t => { const on = id === t.id; return `<div class="rq-tx ${on ? 'on' : ''}"><button type="button" data-a="texte" data-x="${t.id}" aria-expanded="${on}"><span><b>${esc(t.t)}</b><small>${esc(t.ref)}</small></span>${ic('chev', 'xs')}</button>${on ? `<div><p>${esc(t.d)}</p><p class="rq-dim">Source : ${src(t)}</p></div>` : ''}</div>`; }).join('')}</div>`)).join('');
};
RQ.aide = V => head('Qui appeler ?', 'Chacun son métier. Se tromper de porte fait perdre des heures.')
  + ban('info', 'Danger immédiat pour quelqu\'un : le <b>17</b> ou le <b>112</b>. Pour une attaque informatique : <b>17cyber.gouv.fr</b>.')
  + orient(V) + `<div class="rq-orgs">${X.ORGS.map(o => `<section class="rq-card"><div class="rq-cb"><h2>${esc(o.n)}</h2><small>${esc(o.who)}</small><p>${esc(o.r)}</p><p class="rq-when"><b>Quand ?</b> ${esc(o.q)}</p>${o.u ? `<code>${esc(o.u)}</code>` : ''}</div></section>`).join('')}</div>`;

// ---------------------------------------------------------------- obligations et délais
// frise : de l'intrusion à l'échéance des 72 heures, avec l'heure qu'il est
function frise(L) {
  const a = T.n(L.inc.start), k = T.n(L.inc.known), e72 = k + 4320, faux = a + 4320, n = T.n(L.now), end = e72 + 600, W = 700, px = t => 30 + (W - 60) * (t - a) / (end - a);
  const jours = []; for (let t = Math.ceil(a / 1440) * 1440; t < end; t += 1440) jours.push(t);
  return `<svg class="rq-frise" viewBox="0 0 ${W} 132" role="img" aria-label="Frise : intrusion ${esc(T.full(L.inc.start))}, découverte ${esc(T.full(L.inc.known))}, fin des 72 heures ${esc(T.full(T.s(e72)))}">
    ${jours.map(t => `<path d="M${px(t)} 44V88" class="j"/><text x="${px(t) + 4}" y="100" class="jt">${esc(T.long(T.s(t)).split(' ').slice(0, 2).join(' ').replace(/^(...)\S*/, '$1.'))}</text>`).join('')}
    <rect x="${px(a)}" y="58" width="${px(k) - px(a)}" height="14" class="nuit"/><rect x="${px(k)}" y="58" width="${px(e72) - px(k)}" height="14" class="cours"/><rect x="${px(k)}" y="58" width="${Math.max(2, px(Math.min(n, e72)) - px(k))}" height="14" class="ecoule"/>
    <g class="pt"><circle cx="${px(a)}" cy="65" r="6"/><text x="${px(a)}" y="36" text-anchor="start">Intrusion</text><text x="${px(a)}" y="50" class="s">personne ne le sait</text></g>
    <g class="pt k"><circle cx="${px(k)}" cy="65" r="6"/><text x="${px(k)}" y="16" text-anchor="middle">Découverte : départ du délai</text><path d="M${px(k)} 20V56"/></g>
    <g class="pt e"><circle cx="${px(e72)}" cy="65" r="6"/><text x="${px(e72)}" y="16" text-anchor="end">72 heures</text><path d="M${px(e72)} 20V56"/></g>
    <g class="now"><path d="M${px(n)} 50V80"/><text x="${px(n)}" y="122" text-anchor="middle">maintenant</text><path d="M${px(n)} 84V110" class="pp"/></g></svg>`;
}
RQ.echeances = V => {
  const L = V.L, dues = X.dues(L);
  return head('Obligations et délais', 'Qui doit être prévenu, par qui, et avant quand ? Tu prépares, la personne responsable envoie.')
    + card('Le temps qui passe', frise(L) + '<p class="rq-note">Samedis, dimanches et nuits compris. La partie grisée, avant la découverte, ne compte pas.</p>')
    + card('Ce que ce dossier déclenche', table(['Obligation', 'S\'applique ?', 'Au plus tard', 'Responsable', 'Suite'], X.OBL.map(o => {
      const v = L.obl[o.id], t = texte(o.txt), hs = X.oblOK(L, o.id), rem = X.left(L, o.id);
      return tr([`<b>${esc(o.t)}</b><br><small>${lk(esc(t.ref), 'textes/' + t.id)}</small>`, pick('obl', { id: o.id, k: 'a' }, [['oui', 'Oui'], ['non', 'Non']], v.a, 'S\'applique : ' + o.t, { empty: '— ? —' }), v.a === 'oui' ? pick('obl', { id: o.id, k: 'due' }, dues, v.due, 'Échéance : ' + o.t) : '<span class="rq-dim">—</span>', `<small>${esc(o.who)}</small>`,
        v.done ? pill('transmis à ' + v.done.slice(11), 'ok') : v.a === 'oui' && v.due ? act('Transmettre', 'oblDone', o.id, 'Dossier transmis au responsable.', { i: 'send' }) + (rem != null ? `<br><small>reste ${Math.floor(rem / 60)} h</small>` : '') : v.a === 'non' ? (hs ? pill('écarté, motif noté', 'ok') : `<small class="rq-kot">${X.OBL_HELP[o.id]}</small>`) : '']);
    }), 'wide'))
    + `<p class="rq-note">Deux délais de 72 heures se ressemblent et n'ont rien à voir. Celui de la CNIL protège les personnes. Celui de la plainte conditionne l'indemnisation par l'assurance.</p>`;
};

// ---------------------------------------------------------------- archivage
RQ.archives = (V, sub) => {
  const L = V.L, tb = tabs(V, [['archives', 'Règles de conservation'], ['archives/lots', 'Lots archivés'], ['archives/acces', 'Accès']], sub ? 'archives/' + sub : 'archives');
  const h = head('Archivage légal', 'Garder ce que la loi impose, le temps qu\'elle impose, sans que cela puisse bouger.');
  if (sub === 'lots') return h + tb + X.LOTS.map(d => {
    const l = L.arch.lots.find(q => q.id === d.id), c = l.check, ok = l.act === d.need;
    return card(`<span class="rq-id">${d.id}</span>${esc(d.n)}`, `<dl class="rq-dl"><dt>Contenu</dt><dd>${esc(l.txt)}</dd><dt>Format</dt><dd>${esc(l.fmt)}</dd><dt>Empreinte notée au dépôt</dt><dd>${hashTxt(l.sum)}</dd>${c ? `<dt>Empreinte d'aujourd'hui</dt><dd>${hashTxt(U.sha(l.txt))} ${c.sum ? pill('identique', 'ok') : pill('différente', 'ko')}</dd><dt>Ouverture d'un fichier</dt><dd>${c.fmt ? pill('il s\'ouvre', 'ok') : pill('aucun logiciel ne l\'ouvre', 'ko')}</dd>` : ''}</dl>
      <div class="rq-foot">${act(c ? 'Contrôler de nouveau' : 'Contrôler ce lot', 'lotCheck', d.id, '', { i: 'eye', pri: !c })}${pick('lot', { id: d.id }, X.LOTACT.filter(a => a[0]), l.act, 'Décision pour ' + d.id, { empty: '— Décider —' })}${l.act ? (ok ? `<span class="rq-okt">Bonne décision.</span>` : '<span class="rq-kot">Le contrôle demande autre chose.</span>') : ''}</div>`);
  }).join('');
  if (sub === 'acces') return h + tb + card('Qui ouvre les archives comptables et sociales ?', aclBox(L, 'arch', L.arch.acl) + '<p class="rq-note">La comptabilité et les ressources humaines y cherchent parfois une pièce. Les autres n\'ont aucune raison d\'y entrer.</p>');
  return h + tb + X.DOCS.map(d => {
    const r = L.arch.rules[d.id] || {}, full = Object.keys(d.want).every(k => r[k]), gaps = full ? X.docGaps(L, d.id) : [];
    const N = { dur: 'la durée', dep: 'le point de départ', txt: 'le texte', lieu: 'l\'endroit' };
    return `<section class="rq-card ${full ? (gaps.length ? 'bad' : 'good') : ''}"><header class="rq-ch"><h2>${esc(d.n)}</h2><small>${esc(d.svc)}</small></header><div class="rq-cb"><p class="rq-dim">Exemple : ${esc(d.ex)}</p><div class="rq-fs four">${fld('Durée', pick('rule', { id: d.id, k: 'dur' }, X.DUR, r.dur, 'Durée : ' + d.n))}${fld('À partir de', pick('rule', { id: d.id, k: 'dep' }, X.DEP, r.dep, 'Départ : ' + d.n))}${fld('Fondement', pick('rule', { id: d.id, k: 'txt' }, X.TXTS, r.txt, 'Texte : ' + d.n))}${fld('Endroit', pick('rule', { id: d.id, k: 'lieu' }, X.LIEU, r.lieu, 'Endroit : ' + d.n))}</div>${full ? (gaps.length ? `<p class="rq-kot">À revoir : ${gaps.map(g => N[g]).join(', ')}.</p>` : `<p class="rq-okt">Règle complète.${d.want.txt !== 'rien' ? ' Source : ' + src(texte(d.want.txt)) : ' Rien n\'oblige à les garder, et ils prennent de la place.'}</p>`) : ''}</div></section>`;
  }).join('') + `<p class="rq-note">Les durées et leurs sources se lisent dans ${lk('Textes et sources', 'textes')}, groupe « Archivage ».</p>`;
};
const aclBox = (L, where, cur) => `<div class="rq-acl">${X.GRP.map(g => `<label class="rq-chk wide ${cur.includes(g[0]) ? 'on' : ''}"><input type="checkbox" data-c="do" data-x="${x(['acl', { where, g: g[0] }])}" ${cur.includes(g[0]) ? 'checked' : ''}><span>${esc(g[1])}</span></label>`).join('')}</div>${cur.includes('tous') ? ban('warn', '« Tout le personnel » rend les autres cases inutiles : chacun peut entrer.') : ''}`;

// ---------------------------------------------------------------- contrôle des procédures
const VLANS = [['10', 'Bureautique', 'Postes des bureaux'], ['20', 'Serveurs', 'Boutique, fichiers, journaux'], ['30', 'Billetterie', 'Guichets et bornes'], ['40', 'Invités', 'Wi-Fi du public'], ['50', 'Caméras', 'Vidéosurveillance']];
function schemaSVG(fixed) {
  const z = VLANS.slice(0, fixed ? 5 : 4), w = 700 / z.length;
  return `<svg class="rq-sch" viewBox="0 0 720 250" role="img" aria-label="Schéma de segmentation : ${z.map(v => v[1]).join(', ')}"><g class="net"><rect x="290" y="8" width="140" height="34" rx="17"/><text x="360" y="30" text-anchor="middle">Internet</text></g><path d="M360 42V68" class="l"/><g class="fw"><rect x="280" y="68" width="160" height="38" rx="6"/><text x="360" y="92" text-anchor="middle">Pare-feu fw01</text></g>
    ${z.map((v, i) => { const cx = 10 + w * i + w / 2; return `<path d="M360 106V128H${cx}V148" class="l"/><g class="z z${v[0]}"><rect x="${14 + w * i}" y="148" width="${w - 8}" height="78" rx="8"/><text x="${cx}" y="172" text-anchor="middle" class="t">${v[1]}</text><text x="${cx}" y="190" text-anchor="middle">VLAN ${v[0]}</text><text x="${cx}" y="211" text-anchor="middle" class="s">${v[2]}</text></g>`; }).join('')}
    <text x="710" y="246" text-anchor="end" class="s">${fixed ? 'Mis à jour : juin 2027' : 'Mis à jour : février 2025'}</text></svg>`;
}
const docView = (L, c) => (c.doc === 'schema' ? `<h3>Schéma de segmentation, dossier « Documentation réseau »</h3>${schemaSVG(X.ctrlOK(L, 'c1'))}<h3>VLAN déclarés sur le commutateur, relevé du 14 juin 2027</h3>${table(['VLAN', 'Nom', 'Usage'], VLANS.map(v => tr(v.map(esc))))}` : `<h3>${esc(c.doc.t)}</h3>${table(c.doc.cols.map(esc), c.doc.rows.map(r => tr(r.map(esc))))}`);
RQ.proc = (V, id) => {
  const L = V.L, c = id && X.ctrl(id);
  if (!c) {
    const st = X.CTRL.map(q => L.seen['ctrl-' + q.id]), ok = st.filter(s => s === 'ok').length;
    return head('Contrôle des procédures', 'Huit points, huit documents. Une procédure existe si l\'on peut montrer qu\'elle est appliquée.')
      + `<div class="rq-kpis">${kpi('Points relus', `${ok} / 8`, 'validés par Karim', ok === 8 ? 'ok' : '')}${kpi('Écarts trouvés', X.CTRL.filter(q => (L.proc[q.id] || {}).v === 'ecart').length, 'chacun a besoin d\'une action')}</div>`
      + table(['', 'Point de contrôle', 'Verdict', 'Action', 'Relecture'], X.CTRL.map(q => { const r = L.proc[q.id] || {}, s = L.seen['ctrl-' + q.id]; return tr([`<span class="rq-id">${q.id.slice(1)}</span>`, lk(esc(q.n), 'proc/' + q.id), r.v === 'ok' ? pill('Conforme', 'ok') : r.v === 'ecart' ? pill('Écart', 'warn') : '<span class="rq-dim">à examiner</span>', r.v === 'ecart' && r.a !== '' ? `<small>${esc(q.acts[r.a])}</small>` : '', s === 'ok' ? pill('validé', 'ok') : s === 'ko' ? pill('à reprendre', 'ko') : '']); }), 'wide');
  }
  const r = L.proc[id] || { v: '', a: '', who: '', due: '' }, st = L.seen['ctrl-' + id], i = X.CTRL.indexOf(c), nx = X.CTRL[i + 1];
  return head(`<span class="rq-id">${i + 1}</span> ${esc(c.n)}`, esc(c.why), goBtn('Tous les points', 'proc', { i: 'list' }) + (nx ? goBtn('Suivant', 'proc/' + nx.id) : ''))
    + (st === 'ok' ? ban('ok', `<b>Validé.</b> ${c.w}`) : st === 'ko' ? ban('warn', `<b>À reprendre.</b> ${c.q}${r.v === 'ecart' && c.v === 'ecart' ? ' Et vérifie que l\'action supprime vraiment la cause, avec un responsable et une date.' : ''}`) : '')
    + card('Le document', docView(L, c))
    + card('Ton verdict', `<p class="rq-note top">${esc(c.q)}</p><div class="rq-seg" role="radiogroup" aria-label="Verdict">${[['ok', 'Conforme'], ['ecart', 'Écart']].map(([k, t]) => `<label class="${r.v === k ? 'on ' + k : ''}"><input type="radio" name="v${id}" value="${k}" data-c="do" data-x="${x(['proc', { id, k: 'v' }])}" ${r.v === k ? 'checked' : ''}>${t}</label>`).join('')}</div>
      ${r.v === 'ecart' ? `<fieldset class="rq-acts"><legend>Quelle action corrige l'écart ?</legend>${c.acts.map((a, j) => `<label class="rq-chk wide"><input type="radio" name="a${id}" value="${j}" data-c="do" data-x="${x(['proc', { id, k: 'a' }])}" ${String(r.a) === String(j) ? 'checked' : ''}><span>${esc(a)}</span></label>`).join('')}</fieldset><div class="rq-fs two">${fld('Responsable', pick('proc', { id, k: 'who' }, ['quentin', 'mehdi', 'ondalis', 'karim', 'claire'].map(p => [p, `${X.who(p)} · ${X.role(p)}`]), r.who, 'Responsable', { empty: '— Choisir —' }))}${fld('Au plus tard', pick('proc', { id, k: 'due' }, [['s1', 'Vendredi 25 juin'], ['s2', 'Mercredi 30 juin'], ['s3', 'Vendredi 16 juillet']], r.due, 'Échéance', { empty: '— Choisir —' }))}</div>` : ''}`)
    + `<div class="rq-foot">${act('Faire relire par Karim', 'procCheck', id, '', { pri: true, i: 'check', dis: !r.v })}</div>`;
};

// ---------------------------------------------------------------- écrits
RQ.note = V => {
  const L = V.L, s = V.fv('note', 'txt', L.note.txt);
  return head('Note à la direction', 'Karim la lira debout, dans l\'ascenseur. Des faits, des mots simples, une décision à prendre.')
    + (L.note.sent ? ban('ok', `Note envoyée à ${esc(T.h(L.note.sent))}. Tu peux encore la relire.`) : '')
    + `<div class="rq-two wideleft">${card('Ta note', area(V, 'note', 'txt', L.note.txt, 'NOTE', { rows: 11, label: 'Texte de la note', ph: 'Mercredi 30 juin, à 7 h 20, …' }) + `<div class="rq-foot">${btn('Envoyer à Karim', 'note', { pri: true, i: 'send' })}</div>`)}${card('Ce que Karim attend', `<div class="rq-live">${crits(X.NOTE, s)}</div><p class="rq-note">L'outil repère des mots, il ne juge pas ton style. Relis à voix haute : c'est le meilleur test.</p>`)}</div>`;
};
RQ.trace = V => {
  const L = V.L, q = [['fait', 'Ce que j\'ai fait', 'J\'ai noté les besoins de quatre services avec leurs responsables.'], ['pourquoi', 'Pourquoi', 'Pour savoir lesquels protéger en premier.'], ['verif', 'Comment je l\'ai vérifié', 'Karim a relu les notes et les a comparées aux entretiens.']];
  return head('Ma trace', 'Trois lignes à garder pour ton portfolio. Écris « je » : le jury veut savoir ce que toi, tu as fait.')
    + (X.traceOK(L) ? ban('ok', 'Trace complète. Copie-la dans ton portfolio : elle reste enregistrée avec cette mission seulement. ' + btn('Copier', 'copier', { i: 'doc' })) : '')
    + card('Trois lignes', `<div class="rq-fs">${q.map(([k, t, ph]) => fld(t, `<textarea rows="2" data-c="do" data-x="${x(['trace', { k }])}" placeholder="Exemple : ${esc(ph)}" aria-label="${esc(t)}">${esc(L.trace[k])}</textarea>`, words(L.trace[k]) >= 5 ? 'C\'est noté.' : 'Cinq mots au moins. Clique ailleurs pour enregistrer.')).join('')}</div>`)
    + ban('info', 'Le simulateur t\'entraîne. Les réalisations présentées au jury, en E5 et en E6, se font sur du matériel ou des machines réels. Et jamais un vrai nom de client dans un portfolio.');
};
const journal = V => head('Journal', 'Chaque geste, daté. Personne ne peut y effacer une ligne.') + (V.L.log.length ? `<ol class="rq-log">${V.L.log.map(l => `<li><time>${esc(T.court(l.t))}</time><span>${esc(l.m)}</span></li>`).join('')}</ol>` : '<div class="rq-empty">Rien pour l\'instant. Agis, puis reviens voir.</div>');
RQ.journal = journal; CP.journal = journal;

// ================================================================ COFFRE DE PREUVES
// ---------------------------------------------------------------- sur place : la machine et ses traces
function deskSVG(s, S) {
  const scr = !s.on ? '<rect x="70" y="24" width="220" height="132" rx="4" class="off"/>' : s.disk === 'perdu' ? '<rect x="70" y="24" width="220" height="132" rx="4" class="bg"/><text x="180" y="95" text-anchor="middle" class="tx">Bienvenue dans Windows</text>' : `<rect x="70" y="24" width="220" height="132" rx="4" class="bg"/><rect x="86" y="42" width="188" height="86" rx="3" class="win"/><rect x="86" y="42" width="188" height="16" rx="3" class="bar"/><text x="93" y="54" class="tt">${esc(S.win.slice(0, 40))}</text><foreignObject x="92" y="64" width="176" height="60"><p xmlns="http://www.w3.org/1999/xhtml" class="rq-scrp">${esc(S.body)}</p></foreignObject><text x="282" y="150" text-anchor="end" class="hh">${s.t.slice(11)}</text>`;
  return `<svg class="rq-desk ${s.on ? 'on' : ''}" viewBox="0 0 470 236" role="img" aria-label="${esc(S.pc)}, ${s.on ? 'allumé' : 'éteint'}, réseau ${s.net ? 'branché' : 'débranché'}"><rect x="62" y="16" width="236" height="148" rx="8" class="mon"/>${scr}<path d="M160 164h40l8 22h-56z" class="mon"/><rect x="128" y="186" width="104" height="7" rx="3" class="mon"/><rect x="330" y="50" width="74" height="144" rx="6" class="uc"/><circle cx="367" cy="72" r="6" class="led ${s.on ? 'v' : ''}"/><rect x="342" y="92" width="50" height="5" class="sl"/><rect x="342" y="104" width="50" height="5" class="sl"/><text x="367" y="182" text-anchor="middle" class="nm">${esc(S.pc.replace('PC-', ''))}</text><path d="${s.net ? 'M404 150h26v40h34' : 'M404 150h16'}" class="cab ${s.net ? '' : 'cut'}"/>${s.net ? '<circle cx="430" cy="170" r="3" class="pulse"/>' : '<path d="M426 186h38" class="cab cut"/>'}<rect x="446" y="176" width="22" height="26" rx="3" class="uc"/><path d="M20 202h430" class="tab"/></svg>`;
}
const VIES = [['ram', 'Mémoire vive', 'Programmes ouverts, connexions en cours. Vit tant que la machine est allumée.', { present: ['à copier vite', 'warn'], copiee: ['à l\'abri', 'ok'], perdue: ['perdue', 'ko'] }], ['local', 'Journal du poste', 'L\'intrus peut l\'effacer tant qu\'il est connecté.', { present: ['encore là', 'warn'], efface: ['effacé', 'ko'] }], ['disk', 'Disque', 'Résiste à l\'extinction. Change dès qu\'on y touche.', { intact: ['intact', 'warn'], copie: ['copié, original intact', 'ok'], altere: ['modifié', 'ko'], perdu: ['perdu', 'ko'] }], ['central', 'Journaux du serveur central', 'Copiés ailleurs en temps réel. L\'intrus n\'y a pas accès.', { false: ['à exporter', 'info'], true: ['exportés', 'ok'] }]];
CP.scene = V => {
  const L = V.L, s = L.scene, S = X.SCENES[s.k], ko = X.sceneLost(s), fin = X.sceneOK(s);
  return head(`${esc(S.pc)} · ${esc(S.where)}`, `${esc(S.user)}. Tu interviens avec Quentin, à sa demande. Il est ${T.h(s.t)}.`, btn('Reprendre du début', 'scene-reset', { i: 'clock' }))
    + (ko.length ? ban('ko', `Trace perdue : <b>${ko.join(', ')}</b>. En vrai, c'est définitif. Ici, « Reprendre du début » remet la scène à zéro.`) : fin ? ban('ok', 'Tout ce qui pouvait être sauvé l\'est. Dépose maintenant chaque élément au coffre.') : '')
    + `<div class="rq-two wideleft">${card('Devant toi', deskSVG(s, S) + `<ul class="rq-vies">${VIES.map(([k, t, d, m]) => { const q = m[String(s[k])]; return `<li class="et-${q[1]}"><div><b>${t}</b><small>${d}</small></div>${pill(q[0], q[1])}</li>`; }).join('')}</ul>`)}
      ${card('Que fais-tu ?', `<div class="rq-gest">${X.ACTS.map(a => `<button type="button" data-a="do" data-x="${x(['scene', a.id, ''])}" class="${s.done.includes(a.id) ? 'did' : ''}">${ic(a.i)}<span>${esc(a.t)}</span><small>${a.min < 60 ? a.min + ' min' : Math.floor(a.min / 60) + ' h' + (a.min % 60 ? ' ' + a.min % 60 : '')}</small></button>`).join('')}</div>`)}</div>`
    + card('Ce qui s\'est passé', s.out.length ? `<ol class="rq-log">${s.out.slice().reverse().map(o => `<li class="${o.k}"><time>${o.t.slice(11)}</time><span>${esc(o.m)}</span></li>`).join('')}</ol>` : '<p class="rq-empty sm">Rien encore. Réfléchis à ce qui disparaîtra en premier.</p>');
};

// ---------------------------------------------------------------- dépôt
CP.depot = V => {
  const L = V.L, i = +V.fv('dep', 'i', 0), b = L.bac[i];
  return head('Déposer une pièce', 'L\'empreinte est calculée au moment du dépôt. À partir de là, tout changement se verra.')
    + (!L.bac.length ? ban('info', `Rien à déposer. Les éléments recueillis dans ${lk('Sur place', 'scene')} arrivent ici.`) : `<div class="rq-two">${card('Éléments recueillis', `<div class="rq-bac">${L.bac.map((q, j) => `<label class="${j === i ? 'on' : ''}"><input type="radio" name="bac" value="${j}" data-k="dep|i" ${j === i ? 'checked' : ''}>${ic({ Photo: 'eye', 'Mémoire vive': 'chip', Journal: 'list', 'Image disque': 'disk' }[q.kind] || 'doc')}<span><b>${esc(q.n)}</b><small>${esc(q.kind)}</small></span></label>`).join('')}</div>`)}
      ${card('Fiche de la pièce', b ? `<div class="rq-fs">${fld('D\'où vient-elle ?', inp(V, 'dep', 'origin', '', { ph: 'Machine et lieu', label: 'Origine' }), 'Exemple : PC-BOUT-01, caisse de la boutique.')}${fld('Recueillie par', sel(V, 'dep', 'by', ['me', 'quentin', 'hugo', 'lea'].map(p => [p, X.who(p)]), '', '— Choisir —', { label: 'Recueillie par' }))}${fld('Méthode', sel(V, 'dep', 'how', X.HOW.filter(h => h[0]), '', '— Choisir —', { label: 'Méthode' }))}<p class="rq-dim">Date et heure : ajoutées par le coffre, ${T.h(L.now)}.</p></div><div class="rq-foot">${btn('Déposer et sceller', 'deposer', { pri: true, i: 'lock' })}</div>` : '<p class="rq-empty sm">Choisis un élément.</p>')}</div>`);
};

// ---------------------------------------------------------------- pièces
CP.coffre = (V, id) => {
  const L = V.L, p = id && X.piece(L, id);
  if (!p) return head('Pièces du coffre', 'Chaque pièce porte une étiquette, une empreinte et l\'histoire de ses mains.', goBtn('Déposer', 'depot', { i: 'plus' }))
    + (L.vault.includes('tous') ? ban('warn', `Tout le personnel peut ouvrir ce coffre. Règle cela dans ${lk('Accès au coffre', 'acces')}.`) : '')
    + (L.pieces.length ? table(['Pièce', 'Type', 'Déposée', 'Empreinte', 'Mains', 'État'], L.pieces.map(q => { const bad = X.pieceIssues(q); return tr([`<span class="rq-id">${q.id}</span>${lk(esc(q.n), 'coffre/' + q.id)}`, esc(q.kind), esc(T.court(q.at)), hashTxt(q.sum), 1 + q.moves.length, q.flag ? pill('anomalie notée', 'warn') : bad.length ? pill(`${bad.length} point faible`, 'ko') : q.checks ? pill('vérifiée', 'ok') : pill('jamais vérifiée', 'info')]); }), 'wide') : '<div class="rq-empty">Le coffre est vide.</div>');
  const bad = X.pieceIssues(p), now = U.sha(p.txt), k = p.checks > 0, mains = [p.by].concat(p.moves.map(m => m.to));
  const trou = p.moves.some((m, i) => m.from !== (i ? p.moves[i - 1].to : p.by));
  const src0 = X.LIGNES[L.inc.k].split('\n');
  const view = p.kind === 'Journal' ? `<pre class="rq-pre">${p.txt.split('\n').filter(Boolean).map(l => `<span class="${k && !src0.includes(l) ? 'chg' : ''}">${esc(l)}</span>`).join('\n')}</pre>${k && !X.intact(p) ? '<p class="rq-note">En couleur : ce qui diffère du journal gardé par srv-journaux.</p>' : ''}` : `<pre class="rq-pre">${esc(p.txt)}</pre>`;
  return head(`<span class="rq-id">${p.id}</span> ${esc(p.n)}`, `${esc(p.kind)}, déposée le ${esc(T.court(p.at))}`, goBtn('Toutes les pièces', 'coffre', { i: 'list' }))
    + (p.flag ? ban('warn', `<b>Anomalie notée :</b> ${esc(p.flag)} La pièce reste au coffre, mais ne s'utilise plus seule.`) : '')
    + (bad.length && k ? ban('ko', `<b>Ce qu'un avocat adverse dirait :</b><ul>${bad.map(b => `<li>${esc(b)}</li>`).join('')}</ul>`) : k && !bad.length && !p.flag ? ban('ok', 'Origine connue, contenu intact, suivi sans trou : cette pièce se défend bien.') : '')
    + `<div class="rq-two">${card('Étiquette', `<dl class="rq-dl"><dt>Origine</dt><dd>${p.origin ? esc(p.origin) : '<span class="rq-kot">non précisée</span>'}</dd><dt>Recueillie par</dt><dd>${person(p.by)}</dd><dt>Méthode</dt><dd>${esc((X.HOW.find(h => h[0] === p.how) || ['', 'non précisée'])[1])}</dd><dt>Copie de travail</dt><dd>${p.copy ? pill('créée', 'ok') : act('Créer une copie de travail', 'copy', p.id, 'Copie créée. On analyse la copie, jamais l\'original.')}</dd></dl>`)}
      ${card('Intégrité', `<dl class="rq-dl"><dt>SHA-256 au dépôt</dt><dd>${hashTxt(p.sum)}</dd><dt>SHA-256 maintenant</dt><dd>${k ? `${hashTxt(now)} ${now === p.sum ? pill('identique', 'ok') : pill('différente', 'ko')}` : '<span class="rq-dim">pas encore recalculée</span>'}</dd><dt>Contrôles</dt><dd>${p.checks}</dd></dl><div class="rq-foot">${act('Vérifier l\'empreinte', 'verify', p.id, '', { pri: !k, i: 'check' })}</div>${k && !X.intact(p) && !p.flag ? `<div class="rq-fs">${fld('Décrire l\'anomalie', inp(V, 'an' + p.id, 't', '', { ph: 'Une ligne a été annotée après le dépôt…', label: 'Anomalie' }))}</div><div class="rq-foot">${btn('Noter l\'anomalie', 'anomalie', { x: p.id, i: 'flag' })}</div>` : ''}${p.flag && p.kind === 'Journal' && !X.intact(p) ? `<div class="rq-foot">${act('Refaire un export depuis srv-journaux', 'recollect', p.id, 'Nouvelle pièce ajoutée au coffre.', { pri: true, i: 'list' })}</div>` : ''}`)}</div>`
    + card('Suivi : de main en main', `<ol class="rq-chain">${mains.map((m, i) => { const mv = p.moves[i - 1], cut = mv && mv.from !== mains[i - 1]; return `${mv ? `<li class="lien ${cut ? 'cut' : ''}"><span>${cut ? 'maillon manquant' : esc(mv.why)}</span><small>${esc(T.court(mv.at))}${mv.late ? ', ajouté après coup' : ''}</small></li>` : ''}${cut ? `<li class="main q"><b>?</b><small>${esc(X.who(mv.from))} remet la pièce</small></li>` : ''}<li class="main">${avatar(m)}<b>${esc(X.who(m))}</b><small>${i ? 'reçoit' : 'recueille'}</small></li>`; }).join('')}</ol>
      ${trou ? `<div class="rq-fs">${fld('Compléter le suivi', inp(V, 'gap' + p.id, 't', '', { ph: 'Léa l\'a donnée à Hugo à 9 h 05, devant moi.', label: 'Compléter le suivi' }), 'Demande aux personnes concernées. Léa confirme : elle a remis le courriel à Hugo à 9 h 05. La mention « ajouté après coup » restera visible.')}</div><div class="rq-foot">${btn('Ajouter le maillon', 'gap', { x: p.id, i: 'link' })}</div>` : `<details class="rq-help"><summary>Remettre la pièce à quelqu'un</summary><div class="rq-fs two">${fld('À qui ?', sel(V, 'mv' + p.id, 'to', ['karim', 'quentin', 'police', 'ondalis'].map(q => [q, `${X.who(q)} · ${X.role(q)}`]), '', '— Choisir —', { label: 'Destinataire' }))}${fld('Pourquoi ?', inp(V, 'mv' + p.id, 'why', '', { ph: 'Joindre à la plainte', label: 'Raison' }))}</div><div class="rq-foot">${btn('Remettre contre signature', 'remettre', { x: p.id, i: 'send' })}</div></details>`}`)
    + card('Contenu', view, { right: act('', 'del', p.id, '', { i: 'trash', title: 'Supprimer la pièce' }) });
};
CP.acces = V => head('Accès au coffre', 'Moins il y a de mains possibles, moins il y a de questions.') + card('Qui peut ouvrir le coffre ?', aclBox(V.L, 'vault', V.L.vault) + '<p class="rq-note">La direction décide des suites du dossier. Les administrateurs du coffre l\'entretiennent. Cela suffit.</p>');

// ---------------------------------------------------------------- plainte
CP.plainte = V => {
  const L = V.L, P0 = L.plainte, s = V.fv('pl', 'txt', P0.txt), fb = X.facts(L)[0];
  return head('Projet de plainte', 'Tu prépares, la direction signe et dépose. Des faits, des heures, des pièces : pas de suspect.')
    + (P0.sent ? ban('ok', `Projet transmis à la direction à ${esc(T.h(P0.sent))}.`) : '')
    + `<div class="rq-two wideleft">${card('1. Les faits', area(V, 'pl', 'txt', P0.txt, 'PLAINTE', { rows: 11, label: 'Exposé des faits', ph: `${fb.h.replace(/^\S+ /, 'Le ')}, …` }))}${card('Relecture', `<div class="rq-live">${crits(X.PLAINTE, s)}</div><p class="rq-note">Écris ce que l'on a <b>vu</b> : « le compte a ouvert », pas « untel a piraté ».</p>`)}</div>
      <div class="rq-two">${card('2. Les pièces jointes', L.pieces.length ? `<div class="rq-acl">${L.pieces.map(p => `<label class="rq-chk wide"><input type="checkbox" data-c="do" data-x="${x(['plaintePiece', p.id])}" ${P0.ids.includes(p.id) ? 'checked' : ''}><span>${p.id} · ${esc(p.n)}${p.flag ? '<em class="ko">anomalie</em>' : ''}</span></label>`).join('')}</div>` : `<p class="rq-empty sm">Le coffre est vide.</p>`)}${card('3. À qui la remettre ?', `${pick('plainteTo', '', [['cnil', 'À la CNIL'], ['pg', 'Au commissariat ou à la gendarmerie, ou par écrit au procureur'], ['presta', 'À Ondalis'], ['assur', 'À l\'assureur seulement']], P0.to, 'Destinataire de la plainte', { empty: '— Choisir —' })}<div class="rq-foot">${btn('Transmettre à la direction', 'plainte', { pri: true, i: 'send' })}</div>`)}</div>`;
};

// ---------------------------------------------------------------- dossier : tout ce que l'on sait, sur une page
RQ.dossier = V => {
  const L = V.L, F = X.facts(L), P0 = L.pieces, vide = t => `<p class="rq-empty sm">${t}</p>`;
  const q = F.filter(f => L.qualif[f.id] && L.qualif[f.id] !== 'non'), ob = X.OBL.filter(o => L.obl[o.id].a), r = L.risks.filter(k => k.g && k.v), ec = X.CTRL.filter(c => (L.proc[c.id] || {}).v === 'ecart');
  return head(`Dossier : ${esc(L.inc.n.toLowerCase())}`, 'La page que Karim ouvre avant une réunion. Elle se remplit seule, avec ton travail dans les autres pages.')
    + card('1. Les faits', `<ol class="rq-tl">${F.map(f => `<li><time>${esc(f.h)}</time><span>${f.t}${L.qualif[f.id] ? ` <em>${esc(X.art(L.qualif[f.id]).t)}</em>` : ''}</span></li>`).join('')}</ol>`, { right: lk('Qualifier', 'qualif') })
    + `<div class="rq-two">${card('2. Ce que l\'on risque', r.length ? `<ul class="rq-al">${r.map(k => `<li>${lvl(X.level(k.g, k.v))}<span>${esc(X.RISKS[k.id].name)}</span></li>`).join('')}</ul>` : vide('Aucun risque noté.'), { right: lk('Registre', 'risques') })}
      ${card('3. Ce que la loi demande', ob.length ? `<ul class="rq-al">${ob.map(o => { const v = L.obl[o.id]; return `<li>${ic(v.a === 'non' ? 'ban' : v.done ? 'ok' : 'clock')}<span>${esc(o.t)}</span><small>${v.a === 'non' ? 'écarté' : v.done ? 'transmis' : 'en attente'}</small></li>`; }).join('')}</ul>` : vide('Aucune obligation triée.'), { right: lk('Délais', 'echeances') })}</div>`
    + `<div class="rq-two">${card('4. Ce que l\'on peut prouver', P0.length ? `<ul class="rq-al">${P0.map(p => `<li>${ic(X.solid(L, p.id) ? 'ok' : 'warn')}<span>${p.id} · ${esc(p.n)}</span><small>${p.flag ? 'anomalie' : X.solid(L, p.id) ? 'solide' : 'fragile'}</small></li>`).join('')}</ul>` : vide('Le coffre est vide.'))}
      ${card('5. Ce que l\'on corrige', ec.length ? `<ul class="rq-al">${ec.map(c => `<li>${ic('flag')}<span>${esc(c.n)}</span><small>${L.proc[c.id].who ? esc(X.who(L.proc[c.id].who)) : 'personne'}</small></li>`).join('')}</ul>` : vide('Aucun écart relevé.'), { right: lk('Contrôles', 'proc') })}</div>`
    + (q.length ? ban('info', `Infractions proposées : ${[...new Set(q.map(f => X.art(L.qualif[f.id]).t.toLowerCase()))].join(', ')}. La qualification définitive revient à la justice.`) : '');
};

// ---------------------------------------------------------------- calculateur de date de fin de conservation
RQ.finarchive = V => {
  const id = V.fv('fin', 'doc', 'fact'), d = X.DOCS.find(q => q.id === id), dep = V.fv('fin', 'date', '2027-06-30'), ok = /^\d{4}-\d\d-\d\d$/.test(dep), m = +d.want.dur;
  const add = (s, n) => { const [y, mo, j] = s.split('-').map(Number), t = y * 12 + mo - 1 + n, Y = Math.floor(t / 12), M0 = t % 12, last = new Date(Date.UTC(Y, M0 + 1, 0)).getUTCDate(); return `${Y}-${String(M0 + 1).padStart(2, '0')}-${String(Math.min(j, last)).padStart(2, '0')} 00:00`; };
  const L10 = X.DOCS.filter(q => +q.want.dur > 0);
  return head('Jusqu\'à quand ?', 'Une durée ne sert à rien sans date de fin. Choisis un document et une date de départ : l\'outil compte.')
    + `<div class="rq-two">${card('Calculer', `<div class="rq-fs">${fld('Document', sel(V, 'fin', 'doc', L10.map(q => [q.id, q.n]), 'fact', null, { label: 'Document' }))}${fld(`Date : ${esc(X.DEP.find(q => q[0] === d.want.dep)[1])}`, inp(V, 'fin', 'date', '2027-06-30', { type: 'date', label: 'Date de départ' }))}</div>${ok ? `<p class="rq-find"><small>À garder jusqu'au</small><b>${esc(T.long(add(dep, m)))}</b></p>` : ban('warn', 'Choisis une date complète.')}<p class="rq-note">Le lendemain, on supprime, sauf si un contrôle ou un procès est en cours : dans ce cas, on gèle les pièces concernées.</p>`)}
      ${card('Les durées, côte à côte', `<div class="rq-durs">${L10.map(q => `<div class="${q.id === id ? 'on' : ''}"><span>${esc(q.n)}</span><i style="width:${Math.max(6, +q.want.dur / 1.2)}%"></i><b>${+q.want.dur / 12} an${+q.want.dur > 12 ? 's' : ''}</b></div>`).join('')}</div><p class="rq-note">Pour les journaux de connexion, un an est le haut de la fourchette conseillée par la CNIL : de six mois à un an.</p>`)}</div>`;
};

// ---------------------------------------------------------------- lexique : tous les mots du cours
const LEX = [
  ['Accès frauduleux', 'Entrer dans un système sans en avoir le droit, même avec le bon mot de passe.', 'L\'intrus connaît le mot de passe de flocpro. Il n\'a pas le droit de s\'en servir.'],
  ['Archive', 'Un document rangé pour prouver, pendant une durée fixée. Il ne change plus.', 'La facture de juin, gardée dix ans.'],
  ['Bloqueur d\'écriture', 'Un boîtier placé entre un disque et l\'ordinateur qui le lit. Il laisse lire et empêche d\'écrire.', 'On copie le disque de la caisse sans en changer un octet.'],
  ['Chaîne de conservation', 'L\'histoire d\'une pièce : qui l\'a recueillie, qui l\'a reçue, quand et pourquoi.', 'Léa la donne à Hugo, Hugo me la donne.'],
  ['CERT-FR', 'L\'équipe de l\'ANSSI qui publie les alertes de sécurité et aide lors de grands incidents.', 'Un avis annonce une faille dans le logiciel de la boutique.'],
  ['Clôture de l\'exercice', 'La fin de l\'année comptable. Pour beaucoup d\'entreprises, le 31 décembre.', 'Une facture de mars 2027 se garde jusqu\'au 31 décembre 2037.'],
  ['Commissaire de justice', 'Un professionnel du droit qui peut constater officiellement ce qu\'il voit, par exemple une page web.', 'Son constat pèse plus lourd que notre capture d\'écran.'],
  ['Confidentialité', 'Seules les personnes autorisées peuvent lire.', 'Seules Julie et Claire ouvrent les bulletins.'],
  ['CSIRT territorial', 'Un centre régional qui aide les structures de taille moyenne après une attaque.', 'Il oriente un club ou une mairie vers un prestataire.'],
  ['Déni de service', 'Saturer un service de demandes pour qu\'il ne réponde plus.', 'Des milliers de machines appellent la billetterie en même temps.'],
  ['DICP', 'Disponibilité, intégrité, confidentialité, preuve : les quatre besoins de sécurité.', 'La billetterie : 4, 3, 3, 3.'],
  ['Disponibilité', 'Le service répond quand on en a besoin.', 'Un soir de match, une heure d\'arrêt au plus.'],
  ['Écart', 'La différence entre la règle et ce que l\'on observe.', 'La règle dit 7 jours, le correctif en a 42.'],
  ['Empreinte', 'Un code calculé à partir d\'un contenu. Un caractère change, tout le code change.', 'Elle montre que le journal a été annoté.'],
  ['Entrave', 'Empêcher un système de fonctionner.', 'L\'intrus arrête la boutique.'],
  ['Escroquerie', 'Tromper quelqu\'un pour obtenir son argent.', 'Un faux message réclame 3 € de livraison.'],
  ['Extorsion', 'Obtenir de l\'argent par la contrainte.', '« Payez 40 000 €, ou vos fichiers restent bloqués. »'],
  ['Extraction', 'Le mot du code pénal pour la copie frauduleuse de données.', 'La liste des 2 310 clients.'],
  ['Faiblesse (ou vulnérabilité)', 'Ce qui, chez nous, permet au risque de se réaliser.', 'Le compte d\'un ancien prestataire, jamais fermé.'],
  ['Gravité', 'La force du dégât si le risque se réalise.', 'Plusieurs jours d\'arrêt : 4 sur 4.'],
  ['Image disque', 'La copie complète d\'un disque, fichiers effacés compris.', 'disque-PC-BOUT-01.img'],
  ['Intégrité', 'La donnée est exacte et complète.', 'Un prix changé en douce la rompt.'],
  ['Journal', 'La liste datée de ce qui s\'est passé sur une machine.', '« 21:47:10 connexion acceptée ».'],
  ['Mémoire vive', 'La mémoire de travail d\'un ordinateur. Elle se vide à l\'extinction.', 'Elle garde la trace de la session à distance.'],
  ['NIS 2', 'Une directive européenne qui oblige certains organismes à se protéger et à signaler leurs incidents importants.', 'Aurora n\'en fait pas partie.'],
  ['PDF/A', 'Un format de fichier conçu pour rester lisible longtemps.', 'On y convertit de vieux contrats.'],
  ['Plainte contre X', 'Une plainte sans auteur désigné.', 'On décrit les faits, l\'enquête cherche la personne.'],
  ['Préjudice', 'Le dommage subi, en argent ou autrement.', 'Ventes perdues, temps passé, clients inquiets.'],
  ['Procureur de la République', 'Le magistrat qui dirige l\'enquête et décide de poursuivre ou non.', 'La plainte peut lui être envoyée par écrit.'],
  ['Qualification', 'Le nom juridique donné à un fait.', '« Entrer sans droit » devient « accès frauduleux ».'],
  ['Rançongiciel', 'Un programme qui bloque les fichiers et réclame de l\'argent.', 'Le message LISEZ-MOI.txt du guichet 2.'],
  ['Risque', 'Une source, une faiblesse, un dégât possible.', 'Un criminel profite d\'un mot de passe partagé et copie la liste des acheteurs.'],
  ['Risque résiduel', 'Ce qui reste du risque après les mesures.', 'De critique à modéré, pas à zéro.'],
  ['Segmentation', 'Le découpage du réseau en zones séparées.', 'Le Wi-Fi du public ne voit pas les serveurs.'],
  ['Sûreté et sécurité', 'Dans ce cours : la sûreté vise ici les pannes et accidents, la sécurité les actes malveillants. Les auteurs n\'emploient pas toujours ces mots de la même façon.', 'Une fuite d\'eau, un pirate.'],
  ['STAD', 'Système de traitement automatisé de données : le nom d\'un système informatique dans le code pénal.', 'La boutique, un téléphone, une caisse.'],
  ['Traçabilité', 'La possibilité de retrouver qui a fait quoi, et quand.', 'Chaque changement de prix porte un nom de compte.'],
  ['Volatile', 'Se dit d\'une trace qui disparaît vite ou toute seule.', 'La mémoire vive, une fenêtre à l\'écran.'],
  ['Vraisemblance', 'La chance qu\'un risque se réalise.', 'Déjà arrivé chez nous : 4 sur 4.'],
];
RQ.lexique = V => {
  const q = U.norm(V.ui.q.lex || ''), l = LEX.filter(w => !q || U.norm(w.join(' ')).includes(q));
  return head('Lexique', `${LEX.length} mots, une phrase chacun, et l'exemple d'Aurora à côté.`, `<input type="search" data-k="lex" value="${esc(V.ui.q.lex || '')}" placeholder="Filtrer…" aria-label="Filtrer le lexique">`)
    + (l.length ? `<dl class="rq-lex">${l.map(w => `<div><dt>${esc(w[0])}</dt><dd>${esc(w[1])}<small>${esc(w[2])}</small></dd></div>`).join('')}</dl>` : '<div class="rq-empty">Aucun mot ne correspond.</div>');
};

// ---------------------------------------------------------------- modèles commentés
const MOD = [
  { t: 'Exposé des faits, pour une plainte', ko: ['Un pirate a volé nos données ce week-end. C\'est sûrement notre ancien prestataire, qui voulait se venger. Nous avons tout perdu.', ['« Volé », « pirate » : des mots forts, aucun fait.', '« Sûrement » accuse quelqu\'un sans preuve : c\'est risqué pour Aurora.', '« Tout perdu » : combien, quoi ?']], ok: ['Le 12 mars à 14 h 05, le compte « stock » a ouvert la réserve en ligne depuis une adresse inconnue. À 14 h 20, 300 fiches d\'articles ont été effacées. La remise en état a pris 9 heures. Les journaux et leur empreinte sont joints (pièces 1 et 2).', ['Une date et une heure pour chaque fait.', 'Le compte, pas la personne.', 'Un dommage mesuré.', 'Des pièces que l\'on peut vérifier.']] },
  { t: 'Note à la direction', ko: ['Suite à une compromission du compte stock via une IP externe, nous avons dumpé la RAM et hashé les logs. RAS côté SI.', ['Cinq mots incompréhensibles hors du service.', 'Personne ne sait ce qui est arrêté.', 'Aucune décision demandée.']], ok: ['Le 12 mars à 14 h, une personne non autorisée a effacé 300 fiches de la réserve. Les ventes ont continué. Les fiches ont été restaurées et le compte est fermé. Il reste à décider si nous portons plainte, avant vendredi.', ['On comprend à la première lecture.', 'L\'effet sur l\'activité est dit.', 'La dernière phrase demande une décision, avec une date.']] },
  { t: 'Anomalie sur une pièce', ko: ['Le fichier était abîmé, je l\'ai remplacé.', ['Qui, quand, comment ? Un remplacement discret ressemble à une falsification.']], ok: ['Le 13 mars à 10 h, l\'empreinte de la pièce P-02 diffère de celle du dépôt. Une ligne a été annotée. La pièce est gardée. Un nouvel export a été déposé sous le numéro P-05.', ['L\'erreur est reconnue, datée, et l\'ancienne pièce existe toujours.']] },
];
RQ.modeles = V => head('Modèles commentés', 'Trois écrits, chacun en deux versions. Exemples inventés, sur une autre affaire que la tienne.') + MOD.map(m => card(m.t, `<div class="rq-two flat">${[['ko', 'À ne pas envoyer'], ['ok', 'Ce qui marche']].map(([k, t]) => `<div class="rq-mod ${k}"><h3>${ic(k === 'ok' ? 'ok' : 'err')}${t}</h3><blockquote>${esc(m[k][0])}</blockquote><ul>${m[k][1].map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`).join('')}</div>`)).join('');

// ---------------------------------------------------------------- orientation : trois questions, une liste de portes
const orient = V => {
  const f = V.F('or'), o = [], add = (id, why) => o.push([X.ORGS.find(q => q.id === id), why]);
  const Q = [['victime', 'Ta structure est-elle touchée ?', [['oui', 'Oui'], ['non', 'Non, j\'ai vu passer quelque chose']]], ['perso', 'Des données de clients ou de salariés sont-elles concernées ?', [['oui', 'Oui'], ['non', 'Non'], ['sais', 'Je ne sais pas']]], ['mains', 'As-tu quelqu\'un pour intervenir sur les machines ?', [['oui', 'Oui'], ['non', 'Non']]]];
  if (f.victime === 'non') add('pharos', 'Pour signaler un contenu illicite public.');
  if (f.victime === 'oui') { add('cyber17', 'Pour être guidé tout de suite.'); add('plainte', 'Pour qu\'une enquête s\'ouvre, et pour l\'assurance.'); if (f.perso === 'oui') add('cnil', 'Des personnes sont concernées : 72 heures au plus.'); if (f.perso === 'sais') add('cnil', 'Dans le doute, une notification initiale se complète ensuite.'); if (f.mains === 'non') { add('presta', 'Pour intervenir sur place.'); add('csirt', 'Pour une aide dans ta région.'); } }
  return card('Trois questions pour t\'orienter', `<div class="rq-fs">${Q.filter((q, i) => !i || f.victime === 'oui').map(q => fld(q[1], sel(V, 'or', q[0], q[2], '', '— Choisir —', { label: q[1] }))).join('')}</div>${o.length ? `<ol class="rq-portes">${o.map(([g, w]) => `<li><b>${esc(g.n)}</b><span>${esc(w)}</span></li>`).join('')}</ol>` : ''}`);
};

// ---------------------------------------------------------------- où chercher les traces
const TRACES = [
  ['Écran allumé', 'Une fenêtre, un message, une heure', 'Quelques minutes', 'Le photographier', 5], ['Mémoire vive', 'Programmes ouverts, connexions en cours', 'Jusqu\'à l\'extinction', 'La copier avec un outil dédié', 5],
  ['Journal gardé sur la machine', 'Connexions, erreurs', 'Tant que l\'intrus ne l\'efface pas', 'L\'exporter, puis comparer au serveur central', 4], ['Boîte et bornes réseau', 'Adresses, durées de connexion', 'Quelques jours, selon le réglage', 'Demander un export à l\'administrateur', 3],
  ['Disque', 'Fichiers, dates, éléments effacés', 'Des années, si l\'on n\'y touche pas', 'Une image complète, avec un bloqueur d\'écriture', 2], ['Serveur de journaux central', 'La copie de tous les journaux', 'La durée fixée : un an chez Aurora', 'Un export, avec son empreinte', 1],
];
CP.traces = () => head('Où chercher les traces ?', 'De la plus fragile à la plus durable. On commence toujours par le haut.') + `<ol class="rq-trs">${TRACES.map(t => `<li><div class="rq-frag" role="img" aria-label="Fragilité ${t[4]} sur 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= t[4] ? 'on' : ''}"></i>`).join('')}</div><div><b>${esc(t[0])}</b><span>${esc(t[1])}</span></div><dl><dt>Durée de vie</dt><dd>${esc(t[2])}</dd><dt>Geste</dt><dd>${esc(t[3])}</dd></dl></li>`).join('')}</ol>`
  + ban('info', 'Cet ordre suit une idée simple, écrite dans la RFC 3227, un guide public pour la collecte de preuves : du plus volatil au plus stable.');

// ---------------------------------------------------------------- le chemin de l'intrus : où la chaîne aurait pu casser
const CHEMIN = {
  boutique: { steps: [
    ['Un compte oublié', 'Le contrat de FlocPro est fini. Le compte flocpro, non.', 'Liste des comptes de la boutique, contrat de FlocPro'],
    ['Une entrée', 'Samedi, 21 h 47. Deux essais ratés, puis le bon mot de passe.', 'Journal des connexions, sur le serveur central'],
    ['Une copie', '21 h 58. La liste des 2 310 clients part en une fois.', 'Ligne « export » du journal'],
    ['Des prix changés', '22 h 12. Quatorze articles passent de 89 à 57 €.', 'Ligne « prix modifiés », commandes du week-end'],
    ['Un arrêt', 'Dimanche, 22 h. La boutique ne répond plus.', 'Ligne « arrêt du service », appel de Sonia'],
  ], cuts: [['Fermer le compte le jour du départ', 0, 'Rien de la suite n\'aurait eu lieu. Coût : cinq minutes.'], ['Double authentification', 1, 'Le mot de passe n\'aurait pas suffi à entrer.'], ['Export réservé à deux personnes', 2, 'L\'intrus serait entré, mais la liste serait restée.'], ['Alerte sur un changement de prix massif', 4, 'Les prix auraient changé, mais quelqu\'un aurait réagi avant dimanche.']] },
  billets: { steps: [
    ['Un mot de passe partagé', 'Trois vendeurs, un compte guichet, « Billet2027 ».', 'Entretien avec Lucas, réglages du compte'],
    ['Une entrée', 'Mardi, 23 h 05. Le mot de passe est deviné.', 'Journal des connexions, sur le serveur central'],
    ['Une copie', '23 h 40. 8 400 fiches d\'acheteurs.', 'Ligne « export » du journal'],
    ['Un blocage', 'Mercredi, 1 h 15. Le service s\'arrête.', 'Ligne « arrêt du service »'],
    ['Une rançon', '1 h 20. Un message réclame 40 000 €.', 'Écran du guichet 2, fichier LISEZ-MOI.txt'],
  ], cuts: [['Un compte par personne, mot de passe long et unique', 1, 'Deviner devient presque impossible.'], ['Double authentification', 1, 'Même deviné, le mot de passe ne suffit plus.'], ['Export réservé à deux personnes', 2, 'Les fiches seraient restées à leur place.'], ['Sauvegarde hors ligne testée', 4, 'La rançon perd son intérêt : on restaure. Mais la copie des fiches, elle, est déjà partie.']] },
};
RQ.chemin = V => {
  const C = CHEMIN[V.L.inc.k], i = +V.fv('ch', 'i', 0), cut = V.fv('ch', 'cut', ''), c = cut === '' ? null : C.cuts[+cut], n = C.steps.length, st = C.steps[i];
  const px = k => 70 + k * 145;
  const svg = `<svg class="rq-path" viewBox="0 0 720 120" role="img" aria-label="Chemin de l'intrus en ${n} étapes${c ? `, coupé avant l'étape ${c[1] + 1}` : ''}">${C.steps.map((s, k) => `${k ? `<path d="M${px(k - 1) + 22} 44H${px(k) - 22}" class="${c && k >= c[1] ? 'off' : ''}"/>` : ''}<g class="${c && k >= c[1] ? 'off' : ''} ${k === i ? 'on' : ''}"><circle cx="${px(k)}" cy="44" r="21"/><text x="${px(k)}" y="50" text-anchor="middle" class="n">${k + 1}</text><text x="${px(k)}" y="86" text-anchor="middle">${esc(s[0])}</text></g>`).join('')}${c ? `<g class="cut"><path d="M${px(c[1]) - (c[1] ? 72 : 48)} 14V74"/><text x="${px(c[1]) - (c[1] ? 72 : 48)}" y="108" text-anchor="middle">coupé ici</text></g>` : ''}</svg>`;
  return head('Le chemin de l\'intrus', 'Une attaque est une suite d\'étapes. Il suffit d\'en casser une pour arrêter toutes les suivantes.')
    + card('Étape par étape', svg + `<div class="rq-seg steps" role="group" aria-label="Étapes">${C.steps.map((s, k) => `<button type="button" data-a="etape" data-x="${k}" class="${k === i ? 'on' : ''}" aria-pressed="${k === i}">${k + 1}</button>`).join('')}</div><dl class="rq-dl"><dt>${esc(st[0])}</dt><dd>${esc(st[1])}</dd><dt>La trace laissée</dt><dd>${esc(st[2])}</dd></dl>`)
    + card('Et si l\'on avait…', `<div class="rq-gest one">${C.cuts.map((q, k) => `<button type="button" data-a="coupe" data-x="${k}" class="${String(cut) === String(k) ? 'sel' : ''}" aria-pressed="${String(cut) === String(k)}">${ic('shield')}<span>${esc(q[0])}</span></button>`).join('')}</div>${c ? ban('ok', c[2]) : '<p class="rq-note">Choisis une protection et regarde où le chemin se coupe.</p>'}`);
};

// ---------------------------------------------------------------- lire un journal, ligne par ligne
CP.lire = V => {
  const L = V.L, q = X.LIRE[L.inc.k], lines = X.lines(L), todo = q.findIndex((_, i) => !X.lireOK(L, i)), i = todo < 0 ? q.length - 1 : todo, cur = V.fv('li', 'n', null), l = cur == null ? null : lines[+cur];
  const m = l && /^(\S+) (\S+) (.*?)((?: \S+=\S+)*)$/.exec(l), kv = m ? m[4].trim().split(' ').filter(Boolean).map(p => p.split('=')) : [];
  const dit = { compte: 'le compte utilisé, pas la personne', ip: 'l\'adresse de la machine ; en 10., elle est chez nous', liste: 'la liste concernée', lignes: 'le nombre de lignes copiées', articles: 'le nombre d\'articles touchés', ancien: 'la valeur avant', nouveau: 'la valeur après' };
  return head('Lire un journal', 'Une ligne, un événement. Clique une ligne pour la décoder, puis réponds à la question avec elle.')
    + `<div class="rq-two wideleft">${card(`Journal de srv-journaux, ${lines.length} lignes`, `<div class="rq-lines" role="listbox" aria-label="Lignes du journal">${lines.map((t, k) => `<button type="button" role="option" data-a="ligne" data-x="${k}" aria-selected="${String(cur) === String(k)}" class="${String(cur) === String(k) ? 'on' : ''} ${q.some((_, j) => X.lireOK(L, j) && L.lire[j] === k) ? 'vu' : ''}">${esc(t)}</button>`).join('')}</div>`)}
      <div>${card(todo < 0 ? 'Toutes les réponses sont trouvées' : `Question ${i + 1} sur ${q.length}`, todo < 0 ? ban('ok', 'Tu viens de reconstituer l\'affaire à partir d\'un simple fichier texte.') : `<p class="rq-note top"><b>${q[i][0]}</b></p>${L.lire[i] != null ? ban('warn', 'Pas cette ligne. Regarde le mot qui suit l\'heure, puis l\'adresse.') : ''}<div class="rq-foot">${btn('C\'est cette ligne', 'choisir', { pri: true, x: i, dis: cur == null })}</div>`)}
      ${card('La ligne décodée', m ? `<dl class="rq-dl"><dt>Date</dt><dd>${esc(m[1])}</dd><dt>Heure</dt><dd>${esc(m[2])}</dd><dt>Événement</dt><dd>${esc(m[3])}</dd>${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd><code>${esc(v)}</code> <small class="rq-dim">${esc(dit[k] || '')}</small></dd>`).join('')}</dl>` : '<p class="rq-empty sm">Clique une ligne à gauche.</p>')}</div></div>`
    + (q.some((_, j) => X.lireOK(L, j)) ? card('Ce que tu as établi', `<ul class="rq-al">${q.map((r, j) => (X.lireOK(L, j) ? `<li>${ic('ok')}<span><b>${r[0]}</b><br>${r[2]}</span></li>` : '')).join('')}</ul>`) : '');
};

// ---------------------------------------------------------------- cas d'entraînement : rédiger, comparer, s'évaluer
RQ.cas = (V, id) => {
  const L = V.L, c = X.CAS.find(k => k.id === id);
  if (!c) return head('Cas d\'entraînement', 'Sept études de documents, au format des questions courtes de l\'épreuve E7. Organisations inventées. Compte dix minutes par cas.')
    + table(['Organisation', 'Compétence', 'État'], X.CAS.map(k => { const s = L.cas[k.id]; return tr([lk(esc(k.org), 'cas/' + k.id), pill(k.crit), s && s.open ? pill(`${X.CASG.filter(g => s.note[g[0]] === 'oui').length} sur 3, selon toi`, 'ok') : s && s.txt ? pill('réponse écrite', 'info') : '<span class="rq-dim">à faire</span>']); }))
    + `<p class="rq-note">L'outil ne note pas tes réponses : il ne sait pas lire une justification. C'est toi qui compares avec le corrigé, honnêtement.</p>`;
  const s = L.cas[id] || { txt: '', open: false, note: {} };
  return head(esc(c.org), `Compétence ${c.crit}`, goBtn('Tous les cas', 'cas', { i: 'list' }))
    + card(esc(c.doc.t), table(c.doc.cols.map(esc), c.doc.rows.map(r => tr(r.map(esc)))))
    + card('Question', `<p class="rq-note top"><b>${esc(c.q)}</b></p><textarea rows="5" data-c="do" data-x="${x(['cas', { id, k: 'txt' }])}" aria-label="Ta réponse" placeholder="Le document montre… Or… Je propose…">${esc(s.txt)}</textarea><div class="rq-foot">${act(s.open ? 'Corrigé ouvert' : 'Comparer avec le corrigé', 'cas', { id, k: 'open' }, '', { pri: !s.open, dis: s.open, i: 'eye' })}<small class="rq-dim">${words(s.txt)} mots. Trois à cinq lignes suffisent.</small></div>`)
    + (s.open ? card('Corrigé', `<dl class="rq-dl"><dt>L'indice</dt><dd>${esc(c.ind)}</dd><dt>La règle</dt><dd>${esc(c.reg)}</dd><dt>La conclusion</dt><dd>${esc(c.con)}</dd><dt>Erreur fréquente</dt><dd>${esc(c.pie)}</dd></dl>`) + card('Et toi ?', `<div class="rq-fs">${X.CASG.map(([k, t]) => fld(t, pick('cas', { id, k }, [['oui', 'Oui, clairement'], ['peu', 'En partie'], ['non', 'Non, je l\'ai oublié']], s.note[k], t, { empty: '— Je m\'évalue —' }))).join('')}</div>`) : '');
};

// ===================================================================== aide de page, pour un débutant
const HELP = {
  home: ['Un tableau de bord répond à « qu\'est-ce qui presse ? ». Les chiffres se mettent à jour quand tu travailles dans les autres pages.', 'Commence par les messages, puis suis la liste « À traiter ».'],
  besoins: ['On ne protège pas tout de la même façon. Un cadenas de vélo sur une boîte à chaussures serait ridicule ; sur un vélo neuf, c\'est peu.', 'Lis la phrase de la personne interrogée. Choisis ensuite le niveau dont les mots collent le mieux. Ne note pas ce que tu imagines.'],
  risques: ['Une fiche se remplit de haut en bas : décrire, noter la gravité, noter la vraisemblance, décider.', 'Une mesure n\'agit que si elle vise la faiblesse de la fiche. L\'outil l\'écrit à côté de chaque case cochée.'],
  matrice: ['Chaque pastille est un risque. À droite : cela arrive souvent. En haut : cela fait très mal.', 'Clique sur une pastille pour ouvrir sa fiche.'],
  effets: ['Une attaque ne touche pas seulement des machines : elle coûte de l\'argent, du temps, de la confiance, et parfois elle blesse des gens.', 'Attention au piège : la famille dit <b>quel dégât</b>, le critère dit <b>ce qui a cédé</b>.'],
  qualif: ['Qualifier, c\'est mettre le bon mot de la loi sur un fait. Le menu de chaque fait affiche la définition que tu as choisie : compare.', 'Un même week-end peut contenir plusieurs infractions, et une simple panne.'],
  echeances: ['Une obligation a trois parties : qui prévenir, avant quand, et qui s\'en charge.', 'Les heures sont calculées à partir de la découverte. Vérifie toujours : 72 heures après quoi ?'],
  archives: ['Une sauvegarde sert à repartir après un accident, elle est remplacée sans cesse. Une archive sert à prouver, elle ne bouge plus.', 'Pour chaque document : combien de temps, à partir de quand, à cause de quel texte, et rangé où.'],
  proc: ['Contrôler, c\'est comparer ce que l\'on dit faire et ce que montre un document.', 'Conforme : le document le prouve. Écart : il manque quelque chose, donc une action, une personne, une date.'],
  textes: ['Ces résumés sont écrits pour être compris vite. Le texte officiel reste la seule référence.', 'Clique sur une ligne pour la déplier.'],
  dossier: ['Rien ne se saisit ici : cette page rassemble ce que tu as écrit ailleurs. Un trou dans le dossier se voit tout de suite.'],
  finarchive: ['Pour une facture, on compte à partir de la fin de l\'année comptable, pas à partir de la date écrite dessus.'],
  chemin: ['Clique sur un numéro pour lire une étape et la trace qu\'elle laisse. Puis essaie une protection.'],
  modeles: ['Inspire-toi de la forme. Les faits, eux, doivent venir de ton dossier.'],
  traces: ['Plus une trace est fragile, plus elle passe tôt. C\'est l\'idée à garder pour toute la mission « Sur place ».'],
  lire: ['Un journal paraît illisible parce que tout y est serré. Il contient pourtant toujours la même chose : quand, quoi, qui, d\'où.'],
  cas: ['Écris avant de regarder le corrigé, même si tu doutes. Une erreur que l\'on a écrite se retient beaucoup mieux.'],
  aide: ['Aucun de ces services ne remplace les autres. La plainte ouvre une enquête, la CNIL veille sur les données, un prestataire répare.'],
  note: ['Une note de direction répond à quatre questions : que s\'est-il passé, qu\'est-ce que cela change, qu\'a-t-on fait, que faut-il décider ?', 'Les critères passent au vert pendant que tu écris.'],
  scene: ['Tout ce que tu fais prend du temps et laisse des traces. Demande-toi avant chaque geste : « qu\'est-ce que je vais perdre ? »', 'La mémoire vive se vide quand la machine s\'éteint. Tu peux tout recommencer autant de fois que tu veux.'],
  depot: ['Une pièce sans étiquette ne vaut presque rien. Note l\'origine, la personne et la méthode.', 'L\'empreinte est le code de 64 caractères que tu as découvert avec la signature électronique.'],
  coffre: ['Ouvre une pièce, recalcule son empreinte, puis relis son suivi. Une bonne pièce se raconte sans trou.', 'On ne corrige pas une pièce abîmée. On note l\'anomalie, puis on retourne à la source.'],
  acces: ['Un coffre ouvert à tous n\'est plus un coffre : n\'importe qui pourrait avoir changé une pièce.'],
  plainte: ['La plainte raconte des faits. Elle peut être déposée « contre X » : on n\'a pas besoin de connaître l\'auteur.', 'Joins des pièces solides. Une seule pièce douteuse fait douter des autres.'],
};
// espaces insécables devant les ponctuations doubles et à l'intérieur des guillemets, comme dans le reste de l'application
const typo = h => h.replace(/ ([:;?!»%€])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const helpBox = p => (HELP[p] ? `<details class="rq-help page"><summary>À quoi sert cette page ?</summary>${HELP[p].map(t => `<p>${t}</p>`).join('')}</details>` : '');

// ===================================================================== actions (clics) et changements de champ
const ACT = {
  do: (V, v) => { const [op, args, ok] = JSON.parse(v); V.act(op, args, ok); },
  burger: V => { const nar = V.root.classList.contains('narrow'); V.ui.nav = V.ui.nav == null ? nar : !V.ui.nav; V.paint(); },
  acct: V => { V.ui.acct = !V.ui.acct; V.paint(); },
  'modal-close': V => { V.ui.modal = null; V.paint(); }, 'modal-ok': V => { const m = V.ui.modal; V.ui.modal = null; m.fn(); },
  msg: (V, id) => { V.L.ui[V.app] = 'messages/' + id; V.act('read', id); V.go('messages/' + id); },
  texte: (V, id) => { const on = V.L.ui[V.app] === 'textes/' + id; if (!on) X.act(V.L, 'see', 'texte-' + id); const m = V.root.querySelector('.rq-main'), y = m.scrollTop; V.go(on ? 'textes' : 'textes/' + id); V.root.querySelector('.rq-main').scrollTop = y; },
  'scene-reset': V => confirm(V, 'Reprendre du début ?', '<p>La machine redevient comme à ton arrivée. Les pièces recueillies ici sont retirées du coffre.</p><p>Dans la vraie vie, ce bouton n\'existe pas.</p>', () => V.act('sceneReset', null, 'La scène est remise à zéro.'), 'Reprendre'),
  deposer: V => { const f = V.F('dep'), id = V.act('deposit', { i: +f.i || 0, origin: f.origin || '', by: f.by, how: f.how }, r => `Pièce ${r} scellée au coffre.`); if (id) { V.clear('dep'); V.paint(); } },
  anomalie: (V, id) => { if (V.act('flag', { id, txt: V.fv('an' + id, 't', '') }, 'Anomalie notée. La pièce reste au coffre.')) V.clear('an' + id); },
  gap: (V, id) => { if (V.act('gap', { id, txt: V.fv('gap' + id, 't', '') }, 'Maillon ajouté, avec la mention « après coup ».')) V.clear('gap' + id); },
  remettre: (V, id) => { const f = V.F('mv' + id); if (V.act('move', { id, to: f.to, why: f.why || '' }, 'Remise notée dans le suivi.')) V.clear('mv' + id); },
  plainte: V => V.act('plainte', V.fv('pl', 'txt', V.L.plainte.txt), 'Projet transmis à la direction.'),
  ligne: (V, k) => { V.F('li').n = k; V.paint(); },
  choisir: (V, i) => { V.act('lire', { i: +i, n: +V.fv('li', 'n', 0) }); },
  etape: (V, k) => { V.F('ch').i = +k; V.L.seen.chemin = Object.assign({}, V.L.seen.chemin, { ['e' + k]: true }); V.ctx.changed && V.ctx.changed(); V.paint(); },
  coupe: (V, k) => { V.F('ch').cut = k; V.L.seen.chemin = Object.assign({}, V.L.seen.chemin, { ['c' + k]: true }); V.ctx.changed && V.ctx.changed(); V.paint(); },
  copier: V => { const t = V.L.trace, s = `Ce que j'ai fait : ${t.fait}\nPourquoi : ${t.pourquoi}\nComment je l'ai vérifié : ${t.verif}`; const fin = ok => V.toast(ok ? 'Trace copiée. Colle-la dans ton portfolio.' : 'Copie impossible ici : sélectionne le texte à la main.', ok ? 'ok' : 'ko'); try { navigator.clipboard.writeText(s).then(() => fin(true), () => fin(false)); } catch (e) { fin(false); } },
  note: V => V.act('note', V.fv('note', 'txt', V.L.note.txt), 'Note envoyée.'),
};
const CH = {
  do: (V, v, t) => {
    const [op, a] = JSON.parse(v);
    if (op === 'plainteTo') return void V.act(op, t.value);
    if (typeof a === 'string' || t.type === 'checkbox') return void V.act(op, a);
    const args = Object.assign({}, a, { v: t.value });
    if (t.tagName !== 'TEXTAREA' && t.type !== 'text') return void V.act(op, args);
    // champ de texte : on enregistre tout de suite, on redessine un peu après, pour ne pas voler le clic qui suit
    try { X.act(V.L, op, args); V.ctx.changed && V.ctx.changed(); } catch (e) { V.toast(esc(e.message), 'ko'); }
    clearTimeout(V.late); V.late = setTimeout(() => { if (V.root.isConnected) V.paint(); }, 350);
  },
};
})(typeof window !== 'undefined' ? window : globalThis);

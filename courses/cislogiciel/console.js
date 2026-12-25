/* Uptime · La sécurité dans le cycle de développement — console « Écluse » (outil fictif de suivi d'une version, sans marque réelle).
   Cadre (barre, navigation, pièces, composants) recopié de la console du cours `cissite`, elle-même issue de `btsprojet` et `cisrisque` ; le geste est propre :
   on pose des contrôles sur un canal de sept phases, on règle ses portes, puis on y envoie une version avec ses défauts.
   Toute mutation passe par ECL.act ; tout ce qui s'affiche est recalculé par G.ECL. Classes préfixées .ecl- (course.css).
   Sommaire : icônes, navigation, composants, cadre, puis une fonction par page (PAGES), recherche, gestes (ACT, CHG). */
(function (G) {
'use strict';
const ECL = G.ECL; const { esc, eur, num, days, DT, hm } = ECL.util;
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
const ic = (n, c = '') => `<svg class="ecl-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = '<svg class="ecl-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity=".16"/><path d="M8 7v18M24 7v18M8 12l8 5 8-5" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 23c1.700-1.500 3.300-1.500 5 0s3.300 1.500 5 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

Object.assign(IC, {
  rows: P('M4 5h16M4 10h16M4 15h10M4 20h7'), canal: P('M4 3v18M12 3v18M20 3v18') + P('m4 9 4 3 4-3M12 9l4 3 4-3'), stairs: P('M3 20h5v-5h5v-5h5V5h3'), table: '<ellipse cx="12" cy="12" rx="7" ry="4.500"/>' + P('M12 3.500v1M12 19.500v1M3 12h1M20 12h1M5.500 6l.8.700M18.500 6l-.8.700M5.500 18l.8-.700M18.500 18l-.8-.700'), link: P('M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1') + P('M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1'),
  wall: P('M3 5h18v14H3z') + P('M3 9.700h18M3 14.300h18M9 5v4.700M15 9.700v4.600M9 14.300V19'), cart: P('M3 4h3l2.500 11h9L20 8H7') + '<circle cx="10" cy="19" r="1.500"/><circle cx="17" cy="19" r="1.500"/>', pen: P('M4 20l1-5L16 4l4 4L9 19z'), split: P('M4 4h16v5H4zM4 11h16v4H4zM4 17h16v3H4z'), again: P('M4 12a8 8 0 1 1 3 6.300') + P('M4 20v-5h5'), spring: P('M12 3v12') + P('m7 10 5 5 5-5') + P('M4 20h16'),
});
// ===================================================================== navigation
const TITLES = { home: 'Le dossier', preuves: 'Preuves posées', origine: 'Remonter le courant', exigence: "Banc d'exigence", canal: 'Le canal', methodes: 'Banc des méthodes', train: 'Planifier à trois équipes', ssdf: 'Carte du SSDF', maturite: 'Audit de maturité', marches: 'Marches de l\'année', carte: 'Carte de SAMM', crise: 'Changement urgent', parcours: 'Trois chemins', equipe: 'Autour de la table', impact: 'Banc d\'impact', sante: 'Santé d\'un projet libre', recette: 'Banc de recette', registres: 'Trois registres', constats: 'Que peut-on affirmer ?', rejeu: 'Règles de livraison', journalier: 'Banc du journal', mur: 'Mur des défauts', achat: 'Candidats', contrat: 'Contrat', partage: 'Qui fait quoi', couches: 'Couches du cloud', rapport: 'Page pour la direction', pieces: 'Pièces du dossier', reperes: 'Repères', lexique: 'Lexique anglais-français', journal: 'Journal de tes gestes' };
const ICN = { home: 'home', preuves: 'pin', origine: 'spring', exigence: 'pen', canal: 'canal', methodes: 'clock', train: 'rows', ssdf: 'layers', maturite: 'stairs', marches: 'chart', carte: 'layers', crise: 'siren', parcours: 'tree', equipe: 'table', impact: 'graph', sante: 'eye', recette: 'check', registres: 'link', constats: 'scale', rejeu: 'again', journalier: 'list', mur: 'wall', achat: 'cart', contrat: 'doc', partage: 'hand', couches: 'split', rapport: 'send', pieces: 'folder', reperes: 'rows', lexique: 'book', journal: 'list' };
const GROUPS = [['Dossier', ['home', 'pieces', 'preuves']], ['Développer', ['origine', 'canal', 'maturite', 'marches', 'crise', 'equipe']], ['Prouver', ['registres', 'constats', 'rejeu', 'mur']], ['Acquérir', ['achat', 'contrat', 'partage']], ['Décision', ['rapport']], ["Bancs d'essai", ['exigence', 'methodes', 'train', 'ssdf', 'carte', 'parcours', 'impact', 'journalier', 'sante', 'couches', 'recette']], ['Références', ['reperes', 'lexique', 'journal']]];
const pagesOf = L => ['home', 'pieces', 'preuves'].concat(ECL.sc(L).pages, ['reperes', 'lexique', 'journal']);

// ===================================================================== composants
const btn = (t, a, o = {}) => `<button type="button" class="ecl-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.go ? `data-go="${o.go}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const pill = (t, k = '') => `<span class="ecl-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="ecl-ban ${k}" role="${k === 'ko' ? 'alert' : 'note'}">${ic(k === 'ok' ? 'ok' : k === 'ko' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="ecl-card ${o.cls || ''}">${t ? `<header class="ecl-ch"><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="ecl-cb">${body}</div></section>`;
const fld = (label, inner, hint) => `<label class="ecl-f"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const opt = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const sel = (c, x, list, v, empty, label) => `<select data-c="${c}" data-x="${esc(x)}" data-fk="${esc(c + '|' + x)}" aria-label="${esc(label)}">${opt(list, v, empty)}</select>`;
const head = (t, sub, right = '') => `<div class="ecl-ph"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right ? `<div class="ecl-phr">${right}</div>` : ''}</div>`;
const low = s => (/^[A-ZÉÈÀ][a-zéèà]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);
const people = ids => ids.map(k => [k, `${ECL.who(k)}, ${low(ECL.role(k))}`]);
/* Ordre stable mais sans rapport avec la solution : une liste ne trahit jamais la réponse par sa position. */
const mix = (list, seed) => { const h = s => { let x = seed * 7919 + 17; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) % 99991; return x; }; return list.slice().sort((a, b) => h(a) - h(b)); };
const optsOf = (o, seed, f = v => v) => mix(Object.keys(o), seed).map(k => [k, f(o[k])]);
const budget = (used, max, label) => { const p = Math.min(100, used / max * 100); return `<div class="ecl-bud ${used > max ? 'over' : ''}" role="img" aria-label="${esc(label)} : ${eur(used)} sur ${eur(max)}"><div><span>${esc(label)}</span><b>${eur(used)}</b><small>sur ${eur(max)}</small></div><i><u style="width:${p}%"></u></i></div>`; };

/* Une ligne que l'on peut prendre. */
const line = (V, ref, html) => { const L = V.L, on = L.hand === ref, used = ECL.usedBy(L, ref); return `<button type="button" class="ecl-line ${on ? 'on' : ''} ${used ? 'used' : ''}" data-a="take" data-x="${esc(ref)}" aria-pressed="${on}"><span class="ecl-line-t">${html}</span><span class="ecl-line-k">${on ? `${ic('hand', 'xs')}En main` : used ? `${ic('pin', 'xs')}Posée` : 'Prendre'}</span></button>`; };
/* Un emplacement où l'on pose la ligne tenue en main. Une ligne qui ne suffit pas est expliquée, après la décision. */
const slot = (V, key, label) => { const L = V.L, ref = L.pf[key], r = ref && ECL.ref(L, ref), can = !!L.hand;
  if (r) { const no = ECL.proofNote(L, key); return `<div class="ecl-slotw"><div class="ecl-slot full ${no ? 'weak' : ''}"><button type="button" class="ecl-slot-b" data-a="drop" data-x="${esc(key)}" title="${esc(r.t)}" aria-label="${esc(label)} : ${esc(r.t)}. Remplacer par la ligne en main">${ic('pin', 'xs')}<span><small>${esc(r.from)}</small>${esc(cut(r.t, 96))}</span></button><button type="button" class="ecl-slot-x" data-a="undrop" data-x="${esc(key)}" aria-label="Retirer la preuve">${ic('x', 'xs')}</button></div>${no ? `<p class="ecl-weak">${ic('warn', 'xs')}<span>${esc(no)}</span></p>` : ''}</div>`; }
  return `<button type="button" class="ecl-slot ${can ? 'ready' : ''}" data-a="drop" data-x="${esc(key)}" aria-label="${esc(label)} : poser la preuve">${ic(can ? 'hand' : 'pin', 'xs')}<span>${can ? 'Poser ici' : esc(label)}</span></button>`; };
const slots = (V, set, pre) => `<ul class="ecl-qs">${Object.keys(set).map(k => `<li><span>${esc(set[k][0])}</span>${slot(V, `${pre}|${k}`, 'Phrase qui répond')}</li>`).join('')}</ul>`;

// ===================================================================== montage
ECL.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { nav: null, dock: null, toasts: [], modal: null, doc: null, gq: '', lq: '', lhide: L.ui.hide || '', lshow: null, pick: null, def: null, sam: null, mep: null, wal: null };
  const root = document.createElement('div'); root.className = 'ecl-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root }; const sc = ECL.sc(L); let down = false, wait = false, lw = 0;
  const emit = () => ctx.setUrl && ctx.setUrl('ecluse.aurora-sport.fr/#/' + L.ui.route);
  const changed = () => { if (ctx.changed) ctx.changed(); };
  V.changed = changed;
  V.go = r => { ui.modal = null; L.ui.route = r; render(); emit(); changed(); const m = root.querySelector('.ecl-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, msg) => { let r; try { r = ECL.act(L, op, a); if (msg) V.toast(msg, 'ok'); changed(); } catch (e) { if (!e.ecl) console.error(e); V.toast(esc(e.message), 'ko'); later(); return false; } later(); return r === undefined ? true : r; };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts = ui.toasts.slice(-2).concat(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'ko' ? 8000 : 3500); };
  V.paint = () => render();
  /* Un champ quitté en cliquant ailleurs déclenche « change » avant le clic : on attend que le pointeur soit relevé pour redessiner. */
  const later = () => { if (down) { wait = true; return; } wait = false; setTimeout(render, 0); };
  const up = () => { down = false; if (wait) { wait = false; setTimeout(render, 0); } };
  function paintToasts() { const t = root.querySelector('.ecl-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="ecl-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  const badge = k => { const p = ECL.progress(L).filter(x => x.go === k); if (!p.length) return ''; return p.every(x => x.ok) ? `<em class="ecl-nb ok" title="Rempli">${ic('check', 'xs')}</em>` : `<em class="ecl-nb" title="Lignes à compléter">${p.filter(x => !x.ok).length}</em>`; };
  const navHTML = () => { const cur = L.ui.route.split('/')[0]; return `<div class="ecl-nstudy"><small>Dossier</small><b>${esc(sc.t)}</b><span>${DT.long(L.today)}</span></div>` + GROUPS.map(([g, ks]) => { const it = ks.filter(k => pagesOf(L).includes(k)); return it.length ? `<div class="ecl-nsec"><p>${esc(g)}</p>${it.map(k => `<button type="button" class="ecl-ni ${cur === k ? 'on' : ''}" data-go="${k}" ${cur === k ? 'aria-current="page"' : ''}>${ic(ICN[k])}<span>${esc(TITLES[k])}</span>${badge(k)}</button>`).join('')}</div>` : ''; }).join(''); };
  const topHTML = () => `<header class="ecl-top"><button type="button" class="ecl-ib ecl-burger" data-a="burger" aria-label="Menu">${ic('menu')}</button><button type="button" class="ecl-brand" data-go="home" aria-label="Écluse, accueil du dossier">${LOGO}<b>Écluse</b><span>Aurora</span></button><span class="ecl-sim" title="Outil simulé dans Uptime : données fictives">Simulation</span>
    <div class="ecl-gs">${ic('search')}<input type="search" data-u="gq" data-fk="gq" value="${esc(ui.gq)}" placeholder="Chercher" aria-label="Chercher dans le dossier" autocomplete="off">${ui.gq.trim().length > 1 ? `<div class="ecl-gsr">${search(V, ui.gq).map(([k, t, a, x]) => `<button type="button" data-a="${a}" data-x="${esc(x)}"><small>${esc(k)}</small><span>${esc(cut(t, 110))}</span></button>`).join('') || '<p>Aucun résultat.</p>'}</div>` : ''}</div>
    <div class="ecl-topr"><button type="button" class="ecl-dockb ${dockOpen() ? 'on' : ''}" data-a="dock" aria-expanded="${dockOpen()}" aria-label="Pièces du dossier">${ic('folder')}<span>Pièces</span><em>${sc.docs.length}</em></button></div></header>`;
  const width = () => root.clientWidth || 1200;
  const dockOpen = () => (ui.dock == null ? width() >= 1060 && !['pieces', 'home', 'lexique', 'reperes', 'journal'].includes(L.ui.route) : ui.dock) && L.ui.route !== 'pieces';
  const handHTML = () => { const r = L.hand && ECL.ref(L, L.hand); return r ? `<div class="ecl-hand" role="status">${ic('hand')}<div><small>En main · ${esc(r.from)}</small><b>${esc(cut(r.t, 150))}</b></div><button type="button" class="ecl-btn ghost" data-a="drophand">Reposer</button></div>` : ''; };
  function render() {
    if (!root.isConnected && root.innerHTML) return;
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae)) { const d = ae.dataset || {}; if (d.fk) { fsel = `[data-fk="${CSS.escape(d.fk)}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } } else if (d.a) fsel = `[data-a="${CSS.escape(d.a)}"]${d.x != null ? `[data-x="${CSS.escape(d.x)}"]` : ''}`; else if (d.go) fsel = `[data-go="${CSS.escape(d.go)}"]`; }
    const keep = ['.ecl-main', '.ecl-dock-b', '.ecl-nav'].map(s => [s, (root.querySelector(s) || {}).scrollTop || 0]), ps = (root.querySelector('.ecl-pw') || {}).scrollLeft || 0;
    const w = width(), narrow = w < 860; lw = w; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 560);
    const navOpen = ui.nav == null ? w >= 960 : ui.nav, dock = dockOpen();
    let page; const key = L.ui.route.split('/')[0]; try { page = PAGES[pagesOf(L).includes(key) ? key : 'home'](V); } catch (e) { console.error(e); page = ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message)); }
    root.innerHTML = `${topHTML()}<div class="ecl-body ${navOpen ? '' : 'navc'} ${dock ? 'dock' : ''}"><nav class="ecl-nav" aria-label="Navigation">${navHTML()}</nav>${narrow && (navOpen || dock) ? '<div class="ecl-scrim" data-a="scrim"></div>' : ''}<main class="ecl-main"><div class="ecl-pg">${ECL.util.frAll({ x: page }).x}${helpBtn(key)}</div></main>${dock ? `<aside class="ecl-dock" aria-label="Pièces du dossier">${dockHTML(V)}</aside>` : ''}</div>${handHTML()}${ui.modal ? modalHTML(ui.modal) : ''}<div class="ecl-toasts" aria-live="polite"></div>`;
    paintToasts(); keep.forEach(([s, t]) => { const n = root.querySelector(s); if (n) n.scrollTop = t; }); const pw = root.querySelector('.ecl-pw'); if (pw) pw.scrollLeft = ps;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus({ preventScroll: true }); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
    if (ui.modal) { const d = root.querySelector('.ecl-modal [data-autofocus]'); if (d) d.focus(); }
  }
  root.addEventListener('pointerdown', () => { down = true; }, true); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  root.addEventListener('click', e => {
    const a = e.target.closest('[data-a]'), g = e.target.closest('[data-go]');
    if (a && root.contains(a) && !a.disabled) { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a); return; } }
    if (g && root.contains(g)) { e.preventDefault(); if (root.classList.contains('narrow')) { ui.nav = false; ui.dock = false; } V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (t.dataset.u) { ui[t.dataset.u] = t.value; render(); } });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.c) { const f = CHG[t.dataset.c]; if (f) f(V, t.dataset.x, t); } });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.gq) { ui.gq = ''; render(); } else if (ui.modal) { ui.modal = null; render(); } else if (ui.pick) { ui.pick = null; render(); } else if (L.hand) V.act('hand.drop', {}); else if (root.classList.contains('narrow') && (ui.nav || ui.dock)) { ui.nav = false; ui.dock = false; render(); } }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.tagName !== 'BUTTON') { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  let ro = null; try { ro = new ResizeObserver(() => { const w = root.clientWidth; const z = x => (x < 560 ? 0 : x < 860 ? 1 : x < 960 ? 2 : x < 1060 ? 3 : 4); if (w && z(w) !== z(lw)) render(); }); ro.observe(root); } catch (e) { /* navigateur sans ResizeObserver */ }
  render(); emit();
  return { destroy() { if (ro) ro.disconnect(); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }, go(r) { if (r) { L.ui.route = String(r).replace(/^.*#\/?/, '') || 'home'; render(); } } };
};

// ===================================================================== pièces : volet de droite et page complète
function docHTML(V, id) {
  const L = V.L, d = ECL.DOCS[id];
  return `<article class="ecl-doc"><header><div><small>${esc(d.kind)} · ${DT.fr(d.d)}</small><h3>${esc(d.t)}</h3><p>${esc(d.from)}</p></div></header>
    <div class="ecl-lines">${d.lines.map((t, i) => line(V, `D:${id}:${i + 1}`, esc(t))).join('')}</div></article>`;
}
function dockHTML(V) {
  const L = V.L, ds = ECL.sc(L).docs; const cur = ds.includes(V.ui.doc) ? V.ui.doc : ds[0];
  return `<header class="ecl-dock-h"><b>Pièces</b><button type="button" class="ecl-ib" data-a="dock" aria-label="Fermer les pièces">${ic('x')}</button></header>
    <div class="ecl-dock-b"><div class="ecl-dtabs" role="tablist">${ds.map(id => `<button type="button" role="tab" aria-selected="${id === cur}" class="${id === cur ? 'on' : ''}" data-a="doc" data-x="${id}">${ic('doc', 'xs')}<span>${esc(ECL.DOCS[id].t)}</span></button>`).join('')}</div>${docHTML(V, cur)}<p class="ecl-tipline">Prends une ligne, puis pose-la sur la décision qu'elle prouve. Échap la repose.</p></div>`;
}
const PAGES = {};
PAGES.pieces = V => head('Pièces du dossier', 'Prends une ligne ici : elle reste en main quand tu changes de page.') + `<div class="ecl-docs">${ECL.sc(V.L).docs.map(id => docHTML(V, id)).join('')}</div>`;

// ===================================================================== accueil du dossier
const WHO = [['kh', 'Autorise les changements urgents. Fixe le cadre de livraison et les moyens.'], ['mc', 'Porte les exigences de sécurité et la règle de traitement des défauts. Ne livre rien.'], ['op', 'Classe les demandes de Strapontin. Répond des risques du produit.'], ['ml', 'Écrit le code et guide l\'équipe. Ne peut pas approuver son propre travail.'], ['ql', 'Installe les versions en production.'], ['cd', 'Fixe les budgets d\'achat. Signe les contrats avec Gérard.']];
PAGES.home = V => {
  const L = V.L, s = ECL.sc(L), p = ECL.progress(L), first = p.find(x => !x.ok);
  return head(esc(s.t), 'Écluse suit une version de la première demande jusqu\'à la production, et dit ce que chaque porte a vraiment arrêté.', first ? btn('Continuer', '', { go: first.go, pri: true, i: 'right' }) : '')
  + `<div class="ecl-two">${card('Où en est le dossier', `<ul class="ecl-prog">${p.map(x => `<li class="${x.ok ? 'ok' : ''}"><button type="button" data-go="${x.go}">${ic(x.ok ? 'ok' : 'info')}<span>${esc(x.t)}</span><b>${Math.min(x.n, x.tot)} / ${x.tot}</b></button><i style="--p:${Math.round(100 * Math.min(1, x.n / (x.tot || 1)))}%"></i></li>`).join('')}</ul><p class="ecl-note">Cette liste compte ce qui est rempli. Elle ne dit pas si c'est juste.</p>`)}
    ${card('Comment travailler ici', `<ol class="ecl-how"><li>${ic('folder')}<div><b>Lis les pièces</b><span>Contrats, journaux, règles : elles sont dans le volet Pièces.</span></div></li><li>${ic('hand')}<div><b>Prends une ligne</b><span>Elle reste « en main », même si tu changes de page.</span></div></li><li>${ic('pin')}<div><b>Pose-la sur la décision</b><span>Un cadre en pointillé attend une preuve.</span></div></li><li>${ic('again')}<div><b>Rejoue</b><span>Envoie la version, le mois ou les trois ans. Corrige, puis recommence.</span></div></li></ol>`)}</div>`
  + card('Le chemin d\'une version', canal(V, { quiet: true }), { cls: 'flat' })
  + card('Qui fait quoi autour de Strapontin', `<ul class="ecl-who">${WHO.map(([id, t]) => `<li><b>${esc(ECL.who(id))}</b><small>${esc(ECL.role(id))}</small><span>${esc(t)}</span></li>`).join('')}</ul>`);
};

// ===================================================================== écrans de Strapontin : ce que voit un abonné, ou un curieux
const phone = (body, o = {}) => `<figure class="ecl-ph1"><div class="ecl-scr">${o.url ? `<code>${o.url}</code>` : ''}${body}</div>${o.cap ? `<figcaption>${o.cap}</figcaption>` : ''}</figure>`;
const seat = (n, who, o = '') => `<div class="ecl-seat ${o}"><small>Tribune Est</small><b>Rang ${n}</b><span>${who}</span></div>`;
const barcode = '<svg viewBox="0 0 120 34" aria-hidden="true">' + [3, 8, 11, 17, 24, 27, 33, 40, 44, 51, 55, 62, 68, 71, 78, 84, 90, 93, 100, 106, 112].map((x, i) => `<rect x="${x}" y="2" width="${i % 3 ? 2 : 4}" height="30"/>`).join('') + '</svg>';
/* Un écran par défaut de la version 1.0 : le symptôme, jamais l'explication. */
const SYM = {
  ido: () => phone(`<h4>Ma place</h4>${seat('F, siège 15', 'M. Garcin, 06 12 ·· ·· 40', 'al')}<p>Bonjour Elsa</p>`, { url: 'strapontin/ma-place/<mark>15</mark>', cap: 'Elsa a le siège 14. Elle a changé un chiffre dans l\'adresse.' }),
  prx: () => phone(`<h4>Reprendre une place</h4>${seat('B, siège 3', 'Prix du club : 18 €')}<div class="ecl-btm"><b>Total : 0 €</b><em>Confirmé</em></div>`, { cap: 'La demande envoyée disait « prix : 0 ». Le serveur a répondu « confirmé ».' }),
  err: () => phone('<h4>Oups</h4><pre>ERREUR 500\nSELECT * FROM echanges\nWHERE place = 14 …\nemma.f··@… , theo.l··@…</pre>', { cap: 'La page s\'affiche quand deux personnes cliquent en même temps.' }),
  lib: () => phone('<h4>Composants en place</h4><dl><dt>serveur web</dt><dd>à jour le 4 janvier</dd><dt>images</dt><dd><mark>3.9.0</mark></dd><dt>courriels</dt><dd>7.1.4</dd></dl>', { cap: 'Relevé de Sofiane, sur la machine de production.' }),
  adm: () => phone('<h4>Administration</h4><p>Compte</p><div class="ecl-inp"></div><p>Mot de passe</p><div class="ecl-inp"></div>', { url: 'admin.strapontin', cap: 'Ouverte depuis le téléphone de Hugo, dans le métro.' }),
  web: () => phone('<h4>État des correctifs</h4><dl><dt>Publié</dt><dd>6 janvier</dd><dt>Installé</dt><dd><mark>non</mark></dd><dt>Aujourd\'hui</dt><dd>15 janvier</dd></dl>', { cap: 'Neuf jours. Personne n\'a reçu l\'avis.' }),
};
/* L'application, telle que la fin d'après-midi l'a laissée. */
const live = L => {
  const did = a => L.cri.log.some(e => e.a === a), off = did('cut') && !did('rou');
  if (did('all')) return phone('<h4>Strapontin</h4><p class="al">Service indisponible</p><p>Votre code d\'entrée ne peut pas être affiché.</p>', { cap: 'Ce que voient 2 300 abonnés.' });
  return phone(`${did('ban') && did('dep') ? '<div class="ecl-bnr">Notre partenaire vous offre −10 %</div>' : ''}<h4>Ce soir, 20 h 45</h4>${seat('F, siège 14', 'Elsa Nguyen')}<div class="ecl-code ${did('ban') && did('dep') ? 'al' : ''}">${barcode}</div><div class="ecl-btm ${off ? 'off' : ''}"><b>Proposer ma place</b><em>${off ? 'De retour bientôt' : did('dep') ? 'Ouvert, corrigé' : 'Ouvert'}</em></div>`, { cap: 'L\'application, en ce moment.' });
};

// ===================================================================== preuves posées et aide de page
const KEYT = L => { const R = ECL.reg(L), s = ECL.sc(L); return key => { const [k, a] = key.split('|'); return { org: () => ['origine', ECL.DEF[a].t], sl: () => [s.pages[0], s.sl[a][0]], sam: () => ['maturite', ECL.SAM[a].t], ren: () => ['marches', 'Renoncement : ' + ECL.SAM[a].t], cri: () => ['crise', ECL.CRI.sl[a][0]], reg: () => ['registres', a], hyp: () => ['constats', R.hyp[a][0]], wal: () => ['mur', ECL.WALL[a].t], cand: () => ['achat', ECL.CAND[a].t], shr: () => ['partage', ECL.SHR[a][0]], rep: () => ['rapport', ECL.REP.st[a][0]] }[k](); }; };
PAGES.preuves = V => { const L = V.L, ks = Object.keys(L.pf).filter(k => ECL.ref(L, L.pf[k])), f = KEYT(L);
  return head('Preuves posées', 'Tout ce que tu as relié, au même endroit. C\'est ce que lirait une personne qui reprend ton dossier dans un an.')
  + card('', ks.length ? `<ul class="ecl-prv">${ks.map(k => { const [go, t] = f(k), r = ECL.ref(L, L.pf[k]); return `<li><button type="button" data-go="${go}"><small>${esc(TITLES[go])}</small><b>${esc(t)}</b></button><p>${ic('pin', 'xs')}<span>${esc(r.t)}<small>${esc(r.from)}</small></span></p></li>`; }).join('')}</ul>` : '<p class="ecl-dimt">Aucune preuve posée. Prends une ligne dans une pièce, puis pose-la dans un cadre en pointillé.</p>'); };
const HELP = {
  origine: ['Un défaut naît quand quelqu\'un décide, écrit ou installe quelque chose de faux, ou oublie de le faire.', 'On le découvre souvent bien plus loin. La ligne à poser est celle de sa naissance, pas celle de sa découverte.', 'Un contrôle placé dans la phase de naissance coûte le moins cher à écouter.'],
  canal: ['Chaque contrôle agit dans une seule phase, et ne voit que certaines familles de défauts.', 'Une porte décide quoi faire d\'une alerte : la signaler, retenir ce qui est critique, ou tout retenir.', 'Un défaut arrêté dans sa phase de naissance demande une demi-journée. Le coût double à chaque phase franchie : valeur d\'exercice, pour rendre l\'effet visible.'],
  maturite: ['Chaque vérification prend du temps et rend un résultat que tu peux prendre en main.', 'Demande-toi qui a choisi l\'échantillon, et si le résultat montre ce qui se fait ou ce qui se dit.', 'La grille d\'Aurora est dans les pièces.'],
  marches: ['Une marche fait monter une pratique d\'un niveau. Deux marches la même année ne tiennent pas dans ce modèle.', 'Le rejeu reprend les quatre incidents de l\'an passé avec ton plan.', 'Laisser une pratique de côté est permis, à condition de dire combien cela peut coûter.'],
  crise: ['Un geste dure le temps indiqué. Les événements arrivent à leur heure, quoi que tu fasses.', 'Certains gestes en supposent un autre : on ne relit pas un correctif qui n\'existe pas.', 'Tu peux reprendre à 16 h 10 autant de fois que nécessaire. Tes justifications restent.'],
  registres: ['L\'empreinte est la carte d\'identité d\'une version. Deux empreintes différentes, deux contenus différents.', 'Choisis une livraison, clique la fusion, clique la demande. Reclique pour défaire.', 'Le bouton « Prendre » d\'une ligne la met en main, comme une phrase de pièce.'],
  constats: ['« Établie » veut dire qu\'une trace le montre. « Écartée », qu\'une trace le contredit.', '« Impossible à dire » est une vraie conclusion. Elle a aussi sa preuve : ce qui empêche de trancher.'],
  rejeu: ['Une bonne règle arrête l\'écart et laisse passer la livraison régulière.', 'Une règle qui bloque aussi le travail normal sera contournée avant la fin du mois.'],
  mur: ['La note de l\'outil ne connaît ni ton réseau, ni tes abonnés.', 'Corriger supprime la cause. Atténuer réduit. Retirer supprime la fonction avec le défaut. Accepter laisse le risque, avec un nom et une date.', 'Un remède sans nouvel essai est une promesse.'],
  achat: ['Le coût complet compte la licence, l\'exploitation et tes propres journées.', 'Une exigence obligatoire non tenue suffit à écarter un candidat, même le moins cher.', 'Une ligne de contrat engage. Une plaquette raconte.'],
  contrat: ['Cherche les jours où le contrat servira : panne, fuite, rachat, départ.', 'Une somme d\'argent versée après coup ne rend ni les données ni le temps.'],
  partage: ['Déléguer un service ne délègue pas tout le travail.', 'Ce que l\'annexe ne donne pas à l\'éditeur te revient.'],
  equipe: ['Une équipe intégrée réunit les métiers qui font vivre le produit, avec un but commun.', 'Informer quelqu\'un et l\'asseoir à la table sont deux choses différentes.'],
  rapport: ['Une phrase ne vaut que par sa preuve. Tes essais comptent s\'ils sont à jour.', 'Dire ce qui reste ouvert rend une page plus solide, pas plus faible.'],
};
const helpBtn = r => (HELP[r] ? `<button type="button" class="ecl-hb" data-a="help" data-x="${r}">${ic('info', 'xs')}<span>Comment lire cette page</span></button>` : '');

// ===================================================================== le mois sur une ligne : livraisons et écarts
const monthOf = L => { const R = ECL.reg(L), ks = Object.keys(R.P), day = p => parseInt(R.P[p].when, 10), lo = Math.min(...ks.map(day)) - 1, hi = Math.max(...ks.map(day)) + 1, pc = p => (day(p) - lo) / (hi - lo) * 100, hour = p => parseInt((/, (\d+) h/.exec(R.P[p].when) || [])[1] || 0, 10);
  return `<div class="ecl-month"><div class="ecl-mot">${ks.map((p, i) => { const q = L.reg.q[p]; return `<button type="button" data-a="mep" data-x="${p}" class="${q ? (q === 'reg' ? 'ok' : 'ko') : ''}" style="left:${pc(p) + (ks.slice(0, i).some(x => day(x) === day(p)) ? 4 : 0)}%" title="${esc(p + ', ' + R.P[p].when)}" aria-label="${esc(p + ', ' + R.P[p].when)}">${p.slice(-2)}</button>`; }).join('')}</div><ul>${ks.map(p => `<li><b>${p}</b><span>${esc(R.P[p].when)}${hour(p) >= 17 ? ' <i>après 17 h</i>' : ''}</span></li>`).join('')}</ul></div>`; };

// ===================================================================== avenant : le texte que Claire signerait
const avenant = L => { const cl = L.buy.cl; return `<article class="ecl-sheet"><small>Aurora et Abonéa · projet d'avenant</small><h2>Ajouts au contrat de service</h2>${cl.length ? `<ol>${cl.map(k => `<li>${esc(ECL.CLA[k])}.</li>`).join('')}</ol>` : '<p class="ecl-dimt">Aucun ajout.</p>'}<p class="ecl-sg">Lu avec une juriste avant signature. Pour Aurora : Claire Dubois.</p></article>`; };

// ===================================================================== profil : déclaré contre constaté
const profile = L => `<div class="ecl-prof">${Object.entries(ECL.SAM).map(([p, S]) => { const ob = L.sam.lv[p], has = ob !== undefined && ob !== '', d = has ? ob - S.dec : 0; return `<div><span>${esc(S.t)}</span><i>${[1, 2, 3].map(n => `<u class="${has && ob >= n ? 'ob' : ''} ${S.dec >= n ? 'dc' : ''}"></u>`).join('')}</i><b>${!has ? 'à noter' : d === 0 ? 'comme déclaré' : d < 0 ? `${-d} de moins` : `${d} de plus`}</b></div>`; }).join('')}</div><p class="ecl-leg"><span><i class="dc"></i>Déclaré</span><span><i class="ob"></i>Constaté</span></p>`;

// ===================================================================== le canal : phases, contrôles, portes, défauts
/* o : { quiet, pick: phase active cliquable (action), on, lane, gates, marks: { phase: [html] } } */
function canal(V, o = {}) {
  const c = o.lane || [], g = o.gates;
  const gate = (k, t) => `<li class="ecl-gate ${g && g[k] ? 'r-' + g[k] : ''}" aria-label="Porte ${t}"><i aria-hidden="true"></i><span>${t}</span>${g ? `<b>${esc(g[k] ? { info: 'signale', crit: 'retient le critique', tout: 'retient tout' }[g[k]] : 'sans règle')}</b>` : ''}</li>`;
  return `<ol class="ecl-canal ${o.quiet ? 'quiet' : ''} ${o.edit ? 'edit' : ''}">${ECL.PH.map(([k, t, en, d], i) => {
    const here = c.filter(x => ECL.CTL[x].p === k), inner = `<span class="ecl-phn"><em>${i + 1}</em><b>${t}</b><small lang="en">${en}</small></span>`;
    return `<li class="ecl-reach ${o.on === k ? 'on' : ''} ${o.act ? 'can' : ''}">${o.act ? `<button type="button" class="ecl-phb" data-a="${o.act}" data-x="${k}" aria-pressed="${o.on === k}" aria-label="Phase ${i + 1}, ${t}">${inner}</button>` : inner}<div class="ecl-water">${o.quiet ? `<p>${d}</p>` : ''}${here.map(x => `<span class="ecl-post"><span>${esc(ECL.CTL[x].t)}</span>${o.edit ? `<button type="button" data-a="lanedel" data-x="${x}" aria-label="Retirer : ${esc(ECL.CTL[x].t)}">${ic('x', 'xs')}</button>` : ''}</span>`).join('')}${(o.marks && o.marks[k]) || ''}</div></li>${i === 3 ? gate('fus', 'Avant la fusion') : i === 5 ? gate('pro', 'Avant la production') : ''}`;
  }).join('')}</ol>`;
}
/* Trajet d'un défaut : de la phase où il naît à celle où il est arrêté. */
const trail = (id, i, extra = '') => { const d = ECL.DEF[id], b = ECL.PI[d.born], end = i < 0 ? 6 : i, ko = i < 0 || i === 6 && b < 6; return `<li class="${d.crit ? (ko ? 'tko' : 'tok') : 'tmin'}"><div class="ecl-trt"><b>${esc(d.t)}</b><small>${esc(ECL.TYPE[d.type])}${d.crit ? '' : ', mineur'}</small></div><div class="ecl-trb" role="img" aria-label="Né en ${ECL.PH[b][1]}, ${ko ? 'arrivé en production' : 'arrêté en ' + ECL.PH[end][1]}">${ECL.PH.map((p, j) => `<i class="${j >= b && j <= end ? 'tway' : ''} ${j === b ? 'tborn' : ''} ${j === end ? 'tend' : ''}" title="${p[1]}"></i>`).join('')}</div><p>${extra || (ko ? (d.crit ? 'Arrivé en production.' : 'Parti en production, noté.') : `Arrêté en phase ${ECL.PH[end][1]}.`)}</p></li>`; };
const legend = `<p class="ecl-leg"><span><i class="tborn"></i>Naissance</span><span><i class="tway"></i>Trajet</span><span><i class="tend"></i>Arrêt</span><small>De gauche à droite : ${ECL.PH.map(p => p[1].toLowerCase()).join(', ')}.</small></p>`;

// ===================================================================== mission 1 : origine des défauts
/* Les pièces dans l'ordre du temps : un défaut ne peut pas être né après la pièce qui le montre déjà. */
const calendar = L => `<ol class="ecl-cal">${ECL.sc(L).docs.slice().sort((a, b) => DT.n(ECL.DOCS[a].d) - DT.n(ECL.DOCS[b].d)).map(id => { const d = ECL.DOCS[id]; return `<li><time>${DT.fr(d.d)}</time><button type="button" data-a="gdoc" data-x="${id}">${esc(d.t)}</button><small>${esc(d.from)}</small></li>`; }).join('')}</ol>`;
PAGES.origine = V => {
  const L = V.L, ids = Object.keys(L.org.d), cur = ids.includes(V.ui.def) ? V.ui.def : ids[0], x = L.org.d[cur], fresh = L.org.run && L.org.run === ECL.orgSig(L), marks = {};
  ids.forEach((d, i) => { const b = L.org.d[d].born; if (b) marks[b] = (marks[b] || '') + `<span class="ecl-boat ${d === cur ? 'on' : ''}" title="${esc(ECL.DEF[d].t)}">${i + 1}</span>`; });
  const res = fresh ? ECL.orgRes(L) : null;
  return head('Remonter le courant', 'Six défauts trouvés en production. Choisis un défaut, puis clique la phase où il est né. Pose la ligne qui le montre.', btn('Rejouer la version 1.0', 'orgrun', { pri: true, i: 'play' }))
  + card('Le canal de la version 1.0', canal(V, { act: 'born', on: x.born, marks }), { cls: 'flat' })
  + `<div class="ecl-split"><div>${card('Défauts trouvés en production', `<ul class="ecl-pts">${ids.map((d, i) => `<li><button type="button" class="${d === cur ? 'on' : ''}" data-a="def" data-x="${d}"><em>${i + 1}</em><span>${esc(ECL.DEF[d].t)}</span>${L.org.d[d].born ? pill(ECL.PH[ECL.PI[L.org.d[d].born]][1]) : ''}</button></li>`).join('')}</ul>`)}
    ${card('Les pièces, dans l\'ordre du temps', calendar(L))}${card('La question de Gérard', slots(V, ECL.sc(L).sl, 'sl'))}</div>
    <div>${card(`Défaut ${ids.indexOf(cur) + 1}`, `<p class="ecl-big">${esc(ECL.DEF[cur].t)}</p><div class="ecl-sym">${SYM[cur]()}</div>${fld('Né dans la phase', sel('born', cur, ECL.PH.map(p => [p[0], p[1]]), x.born, 'À choisir, ou clique sur le canal', 'Phase de naissance'))}<div class="ecl-f"><span>Trace de son entrée</span>${slot(V, 'org|' + cur, 'Poser la ligne qui le montre')}</div>${fld('Contrôle qui l\'aurait arrêté dès sa naissance', sel('octl', cur, optsOf(ECL.CTL, 5, c => c.t), x.ctl, 'À choisir', 'Contrôle'), x.ctl ? esc(ECL.CTL[x.ctl].w0) : 'La description apparaît quand tu choisis.')}`)}</div></div>`
  + card('La version 1.0, avec tes contrôles', res ? `${legend}<ul class="ecl-trs">${res.map(r => trail(r.id, r.i, r.src ? 'Arrêté là où il naît.' : r.i < 0 ? 'Aucun contrôle ne le voit. Il part en production.' : r.i === 6 ? 'Trouvé en production.' : `Trouvé en phase ${ECL.PH[r.i][1]}, plus loin que sa source. À refaire : ${days(r.cost)}.`)).join('')}</ul>` : `<p class="ecl-dimt">${L.org.run ? 'Tu as changé un contrôle. Rejoue la version.' : 'Choisis des contrôles, puis rejoue la version.'}</p>`);
};
PAGES.exigence = V => { const L = V.L, q = L.rq, o = ECL.RQ;
  return head('Banc d\'exigence', 'Écris une phrase, puis regarde trois personnes s\'en servir. Une bonne exigence répond aux trois.')
  + card('L\'exigence', `<div class="ecl-row2">${Object.keys(o).map(k => fld(o[k].t, sel('rq', k, Object.entries(o[k].o), q[k], null, o[k].t))).join('')}</div><blockquote class="ecl-quote">${esc(o.qui.o[q.qui])} peut ${esc(o.quoi.o[q.quoi])}. Sinon : ${esc(o.sin.o[q.sin])}. Vérification : ${esc(o.preu.o[q.preu])}.</blockquote>`)
  + card('Trois lecteurs', `<ul class="ecl-runs wide">${ECL.rqRes(L).map(r => `<li><div>${ic(r.ok ? 'ok' : 'err', r.ok ? 'gok' : 'gko')}<span><b>${esc(r.t)}</b><small>${esc(r.w)}</small></span></div></li>`).join('')}</ul>`); };

// ===================================================================== missions 2 et 8 : équiper le canal
PAGES.canal = V => {
  const L = V.L, s = ECL.sc(L), c = L.lane.c, fresh = L.lane.run === ECL.laneSig(L), R = fresh ? ECL.laneRes(L) : null, d = ECL.laneDays(c), w = ECL.laneWait(c), pick = V.ui.pick, free = Object.keys(ECL.CTL).filter(x => !c.includes(x));
  const crit = R ? R.res.filter(x => x.crit) : [];
  return head('Le canal', 'Prends un contrôle, pose-le sur sa phase, règle les deux portes, puis envoie la version.', btn('Envoyer la version', 'lanerun', { pri: true, i: 'play' }))
  + card('', canal(V, { act: 'reach', on: pick ? ECL.CTL[pick].p === V.ui.miss ? '' : null : null, lane: c, gates: L.lane.gate, edit: true }) + (pick ? `<div class="ecl-pickb" role="status">${ic('hand')}<span><b>${esc(ECL.CTL[pick].t)}</b> en main. Clique la phase où il agit.</span>${btn('Reposer', 'pick', { x: '', cls: 'ghost' })}</div>` : ''), { cls: 'flat' })
  + `<div class="ecl-split"><div>${card('Contrôles disponibles', `<ul class="ecl-tray">${mix(free, 9).map(x => { const C = ECL.CTL[x]; return `<li><button type="button" class="${pick === x ? 'on' : ''}" data-a="pick" data-x="${x}" aria-pressed="${pick === x}"><b>${esc(C.t)}</b><span>${esc(C.w0)}</span><em>${C.d ? days(C.d) : 'Déjà payé'}${C.w ? `<i>${C.w} jours d'attente</i>` : ''}</em></button></li>`; }).join('')}</ul>`)}</div>
    <div>${card('Charge par version', meter(d, s.max, 'Travail de contrôle', 'j') + `<p class="ecl-note">Attente la plus longue : <b>${w ? days(w) : 'aucune'}</b></p>`)}
    ${card('Portes', `${fld('Avant la fusion (code, assemblage)', sel('gate', 'fus', optsOf(ECL.RULE, 6), L.lane.gate.fus, 'À choisir', 'Porte avant la fusion'))}${fld('Avant la production (vérification, livraison)', sel('gate', 'pro', optsOf(ECL.RULE, 2), L.lane.gate.pro, 'À choisir', 'Porte avant la production'))}`)}
    ${card('Dérogation', `${fld('Peut l\'accorder', sel('lby', 'by', people(mix(['ml', 'tg', 'ql', 'mc', 'kh', 'op'], 3)), L.lane.by, 'Personne', 'Qui accorde une dérogation'))}${fld('Durée la plus longue', sel('lby', 'max', optsOf(ECL.DMAX, 8), L.lane.max, 'À choisir', 'Durée de la dérogation'))}`)}</div></div>`
  + (s.sl ? card('Tes choix, reliés aux pièces', slots(V, s.sl, 'sl')) : '')
  + (L.lane.h.length > 1 ? card('Tes derniers essais', laneHist(L, s)) : '')
  + card('La descente de la version', R ? `<div class="ecl-kpis"><div class="${crit.every(x => x.ok) ? 'ok' : 'ko'}"><b>${crit.filter(x => x.ok).length} sur ${crit.length}</b><span>défauts critiques arrêtés avant la production</span></div><div class="${R.work <= s.work ? 'ok' : 'ko'}"><b>${days(R.work)}</b><span>de travail à refaire, pour ${days(s.work)} au plus</span></div></div>${legend}<ul class="ecl-trs">${R.res.map(r => trail(r.id, r.i, r.crit && r.ok ? `Arrêté en phase ${ECL.PH[r.i][1]}. À refaire : ${days(r.cost)}.` : r.crit && r.seen && r.i < 0 ? 'Vu, signalé, parti quand même : la porte ne retient rien.' : '')).join('')}</ul><h3>Le même jour</h3><ul class="ecl-runs wide">${[['Le texte d\'accueil d\'Elsa', R.txt], ['Vendredi, 18 h : une demande de dérogation', R.drg]].map(([t, [ok, x]]) => `<li><div>${ic(ok ? 'ok' : 'err', ok ? 'gok' : 'gko')}<span><b>${t}</b><small>${esc(x)}</small></span></div></li>`).join('')}</ul>` : `<p class="ecl-dimt">${L.lane.run ? 'Le canal a changé depuis le dernier essai. Envoie de nouveau la version.' : 'Rien n\'est encore passé. Envoie une version pour voir ce qui est arrêté.'}</p>`);
};
/* Six derniers essais : on voit d'un coup si l'on avance ou si l'on déplace le problème. */
const laneHist = (L, s) => `<div class="ecl-tw"><table class="ecl-t"><thead><tr><th>Essai</th><th>Critiques arrêtés</th><th>Contrôles</th><th>À refaire</th><th>Attente</th></tr></thead><tbody>${L.lane.h.slice().reverse().map(h => `<tr><td><b>${h.n}</b></td><td class="${h.ok === h.tot ? 'gok' : 'gko'}">${h.ok} sur ${h.tot}</td><td class="${h.d <= s.max ? '' : 'gko'}">${days(h.d)}</td><td class="${h.w <= s.work ? '' : 'gko'}">${days(h.w)}</td><td class="${h.a <= 2 ? '' : 'gko'}">${h.a ? days(h.a) : 'aucune'}</td></tr>`).join('')}</tbody></table></div>`;
const meter = (v, max, label, u) => `<div class="ecl-bud ${v > max ? 'over' : ''}" role="img" aria-label="${esc(label)} : ${num(v)} sur ${num(max)}"><div><span>${esc(label)}</span><b>${num(v)} ${u}</b><small>sur ${num(max)} ${u}</small></div><i><u style="width:${Math.min(100, v / max * 100)}%"></u></i></div>`;

// ===================================================================== banc des méthodes
PAGES.methodes = V => {
  const L = V.L, M = ECL.MET[L.met.m], ev = L.met.ev, W = 26, nx = (l, w) => l.find(x => x >= w);
  const chg = Math.min(M.chg, 26), rows = [['Livraisons', M.rel, 'r'], ['Regards sécurité', M.sec, 's']];
  const cell = (l, c) => `<div class="ecl-wk">${Array.from({ length: W }, (_, i) => `<i class="${l.includes(i + 1) ? c : ''}"></i>`).join('')}</div>`;
  const react = k => { const at = ECL.MEV[k][1], n = k === 'chg' ? M.chg : M.fix, end = at + n; return `<div class="ecl-wk">${Array.from({ length: W }, (_, i) => `<i class="${i + 1 === at ? 'x' : i + 1 > at && i + 1 <= Math.max(at + 1, Math.round(end)) ? 'd' : ''}"></i>`).join('')}</div>`; };
  const wk = n => (n < 1 ? 'un jour' : n === 1 ? 'une semaine' : `${n} semaines`);
  return head('Banc des méthodes', 'Le même projet, sur vingt-six semaines, mené de quatre façons. Durées d\'exercice, pour comparer des ordres de grandeur.')
  + `<div class="ecl-opts">${Object.entries(ECL.MET).map(([k, x]) => `<button type="button" class="ecl-opt ${L.met.m === k ? 'on' : ''}" data-a="met" data-x="${k}" aria-pressed="${L.met.m === k}"><b lang="en">${x.t}</b><span>${x.fr}</span></button>`).join('')}</div>`
  + card(`<span lang="en">${M.t}</span>`, `<p class="ecl-big">${M.w}</p><div class="ecl-wks">${rows.map(([t, l, c]) => `<div><b>${t}</b>${cell(l, c)}</div>`).join('')}${ev.map(k => `<div><b>${ECL.MEV[k][0]}</b>${react(k)}</div>`).join('')}<div class="ecl-wkl"><b></b><span><small>Semaine 1</small><small>13</small><small>26</small></span></div></div><dl class="ecl-dl"><dt>Première version utile</dt><dd>semaine ${M.first}</dd>${ev.includes('chg') ? `<dt>Prendre en compte le nouveau besoin</dt><dd>${wk(M.chg)}</dd>` : ''}${ev.includes('fix') ? `<dt>Corriger la faille en production</dt><dd>${M.first > ECL.MEV.fix[1] ? 'rien n\'est encore en production : elle est corrigée avant la sortie' : wk(M.fix)}</dd>` : ''}</dl>`)
  + card('Pendant ce temps', `<div class="ecl-chks">${Object.entries(ECL.MEV).map(([k, [t]]) => `<label class="ecl-chk"><input type="checkbox" data-c="mev" data-x="${k}" ${ev.includes(k) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`);
};

PAGES.train = V => { const L = V.L, R = ECL.trnRes(L), bad = R.map(r => r[0]);
  return head('Planifier à trois équipes', 'Douze semaines à venir, découpées en cinq itérations. Déplace chaque travail pour que personne n\'attende, et que la sécurité arrive avant le code.')
  + card('Le mur de la planification', `<div class="ecl-trn"><div class="ecl-trh"><b></b>${[1, 2, 3, 4, 5].map(i => `<small>Itération ${i}</small>`).join('')}</div>${Object.entries(ECL.TRN).map(([k, x]) => `<div class="ecl-trr"><b>${x.eq}</b><div style="--at:${L.trn[k]}"><article class="${bad.includes(k) ? 'ko' : 'ok'}"><button type="button" data-a="trn" data-x="${k}|-1" ${L.trn[k] === 1 ? 'disabled' : ''} aria-label="Avancer : ${esc(x.t)}">${ic('right', 'xs')}</button><span>${esc(x.t)}<small>Itération ${L.trn[k]}</small></span><button type="button" data-a="trn" data-x="${k}|1" ${L.trn[k] === 5 ? 'disabled' : ''} aria-label="Reculer : ${esc(x.t)}">${ic('right', 'xs')}</button></article></div></div>`).join('')}</div>`)
  + card('Ce que voient les équipes', R.length ? `<ul class="ecl-runs">${R.map(([, t]) => `<li><div>${ic('err', 'gko')}<span>${esc(t)}</span></div></li>`).join('')}</ul>` : `<p class="ecl-verd ok">${ic('ok')}<span>Chaque équipe reçoit ce qu'elle attend, et le modèle de menaces précède le premier service partagé. C'est tout l'intérêt de planifier ensemble.</span></p>`); };
PAGES.ssdf = V => { const L = V.L, k = L.ssd;
  return head('Carte du SSDF', 'Programme 2027. Le Secure Software Development Framework du NIST ne prescrit pas une méthode : il liste ce qu\'une bonne méthode doit contenir.')
  + `<div class="ecl-map four">${Object.entries(ECL.SSD).map(([g, [en, fr, ps]]) => `<section class="${k === g ? 'on' : ''}"><button type="button" data-a="ssd" data-x="${g}" aria-expanded="${k === g}"><b>${g} · <span lang="en">${en}</span></b><small>${esc(fr)}</small></button><ul>${ps.map(([p, d]) => `<li><b>${esc(p)}</b>${k === g ? `<span>Chez nous : ${esc(d)}</span>` : ''}</li>`).join('')}</ul></section>`).join('')}</div><p class="ecl-note">Résumé du SP 800-218, version 1.1, avec nos mots. Le document complet compte davantage de pratiques et de tâches.</p>`; };

// ===================================================================== mission 3 : maturité
/* Ce qu'un échantillon montre, point par point : plein = tenu, vide = non tenu. Rien pour une simple déclaration. */
const SAMPLE = { edu2: [4, 9, 'personnes formées'], exg2: [8, 8, 'demandes avec une exigence'], asm2: [12, 12, 'assemblages vérifiés'], dfa2: [13, 20, 'défauts avec un responsable et une date'], tst2: [0, 1, 'essai de sécurité sur Strapontin'], env2: [3, 5, 'serveurs à jour'], exg3: [3, 3, 'demandes, choisies par l\'équipe'] };
const dots = k => { const x = SAMPLE[k]; if (!x) return ''; return `<div class="ecl-dots" role="img" aria-label="${x[0]} sur ${x[1]} ${esc(x[2])}"><span>${Array.from({ length: x[1] }, (_, i) => `<i class="${i < x[0] ? 'on' : ''}"></i>`).join('')}</span><small>${x[0]} sur ${x[1]} ${esc(x[2])}</small></div>`; };
PAGES.maturite = V => {
  const L = V.L, ks = Object.keys(ECL.SAM), cur = ks.includes(V.ui.sam) ? V.ui.sam : ks[0], S = ECL.SAM[cur], t = ECL.samTime(L), lv = L.sam.lv[cur];
  return head('Audit de maturité', 'Quatre heures pour vérifier six pratiques. Une déclaration n\'est pas un fait.', L.sam.runs.length ? btn('Recommencer l\'audit', 'samreset', { cls: 'ghost', i: 'undo' }) : '')
  + `<div class="ecl-split"><div>${card(`${esc(S.t)} <i class="ecl-en" lang="en">${S.en}</i>`, `<p class="ecl-dimt">Fonction <span lang="en">${S.f}</span>. L'équipe se donne le niveau ${S.dec}.</p><ul class="ecl-cks">${mix(Object.keys(S.ck), 4).map(k => { const c = S.ck[k], done = L.sam.runs.includes(k); return `<li><div class="ecl-ckh"><div><b>${esc(c.t)}</b><small>${c.min} min</small></div>${done ? pill('Fait', 'ok') : btn('Vérifier', 'ck', { x: k, i: 'eye' })}</div>${done ? dots(k) + line(V, 'K:' + k, esc(c.r)) : ''}</li>`; }).join('')}</ul>`)}
    ${card('Ta note', `<div class="ecl-row2">${fld('Niveau constaté', sel('slv', cur, [[0, 'Niveau 0'], [1, 'Niveau 1'], [2, 'Niveau 2'], [3, 'Niveau 3']], lv, 'À noter', 'Niveau constaté'))}<div class="ecl-f"><span>Fait observé</span>${slot(V, 'sam|' + cur, 'Poser un résultat')}</div></div>`)}</div>
    <div>${card('Temps d\'audit', meter(t, 240, 'Minutes passées', 'min'))}${card('Six pratiques', `<ul class="ecl-pts">${ks.map(p => `<li><button type="button" class="${p === cur ? 'on' : ''}" data-a="sam" data-x="${p}"><span>${esc(ECL.SAM[p].t)}</span>${stairs(ECL.SAM[p].dec, L.sam.lv[p])}</button></li>`).join('')}</ul><p class="ecl-leg"><span><i class="dc"></i>Déclaré</span><span><i class="ob"></i>Constaté</span></p>`)}</div></div>`
  + card('Déclaré, constaté', profile(L))
  + card('Et Aurora, dans son ensemble ?', `<div class="ecl-row2">${fld('Niveau de l\'organisation, selon le CMM', sel('cmm', '', optsOf(ECL.CMM, 7, x => x[1]), L.sam.cmm, 'À choisir', 'Niveau CMM de l\'organisation'))}<div class="ecl-f"><span>${ECL.sc(L).sl.cmm[0]}</span>${slot(V, 'sl|cmm', 'Poser une phrase')}</div></div>`);
};
const stairs = (dec, ob) => `<span class="ecl-st" role="img" aria-label="Déclaré ${dec}${ob === undefined || ob === '' ? '' : ', constaté ' + ob}">${[1, 2, 3].map(n => `<i class="${dec >= n ? 'dc' : ''}" style="height:${5 + n * 4}px"></i>`).join('')}<em>${ob === undefined || ob === '' ? '?' : ob}</em></span>`;
PAGES.marches = V => {
  if (!ECL.samJudged(V.L)) return head('Marches de l\'année', 'On ne choisit pas une marche sans savoir où l\'on est.') + ban('info', 'Note d\'abord les six pratiques. Tu pourras corriger une note plus tard.' + btn('Ouvrir l\'audit', '', { go: 'maturite' }));
  const L = V.L, cost = ECL.samCost(L), fresh = L.sam.run && L.sam.run === ECL.samSig(L), R = fresh ? ECL.samRes(L) : null, tot = R ? R.reduce((s, r) => s + r.cost, 0) : 0, known = p => ECL.decided(L, 'sam|' + p), ren = ECL.renList(L);
  return head('Marches de l\'année', 'Choisis ce qui doit monter, et de combien. Puis rejoue les quatre incidents de l\'an passé.', btn('Rejouer l\'année', 'samplay', { pri: true, i: 'play' }))
  + `<div class="ecl-split"><div>${card('Ce que l\'on fait monter', `<ul class="ecl-ups">${Object.entries(ECL.SAM).map(([p, S]) => { const n = L.sam.up[p] || 0; return `<li><div><b>${esc(S.t)}</b><small>${known(p) ? `Tu as constaté le niveau ${L.sam.lv[p]}` : 'Pas encore notée dans l\'audit'}</small></div><div class="ecl-seg" role="group" aria-label="${esc(S.t)}">${[0, 1, 2].filter(k => S.lv + k <= 3).map(k => `<button type="button" class="${n === k ? 'on' : ''}" data-a="up" data-x="${p}|${k}" aria-pressed="${n === k}">${k ? `+${k}, ${ECL.upCost(p, k)} j` : 'Rien'}</button>`).join('')}</div></li>`; }).join('')}</ul>`)}</div>
    <div>${card('Travail disponible', meter(cost, 25, 'Jours engagés', 'j'))}${card('Ce que tu laisses de côté', ren.length ? `<p class="ecl-dimt">Dis ce que coûte chaque renoncement.</p><ul class="ecl-qs">${ren.map(p => `<li><span>${esc(ECL.SAM[p].t)}</span>${slot(V, 'ren|' + p, 'Chiffre qui le rend supportable')}</li>`).join('')}</ul>` : '<p class="ecl-dimt">Les quatre pratiques liées aux incidents montent toutes. Regarde la jauge.</p>')}</div></div>`
  + card('L\'année, rejouée', R ? `<ul class="ecl-yrs">${R.map(r => `<li class="${r.ok ? 'ok' : 'ko'}">${ic(r.ok ? 'ok' : 'err')}<div><b>${esc(cut(ECL.DOCS.INC.lines[r.i], 70))}</b><span>${esc(r.w)}</span><small>${r.ok ? 'Aucune perte' : eur(r.cost)}</small></div></li>`).join('')}</ul><p class="ecl-verd">Pertes de l'année : <b>${eur(tot)}</b></p>` : `<p class="ecl-dimt">${L.sam.run ? 'Le plan a changé. Rejoue l\'année.' : 'Pas encore rejouée.'}</p>`);
};
PAGES.carte = V => { const L = V.L, k = L.map, M = ECL.MAP;
  return head('Carte de SAMM', 'Cinq fonctions, trois pratiques chacune. Ouvre une fonction pour lire ses pratiques, dites avec nos mots.')
  + `<div class="ecl-map">${Object.entries(M).map(([f, [fr, ps]]) => `<section class="${k === f ? 'on' : ''}"><button type="button" data-a="map" data-x="${f}" aria-expanded="${k === f}"><b lang="en">${f}</b><small>${fr}</small></button><ul>${ps.map(([p, d]) => `<li><b lang="en">${p}</b>${k === f ? `<span>${esc(d)}</span>` : ''}</li>`).join('')}</ul></section>`).join('')}</div>`
  + `<p class="ecl-note">Structure publiée par l'OWASP (SAMM, version 2). Chaque pratique y a trois niveaux. La grille d'Aurora en reprend l'esprit en quatre phrases.</p>`; };

// ===================================================================== mission 4 : changement urgent
PAGES.crise = V => {
  const L = V.L, K = ECL.CRI, t = L.cri.t, did = a => L.cri.log.some(e => e.a === a), left = K.end - K.t0 - t, seen = ECL.criSeen(L);
  const feed = seen.map(([m, x]) => [m, 0, 'ev', x]).concat(L.cri.log.map((e, i) => [e.t, i + 1, K.ac[e.a].bad ? 'bad' : 'me', K.ac[e.a].t + '.' + (K.ac[e.a].bad ? ' ' + K.ac[e.a].bad : '')])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const st = [['Échange', did('all') || did('cut') && !did('rou') ? 'Fermé' : 'Ouvert', did('cut') || did('all')], ["Code d'entrée", did('all') ? 'Indisponible' : 'En service', !did('all')], ['Version en place', did('dep') ? 'Correctif livré' : did('liv') ? 'Inconnue' : '1.2', !did('liv')], ['Dossier', did('aut') ? 'Autorisé' : did('dos') ? 'Ouvert' : 'Absent', did('dos')]];
  return head('Changement urgent', 'Vendredi 9 avril, jour de match. Chaque geste prend du temps, et la suite n\'attend pas.', btn('Reprendre à 16 h 10', 'crireset', { i: 'undo', cls: 'ghost' }))
  + `<div class="ecl-clock"><div><small>Il est</small><b>${hm(K.t0, t)}</b></div>${did('rou') ? `<div><small>Échange rouvert à</small><b>${hm(K.t0, ECL.criAt(L, 'rou'))}</b></div>` : `<div><small>Avant 18 h 15</small><b class="${left >= 0 ? '' : 'al'}">${left >= 0 ? left + ' min' : -left + ' min de trop'}</b></div>`}${st.map(([a, b, ok]) => `<div><small>${a}</small><b class="${ok ? '' : 'al'}">${b}</b></div>`).join('')}</div>`
  + `<div class="ecl-split"><div>${card('Ce que tu peux faire', `<ul class="ecl-dec">${mix(Object.keys(K.ac), 11).filter(a => !did(a)).map(a => `<li><button type="button" data-a="cri" data-x="${a}"><span>${esc(K.ac[a].t)}</span><b>${K.ac[a].min} min</b></button></li>`).join('')}</ul>`)}</div><div>${card('', live(L), { cls: 'flat' })}${card('Fil des événements', `<ol class="ecl-log">${feed.map(([m, , c, x]) => `<li class="${c}"><time>${hm(K.t0, m)}</time><p>${esc(x)}</p></li>`).join('')}</ol>`)}</div></div>`
  + (L.cri.log.length > 1 ? card('Ta fin de journée, vue d\'un coup', criLine(L, K)) + card('Relevé pour le comité de mardi', coldReview(L)) : '')
  + card('Quatre choix à justifier', slots(V, K.sl, 'cri'));
};
const criLine = (L, K) => { const T = Math.max(130, L.cri.t + 4), pc = m => m / T * 100, lim = K.end - K.t0; return `<div class="ecl-day"><div class="ecl-dayb">${L.cri.log.map((e, i) => { const m = K.ac[e.a].min; return `<i class="${K.ac[e.a].bad ? 'bad' : ''}" style="left:${pc(e.t - m)}%;width:${pc(m)}%" title="${esc(K.ac[e.a].t)}">${m >= 8 ? i + 1 : ''}</i>`; }).join('')}<u style="left:${pc(lim)}%"></u></div><ol>${L.cri.log.map((e, i) => `<li><b>${i + 1}</b>${hm(K.t0, e.t)} · ${esc(K.ac[e.a].t)}</li>`).join('')}</ol><p class="ecl-note">Le trait vertical marque 18 h 15.</p></div>`; };
/* Relevé à froid : des durées, sans jugement. Le comité de mardi les lira. */
const coldReview = L => { const at = a => ECL.criAt(L, a), K = ECL.CRI, gap = (a, b) => (at(a) < Infinity && at(b) < Infinity ? `${at(b) - at(a)} min` : '—'), when = a => (at(a) < Infinity ? hm(K.t0, at(a)) : '—'), who = [['Échange coupé', when('cut')], ['Accord obtenu', when('aut')], ['Correctif écrit', when('fix')], ['Relu', when('rel')], ['Livré', when('dep')], ['Échange rouvert', when('rou')], ['Durée de fermeture', gap('cut', 'rou')], ['Du correctif à la livraison', gap('fix', 'dep')], ['Reporté dans la branche principale', when('mer')]]; return `<dl class="ecl-kvs">${who.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p class="ecl-note">Le comité de mardi partira de ces heures. Un tiret est une question qu'il posera.</p>`; };
PAGES.parcours = V => { const L = V.L, CH = ECL.CHG;
  return head('Trois chemins', 'Cinq changements, trois procédures. Choisis un chemin pour chacun et regarde la suite.')
  + `<div class="ecl-opts">${Object.values(ECL.CHT).map(([t, d]) => `<div class="ecl-opt stat"><b>${t}</b><span>${d}</span></div>`).join('')}</div>`
  + card('Demandes de la semaine', `<ul class="ecl-chgs">${Object.entries(CH).map(([k, c]) => { const v = L.chg[k], ok = v === c.k; return `<li><b>${esc(c.t)}</b><div class="ecl-seg" role="group" aria-label="${esc(c.t)}">${Object.entries(ECL.CHT).map(([h, x]) => `<button type="button" class="${v === h ? 'on' : ''}" data-a="chg" data-x="${k}|${h}" aria-pressed="${v === h}">${x[0]}</button>`).join('')}</div>${v ? `<p class="ecl-verd ${ok ? 'ok' : 'ko'}">${ic(ok ? 'ok' : 'err')}<span>${esc(c.w[v])}</span></p>` : ''}</li>`; }).join('')}</ul>`); };

PAGES.impact = V => { const L = V.L, I = ECL.imRes(L), C = ECL.IMC;
  const st = k => (L.imp.t.includes(k) ? 'on' : '');
  return head('Banc d\'impact', 'Avant de livrer un changement, on cherche ce qu\'il touche. Choisis les éléments à essayer, puis lis ce que les abonnés auraient trouvé à ta place.')
  + `<div class="ecl-opts">${Object.entries(C).map(([k, x]) => `<button type="button" class="ecl-opt ${L.imp.c === k ? 'on' : ''}" data-a="impc" data-x="${k}" aria-pressed="${L.imp.c === k}"><b>${esc(x.t)}</b></button>`).join('')}</div>`
  + `<div class="ecl-split"><div>${card('Ce que tu essaies avant de livrer', `<ul class="ecl-ppl">${Object.entries(ECL.IMN).map(([k, [t, d]]) => `<li><button type="button" class="${st(k)}" data-a="impt" data-x="${k}" aria-pressed="${L.imp.t.includes(k)}"><b>${esc(t)}</b><small>${esc(d)}</small></button></li>`).join('')}</ul><p class="ecl-note">Strapontin et la billetterie partagent la base des places. Les courriels et l'entrée partagent le code.</p>`)}</div>
    <div>${card('Trouvé en recette', I.good.length ? `<ul class="ecl-runs">${I.good.map(([k, t]) => `<li><div>${ic('ok', 'gok')}<span><b>${esc(ECL.IMN[k][0])}</b><small>${esc(t)}</small></span></div></li>`).join('')}</ul>` : '<p class="ecl-dimt">Rien. Soit tout va bien, soit tu n\'as pas regardé au bon endroit.</p>')}${card('Trouvé par les abonnés', I.bad.length ? (L.imp.t.length ? `<ul class="ecl-runs">${I.bad.map(([, t]) => `<li><div>${ic('err', 'gko')}<span><small>${esc(t)}</small></span></div></li>`).join('')}</ul>` : '<p class="ecl-dimt">Choisis au moins un essai.</p>') : `<p class="ecl-verd ok">${ic('ok')}<span>Rien ne leur est arrivé.${I.waste.length ? ` ${I.waste.length} essai${I.waste.length > 1 ? 's' : ''} n'avai${I.waste.length > 1 ? 'ent' : 't'} rien à voir avec ce changement.` : ''}</span></p>`)}</div></div>`; };

// ===================================================================== équipe intégrée
/* Une décision, une personne qui tranche. Les autres donnent un avis ou sont tenus au courant. */
const RULEQ = [['Ce qui entre dans la prochaine version', 'op', ['ar', 'en', 'ml'], ['kh']], ['Le niveau de sécurité à atteindre', 'mc', ['ml', 'ql', 'nb'], ['op', 'kh']], ['La façon d\'écrire le code', 'ml', ['tg', 'mc'], ['op']], ['L\'heure de la livraison', 'ql', ['op', 'ar'], ['en', 'kh']], ['L\'arrêt de l\'échange un soir de match', 'ar', ['ql', 'op'], ['gb', 'kh']]];
const decide = () => `<div class="ecl-tw"><table class="ecl-t"><thead><tr><th>Sujet</th><th>Tranche</th><th>Donne un avis</th><th>Est informé</th></tr></thead><tbody>${RULEQ.map(([t, a, c, i]) => `<tr><td>${esc(t)}</td><td><b>${esc(ECL.who(a))}</b></td><td>${esc(c.map(x => ECL.who(x).split(' ')[0]).join(', '))}</td><td>${esc(i.map(x => ECL.who(x).split(' ')[0]).join(', '))}</td></tr>`).join('')}</tbody></table></div><p class="ecl-note">Exemple convenu par l'équipe. Une seule personne tranche chaque sujet : c'est ce qui évite d'attendre.</p>`;
PAGES.equipe = V => {
  const L = V.L, m = L.ipt.m, R = ECL.iptRes(L), n = R.filter(r => r.ok).length, max = ECL.sc(L).imax;
  const seats = Array.from({ length: max }, (_, i) => { const a = (i / max) * 2 * Math.PI - Math.PI / 2, p = m[i]; return `<li style="--x:${(50 + 41 * Math.cos(a)).toFixed(1)}%;--y:${(50 + 38 * Math.sin(a)).toFixed(1)}%" class="${p ? 'on' : ''}">${p ? esc(ECL.who(p).split(' ')[0]) : 'Libre'}</li>`; }).join('');
  return head('Autour de la table', `Six chaises. Réunis les personnes qui peuvent répondre tout de suite, sans « je demanderai à mon chef ».`)
  + `<div class="ecl-split"><div>${card('Qui vient ?', `<ul class="ecl-ppl">${ECL.IPP.map(p => `<li><button type="button" class="${m.includes(p) ? 'on' : ''}" data-a="ipt" data-x="${p}" aria-pressed="${m.includes(p)}"><b>${esc(ECL.who(p))}</b><small>${esc(ECL.role(p))}</small></button></li>`).join('')}</ul>`)}</div>
    <div>${card('La table', `<div class="ecl-table"><span>Strapontin</span><ul>${seats}</ul></div>`)}${card(`Questions qui trouvent une réponse : ${n} sur 6`, `<ul class="ecl-runs">${R.map(r => `<li><div>${ic(r.ok ? 'ok' : 'info', r.ok ? 'gok' : '')}<span><b>${esc(r.t)}</b><small>${r.ok ? esc(r.who.map(ECL.who).join(', ')) : r.away.length ? `${esc(r.away.map(ECL.who).join(', '))} : relis les disponibilités.` : 'La réunion attend quelqu\'un qui n\'est pas là.'}</small></span></div></li>`).join('')}</ul>`)}</div></div>`
  + card('Qui tranche quoi', decide());
};

// ===================================================================== missions 5 et 8 : registres
PAGES.registres = V => {
  const L = V.L, R = ECL.reg(L), ks = Object.keys(R.P), cur = ks.includes(V.ui.mep) ? V.ui.mep : ks[0], x = L.reg.ln[cur], col = id => ks.findIndex(p => L.reg.ln[p].m === id || L.reg.ln[p].tk === id);
  const tag = id => { const l = ks.filter(p => L.reg.ln[p].m === id || L.reg.ln[p].tk === id); return l.length ? l.map(p => `<em class="ecl-th">${p.slice(-2)}</em>`).join('') : ''; };
  const take = ref => { const on = L.hand === ref; return `<button type="button" class="ecl-tkb ${on ? 'on' : ''}" data-a="take" data-x="${ref}" aria-pressed="${on}" aria-label="Prendre cette ligne comme preuve">${ic(on ? 'hand' : 'pin', 'xs')}<span>${on ? 'En main' : 'Prendre'}</span></button>`; };
  const row = (kind, id, on, body, act) => `<li class="${on ? 'on' : ''}"><button type="button" class="ecl-rw" data-a="${act}" data-x="${id}" aria-pressed="${on}"><b>${id}</b>${body}${kind !== 'P' ? `<span class="ecl-ths">${tag(id)}</span>` : ''}</button>${take(kind + ':' + id)}</li>`;
  const none = (f, t) => `<li class="${x[f] === '-' ? 'on' : ''}"><button type="button" class="ecl-rw" data-a="${f === 'm' ? 'lkm' : 'lkt'}" data-x="-" aria-pressed="${x[f] === '-'}"><b>${t}</b><small>Rien ne correspond à cette livraison.</small></button></li>`;
  return head('Trois registres', 'Choisis une livraison. Trouve la fusion qui porte la même empreinte, puis la demande qu\'elle sert. Tire le fil jusqu\'au bout.')
  + `<div class="ecl-regs">${card('Livraisons', `<ul>${ks.map(p => row('P', p, p === cur, `<small>${esc(R.P[p].when)}</small><small>Empreinte <code>${R.P[p].h}</code></small>`, 'mep')).join('')}</ul>`)}${card('Dépôt : fusions', `<ul>${Object.entries(R.F).map(([h, f]) => row('F', h, x.m === h, `<small>${esc(f.t)}</small><small>Écrit par ${f.au}, approuvé par ${f.by}</small><small>Fichiers : ${esc(f.files)}</small>`, 'lkm')).join('')}${none('m', 'Aucune fusion')}</ul>`, { right: pill('pour ' + cur) })}${card('Demandes', `<ul>${Object.entries(R.T).map(([h, f]) => row('T', h, x.tk === h, `<small>${esc(f.t)}</small><small>Demandé par ${f.ask}, accord de ${f.by}</small><small>${esc(f.when)}${f.o ? '. ' + esc(f.o) : ''}</small>`, 'lkt')).join('')}${none('tk', 'Aucune demande')}</ul>`, { right: pill('pour ' + cur) })}</div>`
  + card(`Constat sur ${cur}`, `<p class="ecl-fil"><b>${cur}</b>${ic('right')}<b>${x.m === '-' ? 'aucune fusion' : x.m || '?'}</b>${ic('right')}<b>${x.tk === '-' ? 'aucune demande' : x.tk || '?'}</b></p><div class="ecl-row2">${fld('Cette livraison est', sel('rq2', cur, optsOf(ECL.QUA, 9), L.reg.q[cur], 'À dire', 'Constat'))}<div class="ecl-f"><span>Ligne qui le montre</span>${slot(V, 'reg|' + cur, 'Poser une ligne de registre ou de journal')}</div></div>`)
  + card('Le mois', monthOf(L))
  + card('Vue d\'ensemble', `<div class="ecl-tw"><table class="ecl-t"><thead><tr><th>Livraison</th><th>Fusion</th><th>Demande</th><th>Constat</th><th>Preuve</th></tr></thead><tbody>${ks.map(p => { const y = L.reg.ln[p]; return `<tr><td><b>${p}</b></td><td>${y.m === '-' ? 'aucune' : y.m || '—'}</td><td>${y.tk === '-' ? 'aucune' : y.tk || '—'}</td><td>${esc(ECL.QUA[L.reg.q[p]] || '—')}</td><td>${L.pf['reg|' + p] ? 'posée' : '—'}</td></tr>`; }).join('')}</tbody></table></div>`);
};
PAGES.constats = V => { const L = V.L, H = ECL.reg(L).hyp;
  return head('Que peut-on affirmer ?', 'Un fait établi, une rumeur, une question sans réponse : trois choses différentes. Juge chaque phrase et pose ce qui le montre.')
  + `<div class="ecl-hyps">${Object.entries(H).map(([k, [t]]) => card('', `<p class="ecl-big">${esc(t)}</p>${fld('Conclusion', sel('hv', k, Object.entries(ECL.HV), L.reg.hv[k], 'À juger', 'Conclusion'))}<div class="ecl-f"><span>Fait qui le montre</span>${slot(V, 'hyp|' + k, 'Poser une ligne')}</div>`)).join('')}</div>`; };
PAGES.rejeu = V => {
  if (!ECL.regJudged(V.L)) return head('Règles de livraison', 'Une règle répond à une faiblesse constatée.') + ban('info', 'Dis d\'abord ce que vaut chaque livraison du mois. Tu pourras changer d\'avis plus tard.' + btn('Ouvrir les registres', '', { go: 'registres' }));
  const L = V.L, R = ECL.reg(L), fresh = L.reg.run && L.reg.run === ECL.regSig(L), r = fresh ? ECL.regRes(L) : null;
  return head('Règles de livraison', 'Une règle pour chaque faiblesse. Le mois est ensuite rejoué : les écarts doivent être arrêtés, et les livraisons régulières passer.', btn('Rejouer le mois', 'regrun', { pri: true, i: 'play' }))
  + card('Faiblesses et règles', `<ul class="ecl-fixs2">${R.flt.map(f => `<li><b>${esc(ECL.FLT[f])}</b>${sel('rfx', f, optsOf(ECL.FIXR, 13, x => x.t), L.reg.fx[f], 'Règle à choisir', ECL.FLT[f])}</li>`).join('')}</ul>`)
  + card('Le mois, rejoué', r ? `<ul class="ecl-yrs">${r.map(x => `<li class="${x.ok ? 'ok' : 'ko'}">${ic(x.ok ? 'ok' : 'err')}<div><b>${x.id}</b><span>${esc(x.w)}</span></div></li>`).join('')}</ul>` : `<p class="ecl-dimt">${L.reg.run ? 'Une règle a changé. Rejoue le mois.' : 'Choisis tes règles, puis rejoue le mois.'}</p>`);
};
PAGES.journalier = V => { const L = V.L, f = L.lgf, bad = f.includes('mdp');
  const val = { qui: 'q.lemaire', quoi: 'e6b0, 14 fichiers', qua: '2027-04-15 23:12:07', ou: 'PC-DEV-07', res: 'refusé', dem: 'CHG-90', mdp: '••••••••' };
  return head('Banc du journal', 'Choisis ce que le serveur de livraison écrit à chaque geste. Puis pose-lui les six questions de l\'enquête.')
  + card('Champs écrits', `<div class="ecl-lgf">${Object.entries(ECL.LGF).map(([k, [t, d]]) => `<label class="ecl-chk"><input type="checkbox" data-c="lgf" data-x="${k}" ${f.includes(k) ? 'checked' : ''}><span><b>${t}</b><small>${esc(d)}</small></span></label>`).join('')}</div><pre class="ecl-pre">${f.length ? Object.keys(ECL.LGF).filter(k => f.includes(k)).map(k => val[k]).join(' | ') : '(ligne vide)'}</pre>`)
  + (bad ? ban('ko', 'Le mot de passe est maintenant lisible par tous ceux qui lisent le journal, et par ses sauvegardes. Un journal ne contient jamais de secret.') : '')
  + card('Six questions', `<ul class="ecl-runs wide">${ECL.LGQ.map(([q, need]) => { const ok = need.every(k => f.includes(k)); return `<li><div>${ic(ok ? 'ok' : 'err', ok ? 'gok' : 'gko')}<span><b>${esc(q)}</b><small>${ok ? 'Le journal répond.' : 'Le journal ne sait pas.'}</small></span></div></li>`; }).join('')}</ul>`); };

// ===================================================================== missions 6 et 8 : mur des défauts
const WMAX = [['30', '30 jours'], ['90', '90 jours'], ['365', 'Un an'], ['inf', 'Sans date']];
/* Où en est chaque défaut : un défaut n'est fermé qu'après un nouvel essai, ou un risque accepté avec un nom et une date. */
const wallStage = (L, w) => { const x = L.wall.w[w], own = !ECL.wNeedOwn(L, w) || x.own && x.max; return !x.rk ? 0 : !x.a ? 1 : x.a === 'acc' ? (own ? 3 : 2) : x.rt && own ? 3 : 2; };
const kanban = L => { const T = ['À classer', 'À décider', 'À essayer ou à signer', 'Prêt à fermer'], g = T.map(() => []); ECL.wList(L).forEach(w => g[wallStage(L, w)].push(w)); return `<div class="ecl-kan">${T.map((t, i) => `<section><h3>${t}<em>${g[i].length}</em></h3>${g[i].map(w => `<button type="button" data-a="wal" data-x="${w}">${esc(cut(ECL.WALL[w].t, 46))}</button>`).join('') || '<p>Vide</p>'}</section>`).join('')}</div>`; };
PAGES.mur = V => {
  const L = V.L, s = ECL.sc(L), ks = ECL.wList(L), cur = ks.includes(V.ui.wal) ? V.ui.wal : ks[0], W = ECL.WALL[cur], x = L.wall.w[cur], fresh = L.wall.run && L.wall.run === ECL.wSig(L), R = fresh ? ECL.wRes(L) : null, left = R ? ECL.wLeft(L) : 0;
  return head('Mur des défauts', 'L\'outil donne une note. Toi, tu donnes un risque, une décision et la preuve que le remède a marché.', btn('Rejouer 90 jours', 'walrun', { pri: true, i: 'play' }))
  + `<div class="ecl-split wall"><div>${card('Liste', `<ul class="ecl-bricks">${ks.slice().sort((a, b) => ECL.WALL[b].note - ECL.WALL[a].note).map(w => { const y = L.wall.w[w]; return `<li><button type="button" class="${w === cur ? 'on' : ''}" data-a="wal" data-x="${w}"><em title="Note de l'outil">${num(ECL.WALL[w].note)}</em><span><b>${esc(ECL.WALL[w].t)}</b><small>${y.a ? ECL.ACT[y.a] : 'Sans décision'}</small></span>${y.rk ? pill(ECL.RK[y.rk], y.rk === 'fort' ? 'ko' : y.rk === 'moy' ? 'warn' : '') : ''}</button></li>`; }).join('')}</ul>`)}${card('Travail', meter(ECL.wDays(L), s.wmax, 'Jours engagés', 'j'))}</div>
    <div>${card(esc(W.t), `<p class="ecl-dimt">Note de l'outil : <b>${num(W.note)} sur 10</b>. Correcteur prévu : ${esc(ECL.who(W.by))}.</p><div class="ecl-row2">${fld('Risque chez nous', sel('wrk', cur, optsOf(ECL.RK, 2), x.rk, 'À classer', 'Risque'))}<div class="ecl-f"><span>Ce qui le montre</span>${slot(V, 'wal|' + cur, 'Poser une ligne')}</div></div>
      <div class="ecl-f"><span>Traitement</span><div class="ecl-trt4" role="group" aria-label="Traitement">${['cor', 'att', 'ret', 'acc'].filter(a => ECL.wopt(cur, a)).map(a => { const o = ECL.wopt(cur, a); return `<button type="button" class="ecl-opt ${x.a === a ? 'on' : ''}" data-a="wact" data-x="${cur}|${a}" aria-pressed="${x.a === a}"><b>${ECL.ACT[a]}</b><span>${esc(o.t)}</span><em>${o.d ? days(o.d) : 'Aucun travail'}</em></button>`; }).join('')}</div></div>
      ${x.a && x.a !== 'acc' ? fld('Nouvel essai fait par', sel('wrt', cur, people(mix(['tg', 'ml', 'sb', 'ql', 'mc'], 6)), x.rt, 'Personne, on ferme directement', 'Nouvel essai'), 'Une demi-journée par essai.') : ''}
      ${ECL.wNeedOwn(L, cur) ? `<div class="ecl-row2">${fld('Reste accepté par', sel('wown', cur, people(mix(['op', 'tv', 'mc', 'kh', 'ml', 'sb'], 5)), x.own, 'À désigner', 'Accepté par'))}${fld('Jusqu\'à', sel('wmax', cur, WMAX, x.max, 'À fixer', 'Durée'))}</div>` : ''}`)}</div></div>`
  + card('Où en est chaque défaut', kanban(L))
  + card('La note de l\'outil et ton classement', `<ul class="ecl-cmp">${ks.slice().sort((a, b) => ECL.WALL[b].note - ECL.WALL[a].note).map(w => { const y = L.wall.w[w], n = { fai: 1, moy: 2, fort: 3 }[y.rk] || 0; return `<li><span>${esc(cut(ECL.WALL[w].t, 60))}</span><i title="Note de l'outil : ${num(ECL.WALL[w].note)}"><u style="width:${ECL.WALL[w].note * 10}%"></u></i><b aria-label="${n ? 'Ton classement : ' + ECL.RK[y.rk] : 'Pas encore classé'}">${[1, 2, 3].map(k => `<s class="${n >= k ? 'k' + n : ''}"></s>`).join('')}</b></li>`; }).join('')}</ul><p class="ecl-note">À gauche, la note de l'outil. À droite, le risque que tu retiens. Quand les deux divergent, ta preuve explique pourquoi.</p>`)
  + (s.sl ? card('Deux choix à justifier', slots(V, s.sl, 'sl')) : '')
  + card('Quatre-vingt-dix jours plus tard', R ? `<ul class="ecl-yrs">${R.map(r => { const ko = r.left > 5000 || r.side; return `<li class="${ko ? 'ko' : 'ok'}">${ic(ko ? 'err' : 'ok')}<div><b>${esc(ECL.WALL[r.w].t)}</b><span>${esc(r.txt)}</span></div></li>`; }).join('')}</ul><p class="ecl-verd ${left > s.wleft ? 'ko' : 'ok'}"><span>Perte restante : <b>${eur(left)}</b>, pour ${eur(s.wleft)} au plus.</span></p>` : `<p class="ecl-dimt">${L.wall.run ? 'Une décision a changé. Rejoue.' : 'Décide pour chaque défaut, puis rejoue.'}</p>`);
};

// ===================================================================== missions 7 et 8 : acquérir
PAGES.achat = V => {
  const L = V.L, ks = ECL.sc(L).cand;
  return head('Candidats', 'Pour chacun : le coût complet sur trois ans, ta décision, l\'exigence qui pèse le plus, et la ligne qui le prouve.')
  + `<div class="ecl-cands">${ks.map(c => { const C = ECL.CAND[c], x = L.buy.c[c], [k, en] = ECL.KIND[C.k]; return card(esc(C.t), `<p class="ecl-kd">${ic({ cots: 'box', oss: 'graph', saas: 'layers', man: 'users', tier: 'edit' }[C.k])}<span>${k}<small lang="en">${en}</small></span></p>${fld('Coût complet sur trois ans, en euros', `<input type="text" inputmode="numeric" data-c="cost" data-x="${c}" data-fk="cost|${c}" value="${x.cost === '' ? '' : num(x.cost, 0)}" placeholder="Calcule-le" aria-label="Coût de ${esc(C.t)}">`)}${fld('Décision', sel('cdec', c, optsOf(ECL.VER, 4), x.dec, 'À prendre', 'Décision'))}${fld('Exigence qui décide', sel('creq', c, ECL.sc(L).req.map(r => [r, ECL.REQ[r]]), x.req, 'À choisir', 'Exigence'))}<div class="ecl-f"><span>Ligne qui le prouve</span>${slot(V, 'cand|' + c, 'Poser une ligne')}</div>`, { cls: x.dec === 'non' ? 'out' : '' }); }).join('')}</div>`
  + card('Ta grille de travail', `<p class="ecl-dimt">Clique une case pour noter ce que dit le contrat. C'est ton brouillon : il n'est pas jugé.</p><div class="ecl-tw"><table class="ecl-t ecl-mat"><thead><tr><th>Exigence</th>${ks.map(k => `<th>${esc(ECL.CAND[k].t.split(',')[0])}</th>`).join('')}</tr></thead><tbody>${ECL.sc(L).req.map(r => `<tr><td>${esc(ECL.REQ[r])}</td>${ks.map(k => { const m = L.mat[k + '|' + r] || ''; return `<td><button type="button" class="${m}" data-a="mat" data-x="${k}|${r}" aria-label="${esc(ECL.CAND[k].t)}, ${esc(ECL.REQ[r])} : ${m === 'ok' ? 'tenu' : m === 'ko' ? 'non tenu' : 'à vérifier'}">${m === 'ok' ? 'Tenu' : m === 'ko' ? 'Non tenu' : '?'}</button></td>`; }).join('')}</tr>`).join('')}<tr><td><b>Coût calculé</b></td>${ks.map(k => `<td><b>${L.buy.c[k].cost ? eur(L.buy.c[k].cost) : '—'}</b></td>`).join('')}</tr><tr><td><b>Décision</b></td>${ks.map(k => `<td>${esc({ non: 'Écarté', cond: 'Sous condition', oui: 'Retenu' }[L.buy.c[k].dec] || '—')}</td>`).join('')}</tr></tbody></table></div>`);
};
PAGES.contrat = V => {
  const L = V.L, cl = L.buy.cl, fresh = L.buy.run && L.buy.run === ECL.buySig(L), R = fresh ? ECL.buyRes(L) : null, c = ECL.buyCost(L);
  return head('Contrat', 'Abonéa accepte cinq ajouts. Choisis-les, puis rejoue trois ans de vie commune.', btn('Rejouer trois ans', 'buyrun', { pri: true, i: 'play' }))
  + `<div class="ecl-split"><div>${card('Ajouts possibles', `<div class="ecl-chks">${mix(Object.keys(ECL.CLA), 21).map(k => `<label class="ecl-chk ecl-cla ${cl.includes(k) ? 'on' : ''}"><input type="checkbox" data-c="cla" data-x="${k}" ${cl.includes(k) ? 'checked' : ''}><span>${esc(ECL.CLA[k])}</span></label>`).join('')}</div>`)}</div><div>${card('Négociation', meter(cl.length, 5, 'Ajouts demandés', '') + budget(c, 120000, 'Coût sur trois ans'))}${avenant(L)}</div></div>`
  + card('Trois ans plus tard', R ? `<ol class="ecl-tl">${R.slice().sort((a, b) => parseInt(a.y.slice(5), 10) - parseInt(b.y.slice(5), 10)).map(r => `<li class="${r.ok ? 'ok' : 'ko'}"><time>${r.y}</time><div><b>${esc(r.t)}</b><span>${esc(r.w)}</span></div>${ic(r.ok ? 'ok' : 'err')}</li>`).join('')}</ol>` : `<p class="ecl-dimt">${L.buy.run ? 'Le contrat a changé. Rejoue les trois ans.' : 'Le contrat n\'a pas encore vécu.'}</p>`);
};
PAGES.partage = V => { const L = V.L;
  return head('Qui fait quoi', 'Le service est chez Abonéa. Le travail, pas toujours. Attribue chaque tâche d\'après l\'annexe 2.')
  + `<div class="ecl-hyps">${Object.entries(ECL.SHR).map(([k, [t]]) => card('', `<p class="ecl-big">${esc(t)}</p>${fld('C\'est le travail de', sel('shr', k, Object.entries(ECL.SHW), L.buy.sh[k], 'À attribuer', t))}<div class="ecl-f"><span>Ligne du contrat</span>${slot(V, 'shr|' + k, 'Poser une ligne')}</div>`)).join('')}</div>`; };
PAGES.couches = V => { const L = V.L, S = ECL.SVC[L.lay.k], W = { n: ['Toi', 'n'], p: ['Partagé', 'p'], f: ['Fournisseur', 'f'] };
  return head('Couches du cloud', 'Le même logiciel, sur quatre services. Plus le service est fini, moins tu as de couches à tenir. Une ligne ne bouge jamais.')
  + `<div class="ecl-opts">${Object.entries(ECL.SVC).map(([k, x]) => `<button type="button" class="ecl-opt ${L.lay.k === k ? 'on' : ''}" data-a="lay" data-x="${k}" aria-pressed="${L.lay.k === k}"><b>${x[0]}</b><span>${x[1]}</span></button>`).join('')}</div>`
  + card(S[0], `<ol class="ecl-lays">${ECL.LAY.map(([t], i) => `<li class="${W[S[2][i]][1]}"><b>${t}</b><span>${W[S[2][i]][0]}</span></li>`).join('')}</ol><p class="ecl-note">Vue simplifiée. Le partage exact se lit dans le contrat de chaque fournisseur, jamais dans un schéma.</p>`); };

PAGES.sante = V => { const L = V.L, p = L.oss.p, P0 = ECL.OSP[p], n = L.oss.see.filter(k => k.startsWith(p)).length, v = L.oss.v[p];
  return head('Santé d\'un projet libre', 'Trois composants font le même travail. Lis leurs signaux avant de donner ton avis.')
  + `<div class="ecl-opts">${Object.entries(ECL.OSP).map(([k, x]) => `<button type="button" class="ecl-opt ${p === k ? 'on' : ''}" data-a="ossp" data-x="${k}" aria-pressed="${p === k}"><b>${x.t}</b><span>${esc(x.d)}</span><em>${ECL.OSV[L.oss.v[k]] || 'Pas encore d\'avis'}</em></button>`).join('')}</div>`
  + card(`${P0.t}, signaux lus : ${n} sur 6`, `<ul class="ecl-sigs">${Object.entries(ECL.OSG).map(([k, [q, d]]) => { const open = L.oss.see.includes(p + k), s = P0.s[k]; return `<li class="${open ? (s[1] ? 'ok' : 'ko') : ''}"><button type="button" data-a="osss" data-x="${k}" aria-expanded="${open}"><b>${q}</b>${open ? `<span>${esc(s[0])}</span>` : '<em>Regarder</em>'}</button>${open ? `<small>${esc(d)}</small>` : ''}</li>`; }).join('')}</ul>`)
  + card('Ton avis', n < 4 ? '<p class="ecl-dimt">Lis au moins quatre signaux avant de te prononcer.</p>' : `<div class="ecl-seg" role="group" aria-label="Avis sur ${P0.t}">${Object.entries(ECL.OSV).map(([k, t]) => `<button type="button" class="${v === k ? 'on' : ''}" data-a="ossv" data-x="${k}" aria-pressed="${v === k}">${t}</button>`).join('')}</div>${v ? `<p class="ecl-verd ${v === P0.v ? 'ok' : 'ko'}">${ic(v === P0.v ? 'ok' : 'err')}<span>${v === P0.v ? esc(P0.w) : 'Relis les signaux en rouge. Lequel engage Aurora pour longtemps, et lequel se règle en une conversation ?'}</span></p>` : ''}`); };
PAGES.recette = V => { const L = V.L;
  return head('Banc de recette', 'Accepter un logiciel acheté, c\'est constater ses exigences une par une. Choisis comment tu t\'en assures, et lis la suite.')
  + `<div class="ecl-hyps">${Object.entries(ECL.ACC).map(([k, A0]) => { const v = L.acc[k]; return card(esc(A0.t), `<div class="ecl-rec">${Object.entries(A0.o).map(([o, [t]]) => `<button type="button" class="ecl-opt ${v === o ? 'on' : ''}" data-a="acc" data-x="${k}|${o}" aria-pressed="${v === o}"><b>${esc(t)}</b></button>`).join('')}</div>${v ? `<p class="ecl-verd ${v === A0.a ? 'ok' : 'ko'}">${ic(v === A0.a ? 'ok' : 'err')}<span>${esc(A0.o[v][1])}</span></p>` : ''}`); }).join('')}</div><p class="ecl-note">Le procès-verbal de recette garde la date, la personne, la version essayée et le résultat. Sans version, il ne prouve rien pour la suivante.</p>`; };

// ===================================================================== mission 8 : page pour la direction
/* Ce qui reste ouvert, tel que tes pages l'ont laissé. */
const openItems = L => { const out = []; ECL.wList(L).forEach(w => { const x = L.wall.w[w]; if (ECL.wNeedOwn(L, w)) out.push([ECL.WALL[w].t, x.own ? `Accepté par ${ECL.who(x.own)}${x.max && x.max !== 'inf' ? `, ${x.max} jours` : ', sans date'}` : 'Personne ne l\'a accepté']); else if (!x.a) out.push([ECL.WALL[w].t, 'Aucune décision']); }); const nq = Object.keys(L.reg.ln).filter(p => !L.reg.q[p]).length; if (nq) out.push(['Livraisons du mois', `${nq} sans constat`]); else if (ECL.reg(L).flt.some(f => !L.reg.fx[f])) out.push(['Règles de livraison', 'Une faiblesse au moins reste sans règle']); const miss = ECL.iptRes(L).filter(r => !r.ok); if (miss.length) out.push(['Équipe intégrée', `${miss.length} question${miss.length > 1 ? 's' : ''} sans réponse autour de la table`]); return out; };
PAGES.rapport = V => { const L = V.L, R = ECL.REP, r = L.rep, res = ECL.results(L);
  return head('Page pour la direction', 'Gérard veut une décision et trois phrases, chacune avec sa preuve. Tes propres essais peuvent servir, s\'ils sont à jour.', btn('Envoyer la page', 'repsend', { pri: true, i: 'send' }))
  + (r.sent ? ban('ok', 'Page envoyée. Si le dossier change, modifie-la et renvoie-la.') : '')
  + `<div class="ecl-split"><div>${card('Décision', fld('Strapontin 2.0', sel('rdec', '', optsOf(R.dec, 3), r.dec, 'À choisir', 'Décision')))}${card('Tes résultats', Object.keys(res).length ? `<div class="ecl-lines">${Object.entries(res).map(([k, x]) => line(V, 'R:' + k, `<small>${esc(x.from)}</small><br>${esc(x.t)}`)).join('')}</div>` : '<p class="ecl-dimt">Aucun essai à jour. Rejoue le canal, le mois et les défauts.</p>')}${card('Ce qui reste ouvert', openItems(L).length ? `<ul class="ecl-opn">${openItems(L).map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul>` : '<p class="ecl-dimt">Rien, d\'après tes pages.</p>')}${card('Phrases possibles', `<div class="ecl-chks">${mix(Object.keys(R.st), 12).map(k => `<label class="ecl-chk"><input type="checkbox" data-c="rst" data-x="${k}" ${r.st.includes(k) ? 'checked' : ''}><span>${esc(R.st[k][0])}</span></label>`).join('')}</div>`)}</div>
    <article class="ecl-sheet"><small>Strapontin 2.0 · ${DT.long(L.today)}</small><h2>${r.dec ? esc(R.dec[r.dec]) : 'Décision à écrire'}</h2>${r.st.map(k => `<div><p>${esc(R.st[k][0])}</p>${slot(V, 'rep|' + k, 'Preuve')}</div>`).join('') || '<p class="ecl-dimt">Choisis trois phrases.</p>'}</article></div>`; };

// ===================================================================== repères, lexique, journal
const REP = [
  ['canal', 'La sécurité, phase par phase', [['Besoin', 'exigence, cas d\'abus'], ['Conception', 'modèle de menaces'], ['Code', 'relecture, analyse'], ['Assemblage', 'composants vérifiés'], ['Vérification', 'essais hostiles'], ['Livraison', 'configuration comparée'], ['Exploitation', 'correctifs, surveillance']], 'Les noms des phases changent d\'une organisation à l\'autre. L\'idée ne change pas : une tâche de sécurité dans chacune.'],
  ['stairs', 'Les cinq niveaux du CMM', [['1', 'Initial'], ['2', 'Repeatable'], ['3', 'Defined'], ['4', 'Managed'], ['5', 'Optimizing']], 'Version 1.1, publiée en 1993 par le Software Engineering Institute. Son successeur, CMMI, renomme les niveaux 2 et 4.'],
  ['layers', 'SAMM en une ligne', [['Fonctions', '5'], ['Pratiques', '15'], ['Niveaux', '3']], 'SAMM juge des pratiques de sécurité du logiciel. Le CMM juge la façon de travailler.'],
  ['tree', 'Quatre groupes du SSDF', [['PO', 'Prepare the Organization'], ['PS', 'Protect the Software'], ['PW', 'Produce Well-Secured Software'], ['RV', 'Respond to Vulnerabilities']], 'Programme 2027. NIST SP 800-218, version 1.1. Une version 1.2 a été soumise à commentaires en décembre 2025.'],
  ['siren', 'Changement urgent', [['Avant', 'dossier, impact, accord'], ['Pendant', 'relecture, essai, retour prêt'], ['Après', 'branche principale, comité']], 'On raccourcit l\'attente. On ne retire ni l\'accord, ni la trace, ni l\'essai.'],
  ['link', 'Une piste d\'audit complète', [['Demande', 'qui veut, pourquoi'], ['Accord', 'qui autorise, quand'], ['Fusion', 'qui écrit, qui relit'], ['Empreinte', 'ce qui est livré'], ['Livraison', 'qui, d\'où, quand']], 'Si un seul maillon manque, la question « pourquoi ce fichier est-il là ? » reste sans réponse.'],
  ['cart', 'Avant de signer', [['Suivi', 'jusqu\'à quand ?'], ['Correctif', 'en combien de jours ?'], ['Données', 'où, et comment les reprendre ?'], ['Alerte', 'sous combien d\'heures ?'], ['Disparition', 'que reste-t-il ?']], 'Le contrat engage. La plaquette, non.'],
];
PAGES.reperes = () => head('Repères', 'Sept fiches à garder sous la main.') + `<div class="ecl-reps">${REP.map(([i, t, rows, n]) => card(`${ic(i)}${esc(t)}`, `<dl class="ecl-dl">${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl><p class="ecl-note">${esc(n)}</p>`)).join('')}</div>`;
PAGES.lexique = V => { const q = ECL.util.norm(V.ui.lq), h = V.ui.lhide, it = ECL.LEX.filter(x => !q || ECL.util.norm(x.join(' ')).includes(q));
  return head('Lexique anglais-français', 'L\'examen n\'existe pas en français. Cache une colonne et teste-toi.')
  + `<div class="ecl-lexb"><input type="search" data-u="lq" data-fk="lq" value="${esc(V.ui.lq)}" placeholder="Chercher un mot" aria-label="Chercher un mot"><div class="ecl-seg" role="group" aria-label="Colonne cachée">${[['', 'Tout voir'], ['fr', 'Cacher le français'], ['en', 'Cacher l\'anglais']].map(([k, t]) => `<button type="button" class="${h === k ? 'on' : ''}" data-a="lhide" data-x="${k}" aria-pressed="${h === k}">${t}</button>`).join('')}</div></div><ul class="ecl-lex">${it.map(([e, f, d]) => { const open = !h || V.ui.lshow === e; return `<li><button type="button" data-a="lshow" data-x="${esc(e)}"><b lang="en">${h === 'en' && !open ? '<span class="ecl-hid">Montrer</span>' : esc(e)}</b><span>${h === 'fr' && !open ? '<span class="ecl-hid">Montrer</span>' : esc(f)}</span>${open ? `<small>${esc(d)}</small>` : ''}</button></li>`; }).join('')}</ul>${it.length ? '' : '<p class="ecl-dimt">Aucun mot trouvé.</p>'}` + card('Les faux amis', `<div class="ecl-tw"><table class="ecl-t"><thead><tr><th>Mot anglais</th><th>Il veut dire</th><th>Attention</th></tr></thead><tbody>${FAUX.map(([a, b, c]) => `<tr><td><b lang="en">${a}</b></td><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody></table></div>`); };
/* Les mots qui trompent : ils ressemblent à du français et veulent dire autre chose. */
const FAUX = [['control', 'une mesure de sécurité', 'pas seulement une vérification'], ['evidence', 'une preuve', 'pas une évidence'], ['policy', 'une politique, décidée par la direction', 'pas la police, ni une simple préférence'], ['acceptance', 'la recette, ou l\'accord donné à un risque', 'pas de la résignation'], ['third-party', 'un tiers, une autre organisation', 'pas un troisième parti'], ['accountability', 'répondre du résultat', 'on délègue la tâche, pas cela'], ['release', 'une version livrée', 'pas une libération'], ['issue', 'un problème, un ticket', 'pas une issue de secours']];
PAGES.journal = V => head('Journal', 'Ce que tu as fait dans ce dossier, du plus récent au plus ancien.') + card('', V.L.ev.length ? `<ol class="ecl-jl">${V.L.ev.slice().reverse().map(e => `<li>${esc(e.t)}</li>`).join('')}</ol>` : '<p class="ecl-dimt">Rien pour l\'instant.</p>');

function search(V, q) {
  const n = ECL.util.norm(q), L = V.L, out = []; const hit = s => ECL.util.norm(s).includes(n);
  pagesOf(L).forEach(k => { if (hit(TITLES[k])) out.push(['Page', TITLES[k], 'gpage', k]); });
  ECL.sc(L).docs.forEach(id => { const d = ECL.DOCS[id]; if (hit(d.t + ' ' + d.from)) out.push(['Pièce', d.t, 'gdoc', id]); d.lines.forEach(t => { if (hit(t)) out.push([d.t, t, 'gdoc', id]); }); });
  ECL.LEX.forEach(x => { if (hit(x[0] + ' ' + x[1])) out.push(['Lexique', `${x[0]} : ${x[1]}`, 'glex', x[0]]); });
  return out.slice(0, 12);
}
const modalHTML = m => `<div class="ecl-ov" data-a="mno"></div><div class="ecl-modal" role="dialog" aria-modal="true" aria-labelledby="eclmt"><header><h2 id="eclmt">${esc(m.t)}</h2></header><div class="ecl-mb">${m.b}</div><footer>${m.only ? '' : btn('Annuler', 'mno', { cls: 'ghost' })}${btn(m.ok, 'myes', { pri: true }).replace('<button', '<button data-autofocus')}</footer></div>`;
const ask = (V, t, b, ok, yes) => { V.ui.modal = { t, b, ok, yes }; V.paint(); };

// ===================================================================== gestes
const two = x => x.split('|');
const ACT = {
  burger: V => { const open = V.ui.nav == null ? (V.root.clientWidth || 1200) >= 960 : V.ui.nav; V.ui.nav = !open; if (V.ui.nav && V.root.classList.contains('narrow')) V.ui.dock = false; V.paint(); },
  dock: V => { const open = !!V.root.querySelector('.ecl-dock'); V.ui.dock = !open; if (!open && V.root.classList.contains('narrow')) V.ui.nav = false; if (V.L.ui.route === 'pieces') { V.go('home'); return; } V.paint(); },
  scrim: V => { V.ui.nav = false; V.ui.dock = false; V.paint(); }, doc: (V, id) => { V.ui.doc = id; V.paint(); },
  take: (V, ref) => { V.act('hand.take', { ref }); if (V.L.hand && V.root.classList.contains('narrow') && V.root.querySelector('.ecl-dock')) V.ui.dock = false; }, drophand: V => V.act('hand.drop', {}),
  drop: (V, key) => { if (!V.L.hand) { if (!V.root.querySelector('.ecl-dock') && V.L.ui.route !== 'pieces') { V.ui.dock = true; V.paint(); } V.toast('Prends d\'abord une ligne dans une pièce, un registre ou un résultat, puis reviens la poser ici.'); return; } V.act('pf.put', { key }); }, undrop: (V, key) => V.act('pf.del', { key }),
  trn: (V, x) => { const [k, d] = two(x); V.act('trn.mv', { k, d }); }, ssd: (V, k) => V.act('ssd.set', { k }),
  mat: (V, k) => V.act('buy.mat', { k }),
  help: (V, r) => { V.ui.modal = { t: TITLES[r], b: HELP[r].map(t => `<p>${esc(t)}</p>`).join(''), ok: 'Compris', only: true }; V.paint(); },
  mno: V => { V.ui.modal = null; V.paint(); }, myes: V => { const y = V.ui.modal && V.ui.modal.yes; V.ui.modal = null; if (y) y(); V.paint(); },
  gpage: (V, r) => { V.ui.gq = ''; V.go(r); }, gdoc: (V, id) => { V.ui.gq = ''; V.ui.doc = id; V.ui.dock = true; if (V.L.ui.route === 'pieces') V.go('home'); else V.paint(); }, glex: (V, w) => { V.ui.gq = ''; V.ui.lq = w; V.go('lexique'); },
  def: (V, d) => { V.ui.def = d; V.paint(); }, born: (V, v) => { const ids = Object.keys(V.L.org.d), id = ids.includes(V.ui.def) ? V.ui.def : ids[0]; V.act('org.set', { id, f: 'born', v: V.L.org.d[id].born === v ? '' : v }); }, orgrun: V => V.act('org.run', {}),
  pick: (V, c) => { V.ui.pick = c && V.ui.pick !== c ? c : null; V.paint(); if (V.ui.pick) { const n = V.root.querySelector('.ecl-canal'), m = V.root.querySelector('.ecl-main'); if (n && m && n.getBoundingClientRect().top < m.getBoundingClientRect().top) m.scrollTop = 0; } },
  reach: (V, p) => { const c = V.ui.pick; if (!c) { V.toast('Prends d\'abord un contrôle dans la liste, puis clique sa phase.'); return; } if (V.act('lane.put', { c, p }, `Posé : ${esc(ECL.CTL[c].t)}.`)) V.ui.pick = null; },
  lanedel: (V, c) => V.act('lane.del', { c }), lanerun: V => V.act('lane.run', {}), met: (V, m) => V.act('met.set', { m }),
  sam: (V, p) => { V.ui.sam = p; V.paint(); }, ck: (V, k) => V.act('sam.run', { k }), samreset: V => ask(V, 'Recommencer l\'audit ?', '<p>Tes vérifications et les résultats posés seront effacés. Tes notes restent écrites.</p>', 'Recommencer', () => V.act('sam.reset', {})), up: (V, x) => { const [p, n] = two(x); V.act('sam.up', { p, n }); }, samplay: V => V.act('sam.play', {}), map: (V, k) => V.act('map.set', { k }),
  cri: (V, a) => V.act('cri.do', { a }), crireset: V => ask(V, 'Reprendre à 16 h 10 ?', '<p>L\'horloge et tes gestes seront effacés. Tes justifications restent posées.</p>', 'Reprendre', () => V.act('cri.reset', {})), chg: (V, x) => { const [k, v] = two(x); V.act('chg.set', { k, v }); }, ipt: (V, p) => V.act('ipt.tog', { p }),
  impc: (V, c) => V.act('imp.set', { c }), impt: (V, t) => V.act('imp.set', { t }), ossp: (V, p) => V.act('oss.set', { p }), osss: (V, s) => V.act('oss.set', { s }), ossv: (V, v) => V.act('oss.set', { v }), acc: (V, x) => { const [k, v] = two(x); V.act('acc.set', { k, v }); },
  mep: (V, p) => { V.ui.mep = p; V.paint(); }, lkm: (V, v) => link(V, 'm', v), lkt: (V, v) => link(V, 'tk', v), regrun: V => V.act('reg.run', {}),
  wal: (V, w) => { V.ui.wal = w; V.paint(); }, wact: (V, x) => { const [w, v] = two(x); V.act('wal.set', { w, f: 'a', v: V.L.wall.w[w].a === v ? '' : v }); }, walrun: V => V.act('wal.run', {}),
  buyrun: V => V.act('buy.run', {}), lay: (V, k) => V.act('lay.set', { k }), repsend: V => V.act('rep.send', {}, 'Page envoyée à Gérard Blanc.'),
  lhide: (V, k) => { V.ui.lhide = k; V.ui.lshow = null; V.L.ui.hide = k; V.changed(); V.paint(); }, lshow: (V, t) => { V.ui.lshow = V.ui.lshow === t ? null : t; V.paint(); },
};
const link = (V, f, v) => { const ks = Object.keys(V.L.reg.ln), p = ks.includes(V.ui.mep) ? V.ui.mep : ks[0]; V.act('reg.link', { p, f, v: V.L.reg.ln[p][f] === v ? '' : v }); };
const wset = f => (V, w, t) => V.act('wal.set', { w, f, v: t.value }), cset = f => (V, c, t) => V.act('buy.set', { c, f, v: t.value });
const CHG = {
  born: (V, id, t) => V.act('org.set', { id, f: 'born', v: t.value }), octl: (V, id, t) => V.act('org.set', { id, f: 'ctl', v: t.value }), rq: (V, k, t) => V.act('rq.set', { k, v: t.value }),
  gate: (V, g, t) => V.act('lane.gate', { g, v: t.value }), lby: (V, f, t) => V.act('lane.by', { f, v: t.value }), mev: (V, k) => V.act('met.ev', { k }),
  slv: (V, p, t) => V.act('sam.lv', { p, v: t.value }), cmm: (V, x, t) => V.act('sam.cmm', { v: t.value }),
  rq2: (V, p, t) => V.act('reg.q', { p, v: t.value }), hv: (V, h, t) => V.act('reg.hv', { h, v: t.value }), rfx: (V, f, t) => V.act('reg.fx', { f, v: t.value }), lgf: (V, k) => V.act('lgf.set', { k }),
  wrk: wset('rk'), wrt: wset('rt'), wown: wset('own'), wmax: wset('max'), cost: cset('cost'), cdec: cset('dec'), creq: cset('req'), cla: (V, c) => V.act('buy.cl', { c }), shr: (V, k, t) => V.act('buy.sh', { k, v: t.value }),
  rdec: (V, x, t) => V.act('rep.dec', { v: t.value }), rst: (V, k) => V.act('rep.st', { k }),
};
if (typeof module !== 'undefined') module.exports = ECL;
})(typeof window !== 'undefined' ? window : globalThis);

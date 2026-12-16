/* Uptime · Mener un projet d'infra — console « Projets IT Aurora » (outil de gestion de projet d'infrastructure simulé, sans marque réelle).
   Disposition d'un logiciel de gestion de portefeuille de projets : menu latéral par phase (Cadrer, Planifier, Décider, Basculer, Clore),
   tableau de bord du projet, formulaires, matrices, diagramme de Gantt, carte des risques, runbook minuté relié à l'état réel de l'infrastructure.
   Monté par ENGINE.consoles(L).mount(el, ctx). Toute mutation passe par PJ.act puis ctx.changed(). Classes préfixées .pj- (course.css). */
(function (G) {
'use strict';
const PJ = G.PJ; const TM = PJ.TM; const { esc, eur, grp } = PJ.util;
const P = d => `<path d="${d}"/>`;
const IC = {
  home: P('M3 11 12 4l9 7') + P('M5 10v10h14V10'), target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  users: '<circle cx="9" cy="8" r="3"/>' + P('M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6') + P('M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6'), grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  gantt: P('M4 5h9M7 10h10M10 15h8M4 20h16') + P('M4 3v18'), alert: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/>' + P('M3 10h18') + P('M16 15h2'),
  gavel: P('M14 4l6 6M11 7l6 6M4 20l7-7') + P('M9 5l10 10'), list: P('M8 6h13M8 12h13M8 18h13') + P('M3 6h.01M3 12h.01M3 18h.01'), undo: P('M9 14 4 9l5-5') + P('M4 9h11a5 5 0 0 1 0 10h-3'),
  mega: P('M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z') + P('M15 9a3 3 0 0 1 0 6M18 6a7 7 0 0 1 0 12'), check: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), flag: P('M5 21V4h11l-2 4 2 4H5'),
  book: P('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z') + P('M4 19V5'), clock: '<circle cx="12" cy="12" r="9"/>' + P('M12 7v5l3 2'), menu: P('M4 6h16M4 12h16M4 18h16'), x: P('M6 6l12 12M18 6 6 18'),
  up: P('m6 15 6-6 6 6'), down: P('m6 9 6 6 6-6'), plus: P('M12 5v14M5 12h14'), ok: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), err: '<circle cx="12" cy="12" r="9"/>' + P('m9 9 6 6M15 9l-6 6'),
  info: '<circle cx="12" cy="12" r="9"/>' + P('M12 11v6M12 7.5h.01'), warn: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), server: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/>' + P('M7 7.5h.01M7 16.5h.01'),
  send: P('M3 11 21 3l-8 18-2-8z'), sign: P('M3 17c3 0 4-6 6-6s1 6 4 6 3-3 5-3') + P('M3 21h18'), search: '<circle cx="11" cy="11" r="6"/>' + P('m20 20-4.5-4.5'), pin: P('M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z') + '<circle cx="12" cy="11" r="2"/>',
};
const ic = (n, c = '') => `<svg class="pj-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = '<svg class="pj-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity=".16"/><path d="M8 10h9M8 16h14M8 22h6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="22" cy="22" r="3" fill="currentColor"/></svg>';

// ===================================================================== navigation (menu par phase du projet)
const NAV = [
  { k: 'home', t: 'Tableau de bord', i: 'home' },
  { sec: 'Cadrer', items: [['cadrage', 'Note de cadrage', 'target'], ['parties', 'Parties prenantes', 'users'], ['raci', 'Matrice RACI', 'grid'], ['flux', 'Inventaire des flux', 'server']] },
  { sec: 'Planifier', items: [['planning', 'Planning', 'gantt'], ['risques', 'Registre des risques', 'alert'], ['budget', 'Budget et charge', 'wallet']] },
  { sec: 'Décider', items: [['copil', 'Comités et GO/NO-GO', 'gavel']] },
  { sec: 'Basculer', items: [['bascule', 'Runbook de bascule', 'list'], ['retour', 'Retour arrière', 'undo'], ['comm', 'Communication', 'mega']] },
  { sec: 'Clore', items: [['recette', 'Recette et PV', 'check'], ['hyper', 'Hypercare et sortie', 'clock'], ['bilan', 'Bilan du projet', 'flag']] },
  { sec: 'Aide', items: [['ref', 'Méthodes', 'book'], ['journal', 'Journal', 'list']] },
];
const TITLES = Object.fromEntries([['home', 'Tableau de bord']].concat(NAV.filter(n => n.sec).flatMap(n => n.items.map(([k, t]) => [k, t]))));

// ===================================================================== petits composants
const btn = (t, a, o = {}) => `<button type="button" class="pj-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}" aria-label="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}${t ? `<span>${t}</span>` : ''}</button>`;
const ibtn = (i, a, x, title, dis) => `<button type="button" class="pj-ib" data-a="${a}" data-x="${esc(x)}" title="${esc(title)}" aria-label="${esc(title)}" ${dis ? 'disabled' : ''}>${ic(i)}</button>`;
const pill = (t, k = '') => `<span class="pj-pill ${k}">${esc(t)}</span>`;
const ban = (k, h) => `<div class="pj-ban ${k}" role="${k === 'ko' ? 'alert' : 'status'}">${ic(k === 'ok' ? 'ok' : k === 'ko' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const card = (t, body, o = {}) => `<section class="pj-card ${o.cls || ''}">${t ? `<header class="pj-ch"><h2>${t}</h2>${o.right || ''}</header>` : ''}<div class="pj-cb">${body}</div></section>`;
const kpi = (label, val, sub, k = '') => `<div class="pj-kpi ${k}"><small>${esc(label)}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
const sel = (opts, cur, attrs, empty = '—') => `<select ${attrs}>${empty != null ? `<option value="">${esc(empty)}</option>` : ''}${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(cur == null ? '' : cur) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
const issues = (list, okMsg) => list.length ? `<ul class="pj-iss">${list.map(x => `<li>${ic('warn')}<span>${esc(typeof x === 'string' ? x : x.t)}</span></li>`).join('')}</ul>` : `<p class="pj-okline">${ic('ok')}${esc(okMsg)}</p>`;
const who = id => PJ.who(id);
const PEOPLE_OPTS = PJ.PEOPLE.map(p => [p[0], p[1]]);
const fdate = s => s ? s.split('-').reverse().join('/') : '—';
const weatherDot = v => `<span class="pj-wx ${v}" aria-label="météo ${esc(v)}"><i></i>${esc(v)}</span>`;
const nightOf = L => L.w.phase === 'night2' ? 'n2' : 'n1';
const nightLabel = n => n === 'n2' ? 'Nuit du 16 au 17 janvier 2027' : 'Nuit du 9 au 10 janvier 2027';

// ===================================================================== montage
PJ.mount = function (el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { f: {}, toasts: [], nav: null, gq: '', tab: null };
  const root = document.createElement('div'); root.className = 'pj-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  const emit = () => ctx.setUrl && ctx.setUrl('projets.aurora-sport.fr/#' + L.ui.route);
  V.go = r => { L.ui.route = r; render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.pj-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, okMsg) => { try { const r = PJ.act(L, op, a); if (okMsg) V.toast(okMsg, 'ok'); ctx.changed && ctx.changed(); render(); return r === undefined ? true : r; } catch (e) { if (!e.pj) console.error(e); V.toast(esc(e.message), 'ko'); render(); return undefined; } };
  V.toast = (h, k = 'info') => { const t = { h, k }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'ko' ? 7000 : 3800); };
  V.F = key => (ui.f[key] = ui.f[key] || {});
  function paintToasts() { const t = root.querySelector('.pj-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="pj-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'ko' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }
  function badge(k) {
    let n = 0;
    if (k === 'cadrage' && L.pj.cad.state !== 'Validée') n = PJ.cadIssues(L).filter(x => x.s === 'obj' || x.s === 'scope' || x.s === 'cons').length;
    if (k === 'raci') n = PJ.raciIssues(L).length;
    if (k === 'parties') n = PJ.shIssues(L).length;
    if (k === 'planning') { const p = PJ.plan(L); n = p.cycle ? 1 : 0; }
    if (k === 'risques') n = new Set(PJ.riskIssues(L).map(x => x.id)).size;
    if (k === 'bascule') n = PJ.rbIssues(L).length;
    if (k === 'comm') n = L.pj.comm.filter(m => m.st === 'Brouillon').length;
    return n ? `<em class="pj-nb" aria-label="${n} point${n > 1 ? 's' : ''} à traiter">${n}</em>` : '';
  }
  function navHTML() {
    const cur = L.ui.route.split('/')[0];
    const item = (k, t, i) => `<button type="button" class="pj-ni ${cur === k ? 'on' : ''}" data-go="${k}" ${cur === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${esc(t)}</span>${badge(k)}</button>`;
    return `<div class="pj-proj"><small>Projet</small><b>BIL-DC</b><span>Transfert de la billetterie</span></div>` + NAV.map(n => n.sec ? `<div class="pj-nsec"><p>${esc(n.sec)}</p>${n.items.map(([k, t, i]) => item(k, t, i)).join('')}</div>` : item(n.k, n.t, n.i)).join('');
  }
  function search(q) {
    q = PJ.util.norm(q); const out = [];
    for (const t of L.pj.plan.tasks) if (PJ.util.norm(t.id + ' ' + t.n).includes(q)) out.push(['Tâche', `${t.id} · ${t.n}`, 'planning']);
    for (const r of L.pj.risks) if (PJ.util.norm(r.id + ' ' + r.t).includes(q)) out.push(['Risque', `${r.id} · ${r.t}`, 'risques']);
    for (const s of L.pj.rb) if (PJ.util.norm(s.id + ' ' + s.t).includes(q)) out.push(['Runbook', `${s.id} · ${s.t}`, 'bascule']);
    for (const p of L.pj.sh) if (PJ.util.norm(p.n + ' ' + p.r).includes(q)) out.push(['Partie prenante', p.n, 'parties']);
    for (const [id, t] of PJ.CASES) if (PJ.util.norm(id + ' ' + t).includes(q)) out.push(['Recette', `${id} · ${t}`, 'recette']);
    return out.slice(0, 8);
  }
  function topHTML() {
    const res = ui.gq.trim().length >= 2 ? search(ui.gq) : null;
    const clock = L.w.phase || L.pj.clock >= '2027-01-05' ? `${TM.long(L.w.t)}, ${TM.hm(L.w.t)}` : (() => { const [d, h] = L.pj.clock.split('T'); const dt = new Date(d + 'T00:00:00Z'); return `${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][dt.getUTCDay()]} ${+d.slice(8)} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][+d.slice(5, 7) - 1]} ${d.slice(0, 4)}, ${h}`; })();
    return `<header class="pj-top"><button type="button" class="pj-ib pj-burger" data-a="burger" aria-label="Menu">${ic('menu')}</button>
      <div class="pj-brand" data-go="home">${LOGO}<b>Aurora</b><span>Projets IT</span></div><span class="pj-sim" title="Outil simulé dans Uptime : données fictives">Simulation</span>
      <div class="pj-gs">${ic('search')}<input type="search" data-k="__gs" value="${esc(ui.gq)}" placeholder="Rechercher une tâche, un risque, une étape…" aria-label="Recherche dans le projet" autocomplete="off">
      ${res ? `<div class="pj-gsr" role="listbox">${res.length ? res.map(([k, t, go]) => `<button type="button" role="option" data-go="${esc(go)}"><small>${esc(k)}</small><span>${esc(t)}</span></button>`).join('') : '<p>Aucun résultat.</p>'}</div>` : ''}</div>
      <div class="pj-topr"><span class="pj-date" title="Date simulée">${ic('clock')}<span>${esc(clock)}</span></span><span class="pj-me"><span class="pj-av" aria-hidden="true">RI</span><span>Chef de projet</span></span></div></header>`;
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae) && ae.dataset && (ae.dataset.k || ae.dataset.c)) { fsel = ae.dataset.k ? `[data-k="${ae.dataset.k}"]` : `[data-c="${ae.dataset.c}"][data-x="${ae.dataset.x || ''}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* champ sans sélection */ } }
    const sc = (root.querySelector('.pj-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 860; root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 560);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { page = PAGE(V); } catch (e) { console.error(e); page = `<div class="pj-pg">${ban('ko', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message))}</div>`; }
    root.innerHTML = `${topHTML()}<div class="pj-body ${navOpen ? '' : 'navc'}"><nav class="pj-nav" aria-label="Navigation du projet">${navHTML()}</nav>${narrow && navOpen ? '<div class="pj-scrim" data-a="burger"></div>' : ''}<main class="pj-main">${page}</main></div><div class="pj-toasts" aria-live="polite"></div>`;
    paintToasts(); const m = root.querySelector('.pj-main'); if (m) m.scrollTop = sc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* idem */ } } }
  }
  V.paint = render;
  root.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); const a = e.target.closest('[data-a]');
    if (a && root.contains(a) && !a.disabled && a.tagName !== 'SELECT' && a.type !== 'checkbox' && a.type !== 'radio') { const f = ACT[a.dataset.a]; if (f) { e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (g && root.contains(g)) { e.preventDefault(); ui.gq = ''; if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); }
  });
  root.addEventListener('input', e => { const t = e.target; if (t.dataset.k === '__gs') { ui.gq = t.value; render(); return; } if (t.dataset.k) { const [form, f] = t.dataset.k.split('|'); V.F(form)[f] = t.value; } });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.k && t.dataset.k !== '__gs') { const [form, f] = t.dataset.k.split('|'); V.F(form)[f] = t.type === 'checkbox' ? t.checked : t.value; if (t.tagName === 'SELECT' || t.type === 'checkbox') render(); } if (t.dataset.c) { const f = CH[t.dataset.c]; if (f) f(V, t.dataset.x, t); } });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.gq) { ui.gq = ''; render(); } else if (ui.nav && root.classList.contains('narrow')) { ui.nav = false; render(); } }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.k === '__gs') { const b = root.querySelector('.pj-gsr [data-go]'); if (b) b.click(); }
    if (e.key === 'Enter' && e.target.dataset && e.target.dataset.c && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); }
  });
  let ro = null; try { ro = new ResizeObserver(() => { const w = root.clientWidth; if ((w < 860) !== root.classList.contains('narrow')) render(); }); ro.observe(root); } catch (e) { /* navigateur sans ResizeObserver */ }
  render(); emit();
  return { go: r => { L.ui.route = r; render(); emit(); }, destroy() { try { ro && ro.disconnect(); } catch (e) { /* rien */ } }, V };
};

// ===================================================================== actions (clics) et changements (champs)
const ACT = {
  burger: V => { const narrow = V.root.classList.contains('narrow'); V.ui.nav = V.ui.nav == null ? narrow : !V.ui.nav; V.paint(); },
  cadSubmit: V => V.act('cad.submit', {}, 'Note de cadrage validée par Karim.'),
  cadReopen: V => V.act('cad.reopen', {}, 'Note rouverte en brouillon.'),
  shAdd: V => { const id = (V.ui.f.sh || {}).add; if (!id) { V.toast('Choisis un contact dans l\'annuaire.', 'ko'); return; } if (V.act('sh.add', { id }, 'Partie prenante ajoutée : renseigne influence, intérêt et stratégie.')) V.ui.f.sh = {}; V.paint(); },
  shDel: (V, id) => V.act('sh.remove', { id }, 'Partie prenante retirée.'),
  depDel: (V, x) => { const [id, dep] = x.split('|'); V.act('plan.delDep', { id, dep }, `Dépendance ${dep} → ${id} retirée.`); },
  depAdd: (V, id) => { const dep = (V.ui.f['dep_' + id] || {}).v; if (!dep) { V.toast('Choisis un prédécesseur.', 'ko'); return; } if (V.act('plan.addDep', { id, dep }, `Dépendance ${dep} → ${id} ajoutée.`)) delete V.ui.f['dep_' + id]; V.paint(); },
  planBase: V => V.act('plan.base', {}, 'Planning de référence enregistré.'),
  crit: V => V.act('ui.crit', { on: !V.L.pj.ui.crit }),
  arb: V => { const o = (V.ui.f.arb || {}).opt; if (!o) { V.toast('Choisis une option d\'arbitrage.', 'ko'); return; } V.act('bud.arb', { opt: o }, 'Arbitrage consigné au journal des décisions.'); },
  goTab: (V, n) => { V.ui.tab = n; V.paint(); },
  goAdd: (V, x) => { const [n, id] = x.split('|'); V.act('go.addCrit', { n, id }, 'Critère ajouté au GO/NO-GO.'); },
  goDecide: (V, n) => { const f = V.ui.f['go_' + n] || {}; V.act('go.decide', { n, dec: f.dec, by: f.by, note: f.note || '' }, 'Décision consignée.'); },
  rbUp: (V, id) => V.act('rb.move', { id, dir: -1 }), rbDown: (V, id) => V.act('rb.move', { id, dir: 1 }),
  backUp: (V, id) => V.act('back.move', { id, dir: -1 }), backDown: (V, id) => V.act('back.move', { id, dir: 1 }),
  backTest: V => V.act('back.test', {}, 'Plan de retour arrière marqué testé.'),
  commPlan: (V, id) => V.act('comm.plan', { id }, `Message ${id} planifié.`), commSend: (V, id) => V.act('comm.send', { id }, `Message ${id} envoyé.`),
  pvSign: V => { const by = (V.ui.f.pv || {}).by; if (!by) { V.toast('Choisis le signataire du PV.', 'ko'); return; } V.act('rec.sign', { by }, 'PV de recette signé.'); },
  bilanPub: V => V.act('bilan.publish', {}, 'Bilan à chaud publié : le projet passe en hypercare.'),
};
const CH = {
  obj: (V, id, t) => V.act('cad.obj', { id, on: t.checked }),
  scope: (V, id, t) => V.act('cad.scope', { id, v: t.value }),
  cons: (V, k, t) => V.act('cad.cons', { k, v: t.value }),
  sh: (V, x, t) => { const [id, f] = x.split('|'); V.act('sh.set', { id, patch: { [f]: t.value } }); },
  raci: (V, x, t) => { const [a, w] = x.split('|'); V.act('raci.set', { act: a, who: w, v: t.value }); },
  fallback: (V, x, t) => V.act('plan.fallback', { date: t.value }, t.value ? 'Nuit de repli réservée.' : null),
  risk: (V, x, t) => { const [id, f] = x.split('|'); V.act('risk.set', { id, patch: { [f]: t.value } }); },
  raf: (V, lot, t) => V.act('bud.raf', { lot, v: t.value }),
  wx: (V, axis, t) => V.act('bud.weather', { axis, v: t.value }),
  goCrit: (V, x, t) => { const [n, id] = x.split('|'); V.act('go.crit', { n, id, v: t.value }); },
  goTeam: (V, n, t) => V.act('go.team', { n, on: t.checked }),
  rb: (V, x, t) => { const [id, f] = x.split('|'); V.act('rb.set', { id, patch: { [f]: f === 'dur' ? t.value : t.value } }); },
  pnr: (V, id) => V.act('rb.pnr', { id }),
  trig: (V, id, t) => V.act('back.trig', { id, on: t.checked }),
  comm: (V, x, t) => { const [id, f] = x.split('|'); V.act('comm.set', { id, patch: { [f]: t.value } }); },
  rec: (V, id, t) => V.act('rec.set', { id, v: t.value }),
  recOwn: (V, id, t) => V.act('rec.set', { id, v: V.L.pj.rec.res[id], own: t.value }),
  recDue: (V, id, t) => V.act('rec.set', { id, v: V.L.pj.rec.res[id], due: t.value }),
  les: (V, id, t) => V.act('bilan.les', { id, on: t.checked }),
  hyper: (V, id, t) => V.act('hyper.set', { id, on: t.checked }),
  lesAct: (V, id, t) => V.act('bilan.act', { id, owner: t.value }),
};

// ===================================================================== pages
function PAGE(V) { const [p, sub] = V.L.ui.route.split('/'); if (sub && DETAIL[p]) { const d = DETAIL[p](V, sub); if (d) return `<div class="pj-pg">${crumb(p, sub)}${d}</div>`; } const f = PAGES[p] || PAGES.home; return `<div class="pj-pg">${crumb(p)}${f(V)}</div>`; }
const DETAIL = {};
const crumb = (p, sub) => `<nav class="pj-crumb" aria-label="Fil d'Ariane"><a href="javascript:void 0" data-go="home">BIL-DC</a><span>›</span>${sub ? `<a href="javascript:void 0" data-go="${p}">${esc(TITLES[p])}</a><span>›</span><b>${esc(sub)}</b>` : `<b>${esc(TITLES[p] || 'Tableau de bord')}</b>`}</nav>`;
const head = (t, sub, right = '') => `<div class="pj-hd"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="pj-hdr">${right}</div></div>`;
const PAGES = {};

// ---------------------------------------------------------------- tableau de bord
function infraPanel(L) {
  const w = L.w; const rr = w.dns.rr.billetterie || []; const site = rr.length === 1 ? PJ.siteOfIp(rr[0].a) : null; const d1 = w.h['bil-db01'].pg.dbs.billetterie, d11 = w.h['bil-db11'].pg.dbs.billetterie;
  const row = (h, label) => { const H = w.h[h]; const on = PJ.APP_UNITS.filter(u => PJ.svcA(L, h, u)).length; return `<tr><th scope="row">${esc(h)}</th><td>${label}</td><td>${on === 3 ? pill('3/3 actifs', 'ok') : on ? pill(on + '/3 actifs', 'warn') : pill('arrêtés', 'off')}</td><td>${H.maint ? pill('maintenance', 'warn') : pill('ouvert', 'ok')}</td><td>${grp(PJ.mediaFiles(L, h))} fichiers</td></tr>`; };
  const dbrow = (h, d) => `<tr><th scope="row">${esc(h)}</th><td>PostgreSQL 16</td><td>${d && d.n ? `${grp(d.n.commande)} commandes` : 'base vide ou absente'}</td><td>${d && d.ro ? pill('lecture seule', 'warn') : d ? pill('lecture-écriture', 'ok') : '—'}</td><td>${PJ.writers(L, h).length} session(s) en écriture</td></tr>`;
  return `<div class="pj-infra"><p class="pj-live"><i aria-hidden="true"></i>Lecture directe de l'infrastructure (${esc(TM.hm(w.t))})</p>
    <div class="pj-dns"><span>${ic('pin')}<b>billetterie.aurora-sport.fr</b></span><span>A ${esc(rr.map(x => x.a).join(', ') || '—')}</span><span>TTL ${rr[0] ? rr[0].ttl : '—'} s</span><span>série ${w.dns.serial}</span><span>${site ? 'servi par ' + esc(site) : 'résolution ambiguë'}</span></div>
    <div class="pj-tw"><table class="pj-t pj-tight"><thead><tr><th scope="col">Hôte</th><th scope="col">Rôle</th><th scope="col">État</th><th scope="col">Accès public</th><th scope="col">Médias</th></tr></thead><tbody>${row('bil-app01', 'Application (stade)')}${row('bil-app11', 'Application (Ondalis)')}</tbody></table></div>
    <div class="pj-tw"><table class="pj-t pj-tight"><thead><tr><th scope="col">Base</th><th scope="col">Moteur</th><th scope="col">Contenu</th><th scope="col">Mode</th><th scope="col">Sessions</th></tr></thead><tbody>${dbrow('bil-db01', d1)}${dbrow('bil-db11', d11)}</tbody></table></div></div>`;
}
PAGES.home = V => {
  const L = V.L; const p = PJ.plan(L); const B = PJ.budget(L); const wx = L.pj.bud.weather;
  const ms = p.cycle ? [] : L.pj.plan.tasks.filter(t => t.d === 0).map(t => [t, p.r[t.id]]);
  const alerts = [];
  if (L.pj.cad.state !== 'Validée') alerts.push(['cadrage', `Note de cadrage en brouillon (${PJ.cadIssues(L).length} point(s) bloquant(s))`]);
  if (p.cycle) alerts.push(['planning', `Planning non calculable : dépendance circulaire ${p.cycle.join(' → ')}`]);
  const ri = new Set(PJ.riskIssues(L).map(x => x.id)); if (ri.size) alerts.push(['risques', `${ri.size} risque(s) élevé(s) non traité(s)`]);
  const rbi = PJ.rbIssues(L); if (rbi.length) alerts.push(['bascule', `Runbook : ${rbi.length} point(s) à corriger`]);
  if (!L.pj.back.tested) alerts.push(['retour', 'Plan de retour arrière non testé']);
  const dec = L.pj.decisions.slice(-4).reverse();
  return head('Transfert de la billetterie vers le datacenter Ondalis', 'Projet BIL-DC · sponsor Karim · chef de projet : toi · salle technique du stade hors tension le 1<sup>er</sup> février 2027', pill(L.pj.bilan.status || (L.pj.cad.state === 'Validée' ? 'En cours' : 'Cadrage'), L.pj.bilan.status ? 'ok' : 'info')) +
    `<div class="pj-kpis">${kpi('Budget voté', eur(PJ.BUDGET), 'provision ' + eur(PJ.PROV))}${kpi('Estimation à terminaison', eur(B.eac), (B.gap > 0 ? '+' : '') + eur(B.gap) + ' / budget', B.gap > PJ.PROV ? 'ko' : B.gap > 0 ? 'warn' : 'ok')}${kpi('Comité GO/NO-GO', p.cycle ? '—' : fdate(p.r.T10.end), 'au plus tard le 07/01/2027', !p.cycle && p.r.T10.end <= '2027-01-07' ? 'ok' : 'warn')}${kpi('Nuit de repli', L.pj.plan.fallback ? fdate(L.pj.plan.fallback) : 'non réservée', 'hors veille de match', L.pj.plan.fallback ? 'ok' : 'warn')}</div>
    <div class="pj-g2">${card('Météo du projet', `<div class="pj-wxs">${[['delai', 'Délai'], ['cout', 'Coût'], ['perimetre', 'Périmètre'], ['risques', 'Risques']].map(([k, t]) => `<div><small>${t}</small>${weatherDot(wx[k])}</div>`).join('')}</div><p class="pj-note">La météo se règle dans « Budget et charge » ; elle doit refléter les chiffres, pas l'humeur.</p>`)}
    ${card('Points à traiter', alerts.length ? `<ul class="pj-alerts">${alerts.map(([go, t]) => `<li><button type="button" class="pj-lk" data-go="${go}">${ic('warn')}<span>${esc(t)}</span></button></li>`).join('')}</ul>` : `<p class="pj-okline">${ic('ok')}Rien de bloquant dans l'outil.</p>`)}</div>
    ${card('Jalons', ms.length ? `<ol class="pj-ms">${ms.map(([t, r]) => `<li class="${r.crit ? 'crit' : ''}"><b>${esc(t.id)}</b><span>${esc(t.n)}</span><time>${fdate(r.end)}</time></li>`).join('')}</ol>` : ban('ko', 'Planning non calculable : corrige la dépendance circulaire.'))}
    ${card('État de la billetterie', infraPanel(L), { right: pill('temps réel', 'info') })}
    ${card('Dernières décisions', `<ul class="pj-dec">${dec.map(d => `<li><time>${fdate(String(d.at).slice(0, 10))}</time><span>${esc(d.t)}</span><small>${esc(who(d.by))}</small></li>`).join('')}</ul>`)}`;
};

// ---------------------------------------------------------------- note de cadrage
PAGES.cadrage = V => {
  const L = V.L; const c = L.pj.cad; const lock = c.state === 'Validée'; const is = PJ.cadIssues(L);
  const objs = PJ.OBJ.map(([id, t]) => `<li><label class="pj-chk"><input type="checkbox" data-c="obj" data-x="${id}" ${c.obj[id] ? 'checked' : ''} ${lock ? 'disabled' : ''}><span><b>${id}</b> ${esc(t)}</span></label></li>`).join('');
  const scope = PJ.SCOPE.map(([id, t]) => `<tr><th scope="row">${id}</th><td>${esc(t)}</td><td>${sel([['in', 'Dans le périmètre'], ['out', 'Hors périmètre']], c.scope[id], `data-c="scope" data-x="${id}" aria-label="Périmètre ${id}" ${lock ? 'disabled' : ''}`, 'À classer')}</td></tr>`).join('');
  return head('Note de cadrage', 'Ce que le projet doit produire, jusqu\'où il va, sous quelles contraintes, et qui décide.', `${pill(c.state, lock ? 'ok' : 'warn')}${lock ? btn('Rouvrir', 'cadReopen', { i: 'undo' }) : btn('Soumettre au sponsor', 'cadSubmit', { pri: true, i: 'send' })}`) +
    card('Contexte', `<p>La billetterie en ligne (application, base PostgreSQL de 11 Go, 59 Go de médias) tourne sur deux VM de la salle technique du stade. Les travaux de rénovation des tribunes imposent la mise hors tension de la salle le <b>1<sup>er</sup> février 2027</b>. Ondalis héberge déjà le site vitrine ; la direction a retenu son datacenter.</p><div class="pj-duo"><div><h3>Source</h3><p><code>bil-app01</code>, <code>bil-db01</code> (VM 121 et 122, pve-stade), public 203.0.113.20</p></div><div><h3>Cible</h3><p><code>bil-app11</code>, <code>bil-db11</code> (VM 221 et 222, pve-dc1), public 198.51.100.20, sortie 198.51.100.21</p></div></div>`) +
    `<div class="pj-g2">${card('Objectifs', `<p class="pj-note">Ne garde que des objectifs vérifiables : un résultat observable, un seuil ou une échéance.</p><ul class="pj-list">${objs}</ul>`)}
    ${card('Contraintes', `<div class="pj-form"><label class="pj-f"><span>Date butoir</span><input type="date" value="${esc(c.cons.deadline)}" data-c="cons" data-x="deadline" ${lock ? 'disabled' : ''}></label><label class="pj-f"><span>Interruption maximale de la vente (heures)</span><input type="number" min="0" step="1" value="${esc(c.cons.maxDown)}" data-c="cons" data-x="maxDown" ${lock ? 'disabled' : ''}></label><label class="pj-f"><span>Budget (€ HT)</span><input type="number" min="0" step="100" value="${esc(c.cons.budget)}" data-c="cons" data-x="budget" ${lock ? 'disabled' : ''}></label></div><p class="pj-note">Sources : comité de lancement du 9 décembre, direction commerciale (Thomas), calendrier des travaux du stade.</p>`)}</div>` +
    card('Périmètre', `<div class="pj-tw"><table class="pj-t"><thead><tr><th scope="col">#</th><th scope="col">Élément</th><th scope="col">Classement</th></tr></thead><tbody>${scope}</tbody></table></div>`) +
    card('Contrôles avant soumission', `${issues(is, 'Note complète : prête pour la validation du sponsor.')}<p class="pj-note">La soumission vérifie aussi le registre des parties prenantes et la matrice RACI : on ne valide pas un cadrage dont on ignore qui décide.</p>`);
};

// ---------------------------------------------------------------- parties prenantes
function mendelowSVG(L) {
  const pos = { forte: 0, faible: 1 }, posI = { faible: 0, fort: 1 }; const cells = {};
  for (const s of L.pj.sh) { if (!s.inf || !s.int) continue; const k = pos[s.inf] + '-' + posI[s.int]; (cells[k] = cells[k] || []).push(s.n); }
  const q = [['0-0', 'Satisfaire', 30, 24], ['0-1', 'Gérer étroitement', 230, 24], ['1-0', 'Surveiller', 30, 134], ['1-1', 'Informer', 230, 134]];
  return `<svg class="pj-mend" viewBox="0 0 440 250" role="img" aria-label="Grille influence et intérêt"><text x="220" y="246" class="ax">Intérêt pour le projet →</text><text x="12" y="130" class="ax" transform="rotate(-90 12 130)">Influence →</text>
    ${q.map(([k, t, x, y]) => `<g><rect x="${x}" y="${y}" width="190" height="100" rx="10" class="q q${k.replace('-', '')}"/><text x="${x + 10}" y="${y + 18}" class="qt">${t}</text>${(cells[k] || []).slice(0, 5).map((n, i) => `<text x="${x + 10}" y="${y + 38 + i * 13}" class="qn">${esc(n)}</text>`).join('')}</g>`).join('')}</svg>`;
}
PAGES.parties = V => {
  const L = V.L; const pool = PJ.SH_POOL.filter(p => !L.pj.sh.some(s => s.id === p[0]));
  const rows = L.pj.sh.map(s => `<tr><th scope="row">${esc(s.n)}</th><td>${esc(s.r)}</td><td>${sel([['forte', 'Forte'], ['faible', 'Faible']], s.inf, `data-c="sh" data-x="${s.id}|inf" aria-label="Influence de ${esc(s.n)}"`)}</td><td>${sel([['fort', 'Fort'], ['faible', 'Faible']], s.int, `data-c="sh" data-x="${s.id}|int" aria-label="Intérêt de ${esc(s.n)}"`)}</td><td>${sel(PJ.STRATS, s.strat, `data-c="sh" data-x="${s.id}|strat" aria-label="Stratégie pour ${esc(s.n)}"`)}</td><td>${ibtn('x', 'shDel', s.id, 'Retirer ' + s.n)}</td></tr>`).join('');
  return head('Parties prenantes', 'Toute personne ou organisation qui peut influencer le projet, ou qui en subira les effets.') +
    card('Registre', `<div class="pj-tw"><table class="pj-t"><thead><tr><th scope="col">Nom</th><th scope="col">Rôle</th><th scope="col">Influence</th><th scope="col">Intérêt</th><th scope="col">Stratégie</th><th scope="col"><span class="pj-sr">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="pj-inline"><label class="pj-f"><span>Ajouter depuis l'annuaire</span>${sel(pool.map(p => [p[0], `${p[1]} — ${p[2]}`]), (V.ui.f.sh || {}).add, 'data-k="sh|add" aria-label="Contact de l\'annuaire"', 'Choisir…')}</label>${btn('Ajouter', 'shAdd', { i: 'plus' })}</div>`) +
    `<div class="pj-g2">${card('Grille influence / intérêt', mendelowSVG(L))}${card('Contrôles', issues(PJ.shIssues(L), 'Registre complet et cohérent.') + '<p class="pj-note">Grille de Mendelow : la stratégie découle du quadrant. On ne « gère étroitement » pas tout le monde, faute de temps ; on n\'oublie personne qui peut bloquer.</p>')}</div>`;
};

// ---------------------------------------------------------------- RACI
PAGES.raci = V => {
  const L = V.L; const ppl = PJ.PEOPLE; const is = PJ.raciIssues(L); const bad = new Set(is.map(x => x.a));
  const rows = PJ.ACTS.map(([aid, t]) => `<tr class="${bad.has(aid) ? 'bad' : ''}"><th scope="row"><b>${aid}</b> ${esc(t)}</th>${ppl.map(([pid, pn]) => { const v = (L.pj.raci[aid] || {})[pid] || ''; return `<td class="rc rc-${v.replace('/', '')}">${sel(['R', 'A', 'A/R', 'C', 'I'], v, `data-c="raci" data-x="${aid}|${pid}" aria-label="${esc(t)} — ${esc(pn)}"`, '·')}</td>`; }).join('')}</tr>`).join('');
  return head('Matrice RACI', 'Pour chaque activité : qui réalise (R), qui rend des comptes et tranche (A), qui est consulté (C), qui est informé (I).') +
    card('', `<div class="pj-tw"><table class="pj-t pj-raci"><thead><tr><th scope="col">Activité</th>${ppl.map(p => `<th scope="col" title="${esc(p[2])}">${esc(p[1])}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
      <div class="pj-legend"><span class="rc-R">R réalise</span><span class="rc-A">A rend des comptes</span><span class="rc-AR">A/R les deux</span><span class="rc-C">C consulté</span><span class="rc-I">I informé</span></div>`) +
    card('Contrôles', issues(is, 'Une seule personne « A » et au moins un « R » partout : la matrice est exploitable.') + '<p class="pj-note">Règles appliquées : exactement une « A » par ligne ; au moins un « R » ; l\'autorité ne se délègue pas à un prestataire ; le GO/NO-GO revient au sponsor ; la recette est prononcée par le métier.</p>');
};

// ---------------------------------------------------------------- planning (méthode du chemin critique + Gantt)
function ganttSVG(L, p) {
  const tasks = L.pj.plan.tasks; const end = Math.max(32, p.end + 1); const W = 760, x0 = 170, cw = (W - x0 - 10) / end, rh = 22, H = 36 + tasks.length * rh;
  const crit = !!L.pj.ui.crit; const base = L.pj.plan.base;
  let s = `<svg class="pj-gantt" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagramme de Gantt du projet">`;
  for (let k = 0; k <= end; k += 5) { const x = x0 + k * cw; s += `<line x1="${x}" y1="22" x2="${x}" y2="${H}" class="gl"/><text x="${x + 2}" y="14" class="gd">${fdate(PJ.workday(k)).slice(0, 5)}</text>`; }
  const dl = (() => { let k = 0; while (PJ.workday(k) <= '2027-01-07') k++; return k; })(); s += `<line x1="${x0 + dl * cw}" y1="18" x2="${x0 + dl * cw}" y2="${H}" class="dl"/><text x="${x0 + dl * cw + 3}" y="${H - 4}" class="dlt">GO/NO-GO au plus tard</text>`;
  tasks.forEach((t, i) => {
    const r = p.r[t.id]; const y = 28 + i * rh; const c = crit && r.crit ? 'crit' : '';
    s += `<text x="6" y="${y + 13}" class="gn ${c}">${esc(t.id)} ${esc(t.n.length > 24 ? t.n.slice(0, 23) + '…' : t.n)}</text>`;
    if (t.d === 0) { const x = x0 + r.es * cw; s += `<path d="M${x} ${y + 3}l7 7-7 7-7-7z" class="ms ${c}"><title>${esc(t.n)} : ${fdate(r.end)}</title></path>`; }
    else { s += `<rect x="${x0 + r.es * cw}" y="${y + 4}" width="${Math.max(2, t.d * cw)}" height="13" rx="3" class="bar ${c}"><title>${esc(t.n)} : ${fdate(r.start)} → ${fdate(r.end)}, marge ${r.fl} j</title></rect>`; if (r.fl > 0) s += `<rect x="${x0 + r.ef * cw}" y="${y + 9}" width="${r.fl * cw}" height="3" class="fl"/>`; }
    if (base && base[t.id] && base[t.id] !== r.end) s += `<circle cx="${x0 + (r.ef) * cw + 6}" cy="${y + 10}" r="3" class="bl"><title>Référence : ${fdate(base[t.id])}</title></circle>`;
  });
  return s + '</svg>';
}
PAGES.planning = V => {
  const L = V.L; const p = PJ.plan(L); const tasks = L.pj.plan.tasks; const ids = tasks.map(t => t.id);
  const right = `${btn(L.pj.ui.crit ? 'Masquer le chemin critique' : 'Afficher le chemin critique', 'crit', { i: 'gantt', cls: L.pj.ui.crit ? 'on' : '' })}${btn('Enregistrer la référence', 'planBase', { pri: true, i: 'flag', dis: !!p.cycle })}`;
  const rows = tasks.map(t => {
    const r = p.cycle ? null : p.r[t.id]; const deps = t.deps.map(d => `<span class="pj-chip">${esc(d)}<button type="button" data-a="depDel" data-x="${t.id}|${d}" aria-label="Retirer la dépendance ${d} → ${t.id}">×</button></span>`).join('');
    const addable = ids.filter(x => x !== t.id && !t.deps.includes(x));
    return `<tr class="${r && r.crit && L.pj.ui.crit ? 'crit' : ''}"><th scope="row"><button type="button" class="pj-lk" data-go="planning/${t.id}">${t.id}</button></th><td>${esc(t.n)}${t.lock ? `<small class="pj-lock">${esc(t.lock)}</small>` : ''}</td><td>${esc(t.lot)}</td><td class="num">${t.d ? t.d + ' j' : 'jalon'}</td><td><div class="pj-deps">${deps || '<i>aucun</i>'}<span class="pj-depadd">${sel(addable, (V.ui.f['dep_' + t.id] || {}).v, `data-k="dep_${t.id}|v" aria-label="Ajouter un prédécesseur à ${t.id}"`, '+')}${(V.ui.f['dep_' + t.id] || {}).v ? btn('', 'depAdd', { x: t.id, i: 'plus', title: 'Ajouter le prédécesseur' }) : ''}</span></div></td><td>${r ? fdate(r.start) : '—'}</td><td>${r ? fdate(r.end) : '—'}</td><td class="num">${r ? (r.fl === 0 ? '<b class="pj-crit">0</b>' : r.fl + ' j') : '—'}</td></tr>`;
  }).join('');
  const fb = sel(PJ.SATURDAYS.map(d => [d, `Nuit du ${fdate(d)}${PJ.MATCHES.includes(d) ? ' — match à domicile' : ''}`]), L.pj.plan.fallback, 'data-c="fallback" aria-label="Nuit de repli"', 'Aucune');
  return head('Planning', 'Jours ouvrés à partir du lundi 7 décembre 2026 (25 décembre et 1<sup>er</sup> janvier fériés). Liens fin-début. Les durées sont les estimations de l\'équipe : on corrige la logique, pas les chiffres.', right) +
    (p.cycle ? ban('ko', `<b>Planning non calculable.</b> Dépendance circulaire : ${esc(p.cycle.join(' → '))}. Une tâche ne peut pas attendre sa propre fin.`) : '') +
    `<div class="pj-kpis">${kpi('Comité GO/NO-GO (T10)', p.cycle ? '—' : fdate(p.r.T10.end), 'au plus tard le 07/01/2027', !p.cycle && p.r.T10.end <= '2027-01-07' ? 'ok' : 'ko')}${kpi('Fin du projet (T13)', p.cycle ? '—' : fdate(p.r.T13.end), 'clôture après hypercare')}${kpi('Tâches critiques', p.cycle ? '—' : String(Object.values(p.r).filter(x => x.crit).length), 'marge totale nulle')}${kpi('Référence', L.pj.plan.base ? 'enregistrée' : 'aucune', L.pj.plan.base ? 'écarts signalés par un point' : 'à enregistrer après correction', L.pj.plan.base ? 'ok' : 'warn')}</div>` +
    (p.cycle ? '' : card('Diagramme de Gantt', ganttSVG(L, p) + '<p class="pj-note">Barre fine grise : marge totale disponible. Losange : jalon. En rouge (chemin critique affiché) : tout retard sur ces tâches décale la fin.</p>')) +
    card('Tâches et dépendances', `<div class="pj-tw"><table class="pj-t pj-plan"><thead><tr><th scope="col">#</th><th scope="col">Tâche</th><th scope="col">Lot</th><th scope="col">Durée</th><th scope="col">Prédécesseurs</th><th scope="col">Début</th><th scope="col">Fin</th><th scope="col">Marge</th></tr></thead><tbody>${rows}</tbody></table></div>`) +
    card('Nuit de repli', `<div class="pj-inline"><label class="pj-f"><span>Second créneau réservé auprès d'Ondalis et de l'équipe</span>${fb}</label></div><p class="pj-note">Calendrier des matchs à domicile : ${PJ.MATCHES.map(fdate).join(', ')}. Une bascule ne se tente pas la veille d'un pic de ventes. Un projet de bascule sans créneau de repli n'a pas de plan B : il a un espoir.</p>`);
};

// ---------------------------------------------------------------- registre des risques
function heatSVG(L) {
  const by = {}; for (const r of L.pj.risks) (by[r.p + '-' + r.i] = by[r.p + '-' + r.i] || []).push(r.id);
  let s = '<svg class="pj-heat" viewBox="0 0 300 300" role="img" aria-label="Carte des risques probabilité par impact">';
  for (let p = 1; p <= 5; p++) for (let i = 1; i <= 5; i++) { const x = 40 + (i - 1) * 50, y = 250 - p * 50; const sc = p * i; s += `<rect x="${x}" y="${y}" width="48" height="48" rx="6" class="h ${sc >= 15 ? 'c' : sc >= 12 ? 'e' : sc >= 6 ? 'm' : 'f'}"/>${(by[p + '-' + i] || []).map((id, k) => `<text x="${x + 24}" y="${y + 20 + k * 14}" class="hr">${id}</text>`).join('')}`; }
  for (let k = 1; k <= 5; k++) s += `<text x="${40 + (k - 1) * 50 + 24}" y="270" class="hx">${k}</text><text x="28" y="${250 - k * 50 + 29}" class="hx">${k}</text>`;
  return s + '<text x="165" y="292" class="ha">Impact →</text><text x="12" y="150" class="ha" transform="rotate(-90 12 150)">Probabilité →</text></svg>';
}
PAGES.risques = V => {
  const L = V.L; const is = PJ.riskIssues(L); const bad = new Set(is.map(x => x.id));
  const rows = L.pj.risks.map(r => { const def = PJ.RISKS.find(x => x[0] === r.id); const sc = PJ.score(r); const lv = PJ.level(sc);
    return `<tr class="${bad.has(r.id) ? 'bad' : ''}"><th scope="row"><button type="button" class="pj-lk" data-go="risques/${r.id}">${r.id}</button></th><td>${esc(r.t)}</td><td>${sel([1, 2, 3, 4, 5], r.p, `data-c="risk" data-x="${r.id}|p" aria-label="Probabilité ${r.id}"`, null)}</td><td>${sel([1, 2, 3, 4, 5], r.i, `data-c="risk" data-x="${r.id}|i" aria-label="Impact ${r.id}"`, null)}</td><td><span class="pj-sc ${({ critique: 'c', 'élevé': 'e', 'modéré': 'm', faible: 'f' })[lv]}">${sc} · ${lv}</span></td><td>${sel(['Éviter', 'Réduire', 'Transférer', 'Accepter'], r.strat, `data-c="risk" data-x="${r.id}|strat" aria-label="Stratégie ${r.id}"`)}</td><td>${sel(def[7].map(o => o[0]), r.parade, `data-c="risk" data-x="${r.id}|parade" aria-label="Parade ${r.id}"`, 'Aucune')}</td><td>${sel(PEOPLE_OPTS, r.owner, `data-c="risk" data-x="${r.id}|owner" aria-label="Propriétaire ${r.id}"`)}</td></tr>`; }).join('');
  return head('Registre des risques', 'Criticité = probabilité × impact (échelles de 1 à 5). À partir de 12, un risque exige une parade efficace, une stratégie active et un propriétaire nommé.') +
    card('', `<div class="pj-tw"><table class="pj-t pj-risk"><thead><tr><th scope="col">#</th><th scope="col">Risque</th><th scope="col">P</th><th scope="col">I</th><th scope="col">Criticité</th><th scope="col">Stratégie</th><th scope="col">Parade</th><th scope="col">Propriétaire</th></tr></thead><tbody>${rows}</tbody></table></div>`) +
    `<div class="pj-g2">${card('Carte des risques', heatSVG(L))}${card('Contrôles', issues(is, 'Tous les risques élevés et critiques sont traités.') + '<p class="pj-note">Éviter : supprimer la cause (changer de date). Réduire : baisser la probabilité ou l\'impact (répéter, tester). Transférer : contrat, assurance, pénalités. Accepter : seulement pour un risque faible, en connaissance de cause.</p>')}</div>`;
};

// ---------------------------------------------------------------- budget et charge
PAGES.budget = V => {
  const L = V.L; const B = PJ.budget(L); const wx = L.pj.bud.weather; const arb = L.pj.bud.arb;
  const rows = B.lots.map(l => { const def = PJ.LOTS.find(x => x[0] === l.id); return `<tr><th scope="row">${l.id}</th><td>${esc(l.n)}<small class="pj-decl">${ic('info')}${esc(def[5])}</small></td><td class="num">${eur(l.b)}</td><td class="num">${eur(l.c)}</td><td class="num"><input type="number" min="0" step="10" value="${l.raf}" data-c="raf" data-x="${l.id}" aria-label="Reste à faire ${l.id}" class="pj-num"></td><td class="num"><b>${eur(l.eac)}</b></td><td class="num ${l.gap > 0 ? 'neg' : 'pos'}">${l.gap > 0 ? '+' : ''}${eur(l.gap)}</td></tr>`; }).join('');
  return head('Budget et charge', 'Estimation à terminaison (EAC) = consommé + reste à faire. Le reste à faire se reprend à chaque comité à partir des charges déclarées, jamais par simple différence avec le budget.') +
    `<div class="pj-kpis">${kpi('Budget', eur(B.b))}${kpi('Consommé', eur(B.c), Math.round(100 * B.c / B.b) + ' % du budget')}${kpi('Estimation à terminaison', eur(B.eac), '', B.gap > PJ.PROV ? 'ko' : B.gap > 0 ? 'warn' : 'ok')}${kpi('Écart', (B.gap > 0 ? '+' : '') + eur(B.gap), `provision pour risques : ${eur(PJ.PROV)}`, B.gap > PJ.PROV ? 'ko' : B.gap > 0 ? 'warn' : 'ok')}</div>` +
    card('Lots', `<div class="pj-tw"><table class="pj-t"><thead><tr><th scope="col">#</th><th scope="col">Lot</th><th scope="col">Budget</th><th scope="col">Consommé</th><th scope="col">Reste à faire</th><th scope="col">EAC</th><th scope="col">Écart</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row" colspan="2">Total</th><td class="num">${eur(B.b)}</td><td class="num">${eur(B.c)}</td><td class="num">${eur(B.eac - B.c)}</td><td class="num"><b>${eur(B.eac)}</b></td><td class="num ${B.gap > 0 ? 'neg' : 'pos'}">${B.gap > 0 ? '+' : ''}${eur(B.gap)}</td></tr></tfoot></table></div>`) +
    `<div class="pj-g2">${card('Arbitrage', arb ? ban('ok', `Arbitrage consigné : ${esc(PJ.ARBS.find(x => x[0] === arb.opt)[1])} (${eur(arb.amount)}).`) : B.gap > 0 ? `<fieldset class="pj-radios"><legend>Dépassement de ${eur(B.gap)} : que proposes-tu au comité ?</legend>${PJ.ARBS.map(([k, t]) => `<label><input type="radio" name="arb" value="${k}" data-k="arb|opt" ${(V.ui.f.arb || {}).opt === k ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</fieldset>${btn('Consigner l\'arbitrage', 'arb', { pri: true, i: 'gavel' })}` : '<p class="pj-note">Pas de dépassement : rien à arbitrer.</p>')}
    ${card('Météo du comité', `<div class="pj-form">${[['delai', 'Délai'], ['cout', 'Coût'], ['perimetre', 'Périmètre'], ['risques', 'Risques']].map(([k, t]) => `<label class="pj-f"><span>${t}</span>${sel([['vert', 'Vert : conforme'], ['orange', 'Orange : écart maîtrisé'], ['rouge', 'Rouge : décision requise']], wx[k], `data-c="wx" data-x="${k}" aria-label="Météo ${t}"`, null)}</label>`).join('')}</div><p class="pj-note">Vert : dans le budget. Orange : dépassement couvert par la provision. Rouge : il faut une décision du sponsor (plus de budget, moins de périmètre ou plus de délai).</p>`)}</div>`;
};

// ---------------------------------------------------------------- comités de pilotage et GO/NO-GO
const COPILS = [
  { d: '2026-12-09', t: 'Comité de lancement', ind: 'Budget voté 38 000 € HT, provision 3 800 €. Cadrage à valider.', w: ['vert', 'vert', 'vert', 'orange'] },
  { d: '2026-12-21', t: 'Comité de pilotage n°2', ind: 'Commande des VM confirmée. Inventaire des dépendances : 4 flux sortants, 2 flux entrants identifiés.', w: ['vert', 'vert', 'vert', 'orange'] },
  { d: '2027-01-07', t: 'Comité GO/NO-GO', ind: 'Répétition générale du 6 janvier, runbook minuté, budget à jour, décision de bascule.', w: null },
];
function goForm(V, n) {
  const L = V.L; const g = L.pj.go[n]; if (!g) return ban('info', 'Ce GO/NO-GO sera ouvert quand le second créneau sera confirmé.');
  const cs = PJ.goCrits(L, n); const f = V.ui.f['go_' + n] || {};
  const rows = cs.map(id => { const t = (PJ.GOCRIT.find(c => c[0] === id) || [])[1]; const ev = PJ.goEvidence(L, n, id); return `<tr><th scope="row">${id}</th><td>${esc(t)}</td><td>${ev ? pill('preuve disponible', 'ok') : pill('aucune preuve', 'ko')}</td><td>${g.dec ? (g.crit[id] === 'ok' ? 'Satisfait' : g.crit[id] === 'ko' ? 'Non satisfait' : '—') : sel([['ok', 'Satisfait'], ['ko', 'Non satisfait']], g.crit[id], `data-c="goCrit" data-x="${n}|${id}" aria-label="Statut ${id}"`, 'À évaluer')}</td></tr>`; }).join('');
  const evid = { C1: 'Mesures de la répétition (pg_dump, pg_restore) et durées du runbook', C2: 'Plan de retour arrière « testé » (aller-retour DNS)', C3: 'Appels sortants vers api.monetis.eu observés depuis la cible', C4: 'Case « équipe confirmée »', C5: 'Cinq messages planifiés', C6: 'Calendrier des matchs', C7: 'Réponse « allowlisted » de /v2/merchants/AUR001/ping depuis bil-app11, cette nuit' };
  const canAdd = n === 'n2' && !g.extra.includes('C7') && !g.dec;
  return `<p class="pj-note">${esc(nightLabel(n))} · décision attendue à 22 h 30 (fenêtre 23 h 00 – 6 h 00, réouverture au plus tard à 3 h 00).</p>
    <div class="pj-tw"><table class="pj-t"><thead><tr><th scope="col">#</th><th scope="col">Critère</th><th scope="col">Preuve dans l'outil ou sur l'infrastructure</th><th scope="col">Statut</th></tr></thead><tbody>${rows}</tbody></table></div>
    <details class="pj-det"><summary>D'où viennent les preuves ?</summary><ul>${cs.map(id => `<li><b>${id}</b> : ${esc(evid[id] || '')}</li>`).join('')}</ul></details>
    ${canAdd ? `<div class="pj-inline">${ban('warn', 'Retour d\'expérience de la nuit 1 : le flux de paiement avait été « testé » par un simple point de santé, sans authentification.')}${btn('Ajouter le critère C7', 'goAdd', { x: n + '|C7', i: 'plus' })}</div>` : ''}
    ${g.dec ? ban(g.dec === 'GO' ? 'ok' : 'ko', `<b>${esc(g.dec)}</b> consigné par ${esc(who(g.by))}${g.note ? ' — ' + esc(g.note) : ''}.`) : `<div class="pj-form pj-goform"><label class="pj-chk"><input type="checkbox" data-c="goTeam" data-x="${n}" ${g.team ? 'checked' : ''}><span>Équipe de nuit confirmée (Quentin, Sofiane, Léa, astreinte Ondalis), suppléants désignés</span></label>
      <fieldset class="pj-radios pj-row"><legend>Décision</legend>${['GO', 'NO-GO'].map(d => `<label><input type="radio" name="dec_${n}" value="${d}" data-k="go_${n}|dec" ${f.dec === d ? 'checked' : ''}><span>${d}</span></label>`).join('')}</fieldset>
      <label class="pj-f"><span>Décideur</span>${sel(PEOPLE_OPTS, f.by, `data-k="go_${n}|by" aria-label="Décideur"`)}</label>
      <label class="pj-f pj-wide"><span>Motif ou conditions</span><input type="text" data-k="go_${n}|note" value="${esc(f.note || '')}" placeholder="Ce qui fonde la décision, en une phrase"></label>
      ${btn('Consigner la décision', 'goDecide', { x: n, pri: true, i: 'gavel' })}</div>`}`;
}
PAGES.copil = V => {
  const L = V.L; const n = V.ui.tab || (L.pj.go.n2 ? 'n2' : 'n1');
  const hist = COPILS.map(c => `<li><time>${fdate(c.d)}</time><div><b>${esc(c.t)}</b><p>${esc(c.ind)}</p>${c.w ? `<div class="pj-wxs sm">${['Délai', 'Coût', 'Périmètre', 'Risques'].map((t, i) => `<div><small>${t}</small>${weatherDot(c.w[i])}</div>`).join('')}</div>` : ''}</div></li>`).join('');
  return head('Comités et GO/NO-GO', 'Le comité de pilotage tranche ; l\'outil garde la trace de qui a décidé quoi, quand, et sur quelles preuves.') +
    card('GO/NO-GO', `<div class="pj-tabs" role="tablist">${['n1', 'n2'].map(k => `<button type="button" role="tab" class="${n === k ? 'on' : ''}" aria-selected="${n === k}" data-a="goTab" data-x="${k}">${esc(nightLabel(k))}${L.pj.go[k] && L.pj.go[k].dec ? ' · ' + esc(L.pj.go[k].dec) : ''}</button>`).join('')}</div><div role="tabpanel">${goForm(V, n)}</div>`) +
    `<div class="pj-g2">${card('Comités', `<ol class="pj-tl">${hist}</ol>`)}${card('Journal des décisions', `<ul class="pj-dec">${L.pj.decisions.slice().reverse().map(d => `<li><time>${fdate(String(d.at).slice(0, 10))}</time><span>${esc(d.t)}</span><small>${esc(who(d.by))}</small></li>`).join('')}</ul>`)}</div>`;
};

// ---------------------------------------------------------------- runbook de bascule
function nightSVG(L) {
  const T = PJ.rbTimes(L); const s0 = PJ.RB_START, s1 = Math.max(30 * 60, T.end); const W = 760, x0 = 20, sc = (W - 40) / (s1 - s0);
  const X = m => x0 + (m - s0) * sc; let s = `<svg class="pj-night" viewBox="0 0 ${W} 92" role="img" aria-label="Frise de la nuit de bascule">`;
  for (let h = 23; h <= 30; h++) s += `<line x1="${X(h * 60)}" y1="14" x2="${X(h * 60)}" y2="70" class="hl"/><text x="${X(h * 60)}" y="10" class="ht">${PJ.mm(h * 60).slice(0, 2)} h</text>`;
  s += `<rect x="${X(23 * 60)}" y="18" width="${X(30 * 60) - X(23 * 60)}" height="46" rx="6" class="win"/>`;
  for (const st of L.pj.rb) { const t = T.by[st.id]; s += `<rect x="${X(t.start)}" y="${st.kind === 'gonogo' ? 22 : 30}" width="${Math.max(1.5, X(t.end) - X(t.start) - 1)}" height="${st.kind === 'gonogo' ? 38 : 22}" rx="3" class="st ${st.kind} ${st.pnr ? 'pnr' : ''}"><title>${esc(st.id)} ${esc(st.t)} : ${PJ.mm(t.start)} → ${PJ.mm(t.end)}</title></rect>`; }
  const pn = PJ.pnrClock(L); const lim = PJ.decisionLimit(L);
  if (pn != null) s += `<line x1="${X(pn)}" y1="14" x2="${X(pn)}" y2="78" class="pnrl"/><text x="${X(pn) + 3}" y="88" class="pnrt">Point de non-retour ${PJ.mm(pn)}</text>`;
  if (lim != null) s += `<line x1="${X(lim)}" y1="14" x2="${X(lim)}" y2="78" class="liml"/><text x="${X(lim) - 3}" y="88" class="limt" text-anchor="end">Décision de retour arrière au plus tard ${PJ.mm(lim)}</text>`;
  return s + '</svg>';
}
PAGES.bascule = V => {
  const L = V.L; const T = PJ.rbTimes(L); const is = PJ.rbIssues(L); const bad = new Set(is.map(x => x.id)); const meas = L.w.meas || {};
  const live = L.w.phase === 'night1' || L.w.phase === 'night2';
  const rows = L.pj.rb.map((s, i) => { const t = T.by[s.id]; const m = s.id === 'S7' && meas.dump ? Math.ceil(meas.dump / 60) + ' min' : s.id === 'S9' && meas.restore ? Math.ceil(meas.restore / 60) + ' min' : '';
    const st = PJ.LIVE[s.id] ? (PJ.LIVE[s.id](L) ? pill('fait', 'ok') : pill('à faire', 'off')) : '<span class="pj-dim">manuel</span>';
    return `<tr class="${s.pnr ? 'pnr' : ''} ${s.kind} ${bad.has(s.id) ? 'bad' : ''}"><td class="pj-ord">${ibtn('up', 'rbUp', s.id, 'Monter ' + s.id, i === 0)}${ibtn('down', 'rbDown', s.id, 'Descendre ' + s.id, i === L.pj.rb.length - 1)}</td><th scope="row"><button type="button" class="pj-lk" data-go="bascule/${s.id}">${s.id}</button></th><td class="num"><time>${PJ.mm(t.start)}</time></td><td><input type="number" min="1" max="240" value="${s.dur}" data-c="rb" data-x="${s.id}|dur" class="pj-num sm" aria-label="Durée ${s.id} en minutes"></td><td class="num pj-dim">${m}</td><td>${s.kind === 'gonogo' ? '<b>GO/NO-GO</b> · ' : ''}${esc(s.t)}</td><td>${sel(PEOPLE_OPTS, s.owner, `data-c="rb" data-x="${s.id}|owner" aria-label="Responsable ${s.id}"`)}</td><td><input type="text" value="${esc(s.crit)}" data-c="rb" data-x="${s.id}|crit" aria-label="Critère de succès ${s.id}" placeholder="Critère vérifiable"></td><td><label class="pj-pnr"><input type="radio" name="pnr" data-c="pnr" data-x="${s.id}" ${s.pnr ? 'checked' : ''} aria-label="Point de non-retour sur ${s.id}"><span>PNR</span></label></td>${live ? `<td>${st}</td>` : ''}</tr>`; }).join('');
  const pn = PJ.pnrClock(L), lim = PJ.decisionLimit(L);
  return head('Runbook de bascule', `${esc(nightLabel(nightOf(L)))} · départ 22 h 30. Chaque étape : une durée mesurée, un responsable, un critère de succès que l'on peut constater.`, live ? pill('suivi en direct', 'info') : '') +
    `<div class="pj-kpis">${kpi('Réouverture prévue', T.by.S15 ? PJ.mm(T.by.S15.start) : '—', 'au plus tard 03:00', T.by.S15 && T.by.S15.start <= 27 * 60 ? 'ok' : 'ko')}${kpi('Point de non-retour', pn != null ? PJ.mm(pn) : 'non placé', '', pn != null ? 'ok' : 'warn')}${kpi('Décision de retour arrière', lim != null ? 'avant ' + PJ.mm(lim) : '—', `durée du retour arrière : ${PJ.backDur()} min`)}${kpi('Fin du runbook', PJ.mm(T.end), 'fenêtre jusqu\'à 06:00', T.end <= 30 * 60 ? 'ok' : 'ko')}</div>` +
    card('Frise de la nuit', nightSVG(L)) +
    card('Étapes', `<div class="pj-tw"><table class="pj-t pj-rb"><thead><tr><th scope="col"><span class="pj-sr">Ordre</span></th><th scope="col">#</th><th scope="col">Heure</th><th scope="col">Durée (min)</th><th scope="col">Mesuré</th><th scope="col">Action</th><th scope="col">Responsable</th><th scope="col">Critère de succès</th><th scope="col">PNR</th>${live ? '<th scope="col">État réel</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>`) +
    card('Contrôles', issues(is, 'Runbook complet : chaque étape est minutée, attribuée et vérifiable.') + '<p class="pj-note">Le point de non-retour est le premier instant où revenir en arrière ferait perdre des données ou exigerait de les rapatrier : ici, la réouverture des ventes sur la cible. L\'heure limite de décision s\'en déduit : PNR moins la durée du retour arrière.</p>');
};

// ---------------------------------------------------------------- retour arrière
PAGES.retour = V => {
  const L = V.L; const b = L.pj.back; const lim = PJ.decisionLimit(L); const pn = PJ.pnrClock(L);
  const steps = b.order.map((id, i) => { const d = PJ.BACK.find(x => x[0] === id); return `<li><span class="pj-ord">${ibtn('up', 'backUp', id, 'Monter ' + id, i === 0)}${ibtn('down', 'backDown', id, 'Descendre ' + id, i === b.order.length - 1)}</span><b>${i + 1}.</b><span>${esc(d[1])}</span><small>${d[2]} min</small></li>`; }).join('');
  const ev = L.w.meas.dnsRound;
  return head('Plan de retour arrière', 'Revenir à l\'état de départ, vite et sans perte, si un déclencheur se produit avant le point de non-retour.', b.tested ? pill('testé', 'ok') : pill('non testé', 'warn')) +
    `<div class="pj-kpis">${kpi('Durée totale', PJ.backDur() + ' min', 'mesurée en répétition')}${kpi('Point de non-retour', pn != null ? PJ.mm(pn) : '—')}${kpi('Décision au plus tard', lim != null ? PJ.mm(lim) : '—', 'PNR − durée du retour arrière', lim != null ? 'ok' : 'warn')}${kpi('Preuve de test', ev ? 'aller-retour DNS' : 'aucune', ev ? TM.long(ev) : 'répétition à faire', ev ? 'ok' : 'warn')}</div>` +
    `<div class="pj-g2">${card('Déclencheurs', `<p class="pj-note">Décidés à froid, avant la nuit : ce sont eux qui déclenchent le retour arrière, pas l'humeur de 2 h du matin.</p><ul class="pj-list">${PJ.TRIGS.map(([id, t]) => `<li><label class="pj-chk"><input type="checkbox" data-c="trig" data-x="${id}" ${b.trig[id] ? 'checked' : ''}><span><b>${id}</b> ${esc(t)}</span></label></li>`).join('')}</ul>`)}
    ${card('Étapes', `<ol class="pj-steps">${steps}</ol>${PJ.backOrderOk(b.order) ? `<p class="pj-okline">${ic('ok')}Ordre sûr.</p>` : ban('warn', 'Ordre risqué : arrêter d\'abord la cible, rouvrir la base source avant ses services, les services avant de lever la maintenance, vérifier en dernier.')}`)}</div>` +
    card('Test', `<p>Un plan de retour arrière qui n'a jamais été joué est une hypothèse. La répétition générale a rejoué le mécanisme DNS, aller puis retour, sur l'enregistrement témoin <code>bascule-test.aurora-sport.fr</code>.</p>${b.tested ? ban('ok', 'Plan marqué testé.') : btn('Marquer comme testé', 'backTest', { pri: true, i: 'check' })}`);
};

// ---------------------------------------------------------------- communication
PAGES.comm = V => {
  const L = V.L; const O = PJ.COMM_OPTS; const errs = new Set(PJ.commIssues(L).map(x => x.split(' :')[0]));
  const rows = L.pj.comm.map(m => { const lock = m.st === 'Envoyé'; return `<tr class="${errs.has(m.id) && m.st !== 'Brouillon' ? 'bad' : ''}"><th scope="row">${m.id}</th><td>${esc(m.t)}</td><td>${sel(O.aud, m.aud, `data-c="comm" data-x="${m.id}|aud" aria-label="Public ${m.id}" ${lock ? 'disabled' : ''}`)}</td><td>${sel(O.canal, m.canal, `data-c="comm" data-x="${m.id}|canal" aria-label="Canal ${m.id}" ${lock ? 'disabled' : ''}`)}</td><td>${sel(O.when, m.when, `data-c="comm" data-x="${m.id}|when" aria-label="Moment ${m.id}" ${lock ? 'disabled' : ''}`)}</td><td>${pill(m.st, m.st === 'Envoyé' ? 'ok' : m.st === 'Planifié' ? 'info' : 'warn')}</td><td>${m.st === 'Brouillon' ? btn('Planifier', 'commPlan', { x: m.id }) : m.st === 'Planifié' ? btn('Envoyer', 'commSend', { x: m.id, i: 'send' }) : `<small>${esc(TM.hm(m.sentAt))}</small>`}</td></tr>`; }).join('');
  const bad = PJ.commIssues(L);
  return head('Plan de communication', 'Qui doit savoir quoi, par quel canal, à quel moment. Un client prévenu tolère une coupure ; un client surpris appelle le Service Desk.') +
    card('Messages', `<div class="pj-tw"><table class="pj-t pj-comm"><thead><tr><th scope="col">#</th><th scope="col">Message</th><th scope="col">Public</th><th scope="col">Canal</th><th scope="col">Moment</th><th scope="col">Statut</th><th scope="col"><span class="pj-sr">Action</span></th></tr></thead><tbody>${rows}</tbody></table></div>`) +
    card('Contrôles', issues(bad.map(x => x.replace(': public', ': le public visé ne convient pas').replace(': canal', ': le canal ne convient pas').replace(': moment', ': le moment ne convient pas')), 'Chaque message vise le bon public, par le bon canal, au bon moment.') + '<p class="pj-note">J-7 pour les clients (le temps de s\'organiser), J-5 pour les partenaires (Monetis traite les déclarations d\'adresse en 48 h ouvrées), J-1 pour le Service Desk, toutes les heures pour le comité pendant la nuit, et l\'annonce de réouverture seulement quand elle est vraie.</p>');
};

// ---------------------------------------------------------------- recette et PV
PAGES.recette = V => {
  const L = V.L; const r = L.pj.rec; const night2 = L.w.phase === 'night2'; const pv = r.pv;
  const rows = PJ.CASES.map(([id, t, sev]) => { const truth = night2 ? PJ.caseTruth(L, id) : '—'; const v = r.res[id] || ''; return `<tr><th scope="row">${id}</th><td>${esc(t)}</td><td>${pill(sev, sev === 'critique' ? 'ko' : sev === 'majeur' ? 'warn' : 'info')}</td><td>${night2 ? pill(truth, truth === 'OK' ? 'ok' : truth === 'KO' ? 'ko' : 'warn') : '<span class="pj-dim">après bascule</span>'}</td><td>${sel(['OK', 'KO', 'Réserve'], v, `data-c="rec" data-x="${id}" aria-label="Résultat ${id}" ${pv ? 'disabled' : ''}`, 'Non joué')}</td><td>${v === 'Réserve' ? `${sel(PEOPLE_OPTS, r.own[id], `data-c="recOwn" data-x="${id}" aria-label="Responsable de la réserve ${id}" ${pv ? 'disabled' : ''}`)} <input type="date" value="${esc(r.due[id] || '')}" data-c="recDue" data-x="${id}" aria-label="Échéance de la réserve ${id}" ${pv ? 'disabled' : ''}>` : ''}</td></tr>`; }).join('');
  const is = night2 ? PJ.recIssues(L) : ['La recette se joue sur la cible, après la bascule.'];
  return head('Recette et procès-verbal', 'La recette fonctionnelle vérifie les parcours métier sur la cible. Le PV la prononce : sans réserve, avec réserves (suivies), ou il la refuse.', pv ? pill('PV signé', 'ok') : pill('en cours', 'warn')) +
    card('Cahier de recette', `<div class="pj-tw"><table class="pj-t"><thead><tr><th scope="col">#</th><th scope="col">Cas</th><th scope="col">Gravité</th><th scope="col">Constat sur l'infrastructure</th><th scope="col">Résultat</th><th scope="col">Réserve : responsable, échéance</th></tr></thead><tbody>${rows}</tbody></table></div>`) +
    `<div class="pj-g2">${card('Contrôles', issues(is, 'Cahier complet, résultats conformes aux constats.'))}
    ${card('Procès-verbal', pv ? `<div class="pj-pv"><p><b>PV de recette — projet BIL-DC</b></p><p>Recette prononcée ${pv.reserves.length ? '<b>avec réserve(s)</b> : ' + pv.reserves.map(esc).join(', ') : 'sans réserve'}, le ${esc(TM.long(pv.at))} à ${esc(TM.hm(pv.at))}.</p><p>Signataire : ${esc(who(pv.by))}.</p></div>` : `<label class="pj-f"><span>Signataire</span>${sel(PEOPLE_OPTS, (V.ui.f.pv || {}).by, 'data-k="pv|by" aria-label="Signataire du PV"')}</label>${btn('Signer le PV', 'pvSign', { pri: true, i: 'sign', dis: !night2 })}<p class="pj-note">Le PV est signé par la personne « A » de l'activité A5 du RACI. Une réserve n'est pas un échec : c'est un écart mineur accepté, avec un responsable et une date.</p>`)}</div>`;
};

// ---------------------------------------------------------------- bilan du projet
PAGES.bilan = V => {
  const L = V.L; const b = L.pj.bilan; const w = L.w; const B = PJ.budget(L); const open = w.mark && w.mark.open;
  const freeze2 = w.phase === 'night2' ? (w.mark['ro_bil-db01'] || null) : null; const down = open && freeze2 ? Math.round((open - freeze2) / 60) : null;
  const ind = [
    ['Date de bascule', '10/01/2027', open ? fdate(TM.iso(open)) : '—', open ? 'warn' : ''],
    ['Interruption de la vente', '4 h au plus', down != null ? `${Math.floor(down / 60)} h ${String(down % 60).padStart(2, '0')}` : '—', down != null && down <= 240 ? 'ok' : ''],
    ['Coût final estimé', eur(PJ.BUDGET), eur(B.final), B.final - PJ.BUDGET > PJ.PROV ? 'ko' : 'warn'],
    ['Retours arrière', '0', L.pj.decisions.some(d => /NO-GO/.test(d.t)) ? '1 (nuit du 9 janvier)' : '0', ''],
    ['Commandes perdues', '0', '0 (comptages identiques)', 'ok'],
  ];
  const sel2 = PJ.LESSONS.map(([id, t, ok, cat]) => `<tr><td><label class="pj-chk"><input type="checkbox" data-c="les" data-x="${id}" ${b.les[id] ? 'checked' : ''} ${b.status ? 'disabled' : ''}><span><b>${id}</b> ${esc(t)}</span></label></td><td>${pill(cat, cat === 'blâme' ? 'ko' : 'info')}</td><td>${b.les[id] ? sel(PEOPLE_OPTS, b.act[id], `data-c="lesAct" data-x="${id}" aria-label="Responsable de l'action ${id}" ${b.status ? 'disabled' : ''}`) : ''}</td></tr>`).join('');
  return head('Bilan du projet', 'Bilan à chaud dans la semaine de la bascule, bilan de clôture après l\'hypercare. On cherche des causes et des actions, jamais des coupables.', b.status ? pill(b.status, 'ok') : '') +
    card('Indicateurs', `<div class="pj-tw"><table class="pj-t"><thead><tr><th scope="col">Indicateur</th><th scope="col">Prévu</th><th scope="col">Réel</th></tr></thead><tbody>${ind.map(([a, p, r, k]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(p)}</td><td>${k ? pill(r, k) : esc(r)}</td></tr>`).join('')}</tbody></table></div>`) +
    card('Enseignements et actions', `<div class="pj-tw"><table class="pj-t"><thead><tr><th scope="col">Enseignement</th><th scope="col">Catégorie</th><th scope="col">Action portée par</th></tr></thead><tbody>${sel2}</tbody></table></div>${issues(PJ.bilanIssues(L), 'Bilan publiable.')}${b.status ? ban('ok', 'Bilan publié : le projet est en hypercare jusqu\'au 31 janvier, clôture au comité suivant.') : btn('Publier le bilan à chaud', 'bilanPub', { pri: true, i: 'flag' })}`);
};

// ---------------------------------------------------------------- journal
PAGES.journal = V => {
  const L = V.L; const j = L.pj.journal;
  return head('Journal', 'Toutes les modifications faites dans l\'outil, horodatées.') + card('', j.length ? `<ol class="pj-jr">${j.map(e => `<li><time>${esc(e.at)}</time><span>${esc(e.t)}</span></li>`).join('')}</ol>` : '<p class="pj-note">Aucune modification pour l\'instant.</p>');
};

// ---------------------------------------------------------------- inventaire des flux
PAGES.flux = V => {
  const L = V.L;
  const rows = PJ.FLOWS.map(([id, path, proto, why, dir]) => { const [k, t] = PJ.flowState(L, id); return `<tr><th scope="row">${id}</th><td><code>${esc(path)}</code></td><td>${esc(proto)}</td><td>${esc(why)}</td><td>${pill(dir, 'info')}</td><td>${pill(k === 'ok' ? 'prouvé' : k === 'warn' ? 'partiel' : k === 'ko' ? 'bloqué' : 'non testé', k)}<small class="pj-decl">${esc(t)}</small></td></tr>`; }).join('');
  return head('Inventaire des flux', 'Chaque échange réseau de la billetterie, dans les deux sens. Un flux oublié ne se voit qu\'au moment où il manque : souvent en pleine nuit, souvent celui d\'un tiers.') +
    card('Flux de la cible', `<div class="pj-tw"><table class="pj-t"><thead><tr><th scope="col">#</th><th scope="col">Chemin</th><th scope="col">Protocole</th><th scope="col">Usage</th><th scope="col">Sens</th><th scope="col">Preuve sur l'infrastructure</th></tr></thead><tbody>${rows}</tbody></table></div>`) +
    `<div class="pj-g2">${card('Comment inventorier', `<ol class="pj-olist"><li>Sur la source, lister les connexions établies et en écoute : <code>ss -tnp</code>, <code>ss -tlnp</code>.</li><li>Lire la configuration de l'application (<code>/etc/billetterie/app.env</code>), les tâches planifiées (<code>systemctl list-timers</code>) et les règles du pare-feu.</li><li>Demander aux tiers ce qu'ils filtrent chez eux : liste blanche d'adresses, certificat client, URL de rappel.</li><li>Pour chaque flux, écrire le test qui le prouve <b>depuis la cible</b>, avec les mêmes identifiants qu'en production.</li></ol>`)}
    ${card('Tester un flux tiers', `<p>Un point de santé public (<code>/health</code>) répond à tout le monde : il prouve que le réseau passe, pas que le partenaire vous accepte.</p><pre class="pj-pre">curl -sS https://api.monetis.eu/v2/health\n{"status":"up"}                       <span>← ne contrôle rien</span>\n\ncurl -sS -H "Authorization: Bearer $(sudo cat /etc/billetterie/psp.token)" \\\n  https://api.monetis.eu/v2/merchants/AUR001/ping\n{"allowlisted":true, …}                 <span>← preuve réelle</span></pre>`)}</div>`;
};

// ---------------------------------------------------------------- hypercare et sortie de l'ancien site
PAGES.hyper = V => {
  const L = V.L; const w = L.w; const open = w.mark && w.mark.open; const served = (w.stats.served || {})['bil-app11'] || 0;
  const rows = PJ.DECOM.map(([id, t, own]) => `<li><label class="pj-chk"><input type="checkbox" data-c="hyper" data-x="${id}" ${L.pj.hyper[id] ? 'checked' : ''}><span><b>${id}</b> ${esc(t)} <small>· ${esc(who(own))}</small></span></label></li>`).join('');
  return head('Hypercare et sortie de l\'ancien site', 'Pendant deux semaines, surveillance renforcée et réactivité maximale ; puis seulement, on démonte ce qui servait de filet.') +
    `<div class="pj-kpis">${kpi('Réouverture', open ? TM.hm(open) : '—', open ? TM.long(open) : 'pas encore', open ? 'ok' : '')}${kpi('Commandes servies par la cible', grp(served), 'depuis la bascule')}${kpi('Requêtes refusées', grp(w.stats.refused || 0), 'maintenance, erreurs, coupures')}${kpi('TTL actuel', ((w.dns.rr.billetterie || [])[0] || {}).ttl ? ((w.dns.rr.billetterie || [])[0].ttl + ' s') : '—', 'à remonter après stabilisation')}</div>` +
    `<div class="pj-g2">${card('Liste de sortie', `<ul class="pj-list">${rows}</ul><p class="pj-note">Chaque case se coche quand l'état le permet : l'outil refuse de supprimer un filet de sécurité trop tôt.</p>`)}
    ${card('Surveillance renforcée', `<ul class="pj-olist"><li>Astreinte doublée les 72 premières heures, point quotidien de 15 minutes avec Léa et Hugo.</li><li>Seuils d'alerte abaissés sur le taux d'erreur 5xx et sur les paiements refusés.</li><li>Comparaison quotidienne des ventes avec la même semaine de la saison précédente.</li><li>Tout incident lié à la bascule est tagué « BIL-DC » pour le bilan de clôture.</li></ul>`)}</div>`;
};

// ---------------------------------------------------------------- méthodes (référentiel de l'outil)
const REF = [
  ['Note de cadrage', 'Elle fixe le pourquoi (contexte), le quoi (objectifs mesurables), le jusqu\'où (périmètre et hors périmètre), le avec quoi (budget, délais, contraintes) et le qui (parties prenantes, gouvernance). Elle est validée par le sponsor avant tout engagement de dépense.'],
  ['Objectif SMART', 'Spécifique, mesurable, atteignable, réaliste, temporellement défini. Test pratique : peut-on dire, à une date donnée, « atteint » ou « pas atteint » sans débat ?'],
  ['Matrice RACI', 'R réalise, A rend des comptes et tranche (une seule personne par activité), C est consulté avant, I est informé après. Une ligne sans A est une décision que personne ne prendra ; deux A, un conflit garanti.'],
  ['Grille influence / intérêt', 'Dite de Mendelow : gérer étroitement (forte, fort), satisfaire (forte, faible), informer (faible, fort), surveiller (faible, faible). Elle dit où mettre son temps de communication.'],
  ['Chemin critique', 'Suite de tâches dont la marge totale est nulle : tout retard s\'y reporte sur la date de fin. Pour gagner du temps on agit sur ce chemin : supprimer une dépendance artificielle (chevauchement), ajouter des ressources, réduire le contenu. Raccourcir une tâche hors chemin critique ne sert à rien.'],
  ['Marge totale', 'Retard qu\'une tâche peut prendre sans décaler la fin du projet : date de début au plus tard moins date de début au plus tôt.'],
  ['Planning de référence', 'Photographie validée du planning. On compare le réel à cette référence pour mesurer les écarts ; on ne la modifie qu\'avec une décision de comité.'],
  ['Criticité d\'un risque', 'Probabilité × impact, chacun de 1 à 5. Stratégies : éviter, réduire, transférer, accepter. Un risque a un propriétaire nommé, qui suit sa parade.'],
  ['Estimation à terminaison', 'EAC = consommé + reste à faire réestimé. Le reste à faire vient des équipes et des fournisseurs, pas d\'une soustraction budget − consommé.'],
  ['Provision pour risques', 'Réserve budgétaire votée avec le projet pour absorber les aléas identifiés. Son utilisation est un arbitrage tracé du comité.'],
  ['Runbook', 'Déroulé minuté de l\'opération : pour chaque étape, heure, durée mesurée, responsable, critère de succès constatable, et ce que l\'on fait si le critère n\'est pas rempli.'],
  ['GO/NO-GO', 'Décision formelle prise par la personne « A » sur des critères définis à l\'avance et démontrés. « On verra sur place » n\'est pas un critère.'],
  ['Point de non-retour', 'Premier instant où revenir en arrière ferait perdre des données ou exigerait une opération de rapatriement. Dans une migration de base, c\'est en général l\'ouverture de la cible aux écritures.'],
  ['Heure limite de décision', 'Point de non-retour moins la durée (mesurée) du retour arrière. Passé cette heure, le retour arrière ne tient plus dans la fenêtre.'],
  ['TTL DNS', 'Durée pendant laquelle un résolveur garde une réponse en cache. Pour basculer vite, on l\'abaisse au moins une durée de l\'ancien TTL avant l\'opération ; on le remonte après stabilisation.'],
  ['Recette et PV', 'La recette vérifie les parcours métier sur la cible ; le procès-verbal la prononce, avec ou sans réserves. Une réserve porte un responsable et une échéance.'],
  ['Fenêtre de maintenance', 'Créneau annoncé pendant lequel le service peut être interrompu. Tout le runbook, retour arrière compris, doit tenir dedans ; ce qui déborde se décide avant, pas pendant.'],
  ['Gel des changements', 'Période autour d\'une opération sensible pendant laquelle aucun autre changement n\'est autorisé sur les systèmes concernés : si quelque chose casse, on sait pourquoi.'],
  ['Hypercare', 'Période de surveillance renforcée qui suit la mise en production. Le démontage de l\'ancien environnement attend sa fin.'],
  ['Retour d\'expérience', 'Revue sans recherche de coupable : faits, causes, actions, responsables, échéances. On corrige le système, pas les personnes.'],
];
PAGES.ref = V => head('Méthodes', 'Les règles appliquées par l\'outil, en une phrase chacune.') + card('', `<dl class="pj-ref">${REF.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`);

// ---------------------------------------------------------------- aperçus de messages (communication)
const PREVIEW = {
  m1: n => `Objet : Billetterie en ligne indisponible la nuit du ${n}\n\nBonjour,\n\nPour améliorer la fiabilité de notre billetterie, nous la transférons vers un nouvel hébergement.\nLa vente en ligne sera fermée la nuit du ${n}, de 23 h à 3 h.\nVos billets déjà achetés restent valables ; aucune action n'est nécessaire de votre part.\n\nMerci de votre compréhension,\nL'équipe Aurora`,
  m2: n => `Fiche réflexe Service Desk — nuit du ${n}\n\n• Symptôme « page de maintenance » entre 23 h et 3 h : normal, répondre avec le message type.\n• Paiement débité sans billet reçu : relever le numéro de commande, escalader à l'astreinte (06 12 34 56 78).\n• Toute autre anomalie après 3 h : ticket P2, catégorie BIL-DC.`,
  m3: n => `Point d'étape [heure] — étape en cours : Sx, écart au runbook : +/- y min, prochaine décision : GO/NO-GO n°2 à 02 h 45.`,
  m4: n => `Objet : Aurora / AUR001 — nouvelle adresse IP sortante\n\nBonjour,\nÀ compter de la nuit du ${n}, nos appels à votre API proviendront de 198.51.100.21.\nMerci de l'ajouter à la liste blanche du compte AUR001 et de nous confirmer la prise en compte.`,
  m5: () => `La billetterie en ligne est de nouveau ouverte. Merci de votre patience !`,
};
const _comm = PAGES.comm;
PAGES.comm = V => { const n = V.L.w.phase === 'night2' ? '16 au 17 janvier' : '9 au 10 janvier'; return _comm(V) + card('Aperçu des messages', `<div class="pj-prev">${V.L.pj.comm.map(m => `<figure><figcaption><b>${m.id}</b> · ${esc(m.aud || 'public à choisir')} · ${esc(m.canal || 'canal à choisir')}</figcaption><pre>${esc(PREVIEW[m.id](n))}</pre></figure>`).join('')}</div>`); };

// ---------------------------------------------------------------- suivi en direct de la nuit (runbook, horodatage réel)
const _bascule = PAGES.bascule;
PAGES.bascule = V => {
  const L = V.L; const base = _bascule(V); if (!(L.w.phase === 'night1' || L.w.phase === 'night2')) return base;
  const done = L.pj.rb.filter(s => PJ.LIVE[s.id] && PJ.LIVE[s.id](L)).map(s => s.id);
  const first = k => { const e = (L.ev || []).find(x => x.k === k && x.t >= L.w.t0); return e ? TM.hm(e.t) : '—'; };
  const facts = [['Premier export (pg_dump)', first('dump')], ['Première restauration', first('restore')], ['Premier test /healthz', first('http')], ['Mise à jour DNS', first('nsupdate')], ['Achat de recette', first('achat')]];
  return base + card('Suivi de la nuit', `<div class="pj-kpis">${kpi('Étapes constatées', `${done.length}/${Object.keys(PJ.LIVE).length}`, 'lues sur l\'infrastructure')}${kpi('Heure simulée', TM.hm(L.w.t), TM.long(L.w.t))}${kpi('Point de non-retour', L.w.phase === 'night2' ? '03:00' : '03:00', 'réouverture au public')}</div><div class="pj-tw"><table class="pj-t pj-tight"><thead><tr><th scope="col">Fait marquant</th><th scope="col">Heure constatée</th></tr></thead><tbody>${facts.map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div><p class="pj-note">Les heures viennent des traces de l'infrastructure (commandes réellement passées), pas d'une saisie : c'est ce qui alimentera le bilan.</p>`) ;
};

// ===================================================================== vues de détail
// ---------------------------------------------------------------- fiche tâche
const TASK_INFO = {
  T1: ['Note de cadrage validée par le sponsor.', 'Note de cadrage, registre des parties prenantes, RACI', 'Statut « Validée » dans l\'outil', 'moi'],
  T2: ['Recenser tout ce qui parle à la billetterie : flux réseau, tâches planifiées, comptes techniques, certificats, partenaires.', 'Inventaire des flux, liste des tiers à prévenir', 'Chaque flux a un test écrit, exécutable depuis la cible', 'quentin'],
  T3: ['Commande des deux VM chez Ondalis (8 vCPU, 16 Go, 200 Go pour la base ; 4 vCPU, 8 Go, 120 Go pour l\'application) et livraison sur pve-dc1.', 'VM 221 et 222 livrées, accès SSH ouverts', 'Les deux VM répondent depuis le bastion', 'ondalis'],
  T4: ['Installation de Debian 12, PostgreSQL 16 (même version majeure que la source), nginx et de l\'application en version 4.12.3.', 'Socle conforme au dossier d\'exploitation', 'pg_lsclusters en ligne, nginx -t réussi', 'quentin'],
  T5: ['Ouverture des flux sortants (paiement, SFTP des tourniquets, relais SMTP) et entrants ; déclaration de la nouvelle adresse sortante au prestataire de paiement.', 'Règles de pare-feu, ticket chez Monetis', 'Chaque flux de l\'inventaire prouvé depuis la cible', 'sofiane'],
  T6: ['Première copie complète des médias, longue, faite à l\'avance pour que la nuit ne transfère que les différences.', 'Médias présents sur bil-app11 avec leurs propriétaires', 'Nombre de fichiers comparable des deux côtés', 'quentin'],
  T7: ['Rejouer, chronomètre en main, l\'export, le transfert, la restauration et le mécanisme DNS, sans toucher à la production.', 'Durées mesurées, preuve de l\'aller-retour DNS', 'Comptages identiques, durées reportées au runbook', 'sofiane'],
  T8: ['Rédiger le déroulé minuté de la nuit et le plan de retour arrière, avec leurs critères.', 'Runbook, plan de retour arrière', 'Chaque étape a une durée, un responsable, un critère', 'moi'],
  T9: ['Prévoir les messages aux clients, au Service Desk, aux partenaires et au comité.', 'Plan de communication', 'Cinq messages planifiés', 'thomas'],
  T10: ['Décision formelle de bascule sur critères démontrés.', 'Décision consignée', 'GO ou NO-GO avec motif', 'karim'],
  T11: ['Exécution du runbook pendant la fenêtre de maintenance.', 'Billetterie servie par la cible', 'Recette fonctionnelle OK avant 3 h', 'moi'],
  T12: ['Deux semaines de surveillance renforcée, d\'astreinte doublée et de correction rapide.', 'Rapport d\'hypercare', 'Aucun incident ouvert lié à la bascule', 'quentin'],
  T13: ['Bilan de clôture, restitution de la salle, archivage.', 'Bilan, PV de restitution', 'Comité de clôture tenu', 'moi'],
};
DETAIL.planning = (V, id) => {
  const L = V.L; const t = L.pj.plan.tasks.find(x => x.id === id); if (!t) return null; const p = PJ.plan(L); const r = p.cycle ? null : p.r[id]; const inf = TASK_INFO[id] || ['', '', '', ''];
  const succ = L.pj.plan.tasks.filter(x => x.deps.includes(id)).map(x => x.id);
  const box = (x, y, label, k) => `<g><rect x="${x}" y="${y}" width="96" height="30" rx="7" class="nd ${k}"/><text x="${x + 48}" y="${y + 19}" text-anchor="middle" class="ndt">${esc(label)}</text></g>`;
  const ys = n => Array.from({ length: n }, (_, i) => 20 + i * 40 + (3 - Math.min(3, n)) * 20);
  let g = `<svg class="pj-dep" viewBox="0 0 420 ${Math.max(160, 40 * Math.max(t.deps.length, succ.length) + 40)}" role="img" aria-label="Prédécesseurs et successeurs de ${esc(id)}">`;
  const pyY = ys(t.deps.length), syY = ys(succ.length); const cy = 70;
  t.deps.forEach((d, i) => { g += `<line x1="106" y1="${pyY[i] + 15}" x2="162" y2="${cy + 15}" class="ed"/>` + box(10, pyY[i], d, 'p'); });
  succ.forEach((d, i) => { g += `<line x1="258" y1="${cy + 15}" x2="314" y2="${syY[i] + 15}" class="ed"/>` + box(314, syY[i], d, 's'); });
  g += box(162, cy, id, r && r.crit ? 'c' : 'm') + '</svg>';
  return head(`${esc(t.id)} · ${esc(t.n)}`, esc(t.lot) + (t.lock ? ' · ' + esc(t.lock) : ''), btn('Retour au planning', null, { i: 'undo' }).replace('<button', '<button data-go="planning"')) +
    `<div class="pj-kpis">${kpi('Durée', t.d ? t.d + ' jours ouvrés' : 'jalon')}${kpi('Début au plus tôt', r ? fdate(r.start) : '—')}${kpi('Fin', r ? fdate(r.end) : '—')}${kpi('Marge totale', r ? r.fl + ' j' : '—', r && r.crit ? 'sur le chemin critique' : '', r && r.crit ? 'ko' : 'ok')}</div>` +
    `<div class="pj-g2">${card('Fiche', `<dl class="pj-dl"><div><dt>Contenu</dt><dd>${esc(inf[0])}</dd></div><div><dt>Livrables</dt><dd>${esc(inf[1])}</dd></div><div><dt>Critère de fin</dt><dd>${esc(inf[2])}</dd></div><div><dt>Porteur</dt><dd>${esc(who(inf[3]))}</dd></div></dl>`)}${card('Dépendances', g + `<p class="pj-note">Lien fin-début : la tâche ne commence qu'à la fin de tous ses prédécesseurs. Un lien inutile allonge le chemin critique sans rien protéger.</p>`)}</div>`;
};

// ---------------------------------------------------------------- fiche risque
const RISK_INFO = {
  R1: ['Carnet de commandes chargé chez l\'hébergeur en fin d\'année.', 'Les VM arrivent après le 4 janvier.', 'Répétition et bascule repoussées, nuit de repli consommée.', 'Date de livraison confirmée par écrit'],
  R2: ['Base de 11 Go, index nombreux, restauration jamais chronométrée.', 'La restauration déborde de la fenêtre.', 'Réouverture tardive, ventes perdues, retour arrière dans l\'urgence.', 'Durée de pg_restore mesurée en répétition'],
  R3: ['Écritures encore en cours pendant l\'export (worker, timer, sessions ouvertes).', 'L\'export ne contient pas tout.', 'Commandes payées introuvables sur la cible.', 'Comptages des tables identiques source/cible'],
  R4: ['Partenaires qui filtrent par adresse IP source ou par certificat.', 'Un flux tiers est refusé depuis la cible.', 'Paiement ou contrôle d\'accès hors service après bascule.', 'Appel authentifié réussi depuis la cible'],
  R5: ['Nuit de week-end, période de fêtes.', 'Un intervenant clé manque à l\'appel.', 'Étapes retardées ou mal exécutées.', 'Équipe confirmée la veille, suppléants nommés'],
  R6: ['Calendrier sportif dense en janvier.', 'La bascule tombe la veille d\'un match.', 'Pic de ventes perturbé, image dégradée.', 'Nuits verrouillées dans le planning'],
  R7: ['TTL de 3 600 s sur l\'enregistrement public.', 'Les résolveurs servent l\'ancienne adresse longtemps après la bascule.', 'Clients sur la page de maintenance de la source, retour arrière lent.', 'TTL à 300 s vérifié sur ns1 et ns2'],
};
DETAIL.risques = (V, id) => {
  const L = V.L; const r = L.pj.risks.find(x => x.id === id); if (!r) return null; const inf = RISK_INFO[id]; const sc = PJ.score(r); const def = PJ.RISKS.find(x => x[0] === id);
  return head(`${esc(r.id)} · ${esc(r.t)}`, `Criticité ${sc} (${PJ.level(sc)}) · stratégie : ${esc(r.strat || '—')} · propriétaire : ${esc(r.owner ? who(r.owner) : '—')}`, btn('Retour au registre', null, { i: 'undo' }).replace('<button', '<button data-go="risques"')) +
    `<div class="pj-chain"><div><small>Cause</small><p>${esc(inf[0])}</p></div><span aria-hidden="true">→</span><div><small>Événement redouté</small><p>${esc(inf[1])}</p></div><span aria-hidden="true">→</span><div><small>Conséquence</small><p>${esc(inf[2])}</p></div></div>` +
    `<div class="pj-g2">${card('Parades proposées', `<ul class="pj-list">${def[7].map(([t, ok]) => `<li class="${r.parade === t ? 'on' : ''}">${r.parade === t ? ic('ok') : ''}<span>${esc(t)}</span>${r.parade === t ? (ok ? pill('retenue', 'ok') : pill('retenue, inefficace', 'ko')) : ''}</li>`).join('')}</ul>`)}${card('Indicateur de suivi', `<p>${esc(inf[3])}</p><p class="pj-note">Un risque se décrit en trois temps (cause, événement, conséquence) : on agit sur la cause pour réduire la probabilité, sur la conséquence pour réduire l'impact.</p>`)}</div>`;
};

// ---------------------------------------------------------------- fiche étape du runbook (commandes de référence)
const STEP_CMD = {
  S1: ['Comité : chaque critère est lu avec sa preuve. Sans preuve, le critère n\'est pas satisfait.', '', 'Report de la bascule à la nuit de repli.'],
  S2: ['Activer la page de maintenance sur la source (nginx la sert dès que le fichier existe).', 'ssh bil-app01\nsudo touch /srv/billetterie/maintenance.on\ncurl -sSI https://billetterie.aurora-sport.fr/ | grep -i x-maintenance', 'Supprimer le fichier : sudo rm /srv/billetterie/maintenance.on'],
  S3: ['Arrêter tout ce qui écrit : l\'application, le worker et le timer d\'export.', 'sudo systemctl stop billetterie billetterie-worker billetterie-export.timer\nsystemctl is-active billetterie billetterie-worker billetterie-export.timer', 'sudo systemctl start billetterie billetterie-worker billetterie-export.timer'],
  S4: ['Interdire les écritures aux nouvelles sessions, puis vérifier qu\'aucune session applicative ne subsiste.', 'ssh bil-db01\nsudo -u postgres psql -c "ALTER DATABASE billetterie SET default_transaction_read_only = on"\nsudo -u postgres psql -c "SELECT pid, application_name, client_addr, state FROM pg_stat_activity WHERE datname = \'billetterie\'"', 'sudo -u postgres psql -c "ALTER DATABASE billetterie SET default_transaction_read_only = off"'],
  S5: ['Instantané disque des deux VM, base figée : point de restauration rapide si la source est abîmée.', 'ssh pve-stade\nsudo qm snapshot 121 avant_bascule --description "Gel avant bascule"\nsudo qm snapshot 122 avant_bascule --description "Gel avant bascule"\nsudo qm listsnapshot 122', 'sudo qm rollback 122 avant_bascule (dernier recours)'],
  S6: ['Ne transférer que les différences depuis la pré-synchronisation, suppressions comprises.', 'ssh bil-app01\nsudo rsync -aHAX --delete --stats --rsync-path="sudo rsync" /srv/billetterie/media/ bil-app11:/srv/billetterie/media/', 'Sans objet : la source n\'est pas modifiée.'],
  S7: ['Export cohérent de la base figée, au format personnalisé (compressé, restaurable en parallèle).', 'sudo -u postgres pg_dump -Fc -f /srv/migration/billetterie-final.dump billetterie\nsha256sum /srv/migration/billetterie-final.dump', 'Sans objet.'],
  S8: ['Transférer l\'export et prouver qu\'il est arrivé intact.', 'rsync -av /srv/migration/billetterie-final.dump bil-db11:/srv/migration/\nssh bil-db11 sha256sum /srv/migration/billetterie-final.dump', 'Retransférer.'],
  S9: ['Restaurer sur la cible en parallèle, en remplaçant la base de répétition.', 'ssh bil-db11\nsudo -u postgres pg_restore -d billetterie --clean --if-exists -j 4 /srv/migration/billetterie-final.dump', 'Déclencheur T1 si la restauration échoue.'],
  S10: ['Statistiques de l\'optimiseur, puis comptages croisés des tables.', 'sudo -u postgres vacuumdb --analyze-in-stages -d billetterie\nsudo -u postgres psql -d billetterie -Atc "SELECT count(*) FROM commande"', 'Écart de comptage : déclencheur T1.'],
  S11: ['Démarrer la cible et la tester sans passer par le DNS public.', 'ssh bil-app11\nsudo systemctl enable --now billetterie billetterie-worker billetterie-export.timer\nexit\ncurl -sS --resolve billetterie.aurora-sport.fr:443:198.51.100.20 https://billetterie.aurora-sport.fr/healthz', 'sudo systemctl disable --now billetterie billetterie-worker billetterie-export.timer'],
  S12: ['Faire pointer le nom public vers la cible, vérifier sur les deux serveurs faisant autorité, attendre l\'expiration du TTL.', 'nsupdate -k /etc/nsupdate/maj-aurora.key\n> server ns1.aurora-sport.fr\n> zone aurora-sport.fr\n> update delete billetterie.aurora-sport.fr. A\n> update add billetterie.aurora-sport.fr. 300 A 198.51.100.20\n> send\n> quit\ndig +short billetterie.aurora-sport.fr @ns2.aurora-sport.fr', 'Même opération vers 203.0.113.20.'],
  S13: ['Jouer les parcours critiques par le nom public : achat payé, courriel, billet reconnu au tourniquet.', 'curl -sS -X POST -H \'Content-Type: application/json\' -d \'{"evenement":"AUR-TEST","quantite":1}\' https://billetterie.aurora-sport.fr/api/v1/commandes', 'Déclencheur T2 : retour arrière.'],
  S14: ['Second comité : on n\'ouvre qu\'avec une recette OK et avant l\'heure limite.', '', 'NO-GO : plan de retour arrière.'],
  S15: ['Point de non-retour : la cible reçoit les écritures du public.', 'ssh bil-app11\nsudo rm /srv/billetterie/maintenance.on', 'Au-delà : correction en avant, ou rapatriement de données.'],
  S16: ['Surveillance renforcée et annonce de réouverture.', 'sudo journalctl -u billetterie -p err --since "-30min" --no-pager', 'Escalade selon la fiche réflexe.'],
};
DETAIL.bascule = (V, id) => {
  const L = V.L; const s = L.pj.rb.find(x => x.id === id); if (!s) return null; const T = PJ.rbTimes(L).by[id]; const inf = STEP_CMD[id] || ['', '', ''];
  const live = PJ.LIVE[id] ? PJ.LIVE[id](L) : null;
  return head(`${esc(s.id)} · ${esc(s.t)}`, `${PJ.mm(T.start)} → ${PJ.mm(T.end)} · ${s.dur} min · ${esc(s.owner ? who(s.owner) : 'responsable à désigner')}${s.pnr ? ' · <b>point de non-retour</b>' : ''}`, btn('Retour au runbook', null, { i: 'undo' }).replace('<button', '<button data-go="bascule"')) +
    `<div class="pj-g2">${card('Objet de l\'étape', `<p>${esc(inf[0])}</p><dl class="pj-dl"><div><dt>Critère de succès</dt><dd>${esc(s.crit || 'à définir')}</dd></div><div><dt>Si le critère n'est pas rempli</dt><dd>${esc(inf[2])}</dd></div><div><dt>État constaté</dt><dd>${live == null ? 'vérification humaine' : live ? pill('fait', 'ok') : pill('à faire', 'off')}</dd></div></dl>`)}
    ${card('Commandes de référence', inf[1] ? `<pre class="pj-pre">${esc(inf[1])}</pre><p class="pj-note">Depuis le bastion. Copiées du runbook validé : on n'improvise pas une commande à 2 h du matin.</p>` : '<p class="pj-note">Étape de décision : aucune commande.</p>')}</div>`;
};

// ---------------------------------------------------------------- tableau de bord : avancement par phase et activité de l'infrastructure
const EVLABEL = {
  nsupdate: e => `Zone aurora-sport.fr mise à jour (série ${e.serial})`, dump: e => `Export pg_dump de la base sur ${e.host}${e.ro ? ' (base figée)' : ' (base en écriture)'}`,
  restore: e => `Restauration sur ${e.host} (-j ${e.j})${e.nerr ? `, ${e.nerr} erreur(s)` : ''}`, rsync: e => `Synchronisation des médias ${e.from} → ${e.to}${e.del ? ' avec suppressions' : ''}`,
  snapshot: e => `Instantané ${e.name} de la VM ${e.vm}`, achat: e => `Achat de recette sur ${e.site} : HTTP ${e.code}`, ro: e => `Base de ${e.host} ${e.on ? 'passée en lecture seule' : 'rouverte en écriture'}`,
  http: e => `Requête ${e.path} servie par ${e.site} : HTTP ${e.code}`, pspping: e => `Appel authentifié au prestataire depuis ${e.from} : HTTP ${e.code}`, copy: e => `Export copié ${e.from} → ${e.to}`,
};
function phases(L) {
  const p = PJ.plan(L);
  return [
    ['Cadrer', L.pj.cad.state === 'Validée'],
    ['Planifier', !p.cycle && !!L.pj.plan.base && !PJ.riskIssues(L).length],
    ['Préparer', !!L.w.meas.dnsRound && !!L.w.meas.restore],
    ['Décider', !!(L.pj.go.n1 && L.pj.go.n1.dec)],
    ['Basculer', !!(L.w.mark && L.w.mark.open)],
    ['Clore', L.pj.bilan.status === 'Hypercare'],
  ];
}
const _home = PAGES.home;
PAGES.home = V => {
  const L = V.L; const ph = phases(L); const cur = ph.findIndex(x => !x[1]);
  const steps = `<ol class="pj-phases" aria-label="Avancement par phase">${ph.map(([t, ok], i) => `<li class="${ok ? 'done' : i === cur ? 'cur' : ''}"><i aria-hidden="true">${ok ? '✓' : i + 1}</i><span>${esc(t)}</span></li>`).join('')}</ol>`;
  const evs = (L.ev || []).filter(e => EVLABEL[e.k]).slice(-8).reverse();
  const act = evs.length ? `<ul class="pj-feed">${evs.map(e => `<li><time>${esc(TM.hm(e.t))}</time><span>${esc(EVLABEL[e.k](e))}</span></li>`).join('')}</ul>` : '<p class="pj-note">Aucune opération observée sur l\'infrastructure depuis l\'ouverture de cette session.</p>';
  return steps + _home(V) + card('Activité observée sur l\'infrastructure', act + '<p class="pj-note">Flux alimenté par les traces des serveurs (commandes passées au terminal), sans saisie.</p>');
};

// ---------------------------------------------------------------- parties prenantes : plan d'engagement
const ENGAGE = {
  karim: ['Une décision claire aux jalons, sans surprise budgétaire', 'Comité de pilotage, point hebdomadaire', 'Ce qui doit être décidé, et sur quelles preuves'],
  thomas: ['Une coupure courte, hors veille de match, et des ventes intactes', 'Comité, recette fonctionnelle', 'Fenêtre, parcours testés, PV à signer'],
  sd: ['Savoir quoi répondre et à qui escalader', 'Briefing J-1, fiche réflexe', 'Symptômes attendus, réponse type, numéro d\'astreinte'],
  ondalis: ['Des demandes datées et un interlocuteur unique', 'Réunion de suivi, tickets', 'Livraison des VM, astreinte de la nuit'],
  monetis: ['Être prévenu à temps des changements d\'adresse', 'E-mail et ticket', 'Nouvelle adresse sortante, date de bascule'],
  acces: ['Recevoir les codes-barres sans interruption les soirs de match', 'E-mail, test conjoint', 'Nouvelle source de l\'export SFTP, test avant bascule'],
  clients: ['Acheter quand ils veulent, être prévenus d\'une coupure', 'Bandeau du site, e-mail, réseaux sociaux', 'Date et durée de la coupure, billets déjà achetés valables'],
  claire: ['Aucun dépassement non arbitré', 'Copie des comptes rendus de comité', 'Estimation à terminaison, usage de la provision'],
};
const _parties = PAGES.parties;
PAGES.parties = V => {
  const L = V.L; const rows = L.pj.sh.map(s => { const e = ENGAGE[s.id]; return e ? `<tr><th scope="row">${esc(s.n)}</th><td>${esc(e[0])}</td><td>${esc(e[1])}</td><td>${esc(e[2])}</td><td>${s.strat ? pill(s.strat, s.strat === 'Gérer étroitement' ? 'ko' : s.strat === 'Satisfaire' ? 'warn' : 'info') : '—'}</td></tr>` : ''; }).join('');
  return _parties(V) + card('Plan d\'engagement', `<div class="pj-tw"><table class="pj-t"><thead><tr><th scope="col">Partie prenante</th><th scope="col">Ce qu'elle attend</th><th scope="col">Canal et rythme</th><th scope="col">Message clé</th><th scope="col">Stratégie</th></tr></thead><tbody>${rows}</tbody></table></div><p class="pj-note">La stratégie dit combien d'énergie consacrer ; le plan d'engagement dit quoi dire, à qui, et quand.</p>`);
};

// ---------------------------------------------------------------- comités : rapport de comité généré à partir des données
const _copil = PAGES.copil;
PAGES.copil = V => {
  const L = V.L; const B = PJ.budget(L); const p = PJ.plan(L); const wx = L.pj.bud.weather; const rbi = PJ.rbIssues(L); const ri = PJ.riskIssues(L);
  const top = L.pj.risks.slice().sort((a, b) => PJ.score(b) - PJ.score(a)).slice(0, 3);
  const lines = [
    `RAPPORT DE COMITÉ — PROJET BIL-DC`,
    `Date : ${L.w.phase || L.pj.clock >= '2027-01-05' ? TM.long(L.w.t) : fdate(L.pj.clock.slice(0, 10))}`,
    ``,
    `1. Météo : délai ${wx.delai}, coût ${wx.cout}, périmètre ${wx.perimetre}, risques ${wx.risques}.`,
    `2. Planning : ${p.cycle ? 'non calculable (dépendance circulaire)' : `comité GO/NO-GO le ${fdate(p.r.T10.end)}, fin de projet le ${fdate(p.r.T13.end)}`} ; nuit de repli : ${L.pj.plan.fallback ? fdate(L.pj.plan.fallback) : 'non réservée'}.`,
    `3. Budget : consommé ${eur(B.c)}, estimation à terminaison ${eur(B.eac)} pour ${eur(B.b)} votés (${B.gap > 0 ? '+' : ''}${eur(B.gap)}) ; ${L.pj.bud.arb ? 'arbitrage consigné' : B.gap > 0 ? 'arbitrage à décider' : 'pas d\'arbitrage nécessaire'}.`,
    `4. Risques principaux : ${top.map(r => `${r.id} (${PJ.score(r)}, ${r.strat || 'sans stratégie'})`).join(', ')}${ri.length ? ` ; ${new Set(ri.map(x => x.id)).size} risque(s) élevé(s) à traiter` : ''}.`,
    `5. Préparation de la bascule : runbook ${rbi.length ? `incomplet (${rbi.length} point(s))` : 'complet'}, retour arrière ${L.pj.back.tested ? 'testé' : 'non testé'}, communication ${PJ.commIssues(L).length ? 'à revoir' : 'prête'}.`,
    `6. Décisions attendues : ${L.pj.go.n1 && !L.pj.go.n1.dec ? 'GO/NO-GO de la nuit du 9 au 10 janvier' : L.pj.go.n2 && !L.pj.go.n2.dec ? 'GO/NO-GO de la nuit du 16 au 17 janvier' : 'aucune'}.`,
  ];
  return _copil(V) + card('Rapport de comité', `<pre class="pj-report">${esc(lines.join('\n'))}</pre><p class="pj-note">Généré à partir des données de l'outil : un rapport de comité se fabrique avec les chiffres du projet, pas avec des adjectifs. Si une ligne te gêne, c'est la donnée qu'il faut corriger.</p>`);
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · ITIL concret — console « Service Desk Aurora » (outil ITSM simulé, inspiré des usages de ServiceNow et GLPI,
   sans leurs marques). Monté par ENGINE.consoles(L).mount(el, ctx). Classes préfixées .it- (course.css). */
(function (G) {
'use strict';
const X = G.ITSM, Q = X.q, U = X.util; const { esc, fmt, fmtS, fmtH, dur, toLocal, fromLocal, norm } = U;
const P = (d) => `<path d="${d}"/>`;
const IC = {
  home: P('M3 11 12 4l9 7') + P('M5 10v10h14V10'), inbox: P('M3 13h5l2 3h4l2-3h5') + P('M5 5h14l2 8v6H3v-6z'), alert: P('M12 3 2 20h20z') + P('M12 10v4') + P('M12 17h.01'),
  cart: P('M3 4h2l2.4 11h11L21 7H6.2') + '<circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>', chg: P('M4 8h13l-3-3') + P('M20 16H7l3 3'), bug: '<circle cx="12" cy="13" r="5"/>' + P('M12 8V5') + P('M7 13H3M21 13h-4M8 9 5 6M16 9l3-3M8 17l-3 3M16 17l3 3'),
  db: '<ellipse cx="12" cy="5.5" rx="7" ry="2.5"/>' + P('M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13') + P('M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5'), book: P('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z') + P('M4 19V5') + P('M9 7h6'),
  pulse: P('M3 12h4l2-6 4 12 2-6h6'), status: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), chart: P('M4 20V4') + P('M4 20h16') + P('M8 16v-4M12 16V8M16 16v-6'),
  timer: '<circle cx="12" cy="13" r="8"/>' + P('M12 9v4l2 2') + P('M9 2h6'), cal: '<rect x="3" y="5" width="18" height="16" rx="2"/>' + P('M3 10h18M8 3v4M16 3v4'), users: '<circle cx="9" cy="8" r="3"/>' + P('M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6') + P('M16 5a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 6'),
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/>' + P('M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3'), search: '<circle cx="11" cy="11" r="6"/>' + P('m20 20-4.5-4.5'), clock: '<circle cx="12" cy="12" r="9"/>' + P('M12 7v5l3 2'),
  chev: P('m6 9 6 6 6-6'), chevr: P('m9 6 6 6-6 6'), chevl: P('m15 6-6 6 6 6'), x: P('M6 6l12 12M18 6 6 18'), plus: P('M12 5v14M5 12h14'), more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  user: '<circle cx="12" cy="8" r="4"/>' + P('M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8'), star: P('m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z'), link: P('M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1') + P('M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
  hex: P('M12 2 21 7v10l-9 5-9-5V7z') + P('M12 8v8M8 10l8 4M16 10l-8 4'), ok: '<circle cx="12" cy="12" r="9"/>' + P('m8 12 3 3 5-6'), warn: P('M12 3 2 20h20z') + P('M12 10v4M12 17h.01'), err: '<circle cx="12" cy="12" r="9"/>' + P('m9 9 6 6M15 9l-6 6'), info: '<circle cx="12" cy="12" r="9"/>' + P('M12 11v6M12 7.5h.01'),
  phone: P('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'), mega: P('M3 10v4h3l7 4V6L6 10z') + P('M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11'), menu: P('M4 6h16M4 12h16M4 18h16'), filter: P('M4 5h16l-6 8v6l-4-2v-4z'),
  save: P('M5 3h11l3 3v15H5z') + P('M8 3v5h7V3M8 21v-7h8v7'), back: P('M19 12H5') + P('m11 6-6 6 6 6'), play: P('m8 5 11 7-11 7z'), undo: P('M4 9h11a5 5 0 0 1 0 10H9') + P('M8 5 4 9l4 4'), flag: P('M5 21V4') + P('M5 4h11l-2 4 2 4H5'), note: P('M5 4h14v12l-4 4H5z') + P('M15 20v-4h4'), eye: P('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12') + '<circle cx="12" cy="12" r="3"/>',
};
const ic = (n, c = '') => `<svg class="it-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
const LOGO = `<svg class="it-logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" opacity=".16"/><path d="M7 19h4l2.5-7 4 12 3-8H25" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ===================================================================== navigation
const NAV = [
  { k: 'home', t: 'Mon travail', i: 'home', go: 'home' },
  { sec: 'inc', t: 'Incidents', i: 'inbox', items: [['Créer', 'inc/new'], ['Non affectés', 'list/inc/unassigned'], ['Affectés à moi', 'list/inc/mine'], ['Mes groupes', 'list/inc/mygroups'], ['Ouverts', 'list/inc/open'], ['SLA à risque', 'list/inc/breach'], ['Incidents majeurs', 'list/inc/major'], ['Tous', 'list/inc/all']] },
  { sec: 'req', t: 'Demandes de service', i: 'cart', items: [['Catalogue de services', 'catalog'], ['Demandes ouvertes', 'list/ritm/open'], ['Toutes', 'list/ritm/all']] },
  { sec: 'prb', t: 'Problèmes', i: 'bug', items: [['Créer', 'prb/new'], ['Ouverts', 'list/prb/open'], ['Erreurs connues', 'list/prb/ke'], ['Tous', 'list/prb/all']] },
  { sec: 'chg', t: 'Changements', i: 'chg', items: [['Créer', 'chg/new'], ['Ouverts', 'list/chg/open'], ['Calendrier des changements', 'calendar'], ['Atelier CAB', 'cab'], ['Modèles standard', 'tpl'], ['Tous', 'list/chg/all']] },
  { sec: 'cmdb', t: 'CMDB', i: 'db', items: [['Éléments de configuration', 'cmdb'], ['Services métier', 'cmdb/svc'], ['Rapprochement NetBox', 'netbox']] },
  { sec: 'kb', t: 'Connaissances', i: 'book', items: [['Base de connaissances', 'kb'], ['Brouillons', 'kb/drafts']] },
  { k: 'events', t: 'Supervision (Centreon)', i: 'pulse', go: 'events' },
  { k: 'status', t: 'Page de statut', i: 'status', go: 'status' },
  { sec: 'rep', t: 'Tableaux de bord', i: 'chart', items: [['Indicateurs du mois', 'dash'], ['Rapport mensuel', 'report']] },
  { k: 'sla', t: 'Niveaux de service (SLA)', i: 'timer', go: 'sla' },
];
const navKey = r => { const p = r.split('/'); if (p[0] === 'list') return 'list/' + p[1] + '/' + p[2]; if (p[0] === 'inc') return p[1] === 'new' ? 'inc/new' : 'list/inc/open'; if (p[0] === 'chg') return p[1] === 'new' ? 'chg/new' : 'list/chg/open'; if (p[0] === 'prb') return p[1] === 'new' ? 'prb/new' : 'list/prb/open'; if (p[0] === 'ritm') return 'list/ritm/open'; if (p[0] === 'ci') return (Q.ci(CUR.L, p[1]) || {}).svc ? 'cmdb/svc' : 'cmdb'; if (p[0] === 'kb' && p[1] && p[1] !== 'drafts') return 'kb'; return r; };
let CUR = {};
const MYG = L => L.groups.filter(g => g.members.includes(L.me)).map(g => g.id);
const PRIO_C = { 1: 'p1', 2: 'p2', 3: 'p3', 4: 'p4', 5: 'p5' };
const pill = n => `<span class="it-pr ${PRIO_C[n] || ''}">${esc(X.PRIO[n] || '—')}</span>`;
const stc = s => ({ 'Nouveau': 'new', 'En cours': 'wip', 'En attente': 'hold', 'Résolu': 'done', 'Clos': 'closed', 'Annulé': 'closed', 'Autorisation': 'hold', 'Évaluation': 'wip', 'Planifié': 'wip', 'Mise en œuvre': 'wip', 'Revue': 'hold', 'Approbation demandée': 'hold', 'Terminée': 'done', 'Analyse des causes': 'wip', 'Correction en cours': 'wip' })[s] || 'new';
const st = s => `<span class="it-st ${stc(s)}"><i></i>${esc(s)}</span>`;
const SLA_C = { 'En cours': 'run', 'Atteint': 'ok', 'Violé': 'ko', 'Suspendu': 'pause', 'Annulé': 'na' };
const slaMini = (L, i) => { if (!Q.open(i)) return ''; const s = X.sla(L, i); const x = s.resp.state === 'En cours' ? s.resp : s.res; const pct = Math.min(100, x.pct); const c = x.state === 'Violé' ? 'ko' : x.state === 'Suspendu' ? 'pause' : pct >= 75 ? 'warn' : 'run'; return `<span class="it-slam ${c}" title="${esc(x.name)} : ${esc(x.state)}"><i style="width:${pct}%"></i></span>`; };
const person = (L, id) => { const p = Q.person(L, id); if (!p) return esc(id || ''); return `${esc(p.name)}${p.vip ? ` <span class="it-vip" title="VIP">${ic('star')}VIP</span>` : ''}`; };
const av = (L, id) => { const n = Q.name(L, id) || '?'; const i = n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(); return `<span class="it-av" aria-hidden="true">${esc(i)}</span>`; };
const btn = (t, a, o = {}) => `<button type="button" class="it-btn ${o.pri ? 'pri' : ''} ${o.cls || ''}" ${a ? `data-a="${a}"` : ''} ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}"` : ''}>${o.i ? ic(o.i) : ''}<span>${t}</span></button>`;
const link = (t, go) => `<a href="javascript:void 0" class="it-lk" data-go="${esc(go)}">${t}</a>`;
const banner = (k, h) => `<div class="it-ban ${k}">${ic(k === 'ok' ? 'ok' : k === 'err' ? 'err' : k === 'warn' ? 'warn' : 'info')}<div>${h}</div></div>`;
const opts = (list, v, empty) => (empty != null ? `<option value="">${esc(empty)}</option>` : '') + list.map(o => { const [val, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v == null ? '' : v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');

// ===================================================================== montage
X.mount = function (el, ctx) {
  const L = ctx.L; CUR = { L };
  L.ui = L.ui || {}; if (!L.ui.route) L.ui.route = 'home';
  const ui = { dr: {}, q: {}, sort: {}, lim: {}, modal: null, menu: null, toasts: [], nav: null, open: { inc: true, req: false, prb: true, chg: true, cmdb: true, kb: false, rep: true }, week: null, gq: '' };
  const root = document.createElement('div'); root.className = 'it-root'; el.innerHTML = ''; el.appendChild(root);
  const V = { L, ui, ctx, root };
  V.go = (r) => { ui.menu = null; ui.modal = null; L.ui.route = r; render(); emit(); ctx.changed && ctx.changed(); const m = root.querySelector('.it-main'); if (m) m.scrollTop = 0; };
  V.act = (op, a, ok) => { try { const r = X.act(L, op, a); if (ok) V.toast(ok, 'ok'); ctx.changed && ctx.changed(); render(); return r; } catch (e) { if (!e.itsm) console.error(e); V.toast(esc(e.message), 'err'); render(); return undefined; } };
  V.toast = (h, k = 'info') => { const t = { id: Math.random().toString(36).slice(2), h, k }; ui.toasts.push(t); paintToasts(); setTimeout(() => { ui.toasts = ui.toasts.filter(x => x !== t); paintToasts(); }, k === 'err' ? 7000 : 3800); };
  V.draft = key => (ui.dr[key] = ui.dr[key] || {});
  V.val = (key, rec, f) => { const d = ui.dr[key]; return d && d[f] !== undefined ? d[f] : rec ? rec[f] : undefined; };
  V.dirty = key => !!ui.dr[key] && Object.keys(ui.dr[key]).length > 0;
  V.render = () => render();
  const emit = () => ctx.setUrl && ctx.setUrl('servicedesk.aurora-sport.fr/#' + L.ui.route);
  function paintToasts() { const t = root.querySelector('.it-toasts'); if (t) t.innerHTML = ui.toasts.map(x => `<div class="it-toast ${x.k}" role="status">${ic(x.k === 'ok' ? 'ok' : x.k === 'err' ? 'err' : 'info')}<div>${x.h}</div></div>`).join(''); }

  function navHTML() {
    const cur = navKey(L.ui.route); const f = norm(ui.nf || '');
    const item = (t, go, i, d) => `<button type="button" class="it-ni ${d ? 'd1' : ''} ${cur === go ? 'on' : ''}" data-go="${esc(go)}" ${cur === go ? 'aria-current="page"' : ''}>${i ? ic(i) : ''}<span>${esc(t)}</span></button>`;
    return `<div class="it-nf">${ic('filter')}<input type="search" data-q="__nf" value="${esc(ui.nf || '')}" placeholder="Filtrer la navigation" aria-label="Filtrer la navigation"></div>` + NAV.map(n => {
      if (!n.sec) return (!f || norm(n.t).includes(f)) ? item(n.t, n.go, n.i) : '';
      const its = n.items.filter(([t]) => !f || norm(t).includes(f) || norm(n.t).includes(f)); if (!its.length) return '';
      const open = f || ui.open[n.sec];
      return `<div class="it-nsec"><button type="button" class="it-ni it-nh" data-a="navsec" data-x="${n.sec}" aria-expanded="${!!open}">${ic(n.i)}<span>${esc(n.t)}</span>${ic('chev', 'sm ' + (open ? 'open' : ''))}</button>${open ? its.map(([t, go]) => item(t, go, null, 1)).join('') : ''}</div>`;
    }).join('');
  }
  function topHTML() {
    const me = Q.person(L, L.me);
    return `<header class="it-top"><button type="button" class="it-ib it-burger" data-a="burger" aria-label="Menu">${ic('menu')}</button>
      <div class="it-brand" data-go="home">${LOGO}<b>Aurora</b><span>Service Desk</span></div><span class="it-sim" title="Outil ITSM simulé dans Uptime : aucune donnée réelle">Simulation</span>
      <div class="it-gs">${ic('search')}<input type="search" data-q="__gs" value="${esc(ui.gq)}" placeholder="Rechercher (n° de ticket, CI, article…)" aria-label="Recherche globale" autocomplete="off">${gsHTML()}</div>
      <div class="it-topr"><div class="it-clockw"><button type="button" class="it-clock" data-a="clockmenu" aria-label="Horloge simulée">${ic('clock')}<span><b>${fmtH(L.now)}</b><small>${esc(U.fmtDay(L.now))}</small></span>${ic('chev', 'sm')}</button>${ui.menu === 'clock' ? `<div class="it-menu it-clockm" role="menu"><p>Faire avancer le temps simulé : les SLA tournent, les appels arrivent.</p>${[[5, '+ 5 min'], [15, '+ 15 min'], [30, '+ 30 min'], [60, '+ 1 h'], [240, '+ 4 h'], [1440, '+ 1 jour']].map(([m, t]) => `<button type="button" role="menuitem" data-a="clock" data-x="${m}">${t}</button>`).join('')}</div>` : ''}</div>
      <span class="it-me" title="${esc(me.name)} · ${esc(me.title)}">${av(L, L.me)}<span>${esc(me.name)}</span></span></div></header>`;
  }
  function gsHTML() {
    const q = norm(ui.gq.trim()); if (q.length < 2) return '';
    const out = [];
    for (const i of L.incs) { if (out.length > 5) break; if (norm(i.num).includes(q) || norm(i.short).includes(q)) out.push([i.num + ' · ' + i.short, 'inc/' + i.id, 'inbox']); }
    for (const c of L.chgs) if (out.length < 9 && (norm(c.num).includes(q) || norm(c.short).includes(q))) out.push([c.num + ' · ' + c.short, 'chg/' + c.id, 'chg']);
    for (const p of L.prbs) if (out.length < 11 && (norm(p.num).includes(q) || norm(p.short).includes(q))) out.push([p.num + ' · ' + p.short, 'prb/' + p.id, 'bug']);
    for (const c of L.cis) if (out.length < 14 && (norm(c.id).includes(q) || norm(c.name).includes(q))) out.push([c.name + ' · ' + c.cls, 'ci/' + c.id, 'db']);
    for (const k of L.kbs) if (out.length < 17 && (norm(k.num).includes(q) || norm(k.title).includes(q) || norm(k.body).includes(q))) out.push([k.num + ' · ' + k.title, 'kb/' + k.id, 'book']);
    return `<div class="it-gsr" role="listbox">${out.length ? out.map(([t, go, i]) => `<button type="button" role="option" data-go="${esc(go)}" data-a="gsclose">${ic(i)}<span>${esc(t)}</span></button>`).join('') : '<p>Aucun résultat.</p>'}</div>`;
  }
  function render() {
    const ae = document.activeElement; let fsel = null, s0 = null, s1 = null;
    if (ae && root.contains(ae)) { if (ae.dataset.q) fsel = `[data-q="${ae.dataset.q}"]`; else if (ae.dataset.f && ae.closest('[data-rec]')) fsel = `[data-rec="${ae.closest('[data-rec]').dataset.rec}"] [data-f="${ae.dataset.f}"]`; else if (ae.dataset.m) fsel = `[data-m="${ae.dataset.m}"]`; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { /* */ } }
    const mainSc = (root.querySelector('.it-main') || {}).scrollTop || 0;
    const w = root.clientWidth || 1200; const narrow = w < 900;
    root.classList.toggle('narrow', narrow); root.classList.toggle('tiny', w < 560);
    const navOpen = ui.nav == null ? !narrow : ui.nav;
    let page; try { page = PAGE(V); } catch (e) { console.error(e); page = `<div class="it-pg">${banner('err', 'Cette page n\'a pas pu s\'afficher : ' + esc(e.message))}</div>`; }
    root.innerHTML = `${topHTML()}<div class="it-body ${navOpen ? '' : 'navc'}"><nav class="it-nav" aria-label="Navigation">${navHTML()}</nav>${narrow && navOpen ? '<div class="it-scrim" data-a="burger"></div>' : ''}<main class="it-main">${page}</main></div>${ui.modal ? X.modalHTML(V) : ''}<div class="it-toasts" aria-live="polite"></div>`;
    paintToasts();
    const m = root.querySelector('.it-main'); if (m) m.scrollTop = mainSc;
    if (fsel) { const n = root.querySelector(fsel); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (e) { /* */ } } }
  }
  V.paint = render;

  // ---------- événements
  root.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); const a = e.target.closest('[data-a]');
    if (a && root.contains(a) && !a.disabled) { const f = ACT[a.dataset.a]; if (f) { if (a.tagName !== 'INPUT' && a.tagName !== 'SELECT') e.preventDefault(); f(V, a.dataset.x, a, e); if (!g) return; } }
    if (g && root.contains(g)) { e.preventDefault(); if (ui.gq) ui.gq = ''; if (root.classList.contains('narrow')) ui.nav = false; V.go(g.dataset.go); return; }
    if (ui.menu && !e.target.closest('.it-menu') && !e.target.closest('[data-a="clockmenu"],[data-a="more"]')) { ui.menu = null; render(); }
  });
  const onField = (e, live) => {
    const t = e.target;
    if (t.dataset.q) { const k = t.dataset.q; if (t.type === 'checkbox') { ui.q[k] = t.checked ? 'on' : 'off'; return; } if (k === '__nf') ui.nf = t.value; else if (k === '__gs') ui.gq = t.value; else ui.q[k] = t.value; if (t.tagName === 'SELECT' || !live || k.startsWith('__') || /\.t$/.test(k) || k.startsWith('kbq.')) render(); return; }
    if (t.dataset.m && ui.modal) { const d = ui.modal.d; if (t.type === 'checkbox') { const arr = d[t.dataset.m] = Array.isArray(d[t.dataset.m]) ? d[t.dataset.m] : []; if (t.checked && !arr.includes(t.value)) arr.push(t.value); if (!t.checked) d[t.dataset.m] = arr.filter(v => v !== t.value); } else d[t.dataset.m] = t.value; if (t.dataset.rr != null || !live) render(); return; }
    const recEl = t.closest('[data-rec]'); if (!t.dataset.f || !recEl) return;
    const d = V.draft(recEl.dataset.rec); let v = t.value;
    if (t.type === 'checkbox' && t.dataset.arr != null) { const cur = Array.isArray(d[t.dataset.f]) ? d[t.dataset.f] : (V.val(recEl.dataset.rec, REC(recEl.dataset.rec), t.dataset.f) || []).slice(); v = t.checked ? [...new Set(cur.concat(t.value))] : cur.filter(x => x !== t.value); }
    else if (t.type === 'checkbox') v = t.checked;
    else if (t.type === 'datetime-local') v = fromLocal(t.value);
    else if (t.dataset.num != null) v = t.value === '' ? '' : +t.value;
    d[t.dataset.f] = v;
    if (!live || t.dataset.rr != null || t.tagName === 'SELECT' || t.type === 'radio' || t.type === 'checkbox' || t.type === 'datetime-local') render();
    else { const b = root.querySelector('.it-dirty'); if (!b) render(); }
  };
  root.addEventListener('input', e => onField(e, true));
  root.addEventListener('change', e => { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || e.target.type === 'radio' || e.target.type === 'datetime-local') onField(e, false); });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.modal) { ui.modal = null; render(); } else if (ui.menu) { ui.menu = null; render(); } else if (ui.gq) { ui.gq = ''; render(); } }
    if (e.key === 'Enter' && e.target.dataset.q === '__gs') { const b = root.querySelector('.it-gsr [data-go]'); if (b) b.click(); }
  });
  const REC = key => { const [k, id] = key.split(':'); return k === 'inc' ? Q.inc(L, id) : k === 'chg' ? Q.chg(L, id) : k === 'prb' ? Q.prb(L, id) : k === 'kb' ? Q.kb(L, id) : k === 'ci' ? Q.ci(L, id) : null; };
  V.REC = REC;
  let ro = null; try { ro = new ResizeObserver(() => { const w = root.clientWidth; const was = root.classList.contains('narrow'); if ((w < 900) !== was) render(); }); ro.observe(root); } catch (e) { /* */ }
  render(); emit();
  return { go: r => { L.ui.route = r; ui.modal = null; render(); emit(); }, destroy() { try { ro && ro.disconnect(); } catch (e) { /* */ } }, V };
};

// ===================================================================== routage des pages
function PAGE(V) {
  const r = V.L.ui.route; const p = r.split('/');
  const f = PAGES[p[0]]; if (!f) return `<div class="it-pg">${banner('warn', 'Page introuvable : ' + esc(r))}${link('Retour à Mon travail', 'home')}</div>`;
  return f(V, p);
}
const PAGES = {};
const head = (title, sub, actions = '', back) => `<div class="it-ph">${back ? `<button type="button" class="it-ib" data-go="${esc(back)}" aria-label="Retour">${ic('back')}</button>` : ''}<div class="it-pht"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="it-pha">${actions}</div></div>`;

// ---------------------------------------------------------------- Mon travail
PAGES.home = (V) => {
  const L = V.L; const my = MYG(L); const open = L.incs.filter(Q.open);
  const risk = open.filter(i => { const s = X.sla(L, i); return [s.resp, s.res].some(x => x.state === 'Violé' || (x.state === 'En cours' && x.pct >= 75)) && (s.resp.state !== 'Atteint' || s.res.state !== 'Atteint'); });
  const tiles = [
    ['Affectés à moi', open.filter(i => i.assignee === L.me).length, 'list/inc/mine', 'user'], ['Non affectés', open.filter(i => !i.assignee).length, 'list/inc/unassigned', 'inbox'],
    ['SLA à risque', risk.length, 'list/inc/breach', 'timer', risk.length ? 'warn' : ''], ['Incidents majeurs', open.filter(i => i.major).length, 'list/inc/major', 'alert', open.some(i => i.major) ? 'ko' : ''],
    ['Changements à autoriser', L.chgs.filter(c => c.state === 'Autorisation').length, 'cab', 'chg'], ['Alertes non traitées', L.events.filter(e => !e.ack && e.state !== 'OK').length, 'events', 'pulse'],
  ];
  const svcs = L.cis.filter(c => c.svc && c.crit <= 2);
  return `<div class="it-pg">${head(`Bonjour ${esc(Q.person(L, L.me).name.split(' ')[0])}`, `${esc(U.fmtDay(L.now))}, ${fmtH(L.now)} · ${my.map(g => esc(Q.gname(L, g))).join(' · ')}`)}
    <div class="it-tiles">${tiles.map(([t, n, go, i, k]) => `<button type="button" class="it-tile ${k || ''}" data-go="${go}">${ic(i)}<b>${n}</b><span>${t}</span></button>`).join('')}</div>
    <div class="it-cols wide"><section class="it-card"><h2>${ic('inbox')}File de mes groupes</h2>${incTable(V, open.filter(i => my.includes(i.group) || !i.group).sort((a, b) => a.priority - b.priority || a.opened - b.opened).slice(0, 8), { compact: 1 })}${link('Voir tous les incidents ouverts', 'list/inc/open')}</section>
    <section class="it-card"><h2>${ic('status')}État des services</h2><ul class="it-svcl">${svcs.map(c => { const s = (L.svcStatus[c.id] || {}).status || 'Opérationnel'; return `<li><span class="it-dot ${s === 'Opérationnel' ? 'ok' : s === 'Dégradé' ? 'warn' : 'ko'}"></span>${link(esc(c.name), 'ci/' + c.id)}<small>${esc(s)}</small></li>`; }).join('')}</ul>
    <h2 class="mt">${ic('clock')}Activité récente</h2><ul class="it-act">${L.log.slice(-7).reverse().map(l => `<li><small>${fmtS(l.t)}</small>${esc(l.msg)}</li>`).join('') || '<li class="it-mut">Rien pour l\'instant.</li>'}</ul></section></div></div>`;
};

// ---------------------------------------------------------------- listes d'incidents
const INC_FILTERS = {
  open: ['Incidents ouverts', i => Q.open(i), 'Actif = vrai'], unassigned: ['Incidents non affectés', i => Q.open(i) && !i.assignee, 'Actif = vrai · Affecté à est vide'],
  mine: ['Affectés à moi', (i, L) => Q.open(i) && i.assignee === L.me, 'Actif = vrai · Affecté à = moi'], mygroups: ['Incidents de mes groupes', (i, L) => Q.open(i) && MYG(L).includes(i.group), 'Actif = vrai · Groupe d\'affectation = un de mes groupes'],
  major: ['Incidents majeurs', i => !!i.major, 'Incident majeur = proposé ou accepté'], breach: ['SLA à risque', (i, L) => { if (!Q.open(i)) return false; const s = X.sla(L, i); return [s.resp, s.res].some(x => x.state === 'Violé' || (x.state === 'En cours' && x.pct >= 75)); }, 'Actif = vrai · SLA écoulé ≥ 75 %'],
  all: ['Tous les incidents', () => true, 'Tous'],
};
function incTable(V, rows, o = {}) {
  const L = V.L; if (!rows.length) return `<p class="it-empty">Aucun enregistrement à afficher.</p>`;
  return `<div class="it-tw"><table class="it-t ${o.compact ? 'compact' : ''}"><thead><tr>${o.sel ? '<th></th>' : ''}<th>Numéro</th>${o.compact ? '' : '<th>Ouvert</th>'}<th>Description courte</th><th>Appelant</th><th>Priorité</th><th>État</th>${o.compact ? '' : '<th>Catégorie</th><th>Groupe d\'affectation</th><th>Affecté à</th>'}<th>SLA</th></tr></thead><tbody>${rows.map(i => `<tr ${o.sel ? '' : `data-go="inc/${i.id}"`} class="${i.major === 'accepted' ? 'maj' : ''}">${o.sel ? `<td><input type="checkbox" data-m="${o.sel}" value="${i.id}" ${((V.ui.modal || {}).d || {})[o.sel] && V.ui.modal.d[o.sel].includes(i.id) ? 'checked' : ''} aria-label="Sélectionner ${i.num}"></td>` : ''}<td class="it-num">${o.sel ? esc(i.num) : link(esc(i.num), 'inc/' + i.id)}${i.parent ? ` <small class="it-chip" title="Enfant de ${i.parent}">enfant</small>` : ''}${i.major ? ` <small class="it-chip ko">${i.major === 'accepted' ? 'majeur' : 'majeur ?'}</small>` : ''}</td>${o.compact ? '' : `<td class="it-nw">${fmtS(i.opened)}</td>`}<td class="it-sd">${esc(i.short)}</td><td class="it-nw">${person(L, i.caller)}</td><td>${pill(i.priority)}</td><td>${st(i.state)}</td>${o.compact ? '' : `<td>${esc(i.cat || '')}${i.sub ? ` <small class="it-mut">/ ${esc(i.sub)}</small>` : ''}</td><td>${esc(Q.gname(L, i.group))}</td><td>${esc(Q.name(L, i.assignee))}</td>`}<td>${slaMini(L, i)}</td></tr>`).join('')}</tbody></table></div>`;
}
function filterBar(V, key, extra = '') {
  const q = V.ui.q; return `<div class="it-fb"><div class="it-fs">${ic('search')}<input type="search" data-q="${key}.t" value="${esc(q[key + '.t'] || '')}" placeholder="Rechercher dans la liste" aria-label="Rechercher dans la liste"></div>${extra}</div>`;
}
PAGES.list = (V, p) => {
  const L = V.L, kind = p[1], f = p[2] || 'open';
  if (kind === 'inc') {
    const [title, fn, crumb] = INC_FILTERS[f] || INC_FILTERS.open; const k = 'inc.' + f; const q = V.ui.q;
    let rows = L.incs.filter(i => fn(i, L));
    const t = norm(q[k + '.t'] || ''); if (t) rows = rows.filter(i => norm([i.num, i.short, i.desc, Q.name(L, i.caller), i.ci, Q.ciname(L, i.ci), i.cat, i.sub].concat(i.notes.map(n => n.text)).join(' ')).includes(t));
    for (const fld of ['priority', 'state', 'group', 'sub']) { const v = q[k + '.' + fld]; if (v) rows = rows.filter(i => String(i[fld]) === v); }
    const sort = V.ui.sort[k] || (f === 'all' ? '-opened' : 'priority'); const desc = sort[0] === '-'; const sk = sort.replace('-', '');
    rows.sort((a, b) => { const x = a[sk], y = b[sk]; return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1) || b.opened - a.opened; });
    const lim = V.ui.lim[k] || 40; const n = rows.length;
    const subs = [...new Set(L.incs.map(i => i.sub).filter(Boolean))].sort();
    const extra = `<select data-q="${k}.priority" aria-label="Priorité">${opts(Object.entries(X.PRIO), q[k + '.priority'], 'Priorité : toutes')}</select><select data-q="${k}.state" aria-label="État">${opts(X.STATES, q[k + '.state'], 'État : tous')}</select><select data-q="${k}.group" aria-label="Groupe">${opts(L.groups.map(g => [g.id, g.name]), q[k + '.group'], 'Groupe : tous')}</select><select data-q="${k}.sub" aria-label="Sous-catégorie">${opts(subs, q[k + '.sub'], 'Sous-catégorie : toutes')}</select>
      <label class="it-sortl">Trier <select data-q="__sort.${k}" aria-label="Trier">${opts([['priority', 'Priorité'], ['-opened', 'Plus récents'], ['opened', 'Plus anciens'], ['state', 'État']], sort)}</select></label>`;
    return `<div class="it-pg">${head(title, `<span class="it-crumb">${ic('filter')}Incidents &gt; ${esc(crumb)}</span> · ${n} enregistrement${n > 1 ? 's' : ''}`, btn('Créer', null, { i: 'plus', pri: 1 }).replace('<button', '<button data-go="inc/new"'))}${filterBar(V, k, extra)}${incTable(V, rows.slice(0, lim))}${n > lim ? `<div class="it-more">${btn(`Afficher plus (${n - lim})`, 'more-rows', { x: k })}</div>` : ''}</div>`;
  }
  if (kind === 'chg') {
    const F = { open: ['Changements ouverts', c => !['Clos', 'Annulé'].includes(c.state), 'État n\'est pas Clos, Annulé'], all: ['Tous les changements', () => true, 'Tous'] }; const [title, fn, crumb] = F[f] || F.open;
    const rows = L.chgs.filter(fn).sort((a, b) => (b.start || b.opened) - (a.start || a.opened));
    return `<div class="it-pg">${head(title, `<span class="it-crumb">${ic('filter')}Changements &gt; ${esc(crumb)}</span> · ${rows.length} enregistrement${rows.length > 1 ? 's' : ''}`, `<button type="button" class="it-btn pri" data-go="chg/new">${ic('plus')}<span>Créer</span></button>`)}${chgTable(V, rows)}</div>`;
  }
  if (kind === 'prb') {
    const F = { open: ['Problèmes ouverts', p => !['Résolu', 'Clos'].includes(p.state), 'État n\'est pas Résolu, Clos'], ke: ['Erreurs connues', p => p.ke, 'Erreur connue = vrai'], all: ['Tous les problèmes', () => true, 'Tous'] }; const [title, fn, crumb] = F[f] || F.open;
    const rows = L.prbs.filter(fn);
    return `<div class="it-pg">${head(title, `<span class="it-crumb">${ic('filter')}Problèmes &gt; ${esc(crumb)}</span> · ${rows.length} enregistrement${rows.length > 1 ? 's' : ''}`, `<button type="button" class="it-btn pri" data-go="prb/new">${ic('plus')}<span>Créer</span></button>`)}${rows.length ? `<div class="it-tw"><table class="it-t"><thead><tr><th>Numéro</th><th>Énoncé du problème</th><th>Priorité</th><th>État</th><th>Erreur connue</th><th>Incidents</th><th>Groupe</th></tr></thead><tbody>${rows.map(p => `<tr data-go="prb/${p.id}"><td class="it-num">${link(p.num, 'prb/' + p.id)}</td><td class="it-sd">${esc(p.short)}</td><td>${pill(p.priority)}</td><td>${st(p.state)}</td><td>${p.ke ? '<span class="it-chip ok">Oui</span>' : 'Non'}</td><td>${L.incs.filter(i => i.problem === p.id).length}</td><td>${esc(Q.gname(L, p.group))}</td></tr>`).join('')}</tbody></table></div>` : `<p class="it-empty">Aucun problème. Un problème s'ouvre quand des incidents se répètent ou quand la cause d'un incident majeur reste à comprendre.</p>`}</div>`;
  }
  if (kind === 'ritm') {
    const rows = L.ritms.filter(r => f === 'all' || !['Terminée', 'Annulée'].includes(r.state));
    return `<div class="it-pg">${head(f === 'all' ? 'Toutes les demandes' : 'Demandes ouvertes', `<span class="it-crumb">${ic('filter')}Éléments demandés &gt; ${f === 'all' ? 'Tous' : 'État n\'est pas Terminée, Annulée'}</span> · ${rows.length} élément${rows.length > 1 ? 's' : ''} demandé${rows.length > 1 ? 's' : ''}`, `<button type="button" class="it-btn pri" data-go="catalog">${ic('cart')}<span>Catalogue</span></button>`)}${rows.length ? `<div class="it-tw"><table class="it-t"><thead><tr><th>Numéro</th><th>Demande</th><th>Article</th><th>Pour</th><th>État</th><th>Groupe</th><th>Ouvert</th></tr></thead><tbody>${rows.map(r => `<tr data-go="ritm/${r.id}"><td class="it-num">${link(r.num, 'ritm/' + r.id)}</td><td>${r.req}</td><td>${esc(r.name)}</td><td>${person(L, r.for)}</td><td>${st(r.state)}</td><td>${esc(Q.gname(L, r.group))}</td><td>${fmtS(r.opened)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="it-empty">Aucune demande.</p>'}</div>`;
  }
  return '';
};
function chgTable(V, rows) {
  const L = V.L; if (!rows.length) return '<p class="it-empty">Aucun changement.</p>';
  return `<div class="it-tw"><table class="it-t"><thead><tr><th>Numéro</th><th>Type</th><th>Description courte</th><th>Élément de configuration</th><th>État</th><th>Risque</th><th>Début prévu</th><th>Fin prévue</th><th>Affecté à</th></tr></thead><tbody>${rows.map(c => `<tr data-go="chg/${c.id}"><td class="it-num">${link(c.num, 'chg/' + c.id)}</td><td><span class="it-ct ${c.type}">${X.CHG_TYPES[c.type]}</span></td><td class="it-sd">${esc(c.short)}</td><td>${esc(Q.ciname(L, c.ci))}</td><td>${st(c.state)}</td><td>${esc(c.risk || '—')}</td><td class="it-nw">${c.start != null ? fmtS(c.start) : '—'}</td><td class="it-nw">${c.end != null ? fmtS(c.end) : '—'}</td><td>${esc(Q.name(L, c.assignee))}</td></tr>`).join('')}</tbody></table></div>`;
}

// ---------------------------------------------------------------- formulaire générique
const fld = (label, ctl, o = {}) => `<div class="it-f ${o.full ? 'full' : ''} ${o.req ? 'req' : ''}"><label>${o.req ? '<i title="Obligatoire">*</i>' : ''}${label}</label><div class="it-fc">${ctl}</div></div>`;
const roF = v => `<div class="it-ro">${v || '<span class="it-mut">—</span>'}</div>`;
const sel = (f, v, list, empty, o = {}) => `<select data-f="${f}" ${o.rr ? 'data-rr' : ''} ${o.num ? 'data-num' : ''} ${o.dis ? 'disabled' : ''} aria-label="${esc(o.label || f)}">${opts(list, v, empty)}</select>`;
const inp = (f, v, o = {}) => `<input type="${o.type || 'text'}" data-f="${f}" value="${esc(v == null ? '' : v)}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.list ? `list="${o.list}"` : ''} ${o.dis ? 'disabled' : ''} aria-label="${esc(o.label || f)}" autocomplete="off" spellcheck="false">`;
const ta = (f, v, o = {}) => `<textarea data-f="${f}" rows="${o.rows || 3}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.dis ? 'disabled' : ''} aria-label="${esc(o.label || f)}">${esc(v || '')}</textarea>`;
const tabs = (V, key, list, cur) => `<div class="it-tabs" role="tablist">${list.map(([k, t, n]) => `<button type="button" role="tab" class="${k === cur ? 'on' : ''}" aria-selected="${k === cur}" data-a="tab" data-x="${key}|${k}">${t}${n != null ? ` <small>${n}</small>` : ''}</button>`).join('')}</div>`;
const curTab = (V, key, def) => V.ui.q['tab.' + key] || def;
const dirtyBadge = (V, key) => V.dirty(key) ? '<span class="it-dirty">Modifications non enregistrées</span>' : '';

// ---------------------------------------------------------------- incident
const CI_OPTS = L => L.cis.filter(c => c.status !== 'Retiré').map(c => [c.id, c.name + ' (' + c.cls + ')']);
const SVC_OPTS = L => L.cis.filter(c => c.svc).map(c => [c.id, c.name]);
const PEOPLE_OPTS = L => L.people.map(p => [p.id, p.name + ' · ' + p.dept]);
PAGES.inc = (V, p) => {
  const L = V.L;
  if (p[1] === 'new') return incNew(V);
  const i = Q.inc(L, p[1]); if (!i) return `<div class="it-pg">${banner('warn', 'Incident introuvable.')}</div>`;
  const key = 'inc:' + i.id; const v = f => V.val(key, i, f); const ro = !Q.open(i) && i.state !== 'Résolu';
  const pr = i.major === 'accepted' ? 1 : X.prio(v('impact'), v('urgency'));
  const grp = Q.group(L, v('group')); const s = X.sla(L, i);
  const cat = v('cat'); const caller = Q.person(L, v('caller')) || {};
  const acts = ro ? '' : `${dirtyBadge(V, key)}${btn('Enregistrer', 'incsave', { pri: 1, i: 'save', x: i.id })}${i.state === 'Résolu' ? btn('Rouvrir', 'increopen', { x: i.id, i: 'undo' }) : `${i.assignee !== L.me ? btn('Prendre en charge', 'inctake', { x: i.id, i: 'user' }) : ''}${btn('Résoudre', 'incresolve', { x: i.id, i: 'ok' })}`}
    <div class="it-mw">${btn('', 'more', { x: 'inc', i: 'more', cls: 'icon', title: 'Autres actions' })}${V.ui.menu === 'inc' ? `<div class="it-menu" role="menu">${[['incmajor', 'Proposer comme incident majeur', !i.major && !i.parent && Q.open(i)], ['incprb', 'Créer un problème', !i.problem], ['increq', 'Créer une demande (convertir)', Q.open(i)], ['inccancel', 'Annuler l\'incident', Q.open(i)]].map(([a, t, on]) => `<button type="button" role="menuitem" data-a="${a}" data-x="${i.id}" ${on ? '' : 'disabled'}>${t}</button>`).join('')}</div>` : ''}</div>`;
  const tabsL = [['notes', 'Notes', i.notes.length], ['res', 'Informations de résolution'], ['sla', 'SLA de tâche'], ['child', 'Incidents enfants', Q.children(L, i.id).length], ['kb', 'Connaissances', i.kb.length || null]];
  if (i.major) tabsL.push(['major', 'Incident majeur']); if (i.major === 'accepted') tabsL.push(['pir', 'Revue post-incident']); tabsL.push(['hist', 'Historique']);
  const tab = curTab(V, key, i.major ? 'major' : 'notes');
  return `<div class="it-pg it-form" data-rec="${key}">${head(`Incident <span class="it-mono">${i.num}</span>`, `${pill(pr)} ${st(i.state)}${i.major === 'accepted' ? ' <span class="it-chip ko">Incident majeur</span>' : i.major === 'proposed' ? ' <span class="it-chip warn">Proposé comme majeur</span>' : ''}${i.parent ? ` <span class="it-chip">Enfant de ${link(i.parent, 'inc/' + i.parent)}</span>` : ''}${caller.vip ? ' <span class="it-vip">' + ic('star') + 'Appelant VIP</span>' : ''}`, acts, 'list/inc/open')}
    ${i.state === 'Résolu' && i.notes.some(n => n.kind === 'comment' && n.by === i.caller && n.t > (i.resolvedAt || 0)) ? banner('warn', '<b>L\'appelant a répondu après la résolution.</b> Lis son commentaire : s\'il n\'est pas satisfait, <b>Rouvrir</b> plutôt que créer un nouveau ticket.') : ''}
    ${slaStrip(L, i)}
    <div class="it-grid">
      ${fld('Numéro', roF(`<span class="it-mono">${i.num}</span>`))}${fld('Ouvert', roF(fmt(i.opened) + ' · ' + esc(i.channel)))}
      ${fld('Appelant', sel('caller', v('caller'), PEOPLE_OPTS(L), null, { dis: ro, label: 'Appelant' }), { req: 1 })}${fld('État', sel('state', v('state'), X.STATES.filter(x => x !== 'Clos' || i.state === 'Clos'), null, { dis: ro, label: 'État' }), { req: 1 })}
      ${fld('Catégorie', sel('cat', cat, Object.keys(X.CATS), '-- Aucun --', { dis: ro, label: 'Catégorie' }))}${v('state') === 'En attente' ? fld('Raison de la mise en attente', sel('hold', v('hold'), X.HOLD, '-- Aucun --', { dis: ro, label: 'Raison de la mise en attente' }), { req: 1 }) : fld('Canal', roF(esc(i.channel)))}
      ${fld('Sous-catégorie', sel('sub', v('sub'), X.CATS[cat] || [], '-- Aucun --', { dis: ro, label: 'Sous-catégorie' }))}${fld('Impact', sel('impact', v('impact'), Object.entries(X.IMPACT), null, { num: 1, dis: ro || i.major === 'accepted', label: 'Impact' }))}
      ${fld('Service', sel('svc', v('svc'), SVC_OPTS(L), '-- Aucun --', { dis: ro, label: 'Service' }))}${fld('Urgence', sel('urgency', v('urgency'), Object.entries(X.URGENCY), null, { num: 1, dis: ro || i.major === 'accepted', label: 'Urgence' }))}
      ${fld('Élément de configuration', sel('ci', v('ci'), CI_OPTS(L), '-- Aucun --', { dis: ro, label: 'Élément de configuration' }) + (v('ci') ? ` <button type="button" class="it-ib sm" data-go="ci/${esc(v('ci'))}" title="Ouvrir l'élément de configuration" aria-label="Ouvrir l'élément de configuration">${ic('db')}</button>` : ''))}${fld('Priorité', roF(pill(pr) + ' <small class="it-mut">calculée : impact × urgence</small>'))}
      ${fld('Incident parent', inp('parent', v('parent'), { list: 'it-dl-inc', ph: 'INC…', dis: ro, label: 'Incident parent' }))}${fld('Groupe d\'affectation', sel('group', v('group'), L.groups.map(g => [g.id, g.name]), '-- Aucun --', { dis: ro, label: 'Groupe d\'affectation' }))}
      ${fld('Causé par le changement', inp('causedBy', v('causedBy'), { list: 'it-dl-chg', ph: 'CHG…', dis: ro, label: 'Causé par le changement' }))}${fld('Affecté à', sel('assignee', v('assignee'), grp ? grp.members.map(m => [m, Q.name(L, m)]) : [], '-- Aucun --', { dis: ro, label: 'Affecté à' }))}
      ${fld('Problème', roF(i.problem ? link(i.problem, 'prb/' + i.problem) : ''))}${fld('Demande', roF(i.ritm ? link(i.ritm, 'ritm/' + i.ritm) : ''))}
      ${fld('Description courte', inp('short', v('short'), { dis: ro, label: 'Description courte' }), { full: 1, req: 1 })}
      ${fld('Description', ta('desc', v('desc'), { dis: ro, label: 'Description' }), { full: 1 })}
    </div>
    <datalist id="it-dl-inc">${L.incs.filter(x => Q.open(x) && x.id !== i.id && !x.parent).slice(0, 60).map(x => `<option value="${x.id}">${esc(x.short)}</option>`).join('')}</datalist><datalist id="it-dl-chg">${L.chgs.map(c => `<option value="${c.id}">${esc(c.short)}</option>`).join('')}</datalist>
    ${tabs(V, key, tabsL, tab)}<div class="it-tabp">${INC_TABS[tab] ? INC_TABS[tab](V, i, key, ro) : ''}</div></div>`;
};
function slaStrip(L, i) {
  const s = X.sla(L, i);
  const one = x => { const c = SLA_C[x.state]; const pct = Math.min(100, x.pct); const lbl = x.state === 'En cours' ? (x.left >= 0 ? 'reste ' + dur(x.left) : 'dépassé') : x.state === 'Suspendu' ? 'suspendu, reste ' + dur(Math.max(0, x.left)) : x.state; return `<div class="it-sla ${c} ${x.state === 'En cours' && pct >= 75 ? 'warn' : ''}"><div><b>${esc(x.name)}</b><span>${esc(lbl)}${x.due && x.state === 'En cours' ? ' · échéance ' + fmtS(x.due) : ''}</span></div><span class="it-bar"><i style="width:${pct}%"></i></span></div>`; };
  return `<div class="it-slas">${one(s.resp)}${one(s.res)}<small class="it-mut">${esc(X.CAL[s.cal])}</small></div>`;
}
const INC_TABS = {
  notes: (V, i, key, ro) => {
    const L = V.L; const kind = V.ui.q['nk.' + i.id] || 'work';
    return `${ro ? '' : `<div class="it-compose ${kind}"><div class="it-seg" role="radiogroup" aria-label="Type de note"><button type="button" role="radio" aria-checked="${kind === 'work'}" class="${kind === 'work' ? 'on' : ''}" data-a="notekind" data-x="${i.id}|work">${ic('note')}Note de travail <small>(équipe IT)</small></button><button type="button" role="radio" aria-checked="${kind === 'comment'}" class="${kind === 'comment' ? 'on' : ''}" data-a="notekind" data-x="${i.id}|comment">${ic('eye')}Commentaire visible par le client</button></div>
      <textarea data-q="note.${i.id}" rows="3" placeholder="${kind === 'work' ? 'Note interne : diagnostic, actions, pistes…' : 'Message envoyé à ' + esc(Q.name(L, i.caller)) + ' (visible sur le portail et par e-mail)'}" aria-label="Saisir la note">${esc(V.ui.q['note.' + i.id] || '')}</textarea><div class="it-cr">${kind === 'comment' ? `<span class="it-mut">${ic('eye')} L'appelant verra ce message.</span>` : '<span class="it-mut">Invisible pour l\'appelant.</span>'}${btn('Publier', 'notepost', { x: i.id, pri: 1 })}</div></div>`}
      <ol class="it-stream">${i.notes.slice().reverse().map(n => `<li class="${n.kind}"><div class="it-sh">${av(L, n.by)}<b>${esc(Q.name(L, n.by))}</b><span class="it-nt">${n.kind === 'work' ? 'Note de travail' : 'Commentaire'}</span><small>${fmtS(n.t)}</small></div><p>${esc(n.text)}</p></li>`).join('') || '<li class="it-mut">Aucune note pour l\'instant.</li>'}</ol>`;
  },
  res: (V, i, key, ro) => { const v = f => V.val(key, i, f); return `<div class="it-grid">${fld('Code de résolution', sel('resCode', v('resCode'), X.CODES, '-- Aucun --', { dis: ro, label: 'Code de résolution' }))}${fld('Résolu par', roF(i.resolvedBy ? esc(Q.name(V.L, i.resolvedBy)) + ' · ' + fmtS(i.resolvedAt) : ''))}${fld('Notes de résolution', ta('resNotes', v('resNotes'), { dis: ro, rows: 4, label: 'Notes de résolution' }), { full: 1 })}</div>`; },
  sla: (V, i) => { const s = X.sla(V.L, i); return `<div class="it-tw"><table class="it-t"><thead><tr><th>Définition SLA</th><th>Étape</th><th>Écoulé</th><th>Restant</th><th>% écoulé</th><th>Échéance</th><th>Calendrier</th></tr></thead><tbody>${[s.resp, s.res].map(x => `<tr><td>${esc(x.name)}</td><td><span class="it-chip ${SLA_C[x.state]}">${esc(x.state)}</span></td><td>${dur(x.elapsed)}</td><td>${x.left >= 0 ? dur(x.left) : '−' + dur(-x.left)}</td><td><span class="it-bar inl ${SLA_C[x.state]}"><i style="width:${Math.min(100, x.pct)}%"></i></span> ${x.pct} %</td><td>${x.due ? fmtS(x.due) : '—'}</td><td>${esc(X.CAL[s.cal])}</td></tr>`).join('')}</tbody></table></div><p class="it-mut">La prise en charge s'arrête au passage En cours. La résolution est suspendue pendant l'état En attente.</p>`; },
  child: (V, i, key, ro) => { const kids = Q.children(V.L, i.id); return `${ro ? '' : `<div class="it-bar2">${btn('Ajouter des incidents enfants', 'kidsadd', { x: i.id, i: 'plus' })}</div>`}${kids.length ? `<div class="it-tw"><table class="it-t compact"><thead><tr><th>Numéro</th><th>Description courte</th><th>Appelant</th><th>État</th><th></th></tr></thead><tbody>${kids.map(c => `<tr><td>${link(c.num, 'inc/' + c.id)}</td><td>${esc(c.short)}</td><td>${person(V.L, c.caller)}</td><td>${st(c.state)}</td><td>${Q.open(c) ? btn('Détacher', 'kidrm', { x: c.id, cls: 'sm' }) : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="it-empty">Aucun incident enfant. Quand plusieurs appels décrivent la même panne, rattache-les au même parent : on travaille sur le parent, les enfants sont résolus avec lui.</p>'}`; },
  kb: (V, i, key, ro) => { const L = V.L; const q = norm(V.ui.q['kbq.' + i.id] || i.short.split(' ').slice(0, 2).join(' ')); const arts = L.kbs.filter(k => k.state === 'Publié' && (!q || norm(k.title + ' ' + k.body).includes(q))); const att = i.kb.map(id => Q.kb(L, id)).filter(Boolean);
    return `${att.length ? `<h3>Articles joints</h3><ul class="it-kbl">${att.map(k => `<li>${ic('book')}${link(k.num + ' · ' + esc(k.title), 'kb/' + k.id)}</li>`).join('')}</ul>` : ''}<h3>Rechercher dans la base de connaissances</h3><div class="it-fs">${ic('search')}<input type="search" data-q="kbq.${i.id}" value="${esc(V.ui.q['kbq.' + i.id] != null ? V.ui.q['kbq.' + i.id] : '')}" placeholder="${esc(i.short.split(' ').slice(0, 2).join(' '))}" aria-label="Rechercher un article"></div>
      <ul class="it-kbl">${arts.slice(0, 8).map(k => `<li>${ic('book')}<div><b>${link(k.num + ' · ' + esc(k.title), 'kb/' + k.id)}</b><small>${esc(k.type)} · ${esc(String(k.body).replace(/<[^>]+>/g, ' ').slice(0, 110))}…</small></div>${ro || i.kb.includes(k.id) ? '' : btn('Joindre', 'kbattach', { x: i.id + '|' + k.id, cls: 'sm' })}</li>`).join('') || '<li class="it-mut">Aucun article ne correspond.</li>'}</ul>`; },
  major: (V, i) => majorTab(V, i), pir: (V, i) => pirTab(V, i),
  hist: (V, i) => `<ol class="it-hist">${i.hist.slice().reverse().map(h => `<li><small>${fmtS(h.t)}</small><b>${esc(Q.name(V.L, h.by))}</b> ${esc(FN[h.f] || h.f)} : ${esc(Array.isArray(h.v) ? h.v.join(', ') : h.f === 'impact' ? X.IMPACT[h.v] : h.f === 'urgency' ? X.URGENCY[h.v] : h.f === 'group' ? Q.gname(V.L, h.v) : h.f === 'assignee' || h.f === 'caller' ? Q.name(V.L, h.v) : String(h.v))}</li>`).join('')}</ol>`,
};
const FN = { state: 'État', impact: 'Impact', urgency: 'Urgence', group: 'Groupe d\'affectation', assignee: 'Affecté à', cat: 'Catégorie', sub: 'Sous-catégorie', hold: 'Raison de la mise en attente', parent: 'Incident parent', causedBy: 'Causé par le changement', problem: 'Problème', major: 'Incident majeur', short: 'Description courte', desc: 'Description', ci: 'Élément de configuration', svc: 'Service', resCode: 'Code de résolution', resNotes: 'Notes de résolution', caller: 'Appelant', risk: 'Risque', start: 'Début prévu', end: 'Fin prévue', impacted: 'Services impactés', backout: 'Retour arrière', plan: 'Plan de mise en œuvre', back: 'Plan de retour arrière', test: 'Plan de test', ke: 'Erreur connue' };
const AUD = ['Direction', 'Utilisateurs concernés', 'Équipes IT', 'Prestataires'];
function majorTab(V, i) {
  const L = V.L;
  if (i.major === 'proposed') return `${banner('warn', `<b>Proposé comme incident majeur.</b> En tant que gestionnaire des incidents majeurs, accepte-le s'il répond aux critères (service critique interrompu, impact large, urgence forte) ; l'incident passe alors en priorité 1.`)}<div class="it-bar2">${btn('Accepter l\'incident majeur', 'majaccept', { x: i.id, pri: 1, i: 'ok' })}${btn('Refuser', 'majreject', { x: i.id })}</div>`;
  const last = i.comms[i.comms.length - 1]; const due = last && last.next ? last.t + last.next : null; const kids = Q.children(L, i.id);
  const svc = i.svc || 'SVC-WIFI-STADE'; const sst = (L.svcStatus[svc] || {}).status || 'Opérationnel';
  const d = V.ui.q; const k = 'mc.' + i.id;
  return `<div class="it-major"><div class="it-mh"><div><small>Déclaré à</small><b>${fmtH(i.majorAt)}</b></div><div><small>Depuis</small><b>${dur(L.now - i.majorAt)}</b></div><div><small>Incidents enfants</small><b>${kids.length}</b></div><div class="${due != null && L.now > due ? 'ko' : ''}"><small>Prochaine communication</small><b>${due != null ? fmtH(due) : last ? '—' : 'à envoyer'}</b></div><div><small>Statut publié (${esc(Q.ciname(L, svc))})</small><b>${esc(sst)}</b></div></div>
    <section class="it-sub"><h3>${ic('phone')}Pont de crise</h3>${i.bridge ? `<p>${ic('ok', 'okc')} Ouvert à ${fmtH(i.bridge.at)} · ${esc(i.bridge.link)} · ${i.bridge.groups.map(g => `<span class="it-chip">${esc(Q.gname(L, g))}</span>`).join(' ')}</p>` : '<p class="it-mut">Pas encore ouvert. Invite les équipes qui peuvent agir, pas tout le monde.</p>'}
      <div class="it-checks">${L.groups.map(g => `<label><input type="checkbox" data-q="br.${i.id}.${g.id}" ${d['br.' + i.id + '.' + g.id] === 'on' || (i.bridge && i.bridge.groups.includes(g.id)) ? 'checked' : ''} ${i.bridge && i.bridge.groups.includes(g.id) ? 'disabled' : ''}> ${esc(g.name)}</label>`).join('')}</div>${btn(i.bridge ? 'Ajouter au pont' : 'Ouvrir le pont de crise', 'bridge', { x: i.id, i: 'phone' })}</section>
    <section class="it-sub"><h3>${ic('mega')}Communications</h3>
      <div class="it-grid">${fld('Type', `<select data-q="${k}.kind" aria-label="Type de communication">${opts(['Initiale', 'Mise à jour', 'Résolution'], d[k + '.kind'] || (i.comms.length ? (Q.open(i) ? 'Mise à jour' : 'Résolution') : 'Initiale'))}</select>`)}${fld('Prochaine mise à jour dans', `<select data-q="${k}.next" aria-label="Prochaine mise à jour">${opts([['15', '15 min'], ['30', '30 min'], ['60', '1 h'], ['', 'Aucune (fin)']], d[k + '.next'] != null ? d[k + '.next'] : '30')}</select>`)}
      ${fld('Destinataires', `<div class="it-checks">${AUD.map(a => `<label><input type="checkbox" data-q="${k}.aud.${a}" ${d[k + '.aud.' + a] === 'off' ? '' : (d[k + '.aud.' + a] === 'on' || a !== 'Prestataires') ? 'checked' : ''}> ${a}</label>`).join('')}</div>`, { full: 1 })}
      ${fld('Message', `<textarea data-q="${k}.text" rows="3" aria-label="Message">${esc(d[k + '.text'] || '')}</textarea><div class="it-cr">${btn('Préremplir avec le modèle', 'commtpl', { x: i.id, cls: 'sm' })}${btn('Envoyer la communication', 'comm', { x: i.id, pri: 1, i: 'mega' })}</div>`, { full: 1 })}</div>
      <ol class="it-comms">${i.comms.slice().reverse().map(c => `<li><div><b>${esc(c.kind)}</b> · ${fmtH(c.t)} · ${c.aud.map(esc).join(', ')}${c.next ? ` · prochain point ${fmtH(c.t + c.next)}` : ''}</div><p>${esc(c.text)}</p></li>`).join('') || '<li class="it-mut">Aucune communication envoyée.</li>'}</ol></section>
    <section class="it-sub"><h3>${ic('status')}Page de statut</h3><p>${link('Ouvrir la page de statut', 'status')} pour publier l'état du service aux utilisateurs.</p></section></div>`;
}
function pirTab(V, i) {
  const L = V.L; const p = i.pir || {}; const k = 'pir.' + i.id; const d = V.ui.q;
  const auto = [`${fmtH(i.opened)} ouverture de ${i.num} (${i.channel})`].concat(i.hist.filter(h => ['major', 'state', 'causedBy'].includes(h.f)).map(h => `${fmtH(h.t)} ${FN[h.f]} : ${h.f === 'major' ? (h.v === 'accepted' ? 'accepté' : h.v) : h.v}`), i.comms.map(c => `${fmtH(c.t)} communication ${c.kind.toLowerCase()}`)).join('\n');
  if (p.done) return `${banner('ok', `<b>Revue post-incident terminée</b> le ${fmtS(p.at)}.`)}<div class="it-grid">${fld('Chronologie', roF(`<pre class="it-pre">${esc(p.timeline || auto)}</pre>`), { full: 1 })}${fld('Cause', roF(esc(p.cause)), { full: 1 })}${fld('Actions d\'amélioration', roF('<ul>' + (p.actions || []).filter(Boolean).map(a => `<li>${esc(a)}</li>`).join('') + '</ul>'), { full: 1 })}</div>`;
  return `${Q.open(i) ? banner('info', 'La revue post-incident se fait <b>après</b> le rétablissement, à froid, sans chercher de coupable : que s\'est-il passé, pourquoi, qu\'est-ce qu\'on change ?') : ''}<div class="it-grid">
    ${fld('Chronologie', `<textarea data-q="${k}.timeline" rows="5" aria-label="Chronologie">${esc(d[k + '.timeline'] != null ? d[k + '.timeline'] : (p.timeline || auto))}</textarea>`, { full: 1 })}
    ${fld('Cause (technique et organisationnelle)', `<textarea data-q="${k}.cause" rows="3" aria-label="Cause">${esc(d[k + '.cause'] != null ? d[k + '.cause'] : (p.cause || ''))}</textarea>`, { full: 1, req: 1 })}
    ${[0, 1, 2].map(n => fld('Action d\'amélioration ' + (n + 1), `<input type="text" data-q="${k}.a${n}" value="${esc(d[k + '.a' + n] != null ? d[k + '.a' + n] : ((p.actions || [])[n] || ''))}" aria-label="Action ${n + 1}">`, { full: 1, req: n === 0 })).join('')}
    </div><div class="it-bar2">${btn('Enregistrer le brouillon', 'pirsave', { x: i.id })}${btn('Terminer la revue', 'pirdone', { x: i.id, pri: 1, i: 'ok' })}</div>`;
}
function incNew(V) {
  const L = V.L; const key = 'inc:new'; const d = V.draft(key); const v = f => d[f] !== undefined ? d[f] : { impact: 3, urgency: 3, channel: 'Téléphone' }[f];
  const grp = Q.group(L, v('group'));
  return `<div class="it-pg it-form" data-rec="${key}">${head('Nouvel incident', 'Les champs marqués * sont obligatoires.', btn('Envoyer', 'incnew', { pri: 1, i: 'save' }), 'list/inc/open')}<div class="it-grid">
    ${fld('Appelant', sel('caller', v('caller'), PEOPLE_OPTS(L), '-- Choisir --', { label: 'Appelant' }), { req: 1 })}${fld('Canal', sel('channel', v('channel'), X.CHANNELS, null, { label: 'Canal' }))}
    ${fld('Catégorie', sel('cat', v('cat'), Object.keys(X.CATS), '-- Aucun --', { label: 'Catégorie' }))}${fld('Sous-catégorie', sel('sub', v('sub'), X.CATS[v('cat')] || [], '-- Aucun --', { label: 'Sous-catégorie' }))}
    ${fld('Service', sel('svc', v('svc'), SVC_OPTS(L), '-- Aucun --', { label: 'Service' }))}${fld('Élément de configuration', sel('ci', v('ci'), CI_OPTS(L), '-- Aucun --', { label: 'Élément de configuration' }))}
    ${fld('Impact', sel('impact', v('impact'), Object.entries(X.IMPACT), null, { num: 1, label: 'Impact' }))}${fld('Urgence', sel('urgency', v('urgency'), Object.entries(X.URGENCY), null, { num: 1, label: 'Urgence' }))}
    ${fld('Groupe d\'affectation', sel('group', v('group'), L.groups.map(g => [g.id, g.name]), '-- Aucun --', { label: 'Groupe' }))}${fld('Affecté à', sel('assignee', v('assignee'), grp ? grp.members.map(m => [m, Q.name(L, m)]) : [], '-- Aucun --', { label: 'Affecté à' }))}
    ${fld('Priorité', roF(pill(X.prio(v('impact'), v('urgency')))))}${fld('', '')}
    ${fld('Description courte', inp('short', v('short'), { label: 'Description courte' }), { full: 1, req: 1 })}${fld('Description', ta('desc', v('desc'), { label: 'Description' }), { full: 1 })}</div></div>`;
}

// ---------------------------------------------------------------- demandes et catalogue
PAGES.catalog = (V, p) => {
  const L = V.L;
  if (p[1]) { const it = X.CATALOG.find(c => c.id === p[1]); if (!it) return ''; const k = 'cat.' + it.id; const d = V.ui.q;
    return `<div class="it-pg">${head(esc(it.name), esc(it.cat) + ' · délai annoncé ' + esc(it.delay), '', 'catalog')}<div class="it-card"><p>${esc(it.desc)}</p><p class="it-mut">Approbation : ${it.appr === 'none' ? 'aucune (pré-approuvé)' : it.appr === 'owner' ? 'propriétaire de la ressource' : 'responsable hiérarchique'} · Groupe de traitement : ${esc(Q.gname(L, it.grp))}</p>
      <div class="it-grid">${fld('Demandé pour', `<select data-q="${k}.for" aria-label="Demandé pour">${opts(PEOPLE_OPTS(L), d[k + '.for'] || L.me)}</select>`, { req: 1 })}${it.vars.map((x, n) => fld(esc(x), `<input type="text" data-q="${k}.v${n}" value="${esc(d[k + '.v' + n] || '')}" aria-label="${esc(x)}">`)).join('')}</div>
      <div class="it-bar2">${btn('Commander', 'order', { x: it.id, pri: 1, i: 'cart' })}</div></div></div>`; }
  const cats = [...new Set(X.CATALOG.map(c => c.cat))];
  return `<div class="it-pg">${head('Catalogue de services', 'Ce que les collaborateurs peuvent demander. Une demande n\'est pas un incident : rien n\'est cassé, on veut quelque chose.')}${cats.map(c => `<h2 class="it-h2">${esc(c)}</h2><div class="it-cards">${X.CATALOG.filter(x => x.cat === c).map(x => `<button type="button" class="it-cat" data-go="catalog/${x.id}">${ic('cart')}<b>${esc(x.name)}</b><span>${esc(x.desc)}</span><small>${esc(x.delay)}</small></button>`).join('')}</div>`).join('')}</div>`;
};
PAGES.ritm = (V, p) => {
  const L = V.L; const r = Q.ritm(L, p[1]); if (!r) return '';
  return `<div class="it-pg">${head(`Élément demandé <span class="it-mono">${r.num}</span>`, `${st(r.state)} · demande ${r.req}`, '', 'list/ritm/open')}<div class="it-grid">${fld('Article', roF(esc(r.name)))}${fld('Demandé pour', roF(person(L, r.for)))}${fld('Ouvert', roF(fmt(r.opened) + ' par ' + esc(Q.name(L, r.by))))}${fld('Groupe de traitement', roF(esc(Q.gname(L, r.group))))}${fld('Origine', roF(r.from ? link(r.from, 'inc/' + r.from) + ' (incident converti)' : 'Portail'))}${fld('Variables', roF(Object.entries(r.vars || {}).map(([k, v]) => `<div><small class="it-mut">${esc(k)}</small> ${esc(v)}</div>`).join('')), { full: 1 })}</div>
    <h3>Approbations</h3>${r.appr.length ? `<ul class="it-appr">${r.appr.map(a => `<li>${av(L, a.who)}<b>${esc(Q.name(L, a.who))}</b><span class="it-chip">${esc(a.state)}</span></li>`).join('')}</ul>` : '<p class="it-mut">Article pré-approuvé.</p>'}</div>`;
};

// ---------------------------------------------------------------- problèmes
PAGES.prb = (V, p) => {
  const L = V.L;
  if (p[1] === 'new') { const key = 'prb:new'; const d = V.draft(key); return `<div class="it-pg it-form" data-rec="${key}">${head('Nouveau problème', '', btn('Envoyer', 'prbnew', { pri: 1, i: 'save' }), 'list/prb/open')}<div class="it-grid">${fld('Énoncé du problème', inp('short', d.short, { label: 'Énoncé' }), { full: 1, req: 1 })}${fld('Service', sel('svc', d.svc, SVC_OPTS(L), '-- Aucun --', { label: 'Service' }))}${fld('Élément de configuration', sel('ci', d.ci, CI_OPTS(L), '-- Aucun --', { label: 'CI' }))}${fld('Groupe', sel('group', d.group || 'NET', L.groups.map(g => [g.id, g.name]), null, { label: 'Groupe' }))}${fld('Description', ta('desc', d.desc), { full: 1 })}</div></div>`; }
  const pr = Q.prb(L, p[1]); if (!pr) return '';
  const key = 'prb:' + pr.id; const v = f => V.val(key, pr, f); const incs = L.incs.filter(i => i.problem === pr.id);
  const tab = curTab(V, key, 'rca');
  const acts = `${dirtyBadge(V, key)}${btn('Enregistrer', 'prbsave', { x: pr.id, pri: 1, i: 'save' })}${pr.ke ? (pr.kb ? '' : btn('Créer l\'article d\'erreur connue', 'prbkb', { x: pr.id, i: 'book' })) : btn('Publier comme erreur connue', 'prbke', { x: pr.id, i: 'flag' })}${pr.fix ? '' : btn('Créer un changement', 'prbchg', { x: pr.id, i: 'chg' })}`;
  const causes = L.sx.causes;
  return `<div class="it-pg it-form" data-rec="${key}">${head(`Problème <span class="it-mono">${pr.num}</span>`, `${pill(X.prio(v('impact'), v('urgency')))} ${st(pr.state)}${pr.ke ? ' <span class="it-chip ok">Erreur connue</span>' : ''}`, acts, 'list/prb/open')}
    <div class="it-grid">${fld('Énoncé du problème', inp('short', v('short'), { label: 'Énoncé' }), { full: 1, req: 1 })}${fld('État', sel('state', v('state'), X.PRB_STATES, null, { label: 'État' }))}${fld('Groupe d\'affectation', sel('group', v('group'), L.groups.map(g => [g.id, g.name]), null, { label: 'Groupe' }))}
      ${fld('Service', sel('svc', v('svc'), SVC_OPTS(L), '-- Aucun --', { label: 'Service' }))}${fld('Élément de configuration', sel('ci', v('ci'), CI_OPTS(L), '-- Aucun --', { label: 'CI' }))}
      ${fld('Impact', sel('impact', v('impact'), Object.entries(X.IMPACT), null, { num: 1, label: 'Impact' }))}${fld('Urgence', sel('urgency', v('urgency'), Object.entries(X.URGENCY), null, { num: 1, label: 'Urgence' }))}
      ${fld('Changement de correction', roF(pr.fix ? link(pr.fix, 'chg/' + pr.fix) : ''))}${fld('Article d\'erreur connue', roF(pr.kb ? link(pr.kb, 'kb/' + pr.kb) : ''))}</div>
    ${tabs(V, key, [['rca', 'Analyse des causes'], ['wa', 'Solution de contournement'], ['incs', 'Incidents', incs.length], ['hist', 'Historique']], tab)}<div class="it-tabp">
    ${tab === 'rca' ? `<p class="it-mut">Méthode des 5 pourquoi : pars du symptôme et demande « pourquoi ? » jusqu'à une cause sur laquelle on peut agir.</p><ol class="it-whys">${[0, 1, 2, 3, 4].map(n => `<li><label>Pourquoi ${n + 1} ?</label><input type="text" data-f="whys.${n}" value="${esc((v('whys') || [])[n] || '')}" aria-label="Pourquoi ${n + 1}"></li>`).join('')}</ol>
      ${fld('Cause racine', causes ? sel('cause', v('cause'), causes, '-- Hypothèse retenue --', { label: 'Cause racine' }) : ta('cause', v('cause'), { label: 'Cause racine' }), { full: 1, req: 1 })}${fld('Notes d\'analyse', ta('causeNotes', v('causeNotes'), { label: 'Notes d\'analyse' }), { full: 1 })}` : ''}
    ${tab === 'wa' ? `${fld('Solution de contournement', ta('workaround', v('workaround'), { rows: 4, label: 'Solution de contournement', ph: 'Ce que le Service Desk fait pour rétablir le service en attendant la correction définitive.' }), { full: 1 })}<p class="it-mut">Cause identifiée + contournement documenté = <b>erreur connue</b>. Le Service Desk peut alors résoudre les nouveaux incidents vite, sans réinventer la solution.</p>` : ''}
    ${tab === 'incs' ? `<div class="it-bar2">${btn('Ajouter des incidents', 'prbadd', { x: pr.id, i: 'plus' })}</div>${incs.length ? `<div class="it-tw"><table class="it-t compact"><thead><tr><th>Numéro</th><th>Ouvert</th><th>Description courte</th><th>État</th><th></th></tr></thead><tbody>${incs.map(i => `<tr><td>${link(i.num, 'inc/' + i.id)}</td><td class="it-nw">${fmtS(i.opened)}</td><td>${esc(i.short)}</td><td>${st(i.state)}</td><td>${btn('Détacher', 'prbrm', { x: pr.id + '|' + i.id, cls: 'sm' })}</td></tr>`).join('')}</tbody></table></div>` : '<p class="it-empty">Aucun incident lié.</p>'}` : ''}
    ${tab === 'hist' ? `<ol class="it-hist">${pr.hist.slice().reverse().map(h => `<li><small>${fmtS(h.t)}</small><b>${esc(Q.name(L, h.by))}</b> ${esc(FN[h.f] || h.f)} : ${esc(String(h.v))}</li>`).join('') || '<li class="it-mut">—</li>'}</ol>` : ''}</div></div>`;
};

// ---------------------------------------------------------------- changements
PAGES.chg = (V, p) => {
  const L = V.L;
  if (p[1] === 'new') return chgNew(V, p);
  const c = Q.chg(L, p[1]); if (!c) return '';
  const key = 'chg:' + c.id; const v = f => V.val(key, c, f); const ro = ['Clos', 'Annulé'].includes(c.state);
  const tmp = Object.assign({}, c, V.ui.dr[key] || {}); const conf = X.conflicts(L, tmp);
  const grp = Q.group(L, v('group'));
  const actBtns = ro ? '' : `${dirtyBadge(V, key)}${btn('Enregistrer', 'chgsave', { x: c.id, pri: 1, i: 'save' })}${c.state === 'Nouveau' && c.type !== 'standard' ? btn('Demander l\'approbation', 'chgsubmit', { x: c.id, i: 'users' }) : ''}${['Autorisation'].includes(c.state) ? btn('Revenir à Nouveau', 'chgwithdraw', { x: c.id, i: 'undo' }) : ''}${c.state === 'Planifié' ? btn('Mettre en œuvre', 'chgimpl', { x: c.id, i: 'play' }) : ''}${c.state === 'Mise en œuvre' ? btn('Terminer la mise en œuvre', 'chgreview', { x: c.id, i: 'ok' }) : ''}${['Mise en œuvre', 'Revue'].includes(c.state) ? btn('Exécuter le retour arrière', 'chgbackout', { x: c.id, i: 'undo', cls: 'danger' }) : ''}${c.state === 'Revue' ? btn('Clore', 'chgclose', { x: c.id, i: 'ok' }) : ''}${!['Mise en œuvre', 'Revue'].includes(c.state) ? btn('Annuler', 'chgcancel', { x: c.id }) : ''}`;
  const tab = curTab(V, key, 'plan');
  const ap = c.approvals || [];
  return `<div class="it-pg it-form" data-rec="${key}">${head(`Changement <span class="it-mono">${c.num}</span>`, `<span class="it-ct ${c.type}">${X.CHG_TYPES[c.type]}</span> ${st(c.state)}${c.risk ? ` <span class="it-chip ${/élevé/i.test(c.risk) ? 'ko' : c.risk === 'Modéré' ? 'warn' : ''}">Risque ${esc(c.risk)}</span>` : ''}${c.backedOut ? ' <span class="it-chip warn">Retour arrière exécuté</span>' : ''}`, actBtns, 'list/chg/open')}
    ${chgFlow(c)}
    ${c.state === 'Nouveau' && c.rejected ? banner('err', `<b>Refusé par le CAB.</b> ${esc((c.notes.filter(n => /refusé/.test(n.text)).pop() || {}).text || '')}`) : ''}
    <div class="it-grid">${fld('Numéro', roF(`<span class="it-mono">${c.num}</span>`))}${fld('Demandé par', roF(esc(Q.name(L, c.by)) + ' · ' + fmtS(c.opened)))}
      ${fld('Élément de configuration', sel('ci', v('ci'), CI_OPTS(L), '-- Aucun --', { dis: ro, label: 'Élément de configuration' }) + (v('ci') ? ` <button type="button" class="it-ib sm" data-go="ci/${esc(v('ci'))}/impact" title="Analyse d'impact" aria-label="Analyse d'impact">${ic('db')}</button>` : ''), { req: 1 })}${fld('Modèle', roF(c.tpl ? esc((X.TEMPLATES.find(t => t.id === c.tpl) || {}).name || c.tpl) : ''))}
      ${fld('Groupe d\'affectation', sel('group', v('group'), L.groups.map(g => [g.id, g.name]), null, { dis: ro, label: 'Groupe' }))}${fld('Affecté à', sel('assignee', v('assignee'), grp ? grp.members.map(m => [m, Q.name(L, m)]) : [], '-- Aucun --', { dis: ro, label: 'Affecté à' }))}
      ${fld('Description courte', inp('short', v('short'), { dis: ro, label: 'Description courte' }), { full: 1, req: 1 })}${fld('Justification', ta('just', v('just'), { dis: ro, rows: 2, label: 'Justification' }), { full: 1 })}
      ${c.problem ? fld('Problème', roF(link(c.problem, 'prb/' + c.problem))) : ''}</div>
    ${tabs(V, key, [['plan', 'Planification'], ['plans', 'Plans'], ['risk', 'Évaluation des risques'], ['svc', 'Services impactés', (c.impacted || []).length], ['appr', 'Approbations', ap.length || null], ['notes', 'Notes', c.notes.length || null], ['hist', 'Historique']], tab)}<div class="it-tabp">${CHG_TABS[tab](V, c, key, ro, conf)}</div></div>`;
};
function chgFlow(c) { const s = ['Nouveau', 'Autorisation', 'Planifié', 'Mise en œuvre', 'Revue', 'Clos']; const k = c.state === 'Évaluation' ? 0 : s.indexOf(c.state); return `<ol class="it-flow">${s.map((x, n) => `<li class="${n < k ? 'done' : n === k ? 'on' : ''}">${esc(x)}</li>`).join('')}${c.state === 'Annulé' ? '<li class="on ko">Annulé</li>' : ''}</ol>`; }
const CHG_TABS = {
  plan: (V, c, key, ro, conf) => { const v = f => V.val(key, c, f); return `<div class="it-grid">${fld('Début prévu', `<input type="datetime-local" data-f="start" value="${v('start') != null ? toLocal(v('start')) : ''}" ${ro ? 'disabled' : ''} aria-label="Début prévu">`, { req: 1 })}${fld('Fin prévue', `<input type="datetime-local" data-f="end" value="${v('end') != null ? toLocal(v('end')) : ''}" ${ro ? 'disabled' : ''} aria-label="Fin prévue">`, { req: 1 })}</div>
    <h3>Conflits</h3>${v('start') == null ? '<p class="it-mut">Choisis une fenêtre pour vérifier les conflits.</p>' : conf.length ? `<ul class="it-conf">${conf.map(x => `<li class="${x.soft ? 'soft' : ''}">${ic(x.soft ? 'info' : 'warn')}<span>${esc(x.t)}</span>${x.kind === 'chg' ? link('Ouvrir', 'chg/' + x.ref) : ''}</li>`).join('')}</ul>` : banner('ok', 'Aucun conflit : ni gel, ni changement concurrent sur des éléments liés.')}
    <p>${link('Voir le calendrier des changements', 'calendar')} · Fenêtre de maintenance standard : mardi, mercredi, jeudi 22 h-2 h.</p>`; },
  plans: (V, c, key, ro) => { const v = f => V.val(key, c, f); return `<div class="it-grid">${fld('Plan de mise en œuvre', ta('plan', v('plan'), { dis: ro, rows: 4, label: 'Plan de mise en œuvre', ph: 'Étapes, dans l\'ordre, avec les points de contrôle.' }), { full: 1, req: 1 })}${fld('Plan de retour arrière', ta('back', v('back'), { dis: ro, rows: 3, label: 'Plan de retour arrière', ph: 'Critère de décision, étapes pour revenir à l\'état initial, durée.' }), { full: 1, req: 1 })}${fld('Plan de test', ta('test', v('test'), { dis: ro, rows: 2, label: 'Plan de test', ph: 'Comment prouver que tout fonctionne après.' }), { full: 1, req: 1 })}</div>`; },
  risk: (V, c, key, ro) => { const a = V.ui.q['risk.' + c.id] || c.riskA || {}; return `${c.type === 'standard' ? banner('info', 'Changement standard : risque évalué une fois pour toutes dans le modèle.') : ''}<ol class="it-rq">${X.RISK_Q.map(q => `<li><b>${esc(q.t)}</b><div>${q.o.map(([t, val]) => `<label><input type="radio" name="rq-${c.id}-${q.k}" data-a="riskans" data-x="${c.id}|${q.k}|${val}" ${String(a[q.k]) === String(val) ? 'checked' : ''} ${ro ? 'disabled' : ''}> ${esc(t)}</label>`).join('')}</div></li>`).join('')}</ol><div class="it-bar2">${btn('Exécuter l\'évaluation des risques', 'riskrun', { x: c.id, pri: 1, dis: ro || c.type === 'standard' })}${c.risk ? `<span class="it-chip ${/élevé/i.test(c.risk) ? 'ko' : c.risk === 'Modéré' ? 'warn' : ''}">Risque calculé : ${esc(c.risk)}</span>` : ''}</div>`; },
  svc: (V, c, key, ro) => { const L = V.L; return `<div class="it-bar2">${btn('Actualiser les services impactés', 'chgimpacted', { x: c.id, i: 'db', dis: ro })}${c.ci ? link('Analyse d\'impact de ' + esc(Q.ciname(L, c.ci)), 'ci/' + c.ci + '/impact') : ''}</div>${(c.impacted || []).length ? `<ul class="it-svcl">${c.impacted.map(s => { const ci = Q.ci(L, s) || {}; return `<li><span class="it-dot ${ci.crit === 1 ? 'ko' : 'warn'}"></span>${link(esc(ci.name || s), 'ci/' + s)}<small>Criticité ${ci.crit || '?'} · propriétaire ${esc(Q.name(L, ci.owner))}</small></li>`; }).join('')}</ul>` : '<p class="it-empty">Aucun service impacté renseigné. Le bouton calcule la liste à partir de la CMDB (relations de dépendance de l\'élément de configuration).</p>'}`; },
  appr: (V, c) => { const L = V.L; return (c.approvals || []).length ? `<ul class="it-appr">${c.approvals.map(a => `<li>${a.who === 'modèle' ? `<span class="it-av">${ic('copy')}</span><b>Modèle standard</b>` : `${av(L, a.who)}<b>${esc(Q.name(L, a.who))}</b><small>${esc(a.role || '')}</small>`}<span class="it-chip ${a.state === 'Approuvée' || a.state === 'Pré-approuvé' ? 'ok' : a.state === 'Rejetée' ? 'ko' : 'warn'}">${esc(a.state)}</span>${a.why && a.why !== 'OK' ? `<p>${esc(a.why)}</p>` : ''}</li>`).join('')}</ul>${c.state === 'Autorisation' ? `<p>${link('Ouvrir l\'atelier CAB', 'cab')} pour tenir la réunion.</p>` : ''}` : '<p class="it-empty">Pas encore d\'approbation demandée.</p>'; },
  notes: (V, c, key, ro) => `${ro ? '' : `<div class="it-compose work"><textarea data-q="cnote.${c.id}" rows="2" aria-label="Note de travail" placeholder="Note de travail">${esc(V.ui.q['cnote.' + c.id] || '')}</textarea><div class="it-cr"><span></span>${btn('Publier', 'chgnote', { x: c.id, pri: 1 })}</div></div>`}<ol class="it-stream">${c.notes.slice().reverse().map(n => `<li class="work"><div class="it-sh">${av(V.L, n.by)}<b>${esc(Q.name(V.L, n.by))}</b><small>${fmtS(n.t)}</small></div><p>${esc(n.text)}</p></li>`).join('') || '<li class="it-mut">Aucune note.</li>'}</ol>`,
  hist: (V, c) => `<ol class="it-hist">${c.hist.slice().reverse().map(h => `<li><small>${fmtS(h.t)}</small><b>${esc(Q.name(V.L, h.by))}</b> ${esc(FN[h.f] || h.f)} : ${esc(h.f === 'start' || h.f === 'end' ? fmtS(h.v) : Array.isArray(h.v) ? h.v.join(', ') : String(h.v))}</li>`).join('') || '<li class="it-mut">—</li>'}</ol>`,
};
function chgNew(V, p) {
  const L = V.L;
  if (!p[2]) return `<div class="it-pg">${head('Créer un changement', 'Choisis le type : il décide du circuit d\'autorisation.', '', 'list/chg/open')}<div class="it-cards three">
    <button type="button" class="it-cat" data-go="tpl">${ic('copy')}<b>Standard</b><span>Faible risque, fréquent, procédure éprouvée : pré-autorisé via un modèle. Pas de CAB.</span><small>Depuis un modèle</small></button>
    <button type="button" class="it-cat" data-go="chg/new/normal">${ic('chg')}<b>Normal</b><span>Évalué, planifié et autorisé (CAB ou autorité de changement selon le risque).</span><small>Le cas général</small></button>
    <button type="button" class="it-cat" data-go="chg/new/urgent">${ic('alert')}<b>Urgent</b><span>À mettre en œuvre au plus vite pour résoudre un incident ou corriger une faille : autorisation accélérée (ECAB).</span><small>Exceptionnel</small></button></div></div>`;
  const type = p[2]; const tpl = type === 'standard' ? X.TEMPLATES.find(t => t.id === p[3]) : null;
  const key = 'chg:new.' + type + (tpl ? '.' + tpl.id : ''); const d = V.draft(key); const v = f => d[f] !== undefined ? d[f] : tpl ? { short: tpl.name, ci: tpl.ci, group: tpl.grp }[f] : { group: 'NET', assignee: 'ql' }[f];
  const grp = Q.group(L, v('group'));
  return `<div class="it-pg it-form" data-rec="${key}">${head(`Nouveau changement ${X.CHG_TYPES[type].toLowerCase()}`, tpl ? 'Modèle : ' + esc(tpl.name) : 'Renseigne l\'essentiel : plans, risque et planification se complètent ensuite sur la fiche.', btn(tpl ? 'Créer et planifier' : 'Envoyer', 'chgnew', { pri: 1, i: 'save', x: type + '|' + (tpl ? tpl.id : '') }), tpl ? 'tpl' : 'chg/new')}
    ${type === 'urgent' ? banner('warn', 'Un changement <b>urgent</b> est réservé à ce qui ne peut pas attendre le circuit normal (incident en cours, faille exploitée). Tout le reste passe en normal ou en standard.') : ''}
    <div class="it-grid">${fld('Description courte', inp('short', v('short'), { label: 'Description courte' }), { full: 1, req: 1 })}${fld('Élément de configuration', sel('ci', v('ci'), CI_OPTS(L), '-- Aucun --', { label: 'Élément de configuration' }), { req: 1 })}${fld('Groupe d\'affectation', sel('group', v('group'), L.groups.map(g => [g.id, g.name]), null, { label: 'Groupe' }))}
    ${fld('Affecté à', sel('assignee', v('assignee'), grp ? grp.members.map(m => [m, Q.name(L, m)]) : [], '-- Aucun --', { label: 'Affecté à' }))}${fld('Début prévu', `<input type="datetime-local" data-f="start" value="${v('start') != null ? toLocal(v('start')) : ''}" aria-label="Début prévu">`, { req: !!tpl })}
    ${tpl ? '' : fld('Fin prévue', `<input type="datetime-local" data-f="end" value="${v('end') != null ? toLocal(v('end')) : ''}" aria-label="Fin prévue">`)}
    ${fld('Justification', ta('just', v('just'), { rows: 2, label: 'Justification' }), { full: 1 })}
    ${tpl ? fld('Plans (issus du modèle)', roF(`<p><b>Mise en œuvre :</b> ${esc(tpl.plan)}</p><p><b>Retour arrière :</b> ${esc(tpl.back)}</p><p><b>Test :</b> ${esc(tpl.test)}</p>`), { full: 1 }) : ''}</div></div>`;
}
PAGES.tpl = (V) => `<div class="it-pg">${head('Modèles de changement standard', 'Pré-autorisés par le CAB : le risque, les plans et les tests sont connus. On les utilise tels quels, sans détourner leur périmètre.', '', 'chg/new')}<div class="it-tw"><table class="it-t"><thead><tr><th>Modèle</th><th>Élément type</th><th>Groupe</th><th>Risque</th><th>Durée</th><th></th></tr></thead><tbody>${X.TEMPLATES.map(t => `<tr><td><b>${esc(t.name)}</b><br><small class="it-mut">${esc(t.plan)}</small></td><td>${esc(Q.ciname(V.L, t.ci))}</td><td>${esc(Q.gname(V.L, t.grp))}</td><td>${esc(t.risk)}</td><td>${dur(t.dur)}</td><td><button type="button" class="it-btn sm pri" data-go="chg/new/standard/${t.id}"><span>Utiliser ce modèle</span></button></td></tr>`).join('')}</tbody></table></div></div>`;

// ---------------------------------------------------------------- calendrier et CAB
PAGES.calendar = (V) => {
  const L = V.L; const w0 = V.ui.week != null ? V.ui.week : U.dayStart(L.now) - ((U.dow(L.now) + 6) % 7) * U.D;
  const days = [0, 1, 2, 3, 4, 5, 6].map(k => w0 + k * U.D); const HPX = 15; const H = 24 * HPX;
  const seg = (a, b, d) => { const s = Math.max(a, d), e = Math.min(b, d + U.D); return e > s ? [(s - d) / 60 * HPX, (e - s) / 60 * HPX] : null; };
  const chgs = L.chgs.filter(c => c.start != null && c.state !== 'Annulé');
  const col = d => { let h = ''; for (const b of L.blackouts) { const s = seg(b.start, b.end, d); if (s) h += `<div class="it-cb" style="top:${s[0]}px;height:${s[1]}px" title="${esc(b.name)}"><span>${esc(b.name)}</span></div>`; }
    for (const c of chgs) { const s = seg(c.start, Math.max(c.end || c.start + 30, c.start + 20), d); if (s) h += `<button type="button" class="it-cc ${c.type} ${stc(c.state)} ${X.hardConflicts(L, c).length && !['Clos', 'Revue'].includes(c.state) ? 'conf' : ''}" style="top:${s[0]}px;height:${Math.max(16, s[1])}px" data-go="chg/${c.id}" title="${esc(c.num + ' · ' + c.short + ' · ' + c.state)}"><b>${c.num.slice(-5)}</b> ${esc(c.short)}</button>`; }
    if (L.now >= d && L.now < d + U.D) h += `<div class="it-now" style="top:${(L.now - d) / 60 * HPX}px"></div>`; return h; };
  return `<div class="it-pg">${head('Calendrier des changements', `Semaine du ${esc(U.fmtDay(w0))} · gels en hachures, conflits soulignés en rouge`, `${btn('', 'week', { x: '-1', i: 'chevl', cls: 'icon', title: 'Semaine précédente' })}${btn('Cette semaine', 'week', { x: '0' })}${btn('', 'week', { x: '1', i: 'chevr', cls: 'icon', title: 'Semaine suivante' })}`)}
    <div class="it-cal"><div class="it-calh"><span></span>${days.map(d => `<b class="${U.dow(d) === 0 || U.dow(d) === 6 ? 'we' : ''}">${esc(U.fmtDay(d))}</b>`).join('')}</div><div class="it-calb" style="height:${H}px"><div class="it-calr">${[0, 3, 6, 9, 12, 15, 18, 21].map(h => `<span style="top:${h * HPX}px">${h} h</span>`).join('')}</div>${days.map(d => `<div class="it-cald">${[22, 23, 0, 1].map(h => '').join('')}${col(d)}</div>`).join('')}</div></div>
    <div class="it-leg"><span><i class="it-lg nb"></i>Gel des changements</span><span><i class="it-lg normal"></i>Normal</span><span><i class="it-lg standard"></i>Standard</span><span><i class="it-lg urgent"></i>Urgent</span><span><i class="it-lg conf"></i>En conflit</span></div>
    <h2 class="it-h2">Périodes de gel</h2><ul class="it-svcl">${L.blackouts.map(b => `<li><span class="it-dot ko"></span><b>${esc(b.name)}</b><small>${fmtS(b.start)} → ${fmtS(b.end)} · ${esc(b.scope === 'Tout le SI' ? 'Tout le SI' : Q.ciname(L, b.scope))}</small></li>`).join('')}</ul></div>`;
};
PAGES.cab = (V) => {
  const L = V.L; const ag = L.chgs.filter(c => c.state === 'Autorisation'); const done = L.chgs.filter(c => c.cabAt != null || c.rejected).sort((a, b) => (b.cabAt || 0) - (a.cabAt || 0)).slice(0, 6);
  const card = c => { const conf = X.hardConflicts(L, c); return `<article class="it-cabc"><header>${link(`<span class="it-mono">${c.num}</span>`, 'chg/' + c.id)} <span class="it-ct ${c.type}">${X.CHG_TYPES[c.type]}</span> <span class="it-chip ${/élevé/i.test(c.risk) ? 'ko' : 'warn'}">Risque ${esc(c.risk || '?')}</span></header><h3>${esc(c.short)}</h3><dl><dt>Élément</dt><dd>${esc(Q.ciname(L, c.ci))}</dd><dt>Fenêtre</dt><dd>${fmtS(c.start)} → ${fmtS(c.end)}</dd><dt>Services impactés</dt><dd>${(c.impacted || []).map(s => esc(Q.ciname(L, s))).join(', ') || '<span class="it-ko">non renseignés</span>'}</dd><dt>Retour arrière</dt><dd>${esc(c.back || '—')}</dd><dt>Conflits</dt><dd>${conf.length ? conf.map(x => `<div class="it-ko">${esc(x.t)}</div>`).join('') : 'Aucun'}</dd><dt>Approbateurs</dt><dd>${c.approvals.map(a => esc(Q.name(L, a.who))).join(', ')}</dd></dl></article>`; };
  return `<div class="it-pg">${head('Atelier CAB', 'Comité consultatif des changements : il conseille l\'autorité de changement (ici Karim Haddad, DSI) sur les changements normaux.', ag.length ? btn('Tenir la réunion du CAB', 'cabmeet', { pri: 1, i: 'users' }) : '')}
    ${ag.length ? `<h2 class="it-h2">Ordre du jour (${ag.length})</h2><div class="it-cabg">${ag.map(card).join('')}</div>` : `<p class="it-empty">Aucun changement en attente d'autorisation. Un changement normal y arrive avec « Demander l'approbation ».</p>`}
    <h2 class="it-h2">Décisions récentes</h2>${done.length ? `<ul class="it-act">${done.map(c => `<li><small>${c.cabAt != null ? fmtS(c.cabAt) : ''}</small>${link(c.num, 'chg/' + c.id)} · ${esc(c.short)} : <b>${c.state === 'Nouveau' ? 'refusé' : 'autorisé'}</b></li>`).join('')}</ul>` : '<p class="it-mut">—</p>'}</div>`;
};

// ---------------------------------------------------------------- CMDB
const CLS_C = { 'Service métier': 'svc', 'Application': 'app', 'Serveur virtuel': 'srv', 'Cluster Hyper-V': 'srv', 'Hôte Hyper-V': 'srv', 'Pare-feu': 'net', 'Cluster de pare-feu': 'net', 'Commutateur cœur': 'net', 'Commutateur d\'accès': 'net', 'Contrôleur Wi-Fi': 'net', 'Groupe de points d\'accès': 'net', 'Cluster de liens': 'net', 'Lien opérateur': 'net', 'Service cloud': 'cloud', 'Service externe': 'cloud', 'Imprimante': 'app' };
PAGES.cmdb = (V, p) => {
  const L = V.L; const svcOnly = p[1] === 'svc'; const k = 'cmdb' + (svcOnly ? 'svc' : ''); const q = V.ui.q; const t = norm(q[k + '.t'] || ''); const cls = q[k + '.cls'] || '';
  let rows = L.cis.filter(c => !svcOnly || c.svc); if (t) rows = rows.filter(c => norm(c.id + ' ' + c.name + ' ' + c.cls + ' ' + c.loc).includes(t)); if (cls) rows = rows.filter(c => c.cls === cls);
  const classes = [...new Set(L.cis.map(c => c.cls))].sort();
  return `<div class="it-pg">${head(svcOnly ? 'Services métier' : 'Éléments de configuration', `${rows.length} élément${rows.length > 1 ? 's' : ''} · NetBox est la source de vérité de l'infrastructure, la CMDB y ajoute les services et leurs dépendances`, `<button type="button" class="it-btn" data-go="netbox">${ic('hex')}<span>Rapprochement NetBox</span></button>`)}
    ${filterBar(V, k, svcOnly ? '' : `<select data-q="${k}.cls" aria-label="Classe">${opts(classes, cls, 'Classe : toutes')}</select>`)}
    <div class="it-tw"><table class="it-t"><thead><tr><th>Nom</th><th>Classe</th><th>Statut opérationnel</th><th>Criticité</th><th>Groupe de support</th><th>Source de découverte</th><th>Emplacement</th></tr></thead><tbody>${rows.map(c => `<tr data-go="ci/${c.id}" class="${c.status === 'Retiré' ? 'dim' : ''}"><td>${link(`<span class="it-cls ${CLS_C[c.cls] || ''}"></span>${esc(c.name)}`, 'ci/' + c.id)}</td><td>${esc(c.cls)}</td><td>${st(c.status === 'Opérationnel' ? 'En cours' : 'Clos').replace(/En cours|Clos/, esc(c.status))}</td><td>${c.crit}</td><td>${esc(Q.gname(L, c.group))}</td><td>${c.src === 'NetBox' ? `<span class="it-chip">${ic('hex')}NetBox</span>` : esc(c.src)}</td><td>${esc(c.loc)}</td></tr>`).join('')}</tbody></table></div></div>`;
};
PAGES.ci = (V, p) => {
  const L = V.L; const c = Q.ci(L, p[1]); if (!c) return `<div class="it-pg">${banner('warn', 'Élément introuvable.')}</div>`;
  const tab = p[2] || 'details'; const out = L.rels.filter(r => r.from === c.id), inn = L.rels.filter(r => r.to === c.id);
  const near = new Set([c.id].concat(X.upstream(L, c.id), X.impact(L, c.id)));
  const rc = L.chgs.filter(x => near.has(x.ci) && (x.start != null && x.start >= L.now - 10 * U.D) ).sort((a, b) => b.start - a.start);
  const ev = L.events.filter(e => e.ci === c.id); const incs = L.incs.filter(i => (i.ci === c.id || i.svc === c.id) && Q.open(i));
  const T = [['details', 'Détails'], ['rel', 'Relations', out.length + inn.length], ['impact', 'Analyse d\'impact'], ['chg', 'Changements récents', rc.length], ['inc', 'Incidents ouverts', incs.length], ['mon', 'Supervision', ev.length]];
  const sst = c.svc ? ((L.svcStatus[c.id] || {}).status || 'Opérationnel') : null;
  let body = '';
  if (tab === 'details') body = `<div class="it-grid">${[['Nom', esc(c.name)], ['Classe', esc(c.cls)], ['Statut opérationnel', esc(c.status)], ['Environnement', esc(c.env)], ['Criticité', c.crit + (c.crit === 1 ? ' (critique)' : '')], ['Groupe de support', esc(Q.gname(L, c.group))], ['Propriétaire', esc(Q.name(L, c.owner))], ['Emplacement', esc(c.loc)], ['Adresse IP', esc(c.ip || '')], ['Modèle', esc(c.model || '')], ['Version logicielle', esc(c.fw || '')], ['Système', esc(c.os || '')], ['Source de découverte', c.src === 'NetBox' ? `${ic('hex')} NetBox (synchronisation quotidienne)` : esc(c.src)], ['Statut publié', sst ? esc(sst) : '']].filter(x => x[1]).map(([a, b]) => fld(a, roF(b))).join('')}${c.desc ? fld('Description', roF(esc(c.desc)), { full: 1 }) : ''}</div>`;
  if (tab === 'rel') { const row = (r, dir) => { const o = Q.ci(L, dir === 'out' ? r.to : r.from) || {}; return `<tr><td>${esc(X.relLabel(r.type, dir))}</td><td>${link(`<span class="it-cls ${CLS_C[o.cls] || ''}"></span>${esc(o.name || '?')}`, 'ci/' + o.id)}${o.status === 'Retiré' ? ' <small class="it-chip">Retiré</small>' : ''}</td><td>${esc(o.cls || '')}</td><td>${btn('Supprimer', 'relrm', { x: r.id, cls: 'sm' })}</td></tr>`; };
    body = `<div class="it-bar2">${btn('Ajouter une relation', 'reladd', { x: c.id, i: 'plus' })}</div><div class="it-tw"><table class="it-t compact"><thead><tr><th>Type de relation</th><th>Élément</th><th>Classe</th><th></th></tr></thead><tbody>${out.map(r => row(r, 'out')).join('')}${inn.map(r => row(r, 'in')).join('')}</tbody></table></div>${!out.length && !inn.length ? '<p class="it-empty">Aucune relation.</p>' : ''}`; }
  if (tab === 'impact') body = impactView(V, c);
  if (tab === 'chg') body = rc.length ? `<p class="it-mut">Changements des 10 derniers jours et à venir sur cet élément et les éléments liés (dépendances et dépendants).</p>${chgTable(V, rc)}` : '<p class="it-empty">Aucun changement récent sur cet élément ou ses voisins.</p>';
  if (tab === 'inc') body = incTable(V, incs);
  if (tab === 'mon') body = ev.length ? evTable(V, ev) : `<p class="it-empty">Aucune alerte Centreon pour cet élément.</p>`;
  return `<div class="it-pg">${head(`<span class="it-cls big ${CLS_C[c.cls] || ''}"></span>${esc(c.name)}`, `${esc(c.cls)} · ${esc(c.loc)}${c.status !== 'Opérationnel' ? ' · <b>' + esc(c.status) + '</b>' : ''}`, '', c.svc ? 'cmdb/svc' : 'cmdb')}<div class="it-tabs" role="tablist">${T.map(([k, t, n]) => `<button type="button" role="tab" class="${k === tab ? 'on' : ''}" aria-selected="${k === tab}" data-go="ci/${c.id}${k === 'details' ? '' : '/' + k}">${t}${n ? ` <small>${n}</small>` : ''}</button>`).join('')}</div><div class="it-tabp">${body}</div></div>`;
};
function impactView(V, c) {
  const L = V.L; const down = X.down(L, [c.id]); down.delete(c.id); const imp = [...down];
  const svcs = imp.filter(x => (Q.ci(L, x) || {}).svc);
  if (!imp.length) { const cl = L.rels.filter(r => r.to === c.id && r.type === X.REL.MEM).map(r => r.from); return `${banner('ok', `<b>Aucun élément ne tombe si ${esc(c.name)} tombe.</b> ${cl.length ? `Il est membre du cluster ${cl.map(x => esc(Q.ciname(L, x))).join(', ')} : la redondance prend le relais (tant que l'autre membre est opérationnel).` : 'Rien ne dépend de lui dans la CMDB.'}`)}`; }
  // niveaux : distance depuis le CI en suivant les dépendants
  const lvl = { [c.id]: 0 }; const qq = [c.id];
  while (qq.length) { const x = qq.shift(); for (const r of L.rels) if (r.to === x && down.has(r.from) && lvl[r.from] == null) { lvl[r.from] = lvl[x] + 1; qq.push(r.from); } }
  const cols = []; for (const [id, n] of Object.entries(lvl)) (cols[n] = cols[n] || []).push(id);
  const CW = 190, RH = 34, W = Math.max(600, cols.length * CW + 20), Hh = Math.max(...cols.map(x => x.length)) * RH + 20;
  const pos = {}; cols.forEach((ids, n) => ids.sort().forEach((id, k) => { pos[id] = [10 + n * CW, 10 + k * RH + (Hh - 20 - ids.length * RH) / 2]; }));
  let lines = ''; for (const r of L.rels) if (pos[r.from] && pos[r.to] && lvl[r.from] === lvl[r.to] + 1) { const [x1, y1] = pos[r.to], [x2, y2] = pos[r.from]; lines += `<path d="M${x1 + 160} ${y1 + 13} C ${x1 + 175} ${y1 + 13}, ${x2 - 15} ${y2 + 13}, ${x2} ${y2 + 13}" class="it-mapl"/>`; }
  const nodes = Object.keys(pos).map(id => { const o = Q.ci(L, id); const [x, y] = pos[id]; return `<g class="it-mapn ${CLS_C[o.cls] || ''} ${id === c.id ? 'root' : ''}" data-go="ci/${id}"><rect x="${x}" y="${y}" width="160" height="26" rx="7"/><text x="${x + 10}" y="${y + 17}">${esc(o.name.length > 22 ? o.name.slice(0, 21) + '…' : o.name)}</text><title>${esc(o.name + ' · ' + o.cls)}</title></g>`; }).join('');
  return `<div class="it-impsum"><div><b>${svcs.length}</b><span>service${svcs.length > 1 ? 's' : ''} métier impacté${svcs.length > 1 ? 's' : ''}</span></div><div><b>${imp.length}</b><span>éléments au total</span></div><p>Si <b>${esc(c.name)}</b> tombe : ${svcs.map(s => `<span class="it-chip ko">${esc(Q.ciname(L, s))}</span>`).join(' ')}</p></div>
    <div class="it-mapw"><svg class="it-map" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="Carte d'impact de ${esc(c.name)}">${lines}${nodes}</svg></div><p class="it-mut">Lecture de gauche à droite : l'élément en panne, puis ce qui dépend de lui, jusqu'aux services métier. Un cluster ne tombe que si tous ses membres tombent. L'analyse ne vaut que ce que vaut la CMDB.</p>`;
}
PAGES.netbox = (V) => {
  const L = V.L; const nb = L.nb;
  return `<div class="it-pg">${head(`${ic('hex')} Rapprochement NetBox`, 'NetBox (netbox.aurora-sport.fr) est la source de vérité de l\'infrastructure : équipements, câblage, VLAN, machines virtuelles. La CMDB importe ces données et y ajoute les services.', btn(nb.synced != null ? 'Comparer à nouveau' : 'Comparer avec NetBox', 'nbsync', { pri: 1, i: 'hex' }))}
    ${nb.synced == null ? '<p class="it-empty">Lance la comparaison pour voir les écarts entre la CMDB et NetBox.</p>' : !nb.diffs.length ? banner('ok', `Aucun écart : la CMDB est alignée sur NetBox (comparaison du ${fmtS(nb.synced)}).`) : `<p class="it-mut">Comparaison du ${fmtS(nb.synced)} · ${nb.diffs.filter(d => d.state === 'À traiter').length} écart(s) à traiter. Appliquer = aligner la CMDB sur NetBox ; Ignorer = garder la valeur de la CMDB.</p>
    <div class="it-tw"><table class="it-t"><thead><tr><th>Élément</th><th>Écart</th><th>CMDB</th><th>NetBox</th><th>État</th><th></th></tr></thead><tbody>${nb.diffs.map(d => `<tr><td><b>${esc(d.ci)}</b></td><td>${esc(d.kind)}${d.field !== '—' ? ' · ' + esc(d.field) : ''}</td><td>${esc(d.cmdb)}</td><td>${esc(d.netbox)}</td><td><span class="it-chip ${d.state === 'Appliqué' ? 'ok' : d.state === 'Ignoré' ? '' : 'warn'}">${esc(d.state)}</span></td><td class="it-nw">${d.state === 'À traiter' ? btn('Appliquer', 'nbapply', { x: d.key, cls: 'sm pri' }) + btn('Ignorer', 'nbignore', { x: d.key, cls: 'sm' }) : ''}</td></tr>`).join('')}</tbody></table></div>`}</div>`;
};

// ---------------------------------------------------------------- connaissances
PAGES.kb = (V, p) => {
  const L = V.L;
  if (p[1] && p[1] !== 'drafts') { const k = Q.kb(L, p[1]); if (!k) return ''; const key = 'kb:' + k.id;
    return `<div class="it-pg it-form" data-rec="${key}">${head(`${esc(k.title)}`, `<span class="it-mono">${k.num}</span> · ${esc(k.type)} · ${st(k.state === 'Publié' ? 'Résolu' : 'Nouveau').replace(/Résolu|Nouveau/, esc(k.state))} · ${esc(Q.gname(L, k.group))} · ${k.views} consultation(s)`, k.state !== 'Publié' ? `${dirtyBadge(V, key)}${btn('Enregistrer', 'kbsave', { x: k.id, i: 'save' })}${btn('Publier', 'kbpub', { x: k.id, pri: 1, i: 'ok' })}` : '', 'kb')}
      ${k.state !== 'Publié' ? `${banner('info', 'Brouillon : relis, complète, puis publie. Un article utile est court, trouvable (bons mots-clés) et dit quoi faire.')}${fld('Contenu (HTML simple)', ta('body', V.val(key, k, 'body'), { rows: 8, label: 'Contenu' }), { full: 1 })}` : ''}<article class="it-kba">${k.body}</article>${k.src ? `<p class="it-mut">Source : ${link(k.src, 'prb/' + k.src)}</p>` : ''}</div>`; }
  const drafts = p[1] === 'drafts'; const q = norm(V.ui.q['kb.t'] || ''); const rows = L.kbs.filter(k => (drafts ? k.state !== 'Publié' : k.state === 'Publié') && (!q || norm(k.num + ' ' + k.title + ' ' + k.body).includes(q)));
  return `<div class="it-pg">${head(drafts ? 'Brouillons' : 'Base de connaissances', 'Solutions, procédures et erreurs connues. Chercher avant de résoudre, écrire après avoir résolu.')}${filterBar(V, 'kb')}<ul class="it-kbl big">${rows.map(k => `<li>${ic('book')}<div><b>${link(k.num + ' · ' + esc(k.title), 'kb/' + k.id)}</b><small>${esc(k.type)} · ${esc(String(k.body).replace(/<[^>]+>/g, ' ').slice(0, 150))}…</small></div></li>`).join('') || '<li class="it-mut">Aucun article.</li>'}</ul></div>`;
};

// ---------------------------------------------------------------- supervision
const EVC = { OK: 'ok', UP: 'ok', WARNING: 'warn', CRITICAL: 'ko', DOWN: 'ko', UNREACHABLE: 'unr', UNKNOWN: 'unr' };
function evTable(V, rows) {
  const L = V.L; return `<div class="it-tw"><table class="it-t"><thead><tr><th>Date</th><th>Hôte</th><th>Service</th><th>État</th><th>Sortie</th><th>Incident</th><th></th></tr></thead><tbody>${rows.map(e => `<tr class="${e.ack ? 'dim2' : ''}"><td class="it-nw">${fmtS(e.t)}</td><td><b>${esc(e.host)}</b></td><td>${esc(e.service)}</td><td><span class="it-ev ${EVC[e.state]}">${esc(e.state)}</span></td><td class="it-mono sm">${esc(e.output)}</td><td>${e.inc ? link(e.inc, 'inc/' + e.inc) + (e.auto ? ' <small class="it-mut">(auto)</small>' : '') : ''}</td><td class="it-nw">${!e.inc && e.state !== 'OK' ? btn('Créer un incident', 'evinc', { x: e.id, cls: 'sm' }) + btn('Corréler', 'evlink', { x: e.id, cls: 'sm' }) : ''}${!e.ack && e.state !== 'OK' ? btn('Acquitter', 'evack', { x: e.id, cls: 'sm' }) : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
PAGES.events = (V) => { const L = V.L; const all = V.ui.q['ev.all'] === '1'; const rows = L.events.filter(e => all || (!e.ack && e.state !== 'OK') || e.t >= L.now - 120);
  return `<div class="it-pg">${head(`${ic('pulse')} Supervision (Centreon)`, 'Les alertes de Centreon arrivent ici. Un événement n\'est pas un incident : on corrèle, on ouvre un ticket quand il y a (ou va y avoir) un impact. UNREACHABLE = hôte situé derrière un parent DOWN.', `<label class="it-tog"><input type="checkbox" data-a="evall" ${all ? 'checked' : ''}> Afficher tout l'historique</label>`)}${L.flags.autoTicket ? banner('warn', 'Règle active : <b>un incident par alerte</b>. Pratique… jusqu\'à la première tempête d\'alertes.') : ''}${rows.length ? evTable(V, rows) : '<p class="it-empty">Aucune alerte récente.</p>'}</div>`; };

// ---------------------------------------------------------------- page de statut
PAGES.status = (V) => {
  const L = V.L; const svcs = L.cis.filter(c => c.svc);
  return `<div class="it-pg">${head(`${ic('status')} Page de statut des services`, 'Ce que voient les collaborateurs sur l\'intranet. Mets-la à jour dès qu\'un service est dégradé : chaque minute d\'information évite des appels.')}<div class="it-tw"><table class="it-t"><thead><tr><th>Service</th><th>Statut publié</th><th>Nouveau statut</th><th>Message aux utilisateurs</th><th></th></tr></thead><tbody>${svcs.map(c => { const s = L.svcStatus[c.id] || { status: 'Opérationnel', msg: '' }; const k = 'ss.' + c.id; return `<tr><td><b>${esc(c.name)}</b></td><td><span class="it-dot ${s.status === 'Opérationnel' ? 'ok' : s.status === 'Dégradé' ? 'warn' : 'ko'}"></span> ${esc(s.status)}${s.t != null ? `<br><small class="it-mut">${fmtS(s.t)}</small>` : ''}</td><td><select data-q="${k}.s" aria-label="Nouveau statut de ${esc(c.name)}">${opts(X.SVC_STATUS, V.ui.q[k + '.s'] || s.status)}</select></td><td><input type="text" data-q="${k}.m" value="${esc(V.ui.q[k + '.m'] != null ? V.ui.q[k + '.m'] : s.msg)}" aria-label="Message pour ${esc(c.name)}"></td><td>${btn('Publier', 'svcpub', { x: c.id, cls: 'sm pri' })}</td></tr>`; }).join('')}</tbody></table></div>
    <h2 class="it-h2">Aperçu côté utilisateurs</h2><div class="it-stp">${svcs.filter(c => c.crit <= 2).map(c => { const s = (L.svcStatus[c.id] || {}).status || 'Opérationnel'; return `<div class="${s === 'Opérationnel' ? 'ok' : s === 'Dégradé' ? 'warn' : 'ko'}"><span class="it-dot"></span><b>${esc(c.name)}</b><small>${esc(s)}${(L.svcStatus[c.id] || {}).msg ? ' · ' + esc(L.svcStatus[c.id].msg) : ''}</small></div>`; }).join('')}</div></div>`;
};

// ---------------------------------------------------------------- tableaux de bord
const pct = v => v == null ? '—' : v + ' %';
function msgOpts(L) {
  const m = X.metrics(L, { exclude: true }); const ps = [1, 2, 3, 4, 5].filter(p => m.by[p].slaPct != null); const w = ps.reduce((a, b) => (m.by[b].slaPct < m.by[a].slaPct ? b : a), ps[0]);
  const best = Object.entries(m.techs).sort((a, b) => b[1] - a[1])[0] || ['lm', 0];
  return [
    ['green', `Tout est au vert : ${m.slaAll} % des SLA respectés et ${m.count} incidents traités en novembre. Rien à signaler.`],
    ['truth', `SLA global ${m.slaAll} %, mais la priorité ${w} n'est tenue qu'à ${m.by[w].slaPct} % et la satisfaction plafonne à ${m.csat}/5. ${m.dhcp} incidents de réseau au bâtiment Administration ont la même cause : un problème est ouvert, sa correction passe en changement. Backlog : ${m.backlog} incidents.`],
    ['mean', `Le délai moyen de résolution atteint ${dur(X.metrics(L, {}).mean)} : le Service Desk est trop lent, il faut renforcer l'équipe.`],
    ['rank', `${Q.name(L, best[0])} a clos le plus de tickets (${best[1]}) : les autres techniciens doivent s'aligner sur son rythme.`],
  ];
}
function hbars(rows, max, fmtv, cls) { return `<div class="it-hb">${rows.map(([l, v, k]) => `<div class="it-hbr" title="${esc(l)} : ${esc(fmtv(v))}"><span>${esc(l)}</span><i><i class="${k || cls || ''}" style="width:${v == null ? 0 : Math.max(1.5, v / max * 100)}%"></i></i><b>${esc(fmtv(v))}</b></div>`).join('')}</div>`; }
PAGES.dash = (V) => {
  const L = V.L; const ex = V.ui.q['dash.ex'] === '1'; const m = X.metrics(L, { exclude: ex });
  const pr = [1, 2, 3, 4, 5];
  return `<div class="it-pg">${head(`${ic('chart')} Indicateurs · novembre 2026`, `Incidents ouverts du 1er au 30 novembre · ${m.all} tickets bruts dont ${m.nNoise} annulés ou doublons`, `<label class="it-tog"><input type="checkbox" data-a="dashex" ${ex ? 'checked' : ''}> Exclure les annulés et doublons</label><button type="button" class="it-btn pri" data-go="report">${ic('chart')}<span>Rapport mensuel</span></button>`)}
    <div class="it-kpis">${[['Incidents', m.count, ''], ['SLA de résolution', pct(m.slaAll), m.slaAll >= 90 ? 'ok' : 'warn'], ['Délai médian', dur(m.median), ''], ['Délai moyen', dur(m.mean), ''], ['Backlog au 30/11', m.backlog, ''], ['Satisfaction', m.csat != null ? m.csat + ' / 5' : '—', m.csat < 4 ? 'warn' : 'ok'], ['Résolus au 1er contact', pct(m.fcr), ''], ['Incidents majeurs', m.majors.length, m.majors.length ? 'warn' : '']].map(([t, v, k]) => `<div class="it-kpi ${k}"><small>${t}</small><b>${v}</b></div>`).join('')}</div>
    <div class="it-cols"><section class="it-card"><h2>Respect des SLA de résolution par priorité</h2>${hbars(pr.map(p => [X.PRIO[p], m.by[p].slaPct, m.by[p].slaPct == null ? '' : m.by[p].slaPct >= 90 ? 'ok' : m.by[p].slaPct >= 85 ? 'warn' : 'ko']), 100, v => v == null ? '—' : v + ' %')}<p class="it-mut">Objectif : 90 % par priorité.</p></section>
    <section class="it-card"><h2>Délai de résolution par priorité</h2><div class="it-tw"><table class="it-t compact"><thead><tr><th>Priorité</th><th>Résolus</th><th>Moyenne</th><th>Médiane</th></tr></thead><tbody>${pr.map(p => `<tr><td>${pill(p)}</td><td>${m.by[p].resolved}</td><td>${m.by[p].resolved ? dur(m.by[p].mean) : '—'}</td><td><b>${m.by[p].resolved ? dur(m.by[p].median) : '—'}</b></td></tr>`).join('')}</tbody></table></div><p class="it-mut">Durées calendaires de l'ouverture à la résolution.</p></section>
    <section class="it-card"><h2>Top 5 des services en incident</h2>${hbars(m.top.map(([s, n]) => [Q.ciname(L, s), n]), Math.max(1, ...m.top.map(x => x[1])), v => String(v), 'one')}</section>
    <section class="it-card"><h2>Incidents par priorité</h2>${hbars(pr.map(p => [X.PRIO[p], m.by[p].n]), Math.max(1, ...pr.map(p => m.by[p].n)), v => String(v), 'one')}</section></div></div>`;
};
PAGES.report = (V) => {
  const L = V.L; const r = L.report; const m = X.metrics(L, { exclude: r.exclude }); const mo = msgOpts(L);
  const W = X.WIDGETS; const val = id => ({ count: `${m.count} incidents`, sla: [1, 2, 3, 4, 5].map(p => `P${p} ${pct(m.by[p].slaPct)}`).join(' · '), ttr: [1, 2, 3, 4, 5].map(p => `P${p} ${m.by[p].resolved ? dur(r.stat === 'median' ? m.by[p].median : m.by[p].mean) : '—'}`).join(' · ') + ` (${r.stat === 'median' ? 'médiane' : 'moyenne'})`, backlog: `${m.backlog} incidents ouverts au 30/11`, top: m.top.map(([s, n]) => `${Q.ciname(L, s)} (${n})`).join(', '), major: `${m.majors.length} incident(s) majeur(s) : ${m.majors.join(', ') || '—'}, revue post-incident faite`, csat: `${m.csat}/5 sur ${m.csatN} réponses`, fcr: pct(m.fcr), rank: Object.entries(m.techs).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => `${Q.name(L, t)} ${n}`).join(' · '), mails: '1 248 e-mails reçus' })[id];
  return `<div class="it-pg">${head(`${ic('chart')} Rapport mensuel · novembre 2026`, `Destiné au comité de direction. État : <b>${esc(r.state)}</b>${r.at != null ? ' le ' + fmtS(r.at) : ''}`, btn('Publier', 'reppub', { pri: 1, i: 'mega' }))}
    <div class="it-rep"><div class="it-repc"><section class="it-card"><h2>Données</h2><label class="it-tog"><input type="checkbox" data-a="repex" ${r.exclude ? 'checked' : ''}> Exclure les tickets annulés et les doublons</label><label class="it-tog">Délai de résolution exprimé en <select data-a="repstat" aria-label="Statistique">${opts([['mean', 'moyenne'], ['median', 'médiane']], r.stat)}</select></label></section>
      <section class="it-card"><h2>Indicateurs <small class="it-mut">(7 au plus)</small></h2><ul class="it-wl">${W.map(w => `<li><label><input type="checkbox" data-a="repw" data-x="${w.id}" ${r.widgets.includes(w.id) ? 'checked' : ''}> ${esc(w.t)}</label></li>`).join('')}</ul></section>
      <section class="it-card"><h2>Message clé</h2><ul class="it-wl msg">${mo.map(([k, t]) => `<li><label><input type="radio" name="repmsg" data-a="repmsg" data-x="${k}" ${r.message === k ? 'checked' : ''}> ${esc(t)}</label></li>`).join('')}</ul></section>
      <section class="it-card"><h2>Destinataires</h2><ul class="it-wl">${['Direction (CODIR)', 'Équipe informatique', 'Tous les collaborateurs'].map(t => `<li><label><input type="checkbox" data-a="repto" data-x="${esc(t)}" ${r.to.includes(t) ? 'checked' : ''}> ${esc(t)}</label></li>`).join('')}</ul></section></div>
    <div class="it-paper" aria-label="Aperçu du rapport"><header>${LOGO}<div><b>Support informatique · novembre 2026</b><small>Aurora · Direction des systèmes d'information</small></div></header>${r.message ? `<blockquote>${esc((mo.find(x => x[0] === r.message) || [])[1] || '')}</blockquote>` : '<p class="it-mut">Choisis le message clé.</p>'}${r.widgets.map(id => { const w = W.find(x => x.id === id); return `<div class="it-pw"><small>${esc(w.t)}</small><b>${esc(val(id))}</b></div>`; }).join('') || '<p class="it-mut">Ajoute des indicateurs.</p>'}<footer>Données : outil Service Desk Aurora${r.exclude ? ', hors tickets annulés et doublons' : ''}.</footer></div></div></div>`;
};

// ---------------------------------------------------------------- SLA
PAGES.sla = (V) => `<div class="it-pg">${head(`${ic('timer')} Niveaux de service`, 'Accord sur les niveaux de service (SLA) du support informatique d\'Aurora, signé avec la direction.')}
  <div class="it-cols"><section class="it-card"><h2>Matrice de priorité</h2><table class="it-mx"><thead><tr><th>Impact \\ Urgence</th>${[1, 2, 3].map(u => `<th>${X.URGENCY[u]}</th>`).join('')}</tr></thead><tbody>${[1, 2, 3].map(i => `<tr><th>${X.IMPACT[i]}</th>${[1, 2, 3].map(u => `<td>${pill(X.prio(i, u))}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="it-mut">Critères détaillés : ${link('KB0010001 · Guide de priorisation', 'kb/KB0010001')}.</p></section>
  <section class="it-card"><h2>Définitions SLA</h2><div class="it-tw"><table class="it-t compact"><thead><tr><th>Priorité</th><th>Prise en charge</th><th>Résolution</th><th>Calendrier</th></tr></thead><tbody>${[1, 2, 3, 4, 5].map(p => { const d = X.SLA_DEFS[p]; return `<tr><td>${pill(p)}</td><td>${dur(d.resp)}</td><td>${dur(d.res)}${d.cal === 'bh' ? ` <small class="it-mut">(${d.res / 600} j ouvrés)</small>` : ''}</td><td>${esc(X.CAL[d.cal])}</td></tr>`; }).join('')}</tbody></table></div><p class="it-mut">La résolution est suspendue quand le ticket est En attente. Un OLA interne lie le Service Desk aux équipes N2 ; un contrat de sous-traitance (UC) lie Aurora à Ondalis (rétablissement 2 h, 24 × 7).</p></section></div></div>`;

// ===================================================================== modales
const MODALS = {
  resolve: (V, m) => ({ title: 'Résoudre l\'incident ' + m.arg, body: `<div class="it-grid">${fld('Code de résolution', `<select data-m="code" aria-label="Code de résolution">${opts(X.CODES, m.d.code, '-- Choisir --')}</select>`, { full: 1, req: 1 })}${fld('Notes de résolution', `<textarea data-m="notes" rows="4" aria-label="Notes de résolution" placeholder="Cause, ce qui a été fait, comment l'utilisateur l'a confirmé.">${esc(m.d.notes || '')}</textarea>`, { full: 1, req: 1 })}</div>${Q.children(V.L, m.arg).filter(Q.open).length ? banner('info', `${Q.children(V.L, m.arg).filter(Q.open).length} incident(s) enfant(s) seront résolus avec lui.`) : ''}`, ok: 'Résoudre', run: () => V.act('inc.update', { id: m.arg, patch: Object.assign({}, V.ui.dr['inc:' + m.arg] || {}, { state: 'Résolu', resCode: m.d.code, resNotes: m.d.notes }) }, `${m.arg} résolu.`) }),
  kids: (V, m) => { const L = V.L; const q = norm(m.d.q || ''); const rows = L.incs.filter(i => Q.open(i) && i.id !== m.arg && !i.parent && !Q.children(L, i.id).length && (!q || norm(i.num + ' ' + i.short + ' ' + Q.name(L, i.caller)).includes(q))).slice(0, 30);
    return { title: 'Ajouter des incidents enfants à ' + m.arg, wide: 1, body: `<div class="it-fs">${ic('search')}<input type="search" data-m="q" data-rr value="${esc(m.d.q || '')}" placeholder="Filtrer" aria-label="Filtrer"></div>${incTable(V, rows, { sel: 'ids', compact: 1 })}`, ok: 'Ajouter', run: () => { for (const id of m.d.ids || []) { if (V.act('inc.update', { id, patch: { parent: m.arg } }) === undefined) return; } V.toast(`${(m.d.ids || []).length} incident(s) rattaché(s).`, 'ok'); } }; },
  prbinc: (V, m) => { const L = V.L; const q = norm(m.d.q || ''); const rows = L.incs.filter(i => i.problem !== m.arg && (!q || norm(i.num + ' ' + i.short + ' ' + i.sub + ' ' + Q.ciname(L, i.ci)).includes(q))).sort((a, b) => b.opened - a.opened).slice(0, 40);
    return { title: 'Lier des incidents à ' + m.arg, wide: 1, body: `<div class="it-fs">${ic('search')}<input type="search" data-m="q" data-rr value="${esc(m.d.q || '')}" placeholder="Rechercher (numéro, texte, sous-catégorie…)" aria-label="Rechercher"></div><p class="it-mut">${rows.length} résultat(s) affichés.</p>${incTable(V, rows, { sel: 'ids', compact: 1 })}`, ok: 'Lier', run: () => { let n = 0; for (const id of m.d.ids || []) { if (V.act('prb.link', { id: m.arg, inc: id }) !== undefined) n++; } V.toast(`${n} incident(s) lié(s).`, 'ok'); } }; },
  req: (V, m) => ({ title: 'Convertir en demande de service', body: `<p>Le besoin sera enregistré comme <b>demande</b> dans le catalogue, l'incident sera fermé et l'appelant prévenu.</p>${fld('Article du catalogue', `<select data-m="item" aria-label="Article">${opts(X.CATALOG.map(c => [c.id, c.name]), m.d.item, '-- Choisir --')}</select>`, { full: 1, req: 1 })}`, ok: 'Créer la demande', run: () => { const r = V.act('inc.toRequest', { id: m.arg, item: m.d.item }); if (r) V.toast(`Demande ${r.num} créée.`, 'ok'); } }),
  major: (V, m) => ({ title: 'Proposer comme incident majeur', body: `<p>Un incident majeur a un impact fort sur l'activité : il demande une réponse distincte, coordonnée et communiquée (gestionnaire dédié, pont de crise, communications régulières).</p>${fld('Justification', `<textarea data-m="why" rows="3" aria-label="Justification">${esc(m.d.why || '')}</textarea>`, { full: 1 })}`, ok: 'Proposer', run: () => { V.act('inc.major.propose', { id: m.arg, why: m.d.why }, 'Proposé comme incident majeur.'); V.ui.q['tab.inc:' + m.arg] = 'major'; } }),
  cancel: (V, m) => ({ title: 'Annuler l\'incident ' + m.arg, body: `${fld('Raison', `<textarea data-m="why" rows="2" aria-label="Raison">${esc(m.d.why || '')}</textarea>`, { full: 1 })}<p class="it-mut">Pour un doublon, préfère rattacher au parent ou résoudre avec le code « Doublon ».</p>`, ok: 'Annuler l\'incident', run: () => V.act('inc.cancel', { id: m.arg, why: m.d.why }, 'Incident annulé.') }),
  reopen: (V, m) => ({ title: 'Rouvrir ' + m.arg, body: fld('Pourquoi ?', `<textarea data-m="why" rows="2" aria-label="Raison">${esc(m.d.why || '')}</textarea>`, { full: 1 }), ok: 'Rouvrir', run: () => V.act('inc.reopen', { id: m.arg, why: m.d.why || 'Rouvert à la demande de l\'appelant.' }, 'Incident rouvert.') }),
  chgclose: (V, m) => ({ title: 'Clore ' + m.arg, body: `<div class="it-grid">${fld('Code de clôture', `<select data-m="code" aria-label="Code de clôture">${opts(X.CHG_CODES, m.d.code, '-- Choisir --')}</select>`, { full: 1, req: 1 })}${fld('Notes de clôture', `<textarea data-m="notes" rows="3" aria-label="Notes de clôture">${esc(m.d.notes || '')}</textarea>`, { full: 1, req: 1 })}</div>`, ok: 'Clore', run: () => V.act('chg.close', { id: m.arg, code: m.d.code, notes: m.d.notes }, 'Changement clos.') }),
  rel: (V, m) => { const L = V.L; return { title: 'Ajouter une relation à ' + Q.ciname(L, m.arg), body: `<div class="it-grid">${fld('Sens', `<select data-m="dir" data-rr aria-label="Sens">${opts([['out', Q.ciname(L, m.arg) + ' → (cet élément est le parent)'], ['in', '(l\'autre élément est le parent) → ' + Q.ciname(L, m.arg)]], m.d.dir || 'out')}</select>`, { full: 1 })}${fld('Type', `<select data-m="type" aria-label="Type">${opts(X.REL_TYPES.map(t => [t, t.split('::').join(' / ')]), m.d.type || X.REL.DEP)}</select>`, { full: 1 })}${fld('Autre élément', `<select data-m="other" aria-label="Autre élément">${opts(CI_OPTS(L).filter(o => o[0] !== m.arg), m.d.other, '-- Choisir --')}</select>`, { full: 1, req: 1 })}</div><p class="it-mut">Exemple : Billetterie <b>Dépend de</b> SW-ACC-PARVIS (le parent dépend de l'enfant).</p>`, ok: 'Ajouter', run: () => { const out = (m.d.dir || 'out') === 'out'; V.act('rel.add', { from: out ? m.arg : m.d.other, to: out ? m.d.other : m.arg, type: m.d.type || X.REL.DEP }, 'Relation ajoutée.'); } }; },
  evlink: (V, m) => { const L = V.L; return { title: 'Corréler l\'alerte à un incident', body: fld('Incident ouvert', `<select data-m="inc" aria-label="Incident">${opts(L.incs.filter(Q.open).map(i => [i.id, i.num + ' · ' + i.short]), m.d.inc, '-- Choisir --')}</select>`, { full: 1 }), ok: 'Corréler', run: () => V.act('evt.link', { id: m.arg, inc: m.d.inc }, 'Alerte corrélée.') }; },
};
X.modalHTML = function (V) { const m = V.ui.modal; const f = MODALS[m.kind]; if (!f) return ''; const d = f(V, m); return `<div class="it-mscrim" data-a="mclose"></div><div class="it-modal ${d.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(d.title)}"><header><h2>${d.title}</h2><button type="button" class="it-ib" data-a="mclose" aria-label="Fermer">${ic('x')}</button></header><div class="it-mb">${d.body}</div><footer>${btn('Annuler', 'mclose')}${btn(d.ok, 'mok', { pri: 1 })}</footer></div>`; };

// ===================================================================== actions de l'interface
const ACT = {
  navsec: (V, x) => { V.ui.open[x] = !V.ui.open[x]; V.paint(); },
  burger: (V) => { const narrow = V.root.classList.contains('narrow'); V.ui.nav = !(V.ui.nav == null ? !narrow : V.ui.nav); V.paint(); },
  clockmenu: (V) => { V.ui.menu = V.ui.menu === 'clock' ? null : 'clock'; V.paint(); },
  clock: (V, x) => { V.ui.menu = null; const before = V.L.incs.length; V.act('clock.advance', { min: +x }); const n = V.L.incs.length - before; V.toast(`Il est ${fmtH(V.L.now)}.${n ? ` ${n} nouveau(x) ticket(s).` : ''}`, 'info'); },
  more: (V, x) => { V.ui.menu = V.ui.menu === x ? null : x; V.paint(); },
  gsclose: (V) => { V.ui.gq = ''; },
  tab: (V, x) => { const [k, t] = x.split('|'); V.ui.q['tab.' + k] = t; V.paint(); V.ctx.changed && V.ctx.changed(); },
  'more-rows': (V, x) => { V.ui.lim[x] = (V.ui.lim[x] || 40) + 40; V.paint(); },
  week: (V, x) => { const L = V.L; const w0 = V.ui.week != null ? V.ui.week : U.dayStart(L.now) - ((U.dow(L.now) + 6) % 7) * U.D; V.ui.week = x === '0' ? null : w0 + (+x) * 7 * U.D; V.paint(); },
  mclose: (V) => { V.ui.modal = null; V.paint(); },
  mok: (V) => { const m = V.ui.modal; const f = MODALS[m.kind]; const d = f(V, m); V.ui.modal = null; d.run(); V.paint(); },
  // incidents
  incsave: (V, x) => { const k = 'inc:' + x; const d = Object.assign({}, V.ui.dr[k] || {}); if (d.parent !== undefined) d.parent = String(d.parent || '').trim().toUpperCase(); if (d.causedBy !== undefined) d.causedBy = String(d.causedBy || '').trim().toUpperCase(); if (d.group !== undefined && d.assignee === undefined) { const rec = Q.inc(V.L, x); const g = Q.group(V.L, d.group); if (rec && g && g.members.includes(rec.assignee)) d.assignee = rec.assignee; } if (V.act('inc.update', { id: x, patch: d }, `${x} enregistré.`) !== undefined) { delete V.ui.dr[k]; V.paint(); } },
  inctake: (V, x) => { if (V.act('inc.take', { id: x }, 'Pris en charge.') !== undefined) { delete V.ui.dr['inc:' + x]; V.paint(); } },
  incresolve: (V, x) => { V.ui.modal = { kind: 'resolve', arg: x, d: { code: V.val('inc:' + x, Q.inc(V.L, x), 'resCode'), notes: V.val('inc:' + x, Q.inc(V.L, x), 'resNotes') } }; V.paint(); },
  increopen: (V, x) => { V.ui.modal = { kind: 'reopen', arg: x, d: {} }; V.paint(); },
  incmajor: (V, x) => { V.ui.menu = null; V.ui.modal = { kind: 'major', arg: x, d: {} }; V.paint(); },
  incprb: (V, x) => { V.ui.menu = null; const i = Q.inc(V.L, x); const p = V.act('prb.create', { short: i.short, ci: i.ci, svc: i.svc, group: i.group || 'NET', impact: i.impact, urgency: i.urgency, incs: [i.id] }, 'Problème créé.'); if (p) V.go('prb/' + p.id); },
  increq: (V, x) => { V.ui.menu = null; V.ui.modal = { kind: 'req', arg: x, d: {} }; V.paint(); },
  inccancel: (V, x) => { V.ui.menu = null; V.ui.modal = { kind: 'cancel', arg: x, d: {} }; V.paint(); },
  incnew: (V) => { const d = V.ui.dr['inc:new'] || {}; const i = V.act('inc.create', Object.assign({ impact: 3, urgency: 3, channel: 'Téléphone' }, d), 'Incident créé.'); if (i) { delete V.ui.dr['inc:new']; V.go('inc/' + i.id); } },
  notekind: (V, x) => { const [id, k] = x.split('|'); V.ui.q['nk.' + id] = k; V.paint(); },
  notepost: (V, x) => { const t = V.ui.q['note.' + x]; if (V.act('inc.note', { id: x, kind: V.ui.q['nk.' + x] || 'work', text: t }, V.ui.q['nk.' + x] === 'comment' ? 'Commentaire envoyé à l\'appelant.' : 'Note de travail ajoutée.') !== undefined) { V.ui.q['note.' + x] = ''; V.paint(); } },
  kidsadd: (V, x) => { V.ui.modal = { kind: 'kids', arg: x, d: { ids: [] } }; V.paint(); },
  kidrm: (V, x) => V.act('inc.update', { id: x, patch: { parent: '' } }, 'Détaché.'),
  kbattach: (V, x) => { const [i, k] = x.split('|'); V.act('inc.kb', { id: i, kb: k }, 'Article joint.'); },
  majaccept: (V, x) => V.act('inc.major.accept', { id: x }, 'Incident majeur accepté : priorité 1.'),
  majreject: (V, x) => V.act('inc.major.reject', { id: x }, 'Proposition refusée.'),
  bridge: (V, x) => { const gs = V.L.groups.filter(g => V.ui.q['br.' + x + '.' + g.id] === 'on').map(g => g.id); V.act('inc.bridge', { id: x, groups: gs }, 'Pont de crise mis à jour.'); },
  commtpl: (V, x) => { const L = V.L; const i = Q.inc(L, x); const k = 'mc.' + x; const kind = V.ui.q[k + '.kind'] || (i.comms.length ? (Q.open(i) ? 'Mise à jour' : 'Résolution') : 'Initiale'); const svc = Q.ciname(L, i.svc || i.ci);
    V.ui.q[k + '.text'] = kind === 'Initiale' ? `[Incident majeur ${i.num}] ${svc} : interruption depuis ${fmtH(i.opened)}. Impact : ${i.short}. Les équipes sont mobilisées. Contournement : … Prochain point à ${fmtH(L.now + 30)}.` : kind === 'Mise à jour' ? `[Incident majeur ${i.num}] Point de ${fmtH(L.now)} : … Prochain point à ${fmtH(L.now + 30)}.` : `[Incident majeur ${i.num}] ${svc} rétabli à ${fmtH(L.now)}. Cause : … Une revue post-incident suivra.`; V.paint(); },
  comm: (V, x) => { const k = 'mc.' + x; const q = V.ui.q; const i = Q.inc(V.L, x); const aud = AUD.filter(a => q[k + '.aud.' + a] === 'on' || (q[k + '.aud.' + a] == null && a !== 'Prestataires')); const kind = q[k + '.kind'] || (i.comms.length ? (Q.open(i) ? 'Mise à jour' : 'Résolution') : 'Initiale');
    if (V.act('inc.comm', { id: x, aud, kind, text: q[k + '.text'], next: q[k + '.next'] != null ? q[k + '.next'] : (kind === 'Résolution' ? '' : '30') }, 'Communication envoyée.') !== undefined) { q[k + '.text'] = ''; delete q[k + '.kind']; V.paint(); } },
  pirsave: (V, x) => { const k = 'pir.' + x; const q = V.ui.q; const p = Q.inc(V.L, x).pir || {}; V.act('inc.pir', { id: x, patch: { timeline: q[k + '.timeline'] != null ? q[k + '.timeline'] : p.timeline, cause: q[k + '.cause'] != null ? q[k + '.cause'] : p.cause, actions: [0, 1, 2].map(n => q[k + '.a' + n] != null ? q[k + '.a' + n] : (p.actions || [])[n] || '') } }, 'Brouillon enregistré.'); },
  pirdone: (V, x) => { const k = 'pir.' + x; const q = V.ui.q; const i = Q.inc(V.L, x); const p = i.pir || {}; const tl = root => q[k + '.timeline'] != null ? q[k + '.timeline'] : p.timeline || V.root.querySelector(`[data-q="${k}.timeline"]`).value;
    V.act('inc.pir', { id: x, patch: { timeline: tl(), cause: q[k + '.cause'] != null ? q[k + '.cause'] : p.cause, actions: [0, 1, 2].map(n => q[k + '.a' + n] != null ? q[k + '.a' + n] : (p.actions || [])[n] || '').filter(Boolean), done: true } }, 'Revue post-incident terminée.'); },
  // demandes
  order: (V, x) => { const it = X.CATALOG.find(c => c.id === x); const k = 'cat.' + x; const vars = {}; it.vars.forEach((n, j) => { vars[n] = V.ui.q[k + '.v' + j] || ''; }); const r = V.act('ritm.create', { item: x, for: V.ui.q[k + '.for'] || V.L.me, vars }, 'Demande créée.'); if (r) V.go('ritm/' + r.id); },
  // problèmes
  prbnew: (V) => { const d = V.ui.dr['prb:new'] || {}; const p = V.act('prb.create', Object.assign({ group: 'NET' }, d), 'Problème créé.'); if (p) { delete V.ui.dr['prb:new']; V.go('prb/' + p.id); } },
  prbsave: (V, x) => { const k = 'prb:' + x; const d = Object.assign({}, V.ui.dr[k] || {}); const p = Q.prb(V.L, x); const w = (p.whys || []).slice(); let hw = false; for (const key of Object.keys(d)) if (key.startsWith('whys.')) { w[+key.split('.')[1]] = d[key]; delete d[key]; hw = true; } if (hw) d.whys = w; if (V.act('prb.update', { id: x, patch: d }, `${x} enregistré.`) !== undefined) { delete V.ui.dr[k]; V.paint(); } },
  prbke: (V, x) => { ACT.prbsave(V, x); if (V.act('prb.knownError', { id: x }, 'Publié comme erreur connue.') !== undefined) V.paint(); },
  prbkb: (V, x) => { const k = V.act('prb.kb', { id: x }, 'Article d\'erreur connue créé (brouillon).'); if (k) V.go('kb/' + k.id); },
  prbchg: (V, x) => { const c = V.act('prb.change', { id: x }, 'Changement créé.'); if (c) V.go('chg/' + c.id); },
  prbadd: (V, x) => { V.ui.modal = { kind: 'prbinc', arg: x, d: { ids: [], q: '' } }; V.paint(); },
  prbrm: (V, x) => { const [p, i] = x.split('|'); V.act('prb.unlink', { id: p, inc: i }, 'Détaché.'); },
  // connaissances
  kbsave: (V, x) => { const k = 'kb:' + x; if (V.act('kb.update', { id: x, patch: V.ui.dr[k] || {} }, 'Enregistré.') !== undefined) { delete V.ui.dr[k]; V.paint(); } },
  kbpub: (V, x) => { const k = 'kb:' + x; if (V.dirty(k)) V.act('kb.update', { id: x, patch: V.ui.dr[k] }); delete V.ui.dr[k]; V.act('kb.publish', { id: x }, 'Article publié.'); },
  // changements
  chgnew: (V, x) => { const [type, tpl] = x.split('|'); const key = 'chg:new.' + type + (tpl ? '.' + tpl : ''); const d = Object.assign({}, V.ui.dr[key] || {}); const t = X.TEMPLATES.find(z => z.id === tpl);
    if (t && d.start == null) { V.toast('Renseigne le début prévu.', 'err'); return; }
    const c = V.act('chg.create', Object.assign({ type, tpl, group: 'NET', assignee: 'ql' }, t ? { short: t.name, ci: t.ci, group: t.grp } : {}, d), type === 'standard' ? 'Changement standard créé et planifié.' : 'Changement créé.'); if (c) { delete V.ui.dr[key]; V.go('chg/' + c.id); } },
  chgsave: (V, x) => { const k = 'chg:' + x; if (V.act('chg.update', { id: x, patch: V.ui.dr[k] || {} }, `${x} enregistré.`) !== undefined) { delete V.ui.dr[k]; V.paint(); } },
  chgsubmit: (V, x) => { const k = 'chg:' + x; if (V.dirty(k)) { if (V.act('chg.update', { id: x, patch: V.ui.dr[k] }) === undefined) return; delete V.ui.dr[k]; } V.act('chg.submit', { id: x }, 'Approbation demandée : le changement est à l\'ordre du jour du CAB.'); },
  chgwithdraw: (V, x) => V.act('chg.withdraw', { id: x }, 'Revenu à l\'état Nouveau.'),
  chgimpl: (V, x) => V.act('chg.implement', { id: x }, 'Mise en œuvre commencée.'),
  chgreview: (V, x) => V.act('chg.review', { id: x }, 'Mise en œuvre terminée : passe en revue.'),
  chgbackout: (V, x) => V.act('chg.backout', { id: x }, 'Retour arrière exécuté.'),
  chgclose: (V, x) => { V.ui.modal = { kind: 'chgclose', arg: x, d: {} }; V.paint(); },
  chgcancel: (V, x) => V.act('chg.cancel', { id: x }, 'Changement annulé.'),
  chgimpacted: (V, x) => { const k = 'chg:' + x; if (V.dirty(k)) { if (V.act('chg.update', { id: x, patch: V.ui.dr[k] }) === undefined) return; delete V.ui.dr[k]; } const r = V.act('chg.impacted', { id: x }); if (r) V.toast(`${r.length} service(s) impacté(s).`, 'ok'); },
  chgnote: (V, x) => { if (V.act('chg.note', { id: x, text: V.ui.q['cnote.' + x] }, 'Note ajoutée.') !== undefined) { V.ui.q['cnote.' + x] = ''; V.paint(); } },
  riskans: (V, x) => { const [id, k, val] = x.split('|'); const c = Q.chg(V.L, id); const a = V.ui.q['risk.' + id] = V.ui.q['risk.' + id] || Object.assign({}, c.riskA || {}); a[k] = +val; },
  riskrun: (V, x) => { const c = Q.chg(V.L, x); V.act('chg.risk', { id: x, answers: V.ui.q['risk.' + x] || c.riskA || {} }, 'Évaluation des risques exécutée.'); },
  cabmeet: (V) => { const r = V.act('cab.meet', {}); if (r) V.toast(r.map(o => `${o.id} : <b>${o.ok ? 'autorisé' : 'refusé'}</b>`).join('<br>'), r.every(o => o.ok) ? 'ok' : 'err'); },
  // CMDB
  reladd: (V, x) => { V.ui.modal = { kind: 'rel', arg: x, d: { dir: 'out', type: X.REL.DEP } }; V.paint(); },
  relrm: (V, x) => V.act('rel.remove', { id: x }, 'Relation supprimée.'),
  nbsync: (V) => V.act('nb.sync', {}, 'Comparaison terminée.'),
  nbapply: (V, x) => V.act('nb.apply', { key: x, decision: 'apply' }, 'Écart appliqué à la CMDB.'),
  nbignore: (V, x) => V.act('nb.apply', { key: x, decision: 'ignore' }, 'Écart ignoré.'),
  // supervision
  evinc: (V, x) => { const i = V.act('evt.incident', { id: x }, 'Incident créé depuis l\'alerte.'); if (i) V.go('inc/' + i.id); },
  evlink: (V, x) => { V.ui.modal = { kind: 'evlink', arg: x, d: {} }; V.paint(); },
  evack: (V, x) => V.act('evt.ack', { id: x }, 'Alerte acquittée.'),
  evall: (V, x, el) => { V.ui.q['ev.all'] = el.checked ? '1' : ''; V.paint(); },
  svcpub: (V, x) => { const k = 'ss.' + x; const s = V.L.svcStatus[x] || { status: 'Opérationnel', msg: '' }; V.act('svc.status', { ci: x, status: V.ui.q[k + '.s'] || s.status, msg: V.ui.q[k + '.m'] != null ? V.ui.q[k + '.m'] : s.msg }, 'Statut publié.'); },
  // tableaux de bord
  dashex: (V, x, el) => { V.ui.q['dash.ex'] = el.checked ? '1' : ''; V.paint(); V.ctx.changed && V.ctx.changed(); },
  repex: (V, x, el) => V.act('report.update', { patch: { exclude: el.checked } }),
  repstat: () => {},
  repw: (V, x, el) => { const w = V.L.report.widgets.slice(); const nw = el.checked ? [...new Set(w.concat(x))] : w.filter(z => z !== x); V.act('report.update', { patch: { widgets: nw } }); },
  repmsg: (V, x) => V.act('report.update', { patch: { message: x } }),
  repto: (V, x, el) => { const t = V.L.report.to.slice(); V.act('report.update', { patch: { to: el.checked ? [...new Set(t.concat(x))] : t.filter(z => z !== x) } }); },
  reppub: (V) => V.act('report.publish', {}, 'Rapport publié.'),
};
// sélecteur de statistique (change) et case « bascule » de la note
const _mount = X.mount;
X.mount = function (el, ctx) {
  const inst = _mount(el, ctx); const V = inst.V;
  V.root.addEventListener('change', e => { const t = e.target; if (t.dataset.a === 'repstat') V.act('report.update', { patch: { stat: t.value } }); if (t.dataset.q && t.dataset.q.startsWith('__sort.')) { V.ui.sort[t.dataset.q.slice(7)] = t.value; V.paint(); } });
  return inst;
};
})(typeof window !== 'undefined' ? window : globalThis);

(function (G) {
'use strict';
/* Consoles web simulées : « Coffre » (coffre-fort PAM d'Aurora, pam.aurora.local) et le portail
   Privileged Identity Management du centre d'administration Microsoft Entra. Elles lisent et modifient
   le même état L que les terminaux, et appellent ctx.changed() après chaque action. */
const P = G.PAM;
const { same, uniq } = P;
const DAY = P.DAY, HOUR = P.HOUR;
const esc = x => String(x == null ? '' : x).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&#39;', '"': '&quot;' }[c]));
const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  safe: 'M4 4h16v16H4zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0M12 9V7M12 17v-2M20 8h2M20 16h2',
  key: 'M15 7a4 4 0 1 1-3.9 5H4v3H2v-5h9.1A4 4 0 0 1 15 7z',
  plat: 'M4 5h16v4H4zM4 11h16v4H4zM4 17h16v2H4z',
  req: 'M8 4h8l4 4v12H4V4h4zM8 12h8M8 16h5',
  ses: 'M3 5h18v12H3zM7 21h10M10 9l3 2-3 2',
  bg: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7zM12 8v5M12 16v.5',
  audit: 'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',
  rep: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM15 15l6 6',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  role: 'M12 3l3 6 6 .9-4.5 4.3 1 6.3L12 17.6 6.5 20.5l1-6.3L3 9.9 9 9z',
  check: 'M5 12l5 5 9-10',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  alert: 'M12 3l10 18H2zM12 10v4M12 17v.5',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .2-1.4-1.4L17 4.8 14 4l-1 2h-2L10 4l-3 .8.4 2-1.4 1.4L4 8 3 11l2 1v0l-2 1 1 3 2-.2 1.4 1.4L7 19.2l3 .8 1-2h2l1 2 3-.8-.4-2 1.4-1.4 2 .2 1-3z',
  plus: 'M12 5v14M5 12h14',
  play: 'M7 5l12 7-12 7z',
  stop: 'M6 6h12v12H6z',
  back: 'M19 12H5M12 19l-7-7 7-7',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  hist: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v4l3 2',
};
const icon = n => `<svg class="pm-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[n] || ICONS.list}"/></svg>`;
const tag = (txt, kind = 'neutral') => `<span class="pm-tag pm-${kind}">${esc(txt)}</span>`;
const kv = rows => `<dl class="pm-kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v == null || v === '' ? '—' : v}</dd></div>`).join('')}</dl>`;
const card = (title, body, extra = '') => `<section class="pm-card"><header><h3>${esc(title)}</h3>${extra}</header><div class="pm-cardbody">${body}</div></section>`;
const metric = (label, value, sub = '', kind = '') => `<div class="pm-metric ${kind ? 'pm-m-' + kind : ''}"><span>${esc(label)}</span><strong>${esc(value)}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
const empty = (t, b = '') => `<div class="pm-empty"><b>${esc(t)}</b>${b ? `<p>${esc(b)}</p>` : ''}</div>`;
const note = (t, kind = 'info') => `<div class="pm-note pm-note-${kind}" role="note">${t}</div>`;

/* =====================================================================
   SOCLE COMMUN : rendu, boutons, formulaires, tableaux, modales
   ===================================================================== */
function shell(el, ctx, cls, render) {
  const root = document.createElement('div');
  root.className = 'pm-root ' + cls;
  el.appendChild(root);
  const ui = { seq: 0, cbs: {}, forms: {}, tables: {}, modal: null, notice: null, focus: null };
  ui.root = root;
  ui.btn = (label, fn, kind = '', o = {}) => {
    const k = ++ui.seq; ui.cbs[k] = fn;
    const cls = String(kind || '').split(' ').filter(Boolean).map(w => ' ' + (w.startsWith('pm-') ? w : 'pm-' + w)).join('');
    return `<button type="button" class="pm-btn${cls}" data-pm="${k}"${o.dis ? ' disabled' : ''}${o.title ? ` title="${esc(o.title)}"` : ''}${o.aria || o.icon && !label ? ` aria-label="${esc(o.aria || o.title || label)}"` : ''}${o.pressed != null ? ` aria-pressed="${o.pressed}"` : ''}>${o.icon ? icon(o.icon) : ''}${label ? `<span>${esc(label)}</span>` : ''}</button>`;
  };
  ui.link = (label, fn, o = {}) => { const k = ++ui.seq; ui.cbs[k] = fn; return `<button type="button" class="pm-link" data-pm="${k}"${o.title ? ` title="${esc(o.title)}"` : ''}>${esc(label)}</button>`; };
  ui.form = (body, submit, fn, o = {}) => {
    const k = ++ui.seq; ui.forms[k] = fn;
    return `<form class="pm-form${o.cls ? ' ' + o.cls : ''}" data-pmf="${k}" aria-label="${esc(o.label || submit)}" novalidate><div class="pm-fields">${body}</div><div class="pm-formbar"><button type="submit" class="pm-btn pm-primary">${esc(submit)}</button>${o.cancel ? ui.btn('Annuler', o.cancel, 'quiet') : ''}<span class="pm-err" role="alert" aria-live="polite"></span></div></form>`;
  };
  ui.field = (label, control, help = '', wide = false) => `<label class="pm-field${wide ? ' pm-wide' : ''}"><span>${esc(label)}</span>${control}${help ? `<small>${esc(help)}</small>` : ''}</label>`;
  ui.input = (name, value = '', o = {}) => `<input name="${name}" value="${esc(value)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.type ? ` type="${o.type}"` : ''}${o.min != null ? ` min="${o.min}"` : ''}${o.max != null ? ` max="${o.max}"` : ''} autocomplete="off">`;
  ui.select = (name, opts, value) => `<select name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  ui.check = (name, value, label, on, o = {}) => `<label class="pm-check"><input type="checkbox" name="${name}" value="${esc(value)}"${on ? ' checked' : ''}${o.dis ? ' disabled' : ''}><span>${esc(label)}</span></label>`;
  ui.radio = (name, value, label, on) => `<label class="pm-check"><input type="radio" name="${name}" value="${esc(value)}"${on ? ' checked' : ''}><span>${esc(label)}</span></label>`;
  ui.area = (name, value = '', ph = '') => `<textarea name="${name}" rows="3" placeholder="${esc(ph)}">${esc(value)}</textarea>`;
  /* Tableau triable et filtrable ; l'état de tri et le filtre survivent aux rendus */
  ui.table = (id, cols, rows, o = {}) => {
    const st = ui.tables[id] || (ui.tables[id] = { sort: o.sort == null ? -1 : o.sort, dir: 1, q: '' });
    let list = rows.slice();
    if (st.q) list = list.filter(r => r.cells.some(c => String(c.t != null ? c.t : c).toLowerCase().includes(st.q.toLowerCase())));
    if (st.sort >= 0) list.sort((a, b) => { const x = a.cells[st.sort], y = b.cells[st.sort]; const u = x && x.s != null ? x.s : String(x && x.t != null ? x.t : x), v = y && y.s != null ? y.s : String(y && y.t != null ? y.t : y); return (typeof u === 'number' && typeof v === 'number' ? u - v : String(u).localeCompare(String(v), 'fr')) * st.dir; });
    const head = cols.map((c, i) => `<th scope="col">${c === '' ? '<span class="pm-sr">Actions</span>' : ui.btn(c + (st.sort === i ? (st.dir > 0 ? ' ▲' : ' ▼') : ''), () => { if (st.sort === i) st.dir = -st.dir; else { st.sort = i; st.dir = 1; } }, 'th', { aria: 'Trier par ' + c })}</th>`).join('');
    const filter = o.filter === false ? '' : `<div class="pm-tabletools"><label class="pm-search">${icon('search')}<input data-filter="${id}" value="${esc(st.q)}" placeholder="${esc(o.ph || 'Filtrer…')}" aria-label="Filtrer le tableau"></label><span>${list.length} élément${list.length > 1 ? 's' : ''}</span>${o.tools || ''}</div>`;
    const body = list.length ? list.map(r => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${r.cells.map(c => `<td>${c && c.h != null ? c.h : esc(c && c.t != null ? c.t : c)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="pm-none">${esc(o.none || 'Aucun élément.')}</td></tr>`;
    return `${filter}<div class="pm-tablewrap"><table class="pm-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  };
  ui.cell = (h, t, s) => ({ h, t: t != null ? t : String(h).replace(/<[^>]+>/g, ''), s });
  ui.open = (title, bodyFn, o = {}) => { ui.modal = { title, bodyFn, wide: o.wide }; ui.paint(); };
  ui.close = () => { ui.modal = null; ui.paint(); };
  ui.say = (msg, kind = 'ok') => { ui.notice = { msg, kind, t: Date.now() }; };
  ui.paint = () => {
    ui.seq = 0; ui.cbs = {}; ui.forms = {};
    const active = document.activeElement;
    const keep = active && root.contains(active) && active.dataset && active.dataset.filter ? { f: active.dataset.filter, pos: active.selectionStart } : null;
    let html = render(ui);
    if (ui.modal) html += `<div class="pm-overlay"><div class="pm-modal${ui.modal.wide ? ' pm-wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(ui.modal.title)}"><header><h2>${esc(ui.modal.title)}</h2>${ui.btn('', ui.close, 'icon', { icon: 'back', aria: 'Fermer la fenêtre' })}</header><div class="pm-modalbody">${ui.modal.bodyFn(ui)}</div></div></div>`;
    root.innerHTML = html;
    if (keep) { const i = root.querySelector(`[data-filter="${keep.f}"]`); if (i) { i.focus(); try { i.setSelectionRange(keep.pos, keep.pos); } catch (e) { /* rien */ } } }
    else if (ui.modal) { const f = root.querySelector('.pm-modal input, .pm-modal select, .pm-modal textarea, .pm-modal button'); if (f) f.focus(); }
  };
  const act = fn => {
    try { fn(); ui.lastSeq = ctx.L.seq; ctx.changed(); }
    catch (e) { ui.say(e && e.message ? e.message : String(e), 'bad'); }
    ui.paint();
  };
  ui.act = act;
  const collect = f => {
    const d = {};
    for (const x of f.elements) {
      if (!x.name) continue;
      if (x.type === 'checkbox') { if (!Array.isArray(d[x.name])) d[x.name] = []; if (x.checked) d[x.name].push(x.value); }
      else if (x.type === 'radio') { if (x.checked) d[x.name] = x.value; else if (!(x.name in d)) d[x.name] = ''; }
      else d[x.name] = x.value;
    }
    return d;
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-pm]');
    if (!b || !root.contains(b)) { if (e.target.classList && e.target.classList.contains('pm-overlay')) ui.close(); return; }
    const fn = ui.cbs[b.dataset.pm];
    if (fn) { e.preventDefault(); act(() => fn(b)); }
  });
  root.addEventListener('submit', e => {
    const f = e.target.closest('form[data-pmf]');
    if (!f) return;
    e.preventDefault();
    const fn = ui.forms[f.dataset.pmf];
    if (!fn) return;
    try { fn(collect(f)); ui.lastSeq = ctx.L.seq; ctx.changed(); ui.paint(); }
    catch (err) { const z = f.querySelector('.pm-err'); if (z) z.textContent = err && err.message ? err.message : String(err); }
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset && t.dataset.filter) { (ui.tables[t.dataset.filter] || (ui.tables[t.dataset.filter] = { sort: -1, dir: 1, q: '' })).q = t.value; ui.paint(); }
  });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset && t.dataset.persona != null && ui.onPersona) act(() => ui.onPersona(t.value)); });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.modal) { e.preventDefault(); ui.close(); } });
  /* Les terminaux peuvent modifier L : on rafraîchit si rien n'est en cours de saisie */
  ui.lastSeq = ctx.L.seq;
  const timer = setInterval(() => {
    if (ctx.L.seq === ui.lastSeq) return;
    ui.lastSeq = ctx.L.seq;
    const a = document.activeElement;
    if (ui.modal || (a && root.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && !(a.dataset && a.dataset.filter))) return;
    ui.paint();
  }, 1000);
  ui.destroy = () => { clearInterval(timer); root.remove(); };
  return ui;
}

/* =====================================================================
   COFFRE-FORT PAM — pam.aurora.local
   ===================================================================== */
/* Regroupement à la manière des consoles PAM du marché : comptes, politiques (coffres et plateformes), surveillance */
const VNAV = [
  ['dashboard', 'Tableau de bord', 'home'],
  ['§', 'Comptes'], ['accounts', 'Comptes', 'key'], ['discovery', 'Découverte', 'search'], ['requests', 'Demandes', 'req'],
  ['§', 'Politiques'], ['safes', 'Coffres', 'safe'], ['platforms', 'Plateformes', 'plat'],
  ['§', 'Surveillance'], ['sessions', 'Sessions', 'ses'], ['audit', 'Journal d’audit', 'audit'], ['reports', 'Rapports', 'rep'],
  ['§', 'Urgence'], ['bg', 'Bris de glace', 'bg'], ['runbooks', 'Procédures', 'list'],
];
const PERMLABEL = Object.fromEntries(P.PERMS);
const who = k => (k[0] === 'g' ? 'Groupe ' + k.slice(2) : P.PERSONAS[k.slice(2)] || k.slice(2));
const persona = id => P.PERSONAS[id] || id;
const EXPIRY = [['', 'Permanent'], ['4', '4 heures'], ['8', '8 heures'], ['24', '24 heures'], ['168', '7 jours'], ['720', '30 jours']];
const AUDIT_LABEL = {
  'vault-safe': 'Création de coffre', 'vault-safe-edit': 'Paramètres de coffre', 'vault-member': 'Membre du coffre', 'vault-platform': 'Plateforme modifiée', 'vault-onboard': 'Intégration de compte',
  'vault-request': 'Demande d’accès', 'vault-approve': 'Demande approuvée', 'vault-deny': 'Demande refusée', 'vault-checkout': 'Emprunt', 'vault-checkin': 'Restitution', 'vault-rotate': 'Rotation du secret',
  'vault-session': 'Ouverture de session', 'vault-terminate': 'Session terminée', 'vault-reveal': 'Affichage du secret', 'vault-replay': 'Lecture d’enregistrement', 'vault-verify': 'Vérification',
  'vault-discovery': 'Analyse de découverte', 'bg-open': 'Bris de glace : ouverture', 'bg-rotate': 'Bris de glace : renouvellement', 'bg-seal': 'Bris de glace : scellement', 'bg-report': 'Bris de glace : rapport', 'bg-test': 'Bris de glace : test', 'vault-persona': 'Changement d’identité',
};
/* Constats de conformité calculés sur l'état réel */
function vFindings(L) {
  const f = [];
  const V = L.vault;
  for (const s of Object.values(V.safes)) {
    for (const m of s.members) {
      if (m.who === 'u:ondalis' && m.until == null) f.push({ sev: 'Élevée', t: `Prestataire Ondalis : accès permanent au coffre ${s.name}`, d: 'Un tiers doit recevoir un accès borné dans le temps, sans affichage du secret si une session suffit.', route: 'safe/' + s.name });
      else if (m.who === 'u:ondalis' && m.perms.includes('retrieve')) f.push({ sev: 'Moyenne', t: `Prestataire Ondalis : affichage du secret autorisé sur ${s.name}`, d: 'Préférer « Utiliser » : la session passe par le bastion et le mot de passe n’est jamais vu.', route: 'safe/' + s.name });
      if (m.who === 'g:Ops-T2' && m.perms.includes('manage') && Object.values(V.accounts).some(a => a.safe === s.name && ['vcenter', 'linux-ssh'].includes(a.platform))) f.push({ sev: 'Élevée', t: `Ops-T2 gère des comptes d’infrastructure dans ${s.name}`, d: 'Le support des postes (Tier 2) ne doit pas gérer des comptes qui contrôlent les serveurs.', route: 'safe/' + s.name });
    }
  }
  for (const a of Object.values(V.accounts)) {
    const p = V.platforms[a.platform];
    const age = Math.floor((L.now - a.rotated) / DAY);
    if (age > p.rotate) f.push({ sev: 'Moyenne', t: `${a.user}@${a.address} : rotation en retard de ${age - p.rotate} j`, d: `Politique « ${p.name} » : ${p.rotate} jours.`, route: 'account/' + a.id });
    if (a.status === 'failed') f.push({ sev: 'Élevée', t: `${a.user}@${a.address} : échec de vérification`, d: 'Le secret du coffre ne correspond plus à celui de la cible : quelqu’un l’a changé en dehors du coffre.', route: 'account/' + a.id });
    if (a.status === 'drift') f.push({ sev: 'Moyenne', t: `${a.user}@${a.address} : secret jamais vérifié depuis l’import`, d: 'Lancer une vérification puis une réconciliation.', route: 'account/' + a.id });
  }
  for (const p of Object.values(V.platforms)) if (!p.record && Object.values(V.accounts).some(a => a.platform === p.id)) f.push({ sev: 'Faible', t: `Plateforme ${p.name} : sessions non enregistrées`, d: 'Sans enregistrement, impossible de prouver ce qui a été fait avec le compte.', route: 'platform/' + p.id });
  for (const b of Object.values(V.bg)) if (!b.sealed) f.push({ sev: 'Critique', t: `Enveloppe ${b.id} ouverte`, d: `Ouverte par ${persona(b.opened.by)} le ${P.fr(b.opened.at)} : renouveler, rédiger le rapport, resceller à deux.`, route: 'bg/' + b.id });
  for (const s of V.sessions) if (s.live && s.who === 'ondalis') f.push({ sev: 'Critique', t: `Session en cours d’Ondalis sur ${s.target}`, d: 'Vérifier l’enregistrement et couper si l’activité n’est pas attendue.', route: 'session/' + s.id });
  const order = { Critique: 0, Élevée: 1, Moyenne: 2, Faible: 3 };
  return f.sort((x, y) => order[x.sev] - order[y.sev]);
}
P.vFindings = vFindings;
const sevKind = s => ({ Critique: 'bad', Élevée: 'bad', Moyenne: 'warn', Faible: 'neutral' }[s] || 'neutral');
const nextDue = (L, a) => a.rotated + L.vault.platforms[a.platform].rotate * DAY;

P.mountVault = function (el, ctx) {
  const L = ctx.L;
  let route = L.ui.route && !/^(overview|myroles|approvals|roles|role\/|settings|alerts|reviews|review|assign|audit-pim|myrequests)/.test(L.ui.route) ? L.ui.route : 'dashboard';
  let tab = {};
  let revealed = {};
  const me = () => L.vault.me;
  const go = r => { route = r || 'dashboard'; L.ui.route = route; ctx.setUrl('https://pam.aurora.local/' + route); ui.modal = null; };
  const ui = shell(el, ctx, 'pm-vault', render);
  ui.onPersona = v => { L.vault.me = v; P.log(L, 'vault-persona', { who: v }); ui.say(`Identité active : ${persona(v)}.`, 'info'); };

  function render() {
    const [page, arg] = [route.split('/')[0], decodeURIComponent(route.split('/').slice(1).join('/'))];
    const nav = VNAV.map(([r, l, i]) => r === '§' ? `<li class="pm-navgroup" role="presentation">${esc(l)}</li>` : `<li>${ui.btn(l, () => go(r), page === r || (page === 'safe' && r === 'safes') || (page === 'account' && r === 'accounts') || (page === 'platform' && r === 'platforms') || (page === 'session' && r === 'sessions') || (page === 'onboard' && r === 'accounts') || (page === 'safe-new' && r === 'safes') ? 'nav pm-on' : 'nav', { icon: i })}</li>`).join('');
    const pending = L.vault.requests.filter(r => r.status === 'En attente' && canApprove(r)).length;
    const open = Object.values(L.vault.bg).filter(b => !b.sealed).length;
    const head = `<header class="pm-top"><div class="pm-brand">${icon('safe')}<b>Coffre</b><span>PAM · Aurora</span></div><div class="pm-topsearch">${icon('search')}<input data-filter="global" placeholder="Rechercher un compte, un coffre…" aria-label="Recherche globale" value="${esc((ui.tables.global || {}).q || '')}"></div><div class="pm-topright"><span class="pm-bell" title="Demandes à approuver">${icon('bell')}${pending ? `<b>${pending}</b>` : ''}</span>${open ? tag(open + ' enveloppe ouverte', 'bad') : ''}<label class="pm-persona">${icon('user')}<select data-persona aria-label="Identité active">${Object.entries(P.PERSONAS).map(([k, v]) => `<option value="${k}"${k === me() ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label></div></header>`;
    const notice = ui.notice ? `<div class="pm-notice pm-n-${ui.notice.kind}" role="status" aria-live="polite">${esc(ui.notice.msg)}${ui.btn('', () => { ui.notice = null; }, 'icon', { icon: 'stop', aria: 'Masquer le message' })}</div>` : '';
    let body;
    const q = (ui.tables.global || {}).q;
    if (q) body = searchPage(q);
    else switch (page) {
      case 'safes': body = safesPage(); break;
      case 'safe-new': body = safeNewPage(); break;
      case 'safe': body = safePage(arg); break;
      case 'accounts': body = accountsPage(); break;
      case 'onboard': body = onboardPage(arg); break;
      case 'account': body = accountPage(arg); break;
      case 'platforms': body = platformsPage(); break;
      case 'platform': body = platformPage(arg); break;
      case 'requests': body = requestsPage(); break;
      case 'sessions': body = sessionsPage(); break;
      case 'session': body = sessionPage(arg); break;
      case 'bg': body = arg ? bgPage(arg) : bgListPage(); break;
      case 'audit': body = auditPage(); break;
      case 'reports': body = reportsPage(); break;
      case 'discovery': body = discoveryPage(); break;
      case 'runbooks': body = runbooksPage(arg); break;
      default: body = dashboardPage();
    }
    return `${head}<div class="pm-layout"><nav class="pm-nav" aria-label="Navigation du coffre"><ul>${nav}</ul><p class="pm-ver">Coffre 14.2 · ${esc(persona(me()))}</p></nav><main class="pm-main">${notice}${body}</main></div>`;
  }
  const title = (t, sub = '', actions = '') => `<div class="pm-pagehead"><div><h2>${esc(t)}</h2>${sub ? `<p>${sub}</p>` : ''}</div><div class="pm-actions">${actions}</div></div>`;
  const crumbs = (...xs) => `<nav class="pm-crumbs" aria-label="Fil d’Ariane">${xs.map(([l, r]) => (r ? ui.link(l, () => go(r)) : `<span>${esc(l)}</span>`)).join('<i>›</i>')}</nav>`;
  const canApprove = r => { const a = P.vAccount(L, r.account); const s = a && P.vSafe(L, a.safe); return !!s && r.who !== me() && (s.approvers.includes(me()) || P.vCan(L, me(), s.name, 'approve')); };

  /* ---------- Tableau de bord ---------- */
  function dashboardPage() {
    const V = L.vault, acc = Object.values(V.accounts);
    const late = acc.filter(a => L.now > nextDue(L, a)).length;
    const live = V.sessions.filter(s => s.live).length;
    const out = acc.filter(a => a.checkout).length;
    const pend = V.requests.filter(r => r.status === 'En attente').length;
    const f = vFindings(L);
    const recent = L.ev.filter(e => /^(vault|bg)-/.test(e.kind) && e.kind !== 'vault-persona').slice(-6).reverse();
    return title('Tableau de bord', `Bonjour ${esc(persona(me()))}. Coffre principal de pam.aurora.local, réplique sur le site du stade.`) +
      `<div class="pm-metrics">${metric('Coffres', Object.keys(V.safes).length)}${metric('Comptes gérés', acc.length, late ? late + ' rotation(s) en retard' : 'Rotations à jour', late ? 'warn' : 'ok')}${metric('Emprunts en cours', out)}${metric('Sessions actives', live, live ? 'Enregistrées : ' + V.sessions.filter(s => s.live && s.recorded).length : '', live ? 'info' : '')}${metric('Demandes en attente', pend)}${metric('Constats', f.length, f.filter(x => x.sev === 'Critique').length + ' critique(s)', f.some(x => x.sev === 'Critique') ? 'bad' : '')}</div>` +
      `<div class="pm-grid2">${card('Constats de conformité', f.length ? `<ul class="pm-findings">${f.slice(0, 8).map(x => `<li>${tag(x.sev, sevKind(x.sev))}<div><b>${esc(x.t)}</b><p>${esc(x.d)}</p></div>${ui.btn('Ouvrir', () => go(x.route), 'small')}</li>`).join('')}</ul>` : empty('Aucun constat', 'Tous les contrôles automatiques sont au vert.'))}` +
      `${card('Activité récente', recent.length ? `<ol class="pm-timeline">${recent.map(e => `<li><time>${P.frShort(e.t)}</time><span>${esc(AUDIT_LABEL[e.kind] || e.kind)}</span><small>${esc(e.account || e.safe || e.id || e.platform || '')} ${e.by ? '· ' + esc(persona(e.by)) : ''}</small></li>`).join('')}</ol>` : empty('Aucune action depuis l’ouverture', 'Les actions des consoles et de pamctl apparaissent ici.'))}</div>` +
      card('Raccourcis', `<div class="pm-actions">${ui.btn('Nouveau coffre', () => go('safe-new'), 'primary', { icon: 'plus' })}${ui.btn('Intégrer un compte', () => go('onboard'), '', { icon: 'key' })}${ui.btn('Sessions en cours', () => go('sessions'), '', { icon: 'ses' })}${ui.btn('Bris de glace', () => go('bg'), '', { icon: 'bg' })}</div>`);
  }
  function searchPage(q) {
    const s = q.toLowerCase();
    const accs = Object.values(L.vault.accounts).filter(a => [a.id, a.user, a.address, a.safe].some(x => x.toLowerCase().includes(s)));
    const safes = Object.values(L.vault.safes).filter(x => x.name.toLowerCase().includes(s) || x.desc.toLowerCase().includes(s));
    return title('Résultats de recherche', `« ${esc(q)} » · ${accs.length + safes.length} résultat(s)`, ui.btn('Effacer', () => { ui.tables.global.q = ''; }, 'quiet')) +
      card('Comptes', accs.length ? `<ul class="pm-plain">${accs.map(a => `<li>${ui.link(a.user + '@' + a.address, () => { ui.tables.global.q = ''; go('account/' + a.id); })} <small>${esc(a.safe)}</small></li>`).join('')}</ul>` : empty('Aucun compte')) +
      card('Coffres', safes.length ? `<ul class="pm-plain">${safes.map(x => `<li>${ui.link(x.name, () => { ui.tables.global.q = ''; go('safe/' + x.name); })} <small>${esc(x.desc)}</small></li>`).join('')}</ul>` : empty('Aucun coffre'));
  }

  /* ---------- Coffres ---------- */
  function safesPage() {
    const rows = Object.values(L.vault.safes).map(s => ({ cells: [ui.cell(ui.link(s.name, () => go('safe/' + s.name)), s.name), s.desc, ui.cell(String(Object.values(L.vault.accounts).filter(a => a.safe === s.name).length), null, Object.values(L.vault.accounts).filter(a => a.safe === s.name).length), ui.cell(s.approval ? tag('Double contrôle', 'ok') : tag('Libre service', 'neutral'), s.approval ? 'Double contrôle' : 'Libre service'), ui.cell(String(s.members.length), null, s.members.length), ui.cell(P.vPerms(L, me(), s.name).map(p => PERMLABEL[p]).join(', ') || tag('Aucun accès', 'neutral'))] }));
    return title('Coffres', 'Un coffre regroupe des comptes de même sensibilité et porte les droits d’accès.', ui.btn('Nouveau coffre', () => go('safe-new'), 'primary', { icon: 'plus' })) +
      ui.table('safes', ['Nom', 'Description', 'Comptes', 'Accès', 'Membres', 'Mes autorisations'], rows, { ph: 'Filtrer les coffres…' });
  }
  function safeNewPage() {
    return crumbs(['Coffres', 'safes'], ['Nouveau coffre']) + title('Nouveau coffre', 'Le créateur reçoit tous les droits ; ajoute ensuite les membres.') +
      card('Propriétés', ui.form(
        ui.field('Nom du coffre', ui.input('name', '', { ph: 'T1-Bases' }), '3 à 28 caractères : lettres, chiffres, tiret ou souligné.') +
        ui.field('Description', ui.input('desc', '', { ph: 'Bases de données Tier 1' }), '', true) +
        `<fieldset class="pm-fieldset pm-wide"><legend>Double contrôle</legend>${ui.check('approval', '1', 'Exiger une demande approuvée avant tout emprunt', false)}<p class="pm-help">Approbateurs (au moins un, différent du demandeur) :</p>${['sofiane', 'karim', 'quentin'].map(p => ui.check('approvers', p, persona(p), false)).join('')}</fieldset>`,
        'Créer le coffre', d => {
          const s = P.vCreateSafe(L, me(), { name: d.name, desc: d.desc, approval: d.approval.length > 0, approvers: d.approvers });
          for (const a of d.approvers) P.vSetMember(L, me(), s.name, 'u:' + a, uniq(P.vPerms(L, a, s.name).concat(['list', 'approve'])));
          ui.say(`Coffre « ${s.name} » créé.`); go('safe/' + s.name);
        }, { cancel: () => go('safes') }));
  }
  function safePage(name) {
    const s = P.vSafe(L, name);
    if (!s) return empty('Coffre introuvable', name);
    const t = tab['safe'] || 'accounts';
    const tabs = [['accounts', 'Comptes'], ['members', 'Membres'], ['settings', 'Paramètres']].map(([k, l]) => ui.btn(l, () => { tab.safe = k; }, k === t ? 'tab pm-on' : 'tab', { pressed: k === t })).join('');
    let body = '';
    const admin = P.vCan(L, me(), s.name, 'admin');
    if (t === 'accounts') {
      const accs = Object.values(L.vault.accounts).filter(a => a.safe === s.name);
      body = ui.table('safeacc-' + s.name, ['Compte', 'Adresse', 'Plateforme', 'Version', 'État'], accs.map(a => ({ cells: [ui.cell(ui.link(a.user, () => go('account/' + a.id)), a.user), a.address, L.vault.platforms[a.platform].name, 'v' + a.ver, ui.cell(a.checkout ? tag('Emprunté par ' + persona(a.checkout.by), 'info') : statusTag(a))] })), { none: 'Aucun compte dans ce coffre.', tools: P.vCan(L, me(), s.name, 'manage') ? ui.btn('Intégrer un compte', () => go('onboard/' + s.name), 'small', { icon: 'plus' }) : '' });
    } else if (t === 'members') {
      body = ui.table('safemem-' + s.name, ['Membre', 'Droits', 'Expiration', ''], s.members.map(m => ({ cells: [who(m.who), ui.cell(m.perms.map(p => tag(PERMLABEL[p], ['retrieve', 'manage', 'admin'].includes(p) ? 'warn' : 'neutral')).join(' '), m.perms.map(p => PERMLABEL[p]).join(', ')), ui.cell(m.until == null ? 'Permanent' : (m.until > L.now ? 'Jusqu’au ' + P.frShort(m.until) : tag('Expiré', 'neutral')), m.until == null ? 'Permanent' : P.frShort(m.until)), ui.cell(admin ? ui.btn('Modifier', () => memberModal(s, m), 'small') + ui.btn('Retirer', () => { P.vSetMember(L, me(), s.name, m.who, []); ui.say(`${who(m.who)} retiré de ${s.name}.`); }, 'small danger') : '')] })), { filter: false, tools: '' }) +
        (admin ? `<div class="pm-actions">${ui.btn('Ajouter un membre', () => memberModal(s, null), 'primary', { icon: 'plus' })}</div>` : note('Il te faut le droit « Gérer le coffre » pour modifier les membres.', 'warn'));
    } else {
      body = admin ? ui.form(
        ui.field('Description', ui.input('desc', s.desc), '', true) +
        `<fieldset class="pm-fieldset pm-wide"><legend>Double contrôle</legend>${ui.check('approval', '1', 'Exiger une demande approuvée avant tout emprunt', s.approval)}${['sofiane', 'karim', 'quentin'].map(p => ui.check('approvers', p, persona(p), s.approvers.includes(p))).join('')}</fieldset>`,
        'Enregistrer', d => { P.vSetSafe(L, me(), s.name, { desc: d.desc, approval: d.approval.length > 0, approvers: d.approvers }); d.approvers.forEach(a => P.vSetMember(L, me(), s.name, 'u:' + a, uniq(P.vPerms(L, a, s.name).concat(['list', 'approve'])))); ui.say('Paramètres du coffre enregistrés.'); }) : kv([['Description', esc(s.desc)], ['Double contrôle', s.approval ? 'Oui' : 'Non'], ['Approbateurs', esc(s.approvers.map(persona).join(', '))]]);
    }
    return crumbs(['Coffres', 'safes'], [s.name]) + title(s.name, esc(s.desc) + (s.approval ? ' · ' + tag('Double contrôle', 'ok') : ''), '') + `<div class="pm-tabs" role="toolbar" aria-label="Onglets du coffre">${tabs}</div>` + card(t === 'accounts' ? 'Comptes' : t === 'members' ? 'Membres et droits' : 'Paramètres', body);
  }
  function memberModal(s, m) {
    ui.open(m ? 'Modifier les droits de ' + who(m.who) : 'Ajouter un membre à ' + s.name, () => ui.form(
      (m ? `<input type="hidden" name="who" value="${esc(m.who)}">` : ui.field('Membre', ui.select('who', [['', 'Choisir…'], ...Object.keys(P.PERSONAS).map(p => ['u:' + p, persona(p)]), ...['Ops-T1', 'Ops-T2', 'Direction'].map(g => ['g:' + g, 'Groupe ' + g])], ''))) +
      `<fieldset class="pm-fieldset pm-wide"><legend>Droits</legend>${P.PERMS.map(([k, l]) => ui.check('perms', k, l, m ? m.perms.includes(k) : ['list', 'use'].includes(k))).join('')}</fieldset>` +
      ui.field('Expiration de l’accès', ui.select('exp', EXPIRY, m && m.until != null ? String(Math.max(1, Math.round((m.until - L.now) / HOUR))) : ''), 'Un tiers reçoit toujours un accès borné.'),
      'Enregistrer', d => {
        if (!d.who) throw new Error('Choisis un membre.');
        if (!d.perms.length) throw new Error('Coche au moins un droit, ou utilise « Retirer ».');
        P.vSetMember(L, me(), s.name, d.who, d.perms, d.exp ? L.now + Number(d.exp) * HOUR : null);
        ui.modal = null; ui.say(`Droits de ${who(d.who)} enregistrés sur ${s.name}.`);
      }, { cancel: ui.close }));
  }

  /* ---------- Comptes ---------- */
  const statusTag = a => (a.status === 'ok' ? tag('Vérifié', 'ok') : a.status === 'failed' ? tag('Échec de vérification', 'bad') : tag('Non vérifié', 'warn'));
  function accountsPage() {
    const rows = Object.values(L.vault.accounts).filter(a => P.vCan(L, me(), a.safe, 'list')).map(a => {
      const due = nextDue(L, a), late = L.now > due;
      return { cls: late ? 'pm-late' : '', cells: [ui.cell(ui.link(a.user, () => go('account/' + a.id)), a.user), a.address, a.safe, L.vault.platforms[a.platform].name, ui.cell(P.frDate(a.rotated), null, a.rotated), ui.cell(late ? tag('En retard', 'warn') : P.frDate(due), null, due), ui.cell(a.checkout ? tag('Emprunté · ' + persona(a.checkout.by), 'info') : statusTag(a))] };
    });
    const hidden = Object.values(L.vault.accounts).length - rows.length;
    return title('Comptes', 'Comptes à privilèges dont le coffre détient et fait tourner le secret.', ui.btn('Intégrer un compte', () => go('onboard'), 'primary', { icon: 'plus' })) +
      ui.table('accounts', ['Utilisateur', 'Adresse', 'Coffre', 'Plateforme', 'Dernière rotation', 'Échéance', 'État'], rows, { ph: 'Filtrer les comptes…' }) + (hidden ? note(`${hidden} compte(s) masqué(s) : ${esc(persona(me()))} n’a pas le droit « Lister » sur leur coffre.`, 'info') : '');
  }
  function onboardPage(safe) {
    const safes = Object.values(L.vault.safes).filter(s => P.vCan(L, me(), s.name, 'manage'));
    return crumbs(['Comptes', 'accounts'], ['Intégrer un compte']) + title('Intégrer un compte', 'Le coffre prend la main sur le secret : il le change immédiatement, puis selon la plateforme.') +
      card('Compte cible', safes.length ? ui.form(
        ui.field('Coffre', ui.select('safe', safes.map(s => [s.name, s.name]), safe || safes[0].name)) +
        ui.field('Plateforme', ui.select('platform', Object.values(L.vault.platforms).map(p => [p.id, p.name]), 'mssql')) +
        ui.field('Adresse', ui.input('address', '', { ph: 'srv-sql01.aurora.local' })) +
        ui.field('Nom d’utilisateur', ui.input('user', '', { ph: 'sa' })) +
        note('Pour un administrateur local Windows géré par Windows LAPS, n’intègre pas le compte : deux gestionnaires du même secret se contredisent. Le coffre sert alors de point d’accès, LAPS reste la source du secret.', 'warn'),
        'Intégrer', d => { const a = P.vOnboard(L, me(), d); P.vRotate(L, a.id, 'système', 'intégration'); ui.say(`Compte ${a.user}@${a.address} intégré et secret changé (v${a.ver}).`); go('account/' + a.id); }, { cancel: () => go('accounts') }) : note('Aucun coffre sur lequel tu as le droit « Gérer les comptes ».', 'warn'));
  }
  function pwdOf(a) { return P.genPassword('vault:' + a.id + ':' + a.ver, L.vault.platforms[a.platform].minLen, 4); }
  function accountPage(id) {
    const a = P.vAccount(L, id);
    if (!a) return empty('Compte introuvable', id);
    const p = L.vault.platforms[a.platform], s = P.vSafe(L, a.safe);
    const perms = P.vPerms(L, me(), a.safe);
    const mine = a.checkout && a.checkout.by === me();
    const req = L.vault.requests.filter(r => r.account === a.id).slice(-4).reverse();
    const approved = s.approval ? P.vApproved(L, me(), a.id) : null;
    const actions = [];
    if (perms.includes('retrieve') && !mine) actions.push(ui.btn('Emprunter', () => { P.vCheckout(L, me(), a.id, ''); ui.say(`Secret emprunté jusqu’au ${P.frShort(a.checkout.until)}.`); }, 'primary', { icon: 'key', dis: !!(s.approval && !approved) }));
    if (mine || (a.checkout && perms.includes('manage'))) actions.push(ui.btn('Restituer', () => { P.vCheckin(L, me(), a.id); revealed[a.id] = false; ui.say(p.oneTime ? `Restitué : rotation à usage unique effectuée (v${a.ver}).` : 'Compte restitué.'); }, '', { icon: 'check' }));
    if (perms.includes('use')) actions.push(ui.btn('Se connecter', () => { const x = P.vConnect(L, me(), a.id); ui.say(`Session ${x.id} ouverte vers ${x.target}${x.recorded ? ', enregistrée' : ''}.`); go('session/' + x.id); }, '', { icon: 'play' }));
    if (s.approval && perms.includes('list') && !approved) actions.push(ui.btn('Demander l’accès', () => requestModal(a), '', { icon: 'req' }));
    if (perms.includes('manage')) actions.push(ui.btn('Changer maintenant', () => { P.vRotate(L, a.id, me(), 'manuel'); ui.say(`Secret changé sur ${a.address} puis vérifié (v${a.ver}).`); }, '', { icon: 'hist' }), ui.btn('Vérifier', () => { a.verified = L.now; if (a.status !== 'failed') a.status = 'ok'; P.log(L, 'vault-verify', { account: a.id, by: me(), ok: a.status === 'ok' }); ui.say(a.status === 'ok' ? 'Vérification réussie : le secret du coffre ouvre bien la cible.' : 'Échec : le secret ne correspond plus. Lance « Changer maintenant » pour réconcilier.', a.status === 'ok' ? 'ok' : 'bad'); }, '', { icon: 'check' }));
    const secret = mine && perms.includes('retrieve') ? card('Secret', `<div class="pm-secret"><code>${revealed[a.id] ? esc(pwdOf(a)) : '•'.repeat(18)}</code>${ui.btn(revealed[a.id] ? 'Masquer' : 'Afficher', () => { revealed[a.id] = !revealed[a.id]; if (revealed[a.id]) P.log(L, 'vault-reveal', { account: a.id, by: me() }); }, 'small')}${ui.btn('Copier', () => { P.log(L, 'vault-reveal', { account: a.id, by: me(), copy: true }); ui.say('Secret copié dans le presse-papiers pour 30 secondes.', 'info'); }, 'small')}</div><p class="pm-help">Emprunt jusqu’au ${P.fr(a.checkout.until)}${p.oneTime ? ' · le secret changera à la restitution' : ''}.</p>`) : '';
    const hist = a.history.length ? ui.table('hist-' + a.id, ['Version', 'Remplacée le'], a.history.map(h => ({ cells: ['v' + h.ver, P.fr(h.at)] })), { filter: false }) : empty('Pas d’historique', 'Les versions précédentes apparaîtront après la première rotation.');
    const evs = L.ev.filter(e => e.account === a.id).slice(-12).reverse();
    const acts = evs.length ? `<ol class="pm-timeline">${evs.map(e => `<li><time>${P.frShort(e.t)}</time><span>${esc(AUDIT_LABEL[e.kind] || e.kind)}</span><small>${esc(persona(e.by || e.who || ''))}</small></li>`).join('')}</ol>` : empty('Aucune activité');
    const at = tab.account || 'overview';
    const atabs = [['overview', 'Vue d’ensemble'], ['versions', 'Versions'], ['activity', 'Activités']].map(([k, l]) => ui.btn(l, () => { tab.account = k; }, k === at ? 'tab pm-on' : 'tab', { pressed: k === at })).join('');
    return crumbs(['Comptes', 'accounts'], [a.safe, 'safe/' + a.safe], [a.user + '@' + a.address]) +
      title(a.user + '@' + a.address, `${esc(p.name)} · coffre ${esc(a.safe)} · v${a.ver}`, actions.join('')) +
      (s.approval && !approved && !mine ? note(`Coffre à double contrôle : dépose une demande, un approbateur (${esc(s.approvers.map(persona).join(', '))}) doit la valider avant l’emprunt.`, 'info') : '') +
      secret + `<div class="pm-tabs" role="toolbar" aria-label="Onglets du compte">${atabs}</div>` + (at === 'versions' ? card('Versions du secret', hist) : at === 'activity' ? card('Activités du compte', acts) :
      `<div class="pm-grid2">${card('Propriétés', kv([['Adresse', esc(a.address)], ['Utilisateur', `<code>${esc(a.user)}</code>`], ['Plateforme', esc(p.name)], ['Dernière rotation', P.fr(a.rotated)], ['Prochaine échéance', P.frDate(nextDue(L, a))], ['Dernière vérification', P.fr(a.verified)], ['État', statusTag(a)], ['Emprunt', a.checkout ? `${esc(persona(a.checkout.by))} depuis ${P.frShort(a.checkout.at)}` : 'Libre'], ['Mes autorisations', esc(perms.map(x => PERMLABEL[x]).join(', ') || 'aucun')]]))}${card('Demandes récentes', req.length ? `<ul class="pm-plain">${req.map(r => `<li>${tag(r.status, r.status === 'Approuvée' ? 'ok' : r.status === 'Refusée' ? 'bad' : 'warn')} ${esc(r.id)} · ${esc(persona(r.who))} · ${esc(r.ticket)} <small>${esc(r.reason)}</small></li>`).join('')}</ul>` : empty('Aucune demande'))}</div>`);

  }
  function requestModal(a) {
    ui.open('Demander l’accès à ' + a.user + '@' + a.address, () => ui.form(
      ui.field('Motif', ui.area('reason', '', 'Ce que tu vas faire avec le compte'), '', true) +
      ui.field('Ticket', ui.input('ticket', '', { ph: 'CHG-20431' }), 'INC-, CHG- ou RITM- suivi de chiffres.') +
      ui.field('Durée demandée', ui.select('mins', [['60', '1 heure'], ['120', '2 heures'], ['240', '4 heures']], '120')),
      'Envoyer la demande', d => { const r = P.vRequest(L, me(), a.id, d.reason, d.ticket.trim(), Number(d.mins)); ui.modal = null; ui.say(`Demande ${r.id} envoyée aux approbateurs.`, 'info'); }, { cancel: ui.close }));
  }

  /* ---------- Plateformes ---------- */
  function platformsPage() {
    return title('Plateformes', 'Une plateforme décrit comment le coffre change, vérifie et utilise un type de compte.') +
      ui.table('platforms', ['Plateforme', 'Type', 'Rotation', 'Vérification', 'Usage unique', 'Exclusif', 'Emprunt max', 'Enregistrement', 'Comptes'], Object.values(L.vault.platforms).map(p => ({ cells: [ui.cell(ui.link(p.name, () => go('platform/' + p.id)), p.name), p.kind, ui.cell(p.rotate + ' j', null, p.rotate), ui.cell(p.verify + ' j', null, p.verify), ui.cell(p.oneTime ? tag('Oui', 'ok') : 'Non', p.oneTime ? 'Oui' : 'Non'), ui.cell(p.exclusive ? tag('Oui', 'ok') : 'Non', p.exclusive ? 'Oui' : 'Non'), P.durLabel(p.maxMins), ui.cell(p.record ? tag('Activé', 'ok') : tag('Désactivé', 'warn'), p.record ? 'Activé' : 'Désactivé'), String(Object.values(L.vault.accounts).filter(a => a.platform === p.id).length)] })), { ph: 'Filtrer les plateformes…' });
  }
  function platformPage(id) {
    const p = L.vault.platforms[id];
    if (!p) return empty('Plateforme introuvable', id);
    return crumbs(['Plateformes', 'platforms'], [p.name]) + title(p.name, esc(p.kind)) +
      card('Politique de gestion du secret', ui.form(
        ui.field('Rotation automatique (jours)', ui.input('rotate', p.rotate, { type: 'number', min: 1, max: 365 })) +
        ui.field('Vérification (jours)', ui.input('verify', p.verify, { type: 'number', min: 1, max: 365 })) +
        ui.field('Longueur minimale', ui.input('minLen', p.minLen, { type: 'number', min: 12, max: 64 })) +
        ui.field('Durée maximale d’emprunt (minutes)', ui.input('maxMins', p.maxMins, { type: 'number', min: 15, max: 1440 })) +
        `<fieldset class="pm-fieldset pm-wide"><legend>Usage du secret</legend>${ui.check('oneTime', '1', 'Mot de passe à usage unique : changer le secret à la restitution', p.oneTime)}${ui.check('exclusive', '1', 'Emprunt exclusif : un seul emprunteur à la fois', p.exclusive)}${ui.check('record', '1', 'Enregistrer les sessions ouvertes par le coffre', p.record)}${ui.check('reconcile', '1', 'Réconcilier automatiquement en cas d’échec de vérification', p.reconcile)}</fieldset>`,
        'Enregistrer la politique', d => {
          P.vPlatform(L, me(), p.id, { rotate: Number(d.rotate), verify: Number(d.verify), minLen: Number(d.minLen), maxMins: Number(d.maxMins), oneTime: d.oneTime.length > 0, exclusive: d.exclusive.length > 0, record: d.record.length > 0, reconcile: d.reconcile.length > 0 });
          ui.say(`Politique « ${p.name} » enregistrée.`);
        })) + note('Usage unique et emprunt exclusif vont ensemble : sans exclusivité, un second emprunteur garderait un secret que la restitution du premier vient d’invalider.', 'info');
  }

  /* ---------- Demandes ---------- */
  function requestsPage() {
    const mine = L.vault.requests.filter(r => r.who === me());
    const toApprove = L.vault.requests.filter(r => canApprove(r));
    const row = (r, approve) => ({ cells: [r.id, persona(r.who), ui.cell(ui.link(r.account, () => go('account/' + r.account)), r.account), r.ticket, r.reason, ui.cell(P.frShort(r.created), null, r.created), ui.cell(tag(r.status, r.status === 'Approuvée' ? 'ok' : r.status === 'Refusée' ? 'bad' : 'warn'), r.status), ui.cell(approve && r.status === 'En attente' ? ui.btn('Approuver', () => decideModal(r, true), 'small primary') + ui.btn('Refuser', () => decideModal(r, false), 'small danger') : r.approver ? 'par ' + esc(persona(r.approver)) : '')] });
    return title('Demandes d’accès', 'Double contrôle : le demandeur ne peut jamais approuver sa propre demande.') +
      card('À approuver par ' + persona(me()), ui.table('req-in', ['N°', 'Demandeur', 'Compte', 'Ticket', 'Motif', 'Déposée', 'Statut', ''], toApprove.map(r => row(r, true)), { none: 'Aucune demande ne t’attend.' })) +
      card('Mes demandes', ui.table('req-out', ['N°', 'Demandeur', 'Compte', 'Ticket', 'Motif', 'Déposée', 'Statut', 'Décision'], mine.map(r => row(r, false)), { none: 'Tu n’as déposé aucune demande.', filter: false }));
  }
  function decideModal(r, ok) {
    ui.open((ok ? 'Approuver ' : 'Refuser ') + r.id, () => kv([['Demandeur', esc(persona(r.who))], ['Compte', esc(r.account)], ['Ticket', esc(r.ticket)], ['Motif', esc(r.reason)], ['Durée', P.durLabel(r.mins)]]) + ui.form(ui.field('Commentaire', ui.area('note', '', ok ? 'Vérifié avec le ticket…' : 'Raison du refus'), 'Obligatoire, conservé dans l’audit.', true),
      ok ? 'Approuver' : 'Refuser', d => { if (!d.note.trim()) throw new Error('Le commentaire est obligatoire.'); P.vDecide(L, me(), r.id, ok, d.note); ui.modal = null; ui.say(`Demande ${r.id} ${ok ? 'approuvée' : 'refusée'}.`); }, { cancel: ui.close }));
  }

  /* ---------- Sessions ---------- */
  function sessionsPage() {
    const rows = L.vault.sessions.map(s => ({ cls: s.live ? 'pm-live' : '', cells: [ui.cell(ui.link(s.id, () => go('session/' + s.id)), s.id), persona(s.who), s.account, s.target, ui.cell(P.frShort(s.start), null, s.start), ui.cell(s.live ? tag('En cours', 'info') : 'Terminée' + (s.terminatedBy ? ' (coupée)' : ''), s.live ? 'En cours' : 'Terminée'), ui.cell(s.recorded ? tag('Enregistrée', 'ok') : tag('Non enregistrée', 'warn'), s.recorded ? 'Enregistrée' : 'Non'), ui.cell(s.live ? ui.btn('Terminer', () => { P.vTerminate(L, me(), s.id); ui.say(`Session ${s.id} terminée.`); }, 'small danger') : '')] }));
    return title('Sessions privilégiées', 'Sessions ouvertes par le coffre, avec ou sans enregistrement selon la plateforme.') + ui.table('sessions', ['Session', 'Utilisateur', 'Compte', 'Cible', 'Début', 'État', 'Enregistrement', ''], rows, { none: 'Aucune session.' });
  }
  function sessionPage(id) {
    const s = L.vault.sessions.find(x => x.id === id);
    if (!s) return empty('Session introuvable', id);
    if (!L.seen['replay:' + id]) { L.seen['replay:' + id] = true; L.seen.replay = true; P.log(L, 'vault-replay', { id, by: me() }); setTimeout(() => ctx.changed(), 0); }
    const risky = c => /set rulebase|commit|delete|useradd|passwd|net user|ms-rdp|any/.test(c);
    const lines = s.recorded ? (s.cmds.length ? `<ol class="pm-replay">${s.cmds.map(c => `<li class="${risky(c.c) ? 'pm-risk' : ''}"><time>${P.frShort(c.t)}</time><code>${esc(c.c)}</code>${risky(c.c) ? tag('À examiner', 'bad') : ''}</li>`).join('')}</ol>` : empty('Aucune commande capturée', 'La session vient de commencer.')) : note('Session non enregistrée : la plateforme n’active pas l’enregistrement. Seuls le début et la fin sont connus.', 'warn');
    return crumbs(['Sessions', 'sessions'], [s.id]) + title('Session ' + s.id, `${esc(persona(s.who))} · ${esc(s.account)} → ${esc(s.target)}`, s.live ? ui.btn('Terminer la session', () => { P.vTerminate(L, me(), s.id); ui.say(`Session ${s.id} terminée : connexion coupée sur ${s.target}.`); }, 'danger', { icon: 'stop' }) : '') +
      `<div class="pm-grid2">${card('Contexte', kv([['Utilisateur', esc(persona(s.who))], ['Compte', esc(s.account)], ['Cible', esc(s.target)], ['Début', P.fr(s.start)], ['Fin', s.end ? P.fr(s.end) : tag('En cours', 'info')], ['Coupée par', s.terminatedBy ? esc(persona(s.terminatedBy)) : '—'], ['Enregistrement', s.recorded ? 'Vidéo + frappe clavier' : 'Aucun']]))}${card('Relecture des commandes', lines)}</div>`;
  }

  /* ---------- Bris de glace ---------- */
  function bgListPage() {
    return title('Bris de glace', 'Comptes d’accès d’urgence : secret hors ligne, ouverture tracée, renouvellement et double rescellement obligatoires.') +
      `<div class="pm-envelopes">${Object.values(L.vault.bg).map(b => `<article class="pm-envelope ${b.sealed ? '' : 'pm-open'}"><header>${icon('bg')}<b>${esc(b.id)}</b>${b.sealed ? tag('Scellée', 'ok') : tag('OUVERTE', 'bad')}</header><p><code>${esc(b.account)}</code></p><p>${esc(b.kind)}</p>${kv([['Version', 'v' + b.ver], ['Scellée par', esc((b.sealedBy || []).map(persona).join(' + '))], ['Dernier test', P.frDate(b.tested)], ['Emplacement', esc(b.where)]])}${ui.btn('Ouvrir la fiche', () => go('bg/' + b.id), b.sealed ? '' : 'primary')}</article>`).join('')}</div>` +
      note('Règle d’Aurora : au moins deux comptes d’urgence cloud, exclus des stratégies d’accès conditionnel, protégés par clé FIDO2, surveillés par une alerte à chaque connexion, testés tous les trimestres.', 'info');
  }
  function bgPage(id) {
    const b = L.vault.bg[id];
    if (!b) return empty('Enveloppe introuvable', id);
    if (!L.seen['bg:' + id]) { L.seen['bg:' + id] = true; setTimeout(() => ctx.changed(), 0); }
    const custodian = ['karim', 'quentin', 'sofiane'].includes(me());
    const steps = [];
    if (b.sealed) {
      steps.push(card('Ouvrir l’enveloppe', note('L’ouverture déclenche une alerte au SOC, à Karim et à toute l’équipe d’astreinte. À n’utiliser que si aucun compte nominatif ne permet d’agir.', 'warn') + ui.form(ui.field('Motif', ui.area('reason', '', 'Panne, incident, ticket…'), '', true), 'Ouvrir l’enveloppe', d => { P.bgOpen(L, me(), id, d.reason); ui.say('Enveloppe ouverte : alerte envoyée.', 'bad'); })));
    } else {
      steps.push(card('1. Renouveler le secret', b.rotatedAfter ? note(`Secret renouvelé le ${P.fr(b.rotatedAt)} (v${b.ver}).`, 'ok') : ui.btn('Renouveler maintenant', () => { P.bgRotate(L, me(), id); ui.say(`Nouveau secret généré pour ${b.account} (v${b.ver}). Imprime-le pour la nouvelle enveloppe.`); }, 'primary', { icon: 'hist' })));
      steps.push(card('2. Rapport post-incident', b.report ? `<blockquote class="pm-quote">${esc(b.report)}</blockquote><p class="pm-help">Par ${esc(persona(b.reportBy))}, ${P.fr(b.reportAt)}</p>` : ui.form(ui.field('Ce qui a été fait avec le compte', ui.area('text', '', 'Heure d’ouverture, motif, actions, heure de fin'), '30 caractères minimum.', true), 'Enregistrer le rapport', d => { P.bgReport(L, me(), id, d.text); ui.say('Rapport enregistré.'); })));
      steps.push(card('3. Resceller à deux dépositaires', `<p>Dépositaires ayant scellé : <b>${esc((b.sealBy || []).map(persona).join(', ') || 'aucun')}</b></p>` + (custodian ? ui.btn('Sceller en tant que ' + persona(me()), () => { P.bgSeal(L, me(), id); ui.say(b.sealed ? 'Enveloppe rescellée par deux dépositaires.' : 'Premier scellé posé : un second dépositaire doit sceller.'); }, 'primary', { dis: (b.sealBy || []).includes(me()) }) : note('Seuls Karim, Quentin et Sofiane sont dépositaires. Change d’identité.', 'warn'))));
    }
    const evs = L.ev.filter(e => /^bg-/.test(e.kind) && e.id === id).slice(-8).reverse();
    return crumbs(['Bris de glace', 'bg'], [b.id]) + title(b.id, `${esc(b.account)} · ${esc(b.kind)}`, b.sealed ? tag('Scellée', 'ok') : tag('OUVERTE', 'bad')) +
      `<div class="pm-grid2">${card('Fiche', kv([['Compte', `<code>${esc(b.account)}</code>`], ['Version du secret', 'v' + b.ver], ['Emplacement', esc(b.where)], ['Dernier scellement', P.fr(b.sealedAt)], ['Dépositaires', esc((b.sealedBy || []).map(persona).join(' + '))], ['Dernier test', P.fr(b.tested)], ['Ouverture', b.opened ? `${esc(persona(b.opened.by))} le ${P.fr(b.opened.at)} — ${esc(b.opened.reason)}` : '—']]))}${card('Historique', evs.length ? `<ol class="pm-timeline">${evs.map(e => `<li><time>${P.frShort(e.t)}</time><span>${esc(AUDIT_LABEL[e.kind])}</span><small>${esc(persona(e.by))}</small></li>`).join('')}</ol>` : empty('Pas d’action récente'))}</div>` + steps.join('');
  }


  /* ---------- Découverte : comptes à privilèges trouvés hors du coffre ---------- */
  function discovered() {
    const out = [];
    const onboarded = (addr, usr) => Object.values(L.vault.accounts).some(a => same(a.user, usr) && same(a.address.split('.')[0], addr.split('.')[0]));
    for (const u of Object.values(L.ad.users)) {
      if (!u.enabled || u.sam === 'krbtgt') continue;
      const prot = P.isProtected(L, 'u:' + u.sam);
      if (u.spn.length) out.push({ id: 'ad:' + u.sam, addr: 'aurora.local', user: 'AURORA\\' + u.sam, kind: 'Compte de service (SPN)', risk: u.enc.includes('RC4') ? 'Élevée' : 'Moyenne', why: `SPN ${u.spn[0]} · mot de passe du ${P.frDate(u.pwdSet)}${u.enc.includes('RC4') ? ' · RC4 accepté' : ''}`, plat: 'win-domain', hint: 'Remplacer par un gMSA plutôt que de le confier au coffre.' });
      else if (prot && u.sam !== 'Administrator' && !/^adm-/.test(u.sam)) out.push({ id: 'ad:' + u.sam, addr: 'aurora.local', user: 'AURORA\\' + u.sam, kind: 'Membre d’un groupe protégé', risk: 'Élevée', why: [...P.memberOf(L, 'u:' + u.sam)].filter(g => P.PROTECTED.includes(g)).join(', '), plat: 'win-domain', hint: 'Vérifier le besoin, sinon retirer du groupe.' });
    }
    for (const c of Object.values(L.ad.computers)) {
      if (c.dc || c.ou === P.OU.pc) continue;
      const lp = c.laps;
      if (!lp || !lp.pwd) out.push({ id: 'local:' + c.name, addr: c.name.toLowerCase() + '.aurora.local', user: 'Administrator', kind: 'Administrateur local Windows', risk: 'Élevée', why: 'Aucune sauvegarde Windows LAPS : mot de passe probablement identique sur plusieurs serveurs.', plat: 'win-local', hint: 'Déployer Windows LAPS, ne pas intégrer au coffre.' });
    }
    for (const h of ['web01', 'bastion']) {
      const H = L.lx[h];
      for (const [path, f] of Object.entries(H.files)) {
        const m = /^\/home\/([^/]+)\/\.ssh\/authorized_keys$/.exec(path);
        if (m && f.c.trim()) out.push({ id: 'ssh:' + h + ':' + m[1], addr: h + '.aurora.local', user: m[1], kind: 'Clé SSH statique', risk: m[1] === 'ondalis' ? 'Élevée' : 'Faible', why: f.c.trim().split(/\s+/).slice(-1)[0], plat: 'linux-ssh', hint: 'Remplacer par des certificats SSH de courte durée.' });
      }
    }
    return out.filter(x => !onboarded(x.addr, x.user.replace(/^AURORA\\/, '')));
  }
  function discoveryPage() {
    const list = discovered();
    const rows = list.map(x => ({ cells: [ui.cell(`<b>${esc(x.user)}</b><br><small>${esc(x.addr)}</small>`, x.user), x.kind, ui.cell(tag(x.risk, sevKind(x.risk)), x.risk), x.why, x.hint, ui.cell(x.plat === 'win-local' || x.kind === 'Compte de service (SPN)' ? tag('Hors coffre', 'neutral') : ui.btn('Intégrer', () => { const safe = x.plat === 'linux-ssh' ? 'Linux-Prod' : 'Tier0'; const a = P.vOnboard(L, me(), { safe, platform: x.plat, address: x.addr, user: x.user.replace(/^AURORA\\/, '') }); ui.say(`Compte ${a.user}@${a.address} intégré au coffre ${safe}.`); }, 'small'))] }));
    return title('Découverte', 'Analyse de l’annuaire et des serveurs Linux : comptes à privilèges qui ne sont pas encore gérés par le coffre.', ui.btn('Relancer l’analyse', () => { P.log(L, 'vault-discovery', { by: me(), n: list.length }); ui.say(`Analyse terminée : ${list.length} compte(s) à traiter.`, 'info'); }, '', { icon: 'search' })) +
      note('Tout compte découvert n’a pas vocation à entrer dans le coffre : un compte de service se remplace par un gMSA, un administrateur local par Windows LAPS, une clé SSH statique par un certificat. Le coffre gère ce qui reste partagé.', 'info') +
      ui.table('discovery', ['Compte', 'Type', 'Risque', 'Constat', 'Traitement conseillé', ''], rows, { none: 'Aucun compte à privilèges hors gestion : bravo.', ph: 'Filtrer les découvertes…' });
  }
  /* ---------- Procédures d'exploitation ---------- */
  const RUNBOOKS = {
    emprunt: ['Emprunter un compte à double contrôle', ['Ouvre la fiche du compte et vérifie que la plateforme correspond à l’usage.', 'Clique sur « Demander l’accès » : motif précis et numéro de ticket (INC-, CHG- ou RITM-).', 'Préviens l’approbateur par le canal d’astreinte ; il valide depuis « Demandes ».', 'Emprunte dans la fenêtre de validité ; préfère « Se connecter » quand une session suffit.', 'Restitue dès la fin : sur une plateforme à usage unique, le secret change immédiatement.']],
    bris: ['Utiliser un accès d’urgence', ['Vérifie qu’aucun compte nominatif éligible ne permet d’agir (PIM, coffre).', 'Préviens Karim ; l’ouverture de l’enveloppe déclenche une alerte au SOC.', 'Saisis le motif dans la fiche, puis connecte-toi depuis une PAW, jamais depuis un poste quelconque.', 'Limite l’usage au strict nécessaire et note l’heure de chaque action.', 'Après l’incident : renouvelle le secret, rédige le rapport, fais sceller l’enveloppe par deux dépositaires, planifie le test trimestriel.']],
    tiers: ['Ouvrir un accès à un prestataire', ['Le prestataire n’a pas de compte permanent : il reçoit un accès « Utiliser » au coffre concerné.', 'Fixe une expiration (4 ou 8 heures) adossée au ticket d’intervention.', 'Active l’enregistrement sur la plateforme visée et relis la session à la clôture.', 'À la fin du contrat, retire ses droits et fais tourner tous les secrets qu’il a pu voir.']],
    rotation: ['Réconcilier un compte en échec', ['« Vérifier » échoue : quelqu’un a changé le secret hors du coffre.', 'Cherche l’auteur dans les journaux de la cible avant de réconcilier : c’est peut-être un incident.', 'Lance « Changer maintenant » : le coffre utilise le compte de réconciliation pour imposer un nouveau secret.', 'Rappelle la règle : un secret géré ne se change que par le coffre.']],
  };
  function runbooksPage(id) {
    if (id && RUNBOOKS[id]) { const [t, steps] = RUNBOOKS[id]; return crumbs(['Procédures', 'runbooks'], [t]) + title(t, 'Procédure validée par le comité de sécurité (révision décembre 2026).') + card('Étapes', `<ol class="pm-steps">${steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`); }
    return title('Procédures', 'Modes opératoires d’Aurora pour les comptes à privilèges.') + `<div class="pm-envelopes">${Object.entries(RUNBOOKS).map(([k, [t, steps]]) => `<article class="pm-envelope"><header>${icon('list')}<b>${esc(t)}</b></header><p>${steps.length} étapes</p>${ui.btn('Lire', () => go('runbooks/' + k), 'small')}</article>`).join('')}</div>`;
  }

  /* ---------- Audit et rapports ---------- */
  function auditPage() {
    const rows = L.ev.filter(e => /^(vault|bg)-/.test(e.kind)).slice().reverse().map(e => ({ cells: [ui.cell(P.fr(e.t), null, e.t), esc(persona(e.by || e.who || 'système')), AUDIT_LABEL[e.kind] || e.kind, esc(e.account || e.safe || e.id || e.platform || ''), esc([e.req && 'demande ' + e.req, e.ver && 'v' + e.ver, e.why, e.perms, e.until && 'jusqu’au ' + P.frShort(e.until)].filter(Boolean).join(' · '))] }));
    return title('Journal d’audit', 'Toutes les actions sur les coffres, inaltérables et exportées vers le SIEM.') + ui.table('audit', ['Date', 'Acteur', 'Action', 'Objet', 'Détail'], rows, { none: 'Aucune action enregistrée depuis l’ouverture de la session.', ph: 'Filtrer le journal…', sort: 0 });
  }
  function reportsPage() {
    const accs = Object.values(L.vault.accounts);
    const late = accs.filter(a => L.now > nextDue(L, a));
    const third = Object.values(L.vault.safes).flatMap(s => s.members.filter(m => m.who === 'u:ondalis').map(m => ({ s, m })));
    const unrec = Object.values(L.vault.platforms).filter(p => !p.record);
    return title('Rapports', 'Indicateurs suivis par le comité de sécurité.') +
      `<div class="pm-metrics">${metric('Comptes conformes', accs.length - late.length + ' / ' + accs.length, 'rotation dans les délais', late.length ? 'warn' : 'ok')}${metric('Accès tiers permanents', third.filter(x => x.m.until == null).length, '', third.some(x => x.m.until == null) ? 'bad' : 'ok')}${metric('Plateformes sans enregistrement', unrec.length, '', unrec.length ? 'warn' : 'ok')}${metric('Enveloppes testées < 90 j', Object.values(L.vault.bg).filter(b => L.now - b.tested < 90 * DAY).length + ' / ' + Object.keys(L.vault.bg).length)}</div>` +
      card('Rotations en retard', ui.table('rep-late', ['Compte', 'Coffre', 'Dernière rotation', 'Retard'], late.map(a => ({ cells: [a.user + '@' + a.address, a.safe, P.frDate(a.rotated), ui.cell(Math.floor((L.now - nextDue(L, a)) / DAY) + ' j', null, L.now - nextDue(L, a))] })), { filter: false, none: 'Aucune rotation en retard.' })) +
      card('Accès des tiers', ui.table('rep-third', ['Coffre', 'Droits', 'Expiration'], third.map(x => ({ cells: [x.s.name, x.m.perms.map(p => PERMLABEL[p]).join(', '), x.m.until == null ? 'Permanent' : P.fr(x.m.until)] })), { filter: false, none: 'Aucun accès tiers.' }));
  }

  ui.paint();
  return { go: r => { ui.notice = null; route = r || 'dashboard'; ui.modal = null; ui.paint(); }, destroy: () => ui.destroy() };
};

/* =====================================================================
   MICROSOFT ENTRA — Privileged Identity Management
   ===================================================================== */
const PIMNAV = [
  ['Tâches', [['myroles', 'Mes rôles'], ['myrequests', 'Mes demandes'], ['approvals', 'Approuver les demandes'], ['reviewme', 'Revoir l’accès']]],
  ['Gérer', [['roles', 'Rôles'], ['assignments', 'Attributions'], ['alerts', 'Alertes'], ['reviews', 'Revues d’accès'], ['insights', 'Découverte et insights'], ['settings', 'Paramètres']]],
  ['Activité', [['audit-pim', 'Historique des ressources']]],
];
const PERSONA_PIM = () => [P.ID.q, P.ID.s, P.ID.k, P.ID.h, P.ID.o];
const RECUR = [['once', 'Une fois', 'Une fois'], ['weekly', 'Hebdomadaire', 'weekly / 1'], ['monthly', 'Mensuelle', 'absoluteMonthly / 1'], ['quarterly', 'Trimestrielle', 'absoluteMonthly / 3'], ['semi', 'Semestrielle', 'absoluteMonthly / 6'], ['yearly', 'Annuelle', 'absoluteMonthly / 12']];
const ROLE_DESC = {
  '62e90394-69f5-4237-9190-012177145e10': ['Peut gérer tous les aspects de Microsoft Entra ID et des services Microsoft qui utilisent les identités Microsoft Entra.', 'Rôle de contrôle du locataire : réservez-le aux comptes d’urgence et à une élévation juste à temps.'],
  'e8611ab8-c189-46e8-94e1-60213ab1f814': ['Peut gérer les attributions de rôles dans Microsoft Entra ID et tous les aspects de Privileged Identity Management.', 'Celui qui détient ce rôle peut s’attribuer n’importe quel autre rôle : à traiter comme Administrateur général.'],
  '7be44c8a-adaf-4e2a-84d6-ab2649e08a13': ['Peut accéder pour afficher, définir et réinitialiser les informations des méthodes d’authentification de tout utilisateur (administrateur ou non).', 'Peut prendre le contrôle d’un compte administrateur en remplaçant sa méthode MFA.'],
  '194ae4cb-b126-40b2-bd5b-6091b380977d': ['Peut lire les informations et rapports de sécurité, et gérer la configuration dans Microsoft Entra ID et Office 365.', 'Modifie les stratégies de sécurité : élévation juste à temps recommandée.'],
  'b1be1c3e-b65d-4f19-8427-f6fa0d97feb9': ['Peut gérer les fonctionnalités d’accès conditionnel.', 'Une stratégie mal réglée peut bloquer tout le locataire : les comptes d’urgence en sont exclus.'],
  'fe930be7-5e62-47db-91af-98c3a49a38b1': ['Peut gérer tous les aspects des utilisateurs et des groupes, y compris la réinitialisation des mots de passe de certains administrateurs.', ''],
  '729827e3-9c14-49f7-bb1b-9608f156bbb8': ['Peut réinitialiser les mots de passe des non-administrateurs et des administrateurs du support technique.', 'Rôle du Service Desk.'],
  '3a2c62db-5318-420d-8d74-23affee5d9d5': ['Peut gérer tous les aspects du produit Intune.', ''],
  '29232cdf-9323-42fd-ade2-1d097af3e4de': ['Peut gérer tous les aspects du produit Exchange.', ''],
  'f2ef992c-3afb-46b9-b7cf-a126ee74c451': ['Peut lire tout ce qu’un administrateur général peut lire, sans pouvoir rien modifier.', 'Utile pour les audits et le support de niveau 3.'],
  '5d6b6bb7-de71-4623-b4af-96380a352509': ['Peut lire les informations et rapports de sécurité dans Microsoft Entra ID et Office 365.', ''],
};
P.ROLE_DESC = ROLE_DESC;
function pimAlerts(L) {
  const out = [];
  const ga = L.entra.assign.filter(a => a.roleId === P.GA && (a.end == null || a.end > L.now));
  const gaPeople = uniq(ga.map(a => a.principalId));
  if (gaPeople.length >= 5) out.push({ sev: 'Élevée', t: 'Il y a trop d’administrateurs généraux', d: `${gaPeople.length} comptes disposent du rôle Administrateur général. Microsoft recommande moins de 5 administrateurs généraux.`, fix: 'roles', n: gaPeople.length });
  const outside = L.entra.assign.filter(a => a.via === 'direct' && a.kind === 'active' && a.end == null && ![P.ID.u1, P.ID.u2].includes(a.principalId));
  if (outside.length) out.push({ sev: 'Élevée', t: 'Des rôles sont attribués en dehors de Privileged Identity Management', d: `${outside.length} attribution(s) active(s) permanente(s) ont été créées directement, sans passer par PIM.`, fix: 'assignments', n: outside.length });
  const noMfa = Object.keys(P.ROLES).filter(r => !L.entra.settings[r].mfa && L.entra.assign.some(a => a.roleId === r && a.kind === 'eligible'));
  if (noMfa.length) out.push({ sev: 'Moyenne', t: 'Les rôles n’exigent pas l’authentification multifacteur pour l’activation', d: noMfa.map(P.roleFr).join(', '), fix: 'settings', n: noMfa.length });
  const stale = L.entra.assign.filter(a => a.kind === 'active' && a.end == null && L.entra.users[a.principalId] && L.entra.users[a.principalId].lastSignIn < -30 * DAY && ![P.ID.u1, P.ID.u2].includes(a.principalId));
  if (stale.length) out.push({ sev: 'Faible', t: 'Les administrateurs n’utilisent pas leurs rôles privilégiés', d: `${stale.length} administrateur(s) sans connexion depuis plus de 30 jours.`, fix: 'assignments', n: stale.length });
  return out;
}
P.pimAlerts = pimAlerts;

P.mountPim = function (el, ctx) {
  const L = ctx.L, E = L.entra;
  let route = L.ui.pim || 'overview';
  let tab = { role: 'eligible', mine: 'eligible', set: 'activation' };
  let mfaOk = false;
  const me = () => E.me;
  const U = id => E.users[id] || { name: id, upn: id };
  const go = r => { route = r || 'overview'; L.ui.pim = route; L.ui.route = route; ctx.setUrl('https://entra.microsoft.com/#view/Microsoft_Azure_PIMCommon/' + route); ui.modal = null; };
  const ui = shell(el, ctx, 'pm-entra', render);
  ui.onPersona = v => { E.me = v; mfaOk = false; P.log(L, 'pim-persona', { who: v }); ui.say(`Connecté en tant que ${U(v).upn}.`, 'info'); };
  const crumbs = (...xs) => `<nav class="pm-crumbs" aria-label="Fil d’Ariane">${[['Accueil', 'overview'], ['Privileged Identity Management', 'overview'], ...xs].map(([l, r], i, a) => (r && i < a.length - 1 ? ui.link(l, () => go(r)) : `<span>${esc(l)}</span>`)).join('<i>›</i>')}</nav>`;
  const head = (t, sub = '', cmds = '') => `<div class="pm-bladehead"><h2>${esc(t)}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${cmds ? `<div class="pm-cmdbar" role="toolbar" aria-label="Barre de commandes">${cmds}</div>` : ''}`;
  const roleLink = r => ui.link(P.roleFr(r), () => go('role/' + r));
  const dur = a => (a.end == null ? 'Permanent' : P.fr(a.end));

  function render() {
    const [page, arg] = [route.split('/')[0], route.split('/').slice(1).join('/')];
    const nav = `<div class="pm-blade-menu"><p class="pm-blade-title">Privileged Identity Management | Rôles Microsoft Entra</p><ul>${['overview', 'Vue d’ensemble'].length ? `<li>${ui.btn('Vue d’ensemble', () => go('overview'), page === 'overview' ? 'nav pm-on' : 'nav', { icon: 'home' })}</li>` : ''}${PIMNAV.map(([g, items]) => `<li class="pm-navgroup">${esc(g)}</li>${items.map(([r, l]) => `<li>${ui.btn(l, () => go(r), page === r || (r === 'roles' && ['role', 'assign'].includes(page)) || (r === 'settings' && page === 'settings') || (r === 'reviews' && ['review', 'review-new'].includes(page)) ? 'nav pm-on' : 'nav', { icon: { myroles: 'role', myrequests: 'req', approvals: 'check', reviewme: 'list', roles: 'role', assignments: 'user', alerts: 'alert', reviews: 'list', insights: 'search', settings: 'gear', 'audit-pim': 'hist' }[r] })}</li>`).join('')}`).join('')}</ul></div>`;
    const pend = E.requests.filter(r => r.status === 'PendingApproval' && E.settings[r.roleId].approvers.includes(me()) && r.principalId !== me()).length;
    const top = `<header class="pm-etop"><div class="pm-ebrand"><span class="pm-waffle" aria-hidden="true">⋮⋮⋮</span><b>Centre d’administration Microsoft Entra</b></div><div class="pm-topsearch">${icon('search')}<input placeholder="Rechercher des ressources, des services et des documents" aria-label="Recherche" readonly></div><div class="pm-topright"><span class="pm-bell" title="Notifications">${icon('bell')}${pend ? `<b>${pend}</b>` : ''}</span><label class="pm-persona">${icon('user')}<select data-persona aria-label="Compte connecté">${PERSONA_PIM().map(id => `<option value="${id}"${id === me() ? ' selected' : ''}>${esc(U(id).upn)}</option>`).join('')}</select></label></div></header>`;
    const notice = ui.notice ? `<div class="pm-notice pm-n-${ui.notice.kind}" role="status" aria-live="polite">${esc(ui.notice.msg)}${ui.btn('', () => { ui.notice = null; }, 'icon', { icon: 'stop', aria: 'Masquer la notification' })}</div>` : '';
    let body;
    switch (page) {
      case 'myroles': body = myRoles(); break;
      case 'myrequests': body = myRequests(); break;
      case 'approvals': body = approvals(); break;
      case 'reviewme': body = reviewMe(); break;
      case 'roles': body = roles(); break;
      case 'role': body = rolePage(arg); break;
      case 'assign': body = assignPage(arg); break;
      case 'assignments': body = assignments(); break;
      case 'alerts': body = alerts(); break;
      case 'reviews': body = reviews(); break;
      case 'review-new': body = reviewNew(); break;
      case 'review': body = reviewPage(arg); break;
      case 'settings': body = arg ? settingsPage(arg) : settingsList(); break;
      case 'audit-pim': body = audit(); break;
      case 'insights': body = insights(); break;
      default: body = overview();
    }
    return `${top}<div class="pm-layout">${nav}<main class="pm-main">${notice}${body}</main></div>`;
  }

  function overview() {
    const al = pimAlerts(L);
    const elig = E.assign.filter(a => a.kind === 'eligible' && (a.end == null || a.end > L.now));
    const perm = E.assign.filter(a => a.kind === 'active' && a.end == null);
    const pend = E.requests.filter(r => r.status === 'PendingApproval');
    const byRole = Object.keys(P.ROLES).map(r => [r, E.assign.filter(a => a.roleId === r && (a.end == null || a.end > L.now)).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...byRole.map(x => x[1]));
    return crumbs(['Vue d’ensemble']) + head('Vue d’ensemble', 'Rôles Microsoft Entra · locataire aurorasport.onmicrosoft.com') +
      `<div class="pm-metrics">${metric('Attributions éligibles', elig.length)}${metric('Attributions actives permanentes', perm.length, 'dont ' + perm.filter(a => [P.ID.u1, P.ID.u2].includes(a.principalId)).length + ' comptes d’urgence', perm.length > 3 ? 'warn' : 'ok')}${metric('Demandes en attente', pend.length, '', pend.length ? 'info' : '')}${metric('Alertes', al.length, '', al.length ? 'bad' : 'ok')}</div>` +
      `<div class="pm-grid2">${card('Attributions par rôle', `<ul class="pm-bars">${byRole.map(([r, n]) => `<li><span>${roleLink(r)}</span><div class="pm-bar"><i style="width:${Math.round(100 * n / max)}%"></i></div><b>${n}</b></li>`).join('')}</ul>`)}${card('Alertes', al.length ? `<ul class="pm-findings">${al.map(a => `<li>${tag(a.sev, sevKind(a.sev))}<div><b>${esc(a.t)}</b><p>${esc(a.d)}</p></div>${ui.btn('Corriger', () => go(a.fix), 'small')}</li>`).join('')}</ul>` : empty('Aucune alerte', 'La configuration suit les recommandations.'))}</div>`;
  }
  /* ---------- Mes rôles et activation ---------- */
  function myRoles() {
    const t = tab.mine;
    const tabs = [['eligible', 'Attributions éligibles'], ['active', 'Attributions actives'], ['expired', 'Attributions expirées']].map(([k, l]) => ui.btn(l, () => { tab.mine = k; }, k === t ? 'tab pm-on' : 'tab', { pressed: k === t })).join('');
    const mine = E.assign.filter(a => a.principalId === me());
    let rows;
    if (t === 'eligible') rows = mine.filter(a => a.kind === 'eligible' && (a.end == null || a.end > L.now)).map(a => ({ cells: [ui.cell(roleLink(a.roleId), P.roleFr(a.roleId)), 'Annuaire', 'Direct', P.fr(a.start), dur(a), ui.cell(ui.btn('Activer', () => activateModal(a.roleId), 'small primary'))] }));
    else if (t === 'active') rows = mine.filter(a => a.kind === 'active' && (a.end == null || a.end > L.now)).map(a => ({ cells: [ui.cell(roleLink(a.roleId), P.roleFr(a.roleId)), 'Annuaire', a.end == null ? 'Permanent' : 'Activé', P.fr(a.start), dur(a), ui.cell(a.end != null ? ui.btn('Désactiver', () => { P.removeAssign(L, me(), a.roleId, 'active', me()); ui.say(`Rôle ${P.roleFr(a.roleId)} désactivé.`); }, 'small') : '')] }));
    else rows = mine.filter(a => a.end != null && a.end <= L.now).map(a => ({ cells: [P.roleFr(a.roleId), 'Annuaire', a.kind === 'eligible' ? 'Éligible' : 'Activé', P.fr(a.start), P.fr(a.end), ''] }));
    return crumbs(['Mes rôles']) + head('Mes rôles | Rôles Microsoft Entra', `Connecté en tant que <b>${esc(U(me()).upn)}</b>`) + `<div class="pm-tabs" role="toolbar" aria-label="Type d’attribution">${tabs}</div>` +
      ui.table('mine-' + t, ['Rôle', 'Étendue', 'Appartenance', 'Heure de début', 'Heure de fin', 'Action'], rows, { none: t === 'eligible' ? 'Vous n’avez aucune attribution éligible.' : 'Aucune attribution.', filter: false });
  }
  function activateModal(roleId) {
    const s = E.settings[roleId];
    const maxH = Math.max(1, Math.floor(P.isoDur(s.maxDur) / HOUR));
    ui.open('Activer – ' + P.roleFr(roleId), () => (s.mfa && !mfaOk ? note('Vérification supplémentaire requise. Cliquez pour continuer.', 'warn') + ui.btn('Vérifiez votre identité', () => { mfaOk = true; P.log(L, 'pim-mfa', { who: me() }); }, 'primary', { icon: 'key' }) :
      ui.form(
        ui.field('Durée (heures)', ui.select('h', Array.from({ length: maxH }, (_, i) => [String(i + 1), String(i + 1)]), String(Math.min(2, maxH))), `Maximum autorisé : ${maxH} h.`) +
        (s.justif ? ui.field('Raison', ui.area('just', '', 'Pourquoi avez-vous besoin de ce rôle ?'), '', true) : '') +
        (s.ticket ? ui.field('Système de tickets', ui.input('sys', 'ServiceNow')) + ui.field('Numéro de ticket', ui.input('ticket', '', { ph: 'INC-48213' })) : '') +
        (s.approval ? note('Ce rôle nécessite une approbation. Votre demande sera envoyée à : ' + esc(s.approvers.map(id => U(id).name).join(', ')), 'info') : ''),
        'Activer', d => {
          const r = P.activate(L, me(), roleId, Number(d.h) * HOUR, d.just, d.ticket, mfaOk || !s.mfa);
          if (r.err) throw new Error(r.msg);
          ui.modal = null; ui.say(r.req.status === 'PendingApproval' ? 'Votre demande est en attente d’approbation.' : `Rôle ${P.roleFr(roleId)} activé jusqu’à ${P.fr(L.now + Number(d.h) * HOUR)}.`);
        }, { cancel: ui.close })));
  }
  function myRequests() {
    const rows = E.requests.filter(r => r.principalId === me()).slice().reverse().map(r => ({ cells: [P.roleFr(r.roleId), 'Activation', P.fr(r.created), r.justification, ui.cell(tag(r.status === 'PendingApproval' ? 'En attente d’approbation' : r.status === 'Denied' ? 'Refusée' : 'Approuvée', r.status === 'Denied' ? 'bad' : r.status === 'PendingApproval' ? 'warn' : 'ok')), ui.cell(r.status === 'PendingApproval' ? ui.btn('Annuler', () => { r.status = 'Canceled'; P.log(L, 'pim-cancel', { id: r.id }); }, 'small') : '')] }));
    return crumbs(['Mes demandes']) + head('Mes demandes') + ui.table('myreq', ['Rôle', 'Type de demande', 'Heure de la demande', 'Raison', 'État', 'Action'], rows, { none: 'Aucune demande.', filter: false });
  }
  function approvals() {
    const list = E.requests.filter(r => r.status === 'PendingApproval' && E.settings[r.roleId].approvers.includes(me()) && r.principalId !== me());
    const rows = list.map(r => ({ cells: [U(r.principalId).name, P.roleFr(r.roleId), P.durLabel(r.mins), r.justification, r.ticket || '—', P.fr(r.created), ui.cell(ui.btn('Approuver', () => decide(r, true), 'small primary') + ui.btn('Refuser', () => decide(r, false), 'small danger'))] }));
    const others = E.requests.filter(r => r.status === 'PendingApproval' && !list.includes(r));
    return crumbs(['Approuver les demandes']) + head('Approuver les demandes', `Demandes d’activation que <b>${esc(U(me()).name)}</b> peut approuver.`) +
      ui.table('appr', ['Demandeur', 'Rôle', 'Durée', 'Raison', 'Ticket', 'Heure de la demande', 'Action'], rows, { none: 'Aucune demande en attente pour vous.', filter: false }) +
      (others.length ? note(`${others.length} autre(s) demande(s) en attente relèvent d’autres approbateurs.`, 'info') : '');
  }
  function decide(r, ok) {
    ui.open((ok ? 'Approuver' : 'Refuser') + ' la demande', () => kv([['Demandeur', esc(U(r.principalId).upn)], ['Rôle', esc(P.roleFr(r.roleId))], ['Durée', P.durLabel(r.mins)], ['Raison', esc(r.justification)], ['Ticket', esc(r.ticket || '—')], ['Demandée', P.fr(r.created)]]) +
      ui.form(ui.field('Justification', ui.area('note', '', ok ? 'Intervention vérifiée…' : 'Motif du refus'), 'Obligatoire.', true), ok ? 'Approuver' : 'Refuser', d => {
        const res = P.decide(L, r.id, me(), ok, d.note);
        if (res.err) throw new Error(res.err);
        ui.modal = null; ui.say(ok ? 'Demande approuvée : le rôle est actif pour le demandeur.' : 'Demande refusée.');
      }, { cancel: ui.close }));
  }
  /* ---------- Rôles et attributions ---------- */
  function roles() {
    const rows = Object.keys(P.ROLES).map(r => { const el = P.eligible(L, r).length, ac = P.active(L, r).length, pm = P.permanentActive(L, r).length; return { cells: [ui.cell(roleLink(r), P.roleFr(r)), ui.cell(String(el), null, el), ui.cell(String(ac), null, ac), ui.cell(pm ? tag(pm + ' permanente(s)', r === P.GA && pm > 2 ? 'bad' : 'warn') : '0', String(pm), pm), ui.cell(ui.link('Paramètres', () => go('settings/' + r)))] }; });
    return crumbs(['Rôles']) + head('Rôles', 'Sélectionnez un rôle pour gérer ses attributions.') + ui.table('roles', ['Rôle', 'Éligibles', 'Actives', 'Permanentes', ''], rows, { ph: 'Rechercher par nom de rôle', sort: 2 });
  }
  function rolePage(r) {
    if (!P.ROLES[r]) return empty('Rôle introuvable');
    const t = tab.role;
    const tabs = [['eligible', 'Attributions éligibles'], ['active', 'Attributions actives'], ['expired', 'Attributions expirées']].map(([k, l]) => ui.btn(l, () => { tab.role = k; }, k === t ? 'tab pm-on' : 'tab', { pressed: k === t })).join('');
    const list = E.assign.filter(a => a.roleId === r && (t === 'expired' ? a.end != null && a.end <= L.now : a.kind === t && (a.end == null || a.end > L.now)));
    const rows = list.map(a => ({ cells: [U(a.principalId).name, U(a.principalId).upn, a.via === 'direct' ? 'Direct (hors PIM)' : 'Direct', P.fr(a.start), dur(a), ui.cell(t !== 'expired' ? ui.btn('Supprimer', () => removeModal(a), 'small danger') : '')] }));
    return crumbs(['Rôles', 'roles'], [P.roleFr(r)]) + head(P.roleFr(r) + ' | Attributions', `<code>${esc(P.roleName(r))}</code> · ${esc(r)}`, ui.btn('Ajouter des attributions', () => go('assign/' + r), 'cmd', { icon: 'plus' }) + ui.btn('Paramètres', () => go('settings/' + r), 'cmd', { icon: 'gear' }) + ui.btn('Actualiser', () => {}, 'cmd', { icon: 'hist' })) +
      (ROLE_DESC[r] ? note(`<b>Description :</b> ${esc(ROLE_DESC[r][0])}${ROLE_DESC[r][1] ? '<br><b>À retenir :</b> ' + esc(ROLE_DESC[r][1]) : ''}`, P.ROLES[r] && [P.GA, P.PRA, '7be44c8a-adaf-4e2a-84d6-ab2649e08a13'].includes(r) ? 'warn' : 'info') : '') + `<div class="pm-tabs" role="toolbar" aria-label="Type d’attribution">${tabs}</div>` + ui.table('role-' + r + t, ['Nom', 'Principal', 'Type', 'Heure de début', 'Heure de fin', 'Action'], rows, { none: 'Aucune attribution.' });
  }
  function removeModal(a) {
    ui.open('Supprimer l’attribution', () => `<p>Supprimer l’attribution <b>${a.kind === 'eligible' ? 'éligible' : 'active'}</b> du rôle <b>${esc(P.roleFr(a.roleId))}</b> pour <b>${esc(U(a.principalId).name)}</b> ?</p>` + (a.principalId === P.ID.u1 || a.principalId === P.ID.u2 ? note('Attention : compte d’accès d’urgence. Sans lui, une erreur d’accès conditionnel peut bloquer tout le monde.', 'bad') : '') +
      `<div class="pm-actions">${ui.btn('Oui', () => { P.removeAssign(L, a.principalId, a.roleId, a.kind, me()); ui.modal = null; ui.say('Attribution supprimée.'); }, 'danger')}${ui.btn('Non', ui.close, 'quiet')}</div>`);
  }
  function assignPage(r) {
    const s = E.settings[r];
    const durOpts = [['perm', 'Attribution permanente'], ['30', '30 jours'], ['90', '90 jours'], ['180', '180 jours'], ['365', '1 an']];
    return crumbs(['Rôles', 'roles'], [P.roleFr(r), 'role/' + r], ['Ajouter des attributions']) + head('Ajouter des attributions', 'Privileged Identity Management | Rôles Microsoft Entra') +
      card('Appartenance et paramètres', ui.form(
        ui.field('Rôle', `<input value="${esc(P.roleFr(r))}" readonly aria-readonly="true">`) +
        ui.field('Membre', ui.select('pid', [['', 'Aucun membre sélectionné'], ...Object.values(E.users).map(u => [u.id, u.name + ' — ' + u.upn])], '')) +
        `<fieldset class="pm-fieldset pm-wide"><legend>Type d’attribution</legend>${ui.radio('kind', 'eligible', 'Éligible', true)}${ui.radio('kind', 'active', 'Active', false)}</fieldset>` +
        ui.field('Durée', ui.select('dur', durOpts, '180'), `Éligible permanente : ${s.permElig ? 'autorisée' : 'interdite'} · Active permanente : ${s.permActive ? 'autorisée' : 'interdite'}.`) +
        ui.field('Justification', ui.area('just', '', 'Motif de l’attribution'), s.activeJustif ? 'Obligatoire pour une attribution active.' : '', true),
        'Attribuer', d => {
          if (!d.pid) throw new Error('Sélectionnez un membre.');
          const perm = d.dur === 'perm';
          if (d.kind === 'eligible' && perm && !s.permElig) throw new Error('La stratégie du rôle interdit les attributions éligibles permanentes.');
          if (d.kind === 'active' && perm && !s.permActive) throw new Error('La stratégie du rôle interdit les attributions actives permanentes.');
          if (d.kind === 'active' && s.activeJustif && !d.just.trim()) throw new Error('Une justification est requise.');
          if (!perm && Number(d.dur) * DAY > P.isoDur(d.kind === 'eligible' ? s.eligMax : s.activeMax)) throw new Error('La durée dépasse le maximum autorisé par la stratégie.');
          P.addAssign(L, d.pid, r, d.kind, perm ? null : L.now + Number(d.dur) * DAY, d.just, me());
          ui.say(`Attribution ${d.kind === 'eligible' ? 'éligible' : 'active'} ajoutée pour ${U(d.pid).name}.`); go('role/' + r);
        }, { cancel: () => go('role/' + r) }));
  }
  function assignments() {
    const rows = E.assign.filter(a => a.end == null || a.end > L.now).map(a => ({ cls: a.via === 'direct' && a.kind === 'active' ? 'pm-late' : '', cells: [U(a.principalId).name, ui.cell(roleLink(a.roleId), P.roleFr(a.roleId)), a.kind === 'eligible' ? 'Éligible' : 'Active', a.via === 'direct' ? tag('Hors PIM', 'warn') : 'PIM', dur(a)] }));
    return crumbs(['Attributions']) + head('Attributions', 'Toutes les attributions de rôles de l’annuaire.') + ui.table('allassign', ['Membre', 'Rôle', 'État', 'Origine', 'Fin'], rows, { ph: 'Rechercher un membre ou un rôle' });
  }
  function alerts() {
    const al = pimAlerts(L);
    return crumbs(['Alertes']) + head('Alertes', 'Évaluées en continu sur la configuration réelle.') + ui.table('alerts', ['Alerte', 'Gravité', 'Éléments concernés', ''], al.map(a => ({ cells: [ui.cell(`<b>${esc(a.t)}</b><br><small>${esc(a.d)}</small>`, a.t), ui.cell(tag(a.sev, sevKind(a.sev)), a.sev), String(a.n), ui.cell(ui.btn('Corriger', () => go(a.fix), 'small'))] })), { filter: false, none: 'Aucune alerte active.' });
  }

  /* ---------- Découverte et insights ---------- */
  function insights() {
    const ga = uniq(E.assign.filter(a => a.roleId === P.GA && (a.end == null || a.end > L.now)).map(a => a.principalId));
    const standing = E.assign.filter(a => a.kind === 'active' && a.end == null && ![P.ID.u1, P.ID.u2].includes(a.principalId));
    const noMfaAdmins = uniq(E.assign.filter(a => a.end == null || a.end > L.now).map(a => a.principalId)).filter(id => U(id).methods && !U(id).methods.includes('fido2'));
    const sec = (t, n, txt, rows, action) => card(t, `<div class="pm-insight"><strong>${n}</strong><p>${esc(txt)}</p></div>${rows}${action || ''}`);
    return crumbs(['Découverte et insights']) + head('Découverte et insights', 'Recommandations calculées sur les attributions du locataire.') +
      sec('Réduire le nombre d’administrateurs généraux', ga.length, 'Comptes disposant du rôle Administrateur général, quelle que soit la forme de l’attribution. Objectif : moins de 5, dont les deux comptes d’urgence.', `<ul class="pm-plain">${ga.map(id => `<li>${esc(U(id).name)} <small>${esc(U(id).upn)}</small> ${E.assign.some(a => a.principalId === id && a.roleId === P.GA && a.kind === 'eligible') ? tag('Éligible', 'ok') : tag('Active', 'warn')}</li>`).join('')}</ul>`, ui.btn('Gérer le rôle', () => go('role/' + P.GA), 'small')) +
      sec('Éliminer l’accès permanent', standing.length, 'Attributions actives sans date de fin, hors comptes d’urgence. Chacune est une session administrateur prête à être volée.', `<ul class="pm-plain">${standing.map(a => `<li>${esc(U(a.principalId).name)} — ${esc(P.roleFr(a.roleId))} ${a.via === 'direct' ? tag('Hors PIM', 'warn') : ''}</li>`).join('') || '<li>Aucune</li>'}</ul>`, ui.btn('Voir les attributions', () => go('assignments'), 'small')) +
      sec('Méthodes d’authentification des administrateurs', noMfaAdmins.length, 'Titulaires de rôles sans clé de sécurité FIDO2 enregistrée : préférer une méthode résistante à l’hameçonnage.', `<ul class="pm-plain">${noMfaAdmins.map(id => `<li>${esc(U(id).name)} <small>${esc((U(id).methods || []).join(', '))}</small></li>`).join('') || '<li>Tous les titulaires ont une clé FIDO2.</li>'}</ul>`);
  }

  /* ---------- Paramètres des rôles ---------- */
  function settingsList() {
    return crumbs(['Paramètres']) + head('Paramètres', 'Paramètres d’activation, d’attribution et de notification par rôle.') + ui.table('settings', ['Rôle', 'Durée max d’activation', 'MFA', 'Approbation', 'Modifié'], Object.keys(P.ROLES).map(r => { const s = E.settings[r]; return { cells: [ui.cell(ui.link(P.roleFr(r), () => go('settings/' + r)), P.roleFr(r)), P.durLabel(P.isoDur(s.maxDur)), s.mfa ? 'Oui' : 'Non', s.approval ? tag('Oui', 'ok') : 'Non', s.modified ? P.frShort(s.modified) : 'Par défaut'] }; }), { ph: 'Rechercher par nom de rôle' });
  }
  function settingsPage(r) {
    const s = E.settings[r];
    if (!s) return empty('Rôle introuvable');
    const editing = tab.edit === r;
    const t = tab.set;
    const tabs = [['activation', 'Activation'], ['assignment', 'Attribution'], ['notification', 'Notification']].map(([k, l]) => ui.btn(l, () => { tab.set = k; }, k === t ? 'tab pm-on' : 'tab', { pressed: k === t })).join('');
    if (!editing) {
      const yes = v => (v ? 'Oui' : 'Non');
      return crumbs(['Paramètres', 'settings'], [P.roleFr(r)]) + head('Détails du paramètre de rôle – ' + P.roleFr(r), '', ui.btn('Modifier', () => { tab.edit = r; }, 'cmd', { icon: 'gear' })) +
        card('Activation', kv([['Durée maximale d’activation (heures)', String(P.isoDur(s.maxDur) / HOUR)], ['À l’activation, exiger', s.mfa ? 'Authentification multifacteur Microsoft Entra' : 'Aucun'], ['Exiger une justification lors de l’activation', yes(s.justif)], ['Exiger des informations sur le ticket lors de l’activation', yes(s.ticket)], ['Exiger une approbation pour activer', yes(s.approval)], ['Approbateurs', esc(s.approvers.map(id => U(id).name).join(', ') || 'Aucun')]])) +
        card('Attribution', kv([['Autoriser l’attribution éligible permanente', yes(s.permElig)], ['Faire expirer les attributions éligibles après', s.permElig ? '—' : P.durLabel(P.isoDur(s.eligMax))], ['Autoriser l’attribution active permanente', yes(s.permActive)], ['Faire expirer les attributions actives après', s.permActive ? '—' : P.durLabel(P.isoDur(s.activeMax))], ['Exiger l’authentification multifacteur sur l’attribution active', yes(s.activeMfa)], ['Exiger une justification sur l’attribution active', yes(s.activeJustif)]])) +
        card('Notification', kv([['Envoyer des notifications lorsque des membres sont activés', yes(s.notifyAdmins)]]));
    }
    let fields = '';
    if (t === 'activation') fields = ui.field('Durée maximale d’activation (heures)', ui.select('maxH', Array.from({ length: 24 }, (_, i) => [String(i + 1), String(i + 1)]), String(P.isoDur(s.maxDur) / HOUR))) +
      `<fieldset class="pm-fieldset pm-wide"><legend>À l’activation, exiger</legend>${ui.radio('mfa', 'none', 'Aucun', !s.mfa)}${ui.radio('mfa', 'mfa', 'Authentification multifacteur Microsoft Entra', s.mfa)}</fieldset>` +
      `<fieldset class="pm-fieldset pm-wide"><legend>Exigences</legend>${ui.check('justif', '1', 'Exiger une justification lors de l’activation', s.justif)}${ui.check('ticket', '1', 'Exiger des informations sur le ticket lors de l’activation', s.ticket)}${ui.check('approval', '1', 'Exiger une approbation pour activer', s.approval)}</fieldset>` +
      `<fieldset class="pm-fieldset pm-wide"><legend>Sélectionner des approbateurs</legend>${Object.values(E.users).filter(u => !/urgence/.test(u.upn)).map(u => ui.check('approvers', u.id, u.name + ' — ' + u.upn, s.approvers.includes(u.id))).join('')}</fieldset>`;
    else if (t === 'assignment') fields = `<fieldset class="pm-fieldset pm-wide"><legend>Attributions éligibles</legend>${ui.check('permElig', '1', 'Autoriser l’attribution éligible permanente', s.permElig)}${ui.field('Faire expirer les attributions éligibles après', ui.select('eligMax', [['P15D', '15 jours'], ['P30D', '1 mois'], ['P90D', '3 mois'], ['P180D', '6 mois'], ['P365D', '1 an']], s.eligMax))}</fieldset>` +
      `<fieldset class="pm-fieldset pm-wide"><legend>Attributions actives</legend>${ui.check('permActive', '1', 'Autoriser l’attribution active permanente', s.permActive)}${ui.field('Faire expirer les attributions actives après', ui.select('activeMax', [['P15D', '15 jours'], ['P30D', '1 mois'], ['P90D', '3 mois'], ['P180D', '6 mois'], ['P365D', '1 an']], s.activeMax))}${ui.check('activeMfa', '1', 'Exiger l’authentification multifacteur sur l’attribution active', s.activeMfa)}${ui.check('activeJustif', '1', 'Exiger une justification sur l’attribution active', s.activeJustif)}</fieldset>`;
    else fields = `<fieldset class="pm-fieldset pm-wide"><legend>Envoyer des notifications lorsque des membres sont activés</legend>${ui.check('notifyAdmins', '1', 'Destinataires par défaut : administrateurs', s.notifyAdmins)}</fieldset>`;
    return crumbs(['Paramètres', 'settings'], [P.roleFr(r), 'settings/' + r], ['Modifier']) + head('Modifier le paramètre de rôle – ' + P.roleFr(r)) + `<div class="pm-tabs" role="toolbar" aria-label="Section">${tabs}</div>` +
      card(t === 'activation' ? 'Activation' : t === 'assignment' ? 'Attribution' : 'Notification', ui.form(fields, 'Mettre à jour', d => {
        if (t === 'activation') {
          if (d.approval.length && !d.approvers.length) throw new Error('Sélectionnez au moins un approbateur.');
          Object.assign(s, { maxDur: 'PT' + d.maxH + 'H', mfa: d.mfa === 'mfa', justif: d.justif.length > 0, ticket: d.ticket.length > 0, approval: d.approval.length > 0, approvers: d.approval.length ? d.approvers : [] });
        } else if (t === 'assignment') Object.assign(s, { permElig: d.permElig.length > 0, eligMax: d.eligMax, permActive: d.permActive.length > 0, activeMax: d.activeMax, activeMfa: d.activeMfa.length > 0, activeJustif: d.activeJustif.length > 0 });
        else s.notifyAdmins = d.notifyAdmins.length > 0;
        s.modified = L.now;
        P.log(L, 'pim-rule', { role: r, rule: 'portail:' + t, by: me() });
        tab.edit = null; ui.say('Les paramètres du rôle ont été mis à jour.');
      }, { cancel: () => { tab.edit = null; } }));
  }
  /* ---------- Revues d'accès ---------- */
  function reviews() {
    const rows = E.reviews.map(r => ({ cells: [ui.cell(ui.link(r.name, () => go('review/' + r.id)), r.name), P.roleFr(r.roleId), r.reviewers.map(id => U(id).name).join(', '), (RECUR.find(x => x[2] === r.recurrence) || [0, r.recurrence])[1], ui.cell(tag(r.status === 'InProgress' ? 'Active' : 'Terminée', r.status === 'InProgress' ? 'info' : 'ok')), Object.keys(r.decisions).length + ' / ' + r.subjects.length] }));
    return crumbs(['Revues d’accès']) + head('Revues d’accès', 'Faites confirmer périodiquement que chaque attribution est encore nécessaire.', ui.btn('Nouveau', () => go('review-new'), 'cmd', { icon: 'plus' })) + ui.table('reviews', ['Nom', 'Rôle', 'Relecteurs', 'Fréquence', 'État', 'Décisions'], rows, { none: 'Aucune revue d’accès.' });
  }
  function reviewNew() {
    return crumbs(['Revues d’accès', 'reviews'], ['Créer une revue d’accès']) + head('Créer une revue d’accès') + card('Revue d’accès aux rôles Microsoft Entra', ui.form(
      ui.field('Nom de la revue', ui.input('name', '', { ph: 'Revue trimestrielle - Administrateur général' }), '', true) +
      ui.field('Rôle', ui.select('role', Object.keys(P.ROLES).map(r => [r, P.roleFr(r)]), P.GA)) +
      ui.field('Fréquence', ui.select('rec', RECUR.map(([k, l]) => [k, l]), 'quarterly')) +
      ui.field('Durée (jours)', ui.input('days', '14', { type: 'number', min: 1, max: 180 })) +
      `<fieldset class="pm-fieldset pm-wide"><legend>Relecteurs</legend>${Object.values(E.users).filter(u => !/urgence/.test(u.upn)).map(u => ui.check('reviewers', u.id, u.name, u.id === P.ID.k)).join('')}</fieldset>` +
      `<fieldset class="pm-fieldset pm-wide"><legend>Paramètres à l’achèvement</legend>${ui.check('auto', '1', 'Appliquer automatiquement les résultats à la ressource', true)}${ui.field('Si les relecteurs ne répondent pas', ui.select('def', [['None', 'Aucune modification'], ['Deny', 'Supprimer l’accès'], ['Approve', 'Approuver l’accès']], 'Deny'))}${ui.check('justif', '1', 'Justification requise', true)}</fieldset>`,
      'Démarrer', d => {
        if (!d.name.trim()) throw new Error('Le nom de la revue est obligatoire.');
        if (!d.reviewers.length) throw new Error('Sélectionnez au moins un relecteur.');
        const rec = RECUR.find(x => x[0] === d.rec);
        const r = P.newReview(L, { name: d.name.trim(), roleId: d.role, reviewers: d.reviewers, duration: Number(d.days) || 14, autoApply: d.auto.length > 0, defaultEnabled: d.def !== 'None', defaultDecision: d.def, recurrence: rec[2], justif: d.justif.length > 0, by: me() });
        ui.say(`Revue « ${r.name} » démarrée.`); go('review/' + r.id);
      }, { cancel: () => go('reviews') }));
  }
  function reviewPage(id) {
    const r = E.reviews.find(x => x.id === id);
    if (!r) return empty('Revue introuvable');
    const reviewer = r.reviewers.includes(me()) && r.status === 'InProgress';
    const rows = r.subjects.map(pid => { const d = r.decisions[pid]; const a = E.assign.filter(x => x.principalId === pid && x.roleId === r.roleId); return { cells: [U(pid).name, a.map(x => x.kind === 'eligible' ? 'Éligible' : 'Active').join(', ') || 'Supprimée', U(pid).lastSignIn < -30 * DAY ? tag('Refuser (inactif)', 'warn') : tag('Approuver', 'neutral'), ui.cell(d ? tag(d.decision === 'Deny' ? 'Refusé' : 'Approuvé', d.decision === 'Deny' ? 'bad' : 'ok') + ' ' + esc(d.why) : '—', d ? d.decision : ''), ui.cell(reviewer ? ui.btn('Approuver', () => reviewDecide(r, pid, 'Approve'), 'small') + ui.btn('Refuser', () => reviewDecide(r, pid, 'Deny'), 'small danger') : '')] }; });
    return crumbs(['Revues d’accès', 'reviews'], [r.name]) + head(r.name, `${esc(P.roleFr(r.roleId))} · fin de l’instance ${P.frDate(r.instanceEnd)}`, r.status === 'InProgress' ? ui.btn('Arrêter et appliquer', () => { const e = P.reviewApply(L, r.id); if (e) throw new Error(e); ui.say('Revue arrêtée : résultats appliqués.'); }, 'cmd', { icon: 'check' }) : '') +
      `<div class="pm-grid2">${card('Paramètres', kv([['Relecteurs', esc(r.reviewers.map(x => U(x).name).join(', '))], ['Fréquence', esc((RECUR.find(x => x[2] === r.recurrence) || [0, r.recurrence])[1])], ['Application automatique', r.autoApply ? 'Oui' : 'Non'], ['Sans réponse', r.defaultEnabled ? (r.defaultDecision === 'Deny' ? 'Supprimer l’accès' : 'Approuver l’accès') : 'Aucune modification'], ['État', r.status === 'InProgress' ? 'Active' : 'Terminée']]))}${card('Progression', `<div class="pm-bar pm-big"><i style="width:${Math.round(100 * Object.keys(r.decisions).length / Math.max(1, r.subjects.length))}%"></i></div><p>${Object.keys(r.decisions).length} décision(s) sur ${r.subjects.length}</p>`)}</div>` +
      card('Résultats', ui.table('rev-' + r.id, ['Utilisateur', 'Attribution', 'Recommandation', 'Décision', ''], rows, { filter: false }) + (r.reviewers.includes(me()) ? '' : note('Vous n’êtes pas relecteur de cette revue : connectez-vous avec un compte relecteur pour décider.', 'info')));
  }
  function reviewDecide(r, pid, decision) {
    ui.open((decision === 'Deny' ? 'Refuser' : 'Approuver') + ' – ' + U(pid).name, () => ui.form(ui.field('Raison', ui.area('why', '', 'Justification de la décision'), r.justif ? 'Obligatoire.' : '', true), 'Envoyer', d => {
      if (r.justif && !d.why.trim()) throw new Error('Une justification est requise.');
      const e = P.reviewDecide(L, r.id, pid, decision, me(), d.why);
      if (e) throw new Error(e);
      ui.modal = null; ui.say('Décision enregistrée.');
    }, { cancel: ui.close }));
  }
  function reviewMe() {
    const mine = E.reviews.filter(r => r.reviewers.includes(me()) && r.status === 'InProgress');
    return crumbs(['Revoir l’accès']) + head('Revoir l’accès', 'Revues dont vous êtes relecteur.') + ui.table('revme', ['Revue', 'Rôle', 'Échéance', 'À traiter'], mine.map(r => ({ cells: [ui.cell(ui.link(r.name, () => go('review/' + r.id)), r.name), P.roleFr(r.roleId), P.frDate(r.instanceEnd), String(r.subjects.length - Object.keys(r.decisions).length)] })), { filter: false, none: 'Aucune revue en attente.' });
  }
  function audit() {
    const LBL = { 'pim-assign': 'Ajouter un membre au rôle', 'pim-remove': 'Supprimer un membre du rôle', 'pim-request': 'Demande d’activation', 'pim-approve': 'Demande approuvée', 'pim-deny': 'Demande refusée', 'pim-rule': 'Mettre à jour le paramètre de rôle', 'review-create': 'Créer une revue d’accès', 'review-decision': 'Décision de revue', 'review-apply': 'Appliquer les résultats de revue', 'mg-connect': 'Connexion Microsoft Graph', 'pim-mfa': 'Vérification MFA', 'pim-persona': 'Changement de compte', 'pim-cancel': 'Demande annulée' };
    const rows = L.ev.filter(e => LBL[e.kind]).slice().reverse().map(e => ({ cells: [ui.cell(P.fr(e.t), null, e.t), LBL[e.kind], esc(e.role ? P.roleFr(e.role) : ''), esc(e.principal ? U(e.principal).name : e.who ? U(e.who).name : ''), esc(e.by ? (U(e.by).name || e.by) : '')] }));
    return crumbs(['Historique des ressources']) + head('Historique des ressources', 'Journal d’audit de PIM pour les rôles de l’annuaire.') + ui.table('pimaudit', ['Heure', 'Activité', 'Rôle', 'Cible', 'Demandeur'], rows, { none: 'Aucune activité depuis l’ouverture.', sort: 0 });
  }

  ui.paint();
  return { go: r => { ui.notice = null; route = r || 'overview'; ui.modal = null; ui.paint(); }, destroy: () => ui.destroy() };
};
})(typeof window !== 'undefined' ? window : globalThis);

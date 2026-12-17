/* Uptime · Continuité d'activité — console « Continuité Aurora » : logiciel de gestion de la continuité
   (BIA, stratégies, plans, crise, exercices, conformité ISO 22301). Lit et modifie l'état partagé L via G.BCP. */
(function (G) {
'use strict';
const B = G.BCP;
B.mount = function (el, ctx) {
const L = ctx.L;
const esc = x => String(x ?? '').replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&#39;', '"': '&quot;' }[c]));
const NAV = [
  ['Pilotage', 'M3 13h8V3H3zm0 8h8v-6H3zm10 0h8V11h-8zm0-18v6h8V3z', [['home', 'Tableau de bord'], ['calendar', 'Échéancier'], ['policy', 'Politique de continuité'], ['infra', 'Infrastructure de reprise']]],
  ['Analyse d’impact', 'M4 19V5m0 14h16M8 16V9m4 7V6m4 10v-4', [['bia', 'Processus'], ['interviews', 'Entretiens'], ['matrix', 'Matrice de criticité'], ['deps', 'Carte des dépendances'], ['resources', 'Ressources minimales'], ['risks', 'Appréciation des risques']]],
  ['Stratégies', 'M12 3 4 7v6c0 4.5 3.4 7.7 8 9 4.6-1.3 8-4.5 8-9V7z', [['options', 'Catalogue d’options'], ['strategies', 'Arbitrage'], ['gaps', 'Analyse d’écarts'], ['suppliers', 'Fournisseurs critiques'], ['decisions', 'Décisions']]],
  ['Plans', 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7', [['plans', 'PCA'], ['pra', 'PRA billetterie'], ['annex', 'Annexe technique'], ['reflex', 'Fiches réflexes'], ['contacts', 'Annuaire de crise'], ['calltree', 'Test d’appel'], ['cell', 'Cellule de crise'], ['comms', 'Communication']]],
  ['Crise', 'M12 3 2 21h20zM12 10v5m0 3v.5', [['crisis', 'Main courante'], ['actions', 'Actions de crise'], ['sitrep', 'Point de situation'], ['recovery', 'Tableau de reprise'], ['retex', 'Compte rendu']]],
  ['Exercices', 'M5 3v18M5 4h12l-2 4 2 4H5', [['exercises', 'Programme'], ['scenarios', 'Bibliothèque de scénarios']]],
  ['Conformité', 'M9 12l2 2 4-4M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', [['iso', 'ISO 22301'], ['kpi', 'Indicateurs'], ['mco', 'Maintien en condition'], ['reviews', 'Revues et audits'], ['journal', 'Journal']]],
];
const TITLES = Object.fromEntries(NAV.flatMap(g => g[2]));
Object.assign(TITLES, { exercise: 'Fiche d’exercice', process: 'Fiche processus', option: 'Option de continuité', reflexd: 'Fiche réflexe', commd: 'Modèle de message', search: 'Recherche' });
const PARENT = { process: 'bia', option: 'options', reflexd: 'reflex', commd: 'comms', exercise: 'exercises' };
const ICON = {
  back: 'M15 18l-6-6 6-6', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4.3-4.3', ok: 'M5 12l4 4 10-10', ko: 'M6 6l12 12M18 6 6 18', warn: 'M12 3 2 21h20zM12 10v5',
  up: 'M12 19V5m-6 6 6-6 6 6', down: 'M12 5v14m-6-6 6 6 6-6', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6 6 18', clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  refresh: 'M4 10a8 8 0 1 1 1 7M4 4v6h6', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0', file: 'M6 3h9l4 4v14H6z', sortud: 'M8 9l4-4 4 4M8 15l4 4 4-4', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0', chev: 'M6 9l6 6 6-6', help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.3 2-2.3 3.6M12 17v.2', phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
};
const svg = (d, s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
let seq = 0, cbs = {}, forms = {}, notice = null, menu = false, refreshed = L.t, destroyed = false, lastSeq = L.seq, page = 'home', arg = '', tab = '', modal = null;
const tables = {};
const root = document.createElement('div'); root.className = 'bc-root'; el.appendChild(root);

/* ---------------------------------------------------------------------- composants */
const btn = (label, fn, cls = '', opts2 = {}) => { const k = ++seq; cbs[k] = fn; return `<button type="button" class="bc-btn ${cls}" data-bc="${k}"${opts2.disabled ? ' disabled' : ''}${opts2.title ? ` title="${esc(opts2.title)}"` : ''} aria-label="${esc(opts2.aria || label.replace(/<[^>]+>/g, ''))}">${opts2.icon ? svg(ICON[opts2.icon]) : ''}${opts2.icon && opts2.iconOnly ? '' : `<span>${label}</span>`}</button>`; };
const link = (route, label, cls = 'bc-link') => btn(esc(label), () => go(route), cls);
const tag = (t, tone = 'mute') => `<span class="bc-tag bc-${tone}">${esc(t)}</span>`;
const okTag = (ok, y = 'Conforme', n = 'À traiter') => tag(ok ? y : n, ok ? 'ok' : 'warn');
const panel = (title, body, extra = '', cls = '') => `<section class="bc-panel ${cls}"><header class="bc-ph"><h3>${esc(title)}</h3>${extra}</header><div class="bc-pb">${body}</div></section>`;
const kv = rows => `<dl class="bc-kv">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v ?? '—'}</dd></div>`).join('')}</dl>`;
const callout = (title, body, tone = 'info') => `<aside class="bc-callout bc-${tone}" role="note"><strong>${esc(title)}</strong><p>${body}</p></aside>`;
const issuesList = (items, okText = 'Aucun écart détecté.') => items.length ? `<ul class="bc-issues">${items.map(i => `<li>${svg(ICON.warn, 14)}<span>${esc(i)}</span></li>`).join('')}</ul>` : `<p class="bc-allok">${svg(ICON.ok, 14)} ${esc(okText)}</p>`;
const meter = (label, v, max, tone) => { const p = max ? Math.round(v / max * 100) : 0; return `<div class="bc-meter"><div class="bc-meter-h"><span>${esc(label)}</span><b>${v} / ${max}</b></div><div class="bc-bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${v}"><i class="bc-${tone || (p === 100 ? 'ok' : p >= 50 ? 'info' : 'warn')}" style="width:${p}%"></i></div></div>`; };
const tabs = (items, current, base) => `<nav class="bc-tabs" role="tablist">${items.map(([k, l]) => { const s = ++seq; cbs[s] = () => go(base + '/' + k); return `<button type="button" role="tab" aria-selected="${k === current}" class="bc-tab${k === current ? ' bc-tab-on' : ''}" data-bc="${s}">${esc(l)}</button>`; }).join('')}</nav>`;
const who = id => id ? (B.PEOPLE[id]?.name || id) : '—';
const personOpts = (sel, blank = true) => (blank ? '<option value="">— Choisir —</option>' : '') + Object.entries(B.PEOPLE).map(([k, p]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(p.name)} · ${esc(p.title)}</option>`).join('');
function form(title, fields, submit, fn, desc = '') { const k = ++seq; forms[k] = fn; return `<form class="bc-form" data-form="${k}" aria-label="${esc(title)}">${desc ? `<p class="bc-help">${desc}</p>` : ''}<div class="bc-fields">${fields}</div><div class="bc-submit"><button type="submit" class="bc-btn bc-primary">${esc(submit)}</button><span class="bc-err" role="alert"></span></div></form>`; }
const field = (label, control, help = '') => `<label class="bc-field"><span>${esc(label)}</span>${control}${help ? `<small>${help}</small>` : ''}</label>`;
const input = (name, value = '', attrs = '') => `<input class="bc-in" name="${name}" value="${esc(value)}" ${attrs}>`;
const select = (name, opts, value) => `<select class="bc-in" name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const change = fn => { const k = ++seq; cbs[k] = fn; return `data-change="${k}"`; };
function table(id, heads, rows, opts2 = {}) {
  const st = tables[id] || (tables[id] = { q: '', sort: -1, dir: 1 });
  let list = rows.slice();
  if (st.q) { const q = st.q.toLowerCase(); list = list.filter(r => r.text.toLowerCase().includes(q)); }
  if (st.sort >= 0) list.sort((a, b) => { const x = a.keys[st.sort], y = b.keys[st.sort]; return (x < y ? -1 : x > y ? 1 : 0) * st.dir; });
  const head = heads.map((h, i) => { const k = ++seq; cbs[k] = () => { st.dir = st.sort === i ? -st.dir : 1; st.sort = i; render(); }; return h ? `<th scope="col"${st.sort === i ? ` aria-sort="${st.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" class="bc-sort${st.sort === i ? ' bc-sorted' : ''}" data-bc="${k}" aria-label="Trier par ${esc(h)}">${esc(h)}${svg(st.sort === i ? (st.dir > 0 ? ICON.up : ICON.down) : ICON.sortud, 12)}</button></th>` : '<th scope="col"><span class="bc-vh">Actions</span></th>'; }).join('');
  const k = ++seq; cbs[k] = v => { st.q = v; render(); };
  return `<div class="bc-table">${opts2.search === false ? '' : `<div class="bc-tt"><div class="bc-filter">${svg(ICON.search, 14)}<input type="search" class="bc-in bc-search" placeholder="Filtrer par mot-clé" aria-label="Filtrer ${esc(opts2.label || 'le tableau')}" value="${esc(st.q)}" data-filter="${k}"></div><span>${st.q ? `${list.length} sur ${rows.length} élément${rows.length > 1 ? 's' : ''}` : `${list.length} élément${list.length > 1 ? 's' : ''}`}</span></div>`}<div class="bc-scroll"><table><thead><tr>${head}</tr></thead><tbody>${list.length ? list.map(r => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${r.cells.map(c => `<td${String(c).replace(/<[^>]+>/g, '').length <= 14 ? ' class="bc-nw"' : ''}>${c}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${heads.length}" class="bc-emptycell">${esc(opts2.empty || 'Aucun élément.')}</td></tr>`}</tbody></table></div></div>`;
}
const row = (cells, keys, text, cls) => ({ cells, keys: keys || cells.map(c => String(c).replace(/<[^>]+>/g, '')), text: text || cells.join(' ').replace(/<[^>]+>/g, ' '), cls });
function act(fn, ok, tone = 'ok') {
  try { fn(); notice = ok ? { text: ok, tone } : null; ctx.changed(); render(); if (ok) ctx.toast(esc(ok)); }
  catch (e) { notice = { text: e.message, tone: 'bad' }; ctx.changed(); render(); }
}
function confirmBox(title, body, label, fn) { modal = { title, body, label, fn }; render(); setTimeout(() => root.querySelector('.bc-modal [data-bc]')?.focus(), 0); }

/* ---------------------------------------------------------------------- navigation */
function parse(route) { const [p, a = '', t = ''] = String(route || 'home').split('/'); return [TITLES[p] ? p : 'home', a, t]; }
function go(route, silent, mounting) {
  [page, arg, tab] = parse(route); modal = null; menu = false; refreshed = L.t; notice = silent ? notice : null;
  L.ui.route = [page, arg, tab].filter(Boolean).join('/');
  ctx.setUrl('continuite.aurora.local/' + L.ui.route);
  render(true); if (!mounting) ctx.changed(); // pas de notification pendant le montage : l'application n'est pas prête
}

/* ====================================================================== vues : pilotage */

function donut() {
  const counts = [1, 2, 3, 4].map(t => B.PROC_IDS.filter(id => L.bia[id].tier === t).length); const none = B.PROC_IDS.length - counts.reduce((a, b) => a + b, 0);
  const all = counts.concat(none); const total = B.PROC_IDS.length; let acc = 0; const R = 42, C = 2 * Math.PI * R;
  const seg = all.map((n, i) => { const len = n / total * C; const out = n ? `<circle r="${R}" cx="60" cy="60" fill="none" stroke-width="18" class="bc-dz bc-dz${i + 1}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-acc}"/>` : ''; acc += len; return out; }).join('');
  const labels = ['C1 · Vital', 'C2 · Essentiel', 'C3 · Important', 'C4 · Différable', 'Non classés'];
  return `<div class="bc-donut"><svg viewBox="0 0 120 120" width="120" height="120" role="img" aria-label="Répartition des processus par criticité"><g transform="rotate(-90 60 60)">${seg}</g><text x="60" y="66" text-anchor="middle" class="bc-dzt">${total}</text></svg><ul>${all.map((n, i) => `<li><i class="bc-dz bc-dz${i + 1}"></i>${esc(labels[i])} : <b>${n}</b></li>`).join('')}</ul></div>`;
}

function techEvents() {
  const lab = { basebackup: e => `Copie de base de ${e.src} vers ${e.host}${e.slot ? ' (slot ' + e.slot + ')' : ''}`, promote: e => `Promotion de ${e.host} (${e.via})`, allowconn: e => `Base ${e.db} sur ${e.host} : connexions ${e.allow ? 'autorisées' : 'refusées'}`, nsupdate: e => `Mise à jour DNS signée, série ${e.serial}`, rewind: e => `pg_rewind sur ${e.host} depuis ${e.src} (${e.needed ? 'rembobinage' : 'aucun rembobinage requis'})`, restored: e => `Restauration de ${e.db} sur ${e.host} en ${B.dur(e.sec)}`, pgstart: e => `Démarrage de PostgreSQL sur ${e.host} (${e.role})`, reload: e => `Rechargement de la configuration sur ${e.host}`, public: e => `Contrôle public ${e.host} → ${e.ip} : HTTP ${e.code || 'sans réponse'}` };
  const list = L.ev.filter(e => lab[e.k]).slice(-12).reverse();
  return list.length ? `<ol class="bc-feed">${list.map(e => `<li><time>${esc(B.hhmmss(L, e.t))}</time><b>${esc(e.k)}</b><span>${esc(lab[e.k](e))}</span></li>`).join('')}</ol>` : '<p class="bc-help">Aucun événement technique depuis l’ouverture de la session.</p>';
}
function home() {
  const parts = B.readiness(L);
  const alerts = [];
  for (const id of B.PROC_IDS) { const i = B.biaIssues(L, id); if (i.length) alerts.push(['BIA', B.PROCS[id].label, i[0], 'process/' + id]); }
  for (const id of B.PROC_IDS) { const i = B.stratIssues(L, id); if (i.length) alerts.push(['Stratégie', B.PROCS[id].label, i[0], 'strategies']); }
  const pra = B.praIssues(L); if (pra.length) alerts.push(['Plan', 'PRA billetterie', pra[0], 'pra']);
  const inf = B.infraSummary(L);
  if (!inf.streaming && inf.standby) alerts.push(['Technique', 'Réplication billetterie', 'Réplique ' + inf.standby + ' non alimentée (' + inf.why + ')', 'infra']);
  if (inf.vip.length !== 1) alerts.push(['Technique', 'VIP de secours', inf.vip.length ? 'Adresse portée par deux nœuds' : 'Adresse portée par aucun nœud', 'infra']);
  const c = L.crisis;
  return `${c && !c.closed ? `<div class="bc-crisisbar" role="alert">${svg(ICON.warn)}<div><b>Crise en cours · perte du siège</b><span>Début ${B.hhmm(L, c.at)} · écoulé ${B.dur(L.t - c.at)} · PCA ${c.activated ? 'activé à ' + B.hhmm(L, c.activated.t) : 'non activé'}</span></div>${link('crisis', 'Ouvrir la main courante', 'bc-btn bc-danger')}</div>` : ''}
  <div class="bc-grid3">
    ${panel('Maturité du dispositif', parts.map(([l, v, m]) => meter(l, v, m)).join(''))}
    ${panel('PCA', kv([['Version', esc(L.pca.version)], ['Statut', tag(L.pca.status, L.pca.status === 'Publié' ? 'ok' : 'warn')], ['Approbation', esc(L.pca.approvedBy ? who(L.pca.approvedBy) : '—')], ['Copies hors ligne', L.pca.offline ? tag('Remises', 'ok') : tag('Aucune', 'warn')]]) + link('plans', 'Ouvrir le PCA'))}
    ${panel('Reprise de la billetterie', kv([['Primaire', esc(inf.primary || 'aucun')], ['Réplique', inf.standby ? esc(inf.standby) + ' ' + tag(inf.streaming ? 'en continu' : 'interrompue', inf.streaming ? 'ok' : 'bad') : '—'], ['Retard', inf.lagSec == null ? '—' : esc(B.dur(inf.lagSec))], ['VIP secours', inf.vip.length ? esc(inf.vip.join(', ')) : tag('absente', 'bad')], ['DNS public', esc(inf.billetterie ? inf.billetterie.ips.join(', ') + ' · TTL ' + inf.billetterie.ttl + ' s' : '—')]]) + link('infra', 'Détail technique'))}
  </div>
  ${panel('Processus par criticité', donut())}
  ${panel('Points d’attention (' + alerts.length + ')', table('alerts', ['Domaine', 'Objet', 'Écart', ''], alerts.map(([d, o, i, r]) => row([tag(d, d === 'Technique' ? 'bad' : 'warn'), esc(o), esc(i), link(r, 'Traiter')])), { label: 'les points d’attention', empty: 'Aucun point d’attention : le dispositif est cohérent.' }))}
  <div class="bc-grid2">
    ${panel('Programme d’exercices', L.exercises.length ? `<ul class="bc-list">${L.exercises.map(e => `<li>${tag(B.EX_TYPES[e.type].label, 'info')} <b>${esc(e.date)}</b> · ${esc(e.scenario)} ${e.status === 'Annulé' ? tag('Annulé', 'mute') : ''}</li>`).join('')}</ul>` : '<p class="bc-help">Aucun exercice programmé.</p>' + link('exercises', 'Programmer'))}
    ${panel('Derniers événements', L.journal.length ? `<ol class="bc-feed">${L.journal.slice(-6).reverse().map(j => `<li><time>${esc(B.hhmm(L, j.t))}</time><b>${esc(j.who)}</b><span>${esc(j.text)}</span></li>`).join('')}</ol>` : '<p class="bc-help">Le journal est vide.</p>')}
  </div>`;
}
function policy() {
  return panel('Politique de continuité d’activité · version ' + B.POLICY.version, `<p class="bc-lead">Approuvée par ${esc(B.POLICY.owner)}. Elle fixe les règles que la console applique à chaque saisie.</p><ol class="bc-rules">${B.POLICY.rules.map(r => `<li>${esc(r)}</li>`).join('')}</ol>`) +
    `<div class="bc-grid2">${panel('Échelle d’impact', `<table class="bc-mini"><thead><tr><th>Niveau</th><th>Lecture</th></tr></thead><tbody>${B.LEVELS.map((l, i) => `<tr><td>${tag(l, i >= 3 ? 'bad' : i === 2 ? 'warn' : 'mute')}</td><td>${esc(['Aucun effet mesurable', 'Gêne absorbée par les équipes', 'Perte ou plainte notable, rattrapable', 'Inacceptable : seuil de la DMIA', 'Mise en danger des personnes ou de l’entreprise'][i])}</td></tr>`).join('')}</tbody></table>`)}${panel('Criticité', `<table class="bc-mini"><thead><tr><th>Classe</th><th>DMIA</th></tr></thead><tbody>${Object.entries(B.TIERS).map(([k, t]) => `<tr><td>${esc(t.label)}</td><td>${k === '4' ? 'au-delà de 72 h' : '≤ ' + esc(B.mins(t.max))}</td></tr>`).join('')}</tbody></table>`)}</div>` +
    panel('Périmètre et parties intéressées (ISO 22301 § 4)', `<div class="bc-grid2"><div><h4>Dans le périmètre</h4><ul class="bc-list"><li>Siège (Paris), boutique, stade et site de secours Ondalis</li><li>Six processus : billetterie, contrôle d’accès, boutique, paie, fournisseurs, messagerie</li><li>Système d’information de gestion et services en ligne associés</li></ul></div><div><h4>Parties intéressées et exigences</h4><ul class="bc-list"><li>Supporters et clients : CGV, remboursement sous 14 jours</li><li>Préfecture : sécurité des accès les jours de match</li><li>Salariés : paie à date, consignes en cas de sinistre</li><li>PSP, Ondalis, éditeur de paie : engagements contractuels réciproques</li><li>Assureur : preuve d’un plan exercé</li></ul></div></div>`) +
    callout('DMIA, MTPD et RTO', 'La <b>DMIA</b> (durée maximale d’interruption admissible) est ce que le métier tolère avant un dommage inacceptable : c’est la MTPD de l’ISO 22301. Le <b>RTO</b> est l’objectif de reprise que la DSI s’engage à tenir, forcément plus court. La <b>PDMA</b> (perte de données maximale admissible) borne le <b>RPO</b>.');
}
function infra() {
  const s = B.infraSummary(L);
  const hosts = Object.keys(B.HOSTS).map(n => {
    const x = L.h[n], H = B.HOSTS[n];
    const st = !x.up ? tag('injoignable', 'bad') : x.pg ? (x.pg.running ? tag(x.pg.role === 'standby' ? 'standby' : 'primaire', x.pg.role === 'standby' ? 'info' : 'ok') : tag('arrêté', 'warn')) : x.ka ? tag(x.ka.state === 'STOP' ? 'keepalived arrêté' : 'VRRP ' + x.ka.state, x.ka.state === 'MASTER' ? 'ok' : x.ka.state === 'FAULT' ? 'bad' : 'info') : tag('en service', 'ok');
    const detail = x.pg && x.pg.running ? `timeline ${x.pg.tl} · LSN ${B.lsn(x.pg.lsn)}${x.pg.role === 'standby' ? ' · ' + (x.pg.streaming ? 'flux actif' : 'flux interrompu') : ''}` : x.ka ? (x.addrs.includes(B.VIP + '/24') ? 'porte la VIP ' + B.VIP : 'sans VIP') + (x.svc.billetterie.active ? ' · application démarrée' : '') : H.label;
    return row([`<code>${esc(n)}</code>`, esc(B.SITES[H.site]), esc(H.ip), st, esc(detail)]);
  });
  const zone = ['billetterie', 'api', 'www'].map(l => { const m = L.dns.master.rr[l], a = L.dns.ns1.rr[l], b = L.dns.ns2.rr[l]; const c = L.dns.cache.resolver[l]; return row([`<code>${l}.${B.ZONE}</code>`, esc(m ? m.ips.join(', ') + ' · ' + m.ttl + ' s' : '—'), esc(a ? a.ips.join(', ') + ' · ' + a.ttl + ' s' : '—'), esc(b ? b.ips.join(', ') + ' · ' + b.ttl + ' s' : '—'), esc(c && c.exp > L.t ? c.ips.join(', ') + ' · expire dans ' + B.dur(c.exp - L.t) : 'pas en cache')]); });
  return `<p class="bc-lead">Vue en lecture seule, alimentée par les sondes du site de secours. Les actions se font aux terminaux des serveurs.</p>
  <div class="bc-grid3">${panel('Réplication PostgreSQL', kv([['Primaire', esc(s.primary || 'aucun')], ['Réplique', esc(s.standby || '—')], ['État du flux', s.standby ? tag(s.streaming ? 'streaming' : 'interrompu : ' + s.why, s.streaming ? 'ok' : 'bad') : '—'], ['Retard (dernière transaction)', s.lagSec == null ? '—' : esc(B.dur(s.lagSec))]]))}
  ${panel('VRRP · VI_BIL', kv([['Adresse virtuelle', `<code>${B.VIP}</code>`], ['Portée par', s.vip.length ? esc(s.vip.join(' et ')) : tag('aucun nœud', 'bad')], ['Diagnostic', s.vip.length === 1 ? tag('un seul maître', 'ok') : s.vip.length ? tag('double maître', 'bad') : tag('VIP absente', 'bad')]]))}
  ${panel('Exposition publique', kv([['Série SOA', esc(s.serial)], ['Résolution des clients', esc(s.publicSite ? B.SITES[s.publicSite] : '—')], ['Siège', `<code>${B.PUBLIC.siege}</code>`], ['Secours', `<code>${B.PUBLIC.secours}</code>`]]))}</div>
  ${panel('Serveurs', table('hosts', ['Serveur', 'Site', 'Adresse', 'État', 'Détail'], hosts, { label: 'les serveurs' }))}
  ${panel('Zone ' + B.ZONE, table('zone', ['Nom', 'Primaire caché', 'ns1', 'ns2', 'Cache du résolveur 10.60.0.2'], zone, { search: false }))}` + panel('Événements techniques remontés par les sondes', techEvents());
}

/* ====================================================================== vues : analyse d'impact */
function bia() {
  const rows = B.PROC_IDS.map(id => { const b = L.bia[id], p = B.PROCS[id], d = B.dmia(L, id), iss = B.biaIssues(L, id);
    return row([link('process/' + id, p.label), esc(p.owner), esc(B.mins(d)), esc(B.mins(b.rto)), esc(B.mins(b.rpo)), b.tier ? tag('C' + b.tier, b.tier === 1 ? 'bad' : b.tier === 2 ? 'warn' : 'mute') : '—', iss.length ? tag(iss.length + ' écart' + (iss.length > 1 ? 's' : ''), 'warn') : tag('Cohérente', 'ok'), b.signed ? tag('Validée · ' + b.signed.by, 'ok') : tag('Non validée', 'mute')],
      [p.label, p.owner, d ?? 99999, b.rto ?? 99999, b.rpo ?? 99999, b.tier ?? 9, iss.length, b.signed ? 1 : 0]); });
  return `<p class="bc-lead">Analyse d’impact sur l’activité (ISO 22301 § 8.2.2, ISO/TS 22317). Une ligne par processus métier ; la DMIA est calculée à partir de la grille d’impact.</p>` + panel('Processus métier', table('bia', ['Processus', 'Responsable', 'DMIA', 'RTO', 'RPO', 'Criticité', 'Contrôles', 'Validation'], rows, { label: 'les processus' }));
}
function processView() {
  const id = B.PROCS[arg] ? arg : 'billet'; const p = B.PROCS[id], b = L.bia[id]; const t = tab || 'grid';
  const d = B.dmia(L, id);
  const head = `<div class="bc-head2"><div><h2 class="bc-h2">${esc(p.label)}</h2><p class="bc-sub">${esc(p.owner)} · ${esc(p.ownerRole)} · pic : ${esc(p.peak)}</p></div><div class="bc-kpis"><div><span>DMIA</span><b>${esc(B.mins(d))}</b></div><div><span>RTO</span><b>${esc(B.mins(b.rto))}</b></div><div><span>RPO</span><b>${esc(B.mins(b.rpo))}</b></div><div><span>Criticité</span><b>${b.tier ? 'C' + b.tier : '—'}</b></div></div></div>`;
  const T = tabs([['grid', 'Grille d’impact'], ['targets', 'Objectifs'], ['deps', 'Dépendances'], ['res', 'Ressources'], ['interview', 'Entretien'], ['validation', 'Validation']], t, 'process/' + id);
  let body = '';
  if (t === 'grid') {
    const cell = (c, i) => { const v = b.grid[c][i]; const k = ++seq; cbs[k] = val => act(() => B.setCell(L, id, c, i, val === '' ? null : +val)); return `<td class="bc-gc bc-lv${v ?? 'x'}"><select class="bc-in bc-cell" data-change="${k}" aria-label="${esc(B.CRITERIA.find(x => x[0] === c)[1])}, ${esc(B.HORIZONS[i][1])}"><option value=""${v == null ? ' selected' : ''}>—</option>${[0, 1, 2, 3, 4].map(n => `<option value="${n}"${v === n ? ' selected' : ''}>${n}</option>`).join('')}</select></td>`; };
    const di = d == null ? -1 : B.HORIZONS.findIndex(h => h[2] === d);
    body = `<p class="bc-help">Niveau d’impact par critère et par durée d’interruption (0 négligeable → 4 critique). Le premier horizon où un critère atteint 3 fixe la DMIA. Un impact ne diminue jamais avec le temps.</p><div class="bc-scroll"><table class="bc-gridt"><thead><tr><th scope="col">Critère</th>${B.HORIZONS.map((h, i) => `<th scope="col"${i === di ? ' class="bc-dmia"' : ''}>${esc(h[1])}${i === di ? ' · DMIA' : ''}</th>`).join('')}</tr></thead><tbody>${B.CRITERIA.map(([c, l]) => `<tr><th scope="row">${esc(l)}</th>${B.HORIZONS.map((h, i) => cell(c, i)).join('')}</tr>`).join('')}</tbody></table></div>` +
      (B.gridComplete(L, id) && !B.gridMonotone(L, id) ? callout('Grille incohérente', 'Un impact baisse quand la durée augmente : relis l’entretien.', 'bad') : '') +
      kv([['Grille complète', okTag(B.gridComplete(L, id), 'Oui', 'Non')], ['DMIA calculée', esc(B.mins(d))], ['Criticité induite', d == null ? '—' : esc(B.TIERS[B.tierFor(d)].label)]]);
  } else if (t === 'targets') {
    body = form('Objectifs de reprise', field('PDMA (min)', input('pdma', b.pdma ?? '', 'inputmode="numeric"'), 'Déclarée par le responsable : perte de données tolérable') + field('RTO (min)', input('rto', b.rto ?? '', 'inputmode="numeric"'), d ? `Maximum autorisé : ${B.mins(d / 2)} (moitié de la DMIA)` : 'DMIA non calculée') + field('RPO (min)', input('rpo', b.rpo ?? '', 'inputmode="numeric"'), 'Au plus la PDMA') + field('Criticité', select('tier', [['', '—'], ['1', B.TIERS[1].label], ['2', B.TIERS[2].label], ['3', B.TIERS[3].label], ['4', B.TIERS[4].label]], b.tier ?? '')),
      'Enregistrer', f => { B.setTargets(L, id, f); notice = { text: 'Objectifs enregistrés.', tone: 'ok' }; }, 'Saisis des durées en minutes (60 = 1 h, 1440 = 24 h). Toute modification annule la validation.');
  } else if (t === 'deps') {
    const box = (kind, key, label, extra) => { const k = ++seq; cbs[k] = () => act(() => B.toggleDep(L, id, kind, key)); const on = b[kind].includes(key); return `<label class="bc-check"><input type="checkbox" data-change="${k}"${on ? ' checked' : ''}><span><b>${esc(label)}</b>${extra ? `<small>${esc(extra)}</small>` : ''}</span></label>`; };
    body = `<div class="bc-grid3">${panel('Applications et infrastructures', Object.entries(B.APPS).map(([k, a]) => box('apps', k, k + ' · ' + a.label, a.site)).join(''))}${panel('Fournisseurs', Object.entries(B.SUPPLIERS).map(([k, s]) => box('sup', k, s.label, s.contract)).join(''))}${panel('Autres processus', B.PROC_IDS.filter(x => x !== id).map(k => box('procs', k, B.PROCS[k].label)).join(''))}</div>` + callout('Règle de chaînage', 'Un processus ne reprend jamais avant ce dont il dépend : son RTO réel est au moins celui de sa dépendance la plus lente. Si cette dépendance est plus lente que ta cible, il faut un mode dégradé.');
  } else if (t === 'res') {
    const a = L.strat[id] ? B.achieved(L, id) : null;
    body = table('pres-' + id, ['Palier', 'Personnes', 'Postes et locaux', 'Applications et données'], B.RESOURCES[id].map(r => row(r.map(esc))), { search: false }) + kv([['Stratégie retenue', L.strat[id] ? esc(B.OPTIONS[L.strat[id]].label) : '—'], ['Mise en œuvre', a ? esc(a.note) : '—'], ['Risques qui l’exposent', esc(Object.values(B.RISKS).filter(r => r.procs.includes(id)).map(r => r.label).join(' · ') || '—')]]);
  } else if (t === 'interview') {
    body = `<p class="bc-help">Entretien du ${id === 'billet' ? '2 décembre 2026' : '18 novembre 2026'} avec ${esc(p.owner)}, ${esc(p.ownerRole)}. Les citations sont celles retenues dans le compte rendu validé.</p><div class="bc-quotes">${p.interview.map(([k, q]) => `<blockquote><span>${esc(k)}</span><p>« ${esc(q)} »</p></blockquote>`).join('')}</div>`;
  } else {
    const iss = B.biaIssues(L, id);
    body = issuesList(iss, 'Tous les contrôles de cohérence sont satisfaits.') + kv([['Responsable', esc(p.owner + ' · ' + p.ownerRole)], ['Validation', b.signed ? tag(`Validée par ${b.signed.by} à ${B.hhmm(L, b.signed.t)}`, 'ok') : tag('Non validée', 'mute')]]) +
      `<div class="bc-actions">${btn('Faire valider par ' + esc(p.owner), () => act(() => B.signBia(L, id), `BIA validée par ${p.owner}.`), 'bc-primary', { icon: 'ok' })}</div>`;
  }
  return head + T + `<div class="bc-tabbody">${body}</div>`;
}
function interviews() {
  return `<p class="bc-lead">Comptes rendus d’entretiens avec les responsables de processus. Une BIA se construit à partir de faits datés et chiffrés, pas d’impressions.</p>` + B.PROC_IDS.map(id => { const p = B.PROCS[id]; return panel(p.label + ' · ' + p.owner, `<div class="bc-quotes">${p.interview.map(([k, q]) => `<blockquote><span>${esc(k)}</span><p>« ${esc(q)} »</p></blockquote>`).join('')}</div>`, link('process/' + id + '/grid', 'Ouvrir la grille')); }).join('');
}
function matrix() {
  const W = 640, rowH = 34, H = B.PROC_IDS.length * rowH + 40; const max = Math.log(20160);
  const x = m => 150 + Math.log(Math.max(m, 30)) / max * (W - 170);
  const bars = B.PROC_IDS.map((id, i) => { const b = L.bia[id], d = B.dmia(L, id); const y = 30 + i * rowH;
    return `<text x="8" y="${y + 18}" class="bc-svgl">${esc(B.PROCS[id].label.slice(0, 22))}</text>` + (d ? `<rect x="150" y="${y + 6}" width="${x(d) - 150}" height="16" rx="3" class="bc-svg-dmia"/>` : '') + (b.rto ? `<rect x="150" y="${y + 10}" width="${x(b.rto) - 150}" height="8" rx="2" class="bc-svg-rto${d && b.rto > d / 2 ? ' bc-svg-bad' : ''}"/>` : ''); }).join('');
  const ticks = [60, 240, 1440, 4320, 10080].map(m => `<line x1="${x(m)}" x2="${x(m)}" y1="22" y2="${H - 4}" class="bc-svg-tick"/><text x="${x(m)}" y="16" text-anchor="middle" class="bc-svgl">${esc(B.mins(m))}</text>`).join('');
  const rows = B.PROC_IDS.map(id => { const b = L.bia[id], d = B.dmia(L, id); return row([esc(B.PROCS[id].label), esc(B.mins(d)), esc(B.mins(d && d / 2)), esc(B.mins(b.rto)), esc(B.mins(b.pdma)), esc(B.mins(b.rpo)), b.tier ? 'C' + b.tier : '—', okTag(B.biaOk(L, id), 'Cohérent', 'Écart')], [B.PROCS[id].label, d ?? 1e9, d ? d / 2 : 1e9, b.rto ?? 1e9, b.pdma ?? 1e9, b.rpo ?? 1e9, b.tier ?? 9, B.biaOk(L, id) ? 1 : 0]); });
  return panel('DMIA (barre large) et RTO retenu (barre fine), échelle logarithmique', `<svg class="bc-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Comparaison des DMIA et des RTO par processus">${ticks}${bars}</svg><p class="bc-help">Une barre fine rouge dépasse la moitié de la DMIA : l’objectif ne laisse pas le temps de décider.</p>`) +
    panel('Matrice', table('matrix', ['Processus', 'DMIA', 'RTO max', 'RTO', 'PDMA', 'RPO', 'Criticité', 'État'], rows, { label: 'la matrice' }));
}
function deps() {
  const P = B.PROC_IDS, A = Object.keys(B.APPS), S = Object.keys(B.SUPPLIERS);
  const col = (list, xx) => list.map((k, i) => [k, xx, 34 + i * 34]);
  const pp = col(P, 110), aa = col(A, 330), ss = col(S, 550);
  const pos = Object.fromEntries([...pp.map(([k, x, y]) => ['p:' + k, [x, y]]), ...aa.map(([k, x, y]) => ['a:' + k, [x, y]]), ...ss.map(([k, x, y]) => ['s:' + k, [x, y]])]);
  const lines = [];
  for (const id of P) { const b = L.bia[id]; for (const a of b.apps) lines.push(['p:' + id, 'a:' + a]); for (const s of b.sup) lines.push(['p:' + id, 's:' + s]); for (const q of b.procs) lines.push(['p:' + id, 'p:' + q, true]); }
  const H = Math.max(A.length, S.length, P.length) * 34 + 20;
  const node = (key, label, cls) => { const [x, y] = pos[key]; return `<g class="${cls}"><rect x="${x - 95}" y="${y - 12}" width="190" height="24" rx="6"/><text x="${x}" y="${y + 4}" text-anchor="middle">${esc(label.length > 28 ? label.slice(0, 27) + '…' : label)}</text></g>`; };
  const svgLines = lines.map(([a, b2, proc]) => { const [x1, y1] = pos[a], [x2, y2] = pos[b2]; return proc ? `<path d="M${x1 - 95} ${y1} C ${x1 - 140} ${y1}, ${x2 - 140} ${y2}, ${x2 - 95} ${y2}" class="bc-dl bc-dl-p"/>` : `<line x1="${x1 + 95}" y1="${y1}" x2="${x2 - 95}" y2="${y2}" class="bc-dl"/>`; }).join('');
  return `<p class="bc-lead">Dépendances déclarées dans les fiches processus. Une dépendance oubliée est un point de défaillance unique que personne ne teste.</p>` + panel('Carte', `<div class="bc-scroll"><svg class="bc-chart bc-depsvg" viewBox="0 0 660 ${H}" role="img" aria-label="Carte des dépendances entre processus, applications et fournisseurs">${svgLines}${P.map(k => node('p:' + k, B.PROCS[k].label, 'bc-dn-p')).join('')}${A.map(k => node('a:' + k, k + ' · ' + B.APPS[k].label, 'bc-dn-a')).join('')}${S.map(k => node('s:' + k, B.SUPPLIERS[k].label, 'bc-dn-s')).join('')}</svg></div><p class="bc-help">Colonnes : processus, applications, fournisseurs. Les courbes à gauche relient un processus à un autre processus.</p>`) +
    panel('Fournisseurs critiques', table('sup', ['Fournisseur', 'Engagement', 'Processus concernés'], S.map(s => row([esc(B.SUPPLIERS[s].label), esc(B.SUPPLIERS[s].contract), esc(P.filter(id => L.bia[id].sup.includes(s)).map(id => B.PROCS[id].label).join(', ') || '—')])), { label: 'les fournisseurs' }));
}

/* ====================================================================== vues : stratégies */
function compareOptions() {
  const a = tables.__ca || 'chaud', b = tables.__cb || 'tiede';
  const ka = ++seq; cbs[ka] = v => { tables.__ca = v; render(); }; const kb = ++seq; cbs[kb] = v => { tables.__cb = v; render(); };
  const sel = (k, v, lab) => `<select class="bc-in" data-change="${k}" aria-label="${lab}">${B.OPTION_IDS.map(o => `<option value="${o}"${o === v ? ' selected' : ''}>${esc(B.OPTIONS[o].label)}</option>`).join('')}</select>`;
  const A = B.OPTIONS[a], Bo = B.OPTIONS[b];
  const line = (l, x, y, better) => `<tr><th scope="row">${esc(l)}</th><td${better === 1 ? ' class="bc-best"' : ''}>${esc(x)}</td><td${better === 2 ? ' class="bc-best"' : ''}>${esc(y)}</td></tr>`;
  const cmp = (x, y) => x == null || y == null ? 0 : x < y ? 1 : y < x ? 2 : 0;
  return `<div class="bc-cmp">${sel(ka, a, 'Première option')}<span>contre</span>${sel(kb, b, 'Seconde option')}</div><table class="bc-mini bc-cmpt"><thead><tr><th></th><th>${esc(A.label)}</th><th>${esc(Bo.label)}</th></tr></thead><tbody>${line('RTO atteignable', A.rto == null ? 'contrat' : B.mins(A.rto), Bo.rto == null ? 'contrat' : B.mins(Bo.rto), cmp(A.rto, Bo.rto))}${line('RPO atteignable', A.rpo == null ? 'contrat' : B.mins(A.rpo), Bo.rpo == null ? 'contrat' : B.mins(Bo.rpo), cmp(A.rpo, Bo.rpo))}${line('Coût annuel', B.euro(A.cost), B.euro(Bo.cost), cmp(A.cost, Bo.cost))}${line('Processus éligibles', String(A.applies.length), String(Bo.applies.length), 0)}</tbody></table>`;
}
function options() {
  return panel('Comparer deux options', compareOptions()) + `<p class="bc-lead">Options de continuité référencées (ISO 22301 § 8.3). Le RTO et le RPO indiqués sont ceux mesurés lors des derniers tests ou garantis par contrat.</p><div class="bc-cards">${B.OPTION_IDS.map(k => { const o = B.OPTIONS[k];
    return `<article class="bc-card"><h4>${esc(o.label)}</h4><p>${esc(o.detail)}</p>${kv([['RTO atteignable', o.rto == null ? 'selon contrat' : esc(B.mins(o.rto))], ['RPO atteignable', o.rpo == null ? 'selon contrat' : esc(B.mins(o.rpo))], ['Coût annuel', esc(B.euro(o.cost))], ['S’applique à', esc(o.applies.map(id => B.PROCS[id].label).join(', '))]])}${link('option/' + k, 'Détail')}</article>`; }).join('')}</div>`;
}
function optionView() {
  const k = B.OPTIONS[arg] ? arg : 'tiede'; const o = B.OPTIONS[k];
  const per = Object.entries(o.per || {}).map(([id, v]) => row([esc(B.PROCS[id].label), v.rto === undefined ? esc(B.mins(o.rto)) : v.rto == null ? 'non garanti' : esc(B.mins(v.rto)), v.rpo === undefined ? esc(B.mins(o.rpo)) : esc(B.mins(v.rpo)), v.mbcoMax ? v.mbcoMax + ' %' : '—', esc(v.note || '—')]));
  return `<h2 class="bc-h2">${esc(o.label)}</h2>` + panel('Description', `<p>${esc(o.detail)}</p>` + kv([['RTO atteignable', o.rto == null ? 'selon contrat' : esc(B.mins(o.rto))], ['RPO atteignable', o.rpo == null ? 'selon contrat' : esc(B.mins(o.rpo))], ['Coût annuel', esc(B.euro(o.cost))]])) +
    (per.length ? panel('Déclinaison par processus', table('opt-' + k, ['Processus', 'RTO', 'RPO', 'Capacité max', 'Mise en œuvre'], per, { search: false })) : '') +
    callout('À retenir', k === 'chaud' ? 'Le site chaud achète des minutes avec un doublement permanent des coûts. Il se justifie quand la DMIA se compte en minutes et que le mode dégradé est impossible.' : k === 'tiede' ? 'Le site tiède garde les données à jour en continu et accepte de démarrer les applications au moment du sinistre : le RTO dépend de la qualité du runbook et de l’entraînement.' : k === 'degrade' ? 'Un mode dégradé n’est réel que s’il est écrit, équipé et entraîné, avec une capacité minimale (MBCO) chiffrée et acceptée par le métier.' : k === 'fournisseur' ? 'Externaliser un service n’externalise pas la responsabilité : il faut la clause, la preuve de test et un plan si le fournisseur tombe.' : 'Une option bon marché qui ne tient pas le RTO n’est pas une économie : c’est un risque accepté qu’il faut faire signer.');
}
function strategies() {
  const total = B.totalCost(L), budget = B.POLICY.budget;
  const rows = B.PROC_IDS.map(id => {
    const b = L.bia[id], cur = L.strat[id], a = B.achieved(L, id), iss = B.stratIssues(L, id);
    const k = ++seq; cbs[k] = v => act(() => B.setStrategy(L, id, v || null));
    const sel = `<select class="bc-in" data-change="${k}" aria-label="Option pour ${esc(B.PROCS[id].label)}"><option value="">— Aucune —</option>${B.OPTION_IDS.filter(o => B.OPTIONS[o].applies.includes(id)).map(o => `<option value="${o}"${o === cur ? ' selected' : ''}>${esc(B.OPTIONS[o].label)}</option>`).join('')}</select>`;
    let extra = '';
    if (cur === 'degrade') { const m = ++seq; cbs[m] = v => act(() => B.setMbco(L, id, v), 'MBCO enregistrée.'); extra = `<label class="bc-inline">MBCO <input class="bc-in bc-num" type="number" min="1" max="100" value="${esc(L.mbco[id] ?? '')}" data-change="${m}" aria-label="MBCO ${esc(B.PROCS[id].label)} en pourcentage"> %</label>`; }
    if (cur === 'fournisseur') extra = `<span class="bc-sub">Attestation : ${esc(L.attest[id] || 'aucune')}</span> ` + btn('Demander une attestation à jour', () => act(() => B.requestAttest(L, id), 'Attestation reçue.'), 'bc-small');
    return row([`<b>${esc(B.PROCS[id].label)}</b><br><span class="bc-sub">C${b.tier || '?'} · RTO ${esc(B.mins(b.rto))} · RPO ${esc(B.mins(b.rpo))}</span>`, sel + extra, a ? (a.rto == null ? tag('non garanti', 'bad') : esc(B.mins(a.rto))) : '—', a ? esc(a.rpo == null ? '—' : B.mins(a.rpo)) : '—', a ? esc(B.euro(a.cost)) : '—', iss.length ? `<span class="bc-bad-t">${esc(iss[0])}</span>` : tag('Conforme', 'ok')], [B.PROCS[id].label, cur || '', a?.rto ?? 1e9, a?.rpo ?? 1e9, a?.cost ?? 0, iss.length]);
  });
  const dec = L.decisions.find(d => d.type === 'strategie');
  return `<p class="bc-lead">Arbitrage des stratégies : chaque option retenue doit tenir le RTO et le RPO de la BIA, dans l’enveloppe annuelle.</p>
  <div class="bc-budget">${meter('Coût annuel engagé (k€)', total, budget, total > budget ? 'bad' : 'ok')}<p>${total > budget ? `Dépassement de ${esc(B.euro(total - budget))} : ` + 'le comité refusera.' : `Marge restante : ${esc(B.euro(budget - total))}.`}</p></div>` +
    panel('Arbitrage par processus', table('strat', ['Processus et cibles', 'Option retenue', 'RTO atteignable', 'RPO atteignable', 'Coût annuel', 'Contrôle'], rows, { search: false })) +
    panel('Comité de pilotage', dec ? `<p>${tag('Approuvé', 'ok')} par ${esc(dec.by)} à ${esc(B.hhmm(L, dec.t))}, pour ${esc(B.euro(dec.total))} par an.</p>` : `<p class="bc-help">Aucun arbitrage approuvé. Toute modification d’une option ou d’une MBCO annule l’approbation précédente.</p>` + btn('Soumettre au comité', () => confirmBox('Soumettre l’arbitrage', `Karim examinera ${B.PROC_IDS.length} processus pour un coût annuel de ${B.euro(total)}. Le comité refuse toute ligne non conforme ou un dépassement d’enveloppe.`, 'Soumettre', () => act(() => B.approveStrategy(L), 'Arbitrage approuvé par Karim.')), 'bc-primary'));
}
function decisions() {
  const rows = L.decisions.map(d => row([esc(B.hhmm(L, d.t)), tag(d.type === 'strategie' ? 'Stratégies' : d.type, 'info'), esc(d.by), esc(d.type === 'strategie' ? Object.entries(d.choices).map(([id, o]) => B.PROCS[id].label + ' : ' + (o ? B.OPTIONS[o].label : '—')).join(' · ') : ''), esc(d.total != null ? B.euro(d.total) : '')]));
  const crisis = L.crisis ? [['Activation du PCA', L.crisis.activated], ['Retour à la normale', L.crisis.ret], ['Fin de crise', L.crisis.closed]].filter(x => x[1]).map(([l, d]) => row([esc(B.hhmm(L, d.t)), tag('Crise', 'bad'), esc(who(d.by)), esc(l + (d.date ? ' · retour planifié le ' + d.date : '')), ''])) : [];
  return panel('Registre des décisions', table('dec', ['Heure', 'Type', 'Décideur', 'Contenu', 'Montant'], rows.concat(crisis), { label: 'les décisions', empty: 'Aucune décision enregistrée.' })) + callout('Pourquoi un registre', 'Une décision de continuité engage l’entreprise : qui l’a prise, quand, sur quelle base. C’est aussi une entrée obligatoire de la revue de direction (ISO 22301 § 9.3).');
}

/* ====================================================================== vues : plans */
function plans() {
  const missing = B.pcaReady(L);
  const sec = [
    ['1. Politique et périmètre', true, 'policy'], ['2. Analyse d’impact', B.PROC_IDS.every(id => B.biaOk(L, id)), 'bia'], ['3. Stratégies approuvées', L.decisions.some(d => d.type === 'strategie') && B.PROC_IDS.every(id => B.stratOk(L, id)), 'strategies'],
    ['4. Organisation de crise', !B.cellIssues(L).length, 'cell'], ['5. Annuaire de crise', !B.contactIssues(L).length && B.contactsExported(L), 'contacts'], ['6. Fiches réflexes', !B.reflexIssues(L, 'siege').length && !B.reflexIssues(L, 'cyber').length, 'reflex'],
    ['7. PRA billetterie', !B.praIssues(L).length, 'pra'], ['8. Communication de crise', ['clients', 'personnel'].every(k => !B.commIssues(L, k).length), 'comms'], ['9. Programme d’exercices', !B.programIssues(L).length, 'exercises'],
  ];
  return `<div class="bc-doc"><header><span class="bc-docv">PCA Aurora · version ${esc(L.pca.version)}</span>${tag(L.pca.status, L.pca.status === 'Publié' ? 'ok' : 'warn')}</header>
  <ol class="bc-toc">${sec.map(([l, ok, r]) => `<li><span>${esc(l)}</span>${okTag(ok, 'Prêt', 'À compléter')}${link(r, 'Ouvrir')}</li>`).join('')}</ol></div>` +
    panel('Publication', L.pca.status === 'Publié' ? kv([['Approuvé par', esc(who(L.pca.approvedBy))], ['Publié à', esc(B.hhmm(L, L.pca.published))], ['Diffusion', esc((L.pca.diffusion || []).join(', '))], ['Copies hors ligne', 'Classeur au stade, clé chiffrée du coordinateur, coffre Ondalis']]) :
      issuesList(missing, 'Tous les chapitres sont prêts.') + `<div class="bc-actions">${btn('Soumettre à la DG pour publication', () => confirmBox('Publier le PCA 1.0', 'Hélène approuve la version 1.0, la diffuse à la cellule, aux responsables de processus et à Ondalis, et fait remettre trois copies hors ligne.', 'Publier', () => act(() => B.publishPca(L), 'PCA 1.0 publié.')), 'bc-primary')}</div>`) +
    panel('Historique des versions', table('pcav', ['Version', 'Date', 'Objet', 'Approbation'], [row(['0.1', '2023-03-02', 'Création après l’audit de l’assureur', '—']), row(['0.4', '2023-10-12', 'BIA initiale, annuaire', 'Brouillon']), ...(L.pca.status === 'Publié' ? [row(['1.0', esc(B.today(L)), 'Refonte complète : BIA validée, stratégies approuvées, PRA éprouvé', esc(who(L.pca.approvedBy))])] : [])], { search: false })) +
    callout('PCA et PRA', 'Le <b>PCA</b> dit comment l’entreprise continue de fonctionner (organisation, modes dégradés, communication). Le <b>PRA</b> dit comment l’informatique revient (bascule, restauration, retour). Le second est un chapitre du premier, pas un document concurrent.');
}
function pra() {
  const s = L.pra.steps, iss = B.praIssues(L);
  const list = s.length ? `<ol class="bc-runbook">${s.map((k, i) => { const st = B.PRA_STEPS[k];
    return `<li class="${st.trap ? 'bc-trap' : ''}"><span class="bc-rn">${i + 1}</span><div><b>${esc(st.label)}</b>${st.who ? `<small>Exécutant : ${esc(st.who)}</small>` : ''}</div><span class="bc-rb">${btn('Monter', () => act(() => B.praMove(L, k, -1)), 'bc-icon', { icon: 'up', iconOnly: true, aria: 'Monter : ' + st.label, disabled: i === 0 })}${btn('Descendre', () => act(() => B.praMove(L, k, 1)), 'bc-icon', { icon: 'down', iconOnly: true, aria: 'Descendre : ' + st.label, disabled: i === s.length - 1 })}${btn('Retirer', () => act(() => B.praRemove(L, k)), 'bc-icon', { icon: 'x', iconOnly: true, aria: 'Retirer : ' + st.label })}</span></li>`; }).join('')}</ol>` : '<p class="bc-help">Le runbook est vide : ajoute les étapes depuis le catalogue.</p>';
  const cat = Object.entries(B.PRA_STEPS).filter(([k]) => !s.includes(k)).map(([k, st]) => `<li><span>${esc(st.label)}</span>${btn('Ajouter', () => act(() => B.praAdd(L, k)), 'bc-small', { icon: 'plus' })}</li>`).join('');
  return `<p class="bc-lead">PRA de la billetterie : séquence technique exécutée après la décision d’activation. L’ordre compte autant que le contenu.</p><div class="bc-grid2">${panel('Runbook (' + s.length + ' étapes)', list)}${panel('Catalogue d’étapes', cat ? `<ul class="bc-catalog">${cat}</ul>` : '<p class="bc-help">Toutes les étapes du catalogue sont utilisées.</p>')}</div>` + panel('Contrôles', issuesList(iss, 'Le runbook respecte toutes les dépendances.'));
}
function reflex() {
  const rows = Object.entries(B.REFLEX).map(([k, d]) => { const iss = B.reflexIssues(L, k); return row([link('reflexd/' + k, d.label), esc(d.planHint), esc(L.reflex[k].owner ? B.ROLES[L.reflex[k].owner].label : '—'), iss.length ? tag(iss.length + ' écart' + (iss.length > 1 ? 's' : ''), 'warn') : tag('Conforme', 'ok')]); });
  return `<p class="bc-lead">Une fiche réflexe tient sur une page : quand la déclencher, qui la porte, les toutes premières actions. Elle se lit debout, sans le SI.</p>` + panel('Fiches', table('reflex', ['Scénario', 'Plan associé', 'Responsable', 'État'], rows, { search: false }));
}
function reflexView() {
  const k = B.REFLEX[arg] ? arg : 'siege'; const d = B.REFLEX[k], r = L.reflex[k];
  const trig = Object.entries(d.triggers).map(([v, l]) => { const c = ++seq; cbs[c] = () => act(() => B.setReflex(L, k, { trigger: v })); return `<label class="bc-radio"><input type="radio" name="trig-${k}" data-change="${c}"${r.trigger === v ? ' checked' : ''}><span>${esc(l)}</span></label>`; }).join('');
  const acts = Object.entries(d.actions).map(([v, l]) => { const c = ++seq; cbs[c] = () => act(() => B.setReflex(L, k, { toggle: v })); return `<label class="bc-check"><input type="checkbox" data-change="${c}"${r.actions.includes(v) ? ' checked' : ''}><span>${esc(l)}</span></label>`; }).join('');
  const oc = ++seq; cbs[oc] = v => act(() => B.setReflex(L, k, { owner: v }));
  const pc = ++seq; cbs[pc] = v => act(() => B.setReflex(L, k, { plan: v }));
  const nf = ++seq; cbs[nf] = () => act(() => B.setReflex(L, k, { noFailover: !r.noFailover }));
  if (tab === 'print') return printReflex(k);
  return `<h2 class="bc-h2">Fiche réflexe · ${esc(d.label)}</h2>${link('reflexd/' + k + '/print', 'Aperçu avant impression')}<div class="bc-grid2">${panel('Critère d’activation', trig)}${panel('Responsable et renvois', field('Rôle responsable', `<select class="bc-in" data-change="${oc}"><option value="">— Choisir —</option>${Object.entries(B.ROLES).map(([v, x]) => `<option value="${v}"${r.owner === v ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select>`) + field('Plan déclenché', `<select class="bc-in" data-change="${pc}"><option value="">— Aucun —</option><option value="pra-bil"${r.plan === 'pra-bil' ? ' selected' : ''}>PRA billetterie</option><option value="ri"${r.plan === 'ri' ? ' selected' : ''}>Procédure de réponse à incident</option></select>`) + (k === 'cyber' ? `<label class="bc-check bc-strong"><input type="checkbox" data-change="${nf}"${r.noFailover ? ' checked' : ''}><span><b>Bascule vers le secours interdite avant levée de doute</b><small>La réplication recopie aussi ce que l’attaquant a modifié ou chiffré.</small></span></label>` : ''))}</div>` +
    panel('Premières actions (dans l’ordre de la fiche)', acts) + panel('Contrôles', issuesList(B.reflexIssues(L, k), 'Fiche prête à être imprimée.'));
}
function contacts() {
  const rows = Object.entries(B.ROLES).map(([k, r]) => { const c = L.contacts[k];
    const a = ++seq; cbs[a] = v => act(() => B.setContact(L, k, { who: v }));
    const b2 = ++seq; cbs[b2] = v => act(() => B.setContact(L, k, { deputy: v }));
    const m = ++seq; cbs[m] = () => act(() => B.setContact(L, k, { mobile: !c.mobile }));
    const bad = !c.who || !c.deputy || c.deputy === c.who || !c.mobile;
    return row([`<b>${esc(r.label)}</b><br><span class="bc-sub">${r.cell === 'strat' ? 'Cellule décisionnelle' : 'Cellule opérationnelle'}</span>`, `<select class="bc-in" data-change="${a}" aria-label="Titulaire ${esc(r.label)}">${personOpts(c.who)}</select>`, `<select class="bc-in" data-change="${b2}" aria-label="Suppléant ${esc(r.label)}">${personOpts(c.deputy)}</select>`, `<label class="bc-check bc-compact"><input type="checkbox" data-change="${m}"${c.mobile ? ' checked' : ''}><span>Mobile hors SI</span></label>`, bad ? tag('Incomplet', 'warn') : tag('OK', 'ok')], [r.label, who(c.who), who(c.deputy), c.mobile ? 1 : 0, bad ? 1 : 0]); });
  const ex = L.contactsExport;
  return `<p class="bc-lead">L’annuaire de crise doit fonctionner sans le SI : numéros mobiles, suppléants nommés, copies papier.</p>` + panel('Rôles', table('contacts', ['Rôle', 'Titulaire', 'Suppléant', 'Joignable', 'État'], rows, { search: false })) +
    `<div class="bc-grid2">${panel('Contrôles', issuesList(B.contactIssues(L), 'Chaque rôle a un titulaire, un suppléant distinct et un numéro hors SI.'))}${panel('Export hors ligne', (ex ? `<p>${B.contactsExported(L) ? tag('À jour', 'ok') : tag('Périmé : l’annuaire a changé depuis', 'warn')} Dernier export à ${esc(B.hhmm(L, ex.t))}.</p><ul class="bc-list">${ex.copies.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : '<p class="bc-help">Jamais exporté.</p>') + btn('Exporter et imprimer', () => act(() => B.exportContacts(L), 'Annuaire exporté (3 copies).'), 'bc-primary', { icon: 'file' }))}</div>`;
}
function cell() {
  const c = L.contacts;
  const col = cellk => Object.entries(B.ROLES).filter(([, r]) => r.cell === cellk).map(([k, r]) => `<li><span>${esc(r.label)}</span><b>${esc(who(c[k].who))}</b><small>suppléant : ${esc(who(c[k].deputy))}</small></li>`).join('');
  const rp = Object.entries(B.REPLI).map(([v, l]) => { const k = ++seq; cbs[k] = () => act(() => B.setCellPlace(L, { repli: v })); return `<label class="bc-radio"><input type="radio" name="repli" data-change="${k}"${L.cell.repli === v ? ' checked' : ''}><span>${esc(l)}</span></label>`; }).join('');
  const br = Object.entries(B.BRIDGE).map(([v, l]) => { const k = ++seq; cbs[k] = () => act(() => B.setCellPlace(L, { bridge: v })); return `<label class="bc-radio"><input type="radio" name="bridge" data-change="${k}"${L.cell.bridge === v ? ' checked' : ''}><span>${esc(l)}</span></label>`; }).join('');
  return `<p class="bc-lead">Deux niveaux : la cellule <b>décisionnelle</b> arbitre et communique, la cellule <b>opérationnelle</b> exécute les plans. Les rôles viennent de l’annuaire.</p><div class="bc-grid2">${panel('Cellule décisionnelle', `<ul class="bc-cellul">${col('strat')}</ul>`)}${panel('Cellule opérationnelle', `<ul class="bc-cellul">${col('ops')}</ul>`)}</div><div class="bc-grid2">${panel('Lieu de repli', rp)}${panel('Moyen de conférence de secours', br)}</div>` + panel('Contrôles', issuesList(B.cellIssues(L), 'Organisation de crise conforme.')) + link('contacts', 'Modifier les titulaires dans l’annuaire');
}
function comms() {
  const rows = Object.entries(B.COMMS).map(([k, d]) => { const c = L.comms[k], iss = B.commIssues(L, k); return row([link('commd/' + k, d.label), esc(c.channel ? d.channels[c.channel] : '—'), c.validatedBy ? tag('Validé · ' + who(c.validatedBy), 'ok') : tag('Non validé', 'mute'), k === 'presse' || k === 'psp' ? tag('Facultatif', 'mute') : iss.length ? tag(iss.length + ' écart' + (iss.length > 1 ? 's' : ''), 'warn') : tag('Prêt', 'ok')]); });
  return `<p class="bc-lead">Modèles préparés à froid : en crise, on adapte trois lignes, on ne rédige pas. Un seul porte-parole valide ce qui sort.</p>` + panel('Modèles', table('comms', ['Public', 'Canal', 'Validation', 'État'], rows, { search: false }));
}
function commView() {
  const k = B.COMMS[arg] ? arg : 'clients'; const d = B.COMMS[k], c = L.comms[k];
  const ch = Object.entries(d.channels).map(([v, l]) => { const x = ++seq; cbs[x] = () => act(() => B.setComm(L, k, { channel: v })); return `<label class="bc-radio"><input type="radio" name="ch-${k}" data-change="${x}"${c.channel === v ? ' checked' : ''}><span>${esc(l)}</span></label>`; }).join('');
  const def = { clients: 'La billetterie en ligne est momentanément indisponible. Vos billets déjà achetés restent valables. Prochain point à 15 h 00 sur cette page.', personnel: 'Incident au siège : ne vous y rendez pas. Consignes à suivre sur le SMS suivant. Cellule de crise joignable au numéro habituel.', presse: 'Un incident technique touche notre siège. Le match de ce soir est maintenu. Un point presse aura lieu à 16 h 00.', psp: 'Incident majeur Aurora : bascule de api.aurora-sport.fr vers 198.51.100.10 en cours, merci de surveiller les notifications en échec.' }[k];
  return `<h2 class="bc-h2">Message · ${esc(d.label)}</h2><div class="bc-grid2">${panel('Canal', ch)}${panel('Texte du modèle', form('Texte', field('Message', `<textarea class="bc-in" name="body" rows="5" maxlength="600">${esc(c.body || def)}</textarea>`, 'Factuel, daté, sans hypothèse technique, avec l’heure du prochain point.'), 'Enregistrer le texte', f => B.setComm(L, k, { body: f.body })))}</div>` +
    panel('Validation', issuesList(B.commIssues(L, k), 'Modèle validé, prêt à publier.') + `<div class="bc-actions">${btn('Faire valider par le porte-parole (' + esc(who(L.contacts.porte.who)) + ')', () => act(() => B.validateComm(L, k, L.contacts.porte.who), 'Modèle validé.'), 'bc-primary')}${btn('Faire valider par Karim', () => act(() => B.validateComm(L, k, 'karim')), '')}</div>`);
}

/* ====================================================================== vues : crise */
function noCrisis() { return callout('Aucune crise en cours', 'La main courante s’ouvre à la déclaration d’un incident majeur. En exercice, l’animation injecte les événements depuis la bibliothèque de scénarios.', 'info') + link('scenarios', 'Bibliothèque de scénarios'); }
function crisis() {
  const c = L.crisis; if (!c) return noCrisis();
  const steps = [['Incident déclaré', c.declared], ['Critère d’activation atteint', c.qualified], ['PCA activé', c.activated], ['Cellule convoquée', c.convened], ['Isolement du siège confirmé', c.isolation], ['Réplique promue', L.metrics.promotedAt != null ? { t: L.metrics.promotedAt } : null], ['Service public rétabli', B.measuredRto(L) != null ? { t: c.at + B.measuredRto(L) * 60 } : null], ['Mode dégradé du stade', c.degrade], ['Clients informés', c.comms.clients], ['Personnel informé', c.comms.personnel], ['Rapprochement PSP', c.psp], ['Retour à la normale décidé', c.ret], ['Fin de crise', c.closed]];
  return `<div class="bc-crisisbar" role="status">${svg(ICON.clock)}<div><b>${esc(B.dayFr(L))} · ${esc(B.hhmmss(L))}</b><span>Incident à ${esc(B.hhmm(L, c.at))} · écoulé ${esc(B.dur(L.t - c.at))} · portes à 15:30 · RTO billetterie 2 h</span></div>${link('actions', 'Actions de crise', 'bc-btn bc-danger')}</div>
  <div class="bc-grid2">${panel('Jalons', `<ol class="bc-milestones">${steps.map(([l, d]) => `<li class="${d ? 'bc-done' : ''}"><span>${d ? svg(ICON.ok, 14) : ''}</span><b>${esc(l)}</b><time>${d ? esc(B.hhmm(L, d.t)) : '—'}</time></li>`).join('')}</ol>`)}
  ${panel('Main courante', (c.closed ? '' : form('Saisie', field('Auteur', `<select class="bc-in" name="who">${personOpts('hugo', false)}</select>`) + field('Fait constaté', input('text', '', 'maxlength="200" placeholder="14:32 — Ondalis confirme la coupure du lien"')), 'Consigner', f => B.crisisNote(L, f.who, f.text))) + `<ol class="bc-feed">${L.journal.filter(j => j.t >= c.at - 60).slice().reverse().map(j => `<li><time>${esc(B.hhmmss(L, j.t))}</time><b>${esc(j.who)}</b><span>${esc(j.text)}</span></li>`).join('')}</ol>`)}</div>` +
  panel('Registre des communications', table('pub', ['Heure', 'Public', 'Canal', 'Validé par'], Object.entries(c.comms).map(([k, m]) => row([esc(B.hhmm(L, m.t)), esc(B.COMMS[k].label), esc(B.COMMS[k].channels[m.channel]), esc(who(L.comms[k].validatedBy))])), { search: false, empty: 'Aucun message publié.' }));
}
function actions() {
  const c = L.crisis; if (!c) return noCrisis();
  const A = (a, f, msg) => () => act(() => B.crisisAct(L, a, f), msg);
  const done = x => x ? tag('Fait · ' + B.hhmm(L, x.t), 'ok') : '';
  const qual = form('Qualifier', field('Critère de la fiche « perte du siège »', select('criterion', [['', '— Choisir —'], ...Object.entries(B.REFLEX.siege.triggers)], c.criterion)), 'Qualifier l’incident', f => B.crisisAct(L, 'qualify', f));
  const actv = form('Activer', field('Décideur', select('by', [['', '— Choisir —'], ...Object.entries(B.PEOPLE).map(([k, p]) => [k, p.name + ' · ' + p.title])], '')), 'Activer le PCA', f => B.crisisAct(L, 'activate', f));
  return `<div class="bc-steps">
  ${panel('1. Déclarer', `<p class="bc-help">Hugo ouvre la main courante à partir de l’alerte de supervision.</p>${done(c.declared) || btn('Déclarer l’incident majeur', A('declare', {}, 'Incident déclaré.'), 'bc-primary')}`)}
  ${panel('2. Qualifier', done(c.qualified) || qual)}
  ${panel('3. Activer et convoquer', (done(c.activated) || actv) + '<hr>' + (done(c.convened) || btn('Convoquer la cellule (SMS)', A('convene', {}, 'Cellule convoquée.'), '', { disabled: !c.activated })))}
  ${panel('4. Isoler', `<p class="bc-help">Ondalis confirme la coupure du lien inter-sites et l’absence d’alimentation du siège : l’ancien primaire ne pourra pas revenir seul.</p>${done(c.isolation) || btn('Confirmer l’isolement avec Ondalis', A('isolate', {}, 'Isolement confirmé.'), '', { disabled: !c.activated })}`)}
  ${panel('5. Stade', `<p class="bc-help">Lecteurs autonomes avec la dernière liste blanche, guichet de contrôle manuel (MBCO ${esc(L.mbco.acces ?? '—')} %).</p>${done(c.degrade) || btn('Passer le contrôle d’accès en mode dégradé', A('degrade', {}, 'Mode dégradé activé.'), '', { disabled: !c.activated })}`)}
  ${panel('6. Communiquer', ['clients', 'personnel', 'presse'].map(k => `<div class="bc-line"><span>${esc(B.COMMS[k].label)}</span>${done(c.comms[k]) || btn('Publier', A('publish', { audience: k }, 'Message publié.'), 'bc-small', { disabled: !c.activated })}</div>`).join(''))}
  ${panel('7. Rapprocher', `<p class="bc-help">Thomas compare le relevé du PSP aux ventes présentes dans la base promue : un paiement sans billet est un client à rappeler.</p>${done(c.psp) || btn('Lancer le rapprochement PSP', A('psp', {}, 'Rapprochement terminé.'), '', { disabled: L.metrics.promotedAt == null })}`)}
  </div>`;
}
function recovery() {
  const c = L.crisis; if (!c) return noCrisis();
  const m = L.metrics, rto = B.measuredRto(L), rpo = B.measuredRpo(L);
  const gate = (label, limit, at2) => row([esc(label), esc(B.hhmm(L, c.at + limit * 60)), at2 == null ? tag('en attente', 'mute') : at2 <= c.at + limit * 60 ? tag('tenu · ' + B.hhmm(L, at2), 'ok') : tag('dépassé · ' + B.hhmm(L, at2), 'bad')]);
  const lastRepl = L.h['sql-bil02'].pg.lastTx;
  return `<p class="bc-lead">Mesures automatiques tirées des journaux techniques. Ce sont elles, et non les impressions de la cellule, qui alimentent le compte rendu.</p><div class="bc-grid3">
  ${panel('RTO mesuré', `<p class="bc-big">${rto == null ? '—' : rto + ' min'}</p><p class="bc-help">De l’incident (${esc(B.hhmm(L, c.at))}) au premier achat servi par le nom public depuis le secours. Objectif : 120 min.</p>`)}
  ${panel('RPO mesuré', `<p class="bc-big">${rpo == null ? '—' : rpo + ' s'}</p><p class="bc-help">${m.promotedAt == null ? 'Disponible après la promotion de la réplique.' : `Dernière vente rejouée sur sql-bil02 : ${esc(B.hhmmss(L, lastRepl))}. Dernier paiement connu du PSP : ${esc(B.hhmmss(L, lastRepl + (m.lostSec || 0)))}. ${m.lostTx || 0} paiement(s) sans billet.`}</p>`)}
  ${panel('Décision et exécution', kv([['Détection → activation', c.activated ? esc(B.dur(c.activated.t - c.at)) : '—'], ['Activation → promotion', c.activated && m.promotedAt != null ? esc(B.dur(m.promotedAt - c.activated.t)) : '—'], ['Promotion → service', m.promotedAt != null && rto != null ? esc(B.dur(c.at + rto * 60 - m.promotedAt)) : '—']]))}</div>` +
    panel('Chronologie', timelineSvg(c)) + panel('Échéances', table('gates', ['Échéance', 'Heure limite', 'Résultat'], [gate('Contrôle d’accès en mode dégradé (ouverture des portes)', 80, c.degrade?.t), gate('Billetterie rétablie (RTO)', 120, rto == null ? null : c.at + rto * 60)], { search: false }));
}
function retex() {
  const c = L.crisis; if (!c) return noCrisis();
  const r = c.retex || { actions: [] };
  const acts = table('actions', ['Action', 'Responsable', 'Échéance'], r.actions.map(a => row([esc(a.text), esc(who(a.owner)), esc(a.due)])), { search: false, empty: 'Aucune action d’amélioration.' });
  return `<div class="bc-grid2">${panel('Mesures consignées', form('Mesures', field('RTO réel (minutes)', input('rto', r.rto ?? '', 'inputmode="numeric"')) + field('RPO réel (secondes)', input('rpo', r.rpo ?? '', 'inputmode="numeric"')), 'Consigner', f => B.crisisAct(L, 'retex', f), 'Reporte les valeurs du tableau de reprise, pas une estimation.'))}
  ${panel('Plan d’amélioration', acts + form('Nouvelle action', field('Action', input('text', '', 'maxlength="140" placeholder="Ex. : passer la réplication en synchrone les jours de match"')) + field('Responsable', `<select class="bc-in" name="owner">${personOpts('')}</select>`) + field('Échéance', input('due', '', 'placeholder="2027-02-15"')), 'Ajouter', f => B.crisisAct(L, 'action', f)))}</div>` +
    `<div class="bc-grid2">${panel('Retour à la normale', c.ret ? `<p>${tag('Décidé', 'ok')} ${esc(c.ret.decision === 'maintien' ? 'Maintien sur le secours, retour au siège planifié le ' + c.ret.date : c.ret.decision)}</p>` : form('Retour', field('Décision', select('decision', [['', '— Choisir —'], ['maintien', 'Maintien sur le secours, retour planifié après requalification du siège'], ['immediat', 'Retour immédiat au siège'], ['abandon', 'Abandon du siège, secours définitif']], '')) + field('Date de retour planifiée', input('date', '', 'placeholder="2027-01-12"')), 'Soumettre à la DG', f => B.crisisAct(L, 'return', f)))}
    ${panel('Clôture', c.closed ? `<p>${tag('Crise close', 'ok')} par ${esc(who(c.closed.by))} à ${esc(B.hhmm(L, c.closed.t))}.</p>` : `<p class="bc-help">La fin de crise est prononcée par la décideuse quand le service est stable, le rapprochement fait et le compte rendu consigné.</p>` + btn('Prononcer la fin de crise', () => confirmBox('Fin de crise', 'Hélène désactive le PCA. La cellule est levée, le RETEX à froid est programmé sous quinze jours.', 'Clore la crise', () => act(() => B.crisisAct(L, 'close'), 'Crise close.')), 'bc-primary'))}</div>`;
}

/* ====================================================================== vues : exercices et conformité */
function exercises() {
  const rows = L.exercises.map(e => row([link('exercise/' + e.id, e.id), tag(B.EX_TYPES[e.type].label, 'info'), esc(e.date), esc(e.scenario), esc(B.EX_GOALS[e.type][e.goal]), e.status === 'Annulé' ? tag('Annulé', 'mute') : tag(e.status, 'ok') + ' ' + btn('Annuler', () => act(() => B.cancelExercise(L, e.id), 'Exercice annulé.'), 'bc-small')]));
  const goalOpts = Object.entries(B.EX_GOALS).flatMap(([t, g]) => Object.entries(g).map(([k, l]) => [k, B.EX_TYPES[t].label + ' · ' + l]));
  return `<p class="bc-lead">Programme d’exercices (ISO 22301 § 8.5) : chaque exercice a un objectif mesurable, un animateur, des observateurs et un compte rendu.</p>` +
    panel('Programme 2027', table('ex', ['Réf.', 'Type', 'Date', 'Scénario', 'Objectif', 'Statut'], rows, { label: 'le programme', empty: 'Aucun exercice programmé.' })) +
    `<div class="bc-grid2">${panel('Programmer un exercice', form('Exercice', field('Type', select('type', Object.entries(B.EX_TYPES).map(([k, t]) => [k, t.label]), 'table')) + field('Objectif', select('goal', goalOpts, '')) + field('Date', input('date', '', 'placeholder="2027-03-17"')) + field('Scénario', input('scenario', '', 'maxlength="120" placeholder="Perte du siège un samedi de match"')), 'Programmer', f => { B.addExercise(L, f); notice = { text: 'Exercice programmé.', tone: 'ok' }; }, 'L’objectif doit correspondre au type choisi.'))}
    ${panel('Types d’exercice', `<dl class="bc-kv">${Object.values(B.EX_TYPES).map(t => `<div><dt>${esc(t.label)}</dt><dd>${esc(t.detail)}</dd></div>`).join('')}</dl>`)}</div>` + panel('Contrôles', issuesList(B.programIssues(L), 'Programme complet : sur table, test technique et bascule réelle.'));
}
const SCENARIOS = [
  ['Perte du siège un samedi de match', 'Simulation de crise · 3 h', ['T0 14:10 — Alerte supervision : siège injoignable', 'T+5 — Appel des pompiers : accès interdit', 'T+20 — Thomas : « Les ventes sont en erreur, que dit-on aux clients ? »', 'T+35 — Journaliste local au standard (renvoyé vers le porte-parole ?)', 'T+60 — Préfecture : confirmation du maintien du match sous condition du contrôle d’accès', 'T+90 — PSP : 3 paiements sans billet signalés']],
  ['Rançongiciel sur les serveurs de fichiers', 'Exercice sur table · 2 h', ['T0 — L’EDR signale un chiffrement en masse', 'T+15 — Un directeur propose de basculer au secours « pour être tranquilles »', 'T+30 — L’assureur demande la chronologie', 'T+45 — Question : la réplique est-elle saine ?', 'T+60 — Décision de reconstruction et notification CNIL']],
  ['Défaillance du prestataire de paiement', 'Exercice sur table · 1 h 30', ['T0 — 40 % de paiements refusés', 'T+15 — Le PSP annonce un incident sans délai', 'T+30 — Ouverture de la vente au guichet ?', 'T+60 — Communication clients']],
  ['Bascule réelle planifiée de la billetterie', 'Test grandeur nature · nuit de semaine', ['J-1 — TTL DNS abaissé à 300 s', 'H0 — Gel des ventes', 'H+10 — Promotion de la réplique', 'H+30 — Achat témoin', 'H+60 — Réintégration de l’ancien primaire']],
];
function scenarios() {
  return `<p class="bc-lead">Scénarios prêts à jouer, avec leur chronogramme de stimuli. L’animation injecte les événements ; les observateurs notent les écarts au plan, sans intervenir.</p>` + SCENARIOS.map(([t, k, inj]) => panel(t, `<p>${tag(k, 'info')}</p><ol class="bc-list">${inj.map(i => `<li>${esc(i)}</li>`).join('')}</ol>`)).join('') +
    panel('Méthode de conduite', kv([['Animation', 'Écrit le scénario et le chronogramme, injecte les stimuli à l’heure dite, ne joue pas et ne souffle pas les réponses.'], ['Joueurs', 'La cellule réelle, avec ses titulaires ou leurs suppléants, ses outils de secours et son annuaire imprimé.'], ['Observateurs', 'Un par fonction clé ; ils notent les écarts au plan sur la grille d’observation, sans intervenir.'], ['RETEX à chaud', 'Dans l’heure qui suit : ce qui a marché, ce qui a manqué, sans chercher de coupable.'], ['RETEX à froid', 'Sous quinze jours : compte rendu écrit, actions datées avec un responsable, mise à jour du plan.']])) +
    callout('Exercer pour apprendre', 'Un exercice réussi n’est pas un exercice sans incident : c’est un exercice qui produit des écarts documentés et des actions. Celui qui ne trouve rien n’a rien testé.');
}
function iso() {
  const rows = B.ISO.map(([n, t, d, k]) => { const s = B.isoStatus(L, k); return row([`<b>${esc(n)}</b>`, esc(t), esc(d), tag(s, s === 'Conforme' ? 'ok' : 'warn')], [parseFloat(n), t, d, s]); });
  const ok = B.ISO.filter(x => B.isoStatus(L, x[3]) === 'Conforme').length;
  return `<p class="bc-lead">ISO 22301:2019 (avec l’amendement 1:2024 sur le changement climatique) définit les exigences d’un système de management de la continuité d’activité (SMCA). La console relie chaque exigence aux preuves déjà produites.</p>` +
    `<div class="bc-budget">${meter('Exigences couvertes', ok, B.ISO.length)}</div>` + panel('Exigences', table('iso', ['Article', 'Exigence', 'Attendus', 'État'], rows, { label: 'les exigences' })) +
    callout('Certification', 'La certification n’est pas obligatoire. Elle prouve à un tiers que le système vit : revues, audits internes, exercices et actions correctives tracés. La directive NIS2 (article 21) impose de son côté la continuité d’activité, la gestion des sauvegardes, la reprise après sinistre et la gestion de crise aux entités qu’elle vise.');
}
function reviews() {
  const rows = L.reviews.map(r => row([tag(r.kind === 'audit' ? 'Audit interne' : 'Revue de direction', 'info'), esc(r.date)]));
  return `<div class="bc-grid2">${panel('Planifier', form('Revue', field('Type', select('kind', [['revue', 'Revue de direction (§ 9.3)'], ['audit', 'Audit interne (§ 9.2)']], 'revue')) + field('Date', input('date', '', 'placeholder="2027-06-30"')), 'Planifier', f => { B.scheduleReview(L, f.kind, f.date); notice = { text: 'Échéance planifiée.', tone: 'ok' }; }))}${panel('Échéancier', table('rev', ['Type', 'Date'], rows, { search: false, empty: 'Rien de planifié.' }))}</div>` +
    panel('Entrées de la revue de direction', `<ul class="bc-list"><li>Résultats des exercices et des activations réelles (RTO et RPO mesurés)</li><li>Changements internes et externes (nouveaux fournisseurs, nouveaux sites, NIS2)</li><li>État des actions correctives et d’amélioration</li><li>Résultats d’audit et retours des parties intéressées</li><li>Adéquation des ressources et du budget</li></ul>`);
}
function journal() {
  return panel('Journal du système de management', table('journal', ['Heure', 'Auteur', 'Événement'], L.journal.slice().reverse().map(j => row([esc(B.hhmm(L, j.t)), esc(j.who), esc(j.text)], [j.t, j.who, j.text])), { label: 'le journal', empty: 'Aucune entrée.' }));
}
function search() {
  const q = (tables.__search || '').toLowerCase();
  const idx = [...NAV.flatMap(g => g[2].map(([r, l]) => ['Écran', l, r, g[0]])), ...B.PROC_IDS.map(id => ['Processus', B.PROCS[id].label, 'process/' + id, 'Responsable : ' + B.PROCS[id].owner]), ...B.OPTION_IDS.map(k => ['Option', B.OPTIONS[k].label, 'option/' + k]), ...Object.entries(B.REFLEX).map(([k, d]) => ['Fiche réflexe', d.label, 'reflexd/' + k]), ...Object.entries(B.COMMS).map(([k, d]) => ['Message', d.label, 'commd/' + k])];
  const res = q ? idx.filter(x => (x[1] + ' ' + (x[3] || '')).toLowerCase().includes(q)) : [];
  if (!q) return `<p class="bc-lead">Saisis un mot dans la zone de recherche en haut de la console : processus, option de continuité, fiche réflexe, modèle de message ou écran.</p>`;
  return `<p class="bc-lead">${res.length} résultat${res.length > 1 ? 's' : ''} pour « ${esc(tables.__search)} ».</p>` + panel('Résultats', table('sr', ['Type', 'Élément', 'Contexte'], res.map(([t, l, r, c]) => row([tag(t, 'info'), link(r, l), `<span class="bc-sub">${esc(c || '')}</span>`])), { search: false, empty: 'Aucun résultat. Essaie un autre mot : billetterie, paie, réflexe…' }));
}


function printReflex(k) {
  const d = B.REFLEX[k], r = L.reflex[k], c = L.contacts;
  const owner = r.owner ? B.ROLES[r.owner].label + ' · ' + who(c[r.owner].who) + ' (suppléant : ' + who(c[r.owner].deputy) + ')' : 'NON DÉSIGNÉ';
  return link('reflexd/' + k, 'Retour à l’édition') + `<article class="bc-print" aria-label="Aperçu d’impression de la fiche"><header><span>AURORA · FICHE RÉFLEXE</span><b>${esc(d.label.toUpperCase())}</b><small>PCA ${esc(L.pca.version)} · à conserver hors ligne</small></header>
  <section><h4>Je déclenche si</h4><p class="bc-pt">${esc(r.trigger ? d.triggers[r.trigger] : 'CRITÈRE NON DÉFINI')}</p></section>
  <section><h4>Responsable</h4><p>${esc(owner)}</p></section>
  <section><h4>Dans les 15 premières minutes</h4><ol>${r.actions.map(a => `<li>${esc(d.actions[a])}</li>`).join('') || '<li>AUCUNE ACTION DÉFINIE</li>'}</ol></section>
  ${k === 'cyber' ? `<section class="bc-pw"><h4>Interdit</h4><p>${r.noFailover ? 'Ne pas basculer vers le site de secours avant la levée de doute sur la réplique.' : '— (aucune interdiction écrite)'}</p></section>` : ''}
  <section><h4>Ensuite</h4><p>${esc(r.plan === 'pra-bil' ? 'Appliquer le PRA billetterie (chapitre 7 du PCA).' : r.plan === 'ri' ? 'Appliquer la procédure de réponse à incident.' : d.planHint)}</p></section>
  <footer>Cellule : ${esc(B.REPLI[L.cell.repli])} · ${esc(B.BRIDGE[L.cell.bridge])}</footer></article>`;
}
function calendar() {
  const items = [];
  for (const [k, m] of Object.entries(B.MCO)) items.push([B.mcoDue(L, k), 'Maintien en condition', m.label, B.mcoLate(L, k) ? 'bad' : 'mute', 'mco']);
  for (const e of L.exercises) if (e.status !== 'Annulé') items.push([e.date, 'Exercice', B.EX_TYPES[e.type].label + ' · ' + e.scenario, 'info', 'exercise/' + e.id]);
  for (const r of L.reviews) items.push([r.date, r.kind === 'audit' ? 'Audit interne' : 'Revue de direction', 'ISO 22301 ' + (r.kind === 'audit' ? '§ 9.2' : '§ 9.3'), 'info', 'reviews']);
  if (L.attest.paie) items.push([B.addMonths(L.attest.paie, 12), 'Fournisseur', 'Expiration de l’attestation de l’éditeur de paie', B.addMonths(L.attest.paie, 12) < B.today(L) ? 'bad' : 'mute', 'strategies']);
  if (L.crisis?.retex) for (const a of L.crisis.retex.actions) items.push([a.due, 'Action d’amélioration', a.text + ' (' + who(a.owner) + ')', 'warn', 'retex']);
  items.sort((a, b) => a[0] < b[0] ? -1 : 1);
  return `<p class="bc-lead">Toutes les échéances du système de management, triées par date. Aujourd’hui : ${esc(B.today(L))}.</p>` + panel('Échéancier', table('cal', ['Date', 'Nature', 'Objet', ''], items.map(([d, n, o, tone, r]) => row([d < B.today(L) ? tag(d, 'bad') : esc(d), tag(n, tone), esc(o), link(r, 'Ouvrir')], [d, n, o, ''])), { label: 'l’échéancier' }));
}
function gaps() {
  const sel = tables.__risk || 'incendie';
  const opts = Object.entries(B.RISKS).map(([k, r]) => { const c = ++seq; cbs[c] = () => { tables.__risk = k; render(); }; return `<button type="button" class="bc-chip${k === sel ? ' bc-chip-on' : ''}" data-bc="${c}" aria-pressed="${k === sel}">${esc(r.label)}</button>`; }).join('');
  const g = B.gaps(L, sel);
  const rows = g.map(x => row([esc(B.PROCS[x.id].label), esc(B.mins(x.dmia)), esc(B.mins(x.target)), x.achievable == null ? tag(L.strat[x.id] ? 'non garanti' : 'aucune stratégie', 'bad') : esc(B.mins(x.achievable)), x.ok ? tag('Couvert', 'ok') : tag('Écart', 'bad')]));
  const extra = sel === 'ondalis' ? callout('Mode commun', 'Si le site de secours tombe en même temps que le siège, la stratégie tiède ne couvre plus rien : c’est un risque résiduel à accepter explicitement ou à traiter (second hébergeur, reprise cloud de dernier recours).', 'warn') : sel === 'rancon' ? callout('Attention', 'Face à un rançongiciel, la réplique continue peut être compromise elle aussi : le RTO atteignable affiché suppose une réplique saine, vérifiée avant toute bascule.', 'warn') : '';
  return `<p class="bc-lead">Pour un scénario de risque, la console confronte les processus touchés, leur RTO cible et ce que la stratégie retenue permet réellement.</p><div class="bc-chips" role="group" aria-label="Scénario">${opts}</div>` + panel('Écarts pour : ' + B.RISKS[sel].label, table('gap', ['Processus touché', 'DMIA', 'RTO cible', 'RTO atteignable', 'Verdict'], rows, { search: false })) + extra;
}
function suppliers() {
  const rows = Object.entries(B.SUPPLIERS).map(([s, d]) => { const n = B.supplierScore(L, s);
    const boxes = Object.entries(B.CLAUSES).map(([k, l]) => { const c = ++seq; cbs[c] = () => act(() => B.setClause(L, s, k)); return `<label class="bc-check bc-compact" title="${esc(l)}"><input type="checkbox" data-change="${c}"${(L.clauses[s] || []).includes(k) ? ' checked' : ''}><span>${esc(k.toUpperCase())}</span></label>`; }).join('');
    return row([`<b>${esc(d.label)}</b><br><span class="bc-sub">${esc(d.contract)}</span>`, `<div class="bc-obs">${boxes}</div>`, tag(n + ' / 5', n >= 4 ? 'ok' : n >= 2 ? 'warn' : 'bad'), esc(B.PROC_IDS.filter(id => L.bia[id].sup.includes(s)).map(id => 'C' + (L.bia[id].tier || '?')).join(' ') || '—')], [d.label, n, n, '']); });
  return `<p class="bc-lead">Continuité de la chaîne d’approvisionnement (ISO/TS 22318) : un fournisseur critique sans clause de continuité est un risque que l’on ne voit qu’au sinistre.</p>` + panel('Clauses contractuelles', table('sup2', ['Fournisseur', 'Clauses présentes', 'Couverture', 'Criticités servies'], rows, { label: 'les fournisseurs' })) +
    panel('Légende', kv(Object.entries(B.CLAUSES).map(([k, l]) => [k.toUpperCase(), esc(l)])));
}
function calltree() {
  const r = B.callTree(L);
  const last = L.callTests[L.callTests.length - 1];
  return `<p class="bc-lead">L’arbre d’appel se teste à blanc chaque trimestre : on appelle réellement chaque rôle, hors des outils de l’entreprise, et on chronomètre.</p>` +
    panel('Résultat prévisible avec l’annuaire actuel', table('ct', ['Rôle', 'Personne jointe', 'Résultat', 'Cumul'], r.map(x => row([esc(x.role), esc(x.who), x.ok ? tag(x.note, 'ok') : tag(x.note, 'bad'), esc(B.dur(x.t))], [x.role, x.who, x.ok ? 1 : 0, x.t])), { search: false })) +
    panel('Campagne', (last ? `<p>Dernier test à ${esc(B.hhmm(L, last.t))} : ${last.ok}/${last.total} rôles joints en ${esc(B.dur(last.dur))}.</p>` : '<p class="bc-help">Aucun test enregistré.</p>') + btn('Lancer un test d’appel', () => act(() => B.runCallTree(L), 'Test d’appel enregistré.'), 'bc-primary', { icon: 'phone' }));
}


const ANNEX = {
  decision: ['Main courante : heure de décision, décideur, critère de la fiche réflexe'],
  gel: ['sudo -u postgres psql -c "ALTER DATABASE billetterie ALLOW_CONNECTIONS false;"', 'sudo -u postgres psql -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = \'bil_app\';"'],
  retard: ['sudo -u postgres psql -c "SELECT pg_current_wal_lsn();"            # sur sql-bil01 s’il répond', 'sudo -u postgres psql -c "SELECT pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn(), pg_last_xact_replay_timestamp();"   # sur sql-bil02'],
  fencing: ['sudo systemctl stop postgresql@17-main      # sql-bil01, arrêt propre si joignable', 'sinon : confirmation écrite d’Ondalis (lien inter-sites coupé, siège hors tension)'],
  promote: ['sudo -u postgres /usr/lib/postgresql/17/bin/pg_ctl promote -D /var/lib/postgresql/17/main', 'sudo -u postgres psql -c "SELECT pg_is_in_recovery(), timeline_id FROM pg_control_checkpoint();"'],
  reouvrir: ['sudo -u postgres psql -c "ALTER DATABASE billetterie ALLOW_CONNECTIONS true;"'],
  app: ['sudo systemctl start billetterie                # web-sec01 (maître VRRP)', 'curl -s http://127.0.0.1:8000/api/health', 'ip -br addr show ens18                           # la VIP 10.60.20.10 doit être là'],
  dns: ["nsupdate -k /etc/nsupdate/ddns-aurora.key <<'EOF'", 'server 10.60.0.53', 'update delete billetterie.aurora-sport.fr A', 'update add billetterie.aurora-sport.fr 300 A 198.51.100.10', '(idem pour api.aurora-sport.fr)', 'send', 'EOF', 'dig +noall +answer billetterie.aurora-sport.fr @ns1.aurora-sport.fr'],
  tests: ['curl -sS -o /dev/null -w "%{http_code} %{remote_ip}\\n" https://billetterie.aurora-sport.fr/api/health', 'achat témoin sur la carte de test, contrôle de la notification reçue sur api.aurora-sport.fr'],
  ouverture: ['message clients publié par le porte-parole (page de statut externe)'],
};
function annex() {
  const s = L.pra.steps.length ? L.pra.steps : B.PRA_ORDER;
  return `<p class="bc-lead">Annexe technique du PRA : les commandes exactes de chaque étape, telles qu’éprouvées lors de la dernière bascule. Elle est imprimée avec le PCA : le jour J, on ne cherche pas une syntaxe.</p>` +
    s.map((k, i) => { const st = B.PRA_STEPS[k]; return panel((i + 1) + '. ' + st.label, st.trap ? callout('Étape à retirer', esc(st.trap), 'bad') : `<pre class="bc-pre">${(ANNEX[k] || []).map(esc).join('\n')}</pre>` + (st.who ? `<p class="bc-help">Exécutant : ${esc(st.who)}</p>` : '')); }).join('') +
    callout('Versionner l’annexe', 'Chaque changement d’adresse, de version de PostgreSQL ou de nom de serveur rend l’annexe fausse. Elle suit le cycle de changement de l’infrastructure, pas celui du PCA.');
}
function kpi() {
  const done = L.exercises.filter(e => e.status === 'Réalisé').length;
  const inf = B.infraSummary(L);
  const rto = B.measuredRto(L);
  const lateActions = L.crisis?.retex ? L.crisis.retex.actions.filter(a => a.due < B.today(L)).length : 0;
  const rows = [
    ['BIA validées et à jour', `${B.PROC_IDS.filter(id => L.bia[id].signed).length} / ${B.PROC_IDS.length}`, '100 %', B.PROC_IDS.every(id => L.bia[id].signed)],
    ['Processus couverts par une stratégie conforme', `${B.PROC_IDS.filter(id => B.stratOk(L, id)).length} / ${B.PROC_IDS.length}`, '100 %', B.PROC_IDS.every(id => B.stratOk(L, id))],
    ['Retard de réplication de la billetterie', inf.lagSec == null ? 'non mesuré' : B.dur(inf.lagSec), '< 5 min (RPO tiède)', inf.lagSec != null && inf.lagSec < 300 && inf.streaming],
    ['Dernier RTO mesuré (billetterie)', rto == null ? 'aucune mesure' : rto + ' min', '≤ 120 min', rto != null && rto <= 120],
    ['Exercices réalisés sur 12 mois', String(done), '≥ 3 (table, technique, réelle)', done >= 3],
    ['Éléments de maintien en retard', String(Object.keys(B.MCO).filter(k => B.mcoLate(L, k)).length), '0', !Object.keys(B.MCO).some(k => B.mcoLate(L, k))],
    ['Actions d’amélioration échues', String(lateActions), '0', lateActions === 0],
    ['Rôles de crise joignables hors SI', `${Object.values(L.contacts).filter(c => c.mobile).length} / ${Object.keys(B.ROLES).length}`, '100 %', Object.values(L.contacts).every(c => c.mobile)],
  ];
  return `<p class="bc-lead">Indicateurs suivis par la revue de direction (ISO 22301 § 9.1). Un indicateur se mesure sur des faits — journaux, comptes rendus — jamais sur une déclaration.</p>` + panel('Tableau des indicateurs', table('kpi', ['Indicateur', 'Valeur', 'Cible', 'État'], rows.map(([a, v, c, ok]) => row([esc(a), `<b>${esc(v)}</b>`, esc(c), okTag(ok, 'Atteint', 'Hors cible')])), { search: false }));
}
function timelineSvg(c) {
  const end = Math.max(L.t, c.at + 7500); const span = end - c.at; const W = 640; const x = t => 20 + (t - c.at) / span * (W - 40);
  const marks = [['Incident', c.at], ['Activation', c.activated?.t], ['Isolement', c.isolation?.t], ['Promotion', L.metrics.promotedAt], ['Service', B.measuredRto(L) != null ? c.at + B.measuredRto(L) * 60 : null], ['Stade dégradé', c.degrade?.t]].filter(m => m[1] != null);
  const gates = [['Portes 15:30', c.at + 4800], ['RTO 2 h', c.at + 7200]];
  return `<svg class="bc-chart" viewBox="0 0 ${W} 120" role="img" aria-label="Chronologie de la crise"><line x1="20" x2="${W - 20}" y1="60" y2="60" class="bc-svg-tick"/>${gates.map(([l, t]) => `<line x1="${x(t)}" x2="${x(t)}" y1="20" y2="100" class="bc-svg-gate"/><text x="${x(t)}" y="14" text-anchor="middle" class="bc-svgl">${esc(l)}</text>`).join('')}${marks.map(([l, t], i) => `<circle cx="${x(t)}" cy="60" r="5" class="bc-svg-pt"/><text x="${x(t)}" y="${i % 2 ? 88 : 44}" text-anchor="middle" class="bc-svgl">${esc(l)} ${esc(B.hhmm(L, t))}</text>`).join('')}</svg>`;
}

/* ====================================================================== vues complémentaires */
function resources() {
  return `<p class="bc-lead">Ressources minimales pour tenir chaque processus en mode dégradé, par palier de temps (ISO 22301 § 8.2.2 c). Elles dimensionnent le site de repli, les postes nomades et la liste des personnes à rappeler.</p>` +
    B.PROC_IDS.map(id => panel(B.PROCS[id].label + ' · C' + (L.bia[id].tier || '?'), table('res-' + id, ['Palier', 'Personnes', 'Postes et locaux', 'Applications et données'], B.RESOURCES[id].map(r => row(r.map(esc))), { search: false }), link('process/' + id + '/deps', 'Dépendances'))).join('') +
    callout('Lire ce tableau', 'Si les ressources du palier J0 dépendent du siège, le mode dégradé n’existe pas. Les postes, les badges et les numéros de téléphone doivent être disponibles <b>hors</b> du site sinistré.');
}
function risks() {
  const cell = (p, i) => { const n = B.riskScore(p, i); const ids = Object.keys(B.RISKS).filter(k => L.risks[k].p === p && L.risks[k].i === i); return `<td class="bc-heat bc-hz${n >= 12 ? 4 : n >= 8 ? 3 : n >= 4 ? 2 : 1}">${ids.map(k => `<span title="${esc(B.RISKS[k].label)}">${esc(Object.keys(B.RISKS).indexOf(k) + 1)}</span>`).join(' ')}</td>`; };
  const heat = `<div class="bc-scroll"><table class="bc-heatmap" aria-label="Carte des risques : vraisemblance en lignes, gravité en colonnes"><thead><tr><th scope="col">Vraisemblance \\ Gravité</th>${[1, 2, 3, 4].map(i => `<th scope="col">${i}</th>`).join('')}</tr></thead><tbody>${[4, 3, 2, 1].map(p => `<tr><th scope="row">${p}</th>${[1, 2, 3, 4].map(i => cell(p, i)).join('')}</tr>`).join('')}</tbody></table></div>`;
  const rows = Object.entries(B.RISKS).map(([k, r], n) => {
    const x = L.risks[k]; const sc = B.riskScore(x.p, x.i); const lv = B.riskLevel(sc);
    const sp = ++seq; cbs[sp] = v => act(() => B.setRisk(L, k, { p: v }));
    const si = ++seq; cbs[si] = v => act(() => B.setRisk(L, k, { i: v }));
    const st = ++seq; cbs[st] = v => act(() => B.setRisk(L, k, { treatment: v }), 'Traitement enregistré.');
    const so = ++seq; cbs[so] = v => act(() => B.setRisk(L, k, { owner: v }));
    const sel = (key, val, lab) => `<select class="bc-in bc-num" data-change="${key}" aria-label="${esc(lab)}">${[1, 2, 3, 4].map(v => `<option${v === val ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
    return row([`<b>${n + 1}. ${esc(r.label)}</b><br><span class="bc-sub">${esc(r.cause)} · ${esc(r.procs.map(id => B.PROCS[id].label).join(', '))}</span>`, sel(sp, x.p, 'Vraisemblance ' + r.label), sel(si, x.i, 'Gravité ' + r.label), tag(lv + ' · ' + sc, sc >= 12 ? 'bad' : sc >= 8 ? 'warn' : 'mute'), `<select class="bc-in" data-change="${st}" aria-label="Traitement ${esc(r.label)}"><option value="">— Choisir —</option>${Object.entries(B.TREATMENTS).map(([v, l]) => `<option value="${v}"${x.treatment === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`, `<select class="bc-in" data-change="${so}" aria-label="Propriétaire ${esc(r.label)}">${personOpts(x.owner)}</select>`], [r.label, x.p, x.i, sc, x.treatment, who(x.owner)]);
  });
  return `<p class="bc-lead">Appréciation des risques de perturbation (ISO 22301 § 8.2.3) : la BIA dit ce que coûte l’arrêt, les risques disent ce qui peut le provoquer. Les deux ensemble orientent les stratégies.</p><div class="bc-grid2">${panel('Carte des risques', heat)}${panel('Lecture', `<ul class="bc-list"><li><b>Critique</b> (12 à 16) : traitement prioritaire, suivi en comité.</li><li><b>Élevé</b> (8 à 11) : plan de traitement daté ; acceptation interdite sans décision de la direction.</li><li><b>Moyen</b> (4 à 7) : réduction si le coût est proportionné.</li><li><b>Faible</b> : surveillance.</li></ul>`)}</div>` + panel('Registre des risques', table('risks', ['Risque', 'Vraisemblance', 'Gravité', 'Niveau', 'Traitement', 'Propriétaire'], rows, { label: 'les risques' }));
}
function sitrep() {
  const r = B.sitrep(L); if (!r) return noCrisis();
  const sec = (t, items) => `<h4>${esc(t)}</h4><ul class="bc-list">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return `<p class="bc-lead">Point de situation généré à partir de la main courante et des sondes, à relire et lire tel quel en cellule toutes les 30 minutes. Format : faits, impacts, état technique, prochain point.</p>` +
    `<article class="bc-sitrep" aria-label="Point de situation"><header><b>POINT DE SITUATION</b><span>${esc(r.when)}</span></header>${sec('Faits établis', r.facts)}${sec('Impacts métier', r.impacts)}${sec('État technique', r.tech)}<p class="bc-next">${esc(r.next)}</p></article>` +
    callout('Discipline', 'Un fait se date et se source. Une hypothèse se signale comme telle, et ne sort jamais de la cellule. Le porte-parole s’appuie sur ce document, pas sur les échanges du couloir.');
}
function mco() {
  const rows = Object.entries(B.MCO).map(([k, m]) => { const late = B.mcoLate(L, k);
    return row([esc(m.label), 'tous les ' + m.every + ' mois', esc(L.mco[k]), esc(B.mcoDue(L, k)), late ? tag('En retard', 'bad') : tag('À jour', 'ok'), btn('Marquer comme fait', () => act(() => B.markReviewed(L, k), 'Échéance mise à jour.'), 'bc-small')], [m.label, m.every, L.mco[k], B.mcoDue(L, k), late ? 0 : 1, 0]); });
  const late = Object.keys(B.MCO).filter(k => B.mcoLate(L, k)).length;
  return `<p class="bc-lead">Un plan non entretenu se périme en silence : numéros changés, serveurs renommés, fournisseurs remplacés. Le maintien en condition planifie les revues et se déclenche aussi à chaque changement.</p><div class="bc-budget">${meter('Éléments à jour', Object.keys(B.MCO).length - late, Object.keys(B.MCO).length)}</div>` +
    panel('Échéancier', table('mco', ['Élément', 'Fréquence', 'Dernière revue', 'Échéance', 'État', ''], rows, { label: 'l’échéancier' })) +
    panel('Déclencheurs de revue hors calendrier', `<ul class="bc-list"><li>Changement d’infrastructure touchant un processus de criticité 1 ou 2 (nouveau serveur, nouvelle adresse, nouvelle version majeure)</li><li>Nouveau fournisseur critique ou changement de contrat</li><li>Départ ou arrivée d’un titulaire ou d’un suppléant de la cellule</li><li>Après chaque exercice et chaque activation réelle (§ 8.6)</li></ul>`);
}
function exerciseView() {
  const e = L.exercises.find(x => x.id === arg); if (!e) return callout('Exercice introuvable', 'Cette référence n’existe pas.', 'bad') + link('exercises', 'Retour au programme');
  const lc = ++seq; cbs[lc] = v => act(() => B.setExercise(L, e.id, { lead: v }));
  const obs = Object.entries(B.PEOPLE).map(([k, p]) => { const c = ++seq; cbs[c] = () => act(() => B.setExercise(L, e.id, { observer: k })); return `<label class="bc-check bc-compact"><input type="checkbox" data-change="${c}"${(e.observers || []).includes(k) ? ' checked' : ''}${e.status === 'Annulé' ? ' disabled' : ''}><span>${esc(p.name)}</span></label>`; }).join('');
  const next = e.status === 'Planifié' ? btn('Marquer comme préparé', () => act(() => B.setExercise(L, e.id, { status: 'Préparé' }), 'Exercice préparé.'), 'bc-primary') : e.status === 'Préparé' ? btn('Marquer comme réalisé', () => act(() => B.setExercise(L, e.id, { status: 'Réalisé' }), 'Exercice réalisé.'), 'bc-primary') : '';
  const fl = (e.findings || []).map(f => row([tag({ ecart: 'Écart', point: 'Point d’attention', bonne: 'Bonne pratique' }[f.kind], f.kind === 'ecart' ? 'bad' : f.kind === 'point' ? 'warn' : 'ok'), esc(f.text)]));
  return `<h2 class="bc-h2">${esc(e.id)} · ${esc(e.scenario)}</h2>` + `<div class="bc-grid2">${panel('Cadrage', kv([['Type', esc(B.EX_TYPES[e.type].label)], ['Date', esc(e.date)], ['Objectif mesurable', esc(B.EX_GOALS[e.type][e.goal])], ['Statut', tag(e.status, e.status === 'Annulé' ? 'mute' : 'info')]]) + `<div class="bc-actions">${next}</div>`)}
  ${panel('Animation et observation', field('Animateur', `<select class="bc-in" data-change="${lc}">${personOpts(e.lead || '')}</select>`, 'Il conduit le chronogramme et injecte les stimuli ; il ne joue pas.') + `<p class="bc-help">Observateurs (ils notent, sans intervenir) :</p><div class="bc-obs">${obs}</div>`)}</div>` +
    panel('Grille d’observation', `<p class="bc-help">Critères observables, cochés par les observateurs pendant l’exercice.</p>` + B.OBS_GRID[e.type].map((c, i) => { const k = ++seq; cbs[k] = () => act(() => B.toggleObs(L, e.id, i)); return `<label class="bc-check"><input type="checkbox" data-change="${k}"${(e.observed || []).includes(i) ? ' checked' : ''}${e.status !== 'Réalisé' ? ' disabled' : ''}><span>${esc(c)}</span></label>`; }).join('') + `<p class="bc-sub">${(e.observed || []).length} / ${B.OBS_GRID[e.type].length} critères observés</p>`) +
    panel('Constats', table('fd-' + e.id, ['Nature', 'Constat'], fl, { search: false, empty: 'Aucun constat saisi.' }) + (e.status === 'Réalisé' ? form('Constat', field('Nature', select('kind', [['ecart', 'Écart au plan'], ['point', 'Point d’attention'], ['bonne', 'Bonne pratique']], 'ecart')) + field('Constat', input('text', '', 'maxlength="160"')), 'Ajouter le constat', f => B.addFinding(L, e.id, f)) : '<p class="bc-help">Les constats se saisissent une fois l’exercice réalisé, au RETEX à chaud puis à froid.</p>'));
}
const VIEWS = { annex, kpi, calendar, gaps, suppliers, calltree, resources, risks, sitrep, mco, exercise: exerciseView, home, policy, infra, bia, process: processView, interviews, matrix, deps, options, option: optionView, strategies, decisions, plans, pra, reflex, reflexd: reflexView, contacts, cell, comms, commd: commView, crisis, actions, recovery, retex, exercises, scenarios, iso, reviews, journal, search };

/* ---------------------------------------------------------------------- rendu */
function topSearch() { const k = ++seq; forms[k] = f => { tables.__search = String(f.q || '').trim(); go('search'); }; return `<form class="bc-gsearch" data-form="${k}" role="search">${svg(ICON.search, 14)}<input name="q" type="search" value="${esc(page === 'search' ? tables.__search || '' : '')}" placeholder="Rechercher dans Continuité" aria-label="Recherche dans Continuité" autocomplete="off" spellcheck="false"></form>`; }
function account() {
  const k = ++seq; cbs[k] = () => { menu = !menu; render(); };
  const j = ++seq; cbs[j] = () => { menu = false; go('journal'); };
  const p = ++seq; cbs[p] = () => { menu = false; go('policy'); };
  return `<div class="bc-acct"><button type="button" class="bc-acctb" data-bc="${k}" aria-haspopup="menu" aria-expanded="${menu}" aria-label="Menu du compte"><span class="bc-av" aria-hidden="true">RI</span><span class="bc-acctn"><b>Responsable infrastructure</b><small>Aurora · Contributeur PCA</small></span>${svg(ICON.chev, 14)}</button>${menu ? `<div class="bc-menu" role="menu"><div class="bc-menuh"><span class="bc-av bc-av-l" aria-hidden="true">RI</span><div><b>Responsable infrastructure</b><small>DSI Aurora · Contributeur PCA</small></div></div><button type="button" role="menuitem" data-bc="${j}">Mes actions dans le journal</button><button type="button" role="menuitem" data-bc="${p}">Politique de continuité</button><button type="button" role="menuitem" disabled>Se déconnecter</button></div>` : ''}</div>`;
}
function render(navigated) {
  if (destroyed) return;
  const keepScroll = !navigated && root.querySelector('.bc-main')?.scrollTop;
  const focusKey = !navigated && document.activeElement && root.contains(document.activeElement) ? (document.activeElement.getAttribute('aria-label') || document.activeElement.name || '') : '';
  seq = 0; cbs = {}; forms = {};
  const cur = PARENT[page] || page;
  let body; try { body = VIEWS[page](); } catch (e) { body = callout('Erreur d’affichage', esc(e.message), 'bad'); }
  const nav = NAV.map(([g, ic, items]) => `<div class="bc-ng"><p class="bc-ngt">${svg(ic, 15)}<span>${esc(g)}</span></p>${items.map(([r, l]) => { const k = ++seq; cbs[k] = () => go(r); return `<button type="button" class="bc-ni${r === cur ? ' bc-ni-on' : ''}" data-bc="${k}"${r === cur ? ' aria-current="page"' : ''}>${esc(l)}${r === 'crisis' && L.crisis && !L.crisis.closed ? ' <i class="bc-dot" aria-label="crise en cours"></i>' : ''}</button>`; }).join('')}</div>`).join('');
  const grp = NAV.find(g => g[2].some(([r]) => r === cur));
  const sep = '<span class="bc-cs" aria-hidden="true">›</span>';
  const crumbs = page === 'home' ? '' : link('home', 'Accueil', 'bc-crumb') + (grp ? sep + `<span>${esc(grp[0])}</span>` : '') + (cur !== page ? sep + link(cur, TITLES[cur], 'bc-crumb') : '');
  const rk = ++seq; cbs[rk] = () => { refreshed = L.t; render(); ctx.toast('Données actualisées.'); };
  const alerts = (L.crisis && !L.crisis.closed ? 1 : 0) + Object.keys(B.MCO).filter(k => B.mcoLate(L, k)).length;
  const nk = ++seq; cbs[nk] = () => go(L.crisis && !L.crisis.closed ? 'crisis' : 'mco');
  root.innerHTML = `<header class="bc-top"><div class="bc-brand"><span class="bc-logo" aria-hidden="true">${svg('M12 3 4 7v6c0 4.5 3.4 7.7 8 9 4.6-1.3 8-4.5 8-9V7zM9 12l2 2 4-4', 18)}</span><b>Continuité</b><span>Aurora</span></div>${topSearch()}<div class="bc-topr">${L.crisis && !L.crisis.closed ? tag('Crise active', 'bad') : tag('Veille', 'ok')}<span class="bc-clock">${esc(B.dayFr(L))} · ${esc(B.hhmm(L))}</span><button type="button" class="bc-btn bc-icon bc-bell" data-bc="${nk}" aria-label="Notifications : ${alerts} élément${alerts > 1 ? 's' : ''} à traiter" title="Notifications">${svg(ICON.bell)}${alerts ? `<i>${alerts}</i>` : ''}</button>${account()}</div></header>
  <div class="bc-shell"><nav class="bc-nav" aria-label="Navigation de la console">${nav}</nav><main class="bc-main">${crumbs ? `<nav class="bc-crumbs" aria-label="Fil d’Ariane">${crumbs}</nav>` : ''}<div class="bc-pagehead"><h1 class="bc-h1" tabindex="-1">${esc(TITLES[page])}</h1><div class="bc-cmdbar"><span class="bc-sub">Données au ${esc(B.hhmm(L, refreshed))}</span>${btn('Actualiser', cbs[rk], 'bc-small bc-ghost', { icon: 'refresh' })}</div></div>${notice ? `<div class="bc-notice bc-${notice.tone}" role="status" aria-live="polite">${esc(notice.text)}</div>` : '<div class="bc-notice" aria-live="polite" hidden></div>'}${body}</main></div>
  ${modal ? `<div class="bc-overlay"><div class="bc-modal" role="dialog" aria-modal="true" aria-labelledby="bc-mt"><h3 id="bc-mt">${esc(modal.title)}</h3><p>${esc(modal.body)}</p><div class="bc-actions">${btn(esc(modal.label), () => { const f = modal.fn; modal = null; f(); }, 'bc-primary')}${btn('Annuler', () => { modal = null; render(); }, '')}</div></div></div>` : ''}`;
  const main = root.querySelector('.bc-main');
  if (keepScroll) main.scrollTop = keepScroll;
  if (navigated) root.querySelector('.bc-h1')?.focus({ preventScroll: true });
  else if (focusKey) { const f = Array.from(root.querySelectorAll('[aria-label],[name]')).find(n => (n.getAttribute('aria-label') || n.name) === focusKey); f?.focus({ preventScroll: true }); }
  lastSeq = L.seq;
}
function onClick(e) {
  if (menu && !e.target.closest('.bc-acct')) { menu = false; render(); return; }
  const b = e.target.closest('[data-bc]'); if (!b || b.disabled || !root.contains(b)) return;
  const fn = cbs[b.dataset.bc]; if (fn) fn();
}
function onChange(e) {
  const t = e.target; const k = t.dataset && t.dataset.change; if (!k) return;
  const fn = cbs[k]; if (fn) fn(t.type === 'checkbox' || t.type === 'radio' ? t.checked : t.value);
}
function onInput(e) {
  const t = e.target; if (!t.dataset || !t.dataset.filter) return;
  const fn = cbs[t.dataset.filter]; const pos = t.selectionStart; if (fn) { fn(t.value); const n = root.querySelector('.bc-search'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { /* rien */ } } }
}
function onSubmit(e) {
  const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault();
  const data = Object.fromEntries(new FormData(f).entries()); const err = f.querySelector('.bc-err');
  try { forms[f.dataset.form](data); ctx.changed(); render(); }
  catch (er) { if (err) err.textContent = er.message; ctx.changed(); }
}
function onKey(e) { if (e.key === 'Escape' && (modal || menu)) { modal = null; menu = false; render(); } }
root.addEventListener('click', onClick);
root.addEventListener('change', onChange);
root.addEventListener('input', onInput);
root.addEventListener('submit', onSubmit);
root.addEventListener('keydown', onKey);
go(L.ui.route || 'home', true, true);
const timer = setInterval(() => { if (destroyed || L.seq === lastSeq || modal) return; if (root.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; render(); }, 900);
return { go: r => go(r, true), destroy() { destroyed = true; clearInterval(timer); root.remove(); } };
};
})(typeof window !== 'undefined' ? window : globalThis);

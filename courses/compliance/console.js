/* Uptime · Conformité — console web « Aurora GRC » (grc.aurora.local) : pilotage NIS2, SMSI ISO 27001,
   registre RGPD, violations, preuves et non-conformités. Lit et modifie l'état partagé L via CPL.act. */
(function (G) {
'use strict';
const CPL = G.CPL, U = CPL.util;
const GRC = 'grc.aurora.local';
// registre initial des fournisseurs (A.5.19 à A.5.22, NIS2 art. 21.2.d), instancié par createLab
CPL.defaultSuppliers = () => [
  { id: 'F-01', name: 'Ondalis', service: 'Maintenance applicative d\'Aurora Revente et SOC managé', contract: 'ONX-2024-07 (3 ans)', crit: 'Critique', access: 'Compte ondalis-maint (SSH srv-web01), compte adm-ondalis (AD)', dcp: true, cert: 'ISO/IEC 27001 (périmètre SOC uniquement)', clauses: { secu: true, incident: true, audit: false, soustrait: true, reversib: true, rgpd28: false }, review: null, note: 'Ondalis accède aux données des vendeurs (dont les IBAN) pour la maintenance : sans contrat conforme à l\'article 28, Aurora ne maîtrise pas ce sous-traitant.', noteKind: 'warn' },
  { id: 'F-02', name: 'TicketPlus', service: 'Partenaire de revente (synchronisation des annonces)', contract: 'Convention de partenariat 2025', crit: 'Importante', access: 'Clé d\'API partenaire (accès à l\'export des membres)', dcp: true, cert: '', clauses: { secu: false, incident: false, audit: false, soustrait: false, reversib: false, rgpd28: false }, review: null, note: 'La clé partenaire ouvre l\'export complet des membres et des comptes de versement : minimisation et restriction de l\'API à revoir (A.8.3, art. 25 RGPD).', noteKind: 'bad' },
  { id: 'F-03', name: 'Mailrise', service: 'Routage des courriels et de la lettre d\'information', contract: 'Conditions générales + DPA 2025', crit: 'Standard', access: 'Aucun accès au SI (fichiers d\'envoi pseudonymisés)', dcp: true, cert: 'Data Privacy Framework (certification en vigueur)', clauses: { secu: true, incident: true, audit: false, soustrait: true, reversib: true, rgpd28: true }, review: U.at(1, 0) - 200 * 1440 },
  { id: 'F-04', name: 'PayNova', service: 'Prestataire de paiement (billetterie, boutique, revente)', contract: 'Contrat d\'acceptation 2023', crit: 'Critique', access: 'Redirection vers la page de paiement (aucune donnée de carte chez Aurora)', dcp: true, cert: 'PCI DSS v4.0.1 — prestataire de niveau 1', clauses: { secu: true, incident: true, audit: true, soustrait: true, reversib: true, rgpd28: true }, review: U.at(1, 0) - 90 * 1440 },
  { id: 'F-05', name: 'Paie Conseil', service: 'Cabinet de paie externalisé', contract: 'Lettre de mission 2022', crit: 'Importante', access: 'Dépôt mensuel chiffré des variables de paie', dcp: true, cert: '', clauses: { secu: true, incident: true, audit: false, soustrait: true, reversib: true, rgpd28: true }, review: U.at(1, 0) - 400 * 1440 },
  { id: 'F-06', name: 'Saveurs & Tribunes', service: 'Restauration au stade (concession)', contract: 'Convention d\'occupation 2021', crit: 'Standard', access: 'Lien internet partagé au stade (VLAN dédié, isolé du SI)', dcp: false, cert: '', clauses: { secu: false, incident: false, audit: false, soustrait: false, reversib: false, rgpd28: false }, review: null },
];

CPL.mountConsole = function (el, ctx) {
const L = ctx.L;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
const local = { q: '', soaQ: '', soaTheme: '', soaStatus: '', soaOnlyExcl: false, riskView: 'brut', msg: null, modal: null, evCheck: {}, logQ: '' };
let destroyed = false;

// ------------------------------------------------------------------ composants
const ICON = {
  home: 'M3 11l9-8 9 8v10H5V11', log: 'M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5', nis2: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z', scope: 'M4 4h16v16H4z M4 9h16 M9 9v11',
  assets: 'M4 7h16v4H4z M4 13h16v4H4z M7 9h.01 M7 15h.01', risks: 'M12 3 2 20h20z M12 10v4 M12 17h.01', soa: 'M5 3h14v18H5z M8 8l2 2 4-4 M8 15h8', plan: 'M4 6h16 M4 12h10 M4 18h7 M18 15l2 2-4 4',
  ropa: 'M6 3h12v18H6z M9 7h6 M9 11h6 M9 15h4', dpia: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v6l4 2', breach: 'M12 2v4 M12 18v4 M4.9 4.9l2.8 2.8 M16.3 16.3l2.8 2.8 M2 12h4 M18 12h4 M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0',
  evidence: 'M14 3H6v18h12V7z M14 3v4h4 M9 13l2 2 4-4', nc: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M9 9l6 6 M15 9l-6 6', review: 'M4 5h16v11H8l-4 4z M8 9h8 M8 12h5',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M21 21l-5-5', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 3', check: 'M5 12l5 5 9-10', warn: 'M12 3 2 20h20z M12 10v4 M12 17h.01',
};
const ico = (n, s = 16) => `<svg class="cp-ico" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[n] || ICON.log}"/></svg>`;
const opt = (v, l, s) => `<option value="${esc(v)}"${s ? ' selected' : ''}>${esc(l)}</option>`;
const fid = n => 'cp-' + n.replace(/[^\w-]/g, '_');
const sel = (name, label, list, cur, extra = '') => `<label class="cp-f" for="${fid(name)}"><span>${label}</span><select id="${fid(name)}" name="${name}" ${extra}>${list.map(x => Array.isArray(x) ? opt(x[0], x[1], String(x[0]) === String(cur)) : opt(x, x, String(x) === String(cur))).join('')}</select></label>`;
const inp = (name, label, val, type = 'text', extra = '') => `<label class="cp-f" for="${fid(name)}"><span>${label}</span><input id="${fid(name)}" name="${name}" type="${type}" value="${esc(val)}" ${extra}></label>`;
const ta = (name, label, val, rows = 3, extra = '') => `<label class="cp-f cp-f-wide" for="${fid(name)}"><span>${label}</span><textarea id="${fid(name)}" name="${name}" rows="${rows}" ${extra}>${esc(val)}</textarea></label>`;
const chk = (name, label, on, val = '1') => `<label class="cp-chk"><input type="checkbox" name="${name}" value="${esc(val)}"${on ? ' checked' : ''}><span>${label}</span></label>`;
const radio = (name, label, on, val) => `<label class="cp-chk"><input type="radio" name="${name}" value="${esc(val)}"${on ? ' checked' : ''}><span>${label}</span></label>`;
const btn = (label, act, cls = '', extra = '') => `<button type="button" class="cp-btn ${cls}" data-cp="${esc(act)}" ${extra}>${label}</button>`;
const link = (label, route) => `<button type="button" class="cp-link" data-cp="go:${esc(route)}">${label}</button>`;
const badge = (t, k = 'n') => `<span class="cp-badge cp-b-${k}">${esc(t)}</span>`;
const card = (title, body, tools = '', cls = '') => `<section class="cp-card ${cls}"><header class="cp-card-h"><h3>${title}</h3>${tools ? `<div class="cp-tools">${tools}</div>` : ''}</header><div class="cp-card-b">${body}</div></section>`;
const kpi = (label, value, sub, kind = 'n', route = '') => `<${route ? `button type="button" data-cp="go:${route}"` : 'div'} class="cp-kpi cp-k-${kind}"><span class="cp-kpi-l">${label}</span><strong>${value}</strong><small>${sub}</small></${route ? 'button' : 'div'}>`;
const note = (html, kind = 'info') => `<div class="cp-note cp-n-${kind}" ${kind === 'err' ? 'role="alert"' : ''}>${ico(kind === 'ok' ? 'check' : kind === 'info' ? 'log' : 'warn')}<div>${html}</div></div>`;
const table = (heads, rows, cls = '') => `<div class="cp-tw"><table class="cp-t ${cls}"><thead><tr>${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr><td colspan="${heads.length}" class="cp-empty">Aucun élément.</td></tr>`}</tbody></table></div>`;
const dt = m => m == null ? '—' : `<time>${U.fmt(m)}</time>`;
const stBadge = s => badge(s, { 'Mise en œuvre': 'ok', Partielle: 'warn', Planifiée: 'info', Exclue: 'mute', 'À lancer': 'bad', 'En cours': 'info', Terminée: 'ok', Ouverte: 'bad', 'Analyse en cours': 'warn', 'Soumise à l\'auditeur': 'info', Clôturée: 'ok' }[s] || 'n');
const score = (l, i) => l * i;
const lvl = v => v >= 12 ? ['Critique', 'bad'] : v >= 8 ? ['Élevé', 'warn'] : v >= 4 ? ['Modéré', 'info'] : ['Faible', 'ok'];
const msg = () => local.msg ? note(local.msg.html, local.msg.kind) : '';
const ownerOpts = [['', '— Choisir —']].concat(CPL.OWNERS.map(o => [o, o]));
const dicp = ['0 — non évalué', '1 — faible', '2 — moyen', '3 — fort', '4 — critique'].map((l, i) => [i, l]);

// ------------------------------------------------------------------ structure
const NAV = [
  ['Pilotage', [['home', 'Tableau de bord', 'home'], ['metrics', 'Indicateurs (9.1)', 'soa'], ['log', 'Journal d\'activité', 'log']]],
  ['NIS2', [['nis2', 'Qualification', 'nis2'], ['nis2/register', 'Enregistrement', 'nis2'], ['nis2/measures', 'Mesures (art. 21)', 'nis2'], ['nis2/gov', 'Gouvernance (art. 20)', 'nis2'], ['nis2/incidents', 'Incidents (art. 23)', 'nis2']]],
  ['ISO/IEC 27001', [['scope', 'Domaine d\'application', 'scope'], ['assets', 'Actifs', 'assets'], ['risks', 'Risques', 'risks'], ['soa', 'Déclaration d\'applicabilité', 'soa'], ['plan', 'Plan de traitement', 'plan'], ['suppliers', 'Fournisseurs', 'assets'], ['reqs', 'Exigences légales', 'log']]],
  ['RGPD', [['ropa', 'Registre (art. 30)', 'ropa'], ['dpia', 'AIPD (art. 35)', 'dpia'], ['breaches', 'Violations (art. 33-34)', 'breach']]],
  ['Audit', [['evidence', 'Preuves', 'evidence'], ['ncs', 'Non-conformités', 'nc'], ['audits', 'Programme d\'audit', 'review'], ['review', 'Revue de direction', 'review']]],
];
const TITLES = { home: 'Tableau de bord', log: 'Journal d\'activité', nis2: 'NIS2 · Qualification', 'nis2/register': 'NIS2 · Enregistrement', 'nis2/measures': 'NIS2 · Mesures de gestion des risques', 'nis2/gov': 'NIS2 · Gouvernance', 'nis2/incidents': 'NIS2 · Notification des incidents', scope: 'Domaine d\'application du SMSI', assets: 'Inventaire des actifs', risks: 'Registre des risques', soa: 'Déclaration d\'applicabilité', plan: 'Plan de traitement des risques', ropa: 'Registre des activités de traitement', dpia: 'Analyses d\'impact (AIPD)', breaches: 'Registre des violations', evidence: 'Preuves', ncs: 'Non-conformités', review: 'Revue de direction', metrics: 'Indicateurs de sécurité', search: 'Recherche', 'soa-export': 'Export de la DdA', suppliers: 'Fournisseurs', supplier: 'Fournisseur', reqs: 'Exigences légales et contractuelles', audits: 'Programme d\'audit', asset: 'Actif', risk: 'Risque', ropa: 'Registre des activités de traitement', dpia: 'AIPD', breach: 'Violation de données', nc: 'Non-conformité' };
const root = document.createElement('div'); root.className = 'cp-root'; el.appendChild(root);

function go(r) { local.msg = null; L.ui.route = r; ctx.setUrl(GRC + '/' + r); render(); ctx.changed(); const m = root.querySelector('.cp-main'); if (m) m.scrollTop = 0; }
function tell(html, kind = 'ok') { local.msg = { html, kind }; }
// applique une action métier ; renvoie true si elle a réussi
function act(op, a, okMsg) {
  const last = L.log[L.log.length - 1]; const r = CPL.act(L, op, a);
  const good = r === true || L.log[L.log.length - 1] !== last;
  if (good) { L.now += 1; if (okMsg) { tell(okMsg, 'ok'); ctx.toast(okMsg); } } else tell(esc(r), 'err');
  ctx.changed(); return good ? (r === true ? true : r) : false;
}
function form(scope) {
  const o = {}; (scope || root).querySelectorAll('[name]').forEach(f => {
    if (f.type === 'checkbox') { if (!(f.name in o)) o[f.name] = []; if (f.checked) o[f.name].push(f.value); }
    else if (f.type === 'radio') { if (f.checked) o[f.name] = f.value; else if (!(f.name in o)) o[f.name] = null; }
    else o[f.name] = f.value;
  });
  return o;
}
// fiche de détail → liste parente (navigation active et fil d'Ariane)
const PARENT = { asset: 'assets', risk: 'risks', supplier: 'suppliers', nc: 'ncs', breach: 'breaches', 'soa-export': 'soa', search: '' };
function frame(route, body) {
  const [base, sub] = route.split('/'); const nis = route.startsWith('nis2');
  const active = nis ? route.split('/').slice(0, 2).join('/') : PARENT[base] != null ? PARENT[base] : base;
  const openNC = L.ncs.filter(n => n.status !== 'Clôturée').length; const br = L.breaches.filter(b => !b.closed).length;
  const count = { ncs: openNC, breaches: br }; const nAl = alerts().length;
  const grp = NAV.find(([, items]) => items.some(([r]) => r === active));
  const item = grp && grp[1].find(([r]) => r === active);
  const crumbs = [[grp ? grp[0] : 'Aurora GRC', '']];
  if (item && (sub && !nis || PARENT[base])) crumbs.push([item[1], active]);
  crumbs.push([nis ? (item ? item[1] : 'NIS2') : sub && !nis ? sub : (TITLES[route] || TITLES[base] || 'Fiche'), null]);
  if (base === 'soa-export') crumbs[crumbs.length - 1][0] = TITLES['soa-export'];
  if (base === 'search') crumbs.splice(0, crumbs.length, ['Aurora GRC', ''], ['Recherche', null]);
  return `<div class="cp-app">
  <header class="cp-hdr">
    <div class="cp-brand"><svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><path d="M16 3 4 8v8c0 7 5 11.5 12 13 7-1.5 12-6 12-13V8z" class="cp-brand-s"/><path d="M10 16l4 4 8-9" class="cp-brand-c"/></svg><b>Aurora GRC</b></div>
    <span class="cp-org" title="Organisation">${ico('assets', 14)}<span>Aurora Sport SAS</span></span>
    <label class="cp-gsearch">${ico('search', 15)}<span class="cp-sr">Recherche globale</span><input type="search" data-cp-input="q" data-cp-enter="search" value="${esc(local.q || '')}" placeholder="Rechercher une mesure, un risque, un traitement… (8.15, R-07, T-05)"></label>
    <div class="cp-hdr-r"><button type="button" class="cp-hbtn" data-cp="go:home" title="À traiter : ${nAl}" aria-label="Notifications : ${nAl} point(s) à traiter">${ico('bell', 18)}${nAl ? `<i>${nAl > 9 ? '9+' : nAl}</i>` : ''}</button><span class="cp-acct" title="Connecté : quentin@aurora-sport.fr · rôle Contributeur SMSI"><span class="cp-user" aria-hidden="true">QL</span><span class="cp-acct-t"><b>Quentin L.</b><small>Contributeur SMSI</small></span></span></div>
  </header>
  <aside class="cp-side" aria-label="Navigation de la GRC">
    ${NAV.map(([g, items]) => `<div class="cp-nav-g"><span class="cp-nav-t">${g}</span>${items.map(([r, l, i]) => `<button type="button" class="cp-nav${active === r ? ' on' : ''}" data-cp="go:${r}" ${active === r ? 'aria-current="page"' : ''} title="${l}">${ico(i)}<span>${l}</span>${count[r] ? `<em>${count[r]}</em>` : ''}</button>`).join('')}</div>`).join('')}
    <p class="cp-side-f">Référentiels : ISO/IEC 27001:2022 · directive (UE) 2022/2555 · RGPD</p>
  </aside>
  <div class="cp-body">
    <div class="cp-pghead"><nav class="cp-crumb" aria-label="Fil d'Ariane">${crumbs.map(([l, r], k) => k === crumbs.length - 1 ? `<b aria-current="page">${esc(l)}</b>` : r ? `${link(esc(l), r)}<span aria-hidden="true">›</span>` : `<span>${esc(l)}</span><span aria-hidden="true">›</span>`).join('')}</nav><span class="cp-clock" title="Heure de Paris">${ico('clock', 14)} ${U.fmt(L.now)}</span></div>
    <main class="cp-main" tabindex="-1">${msg()}${body}</main>
  </div></div>${local.modal ? modalHtml() : ''}`;
}
function modalHtml() { const m = local.modal; return `<div class="cp-modal-bg" data-cp="modal-close"><div class="cp-modal" role="dialog" aria-modal="true" aria-labelledby="cp-modal-t" tabindex="-1"><h3 id="cp-modal-t">${m.title}</h3><div class="cp-modal-b">${m.body}</div><div class="cp-actions">${btn('Annuler', 'modal-close', 'cp-ghost')}${btn(m.okLabel || 'Confirmer', 'modal-ok', 'cp-primary')}</div></div></div>`; }
function confirmBox(title, body, okLabel, fn) { local.modal = { title, body, okLabel, fn }; render(); const d = root.querySelector('.cp-modal'); if (d) d.focus(); }

// ------------------------------------------------------------------ alertes de pilotage
function alerts() {
  const a = [];
  if (!L.nis2.status) a.push(['bad', 'Statut NIS2 non qualifié : la direction ne sait pas encore si Aurora est entité essentielle, importante ou hors champ.', 'nis2']);
  else if (L.nis2.status !== 'Hors champ' && !L.nis2.registered) a.push(['warn', 'Qualifiée NIS2 mais pas encore enregistrée auprès de l\'autorité nationale (art. 3.4 et 27).', 'nis2/register']);
  if (!L.nis2.approval) a.push(['warn', 'Mesures de gestion des risques non approuvées par la direction (NIS2 art. 20.1).', 'nis2/gov']);
  if (!L.scope.approved) a.push(['warn', 'Domaine d\'application du SMSI non approuvé (ISO 27001, 4.3).', 'scope']);
  const noOwner = L.assets.filter(x => !x.owner).length; if (noOwner) a.push(['warn', `${noOwner} actif(s) sans propriétaire désigné (A.5.9).`, 'assets']);
  const unj = Object.entries(L.soa).filter(([, c]) => !c.app && (c.just || '').trim().length < 20).length; if (unj) a.push(['bad', `${unj} exclusion(s) de la déclaration d'applicabilité sans justification (6.1.3 d).`, 'soa']);
  const over = L.risks.filter(r => r.rL * r.rI > L.threshold && !L.plan.some(p => p.risk === r.id && p.status !== 'Terminée')).length; if (over) a.push(['bad', `${over} risque(s) résiduel(s) au-dessus du seuil d'acceptation sans action au plan de traitement.`, 'risks']);
  L.ropa.forEach(t => { if (/sans garantie/i.test(t.transfer)) a.push(['bad', `${t.id} ${esc(t.name)} : transfert hors UE sans garantie identifiée (chapitre V).`, 'ropa/' + t.id]); if (t.dur === 'Illimitée') a.push(['warn', `${t.id} ${esc(t.name)} : durée de conservation illimitée (art. 5.1.e).`, 'ropa/' + t.id]); if (t.sens && !t.dpia) a.push(['bad', `${t.id} ${esc(t.name)} : données sensibles sans AIPD (art. 35).`, 'ropa/' + t.id]); });
  L.breaches.forEach(b => { if (b.aware != null && !b.cnil) { const left = b.aware + 72 * 60 - L.now; a.push([left < 12 * 60 ? 'bad' : 'warn', `${b.id} : notification CNIL — ${left > 0 ? 'reste ' + U.durFr(left) : U.durFr(left)}.`, 'breach/' + b.id]); } if (b.aware == null) a.push(['bad', `${b.id} : alerte non qualifiée, prise de connaissance non horodatée.`, 'breach/' + b.id]); });
  L.ncs.filter(n => n.status === 'Ouverte').forEach(n => a.push([n.grade === 'Majeure' ? 'bad' : 'warn', `${n.id} (${n.grade.toLowerCase()}) : ${esc(n.title)} — réponse attendue avant le ${esc(n.due || 'prochain audit')}.`, 'nc/' + n.id]));
  return a;
}

// ------------------------------------------------------------------ vues : pilotage
function vHome() {
  const app = Object.values(L.soa).filter(c => c.app); const impl = app.filter(c => c.status === 'Mise en œuvre').length;
  const resOver = L.risks.filter(r => r.rL * r.rI > L.threshold).length; const al = alerts();
  const br = L.breaches[0]; const brSub = br ? (br.cnil ? 'notifiée à la CNIL' : br.aware != null ? 'CNIL : ' + U.durFr(br.aware + 4320 - L.now) : 'à qualifier') : 'aucune en cours';
  return `<div class="cp-h1"><h2>Tableau de bord</h2><p>État consolidé de la conformité d'Aurora Sport SAS au ${U.fmtD(L.now)} : SMSI ISO/IEC 27001:2022, directive NIS2 et RGPD.</p></div>
  <div class="cp-kpis cp-kpis-3">
    ${kpi('Statut NIS2', esc(L.nis2.status || 'Non qualifié'), L.nis2.registered ? 'enregistré le ' + U.fmtD(L.nis2.regAt) : 'enregistrement à faire', L.nis2.status ? 'info' : 'bad', 'nis2')}
    ${kpi('Mesures applicables', `${app.length}<small>/93</small>`, `${impl} mises en œuvre · ${Math.round(100 * impl / Math.max(1, app.length))} %`, 'n', 'soa')}
    ${kpi('Risques au-dessus du seuil', resOver, `seuil d'acceptation : ${L.threshold} (V × I résiduels)`, resOver ? 'warn' : 'ok', 'risks')}
    ${kpi('Non-conformités', L.ncs.filter(n => n.status !== 'Clôturée').length, `${L.ncs.filter(n => n.grade === 'Majeure' && n.status !== 'Clôturée').length} majeure(s) ouverte(s)`, L.ncs.some(n => n.grade === 'Majeure' && n.status !== 'Clôturée') ? 'bad' : 'n', 'ncs')}
    ${kpi('Violations de données', L.breaches.length, brSub, br && !br.cnil ? 'bad' : 'n', 'breaches')}
    ${kpi('Preuves', L.evidence.length, `${L.evidence.filter(e => e.host !== 'GED').length} techniques · ${L.evidence.filter(e => e.host === 'GED').length} documentaires`, 'n', 'evidence')}
  </div>
  <div class="cp-grid2">
    ${card(`${ico('warn')} À traiter`, al.length ? `<ul class="cp-alerts">${al.map(([k, t, r]) => `<li class="cp-al-${k}"><span>${t}</span>${link('Ouvrir', r)}</li>`).join('')}</ul>` : note('Rien d\'urgent : le tableau est propre.', 'ok'))}
    ${card(`${ico('soa')} Couverture par thème`, `<div class="cp-bars">${Object.entries(CPL.THEMES).map(([n, t]) => { const cs = CPL.ANNEX_A.filter(c => c[0].startsWith(n + '.')); const ap = cs.filter(c => L.soa[c[0]].app); const ok = ap.filter(c => L.soa[c[0]].status === 'Mise en œuvre').length; const p = Math.round(100 * ok / Math.max(1, ap.length)); return `<div class="cp-bar"><span>${n}. ${t} <small>(${cs.length} mesures, ${ap.length} applicables)</small></span><div class="cp-bar-t" role="img" aria-label="${p} % mises en œuvre"><i style="width:${p}%"></i></div><b>${p} %</b></div>`; }).join('')}</div>`)}
  </div>
  ${card(`${ico('log')} Activité récente`, table(['Date', 'Auteur', 'Action'], L.log.slice(-8).reverse().map(x => `<tr><td>${dt(x.t)}</td><td>${esc(x.who)}</td><td>${esc(x.what)}</td></tr>`)), link('Tout le journal', 'log'))}`;
}
function vLog() {
  const q = local.logQ.toLowerCase(); const rows = L.log.slice().reverse().filter(x => !q || (x.who + ' ' + x.what).toLowerCase().includes(q));
  return `<div class="cp-h1"><h2>Journal d'activité</h2><p>Toute modification de la GRC est tracée (A.5.33 Protection des enregistrements). Le journal est en lecture seule.</p></div>
  ${card('Événements', `<div class="cp-filters"><label class="cp-f cp-f-search"><span>Filtrer</span><input type="search" data-cp-input="logQ" value="${esc(local.logQ)}" placeholder="auteur, NC-2026-01, SoA…"></label></div>${table(['Date', 'Auteur', 'Action'], rows.map(x => `<tr><td>${dt(x.t)}</td><td>${esc(x.who)}</td><td>${esc(x.what)}</td></tr>`))}`)}`;
}

// ------------------------------------------------------------------ vues : NIS2
const nis2Tabs = cur => `<nav class="cp-tabs" aria-label="Sections NIS2">${[['nis2', 'Qualification'], ['nis2/register', 'Enregistrement'], ['nis2/measures', 'Mesures art. 21'], ['nis2/gov', 'Gouvernance art. 20'], ['nis2/incidents', 'Incidents art. 23']].map(([r, l]) => `<button type="button" class="cp-tab${cur === r ? ' on' : ''}" data-cp="go:${r}" ${cur === r ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
function vNis2() {
  const o = L.org; const n = L.nis2; const grp = an => CPL.NIS2_SECTORS.filter(s => s.annex === an).map(s => [s.id, s.label]);
  const sectorSel = `<label class="cp-f" for="cp-sector"><span>Activité relevant des annexes</span><select id="cp-sector" name="sector">${opt('', '— Choisir le secteur —', !n.sector)}<optgroup label="Annexe I — secteurs hautement critiques">${grp('I').map(([v, l]) => opt(v, l, n.sector === v)).join('')}</optgroup><optgroup label="Annexe II — autres secteurs critiques">${grp('II').map(([v, l]) => opt(v, l, n.sector === v)).join('')}</optgroup>${opt('aucun', CPL.NIS2_SECTORS.find(s => s.id === 'aucun').label, n.sector === 'aucun')}</select></label>`;
  const res = n.status ? note(`<b>Résultat : ${esc(n.status)}</b>. ${n.status === 'Entité importante' ? 'Annexe II, ou annexe I sans atteindre la taille « grande entreprise » : supervision <b>ex post</b> (art. 33), amendes jusqu\'à 7 M€ ou 1,4 % du chiffre d\'affaires mondial (art. 34.5).' : n.status === 'Entité essentielle' ? 'Annexe I et grande entreprise : supervision <b>ex ante et ex post</b> (art. 32), amendes jusqu\'à 10 M€ ou 2 % du chiffre d\'affaires mondial (art. 34.4).' : 'Aucune activité des annexes, ou micro/petite entreprise hors cas particuliers : la directive ne s\'applique pas d\'office.'}`, n.status === 'Hors champ' ? 'warn' : 'info') : '';
  return `<div class="cp-h1"><h2>NIS2 — qualification de l'entité</h2><p>Directive (UE) 2022/2555. La qualification suit la règle générale de l'article 3 : <b>secteur</b> (annexe I ou II) × <b>taille</b> (recommandation 2003/361/CE). Les cas particuliers (DNS, registres de noms de domaine, prestataires de services de confiance qualifiés, désignation par l'État) ne sont pas traités ici, et la loi française de transposition peut préciser le dispositif : vérifie toujours auprès de l'ANSSI.</p></div>${nis2Tabs('nis2')}
  <div class="cp-grid2">
  ${card('Données de l\'organisation', `<dl class="cp-dl"><dt>Raison sociale</dt><dd>${esc(o.name)}</dd><dt>Effectif</dt><dd>${o.employees} salariés</dd><dt>Chiffre d'affaires annuel</dt><dd>${String(o.turnover).replace('.', ',')} M€</dd><dt>Total du bilan</dt><dd>${String(o.balance).replace('.', ',')} M€</dd><dt>Activités</dt><dd>Club professionnel et stade, boutique en ligne, billetterie, <b>Aurora Revente</b> (place de marché en ligne de revente de billets entre supporters, ouverte au public)</dd></dl>`)}
  ${card('Évaluer', `<div class="cp-form" data-scope="q">${sectorSel}${sel('size', 'Catégorie d\'entreprise', [['', '— Choisir —']].concat(CPL.SIZES.map(s => [s.id, s.label])), n.size)}<div class="cp-actions">${btn('Évaluer le statut', 'nis2-qualify', 'cp-primary')}</div></div>${res}`)}
  </div>
  ${note('Effectif, chiffre d\'affaires et bilan s\'apprécient au niveau du groupe : la recommandation 2003/361/CE agrège les entreprises <b>liées</b> (plus de 50 % des droits de vote) et une part des entreprises <b>partenaires</b> (entre 25 % et 50 %). Le considérant 16 de la directive permet toutefois aux États, en appliquant l\'article 6.2 de l\'annexe de cette recommandation, de tenir compte du degré d\'indépendance de l\'entité vis-à-vis de ses partenaires et entreprises liées pour ses réseaux et systèmes d\'information.', 'info')}
  ${card('Ce que change le statut', table(['', 'Entité essentielle', 'Entité importante'], [
    '<tr><th scope="row">Supervision</th><td>Ex ante et ex post (art. 32) : audits, inspections sur place, scans</td><td>Ex post (art. 33) : sur indices de manquement</td></tr>',
    '<tr><th scope="row">Mesures de sécurité</th><td colspan="2">Identiques : art. 21 (approche « tous risques », 10 mesures minimales)</td></tr>',
    '<tr><th scope="row">Notification</th><td colspan="2">Identique : alerte précoce 24 h, notification 72 h, rapport final 1 mois (art. 23)</td></tr>',
    '<tr><th scope="row">Amende maximale</th><td>10 M€ ou 2 % du CA mondial (le plus élevé)</td><td>7 M€ ou 1,4 % du CA mondial (le plus élevé)</td></tr>',
    '<tr><th scope="row">Direction</th><td colspan="2">Approbation des mesures, supervision, formation, responsabilité (art. 20)</td></tr>']))}`;
}
function vNis2Register() {
  const n = L.nis2;
  return `<div class="cp-h1"><h2>NIS2 — enregistrement</h2><p>L'article 3.4 impose de transmettre à l'autorité nationale au moins : nom, adresse et coordonnées à jour (courriel, téléphone), <b>plages d'adresses IP</b>, secteur et sous-secteur, et <b>liste des États membres</b> où l'entité fournit des services. Toute modification se signale sous deux semaines (art. 3.4, dernier alinéa). En France, l'ANSSI recueille ces informations via son service en ligne.</p></div>${nis2Tabs('nis2/register')}
  ${n.status ? '' : note('Qualifie d\'abord l\'entité : on n\'enregistre pas une entité dont on ignore le statut.', 'warn')}
  ${n.registered ? note(`Enregistrement transmis le ${U.fmt(n.regAt)} — point de contact : ${esc(n.contact)}.`, 'ok') : ''}
  ${card('Informations transmises', `<div class="cp-form">${inp('contact', 'Point de contact sécurité (nom, courriel, téléphone)', n.contact, 'text', 'placeholder="RSSI — securite@aurora-sport.fr — 01 00 00 00 00"')}${ta('ranges', 'Plages d\'adresses IP publiques', n.ranges, 3, 'placeholder="203.0.113.0/26 (siège), 198.51.100.64/27 (stade)…"')}${inp('states', 'États membres où les services sont fournis', n.states || 'France')}${inp('sectorLabel', 'Secteur déclaré', (CPL.NIS2_SECTORS.find(s => s.id === n.sector) || { label: '—' }).label, 'text', 'readonly')}<div class="cp-actions">${btn(n.registered ? 'Mettre à jour' : 'Transmettre l\'enregistrement', 'nis2-register', 'cp-primary', n.status && n.status !== 'Hors champ' ? '' : 'disabled')}</div></div>`)}`;
}
function vNis2Measures() {
  const ms = L.nis2.measures;
  return `<div class="cp-h1"><h2>NIS2 — mesures de gestion des risques (art. 21.2)</h2><p>Dix mesures minimales, proportionnées et fondées sur une approche « tous risques ». Chacune est rattachée aux mesures de l'Annexe A qui la couvrent : un SMSI ISO 27001 bien tenu fournit l'essentiel des preuves, mais ne vaut pas conformité automatique.</p></div>${nis2Tabs('nis2/measures')}
  ${card('Correspondance art. 21.2 ↔ Annexe A', table(['Point', 'Exigence', 'Mesures ISO 27001', 'Statut'], CPL.ART21.map(([k, t, ctl]) => `<tr><th scope="row">21.2.${k})</th><td>${esc(t)}</td><td>${ctl.map(c => CPL.ctl(c) ? link(c, 'soa/' + c) : `<span class="cp-mono">${c}</span>`).join(' ')}</td><td><select aria-label="Statut de la mesure 21.2.${k}" data-cp-change="nis2-measure:${k}">${['À lancer', 'Partielle', 'Mise en œuvre'].map(s => opt(s, s, ms[k] === s)).join('')}</select></td></tr>`)))}`;
}
function vNis2Gov() {
  const n = L.nis2; const pending = Object.entries(n.measures).filter(([, s]) => s === 'À lancer').map(([k]) => '21.2.' + k);
  return `<div class="cp-h1"><h2>NIS2 — gouvernance (art. 20)</h2><p>Les organes de direction <b>approuvent</b> les mesures de gestion des risques, <b>supervisent</b> leur mise en œuvre et <b>peuvent être tenus responsables</b> des manquements (art. 20.1). Ils sont <b>tenus de suivre une formation</b>, et les États encouragent une formation régulière du personnel (art. 20.2).</p></div>${nis2Tabs('nis2/gov')}
  <div class="cp-grid2">
  ${card('Approbation par la direction', n.approval ? note(`Approuvé par la direction générale le ${U.fmt(n.approvalAt)}.`, 'ok') : `${pending.length ? note(`Mesures encore « À lancer » : ${pending.join(', ')}. La direction n'approuvera pas un dispositif dont deux mesures n'ont même pas de plan.`, 'warn') : note('Toutes les mesures ont un statut et un plan : le dossier peut passer en comité de direction.', 'info')}<div class="cp-actions">${btn('Enregistrer l\'approbation de la direction générale', 'nis2-approve', 'cp-primary')}</div>`)}
  ${card('Formation des dirigeants', n.training ? note(`Formation cyber des membres du comité de direction planifiée le ${esc(n.trainingAt)}.`, 'ok') : `<div class="cp-form">${inp('trainingDate', 'Date de la session', U.iso(L.now + 30 * 1440), 'date')}<div class="cp-actions">${btn('Planifier la formation', 'nis2-training', 'cp-primary')}</div></div>`)}
  </div>`;
}
function vNis2Inc() {
  const b = L.breaches[0];
  const row = (label, due, at, step, ok) => `<tr><th scope="row">${label}</th><td>${due == null ? '—' : dt(due)}</td><td>${at != null ? badge('Transmis ' + U.fmt(at), at <= due ? 'ok' : 'bad') : due != null && L.now > due ? badge('Délai dépassé', 'bad') : badge('À transmettre', 'warn')}</td><td>${at == null && ok ? btn('Transmettre', 'nis2-step:' + step, 'cp-small') : ''}</td></tr>`;
  let body = note('Aucun incident en cours.', 'info');
  if (b) {
    const nx = b.nis2 || {}; const a = b.aware;
    body = a == null ? note(`${b.id} : la prise de connaissance n'est pas encore horodatée. Les délais NIS2 courent à partir du moment où l'entité <b>a connaissance de l'incident important</b> : qualifie d'abord l'incident dans ${link('la fiche violation', 'breach/' + b.id)}.`, 'warn')
      : table(['Étape (art. 23.4)', 'Échéance', 'État', ''], [
        row('a) Alerte précoce — sans retard injustifié, 24 h max', a + 1440, nx.earlyAt, 'early', true),
        row('b) Notification d\'incident — 72 h max', a + 4320, nx.notifAt, 'notif', nx.earlyAt != null),
        '<tr><th scope="row">c) Rapport intermédiaire</th><td>Sur demande du CSIRT</td><td>' + badge('Non demandé', 'mute') + '</td><td></td></tr>',
        row('d) Rapport final — 1 mois après la notification', nx.notifAt != null ? nx.notifAt + 30 * 1440 : null, nx.finalAt, 'final', nx.notifAt != null)]) +
      note('Destinataire : le CSIRT national (CERT-FR) ou l\'autorité compétente. L\'alerte précoce indique si l\'incident est susceptible d\'être malveillant ou d\'avoir un impact transfrontière ; la notification donne une première évaluation (gravité, impact, indicateurs de compromission). Le rapport final peut être remplacé par un rapport d\'avancement si l\'incident est toujours en cours.', 'info');
  }
  return `<div class="cp-h1"><h2>NIS2 — notification des incidents importants (art. 23)</h2><p>Est « important » un incident qui a causé ou peut causer une perturbation opérationnelle grave ou des pertes financières pour l'entité, ou qui a affecté ou peut affecter d'autres personnes en causant des dommages matériels ou moraux considérables (art. 23.3). Pour certaines entités numériques, dont les places de marché en ligne, le règlement d'exécution (UE) 2024/2690 précise ces critères.</p></div>${nis2Tabs('nis2/incidents')}${card(b ? `${esc(b.id)} — ${esc(b.title)}` : 'Incidents', body)}`;
}

// ------------------------------------------------------------------ vues : ISO/IEC 27001
function vScope() {
  const s = L.scope;
  return `<div class="cp-h1"><h2>Domaine d'application du SMSI (4.3)</h2><p>Le domaine d'application se décide <b>avant</b> l'appréciation des risques : il fixe les limites, les interfaces et les dépendances avec ce qui reste hors du SMSI. Il doit être disponible sous forme d'information documentée. Une exclusion se justifie par l'absence de maîtrise ou d'enjeu, jamais par la difficulté.</p></div>
  ${s.approved ? note(`Domaine d'application approuvé par la direction le ${U.fmt(s.approvedAt)}. Toute modification relancera une approbation.`, 'ok') : ''}
  ${card('Sites et activités', `<div class="cp-scope">${s.sites.map(x => `<fieldset class="cp-scope-row" data-scope="${x.id}"><legend>${esc(x.label)}</legend><div class="cp-inline">${radio('in-' + x.id, 'Inclus', x.in === true, '1')}${radio('in-' + x.id, 'Exclu', x.in === false, '0')}</div>${inp('just-' + x.id, 'Justification ou interface', x.just, 'text', 'placeholder="ex. : exploité par un tiers, réseau et caisses séparés ; interface = lien internet du stade"')}</fieldset>`).join('')}</div><div class="cp-actions">${btn('Enregistrer le périmètre', 'scope-save', 'cp-primary')}</div>`)}
  ${card('Énoncé du domaine d\'application', `<div class="cp-form">${ta('statement', 'Énoncé (activités, sites, interfaces, exclusions)', s.statement, 5, 'placeholder="Le SMSI d\'Aurora Sport SAS couvre…"')}<p class="cp-help">${(s.statement || '').trim().length} caractères — un énoncé utile cite les activités, les sites, les interfaces et justifie chaque exclusion.</p><div class="cp-actions">${btn('Enregistrer l\'énoncé', 'scope-statement')}${btn('Soumettre à l\'approbation de la direction', 'scope-approve', 'cp-primary')}</div></div>`)}`;
}
function vAssets() {
  return `<div class="cp-h1"><h2>Inventaire des actifs (A.5.9)</h2><p>Chaque actif a un <b>propriétaire</b> (une fonction, pas un technicien), et ses besoins de sécurité sont cotés de 1 à 4 en Disponibilité, Intégrité, Confidentialité et Preuve (traçabilité). Les « joyaux » portent les risques les plus lourds.</p></div>
  ${card('Actifs', table(['Réf.', 'Actif', 'Type', 'Hébergement', 'Propriétaire', 'D', 'I', 'C', 'P', ''], L.assets.map(a => `<tr${!a.owner ? ' class="cp-row-warn"' : ''}><td class="cp-mono">${a.id}</td><td>${esc(a.name)} ${a.crown ? badge('joyau', 'info') : ''}</td><td>${esc(a.type)}</td><td>${esc(a.host)}</td><td>${a.owner ? esc(a.owner) : badge('à désigner', 'bad')}</td>${['D', 'I', 'C', 'P'].map(k => `<td class="cp-num">${a[k] || '—'}</td>`).join('')}<td>${link('Modifier', 'asset/' + a.id)}</td></tr>`)))}`;
}
function vAsset(id) {
  const a = L.assets.find(x => x.id === id); if (!a) return note('Actif introuvable.', 'err');
  return `<div class="cp-h1"><h2>${a.id} — ${esc(a.name)}</h2><p>${esc(a.type)} · ${esc(a.host)}</p></div>
  ${card('Propriétaire et besoins de sécurité', `<div class="cp-form cp-cols">${sel('owner', 'Propriétaire', ownerOpts, a.owner)}${sel('D', 'Disponibilité', dicp, a.D)}${sel('I', 'Intégrité', dicp, a.I)}${sel('C', 'Confidentialité', dicp, a.C)}${sel('P', 'Preuve', dicp, a.P)}</div>${a.id === 'A-12' ? note('Les caisses du restaurant sont exploitées par Saveurs & Tribunes sur leur propre réseau : si le restaurant est exclu du domaine d\'application, cet actif relève de l\'interface (A.5.19), pas de l\'inventaire du SMSI.', 'info') : ''}<div class="cp-actions">${btn('Enregistrer', 'asset-save:' + a.id, 'cp-primary')}</div>`)}`;
}
function heat(kind) {
  const cell = (l, i) => { const rs = L.risks.filter(r => (kind === 'brut' ? r.L === l && r.I === i : r.rL === l && r.rI === i)); const v = l * i; return `<td class="cp-heat-${lvl(v)[1]}${v > L.threshold ? ' cp-over' : ''}" title="V${l} × I${i} = ${v}"><div class="cp-heat-c">${rs.map(r => `<button type="button" class="cp-chip" data-cp="go:risk/${r.id}" title="${esc(r.title)}">${r.id}</button>`).join('')}</div></td>`; };
  return `<table class="cp-heat" aria-label="Carte des risques ${kind}s"><tbody>${[4, 3, 2, 1].map(i => `<tr><th scope="row">I${i}</th>${[1, 2, 3, 4].map(l => cell(l, i)).join('')}</tr>`).join('')}<tr><td></td>${[1, 2, 3, 4].map(l => `<th scope="col">V${l}</th>`).join('')}</tr></tbody></table>`;
}
function vRisks() {
  return `<div class="cp-h1"><h2>Registre des risques (6.1.2 et 8.2)</h2><p>Méthode Aurora : vraisemblance (V) × impact (I), de 1 à 4. Seuil d'acceptation fixé par la direction : <b>${L.threshold}</b>. Au-delà, un risque résiduel ne s'accepte pas : il se traite. En deçà, c'est le <b>propriétaire du risque</b> qui l'accepte formellement (6.1.3 f).</p></div>
  <div class="cp-grid2">${card('Carte des risques bruts', heat('brut'))}${card('Carte des risques résiduels', heat('résiduel'))}</div>
  <p class="cp-help">Impact (I) en ordonnée, vraisemblance (V) en abscisse. Cellule encadrée : score V × I au-dessus du seuil d'acceptation (${L.threshold}). Survole une référence pour lire l'intitulé du risque.</p>
  ${card('Registre', table(['Réf.', 'Risque', 'Actif', 'Brut', 'Traitement', 'Mesures', 'Résiduel', 'Propriétaire', 'Acceptation', ''], L.risks.map(r => { const b = r.L * r.I, re = r.rL * r.rI; const planned = L.plan.some(p => p.risk === r.id && p.status !== 'Terminée'); return `<tr><td class="cp-mono">${r.id}</td><td>${esc(r.title)}</td><td class="cp-mono">${r.asset}</td><td>${badge(b + ' ' + lvl(b)[0], lvl(b)[1])}</td><td>${esc(r.treat)}</td><td>${r.ctl.map(c => link(c, 'soa/' + c)).join(' ')}</td><td>${badge(re + (re > L.threshold ? ' > seuil' : ''), re > L.threshold ? 'bad' : 'ok')}${re > L.threshold && planned ? ' ' + badge('plan', 'info') : ''}</td><td>${esc(r.owner)}</td><td>${r.acc ? badge('Accepté ' + U.fmtD(r.acc.at), 'ok') : re > L.threshold ? badge('impossible', 'mute') : badge('à accepter', 'warn')}</td><td>${link('Ouvrir', 'risk/' + r.id)}</td></tr>`; }), 'cp-risks'))}`;
}
function vRisk(id) {
  const r = L.risks.find(x => x.id === id); if (!r) return note('Risque introuvable.', 'err');
  const re = r.rL * r.rI; const pts = L.plan.filter(p => p.risk === r.id);
  const lv = [1, 2, 3, 4].map(x => [x, String(x)]);
  return `<div class="cp-h1"><h2>${r.id} — ${esc(r.title)}</h2><p>Actif ${r.asset} · menace : ${esc(r.threat)} · vulnérabilité : ${esc(r.vuln)}</p></div>
  <div class="cp-grid2">
  ${card('Appréciation et traitement', `<div class="cp-form cp-cols">${sel('L', 'Vraisemblance brute', lv, r.L)}${sel('I', 'Impact brut', lv, r.I)}${sel('treat', 'Option de traitement', CPL.TREATS, r.treat)}${inp('ctl', 'Mesures de l\'Annexe A (séparées par des virgules)', r.ctl.join(', '))}${sel('rL', 'Vraisemblance résiduelle', lv, r.rL)}${sel('rI', 'Impact résiduel', lv, r.rI)}</div><div class="cp-actions">${btn('Enregistrer', 'risk-save:' + r.id, 'cp-primary')}</div>`)}
  ${card('Acceptation du risque résiduel', r.acc ? note(`Risque résiduel ${re} accepté par ${esc(r.acc.by)} le ${U.fmt(r.acc.at)}.`, 'ok') : `<p>Résiduel : <b>${r.rL} × ${r.rI} = ${re}</b> (seuil ${L.threshold}). Propriétaire du risque : <b>${esc(r.owner)}</b>.</p><div class="cp-form">${sel('accBy', 'Accepté par', ownerOpts, '')}${inp('accNote', 'Motif de l\'acceptation', '', 'text', 'placeholder="Mesures en place, coût du traitement supplémentaire disproportionné…"')}<div class="cp-actions">${btn('Enregistrer l\'acceptation', 'risk-accept:' + r.id, 'cp-primary')}</div></div>`)}
  </div>
  ${card('Actions du plan de traitement', `${table(['Réf.', 'Action', 'Mesure', 'Responsable', 'Échéance', 'Statut'], pts.map(p => `<tr><td class="cp-mono">${p.id}</td><td>${esc(p.title)}</td><td>${p.ctl ? link(p.ctl, 'soa/' + p.ctl) : '—'}</td><td>${esc(p.owner)}</td><td>${esc(p.due)}</td><td>${stBadge(p.status)}</td></tr>`))}<div class="cp-form cp-cols cp-sep">${inp('ptTitle', 'Nouvelle action', '', 'text', 'placeholder="Ex. : second facteur et délai de 72 h avant tout changement d\'IBAN"')}${sel('ptCtl', 'Mesure', [['', '—']].concat(CPL.ANNEX_A.map(c => [c[0], c[0] + ' ' + c[1]])), r.ctl[0] || '')}${sel('ptOwner', 'Responsable', ownerOpts, r.owner)}${inp('ptDue', 'Échéance', U.iso(L.now + 45 * 1440), 'date')}</div><div class="cp-actions">${btn('Ajouter au plan', 'plan-add:' + r.id)}</div>`)}`;
}
function vSoa() {
  const q = local.soaQ.toLowerCase();
  const rows = CPL.ANNEX_A.filter(([id, t, d]) => { const c = L.soa[id]; if (local.soaTheme && !id.startsWith(local.soaTheme + '.')) return false; if (local.soaStatus && c.status !== local.soaStatus) return false; if (local.soaOnlyExcl && c.app) return false; return !q || (id + ' ' + t + ' ' + d + ' ' + c.just).toLowerCase().includes(q); });
  const all = Object.values(L.soa); const ex = all.filter(c => !c.app); const unj = ex.filter(c => (c.just || '').trim().length < 20).length;
  return `<div class="cp-h1"><h2>Déclaration d'applicabilité (6.1.3 d)</h2><p>Les <b>93 mesures</b> de l'Annexe A de l'ISO/IEC 27001:2022, réparties en 4 thèmes (37 organisationnelles, 8 liées aux personnes, 14 physiques, 34 technologiques). Pour chacune : applicable ou non, justification de l'inclusion ou de l'exclusion, état de mise en œuvre. Une exclusion se justifie par le contexte réel, et l'auditeur la confronte à ce qu'il voit.</p></div>
  <div class="cp-kpis cp-kpis-s">${kpi('Applicables', all.filter(c => c.app).length, 'sur 93')}${kpi('Mises en œuvre', all.filter(c => c.status === 'Mise en œuvre').length, 'statut déclaré', 'ok')}${kpi('Exclues', ex.length, unj ? unj + ' sans justification' : 'toutes justifiées', unj ? 'bad' : 'n')}${kpi('Avec preuve', all.filter(c => c.ev.length).length, 'au moins une preuve liée', 'info')}</div>
  ${card('Mesures de l\'Annexe A', `<div class="cp-filters"><label class="cp-f cp-f-search"><span>Rechercher</span><input type="search" data-cp-input="soaQ" value="${esc(local.soaQ)}" placeholder="numéro, intitulé, justification…"></label><label class="cp-f"><span>Thème</span><select data-cp-change="soaTheme">${opt('', 'Tous', !local.soaTheme)}${Object.entries(CPL.THEMES).map(([n, t]) => opt(n, n + '. ' + t, local.soaTheme === n)).join('')}</select></label><label class="cp-f"><span>Statut</span><select data-cp-change="soaStatus">${opt('', 'Tous', !local.soaStatus)}${CPL.SOA_STATUS.map(s => opt(s, s, local.soaStatus === s)).join('')}</select></label><label class="cp-chk"><input type="checkbox" data-cp-change="soaOnlyExcl"${local.soaOnlyExcl ? ' checked' : ''}><span>Exclusions seulement</span></label></div>
  <p class="cp-help" aria-live="polite">${rows.length} mesure(s) affichée(s). ${link('Exporter la DdA', 'soa-export')}</p>
  ${table(['N°', 'Mesure', 'Thème', 'Applicable', 'Statut', 'Preuves', 'Justification'], rows.map(([id, t]) => { const c = L.soa[id]; return `<tr class="cp-click${!c.app && (c.just || '').trim().length < 20 ? ' cp-row-bad' : ''}"><td class="cp-mono">${link(id, 'soa/' + id)}</td><td>${esc(t)} ${CPL.NEW_2022.includes(id) ? badge('2022', 'info') : ''}</td><td>${esc(CPL.theme(id))}</td><td>${c.app ? 'Oui' : '<b>Non</b>'}</td><td>${stBadge(c.status)}</td><td class="cp-num">${c.ev.length || '—'}</td><td class="cp-just">${esc(c.just) || badge('manquante', 'bad')}</td></tr>`; }), 'cp-soa')}`)}`;
}
function vSoaOne(id) {
  const c = L.soa[id]; const m = CPL.ctl(id); if (!c || !m) return note('Mesure introuvable.', 'err');
  const evs = c.ev.map(e => L.evidence.find(x => x.id === e)).filter(Boolean);
  const risks = L.risks.filter(r => r.ctl.includes(id)); const nis = CPL.ART21.filter(([, , ctl]) => ctl.includes(id));
  return `<div class="cp-h1"><h2>${id} — ${esc(m[1])}</h2><p>${esc(m[2])} · Thème : ${esc(CPL.theme(id))}${CPL.NEW_2022.includes(id) ? ' · nouvelle mesure de la version 2022' : ''}</p></div>
  <div class="cp-grid2">
  ${card('Applicabilité', `<div class="cp-form"><div class="cp-inline" role="radiogroup" aria-label="Applicabilité">${radio('app', 'Applicable', c.app, '1')}${radio('app', 'Non applicable (exclue)', !c.app, '0')}</div>${ta('just', 'Justification de l\'inclusion ou de l\'exclusion', c.just, 3)}${sel('status', 'État de mise en œuvre', CPL.SOA_STATUS.filter(s => s !== 'Exclue'), c.status === 'Exclue' ? 'Planifiée' : c.status)}<div class="cp-actions">${btn('Enregistrer', 'soa-save:' + id, 'cp-primary')}</div></div>`)}
  ${card('Traçabilité', `<dl class="cp-dl"><dt>Risques traités</dt><dd>${risks.length ? risks.map(r => link(r.id, 'risk/' + r.id)).join(' ') : '—'}</dd><dt>NIS2 art. 21.2</dt><dd>${nis.length ? nis.map(([k]) => '21.2.' + k + ')').join(', ') : '—'}</dd></dl>${table(['Preuve', 'Fichier', 'Déposée'], evs.map(e => `<tr><td class="cp-mono">${link(e.id, 'evidence')}</td><td>${esc(e.name)}</td><td>${dt(e.at)}</td></tr>`))}<div class="cp-form cp-sep">${sel('evLink', 'Lier une preuve existante', [['', '— Choisir —']].concat(L.evidence.filter(e => !c.ev.includes(e.id)).map(e => [e.id, e.id + ' · ' + e.name])), '')}<div class="cp-actions">${btn('Lier', 'soa-link:' + id)}</div></div>`)}
  </div>`;
}
function vPlan() {
  return `<div class="cp-h1"><h2>Plan de traitement des risques (6.1.3 e)</h2><p>Chaque action indique le risque traité, la mesure de l'Annexe A, un responsable et une échéance. Le plan est approuvé par les propriétaires des risques, en même temps que l'acceptation des risques résiduels.</p></div>
  ${card('Actions', table(['Réf.', 'Action', 'Risque', 'Mesure', 'Responsable', 'Échéance', 'Statut'], L.plan.map(p => `<tr><td class="cp-mono">${p.id}</td><td>${esc(p.title)}${p.nc ? ' ' + badge(p.nc, 'warn') : ''}</td><td>${p.risk ? link(p.risk, 'risk/' + p.risk) : '—'}</td><td>${p.ctl ? link(p.ctl, 'soa/' + p.ctl) : '—'}</td><td>${esc(p.owner) || badge('à désigner', 'bad')}</td><td>${esc(p.due) || '—'}</td><td><select aria-label="Statut de ${p.id}" data-cp-change="plan-status:${p.id}">${['À lancer', 'En cours', 'Terminée'].map(s => opt(s, s, p.status === s)).join('')}</select></td></tr>`)))}
  ${card('Nouvelle action', `<div class="cp-form cp-cols">${inp('ptTitle', 'Action', '', 'text')}${sel('ptRisk', 'Risque', [['', '—']].concat(L.risks.map(r => [r.id, r.id + ' ' + r.title])), '')}${sel('ptCtl', 'Mesure', [['', '—']].concat(CPL.ANNEX_A.map(c => [c[0], c[0] + ' ' + c[1]])), '')}${sel('ptOwner', 'Responsable', ownerOpts, '')}${inp('ptDue', 'Échéance', U.iso(L.now + 45 * 1440), 'date')}</div><div class="cp-actions">${btn('Ajouter', 'plan-add:', 'cp-primary')}</div>`)}`;
}

// ------------------------------------------------------------------ vues : fournisseurs, exigences, indicateurs, audits
const CLAUSES = [['secu', 'Exigences de sécurité (annexe sécurité, PAS)'], ['incident', 'Notification des incidents sous 24 h à Aurora'], ['audit', 'Droit d\'audit et de contrôle'], ['soustrait', 'Encadrement de la sous-traitance en cascade'], ['reversib', 'Réversibilité et restitution des données'], ['rgpd28', 'Clauses de l\'article 28 RGPD (si données personnelles)']];
function vSuppliers() {
  const S = L.suppliers || [];
  const miss = s => CLAUSES.filter(([k]) => !(k === 'rgpd28' && !s.dcp) && !s.clauses[k]).length;
  return `<div class="cp-h1"><h2>Fournisseurs et chaîne d'approvisionnement</h2><p>ISO 27001 A.5.19 à A.5.22 et NIS2 art. 21.2.d : chaque fournisseur est classé selon sa criticité, ses accès et les données qu'il traite ; ses obligations de sécurité sont contractualisées et sa prestation est revue. Un accès technique d'un tiers (clé d'API, compte de maintenance) est un actif à part entière.</p></div>
  <div class="cp-kpis cp-kpis-s">${kpi('Fournisseurs', S.length, 'dans le registre')}${kpi('Critiques', S.filter(s => s.crit === 'Critique').length, 'revue annuelle obligatoire', 'warn')}${kpi('Clauses manquantes', S.reduce((a, s) => a + miss(s), 0), 'sur l\'ensemble des contrats', S.some(s => miss(s)) ? 'bad' : 'ok')}${kpi('Revus en 2026', S.filter(s => s.review != null && s.review >= U.at(1, 0) - 335 * 1440).length, 'revue de prestation à jour', 'info')}</div>
  ${card('Registre des fournisseurs', table(['Fournisseur', 'Prestation', 'Criticité', 'Accès au SI', 'DCP', 'Clauses', 'Dernière revue', ''], S.map(s => `<tr${miss(s) ? ' class="cp-row-warn"' : ''}><td><b>${esc(s.name)}</b></td><td>${esc(s.service)}</td><td>${badge(s.crit, s.crit === 'Critique' ? 'bad' : s.crit === 'Importante' ? 'warn' : 'n')}</td><td>${esc(s.access)}</td><td>${s.dcp ? 'Oui' : 'Non'}</td><td>${miss(s) ? badge(miss(s) + ' manquante(s)', 'bad') : badge('complètes', 'ok')}</td><td>${s.review != null ? U.fmtD(s.review) : badge('jamais', 'bad')}</td><td>${link('Ouvrir', 'supplier/' + s.id)}</td></tr>`)))}`;
}
function vSupplier(id) {
  const s = (L.suppliers || []).find(x => x.id === id); if (!s) return note('Fournisseur introuvable.', 'err');
  const tr = L.ropa.filter(t => t.procs.some(p => s.name.startsWith(p)) || (t.dest || '').includes(s.name));
  return `<div class="cp-h1"><h2>${esc(s.name)}</h2><p>${esc(s.service)} · contrat ${esc(s.contract)}</p></div>
  <div class="cp-grid2">
  ${card('Évaluation', `<dl class="cp-dl"><dt>Criticité</dt><dd>${badge(s.crit, s.crit === 'Critique' ? 'bad' : 'warn')}</dd><dt>Accès au SI</dt><dd>${esc(s.access)}</dd><dt>Données personnelles</dt><dd>${s.dcp ? 'Oui — sous-traitant au sens de l\'art. 28' : 'Non'}</dd><dt>Traitements concernés</dt><dd>${tr.length ? tr.map(t => link(t.id, 'ropa/' + t.id)).join(' ') : '—'}</dd><dt>Certification annoncée</dt><dd>${esc(s.cert || 'aucune')}</dd></dl>${s.note ? note(s.note, s.noteKind || 'info') : ''}`)}
  ${card('Clauses contractuelles', `<div class="cp-form">${CLAUSES.filter(([k]) => k !== 'rgpd28' || s.dcp).map(([k, l]) => chk('cl', l, !!s.clauses[k], k)).join('')}${ta('supNote', 'Constat de la revue de prestation', s.reviewNote || '', 3, 'placeholder="Incidents de l\'année, indicateurs de service, écarts, plan d\'action…"')}<div class="cp-actions">${btn('Enregistrer la revue', 'sup-review:' + s.id, 'cp-primary')}</div></div>`)}
  </div>`;
}
const REQS = [
  ['EX-01', 'Directive (UE) 2022/2555 (NIS2) et loi nationale de transposition', 'Mesures de gestion des risques (art. 21), notification des incidents (art. 23), gouvernance (art. 20), enregistrement (art. 3.4)', 'DSI (Karim)', ['5.31', '5.24', '5.1']],
  ['EX-02', 'Règlement (UE) 2016/679 (RGPD)', 'Registre (art. 30), sécurité (art. 32), violations (art. 33-34), AIPD (art. 35), transferts (chapitre V)', 'Direction générale', ['5.34', '5.31']],
  ['EX-03', 'Loi n° 78-17 du 6 janvier 1978 (Informatique et Libertés)', 'Dispositions nationales complémentaires au RGPD, pouvoirs de contrôle et de sanction de la CNIL', 'Direction générale', ['5.34']],
  ['EX-04', 'Code du travail (art. L1121-1 et L1222-4)', 'Information préalable des salariés sur les dispositifs de contrôle (journalisation, vidéoprotection), proportionnalité', 'DRH', ['5.31', '8.15']],
  ['EX-05', 'Code de la sécurité intérieure (art. L251-1 et suivants)', 'Vidéoprotection des lieux ouverts au public : autorisation préfectorale, durée de conservation limitée', 'Direction sûreté du stade', ['7.4', '5.31']],
  ['EX-06', 'PCI DSS v4.0.1 (contrat avec l\'acquéreur)', 'Paiement par carte délégué au prestataire de paiement : questionnaire d\'auto-évaluation annuel (SAQ A)', 'Direction commerciale', ['5.20', '5.31']],
  ['EX-07', 'Code de la propriété intellectuelle et licences logicielles', 'Respect des licences, inventaire des logiciels', 'DSI (Karim)', ['5.32']],
  ['EX-08', 'Contrats clients de billetterie (CGV)', 'Disponibilité de la billetterie les soirs de match, information en cas d\'incident', 'Direction billetterie', ['5.30', '8.14']],
];
function vReqs() {
  return `<div class="cp-h1"><h2>Exigences légales, réglementaires et contractuelles (A.5.31)</h2><p>Le registre des exigences alimente le contexte (4.2), l'appréciation des risques et la déclaration d'applicabilité. Une exigence sans responsable ni mesure associée est une exigence que personne ne suit.</p></div>
  ${card('Registre', table(['Réf.', 'Source', 'Ce qu\'elle impose à Aurora', 'Responsable', 'Mesures'], REQS.map(([id, src, what, own, ctl]) => `<tr><td class="cp-mono">${id}</td><td><b>${esc(src)}</b>${id === 'EX-01' && L.nis2.status ? ' ' + badge(L.nis2.status, 'info') : ''}</td><td>${esc(what)}</td><td>${esc(own)}</td><td>${ctl.map(c => link(c, 'soa/' + c)).join(' ')}</td></tr>`)))}
  ${note('Ce registre cite les textes ; il ne remplace pas une veille juridique. La transposition française de NIS2 et ses décrets d\'application fixent les modalités nationales : en cas de doute, la directive et les publications de l\'ANSSI font référence.', 'info')}`;
}
function vMetrics() {
  const w = L.h['srv-web01'], d = L.h['SRV-AD01'];
  const last = w.scans[w.scans.length - 1]; const ly = w.lynis[w.lynis.length - 1];
  const pcs = Object.entries(d.computers); const enc = pcs.filter(([, c]) => c.bl.status === 'FullyEncrypted' && c.bl.prot === 'On').length; const esc2 = pcs.filter(([n]) => d.escrow[n]).length;
  const base = Object.entries(CPL.AUDIT_BASELINE); const baseOk = base.filter(([n, v]) => (d.auditpol[n] & v) === v).length;
  const row = (ind, mes, cible, ok, src) => `<tr><th scope="row">${ind}</th><td><b>${mes}</b></td><td>${cible}</td><td>${badge(ok ? 'atteint' : 'non atteint', ok ? 'ok' : 'bad')}</td><td class="cp-mono">${src}</td></tr>`;
  return `<div class="cp-h1"><h2>Indicateurs de sécurité (9.1)</h2><p>Mesures relevées <b>sur les systèmes</b>, pas déclarées : chaque valeur vient du dernier résultat d'outil connu de la GRC. Une case verte n'est une preuve que si l'export correspondant est déposé et intègre.</p></div>
  ${card('Tableau des indicateurs', table(['Indicateur', 'Mesure', 'Cible', 'État', 'Source'], [
    row('Durcissement srv-web01 (ANSSI-BP-028 intermédiaire)', last ? last.score.toFixed(2).replace('.', ',') + ' %' : 'non mesuré', '≥ 65 %', last && last.score >= 65, 'oscap xccdf eval'),
    row('Indice Lynis srv-web01', ly ? ly.idx : 'non mesuré', '≥ 64', ly && ly.idx >= 64, 'lynis audit system'),
    row('Règles d\'audit actives (srv-web01)', w.audit.rules.length, '≥ 4 (identités, sudoers, commandes root)', w.audit.rules.length >= 4, 'auditctl -l'),
    row('Journal système persistant', w.journald.storage + (w.journald.maxRet ? ' · ' + w.journald.maxRet : ''), 'persistant, 1 an', w.journald.storage === 'persistent' && CPL.parseRetention(w.journald.maxRet) >= 365, 'journald.conf'),
    row('Synchronisation de l\'horloge', w.chronyRun.synced ? 'synchronisée (' + w.chronyRun.src + ')' : 'non synchronisée', 'source interne ntp.aurora.local', w.chronyRun.synced, 'chronyc tracking'),
    row('Postes chiffrés (BitLocker)', `${enc}/${pcs.length}`, '100 %', enc === pcs.length, 'Get-BitLockerVolume'),
    row('Clés de recouvrement sauvegardées dans l\'AD', `${esc2}/${pcs.length}`, '100 %', esc2 === pcs.length, 'msFVE-RecoveryInformation'),
    row('Longueur minimale des mots de passe (domaine)', d.domain.MinPasswordLength + ' caractères', '≥ 12', d.domain.MinPasswordLength >= 12, 'Get-ADDefaultDomainPasswordPolicy'),
    row('Verrouillage de compte', d.domain.LockoutThreshold ? d.domain.LockoutThreshold + ' échecs' : 'désactivé', 'activé', d.domain.LockoutThreshold > 0, 'Get-ADDefaultDomainPasswordPolicy'),
    row('Stratégie d\'audit des contrôleurs de domaine', `${baseOk}/${base.length} sous-catégories`, 'référentiel Aurora', baseOk === base.length, 'auditpol /get'),
    row('Taille du journal Sécurité (SRV-AD01)', Math.round(d.evtlog.Security.maxSize / 1048576) + ' Mio', '≥ 1 024 Mio', d.evtlog.Security.maxSize >= 1073741824, 'wevtutil gl Security'),
  ]))}`;
}
const AUDITS = [['AI-2026-01', 'Audit interne — gestion des accès et des fournisseurs', U.at(1, 0) - 210 * 1440, 'Réalisé', '3 écarts, 2 clôturés'], ['AI-2026-02', 'Audit interne — continuité et sauvegardes', U.at(1, 0) - 120 * 1440, 'Réalisé', '1 écart clôturé'], ['CERT-1', 'Audit de certification, étape 1 (revue documentaire)', U.at(1, 0) - 18 * 1440, 'Réalisé', 'Points à surveiller transmis'], ['CERT-2', 'Audit de certification, étape 2 (mise en œuvre)', U.at(14, 9), 'En cours', 'Rapport attendu'], ['AI-2027-01', 'Audit interne — journalisation et supervision', U.at(1, 0) + 75 * 1440, 'Planifié', '—']];
function vAudits() {
  return `<div class="cp-h1"><h2>Programme d'audit (9.2)</h2><p>L'audit interne vérifie que le SMSI est conforme aux exigences d'Aurora et de la norme, et qu'il est efficacement mis en œuvre. Les auditeurs sont choisis pour garantir l'objectivité et l'impartialité : personne n'audite son propre travail. La certification se fait en deux étapes par un organisme accrédité.</p></div>
  ${card('Programme 2026-2027', table(['Réf.', 'Audit', 'Date', 'Statut', 'Résultat'], AUDITS.map(([id, t, d, s, r]) => `<tr><td class="cp-mono">${id}</td><td>${esc(t)}</td><td>${U.fmtD(d)}</td><td>${badge(s, s === 'Réalisé' ? 'ok' : s === 'En cours' ? 'warn' : 'info')}</td><td>${esc(r)}</td></tr>`)))}
  ${card('Rappels', `<ol class="cp-must"><li>Étape 1 : revue documentaire (domaine d'application, appréciation des risques, déclaration d'applicabilité, politiques) et préparation de l'étape 2.</li><li>Étape 2 : l'auditeur vérifie sur le terrain que ce qui est écrit est fait — échantillons, entretiens, preuves techniques.</li><li>Une non-conformité majeure (exigence non satisfaite ou défaillance systémique) doit être levée avant la décision de certification ; une mineure fait l'objet d'un plan d'action accepté.</li><li>Le certificat est valable trois ans, avec des audits de surveillance annuels.</li></ol>`)}`;
}
// ------------------------------------------------------------------ recherche globale et export de la déclaration d'applicabilité
function vSearch() {
  const q = (local.q || '').trim().toLowerCase(); if (q.length < 2) return `<div class="cp-h1"><h2>Recherche</h2><p>Saisis au moins deux caractères dans la barre de recherche.</p></div>`;
  const hit = s => String(s || '').toLowerCase().includes(q);
  const groups = [
    ['Mesures de l\'Annexe A', CPL.ANNEX_A.filter(([id, t, d]) => hit(id) || hit(t) || hit(d) || hit(L.soa[id].just)).map(([id, t]) => [id + ' — ' + t, 'soa/' + id])],
    ['Risques', L.risks.filter(r => hit(r.id) || hit(r.title) || hit(r.threat) || hit(r.vuln)).map(r => [r.id + ' — ' + r.title, 'risk/' + r.id])],
    ['Actifs', L.assets.filter(a => hit(a.id) || hit(a.name) || hit(a.host)).map(a => [a.id + ' — ' + a.name, 'asset/' + a.id])],
    ['Traitements (art. 30)', L.ropa.filter(t => hit(t.id) || hit(t.name) || hit(t.fin) || hit(t.dest)).map(t => [t.id + ' — ' + t.name, 'ropa/' + t.id])],
    ['Fournisseurs', (L.suppliers || []).filter(s => hit(s.name) || hit(s.service) || hit(s.access)).map(s => [s.name + ' — ' + s.service, 'supplier/' + s.id])],
    ['Preuves', L.evidence.filter(e => hit(e.id) || hit(e.name) || hit(e.path) || hit(e.sha256)).map(e => [e.id + ' — ' + e.name, 'evidence'])],
    ['Non-conformités', L.ncs.filter(n => hit(n.id) || hit(n.title) || hit(n.finding)).map(n => [n.id + ' — ' + n.title, 'nc/' + n.id])],
    ['Violations', L.breaches.filter(b => hit(b.id) || hit(b.title)).map(b => [b.id + ' — ' + b.title, 'breach/' + b.id])],
  ].filter(([, xs]) => xs.length);
  const n = groups.reduce((a, [, xs]) => a + xs.length, 0);
  return `<div class="cp-h1"><h2>Recherche : « ${esc(local.q)} »</h2><p aria-live="polite">${n} résultat(s).</p></div>${groups.length ? groups.map(([g, xs]) => card(esc(g) + ` <small>(${xs.length})</small>`, `<ul class="cp-results">${xs.slice(0, 25).map(([l, r]) => `<li>${link(esc(l), r)}</li>`).join('')}</ul>${xs.length > 25 ? `<p class="cp-help">… et ${xs.length - 25} autre(s) : affine la recherche.</p>` : ''}`)).join('') : note('Aucun résultat. Essaie un numéro de mesure (8.15), une référence (R-07, T-05) ou un nom de fichier.', 'info')}`;
}
function soaCsv() {
  const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
  return ['Mesure;Intitulé;Thème;Applicable;Justification;Statut;Preuves'].concat(CPL.ANNEX_A.map(([id, t]) => { const c = L.soa[id]; return [id, t, CPL.theme(id), c.app ? 'Oui' : 'Non', c.just, c.status, c.ev.join(' ')].map(q).join(';'); })).join('\n');
}
function vSoaExport() {
  const all = Object.values(L.soa); const unj = CPL.ANNEX_A.filter(([id]) => !L.soa[id].app && (L.soa[id].just || '').trim().length < 20).map(([id]) => id);
  return `<div class="cp-h1"><h2>Export de la déclaration d'applicabilité</h2><p>Version figée remise à l'auditeur : elle doit être cohérente avec l'appréciation des risques et le plan de traitement, référencer l'ISO/IEC 27001:2022 et porter une date et une version. Une DdA exportée avec des exclusions non justifiées sera relevée dès l'étape 1.</p></div>
  ${unj.length ? note(`Export possible, mais ${unj.length} exclusion(s) sans justification : ${unj.join(', ')}.`, 'warn') : note('Toutes les exclusions sont justifiées.', 'ok')}
  ${card(`DdA Aurora Sport SAS — version du ${U.fmtD(L.now)}`, `<dl class="cp-dl"><dt>Référentiel</dt><dd>ISO/IEC 27001:2022 (amendement 1:2024), Annexe A — 93 mesures</dd><dt>Applicables</dt><dd>${all.filter(c => c.app).length}</dd><dt>Exclues</dt><dd>${all.filter(c => !c.app).length}</dd><dt>Avec au moins une preuve</dt><dd>${all.filter(c => c.ev.length).length}</dd></dl><label class="cp-f cp-f-wide" for="cp-soacsv"><span>Contenu CSV (séparateur point-virgule, encodage UTF-8)</span><textarea id="cp-soacsv" rows="12" readonly class="cp-mono">${esc(soaCsv())}</textarea></label><div class="cp-actions">${btn('Déposer cette version comme preuve', 'soa-export-save', 'cp-primary')}</div>`)}`;
}

// ------------------------------------------------------------------ vues : RGPD
const baseLbl = b => (CPL.BASES.find(x => x[0] === b) || ['', '—'])[1];
function ropaFlags(t) {
  const f = [];
  if (/sans garantie/i.test(t.transfer)) f.push(badge('transfert sans garantie', 'bad'));
  if (t.dur === 'Illimitée') f.push(badge('durée illimitée', 'warn'));
  if (t.sens && !t.dpia) f.push(badge('AIPD manquante', 'bad'));
  if (t.procs.length && !t.art28) f.push(badge('contrat art. 28 ?', 'warn'));
  if (t.sens && t.base === 'a' && !/explicite/i.test(t.fin + t.sec)) f.push(badge('art. 9 : consentement explicite', 'info'));
  return f.join(' ') || badge('à jour', 'ok');
}
function vRopa() {
  return `<div class="cp-h1"><h2>Registre des activités de traitement (art. 30)</h2><p>Tenu par le responsable de traitement, il décrit pour chaque traitement : finalités, catégories de personnes et de données, destinataires, transferts hors UE et garanties, délais d'effacement, description générale des mesures de sécurité (art. 30.1). Il est communiqué à la CNIL sur demande.</p></div>
  ${card('Traitements', table(['Réf.', 'Traitement', 'Base légale', 'Données sensibles', 'Transferts', 'Conservation', 'Points d\'attention', ''], L.ropa.map(t => `<tr><td class="cp-mono">${t.id}</td><td>${esc(t.name)}</td><td>${esc(baseLbl(t.base))}</td><td>${t.sens ? badge('Oui (art. 9)', 'warn') : 'Non'}</td><td>${esc(t.transfer)}</td><td>${esc(t.dur)}</td><td>${ropaFlags(t)}</td><td>${link('Ouvrir', 'ropa/' + t.id)}</td></tr>`)))}`;
}
function vRopaOne(id) {
  const t = L.ropa.find(x => x.id === id); if (!t) return note('Traitement introuvable.', 'err');
  const d = t.dpia && L.dpias.find(x => x.id === t.dpia);
  return `<div class="cp-h1"><h2>${t.id} — ${esc(t.name)}</h2><p>Personnes concernées : ${esc(t.pers)} · Destinataires : ${esc(t.dest)}</p></div>
  <div class="cp-grid2">
  ${card('Fiche de traitement', `<div class="cp-form">${ta('fin', 'Finalité(s)', t.fin, 2)}${sel('base', 'Base légale (art. 6)', CPL.BASES, t.base)}${ta('cats', 'Catégories de données', t.cats, 2)}${sel('transfer', 'Transferts hors Union européenne', CPL.TRANSFERS, t.transfer)}${sel('dur', 'Durée de conservation', CPL.DURATIONS, t.dur)}${ta('sec', 'Mesures de sécurité (description générale)', t.sec, 2)}${chk('art28', 'Contrat de sous-traitance conforme à l\'article 28 signé avec chaque sous-traitant', t.art28)}<div class="cp-actions">${btn('Enregistrer', 'ropa-save:' + t.id, 'cp-primary')}</div></div>`)}
  ${card('Analyse et alertes', `<p>${ropaFlags(t)}</p>${t.procs.length ? `<p>Sous-traitants : ${t.procs.map(esc).join(', ')}</p>` : ''}${t.id === 'T-03' ? note('Mailrise est hébergé aux États-Unis. Deux voies légales : l\'entreprise est <b>certifiée</b> au Data Privacy Framework (décision d\'adéquation du 10 juillet 2023, vérifiable sur la liste publique du DPF), ou bien des <b>clauses contractuelles types</b> (décision 2021/914) accompagnées d\'une analyse d\'impact du transfert. Mailrise a transmis sa certification DPF en vigueur.', 'info') : ''}${t.id === 'T-06' ? note('Une conservation illimitée viole le principe de limitation de la conservation (art. 5.1.e). Pour les journaux de sécurité, la CNIL recommande en règle générale une durée de <b>6 mois à 1 an</b>.', 'warn') : ''}${t.sens ? (d ? note(`AIPD ${link(d.id, 'dpia/' + d.id)} — décision : ${esc(d.decision || 'en attente')}.`, d.decision ? 'ok' : 'warn') : `${note('Données biométriques aux fins d\'identifier une personne de manière unique : catégorie particulière (art. 9.1). Avec les mineurs, la grande échelle et une technologie innovante, une AIPD est requise avant la mise en œuvre (art. 35).', 'bad')}<div class="cp-actions">${btn('Ouvrir une AIPD', 'dpia-new:' + t.id, 'cp-primary')}</div>`) : ''}`)}
  </div>`;
}
const DPIA_RISKS = [['acces', 'Accès illégitime aux données'], ['modif', 'Modification non désirée des données'], ['dispa', 'Disparition des données']];
const GRAV = ['Négligeable', 'Limitée', 'Importante', 'Maximale'];
function vDpia() {
  return `<div class="cp-h1"><h2>Analyses d'impact relatives à la protection des données (art. 35)</h2><p>Obligatoire quand un traitement est susceptible d'engendrer un risque élevé pour les droits et libertés. Le CEPD (lignes directrices WP248 rév.01) retient neuf critères : en principe, <b>deux critères ou plus</b> imposent une AIPD. La CNIL publie aussi une liste de traitements pour lesquels elle est requise. Le DPO est consulté (art. 35.2).</p></div>
  ${card('AIPD', table(['Réf.', 'Traitement', 'Critères', 'Avis du DPO', 'Décision', ''], L.dpias.map(d => { const t = L.ropa.find(x => x.id === d.ropa); return `<tr><td class="cp-mono">${d.id}</td><td>${esc(t ? t.name : d.ropa)}</td><td class="cp-num">${d.crit.length}</td><td>${d.dpo ? badge('rendu', 'ok') : badge('attendu', 'warn')}</td><td>${esc(d.decision) || '—'}</td><td>${link('Ouvrir', 'dpia/' + d.id)}</td></tr>`; })))}
  ${L.ropa.some(t => t.sens && !t.dpia) ? note(`Un traitement de données sensibles n'a pas d'AIPD : ${L.ropa.filter(t => t.sens && !t.dpia).map(t => link(t.id + ' ' + esc(t.name), 'ropa/' + t.id)).join(', ')}.`, 'warn') : ''}`;
}
function vDpiaOne(id) {
  const d = L.dpias.find(x => x.id === id); if (!d) return note('AIPD introuvable.', 'err'); const t = L.ropa.find(x => x.id === d.ropa);
  const rk = k => (d.risks || []).find(r => r.k === k) || { g: '', v: '' };
  const hi = (d.risks || []).some(r => GRAV.indexOf(r.g) >= 2 && GRAV.indexOf(r.v) >= 2);
  return `<div class="cp-h1"><h2>${d.id} — ${esc(t ? t.name : '')}</h2><p>${esc(t ? t.fin : '')}</p></div>
  <div class="cp-grid2">
  ${card('1. Faut-il une AIPD ? (critères du CEPD)', `<div class="cp-crit">${CPL.DPIA_CRITERIA.map(([k, l]) => chk('crit', l, d.crit.includes(k), k)).join('')}</div><p class="cp-help">${d.crit.length} critère(s) coché(s) : ${d.crit.length >= 2 ? '<b>AIPD requise</b>.' : 'en dessous de deux critères, documente pourquoi l\'AIPD n\'est pas nécessaire.'}</p>`)}
  ${card('2. Nécessité et proportionnalité', ta('nec', 'Pourquoi ce traitement, pourquoi ces données, quelle alternative moins intrusive ?', d.nec, 5))}
  </div>
  ${card('3. Risques pour les personnes (échelle CNIL)', table(['Risque', 'Gravité', 'Vraisemblance'], DPIA_RISKS.map(([k, l]) => `<tr><th scope="row">${l}</th><td><select name="g-${k}" aria-label="Gravité — ${l}">${opt('', '—', !rk(k).g)}${GRAV.map(g => opt(g, g, rk(k).g === g)).join('')}</select></td><td><select name="v-${k}" aria-label="Vraisemblance — ${l}">${opt('', '—', !rk(k).v)}${GRAV.map(g => opt(g, g, rk(k).v === g)).join('')}</select></td></tr>`)) + (hi ? note('Au moins un risque reste « important » ou « maximal » en gravité et en vraisemblance : si les mesures ne le réduisent pas, la consultation préalable de la CNIL est obligatoire (art. 36.1).', 'warn') : ''))}
  <div class="cp-grid2">
  ${card('4. Mesures prévues', ta('measures', 'Mesures techniques et organisationnelles (art. 35.7.d)', d.measures, 4))}
  ${card('5. Avis du DPO et décision', `<div class="cp-form">${ta('dpo', 'Avis du délégué à la protection des données', d.dpo, 3)}${sel('decision', 'Décision du responsable de traitement', [['', '— Choisir —']].concat(CPL.DPIA_DECISIONS.map(x => [x, x])), d.decision)}</div>`)}
  </div><div class="cp-actions cp-sticky">${btn('Enregistrer l\'AIPD', 'dpia-save:' + d.id, 'cp-primary')}</div>`;
}
const RISKS3 = ['Aucun risque', 'Risque', 'Risque élevé'];
function clockRow(label, due, doneAt) { const left = due - L.now; return `<tr><th scope="row">${label}</th><td>${dt(due)}</td><td>${doneAt != null ? badge('fait ' + U.fmt(doneAt), doneAt <= due ? 'ok' : 'bad') : badge(left >= 0 ? 'reste ' + U.durFr(left) : U.durFr(left), left < 0 ? 'bad' : left < 720 ? 'warn' : 'info')}</td></tr>`; }
function vBreaches() {
  return `<div class="cp-h1"><h2>Registre des violations de données (art. 33.5)</h2><p>Toute violation est documentée — faits, effets, mesures prises — même quand elle n'est pas notifiable. La notification à la CNIL intervient dans les meilleurs délais et, si possible, <b>72 heures au plus tard</b> après en avoir pris connaissance, sauf si la violation n'est pas susceptible d'engendrer un risque pour les droits et libertés (art. 33.1).</p></div>
  ${card('Violations', table(['Réf.', 'Violation', 'Alerte', 'Prise de connaissance', 'Personnes', 'CNIL', 'Personnes informées', ''], L.breaches.map(b => `<tr><td class="cp-mono">${b.id}</td><td>${esc(b.title)}</td><td>${dt(b.alertAt)}</td><td>${dt(b.aware)}</td><td class="cp-num">${b.count ? b.count.toLocaleString('fr-FR') : '—'}</td><td>${b.cnil ? badge(b.cnil.ref, 'ok') : badge('non notifiée', 'warn')}</td><td>${b.comm ? badge('oui', 'ok') : '—'}</td><td>${link('Ouvrir', 'breach/' + b.id)}</td></tr>`)))}`;
}
function vBreach(id) {
  const b = L.breaches.find(x => x.id === id); if (!b) return note('Violation introuvable.', 'err');
  const aware = b.aware != null;
  const timeline = `<ol class="cp-tl"><li><b>${U.fmt(b.start)}</b> — début de l'extraction (reconstitué a posteriori)</li><li><b>${U.fmt(b.end)}</b> — fin de l'extraction</li><li><b>${U.fmt(b.alertAt)}</b> — ${esc(b.alert)}</li>${aware ? `<li><b>${U.fmt(b.aware)}</b> — prise de connaissance : la violation de données est établie avec un degré de certitude raisonnable</li>` : ''}</ol>`;
  const qual = `<div class="cp-form">${`<fieldset class="cp-fs"><legend>Nature de la violation</legend>${CPL.BREACH_NATURES.map(([k, l]) => chk('nature', l, (b.nature || []).includes(k), k)).join('')}</fieldset>`}${inp('count', 'Nombre de personnes concernées', b.count || '', 'number', 'min="0"')}<fieldset class="cp-fs"><legend>Catégories de données</legend>${CPL.BREACH_CATS.map(([k, l]) => chk('cats', l, (b.cats || []).includes(k), k)).join('')}</fieldset>${sel('risk', 'Niveau de risque pour les personnes', [['', '— Évaluer —']].concat(RISKS3.map(x => [x, x])), b.risk)}${ta('persons', 'Conséquences probables pour les personnes', b.persons, 2)}<div class="cp-actions">${btn('Enregistrer la qualification', 'breach-save:' + b.id, 'cp-primary', aware ? '' : 'disabled')}</div></div>`;
  const cnil = b.cnil ? note(`Notification transmise à la CNIL le ${U.fmt(b.cnil.at)} — référence <b>${esc(b.cnil.ref)}</b>${b.cnil.at > b.aware + 4320 ? ' (hors délai : les motifs du retard doivent accompagner la notification, art. 33.1)' : ''}.`, b.cnil.at <= b.aware + 4320 ? 'ok' : 'warn')
    : `<div class="cp-form">${CPL.BREACH_CONTENT.map(([k, l]) => ta('cn-' + k, l, '', 2)).join('')}<div class="cp-actions">${btn('Transmettre la notification à la CNIL', 'breach-cnil:' + b.id, 'cp-primary', aware ? '' : 'disabled')}</div></div>${note('Si toutes les informations ne sont pas disponibles, la notification peut être faite par étapes (art. 33.4) : on ne retarde pas la notification initiale pour la compléter.', 'info')}`;
  const comm = b.comm ? note(`Communication aux personnes concernées : ${esc(b.comm.target)} (${esc(b.comm.channel)}), le ${U.fmt(b.comm.at)}.`, 'ok')
    : `<p>Obligatoire si la violation est susceptible d'engendrer un <b>risque élevé</b> pour les droits et libertés (art. 34.1), en des termes clairs et simples. Exceptions (art. 34.3) : données rendues incompréhensibles (chiffrement), mesures ultérieures supprimant le risque élevé, ou efforts disproportionnés (communication publique alors).</p><div class="cp-form">${sel('target', 'Personnes à informer', [['', '— Choisir —'], ['Aucune communication', 'Aucune communication'], ['Les 2 140 vendeurs dont l\'IBAN a été extrait', 'Les 2 140 vendeurs dont l\'IBAN a été extrait'], ['Les 18 412 membres concernés (dont les 2 140 vendeurs)', 'Les 18 412 membres concernés (dont les 2 140 vendeurs)']], '')}${sel('channel', 'Canal', ['Courriel individuel', 'Courriel individuel et message dans l\'espace membre', 'Communiqué public'], '')}<div class="cp-actions">${btn('Envoyer la communication', 'breach-persons:' + b.id, 'cp-primary', aware ? '' : 'disabled')}</div></div>`;
  return `<div class="cp-h1"><h2>${b.id} — ${esc(b.title)}</h2><p>${esc(b.summary)}</p></div>
  <div class="cp-grid2">
  ${card('Chronologie', timeline + (aware ? '' : `${note('La prise de connaissance n\'est pas encore horodatée. Elle correspond au moment où tu as une certitude raisonnable qu\'un incident de sécurité a compromis des données personnelles : une alerte non vérifiée ne suffit pas, mais une brève enquête ne doit pas devenir un prétexte pour retarder.', 'warn')}<div class="cp-actions">${btn('Confirmer la violation (horodater la prise de connaissance)', 'breach-aware:' + b.id, 'cp-primary')}</div>`))}
  ${card('Délais', aware ? table(['Échéance', 'Date limite', 'État'], [clockRow('CNIL — art. 33.1 (72 h)', b.aware + 4320, b.cnil && b.cnil.at), clockRow('NIS2 — alerte précoce (24 h)', b.aware + 1440, b.nis2 && b.nis2.earlyAt), clockRow('NIS2 — notification (72 h)', b.aware + 4320, b.nis2 && b.nis2.notifAt)]) + `<p class="cp-help">${link('Notifications NIS2 →', 'nis2/incidents')}</p>` : note('Les horloges démarrent à la prise de connaissance.', 'info'))}
  </div>
  ${card('Qualification', qual)}
  <div class="cp-grid2">${card('Notification à la CNIL (art. 33.3)', cnil)}${card('Communication aux personnes (art. 34)', comm)}</div>`;
}

// ------------------------------------------------------------------ vues : audit
function vEvidence() {
  return `<div class="cp-h1"><h2>Preuves</h2><p>Une preuve d'audit est datée, attribuée, reliée à une ou plusieurs mesures, et son empreinte SHA-256 permet de vérifier qu'elle n'a pas été modifiée depuis le dépôt. Les preuves techniques arrivent par l'API (<code>POST /api/v1/evidences</code>) depuis les serveurs ; les documents par le dépôt ci-dessous.</p></div>
  ${card('Preuves déposées', table(['Réf.', 'Fichier', 'Origine', 'Mesures', 'SHA-256', 'Déposée', 'Intégrité'], L.evidence.map(e => { const c = local.evCheck[e.id]; return `<tr><td class="cp-mono">${e.id}</td><td>${esc(e.name)}${L.ncs.some(n => (n.ev || []).includes(e.id)) ? ' ' + badge(L.ncs.filter(n => (n.ev || []).includes(e.id)).map(n => n.id).join(', '), 'warn') : ''}</td><td>${esc(e.host)}<br><small class="cp-mono">${esc(e.path)}</small></td><td>${e.controls.map(x => link(x, 'soa/' + x)).join(' ') || '—'}</td><td class="cp-mono cp-hash" title="${e.sha256}">${e.sha256.slice(0, 16)}…</td><td>${dt(e.at)}<br><small>${esc(e.by)}</small></td><td>${c ? badge(c, c === 'Conforme' ? 'ok' : c === 'Altérée' ? 'bad' : 'mute') : btn('Vérifier', 'ev-check:' + e.id, 'cp-small')}</td></tr>`; })))}
  ${card('Déposer un document', `<div class="cp-form cp-cols">${inp('docName', 'Nom du document', '', 'text', 'placeholder="Charte-administrateurs-v2.pdf"')}${inp('docCtl', 'Mesures (ex. 5.15, 8.2)', '')}</div><div class="cp-actions">${btn('Déposer dans la GED', 'ev-doc', 'cp-primary')}</div>`)}`;
}
function vNcs() {
  return `<div class="cp-h1"><h2>Non-conformités (10.2)</h2><p>Pour chaque écart : réagir (corriger, maîtriser les conséquences), analyser la <b>cause racine</b>, décider d'une action corrective qui empêche la récurrence, la mettre en œuvre, puis en vérifier l'efficacité. Une majeure non levée bloque la certification ; seul l'auditeur clôture.</p></div>
  ${card('Écarts relevés', table(['Réf.', 'Gravité', 'Exigence', 'Constat', 'Preuves', 'Statut', ''], L.ncs.map(n => `<tr><td class="cp-mono">${n.id}</td><td>${badge(n.grade, n.grade === 'Majeure' ? 'bad' : 'warn')}</td><td>${esc(n.clause)}</td><td>${esc(n.title)}</td><td class="cp-num">${(n.ev || []).length || '—'}</td><td>${stBadge(n.status)}</td><td>${link('Traiter', 'nc/' + n.id)}</td></tr>`)))}`;
}
function vNc(id) {
  const n = L.ncs.find(x => x.id === id); if (!n) return note('Non-conformité introuvable.', 'err');
  const evs = (n.ev || []).map(e => L.evidence.find(x => x.id === e)).filter(Boolean);
  return `<div class="cp-h1"><h2>${n.id} — ${esc(n.title)}</h2><p>${badge(n.grade, n.grade === 'Majeure' ? 'bad' : 'warn')} ${esc(n.clause)} · relevée par ${esc(n.by || 'l\'auditeur')} · réponse attendue le ${esc(n.due)}</p></div>
  ${card('Constat de l\'auditeur', `<blockquote class="cp-quote">${esc(n.finding)}</blockquote><p class="cp-help">Exigence : ${esc(n.req)}</p>`)}
  <div class="cp-grid2">
  ${card('Réponse d\'Aurora', `<div class="cp-form">${ta('cause', 'Analyse de la cause racine', n.cause, 3, 'placeholder="Pourquoi l\'écart a-t-il pu se produire ? (pas « oubli » : quel processus a manqué ?)"')}${ta('correction', 'Correction immédiate', n.correction, 2)}${ta('action', 'Action corrective (empêcher la récurrence)', n.action, 3)}${sel('owner', 'Responsable', ownerOpts, n.owner || '')}${inp('due', 'Échéance', n.dueAction || U.iso(L.now + 30 * 1440), 'date')}<div class="cp-actions">${btn('Enregistrer', 'nc-save:' + n.id)}</div></div>`)}
  ${card('Preuves de levée', `${table(['Preuve', 'Fichier', 'Mesures', 'Déposée'], evs.map(e => `<tr><td class="cp-mono">${e.id}</td><td>${esc(e.name)}</td><td>${e.controls.join(', ')}</td><td>${dt(e.at)}</td></tr>`))}<div class="cp-form cp-sep">${sel('ncEv', 'Lier une preuve', [['', '— Choisir —']].concat(L.evidence.filter(e => !(n.ev || []).includes(e.id)).map(e => [e.id, e.id + ' · ' + e.name + ' (' + U.fmtD(e.at) + ')'])), '')}<div class="cp-actions">${btn('Lier', 'nc-link:' + n.id)}</div></div>${n.status === 'Soumise à l\'auditeur' ? note('Dossier soumis : l\'auditeur vérifiera la cause, l\'action et son efficacité avant de clôturer.', 'ok') : `<div class="cp-actions">${btn('Soumettre à l\'auditeur', 'nc-submit:' + n.id, 'cp-primary')}</div>`}`)}
  </div>`;
}
const RD_INPUTS = [['a', 'État des actions décidées lors des revues précédentes'], ['b', 'Modifications des enjeux externes et internes pertinents pour le SMSI'], ['c', 'Modifications des besoins et attentes des parties intéressées'], ['d', 'Retours sur la performance : non-conformités et actions correctives, surveillance et mesures, résultats d\'audit, atteinte des objectifs'], ['e', 'Retours des parties intéressées'], ['f', 'Résultats de l\'appréciation des risques et état du plan de traitement'], ['g', 'Opportunités d\'amélioration continue']];
function vReview() {
  return `<div class="cp-h1"><h2>Revue de direction (9.3)</h2><p>À intervalles planifiés, la direction revoit le SMSI pour s'assurer qu'il reste approprié, adapté et efficace. La norme fixe les <b>éléments d'entrée</b> (9.3.2) et les <b>résultats</b> attendus (9.3.3) : décisions d'amélioration et besoins de modification du SMSI. Les résultats sont conservés comme information documentée.</p></div>
  ${card('Revues enregistrées', table(['Réf.', 'Date', 'Présidée par', 'Éléments d\'entrée', 'Décisions'], L.reviews.map(r => `<tr><td class="cp-mono">${r.id}</td><td>${dt(r.at)}</td><td>${esc(r.by)}</td><td>${r.inputs.map(x => '9.3.2 ' + x).join(', ')}</td><td>${esc(r.decisions)}</td></tr>`)))}
  ${card('Nouvelle revue', `<fieldset class="cp-fs"><legend>Éléments d'entrée examinés (9.3.2)</legend>${RD_INPUTS.map(([k, l]) => chk('rdIn', `<b>${k})</b> ${l}`, false, k)).join('')}</fieldset><div class="cp-form">${ta('rdDec', 'Décisions et actions (9.3.3)', '', 4, 'placeholder="Budget, priorités, modifications du SMSI, responsables, échéances…"')}${sel('rdBy', 'Présidée par', ['Direction générale', 'DSI (Karim)'], 'Direction générale')}<div class="cp-actions">${btn('Enregistrer le compte rendu', 'review-record', 'cp-primary')}</div></div>`)}`;
}

// ------------------------------------------------------------------ rendu et routage
function view(r) {
  const [a, b] = r.split('/');
  switch (a) {
    case 'home': return vHome(); case 'log': return vLog();
    case 'nis2': return !b ? vNis2() : b === 'register' ? vNis2Register() : b === 'measures' ? vNis2Measures() : b === 'gov' ? vNis2Gov() : vNis2Inc();
    case 'scope': return vScope(); case 'assets': return vAssets(); case 'asset': return vAsset(b);
    case 'risks': return vRisks(); case 'risk': return vRisk(b);
    case 'soa': return b ? vSoaOne(r.slice(4)) : vSoa(); case 'plan': return vPlan();
    case 'ropa': return b ? vRopaOne(b) : vRopa(); case 'dpia': return b ? vDpiaOne(b) : vDpia();
    case 'breaches': return vBreaches(); case 'breach': return vBreach(b);
    case 'search': return vSearch(); case 'soa-export': return vSoaExport();
    case 'metrics': return vMetrics(); case 'suppliers': return vSuppliers(); case 'supplier': return vSupplier(b); case 'reqs': return vReqs(); case 'audits': return vAudits();
    case 'evidence': return vEvidence(); case 'ncs': return vNcs(); case 'nc': return vNc(b); case 'review': return vReview();
    default: return note(`Page introuvable : ${esc(r)}`, 'err') + link('Tableau de bord', 'home');
  }
}
let sig = '';
const signature = () => [L.log.length, L.evidence.length, L.now, L.ncs.map(n => n.status + (n.ev || []).length).join(), L.breaches.map(b => b.aware).join()].join('|');
function render() {
  if (destroyed) return;
  const focus = document.activeElement && root.contains(document.activeElement) ? (document.activeElement.getAttribute('data-cp-input') || null) : null;
  root.innerHTML = frame(L.ui.route || 'home', view(L.ui.route || 'home'));
  sig = signature();
  if (focus) { const f = root.querySelector(`[data-cp-input="${focus}"]`); if (f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) { /* type search */ } } }
}

// ------------------------------------------------------------------ actions
const val = (o, k) => (o[k] == null ? '' : String(o[k])).trim();
const H = {
  go: r => go(r),
  'modal-close': () => { local.modal = null; render(); },
  'modal-ok': () => { const f = local.modal && local.modal.fn; local.modal = null; if (f) f(); render(); },
  'nis2-qualify': () => { const f = form(); if (!f.sector || !f.size) { tell('Choisis le secteur et la catégorie d\'entreprise.', 'err'); return render(); } const r = act('nis2.qualify', { sector: f.sector, size: f.size }); if (r) tell(`Statut évalué : <b>${esc(L.nis2.status)}</b>.`, 'ok'); render(); },
  'nis2-register': () => { const f = form(); act('nis2.register', { contact: val(f, 'contact'), ranges: val(f, 'ranges'), states: val(f, 'states') }, 'Enregistrement transmis.'); render(); },
  'nis2-approve': () => { const pending = Object.values(L.nis2.measures).filter(s => s === 'À lancer').length; if (pending) { tell(`Approbation refusée par le comité : ${pending} mesure(s) de l'article 21.2 encore « À lancer », sans plan. Donne un statut et un plan à chacune.`, 'err'); return render(); } confirmBox('Approbation par la direction générale', '<p>La direction générale approuve les mesures de gestion des risques de cybersécurité (art. 21) et s\'engage à superviser leur mise en œuvre. Ses membres peuvent être tenus responsables des manquements (art. 20.1).</p>', 'Enregistrer l\'approbation', () => act('nis2.approve', { by: 'Direction générale' }, 'Approbation de la direction enregistrée.')); },
  'nis2-training': () => { const f = form(); act('nis2.training', { date: val(f, 'trainingDate') }, 'Formation des dirigeants planifiée.'); render(); },
  'nis2-step': step => { const b = L.breaches[0]; if (!b) return; if (step === 'notif' && !(b.nis2 && b.nis2.earlyAt != null)) { tell('Transmets d\'abord l\'alerte précoce.', 'err'); return render(); } act('breach.nis2', { id: b.id, step }, step === 'early' ? 'Alerte précoce transmise au CSIRT.' : step === 'notif' ? 'Notification d\'incident transmise.' : 'Rapport final transmis.'); render(); },
  'scope-save': () => { const f = form(); for (const s of L.scope.sites) { const v = f['in-' + s.id]; if (v == null) { tell(`Décide pour « ${esc(s.label)} » : inclus ou exclu.`, 'err'); return render(); } if (v === '0' && val(f, 'just-' + s.id).length < 15) { tell(`Une exclusion se justifie : complète la justification de « ${esc(s.label)} ».`, 'err'); return render(); } } L.scope.sites.forEach(s => CPL.act(L, 'scope.site', { id: s.id, in: f['in-' + s.id] === '1', just: val(f, 'just-' + s.id) })); if (L.scope.approved) { L.scope.approved = false; } L.now += 1; tell('Périmètre enregistré.' + (L.scope.approved ? '' : ' Il devra être (re)approuvé par la direction.'), 'ok'); ctx.changed(); render(); },
  'scope-statement': () => { const f = form(); act('scope.statement', { text: val(f, 'statement') }, 'Énoncé enregistré.'); L.scope.approved = false; render(); },
  'scope-approve': () => { const f = form(); if (val(f, 'statement') !== (L.scope.statement || '').trim()) CPL.act(L, 'scope.statement', { text: val(f, 'statement') }); if (L.scope.sites.some(s => s.in == null)) { tell('Décide d\'abord, site par site, ce qui est inclus et ce qui est exclu.', 'err'); return render(); } confirmBox('Approbation du domaine d\'application', `<p>La direction générale approuve l'énoncé suivant :</p><blockquote class="cp-quote">${esc(L.scope.statement)}</blockquote>`, 'Approuver', () => act('scope.approve', { by: 'Direction générale' }, 'Domaine d\'application approuvé.')); },
  'asset-save': id => { const f = form(); act('asset.update', { id, owner: f.owner, D: f.D, I: f.I, C: f.C, P: f.P }, `Actif ${id} enregistré.`); render(); },
  'risk-save': id => { const f = form(); const ctl = val(f, 'ctl').split(/[ ,;]+/).filter(Boolean); const bad = ctl.find(c => !CPL.ctl(c)); if (bad) { tell(`${esc(bad)} n'est pas une mesure de l'Annexe A.`, 'err'); return render(); } act('risk.update', { id, L: f.L, I: f.I, rL: f.rL, rI: f.rI, treat: f.treat, ctl }, `Risque ${id} enregistré.`); render(); },
  'risk-accept': id => { const f = form(); if (!f.accBy) { tell('Indique qui accepte le risque résiduel.', 'err'); return render(); } act('risk.accept', { id, by: f.accBy, note: val(f, 'accNote') }, `Risque résiduel ${id} accepté.`); render(); },
  'plan-add': risk => { const f = form(); if (val(f, 'ptTitle').length < 8) { tell('Décris l\'action (au moins quelques mots).', 'err'); return render(); } if (!f.ptOwner) { tell('Une action sans responsable ne sera jamais faite : désigne-le.', 'err'); return render(); } const r = act('plan.add', { title: val(f, 'ptTitle'), risk: risk || f.ptRisk || '', ctl: f.ptCtl, owner: f.ptOwner, due: f.ptDue, status: 'À lancer' }); if (r) tell(`Action ${esc(r)} ajoutée au plan de traitement.`, 'ok'); render(); },
  'soa-save': id => { const f = form(); const app = f.app === '1'; if (!app && val(f, 'just').length < 20) { tell('Une exclusion doit être justifiée (au moins une phrase) : l\'auditeur la confrontera au contexte réel.', 'err'); return render(); } if (app && val(f, 'just').length < 10) { tell('Justifie aussi l\'inclusion : risque traité, exigence légale ou contractuelle.', 'err'); return render(); } act('soa.set', { id, app, just: val(f, 'just'), status: app ? f.status : 'Exclue' }, `Mesure ${id} enregistrée.`); render(); },
  'soa-link': id => { const f = form(); if (!f.evLink) return; act('soa.link', { id, ev: f.evLink }, `Preuve ${esc(f.evLink)} liée à ${id}.`); render(); },
  'ropa-save': id => { const f = form(); act('ropa.update', { id, fin: val(f, 'fin'), base: f.base, cats: val(f, 'cats'), transfer: f.transfer, dur: f.dur, sec: val(f, 'sec'), art28: (f.art28 || []).length > 0 }, `Traitement ${id} enregistré.`); render(); },
  'dpia-new': ropa => { const r = act('dpia.create', { ropa, crit: [] }); if (r) go('dpia/' + r); else render(); },
  'dpia-save': id => { const f = form(); const risks = DPIA_RISKS.map(([k]) => ({ k, g: f['g-' + k] || '', v: f['v-' + k] || '' })); if (f.decision && !val(f, 'dpo')) { tell('Recueille l\'avis du DPO avant de décider (art. 35.2).', 'err'); return render(); } act('dpia.update', { id, crit: f.crit || [], nec: val(f, 'nec'), measures: val(f, 'measures'), dpo: val(f, 'dpo'), decision: f.decision || '', risks }, `${id} enregistrée.`); render(); },
  'breach-aware': id => confirmBox('Horodater la prise de connaissance', `<p>Tu confirmes qu'il existe une <b>certitude raisonnable</b> qu'un incident de sécurité a entraîné la compromission de données personnelles. Les délais démarrent maintenant : ${U.fmt(L.now)}.</p>`, 'Confirmer', () => { const b = L.breaches.find(x => x.id === id); if (b.aware == null) act('breach.update', { id, aware: L.now }, 'Prise de connaissance horodatée : les délais courent.'); }),
  'breach-save': id => { const f = form(); const n = parseInt(val(f, 'count'), 10); act('breach.update', { id, nature: f.nature || [], count: isNaN(n) ? 0 : n, cats: f.cats || [], risk: f.risk || '', persons: val(f, 'persons') }, 'Qualification enregistrée.'); render(); },
  'breach-cnil': id => { const f = form(); const b = L.breaches.find(x => x.id === id); if (!b.risk) { tell('Évalue d\'abord le niveau de risque pour les personnes.', 'err'); return render(); } if (b.risk === 'Aucun risque') { tell('Sans risque pour les personnes, la violation n\'est pas notifiable, mais elle reste documentée au registre (art. 33.5).', 'info'); return render(); } const content = {}; CPL.BREACH_CONTENT.forEach(([k]) => { content[k] = val(f, 'cn-' + k); }); act('breach.cnil', { id, content }, 'Notification transmise à la CNIL.'); render(); },
  'breach-persons': id => { const f = form(); const b = L.breaches.find(x => x.id === id); if (!f.target || !f.channel) { tell('Choisis les destinataires et le canal.', 'err'); return render(); } if (f.target === 'Aucune communication') { tell(b.risk === 'Risque élevé' ? 'Risque élevé : la communication est obligatoire, sauf exception de l\'article 34.3 qui ne s\'applique pas ici (données en clair).' : 'Aucune communication enregistrée.', b.risk === 'Risque élevé' ? 'err' : 'info'); return render(); } act('breach.persons', { id, target: f.target, channel: f.channel }, 'Communication envoyée.'); render(); },
  'ev-check': id => { const e = L.evidence.find(x => x.id === id); local.evCheck[id] = !L.h[e.host] ? 'Documentaire (GED)' : CPL.api.evMatches(L, e) ? 'Conforme' : 'Altérée'; CPL.ev(L, 'evcheck', { id, res: local.evCheck[id] }); ctx.changed(); render(); },
  'ev-doc': () => { const f = form(); const name = val(f, 'docName'); const ctl = val(f, 'docCtl').split(/[ ,;]+/).filter(Boolean); if (!/\.\w{2,4}$/.test(name)) { tell('Indique le nom du fichier avec son extension.', 'err'); return render(); } const bad = ctl.find(c => !CPL.ctl(c)); if (!ctl.length || bad) { tell(bad ? `${esc(bad)} n'est pas une mesure de l'Annexe A.` : 'Relie le document à au moins une mesure.', 'err'); return render(); } CPL.evidenceAdd(L, { name, host: 'GED', path: 'GED/Divers/' + name, sha256: U.sha256(name + L.now), controls: ctl, size: 120000 }); L.now += 1; tell(`Document ${esc(name)} déposé.`, 'ok'); ctx.changed(); render(); },
  'nc-save': id => { const f = form(); const r = act('nc.update', { id, cause: val(f, 'cause'), correction: val(f, 'correction'), action: val(f, 'action'), owner: f.owner, due: val(f, 'due'), status: L.ncs.find(n => n.id === id).status === 'Ouverte' ? 'Analyse en cours' : undefined }, `${id} enregistrée.`); if (r) L.ncs.find(n => n.id === id).dueAction = val(f, 'due'); render(); },
  'nc-link': id => { const f = form(); if (!f.ncEv) return; act('nc.link', { id, ev: f.ncEv }, `Preuve ${esc(f.ncEv)} liée à ${id}.`); render(); },
  'nc-submit': id => { const n = L.ncs.find(x => x.id === id); const f = form(); if (val(f, 'cause') !== (n.cause || '') || val(f, 'action') !== (n.action || '') || val(f, 'correction') !== (n.correction || '')) CPL.act(L, 'nc.update', { id, cause: val(f, 'cause'), correction: val(f, 'correction'), action: val(f, 'action'), owner: f.owner }); if ((n.cause || '').trim().length < 30 || (n.action || '').trim().length < 30) { tell('L\'auditeur attend une vraie analyse de cause racine et une action corrective décrite (pas seulement la correction).', 'err'); return render(); } act('nc.update', { id, status: 'Soumise à l\'auditeur' }, `${id} soumise à l'auditeur.`); render(); },
  'soa-export-save': () => { const csv = soaCsv(); const e = CPL.evidenceAdd(L, { name: `DdA-Aurora-${U.iso(L.now)}.csv`, host: 'GED', path: `GED/SMSI/DdA-Aurora-${U.iso(L.now)}.csv`, sha256: U.sha256(csv), controls: ['5.36'], size: U.sizeOf(csv) }); L.now += 1; tell(`Version de la DdA déposée (${e.id}, SHA-256 ${e.sha256.slice(0, 12)}…).`, 'ok'); ctx.changed(); render(); },
  'sup-review': id => { const s = (L.suppliers || []).find(x => x.id === id); const f = form(); const cl = f.cl || []; CLAUSES.forEach(([k]) => { if (k !== 'rgpd28' || s.dcp) s.clauses[k] = cl.includes(k); }); s.reviewNote = val(f, 'supNote'); s.review = L.now; L.log.push({ t: L.now, who: L.me, what: `Revue de prestation ${s.name} enregistrée` }); L.now += 1; tell(`Revue de ${esc(s.name)} enregistrée.`, 'ok'); ctx.changed(); render(); },
  'review-record': () => { const f = form(); const inputs = f.rdIn || []; const miss = RD_INPUTS.filter(([k]) => !inputs.includes(k)).map(([k]) => k); if (val(f, 'rdDec').length < 40) { tell('Une revue sans décisions n\'en est pas une : consigne les décisions et actions (9.3.3).', 'err'); return render(); } const r = act('review.record', { inputs, decisions: val(f, 'rdDec'), by: f.rdBy }); if (r) { const e = CPL.evidenceAdd(L, { name: `CR-${r}.pdf`, host: 'GED', path: `GED/Direction/CR-${r}.pdf`, sha256: U.sha256(r + val(f, 'rdDec')), controls: ['5.4', '5.35'], size: 154211 }); tell(`Revue ${esc(r)} enregistrée, compte rendu déposé (${e.id}).${miss.length ? ' Attention : éléments d\'entrée non examinés : ' + miss.join(', ') + '.' : ''}`, miss.length ? 'warn' : 'ok'); } render(); },
};
const CH = {
  'nis2-measure': (k, v) => { act('nis2.measure', { id: k, status: v }, `Mesure 21.2.${k}) : ${v}.`); render(); },
  'plan-status': (id, v) => { CPL.act(L, 'plan.status', { id, status: v }); L.now += 1; tell(`${id} : ${v}.`, 'ok'); ctx.changed(); render(); },
  soaTheme: (k, v) => { local.soaTheme = v; render(); }, soaStatus: (k, v) => { local.soaStatus = v; render(); }, soaOnlyExcl: (k, v, el) => { local.soaOnlyExcl = el.checked; render(); },
};
root.addEventListener('click', e => { const b = e.target.closest('[data-cp]'); if (!b || !root.contains(b) || b.disabled) return; if (b.classList.contains('cp-modal-bg') && e.target !== b) return; const [k, ...rest] = b.getAttribute('data-cp').split(':'); const fn = H[k]; if (fn) { e.preventDefault(); fn(rest.join(':'), b); } });
root.addEventListener('change', e => { const t = e.target.closest('[data-cp-change]'); if (!t) return; const [k, ...rest] = t.getAttribute('data-cp-change').split(':'); const fn = CH[k]; if (fn) fn(rest.join(':'), t.value, t); });
root.addEventListener('input', e => { const t = e.target.closest('[data-cp-input]'); if (!t) return; local[t.getAttribute('data-cp-input')] = t.value; if (t.getAttribute('data-cp-input') === 'q') { if (L.ui.route !== 'search' && t.value.trim().length >= 2) { L.ui.route = 'search'; ctx.setUrl(GRC + '/search'); } } render(); });
root.addEventListener('keydown', e => { if (e.key === 'Escape' && local.modal) { local.modal = null; render(); return; } if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-cp-enter="search"]')) { e.preventDefault(); local.q = e.target.value; go('search'); } });
// rafraîchit la vue quand le terminal modifie l'état partagé (dépôt de preuve, etc.)
const sync = setInterval(() => { if (destroyed || !root.isConnected) return; if (root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; if (signature() !== sig) render(); }, 1500);
if (!L.ui.route) L.ui.route = 'home';
render();
return { go: r => { local.msg = null; L.ui.route = r || 'home'; render(); }, destroy() { destroyed = true; clearInterval(sync); root.remove(); } };
};
})(typeof window !== 'undefined' ? window : globalThis);

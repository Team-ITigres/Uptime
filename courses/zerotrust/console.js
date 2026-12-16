(function (G) {
'use strict';

const Z = G.ZT;
const { esc, label, instant, byId, clone, required } = Z;
const PORTAL = 'entra.microsoft.com/#view/';
const PAGE_SIZE = 12;
// Navigation du centre d’administration : [section, [[sous-groupe|null, [[route, libellé, icône, panneau]]]]].
const routeGroups = [
  ['Entra ID', 'user', [[null, [
    ['identities', 'Utilisateurs', 'user', 'Microsoft_AAD_UsersAndTenants/UserManagementMenuBlade/~/AllUsers'],
    ['devices', 'Appareils', 'screen', 'Microsoft_AAD_Devices/DevicesMenuBlade/~/Devices'],
    ['ca', 'Accès conditionnel', 'lock', 'Microsoft_AAD_ConditionalAccess/ConditionalAccessBlade/~/Policies'],
    ['decision', 'What If', 'branch', 'Microsoft_AAD_ConditionalAccess/WhatIfBlade']]]]],
  ['Accès sécurisé global', 'globe', [
    [null, [['overview', 'Tableau de bord', 'grid', 'Microsoft_Azure_Network_Access/Dashboard.ReactView']]],
    ['Connecter', [['forwarding', 'Transfert du trafic', 'arrow', 'Microsoft_Azure_Network_Access/ForwardingProfile.ReactView'],
      ['connectors', 'Connecteurs', 'link', 'Microsoft_Azure_Network_Access/Connectors.ReactView'],
      ['fabric', 'Réseaux distants', 'branch', 'Microsoft_Azure_Network_Access/RemoteNetworks.ReactView'],
      ['capacity', 'Plans de capacité', 'chart', 'Microsoft_Azure_Network_Access/CapacityPlans.ReactView']]],
    ['Applications', [['apps', 'Applications d’entreprise', 'box', 'Microsoft_Azure_Network_Access/EnterpriseApplications.ReactView'],
      ['policies', 'Stratégies d’accès', 'shield', 'Microsoft_Azure_Network_Access/PrivateAccessPolicies.ReactView'],
      ['migration', 'Migration VPN', 'link', 'Microsoft_Azure_Network_Access/VpnMigration.ReactView'],
      ['portfolio', 'Portefeuille VPN', 'layers', 'Microsoft_Azure_Network_Access/VpnPortfolio.ReactView']]],
    ['Sécuriser', [['web', 'Filtrage de contenu web', 'globe', 'Microsoft_Azure_Network_Access/WebFilteringPolicies.ReactView'],
      ['tls', 'Inspection TLS', 'lock', 'Microsoft_Azure_Network_Access/TlsInspectionPolicies.ReactView']]],
    ['Surveiller', [['logs', 'Journaux de trafic', 'list', 'Microsoft_Azure_Network_Access/TrafficLogs.ReactView'],
      ['sessions', 'Sessions', 'clock', 'Microsoft_Azure_Network_Access/Sessions.ReactView'],
      ['metrics', 'Indicateurs', 'chart', 'Microsoft_Azure_Network_Access/UsageProfiling.ReactView']]],
    ['Paramètres', [['changes', 'Publications', 'layers', 'Microsoft_Azure_Network_Access/Publications.ReactView'],
      ['services', 'Intégrité des services', 'pulse', 'Microsoft_Azure_Network_Access/ServiceHealth.ReactView']]]]],
  ['Segmentation du stade', 'branch', [[null, [
    ['segments', 'Flux intercharges', 'branch', 'Aurora_Stade/Segmentation'],
    ['dependencies', 'Dépendances', 'box', 'Aurora_Stade/Dependencies']]]]],
  ['Recette et preuves', 'check', [[null, [
    ['matrix', 'Matrice de validation', 'check', 'Aurora_Recette/Matrix'],
    ['assurance', 'Assurance de politique', 'shield', 'Aurora_Recette/Assurance'],
    ['evidence', 'Dossier de preuves', 'list', 'Aurora_Recette/Evidence']]]]]
];
const ROUTES = routeGroups.flatMap(([section, , subs]) => subs.flatMap(([sub, links]) =>
  links.map(([route, title, glyph, blade]) => ({ route, title, glyph, blade, section, sub }))));
const routeInfo = key => ROUTES.find(item => item.route === key) ?? ROUTES.find(item => item.route === 'overview');
const routes = new Set(ROUTES.map(item => item.route));
const ICONS = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  chart: 'M4 3v17h17 M8 16v-5 M13 16V8 M18 16V5',
  box: 'M4 5h16v14H4z M4 9h16 M8 7h1',
  link: 'M10 14l4-4 M8 16l-2 2a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0 M16 8l2-2a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0',
  shield: 'M12 2l8 3v6c0 6-4 9-8 11-4-2-8-5-8-11V5z M8 12l3 3 5-6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a7 5 0 0 1 7-5h2a7 5 0 0 1 7 5v2',
  screen: 'M3 4h18v13H3z M12 17v4 M8 21h8',
  globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M2 12h20 M12 2c5 4 5 16 0 20-5-4-5-16 0-20z',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  branch: 'M5 4v15 M5 10h8l5-5 M13 10l5 5 M16 5h2v2 M16 15h2v-2',
  check: 'M4 4h16v16H4z M8 12l3 3 5-6',
  list: 'M8 5h12 M8 12h12 M8 19h12 M4 5h.1 M4 12h.1 M4 19h.1',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2',
  layers: 'M12 3l9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  pulse: 'M2 12h6l2-7 4 14 2-7h6',
  plus: 'M5 12h14 M12 5v14',
  close: 'M6 6l12 12 M18 6L6 18',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  up: 'M6 14l6-6 6 6',
  down: 'M6 10l6 6 6-6',
  search: 'M10 16a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M15 15l5 5',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  refresh: 'M19 11a7 7 0 1 0-1 6 M19 5v6h-6',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6 M12 17h.01',
  chevron: 'M9 6l6 6-6 6',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01'
};
const icon = name => '<svg class="zt-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' + (ICONS[name] ?? ICONS.box) + '"/></svg>';
const matchText = (item, query) => JSON.stringify(item).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr'));
const blank = '—';
const shortDate = time => time == null ? blank : instant(time).slice(11, 19) + ' UTC';
const date = time => time == null ? blank : instant(time).slice(0, 16).replace('T', ' ') + ' UTC';
const code = value => '<code class="zt-code">' + esc(value ?? blank) + '</code>';
const statusTone = value => ({
  allow: 'good', active: 'good', compliant: 'good', up: 'good',
  deny: 'bad', revoked: 'bad', unavailable: 'bad', down: 'bad',
  challenge: 'warn', managed: 'warn', expired: 'warn', monitor: 'warn',
  draft: 'info', browser: 'info', unknown: 'warn',
  good: 'good', bad: 'bad', warn: 'warn', info: 'info'
})[value] ?? 'neutral';
const badge = (value, text = label(value)) => '<span class="zt-badge zt-badge-' + statusTone(value) +
  '"><span class="zt-status-dot" aria-hidden="true"></span>' + esc(text) + '</span>';
const yesNo = value => value ? 'Oui' : 'Non';
const options = rows => rows.map(item => [item.id, item.name ?? item.display ?? item.id]);
const opts = list => list.map(item => [item, label(item)]);
const GROUPS = Object.entries(Z.groups);
const CATEGORY = { travail: 'Travail', sante: 'Santé', banque: 'Banque', partage: 'Partage', inconnu: 'Inconnu' };
const WEB_REASON = {
  EDGE_UNREACHABLE: 'La passerelle est inaccessible depuis le poste.',
  SWG_CATEGORY: 'La catégorie est bloquée par la passerelle web.',
  TLS_UNTRUSTED: 'Le poste ne possède pas l’ancre de confiance attendue.',
  TLS_PINNING: 'Le service refuse le certificat d’interception.',
  CASB_UNSANCTIONED: 'Le transfert vise un service non approuvé et son contenu est opaque.',
  DLP_RESTRICTED: 'La politique de données bloque le transfert restreint.',
  WEB_OK: 'La transaction remplit les conditions applicables.',
  WEB_NO_CONTENT: 'Le transfert passe avec visibilité limitée au contexte.'
};
const ACCESS_KIND = {
  access: 'Accès privé', termination: 'Fin de session', web: 'Trafic web', segment: 'Flux intercharges'
};

function button(action, text, spec = {}) {
  const { key, kind = 'secondary', glyph, disabled = false, hint } = spec;
  return '<button type="button" class="zt-button zt-button-' + kind + '" data-zt-action="' + esc(action) + '"' +
    (key == null ? '' : ' data-zt-key="' + esc(key) + '"') + (disabled ? ' disabled' : '') +
    (hint ? ' aria-label="' + esc(hint) + '"' : '') + '>' + (glyph ? icon(glyph) : '') +
    (text ? '<span>' + esc(text) + '</span>' : '') + '</button>';
}
const link = (action, text, key) => button(action, text, { key, kind: 'link' });
const iconButton = (action, glyph, hint, key, disabled = false) => button(action, '', { key, kind: 'icon', glyph, hint, disabled });
const go = (route, text, glyph = 'arrow') => button('navigate', text, { key: route, glyph });
const primary = (action, text, key) => button(action, text, { key, kind: 'primary', glyph: 'plus' });

let headGlyph = 'grid';
function head(title, summary, actions = '') {
  return '<header class="zt-page-head"><div class="zt-head-copy"><h1>' + icon(headGlyph) + '<span>' + esc(title) +
    '</span>' + iconButton('noop', 'more', 'Plus d’options') + '</h1><p>' + esc(summary) +
    '</p></div><div class="zt-head-actions">' + actions + '</div></header>';
}
function note(title, body, tone = 'info') {
  return '<aside class="zt-note zt-note-' + tone + '"><strong>' + esc(title) + '</strong><p>' + esc(body) + '</p></aside>';
}
function panel(title, body, extra = '') {
  return '<section class="zt-panel"><div class="zt-panel-head"><h2>' + esc(title) + '</h2>' + extra + '</div>' + body + '</section>';
}
function empty(title, detail) {
  return '<div class="zt-empty">' + icon('list') + '<strong>' + esc(title) + '</strong><p>' + esc(detail) + '</p></div>';
}
function detail(rows) {
  return '<dl class="zt-detail">' + rows.map(([term, value]) => '<div><dt>' + esc(term) + '</dt><dd>' +
    (value?.html ?? esc(value ?? blank)) + '</dd></div>').join('') + '</dl>';
}
const raw = html => ({ html });
const monospaced = value => raw(code(value));
function input(name, title, value = '', spec = {}) {
  const { type = 'text', placeholder, help, min, max, required: mandatory = false, locked = false } = spec;
  return '<label class="zt-field"><span>' + esc(title) + '</span><input name="' + esc(name) + '" type="' + type +
    '" value="' + esc(value ?? '') + '"' + (placeholder ? ' placeholder="' + esc(placeholder) + '"' : '') +
    (min === undefined ? '' : ' min="' + min + '"') + (max === undefined ? '' : ' max="' + max + '"') +
    (mandatory ? ' required' : '') + (locked ? ' readonly' : '') + '>' +
    (help ? '<small>' + esc(help) + '</small>' : '') + '</label>';
}
function select(name, title, available, value, help = '') {
  return '<label class="zt-field"><span>' + esc(title) + '</span><select name="' + esc(name) + '">' +
    available.map(([item, description]) => '<option value="' + esc(item) + '"' +
      (String(item) === String(value) ? ' selected' : '') + '>' + esc(description) + '</option>').join('') +
    '</select>' + (help ? '<small>' + esc(help) + '</small>' : '') + '</label>';
}
function checkbox(name, title, enabled, help = '') {
  return '<label class="zt-check"><input type="checkbox" name="' + esc(name) + '"' + (enabled ? ' checked' : '') +
    '><span><strong>' + esc(title) + '</strong>' + (help ? '<small>' + esc(help) + '</small>' : '') + '</span></label>';
}
function checkboxes(name, title, choices, selected, help = '') {
  return '<fieldset class="zt-checklist"><legend>' + esc(title) + '</legend>' + (help ? '<p>' + esc(help) + '</p>' : '') +
    '<div class="zt-checkbox-grid">' + choices.map(([value, description]) => '<label><input type="checkbox" name="' + esc(name) +
      '" value="' + esc(value) + '"' + (selected.includes(value) ? ' checked' : '') + '><span>' + esc(description) +
      '</span></label>').join('') + '</div></fieldset>';
}
function formGrid(...fields) {
  return '<div class="zt-form-grid">' + fields.join('') + '</div>';
}
function countCard(title, value, detailText, tone = 'info') {
  return '<article class="zt-count-card zt-count-' + tone + '"><span>' + esc(title) + '</span><strong>' + esc(value) +
    '</strong><small>' + esc(detailText) + '</small></article>';
}
function col(title, value, cell) {
  return { title, value, cell };
}

const accessFields = [
  ['enabled', 'Activation'], ['app', 'Application'], ['group', 'Groupe'],
  ['posture', 'Posture'], ['context', 'Contexte'], ['risk', 'Risque maximal']
];
const explainField = field => accessFields.find(([key]) => key === field)?.[1] ?? field;

function decisionHeadline(result) {
  const channel = result.connector ? result.connector + ' · ' + result.latency + ' ms simulées' : 'Aucun chemin établi';
  return '<div role="status" aria-live="polite" class="zt-decision-result zt-result-' + statusTone(result.verdict) +
    '"><div class="zt-decision-title">' + badge(result.verdict) + code(result.code) +
    '</div><p>' + esc(result.reason ?? WEB_REASON[result.code] ?? '') + '</p><small>' + esc(channel) + '</small></div>';
}
function trace(result) {
  if (!result.trace?.length) return empty('Aucune règle évaluée', 'Un contrôle préalable a arrêté la demande.');
  return '<div class="zt-trace">' + result.trace.map(rule => '<details class="zt-rule-trace"' +
    (rule.match ? ' open' : '') + '><summary><span>' + code(rule.id) + '</span>' +
    badge(rule.match ? 'good' : 'neutral', rule.match ? 'Correspond' : 'Écartée') + '</summary>' +
    '<ol>' + rule.checks.map(check => '<li class="' + (check.pass ? 'zt-pass' : 'zt-fail') +
      '"><strong>' + esc(explainField(check.field)) + '</strong><span>Attendu ' + code(check.expected) +
      ' · observé ' + code(check.actual) + '</span><span>' + (check.pass ? 'Validé' : 'Écart') + '</span></li>').join('') +
    '</ol></details>').join('') + '</div>';
}

function mount(el, ctx) {
  const L = ctx.L;
  let alive = true;
  let menu = false;
  let navQuery = '';
  let dialog = null;
  let route = normalize(L.ui.route);
  let pageTab = 'active';
  let range = 60;
  let lastRev = L.rev;
  let toastId = 0;
  let filters = {};
  let sort = {};
  let pages = {};
  let focusReturn = null;
  let previewResult = null;
  let webResult = null;
  let matrixResult = null;
  let segmentResult = null;
  let simulation = { user: 'lea', device: 'sd-lea01', app: 'billetterie', context: 'actual', mfa: 'actual', draft: 'active' };
  let webProbe = { device: 'adm-ql01', destination: 'espace', operation: 'visit', data: 'public' };
  let flow = { from: 'billetterie', to: 'tickets-db', port: 5432 };
  let matrixDraft = false;
  let matrixRows = L.ui.matrixRows ?? [
    { user: 'lea', device: 'sd-lea01', app: 'billetterie', expected: 'allow', mfa: true, context: 'stade' },
    { user: 'thomas', device: 'pc-th01', app: 'billetterie', expected: 'deny', mfa: true, context: 'distance' }
  ];

  el.innerHTML = '<div class="zt-root"><div class="zt-shell"><header class="zt-topbar"></header>' +
    '<div class="zt-layout"><nav class="zt-nav" aria-label="Vues de la console"></nav>' +
    '<main class="zt-main" tabindex="-1" aria-label="Vue active"></main></div>' +
    '<div class="zt-notifications" role="status" aria-live="polite"></div><div class="zt-overlay-slot"></div></div></div>';
  const main = el.querySelector('.zt-main');
  const nav = el.querySelector('.zt-nav');
  const top = el.querySelector('.zt-topbar');
  const notifications = el.querySelector('.zt-notifications');
  const overlay = el.querySelector('.zt-overlay-slot');
  const layout = el.querySelector('.zt-layout');

  function normalize(value) {
    const text = String(value ?? '');
    const blade = ROUTES.find(item => text.endsWith(item.blade));
    if (blade) return blade.route;
    const key = text.split('#').at(-1).replace(/^\//, '');
    return routes.has(key) ? key : 'overview';
  }
  function toast(message) {
    notifications.textContent = message;
    clearTimeout(toastId);
    toastId = setTimeout(() => { notifications.textContent = ''; }, 4500);
  }
  function mutate(fn, message, repaint = true) {
    const value = fn();
    lastRev = L.rev;
    ctx.changed?.();
    if (repaint) paint();
    if (message) toast(typeof message === 'function' ? message(value) : message);
    return value;
  }
  function mark(key, fields = {}) {
    Z.record(L, 'inspect', { section: key, ...fields });
    lastRev = L.rev;
    ctx.changed?.();
  }
  function navigate(next, history = true) {
    close(false);
    route = normalize(next);
    L.ui.route = route;
    menu = false;
    paint();
    if (history) {
      ctx.setUrl?.(PORTAL + routeInfo(route).blade);
      ctx.changed?.();
      main.focus();
      main.scrollTop = 0;
    }
  }
  function fromForm(form) {
    return new G.FormData(form);
  }
  function field(data, key) { return String(data.get(key) ?? '').trim(); }
  function selectedConfig() { return pageTab === 'draft' ? L.draft : L.active; }
  function versionTabs() {
    return '<div class="zt-tabs" role="group" aria-label="Version consultée">' +
      ['active', 'draft'].map(key => '<button type="button" class="zt-tab" data-zt-action="version" data-zt-key="' + key +
        '" aria-pressed="' + String(pageTab === key) + '">' + (key === 'active' ? 'Active · v' + L.version : 'Brouillon') +
        '</button>').join('') + '</div>';
  }
  function toolbar(key, placeholder, optional = '') {
    return '<div class="zt-toolbar"><label class="zt-search">' + icon('search') +
      '<span class="zt-visually-hidden">' + esc(placeholder) + '</span><input type="search" data-zt-filter="' +
      esc(key) + '" value="' + esc(filters[key] ?? '') + '" placeholder="' + esc(placeholder) + '"></label>' + optional + '</div>';
  }
  function table(key, rows, columns, options = {}) {
    const query = filters[key] ?? '';
    const requested = options.static ? null : sort[key];
    let matches = query ? rows.filter(item => matchText(item, query)) : rows;
    if (requested) {
      const field = columns[requested.index].value;
      matches = [...matches].sort((a, b) => {
        const av = field(a);
        const bv = field(b);
        return (typeof av === 'number' && typeof bv === 'number' ? av - bv :
          String(av ?? '').localeCompare(String(bv ?? ''), 'fr', { numeric: true })) * requested.direction;
      });
    }
    const size = options.static ? Math.max(matches.length, 1) : options.size ?? PAGE_SIZE;
    const max = Math.max(0, Math.ceil(matches.length / size) - 1);
    const page = Math.max(0, Math.min(pages[key] ?? 0, max));
    pages[key] = page;
    const visible = matches.slice(page * size, (page + 1) * size);
    if (!matches.length) return empty('Aucun résultat', query ? 'Essaie un autre filtre.' : options.empty ?? 'Aucune ligne disponible.');
    const headings = columns.map((column, index) => {
      const sorted = requested?.index === index;
      const sortState = sorted ? (requested.direction === 1 ? 'ascending' : 'descending') : 'none';
      return '<th scope="col"' + (column.value ? ' aria-sort="' + sortState + '"' : '') + '>' +
        (column.value && !options.static ? button('sort', column.title, { key: key + ':' + index, kind: 'column', glyph: sorted ?
          (requested.direction === 1 ? 'up' : 'down') : undefined }) : esc(column.title)) + '</th>';
    }).join('');
    const body = visible.map(row => '<tr>' + columns.map(column => '<td>' +
      (column.cell ? column.cell(row) : esc(column.value(row) ?? blank)) + '</td>').join('') + '</tr>').join('');
    return '<div class="zt-table-scroll" tabindex="0" role="region" aria-label="' + esc(options.caption ?? 'Tableau de résultats') +
      '"><table class="zt-table"><thead><tr>' + headings + '</tr></thead><tbody>' + body + '</tbody></table></div>' + (options.static ? '' :
      '<footer class="zt-table-footer"><span>' + (page * size + 1) + '–' + (page * size + visible.length) +
      ' sur ' + matches.length + '</span><div>' + button('paginate', 'Précédent', { key: key + ':-1', disabled: page === 0 }) +
      button('paginate', 'Suivant', { key: key + ':1', disabled: page === max }) + '</div></footer>');
  }
  function open(spec) {
    focusReturn = el.ownerDocument.activeElement;
    dialog = spec;
    renderDialog();
    overlay.querySelector('input:not([type=hidden]), select, button')?.focus();
  }
  function close(restoreFocus = true) {
    if (!dialog) return;
    dialog = null;
    overlay.innerHTML = '';
    main.inert = false;
    nav.inert = false;
    top.inert = false;
    if (restoreFocus && focusReturn?.isConnected) focusReturn.focus();
    focusReturn = null;
  }
  function renderDialog() {
    if (!dialog) return;
    main.inert = true;
    nav.inert = true;
    top.inert = true;
    overlay.innerHTML = '<div class="zt-backdrop" data-zt-action="backdrop"><section class="zt-dialog' +
      (dialog.wide ? ' zt-dialog-wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="zt-dialog-title">' +
      '<header class="zt-dialog-head"><div><h2 id="zt-dialog-title">' + esc(dialog.title) + '</h2>' +
      (dialog.subtitle ? '<p>' + esc(dialog.subtitle) + '</p>' : '') + '</div>' +
      iconButton('close', 'close', 'Fermer la fenêtre') + '</header><form data-zt-form="dialog">' +
      '<div class="zt-dialog-body">' + dialog.body + '<p class="zt-form-error" aria-live="polite"></p></div>' +
      '<footer class="zt-dialog-foot">' + button('close', dialog.submit ? 'Annuler' : 'Fermer') +
      (dialog.submit ? '<button type="submit" class="zt-button zt-button-primary">' + esc(dialog.confirm ?? 'Enregistrer') +
        '</button>' : '') + '</footer></form></section></div>';
  }
  function changeDialog(title, subtitle, body, confirm, perform, message) {
    open({ title, subtitle, body, confirm, submit: perform, message });
  }
  function information(title, subtitle, body, wide = false) {
    open({ title, subtitle, body, wide });
  }
  function persistInline(name, message, fn) {
    return event => {
      try {
        mutate(() => fn(fromForm(event.target)), message);
      } catch (error) {
        const target = event.target.querySelector('.zt-form-error');
        if (target) target.textContent = error.message;
        else toast(error.message);
      }
    };
  }
  function submitForm(id, body, title, css = '') {
    return '<form data-zt-form="' + id + '" class="zt-inline-form ' + css + '">' + body +
      '<div class="zt-form-actions"><button type="submit" class="zt-button zt-button-primary">' + esc(title) +
      '</button><p class="zt-form-error" aria-live="polite"></p></div></form>';
  }

  const V = {};
  const actions = {
    navigate: next => navigate(next),
    menu: () => { menu = !menu; paintShell(); },
    noop: () => toast('Fonction non simulée dans ce laboratoire.'),
    close: () => close(),
    version: key => { pageTab = key === 'draft' ? 'draft' : 'active'; paint(); },
    sort: key => {
      const [tableKey, index] = key.split(':');
      const prev = sort[tableKey];
      sort[tableKey] = { index: Number(index), direction: prev?.index === Number(index) ? -prev.direction : 1 };
      paint(false);
      main.querySelector('[data-zt-action="sort"][data-zt-key="' + key + '"]')?.focus();
    },
    paginate: key => {
      const [tableKey, delta] = key.split(':');
      pages[tableKey] = (pages[tableKey] ?? 0) + Number(delta);
      paint(false);
      main.querySelector('.zt-table-scroll')?.focus();
    }
  };
  const submit = {};
  function paintShell() {
    const dirty = Z.changes(L).length;
    top.innerHTML = '<div class="zt-brand">' + iconButton('menu', 'menu', 'Afficher ou masquer le menu du portail') +
      '<div><strong>Centre d’administration Microsoft Entra</strong><span>Accès sécurisé global</span></div>' +
      '<span class="zt-brand-sign">Simulation</span></div>' +
      '<label class="zt-gsearch">' + icon('search') + '<span class="zt-visually-hidden">Rechercher dans le menu</span>' +
      '<input type="search" data-zt-navsearch value="' + esc(navQuery) + '" placeholder="Rechercher des ressources, des services et des documents (G+/)"></label>' +
      '<div class="zt-top-meta">' +
      (dirty ? button('navigate', dirty + ' modification' + (dirty === 1 ? '' : 's') + ' en attente', { key: 'changes', glyph: 'layers' }) : '') +
      '<span class="zt-time" title="Heure simulée du laboratoire">' + icon('clock') + ' ' + esc(shortDate(L.now)) + '</span>' +
      '<span class="zt-revision" title="Version de politique active">' + esc('v' + L.version) + '</span>' +
      '<span class="zt-top-icons">' + iconButton('navigate', 'bell', 'Notifications : journaux de trafic', 'logs') +
      iconButton('navigate', 'gear', 'Paramètres : intégrité des services', 'services') +
      iconButton('noop', 'help', 'Aide et support') + '</span>' +
      '<span class="zt-avatar" role="img" aria-label="Quentin Lemaire, adm-ql01@aurora-sport.fr">QL</span></div>';
    layout.classList.toggle('zt-menu-open', menu);
    paintNav();
  }
  function paintNav() {
    const query = navQuery.trim().toLocaleLowerCase('fr');
    const item = ([key, title, glyph]) => '<button type="button" class="zt-nav-item" data-zt-action="navigate" data-zt-key="' +
      key + '"' + (route === key ? ' aria-current="page"' : '') + '>' + icon(glyph) + '<span>' + esc(title) + '</span></button>';
    nav.innerHTML = routeGroups.map(([section, glyph, subs]) => {
      const body = subs.map(([sub, links]) => {
        const shown = links.filter(([, title]) => !query || (section + ' ' + (sub ?? '') + ' ' + title).toLocaleLowerCase('fr').includes(query));
        return shown.length ? (sub ? '<span class="zt-nav-sub">' + esc(sub) + '</span>' : '') + shown.map(item).join('') : '';
      }).join('');
      return body ? '<div class="zt-nav-group"><span class="zt-nav-head">' + icon(glyph) + esc(section) + '</span>' + body + '</div>' : '';
    }).join('') || empty('Aucun service', 'Aucune entrée du menu ne correspond à la recherche.');
  }
  function crumbs() {
    const info = routeInfo(route);
    return '<nav class="zt-crumbs" aria-label="Fil d’Ariane">' + link('navigate', 'Accueil', 'overview') + icon('chevron') +
      '<span>' + esc(info.section) + '</span>' + (info.sub ? icon('chevron') + '<span>' + esc(info.sub) + '</span>' : '') + '</nav>';
  }
  function paint(shell = true) {
    if (!alive) return;
    if (shell) paintShell();
    headGlyph = routeInfo(route).glyph;
    main.innerHTML = crumbs() + V[route]();
  }
  function click(event) {
    const item = event.target.closest('[data-zt-action]');
    if (!item || item.disabled || !el.contains(item)) return;
    if (item.dataset.ztAction === 'backdrop') {
      if (event.target === item) close();
      return;
    }
    try { actions[item.dataset.ztAction]?.(item.dataset.ztKey); }
    catch (error) { toast(error.message); }
  }
  function keyboard(event) {
    if (!dialog) return;
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.key !== 'Tab') return;
    const elements = [...overlay.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]')];
    const first = elements[0];
    const last = elements.at(-1);
    const active = el.ownerDocument.activeElement;
    if (event.shiftKey && active === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first?.focus(); }
  }
  function filterInput(event) {
    if (event.target.matches('[data-zt-navsearch]')) {
      navQuery = event.target.value;
      paintNav();
      return;
    }
    const filter = event.target.dataset.ztFilter;
    if (!filter) return;
    const offset = event.target.selectionStart;
    filters[filter] = event.target.value;
    pages[filter] = 0;
    paint(false);
    const replacement = main.querySelector('[data-zt-filter="' + filter + '"]');
    replacement?.focus();
    if (offset !== null) replacement?.setSelectionRange(offset, offset);
  }
  function formSubmit(event) {
    const key = event.target.dataset.ztForm;
    if (!key) return;
    event.preventDefault();
    if (key !== 'dialog') { submit[key]?.(event); return; }
    if (!dialog?.submit) return;
    try {
      const spec = dialog;
      const data = fromForm(event.target);
      mutate(() => spec.submit(data), spec.message, false);
      close(false);
      paint();
      main.focus();
    } catch (error) {
      event.target.querySelector('.zt-form-error').textContent = error.message;
    }
  }

  V.forwarding = () => {
    const web = L.active.web, tls = L.active.tls;
    const privateApps = L.active.apps.filter(item => item.enabled);
    const profile = (name, state, scope, detailText) => '<tr><td>' + esc(name) + '</td><td>' + badge(state ? 'active' : 'disabled', state ? 'Activé' : 'Désactivé') +
      '</td><td>' + esc(scope) + '</td><td>' + esc(detailText) + '</td></tr>';
    const clients = L.devices.map(item => ({ ...item, posture: Z.posture(L, item).state }));
    return head('Transfert du trafic', 'Profils de transfert acquis par le client et les réseaux distants, et état des clients installés.') +
      panel('Profils de transfert du trafic', '<div class="zt-table-scroll" tabindex="0" role="region" aria-label="Profils de transfert"><table class="zt-table"><thead><tr>' +
        '<th scope="col">Profil</th><th scope="col">État</th><th scope="col">Affectations</th><th scope="col">Stratégies</th></tr></thead><tbody>' +
        profile('Profil d’accès privé', true, 'Utilisateurs Aurora · groupes Billetterie, Personnel, Prestataires', privateApps.length + ' applications d’entreprise publiées') +
        profile('Profil d’accès Internet', true, 'Postes gérés Aurora', 'Filtrage web · ' + web.blocked.length + ' catégorie(s) bloquée(s) · TLS ' + (tls.enabled ? 'activée' : 'désactivée')) +
        profile('Profil Microsoft 365', false, 'Non affecté dans ce laboratoire', 'Exchange Online, SharePoint Online et Teams') +
        '</tbody></table></div>') +
      panel('Clients Accès sécurisé global', table('forwarding-clients', clients, [
        col('Appareil', row => row.id, row => code(row.id)), col('Utilisateur', row => row.user),
        col('Client', row => Number(row.agent), row => badge(row.agent ? 'active' : 'disabled', row.agent ? 'Connecté' : row.managed ? 'Arrêté' : 'Non installé · navigateur')),
        col('Conformité', row => row.posture, row => badge(row.posture)),
        col('Emplacement', row => row.context, row => esc(label(row.context)))
      ], { caption: 'Clients installés' }), go('devices', 'Ouvrir Appareils')) +
      note('Ce que fait un profil', 'Le profil décide quel trafic le client capture et envoie au point de présence. Il ne donne aucun droit : l’affectation des applications et les stratégies d’accès décident ensuite.');
  };
  V.ca = () => {
    const rows = L.graphPolicies ?? [];
    return head('Accès conditionnel | Stratégies', 'Stratégies Entra évaluées à la connexion. Le mode rapport seul consigne le résultat sans imposer les contrôles.', go('decision', 'What If')) +
      panel('Stratégies', rows.length ? table('ca-policies', rows, [
        col('Nom de la stratégie', row => row.displayName, row => '<span class="zt-ca-name">' + esc(row.displayName) + '</span>'),
        col('État', row => row.state, row => badge(row.state === 'enabled' ? 'active' : row.state === 'disabled' ? 'disabled' : 'monitor',
          row.state === 'enabled' ? 'Activé' : row.state === 'disabled' ? 'Désactivé' : 'Rapport seul')),
        col('Utilisateurs', row => (row.conditions?.users?.includeUsers ?? []).length, row => esc((row.conditions?.users?.includeUsers ?? []).length + ' inclus')),
        col('Ressources cibles', row => (row.conditions?.applications?.includeApplications ?? []).join(), row =>
          esc((row.conditions?.applications?.includeApplications ?? []).map(id => id === '31000000-0000-4000-8000-000000000001' ? 'Billetterie' : id).join(', '))),
        col('Accorder', row => (row.grantControls?.builtInControls ?? []).join(), row => esc((row.grantControls?.builtInControls ?? [])
          .map(item => ({ mfa: 'Authentification multifacteur', compliantDevice: 'Appareil conforme' })[item] ?? item)
          .join(row.grantControls?.operator === 'OR' ? ' ou ' : ' et ')))
      ], { caption: 'Stratégies d’accès conditionnel' }) :
        empty('Aucune stratégie', 'Crée la stratégie pilote depuis l’onglet PowerShell entra-admin avec New-MgIdentityConditionalAccessPolicy.')) +
      note('Accès conditionnel et Accès sécurisé global', 'Les stratégies d’accès conditionnel peuvent cibler les applications d’entreprise Accès privé : MFA et conformité de l’appareil y sont exigées à l’obtention du jeton. Dans ce laboratoire, les stratégies d’accès du point de présence portent la décision appliquée ; le pilote Entra reste en observation.');
  };
  V.overview = () => {
    const m = Z.metrics(L);
    const healthy = L.connectors.filter(node => node.online && !node.drained).length;
    const series = [
      ['Autorisés', m.allowed, 'good'], ['Refusés', m.denied, 'bad'],
      ['MFA requise', m.challenged, 'warn'], ['Indisponibles', m.unavailable, 'neutral']
    ];
    return head('Tableau de bord', 'Trafic des profils Accès privé et Accès Internet, connecteurs et état du plan de contrôle.', go('decision', 'Simuler une décision')) +
      '<div class="zt-count-grid">' +
      countCard('Applications publiées', m.published, 'Publications actives') +
      countCard('Connecteurs disponibles', healthy + '/' + L.connectors.length, 'Hors drainage', 'good') +
      countCard('Sessions ouvertes', m.active, 'Sur le point d’application') +
      countCard('Applications sur VPN', m.vpn, 'Accès réseau résiduel', 'warn') + '</div>' +
      '<div class="zt-split">' +
      panel('Décisions d’accès · 60 dernières minutes', bars(series, m.total), go('logs', 'Ouvrir le journal')) +
      panel('Chaîne de contrôle', '<div class="zt-dependencies">' +
        dependency('Identité', L.health.idp, 'Compte, groupes et preuve d’authentification') +
        dependency('Décision · PDP', L.health.pdp, 'Politique d’accès et durée de session') +
        dependency('Application · PEP', L.health.pep, 'Ouverture et fermeture des chemins') +
        '</div>', go('services', 'État des services')) + '</div>' +
      panel('Applications actives', appTable('overview-apps', L.active.apps.filter(item => item.enabled), 5), go('apps', 'Gérer les publications'));
  };
  function bars(series, total) {
    return '<div class="zt-bars">' + series.map(([title, number, tone]) => '<div class="zt-bar-row">' +
      '<span>' + esc(title) + '</span><div class="zt-bar-track" role="meter" aria-label="' + esc(title) +
      '" aria-valuemin="0" aria-valuemax="' + Math.max(total, 1) + '" aria-valuenow="' + number +
      '"><span class="zt-bar-fill zt-fill-' + tone + '" style="width:' + (total ? 100 * number / total : 0) +
      '%"></span></div><b>' + number + '</b></div>').join('') + '</div>';
  }
  function dependency(title, online, desc) {
    return '<div class="zt-dependency"><div><strong>' + esc(title) + '</strong><p>' + esc(desc) +
      '</p></div>' + badge(online ? 'up' : 'down', online ? 'Joignable' : 'Indisponible') + '</div>';
  }

  function appTable(key, rows, size) {
    return table(key, rows, [
      col('Application', row => row.name, row => link('show-app', row.name, row.id)),
      col('Adresse publiée', row => row.fqdn, row => code(row.fqdn)),
      col('Origine', row => row.origin, row => code(row.origin + ':' + row.port)),
      col('Groupe', row => row.pool),
      col('Publication', row => Number(row.enabled), row => badge(row.enabled ? 'active' : 'disabled')),
      col('Action', null, row => button('edit-app', 'Modifier', { key: row.id }))
    ], { size, caption: 'Applications privées' });
  }
  V.apps = () => head('Applications d’entreprise', 'Applications Accès privé : segment publié, origine et groupe de connecteurs qui porte le trafic.',
    primary('new-app', 'Ajouter une application')) + versionTabs() +
    panel('Catalogue', toolbar('apps', 'Filtrer les applications') + appTable('apps', selectedConfig().apps)) +
    note('Chemin depuis le point d’application', 'Une publication crée une destination logique. La politique et un connecteur joignable restent nécessaires pour ouvrir une session.');
  function appForm(id) {
    const row = id ? byId(L.draft.apps, id) : null;
    const pools = [...new Set(L.connectors.map(node => node.pool))];
    changeDialog(row ? 'Modifier ' + row.name : 'Ajouter une application', 'La publication s’appliquera après validation du brouillon.',
      formGrid(
        input('id', 'Identifiant', row?.id, { placeholder: 'portail-rh', required: true, locked: !!row }),
        input('name', 'Nom affiché', row?.name, { required: true }),
        input('fqdn', 'Nom accessible aux utilisateurs', row?.fqdn, { placeholder: 'portail-rh.aurora-sport.fr', required: true }),
        input('origin', 'Nom DNS résolu par les connecteurs', row?.origin, { placeholder: 'rh01.aurora.local', required: true }),
        select('protocol', 'Protocole', [['https', 'HTTPS · navigateur ou agent'], ['tcp', 'TCP · agent']], row?.protocol ?? 'https'),
        input('port', 'Port d’origine', row?.port ?? 443, { type: 'number', min: 1, max: 65535, required: true }),
        select('pool', 'Groupe de connecteurs', opts(pools), row?.pool ?? pools[0]),
        input('owner', 'Responsable métier', row?.owner, { required: true })
      ) + checkbox('enabled', 'Publier l’application', row?.enabled ?? true),
      'Enregistrer dans le brouillon', data => Z.stageApp(L, {
        id: field(data, 'id'), name: field(data, 'name'), fqdn: field(data, 'fqdn').toLowerCase(),
        origin: field(data, 'origin').toLowerCase(), protocol: field(data, 'protocol'), port: Number(field(data, 'port')),
        pool: field(data, 'pool'), owner: field(data, 'owner'), enabled: data.has('enabled')
      }), 'Application enregistrée dans le brouillon.');
  }
  actions['new-app'] = () => appForm();
  actions['edit-app'] = appForm;
  actions['show-app'] = id => {
    const app = byId(selectedConfig().apps, id) ?? byId(L.active.apps, id);
    if (!app) return;
    mark('app', { app: id });
    const policies = selectedConfig().rules.filter(rule => rule.app === id);
    information(app.name, app.fqdn,
      detail([
        ['Identifiant', monospaced(app.id)], ['Origine', monospaced(app.origin + ':' + app.port)],
        ['Équipe propriétaire', app.owner], ['Groupe de connecteurs', app.pool],
        ['Protocole', app.protocol.toUpperCase()], ['Publication', yesNo(app.enabled)]
      ]) +
      panel('Chemins immédiatement éligibles', Z.candidates(L, app).length ?
        '<ul class="zt-clean-list">' + Z.candidates(L, app).map(node => '<li>' + code(node.id) +
          '<span>' + node.latency + ' ms simulées</span></li>').join('') + '</ul>' :
        empty('Aucun connecteur', 'Vérifie la disponibilité et la joignabilité de l’origine.')) +
      panel('Stratégies d’accès ciblant cette application', policies.length ?
        '<ul class="zt-clean-list">' + policies.map(rule => '<li>' + code(rule.id) + badge(rule.action) + '</li>').join('') + '</ul>' :
        empty('Aucune règle', 'Le refus implicite s’applique.')), true);
  };

  function connectorState(node) {
    if (!node.online || L.now - node.heartbeat >= 5 * Z.MIN) return ['down', 'Hors ligne'];
    if (node.drained) return ['challenge', 'Drainé'];
    return ['up', 'En service'];
  }
  V.connectors = () => head('Connecteurs', 'Suis les battements de cœur et vérifie les origines atteignables par groupe.') +
    panel('Inventaire des connecteurs', toolbar('connectors', 'Filtrer par site, groupe ou connecteur') +
      table('connectors', L.connectors, [
        col('Connecteur', row => row.id, row => link('show-connector', row.id, row.id)),
        col('Site', row => row.site), col('Groupe', row => row.pool),
        col('État', row => connectorState(row)[1], row => badge(...connectorState(row))),
        col('Origines', row => row.reachable.length),
        col('Latence', row => row.latency, row => esc(row.latency + ' ms')),
        col('Dernier signal', row => row.heartbeat, row => esc(shortDate(row.heartbeat))),
        col('Action', null, row => button('edit-connector', 'Configurer', { key: row.id }))
      ], { caption: 'Inventaire des connecteurs' })) +
    note('Drainage du laboratoire', 'Le drainage retire le connecteur des chemins admissibles et ferme les sessions qui y restent attachées. Les nouvelles connexions sélectionnent un autre chemin éligible.');
  actions['show-connector'] = id => {
    const node = byId(L.connectors, id);
    if (!node) return;
    mark('connector', { connector: id });
    const apps = [...new Map([...L.active.apps, ...L.draft.apps].map(app => [app.id, app])).values()]
      .filter(app => app.pool === node.pool);
    information('Connecteur ' + id, node.site + ' · groupe ' + node.pool,
      detail([
        ['État de service', raw(badge(...connectorState(node)))],
        ['Battement de cœur', date(node.heartbeat)], ['Temps de trajet simulé', node.latency + ' ms'],
        ['Connexions attachées', L.sessions.filter(item => item.connector === id && item.state === 'active').length]
      ]) + panel('Vérification des origines',
        table('connector-detail', apps, [
          col('Application', app => app.id, app => code(app.id)),
          col('Résolution et port', app => app.origin, app => code(app.origin + ':' + app.port)),
          col('Origine déclarée', app => Number(node.reachable.includes(app.id)), app => esc(yesNo(node.reachable.includes(app.id)))),
          col('Chemin éligible', app => Number(Z.connectorEligible(L, node, app)), app => badge(Z.connectorEligible(L, node, app) ? 'up' : 'down',
            Z.connectorEligible(L, node, app) ? 'Prêt' : 'Indisponible'))
        ], { caption: 'Chemins de ce connecteur' })), true);
  };
  actions['edit-connector'] = id => {
    const node = byId(L.connectors, id);
    if (!node) return;
    const apps = [...new Map([...L.active.apps, ...L.draft.apps].map(app => [app.id, app])).values()]
      .filter(app => app.pool === node.pool);
    changeDialog('Configurer ' + id, 'Modification immédiate du chemin de données.',
      checkbox('online', 'Connecteur en ligne', node.online, 'Autorise le signal périodique.') +
      checkbox('drained', 'Retirer du service', node.drained, 'Les chemins attachés sont réévalués.') +
      formGrid(input('latency', 'Latence simulée en millisecondes', node.latency, { type: 'number', min: 1, max: 3000, required: true })) +
      checkboxes('reachable', 'Origines atteignables', options(apps), node.reachable),
      'Appliquer', data => Z.updateConnector(L, id, {
        online: data.has('online'), drained: data.has('drained'), latency: Number(field(data, 'latency')), reachable: data.getAll('reachable')
      }), 'État du connecteur mis à jour.');
  };

  V.policies = () => {
    const cfg = selectedConfig();
    const columns = [
      col('Ordre', null, row => '<span class="zt-order-index">' + row.position + '</span>'),
      col('Règle', row => row.title, row => link('show-rule', row.title, row.id) +
        '<small class="zt-cell-sub">' + esc(row.id) + '</small>'),
      col('Cible', row => row.app, row => code(row.app) + '<small class="zt-cell-sub">' + esc(Z.groups[row.group]) + '</small>'),
      col('Conditions', row => row.posture, row => '<span class="zt-condition">' + esc(label(row.posture)) + ' · ' +
        esc(label(row.context)) + '</span><small class="zt-cell-sub">MFA ' + (row.mfa ? 'requise' : 'facultative') +
        ' · risque ≤ ' + esc(label(row.risk)) + '</small>'),
      col('Effet', row => row.action, row => badge(row.enabled ? row.action : 'disabled')),
      col('Action', null, row => '<div class="zt-row-actions">' +
        button('edit-rule', 'Modifier', { key: row.id }) +
        (pageTab === 'draft' ? iconButton('move-up', 'up', 'Monter ' + row.title, row.id, row.position === 1) +
          iconButton('move-down', 'down', 'Descendre ' + row.title, row.id, row.position === cfg.rules.length) : '') +
        '</div>')
    ];
    return head('Stratégies d’accès', 'Le moteur évalue les règles de haut en bas et applique la première correspondance.',
      primary('new-rule', 'Ajouter une règle')) + versionTabs() +
      panel('Règles par application', toolbar('policies', 'Filtrer une règle ou son application') +
        table('policies', cfg.rules.map((row, i) => ({ ...row, position: i + 1 })), columns,
          { caption: 'Stratégies dans leur ordre d’évaluation' })) +
      note('Refus implicite', 'Si la liste ne produit aucune correspondance, le PEP laisse le chemin fermé. Une preuve MFA manquante sur une règle correspondante déclenche un défi.');
  };
  function editRule(id, copy = false) {
    const prev = id ? byId(L.draft.rules, id) : null;
    const row = prev ?? Z.rule('', L.draft.apps[0]?.id, 'staff');
    const editable = !prev || copy;
    changeDialog(copy ? 'Dupliquer une règle' : prev ? 'Modifier ' + prev.title : 'Ajouter une règle',
      'Les conditions de la règle sont cumulatives. Enregistre, teste le brouillon puis publie.',
      formGrid(
        input('id', 'Identifiant', copy ? row.id + '-copie' : row.id, { required: true, locked: !editable }),
        input('title', 'Libellé', row.title, { required: true }),
        select('app', 'Application cible', options(L.draft.apps), row.app),
        select('group', 'Groupe autorisé à correspondre', GROUPS, row.group),
        select('action', 'Décision', [['allow', 'Autoriser'], ['deny', 'Refuser']], row.action),
        select('posture', 'Posture minimale', opts(Z.postures), row.posture),
        select('context', 'Contexte réseau', opts(['any', ...Z.contexts]), row.context),
        select('risk', 'Risque maximal', opts(Z.risks), row.risk),
        input('ttl', 'Durée maximale en minutes', row.ttl, { type: 'number', min: 1, max: 120, required: true })
      ) + checkbox('mfa', 'Exiger l’authentification multifacteur (preuve fraîche)', row.mfa) +
      checkbox('enabled', 'Règle active après publication', row.enabled),
      'Enregistrer dans le brouillon', data => {
        const name = field(data, 'id');
        if (editable) required(!byId(L.draft.rules, name), 'Cet identifiant est déjà pris.');
        const value = Z.stageRule(L, {
          id: name, title: field(data, 'title'), app: field(data, 'app'), group: field(data, 'group'),
          action: field(data, 'action'), posture: field(data, 'posture'), context: field(data, 'context'),
          risk: field(data, 'risk'), ttl: Number(field(data, 'ttl')), mfa: data.has('mfa'), enabled: data.has('enabled')
        });
        pageTab = 'draft';
        return value;
      }, 'Règle enregistrée dans le brouillon.');
  }
  actions['new-rule'] = () => editRule();
  actions['edit-rule'] = id => editRule(id);
  actions['copy-rule'] = id => editRule(id, true);
  actions['show-rule'] = id => {
    const rule = byId(selectedConfig().rules, id);
    if (!rule) return;
    mark('rule', { rule: id, draft: pageTab === 'draft' });
    information(rule.title, rule.id,
      detail([
        ['Application', monospaced(rule.app)], ['Groupe', Z.groups[rule.group]],
        ['Effet', raw(badge(rule.action))], ['Posture', label(rule.posture)],
        ['Contexte', label(rule.context)], ['Risque maximal', label(rule.risk)],
        ['Preuve MFA', rule.mfa ? 'Exigée' : 'Facultative'], ['Durée maximale', rule.ttl + ' min'],
        ['État', raw(badge(rule.enabled ? 'active' : 'disabled'))]
      ]) + '<div class="zt-row-actions">' + button('copy-rule', 'Dupliquer', { key: id }) +
      button('delete-rule', 'Retirer du brouillon', { key: id, kind: 'danger' }) + '</div>');
  };
  actions['delete-rule'] = id => changeDialog('Retirer la règle ' + id, 'Les flux correspondants retomberont sur la règle suivante après publication.',
    note('Vérifie les cohortes', 'Vérifie les accès attendus dans la matrice avant de publier le retrait.'),
    'Retirer la règle', () => { Z.removeRule(L, id); pageTab = 'draft'; }, 'Règle retirée du brouillon.');
  function move(id, step) {
    const index = L.draft.rules.findIndex(rule => rule.id === id);
    mutate(() => Z.moveRule(L, id, index + step), 'Ordre du brouillon mis à jour.');
  }
  actions['move-up'] = id => move(id, -1);
  actions['move-down'] = id => move(id, 1);

  V.identities = () => head('Utilisateurs', 'Contrôle les groupes, le risque et les échéances des habilitations.') +
    panel('Annuaire du laboratoire', toolbar('identities', 'Filtrer par nom, groupe ou risque') +
      table('identities', L.users, [
        col('Sujet', row => row.name, row => link('identity-detail', row.name, row.id)),
        col('Identifiant', row => row.id, row => code(row.id)),
        col('Groupes', row => row.groups.join(', '), row => row.groups.map(group => '<span class="zt-chip">' + esc(Z.groups[group]) + '</span>').join(' ')),
        col('Risque', row => Z.risks.indexOf(row.risk), row => badge(row.risk === 'high' ? 'down' : row.risk === 'medium' ? 'challenge' : 'up', label(row.risk))),
        col('Échéance', row => row.end ?? Infinity, row => esc(date(row.end))),
        col('État', row => Number(row.active), row => identityBadge(row)),
        col('Action', null, row => button('identity-edit', 'Modifier', { key: row.id }))
      ], { caption: 'Identités et périmètre' })) +
    note('Fédération', 'Le fournisseur d’identité émet les attributs. La politique par application choisit comment les combiner avec le poste et le contexte.');
  function identityBadge(item) {
    const state = !item.active ? 'disabled' : item.end !== null && item.end <= L.now ? 'expired' : 'active';
    return badge(state);
  }
  actions['identity-detail'] = id => {
    const item = byId(L.users, id);
    if (!item) return;
    mark('identity', { user: id });
    information(item.name, 'Identité ' + id, detail([
      ['Groupes', item.groups.map(group => Z.groups[group]).join(', ')],
      ['Risque', label(item.risk)], ['Échéance', date(item.end)],
      ['État', raw(identityBadge(item))],
      ['Appareils', L.devices.filter(endpoint => endpoint.user === id).map(endpoint => endpoint.id).join(', ') || blank]
    ]));
  };
  actions['identity-edit'] = id => {
    const item = byId(L.users, id);
    const currentEnd = item.end === null ? '' : Math.ceil(Math.max(0, item.end - L.now) / Z.MIN);
    changeDialog('Modifier ' + item.name, 'Cette modification peut révoquer immédiatement des sessions.',
      checkbox('active', 'Compte actif', item.active) +
      formGrid(select('risk', 'Risque du sujet', opts(Z.risks), item.risk),
        input('minutes', 'Échéance en minutes à partir de maintenant', currentEnd,
          { type: 'number', min: 0, max: 10080, help: 'Laisse vide pour une habilitation sans échéance.' })) +
      checkboxes('groups', 'Groupes affectés', GROUPS, item.groups),
      'Appliquer', data => {
        const minutes = field(data, 'minutes');
        return Z.updateIdentity(L, id, {
          active: data.has('active'), risk: field(data, 'risk'), groups: data.getAll('groups'),
          end: minutes === '' ? null : L.now + Number(minutes) * Z.MIN
        });
      }, 'Identité synchronisée.');
  };

  const POSTURE_FIELDS = [
    ['managed', 'Géré'], ['encrypted', 'Chiffrement du disque'], ['edr', 'Protection du poste opérationnelle'],
    ['patched', 'Correctifs à jour'], ['agent', 'Agent démarré'], ['internet', 'Connectivité Internet'],
    ['dns', 'Résolution DNS'], ['trust', 'Autorité TLS de l’entreprise approuvée']
  ];
  V.devices = () => head('Appareils', 'Signaux de conformité Intune, client Accès sécurisé global et réseau : ils alimentent la décision et les diagnostics du terminal.') +
    panel('Inventaire des postes', toolbar('devices', 'Filtrer par poste ou identité') +
      table('devices', L.devices.map(item => ({ ...item, posture: Z.posture(L, item).state })), [
        col('Poste', row => row.id, row => link('device-detail', row.id, row.id)),
        col('Sujet associé', row => row.user),
        col('Posture', row => row.posture, row => badge(row.posture, row.posture === 'unmanaged' ? 'Non géré' : label(row.posture))),
        col('Contexte', row => row.context, row => esc(label(row.context))),
        col('Agent', row => Number(row.agent), row => badge(row.agent ? 'up' : 'neutral', row.agent ? 'Démarré' : 'Arrêté')),
        col('Dernière attestation', row => row.attested, row => esc(shortDate(row.attested))),
        col('Action', null, row => button('device-edit', 'Simuler les signaux', { key: row.id }))
      ], { caption: 'Appareils et télémétrie' }));
  actions['device-detail'] = id => {
    const device = byId(L.devices, id);
    const posture = Z.posture(L, device);
    mark('device', { device: id });
    information('Poste ' + id, 'Inventaire et attestation',
      detail([
        ['Sujet', device.user], ['Contexte', label(device.context)],
        ['Âge du signal', Math.floor(posture.age / Z.MIN) + ' min'],
        ['MFA valable jusqu’à', Z.clockStatus(L, device, device.user) ? date(device.mfaUntil) : blank],
        ...POSTURE_FIELDS.map(([key, title]) => [title, yesNo(device[key])])
      ]) + note('Écarts de conformité', posture.failed.join(', ') || 'Aucun écart.'),
      true);
  };
  actions['device-edit'] = id => {
    const device = byId(L.devices, id);
    changeDialog('Signaux de ' + id, 'Cet écran représente les sources de télémétrie du laboratoire.',
      select('context', 'Emplacement observé', opts(Z.contexts), device.context) +
      '<div class="zt-form-grid">' + POSTURE_FIELDS.map(([key, title]) => checkbox(key, title, device[key])).join('') + '</div>',
      'Appliquer les signaux', data => Z.updateEndpoint(L, id, {
        ...Object.fromEntries(POSTURE_FIELDS.map(([key]) => [key, data.has(key)])), context: field(data, 'context')
      }), 'Télémétrie mise à jour.');
  };

  function decisionInput(request, variant = 'decision') {
    const apps = request.draft === 'draft' || variant === 'matrix' ?
      [...new Map([...L.active.apps, ...L.draft.apps].map(app => [app.id, app])).values()] : L.active.apps;
    return formGrid(
      select('user', 'Identité évaluée', options(L.users), request.user),
      select('device', 'Poste et posture', L.devices.map(item => [item.id, item.id + ' · ' + (Z.posture(L, item).state)]), request.device),
      select('app', 'Application', options(apps), request.app),
      select('context', 'Contexte', [['actual', 'Observer celui du poste'], ...opts(Z.contexts)], request.context ?? 'actual'),
      select('mfa', 'Preuve multifacteur', [['actual', 'Observer celle du poste'], ['yes', 'Preuve présente'], ['no', 'Preuve absente']],
        request.mfa === true ? 'yes' : request.mfa === false ? 'no' : request.mfa ?? 'actual'),
      variant === 'matrix' ? select('expected', 'Résultat attendu', opts(['allow', 'deny', 'challenge', 'unavailable']), request.expected) :
        select('draft', 'Configuration évaluée', [['active', 'Active · v' + L.version], ['draft', 'Brouillon']], request.draft)
    );
  }
  function decisionRequest(data) {
    const context = field(data, 'context');
    const mfa = field(data, 'mfa');
    return {
      app: field(data, 'app'), user: field(data, 'user'), device: field(data, 'device'),
      ...(context !== 'actual' ? { context } : {}), ...(mfa !== 'actual' ? { mfa: mfa === 'yes' } : {})
    };
  }
  V.decision = () => head('What If', 'Évalue un scénario hypothétique et établis quelle règle décide de l’accès, sans créer de transaction.') +
    '<div class="zt-split zt-split-form">' + panel('Demande simulée',
      submitForm('decision', decisionInput({ ...simulation, draft: 'draft' }) +
        '<label class="zt-field"><span>Configuration évaluée</span><select name="target"><option value="active"' +
        (simulation.draft === 'active' ? ' selected' : '') + '>Active · v' + L.version + '</option><option value="draft"' +
        (simulation.draft === 'draft' ? ' selected' : '') + '>Brouillon</option></select></label>', 'Évaluer')) +
    panel('Résultat', previewResult ? decisionHeadline(previewResult) + detail([
      ['Règle déterminante', monospaced(previewResult.rule)],
      ['Autorisation du PDP', label(previewResult.authorization)],
      ['Posture', label(previewResult.posture.state)],
      ['Contexte pris en compte', label(previewResult.context)], ['MFA fraîche', yesNo(previewResult.mfa)],
      ['Chemin choisi', previewResult.route === 'browser' ? 'Navigateur' : previewResult.route === 'agent' ? 'Agent' : blank]
    ]) : empty('Aucune évaluation', 'Choisis un sujet, un poste et une application.'), go('policies', 'Voir les règles')) +
    '</div>' + (previewResult ? panel('Trace d’évaluation', trace(previewResult)) : '') +
    note('Scénario hypothétique', 'La console peut combiner un sujet et un poste de façon fictive. Le terminal suit la session locale et écrit un événement d’accès réel dans le laboratoire.');
  submit.decision = persistInline('decision', 'Évaluation enregistrée.', data => {
    const request = decisionRequest(data);
    simulation = { ...request, draft: field(data, 'target') };
    previewResult = Z.preview(L, request, simulation.draft === 'draft');
  });

  V.matrix = () => head('Matrice de validation', 'Teste les cas positifs et négatifs avant une publication ou une bascule.',
    primary('matrix-add', 'Ajouter un cas')) +
    panel('Cas de test', '<div class="zt-matrix-controls">' +
      '<fieldset class="zt-segmented"><legend>Configuration</legend><label><input type="radio" name="matrix-version" data-zt-choice="matrix" value="active"' +
      (matrixDraft ? '' : ' checked') + '> Active</label><label><input type="radio" name="matrix-version" data-zt-choice="matrix" value="draft"' +
      (matrixDraft ? ' checked' : '') + '> Brouillon</label></fieldset>' +
      button('matrix-run', 'Exécuter la matrice', { kind: 'primary', glyph: 'check', disabled: !matrixRows.length }) + '</div>' +
      table('matrix', matrixRows.map((row, index) => ({ ...row, index })), [
        col('Identité', row => row.user), col('Poste', row => row.device, row => code(row.device)),
        col('Application', row => row.app, row => code(row.app)),
        col('Contexte', row => row.context ?? '', row => esc(label(row.context ?? 'Observé'))),
        col('MFA', row => String(row.mfa), row => esc(row.mfa === undefined ? 'Observée' : yesNo(row.mfa))),
        col('Attendu', row => row.expected, row => badge(row.expected)),
        col('Actions', null, row => '<div class="zt-row-actions">' +
          button('matrix-edit', 'Modifier', { key: row.index }) +
          iconButton('matrix-remove', 'close', 'Supprimer le cas ' + (row.index + 1), row.index) + '</div>')
      ], { caption: 'Cas de validation' })) +
    panel('Résultats', matrixResult ? matrixResults(matrixResult) :
      empty('Aucun résultat', 'Lance la matrice pour comparer les effets aux attentes.'));
  function matrixResults(report) {
    const count = report.results.filter(row => row.pass).length;
    return '<div role="status" aria-live="polite" class="zt-matrix-summary">' +
      badge(count === report.results.length ? 'up' : 'down', count + ' / ' + report.results.length + ' conformes') +
      '<span>' + esc((report.draft ? 'Brouillon issu de v' : 'Active v') + report.version + ' · ' + shortDate(report.time)) +
      '</span></div>' + table('matrix-results', report.results.map((row, index) => ({ ...row, index })), [
        col('Sujet', row => row.user), col('Application', row => row.app),
        col('Attendu', row => row.expected, row => badge(row.expected)),
        col('Observé', row => row.verdict, row => badge(row.verdict)),
        col('Motif', row => row.code, row => link('matrix-trace', row.code, row.index)),
        col('Conformité', row => Number(row.pass), row => badge(row.pass ? 'up' : 'down', row.pass ? 'Conforme' : 'Écart'))
      ], { caption: 'Résultats de validation' });
  }
  function editMatrix(index) {
    const existing = Number.isInteger(index);
    const item = existing ? matrixRows[index] : { user: 'quentin', device: 'adm-ql01', app: 'intranet', expected: 'allow' };
    changeDialog(existing ? 'Modifier le cas' : 'Ajouter un cas', 'Indique l’effet attendu avant d’exécuter le test.',
      decisionInput(item, 'matrix'), 'Enregistrer le cas', data => {
        const row = { ...decisionRequest(data), expected: field(data, 'expected') };
        required(existing || matrixRows.length < 30, 'La matrice accepte 30 cas.');
        if (existing) matrixRows[index] = row;
        else matrixRows.push(row);
        L.ui.matrixRows = matrixRows;
      }, 'Cas de validation enregistré.');
  }
  actions['matrix-add'] = () => editMatrix();
  actions['matrix-edit'] = key => editMatrix(Number(key));
  actions['matrix-remove'] = key => mutate(() => {
    matrixRows.splice(Number(key), 1);
    L.ui.matrixRows = matrixRows;
  });
  actions['matrix-run'] = () => mutate(() => {
    matrixResult = Z.saveMatrix(L, matrixRows, matrixDraft);
    return matrixResult;
  }, 'Matrice évaluée et consignée.');
  actions['matrix-trace'] = key => {
    const row = matrixResult?.results[Number(key)];
    if (row) information('Trace du cas ' + (Number(key) + 1), 'Résultat de la dernière exécution',
      decisionHeadline(row) + trace(row), true);
  };

  V.logs = () => head('Journaux de trafic', 'Retrouve le motif, la règle et le chemin associés à chaque transaction.',
    button('capture-logs', 'Consigner la consultation', { glyph: 'check' })) +
    panel('Événements du plan de données', toolbar('logs', 'Filtrer par application, motif ou sujet',
      '<label class="zt-inline-field"><span>Canal</span><select data-zt-choice="log-kind">' +
      [['all', 'Tous'], ...Object.entries(ACCESS_KIND)].map(([key, title]) => '<option value="' + key + '"' +
        ((filters.logKind ?? 'all') === key ? ' selected' : '') + '>' + esc(title) + '</option>').join('') +
      '</select></label><label class="zt-inline-field"><span>Verdict</span><select data-zt-choice="log-verdict">' +
      [['all', 'Tous'], ...opts(['allow', 'deny', 'challenge', 'unavailable', 'revoked', 'expired'])].map(([key, title]) =>
        '<option value="' + key + '"' + ((filters.logVerdict ?? 'all') === key ? ' selected' : '') + '>' + esc(title) + '</option>').join('') +
      '</select></label>') + logTable('logs', filteredLog())) +
    panel('Journal du plan de contrôle', toolbar('audit', 'Filtrer les modifications ou inspections') +
      table('audit', L.ev.filter(row => !Object.hasOwn(ACCESS_KIND, row.kind)).reverse(), [
        col('Heure', row => row.time, row => esc(shortDate(row.time))),
        col('Type', row => row.kind, row => code(row.kind)),
        col('Cible', row => eventTarget(row)),
        col('Détail', row => row.id, row => link('show-audit', 'Événement ' + row.id, row.id))
      ], { caption: 'Événements du plan de contrôle' })) +
    note('Rétention de la simulation', 'Le journal du plan de données garde les 300 dernières entrées. Les indicateurs calculés dans la console utilisent cette fenêtre, même si tu sélectionnes un intervalle plus long.');
  function eventTarget(row) {
    return row.app ?? row.device ?? row.user ?? row.connector ?? row.rule ?? row.section ?? row.service ?? 'Configuration';
  }
  function filteredLog() {
    return L.log.filter(row => (!filters.logKind || filters.logKind === 'all' || row.kind === filters.logKind) &&
      (!filters.logVerdict || filters.logVerdict === 'all' || row.verdict === filters.logVerdict)).slice().reverse();
  }
  function logTable(key, rows, size) {
    return table(key, rows, [
      col('Heure', row => row.time, row => esc(shortDate(row.time))),
      col('Canal', row => row.kind, row => esc(ACCESS_KIND[row.kind] ?? row.kind)),
      col('Sujet', row => row.user ?? row.from, row => code(row.user ?? row.from)),
      col('Cible', row => row.app ?? row.destination ?? row.to, row => code(row.app ?? row.destination ?? row.to)),
      col('Verdict', row => row.verdict, row => badge(row.verdict)),
      col('Motif', row => row.code ?? row.rule ?? '', row => link('show-log', row.code ?? row.rule ?? 'Voir le flux', row.id)),
      col('Révision', row => row.version, row => code('v' + row.version))
    ], { size, caption: 'Journaux de trafic' });
  }
  actions['show-log'] = key => {
    const row = L.log.find(item => item.id === Number(key));
    if (!row) return;
    mark('log', { event: row.id, verdict: row.verdict, code: row.code });
    information('Événement ' + row.id, ACCESS_KIND[row.kind] + ' · ' + date(row.time),
      detail([
        ['Sujet', row.user ?? row.from], ['Poste', monospaced(row.device)],
        ['Cible', monospaced(row.app ?? row.host ?? row.to)], ['Verdict', raw(badge(row.verdict))],
        ['Motif', row.reason ?? WEB_REASON[row.code] ?? row.code ?? blank],
        ['Règle', monospaced(row.rule)], ['Révision', 'v' + row.version], ['Connecteur', monospaced(row.connector)],
        ['Session', monospaced(row.session)], ['Inspection', row.inspection], ['Contrôle des données', row.dlp],
        ['Contexte', row.context ? label(row.context) : blank], ['Port', row.port]
      ]) + (row.trace ? panel('Trace de décision', trace(row)) : ''), true);
  };
  actions['show-audit'] = key => {
    const row = L.ev.find(item => item.id === Number(key));
    if (row) information('Événement de contrôle ' + row.id, date(row.time),
      '<pre class="zt-json">' + esc(JSON.stringify(row, null, 2)) + '</pre>', true);
  };
  actions['capture-logs'] = () => {
    const rows = filteredLog().filter(row => matchText(row, filters.logs ?? ''));
    mark('log-review', { count: rows.length, verdicts: [...new Set(rows.map(row => row.verdict))] });
    toast(rows.length + ' événements inclus dans la consultation.');
  };

  V.sessions = () => head('Sessions', 'Consulte les chemins en service et les motifs de fermeture.') +
    panel('Sessions du PEP', toolbar('sessions', 'Filtrer par poste, application ou état') +
      table('sessions', L.sessions.slice().reverse(), [
        col('Session', row => row.id, row => link('show-session', row.id, row.id)),
        col('Identité', row => row.user),
        col('Poste', row => row.device, row => code(row.device)),
        col('Application', row => row.app),
        col('Chemin', row => row.connector, row => code(row.connector)),
        col('Fin maximale', row => row.expires, row => esc(shortDate(row.expires))),
        col('État', row => row.state, row => badge(row.state)),
        col('Action', null, row => button('end-session', 'Fermer', { key: row.id, disabled: row.state !== 'active', kind: 'danger' }))
      ], { caption: 'Sessions du point d’application', empty: 'Lance un test d’accès depuis le terminal pour ouvrir une session.' })) +
    note('Nouvelle connexion après incident', 'Un chemin existant reste attaché à son connecteur. Si celui-ci disparaît, le client doit créer une nouvelle session sur un chemin sain.');
  actions['show-session'] = id => {
    const row = byId(L.sessions, id);
    if (!row) return;
    mark('session', { session: id });
    information('Session ' + id, row.user + ' · ' + row.app,
      detail([
        ['État', raw(badge(row.state))], ['Poste', monospaced(row.device)],
        ['Connecteur choisi à l’ouverture', monospaced(row.connector)], ['Révision à l’ouverture', 'v' + row.version],
        ['Début', date(row.created)], ['Échéance maximale', date(row.expires)],
        ['Fin effective', date(row.end)], ['Motif de fin', Z.reasons[row.reason] ?? blank]
      ]));
  };
  actions['end-session'] = id => changeDialog('Fermer la session ' + id,
    'Le poste devra obtenir une nouvelle décision lors de sa prochaine tentative.',
    note('Journalisation', 'Le PEP consigne l’identifiant de session et le motif de fermeture.'),
    'Fermer la session', () => Z.closeSession(L, id), 'Session fermée.');

  V.changes = () => {
    const changes = Z.changes(L);
    const validation = Z.validateConfig(L);
    const labels = {
      apps: 'Applications d’entreprise', rules: 'Stratégies d’accès', tls: 'Inspection TLS', web: 'Filtrage de contenu web',
      segments: 'Flux intercharges', legacy: 'VPN résiduel'
    };
    return head('Publications', 'Examine le brouillon, confirme son activation et retrouve les versions antérieures.',
      button('publish', 'Publier le brouillon', { glyph: 'check', kind: 'primary', disabled: !changes.length }) +
      button('discard', 'Abandonner', { disabled: !changes.length })) +
      '<div class="zt-split">' +
      panel('Différences en attente', toolbar('changes', 'Filtrer les changements') +
        table('changes', changes.map((item, index) => ({ ...item, index })), [
          col('Section', row => row.section, row => esc(labels[row.section] ?? row.section)),
          col('Objet', row => row.id, row => link('show-change', row.id, row.index)),
          col('Mutation', row => row.type, row => esc(({ add: 'Ajout', remove: 'Retrait', update: 'Modification', reorder: 'Réordonnancement' })[row.type]))
        ], { caption: 'Différences entre l’état actif et le brouillon' })) +
      panel('Contrôles du brouillon', validationView(validation),
        button('validate-draft', 'Consigner les contrôles', { glyph: 'check' })) + '</div>' +
      panel('Historique des versions', table('history', [...L.history].reverse(), [
        col('Version', row => row.version, row => link('show-revision', 'v' + row.version, row.version)),
        col('Publication', row => row.time, row => esc(date(row.time))),
        col('Justification', row => row.note),
        col('Action', null, row => button('rollback', 'Préparer un retour', { key: row.version, disabled: row.version === L.version }))
      ], { caption: 'Historique de publication' }));
  };
  function validationView({ errors, warnings }) {
    if (!errors.length && !warnings.length) return '<div class="zt-validation">' + badge('up', 'Contrôles configurés satisfaits') +
      '<p>La validation structurelle complète les tests fonctionnels par cohorte.</p></div>';
    return '<ul class="zt-validation-list">' + [...errors.map(row => [row, 'down']), ...warnings.map(row => [row, 'challenge'])].
      map(([row, tone]) => '<li>' + badge(tone, tone === 'down' ? 'Bloquant' : 'Avertissement') +
      '<div>' + code(row.scope) + '<p>' + esc(row.text) + '</p></div></li>').join('') + '</ul>';
  }
  actions['validate-draft'] = () => {
    const check = Z.validateConfig(L);
    mark('validation', { errors: check.errors.length, warnings: check.warnings.length });
    toast(check.errors.length + ' erreur(s) · ' + check.warnings.length + ' avertissement(s).');
  };
  actions['show-change'] = key => {
    const item = Z.changes(L)[Number(key)];
    if (!item) return;
    mark('diff', { section: item.section, target: item.id });
    information('Modification de ' + item.id, item.section, compareObjects(item.before, item.after), true);
  };
  function compareObjects(before, after) {
    return '<div class="zt-compare"><section><h3>Avant</h3><pre class="zt-json">' +
      esc(before === undefined ? blank : JSON.stringify(before, null, 2)) +
      '</pre></section><section><h3>Après</h3><pre class="zt-json">' +
      esc(after === undefined ? blank : JSON.stringify(after, null, 2)) + '</pre></section></div>';
  }
  actions['publish'] = () => changeDialog('Publier la configuration', 'La nouvelle version s’appliquera à tous les chemins du laboratoire.',
    validationView(Z.validateConfig(L)) +
    input('note', 'Justification du changement', '', { placeholder: 'Validation du pilote billetterie', required: true }),
    'Publier', data => Z.commit(L, field(data, 'note')), version => 'Version v' + version + ' publiée.');
  actions['discard'] = () => changeDialog('Abandonner le brouillon', 'La console remplacera le brouillon par la configuration active.',
    note('Effet', 'Les modifications préparées dans les applications, politiques et contrôles web seront perdues.'),
    'Abandonner le brouillon', () => Z.discard(L), 'Brouillon remplacé par la version active.');
  actions['show-revision'] = key => {
    const entry = L.history.find(item => item.version === Number(key));
    if (!entry) return;
    mark('revision', { version: entry.version });
    information('Révision v' + entry.version, date(entry.time),
      detail([
        ['Justification', entry.note], ['Applications', entry.config.apps.length], ['Règles', entry.config.rules.length],
        ['Inspection TLS', yesNo(entry.config.tls.enabled)], ['VPN', yesNo(entry.config.legacy.enabled)]
      ]) + '<details class="zt-revision-data"><summary>Afficher la configuration</summary><pre class="zt-json">' +
      esc(JSON.stringify(entry.config, null, 2)) + '</pre></details>', true);
  };
  actions.rollback = key => changeDialog('Préparer le retour à v' + key,
    'La configuration historique remplacera le brouillon et pourra être testée.',
    note('Publication distincte', 'Le retour effectif crée une nouvelle révision lors de sa publication.'),
    'Charger dans le brouillon', () => Z.rollback(L, Number(key)), 'Version historique chargée dans le brouillon.');

  V.web = () => {
    const web = selectedConfig().web;
    return head('Filtrage de contenu web', 'Profil de sécurité Aurora : catégories web, services cloud approuvés et stratégie de données.',
      button('web-config', 'Configurer les contrôles', { glyph: 'shield', kind: 'primary' })) +
      versionTabs() + '<div class="zt-count-grid">' +
      countCard('Catégories bloquées', web.blocked.length, 'Passerelle web · SWG') +
      countCard('Services approuvés', web.sanctioned.length, 'Contrôle des usages cloud · CASB') +
      countCard('Mode de données', ({ off: 'Désactivé', monitor: 'Observation', enforce: 'Blocage' })[web.dlp], 'Prévention de fuite · DLP') +
      '</div>' + panel('Destinations du laboratoire',
      toolbar('destinations', 'Filtrer une destination ou une catégorie') +
      table('destinations', Z.destinations, [
        col('Destination', row => row.display), col('Nom DNS', row => row.host, row => code(row.host)),
        col('Catégorie', row => row.category, row => esc(CATEGORY[row.category])),
        col('SWG', row => Number(web.blocked.includes(row.category)), row => badge(web.blocked.includes(row.category) ? 'deny' : 'allow',
          web.blocked.includes(row.category) ? 'Bloquée' : 'Admise')),
        col('CASB', row => Number(web.sanctioned.includes(row.id)), row => esc(web.sanctioned.includes(row.id) ? 'Approuvée' : 'Non approuvée'))
      ], { caption: 'Destinations web et contrôles' })) +
      '<div class="zt-split zt-split-form">' + panel('Tester une transaction',
        submitForm('web', formGrid(
          select('device', 'Poste', L.devices.map(item => [item.id, item.id]), webProbe.device),
          select('destination', 'Destination', options(Z.destinations), webProbe.destination),
          select('operation', 'Opération', [['visit', 'Consulter'], ['upload', 'Déposer un fichier']], webProbe.operation),
          select('data', 'Classification fictive du fichier', opts(Z.dataClasses), webProbe.data)
        ), 'Tester sur la configuration active')) +
      panel('Résultat du test', webResult ? '<div class="zt-web-result" aria-live="polite">' +
        badge(webResult.verdict) + code(webResult.code) +
        '<p>' + esc(WEB_REASON[webResult.code]) + '</p>' + detail([
          ['Catégorie', CATEGORY[webResult.category]], ['Inspection', inspectionLabel(webResult.inspection)],
          ['Données', webResult.data], ['Issue DLP', webResult.dlp], ['Service approuvé', yesNo(webResult.sanctioned)]
        ]) + '</div>' : empty('Aucun test', 'Choisis une destination et une opération.')) + '</div>';
  };
  actions['web-config'] = () => {
    const web = L.draft.web;
    changeDialog('Contrôles SWG, CASB et DLP', 'Les contrôles seront actifs après publication du brouillon.',
      checkboxes('blocked', 'Catégories bloquées par la passerelle', Object.entries(CATEGORY), web.blocked) +
      checkboxes('sanctioned', 'Services cloud approuvés', options(Z.destinations), web.sanctioned) +
      select('dlp', 'Mode de contrôle des dépôts', [['off', 'Désactivé'], ['monitor', 'Observer'], ['enforce', 'Bloquer']], web.dlp,
        'Le moteur combine la classification, l’approbation du service et la capacité d’inspection.'),
      'Enregistrer dans le brouillon', data => {
        Z.stageWeb(L, { blocked: data.getAll('blocked'), sanctioned: data.getAll('sanctioned'), dlp: field(data, 'dlp') });
        pageTab = 'draft';
      }, 'Contrôles web enregistrés dans le brouillon.');
  };
  submit.web = persistInline('web', 'Transaction consignée dans le journal.', data => {
    webProbe = Object.fromEntries(['device', 'destination', 'operation', 'data'].map(key => [key, field(data, key)]));
    webResult = Z.webTest(L, webProbe);
  });

  function inspectionLabel(value) {
    return ({
      bypass: 'Transit sans déchiffrement', privacy: 'Exclusion de confidentialité', exception: 'Exception technique',
      inspected: 'Trafic inspecté', unmanaged: 'Poste non géré'
    })[value] ?? value;
  }
  V.tls = () => {
    const cfg = selectedConfig();
    const tls = cfg.tls;
    return head('Inspection TLS', 'Définis le déchiffrement autorisé et vérifie les exclusions de confidentialité.',
      button('tls-config', 'Modifier le périmètre', { glyph: 'lock', kind: 'primary' })) + versionTabs() +
      '<div class="zt-split">' +
      panel('Politique d’inspection', detail([
        ['Déchiffrement', raw(badge(tls.enabled ? 'active' : 'disabled'))],
        ['Catégories incluses', tls.categories.map(key => CATEGORY[key]).join(', ') || blank],
        ['Exceptions explicites', tls.exclusions.map(id => byId(Z.destinations, id)?.display ?? id).join(', ') || blank],
        ['Expiration des exceptions', date(tls.exceptionUntil)]
      ])) + panel('Décisions attendues',
        note('Santé et banque', 'La simulation conserve ces catégories hors déchiffrement. Le journal enregistre la décision et la catégorie.') +
        note('Épinglage de certificat', 'Une application épinglée peut échouer avec un certificat de proxy. Cible une exception par destination avec une échéance.', 'warn')) +
      '</div>' + panel('Vérification depuis un poste',
        '<p class="zt-inset-text">Teste le trajet sur la politique active à l’aide du banc web. Vérifie le verdict, le mode d’inspection et la visibilité DLP.</p>',
        go('web', 'Ouvrir le banc web')) +
      panel('Ancre de confiance sur les postes', table('tls-devices', L.devices, [
        col('Poste', row => row.id, row => link('device-detail', row.id, row.id)),
        col('Géré', row => Number(row.managed), row => esc(yesNo(row.managed))),
        col('Confiance TLS', row => Number(row.trust), row => badge(row.trust ? 'up' : 'neutral', row.trust ? 'Déployée' : 'Absente'))
      ], { caption: 'Autorité TLS de la simulation' }));
  };
  actions['tls-config'] = () => {
    const tls = L.draft.tls;
    changeDialog('Modifier l’inspection TLS', 'Vérifie le périmètre et traite les exceptions comme des décisions temporaires.',
      checkbox('enabled', 'Activer l’inspection ciblée', tls.enabled) +
      checkboxes('categories', 'Catégories à inspecter', Object.entries(CATEGORY), tls.categories,
        'Le contrôle de publication bloque l’inclusion de la santé et de la banque.') +
      checkboxes('exclusions', 'Exceptions par destination', options(Z.destinations), tls.exclusions) +
      input('minutes', 'Échéance des exceptions en minutes', tls.exceptionUntil === null ? '' :
        Math.max(0, Math.ceil((tls.exceptionUntil - L.now) / Z.MIN)),
        { type: 'number', min: 0, max: 10080, help: 'Laisse vide pour une exclusion permanente.' }),
      'Enregistrer dans le brouillon', data => {
        const input = field(data, 'minutes');
        Z.stageTls(L, {
          enabled: data.has('enabled'), categories: data.getAll('categories'),
          exclusions: data.getAll('exclusions'), exceptionUntil: input ? L.now + Number(input) * Z.MIN : null
        });
        pageTab = 'draft';
      }, 'Inspection TLS enregistrée dans le brouillon.');
  };

  V.segments = () => head('Flux entre charges de travail', 'Autorise les dépendances orientées et vérifie que les autres flux restent fermés.',
    primary('segment-new', 'Ajouter une dépendance')) + versionTabs() + panel('Autorisations explicites',
    toolbar('segments', 'Filtrer par source, destination ou port') +
    table('segments', selectedConfig().segments, [
      col('Identifiant', row => row.id, row => code(row.id)),
      col('Source', row => row.from), col('Destination', row => row.to),
      col('Port TCP', row => row.port, row => code(row.port)),
      col('Actions', null, row => '<div class="zt-row-actions">' +
        button('segment-edit', 'Modifier', { key: row.id }) +
        button('segment-delete', 'Retirer', { key: row.id, kind: 'danger' }) + '</div>')
    ], { caption: 'Flux intercharges autorisés' })) +
    '<div class="zt-split zt-split-form">' +
    panel('Tester une dépendance', submitForm('segment', formGrid(
      select('from', 'Charge source', opts(Z.workloads), flow.from),
      select('to', 'Charge cible', opts(Z.workloads), flow.to),
      input('port', 'Port de destination', flow.port, { type: 'number', min: 1, max: 65535, required: true })
    ), 'Tester la règle active')) +
    panel('Résultat', segmentResult ? '<div class="zt-web-result" aria-live="polite">' +
      badge(segmentResult.verdict) + detail([
        ['Sens', segmentResult.from + ' → ' + segmentResult.to], ['Port TCP', segmentResult.port],
        ['Règle', monospaced(segmentResult.rule)], ['Révision', 'v' + segmentResult.version]
      ]) + '</div>' : empty('Aucun test', 'Choisis les deux charges et le port à vérifier.')) + '</div>' +
    note('Filtrage orienté et état du flux', 'La règle décrit la direction d’ouverture. Les réponses d’un flux établi et une nouvelle connexion en sens inverse sont deux situations différentes.');
  function segmentForm(id) {
    const current = id && byId(L.draft.segments, id);
    const row = current || { id: '', from: flow.from, to: flow.to, port: flow.port };
    changeDialog(current ? 'Modifier le flux ' + row.id : 'Ajouter une dépendance TCP', 'Le flux apparaîtra dans le brouillon.',
      formGrid(input('id', 'Identifiant', row.id, { locked: !!current, required: true }),
        select('from', 'Charge source', opts(Z.workloads), row.from),
        select('to', 'Charge destination', opts(Z.workloads), row.to),
        input('port', 'Port TCP', row.port, { type: 'number', min: 1, max: 65535, required: true })),
      'Enregistrer dans le brouillon', data => {
        const id = field(data, 'id');
        if (!current) required(!byId(L.draft.segments, id), 'Identifiant déjà utilisé.');
        Z.stageSegment(L, { id, from: field(data, 'from'), to: field(data, 'to'), port: Number(field(data, 'port')) });
        pageTab = 'draft';
      }, 'Dépendance enregistrée dans le brouillon.');
  }
  actions['segment-new'] = () => segmentForm();
  actions['segment-edit'] = segmentForm;
  actions['segment-delete'] = id => changeDialog('Retirer ' + id, 'Le retrait s’appliquera à la prochaine publication.',
    note('Impact', 'Vérifie les ouvertures de connexion nécessaires au service avant d’activer ce retrait.'),
    'Retirer', () => { Z.removeSegment(L, id); pageTab = 'draft'; }, 'Dépendance retirée du brouillon.');
  submit.segment = persistInline('segment', 'Test de dépendance consigné.', data => {
    flow = { from: field(data, 'from'), to: field(data, 'to'), port: Number(field(data, 'port')) };
    segmentResult = Z.segmentTest(L, flow.from, flow.to, flow.port);
  });

  V.migration = () => {
    const cfg = selectedConfig();
    const info = cfg.legacy;
    const healthy = L.active.apps.filter(item => item.enabled && Z.candidates(L, item).length).length;
    return head('Migration depuis le VPN', 'Réduis les routes résiduelles après preuve de fonctionnement de l’accès par application.',
      button('vpn-config', 'Modifier le périmètre VPN', { glyph: 'link', kind: 'primary' })) + versionTabs() +
      '<div class="zt-count-grid">' +
      countCard('Chemins ZTNA disponibles', healthy, 'Publication active et connecteur admissible') +
      countCard('Applications joignables via VPN', cfg.apps.filter(item => Z.vpnDecision(L, item.id, cfg)).length, 'Configuration consultée', 'warn') +
      countCard('Dossier de changement', info.ticket || blank, 'Échéance ' + date(info.until)) +
      '</div>' + panel('Comparaison par ressource', table('migration', cfg.apps, [
        col('Application', row => row.name, row => link('show-app', row.name, row.id)),
        col('Publication', row => Number(row.enabled), row => badge(row.enabled ? 'active' : 'disabled')),
        col('Connecteurs éligibles', row => Z.candidates(L, row).length),
        col('Règles actives ciblées', row => cfg.rules.filter(item => item.app === row.id && item.enabled).length),
        col('VPN', row => Number(Z.vpnDecision(L, row.id, cfg)), row => badge(Z.vpnDecision(L, row.id, cfg) ? 'challenge' : 'neutral',
          Z.vpnDecision(L, row.id, cfg) ? 'Route résiduelle' : 'Route retirée'))
      ], { caption: 'Couverture ZTNA et VPN par application' }), go('matrix', 'Valider les cohortes')) +
      note('Voie de secours bornée', 'Documente le ticket, la durée de coexistence et les preuves de rétablissement avant de retirer une route. L’application continue de contrôler ses rôles.');
  };
  actions['vpn-config'] = () => {
    const item = L.draft.legacy;
    changeDialog('Périmètre du VPN historique', 'Prépare les routes résiduelles et la date de fin dans le brouillon.',
      checkbox('enabled', 'Autoriser la voie VPN résiduelle', item.enabled) +
      checkboxes('applications', 'Ressources conservées sur le VPN', options(L.draft.apps), item.applications) +
      formGrid(input('ticket', 'Référence du changement', item.ticket),
        input('minutes', 'Échéance en minutes', item.until === null ? '' : Math.max(0, Math.ceil((item.until - L.now) / Z.MIN)),
          { type: 'number', min: 0, max: 10080, help: 'Laisse vide uniquement pour modéliser un accès sans échéance.' })),
      'Enregistrer dans le brouillon', data => {
        const input = field(data, 'minutes');
        Z.stageLegacy(L, {
          enabled: data.has('enabled'), applications: data.getAll('applications'), ticket: field(data, 'ticket'),
          until: input ? L.now + Number(input) * Z.MIN : null
        });
        pageTab = 'draft';
      }, 'Voie VPN enregistrée dans le brouillon.');
  };

  V.metrics = () => {
    const m = Z.metrics(L, range);
    const ratio = count => m.total ? (100 * count / m.total).toLocaleString('fr', { maximumFractionDigits: 1 }) + ' %' : blank;
    return head('Indicateurs d’accès', 'Suis les effets sur les accès privés et les délais du point de présence.',
      button('capture-metrics', 'Consigner le relevé', { glyph: 'check' })) +
      '<div class="zt-metric-window"><label class="zt-inline-field"><span>Fenêtre glissante</span><select data-zt-choice="range">' +
      [15, 30, 60, 120, 1440].map(value => '<option value="' + value + '"' + (range === value ? ' selected' : '') + '>' +
        (value === 1440 ? '24 heures' : value + ' minutes') + '</option>').join('') + '</select></label>' +
      '<span>Horloge du laboratoire · ' + esc(shortDate(L.now)) + '</span></div>' +
      '<div class="zt-count-grid">' +
      countCard('Tentatives', m.total, 'Accès réels simulés') +
      countCard('Autorisations', ratio(m.allowed), m.allowed + ' sur ' + m.total, 'good') +
      countCard('Indisponibilité', ratio(m.unavailable), m.unavailable + ' sur ' + m.total, 'bad') +
      countCard('Latence p95', m.p95 === null ? blank : m.p95 + ' ms', m.allowed + ' trajets autorisés') + '</div>' +
      '<div class="zt-split">' +
      panel('Répartition des décisions', bars([
        ['Autorisés', m.allowed, 'good'], ['Refusés', m.denied, 'bad'], ['Défi MFA', m.challenged, 'warn'],
        ['Indisponibles', m.unavailable, 'neutral']
      ], m.total)) +
      panel('Périmètre du relevé', detail([
        ['Fenêtre', range + ' min'], ['Défis MFA', m.challenged], ['Refus par politique ou identité', m.denied],
        ['Applications sur VPN', m.vpn], ['Sessions comptées actives', m.active]
      ])) + '</div>' +
      panel('Ventilation par application', toolbar('metrics', 'Filtrer les applications') +
        table('metrics', m.byApp, [
          col('Application', row => row.id, row => code(row.id)), col('Tentatives', row => row.total),
          col('Autorisations', row => row.allowed), col('Refus', row => row.denied),
          col('Défis MFA', row => row.challenged), col('Indisponibilités', row => row.unavailable)
        ], { caption: 'Indicateurs par application' })) +
      note('Interprétation', 'La p95 décrit les trajets autorisés du journal. Les défis, refus et indisponibilités restent visibles séparément. Un échantillon de quelques accès sert au diagnostic, pas à l’engagement de service.');
  };
  actions['capture-metrics'] = () => {
    const report = Z.metrics(L, range);
    mark('metrics', { minutes: range, report, version: L.version });
    toast('Relevé de ' + report.total + ' tentative(s) consigné.');
  };

  V.services = () => head('Intégrité des services', 'Teste l’effet d’une indisponibilité et le vieillissement des signaux (horloge du laboratoire).') +
    '<div class="zt-split">' +
    panel('Disponibilité du plan d’accès',
      '<div class="zt-service-list">' + [
        ['idp', 'Fournisseur d’identité', 'Valide la preuve du sujet et expose les attributs.'],
        ['pdp', 'Point de décision', 'Prend la décision et pilote l’ouverture du chemin.'],
        ['pep', 'Point d’application', 'Applique le verdict et surveille les sessions.']
      ].map(([key, title, description]) => '<div>' + dependency(title, L.health[key], description) +
        button('service-toggle', L.health[key] ? 'Simuler une interruption' : 'Rétablir', { key, kind: L.health[key] ? 'danger' : 'secondary' }) +
        '</div>').join('') + '</div>') +
    panel('Horloge du laboratoire', detail([
      ['Instant', date(L.now)], ['Fraîcheur de posture', '20 minutes'], ['Preuve MFA', '15 minutes'],
      ['Battement du connecteur', 'Seuil de 5 minutes']
    ]) + submitForm('clock', input('minutes', 'Minutes à avancer', 15, { type: 'number', min: 1, max: 1440 }), 'Avancer')) +
    '</div>' + note('Comportement du laboratoire', 'Les interruptions sont appliquées immédiatement. Les connecteurs en ligne continuent à émettre leur battement de cœur lors d’une avance du temps.');
  actions['service-toggle'] = id => {
    const next = !L.health[id];
    changeDialog(next ? 'Rétablir ' + id.toUpperCase() : 'Interrompre ' + id.toUpperCase(),
      'Le point d’application réévalue ses sessions au changement.',
      note('Exercice contrôlé', 'L’action modifie uniquement le scénario actif du laboratoire.'),
      next ? 'Rétablir le service' : 'Appliquer l’interruption',
      () => Z.updateHealth(L, id, next), next ? 'Service rétabli.' : 'Interruption simulée.');
  };
  submit.clock = persistInline('clock', 'Horloge avancée et sessions réévaluées.', data => Z.advance(L, Number(field(data, 'minutes'))));

  const revisionOptions = () => [
    ['active', 'Active · v' + L.version], ['draft', 'Brouillon'],
    ...[...L.history].reverse().map(row => [String(row.version), 'v' + row.version + ' · ' + row.note])
  ];
  const catalogue = () => {
    const rows = new Map([...L.active.apps, ...L.draft.apps].map(app => [app.id, app]));
    return options([...rows.values()]);
  };
  const navTo = (id, description) => button('navigate', description, { key: id, glyph: 'arrow' });
  const boolBadge = value => raw(badge(value ? 'good' : 'bad', value ? 'Validé' : 'À vérifier'));
  const ms = value => value == null ? blank : value + ' ms';
  const mbps = value => value == null ? blank : value + ' Mbit/s';
  const fmtCount = value => Intl.NumberFormat('fr-FR').format(value);
  const dec = value => Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value);
  const ageMinutes = value => value < Z.MIN ? (value / 1000).toFixed(0) + ' s' : dec(value / Z.MIN) + ' min';
  const evidenceLink = row => link('show-log', '#' + row.id, row.id);

  function diagnosticTable(key, rows, caption, staticTable = false) {
    return table(key, rows, [
      col('Contrôle', row => row.title),
      col('État', row => Number(row.pass), row => badge(row.pass ? 'good' : 'warn', row.pass ? 'Validé' : 'À vérifier')),
      col('Justificatif', row => row.detail)
    ], { caption, static: staticTable });
  }

  let intent = { site: 'stade', profile: 'vente', mode: 'strict', endpoint: '', exclusions: [] };
  let pathResult = null;
  const pathMessages = { ...Z.fabricMessages, EDGE_EXCLUDED: 'Le point de présence est exclu de la portée de l’étude.' };
  const pathMessage = code => pathMessages[code] ?? code;
  const profileOptions = () => Z.serviceProfiles.map(profile => [
    profile.id, profile.name + ' · ' + Z.queueClasses[profile.class] + ' · ' + profile.bandwidth + ' Mbit/s'
  ]);
  const siteOptions = options(Z.sites);
  const edgeOptions = options(Z.edges);
  const selectionModes = [['strict', 'Respect de tous les seuils'], ['degraded', 'Dégradé si capacité minimum']];

  function intentFields(current, prefix = '') {
    return formGrid(
      select(prefix + 'site', 'Site de départ', siteOptions, current.site),
      select(prefix + 'profile', 'Parcours de service', profileOptions(), current.profile),
      select(prefix + 'mode', 'Sélection', selectionModes, current.mode),
      input(prefix + 'bandwidth', 'Débit demandé (Mbit/s)', current.bandwidth ?? '',
        { type: 'number', min: 1, max: 1000, help: 'Laisse vide pour le débit de référence du parcours.' }),
      select(prefix + 'endpoint', 'Poste émetteur', [['', 'Poste de référence du parcours'], ...options(L.devices)], current.endpoint)
    ) + checkboxes(prefix + 'exclusions', 'Points de présence à exclure', edgeOptions, current.exclusions ?? []);
  }

  function readPath(data, prefix = '') {
    const bandwidth = field(data, prefix + 'bandwidth');
    return {
      site: field(data, prefix + 'site'), profile: field(data, prefix + 'profile'),
      mode: field(data, prefix + 'mode'), endpoint: field(data, prefix + 'endpoint'),
      exclusions: data.getAll(prefix + 'exclusions'), ...(bandwidth ? { bandwidth: Number(bandwidth) } : {})
    };
  }

  function pathTable(key, candidates, showActions = false) {
    return table(key, candidates, [
      col('Liaison', row => row.link, row => code(row.link) + '<small class="zt-cell-sub">' + esc(row.carrier) + '</small>'),
      col('Point de présence', row => row.edge, row => code(row.edge)),
      col('Délai', row => row.latency, row => esc(ms(row.latency))),
      col('Variation', row => row.jitter, row => esc(ms(row.jitter))),
      col('Perte', row => row.loss, row => esc(dec(row.loss) + ' %')),
      col('Disponible', row => row.headroom, row => esc(mbps(Math.max(0, row.headroom)))),
      col('Éligibilité', row => Number(row.strictPass), row => {
        const labels = [...row.blocks, ...row.serviceGaps];
        return badge(row.strictPass ? 'good' : row.usable ? 'warn' : 'bad',
          row.strictPass ? 'Dans les seuils' : row.usable ? 'Dégradé' : 'Écarté') +
          (labels.length ? '<small class="zt-cell-sub">' + esc(labels.join(' · ')) + '</small>' : '');
      }),
      ...(showActions ? [col('Détail', null, row => link('show-candidate', 'Détail du trajet', row.link))] : [])
    ], { caption: 'Chemins évalués' });
  }

  function pathDetails(result, key, inspect = false) {
    const selected = result.chosen;
    const profile = byId(Z.serviceProfiles, result.intent.profile);
    return '<div class="zt-count-grid">' +
      countCard('Autorisation applicative', label(result.application.verdict), result.application.code,
        result.application.verdict === 'allow' ? 'good' : 'warn') +
      countCard('État du chemin', label(result.network), selected ? selected.link + ' · ' + selected.edge : 'Aucune liaison retenue',
        result.network === 'allow' ? 'good' : result.network === 'monitor' ? 'warn' : 'bad') +
      countCard('Débit alloué', mbps(result.allocated), mbps(result.demand) + ' demandé') +
      countCard('Délai de parcours', ms(selected?.latency), 'Objectif ≤ ' + ms(profile.maxLatency)) + '</div>' +
      detail([
        ['Parcours', result.profile], ['Responsable', result.owner], ['Poste de référence', result.intent.endpoint],
        ['Trajet distant', selected?.remote ?? blank], ['Version de politique', 'v' + result.policyVersion],
        ['Révision de réseau', result.fabricRevision], ['Verdict global', raw(badge(result.verdict, result.code))]
      ]) + pathTable(key, result.candidates, inspect);
  }

  V.fabric = () => {
    const state = Z.fabric(L);
    const linksUp = state.links.filter(row => row.online).length;
    const edgesUp = state.points.filter(row => row.online).length;
    const obsolete = pathResult && (pathResult.fabricRevision !== state.revision || pathResult.policyVersion !== L.version);
    return head('Réseaux distants', 'Liaisons des sites vers les points de présence : évalue un trajet et l’autorisation du service.',
      navTo('capacity', 'Plans de capacité')) +
      '<div class="zt-count-grid">' +
      countCard('Liaisons en ligne', linksUp + '/' + state.links.length, 'Fibre, Internet secondaire et cellulaire') +
      countCard('Points de présence', edgesUp + '/' + state.points.length, 'Paris et Francfort') +
      countCard('Politique active', 'v' + L.version, 'L’autorisation SSE est évaluée séparément') +
      countCard('Configuration réseau', state.revision, 'Révision incrémentée par modification') + '</div>' +
      '<div class="zt-split">' +
      panel('Essai de trajet', submitForm('fabric-probe', intentFields(intent), 'Évaluer le trajet')) +
      panel('Résultat de l’essai', pathResult ? pathDetails(pathResult, 'fabric-paths', true) :
        empty('Aucun trajet évalué', 'Choisis un site et un parcours puis lance l’essai.')) + '</div>' +
      (obsolete ? note('Mesure antérieure', 'La politique ou le réseau a changé depuis cet essai. Rejoue-le pour le comparer à l’état courant.', 'warn') : '') +
      panel('Liaisons des sites', toolbar('fabric-links', 'Filtrer par site, liaison, opérateur') +
        table('fabric-links', state.links, [
          col('Liaison', row => row.id, row => code(row.id) + '<small class="zt-cell-sub">' + esc(Z.linkTypes[row.type]) + '</small>'),
          col('Site', row => row.site, row => esc(byId(Z.sites, row.site).name)),
          col('Présence', row => row.edge), col('Opérateur', row => row.carrier),
          col('État', row => Number(row.online), row => badge(row.online ? 'good' : 'bad', row.online ? 'En ligne' : 'Hors ligne')),
          col('Capacité', row => row.capacity, row => esc(mbps(row.capacity))),
          col('Arrière-plan', row => row.busy, row => esc(mbps(row.busy))),
          col('Mesure', row => row.latency, row => esc(ms(row.latency))),
          col('Actions', null, row => link('fabric-link-edit', 'Modifier', row.id))
        ], { caption: 'Liaisons SASE' })) +
      panel('Points de présence', table('fabric-edges', state.points, [
        col('Présence', row => row.id, row => esc(byId(Z.edges, row.id).name)),
        col('Région', row => byId(Z.edges, row.id).region, row => code(byId(Z.edges, row.id).region)),
        col('État', row => row.online, row => badge(row.online ? 'good' : 'bad', row.online ? 'Disponible' : 'Indisponible')),
        col('Inspection', row => row.inspected, row => yesNo(row.inspected)),
        col('Charge', row => row.load, row => esc(row.load + ' %')),
        col('Actions', null, row => link('fabric-edge-edit', 'Modifier', row.id))
      ], { caption: 'Points de présence' }));
  };
  submit['fabric-probe'] = persistInline('fabric-probe', 'Trajet consigné dans les essais réseau.', data => {
    const request = readPath(data);
    pathResult = Z.observeFabric(L, request).result;
    intent = { ...request };
  });
  actions['show-candidate'] = id => {
    const row = pathResult?.candidates.find(candidate => candidate.link === id);
    if (!row) return;
    information('Chemin ' + row.link, row.carrier + ' · ' + row.edge,
      detail([
        ['Délai', ms(row.latency)], ['Variation', ms(row.jitter)], ['Perte', dec(row.loss) + ' %'],
        ['Capacité restante', mbps(row.headroom)], ['Liaison d’arrivée', row.remote]
      ]) + (row.blocks.length ? note('Blocages', row.blocks.map(pathMessage).join(' '), 'bad') : '') +
      (row.serviceGaps.length ? note('Seuils de qualité', row.serviceGaps.map(pathMessage).join(' '), 'warn') : ''));
  };
  actions['fabric-link-edit'] = id => {
    const row = byId(Z.fabric(L).links, id);
    changeDialog('Modifier ' + id, row.carrier + ' · ' + Z.linkTypes[row.type],
      checkbox('online', 'Liaison disponible', row.online) + formGrid(
        input('capacity', 'Capacité (Mbit/s)', row.capacity, { type: 'number', min: 1, max: 10000, required: true }),
        input('busy', 'Charge de fond (Mbit/s)', row.busy, { type: 'number', min: 0, max: 10000, required: true }),
        input('latency', 'Délai observé (ms)', row.latency, { type: 'number', min: 1, max: 4000, required: true }),
        input('jitter', 'Variation (ms)', row.jitter, { type: 'number', min: 0, max: 2000, required: true }),
        input('loss', 'Perte (%)', row.loss, { required: true, help: 'Nombre entre 0 et 100, décimales acceptées.' })
      ), 'Appliquer', data => Z.linkPatch(L, id, {
        online: data.has('online'), capacity: Number(field(data, 'capacity')), busy: Number(field(data, 'busy')),
        latency: Number(field(data, 'latency')), jitter: Number(field(data, 'jitter')),
        loss: Number(field(data, 'loss').replace(',', '.'))
      }), 'L’état de la liaison a changé.');
  };
  actions['fabric-edge-edit'] = id => {
    const row = byId(Z.fabric(L).points, id);
    const edge = byId(Z.edges, id);
    changeDialog('Modifier le point de présence ' + edge.name, edge.region,
      checkbox('online', 'Point de présence disponible', row.online) +
      checkbox('inspected', 'Service d’inspection disponible', row.inspected, 'Les trajets exigeant l’inspection sont écartés si ce service est indisponible.') +
      input('load', 'Charge de traitement (%)', row.load, { type: 'number', min: 0, max: 100, required: true }),
      'Appliquer', data => Z.edgePatch(L, id, {
        online: data.has('online'), inspected: data.has('inspected'), load: Number(field(data, 'load'))
      }), 'Le point de présence a été mis à jour.');
  };

  let currentPlan = '';
  let planRuns = null;
  let planConfig = { links: [], edges: [] };
  function planFlowColumns(id) {
    return [
      col('Demande', row => row.id, row => code(row.id)),
      col('Site', row => row.site, row => esc(byId(Z.sites, row.site).name)),
      col('Service', row => row.profile, row => esc(byId(Z.serviceProfiles, row.profile).name)),
      col('Débit', row => row.bandwidth, row => esc(mbps(row.bandwidth))),
      col('Mode', row => row.mode, row => row.mode === 'strict' ? 'Strict' : 'Dégradé'),
      col('Actions', null, row => '<div class="zt-row-actions">' +
        link('fabric-flow-edit', 'Modifier', id + ':' + row.id) +
        iconButton('fabric-flow-remove', 'close', 'Retirer la demande ' + row.id, id + ':' + row.id) + '</div>')
    ];
  }
  function comparisonRows(base, degraded) {
    return table('capacity-delta', Z.compareFabricReports(base, degraded), [
      col('Demande', row => row.id, row => code(row.id)), col('Avant', row => row.before, row => badge(row.before)),
      col('Incident', row => row.after, row => badge(row.after)), col('Chemin initial', row => row.from, row => code(row.from)),
      col('Chemin d’incident', row => row.to, row => code(row.to)),
      col('Écart de latence', row => row.latencyDelta, row => esc(ms(row.latencyDelta))),
      col('Écart alloué', row => row.allocationDelta, row => esc(mbps(row.allocationDelta)))
    ], { caption: 'Conséquences par demande' });
  }
  function formatReservations(report) {
    const entries = Object.entries(report.reservations);
    return entries.length ? '<ul class="zt-clean-list">' + entries.map(([id, value]) =>
      '<li>' + code(id) + ' · ' + esc(mbps(value)) + '</li>').join('') + '</ul>' :
      empty('Aucune réservation', 'Aucun trajet réseau autorisé ne satisfait la simulation.');
  }
  V.capacity = () => {
    const state = Z.fabric(L);
    const plan = byId(state.plans, currentPlan) ?? state.plans[0];
    currentPlan = plan?.id ?? '';
    return head('Plans de capacité', 'Compare la concurrence sur les liens en régime normal et sous incident.',
      primary('fabric-plan-new', 'Nouveau plan') + navTo('fabric', 'État du réseau')) +
      panel('Scénarios enregistrés', table('capacity-plans', state.plans, [
        col('Identifiant', row => row.id, row => link('fabric-plan-select', row.id, row.id)),
        col('Description', row => row.description), col('Demandes', row => row.flows.length),
        col('Révisé le', row => row.updated, row => esc(date(row.updated))),
        col('Actions', null, row => '<div class="zt-row-actions">' +
          link('fabric-plan-edit', 'Modifier', row.id) + iconButton('fabric-plan-delete', 'close', 'Retirer ' + row.id, row.id) + '</div>')
      ], { caption: 'Scénarios de capacité' })) +
      (plan ? panel('Demandes de ' + plan.id, table('capacity-flows', plan.flows, planFlowColumns(plan.id),
        { caption: 'Demandes du scénario ' + plan.id }), primary('fabric-flow-new', 'Ajouter une demande', plan.id)) +
        '<div class="zt-split">' +
        panel('Incident à simuler', submitForm('fabric-run',
          checkboxes('links', 'Liaisons indisponibles', state.links.map(link => [link.id, link.id]), planConfig.links) +
          checkboxes('edges', 'Points indisponibles', edgeOptions, planConfig.edges), 'Comparer normal et incident')) +
        panel('Ordre de traitement', detail([
          ['Interactif', 'Vente et administration'],
          ['Standard', 'Parcours Web et supervision'],
          ['Volumineux', 'Synchronisation de fichiers'],
          ['Capacité consommée', 'Sur les liaisons retenues, dans l’ordre des files']
        ])) + '</div>' : empty('Aucun plan sélectionné', 'Crée un scénario avec sa première demande.')) +
      (planRuns ? '<div class="zt-count-grid">' +
        countCard('Plan évalué', planRuns.base.plan, 'Révision réseau ' + planRuns.base.fabricRevision) +
        countCard('Régime normal', mbps(planRuns.base.totalAllocated), mbps(planRuns.base.totalRequested) + ' demandé') +
        countCard('Incident', mbps(planRuns.degraded.totalAllocated), mbps(planRuns.degraded.totalRequested) + ' demandé',
          planRuns.degraded.totalAllocated < planRuns.base.totalAllocated ? 'warn' : 'info') + '</div>' +
        panel('Écarts sur le plan ' + planRuns.base.plan, comparisonRows(planRuns.base, planRuns.degraded)) +
        '<div class="zt-split">' + panel('Réservations normales', formatReservations(planRuns.base)) +
        panel('Réservations en incident', formatReservations(planRuns.degraded)) + '</div>' : '') +
      note('Limites de la mesure', 'Le plan réserve un débit par demande sur un modèle de files. La charge réelle dépend des flux, des protocoles et des mécanismes de l’équipement.');
  };
  function editPlan(id) {
    const row = id ? byId(Z.fabric(L).plans, id) : null;
    const body = formGrid(
      input('id', 'Identifiant', row?.id ?? '', { locked: !!row, required: true }),
      input('description', 'Description', row?.description ?? '', { required: true })
    );
    changeDialog(row ? 'Modifier le scénario' : 'Nouveau scénario', 'Le libellé et les demandes sont enregistrés dans le laboratoire.',
      body + (row ? '' : '<h3>Première demande</h3>' + intentFields(intent, 'first-')), 'Enregistrer',
      data => {
        const result = Z.fabricPlan(L, {
          id: field(data, 'id'), description: field(data, 'description'),
          flows: row ? row.flows : [{ id: 'demande-1', ...readPath(data, 'first-') }]
        });
        currentPlan = result.id;
        planRuns = null;
      }, 'Scénario enregistré.');
  }
  actions['fabric-plan-new'] = () => editPlan();
  actions['fabric-plan-edit'] = editPlan;
  actions['fabric-plan-select'] = id => { currentPlan = id; planRuns = null; paint(); };
  actions['fabric-plan-delete'] = id => changeDialog('Retirer ' + id, 'Confirme le retrait du scénario.',
    note('Relevés déjà capturés', 'Les anciens essais figurent dans les observations du laboratoire.'),
    'Retirer', () => { Z.removeFabricPlan(L, id); if (planRuns?.base.plan === id) planRuns = null; }, 'Scénario retiré.');
  function editFabricFlow(key) {
    const [planId, flowId] = key.split(':');
    const plan = byId(Z.fabric(L).plans, planId);
    const row = byId(plan.flows, flowId);
    const next = plan.flows.length + 1;
    changeDialog(row ? 'Modifier ' + row.id : 'Ajouter une demande', 'Scénario ' + plan.id,
      input('id', 'Identifiant de la demande', row?.id ?? 'demande-' + next, { locked: !!row, required: true }) +
      intentFields(row ?? intent), 'Enregistrer', data => {
        const result = { id: field(data, 'id'), ...readPath(data) };
        const items = row ? plan.flows.map(flow => flow.id === row.id ? result : flow) : [...plan.flows, result];
        Z.fabricPlan(L, { ...plan, flows: items });
        currentPlan = plan.id;
        planRuns = null;
      }, 'Demande enregistrée.');
  }
  actions['fabric-flow-new'] = editFabricFlow;
  actions['fabric-flow-edit'] = editFabricFlow;
  actions['fabric-flow-remove'] = key => {
    const [planId, flowId] = key.split(':');
    const plan = byId(Z.fabric(L).plans, planId);
    changeDialog('Retirer la demande ' + flowId, plan.description, '', 'Retirer', () => {
      Z.fabricPlan(L, { ...plan, flows: plan.flows.filter(flow => flow.id !== flowId) });
      planRuns = null;
    }, 'Demande retirée.');
  };
  submit['fabric-run'] = persistInline('fabric-run', 'Comparaison de capacité consignée.', data => {
    planConfig = { links: data.getAll('links'), edges: data.getAll('edges') };
    const base = Z.runFabricPlan(L, currentPlan);
    const degraded = Z.captureFabricPlan(L, currentPlan, planConfig).report;
    planRuns = { base, degraded };
  });

  let portfolioApp = 'billetterie';
  const checkLabels = Object.entries(Z.migrationChecks);
  V.portfolio = () => {
    const report = Z.migrationReport(L);
    const chosen = byId(report.rows, portfolioApp) ?? report.rows[0];
    const gates = chosen?.gates ?? [];
    const waves = Object.keys(Z.migrationWaves);
    const waveIndex = chosen ? waves.indexOf(chosen.wave) : -1;
    return head('Portefeuille de migration', 'Contrôle les jalons par application et rapproche-les du périmètre VPN actif.',
      navTo('migration', 'Configuration du VPN')) +
      '<div class="zt-count-grid">' +
      countCard('Ressources suivies', report.target, 'Applications actives et candidates') +
      countCard('Dossiers vérifiés', report.verified, 'Critères de retrait satisfaits dans le dossier', 'good') +
      countCard('Routes retirées et validées', report.retired, 'Jalon Retirée et état effectif', 'good') +
      countCard('Chemins VPN actuels', report.residual, 'Chemins encore joignables par le VPN', 'warn') + '</div>' +
      panel('Applications du portefeuille', toolbar('portfolio-apps', 'Filtrer par propriétaire, vague ou application') +
        table('portfolio-apps', report.rows, [
          col('Application', row => row.id, row => link('portfolio-select', row.id, row.id)),
          col('Responsable', row => row.owner), col('Vague', row => row.wave, row => esc(Z.migrationWaves[row.wave])),
          col('VPN', row => Number(row.vpn), row => badge(row.vpn ? 'warn' : 'good', row.vpn ? 'Accessible' : 'Sans route')),
          col('Dossier', row => Number(row.ready), row => badge(row.ready ? 'good' : 'warn', row.ready ? 'Vérifié' : 'À compléter')),
          col('Ticket', row => row.ticket, row => code(row.ticket || blank))
        ], { caption: 'Portefeuille de migration' })) +
      (chosen ? '<div class="zt-split">' +
        panel('Dossier ' + chosen.id, detail([
          ['Responsable', chosen.owner], ['Ticket', monospaced(chosen.ticket || blank)],
          ['Vague', Z.migrationWaves[chosen.wave]], ['Retour', chosen.fallback || 'À décrire'],
          ['Dépendances', chosen.dependencies.join(' · ') || 'À inventorier'], ['Actualisé', date(chosen.updated)]
        ]) + '<div class="zt-portfolio-actions">' +
          button('portfolio-wave', waveIndex > 0 ? Z.migrationWaves[waves[waveIndex - 1]] : 'Reculer',
            { key: chosen.id + ':' + waves[waveIndex - 1], disabled: waveIndex < 1 }) +
          button('portfolio-wave', waveIndex < waves.length - 1 ? Z.migrationWaves[waves[waveIndex + 1]] : 'Avancer',
            { key: chosen.id + ':' + waves[waveIndex + 1], disabled: waveIndex >= waves.length - 1 }) +
          '</div>', link('portfolio-edit', 'Modifier', chosen.id)) +
        panel('Critères vérifiés', diagnosticTable('portfolio-gates', gates, 'Critères de jalon'),
          link('portfolio-proof', 'Associer une preuve', chosen.id)) + '</div>' +
        panel('Justificatifs déclarés', table('portfolio-proofs',
          Object.entries(chosen.checks).map(([id, check]) => ({ id, ...check })), [
            col('Contrôle', row => row.id, row => esc(Z.migrationChecks[row.id])),
            col('Version', row => row.version, row => code('v' + row.version)),
            col('Heure', row => row.time, row => esc(date(row.time))),
            col('Référence', row => row.reference, row => row.reference ? evidenceLink({ id: row.reference }) : blank),
            col('Commentaire', row => row.comment)
          ], { caption: 'Justificatifs du dossier' })) : '') +
      panel('Franchissements de jalon', table('portfolio-history', [...(L.migration?.checkpoints ?? [])].reverse(), [
        col('Instant', row => row.time, row => esc(date(row.time))), col('Application', row => row.app, row => code(row.app)),
        col('Précédent', row => row.from, row => esc(Z.migrationWaves[row.from])),
        col('Suivant', row => row.to, row => esc(Z.migrationWaves[row.to])),
        col('Détail', null, row => link('portfolio-checkpoint', 'Afficher', row.id))
      ], { caption: 'Historique des vagues' }));
  };
  actions['portfolio-select'] = id => { portfolioApp = id; paint(); };
  actions['portfolio-edit'] = id => {
    const row = Z.migrationDetail(L, id);
    changeDialog('Modifier le dossier ' + id, 'Le dossier documente la procédure et les responsables.',
      formGrid(input('owner', 'Responsable', row.owner, { required: true }),
        input('ticket', 'Ticket', row.ticket, { placeholder: 'CHG-4107' })) +
      input('fallback', 'Procédure de retour', row.fallback, { help: 'Révision, condition de retour et validation.' }) +
      input('dependencies', 'Dépendances', row.dependencies.join(' / '),
        { help: 'Sépare les dépendances par une barre oblique entourée d’espaces.' }),
      'Enregistrer', data => Z.updateMigration(L, id, {
        owner: field(data, 'owner'), ticket: field(data, 'ticket'), fallback: field(data, 'fallback'),
        dependencies: field(data, 'dependencies').split(/\s+\/\s+/)
      }), 'Dossier de migration mis à jour.');
  };
  actions['portfolio-proof'] = id => {
    const transactions = L.log.filter(row => row.kind === 'access' && row.app === id && ['allow', 'deny'].includes(row.verdict));
    const references = [['', 'Aucune référence'], ...transactions.slice(-30).reverse().map(row => [
      String(row.id), '#' + row.id + ' · ' + row.device + ' · ' + label(row.verdict) + ' · v' + row.version
    ])];
    changeDialog('Associer une preuve à ' + id, 'Les cas positifs et négatifs nécessitent une transaction journalisée.',
      formGrid(select('check', 'Contrôle', checkLabels, 'inventory'),
        select('reference', 'Transaction des journaux de trafic', references, '')) +
      input('comment', 'Compte rendu de la vérification', '', { help: 'Décris la source ou la procédure utilisée.' }),
      'Consigner', data => Z.migrationProof(L, id, field(data, 'check'), {
        reference: field(data, 'reference'), comment: field(data, 'comment')
      }), 'Preuve enregistrée.');
  };
  actions['portfolio-wave'] = key => {
    const [id, wave] = key.split(':');
    changeDialog('Passer à « ' + Z.migrationWaves[wave] + ' »', 'Application ' + id,
      diagnosticTable('portfolio-dialog-gates', Z.migrationGates(L, id), 'Critères actuels', true),
      'Changer de jalon', () => Z.advanceMigration(L, id, wave), 'Jalon enregistré.');
  };
  actions['portfolio-checkpoint'] = key => {
    const row = (L.migration?.checkpoints ?? []).find(item => String(item.id) === key);
    if (!row) return;
    information('Jalon ' + row.app, Z.migrationWaves[row.from] + ' → ' + Z.migrationWaves[row.to],
      diagnosticTable('portfolio-checkpoint-gates', row.gates, 'Critères à la date du changement', true));
  };

  let mapQuery = { root: 'billetterie', view: 'active', depth: 3 };
  let workloadResult = null;
  let workloadDraft = [
    { from: 'billetterie', to: 'tickets-db', port: 5432, expected: 'allow' },
    { from: 'maintenance', to: 'tickets-db', port: 5432, expected: 'deny' },
    { from: 'billetterie', to: 'mon01', port: 443, expected: 'allow' }
  ];
  function pathDisplay(path) {
    return path.nodes.map((node, index) => {
      const leading = index ? '<span aria-label="Vers"> → </span>' : '';
      return leading + code(node);
    }).join('');
  }
  function dependencyReport(report) {
    const isolated = report.isolated.length ? report.isolated.join(', ') : 'Aucune parmi les charges du laboratoire';
    return '<div class="zt-count-grid">' +
      countCard('Dépendances atteignables', report.dependencies.length - 1, 'Orientées depuis ' + report.root) +
      countCard('Flux entrants directs', report.incoming.length, 'Origines autorisées vers la charge') +
      countCard('Cycles repérés', report.loops.length, 'Dans la profondeur demandée', report.loops.length ? 'warn' : 'info') +
      '</div>' + detail([['Racine', monospaced(report.root)], ['Version', 'v' + report.version + ' · ' + report.view],
        ['Charges hors des chemins énumérés', isolated]]) +
      (report.truncated ? note('Calcul limité', 'Les 500 premiers chemins ou cycles sont affichés. Réduis la profondeur pour isoler les sauts utiles.', 'warn') : '') +
      table('dependency-paths', report.paths, [
        col('Trajet', row => row.nodes.join(' '), row => pathDisplay(row)),
        col('Règles', row => row.transitions.join(), row => esc(row.transitions.join(' · '))),
        col('Ports successifs', row => row.ports.join(), row => code(row.ports.join(' → ')))
      ], { caption: 'Parcours de dépendances' }) +
      (report.loops.length ? '<ul class="zt-clean-list">' + report.loops.map(loop =>
        '<li>' + pathDisplay(loop) + '</li>').join('') + '</ul>' : '');
  }

  V.dependencies = () => {
    const report = Z.workloadMap(L, mapQuery.view, mapQuery.root, mapQuery.depth);
    const difference = Z.workloadDiff(L, 'active', 'draft').filter(row => row.state !== 'stable');
    return head('Dépendances entre charges', 'Cartographie les chemins déclarés et vérifie les cas de recette.',
      navTo('segments', 'Éditer les flux')) +
      '<div class="zt-split">' +
      panel('Périmètre du graphe', submitForm('dependency-map', formGrid(
        select('root', 'Charge de départ', opts(Z.workloads), mapQuery.root),
        select('view', 'Configuration', revisionOptions(), mapQuery.view),
        input('depth', 'Profondeur maximale', mapQuery.depth, { type: 'number', min: 1, max: 5 })
      ), 'Afficher les dépendances') + note('Lecture du parcours',
        'Chaque saut est une relation déclarée. Un chemin composé décrit des dépendances successives entre charges et ne donne aucun droit de traversée au premier sujet.')) +
      panel('Carte calculée', dependencyReport(report)) + '</div>' +
      panel('Différences de flux entre actif et brouillon', table('dependency-diff', difference, [
        col('Source', row => row.from, row => code(row.from)), col('Destination', row => row.to, row => code(row.to)),
        col('Port', row => row.port), col('Active', row => row.before, row => code(row.before)),
        col('Brouillon', row => row.after, row => code(row.after)),
        col('Écart', row => row.state, row => esc({ added: 'Ajout', removed: 'Retrait', renamed: 'Renommage' }[row.state]))
      ], { caption: 'Différences de flux' })) +
      panel('Matrice intercharges', table('dependency-matrix', workloadDraft.map((row, id) => ({ ...row, id })), [
        col('Source', row => row.from, row => code(row.from)), col('Destination', row => row.to, row => code(row.to)),
        col('Port', row => row.port), col('Attendu', row => row.expected, row => badge(row.expected)),
        col('Actions', null, row => '<div class="zt-row-actions">' +
          link('dependency-edit', 'Modifier', row.id) +
          iconButton('dependency-remove', 'close', 'Retirer le cas', row.id) + '</div>')
      ], { caption: 'Cas attendus' }) + submitForm('dependency-run',
        formGrid(select('view', 'Version à évaluer', revisionOptions(), mapQuery.view),
          input('ticket', 'Référence de recette', 'REC-VENTE', { required: true })), 'Consigner la recette'),
        primary('dependency-add', 'Ajouter un cas')) +
      (workloadResult ? panel('Résultats de ' + workloadResult.tag, table('dependency-results', workloadResult.rows, [
        col('Source', row => row.from), col('Destination', row => row.to), col('Port', row => row.port),
        col('Attendu', row => row.expected, row => badge(row.expected)), col('Observé', row => row.verdict, row => badge(row.verdict)),
        col('Règle', row => row.rule, row => code(row.rule)),
        col('Conclusion', row => Number(row.pass), row => badge(row.pass ? 'good' : 'bad', row.pass ? 'Conforme' : 'Écart'))
      ], { caption: 'Résultats de recette intercharges' }), badge('info', 'v' + workloadResult.configVersion + ' · ' + workloadResult.view)) : '');
  };
  submit['dependency-map'] = persistInline('dependency-map', '', data => {
    const config = { root: field(data, 'root'), view: field(data, 'view'), depth: Number(field(data, 'depth')) };
    Z.workloadMap(L, config.view, config.root, config.depth);
    mapQuery = config;
  });
  function dependencyEdit(key) {
    const value = key === undefined ? null : workloadDraft[Number(key)];
    const row = value ?? { from: 'maintenance', to: 'tickets-db', port: 5432, expected: 'deny' };
    changeDialog(value ? 'Modifier le cas de recette' : 'Ajouter un cas de recette', 'Définis le flux initié et son résultat.',
      formGrid(select('from', 'Charge à l’origine du flux', opts(Z.workloads), row.from),
        select('to', 'Charge destinataire', opts(Z.workloads), row.to),
        input('port', 'Port TCP', row.port, { type: 'number', min: 1, max: 65535 }),
        select('expected', 'Résultat attendu', opts(['allow', 'deny']), row.expected)),
      'Enregistrer', data => {
        const test = {
          from: field(data, 'from'), to: field(data, 'to'), port: Number(field(data, 'port')),
          expected: field(data, 'expected')
        };
        required(test.from !== test.to && test.port >= 1 && test.port <= 65535, 'Vérifie les charges et le port.');
        required(value || workloadDraft.length < 30, 'Un maximum de 30 tests est disponible.');
        if (value) workloadDraft[Number(key)] = test;
        else workloadDraft.push(test);
      }, 'Cas mis à jour.');
  }
  actions['dependency-add'] = () => dependencyEdit();
  actions['dependency-edit'] = dependencyEdit;
  actions['dependency-remove'] = key => { workloadDraft.splice(Number(key), 1); paint(); };
  submit['dependency-run'] = persistInline('dependency-run', 'Recette consignée.', data => {
    workloadResult = Z.workloadRecipe(L, field(data, 'view'), workloadDraft, field(data, 'ticket'));
  });

  const deltaNames = {
    stable: 'Stable', granted: 'Autorisation ajoutée', removed: 'Autorisation retirée',
    regression: 'Service dégradé', restored: 'Service rétabli', decision: 'Motif modifié', path: 'Chemin ou règle modifié'
  };
  let comparison = null;
  let comparisonScope = { before: 'active', after: 'draft', apps: [], devices: [], contexts: ['actual'], mfa: 'actual' };
  let auditTarget = 'draft';
  function auditNotes(report) {
    return [
      ...report.errors.map(row => ({ app: row.scope, code: 'Configuration', severity: 'bad', text: row.text })),
      ...report.warnings.map(row => ({ app: row.scope, code: 'Validation', severity: 'warn', text: row.text })),
      ...report.findings
    ];
  }
  function auditDelta(report) {
    return table('assurance-compare', report.deltas, [
      col('Application', row => row.request.app, row => code(row.request.app)),
      col('Sujet · Poste', row => row.request.user, row => esc(row.request.user) + '<small class="zt-cell-sub">' + esc(row.request.device) + '</small>'),
      col('Variation', row => row.type, row => esc(deltaNames[row.type])),
      col('Avant', row => row.before.verdict, row => badge(row.before.verdict) + '<small class="zt-cell-sub">' + esc(row.before.code) + '</small>'),
      col('Après', row => row.after.verdict, row => badge(row.after.verdict) + '<small class="zt-cell-sub">' + esc(row.after.code) + '</small>'),
      col('Action', null, row => link('assurance-detail', 'Signaux et règles', row.id))
    ], { caption: 'Variations de décision', empty: 'Les décisions sont équivalentes dans le périmètre calculé.' });
  }
  V.assurance = () => {
    const audit = Z.auditPolicy(L, auditTarget);
    const findings = auditNotes(audit);
    const reviews = [...(L.changeReviews ?? [])].reverse();
    return head('Assurance de politique', 'Compare les décisions et prépare une publication à partir de cas vérifiés.',
      navTo('matrix', 'Matrice de validation') + navTo('changes', 'Publications')) +
      '<div class="zt-split">' +
      panel('Recherche d’écarts', submitForm('assurance-scope',
        select('target', 'Configuration à relire', revisionOptions(), auditTarget), 'Analyser') +
        detail([['Modèle évalué', audit.key], ['Signaux utilisés', 'État courant'],
          ['Validation du chemin', 'Connecteurs éligibles au moment de la mesure']])) +
      panel('Portée de comparaison', submitForm('assurance-compare',
        formGrid(select('before', 'Avant', revisionOptions(), comparisonScope.before),
          select('after', 'Après', revisionOptions(), comparisonScope.after),
          select('mfa', 'Preuve MFA', [['actual', 'Observe la preuve réelle'], ['both', 'Compare sans preuve et avec preuve']], comparisonScope.mfa)) +
        checkboxes('apps', 'Applications', catalogue(), comparisonScope.apps, 'Sans sélection, utilise toutes les applications.') +
        checkboxes('devices', 'Appareils', options(L.devices), comparisonScope.devices, 'Sans sélection, utilise tous les postes.') +
        checkboxes('contexts', 'Contextes', [['actual', 'Observé'], ...opts(Z.contexts)], comparisonScope.contexts),
      'Comparer')) + '</div>' +
      panel('Constats de vigilance', toolbar('assurance-audit', 'Filtrer par code, application, règle') +
        table('assurance-audit', findings, [
          col('Gravité', row => row.severity, row => badge(row.severity, row.severity === 'bad' ? 'Critique' : 'Vigilance')),
          col('Contrôle', row => row.code, row => code(row.code)),
          col('Application', row => row.app, row => code(row.app)),
          col('Règle', row => row.rule, row => code(row.rule)),
          col('Détail', row => row.text, row => esc(row.text) +
            (row.users?.length ? '<small class="zt-cell-sub">' + esc(row.users.join(', ')) + '</small>' : ''))
        ], { caption: 'Résultats de validation et d’assurance' })) +
      (comparison ? panel('Changements de comportement · ' + comparison.before + ' → ' + comparison.after,
        '<div class="zt-count-grid">' + countCard('Combinaisons', comparison.total, 'Avec signaux à heure identique') +
        countCard('Stables', comparison.counts.stable ?? 0, 'Même règle, décision et chemin') +
        countCard('Écarts', comparison.deltas.length, 'Décision ou chemin modifié', comparison.deltas.length ? 'warn' : 'good') + '</div>' +
        toolbar('assurance-compare', 'Filtrer les variations') + auditDelta(comparison)) : '') +
      panel('Sessions actives face à la configuration examinée', table('assurance-sessions', audit.activeAccess, [
        col('Session', row => row.id, row => code(row.id)),
        col('Application', row => row.app), col('Poste', row => row.device),
        col('Verdict calculé', row => row.status, row => badge(row.status)), col('Motif', row => row.code, row => code(row.code)),
        col('Temps restant', row => row.remaining, row => esc(ageMinutes(row.remaining)))
      ], { caption: 'Effet potentiel sur les sessions' })) +
      panel('Recettes de publication', table('assurance-qualify', reviews, [
        col('Ticket', row => row.ticket, row => link('assurance-review', row.ticket, row.id)),
        col('Version de départ', row => row.version, row => code('v' + row.version)),
        col('Cas', row => row.cases.length), col('Prérequis', row => Number(row.ok),
          row => badge(row.ok ? 'good' : 'warn', row.ok ? 'Satisfaits' : 'À compléter')),
        col('Horodatage', row => row.time, row => esc(date(row.time))),
        col('Action', null, row => button('assurance-publish', 'Publier après contrôle', {
          key: row.id, disabled: !row.ok || row.version !== L.version
        }))
      ], { caption: 'Recettes associées aux brouillons' }) +
      submitForm('assurance-qualify', input('ticket', 'Ticket pour les cas courants de la matrice', '', {
        required: true, placeholder: 'CHG-4108'
      }), 'Exécuter la recette du brouillon'));
  };
  submit['assurance-scope'] = persistInline('assurance-scope', '', data => { auditTarget = field(data, 'target'); });
  submit['assurance-compare'] = persistInline('assurance-compare', 'Comparaison calculée.', data => {
    const request = {
      before: field(data, 'before'), after: field(data, 'after'), mfa: field(data, 'mfa'),
      apps: data.getAll('apps'), devices: data.getAll('devices'), contexts: data.getAll('contexts')
    };
    comparison = Z.comparePolicy(L, request.before, request.after, request);
    comparisonScope = request;
  });
  submit['assurance-qualify'] = persistInline('assurance-qualify', 'Recette évaluée. Ouvre la synthèse pour relire les écarts.', data =>
    Z.qualifyDraft(L, matrixRows, field(data, 'ticket')));
  actions['assurance-detail'] = key => {
    const item = comparison?.deltas.find(row => row.id === Number(key));
    if (!item) return;
    const show = data => detail([
      ['Autorisation', label(data.authorization)], ['Verdict', raw(badge(data.verdict))], ['Motif', monospaced(data.code)],
      ['Posture', label(data.posture)], ['Règle', monospaced(data.rule)], ['Connecteur', monospaced(data.connector)],
      ['Durée', data.ttl ? data.ttl + ' min' : blank]
    ]);
    information('Variation ' + item.request.app + ' · ' + item.request.device, deltaNames[item.type],
      detail([['Sujet', item.request.user], ['Contexte', item.request.context ?? 'Observé'],
        ['MFA', item.request.mfa === undefined ? 'Observée' : yesNo(item.request.mfa)]]) +
      '<div class="zt-compare">' + panel(comparison.before, show(item.before)) + panel(comparison.after, show(item.after)) + '</div>', true);
  };
  actions['assurance-review'] = key => {
    const row = (L.changeReviews ?? []).find(item => item.id === Number(key));
    if (!row) return;
    information('Recette ' + row.ticket, 'Version de départ v' + row.version,
      detail([['Ressources modifiées', row.touched.join(' · ') || blank],
        ['Ressources sans couple positif et négatif', row.uncovered.join(' · ') || 'Aucune'],
        ['Publication admissible', boolBadge(row.ok)]]) +
      table('assurance-cases', row.cases, [
        col('Application', item => item.app), col('Poste', item => item.device), col('Attendu', item => item.expected, item => badge(item.expected)),
        col('Observé', item => item.verdict, item => badge(item.verdict)), col('Motif', item => item.code, item => code(item.code))
      ], { caption: 'Cas de recette', static: true }), true);
  };
  actions['assurance-publish'] = key => changeDialog('Appliquer la publication qualifiée',
    'Les cas sont recalculés sur les signaux courants avant que le brouillon devienne actif.',
    input('reason', 'Motif de publication', '', { required: true }), 'Publier',
    data => Z.publishQualified(L, Number(key), field(data, 'reason')), version => 'Version ' + version + ' publiée.');

  let evidenceScope = { minutes: 60, bucket: 10, version: '', app: '' };
  function evidenceSummary(report, suffix) {
    const active = report.timeline.filter(row => row.access || row.termination);
    const total = active.reduce((sum, row) => sum + row.access, 0);
    const allowed = active.reduce((sum, row) => sum + row.allow, 0);
    return '<div class="zt-count-grid">' +
      countCard('Tentatives', total, report.coverage.subjects + ' sujets · ' + report.coverage.devices + ' postes') +
      countCard('Autorisations', allowed, total ? dec(100 * allowed / total) + ' % de ces tentatives' : 'Aucune tentative') +
      countCard('p50', ms(report.delays.p50), report.delays.count + ' délais autorisés') +
      countCard('p95', ms(report.delays.p95), 'Maximum ' + ms(report.delays.max)) +
      '</div>' + (!report.complete ? note('Historique limité', 'Le début de la fenêtre précède les premières lignes conservées.', 'warn') : '') +
      table('evidence-timeline-' + suffix, active, [
        col('Début', row => row.from, row => esc(date(row.from))),
        col('Fin', row => row.to, row => esc(date(row.to))),
        col('Autorisations', row => row.allow), col('Refus', row => row.deny),
        col('Défis MFA', row => row.challenge), col('Indisponibilités', row => row.unavailable),
        col('Fins de session', row => row.termination)
      ], { caption: 'Distribution temporelle des événements', static: suffix === 'saved', empty: 'Aucun intervalle ne comporte de transaction.' });
  }
  function evidenceTables(report, suffix) {
    return '<div class="zt-split">' +
      panel('Motifs associés', table('evidence-reasons-' + suffix, report.codes, [
        col('Code', row => row.code, row => code(row.code)),
        col('Verdict', row => row.verdict, row => badge(row.verdict)),
        col('Occurrences', row => row.count),
        col('Ressources', row => row.apps.join(), row => esc(row.apps.join(' · ')))
      ], { caption: 'Motifs dans le périmètre', static: suffix === 'saved' })) +
      panel('Révocations', table('evidence-revocations-' + suffix, report.revocations, [
        col('Session', row => row.id, row => link('evidence-session', row.id, row.id)),
        col('Application', row => row.app), col('Motif', row => row.code, row => code(row.code)),
        col('Événement proche', row => row.trigger),
        col('Écart observé', row => row.elapsed, row => esc(row.elapsed === null ? blank : ageMinutes(row.elapsed)))
      ], { caption: 'Révocations liées à un événement', static: suffix === 'saved' })) + '</div>' +
      panel('Parcours observés', (suffix === 'saved' ? '' : toolbar('evidence-actors-' + suffix, 'Filtrer par sujet, poste ou application')) +
        table('evidence-actors-' + suffix, report.actors, [
          col('Sujet', row => row.user), col('Appareil', row => row.device, row => code(row.device)),
          col('Application', row => row.app, row => code(row.app)), col('Tentatives', row => row.count),
          col('Autorisations', row => row.allowed), col('Dernière', row => row.last, row => esc(date(row.last))),
          col('Motifs', row => row.reasons.join(), row => esc(row.reasons.join(' · ')))
        ], { caption: 'Regroupement par sujet, appareil, application', static: suffix === 'saved' }));
  }
  V.evidence = () => {
    const report = Z.evidenceOverview(L, evidenceScope);
    return head('Dossier de preuves', 'Mesure l’accès dans une fenêtre définie et conserve un relevé de changement.',
      navTo('logs', 'Journal détaillé') + navTo('sessions', 'Sessions')) +
      panel('Fenêtre et version', submitForm('evidence-run', formGrid(
        input('minutes', 'Fenêtre (minutes)', evidenceScope.minutes, { type: 'number', min: 1, max: 1440 }),
        input('bucket', 'Intervalle (minutes)', evidenceScope.bucket, { type: 'number', min: 1, max: 1440 }),
        select('version', 'Version de transaction', [['', 'Toutes'], ...L.history.map(row =>
          [String(row.version), 'v' + row.version])], evidenceScope.version),
        select('app', 'Application', [['', 'Toutes'], ...catalogue()], evidenceScope.app),
        input('ticket', 'Référence de capture', '', { help: 'Laisse vide pour une lecture sans capture.' })
      ), 'Actualiser le relevé')) +
      panel('Synthèse de ' + date(report.start) + ' à ' + date(report.end), evidenceSummary(report, 'current')) +
      evidenceTables(report, 'current') +
      panel('Relevés conservés', table('evidence-saved', [...(L.evidence ?? [])].reverse(), [
        col('Référence', row => row.ticket, row => link('evidence-open', row.ticket, row.id)),
        col('Heure', row => row.time, row => esc(date(row.time))),
        col('Version à la capture', row => row.evidence.version, row => code('v' + row.evidence.version)),
        col('Tentatives', row => row.evidence.coverage.attempts),
        col('Périmètre', row => row.evidence.scope.app, row => esc(row.evidence.scope.app ?? 'Toutes les applications')),
        col('Fenêtre', row => row.evidence.scope.minutes, row => esc(fmtCount(row.evidence.scope.minutes) + ' minutes'))
      ], { caption: 'Relevés capturés' })) +
      note('Interprétation des rapprochements', 'Le dernier changement corrélé à une fermeture donne une piste de diagnostic. Sa proximité dans le journal ne démontre pas à elle seule une causalité.');
  };
  submit['evidence-run'] = persistInline('evidence-run', 'Vue de mesure actualisée.', data => {
    const query = { minutes: Number(field(data, 'minutes')), bucket: Number(field(data, 'bucket')),
      version: field(data, 'version'), app: field(data, 'app') };
    const reference = field(data, 'ticket');
    if (reference) Z.captureEvidence(L, query, reference);
    else Z.evidenceOverview(L, query);
    evidenceScope = query;
  });
  actions['evidence-open'] = key => {
    const row = (L.evidence ?? []).find(item => item.id === Number(key));
    if (!row) return;
    const report = row.evidence;
    information('Relevé ' + row.ticket, date(row.time) + ' · fenêtre de ' + report.scope.minutes + ' minutes',
      evidenceSummary(report, 'saved') + evidenceTables(report, 'saved'), true);
  };
  actions['evidence-session'] = key => {
    const report = Z.sessionEvidence(L, key);
    information('Chronologie ' + key, report.item.user + ' · ' + report.item.app,
      detail([
        ['Poste', report.item.device], ['Chemin initial', report.item.connector],
        ['Création', date(report.item.created)], ['Durée écoulée', ageMinutes(report.duration)],
        ['Durée initiale', ageMinutes(report.expected)],
        ['Fin de session', report.termination ? raw(code(report.termination.code)) : label(report.item.state)],
        ['Politique initiale', report.provenance ? 'v' + report.provenance.version + ' · ' + report.provenance.note : blank],
        ['Règle initiale', monospaced(report.opening?.rule)],
        ['Posture courante', label(report.signals.posture.state)],
        ['MFA courante', yesNo(report.signals.mfa)], ['Verdict si nouveau test', raw(badge(report.current.verdict))]
      ]) + panel('Changements associés', table('evidence-session-changes', report.changes, [
        col('Heure', row => row.time, row => esc(date(row.time))), col('Type', row => row.kind),
        col('Objet', row => row.device ?? row.connector ?? row.user ?? row.service ?? row.version),
        col('Champs', row => row.fields.join(', '))
      ], { caption: 'Contrôles associés à la session', static: true })), true);
  };

  function change(event) {
    const kind = event.target.dataset.ztChoice;
    if (!kind) return;
    const value = event.target.value;
    if (kind === 'log-kind') { filters.logKind = value; pages.logs = 0; }
    if (kind === 'log-verdict') { filters.logVerdict = value; pages.logs = 0; }
    if (kind === 'range') range = Number(value);
    if (kind === 'matrix') matrixDraft = value === 'draft';
    paint(false);
    const selector = '[data-zt-choice="' + kind + '"]' + (kind === 'matrix' ? ':checked' : '');
    main.querySelector(selector)?.focus();
  }
  el.addEventListener('click', click);
  el.addEventListener('keydown', keyboard);
  el.addEventListener('input', filterInput);
  el.addEventListener('change', change);
  el.addEventListener('submit', formSubmit);
  L.ui.route = route;
  paint();
  ctx.setUrl?.(PORTAL + routeInfo(route).blade);
  const poll = setInterval(() => {
    if (L.rev === lastRev) return;
    if (dialog || main.contains(el.ownerDocument.activeElement) &&
        el.ownerDocument.activeElement.matches('input, select, textarea')) return;
    lastRev = L.rev;
    const active = el.ownerDocument.activeElement;
    const action = active?.dataset?.ztAction;
    const key = active?.dataset?.ztKey;
    paint();
    if (action) [...el.querySelectorAll('[data-zt-action]')].find(item => item.dataset.ztAction === action &&
      item.dataset.ztKey === key)?.focus({ preventScroll: true });
  }, 350);
  return {
    go: value => navigate(value, false),
    destroy() {
      alive = false;
      clearInterval(poll);
      clearTimeout(toastId);
      el.removeEventListener('click', click);
      el.removeEventListener('keydown', keyboard);
      el.removeEventListener('input', filterInput);
      el.removeEventListener('change', change);
      el.removeEventListener('submit', formSubmit);
    }
  };
}

Z.mount = mount;
})(typeof window !== 'undefined' ? window : globalThis);

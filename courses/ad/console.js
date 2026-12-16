(function (G) {
  'use strict';
  const A = G.AurAD;
  // Icônes 16 px dessinées pour la console (aucune image ni marque reprise).
  const glyphs = {
    folder: '<path d="M1.5 4h5l1.5 1.5h6.5v8h-13z" fill="#e8b84a"/><path d="M1.5 6h13v7.5h-13z" fill="#f5cf6b"/>',
    mmc: '<rect x="1.5" y="2.5" width="13" height="11" rx="1" fill="#fff" stroke="#5b7fa8"/><path d="M1.5 5h13" stroke="#5b7fa8"/><path d="M4 8h3M4 10.5h5" stroke="#3a6ea5"/>',
    plan: '<rect x="2.5" y="1.5" width="11" height="13" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M5 5.5l1 1 2-2M5 9.5l1 1 2-2" stroke="#2e8540" fill="none"/><path d="M9.5 6h2.5M9.5 10h2.5" stroke="#6b7a8c"/>',
    aduc: '<rect x="1.5" y="9" width="5" height="5" fill="#4a7fc1"/><rect x="9.5" y="9" width="5" height="5" fill="#4a7fc1"/><rect x="5.5" y="1.5" width="5" height="5" fill="#2f5f9e"/><path d="M8 6.5v1.5M4 9V8h8v1" stroke="#2f5f9e" fill="none"/>',
    domain: '<rect x="1.5" y="9" width="5" height="5" fill="#6d9bd1"/><rect x="9.5" y="9" width="5" height="5" fill="#6d9bd1"/><rect x="5.5" y="1.5" width="5" height="5" fill="#3a6ea5"/><path d="M8 6.5v1.5M4 9V8h8v1" stroke="#3a6ea5" fill="none"/>',
    ou: '<path d="M1.5 4h5l1.5 1.5h6.5v8h-13z" fill="#e8b84a"/><path d="M1.5 6h13v7.5h-13z" fill="#f5cf6b"/><rect x="5" y="7.5" width="6" height="4.5" fill="#fff" stroke="#8a6d1f" stroke-width=".8"/><path d="M6.5 9.2h3M6.5 10.6h2" stroke="#8a6d1f" stroke-width=".8"/>',
    user: '<circle cx="8" cy="5" r="3" fill="#f2c9a0" stroke="#9a6b3f" stroke-width=".8"/><path d="M2.5 14.5c.5-3.5 2.6-5 5.5-5s5 1.5 5.5 5z" fill="#3a6ea5"/>',
    userx: '<circle cx="7" cy="5" r="3" fill="#f2c9a0" stroke="#9a6b3f" stroke-width=".8"/><path d="M1.5 14.5c.5-3.5 2.6-5 5.5-5s5 1.5 5.5 5z" fill="#7b8fa6"/><circle cx="12" cy="11.5" r="3.3" fill="#fff" stroke="#555"/><path d="M12 9.6v3.4M10.6 11.8l1.4 1.4 1.4-1.4" stroke="#333" fill="none" stroke-width="1.1"/>',
    group: '<circle cx="5.5" cy="5.5" r="2.4" fill="#f2c9a0" stroke="#9a6b3f" stroke-width=".7"/><circle cx="10.5" cy="5" r="2.4" fill="#f2c9a0" stroke="#9a6b3f" stroke-width=".7"/><path d="M1 14c.4-2.8 2-4 4.5-4s4 1.2 4.5 4z" fill="#2e8540"/><path d="M6.5 13.5c.4-2.8 1.6-4 4-4s3.6 1.2 4 4z" fill="#3a6ea5"/>',
    computer: '<rect x="1.5" y="2" width="13" height="9" rx="1" fill="#dbe8f6" stroke="#4a6585"/><rect x="3" y="3.5" width="10" height="6" fill="#5b8fd1"/><path d="M5.5 14h5M8 11v3" stroke="#4a6585"/>',
    server: '<rect x="3.5" y="1.5" width="9" height="13" rx="1" fill="#dde3ea" stroke="#4a5a6c"/><path d="M5 4.5h6M5 7h6" stroke="#4a5a6c"/><circle cx="10.5" cy="11.5" r="1" fill="#2e8540"/>',
    gpmc: '<rect x="2.5" y="1.5" width="10" height="13" fill="#fff" stroke="#5a6d82"/><path d="M4.5 4.5h6M4.5 6.5h6M4.5 8.5h4" stroke="#5a6d82"/><circle cx="11.5" cy="11.5" r="3" fill="#2e8540"/><path d="M11.5 9.8v3.4M9.8 11.5h3.4" stroke="#fff"/>',
    gpo: '<rect x="2.5" y="1.5" width="10" height="13" fill="#fff" stroke="#5a6d82"/><path d="M4.5 4.5h6M4.5 6.5h6M4.5 8.5h6M4.5 10.5h4" stroke="#7f8fa3"/><rect x="2.5" y="1.5" width="10" height="2" fill="#4c8b3f"/>',
    link: '<rect x="2.5" y="1.5" width="10" height="13" fill="#fff" stroke="#5a6d82"/><path d="M4.5 4.5h6M4.5 6.5h6" stroke="#7f8fa3"/><rect x="1" y="9" width="6" height="6" fill="#fff" stroke="#333" stroke-width=".8"/><path d="M2.5 13.5l3-3M3.5 10.5h2v2" stroke="#1d5fb0" fill="none"/>',
    linkoff: '<rect x="2.5" y="1.5" width="10" height="13" fill="#eee" stroke="#8a96a3"/><rect x="1" y="9" width="6" height="6" fill="#fff" stroke="#777" stroke-width=".8"/><path d="M2.5 13.5l3-3M3.5 10.5h2v2" stroke="#999" fill="none"/>',
    forest: '<path d="M8 1.5l4.5 7h-3l3 5h-9l3-5h-3z" fill="#3f8a46"/><path d="M8 13.5v2" stroke="#7a5a32"/>',
    rsop: '<rect x="2.5" y="1.5" width="10" height="13" fill="#fff" stroke="#5a6d82"/><path d="M4.5 5h6M4.5 7.5h6M4.5 10h6" stroke="#7f8fa3"/><circle cx="11.5" cy="11.5" r="3" fill="#1d5fb0"/><path d="M10.3 11.5l.9.9 1.6-1.8" stroke="#fff" fill="none"/>',
    acl: '<path d="M8 1.5l5.5 2v4.5c0 3.2-2.4 5.6-5.5 6.5-3.1-.9-5.5-3.3-5.5-6.5V3.5z" fill="#3a6ea5"/><path d="M5.5 8l1.8 1.8L11 6" stroke="#fff" fill="none" stroke-width="1.3"/>',
    laps: '<circle cx="5" cy="8" r="3.3" fill="none" stroke="#b8860b" stroke-width="1.8"/><path d="M8 8h6.5M12.5 8v2.5M10.5 8v2" stroke="#b8860b" stroke-width="1.8"/>',
    ca: '<rect x="1.5" y="2.5" width="13" height="9" fill="#fff" stroke="#6b7a8c"/><path d="M3.5 5h9M3.5 7h6" stroke="#9aa7b5"/><circle cx="11" cy="10.5" r="2.5" fill="#c0392b"/><path d="M10 12.5l-1 3 2-1 2 1-1-3" fill="#c0392b"/>',
    dns: '<circle cx="8" cy="8" r="6.3" fill="#d9ecff" stroke="#2f6db0"/><path d="M1.7 8h12.6M8 1.7c-2.4 3.5-2.4 9.1 0 12.6M8 1.7c2.4 3.5 2.4 9.1 0 12.6" stroke="#2f6db0" fill="none"/>',
    zone: '<rect x="2" y="2.5" width="12" height="11" fill="#fff" stroke="#2f6db0"/><path d="M2 5.5h12" stroke="#2f6db0"/><path d="M4 8h8M4 10.5h5" stroke="#8aa9cc"/>',
    log: '<rect x="2.5" y="1.5" width="11" height="13" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M4.5 4.5h7M4.5 7h7M4.5 9.5h7M4.5 12h4" stroke="#6b7a8c"/><circle cx="12.5" cy="3" r="2.3" fill="#d4a017"/>',
    logfile: '<rect x="2.5" y="1.5" width="11" height="13" rx="1" fill="#fff" stroke="#6b7a8c"/><path d="M4.5 4.5h7M4.5 7h7M4.5 9.5h7M4.5 12h4" stroke="#6b7a8c"/>',
    filter: '<path d="M1.5 2.5h13l-5 6v5l-3 1.5v-6.5z" fill="#6d9bd1" stroke="#2f5f9e" stroke-width=".8"/>',
    sub: '<rect x="1.5" y="3.5" width="9" height="9" fill="#fff" stroke="#6b7a8c"/><path d="M10.5 8h4M12.5 6l2 2-2 2" stroke="#2e8540" fill="none" stroke-width="1.2"/>',
    cloud: '<path d="M4.5 12.5a3 3 0 0 1-.3-6 4 4 0 0 1 7.6-1 2.9 2.9 0 0 1 .7 7z" fill="#cfe4ff" stroke="#2f6db0"/>',
    graph: '<path d="M4 4l8 4-8 4" stroke="#6b7a8c" fill="none"/><circle cx="4" cy="4" r="2.2" fill="#3a6ea5"/><circle cx="12" cy="8" r="2.2" fill="#c0392b"/><circle cx="4" cy="12" r="2.2" fill="#2e8540"/>',
    app: '<rect x="1.5" y="2.5" width="13" height="11" rx="1" fill="#fff" stroke="#5a6d82"/><path d="M1.5 5h13" stroke="#5a6d82"/><rect x="3.5" y="7" width="4" height="4.5" fill="#6d9bd1"/><path d="M9 7.5h3.5M9 9.5h3.5" stroke="#8a96a3"/>',
    book: '<path d="M2.5 2.5h5c.8 0 .5.5.5 1v11c0-.6-.3-1-1-1h-4.5z" fill="#6d9bd1" stroke="#2f5f9e" stroke-width=".8"/><path d="M13.5 2.5h-5c-.8 0-.5.5-.5 1v11c0-.6.3-1 1-1h4.5z" fill="#9dbde4" stroke="#2f5f9e" stroke-width=".8"/>',
    report: '<rect x="2.5" y="1.5" width="11" height="13" fill="#fff" stroke="#6b7a8c"/><path d="M5 12V9M8 12V6M11 12V8" stroke="#2f6db0" stroke-width="1.6"/>',
    search: '<circle cx="6.5" cy="6.5" r="4" fill="#e8f2ff" stroke="#2f5f9e" stroke-width="1.3"/><path d="M9.5 9.5l4.5 4.5" stroke="#2f5f9e" stroke-width="1.8"/>',
    't-back': '<circle cx="8" cy="8" r="6.5" fill="#2f74c0"/><path d="M9.5 4.5L6 8l3.5 3.5" stroke="#fff" stroke-width="1.6" fill="none"/>',
    't-fwd': '<circle cx="8" cy="8" r="6.5" fill="#2f74c0"/><path d="M6.5 4.5L10 8l-3.5 3.5" stroke="#fff" stroke-width="1.6" fill="none"/>',
    't-up': '<path d="M1.5 5h5l1.5 1.5h6.5v7.5h-13z" fill="#f5cf6b" stroke="#c99a2e" stroke-width=".7"/><path d="M8 13V8M5.8 10L8 7.8 10.2 10" stroke="#2f5f9e" stroke-width="1.4" fill="none"/>',
    't-pane': '<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#5a6d82"/><rect x="1.5" y="2.5" width="4.5" height="11" fill="#cfe0f3" stroke="#5a6d82"/>',
    't-actions': '<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#5a6d82"/><rect x="10" y="2.5" width="4.5" height="11" fill="#cfe0f3" stroke="#5a6d82"/>',
    't-refresh': '<path d="M12.5 8A4.5 4.5 0 1 1 11 4.6" stroke="#2e8540" stroke-width="1.6" fill="none"/><path d="M11.8 2v3.4H8.4" stroke="#2e8540" stroke-width="1.6" fill="none"/>',
    't-export': '<rect x="2.5" y="1.5" width="9" height="11" fill="#fff" stroke="#5a6d82"/><path d="M4.5 4.5h5M4.5 6.5h5" stroke="#8a96a3"/><path d="M10 9.5h5M13 7.5l2 2-2 2" stroke="#2e8540" fill="none" stroke-width="1.3"/>',
    't-props': '<rect x="2.5" y="1.5" width="11" height="13" fill="#fff" stroke="#5a6d82"/><path d="M4.5 4.5h7M4.5 7h7M4.5 9.5h5" stroke="#8a96a3"/><path d="M9 13l4.5-4.5 1.2 1.2L10.2 14.2H9z" fill="#d4a017"/>',
    't-help': '<circle cx="8" cy="8" r="6.5" fill="#2f74c0"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.6.3-.8.6-.8 1.3v.5" stroke="#fff" stroke-width="1.4" fill="none"/><circle cx="8" cy="11.6" r=".9" fill="#fff"/>',
  };
  const icon = (name) =>
    `<svg class="ad-ic" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${glyphs[name] || glyphs.folder}</svg>`;
  const esc = (x) =>
    String(x ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const button = (act, val, text, cls = '') =>
    `<button type="button" class="ad-${cls || 'btn'}" data-do="${act}" data-val="${esc(val)}">${esc(text)}</button>`;
  const status = (ok, text) =>
    `<span class="ad-tag ad-${ok ? 'ok' : 'warn'}">${esc(text)}</span>`;
  const heading = (title, body) => `<h3>${esc(title)}</h3><p>${esc(body)}</p>`;
  const intro = [
    'Sélectionne un lot pour contrôler ses décisions. Toutes les vues partagent la session PowerShell de la mission.',
    'Consulte les appartenances directes et effectives. Les opérations de recette portent sur les identités de service et les comptes nominatifs du siège.',
    'Les profils internes résument les paramètres et leurs liens. Compare le périmètre prévu et les prérequis avant de modifier la stratégie.',
    'Chaque entrée vise une ressource précise. Vérifie aussi les groupes imbriqués dans Utilisateurs et ordinateurs.',
    'Modèle NPS publié par SRV-CA01. Une modification concerne les prochaines émissions. Elle laisse les certificats existants intacts.',
    'Le collecteur reçoit les journaux des contrôleurs. La vue Journal conserve séparément la trace pédagogique de tes changements.',
    'La prévisualisation représente la revue interne avant bascule. Aucun export réel n’est envoyé vers un locataire.',
    'Vérifie les consommateurs de l’annuaire et leurs besoins de continuité avec les responsables métiers.',
    'Chemins potentiels dans le périmètre documenté. Les relations de session reflètent un instant. Un chemin ne prouve aucune activité malveillante.',
    'Échantillon fictif du 7 au 13 décembre 2026, heure de Paris. 4769 indique une demande de ticket de service et 4776 une validation NTLM ici. Le tiret indique une destination absente. Les données RH sont jointes par identifiant.',
    'Trace de la simulation depuis le début de la mission. Les numéros Windows désignent les changements de comptes ou de groupes. Aurora désigne les opérations internes.',
    'Registre fictif des collaborateurs du périmètre RH. Le champ Team correspond à l’équipe de planning. Les intervenants techniques sont gérés séparément.',
    'Vérifie la sauvegarde du compte local sur le poste pilote, ses lecteurs autorisés et la date de rotation. Les valeurs des secrets sont exclues de ce laboratoire.',
    'Zone intégrée à AD DS. Les enregistrements des contrôleurs et des services de production sont protégés. Utilise des noms de recette pour les essais.',
    'Conserve un état de référence, compare les changements et consulte les fichiers produits depuis les deux interfaces.',
  ];
  const yes = (x) => (x ? 'Oui' : 'Non');
  const display = (x) =>
    typeof x === 'boolean' ? yes(x) : Array.isArray(x) ? x.join(', ') : String(x ?? '');
  const path = (...a) => a.map((x) => encodeURIComponent(x)).join('/');
  const nav = (label, ...parts) => button('nav', path(...parts), label, 'link');
  const edit = (key, label, cls) => button('edit', key, label || A.byKey[key].label, cls);
  const options = (items, selected) =>
    items
      .map((x) => {
        const [value, label] = Array.isArray(x) ? x : [x, x];
        return `<option value="${esc(value)}"${String(selected) === String(value) ? ' selected' : ''}>${esc(label)}</option>`;
      })
      .join('');
  const select = (name, label, items, current, attrs = '') =>
    `<label>${esc(label)}<select name="${esc(name)}" ${attrs}>${options(items, current)}</select></label>`;
  const input = (name, label, value = '', type = 'text', attrs = '') =>
    `<label>${esc(label)}<input type="${type}" name="${esc(name)}" value="${esc(value)}" ${attrs}></label>`;
  const check = (name, label, checked = false, value = '1') =>
    `<label class="ad-check"><input type="checkbox" name="${esc(name)}" value="${esc(value)}" ${checked ? 'checked' : ''}>${esc(label)}</label>`;
  const number = (name, label, value, min, max) =>
    input(name, label, value, 'number', `required min="${min}" max="${max}"`);
  const actions = (...a) => `<div class="ad-actions">${a.join('')}</div>`;
  const panel = (title, body, toolbar = '') =>
    `<section class="ad-panel"><div class="ad-bar"><h4>${esc(title)}</h4>${toolbar}</div>${body}</section>`;
  const note = (text, kind = 'info') =>
    `<div class="ad-note ad-${kind}">${esc(text)}</div>`;
  const hint = (text) => `<p class="ad-muted">${esc(text)}</p>`;
  const empty = (text) => `<div class="ad-empty">${esc(text)}</div>`;
  const metrics = (items) =>
    `<div class="ad-metrics">${Object.entries(items)
      .map(([name, value]) => `<div><strong>${esc(value)}</strong>${esc(name)}</div>`)
      .join('')}</div>`;
  const grid = (...items) => `<div class="ad-grid">${items.join('')}</div>`;
  const facts = (rows) =>
    `<dl class="ad-facts">${Object.entries(rows)
      .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(display(v) || '—')}</dd></div>`)
      .join('')}</dl>`;
  const disclosure = (title, html, open = false) =>
    `<details ${open ? 'open' : ''}><summary>${esc(title)}</summary>${html}</details>`;
  const code = (value) => `<code>${esc(value)}</code>`;
  const tabs = (base, items, active) =>
    `<div class="ad-tabs" role="group" aria-label="Onglets">${Object.entries(items)
      .map(([id, text]) =>
        button('nav', path(...base, id), text, id === active ? 'active' : 'tab'),
      )
      .join('')}</div>`;
  const noTabs = () => '';
  const titleFor = (items, key) => items.find((x) => x[0] === key)?.[1] || key;
  const genericCell = (value) => esc(display(value) || '—');
  function table(rows, columns, caption = 'Résultats', rowAttr) {
    if (!rows.length) return empty('Aucun enregistrement dans cette sélection.');
    const cols = (columns || Object.keys(rows[0])).map((x) =>
      typeof x === 'string' ? [x, x] : x,
    );
    return `<div class="ad-scroll" tabindex="0" aria-label="${esc(caption)}"><table>
 <thead><tr>${cols.map(([, title]) => `<th scope="col">${esc(title)}</th>`).join('')}</tr></thead>
 <tbody>${rows.map((row, i) => `<tr${rowAttr ? rowAttr(row) : ''}>${cols.map(([k, , render]) => `<td>${render ? render(row, i) : genericCell(row[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  const verdict = (ok, positive = 'Conforme', negative = 'À revoir') =>
    status(ok, ok ? positive : negative);
  const fileButton = (file) => nav(file.split('\\').at(-1), 14, 'files', file);
  const showObject = (name, tab = 'general') => nav(name, 1, 'object', name, tab);
  const showGpo = (name, tab = 'scope') => nav(name, 2, 'policy', name, tab);
  const showOu = (name) => nav(name, 1, 'unit', name);
  const groupChoices = (L) => Object.keys(L.groups).sort();
  const unitChoices = (L) => [A.root, ...L.units.map((x) => x.Name).sort()];
  const machineChoices = (L) => A.computers(L).map((x) => x.Name);
  const allOption = (label, items) => [['', label], ...items];
  const ruleLabels = {
    direction: 'Reprise',
    support: 'Assistance',
    delegation: 'Délégation',
    rotation: 'Rotation LAPS',
    caisse: 'Encaissement',
    admin: 'Administration',
    archive: 'Archivage',
    issuance: 'Émission NPS',
    bridge: 'Pont hybride',
    paths: 'Chemins vers T0',
  };
  const classNames = { user: 'Utilisateur', computer: 'Ordinateur', group: 'Groupe' };
  A.mount = function (el, ctx) {
    const L = ctx.L;
    const root = document.createElement('section');
    root.className = 'ad-root';
    el.appendChild(root);
    const get = (s) => root.querySelector(s);
    let last = L.rev,
      route = L.ui.route || '0',
      parts = [],
      view = 0,
      local = {},
      registry = new Map(),
      commands = new Map(),
      counter = 0;
    function decode() {
      try {
        parts = String(route).split('/').map(decodeURIComponent);
      } catch {
        parts = ['0'];
      }
      view = Number(parts[0]);
      if (!Number.isInteger(view) || !A.views[view]) {
        view = 0;
        parts = ['0'];
      }
    }
    function bind(label, callback, cls = 'btn') {
      const id = String(++counter);
      commands.set(id, callback);
      return button('run', id, label, cls);
    }
    function go(next, fromHistory) {
      get('dialog')?.close();
      route = String(next || '0');
      local = {};
      decode();
      if (view === 0 && !/^0(?:\/[1-8])?$/.test(route)) route = '0';
      closed.clear();
      if (!fromHistory) {
        history.list = history.list.slice(0, history.at + 1);
        if (history.list.at(-1) !== route) history.list.push(route);
        history.list = history.list.slice(-40);
        history.at = history.list.length - 1;
      }
      L.ui.route = route;
      ctx.setUrl(A.base + route);
      paint();
      ctx.changed();
      root.scrollTop = 0;
      get('main h3')?.focus({ preventScroll: true });
    }
    function feedback(message, error = false) {
      const box = get('.ad-live');
      if (!box) return;
      box.textContent = message;
      box.classList.toggle('ad-warn', error);
    }
    function commit(fn, message = 'Modification enregistrée.', next) {
      const result = fn();
      const target = typeof next === 'function' ? next(result) : next;
      if (target) go(target);
      else {
        paint();
        ctx.changed();
      }
      feedback(typeof message === 'function' ? message(result) : message);
      return result;
    }
    function modal(title, body, apply, label = 'Appliquer', setup) {
      const origin = document.activeElement,
        opened = L.rev;
      const d = document.createElement('dialog');
      d.className = 'ad-dialog';
      d.setAttribute('role', 'dialog');
      d.setAttribute('aria-modal', 'true');
      d.setAttribute('aria-label', title);
      d.innerHTML = `<form><div class="ad-bar"><h4>${esc(title)}</h4>${button('close', '', 'Fermer', 'link')}</div>${body}<p role="alert" aria-live="polite"></p>
 <footer>${button('close', '', 'Annuler')}<button type="submit" class="ad-primary">${esc(label)}</button></footer></form>`;
      root.appendChild(d);
      const form = d.querySelector('form');
      const read = () => Object.fromEntries(new FormData(form));
      const error = (e) => {
        d.querySelector('[role=alert]').textContent = e.message || String(e);
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        try {
          if (opened !== L.rev)
            throw Error(
              'La session a changé depuis l’ouverture. Ferme cette fenêtre et vérifie les valeurs actuelles.',
            );
          const result = apply(read(), form);
          d.close();
          if (result?.route) go(result.route);
          else {
            paint();
            ctx.changed();
          }
          feedback(result?.message || 'Modification enregistrée dans le journal.');
        } catch (err) {
          error(err);
        }
      };
      d.addEventListener('close', () => {
        d.remove();
        const match = [...root.querySelectorAll('button')].find(
          (x) =>
            x.dataset.do === origin?.dataset?.do && x.textContent === origin?.textContent,
        );
        (origin?.isConnected ? origin : match || get('main h3'))?.focus({
          preventScroll: true,
        });
      });
      d.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          d.close();
        }
      });
      setup?.(form, read, error);
      d.showModal();
    }
    const confirm = (title, text, fn, label = 'Confirmer') =>
      modal(
        title,
        note(text, 'attention'),
        () => {
          fn();
        },
        label,
      );
    function report(name, rows) {
      return bind('Exporter en CSV', () =>
        commit(
          () => A.saveReport(L, name, rows),
          (file) => 'Rapport enregistré dans ' + file,
        ),
      );
    }
    function browser(id, rows, columns, config = {}) {
      const state = (local[id] ??= { text: '', order: '', reverse: false, page: 0 });
      const columnsList = columns.map((x) => (typeof x === 'string' ? [x, x] : x));
      const sortable = columnsList.filter(([key]) => key);
      const draw = () => {
        const terms = state.text.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const filtered = terms.length
          ? rows.filter((x) => {
              const text = Object.values(x).join(' ').toLowerCase();
              return terms.every((v) => text.includes(v));
            })
          : rows.slice();
        if (state.order)
          filtered.sort(
            (a, b) =>
              display(a[state.order]).localeCompare(display(b[state.order]), 'fr', {
                numeric: true,
              }) * (state.reverse ? -1 : 1),
          );
        const size = config.size || 50,
          pages = Math.max(1, Math.ceil(filtered.length / size));
        state.page = Math.max(0, Math.min(pages - 1, state.page));
        const visible = filtered.slice(state.page * size, (state.page + 1) * size);
        const step = (value, label, disabled) =>
          `<button type="button" data-do="page" data-val="${value}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
        return (
          (pages > 1 || filtered.length !== rows.length
            ? `<div class="ad-count" aria-live="polite">${filtered.length} sur ${rows.length}${pages > 1 ? ' · page ' + (state.page + 1) + ' / ' + pages : ''}</div>`
            : '') +
          table(visible, columnsList, config.title, config.row).replace(
            /<th scope="col">([^<]*)<\/th>/g,
            (m, label) => {
              const col = columnsList.find(([k, t]) => t === label.replace(/&#39;/g, "'").replace(/&amp;/g, '&') && k);
              if (!col) return m;
              const mark = state.order === col[0] ? (state.reverse ? ' ▾' : ' ▴') : '';
              return `<th scope="col" aria-sort="${mark ? (state.reverse ? 'descending' : 'ascending') : 'none'}"><button type="button" data-do="sortcol" data-val="${esc(col[0])}">${label}${mark}</button></th>`;
            },
          ) +
          (pages > 1
            ? `<div class="ad-pager">${step(0, 'Début', !state.page)}${step(state.page - 1, 'Précédent', !state.page)}${step(state.page + 1, 'Suivant', state.page === pages - 1)}${step(pages - 1, 'Fin', state.page === pages - 1)}</div>`
            : '')
        );
      };
      registry.set(id, { state, draw, rows });
      return `<section class="ad-browser" data-list="${esc(id)}"><div class="ad-tools">
 ${input('query', 'Filtre :', state.text, 'search', 'placeholder="Nom, type, valeur…"')}</div><div class="ad-results">${draw()}</div></section>`;
    }
    function updateList(target, operation) {
      const container = target.closest('[data-list]');
      if (!container) return;
      const { state, draw } = registry.get(container.dataset.list);
      state.page = 0;
      if (operation === 'page') state.page = Number(target.dataset.val);
      if (operation === 'reverse') {
        state.reverse = !state.reverse;
        target.textContent = state.reverse ? 'Décroissant ↓' : 'Croissant ↑';
      }
      if (operation === 'sort') state.order = target.value;
      if (operation === 'sortcol') {
        if (state.order === target.dataset.val) state.reverse = !state.reverse;
        else {
          state.order = target.dataset.val;
          state.reverse = false;
        }
      }
      if (operation === 'query') state.text = target.value;
      const results = container.querySelector('.ad-results');
      results.innerHTML = draw();
      if (operation === 'sortcol')
        results.querySelector(`[data-do="sortcol"][data-val="${CSS.escape(target.dataset.val)}"]`)?.focus();
      if (operation === 'page') results.querySelector('.ad-scroll')?.focus();
    }
    // Liste des contrôles suivis (une ligne par décision du plan de changement).
    function controlRows(rules, withLot) {
      if (!rules.length) return '';
      return `<div class="ad-scroll ad-lv"><table><thead><tr><th scope="col">Contrôle</th><th scope="col">Valeur</th><th scope="col">Cible</th><th scope="col">État</th></tr></thead><tbody>${rules
        .map((r) => {
          const row = A.evaluate(L, r);
          return `<tr><td class="ad-wrap"><span class="ad-name">${icon(row.Effective ? 'plan' : 'filter')}${edit(r.key, r.label, 'link')}</span><div class="ad-muted">${withLot ? esc(A.views[r.view]) + ' · ' : ''}${esc(r.t)}</div></td><td>${esc(row.Value)}</td><td>${esc(r.goal)}</td><td>${row.Effective ? status(true, 'Conforme') : row.Missing ? status(false, 'Prérequis : ' + row.Missing) : status(false, 'À traiter')}</td></tr>`;
        })
        .join('')}</tbody></table></div>`;
    }
    const controls = (v, keys) =>
      panel(
        'Contrôles suivis par le plan de changement',
        controlRows(A.rules.filter((r) => (keys ? keys.includes(r.key) : r.view === v)), false) +
          hint('Double-clique un contrôle, ou sélectionne son nom, pour ouvrir ses propriétés et la recette associée.'),
      );
    function properties(r) {
      const value = A.value(L, r);
      modal(
        r.label,
        `<p>${esc(r.why)}</p>` +
          select('value', 'Valeur proposée', r.options, value) +
          '<div class="ad-impact" aria-live="polite"></div>' +
          disclosure('Recette et retour', `<p>${esc(r.test)}</p>`, true) +
          disclosure('Exemple PowerShell pour la cible attendue', code(r.command)),
        (f) => {
          if (r.key === 'preview' && f.value === 'Approved') A.approveSync(L);
          else A.set(L, r.key, f.value);
          return { message: r.label + ' · ' + value + ' → ' + f.value };
        },
        'Appliquer',
        (form, read) => {
          const render = () => {
            const out = form.querySelector('.ad-impact');
            try {
              const projection = A.projectControl(L, r.key, read().value);
              out.innerHTML = projection.events.length
                ? '<h4>Effet prévu</h4>' +
                  table(projection.effects, [
                    ['Target', 'Contrôle'],
                    ['Before', 'Avant'],
                    ['After', 'Après'],
                    ['Missing', 'Prérequis'],
                  ]) +
                  projection.changed
                    .map(
                      (x) =>
                        `<p>${esc(ruleLabels[x.Attribute])} · ${esc(display(x.Before))} → ${esc(display(x.After))}</p>`,
                    )
                    .join('')
                : hint('Aucune modification prévue.');
            } catch (err) {
              out.innerHTML = note(err.message, 'attention');
            }
          };
          form.onchange = render;
          render();
        },
      );
    }
    function domain() {
      const lot = Number(parts[1]) || L.n,
        lab = A.labs[lot - 1],
        h = A.health(L);
      const rules = A.rules.filter(
        (r) => r.n === lot || (lot === 8 && A.regressions.includes(r.key)),
      );
      const objectives = lab.objectives.filter((x) => x.c(L, A)).length;
      const count = rules.filter((r) => A.ready(L, r)).length;
      aside('Lot ' + lot, [
        bind(local.only ? 'Afficher tous les contrôles' : 'Afficher les écarts uniquement', () => {
          local.only = !local.only;
          paint();
        }, 'act'),
        nav('Relevés et rapports', 14),
        nav('Analyse des chemins d’attaque', 8),
      ]);
      return (
        metrics({
          'Fiches RH': A.directory.length,
          'Chemins vers le niveau 0': h.paths,
          'Vente disponible': yes(h.caisse),
          'Modifications enregistrées': L.rev,
        }) +
        `<div class="ad-lots" role="tablist">${A.labs.map((lb) => button('nav', '0/' + lb.n, 'Lot ' + lb.n, lot === lb.n ? 'active' : 'tab')).join('')}</div>` +
        `<div class="ad-overview"><div><small>${esc(lab.level)} · ${lab.mins} min</small><h3>${esc(lab.title)}</h3></div><div><b>${objectives} / ${lab.objectives.length} objectifs · ${count} / ${rules.length} contrôles conformes</b><progress value="${objectives}" max="${lab.objectives.length}"></progress></div></div>` +
        (local.only && count === rules.length
          ? note('Les valeurs attendues sont en place. Vérifie aussi les objectifs de continuité du lot.')
          : panel(
              local.only ? 'Contrôles en écart' : 'Contrôles du lot',
              controlRows(rules.filter((r) => !local.only || !A.ready(L, r)), true),
            )) +
        panel(
          'Vérifications de fin de lot',
          lab.objectives
            .map((o) => `<div class="ad-test">${verdict(o.c(L, A), 'Validé', 'En attente')}<span>${esc(o.t)}</span></div>`)
            .join(''),
        ) +
        panel(
          'Contrôleurs de domaine',
          table(
            A.hosts.slice(0, 2).map(([Nom, , , Rôle], i) => ({
              Nom,
              Rôle,
              Adresse: A.dnsRows(L, Nom)[0]?.RecordData,
              Site: i ? 'Stade' : 'Siège',
            })),
          ),
        )
      );
    }
    // ---------------------------------------------------------------------
    // Utilisateurs et ordinateurs Active Directory : liste détaillée de l'OU
    // et feuille de propriétés à onglets de l'objet ouvert.
    // ---------------------------------------------------------------------
    const typeLabel = (r) =>
      r.ObjectClass === 'user'
        ? 'Utilisateur'
        : r.ObjectClass === 'computer'
          ? 'Ordinateur'
          : r.ObjectClass === 'group'
            ? 'Groupe de sécurité - Global'
            : r.ObjectClass === 'organizationalUnit'
              ? 'Unité d’organisation'
              : r.ObjectClass;
    const objectIcon = (r) =>
      r.ObjectClass === 'user'
        ? r.Enabled === false
          ? 'userx'
          : 'user'
        : r.ObjectClass === 'group'
          ? 'group'
          : r.ObjectClass === 'computer'
            ? 'computer'
            : r.ObjectClass === 'organizationalUnit'
              ? 'ou'
              : 'folder';
    const canonical = (L, row) =>
      'aurora.local/' +
      A.lineage(L, row.OU)
        .slice(1)
        .concat(row.Name)
        .join('/');
    const builtins = [
      ['Builtin', 'builtinDomain', ''],
      ['Computers', 'Conteneur', 'Default container for upgraded computer accounts'],
      ['ForeignSecurityPrincipals', 'Conteneur', 'Default container for security identifiers (SIDs) associated with objects from external, trusted domains'],
      ['Managed Service Accounts', 'Conteneur', 'Default container for managed service accounts'],
      ['Users', 'Conteneur', 'Default container for upgraded user accounts'],
    ];
    function newObject(ou, kind = 'user') {
      const choices = unitChoices(L).slice(1);
      modal(
        kind === 'unit' ? 'Nouvel objet - Unité d’organisation' : kind === 'group' ? 'Nouvel objet - Groupe' : 'Nouvel objet - Utilisateur',
        `<p class="ad-muted">Créer dans : aurora.local/${esc(ou === A.root ? '' : A.lineage(L, ou).slice(1).join('/'))}</p>` +
          `<input type="hidden" name="kind" value="${esc(kind)}">` +
          input('name', kind === 'unit' ? 'Nom :' : kind === 'group' ? 'Nom du groupe :' : 'Nom d’ouverture de session de l’utilisateur :', '', 'text', 'required maxlength="64"') +
          (ou === A.root ? select('parent', 'Conteneur parent :', choices, 'Personnel') : `<input type="hidden" name="parent" value="${esc(ou)}">`) +
          input('description', 'Description :') +
          (kind === 'group'
            ? '<fieldset><legend>Étendue du groupe</legend><label class="ad-check"><input type="radio" disabled> Domaine local</label><label class="ad-check"><input type="radio" checked disabled> Globale</label><label class="ad-check"><input type="radio" disabled> Universelle</label></fieldset>'
            : kind === 'unit'
              ? check('protect', 'Protéger le conteneur contre une suppression accidentelle', true)
              : note('Le compte est créé désactivé. Le mot de passe initial est remis hors de cette console.')),
        (f) => {
          const name = f.name.trim();
          if (f.kind === 'unit') {
            A.newUnit(L, name, f.parent, f.description);
            return { route: path(1, 'unit', name) };
          }
          A.newObject(L, f.kind, name, f.parent, { Description: f.description });
          return { route: path(1, 'unit', f.parent) };
        },
        'OK',
      );
    }
    function changeMember(group = 'Support', member, remove = false) {
      const rows = A.objects(L),
        names = rows.map((x) => x.Name);
      modal(
        remove ? 'Supprimer un membre' : 'Sélectionnez des utilisateurs, des contacts, des ordinateurs, des comptes de service ou des groupes',
        select('group', 'Groupe :', groupChoices(L), group) +
          `<input type="hidden" name="mode" value="${remove ? 'remove' : 'add'}">` +
          select('member', remove ? 'Membre à supprimer :' : 'Entrez les noms des objets à sélectionner :', names, member || 'lea') +
          '<p class="ad-muted">À partir de cet emplacement : aurora.local</p>' +
          '<div class="ad-preview" aria-live="polite"></div>',
        (f) => {
          A.membership(L, f.group, [f.member], f.mode === 'add');
          return { message: (f.mode === 'add' ? 'Ajouté : ' : 'Supprimé : ') + f.member + ' · ' + f.group };
        },
        'OK',
        (form, read) => {
          const update = () => {
            const f = read();
            const entry = L.groups[f.group];
            const valid = f.mode === 'add' ? !entry.includes(f.member) : entry.includes(f.member);
            form.querySelector('.ad-preview').innerHTML =
              facts({ 'Membres directs': entry, 'Membres effectifs': A.members(L, f.group) }) +
              (valid
                ? ''
                : note(
                    f.mode === 'add'
                      ? 'L’objet sélectionné est déjà membre du groupe.'
                      : 'L’objet sélectionné n’est pas membre direct du groupe.',
                    'attention',
                  ));
            form.querySelector('[type=submit]').disabled = !valid;
          };
          form.onchange = update;
          update();
        },
      );
    }
    function unitProperties(unit) {
      const ou = L.units.find((x) => x.Name === unit);
      if (!ou) return;
      modal(
        'Propriétés de : ' + unit,
        `<div class="ad-identity">${icon('ou')}<input value="${esc(unit)}" readonly aria-label="Nom"></div>` +
          input('description', 'Description :', ou.Description) +
          check('protect', 'Protéger l’objet des suppressions accidentelles (onglet Objet)', ou.protectedOU) +
          facts({ 'Nom unique': A.ouDn(L, unit) }),
        (f) => {
          A.editUnit(L, unit, { Description: f.description, protectedOU: !!f.protect });
        },
        'OK',
      );
    }
    function directory() {
      let sheet = null;
      if (parts[1] === 'object') sheet = A.object(L, parts[2]);
      const unit = sheet ? sheet.OU : parts[1] === 'unit' ? A.unit(L, parts[2]) : A.root;
      const all = A.objects(L);
      const scoped = local.descendants ? A.searchBase(L, all, unit, 'Subtree') : all.filter((x) => x.OU === unit);
      const childUnits = local.descendants
        ? []
        : A.units(L)
            .filter((x) => x.Parent === unit)
            .map((x) => ({ Name: x.Name, ObjectClass: 'organizationalUnit', Description: x.Description, OU: unit }));
      const rows = [
        ...(unit === A.root && !local.descendants
          ? builtins.map(([Name, kind, Description]) => ({ Name, ObjectClass: kind, Description, builtin: true }))
          : []),
        ...childUnits.sort((a, b) => a.Name.localeCompare(b.Name, 'fr')),
        ...scoped.sort((a, b) => a.Name.localeCompare(b.Name, 'fr', { numeric: true })),
      ].map((r) => ({ ...r, Type: typeLabel(r), Description: r.Description || r.DisplayName || '' }));
      const sel = rows.find((r) => r.Name === local.sel);
      const openRoute = (r) =>
        r.builtin ? '' : r.ObjectClass === 'organizationalUnit' ? path(1, 'unit', r.Name) : path(1, 'object', r.Name, 'general');
      aside(unit === A.root ? 'aurora.local' : unit, [
        bind('Délégation de contrôle…', () => go(path(3, 'unit', unit)), 'act'),
        bind('Nouveau ▸ Utilisateur', () => newObject(unit, 'user'), 'act'),
        bind('Nouveau ▸ Groupe', () => newObject(unit, 'group'), 'act'),
        bind('Nouveau ▸ Unité d’organisation', () => newObject(unit, 'unit'), 'act'),
        bind(local.descendants ? 'Afficher les objets de ce conteneur' : 'Rechercher dans les sous-unités…', () => {
          local.descendants = !local.descendants;
          paint();
        }, 'act'),
        unit !== A.root ? bind('Propriétés', () => unitProperties(unit), 'act') : '',
        bind('Héritage de stratégie de groupe', () => go(path(2, 'unit', unit)), 'act'),
      ]);
      if (sel && !sel.builtin) {
        const user = sel.ObjectClass === 'user',
          isOu = sel.ObjectClass === 'organizationalUnit';
        aside(sel.Name, [
          isOu ? bind('Ouvrir', () => go(openRoute(sel)), 'act') : '',
          !isOu && sel.ObjectClass !== 'group' ? bind('Ajouter à un groupe…', () => changeMember('Support', sel.Name), 'act') : '',
          sel.ObjectClass === 'group' ? bind('Ajouter des membres…', () => changeMember(sel.Name), 'act') : '',
          user
            ? bind(sel.Enabled ? 'Désactiver le compte' : 'Activer le compte', () =>
                confirm(
                  sel.Enabled ? 'Désactiver le compte' : 'Activer le compte',
                  'Objet : ' + sel.Name + '. Les sessions déjà ouvertes ne sont pas fermées par cette opération.',
                  () => A.enable(L, sel.Name, !sel.Enabled),
                  'Oui',
                ), 'act')
            : '',
          user ? bind('Réinitialiser le mot de passe…', () => feedback('Réinitialisation hors périmètre : les secrets ne sont jamais manipulés dans ce laboratoire.', true), 'act') : '',
          !isOu ? bind('Déplacer…', () => moveObject(sel), 'act') : '',
          !isOu ? bind('Propriétés', () => go(openRoute(sel)), 'act') : bind('Propriétés', () => unitProperties(sel.Name), 'act'),
        ]);
      }
      const list = browser(
        'directory',
        rows,
        [
          [
            'Name',
            'Nom',
            (r) =>
              `<span class="ad-name">${icon(objectIcon(r))}${r.builtin ? esc(r.Name) : `<button type="button" class="ad-link" data-do="sel" data-val="${esc(r.Name)}">${esc(r.Name)}</button>`}</span>`,
          ],
          ['Type', 'Type'],
          ['Description', 'Description'],
        ],
        {
          size: 60,
          title: 'Objets de ' + unit,
          row: (r) => ` data-open="${esc(openRoute(r))}"${r.Name === local.sel ? ' class="is-sel" aria-selected="true"' : ''}`,
        },
      );
      return (
        (local.descendants ? note('Résultats de la recherche dans ' + (unit === A.root ? 'aurora.local' : unit) + ' et ses sous-unités.') : '') +
        list +
        hint('Double-clique un objet pour ouvrir ses propriétés. Les actions de l’objet sélectionné apparaissent dans le volet Actions.') +
        (sheet ? objectSheet(sheet) : '')
      );
    }
    function moveObject(row) {
      modal(
        'Déplacer',
        `<p>Déplacer l’objet ou le conteneur vers :</p>` +
          select('unit', 'Unité d’organisation de destination :', unitChoices(L).slice(1), row.OU) +
          note('Le déplacement change les stratégies héritées, les délégations et la portée de la synchronisation.'),
        (f) => {
          A.editObject(L, row.Name, { OU: f.unit });
        },
        'OK',
      );
    }
    // Attributs LDAP présentés par l'éditeur d'attributs.
    function ldapAttributes(row) {
      const uac =
        (row.ObjectClass === 'computer' ? 4096 : 512) +
        (row.Enabled === false ? 2 : 0) +
        (row.PasswordNeverExpires ? 65536 : 0) +
        (row.TrustedForDelegation ? 524288 : 0) +
        (row.AccountNotDelegated ? 1048576 : 0);
      const dnOf = (g) => {
        try {
          return A.object(L, g).DistinguishedName;
        } catch {
          return g;
        }
      };
      const attrs = {
        cn: row.Name,
        description: row.Description,
        displayName: row.DisplayName,
        distinguishedName: row.DistinguishedName,
        dNSHostName: row.DNSHostName,
        department: row.Department,
        groupType: row.ObjectClass === 'group' ? '0x80000002 = ( ACCOUNT_GROUP | SECURITY_ENABLED )' : '',
        lastLogonTimestamp: row.LastLogonDate,
        location: row.Location,
        mail: row.EmailAddress,
        managedBy: row.ManagedBy,
        member: (row.Members || []).map(dnOf).join('; '),
        memberOf: (row.MemberOf || []).map(dnOf).join('; '),
        'msDS-SupportedEncryptionTypes':
          row.Name === 'adm-ql01' ? (L.v.aes === 'Verified' ? '0x18 = ( AES128_CTS_HMAC_SHA1_96 | AES256_CTS_HMAC_SHA1_96 )' : '<non défini>') : '',
        'msDS-AssignedAuthNPolicySilo': L.real?.assigned?.[row.Name] ? 'CN=' + L.real.assigned[row.Name] + ',CN=AuthN Silos,CN=AuthN Policy Configuration,CN=Services,CN=Configuration,' + A.dn : '',
        name: row.Name,
        objectCategory: 'CN=' + { user: 'Person', computer: 'Computer', group: 'Group' }[row.ObjectClass] + ',CN=Schema,CN=Configuration,' + A.dn,
        objectClass: { user: 'top; person; organizationalPerson; user', computer: 'top; person; organizationalPerson; user; computer', group: 'top; group' }[row.ObjectClass],
        objectSid: row.SID,
        operatingSystem: row.OperatingSystem,
        physicalDeliveryOfficeName: row.Office,
        sAMAccountName: row.SamAccountName,
        sAMAccountType: { user: '805306368 = ( NORMAL_USER_ACCOUNT )', computer: '805306369 = ( MACHINE_ACCOUNT )', group: '268435456 = ( GROUP_OBJECT )' }[row.ObjectClass],
        userAccountControl: row.ObjectClass === 'group' ? '' : '0x' + uac.toString(16) + ' = ( ' + [
          row.Enabled === false && 'ACCOUNTDISABLE',
          row.ObjectClass === 'computer' ? 'WORKSTATION_TRUST_ACCOUNT' : 'NORMAL_ACCOUNT',
          row.PasswordNeverExpires && 'DONT_EXPIRE_PASSWORD',
          row.TrustedForDelegation && 'TRUSTED_FOR_DELEGATION',
          row.AccountNotDelegated && 'NOT_DELEGATED',
        ].filter(Boolean).join(' | ') + ' )',
        userPrincipalName: row.UserPrincipalName,
      };
      return Object.entries(attrs)
        .map(([Attribut, Valeur]) => ({ Attribut, Valeur: Valeur === undefined || Valeur === '' ? '<non défini>' : Valeur }))
        .sort((a, b) => a.Attribut.localeCompare(b.Attribut, 'en', { sensitivity: 'base' }));
    }
    function objectSheet(row) {
      const name = row.Name,
        user = row.ObjectClass === 'user',
        group = row.ObjectClass === 'group',
        computer = row.ObjectClass === 'computer';
      const tabsFor = user
        ? { general: 'Général', org: 'Organisation', account: 'Compte', parents: 'Membre de', acl: 'Sécurité', events: 'Objet', attrs: 'Éditeur d’attributs' }
        : group
          ? { general: 'Général', account: 'Membres', parents: 'Membre de', managed: 'Géré par', acl: 'Sécurité', events: 'Objet', attrs: 'Éditeur d’attributs' }
          : { general: 'Général', os: 'Système d’exploitation', parents: 'Membre de', delegation: 'Délégation', laps: 'LAPS', acl: 'Sécurité', events: 'Objet', attrs: 'Éditeur d’attributs' };
      const tab = Object.hasOwn(tabsFor, parts[3]) ? parts[3] : parts[3] === 'account' && computer ? 'os' : 'general';
      const back = path(1, 'unit', row.OU);
      const field = (key, label, value, attrs = '') =>
        `<label><span>${esc(label)}</span><input name="${esc(key)}" value="${esc(value ?? '')}" ${attrs}></label>`;
      const ro = (label, value) => `<label><span>${esc(label)}</span><input value="${esc(value ?? '')}" readonly></label>`;
      const box = (title, html) => `<fieldset class="ad-panel"><legend>${esc(title)}</legend>${html}</fieldset>`;
      const head = `<div class="ad-identity">${icon(objectIcon(row))}<input value="${esc(user ? row.DisplayName || name : name)}" readonly aria-label="Nom"></div>`;
      let body = '',
        editable = false;
      const pickList = (id, items, cols) => {
        const chosen = local[id];
        return `<div class="ad-scroll ad-lv"><table><thead><tr>${cols.map(([, t]) => `<th scope="col">${esc(t)}</th>`).join('')}</tr></thead><tbody>${items
          .map((x) => `<tr${x.Name === chosen ? ' class="is-sel"' : ''}>${cols.map(([k], i) => `<td>${i ? esc(x[k]) : `<span class="ad-name">${icon(objectIcon(x))}<button type="button" class="ad-link" data-do="pick" data-val="${esc(id + '|' + x.Name)}">${esc(x[k])}</button></span>`}</td>`).join('')}</tr>`)
          .join('') || `<tr><td colspan="${cols.length}" class="ad-muted">(aucun)</td></tr>`}</tbody></table></div>`;
      };
      if (tab === 'general') {
        editable = true;
        body = user
          ? head + `<div class="ad-form-grid">${ro('Prénom :', (row.DisplayName || '').split(' ')[0])}${field('DisplayName', 'Nom complet :', row.DisplayName)}${field('Description', 'Description :', row.Description)}${field('Office', 'Bureau :', row.Office)}<hr>${ro('Numéro de téléphone :', '')}${field('EmailAddress', 'Adresse de messagerie :', row.EmailAddress, 'type="email"')}${ro('Page Web :', '')}</div>`
          : group
            ? head + `<div class="ad-form-grid">${ro('Nom du groupe (antérieur à Windows 2000) :', row.SamAccountName)}${field('Description', 'Description :', row.Description)}${ro('Adresse de messagerie :', '')}</div><hr><div class="ad-grid"><fieldset><legend>Étendue du groupe</legend><label class="ad-check"><input type="radio" disabled> Domaine local</label><label class="ad-check"><input type="radio" checked disabled> Globale</label><label class="ad-check"><input type="radio" disabled> Universelle</label></fieldset><fieldset><legend>Type de groupe</legend><label class="ad-check"><input type="radio" checked disabled> Sécurité</label><label class="ad-check"><input type="radio" disabled> Distribution</label></fieldset></div>`
            : head + `<div class="ad-form-grid">${ro('Nom de l’ordinateur (antérieur à Windows 2000) :', name)}${ro('Nom DNS :', row.DNSHostName)}${ro('Type de contrôleur de domaine :', /^SRV-AD/.test(name) ? 'Contrôleur de domaine accessible en écriture' : 'Station de travail ou serveur')}${ro('Site :', /^SRV-AD02$/.test(name) ? 'Stade' : /^SRV-AD01$/.test(name) ? 'Siège' : '')}${field('Description', 'Description :', row.Description)}${field('Location', 'Emplacement :', row.Location)}</div>`;
      } else if (tab === 'org') {
        editable = true;
        body = `<div class="ad-form-grid">${ro('Fonction :', A.staff[name]?.Team || '')}${field('Department', 'Service :', row.Department)}${ro('Société :', 'Aurora')}${ro('Gestionnaire :', '')}</div>`;
      } else if (tab === 'account') {
        if (group) {
          const direct = row.Members.map((id) => A.find(A.objects(L), id)).map((x) => ({ ...x, Folder: canonical(L, x).split('/').slice(0, -1).join('/') }));
          const effective = A.members(L, name);
          body =
            `<p>Membres :</p>` +
            pickList('msel', direct, [['Name', 'Nom'], ['Folder', 'Dossier Services de domaine Active Directory']]) +
            actions(
              bind('Ajouter…', () => changeMember(name)),
              bind('Supprimer', () => {
                if (!local.msel || !row.Members.includes(local.msel)) throw Error('Sélectionne d’abord un membre direct dans la liste.');
                confirm('Services de domaine Active Directory', 'Voulez-vous supprimer ' + local.msel + ' du groupe ' + name + ' ?', () => A.membership(L, name, [local.msel], false), 'Oui');
              }),
            ) +
            box('Membres effectifs (calcul récursif)', `<p class="ad-muted">${effective.length} compte(s) : ${esc(effective.join(', ') || 'aucun')}</p>`);
        } else {
          editable = true;
          const aesEditable = name === 'adm-ql01';
          const aesOn = aesEditable && L.v.aes === 'Verified';
          const opt = (key, label, on, dis) =>
            `<label class="ad-check"><input type="checkbox" name="${key}" ${on ? 'checked' : ''} ${dis ? 'disabled title="Hors périmètre de la recette"' : ''}> ${esc(label)}</label>`;
          body =
            `<div class="ad-form-grid">${field('UserPrincipalName', 'Nom d’ouverture de session de l’utilisateur :', row.UserPrincipalName, 'required')}${ro('Nom d’ouverture de session (antérieur à Windows 2000) :', 'AURORA\\' + row.SamAccountName)}</div>` +
            `<div class="ad-actions"><button type="button" class="ad-btn" disabled>Horaires d’accès…</button><button type="button" class="ad-btn" disabled>Se connecter à…</button></div>` +
            (row.LockedOut ? opt('unlock', 'Déverrouiller le compte. Ce compte est actuellement verrouillé sur ce contrôleur de domaine.', false) : opt('unlock', 'Déverrouiller le compte', false, true)) +
            `<p style="margin-top:8px">Options de compte :</p><div class="ad-optlist">${opt('mustchange', 'L’utilisateur doit changer le mot de passe à la prochaine ouverture de session', false, true)}${opt('never', 'Le mot de passe n’expire jamais', row.PasswordNeverExpires)}${opt('disabled', 'Le compte est désactivé', row.Enabled === false)}${opt('sensitive', 'Le compte est sensible et ne peut pas être délégué', row.AccountNotDelegated)}${opt('aes128', 'Ce compte prend en charge le chiffrement Kerberos AES 128 bits.', aesOn, !aesEditable)}${opt('aes256', 'Ce compte prend en charge le chiffrement Kerberos AES 256 bits.', aesOn, !aesEditable)}${opt('preauth', 'La pré-authentification Kerberos n’est pas nécessaire', false, true)}</div>` +
            `<fieldset><legend>Date d’expiration du compte</legend><label class="ad-check"><input type="radio" checked disabled> Jamais</label><label class="ad-check"><input type="radio" disabled> Fin de :</label></fieldset>` +
            `<p class="ad-muted">Dernière ouverture de session observée : ${esc(row.LastLogonDate || '—')}</p>`;
        }
      } else if (tab === 'parents') {
        const parents = A.parents(L, name, true);
        const direct = row.MemberOf.map((g) => A.find(A.objects(L), g)).map((x) => ({ ...x, Folder: canonical(L, x).split('/').slice(0, -1).join('/') }));
        body =
          `<p>Membre de :</p>` +
          pickList('psel', direct, [['Name', 'Nom'], ['Folder', 'Dossier Services de domaine Active Directory']]) +
          actions(
            bind('Ajouter…', () => changeMember('Support', name)),
            bind('Supprimer', () => {
              if (!local.psel || !row.MemberOf.includes(local.psel)) throw Error('Sélectionne d’abord un groupe dans la liste.');
              confirm('Services de domaine Active Directory', 'Voulez-vous supprimer ' + name + ' du groupe ' + local.psel + ' ?', () => A.membership(L, local.psel, [name], false), 'Oui');
            }),
          ) +
          `<hr><div class="ad-form-grid">${ro('Groupe principal :', computer ? (/^SRV-AD/.test(name) ? 'Domain Controllers' : 'Domain Computers') : 'Domain Users')}</div>` +
          (parents.length > row.MemberOf.length
            ? box('Appartenances héritées par imbrication', `<p class="ad-muted">${esc(parents.filter((g) => !row.MemberOf.includes(g)).join(', '))}</p>`)
            : '');
      } else if (tab === 'managed') {
        editable = true;
        body = `<div class="ad-form-grid">${field('ManagedBy', 'Nom :', row.ManagedBy)}</div><p class="ad-muted">Le gestionnaire peut mettre à jour la liste des membres si la case correspondante est cochée dans l’outil réel.</p>`;
      } else if (tab === 'os') {
        const server = /Server/.test(row.OperatingSystem || '');
        body = `<div class="ad-form-grid">${ro('Nom :', row.OperatingSystem)}${ro('Version :', server ? '10.0 (20348)' : '10.0 (26100)')}${ro('Service Pack :', '')}</div>` +
          box('Stratégies appliquées (résultat simulé)', table(A.rsop(L, name).links, [
            ['DisplayName', 'GPO', (r) => showGpo(r.DisplayName)],
            ['Reason', 'Résultat'],
          ]));
      } else if (tab === 'delegation') {
        editable = true;
        body =
          `<p>La délégation est une opération sensible pour la sécurité, car elle autorise des services à agir au nom d’un autre utilisateur.</p>` +
          `<label class="ad-check"><input type="radio" name="TrustedForDelegation" value="0" ${row.TrustedForDelegation ? '' : 'checked'}> Ne pas approuver cet ordinateur pour la délégation</label>` +
          `<label class="ad-check"><input type="radio" name="TrustedForDelegation" value="1" ${row.TrustedForDelegation ? 'checked' : ''}> Approuver cet ordinateur pour la délégation à tous les services (Kerberos uniquement)</label>` +
          `<label class="ad-check"><input type="radio" disabled> N’approuver cet ordinateur que pour la délégation aux services spécifiés</label>`;
      } else if (tab === 'laps') {
        const s = A.lapsStatus(L, name);
        body =
          box('Mot de passe LAPS actuel', `<div class="ad-form-grid">${ro('Expiration du mot de passe :', s.expiration || '')}${ro('Nom du compte administrateur local :', s.version ? 'Administrateur' : '')}${ro('Mot de passe LAPS :', s.version ? '••••••••••••' : '')}${ro('Mise à jour du mot de passe LAPS :', s.updated || '')}</div>` +
            actions(
              bind('Faire expirer maintenant', () => commit(() => A.lapsAction(L, name, 'expire'), 'Expiration demandée pour ' + name + '.')),
              `<button type="button" class="ad-btn" disabled title="Les secrets ne sont jamais affichés dans ce laboratoire">Afficher le mot de passe</button>`,
            )) +
          (s.version ? '' : note('Aucune sauvegarde Windows LAPS n’est présente dans AD DS pour cet ordinateur.')) +
          nav('Ouvrir la recette LAPS de cet ordinateur', 12, 'machine', name);
      } else if (tab === 'acl') {
        const aces = A.objectACL(L, row);
        const trustees = ['Authenticated Users', 'SELF', 'SYSTEM', 'Domain Admins', 'Enterprise Admins', ...new Set(aces.map((x) => x.Trustee))].filter((x, i, a) => a.indexOf(x) === i);
        const who = local.ace && trustees.includes(local.ace) ? local.ace : trustees.find((t) => aces.some((x) => x.Trustee === t)) || 'Domain Admins';
        const mine = aces.filter((x) => x.Trustee === who).map((x) => x.Right);
        const full = ['Domain Admins', 'Enterprise Admins', 'SYSTEM'].includes(who) || mine.includes('FullControl');
        const perms = [
          ['Contrôle total', full],
          ['Lire', full || who === 'Authenticated Users' || who === 'SELF' || mine.length > 0],
          ['Écrire', full || mine.includes('Manage')],
          ['Créer tous les objets enfants', full],
          ['Supprimer tous les objets enfants', full],
          ...(user ? [['Réinitialiser le mot de passe', full || mine.includes('ResetPassword')]] : []),
          ['Autorisations spéciales', !full && mine.some((r) => /Write|Laps/.test(r))],
        ];
        const label = (t) => (['SYSTEM', 'SELF', 'Authenticated Users'].includes(t) ? ({ SYSTEM: 'SYSTEM', SELF: 'SELF', 'Authenticated Users': 'Utilisateurs authentifiés' })[t] : t + ' (AURORA\\' + t + ')');
        body =
          `<p>Noms de groupes ou d’utilisateurs :</p><div class="ad-optlist" role="listbox" aria-label="Principaux">${trustees
            .map((t) => `<button type="button" class="ad-link${t === who ? ' is-on' : ''}" data-do="pick" data-val="${esc('ace|' + t)}" aria-selected="${t === who}">${icon(t === 'SELF' || t === 'SYSTEM' ? 'user' : 'group')} ${esc(label(t))}</button>`)
            .join('')}</div>` +
          `<div class="ad-scroll ad-perm" style="margin-top:8px"><table><thead><tr><th scope="col">Autorisations pour ${esc(who)}</th><th scope="col">Autoriser</th><th scope="col">Refuser</th></tr></thead><tbody>${perms
            .map(([p, on]) => `<tr><td>${esc(p)}</td><td>${on ? '✔' : ''}</td><td></td></tr>`)
            .join('')}</tbody></table></div>` +
          `<details><summary>Paramètres de sécurité avancés…</summary>${aclTable(aces)}${effectiveAccess(row)}</details>`;
      } else if (tab === 'attrs') {
        const rows = ldapAttributes(row).filter((x) => !local.attrsAll || true).filter((x) => local.attrsAll || x.Valeur !== '<non défini>');
        body =
          `<p>Attributs :</p>` +
          `<div class="ad-scroll ad-lv" style="max-height:260px"><table><thead><tr><th scope="col">Attribut</th><th scope="col">Valeur</th></tr></thead><tbody>${rows
            .map((x) => `<tr><td>${esc(x.Attribut)}</td><td>${esc(x.Valeur)}</td></tr>`)
            .join('')}</tbody></table></div>` +
          `<div class="ad-actions">${bind(local.attrsAll ? 'Afficher uniquement les attributs qui ont des valeurs' : 'Afficher aussi les attributs non définis', () => {
            local.attrsAll = !local.attrsAll;
            paint();
          })}<button type="button" class="ad-btn" disabled>Modifier</button><button type="button" class="ad-btn" disabled>Filtre</button></div>`;
      } else {
        const hist = L.ev.filter((x) => [x.Target, x.Before, x.After].some((t) => String(t).includes(name))).reverse();
        body =
          `<div class="ad-form-grid">${ro('Nom canonique de l’objet :', canonical(L, row))}${ro('Classe d’objets :', typeLabel(row))}${ro('Créé le :', '12/03/2025 09:14:02')}${ro('Modifié le :', hist.length ? '15/12/2026 09:' + String(hist[0].Sequence % 60).padStart(2, '0') + ':00' : '01/12/2026 08:02:11')}</div>` +
          box('Numéros de séquence de mise à jour (USN)', `<div class="ad-form-grid">${ro('Actuel :', 104200 + L.rev)}${ro('Original :', 12873 + (row.SID || '').length)}</div>`) +
          `<label class="ad-check"><input type="checkbox" checked disabled> Protéger l’objet des suppressions accidentelles</label>` +
          box('Modifications enregistrées pendant la mission', hist.length ? table(hist, [['Sequence', 'N°'], ['Event', 'Événement'], ['Before', 'Avant'], ['After', 'Après']]) : '<p class="ad-muted">Aucune modification.</p>');
      }
      return `<div class="ad-sheet-wrap"><form class="ad-sheet" role="dialog" aria-modal="false" aria-label="Propriétés de : ${esc(name)}" data-form="props" data-name="${esc(name)}" data-tab="${tab}">
 <div class="ad-sheet-title">${icon(objectIcon(row))}<span>Propriétés de : ${esc(user ? row.DisplayName || name : name)}</span>${nav('✕', back).replace('class="ad-link"', 'class="ad-link" aria-label="Fermer" title="Fermer"')}</div>
 <div class="ad-tabs" role="tablist">${Object.entries(tabsFor).map(([id, text]) => button('nav', path(1, 'object', name, id), text, id === tab ? 'active' : 'tab')).join('')}</div>
 <div class="ad-sheet-body">${body}</div>
 <div class="ad-sheet-foot"><button type="submit" class="ad-primary" value="ok">OK</button>${nav('Annuler', back).replace('class="ad-link"', 'class="ad-btn"')}<button type="submit" class="ad-btn" value="apply" ${editable ? '' : 'disabled'}>Appliquer</button><button type="button" class="ad-btn" data-do="run" data-val="${(() => { const id = String(++counter); commands.set(id, () => feedback(intro[1])); return id; })()}">Aide</button></div></form></div>`;
    }
    function applySheet(form, close) {
      const name = form.dataset.name,
        tab = form.dataset.tab,
        row = A.object(L, name);
      const f = Object.fromEntries(new FormData(form));
      const changed = {};
      const text = ['DisplayName', 'Description', 'Office', 'EmailAddress', 'Department', 'Location', 'ManagedBy', 'UserPrincipalName'];
      for (const k of text) if (k in f && String(f[k]) !== String(row[k] ?? '')) changed[k] = f[k];
      if (tab === 'delegation' && 'TrustedForDelegation' in f && (f.TrustedForDelegation === '1') !== !!row.TrustedForDelegation)
        changed.TrustedForDelegation = f.TrustedForDelegation === '1';
      if (tab === 'account' && row.ObjectClass === 'user') {
        if (!!f.never !== !!row.PasswordNeverExpires) changed.PasswordNeverExpires = !!f.never;
        if (!!f.sensitive !== !!row.AccountNotDelegated) changed.AccountNotDelegated = !!f.sensitive;
        if (f.unlock && row.LockedOut) changed.LockedOut = false;
      }
      if (Object.keys(changed).length) A.editObject(L, name, changed);
      if (tab === 'account' && row.ObjectClass === 'user') {
        if (!!f.disabled === (row.Enabled !== false)) A.enable(L, name, !f.disabled);
        if (name === 'adm-ql01') {
          const aes = f.aes128 && f.aes256 ? 'Verified' : 'Unknown';
          if (L.v.aes !== aes) A.set(L, 'aes', aes);
        }
      }
      if (close) go(path(1, 'unit', A.object(L, name).OU));
      else {
        paint();
        ctx.changed();
      }
      feedback('Propriétés de ' + name + ' enregistrées.');
    }
    function effectiveAccess(row) {
      const principal = local.principal || 'lea';
      const rights = A.access(L, principal, row);
      return (
        `<h4 style="margin-top:10px">Accès effectif</h4><div class="ad-inline"><label>Compte :<select data-principal>${options(A.users(L).map((x) => x.Name), principal)}</select></label>${bind('Afficher l’accès effectif', () => {
          local.principal = get('[data-principal]')?.value || principal;
          paint();
        })}</div>` +
        table(rights, [
          ['Trustee', 'Via'],
          ['Right', 'Autorisation', (r) => esc(rightLabels[r.Right] || r.Right)],
          ['Target', 'Héritée de'],
          ['Effective', 'Accès', (r) => verdict(r.Effective, 'Autorisé', 'Neutralisé')],
        ]) +
        hint('Calcul limité aux entrées d’autorisation modélisées. Les refus et privilèges locaux ne sont pas inclus.')
      );
    }
    const rightLabels = {
      Read: 'Lecture',
      Manage: 'Administration',
      WriteOffice: 'Modifier le bureau',
      ResetPassword: 'Réinitialiser le mot de passe',
      FullControl: 'Contrôle total',
      LapsWrite: 'Sauvegarde par la machine',
      LapsRead: 'Lecture de l’attribut LAPS',
      LapsReset: 'Expiration du secret local',
    };
    function aclTable(rows) {
      return table(rows, [
        [
          'Trustee',
          'Principal',
          (r) =>
            Object.hasOwn(L.groups, r.Trustee)
              ? showObject(r.Trustee, 'account')
              : esc(r.Trustee),
        ],
        ['Right', 'Droit', (r) => esc(rightLabels[r.Right] || r.Right)],
        ['Target', 'Origine'],
        [
          'AppliesTo',
          'Portée',
          (r) =>
            esc(
              classNames[r.AppliesTo] ||
                { all: 'Tous', object: 'Cet objet' }[r.AppliesTo],
            ),
        ],
        [
          '',
          'Gestion',
          (r) => {
            if (r.Control === 'custom')
              return bind('Supprimer', () =>
                confirm(
                  'Retirer la délégation',
                  r.Trustee + ' · ' + r.Target + ' · ' + rightLabels[r.Right],
                  () => A.delegate(L, r.Trustee, r.Target, r.Right, true),
                ),
              );
            if (r.Control === 'lapsGrant')
              return bind('Retirer', () =>
                confirm('Retirer le droit LAPS', r.Trustee + ' · ' + r.Target, () =>
                  A.grantLaps(L, r.Target, r.Trustee, r.Right, true),
                ),
              );
            return r.Control ? edit(r.Control, 'Propriétés') : 'Socle';
          },
        ],
      ]);
    }
    function delegation() {
      const unit = parts[1] === 'unit' ? A.unit(L, parts[2]) : A.root;
      const chain = A.lineage(L, unit);
      const rows = A.acl(L).filter((x) => unit === A.root || chain.includes(x.Target));
      const create = () =>
        modal(
          'Délégation de contrôle',
          select('group', 'Groupe responsable', groupChoices(L), 'Reset-Boutique') +
            select(
              'unit',
              'Unité d’organisation',
              unitChoices(L).filter(
                (x) =>
                  ![
                    A.root,
                    'Administration',
                    'Contrôleurs',
                    'Coffre',
                    'Services',
                    'Groupes',
                  ].includes(x),
              ),
              unit === A.root ? 'Boutique' : unit,
            ) +
            select(
              'right',
              'Tâche déléguée',
              ['Read', 'WriteOffice', 'ResetPassword'].map((k) => [k, rightLabels[k]]),
            ) +
            note(
              'L’entrée s’applique aux utilisateurs descendants. La revue des membres du groupe reste nécessaire.',
            ),
          (f) => {
            A.delegate(L, f.group, f.unit, f.right);
          },
          'Déléguer',
        );
      const units = unitChoices(L);
      return (
        actions(
          bind('Déléguer une tâche', create, 'primary'),
          nav('Droits Windows LAPS', 12, 'rights'),
          nav('Graphe', 8),
        ) +
        panel(
          'Autorisations · ' + unit,
          `<form data-form="scope" class="ad-inline">${select('unit', 'Afficher les entrées de', units, unit)}<button type="submit">Afficher</button></form>` +
            aclTable(rows) +
            hint(
              unit === A.root
                ? 'Toutes les entrées du périmètre, y compris les délégations directes sur des objets.'
                : 'Entrées de cette unité et de ses parents. Pour vérifier un objet précis, consulte son onglet Sécurité.',
            ),
        ) +
        panel(
          'Vérifier un droit sur un compte témoin',
          actions(
            ...[
              'thomas',
              'adm-ql01',
              A.directory.find((x) => x.Department === 'Boutique').SamAccountName,
            ].map((name) => showObject(name, 'acl')),
          ),
        ) +
        controls(3)
      );
    }
    // ---------------------------------------------------------------------
    // Gestion de stratégie de groupe (GPMC) et éditeur de gestion des GPO.
    // ---------------------------------------------------------------------
    const SEC = ['Configuration ordinateur', 'Stratégies', 'Paramètres Windows', 'Paramètres de sécurité'];
    const ADM = ['Configuration ordinateur', 'Stratégies', 'Modèles d’administration'];
    const gpoSkeleton = [
      ['Configuration ordinateur', 'Stratégies', 'Paramètres du logiciel'],
      [...SEC, 'Stratégies de comptes'],
      [...SEC, 'Stratégies locales', 'Attribution des droits utilisateur'],
      [...SEC, 'Stratégies locales', 'Options de sécurité'],
      [...SEC, 'Pare-feu Windows Defender avec fonctions avancées de sécurité'],
      [...SEC, 'Configuration avancée de la stratégie d’audit', 'Stratégies d’audit', 'Gestion des comptes'],
      [...SEC, 'Configuration avancée de la stratégie d’audit', 'Stratégies d’audit', 'Accès DS'],
      [...ADM, 'Réseau'],
      [...ADM, 'Système', 'LAPS'],
      [...ADM, 'Paramètres supplémentaires du registre'],
      ['Configuration ordinateur', 'Préférences', 'Paramètres Windows'],
      ['Configuration utilisateur', 'Stratégies', 'Paramètres du logiciel'],
      ['Configuration utilisateur', 'Stratégies', 'Modèles d’administration'],
      ['Configuration utilisateur', 'Préférences', 'Paramètres Windows'],
    ];
    const undefinedText = 'Non défini';
    function regValue(g, key, valueName) {
      return g.registry.find((x) => A.same(x.Key, key) && A.same(x.ValueName, valueName))?.Value;
    }
    function writeReg(g, key, valueName, value, type = 'DWord') {
      A.registry(L, g.DisplayName, key, valueName, value === null ? null : { Type: type, Value: value });
    }
    // Paramètres présentés par l'éditeur ; chacun pilote l'état réel du laboratoire.
    function gpoSettings(g) {
      const out = [];
      const add = (p, name, value, edit) => out.push({ path: p, name, value, edit });
      if (g.key === 'logon') {
        const on = L.v.logon === 'PAW';
        for (const n of [
          'Interdire l’ouverture d’une session locale',
          'Interdire l’ouverture de session par les services Bureau à distance',
          'Interdire l’accès à cet ordinateur à partir du réseau',
        ])
          add([...SEC, 'Stratégies locales', 'Attribution des droits utilisateur'], n, on ? 'AURORA\\Ops-T0' : 'Ce paramètre de stratégie n’est pas défini', {
            options: [['def', 'Définir ce paramètre de stratégie : AURORA\\Ops-T0'], ['undef', 'Ne pas définir ce paramètre de stratégie']],
            current: on ? 'def' : 'undef',
            apply: (v) => A.set(L, 'logon', v === 'def' ? 'PAW' : 'Any'),
            note: 'Liée à aurora.local et filtrée sur les postes ordinaires : les comptes du niveau 0 ne peuvent plus ouvrir de session sur PC-LEA, CAISSE-01 ou PC-TEST. PAW-01 n’applique pas cette GPO.',
          });
      }
      if (g.key === 'observe') {
        const raw = regValue(g, A.msvKey, 'AuditReceivingNTLMTraffic');
        const cur = raw !== undefined ? String(raw) : L.v.observe === 'Cycle' ? '2' : 'undef';
        const labels = { undef: undefinedText, 0: 'Désactiver', 1: 'Activer l’audit pour les comptes de domaine', 2: 'Activer l’audit pour tous les comptes' };
        add([...SEC, 'Stratégies locales', 'Options de sécurité'], 'Sécurité réseau : Restreindre NTLM : auditer le trafic NTLM entrant', labels[cur], {
          options: Object.entries(labels),
          current: cur,
          apply: (v) => (v === 'undef' ? (raw !== undefined ? writeReg(g, A.msvKey, 'AuditReceivingNTLMTraffic', null) : A.set(L, 'observe', 'Off')) : writeReg(g, A.msvKey, 'AuditReceivingNTLMTraffic', Number(v))),
        });
      }
      if (g.key === 'ntlm') {
        const raw = regValue(g, A.msvKey, 'RestrictSendingNTLMTraffic');
        const cur = raw !== undefined ? String(raw) : L.v.ntlm === 'Allow' ? 'undef' : '2';
        const labels = { undef: undefinedText, 0: 'Autoriser tout', 1: 'Auditer tout', 2: 'Refuser tout' };
        add([...SEC, 'Stratégies locales', 'Options de sécurité'], 'Sécurité réseau : Restreindre NTLM : trafic NTLM sortant vers des serveurs distants', labels[cur], {
          options: Object.entries(labels),
          current: cur,
          apply: (v) => (v === 'undef' ? (raw !== undefined ? writeReg(g, A.msvKey, 'RestrictSendingNTLMTraffic', null) : A.set(L, 'ntlm', 'Allow')) : writeReg(g, A.msvKey, 'RestrictSendingNTLMTraffic', Number(v))),
          note: L.v.ntlm === 'BlockAll' ? 'Le contrôle actuel est BlockAll : le refus s’applique au-delà du pilote. Réenregistrer la valeur ici ramène le refus au seul lien de la GPO (OU Pilote).' : 'La GPO est liée à l’OU Pilote : seul PC-TEST applique ce refus.',
        });
      }
      if (g.key === 'firewall') {
        const R = A.realState(L);
        const on = L.v.firewall !== 'Off';
        const rules = L.v.firewall === 'Metier' || R.fwRules;
        const fwPath = [...SEC, 'Pare-feu Windows Defender avec fonctions avancées de sécurité'];
        const setFw = (state, rulesOn) => {
          R.fwRules = rulesOn;
          A.set(L, 'firewall', !state ? 'Off' : rulesOn ? 'Metier' : 'DenyAll');
        };
        add(fwPath, 'Profil du domaine : État du pare-feu', on ? 'Activé (recommandé)' : 'Non configuré', {
          options: [['on', 'Activé (recommandé)'], ['off', 'Non configuré']],
          current: on ? 'on' : 'off',
          apply: (v) => setFw(v === 'on', rules),
        });
        add(fwPath, 'Profil du domaine : Connexions entrantes', on ? 'Bloquer (par défaut)' : 'Non configuré');
        add(fwPath, 'Règles de trafic entrant : groupe « Vente Aurora » (TCP 443, 445, 5985)', rules ? 'Activées' : 'Désactivées', {
          options: [['on', 'Activées'], ['off', 'Désactivées']],
          current: rules ? 'on' : 'off',
          apply: (v) => (on ? setFw(true, v === 'on') : (R.fwRules = v === 'on')),
        });
      }
      if (g.DisplayName === 'GPO-DC') {
        const groups = ['Both', 'Groups'].includes(L.v.audit),
          ds = L.v.audit === 'Both';
        const setAudit = (gm, dsc) => A.set(L, 'audit', gm && dsc ? 'Both' : gm ? 'Groups' : 'Off');
        const opts = [['s', 'Succès'], ['sf', 'Succès et échec'], ['n', 'Non configuré']];
        add([...SEC, 'Configuration avancée de la stratégie d’audit', 'Stratégies d’audit', 'Gestion des comptes'], 'Auditer la gestion des groupes de sécurité', groups ? 'Succès' : 'Non configuré', {
          options: opts,
          current: groups ? 's' : 'n',
          apply: (v) => setAudit(v !== 'n', ds && v !== 'n'),
        });
        add([...SEC, 'Configuration avancée de la stratégie d’audit', 'Stratégies d’audit', 'Accès DS'], 'Auditer les modifications du service d’annuaire', ds ? 'Succès' : 'Non configuré', {
          options: opts,
          current: ds ? 's' : 'n',
          apply: (v) => setAudit(groups || v !== 'n', v !== 'n'),
          note: 'Les événements 5136 n’apparaissent que si la SACL des objets surveillés couvre aussi l’écriture (contrôle « SACL des objets sensibles »).',
        });
      }
      if (g.DisplayName === 'Windows-LAPS') {
        const lp = [...ADM, 'Système', 'LAPS'];
        const backup = regValue(g, A.lapsKey, 'BackupDirectory');
        const enc = regValue(g, A.lapsKey, 'ADPasswordEncryptionEnabled');
        const who = regValue(g, A.lapsKey, 'ADPasswordEncryptionPrincipal');
        add(lp, 'Configurer le répertoire de sauvegarde des mots de passe', backup === 2 ? 'Activé : Active Directory' : backup === 1 ? 'Activé : Microsoft Entra ID' : 'Non configuré', {
          options: [['2', 'Activé : sauvegarder le mot de passe dans Active Directory'], ['1', 'Activé : sauvegarder dans Microsoft Entra ID'], ['none', 'Non configuré']],
          current: backup === undefined ? 'none' : String(backup),
          apply: (v) => writeReg(g, A.lapsKey, 'BackupDirectory', v === 'none' ? (backup === undefined ? null : null) : Number(v)),
        });
        add(lp, 'Activer le chiffrement du mot de passe', enc === 1 ? 'Activé' : enc === 0 ? 'Désactivé' : 'Non configuré', {
          options: [['1', 'Activé'], ['0', 'Désactivé']],
          current: String(enc ?? 0),
          apply: (v) => writeReg(g, A.lapsKey, 'ADPasswordEncryptionEnabled', Number(v)),
        });
        add(lp, 'Configurer les déchiffreurs de mots de passe autorisés', who ? 'Activé : ' + who : 'Non configuré', {
          options: [['AURORA\\Ops-T2', 'Activé : AURORA\\Ops-T2'], ['AURORA\\Domain Admins', 'Activé : AURORA\\Domain Admins']],
          current: who || 'AURORA\\Domain Admins',
          apply: (v) => writeReg(g, A.lapsKey, 'ADPasswordEncryptionPrincipal', v, 'String'),
          note: 'Le déchiffrement suppose aussi le droit de lecture étendu sur l’OU (Set-LapsADReadPasswordPermission).',
        });
        add(lp, 'Paramètres du mot de passe', 'Âge maximal : ' + L.laps.age + ' jours');
        add(lp, 'Configurer la taille de l’historique des mots de passe chiffrés', String(L.laps.history));
      }
      const shown = new Set(['BackupDirectory', 'ADPasswordEncryptionEnabled', 'ADPasswordEncryptionPrincipal', 'AuditReceivingNTLMTraffic', 'RestrictSendingNTLMTraffic']);
      for (const r of g.registry)
        if (!shown.has(r.ValueName))
          add([...ADM, 'Paramètres supplémentaires du registre'], r.Key + '\\' + r.ValueName, r.Type + ' : ' + r.Value, {
            options: [['keep', 'Conserver la valeur'], ['delete', 'Supprimer la valeur']],
            current: 'keep',
            apply: (v) => v === 'delete' && A.registry(L, g.DisplayName, r.Key, r.ValueName, null),
          });
      return out;
    }
    function editSetting(g, s) {
      modal(
        'Propriétés de : ' + s.name,
        `<p><b>${esc(s.name)}</b></p>` +
          `<fieldset><legend>Paramètre de stratégie</legend>${s.edit.options
            .map(([v, label]) => `<label class="ad-check"><input type="radio" name="value" value="${esc(v)}" ${String(v) === String(s.edit.current) ? 'checked' : ''}> ${esc(label)}</label>`)
            .join('')}</fieldset>` +
          (s.edit.note ? note(s.edit.note) : '') +
          `<p class="ad-muted">GPO : ${esc(g.DisplayName)} · ${esc(s.path.join(' › '))}</p>`,
        (f) => {
          s.edit.apply(f.value);
          return { message: s.name + ' : paramètre enregistré dans ' + g.DisplayName + '.' };
        },
        'OK',
      );
    }
    function gpoEditor(g) {
      const settings = gpoSettings(g);
      const paths = [...gpoSkeleton, ...settings.map((s) => s.path)];
      const nodes = new Map();
      for (const p of paths)
        for (let i = 1; i <= p.length; i++) {
          const k = p.slice(0, i).join('›');
          if (!nodes.has(k)) nodes.set(k, { k, l: p[i - 1], parent: p.slice(0, i - 1).join('›'), depth: i - 1 });
        }
      const firstWith = settings.find((s) => s.edit)?.path.join('›') || 'Configuration ordinateur';
      const current = nodes.has(local.gpe) ? local.gpe : firstWith;
      const has = (k) => settings.some((s) => s.path.join('›').startsWith(k));
      const open = new Set(current.split('›').map((_, i, a) => a.slice(0, i + 1).join('›')));
      const kids = (k) => [...nodes.values()].filter((n) => n.parent === k);
      const branch = (n) =>
        `<li><div class="mmc-row${n.k === current ? ' is-sel' : ''}" style="--d:${n.depth}"><span class="mmc-tw">${kids(n.k).length ? (open.has(n.k) || has(n.k) ? '▾' : '▸') : ''}</span><button type="button" class="mmc-node" data-do="pick" data-val="${esc('gpe|' + n.k)}">${icon(n.depth === 0 ? (n.l.includes('utilisateur') ? 'user' : 'computer') : 'folder')}<span>${esc(n.l)}</span></button></div>${(open.has(n.k) || has(n.k)) && kids(n.k).length ? `<ul>${kids(n.k).map(branch).join('')}</ul>` : ''}</li>`;
      const here = settings.filter((s) => s.path.join('›') === current);
      const folders = kids(current);
      const rows = [
        ...folders.map((f) => `<tr><td colspan="2"><span class="ad-name">${icon('folder')}<button type="button" class="ad-link" data-do="pick" data-val="${esc('gpe|' + f.k)}">${esc(f.l)}</button></span></td></tr>`),
        ...here.map((s, i) => {
          const id = String(++counter);
          if (s.edit) commands.set(id, () => editSetting(g, s));
          return `<tr><td><span class="ad-name">${icon('gpo')}${s.edit ? `<button type="button" class="ad-link" data-do="run" data-val="${id}">${esc(s.name)}</button>` : esc(s.name)}</span></td><td>${esc(s.value)}</td></tr>`;
        }),
      ];
      const back = path(2, 'policy', g.DisplayName, 'scope');
      return `<div class="ad-sheet-wrap"><div class="ad-sheet" style="width:min(860px,100%)" role="dialog" aria-label="Éditeur de gestion des stratégies de groupe">
 <div class="ad-sheet-title">${icon('gpmc')}<span>Éditeur de gestion des stratégies de groupe</span>${nav('✕', back).replace('class="ad-link"', 'class="ad-link" aria-label="Fermer" title="Fermer"')}</div>
 <div style="padding:8px 10px 10px"><div class="ad-gpe-title">${icon('gpo')}<span>Stratégie ${esc(g.DisplayName)} [SRV-AD01.aurora.local]</span></div>
 <div class="ad-gpe"><nav aria-label="Arborescence de la GPO"><ul style="list-style:none;margin:0;padding:0">${kids('').map(branch).join('')}</ul></nav>
 <section><div class="ad-scroll ad-lv" style="border:0"><table><thead><tr><th scope="col">${here.length ? 'Stratégie' : 'Nom'}</th><th scope="col">${here.length ? 'Paramètre de stratégie' : ''}</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="2" class="ad-muted">Aucun élément à afficher dans cet affichage.</td></tr>'}</tbody></table></div></section></div>
 <p class="ad-muted" style="margin:6px 0 0">Sélectionne un nœud dans l’arborescence, puis le nom d’une stratégie pour ouvrir ses propriétés.</p></div></div></div>`;
    }
    function gpoReport(g) {
      const settings = gpoSettings(g).filter((s) => !/Non configuré|Non défini|pas défini|Désactivées/.test(s.value));
      const links = A.links(L).filter((x) => x.DisplayName === g.DisplayName);
      const groups = new Map();
      for (const s of settings) {
        const k = s.path.slice(2).join('/');
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(s);
      }
      return `<div class="ad-report"><h3>${esc(g.DisplayName)}</h3><p class="ad-muted">Données collectées le : 15/12/2026 09:12:04</p>
 <h5>Général</h5>${facts({ Domaine: 'aurora.local', Propriétaire: g.Owner, 'ID unique': '{' + g.Id.toUpperCase() + '}', 'État GPO': g.GpoStatus === 'AllSettingsEnabled' ? 'Activé' : g.GpoStatus })}
 <h5>Liens</h5>${links.length ? table(links.map((x) => ({ Emplacement: x.Target === A.root ? 'aurora.local' : 'aurora.local/' + A.lineage(L, x.Target).slice(1).join('/'), Appliqué: x.Enforced ? 'Oui' : 'Non', 'État du lien': x.Enabled ? 'Activé' : 'Désactivé' }))) : '<p class="ad-muted">Cet objet GPO n’est lié à aucun site, domaine ou unité d’organisation.</p>'}
 <h5>Filtrage de sécurité</h5><p>${esc(A.permissions(L, g.DisplayName).filter((x) => x.Permission === 'GpoApply').map((x) => (x.Trustee === 'Authenticated Users' ? 'NT AUTHORITY\\Utilisateurs authentifiés' : 'AURORA\\' + x.Trustee)).join(', ') || '(aucun)')}</p>
 <h5>Configuration ordinateur (activée)</h5>${groups.size ? [...groups].map(([k, list]) => `<h6>${esc(k.replace(/\//g, ' / '))}</h6>${table(list.map((s) => ({ Stratégie: s.name, Paramètre: s.value })))}`).join('') : '<p class="ad-muted">Aucun paramètre défini.</p>'}
 <h5>Configuration utilisateur (activée)</h5><p class="ad-muted">Aucun paramètre défini.</p></div>`;
    }
    function gpmc() {
      const section = parts[1] || 'unit';
      if (section === 'policy') return policyDetail(A.policy(L, parts[2]));
      if (section === 'result') return resultant(parts[2] || 'PC-TEST');
      if (section === 'profiles') return controls(2);
      const add = (target) =>
        modal(
          target ? 'Nouvel objet GPO (lié à ' + (target === A.root ? 'aurora.local' : target) + ')' : 'Nouvel objet GPO',
          input('name', 'Nom :', '', 'text', 'required maxlength="64"') +
            input('description', 'Commentaire :') +
            `<label><span>GPO Starter source :</span><select disabled><option>(aucun)</option></select></label>`,
          (f) => {
            const item = A.addPolicy(L, f.name.trim(), f.description);
            if (target) A.linkPolicy(L, item.DisplayName, target, 'new', { Enabled: true, Enforced: false });
            return { route: path(2, 'policy', item.DisplayName, 'scope') };
          },
          'OK',
        );
      if (section === 'backups') {
        const rows = L.policy.backups.slice().reverse();
        aside('Sauvegardes', [nav('Objets de stratégie de groupe', 2, 'policies')]);
        return panel(
          'Gérer les sauvegardes',
          `<p class="ad-muted">Emplacement de sauvegarde : C:\\Users\\adm-ql01</p>` +
            table(rows, [
              ['DisplayName', 'Nom', (r) => showGpo(r.DisplayName)],
              ['Version', 'Version'],
              ['Comment', 'Description'],
              ['BackupId', 'ID de sauvegarde'],
              [
                '',
                '',
                (r) =>
                  bind('Restaurer', () =>
                    confirm('Gérer les sauvegardes', 'Restaurer ' + r.DisplayName + ' à partir de la sauvegarde « ' + r.Comment + ' » ?', () => A.restorePolicy(L, r.BackupId), 'OK'),
                  ),
              ],
            ]) +
            note('Une sauvegarde contient les paramètres de la GPO. Les liaisons et les permissions de liaison des OU ne sont pas restaurées.'),
        );
      }
      if (section === 'policies') {
        aside('Objets de stratégie de groupe', [bind('Nouveau', () => add(), 'act'), nav('Gérer les sauvegardes…', 2, 'backups')]);
        return browser(
          'policies',
          A.policyRows(L).map((x) => ({ ...x, State: x.GpoStatus === 'AllSettingsEnabled' ? 'Activé' : x.GpoStatus === 'AllSettingsDisabled' ? 'Tous les paramètres désactivés' : 'Partiellement désactivé' })),
          [
            ['DisplayName', 'Nom', (r) => `<span class="ad-name">${icon('gpo')}${showGpo(r.DisplayName)}</span>`],
            ['State', 'État GPO'],
            ['', 'Filtre WMI', () => '(aucun)'],
            ['Version', 'Version'],
            ['Owner', 'Propriétaire'],
          ],
          { size: 40 },
        );
      }
      if (!parts[1]) {
        aside('Forêt : aurora.local', [bind('Rechercher…', () => go('2/policies'), 'act')]);
        return table(
          [
            { n: 'Domaines', i: 'folder', r: path(2, 'unit', A.root) },
            { n: 'Sites', i: 'folder', r: '' },
            { n: 'Modélisation de stratégie de groupe', i: 'rsop', r: '' },
            { n: 'Résultats de stratégie de groupe', i: 'rsop', r: '2/result' },
          ],
          [['n', 'Nom', (r) => `<span class="ad-name">${icon(r.i)}${r.r ? button('nav', r.r, r.n, 'link') : esc(r.n)}</span>`]],
        );
      }
      const unit = A.unit(L, parts[2] || A.root);
      const tab = parts[3] || 'linked';
      const rows = A.inheritance(L, unit);
      const blocked = L.policy.blocked.includes(unit);
      aside(unit === A.root ? 'aurora.local' : unit, [
        bind('Créer un objet GPO dans ce domaine, et le lier ici…', () => add(unit), 'act'),
        bind('Lier un objet de stratégie de groupe existant…', () => linkEditor(null, unit), 'act'),
        unit !== A.root
          ? bind((blocked ? '✓ ' : '') + 'Bloquer l’héritage', () =>
              confirm('Bloquer l’héritage', blocked ? 'Autoriser à nouveau les liens des conteneurs parents sur ' + unit + ' ?' : 'Les liaisons non appliquées des conteneurs parents seront ignorées sur ' + unit + '. Continuer ?', () => A.block(L, unit, !blocked), 'OK'), 'act')
          : '',
        bind('Mise à jour de la stratégie de groupe…', () =>
          confirm('Forcer la mise à jour de la stratégie de groupe', 'Les ordinateurs de ' + unit + ' et de ses sous-unités recevront une tâche gpupdate /force dans les 10 minutes.', () => {
            for (const h of A.computers(L).filter((x) => A.lineage(L, x.OU).includes(unit))) {
              L.policy.refresh.push({ Computer: h.Name, Delay: 10, Sequence: L.rev + 1 });
              A.record(L, h.Name, '—', 'GPUpdate · 10 min');
            }
          }, 'Oui'), 'act'),
        nav('Résultats de stratégie de groupe…', 2, 'result', 'PC-TEST'),
      ]);
      const bar = tabs([2, 'unit', unit], { linked: 'Objets de stratégie de groupe liés', inherit: 'Héritage de stratégie de groupe', delegation: 'Délégation' }, tab);
      if (tab === 'inherit')
        return (
          bar +
          (blocked ? note('Cette unité d’organisation bloque l’héritage : seules les liaisons appliquées des parents sont prises en compte.', 'attention') : '') +
          table(
            rows.map((r, i) => ({ ...r, Priority: i + 1 })),
            [
              ['Priority', 'Priorité'],
              ['DisplayName', 'Objet de stratégie de groupe', (r) => `<span class="ad-name">${icon('gpo')}${showGpo(r.DisplayName)}</span>`],
              ['Target', 'Emplacement', (r) => esc(r.Target === A.root ? 'aurora.local' : r.Target)],
              ['', 'État GPO', (r) => (r.Blocked ? status(false, 'Bloquée') : r.Enabled ? 'Activé' : status(false, 'Lien désactivé'))],
              ['', 'Filtre WMI', () => 'Aucun'],
            ],
          ) +
          hint('La priorité 1 l’emporte. Le résultat final dépend ensuite du filtrage de sécurité de chaque GPO.')
        );
      if (tab === 'delegation') {
        const chain = A.lineage(L, unit);
        return (
          bar +
          `<p class="ad-muted">Les groupes et utilisateurs suivants disposent de l’autorisation spécifiée pour ce conteneur :</p>` +
          table(
            [
              { Trustee: 'Domain Admins', Right: 'Modifier les paramètres, supprimer, modifier la sécurité', Inherited: 'Non' },
              { Trustee: 'SYSTEM', Right: 'Modifier les paramètres, supprimer, modifier la sécurité', Inherited: 'Non' },
              ...A.acl(L)
                .filter((x) => chain.includes(x.Target))
                .map((x) => ({ Trustee: x.Trustee, Right: rightLabels[x.Right] || x.Right, Inherited: x.Target === unit ? 'Non' : 'Oui' })),
            ],
            [
              ['Trustee', 'Nom'],
              ['Right', 'Paramètre'],
              ['Inherited', 'Hérité'],
            ],
          ) +
          actions(nav('Ouvrir les délégations de l’annuaire', 3, 'unit', unit))
        );
      }
      return (
        bar +
        linkTable(rows.filter((x) => !x.Inherited)) +
        hint('Ordre des liens : 1 est traité en dernier et l’emporte sur les autres liens de ce conteneur.')
      );
    }
    function policyDetail(g) {
      const name = g.DisplayName,
        tab = parts[3] || 'scope';
      const links = A.links(L).filter((x) => x.DisplayName === name);
      const backup = () =>
        modal(
          'Sauvegarder l’objet de stratégie de groupe',
          input('comment', 'Description :', '', 'text', 'required') + `<p class="ad-muted">Emplacement : C:\\Users\\adm-ql01</p>`,
          (f) => {
            A.backupPolicy(L, name, 'C:\\Users\\adm-ql01', f.comment);
            return { route: path(2, 'backups') };
          },
          'Sauvegarder',
        );
      const state = () =>
        modal(
          'État GPO · ' + name,
          select('state', 'État GPO :', [
            ['AllSettingsEnabled', 'Activé'],
            ['UserSettingsDisabled', 'Paramètres de configuration utilisateur désactivés'],
            ['ComputerSettingsDisabled', 'Paramètres de configuration ordinateur désactivés'],
            ['AllSettingsDisabled', 'Tous les paramètres désactivés'],
          ], g.GpoStatus) + input('description', 'Commentaire :', g.Description),
          (f) => {
            A.change(L, name, g, { Description: f.description, GpoStatus: f.state, version: g.version + 1 }, 5136);
          },
          'OK',
        );
      aside(name, [
        nav('Modifier…', 2, 'policy', name, 'edit'),
        bind('État GPO…', state, 'act'),
        bind('Sauvegarder…', backup, 'act'),
        bind('Lier à une unité d’organisation…', () => linkEditor(null, 'Pilote', name), 'act'),
        bind('Enregistrer le rapport…', () => commit(() => A.saveReport(L, 'gpo-' + name.toLowerCase(), gpoSettings(g).map((s) => ({ Chemin: s.path.join('/'), Stratégie: s.name, Paramètre: s.value }))), (f) => 'Rapport enregistré dans ' + f), 'act'),
      ]);
      const bar = tabs([2, 'policy', name], { scope: 'Étendue', detail: 'Détails', settings: 'Paramètres', permissions: 'Délégation' }, tab === 'edit' ? 'settings' : tab);
      if (tab === 'detail')
        return (
          bar +
          `<div class="ad-panel" style="margin-top:10px">${facts({
            Domaine: 'aurora.local',
            Propriétaire: g.Owner,
            'Créé le': '12/03/2025 09:14:02',
            'Modifié le': '15/12/2026 08:' + String(10 + (g.version % 50)).padStart(2, '0') + ':41',
            'Version utilisateur': '0 (AD), 0 (SYSVOL)',
            'Version ordinateur': g.version + ' (AD), ' + g.version + ' (SYSVOL)',
            'ID unique': '{' + g.Id.toUpperCase() + '}',
            'État GPO': g.GpoStatus,
            Commentaire: g.Description,
          })}${actions(bind('Modifier l’état et le commentaire…', state))}</div>`
        );
      if (tab === 'permissions') return bar + permissionPanel(g, false);
      if (tab === 'settings' || tab === 'edit')
        return bar + gpoReport(g) + actions(nav('Modifier…', 2, 'policy', name, 'edit')) + (tab === 'edit' ? gpoEditor(g) : '');
      return (
        bar +
        panel(
          'Liaisons',
          `<p class="ad-muted">Afficher les liaisons à cet emplacement : aurora.local</p>` +
            table(
              links.map((x) => ({ ...x, Path: x.Target === A.root ? 'aurora.local' : 'aurora.local/' + A.lineage(L, x.Target).slice(1).join('/') })),
              [
                ['Target', 'Emplacement', (r) => nav(r.Target === A.root ? 'aurora.local' : r.Target, 2, 'unit', r.Target)],
                ['Enforced', 'Appliqué', (r) => (r.Enforced ? 'Oui' : 'Non')],
                ['Enabled', 'Lien activé', (r) => (r.Enabled ? 'Oui' : 'Non')],
                ['Path', 'Chemin d’accès'],
                ['', '', (r) => actions(bind('Modifier…', () => linkEditor(r)), bind('Supprimer le lien', () => confirm('Gestion de stratégie de groupe', 'Voulez-vous supprimer ce lien ? La GPO elle-même ne sera pas supprimée.', () => A.linkPolicy(L, r.DisplayName, r.Target, 'remove'), 'OK')))],
              ],
            ),
        ) +
        permissionPanel(g, true) +
        panel('Filtrage WMI', `<p>Cet objet GPO est lié au filtre WMI suivant :</p><select disabled><option>&lt;aucun&gt;</option></select>`)
      );
    }
    const gpPerm = {
      GpoApply: 'Lecture (à partir du filtrage de sécurité)',
      GpoRead: 'Lecture',
      GpoEdit: 'Modifier les paramètres',
      GpoEditDeleteModifySecurity: 'Modifier les paramètres, supprimer, modifier la sécurité',
      None: 'Aucune',
    };
    const trusteeLabel = (t) => (t === 'Authenticated Users' ? 'Utilisateurs authentifiés' : 'AURORA\\' + t);
    function permissionPanel(g, filterOnly) {
      const name = g.DisplayName;
      const rows = A.permissions(L, name).filter((x) => !filterOnly || x.Permission === 'GpoApply');
      function editPermission(row) {
        const fixed = name === 'GPO-DC' && row?.Trustee === 'Support';
        const levels = fixed ? ['GpoRead', 'GpoEdit'] : filterOnly ? ['GpoApply', 'None'] : ['GpoApply', 'GpoRead', 'None'];
        const principals = ['Authenticated Users', ...groupChoices(L), ...machineChoices(L)];
        modal(
          filterOnly ? 'Filtrage de sécurité · ' + name : 'Ajouter un groupe ou un utilisateur · ' + name,
          (row ? facts({ 'Groupe ou utilisateur': trusteeLabel(row.Trustee) }) : select('principal', 'Entrez le nom de l’objet à sélectionner :', principals.map((p) => [p, trusteeLabel(p)]))) +
            select('level', 'Autorisations :', levels.map((l) => [l, gpPerm[l]]), row?.Permission) +
            note('« Lecture (à partir du filtrage de sécurité) » combine Lecture et Appliquer la stratégie de groupe. « Aucune » retire l’entrée.'),
          (f) => {
            A.setPermission(L, name, row?.Trustee || f.principal, f.level, true);
          },
          'OK',
        );
      }
      return panel(
        filterOnly ? 'Filtrage de sécurité' : 'Délégation',
        `<p class="ad-muted">${filterOnly ? 'Les paramètres de cet objet GPO s’appliquent uniquement aux groupes, utilisateurs et ordinateurs suivants :' : 'Les groupes et utilisateurs suivants disposent de l’autorisation spécifiée pour cet objet GPO :'}</p>` +
          table(rows, [
            ['Trustee', 'Nom', (r) => `<span class="ad-name">${icon('group')}${esc(trusteeLabel(r.Trustee))}</span>`],
            ...(filterOnly ? [] : [['Permission', 'Paramètres autorisés', (r) => esc(gpPerm[r.Permission] || r.Permission)], ['', 'Hérité', () => 'Non']]),
            ['', '', (r) => (r.Trustee === 'Domain Admins' ? '' : bind(filterOnly ? 'Supprimer' : 'Propriétés…', () => editPermission(r)))],
          ]) +
          actions(bind('Ajouter…', () => editPermission())),
      );
    }
    function linkEditor(link, target, name) {
      const fixed = link?.DisplayName || name;
      const unit = link?.Target || target;
      const count = A.links(L).filter((x) => x.Target === unit).length;
      modal(
        link ? 'Modifier la liaison' : 'Lier une stratégie',
        (fixed
          ? facts({ GPO: fixed })
          : select(
              'name',
              'Objet GPO',
              A.policyRows(L).map((x) => x.DisplayName),
            )) +
          (link
            ? facts({ Cible: unit })
            : select('target', 'Cible', unitChoices(L), unit)) +
          number(
            'order',
            'Ordre de liaison',
            link?.Order || 1,
            1,
            link ? count : L.policy.items.length,
          ) +
          check('enabled', 'Liaison activée', link?.Enabled ?? true) +
          check('enforced', 'Lien imposé', link?.Enforced) +
          note(
            'À un même niveau, l’ordre 1 a priorité. Un lien imposé traverse un blocage d’héritage. Vérifie la cible avant validation.',
          ),
        (f) => {
          const destination = f.target || unit;
          A.linkPolicy(L, fixed || f.name, destination, link ? 'set' : 'new', {
            Order: f.order,
            Enabled: !!f.enabled,
            Enforced: !!f.enforced,
          });
          return { route: path(2, 'unit', destination) };
        },
        link ? 'Appliquer' : 'Lier',
      );
    }
    function linkTable(rows) {
      return table(rows, [
        ['Order', 'Ordre des liens'],
        ['DisplayName', 'Objet de stratégie de groupe', (r) => `<span class="ad-name">${icon(r.Enabled ? 'link' : 'linkoff')}${showGpo(r.DisplayName)}</span>`],
        ['Enforced', 'Appliqué', (r) => (r.Enforced ? 'Oui' : 'Non')],
        ['Enabled', 'Lien activé', (r) => (r.Enabled ? 'Oui' : 'Non')],
        ['', 'État GPO', (r) => esc(A.policy(L, r.DisplayName).GpoStatus === 'AllSettingsEnabled' ? 'Activé' : 'Partiellement désactivé')],
        [
          '',
          '',
          (r) =>
            actions(
              bind('Modifier…', () => linkEditor(r)),
              bind('Supprimer', () =>
                confirm(
                  'Gestion de stratégie de groupe',
                  'Voulez-vous supprimer le lien de ' + r.DisplayName + ' sur ' + (r.Target === A.root ? 'aurora.local' : r.Target) + ' ? La GPO reste disponible dans le domaine.',
                  () => A.linkPolicy(L, r.DisplayName, r.Target, 'remove'),
                  'OK',
                ),
              ),
            ),
        ],
      ]);
    }
    function resultant(name) {
      const { host, links, settings } = A.rsop(L, name);
      const applied = links.filter((x) => x.Applied);
      const refresh = L.policy.refresh.filter((x) => x.Computer === name).at(-1);
      const run = () =>
        commit(() => {
          A.record(L, name, '—', 'GPUpdate · 0 min');
          L.policy.refresh.push({ Computer: name, Delay: 0, Sequence: L.rev });
        }, 'Actualisation demandée sur ' + name);
      return (
        `<form class="ad-inline" data-form="result">${select('machine', 'Ordinateur cible', machineChoices(L), name)}<button type="submit">Calculer</button></form>` +
        actions(
          showObject(name),
          showOu(host.OU),
          bind('Actualiser la stratégie', run),
          report('rsop-' + name, settings),
        ) +
        metrics({
          'GPO appliquées': applied.length,
          Écartées: links.length - applied.length,
          'Paramètres gagnants': settings.length,
        }) +
        note(
          'Simulation de stratégie ordinateur. Les filtres WMI, la boucle de rappel utilisateur et les délais de réplication sont hors périmètre.',
        ) +
        (refresh
          ? hint(
              'Dernière demande de traitement · événement ' +
                refresh.Sequence +
                ' · délai maximal ' +
                refresh.Delay +
                ' min',
            )
          : '') +
        panel(
          'Stratégies examinées',
          table(links, [
            ['DisplayName', 'Stratégie', (r) => showGpo(r.DisplayName)],
            ['Target', 'Origine'],
            ['Reason', 'Décision', (r) => status(r.Applied, r.Reason)],
            ['Winning', 'Réglages retenus'],
          ]),
        ) +
        panel(
          'Résultat effectif',
          table(settings, [
            ['Setting', 'Paramètre'],
            ['Value', 'Valeur'],
            ['GPO', 'GPO gagnante', (r) => showGpo(r.GPO, 'settings')],
          ]),
        ) +
        disclosure(
          'Rapport PowerShell',
          code(
            'Get-GPResultantSetOfPolicy -Computer ' +
              name +
              ' -ReportType Html -Path resultat.html',
          ),
        )
      );
    }
    function ca() {
      const section = parts[1] || 'templates';
      const menu = {
        templates: 'Modèles',
        requests: 'Demandes',
        issued: 'Certificats délivrés',
      };
      const header = '';
      void menu;
      aside('Aurora-CA01', [
        requestButton().replace('class="ad-primary"', 'class="ad-act"'),
        nav('Certificats délivrés', 4, 'issued'),
        nav('Demandes en attente', 4, 'requests'),
        nav('Modèles de certificats', 4, 'templates'),
      ]);
      if (section === 'requests') {
        const rows = L.ca.requests.slice().reverse();
        const decide = (row, approve) =>
          confirm(
            'Demande ' + row.ID,
            approve
              ? 'Confirme la vérification du sujet et des usages avant l’émission.'
              : 'La demande sera classée comme refusée.',
            () => A.decideNps(L, row.ID, approve),
          );
        return (
          header +
          panel(
            'Demandes de renouvellement',
            table(rows, [
              ['ID', 'ID de la demande'],
              ['', 'Nom du demandeur', () => 'AURORA\\SRV-NPS01$'],
              ['Subject', 'Nom commun émis'],
              ['Template', 'Modèle de certificat'],
              ['Version', 'Révision du modèle'],
              ['Status', 'Code d’état de la demande'],
              [
                '',
                'Décision',
                (r) =>
                  r.Status === 'Pending'
                    ? actions(
                        bind('Approuver', () => decide(r, true)),
                        bind('Refuser', () => decide(r, false)),
                      )
                    : esc(r.Serial || '—'),
              ],
            ]),
            requestButton(),
          ) +
          note(
            'Les demandes de test ne comportent aucune signature d’agent d’inscription. Une règle de signature bloque donc leur approbation.',
          )
        );
      }
      if (section === 'issued') {
        const rows = L.ca.issued.slice().reverse();
        const revoke = (r) =>
          modal(
            'Révoquer ' + r.Serial,
            facts({ Sujet: r.Subject, Expiration: r.Expires }) +
              select('reason', 'Motif', [
                ['Superseded', 'Remplacement'],
                ['CessationOfOperation', 'Fin de service'],
                ['KeyCompromise', 'Compromission de clé'],
              ]) +
              note(
                'Vérifie le déploiement du remplacement. La diffusion des listes de révocation et les caches clients ne sont pas simulés.',
                'attention',
              ),
            (f) => {
              A.revoke(L, r.Serial, f.reason);
            },
            'Révoquer',
          );
        return (
          header +
          panel(
            'Certificats · SRV-CA01',
            table(rows, [
              ['Serial', 'Numéro de série'],
              ['Template', 'Modèle de certificat', (r) => nav(r.Template, 4, 'template', r.Template, 'general')],
              ['Subject', 'Nom commun émis'],
              ['Usage', 'Stratégies d’application', (r) => esc(ekuLabel(r.Usage))],
              ['Issued', 'Date d’effet du certificat'],
              ['Expires', 'Date d’expiration du certificat'],
              [
                'Status',
                'État',
                (r) => verdict(r.Status === 'Valid', 'Valide', 'Révoqué'),
              ],
              [
                '',
                'Gestion',
                (r) =>
                  r.Status === 'Valid'
                    ? bind('Révoquer', () => revoke(r))
                    : esc(r.Reason),
              ],
            ]),
            report('certificats', rows),
          ) +
          note(
            'Relis l’usage des certificats déjà délivrés après un changement de modèle. L’émission de remplacement laisse l’ancien certificat valide jusqu’à révocation ou expiration.',
          )
        );
      }
      const reviews = L.ca.templates.map((t) => A.templateReview(L, t.Name));
      const sheet = section === 'template' ? templateDetail(parts[2], parts[3] || 'general') : '';
      return (
        table(reviews, [
          ['', 'Nom', (r) => `<span class="ad-name">${icon('ca')}${nav(r.item.Name, 4, 'template', r.item.Name, 'general')}</span>`],
          ['', 'Rôle prévu', (r) => esc(ekuLabel(r.item.Usage))],
          ['', 'Publication', (r) => (r.item.Published ? 'Publié sur Aurora-CA01' : 'Non publié')],
          ['', 'Analyse Aurora', (r) => [r.esc1 ? 'ESC1' : '', r.esc4 ? 'ESC4' : ''].filter(Boolean).map((x) => status(false, x)).join(' ') || status(true, 'Aucun indicateur')],
        ]) +
        hint('Double-clique ou sélectionne un modèle pour ouvrir ses propriétés. La colonne Analyse Aurora signale les combinaisons ESC1 et ESC4 du laboratoire ; ce n’est ni un inventaire exhaustif ni une preuve de compromission.') +
        controls(4) +
        sheet
      );
    }
    const ekuLabel = (u) =>
      ({ Server: 'Authentification du serveur', Client: 'Authentification du client', Mixed: 'Authentification du serveur, Authentification du client' })[u] || u;
    function requestButton() {
      return bind(
        'Tester le renouvellement NPS',
        () =>
          modal(
            'Renouvellement NPS',
            facts({
              Serveur: 'SRV-NPS01.aurora.local',
              Modèle: 'Aurora-NPS',
              Usage: 'Authentification serveur',
            }) +
              note(
                'Une demande locale vérifie le profil retenu puis suit le circuit d’approbation du modèle.',
              ),
            () => {
              A.requestNps(L);
              return { route: path(4, 'requests') };
            },
            'Soumettre',
          ),
        'primary',
      );
    }
    function templateDetail(name, tab) {
      const review = A.templateReview(L, name),
        t = review.item;
      const nps = name === 'Aurora-NPS';
      const menu = { general: 'Général', issuance: 'Émission requise', subject: 'Nom du sujet', extensions: 'Extensions', security: 'Sécurité', risk: 'Analyse ESC (Aurora)' };
      if (!Object.hasOwn(menu, tab)) tab = 'general';
      const back = '4/templates';
      const R = A.realState(L);
      const ro = (label, value) => `<label><span>${esc(label)}</span><input value="${esc(value ?? '')}" readonly></label>`;
      const dis = nps ? '' : 'disabled';
      let body = '',
        editable = nps || ['general', 'issuance'].includes(tab);
      if (tab === 'general')
        body = `<div class="ad-form-grid">${ro('Nom complet du modèle :', name)}${ro('Nom du modèle :', name.replace('-', ''))}<label><span>Période de validité (jours) :</span><input name="validity" type="number" min="30" max="730" value="${t.Validity}"></label><label><span>Période de renouvellement (jours) :</span><input name="renewal" type="number" min="1" max="729" value="${t.Renewal}"></label></div><hr>
 <label class="ad-check"><input type="checkbox" name="published" ${t.Published ? 'checked' : ''}> Publier le certificat dans Active Directory (Aurora-CA01)</label><p class="ad-muted">Révision du modèle : ${t.Version}</p>`;
      else if (tab === 'issuance')
        body = `<label class="ad-check"><input type="checkbox" name="approval" ${t.Approval ? 'checked' : ''}> Approbation du gestionnaire de certificats de l’autorité de certification</label><hr><label><span>Ce nombre de signatures autorisées :</span><input name="signatures" type="number" min="0" max="2" value="${t.Signatures}"></label><p class="ad-muted">Une signature autorisée impose qu’un agent d’inscription contresigne chaque demande.</p>`;
      else if (tab === 'subject')
        body = `<label class="ad-check"><input type="radio" name="subject" value="Request" ${t.Subject === 'Request' ? 'checked' : ''} ${dis}> Fournir dans la demande</label>
 <p class="ad-muted" style="margin-left:22px">Utiliser les informations de l’objet des certificats existants pour les demandes de renouvellement d’inscription automatique.</p>
 <label class="ad-check"><input type="radio" name="subject" value="Directory" ${t.Subject === 'Directory' ? 'checked' : ''} ${dis}> Construire à partir de ces informations Active Directory</label>
 <div style="margin-left:22px"><label><span>Format du nom du sujet :</span><select ${t.Subject === 'Directory' ? '' : 'disabled'}><option>Nom DNS</option><option>Nom commun</option></select></label><p>Inclure ces informations dans un autre nom de l’objet :</p><label class="ad-check"><input type="checkbox" checked disabled> Nom DNS</label></div>` +
          (t.Subject === 'Request' ? note('Avec « Fournir dans la demande », le demandeur choisit librement le sujet et les autres noms du certificat.', 'attention') : '');
      else if (tab === 'extensions') {
        const server = ['Server', 'Mixed'].includes(t.Usage),
          client = ['Client', 'Mixed'].includes(t.Usage);
        body = `<p>Extensions incluses dans ce modèle :</p><div class="ad-optlist">${['Stratégies d’application', 'Contraintes de base', 'Informations sur le modèle de certificat', 'Stratégies d’émission', 'Utilisation de la clé'].map((x, i) => `<span${i ? '' : ' class="is-on"'}>${icon('ca')} ${esc(x)}</span>`).join('')}</div>
 <fieldset><legend>Description des stratégies d’application</legend><label class="ad-check"><input type="checkbox" name="server" ${server ? 'checked' : ''} ${dis}> Authentification du serveur (1.3.6.1.5.5.7.3.1)</label><label class="ad-check"><input type="checkbox" name="client" ${client ? 'checked' : ''} ${dis}> Authentification du client (1.3.6.1.5.5.7.3.2)</label></fieldset>`;
      } else if (tab === 'security') {
        const enrollAll = t.Enrollment === 'All';
        const rows = nps
          ? [
              ['Utilisateurs authentifiés', true, false, false, ''],
              ['Domain Admins', true, true, true, ''],
              ['Enterprise Admins', true, true, true, ''],
              ['Admins-PKI', true, true, false, ''],
              ['Support', true, t.Editor === 'Support', false, 'write'],
              ['Domain Users', true, false, enrollAll && !(R.enrollRemoved || []).includes('Domain Users'), 'du'],
              ['Domain Computers', true, false, enrollAll && !(R.enrollRemoved || []).includes('Domain Computers'), 'dc'],
              ['SRV-NPS01$', true, false, t.Enrollment === 'NPS' || !!R.nps, 'nps'],
            ]
          : [
              ['Utilisateurs authentifiés', true, false, false, ''],
              ['Domain Admins', true, true, true, ''],
              [t.Enrollment, true, false, true, ''],
            ];
        const box = (name, on, key) =>
          key ? `<input type="checkbox" name="${key}" ${on ? 'checked' : ''} aria-label="${esc(name)}">` : on ? '✔' : '';
        body = `<div class="ad-scroll ad-perm"><table><thead><tr><th scope="col">Noms de groupes ou d’utilisateurs</th><th scope="col">Lecture</th><th scope="col">Écriture</th><th scope="col">Inscrire</th></tr></thead><tbody>${rows
          .map(([who, read, write, enroll, key]) => `<tr><td><span class="ad-name">${icon(who.endsWith('$') ? 'computer' : 'group')}${esc(who === 'Utilisateurs authentifiés' ? who : 'AURORA\\' + who)}</span></td><td>${read ? '✔' : ''}</td><td>${key === 'write' ? box(who + ' : Écriture', write, 'write') : write ? '✔' : ''}</td><td>${['du', 'dc', 'nps'].includes(key) ? box(who + ' : Inscrire', enroll, key) : enroll ? '✔' : ''}</td></tr>`)
          .join('')}</tbody></table></div><p class="ad-muted">L’écriture sur un modèle permet d’en changer les règles d’émission pour les demandes futures (ESC4). L’inscription permet de présenter une demande dans les limites du modèle.</p>`;
      } else {
        editable = false;
        body =
          `<h4>ESC1 · conditions réunies sur le modèle</h4>` +
          review.exposure.map((x) => `<div class="ad-test">${status(!x.present, x.present ? 'Présent' : 'Absent')}<span>${esc(x.label)}</span></div>`).join('') +
          `<h4 style="margin-top:10px">ESC4 · contrôle du modèle</h4><div class="ad-test">${verdict(!review.esc4)}<span>Équipe autorisée à modifier le modèle : ${esc(t.Editor)}</span></div>` +
          hint('L’indicateur ESC1 se déclenche quand toutes les conditions sont réunies. Un facteur isolé ne suffit pas à conclure.');
      }
      return `<div class="ad-sheet-wrap"><form class="ad-sheet" role="dialog" aria-label="Propriétés de ${esc(name)}" data-form="tpl" data-name="${esc(name)}" data-tab="${tab}">
 <div class="ad-sheet-title">${icon('ca')}<span>Propriétés de ${esc(name)}</span>${nav('✕', back).replace('class="ad-link"', 'class="ad-link" aria-label="Fermer" title="Fermer"')}</div>
 <div class="ad-tabs" role="tablist">${Object.entries(menu).map(([id, text]) => button('nav', path(4, 'template', name, id), text, id === tab ? 'active' : 'tab')).join('')}</div>
 <div class="ad-sheet-body">${body}</div>
 <div class="ad-sheet-foot"><button type="submit" class="ad-primary" value="ok">OK</button>${nav('Annuler', back).replace('class="ad-link"', 'class="ad-btn"')}<button type="submit" class="ad-btn" value="apply" ${editable ? '' : 'disabled'}>Appliquer</button></div></form></div>`;
    }
    function applyTemplate(form, close) {
      const name = form.dataset.name,
        tab = form.dataset.tab,
        f = Object.fromEntries(new FormData(form)),
        t = A.templateReview(L, name).item,
        R = A.realState(L);
      if (tab === 'general' || tab === 'issuance') {
        const values = tab === 'general'
          ? { Published: !!f.published, Validity: f.validity, Renewal: f.renewal }
          : { Approval: !!f.approval, Signatures: f.signatures };
        const changed = Object.entries(values).some(([k, v]) => String(v) !== String(t[k]));
        if (changed) A.editTemplate(L, name, values);
      } else if (name === 'Aurora-NPS' && tab === 'subject' && f.subject) A.set(L, 'subject', f.subject);
      else if (name === 'Aurora-NPS' && tab === 'extensions') {
        if (!f.server) throw Error('Le modèle NPS doit conserver l’authentification du serveur : les clients 802.1X vérifient cet usage.');
        A.set(L, 'eku', f.client ? 'Mixed' : 'Server');
      } else if (name === 'Aurora-NPS' && tab === 'security') {
        if (!f.du && !f.dc && !f.nps) throw Error('Aucun principal ne pourrait plus s’inscrire : le renouvellement de SRV-NPS01 échouerait.');
        A.set(L, 'caedit', f.write ? 'Support' : 'PKI');
        R.nps = !!f.nps;
        R.enrollRemoved = [!f.du && 'Domain Users', !f.dc && 'Domain Computers'].filter(Boolean);
        A.set(L, 'enroll', !f.du && !f.dc ? 'NPS' : 'All');
      }
      if (close) go('4/templates');
      else {
        paint();
        ctx.changed();
      }
      feedback('Modèle ' + name + ' enregistré.');
    }
    function collection() {
      const rows = A.sourceSummary(L),
        section = parts[1] || 'sources';
      const bar = noTabs(
            [5],
        {
          sources: 'Sources WEF',
          tests: 'Recette',
          settings: 'Conservation',
          controls: 'Stratégies',
        },
        section,
      );
      const test = (dc) =>
        bind('Tester ' + dc, () =>
          commit(
            () => A.testCollection(L, dc),
            (x) =>
              'Événement témoin ' +
              x.RecordId +
              ' · ' +
              (x.Received ? 'copie reçue' : 'copie absente'),
            path(5, 'tests'),
          ),
        );
      if (section === 'controls') return bar + controls(5);
      if (section === 'tests') {
        const tests = L.collection.tests.slice().reverse();
        return (
          bar +
          actions(...rows.map((x) => test(x.DC)), report('recette-wef', tests)) +
          panel(
            'Sondes de bout en bout',
            table(tests, [
              ['RecordId', 'Enregistrement'],
              ['DC', 'Source'],
              ['Local', 'Groupe'],
              ['Details', 'Détail AD'],
              ['Received', 'WEF'],
              ['Archived', 'Archive'],
              ['Correlated', 'Corrélation'],
              ['Window', 'Fenêtre (min)'],
            ]),
          ) +
          note(
            'Chaque sonde conserve le résultat au moment du test. Relance les deux sondes après une modification.',
          ) +
          (tests.length
            ? panel(
                'Dernier contrôle · ' + tests[0].DC,
                steps(
                  [
                    ['Génération locale', tests[0].Local, 'audit'],
                    ['Détail des attributs', tests[0].Details, 'sacl'],
                    ['Transfert', tests[0].Received, 'forward'],
                    ['Stockage protégé', tests[0].Archived, 'store'],
                    ['Rapprochement', tests[0].Correlated, 'correlate'],
                  ].map(([label, pass, key]) => ({ label, pass, key })),
                ),
              )
            : '')
        );
      }
      if (section === 'settings') {
        const change = () =>
          modal(
            'Politique de conservation',
            number('days', 'Durée en jours', L.collection.retention, 7, 365) +
              number(
                'minutes',
                'Fenêtre de corrélation en minutes',
                L.collection.minutes,
                1,
                120,
              ) +
              note(
                'Valeurs de recette. Fais valider la durée par le responsable de traitement.',
              ),
            (f) => {
              A.change(L, 'Collecteur', L.collection, {
                retention: +f.days,
                minutes: +f.minutes,
              });
            },
          );
        return (
          bar +
          panel(
            'Conservation et corrélation',
            facts({
              Stockage: L.v.store,
              'Durée en jours': L.collection.retention,
              'Fenêtre en minutes': L.collection.minutes,
              Mode: L.v.correlate,
            }),
            bind('Modifier', change),
          ) +
          controls(null, ['store', 'correlate'])
        );
      }
      return (
        bar +
        grid(
          ...rows.map((x) =>
            panel(
              x.DC,
              facts({
                'Abonnement actif': x.Subscribed,
                'Événements de référence': x.Events,
                'Dernière observation': x.Latest,
                'Dernière sonde': x.LastResult,
                'Copies reçues': x.Received + ' / ' + x.Tests,
              }),
              test(x.DC),
            ),
          ),
        ) +
        note(
          'Les événements historiques proviennent d’un échantillon de référence. La recette WEF vérifie la configuration courante indépendamment de cet historique.',
        ) +
        actions(
          nav('Journal de sécurité', 10),
          nav('Comparer les sources', 9, 'summary', 'DC'),
        ) +
        controls(5)
      );
    }
    function steps(items) {
      return `<ol class="ad-steps">${items.map((x) => `<li>${verdict(x.pass, 'OK', 'À vérifier')}<span>${esc(x.label)}</span>${x.key ? edit(x.key, 'Configurer') : ''}</li>`).join('')}</ol>`;
    }
    function sync() {
      const section = parts[1] || 'agents';
      const menu = {
        agents: 'Moteurs et agents',
        scope: 'Périmètre',
        preview: 'Prévisualisation',
        runs: 'Historique',
      };
      const bar = noTabs([6], menu, section);
      const plan = A.syncPlan(L);
      const summary = metrics({
        Créations: plan.summary.Create,
        'Mises à jour': plan.summary.Update,
        Suppressions: plan.summary.Delete,
        Erreurs: plan.summary.Errors,
      });
      if (section === 'agents') {
        const agents = L.cloud.agents;
        const toggle = (x) =>
          confirm(
            'Agent · ' + x.Name,
            x.Online
              ? 'Simuler une indisponibilité de cet agent.'
              : 'Rétablir le service de cet agent de recette.',
            () => {
              A.change(L, x.Name, x, { Online: !x.Online });
              L.cloud.review = null;
              if (!agents.some((a) => a.Engine === 'Cloud Sync' && a.Online))
                A.set(L, 'preview', 'Pending');
            },
          );
        return (
          bar +
          grid(
            panel(
              'Microsoft Entra Connect',
              facts({
                Serveur: 'SRV-SYNC01',
                Compte: 'svc-sync',
                'Compte actif': L.people['svc-sync'][2],
                'Mode du laboratoire': L.people['svc-sync'][2]
                  ? 'Transition'
                  : 'Suspendu',
              }),
              showObject('svc-sync', 'account'),
            ),
            panel(
              'Microsoft Entra Cloud Sync',
              facts({
                Agents: agents.filter((x) => x.Engine === 'Cloud Sync' && x.Online)
                  .length,
                Administration: L.v.agent,
                Identité: L.v.identity,
                'Dernière validation': L.v.preview,
                Mode: L.cloud.staging ? 'Préparation' : 'Export simulé',
              }),
              nav('Prévisualiser', 6, 'preview'),
            ),
          ) +
          panel(
            'État des services',
            table(agents, [
              ['Name', 'Hôte'],
              ['Engine', 'Moteur'],
              ['Site', 'Site'],
              ['Online', 'Disponibilité', (r) => verdict(r.Online, 'En ligne', 'Arrêté')],
              [
                '',
                'Action',
                (r) =>
                  r.Engine === 'Cloud Sync'
                    ? bind(r.Online ? 'Arrêter' : 'Démarrer', () => toggle(r))
                    : edit('retire', 'Compte de transition'),
              ],
            ]),
          ) +
          controls(null, ['agent', 'identity', 'anchor', 'scope', 'preview', 'retire'])
        );
      }
      if (section === 'scope') {
        const modify = () =>
          modal(
            'Filtrage du périmètre',
            number(
              'threshold',
              'Seuil de suppressions simulé',
              L.cloud.threshold,
              0,
              50,
            ) +
              '<fieldset><legend>Exclure les OU suivantes</legend>' +
              L.units
                .filter((u) => A.directory.some((x) => x.Department === u.Name))
                .map((u) =>
                  check('excluded', u.Name, L.cloud.excluded.includes(u.Name), u.Name),
                )
                .join('') +
              '</fieldset>' +
              note(
                'Une sortie du périmètre peut produire une suppression. Le laboratoire bloque l’export au-delà du seuil local.',
              ),
            (f, form) => {
              A.configureSync(L, f.threshold, new FormData(form).getAll('excluded'));
              return { route: path(6, 'preview') };
            },
            'Recalculer',
          );
        const rows = A.stats(plan.changes, 'OU').map((r) => {
          const subset = plan.changes.filter((x) => x.OU === r.Name);
          return {
            ...r,
            Included: subset.filter((x) => !['Excluded', 'Delete'].includes(x.Operation))
              .length,
            Deleted: subset.filter((x) => x.Operation === 'Delete').length,
          };
        });
        return (
          bar +
          summary +
          panel(
            'Filtrage par unité',
            facts({
              'Profil source': L.v.scope,
              'OU exclues': L.cloud.excluded,
              'Seuil local': L.cloud.threshold,
            }) +
              table(rows, [
                ['Name', 'OU'],
                ['Count', 'Objets'],
                ['Included', 'Inclus'],
                ['Deleted', 'Suppressions'],
              ]),
            bind('Modifier les exclusions', modify),
          ) +
          controls(null, ['anchor', 'scope']) +
          nav('Examiner les changements', 6, 'preview')
        );
      }
      if (section === 'runs')
        return (
          bar +
          panel(
            'Historique local',
            table(L.cloud.runs.slice().reverse()),
            report('synchronisation', L.cloud.runs),
          ) +
          note(
            'Les compteurs sont ceux de la projection au moment de la validation. Une exportation réussie met à jour la référence du laboratoire.',
          )
        );
      const filter = parts[2] || 'changes';
      const filters = {
        changes: 'Changements',
        errors: 'Erreurs',
        Create: 'Créer',
        Update: 'Modifier',
        Delete: 'Supprimer',
        all: 'Tous',
      };
      const rows = plan.changes.filter(
        (x) =>
          filter === 'all' ||
          (filter === 'changes'
            ? !['Unchanged', 'Excluded'].includes(x.Operation)
            : filter === 'errors'
              ? x.Error
              : x.Operation === filter),
      );
      const detail = (row) =>
        modal(
          'Projection · ' + row.Name,
          facts({
            Ancre: row.Anchor,
            OU: row.OU,
            Opération: row.Operation,
            Diagnostic: row.Error || 'Aucune erreur',
          }) +
            table(row.diff, [
              ['Attribute', 'Attribut'],
              ['Before', 'Cible actuelle'],
              ['After', 'Projection'],
            ]),
          () => ({ route: path(1, 'object', row.Name, 'general') }),
          'Ouvrir la fiche AD',
        );
      const approve = () =>
        confirm(
          'Approuver la prévisualisation',
          plan.summary.Create +
            ' créations, ' +
            plan.summary.Update +
            ' modifications et ' +
            plan.summary.Delete +
            ' suppressions prévues. Confirme le rapprochement avec le registre RH.',
          () => A.approveSync(L),
          'Approuver',
        );
      const simulate = () =>
        confirm(
          'Export local',
          'La projection remplacera la référence du locataire simulé. Le compte du connecteur précédent doit être suspendu.',
          () => A.runSync(L),
          'Simuler l’export',
        );
      return (
        bar +
        summary +
        (plan.issues.length
          ? plan.issues.map((x) => note(x, 'attention')).join('')
          : note(
              'Les contrôles de périmètre sont satisfaits. Relis le détail de chaque opération avant approbation.',
            )) +
        actions(
          bind('Approuver la prévisualisation', approve, 'primary'),
          edit('retire'),
          bind('Simuler l’export', simulate),
          report(
            'projection',
            rows.map(({ Name, Anchor, OU, Operation, Error }) => ({
              Name,
              Anchor,
              OU,
              Operation,
              Error,
            })),
          ),
        ) +
        tabs([6, 'preview'], filters, filter) +
        browser('sync', rows, [
          ['Name', 'Source', (r) => showObject(r.Name)],
          ['Anchor', 'Ancre simulée'],
          ['OU', 'Unité'],
          ['Operation', 'Opération'],
          ['Error', 'Diagnostic'],
          ['', 'Projection', (r) => bind('Comparer', () => detail(r))],
        ])
      );
    }

    function applications() {
      const tab = parts[1] || 'services',
        menu = {
          services: 'Dépendances',
          tests: 'Recettes',
          recovery: 'Reprise de forêt',
        };
      const bar = noTabs([7], menu, tab);
      const run = (scope) =>
        commit(
          () => A.recordTests(L, scope),
          'Résultats de recette enregistrés.',
          path(7, 'tests'),
        );
      const results = A.checkApplications(L);
      const columns = [
        ['Name', 'Origine'],
        ['Service', 'Service'],
        ['Endpoint', 'Destination'],
        ['Protocol', 'Mode'],
        [
          'Available',
          'Service',
          (r) => verdict(r.Available, 'Disponible', 'Indisponible'),
        ],
        ['Compliant', 'Cible', (r) => verdict(r.Compliant)],
      ];
      if (tab === 'tests') {
        const rows = (L.applicationTests || []).slice().reverse();
        return (
          bar +
          panel(
            'Résultats conservés',
            table(rows, [['Sequence', 'N°'], ...columns]),
            actions(
              bind('Tester les quatre services', () => run()),
              report('recette-services', rows),
            ),
          ) +
          note(
            'Une vente disponible ne valide pas toute la politique de sécurité. Relis le mode d’accès et la durée de l’exception.',
          )
        );
      }
      if (tab === 'recovery') {
        const rows = A.checkRecovery(L),
          tests = L.recoveryTests || [];
        const last = tests.at(-1);
        const simulate = () =>
          commit(
            () => A.runRecovery(L),
            (x) => x.Result + ' · ' + x.Minutes + ' min simulées',
          );
        return (
          bar +
          panel(
            'Préparation de l’exercice',
            table(rows, [
              ['Name', 'Étape'],
              ['Description', 'Contrôle'],
              ['Ready', 'Préparation', (x) => verdict(x.Ready, 'Prêt', 'À corriger')],
              ['Minutes', 'Durée estimée (min)'],
            ]),
            bind('Simuler la reprise', simulate, 'primary'),
          ) +
          (last
            ? panel(
                'Dernière répétition',
                facts({ Résultat: last.Result, 'Durée simulée': last.Minutes + ' min' }) +
                  table(last.Stages, [
                    ['Name', 'Étape'],
                    ['Status', 'Résultat'],
                    ['Elapsed', 'Cumul (min)'],
                  ]),
                report('reprise', last.Stages),
              )
            : '') +
          controls(null, ['recovery']) +
          hint(
            'Ces durées illustrent une répétition locale. Seul un exercice chronométré sur les sauvegardes réelles permet de confirmer un délai de reprise.',
          )
        );
      }
      return (
        bar +
        panel(
          'Consommateurs de l’annuaire',
          table(results, [
            ...columns,
            [
              '',
              'Actions',
              (x) =>
                actions(
                  edit(x.Key, 'Profil'),
                  bind('Tester', () => run(x.Name)),
                ),
            ],
          ]),
          bind('Lancer la recette', () => run(), 'primary'),
        ) +
        actions(
          nav('Résolution du serveur de vente', 13, 'lookup', 'SRV-VENTE01'),
          nav('Stratégie de PC-TEST', 2, 'result', 'PC-TEST'),
          nav('Validations NTLM', 9, 'event', '4776'),
        ) +
        controls(7)
      );
    }
    function graph() {
      const mode = parts[1] || 'all';
      const filter =
        mode === 'filter'
          ? { source: parts[2], asset: parts[3], relation: parts[4], max: parts[5] }
          : {};
      const report = A.graphReport(L, filter);
      const chosen = mode === 'node' ? parts[2] : '';
      const { nodes, edges, selected } = report;
      const focus = nodes.find((x) => x.name === chosen);
      const paths = focus
        ? selected.filter((p) => p.some((e) => e[0] === chosen || e[2] === chosen))
        : selected;
      const sources = [...new Set(report.all.map((p) => p[0][0]))];
      const bar = `<form data-form="graph" class="ad-tools">${select('source', 'Départ', allOption('Tous les départs', sources), filter.source)}
 ${select('asset', 'Actif critique', allOption('Tous les actifs', report.assets), filter.asset)}
 ${select('relation', 'Relation', allOption('Toutes', report.relations), filter.relation)}
 ${select('max', 'Profondeur maximale', [['', 'Toutes'], 2, 3, 4, 5, 6], filter.max)}
 <button type="submit" class="ad-primary">Filtrer</button>${nav('Réinitialiser', 8)}</form>`;
      if (!report.all.length)
        return (
          bar +
          empty('Aucun chemin connu pour les cinq points de départ.') +
          note(
            'Les droits indirects externes, les sessions non observées et les relations interforêts restent hors de cette collecte.',
          ) +
          actions(nav('Vérifier les groupes', 1), nav('Contrôler les délégations', 3))
        );
      if (!selected.length)
        return bar + empty('Aucun chemin ne correspond à ces filtres.');
      const detail = focus
        ? panel(
            'Sélection · ' + chosen,
            facts({
              Type: focus.kind,
              'Chemins traversants': focus.paths,
              'Liens entrants': focus.inputs,
              'Liens sortants': focus.outputs,
            }) +
              actions(
                ['Compte', 'Groupe', 'Ordinateur'].includes(focus.kind)
                  ? showObject(chosen)
                  : '',
                nav('Effacer la sélection', 8),
              ),
          )
        : note(
            chosen
              ? 'Cet objet ne figure dans aucun des chemins connus.'
              : 'Sélectionne un nœud pour isoler ses relations. Au clavier, utilise Tab puis Entrée ou Espace.',
          );
      const visible = edges.filter((x) => !focus || x.from === chosen || x.to === chosen);
      const relationDetail = (r) => {
        const info = r.info;
        return disclosure(
          r.from + ' → ' + r.relation + ' → ' + r.to,
          facts({
            Catégorie: info.category,
            Source: info.source,
            Observation: info.evidence,
            'Chemins concernés': r.paths,
          }) +
            `<p>${esc(info.review)}</p>` +
            actions(
              info.key ? edit(info.key, 'Vérifier le contrôle') : '',
              info.category === 'Appartenance'
                ? showObject(r.to, 'account')
                : nav('Ouvrir la vue', info.view),
            ),
        );
      };
      const exportRows = paths.map((p) => ({
        Source: p[0][0],
        Asset: p.at(-1)[0],
        Length: p.length,
        Path: p.map((e) => e.join(' ')).join(' · '),
      }));
      const scale = local.scale || 1;
      const zoom = (delta) => {
        local.scale = Math.max(0.6, Math.min(1.8, Math.round((scale + delta) * 10) / 10));
        paint();
      };
      return (
        bar +
        metrics({
          'Chemins visibles': paths.length,
          'Chemins connus': report.all.length,
          Objets: nodes.length,
          Relations: edges.length,
        }) +
        panel(
          'Relations vers le plan de contrôle',
          graphSvg(nodes, edges, focus, paths, scale) +
            `<div class="ad-key"><span>Compte ou poste</span><span>Groupe</span><span>Ressource critique</span></div>`,
          actions(
            bind('Réduire', () => zoom(-0.2)),
            bind(Math.round(scale * 100) + ' %', () => {
              local.scale = 1;
              paint();
            }),
            bind('Agrandir', () => zoom(0.2)),
          ),
        ) +
        detail +
        panel('Justificatifs des relations', visible.map(relationDetail).join('')) +
        panel(
          'Liste des chemins',
          paths
            .map(
              (p) =>
                `<div class="ad-chain">${p.map(([node, label]) => nav(node, 8, 'node', node) + `<small>${esc(label)} →</small>`).join('')}${nav('Tier 0', 8, 'node', 'Tier 0')}</div>`,
            )
            .join(''),
          reportButton(exportRows),
        )
      );
    }
    function reportButton(rows) {
      return report('chemins', rows);
    }
    function graphSvg(nodes, edges, focus, paths, scale) {
      const max = Math.max(...nodes.map((x) => x.depth));
      const columns = Array.from({ length: max + 1 }, (_, i) =>
        nodes.filter((x) => x.depth === i),
      );
      const width = 235 * max + 180,
        height = Math.max(200, 100 * Math.max(...columns.map((c) => c.length)));
      const positions = new Map();
      columns.forEach((column, i) =>
        column.forEach((node, j) =>
          positions.set(node.name, {
            x: 20 + i * 235,
            y: ((j + 1) * height) / (column.length + 1),
          }),
        ),
      );
      const lit = new Set(paths.flat().map((x) => JSON.stringify(x)));
      const lines = edges
        .map((r) => {
          const a = positions.get(r.from),
            b = positions.get(r.to);
          const start = a.x + 135,
            end = b.x - 5,
            middle = (start + end) / 2;
          const faded = focus && !lit.has(JSON.stringify(r.edge));
          return `<g class="ad-wire ${faded ? 'ad-faded' : ''}"><title>${esc(r.edge.join(' '))}</title>
 <path d="M${start},${a.y} C${middle},${a.y} ${middle},${b.y} ${end},${b.y}"/>
 <polygon points="${end - 8},${b.y - 4} ${end},${b.y} ${end - 8},${b.y + 4}"/></g>`;
        })
        .join('');
      const blocks = nodes
        .map((r) => {
          const { x, y } = positions.get(r.name);
          const kind =
            r.kind === 'Groupe'
              ? 'group'
              : ['Ressource', 'Périmètre'].includes(r.kind)
                ? 'critical'
                : 'identity';
          return `<g transform="translate(${x} ${y - 23})" role="button" tabindex="0" data-do="nav" data-val="${path(8, 'node', r.name)}" aria-label="${esc(r.name + ', ' + r.paths + ' chemins')}" aria-pressed="${focus === r}" class="ad-node ad-node-${kind}">
 <rect width="135" height="46" rx="8"/><text x="67.5" y="19">${esc(r.name.length > 18 ? r.name.slice(0, 16) + '…' : r.name)}</text>
 <text x="67.5" y="35">${esc(r.kind)} · ${r.paths}</text></g>`;
        })
        .join('');
      return `<div tabindex="0" class="ad-canvas" aria-label="Graphe défilant"><svg role="group" aria-label="Relations de contrôle du domaine" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">${lines}${blocks}</svg></div>`;
    }
    const eventLabels = {
      4720: 'Création de compte',
      4722: 'Activation de compte',
      4725: 'Désactivation de compte',
      4727: 'Création de groupe global',
      4728: 'Ajout à un groupe global',
      4729: 'Retrait d’un groupe global',
      4738: 'Modification de compte',
      4769: 'Demande de ticket de service',
      4776: 'Validation des identifiants',
      4870: 'Révocation de certificat',
      4886: 'Demande de certificat reçue',
      4887: 'Certificat émis',
      4888: 'Demande refusée',
      5136: 'Modification d’objet',
      5137: 'Création d’objet',
      10018: 'Sauvegarde Windows LAPS',
      Aurora: 'Procédure interne',
    };
    const eventKeys = [
      'text',
      'event',
      'DC',
      'Site',
      'Protocol',
      'result',
      'start',
      'end',
      'Account',
      'Client',
    ];
    const logRoute = (v, f, summary = '') =>
      path(v, 'filter', ...eventKeys.map((k) => f[k] || ''), summary);
    function eventLog() {
      const changes = view === 10,
        mode = parts[1] || '';
      if (mode === 'detail') return eventDetail(changes);
      if (changes && (!mode || mode === 'changes'))
        return (
          noTabs(
            [10],
            {
              changes: 'Modifications',
              security: 'Journal de sécurité',
              saved: 'Filtres enregistrés',
            },
            'changes',
          ) +
          metrics({
            Modifications: L.ev.length,
            'Cibles distinctes': new Set(L.ev.map((x) => x.Target)).size,
          }) +
          (L.ev.length
            ? browser('changes', L.ev.slice().reverse(), [
                [
                  'Sequence',
                  'N°',
                  (r) => nav('#' + r.Sequence, 10, 'detail', 'change', r.Sequence),
                ],
                ['Event', 'Événement'],
                ['Actor', 'Auteur'],
                ['Target', 'Cible'],
                ['Before', 'Avant'],
                ['After', 'Après'],
              ]) + report('journal', L.ev)
            : empty('Aucune modification enregistrée.')) +
          actions(
            nav('Voir les événements de sécurité', 10, 'security'),
            nav('Recette WEF', 5, 'tests'),
          )
        );
      const saved = L.collection.saved;
      const bar = changes
        ? noTabs(
            [10],
            {
              changes: 'Modifications',
              security: 'Journal de sécurité',
              saved: 'Filtres enregistrés',
            },
            mode === 'saved' ? 'saved' : 'security',
          )
        : '';
      if (mode === 'saved')
        return (
          bar +
          panel(
            'Requêtes enregistrées',
            saved
              .map(
                (x, i) =>
                  `<div class="ad-bar">${nav(x.name, x.view, 'filter', ...eventKeys.map((k) => x.filter[k] || ''))}${bind(
                    'Supprimer',
                    () =>
                      confirm('Supprimer le filtre', x.name, () => {
                        saved.splice(i, 1);
                        A.record(L, 'Filtre', x.name, '—');
                      }),
                  )}</div>`,
              )
              .join('') || empty('Enregistre une requête depuis le journal de sécurité.'),
          )
        );
      const filter =
        mode === 'filter'
          ? Object.fromEntries(eventKeys.map((k, i) => [k, parts[i + 2] || '']))
          : {};
      if (mode === 'account') filter.Account = parts[2];
      if (mode === 'event') filter.event = parts[2];
      const source = changes ? A.securityRows(L) : A.history;
      const rows = A.filterEvents(source, filter);
      const summary =
        mode === 'summary' ? parts[2] : parts[eventKeys.length + 2] || 'Time';
      const fieldList = [
        ['Time', 'Jour'],
        ['DC', 'Source'],
        ['Site', 'Site RH'],
        ['Department', 'Département'],
        ['Service', 'Service'],
        ['Event', 'Identifiant'],
        ['Account', 'Compte'],
      ];
      const values = (key) => [...new Set(source.map((r) => r[key]))].sort();
      const filtered = Object.values(filter).some(Boolean);
      const form = `<details ${filtered ? 'open' : ''}><summary>Filtrer le journal actuel…${filtered ? ' (filtre actif)' : ''}</summary><form data-form="events" class="ad-form">
 <div class="ad-tools">${input('text', 'Contient', filter.text, 'search', 'placeholder="4776 Boutique"')}${input('event', 'ID séparés par des virgules', filter.event)}
 ${select('DC', 'Ordinateur source', allOption('Toutes les sources', values('DC')), filter.DC)}
 ${select('Site', 'Site RH', allOption('Tous les sites', values('Site')), filter.Site)}
 ${select('Protocol', 'Protocole', allOption('Tous', values('Protocol')), filter.Protocol)}
 ${select(
   'result',
   'Résultat',
   [
     ['', 'Tous'],
     ['success', 'Réussites'],
     ['failure', 'Échecs'],
   ],
   filter.result,
 )}
 ${input('start', 'Du', filter.start, 'date')}${input('end', 'Au', filter.end, 'date')}
 ${input('Account', 'Compte exact', filter.Account)}${input('Client', 'Poste exact', filter.Client)}${select('summary', 'Regrouper par', fieldList, summary)}</div>
 ${actions('<button class="ad-primary" type="submit">Appliquer les filtres</button>', changes ? nav('Effacer le filtre', 10, 'security') : nav('Effacer le filtre', 9))}</form></details>`;
      const save = () =>
        modal(
          'Enregistrer la requête',
          input('name', 'Nom du filtre', '', 'text', 'required maxlength="60"') +
            facts(filter),
          (f) => {
            if (saved.some((x) => x.name === f.name))
              throw Error('Ce nom est déjà utilisé.');
            saved.push({ name: f.name, view, filter });
            A.record(L, 'Filtre', '—', f.name);
          },
          'Enregistrer',
        );
      const locate = (r) =>
        r.Sequence
          ? nav(r.Event, view, 'detail', 'change', r.Sequence)
          : nav(r.Event, view, 'detail', 'auth', A.history.indexOf(r));
      const summaryRows = A.buckets(rows, summary);
      const category = (id) =>
        ({
          4776: 'Validation des informations d’identification',
          4769: 'Opérations de ticket du service Kerberos',
          4728: 'Gestion des groupes de sécurité',
          4729: 'Gestion des groupes de sécurité',
          4727: 'Gestion des groupes de sécurité',
          5136: 'Modification du service d’annuaire',
          5137: 'Modification du service d’annuaire',
          4720: 'Gestion des comptes d’utilisateur',
          4722: 'Gestion des comptes d’utilisateur',
          4725: 'Gestion des comptes d’utilisateur',
          4738: 'Gestion des comptes d’utilisateur',
          4870: 'Services de certification',
          4886: 'Services de certification',
          4887: 'Services de certification',
          4888: 'Services de certification',
        })[id] || 'Aurora (journal de la mission)';
      const cols = [
        ['Status', 'Mots clés', (x) => (x.Status === '0x0' || x.Status === undefined ? 'Succès de l’audit' : status(false, 'Échec de l’audit'))],
        ['Time', 'Date et heure', (x) => esc(String(x.Time).replace(/^(\d{4})-(\d\d)-(\d\d)[T ]?(.*)$/, '$3/$2/$1 $4'))],
        ['', 'Source', () => 'Microsoft Windows security auditing.'],
        ['Event', 'ID de l’événement', locate],
        ['', 'Catégorie de la tâche', (x) => esc(category(x.Event))],
        ['DC', 'Ordinateur'],
        ['Account', 'Compte'],
        ['Client', 'Poste source'],
        ['Status', 'Code', (x) => esc(x.Status)],
      ];
      aside('Journal', [
        bind('Enregistrer le filtre dans un affichage personnalisé…', save, 'act'),
        nav('Filtres enregistrés', 10, 'saved'),
        report('evenements', rows.map((x) => Object.fromEntries(cols.map(([k]) => [k, x[k]])))),
      ]);
      return (
        bar +
        form +
        `<p class="ad-muted">${esc(changes ? 'Sécurité' : 'Événements transférés')} · Nombre d’événements : ${rows.length} · Validations NTLM : ${rows.filter((r) => r.Event === 4776).length} · Échecs : ${rows.filter((r) => r.Status !== '0x0').length}</p>` +
        browser('events', rows, cols, { size: 20 }) +
        hint('Sélectionne un identifiant d’événement pour ouvrir ses propriétés et rechercher les événements voisins.') +
        disclosure(
          'Répartition · ' + titleFor(fieldList, summary),
          histogram(summaryRows) +
            table(summaryRows, [
              ['Name', 'Groupe'],
              ['Total', 'Total'],
              ['Failure', 'Échecs'],
              ['Rate', 'Taux (%)'],
              'NTLM',
              'Kerberos',
            ]) +
            report('repartition', summaryRows),
          false,
        )
      );
    }
    function histogram(rows) {
      const max = Math.max(1, ...rows.map((x) => x.Total));
      return (
        `<div class="ad-bars">${rows
          .slice(0, 12)
          .map(
            (x) =>
              `<div><span>${esc(x.Name || '—')}</span><div class="ad-track"><i style="width:${(100 * x.Total) / max}%"></i><b style="width:${(100 * x.Failure) / max}%"></b></div><strong>${x.Total}</strong></div>`,
          )
          .join('')}</div>` +
        hint(
          'Volume total en bleu, échecs en orange. Les douze premiers groupes sont représentés.',
        )
      );
    }
    function eventDetail(changes) {
      const row =
        parts[2] === 'change'
          ? A.securityRows(L).find((x) => x.Sequence === Number(parts[3]))
          : A.history[Number(parts[3])];
      if (!row) return empty('Événement absent du relevé.');
      const label = eventLabels[row.Event] || 'Événement de sécurité';
      const text =
        row.Event === 4776
          ? 'Cette validation NTLM précise le poste source. Le champ service est absent. Rapproche cette trace du journal du serveur applicatif.'
          : row.Event === 4769
            ? 'Une demande de ticket ne démontre ni l’ouverture d’une session applicative ni le succès de l’opération métier.'
            : 'La séquence situe la modification dans le journal du laboratoire.';
      const meaning = {
        '0x0': 'Réussite',
        '0xC000006A': 'Mot de passe incorrect',
        '0x7': 'Principal de service inconnu du KDC',
      };
      const bar = actions(
        changes
          ? nav('Journal de sécurité', 10, 'security')
          : nav('Authentifications', 9),
        nav('Filtrer ce compte', view, 'account', row.Account),
        showObject(row.Account),
      );
      const info = panel(
        row.Event + ' · ' + label,
        facts({
          Heure: row.Time,
          Source: row.DC,
          Compte: row.Account,
          Poste: row.Client,
          Service: row.Service,
          Code: row.Status,
          Diagnostic: meaning[row.Status] || 'À qualifier',
        }) + note(text),
      );
      if (row.Sequence)
        return (
          bar +
          info +
          panel(
            'Détail du changement',
            facts({ Séquence: row.Sequence, Avant: row.Before, Après: row.After }),
          )
        );
      const key = local.nearKey || 'Account',
        minutes = local.nearMinutes || L.collection.minutes;
      const nearby = A.correlate(row, minutes, key);
      return (
        bar +
        info +
        panel(
          'Enrichissement RH',
          facts(A.staff[row.Account]),
          nav('Fiche RH', 11, 'account', row.Account),
        ) +
        panel(
          'Événements voisins',
          `<form data-form="correlate" class="ad-inline">${select(
            'key',
            'Même champ',
            [
              ['Account', 'Compte'],
              ['Client', 'Poste'],
              ['DC', 'Source'],
            ],
            key,
          )}${number('minutes', 'Fenêtre ± minutes', minutes, 1, 120)}<button type="submit">Rapprocher</button></form>` +
            table(nearby, [
              ['Offset', 'Écart (s)'],
              ['Time', 'Heure'],
              ['Event', 'ID'],
              ['Account', 'Compte'],
              ['DC', 'Source'],
              ['Service', 'Service'],
              ['Status', 'Code'],
            ]) +
            hint(
              'La ligne de référence est à zéro seconde. Une proximité temporelle ne suffit pas à établir un lien de cause à effet.',
            ),
        )
      );
    }
    function staff() {
      if (parts[1] === 'account') {
        const row = A.staff[parts[2]];
        if (!row) return empty('Compte absent du registre RH.');
        const events = A.history.filter((x) => x.Account === row.SamAccountName),
          current = A.object(L, row.SamAccountName);
        return (
          actions(
            nav('Registre complet', 11),
            showObject(current.Name),
            nav('Journal du compte', 9, 'account', current.Name),
          ) +
          grid(
            panel('Données RH', facts(row)),
            panel(
              'État AD DS',
              facts({
                Nom: current.DisplayName,
                Département: current.Department,
                OU: current.OU,
                Actif: current.Enabled,
                Groupes: current.MemberOf,
              }),
            ),
          ) +
          panel('Dernières observations', table(events.slice(-8).reverse()))
        );
      }
      return (
        metrics({
          Collaborateurs: A.directory.length,
          Départements: A.stats(A.directory, 'Department').length,
          Sites: A.stats(A.directory, 'Site').length,
        }) +
        browser('staff', A.directory, [
          [
            'SamAccountName',
            'Compte',
            (x) => nav(x.SamAccountName, 11, 'account', x.SamAccountName),
          ],
          ['DisplayName', 'Nom'],
          ['Department', 'Département'],
          ['Site', 'Site'],
          ['Contract', 'Contrat'],
          ['Team', 'Équipe'],
        ]) +
        report('registre-rh', A.directory)
      );
    }

    function laps() {
      const section = parts[1] || 'overview';
      const bar = noTabs(
            [12],
        {
          overview: 'Déploiement',
          machine: 'Ordinateur',
          rights: 'Droits étendus',
          policy: 'Politique',
        },
        section,
      );
      const names = machineChoices(L),
        name = parts[2] || 'PC-TEST';
      const statusRow = A.lapsStatus(L, name);
      if (section === 'policy') {
        const change = () =>
          modal(
            'Paramètres du pilote',
            number('age', 'Âge maximal en jours', L.laps.age, 1, 365) +
              number('history', 'Secrets précédents conservés', L.laps.history, 0, 12) +
              number(
                'delay',
                'Délai après authentification (heures)',
                L.laps.delay,
                0,
                24,
              ) +
              note(
                'Seuls les horodatages des rotations sont conservés dans le laboratoire. Une nouvelle durée prend effet à la prochaine sauvegarde.',
              ),
            (f) => {
              A.change(L, 'Windows-LAPS', L.laps, {
                age: +f.age,
                history: +f.history,
                delay: +f.delay,
              });
            },
          );
        return (
          bar +
          panel(
            'Profil ordinateur',
            facts({
              Sauvegarde: 'AD DS',
              'Âge maximal': L.laps.age + ' jours',
              Historique: L.laps.history,
              'Délai après utilisation': L.laps.delay + ' h',
              Chiffrement: L.v.encrypt,
              Déchiffrement: L.v.reader,
            }),
            bind('Modifier', change),
          ) +
          actions(
            showGpo('Windows-LAPS'),
            nav('Stratégies du pilote', 2, 'result', 'PC-TEST'),
          ) +
          controls(null, ['laps', 'encrypt', 'reader'])
        );
      }
      if (section === 'rights') {
        const grant = () =>
          modal(
            'Délégation Windows LAPS',
            facts({ Unité: A.ouDn(L, 'Pilote') }) +
              select('group', 'Groupe', groupChoices(L), 'Ops-T2') +
              select('right', 'Autorisation', [
                ['LapsRead', 'Lecture de l’attribut'],
                ['LapsReset', 'Écriture de l’expiration'],
              ]) +
              note(
                'Une autorisation de lecture ne donne pas à elle seule le droit de déchiffrer un secret sauvegardé. Vérifie aussi la stratégie.',
              ),
            (f) => {
              A.grantLaps(L, 'Pilote', f.group, f.right);
            },
          );
        return (
          bar +
          panel(
            'Droits sur le pilote',
            aclTable(A.acl(L).filter((x) => x.Right.startsWith('Laps'))),
            bind('Ajouter un droit', grant),
          ) +
          panel(
            'Principaux effectifs',
            table(
              statusRow.readers.map((group) => ({
                group,
                users: group === 'Everyone' ? 'Tous les comptes' : A.members(L, group),
              })),
              [
                ['group', 'Groupe'],
                ['users', 'Membres récursifs'],
              ],
            ),
            showObject('Lecture-LAPS', 'account'),
          ) +
          controls(null, ['schema', 'write', 'reader', 'oldread'])
        );
      }
      if (section === 'machine') {
        const actor = local.actor || 'lea',
          test = A.testLaps(L, name, actor);
        const rotate = () =>
          confirm(
            'Rotation sur ' + name,
            'Le client simulé applique les prérequis Aurora puis enregistre une nouvelle date de sauvegarde. Aucun mot de passe n’est généré ni exposé.',
            () => A.lapsAction(L, name, 'rotate'),
            'Lancer la rotation',
          );
        const expire = () =>
          confirm(
            'Avancer l’expiration',
            name +
              ' · La rotation sera nécessaire au prochain traitement. Cette action seule ne change pas le secret.',
            () => A.lapsAction(L, name, 'expire'),
          );
        return (
          bar +
          `<form data-form="laps" class="ad-inline">${select('machine', 'Ordinateur', names, name)}<button type="submit">Examiner</button></form>` +
          actions(
            showObject(name, 'acl'),
            nav('Résultat de stratégie', 2, 'result', name),
            nav('Autorisations du pilote', 12, 'rights'),
          ) +
          panel(
            'Prérequis de la recette',
            steps(statusRow.checks),
            verdict(statusRow.ready, 'Prêt', 'Bloqué'),
          ) +
          panel(
            'Dernière sauvegarde',
            facts({
              Machine: name,
              OU: statusRow.OU,
              Révision: statusRow.version || 0,
              'Mise à jour UTC': statusRow.updated || 'Aucune',
              'Expiration UTC': statusRow.expiration || '—',
              Historique: statusRow.history || [],
            }) +
              actions(
                bind('Tester la rotation', rotate, 'primary'),
                bind('Avancer l’expiration', expire),
              ),
          ) +
          panel(
            'Vérification d’accès',
            `<form data-form="reader" class="ad-inline">${select(
              'actor',
              'Identité de recette',
              A.users(L).map((x) => x.Name),
              actor,
            )}<button type="submit">Vérifier</button></form>` +
              facts({
                Compte: test.Account,
                'Lecture de l’attribut': test.ReadAttribute,
                'Déchiffrement autorisé par le profil': test.Decrypt,
                'Sauvegarde accessible': test.Available,
              }) +
              note(
                'Compare le résultat de Léa avec celui de Thomas. Le banc de recette vérifie les droits et la présence de la sauvegarde, sans restituer de secret.',
              ),
          )
        );
      }
      const rows = names.map((n) => A.lapsStatus(L, n));
      return (
        bar +
        metrics({
          'Postes prêts': rows.filter((x) => x.ready).length,
          Sauvegardes: rows.filter((x) => x.version).length,
          'Expiration demandée': rows.filter((x) => x.expired).length,
        }) +
        panel(
          'PC-TEST · déploiement pilote',
          steps(statusRow.checks),
          nav('Tester la rotation', 12, 'machine', 'PC-TEST'),
        ) +
        disclosure(
          'Périmètre des ordinateurs',
          table(rows, [
            ['Name', 'Ordinateur', (r) => nav(r.Name, 12, 'machine', r.Name)],
            ['OU', 'Unité'],
            [
              'ready',
              'Recette',
              (r) => verdict(r.ready, 'Prêt', 'Hors cible ou incomplet'),
            ],
            ['updated', 'Sauvegarde UTC'],
            ['expiration', 'Expiration UTC'],
          ]),
        ) +
        controls(null, ['schema', 'write', 'laps', 'encrypt', 'reader', 'oldread'])
      );
    }
    function dns() {
      const section = parts[1] || 'zone',
        zone = L.zone;
      const bar = noTabs(
            [13],
        {
          zone: 'Zone directe',
          lookup: 'Résolution',
          services: 'Localisation AD DS',
        },
        section,
      );
      if (section === 'lookup') {
        const host = parts[2] || 'SRV-VENTE01';
        let result;
        try {
          result = table(A.resolve(L, host), [
            ['HostName', 'Nom'],
            ['RecordType', 'Type'],
            ['RecordData', 'Réponse'],
            ['TimeToLive', 'TTL (s)'],
          ]);
        } catch (err) {
          result = note(err.message, 'attention');
        }
        return (
          bar +
          panel(
            'Requête DNS',
            `<form data-form="lookup" class="ad-inline">${input('name', 'Nom à résoudre', host, 'text', 'required maxlength="255"')}<button type="submit">Résoudre</button></form>` +
              result,
          ) +
          disclosure('Commande correspondante', code('Resolve-DnsName ' + host)) +
          note(
            'Vérifie le nom que l’application transmet réellement au service. Un alias DNS fonctionnel ne valide pas l’identité Kerberos du service.',
          ) +
          controls(null, ['dns'])
        );
      }
      if (section === 'services') {
        const records = A.dnsRows(L, null, 'SRV');
        const targets = records.map((x) => {
          const [Priority, Weight, Port, Target] = x.RecordData.split(' ');
          return {
            ...x,
            Priority,
            Weight,
            Port,
            Target,
            IP: A.dnsRows(L, Target, 'A')[0]?.RecordData,
          };
        });
        return (
          bar +
          panel(
            'Enregistrements de service',
            table(targets, [
              ['HostName', 'Nom'],
              ['Priority', 'Priorité'],
              ['Weight', 'Poids'],
              ['Port', 'Port'],
              ['Target', 'Cible', (r) => nav(r.Target, 13, 'lookup', r.Target)],
              ['IP', 'Adresse'],
            ]),
            report('services-dns', targets),
          ) +
          note(
            'Les clients recherchent les contrôleurs par les enregistrements SRV puis résolvent le nom de la cible. Compare les réponses LDAP et Kerberos des deux contrôleurs.',
          ) +
          actions(showObject('SRV-AD01'), showObject('SRV-AD02'))
        );
      }
      const add = () =>
        modal(
          'Nouvel enregistrement',
          facts({ Zone: zone.ZoneName }) +
            input('name', 'Nom relatif', '', 'text', 'required maxlength="63"') +
            select('type', 'Type', [
              ['A', 'Hôte IPv4 (A)'],
              ['CNAME', 'Alias (CNAME)'],
            ]) +
            input('data', 'Adresse IPv4 ou nom canonique', '', 'text', 'required') +
            number('ttl', 'Durée de vie en secondes', 3600, 1, 604800) +
            note(
              'Pour un alias, indique le nom d’un hôte disposant déjà d’un enregistrement A dans cette zone.',
            ),
          (f) => {
            A.dnsWrite(L, f.name, f.type, f.data, f.ttl);
          },
          'Ajouter',
        );
      const remove = (r) =>
        confirm(
          'Supprimer l’enregistrement',
          r.HostName + ' · ' + r.RecordType + ' · ' + r.RecordData,
          () => A.dnsWrite(L, r.HostName, r.RecordType, r.RecordData, r.TimeToLive, true),
          'Supprimer',
        );
      return (
        bar +
        panel(
          zone.ZoneName,
          facts({
            Type: zone.ZoneType === 'Primary' ? 'Principale intégrée à Active Directory' : zone.ZoneType,
            'Intégration AD DS': zone.IsDsIntegrated,
            'Mises à jour dynamiques': zone.DynamicUpdate === 'Secure' ? 'Sécurisé uniquement' : zone.DynamicUpdate,
            'Réplication': zone.ReplicationScope === 'Domain' ? 'Tous les serveurs DNS exécutés sur des contrôleurs de domaine dans ce domaine : aurora.local' : zone.ReplicationScope,
            Série: zone.serial,
            Redirecteurs: zone.forwarders,
          }),
          bind('Nouvel enregistrement', add, 'primary'),
        ) +
        browser('records', zone.records, [
          ['HostName', 'Nom', (x) => `<span class="ad-name">${icon('zone')}${nav(x.HostName, 13, 'lookup', x.HostName)}</span>`],
          ['RecordType', 'Type', (x) => esc({ A: 'Hôte (A)', CNAME: 'Alias (CNAME)', SRV: 'Emplacement du service (SRV)', NS: 'Serveur de noms (NS)', SOA: 'Source de nom (SOA)' }[x.RecordType] || x.RecordType)],
          ['RecordData', 'Données'],
          ['', 'Horodateur', (x) => (x.Managed ? 'statique' : '15/12/2026 09:00:00')],
          ['TimeToLive', 'TTL (s)'],
          [
            '',
            'Gestion',
            (x) => (x.Managed ? 'AD DS' : bind('Supprimer', () => remove(x))),
          ],
        ]) +
        report('zone-dns', zone.records)
      );
    }
    function reports() {
      const section = parts[1] || 'review';
      const bar = noTabs(
            [14],
        {
          review: 'Bilan',
          snapshots: 'Relevés',
          files: 'Fichiers PowerShell',
        },
        section,
      );
      const captures = L.captures || [];
      const capture = () =>
        modal(
          'Créer un relevé',
          input(
            'label',
            'Nom du relevé',
            'Revue ' + (L.rev + 1),
            'text',
            'required maxlength="80"',
          ) +
            note(
              'Le relevé conserve les contrôles, les appartenances, les liaisons et les chemins connus. Il sert à comparer deux états sans modifier la configuration.',
            ),
          (f) => {
            const item = A.capture(L, f.label.trim());
            return { route: path(14, 'snapshots', item.label) };
          },
          'Conserver',
        );
      if (section === 'files') {
        const rows = Object.entries(L.files).map(([File, content]) => ({
          File,
          Length: content.length,
          Lines: content.trimEnd().split('\n').length,
        }));
        const list = panel(
          'Système de fichiers de la session',
          table(rows, [
            ['File', 'Nom', (x) => fileButton(x.File)],
            ['Length', 'Caractères'],
            ['Lines', 'Lignes'],
          ]) +
            hint(
              'Les exports CSV sont accessibles avec Import-Csv et Get-Content dans le terminal. Les fichiers restent dans la mission.',
            ),
        );
        const file = parts[2];
        if (!file || !Object.hasOwn(L.files, file)) return bar + list;
        const parsed = A.validateFile(L, file);
        return (
          bar +
          panel(
            file,
            (parsed.rows?.length
              ? browser('file', parsed.rows, Object.keys(parsed.rows[0]), { size: 10 })
              : '') +
              disclosure('Contenu brut', code(parsed.raw), !parsed.rows) +
              code('Get-Content "' + file + '"'),
          ) +
          list
        );
      }
      if (section === 'snapshots') {
        const selected = captures.find((x) => x.label === parts[2]) || captures.at(-1);
        const list = panel(
          'États de référence',
          table(captures, [
            ['label', 'Relevé', (r) => nav(r.label, 14, 'snapshots', r.label)],
            ['sequence', 'Révision'],
            ['', 'Chemins', (r) => esc(r.paths.length)],
            [
              '',
              'Action',
              (r) =>
                bind('Supprimer', () =>
                  confirm(
                    'Supprimer le relevé',
                    r.label + ' · Cette opération conserve la configuration courante.',
                    () => {
                      captures.splice(captures.indexOf(r), 1);
                      A.record(L, 'Relevé', r.label, '—');
                    },
                  ),
                ),
            ],
          ]),
          bind('Créer un relevé', capture, 'primary'),
        );
        if (!selected) return bar + list;
        const diff = A.compareCapture(L, selected);
        return (
          bar +
          list +
          heading(
            'Depuis « ' + selected.label + ' »',
            'Comparaison de la révision ' +
              selected.sequence +
              ' avec la révision ' +
              L.rev +
              '.',
          ) +
          metrics({
            'Contrôles modifiés': diff.values.length,
            'Chemins retirés': diff.removed.length,
            'Nouveaux chemins': diff.added.length,
          }) +
          panel(
            'Contrôles',
            table(diff.values, [
              ['Name', 'Nom', (r) => edit(r.Name, r.Name)],
              ['Before', 'Avant'],
              ['After', 'Après'],
              ['Effective', 'Effectif'],
            ]),
            report('comparaison', diff.values),
          ) +
          disclosure('Santé du domaine', table(diff.health)) +
          disclosure('Appartenances modifiées', table(diff.membership)) +
          disclosure('Liaisons de stratégie', table(diff.links)) +
          disclosure(
            'Chemins retirés',
            diff.removed.map(code).join('') || empty('Aucun retrait.'),
          ) +
          disclosure(
            'Chemins ajoutés',
            diff.added.map(code).join('') || empty('Aucun ajout.'),
          ) +
          disclosure('Journal depuis le relevé', table(diff.events))
        );
      }
      const checks = A.review(L);
      const rows = A.rules.map((r) => A.evaluate(L, r));
      return (
        bar +
        metrics({
          'Tests validés': checks.filter((x) => x.Pass).length + ' / ' + checks.length,
          'Écarts de profil': rows.filter((x) => !x.Effective).length,
          Relevés: captures.length,
          Fichiers: Object.keys(L.files).length,
        }) +
        actions(
          bind('Créer un relevé', capture, 'primary'),
          report('bilan', checks),
          report('controles', rows),
        ) +
        panel(
          'Contrôles transversaux',
          table(checks, [
            ['Test', 'Vérification'],
            ['Pass', 'Résultat', (r) => verdict(r.Pass)],
            ['', 'Inspection', (r) => nav(A.views[r.View], r.View)],
          ]),
        ) +
        note(
          'Le bilan couvre les huit lots. Les lots suivants peuvent encore présenter des écarts sans empêcher la validation de la mission courante.',
        ) +
        browser('review', rows, [
          ['Name', 'Nom', (x) => edit(x.Name, x.Name)],
          ['Target', 'Cible'],
          ['Value', 'Valeur'],
          ['Effective', 'Effectif'],
          ['Missing', 'Prérequis manquants'],
        ])
      );
    }
    const views = [
      domain,
      directory,
      gpmc,
      delegation,
      ca,
      collection,
      sync,
      applications,
      graph,
      eventLog,
      eventLog,
      staff,
      laps,
      dns,
      reports,
    ];
    // ---------------------------------------------------------------------
    // Cadre MMC : barre de titre, menus, barre d'outils, arborescence de la
    // console, volet de résultats, volet Actions et barre d'état.
    // ---------------------------------------------------------------------
    const mmc = (L.ui.mmc ??= { tree: true, actions: true, desc: true });
    const expanded = new Set(L.ui.open || ['root', 'root>1', 'root>1>1/unit/Domaine', 'root>2', 'root>9']);
    const history = { list: [route], at: 0 };
    const closed = new Set();
    let side = [],
      selectedNode = null;
    function aside(title, items) {
      const list = items.filter(Boolean);
      if (list.length) side.push({ title, list });
    }
    function treeModel() {
      const ou = (base, name) => {
        const kids = L.units
          .filter((x) => x.parent === name)
          .sort((a, b) => a.Name.localeCompare(b.Name, 'fr'));
        return kids.map((x) => ({
          r: path(base, 'unit', x.Name),
          l: x.Name,
          i: 'ou',
          kids: ou(base, x.Name).concat(
            base === 2
              ? A.links(L)
                  .filter((k) => k.Target === x.Name)
                  .sort((a, b) => a.Order - b.Order)
                  .map((k) => ({ r: path(2, 'policy', k.DisplayName, 'scope'), l: k.DisplayName, i: k.Enabled ? 'link' : 'linkoff' }))
              : [],
          ),
        }));
      };
      const domainLinks = A.links(L)
        .filter((k) => k.Target === A.root)
        .map((k) => ({ r: path(2, 'policy', k.DisplayName, 'scope'), l: k.DisplayName, i: 'link' }));
      return {
        r: 'root',
        l: 'Racine de la console',
        i: 'folder',
        kids: [
          { r: '0', l: 'Plan de changement Aurora', i: 'plan' },
          {
            r: '1',
            l: 'Utilisateurs et ordinateurs Active Directory [SRV-AD01.aurora.local]',
            i: 'aduc',
            kids: [{ r: path(1, 'unit', A.root), l: 'aurora.local', i: 'domain', kids: ou(1, A.root) }],
          },
          { r: '3', l: 'Délégations de l’annuaire', i: 'acl' },
          {
            r: '2',
            l: 'Gestion de stratégie de groupe',
            i: 'gpmc',
            kids: [
              {
                r: '2',
                l: 'Forêt : aurora.local',
                i: 'forest',
                kids: [
                  {
                    r: path(2, 'unit', A.root),
                    l: 'aurora.local',
                    i: 'domain',
                    kids: domainLinks.concat(
                      ou(2, A.root),
                      [{ r: '2/policies', l: 'Objets de stratégie de groupe', i: 'folder', kids: L.policy.items.map((g) => ({ r: path(2, 'policy', g.DisplayName, 'scope'), l: g.DisplayName, i: 'gpo' })) }],
                    ),
                  },
                  { r: '2/backups', l: 'Sauvegardes d’objets GPO', i: 'folder' },
                  { r: '2/result', l: 'Résultats de stratégie de groupe', i: 'rsop' },
                ],
              },
            ],
          },
          {
            r: '12',
            l: 'Windows LAPS',
            i: 'laps',
            kids: [
              { r: '12/machine', l: 'Ordinateurs', i: 'computer' },
              { r: '12/rights', l: 'Droits étendus', i: 'acl' },
              { r: '12/policy', l: 'Stratégie du pilote', i: 'gpo' },
            ],
          },
          {
            r: '4',
            l: 'Autorité de certification (Local)',
            i: 'ca',
            kids: [
              {
                r: '4/issued',
                l: 'Aurora-CA01',
                i: 'ca',
                kids: [
                  { r: '4/issued', l: 'Certificats délivrés', i: 'folder' },
                  { r: '4/requests', l: 'Demandes en attente', i: 'folder' },
                  { r: '4/templates', l: 'Modèles de certificats', i: 'folder' },
                ],
              },
            ],
          },
          {
            r: '13',
            l: 'DNS',
            i: 'dns',
            kids: [
              {
                r: '13/zone',
                l: 'SRV-AD01.aurora.local',
                i: 'server',
                kids: [
                  {
                    r: '13/zone',
                    l: 'Zones de recherche directe',
                    i: 'folder',
                    kids: [
                      { r: '13/zone', l: 'aurora.local', i: 'zone' },
                      { r: '13/services', l: '_msdcs.aurora.local', i: 'zone' },
                    ],
                  },
                  { r: '13/lookup', l: 'Résolution de noms', i: 'search' },
                ],
              },
            ],
          },
          {
            r: '9',
            l: 'Observateur d’événements (SRV-WEC01)',
            i: 'log',
            kids: [
              {
                r: '10/changes',
                l: 'Affichages personnalisés',
                i: 'folder',
                kids: [
                  { r: '10/changes', l: 'Modifications de la mission', i: 'filter' },
                  { r: '10/saved', l: 'Filtres enregistrés', i: 'filter' },
                ],
              },
              {
                r: '10/security',
                l: 'Journaux Windows',
                i: 'folder',
                kids: [
                  { r: '10/security', l: 'Sécurité', i: 'logfile' },
                  { r: '9', l: 'Événements transférés', i: 'logfile' },
                ],
              },
              {
                r: '5',
                l: 'Abonnements',
                i: 'folder',
                kids: [
                  { r: '5/sources', l: 'DC-Securite', i: 'sub' },
                  { r: '5/tests', l: 'Recette de bout en bout', i: 'filter' },
                  { r: '5/settings', l: 'Conservation des archives', i: 'filter' },
                ],
              },
            ],
          },
          {
            r: '6',
            l: 'Microsoft Entra Cloud Sync',
            i: 'cloud',
            kids: [
              { r: '6/agents', l: 'Agents de provisionnement', i: 'server' },
              { r: '6/scope', l: 'Étendue', i: 'filter' },
              { r: '6/preview', l: 'Provisionnement à la demande', i: 'search' },
              { r: '6/runs', l: 'Journaux de provisionnement', i: 'logfile' },
            ],
          },
          { r: '8', l: 'Analyse des chemins d’attaque', i: 'graph' },
          {
            r: '7',
            l: 'Applications métier',
            i: 'app',
            kids: [
              { r: '7/services', l: 'Dépendances', i: 'app' },
              { r: '7/tests', l: 'Recettes', i: 'filter' },
              { r: '7/recovery', l: 'Reprise de la forêt', i: 'server' },
            ],
          },
          { r: '11', l: 'Annuaire RH', i: 'book' },
          {
            r: '14',
            l: 'Rapports',
            i: 'report',
            kids: [
              { r: '14/snapshots', l: 'Relevés', i: 'filter' },
              { r: '14/files', l: 'Fichiers PowerShell', i: 'folder' },
            ],
          },
        ],
      };
    }
    // Route de référence pour la sélection : une fiche objet sélectionne son OU.
    function anchorRoute() {
      if (view === 1 && parts[1] === 'object') {
        try {
          return path(1, 'unit', A.object(L, parts[2]).OU);
        } catch {
          return '1';
        }
      }
      if (view === 2 && parts[1] === 'policy') return path(2, 'policy', parts[2], 'scope');
      if (view === 4 && parts[1] === 'template') return '4/templates';
      if (view === 12 && parts[1] === 'machine') return '12/machine';
      if (view === 9 || (view === 10 && !['changes', 'saved'].includes(parts[1] || 'changes')))
        return view === 9 ? '9' : '10/security';
      if (view === 5 && !parts[1]) return '5/sources';
      if (view === 6 && !parts[1]) return '6/agents';
      if (view === 7 && !parts[1]) return '7/services';
      if (view === 10 && !parts[1]) return '10/changes';
      if (view === 13 && !parts[1]) return '13/zone';
      if (view === 0) return '0';
      return route;
    }
    function locate(model) {
      const want = anchorRoute();
      let best = null;
      const walk = (n, trail) => {
        const k = trail ? trail + '>' + n.r : n.r;
        const score =
          n.r === want ? 1000 + trail.length : want.startsWith(n.r + '/') ? n.r.length : -1;
        if (score >= 0 && (!best || score > best.score)) best = { score, k, n };
        for (const c of n.kids || []) walk(c, k);
      };
      walk(model, '');
      return best;
    }
    function treeHtml(model, chosen) {
      const open = new Set(expanded);
      if (chosen)
        chosen.k
          .split('>')
          .reduce((acc, x) => {
            const k = acc ? acc + '>' + x : x;
            open.add(k);
            return k;
          }, '');
      for (const k of closed) open.delete(k);
      const item = (n, trail, depth) => {
        const k = trail ? trail + '>' + n.r : n.r;
        const kids = n.kids || [];
        const isOpen = kids.length && open.has(k);
        const sel = chosen && chosen.k === k;
        return `<li role="treeitem" aria-level="${depth + 1}"${kids.length ? ` aria-expanded="${!!isOpen}"` : ''} aria-selected="${!!sel}"><div class="mmc-row${sel ? ' is-sel' : ''}" style="--d:${depth}">${kids.length ? `<button type="button" class="mmc-tw" data-do="tog" data-val="${esc(k)}" aria-label="${isOpen ? 'Réduire' : 'Développer'} ${esc(n.l)}">${isOpen ? '▾' : '▸'}</button>` : '<span class="mmc-tw"></span>'}<button type="button" class="mmc-node" data-do="nav" data-val="${esc(n.r)}" title="${esc(n.l)}">${icon(n.i)}<span>${esc(n.l)}</span></button></div>${isOpen ? `<ul role="group">${kids.map((c) => item(c, k, depth + 1)).join('')}</ul>` : ''}</li>`;
      };
      return `<ul role="tree" aria-label="Arborescence de la console">${item(model, '', 0)}</ul>`;
    }
    function parentRoute(model, chosen) {
      if (!chosen) return '0';
      const keys = chosen.k.split('>');
      return keys.length > 2 ? keys[keys.length - 2] : '0';
    }
    function exportList() {
      const first = [...registry.values()][0];
      if (!first) throw Error('Aucune liste à exporter dans ce volet.');
      return commit(
        () => A.saveReport(L, 'liste-' + (selectedNode?.n.l || 'mmc').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30), first.rows),
        (file) => 'Liste exportée dans ' + file,
      );
    }
    function frame(body, model, chosen) {
      const trail = chosen
        ? chosen.k
            .split('>')
            .map((r, i, all) => {
              let n = model;
              for (const x of all.slice(1, i + 1)) n = (n.kids || []).find((c) => c.r === x) || n;
              return n.l;
            })
        : ['Racine de la console'];
      const title = trail.at(-1);
      const sections = side
        .concat([
          {
            title: title,
            list: [
              bind('Actualiser', () => {
                paint();
                feedback('Affichage actualisé.');
              }, 'act'),
              registry.size ? bind('Exporter la liste…', exportList, 'act') : '',
              bind(mmc.desc ? 'Masquer la barre de description' : 'Afficher la barre de description', () => {
                mmc.desc = !mmc.desc;
                paint();
              }, 'act'),
              bind('Aide', () => feedback(intro[view]), 'act'),
            ].filter(Boolean),
          },
        ])
        .reverse();
      const menu = (label, items) =>
        `<details class="mmc-menu-item"><summary>${esc(label)}</summary><div class="mmc-drop" role="menu">${items.join('') || '<span class="mmc-off">(vide)</span>'}</div></details>`;
      const toolbar = [
        tool('back', 'Précédent', () => step(-1), undefined, history.at === 0),
        tool('fwd', 'Suivant', () => step(1), undefined, history.at >= history.list.length - 1),
        tool('up', 'Monter d’un niveau', () => go(parentRoute(model, chosen))),
        '<i class="mmc-sep"></i>',
        tool('pane', 'Afficher/Masquer l’arborescence de la console', () => {
          mmc.tree = !mmc.tree;
          paint();
        }, mmc.tree),
        tool('refresh', 'Actualiser', () => {
          paint();
          feedback('Affichage actualisé.');
        }),
        tool('export', 'Exporter la liste', exportList, undefined, !registry.size),
        '<i class="mmc-sep"></i>',
        tool('props', 'Propriétés', () => feedback('Sélectionne un objet puis ouvre ses propriétés.'), undefined, view !== 1),
        tool('help', 'Aide', () => feedback(intro[view])),
        '<i class="mmc-sep"></i>',
        tool('actions', 'Afficher/Masquer le volet Actions', () => {
          mmc.actions = !mmc.actions;
          paint();
        }, mmc.actions),
      ].join('');
      const count = registry.size ? [...registry.values()][0].rows.length + ' objet(s)' : '';
      return `<div class="mmc" data-tree="${mmc.tree}" data-actions="${mmc.actions}">
 <div class="mmc-caption">${icon('mmc')}<span>Aurora-T0 - [${esc(trail.join('\\'))}]</span><i aria-hidden="true">─ ☐ ✕</i></div>
 <div class="mmc-menubar">${menu('Fichier', ['<span class="mmc-off">Options…</span>', '<span class="mmc-off">Quitter</span>'])}${menu('Action', sections.flatMap((s) => s.list))}${menu('Affichage', [
   bind((mmc.tree ? '✓ ' : '') + 'Arborescence de la console', () => { mmc.tree = !mmc.tree; paint(); }, 'act'),
   bind((mmc.actions ? '✓ ' : '') + 'Volet Actions', () => { mmc.actions = !mmc.actions; paint(); }, 'act'),
   bind((mmc.desc ? '✓ ' : '') + 'Barre de description', () => { mmc.desc = !mmc.desc; paint(); }, 'act'),
 ])}${menu('Favoris', ['<span class="mmc-off">Ajouter aux favoris…</span>'])}${menu('Fenêtre', ['<span class="mmc-off">Nouvelle fenêtre</span>'])}${menu('?', [bind('Rubriques d’aide', () => feedback(intro[view]), 'act')])}</div>
 <div class="mmc-toolbar" role="toolbar" aria-label="Barre d’outils standard">${toolbar}</div>
 <div class="mmc-body">
  <nav class="mmc-tree" aria-label="Arborescence de la console">${treeHtml(model, chosen)}</nav>
  <main class="mmc-pane"><div class="mmc-head"><h3 tabindex="-1">${icon(chosen?.n.i || 'folder')}${esc(title)}</h3></div>${mmc.desc ? `<p class="mmc-desc">${esc(intro[view])}</p>` : ''}<div class="ad-live" role="status" aria-live="polite"></div><div class="mmc-content">${body}</div></main>
  <aside class="mmc-actions" aria-label="Actions"><div class="mmc-actions-title">Actions</div>${sections
    .map((s) => `<section><h5>${esc(s.title)} <span aria-hidden="true">▴</span></h5>${s.list.join('')}</section>`)
    .join('')}</aside>
 </div>
 <div class="mmc-status"><span>${esc(count)}</span><span>Connecté en tant que AURORA\\adm-ql01 · Révision ${L.rev} · Lot ${L.n}</span></div>
</div>`;
    }
    function tool(name, title, fn, pressed, disabled) {
      const id = String(++counter);
      commands.set(id, fn);
      return `<button type="button" class="ad-tool${pressed ? ' is-on' : ''}" data-do="run" data-val="${id}" title="${esc(title)}" aria-label="${esc(title)}"${pressed !== undefined ? ` aria-pressed="${!!pressed}"` : ''}${disabled ? ' disabled' : ''}>${icon('t-' + name)}</button>`;
    }
    function step(delta) {
      const next = history.at + delta;
      if (next < 0 || next >= history.list.length) return;
      history.at = next;
      go(history.list[next], true);
    }
    function paint() {
      decode();
      last = L.rev;
      commands.clear();
      registry.clear();
      counter = 0;
      side = [];
      let body;
      try {
        body = views[view]();
      } catch (e) {
        body =
          note(e.message, 'attention') +
          actions(nav('Revenir à la vue principale', view), nav('Plan de changement', 0));
        if (e instanceof TypeError || e instanceof ReferenceError) console.error(e);
      }
      const model = treeModel();
      const chosen = locate(model);
      selectedNode = chosen;
      root.innerHTML = frame(body, model, chosen);
      const tree = get('.mmc-tree'),
        sel = get('.mmc-row.is-sel');
      if (tree && sel && (sel.offsetTop < tree.scrollTop || sel.offsetTop > tree.scrollTop + tree.clientHeight - 24))
        tree.scrollTop = Math.max(0, sel.offsetTop - 60);
    }
    function click(e) {
      const b = e.target.closest('[data-do]');
      if (!b || !root.contains(b)) return;
      const value = b.dataset.val;
      try {
        switch (b.dataset.do) {
          case 'close':
            b.closest('dialog')?.close();
            break;
          case 'nav':
            go(value);
            break;
          case 'tog':
            if (expanded.has(value) && !closed.has(value)) {
              expanded.delete(value);
              closed.add(value);
            } else {
              closed.delete(value);
              expanded.add(value);
            }
            L.ui.open = [...expanded];
            paint();
            break;
          case 'edit':
            properties(A.byKey[value]);
            break;
          case 'run':
            commands.get(value)?.();
            break;
          case 'page':
          case 'reverse':
          case 'sortcol':
            updateList(b, b.dataset.do);
            break;
          case 'sel':
            if (local.sel === value && e.detail === 0) {
              const tr = b.closest('tr[data-open]');
              if (tr?.dataset.open) go(tr.dataset.open);
              break;
            }
            local.sel = value;
            paint();
            root.querySelector(`[data-do="sel"][data-val="${CSS.escape(value)}"]`)?.focus();
            break;
          case 'pick': {
            const [key, item] = value.split('|');
            local[key] = item;
            paint();
            break;
          }
        }
      } catch (err) {
        feedback(err.message, true);
        get('.ad-live')?.scrollIntoView({ block: 'nearest' });
      }
    }
    function submit(e) {
      if (!e.target.matches('form[data-form]')) return;
      e.preventDefault();
      if (['props', 'tpl'].includes(e.target.dataset.form)) {
        try {
          (e.target.dataset.form === 'tpl' ? applyTemplate : applySheet)(e.target, e.submitter?.value !== 'apply');
        } catch (err) {
          feedback(err.message, true);
        }
        return;
      }
      const f = Object.fromEntries(new FormData(e.target));
      try {
        switch (e.target.dataset.form) {
          case 'access':
            local.principal = f.principal;
            paint();
            break;
          case 'scope':
            go(path(3, 'unit', f.unit));
            break;
          case 'result':
            go(path(2, 'result', f.machine));
            break;
          case 'laps':
            go(path(12, 'machine', f.machine));
            break;
          case 'reader':
            local.actor = f.actor;
            paint();
            break;
          case 'lookup':
            go(path(13, 'lookup', f.name.trim()));
            break;
          case 'graph':
            go(path(8, 'filter', f.source, f.asset, f.relation, f.max));
            break;
          case 'events':
            if (f.start && f.end && f.end < f.start)
              throw Error('La date de fin précède la date de début.');
            if (
              f.event &&
              !/^(?:\d+|Aurora)(?:[,\s]+(?:\d+|Aurora))*$/i.test(f.event.trim())
            )
              throw Error('Saisis des identifiants séparés par des virgules.');
            go(logRoute(view, f, f.summary));
            break;
          case 'correlate':
            local.nearKey = f.key;
            local.nearMinutes = f.minutes;
            paint();
            break;
        }
      } catch (err) {
        feedback(err.message, true);
      }
    }
    root.addEventListener('click', click);
    root.addEventListener('dblclick', (e) => {
      const tr = e.target.closest('tr[data-open]');
      if (tr?.dataset.open && root.contains(tr)) go(tr.dataset.open);
    });
    root.addEventListener('submit', submit);
    root.addEventListener('input', (e) => {
      if (e.target.matches('[data-list] input[name=query]'))
        updateList(e.target, 'query');
    });
    root.addEventListener('change', (e) => {
      if (e.target.matches('[data-list] select[name=sort]')) updateList(e.target, 'sort');
    });
    root.addEventListener('keydown', (e) => {
      if (e.target.matches('.ad-node') && ['Enter', ' '].includes(e.key)) {
        e.preventDefault();
        click(e);
      }
    });
    paint();
    ctx.setUrl(A.base + route);
    const timer = setInterval(() => {
      if (last !== L.rev && !get('dialog')) paint();
    }, 350);
    return {
      go,
      destroy() {
        clearInterval(timer);
        get('dialog')?.close();
        commands.clear();
        registry.clear();
        root.remove();
      },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);

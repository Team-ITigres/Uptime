(function (G) {
  'use strict';
  const A = G.AurAD;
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
  const edit = (key, label) => button('edit', key, label || A.byKey[key].label);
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
  const titleFor = (items, key) => items.find((x) => x[0] === key)?.[1] || key;
  const genericCell = (value) => esc(display(value) || '—');
  function table(rows, columns, caption = 'Résultats') {
    if (!rows.length) return empty('Aucun enregistrement dans cette sélection.');
    const cols = (columns || Object.keys(rows[0])).map((x) =>
      typeof x === 'string' ? [x, x] : x,
    );
    return `<div class="ad-scroll" tabindex="0" aria-label="${esc(caption)}"><table>
 <thead><tr>${cols.map(([, title]) => `<th scope="col">${esc(title)}</th>`).join('')}</tr></thead>
 <tbody>${rows.map((row, i) => `<tr>${cols.map(([k, , render]) => `<td>${render ? render(row, i) : genericCell(row[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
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
  const objectColumns = [
    ['Name', 'Objet', (r) => showObject(r.Name)],
    ['ObjectClass', 'Classe', (r) => esc(classNames[r.ObjectClass])],
    ['OU', 'OU', (r) => showOu(r.OU)],
    ['DisplayName', 'Nom complet', (r) => genericCell(r.DisplayName || r.Description)],
    [
      'Enabled',
      'État',
      (r) =>
        r.ObjectClass === 'group'
          ? esc(r.Members.length + ' membres')
          : verdict(r.Enabled, 'Actif', 'Suspendu'),
    ],
  ];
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
    function go(next) {
      get('dialog')?.close();
      route = String(next || '0');
      local = {};
      decode();
      if (view === 0 && !/^0(?:\/[1-8])?$/.test(route)) route = '0';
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
        const size = config.size || 15,
          pages = Math.max(1, Math.ceil(filtered.length / size));
        state.page = Math.max(0, Math.min(pages - 1, state.page));
        const visible = filtered.slice(state.page * size, (state.page + 1) * size);
        const step = (value, label, disabled) =>
          `<button type="button" data-do="page" data-val="${value}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
        return (
          `<div class="ad-count" aria-live="polite">${filtered.length} sur ${rows.length} · page ${state.page + 1} / ${pages}</div>` +
          table(visible, columnsList, config.title) +
          `<div class="ad-pager">${step(0, 'Début', !state.page)}${step(state.page - 1, 'Précédent', !state.page)}${step(state.page + 1, 'Suivant', state.page === pages - 1)}${step(pages - 1, 'Fin', state.page === pages - 1)}</div>`
        );
      };
      registry.set(id, { state, draw });
      return `<section class="ad-browser" data-list="${esc(id)}"><div class="ad-tools">
 ${input('query', 'Rechercher', state.text, 'search', 'placeholder="Nom, état, valeur…"')}
 ${select('sort', 'Trier par', [['', 'Ordre initial'], ...sortable.map(([k, label]) => [k, label])], state.order)}
 ${button('reverse', '', state.reverse ? 'Décroissant ↓' : 'Croissant ↑')}</div><div class="ad-results">${draw()}</div></section>`;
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
      if (operation === 'query') state.text = target.value;
      const results = container.querySelector('.ad-results');
      results.innerHTML = draw();
      if (operation === 'page') results.querySelector('.ad-scroll')?.focus();
    }
    function card(r) {
      const row = A.evaluate(L, r);
      return `<article class="ad-card"><small>Lot ${r.n} · ${esc(A.views[r.view])}</small>
 <h4>${esc(r.label)}</h4><div>${status(row.Effective, row.Value)} ${row.Missing ? '<small>Prérequis · ' + esc(row.Missing) + '</small>' : ''}</div>
 <p>${esc(r.t)}</p>${edit(r.key, 'Propriétés · ' + r.key)}</article>`;
    }
    const controls = (v, keys) =>
      `<div class="ad-grid">${A.rules
        .filter((r) => (keys ? keys.includes(r.key) : r.view === v))
        .map(card)
        .join('')}</div>`;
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
      return (
        metrics({
          'Fiches RH': A.directory.length,
          'Chemins T0': h.paths,
          'Vente disponible': yes(h.caisse),
          Modifications: L.rev,
        }) +
        `<div class="ad-lots">${A.labs.map((lb) => button('nav', '0/' + lb.n, 'Lot ' + lb.n, lot === lb.n ? 'active' : 'btn')).join('')}</div>` +
        `<div class="ad-overview"><div><small>${esc(lab.level)} · ${lab.mins} min</small><h3>${esc(lab.title)}</h3></div><div><b>${objectives} / ${lab.objectives.length} objectifs</b><progress value="${objectives}" max="${lab.objectives.length}"></progress></div></div>` +
        actions(
          bind(local.only ? 'Tous les contrôles' : 'Écarts uniquement', () => {
            local.only = !local.only;
            paint();
          }),
          nav('Relevés et rapports', 14),
          nav('Voir les chemins', 8),
        ) +
        (local.only && count === rules.length
          ? note(
              'Les valeurs attendues sont en place. Vérifie aussi les objectifs de continuité du lot.',
            )
          : `<div class="ad-grid">${rules
              .filter((r) => !local.only || !A.ready(L, r))
              .map(card)
              .join('')}</div>`) +
        disclosure(
          'Vérifications de fin de lot',
          lab.objectives
            .map(
              (o) => `<p>${verdict(o.c(L, A), 'Validé', 'En attente')} ${esc(o.t)}</p>`,
            )
            .join(''),
        ) +
        disclosure(
          'Contrôleurs et rôles',
          table(
            A.hosts.slice(0, 2).map(([Nom, , , Rôle], i) => ({
              Nom,
              Rôle,
              Adresse: A.dnsRows(L, Nom)[0]?.RecordData,
              Site: i ? 'Stade' : 'Siège',
            })),
          ) + actions(nav('Zone DNS', 13), nav('Collecte WEF', 5)),
        )
      );
    }
    function tree(selected, rows, target = 1) {
      const branch = (name, depth) => {
        const child = L.units
          .filter((x) => x.parent === name)
          .sort((a, b) => a.Name.localeCompare(b.Name, 'fr'));
        const count = rows.filter((x) => x.OU === name).length;
        return `<li><div class="ad-branch" style="--ad-depth:${depth}">${button('nav', path(target, 'unit', name), name === A.root ? 'aurora.local' : name, selected === name ? 'active' : 'link')}<small>${count || ''}</small></div>${child.length ? '<ul>' + child.map((x) => branch(x.Name, depth + 1)).join('') + '</ul>' : ''}</li>`;
      };
      return `<aside class="ad-tree"><h4>Unités d’organisation</h4><ul>${branch(A.root, 0)}</ul></aside>`;
    }
    function newObject(ou) {
      const choices = unitChoices(L).slice(1);
      modal(
        'Nouvel objet',
        select('kind', 'Type', [
          ['user', 'Utilisateur'],
          ['group', 'Groupe global de sécurité'],
          ['unit', 'Unité d’organisation'],
        ]) +
          input(
            'name',
            'Identifiant ou nom de l’OU',
            '',
            'text',
            'required maxlength="64"',
          ) +
          select(
            'parent',
            'Conteneur parent',
            [A.root, ...choices],
            ou === A.root ? 'Personnel' : ou,
          ) +
          input('description', 'Description') +
          note(
            'Les comptes créés sont suspendus. Le provisionnement des secrets se déroule hors de cette console.',
          ),
        (f) => {
          const name = f.name.trim();
          if (f.kind === 'unit') {
            A.newUnit(L, name, f.parent, f.description);
            return { route: path(1, 'unit', name) };
          }
          A.newObject(L, f.kind, name, f.parent, { Description: f.description });
          return { route: path(1, 'object', name, 'general') };
        },
        'Créer',
      );
    }
    function changeMember(group = 'Support', member, remove = false) {
      const rows = A.objects(L),
        names = rows.map((x) => x.Name);
      modal(
        'Appartenance directe',
        select('group', 'Groupe', groupChoices(L), group) +
          select(
            'mode',
            'Action',
            [
              ['add', 'Ajouter'],
              ['remove', 'Retirer'],
            ],
            remove ? 'remove' : 'add',
          ) +
          select('member', 'Membre', names, member || 'lea') +
          '<div class="ad-preview" aria-live="polite"></div>' +
          note(
            'Une imbrication transmet les autorisations du groupe cible. Les cycles et le retrait des comptes de reprise sont refusés.',
          ),
        (f) => {
          A.membership(L, f.group, [f.member], f.mode === 'add');
        },
        'Appliquer',
        (form, read) => {
          const update = () => {
            const f = read();
            const entry = L.groups[f.group];
            const valid =
              f.mode === 'add' ? !entry.includes(f.member) : entry.includes(f.member);
            form.querySelector('.ad-preview').innerHTML =
              facts({
                'Membres directs': entry,
                'Membres effectifs': A.members(L, f.group),
              }) +
              (valid
                ? ''
                : note(
                    f.mode === 'add'
                      ? 'Ce membre est déjà présent.'
                      : 'Ce membre est absent de la liste directe.',
                    'attention',
                  ));
            form.querySelector('[type=submit]').disabled = !valid;
          };
          form.onchange = update;
          update();
        },
      );
    }
    function directory() {
      if (parts[1] === 'object') return objectProperties(A.object(L, parts[2]));
      const unit = parts[1] === 'unit' ? A.unit(L, parts[2]) : A.root;
      const rows = A.objects(L),
        all = unit === A.root;
      const types = [
        ['all', 'Tous'],
        ['user', 'Utilisateurs'],
        ['group', 'Groupes'],
        ['computer', 'Ordinateurs'],
      ];
      const type = local.type || 'all';
      const scoped = all
        ? rows
        : A.searchBase(L, rows, unit, local.descendants ? 'Subtree' : 'OneLevel');
      const selected = scoped.filter((x) => type === 'all' || x.ObjectClass === type);
      const ancestors = A.lineage(L, unit);
      const ou = L.units.find((x) => x.Name === unit);
      const nested = L.units.filter((x) => x.parent === unit);
      const detail = ou
        ? disclosure(
            'Propriétés de l’unité',
            facts({
              Description: ou.Description,
              'Protection contre la suppression': ou.protectedOU,
            }) +
              actions(
                bind('Modifier', () =>
                  modal(
                    'Propriétés · ' + ou.Name,
                    input('description', 'Description', ou.Description) +
                      check(
                        'protect',
                        'Protéger contre la suppression accidentelle',
                        ou.protectedOU,
                      ),
                    (f) => {
                      A.editUnit(L, unit, {
                        Description: f.description,
                        protectedOU: !!f.protect,
                      });
                    },
                  ),
                ),
                nav('Héritage des stratégies', 2, 'unit', unit),
                nav('Délégations', 3, 'unit', unit),
              ),
          )
        : '';
      return (
        actions(
          bind('Nouvel objet', () => newObject(unit), 'primary'),
          bind('Modifier une appartenance', () => changeMember()),
          nav('Groupes de sécurité', 1, 'unit', 'Groupes'),
          nav('Délégations', 3),
        ) +
        `<div class="ad-split">${tree(unit, rows)}<section class="ad-work">
 <div class="ad-crumb">${ancestors.map(showOu).join(' / ')}</div>${code(A.ouDn(L, unit))}${detail}
 ${nested.length && !all ? actions(...nested.map((x) => showOu(x.Name))) : ''}
 <div class="ad-tabs">${types
   .map(([k, label]) =>
     bind(
       label,
       () => {
         local.type = k;
         local.directory = null;
         paint();
       },
       type === k ? 'active' : 'tab',
     ),
   )
   .join('')}</div>
 ${
   !all && nested.length
     ? bind(
         local.descendants ? 'Objets directs seulement' : 'Inclure les sous-unités',
         () => {
           local.descendants = !local.descendants;
           paint();
         },
       )
     : ''
 }
 ${browser('directory', selected, objectColumns, { size: 12, title: 'Objets de l’annuaire' })}</section></div>` +
        disclosure('Contrôles des comptes et des groupes', controls(1), true)
      );
    }

    function objectProperties(row) {
      const name = row.Name,
        user = row.ObjectClass === 'user',
        group = row.ObjectClass === 'group';
      const choices = {
        general: 'Général',
        account: group ? 'Membres' : 'Compte',
        parents: 'Membre de',
        acl: 'Sécurité',
        attrs: 'Attributs',
        events: 'Historique',
      };
      const tab = parts[3] || 'general';
      const parents = A.parents(L, name, true);
      const links = actions(
        showOu(row.OU),
        nav('Tous les objets', 1),
        nav('Vue du graphe', 8, 'node', name),
      );
      const top =
        links +
        `<div class="ad-identity"><span class="ad-monogram">${esc(name.slice(0, 2).toUpperCase())}</span>
 <div><small>${esc(classNames[row.ObjectClass])} · ${esc(row.OU)}</small><h3>${esc(row.DisplayName || name)}</h3>${esc(name)}</div>
 ${group ? status(true, row.Members.length + ' membres') : verdict(row.Enabled, 'Actif', 'Suspendu')}</div>` +
        tabs([1, 'object', name], choices, tab);
      function editFields() {
        const fields = user
          ? [
              'DisplayName',
              'Description',
              'Office',
              'Department',
              'EmailAddress',
              'UserPrincipalName',
            ]
          : group
            ? ['Description', 'ManagedBy']
            : ['Description', 'Location'];
        const labels = {
          DisplayName: 'Nom complet',
          Description: 'Description',
          Office: 'Bureau',
          Department: 'Département',
          EmailAddress: 'Adresse électronique',
          UserPrincipalName: 'Nom d’ouverture de session',
          ManagedBy: 'Responsable',
          Location: 'Emplacement',
        };
        modal(
          'Propriétés · ' + name,
          fields
            .map((k) =>
              input(
                k,
                labels[k],
                row[k] || '',
                k === 'EmailAddress' ? 'email' : 'text',
                k === 'UserPrincipalName' ? 'required' : '',
              ),
            )
            .join(''),
          (f) => {
            A.editObject(L, name, f);
          },
        );
      }
      function general() {
        const info = user
          ? {
              'Nom complet': row.DisplayName,
              Département: row.Department,
              Bureau: row.Office,
              'Courrier électronique': row.EmailAddress,
              UPN: row.UserPrincipalName,
            }
          : group
            ? {
                Étendue: row.GroupScope,
                Catégorie: row.GroupCategory,
                Responsable: row.ManagedBy,
              }
            : {
                DNS: row.DNSHostName,
                Système: row.OperatingSystem,
                Niveau: row.Tier,
                Emplacement: row.Location,
              };
        const move = () =>
          modal(
            'Déplacer ' + name,
            code(row.DistinguishedName) +
              select('unit', 'Nouvelle OU', unitChoices(L).slice(1), row.OU) +
              note(
                'Le déplacement change les stratégies héritées et les délégations. Vérifie ensuite les droits et la portée de la synchronisation.',
              ),
            (f) => {
              A.editObject(L, name, { OU: f.unit });
            },
            'Déplacer',
          );
        return (
          panel(
            'Identité',
            facts({
              ...info,
              Description: row.Description,
              'Nom distinctif': row.DistinguishedName,
              SID: row.SID,
            }),
            actions(bind('Modifier', editFields), bind('Déplacer', move)),
          ) +
          (user && A.staff[name]
            ? panel(
                'Référence RH',
                facts(A.staff[name]),
                nav('Registre RH', 11, 'account', name),
              )
            : '') +
          (!user && !group
            ? actions(
                nav('Résultat de stratégie', 2, 'result', name),
                nav('Windows LAPS', 12, 'machine', name),
                nav('Résolution DNS', 13, 'lookup', name),
              )
            : '')
        );
      }
      function members() {
        const all = A.members(L, name);
        const rows = A.objects(L);
        const direct = row.Members.map((id) => A.find(rows, id));
        const indirect = all.filter((id) => !row.Members.includes(id));
        return (
          metrics({
            Directs: direct.length,
            Effectifs: all.length,
            'Indirects uniquement': indirect.length,
          }) +
          panel(
            'Membres directs',
            table(direct, [
              ...objectColumns.slice(0, 3),
              [
                '',
                'Action',
                (r) => bind('Retirer', () => changeMember(name, r.Name, true)),
              ],
            ]),
            bind('Ajouter un membre', () => changeMember(name)),
          ) +
          panel(
            'Membres effectifs',
            table(
              all.map((id) => A.find(rows, id)),
              [
                ...objectColumns.slice(0, 2),
                [
                  '',
                  'Origine',
                  (r) =>
                    row.Members.includes(r.Name)
                      ? 'Directe'
                      : row.Members.filter((x) => A.members(L, x).includes(r.Name))
                          .map((show) => showObject(show))
                          .join(' '),
                ],
              ],
            ),
          ) +
          note(
            'Les groupes intermédiaires figurent dans les membres directs. La liste récursive affiche les comptes terminaux, y compris les comptes suspendus.',
          )
        );
      }
      function account() {
        const toggle = () =>
          confirm(
            row.Enabled ? 'Suspendre le compte' : 'Réactiver le compte',
            name +
              ' · Les sessions existantes doivent faire l’objet d’une vérification distincte.',
            () => A.enable(L, name, !row.Enabled),
          );
        const info = user
          ? {
              'Compte verrouillé': row.LockedOut,
              'Mot de passe sans expiration': row.PasswordNeverExpires,
              'Compte sensible, non délégable': row.AccountNotDelegated,
              'Dernière observation': row.LastLogonDate,
            }
          : { 'Nom DNS': row.DNSHostName, Système: row.OperatingSystem };
        return (
          panel(
            'État du compte',
            facts({ Identifiant: row.SamAccountName, Actif: row.Enabled, ...info }),
            actions(
              bind(row.Enabled ? 'Suspendre' : 'Réactiver', toggle),
              row.LockedOut
                ? bind('Déverrouiller', () =>
                    commit(() => A.editObject(L, name, { LockedOut: false })),
                  )
                : '',
            ),
          ) +
          (user
            ? panel(
                'Options de compte',
                actions(
                  bind('Modifier les options', () =>
                    modal(
                      'Options · ' + name,
                      check(
                        'sensitive',
                        'Compte sensible, non délégable',
                        row.AccountNotDelegated,
                      ) +
                        check(
                          'never',
                          'Le mot de passe n’expire jamais',
                          row.PasswordNeverExpires,
                        ),
                      (f) => {
                        A.editObject(L, name, {
                          AccountNotDelegated: !!f.sensitive,
                          PasswordNeverExpires: !!f.never,
                        });
                      },
                    ),
                  ),
                  nav('Authentifications', 9, 'account', name),
                ),
              )
            : panel(
                'Stratégies du poste',
                table(A.rsop(L, name).links, [
                  ['DisplayName', 'GPO', (r) => showGpo(r.DisplayName)],
                  ['Reason', 'Résultat'],
                ]),
                nav('Rapport complet', 2, 'result', name),
              )) +
          (name === 'PC-LEA' || name === 'adm-ql01'
            ? controls(
                null,
                name === 'PC-LEA' ? ['session'] : ['session', 'aes', 'protected'],
              )
            : '')
        );
      }
      function memberships() {
        return (
          panel(
            'Appartenances directes et héritées',
            table(
              parents.map((g) => ({ g })),
              [
                ['g', 'Groupe', (r) => showObject(r.g, 'account')],
                [
                  '',
                  'Origine',
                  (r) => (row.MemberOf.includes(r.g) ? 'Directe' : 'Imbriquée'),
                ],
                [
                  '',
                  'Action',
                  (r) =>
                    row.MemberOf.includes(r.g)
                      ? bind('Retirer', () => changeMember(r.g, name, true))
                      : nav('Voir les membres', 1, 'object', r.g, 'account'),
                ],
              ],
            ),
            bind('Ajouter à un groupe', () => changeMember('Support', name)),
          ) +
          note(
            'Le calcul parcourt les groupes globaux du laboratoire. Les groupes principaux et les jetons de sessions déjà ouverts restent hors de ce calcul.',
          )
        );
      }
      function security() {
        const rows = A.objectACL(L, row);
        const principal = local.principal || 'lea';
        const rights = A.access(L, principal, row);
        return (
          panel(
            'Autorisations sur cet objet',
            aclTable(rows),
            nav('Gérer les délégations', 3, 'unit', row.OU),
          ) +
          panel(
            'Accès effectif',
            `<form data-form="access" class="ad-inline">${select(
              'principal',
              'Compte à vérifier',
              A.users(L).map((x) => x.Name),
              principal,
            )}<button type="submit">Calculer</button></form>` +
              hint(
                'Les résultats portent sur les entrées positives modélisées pour ' +
                  principal +
                  '. Les entrées de refus et les privilèges locaux ne sont pas inclus.',
              ) +
              table(rights, [
                ['Trustee', 'Via'],
                ['Right', 'Droit'],
                ['Target', 'Origine'],
                [
                  'Effective',
                  'État',
                  (r) => verdict(r.Effective, 'Applicable', 'Neutralisé'),
                ],
              ]),
          )
        );
      }
      function history() {
        return panel(
          'Journal des modifications',
          table(
            L.ev
              .filter((x) =>
                [x.Target, x.Before, x.After].some((t) => String(t).includes(name)),
              )
              .reverse(),
          ),
          nav('Journal complet', 10),
        );
      }
      const render = {
        general,
        account: group ? members : account,
        parents: memberships,
        acl: security,
        attrs: () =>
          browser(
            'attributes',
            Object.entries(row).map(([Attribute, Value]) => ({ Attribute, Value })),
            ['Attribute', ['Value', 'Valeur']],
          ),
        events: history,
      };
      return top + (Object.hasOwn(render, tab) ? render[tab] : general)();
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
    function gpmc() {
      const section = parts[1] || 'policies';
      const menu = {
        policies: 'Objets GPO',
        unit: 'Liaisons et héritage',
        result: 'Résultat de stratégie',
        backups: 'Sauvegardes',
        profiles: 'Profils Aurora',
      };
      const bar = tabs([2], menu, section === 'policy' ? 'policies' : section);
      if (section === 'policy') return bar + policyDetail(A.policy(L, parts[2]));
      if (section === 'unit') return bar + inheritance(parts[2] || 'Pilote');
      if (section === 'result') return bar + resultant(parts[2] || 'PC-TEST');
      if (section === 'profiles') return bar + controls(2);
      if (section === 'backups') {
        const rows = L.policy.backups.slice().reverse();
        return (
          bar +
          panel(
            'Copies de stratégie',
            note(
              'Une copie conserve la configuration propre à la GPO. Les liaisons, les profils métier Aurora et les droits de Support sur GPO-DC se gèrent séparément.',
            ) +
              table(rows, [
                ['DisplayName', 'Objet', (r) => showGpo(r.DisplayName)],
                ['Version', 'Version'],
                ['Comment', 'Commentaire'],
                ['Path', 'Chemin'],
                [
                  '',
                  'Action',
                  (r) =>
                    bind('Restaurer', () =>
                      confirm(
                        'Restaurer la copie',
                        r.DisplayName + ' · version ' + r.Version + ' · ' + r.Comment,
                        () => A.restorePolicy(L, r.BackupId),
                        'Restaurer',
                      ),
                    ),
                ],
              ]),
          )
        );
      }
      const rows = A.policyRows(L).map((x) => ({
        ...x,
        Links: A.links(L).filter((l) => l.DisplayName === x.DisplayName).length,
      }));
      const add = () =>
        modal(
          'Nouvel objet de stratégie',
          input('name', 'Nom', '', 'text', 'required maxlength="64"') +
            input('description', 'Description') +
            note(
              'La stratégie sera créée sans liaison. Vérifie les paramètres puis sélectionne l’unité cible.',
            ),
          (f) => {
            const item = A.addPolicy(L, f.name.trim(), f.description);
            return { route: path(2, 'policy', item.DisplayName, 'scope') };
          },
          'Créer',
        );
      return (
        bar +
        actions(
          bind('Nouvelle GPO', add, 'primary'),
          bind('Lier une GPO existante', () => linkEditor(null, 'Pilote')),
          nav('Calculer le résultat', 2, 'result', 'PC-TEST'),
        ) +
        browser('policies', rows, [
          ['DisplayName', 'Nom', (r) => showGpo(r.DisplayName)],
          ['Links', 'Liaisons'],
          ['Profile', 'Profil'],
          ['Version', 'Version'],
          ['Description', 'Description'],
        ]) +
        disclosure('Réglages de stratégie des lots', controls(2), true)
      );
    }
    function policyDetail(g) {
      const name = g.DisplayName,
        tab = parts[3] || 'scope';
      const links = A.links(L).filter((x) => x.DisplayName === name);
      const menu = {
        scope: 'Étendue',
        settings: 'Paramètres',
        permissions: 'Délégation',
        detail: 'Détails',
      };
      const backup = () =>
        modal(
          'Sauvegarder ' + name,
          input('comment', 'Commentaire', '', 'text', 'required') +
            code('C:\\Users\\adm-ql01'),
          (f) => {
            A.backupPolicy(L, name, 'C:\\Users\\adm-ql01', f.comment);
            return { route: path(2, 'backups') };
          },
          'Sauvegarder',
        );
      const head =
        `<div class="ad-bar"><h3>${esc(name)}</h3>${actions(
          bind('Sauvegarder', backup),
          bind('Créer une liaison', () => linkEditor(null, 'Pilote', name)),
        )}</div>` + tabs([2, 'policy', name], menu, tab);
      if (tab === 'detail')
        return (
          head +
          panel(
            'Identification',
            facts({
              Nom: name,
              Description: g.Description,
              Propriétaire: g.Owner,
              Domaine: g.DomainName,
              GUID: g.Id,
              Version: g.version,
              État: g.GpoStatus,
            }),
            bind('Modifier', () =>
              modal(
                'Configuration · ' + name,
                input('description', 'Description', g.Description) +
                  select(
                    'state',
                    'État de la GPO',
                    [
                      'AllSettingsEnabled',
                      'ComputerSettingsDisabled',
                      'UserSettingsDisabled',
                      'AllSettingsDisabled',
                    ],
                    g.GpoStatus,
                  ),
                (f) => {
                  A.change(
                    L,
                    name,
                    g,
                    {
                      Description: f.description,
                      GpoStatus: f.state,
                      version: g.version + 1,
                    },
                    5136,
                  );
                },
              ),
            ),
          )
        );
      if (tab === 'permissions') return head + permissionPanel(g, false);
      if (tab === 'settings') return head + registryPanel(g);
      return (
        head +
        panel('Liaisons', linkTable(links)) +
        permissionPanel(g, true) +
        (g.key
          ? controls(
              null,
              name === 'Windows-LAPS'
                ? ['laps', 'encrypt']
                : name === 'GPO-DC'
                  ? ['link', 'audit']
                  : [g.key],
            )
          : '')
      );
    }
    function permissionPanel(g, filterOnly) {
      const name = g.DisplayName;
      const rows = A.permissions(L, name).filter(
        (x) => !filterOnly || x.Permission === 'GpoApply',
      );
      function editPermission(row) {
        const fixed = name === 'GPO-DC' && row?.Trustee === 'Support';
        const levels = fixed ? ['GpoRead', 'GpoEdit'] : ['GpoApply', 'GpoRead', 'None'];
        const principals = [
          'Authenticated Users',
          ...groupChoices(L),
          ...machineChoices(L),
        ];
        modal(
          'Autorisations · ' + name,
          (row
            ? facts({ Principal: row.Trustee })
            : select('principal', 'Principal', principals)) +
            select('level', 'Autorisation', levels, row?.Permission) +
            note(
              'GpoApply combine lecture et application. GpoRead conserve la lecture seule. None retire l’entrée de ce principal.',
            ),
          (f) => {
            A.setPermission(L, name, row?.Trustee || f.principal, f.level, true);
          },
        );
      }
      return panel(
        filterOnly ? 'Filtrage de sécurité' : 'Autorisations déléguées',
        table(rows, [
          ['Trustee', 'Principal'],
          ['Permission', 'Autorisation'],
          [
            '',
            'Action',
            (r) =>
              r.Trustee === 'Domain Admins'
                ? 'Reprise'
                : bind('Modifier', () => editPermission(r)),
          ],
        ]) +
          hint(
            filterOnly
              ? 'Une stratégie sans principal autorisé à l’appliquer est ignorée. Contrôle le résultat sur le poste concerné.'
              : 'Un droit d’édition porte sur la stratégie. La délégation de liaison se gère sur le conteneur.',
          ),
        bind('Ajouter un principal', () => editPermission()),
      );
    }
    function registryPanel(g) {
      const name = g.DisplayName;
      function form(row) {
        modal(
          'Paramètre de registre',
          input(
            'key',
            'Clé',
            row?.Key || 'HKLM\\Software\\Policies\\Aurora',
            'text',
            'required',
          ) +
            input('name', 'Nom de la valeur', row?.ValueName || '', 'text', 'required') +
            select('type', 'Type', ['DWord', 'String', 'ExpandString'], row?.Type) +
            input('value', 'Données', row?.Value ?? '', 'text', 'required') +
            note(
              'Le rapport ordinateur évalue les entrées HKLM. Le modèle accepte aussi les valeurs HKCU pour l’inventaire.',
            ),
          (f) => {
            A.registry(L, name, f.key, f.name, { Type: f.type, Value: f.value });
          },
          'Enregistrer',
        );
      }
      return (
        (g.key ? controls(null, [g.key]) : '') +
        panel(
          'Paramètres du registre',
          table(g.registry, [
            ['Key', 'Clé'],
            ['ValueName', 'Nom'],
            ['Type', 'Type'],
            ['Value', 'Valeur'],
            [
              '',
              'Actions',
              (r) =>
                actions(
                  bind('Modifier', () => form(r)),
                  bind('Supprimer', () =>
                    confirm('Supprimer cette valeur', r.Key + ' · ' + r.ValueName, () =>
                      A.registry(L, name, r.Key, r.ValueName, null),
                    ),
                  ),
                ),
            ],
          ]),
          bind('Nouvelle valeur', () => form()),
        ) +
        disclosure(
          'Équivalent PowerShell',
          code(
            'Get-GPRegistryValue -Name "' +
              name +
              '" -Key "HKLM\\Software\\Policies\\Aurora"',
          ),
        )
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
        ['Order', 'Ordre'],
        ['DisplayName', 'GPO', (r) => showGpo(r.DisplayName)],
        ['Target', 'Cible', (r) => nav(r.Target, 2, 'unit', r.Target)],
        ['Enabled', 'Actif', (r) => verdict(r.Enabled, 'Oui', 'Non')],
        ['Enforced', 'Imposé'],
        [
          '',
          'Gestion',
          (r) =>
            actions(
              bind('Modifier', () => linkEditor(r)),
              bind('Délier', () =>
                confirm(
                  'Supprimer la liaison',
                  r.DisplayName +
                    ' · ' +
                    r.Target +
                    '. La GPO reste disponible dans le domaine.',
                  () => A.linkPolicy(L, r.DisplayName, r.Target, 'remove'),
                  'Délier',
                ),
              ),
            ),
        ],
      ]);
    }
    function inheritance(target) {
      const unit = A.unit(L, target),
        rows = A.inheritance(L, unit),
        blocked = L.policy.blocked.includes(unit);
      const toggle = () =>
        confirm(
          'Héritage · ' + unit,
          blocked
            ? 'Autoriser à nouveau les liens des conteneurs parents.'
            : 'Ignorer les liaisons parentes non imposées. Vérifie le résultat après application.',
          () => A.block(L, unit, !blocked),
        );
      const controls = actions(
        bind('Lier une GPO', () => linkEditor(null, unit), 'primary'),
        unit !== A.root
          ? bind(blocked ? 'Autoriser l’héritage' : 'Bloquer l’héritage', toggle)
          : '',
      );
      const hosts = A.computers(L);
      return `<div class="ad-split">${tree(unit, hosts, 2)}<section class="ad-work">${code(A.ouDn(L, unit))}
 ${controls}${panel('Liaisons directes', linkTable(rows.filter((x) => !x.Inherited)))}
 ${panel(
   'Ordre de priorité',
   table(rows, [
     ['DisplayName', 'GPO', (r) => showGpo(r.DisplayName)],
     ['Target', 'Origine'],
     ['Inherited', 'Héritée'],
     ['Enforced', 'Imposée'],
     [
       '',
       'Statut',
       (r) =>
         verdict(
           !r.Blocked && r.Enabled,
           'Candidate',
           r.Blocked ? 'Bloquée' : 'Désactivée',
         ),
     ],
   ]) +
     hint(
       'Les liaisons sont classées de la plus prioritaire à la moins prioritaire. Le calcul du poste applique ensuite le filtrage de sécurité.',
     ),
   verdict(!blocked, 'Héritage autorisé', 'Héritage bloqué'),
 )}
 ${panel('Ordinateurs descendants', actions(...hosts.filter((x) => A.lineage(L, x.OU).includes(unit)).map((x) => nav(x.Name, 2, 'result', x.Name))))}</section></div>`;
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
      const header = tabs([4], menu, section === 'template' ? 'templates' : section);
      if (section === 'template')
        return header + templateDetail(parts[2], parts[3] || 'risk');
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
              ['ID', 'N°'],
              ['Subject', 'Sujet'],
              ['Template', 'Modèle'],
              ['Version', 'Révision'],
              ['Status', 'État'],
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
              ['Serial', 'Série'],
              ['Template', 'Modèle', (r) => nav(r.Template, 4, 'template', r.Template)],
              ['Subject', 'Sujet'],
              ['Usage', 'Usage'],
              ['Issued', 'Émission'],
              ['Expires', 'Échéance'],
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
      return (
        header +
        metrics({
          'Modèles publiés': reviews.filter((r) => r.item.Published).length,
          'Profils ESC1': reviews.filter((r) => r.esc1).length,
          'ACL à revoir': reviews.filter((r) => r.esc4).length,
          'Certificats valides': L.ca.issued.filter((x) => x.Status === 'Valid').length,
        }) +
        panel(
          'Autorité émettrice · SRV-CA01',
          table(reviews, [
            ['', 'Modèle', (r) => nav(r.item.Name, 4, 'template', r.item.Name, 'risk')],
            ['', 'Publication', (r) => verdict(r.item.Published, 'Publié', 'Suspendue')],
            ['', 'Usage', (r) => esc(r.item.Usage)],
            ['', 'Inscription', (r) => esc(r.item.Enrollment)],
            [
              '',
              'Indicateurs',
              (r) =>
                [r.esc1 ? 'ESC1' : '', r.esc4 ? 'ESC4' : '']
                  .filter(Boolean)
                  .map((x) => status(false, x))
                  .join(' ') || '—',
            ],
          ]),
          requestButton(),
        ) +
        note(
          'Ces indicateurs évaluent les conditions du laboratoire. Ils ne constituent ni un inventaire exhaustif des risques AD CS ni une preuve de compromission.',
        ) +
        controls(4)
      );
    }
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
      const menu = {
        risk: 'Analyse des risques',
        general: 'Général',
        security: 'Sécurité',
        issuance: 'Émission',
      };
      const bar =
        `<div class="ad-bar"><h3>${esc(name)}</h3>${verdict(t.Published, 'Publié', 'Non publié')}</div>` +
        tabs([4, 'template', name], menu, tab);
      const editor = () =>
        modal(
          'Propriétés du modèle',
          check('published', 'Publier sur SRV-CA01', t.Published) +
            number('validity', 'Validité en jours', t.Validity, 30, 730) +
            number(
              'renewal',
              'Renouvellement avant échéance en jours',
              t.Renewal,
              1,
              729,
            ) +
            check('approval', 'Exiger l’approbation du gestionnaire', t.Approval) +
            number('signatures', 'Signatures autorisées requises', t.Signatures, 0, 2) +
            note(
              'La période de renouvellement doit être inférieure à la validité. Une modification change la révision du modèle.',
            ),
          (f) => {
            A.editTemplate(L, name, {
              Published: !!f.published,
              Approval: !!f.approval,
              Validity: f.validity,
              Renewal: f.renewal,
              Signatures: f.signatures,
            });
          },
        );
      if (tab === 'general')
        return (
          bar +
          panel(
            'Cycle de vie',
            facts({
              Nom: t.Name,
              Révision: t.Version,
              'Validité (jours)': t.Validity,
              'Renouvellement (jours)': t.Renewal,
              Publication: t.Published,
            }),
            bind('Modifier', editor),
          ) +
          panel(
            'Certificats associés',
            table(L.ca.issued.filter((x) => x.Template === name)),
            nav('Consulter les émissions', 4, 'issued'),
          )
        );
      if (tab === 'security')
        return (
          bar +
          panel(
            'Autorisations du modèle',
            facts({
              'Gestion et modification': t.Editor,
              'Inscription autorisée': t.Enrollment,
            }),
            nps ? nav('Relations de contrôle', 8) : '',
          ) +
          note(
            'La gestion du modèle autorise des changements de configuration. L’inscription permet de présenter une demande dans les limites du modèle.',
          ) +
          (nps ? controls(null, ['caedit', 'enroll']) : '')
        );
      if (tab === 'issuance')
        return (
          bar +
          panel(
            'Conditions d’émission',
            facts({
              'Origine du sujet': t.Subject,
              Usages: t.Usage,
              'Approbation du gestionnaire': t.Approval,
              'Signatures requises': t.Signatures,
            }),
            bind('Modifier', editor),
          ) +
          panel(
            'Usages de clé étendus',
            table([
              ...(t.Usage !== 'Client'
                ? [{ Usage: 'Authentification serveur', OID: '1.3.6.1.5.5.7.3.1' }]
                : []),
              ...(t.Usage !== 'Server'
                ? [{ Usage: 'Authentification client', OID: '1.3.6.1.5.5.7.3.2' }]
                : []),
            ]),
          ) +
          (nps ? controls(null, ['subject', 'eku']) + requestButton() : '')
        );
      return (
        bar +
        panel(
          'ESC1 · Conditions du modèle',
          review.exposure
            .map(
              (x) =>
                `<div class="ad-test">${status(!x.present, x.present ? 'Présent' : 'Absent')}<span>${esc(x.label)}</span>${nps && A.byKey[x.key] ? edit(x.key, 'Examiner') : ''}</div>`,
            )
            .join('') +
            hint(
              'L’indicateur se déclenche quand toutes les conditions ci-dessus sont réunies. Un facteur isolé ne suffit pas à conclure.',
            ),
          verdict(!review.esc1, 'Conditions incomplètes', 'Profil à corriger'),
        ) +
        panel(
          'ESC4 · Contrôle du modèle',
          facts({ 'Équipe de gestion': t.Editor }) +
            note(
              review.esc4
                ? 'Le groupe Support peut modifier la configuration du modèle. Fais valider le transfert de ce droit à l’équipe PKI.'
                : 'La modification est réservée à l’équipe PKI dans le périmètre simulé.',
            ),
          verdict(!review.esc4),
        ) +
        (nps
          ? actions(
              edit('caedit'),
              nav('Contrôler l’inscription', 4, 'template', name, 'security'),
              requestButton(),
            )
          : '')
      );
    }
    function collection() {
      const rows = A.sourceSummary(L),
        section = parts[1] || 'sources';
      const bar = tabs(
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
      const bar = tabs([6], menu, section);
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
      const bar = tabs([7], menu, tab);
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
          tabs(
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
        ? tabs(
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
      const form = `<form data-form="events" class="ad-form">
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
 ${actions('<button class="ad-primary" type="submit">Appliquer les filtres</button>', changes ? nav('Réinitialiser', 10, 'security') : nav('Réinitialiser', 9))}</form>`;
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
      const cols = [
        ['Time', 'Heure de Paris'],
        ['Event', 'ID', locate],
        ['Account', 'Compte'],
        ['Client', 'Poste'],
        ['DC', 'Source'],
        ['Service', 'Cible'],
        ['Status', 'Code', (x) => status(x.Status === '0x0', x.Status)],
        ['Site', 'Site RH'],
      ];
      return (
        bar +
        form +
        actions(
          bind('Enregistrer le filtre', save),
          nav('Mes filtres', 10, 'saved'),
          report(
            'evenements',
            rows.map((x) => Object.fromEntries(cols.map(([k]) => [k, x[k]]))),
          ),
        ) +
        metrics({
          Événements: rows.length,
          'Validations NTLM': rows.filter((r) => r.Event === 4776).length,
          Échecs: rows.filter((r) => r.Status !== '0x0').length,
        }) +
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
          summaryRows.length < 10,
        ) +
        browser('events', rows, cols, { size: 20 }) +
        hint(
          'Sélectionne un identifiant pour examiner les champs et chercher des événements voisins.',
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
      const bar = tabs(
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
      const bar = tabs(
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
            Type: zone.ZoneType,
            'Intégration AD DS': zone.IsDsIntegrated,
            'Mises à jour': zone.DynamicUpdate,
            'Étendue de réplication': zone.ReplicationScope,
            Série: zone.serial,
            Redirecteurs: zone.forwarders,
          }),
          bind('Nouvel enregistrement', add, 'primary'),
        ) +
        browser('records', zone.records, [
          ['HostName', 'Nom', (x) => nav(x.HostName, 13, 'lookup', x.HostName)],
          ['RecordType', 'Type'],
          ['RecordData', 'Données'],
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
      const bar = tabs(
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
    function paint() {
      decode();
      last = L.rev;
      commands.clear();
      registry.clear();
      counter = 0;
      const groups = [
        ['Domaine', [0, 1, 2, 3]],
        ['Protection', [4, 12, 8]],
        ['Services', [6, 7, 13]],
        ['Audit', [5, 9, 10, 11, 14]],
      ];
      let body;
      try {
        body = views[view]();
      } catch (e) {
        body =
          note(e.message, 'attention') +
          actions(nav('Revenir à la vue principale', view), nav('Domaine', 0));
        if (e instanceof TypeError || e instanceof ReferenceError) console.error(e);
      }
      root.innerHTML = `<header><svg width="32" height="32" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 8v7M5 22v-7h20v7M15 15v7"/><rect x="10" y="1" width="10" height="7"/><path d="M1 22h8v6H1zM11 22h8v6h-8zM21 22h8v6h-8z"/></svg>
 <div><b>aurora.local</b><small>AD DS · SRV-AD01 / 02</small></div>
 <div class="ad-session"><b>adm-ql01</b><small>Révision ${L.rev} · Lot ${L.n}</small></div></header>
 <nav aria-label="Outils du domaine">${groups.map(([label, ids]) => `<div class="ad-nav-group"><small>${esc(label)}</small>${ids.map((i) => button('nav', i, A.views[i], i === view ? 'active' : 'btn')).join('')}</div>`).join('')}</nav>
 <main><div class="ad-viewhead"><h3 tabindex="-1">${esc(A.views[view])}</h3><small>AURORA / AD DS</small></div>
 <p class="ad-intro">${esc(intro[view])}</p><div class="ad-live" role="status" aria-live="polite"></div>${body}</main>`;
      get('nav .ad-active')?.setAttribute('aria-current', 'page');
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
          case 'edit':
            properties(A.byKey[value]);
            break;
          case 'run':
            commands.get(value)?.();
            break;
          case 'page':
          case 'reverse':
            updateList(b, b.dataset.do);
            break;
        }
      } catch (err) {
        feedback(err.message, true);
        get('.ad-live')?.scrollIntoView({ block: 'nearest' });
      }
    }
    function submit(e) {
      if (!e.target.matches('form[data-form]')) return;
      e.preventDefault();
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

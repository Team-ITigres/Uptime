(function (G) {
  'use strict';
  const PW = (G.EDR = G.EDR || {});
  const { fmtFr, norm, slug } = PW.util;

  // ===================================================================== aides HTML & SVG
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const ICONS = {
    shield:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    alert:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    host:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    policy:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/><line x1="9" y1="11" x2="13" y2="11"/></svg>',
    rule:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>',
    ring:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
    log:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
    home:
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    lock:
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    pin:
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
    check:
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    refresh:
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
  };

  function badge(text, tone) {
    return `<span class="ed-badge ed-b-${tone}">${esc(text)}</span>`;
  }

  function sevTone(s) {
    if (s === 'Critique') return 'crit';
    if (s === 'Haute') return 'high';
    if (s === 'Moyenne') return 'med';
    return 'low';
  }

  function statusTone(s) {
    if (s === 'Conforme' || s === 'Clôturée' || s === 'Actif' || s === 'Protégé' || s === 'Vérifié')
      return 'ok';
    if (s === 'En attente' || s === 'En cours' || s === 'Qualifiée' || s === 'Audit') return 'warn';
    if (s === 'Écart' || s === 'Critique' || s === 'Incident' || s === 'Nouvelle') return 'crit';
    return 'muted';
  }

  function routeOf(urlOrRoute) {
    const raw = String(urlOrRoute || 'accueil')
      .replace(/^https?:\/\//i, '')
      .replace(/^postes\.aurora\.local\/?/i, '')
      .replace(/^\/+/, '');
    return raw || 'accueil';
  }

  // ===================================================================== arbre de processus
  function buildProcessTree(rows) {
    const procs = rows.filter((r) => r.code === 1 && !r.test).sort((a, b) => a.time - b.time);
    const byPid = new Map();
    procs.forEach((p) => byPid.set(p.pid, { proc: p, children: [], events: [] }));
    rows
      .filter((r) => !r.test && r.code !== 1)
      .forEach((ev) => {
        const node = byPid.get(ev.pid);
        if (node) node.events.push(ev);
      });
    const roots = [];
    procs.forEach((p) => {
      const node = byPid.get(p.pid);
      const parent = byPid.get(p.parent);
      if (parent && parent !== node) parent.children.push(node);
      else roots.push(node);
    });
    return { roots, byPid };
  }

  function renderTreeNode(node, alert, depth, selectedUid) {
    const p = node.proc;
    const isTarget = p.pid === alert.pid;
    const isPinned = alert.evidence.includes(p.uid);
    const isSel = selectedUid === p.uid;
    const tags = [];
    if (isTarget) tags.push(badge('Processus ciblé', 'crit'));
    if (p.signer) tags.push(badge('Signé : ' + p.signer, 'muted'));
    if (p.scriptSigner) tags.push(badge('Script : ' + p.scriptSigner, 'ok'));
    if (isPinned) tags.push(badge('Preuve épinglée', 'info'));

    let html = `<div class="ed-tree-item" style="--ed-depth:${depth}">`;
    html += `<div class="ed-tree-row${isTarget ? ' is-target' : ''}${isSel ? ' is-selected' : ''}" data-ed-act="select-ev" data-uid="${esc(p.uid)}">`;
    html += `<div class="ed-tree-main">`;
    html += `<span class="ed-tree-pid">PID ${esc(p.pid)}</span>`;
    html += `<strong class="ed-tree-img">${esc(p.image)}</strong>`;
    html += `<span class="ed-tree-det">${esc(p.detail)}</span>`;
    html += `</div>`;
    html += `<div class="ed-tree-meta">${tags.join('')}`;
    html += `<button type="button" class="ed-btn ed-btn-xs${isPinned ? ' ed-btn-ok' : ''}" data-ed-act="pin-ev" data-alert="${esc(alert.id)}" data-uid="${esc(p.uid)}" aria-label="Épingler ${esc(p.uid)}">${ICONS.pin} ${isPinned ? 'Épinglé' : 'Épingler'}</button>`;
    html += `</div></div>`;

    if (node.events.length) {
      html += `<div class="ed-tree-sub">`;
      node.events.forEach((ev) => {
        const evPinned = alert.evidence.includes(ev.uid);
        const evSel = selectedUid === ev.uid;
        html += `<div class="ed-tree-ev${evSel ? ' is-selected' : ''}" data-ed-act="select-ev" data-uid="${esc(ev.uid)}">`;
        html += `<span class="ed-ev-code">${esc(ev.origin)} · ${esc(ev.code)}</span>`;
        html += `<span class="ed-ev-lbl">${esc(ev.label)}</span>`;
        html += `<span class="ed-ev-det">${esc(ev.detail)}</span>`;
        html += `<button type="button" class="ed-btn ed-btn-xs${evPinned ? ' ed-btn-ok' : ''}" data-ed-act="pin-ev" data-alert="${esc(alert.id)}" data-uid="${esc(ev.uid)}">${ICONS.pin} ${evPinned ? 'Épinglé' : 'Épingler'}</button>`;
        html += `</div>`;
      });
      html += `</div>`;
    }

    if (node.children.length) {
      html += `<div class="ed-tree-children">`;
      node.children.forEach((ch) => {
        html += renderTreeNode(ch, alert, depth + 1, selectedUid);
      });
      html += `</div>`;
    }
    html += `</div>`;
    return html;
  }

  // ===================================================================== montage principal
  PW.mount = function mount(el, ctx) {
    const L = ctx.L;
    const state = {
      route: routeOf(L.ui?.route || 'accueil'),
      alertTab: 'arbre',
      alertFilter: 'toutes',
      hostTab: 'conformite',
      hostProfile: 'Renforcé',
      hostFamily: 'Toutes',
      selectedHost: PW.hosts[0],
      selectedAlert: 'A17',
      selectedRule: 'R17',
      selectedEv: null,
      replayWindow: 60,
      replayHits: null,
      noteDraft: '',
      ticketDraft: '',
      excDays: 7,
      excRef: 'CHG-221',
      huntHost: 'Tous',
      huntOrigin: 'Toutes',
      huntCode: 'Tous',
      huntQuery: '',
      refFamily: 'Toutes',
      refScope: 'Tous',
      deltaA: '',
      deltaB: '',
      modalPolicy: null,
      notice: null,
    };

    function notify(msg, tone = 'info') {
      state.notice = { msg, tone, at: Date.now() };
      if (ctx.toast) ctx.toast(msg);
    }

    function navigate(route) {
      const clean = routeOf(route);
      state.route = clean;
      L.ui = L.ui || {};
      L.ui.route = clean;
      if (clean.startsWith('alertes/')) {
        const id = clean.split('/')[1];
        if (L.alerts[id]) {
          state.selectedAlert = id;
          try {
            PW.observe(L, 'alerte', id);
          } catch (_) {}
        }
      } else if (clean.startsWith('postes/')) {
        const name = clean.split('/')[1];
        if (L.hosts[name]) {
          state.selectedHost = name;
          try {
            PW.observe(L, 'poste', name);
          } catch (_) {}
        }
      } else if (clean.startsWith('regles/')) {
        const rid = clean.split('/')[1];
        if (L.rules[rid]) state.selectedRule = rid;
      }
      if (ctx.setUrl) ctx.setUrl('postes.aurora.local/' + clean);
      render();
    }

    function mutate(fn, okMsg) {
      try {
        fn();
        if (okMsg) notify(okMsg, 'ok');
        if (ctx.changed) ctx.changed();
        render();
      } catch (e) {
        notify(e.message || String(e), 'crit');
        render();
      }
    }

    // ------------------------------------------------------------------- Vues
    function renderTopbar() {
      const openAlerts = Object.values(L.alerts).filter((a) => a.status !== 'Clôturée').length;
      const isolatedCount = Object.values(L.hosts).filter((h) => h.isolated).length;
      const nav = [
        ['accueil', 'Accueil', ICONS.home],
        ['alertes', `Alertes (${openAlerts})`, ICONS.alert],
        ['postes', `Postes (${PW.hosts.length})`, ICONS.host],
        ['chasse', 'Chasse', ICONS.shield],
        ['anneaux', 'Anneaux', ICONS.ring],
        ['regles', 'Règles', ICONS.rule],
        ['referentiel', 'Référentiel CIS', ICONS.policy],
        ['journal', 'Journal', ICONS.log],
      ];
      const section = state.route.split('/')[0];
      return `<header class="ed-topbar">
        <div class="ed-brand">
          <span class="ed-brand-ico">${ICONS.shield}</span>
          <div>
            <div class="ed-brand-title">Vigie · Postes Aurora</div>
            <div class="ed-brand-sub">Console EDR &amp; durcissement CIS · ${esc(fmtFr(L.now))}</div>
          </div>
        </div>
        <nav class="ed-nav" aria-label="Navigation Vigie">
          ${nav
            .map(
              ([id, lbl, ico]) =>
                `<button type="button" class="ed-nav-btn${section === id ? ' is-active' : ''}" data-ed-nav="${id}">${ico}<span>${esc(lbl)}</span></button>`,
            )
            .join('')}
        </nav>
        <div class="ed-top-status">
          ${isolatedCount ? badge(`${isolatedCount} isolé(s)`, 'crit') : badge('Parc connecté', 'ok')}
        </div>
      </header>`;
    }

    function renderHome() {
      const hostsList = PW.hosts.map((n) => L.hosts[n]);
      const online = hostsList.filter((h) => PW.observed(L, h)).length;
      const isolated = hostsList.filter((h) => h.isolated).length;
      const alertsList = Object.values(L.alerts);
      const openAlerts = alertsList.filter((a) => a.status !== 'Clôturée');
      const adm = L.hosts['ADM-QL01'];
      const admScore = PW.score(PW.findings(L, adm, 'Socle'));
      const admFull = PW.score(PW.findings(L, adm, 'Renforcé'));
      const totalExcl = hostsList.reduce((acc, h) => acc + h.exclusions.length, 0);

      return `<section class="ed-page">
        <div class="ed-page-head">
          <div>
            <h1>Vue d’ensemble du parc Aurora</h1>
            <p class="ed-muted">Surveillance comportementale, conformité des référentiels CIS/ANSSI et déploiement par anneaux.</p>
          </div>
          <div class="ed-head-actions">
            <button type="button" class="ed-btn ed-btn-pri" data-ed-nav="alertes">Ouvrir la file d’alertes</button>
            <button type="button" class="ed-btn" data-ed-nav="postes/ADM-QL01">Inspecter ADM-QL01</button>
          </div>
        </div>

        <div class="ed-kpis">
          <div class="ed-kpi">
            <div class="ed-kpi-lbl">Capteurs actifs</div>
            <div class="ed-kpi-val">${online} / ${hostsList.length}</div>
            <div class="ed-kpi-sub">${online < hostsList.length ? 'Un capteur en retard détecté' : 'Télémétrie nominale'}</div>
          </div>
          <div class="ed-kpi">
            <div class="ed-kpi-lbl">Alertes ouvertes</div>
            <div class="ed-kpi-val">${openAlerts.length}</div>
            <div class="ed-kpi-sub">${alertsList.filter((a) => a.severity === 'Critique' || a.severity === 'Haute').length} haute(s) / critique(s)</div>
          </div>
          <div class="ed-kpi">
            <div class="ed-kpi-lbl">Socle ADM-QL01</div>
            <div class="ed-kpi-val">${admScore.rate ?? 0} %</div>
            <div class="ed-kpi-sub">${admScore.pass}/${admScore.total} conformes (Renforcé : ${admFull.rate ?? 0} %)</div>
          </div>
          <div class="ed-kpi">
            <div class="ed-kpi-lbl">Exclusions &amp; isolement</div>
            <div class="ed-kpi-val">${totalExcl} / ${isolated}</div>
            <div class="ed-kpi-sub">${totalExcl} exclusion(s) active(s) · ${isolated} poste(s) isolé(s)</div>
          </div>
        </div>

        <div class="ed-grid-2">
          <div class="ed-card">
            <div class="ed-card-head">
              <h2>Alertes prioritaires</h2>
              <button type="button" class="ed-btn ed-btn-xs" data-ed-nav="alertes">Tout voir</button>
            </div>
            <div class="ed-table-wrap">
              <table class="ed-table">
                <thead><tr><th>ID</th><th>Gravité</th><th>Poste</th><th>Titre</th><th>Statut</th></tr></thead>
                <tbody>
                  ${alertsList
                    .map(
                      (a) => `<tr class="ed-row-click" data-ed-nav="alertes/${esc(a.id)}">
                        <td><code>${esc(a.id)}</code></td>
                        <td>${badge(a.severity, sevTone(a.severity))}</td>
                        <td><strong>${esc(a.host)}</strong></td>
                        <td>${esc(a.title)}</td>
                        <td>${badge(a.status, statusTone(a.status))}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="ed-card">
            <div class="ed-card-head">
              <h2>État des postes par anneau</h2>
              <button type="button" class="ed-btn ed-btn-xs" data-ed-nav="postes">Inventaire</button>
            </div>
            <div class="ed-table-wrap">
              <table class="ed-table">
                <thead><tr><th>Poste</th><th>Anneau</th><th>Capteur</th><th>Socle</th><th>État</th></tr></thead>
                <tbody>
                  ${hostsList
                    .map((h) => {
                      const obs = PW.observed(L, h);
                      const sc = PW.score(PW.findings(L, h, 'Socle'));
                      return `<tr class="ed-row-click" data-ed-nav="postes/${esc(h.name)}">
                        <td><strong>${esc(h.name)}</strong><div class="ed-sub">${esc(h.owner)} · ${esc(h.role)}</div></td>
                        <td>${badge(h.ring, 'muted')}</td>
                        <td>${obs ? badge('Actif', 'ok') : badge('Retard', 'crit')}</td>
                        <td>${sc.rate ?? 0} %</td>
                        <td>${h.isolated ? badge('Isolé', 'crit') : Object.keys(h.pending).length ? badge('Redémarrage requis', 'warn') : badge('Normal', 'ok')}</td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="ed-grid-2">
          <div class="ed-card">
            <div class="ed-card-head">
              <h2>Couverture MITRE ATT&amp;CK &amp; règles actives</h2>
              <button type="button" class="ed-btn ed-btn-xs" data-ed-nav="regles">Configurer</button>
            </div>
            <div class="ed-table-wrap">
              <table class="ed-table">
                <thead><tr><th>Règle</th><th>Détection</th><th>Technique</th><th>Fenêtre</th></tr></thead>
                <tbody>
                  ${Object.values(L.rules)
                    .map(
                      (r) => `<tr class="ed-row-click" data-ed-nav="regles/${esc(r.id)}">
                        <td><code>${esc(r.id)}</code></td>
                        <td><strong>${esc(r.label)}</strong></td>
                        <td><code>${esc(r.technique)}</code></td>
                        <td>${esc(r.window)} s</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="ed-card">
            <div class="ed-card-head">
              <h2>Progression des anneaux (ASR / AppLocker / WDAC)</h2>
              <button type="button" class="ed-btn ed-btn-xs" data-ed-nav="anneaux">Piloter</button>
            </div>
            <div class="ed-ring-bars">
              ${PW.rings
                .map((ring) => {
                  const members = hostsList.filter((h) => h.ring === ring);
                  const total = members.length * PW.modes.length;
                  const done = members.reduce(
                    (acc, h) => acc + PW.modes.filter((k) => h.settings[k] === PW.policies[k].target).length,
                    0,
                  );
                  const pct = total ? Math.round((done / total) * 100) : 0;
                  return `<div class="ed-bar-row">
                    <div class="ed-bar-head"><strong>Anneau ${esc(ring)}</strong><span>${done}/${total} (${pct} %)</span></div>
                    <div class="ed-bar-track"><div class="ed-bar-fill" style="width:${pct}%"></div></div>
                  </div>`;
                })
                .join('')}
            </div>
          </div>
        </div>

        <div class="ed-card">
          <div class="ed-card-head">
            <h2>Dernières actions tracées</h2>
            <button type="button" class="ed-btn ed-btn-xs" data-ed-nav="journal">Journal complet</button>
          </div>
          ${
            L.actions.length
              ? `<ul class="ed-feed">
                  ${L.actions
                    .slice(0, 6)
                    .map(
                      (act) => `<li><span class="ed-feed-time">${esc(fmtFr(act.time))}</span> <strong>${esc(act.name)}</strong> · ${badge(act.action, 'info')} <span>${esc(act.detail)}</span></li>`,
                    )
                    .join('')}
                </ul>`
              : '<p class="ed-empty">Aucune action enregistrée pour le moment dans cette session.</p>'
          }
        </div>
      </section>`;
    }

    function renderAlertsList() {
      const all = Object.values(L.alerts);
      const filtered = all.filter((a) => {
        if (state.alertFilter === 'ouvertes') return a.status !== 'Clôturée';
        if (state.alertFilter === 'critiques')
          return a.severity === 'Critique' || a.severity === 'Haute';
        if (state.alertFilter === 'cloturees') return a.status === 'Clôturée';
        return true;
      });
      return `<section class="ed-page">
        <div class="ed-page-head">
          <div>
            <h1>File d’alertes EDR</h1>
            <p class="ed-muted">Trie, qualifie avec les preuves de la chronologie et documente chaque incident ou activité autorisée.</p>
          </div>
          <div class="ed-seg" role="group" aria-label="Filtrer les alertes">
            ${[
              ['toutes', 'Toutes'],
              ['ouvertes', 'Ouvertes'],
              ['critiques', 'Haute / Critique'],
              ['cloturees', 'Clôturées'],
            ]
              .map(
                ([k, lbl]) =>
                  `<button type="button" class="ed-seg-btn${state.alertFilter === k ? ' is-active' : ''}" data-ed-act="filter-alerts" data-val="${k}">${esc(lbl)}</button>`,
              )
              .join('')}
          </div>
        </div>

        <div class="ed-card">
          <div class="ed-table-wrap">
            <table class="ed-table">
              <thead><tr><th>ID</th><th>Gravité</th><th>Poste</th><th>Règle</th><th>Titre</th><th>Responsable</th><th>Verdict</th><th>Statut</th></tr></thead>
              <tbody>
                ${filtered
                  .map(
                    (a) => `<tr class="ed-row-click" data-ed-nav="alertes/${esc(a.id)}">
                      <td><code>${esc(a.id)}</code></td>
                      <td>${badge(a.severity, sevTone(a.severity))}</td>
                      <td><strong>${esc(a.host)}</strong><div class="ed-sub">${esc(a.user)}</div></td>
                      <td><code>${esc(a.rule)}</code></td>
                      <td>${esc(a.title)}<div class="ed-sub">Ticket : ${esc(a.ticket)} · ${a.evidence.length} preuve(s)</div></td>
                      <td>${esc(a.owner)}</td>
                      <td>${badge(a.classification, statusTone(a.classification))}</td>
                      <td>${badge(a.status, statusTone(a.status))}</td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>`;
    }

    function renderAlertDetail(id) {
      const a = L.alerts[id];
      if (!a) return renderAlertsList();
      const h = L.hosts[a.host];
      const rows = PW.trace(L, a);
      const tree = buildProcessTree(rows);
      const selEv = rows.find((r) => r.uid === state.selectedEv) || rows.find((r) => r.pid === a.pid && r.code === 1) || rows[0];
      const chain = selEv ? PW.parentChain(L, selEv) : [];
      const rule = L.rules[a.rule];

      return `<section class="ed-page">
        <div class="ed-crumb">
          <button type="button" class="ed-link" data-ed-nav="alertes">← Retour aux alertes</button>
          <span>/</span>
          <span>${esc(a.id)} · ${esc(a.host)}</span>
        </div>

        <div class="ed-page-head">
          <div>
            <h1>${esc(a.id)} — ${esc(a.title)}</h1>
            <p class="ed-muted">Poste <strong>${esc(a.host)}</strong> (${esc(a.user)}) · Source : ${esc(a.source)} · Ticket : <code>${esc(a.ticket)}</code> · Règle : <code>${esc(a.rule)}</code> (${esc(rule?.technique || '')})</p>
          </div>
          <div class="ed-head-badges">
            ${badge(a.severity, sevTone(a.severity))}
            ${badge(a.status, statusTone(a.status))}
            ${h.isolated ? badge('Poste isolé', 'crit') : badge('Réseau actif', 'ok')}
          </div>
        </div>

        <div class="ed-callout">
          <strong>Contexte métier :</strong> ${esc(a.context)}
        </div>

        <div class="ed-tabs" role="tablist">
          ${[
            ['arbre', 'Arbre de processus'],
            ['chrono', `Chronologie (${rows.length})`],
            ['triage', 'Qualification & Notes'],
            ['reponse', 'Réponse en direct & Isolement'],
            ['playbook', 'Playbook & Checklist'],
          ]
            .map(
              ([k, lbl]) =>
                `<button type="button" role="tab" aria-selected="${state.alertTab === k}" class="ed-tab${state.alertTab === k ? ' is-active' : ''}" data-ed-act="alert-tab" data-val="${k}">${esc(lbl)}</button>`,
            )
            .join('')}
        </div>

        ${
          state.alertTab === 'arbre'
            ? `<div class="ed-grid-tree">
                <div class="ed-card">
                  <div class="ed-card-head">
                    <h2>Arbre d’exécution · ${esc(a.host)}</h2>
                    <span class="ed-muted">${a.evidence.length} preuve(s) épinglée(s)</span>
                  </div>
                  <div class="ed-tree">
                    ${tree.roots.map((r) => renderTreeNode(r, a, 0, selEv?.uid)).join('')}
                  </div>
                </div>
                <div class="ed-card">
                  <div class="ed-card-head"><h2>Détail de l’événement</h2></div>
                  ${
                    selEv
                      ? `<dl class="ed-kv">
                          <dt>Enregistrement</dt><dd><code>${esc(selEv.uid)}</code></dd>
                          <dt>Horodatage</dt><dd>${esc(fmtFr(selEv.time))}</dd>
                          <dt>Origine / Code</dt><dd>${esc(selEv.origin)} · ID ${esc(selEv.code)} (${esc(selEv.label)})</dd>
                          <dt>Image / PID</dt><dd><code>${esc(selEv.image)}</code> (PID ${esc(selEv.pid)}, Parent ${esc(selEv.parent)})</dd>
                          <dt>Détail</dt><dd>${esc(selEv.detail)}</dd>
                          ${selEv.signer ? `<dt>Signataire binaire</dt><dd>${esc(selEv.signer)}</dd>` : ''}
                          ${selEv.scriptSigner ? `<dt>Signataire script</dt><dd>${esc(selEv.scriptSigner)}</dd>` : ''}
                          ${selEv.ip ? `<dt>Destination réseau</dt><dd><code>${esc(selEv.ip)}:${esc(selEv.port)}</code></dd>` : ''}
                        </dl>
                        <h3>Chaîne de filiation</h3>
                        <ol class="ed-chain">
                          ${chain.map((c) => `<li><code>${esc(c.image)}</code> (PID ${esc(c.pid)}) — ${esc(c.detail)}</li>`).join('')}
                        </ol>`
                      : '<p class="ed-empty">Sélectionne un nœud dans l’arbre.</p>'
                  }
                </div>
              </div>`
            : ''
        }

        ${
          state.alertTab === 'chrono'
            ? `<div class="ed-card">
                <div class="ed-card-head">
                  <h2>Chronologie complète · ${esc(a.host)}</h2>
                  <span class="ed-muted">Épingle les événements déterminants pour étayer la qualification</span>
                </div>
                <div class="ed-table-wrap">
                  <table class="ed-table">
                    <thead><tr><th>Heure</th><th>ID</th><th>Origine</th><th>Type</th><th>PID</th><th>Image</th><th>Détail</th><th>Preuve</th></tr></thead>
                    <tbody>
                      ${rows
                        .map((r) => {
                          const pinned = a.evidence.includes(r.uid);
                          return `<tr class="${r.pid === a.pid ? 'ed-row-hl' : ''}">
                            <td>${esc(fmtFr(r.time))}</td>
                            <td><code>${esc(r.uid)}</code></td>
                            <td>${esc(r.origin)} · ${esc(r.code)}</td>
                            <td>${badge(r.label, r.code === 3 ? 'warn' : r.code === 13 ? 'high' : 'muted')}</td>
                            <td>${esc(r.pid)}</td>
                            <td><code>${esc(r.image)}</code></td>
                            <td>${esc(r.detail)}</td>
                            <td><button type="button" class="ed-btn ed-btn-xs${pinned ? ' ed-btn-ok' : ''}" data-ed-act="pin-ev" data-alert="${esc(a.id)}" data-uid="${esc(r.uid)}">${pinned ? 'Épinglé' : 'Épingler'}</button></td>
                          </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
              </div>`
            : ''
        }

        ${
          state.alertTab === 'triage'
            ? `<div class="ed-grid-2">
                <div class="ed-card">
                  <div class="ed-card-head"><h2>Attribution &amp; qualification MITRE ATT&amp;CK</h2></div>
                  <div class="ed-form">
                    <label class="ed-field">
                      <span>Responsable de l’enquête</span>
                      <div class="ed-row-gap">
                        <select id="ed-owner-sel" class="ed-input">
                          ${['Quentin', 'Léa', 'Hugo', 'Sofiane']
                            .map((o) => `<option value="${o}"${a.owner === o ? ' selected' : ''}>${o}</option>`)
                            .join('')}
                        </select>
                        <button type="button" class="ed-btn" data-ed-act="assign-alert" data-alert="${esc(a.id)}">Attribuer</button>
                      </div>
                    </label>

                    <label class="ed-field">
                      <span>Verdict de triage</span>
                      <select id="ed-verdict-sel" class="ed-input">
                        ${['Incident', 'Activité autorisée', 'À vérifier', 'Faux positif']
                          .map((v) => `<option value="${v}"${a.classification === v ? ' selected' : ''}>${v}</option>`)
                          .join('')}
                      </select>
                    </label>

                    <label class="ed-field">
                      <span>Technique MITRE ATT&amp;CK</span>
                      <select id="ed-mitre-sel" class="ed-input">
                        ${[
                          ['T1059.001', 'T1059.001 — PowerShell'],
                          ['T1547.001', 'T1547.001 — Clés Run / Démarrage'],
                          ['T1059.003', 'T1059.003 — Windows Command Shell'],
                          ['Non établi', 'Non établi'],
                        ]
                          .map(([v, lbl]) => `<option value="${v}"${a.mapping === v ? ' selected' : ''}>${lbl}</option>`)
                          .join('')}
                      </select>
                    </label>

                    <div class="ed-row-gap">
                      <button type="button" class="ed-btn ed-btn-pri" data-ed-act="classify-alert" data-alert="${esc(a.id)}">Enregistrer la qualification</button>
                      <button type="button" class="ed-btn ed-btn-ok" data-ed-act="close-alert" data-alert="${esc(a.id)}">Clôturer l’alerte</button>
                    </div>
                  </div>
                </div>

                <div class="ed-card">
                  <div class="ed-card-head"><h2>Notes d’enquête (${a.notes.length})</h2></div>
                  <div class="ed-form">
                    <label class="ed-field">
                      <span>Ajouter une conclusion (12 à 480 caractères)</span>
                      <textarea id="ed-note-txt" class="ed-input" rows="3" placeholder="Ex. : Pièce jointe confirmée malveillante, poste isolé sous INC-417, traces collectées.">${esc(state.noteDraft)}</textarea>
                    </label>
                    <button type="button" class="ed-btn" data-ed-act="add-note" data-alert="${esc(a.id)}">Ajouter la note</button>
                  </div>
                  ${
                    a.notes.length
                      ? `<ul class="ed-notes">
                          ${a.notes
                            .map(
                              (n) => `<li><div class="ed-note-meta"><strong>${esc(n.author)}</strong> · ${esc(fmtFr(n.time))}</div><div>${esc(n.text)}</div></li>`,
                            )
                            .join('')}
                        </ul>`
                      : '<p class="ed-empty">Aucune note pour le moment.</p>'
                  }
                </div>
              </div>`
            : ''
        }

        ${
          state.alertTab === 'reponse'
            ? `<div class="ed-grid-2">
                <div class="ed-card">
                  <div class="ed-card-head">
                    <h2>Confinement &amp; réponse en direct · ${esc(h.name)}</h2>
                    ${h.isolated ? badge('Isolé', 'crit') : badge('En ligne', 'ok')}
                  </div>
                  <p class="ed-muted">Chaque action exige la référence du ticket associé (<code>${esc(a.ticket)}</code>). Ordre recommandé : Isoler → Ouvrir session → Collecter traces → Fermer session → Valider remédiation → Reconnecter.</p>
                  <div class="ed-form">
                    <label class="ed-field">
                      <span>Référence du ticket / mandat</span>
                      <input id="ed-ticket-in" type="text" class="ed-input" value="${esc(state.ticketDraft || a.ticket)}" placeholder="${esc(a.ticket)}" />
                    </label>
                    <div class="ed-btn-grid">
                      <button type="button" class="ed-btn ed-btn-crit" data-ed-act="respond" data-host="${esc(h.name)}" data-op="Isoler" ${h.isolated ? 'disabled' : ''}>1. Isoler le poste</button>
                      <button type="button" class="ed-btn" data-ed-act="respond" data-host="${esc(h.name)}" data-op="Ouvrir" ${!h.isolated || h.session ? 'disabled' : ''}>2. Ouvrir session Live</button>
                      <button type="button" class="ed-btn" data-ed-act="respond" data-host="${esc(h.name)}" data-op="Collecter" ${!h.session ? 'disabled' : ''}>3. Collecter les traces</button>
                      <button type="button" class="ed-btn" data-ed-act="respond" data-host="${esc(h.name)}" data-op="Fermer" ${!h.session ? 'disabled' : ''}>4. Fermer la session</button>
                      <button type="button" class="ed-btn ed-btn-pri" data-ed-act="respond" data-host="${esc(h.name)}" data-op="Valider" ${!h.capture || h.session || h.cleared ? 'disabled' : ''}>5. Valider la remédiation</button>
                      <button type="button" class="ed-btn ed-btn-ok" data-ed-act="respond" data-host="${esc(h.name)}" data-op="Reconnecter" ${!h.cleared || !h.isolated ? 'disabled' : ''}>6. Reconnecter au réseau</button>
                    </div>
                  </div>
                </div>

                <div class="ed-card">
                  <div class="ed-card-head"><h2>État de la réponse &amp; collecte</h2></div>
                  <dl class="ed-kv">
                    <dt>Isolement réseau</dt><dd>${h.isolated ? badge('Actif (seul le canal EDR passe)', 'crit') : badge('Inactif', 'ok')}</dd>
                    <dt>Session réponse en direct</dt><dd>${h.session ? badge('Ouverte', 'warn') : badge('Fermée', 'muted')}</dd>
                    <dt>Paquet de collecte</dt><dd>${h.capture ? `${badge(h.capture.ref, 'ok')} (${h.capture.items.length} événements · ${esc(fmtFr(h.capture.time))})` : 'Aucune collecte'}</dd>
                    <dt>Validation SOC</dt><dd>${h.cleared ? badge('Validée', 'ok') : badge('En attente', 'muted')}</dd>
                  </dl>
                  <h3>Journal d’intervention</h3>
                  ${
                    h.response.length
                      ? `<ul class="ed-feed">
                          ${h.response.map((r) => `<li><span class="ed-feed-time">${esc(fmtFr(r.time))}</span> ${badge(r.action, 'info')} <code>${esc(r.detail)}</code></li>`).join('')}
                        </ul>`
                      : '<p class="ed-empty">Aucune action de réponse exécutée sur ce poste.</p>'
                  }
                  ${
                    h.capture
                      ? `<h3>Aperçu du paquet de collecte (${esc(h.capture.ref)})</h3>
                        <p class="ed-sub">Collecté par ${esc(h.capture.operator)} sous <code>${esc(h.capture.ticket)}</code> le ${esc(fmtFr(h.capture.time))} (${h.capture.items.length} événements figés).</p>
                        <div class="ed-table-wrap"><table class="ed-table">
                          <thead><tr><th>UID</th><th>ID</th><th>Image</th><th>Détail</th></tr></thead>
                          <tbody>
                            ${h.capture.items
                              .slice(0, 8)
                              .map(
                                (it) => `<tr><td><code>${esc(it.uid)}</code></td><td>${esc(it.code)}</td><td><code>${esc(it.image)}</code></td><td>${esc(it.detail)}</td></tr>`,
                              )
                              .join('')}
                          </tbody>
                        </table></div>`
                      : ''
                  }
                </div>
              </div>`
            : ''
        }
        ${
          state.alertTab === 'playbook'
            ? (() => {
                const steps = [
                  ['1. Attribution de l’alerte', a.owner !== 'Non attribuée', `Responsable actuel : ${a.owner}`],
                  ['2. Épinglage des preuves', a.evidence.length > 0, `${a.evidence.length} événement(s) épinglé(s) dans l’arbre ou la chronologie`],
                  ['3. Qualification & MITRE ATT&CK', a.status === 'Qualifiée' || a.status === 'Clôturée', `Verdict : ${a.classification} · Technique : ${a.mapping || 'non renseignée'}`],
                  ['4. Documentation (note d’enquête)', a.notes.length > 0, `${a.notes.length} note(s) enregistrée(s)`],
                  ['5. Confinement réseau (si Incident)', h.isolated || h.cleared, h.isolated ? 'Poste isolé du réseau métier' : h.cleared ? 'Cycle de confinement terminé' : 'Poste connecté'],
                  ['6. Collecte des traces (Live Response)', !!h.capture, h.capture ? `Paquet ${h.capture.ref} (${h.capture.items.length} événements)` : 'Aucune collecte effectuée'],
                  ['7. Validation de la remédiation', h.cleared, h.cleared ? 'Validée par le SOC' : 'En attente de validation'],
                  ['8. Clôture de l’alerte', a.status === 'Clôturée', `Statut actuel : ${a.status}`],
                ];
                return `<div class="ed-grid-2">
                  <div class="ed-card">
                    <div class="ed-card-head"><h2>Progression du playbook SOC · ${esc(a.id)}</h2></div>
                    <ul class="ed-checklist">
                      ${steps
                        .map(
                          ([title, done, detail]) => `<li class="${done ? 'is-done' : ''}">
                            <span class="ed-chk-ico">${done ? ICONS.check : '○'}</span>
                            <div><strong>${esc(title)}</strong><div class="ed-sub">${esc(detail)}</div></div>
                          </li>`,
                        )
                        .join('')}
                    </ul>
                  </div>
                  <div class="ed-card">
                    <div class="ed-card-head"><h2>Fiche de la règle ${esc(a.rule)}</h2></div>
                    <dl class="ed-kv">
                      <dt>Intitulé</dt><dd><strong>${esc(rule?.label || '')}</strong></dd>
                      <dt>Technique MITRE</dt><dd><code>${esc(rule?.technique || '')}</code></dd>
                      <dt>Fenêtre de corrélation</dt><dd>${esc(rule?.window || 60)} secondes</dd>
                      <dt>Logique de détection</dt><dd>${esc(rule?.text || '')}</dd>
                      <dt>Ticket associé</dt><dd><code>${esc(a.ticket)}</code></dd>
                    </dl>
                    <div class="ed-row-gap" style="margin-top:12px">
                      <button type="button" class="ed-btn ed-btn-xs" data-ed-nav="regles/${esc(a.rule)}">Ouvrir la règle ${esc(a.rule)}</button>
                      <button type="button" class="ed-btn ed-btn-xs" data-ed-nav="postes/${esc(a.host)}">Ouvrir le poste ${esc(a.host)}</button>
                    </div>
                  </div>
                </div>`;
              })()
            : ''
        }
      </section>`;
    }

    function renderHostsList() {
      const list = PW.hosts.map((n) => L.hosts[n]);
      return `<section class="ed-page">
        <div class="ed-page-head">
          <div>
            <h1>Inventaire des postes &amp; conformité</h1>
            <p class="ed-muted">Sélectionne un poste pour auditer ses contrôles CIS/ANSSI, gérer ses exclusions et planifier un redémarrage.</p>
          </div>
        </div>
        <div class="ed-card">
          <div class="ed-table-wrap">
            <table class="ed-table">
              <thead><tr><th>Poste</th><th>IP</th><th>Anneau</th><th>Propriétaire</th><th>Capteur</th><th>Exclusions</th><th>Socle</th><th>Renforcé</th><th>Statut</th></tr></thead>
              <tbody>
                ${list
                  .map((h) => {
                    const s1 = PW.score(PW.findings(L, h, 'Socle'));
                    const s2 = PW.score(PW.findings(L, h, 'Renforcé'));
                    return `<tr class="ed-row-click" data-ed-nav="postes/${esc(h.name)}">
                      <td><strong>${esc(h.name)}</strong><div class="ed-sub">${esc(h.role)}</div></td>
                      <td><code>${esc(h.ip)}</code></td>
                      <td>${badge(h.ring, 'muted')}</td>
                      <td>${esc(h.owner)}</td>
                      <td>${PW.observed(L, h) ? badge('Actif', 'ok') : badge('Retard', 'crit')}</td>
                      <td>${h.exclusions.length ? badge(h.exclusions.length + ' chemin(s)', 'crit') : badge('0', 'ok')}</td>
                      <td>${s1.rate ?? 0} %</td>
                      <td>${s2.rate ?? 0} %</td>
                      <td>${h.isolated ? badge('Isolé', 'crit') : Object.keys(h.pending).length ? badge('Redémarrage requis', 'warn') : badge('Opérationnel', 'ok')}</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="ed-card">
          <div class="ed-card-head">
            <h2>Audit global des exclusions antivirus</h2>
            <span class="ed-muted">Toute exclusion sur un répertoire accessible en écriture par un utilisateur standard affaiblit la prévention.</span>
          </div>
          ${(() => {
            const allEx = list.flatMap((h) => h.exclusions.map((ex) => ({ host: h.name, ...ex })));
            if (!allEx.length)
              return '<p class="ed-empty">Aucune exclusion antivirus active sur l’ensemble du parc Aurora.</p>';
            return `<div class="ed-table-wrap"><table class="ed-table">
              <thead><tr><th>Poste</th><th>Chemin exclu</th><th>Origine</th><th>Risque identifié</th><th>Action</th></tr></thead>
              <tbody>
                ${allEx
                  .map(
                    (ex) => `<tr>
                      <td><strong>${esc(ex.host)}</strong></td>
                      <td><code>${esc(ex.path)}</code></td>
                      <td>${esc(ex.origin)}</td>
                      <td>${esc(ex.risk)}</td>
                      <td><button type="button" class="ed-btn ed-btn-xs ed-btn-crit" data-ed-act="remove-excl" data-host="${esc(ex.host)}" data-path="${esc(ex.path)}">Supprimer</button></td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table></div>`;
          })()}
        </div>
      </section>`;
    }

    function renderHostDetail(name) {
      const h = L.hosts[name];
      if (!h) return renderHostsList();
      const obs = PW.observed(L, h);
      const rows = PW.findings(L, h, state.hostProfile);
      const sc = PW.score(rows);
      const families = ['Toutes', ...new Set(rows.map((r) => r.family))];
      const visible = rows.filter((r) => state.hostFamily === 'Toutes' || r.family === state.hostFamily);
      const pendingKeys = Object.keys(h.pending);

      return `<section class="ed-page">
        <div class="ed-crumb">
          <button type="button" class="ed-link" data-ed-nav="postes">← Retour aux postes</button>
          <span>/</span>
          <span>${esc(h.name)}</span>
        </div>

        <div class="ed-page-head">
          <div>
            <h1>${esc(h.name)} — ${esc(h.role)} (${esc(h.owner)})</h1>
            <p class="ed-muted">${esc(h.os.version)} · IP <code>${esc(h.ip)}</code> · Anneau ${badge(h.ring, 'muted')} · Dernière pulsation : ${esc(fmtFr(h.last))}</p>
          </div>
          <div class="ed-head-actions">
            <button type="button" class="ed-btn" data-ed-act="audit-host" data-host="${esc(h.name)}" data-profile="Socle">Mesurer Socle</button>
            <button type="button" class="ed-btn" data-ed-act="audit-host" data-host="${esc(h.name)}" data-profile="Renforcé">Mesurer Renforcé</button>
            <button type="button" class="ed-btn ed-btn-warn" data-ed-act="restart-host" data-host="${esc(h.name)}" ${pendingKeys.length ? '' : 'disabled'}>${ICONS.refresh} Redémarrer (${pendingKeys.length})</button>
          </div>
        </div>

        <div class="ed-kpis">
          <div class="ed-kpi"><div class="ed-kpi-lbl">Score ${esc(state.hostProfile)}</div><div class="ed-kpi-val">${sc.rate ?? 0} %</div><div class="ed-kpi-sub">${sc.pass}/${sc.total} conformes</div></div>
          <div class="ed-kpi"><div class="ed-kpi-lbl">Écarts actifs</div><div class="ed-kpi-val">${sc.fail}</div><div class="ed-kpi-sub">${sc.unknown} inconnu(s) · ${sc.waiting} en attente</div></div>
          <div class="ed-kpi"><div class="ed-kpi-lbl">Exclusions AV</div><div class="ed-kpi-val">${h.exclusions.length}</div><div class="ed-kpi-sub">${h.exclusions.length ? 'À purger' : 'Aucune exclusion large'}</div></div>
          <div class="ed-kpi"><div class="ed-kpi-lbl">Redémarrages</div><div class="ed-kpi-val">${h.boot}</div><div class="ed-kpi-sub">${pendingKeys.length ? 'En attente : ' + pendingKeys.join(', ') : 'Aucun changement différé'}</div></div>
        </div>

        <div class="ed-tabs" role="tablist">
          ${[
            ['conformite', 'Contrôles CIS / ANSSI'],
            ['exclusions', `Exclusions (${h.exclusions.length})`],
            ['recette', 'Recette ASR / AppLocker / WDAC'],
            ['systeme', 'Defender, BitLocker & DeviceGuard'],
            ['historique', `Historique (${h.history.length})`],
          ]
            .map(
              ([k, lbl]) =>
                `<button type="button" role="tab" aria-selected="${state.hostTab === k}" class="ed-tab${state.hostTab === k ? ' is-active' : ''}" data-ed-act="host-tab" data-val="${k}">${esc(lbl)}</button>`,
            )
            .join('')}
        </div>

        ${
          state.hostTab === 'conformite'
            ? `<div class="ed-card">
                <div class="ed-card-head">
                  <div class="ed-seg">
                    ${['Socle', 'Renforcé']
                      .map(
                        (p) =>
                          `<button type="button" class="ed-seg-btn${state.hostProfile === p ? ' is-active' : ''}" data-ed-act="host-profile" data-val="${p}">Profil ${p}</button>`,
                      )
                      .join('')}
                  </div>
                  <div class="ed-seg">
                    ${families
                      .map(
                        (f) =>
                          `<button type="button" class="ed-seg-btn${state.hostFamily === f ? ' is-active' : ''}" data-ed-act="host-family" data-val="${esc(f)}">${esc(f)}</button>`,
                      )
                      .join('')}
                  </div>
                </div>
                <div class="ed-table-wrap">
                  <table class="ed-table">
                    <thead><tr><th>Contrôle</th><th>Famille</th><th>Actuel</th><th>Cible</th><th>Statut</th><th>Action</th></tr></thead>
                    <tbody>
                      ${visible
                        .map((r) => {
                          const canSet = r.id !== 'paths' && r.status !== 'Conforme' && !r.pending;
                          const blocker = r.id !== 'paths' ? PW.ready(L, h, r.id) : '';
                          return `<tr>
                            <td><strong>${esc(r.name)}</strong><div class="ed-sub"><code>${esc(r.id)}</code> · ${esc(r.source || '')}</div></td>
                            <td>${esc(r.family)}</td>
                            <td>${esc(r.value)}${r.pending ? ` <span class="ed-sub">→ ${esc(r.pending)} (au redémarrage)</span>` : ''}</td>
                            <td>${esc(r.target)}</td>
                            <td>${badge(r.status, statusTone(r.status))}</td>
                            <td>
                              <div class="ed-row-gap">
                              ${
                                r.id === 'paths'
                                  ? `<button type="button" class="ed-btn ed-btn-xs" data-ed-act="host-tab" data-val="exclusions">Gérer</button>`
                                  : `<button type="button" class="ed-btn ed-btn-xs" data-ed-act="open-policy" data-key="${esc(r.id)}">Détails</button>${
                                      canSet
                                        ? `<button type="button" class="ed-btn ed-btn-xs ed-btn-pri" data-ed-act="set-policy" data-host="${esc(h.name)}" data-key="${esc(r.id)}" data-val="${esc(r.target)}" ${blocker ? `title="${esc(blocker)}"` : ''}>Appliquer cible</button>`
                                        : ''
                                    }`
                              }
                              </div>
                            </td>
                          </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
              </div>`
            : ''
        }

        ${
          state.hostTab === 'exclusions'
            ? `<div class="ed-card">
                <div class="ed-card-head">
                  <h2>Exclusions antivirus sur ${esc(h.name)}</h2>
                  <span class="ed-muted">Les exclusions de répertoires modifiables par l’utilisateur créent des angles morts critiques.</span>
                </div>
                ${
                  h.exclusions.length
                    ? `<div class="ed-table-wrap"><table class="ed-table">
                        <thead><tr><th>Chemin exclu</th><th>Origine</th><th>Risque identifié</th><th>Action</th></tr></thead>
                        <tbody>
                          ${h.exclusions
                            .map(
                              (ex) => `<tr>
                                <td><code>${esc(ex.path)}</code></td>
                                <td>${esc(ex.origin)}</td>
                                <td>${esc(ex.risk)}</td>
                                <td><button type="button" class="ed-btn ed-btn-xs ed-btn-crit" data-ed-act="remove-excl" data-host="${esc(h.name)}" data-path="${esc(ex.path)}">Supprimer</button></td>
                              </tr>`,
                            )
                            .join('')}
                        </tbody>
                      </table></div>`
                    : '<p class="ed-empty">Aucune exclusion dangereuse présente sur ce poste.</p>'
                }
              </div>`
            : ''
        }

        ${
          state.hostTab === 'recette'
            ? `<div class="ed-card">
                <div class="ed-card-head"><h2>Recette des stratégies applicatives (Audit → Correction → Blocage)</h2></div>
                <div class="ed-grid-3">
                  ${PW.modes
                    .map((k) => {
                      const p = PW.policies[k];
                      const t = h.tests[k];
                      return `<div class="ed-subcard">
                        <div class="ed-subcard-head">
                          <strong>${esc(p.name)}</strong>
                          ${badge(h.settings[k], statusTone(h.settings[k]))}
                        </div>
                        <p class="ed-sub">${esc(p.rationale)}</p>
                        <div class="ed-subcard-st">
                          ${
                            t
                              ? t.ok
                                ? badge('Recette OK : ' + t.reason, 'ok')
                                : badge('Conflit : ' + t.reason, 'crit')
                              : badge('Aucune recette exécutée', 'muted')
                          }
                        </div>
                        <div class="ed-row-gap">
                          <button type="button" class="ed-btn ed-btn-xs" data-ed-act="test-app" data-host="${esc(h.name)}" data-key="${k}" ${h.settings[k] !== 'Audit' ? 'disabled' : ''}>Tester (Audit)</button>
                          <button type="button" class="ed-btn ed-btn-xs ed-btn-warn" data-ed-act="repair-app" data-host="${esc(h.name)}" data-key="${k}" ${t?.ok === false ? '' : 'disabled'}>Corriger conflit</button>
                          <button type="button" class="ed-btn ed-btn-xs ed-btn-pri" data-ed-act="set-policy" data-host="${esc(h.name)}" data-key="${k}" data-val="${esc(p.target)}" ${!t?.ok || h.settings[k] === p.target ? 'disabled' : ''}>Activer ${esc(p.target)}</button>
                        </div>
                      </div>`;
                    })
                    .join('')}
                </div>
              </div>`
            : ''
        }

        ${
          state.hostTab === 'systeme'
            ? (() => {
                const ds = PW.deviceStatus(L, h);
                const pref = PW.preference(h);
                const vol = PW.volume(h);
                const dg = PW.guard(h);
                const procs = PW.processes(L, h);
                const asrMap = { 0: 'Désactivé (0)', 1: 'Blocage (1)', 2: 'Audit (2)' };
                return `<div class="ed-grid-2">
                  <div class="ed-card">
                    <div class="ed-card-head">
                      <h2>Microsoft Defender (Get-MpComputerStatus / Preference)</h2>
                      <button type="button" class="ed-btn ed-btn-xs" data-ed-act="sample-host" data-host="${esc(h.name)}">Tester journalisation</button>
                    </div>
                    <dl class="ed-kv">
                      <dt>AntivirusEnabled</dt><dd>${badge(String(ds.AntivirusEnabled), ds.AntivirusEnabled ? 'ok' : 'crit')}</dd>
                      <dt>RealTimeProtectionEnabled</dt><dd>${badge(String(ds.RealTimeProtectionEnabled), ds.RealTimeProtectionEnabled ? 'ok' : 'crit')}</dd>
                      <dt>IsTamperProtected</dt><dd>${badge(String(ds.IsTamperProtected), ds.IsTamperProtected ? 'ok' : 'crit')}</dd>
                      <dt>Âge des signatures</dt><dd>${ds.AntivirusSignatureAge} jour(s) (${esc(fmtFr(ds.AntivirusSignatureLastUpdated.getTime()))})</dd>
                      <dt>MAPSReporting (Cloud)</dt><dd>${pref.MAPSReporting === 2 ? badge('Avancé (2)', 'ok') : badge('Désactivé (0)', 'crit')}</dd>
                      <dt>ASR Office (${esc(PW.office.slice(0, 8))}…)</dt><dd>${badge(asrMap[pref.AttackSurfaceReductionRules_Actions[0]] || '—', pref.AttackSurfaceReductionRules_Actions[0] === 1 ? 'ok' : 'warn')}</dd>
                      <dt>Exclusions actives</dt><dd>${pref.ExclusionPath.length ? pref.ExclusionPath.map((p) => `<code>${esc(p)}</code>`).join(', ') : badge('Aucune', 'ok')}</dd>
                    </dl>
                  </div>
                  <div class="ed-card">
                    <div class="ed-card-head"><h2>BitLocker &amp; Device Guard (VBS / Credential Guard)</h2></div>
                    <dl class="ed-kv">
                      <dt>Volume système</dt><dd><code>${esc(vol.MountPoint)}</code> · ${esc(vol.EncryptionMethod)} (${vol.EncryptionPercentage} %)</dd>
                      <dt>ProtectionStatus</dt><dd>${badge(vol.ProtectionStatus, vol.ProtectionStatus === 'On' ? 'ok' : 'crit')}</dd>
                      <dt>Protecteurs de clé</dt><dd>${vol.KeyProtector.map((k) => `<code>${esc(k)}</code>`).join(' + ')}</dd>
                      <dt>Séquestre externe</dt><dd>${badge(h.settings.escrow, statusTone(h.settings.escrow))}</dd>
                      <dt>VBS Status</dt><dd>${badge('En cours d’exécution (2)', 'ok')}</dd>
                      <dt>SecurityServicesConfigured</dt><dd><code>[${dg.SecurityServicesConfigured.join(', ')}]</code> ${dg.SecurityServicesConfigured.includes(1) ? '(Credential Guard configuré)' : ''}</dd>
                      <dt>SecurityServicesRunning</dt><dd><code>[${dg.SecurityServicesRunning.join(', ')}]</code> ${dg.SecurityServicesRunning.includes(1) ? badge('Credential Guard actif', 'ok') : badge('Credential Guard inactif', 'warn')}</dd>
                    </dl>
                  </div>
                </div>
                <div class="ed-card">
                  <div class="ed-card-head"><h2>Processus observés sur ${esc(h.name)} (${procs.length})</h2></div>
                  <div class="ed-table-wrap">
                    <table class="ed-table">
                      <thead><tr><th>PID</th><th>Parent</th><th>Processus</th><th>Chemin</th><th>Démarrage</th></tr></thead>
                      <tbody>
                        ${procs
                          .map(
                            (p) => `<tr>
                              <td><code>${esc(p.Id)}</code></td>
                              <td><code>${esc(p.ParentId)}</code></td>
                              <td><strong>${esc(p.ProcessName)}</strong></td>
                              <td><code>${esc(p.Path)}</code></td>
                              <td>${esc(fmtFr(p.StartTime.getTime()))}</td>
                            </tr>`,
                          )
                          .join('')}
                      </tbody>
                    </table>
                  </div>
                </div>`;
              })()
            : ''
        }

        ${
          state.hostTab === 'historique'
            ? `<div class="ed-card">
                <div class="ed-card-head"><h2>Historique des changements · ${esc(h.name)}</h2></div>
                ${
                  h.history.length
                    ? `<ul class="ed-feed">${h.history
                        .map(
                          (x) => `<li><span class="ed-feed-time">${esc(fmtFr(x.time))}</span> <code>${esc(x.key)}</code> → <strong>${esc(x.value)}</strong> ${x.pending ? badge('Au redémarrage', 'warn') : badge('Immédiat', 'ok')}</li>`,
                        )
                        .join('')}</ul>`
                    : '<p class="ed-empty">Aucun changement de stratégie enregistré sur ce poste.</p>'
                }
              </div>`
            : ''
        }
      </section>`;
    }

    function renderRings() {
      return `<section class="ed-page">
        <div class="ed-page-head">
          <div>
            <h1>Déploiement progressif par anneaux</h1>
            <p class="ed-muted">Valide chaque stratégie applicative (ASR, AppLocker, WDAC) dans l’ordre Pilote → Siège → Stade : Tester → Corriger si conflit → Promouvoir.</p>
          </div>
        </div>
        ${PW.modes
          .map((key) => {
            const p = PW.policies[key];
            return `<div class="ed-card">
              <div class="ed-card-head">
                <h2>${esc(p.name)} <span class="ed-sub">Cible : ${esc(p.target)}</span></h2>
              </div>
              <div class="ed-grid-3">
                ${PW.rings
                  .map((ring) => {
                    const members = Object.values(L.hosts).filter((h) => h.ring === ring);
                    const allTarget = members.every((h) => h.settings[key] === p.target);
                    const anyConflict = members.some((h) => h.tests[key]?.ok === false);
                    const allTestedOk = members.every((h) => h.tests[key]?.ok);
                    return `<div class="ed-subcard">
                      <div class="ed-subcard-head">
                        <strong>Anneau ${esc(ring)}</strong>
                        ${allTarget ? badge('Promu', 'ok') : anyConflict ? badge('Conflit détecté', 'crit') : allTestedOk ? badge('Prêt à promouvoir', 'warn') : badge('En audit', 'muted')}
                      </div>
                      <ul class="ed-mini-list">
                        ${members
                          .map(
                            (m) => `<li><span>${esc(m.name)}</span><span>${badge(m.settings[key], statusTone(m.settings[key]))}</span></li>`,
                          )
                          .join('')}
                      </ul>
                      <div class="ed-row-gap">
                        <button type="button" class="ed-btn ed-btn-xs" data-ed-act="rollout" data-key="${key}" data-ring="${ring}" data-mode="Tester">Tester</button>
                        <button type="button" class="ed-btn ed-btn-xs ed-btn-warn" data-ed-act="rollout" data-key="${key}" data-ring="${ring}" data-mode="Corriger" ${anyConflict ? '' : 'disabled'}>Corriger</button>
                        <button type="button" class="ed-btn ed-btn-xs ed-btn-pri" data-ed-act="rollout" data-key="${key}" data-ring="${ring}" data-mode="Promouvoir" ${allTarget ? 'disabled' : ''}>Promouvoir</button>
                      </div>
                    </div>`;
                  })
                  .join('')}
              </div>
            </div>`;
          })
          .join('')}
      </section>`;
    }

    function renderRules() {
      const r = L.rules[state.selectedRule] || L.rules.R17;
      const hits = state.replayHits || r.result || [];
      return `<section class="ed-page">
        <div class="ed-page-head">
          <div>
            <h1>Règles de détection, rejeu &amp; exceptions ciblées</h1>
            <p class="ed-muted">Ajuste la fenêtre de corrélation, teste l’impact sur la télémétrie historique et crée des exceptions bornées dans le temps.</p>
          </div>
        </div>

        <div class="ed-grid-2">
          <div class="ed-card">
            <div class="ed-card-head"><h2>Catalogue de règles</h2></div>
            <div class="ed-table-wrap">
              <table class="ed-table">
                <thead><tr><th>ID</th><th>Règle</th><th>MITRE</th><th>Fenêtre</th></tr></thead>
                <tbody>
                  ${Object.values(L.rules)
                    .map(
                      (x) => `<tr class="ed-row-click${x.id === r.id ? ' ed-row-hl' : ''}" data-ed-nav="regles/${esc(x.id)}">
                        <td><code>${esc(x.id)}</code></td>
                        <td><strong>${esc(x.label)}</strong></td>
                        <td><code>${esc(x.technique)}</code></td>
                        <td>${esc(x.window)} s</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
            <div class="ed-rule-box">
              <h3>${esc(r.id)} — ${esc(r.label)}</h3>
              <p>${esc(r.text)}</p>
              <div class="ed-row-gap">
                <label class="ed-inline-lbl">Fenêtre (s) :
                  <input id="ed-win-in" type="number" min="1" max="300" class="ed-input ed-input-sm" value="${esc(state.replayWindow)}" />
                </label>
                <button type="button" class="ed-btn" data-ed-act="replay-rule" data-rule="${esc(r.id)}">Rejouer</button>
                <button type="button" class="ed-btn ed-btn-pri" data-ed-act="publish-rule" data-rule="${esc(r.id)}">Publier la règle</button>
              </div>
            </div>
          </div>

          <div class="ed-card">
            <div class="ed-card-head"><h2>Exceptions de bruit (bornées ≤ 7 jours)</h2></div>
            <p class="ed-muted">Une exception ne doit jamais être globale : elle cible un poste, un parent, un enfant, un document signé et une date d’expiration.</p>
            <div class="ed-form">
              <div class="ed-row-gap">
                <label class="ed-field"><span>Alerte</span><input id="ed-exc-alert" class="ed-input" value="A21" /></label>
                <label class="ed-field"><span>Ticket</span><input id="ed-exc-ref" class="ed-input" value="${esc(state.excRef)}" /></label>
                <label class="ed-field"><span>Durée (j)</span><input id="ed-exc-days" type="number" min="1" max="7" class="ed-input" value="${esc(state.excDays)}" /></label>
              </div>
              <button type="button" class="ed-btn ed-btn-pri" data-ed-act="add-exception">Créer l’exception ciblée</button>
            </div>
            ${
              L.exceptions.length
                ? `<div class="ed-table-wrap"><table class="ed-table">
                    <thead><tr><th>Poste</th><th>Règle</th><th>Parent → Enfant</th><th>Signataire</th><th>Expire</th></tr></thead>
                    <tbody>
                      ${L.exceptions
                        .map(
                          (e) => `<tr>
                            <td>${esc(e.host)}</td>
                            <td><code>${esc(e.rule)}</code></td>
                            <td><code>${esc(e.process)}</code> → <code>${esc(e.child)}</code></td>
                            <td>${esc(e.signer)}</td>
                            <td>${esc(fmtFr(e.expires))}</td>
                          </tr>`,
                        )
                        .join('')}
                    </tbody>
                  </table></div>`
                : '<p class="ed-empty">Aucune exception active.</p>'
            }
          </div>
        </div>

        <div class="ed-card">
          <div class="ed-card-head"><h2>Résultats du rejeu · ${esc(r.id)}</h2><span class="ed-muted">${hits.length} correspondance(s)</span></div>
          ${
            hits.length
              ? `<div class="ed-table-wrap"><table class="ed-table">
                  <thead><tr><th>Poste</th><th>Enregistrement</th><th>Parent → Enfant</th><th>Délai réseau</th><th>Décision</th><th>Réf.</th></tr></thead>
                  <tbody>
                    ${hits
                      .map(
                        (x) => `<tr>
                          <td><strong>${esc(x.host)}</strong></td>
                          <td><code>${esc(x.uid)}</code></td>
                          <td><code>${esc(x.parent)}</code> → <code>${esc(x.image)}</code></td>
                          <td>${x.elapsed != null ? esc(x.elapsed) + ' s' : '—'}</td>
                          <td>${badge(x.decision, x.decision === 'Alerte' ? 'crit' : 'ok')}</td>
                          <td><code>${esc(x.ref)}</code></td>
                        </tr>`,
                      )
                      .join('')}
                  </tbody>
                </table></div>`
              : '<p class="ed-empty">Lance un rejeu pour évaluer la règle sur la télémétrie collectée.</p>'
          }
        </div>
      </section>`;
    }

    function renderHunt() {
      const allRows = L.timeline.slice().sort((a, b) => b.time - a.time);
      const origins = ['Toutes', ...new Set(allRows.map((r) => r.origin))];
      const codes = ['Tous', ...new Set(allRows.map((r) => String(r.code)))];
      const q = norm(state.huntQuery);
      const filtered = allRows.filter((r) => {
        if (state.huntHost !== 'Tous' && r.name !== state.huntHost) return false;
        if (state.huntOrigin !== 'Toutes' && r.origin !== state.huntOrigin) return false;
        if (state.huntCode !== 'Tous' && String(r.code) !== state.huntCode) return false;
        if (q && !norm(`${r.name} ${r.image} ${r.detail} ${r.label} ${r.uid} ${r.pid}`).includes(q))
          return false;
        return true;
      });
      const selEv = filtered.find((r) => r.uid === state.selectedEv) || filtered[0];
      const chain = selEv ? PW.parentChain(L, selEv) : [];

      return `<section class="ed-page">
        <div class="ed-page-head">
          <div>
            <h1>Chasse aux menaces &amp; télémétrie multi-postes</h1>
            <p class="ed-muted">Interroge la télémétrie consolidée (EDR, Sysmon, Security 4688, Defender ASR, WinInit) sur l’ensemble du parc.</p>
          </div>
          <div class="ed-row-gap">
            <button type="button" class="ed-btn ed-btn-xs" data-ed-act="hunt-preset" data-val="ps">PowerShell</button>
            <button type="button" class="ed-btn ed-btn-xs" data-ed-act="hunt-preset" data-val="net">Réseau (ID 3)</button>
            <button type="button" class="ed-btn ed-btn-xs" data-ed-act="hunt-preset" data-val="reg">Registre (ID 13)</button>
            <button type="button" class="ed-btn ed-btn-xs" data-ed-act="hunt-preset" data-val="asr">Audit ASR (1122)</button>
            <button type="button" class="ed-btn ed-btn-xs" data-ed-act="hunt-preset" data-val="reset">Réinitialiser</button>
          </div>
        </div>

        <div class="ed-kpis">
          ${['EDR', 'Sysmon', 'Defender', 'Security', 'WinInit']
            .map((src) => {
              const cnt = allRows.filter((r) => r.origin === src).length;
              return `<div class="ed-kpi">
                <div class="ed-kpi-lbl">Source ${esc(src)}</div>
                <div class="ed-kpi-val">${cnt}</div>
                <div class="ed-kpi-sub">${cnt ? 'Événements collectés' : 'En attente de collecte'}</div>
              </div>`;
            })
            .join('')}
        </div>

        <div class="ed-card">
          <div class="ed-hunt-bar">
            <label class="ed-field"><span>Poste</span>
              <select id="ed-hunt-host" class="ed-input">
                ${['Tous', ...PW.hosts]
                  .map((h) => `<option value="${esc(h)}"${state.huntHost === h ? ' selected' : ''}>${esc(h)}</option>`)
                  .join('')}
              </select>
            </label>
            <label class="ed-field"><span>Source</span>
              <select id="ed-hunt-origin" class="ed-input">
                ${origins
                  .map((o) => `<option value="${esc(o)}"${state.huntOrigin === o ? ' selected' : ''}>${esc(o)}</option>`)
                  .join('')}
              </select>
            </label>
            <label class="ed-field"><span>Event ID</span>
              <select id="ed-hunt-code" class="ed-input">
                ${codes
                  .map((c) => `<option value="${esc(c)}"${state.huntCode === c ? ' selected' : ''}>${esc(c)}</option>`)
                  .join('')}
              </select>
            </label>
            <label class="ed-field ed-field-grow"><span>Recherche libre (image, PID, détail, IP)</span>
              <input id="ed-hunt-q" type="text" class="ed-input" value="${esc(state.huntQuery)}" placeholder="Ex. : powershell, 192.0.2.44, Ventes.xlsm…" />
            </label>
            <button type="button" class="ed-btn ed-btn-pri" data-ed-act="hunt-apply">Filtrer</button>
          </div>
        </div>

        <div class="ed-grid-tree">
          <div class="ed-card">
            <div class="ed-card-head">
              <h2>Événements correspondants (${filtered.length} / ${allRows.length})</h2>
              <span class="ed-muted">Clique une ligne pour inspecter sa filiation</span>
            </div>
            <div class="ed-table-wrap">
              <table class="ed-table">
                <thead><tr><th>Heure</th><th>Poste</th><th>Source · ID</th><th>Type</th><th>Image (PID)</th><th>Détail</th></tr></thead>
                <tbody>
                  ${filtered
                    .slice(0, 60)
                    .map(
                      (r) => `<tr class="ed-row-click${selEv?.uid === r.uid ? ' ed-row-hl' : ''}" data-ed-act="select-ev" data-uid="${esc(r.uid)}">
                        <td>${esc(fmtFr(r.time))}</td>
                        <td><strong>${esc(r.name)}</strong></td>
                        <td><code>${esc(r.origin)} · ${esc(r.code)}</code></td>
                        <td>${badge(r.label, r.code === 3 ? 'warn' : r.code === 13 ? 'high' : r.code === 1122 ? 'crit' : 'muted')}</td>
                        <td><code>${esc(r.image)}</code> <span class="ed-sub">(${esc(r.pid)})</span></td>
                        <td>${esc(r.detail)}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="ed-card">
            <div class="ed-card-head"><h2>Inspecteur de télémétrie</h2></div>
            ${
              selEv
                ? `<dl class="ed-kv">
                    <dt>UID</dt><dd><code>${esc(selEv.uid)}</code></dd>
                    <dt>Poste</dt><dd><button type="button" class="ed-link" data-ed-nav="postes/${esc(selEv.name)}">${esc(selEv.name)}</button></dd>
                    <dt>Horodatage</dt><dd>${esc(fmtFr(selEv.time))} (reçu ${esc(fmtFr(selEv.received))})</dd>
                    <dt>Source</dt><dd>${esc(selEv.origin)} · Event ID ${esc(selEv.code)} (${esc(selEv.label)})</dd>
                    <dt>Processus</dt><dd><code>${esc(selEv.image)}</code> (PID ${esc(selEv.pid)} · Parent ${esc(selEv.parent)})</dd>
                    <dt>ProcessGuid</dt><dd><code class="ed-mono-xs">${esc(selEv.guid)}</code></dd>
                    <dt>Détail</dt><dd>${esc(selEv.detail)}</dd>
                    ${selEv.signer ? `<dt>Signataire binaire</dt><dd>${esc(selEv.signer)}</dd>` : ''}
                    ${selEv.scriptSigner ? `<dt>Signataire script</dt><dd>${esc(selEv.scriptSigner)}</dd>` : ''}
                    ${selEv.ip ? `<dt>Destination réseau</dt><dd><code>${esc(selEv.ip)}:${esc(selEv.port)}</code></dd>` : ''}
                  </dl>
                  <h3>Arbre ascendant</h3>
                  <ol class="ed-chain">
                    ${chain.map((c) => `<li><code>${esc(c.image)}</code> (PID ${esc(c.pid)}) — ${esc(c.detail)}</li>`).join('')}
                  </ol>
                  <div class="ed-row-gap" style="margin-top:12px">
                    <button type="button" class="ed-btn ed-btn-xs" data-ed-nav="postes/${esc(selEv.name)}">Ouvrir ${esc(selEv.name)}</button>
                    ${
                      Object.values(L.alerts).find((a) => a.host === selEv.name)
                        ? `<button type="button" class="ed-btn ed-btn-xs ed-btn-pri" data-ed-nav="alertes/${esc(Object.values(L.alerts).find((a) => a.host === selEv.name).id)}">Voir l’alerte associée</button>`
                        : ''
                    }
                  </div>`
                : '<p class="ed-empty">Aucun événement ne correspond aux filtres.</p>'
            }
          </div>
        </div>

        <div class="ed-card">
          <div class="ed-card-head"><h2>Repères de télémétrie (Event IDs clés)</h2></div>
          <div class="ed-grid-3">
            <div class="ed-subcard"><strong>Sysmon 1 · Security 4688</strong><p class="ed-sub">Création de processus (image, PID, parent, ProcessGuid, ligne de commande si activée).</p></div>
            <div class="ed-subcard"><strong>Sysmon 3 · Sysmon 22</strong><p class="ed-sub">Connexion réseau sortante (IP, port, processus source) et résolution DNS associée.</p></div>
            <div class="ed-subcard"><strong>Sysmon 11 · Sysmon 13</strong><p class="ed-sub">Création de fichier sur disque et modification de valeur de registre (ex. persistance Run).</p></div>
            <div class="ed-subcard"><strong>Defender 1122 · 1121</strong><p class="ed-sub">Règle ASR déclenchée en mode Audit (1122, aurait bloqué) ou en mode Blocage (1121).</p></div>
            <div class="ed-subcard"><strong>AppLocker 8003 · 8004</strong><p class="ed-sub">Exécutable journalisé en mode Audit (8003) ou bloqué en mode Appliqué (8004).</p></div>
            <div class="ed-subcard"><strong>WDAC 3076 · 3077 · WinInit 12</strong><p class="ed-sub">Code Integrity (audit 3076 / blocage 3077) et démarrage protégé de LSASS (WinInit 12).</p></div>
          </div>
        </div>
      </section>`;
    }

    function renderReferentiel() {
      const allPolicies = Object.values(PW.policies);
      const families = ['Toutes', ...new Set(allPolicies.map((p) => p.family))];
      const visible = allPolicies.filter((p) => {
        if (state.refFamily !== 'Toutes' && p.family !== state.refFamily) return false;
        if (state.refScope !== 'Tous' && p.scope !== state.refScope) return false;
        return true;
      });
      const hostList = PW.hosts.map((n) => L.hosts[n]);

      return `<section class="ed-page">
        <div class="ed-page-head">
          <div>
            <h1>Référentiel CIS Benchmarks &amp; guides ANSSI</h1>
            <p class="ed-muted">Matrice de conformité du parc Aurora : 20 contrôles techniques répartis entre profil Socle et profil Renforcé.</p>
          </div>
          <div class="ed-row-gap">
            <div class="ed-seg">
              ${['Tous', 'Socle', 'Renforcé']
                .map(
                  (s) =>
                    `<button type="button" class="ed-seg-btn${state.refScope === s ? ' is-active' : ''}" data-ed-act="ref-scope" data-val="${s}">${s}</button>`,
                )
                .join('')}
            </div>
            <div class="ed-seg">
              ${families
                .map(
                  (f) =>
                    `<button type="button" class="ed-seg-btn${state.refFamily === f ? ' is-active' : ''}" data-ed-act="ref-family" data-val="${esc(f)}">${esc(f)}</button>`,
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="ed-card">
          <div class="ed-card-head"><h2>Synthèse de posture par famille (parc complet)</h2></div>
          <div class="ed-ring-bars">
            ${families
              .filter((f) => f !== 'Toutes')
              .map((fam) => {
                const famPols = allPolicies.filter((p) => p.family === fam);
                let okCount = 0;
                const totalCount = famPols.length * hostList.length;
                hostList.forEach((h) => {
                  const fs = PW.findings(L, h, 'Renforcé');
                  famPols.forEach((p) => {
                    if (fs.find((x) => x.id === p.id)?.status === 'Conforme') okCount++;
                  });
                });
                const pct = totalCount ? Math.round((okCount / totalCount) * 100) : 0;
                return `<div class="ed-bar-row">
                  <div class="ed-bar-head"><strong>${esc(fam)}</strong><span>${okCount}/${totalCount} conformes (${pct} %)</span></div>
                  <div class="ed-bar-track"><div class="ed-bar-fill" style="width:${pct}%"></div></div>
                </div>`;
              })
              .join('')}
          </div>
        </div>

        <div class="ed-card">
          <div class="ed-card-head"><h2>Matrice de conformité du parc (${visible.length} contrôles)</h2></div>
          <div class="ed-table-wrap">
            <table class="ed-table">
              <thead>
                <tr>
                  <th>Contrôle</th>
                  <th>Profil</th>
                  <th>Cible</th>
                  ${hostList.map((h) => `<th>${esc(h.name)}</th>`).join('')}
                  <th>Fiche</th>
                </tr>
              </thead>
              <tbody>
                ${visible
                  .map(
                    (p) => `<tr>
                      <td><strong>${esc(p.name)}</strong><div class="ed-sub"><code>${esc(p.id)}</code> · ${esc(p.family)}</div></td>
                      <td>${badge(p.scope, p.scope === 'Socle' ? 'info' : 'warn')}</td>
                      <td><code>${esc(p.target)}</code></td>
                      ${hostList
                        .map((h) => {
                          const f = PW.findings(L, h, 'Renforcé').find((x) => x.id === p.id);
                          return `<td>${badge(f ? f.status : '—', statusTone(f?.status))}</td>`;
                        })
                        .join('')}
                      <td><button type="button" class="ed-btn ed-btn-xs" data-ed-act="open-policy" data-key="${esc(p.id)}">Lire</button></td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </section>`;
    }

    function renderPolicyModal() {
      if (!state.modalPolicy) return '';
      const p = PW.policies[state.modalPolicy];
      if (!p) return '';
      const h = L.hosts[state.selectedHost] || L.hosts['ADM-QL01'];
      const blocker = PW.ready(L, h, p.id);
      return `<div class="ed-modal-bg" data-ed-act="close-modal">
        <div class="ed-modal" role="dialog" aria-modal="true" aria-labelledby="ed-modal-title" onclick="event.stopPropagation()">
          <div class="ed-modal-head">
            <div>
              <h2 id="ed-modal-title">${esc(p.name)}</h2>
              <div class="ed-sub"><code>${esc(p.id)}</code> · Famille : ${esc(p.family)} · Profil : ${esc(p.scope)} · Source : ${esc(p.source)}</div>
            </div>
            <button type="button" class="ed-btn ed-btn-xs" data-ed-act="close-modal" aria-label="Fermer la fenêtre">Fermer (Échap)</button>
          </div>
          <div class="ed-modal-body">
            <dl class="ed-kv">
              <dt>Valeurs possibles</dt><dd>${p.values.map((v) => `<code>${esc(v)}</code>`).join(' / ')} (Cible : <strong>${esc(p.target)}</strong>)</dd>
              <dt>Redémarrage requis</dt><dd>${PW.reboot.includes(p.id) ? badge('Oui (changement différé)', 'warn') : badge('Non (immédiat)', 'ok')}</dd>
              <dt>Justification sécurité</dt><dd>${esc(p.rationale)}</dd>
              <dt>Procédure de vérification</dt><dd>${esc(p.check)}</dd>
              <dt>Impact opérationnel</dt><dd>${esc(p.impact)}</dd>
              ${blocker ? `<dt>Prérequis sur ${esc(h.name)}</dt><dd>${badge(blocker, 'crit')}</dd>` : ''}
            </dl>
          </div>
        </div>
      </div>`;
    }

    function renderJournal() {
      const repA = L.reports.find((r) => r.id === state.deltaA) || L.reports[1];
      const repB = L.reports.find((r) => r.id === state.deltaB) || L.reports[0];
      const diffRows = repA && repB && repA.id !== repB.id ? PW.delta(repA, repB) : null;

      return `<section class="ed-page">
        <div class="ed-page-head">
          <div>
            <h1>Journal d’audit &amp; mesures CIS</h1>
            <p class="ed-muted">Traçabilité complète des actions console et PowerShell, historique des mesures et comparateur d’écarts.</p>
          </div>
        </div>
        <div class="ed-grid-2">
          <div class="ed-card">
            <div class="ed-card-head"><h2>Mesures de conformité (${L.reports.length})</h2></div>
            ${
              L.reports.length
                ? `<div class="ed-table-wrap"><table class="ed-table">
                    <thead><tr><th>ID</th><th>Date</th><th>Poste</th><th>Profil</th><th>Score</th></tr></thead>
                    <tbody>
                      ${L.reports
                        .map(
                          (rep) => `<tr>
                            <td><code>${esc(rep.id)}</code></td>
                            <td>${esc(fmtFr(rep.time))}</td>
                            <td><strong>${esc(rep.host)}</strong></td>
                            <td>${esc(rep.profile)}</td>
                            <td>${badge(`${rep.pass}/${rep.total} (${rep.rate} %)`, rep.pass === rep.total ? 'ok' : 'warn')}</td>
                          </tr>`,
                        )
                        .join('')}
                    </tbody>
                  </table></div>`
                : '<p class="ed-empty">Aucune mesure figée. Utilise « Mesurer Socle » ou <code>Invoke-AuroraAudit</code>.</p>'
            }
          </div>
          <div class="ed-card">
            <div class="ed-card-head"><h2>Journal d’actions (${L.actions.length})</h2></div>
            ${
              L.actions.length
                ? `<ul class="ed-feed">
                    ${L.actions
                      .slice(0, 25)
                      .map(
                        (a) => `<li><span class="ed-feed-time">${esc(fmtFr(a.time))}</span> <strong>${esc(a.name)}</strong> · ${badge(a.action, 'info')} <span>${esc(a.detail)}</span></li>`,
                      )
                      .join('')}
                  </ul>`
                : '<p class="ed-empty">Aucune action enregistrée.</p>'
            }
          </div>
        </div>

        ${
          L.reports.length >= 2
            ? `<div class="ed-card">
                <div class="ed-card-head">
                  <h2>Comparateur de mesures (Delta CIS)</h2>
                  <div class="ed-row-gap">
                    <select id="ed-delta-a" class="ed-input ed-input-sm">
                      ${L.reports.map((r) => `<option value="${esc(r.id)}"${repA?.id === r.id ? ' selected' : ''}>Avant : ${esc(r.id)} (${esc(r.host)} · ${esc(r.profile)})</option>`).join('')}
                    </select>
                    <select id="ed-delta-b" class="ed-input ed-input-sm">
                      ${L.reports.map((r) => `<option value="${esc(r.id)}"${repB?.id === r.id ? ' selected' : ''}>Après : ${esc(r.id)} (${esc(r.host)} · ${esc(r.profile)})</option>`).join('')}
                    </select>
                    <button type="button" class="ed-btn ed-btn-xs" data-ed-act="compare-delta">Comparer</button>
                  </div>
                </div>
                ${
                  diffRows
                    ? `<div class="ed-table-wrap"><table class="ed-table">
                        <thead><tr><th>Contrôle</th><th>Avant</th><th>Après</th><th>Évolution</th></tr></thead>
                        <tbody>
                          ${diffRows
                            .map(
                              (d) => `<tr>
                                <td><code>${esc(d.id)}</code></td>
                                <td>${esc(d.previous)} (${esc(d.before)})</td>
                                <td>${esc(d.value)} (${esc(d.status)})</td>
                                <td>${badge(d.change, d.change === 'Corrigé' ? 'ok' : d.change === 'Régression' ? 'crit' : 'muted')}</td>
                              </tr>`,
                            )
                            .join('')}
                        </tbody>
                      </table></div>`
                    : '<p class="ed-empty">Sélectionne deux mesures distinctes pour afficher le delta.</p>'
                }
              </div>`
            : ''
        }
      </section>`;
    }

    function renderBody() {
      const parts = state.route.split('/');
      const sec = parts[0];
      const sub = parts[1];
      if (sec === 'alertes') return sub ? renderAlertDetail(sub) : renderAlertsList();
      if (sec === 'postes') return sub ? renderHostDetail(sub) : renderHostsList();
      if (sec === 'chasse') return renderHunt();
      if (sec === 'anneaux') return renderRings();
      if (sec === 'regles') return renderRules();
      if (sec === 'referentiel') return renderReferentiel();
      if (sec === 'journal') return renderJournal();
      return renderHome();
    }

    function render() {
      el.innerHTML = `<div class="ed-root">
        ${renderTopbar()}
        ${
          state.notice
            ? `<div class="ed-notice ed-n-${state.notice.tone}" role="status" aria-live="polite">
                <span>${esc(state.notice.msg)}</span>
                <button type="button" class="ed-link" data-ed-act="dismiss-notice" aria-label="Fermer">✕</button>
              </div>`
            : ''
        }
        <main class="ed-main">${renderBody()}</main>
        ${renderPolicyModal()}
      </div>`;
    }

    // ------------------------------------------------------------------- événements DOM
    function onClick(e) {
      const navBtn = e.target.closest('[data-ed-nav]');
      if (navBtn) {
        navigate(navBtn.getAttribute('data-ed-nav'));
        return;
      }
      const actBtn = e.target.closest('[data-ed-act]');
      if (!actBtn) return;
      const act = actBtn.getAttribute('data-ed-act');

      if (act === 'dismiss-notice') {
        state.notice = null;
        render();
        return;
      }
      if (act === 'filter-alerts') {
        state.alertFilter = actBtn.getAttribute('data-val');
        render();
        return;
      }
      if (act === 'alert-tab') {
        state.alertTab = actBtn.getAttribute('data-val');
        render();
        return;
      }
      if (act === 'host-tab') {
        state.hostTab = actBtn.getAttribute('data-val');
        render();
        return;
      }
      if (act === 'host-profile') {
        state.hostProfile = actBtn.getAttribute('data-val');
        render();
        return;
      }
      if (act === 'host-family') {
        state.hostFamily = actBtn.getAttribute('data-val');
        render();
        return;
      }
      if (act === 'select-ev') {
        const uid = actBtn.getAttribute('data-uid');
        state.selectedEv = uid;
        try {
          PW.observe(L, 'ligne', uid);
          if (ctx.changed) ctx.changed();
        } catch (_) {}
        render();
        return;
      }
      if (act === 'pin-ev') {
        e.stopPropagation();
        const aid = actBtn.getAttribute('data-alert');
        const uid = actBtn.getAttribute('data-uid');
        mutate(() => PW.pin(L, aid, uid), `Preuve ${uid} épinglée sur ${aid}.`);
        return;
      }
      if (act === 'assign-alert') {
        const aid = actBtn.getAttribute('data-alert');
        const owner = el.querySelector('#ed-owner-sel')?.value || 'Quentin';
        mutate(() => PW.assign(L, aid, owner), `Alerte ${aid} attribuée à ${owner}.`);
        return;
      }
      if (act === 'classify-alert') {
        const aid = actBtn.getAttribute('data-alert');
        const verdict = el.querySelector('#ed-verdict-sel')?.value;
        const mitre = el.querySelector('#ed-mitre-sel')?.value;
        mutate(() => PW.classify(L, aid, verdict, mitre), `Alerte ${aid} qualifiée : ${verdict} (${mitre}).`);
        return;
      }
      if (act === 'close-alert') {
        const aid = actBtn.getAttribute('data-alert');
        mutate(() => PW.close(L, aid), `Alerte ${aid} clôturée.`);
        return;
      }
      if (act === 'add-note') {
        const aid = actBtn.getAttribute('data-alert');
        const txt = el.querySelector('#ed-note-txt')?.value || '';
        state.noteDraft = txt;
        mutate(() => {
          PW.comment(L, aid, txt);
          state.noteDraft = '';
        }, `Note ajoutée sur ${aid}.`);
        return;
      }
      if (act === 'respond') {
        const host = actBtn.getAttribute('data-host');
        const op = actBtn.getAttribute('data-op');
        const ticket = el.querySelector('#ed-ticket-in')?.value?.trim() || '';
        state.ticketDraft = ticket;
        mutate(() => PW.respond(L, PW.machine(L, host), op, ticket), `${op} exécuté sur ${host} (${ticket}).`);
        return;
      }
      if (act === 'set-policy') {
        const host = actBtn.getAttribute('data-host');
        const key = actBtn.getAttribute('data-key');
        const val = actBtn.getAttribute('data-val');
        mutate(() => PW.set(L, PW.machine(L, host), key, val), `Stratégie ${key} appliquée sur ${host} → ${val}.`);
        return;
      }
      if (act === 'remove-excl') {
        const host = actBtn.getAttribute('data-host');
        const path = actBtn.getAttribute('data-path');
        mutate(() => PW.removePath(L, PW.machine(L, host), path), `Exclusion ${path} supprimée de ${host}.`);
        return;
      }
      if (act === 'test-app') {
        const host = actBtn.getAttribute('data-host');
        const key = actBtn.getAttribute('data-key');
        mutate(() => {
          const res = PW.test(L, PW.machine(L, host), key);
          notify(res.ok ? `Recette ${key} réussie sur ${host}.` : `Conflit détecté : ${res.reason}`, res.ok ? 'ok' : 'warn');
        });
        return;
      }
      if (act === 'repair-app') {
        const host = actBtn.getAttribute('data-host');
        const key = actBtn.getAttribute('data-key');
        mutate(() => PW.repair(L, PW.machine(L, host), key), `Correction métier déployée pour ${key} sur ${host}. Relance la recette.`);
        return;
      }
      if (act === 'restart-host') {
        const host = actBtn.getAttribute('data-host');
        mutate(() => PW.restart(L, PW.machine(L, host)), `Poste ${host} redémarré en fenêtre de maintenance.`);
        return;
      }
      if (act === 'audit-host') {
        const host = actBtn.getAttribute('data-host');
        const profile = actBtn.getAttribute('data-profile');
        mutate(() => {
          const rep = PW.audit(L, PW.machine(L, host), profile);
          notify(`Mesure ${rep.id} (${profile}) : ${rep.pass}/${rep.total} conformes (${rep.rate} %).`, 'ok');
        });
        return;
      }
      if (act === 'rollout') {
        const key = actBtn.getAttribute('data-key');
        const ring = actBtn.getAttribute('data-ring');
        const mode = actBtn.getAttribute('data-mode');
        mutate(() => PW.rollout(L, key, ring, mode), `${mode} (${key}) exécuté sur l’anneau ${ring}.`);
        return;
      }
      if (act === 'replay-rule') {
        const rid = actBtn.getAttribute('data-rule');
        const win = Number(el.querySelector('#ed-win-in')?.value || 60);
        state.replayWindow = win;
        mutate(() => {
          state.replayHits = PW.replay(L, rid, win);
          notify(`Rejeu ${rid} (${win} s) : ${state.replayHits.length} correspondance(s).`, 'info');
        });
        return;
      }
      if (act === 'publish-rule') {
        const rid = actBtn.getAttribute('data-rule');
        const win = Number(el.querySelector('#ed-win-in')?.value || 60);
        state.replayWindow = win;
        mutate(() => {
          PW.publish(L, rid, win);
          state.replayHits = L.rules[rid].result;
        }, `Règle ${rid} publiée avec fenêtre ${win} s.`);
        return;
      }
      if (act === 'add-exception') {
        const aid = el.querySelector('#ed-exc-alert')?.value?.trim() || 'A21';
        const ref = el.querySelector('#ed-exc-ref')?.value?.trim() || '';
        const days = Number(el.querySelector('#ed-exc-days')?.value || 7);
        state.excRef = ref;
        state.excDays = days;
        mutate(() => PW.exception(L, aid, days, ref), `Exception ciblée créée sur ${aid} (${ref}, ${days} j).`);
        return;
      }
      if (act === 'open-policy') {
        const key = actBtn.getAttribute('data-key');
        state.modalPolicy = key;
        try {
          PW.observe(L, 'contrôle', key);
          if (ctx.changed) ctx.changed();
        } catch (_) {}
        render();
        return;
      }
      if (act === 'close-modal') {
        state.modalPolicy = null;
        render();
        return;
      }
      if (act === 'hunt-apply') {
        state.huntHost = el.querySelector('#ed-hunt-host')?.value || 'Tous';
        state.huntOrigin = el.querySelector('#ed-hunt-origin')?.value || 'Toutes';
        state.huntCode = el.querySelector('#ed-hunt-code')?.value || 'Tous';
        state.huntQuery = el.querySelector('#ed-hunt-q')?.value || '';
        render();
        return;
      }
      if (act === 'hunt-preset') {
        const v = actBtn.getAttribute('data-val');
        state.huntHost = 'Tous';
        state.huntOrigin = 'Toutes';
        state.huntCode = 'Tous';
        state.huntQuery = '';
        if (v === 'ps') state.huntQuery = 'powershell';
        else if (v === 'net') state.huntCode = '3';
        else if (v === 'reg') state.huntCode = '13';
        else if (v === 'asr') state.huntCode = '1122';
        render();
        return;
      }
      if (act === 'ref-scope') {
        state.refScope = actBtn.getAttribute('data-val');
        render();
        return;
      }
      if (act === 'ref-family') {
        state.refFamily = actBtn.getAttribute('data-val');
        render();
        return;
      }
      if (act === 'compare-delta') {
        state.deltaA = el.querySelector('#ed-delta-a')?.value || '';
        state.deltaB = el.querySelector('#ed-delta-b')?.value || '';
        render();
        return;
      }
      if (act === 'sample-host') {
        const host = actBtn.getAttribute('data-host');
        mutate(() => PW.sample(L, PW.machine(L, host)), `Événements de test générés sur ${host}.`);
        return;
      }
    }

    function onKeyDown(e) {
      if (e.key === 'Escape' && state.modalPolicy) {
        state.modalPolicy = null;
        render();
      }
    }

    el.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    render();

    return {
      go(route) {
        navigate(route);
      },
      destroy() {
        el.removeEventListener('click', onClick);
        document.removeEventListener('keydown', onKeyDown);
      },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);

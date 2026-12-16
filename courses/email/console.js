(function (G) {
  'use strict';
  const E = G.EM;
  const h = E.esc;
  const statusLabel = {
    queued: 'En file', deferred: 'Différé', delivered: 'Distribué', quarantined: 'En quarantaine',
    rejected: 'Rejeté', purged: 'Purgé', pass: 'Réussi', fail: 'Échec', softfail: 'Échec souple',
    permerror: 'Erreur permanente', temperror: 'Erreur temporaire', none: 'Aucun', neutral: 'Neutre',
    secure: 'Validé', insecure: 'Non signé', bogus: 'Invalide', open: 'Ouvert'
  };
  const nav = [
    { id: 'accueil', icon: 'home', title: 'Vue d’ensemble', group: 'Suivi' },
    { id: 'zones', icon: 'dns', title: 'Zones DNS', group: 'Publication' },
    { id: 'résolveur', icon: 'search', title: 'Résolveur', group: 'Publication' },
    { id: 'transport', icon: 'lock', title: 'Transport TLS', group: 'Publication' },
    { id: 'file', icon: 'mail', title: 'Messages', group: 'Passerelle' },
    { id: 'analyse', icon: 'search', title: 'En-têtes', group: 'Passerelle' },
    { id: 'quarantaine', icon: 'shield', title: 'Quarantaine', group: 'Passerelle' },
    { id: 'règles', icon: 'rules', title: 'Règles', group: 'Passerelle' },
    { id: 'paramètres', icon: 'rules', title: 'Protection', group: 'Passerelle' },
    { id: 'rapports', icon: 'chart', title: 'Rapports DMARC', group: 'Enquête' },
    { id: 'signalements', icon: 'flag', title: 'Signalements', group: 'Enquête' },
    { id: 'comparaison', icon: 'dns', title: 'Comparaison DNS', group: 'Changements' },
    { id: 'changements', icon: 'rules', title: 'Plans DNS', group: 'Changements' },
    { id: 'sortants', icon: 'mail', title: 'Transport sortant', group: 'Exploitation' },
    { id: 'destinataires', icon: 'check', title: 'Conformité d’envoi', group: 'Exploitation' },
    { id: 'bimi', icon: 'shield', title: 'Diagnostic BIMI', group: 'Exploitation' },
    { id: 'originaux', icon: 'search', title: 'Lecture d’originaux', group: 'Enquête' },
    { id: 'collecte', icon: 'chart', title: 'Collecte des rapports', group: 'Enquête' },
    { id: 'incidents', icon: 'flag', title: 'Dossiers d’incident', group: 'Enquête' },
    { id: 'journal', icon: 'clock', title: 'Journal', group: 'Enquête' }
  ];
  const paths = {
    home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z', dns: 'M4 4h16v6H4zM4 14h16v6H4zM7 7h1m-1 10h1',
    search: 'M16.5 16.5 21 21M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z',
    lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
    mail: 'M3 5h18v14H3zM3 6l9 7 9-7', shield: 'M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5zM8 12l3 3 5-6',
    rules: 'M5 5h14M5 12h14M5 19h14M8 3v4m8 3v4m-5 3v4',
    chart: 'M4 4v16h16M8 16v-4m5 4V8m5 8v-6',
    flag: 'M5 21V4m0 1c5-4 8 4 14 0v9c-6 4-9-4-14 0',
    clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM12 6v7l4 2',
    plus: 'M12 5v14M5 12h14', close: 'M5 5l14 14m0-14L5 19', arrow: 'M5 12h14m-6-6 6 6-6 6',
    check: 'm4 12 5 5 11-11', download: 'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4'
  };
  function icon(key) {
    return '<svg class="em-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
      paths[key] + '"/></svg>';
  }
  function button(label, action, arg = '', tone = '', glyph = '') {
    return '<button type="button" class="em-button ' + (tone ? 'em-' + tone : '') + '" data-em-act="' + h(action) +
      '" data-em-arg="' + h(arg) + '">' + (glyph ? icon(glyph) : '') + h(label) + '</button>';
  }
  function link(label, route) { return button(label, 'go', route, 'link', 'arrow'); }
  function pill(status) {
    const good = ['pass', 'delivered', 'secure', 'NOERROR', 'testing', 'enforce'].includes(status);
    const bad = ['fail', 'rejected', 'permerror', 'bogus', 'purged', 'NXDOMAIN', 'SERVFAIL'].includes(status);
    const warn = ['quarantined', 'softfail', 'temperror', 'deferred', 'open'].includes(status);
    return '<span class="em-pill ' + (good ? 'em-ok' : bad ? 'em-bad' : warn ? 'em-warn' : 'em-neutral') +
      '">' + h(statusLabel[status] || status || '—') + '</span>';
  }
  function field(label, name, value = '', options = {}) {
    const tip = options.tip ? '<small class="em-field-tip">' + h(options.tip) + '</small>' : '';
    const attributes = [
      'name="' + h(name) + '"',
      options.required ? 'required' : '',
      options.placeholder ? 'placeholder="' + h(options.placeholder) + '"' : '',
      options.min !== undefined ? 'min="' + h(options.min) + '"' : '',
      options.max !== undefined ? 'max="' + h(options.max) + '"' : '',
      options.maxlength ? 'maxlength="' + h(options.maxlength) + '"' : ''
    ].filter(Boolean).join(' ');
    let control;
    if (options.choices) control = '<select ' + attributes + '>' + options.choices.map(choice => {
      const [id, labelText] = Array.isArray(choice) ? choice : [choice, choice];
      return '<option value="' + h(id) + '"' + (String(value) === String(id) ? ' selected' : '') + '>' + h(labelText) + '</option>';
    }).join('') + '</select>';
    else if (options.multiline) control = '<textarea rows="' + (options.rows || 4) + '" ' + attributes + '>' + h(value) + '</textarea>';
    else control = '<input type="' + h(options.type || 'text') + '" ' + attributes + ' value="' + h(value) + '">';
    return '<label class="em-field"><span>' + h(label) + '</span>' + control + tip + '</label>';
  }
  function checkbox(label, name, value, tip = '') {
    return '<label class="em-checkbox"><input type="checkbox" name="' + h(name) + '"' + (value ? ' checked' : '') +
      '><span><b>' + h(label) + '</b>' + (tip ? '<small>' + h(tip) + '</small>' : '') + '</span></label>';
  }
  function pane(title, body, actions = '', intro = '') {
    return '<section class="em-pane"><header class="em-pane-head"><div><h2>' + h(title) + '</h2>' +
      (intro ? '<p>' + h(intro) + '</p>' : '') + '</div>' + (actions ? '<div class="em-actions">' + actions + '</div>' : '') +
      '</header><div class="em-pane-body">' + body + '</div></section>';
  }
  function empty(message) { return '<div class="em-empty">' + icon('search') + '<p>' + h(message) + '</p></div>'; }
  function code(value) { return '<code>' + h(value) + '</code>'; }
  function pairs(rows) {
    return '<dl class="em-pairs">' + rows.map(row => '<div><dt>' + h(row[0]) + '</dt><dd>' +
      (row[2] ? row[1] : h(row[1] ?? '—')) + '</dd></div>').join('') + '</dl>';
  }
  function form(action, fields, label, buttons = '') {
    return '<form class="em-form" data-em-form="' + h(action) + '">' + fields +
      '<div class="em-form-actions"><button type="submit" class="em-button em-primary">' + h(label) + '</button>' +
      buttons + '</div><div class="em-form-error" aria-live="polite"></div></form>';
  }
  function rowText(values) { return values.map(value => h(value)); }
  function table(V, id, columns, rows, noRows) {
    if (!rows.length) return empty(noRows);
    const state = V.sort[id];
    const records = [...rows];
    if (state) records.sort((a, b) => {
      const x = a.keys[state.key];
      const y = b.keys[state.key];
      return (typeof x === 'number' && typeof y === 'number' ? x - y :
        String(x ?? '').localeCompare(String(y ?? ''), 'fr', { numeric: true })) * state.dir;
    });
    let head = '';
    for (let i = 0; i < columns.length; i++) {
      const column = columns[i];
      const active = state?.key === i;
      head += '<th scope="col"' + (active ? ' aria-sort="' + (state.dir === 1 ? 'ascending' : 'descending') + '"' : '') + '>' +
        (column[1] ? button(column[0] + (active ? state.dir === 1 ? ' ↑' : ' ↓' : ''), 'sort', id + '/' + i, 'column') :
          h(column[0])) + '</th>';
    }
    const cells = records.map(row => '<tr>' + row.cells.map(cell => '<td>' + cell + '</td>').join('') + '</tr>');
    return '<div class="em-table-wrap" tabindex="0" role="region" aria-label="Tableau ' + h(id) + '"><table class="em-table">' +
      '<thead><tr>' + head + '</tr></thead><tbody>' + cells.join('') + '</tbody></table></div>';
  }
  function at(ms) { return new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'; }
  function percent(count, total) { return total ? Math.round(count * 1000 / total) / 10 + ' %' : '—'; }
  function dateInput(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function filterText(V, key, label) {
    return '<label class="em-filter">' + icon('search') + '<span class="em-sr">' + h(label) + '</span>' +
      '<input type="search" data-em-filter="' + h(key) + '" placeholder="' + h(label) + '" value="' +
      h(V.filters[key] || '') + '"></label>';
  }
  function matching(V, key, cells) {
    const needle = (V.filters[key] || '').toLocaleLowerCase('fr').trim();
    return !needle || cells.join(' ').toLocaleLowerCase('fr').includes(needle);
  }
  function cards(entries) {
    return '<div class="em-metrics">' + entries.map(entry => '<article class="em-metric"><span>' + h(entry[0]) + '</span>' +
      '<strong>' + h(entry[1]) + '</strong><small>' + h(entry[2]) + '</small></article>').join('') + '</div>';
  }
  function note(label, text, tone = '') {
    return '<aside class="em-note ' + (tone ? 'em-' + tone : '') + '"><strong>' + h(label) + '</strong><p>' + h(text) + '</p></aside>';
  }

  function home(V) {
    const L = V.L;
    const queue = L.messages.filter(m => ['queued', 'deferred'].includes(m.status)).length;
    const held = L.messages.filter(m => m.status === 'quarantined').length;
    const delivered = L.messages.filter(m => m.status === 'delivered').length;
    const open = L.tickets.filter(t => t.state === 'open').length;
    const routes = [
      ['dns', 'Publication DNS', 'Contrôle les MX et les TXT d’authentification avec les vues autorité et cache.', 'zones'],
      ['mail', 'Distribution', 'Examine les files, analyse un message et applique la politique active à sa réception.', 'file'],
      ['chart', 'Télémétrie', 'Distingue les sources légitimes et les échecs d’alignement dans les agrégats.', 'rapports'],
      ['flag', 'Réponse', 'Retrouve les signalements, vérifie la portée et consigne un retrait.', 'signalements']
    ];
    return '<div class="em-overview">' +
      cards([['En attente', queue, 'Réception simulée'], ['Distribués', delivered, 'Boîtes de réception'],
        ['En quarantaine', held, 'Examen nécessaire'], ['Signalements', open, 'Dossiers ouverts']]) +
      '<div class="em-route-grid">' + routes.map(([glyph, title, description, route]) =>
        '<article class="em-route-card">' + icon(glyph) + '<h2>' + h(title) + '</h2><p>' + h(description) + '</p>' +
        link('Ouvrir', route) + '</article>').join('') + '</div>' +
      pane('État de l’atelier', pairs([
        ['Horloge', at(L.time)], ['Relais principal', E.relay],
        ['Zones', L.records.length + ' enregistrements'], ['Politique de filtrage', L.settings.threshold + ' / 100']
      ]), link('Voir le journal', 'journal'), 'Le terminal et cette console consultent la même instance de mission.') + '</div>';
  }

  function zones(V, section) {
    const L = V.L;
    const selection = section && E.own(L.zones, section) ? section : E.domain;
    const zone = L.zones[selection];
    const names = Object.keys(L.zones).sort();
    const records = L.records.filter(row => row.zone === selection && matching(V, 'dns', [row.name, row.type, row.value]));
    const zoneSelect = '<label class="em-field em-inline-field"><span>Zone</span><select data-em-select="zone">' +
      names.map(name => '<option' + (selection === name ? ' selected' : '') + '>' + h(name) + '</option>').join('') +
      '</select></label>';
    return pane(selection, '<div class="em-filterbar">' + zoneSelect + filterText(V, 'dns', 'Filtrer nom, type ou valeur') + '</div>' +
      table(V, 'dns', [['Nom', true], ['Type', true], ['TTL', true], ['Valeur', true], ['Actions']], records.map(row => ({
        keys: [row.name, row.type, row.ttl, row.value],
        cells: [code(row.name), pill(row.type), h(row.ttl), code(row.value),
          '<div class="em-row-actions">' + button('Modifier', 'edit-record', row.id, 'small') +
          button('Retirer', 'delete-record', row.id, 'small') + '</div>']
      })), 'Aucun enregistrement ne correspond à ce filtre.'),
    button('Nouvel enregistrement', 'new-record', selection, 'primary', 'plus') + button('DNSSEC', 'dnssec', selection),
    'État DNSSEC de la zone · ' + (statusLabel[zone.dnssec] || zone.dnssec)) +
      note('Publication et visibilité', 'Une écriture apparaît aussitôt côté autorité. Une réponse déjà mémorisée par le résolveur reste visible jusqu’à son expiration.');
  }
  function recordEditor(V, id, zone = E.domain) {
    const row = V.L.records.find(record => record.id === id);
    const title = row ? 'Modifier ' + row.id : 'Ajouter un enregistrement';
    openDialog(V, title, form('record', '<input type="hidden" name="id" value="' + h(row?.id || '') + '">' +
      field('Nom DNS complet', 'name', row?.name || zone, { required: true, maxlength: 253,
        tip: 'Exemple _dmarc.aurora-sport.fr pour une politique DMARC.' }) +
      '<div class="em-fields">' + field('Type', 'type', row?.type || 'TXT', { choices: E.types }) +
      field('TTL en secondes', 'ttl', row?.ttl ?? 300, { type: 'number', min: 0, max: 2147483647, required: true }) + '</div>' +
      field('Valeur', 'value', row?.value || '', { multiline: true, required: true, maxlength: 4096,
        tip: 'TXT sans guillemets extérieurs. MX au format priorité, espace, hôte.' }), 'Publier', button('Annuler', 'close')));
  }

  function resolver(V) {
    const L = V.L;
    const q = V.local.dns || { name: E.domain, type: 'MX', server: 'cache' };
    const recent = L.ev.filter(e => e.kind === 'dns-query').slice(-12).reverse();
    const result = V.local.answer;
    const results = result ? pane('Réponse DNS', pairs([
      ['Nom et type', q.name + ' ' + q.type], ['Code', pill(result.code), true],
      ['Origine', q.server === 'authority' ? 'Autorité' : result.cached ? 'Cache récursif' : 'Résolution récursive'],
      ['TTL restant', (result.ttl ?? 0) + ' s']
    ]) + table(V, 'answer', [['Nom', true], ['Type', true], ['Valeur', true]],
      [...result.chain, ...result.rows].map(row => ({ keys: [row.name, row.type, row.value],
        cells: [code(row.name), h(row.type), code(row.value)] })), 'La section réponse ne contient aucun enregistrement.')) : '';
    const cache = Object.entries(L.cache).filter(([, value]) => value.until > L.time);
    return '<div class="em-view-grid">' +
      pane('Interroger un enregistrement', form('query', '<div class="em-fields">' +
        field('Nom', 'name', q.name, { required: true }) + field('Type', 'type', q.type, { choices: [...E.types, 'ANY'] }) +
        '</div>' + field('Serveur', 'server', q.server, { choices: [['cache', 'Résolveur récursif'], ['authority', 'Serveur faisant autorité']] }),
      'Interroger')) + results +
      pane('Réponses en cache', table(V, 'cache', [['Question', true], ['Code', true], ['Expire le', true]],
        cache.map(([name, value]) => ({ keys: [name, value.answer.code, value.until],
          cells: [code(name), pill(value.answer.code), h(at(value.until))] })), 'Le cache est vide.'),
      button('Vider le cache local', 'flush') + button('Avancer l’horloge', 'clock')) +
      pane('Requêtes récentes', table(V, 'queries', [['Heure', true], ['Nom', true], ['Type', true], ['Serveur'], ['Code']],
        recent.map(row => ({ keys: [row.at, row.name, row.type], cells: [h(at(row.at)), code(row.name), h(row.type),
          h(row.auth ? 'Autorité' : 'Récursif'), pill(row.code)] })), 'Aucune requête consignée.')) + '</div>';
  }

  function transport(V) {
    const L = V.L;
    const zone = V.local.tlsZone || E.domain;
    const host = V.local.tlsHost || E.relay;
    const sts = L.sts[zone];
    const cache = L.stsCache[zone];
    const observations = L.probes.slice(-30).reverse();
    const tlsRpt = L.records.filter(row => row.type === 'TXT' && row.name.startsWith('_smtp._tls.'));
    return '<div class="em-view-grid">' +
      pane('Tester un relais', form('probe', '<div class="em-fields">' +
        field('Domaine destinataire', 'zone', zone, { choices: [E.domain, 'depot.example'] }) +
        field('Relais SMTP', 'host', host, { choices: Object.keys(L.hosts) }) + '</div>', 'Tester'), '',
      'Le test compare STARTTLS, l’identité du certificat et la politique de transport du laboratoire.') +
      pane('Politique MTA-STS', sts ? pairs([
        ['Mode publié', pill(sts.mode), true], ['Service HTTPS', sts.https ? 'Disponible' : 'Indisponible'],
        ['MX autorisés', sts.mx.join(', ') || '—'], ['Durée max_age', sts.maxAge + ' s'],
        ['Mode mis en cache', cache && cache.until > L.time ? cache.mode + ' jusqu’au ' + at(cache.until) : 'Aucune politique active']
      ]) : empty('Aucune politique HTTPS n’est publiée pour ' + zone + '.'),
      button('Éditer la politique', 'sts-edit', zone), zone) +
      pane('Publication TLS-RPT', table(V, 'tlsrpt', [['Nom', true], ['Déclaration', true]],
        tlsRpt.map(row => ({ keys: [row.name, row.value], cells: [code(row.name), code(row.value)] })),
        'Aucune destination TLS-RPT publiée.'),
      button('Ajouter un TXT TLS-RPT', 'tls-rpt', zone), 'Le TXT désigne la boîte de collecte des rapports de transport.') +
      pane('Tests de transport et incidents', table(V, 'tls', [['Heure', true], ['Relais', true],
        ['Mode', true], ['Mécanisme'], ['Cause'], ['Décision']], observations.map(row => ({
        keys: [row.time, row.host, row.mode],
        cells: [h(at(row.time)), code(row.host), pill(row.mode), h(row.dane ? 'DANE' : row.starttls ? 'STARTTLS' : 'Clair'),
          h(row.failure || '—'), pill(row.blocked ? 'deferred' : 'pass')]
      })), 'Aucun test consigné.')) + '</div>';
  }

  function messageTable(V, mode, section) {
    const L = V.L;
    const status = section || (mode === 'quarantaine' ? 'quarantined' : 'all');
    const changeStatus = mode === 'file' ? '<label class="em-field em-inline-field"><span>État</span>' +
      '<select data-em-select="message-status">' + ['all', 'queued', 'deferred', 'delivered', 'quarantined', 'rejected', 'purged'].map(state =>
      '<option value="' + state + '"' + (state === status ? ' selected' : '') + '>' +
        h(statusLabel[state] || 'Tous les états') + '</option>').join('') + '</select></label>' : '';
    const messages = L.messages.filter(m => (status === 'all' || m.status === status) &&
      matching(V, mode, [m.id, m.subject, m.from, m.to, m.ip, m.campaign]));
    return pane(mode === 'quarantaine' ? 'Messages retenus' : 'Traçage des messages',
      '<div class="em-filterbar">' + changeStatus + filterText(V, mode, 'Filtrer expéditeur, objet, IP ou campagne') + '</div>' +
      table(V, mode, [['ID', true], ['Objet et expéditeur', true], ['Destinataire', true], ['Sens', true], ['État', true], ['Actions']],
        messages.map(m => {
          const actions = [button('Examiner', 'go', 'analyse/' + m.id, 'small')];
          if (['queued', 'deferred'].includes(m.status)) actions.push(button('Traiter', 'process', m.id, 'small'));
          if (m.status === 'delivered') actions.push(button('Retenir', 'disposition', m.id + '/quarantined', 'small'));
          if (m.status === 'quarantined') {
            actions.push(button('Libérer', 'disposition', m.id + '/delivered', 'small'));
            actions.push(button('Purger', 'disposition', m.id + '/purged', 'small'));
          }
          return { keys: [m.id, m.subject, m.to, m.direction, m.status],
            cells: [code(m.id), '<strong>' + h(m.subject) + '</strong><small class="em-secondary">' + h(m.from) + '</small>',
              h(m.to), h(m.direction === 'in' ? 'Entrant' : 'Sortant'), pill(m.status),
              '<div class="em-row-actions">' + actions.join('') + '</div>'] };
        }), 'Aucun message dans cette vue.'), '', mode === 'quarantaine' ?
      'La libération exige une justification et une nouvelle évaluation de la protection active.' :
      'Traiter une file applique la politique à l’instant de la décision. Examiner conserve le message dans son état courant.');
  }

  function identityMap(m) {
    const columns = [
      { title: 'Session', value: m.ip, small: 'Adresse IP observée' },
      { title: 'Enveloppe SMTP', value: m.envelope || '<>', small: 'MAIL FROM, repli sur HELO si vide' },
      { title: 'Auteur affiché', value: m.from, small: 'From au format RFC 5322' },
      { title: 'Destination', value: m.to, small: 'Distribution de l’atelier' }
    ];
    return '<ol class="em-flow">' + columns.map(item => '<li><span>' + h(item.title) + '</span><strong>' +
      h(item.value) + '</strong><small>' + h(item.small) + '</small></li>').join('') + '</ol>';
  }
  function analyzer(V, section) {
    const L = V.L;
    const m = L.messages.find(m => m.id === section) || L.messages[0];
    const result = L.analysis[m.id];
    const selection = '<label class="em-field em-inline-field"><span>Message</span><select data-em-select="inspect-message">' +
      L.messages.map(msg => '<option value="' + h(msg.id) + '"' + (m.id === msg.id ? ' selected' : '') + '>' +
        h(msg.id + ' · ' + msg.subject) + '</option>').join('') + '</select></label>';
    const actions = button('Analyser', 'inspect', m.id, 'primary', 'search') + button('Signaler', 'report', m.id, '', 'flag') +
      (m.status === 'delivered' || m.status === 'quarantined' ? button('Purger', 'disposition', m.id + '/purged', 'danger') : '');
    if (!result) return pane('Identités du message', selection + identityMap(m) +
      empty('Lance une analyse pour afficher les résultats détaillés.'), actions, m.subject);
    const { auth, filter } = result;
    const d = auth.dmarc;
    return '<div class="em-view-grid">' +
      pane('Identités du message', selection + identityMap(m), actions, m.subject) +
      '<div class="em-view-split">' +
      pane('SPF', pairs([['Verdict', pill(auth.spf.status), true], ['Domaine évalué', auth.spf.domain],
        ['Termes DNS', auth.spf.lookups + ' / 10'], ['Réponses vides', auth.spf.voids],
        ['Explication', auth.spf.detail || 'Voir la trace ci-dessous']]) +
      table(V, 'spf', [['Mécanisme'], ['Domaine'], ['Évaluation']], auth.spf.trace.map(row => ({
        keys: [], cells: [code(row.mechanism), code(row.name), h(row.match ? 'Correspond à la source' : 'Terme DNS ' + row.count)]
      })), 'Aucun mécanisme évalué.')) +
      pane('DMARC et ARC', pairs([['Verdict DMARC', pill(d.status), true], ['Auteur', d.author],
        ['Domaine de politique', d.owner], ['SPF aligné et réussi', d.spf ? 'Oui' : 'Non'],
        ['DKIM aligné et réussi', d.dkim ? 'Oui' : 'Non'], ['Disposition demandée', d.requested],
        ['Scelleur ARC', auth.arc.sealer || '—'], ['Dérogation locale ARC', auth.arc.override ? 'Oui' : 'Non']])) + '</div>' +
      pane('Signatures DKIM', table(V, 'dkim', [['Domaine d=', true], ['Sélecteur s=', true], ['Canonicalisation'],
        ['Verdict'], ['Explication']], auth.dkim.map(k => ({
        keys: [k.domain, k.selector], cells: [code(k.domain), code(k.selector), code(k.canon || 'simple/simple'), pill(k.status), h(k.detail)]
      })), 'Aucune signature DKIM.')) +
      pane('Filtrage', '<div class="em-score"><meter min="0" max="100" low="30" high="65" optimum="0" value="' +
        h(filter.score) + '">' + h(filter.score) + '</meter><strong>' + h(filter.score) + ' / 100</strong></div>' +
        pairs([['État réel du message', pill(m.status), true], ['Décision si évalué', pill(filter.action), true],
          ['Règle prioritaire', filter.rule || '—'], ['URLs réécrites', String(filter.rewritten.length)]]) +
        table(V, 'signaux', [['Signal'], ['Points', true]], filter.signals.map(row => ({
          keys: [row.label, row.score], cells: [h(row.label), h(row.score > 0 ? '+' + row.score : row.score)]
        })), 'Aucun signal de filtrage.')) +
      pane('En-têtes bruts', '<pre class="em-pre">' + h(E.messageHeaders(m, auth, L.time)) + '</pre>', '',
        'L’en-tête Authentication-Results est généré par le relais Aurora à partir de cette analyse.') +
      pane('Artefacts inertes', table(V, 'artefacts', [['Type'], ['Nom ou hôte'], ['Empreinte ou URL locale'], ['Verdict']],
        [...m.attachments.map(file => ({ keys: [], cells: rowText(['Pièce jointe', file.name, file.hash, file.verdict]) })),
          ...m.urls.map(url => ({ keys: [], cells: rowText(['URL', url.host, filter.rewritten.find(u => u.id === url.id)?.proxy || '—', url.verdict]) }))],
        'Aucune URL ou pièce jointe inspectée.')) + '</div>';
  }

  function rules(V) {
    const entries = V.L.rules.filter(r => matching(V, 'rules', [r.id, r.label, r.field, r.value, r.action]));
    return pane('Règles locales', '<div class="em-filterbar">' + filterText(V, 'rules', 'Filtrer les règles') + '</div>' +
      table(V, 'rules', [['Priorité', true], ['Libellé', true], ['Critère', true], ['Action', true], ['Activation'], ['Actions']],
        entries.map(r => ({
          keys: [r.priority, r.label, r.field, r.action],
          cells: [h(r.priority), '<strong>' + h(r.label) + '</strong><small class="em-secondary">' + h(r.id) + '</small>',
            h(r.field) + '<small class="em-secondary">' + code(r.value) + '</small>', h(r.action), h(r.enabled ? 'Active' : 'Inactive'),
            '<div class="em-row-actions">' + button('Modifier', 'edit-rule', r.id, 'small') +
            button('Retirer', 'delete-rule', r.id, 'small') + '</div>']
        })), 'Aucune règle ne correspond à ce filtre.'), button('Nouvelle règle', 'new-rule', '', 'primary', 'plus'),
    'À critères identiques, la première règle active selon le numéro de priorité est retenue. La protection DMARC et le score restent évalués.');
  }
  function ruleEditor(V, id) {
    const rule = V.L.rules.find(r => r.id === id);
    openDialog(V, rule ? 'Modifier la règle ' + id : 'Nouvelle règle', form('rule',
      '<input type="hidden" name="id" value="' + h(id || '') + '">' +
      field('Libellé', 'label', rule?.label || '', { required: true, maxlength: 80 }) +
      '<div class="em-fields">' + field('Priorité', 'priority', rule?.priority ?? 100, { required: true, type: 'number', min: 1, max: 999 }) +
      field('Action', 'action', rule?.action || 'quarantine', { choices: [['quarantine', 'Quarantaine'], ['reject', 'Rejeter'], ['tag', 'Marquer']] }) +
      '</div>' + field('Champ', 'field', rule?.field || 'domain', { choices: [
        ['domain', 'Domaine From'], ['reply-domain', 'Domaine Reply-To'], ['source-ip', 'Réseau IP source'],
        ['url-domain', 'Domaine URL'], ['attachment-sha256', 'Empreinte de pièce jointe'], ['campaign', 'Campagne']
      ] }) + field('Valeur exacte ou réseau', 'value', rule?.value || '', { required: true }) +
      checkbox('Activer la règle', 'enabled', rule?.enabled ?? true), 'Enregistrer la règle', button('Annuler', 'close')));
  }
  function protection(V) {
    const s = V.L.settings;
    return '<div class="em-view-grid">' +
      pane('Paramètres de passerelle', form('settings', field('Seuil de quarantaine', 'threshold', s.threshold,
        { required: true, type: 'number', min: 1, max: 100, tip: 'Score entier de 1 à 100.' }) +
        checkbox('Isoler et analyser les pièces jointes', 'sandbox', s.sandbox, 'Utilise les verdicts inertes des échantillons.') +
        checkbox('Réécrire les URLs', 'rewrite', s.rewrite, 'Affiche un chemin local fictif pour l’analyse au clic.') +
        checkbox('Appliquer la disposition DMARC', 'enforceDmarc', s.enforceDmarc, 'Prend en compte les dérogations ARC locales.'), 'Enregistrer')) +
      pane('Scelleurs ARC de confiance', (V.L.arcTrust.length ? '<ul class="em-trust">' +
        V.L.arcTrust.map(name => '<li>' + code(name) + button('Retirer', 'untrust', name, 'small') + '</li>').join('') + '</ul>' :
        empty('Aucun scelleur ARC de confiance.')) +
        form('trust', field('Domaine du scelleur', 'domain', '', { required: true, tip: 'Renseigne uniquement un relais vérifié.' }), 'Ajouter à la confiance'),
      '', 'Une chaîne valide et un scelleur approuvé sont nécessaires à une dérogation motivée.') + '</div>';
  }

  function reportControls(V) {
    const day = V.local.reportDay ?? E.dayStart(V.L.time);
    const name = V.local.reportZone || E.domain;
    return { day, name, fields: '<div class="em-fields">' +
      field('Domaine de politique', 'zone', name, { choices: Object.keys(V.L.zones).filter(z => !z.endsWith('.arpa')) }) +
      field('Journée UTC', 'day', dateInput(day), { type: 'date', required: true }) + '</div>' };
  }
  function reports(V) {
    const controls = reportControls(V);
    const allRows = E.observed(V.L, controls.name, controls.day);
    const rows = allRows.filter(row => matching(V, 'reports', [row.ip, row.from, row.reporter, row.spfDomain, row.dkimDomain]));
    const total = allRows.reduce((n, row) => n + row.count, 0);
    const aligned = allRows.filter(row => row.spf === 'pass' || row.dkim === 'pass').reduce((n, row) => n + row.count, 0);
    const rejected = allRows.filter(row => row.disposition === 'reject').reduce((n, row) => n + row.count, 0);
    const senders = [...new Set(allRows.map(row => row.ip))].length;
    const sources = [...new Set(allRows.map(row => row.reporter))].length;
    return '<div class="em-view-grid">' +
      pane('Sélection du rapport', form('report-filter', controls.fields, 'Voir les agrégats'),
        button('Générer le trafic de la journée', 'generate', '', 'primary') +
        (total ? button('Exporter le CSV', 'export', '', '', 'download') : ''),
      'Les lignes de rapport regroupent des observations simulées. Les comptes sont des volumes, pas des messages individuels.') +
      cards([['Messages observés', total, sources + ' rapporteurs'], ['Alignement DMARC', percent(aligned, total), aligned + ' messages alignés'],
        ['Sources IP', senders, 'Adresses distinctes'], ['Disposition reject', rejected, 'Messages évalués']]) +
      pane('Ventilation par source et disposition', '<div class="em-filterbar">' + filterText(V, 'reports', 'Filtrer IP ou domaine') + '</div>' +
        table(V, 'rapports', [['Rapporteur', true], ['Source IP', true], ['From', true], ['Volume', true],
          ['SPF aligné'], ['DKIM aligné'], ['Disposition', true], ['Détail']], rows.map(row => ({
          keys: [row.reporter, row.ip, row.from, row.count, row.spf, row.dkim, row.disposition],
          cells: [h(row.reporter), code(row.ip), code(row.from), h(row.count), pill(row.spf), pill(row.dkim), pill(row.disposition),
            button('Voir', 'aggregate-detail', String(allRows.indexOf(row)), 'small')]
        })), 'Aucun agrégat pour cette sélection. Génère d’abord le trafic ou traite un message éligible.')) + '</div>';
  }
  function tickets(V) {
    const L = V.L;
    return pane('Signalements utilisateurs', table(V, 'signalements', [['Heure', true], ['Message', true], ['Motif', true], ['État', true], ['Action']],
      L.tickets.map(ticket => ({
        keys: [ticket.time, ticket.id, ticket.reason, ticket.state],
        cells: [h(at(ticket.time)), code(ticket.id), h(ticket.reason), pill(ticket.state), button('Examiner', 'go', 'analyse/' + ticket.id, 'small')]
      })), 'Aucun signalement enregistré.'), link('Ouvrir le traçage', 'file'),
    'Le signalement identifie le message d’origine et conserve le motif sans transférer ses liens ou pièces jointes.');
  }
  function audit(V) {
    const events = V.L.ev.filter(row => matching(V, 'audit', [row.kind, row.id, row.name, row.host, row.reason])).slice(-100).reverse();
    return pane('Événements récents', '<div class="em-filterbar">' + filterText(V, 'audit', 'Filtrer opération, ID ou hôte') + '</div>' +
      table(V, 'journal', [['Séquence', true], ['Heure', true], ['Opération', true], ['Attributs']],
        events.map(item => {
          const { seq, at: time, kind, ...fields } = item;
          return { keys: [seq, time, kind], cells: [h(seq), h(at(time)), code(kind),
            code(Object.entries(fields).map(([k, v]) => k + '=' + v).join(' '))] };
        }), 'Aucune opération enregistrée.'), button('Actualiser', 'refresh'), 'Affichage des 100 dernières opérations qui correspondent au filtre.');
  }

  function hidden(name, value) {
    return '<input type="hidden" name="' + h(name) + '" value="' + h(value) + '">';
  }
  function pre(text, name = 'Sortie texte') {
    return '<pre class="em-pre" tabindex="0" aria-label="' + h(name) + '">' + h(text) + '</pre>';
  }
  function columns(...names) {
    return names.map(name => [name, typeof name === 'string' && name !== 'Actions']);
  }
  function operationState(L) {
    return L.operations || { changes: [], incidents: [], flows: [], reportImports: [], smtpResponses: {} };
  }
  function grid(content, kind = '') {
    return '<div class="em-work-grid' + (kind ? ' em-work-' + kind : '') + '">' + content + '</div>';
  }
  function steps(items) {
    return '<ol class="em-procedure">' + items.map(([state, heading, detail]) =>
      '<li class="em-procedure-' + h(state) + '"><span class="em-procedure-marker">' +
      icon(state === 'done' ? 'check' : 'clock') + '</span><div><strong>' + h(heading) +
      '</strong><p>' + h(detail) + '</p></div></li>').join('') + '</ol>';
  }
  function tabs(label, arg, values) {
    return '<nav class="em-tabs" aria-label="' + h(label) + '">' + values.map(([id, title]) =>
      '<button class="em-tab" type="button" data-em-act="go" data-em-arg="' + h(id) + '"' +
      (id === arg ? ' aria-current="page"' : '') + '>' + h(title) + '</button>').join('') + '</nav>';
  }
  function detailsList(items, label) {
    return '<ul class="em-detail-list" aria-label="' + h(label) + '">' + items.map(item =>
      '<li><strong>' + h(item[0]) + '</strong><span>' + h(item[1]) + '</span></li>').join('') + '</ul>';
  }
  function inlineTag(text, kind) {
    return '<span class="em-inline-tag em-tag-' + h(kind) + '">' + h(text) + '</span>';
  }
  function optionRows(rows, emptyLabel) {
    return (emptyLabel ? [['', emptyLabel]] : []).concat(rows.map(row => [row.id, row.id + ' · ' + row.subject]));
  }
  function dayValue(raw) {
    const day = Date.parse(raw + 'T00:00:00Z');
    E.requireCondition(Number.isFinite(day), 'Jour UTC attendu.');
    return day;
  }
  function appendDownload(V, data, mime, filename) {
    const node = V.root.ownerDocument.createElement('a');
    node.href = 'data:' + mime + ';charset=utf-8,' + encodeURIComponent(data);
    node.download = filename;
    V.root.append(node);
    node.click();
    node.remove();
  }
  function breadcrumb(V, section, label) {
    return '<div class="em-breadcrumb">' + button('Retour à la liste', 'go', V.route.split('/')[0], 'link') +
      '<span>' + h(section) + '</span><strong>' + h(label) + '</strong></div>';
  }
  function fold(title, body, open = false) {
    return '<details class="em-fold"' + (open ? ' open' : '') + '><summary>' + h(title) +
      '</summary><div class="em-fold-body">' + body + '</div></details>';
  }

  function comparisonPage(V) {
    const query = V.local.comparison || { name: E.domain, type: 'MX' };
    const result = V.local.comparisonResult;
    const search = pane('Comparer le même nom aux deux points de vue', form('compare-dns', grid(
      field('Nom DNS', 'name', query.name, { required: true }) +
      field('Type de ressource', 'type', query.type, { choices: [...E.types, 'ANY'] }), 'two'),
      'Comparer autorité et cache', button('Vider le cache local', 'flush', '', 'secondary')),
    link('Plans de publication', 'changements'), 'Une ancienne réponse peut rester valide jusqu’à la fin de son TTL.');
    if (!result) return search + note('Prochain contrôle', 'Compare les deux réponses pour obtenir le TTL résiduel, les valeurs et les éventuels alias.');
    const answerPane = (title, response) => pane(title, pairs([
      ['Code DNS', pill(response.code), true],
      ['Cache', response.cached ? 'Réponse en mémoire' : 'Réponse calculée'],
      ['TTL au moment de la mesure', response.ttl + ' s'],
      ['DNSSEC dans le laboratoire', pill(response.validation), true],
      ['Alias rencontrés', response.aliases.join('\n') || '—']
    ]) + (response.values.length ? pre(response.values.join('\n'), 'Valeurs DNS') : empty('Aucune valeur de ce type.')));
    const route = result.routes.length ? pane('Vérifier chaque cible de courrier', table(V, 'cibles de comparaison',
      columns('Préférence', 'Relais', 'Adresses', 'Alias', 'Dans le simulateur'),
      result.routes.map(entry => ({
        keys: [entry.pref, entry.host, entry.addresses.length, entry.alias, entry.known],
        cells: [h(entry.pref), code(entry.host), h(entry.addresses.join(', ') || 'Aucune'),
          h(entry.alias ? 'CNAME' : 'Nom canonique'), h(entry.known ? 'Présent' : 'Sans serveur SMTP simulé')]
      })), 'Aucun relais.'), link('Tester le transport', 'transport'),
      'Ce développement regarde les cibles publiées à l’autorité. Valide également le chemin réellement choisi par le résolveur.') : '';
    return search + note(result.consistent ? 'Réponses concordantes' : 'Écart autorité / résolveur',
      result.name + ' · ' + result.type + ' · Mesure ' + at(result.at), result.consistent ? 'ok' : 'warn') +
      grid(answerPane('Autorité de zone', result.authority) + answerPane('Résolveur récursif', result.recursive), 'two') + route +
      fold('Interpréter une réponse vide', detailsList([
        ['NXDOMAIN', 'Le nom demandé n’existe pas dans la vue interrogée. Le cache négatif peut survivre à la création du nom.'],
        ['NOERROR sans valeur', 'Le nom existe, mais aucun enregistrement du type demandé ne correspond.'],
        ['SERVFAIL', 'La résolution n’a pas abouti. Vérifie la chaîne d’alias et les dépendances DNS avant de publier une correction.']
      ], 'Codes DNS'));
  }

  function changePage(V, id) {
    const L = V.L;
    const plans = operationState(L).changes;
    const selected = plans.find(plan => plan.id === id);
    if (selected) return changeDetail(V, selected);
    const visible = plans.filter(item => matching(V, 'plans', [item.id, item.zone, item.ticket, item.title, item.state]));
    return cards([
      ['Brouillons', plans.filter(plan => plan.state === 'draft').length, 'Préparés dans la console ou le terminal'],
      ['Publications', plans.filter(plan => plan.state === 'committed').length, 'Actives à l’autorité après validation'],
      ['Retours arrière', plans.filter(plan => plan.state === 'reverted').length, 'Historique des actions documentées']
    ]) +
      pane('Plans de changement DNS', '<div class="em-filterbar">' + filterText(V, 'plans', 'Filtrer par zone, ticket ou état') + '</div>' +
        table(V, 'plans DNS', columns('Plan', 'Intitulé', 'Zone', 'Ticket', 'État', 'Opérations', 'Actions'),
          visible.map(plan => ({
            keys: [plan.id, plan.title, plan.zone, plan.ticket, plan.state, plan.entries.length],
            cells: [code(plan.id), h(plan.title), code(plan.zone), h(plan.ticket), changePill(plan.state),
              h(plan.entries.length), button('Ouvrir', 'go', 'changements/' + plan.id, 'small')]
          })), 'Aucun plan dans cette vue.'), button('Préparer un plan', 'change-new', '', 'primary', 'plus'),
      'Regroupe les opérations d’une zone. La publication échoue en entier si une opération est devenue invalide.') +
      pane('Cycle de validation', steps([
        ['done', 'Préparer', 'Sélectionne la zone et le ticket, puis ajoute ou retire les changements de RRset.'],
        ['next', 'Contrôler', 'Valide la vue projetée. Examine les erreurs bloquantes et les écarts préexistants.'],
        ['next', 'Publier', 'Renseigne le responsable, vérifie l’autorité puis attends la propagation.'],
        ['next', 'Revenir en arrière si nécessaire', 'Le retour vérifie que les lignes du plan n’ont pas été modifiées depuis la publication.']
      ]), link('Comparer les réponses DNS', 'comparaison'));
  }
  function changePill(state) {
    const states = { draft: ['Brouillon', 'review'], committed: ['Publié', 'pass'], reverted: ['Retiré', 'info'] };
    const [label, tone] = states[state] || [state, 'info'];
    return inlineTag(label, tone);
  }
  function changeDetail(V, plan) {
    const draft = plan.state === 'draft';
    const action = draft ? button('Ajouter une opération', 'change-stage', plan.id, 'primary', 'plus') +
      button('Contrôler la vue projetée', 'change-check', plan.id, 'secondary') :
      plan.state === 'committed' ? button('Préparer le retour arrière', 'change-revert', plan.id, 'secondary') : '';
    const records = table(V, 'opérations du plan', columns('Opération', 'Nom', 'Type', 'Valeur avant', 'Valeur prévue', 'TTL', 'Actions'),
      plan.entries.map((entry, index) => {
        const name = entry.name || entry.before.name;
        const type = entry.type || entry.before.type;
        const before = entry.before?.value || '—';
        const after = entry.op === 'delete' ? '—' : entry.value;
        const label = entry.op === 'delete' ? 'Retrait' : entry.before ? 'Modification' : 'Ajout';
        return {
          keys: [label, name, type, before, after, entry.ttl || 0],
          cells: [h(label), code(name), code(type), code(before), code(after), h(entry.ttl ?? '—'),
            draft ? button('Retirer du plan', 'change-unstage', plan.id + '/' + index, 'small') : '—']
        };
      }), 'Aucune opération ajoutée.');
    const checked = V.local.changeChecked?.id === plan.id ? V.local.changeChecked.result : null;
    const findings = checked?.findings || plan.checks;
    const validations = findings.length ? table(V, 'constats de validation', columns('Niveau', 'Nom', 'Diagnostic'),
      findings.map(item => ({
        keys: [item.level, item.name, item.detail],
        cells: [inlineTag(item.level === 'error' ? 'Bloquant' : 'À vérifier', item.level === 'error' ? 'fail' : 'review'),
          code(item.name), h(item.detail)]
      })), 'Aucun constat.') : empty(checked?.valid ? 'Aucun écart détecté dans le périmètre du plan.' : 'Lance le contrôle de la vue projetée.');
    const hypothetical = checked ? fold('Parcourir la zone projetée', table(V, 'zone projetée',
      columns('Nom', 'Type', 'Valeur', 'TTL'), checked.records.map(record => ({
        keys: [record.name, record.type, record.value, record.ttl],
        cells: [code(record.name), code(record.type), code(record.value), h(record.ttl)]
      })), 'La zone projetée est vide.')) : '';
    return breadcrumb(V, plan.id, plan.title) +
      pane(plan.title, pairs([
        ['État', changePill(plan.state), true], ['Zone', plan.zone], ['Référence', plan.ticket],
        ['Créé', at(plan.created)], ['Responsable de publication', plan.approvedBy || 'À renseigner'],
        ['Heure de publication', plan.committed ? at(plan.committed) : '—']
      ]), action) +
      pane('Différence candidate', records, '', 'Les modifications candidates laissent les réponses DNS actives en place.') +
      pane('Constats avant publication', validations + hypothetical,
        draft && checked?.valid ? button('Publier le plan', 'change-commit', plan.id, 'primary') : '',
        'Le contrôle est recalculé au moment de publier, y compris si une commande a édité la zone entre-temps.');
  }
  function stageDialog(V, id) {
    const plan = operationState(V.L).changes.find(change => change.id === id);
    E.requireCondition(plan, 'Plan de changement introuvable.');
    const records = V.L.records.filter(record => record.zone === plan.zone);
    const available = records.filter(record => !plan.entries.some(entry => entry.id === record.id));
    const create = form('change-put', hidden('plan', id) + grid(
      field('Nom propriétaire', 'name', plan.zone, { required: true }) +
      field('Type', 'type', 'TXT', { choices: E.types }) +
      field('Valeur', 'value', '', { multiline: true, required: true, rows: 3 }) +
      field('TTL en secondes', 'ttl', 300, { type: 'number', min: 0, required: true }), 'two'),
    'Ajouter la publication');
    const edit = form('change-load-row', hidden('plan', id) +
      field('Ligne existante', 'id', available[0]?.id || '', { choices: available.map(row =>
        [row.id, row.name + ' · ' + row.type + ' · ' + row.value.slice(0, 60)]), required: true }),
    'Ouvrir l’opération');
    return openDialog(V, 'Opérations pour ' + plan.id,
      fold('Ajouter un enregistrement', create, true) + (available.length ?
        fold('Modifier ou retirer un enregistrement existant', edit) : empty('Aucune ligne existante disponible.')));
  }
  function existingStageDialog(V, id, rowId) {
    const row = V.L.records.find(record => record.id === rowId);
    E.requireCondition(row, 'Ligne existante introuvable.');
    return openDialog(V, 'Modifier ou retirer ' + row.id, pairs([
      ['Nom publié', row.name], ['Type publié', row.type], ['TTL publié', row.ttl + ' s']
    ]) + form('change-put', hidden('plan', id) + hidden('id', row.id) +
      grid(field('Nom candidat', 'name', row.name, { required: true }) +
        field('Type', 'type', row.type, { choices: E.types }) +
        field('Valeur candidate', 'value', row.value, { multiline: true, required: true }) +
        field('TTL en secondes', 'ttl', row.ttl, { type: 'number', min: 0, required: true }), 'two'), 'Ajouter la modification') +
      fold('Programmer le retrait', form('change-delete', hidden('plan', id) + hidden('id', row.id),
        'Ajouter le retrait')));
  }

  function queuePage(V, id) {
    const L = V.L;
    const queue = E.deliveryQueue(L);
    const entry = queue.find(item => item.id === id);
    const active = queue.filter(item => ['queued', 'deferred'].includes(item.status));
    const next = active.filter(item => item.next && item.next <= L.time).length;
    if (entry) return queueDetail(V, entry);
    const rows = queue.filter(item => matching(V, 'outbound', [item.id, item.to, item.from, item.subject, item.status]));
    return cards([
      ['Flux sortants visibles', queue.length, 'Témoins de routage de l’atelier'],
      ['File ou différé', active.length, 'Tentatives déclenchées par l’opérateur'],
      ['Reprises échues', next, 'Selon l’horloge de l’atelier']
    ]) +
      pane('File de transport sortant', '<div class="em-filterbar">' + filterText(V, 'outbound', 'Filtrer message, auteur ou destinataire') +
        '</div>' + table(V, 'file de transport', columns('ID', 'Auteur', 'Destinataire', 'Objet', 'État', 'Reprise UTC', 'Actions'),
          rows.map(row => ({
            keys: [row.id, row.from, row.to, row.subject, row.status, row.next],
            cells: [code(row.id), h(row.from), h(row.to), h(row.subject), pill(row.status),
              h(row.next ? at(row.next) : '—'), button('Voir la route', 'go', 'sortants/' + row.id, 'small')]
          })), 'Aucun message sortant ne correspond.'), button('Simuler une réponse SMTP', 'smtp-schedule', '', 'secondary') +
        button('Avancer l’horloge', 'clock', '', 'secondary'),
      'La file conserve les réponses par MX. Un 4xx reporte la tentative, un 5xx terminal clôt cette remise.') +
      fold('Lire les différences avec la file de la passerelle', detailsList([
        ['Processus de passerelle', 'Dans Messages, le traitement utilise la décision de filtrage calculée pour le contenu et l’identité.'],
        ['Transport sortant', 'Ici, l’opérateur vérifie les cibles DNS, l’acceptation distante et la négociation selon MTA-STS ou DANE.'],
        ['Portée', 'Les destinations et réponses appartiennent au laboratoire. Aucune connexion externe n’est effectuée.']
      ], 'Vues de traitement'));
  }
  function queueDetail(V, entry) {
    const L = V.L;
    const route = V.local.queueRoute?.id === entry.id ? V.local.queueRoute.result : E.routeDelivery(E.clone(L), entry.id);
    const valid = ['queued', 'deferred'].includes(entry.status) && entry.next <= L.time;
    const rows = route.routes.map(candidate => ({
      keys: [candidate.pref, candidate.host, candidate.addresses.length, candidate.decision.mode, candidate.response],
      cells: [h(candidate.pref), code(candidate.host), h(candidate.addresses.join(', ') || '—'),
        h(candidate.decision.dane ? 'DANE' : candidate.decision.mode), h(candidate.reason || 'Éligible'),
        candidate.response ? code(candidate.response) : h('—')]
    }));
    const trail = entry.attempts.flatMap((attempt, index) => (attempt.routes.length ? attempt.routes :
      [{ host: attempt.mx, code: attempt.code, reason: 'Résolution ou destination' }]).map(row => ({
        keys: [index, attempt.at, row.host, row.code, row.reason],
        cells: [h(index + 1), h(at(attempt.at)), code(row.host || '—'), code(row.code || attempt.code),
          h(row.reason || 'Réponse du relais')]
      })));
    return breadcrumb(V, entry.id, entry.subject) +
      pane('Remise vers ' + route.destination, pairs([
        ['Message', entry.id], ['Auteur', entry.from], ['Destinataire', entry.to],
        ['État', pill(entry.status), true], ['Tentatives', entry.attempts.length],
        ['Reprise après', entry.next ? at(entry.next) : '—']
      ]), (valid ? button('Tenter la remise SMTP', 'queue-attempt', entry.id, 'primary') : '') +
        button('Recalculer la route', 'queue-route', entry.id, 'secondary')) +
      pane('Ordre des relais destinataires', table(V, 'route SMTP sortante',
        columns('Préférence', 'Relais', 'Adresses', 'Politique', 'Motif', 'Réponse prévue'), rows, 'Aucune cible joignable.'),
      link('Voir le transport TLS', 'transport'), 'Résolution ' + route.code + ' · La route affichée tient compte des politiques du destinataire.') +
      pane('Historique des tentatives', table(V, 'tentatives SMTP', columns('Essai', 'Horodatage', 'Relais', 'Code', 'Motif'),
        trail, 'Aucune tentative consignée.'));
  }
  function serverDialog(V) {
    const hosts = Object.keys(V.L.hosts).sort();
    return openDialog(V, 'Réponse SMTP de laboratoire', form('smtp-schedule',
      field('Relais', 'host', hosts[0], { choices: hosts }) +
      field('Réponse annoncée', 'code', '', { choices: [
        ['', 'Réponse normale du modèle'], ['250', '250 · Accepté'], ['421', '421 · Relais indisponible'],
        ['450', '450 · Boîte temporairement indisponible'], ['451', '451 · Erreur locale temporaire'],
        ['550', '550 · Refus définitif'], ['554', '554 · Transaction refusée']
      ] }), 'Appliquer', button('Annuler', 'close')) +
      note('Utilisation', 'Fais varier la réponse pour vérifier le journal et l’intervalle de reprise. Les messages livrés gardent leur historique.'));
  }

  const providerLabels = { gmail: 'Gmail personnel', yahoo: 'Yahoo Mail', outlook: 'Outlook.com grand public' };
  const flowKinds = [['transaction', 'Transaction'], ['marketing', 'Marketing / abonnement']];
  function providerPage(V, provider) {
    const L = V.L;
    const current = E.own(providerLabels, provider) ? provider : 'gmail';
    const flows = operationState(L).flows.filter(flow => flow.provider === current);
    const audits = flows.map(flow => ({ flow, audit: E.providerAudit(L, flow) }));
    const inventoryRows = E.inventory(L);
    const tabsMarkup = tabs('Fournisseurs', 'destinataires/' + current,
      Object.entries(providerLabels).map(([id, title]) => ['destinataires/' + id, title]));
    const outcomes = audits.map(({ flow, audit }) => providerDetail(V, flow, audit)).join('');
    const totals = cards([
      ['Flux répertoriés', flows.length, providerLabels[current]],
      ['Volume journalier déclaré', flows.reduce((sum, item) => sum + item.volume, 0), 'Comptage à rapprocher du fournisseur'],
      ['Flux avec écarts', audits.filter(item => item.audit.verdict === 'fail').length, 'Sur les témoins et déclarations saisis']
    ]);
    const list = table(V, 'sources d’émission', columns('Auteur', 'Témoins', 'Domaines d’enveloppe', 'Sélecteurs', 'IP sources'),
      inventoryRows.map(item => ({
        keys: [item.name, item.fixtures.length, item.envelopes.join(' '), item.selectors.join(' '), item.ips.join(' ')],
        cells: [code(item.name), h(item.fixtures.join(', ')), h(item.envelopes.join(', ')), h(item.selectors.join(', ')),
          h(item.ips.join(', '))]
      })), 'Aucun flux témoin disponible.');
    return tabsMarkup + totals +
      pane('Flux évalués chez ' + providerLabels[current],
        outcomes || empty('Ajoute un témoin sortant, un volume et les preuves de délivrabilité.'), button('Déclarer un flux', 'provider-flow', current, 'primary', 'plus'),
        'Les résultats combinent les contrôles du modèle et les preuves que tu déclares. La politique de réception réelle reste propre au fournisseur.') +
      pane('Inventaire des sources sortantes', list, link('Voir la file sortante', 'sortants'),
        'Les domaines d’enveloppe et les sélecteurs peuvent changer indépendamment de l’adresse auteur.') +
      providerReferences(current);
  }
  function providerReferences(provider) {
    const sources = {
      gmail: ['https://support.google.com/mail/answer/81126?hl=fr', 'Google · Consignes pour les expéditeurs', [
        ['Population', 'Boîtes Gmail personnelles. Le seuil de gros volume se compte pour le domaine principal, sous-domaines compris.'],
        ['Directives', 'Authentification, DNS, TLS et plaintes. Pour le gros volume, SPF et DKIM, DMARC au moins en observation et alignement.'],
        ['Désabonnement', 'Un clic et lien visible pour le marketing et les listes concernés.']
      ]],
      yahoo: ['https://senders.yahooinc.com/best-practices/', 'Yahoo · Sender Hub', [
        ['Population', 'Utilise les critères Yahoo pour caractériser ce flux comme envoi en nombre.'],
        ['Directives', 'Envoi en nombre avec SPF et DKIM, politique DMARC p=none ou mieux et alignement.'],
        ['Désabonnement et plaintes', 'Suis les délais de traitement et contrôle les plaintes dans les canaux Yahoo.']
      ]],
      outlook: ['https://techcommunity.microsoft.com/blog/microsoftthreatprotectionblog/strengthening-email-ecosystem-outlook%E2%80%99s-new-requirements-for-high%E2%80%90volume-senders/4399730',
        'Microsoft · Exigences pour les gros volumes', [
          ['Population', 'Domaines au-delà de 5 000 messages par jour vers les services grand public concernés.'],
          ['Diagnostic', 'Un rejet 550 5.7.515 demande un contrôle SPF, DKIM et DMARC sur un message effectivement émis.'],
          ['Périmètre', 'Les politiques d’un tenant d’entreprise peuvent appliquer des contrôles supplémentaires.']
        ]]
    };
    const [url, label, items] = sources[provider];
    return fold('Directives du fournisseur', detailsList(items, 'Règles de classification') +
      '<p><a href="' + h(url) + '" target="_blank" rel="noopener noreferrer">' + h(label) + '</a></p>');
  }
  function providerDetail(V, flow, audit) {
    const headline = flow.fixture + ' · ' + flow.responsible + ' · ' + (audit.bulk ? 'Gros volume' : 'Volume courant');
    const facts = pairs([
      ['Catégorie', flowKinds.find(item => item[0] === flow.kind)?.[1]], ['Volume de référence', audit.volume],
      ['Taux de plainte déclaré', flow.spam == null ? 'Inconnu' : flow.spam + ' %'],
      ['DMARC brut du témoin', pill(audit.info.dmarc.status), true], ['Déclaration enregistrée', at(flow.at)]
    ]);
    const outcomes = table(V, 'contrôles ' + flow.fixture, columns('Contrôle', 'Résultat', 'Preuve ou écart'),
      audit.tests.map(test => ({
        keys: [test.label, test.state, test.detail],
        cells: [h(test.label), inlineTag(test.state === 'pass' ? 'Confirmé' : test.state === 'fail' ? 'Écart' : 'À compléter',
          test.state), h(test.detail)]
      })), 'Aucun contrôle.');
    return fold(headline, facts + outcomes + '<div class="em-actions">' +
      button('Mettre à jour la déclaration', 'provider-edit', flow.id, 'secondary') + link('Voir le témoin', 'analyse/' + flow.fixture) +
      '</div>', true);
  }
  function providerEditor(V, provider, flow) {
    E.requireCondition(E.own(providerLabels, provider), 'Fournisseur inconnu.');
    const fixtures = V.L.messages.filter(row => row.direction === 'out');
    return openDialog(V, 'Déclaration · ' + providerLabels[provider], form('provider-flow',
      hidden('provider', provider) + grid(
        field('Témoin sortant', 'fixture', flow?.fixture || fixtures[0]?.id, { choices: optionRows(fixtures), required: true }) +
        field('Propriétaire du flux', 'responsible', flow?.responsible || '', { required: true, maxlength: 70 }) +
        field('Catégorie', 'kind', flow?.kind || 'transaction', { choices: flowKinds }) +
        field('Volume quotidien chez ce fournisseur', 'volume', flow?.volume || 0, { type: 'number', min: 0, required: true }) +
        field('Plaintes en %', 'spam', flow?.spam ?? '', { type: 'text', tip: 'Exemple 0.12. Laisse vide si la mesure n’existe pas.' }), 'two') +
      '<fieldset class="em-check-fieldset"><legend>Preuves connues</legend>' +
      checkbox('Transport TLS vérifié', 'transmissionTLS', flow?.transmissionTLS,
        'Coche après lecture d’une trace de livraison pour cette population.') +
      checkbox('Désabonnement en un clic vérifié', 'oneClick', flow?.oneClick,
        'Contrôle les champs signés et le POST de confirmation.') +
      checkbox('Lien de désabonnement visible', 'visibleOptout', flow?.visibleOptout) +
      (provider === 'yahoo' ? checkbox('Classé comme expéditeur en nombre chez Yahoo', 'bulkYahoo', flow?.bulkYahoo) : '') +
      '</fieldset>', 'Enregistrer et contrôler', button('Annuler', 'close')));
  }

  function bimiPage(V) {
    const L = V.L;
    const input = V.local.bimiInput || { author: E.domain, selector: 'default', fixture: 'M101' };
    const result = V.local.bimi;
    const content = pane('Tester les prérequis', form('bimi-check', grid(
      field('Domaine auteur', 'author', input.author, { required: true }) +
      field('Sélecteur', 'selector', input.selector, { required: true }) +
      field('Témoin', 'fixture', input.fixture, { choices: optionRows(L.messages, 'Sans message de référence') }), 'three'),
      'Contrôler la publication'), button('Éditer un TXT BIMI', 'bimi-publish', input.author, 'secondary'),
    'Le contrôle hors ligne lit le DNS, le mode DMARC et le témoin choisi. Les documents HTTPS restent à vérifier auprès de leurs propriétaires.');
    const resultPane = result ? pane('Résultat · ' + result.name, pairs([
      ['Politiques appliquées', result.parentPolicy + ' / ' + result.policy],
      ['Nombre de TXT BIMI', result.count],
      ['Alignement du message', result.aligned === null ? 'Non évalué' : result.aligned ? 'Confirmé' : 'Écart'],
      ['Logo annoncé', result.logo || '—'], ['Attestation annoncée', result.cert || '—'],
      ['pct historique publié', result.legacyPct]
    ]) + table(V, 'prérequis BIMI', columns('Contrôle', 'Constat'),
      result.findings.map(([ok, detail]) => ({
        keys: [ok, detail], cells: [inlineTag(ok ? 'Observé' : 'À traiter', ok ? 'pass' : 'review'), h(detail)]
      })), 'Aucun constat.'), link('Voir les zones DNS', 'zones')) : '';
    return content + resultPane + fold('Contrôler le logo et l’attestation', steps([
      ['next', 'Authentifier le flux', 'Vérifie l’alignement sur un exemplaire reçu et les politiques appliquées au domaine organisationnel et aux sous-domaines.'],
      ['next', 'Vérifier le document SVG', 'Confirme le respect du profil SVG Tiny PS, les droits sur le logo et le comportement de la réponse HTTPS.'],
      ['next', 'Qualifier le certificat', 'Contrôle VMC ou CMC selon les règles de la boîte destinataire, les dates, le domaine et la chaîne.'],
      ['next', 'Observer chez le fournisseur', 'Compare un exemplaire reçu dans plusieurs clients et note la date de mesure.']
    ]) + '<p><a href="https://bimigroup.org/implementation-guide/" target="_blank" rel="noopener noreferrer">BIMI Group · Guide de mise en œuvre</a></p>');
  }
  function bimiEditor(V, author) {
    const selected = V.local.bimiInput?.selector || 'default';
    const model = E.clone(V.L);
    const existing = E.txt(model, selected + '._bimi.' + author, /^v=BIMI1\s*(?:;|$)/, true).records[0];
    const tags = existing ? E.parseTags(existing) : {};
    return openDialog(V, 'Publier la référence BIMI', form('bimi-publish',
      field('Domaine auteur', 'author', author, { required: true }) +
      field('Sélecteur', 'selector', selected, { required: true }) +
      field('URL HTTPS du logo', 'logo', tags?.l || '', { type: 'url', required: true }) +
      field('URL HTTPS de l’attestation', 'cert', tags?.a || '', { type: 'url' }),
      'Publier le TXT', button('Annuler', 'close')));
  }

  function rawPage(V) {
    const source = V.local.rawSource || { id: '', raw: '' };
    const results = V.local.rawResults;
    const load = form('raw-load', grid(field('Échantillon du laboratoire', 'id', source.id || 'M201',
      { choices: optionRows(V.L.messages), required: true }) +
      '<div class="em-field"><span>Source des données</span><p>Le texte est généré à partir de la passerelle actuelle et des identités du message.</p></div>', 'two'),
    'Charger un extrait');
    const parse = form('raw-parse', hidden('id', source.id) +
      field('Texte des en-têtes', 'raw', source.raw, {
        multiline: true, rows: 10, required: true, maxlength: 65536,
        tip: 'Saisie locale. Le premier saut de ligne vide termine les en-têtes.' }),
    'Découper les champs', source.raw ? button('Effacer la saisie', 'raw-clear', '', 'secondary') : '');
    if (!results) return pane('Charger un extrait connu', load) +
      pane('Lire un original', parse, '', 'Les valeurs sont traitées comme du texte inerte. Aucun lien du message n’est ouvert.');
    const identity = pairs([
      ['Auteur', results.author || 'Adresse non extraite'], ['Retour d’enveloppe', results.envelope || 'Absent'],
      ['Reply-To', results.reply || 'Absent'], ['Message-ID', results.messageId || 'Absent'],
      ['Lignes lues', results.consumed], ['Champs reconnus', results.rows.length]
    ]);
    const signatureRows = results.signed.map(item => ({
      keys: [item.line, item.domain, item.selector, item.algorithm, item.signed.length],
      cells: [h(item.line), code(item.domain || '—'), code(item.selector || '—'), h(item.algorithm || '—'),
        h(item.signed.join(', ') || '—'), inlineTag(item.valid ? 'Identité extraite' : 'Champs incomplets', item.valid ? 'info' : 'review')]
    }));
    const authRows = results.auth.flatMap(row => (row.results.length ? row.results : [{
      method: '—', result: '—', attrs: {}
    }]).map(item => ({
      keys: [row.line, row.host, item.method, item.result],
      cells: [h(row.line), code(row.host || '—'), code(item.method), pill(item.result),
        code(Object.entries(item.attrs).map(([key, value]) => key + '=' + value).join(' ')),
        inlineTag(row.recognized ? 'Nom local attendu' : 'Nom non référencé', row.recognized ? 'info' : 'review')]
    })));
    const hopRows = results.received.map(hop => ({
      keys: [hop.line, hop.from, hop.by, hop.id, hop.time || 0],
      cells: [h(hop.line), code(hop.from || '—'), code(hop.by || '—'), code(hop.id || '—'),
        h(hop.time == null ? 'Date non lue' : at(hop.time)),
        inlineTag(hop.localName ? 'Nom local attendu' : 'Saut à corroborer', hop.localName ? 'info' : 'review')]
    }));
    const diagnostics = results.errors.length ? detailsList(results.errors.map((error, index) =>
      ['Constat ' + (index + 1), error]), 'Constats de structure') : note('Structure lue', 'Aucun écart détecté par le découpage du laboratoire.', 'ok');
    return pane('Relancer une lecture', fold('Ouvrir l’éditeur des en-têtes', parse) +
      fold('Charger un autre échantillon', load), button('Effacer la saisie', 'raw-clear', '', 'secondary')) +
      grid(pane('Identités et identifiants', identity) + pane('Structure de l’original', diagnostics), 'two') +
      pane('Sauts Received', table(V, 'sauts Received', columns('Ligne', 'From', 'By', 'ID de file', 'Heure UTC', 'Portée'),
        hopRows, 'Aucun champ Received.'), '', 'Les sauts sont affichés dans l’ordre du fichier, le plus récent en haut.') +
      pane('Résultats d’authentification déclarés', table(V, 'champs Authentication-Results',
        columns('Ligne', 'Authserv-ID', 'Méthode', 'Verdict déclaré', 'Identifiants déclarés', 'Nom'), authRows, 'Aucun résultat déclaré.'),
      source.id ? link('Comparer avec le verdict de la passerelle', 'analyse/' + source.id) : '',
      'Un nom local dans un texte collé indique seulement un rapprochement possible. Corrobore le résultat avec le journal du relais.') +
      pane('Signatures DKIM présentes', table(V, 'signatures déclarées', columns('Ligne', 'Domaine', 'Sélecteur', 'Algorithme', 'Couverture', 'État du champ'),
        signatureRows, 'Aucune signature.'), '', 'Le découpage extrait les paramètres. Utilise En-têtes pour connaître la validation dans le modèle.') +
      fold('Afficher tous les champs dépliés', table(V, 'champs bruts', columns('Ligne', 'Champ', 'Valeur'),
        results.rows.map(row => ({ keys: [row.line, row.name, row.value], cells: [h(row.line), code(row.name), code(row.value)] })),
        'Aucun champ lu.'));
  }

  function collectionPage(V, section) {
    const L = V.L;
    const selection = V.local.collection || { name: E.domain, day: dateInput(L.time), reporter: '' };
    const day = dayValue(selection.day);
    const currentRows = E.observed(L, selection.name, day);
    const reporters = Array.from(new Set(currentRows.map(row => row.reporter))).sort();
    const imports = operationState(L).reportImports;
    const report = E.transportReport(L, day);
    const picker = form('collect-filter', grid(
      field('Zone de rapport', 'name', selection.name, { choices: Object.keys(L.zones).sort() }) +
      field('Jour UTC', 'day', selection.day, { type: 'date', required: true }), 'two'), 'Afficher la fenêtre');
    const tabsMarkup = tabs('Formats de rapports', section === 'tls' ? 'collecte/tls' : 'collecte',
      [['collecte', 'DMARC agrégé'], ['collecte/tls', 'Sondes et JSON TLS']]);
    if (section === 'tls') return tabsMarkup + pane('Fenêtre de contrôle', picker) + tlsCollection(V, report);
    const summary = currentRows.reduce((acc, row) => {
      acc.volume += row.count;
      if (row.spf === 'pass' || row.dkim === 'pass') acc.aligned += row.count;
      if (row.override) acc.overrides += row.count;
      return acc;
    }, { volume: 0, aligned: 0, overrides: 0 });
    const dataRows = currentRows.map(row => ({
      keys: [row.reporter, row.from, row.ip, row.count, row.spf, row.dkim, row.disposition, row.importId],
      cells: [h(row.reporter), code(row.from), code(row.ip), h(row.count), pill(row.spf), pill(row.dkim), pill(row.disposition),
        h(row.importId ? 'XML ' + row.importId : row.simulated ? 'Trafic généré' : 'Passerelle')]
    }));
    const history = imports.filter(row => matching(V, 'imported', [row.id, row.name, row.reporter])).map(row => ({
      keys: [row.id, row.reporter, row.name, row.begin, row.rows, row.volume],
      cells: [code(row.id), h(row.reporter), code(row.name), h(at(row.begin * 1000)), h(row.rows), h(row.volume)]
    }));
    return tabsMarkup + pane('Fenêtre de contrôle', picker, button('Importer un XML', 'collect-import', '', 'primary', 'plus') +
      button('Générer le trafic de la fenêtre', 'collect-generate', '', 'secondary'), 'Le jour UTC est distinct de la date de réception du rapport.') +
      cards([
        ['Messages observés', summary.volume, selection.name],
        ['Avec voie alignée', percent(summary.aligned, summary.volume), 'SPF aligné ou DKIM aligné'],
        ['Avec dérogation', summary.overrides, 'Disposition locale signalée par le rapporteur']
      ]) +
      pane('Agrégats dans la fenêtre', table(V, 'collecte DMARC',
        columns('Rapporteur', 'From', 'IP source', 'Volume', 'SPF aligné', 'DKIM aligné', 'Disposition', 'Provenance'),
        dataRows, 'Aucun agrégat pour cette fenêtre.'), currentRows.length ?
        button('Préparer un XML', 'collect-export', '', 'secondary', 'download') : '', 'La politique et la disposition sont lues séparément.') +
      pane('Contrôler les rapporteurs', reportGraph(currentRows, reporters), '', 'Comparaison de couverture par source, en nombre de messages d’après les rapports présents.') +
      pane('Historique des imports XML', '<div class="em-filterbar">' + filterText(V, 'imported', 'Filtrer identifiant, domaine ou rapporteur') +
        '</div>' + table(V, 'imports DMARC', columns('Rapport', 'Rapporteur', 'Politique', 'Début UTC', 'Lignes', 'Messages'),
        history, 'Aucun import XML.'), '', 'Les rapports sont dédupliqués par rapporteur, identifiant et domaine de politique.');
  }
  function reportGraph(rows, reporters) {
    if (!reporters.length) return empty('Pas de volume à représenter.');
    const buckets = reporters.map(name => {
      const current = rows.filter(row => row.reporter === name);
      const volume = current.reduce((sum, row) => sum + row.count, 0);
      const aligned = current.filter(row => row.spf === 'pass' || row.dkim === 'pass').reduce((sum, row) => sum + row.count, 0);
      return { name, volume, aligned };
    });
    const max = Math.max(1, ...buckets.map(row => row.volume));
    return '<div class="em-report-chart"><ul aria-label="Volumes par rapporteur">' + buckets.map(row =>
      '<li><div class="em-report-label"><strong>' + h(row.name) + '</strong><span>' +
      h(row.aligned + ' alignés sur ' + row.volume) + '</span></div><div class="em-report-track" aria-hidden="true">' +
      '<div class="em-report-bar" style="--volume:' + row.volume / max * 100 + '%;--aligned:' +
      (row.volume ? row.aligned / row.volume * 100 : 0) + '%"><i></i></div></div></li>').join('') +
      '</ul><div class="em-chart-key"><span class="em-key-aligned">Voie alignée</span><span class="em-key-other">Aucune voie alignée</span></div></div>';
  }
  function tlsCollection(V, report) {
    const rows = report.policies.map(item => {
      const policy = item.policy;
      const pass = item.summary['total-successful-session-count'];
      const fail = item.summary['total-failure-session-count'];
      return {
        keys: [policy['policy-domain'], policy['policy-type'], pass, fail],
        cells: [code(policy['policy-domain']), h(policy['policy-type']), h(pass), h(fail),
          h(policy['mx-host'].join(', '))]
      };
    });
    const errors = report.policies.flatMap(item => item['failure-details'].map(row => ({
      keys: [item.policy['policy-domain'], row['receiving-mx-hostname'], row['result-type'], row['failed-session-count']],
      cells: [code(item.policy['policy-domain']), code(row['receiving-mx-hostname']), code(row['result-type']),
        h(row['failed-session-count'])]
    })));
    return pane('Sessions relevées par politique', table(V, 'politiques TLS',
      columns('Domaine', 'Type', 'Réussies', 'Échecs observés', 'Cibles testées'), rows, 'Aucune sonde pour cette fenêtre.'),
    button('Exporter le JSON', 'collect-tls-json', '', 'secondary', 'download') + link('Lancer une sonde', 'transport'),
    'Le JSON synthétise les sondes du laboratoire. En mode testing, un écart observé peut coexister avec l’autorisation du transport.') +
      pane('Écarts par relais', table(V, 'écarts TLS', columns('Politique', 'Relais', 'Motif', 'Volume'),
        errors, 'Aucun écart relevé dans la fenêtre.')) +
      fold('Afficher le JSON', pre(JSON.stringify(report, null, 2), 'Rapport JSON de sondes'));
  }
  function aggregateDialog(V) {
    const selection = V.local.collection || { name: E.domain, day: dateInput(V.L.time) };
    const day = dayValue(selection.day);
    const rows = E.observed(V.L, selection.name, day);
    const reporters = Array.from(new Set(rows.map(row => row.reporter))).sort();
    E.requireCondition(reporters.length, 'Aucun rapporteur à exporter pour cette fenêtre.');
    return openDialog(V, 'Préparer un XML DMARC', form('collect-export', hidden('name', selection.name) +
      hidden('day', selection.day) + field('Rapporteur', 'reporter', reporters[0], { choices: reporters }),
    'Afficher le XML', button('Annuler', 'close')) +
      note('Champ de politique', 'Le fichier de laboratoire utilise les observations de la fenêtre et la publication accessible au moment de l’export.'));
  }

  const caseOwners = [['soc', 'Équipe réponse'], ['service-desk', 'Service Desk'], ['daf', 'DAF'], ['identite', 'Équipe identité'], ['infra', 'Infrastructure']];
  const caseActions = [['observation', 'Observation'], ['communication', 'Communication'], ['identity', 'Réponse identité'],
    ['payment', 'Action financière'], ['filter', 'Filtrage'], ['recovery', 'Vérification de reprise']];
  const caseLabels = { open: 'Ouvert', contained: 'Contenu', monitoring: 'Sous surveillance', closed: 'Clôturé' };
  const labelsFor = (rows, key) => rows.find(([id]) => id === key)?.[1] || key;
  function incidentPage(V, id) {
    const cases = operationState(V.L).incidents;
    const current = cases.find(incident => incident.id === id);
    if (current) return incidentDetail(V, current);
    const rows = cases.filter(item => matching(V, 'cases', [item.id, item.title, item.campaign, item.owner, item.status]));
    const opening = pane('Dossiers', '<div class="em-filterbar">' + filterText(V, 'cases', 'Filtrer dossier, campagne ou équipe') +
      '</div>' + table(V, 'dossiers d’incident', columns('ID', 'Intitulé', 'Campagne', 'Responsable', 'Priorité', 'État', 'Actions'),
        rows.map(item => ({
          keys: [item.id, item.title, item.campaign, item.owner, item.priority, item.status],
          cells: [code(item.id), h(item.title), h(item.campaign || '—'), h(labelsFor(caseOwners, item.owner)), h(item.priority),
            inlineTag(caseLabels[item.status], item.status === 'closed' ? 'pass' : 'info'), button('Ouvrir', 'go', 'incidents/' + item.id, 'small')]
        })), 'Aucun dossier dans cette vue.'), button('Ouvrir un dossier', 'case-new', '', 'primary', 'plus'),
    'Préserve les preuves, associe les exemplaires et consigne les décisions de confinement.');
    return cards([
      ['Dossiers actifs', cases.filter(item => item.status !== 'closed').length, 'À traiter ou à surveiller'],
      ['Originaux conservés', cases.reduce((sum, item) => sum + item.evidence.length, 0), 'Copies du laboratoire'],
      ['Signalements reçus', V.L.tickets.length, 'Voir le détail de chaque motif']
    ]) + opening + searchPane(V, null) +
      pane('Portée de l’intervention', steps([
        ['next', 'Collecte', 'Identifie un premier message de référence et conserve son texte inerte avec sa disposition au moment de la mesure.'],
        ['next', 'Confinement', 'Associe les autres exemplaires vérifiés, contiens la file et ajoute les validations métier.'],
        ['next', 'Surveillance', 'Fais distribuer un message témoin distinct de la campagne et vérifie son alignement.'],
        ['next', 'Clôture', 'Consigne les vérifications de reprise et la résolution du dossier.']
      ]), link('Voir les signalements', 'signalements'));
  }
  function searchPane(V, incident) {
    const scope = incident?.id || '';
    const query = V.local.caseSearch?.scope === scope ? V.local.caseSearch : null;
    const input = query?.input || { campaign: incident?.campaign || '' };
    const candidates = query ? E.caseSearch(V.L, input) : [];
    const source = form('case-search', hidden('scope', scope) + grid(
      field('Campagne', 'campaign', input.campaign) +
      field('Domaine auteur', 'domain', input.domain) +
      field('Destinataire exact', 'recipient', input.recipient, { type: 'email' }) +
      field('État', 'status', input.status, { choices: [['', 'Tous les états'],
        ...['queued', 'deferred', 'delivered', 'quarantined', 'rejected', 'purged'].map(key => [key, statusLabel[key]])] }) +
      field('Sujet ou identifiant', 'text', input.text) +
      field('SHA-256 de pièce jointe', 'attachment', input.attachment, { maxlength: 64 }) +
      field('Début UTC', 'from', input.from, { placeholder: '2026-12-14T08:00:00Z' }) +
      field('Fin UTC', 'through', input.through, { placeholder: '2026-12-14T10:00:00Z' }), 'two'), 'Chercher les exemplaires');
    const results = query ? table(V, 'exemplaires correspondants', columns('Message', 'From', 'Destinataire', 'Campagne', 'État', 'Actions'),
      candidates.map(row => ({
        keys: [row.id, row.from, row.to, row.campaign, row.status],
        cells: [code(row.id), h(row.from), h(row.to), h(row.campaign || '—'), pill(row.status),
          '<div class="em-row-actions">' + button('Analyser', 'go', 'analyse/' + row.id, 'small') +
          (incident && incident.status !== 'closed' && !incident.members.includes(row.id) ?
            button('Associer', 'case-attach', incident.id + '/' + row.id, 'small') : '') + '</div>']
      })), 'Aucun exemplaire correspondant.') : '';
    return pane('Recherche de campagne', source + results, '',
      'Les critères se combinent. Valide les correspondances avant d’associer un message ou de le retirer.');
  }
  function incidentDetail(V, incident) {
    const L = V.L;
    const members = incident.members.map(id => E.getMessage(L, id));
    const status = incident.status;
    const mutable = status !== 'closed';
    const action = mutable ? button('Consigner une action', 'case-note', incident.id, 'primary', 'plus') +
      button('Changer de responsable', 'case-assign', incident.id, 'secondary') : '';
    const next = ({ open: 'contained', contained: 'monitoring', monitoring: 'closed' })[status];
    const evidence = incident.evidence.map((item, index) => ({
      keys: [item.message, item.time, item.disposition, item.fingerprint],
      cells: [code(item.message), h(at(item.time)), pill(item.disposition), code(item.fingerprint), h(item.note),
        button('Lire la copie', 'case-evidence', incident.id + '/' + index, 'small')]
    }));
    const history = E.caseTimeline(L, incident.id).map(item => ({
      keys: [item.seq, item.at, item.kind, item.id],
      cells: [h(item.seq), h(at(item.at)), code(item.kind), code(item.id || '—'),
        h([item.state, item.code, item.reason, item.message, item.owner].filter(Boolean).join(' · ') || '—')]
    }));
    return breadcrumb(V, incident.id, incident.title) +
      pane(incident.title, pairs([
        ['État', inlineTag(caseLabels[status], status === 'closed' ? 'pass' : 'info'), true],
        ['Responsable', labelsFor(caseOwners, incident.owner)], ['Priorité', incident.priority],
        ['Campagne', incident.campaign || 'Sans campagne attribuée'], ['Ouvert', at(incident.created)], ['Témoin de reprise', incident.witness || '—']
      ]), action + (next ? button('Passer à l’état « ' + caseLabels[next] + ' »', 'case-state', incident.id + '/' + next, 'secondary') : '')) +
      pane('Messages associés', table(V, 'messages associés', columns('Message', 'Sujet', 'Destinataire', 'État', 'Actions'),
        members.map(message => ({
          keys: [message.id, message.subject, message.to, message.status],
          cells: [code(message.id), h(message.subject), h(message.to), pill(message.status), '<div class="em-row-actions">' +
            button('Analyser', 'go', 'analyse/' + message.id, 'small') + (mutable ?
              button('Conserver la preuve', 'case-capture', incident.id + '/' + message.id, 'small') : '') + '</div>']
        })), 'Aucun message associé à ce dossier.'), mutable ? button('Associer un message', 'case-pick', incident.id, 'secondary') : '') +
      pane('Preuves conservées', table(V, 'preuves du dossier', columns('Message', 'Collecte UTC', 'Disposition', 'Repère local', 'Motif', 'Actions'),
        evidence, 'Aucune preuve conservée.'), '',
        'Le repère local permet la déduplication dans l’atelier. La copie garde une disposition figée et le contexte d’analyse disponible.') +
      pane('Actions documentées', table(V, 'actions de l’incident', columns('Heure', 'Catégorie', 'Équipe', 'Compte rendu'),
        incident.actions.map(row => ({
          keys: [row.time, row.type, row.owner, row.detail], cells: [h(at(row.time)), h(labelsFor(caseActions, row.type)),
            h(labelsFor(caseOwners, row.owner)), h(row.detail)]
        })), 'Aucun compte rendu saisi.'), '', incident.resolution || 'Consigne un fait ou une action avec le responsable et la preuve attendue.') +
      fold('Voir le journal corrélé', table(V, 'journal du dossier', columns('Séquence', 'Heure', 'Opération', 'Objet', 'Contexte'),
        history, 'Aucun événement corrélé.')) + searchPane(V, incident);
  }
  function evidenceDialog(V, id, index) {
    const incident = operationState(V.L).incidents.find(item => item.id === id);
    const item = incident?.evidence[Number(index)];
    E.requireCondition(item, 'Preuve introuvable.');
    return openDialog(V, 'Preuve ' + item.message, pairs([
      ['Collectée le', at(item.time)], ['Repère', item.fingerprint], ['État au moment de la collecte', item.disposition],
      ['Auteur', item.original.fields.From], ['Destinataire', item.original.to], ['IP source', item.original.ip],
      ['Motif', item.note]
    ]) + fold('En-têtes de laboratoire', pre(item.headers, 'Extrait d’en-têtes'), true) +
      fold('Contexte et éléments conservés', pre(JSON.stringify(item.original, null, 2), 'Copie du contexte')) +
      '<div class="em-actions">' + button('Télécharger la copie JSON', 'case-download', id + '/' + index, 'secondary', 'download') + '</div>');
  }

  function extendedAction(V, act, arg) {
    const L = V.L;
    const operation = operationState(L);
    const [id, child] = String(arg || '').split('/');
    switch (act) {
      case 'change-new':
        return openDialog(V, 'Préparer un plan DNS', form('change-new', field('Intitulé', 'title', '', { maxlength: 90, required: true }) +
          field('Référence de changement', 'ticket', '', { required: true, maxlength: 32 }) +
          field('Zone', 'zone', E.domain, { choices: Object.keys(L.zones).sort() }), 'Créer le brouillon', button('Annuler', 'close')));
      case 'change-stage': return stageDialog(V, id);
      case 'change-unstage':
        E.stageChange(L, id, { op: 'unstage', index: Number(child) });
        V.local.changeChecked = null;
        return commit(V, 'Opération retirée du brouillon.');
      case 'change-check': {
        const result = E.validateChange(L, id, true);
        V.local.changeChecked = { id, result };
        return commit(V, result.valid ? 'Le plan peut être publié.' : 'La publication reste bloquée par les constats.');
      }
      case 'change-commit':
        return openDialog(V, 'Publier ' + id, form('change-commit', hidden('id', id) +
          field('Responsable du changement', 'person', '', { maxlength: 50, required: true }),
          'Confirmer la publication', button('Annuler', 'close')));
      case 'change-revert':
        return openDialog(V, 'Revenir sur le plan ' + id, form('change-revert', hidden('id', id) +
          field('Motif', 'reason', '', { multiline: true, maxlength: 250, required: true }),
          'Confirmer le retour arrière', button('Annuler', 'close')));
      case 'queue-route': {
        const result = E.routeDelivery(L, id);
        V.local.queueRoute = { id, result };
        E.event(L, 'queue-route', { id, code: result.code, candidates: result.routes.length });
        return commit(V, 'Route recalculée.');
      }
      case 'queue-attempt': {
        const attempt = E.attemptDelivery(L, id);
        V.local.queueRoute = null;
        return commit(V, 'Tentative ' + id + ' · SMTP ' + attempt.code + (attempt.mx ? ' sur ' + attempt.mx : '') + '.');
      }
      case 'smtp-schedule': return serverDialog(V);
      case 'provider-flow': return providerEditor(V, arg);
      case 'provider-edit': {
        const flow = operation.flows.find(item => item.id === arg);
        E.requireCondition(flow, 'Flux introuvable.');
        return providerEditor(V, flow.provider, flow);
      }
      case 'bimi-publish': return bimiEditor(V, arg);
      case 'raw-clear':
        V.local.rawResults = null;
        V.local.rawSource = null;
        return commit(V, 'Saisie locale effacée.');
      case 'collect-import':
        return openDialog(V, 'Importer un agrégat XML', form('collect-import',
          field('Contenu XML', 'xml', '', { multiline: true, rows: 12, maxlength: 240000, required: true }),
          'Valider et collecter', button('Annuler', 'close')) +
          note('Données locales', 'Colle un rapport DMARC XML non compressé. Le parseur limite la taille et refuse les entités externes.'));
      case 'collect-export': return aggregateDialog(V);
      case 'collect-generate': {
        const day = dayValue(V.local.collection?.day || dateInput(L.time));
        const count = E.generateTraffic(L, day);
        return commit(V, count ? count + ' lignes générées pour la fenêtre.' : 'Aucun nouveau rapport dans cette fenêtre.');
      }
      case 'collect-tls-json': {
        const date = V.local.collection?.day || dateInput(L.time);
        appendDownload(V, JSON.stringify(E.transportReport(L, dayValue(date)), null, 2), 'application/json', 'tls-aurora-' + date + '.json');
        return;
      }
      case 'collect-download':
        E.requireCondition(V.local.xml, 'Aucun XML préparé.');
        return appendDownload(V, V.local.xml.data, 'application/xml', V.local.xml.filename);
      case 'case-new': {
        const campaigns = Array.from(new Set(L.messages.map(row => row.campaign).filter(Boolean))).sort();
        return openDialog(V, 'Ouvrir un dossier d’incident', form('case-new', grid(
          field('Intitulé', 'title', '', { required: true, maxlength: 100 }) +
          field('Campagne', 'campaign', '', { choices: [['', 'Indéterminée'], ...campaigns] }) +
          field('Message initial', 'anchor', '', { choices: optionRows(L.messages, 'Sans message initial') }) +
          field('Responsable', 'owner', 'soc', { choices: caseOwners }) +
          field('Priorité', 'priority', 2, { choices: [[1, '1 · Impact en cours'], [2, '2 · Analyse urgente'], [3, '3 · Vérification']] }), 'two'),
          'Créer le dossier', button('Annuler', 'close')));
      }
      case 'case-pick':
        return openDialog(V, 'Associer un message à ' + id, form('case-attach', hidden('id', id) +
          field('Message', 'message', 'M301', { choices: optionRows(L.messages) }), 'Associer', button('Annuler', 'close')));
      case 'case-attach':
        E.updateCase(L, id, 'attach', { message: child });
        return commit(V, child + ' associé au dossier.');
      case 'case-capture':
        return openDialog(V, 'Préserver ' + child, form('case-capture', hidden('id', id) + hidden('message', child) +
          field('Justification de collecte', 'note', '', { multiline: true, required: true, maxlength: 250 }),
          'Préserver la copie', button('Annuler', 'close')));
      case 'case-assign':
        return openDialog(V, 'Responsable du dossier ' + id, form('case-assign', hidden('id', id) +
          field('Équipe', 'owner', operation.incidents.find(item => item.id === id)?.owner, { choices: caseOwners }),
          'Mettre à jour', button('Annuler', 'close')));
      case 'case-note':
        return openDialog(V, 'Action dans ' + id, form('case-note', hidden('id', id) + grid(
          field('Catégorie', 'type', 'observation', { choices: caseActions }) +
          field('Équipe', 'owner', 'soc', { choices: caseOwners }), 'two') +
          field('Compte rendu', 'detail', '', { multiline: true, required: true, maxlength: 1000 }),
          'Consigner', button('Annuler', 'close')));
      case 'case-state':
        return openDialog(V, 'Transition vers « ' + caseLabels[child] + ' »',
          form('case-state', hidden('id', id) + hidden('status', child) +
            (child === 'monitoring' ? field('Témoin réellement distribué', 'witness', '', {
              choices: optionRows(L.messages.filter(row => row.status === 'delivered'), 'Choisir un témoin'), required: true }) : '') +
            field('Motif et preuve', 'note', '', { multiline: true, maxlength: 1000, required: true }),
          'Valider la transition', button('Annuler', 'close')));
      case 'case-evidence': return evidenceDialog(V, id, child);
      case 'case-download': {
        const evidence = operation.incidents.find(item => item.id === id)?.evidence[Number(child)];
        E.requireCondition(evidence, 'Copie introuvable.');
        appendDownload(V, JSON.stringify(evidence, null, 2), 'application/json', id + '-' + evidence.message + '.json');
        return;
      }
      default: return undefined;
    }
  }

  function extendedSubmit(V, action, values) {
    const L = V.L;
    switch (action) {
      case 'compare-dns': {
        const result = E.diagnoseDNS(L, values.name, values.type);
        V.local.comparison = { name: result.name, type: result.type };
        V.local.comparisonResult = { ...result, at: L.time };
        E.event(L, 'dns-compare', { name: result.name, type: result.type, consistent: result.consistent });
        return commit(V, 'Comparaison consignée dans le journal.');
      }
      case 'change-new': {
        const plan = E.createChange(L, values);
        return go(V, 'changements/' + plan.id);
      }
      case 'change-load-row': return existingStageDialog(V, values.plan, values.id);
      case 'change-put':
      case 'change-delete':
        E.stageChange(L, values.plan, { ...values, op: action === 'change-put' ? 'put' : 'delete' });
        V.local.changeChecked = null;
        return commit(V, 'Opération ajoutée au plan.');
      case 'change-commit':
        E.commitChange(L, values.id, values.person);
        V.local.changeChecked = null;
        return commit(V, 'Plan publié côté autorité. Mesure la propagation côté résolveur.');
      case 'change-revert':
        E.revertChange(L, values.id, values.reason);
        V.local.changeChecked = null;
        return commit(V, 'Retour arrière publié et consigné.');
      case 'smtp-schedule':
        E.changeQueueSchedule(L, values.host, values.code);
        V.local.queueRoute = null;
        return commit(V, 'Réponse du relais mise à jour.');
      case 'provider-flow': {
        const flow = E.saveFlow(L, { ...values, transmissionTLS: values.transmissionTLS === 'on',
          oneClick: values.oneClick === 'on', visibleOptout: values.visibleOptout === 'on', bulkYahoo: values.bulkYahoo === 'on' });
        return go(V, 'destinataires/' + flow.provider);
      }
      case 'bimi-check':
        V.local.bimiInput = values;
        V.local.bimi = E.bimiStatus(L, values.author, values.selector, values.fixture);
        E.event(L, 'bimi-check', { name: V.local.bimi.name, count: V.local.bimi.count });
        return commit(V, 'Préconditions BIMI observées dans le modèle.');
      case 'bimi-publish': {
        const name = E.bimiStatus(L, values.author, values.selector).name;
        const https = value => {
          try {
            const url = new URL(value);
            return url.protocol === 'https:' && !url.username && !url.password && !url.hash && !/[;\s]/.test(value);
          } catch (_) { return false; }
        };
        E.requireCondition(https(values.logo) && (!values.cert || https(values.cert)), 'URL HTTPS du logo ou de l’attestation invalide.');
        E.updateTXT(L, name, /^v=BIMI1\s*(?:;|$)/, 'v=BIMI1; l=' + values.logo + (values.cert ? '; a=' + values.cert : ''));
        V.local.bimiInput = { author: values.author, selector: values.selector, fixture: V.local.bimiInput?.fixture || '' };
        V.local.bimi = null;
        return commit(V, 'TXT BIMI publié côté autorité.');
      }
      case 'raw-load': {
        const raw = E.fixtureHeaders(L, values.id);
        V.local.rawSource = { id: values.id, raw };
        V.local.rawResults = E.collectHeaders(raw);
        return commit(V, 'Extrait ' + values.id + ' chargé.');
      }
      case 'raw-parse':
        V.local.rawResults = E.collectHeaders(values.raw);
        V.local.rawSource = { id: '', raw: values.raw };
        return commit(V, 'Champs dépliés et affichés.');
      case 'collect-filter':
        dayValue(values.day);
        V.local.collection = values;
        return render(V, 'heading');
      case 'collect-import': {
        const result = E.collectAggregate(L, values.xml);
        V.local.collection = { name: result.name, day: dateInput(result.begin * 1000) };
        if (V.route.endsWith('/tls')) return go(V, 'collecte');
        return commit(V, 'Rapport collecté · ' + result.rows + ' lignes, ' + result.volume + ' messages.');
      }
      case 'collect-export': {
        const data = E.exportAggregate(L, values.name, dayValue(values.day), values.reporter);
        V.local.xml = { data, filename: 'dmarc-' + values.name + '-' + values.day + '.xml' };
        return openDialog(V, 'Aperçu XML · ' + values.reporter,
          pre(data, 'Agrégat DMARC XML') + '<div class="em-actions">' +
          button('Télécharger le XML', 'collect-download', '', 'primary', 'download') + button('Fermer', 'close') + '</div>');
      }
      case 'case-new': {
        const incident = E.createCase(L, values);
        return go(V, 'incidents/' + incident.id);
      }
      case 'case-search':
        E.caseSearch(L, values);
        V.local.caseSearch = { scope: values.scope, input: values };
        return render(V, 'heading');
      case 'case-attach':
        E.updateCase(L, values.id, 'attach', values);
        return commit(V, values.message + ' associé au dossier.');
      case 'case-capture':
        E.captureEvidence(L, values.id, values.message, values.note);
        return commit(V, 'Copie préservée avec sa disposition de collecte.');
      case 'case-assign':
        E.updateCase(L, values.id, 'assign', values);
        return commit(V, 'Responsable mis à jour.');
      case 'case-note':
        E.updateCase(L, values.id, values.type, values);
        return commit(V, 'Action consignée.');
      case 'case-state':
        E.resolveCase(L, values.id, values);
        return commit(V, 'Transition du dossier consignée.');
      default: return undefined;
    }
  }

  const pages = {
    accueil: home, zones, résolveur: resolver, transport, file: (V, s) => messageTable(V, 'file', s),
    analyse: analyzer, quarantaine: V => messageTable(V, 'quarantaine'), règles: rules, paramètres: protection,
    rapports: reports, signalements: tickets, journal: audit, comparaison: comparisonPage, changements: changePage,
    sortants: queuePage, destinataires: providerPage, bimi: bimiPage, originaux: rawPage, collecte: collectionPage,
    incidents: incidentPage
  };

  function render(V, focus) {
    const [page, section] = V.route.split('/');
    const current = nav.find(n => n.id === page);
    let activeGroup = '';
    const links = nav.map(item => {
      let markup = '';
      if (item.group !== activeGroup) {
        activeGroup = item.group;
        markup = '<h2>' + h(activeGroup) + '</h2>';
      }
      return markup + '<button type="button" data-em-act="go" data-em-arg="' + h(item.id) +
        '" class="em-nav-button"' + (item.id === page ? ' aria-current="page"' : '') + '>' + icon(item.icon) +
        '<span>' + h(item.title) + '</span></button>';
    }).join('');
    V.root.innerHTML = '<header class="em-shell-head"><div class="em-brand">' + icon('shield') +
      '<div><strong>Passerelle Aurora</strong><small>Infrastructure messagerie</small></div></div>' +
      '<div class="em-shell-meta"><span>' + h(at(V.L.time)) + '</span>' + button('Actualiser', 'refresh', '', 'small') + '</div></header>' +
      '<div class="em-shell"><nav class="em-nav" aria-label="Navigation de la passerelle">' + links +
      '</nav><main class="em-main"><h1 tabindex="-1">' + h(current.title) + '</h1>' +
      '<div class="em-notification" aria-live="polite" role="status">' + h(V.notice || '') + '</div>' +
      pages[page](V, section) + '</main></div><div class="em-dialog-slot"></div>';
    if (focus === 'heading') V.root.querySelector('h1')?.focus();
    if (focus && focus.startsWith('filter/')) {
      const target = Array.from(V.root.querySelectorAll('[data-em-filter]')).find(el => el.dataset.emFilter === focus.slice(7));
      if (target) { target.focus(); try { target.setSelectionRange(target.value.length, target.value.length); } catch (_) {} }
    }
  }

  function openDialog(V, title, body) {
    if (!V.root.querySelector('.em-dialog')) V.focus = V.root.ownerDocument.activeElement;
    const slot = V.root.querySelector('.em-dialog-slot');
    slot.innerHTML = '<div class="em-overlay"><section class="em-dialog" role="dialog" aria-modal="true" aria-labelledby="' +
      h(V.dialogId) + '"><header class="em-dialog-head"><h2 id="' + h(V.dialogId) + '">' + h(title) + '</h2>' +
      '<button class="em-button em-icon-button" type="button" data-em-act="close" aria-label="Fermer">' + icon('close') +
      '</button></header><div class="em-dialog-body">' + body + '</div></section></div>';
    V.root.querySelector('.em-shell').inert = true;
    V.root.querySelector('.em-shell-head').inert = true;
    (slot.querySelector('input:not([type=hidden]), textarea, select') || slot.querySelector('button'))?.focus();
  }
  function closeDialog(V) {
    V.root.querySelector('.em-dialog-slot').replaceChildren();
    V.root.querySelector('.em-shell').inert = false;
    V.root.querySelector('.em-shell-head').inert = false;
    if (V.focus?.isConnected) V.focus.focus();
    V.focus = null;
  }
  function commit(V, notice, focus = 'heading') {
    V.notice = notice;
    V.focus = null;
    V.ctx.changed?.();
    render(V, focus);
  }
  function showError(V, message) {
    const target = V.root.querySelector('.em-dialog .em-form-error') || V.root.querySelector('.em-notification');
    if (target) {
      target.textContent = message;
      if (target.classList.contains('em-notification')) target.classList.add('em-notification-error');
    }
  }
  function csv(V) {
    const { day, name } = reportControls(V);
    const rows = E.observed(V.L, name, day);
    const cell = value => {
      const plain = String(value ?? '');
      const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(plain) ? "'" + plain : plain;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const data = [['rapporteur', 'ip', 'from', 'volume', 'spf_aligne', 'dkim_aligne', 'disposition'],
      ...rows.map(r => [r.reporter, r.ip, r.from, r.count, r.spf, r.dkim, r.disposition])]
      .map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
    const link = V.root.ownerDocument.createElement('a');
    link.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(data);
    link.download = 'dmarc-' + name + '-' + dateInput(day) + '.csv';
    V.root.append(link);
    link.click();
    link.remove();
  }
  function initiate(V, act, arg) {
    const L = V.L;
    switch (act) {
      case 'go': return go(V, arg);
      case 'refresh': return render(V, 'heading');
      case 'close': return closeDialog(V);
      case 'sort': {
        const [id, key] = arg.split('/');
        const prior = V.sort[id];
        V.sort[id] = { key: Number(key), dir: prior?.key === Number(key) ? -prior.dir : 1 };
        render(V);
        Array.from(V.root.querySelectorAll('[data-em-act=sort]')).find(el => el.dataset.emArg === arg)?.focus();
        return;
      }
      case 'new-record': return recordEditor(V, '', arg);
      case 'edit-record': return recordEditor(V, arg);
      case 'delete-record': {
        const row = L.records.find(r => r.id === arg);
        if (!row) throw Error('Enregistrement introuvable.');
        return openDialog(V, 'Retirer cet enregistrement ?', pairs([['Nom', row.name], ['Type', row.type], ['Valeur', row.value]]) +
          form('delete-record', '<input type="hidden" name="id" value="' + h(arg) + '">', 'Confirmer le retrait', button('Annuler', 'close')));
      }
      case 'dnssec': return openDialog(V, 'État DNSSEC simulé', form('dnssec',
        '<input type="hidden" name="zone" value="' + h(arg) + '">' +
        field('État de validation', 'status', L.zones[arg].dnssec, { choices: [['insecure', 'Non signé'], ['secure', 'Validé'], ['bogus', 'Invalide']] }),
      'Appliquer', button('Annuler', 'close')));
      case 'flush': E.flush(L); return commit(V, 'Cache récursif vidé.');
      case 'clock': return openDialog(V, 'Avancer l’horloge de l’atelier', form('clock',
        field('Secondes', 'seconds', 300, { type: 'number', required: true, min: 1, max: 604800 }),
        'Avancer', button('Annuler', 'close')));
      case 'sts-edit': {
        const p = L.sts[arg] || { mode: 'testing', mx: [arg === E.domain ? E.relay : 'mx.' + arg], maxAge: 86400, https: true };
        return openDialog(V, 'Politique HTTPS MTA-STS', form('sts',
          '<input type="hidden" name="zone" value="' + h(arg) + '">' +
          field('Mode', 'mode', p.mode, { choices: ['none', 'testing', 'enforce'] }) +
          field('Relais mx, un par ligne', 'mx', p.mx.join('\n'), { multiline: true }) +
          field('max_age en secondes', 'maxAge', p.maxAge, { type: 'number', min: 0, max: 31557600, required: true }) +
          checkbox('Service HTTPS valide', 'https', p.https), 'Publier la politique', button('Annuler', 'close')));
      }
      case 'tls-rpt': return openDialog(V, 'Destination TLS-RPT', form('tls-rpt',
        '<input type="hidden" name="zone" value="' + h(arg) + '">' +
        field('Adresse de collecte', 'mailbox', 'tlsrpt@' + arg, { required: true, type: 'email' }),
        'Publier le TXT', button('Annuler', 'close')));
      case 'inspect': E.inspect(L, arg); return commit(V, 'Analyse consignée pour ' + arg + '.');
      case 'process': {
        const result = E.processMessage(L, arg);
        return commit(V, arg + ' · ' + statusLabel[result.filter.action] + '.');
      }
      case 'disposition': {
        const [id, to] = arg.split('/');
        const message = E.getMessage(L, id);
        return openDialog(V, 'Disposition de ' + id, pairs([['Objet', message.subject], ['État visé', statusLabel[to]]]) +
          form('disposition', '<input type="hidden" name="id" value="' + h(id) + '"><input type="hidden" name="state" value="' +
            h(to) + '">' + field('Justification', 'reason', '', { multiline: true, required: true, maxlength: 250 }),
            'Confirmer', button('Annuler', 'close')));
      }
      case 'report': return openDialog(V, 'Signaler le message ' + arg, form('report',
        '<input type="hidden" name="id" value="' + h(arg) + '">' +
        field('Motif', 'reason', 'usurpation', { choices: [
          ['usurpation', 'Usurpation'], ['lien', 'Lien suspect'], ['piece-jointe', 'Pièce jointe suspecte'],
          ['paiement', 'Demande de paiement'], ['autre', 'Autre']
        ] }), 'Transmettre', button('Annuler', 'close')));
      case 'new-rule': return ruleEditor(V, '');
      case 'edit-rule': return ruleEditor(V, arg);
      case 'delete-rule': return openDialog(V, 'Retirer la règle ' + arg + ' ?', form('delete-rule',
        '<input type="hidden" name="id" value="' + h(arg) + '">', 'Confirmer le retrait', button('Annuler', 'close')));
      case 'untrust': E.setTrust(L, arg, false); return commit(V, 'Scelleur retiré de la liste de confiance.');
      case 'generate': {
        const { day } = reportControls(V);
        const count = E.generateTraffic(L, day);
        return commit(V, count ? count + ' lignes de trafic générées.' : 'Aucune nouvelle ligne pour cette journée.');
      }
      case 'export': return csv(V);
      case 'aggregate-detail': {
        const { name, day } = reportControls(V);
        const row = E.observed(L, name, day)[Number(arg)];
        if (!row) throw Error('Ligne de rapport introuvable.');
        return openDialog(V, 'Détail de ' + row.ip, pairs([
          ['Rapporteur', row.reporter], ['Auteur', row.from], ['Volume', row.count],
          ['SPF brut', row.spfDomain + ' · ' + row.spfResult], ['DKIM brut', row.dkimDomain + ' · ' + row.dkimResult],
          ['Sélecteur', row.selector || '—'], ['Disposition', row.disposition], ['Dérogation', row.override || '—']
        ]) + button('Fermer', 'close'));
      }
      default: return extendedAction(V, act, arg);
    }
  }
  function submit(V, action, values) {
    const L = V.L;
    switch (action) {
      case 'record': {
        const row = E.putRecord(L, values.name, values.type, values.value, values.ttl, values.id || null);
        return commit(V, row.id + ' publié côté autorité.');
      }
      case 'delete-record': E.removeRecord(L, values.id); return commit(V, 'Enregistrement retiré.');
      case 'dnssec': E.setDnssec(L, values.zone, values.status); return commit(V, 'Validation DNSSEC mise à jour.');
      case 'clock': E.timeShift(L, Number(values.seconds)); return commit(V, 'Horloge avancée.');
      case 'query': {
        const name = E.fqdn(values.name);
        E.requireCondition(E.validName(name), 'Nom de requête invalide.');
        const auth = values.server === 'authority';
        const result = E.lookup(L, name, values.type, auth);
        V.local.dns = { ...values, name };
        V.local.answer = result;
        E.event(L, 'dns-query', { name, type: values.type, auth, code: result.code, answers: result.rows.length });
        return commit(V, 'Requête terminée · ' + result.code + '.');
      }
      case 'probe': {
        V.local.tlsZone = values.zone;
        V.local.tlsHost = values.host;
        const result = E.probe(L, values.zone, values.host);
        return commit(V, result.failure ? 'Échec observé · ' + result.failure + '.' : 'Aucun écart de transport détecté.');
      }
      case 'sts':
        E.saveSTS(L, values.zone, { mode: values.mode, mx: values.mx.split(/\r?\n/), maxAge: values.maxAge, https: values.https === 'on' });
        return commit(V, 'Politique HTTPS publiée. Vérifie le TXT de découverte.');
      case 'tls-rpt':
        E.updateTXT(L, '_smtp._tls.' + values.zone, /^v=TLSRPTv1\s*;/i, 'v=TLSRPTv1; rua=mailto:' + values.mailbox);
        return commit(V, 'Destination TLS-RPT publiée.');
      case 'disposition': E.setStatus(L, values.id, values.state, values.reason); return commit(V, values.id + ' · ' + statusLabel[values.state] + '.');
      case 'report': E.reportUser(L, values.id, values.reason); return commit(V, 'Signalement transmis.');
      case 'rule': E.saveRule(L, { ...values, enabled: values.enabled === 'on' }, values.id); return commit(V, 'Règle enregistrée.');
      case 'delete-rule': E.deleteRule(L, values.id); return commit(V, 'Règle retirée.');
      case 'settings':
        E.setSetting(L, 'threshold', values.threshold);
        for (const name of ['sandbox', 'rewrite', 'enforceDmarc']) E.setSetting(L, name, values[name] === 'on');
        return commit(V, 'Paramètres de protection enregistrés.');
      case 'trust': E.setTrust(L, values.domain, true); return commit(V, 'Scelleur ajouté à la liste de confiance.');
      case 'report-filter':
        V.local.reportDay = Date.parse(values.day + 'T00:00:00Z');
        V.local.reportZone = values.zone;
        return render(V, 'heading');
      default: return extendedSubmit(V, action, values);
    }
  }

  function go(V, route, focus = true) {
    const [page, section] = String(route || '').replace(/^#\/?/, '').split('/');
    const normalized = E.own(pages, page) ? page + (section ? '/' + section : '') : 'accueil';
    V.route = normalized;
    V.L.ui.route = normalized;
    V.L.seen[page] = true;
    V.notice = '';
    render(V, focus ? 'heading' : '');
    V.ctx.setUrl?.('messagerie.aurora.local/#/' + normalized.split('/').map(encodeURIComponent).join('/'));
    if (focus) V.ctx.changed?.();
  }

  let serial = 0;
  function mount(el, ctx) {
    const root = el.ownerDocument.createElement('div');
    root.className = 'em-root';
    el.replaceChildren(root);
    const V = { root, ctx, L: ctx.L, local: {}, sort: {}, filters: {}, route: 'accueil', dialogId: 'em-dialog-title-' + ++serial };
    const click = event => {
      const node = event.target.closest('[data-em-act]');
      if (!node || !root.contains(node)) return;
      try { initiate(V, node.dataset.emAct, node.dataset.emArg); }
      catch (error) { showError(V, error.message); }
    };
    const submission = event => {
      const target = event.target.closest('[data-em-form]');
      if (!target) return;
      event.preventDefault();
      try { submit(V, target.dataset.emForm, Object.fromEntries(new FormData(target))); }
      catch (error) {
        const region = target.querySelector('.em-form-error');
        if (region) region.textContent = error.message;
        else showError(V, error.message);
      }
    };
    const change = event => {
      const select = event.target;
      const routes = { zone: 'zones/', 'message-status': 'file/', 'inspect-message': 'analyse/' };
      if (E.own(routes, select.dataset.emSelect)) go(V, routes[select.dataset.emSelect] + select.value);
    };
    const input = event => {
      const key = event.target.dataset.emFilter;
      if (!key) return;
      V.filters[key] = event.target.value;
      render(V, 'filter/' + key);
    };
    const keydown = event => {
      const dialog = root.querySelector('.em-dialog');
      if (!dialog) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeDialog(V);
      } else if (event.key === 'Tab') {
        const fields = [...dialog.querySelectorAll('button:not([disabled]), input:not([type=hidden]), select, textarea')];
        const from = root.ownerDocument.activeElement;
        if (event.shiftKey && fields[0] === from) { event.preventDefault(); fields.at(-1)?.focus(); }
        else if (!event.shiftKey && fields.at(-1) === from) { event.preventDefault(); fields[0]?.focus(); }
      }
    };
    const handlers = { click, submit: submission, change, input, keydown };
    for (const [type, handle] of Object.entries(handlers)) root.addEventListener(type, handle);
    go(V, V.L.ui.route || 'accueil', false);
    return {
      go: route => go(V, route),
      destroy() {
        for (const [type, handle] of Object.entries(handlers)) root.removeEventListener(type, handle);
        root.remove();
      }
    };
  }
  E.consoles = () => [{ id: 'email', label: 'Passerelle Aurora', url: 'messagerie.aurora.local/#/accueil', icon: 'mail', mount }];
})(typeof window !== 'undefined' ? window : globalThis);

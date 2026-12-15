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
      'Le test compare STARTTLS, l’identité du certificat et la politique applicative du laboratoire.') +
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
      pane('En-têtes bruts', '<pre class="em-pre">' + h(E.messageText(m, result, E.relay)) + '</pre>', '',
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

  const pages = {
    accueil: home, zones, résolveur: resolver, transport, file: (V, s) => messageTable(V, 'file', s),
    analyse: analyzer, quarantaine: V => messageTable(V, 'quarantaine'), règles: rules, paramètres: protection,
    rapports: reports, signalements: tickets, journal: audit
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
    V.focus = V.root.ownerDocument.activeElement;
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
    V.ctx.changed?.();
    render(V, focus);
  }
  function showError(V, message) {
    const target = V.root.querySelector('.em-dialog .em-form-error') || V.root.querySelector('.em-notification');
    if (target) target.textContent = message;
  }
  function csv(V) {
    const { day, name } = reportControls(V);
    const rows = E.observed(V.L, name, day);
    const cell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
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
      case 'inspect': E.inspect(L, arg); return commit(V, 'Analyse consignées pour ' + arg + '.');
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
      default: return undefined;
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
      default: return undefined;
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

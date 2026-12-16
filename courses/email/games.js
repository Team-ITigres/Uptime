(function (G) {
  'use strict';
  const E = G.EM;
  const K = G.GAMEKIT;
  const h = E.esc;

  function workbench(el, config, solve) {
    const state = config.start();
    let result = '';
    let done = false;
    const render = focus => {
      const current = config.view(state);
      el.innerHTML = '<section class="em-root em-game"><header class="em-game-head"><span class="em-game-context">' +
        h(config.context) + '</span><h3>' + h(current.title) + '</h3><p>' + h(current.detail) +
        '</p></header><dl class="em-game-facts">' + current.facts.map(([key, value]) =>
          '<div><dt>' + h(key) + '</dt><dd>' + h(value) + '</dd></div>').join('') +
        '</dl><div class="em-game-controls">' + (done ? '' : current.actions.map(([id, label]) =>
          '<button type="button" class="em-btn" data-em-command="' + h(id) + '">' + h(label) + '</button>').join('')) +
        '</div><p class="em-game-feedback" role="status" aria-live="polite" tabindex="-1">' + h(result) +
        '</p>' + (state.log.length ? '<ol class="em-game-log">' +
          state.log.map(line => '<li>' + h(line) + '</li>').join('') + '</ol>' : '') + '</section>';
      if (focus) el.querySelector('.em-game-feedback').focus();
    };
    el.onclick = event => {
      const action = event.target.closest('[data-em-command]')?.dataset.emCommand;
      if (!action || done) return;
      const feedback = config.apply(state, action);
      result = feedback.text;
      done = Boolean(feedback.done);
      render(true);
      if (done) solve();
    };
    render(false);
  }

  G.GAMES.emailRoute = (el, opts = {}, solve = () => {}) => workbench(el, {
    context: 'Route SMTP · Boutique',
    start: () => ({ phase: 0, log: [] }),
    view: s => ({
      title: 'Confirmer l’acceptation d’un destinataire',
      detail: 'Reste sur la route MX publiée. Arrête le test dès que le destinataire est accepté.',
      facts: [['Domaine', 'aurora-sport.fr'], ['MX 10', 'mx01.aurora-sport.fr · connexion expirée'],
        ['MX 20', 'mx02.aurora-sport.fr · connexion acceptée'],
        ['Transaction', ['À ouvrir', 'Connexion ouverte', 'EHLO accepté', 'Enveloppe ouverte', 'Destinataire accepté'][s.phase]]],
      actions: [
        [['first', 'Réessayer MX 10'], ['second', 'Ouvrir MX 20'], ['direct', 'Ignorer le DNS et viser l’IP Ondalis']],
        [['ehlo', 'Envoyer EHLO'], ['data', 'Envoyer DATA']],
        [['from', 'Envoyer MAIL FROM'], ['rcpt', 'Envoyer RCPT TO']],
        [['rcpt', 'Envoyer RCPT TO'], ['data', 'Envoyer DATA']],
        [['quit', 'Terminer par QUIT'], ['data', 'Envoyer DATA']]
      ][s.phase]
    }),
    apply(s, action) {
      const expected = ['second', 'ehlo', 'from', 'rcpt', 'quit'];
      if (action !== expected[s.phase]) {
        const errors = {
          first: 'La tentative sur MX 10 a déjà expiré. Le prochain essai suit l’ordre des préférences.',
          direct: 'Ondalis envoie certains flux Aurora. Son IP ne figure pas parmi les MX de réception.',
          data: 'DATA est en dehors de ce contrôle de destinataire. Prépare l’enveloppe sans transmettre de corps.',
          rcpt: 'Le relais attend MAIL FROM pour ouvrir l’enveloppe avant de recevoir le destinataire.'
        };
        return { text: errors[action] };
      }
      const replies = ['220 mx02.aurora-sport.fr ESMTP', '250 mx02.aurora-sport.fr', '250 2.1.0 Sender OK',
        '250 2.1.5 Recipient OK', '221 2.0.0 Closing connection'];
      s.log.push(replies[s.phase]);
      if (s.phase === 4) return { text: 'Le MX de relève a accepté le destinataire. Le test s’est arrêté avant DATA.', done: true };
      s.phase++;
      return { text: replies[s.phase - 1] + ' · Tu peux avancer à l’étape suivante.' };
    }
  }, solve);

  G.GAMES.emailSpf = (el, opts = {}, solve = () => {}) => workbench(el, {
    context: 'SPF · Évaluation imbriquée',
    start: () => ({ phase: 0, budget: 8, log: [] }),
    view: s => ({
      title: 'Calculer le coût restant de la politique',
      detail: 'La trace commence après huit termes DNS. Choisis l’effet du terme actuellement évalué.',
      facts: [['IP', '198.51.100.40'], ['Termes DNS consommés', String(s.budget)],
        ['Terme courant', ['ip4:203.0.113.10', 'include:ondalis.example', 'a:edge.ondalis.example',
          'mx:secours.ondalis.example'][s.phase]], ['Résultat de ce terme',
          ['IP différente', 'Évaluer la politique incluse', 'Adresse A différente', 'Évaluation suivante'][s.phase]]],
      actions: [['free', 'Évaluer sans consommer de terme DNS'], ['cost', 'Évaluer en consommant un terme DNS'],
        ['stop', 'Arrêter par permerror']]
    }),
    apply(s, action) {
      const steps = ['free', 'cost', 'cost', 'stop'];
      if (steps[s.phase] !== action) {
        return { text: [
          'ip4 compare une valeur locale. Il n’entame pas le budget DNS et l’adresse du pair est différente.',
          'include compte dès qu’il est évalué; les termes internes partagent le même budget.',
          'a compte même si l’adresse trouvée ne correspond pas au client ou si elle vient du cache.',
          'mx serait le onzième terme. permerror intervient avant que le contrôle se poursuive.'
        ][s.phase] };
      }
      if (action === 'stop') {
        s.log.push('11e terme demandé · permerror');
        return { text: 'La limite globale s’applique aussi dans la politique incluse.', done: true };
      }
      if (action === 'cost') s.budget++;
      s.log.push(['ip4 · pas de correspondance', 'include · entrée dans le domaine prestataire',
        'a · pas de correspondance'][s.phase]);
      s.phase++;
      return { text: 'Trace enregistrée. Poursuis sur le prochain terme réellement atteint.' };
    }
  }, solve);

  G.GAMES.emailRotation = (el, opts = {}, solve = () => {}) => workbench(el, {
    context: 'Billetterie · Changement planifié',
    start: () => ({ published: false, propagated: false, signer: '2025', drained: false, removed: false, log: [] }),
    view: s => ({
      title: 'Faire rouler les deux générations',
      detail: 'Garde le flux courant vérifiable pendant que la publication du nouveau sélecteur se propage.',
      facts: [['Sélecteur actif', s.signer], ['TXT 2025', s.removed ? 'Retiré' : 'Publié'],
        ['TXT 2026', s.published ? (s.propagated ? 'Publié et visible depuis le résolveur' : 'Visible côté autorité uniquement') : 'Absent'],
        ['Messages signés 2025', s.drained ? 'Fenêtre de circulation terminée' : 'Encore en circulation']],
      actions: [
        ...(!s.published ? [['publish', 'Publier la clé publique 2026']] : []),
        ...(!s.propagated ? [['check', 'Attendre les TTL puis contrôler le TXT 2026']] : []),
        ...(s.signer === '2025' ? [['switch', 'Basculer le signataire sur 2026']] : []),
        ...(!s.drained ? [['drain', 'Vérifier 2026 et attendre la fin de circulation de 2025']] : []),
        ['remove', 'Retirer le TXT 2025']
      ]
    }),
    apply(s, action) {
      if (action === 'publish') {
        s.published = true;
        s.log.push('Clé 2026 visible côté autorité.');
        return { text: 'Le résolveur peut encore conserver un résultat négatif. Vérifie sa vue.' };
      }
      if (action === 'check') {
        if (!s.published) return { text: 'Publie la clé avant d’attendre sa propagation.' };
        s.propagated = true;
        s.log.push('Clé 2026 visible des deux côtés.');
        return { text: 'Bascule le signataire et envoie un témoin.' };
      }
      if (action === 'switch') {
        if (!s.propagated) return { text: 'Les messages signés 2026 risquent de rencontrer un cache négatif. Vérifie d’abord le TXT.' };
        s.signer = '2026';
        s.log.push('Signataire basculé sur 2026.');
        return { text: 'Conserve 2025 pendant que les anciens messages se distribuent.' };
      }
      if (action === 'drain') {
        if (s.signer !== '2026') return { text: 'Le signataire utilise encore 2025. De nouveaux anciens messages continueraient à partir.' };
        s.drained = true;
        s.log.push('Témoin 2026 validé et ancienne fenêtre de circulation terminée.');
        return { text: 'Le retrait de 2025 est maintenant compatible avec le changement planifié.' };
      }
      if (!s.drained) return { text: 'Des messages encore en circulation ont besoin de la clé 2025.' };
      s.removed = true;
      s.log.push('TXT 2025 retiré.');
      return { text: 'Rotation terminée avec preuve de fonctionnement de la nouvelle génération.', done: true };
    }
  }, solve);

  const arcCases = [
    { author: 'aurora-sport.fr', sender: 'transit.example', dkim: 'fail · sujet modifié',
      chain: 'pass', known: true, upstream: 'pass', action: 'accept',
      result: 'Le scelleur autorisé et sa preuve amont permettent la dérogation locale. Le verdict DMARC direct reste en échec.' },
    { author: 'aurora-sport.fr', sender: 'liste.depot.example', dkim: 'fail · corps modifié',
      chain: 'pass', known: false, upstream: 'pass', action: 'hold',
      result: 'Une chaîne cryptographiquement valide peut provenir d’un relais inconnu. Garde la disposition normale.' },
    { author: 'aurora-sport.fr', sender: 'transit.example', dkim: 'fail · corps modifié',
      chain: 'fail', known: true, upstream: 'pass', action: 'hold',
      result: 'La confiance sur le nom du scelleur ne répare pas une chaîne rompue.' }
  ];
  G.GAMES.emailArc = (el, opts = {}, solve = () => {}) => workbench(el, {
    context: 'ARC · Exceptions de réception',
    start: () => ({ index: 0, log: [] }),
    view(s) {
      const c = arcCases[s.index];
      return {
        title: 'Vérifier le transfert ' + (s.index + 1) + ' sur ' + arcCases.length,
        detail: 'La politique de réception met normalement ces échecs DMARC en quarantaine.',
        facts: [['From', c.author], ['SPF', 'pass · ' + c.sender], ['DKIM direct', c.dkim],
          ['Chaîne ARC', c.chain], ['Scelleur connu', c.known ? 'Oui' : 'Non'], ['DMARC constaté en amont', c.upstream]],
        actions: [['accept', 'Appliquer la dérogation locale ARC'], ['hold', 'Conserver la quarantaine']]
      };
    },
    apply(s, action) {
      const item = arcCases[s.index];
      if (action !== item.action) return { text: item.result + ' Réessaie sur le même transfert.' };
      s.log.push(item.sender + ' · ' + (action === 'accept' ? 'dérogation ARC' : 'quarantaine'));
      const done = s.index === arcCases.length - 1;
      if (!done) s.index++;
      return { text: item.result, done };
    }
  }, solve);

  const tlsCases = [
    { host: 'mx02.aurora-sport.fr', sts: 'testing', tls: 'Extension absente', dns: 'Non signé',
      tlsa: 'Aucun', action: 'report', text: 'Le mode testing expose l’écart sans imposer le refus.' },
    { host: 'mx02.aurora-sport.fr', sts: 'enforce · MX absent du fichier', tls: 'Certificat public valide', dns: 'Non signé',
      tlsa: 'Aucun', action: 'defer', text: 'Le MX doit figurer dans la politique même si son certificat est valide.' },
    { host: 'mx.depot.example', sts: 'none', tls: 'STARTTLS et clé présentée', dns: 'Validé',
      tlsa: '3 1 1 · SPKI correspondant', action: 'accept', text: 'Une association DANE-EE utilisable et correspondante suffit dans ce scénario DNSSEC.' },
    { host: 'mx.depot.example', sts: 'none', tls: 'STARTTLS et clé présentée', dns: 'Validé',
      tlsa: '3 1 1 · SPKI différent', action: 'defer', text: 'DANE exige une correspondance. Essaie une cible conforme ou conserve le message en file.' }
  ];
  G.GAMES.emailTls = (el, opts = {}, solve = () => {}) => workbench(el, {
    context: 'Transport · Décision d’un expéditeur compatible',
    start: () => ({ index: 0, log: [] }),
    view(s) {
      const c = tlsCases[s.index];
      return {
        title: 'Destination ' + (s.index + 1) + ' sur ' + tlsCases.length,
        detail: 'L’expéditeur applique les politiques publiées et le MX indiqué est la seule cible disponible pour ce test.',
        facts: [['Relais', c.host], ['MTA-STS', c.sts], ['État TLS', c.tls], ['DNSSEC', c.dns], ['TLSA', c.tlsa]],
        actions: [['accept', 'Autoriser le transport conforme'], ['report', 'Rapporter l’écart sans blocage'],
          ['defer', 'Différer pour écart de politique']]
      };
    },
    apply(s, action) {
      const item = tlsCases[s.index];
      if (action !== item.action) return { text: item.text + ' Réévalue la disposition.' };
      s.log.push(item.host + ' · ' + item.text);
      const done = s.index === tlsCases.length - 1;
      if (!done) s.index++;
      return { text: item.text, done };
    }
  }, solve);

  G.GAMES.emailIncident = (el, opts = {}, solve = () => {}) => {
    const seats = K.shuffle([
      ['Original M301', 'preuve', 'Le dossier d’incident conserve l’original, l’identifiant et l’heure de réception.'],
      ['Coordonnée du fournisseur dans le contrat', 'paiement', 'La DAF rappelle un interlocuteur préexistant par ce canal.'],
      ['Sessions inhabituelles du compte', 'identite', 'L’équipe identité recoupe connexions, sessions et accès à la boîte.'],
      ['Règle de boîte récemment créée', 'identite', 'L’équipe identité préserve la trace et évalue la persistance.'],
      ['Identifiant de file d’un exemplaire livré', 'preuve', 'Le journal permet de situer précisément le retrait.'],
      ['Ordre de paiement en attente', 'paiement', 'Le processus financier peut suspendre l’ordre et contrôler le bénéficiaire.']
    ]);
    const owners = [['preuve', 'Dossier de preuve'], ['paiement', 'Contrôle financier'], ['identite', 'Réponse identité']];
    workbench(el, {
      context: 'BEC · Répartition des éléments',
      start: () => ({ index: 0, log: [] }),
      view: s => ({
        title: 'Affecter le signal ' + (s.index + 1) + ' sur ' + seats.length,
        detail: 'Choisis l’équipe ou le dossier qui doit exploiter cet élément en premier.',
        facts: [['Élément', seats[s.index][0]], ['Campagne', 'RIB décembre']],
        actions: owners
      }),
      apply(s, action) {
        const [signal, owner, text] = seats[s.index];
        if (action !== owner) return { text };
        s.log.push(signal + ' → ' + owners.find(([id]) => id === owner)[1]);
        const done = s.index === seats.length - 1;
        if (!done) s.index++;
        return { text, done };
      }
    }, solve);
  };
})(typeof window !== 'undefined' ? window : globalThis);

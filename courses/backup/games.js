(function (G) {
  'use strict';
  const W = G.GAMES;
  const { esc, shuffle } = G.GAMEKIT;
  const button = (label, action, attrs = '') =>
    `<button type="button" class="bk-game-btn" data-move="${esc(action)}" ${attrs}>${esc(label)}</button>`;
  const fact = (title, value) =>
    `<div class="bk-game-fact"><span>${esc(title)}</span><strong>${esc(value)}</strong></div>`;
  const facts = (...cells) => `<div class="bk-game-facts">${cells.join('')}</div>`;
  const tile = (title, description, selected, action, detail = '') =>
    `<button class="bk-game-tile" type="button" data-move="${esc(action)}" aria-pressed="${selected}"><strong>${esc(title)}</strong><span>${esc(description)}</span>${detail ? `<small>${esc(detail)}</small>` : ''}</button>`;
  const tiles = (...cells) => `<div class="bk-game-tiles">${cells.join('')}</div>`;

  function board(el, solve, view, move) {
    el.innerHTML = '<div class="bk-root bk-game"><div class="bk-game-board"></div><div class="bk-game-feedback" role="status" aria-live="polite"></div></div>';
    const root = el.firstElementChild;
    const body = root.querySelector('.bk-game-board');
    const feedback = root.querySelector('.bk-game-feedback');
    let done = false;
    function draw(message = '', ok = false, focusKey = '') {
      body.innerHTML = view(done);
      feedback.textContent = message;
      feedback.dataset.result = message ? (ok ? 'ok' : 'error') : '';
      if (focusKey) {
        const next = Array.from(body.querySelectorAll('[data-move]'))
          .find(node => node.dataset.move === focusKey && !node.disabled);
        (next || body.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
      }
    }
    root.addEventListener('click', event => {
      const current = event.target.closest('[data-move]');
      if (!current || current.disabled || done) return;
      const verdict = move(current.dataset.move) || {};
      done = !!verdict.done;
      draw(verdict.message, verdict.ok || done, current.dataset.move);
      if (done) solve();
    });
    draw();
  }

  const media = [
    { id: 'snapshot', label: 'Instantané de la baie', detail: 'SSD · siège · baie de production', group: 'baie', type: 'ssd', zone: 'siège', cost: 1 },
    { id: 'local', label: 'Coffre Linux', detail: 'Disque · siège · administration indépendante', group: 'coffre', type: 'disque', zone: 'siège', cost: 2 },
    { id: 'mirror', label: 'Miroir synchronisé', detail: 'Disque · siège · suppression propagée', group: 'baie', type: 'disque', zone: 'siège', cost: 1 },
    { id: 'remote', label: 'Objet distant', detail: 'Objet · Paris · conservation Compliance', group: 'objet', type: 'objet', zone: 'Paris', cost: 4, protected: true },
    { id: 'tape', label: 'Bande externalisée', detail: 'LTO · Ondalis · retirée après relecture', group: 'bande', type: 'LTO', zone: 'Ondalis', cost: 3, protected: true },
    { id: 'folder', label: 'Deuxième dossier', detail: 'Disque · siège · même coffre Linux', group: 'coffre', type: 'disque', zone: 'siège', cost: 1, needs: 'local' }
  ];
  W.bkPortfolio = (el, opts = {}, solve = () => {}) => {
    const budget = opts.budget || 6;
    const picked = new Set();
    const tested = new Set();
    let testMode = false;
    const chosen = () => media.filter(m => picked.has(m.id) && (!m.needs || picked.has(m.needs)));
    function coverage() {
      const lineup = chosen();
      return {
        copies: new Set(['baie', ...lineup.map(m => m.group)]).size,
        types: new Set(['ssd', ...lineup.map(m => m.type)]).size,
        offsite: lineup.filter(m => m.zone !== 'siège').length,
        protected: lineup.filter(m => m.protected).length,
        cost: media.filter(m => picked.has(m.id)).reduce((total, m) => total + m.cost, 0)
      };
    }
    board(el, solve, done => {
      const c = coverage();
      return `<h3>Protéger la clôture DAF</h3>
        <p>La production est sur la baie SSD du siège. Assemble trois copies distinctes avec deux types de supports, une destination hors siège et une copie protégée. Budget de ${budget} unités.</p>
        ${facts(fact('Copies indépendantes', c.copies), fact('Types de supports', c.types), fact('Hors site', c.offsite), fact('Protégées', c.protected), fact('Budget', c.cost + ' / ' + budget))}
        ${tiles(...media.map(m => tile(m.label, m.detail, picked.has(m.id), 'pick:' + m.id, m.cost + ' unité(s)')))}
        ${testMode ? `<section class="bk-game-work"><h4>Exercices sur le portefeuille</h4>
          <p>Teste une perte du siège puis une suppression administrative. Chaque changement de support invalide les deux preuves.</p>
          ${button(tested.has('site') ? 'Siège · exercice validé' : 'Couper le siège', 'site')}
          ${button(tested.has('identity') ? 'Suppression · exercice validé' : 'Demander une suppression', 'identity')}
        </section>` : ''}
        ${done ? '<p>Portefeuille adopté. Les deux exercices disposent d’un témoin de lecture.</p>' : button('Examiner le portefeuille', 'check')}`;
    }, action => {
      const c = coverage();
      if (action.startsWith('pick:')) {
        const id = action.slice(5);
        if (picked.has(id)) picked.delete(id); else picked.add(id);
        tested.clear();
        testMode = false;
        return {};
      }
      if (action === 'check') {
        if (c.cost > budget) return { message: 'Dépassement du budget. Un dossier supplémentaire dans le coffre consomme une unité sans créer de domaine indépendant.' };
        if (c.copies < 3 || c.types < 2) return { message: 'La baie et son instantané partagent le même sort. Il faut deux copies en plus de la production et une diversité de stockage.' };
        if (!c.offsite || !c.protected) return { message: 'Ajoute une copie externe protégée. Une seconde baie du siège ne survivrait pas au sinistre local.' };
        testMode = true;
        return { ok: true, message: 'La topologie satisfait le contrat. Vérifie maintenant sa résistance à deux scénarios.' };
      }
      const survivor = chosen().find(m => action === 'site' ? m.zone !== 'siège' : m.protected);
      if (!survivor) return { message: 'Le scénario ne laisse aucune copie admissible.' };
      tested.add(action);
      return {
        ok: true, done: tested.size === 2,
        message: action === 'site'
          ? survivor.label + ' reste accessible depuis le site de secours après activation de la lecture.'
          : survivor.label + ' préserve la version. Son contenu relu reste identique au témoin.'
      };
    });
  };

  const chains = [
    {
      name: 'Jeudi en incrémental',
      blocks: [
        ['M00', 'Lundi · complète', 'Base du cycle', 240],
        ['M01', 'Mardi · incrément', 'Parent M00', 6],
        ['M02', 'Mercredi · incrément', 'Parent M01', 8],
        ['M03', 'Jeudi · incrément', 'Parent M02', 5],
        ['H99', 'Jeudi · journaux hors chaîne', 'Autre série', 2]
      ],
      correct: ['M00', 'M01', 'M02', 'M03'],
      reason: 'Chaque incrément suppose l’état produit par son parent. Les journaux d’une autre série ne comblent aucune rupture.'
    },
    {
      name: 'Jeudi en différentiel',
      blocks: [
        ['D00', 'Lundi · complète', 'Base du cycle', 240],
        ['D01', 'Mardi · différentiel', 'Base D00', 6],
        ['D02', 'Mercredi · différentiel', 'Base D00', 14],
        ['D03', 'Jeudi · différentiel', 'Base D00', 19],
        ['M03', 'Jeudi · incrément', 'Autre chaîne', 5]
      ],
      correct: ['D00', 'D03'],
      reason: 'Le dernier différentiel contient les changements depuis la base. Les différentiels précédents ne sont pas requis.'
    },
    {
      name: 'Vendredi après consolidation',
      blocks: [
        ['S00', 'Lundi · complète', 'Ancien cycle', 240],
        ['S01', 'Mardi · incrément', 'Parent S00', 6],
        ['S02', 'Jeudi · synthétique', 'Nouvelle base autonome', 240],
        ['S03', 'Vendredi · incrément', 'Parent S02', 5],
        ['S04', 'Samedi · incrément', 'Parent S03', 4]
      ],
      correct: ['S02', 'S03'],
      reason: 'La pleine synthétique matérialise un nouvel état autonome. L’incrément du samedi livrerait un état postérieur à la cible.'
    }
  ];
  W.bkChain = (el, opts = {}, solve = () => {}) => {
    let round = 0, assembled = [], checked = false;
    let pool = shuffle(chains[0].blocks.slice());
    board(el, solve, done => {
      const scenario = chains[round];
      const size = assembled.reduce((n, k) => n + scenario.blocks.find(b => b[0] === k)[3], 0);
      return `<h3>${esc(scenario.name)}</h3><p>Monte les images dans l’ordre de lecture. Tu peux enlever la dernière pièce si le lien de parenté ne convient pas.</p>
        ${facts(fact('Scénario', (round + 1) + ' / ' + chains.length), fact('Lecture prévue', size + ' Gio'))}
        ${tiles(...pool.map(([id, title, parent, size]) =>
          tile(id + ' · ' + title, parent, assembled.includes(id), 'append:' + id, size + ' Gio')))}
        <ol class="bk-game-chain" aria-label="Ordre de montage">${assembled.map(x => `<li><code>${esc(x)}</code></li>`).join('')}</ol>
        <div class="bk-game-actions">${button('Retirer la dernière pièce', 'undo', assembled.length && !checked ? '' : 'disabled')}
        ${button('Relire la chaîne', 'check', checked ? 'disabled' : '')}
        ${checked && !done ? button('Chaîne suivante', 'next') : ''}</div>`;
    }, action => {
      const scenario = chains[round];
      if (action === 'next') {
        round++;
        assembled = [];
        pool = shuffle(chains[round].blocks.slice());
        checked = false;
        return {};
      }
      if (checked) return { ok: true, message: scenario.reason };
      if (action === 'undo') {
        assembled.pop();
        return {};
      }
      if (action.startsWith('append:')) {
        const key = action.slice(7);
        if (!assembled.includes(key)) assembled.push(key);
        return {};
      }
      const mismatch = scenario.correct.findIndex((key, index) => key !== assembled[index]);
      if (mismatch >= 0) return { message: 'Rupture au rang ' + (mismatch + 1) + '. Relis le lien entre le point demandé et son parent.' };
      if (assembled.length !== scenario.correct.length) return { message: 'Des images superflues restent montées. Arrête la lecture au point demandé.' };
      checked = true;
      return { ok: true, done: round === chains.length - 1, message: scenario.reason };
    });
  };

  const routes = [
    { id: 'local', title: 'Coffre au siège', rate: 1000, efficiency: 75, setup: 12, online: false, key: 'K1' },
    { id: 'slow', title: 'Objet via accès de secours', rate: 200, efficiency: 75, setup: 8, online: true, key: 'K2' },
    { id: 'fast', title: 'Objet via circuit de reprise', rate: 1000, efficiency: 70, setup: 18, online: true, key: 'K2' },
    { id: 'tape', title: 'Bande apportée par Ondalis', rate: 2500, efficiency: 80, setup: 64, online: true, key: 'K1' }
  ];
  const payloads = [
    { id: 'sample', title: 'Échantillon de vérification', detail: '10 Gio · relire seulement', size: 10, review: 5, complete: false },
    { id: 'sql', title: 'Base de billetterie', detail: '240 Gio · contrôle des transactions', size: 240, review: 15, complete: true },
    { id: 'vm', title: 'Tout le lot des machines', detail: '620 Gio · recette du parc', size: 620, review: 25, complete: true }
  ];
  W.bkTransfer = (el, opts = {}, solve = () => {}) => {
    const rto = opts.rto || 100, boot = 8;
    let path = 'slow', content = 'sql', escrow = false;
    board(el, solve, done => {
      const r = routes.find(x => x.id === path), p = payloads.find(x => x.id === content);
      const effective = r.rate * r.efficiency / 100;
      const duration = Math.ceil(p.size * 1024 ** 3 * 8 / (effective * 1e6 * 60));
      const total = duration + r.setup + p.review + boot + (escrow ? 4 : 0);
      return `<h3>Reprendre la billetterie avant le prochain créneau</h3>
        <p>Le siège est inaccessible, K1 est indisponible et K2 peut être récupérée en quatre minutes. La recette porte sur la base de vente. Huit minutes restent réservées au démarrage après transfert.</p>
        <h4>Chemin de restitution</h4>
        ${tiles(...routes.map(x => tile(x.title, x.rate + ' Mbit/s à ' + x.efficiency + ' % utiles', x.id === path, 'route:' + x.id, x.key + ' · préparation ' + x.setup + ' min')))}
        <h4>Données et clé</h4>
        ${tiles(...payloads.map(x => tile(x.title, x.detail, x.id === content, 'payload:' + x.id)))}
        ${button(escrow ? 'K2 récupérée · retirer' : 'Récupérer K2 depuis le séquestre', 'escrow', 'aria-pressed="' + escrow + '"')}
        ${facts(fact('Débit utile', effective + ' Mbit/s'), fact('Estimation de copie', duration + ' min'), fact('Durée complète', total + ' min'), fact('RTO', rto + ' min'))}
        ${button(done ? 'Plan validé' : 'Éprouver le plan', 'check', done ? 'disabled' : '')}`;
    }, action => {
      if (action.startsWith('route:')) { path = action.slice(6); return {}; }
      if (action.startsWith('payload:')) { content = action.slice(8); return {}; }
      if (action === 'escrow') { escrow = !escrow; return {}; }
      const r = routes.find(x => x.id === path), p = payloads.find(x => x.id === content);
      if (!r.online) return { message: 'Le siège est inaccessible. La durée du lien local ne décrit aucune voie de reprise.' };
      if (r.key !== 'K2' || !escrow) return { message: 'La clé de ce chemin manque. Récupère K2 et choisis le dépôt qui référence cette génération.' };
      if (!p.complete) return { message: 'L’échantillon ne livre pas le service demandé. Pour valider le RTO, la base opérationnelle doit être restaurée.' };
      const m = Math.ceil(p.size * 1024 ** 3 * 8 / (r.rate * r.efficiency / 100 * 1e6 * 60));
      const elapsed = m + r.setup + p.review + boot + 4;
      if (elapsed > rto) return { message: elapsed + ' minutes avec les dépendances. Réduis le volume au périmètre métier utile ou change de chemin.' };
      return { done: true, message: 'Service exercé en ' + elapsed + ' minutes. La marge de ' + (rto - elapsed) + ' minutes couvre les aléas restants.' };
    });
  };

  const points = [
    { id: 'A', time: -25, label: '11 h 35', scan: 'Alerte', consistent: true, tx: '41198' },
    { id: 'B', time: -70, label: '10 h 50', scan: 'Sans détection', consistent: true, tx: '41197' },
    { id: 'C', time: -108, label: '10 h 12', scan: 'Sans détection', consistent: true, tx: '41183' },
    { id: 'D', time: -116, label: '10 h 04', scan: 'Sans détection', consistent: false, tx: 'Journal incomplet' },
    { id: 'E', time: -185, label: '8 h 55', scan: 'Sans détection', consistent: true, tx: '41015' }
  ];
  W.bkQuarantine = (el, opts = {}, solve = () => {}) => {
    const cutoff = -90, rpo = 120;
    let selected = 'A', isolated = false, preserved = false, tested = false;
    const scanned = new Set();
    board(el, solve, done => {
      const p = points.find(x => x.id === selected);
      return `<h3>Fenêtre propre du guichet</h3>
        <p>Rupture à midi. Le premier indice crédible est à 10 h 30 et la perte admissible vaut deux heures. Le rapprochement du guichet attend le dernier billet confirmé n° 41183.</p>
        ${facts(fact('Borne de perte', '10 h 00 incluse'), fact('Limite d’investigation', '10 h 30 exclue'), fact('Cible', isolated ? 'Enclave' : 'À isoler'))}
        ${tiles(...points.map(x => tile('Image ' + x.id, x.label, x.id === selected, 'pick:' + x.id, scanned.has(x.id) ? x.scan : 'Analyse à lancer')))}
        <section class="bk-game-work"><h4>Image ${esc(p.id)} sélectionnée</h4>
        ${facts(fact('Analyse', scanned.has(p.id) ? p.scan : 'En attente'), fact('Recette', tested ? 'Billet ' + p.tx : 'En attente'), fact('Point A', preserved ? 'Préservé' : 'À préserver'))}
        <div class="bk-game-actions">
        ${button('Analyser la sélection', 'scan')}
        ${button(preserved ? 'Image A préservée' : 'Préserver l’image A', 'hold', preserved ? 'disabled' : '')}
        ${button(isolated ? 'Enclave active' : 'Isoler l’enclave', 'isolate', isolated ? 'disabled' : '')}
        ${button('Restaurer et contrôler le billet', 'test')}
        ${button(done ? 'Reprise autorisée' : 'Soumettre le candidat', 'approve', done ? 'disabled' : '')}
        </div></section>`;
    }, action => {
      const p = points.find(x => x.id === selected);
      if (action.startsWith('pick:')) { selected = action.slice(5); tested = false; return {}; }
      if (action === 'scan') {
        scanned.add(p.id);
        return { ok: p.scan !== 'Alerte', message: p.scan === 'Alerte' ? 'Un signal impose la quarantaine. Préserve l’image pour l’investigation.' : 'Aucun signal détecté sur cette analyse. Compare encore la capture à la chronologie.' };
      }
      if (action === 'hold') { preserved = true; return { ok: true, message: 'Image récente réservée à l’investigation.' }; }
      if (action === 'isolate') { isolated = true; return { ok: true, message: 'La cible de recette n’a aucune route vers la production.' }; }
      if (!isolated) return { message: 'Prépare la cible isolée avant de manipuler les données restaurées.' };
      if (!scanned.has(p.id) || p.scan === 'Alerte') return { message: 'La sélection doit être analysée et sans alerte avant d’être admise.' };
      if (p.time >= cutoff) return { message: 'La copie est postérieure au premier indice. L’absence de signal sur un scanner ne change pas sa date.' };
      if (p.time < -rpo) return { message: 'Cette copie dépasse la perte admissible. Il faudrait une décision explicite pour prendre cette solution dégradée.' };
      if (!p.consistent) return { message: 'La base ne retrouve pas un journal exploitable. Cherche un autre point et conserve l’écart de cohérence.' };
      if (action === 'test') {
        tested = p.tx === '41183';
        return { ok: tested, message: 'Billet ' + p.tx + ' rapproché avec le reçu conservé hors du siège.' };
      }
      if (!preserved || !scanned.has('A')) return { message: 'Il manque le traitement de l’image récente. Analyse-la puis garde-la comme preuve de la chronologie.' };
      if (!tested) return { message: 'Restaure et rapproche le dernier billet avant de proposer la remise en service.' };
      return { done: true, message: 'Image C retenue. La capture précède l’indice, le RPO est respecté et le reçu du billet confirme la cohérence.' };
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);

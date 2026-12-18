(function (G) {
'use strict';

const { esc } = G.GAMEKIT;
const button = (label, action, id, disabled = false) => '<button type="button" class="zt-game-button" data-zt-game="' +
  esc(action) + '" data-zt-item="' + esc(id) + '"' + (disabled ? ' disabled' : '') + '>' + esc(label) + '</button>';
const feedback = messages => '<ul class="zt-game-feedback-list">' + messages.map(message =>
  '<li>' + esc(message) + '</li>').join('') + '</ul>';

function mount(el, body, solve) {
  el.innerHTML = '<div class="zt-game"><div class="zt-game-board">' + body +
    '</div><div class="zt-game-feedback" role="status" aria-live="polite"></div></div>';
  const board = el.querySelector('.zt-game-board');
  const status = el.querySelector('.zt-game-feedback');
  let done = false;
  return {
    board,
    respond(messages, success) {
      status.dataset.outcome = success ? 'success' : 'hint';
      status.innerHTML = feedback(messages);
      if (success && !done) {
        done = true;
        solve();
      }
    },
    clear() {
      status.innerHTML = '';
      delete status.dataset.outcome;
    }
  };
}

const chain = [
  { id: 'station', name: 'Poste de Léa', why: 'Le sujet initie la connexion depuis son poste.' },
  { id: 'pep', name: 'PEP à Paris', why: 'Le point d’application décide si le flux peut passer selon l’instruction reçue.' },
  { id: 'connector', name: 'Connecteur Stade', why: 'Le connecteur joint l’origine sur le réseau privé.' },
  { id: 'origin', name: 'tickets01.aurora.local', why: 'L’origine traite la requête métier.' },
  { id: 'pdp', name: 'PDP', why: 'Le PDP commande le PEP sur le plan de contrôle.' },
  { id: 'directory', name: 'Fournisseur d’identité', why: 'Le fournisseur fournit une preuve d’identité au plan de contrôle.' }
];
const chainById = id => chain.find(part => part.id === id);
const dataRoute = ['station', 'pep', 'connector', 'origin'];

G.GAMES.ztPath = (el, opts = {}, solve = () => {}) => {
  const list = [];
  let control = '';
  const ui = mount(el, '', solve);
  const names = ['Départ', 'Contrôle du chemin', 'Réseau privé', 'Ressource'];
  const candidates = ['connector', 'origin', 'directory', 'station', 'pdp', 'pep'];
  function draw(focus) {
    ui.board.innerHTML = '<p>Compose quatre étapes du trajet de la requête de Léa. Indique ensuite quel composant commande le PEP.</p>' +
      '<ol class="zt-game-path">' + names.map((slot, index) => {
        const part = chainById(list[index]);
        return '<li><span>' + esc(slot) + '</span>' +
          (part ? button(part.name + ' · retirer', 'remove', String(index)) : '<b>Étape à choisir</b>') + '</li>';
      }).join('') + '</ol><div class="zt-game-actions">' + candidates.map(key =>
        button(chainById(key).name, 'append', key, list.includes(key) || list.length === names.length)).join('') +
      '</div><label class="zt-game-field"><span>Source de l’instruction au PEP</span><select name="controller">' +
      '<option value="">Choisir un composant</option>' + ['origin', 'directory', 'pdp'].map(id =>
        '<option value="' + id + '"' + (id === control ? ' selected' : '') + '>' + esc(chainById(id).name) + '</option>'
      ).join('') + '</select></label>' + button('Vérifier le trajet', 'verify', '', list.length !== names.length || !control);
    if (focus === 'controller') ui.board.querySelector('select').focus();
    if (focus === 'append') (ui.board.querySelector('[data-zt-game="append"]:enabled') ??
      ui.board.querySelector('select')).focus();
  }
  ui.board.addEventListener('change', event => {
    control = event.target.value;
    ui.clear();
    draw('controller');
  });
  ui.board.addEventListener('click', event => {
    const target = event.target.closest('[data-zt-game]');
    if (!target) return;
    const { ztGame: action, ztItem: key } = target.dataset;
    if (action === 'append') list.push(key);
    if (action === 'remove') list.splice(Number(key), 1);
    if (action !== 'verify') {
      ui.clear();
      draw('append');
      return;
    }
    const error = dataRoute.findIndex((part, index) => part !== list[index]);
    if (error !== -1) {
      ui.respond([names[error] + ' : ' + chainById(dataRoute[error]).why,
        'Tu as placé « ' + chainById(list[error]).name + ' ». ' + chainById(list[error]).why], false);
    } else if (control !== 'pdp') {
      ui.respond(['Le trajet est correct.', chainById(control).why, chainById('pdp').why], false);
    } else ui.respond(['La requête passe du poste au PEP, puis au connecteur et à l’origine.',
      'Le PDP commande le PEP sur un chemin logique de contrôle distinct.'], true);
  });
  draw();
};

const flows = [
  {
    id: 'private', title: 'Billetterie privée', need: 'Autoriser une application à un groupe avec posture conforme.',
    expected: 'ztna', feedback: 'ZTNA évalue cette relation entre le sujet et une ressource publiée. Le filtre Web ne porte pas la règle de groupe de cette application.'
  },
  {
    id: 'browse', title: 'Catégorie interdite', need: 'Bloquer la visite d’une catégorie Web avant d’analyser le contenu.',
    expected: 'swg', feedback: 'Le SWG peut prendre une décision de catégorie avec les informations disponibles sur la destination. L’analyse d’un document intervient plus tard.'
  },
  {
    id: 'cloud', title: 'Service approuvé', need: 'Repérer l’usage d’un service cloud non approuvé.',
    expected: 'casb', feedback: 'Le CASB gouverne l’usage des services cloud. Le même contrôle peut devoir reconnaître une instance ou un locataire, selon l’intégration.'
  },
  {
    id: 'upload', title: 'Envoi restreint', need: 'Bloquer un transfert vers un dépôt selon la classe du contenu.',
    expected: 'dlp', feedback: 'La DLP applique ici une règle fondée sur la classe du contenu. Sans visibilité sur ce contenu, le résultat relève d’un autre signal de politique.'
  },
  {
    id: 'branch', title: 'Boutique', need: 'Sélectionner un lien intersite selon l’état des chemins.',
    expected: 'sdwan', feedback: 'Le SD-WAN choisit le chemin réseau selon les conditions mesurées. Le SSE porte les contrôles de sécurité appliqués au trafic.'
  }
];
const controls = { swg: 'SWG', casb: 'CASB', ztna: 'ZTNA', dlp: 'DLP', sdwan: 'SD-WAN' };

G.GAMES.ztControls = (el, opts = {}, solve = () => {}) => {
  const ui = mount(el, '<p>Pour chaque exigence, choisis le contrôle qui porte la décision principale.</p>' +
    '<div class="zt-game-controls">' + flows.map(flow => '<label class="zt-game-control"><b>' + esc(flow.title) +
      '</b><span>' + esc(flow.need) + '</span><select name="' + flow.id + '"><option value="">Choisir</option>' +
      Object.entries(controls).map(([id, name]) => '<option value="' + id + '">' + name + '</option>').join('') +
      '</select></label>').join('') + '</div>' + button('Vérifier les contrôles', 'verify', ''), solve);
  ui.board.addEventListener('change', () => ui.clear());
  ui.board.querySelector('button').addEventListener('click', () => {
    const answers = flows.map(flow => ({ flow, answer: ui.board.querySelector('[name="' + flow.id + '"]').value }));
    const wrong = answers.filter(({ flow, answer }) => flow.expected !== answer);
    if (!wrong.length) {
      ui.respond(['Les quatre contrôles SSE couvrent les exigences de sécurité. Le SD-WAN porte le choix du lien.',
        'Les capacités peuvent cohabiter dans un service SASE, avec des preuves distinctes pour leur recette.'], true);
      return;
    }
    ui.respond(wrong.map(({ flow, answer }) => flow.title + ' : ' + (answer ? controls[answer] + ' a été sélectionné. ' :
      'Aucun contrôle sélectionné. ') + flow.feedback), false);
  });
};

G.GAMES.ztWindow = (el, opts = {}, solve = () => {}) => {
  const times = [0, 3, 5, 8, 10, 12, 15, 20];
  const options = (values, defaultValue) => values.map(value => '<option value="' + value + '"' +
    (value === defaultValue ? ' selected' : '') + '>' + value + ' min</option>').join('');
  const ui = mount(el, '<p>Ondalis commence à la minute 3 et peut devoir se reconnecter à la minute 8. Son contrat expire à la minute 12. ' +
    'Un accès à Maintenance exige le MFA et dure au plus 10 minutes.</p>' +
    '<div class="zt-game-options">' +
    '<label class="zt-game-field"><span>Fin ferme de l’habilitation</span><select name="end">' + options(times, 20) + '</select></label>' +
    '<label class="zt-game-field"><span>Durée maximale d’une session</span><select name="ttl">' + options(times.slice(1), 15) + '</select></label>' +
    '<label class="zt-game-check"><input type="checkbox" name="mfa">Exiger MFA</label>' +
    '</div><ol class="zt-game-timeline"></ol>' + button('Vérifier la fenêtre', 'verify', ''), solve);
  const read = () => {
    const value = name => Number(ui.board.querySelector('[name="' + name + '"]').value);
    const end = value('end');
    const ttl = value('ttl');
    const mfa = ui.board.querySelector('[name="mfa"]').checked;
    return { end, ttl, mfa };
  };
  function render() {
    const { end, ttl, mfa } = read();
    const timeline = ui.board.querySelector('.zt-game-timeline');
    timeline.innerHTML = [3, 8, 12, 14].map(minute => {
      const open = minute < end;
      const closes = Math.min(end, minute + ttl);
      return '<li><b>Minute ' + minute + '</b><span>' + (open ?
        (mfa ? 'MFA exigée · session au plus jusqu’à la minute ' : 'Connexion sans MFA · session au plus jusqu’à la minute ') + closes :
        'Nouvelle session refusée par échéance') + '</span></li>';
    }).join('');
  }
  ui.board.addEventListener('change', () => { ui.clear(); render(); });
  ui.board.querySelector('button').addEventListener('click', () => {
    const { end, ttl, mfa } = read();
    const issues = [];
    if (end < 12) issues.push('Une fin trop tôt écourte l’intervention. La minute 12 est la borne contractuelle.');
    if (end > 12) issues.push('Une habilitation plus longue permet une nouvelle connexion après l’intervention.');
    if (ttl > 10) issues.push('La durée maximale d’une session ne doit pas dépasser 10 minutes, même si la fin de droit peut couper plus tôt.');
    if (!mfa) issues.push('La règle exige une preuve MFA. Active ce contrôle avant l’ouverture.');
    ui.respond(issues.length ? issues : ['L’habilitation couvre l’intervention et son expiration arrête les nouvelles demandes.',
      'La durée maximale borne les ouvertures individuelles et le MFA renforce la preuve d’identité.'], issues.length === 0);
  });
  render();
};

const tlsDestinations = [
  { id: 'espace', title: 'Espace projets · Travail', expected: 'inspect', reason: 'Le service professionnel approuvé est dans le périmètre Travail.' },
  { id: 'coffre', title: 'Coffre épinglé · Travail', expected: 'timed', reason: 'L’épinglage nécessite une exception ciblée, bornée et validée avec le propriétaire.' },
  { id: 'depot', title: 'Dépôt externe · Partage', expected: 'inspect', reason: 'L’inspection est requise pour évaluer la classe de contenu sur ce chemin.' },
  { id: 'mutuelle', title: 'Mutuelle · Santé', expected: 'privacy', reason: 'La confidentialité du trafic Santé est une contrainte du périmètre Aurora.' },
  { id: 'annuaire', title: 'Annuaire · Inconnu', expected: 'block', reason: 'La catégorie Inconnu est bloquée en amont par le SWG dans ce ticket.' }
];
const choices = { inspect: 'Inspecter', timed: 'Exception datée', privacy: 'Exclure de l’inspection', block: 'Bloquer la catégorie' };

G.GAMES.ztTls = (el, opts = {}, solve = () => {}) => {
  const ui = mount(el, '<p>Aurora exige l’inspection de Travail et Partage, un coffre fonctionnel pendant une heure, ' +
    'un accès Santé sans déchiffrement et un blocage de la catégorie Inconnu.</p><div class="zt-game-controls">' +
    tlsDestinations.map(item => '<label class="zt-game-control"><span>' + esc(item.title) + '</span><select name="' + item.id +
      '"><option value="">Sélectionner</option>' + Object.entries(choices).map(([value, name]) =>
        '<option value="' + value + '">' + name + '</option>').join('') + '</select></label>').join('') + '</div>' +
    '<label class="zt-game-check"><input type="checkbox" name="protect">Appliquer la DLP sur l’envoi restreint inspecté vers un dépôt non approuvé</label>' +
    button('Tester le périmètre', 'verify', ''), solve);
  ui.board.addEventListener('change', () => ui.clear());
  ui.board.querySelector('button').addEventListener('click', () => {
    const failures = tlsDestinations.flatMap(item => {
      const actual = ui.board.querySelector('select[name="' + item.id + '"]').value;
      if (actual === item.expected) return [];
      const effect = actual === 'inspect' && item.id === 'coffre' ? 'Le coffre rejetterait le certificat présenté. ' :
        actual === 'inspect' && item.id === 'mutuelle' ? 'Le mandataire verrait le contenu Santé. ' : '';
      return [item.title + ' : ' + effect + item.reason];
    });
    if (!ui.board.querySelector('[name="protect"]').checked) failures.push('L’inspection rend le contenu visible. Applique une règle DLP pour effectivement bloquer l’envoi restreint.');
    ui.respond(failures.length ? failures : ['L’envoi restreint vers le dépôt est inspecté et bloqué.',
      'Le coffre passe par une dérogation temporaire et la mutuelle reste hors déchiffrement.'], failures.length === 0);
  });
};
const segmentFlows = [
  { id: 'db', title: 'Billetterie → tickets-db · TCP 5432', allow: true, why: 'Le frontal initie la connexion vers la base : c’est la dépendance du parcours de vente.' },
  { id: 'mon', title: 'Billetterie → mon01 · TCP 443', allow: true, why: 'La supervision est une dépendance légitime : la couper créerait une régression silencieuse.' },
  { id: 'back', title: 'tickets-db → Billetterie · TCP 5432', allow: false, why: 'Les réponses de la base passent déjà grâce au suivi d’état. Ouvrir ce sens laisserait la base initier des connexions.' },
  { id: 'maint', title: 'Maintenance → tickets-db · TCP 5432', allow: false, why: 'Le portail Maintenance n’a plus besoin de la base : c’est la dérogation historique à retirer.' },
  { id: 'lea', title: 'Poste de Léa → tickets-db · TCP 5432', allow: false, why: 'Léa passe par l’application publiée via le ZTNA. Son poste n’a aucune raison de joindre la base directement.' }
];

G.GAMES.ztSegment = (el, opts = {}, solve = () => {}) => {
  const ui = mount(el, '<p>Refus par défaut : seuls les flux autorisés ici passeront. La source est celui qui <b>initie</b> la connexion, ' +
    'le port est celui du service de destination.</p><div class="zt-game-controls">' + segmentFlows.map(flow =>
      '<label class="zt-game-control"><b>' + esc(flow.title) + '</b><select name="' + flow.id + '"><option value="">Choisir</option>' +
      '<option value="allow">Autoriser</option><option value="deny">Refuser</option></select></label>').join('') + '</div>' +
    button('Vérifier la politique', 'verify', ''), solve);
  ui.board.addEventListener('change', () => ui.clear());
  ui.board.querySelector('[data-zt-game="verify"]').addEventListener('click', () => {
    const wrong = segmentFlows.filter(flow => {
      const value = ui.board.querySelector('select[name="' + flow.id + '"]').value;
      return value !== (flow.allow ? 'allow' : 'deny');
    });
    ui.respond(wrong.length ? wrong.map(flow => flow.title + ' : ' + flow.why) :
      ['Deux flux autorisés, orientés de l’initiateur vers le service : la base et la supervision.',
        'Tout le reste tombe sous le refus par défaut, y compris le sens retour, couvert par le suivi d’état.'], wrong.length === 0);
  });
};
})(typeof window !== 'undefined' ? window : globalThis);

(function (G) {
'use strict';
const kit = G.GAMEKIT;
const {esc} = kit;
function act(label, id, pressed) {
 return '<button type="button" class="ic-gamebutton" data-choice="' + esc(id) + '"' +
  (pressed == null ? '' : ' aria-pressed="' + pressed + '"') + '>' + esc(label) + '</button>';
}
const field = (label, value) => '<div class="ic-gamefield"><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong></div>';
const feedback = (msg, tone) => '<p class="ic-gamefeedback ic-' + tone + '" role="status" aria-live="polite">' + esc(msg) + '</p>';
function board(el, heading, intro, paint, choose, solve) {
 let won = false;
 let message = '';
 let tone = 'info';
 const root = document.createElement('section');
 root.className = 'ic-root ic-game';
 el.replaceChildren(root);
 function render(focus) {
  root.innerHTML = '<header class="ic-gamehead"><h3>' + esc(heading) + '</h3><p>' + esc(intro) + '</p></header>' +
   '<div class="ic-gamebody">' + paint(won) + '</div>' + feedback(message, tone);
  if (focus) {
   const buttons = [...root.querySelectorAll('button[data-choice]:enabled')];
   (buttons.find(b => b.dataset.choice === focus) || buttons[0] || root.querySelector('[role=status]'))?.focus();
  }
 }
 root.addEventListener('click', event => {
  const b = event.target.closest('button[data-choice]');
  if (!b || won) return;
  const outcome = choose(b.dataset.choice);
  message = outcome.message;
  tone = outcome.tone ?? 'info';
  won = !!outcome.win;
  render(b.dataset.choice);
  if (won) {
   const status = root.querySelector('[role=status]');
   status.tabIndex = -1;
   status.focus();
   solve();
  }
 });
 render();
}
G.GAMES.icClocks = (el, opts = {}, solve = () => {}) => {
 const instructions = {
  early: 'Alerte précoce · NIS2',
  detail: 'Notification détaillée · NIS2',
  privacy: 'Notification à la CNIL',
  final: 'Rapport final · NIS2'
 };
 const anchors = {
  important: {title: '08/12 · 08 h 15 UTC', detail: 'Connaissance de l’incident important'},
  breach: {title: '08/12 · 08 h 40 UTC', detail: 'Connaissance de la violation à risque'},
  detailed: {title: '09/12 · 11 h 20 UTC', detail: 'Dépôt de la notification détaillée'},
  first: {title: '08/12 · 07 h 57 UTC', detail: 'Première alerte brute'}
 };
 const limits = {'24': '24 heures', '72': '72 heures', month: 'Un mois calendaire', week: 'Sept jours'};
 const correct = {
  early: ['important', '24', '9 décembre à 08 h 15 UTC'],
  detail: ['important', '72', '11 décembre à 08 h 15 UTC'],
  privacy: ['breach', '72', '11 décembre à 08 h 40 UTC'],
  final: ['detailed', 'month', '9 janvier à 11 h 20 UTC']
 };
 const keys = Object.keys(correct);
 let current = keys[0];
 let anchor = '';
 let limit = '';
 const done = {};
 function paint(won) {
  const receipts = '<dl class="ic-gameledger">' + keys.map(id =>
   '<div><dt>' + esc(instructions[id]) + '</dt><dd>' +
    esc(done[id] || 'À calculer') + '</dd></div>').join('') + '</dl>';
  if (won) return receipts;
  return receipts + '<h4>' + esc(instructions[current]) + '</h4>' +
   '<div class="ic-playgrid"><section><h5>Point de départ</h5>' + Object.entries(anchors).map(([id, a]) =>
    '<div class="ic-playrow">' + act(a.title, 'a/' + id, anchor === id) + '<span>' +
     esc(a.detail) + '</span></div>').join('') + '</section><section><h5>Délai applicable</h5>' +
    '<div class="ic-gameactions">' + Object.entries(limits).map(([id, title]) =>
     act(title, 'l/' + id, limit === id)).join('') + '</div></section></div>' +
    '<div class="ic-gameactions">' + act('Contrôler la ligne', 'check') + '</div>';
 }
 function choose(id) {
  if (id.startsWith('a/')) { anchor = id.slice(2); return {message: 'Point de départ sélectionné.'}; }
  if (id.startsWith('l/')) { limit = id.slice(2); return {message: 'Délai sélectionné.'}; }
  const [expectedAnchor, expectedLimit, end] = correct[current];
  if (!anchor || !limit) return {message: 'Choisis un point de départ et une durée.', tone: 'warn'};
  if (anchor !== expectedAnchor) return {message:
   current === 'final' ? 'Le rapport final part du dépôt de la notification détaillée.' :
   current === 'privacy' ? 'La connaissance de la violation fixe l’horloge de la CNIL.' :
   'L’horloge NIS2 part de la connaissance de l’incident important.', tone: 'bad'};
  if (limit !== expectedLimit) return {message:
   current === 'final' ? 'Le rapport final se calcule en mois calendaire.' :
   'Vérifie le délai plafond associé à cette transmission. Il reste nécessaire d’agir sans retard injustifié.', tone: 'bad'};
  done[current] = end;
  current = keys.find(k => !done[k]);
  anchor = '';
  limit = '';
  return {message: 'Échéance calculée : ' + end + '.', tone: 'ok', win: !current};
 }
 board(el, 'Les horloges de dépôt', 'Associe chaque transmission à son fait générateur et à son délai plafond. Tous les horaires sont en UTC.', paint, choose, solve);
};
G.GAMES.icSeal = (el, opts = {}, solve = () => {}) => {
 const work = [
  {id: 'volatile', name: 'Relever les processus et les connexions', why: 'Le maintien de l’alimentation protège ici la première observation volatile.'},
  {id: 'logs', name: 'Exporter le journal brut avec sa fenêtre', why: 'Le journal est copié avec sa provenance. La rotation justifie de le collecter maintenant.'},
  {id: 'verify', name: 'Recalculer les SHA-256 du lot', why: 'Le gardien relit les objets et vérifie leur concordance avec le manifeste attendu.'},
  {id: 'transfer', name: 'Transférer au coffre avec reçu', why: 'La remise identifie le détenteur, l’heure, le motif et les condensats.'},
  {id: 'copy', name: 'Délivrer une copie de travail vérifiée', why: 'L’analyste reçoit une copie concordante et le coffre garde les originaux.'}
 ];
 const order = ['copy', 'logs', 'transfer', 'volatile', 'verify'];
 let seq = [];
 function paint(won) {
  const stages = seq.length ? '<ol class="ic-gameorder">' + seq.map(id =>
   '<li>' + esc(work.find(s => s.id === id).name) + '</li>').join('') + '</ol>' :
   '<p>Aucune étape placée.</p>';
  return '<div class="ic-playgrid"><section><h4>Chaîne construite</h4>' + stages + '</section>' +
   (won ? '' : '<section><h4>Étapes disponibles</h4><div class="ic-gameactions">' +
    order.filter(id => !seq.includes(id)).map(id => act(work.find(s => s.id === id).name, id)).join('') +
    '</div></section>') + '</div>' + (won ? '' : '<div class="ic-gameactions">' +
     (seq.length ? act('Retirer la dernière étape', 'undo') : '') + act('Vérifier la chaîne', 'check') + '</div>');
 }
 function choose(id) {
  if (id === 'undo') {
   seq = seq.slice(0, -1);
   return {message: 'Dernière étape retirée.'};
  }
  if (id !== 'check') {
   seq.push(id);
   return {message: 'Étape ajoutée à la chaîne.'};
  }
  const wrong = work.findIndex((stage, i) => stage.id !== seq[i]);
  if (wrong >= 0) return {message: 'Reprends à l’étape ' + (wrong + 1) + '. ' + work[wrong].why, tone: 'bad'};
  return {message: 'Chaîne vérifiée : collecte, intégrité, remise et analyse sur copie sont traçables.', tone: 'ok', win: true};
 }
 board(el, 'Chaîne de garde', 'Le flux a été suspendu en amont et le mandat couvre web01. Assemble les étapes jusqu’à la copie d’analyse.', paint, choose, solve);
};
G.GAMES.icPaths = (el, opts = {}, solve = () => {}) => {
 const links = [
  {id: 'e', name: 'Sortie du lot T42', from: 'web01', to: 'Destination distante'},
  {id: 't', name: 'Validation du billet', from: 'Guichet', to: 'web01'},
  {id: 'm', name: 'Gestion de poste01', from: 'Bastion', to: 'Agent EDR'},
  {id: 'l', name: 'Accès utilisateur du poste', from: 'poste01', to: 'Réseau applicatif'}
 ];
 const policies = {
  e: ['e'], l: ['l'], all: ['e', 't', 'm', 'l'],
  export: ['S']
 };
 let chosen = new Set();
 let tests = new Set();
 function blocked(id) { return [...chosen].some(k => policies[k].includes(id)); }
 function prerequisite() {
  if (blocked('m')) return 'Le canal EDR est coupé. La collecte et la confirmation de quarantaine deviennent indisponibles.';
  if (blocked('t')) return 'La validation des billets est coupée. Le repli ciblé doit laisser ce chemin disponible.';
  if (!blocked('e')) return 'La sortie de lot reste accessible depuis le frontal.';
  if (!blocked('l')) return 'L’accès utilisateur du poste reste ouvert.';
  if (!chosen.has('export')) return 'La session existante demeure valide. Révoque-la côté fournisseur et côté application.';
  return '';
 }
 function paint(won) {
  return '<div class="ic-gameflow">' + links.map(x =>
   '<div class="ic-routecard"><h4>' + esc(x.name) + '</h4><p>' + esc(x.from) +
   ' <span aria-hidden="true">→</span> ' + esc(x.to) + '</p>' +
   field('État', blocked(x.id) ? 'Voie fermée' : 'Voie disponible') + '</div>').join('') +
   '</div>' + field('Session d’export', chosen.has('export') ? 'Révoquée' : 'Active') + (won ? '' :
   '<div class="ic-playgrid"><section><h4>Mesures applicables</h4><div class="ic-gameactions">' +
   act('Suspendre la sortie d’export', 'e', chosen.has('e')) +
   act('Mettre l’accès utilisateur en quarantaine', 'l', chosen.has('l')) +
   act('Couper l’ensemble du segment', 'all', chosen.has('all')) +
   act('Révoquer la session d’export', 'export', chosen.has('export')) +
   '</div></section><section><h4>Recette</h4><div class="ic-gameactions">' +
   act(tests.has('deny') ? 'Lot vide refusé ✓' : 'Demander un lot vide', 'deny') +
   act(tests.has('allow') ? 'Billet validé ✓' : 'Présenter un billet témoin', 'allow') +
   '</div></section></div>');
 }
 function choose(id) {
  if (Object.hasOwn(policies, id)) {
   if (chosen.has(id)) chosen.delete(id); else chosen.add(id);
   tests = new Set();
   return {message: 'Mesure modifiée. Rejoue la recette après le changement.'};
  }
  const problem = prerequisite();
  if (problem) return {message: problem, tone: 'bad'};
  tests.add(id);
  const win = tests.has('deny') && tests.has('allow');
  return {message: win ? 'Les deux résultats convergent : lot rejeté, billet accepté et géré.' :
   id === 'deny' ? 'Le lot vide est rejeté et l’agent reste joignable.' :
   'Le billet témoin est validé et sa trace est disponible.', tone: 'ok', win};
 }
 board(el, 'Confinement par flux', 'Bloque la sortie et l’accès utilisateur à risque. Préserve l’agent et les entrées, puis joue les deux sondes.', paint, choose, solve);
};
G.GAMES.icHandover = (el, opts = {}, solve = () => {}) => {
 const cards = {
  proxy: {text: '08 h 07 UTC · le proxy enregistre T42 vers 192.0.2.44', type: 'fact', why: 'Un système identifié fournit un constat daté.'},
  owner: {text: 'Le propriétaire suppose que la file locale a rejoué un lot', type: 'hypothesis', why: 'Le rejeu reste une explication à vérifier.'},
  review: {text: 'Karim confirme la pause puis demande une revue à 08 h 35', type: 'decision', why: 'Un décideur a arbitré la mesure et son horizon.'},
  gap: {text: 'Télémétrie du poste indisponible entre 08 h 10 et 08 h 13', type: 'limit', why: 'La fenêtre aveugle borne la portée des conclusions.'},
  clock: {text: 'J004 · lire 08 h 07 UTC. L’heure brute était 09 h 07 CET', type: 'correction', why: 'Le rectificatif cite la ligne et préserve sa valeur brute.'},
  confirm: {text: 'Léa recueille à 08 h 32 l’accusé de quarantaine de poste01', type: 'fact', why: 'Un résultat observable appuie l’exécution.'}
 };
 const buckets = {
  fact: 'Faits sourcés', hypothesis: 'Hypothèses ouvertes', decision: 'Décisions à reprendre',
  limit: 'Limites de visibilité', correction: 'Corrections appendues'
 };
 let current = '';
 let mapped = {};
 function paint(won) {
  const available = Object.entries(cards).filter(([id]) => !Object.hasOwn(mapped, id));
  return (won ? '' : '<h4>Écritures à reprendre</h4><div class="ic-gameactions">' +
   available.map(([id, c]) => act(c.text, 'card/' + id, current === id)).join('') +
   '</div>') + '<div class="ic-buckets">' + Object.entries(buckets).map(([id, label]) => {
    const entries = Object.entries(mapped).filter(([, type]) => type === id);
    return '<section><h4>' + esc(label) + '</h4>' + (entries.length ? '<ul>' +
     entries.map(([line]) => '<li>' + esc(cards[line].text) + '</li>').join('') + '</ul>' :
     '<p>Aucune écriture classée.</p>') + (won ? '' : act('Affecter à cette rubrique', 'bucket/' + id)) + '</section>';
   }).join('') + '</div>' + (won ? '' : act('Reprendre le classement', 'reset'));
 }
 function choose(action) {
  const [kind, id] = action.split('/');
  if (action === 'reset') { mapped = {}; current = ''; return {message: 'Classement réinitialisé.'}; }
  if (kind === 'card') { current = id; return {message: 'Choisis la rubrique pour la ligne sélectionnée.'}; }
  if (!current) return {message: 'Sélectionne d’abord une écriture.', tone: 'warn'};
  const card = cards[current];
  if (card.type !== id) return {message: card.why + ' Revois la rubrique.', tone: 'bad'};
  mapped[current] = id;
  current = '';
  return {message: card.why, tone: 'ok', win: Object.keys(mapped).length === Object.keys(cards).length};
 }
 board(el, 'Relève lisible', 'Classe les écritures selon ce que la prochaine garde peut en conclure et en reprendre.', paint, choose, solve);
};
})(typeof window !== 'undefined' ? window : globalThis);

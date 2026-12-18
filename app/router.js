/* Uptime — coquille (rail, barre mobile) + routage par hash simple (#home, #c-vpn, #p-vpn-c3, #m-vpn-vpn-1…). */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
U.views = U.views || {};

const NAV = [
  ['home', 'Aujourd\'hui', 'today'], ['roadmap', 'Parcours', 'route'], ['review', 'Mémoire', 'memory'], ['codex', 'Codex', 'codex'], ['profile', 'Profil', 'profile'],
];
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');

function shellHTML() {
  return `<a class="u-skip btn go" href="#u-main">Aller au contenu</a>
  <header class="u-topbar"><a href="#home" class="u-brand" aria-label="Uptime, accueil">${U.logo()}<span class="u-word">uptime</span></a><span class="u-tb-stats"></span><button type="button" class="u-tb-search" aria-label="Rechercher">${U.icon('search')}</button></header>
  <div class="u-shell${U.account && U.account.active() ? ' has-acct' : ''}"><aside class="u-rail" aria-label="Navigation principale"></aside>${U.account ? U.account.shellBar() : ''}<main class="u-main" id="u-main" tabindex="-1"></main></div>
  <nav class="u-tabbar" aria-label="Navigation"></nav>`;
}
function navKey() { const h = (location.hash.slice(1) || 'home'); if (h.startsWith('c-')) return 'roadmap'; if (h.startsWith('review-')) return 'review'; return h; }
function rail() {
  const P = U.store.P, r = U.store.rankInfo(), due = M.dueCount(), st = U.store.streakNow(), k = navKey();
  const links = NAV.map(([id, label, ic]) => `<a href="#${id}" class="${k === id ? 'on' : ''}" ${k === id ? 'aria-current="page"' : ''}>${U.icon(ic)}<span>${label}</span>${id === 'review' && due ? `<i class="bdg" aria-label="${due} cartes dues">${due}</i>` : ''}</a>`).join('');
  U.$('.u-rail').innerHTML = `<a href="#home" class="u-brand" aria-label="Uptime, accueil">${U.logo()}<span class="u-word">uptime<small>Parcours responsable d'infra</small></span></a>
    <button type="button" class="u-searchbtn" data-search>${U.icon('search')}<span>Rechercher</span><kbd>${isMac ? '⌘' : 'Ctrl'}</kbd><kbd>K</kbd></button>
    <nav class="u-nav">${links}</nav>
    <div class="u-railfoot">${U.account ? U.account.railHTML() : ''}<div class="u-rf-rank"><b>${esc(r.name)}</b><span>${U.num(P.xp)} XP</span></div><div class="u-bar" title="${r.next ? `Prochain rang : ${esc(r.next)} à ${U.num(r.nextAt)} XP` : 'Rang maximal'}"><i style="width:${(r.frac * 100).toFixed(1)}%"></i></div>
    <div class="u-rf-row"><span class="u-flame ${st ? '' : 'dead'}">${U.icon('flame')}</span><b>${st}</b><span>${st > 1 ? 'jours de série' : 'jour de série'}</span>${U.fsBtn('u-snd')}<button type="button" class="u-snd" data-snd aria-pressed="${P.set.snd !== false}" aria-label="${P.set.snd !== false ? 'Couper le son' : 'Activer le son'}">${U.icon(P.set.snd !== false ? 'sound' : 'mute')}</button></div></div>`;
  U.$('.u-tabbar').innerHTML = NAV.map(([id, label, ic]) => `<a href="#${id}" class="${k === id ? 'on' : ''}" ${k === id ? 'aria-current="page"' : ''}>${U.icon(ic)}<span>${label}</span>${id === 'review' && due ? `<i class="bdg">${due}</i>` : ''}</a>`).join('');
  U.$('.u-tb-stats').innerHTML = `<span class="u-flame ${st ? '' : 'dead'}">${U.icon('flame')}</span><b>${st}</b><span class="u-tb-xp">${U.icon('bolt')}<b>${U.num(P.xp)}</b></span>`;
  if (U.account && U.account.active()) U.account.boot();
}
U.shell = { refresh: () => { try { rail(); } catch (e) { console.warn(e); } } };

function applySettings() {
  const P = U.store.P;
  if (['light', 'dark'].includes(P.set.theme)) document.documentElement.dataset.theme = P.set.theme;
  else delete document.documentElement.dataset.theme;
  document.documentElement.classList.toggle('u-still', P.set.anim === false);
}
U.applySettings = applySettings;
// Apparence : '' = suit le système (défaut), 'light' ou 'dark'. Réglage d'affichage propre à l'appareil, gardé à part
// de la progression (clé « uptime-theme ») et appliqué dès le chargement par index.html. Sans argument : valeur actuelle.
U.theme = v => {
  const root = document.documentElement;
  if (v === undefined) { const t = root.getAttribute('data-theme'); return t === 'light' || t === 'dark' ? t : ''; }
  if (v === 'light' || v === 'dark') root.setAttribute('data-theme', v); else { v = ''; root.removeAttribute('data-theme'); }
  try { if (v) localStorage.setItem('uptime-theme', v); else localStorage.removeItem('uptime-theme'); } catch (e) { /* stockage indisponible : le choix vaut pour la visite */ }
  return v;
};

// ------------------------------------------------------------ routage
function parse(h) {
  if (!h || h === 'home') return { v: 'home' };
  if (['roadmap', 'review', 'codex', 'profile'].includes(h)) return { v: h };
  let m;
  if ((m = /^review-([a-z0-9]+)$/.exec(h))) return { v: 'review', cid: m[1] };
  if ((m = /^c-([a-z0-9]+)$/.exec(h))) return { v: 'course', cid: m[1] };
  if ((m = /^p-([a-z0-9]+)-([a-z0-9-]+)$/.exec(h))) return { v: 'player', cid: m[1], chid: m[2] };
  if ((m = /^m-([a-z0-9]+)-([a-z0-9-]+)$/.exec(h))) return { v: 'mission', cid: m[1], lid: m[2] };
  return { v: 'home' };
}
let current = null;
function route() {
  U.leave();
  applySettings();
  const h = location.hash.slice(1);
  const r = parse(h); current = r;
  const focus = r.v === 'player' || r.v === 'mission';
  document.body.classList.toggle('u-focus', focus);
  document.body.dataset.view = r.v;
  U.loader.activate(r.cid); // seule la feuille de style du cours affiché s'applique
  const main = U.$('#u-main');
  main.className = 'u-main v-' + r.v;
  rail();
  const view = U.views[r.v];
  try { view ? view(main, r) : (main.innerHTML = ''); }
  catch (e) { console.error(e); main.innerHTML = `<div class="u-page"><div class="u-empty"><h3>Cette page n'a pas pu s'afficher.</h3><p>${esc(e.message)}</p><a class="btn" href="#home">Revenir à l'accueil</a></div></div>`; }
  if (!focus) G.scrollTo(0, 0);
}
U.route = route;
U.currentRoute = () => current;
U.on('route', route);
// Rafraîchissements globaux
U.on('xp', () => U.shell.refresh());
U.on('cards', () => U.shell.refresh());
U.on('account', () => U.shell.refresh());

// ------------------------------------------------------------ démarrage
function boot() {
  const root = U.$('#u-root');
  root.innerHTML = shellHTML();
  document.addEventListener('click', e => {
    if (e.target.closest('.u-skip')) {
      e.preventDefault();
      U.$('#u-main').focus();
      G.scrollTo(0, 0);
      return;
    }
    if (e.target.closest('[data-search]') || e.target.closest('.u-tb-search')) { e.preventDefault(); U.search && U.search.open(); }
    const cp = e.target.closest('.copy');
    if (cp && cp.parentElement) { const pre = cp.parentElement.querySelector('pre'); if (pre) U.copy(pre.textContent).then(ok => { cp.textContent = ok ? 'Copié' : 'Échec'; setTimeout(() => { cp.textContent = 'Copier'; }, 1600); }); }
    if (e.target.closest('[data-fs]')) { U.fs.toggle(); return; }
    const s = e.target.closest('[data-snd]');
    if (s) { const P = U.store.P; P.set.snd = P.set.snd === false; U.store.save(); rail(); if (P.set.snd) U.sfx.tap(); }
  });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); U.search && U.search.open(); return; }
    // « ? » hors saisie : aide des raccourcis
    if (e.key === '?' && !e.target.closest('input,textarea,select,[contenteditable=true]') && !document.querySelector('.u-modal,.u-welcome')) {
      e.preventDefault();
      const row = (k, t) => `<li><span>${k.map(x => `<kbd>${x}</kbd>`).join('')}</span>${t}</li>`;
      U.dialog({ title: 'Raccourcis clavier', ok: 'Fermer', cancel: '', wide: true, body: `<div class="u-keys"><div><h3>Partout</h3><ul>${row([isMac ? '⌘' : 'Ctrl', 'K'], 'Rechercher')}${row(['?'], 'Cette aide')}</ul><h3>Lecture d'un chapitre</h3><ul>${row(['Entrée'], 'Continuer')}${row(['→'], 'Écran suivant')}${row(['←'], 'Écran précédent')}${row(['1', '…', '9'], 'Répondre à une question')}${row(['Échap'], 'Fermer le plan')}</ul></div>
        <div><h3>Terminal de mission</h3><ul>${row(['Tab'], 'Compléter la commande')}${row(['?'], 'Aide contextuelle')}${row(['↑', '↓'], 'Historique')}${row(['Ctrl', 'Z'], 'Sortir du mode configuration')}${row(['Ctrl', 'C'], 'Annuler')}${row(['Ctrl', 'L'], 'Effacer l\'écran')}</ul><h3>Mémoire</h3><ul>${row(['Espace'], 'Retourner la carte')}${row(['1', '2', '3', '4'], 'À revoir, difficile, bien, facile')}</ul></div></div>` });
    }
  });
  // Transitions de vue : View Transitions API si disponible (fondu-glissé), sinon animation CSS d'entrée.
  // Pas de transition pour entrer / sortir des vues plein écran (chapitre, mission) ni sous reduced-motion.
  G.addEventListener('hashchange', () => {
    const next = parse(location.hash.slice(1)), full = v => v === 'player' || v === 'mission';
    const soft = !U.reduced() && current && !full(next.v) && !full(current.v) && !document.querySelector('.u-modal,.u-welcome,.u-rankup');
    if (soft && document.startViewTransition) { try { document.startViewTransition(() => route()); return; } catch (e) { /* repli */ } }
    route();
    if (soft) { const pg = U.$('#u-main > .u-page'); if (pg) pg.classList.add('u-enter'); }
  });
  route();
  if (!U.store.P.onboarded && U.welcome) U.welcome();
  // Les résumés viennent de index-meta.js ; chaque cours se charge à son ouverture. Préchargement léger :
  // le cours en cours de l'apprenant, seulement si la page d'arrivée n'ouvre pas déjà un cours.
  // Quand un cours chargé modifie son résumé, rafraîchir les vues qui en dépendent.
  setTimeout(() => { if (!(current && current.cid)) U.loader.preload(M.currentCourse()); }, 60);
  U.on('courses-idle', d => {
    rail();
    if (!d || !d.changed || !current || document.querySelector('.u-modal')) return;
    if (!['home', 'roadmap', 'codex', 'profile', 'review', 'course'].includes(current.v)) return;
    if (U.views.busy && U.views.busy()) return;
    const y = G.scrollY; route(); G.scrollTo(0, y);
  });
}
U.boot = boot;
})(window);

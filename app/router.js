/* Uptime — coquille (rail, barre mobile) + routage par hash simple (#home, #c-vpn, #p-vpn-c3, #m-vpn-vpn-1…). */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
U.views = U.views || {};

const NAV = [
  ['home', 'Aujourd\'hui', 'today'], ['roadmap', 'Parcours', 'route'], ['review', 'Mémoire', 'memory'], ['codex', 'Codex', 'codex'], ['profile', 'Profil', 'profile'],
];
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');

// ------------------------------------------------------------ fond « trame réseau »
// Grille de points sur un calque fixe, halo qui suit le pointeur, paquets lumineux qui circulent en suivant la grille.
// Tout est animé par translation et opacité (composées par la carte graphique) : rien n'est redessiné.
const bgHTML = () => '<div class="u-bg" aria-hidden="true"><span class="u-bg-spot"></span><span class="u-bg-dots"></span><i></i><i></i><i></i></div>';
// Paquets : chacun suit un trajet tiré au hasard le long des lignes de la grille (pas de 24 px), avec des virages
// à angle droit, puis en reprend un autre. Trajet calculé une fois par passage (quelques nombres), puis confié à
// une animation de transform : la carte graphique déplace le paquet, le processeur ne travaille plus.
const CELL = 24, SPEED = 170; // px par seconde
function packetPath() {
  const W = G.innerWidth, H = G.innerHeight, nx = Math.ceil(W / CELL), ny = Math.ceil(H / CELL);
  const rnd = n => Math.floor(Math.random() * n), at = k => 12 + k * CELL;
  // départ juste hors de l'écran, sur un bord tiré au hasard, en direction de l'intérieur
  const side = rnd(4); let x, y, dir;
  if (side === 0) { x = -2; y = 2 + rnd(ny - 4); dir = 0; } else if (side === 1) { x = nx + 1; y = 2 + rnd(ny - 4); dir = 2; }
  else if (side === 2) { x = 2 + rnd(nx - 4); y = -2; dir = 1; } else { x = 2 + rnd(nx - 4); y = ny + 1; dir = 3; }
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]], pts = [[x, y, dir]];
  for (let seg = 0; seg < 7; seg++) {
    const len = seg === 0 ? 5 + rnd(10) : 3 + rnd(9);
    x += D[dir][0] * len; y += D[dir][1] * len; pts.push([x, y, dir]);
    if (x < -2 || y < -2 || x > nx + 1 || y > ny + 1) break; // sorti de l'écran : trajet fini
    // virage à gauche ou à droite (jamais demi-tour), le plus souvent vers le centre de l'écran pour rester visible
    const L = (dir + 3) % 4, R = (dir + 1) % 4, cx = nx / 2, cy = ny / 2;
    const toward = d => (D[d][0] * (cx - x) + D[d][1] * (cy - y));
    dir = Math.random() < .75 ? (toward(L) > toward(R) ? L : R) : (Math.random() < .5 ? L : R);
  }
  // dernier segment : continue tout droit jusqu'à sortir de l'écran
  const last = pts[pts.length - 1], [dx, dy] = D[last[2]];
  if (!(last[0] < -2 || last[1] < -2 || last[0] > nx + 1 || last[1] > ny + 1)) {
    const k = Math.max(dx > 0 ? nx + 2 - last[0] : dx < 0 ? last[0] + 3 : 0, dy > 0 ? ny + 2 - last[1] : dy < 0 ? last[1] + 3 : 0);
    pts.push([last[0] + dx * k, last[1] + dy * k, last[2]]);
  }
  // images clés : à vitesse constante ; à chaque virage, rotation rapide sur place (angle cumulé, sans saut)
  let dist = 0, ang = pts[0][2] * 90; const raw = [{ d: 0, x: at(pts[0][0]), y: at(pts[0][1]), a: ang }];
  for (let k = 1; k < pts.length; k++) {
    const [px, py] = pts[k - 1], [qx, qy] = pts[k];
    if (k > 1) { const want = pts[k][2] * 90; let delta = ((want - ang) % 360 + 540) % 360 - 180; ang += delta; raw.push({ d: dist + 6, x: at(px), y: at(py), a: ang }); dist += 6; }
    dist += (Math.abs(qx - px) + Math.abs(qy - py)) * CELL;
    raw.push({ d: dist, x: at(qx), y: at(qy), a: ang });
  }
  const kf = raw.map((r, k) => ({ offset: r.d / dist, transform: `translate3d(${r.x}px,${r.y}px,0) rotate(${r.a}deg)`, opacity: k === 0 || k === raw.length - 1 ? 0 : 1 }));
  // fondu court à l'entrée et à la sortie
  if (kf.length > 2) { kf[1].opacity = 1; }
  return { kf, ms: dist / SPEED * 1000 };
}
function runPacket(el, delay) {
  if (U.reduced()) return;
  const { kf, ms } = packetPath();
  const a = el.animate(kf, { duration: ms, delay, easing: 'linear', fill: 'both' });
  a.onfinish = () => runPacket(el, 1500 + Math.random() * 5000);
}
function bgInit() {
  U.$$('.u-bg>i').forEach((el, k) => runPacket(el, 600 + k * 2600));
  // halo du projecteur : suit le pointeur souris, une seule écriture par image ; rien sur écran tactile
  if (!G.matchMedia || !G.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
  let raf = 0, px = 0, py = 0;
  document.addEventListener('pointermove', e => {
    px = e.clientX; py = e.clientY; if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; const s = U.$('.u-bg-spot'); if (s) s.style.transform = `translate3d(${px - 300}px,${py - 300}px,0)`; });
  }, { passive: true });
}
function shellHTML() {
  return `<header class="u-topbar"><a href="#home" class="u-brand" aria-label="Uptime, accueil">${U.logo()}<span class="u-word">uptime</span></a><span class="u-tb-stats"></span><button type="button" class="u-tb-search" aria-label="Rechercher">${U.icon('search')}</button></header>
  <div class="u-shell${U.account && U.account.active() ? ' has-acct' : ''}">${bgHTML()}<aside class="u-rail" aria-label="Navigation principale"></aside>${U.account ? U.account.shellBar() : ''}<main class="u-main" id="u-main" tabindex="-1"></main></div>
  <nav class="u-tabbar" aria-label="Navigation"></nav>`;
}
function navKey() { const h = (location.hash.slice(1) || 'home'); if (h.startsWith('c-')) return 'roadmap'; return h; }
// Barre latérale flottante : dépliée (libellés) ou repliée (icônes seules, info-bulles et sous-menu en volet).
// Repliée par choix (mémorisé sur l'appareil) ou d'office sous 1000 px de large.
const RAIL_KEY = 'uptime-rail', narrowMQ = G.matchMedia ? G.matchMedia('(max-width:1000px)') : { matches: false };
let railMin = false, subOpen = null, meOpen = false;
try { railMin = localStorage.getItem(RAIL_KEY) === 'min'; } catch (e) { /* stockage indisponible */ }
const railIsMin = () => railMin || narrowMQ.matches;
function applyRail() {
  const sh = U.$('.u-shell'); if (!sh) return;
  sh.classList.toggle('rail-min', railIsMin());
  const t = U.$('[data-rail-tog]');
  if (t) { t.setAttribute('aria-expanded', String(!railIsMin())); t.setAttribute('aria-label', railIsMin() ? 'Déplier le menu' : 'Replier le menu'); t.title = t.getAttribute('aria-label'); }
}
function railSub() {
  // Sous-menu de « Parcours » : les cours commencés (et pas terminés), sinon le cours conseillé
  const ready = U.catalog.courses.filter(c => c.status === 'ready');
  let list = ready.filter(c => M.courseStarted(c.id) && !M.courseDone(c.id)).slice(0, 4);
  if (!list.length) { const c = M.course(M.currentCourse()); if (c) list = [c]; }
  return list;
}
function rail() {
  const P = U.store.P, CAT = U.catalog, r = U.store.rankInfo(), due = M.dueCount(), st = U.store.streakNow(), k = navKey();
  const h = location.hash.slice(1), curC = (/^c-([a-z0-9]+)$/.exec(h) || [])[1];
  const sub = railSub(), open = subOpen == null ? (k === 'roadmap') : subOpen;
  const item = (id, label, ic) => {
    const on = k === id, bdg = id === 'review' && due ? `<i class="bdg" aria-label="${due} cartes dues">${due}</i>` : '';
    const a = `<a href="#${id}" class="u-nav-a ${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''} data-tip="${esc(label)}">${U.icon(ic)}<span class="u-rl-t">${label}</span>${bdg}</a>`;
    if (id !== 'roadmap' || !sub.length) return a;
    return `<div class="u-nav-g ${open ? 'open' : ''} ${on ? 'on' : ''}"><div class="u-nav-row">${a.replace(' data-tip="Parcours"', '')}<button type="button" class="u-nav-x" data-rail-sub aria-expanded="${open}" aria-label="${open ? 'Masquer' : 'Afficher'} les cours en cours">${U.icon('chevron')}</button></div>
      <div class="u-nav-sub"><div class="u-nav-subin" role="group" aria-label="Cours en cours"><span class="u-nav-subh">Cours en cours</span>${sub.map(c => `<a href="#c-${c.id}" class="${curC === c.id ? 'on' : ''}" ${curC === c.id ? 'aria-current="page"' : ''}><span>${esc(c.title)}</span><small class="u-num">${U.pct(M.courseFrac(c.id))}</small></a>`).join('')}</div></div></div>`;
  };
  const doms = CAT.domains.map(d => {
    const cs = CAT.courses.filter(c => c.dom === d.id), f = M.domainFrac(d.id);
    const stt = cs.some(c => M.courseDone(c.id)) ? 'up' : cs.some(c => M.courseStarted(c.id)) ? 'run' : 'off';
    const lbl = `${d.short} · ${stt === 'off' ? 'pas commencé' : U.pct(f, f > 0 && f < .1 ? 1 : 0)}`;
    return `<a href="#roadmap" class="u-rl-dom u-h" style="--h:${d.hue}" data-dom="${d.id}" data-tip="${esc(lbl)}" aria-label="${esc(lbl)}"><span class="u-rl-di">${U.domIcon(d.id)}<i class="${stt}"></i></span><span class="u-rl-t">${esc(d.short)}</span><small class="u-rl-t u-num">${stt === 'off' ? '' : U.pct(f, f > 0 && f < .1 ? 1 : 0)}</small></a>`;
  }).join('');
  const name = P.name || 'Invité', ini = esc((P.name || 'U').trim().charAt(0).toUpperCase());
  U.$('.u-rail').innerHTML = `<div class="u-rl-top"><a href="#home" class="u-brand" aria-label="Uptime, accueil">${U.logo()}<span class="u-word u-rl-t">uptime<small>Parcours responsable d'infra</small></span></a>
    <button type="button" class="u-rl-tog" data-rail-tog>${U.icon('chevron')}</button></div>
    <button type="button" class="u-searchbtn" data-search data-tip="Rechercher" aria-label="Rechercher">${U.icon('search')}<span class="u-rl-t">Rechercher</span><span class="u-rl-k u-rl-t"><kbd>${isMac ? '⌘' : 'Ctrl'}</kbd><kbd>K</kbd></span></button>
    <div class="u-rl-scroll">
      <p class="u-rl-sec">Menu</p>
      <nav class="u-nav" aria-label="Pages">${NAV.map(([id, label, ic]) => item(id, label, ic)).join('')}</nav>
      <hr class="u-rl-hr">
      <p class="u-rl-sec">Domaines</p>
      <div class="u-rl-doms">${doms}</div>
    </div>
    <div class="u-rl-me ${meOpen ? 'open' : ''}">
      <div class="u-rl-pop" id="u-rl-pop" ${meOpen ? '' : 'hidden'}>${U.account ? U.account.railHTML() : ''}<div class="u-rf-rank"><b>${esc(r.name)}</b><span>${U.num(P.xp)} XP</span></div><div class="u-bar" title="${r.next ? `Prochain rang : ${esc(r.next)} à ${U.num(r.nextAt)} XP` : 'Rang maximal'}"><i style="width:${(r.frac * 100).toFixed(1)}%"></i></div>
        <small class="u-rl-next">${r.next ? `${esc(r.next)} à ${U.num(r.nextAt)} XP` : 'Rang maximal atteint'}</small>
        <div class="u-rf-row"><span class="u-flame ${st ? '' : 'dead'}">${U.icon('flame')}</span><b>${st}</b><span>${st > 1 ? 'jours de série' : 'jour de série'}</span>${U.fsBtn('u-snd')}<button type="button" class="u-snd" data-snd aria-pressed="${P.set.snd !== false}" aria-label="${P.set.snd !== false ? 'Couper le son' : 'Activer le son'}">${U.icon(P.set.snd !== false ? 'sound' : 'mute')}</button></div>
        <a href="#profile" class="u-rl-prof">${U.icon('profile')}Voir le profil</a></div>
      <button type="button" class="u-rl-card" data-rail-me aria-expanded="${meOpen}" aria-controls="u-rl-pop" aria-label="${esc(name)}, ${esc(r.name)} : progression et réglages"><span class="u-rl-av">${ini}</span><span class="u-rl-id u-rl-t"><b>${esc(name)}</b><small>${esc(r.name)}</small></span><span class="u-rl-chev u-rl-t">${U.icon('chevron')}</span></button>
    </div>`;
  applyRail();
  U.$('.u-tabbar').innerHTML = NAV.map(([id, label, ic]) => `<a href="#${id}" class="${k === id ? 'on' : ''}" ${k === id ? 'aria-current="page"' : ''}>${U.icon(ic)}<span>${label}</span>${id === 'review' && due ? `<i class="bdg">${due}</i>` : ''}</a>`).join('');
  U.$('.u-tb-stats').innerHTML = `<span class="u-flame ${st ? '' : 'dead'}">${U.icon('flame')}</span><b>${st}</b><span class="u-tb-xp">${U.icon('bolt')}<b>${U.num(P.xp)}</b></span>`;
  if (U.account && U.account.active()) U.account.boot();
}
// Repli / dépliage fluide (technique FLIP) : la colonne de la page change une seule fois, puis le contenu
// glisse de son ancienne position à la nouvelle par une simple translation (gérée par la carte graphique).
// Seule la carte de la barre anime sa largeur ; les flous de verre de la page sont coupés pendant le mouvement.
let railAnim = null;
function toggleRailAnimated() {
  const sh = U.$('.u-shell'), movers = [U.$('#u-main'), U.$('#u-acctbar')].filter(x => x && !x.hidden);
  if (!sh || U.reduced() || !sh.animate) { applyRail(); return; }
  if (railAnim) railAnim.forEach(a => a.cancel());
  const before = movers.map(m => m.getBoundingClientRect().left);
  sh.classList.add('rail-anim');
  applyRail();
  const opts = { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' };
  railAnim = movers.map((m, i) => m.animate([{ transform: `translateX(${before[i] - m.getBoundingClientRect().left}px)` }, { transform: 'translateX(0)' }], opts));
  const done = railAnim;
  Promise.all(done.map(a => a.finished.catch(() => null))).then(() => { if (railAnim === done) { railAnim = null; sh.classList.remove('rail-anim'); } });
}
function railEvents() {
  const setMe = v => { meOpen = v; const me = U.$('.u-rl-me'); if (!me) return; me.classList.toggle('open', v); U.$('#u-rl-pop').hidden = !v; U.$('[data-rail-me]').setAttribute('aria-expanded', String(v)); };
  document.addEventListener('click', e => {
    if (e.target.closest('[data-rail-tog]')) {
      railMin = !railMin; try { localStorage.setItem(RAIL_KEY, railMin ? 'min' : 'max'); } catch (er) { /* rien */ }
      toggleRailAnimated(); return;
    }
    const sb = e.target.closest('[data-rail-sub]');
    if (sb) { const g = sb.closest('.u-nav-g'); subOpen = !g.classList.contains('open'); g.classList.toggle('open', subOpen); sb.setAttribute('aria-expanded', String(subOpen)); sb.setAttribute('aria-label', `${subOpen ? 'Masquer' : 'Afficher'} les cours en cours`); return; }
    if (e.target.closest('[data-rail-me]')) { setMe(!meOpen); return; }
    if (meOpen && !e.target.closest('.u-rl-pop')) setMe(false);
    const d = e.target.closest('.u-rail [data-dom]');
    if (d) { U.roadmapFilter = d.dataset.dom; if (location.hash === '#roadmap') { e.preventDefault(); route(); } }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && meOpen) { setMe(false); const b = U.$('[data-rail-me]'); if (b) b.focus(); } });
  if (narrowMQ.addEventListener) narrowMQ.addEventListener('change', applyRail);
  // pas d'animation au premier affichage : la transition de largeur ne s'active qu'ensuite
  requestAnimationFrame(() => requestAnimationFrame(() => { const sh = U.$('.u-shell'); if (sh) sh.classList.add('rail-ready'); }));
}
U.shell = { refresh: () => { try { rail(); } catch (e) { console.warn(e); } } };

function applySettings() {
  const P = U.store.P;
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
  if ((m = /^c-([a-z0-9]+)$/.exec(h))) return { v: 'course', cid: m[1] };
  if ((m = /^p-([a-z0-9]+)-([a-z0-9-]+)$/.exec(h))) return { v: 'player', cid: m[1], chid: m[2] };
  if ((m = /^m-([a-z0-9]+)-([a-z0-9-]+)$/.exec(h))) return { v: 'mission', cid: m[1], lid: m[2] };
  return { v: 'home' };
}
let current = null;
function route() {
  U.leave();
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
  applySettings();
  railEvents();
  bgInit();
  document.addEventListener('click', e => {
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

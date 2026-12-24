/* Uptime — composants partagés entre les vues (cartes de cours, barres d'uptime, en-têtes). */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
const ui = U.ui = {};

// Barre d'uptime : items = [{c:'y'|'p'|'h'|'a'|'', t:'titre'}]
ui.ticks = (items, { grow = false, h, cls = '', label = '' } = {}) =>
  `<div class="u-ticks ${grow && !U.reduced() ? 'grow' : ''} ${cls}" ${h ? `style="--th:${h}px"` : ''} role="img" aria-label="${esc(label)}">${items.map((x, i) => `<i class="${x.c || ''}" ${x.t ? `title="${esc(x.t)}"` : ''} ${grow ? `style="animation-delay:${(i * 18)}ms"` : ''}></i>`).join('')}</div>`;

// Traits par chapitre d'un cours
ui.chapterTicks = (cid, opt = {}) => {
  const m = M.meta(cid); if (!m) return '';
  return ui.ticks(m.ch.map(ch => { const f = M.chFrac(cid, ch); return { c: f >= 1 ? 'y' : f > 0 ? 'p' : '', t: `${ch.name} · ${ch.title}` }; }), { ...opt, label: `${M.chDoneCount(cid)} chapitres terminés sur ${m.ch.length}` });
};

ui.statusOf = cid => { const c = M.course(cid); if (!c || c.status !== 'ready') return 'soon'; if (M.courseDone(cid)) return 'done'; if (M.courseStarted(cid)) return 'run'; return 'ready'; };
ui.statusChip = st => st === 'done' ? `<span class="u-chip sig">${U.icon('check')}Terminé</span>` : st === 'run' ? `<span class="u-chip sig">En cours</span>` : st === 'soon' ? `<span class="u-chip">${U.icon('lock')}Bientôt</span>` : `<span class="u-chip">Jouable</span>`;

// Carte de cours (parcours, accueil)
ui.courseCard = (c, { compact = false } = {}) => {
  const d = M.dom(c.dom), st = ui.statusOf(c.id), m = M.meta(c.id), f = M.courseFrac(c.id);
  const inner = `<div class="u-cc-top"><span class="u-cc-dom">${U.domIcon(c.dom)}<span>${esc(d.short)}</span></span>${st === 'soon' ? `<span class="u-cc-lock">${U.icon('lock')}<span>Bientôt</span></span>` : U.ring(f, 34, 3.5, '', st === 'done' ? U.icon('check') : '')}</div>
    <h3>${esc(c.title)}</h3><p>${esc(c.sub)}</p>
    ${st !== 'soon' ? `<div class="u-cc-foot">${m ? ui.chapterTicks(c.id, { h: 16 }) : ''}<span class="u-cc-meta">${m ? `${m.ch.length} chapitres · ${m.labs.length} missions` : U.loader.state(c.id) === 'error' ? 'Contenu indisponible pour l\'instant' : U.loader.state(c.id) === 'deferred' ? 'Ouvre le cours pour charger son contenu' : 'Chargement du contenu…'}</span></div>` : ''}`;
  return st === 'soon'
    ? `<div class="u-cc u-h soon ${compact ? 'compact' : ''}" style="--h:${d.hue}" data-dom="${c.dom}" aria-label="${esc(c.title)} : bientôt disponible">${inner}</div>`
    : `<a class="u-cc u-h ${st} ${compact ? 'compact' : ''}" style="--h:${d.hue}" data-dom="${c.dom}" href="#c-${c.id}">${inner}</a>`;
};

// Petit compteur animé (respecte reduced-motion)
ui.countUp = (el, to, fmt = v => U.num(v), ms = 900) => {
  if (!el) return; if (U.reduced()) { el.textContent = fmt(to); return; }
  const t0 = performance.now(); const st = t => { const k = Math.min(1, (t - t0) / ms); const e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1 && el.isConnected) requestAnimationFrame(st); }; requestAnimationFrame(st);
};

// Attente d'un cours avant d'afficher une vue qui en a besoin
// Écran « verrouillé » : ce chapitre ou cette mission s'ouvre après l'étape précédente
ui.lockPage = (main, cid, title, lk) => {
  const M = U.model, go = lk.kind === 'lab' ? `#m-${cid}-${lk.lab.id}` : `#p-${cid}-${lk.ch.id}`;
  main.innerHTML = `<div class="u-page"><div class="u-empty u-lockpage"><span class="u-lock-ic">${U.icon('lock')}</span><h3>${U.esc(title)} n'est pas encore ouvert${/^La /.test(title) ? 'e' : ''}.</h3><p>${U.esc(M.lockText(cid, lk))} Chaque étape s'ouvre quand la précédente est réussie.</p>
    <div class="u-lock-act"><a class="btn go" href="${go}">${U.icon('play')}${lk.kind === 'lab' ? 'Aller à la mission ' + lk.lab.n : 'Aller au chapitre'}</a><a class="btn ghost" href="#c-${cid}">Retour au cours</a></div></div></div>`;
};
// Page qui rassemble les cours : le parcours, la certification du cours ou le BTS
ui.upLink = c => M.isDiploma(M.track(c.track)) ? ['#bts', 'Voir le BTS SIO SISR'] : c.track ? ['#cert-' + c.track, 'Voir la certification'] : ['#roadmap', 'Voir le parcours'];
ui.withCourse = (main, cid, f) => {
  const c = M.course(cid);
  if (!c) { main.innerHTML = `<div class="u-page"><div class="u-empty"><h3>Ce cours n'existe pas.</h3><a class="btn" href="#roadmap">Voir le parcours</a></div></div>`; return; }
  const [upHref, upText] = ui.upLink(c);
  if (c.status !== 'ready') { main.innerHTML = `<div class="u-page"><div class="u-empty"><h3>${esc(c.title)} arrive bientôt.</h3><p>Ce cours est prévu dans ${M.isDiploma(M.track(c.track)) ? 'la préparation au BTS SIO SISR' : c.track ? 'cette certification' : 'le parcours'} mais n'est pas encore jouable.</p><a class="btn" href="${upHref}">${upText}</a></div></div>`; return; }
  const reg = U.reg[cid];
  if (reg) { f(reg); return; }
  main.innerHTML = `<div class="u-loading"><div class="u-ticks"><i></i><i></i><i></i><i></i><i></i><i></i></div><p>Chargement de ${esc(c.title)}…</p></div>`;
  const tok = location.hash;
  U.loader.load(cid).then(r => {
    if (location.hash !== tok) return;
    if (!r) { main.innerHTML = `<div class="u-page"><div class="u-empty"><h3>${esc(c.title)} n'a pas pu se charger.</h3><p>Les fichiers du cours sont introuvables ou contiennent une erreur. Recharge la page pour réessayer.</p><a class="btn" href="${upHref}">${upText}</a></div></div>`; return; }
    f(r);
  });
};

// Libellés de scène
ui.SCENE = { say: ['Exposé', 'say'], quiz: ['Question', 'quiz'], game: ['Mini-jeu', 'game'], mission: ['Mission', 'mission'], recap: ['Récap', 'recap'], explore: ['Exploration', 'explore'] };
})(window);

/* ------------------------------------------------------------ illustrations génératives (SVG inline, sans image distante)
   U.art.pattern(dom, seed) : motif propre au domaine, déterministe (même cours = même dessin).
   U.art.flame(on) : flamme de série dessinée. U.art.emblem(i) : insigne de rang. */
(function (G) {
'use strict';
const U = G.Uptime;
const A = U.art = {};
const rng = seed => { let h = 2166136261; String(seed).split('').forEach(c => { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }); let a = h >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
A.rng = rng;
const f1 = v => v.toFixed(1);

// Points répartis sur une grille irrégulière (zone droite plus dense)
function scatter(R, W, H, cols, rows, jit) {
  const pts = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = (i + .5) / cols * W + (R() - .5) * W / cols * jit, y = (j + .5) / rows * H + (R() - .5) * H / rows * jit;
    pts.push([x, y]);
  }
  return pts;
}
function near(pts, k) {
  const e = new Set(), out = [];
  pts.forEach((p, i) => { pts.map((q, j) => [j, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2]).filter(x => x[0] !== i).sort((a, b) => a[1] - b[1]).slice(0, k).forEach(([j]) => { const key = i < j ? i + '-' + j : j + '-' + i; if (!e.has(key)) { e.add(key); out.push([p, pts[j]]); } }); });
  return out;
}
const DRAW = {
  // Réseau : topologie (routeurs, liens, paquets qui circulent)
  reseau(R, W, H) {
    const pts = scatter(R, W, H, 7, 4, .8); const ed = near(pts, 2);
    let s = ed.map(([a, b]) => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" class="a-ln"/>`).join('');
    s += ed.filter(() => R() < .28).map(([a, b], i) => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" class="a-pk" pathLength="100" style="animation-delay:${(-R() * 4).toFixed(2)}s;animation-duration:${(2.6 + R() * 2.4).toFixed(2)}s"/>`).join('');
    s += pts.map(p => R() < .32 ? `<g class="a-rt" transform="translate(${f1(p[0])} ${f1(p[1])})"><circle r="11"/><path d="M-5 -2h10l-3-3M5 2H-5l3 3"/></g>` : `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${(2.5 + R() * 2).toFixed(1)}" class="a-nd"/>`).join('');
    return s;
  },
  // Identité : constellation de clés et d'identités reliées
  identite(R, W, H) {
    const pts = scatter(R, W, H, 8, 4, 1.1); let s = '';
    s += near(pts, 2).filter(() => R() < .62).map(([a, b]) => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" class="a-ln"/>`).join('');
    s += pts.map((p, i) => { const r = R(); if (r < .16) return `<g class="a-key" transform="translate(${f1(p[0])} ${f1(p[1])}) rotate(${Math.round(R() * 360)}) scale(1.3)"><circle r="6"/><path d="M6 0h14M15 0v5M19 0v4"/></g>`; if (r < .26) return `<g class="a-idc" transform="translate(${f1(p[0])} ${f1(p[1])})"><circle r="10"/><circle cy="-2.5" r="3"/><path d="M-5 6c1.5-3 8.5-3 10 0"/></g>`; return `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${(1.4 + R() * 2.2).toFixed(1)}" class="a-st" style="animation-delay:${(-R() * 5).toFixed(2)}s"/>`; }).join('');
    return s;
  },
  // Systèmes : baies de serveurs, voyants qui clignotent
  systemes(R, W, H) {
    let s = ''; const racks = 5, rw = W / racks * .62;
    for (let k = 0; k < racks; k++) {
      const x = (k + .5) * W / racks - rw / 2 + (R() - .5) * 20, units = 6 + Math.floor(R() * 4), uh = 16, y0 = H - 18 - units * (uh + 5) + (R() - .5) * 30;
      s += `<rect x="${f1(x - 6)}" y="${f1(y0 - 10)}" width="${f1(rw + 12)}" height="${f1(units * (uh + 5) + 16)}" rx="6" class="a-rack"/>`;
      for (let u = 0; u < units; u++) { const y = y0 + u * (uh + 5); s += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(rw)}" height="${uh}" rx="3" class="a-unit"/><path d="M${f1(x + rw * .42)} ${f1(y + uh / 2)}h${f1(rw * .4)}" class="a-ln"/>`; s += `<circle cx="${f1(x + 9)}" cy="${f1(y + uh / 2)}" r="2.4" class="${R() < .45 ? 'a-led' : 'a-nd'}" style="animation-delay:${(-R() * 3).toFixed(2)}s"/>`; }
    }
    return s;
  },
  // Cloud : régions reliées, nuages en traits fins
  cloud(R, W, H) {
    let s = ''; const cl = [];
    for (let k = 0; k < 5; k++) { const x = (k + .5) * W / 5 + (R() - .5) * 50, y = H * (.25 + R() * .5), sc = .7 + R() * .7; cl.push([x, y]); s += `<path transform="translate(${f1(x)} ${f1(y)}) scale(${sc.toFixed(2)})" d="M-34 14a16 16 0 0 1 2-31.8A22 22 0 0 1 10-24a18 18 0 0 1 24 16 14 14 0 0 1 2 22z" class="a-cl"/>`; }
    for (let k = 0; k < cl.length - 1; k++) { const a = cl[k], b = cl[k + 1]; s += `<path d="M${f1(a[0])},${f1(a[1] + 26)} C${f1(a[0])},${f1(H - 10)} ${f1(b[0])},${f1(H - 10)} ${f1(b[0])},${f1(b[1] + 26)}" class="a-ln a-dash"/>`; }
    for (let k = 0; k < 14; k++) { const x = R() * W, y = R() * H; s += `<rect x="${f1(x)}" y="${f1(y)}" width="7" height="7" rx="2" class="a-sq" style="animation-delay:${(-R() * 4).toFixed(2)}s"/>`; }
    return s;
  },
  // Sécurité : treillis hexagonal, cellules armées, balayage
  securite(R, W, H) {
    let s = ''; const r = 22, hw = r * Math.sqrt(3);
    for (let j = -1; j * r * 1.5 < H + r; j++) for (let i = -1; i * hw < W + hw; i++) {
      const x = i * hw + (j % 2 ? hw / 2 : 0), y = j * r * 1.5; const v = R();
      const pts = Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 6 + k * Math.PI / 3; return `${f1(x + r * .9 * Math.cos(a))},${f1(y + r * .9 * Math.sin(a))}`; }).join(' ');
      s += `<polygon points="${pts}" class="${v < .1 ? 'a-hexon' : v < .55 ? 'a-hex' : 'a-hex2'}"/>`;
      if (v < .05) s += `<path transform="translate(${f1(x)} ${f1(y)}) scale(.55)" d="M0 -14 -11 -9v8c0 7 5 12 11 15 6-3 11-8 11-15v-8z" class="a-sh"/>`;
    }
    s += `<rect x="0" y="0" width="${W}" height="3" class="a-scan"/>`;
    return s;
  },
  // Pilotage : diagramme de Gantt et jalons
  pilotage(R, W, H) {
    let s = ''; const rows = 7;
    for (let k = 0; k <= 8; k++) s += `<path d="M${f1(k * W / 8)} 0V${H}" class="a-grid"/>`;
    for (let j = 0; j < rows; j++) { const y = 22 + j * (H - 40) / rows, x = R() * W * .55, w = W * (.18 + R() * .35); s += `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="14" rx="7" class="a-bar"/><rect x="${f1(x)}" y="${f1(y)}" width="${f1(w * R())}" height="14" rx="7" class="a-barf" style="animation-delay:${(j * .12).toFixed(2)}s"/>`; if (R() < .55) s += `<path transform="translate(${f1(x + w + 16)} ${f1(y + 7)})" d="M0 -7 7 0 0 7 -7 0z" class="a-ms"/>`; }
    return s;
  },
};
A.pattern = (dom, seed, cls = '') => {
  const W = 640, H = 300, R = rng(seed + ':' + dom); const f = DRAW[dom] || DRAW.reseau;
  return `<svg class="u-art a-${dom} ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${f(R, W, H)}</svg>`;
};

// Flamme de série : trois couches, vacille doucement (coupée si reduced-motion)
// trois calques empilés (un par flamme) : chacun s'anime par transform, composé par la carte graphique
A.flame = (on = true, cls = '') => {
  const P = [['o', 'M16 1.5c1.2 6.6 10.6 10.6 10.6 21.2A10.6 10.6 0 0 1 5.4 22.7c0-5 2.6-7.6 4.8-10.6.4 3.4 1.9 5.5 4 6.1C12.8 12.7 13.2 6.7 16 1.5z'],
    ['m', 'M16.4 14.5c.6 3.6 6 5.8 6 11.2a6.4 6.4 0 0 1-12.8 0c0-2.9 1.5-4.4 2.8-6.1.3 2 1.2 3.2 2.4 3.6-.6-3.2-.2-6.1 1.6-8.7z'],
    ['i', 'M16.2 24c.3 1.8 3.1 2.9 3.1 5.6a3.3 3.3 0 0 1-6.6 0c0-1.5.8-2.3 1.5-3.1.1 1 .6 1.6 1.2 1.8-.3-1.6-.1-3 .8-4.3z']];
  return `<span class="u-fl ${on ? '' : 'dead'} ${cls}" aria-hidden="true">${P.map(([k, d]) => `<svg class="u-fl-l${k}" viewBox="0 0 32 40"><path class="u-fl-${k}" d="${d}"/></svg>`).join('')}</span>`;
};

// Insigne de rang : hexagone, chevrons selon le rang, ligne de signal
A.emblem = (i, cls = '') => {
  const hex = (r) => Array.from({ length: 6 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI / 3; return `${f1(60 + r * Math.cos(a))},${f1(60 + r * Math.sin(a))}`; }).join(' ');
  const chev = Array.from({ length: Math.min(6, i) }, (_, k) => `<path d="M44 ${84 - k * 6}l16 -7 16 7" class="u-em-ch" style="animation-delay:${(1 + k * .08).toFixed(2)}s"/>`).join('');
  return `<svg class="u-em ${cls}" viewBox="0 0 120 120" aria-hidden="true"><polygon points="${hex(56)}" class="u-em-o"/><polygon points="${hex(46)}" class="u-em-i"/><path d="M30 54h12l5-13 9 26 6-17 4 4h24" class="u-em-ln" pathLength="1"/>${chev}</svg>`;
};
})(window);

/* ------------------------------------------------------------ récompenses plein écran (montée de rang) */
(function (G) {
'use strict';
const U = G.Uptime;
U.fx = U.fx || {};
U.fx.rank = i => {
  const S = U.store, r = S.RANKS[i]; if (!r) return;
  const old = document.querySelector('.u-rankup'); if (old) old.remove();
  const ov = document.createElement('div'); ov.className = 'u-rankup'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Nouveau rang : ' + r[0]);
  const nx = S.RANKS[i + 1];
  ov.innerHTML = `<div class="u-ru-rays" aria-hidden="true">${Array.from({ length: 18 }, (_, k) => `<i style="--a:${k * 20}deg"></i>`).join('')}</div>
    <div class="u-ru-c"><div class="u-ru-em">${U.art.emblem(i)}</div><small>Nouveau rang · ${i + 1} sur ${S.RANKS.length}</small><h2>${U.esc(r[0])}</h2><p>${U.esc(r[2])}</p>
    <ol class="u-ru-steps" aria-hidden="true">${S.RANKS.map((x, k) => `<li class="${k < i ? 'y' : k === i ? 'on' : ''}"></li>`).join('')}</ol>
    ${nx ? `<p class="u-ru-next">Prochain : <b>${U.esc(nx[0])}</b> à ${U.num(nx[1])} XP</p>` : '<p class="u-ru-next">Rang maximal. L\'infra, c\'est toi.</p>'}
    <button type="button" class="btn big go" data-ok>Continuer${U.icon('arrow')}</button></div>`;
  const prev = document.activeElement;
  let done = false; const close = () => { if (done) return; done = true; ov.classList.add('out'); document.removeEventListener('keydown', kh, true); setTimeout(() => ov.remove(), 380); if (prev && prev.focus && prev.isConnected) prev.focus({ preventScroll: true }); };
  const kh = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); close(); } };
  ov.addEventListener('click', close);
  document.addEventListener('keydown', kh, true);
  document.body.appendChild(ov);
  setTimeout(() => { const b = ov.querySelector('[data-ok]'); if (b) b.focus({ preventScroll: true }); }, 60);
  U.confetti(60);
  setTimeout(close, 6500);
};
})(window);

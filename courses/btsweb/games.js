/* Uptime · Le site de l'organisation — mini-jeux propres au cours. Les vérifications comparent des indices ou des valeurs,
   jamais un libellé affiché (la typographie française ajoute des espaces insécables). */
(function (G) {
'use strict';
const GA = G.GAMES, K = G.GAMEKIT, W = G.WEB, { rounds, fb, esc, shuffle } = K;
const $ = (r, s) => r.querySelector(s);
const chips = (el, act, f) => el.addEventListener('click', e => { const b = e.target.closest(`[data-${act}]`); if (b && !b.disabled) f(b, b.dataset[act]); });

// ------------------------------------------------------------ webnest : ranger les morceaux d'une page dans le bon ordre
GA.webnest = (el, o = {}, solve = () => {}) => {
  const P = o.parts || ['<ul>', '  <li>Mardi</li>', '  <li>Jeudi</li>', '</ul>'], order = shuffle(P.map((_, k) => k)); let put = [], done = false;
  el.innerHTML = `<div class="game bw-g"><div class="bw-g-two"><div><ol class="bw-slots" aria-label="Ta page"></ol></div><div><div class="bw-g-pg" aria-label="Résultat"></div></div></div><div class="bw-chips"></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    $(el, '.bw-slots').innerHTML = P.map((_, k) => `<li class="${put[k] != null ? 'set' : ''} ${done ? 'good' : ''}">${put[k] != null ? `<span>${esc(P[put[k]])}</span>` : `<span class="mut">ligne ${k + 1}</span>`}</li>`).join('');
    $(el, '.bw-chips').innerHTML = done ? '' : order.map(k => `<button type="button" class="chip ${put.includes(k) ? 'gone' : ''}" data-put="${k}" ${put.includes(k) ? 'disabled' : ''}>${esc(P[k].trim())}</button>`).join('') + (put.length ? '<button type="button" class="chip" data-back="1">Retirer la dernière</button>' : '');
    const d = W.html.parse(put.map(k => P[k]).join('\n')), show = n => n.t === 'tx' ? esc(n.v) : n.tag === 'h1' ? `<h5>${n.kids.map(show).join('')}</h5>` : ['ul', 'li', 'p', 'strong', 'em'].includes(n.tag) ? `<${n.tag}>${n.kids.map(show).join('')}</${n.tag}>` : n.kids.map(show).join('');
    $(el, '.bw-g-pg').innerHTML = put.length ? d.root.kids.map(show).join('') || '<span>Rien de visible.</span>' : '<span>La page est vide.</span>';
  };
  chips(el, 'put', (b, v) => { put.push(+v); if (put.length < P.length) { fb(el, true, `${P.length - put.length} ligne${P.length - put.length > 1 ? 's' : ''} à placer.`); draw(); return; }
    // deux ordres sont équivalents si le texte de chaque ligne est le même ou si l'exercice l'admet
    const ok = [P.map((_, k) => k)].concat(o.also || []).some(a => a.every((x, k) => x === put[k])); done = ok; draw();
    if (ok) { fb(el, true, `<b>La page tient debout.</b> ${o.win || ''}`); solve(); } else { const k = put.findIndex((x, i) => x !== i); fb(el, false, `<b>Pas encore.</b> ${o.why || 'Une balise s\'ouvre avant son contenu et se ferme après.'} Regarde à partir de la ligne ${k + 1}.`); el.querySelectorAll('.bw-slots li').forEach((x, i) => { if (i >= k) x.classList.add('bad'); }); } });
  chips(el, 'back', () => { put.pop(); draw(); });
  draw(); fb(el, true, o.intro || 'Clique sur les lignes dans l\'ordre où elles s\'écrivent. Le résultat s\'affiche à droite.');
};

// ------------------------------------------------------------ webcontrast : régler deux couleurs jusqu'à un texte lisible
GA.webcontrast = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || [{ t: 'Vert Aurora sur fond blanc', h: 154, s: 78, l: 60, bg: '#ffffff' }, { t: 'Texte sur fond jaune', h: 44, s: 60, l: 62, bg: '#f2b705' }, { t: 'Texte clair sur fond vert foncé', h: 150, s: 30, l: 35, bg: '#0b5d3b' }]; let k = 0, l = R[0].l;
  const rgb = (h, s, li) => { s /= 100; li /= 100; const f = n => { const q = (n + h / 30) % 12, a = s * Math.min(li, 1 - li); return Math.round(255 * (li - a * Math.max(-1, Math.min(q - 3, 9 - q, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
  el.innerHTML = `<div class="game bw-g"><p class="mut bw-gt"></p><div class="bw-press">Le stade ouvre à 17 h</div><div class="bw-rng"><label for="bw-lum">Clarté du texte</label><input id="bw-lum" type="range" min="0" max="100" step="1"><output></output></div><p><span class="bw-ratio"></span> <span class="mut">contraste, 4,5:1 au minimum</span></p><button type="button" class="btn" data-ok="1">Garder cette couleur</button><div class="gfb" aria-live="polite"></div></div>`;
  const rg = $(el, 'input'), draw = () => { const r = R[k], c = rgb(r.h, r.s, l), x = W.css.contrast(c, r.bg); $(el, '.bw-gt').textContent = `Réglage ${k + 1} sur ${R.length} : ${r.t.toLowerCase()}`; Object.assign($(el, '.bw-press').style, { color: c, background: r.bg }); rg.value = l; $(el, 'output').textContent = l + ' %'; $(el, '.bw-ratio').textContent = String(x).replace('.', ',') + ':1'; return x; };
  rg.addEventListener('input', () => { l = +rg.value; draw(); });
  chips(el, 'ok', b => { const x = draw(); if (x < 4.5) { fb(el, false, `<b>${String(x).replace('.', ',')}:1, trop faible.</b> Éloigne la clarté du texte de celle du fond : plus foncé sur un fond clair, plus clair sur un fond foncé.`); return; }
    if (k < R.length - 1) { k++; l = R[k].l; draw(); fb(el, true, `<b>Lisible.</b> ${String(x).replace('.', ',')}:1. Réglage suivant.`); } else { b.disabled = true; rg.disabled = true; fb(el, true, '<b>Trois textes lisibles.</b> Ce qui compte n\'est pas la teinte, c\'est l\'écart de clarté entre le texte et le fond. Voilà pourquoi le jaune de la charte ne sert jamais à écrire sur du blanc.'); solve(); } });
  draw(); fb(el, true, 'Déplace le curseur jusqu\'à ce que le texte se lise bien, puis garde la couleur.');
};

// ------------------------------------------------------------ webcascade : quelle règle gagne ?
GA.webcascade = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  b.innerHTML = `<div class="bw-g"><p class="pickq">${r.p}</p><pre class="bw-g-code">${esc(r.html)}</pre><div class="bw-bug" style="margin-top:12px">${r.css.map((c, k) => `<button type="button" data-j="${k}"><span>${k + 1}</span><b>${esc(c)}</b></button>`).join('')}</div></div>`;
  // la bonne réponse est calculée par le moteur du cours, pas écrite à la main
  const doc = W.html.parse(r.html), S = W.css.styler(doc, W.css.parse(r.css.join('\n')).rules), win = S.why(W.css.query(doc.root, r.on)[0], 'color')[0], a = win.line - 1;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === a, r.w); });
}, solve, 'Clique sur la règle qui donne sa couleur au texte.');

// ------------------------------------------------------------ webbug : trouver la ligne fautive d'après le message
GA.webbug = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  b.innerHTML = `<div class="bw-g"><p class="pickq">${r.p}</p><pre class="bw-g-code" lang="en">${esc(r.err)}</pre><div class="bw-bug" style="margin-top:12px">${r.code.map((c, k) => `<button type="button" data-j="${k}"><span>${k + 1}</span><b>${esc(c)}</b></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.a, r.w); });
}, solve, 'Lis le message, puis clique sur la ligne à corriger.');

// ------------------------------------------------------------ webevent : brancher un bouton et voir la page réagir
GA.webevent = (el, o = {}, solve = () => {}) => {
  const Q = [{ t: '1. Quel élément surveiller ?', o: ['#prix', '#ajouter', '#panier'], a: 1, w: ['#prix est un texte : on ne clique pas dessus.', '', '#panier est l\'endroit où le résultat s\'affiche.'] }, { t: '2. Quel événement attendre ?', o: ['"click"', '"load"', '"color"'], a: 0, w: ['', 'load se produit une fois, au chargement de la page.', 'color est une propriété CSS, pas un événement.'] }, { t: '3. Que changer dans la page ?', o: ['le textContent de #ajouter', 'la police de #prix', 'le textContent de #panier'], a: 2, w: ['Le nombre s\'afficherait sur le bouton.', 'Le visiteur ne saurait pas combien de places il a.', ''] }];
  const pick = [null, null, null]; let n = 0, wired = false;
  el.innerHTML = `<div class="game bw-g"><div class="bw-g-two"><div class="bw-q3"></div><div><div class="bw-g-pg"><h5>Aurora - Lyon</h5><p id="bw-prix">16 € la place</p><button type="button" class="btn" data-hit="1">Ajouter une place</button><p class="bw-cart">Panier : 0 place</p></div><pre class="bw-g-code" style="margin-top:12px"></pre></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => { $(el, '.bw-q3').innerHTML = Q.map((q, k) => `<p><b>${q.t}</b></p><div class="bw-chips">${q.o.map((x, j) => `<button type="button" class="chip ${pick[k] === j ? 'sel' : ''}" data-c="${k}-${j}" aria-pressed="${pick[k] === j}">${esc(x)}</button>`).join('')}</div>`).join('');
    const v = (k, d) => pick[k] == null ? d : Q[k].o[pick[k]]; $(el, 'pre').textContent = `document.querySelector("${v(0, '…')}")\n  .addEventListener(${v(1, '…')}, function () {\n    places = places + 1;\n    // changer ${v(2, '…')}\n  });`; wired = pick.every((x, k) => x === Q[k].a); };
  el.addEventListener('click', e => { const c = e.target.closest('[data-c]'); if (c) { const [k, j] = c.dataset.c.split('-').map(Number); pick[k] = j; draw(); fb(el, j === Q[k].a, j === Q[k].a ? (wired ? '<b>Tout est branché.</b> Clique maintenant sur « Ajouter une place », dans la page.' : 'Bien. Continue.') : Q[k].w[j]); return; }
    if (e.target.closest('[data-hit]')) { if (!wired) { fb(el, false, '<b>Rien ne se passe.</b> Le navigateur a bien vu le clic, mais aucune fonction ne l\'attend.'); return; } n++; $(el, '.bw-cart').textContent = `Panier : ${n} place${n > 1 ? 's' : ''}`; if (n >= 3) { fb(el, true, '<b>Ça réagit.</b> Un élément surveillé, un événement attendu, un changement dans la page : tout script de page suit ce modèle.'); solve(); } else fb(el, true, `Le clic a appelé la fonction ${n} fois. Clique encore.`); } });
  draw(); fb(el, true, 'Le bouton de la page ne fait rien. Complète les trois choix pour le brancher.');
};

// ------------------------------------------------------------ webwrite : alléger un texte pour l'écran
GA.webwrite = (el, o = {}, solve = () => {}) => {
  const P = o.parts; let gone = new Set(), done = false; const words = s => s.trim().split(/\s+/).length;
  el.innerHTML = `<div class="game bw-g"><div class="bw-g-pg"><h5>${esc(o.title)}</h5><div class="bw-lines"></div></div><p><span class="bw-ratio"></span> <span class="mut">mots. Objectif : ${o.max} au plus, sans perdre une information utile.</span></p><button type="button" class="btn" data-chk="1">Relire</button><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => { $(el, '.bw-lines').innerHTML = P.map((p, k) => `<button type="button" class="bw-ph2" data-ln="${k}" aria-pressed="${gone.has(k)}" style="${gone.has(k) ? 'text-decoration:line-through;color:#5f6b64' : ''}">${esc(p.t)}</button>`).join(''); $(el, '.bw-ratio').textContent = P.reduce((a, p, k) => a + (gone.has(k) ? 0 : words(p.t)), 0); };
  chips(el, 'ln', (b, v) => { if (done) return; const k = +v; gone.has(k) ? gone.delete(k) : gone.add(k); draw(); });
  chips(el, 'chk', b => { const lost = P.findIndex((p, k) => p.keep && gone.has(k)), left = P.findIndex((p, k) => !p.keep && !gone.has(k)); if (lost >= 0) { fb(el, false, `<b>Information perdue.</b> ${P[lost].w}`); return; } if (left >= 0) { fb(el, false, `<b>Encore une phrase inutile.</b> ${P[left].w}`); return; } done = true; b.disabled = true; fb(el, true, '<b>Prêt pour l\'écran.</b> Le lecteur trouve en quelques secondes ce qu\'il est venu chercher. Le reste ne servait qu\'à celui qui écrivait.'); solve(); });
  draw(); fb(el, true, 'Clique sur une phrase pour la rayer. Clique encore pour la garder.');
};

// ------------------------------------------------------------ webserp : écrire un résultat de recherche morceau par morceau
GA.webserp = (el, o = {}, solve = () => {}) => {
  const T = o.titles, D = o.descs; let t = null, d = null;
  el.innerHTML = `<div class="game bw-g"><div class="bw-g-pg"><small>www.aurora-sport.fr › infos-pratiques</small><p class="bw-st1" style="color:#1a4fa3;font-size:19px;margin:4px 0"></p><p class="bw-sd1" style="margin:0;font-size:15px"></p></div><p><b>Le titre</b></p><div class="bw-ts" style="display:grid;gap:8px"></div><p><b>La description</b></p><div class="bw-ds2" style="display:grid;gap:8px"></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => { const cut = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s; $(el, '.bw-st1').textContent = t == null ? 'Titre à choisir' : cut(T[t].t, 65); $(el, '.bw-sd1').textContent = d == null ? 'Description à choisir' : cut(D[d].t, 160);
    const L = (A, k, s) => A.map((x, j) => `<button type="button" class="opt" style="${j === s ? 'border-color:var(--ink)' : ''}" aria-pressed="${j === s}" data-${k}="${j}">${esc(x.t)}</button>`).join(''); $(el, '.bw-ts').innerHTML = L(T, 'tt', t); $(el, '.bw-ds2').innerHTML = L(D, 'dd', d); };
  const judge = x => { if (t != null && d != null && T[t].ok && D[d].ok) { fb(el, true, '<b>On a envie de cliquer.</b> Le titre reprend les mots de la recherche, la description répond déjà un peu et dit ce qu\'on trouvera.'); solve(); } else fb(el, !!x.ok, x.w); };
  chips(el, 'tt', (b, v) => { t = +v; draw(); judge(T[t]); }); chips(el, 'dd', (b, v) => { d = +v; draw(); judge(D[d]); });
  draw(); fb(el, true, 'Choisis un titre et une description pour la page des horaires.');
};
})(typeof window !== 'undefined' ? window : globalThis);

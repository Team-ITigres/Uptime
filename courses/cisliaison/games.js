/* Uptime · Segmenter, relier et communiquer sans fuite (certification CISSP) — mini-jeux propres au cours (contrat : (el, opts, solve)).
   Styles : .lia-g-*. Les réponses se comparent par index ou par calcul, jamais par le texte affiché : la typographie française
   modifie les libellés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, esc = K.esc;
const fb = (el, ok, h) => K.fb(el, ok, h);
const hit = (e, k) => e.target.closest(`[data-${k}]`);
const refocus = (el, s) => { const n = el.querySelector(s); if (n && !n.disabled) n.focus({ preventScroll: true }); };

// ===================================================================== 1. Le plombier : poser des cloisons, puis verser
/* opts : { rounds: [{ q, map: [lignes], n: cloisons, w }] }. Dans le plan : S source, C caisse à protéger, P personne qui doit joindre C,
   # mur du bâtiment, . couloir. Réussir : le colorant n'atteint aucun C, et P atteint encore C. Plusieurs poses conviennent. */
const flood = (map, walls, from) => { const h = map.length, w = map[0].length, seen = new Set(), q = []; map.forEach((r, y) => [...r].forEach((c, x) => { if (c === from) { q.push([x, y]); seen.add(x + ',' + y); } })); const dist = {}; q.forEach(([x, y]) => { dist[x + ',' + y] = 0; }); while (q.length) { const [x, y] = q.shift(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const X = x + a, Y = y + b, k = X + ',' + Y; if (X < 0 || Y < 0 || X >= w || Y >= h || seen.has(k) || walls.has(k) || map[Y][X] === '#') return; seen.add(k); dist[k] = dist[x + ',' + y] + 1; q.push([X, Y]); }); } return dist; };
W.liaPlomb = (el, o = {}, solve = () => {}) => {
  let i = 0, walls = new Set(), wet = null, over = false; const R = o.rounds;
  const cell = c => ({ S: 'Source', C: 'Caisse', P: 'Équipe' })[c] || '';
  const draw = () => {
    const r = R[i], m = r.map, left = r.n - walls.size;
    el.innerHTML = `<div class="game lia-g"><p class="lia-g-in"><b>Plan ${i + 1} sur ${R.length}.</b> ${r.q}</p><div class="lia-g-gr" style="grid-template-columns:repeat(${m[0].length},minmax(0,74px))">${m.map((row, y) => [...row].map((c, x) => { const k = x + ',' + y, w = walls.has(k), d = wet && wet[k] != null; return `<button type="button" data-k="${k}" class="${c === '#' ? 'bat' : w ? 'wall' : d ? 'dye' : c === 'C' ? 'core' : ''}" ${c !== '.' || wet ? 'disabled' : ''} aria-pressed="${w}" aria-label="${c === '#' ? 'Mur du bâtiment' : cell(c) || (w ? 'Cloison posée' : 'Couloir libre')}, colonne ${x + 1}, ligne ${y + 1}">${c === '#' ? '' : w ? 'Cloison' : cell(c)}</button>`; }).join('')).join('')}</div><div class="lia-g-bar"><span>Cloisons à poser : <b>${left}</b></span>${wet ? `<button type="button" class="btn sm" data-n>${over ? 'Terminé' : wet.ok ? 'Plan suivant' : 'Reprendre ce plan'}</button>` : '<button type="button" class="btn sm" data-v>Verser le colorant</button>'}</div><div class="gfb" aria-live="polite"></div></div>`;
    const b = el.querySelector('[data-n]'); if (b && over) b.disabled = true;
  };
  el.addEventListener('click', e => {
    const k = hit(e, 'k'), r = R[i];
    if (k && !k.disabled) { const id = k.dataset.k; if (walls.has(id)) walls.delete(id); else if (walls.size < r.n) walls.add(id); else { fb(el, false, 'Plus de cloison en stock. Retires-en une.'); return; } draw(); refocus(el, `[data-k="${id}"]`); return; }
    if (e.target.closest('[data-v]')) {
      const d = flood(r.map, walls, 'S'), p = flood(r.map, walls, 'P'), cs = []; r.map.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'C') cs.push(x + ',' + y); })); const leak = cs.some(c => d[c] != null), work = cs.every(c => p[c] != null); wet = d; wet.ok = !leak && work;
      if (wet.ok && i === R.length - 1) over = true; draw(); fb(el, wet.ok, leak ? '<b>Ça fuit.</b> Suis la couleur : par où est-elle passée ?' : !work ? '<b>Étanche, et inutilisable.</b> L’équipe n’atteint plus ce qu’elle fait marcher.' : r.w); if (over) solve(); else refocus(el, '[data-n]'); return;
    }
    if (e.target.closest('[data-n]') && !over) { if (wet.ok) { i++; } walls = wet.ok ? new Set() : walls; wet = null; draw(); }
  });
  draw(); fb(el, true, 'Clique sur un couloir pour y poser une cloison.');
};
W.liaPlomb.flood = flood;

// ===================================================================== 2. La barrière : contrôler les adresses sources
/* opts : { net, list: [[sens, source, note, laisser passer ?, explication]] }. Une erreur se rejoue à la fin. */
W.liaBarriere = (el, o = {}, solve = () => {}) => {
  let q = o.list.map((_, i) => i), miss = 0, ok = 0; const all = q.length;
  const show = () => { const [d, s, n] = o.list[q[0]]; el.innerHTML = `<div class="game lia-g"><p class="lia-g-in">Notre réseau : <code>${esc(o.net)}</code>. Une seule question : cette adresse source a-t-elle le droit d’arriver de ce côté ?</p><div class="lia-g-st"><span>Sens : <b>${d === 'in' ? 'entre chez nous' : 'sort de chez nous'}</b></span><span>Restent : <b>${q.length}</b></span></div><p class="big"><code>${esc(s)}</code></p><p>${esc(n)}</p><div class="lia-g-bar"><button type="button" class="cell" data-c="1">Laisser passer</button><button type="button" class="cell" data-c="0">Jeter</button></div><div class="gfb" aria-live="polite"></div></div>`; };
  el.addEventListener('click', e => {
    const c = hit(e, 'c'); if (c && !c.disabled) { const r = o.list[q[0]], good = !!+c.dataset.c === !!r[3]; el.querySelectorAll('[data-c]').forEach(b => { b.disabled = true; b.classList.add(!!+b.dataset.c === !!r[3] ? 'ok' : 'x'); }); if (good) { ok++; q.shift(); } else { miss++; q.push(q.shift()); } const end = !q.length; fb(el, good, (good ? '<b>Oui.</b> ' : '<b>Non.</b> Ce paquet repassera. ') + r[4] + (end ? `<br><b>${all} paquets jugés, ${miss} erreur${miss > 1 ? 's' : ''}.</b>` : '')); if (end) solve(); else { el.querySelector('.lia-g-bar').insertAdjacentHTML('beforeend', '<button type="button" class="btn sm" data-n>Paquet suivant</button>'); refocus(el, '[data-n]'); } }
    else if (e.target.closest('[data-n]')) { show(); refocus(el, '[data-c]'); }
  });
  show();
};

// ===================================================================== 3. Le radeau : que mettre sur un petit lien ?
/* opts : { rounds: [{ q, cap, lat, it: [[nom, débit, délai supporté, indispensable ?]], w }] }. On embarque : pas trop lourd, pas trop pressé,
   et tout ce qui est indispensable et possible. */
W.liaRadeau = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const on = new Set(); let end = false, tries = 0;
  const load = () => [...on].reduce((s, i) => s + r.it[i][1], 0);
  const draw = m => { const l = load(); b.innerHTML = `<div class="lia-g"><p><b>${r.q}</b></p><div class="lia-g-st"><span>Capacité : <b>${r.cap} Mbit/s</b></span><span>Aller-retour : <b>${r.lat} ms</b></span><span>À bord : <b>${l} Mbit/s</b></span></div><div class="lia-g-ln">${r.it.map(([n, v, d], i) => `<button type="button" class="cell" data-i="${i}" aria-pressed="${on.has(i)}" ${end ? 'disabled' : ''}>${esc(n)} : ${v} Mbit/s, supporte ${String(d).replace(/(\d)(\d{3})$/, '$1 $2')} ms</button>`).join('')}</div>${end ? '' : '<div class="lia-g-bar"><button type="button" class="btn sm" data-v>Mettre à l’eau</button></div>'}${m ? `<p role="status">${m}</p>` : ''}</div>`; };
  b.addEventListener('click', e => { if (end) return; const c = hit(e, 'i'); if (c) { const i = +c.dataset.i; if (on.has(i)) on.delete(i); else on.add(i); draw(); refocus(b, `[data-i="${i}"]`); return; }
    if (e.target.closest('[data-v]')) { const late = [...on].find(i => r.it[i][2] < r.lat), miss = r.it.findIndex((x, i) => x[3] && !on.has(i)); const bad = load() > r.cap ? 'Trop lourd : le lien coule, et tout le monde avec lui.' : late != null ? `« ${esc(r.it[late][0])} » ne supporte pas ce délai.` : miss >= 0 ? 'Il reste à quai un service dont on ne peut pas se passer, et qui tiendrait à bord.' : ''; tries++; if (bad) draw(`<b>Non.</b> ${bad}`); else { end = true; draw(); done(tries < 4, r.w); } } });
  draw();
}, solve, 'Embarque des services, puis mets à l’eau. Tu peux recommencer.');

// ===================================================================== 4. Où redevient-ce lisible ?
/* opts : { rounds: [{ q, hop: [noms des étapes], a: [index des étapes qui lisent le contenu], w }] } — on désigne toutes les étapes. */
W.liaLisible = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const on = new Set(); let end = false;
  const draw = () => { b.innerHTML = `<div class="lia-g"><p><b>${r.q}</b></p><div class="lia-g-ln">${r.hop.map((t, i) => `<button type="button" class="cell ${end ? r.a.includes(i) ? 'ok' : on.has(i) ? 'ko' : '' : ''}" data-i="${i}" aria-pressed="${on.has(i)}" ${end ? 'disabled' : ''}>${i + 1}. ${esc(t)}${end ? r.a.includes(i) ? ' : lit le contenu' : ' : ne lit rien' : ''}</button>`).join('')}</div>${end ? '' : `<div class="lia-g-bar"><button type="button" class="btn sm" data-v ${on.size ? '' : 'disabled'}>Voilà qui peut lire</button></div>`}</div>`; };
  b.addEventListener('click', e => { if (end) return; const c = hit(e, 'i'); if (c) { const i = +c.dataset.i; if (on.has(i)) on.delete(i); else on.add(i); draw(); refocus(b, `[data-i="${i}"]`); } else if (e.target.closest('[data-v]') && on.size) { end = true; draw(); done(on.size === r.a.length && r.a.every(i => on.has(i)), r.w); } });
  draw();
}, solve, 'Coche chaque étape qui peut lire le contenu, puis valide.');

// ===================================================================== 5. Le bureau du décideur : une décision, puis la phrase qui la porte
/* opts : { doc: HTML où chaque phrase citable est notée [[n|texte]], rounds: [{ q, o: [propositions], a, m: [phrases acceptées], w }] } */
W.liaDecide = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let c = null, m = null, end = false; const ord = K.shuffle(r.o.map((_, i) => i)); const doc = o.doc.replace(/\[\[(\d+)\|([^\]]+)\]\]/g, (z, n, t) => `<mark role="button" tabindex="0" data-m="${n}" aria-pressed="false">${t}</mark>`);
  b.innerHTML = `<div class="lia-g"><div class="lia-g-dec"><div class="doc">${doc}</div><div class="opts"><b>${r.q}</b>${ord.map(i => `<button type="button" class="cell" data-c="${i}" aria-pressed="false">${esc(r.o[i])}</button>`).join('')}<button type="button" class="btn sm" data-v disabled>Décider, avec cette phrase</button></div></div></div>`;
  const paint = () => { b.querySelectorAll('[data-c]').forEach(n => { const i = +n.dataset.c; n.setAttribute('aria-pressed', i === c); if (end) { n.disabled = true; if (i === r.a) n.classList.add('ok'); else if (i === c) n.classList.add('ko'); } }); b.querySelectorAll('mark').forEach(n => { const on = end ? r.m.includes(+n.dataset.m) : +n.dataset.m === m; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on); }); const v = b.querySelector('[data-v]'); v.disabled = end || c == null || m == null; };
  const mark = n => { if (end) return; m = +n.dataset.m; paint(); };
  b.addEventListener('click', e => {
    const k = hit(e, 'm'), q = hit(e, 'c'); if (k) mark(k); else if (q && !end) { c = +q.dataset.c; paint(); }
    else if (e.target.closest('[data-v]') && c != null && m != null && !end) { end = true; const oc = c === r.a, om = r.m.includes(m); paint(); done(oc && om, `${oc && !om ? 'La décision est bonne, mais cette phrase ne la porte pas. ' : ''}${r.w}`); }
  });
  b.addEventListener('keydown', e => { const k = hit(e, 'm'); if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mark(k); } });
}, solve, 'Choisis une décision, puis clique sur la phrase du document qui la justifie.');
})(typeof window !== 'undefined' ? window : globalThis);

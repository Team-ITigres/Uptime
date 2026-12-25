/* Uptime · Conduire l'incident et l'enquête (certification CISSP) — mini-jeux propres au cours (contrat : (el, opts, solve)). Styles : .cin-g-*.
   1. cinFuite : recueillir des traces qui disparaissent, l'horloge avance à chaque choix ; 2. cinHeure : ramener une heure de journal en UTC ;
   3. cinChaine : trouver le maillon ouvert dans l'histoire d'une pièce ; 4. cinEcarte : dire quelles hypothèses une pièce rend impossibles ;
   5. cinPiste : trouver la ligne qui prouve ; 6. cinDecide : une décision et sa phrase ; 7. cinRapport : ranger une phrase de rapport et corriger celle qui affirme trop.
   Les réponses se comparent par index ou par calcul, jamais par le texte affiché : la typographie française modifie les libellés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.CIIN, esc = K.esc, { hm, hc } = X.util;
const fb = (el, ok, h) => K.fb(el, ok, h), hit = (e, k) => e.target.closest(`[data-${k}]`);
const shell = (el, intro, body) => { el.innerHTML = `<div class="game cin-g"><p class="cin-g-in">${intro}</p>${body}<div class="gfb" aria-live="polite"></div></div>`; };
const refocus = (el, q) => { const n = el.querySelector(q); if (n) n.focus({ preventScroll: true }); };

// ===================================================================== 1. La fuite : chaque collecte prend du temps, et des traces meurent
/* opts : { t0: minutes, src: [[nom, durée, heure de disparition, indispensable ?, ce qu'on perd]], win } — réussi quand toutes les traces indispensables sont recueillies.
   Les limites sont annoncées en clair : le jeu porte sur l'ordre, pas sur la devinette. */
W.cinFuite = (el, o = {}, solve = () => {}) => {
  let t = o.t0, got = [], over = false; const src = o.src;
  shell(el, o.intro || 'Choisis la prochaine trace à recueillir. L\'horloge avance pendant que tu travailles.', '<div class="cin-g-clock"></div><div class="cin-g-duo"></div><div><button type="button" class="btn sm ghost" data-again>Recommencer</button></div>');
  const dead = i => !got.includes(i) && t + src[i][1] > src[i][2];
  const draw = () => {
    el.querySelector('.cin-g-clock').innerHTML = `<b>${hm(t)}</b><span>${got.length} trace${got.length > 1 ? 's' : ''} recueillie${got.length > 1 ? 's' : ''}</span>`;
    el.querySelector('.cin-g-duo').innerHTML = src.map((s, i) => { const g = got.includes(i), d = dead(i); return `<button type="button" class="cell ${g ? 'ok' : d ? 'ko' : ''}" data-i="${i}" ${g || d || over ? 'disabled' : ''}>${esc(s[0])}<small>${g ? 'Recueillie' : d ? 'Trop tard : ' + esc(s[4]) : `${s[1]} min${s[2] < 9000 ? `, disparaît à ${hm(s[2])}` : ', ne bouge pas'}`}</small></button>`; }).join('');
  };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-again]')) { t = o.t0; got = []; over = false; draw(); el.querySelector('.gfb').innerHTML = ''; return; }
    const b = hit(e, 'i'); if (!b || over) return; const i = +b.dataset.i; t += src[i][1]; got.push(i); const lost = src.findIndex((s, k) => s[3] && !got.includes(k) && t + s[1] > s[2]);
    if (lost >= 0) { over = true; draw(); fb(el, false, `Il est ${hm(t)}. « ${esc(src[lost][0])} » n'est plus à ta portée : ${esc(src[lost][4])}. Recommence, en regardant ce qui meurt le premier.`); refocus(el, '[data-again]'); return; }
    if (src.every((s, k) => !s[3] || got.includes(k))) { over = true; draw(); fb(el, true, o.win); solve(); return; } draw(); refocus(el, '[data-i]:not(:disabled)');
  });
  draw();
};

// ===================================================================== 2. L'heure juste : retirer le fuseau, puis l'avance de l'horloge
// opts.rounds : [{ q, h: 'HH:MM' lue, z: décalage en heures, s: avance de l'horloge en minutes, w }] — la réponse est calculée
W.cinHeure = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const [h, m] = r.h.split(':').map(Number), start = h * 60 + m, want = ((start - r.z * 60 - (r.s || 0)) % 1440 + 1440) % 1440; let v = start, end = false;
  b.innerHTML = `<div class="cin-g"><p>${r.q}</p><div class="cin-g-time"><button type="button" class="cell" data-d="-60">− 1 h</button><button type="button" class="cell" data-d="-10">− 10 min</button><button type="button" class="cell" data-d="-1">− 1 min</button><output aria-live="polite">${hc(v)}</output><button type="button" class="cell" data-d="1">+ 1 min</button><button type="button" class="cell" data-d="10">+ 10 min</button><button type="button" class="cell" data-d="60">+ 1 h</button></div><div><button type="button" class="btn sm" data-ok>C'est l'heure UTC</button></div></div>`;
  b.addEventListener('click', e => {
    const d = hit(e, 'd'); if (d && !end) { v = ((v + (+d.dataset.d)) % 1440 + 1440) % 1440; b.querySelector('output').textContent = hc(v); return; }
    if (!e.target.closest('[data-ok]') || end) return; end = true; b.querySelectorAll('button').forEach(n => { n.disabled = true; }); if (v !== want) b.querySelector('output').textContent = `${hc(v)}, attendu ${hc(want)}`; done(v === want, r.w);
  });
}, solve, o.intro || 'Pars de l\'heure écrite dans le journal, et amène-la en UTC.');

// ===================================================================== 3. Le maillon ouvert : une remise de la chaîne ne tient pas
// opts.rounds : [{ t: la pièce, h: [[quand, qui, geste]], a: [index acceptés], w }]
W.cinChaine = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let end = false; b.innerHTML = `<div class="cin-g"><p><b>${r.t}</b></p><div class="cin-g-hand">${r.h.map((x, i) => `<button type="button" class="cell" data-h="${i}"><small>${esc(x[0])}</small><b>${esc(x[1])}</b>${esc(x[2])}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = hit(e, 'h'); if (!t || end) return; end = true; const i = +t.dataset.h, ok = r.a.includes(i); b.querySelectorAll('[data-h]').forEach(n => { const k = +n.dataset.h; n.disabled = true; if (r.a.includes(k)) n.classList.add('ok'); else if (k === i) n.classList.add('ko'); }); done(ok, r.w); });
}, solve, o.intro || 'Lis l\'histoire de la pièce. Clique sur la carte où la chaîne se rompt.');

// ===================================================================== 4. Écarter : ce qu'une pièce rend impossible
// opts : { h: [hypothèses], rounds: [{ p: la pièce, a: [index des hypothèses écartées, parfois aucune], w }] }
W.cinEcarte = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const off = new Set(); let end = false;
  const draw = () => { b.innerHTML = `<div class="cin-g"><p><b>${r.p}</b></p><div class="cin-g-duo">${o.h.map((t, i) => { const bad = r.a.includes(i); return `<button type="button" class="cell ${end ? bad ? 'ko' : 'ok' : ''}" data-o="${i}" aria-pressed="${off.has(i)}" ${end ? 'disabled' : ''}>${esc(t)}<small>${end ? bad ? 'Impossible avec cette pièce' : 'Reste possible' : off.has(i) ? 'Tu l\'écartes' : 'Tu la gardes'}</small></button>`; }).join('')}</div>${end ? '' : `<div><button type="button" class="btn sm" data-ok>${off.size ? `Écarter ${off.size} hypothèse${off.size > 1 ? 's' : ''}` : 'Elle n\'écarte rien'}</button></div>`}</div>`; };
  b.addEventListener('click', e => { const t = hit(e, 'o'); if (t && !end) { const i = +t.dataset.o; if (off.has(i)) off.delete(i); else off.add(i); draw(); refocus(b, `[data-o="${i}"]`); return; } if (!e.target.closest('[data-ok]') || end) return; end = true; draw(); done(off.size === r.a.length && r.a.every(i => off.has(i)), r.w); });
  draw();
}, solve, o.intro || 'Clique sur les hypothèses que cette pièce rend impossibles. Il peut n\'y en avoir aucune.');

// ===================================================================== 5. La piste : cliquer la ligne du journal qui prouve l'affirmation
// opts.rounds : [{ q, l: [lignes], a: [index acceptés], w }]
W.cinPiste = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let end = false; b.innerHTML = `<div class="cin-g"><p><b>${r.q}</b></p><div class="cin-g-log">${r.l.map((l, i) => `<button type="button" data-l="${i}">${esc(l)}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = hit(e, 'l'); if (!t || end) return; end = true; const i = +t.dataset.l; b.querySelectorAll('[data-l]').forEach(n => { if (r.a.includes(+n.dataset.l)) n.classList.add('on'); n.disabled = true; }); done(r.a.includes(i), r.w); });
}, solve, o.intro || 'Une seule question : quelle ligne le prouve ?');

// ===================================================================== 6. Le bureau du décideur : une décision, puis la phrase qui la porte
/* opts : { doc: HTML où chaque phrase citable est notée [[n|texte]], rounds: [{ q, o: [propositions], a, m: [numéros de phrases acceptées], w }] }
   Il faut la bonne décision et une phrase qui la justifie : l'une sans l'autre ne compte pas. */
W.cinDecide = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let c = null, m = null, end = false; const ord = K.shuffle(r.o.map((_, i) => i)); const doc = o.doc.replace(/\[\[(\d+)\|([^\]]+)\]\]/g, (z, n, t) => `<mark role="button" tabindex="0" data-m="${n}" aria-pressed="false">${t}</mark>`);
  b.innerHTML = `<div class="cin-g"><div class="cin-g-dec"><div class="doc">${doc}</div><div class="opts"><b>${r.q}</b>${ord.map(i => `<button type="button" class="cell" data-c="${i}" aria-pressed="false">${esc(r.o[i])}</button>`).join('')}<button type="button" class="btn sm" data-v disabled>Décider, avec cette phrase</button></div></div></div>`;
  const paint = () => { b.querySelectorAll('[data-c]').forEach(n => { const i = +n.dataset.c; n.setAttribute('aria-pressed', i === c); if (end) { n.disabled = true; if (i === r.a) n.classList.add('ok'); else if (i === c) n.classList.add('ko'); } }); b.querySelectorAll('mark').forEach(n => { const on = end ? r.m.includes(+n.dataset.m) : +n.dataset.m === m; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on); }); b.querySelector('[data-v]').disabled = end || c == null || m == null; };
  const mark = n => { if (end) return; m = +n.dataset.m; paint(); };
  b.addEventListener('click', e => { const k = hit(e, 'm'), q = hit(e, 'c'); if (k) mark(k); else if (q && !end) { c = +q.dataset.c; paint(); } else if (e.target.closest('[data-v]') && c != null && m != null && !end) { end = true; const oc = c === r.a, om = r.m.includes(m); paint(); done(oc && om, `${oc && !om ? 'La décision est bonne, mais cette phrase ne la porte pas. ' : ''}${r.w}`); } });
  b.addEventListener('keydown', e => { const k = hit(e, 'm'); if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mark(k); } });
}, solve, 'Choisis une décision, puis clique sur la phrase du document qui la justifie.');

// ===================================================================== 7. Le rapport : retirer d'une page ce que les pièces ne montrent pas
// opts : { lines: [[phrase, à retirer ?, pourquoi]], win }
W.cinRapport = (el, o = {}, solve = () => {}) => {
  const off = new Set(); let over = false; shell(el, o.intro || 'Barre les phrases que les pièces ne montrent pas. Garde les autres, même celles qui dérangent.', '<div class="cin-g-log"></div><div><button type="button" class="btn sm" data-ok>Signer le rapport</button></div>');
  const draw = () => { el.querySelector('.cin-g-log').innerHTML = o.lines.map((l, i) => `<button type="button" data-l="${i}" aria-pressed="${off.has(i)}" class="${off.has(i) ? 'on' : ''}" ${over ? 'disabled' : ''}>${off.has(i) ? `<s>${esc(l[0])}</s>` : esc(l[0])}</button>`).join(''); };
  el.addEventListener('click', e => { const t = hit(e, 'l'); if (t && !over) { const i = +t.dataset.l; if (off.has(i)) off.delete(i); else off.add(i); draw(); refocus(el, `[data-l="${i}"]`); return; } if (!e.target.closest('[data-ok]') || over) return; const bad = o.lines.findIndex((l, i) => off.has(i) !== !!l[1]); if (bad >= 0) fb(el, false, `« ${esc(o.lines[bad][0])} » ${o.lines[bad][2]}`); else { over = true; draw(); fb(el, true, o.win); solve(); } });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

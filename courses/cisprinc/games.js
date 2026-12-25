/* Uptime · Principes et modèles (certification CISSP) — mini-jeux propres au cours (contrat : (el, opts, solve)). Styles : .cip-g-*.
   Les réponses se comparent par index ou par calcul (le moniteur de sim.js, SHA-256), jamais par le texte affiché : la
   typographie française modifie les libellés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.CIPR, M = X.M; const esc = K.esc, { sha256 } = X.util;
const fb = (el, ok, h) => K.fb(el, ok, h);
const hit = (e, k) => e.target.closest(`[data-${k}]`);
const shell = (el, intro, body) => { el.innerHTML = `<div class="game cip-g"><p class="cip-g-in">${intro}</p>${body}<div class="gfb" aria-live="polite"></div></div>`; };

// ===================================================================== 1. L'ascenseur : un sujet, un objet, un sens
// opts.rounds : [{ m: 'blp' | 'biba', s: niveau du sujet, o: niveau de l'objet, op: 'r' | 'w', sn, on, w }]
const FLOOR = { blp: ['Public', 'Interne', 'Confidentiel', 'Secret'], biba: ['Non vérifié', 'Vérifié', 'Critique'] };
const verdict = r => { // calculé par le moniteur, pour ne jamais contredire la console
  const D = M.create({ ax: { c: FLOOR.blp, i: FLOOR.biba }, s: { s: { n: r.sn, max: r.m === 'blp' ? r.s : 0, i: r.m === 'biba' ? r.s : 0 } }, o: { o: { n: r.on, c: r.m === 'blp' ? r.o : 0, i: r.m === 'biba' ? r.o : 0 } }, acl: { 's|o': 'rw' }, r: r.m === 'blp' ? { ds: true, ss: true, star: true } : { ds: true, is: true, istar: true } });
  return M.decide(D, 's', 'o', r.op);
};
X.liftVerdict = verdict;
W.cipLift = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const F = FLOOR[r.m], n = F.length, y = l => 14 + (n - 1 - l) * 58, v = verdict(r); let shown = false;
  const draw = () => {
    const ys = y(r.s) + 25, yo = y(r.o) + 25, a = r.op === 'r' ? [474, yo, 226, ys] : [226, ys, 474, yo], dx = a[2] - a[0], dy = a[3] - a[1], h = Math.hypot(dx, dy), ux = dx / h, uy = dy / h, tx = a[2] - ux * 4, ty = a[3] - uy * 4;
    b.innerHTML = `<div class="cip-g"><p><b>${r.m === 'blp' ? 'Bell-LaPadula : on protège le secret.' : 'Biba : on protège la fiabilité.'}</b> ${esc(r.sn)} veut <b>${r.op === 'r' ? 'lire' : 'écrire dans'}</b> « ${esc(r.on)} ». La flèche montre le sens de l'information.</p><svg class="cip-g-lift" viewBox="0 0 700 ${n * 58 + 18}" role="img" aria-label="${esc(r.sn)}, niveau ${F[r.s]} ; ${esc(r.on)}, niveau ${F[r.o]}">${F.map((t, l) => `<rect class="l${r.m === 'biba' ? l + 1 : l}" x="6" y="${y(l)}" width="688" height="50" rx="8"/><text class="t" x="18" y="${y(l) + 30}">${t}</text>`).join('')}<rect class="who" x="118" y="${ys - 17}" width="104" height="34" rx="17"/><text x="170" y="${ys + 5}">${esc(r.sn)}</text><rect class="doc" x="478" y="${yo - 17}" width="196" height="34" rx="5"/><text x="576" y="${yo + 5}">${esc(r.on)}</text><path class="go ${shown ? v.ok ? 'ok' : 'ko' : ''}" d="M${a[0]} ${a[1]}L${tx} ${ty}M${tx - ux * 13 - uy * 7} ${ty - uy * 13 + ux * 7}L${tx} ${ty}L${tx - ux * 13 + uy * 7} ${ty - uy * 13 - ux * 7}" fill="none"/></svg><div class="cip-g-duo">${[[1, 'Accordé'], [0, 'Refusé']].map(([k, t]) => `<button type="button" class="cell ${shown && !!k === v.ok ? 'ok' : ''}" data-k="${k}" ${shown ? 'disabled' : ''}>${t}</button>`).join('')}</div></div>`;
  };
  b.addEventListener('click', e => { const t = hit(e, 'k'); if (!t || shown) return; shown = true; const ok = !!+t.dataset.k === v.ok; draw(); done(ok, `${v.ok ? 'C\'est accordé.' : 'C\'est refusé.'} ${r.w}`); });
  draw();
}, solve, o.intro || 'Regarde d\'abord où va l\'information.');

// ===================================================================== 2. La muraille : ce qu'on a lu ferme le reste (Brewer-Nash)
// opts : { cls: [[classe, [dossier, …]], …], want: [[i, j], …] dossiers utiles, start, win }
W.cipMur = (el, o = {}, solve = () => {}) => {
  let seen = [], over = false;
  shell(el, o.start, '<div class="cip-g-mur"></div><div class="cip-g-bar"><button type="button" class="btn sm ghost" data-reset>Recommencer avec un consultant neuf</button></div>');
  const shut = (i, j) => seen.some(([a, c]) => a === i && c !== j), has = (i, j) => seen.some(([a, c]) => a === i && c === j);
  const draw = () => { el.querySelector('.cip-g-mur').innerHTML = o.cls.map(([t, ds], i) => `<section><h4>${esc(t)}</h4>${ds.map((d, j) => `<button type="button" class="cell ${has(i, j) ? 'ok' : shut(i, j) ? 'shut' : ''}" data-d="${i},${j}">${esc(d)}${has(i, j) ? ' (ouvert)' : shut(i, j) ? ' (muré)' : ''}</button>`).join('')}</section>`).join(''); };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-reset]')) { seen = []; over = false; draw(); fb(el, true, 'Un consultant qui n\'a rien lu peut encore tout choisir.'); return; }
    const b = hit(e, 'd'); if (!b || over) return; const [i, j] = b.dataset.d.split(',').map(Number);
    if (has(i, j)) { fb(el, true, 'Ce dossier est déjà ouvert : il le reste.'); return; }
    if (shut(i, j)) { fb(el, false, `Refusé. Un dossier concurrent de « ${esc(o.cls[i][1][j])} » a déjà été lu. Rien n'efface ce souvenir.`); return; }
    seen.push([i, j]); draw(); const lost = o.want.find(([a, c]) => shut(a, c));
    if (lost) fb(el, false, `Ouvert. Mais « ${esc(o.cls[lost[0]][1][lost[1]])} », dont tu avais besoin, vient de se murer. Il faudra un autre consultant.`);
    else if (o.want.every(([a, c]) => has(a, c))) { over = true; fb(el, true, o.win); solve(); } else fb(el, true, `Ouvert. ${o.cls[i][1].length > 1 ? 'Les concurrents de ce dossier se sont murés.' : 'Il n\'a pas de concurrent : rien ne se ferme.'}`);
    const n = el.querySelector(`[data-d="${i},${j}"]`); if (n) n.focus({ preventScroll: true });
  });
  draw(); fb(el, true, 'Rien n\'est encore ouvert, donc rien n\'est muré.');
};

// ===================================================================== 3. Le registre qui n'oublie rien : l'extension d'un PCR
// opts : { parts: [[nom, version normale, version modifiée], …], win }
W.cipPcr = (el, o = {}, solve = () => {}) => {
  let ord = o.parts.map((_, i) => i); const alt = new Set(), got = new Set(); let done = false;
  const run = (or, al) => or.reduce((v, i) => sha256(v + sha256(o.parts[i][al.has(i) ? 2 : 1])), '0'.repeat(64)); const ref = run(ord, new Set());
  const G3 = ['Change la valeur finale en modifiant un seul composant', 'Remets le composant d\'origine et retrouve la valeur de référence', 'Change la valeur finale sans modifier aucun composant'];
  shell(el, 'Chaque ligne est mesurée, puis mélangée à la précédente. Les empreintes sont de vraies empreintes SHA-256, raccourcies.', '<div class="cip-g-pcr"></div><ol class="must"></ol>');
  const draw = () => {
    let v = '0'.repeat(64); el.querySelector('.cip-g-pcr').innerHTML = ord.map((i, k) => { v = sha256(v + sha256(o.parts[i][alt.has(i) ? 2 : 1])); return `<div class="row ${alt.has(i) ? 'alt' : ''}"><div><b>${esc(o.parts[i][0])}</b> <small>${esc(o.parts[i][alt.has(i) ? 2 : 1])}</small><code>registre : ${v.slice(0, 20)}…</code></div><div class="cip-g-bar"><button type="button" class="btn sm ghost" data-alt="${i}">${alt.has(i) ? 'Rétablir' : 'Modifier'}</button><button type="button" class="btn sm ghost" data-up="${k}" ${k ? '' : 'disabled'} aria-label="Mesurer ${esc(o.parts[i][0])} plus tôt">Plus tôt</button></div></div>`; }).join('') + `<div class="row"><div><b>Valeur scellée dans le TPM</b><code>${ref.slice(0, 20)}…</code></div><b>${v === ref ? 'La clé est rendue' : 'La clé est refusée'}</b></div>`;
    el.querySelector('.must').innerHTML = G3.map((t, i) => `<li>${got.has(i) ? '✓ ' : ''}${t}</li>`).join('');
  };
  el.addEventListener('click', e => {
    const a = hit(e, 'alt'), u = hit(e, 'up'); if (!a && !u) return;
    if (a) { const i = +a.dataset.alt; if (alt.has(i)) alt.delete(i); else alt.add(i); } else { const k = +u.dataset.up; if (!k) return; [ord[k - 1], ord[k]] = [ord[k], ord[k - 1]]; }
    const same = run(ord, alt) === ref, sorted = ord.every((v, i) => v === i); let msg = same ? 'Mêmes composants, même ordre : la même valeur, au bit près.' : 'La valeur finale n\'a plus rien à voir. Aucune mesure suivante ne peut réparer cela.';
    if (!same && alt.size === 1 && sorted) got.add(0); if (same && got.has(0)) got.add(1); if (!same && !alt.size) { got.add(2); msg = 'Aucun composant n\'a changé, et pourtant la valeur diffère : l\'ordre des mesures compte aussi.'; }
    draw(); if (got.size === 3 && !done) { done = true; fb(el, true, o.win); solve(); } else fb(el, same, msg);
    const f = a ? el.querySelector(`[data-alt="${a.dataset.alt}"]`) : el.querySelector(`[data-up="${Math.max(1, +u.dataset.up - 1)}"]`); if (f) f.focus({ preventScroll: true });
  });
  draw(); fb(el, true, 'Trois expériences à réussir, dans l\'ordre que tu veux.');
};

// ===================================================================== 4. Le tableau des pannes : une réponse par ligne, et la raison
// opts : { lab: [gauche, droite], lines: [[mécanisme, 0 | 1, pourquoi], …], intro, win }
W.cipPanne = (el, o = {}, solve = () => {}) => {
  const pick = o.lines.map(() => null); let done = false;
  shell(el, o.intro, `<div class="cip-g-pan"></div>`);
  const draw = () => { el.querySelector('.cip-g-pan').innerHTML = o.lines.map(([t, a, w], i) => { const p = pick[i], ok = p === a; return `<div class="ln ${p == null ? '' : ok ? 'ok' : 'ko'}"><span>${esc(t)}</span><span>${o.lab.map((l, k) => `<button type="button" class="cell" data-l="${i},${k}" aria-pressed="${p === k}">${esc(l)}</button>`).join('')}</span>${p == null ? '' : `<em>${ok ? w : o.no || 'Imagine la scène : qui souffre de ce choix ?'}</em>`}</div>`; }).join(''); };
  el.addEventListener('click', e => {
    const b = hit(e, 'l'); if (!b) return; const [i, k] = b.dataset.l.split(',').map(Number); pick[i] = k; draw(); const n = el.querySelector(`[data-l="${i},${k}"]`); if (n) n.focus({ preventScroll: true });
    const left = pick.filter((p, q) => p !== o.lines[q][1]).length; if (!left && !done) { done = true; fb(el, true, o.win); solve(); } else if (left) fb(el, k === o.lines[i][1], k === o.lines[i][1] ? `Juste. Encore ${left}.` : 'Pas pour ce mécanisme-là.');
  });
  draw(); fb(el, true, `${o.lines.length} mécanismes à régler.`);
};

// ===================================================================== 5. Le bureau du décideur : une décision, puis la phrase qui la porte
/* opts : { doc: HTML où chaque phrase citable est notée [[n|texte]], rounds: [{ q, o: [propositions], a, m: [numéros de phrases acceptées], w }] }
   Il faut la bonne décision et une phrase qui la justifie : l'une sans l'autre ne compte pas. */
W.cipDecide = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let c = null, m = null, end = false; const ord = K.shuffle(r.o.map((_, i) => i)); const doc = o.doc.replace(/\[\[(\d+)\|([^\]]+)\]\]/g, (z, n, t) => `<mark role="button" tabindex="0" data-m="${n}" aria-pressed="false">${t}</mark>`);
  b.innerHTML = `<div class="cip-g"><div class="cip-g-dec"><div class="doc">${doc}</div><div class="opts"><b>${r.q}</b>${ord.map(i => `<button type="button" class="cell" data-c="${i}" aria-pressed="false">${esc(r.o[i])}</button>`).join('')}<button type="button" class="btn sm" data-v disabled>Décider, avec cette phrase</button></div></div></div>`;
  const paint = () => { b.querySelectorAll('[data-c]').forEach(n => { const i = +n.dataset.c; n.setAttribute('aria-pressed', i === c); if (end) { n.disabled = true; if (i === r.a) n.classList.add('ok'); else if (i === c) n.classList.add('ko'); } }); b.querySelectorAll('mark').forEach(n => { const on = end ? r.m.includes(+n.dataset.m) : +n.dataset.m === m; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on); }); const v = b.querySelector('[data-v]'); v.disabled = end || c == null || m == null; };
  const mark = n => { if (end) return; m = +n.dataset.m; paint(); };
  b.addEventListener('click', e => {
    const k = hit(e, 'm'), q = hit(e, 'c'); if (k) mark(k); else if (q && !end) { c = +q.dataset.c; paint(); }
    else if (e.target.closest('[data-v]') && c != null && m != null && !end) { end = true; const oc = c === r.a, om = r.m.includes(m); paint(); done(oc && om, `${oc && !om ? 'La décision est bonne, mais cette phrase ne la porte pas. ' : ''}${r.w}`); }
  });
  b.addEventListener('keydown', e => { const k = hit(e, 'm'); if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mark(k); } });
}, solve, 'Choisis une décision, puis clique sur la phrase du document qui la justifie.');
})(typeof window !== 'undefined' ? window : globalThis);

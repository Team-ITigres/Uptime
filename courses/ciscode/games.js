/* Uptime · Code, dépôts et chaîne de livraison sûrs — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .fil-g-* dans course.css.
   Les comparaisons portent sur des index ou des identifiants, jamais sur un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const { esc, shuffle } = K;
const box = (el, html) => { el.innerHTML = `<div class="game fil-gk">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };
const body_ = b => b.querySelector('.fil-g-body');
/* Manches successives : la dernière réussie appelle solve(). */
const next = (el, R, i, w, paint, solve, b) => { if (i < R.length) { body_(b).insertAdjacentHTML('beforeend', '<button type="button" class="btn sm" data-next>Suivant</button>'); K.fb(el, true, w); } else { body_(b).querySelectorAll('button').forEach(x => { x.disabled = true; }); K.fb(el, true, w); solve(); } };

// ===================================================================== 1. Couper au bon endroit : surligner ce qui vient de l'extérieur
// opts.rounds = [{ t, p: [[texte, 1 si donnée]], w }]
W.filCut = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, on = new Set(), lock = false; const b = box(el, '<div class="fil-g-body"></div>');
  const paint = () => { const r = R[i]; body_(b).innerHTML = `<div class="fil-g-say"><b>${esc(r.t)}</b>Touche chaque morceau qui vient de la personne, et lui seul.</div><div class="fil-g-cut" role="group" aria-label="${esc(r.t)}">${r.p.map(([t], k) => `<button type="button" data-k="${k}" class="${on.has(k) ? 'in' : ''}" aria-pressed="${on.has(k)}">${esc(t)}</button>`).join(' ')}</div><button type="button" class="btn sm" data-ok ${on.size ? '' : 'disabled'}>Couper ici</button>`; };
  paint();
  b.addEventListener('click', e => { if (e.target.closest('[data-next]')) { on = new Set(); lock = false; paint(); K.fb(el, true, 'Nouvelle ligne.'); return; } if (lock) return; const k = e.target.closest('[data-k]'); if (k) { const v = +k.dataset.k; if (on.has(v)) on.delete(v); else on.add(v); paint(); return; } if (!e.target.closest('[data-ok]')) return; const r = R[i], miss = r.p.findIndex((x, z) => x[1] && !on.has(z)), more = r.p.findIndex((x, z) => !x[1] && on.has(z));
    if (more >= 0) { K.fb(el, false, `« ${esc(r.p[more][0])} » est à nous : c'est l'ordre, pas la donnée.`); return; } if (miss >= 0) { K.fb(el, false, 'Il manque un morceau. Demande-toi ce que la personne a tapé, du premier au dernier signe.'); return; } lock = true; i++; next(el, R, i, r.w, paint, solve, b); });
  K.fb(el, true, o.intro || 'Une ligne, deux auteurs. Le programme ne sait plus qui a écrit quoi.');
};

// ===================================================================== 2. La ligne coupable
// opts.rounds = [{ t, q, l: [lignes], a: [index valables], no: { index: texte }, w }]
W.filLine = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, lock = false; const b = box(el, '<div class="fil-g-body"></div>');
  const paint = () => { const r = R[i]; body_(b).innerHTML = `<div class="fil-g-say"><b>${esc(r.t)}</b>${r.q}</div><div class="fil-g-code">${r.l.map((t, k) => `<button type="button" data-k="${k}"><em>${k + 1}</em>${esc(t) || ' '}</button>`).join('')}</div>`; };
  paint();
  b.addEventListener('click', e => { if (e.target.closest('[data-next]')) { lock = false; paint(); K.fb(el, true, 'Fichier suivant.'); return; } const k = e.target.closest('[data-k]'); if (!k || lock) return; const v = +k.dataset.k, r = R[i]; if (!r.a.includes(v)) { k.classList.add('miss'); K.fb(el, false, (r.no && r.no[v]) || 'Cette ligne fait son travail. Suis la donnée depuis son arrivée.'); return; } lock = true; b.querySelectorAll('.miss').forEach(x => x.classList.remove('miss')); k.classList.add('hit'); i++; next(el, R, i, r.w, paint, solve, b); });
  K.fb(el, true, o.intro || 'Un relecteur ne lit pas tout avec la même attention. Il suit ce qui vient du dehors.');
};

// ===================================================================== 3. Qui l'a vu ? un défaut, cinq témoins possibles
// opts.items = [{ t, a: ['sast'…] témoins valables, w }]
const LP = [['sast', 'SAST', 'le code'], ['dast', 'DAST', 'l\'application'], ['iast', 'IAST', 'de l\'intérieur'], ['sca', 'SCA', 'les composants'], ['no', 'Personne', 'il faut un humain']];
W.filLamp = (el, o = {}, solve = () => {}) => {
  const it = shuffle(o.items.slice()); let k = 0; const b = box(el, '<div class="fil-g-body"></div>');
  const paint = () => { const x = it[k]; body_(b).innerHTML = `<div class="fil-g-say"><b>${x ? `Défaut ${k + 1} sur ${it.length}` : 'Tous les défauts ont trouvé leur témoin'}</b>${x ? x.t : ''}</div>${x ? `<div class="fil-g-lampes">${LP.map(([v, t, s]) => `<button type="button" class="k-${v}" data-v="${v}">${t}<small>${s}</small></button>`).join('')}</div>` : ''}`; };
  paint();
  b.addEventListener('click', e => { const v = e.target.closest('[data-v]'), x = it[k]; if (!v || !x) return; if (!x.a.includes(v.dataset.v)) { K.fb(el, false, { sast: 'Le SAST lit des formes de code. Ici, soit la forme est banale, soit elle n\'est pas dans notre code.', dast: 'De l\'extérieur, rien ne se remarque ici.', iast: 'Le capteur ne voit que ce que traverse un essai.', sca: 'La SCA ne regarde que les composants des autres.', no: 'Un outil sait le voir. Lequel regarde au bon endroit ?' }[v.dataset.v]); return; } k++; paint(); K.fb(el, true, x.w); if (k >= it.length) solve(); });
  K.fb(el, true, o.intro || 'Quand plusieurs analyses peuvent le voir, une seule suffit.');
};

// ===================================================================== 4. Fabrique la panne : trouver l'ordre qui casse, puis celui qui marche
// Deux personnes, une dernière place : lire, puis écrire. opts.goals = ['bad', 'good']
W.filTempo = (el, o = {}, solve = () => {}) => {
  const N = o.who || ['Elsa', 'Thomas'], GO = [[1, 'Fais en sorte que les deux obtiennent la même place.'], [0, 'Même départ. Cette fois, une seule doit l\'obtenir.'], [0, 'Le code a changé : vérifier et prendre se font d\'un seul coup. Essaie de casser.']]; let g = 0, p = [0, 0], seen = [null, null], free = true, got = [0, 0], over = false; const b = box(el, '<div class="fil-g-body"></div>'), atom = () => g === 2;
  const S = () => (atom() ? ['Prendre la place, si elle est libre'] : ['Regarder si la place est libre', 'Prendre la place']);
  const paint = () => { body_(b).innerHTML = `<div class="fil-g-say"><b>Essai ${g + 1} sur 3</b>${GO[g][1]}</div><div class="fil-g-two">${N.map((n, i) => `<div class="p-${'AB'[i]}"><b>${esc(n)}</b><ul>${S().map((t, k) => `<li class="${p[i] > k ? 'done' : p[i] === k ? 'now' : ''}">${t}${k === 0 && !atom() && seen[i] != null ? ` : <b>${seen[i] ? 'libre' : 'prise'}</b>` : ''}</li>`).join('')}</ul><p>${p[i] >= S().length ? (got[i] ? 'A la place.' : 'Refusé.') : ''}</p><button type="button" class="btn sm" data-p="${i}" ${p[i] >= S().length || over ? 'disabled' : ''}>Avancer ${esc(n)}</button></div>`).join('')}</div><p class="fil-g-lab">La place F-22 : <b>${free ? 'libre' : 'prise'}</b></p>${over ? '<button type="button" class="btn sm" data-re>Continuer</button>' : ''}`; };
  const reset = () => { p = [0, 0]; seen = [null, null]; free = true; got = [0, 0]; over = false; paint(); }; paint();
  b.addEventListener('click', e => { if (e.target.closest('[data-re]')) { reset(); K.fb(el, true, GO[g][1]); return; } const x = e.target.closest('[data-p]'); if (!x || over) return; const i = +x.dataset.p; if (atom()) { if (free) { got[i] = 1; free = false; } p[i] = 1; } else if (p[i] === 0) { seen[i] = free; p[i] = 1; if (!free) p[i] = 2; } else { got[i] = 1; free = false; p[i] = 2; } if (p.every(v => v >= S().length)) { over = true; const two = got[0] + got[1] === 2; if (!!GO[g][0] === two) { g++; if (g >= GO.length) { g--; paint(); body_(b).querySelectorAll('button').forEach(z => { z.disabled = true; }); K.fb(el, true, o.w || 'Aucun ordre ne casse plus rien : entre « vérifier » et « prendre », il n\'y a plus de place pour l\'autre.'); solve(); return; } g--; paint(); g++; K.fb(el, true, two ? 'Voilà la panne. Chacun a vu « libre », et chacun disait vrai.' : 'Cette fois, le second a regardé après. Tout va bien, par chance : personne n\'a choisi cet ordre.'); return; } paint(); K.fb(el, false, two ? 'Les deux ont la place. Cette fois, laisse le premier finir.' : 'Une seule personne a la place. Pour casser, il faut que les deux regardent avant que l\'une prenne.'); return; } paint(); });
  K.fb(el, true, o.intro || 'C\'est toi qui décides qui avance. En production, personne ne décide.');
};

// ===================================================================== 5. Le bon paquet : reconnaître l'intrus à sa fiche
// opts.rounds = [{ t, l: [{ n, d, x }], a: index, no: { index: texte }, w }]
W.filPack = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, lock = false; const b = box(el, '<div class="fil-g-body"></div>');
  const paint = () => { const r = R[i]; body_(b).innerHTML = `<div class="fil-g-say"><b>${esc(r.t)}</b>${r.q || 'Lequel ajoutes-tu ?'}</div><div class="fil-g-pk">${r.l.map((x, k) => `<button type="button" data-k="${k}"><code>${esc(x.n)}</code><span>${esc(x.d)}</span><span>${esc(x.x)}</span></button>`).join('')}</div>`; };
  paint();
  b.addEventListener('click', e => { if (e.target.closest('[data-next]')) { lock = false; paint(); K.fb(el, true, 'Autre besoin.'); return; } const k = e.target.closest('[data-k]'); if (!k || lock) return; const v = +k.dataset.k, r = R[i]; if (v !== r.a) { k.classList.add('miss'); K.fb(el, false, r.no[v]); return; } lock = true; k.classList.add('hit'); i++; next(el, R, i, r.w, paint, solve, b); });
  K.fb(el, true, o.intro || 'Lis le nom lettre par lettre. Puis l\'âge, puis l\'auteur.');
};

// ===================================================================== 6. Est-ce bien le nôtre ? contrôler une provenance
// opts.exp = [[champ, valeur attendue]] ; opts.rounds = [{ t, v: [valeurs], bad: index du champ fautif ou -1, w }]
W.filProv = (el, o = {}, solve = () => {}) => {
  const R = o.rounds, X = o.exp; let i = 0, lock = false; const b = box(el, '<div class="fil-g-body"></div>');
  const paint = () => { const r = R[i]; body_(b).innerHTML = `<div class="fil-g-say"><b>${esc(r.t)}</b>Compare avec ce que nous attendons. Laisse passer, ou montre la ligne qui cloche.</div><div class="fil-g-prov"><div><b>Attendu</b><dl>${X.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div><div><b>Reçu</b><dl>${X.map(([k], z) => `<dt>${esc(k)}</dt><dd>${esc(r.v[z])}</dd>`).join('')}</dl></div></div><div class="fil-g-row"><button type="button" class="fil-g-opt" data-k="-1">Laisser passer</button>${X.map(([k], z) => `<button type="button" class="fil-g-opt" data-k="${z}">Refuser : ${esc(k.toLowerCase())}</button>`).join('')}</div>`; };
  paint();
  b.addEventListener('click', e => { if (e.target.closest('[data-next]')) { lock = false; paint(); K.fb(el, true, 'Archive suivante.'); return; } const k = e.target.closest('[data-k]'); if (!k || lock) return; const v = +k.dataset.k, r = R[i]; if (v !== r.bad) { K.fb(el, false, v < 0 ? 'Une ligne ne correspond pas. Compare signe par signe.' : r.bad < 0 ? 'Tout correspond. Refuser sans raison retarde un correctif.' : 'Cette ligne est bonne. Le problème est ailleurs.'); return; } lock = true; i++; next(el, R, i, r.w, paint, solve, b); });
  K.fb(el, true, o.intro || 'Une signature valide répond à « qui ? ». Il reste « quoi ? » et « à partir de quoi ? ».');
};
if (typeof module !== 'undefined') module.exports = W;
})(typeof window !== 'undefined' ? window : globalThis);

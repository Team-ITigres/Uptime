/* Uptime · Continuité et reprise — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .rl-g-* dans course.css.
   Les comparaisons portent sur des index, des identifiants ou des nombres, jamais sur un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, CRL = G.CRL; const { esc, shuffle } = K; const { H } = CRL.util, strip = CRL.strip || (() => '');
const box = (el, html) => { el.innerHTML = `<div class="game rl-gk">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };

// ===================================================================== 1. Ce qui reste à l'informatique : régler la reprise la plus longue qui tient encore
// opts.rounds = [{ t, p, mtd, dec, wrt, w }]
W.rlFit = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, v = 1; const b = box(el, '<div class="rl-g-body"></div>'), body = b.querySelector('.rl-g-body');
  const bar = () => { const r = R[i]; body.querySelector('[data-bar]').innerHTML = strip([['s1', r.dec, 'Décider'], ['s2', v, 'Outil en route'], ['s3', r.wrt, 'Travail à jour']], r.mtd); body.querySelector('[data-v]').textContent = H(v); };
  const paint = () => { const r = R[i]; v = 1; body.innerHTML = `<div class="rl-g-say"><b>${esc(r.t)}</b>${r.p}</div><div data-bar></div><label class="rl-g-sl"><span>Délai de reprise de l’outil<b data-v></b></span><input type="range" min="1" max="${r.mtd + 4}" step="1" value="1" aria-label="Délai de reprise, en heures"></label><button type="button" class="btn sm" data-ok>C’est le plus long qui tient</button>`; bar(); };
  paint();
  b.addEventListener('input', e => { if (e.target.type === 'range') { v = +e.target.value; bar(); } });
  b.addEventListener('click', e => { if (!e.target.closest('[data-ok]')) return; const r = R[i], best = r.mtd - r.dec - r.wrt;
    if (v > best) { K.fb(el, false, `Trop tard de ${H(v - best)}. L’outil est revenu à temps, le travail non.`); return; } if (v < best) { K.fb(el, false, `Cela tient, avec ${H(best - v)} de trop. Aller plus vite que nécessaire se paie tous les ans. Cherche la limite.`); return; }
    i++; if (i < R.length) { paint(); K.fb(el, true, `<b>${H(best)}.</b> ${r.w}`); } else { body.querySelectorAll('button,input').forEach(x => { x.disabled = true; }); K.fb(el, true, `<b>${H(best)}.</b> ${r.w}`); solve(); } });
  K.fb(el, true, o.intro || 'La limite appartient au métier. Tu ne disposes que de ce qui reste.');
};

// ===================================================================== 2. Relire une semaine : charger exactement les copies nécessaires
// opts.rounds = [{ t, p, set: [[lettre, jour]], need: [index], w }]
W.rlChain = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, on = []; const b = box(el, '<div class="rl-g-body"></div>'), body = b.querySelector('.rl-g-body');
  const paint = () => { const r = R[i]; body.innerHTML = `<div class="rl-g-say"><b>${esc(r.t)}</b>${r.p}</div><div class="rl-g-row">${r.set.map(([k, d, bad], j) => `<button type="button" class="rl-tape k${k} ${on.includes(j) ? 'on' : ''}" data-j="${j}" aria-pressed="${on.includes(j)}"><em aria-hidden="true"></em><b>${esc(CRL.MK[k][0])}</b><span>${esc(d)}</span><small>${bad ? 'Illisible' : on.includes(j) ? 'Chargée' : 'Sur l’étagère'}</small></button>`).join('')}</div><button type="button" class="btn sm" data-ok ${on.length ? '' : 'disabled'}>Relire</button>`; };
  paint();
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (t) { const j = +t.dataset.j; on = on.includes(j) ? on.filter(x => x !== j) : on.concat(j); paint(); return; } if (!e.target.closest('[data-ok]')) return;
    const r = R[i], miss = r.need.filter(j => !on.includes(j)), more = on.filter(j => !r.need.includes(j));
    if (on.some(j => r.set[j][2])) { K.fb(el, false, 'Le lecteur bute sur une copie illisible.'); return; }
    if (miss.length) { K.fb(el, false, r.set[miss[0]][0] === 'F' ? 'Rien à quoi appliquer ces changements : il manque la base.' : 'Il manque un maillon : la base s’ouvre dans un état plus ancien, ou pas du tout.'); return; }
    if (more.length) { K.fb(el, false, `Cela marche, mais ${more.length > 1 ? `${more.length} copies ne servaient` : 'une copie ne servait'} à rien. Un jour de panne, ce sont des heures.`); return; }
    i++; on = []; if (i < R.length) { paint(); K.fb(el, true, `<b>Base relue.</b> ${r.w}`); } else { body.querySelectorAll('button').forEach(x => { x.disabled = true; }); K.fb(el, true, `<b>Base relue.</b> ${r.w}`); solve(); } });
  K.fb(el, true, o.intro || 'Ni une de moins, ni une de plus.');
};

// ===================================================================== 3. La file d'attente : rouvrir dans l'ordre des limites, pas des cris
// opts.items = [{ t, say, lim: heures, base?: vrai si les autres en dépendent }]
W.rlQueue = (el, o = {}, solve = () => {}) => {
  const items = o.items.map((x, i) => Object.assign({ i }, x)), want = items.slice().sort((a, b) => (b.base ? 1 : 0) - (a.base ? 1 : 0) || a.lim - b.lim).map(x => x.i), show = shuffle(items.slice()), done = [];
  const b = box(el, '<div class="rl-g-body"></div>'), body = b.querySelector('.rl-g-body');
  const paint = () => { body.innerHTML = `${done.length ? `<ol class="rl-g-que">${done.map((k, n) => `<li><b>${n + 1}</b><span>${esc(items[k].t)}</span><em>${items[k].base ? 'Tous en dépendent' : `Limite : ${H(items[k].lim)}`}</em></li>`).join('')}</ol>` : ''}<p class="rl-g-lab">${done.length < items.length ? 'Qui rouvre ensuite ? Clique.' : ''}</p><div class="rl-g-row" style="flex-direction:column">${show.filter(x => !done.includes(x.i)).map(x => `<button type="button" class="rl-g-opt" data-i="${x.i}"><b>${esc(x.t)}</b><br>${x.say}</button>`).join('')}</div>`; };
  paint();
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t) return; const k = +t.dataset.i, exp = want[done.length];
    if (k !== exp) { t.classList.add('wrong'); K.fb(el, false, items[exp].base ? 'Il démarre, puis attend : il lui manque un service dont tout le monde dépend.' : items[k].lim >= items[exp].lim ? 'Quelqu’un d’autre atteint sa limite avant. Ne te fie pas au ton, regarde l’heure.' : 'Pas encore.'); return; }
    done.push(k); paint(); if (done.length === items.length) { K.fb(el, true, o.end || 'Bien.'); solve(); } else K.fb(el, true, items[k].w || 'Oui.'); });
  K.fb(el, true, o.intro || 'Cinq demandes à la fois. Une seule équipe.');
};

// ===================================================================== 4. Tombent-ils ensemble ? Éliminer les lieux de secours, sinistre après sinistre
// opts.sites = [{ t, d }], opts.rounds = [{ p, hit: [index éliminés], w }] ; il reste un seul lieu à la fin
W.rlSurvive = (el, o = {}, solve = () => {}) => {
  const S = o.sites, R = o.rounds; let i = 0, out = [], cur = []; const b = box(el, '<div class="rl-g-body"></div>'), body = b.querySelector('.rl-g-body');
  const paint = () => { const r = R[i]; body.innerHTML = `${r ? `<div class="rl-g-say"><b>Sinistre ${i + 1} sur ${R.length}</b>${r.p}</div><p class="rl-g-lab">Coche tous les lieux qui tombent avec nous, puis valide.</p>` : ''}<div class="rl-g-row">${S.map((s, k) => `<button type="button" class="rl-g-opt ${cur.includes(k) ? 'on' : ''} ${out.includes(k) ? 'wrong' : !r ? 'right' : ''}" data-k="${k}" aria-pressed="${cur.includes(k)}" ${out.includes(k) || !r ? 'disabled' : ''} style="flex:1 1 210px"><b>${esc(s.t)}</b><br>${esc(s.d)}</button>`).join('')}</div>${r ? '<button type="button" class="btn sm" data-ok>Le sinistre passe</button>' : ''}`; };
  paint();
  b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (t) { const k = +t.dataset.k; cur = cur.includes(k) ? cur.filter(x => x !== k) : cur.concat(k); paint(); return; } if (!e.target.closest('[data-ok]')) return; const r = R[i], hit = r.hit.filter(k => !out.includes(k));
    const miss = hit.find(k => !cur.includes(k)), more = cur.find(k => !hit.includes(k));
    if (miss != null) { K.fb(el, false, 'Un lieu que tu croyais debout est tombé aussi. Relis ce qu’il partage avec nous.'); return; } if (more != null) { K.fb(el, false, `« ${esc(S[more].t)} » n’a rien senti. Tu te prives d’un secours utile.`); return; }
    out = out.concat(hit); cur = []; i++; paint(); if (i >= R.length) { K.fb(el, true, `${r.w} <b>${o.end || ''}</b>`); solve(); } else K.fb(el, true, r.w); });
  K.fb(el, true, o.intro || 'Un secours se choisit par ce qu’il ne partage pas avec nous.');
};

// ===================================================================== 5. L'échelle des essais : trouver tous les défauts sans dépasser les heures
// opts.max = heures ; les défauts et les formes viennent du modèle (CRL.FLW, CRL.FORM)
W.rlLadder = (el, o = {}, solve = () => {}) => {
  const F = CRL.FORM, D = CRL.FLW, max = o.max; let on = []; const b = box(el, '<div class="rl-g-body"></div>'), body = b.querySelector('.rl-g-body');
  const paint = () => { const h = on.reduce((s, k) => s + F[k].h, 0); body.innerHTML = `<div class="rl-g-row">${Object.keys(F).map(k => `<button type="button" class="rl-g-opt ${on.includes(k) ? 'on' : ''}" data-f="${k}" aria-pressed="${on.includes(k)}"><b>${esc(F[k].t)}</b><br>${F[k].h} h</button>`).join('')}</div><p class="rl-g-lab"><b>${h} h</b> sur ${max}. Défauts du plan :</p><div>${Object.values(D).map(([t, by]) => { const f = by.filter(k => on.includes(k)); return `<div class="rl-g-out"><b>${f.length ? 'Trouvé' : 'Caché'}</b><span>${esc(t)}</span></div>`; }).join('')}</div><button type="button" class="btn sm" data-ok style="margin-top:12px">Proposer ce programme</button>`; };
  paint();
  b.addEventListener('click', e => { const t = e.target.closest('[data-f]'); if (t) { const k = t.dataset.f; on = on.includes(k) ? on.filter(x => x !== k) : on.concat(k); paint(); return; } if (!e.target.closest('[data-ok]')) return; const h = on.reduce((s, k) => s + F[k].h, 0), miss = Object.values(D).find(([, by]) => !by.some(k => on.includes(k)));
    if (miss) { K.fb(el, false, `Un défaut reste caché : « ${esc(miss[0])} ». Quelle forme oblige quelqu’un à s’y cogner ?`); return; } if (on.includes('ful') && !on.includes('par')) { K.fb(el, false, 'Marion refuse : on ne coupe jamais la production avant un essai en parallèle réussi.'); return; } if (h > max) { K.fb(el, false, `Tout est trouvé, avec ${h - max} heures de trop. Deux essais se répètent.`); return; }
    body.querySelectorAll('button').forEach(x => { x.disabled = true; }); K.fb(el, true, o.w || 'Bien.'); solve(); });
  K.fb(el, true, o.intro || 'Le programme le plus court qui trouve tout.');
};
// ===================================================================== 6. Une leçon qui tient : assembler l'action, la personne, la date et la preuve
// opts.t = la gêne, opts.parts = [{ t: question, o: [[texte, 'ok' | ce qui cloche]] }]
W.rlLesson = (el, o = {}, solve = () => {}) => {
  const P = o.parts, pick = P.map(() => -1), ord = P.map(p => shuffle(p.o.map((x, k) => k))); const b = box(el, '<div class="rl-g-body"></div>'), body = b.querySelector('.rl-g-body');
  const paint = () => { body.innerHTML = `<div class="rl-g-say"><b>${esc(o.t)}</b>${P.map((p, i) => (pick[i] < 0 ? '…' : esc(p.o[pick[i]][0]))).join(', ')}.</div>${P.map((p, i) => `<p class="rl-g-lab">${esc(p.t)}</p><div class="rl-g-row">${ord[i].map(k => `<button type="button" class="rl-g-opt ${pick[i] === k ? 'on' : ''}" data-p="${i}" data-k="${k}" aria-pressed="${pick[i] === k}">${esc(p.o[k][0])}</button>`).join('')}</div>`).join('')}<button type="button" class="btn sm" data-ok ${pick.includes(-1) ? 'disabled' : ''}>Écrire cette leçon</button>`; };
  paint();
  b.addEventListener('click', e => { const t = e.target.closest('[data-p]'); if (t) { pick[+t.dataset.p] = +t.dataset.k; paint(); return; } if (!e.target.closest('[data-ok]') || pick.includes(-1)) return; const no = P.map((p, i) => p.o[pick[i]][1]).find(x => x !== 'ok');
    if (no) { K.fb(el, false, no); return; } body.querySelectorAll('button').forEach(x => { x.disabled = true; }); K.fb(el, true, o.w || 'Bien.'); solve(); });
  K.fb(el, true, o.intro || 'Quatre morceaux. Si l’un manque, la leçon se perd.');
};
})(typeof window !== 'undefined' ? window : globalThis);

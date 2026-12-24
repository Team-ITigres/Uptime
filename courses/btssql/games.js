/* Uptime · Des données et un site : SQL — mini-jeux propres au cours, contrat (el, opts, solve).
   Les réponses sont calculées par le moteur SQL du cours et comparées par indice ou par valeur, jamais par libellé affiché. */
(function (G) {
'use strict';
const GA = G.GAMES, K = G.GAMEKIT, X = G.BSQ, ENG = G.ENGINE, { fb, esc, shuffle } = K, { norm } = X.util;
const $ = (r, s) => r.querySelector(s), on = (el, a, f) => el.addEventListener('click', e => { const b = e.target.closest(`[data-${a}]`); if (b && !b.disabled) f(b.dataset[a], b); });
const fresh = pow => { const L = X.createLab({ id: 'jeu', setup: L0 => X.power(L0, pow || 1) }); return L; };
const ask = (L, sql) => X.run(X.sess({ now: L.now, db: L.db, ev: [] }, 'postgres'), sql, { via: 'jeu' });
const cell = (v, ty) => v == null ? '<i class="bq-null">NULL</i>' : esc(X.show(v, ty));
const tbl = (r, o = {}) => `<div class="bq-g-tw"><table class="bq-g-t"><thead><tr>${r.cols.map((c, j) => `<th scope="col" class="${X.isRight(c.ty) ? 'r' : ''}">${o.head ? o.head(c, j) : esc(c.n)}</th>`).join('')}</tr></thead><tbody>${r.rows.map((x, i) => `<tr ${o.tr ? o.tr(x, i) : ''}>${x.map((v, j) => `<td class="${X.isRight(r.cols[j].ty) ? 'r' : ''}">${o.td ? o.td(cell(v, r.cols[j].ty), i, j) : cell(v, r.cols[j].ty)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${r.cols.length}">Aucune ligne.</td></tr>`}</tbody></table></div>`;

// ===================================================================== 1. bqterm : le vrai terminal du cours, avec une consigne
// opts = { pow?, prep?: ['psql aurora'], sql?: préparation, goal: { t, c(L) }, steps?: [], tip?, win? }
GA.bqterm = (el, o = {}, solve = () => {}) => {
  const L = fresh(o.pow); if (o.sql) { X.prep(L, o.sql); L.db0 = X.util.clone(L.db); } let done = false;
  el.innerHTML = `<div class="game bq-g"><div class="bq-g-goal"><b>${o.goal.t}</b>${o.steps ? `<ol>${o.steps.map(s => `<li><code>${esc(s)}</code> <kbd>Entrée</kbd></li>`).join('')}</ol>` : ''}${o.tip ? `<p>${o.tip}</p>` : ''}</div><div class="bq-g-term"></div><div class="gfb" aria-live="polite"></div></div>`;
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L); } catch (e) { v = false; } if (v) { done = true; $(el, '.bq-g-goal').classList.add('y'); fb(el, true, `<b>Réussi.</b> ${o.win || 'Continue d\'essayer si tu veux : ce terminal repart à neuf à chaque visite.'}`); solve(); } };
  const t = G.Uptime.term.create({ E: ENG, L, name: 'srv-bdd', cid: 'btssql', banner: 'Terminal d\'entraînement : tu ne peux rien casser, il repart à neuf à chaque visite.', onCommand: check, onActivity: () => {} });
  $(el, '.bq-g-term').appendChild(t.el); t.show(); (o.prep || ['psql aurora']).forEach(c => t.run(c, { record: false })); L.ev.length = 0; if (G.matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  fb(el, true, 'La consigne se coche toute seule quand c\'est bon.'); el._bq = { L, t };
};

// ===================================================================== 2. bqtable : montrer une ligne, une colonne, une case
// opts.rounds = [{ q, want: ['row', i] | ['col', j] | ['cell', i, j], w }]
GA.bqtable = (el, o = {}, solve = () => {}) => {
  const L = fresh(), r = ask(L, o.sql || 'SELECT * FROM rencontre LIMIT 4'), R = o.rounds; let k = 0, done = false, hit = null;
  el.innerHTML = '<div class="game bq-g"><p class="bq-g-q"></p><div class="bq-g-mode" role="group" aria-label="Ce que tu montres"></div><div class="bq-g-tab"></div><div class="gfb" aria-live="polite"></div></div>'; let mode = 'cell';
  const draw = () => { $(el, '.bq-g-q').innerHTML = `<b>${k + 1} / ${R.length}.</b> ${R[k].q}`; $(el, '.bq-g-mode').innerHTML = [['row', 'une ligne'], ['col', 'une colonne'], ['cell', 'une case']].map(([m, t]) => `<button type="button" class="chip ${mode === m ? 'sel' : ''}" aria-pressed="${mode === m}" data-m="${m}">${t}</button>`).join('');
    const lit = (i, j) => hit && (hit[0] === 'row' ? hit[1] === i : hit[0] === 'col' ? hit[1] === j : hit[1] === i && hit[2] === j); $(el, '.bq-g-tab').innerHTML = tbl(r, { head: (c, j) => `<button type="button" class="${hit && hit[0] === 'col' && hit[1] === j ? 'lit' : ''}" data-at="-1,${j}">${esc(c.n)}</button>`, td: (h, i, j) => `<button type="button" class="${lit(i, j) ? 'lit' : ''}" data-at="${i},${j}">${h}</button>` }); };
  on(el, 'm', m => { mode = m; hit = null; draw(); }); on(el, 'at', a => { if (done) return; const [i, j] = a.split(',').map(Number); if (i < 0 && mode !== 'col') { mode = 'col'; } hit = mode === 'row' ? ['row', i] : mode === 'col' ? ['col', j] : ['cell', i, j]; const w = R[k].want, ok = JSON.stringify(w) === JSON.stringify(hit); draw();
    if (!ok) { fb(el, false, hit[0] !== w[0] ? { row: 'La question parle d\'un match entier : c\'est une <b>ligne</b>. Change de mode au-dessus du tableau.', col: 'On cherche la même information pour tous les matchs : c\'est une <b>colonne</b>. Change de mode au-dessus du tableau.', cell: 'Une seule valeur, pour un seul match : c\'est une <b>case</b>. Change de mode au-dessus du tableau.' }[w[0]] : 'La bonne forme, mais pas au bon endroit. Relis la question.'); return; }
    if (k < R.length - 1) { fb(el, true, `<b>Oui.</b> ${R[k].w}`); k++; const q = $(el, '.bq-g-q'); q.innerHTML = `<b>${k + 1} / ${R.length}.</b> ${R[k].q}`; } else { done = true; fb(el, true, `<b>Terminé.</b> ${R[k].w}`); solve(); } });
  draw(); fb(el, true, 'Choisis ce que tu montres (ligne, colonne ou case), puis clique dans le tableau.');
};

// ===================================================================== 3. bqwhere : jouer le rôle de la base, garder les bonnes lignes
// opts = { from, cols, rounds: [{ where, w }] } ; la bonne réponse vient du moteur
GA.bqwhere = (el, o = {}, solve = () => {}) => {
  const L = fresh(), R = o.rounds; let k = 0, pick = new Set(), done = false, wait = false, res = null, good = [];
  el.innerHTML = '<div class="game bq-g"><p class="bq-g-q"></p><div class="bq-g-tab"></div><p class="bq-g-btns"></p><div class="gfb" aria-live="polite"></div></div>';
  const load = () => { const f = ask(L, `SELECT (${R[k].where}) AS ok, ${o.cols} FROM ${o.from}`); good = f.rows.map(x => x[0]); res = { cols: f.cols.slice(1), rows: f.rows.map(x => x.slice(1)) }; pick = new Set(); wait = false; };
  const draw = () => { $(el, '.bq-g-q').innerHTML = `<b>${k + 1} / ${R.length}.</b> Clique sur les lignes à garder.<code class="bq-g-sql">${X.hl.sql(`SELECT * FROM ${o.show || o.from} WHERE ${R[k].where};`)}</code>`;
    $(el, '.bq-g-tab').innerHTML = tbl(res, { tr: (x, i) => `class="bq-g-row ${pick.has(i) ? 'keep' : ''} ${wait ? (good[i] === true) === pick.has(i) ? 'good' : 'bad' : ''}" data-row="${i}" tabindex="0" role="checkbox" aria-checked="${pick.has(i)}"` }); $(el, '.bq-g-btns').innerHTML = done ? '' : wait === 'next' ? '<button type="button" class="btn" data-next="1">Requête suivante</button>' : '<button type="button" class="btn" data-ok="1">Rendre ces lignes</button>'; };
  const flip = i => { if (done || wait === 'next') return; wait = false; pick.has(i) ? pick.delete(i) : pick.add(i); draw(); const n = el.querySelector(`[data-row="${i}"]`); if (n) n.focus({ preventScroll: true }); };
  on(el, 'row', i => flip(+i)); el.addEventListener('keydown', e => { const n = e.target.closest('[data-row]'); if (n && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); flip(+n.dataset.row); } });
  on(el, 'ok', () => { const err = good.findIndex((g, i) => (g === true) !== pick.has(i)); wait = true; if (err >= 0) { draw(); fb(el, false, good[err] == null ? '<b>Attention à la case vide.</b> La base ne peut pas répondre à la question : elle écarte la ligne.' : good[err] ? '<b>Il en manque.</b> Une ligne entourée en rouge répond « vrai » à la question.' : '<b>Une de trop.</b> Pose la question à la ligne entourée en rouge : la réponse est « faux ».'); return; } if (k < R.length - 1) wait = 'next'; else done = true; draw(); fb(el, true, `<b>${pick.size} ligne${pick.size > 1 ? 's' : ''}, comme la base.</b> ${R[k].w}`); if (done) solve(); });
  on(el, 'next', () => { k++; load(); draw(); fb(el, true, 'Nouvelle question, mêmes lignes.'); });
  load(); draw(); fb(el, true, 'Tu es la base de données. Pose la question à chaque ligne.');
};

// ===================================================================== 4. bqsplit : découper un tableau fourre-tout en tables
// opts = { tables: ['client', …], cols: [[nom, exemple, indice, explication]] }
GA.bqsplit = (el, o = {}, solve = () => {}) => {
  const T = o.tables, C = o.cols, order = shuffle(C.map((_, i) => i)), put = {}; let cur = null, done = false;
  el.innerHTML = '<div class="game bq-g"><div class="bq-g-pool" aria-label="Colonnes à ranger"></div><div class="bq-g-boxes"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { $(el, '.bq-g-pool').innerHTML = order.filter(i => put[i] == null).map(i => `<button type="button" class="chip ${cur === i ? 'sel' : ''}" aria-pressed="${cur === i}" data-c="${i}"><b>${esc(C[i][0])}</b><small>${esc(C[i][1])}</small></button>`).join('') || '<p>Tout est rangé.</p>';
    $(el, '.bq-g-boxes').innerHTML = T.map((t, k) => `<button type="button" class="bq-g-box" data-t="${k}"><b>${esc(t)}</b><ul>${C.map((c, i) => put[i] === k ? `<li>${esc(c[0])}</li>` : '').join('')}</ul></button>`).join(''); };
  on(el, 'c', i => { cur = cur === +i ? null : +i; draw(); if (cur != null) fb(el, true, `Où ranger « ${esc(C[cur][0])} » ? Clique sur une table.`); });
  on(el, 't', k => { if (done) return; if (cur == null) { fb(el, false, 'Choisis d\'abord une colonne, en haut.'); return; } const c = C[cur]; if (+k !== c[2]) { fb(el, false, `<b>Pas là.</b> ${c[3]}`); return; } put[cur] = +k; cur = null; const left = C.length - Object.keys(put).length; draw(); if (left) fb(el, true, `<b>Oui.</b> ${c[3]}`); else { done = true; fb(el, true, `<b>Tableau découpé.</b> ${o.win || ''}`); solve(); } });
  draw(); fb(el, true, o.intro || 'Clique sur une colonne, puis sur la table où elle doit vivre.');
};

// ===================================================================== 5. bqlink : suivre une clé étrangère à la main
// opts = { left: { t, sql }, right: { t, sql }, fk, rounds: [{ i, w }], q(row) }
GA.bqlink = (el, o = {}, solve = () => {}) => {
  const L = fresh(), A = ask(L, o.left.sql), B = ask(L, o.right.sql), fk = A.cols.findIndex(c => c.n === o.fk), val = v => String(X.sql.store(v)); let k = 0, done = false, bad = -1; const R = o.rounds, found = [];
  el.innerHTML = '<div class="game bq-g"><p class="bq-g-q"></p><div class="bq-g-two"><div><h4></h4><div class="bq-g-l"></div></div><div><h4></h4><div class="bq-g-r"></div></div></div><div class="gfb" aria-live="polite"></div></div>';
  const heads = el.querySelectorAll('h4'); heads[0].textContent = 'Table ' + o.left.t; heads[1].textContent = 'Table ' + o.right.t;
  const draw = () => { const i = done ? -1 : R[k].i; $(el, '.bq-g-q').innerHTML = done ? 'Les deux tables sont reliées.' : `<b>${k + 1} / ${R.length}.</b> Suis le numéro surligné, à gauche : clique sur la ligne qu'il désigne, à droite.`;
    $(el, '.bq-g-l').innerHTML = tbl(A, { tr: (x, n) => n === i ? 'class="on"' : found.some(f => f[0] === n) ? 'class="good"' : '', td: (h, n, j) => n === i && j === fk ? `<mark>${h}</mark>` : h }); $(el, '.bq-g-r').innerHTML = tbl(B, { tr: (x, n) => `class="bq-g-row ${found.some(f => f[1] === n) ? 'good' : ''} ${bad === n ? 'bad' : ''}" data-row="${n}" tabindex="0" role="button"` }); };
  const hit = n => { if (done) return; const want = val(A.rows[R[k].i][fk]); if (val(B.rows[n][0]) !== want) { bad = n; draw(); fb(el, false, `Cette ligne porte le numéro ${esc(val(B.rows[n][0]))}. Cherche ${esc(want)} dans la colonne <code>${esc(B.cols[0].n)}</code>.`); return; } bad = -1; found.push([R[k].i, n]); const w = R[k].w; if (k < R.length - 1) k++; else done = true; draw(); fb(el, true, `<b>Trouvé.</b> ${w}`); if (done) solve(); };
  on(el, 'row', n => hit(+n)); el.addEventListener('keydown', e => { const n = e.target.closest('[data-row]'); if (n && e.key === 'Enter') { e.preventDefault(); hit(+n.dataset.row); } }); draw(); fb(el, true, 'Tu fais ici, à la main, ce que JOIN fera pour toi.');
};

// ===================================================================== 6. bqbuild : composer une requête avec des morceaux
// opts = { rounds: [{ q, parts: ['SELECT nom', …], want: 'requête de référence', order?, w }] } ; plusieurs ordres peuvent convenir : la base tranche
GA.bqbuild = (el, o = {}, solve = () => {}) => {
  const L = fresh(), R = o.rounds; let k = 0, put = [], mix = [], done = false, wait = false;
  el.innerHTML = '<div class="game bq-g"><p class="bq-g-q"></p><div class="bq-g-line" aria-live="polite"></div><div class="bq-g-pool"></div><p class="bq-g-btns"></p><div class="bq-g-res"></div><div class="gfb" aria-live="polite"></div></div>';
  const src = () => put.map(i => R[k].parts[i]).join('\n'), init = () => { put = []; mix = shuffle(R[k].parts.map((_, i) => i)); wait = false; $(el, '.bq-g-res').innerHTML = ''; };
  const draw = () => { $(el, '.bq-g-q').innerHTML = `<b>${k + 1} / ${R.length}.</b> ${R[k].q}`; $(el, '.bq-g-line').innerHTML = `<pre>${put.length ? X.hl.sql(src()) + (wait ? ';' : '') : '<span>Ta requête apparaîtra ici.</span>'}</pre>`; $(el, '.bq-g-pool').innerHTML = wait || done ? '' : mix.map(i => `<button type="button" class="chip mono" data-p="${i}" ${put.includes(i) ? 'disabled' : ''}>${esc(R[k].parts[i])}</button>`).join(''); $(el, '.bq-g-btns').innerHTML = done ? '' : wait ? '<button type="button" class="btn" data-next="1">Question suivante</button>' : `<button type="button" class="btn" data-run="1" ${put.length ? '' : 'disabled'}>Envoyer à la base</button> <button type="button" class="btn ghost" data-back="1" ${put.length ? '' : 'disabled'}>Retirer le dernier</button>`; };
  on(el, 'p', i => { put.push(+i); draw(); }); on(el, 'back', () => { put.pop(); draw(); }); on(el, 'next', () => { k++; init(); draw(); fb(el, true, 'Nouvelle question. Un morceau peut être un piège.'); });
  on(el, 'run', () => { const r = ask(L, src()); if (r.err) { const t = X.errText(src(), r.err); $(el, '.bq-g-res').innerHTML = `<pre class="err" lang="en">${esc(t)}</pre>`; fb(el, false, X.aide(t) || 'La base n\'a pas compris. Regarde le signe ^.'); return; } if (!r.cols) return; const w = ask(L, R[k].want), st = x => x.rows.map(y => y.map(X.sql.store)); $(el, '.bq-g-res').innerHTML = tbl({ cols: r.cols, rows: r.rows.slice(0, 6) }) + (r.rows.length > 6 ? `<p>… ${r.rows.length} lignes en tout.</p>` : '');
    if (X.same(st(r), st(w), { exact: true, order: R[k].order })) { if (k < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>C'est la bonne réponse.</b> ${R[k].w}`); if (done) solve(); } else fb(el, false, '<b>La base a répondu, mais à une autre question.</b> Compare le résultat avec la demande : une ligne de trop, une colonne en moins, un ordre différent ?'); });
  init(); draw(); fb(el, true, 'Clique sur les morceaux dans l\'ordre où ils s\'écrivent. L\'un d\'eux peut être de trop.');
};

// ===================================================================== 7. bqinject : la même recherche, collée puis préparée
const TESTS = [{ t: 'Chercher <b>Bruno</b>, normalement', w: 'Deux visites, comme prévu.' }, { t: 'Chercher <b>L\'Hermite</b>, un vrai nom', w: 'L\'apostrophe du nom ferme le texte trop tôt : la suite n\'a plus de sens, la base refuse.' }, { t: 'Taper <b>\' OR \'1\'=\'1</b>', w: '« Le guide n\'a pas de nom, ou bien 1 égale 1 ». La seconde partie est toujours vraie : tout sort. La <b>valeur</b> est devenue un morceau de la <b>question</b>.' }, { t: 'Passer en <b>requête préparée</b>, puis envoyer de nouveau <b>\' OR \'1\'=\'1</b>', w: 'Aucun guide ne porte ce nom : zéro ligne. La question était déjà fixée, le visiteur n\'a pu fournir qu\'une valeur.' }];
GA.bqinject = (el, o = {}, solve = () => {}) => {
  const L = fresh(); X.prep(L, X.VISITES); let k = 0, prep = false, v = '', out = '', done = false; const Q = 'SELECT jour, heure, guide FROM visite WHERE guide = ';
  el.innerHTML = `<div class="game bq-g"><ol class="bq-g-todo"></ol><div class="bq-g-mode" role="group" aria-label="Façon d'écrire la page"></div><div class="bq-g-srch"><label for="bq-inj">Prénom du guide</label><input id="bq-inj" type="text" autocomplete="off" spellcheck="false"><button type="button" class="btn" data-go="1">Chercher</button></div><div class="bq-g-seen"></div><div class="bq-g-res"></div><div class="gfb" aria-live="polite"></div></div>`;
  const inp = $(el, 'input'); const seen = () => { $(el, '.bq-g-seen').innerHTML = `<small>${prep ? 'Ce que la base reçoit, en deux envois séparés' : 'Ce que la base reçoit, d\'un seul bloc'}</small><pre>${esc(Q)}${prep ? '<b>:q</b>' : `'<mark>${esc(v)}</mark>'`}</pre>${prep ? `<pre>q vaut <mark>${esc(v)}</mark></pre>` : ''}`; };
  const draw = () => { $(el, '.bq-g-todo').innerHTML = TESTS.map((t, i) => `<li class="${i < k ? 'y' : i === k ? 'cur' : ''}">${t.t}</li>`).join(''); $(el, '.bq-g-mode').innerHTML = [['0', 'Valeur collée dans la requête'], ['1', 'Requête préparée']].map(([m, t]) => `<button type="button" class="chip ${prep === (m === '1') ? 'sel' : ''}" aria-pressed="${prep === (m === '1')}" data-md="${m}">${t}</button>`).join(''); seen(); $(el, '.bq-g-res').innerHTML = out; };
  const go = () => { v = inp.value.replace(/[’‘]/g, "'"); const r = prep ? X.run(X.sess({ now: L.now, db: L.db, ev: [] }, 'postgres'), Q + '$1', { params: [v], via: 'jeu' }) : ask(L, `${Q}'${v}'`); out = r.err ? `<pre class="err" lang="en">${esc(X.errText(`${Q}'${v}'`, r.err))}</pre>` : tbl(r); const n = r.err ? -1 : r.rows.length, x = norm(v).replace(/\s+/g, ''), hits = [!prep && x === 'bruno' && n === 2, !prep && r.err && /l'hermite/.test(x), !prep && n === 3 && /'or/.test(x), prep && n === 0 && /'or/.test(x)]; if (!done && hits[k]) { const w = TESTS[k].w; k++; done = k === TESTS.length; draw(); fb(el, true, `<b>${done ? 'Porte fermée.' : 'Vu.'}</b> ${w}`); if (done) solve(); } else { draw(); if (!done) fb(el, true, r.err ? 'La base a refusé. Lis le message, puis reprends l\'essai demandé.' : `${n} ligne${n > 1 ? 's' : ''}. Reprends l'essai surligné dans la liste.`); } };
  inp.addEventListener('input', () => { v = inp.value; seen(); }); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); } }); on(el, 'go', go); on(el, 'md', m => { prep = m === '1'; out = ''; draw(); });
  draw(); fb(el, true, 'Quatre essais, dans l\'ordre. La base est celle du jeu : rien ne sort d\'ici.');
};

// ===================================================================== 8. bqrights : donner juste ce qu'il faut
// opts.rounds = [{ who, need, tables: [...], want: { table: 'ra' }, w }]
const PR = [['r', 'SELECT', 'lire'], ['a', 'INSERT', 'ajouter'], ['w', 'UPDATE', 'modifier'], ['d', 'DELETE', 'supprimer']];
GA.bqrights = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, on1 = new Set(), done = false, wait = false;
  el.innerHTML = '<div class="game bq-g"><p class="bq-g-q"></p><div class="bq-g-tab"></div><pre class="bq-g-grant"></pre><p class="bq-g-btns"></p><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[k]; $(el, '.bq-g-q').innerHTML = `<b>${k + 1} / ${R.length}. Compte ${esc(r.who)}.</b> ${r.need}`; $(el, '.bq-g-tab').innerHTML = `<div class="bq-g-tw"><table class="bq-g-t"><thead><tr><th>Table</th>${PR.map(p => `<th><span lang="en">${p[1]}</span><small>${p[2]}</small></th>`).join('')}</tr></thead><tbody>${r.tables.map(t => `<tr><td><b>${esc(t)}</b></td>${PR.map(p => `<td><button type="button" class="bq-g-tk ${on1.has(t + p[0]) ? 'on' : ''}" role="switch" aria-checked="${on1.has(t + p[0])}" aria-label="${p[2]} dans ${esc(t)}" data-x="${esc(t + p[0])}"></button></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const G1 = r.tables.map(t => [t, PR.filter(p => on1.has(t + p[0])).map(p => p[1])]).filter(x => x[1].length); $(el, '.bq-g-grant').innerHTML = G1.length ? X.hl.sql(G1.map(([t, p]) => `GRANT ${p.join(', ')} ON ${t} TO ${r.who};`).join('\n')) : '<span>Aucun droit donné.</span>'; $(el, '.bq-g-btns').innerHTML = done ? '' : wait ? '<button type="button" class="btn" data-next="1">Compte suivant</button>' : '<button type="button" class="btn" data-ok="1">Donner ces droits</button>'; };
  on(el, 'x', x => { if (wait || done) return; on1.has(x) ? on1.delete(x) : on1.add(x); draw(); }); on(el, 'next', () => { k++; on1 = new Set(); wait = false; draw(); fb(el, true, 'Relis bien le besoin : rien de plus, rien de moins.'); });
  on(el, 'ok', () => { const r = R[k], need = new Set(r.tables.flatMap(t => [...(r.want[t] || '')].map(p => t + p))), miss = [...need].find(x => !on1.has(x)), more = [...on1].find(x => !need.has(x)), say = x => `<b>${PR.find(p => p[0] === x.slice(-1))[2]}</b> dans <code>${esc(x.slice(0, -1))}</code>`; if (miss) { fb(el, false, `Le travail est impossible : il manque « ${say(miss)} ».`); return; } if (more) { fb(el, false, `Un droit de trop : ${say(more)}. Si ce compte est volé, le voleur l'aura aussi.`); return; } if (k < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Juste ce qu'il faut.</b> ${r.w}`); if (done) solve(); });
  draw(); fb(el, true, 'Allume les droits nécessaires. Les commandes SQL s\'écrivent en dessous.');
};
})(typeof window !== 'undefined' ? window : globalThis);

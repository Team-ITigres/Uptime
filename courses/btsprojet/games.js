/* Uptime · Travailler en mode projet (BTS SIO SISR) — mini-jeux propres au cours (contrat : (el, opts, solve)). Styles : .pr-g-*.
   Les réponses se comparent par index ou par calcul, jamais par le texte affiché (la typographie française le modifie). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.PRJ; const esc = K.esc; const { num, parse, sgn } = X.util;
const fb = (el, ok, h) => K.fb(el, ok, h);
const shell = (el, intro, body) => { el.innerHTML = `<div class="game pr-g"><p class="pr-g-in">${intro}</p>${body}<div class="gfb" aria-live="polite"></div></div>`; };
const go = (t, a = 'v') => `<button type="button" class="btn sm" data-${a}>${t}</button>`;

// ===================================================================== 1. Le triangle : délai, coût, périmètre
// opts.rounds : [{ t, w: semaines max, c: budget max, p: postes minimum, win }]
W.prTriangle = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, done = false; const S = { p: 12, w: 4, n: 1 };
  shell(el, 'Règle les trois curseurs jusqu\'à ce que tout passe au vert.', '<div class="pr-g-tri"><p class="sc"></p><div class="sl"></div><div class="out"></div></div><div class="pr-g-bar">' + go('Situation suivante', 'n') + '</div>');
  const $ = s => el.querySelector(s); const nx = $('[data-n]'); nx.hidden = true;
  const F = [['p', 'Postes installés (périmètre)', 4, 16, v => v], ['w', 'Semaines (délai)', 2, 8, v => v], ['n', 'Personnes (coût)', 1, 4, v => v]];
  $('.sl').innerHTML = F.map(([id, t, a, b]) => `<label><span>${t}</span><input type="range" min="${a}" max="${b}" data-s="${id}" value="${S[id]}"><b data-b="${id}"></b></label>`).join('');
  const draw = () => {
    const r = R[k]; const need = 2 * S.p + 4, can = 2 * S.w * S.n, cost = 600 * S.p + 250 * S.w * S.n; $('.sc').innerHTML = `<small>Situation ${k + 1} sur ${R.length}</small>${r.t}`; F.forEach(([id]) => { $(`[data-b=${id}]`).textContent = S[id]; });
    const T = [[can >= need, 'Travail faisable', `${need} jours nécessaires, ${can} disponibles`], [S.w <= r.w, 'Délai', `${S.w} semaines, ${r.w} au plus`], [cost <= r.c, 'Coût', `${num(cost)} €, ${num(r.c)} € au plus`], [S.p >= r.p, 'Périmètre', `${S.p} postes, ${r.p} au moins`]];
    $('.out').innerHTML = T.map(([ok, t, d]) => `<div class="${ok ? 'ok' : 'ko'}"><b>${t}</b><span>${d}</span></div>`).join('');
    if (T.every(x => x[0]) && nx.hidden && !done) { fb(el, true, `<b>Ça tient.</b> ${r.win}`); if (k < R.length - 1) nx.hidden = false; else { done = true; solve(); } } else if (!T.every(x => x[0])) { nx.hidden = true; if (!done) fb(el, false, 'Il reste au moins une case rouge. Bouge un curseur et regarde ce qui change ailleurs.'); }
  };
  el.addEventListener('input', e => { const s = e.target.dataset.s; if (s) { S[s] = +e.target.value; draw(); } });
  nx.addEventListener('click', () => { k++; nx.hidden = true; draw(); });
  draw();
};

// ===================================================================== 2. Chasse au flou : cliquer les mots qui ne se vérifient pas
// opts.rounds : [{ s: ['mot', …], bad: [index…], w, fix }]
W.prFlou = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const pick = new Set(); b.innerHTML = `<div class="pr-g pr-g-flou"><p>${r.s.map((w, i) => `<button type="button" data-w="${i}" aria-pressed="false">${esc(w)}</button>`).join(' ')}</p><div class="pr-g-bar">${go('Vérifier')}</div></div>`;
  b.addEventListener('click', e => {
    const w = e.target.closest('[data-w]'); if (w && !b.dataset.lock) { const i = +w.dataset.w; if (pick.has(i)) pick.delete(i); else pick.add(i); w.setAttribute('aria-pressed', pick.has(i)); return; }
    if (!e.target.closest('[data-v]') || b.dataset.lock) return; b.dataset.lock = 1; e.target.closest('[data-v]').disabled = true;
    b.querySelectorAll('[data-w]').forEach((x, i) => { x.disabled = true; if (r.bad.includes(i)) x.classList.add('bad'); else if (pick.has(i)) x.classList.add('wr'); });
    done(pick.size === r.bad.length && r.bad.every(i => pick.has(i)), `${r.w}<br>Version vérifiable : <b>${esc(r.fix)}</b>`);
  });
}, solve, 'Clique sur les morceaux que deux personnes pourraient comprendre différemment, puis vérifie.');

// ===================================================================== 3. Découper : couper une grosse tâche, voir quand un retard se voit
// opts : { days, max, pieces: nombre maximum de morceaux, name }
W.prCoupe = (el, o = {}, solve = () => {}) => {
  const N = o.days || 10, cut = new Set(); let done = false;
  shell(el, `« ${esc(o.name)} » : ${N} jours. Clique entre deux jours pour couper. But : aucun morceau de plus de ${o.max} jours, et ${o.pieces} morceaux au plus.`, `<div class="pr-g-cut"></div><p class="info"></p><div class="pr-g-bar">${go('Valider le découpage')}</div>`);
  const parts = () => { const c = [0].concat([...cut].sort((a, b) => a - b), N); return c.slice(1).map((x, i) => x - c[i]); };
  const draw = () => { let col = 0; const P = parts(); el.querySelector('.pr-g-cut').innerHTML = Array.from({ length: N }, (_, i) => { if (cut.has(i)) col++; return `${i ? `<button type="button" class="${cut.has(i) ? 'on' : ''}" data-c="${i}" aria-pressed="${cut.has(i)}" aria-label="Couper après le jour ${i}"></button>` : ''}<span class="c${col % 4}">${i + 1}</span>`; }).join(''); const m = Math.max(...P); el.querySelector('.info').innerHTML = `${P.length} morceau${P.length > 1 ? 'x' : ''} : ${P.join(' + ')} jours. Un retard peut rester caché pendant <b>${m} jour${m > 1 ? 's' : ''}</b>.`; };
  el.addEventListener('click', e => { if (done) return; const c = e.target.closest('[data-c]'); if (c) { const i = +c.dataset.c; if (cut.has(i)) cut.delete(i); else cut.add(i); draw(); return; } if (!e.target.closest('[data-v]')) return; const P = parts(); if (Math.max(...P) > o.max) { fb(el, false, `Un morceau dure encore ${Math.max(...P)} jours. S'il prend du retard, tu ne le sauras qu'à la fin.`); return; } if (P.length > o.pieces) { fb(el, false, `${P.length} morceaux : c'est trop fin. Tu passerais plus de temps à tenir la liste qu'à travailler.`); return; } done = true; fb(el, true, o.win); solve(); });
  draw();
};

// ===================================================================== 4. Mini-Gantt : placer les barres
// opts.rounds : [{ t, days, end, tasks: [{ id, n, d, deps: [], who }], w }]
W.prBarres = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const st = {}; r.tasks.forEach(t => { st[t.id] = 0; }); const by = Object.fromEntries(r.tasks.map(t => [t.id, t]));
  const pbs = () => { const out = {}; for (const t of r.tasks) { const p = []; for (const d of t.deps) if (st[t.id] < st[d] + by[d].d) p.push(`doit attendre « ${by[d].n} »`); for (const u of r.tasks) if (u.id !== t.id && u.who === t.who && st[t.id] < st[u.id] + u.d && st[u.id] < st[t.id] + t.d) p.push(`${t.who} fait déjà « ${u.n} »`); if (st[t.id] + t.d > r.end) p.push(`finit après le jour ${r.end}`); if (p.length) out[t.id] = p[0]; } return out; };
  const draw = () => { const P = pbs(); b.innerHTML = `<div class="pr-g pr-g-bars" style="--n:${r.days}"><p>${r.t}</p><div class="hd"><span></span><div>${Array.from({ length: r.days }, (_, i) => `<i class="${i + 1 === r.end ? 'end' : ''}">${i + 1}</i>`).join('')}</div><span></span></div>${r.tasks.map((t, k) => `<div class="rw ${P[t.id] ? 'ko' : 'ok'}"><span><b>${esc(t.n)}</b><small>${esc(t.who)}, ${t.d} j${t.deps.length ? `, après ${t.deps.map(d => '« ' + by[d].n + ' »').map(esc).join(' et ')}` : ''}</small></span><div class="tr">${Array.from({ length: r.days }, (_, i) => `<i class="${i + 1 === r.end ? 'end' : ''}"></i>`).join('')}<em class="c${k % 4}" style="left:calc(100% / var(--n) * ${st[t.id]});width:calc(100% / var(--n) * ${t.d})"></em></div><span class="mv"><button type="button" class="btn sm ghost" data-l="${t.id}" aria-label="Avancer ${esc(t.n)} d'un jour" ${st[t.id] ? '' : 'disabled'}>◀</button><button type="button" class="btn sm ghost" data-r="${t.id}" aria-label="Reculer ${esc(t.n)} d'un jour" ${st[t.id] + t.d < r.days ? '' : 'disabled'}>▶</button></span>${P[t.id] ? `<small class="pb">${esc(P[t.id])}</small>` : ''}</div>`).join('')}<div class="pr-g-bar">${go('Vérifier le planning')}</div></div>`; };
  draw();
  b.addEventListener('click', e => { if (b.dataset.lock) return; const l = e.target.closest('[data-l]'), g = e.target.closest('[data-r]'); if (l || g) { const id = (l || g).dataset[l ? 'l' : 'r']; st[id] += l ? -1 : 1; draw(); const n = b.querySelector(`[data-${l ? 'l' : 'r'}="${id}"]`); if (n) n.focus({ preventScroll: true }); return; } if (!e.target.closest('[data-v]')) return; const P = pbs(); if (Object.keys(P).length) { fb(el, false, `Il reste ${Object.keys(P).length} ligne(s) en rouge. Lis le motif sous la barre.`); return; } b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); done(true, r.w); });
}, solve, 'Décale les barres avec les flèches jusqu\'à ce que plus rien ne soit rouge.');

// ===================================================================== 5. Chemin critique : trouver les tâches sans marge, puis provoquer un retard
// opts : { tasks: [[id, nom, durée, [préd]]], win }
const cpm = T => { const by = Object.fromEntries(T.map(t => [t[0], t])); const es = {}, ls = {}; const E = id => es[id] != null ? es[id] : (es[id] = Math.max(0, ...by[id][3].map(d => E(d) + by[d][2]))); T.forEach(t => E(t[0])); const end = Math.max(...T.map(t => es[t[0]] + t[2])); const Lt = id => ls[id] != null ? ls[id] : (ls[id] = Math.min(end, ...T.filter(t => t[3].includes(id)).map(t => Lt(t[0]))) - by[id][2]); T.forEach(t => Lt(t[0])); return { es, ls, end }; };
W.prCritique = (el, o = {}, solve = () => {}) => {
  const T = o.tasks, late = {}; let done = false; const base = cpm(T); const pick = new Set(); const now = () => cpm(T.map(t => [t[0], t[1], t[2] + (late[t[0]] || 0), t[3]])); const max = base.end + 4;
  shell(el, 'Clique « + 1 jour » pour retarder une tâche et regarde la date de fin. Coche ensuite toutes celles qui repoussent la fin <b>dès le premier jour</b> de retard.', `<div class="pr-g-crit"></div><div class="pr-g-bar">${go('Remettre à zéro', 'z')}${go('Vérifier')}</div>`);
  const draw = () => { const c = now(); el.querySelector('.pr-g-crit').innerHTML = `<p class="fin ${c.end > base.end ? 'ko' : ''}">Fin du projet : jour <b>${c.end}</b>${c.end > base.end ? ` (prévu : jour ${base.end})` : ''}</p>${T.map(t => { const d = t[2] + (late[t[0]] || 0); return `<div class="rw"><label><input type="checkbox" data-k="${t[0]}" ${pick.has(t[0]) ? 'checked' : ''} ${done ? 'disabled' : ''}><span>${esc(t[1])}</span></label><div class="tr"><em class="${done && base.es[t[0]] === base.ls[t[0]] ? 'cr' : ''}" style="left:${100 * c.es[t[0]] / max}%;width:${100 * d / max}%">${d} j</em></div><button type="button" class="btn sm ghost" data-p="${t[0]}" ${late[t[0]] >= 2 ? 'disabled' : ''} aria-label="Retarder ${esc(t[1])} d'un jour">+ 1 jour</button></div>`; }).join('')}`; };
  el.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { if (e.target.checked) pick.add(k); else pick.delete(k); } });
  el.addEventListener('click', e => { const p = e.target.closest('[data-p]'); if (p) { late[p.dataset.p] = (late[p.dataset.p] || 0) + 1; const c = now(); draw(); if (!done) fb(el, c.end === base.end, c.end === base.end ? 'La fin ne bouge pas : cette tâche avait de la marge.' : `La fin passe au jour ${c.end}.`); return; } if (e.target.closest('[data-z]')) { Object.keys(late).forEach(k => delete late[k]); draw(); return; } if (!e.target.closest('[data-v]') || done) return; const C = T.filter(t => base.es[t[0]] === base.ls[t[0]]).map(t => t[0]); if (pick.size === C.length && C.every(x => pick.has(x))) { done = true; Object.keys(late).forEach(k => delete late[k]); draw(); fb(el, true, o.win); solve(); } else fb(el, false, `${pick.size > C.length ? 'Tu en as coché trop.' : pick.size < C.length ? 'Il en manque.' : 'Le compte y est, mais pas les bonnes.'} Remets à zéro, puis retarde les tâches une par une.`); });
  draw();
};

// ===================================================================== 6. Carte des risques : poser un risque dans la bonne case
// opts.rounds : [{ t, d, p: [min, max], i: [min, max], w }]
W.prCarte = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const P = ['Presque impossible', 'Possible', 'Probable', 'Presque certain'], I = ['Gênant', 'Sensible', 'Grave', 'Le projet échoue'];
  b.innerHTML = `<div class="pr-g pr-g-map"><div class="q"><b>${esc(r.t)}</b><p>${r.d}</p></div><div class="gr" role="group" aria-label="Carte des risques"><span class="yl">Probabilité</span>${[4, 3, 2, 1].map(p => `<span class="y">${P[p - 1]}</span>${[1, 2, 3, 4].map(i => `<button type="button" class="${X.level(p * i)}" data-p="${p}" data-i="${i}" aria-label="${P[p - 1]}, ${I[i - 1]}"></button>`).join('')}`).join('')}<span></span>${I.map(x => `<span class="x">${x}</span>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const c = e.target.closest('[data-p]'); if (!c || b.dataset.lock) return; b.dataset.lock = 1; const p = +c.dataset.p, i = +c.dataset.i; const ok = p >= r.p[0] && p <= r.p[1] && i >= r.i[0] && i <= r.i[1]; b.querySelectorAll('[data-p]').forEach(x => { x.disabled = true; const a = +x.dataset.p, z = +x.dataset.i; if (a >= r.p[0] && a <= r.p[1] && z >= r.i[0] && z <= r.i[1]) x.classList.add('good'); }); c.textContent = ok ? '✓' : '✗'; done(ok, `Criticité ${p} × ${i} = ${p * i}. ${r.w}`); });
}, solve, 'Clique dans la case qui correspond : la probabilité en hauteur, l\'impact en largeur.');

// ===================================================================== 7. Trop de cartes à la fois : simuler une semaine
// opts : { cards: nombre de cartes d'un jour }
W.prEncours = (el, o = {}, solve = () => {}) => {
  const N = o.cards || 5; const seen = {}; let n = 4, busy = false, done = false;
  shell(el, `Une personne, ${N} cartes d'un jour chacune, une semaine de 5 jours. Choisis combien de cartes elle mène <b>en même temps</b>, puis lance la semaine. Essaie au moins trois réglages.`, `<div class="pr-g-wip"><label><span>Cartes en même temps</span><input type="range" min="1" max="4" value="${n}"><b>${n}</b></label><div class="cs"></div><div class="pr-g-bar">${go('Lancer la semaine')}</div><table><thead><tr><th>En même temps</th><th>Cartes finies vendredi</th></tr></thead><tbody></tbody></table></div>`);
  const $ = s => el.querySelector(s); const paint = c => { $('.cs').innerHTML = c.map((v, i) => `<div class="${v >= 1 ? 'fin' : ''}"><span>Carte ${i + 1}</span><i><i style="width:${Math.min(100, v * 100)}%"></i></i></div>`).join(''); };
  const tab = () => { $('tbody').innerHTML = [1, 2, 3, 4].map(k => `<tr><td>${k}</td><td>${seen[k] == null ? '…' : `${seen[k]} sur ${N}`}</td></tr>`).join(''); };
  const run = () => { if (busy) return; busy = true; const c = Array(N).fill(0); let d = 0; const m = n; $('[data-v]').disabled = true; paint(c); const step = () => { const act = c.map((v, i) => i).filter(i => c[i] < 1).slice(0, m); act.forEach(i => { c[i] = Math.min(1, c[i] + X.SPEED(act.length)); if (1 - c[i] < 0.01) c[i] = 1; }); paint(c); d++; if (d < 5) { setTimeout(step, K.reduce() ? 0 : 330); return; } busy = false; $('[data-v]').disabled = false; seen[m] = c.filter(v => v >= 1).length; tab(); const k = Object.keys(seen).length; if (k >= 3 && seen[1] != null && !done) { done = true; fb(el, true, `<b>Une à la fois : ${seen[1]} cartes finies.</b> À quatre de front, tout est commencé et rien n'est livré. Changer sans cesse de sujet coûte du temps : il faut se rappeler où l'on en était.`); solve(); } else if (!done) fb(el, true, `${seen[m]} carte(s) finie(s) sur ${N}. ${seen[1] == null ? 'Essaie aussi une seule carte à la fois.' : 'Essaie encore un autre réglage.'}`); }; setTimeout(step, K.reduce() ? 0 : 200); };
  $('input').addEventListener('input', e => { n = +e.target.value; $('label b').textContent = n; }); $('[data-v]').addEventListener('click', run); paint(Array(N).fill(0)); tab(); fb(el, true, 'Tout commencer dès lundi, est-ce une bonne idée ? Vérifie.');
};

// ===================================================================== 8. Calculer un écart à partir d'une feuille de temps
// opts.rounds : [{ t, d: prévu, s: passé, r: restant, w }]
W.prEcart = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const max = Math.max(r.d, r.s + r.r) * 1.08; const w = v => 100 * v / max; b.innerHTML = `<form class="pr-g pr-g-gap" novalidate><b>${esc(r.t)}</b><div class="ln"><span>Prévu</span><div><i class="a" style="width:${w(r.d)}%">${num(r.d)} j</i></div></div><div class="ln"><span>Réel</span><div><i class="s" style="width:${w(r.s)}%">${num(r.s)} j passés</i>${r.r ? `<i class="r" style="width:${w(r.r)}%">${num(r.r)} j restants</i>` : ''}</div></div><label>Écart, en jours (avec un « − » si c'est de l'avance)<input type="text" inputmode="text" autocomplete="off" aria-label="Écart en jours"></label><button type="submit" class="btn sm">Vérifier</button></form>`;
  b.querySelector('form').addEventListener('submit', e => { e.preventDefault(); if (b.dataset.lock) return; const raw = b.querySelector('input').value.trim().replace(/[−–]/g, '-').replace(/^\+/, ''); const neg = raw.startsWith('-'); const v = parse(neg ? raw.slice(1) : raw); if (v == null) { fb(el, false, 'Écris un nombre, par exemple 2 ou −0,5.'); return; } b.dataset.lock = 1; b.querySelectorAll('input, button').forEach(x => { x.disabled = true; }); const good = Math.round((r.s + r.r - r.d) * 10) / 10; done(Math.abs((neg ? -v : v) - good) < 0.01, `${num(r.s)} + ${num(r.r)} − ${num(r.d)} = <b>${sgn(good)} jour${Math.abs(good) > 1 ? 's' : ''}</b>. ${r.w}`); });
}, solve, 'Écart = temps passé + travail restant − travail prévu.');

// ===================================================================== 9. Alléger un compte rendu : barrer ce qui n'aide pas le lecteur
// opts : { to, lines: [[texte, à garder ?, pourquoi]], win }
W.prBarrer = (el, o = {}, solve = () => {}) => {
  const out = new Set(); let done = false;
  shell(el, `Destinataire : <b>${esc(o.to)}</b>. Clique sur les phrases à barrer, celles qui n'aident pas cette personne à comprendre ou à décider.`, `<ol class="pr-g-cr">${o.lines.map((l, i) => `<li><button type="button" data-i="${i}" aria-pressed="false">${esc(l[0])}</button></li>`).join('')}</ol><div class="pr-g-bar">${go('Relire')}</div>`);
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b && !done) { const i = +b.dataset.i; if (out.has(i)) out.delete(i); else out.add(i); b.setAttribute('aria-pressed', out.has(i)); return; } if (!e.target.closest('[data-v]') || done) return; const bad = o.lines.map((l, i) => [l, i]).filter(([l, i]) => l[1] === out.has(i)); if (bad.length) { const [l, i] = bad[0]; fb(el, false, `« ${esc(l[0])} » : ${out.has(i) ? 'garde cette phrase. ' : 'cette phrase peut partir. '}${l[2]}${bad.length > 1 ? ` <i>(${bad.length} phrases à revoir)</i>` : ''}`); return; } done = true; fb(el, true, o.win); solve(); });
};

// ===================================================================== 10. Entraînement à l'oral : répondre, comparer, s'évaluer
// opts.qs : [{ q, but: ce que le jury cherche, weak, strong }]
W.prJury = (el, o = {}, solve = () => {}) => {
  const Q = o.qs, note = []; let k = 0, open = false; const LV = ['Je n\'ai pas su répondre', 'Réponse partielle', 'Bonne réponse', 'Très bonne réponse'];
  const draw = () => { const q = Q[k]; if (!q) { const bad = note.map((n, i) => [n, i]).filter(x => x[0] < 2); el.innerHTML = `<div class="game pr-g pr-g-jury"><h4>Ton bilan</h4><ul>${Q.map((x, i) => `<li class="n${note[i]}"><span>${esc(x.q)}</span><b>${LV[note[i]]}</b></li>`).join('')}</ul><div class="gfb"></div></div>`; fb(el, true, bad.length ? `Refais à voix haute ${bad.length > 1 ? `les ${bad.length} questions` : 'la question'} où tu as hésité, demain et dans une semaine.` : 'Refais l\'exercice dans une semaine, sans relire les réponses.'); solve(); return; }
    el.innerHTML = `<div class="game pr-g pr-g-jury"><small>Question ${k + 1} sur ${Q.length}</small><blockquote>${esc(q.q)}</blockquote><label>Ta réponse, en deux ou trois phrases (elle reste sur cet écran)<textarea rows="3"></textarea></label>${open ? `<div class="cmp"><p><b>Ce que le jury cherche</b>${esc(q.but)}</p><p class="wk"><b>Réponse faible</b>${esc(q.weak)}</p><p class="st"><b>Réponse solide</b>${esc(q.strong)}</p></div><p>Et la tienne ?</p><div class="pr-g-bar">${LV.map((t, i) => `<button type="button" class="btn sm ghost" data-n="${i}">${t}</button>`).join('')}</div>` : `<div class="pr-g-bar">${go('Comparer ma réponse')}</div>`}<div class="gfb"></div></div>`; };
  let txt = ''; el.addEventListener('click', e => { if (e.target.closest('[data-v]')) { txt = el.querySelector('textarea').value; if (txt.trim().length < 15) { fb(el, false, 'Essaie d\'abord, même maladroitement : c\'est en cherchant ses mots qu\'on progresse. Une phrase suffit.'); return; } open = true; draw(); el.querySelector('textarea').value = txt; return; } const n = e.target.closest('[data-n]'); if (n) { note.push(+n.dataset.n); k++; open = false; draw(); } }); draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

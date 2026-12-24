/* Uptime · Mettre un service à disposition (BTS SIO SISR) — mini-jeux propres au cours (contrat : (el, opts, solve)). Styles : .dp-g*.
   Les réponses se comparent par index ou par calcul, jamais par le texte affiché : la typographie française le modifie. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const esc = K.esc;
const fb = (el, ok, h) => K.fb(el, ok, h);
const shell = (el, intro, body) => { el.innerHTML = `<div class="game dp-g"><p class="dp-g-in">${intro}</p>${body}<div class="gfb" aria-live="polite"></div></div>`; };
const go = (t, a = 'v', x = '') => `<button type="button" class="btn sm" data-${a}="${x}">${t}</button>`;

// ===================================================================== 1. Le maillon cassé : tester une chaîne, puis désigner la cause
// opts.rounds : [{ t, links: [[nom, essai, réponse si bon, réponse si cassé]], bad: index, max: essais permis, w }]
// Un maillon placé après la panne répond « impossible à savoir » : c'est la notion de test bloqué.
W.dpMaillon = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const seen = {}; let left = r.max, over = false;
  const draw = () => {
    b.innerHTML = `<div class="dp-g dp-g-ch"><p>${r.t}</p><ol>${r.links.map((l, i) => { const s = seen[i]; return `<li class="${s || ''}"><b>${esc(l[0])}</b><small>${esc(l[1])}</small><span>${s === 'ok' ? esc(l[2]) : s === 'ko' ? esc(l[3]) : s === 'blq' ? 'Essai impossible : un maillon d\'avant ne répond pas.' : 'Pas encore essayé'}</span><div>${s || over ? '' : `<button type="button" class="btn sm ghost" data-t="${i}" ${left ? '' : 'disabled'}>Essayer</button>`}${over ? '' : `<button type="button" class="btn sm" data-c="${i}" aria-label="Désigner ${esc(l[0])} comme la cause">C'est lui</button>`}</div></li>`; }).join('')}</ol><p class="n">${over ? '' : left ? `Encore ${left} essai${left > 1 ? 's' : ''}.` : 'Plus d\'essai : désigne la cause.'}</p></div>`;
  };
  draw();
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-t]'), c = e.target.closest('[data-c]'); if (over) return;
    if (t && left) { const i = +t.dataset.t; left--; seen[i] = i < r.bad ? 'ok' : i === r.bad ? 'ko' : 'blq'; draw(); return; }
    if (c) { const i = +c.dataset.c; over = true; if (!seen[r.bad]) seen[r.bad] = 'ko'; draw(); done(i === r.bad, `${i === r.bad ? '' : `La cause était « ${esc(r.links[r.bad][0])} ». `}${r.w}`); }
  });
}, solve, 'Essaie des maillons, puis désigne celui qui est cassé.');

// ===================================================================== 2. Assembler un test, puis le faire lire à deux collègues
// opts.rounds : [{ t: exigence, p: [[libellé, [[texte, juste ?, remarque]]]], w }]
W.dpTest = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const S = r.p.map(() => -1); const at = i => r.p[i][1][S[i]];
  b.innerHTML = `<div class="dp-g dp-g-tst"><p>${r.t}</p>${r.p.map(([n, O], i) => `<fieldset><legend>${esc(n)}</legend>${O.map((x, k) => `<button type="button" data-p="${i}" data-k="${k}" aria-pressed="false">${esc(x[0])}</button>`).join('')}</fieldset>`).join('')}<div class="dp-g-bar">${go('Faire lire à Léa et à Hugo')}</div></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const p = e.target.closest('[data-p]');
    if (p) { S[+p.dataset.p] = +p.dataset.k; b.querySelectorAll(`[data-p="${p.dataset.p}"]`).forEach(x => x.setAttribute('aria-pressed', x === p)); return; }
    if (!e.target.closest('[data-v]')) return; if (S.includes(-1)) { fb(el, false, 'Il manque un morceau : choisis une proposition par ligne.'); return; }
    const i = S.findIndex((k, n) => !at(n)[1]); if (i >= 0) { fb(el, false, `<b>Léa et Hugo ne trouvent pas le même résultat.</b> ${esc(r.p[i][0])} : ${at(i)[2]}`); return; }
    b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); done(true, `Léa et Hugo font le même essai et donnent le même verdict. ${r.w}`);
  });
}, solve, 'Un bon test donne le même verdict, quelle que soit la personne qui le fait.');

// ===================================================================== 3. Le moule : préparer un disque, le copier, regarder les copies
W.dpMoule = (el, o = {}, solve = () => {}) => {
  // [clé, nom, présent au départ, doit être présent, ce que l'on voit sur les copies quand c'est faux]
  const I = [['win', 'Windows 11 et ses mises à jour', 1, 1, 'Les trois postes affichent un écran noir : sans système, rien ne démarre.'], ['off', 'Suite bureautique, lecteur PDF', 1, 1, 'Il faudra réinstaller la bureautique à la main sur chaque poste.'], ['notes', 'Les photos de vacances de Quentin', 1, 0, 'Sonia ouvre son poste et découvre Quentin en maillot de bain.'], ['id', 'Le nom « PC-MODELE » et son identifiant', 1, 0, 'Trois postes portent le même nom et le même identifiant : impossible de savoir lequel est lequel.'], ['bl', 'Le verrou de chiffrement du disque', 1, 0, 'La copie est refusée : le serveur ne sait pas lire un disque chiffré.'], ['ag', 'Le petit programme qui écoute le serveur', 0, 1, 'Les postes sont installés, mais ils n\'obéissent à personne : aucun logiciel ne pourra suivre.'], ['app', 'Comptoir 2.4.0, qui change souvent de version', 0, 0, 'L\'image sera périmée dès la prochaine version. Il faudrait la refaire à chaque fois.']];
  const S = Object.fromEntries(I.map(i => [i[0], !!i[2]])); let done = false;
  shell(el, 'Garde ou retire chaque élément du modèle, puis lance la copie sur trois postes.', '<div class="dp-g-mo"><div class="src"></div><div class="cp" aria-hidden="true"></div></div><div class="dp-g-bar">' + go('Copier sur trois postes') + '</div>');
  const draw = st => {
    el.querySelector('.src').innerHTML = I.map(([k, t]) => `<button type="button" data-i="${k}" aria-pressed="${S[k]}" ${done ? 'disabled' : ''}><i></i><span>${esc(t)}</span></button>`).join('');
    el.querySelector('.cp').innerHTML = [1, 2, 3].map(n => `<svg viewBox="0 0 90 70" class="${st || ''}"><rect x="5" y="5" width="80" height="48" rx="5"/><path d="M34 65h22M45 53v12"/><text x="45" y="34">${st === 'ok' ? 'BTQ-0' + n : st === 'ko' ? '?' : ''}</text></svg>`).join('');
  };
  el.addEventListener('click', e => {
    if (done) return; const i = e.target.closest('[data-i]'); if (i) { S[i.dataset.i] = !S[i.dataset.i]; draw(); const n = el.querySelector(`[data-i="${i.dataset.i}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if (!e.target.closest('[data-v]')) return; const bad = I.filter(x => S[x[0]] !== !!x[3]);
    if (bad.length) { draw('ko'); fb(el, false, `${bad[0][4]}${bad.length > 1 ? ` <i>(encore ${bad.length} points à revoir)</i>` : ''}`); return; }
    done = true; draw('ok'); fb(el, true, o.win || '<b>Trois postes identiques, trois noms différents.</b>'); solve();
  });
  draw();
};

// ===================================================================== 4. Composer la commande silencieuse, morceau par morceau
// opts.rounds : [{ t, good: [morceaux dans l'ordre], extra: [morceaux en trop], why: { morceau: effet si absent ou en trop }, w }]
W.dpCommande = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const all = K.shuffle(r.good.concat(r.extra || []).map((t, i) => ({ t, i }))), P = [];
  const draw = () => { b.innerHTML = `<div class="dp-g dp-g-cmd"><p>${r.t}</p><div class="ln" aria-label="Commande en construction"><b>C:\\&gt;</b>${P.map(i => `<button type="button" data-o="${i}" aria-label="Retirer">${esc(all.find(x => x.i === i).t)}</button>`).join('') || '<span>…</span>'}</div><div class="pl">${all.filter(x => !P.includes(x.i)).map(x => `<button type="button" data-a="${x.i}">${esc(x.t)}</button>`).join('')}</div><div class="dp-g-bar">${go('Lancer sur le poste d\'essai')}</div></div>`; };
  draw();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const a = e.target.closest('[data-a]'), x = e.target.closest('[data-o]'); if (a) { P.push(+a.dataset.a); draw(); return; } if (x) { P.splice(P.indexOf(+x.dataset.o), 1); draw(); return; }
    if (!e.target.closest('[data-v]')) return; const n = r.good.length, bad = P.find(i => i >= n), miss = r.good.findIndex((g, i) => !P.includes(i)); const w = i => (r.why || {})[i < n ? r.good[i] : r.extra[i - n]];
    if (bad != null) { fb(el, false, w(bad) || 'Un morceau n\'a rien à faire ici.'); return; } if (miss >= 0) { fb(el, false, P.length ? w(miss) || 'Il manque un morceau.' : 'Clique sur les morceaux, dans l\'ordre de la commande.'); return; }
    const k = P.findIndex((i, j) => i !== j); // les options qui suivent le fichier peuvent être dans n'importe quel ordre
    const free = r.free == null ? n : r.free; if (k >= 0 && k < free) { fb(el, false, `Tous les morceaux y sont, mais « ${esc(all.find(z => z.i === P[k]).t)} » n'est pas à sa place. Lis la commande à voix haute : attendre, quel outil, quelle action, quel fichier, puis les options.`); return; }
    b.dataset.lock = 1; b.querySelectorAll('button').forEach(z => { z.disabled = true; }); done(true, r.w);
  });
}, solve, 'Clique sur les morceaux pour écrire la commande. Un clic dans la ligne noire retire un morceau.');

// ===================================================================== 5. Un envoi par poste, ou un seul envoi pour tous
// opts.rounds : [{ t, n: postes, img: images différentes, min: minutes disponibles, a: 'dep' | 'multi', w }]
W.dpEnvoi = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, n = 1, done = false, moved = false; const T1 = 4, u = x => x * T1, m = x => 6;
  shell(el, 'Bouge le curseur : une copie occupe le réseau 4 minutes. En multicast, il faut 6 minutes, le temps que tous les postes se rejoignent.', `<div class="dp-g-env"><label><span>Nombre de postes</span><input type="range" min="1" max="20" value="1" aria-label="Nombre de postes"><b class="n">1</b></label><div class="br"><span>Déployer, poste par poste</span><i class="u"><em></em></i><b class="tu"></b><span>Multicast, un seul envoi</span><i class="m"><em></em></i><b class="tm"></b></div><p class="q"></p><div class="dp-g-bar">${go('Déployer', 'r', 'dep')}${go('Multicast', 'r', 'multi')}</div></div>`);
  const $ = s => el.querySelector(s); const draw = () => { $('.n').textContent = n; $('.u em').style.width = 100 * u(n) / 80 + '%'; $('.m em').style.width = 100 * m(n) / 80 + '%'; $('.tu').textContent = u(n) + ' min'; $('.tm').textContent = m(n) + ' min'; $('.q').innerHTML = done ? '' : `<small>Situation ${k + 1} sur ${R.length}</small>${R[k].t}`; $('.dp-g-bar').hidden = done; };
  el.addEventListener('input', e => { if (e.target.type === 'range') { n = +e.target.value; moved = true; draw(); } });
  el.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b || done) return; if (!moved) { fb(el, false, 'Bouge d\'abord le curseur, et regarde comment les deux barres évoluent.'); return; } const r = R[k]; if (b.dataset.r !== r.a) { fb(el, false, r.no); return; } k++; if (k === R.length) { done = true; draw(); fb(el, true, `${r.w} <b>Tu sais choisir.</b>`); solve(); } else { draw(); fb(el, true, r.w); } });
  draw();
};

// ===================================================================== 6. Le rayon des dégâts : régler la taille des vagues
// opts : { total, days: jours au plus, hit: postes touchés au plus, first: taille maximale de la première vague, kinds, win }
// Un défaut caché touche un modèle de poste. On le voit le soir de la première vague qui contient ce modèle.
W.dpRayon = (el, o = {}, solve = () => {}) => {
  const Kd = o.kinds || [['caisse', 2], ['bureau', 8], ['portable', 2]]; const D = o.days || 4; let done = false; const S = Array.from({ length: D }, () => Kd.map(() => 0));
  const left = k => Kd[k][1] - S.reduce((a, d) => a + d[k], 0);
  shell(el, `Répartis les ${Kd.reduce((a, x) => a + x[1], 0)} postes sur ${D} jours au plus. Un des trois modèles cache un défaut, mais tu ne sais pas lequel. On le découvre le soir de la première vague où il apparaît.`, `<div class="dp-g-ray"></div><div class="dp-g-bar">${go('Lancer le déploiement')}</div>`);
  const draw = () => { el.querySelector('.dp-g-ray').innerHTML = `<table><thead><tr><th scope="col">Modèle</th>${S.map((_, d) => `<th scope="col">Jour ${d + 1}</th>`).join('')}<th scope="col">Reste</th></tr></thead><tbody>${Kd.map(([n], k) => `<tr><th scope="row">${esc(n)}</th>${S.map((d, i) => `<td><button type="button" data-m="${i},${k}" aria-label="${esc(n)}, jour ${i + 1} : un de moins" ${d[k] && !done ? '' : 'disabled'}>−</button><b>${d[k]}</b><button type="button" data-p="${i},${k}" aria-label="${esc(n)}, jour ${i + 1} : un de plus" ${left(k) && !done ? '' : 'disabled'}>+</button></td>`).join('')}<td class="${left(k) ? 'ko' : 'ok'}">${left(k)}</td></tr>`).join('')}</tbody></table>`; };
  el.addEventListener('click', e => {
    if (done) return; const m = e.target.closest('[data-m]'), p = e.target.closest('[data-p]'); if (m || p) { const key = m ? 'm' : 'p', v = (m || p).dataset[key], [i, k] = v.split(',').map(Number); S[i][k] += m ? -1 : 1; draw(); const n = el.querySelector(`[data-${key}="${v}"]`); if (n && !n.disabled) n.focus({ preventScroll: true }); return; }
    if (!e.target.closest('[data-v]')) return; const r = Kd.findIndex((x, k) => left(k)); if (r >= 0) { fb(el, false, `Il reste ${left(r)} poste(s) « ${esc(Kd[r][0])} » sans date.`); return; }
    const hit = Kd.map((x, k) => { const f = S.findIndex(d => d[k]); return [k, S[f][k], f]; }); const w = hit.reduce((a, x) => x[1] > a[1] ? x : a);
    if (w[1] > (o.hit || 1)) { fb(el, false, `Si le défaut est sur le modèle « ${esc(Kd[w[0]][0])} », il casse <b>${w[1]} postes le même jour</b>, au jour ${w[2] + 1}. Fais passer un seul exemplaire d'abord.`); return; }
    const late = hit.find(x => x[2] > 0); if (late) { fb(el, false, `Le modèle « ${esc(Kd[late[0]][0])} » n'est essayé qu'au jour ${late[2] + 1}. S'il a un défaut, tu l'apprends tard. Mets un exemplaire de chaque modèle dès le premier jour.`); return; }
    done = true; draw(); fb(el, true, o.win); solve();
  });
  draw();
};

// ===================================================================== 7. Entraînement à l'oral : répondre, comparer, s'évaluer
// opts.qs : [{ q, but: ce que le jury cherche, weak, strong }]
W.dpJury = (el, o = {}, solve = () => {}) => {
  const Q = o.qs, note = []; let k = 0, open = false; const LV = ['À retravailler', 'En partie', 'Bonne réponse'];
  const draw = () => {
    const q = Q[k]; if (!q) { const bad = note.filter(n => n < 2).length; el.innerHTML = `<div class="game dp-g dp-g-jury"><h4>Ton bilan</h4><ul>${Q.map((x, i) => `<li class="n${note[i]}"><span>${esc(x.q)}</span><b>${LV[note[i]]}</b></li>`).join('')}</ul><div class="gfb"></div></div>`; fb(el, true, bad ? `Refais à voix haute ${bad > 1 ? `les ${bad} questions` : 'la question'} où tu as hésité, demain puis dans une semaine.` : 'Refais l\'exercice dans une semaine, sans relire les réponses.'); solve(); return; }
    el.innerHTML = `<div class="game dp-g dp-g-jury"><small>Question ${k + 1} sur ${Q.length}</small><blockquote>${esc(q.q)}</blockquote><label>Ta réponse, en deux ou trois phrases (elle reste sur cet écran)<textarea rows="3"></textarea></label>${open ? `<div class="cmp"><p><b>Ce que le jury cherche</b>${esc(q.but)}</p><p class="wk"><b>Réponse faible</b>${esc(q.weak)}</p><p class="st"><b>Réponse solide</b>${esc(q.strong)}</p></div><p>Et la tienne ?</p><div class="dp-g-bar">${LV.map((t, i) => `<button type="button" class="btn sm ghost" data-n="${i}">${t}</button>`).join('')}</div>` : `<div class="dp-g-bar">${go('Comparer ma réponse')}</div>`}<div class="gfb"></div></div>`;
  };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-v]')) { const txt = el.querySelector('textarea').value; if (txt.trim().length < 15) { fb(el, false, 'Essaie d\'abord, même maladroitement : une phrase suffit.'); return; } open = true; draw(); el.querySelector('textarea').value = txt; return; }
    const n = e.target.closest('[data-n]'); if (n) { note.push(+n.dataset.n); k++; open = false; draw(); }
  });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

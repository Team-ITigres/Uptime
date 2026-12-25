/* Uptime · Gouverner la sécurité — mini-jeux propres au cours (contrat (el, opts, solve)). Styles .gv-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, GV = G.GV; const { esc } = K;
const lock = b => { b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); };

// ===================================================================== 1. Quel pilier tombe ? opts.rounds = [{ t, a: [indices acceptés], w }]
W.gvPil = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  b.innerHTML = `<div class="gv-g"><div class="gv-g-case">${r.t}</div><div class="gv-g-pil" role="group" aria-label="Les cinq piliers">${GV.PILLARS.map((p, i) => `<button type="button" data-i="${i}"><b>${esc(p[1])}</b><small lang="en">${esc(p[0])}</small></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i, ok = r.a.includes(i); lock(b); b.querySelectorAll('[data-i]').forEach(x => { if (r.a.includes(+x.dataset.i)) x.classList.add('right'); }); if (!ok) t.classList.add('wrong'); const p = GV.PILLARS[r.a[0]]; done(ok, `${r.w} <span lang="en">${esc(p[0])}</span> : ${esc(p[2].toLowerCase())}`); });
}, solve, o.intro || 'Clique sur le pilier que l\'événement fait tomber en premier.');

// ===================================================================== 2. L'ordre des canons : cocher ceux qui sont touchés, le premier l'emporte
// opts.rounds = [{ t, inp: [canons touchés], w }]
W.gvCanon = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const cur = new Set();
  const draw = () => { const w = cur.size ? Math.min(...cur) : 0; b.innerHTML = `<div class="gv-g"><div class="gv-g-case">${r.t}</div><div class="gv-g-canon">${[1, 2, 3, 4].map(n => `<button type="button" data-n="${n}" class="${cur.has(n) ? 'on' : ''}" aria-pressed="${cur.has(n)}"><i>${GV.CANONS[n][0]}</i><span>${esc(GV.CANONS[n][2])}</span></button>`).join('')}</div><button type="button" class="gv-g-go" data-go ${w ? '' : 'disabled'}>${w ? `Le canon ${GV.CANONS[w][0]} l'emporte` : 'Coche les canons touchés'}</button></div>`; };
  draw();
  b.addEventListener('click', e => { if (b.dataset.lock) return; const t = e.target.closest('[data-n]'); if (t) { const n = +t.dataset.n; cur.has(n) ? cur.delete(n) : cur.add(n); draw(); const f = b.querySelector(`[data-n="${n}"]`); if (f) f.focus(); return; }
    if (!e.target.closest('[data-go]')) return; const w = Math.min(...cur), want = Math.min(...r.inp); lock(b); b.querySelectorAll('[data-n]').forEach(x => { if (+x.dataset.n === want) x.classList.add('right'); else if (+x.dataset.n === w) x.classList.add('wrong'); }); done(w === want, r.w); });
}, solve, o.intro || 'Coche tous les canons touchés par la situation. Le premier dans l\'ordre décide.');

// ===================================================================== 3. Réparer une règle : trouver le mot qui l'empêche d'être vérifiée, puis le remplacer
// opts.rounds = [{ parts: [morceaux], bad: index, why, fix: [propositions], a, w }]
W.gvPhrase = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let miss = 0, step = 0;
  const draw = (h = '') => { b.innerHTML = `<div class="gv-g"><div class="gv-g-case"><p class="gv-g-sent">${r.parts.map((p, i) => (step ? (i === r.bad ? '<b style="display:inline">[ … ]</b>' : esc(p)) : `<button type="button" data-i="${i}">${esc(p)}</button>`)).join(' ')}</p></div>${h ? `<p class="gv-g-out">${h}</p>` : ''}${step ? `<div class="gv-g-canon" style="margin-top:12px">${r.fix.map((f, i) => `<button type="button" data-f="${i}"><span>${esc(f)}</span></button>`).join('')}</div>` : ''}</div>`; };
  draw();
  b.addEventListener('click', e => { if (b.dataset.lock) return; const t = e.target.closest('[data-i]'), f = e.target.closest('[data-f]');
    if (t) { if (+t.dataset.i === r.bad) { step = 1; draw(r.why); } else { miss++; draw(`« ${esc(r.parts[+t.dataset.i])} » se vérifie très bien. Cherche les mots que deux personnes comprendraient différemment.`); } return; }
    if (!f) return; const i = +f.dataset.f; lock(b); b.querySelectorAll('[data-f]').forEach((x, k) => { if (k === r.a) x.classList.add('right'); else if (k === i) x.classList.add('wrong'); }); done(i === r.a && miss < 2, (i === r.a && miss >= 2 ? 'Bonne réparation, après plusieurs essais pour trouver le mot fautif. ' : '') + r.w); });
}, solve, o.intro || 'Clique sur les mots qui empêchent de vérifier la règle.');

// ===================================================================== 4. Le taux de clic qui ment : régler une campagne, observer quatre mesures
W.gvPhish = (el, o = {}, solve = () => {}) => {
  const S = { d: 2, p: 1, m: 0 }; const got = [false, false]; let won = false;
  const F = { d: ['Courriel', ['Très facile à repérer', 'Difficulté moyenne', 'Très difficile à repérer']], p: ['Destinataires', ['Siège seulement', 'Toute l\'entreprise']], m: ['Entre deux campagnes', ['Rien ne change', 'Vidéo annuelle', 'Séances au poste et bouton pour signaler']] };
  const calc = () => { const c = Math.round([7, 16, 27][S.d] * [0.85, 1][S.p] * [1, 0.98, 0.9][S.m]); const s = Math.round([5, 7, 8][S.d] * [1, 1][S.p] * [1, 1, 3.4][S.m]); return { c, s, t: S.m === 2 ? 9 : [190, 65, 41][S.d], q: S.p ? 392 : 236 }; };
  const draw = () => {
    const r = calc(); if (r.c <= 7 && S.m === 0) got[0] = true; if (got[0] && r.s >= 20) got[1] = true;
    el.innerHTML = `<div class="game gv-gx"><div class="gv-g"><div class="gv-g-ctrl">${Object.entries(F).map(([k, [t, l]]) => `<fieldset><legend>${t}</legend>${l.map((x, i) => `<button type="button" data-k="${k}" data-v="${i}" class="${S[k] === i ? 'on' : ''}" aria-pressed="${S[k] === i}">${x}</button>`).join('')}</fieldset>`).join('')}</div>
      <div class="gv-g-meters" aria-live="polite"><div><small>Cliquent</small><b>${r.c} %</b></div><div><small>Signalent</small><b>${r.s} %</b></div><div><small>Premier signalement</small><b>${r.t} min</b></div><div><small>Personnes testées</small><b>${r.q}</b></div></div>
      <div class="gv-g-out ${got[1] ? 'ok' : ''}">${!got[0] ? '<b>Défi 1.</b> Fais passer le taux de clic sous 8 % sans rien apprendre à personne.' : !got[1] ? '<b>Défi 1 réussi : le chiffre baisse, les gens n\'ont pas changé.</b><br><b>Défi 2.</b> Obtiens au moins 20 % de signalements.' : '<b>Voilà la vraie mesure.</b> Avec un courriel difficile, des gens cliqueront toujours. Ce qui protège Aurora, c\'est la première personne qui prévient, et le temps qu\'elle met.'}</div><p class="gv-g-note">Valeurs inventées pour l\'exercice, inspirées des quatre campagnes d\'Aurora.</p></div></div>`;
    if (got[1] && !won) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t) return; const k = t.dataset.k, v = t.dataset.v; S[k] = +v; draw(); const f = el.querySelector(`[data-k="${k}"][data-v="${v}"]`); if (f) f.focus(); });
  draw();
};

// ===================================================================== 5. Lire un courriel piégé : trouver les indices, sans accuser un détail normal
// opts = { from, subj, parts: [[texte, indice ? explication : null]], need }
W.gvMail = (el, o = {}, solve = () => {}) => {
  const hit = new Set(), no = new Set(); let msg = o.intro || 'Clique sur les indices. Tous les détails étranges n\'en sont pas.', won = false; const aide = () => (!won && no.size >= 2 && hit.size < total ? '<br><small>Cherche ce que l\'on te demande de faire, l\'adresse vers laquelle on t\'envoie, et la personne que l\'on t\'empêche d\'appeler.</small>' : ''); const total = o.parts.filter(p => p[1]).length;
  const draw = () => { el.innerHTML = `<div class="game gv-gx"><div class="gv-g"><div class="gv-g-mail"><header><b>${esc(o.from)}</b><br>${esc(o.subj)}</header>${o.parts.map((p, i) => (p[2] ? `<button type="button" data-i="${i}" class="${hit.has(i) ? 'hit' : no.has(i) ? 'no' : ''}">${esc(p[0])}</button>` : esc(p[0]))).join(' ')}</div><div class="gv-g-out ${won ? 'ok' : ''}" style="margin-top:12px" aria-live="polite">${msg}${aide()}<br><small>${hit.size} indice${hit.size > 1 ? 's' : ''} sur ${total}</small></div></div></div>`; };
  el.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || won) return; const i = +t.dataset.i, p = o.parts[i]; if (p[1]) hit.add(i); else no.add(i); msg = p[1] || p[2]; if (hit.size === total) { won = true; msg += `<br><b>${o.end}</b>`; } draw(); if (won) solve(); });
  draw();
};

// ===================================================================== 6. Quand couper ? Un curseur dans le temps, une conséquence de chaque côté
// opts.rounds = [{ t, ticks: [libellés], lo, hi, early, late, w }]
W.gvCut = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const n = r.ticks.length - 1; let v = r.start == null ? n : r.start;
  b.innerHTML = `<div class="gv-g"><div class="gv-g-case">${r.t}</div><div class="gv-g-line"><input type="range" min="0" max="${n}" step="1" value="${v}" aria-label="Moment choisi" aria-valuetext="${esc(r.ticks[v])}"><div class="gv-g-scale"><span>${esc(r.ticks[0])}</span><span>${esc(r.ticks[n])}</span></div></div><div class="gv-g-out" data-o aria-live="polite">${esc(r.ticks[v])}</div><button type="button" class="gv-g-go" data-go>Couper à ce moment</button></div>`;
  const i = b.querySelector('input'), out = b.querySelector('[data-o]');
  i.addEventListener('input', () => { v = +i.value; out.textContent = r.ticks[v]; i.setAttribute('aria-valuetext', r.ticks[v]); });
  b.querySelector('[data-go]').addEventListener('click', () => { if (b.dataset.lock) return; lock(b); i.disabled = true; const ok = v >= r.lo && v <= r.hi; out.className = 'gv-g-out ' + (ok ? 'ok' : 'ko'); const good = r.lo === r.hi ? r.ticks[r.lo] : `${r.ticks[r.lo]} ou ${r.ticks[r.hi]}`; out.textContent = ok ? r.ticks[v] : `Ton choix : ${r.ticks[v]}. Bon moment : ${good}.`; done(ok, (ok ? '' : (v < r.lo ? r.early : r.late) + ' ') + r.w); });
}, solve, o.intro || 'Déplace le curseur, à la souris ou avec les flèches du clavier, puis coupe les accès.');

// ===================================================================== 7. Un mot change la réponse : même situation, quatre questions
// opts = { s, o: [propositions], q: [[MOT, sens, index, explication]] }
W.gvMot = (el, o = {}, solve = () => {}) => K.rounds(el, o.q, (b, r, done) => {
  b.innerHTML = `<div class="gv-g"><div class="gv-g-case">${o.s}</div><p style="margin-bottom:10px">Que faut-il choisir si la question dit <b lang="en">${r[0]}</b> ? <small>(${r[1]})</small></p><div class="gv-g-split">${o.o.map((x, i) => `<button type="button" data-i="${i}">${esc(x)}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i; lock(b); b.querySelectorAll('[data-i]').forEach((x, k) => { if (k === r[2]) x.classList.add('right'); else if (k === i) x.classList.add('wrong'); }); done(i === r[2], r[3]); });
}, solve, 'Les propositions ne changent pas. La question, si.');
})(typeof window !== 'undefined' ? window : globalThis);

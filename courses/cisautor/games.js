/* Uptime · Autoriser, revoir et retirer les accès (certification CISSP) — mini-jeux propres au cours (contrat : (el, opts, solve)). Styles : .cia-g-*.
   1. ciaFait : quel fait fait basculer la réponse ? 2. ciaMasque : régler une ACL ; 3. ciaCombine : combiner des règles ;
   4. ciaMutation : trier les droits d'une mutation ; 5. ciaPiste : trouver la ligne qui prouve ; 6. ciaDecide : une décision et sa phrase.
   Les réponses se comparent par index ou par calcul, jamais par le texte affiché : la typographie française modifie les libellés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.CIAU, esc = K.esc;
const fb = (el, ok, h) => K.fb(el, ok, h), hit = (e, k) => e.target.closest(`[data-${k}]`);
const low = t => t.charAt(0).toLowerCase() + t.slice(1);
const shell = (el, intro, body) => { el.innerHTML = `<div class="game cia-g"><p class="cia-g-in">${intro}</p>${body}<div class="gfb" aria-live="polite"></div></div>`; };

// ===================================================================== 1. Un seul fait : la bonne modification fait basculer la réponse
// opts.rounds : [{ k: mécanisme, f: {faits de départ}, o: [[fait, valeur], …], w }] ; le verdict vient de X.six, comme dans la console
W.ciaFait = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const base = { own: 0, hab: 1, role: 0, svc: 1, hour: 0, site: 0, dev: 0, ...r.f }, v0 = X.six(base)[r.k]; let end = false;
  const chip = (k, f) => `<span class="cia-g-card"><small>${esc(X.FACT[k][0])}</small>${esc(X.FACT[k][1][f[k]])}</span>`;
  // les faits qui, changés seuls depuis la situation de départ, font bouger la réponse
  const eyes = () => Object.keys(X.FACT).filter(k => X.FACT[k][1].some((_, i) => i !== base[k] && X.six({ ...base, [k]: i })[r.k][0] !== v0[0])).map(k => esc(X.FACT[k][0].toLowerCase()));
  const draw = pick => {
    const f = pick == null ? base : { ...base, [r.o[pick][0]]: r.o[pick][1] }, v = X.six(f)[r.k];
    b.innerHTML = `<div class="cia-g"><p><b>${X.MECH[r.k][0]}</b> répond <b>${X.SAY[v0[0]].toLowerCase()}</b>. Quelle modification, et une seule, change cette réponse ?</p><div class="cia-g-fx">${Object.keys(X.FACT).map(k => chip(k, f)).join('')}</div><div class="cia-g-duo">${r.o.map(([k, val], i) => { const ok = X.six({ ...base, [k]: val })[r.k][0] !== v0[0]; return `<button type="button" class="cell ${end && ok ? 'ok' : end && i === pick ? 'ko' : ''}" data-i="${i}" ${end ? 'disabled' : ''}>${esc(X.FACT[k][0])} : ${esc(low(X.FACT[k][1][val]))}</button>`; }).join('')}</div>${pick == null ? '' : `<p class="cia-g-card v${v[0]}"><small>Réponse après ton changement</small>${X.SAY[v[0]]}. ${esc(v[1])}</p><p class="cia-g-in"><b>Ce que ${X.MECH[r.k][0]} regarde, dans cette situation :</b> ${eyes().join(', ') || 'aucun de ces faits, pris seul'}. Il ignore tout le reste.</p>`}</div>`;
  };
  b.addEventListener('click', e => { const t = hit(e, 'i'); if (!t || end) return; end = true; const i = +t.dataset.i, ok = X.six({ ...base, [r.o[i][0]]: r.o[i][1] })[r.k][0] !== v0[0]; draw(i); done(ok, r.w); });
  draw(null);
}, solve, o.intro || 'Un mécanisme ne regarde pas tout. Trouve ce qu\'il regarde.');

// ===================================================================== 2. Régler une ACL pour obtenir exactement le résultat demandé
// opts.rounds : [{ t: consigne, a: { u, go, g, m, o }, lock: [clés figées], want: { theo, jade, carla, marc }, w }]
const LN = [['u', 'user:theo:'], ['go', 'group::'], ['g', 'group:billetterie:'], ['m', 'mask::'], ['o', 'other::']], ST = { 0: '---', 4: 'r--', 6: 'rw-' }, WHO = { theo: ['Théo (nommé)', 'u'], jade: ['Jade (groupe du fichier)', 'go'], carla: ['Carla (billetterie)', 'g'], marc: ['Marc (les autres)', 'o'] };
W.ciaMasque = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const a = { ...r.a }; let end = false; const eff = k => { const z = WHO[k][1]; return z === 'o' ? a.o : a[z] & a.m; }, say = v => v & 2 ? 'lit et modifie' : v ? 'lit' : 'rien';
  const draw = () => { b.innerHTML = `<div class="cia-g"><p>${r.t}</p><div class="cia-g-acl"><span>user::rw-</span>${LN.map(([k, t]) => `<div>${t}${(r.lock || []).includes(k) ? ST[a[k]] : `<button type="button" class="cell" data-k="${k}" ${end ? 'disabled' : ''} aria-label="${t} ${ST[a[k]]}, changer">${ST[a[k]]}</button>`}${['u', 'go', 'g'].includes(k) && (a[k] & a.m) !== a[k] ? ` <b>#effective:${ST[a[k] & a.m]}</b>` : ''}</div>`).join('')}</div><div class="cia-g-fx">${Object.keys(WHO).map(k => `<span class="cia-g-card ${eff(k) === r.want[k] ? 'v1' : 'v0'}"><small>${WHO[k][0]}, voulu : ${say(r.want[k])}</small>${say(eff(k))}</span>`).join('')}</div></div>`; };
  b.addEventListener('click', e => { const t = hit(e, 'k'); if (!t || end) return; const k = t.dataset.k, s = [0, 4, 6]; a[k] = s[(s.indexOf(a[k]) + 1) % 3]; const ok = Object.keys(WHO).every(z => eff(z) === r.want[z]); if (ok) end = true; draw(); if (ok) done(true, r.w); else { const n = b.querySelector(`[data-k="${k}"]`); if (n) n.focus({ preventScroll: true }); } });
  draw();
}, solve, o.intro || 'Clique sur une ligne pour changer ses droits, jusqu\'à ce que les quatre personnes aient ce qu\'il faut.');

// ===================================================================== 3. Combiner des règles : trois algorithmes, une demande
// opts.rounds : [{ q: la demande, r: [[effet, texte, s'applique ?], …], alg: 'do' | 'po' | 'fa', def: 'deny' | 'permit', w }]
W.ciaCombine = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const on = r.r.filter(z => z[2]).map(z => z[0]); const v = (!on.length ? r.def : r.alg === 'do' ? on.includes('deny') ? 'deny' : 'permit' : r.alg === 'po' ? on.includes('permit') ? 'permit' : 'deny' : on[0]) === 'permit' ? 1 : 0; let end = false;
  const draw = p => { b.innerHTML = `<div class="cia-g"><p>${r.q}</p><div class="cia-g-line">${r.r.map(([ef, t, a], i) => `<div class="cia-g-rule ${ef} ${end && !a ? 'off' : ''}"><span>${i + 1}. ${ef === 'permit' ? 'Autoriser' : 'Refuser'} ${esc(t)}</span>${end ? `<small>${a ? 's\'applique' : 'ne s\'applique pas'}</small>` : ''}</div>`).join('')}</div><p><b>${X.ALG[r.alg][0]}</b> <span lang="en">(${X.ALG[r.alg][1]})</span>. Par défaut : ${r.def === 'permit' ? 'autoriser' : 'refuser'}.</p><div class="cia-g-duo">${[[1, 'Accordé'], [0, 'Refusé']].map(([k, t]) => `<button type="button" class="cell ${end && k === v ? 'ok' : end && k === p ? 'ko' : ''}" data-v="${k}" ${end ? 'disabled' : ''}>${t}</button>`).join('')}</div></div>`; };
  b.addEventListener('click', e => { const t = hit(e, 'v'); if (!t || end) return; end = true; const p = +t.dataset.v; draw(p); done(p === v, r.w); });
  draw();
}, solve, o.intro || 'Lis la demande, repère les règles qui s\'appliquent, puis combine-les.');

// ===================================================================== 4. La mutation : ce qui part, ce qui reste
// opts : { posts: [[date, poste, [[droit, à retirer ?, pourquoi], …]], …], win }
W.ciaMutation = (el, o = {}, solve = () => {}) => {
  const off = new Set(); let over = false; const all = o.posts.flatMap(([, , d], i) => d.map((z, j) => [i + ',' + j, z]));
  shell(el, o.intro, `<div class="cia-g-line"></div><div class="cia-g-bar"><button type="button" class="btn sm" data-ok>Valider la mutation</button></div>`);
  const draw = () => { el.querySelector('.cia-g-line').innerHTML = o.posts.map(([y, t, d], i) => `<div class="cia-g-post"><i>${esc(y)}</i><div><b>${esc(t)}</b><div>${d.map((z, j) => `<button type="button" class="cia-g-tag" data-t="${i},${j}" aria-pressed="${off.has(i + ',' + j)}" ${over ? 'disabled' : ''}>${esc(z[0])}</button>`).join('')}</div></div></div>`).join(''); };
  el.addEventListener('click', e => {
    const t = hit(e, 't'); if (t && !over) { const k = t.dataset.t; if (off.has(k)) off.delete(k); else off.add(k); draw(); const n = el.querySelector(`[data-t="${k}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if (!e.target.closest('[data-ok]') || over) return; const bad = all.find(([k, z]) => off.has(k) !== !!z[1]); if (bad) fb(el, false, `« ${esc(bad[1][0])} » : ${bad[1][2]}`); else { over = true; draw(); fb(el, true, o.win); solve(); }
  });
  draw();
};

// ===================================================================== 5. La piste : cliquer la ligne du journal qui prouve l'affirmation
// opts.rounds : [{ q, l: [lignes], a: [index acceptés], w }]
W.ciaPiste = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let end = false; b.innerHTML = `<div class="cia-g"><p><b>${r.q}</b></p><div class="cia-g-log">${r.l.map((l, i) => `<button type="button" data-l="${i}">${esc(l)}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = hit(e, 'l'); if (!t || end) return; end = true; const i = +t.dataset.l; b.querySelectorAll('[data-l]').forEach(n => { if (r.a.includes(+n.dataset.l)) n.classList.add('on'); n.disabled = true; }); done(r.a.includes(i), r.w); });
}, solve, o.intro || 'Une seule question : quelle ligne le prouve ?');

// ===================================================================== 6. Le bureau du décideur : une décision, puis la phrase qui la porte
/* opts : { doc: HTML où chaque phrase citable est notée [[n|texte]], rounds: [{ q, o: [propositions], a, m: [numéros de phrases acceptées], w }] }
   Il faut la bonne décision et une phrase qui la justifie : l'une sans l'autre ne compte pas. */
W.ciaDecide = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let c = null, m = null, end = false; const ord = K.shuffle(r.o.map((_, i) => i)); const doc = o.doc.replace(/\[\[(\d+)\|([^\]]+)\]\]/g, (z, n, t) => `<mark role="button" tabindex="0" data-m="${n}" aria-pressed="false">${t}</mark>`);
  b.innerHTML = `<div class="cia-g"><div class="cia-g-dec"><div class="doc">${doc}</div><div class="opts"><b>${r.q}</b>${ord.map(i => `<button type="button" class="cell" data-c="${i}" aria-pressed="false">${esc(r.o[i])}</button>`).join('')}<button type="button" class="btn sm" data-v disabled>Décider, avec cette phrase</button></div></div></div>`;
  const paint = () => { b.querySelectorAll('[data-c]').forEach(n => { const i = +n.dataset.c; n.setAttribute('aria-pressed', i === c); if (end) { n.disabled = true; if (i === r.a) n.classList.add('ok'); else if (i === c) n.classList.add('ko'); } }); b.querySelectorAll('mark').forEach(n => { const on = end ? r.m.includes(+n.dataset.m) : +n.dataset.m === m; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on); }); b.querySelector('[data-v]').disabled = end || c == null || m == null; };
  const mark = n => { if (end) return; m = +n.dataset.m; paint(); };
  b.addEventListener('click', e => {
    const k = hit(e, 'm'), q = hit(e, 'c'); if (k) mark(k); else if (q && !end) { c = +q.dataset.c; paint(); }
    else if (e.target.closest('[data-v]') && c != null && m != null && !end) { end = true; const oc = c === r.a, om = r.m.includes(m); paint(); done(oc && om, `${oc && !om ? 'La décision est bonne, mais cette phrase ne la porte pas. ' : ''}${r.w}`); }
  });
  b.addEventListener('keydown', e => { const k = hit(e, 'm'); if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mark(k); } });
}, solve, 'Choisis une décision, puis clique sur la phrase du document qui la justifie.');
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Dépanner : incidents et problèmes (BTS SIO SISR) — mini-jeux propres au cours (contrat (el, opts, solve)). Styles .bdp-g-*.
   Une réponse se compare par son index ou par l'état du simulateur, jamais par son texte affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.BDP, M = X.G0; const { esc, fb } = K, { ic } = X.con.c;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const frame = (el, html) => { el.innerHTML = `<div class="game bdp-g">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };
const suite = t => ` <button type="button" class="btn sm bdp-g-next">${t || 'Suite'}</button>`, tete = (k, n, h) => `<p class="bdp-g-q"><small>${k + 1} / ${n}</small> ${h}</p>`;

// ===================================================================== 1. Couper en deux : trouver le maillon cassé en trois essais
// opts.rounds = [{ p, ch: [maillons], a: index du premier maillon cassé, w }] ; essayer un maillon dit si tout marche jusqu'à lui compris
W.bdpCoupe = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, ok, ko, n, fini; const g = frame(el, '<div class="bdp-g-top"></div><div class="bdp-g-ch" role="group" aria-label="Chaîne de maillons"></div><div class="bdp-g-cnt"></div>');
  const max = () => Math.ceil(Math.log2(R[ri].ch.length));
  const draw = () => { const r = R[ri]; $(g, '.bdp-g-top').innerHTML = tete(ri, R.length, r.p); $(g, '.bdp-g-ch').innerHTML = r.ch.map((c, i) => { const s = i <= ok ? 'ok' : i >= ko ? (fini && i === r.a ? 'ici' : 'apres') : ''; return `<button type="button" data-i="${i}" class="${s}" ${fini || s ? 'disabled' : ''}><i></i><span>${esc(c)}</span></button>`; }).join(''); $(g, '.bdp-g-cnt').innerHTML = Array.from({ length: max() }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('') + `<span>${n} essai${n > 1 ? 's' : ''} sur ${max()}</span>`; };
  const start = () => { ok = -1; ko = R[ri].ch.length; n = 0; fini = false; draw(); fb(g, true, 'Clique sur un maillon pour essayer jusqu\'à lui. Vert : tout passe jusque-là. Gris : la panne est avant, ou ici.'); };
  g.addEventListener('click', e => {
    if (e.target.closest('.bdp-g-next')) { if (e.target.dataset.r == null) ri++; start(); return; } const b = e.target.closest('[data-i]'); if (!b || fini) return; const i = +b.dataset.i, r = R[ri]; n++; if (i < r.a) ok = i; else ko = i;
    if (ko - ok === 1) { fini = true; draw(); const bon = n <= max(); if (bon) { const last = ri === R.length - 1; fb(g, true, `<b>Trouvé en ${n} essai${n > 1 ? 's' : ''} : ${esc(r.ch[r.a])}.</b> ${r.w}${last ? '' : suite('Autre panne')}`); if (last) solve(); } else fb(g, false, `Trouvé, mais en ${n} essais. En visant le milieu de la zone inconnue, ${max()} suffisent toujours.${suite('Recommencer').replace('<button', '<button data-r="1"')}`); return; }
    draw(); fb(g, true, i < r.a ? `Tout passe jusqu'à « ${esc(r.ch[i])} ». La panne est plus loin.` : `Ça ne passe plus à « ${esc(r.ch[i])} ». La panne est ici, ou avant.`);
  }); start();
};

// ===================================================================== 2. Les hypothèses tombent : chaque fait en élimine
// opts.rounds = [{ p, h: [hypothèses], f: [[fait, [index éliminés], explication]], w }]
W.bdpHypo = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, fi, mort, sel, gele; const g = frame(el, '<div class="bdp-g-top"></div><div class="bdp-g-hyp" role="group" aria-label="Hypothèses"></div><div class="bdp-g-act"><button type="button" class="btn sm bdp-g-ok">Rayer</button></div>');
  const draw = () => { const r = R[ri]; $(g, '.bdp-g-top').innerHTML = tete(ri, R.length, r.p) + `<div class="bdp-g-fait"><b>Fait ${fi + 1}</b> ${r.f[fi][0]}</div>`; $(g, '.bdp-g-hyp').innerHTML = r.h.map((h, i) => `<button type="button" data-i="${i}" class="${mort.has(i) ? 'mort' : sel.has(i) ? 'sel' : ''}" ${mort.has(i) || gele ? 'disabled' : ''} aria-pressed="${sel.has(i)}">${esc(h)}</button>`).join(''); $(g, '.bdp-g-ok').disabled = gele || !sel.size; };
  const start = () => { fi = 0; mort = new Set(); sel = new Set(); gele = false; draw(); fb(g, true, 'Lis le fait, clique sur chaque hypothèse qu\'il rend impossible, puis « Rayer ».'); };
  g.addEventListener('click', e => {
    if (e.target.closest('.bdp-g-next')) { if (gele && fi < R[ri].f.length - 1) { fi++; gele = false; sel = new Set(); draw(); fb(g, true, 'Nouveau fait. Que devient la liste ?'); } else { ri++; start(); } return; }
    const b = e.target.closest('[data-i]'); if (b && !gele) { const i = +b.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); draw(); return; } if (!e.target.closest('.bdp-g-ok') || gele) return;
    const r = R[ri], [, k, w] = r.f[fi], trop = [...sel].find(i => !k.includes(i)), manque = k.find(i => !sel.has(i)); if (trop != null) return fb(g, false, `« ${esc(r.h[trop])} » reste possible avec ce fait. Ne raye que ce qui est devenu impossible.`); if (manque != null) return fb(g, false, 'C\'est juste, mais ce fait en élimine au moins une autre.');
    k.forEach(i => mort.add(i)); gele = true; draw(); const fin = fi === r.f.length - 1, last = ri === R.length - 1; if (!fin) return fb(g, true, `${w}${suite('Fait suivant')}`); const vif = r.h.findIndex((_, i) => !mort.has(i)); $$(g, '.bdp-g-hyp button')[vif].classList.add('vif'); fb(g, true, `${w} <b>Il reste : ${esc(r.h[vif])}.</b> ${r.w}${last ? '' : suite('Autre panne')}`); if (last) solve();
  }); start();
};

// ===================================================================== 3. L'effet domino : quels services tombent avec cet élément ?
// opts.rounds = [{ e: clé de M.ELEM, p, w }]
W.bdpDomino = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, sel, fini; const g = frame(el, '<div class="bdp-g-top"></div><div class="bdp-g-dom" role="group" aria-label="Services"></div><div class="bdp-g-act"><button type="button" class="btn sm bdp-g-ok">Voilà ce qui tombe</button></div>');
  const draw = v => { const r = R[ri], T = M.tombe(r.e); $(g, '.bdp-g-top').innerHTML = tete(ri, R.length, r.p) + `<div class="bdp-g-elem">${ic('err')}<b>${esc(M.ELEM[r.e])}</b><small>${esc(r.e)}</small></div>`; $(g, '.bdp-g-dom').innerHTML = M.SERV.map(s => `<button type="button" data-k="${s.k}" class="${sel.has(s.k) ? 'sel' : ''} ${v ? (T.includes(s) ? 'ko' : 'ok') : ''}" aria-pressed="${sel.has(s.k)}" ${fini ? 'disabled' : ''}><b>${esc(s.t)}</b><small>${esc(s.qui)}</small></button>`).join(''); $(g, '.bdp-g-ok').disabled = fini; };
  const start = () => { sel = new Set(); fini = false; draw(); fb(g, true, 'Clique sur chaque service qui s\'arrête, puis valide.'); };
  g.addEventListener('click', e => { if (e.target.closest('.bdp-g-next')) { ri++; start(); return; } const b = e.target.closest('[data-k]'); if (b && !fini) { sel.has(b.dataset.k) ? sel.delete(b.dataset.k) : sel.add(b.dataset.k); draw(); return; } if (!e.target.closest('.bdp-g-ok') || fini) return;
    const r = R[ri], T = M.tombe(r.e), trop = M.SERV.find(s => sel.has(s.k) && !T.includes(s)), manque = T.find(s => !sel.has(s.k)); if (trop) return fb(g, false, `« ${esc(trop.t)} » tient debout : ce service ${trop.d.length ? 'n\'utilise pas cet élément' : 'est hébergé à l\'extérieur'}.`); if (manque) return fb(g, false, `Il en manque. Suis le trajet de « ${esc(manque.t)} » : par où passe-t-il ?`);
    fini = true; draw(true); const last = ri === R.length - 1; fb(g, true, `<b>${T.length} service${T.length > 1 ? 's' : ''}.</b> ${r.w}${last ? '' : suite('Autre élément')}`); if (last) solve(); }); start();
};

// ===================================================================== 4. Le fil des journaux : trois machines, une seule histoire
// opts : { src: [machines], l: [[src, heure, texte, rang (0 = bruit, 1.. = ordre de l'histoire)]], w: { rang: explication }, fin }
W.bdpFil = (el, o = {}, solve = () => {}) => {
  let n = 1, pris = []; const max = Math.max(...o.l.map(x => x[3])), g = frame(el, `<div class="bdp-g-logs">${o.src.map((s, i) => `<section><h5>${esc(s)}</h5>${o.l.map((x, k) => [x, k]).filter(([x]) => x[0] === i).map(([x, k]) => `<button type="button" data-k="${k}"><time>${esc(x[1])}</time> ${esc(x[2])}</button>`).join('')}</section>`).join('')}</div><ol class="bdp-g-fil"></ol>`);
  fb(g, true, o.intro || 'Clique d\'abord sur l\'événement qui a tout déclenché, puis sur chaque conséquence, dans l\'ordre.');
  g.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b || b.disabled || n > max) return; const x = o.l[+b.dataset.k];
    if (x[3] === n) { b.disabled = true; b.classList.add('ok'); pris.push(x); $(g, '.bdp-g-fil').innerHTML = pris.map(p => `<li><time>${esc(p[1])}</time> <b>${esc(o.src[p[0]])}</b> ${esc(p[2])}</li>`).join(''); n++; if (n > max) { fb(g, true, `<b>L'histoire se tient.</b> ${o.fin}`); solve(); } else fb(g, true, o.w[x[3]]); }
    else { b.classList.add('ko'); setTimeout(() => b.classList.remove('ko'), 700); fb(g, false, x[3] === 0 ? 'Cette ligne est vraie, mais elle n\'a pas de rapport avec la panne. Deux événements à la même heure ne sont pas forcément liés.' : 'Cet événement compte, mais quelque chose s\'est passé avant. Regarde les heures.'); } });
};

// ===================================================================== 5. Trois lettres : chaque phrase à son lecteur
// opts.l = [[phrase, index du destinataire, explication]] ; opts.d = [destinataires]
W.bdpLettres = (el, o = {}, solve = () => {}) => {
  const L = o.l.map((x, i) => i), D = o.d; let k = 0; const rang = D.map(() => []), g = frame(el, `<div class="bdp-g-phr"></div><div class="bdp-g-let">${D.map((d, i) => `<section><button type="button" data-d="${i}">${ic('send')}<b>${esc(d)}</b></button><div data-p="${i}"></div></section>`).join('')}</div>`);
  const draw = () => { $(g, '.bdp-g-phr').innerHTML = k < L.length ? `<small>Phrase ${k + 1} / ${L.length}</small><p>${esc(o.l[L[k]][0])}</p>` : '<small>Terminé</small><p>Trois messages, un seul incident.</p>'; D.forEach((_, i) => { $(g, `[data-p="${i}"]`).innerHTML = rang[i].map(t => `<p>${esc(t)}</p>`).join('') || '<p class="vide">…</p>'; }); };
  draw(); fb(g, true, 'Clique sur la personne à qui cette phrase servira vraiment.');
  g.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b || k >= L.length) return; const x = o.l[L[k]], d = +b.dataset.d; if (d !== x[1]) return fb(g, false, `Pas pour « ${esc(D[d])} ». Que ferait cette personne de cette phrase ?`); rang[d].push(x[0]); k++; draw(); if (k === L.length) { fb(g, true, `${x[2]} <b>${o.w || 'Chacun a reçu ce dont il a besoin, et rien de plus.'}</b>`); solve(); } else fb(g, true, x[2]); });
};

// ===================================================================== 6. Le réglage de la disponibilité : moins de pannes, ou des pannes plus courtes ?
// opts.rounds = [{ p, n, m, lock: 'n' | 'm' | null, but, w }] ; 220 heures de vente par trimestre dans l'exemple d'Aurora
W.bdpDispo = (el, o = {}, solve = () => {}) => {
  const R = o.rounds, H = o.heures || 220; let ri = 0, n, m, fini; const g = frame(el, '<div class="bdp-g-top"></div><div class="bdp-g-dis"></div><div class="bdp-g-act"><button type="button" class="btn sm bdp-g-ok">Vérifier</button></div>'), pct = () => 100 * (1 - n * m / (H * 60)), f = (v, d) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const val = () => { $(g, '[data-v="n"]').textContent = n; $(g, '[data-v="m"]').textContent = `${m} min`; $(g, '[data-v="t"]').textContent = M.duree(n * m); $(g, '[data-v="p"]').textContent = f(pct(), 2) + ' %'; $(g, '.bdp-g-jauge i').style.width = Math.max(0, Math.min(100, (pct() - 95) * 20)) + '%'; $(g, '.bdp-g-jauge').classList.toggle('ok', pct() >= R[ri].but); };
  const start = () => { const r = R[ri]; n = r.n; m = r.m; fini = false; $(g, '.bdp-g-top').innerHTML = tete(ri, R.length, r.p); $(g, '.bdp-g-ok').disabled = false;
    $(g, '.bdp-g-dis').innerHTML = `<label class="${r.lock === 'n' ? 'fixe' : ''}">Nombre d'arrêts <b data-v="n"></b><input type="range" min="0" max="8" value="${n}" data-r="n" ${r.lock === 'n' ? 'disabled' : ''}></label><label class="${r.lock === 'm' ? 'fixe' : ''}">Durée moyenne pour rétablir (MTTR) <b data-v="m"></b><input type="range" min="5" max="120" step="5" value="${m}" data-r="m" ${r.lock === 'm' ? 'disabled' : ''}></label><dl><dt>Arrêt total</dt><dd data-v="t"></dd><dt>Disponibilité</dt><dd data-v="p"></dd></dl><div class="bdp-g-jauge" aria-hidden="true"><i></i><u style="left:${(r.but - 95) * 20}%"></u></div><p class="bdp-g-but">Objectif : ${f(r.but, 1)} % sur ${H} heures de vente</p>`; val(); fb(g, true, 'Déplace le curseur libre, puis vérifie.'); };
  g.addEventListener('input', e => { const r = e.target.dataset.r; if (!r || fini) return; if (r === 'n') n = +e.target.value; else m = +e.target.value; val(); });
  g.addEventListener('click', e => { if (e.target.closest('.bdp-g-next')) { ri++; start(); return; } if (!e.target.closest('.bdp-g-ok') || fini) return; const r = R[ri]; if (pct() < r.but) return fb(g, false, `Encore ${M.duree(n * m)} d'arrêt : c'est trop. Il faut rester sous ${M.duree(H * 60 * (100 - r.but) / 100)}.`); if (r.max && (r.lock === 'n' ? m < r.max : n < r.max)) return fb(g, false, r.trop); fini = true; $(g, '.bdp-g-ok').disabled = true; $$(g, 'input').forEach(x => { x.disabled = true; }); const last = ri === R.length - 1; fb(g, true, `<b>${f(pct(), 2)} %.</b> ${r.w}${last ? '' : suite('Autre situation')}`); if (last) solve(); }); start();
};

// ===================================================================== 7. Banc d'essai : de vrais terminaux, une consigne vérifiée par l'état
// opts : { spec: scénario d'ENGINE.createLab, tabs: [machines], goal: { t, c(L, api) }, aide, win }
W.bdpBanc = (el, o = {}, solve = () => {}) => {
  const L = X.createLab(Object.assign({}, o.spec, { routers: Object.fromEntries(o.tabs.map(t => [t, {}])) })), T = {}; let cur = o.tabs[0], fini = false;
  el.innerHTML = `<div class="game bdp-g"><div class="bdp-g-goal"><span class="bdp-g-dot"></span><div><b>${o.goal.t}</b>${o.aide ? `<p>${o.aide}</p>` : ''}</div></div><div class="bdp-g-term"><div class="bdp-g-tabs" role="tablist" aria-label="Machines">${o.tabs.map(t => `<button type="button" role="tab" data-t="${t}">${t}</button>`).join('')}</div><div class="bdp-g-mount"></div></div><div class="gfb" aria-live="polite"></div></div>`; const g = el.firstElementChild;
  const check = () => { if (fini) return; let v = false; try { v = !!o.goal.c(L, X.api); } catch (e) { v = false; } if (v) { fini = true; $(g, '.bdp-g-goal').classList.add('y'); fb(g, true, `<b>Consigne remplie.</b> ${o.win || ''}`); solve(); } };
  const show = t => { cur = t; $$(g, '[data-t]').forEach(b => { const on = b.dataset.t === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); const m = $(g, '.bdp-g-mount'); if (!T[t]) { T[t] = G.Uptime.term.create({ E: X.engine, L, name: t, banner: `${t}, terminal simulé. Tu ne peux rien casser.`, onCommand: check, onActivity: () => {} }); m.appendChild(T[t].el); } Object.entries(T).forEach(([k, x]) => { x.el.hidden = k !== t; }); T[t].show && T[t].show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => T[t].focus(), 60); };
  g.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) show(b.dataset.t); }); show(cur); fb(g, true, o.tabs.length > 1 ? 'Un onglet par machine. Tape ta commande, puis Entrée.' : 'Tape ta commande, puis Entrée.'); el._bdp = { L, T, show, check };
};

// ===================================================================== 8. La trace pour le portfolio : trois lignes à composer
// opts.lines = [{ h, o: [propositions], a, w }]
W.bdpTrace = (el, o = {}, solve = () => {}) => {
  const L = o.lines, got = L.map(() => false), bad = {}; let msg = [1, 'Choisis, pour chaque ligne, la phrase qu\'un jury pourrait vérifier.']; const g = frame(el, '<div class="bdp-g-trace"></div>');
  const paint = () => { $(g, '.bdp-g-trace').innerHTML = L.map((l, i) => `<section class="${got[i] ? 'done' : ''}"><h5>${esc(l.h)}</h5>${got[i] ? `<p>${esc(l.o[l.a])}</p>` : l.o.map((t, j) => `<button type="button" data-l="${i}" data-j="${j}" class="${bad[i + '.' + j] ? 'ko' : ''}">${esc(t)}</button>`).join('')}</section>`).join(''); fb(g, msg[0], msg[1]); };
  g.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t) return; const i = +t.dataset.l, j = +t.dataset.j, good = j === L[i].a; if (good) got[i] = true; else bad[i + '.' + j] = 1; const end = got.every(Boolean); msg = [good, end ? '<b>Ta trace est prête.</b> Recopie ces lignes dans ton carnet, avec tes mots et la date.' : good ? `<b>Oui.</b> ${L[i].w}` : '<b>Pas celle-là.</b> Un jury demandera : quoi exactement, pourquoi, et qu\'est-ce qui le prouve ?']; paint(); if (end) solve(); }); paint();
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · BTS SIO, btsveille — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : préfixe .bv- dans course.css.
   Les vérifications portent sur des index et des identifiants, jamais sur les textes affichés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, D = G.BV; const { esc } = K; const { plur } = D.util;
const say = (el, ok, h) => K.fb(el, ok, h);
const frame = (el, h) => { el.innerHTML = `<div class="game bv-g">${h}<div class="gfb" aria-live="polite"></div></div>`; return el.querySelector('.bv-g'); };
const FR = x => String(x).replace('.', ',');

// ===================================================================== 1. La boussole des métiers : quatre curseurs, un classement qui bouge
// opts.people = [{ n, q, ok: [ids], w }] ; réussi quand un métier attendu arrive en tête pour chaque personne
W.bvCompass = (el, o = {}, solve = () => {}) => {
  const P = o.people || []; let k = 0; const v = [1, 1, 1, 1]; let won = false;
  const root = frame(el, `<div class="bv-gp who"></div><div class="bv-g2c"><div class="bv-gp">${D.AXES.map((a, i) => `<label class="bv-sl"><span>${esc(a)}</span><b></b><input type="range" min="0" max="3" step="1" value="1" data-i="${i}"></label>`).join('')}</div><div class="bv-gp"><ol class="bv-rank"></ol></div></div><div><button type="button" class="btn" data-go disabled>Personne suivante</button></div>`);
  const LV = ['pas du tout', 'un peu', 'souvent', 'beaucoup']; const next = root.querySelector('[data-go]');
  const rank = () => D.JOBS.map(j => ({ j, d: j.like.reduce((s, x, i) => s + (x - v[i]) ** 2, 0) })).sort((a, b) => a.d - b.d);
  const draw = () => {
    const p = P[k]; root.querySelector('.who').innerHTML = `<b>${esc(p.n)}</b><p>« ${esc(p.q)} »</p>`; root.querySelectorAll('.bv-sl b').forEach((b, i) => { b.textContent = LV[v[i]]; });
    const r = rank().slice(0, 4); root.querySelector('.bv-rank').innerHTML = r.map(x => `<li><i style="width:${Math.max(8, 100 - x.d * 9)}%"></i><span>${esc(x.j.t)}</span></li>`).join('');
    if (p.ok.includes(r[0].j.id)) { if (k < P.length - 1) { next.disabled = false; say(el, true, `<b>C'est cohérent.</b> ${p.w}`); } else { next.hidden = true; say(el, true, `<b>Trois personnes, trois caps.</b> ${p.w}`); if (!won) { won = true; solve(); } } }
    else { next.disabled = true; say(el, false, `En tête : ${esc(r[0].j.t)}. Relis ce que dit ${esc(p.n)}, puis ajuste un curseur à la fois.`); }
  };
  root.addEventListener('input', e => { const i = e.target.dataset.i; if (i == null) return; v[+i] = +e.target.value; draw(); });
  next.addEventListener('click', () => { k++; root.querySelectorAll('input').forEach((x, i) => { v[i] = 1; x.value = 1; }); draw(); });
  draw();
};

// ===================================================================== 2. La courbe de l'oubli : placer trois révisions en trente jours
// Modèle volontairement simple : entre deux révisions le souvenir décroît ; une révision le ramène à 100 %, et le rend plus durable si on a laissé passer du temps.
const MEM = { s0: 3, days: 30, goal: 0.7, floor: 0.3 };
const memory = revs => {
  const out = []; let s = MEM.s0, last = 1; const R = revs.slice().sort((a, b) => a - b);
  for (let d = 1; d <= MEM.days; d++) { const r = Math.exp(-(d - last) / s); if (R.includes(d)) { out.push([d, r]); s *= 1 + 2.6 * Math.min(1, (d - last) / s) * (r < 0.2 ? 0.35 : 1); last = d; out.push([d, 1]); } else out.push([d, r]); }
  return out;
};
W.bvMemory = (el, o = {}, solve = () => {}) => {
  const n = o.n || 3; let rev = [], won = false; 
  const root = frame(el, `<div class="bv-gp"><svg class="bv-curve" viewBox="0 0 600 190" role="img" aria-label="Courbe du souvenir sur trente jours"></svg></div><div class="bv-cal" role="group" aria-label="Jours du mois">${Array.from({ length: MEM.days }, (_, i) => `<button type="button" data-d="${i + 1}" class="${i ? '' : 'first'}" ${i && i < MEM.days - 1 ? '' : 'disabled'} aria-label="Jour ${i + 1}">${i + 1}</button>`).join('')}</div>`);
  const X = d => 34 + (d - 1) / 29 * 550, Y = r => 160 - r * 140;
  const draw = () => {
    const m = memory(rev), end = m[m.length - 1][1], low = Math.min(...m.map(x => x[1]));
    root.querySelector('svg').innerHTML = `<line class="ax" x1="34" y1="160" x2="584" y2="160"/><line class="ax" x1="34" y1="20" x2="34" y2="160"/><line class="thr" x1="34" y1="${Y(MEM.goal)}" x2="584" y2="${Y(MEM.goal)}"/><line class="thr" x1="34" y1="${Y(MEM.floor)}" x2="584" y2="${Y(MEM.floor)}" opacity=".5"/><text x="8" y="${Y(MEM.floor) + 4}">30 %</text><text x="2" y="24">100 %</text><text x="8" y="${Y(MEM.goal) + 4}">70 %</text><text x="34" y="180">jour 1 : tu apprends</text><text x="540" y="180">jour 30</text><path class="ln" d="M${m.map(([d, r]) => `${X(d).toFixed(1)},${Y(r).toFixed(1)}`).join('L')}"/><circle cx="${X(30)}" cy="${Y(end)}" r="5" fill="currentColor"/>`;
    root.querySelectorAll('.bv-cal button').forEach(b => b.classList.toggle('on', rev.includes(+b.dataset.d)));
    const pc = Math.round(end * 100);
    if (rev.length < n) say(el, true, `Il reste ${plur(n - rev.length, 'révision')} à placer. Souvenir au jour 30 : <b>${pc} %</b>.`);
    else if (low < MEM.floor && end >= MEM.goal) say(el, false, `${pc} % au jour 30, mais le souvenir est passé sous 30 % en route : tu as dû réapprendre depuis le début. Avance la révision qui suit le creux.`);
    else if (end >= MEM.goal) { say(el, true, `<b>${pc} % au jour 30, avec trois petites révisions.</b> Espacées, et chacune avant l'oubli complet : c'est le principe de tes cartes Uptime, qui reviennent après 1, 2, 4, puis 8 jours.`); if (!won) { won = true; solve(); } }
    else { const s = rev.slice().sort((a, b) => a - b); say(el, false, `${pc} % au jour 30. ${s[n - 1] - s[0] < 6 ? 'Tes révisions sont collées : elles se répètent sans rien consolider.' : s[0] > 9 ? 'La première arrive trop tard : presque tout est déjà oublié.' : 'Écarte-les un peu plus à chaque fois.'} Clique un jour choisi pour le libérer.`); }
  };
  root.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; const d = +b.dataset.d; if (rev.includes(d)) rev = rev.filter(x => x !== d); else if (rev.length < n) rev.push(d); else { say(el, false, 'Tes trois révisions sont placées. Clique un jour choisi pour le libérer.'); return; } draw(); });
  draw();
};

// ===================================================================== 3. L'autopsie d'une page : cliquer les indices suspects
// opts = { blocks: [{ t, c?: 'big'|'adr', bad?: 1, w }] }
W.bvAutopsy = (el, o = {}, solve = () => {}) => {
  const B = o.blocks || [], tot = B.filter(b => b.bad).length; const hit = new Set(); let miss = 0;
  const root = frame(el, `<div class="bv-dots" role="img" aria-label="Indices trouvés">${'<i></i>'.repeat(tot)}</div><div class="bv-lp">${B.map((b, i) => `<button type="button" class="${b.c || ''}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div>`);
  say(el, true, o.intro || `${tot} indices trahissent cette page. Clique-les.`);
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-i]'); if (!b || b.disabled) return; const x = B[+b.dataset.i]; b.disabled = true;
    if (x.bad) { hit.add(+b.dataset.i); b.classList.add('ok'); root.querySelectorAll('.bv-dots i').forEach((d, i) => d.classList.toggle('on', i < hit.size)); say(el, true, `<b>Bien vu.</b> ${x.w}${hit.size === tot ? `<br><b>Les ${tot} indices sont trouvés${miss ? '' : ', sans une erreur'}.</b> Un seul suffit à se méfier. Tous ensemble, on ferme la page.` : ''}`); if (hit.size === tot) solve(); }
    else { miss++; b.classList.add('no'); say(el, false, `Rien d'anormal ici. ${x.w}`); }
  });
};

// ===================================================================== 4. L'entonnoir : ajouter des opérateurs et regarder le nombre de pages fondre
// opts = { base, chips: [[ajout, libellé]], goals: [{ t, need: id, max, not?: id, w }] } ; le compte vient du moteur du cours
W.bvFunnel = (el, o = {}, solve = () => {}) => {
  const C = o.chips || [], GO = o.goals || []; let on = new Set(), k = 0; const base = o.base || '';
  const root = frame(el, `<div class="bv-gp goal"></div><div class="bv-fq"></div><div class="bv-tg">${C.map(([a, t], i) => `<button type="button" data-i="${i}" aria-pressed="false"><code>${esc(a)}</code><small>${esc(t)}</small></button>`).join('')}</div><div class="bv-fn" aria-hidden="true"></div><ul class="bv-gl res"></ul><div><button type="button" class="btn" data-n hidden>Recherche suivante</button></div>`);
  const nb = root.querySelector('[data-n]');
  const draw = () => {
    const g = GO[k], q = [base, ...[...on].map(i => C[i][0])].join(' '), r = D.search(q).hits, all = D.search(base).hits.length;
    root.querySelector('.goal').innerHTML = `<b>Recherche ${k + 1} sur ${GO.length}</b><p>${g.t}</p>`; root.querySelector('.bv-fq').textContent = q;
    root.querySelector('.bv-fn').innerHTML = `<i style="width:100%"></i><i style="width:${Math.max(4, (r.length + all) / 2 / all * 100)}%"></i><i style="width:${Math.max(3, r.length / all * 100)}%"></i><small>${plur(r.length, 'page')} sur ${all}</small>`;
    root.querySelectorAll('[data-i]').forEach(b => { const x = on.has(+b.dataset.i); b.classList.toggle('on', x); b.setAttribute('aria-pressed', x); });
    root.querySelector('.res').innerHTML = r.slice(0, 5).map(p => `<li>${esc(p.t)} <small>(${esc(p.h)})</small></li>`).join('') || '<li class="n">Aucune page : tu as trop serré.</li>';
    const has = r.some(p => p.id === g.need), bad = g.not && r.some(p => p.id === g.not); const ok = has && r.length <= g.max && !bad; nb.hidden = true;
    if (ok && k < GO.length - 1) { nb.hidden = false; say(el, true, `<b>Trouvé.</b> ${g.w}`); } else if (ok) { say(el, true, `<b>Trois recherches réussies.</b> ${g.w}`); solve(); }
    else say(el, false, !r.length ? 'Plus rien. Enlève un opérateur.' : !has ? 'La page utile a disparu : un des opérateurs l\'exclut.' : bad ? 'Le piège est toujours dans la liste.' : `Encore ${plur(r.length, 'page')}. Il en faut ${g.max} au plus.`);
  };
  root.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { const i = +b.dataset.i; if (on.has(i)) on.delete(i); else on.add(i); draw(); } else if (e.target.closest('[data-n]')) { k++; on = new Set(); draw(); } });
  draw();
};

// ===================================================================== 5. Le robinet : ouvrir assez de sources, sans se noyer
W.bvTap = (el, o = {}, solve = () => {}) => {
  const F = D.FEEDS.filter(f => f.pd > 0), T = ['secu', 'sys', 'net', 'droit'], MAX = 20; const on = new Set(); let won = false;
  const root = frame(el, `<div class="bv-g2c"><div class="bv-gp"><p><b class="mn">0 min</b> de lecture par jour. La limite est au milieu : ${MAX} minutes.</p><div class="bv-tap"><i></i></div></div><div class="bv-gp"><ul class="bv-gl th"></ul></div></div><div class="bv-tg">${F.map(f => `<button type="button" data-f="${f.id}" aria-pressed="false">${esc(f.t)}<small>${esc(D.THEMES[f.th])} · ${FR(Math.round(f.pd * f.mn * 10) / 10)} min par jour</small></button>`).join('')}</div>`);
  const draw = () => {
    const sel = F.filter(f => on.has(f.id)), m = Math.round(sel.reduce((a, f) => a + f.pd * f.mn, 0) * 10) / 10; const good = sel.filter(f => f.k !== 'pub'), th = T.filter(t => good.some(f => f.th === t)), pub = sel.length - good.length, off = good.some(f => f.k === 'off');
    root.querySelector('.mn').textContent = FR(m) + ' min'; root.querySelector('.bv-tap i').style.width = Math.min(100, m / (MAX * 2) * 100) + '%'; root.querySelector('.bv-tap').classList.toggle('ko', m > MAX);
    root.querySelectorAll('[data-f]').forEach(b => { b.classList.toggle('on', on.has(b.dataset.f)); b.setAttribute('aria-pressed', on.has(b.dataset.f)); });
    root.querySelector('.th').innerHTML = T.map(t => `<li class="${th.includes(t) ? 'k' : ''}">${th.includes(t) ? '✓' : '○'} ${esc(D.THEMES[t])}</li>`).join('') + `<li class="${off ? 'k' : ''}">${off ? '✓' : '○'} Au moins une source officielle</li>`;
    if (pub) say(el, false, 'De la publicité s\'est glissée dans ta sélection : beaucoup de minutes, aucune information utile.'); else if (m > MAX) say(el, false, `${FR(m)} minutes par jour : tu tiendras une semaine. Retire le flux le plus bavard.`);
    else if (th.length === T.length && off && sel.length >= 5) { say(el, true, `<b>${sel.length} sources, ${FR(m)} minutes, quatre thèmes.</b> Un bon réglage laisse passer ce qui te concerne, et rien d'autre.`); if (!won) { won = true; solve(); } }
    else say(el, true, sel.length < 5 && th.length === T.length ? 'Les quatre thèmes y sont. Ajoute une source pour arriver à cinq.' : 'Choisis au moins cinq sources qui couvrent les quatre thèmes.');
  };
  root.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; const f = b.dataset.f; if (on.has(f)) on.delete(f); else on.add(f); draw(); }); draw();
};

// ===================================================================== 6. Une page, pas deux : monter, descendre, retirer des blocs de CV
// opts.blocks = [{ t, h, junk?: 1, why?, last?: 1, top?: 1 }]
W.bvOnePage = (el, o = {}, solve = () => {}) => {
  const B = (o.blocks || []).map((b, i) => Object.assign({ i }, b)); let L = B.slice(); const MAX = o.max || 100; let won = false;
  const root = frame(el, '<div class="bv-g2c"><div class="bv-pg1"></div><div class="bv-gp"><p>Hauteur : <b class="ht"></b></p><div class="bv-tap"><i></i></div><p style="margin-top:12px">Blocs retirés :</p><div class="bv-tg out"></div></div></div>');
  const draw = (msg, ok) => {
    const h = L.reduce((a, b) => a + b.h, 0);
    root.querySelector('.bv-pg1').innerHTML = L.map((b, k) => `<div style="height:${b.h * 3.1}px" class="${b.junk ? '' : ''}"><b>${esc(b.t)}</b><span><button type="button" data-u="${k}" aria-label="Monter ${esc(b.t)}" ${k ? '' : 'disabled'}>↑</button><button type="button" data-w="${k}" aria-label="Descendre ${esc(b.t)}" ${k < L.length - 1 ? '' : 'disabled'}>↓</button><button type="button" data-x="${k}" aria-label="Retirer ${esc(b.t)}">✕</button></span></div>`).join('');
    root.querySelector('.ht').textContent = `${h} % d'une page`; root.querySelector('.bv-tap i').style.width = Math.min(100, h / MAX * 50) + '%'; root.querySelector('.bv-tap').classList.toggle('ko', h > MAX);
    root.querySelector('.out').innerHTML = B.filter(b => !L.includes(b)).map(b => `<button type="button" data-r="${b.i}">${esc(b.t)}<small>remettre</small></button>`).join('') || '<small>aucun</small>';
    const need = B.filter(b => !b.junk), junk = L.filter(b => b.junk), miss = need.filter(b => !L.includes(b)); const topOk = L.slice(0, 3).some(b => b.top), lastOk = !L.some(b => b.last) || L[L.length - 1].last;
    if (msg) return say(el, ok, msg);
    if (h > MAX) say(el, false, 'Deux pages : la seconde ne sera pas lue. Retire ce qui n\'aide pas à choisir ta candidature.'); else if (junk.length) say(el, false, 'Cela tient, mais il reste un bloc sans intérêt pour le poste.'); else if (miss.length) say(el, false, `Il manque « ${esc(miss[0].t)} » : le recruteur va le chercher.`);
    else if (!topOk) say(el, false, 'L\'expérience est trop bas : remonte-la, c\'est ce qu\'on lit d\'abord.'); else if (!lastOk) say(el, false, 'Les centres d\'intérêt passent en dernier.');
    else { say(el, true, '<b>Une page, dans le bon ordre.</b> L\'essentiel se lit en trente secondes, le reste se racontera en entretien.'); if (!won) { won = true; solve(); } }
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.u != null) { const k = +d.u; [L[k - 1], L[k]] = [L[k], L[k - 1]]; draw(); } else if (d.w != null) { const k = +d.w; [L[k + 1], L[k]] = [L[k], L[k + 1]]; draw(); }
    else if (d.x != null) { const x = L[+d.x]; L = L.filter(y => y !== x); if (x.junk) draw(`<b>Retiré.</b> ${x.why}`, true); else draw(`« ${esc(x.t)} » est utile. Tu peux le remettre à droite.`, false); if (x.junk && !L.some(y => y.junk)) draw(); }
    else if (d.r != null) { L.push(B[+d.r]); draw(); }
  });
  draw();
};

// ===================================================================== 7. Monter une réalisation : la bonne phrase dans la bonne case
// opts = { slots: [[titre, aide]], items: [[phrase, index de case ou -1, explication]] }
W.bvAssemble = (el, o = {}, solve = () => {}) => {
  const S = o.slots || [], I = K.shuffle((o.items || []).map((x, i) => ({ t: x[0], s: x[1], w: x[2], i }))); let sel = null; const put = {};
  const root = frame(el, '<div class="bv-tg pool"></div><div class="bv-slots"></div>');
  const draw = () => {
    root.querySelector('.pool').innerHTML = I.filter(x => !Object.values(put).includes(x.i)).map(x => `<button type="button" data-p="${x.i}" class="${sel === x.i ? 'on' : ''}" aria-pressed="${sel === x.i}">${esc(x.t)}</button>`).join('');
    root.querySelector('.bv-slots').innerHTML = S.map(([t, h], k) => { const x = I.find(y => y.i === put[k]); return `<button type="button" class="bv-slot ${x ? 'f' : sel != null ? 'sel' : ''}" data-s="${k}" ${x ? 'disabled' : ''}><b>${esc(t)}</b>${x ? esc(x.t) : `<small>${esc(h)}</small>`}</button>`; }).join('');
  };
  root.addEventListener('click', e => {
    const p = e.target.closest('[data-p]'), s = e.target.closest('[data-s]');
    if (p) { sel = sel === +p.dataset.p ? null : +p.dataset.p; draw(); const n = root.querySelector(`[data-p="${p.dataset.p}"]`); if (n) n.focus(); return; }
    if (!s) return; if (sel == null) { say(el, false, 'Choisis d\'abord une phrase, puis sa case.'); return; }
    const x = I.find(y => y.i === sel), k = +s.dataset.s; if (x.s === k) { put[k] = x.i; sel = null; draw(); const full = Object.keys(put).length === S.length; say(el, true, `<b>À sa place.</b> ${x.w}${full ? `<br><b>La fiche est complète.</b> Les phrases restées en haut sont celles qu'un jury relèverait.` : ''}`); if (full) solve(); }
    else { sel = null; draw(); say(el, false, x.s < 0 ? x.w : 'Pas ici. Relis la question posée par la case.'); }
  });
  draw(); say(el, true, 'Choisis une phrase, puis la case où elle va. Deux phrases n\'ont leur place nulle part.');
};
D.memory = memory;
})(typeof window !== 'undefined' ? window : globalThis);

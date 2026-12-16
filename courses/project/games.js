/* Uptime · Mener un projet d'infra — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .pj-g-* dans course.css.
   Les résultats attendus sont recalculés (chemin critique par G.PJ.cpm, criticité p × i, TTL résiduel) : rien n'est écrit en dur. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, PJ = G.PJ;
const esc = K.esc;
const fb = (el, ok, h) => K.fb(el, ok, h);

// ===================================================================== 1. RACI : une ligne, une seule « A »
// opts : { people: [[id, nom]], rows: [{ t, a: idPersonne, r: [ids possibles], w }] }
const CYCLE = ['', 'R', 'A', 'C', 'I'];
W.pjRaci = (el, o = {}, solve = () => {}) => {
  const P = o.people || [], R = o.rows || []; const grid = R.map(() => ({}));
  el.innerHTML = `<div class="game pj-g"><p class="pj-g-intro">${o.intro || 'Clique une case pour faire défiler R, A, C, I. Une seule « A » par ligne, au moins un « R ».'}</p><div class="pj-g-raci" role="grid"></div><div class="pj-g-bar"><button type="button" class="btn sm" data-v>Vérifier la matrice</button></div><div class="gfb"></div></div>`;
  const box = el.querySelector('.pj-g-raci'); let done = false;
  const draw = () => { box.innerHTML = `<div class="pj-g-rrow h"><span></span>${P.map(p => `<b>${esc(p[1])}</b>`).join('')}</div>` + R.map((r, i) => `<div class="pj-g-rrow" role="row"><span>${esc(r.t)}</span>${P.map(p => { const v = grid[i][p[0]] || ''; return `<button type="button" role="gridcell" class="c c-${v || 'x'}" data-i="${i}" data-p="${p[0]}" aria-label="${esc(r.t)}, ${esc(p[1])} : ${v || 'vide'}" ${done ? 'disabled' : ''}>${v || '·'}</button>`; }).join('')}</div>`).join(''); };
  draw();
  el.addEventListener('click', e => {
    const c = e.target.closest('[data-p]'); if (c && !done) { const i = +c.dataset.i, p = c.dataset.p; const v = grid[i][p] || ''; grid[i][p] = CYCLE[(CYCLE.indexOf(v) + 1) % CYCLE.length]; draw(); return; }
    if (!e.target.closest('[data-v]') || done) return;
    const errs = [];
    R.forEach((r, i) => { const As = P.filter(p => grid[i][p[0]] === 'A').map(p => p[0]); const Rs = P.filter(p => grid[i][p[0]] === 'R');
      if (As.length !== 1) errs.push(`« ${r.t} » : ${As.length ? As.length + ' personnes en A' : 'aucune A'}.`); else if (As[0] !== r.a) errs.push(`« ${r.t} » : ${r.w}`);
      if (!Rs.length && !r.selfR) errs.push(`« ${r.t} » : il manque un « R », quelqu'un pour réaliser.`); });
    if (errs.length) { fb(el, false, errs.slice(0, 3).map(esc).join('<br>')); return; }
    done = true; draw(); fb(el, true, o.win || 'Matrice exploitable : chaque décision a un seul propriétaire, chaque tâche quelqu\'un pour la faire.'); solve();
  });
};

// ===================================================================== 2. Chemin critique : clique les tâches à marge nulle
// opts : { tasks: [[id, nom, durée, [préd.]]], start? }
W.pjCpm = (el, o = {}, solve = () => {}) => {
  const T = (o.tasks || []).map(([id, n, d, deps]) => ({ id, n, d, deps })); const res = PJ.cpm(T); const crit = new Set(Object.entries(res.r).filter(([, v]) => v.crit).map(([k]) => k));
  const lv = {}; for (const id of res.order) { const t = T.find(x => x.id === id); lv[id] = Math.max(0, ...t.deps.map(d => lv[d] + 1)); }
  const cols = {}; for (const id of res.order) (cols[lv[id]] = cols[lv[id]] || []).push(id);
  const pos = {}; Object.entries(cols).forEach(([c, ids]) => ids.forEach((id, k) => { pos[id] = [20 + +c * 128, 30 + k * 62 + (3 - ids.length) * 20]; }));
  const picked = new Set(); let done = false;
  el.innerHTML = `<div class="game pj-g"><p class="pj-g-intro">${o.intro || 'Durées en jours. Sélectionne toutes les tâches du chemin critique, puis indique la durée totale du projet.'}</p><svg class="pj-g-net" viewBox="0 0 ${40 + Object.keys(cols).length * 128} 230" role="img" aria-label="Réseau de tâches"></svg><form class="pj-g-ask" novalidate><label><span>Durée totale (jours)</span><input type="number" min="0" inputmode="numeric" aria-label="Durée totale du projet en jours"></label><button type="submit" class="btn sm">Vérifier</button></form><div class="gfb"></div></div>`;
  const svg = el.querySelector('svg');
  const draw = () => { let s = ''; for (const t of T) for (const d of t.deps) { const [x1, y1] = pos[d], [x2, y2] = pos[t.id]; s += `<line x1="${x1 + 104}" y1="${y1 + 22}" x2="${x2}" y2="${y2 + 22}" class="ed"/>`; }
    for (const t of T) { const [x, y] = pos[t.id]; const on = picked.has(t.id); const show = done ? (crit.has(t.id) ? 'crit' : '') : ''; s += `<g class="tk ${on ? 'on' : ''} ${show}" data-t="${t.id}" tabindex="0" role="button" aria-pressed="${on}" aria-label="${esc(t.n)}, ${t.d} jours"><rect x="${x}" y="${y}" width="104" height="44" rx="8"/><text x="${x + 52}" y="${y + 18}">${esc(t.id)} · ${t.d} j</text><text x="${x + 52}" y="${y + 34}" class="sm">${esc(t.n.slice(0, 16))}</text>${done ? `<text x="${x + 52}" y="${y + 56}" class="fl">marge ${res.r[t.id].fl}</text>` : ''}</g>`; }
    svg.innerHTML = s; };
  draw();
  const toggle = g => { if (done) return; const id = g.dataset.t; if (picked.has(id)) picked.delete(id); else picked.add(id); draw(); };
  svg.addEventListener('click', e => { const g = e.target.closest('[data-t]'); if (g) toggle(g); });
  svg.addEventListener('keydown', e => { const g = e.target.closest('[data-t]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(g); } });
  el.querySelector('form').addEventListener('submit', e => { e.preventDefault(); if (done) return; const v = +el.querySelector('input').value;
    const same = picked.size === crit.size && [...crit].every(x => picked.has(x));
    if (!same) { fb(el, false, `Pas tout à fait. Pour chaque tâche : date au plus tôt (en avançant), date au plus tard (en reculant depuis la fin). Celles dont les deux coïncident sont critiques. ${picked.size > crit.size ? 'Tu en as trop sélectionné.' : ''}`); return; }
    if (v !== res.end) { fb(el, false, `Les bonnes tâches, mais la durée totale est la somme des durées <b>sur le chemin critique</b>, pas de toutes les tâches.`); return; }
    done = true; draw(); fb(el, true, o.win || `Chemin critique : ${[...crit].join(' → ')}, ${res.end} jours. Les autres tâches ont de la marge : les accélérer ne changerait rien à la date de fin.`); solve(); });
};

// ===================================================================== 3. Coter un risque : probabilité, impact, stratégie
// opts.rounds = [{ t, d, p: [min, max], i: [min, max], s: 'Réduire' | 'Éviter' | 'Transférer' | 'Accepter', w }]
W.pjHeat = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  let p = 0, i = 0, s = '';
  const draw = () => {
    const sc = p * i;
    b.innerHTML = `<div class="pj-g-risk"><small>Risque</small><b>${esc(r.t)}</b><p>${esc(r.d)}</p></div>
      <div class="pj-g-scale"><span>Probabilité</span>${[1, 2, 3, 4, 5].map(k => `<button type="button" data-p="${k}" class="${p === k ? 'on' : ''}" aria-pressed="${p === k}">${k}</button>`).join('')}</div>
      <div class="pj-g-scale"><span>Impact</span>${[1, 2, 3, 4, 5].map(k => `<button type="button" data-i="${k}" class="${i === k ? 'on' : ''}" aria-pressed="${i === k}">${k}</button>`).join('')}</div>
      <p class="pj-g-score">${p && i ? `Criticité : <b>${sc}</b> (${PJ.level(sc)})` : 'Criticité : choisis probabilité et impact'}</p>
      <div class="pj-g-scale wide"><span>Stratégie</span>${['Éviter', 'Réduire', 'Transférer', 'Accepter'].map(k => `<button type="button" data-s="${k}" class="${s === k ? 'on' : ''}" aria-pressed="${s === k}" ${p && i ? '' : 'disabled'}>${k}</button>`).join('')}</div>`;
  };
  draw();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.p) { p = +t.dataset.p; draw(); return; } if (t.dataset.i) { i = +t.dataset.i; draw(); return; }
    if (!t.dataset.s) return; s = t.dataset.s; b.dataset.lock = 1; draw(); b.querySelectorAll('button').forEach(x => { x.disabled = true; });
    const okP = p >= r.p[0] && p <= r.p[1], okI = i >= r.i[0] && i <= r.i[1], okS = s === r.s;
    done(okP && okI && okS, `${okP && okI ? '' : `Cotation attendue : probabilité ${r.p.join('-')}, impact ${r.i.join('-')}. `}${okS ? '' : `Stratégie attendue : ${r.s}. `}${r.w}`);
  });
}, solve, o.intro || 'Cote chaque risque comme en comité, puis choisis la stratégie.');

// ===================================================================== 4. Le runbook : remettre la nuit dans l'ordre et placer le point de non-retour
// opts : { steps: [libellés dans l'ordre correct], pnr: index de l'étape point de non-retour }
W.pjRunbook = (el, o = {}, solve = () => {}) => {
  const S = o.steps || []; let cur = K.shuffle(S.map((t, k) => k)); if (cur.every((v, k) => v === k) && cur.length > 1) cur = cur.slice(1).concat(cur[0]); let pnr = null, done = false;
  el.innerHTML = `<div class="game pj-g"><p class="pj-g-intro">${o.intro || 'Remets les étapes dans l\'ordre avec les flèches, puis désigne l\'étape qui constitue le point de non-retour.'}</p><ol class="pj-g-rb"></ol><div class="pj-g-bar"><button type="button" class="btn sm" data-v>Vérifier</button></div><div class="gfb"></div></div>`;
  const ol = el.querySelector('ol');
  const draw = () => { ol.innerHTML = cur.map((k, i) => `<li class="${done ? 'ok' : ''} ${pnr === k ? 'pnr' : ''}"><span class="n">${i + 1}</span><span class="t">${esc(S[k])}</span><span class="b"><button type="button" data-m="${i}|-1" aria-label="Monter" ${i === 0 || done ? 'disabled' : ''}>↑</button><button type="button" data-m="${i}|1" aria-label="Descendre" ${i === cur.length - 1 || done ? 'disabled' : ''}>↓</button><label class="pj-g-pnr"><input type="radio" name="pnr" value="${k}" ${pnr === k ? 'checked' : ''} ${done ? 'disabled' : ''}><span>PNR</span></label></span></li>`).join(''); };
  draw();
  el.addEventListener('click', e => { const m = e.target.closest('[data-m]'); if (m && !done) { const [i, d] = m.dataset.m.split('|').map(Number); const j = i + d; [cur[i], cur[j]] = [cur[j], cur[i]]; draw(); const nb = ol.querySelectorAll('[data-m]')[j * 2 + (d < 0 ? 0 : 1)]; if (nb && !nb.disabled) nb.focus(); return; }
    if (!e.target.closest('[data-v]') || done) return;
    const bad = cur.findIndex((k, i) => k !== i);
    if (bad >= 0) { fb(el, false, `L'étape n°${bad + 1} n'est pas à sa place. Fil conducteur : arrêter les écritures, figer, copier, vérifier, démarrer la cible, tester, puis seulement ouvrir.`); return; }
    if (pnr !== o.pnr) { fb(el, false, pnr == null ? 'L\'ordre est bon. Désigne maintenant le point de non-retour.' : 'Ce n\'est pas le point de non-retour : tant que la cible n\'a pas reçu d\'écritures du public, revenir en arrière ne perd rien.'); return; }
    done = true; draw(); fb(el, true, o.win || 'Ordre sûr, et point de non-retour au bon endroit : l\'ouverture de la cible aux écritures.'); solve(); });
  el.addEventListener('change', e => { if (e.target.name === 'pnr') { pnr = +e.target.value; draw(); } });
};

// ===================================================================== 5. TTL : combien de temps les clients restent-ils sur l'ancien site ?
// opts : { oldTtl: 3600, goal: 300 } — l'apprenant choisit le nouveau TTL et l'avance prise
W.pjTtl = (el, o = {}, solve = () => {}) => {
  const OLD = o.oldTtl || 3600, GOAL = o.goal || 300; const TTLS = [3600, 900, 300, 60]; const LEADS = [[0, 'au moment de la bascule'], [1800, '30 minutes avant'], [3600, '1 heure avant'], [86400, 'la veille'], [345600, '4 jours avant']];
  let ttl = 3600, lead = 0, done = false;
  const worst = () => lead >= OLD ? ttl : Math.max(ttl, OLD - lead); // pire cas : un résolveur a mis l'ancienne réponse en cache juste avant l'abaissement
  const fmt = s => s >= 3600 ? `${Math.round(s / 360) / 10} h` : s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`;
  el.innerHTML = `<div class="game pj-g"><p class="pj-g-intro">${o.intro || `L'enregistrement a aujourd'hui un TTL de ${fmt(OLD)}. Objectif : qu'au pire, un client soit redirigé vers le nouveau site au plus ${fmt(GOAL)} après la bascule, sans écraser les résolveurs de requêtes.`}</p><div class="pj-g-ttl"></div><div class="gfb"></div></div>`;
  const box = el.querySelector('.pj-g-ttl');
  const draw = () => { const wv = worst(); const pct = Math.min(100, 100 * wv / OLD);
    box.innerHTML = `<fieldset><legend>Nouveau TTL</legend>${TTLS.map(v => `<label><input type="radio" name="ttl" value="${v}" ${ttl === v ? 'checked' : ''} ${done ? 'disabled' : ''}><span>${fmt(v)}</span></label>`).join('')}</fieldset>
      <fieldset><legend>Abaissé</legend>${LEADS.map(([v, t]) => `<label><input type="radio" name="lead" value="${v}" ${lead === v ? 'checked' : ''} ${done ? 'disabled' : ''}><span>${esc(t)}</span></label>`).join('')}</fieldset>
      <div class="pj-g-gauge" role="img" aria-label="Pire délai de redirection : ${fmt(wv)}"><i style="width:${pct}%" class="${wv <= GOAL ? 'ok' : 'ko'}"></i><span>Pire cas après la bascule : <b>${fmt(wv)}</b></span></div>`; };
  draw();
  el.addEventListener('change', e => { if (done) return; if (e.target.name === 'ttl') ttl = +e.target.value; if (e.target.name === 'lead') lead = +e.target.value; draw();
    const wv = worst();
    if (wv > GOAL) { fb(el, false, lead < OLD && ttl <= GOAL ? `Le TTL est bas, mais les résolveurs qui ont mis en cache l'ancienne réponse juste avant la modification la gardent encore ${fmt(OLD - lead)}. Il faut abaisser au moins ${fmt(OLD)} à l'avance.` : `Avec un TTL de ${fmt(ttl)}, certains clients restent ${fmt(wv)} sur l'ancien site.`); return; }
    if (ttl < 300) { fb(el, false, 'Ça marche, mais un TTL de 60 s multiplie par cinq les requêtes vers tes serveurs faisant autorité pour un gain marginal : 300 s suffisent.'); return; }
    done = true; draw(); fb(el, true, o.win || `Pire cas : ${fmt(wv)}. Le TTL abaissé à l'avance a laissé le temps aux caches de se vider ; il sera remonté à ${fmt(OLD)} après stabilisation.`); solve(); });
};

// ===================================================================== 6. GO ou NO-GO : décider sur des critères, à l'heure
// opts.rounds = [{ at: '02:10', facts: [[critère, valeur, ok]], a: 'GO' | 'NO-GO' | 'RETOUR', w }]
W.pjGo = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="pj-g-go"><div class="pj-g-clock">${esc(r.at)}</div><ul>${r.facts.map(([c, v, ok]) => `<li class="${ok ? 'ok' : 'ko'}"><span>${esc(c)}</span><b>${esc(v)}</b></li>`).join('')}</ul></div><div class="pj-g-two">${(r.opts || ['GO', 'NO-GO']).map(x => `<button type="button" data-d="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-d]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-d]').forEach(x => { x.disabled = true; if (x.dataset.d === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(t.dataset.d === r.a, r.w); });
}, solve, o.intro || 'Lis les critères et l\'heure, puis décide.');
})(typeof window !== 'undefined' ? window : globalThis);

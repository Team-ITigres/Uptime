/* Uptime · Mesurer et traiter le risque — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .cq-g-* dans course.css.
   Les comparaisons portent sur des index ou des identifiants, jamais sur un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, CQ = G.CRQ; const { esc, shuffle } = K; const { eur, num } = CQ.util;
const box = (el, html) => { el.innerHTML = `<div class="game cq-gk">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };

// ===================================================================== 1. Vingt ans : voir ce que « une fois tous les vingt ans » veut dire
W.cqYears = (el, o = {}, solve = () => {}) => {
  const aros = [0.05, 0.1, 0.5, 2]; let aro = 0.05, seed = Math.floor(Math.random() * 233280), runs = 0; const seen = new Set();
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const b = box(el, `<div class="cq-g-top"><div class="cq-g-row" role="group" aria-label="Fréquence annuelle">${aros.map(a => `<button type="button" class="cq-g-opt ${a === aro ? 'on' : ''}" data-r="${a}">${num(a, 2)} par an</button>`).join('')}</div><button type="button" class="btn sm" data-go>Tirer vingt ans au sort</button></div><div class="cq-g-years"></div><p class="cq-g-lab"></p>`);
  const draw = hits => { b.querySelector('.cq-g-years').innerHTML = Array.from({ length: 20 }, (_, i) => { const n = hits ? hits[i] : 0; return `<i class="${n ? 'hit' : ''}" title="Année ${i + 1} : ${n} événement${n > 1 ? 's' : ''}">${n || i + 1}</i>`; }).join(''); };
  draw(null); b.querySelector('.cq-g-lab').innerHTML = 'Chaque case est une année. Attendu en vingt ans : <b>1 événement</b>.';
  b.addEventListener('click', e => {
    const r = e.target.closest('[data-r]'); if (r) { aro = +r.dataset.r; b.querySelectorAll('[data-r]').forEach(x => x.classList.toggle('on', x === r)); draw(null); b.querySelector('.cq-g-lab').innerHTML = `Attendu en vingt ans : <b>${num(aro * 20, 1)} événement${aro * 20 > 1 ? 's' : ''}</b>.`; return; }
    if (!e.target.closest('[data-go]')) return; runs++; seen.add(aro);
    const hits = Array.from({ length: 20 }, () => { let n = 0; const q = Math.exp(-aro); let p = rnd(); while (p > q) { n++; p *= rnd(); } return n; });
    const tot = hits.reduce((s, x) => s + x, 0); draw(hits);
    b.querySelector('.cq-g-lab').innerHTML = `Tirage : <b>${tot} événement${tot > 1 ? 's' : ''}</b>. Attendu en moyenne : ${num(aro * 20, 1)}.`;
    const ok = runs >= 4 && seen.size >= 2; K.fb(el, true, ok ? '<b>La fréquence annuelle est une moyenne, pas un calendrier.</b> Un risque « une fois tous les vingt ans » peut frapper deux années de suite, ou ne pas se montrer en vingt ans. C\'est pour cela qu\'on regarde aussi le coût d\'un seul événement.' : `Continue : ${Math.max(0, 4 - runs)} tirage${4 - runs > 1 ? 's' : ''} encore${seen.size < 2 ? ', avec au moins deux fréquences différentes' : ''}.`);
    if (ok) solve();
  });
  K.fb(el, true, o.intro || 'Tire plusieurs fois au sort, puis change la fréquence.');
};

// ===================================================================== 2. La chaîne du calcul : trois faits à lire dans un récit, puis deux produits à former
// opts.rounds = [{ t, p, av, ef, aro, w }] ; les distracteurs sont des erreurs réelles (fréquence inversée, valeur totale au lieu de la part)
W.cqChain = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const sle = r.av * r.ef / 100, ale = sle * r.aro; b.classList.add('cq-gk'); const mk = (v, wrong) => { const s = [...new Set([v].concat(wrong))].slice(0, 4); return shuffle(s); };
  const steps = [
    { t: 'La perte lors d\'un seul événement', v: sle, o: mk(sle, [r.av, r.av * (100 - r.ef) / 100, sle * r.aro].filter(x => Math.round(x) !== Math.round(sle))) },
    { t: 'La perte attendue par an', v: ale, o: mk(ale, [sle, sle / r.aro, r.av * r.aro].filter(x => Math.round(x) !== Math.round(ale))) }];
  let i = 0, miss = 0;
  b.innerHTML = `<div class="cq-g-say"><b>${esc(r.t)}</b>${r.p}</div><ol class="cq-g-chain">${steps.map((s, k) => `<li data-s="${k}"><span>${k + 1}</span><div><p class="cq-g-lab">${s.t}</p><div class="cq-g-row"></div></div></li>`).join('')}</ol>`;
  const draw = () => steps.forEach((s, k) => { b.querySelector(`[data-s="${k}"] .cq-g-row`).innerHTML = k > i ? '<span class="cq-g-lab">Après l\'étape précédente</span>' : s.o.map((v, j) => `<button type="button" class="cq-g-opt ${k < i && v === s.v ? 'right' : ''}" data-k="${k}" data-j="${j}" ${k < i ? 'disabled' : ''}>${eur(v)}</button>`).join(''); }); draw();
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || t.disabled || b.dataset.lock) return; const s = steps[+t.dataset.k]; if (s.o[+t.dataset.j] !== s.v) { miss++; t.classList.add('wrong'); t.disabled = true; return; } i++; draw(); if (i >= steps.length) { b.dataset.lock = 1; done(miss === 0, `${eur(r.av)} × ${num(r.ef)} % = <b>${eur(sle)}</b> par événement. ${eur(sle)} × ${num(r.aro, 3)} = <b>${eur(ale)}</b> par an. ${r.w || ''}`); } });
}, solve, o.intro || 'Lis les faits, puis construis les deux montants.');

// ===================================================================== 3. La balance : jusqu'où peut-on payer une mesure ?
W.cqBalance = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, cost = R[0].start;
  const b = box(el, '<div class="cq-g-body"></div>'); const body = b.querySelector('.cq-g-body');
  const draw = () => { const r = R[i], gain = r.before - r.after, val = gain - cost; body.innerHTML = `<div class="cq-g-say"><b>${esc(r.t)}</b>Sans la mesure, le risque coûte ${eur(r.before)} par an en moyenne. Avec elle, ${eur(r.after)}.</div><div class="cq-g-cols"><div class="cq-g-bal"></div><div><label class="cq-g-sl"><span>Coût annuel de la mesure<b class="cv"></b></span><input type="range" min="0" max="${r.max}" step="${r.step}" value="${cost}" aria-label="Coût annuel de la mesure"></label><p class="cq-g-lab">Valeur pour Aurora</p><p class="cq-g-big"></p><p class="cq-g-lab" style="margin:8px 0">${esc(r.ask)}</p><button type="button" class="btn sm" data-ok>Proposer ce prix</button></div></div>`; paint(); };
  const paint = () => { const r = R[i], gain = r.before - r.after, val = gain - cost; body.querySelector('.cq-g-bal').innerHTML = CQ.balance(gain, cost, true); body.querySelector('.cv').textContent = eur(cost); const g = body.querySelector('.cq-g-big'); g.textContent = (val > 0 ? '+' : '') + eur(val); g.className = 'cq-g-big ' + (val >= 0 ? 'ok' : 'ko'); };
  b.addEventListener('input', e => { if (e.target.type === 'range') { cost = +e.target.value; paint(); } });
  b.addEventListener('click', e => { if (!e.target.closest('[data-ok]')) return; const r = R[i], gain = r.before - r.after; if (cost !== gain) { K.fb(el, false, cost > gain ? `À ce prix, la mesure coûte plus qu'elle n'évite. Elle évite ${eur(r.before)} − ${eur(r.after)}.` : 'Elle est rentable à ce prix, mais on cherche le prix maximal : celui où la balance est à plat.'); return; }
    i++; if (i < R.length) { cost = R[i].start; draw(); K.fb(el, true, `<b>Oui.</b> ${r.w}`); } else { body.querySelector('[data-ok]').disabled = true; K.fb(el, true, `<b>Oui.</b> ${r.w}`); solve(); } });
  draw(); K.fb(el, true, o.intro || 'Déplace le coût jusqu\'à mettre la balance à plat : c\'est le prix à ne pas dépasser.');
};

// ===================================================================== 4. Où le contrôle agit-il ? frise d'un incident : avant, pendant, après
// opts.items = [{ t, z: 0 avant | 1 pendant | 2 après, f, w }]
W.cqTime = (el, o = {}, solve = () => {}) => {
  const Z = ['Avant : empêcher', 'Pendant : voir', 'Après : réparer']; const items = shuffle(o.items.map((x, i) => Object.assign({ i }, x))); let k = 0, good = 0;
  const b = box(el, '<div class="cq-g-body"></div>'), body = b.querySelector('.cq-g-body'); const put = [[], [], []];
  const draw = () => { const x = items[k]; body.innerHTML = `${x ? `<div class="cq-g-say"><b>${esc(x.t)}</b>Où agit cette mesure ?</div>` : ''}<div class="cq-g-cols" style="grid-template-columns:repeat(3,minmax(0,1fr))">${Z.map((z, j) => `<div><button type="button" class="cq-g-opt" data-z="${j}" style="width:100%;padding-inline:6px" ${x ? '' : 'disabled'}><b>${z}</b></button><ul style="margin-top:8px">${put[j].map(t => `<li class="cq-g-lab" style="margin-bottom:4px">${esc(t)}</li>`).join('')}</ul></div>`).join('')}</div>`; };
  b.addEventListener('click', e => { const t = e.target.closest('[data-z]'); if (!t || !items[k]) return; const x = items[k]; if (+t.dataset.z !== x.z) { K.fb(el, false, `Pas là. ${x.w}`); t.classList.add('wrong'); return; } put[x.z].push(x.t); good++; k++; draw(); if (k >= items.length) { K.fb(el, true, `<b>Frise complète.</b> ${o.end || ''}`); solve(); } else K.fb(el, true, `<b>${esc(x.f)}.</b> ${x.w}`); });
  draw(); K.fb(el, true, o.intro || 'Place chaque mesure sur la frise de l\'incident.');
};

// ===================================================================== 5. L'arbre d'attaque : couper une branche ne suffit pas
W.cqTree = (el, o = {}, solve = () => {}) => {
  const L = { tree: [] }; const N = { O: [320, 30, 'Entrer sans billet'], A: [120, 110, 'Copier un billet', 2], B: [320, 110, 'Voler un terminal ET son code', null], C: [520, 110, 'Corrompre un agent', 12], B1: [250, 196, 'Voler le terminal', 3], B2: [400, 196, 'Deviner le code', 1] };
  const M = { m1: ['Billet à code changeant', { A: 40 }], m2: ['Code à six chiffres, blocage après cinq essais', { B2: 40 }], m3: ['Deux agents par entrée', { C: 30 }], m4: ['Affiche « la fraude est punie »', {}] }; const goal = 12; let tried = 0;
  const v = id => (id === 'B' ? v('B1') + v('B2') : id === 'O' ? Math.min(v('A'), v('B'), v('C')) : N[id][3] + L.tree.reduce((s, m) => s + (M[m][1][id] || 0), 0));
  const b = box(el, '<div class="cq-g-body"></div>'), body = b.querySelector('.cq-g-body');
  const draw = () => { const best = ['A', 'B', 'C'].find(x => v(x) === v('O')); const on = id => id === 'O' || id === best || (best === 'B' && (id === 'B1' || id === 'B2')); const E = [['O', 'A'], ['O', 'B'], ['O', 'C'], ['B', 'B1'], ['B', 'B2']];
    body.innerHTML = `<svg class="cq-g-tree" viewBox="0 0 640 236" role="img" aria-label="Arbre d'attaque. Chemin le moins cher : ${v('O')} jours">${E.map(([p, c]) => `<path class="e ${on(p) && on(c) ? 'on' : ''}" d="M${N[p][0]} ${N[p][1] + 18}V${(N[p][1] + N[c][1]) / 2}H${N[c][0]}V${N[c][1] - 22}"/>`).join('')}${Object.keys(N).map(id => { const w = id === 'B' ? 210 : id === 'O' ? 160 : 136; return `<g class="${on(id) ? 'on' : ''}"><rect x="${N[id][0] - w / 2}" y="${N[id][1] - 22}" width="${w}" height="44" rx="8"/><text x="${N[id][0]}" y="${N[id][1] - 3}" text-anchor="middle">${esc(N[id][2])}</text><text class="v" x="${N[id][0]}" y="${N[id][1] + 14}" text-anchor="middle">${v(id)} jours</text></g>`; }).join('')}</svg>
      <div class="cq-g-row" role="group" aria-label="Mesures">${Object.entries(M).map(([k, m]) => `<button type="button" class="cq-g-opt ${L.tree.includes(k) ? 'on' : ''}" data-m="${k}" aria-pressed="${L.tree.includes(k)}">${esc(m[0])}</button>`).join('')}</div>`; };
  b.addEventListener('click', e => { const t = e.target.closest('[data-m]'); if (!t) return; const k = t.dataset.m; if (L.tree.includes(k)) L.tree = L.tree.filter(x => x !== k); else { if (L.tree.length >= 2) { K.fb(el, false, 'Deux mesures au plus : retire-en une.'); return; } L.tree.push(k); } tried++; draw(); const c = v('O');
    if (c >= goal) { K.fb(el, true, `<b>${c} jours.</b> Le fraudeur renonce à dix. Tu as relevé les deux chemins les moins chers, pas le plus spectaculaire.`); solve(); } else K.fb(el, true, `Chemin le moins cher : <b>${c} jours</b>. ${tried > 1 && L.tree.includes('m1') && !L.tree.includes('m2') ? 'L\'attaquant change simplement de branche.' : 'Il faut dépasser dix jours.'}`); });
  draw(); K.fb(el, true, o.intro || 'Le fraudeur accepte dix jours d\'effort au plus. Choisis deux mesures.');
};

// ===================================================================== 6. Retrouver un composant caché : nom, version, empreinte
W.cqBom = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.classList.add('cq-gk'); b.innerHTML = `<div class="cq-g-say"><b>${esc(r.t)}</b>${r.p}</div><div class="cq-g-bom">${r.c.map((c, j) => `<button type="button" class="cq-g-opt" data-j="${j}"><b>${esc(c[0])}</b><code>${esc(c[1])}</code><code>${esc(c[2])}</code></button>`).join('')}<button type="button" class="cq-g-opt" data-j="-1" style="display:block">Aucun de ces composants n'est touché</button></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; if (+x.dataset.j === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(j === r.a, r.w); });
}, solve, o.intro || 'Clique la ligne touchée par l\'alerte.');
})(typeof window !== 'undefined' ? window : globalThis);

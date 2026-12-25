/* Uptime · Le site, le bâtiment et les personnes — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .ec-g-* dans course.css.
   Les comparaisons portent sur des index ou des identifiants, jamais sur un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, CST = G.CST; const { esc, shuffle } = K; const { dur } = CST.util;
const box = (el, html) => { el.innerHTML = `<div class="game ec-gk">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };
const onKey = b => b.addEventListener('keydown', e => { const t = e.target.closest('g[role=button]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });

// ===================================================================== 1. Les couches : poser chaque protection sur le bon anneau
// opts.items = [{ t, r: index d'anneau, w }]
const RINGS = ['Rue et abords', 'Clôture et portail', 'Façade et accueil', 'Couloirs', 'La salle'];
W.ecRings = (el, o = {}, solve = () => {}) => {
  const items = shuffle(o.items.slice()), put = RINGS.map(() => 0); let k = 0, miss = 0;
  const b = box(el, '<div class="ec-g-say"></div><div class="ec-g-cols"><svg viewBox="0 0 440 300" role="group" aria-label="Cinq couches, de la rue à la salle"></svg><ul class="ec-g-lab"></ul></div>'); const svg = b.querySelector('svg'), say = b.querySelector('.ec-g-say'), ul = b.querySelector('ul');
  const fill = i => `color-mix(in srgb,var(--c-acc) ${8 + i * 17}%,var(--c-card))`;
  const draw = () => { svg.innerHTML = RINGS.map((r, i) => `<g role="button" tabindex="0" class="ec-g-ring" data-r="${i}" aria-label="${r}"><ellipse cx="220" cy="150" rx="${212 - i * 42}" ry="${145 - i * 28}" fill="${fill(i)}"/>${put[i] ? `<g transform="translate(${i === 4 ? 220 : 410 - i * 42},${i === 4 ? 172 : 150})"><circle r="11" fill="var(--c-ok)" style="stroke:none"/><text y="4.500" text-anchor="middle" font-size="13" font-weight="700" fill="var(--c-card)">${put[i]}</text></g>` : ''}<text x="220" y="${i === 4 ? 150 : 25 + i * 28}" text-anchor="middle" font-size="14" font-weight="600" fill="${i > 3 ? 'var(--c-on)' : 'var(--c-ink)'}" pointer-events="none">${r}</text></g>`).join(''); const x = items[k]; say.innerHTML = x ? `<b>${esc(x.t)}</b>Clique la couche où cette protection agit.` : '<b>Les cinq couches sont garnies.</b>'; };
  draw(); onKey(b);
  b.addEventListener('click', e => { const g = e.target.closest('[data-r]'), x = items[k]; if (!g || !x) return; if (+g.dataset.r !== x.r) { miss++; K.fb(el, false, `Pas sur « ${RINGS[+g.dataset.r]} ». Demande-toi où se tient l'intrus quand il rencontre cette protection.`); return; } put[x.r]++; ul.insertAdjacentHTML('beforeend', `<li>${esc(x.t)}</li>`); k++; draw(); if (k >= items.length) { K.fb(el, true, o.end || 'Bien.'); solve(); } else K.fb(el, true, x.w); });
  K.fb(el, true, o.intro || 'Du dehors vers le dedans : chaque couche a son travail.');
};

// ===================================================================== 2. L'alerte au bon endroit : placer la détection sur le chemin
// opts.rounds = [{ t, p, seg: [[nom, secondes]], g: temps de la garde, w }]
W.ecDelay = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, at = R[0].seg.length;
  const b = box(el, '<div class="ec-g-body"></div>'), body = b.querySelector('.ec-g-body');
  const left = () => R[i].seg.slice(at).reduce((s, x) => s + x[1], 0);
  const paint = () => { const r = R[i], T = Math.max(r.seg.reduce((s, x) => s + x[1], 0), r.seg.slice(0, at).reduce((s, x) => s + x[1], 0) + r.g), pct = s => s / T * 100, a = pct(r.seg.slice(0, at).reduce((s, x) => s + x[1], 0)), g = Math.min(100, a + pct(r.g));
    body.innerHTML = `<div class="ec-g-say"><b>${esc(r.t)}</b>${r.p}</div><p class="ec-g-lab">Son chemin, de la rue à la salle. Choisis où l'alerte se déclenche.</p><div class="ec-g-trk">${r.seg.map(([n, s], k) => `<i class="${k >= at ? 'af' : ''}" style="flex:${s}" title="${esc(n)}, ${dur(s)}">${k + 1}</i>`).join('')}<u class="${a > 75 ? 'r' : ''}" style="left:${a}%"><span>Alerte</span></u><u class="g ${g > 60 ? 'r' : ''}" style="left:${g}%"><span>${a > 45 && Math.abs(g - a) < 24 ? '' : 'Garde'}</span></u></div><div class="ec-g-row" role="group" aria-label="Endroit de l'alerte">${r.seg.map(([n], k) => `<button type="button" class="ec-g-opt ${k === at ? 'on' : ''}" data-k="${k}">Avant ${k + 1}. ${esc(n)}</button>`).join('')}<button type="button" class="ec-g-opt ${at === r.seg.length ? 'on' : ''}" data-k="${r.seg.length}">Après son départ</button></div><p class="ec-g-lab">Il lui reste <b>${dur(left())}</b> après l'alerte. La garde met <b>${dur(r.g)}</b>.</p><button type="button" class="btn sm" data-ok>Je garde cet endroit</button>`; };
  paint();
  b.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (k) { at = +k.dataset.k; paint(); return; } if (!e.target.closest('[data-ok]')) return; const r = R[i];
    if (left() < r.g) { K.fb(el, false, `Trop tard : il est reparti ${dur(r.g - left())} avant l'arrivée de la garde. Les obstacles franchis avant l'alerte ne comptent pas.`); return; }
    i++; if (i < R.length) { at = R[i].seg.length; paint(); K.fb(el, true, `<b>Rejoint à temps.</b> ${r.w}`); } else { body.querySelector('[data-ok]').disabled = true; body.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; }); K.fb(el, true, `<b>Rejoint à temps.</b> ${r.w}`); solve(); } });
  K.fb(el, true, o.intro || 'Un mur ne vaut que si quelqu\'un est déjà en route.');
};

// ===================================================================== 3. Trois réglages pour une porte
// opts.rounds = [{ t, p, m: 'safe'|'secure', w }] ; la sortie libre est toujours exigée quand des gens sont dedans
W.ecDoors = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, m = null, x = null;
  const b = box(el, '<div class="ec-g-body"></div>'), body = b.querySelector('.ec-g-body');
  const paint = () => { const r = R[i]; body.innerHTML = `<div class="ec-g-say"><b>${esc(r.t)}</b>${r.p}</div><div class="ec-g-cols"><div><p class="ec-g-lab">Sans courant, depuis l'extérieur</p><div class="ec-g-row">${[['safe', 'Elle s\'ouvre'], ['secure', 'Elle reste verrouillée']].map(([k, t]) => `<button type="button" class="ec-g-opt ${m === k ? 'on' : ''}" data-m="${k}">${t}</button>`).join('')}</div></div><div><p class="ec-g-lab">Pour sortir, de l'intérieur</p><div class="ec-g-row">${[['b', 'Présenter un badge'], ['p', 'Pousser une barre']].map(([k, t]) => `<button type="button" class="ec-g-opt ${x === k ? 'on' : ''}" data-e="${k}">${t}</button>`).join('')}</div></div></div><button type="button" class="btn sm" data-ok ${m && x ? '' : 'disabled'}>Couper le courant et essayer</button>`; };
  paint();
  b.addEventListener('click', e => { const a = e.target.closest('[data-m]'), c = e.target.closest('[data-e]'); if (a) { m = a.dataset.m; paint(); return; } if (c) { x = c.dataset.e; paint(); return; } if (!e.target.closest('[data-ok]') || !m || !x) return; const r = R[i];
    if (x === 'b') { K.fb(el, false, m === 'safe' ? 'Sans courant, la porte s\'est ouverte. Mais un soir de fumée, avec du courant, il faudrait trouver son badge. On ne fait jamais dépendre une sortie d\'un badge.' : 'Quelqu\'un est à l\'intérieur, le lecteur est éteint. Il ne sort plus.'); return; }
    if (m !== r.m) { K.fb(el, false, r.no); return; }
    i++; m = x = null; if (i < R.length) { paint(); K.fb(el, true, `<b>Oui.</b> ${r.w}`); } else { body.querySelectorAll('button').forEach(y => { y.disabled = true; }); K.fb(el, true, `<b>Oui.</b> ${r.w}`); solve(); } });
  K.fb(el, true, o.intro || 'Deux questions séparées : qui peut entrer, et comment on sort.');
};

// ===================================================================== 4. Quel feu, quel moyen, et qui est là ?
// opts.rounds = [{ t, p, cls, agents: [[nom, 'ok' | explication]], w }]
W.ecFire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  b.classList.add('ec-gk'); let step = 0, miss = 0; const ag = shuffle(r.agents.map((a, i) => [a[0], a[1], i]));
  const paint = () => { b.innerHTML = `<div class="ec-g-say"><b>${esc(r.t)}</b>${r.p}</div><p class="ec-g-lab">1. Quelle classe de feu, dans le classement américain ?</p><div class="ec-g-row">${['A', 'B', 'C', 'D', 'K'].map(c => `<button type="button" class="ec-g-opt ${step && c === r.cls ? 'right' : ''}" data-c="${c}" ${step ? 'disabled' : ''}>${esc(CST.FCLS[c])}</button>`).join('')}</div>${step ? `<p class="ec-g-lab">2. Avec quoi l'éteindre ici ?</p><div class="ec-g-row">${ag.map(a => `<button type="button" class="ec-g-opt" data-g="${a[2]}">${esc(a[0])}</button>`).join('')}</div>` : ''}<p class="ec-g-lab" data-m aria-live="polite"></p>`; };
  paint(); const say = t => { b.querySelector('[data-m]').innerHTML = t; };
  b.addEventListener('click', e => { if (b.dataset.lock) return; const c = e.target.closest('[data-c]'), g = e.target.closest('[data-g]');
    if (c && !step) { if (c.dataset.c !== r.cls) { miss++; c.classList.add('wrong'); c.disabled = true; say('Demande-toi ce qui brûle, pas où cela brûle.'); return; } step = 1; paint(); return; }
    if (g) { const a = r.agents[+g.dataset.g]; if (a[1] !== 'ok') { miss++; g.classList.add('wrong'); g.disabled = true; say(esc(a[1])); return; } g.classList.add('right'); b.dataset.lock = 1; done(miss === 0, r.w); } });
}, solve, o.intro || 'Deux décisions par feu : la classe, puis le moyen.');

// ===================================================================== 5. Le trou dans le registre
// opts.rounds = [{ t, rows: [[quand, qui remet, qui reçoit, pourquoi]], a: index de l'intervalle fautif (avant la ligne a), -1 si aucun, w }]
W.ecHole = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  b.classList.add('ec-gk'); let bad = 0;
  b.innerHTML = `<div class="ec-g-say"><b>${esc(r.t)}</b>Suis l'objet de main en main. À quelle ligne ne sait-on plus qui le tenait, ou pourquoi ?</div><div class="ec-g-row" style="flex-direction:column">${r.rows.map((x, i) => `<button type="button" class="ec-g-opt" data-i="${i}"><b>${esc(x[0])}</b> · ${esc(x[1])} → ${esc(x[2])}<br>${esc(x[3])}</button>`).join('')}<button type="button" class="ec-g-opt" data-i="-1">Aucune : la chaîne est complète</button></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock || t.disabled) return; if (+t.dataset.i !== r.a) { bad++; t.classList.add('wrong'); t.disabled = true; return; } t.classList.add('right'); b.dataset.lock = 1; done(bad === 0, r.w); });
}, solve, o.intro || 'Celui qui reçoit doit être celui qui remet ensuite.');

// ===================================================================== 6. Au téléphone : parler sans trahir
// opts.steps = [{ in, o: [[réplique, 'ok' | ce qui arrive]], w }]
W.ecCall = (el, o = {}, solve = () => {}) => {
  const S = o.steps; let i = 0, said = [], order = [];
  const b = box(el, '<div class="ec-g-body"></div>'), body = b.querySelector('.ec-g-body');
  const paint = () => { const s = S[i]; if (s) order = shuffle(s.o.map((x, k) => k)); body.innerHTML = `<div class="ec-g-say">${said.map(([w, t]) => `<p><b style="display:inline">${w} :</b> ${esc(t)}</p>`).join('')}${s ? `<p><b style="display:inline">${esc(s.who || o.who)} :</b> ${esc(s.in)}</p>` : ''}</div>${s ? `<p class="ec-g-lab">Que réponds-tu ?</p><div class="ec-g-row" style="flex-direction:column">${order.map(k => `<button type="button" class="ec-g-opt" data-k="${k}">${esc(s.o[k][0])}</button>`).join('')}</div>` : ''}`; };
  paint();
  b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t || !S[i]) return; const s = S[i], x = s.o[+t.dataset.k]; if (x[1] !== 'ok') { t.classList.add('wrong'); t.disabled = true; K.fb(el, false, x[1]); return; } said.push([esc(s.who || o.who), s.in], ['Toi', x[0]]); i++; paint(); if (i >= S.length) { K.fb(el, true, o.end || s.w); solve(); } else K.fb(el, true, s.w); });
  K.fb(el, true, o.intro || 'Quelqu\'un écoute peut-être. Choisis chaque réponse avec soin.');
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · BTS SIO SISR — Risques, obligations et preuves : huit mini-jeux propres au cours (contrat (el, opts, solve)).
   Styles : .rq-g-* dans course.css. Les réponses se comparent par identifiant, jamais par le texte affiché (la typographie
   française de l'application modifie les espaces). Niveaux de risque et échéances sont recalculés par le modèle G.RISQ. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.RISQ;
const { esc } = K, { T, eur } = X.util;
const same = (a, b) => a.slice().sort().join() === b.slice().sort().join();
const gk = h => `<div class="rq-gk">${h}</div>`;
const lock = b => { b.dataset.lock = 1; b.querySelectorAll('button,input,select').forEach(x => { x.disabled = true; }); };

// ===================================================================== 1. Les quatre voyants : quels besoins sont touchés ?
// rounds : { t, a: ['c', 'i'], w }
const LAMP = { d: ['Disponibilité', 'Ça répond ?', 'M12 3v9M6.5 7a8 8 0 1 0 11 0'], i: ['Intégrité', 'C\'est exact ?', 'm5 12 5 5 9-10'], c: ['Confidentialité', 'C\'est resté secret ?', 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4'], p: ['Preuve', 'On peut retrouver qui et quand ?', 'M6 3h9l4 4v14H6zM9 13h7M9 17h5'] };
W.rqVoyants = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const off = new Set();
  const paint = () => {
    b.innerHTML = gk(`<p class="rq-g-cas">${r.t}</p><div class="rq-g-lamps" role="group" aria-label="Besoins touchés">${Object.keys(LAMP).map(k => `<button type="button" data-l="${k}" class="${off.has(k) ? 'off' : ''}" aria-pressed="${off.has(k)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${LAMP[k][2]}"/></svg><b>${LAMP[k][0]}</b><small>${off.has(k) ? 'perdu' : LAMP[k][1]}</small></button>`).join('')}</div>
      <div class="rq-g-foot"><button type="button" class="btn sm" data-ok ${off.size ? '' : 'disabled'}>Valider</button></div>`);
  };
  paint();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return;
    const l = e.target.closest('[data-l]'); if (l) { const k = l.dataset.l; if (off.has(k)) off.delete(k); else off.add(k); paint(); const n = b.querySelector(`[data-l="${k}"]`); if (n) n.focus(); return; }
    if (!e.target.closest('[data-ok]')) return;
    lock(b); b.querySelectorAll('[data-l]').forEach(x => { x.classList.add(r.a.includes(x.dataset.l) ? 'want' : 'keep'); });
    done(same([...off], r.a), `Touché : <b>${r.a.map(k => LAMP[k][0].toLowerCase()).join(' et ')}</b>. ${r.w}`);
  });
}, solve, o.intro || 'Éteins les voyants des besoins touchés. Il peut y en avoir plusieurs.');

// ===================================================================== 2. Poser un risque sur la matrice
// rounds : { t, g: [valeurs admises], v: [valeurs admises], w }
W.rqPose = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = gk(`<p class="rq-g-cas">${r.t}</p><div class="rq-g-mx" role="group" aria-label="Matrice">${[4, 3, 2, 1].map(g => `<span class="gl">G${g}</span>${[1, 2, 3, 4].map(v => `<button type="button" data-g="${g}" data-v="${v}" class="m${X.level(g, v)}" aria-label="Gravité ${g}, vraisemblance ${v}"></button>`).join('')}`).join('')}<span></span>${[1, 2, 3, 4].map(v => `<span class="vl">V${v}</span>`).join('')}</div>
    <div class="rq-g-ech"><p class="rq-g-lu" aria-live="polite">Survole ou parcours les cases : leur sens s'affiche ici.</p></div>`);
  const lu = b.querySelector('.rq-g-lu'), say = c => { lu.innerHTML = `<b>G${c.dataset.g}</b> ${esc(X.GRAV[c.dataset.g])}<br><b>V${c.dataset.v}</b> ${esc(X.VRAI[c.dataset.v])}`; };
  const over = e => { const c = e.target.closest('[data-g]'); if (c && !b.dataset.lock) say(c); };
  b.addEventListener('mouseover', over); b.addEventListener('focusin', over);
  b.addEventListener('click', e => {
    const c = e.target.closest('[data-g]'); if (!c || b.dataset.lock) return; say(c);
    const g = +c.dataset.g, v = +c.dataset.v, ok = r.g.includes(g) && r.v.includes(v); lock(b); c.classList.add(ok ? 'good' : 'bad');
    b.querySelectorAll('[data-g]').forEach(x => { if (r.g.includes(+x.dataset.g) && r.v.includes(+x.dataset.v)) x.classList.add('good'); });
    done(ok, `Niveau <b>${X.LEVELS[X.level(r.g[0], r.v[0])].toLowerCase()}</b>. ${r.w}`);
  });
}, solve, o.intro || 'De bas en haut, la gravité. De gauche à droite, la vraisemblance. Clique la bonne case.');

// ===================================================================== 3. Le point de bascule : quand la protection coûte-t-elle moins cher ?
// rounds : { t, h: perte par heure, n: heures-personnes par heure, mesure: { t, prix }, max, w }
W.rqBascule = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const par = r.h + r.n * 40, seuil = Math.ceil(r.mesure.prix / par), top = Math.max(par * r.max, r.mesure.prix) * 1.05;
  b.innerHTML = gk(`<p class="rq-g-cas">${r.t}</p><div class="rq-g-bars"><div><span>Ventes perdues</span><i class="v"></i><b class="bv"></b></div><div><span>Travail à refaire</span><i class="t"></i><b class="bt"></b></div><div class="tot"><span>Coût de l'arrêt</span><i class="s"></i><b class="bs"></b></div><div class="mes"><span>${esc(r.mesure.t)}</span><i class="m" style="width:${100 * r.mesure.prix / top}%"></i><b>${eur(r.mesure.prix)}</b></div></div>
    <label class="rq-g-range"><span>Durée de l'arrêt : <b class="hh"></b></span><input type="range" min="0" max="${r.max}" step="1" value="0" aria-label="Durée de l'arrêt en heures"></label><p class="rq-g-lu">Chaque heure coûte ${eur(r.h)} de ventes et ${r.n} personne${r.n > 1 ? 's' : ''} à 40 €.</p><div class="rq-g-foot"><button type="button" class="btn sm" data-ok>C'est à partir de là</button></div>`);
  const rg = b.querySelector('input'), set = () => { const h = +rg.value; b.querySelector('.hh').textContent = `${h} h`; for (const [c, v] of [['v', h * r.h], ['t', h * r.n * 40], ['s', h * par]]) { b.querySelector('i.' + c).style.width = `${100 * v / top}%`; b.querySelector('.b' + c).textContent = eur(v); } b.querySelector('.tot').classList.toggle('over', h * par >= r.mesure.prix); };
  set(); rg.addEventListener('input', set);
  b.addEventListener('click', e => { if (!e.target.closest('[data-ok]') || b.dataset.lock) return; const h = +rg.value, ok = h === seuil; lock(b); done(ok, `Dès <b>${seuil} h</b> d'arrêt, la panne coûte ${eur(seuil * par)}, au moins autant que la protection.${ok ? '' : ` À ${h} h, elle coûte ${eur(h * par)}.`} ${r.w}`); });
}, solve, o.intro || 'Déplace le curseur jusqu\'à la première heure où l\'arrêt coûte au moins autant que la protection.');

// ===================================================================== 4. Course contre l'oubli : sauver les traces avant qu'elles ne disparaissent
// items : { id, n, vie (min), min (durée du geste), w }
W.rqOubli = (el, o = {}, solve = () => {}) => {
  const items = o.items || []; let t, st;
  const reset = () => { t = 0; st = {}; draw(); };
  const draw = msg => {
    const dead = items.filter(i => st[i.id] === 'ko'), ok = items.every(i => st[i.id] === 'ok'), order = items.slice().sort((a, b) => a.pos - b.pos);
    el.innerHTML = `<div class="game">${gk(`<div class="rq-g-top"><b>${t} min</b><span>${items.filter(i => st[i.id] === 'ok').length} / ${items.length} sauvées</span></div><div class="rq-g-traces">${order.map(i => { const left = Math.max(0, i.vie - t), pc = Math.min(100, 100 * left / Math.min(i.vie, 200)); return `<button type="button" data-i="${i.id}" class="${st[i.id] || ''}" ${st[i.id] ? 'disabled' : ''}><span><b>${esc(i.n)}</b><small>${st[i.id] === 'ok' ? 'à l\'abri' : st[i.id] === 'ko' ? 'disparue' : `geste : ${i.min} min · ${i.vie > 900 ? 'stable' : `s'efface dans ${left} min`}`}</small></span><i><em style="width:${st[i.id] === 'ok' ? 100 : st[i.id] === 'ko' ? 0 : pc}%"></em></i></button>`; }).join('')}</div>`)}<div class="gfb"></div><div class="rq-g-foot"><button type="button" class="btn sm ghost" data-re>Recommencer</button></div></div>`;
    if (msg) K.fb(el, !dead.length, msg);
    if (ok) { K.fb(el, true, o.w || 'Tout est sauvé, du plus fragile au plus stable.'); solve(); } else if (dead.length) K.fb(el, false, `Perdu : <b>${dead.map(i => esc(i.n.toLowerCase())).join(', ')}</b>. ${dead[0].w} Recommence dans un autre ordre.`);
  };
  el.onclick = e => {
    if (e.target.closest('[data-re]')) { reset(); return; }
    const x = e.target.closest('[data-i]'); if (!x || x.disabled || items.some(i => st[i.id] === 'ko')) return;
    const it = items.find(i => i.id === x.dataset.i); t += it.min; st[it.id] = 'ok';
    for (const i of items) if (!st[i.id] && i.vie <= t) st[i.id] = 'ko';
    draw(`${esc(it.n)} : à l'abri. ${it.w}`);
  };
  items.forEach((i, k) => { if (i.pos == null) i.pos = (k * 3 + 2) % items.length; });
  reset();
};

// ===================================================================== 5. Le maillon manquant : lire un suivi de pièce
// rounds : { p: titre, rows: [[quand, de, à, pourquoi]], a: index de la ligne fautive, w }
W.rqMaillon = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = gk(`<p class="rq-g-cas">${r.p}</p><div class="rq-g-suivi" role="group" aria-label="Lignes du suivi"><div class="h"><span>Quand</span><span>Remis par</span><span>Reçu par</span><span>Raison</span></div>${r.rows.map((l, i) => `<button type="button" data-i="${i}">${l.map(c => `<span>${esc(c)}</span>`).join('')}</button>`).join('')}</div>`);
  b.addEventListener('click', e => { const x = e.target.closest('[data-i]'); if (!x || b.dataset.lock) return; const i = +x.dataset.i; lock(b); b.querySelectorAll('[data-i]').forEach((q, k) => q.classList.add(k === r.a ? 'good' : k === i ? 'bad' : 'dim')); done(i === r.a, r.w); });
}, solve, o.intro || 'Suis la pièce de main en main. Clique la ligne où l\'histoire ne tient plus.');

// ===================================================================== 6. La bonne porte : à qui s'adresser ?
// rounds : { t, o: [identifiants d'organismes], a: identifiant, w }
W.rqPorte = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = gk(`<p class="rq-g-cas">${r.t}</p><div class="rq-g-portes" role="group" aria-label="Organismes">${r.o.map(id => { const g = X.ORGS.find(q => q.id === id); return `<button type="button" data-p="${id}"><i aria-hidden="true"></i><b>${esc(g.n)}</b><small>${esc(g.who)}</small></button>`; }).join('')}</div>`);
  b.addEventListener('click', e => { const x = e.target.closest('[data-p]'); if (!x || b.dataset.lock) return; const ok = x.dataset.p === r.a; lock(b); x.classList.add(ok ? 'good' : 'bad'); b.querySelector(`[data-p="${r.a}"]`).classList.add('good'); done(ok, r.w); });
}, solve, o.intro || 'Pousse la porte la plus utile, maintenant, dans cette situation.');

// ===================================================================== 7. Soixante-douze heures : trouver le départ, puis la fin
// rounds : { ev: [[instant, texte]], a: index du départ, w }
W.rqDelai = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  let dep = null, day = null; const base = T.n(r.ev[0][0].slice(0, 10) + ' 00:00'), end = T.add(r.ev[r.a][0], 4320);
  const jours = Array.from({ length: 8 }, (_, i) => T.s(base + i * 1440));
  const paint = () => {
    b.innerHTML = gk(`<p class="rq-g-step"><b>1.</b> Quel événement lance le délai ?</p><div class="rq-g-ev">${r.ev.map((v, i) => `<button type="button" data-e="${i}" class="${dep === i ? 'on' : ''}" aria-pressed="${dep === i}"><time>${esc(T.full(v[0]).replace(/ 20\d\d/, ''))}</time><span>${v[1]}</span></button>`).join('')}</div>
      <p class="rq-g-step"><b>2.</b> 72 heures plus tard, quel jour ?</p><div class="rq-g-cal">${jours.map((j, i) => `<button type="button" data-d="${i}" class="${day === i ? 'on' : ''} ${[0, 6].includes(new Date(T.n(j) * 60000).getUTCDay()) ? 'we' : ''}" aria-pressed="${day === i}" ${dep == null ? 'disabled' : ''}><small>${esc(T.long(j).split(' ')[0].slice(0, 3))}.</small><b>${+j.slice(8, 10)}</b></button>`).join('')}</div><div class="rq-g-foot"><button type="button" class="btn sm" data-ok ${dep == null || day == null ? 'disabled' : ''}>Valider</button></div>`);
  };
  paint();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const v = e.target.closest('[data-e]'), d = e.target.closest('[data-d]');
    if (v) { dep = +v.dataset.e; paint(); return; } if (d && !d.disabled) { day = +d.dataset.d; paint(); return; }
    if (!e.target.closest('[data-ok]')) return; const good = jours.findIndex(j => j.slice(0, 10) === end.slice(0, 10)), ok = dep === r.a && day === good; lock(b);
    b.querySelector(`[data-e="${r.a}"]`).classList.add('good'); b.querySelector(`[data-d="${good}"]`).classList.add('good'); if (dep !== r.a) b.querySelector(`[data-e="${dep}"]`).classList.add('bad'); if (day !== good) b.querySelector(`[data-d="${day}"]`).classList.add('bad');
    done(ok, `Fin du délai : <b>${esc(T.full(end))}</b>. ${r.w}`);
  });
}, solve, o.intro || 'Deux choix : le départ, puis le jour de fin. Les week-ends comptent.');

// ===================================================================== 8. Jusqu'où va l'intrus ? Zones atteignables, de proche en proche
// rounds : { t, from: zone, rules: [[de, vers]], w } ; la réponse est calculée en suivant les passages ouverts
const ZONES = { z10: ['Bureautique', 'VLAN 10'], z20: ['Serveurs', 'VLAN 20'], z30: ['Billetterie', 'VLAN 30'], z40: ['Invités', 'VLAN 40'], z50: ['Caméras', 'VLAN 50'] };
const reach = (from, rules) => { const s = new Set([from]); let n; do { n = s.size; for (const [a, b] of rules) if (s.has(a)) s.add(b); } while (s.size > n); s.delete(from); return [...s]; };
W.rqZones = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const sel = new Set(), want = reach(r.from, r.rules);
  b.innerHTML = gk(`<p class="rq-g-cas">${r.t}</p><div class="rq-g-net"><div class="rq-g-zones" role="group" aria-label="Zones du réseau">${Object.keys(ZONES).map(z => `<button type="button" data-z="${z}" ${z === r.from ? 'disabled class="src"' : 'aria-pressed="false"'}><b>${ZONES[z][0]}</b><small>${z === r.from ? 'l\'intrus est ici' : ZONES[z][1]}</small></button>`).join('')}</div>
    <div class="rq-g-rules"><b>Passages ouverts au pare-feu</b>${r.rules.length ? `<ul>${r.rules.map(([x, y]) => `<li>${ZONES[x][0]} <span aria-label="vers">→</span> ${ZONES[y][0]}</li>`).join('')}</ul>` : '<p>Aucun passage entre les zones.</p>'}</div></div><div class="rq-g-foot"><button type="button" class="btn sm ghost" data-rien>Il ne peut aller nulle part</button><button type="button" class="btn sm" data-ok disabled>Valider</button></div>`);
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const z = e.target.closest('[data-z]');
    if (z && !z.disabled) { const k = z.dataset.z; if (sel.has(k)) sel.delete(k); else sel.add(k); z.classList.toggle('on', sel.has(k)); z.setAttribute('aria-pressed', String(sel.has(k))); b.querySelector('[data-ok]').disabled = !sel.size; return; }
    if (e.target.closest('[data-rien]')) sel.clear(); else if (!e.target.closest('[data-ok]')) return;
    lock(b); b.querySelectorAll('[data-z]').forEach(q => { const k = q.dataset.z; if (k === r.from) return; if (want.includes(k)) q.classList.add('bad'); else q.classList.add('good'); });
    done(same([...sel], want), `${want.length ? `Il peut atteindre : <b>${want.map(k => ZONES[k][0]).join(', ')}</b>.` : 'Il reste bloqué dans sa zone.'} ${r.w}`);
  });
}, solve, o.intro || 'Suis les passages, un par un. Une zone atteinte peut ouvrir la porte de la suivante.');
})(typeof window !== 'undefined' ? window : globalThis);

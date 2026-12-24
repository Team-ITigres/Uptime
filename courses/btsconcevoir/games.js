/* Uptime · Concevoir une solution (BTS SIO SISR) — mini-jeux propres au cours (contrat : (el, opts, solve)). Styles : .bc-g-*.
   Les réponses se comparent par index, par identifiant ou par calcul, jamais par le texte affiché : la typographie française le
   modifie. Les pannes et les chemins viennent du moteur de schéma (sim-schema.js), le même que dans l'atelier. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.BCC, S = X.S; const esc = K.esc; const { num, eur } = X.util;
const fb = (el, ok, h) => K.fb(el, ok, h);
const shell = (el, intro, body) => { el.innerHTML = `<div class="game bc-g"><p class="bc-g-in">${intro}</p>${body}<div class="gfb" aria-live="polite"></div></div>`; };
const go = (t, a = 'v', c = '') => `<button type="button" class="btn sm ${c}" data-${a}>${t}</button>`;
const hit = (e, k) => e.target.closest(`[data-${k}]`);
// ordre d'affichage mélangé, mais jamais dans l'ordre de départ
const mixed = n => { let a; do { a = K.shuffle(Array.from({ length: n }, (_, i) => i)); } while (n > 2 && a.every((v, i) => v === i)); return a; };

// un petit schéma en une ligne par élément : nodes [[clé, type, nom, x, y, extra]], links [[a, b, vlan, longueur, support]]
X.mini = o => {
  const D = S.empty(), id = {}; (o.nets || []).forEach(n => S.op(D, 'net.add', n));
  o.nodes.forEach(([k, type, name, x, y, e]) => { id[k] = S.op(D, 'add', { type, name, x, y, n: e && e.n }); Object.assign(S.node(D, id[k]), e || {}); });
  o.links.forEach(([a, b, v, len, m]) => { const l = S.op(D, 'link', { a: id[a], b: id[b], v, len }); if (m) S.op(D, 'lset', { id: l, k: 'm', v: m }); });
  (o.gws || []).forEach(([k, vlan]) => S.op(D, 'gw', { id: id[k], vlan, on: true })); D.flows = o.flows || []; return { D, id };
};

// ===================================================================== 1. Le fil des numéros : exigence, choix, test
// opts : { cols: [titre × 3], rows: [[exigence, choix, test, pourquoi]], win }
W.bcFil = (el, o = {}, solve = () => {}) => {
  const N = o.rows.length, ord = [0, 1, 2].map(() => mixed(N)), pick = [null, null, null], got = []; let done = false;
  shell(el, 'Choisis une carte dans chaque colonne. Les trois doivent raconter la même histoire : ce qu\'on veut, ce qu\'on met en place, comment on le prouve.', '<div class="bc-g-fil"><div class="cols"></div></div>');
  const draw = () => { el.querySelector('.cols').innerHTML = o.cols.map((t, c) => `<div><h4>${t}</h4>${ord[c].map(r => { const k = got.indexOf(r); return `<button type="button" class="bc-g-row ${k >= 0 ? 't' + k % 4 : ''}" data-c="${c}" data-r="${r}" aria-pressed="${pick[c] === r}" ${k >= 0 ? 'disabled' : ''}>${esc(o.rows[r][c])}</button>`; }).join('')}</div>`).join(''); };
  el.addEventListener('click', e => {
    const b = hit(e, 'r'); if (!b || done || b.disabled) return; const c = +b.dataset.c, r = +b.dataset.r; pick[c] = pick[c] === r ? null : r;
    if (pick.every(p => p != null)) {
      const ok = pick.every(p => p === pick[0]);
      if (ok) { got.push(r); fb(el, true, o.rows[r][3]); } else { const odd = pick[0] !== pick[1] ? 'Ce choix ne sert pas cette exigence.' : 'Le choix convient, mais ce test prouve autre chose.'; fb(el, false, odd + ' Suis le fil : que veut-on, et comment le saura-t-on ?'); }
      pick.fill(null); if (got.length === N) { done = true; fb(el, true, `${o.rows[r][3]}<br>${o.win}`); solve(); }
    }
    draw(); const f = el.querySelector(`[data-c="${c}"][data-r="${r}"]`); if (f && !f.disabled) f.focus({ preventScroll: true });
  });
  draw(); fb(el, true, `${N} fils à reconstituer.`);
};

// ===================================================================== 2. L'onde : ce qu'un changement touche
// opts.rounds : [{ t, src, n: [[nom, touché ?, pourquoi] × 6], w }]
W.bcOnde = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const P = [[110, 50], [340, 36], [570, 50], [110, 250], [340, 264], [570, 250]], pick = new Set(); let lock = false; let bad = [];
  const box = (x, y, t, c, a) => { const ws = t.split('|'); return `<g class="n ${c}" ${a}><rect x="${x - 94}" y="${y - 25}" width="188" height="50" rx="9"/>${ws.map((w, i) => `<text x="${x}" y="${y + 5 + (i - (ws.length - 1) / 2) * 17}">${esc(w)}</text>`).join('')}</g>`; };
  const draw = () => { b.innerHTML = `<div class="bc-g bc-g-onde"><p>${r.t}</p><svg viewBox="0 0 680 300" role="group" aria-label="Éléments peut-être touchés">${P.map(([x, y], i) => `<line x1="340" y1="150" x2="${x}" y2="${y}" class="${pick.has(i) ? 'hot' : ''}"/>`).join('')}${box(340, 150, r.src, 'src', '')}${r.n.map((n, i) => box(P[i][0], P[i][1], n[0], `${pick.has(i) ? 'pick' : ''} ${bad.includes(i) ? 'bad' : ''}`, `data-i="${i}" ${lock ? '' : 'tabindex="0"'} role="button" aria-pressed="${pick.has(i)}" aria-label="${esc(n[0].replace('|', ' '))}"`)).join('')}</svg><div class="bc-g-bar">${lock ? '' : go('Vérifier')}</div></div>`; };
  const tap = i => { if (lock) return; if (pick.has(i)) pick.delete(i); else pick.add(i); draw(); const n = b.querySelector(`[data-i="${i}"]`); if (n) n.focus({ preventScroll: true }); };
  b.addEventListener('click', e => { const n = hit(e, 'i'); if (n) { tap(+n.dataset.i); return; } if (!hit(e, 'v') || lock) return; lock = true; bad = r.n.map((x, i) => i).filter(i => r.n[i][1] !== pick.has(i)); draw(); done(!bad.length, `${bad.length ? bad.map(i => `<b>${esc(r.n[i][0].replace('|', ' '))}</b> : ${r.n[i][2]}`).join(' ') + ' ' : ''}${r.w}`); });
  b.addEventListener('keydown', e => { const n = hit(e, 'i'); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(+n.dataset.i); } });
  draw();
}, solve, 'Clique sur tout ce que le changement touche, puis vérifie.');

// ===================================================================== 3. L'iceberg : ce qu'on paye après l'achat
// opts : { years, buy: [libellé, prix], items: [[libellé, montant, 'once'|'year'|'non', pourquoi]], win }
W.bcIceberg = (el, o = {}, solve = () => {}) => {
  const on = new Set(); let done = false; const Y = o.years; const val = i => o.items[i][1] * (o.items[i][2] === 'year' ? Y : 1);
  shell(el, `${esc(o.buy[0])}, ${eur(o.buy[1])} : c'est la partie visible. Coche ce qu'il faut aussi compter sur ${Y} ans, et laisse le reste.`, `<div class="bc-g-ice"><svg viewBox="0 0 420 300" role="img" aria-label="Iceberg des coûts"></svg><div class="ls">${o.items.map(([t, v, f], i) => `<label><input type="checkbox" data-i="${i}"><span>${esc(t)}</span><b>${eur(v)}${f === 'year' ? ' / an' : ''}</b></label>`).join('')}<p class="sum"></p></div></div><div class="bc-g-bar">${go('Vérifier')}</div>`);
  const draw = () => {
    const sub = [...on].reduce((a, i) => a + val(i), 0), all = o.items.reduce((a, x, i) => a + (x[2] === 'non' ? 0 : val(i)), 0); const h = 14 + 186 * Math.min(1, Math.sqrt(sub / all)), w = 70 + 120 * Math.min(1, sub / all);
    el.querySelector('svg').innerHTML = `<rect class="sea" x="0" y="80" width="420" height="220"/><path class="top" d="M150 80 182 34 214 18 246 44 270 80z"/><path class="sub" d="M${210 - w} 80H${210 + w}L${210 + w * .72} ${80 + h * .6} 210 ${80 + h} ${210 - w * .7} ${80 + h * .55}z"/><path class="wl" d="M0 80h420"/><text x="284" y="52">achat : ${eur(o.buy[1])}</text><text x="8" y="292">sous l'eau : ${eur(sub)}</text>`;
    el.querySelector('.sum').innerHTML = `Total sur ${Y} ans : <b>${eur(o.buy[1] + sub)}</b>`;
  };
  el.addEventListener('change', e => { const i = e.target.dataset.i; if (i == null) return; if (done) { e.target.checked = on.has(+i); return; } if (e.target.checked) on.add(+i); else on.delete(+i); draw(); });
  el.addEventListener('click', e => { if (!hit(e, 'v') || done) return; const bad = o.items.findIndex((x, i) => (x[2] !== 'non') !== on.has(i)); if (bad >= 0) { fb(el, false, `« ${esc(o.items[bad][0])} » : ${o.items[bad][3]}`); return; } done = true; fb(el, true, o.win); solve(); });
  draw();
};

// ===================================================================== 4. La balance : les poids font le résultat
// opts.rounds : [{ q, crit: [[nom, note A, note B, poids]], names: [A, B], goal: 0|1, max: nombre de poids modifiables, w }]
W.bcBalance = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const w = r.crit.map(c => c[3]); let ok = false;
  b.innerHTML = `<div class="bc-g bc-g-bal"><p class="q">${r.q}</p><div class="sl">${r.crit.map((c, i) => `<label><span>${esc(c[0])} <small>(${c[1]} contre ${c[2]})</small></span><input type="range" min="0" max="60" step="5" value="${c[3]}" data-i="${i}"><b></b></label>`).join('')}</div><div class="bars" aria-live="polite"></div><p class="mod"></p><div class="bc-g-bar">${go('Valider ce réglage')}</div></div>`;
  const score = k => { const t = w.reduce((a, x) => a + x, 0); return t ? r.crit.reduce((a, c, i) => a + w[i] * c[1 + k], 0) / t : 0; }; const moved = () => w.filter((x, i) => x !== r.crit[i][3]).length;
  const draw = () => { const s = [score(0), score(1)]; b.querySelectorAll('.sl b').forEach((n, i) => { n.textContent = w[i]; }); b.querySelector('.bars').innerHTML = s.map((v, k) => `<div class="${v > s[1 - k] ? 'win' : ''}"><span>${esc(r.names[k])}</span><u><i style="width:${v * 20}%"></i></u><b>${num(v)}</b></div>`).join(''); b.querySelector('.mod').textContent = `Poids modifiés : ${moved()}, pour ${r.max} au plus.`; };
  b.addEventListener('input', e => { if (e.target.dataset.i != null && !ok) { w[+e.target.dataset.i] = +e.target.value; draw(); } });
  b.addEventListener('click', e => { if (!hit(e, 'v') || ok) return; if (score(r.goal) - score(1 - r.goal) < 1e-9) { fb(el, false, `${esc(r.names[r.goal])} ne passe pas encore devant. Cherche le critère où elle est la mieux notée.`); return; } if (moved() > r.max) { fb(el, false, `Tu as changé ${moved()} poids. Remets les autres à leur valeur de départ.`); return; } ok = true; b.querySelectorAll('input, button').forEach(x => { x.disabled = true; }); done(true, r.w); });
  draw();
}, solve, 'Bouge les curseurs. Les notes, elles, ne changent pas.');

// ===================================================================== 5. Le prix du secours : choisir ce qu'on double
// opts.rounds : [{ t, D: X.mini(…), from, to, max: minutes, budget, dev: { clé: [[libellé, res, prix], …] }, w }]
W.bcSecours = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const { D, id } = r.D(), ch = Object.fromEntries(Object.keys(r.dev).map(k => [k, 0])); let down = null, ok = false; const use = { id: 'u', from: id[r.from], to: r.to };
  const cost = () => Object.keys(ch).reduce((a, k) => a + r.dev[k][ch[k]][2], 0); const name = k => S.label(D, id[k]);
  const draw = () => {
    Object.keys(ch).forEach(k => { S.node(D, id[k]).res = r.dev[k][ch[k]][1]; }); const m = down ? S.outage(D, use, [down]) : 0;
    b.innerHTML = `<div class="bc-g bc-g-net"><p>${r.t}</p><div class="cv">${S.svg(D, { pick: true, crop: true, view: 'phy', down: down ? [down] : [], label: 'Schéma à protéger' })}</div><p class="info" aria-live="polite">${down ? `${esc(S.label(D, down))} en panne : <b>${m == null ? 'arrêt jusqu\'à la livraison d\'un appareil neuf' : m === 0 ? 'personne ne s\'en aperçoit' : `${m} minutes d'arrêt`}</b>.` : 'Clique sur un appareil du schéma pour le mettre en panne.'}</p>
      <div class="tg">${Object.keys(ch).map(k => `<div><b>${esc(name(k))}</b><span>${r.dev[k].map(([t, , p], i) => `<button type="button" data-k="${k}" data-j="${i}" aria-pressed="${ch[k] === i}" ${ok ? 'disabled' : ''}>${esc(t)}${p ? `, ${eur(p)}` : ''}</button>`).join('')}</span></div>`).join('')}</div><div class="bud ${cost() > r.budget ? 'ko' : 'ok'}"><span>Dépense : <b>${eur(cost())}</b></span><span>Budget : ${eur(r.budget)}</span></div><div class="bc-g-bar">${ok ? '' : go('Valider')}</div></div>`;
  };
  const cut = x => { const n = S.node(D, x); if (!n || !S.T(n).act) return; down = down === x ? null : x; draw(); const q = b.querySelector(`[data-n="${x}"]`); if (q) q.focus({ preventScroll: true }); };
  b.addEventListener('click', e => {
    const n = hit(e, 'n'); if (n) { cut(n.dataset.n); return; } const j = hit(e, 'j'); if (j && !ok) { ch[j.dataset.k] = +j.dataset.j; draw(); fb(el, true, 'Remets l\'appareil en panne pour voir l\'effet.'); return; } if (!hit(e, 'v') || ok) return;
    if (cost() > r.budget) { fb(el, false, `Tu dépasses de ${eur(cost() - r.budget)}. Qu'as-tu protégé qui ne sert pas à ${r.why} ?`); return; }
    const weak = S.spof(D, [use], r.max).filter(x => S.node(D, x.id)); if (weak.length) { down = weak[0].id; draw(); fb(el, false, `Sa panne arrête encore le service ${weak[0].min == null ? 'pour longtemps' : `${weak[0].min} minutes`} : <b>${esc(weak[0].name)}</b>.`); return; }
    ok = true; down = null; draw(); done(true, r.w);
  });
  b.addEventListener('keydown', e => { const n = hit(e, 'n'); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); cut(n.dataset.n); } });
  draw();
}, solve, 'Mets chaque appareil en panne, puis décide où placer l\'argent.');

// ===================================================================== 6. L'heure de panne : où partent les minutes ?
// opts : { steps: [[nom, minutes]], opts: [[titre, détail, { étape: minutes }, prix]], max, budget, win }
W.bcHeure = (el, o = {}, solve = () => {}) => {
  const on = new Set(); let done = false;
  shell(el, `Voici la dernière panne, minute par minute. Choisis des mesures pour passer sous <b>${o.max} minutes</b>, avec ${eur(o.budget)} au plus.`, `<div class="bc-g-pan"><div class="line"></div><p class="tot" aria-live="polite"></p><div class="opts">${o.opts.map(([t, d, , p], i) => `<label><input type="checkbox" data-i="${i}"><span><b>${esc(t)}</b><small>${esc(d)}</small></span><b>${p ? eur(p) : 'gratuit'}</b></label>`).join('')}</div></div><div class="bc-g-bar">${go('Valider')}</div>`);
  const dur = () => o.steps.map(([, m], k) => Math.min(m, ...[...on].map(i => o.opts[i][2][k]).filter(v => v != null))); const cost = () => [...on].reduce((a, i) => a + o.opts[i][3], 0);
  const draw = () => { const d = dur(), t = d.reduce((a, x) => a + x, 0); el.querySelector('.line').innerHTML = d.map((m, k) => `<i style="flex:${Math.max(m, 4)}" title="${esc(o.steps[k][0])} : ${m} min">${m >= 9 ? m : ''}</i>`).join(''); el.querySelector('.tot').innerHTML = `${o.steps.map(([n], k) => `${esc(n)} : ${d[k]} min`).join(' · ')}<br><b>${t} minutes d'arrêt</b>, ${eur(cost())} dépensés`; };
  el.addEventListener('change', e => { const i = e.target.dataset.i; if (i == null) return; if (done) { e.target.checked = on.has(+i); return; } if (e.target.checked) on.add(+i); else on.delete(+i); draw(); });
  el.addEventListener('click', e => { if (!hit(e, 'v') || done) return; const d = dur(), t = d.reduce((a, x) => a + x, 0); if (t > o.max) { const k = d.indexOf(Math.max(...d)); fb(el, false, `Encore ${t} minutes. Le plus gros morceau : ${esc(o.steps[k][0].toLowerCase())}, ${d[k]} minutes.`); return; } if (cost() > o.budget) { fb(el, false, `Le délai est tenu, mais tu dépenses ${eur(cost())}. Une mesure gratuite ferait-elle le même travail ?`); return; } done = true; fb(el, true, o.win); solve(); });
  draw();
};

// ===================================================================== 7. Trois neuf : du pourcentage aux minutes
// opts.rounds : [{ q, days, hours, pct, w }]   temps prévu = jours × heures ; on règle les minutes d'arrêt permises
W.bcNeuf = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const T = r.days * r.hours * 60, top = Math.max(60, Math.ceil(T * (100 - r.pct) / 100 * 2.4 / 10) * 10); let v = top, ok = false;
  b.innerHTML = `<div class="bc-g bc-g-bal"><p class="q">${r.q}</p><label><span>Minutes d'arrêt en un mois</span><input type="range" min="0" max="${top}" step="1" value="${v}" aria-label="Minutes d'arrêt en un mois"><b></b></label><div class="bars" aria-live="polite"></div><div class="bc-g-bar">${go('Valider')}</div></div>`;
  const p = () => 100 * (T - v) / T; const draw = () => { b.querySelector('label b').textContent = v; b.querySelector('.bars').innerHTML = `<div class="${p() >= r.pct ? 'win' : ''}"><span>Disponibilité</span><u><i style="width:${Math.max(3, 100 * (1 - v / top))}%"></i></u><b>${num(Math.floor(p() * 100) / 100)} %</b></div><p>Temps prévu : ${num(T)} minutes (${r.days} jours × ${r.hours} h × 60).</p>`; };
  b.addEventListener('input', e => { if (e.target.type === 'range' && !ok) { v = +e.target.value; draw(); } });
  b.addEventListener('click', e => { if (!hit(e, 'v') || ok) return; const lim = T * (100 - r.pct) / 100; if (v > lim) { fb(el, false, `Avec ${v} minutes d'arrêt, on passe sous ${num(r.pct)} %. Descends encore.`); return; } if (v < lim * .9 - 1) { fb(el, false, `Avec ${v} minutes, l'engagement est tenu, mais il reste de la marge. Cherche la limite.`); return; } ok = true; b.querySelectorAll('input, button').forEach(x => { x.disabled = true; }); done(true, r.w); });
  draw();
}, solve, 'Cherche le plus grand nombre de minutes qui tient encore l\'engagement.');

// ===================================================================== 8. L'atelier des spécifications : assembler une phrase vérifiable
// opts.rounds : [{ t, g: [{ n, o: [morceaux], a, w: [pourquoi pas, …] }], w }]
W.bcSpec = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const pick = r.g.map(() => null); let ok = false;
  const draw = () => { b.innerHTML = `<div class="bc-g bc-g-spec"><p>${r.t}</p><p class="out" aria-live="polite">${r.g.map((g, i) => pick[i] == null ? '<i>…</i>' : esc(g.o[pick[i]])).join(' ').replace(/ ,/g, ',')}</p>${r.g.map((g, i) => `<div class="grp" role="group" aria-label="${esc(g.n)}"><b>${esc(g.n)}</b>${g.o.map((t, j) => `<button type="button" data-i="${i}" data-j="${j}" aria-pressed="${pick[i] === j}" ${ok ? 'disabled' : ''}>${esc(t.replace(/^, |,$/g, ''))}</button>`).join('')}</div>`).join('')}<div class="bc-g-bar">${ok ? '' : go('Relire la phrase')}</div></div>`; };
  b.addEventListener('click', e => { const p = hit(e, 'j'); if (p && !ok) { const i = +p.dataset.i, j = +p.dataset.j; pick[i] = j; draw(); b.querySelector(`[data-i="${i}"][data-j="${j}"]`).focus({ preventScroll: true }); return; } if (!hit(e, 'v') || ok) return; const m = pick.findIndex(x => x == null); if (m >= 0) { fb(el, false, `Il manque un morceau : ${esc(r.g[m].n.toLowerCase())}.`); return; } const k = r.g.findIndex((g, i) => pick[i] !== g.a); if (k >= 0) { fb(el, false, r.g[k].w[pick[k]]); return; } ok = true; draw(); done(true, r.w); });
  draw();
}, solve, 'Assemble une phrase que deux personnes liront de la même façon.');

// ===================================================================== 9. Entraînement à l'oral : répondre, comparer, s'évaluer (copié de btsprojet)
// opts.qs : [{ q, but: ce que le jury cherche, weak, strong }]
W.bcJury = (el, o = {}, solve = () => {}) => {
  const Q = o.qs, note = []; let k = 0, open = false; const LV = ['Je n\'ai pas su répondre', 'Réponse partielle', 'Bonne réponse', 'Très bonne réponse'];
  const draw = () => { const q = Q[k]; if (!q) { const bad = note.filter(n => n < 2).length; el.innerHTML = `<div class="game bc-g bc-g-jury"><h4>Ton bilan</h4><ul>${Q.map((x, i) => `<li class="n${note[i]}"><span>${esc(x.q)}</span><b>${LV[note[i]]}</b></li>`).join('')}</ul><div class="gfb"></div></div>`; fb(el, true, bad ? `Refais à voix haute ${bad > 1 ? `les ${bad} questions` : 'la question'} où tu as hésité, demain et dans une semaine.` : 'Refais l\'exercice dans une semaine, sans relire les réponses.'); solve(); return; }
    el.innerHTML = `<div class="game bc-g bc-g-jury"><small>Question ${k + 1} sur ${Q.length}</small><blockquote>${esc(q.q)}</blockquote><label>Ta réponse, en deux ou trois phrases (elle reste sur cet écran)<textarea rows="3"></textarea></label>${open ? `<div class="cmp"><p><b>Ce que le jury cherche</b>${esc(q.but)}</p><p class="wk"><b>Réponse faible</b>${esc(q.weak)}</p><p class="st"><b>Réponse solide</b>${esc(q.strong)}</p></div><p>Et la tienne ?</p><div class="bc-g-bar">${LV.map((t, i) => `<button type="button" class="btn sm ghost" data-n="${i}">${t}</button>`).join('')}</div>` : `<div class="bc-g-bar">${go('Comparer ma réponse')}</div>`}<div class="gfb"></div></div>`; };
  el.addEventListener('click', e => { if (hit(e, 'v')) { const txt = el.querySelector('textarea').value; if (txt.trim().length < 15) { fb(el, false, 'Essaie d\'abord, même maladroitement : c\'est en cherchant ses mots qu\'on progresse. Une phrase suffit.'); return; } open = true; draw(); el.querySelector('textarea').value = txt; return; } const n = hit(e, 'n'); if (n) { note.push(+n.dataset.n); k++; open = false; draw(); } }); draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

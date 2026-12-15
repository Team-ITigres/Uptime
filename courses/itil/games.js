/* Uptime · ITIL concret — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .it-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT;
const { fb, shuffle, esc, reduce } = K;
const $ = (r, s) => r.querySelector(s);
const PR = { '1,1': 1, '1,2': 2, '1,3': 3, '2,1': 2, '2,2': 3, '2,3': 4, '3,1': 3, '3,2': 4, '3,3': 5 };
const PRN = { 1: 'P1 Critique', 2: 'P2 Haute', 3: 'P3 Modérée', 4: 'P4 Basse', 5: 'P5 Planif.' };

// ===================================================================== 1. Matrice de priorité
// opts.rounds = [{ who, t, d, i, u, w }]
W.itPriority = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="it-g it-g-card it-g-tk"><small>${esc(r.who || '')}</small><b>${esc(r.t)}</b>${r.d ? `<p>${esc(r.d)}</p>` : ''}</div>
    <div class="it-g it-g-mx" role="grid" aria-label="Impact en lignes, urgence en colonnes"><span></span><span>Urgence 1<br>élevée</span><span>Urgence 2<br>moyenne</span><span>Urgence 3<br>faible</span>
    ${[1, 2, 3].map(i => `<span>Impact ${i}<br>${['élevé', 'moyen', 'faible'][i - 1]}</span>${[1, 2, 3].map(u => `<button type="button" class="p${PR[i + ',' + u]}" data-i="${i}" data-u="${u}">${PRN[PR[i + ',' + u]]}</button>`).join('')}`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const ok = +t.dataset.i === r.i && +t.dataset.u === r.u;
    b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === r.i && +x.dataset.u === r.u) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); });
    done(ok, `${ok ? '' : `Attendu : impact ${r.i}, urgence ${r.u} → ${PRN[PR[r.i + ',' + r.u]]}. `}${r.w || ''}`); });
}, solve, o.intro || 'Pour chaque ticket : quelle case de la matrice impact × urgence ?');

// ===================================================================== 2. Course contre les SLA
// opts.tickets = [{ n, t, p, left (min avant violation de la prise en charge) }], opts.work (min par prise en charge), opts.step (min simulées / seconde)
W.itSlaRace = (el, o = {}, solve = () => {}) => {
  const T0 = (o.tickets || []).map((x, k) => Object.assign({ k }, x)); const WORK = o.work || 10, STEP = o.step || 2;
  let T, now, busy, timer, over, won = false;
  el.innerHTML = `<div class="game it-g"><div class="it-g-head"><span>Horloge : <b class="it-g-clock">08:00</b></span><span>Chaque prise en charge t'occupe <b>${WORK} min</b>. Un seul ticket à la fois.</span><div class="it-g-btns"><button type="button" class="btn sm" data-go>Démarrer</button></div></div><div class="it-g-race"></div><div class="gfb"></div></div>`;
  const hm = m => { const h = 8 + Math.floor(m / 60), mm = m % 60; return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; };
  const reset = () => { T = T0.map(x => Object.assign({}, x, { taken: null })); now = 0; busy = null; over = false; clearInterval(timer); timer = null; draw(); };
  const draw = () => {
    $(el, '.it-g-clock').textContent = hm(now);
    $(el, '.it-g-race').innerHTML = T.map(x => { const rem = x.left - now; const late = x.taken == null && rem < 0; const pct = Math.max(0, Math.min(100, (x.taken != null ? x.taken : now) / x.left * 100));
      return `<div class="it-g-row ${x.taken != null ? 'done' : ''} ${late || (x.taken != null && x.taken > x.left) ? 'late' : ''} ${!late && x.taken == null && pct > 70 ? 'warn' : ''} ${busy && busy.k === x.k ? 'busy' : ''}"><div><b><span class="it-g-pr p${x.p}">P${x.p}</span>${esc(x.t)}</b><small>${esc(x.n)} · ${x.taken != null ? `pris en charge à ${hm(x.taken)}` : late ? 'SLA de prise en charge violé' : `prise en charge avant ${hm(x.left)} (reste ${rem} min)`}</small></div><div class="it-g-sl"><i style="width:${pct}%"></i></div><button type="button" class="btn sm" data-k="${x.k}" ${x.taken != null || busy || !timer ? 'disabled' : ''}>Prendre</button></div>`; }).join('');
  };
  const tick = () => {
    now += STEP; if (busy && now >= busy.until) busy = null;
    const lateN = T.filter(x => x.taken == null && now > x.left).length;
    if (lateN && !over) { over = true; clearInterval(timer); timer = null; draw(); fb(el, false, `<b>Un SLA est tombé.</b> Prendre par priorité seule ne suffit pas : quand tout peut être tenu, regarde aussi <b>l'échéance</b>. Recommence. <button type="button" class="btn sm" data-re>Rejouer</button>`); return; }
    if (T.every(x => x.taken != null) && !busy) { clearInterval(timer); timer = null; draw(); if (!won) { won = true; fb(el, true, '<b>Tous les SLA de prise en charge sont tenus.</b> Le P1 d\'abord, puis l\'échéance la plus proche : le P4 ouvert depuis longtemps passait avant les P3 tout frais.'); solve(); } return; }
    draw();
  };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-go]')) { reset(); timer = setInterval(tick, reduce() ? 700 : 1000); draw(); fb(el, true, 'C\'est parti. Quel ticket prends-tu en premier ?'); return; }
    if (e.target.closest('[data-re]')) { reset(); fb(el, true, 'Clique sur Démarrer.'); return; }
    const b = e.target.closest('[data-k]'); if (!b || !timer || busy) return; const x = T.find(z => z.k === +b.dataset.k); if (x.taken != null) return;
    x.taken = now; busy = { k: x.k, until: now + WORK }; draw();
  });
  reset(); fb(el, true, o.intro || 'Cinq tickets non affectés, cinq chronomètres de prise en charge. Démarre, puis prends-les un par un.');
};

// ===================================================================== 3. Qui tombe ? (analyse d'impact)
const NODES = [
  ['core', 'SW-CORE-01', 10, 40], ['fw1', 'FW-PA-01', 10, 150], ['fw2', 'FW-PA-02', 10, 205], ['entra', 'Entra ID', 10, 275],
  ['hv1', 'HV-01', 165, 10], ['hv2', 'HV-02', 165, 55], ['wlc', 'WLC-01', 165, 105], ['acc', 'Switchs bureaux', 165, 155], ['fwha', 'FW-HA (cluster)', 165, 215, 1],
  ['hvc', 'HV-CLUSTER', 320, 30, 1], ['srv', 'SRV-BILLET01', 470, 30],
  ['s-bil', 'Billetterie', 625, 15, 0, 1], ['s-wifi', 'Wi-Fi Stade', 625, 95, 0, 1], ['s-lan', 'Réseau des bureaux', 625, 160, 0, 1], ['s-vpn', 'Accès distant (VPN)', 625, 220, 0, 1], ['s-mail', 'Messagerie M365', 625, 280, 0, 1],
];
const EDGES = [['hv1', 'core'], ['hv2', 'core'], ['wlc', 'core'], ['acc', 'core'], ['fwha', 'fw1'], ['fwha', 'fw2'], ['hvc', 'hv1'], ['hvc', 'hv2'], ['srv', 'hvc'],
  ['s-bil', 'srv'], ['s-bil', 's-wifi'], ['s-wifi', 'wlc'], ['s-wifi', 'fwha'], ['s-lan', 'acc'], ['s-lan', 'fwha'], ['s-vpn', 'fwha'], ['s-vpn', 'entra'], ['s-mail', 'entra']];
const downOf = (root) => { const D = new Set([root]); let ch = true; while (ch) { ch = false; for (const [id, , , , ha] of NODES) { if (D.has(id)) continue; const deps = EDGES.filter(e => e[0] === id).map(e => e[1]); if (!deps.length) continue; if (ha ? deps.every(d => D.has(d)) : deps.some(d => D.has(d))) { D.add(id); ch = true; } } } return D; };
W.itImpact = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || [{ root: 'core', w: '' }]; let ri = 0, sel = new Set(), shown = false, ok = 0;
  el.innerHTML = `<div class="game it-g"><div class="it-g-head"><span class="rn"></span><div class="it-g-btns"><button type="button" class="btn sm" data-check>Vérifier</button><button type="button" class="btn sm ghost" data-next hidden>Manche suivante</button></div></div><svg class="it-g-map" viewBox="0 0 795 320" role="img" aria-label="Carte des dépendances"></svg><div class="gfb"></div></div>`;
  const pos = {}; NODES.forEach(n => { pos[n[0]] = n; });
  const draw = () => {
    const r = R[ri]; const D = shown ? downOf(r.root) : new Set([r.root]);
    $(el, '.rn').innerHTML = `Manche ${ri + 1} / ${R.length} · <b>${esc(pos[r.root][1])}</b> tombe. Clique les services métier qui tombent avec lui${shown ? '' : ', puis Vérifier'}.`;
    const w = id => pos[id][5] ? 140 : 135;
    const lines = EDGES.map(([a, b]) => { const A = pos[a], B = pos[b]; const cls = shown && D.has(a) && D.has(b) ? 'down' : ''; if (A[2] === B[2]) { const x = A[2] + w(a); return `<path class="${cls}" d="M${x} ${B[3] + 15} C${x + 22} ${B[3] + 15},${x + 22} ${A[3] + 15},${x} ${A[3] + 15}"/>`; } const x1 = B[2] + w(b), y1 = B[3] + 15, x2 = A[2], y2 = A[3] + 15; return `<path class="${cls}" d="M${x1} ${y1} C${x1 + 25} ${y1},${x2 - 25} ${y2},${x2} ${y2}"/>`; }).join('');
    const nodes = NODES.map(([id, t, x, y, ha, svc]) => { const truth = downOf(r.root).has(id); const c = [svc ? 'svc' : '', id === r.root ? 'root' : '', shown && truth && id !== r.root ? 'down' : '', !shown && sel.has(id) ? 'sel' : '', shown && svc && truth && !sel.has(id) ? 'miss' : '', shown && svc && !truth && sel.has(id) ? 'fp' : ''].join(' ');
      return `<g class="n ${c}" ${svc ? `data-s="${id}" role="button" tabindex="0" aria-pressed="${sel.has(id)}"` : ''}><rect x="${x}" y="${y}" width="${w(id)}" height="30" rx="${svc ? 14 : 7}"/><text x="${x + 10}" y="${y + 19}">${esc(t)}${ha ? ' ⇄' : ''}${svc && !shown && sel.has(id) ? '  ✓' : ''}</text></g>`; }).join('');
    $(el, 'svg').innerHTML = lines + nodes;
  };
  const check = () => {
    const r = R[ri]; const D = downOf(r.root); const want = NODES.filter(n => n[5] && D.has(n[0])).map(n => n[0]);
    const good = want.length === sel.size && want.every(x => sel.has(x)); shown = true; draw();
    if (good) { ok++; fb(el, true, `<b>Exact.</b> ${r.w || ''}`); if (ri < R.length - 1) $(el, '[data-next]').hidden = false; else { fb(el, true, `<b>Exact.</b> ${r.w || ''} Tu lis une carte de dépendances comme une CMDB : en suivant « dépend de », et en sachant qu'un cluster ne tombe que si tous ses membres tombent.`); solve(); } }
    else { fb(el, false, `Pas tout à fait : ${want.length ? want.map(x => '<b>' + esc(pos[x][1]) + '</b>').join(', ') : '<b>aucun service</b>'}. Les pointillés montrent ce que tu as raté ou ajouté. ${r.w || ''} <button type="button" class="btn sm" data-retry>Recommencer la manche</button>`); }
    $(el, '[data-check]').hidden = true;
  };
  el.addEventListener('click', e => {
    const s = e.target.closest('[data-s]'); if (s && !shown) { const id = s.dataset.s; sel.has(id) ? sel.delete(id) : sel.add(id); draw(); return; }
    if (e.target.closest('[data-check]')) check();
    if (e.target.closest('[data-retry]')) { sel = new Set(); shown = false; $(el, '[data-check]').hidden = false; draw(); fb(el, true, 'À toi.'); }
    if (e.target.closest('[data-next]')) { ri++; sel = new Set(); shown = false; $(el, '[data-next]').hidden = true; $(el, '[data-check]').hidden = false; draw(); fb(el, true, 'Nouvelle panne.'); }
  });
  el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-s]')) { e.preventDefault(); e.target.closest('[data-s]').dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  draw(); fb(el, true, o.intro || 'Lis la carte de gauche à droite : chaque flèche veut dire « dépend de ». ⇄ = cluster redondant.');
};

// ===================================================================== 4. Le CAB
// opts.rounds = [{ title, f: [[champ, valeur]], a: index du champ bloquant ou -1 (approuvable), w }]
W.itCab = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="it-g it-g-cab"><p class="pickq"><b>${esc(r.title)}</b></p><dl>${r.f.map(([k, v], j) => `<dt>${esc(k)}</dt><dd data-j="${j}"><button type="button" data-j="${j}">${esc(v)}</button></dd>`).join('')}</dl><div class="it-g-btns" style="margin-top:10px"><button type="button" class="btn sm" data-j="-1">Approuver tel quel</button></div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; const ok = j === r.a;
    b.querySelectorAll('dd[data-j]').forEach(x => { if (+x.dataset.j === r.a) x.classList.add('right'); else if (+x.dataset.j === j) x.classList.add('wrong'); }); b.querySelectorAll('button').forEach(x => { x.disabled = true; });
    done(ok, r.w); });
}, solve, o.intro || 'Tu sièges au CAB. Clique sur le champ qui t\'empêche d\'approuver, ou approuve si tout est en ordre.');

// ===================================================================== 5. Les 5 pourquoi
// opts = { start, steps: [{ o: [..], a, w }], root }
W.itWhys = (el, o = {}, solve = () => {}) => {
  const S = o.steps || []; let k = 0; const chain = [o.start];
  el.innerHTML = `<div class="game it-g"><div class="it-g-whys"></div><div class="it-g-opts"></div><div class="gfb"></div></div>`;
  const draw = () => {
    $(el, '.it-g-whys').innerHTML = chain.map((c, n) => `<div class="it-g-why ${n === chain.length - 1 && k >= S.length ? 'root' : ''}"><b>${n === 0 ? 'SYMPTÔME' : 'POURQUOI ' + n}</b><span>${esc(c)}</span></div>`).join('');
    $(el, '.it-g-opts').innerHTML = k < S.length ? shuffle(S[k].o.map((t, j) => [t, j])).map(([t, j]) => `<button type="button" data-j="${j}">Pourquoi ? … ${esc(t)}</button>`).join('') : '';
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-j]'); if (!b || k >= S.length) return; const st = S[k]; const j = +b.dataset.j;
    if (j === st.a) { chain.push(st.o[j]); k++; draw(); if (k >= S.length) { fb(el, true, `<b>Cause racine atteinte.</b> ${esc(o.root || '')}`); solve(); } else fb(el, true, st.w ? `<b>Oui.</b> ${st.w}` : '<b>Oui.</b> Et pourquoi ?'); }
    else { b.classList.add('wrong'); b.disabled = true; fb(el, false, st.no || 'Ça ne découle pas de l\'étape précédente, ou ça n\'explique pas le symptôme.'); } });
  draw(); fb(el, true, o.intro || 'Remonte de cause en cause. Chaque réponse doit expliquer la ligne du dessus.');
};
})(window);

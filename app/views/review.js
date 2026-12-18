/* Uptime — Mémoire : une session quotidienne qui pioche dans les cartes de tous les chapitres terminés.
   Carte recto/verso, auto-évaluation (À revoir / Difficile / Bien / Facile), Leitner 1-2-4-8-16-32 j, statistiques. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
let active = false, sessTok = 0;
U.views.busy = () => active;
const GRADES = [['À revoir', 'again'], ['Difficile', 'hard'], ['Bien', 'good'], ['Facile', 'easy']];
const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const ivl = (b, g) => { const IV = U.store.IV; const d = g === 0 ? 1 : g === 1 ? Math.max(1, IV[b] / 2) : IV[Math.min(6, b + (g === 3 ? 2 : 1))]; return d === 1 ? 'demain' : `${d} j`; };

U.views.review = (main, r) => dash(main, null, r?.cid);

function dash(main, summary, cid) {
  active = false; sessTok++;
  const S = U.store, P = S.P;
  const all = M.unlockedCards(), next = !all.length && M.nextActivity();
  const boxes = [1, 2, 3, 4, 5, 6].map(b => all.filter(k => P.cards[k.id].b === b).length), mxb = Math.max(1, ...boxes);
  const fc = Array.from({ length: 7 }, (_, d) => { const end = new Date(U.dayKey(Date.now() + d * U.DAY)).getTime() + U.DAY; return all.filter(k => { const t = P.cards[k.id].due; return d === 0 ? t < end : t >= end - U.DAY && t < end; }).length; });
  const mxf = Math.max(1, ...fc);
  const g = P.stats.g || [0, 0, 0, 0], gt = g.reduce((a, b) => a + b, 0);
  const ret = gt ? (g[2] + g[3] + g[1] * .5) / gt : 0;
  const byCourse = {}; all.forEach(k => { (byCourse[k.cid] ||= { n: 0, due: 0 }).n++; if (P.cards[k.id].due <= Date.now()) byCourse[k.cid].due++; });

  main.innerHTML = `<div class="u-page u-rev">
    <header class="u-rev-h"><div><h1 class="u-h1">Mémoire</h1><p class="u-lead">Révise les cartes du jour ou entraîne-toi librement sur un cours.</p></div></header>
    ${summary ? `<section class="u-rsum u-card"><div class="u-rsum-ic">${U.icon('check')}</div><div><h2>Session terminée</h2><p class="mut">${U.plural(summary.n, 'carte révisée', 'cartes révisées')} · +${summary.xp} XP${M.nextDue() ? ` · prochaine carte ${relDay(M.nextDue())}` : ''}</p></div><div class="u-rsum-g">${GRADES.map((x, k) => `<span class="${x[1]}"><b class="u-num">${summary.g[k]}</b>${x[0]}</span>`).join('')}</div></section>` : ''}
    <div class="u-rev-grid${all.length ? '' : ' empty'}">
      <section class="u-rev-start u-card">
        ${all.length ? `<div class="u-rev-due" role="status"><span class="u-num"></span><div><b></b><small></small></div></div>
          <div class="u-rev-deck" aria-hidden="true"></div>
          <label class="u-review-scope">Cours<select class="u-theme" data-scope><option value="">Tous les cours</option>${Object.keys(byCourse).map(cid => `<option value="${cid}">${esc(M.course(cid).title)}</option>`).join('')}</select></label>
          <div class="u-rev-btns"><button type="button" class="btn big go" data-start>${U.icon('play')}Commencer la session</button><button type="button" class="btn big ghost" data-free>${U.icon('memory')}Entraînement libre</button></div>
          <p class="mut u-rev-note">L’entraînement libre ne change pas les dates de révision.</p>`
        : `<div class="u-empty"><h3>Tes premières cartes</h3><p>Termine un chapitre pour débloquer ses cartes. La première révision est prévue le lendemain.</p><a class="btn go" href="${next?.href || '#roadmap'}">${U.icon('play')}${next?.action || 'Voir les cours'}</a></div>`}
      </section>
      <section class="u-rev-stats u-card"><div class="u-cardh"><h2>Tes ${U.plural(all.length, 'carte')}</h2><span class="mut">${U.pct(M.mastery())} maîtrisées</span></div>
        <div class="u-boxes">${boxes.map((n, i) => `<div><i style="height:${all.length ? Math.max(4, n / mxb * 100) : 4}%"></i><b class="u-num">${n}</b><small>${[1, 2, 4, 8, 16, 32][i]} j</small></div>`).join('')}</div>
        <div class="u-rev-kpis"><div><b class="u-num">${P.stats.rev}</b><small>révisions au total</small></div><div><b class="u-num">${gt ? U.pct(ret) : '—'}</b><small>taux de rappel</small></div><div><b class="u-num">${all.filter(k => P.cards[k.id].b >= 6).length}</b><small>en boîte 32 j</small></div></div>
        <h3>Les 7 prochains jours</h3><div class="u-fc">${fc.map((n, d) => `<div><i style="height:${n ? Math.max(8, n / mxf * 100) : 3}%"></i><b class="u-num">${n}</b><small>${d === 0 ? 'auj.' : new Date(Date.now() + d * U.DAY).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '')}</small></div>`).join('')}</div>
      </section>
    </div>
    ${Object.keys(byCourse).length ? `<section class="u-sec"><div class="u-sech"><h2>Par cours</h2></div><div class="u-rev-courses">${Object.entries(byCourse).map(([cid, o]) => `<a class="u-h" style="--h:${M.hue(cid)}" href="#c-${cid}"><span class="u-dot"></span><b>${esc(M.course(cid).title)}</b><span class="mut">${U.plural(o.n, 'carte')}</span>${o.due ? `<span class="u-chip sig">${o.due} due${o.due > 1 ? 's' : ''}</span>` : ''}</a>`).join('')}</div></section>` : ''}
  </div>`;
  const scope = U.$('[data-scope]', main);
  if (!scope) return;
  if (byCourse[cid]) scope.value = cid;
  const selected = cards => scope.value ? cards.filter(k => k.cid === scope.value) : cards;
  const start = U.$('[data-start]', main);
  const update = () => {
    const cards = selected(M.dueCards());
    start.hidden = !cards.length;
    U.$('.u-rev-due .u-num', main).textContent = cards.length;
    U.$('.u-rev-due b', main).textContent = cards.length ? (cards.length === 1 ? 'carte à réviser' : 'cartes à réviser') : 'À jour';
    U.$('.u-rev-due small', main).textContent = cards.length ? `Environ ${Math.max(1, Math.round(cards.length * .25))} min` : !scope.value && M.nextDue() ? `Prochaine carte ${relDay(M.nextDue())}` : 'Entraînement libre disponible';
    U.$('.u-rev-deck', main).innerHTML = cards.slice(0, 3).map((k, i) => `<span style="--i:${i}">${esc(k.q)}</span>`).join('') || `<span style="--i:0" class="empty">${U.icon('check')}</span>`;
  };
  update();
  scope.onchange = update;
  start.onclick = () => session(main, shuffle(selected(M.dueCards())), false, scope.value);
  U.$('[data-free]', main).onclick = () => session(main, shuffle(selected(M.unlockedCards())).slice(0, 30), true, scope.value);
}
function relDay(t) { const d = Math.round((new Date(U.dayKey(t)) - new Date(U.dayKey())) / U.DAY); return d <= 0 ? 'aujourd\'hui' : d === 1 ? 'demain' : `dans ${d} jours`; }

function session(main, queue, free, cid) {
  active = true; const tok = ++sessTok;
  const S = U.store, P = S.P; P.stats.g ||= [0, 0, 0, 0];
  let idx = 0, flipped = false; const res = { n: 0, xp: 0, g: [0, 0, 0, 0] }; const again = new Set();
  const total = () => queue.length;
  main.innerHTML = `<div class="u-page u-sess">
    <header class="u-sess-h"><button type="button" class="u-iconbtn" data-quit aria-label="Arrêter la session">${U.icon('close')}</button><div class="u-sess-t"><b>${free ? 'Entraînement libre' : 'Session du jour'}</b><small class="u-sess-c"></small></div><div class="u-sess-bar"><i></i></div></header>
    <div class="u-flipw"><div class="u-flip" tabindex="0" role="button" aria-label="Retourner la carte"><div class="u-flip-in"><div class="u-face u-front"></div><div class="u-face u-back"></div></div></div></div>
    <div class="u-sess-act"><button type="button" class="btn big go u-reveal">Afficher la réponse<kbd>Espace</kbd></button>
      <div class="u-grades" hidden>${GRADES.map((x, k) => `<button type="button" class="u-grade ${x[1]}" data-g="${k}"><b>${x[0]}</b><small></small><kbd>${k + 1}</kbd></button>`).join('')}</div></div>
  </div>`;
  const $ = s => U.$(s, main), flip = $('.u-flip'), reveal = $('.u-reveal'), grades = $('.u-grades');
  const render = () => {
    const k = queue[idx];
    if (!k) return end();
    const m = P.cards[k.id] || { b: 1 }; flipped = false;
    flip.setAttribute('aria-label', k.q + ' · Afficher la réponse');
    flip.classList.remove('on'); flip.classList.add('enter'); setTimeout(() => flip.classList.remove('enter'), 400);
    const d = M.dom(M.course(k.cid).dom);
    const head = `<div class="u-face-h u-h" style="--h:${d.hue}"><span class="u-dot"></span><span>${esc(M.course(k.cid).title)} · ${esc(k.ch.title)}</span><span class="u-face-box" title="Boîte ${m.b} sur 6">${[1, 2, 3, 4, 5, 6].map(b => `<i class="${b <= m.b ? 'y' : ''}"></i>`).join('')}</span></div>`;
    $('.u-front').innerHTML = `${head}<p>${esc(k.q)}</p><small class="mut">Formule ta réponse dans ta tête, puis retourne la carte.</small>`;
    $('.u-back').innerHTML = `${head}<p class="q">${esc(k.q)}</p><p>${esc(k.a)}</p>`;
    U.typo(flip);
    $('.u-sess-c').textContent = `${Math.min(idx + 1, total())} / ${total()}`;
    $('.u-sess-bar i').style.width = (idx / total() * 100) + '%';
    reveal.hidden = false; grades.hidden = true;
    U.$$('.u-grade', grades).forEach((b, g) => { U.$('small', b).textContent = free ? '' : ivl(m.b, g); });
  };
  const doFlip = () => { if (flipped) return; flipped = true; flip.setAttribute('aria-label', queue[idx].a); flip.classList.add('on'); reveal.hidden = true; grades.hidden = false; U.sfx.flip(); setTimeout(() => { const b = U.$('.u-grade.good', grades); b && b.focus({ preventScroll: true }); }, 50); };
  const grade = g => {
    if (!flipped) return; const k = queue[idx];
    S.grade(k.id, g, free); P.stats.g[g]++; res.g[g]++; res.n++;
    const x = 2; res.xp += x; S.addXP(x, U.$(`.u-grade[data-g="${g}"]`, grades));
    if (g === 0 && !again.has(k.id)) { again.add(k.id); queue.push(k); }
    g === 0 ? U.sfx.no() : U.sfx.ok();
    U.emit('cards'); idx++; render();
  };
  function end() { active = false; U.shell.refresh(); if (res.n >= 5) U.confetti(24); U.sfx.win(); dash(main, res, cid); G.scrollTo(0, 0); }
  flip.addEventListener('click', doFlip);
  reveal.addEventListener('click', doFlip);
  grades.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) grade(+b.dataset.g); });
  $('[data-quit]').addEventListener('click', () => { active = false; dash(main, res.n ? res : null, cid); });
  U.listen(document, 'keydown', e => {
    if (tok !== sessTok || !main.querySelector('.u-sess') || e.target.closest('input,textarea') || document.querySelector('.u-modal')) return;
    if ((e.key === ' ' || e.key === 'Enter') && !flipped && !e.target.closest('button')) { e.preventDefault(); doFlip(); }
    else if (U.digit(e) >= 1 && U.digit(e) <= 4 && flipped) { e.preventDefault(); grade(U.digit(e) - 1); }
    else if (e.key === 'Escape') { active = false; dash(main, res.n ? res : null, cid); }
  });
  render();
}
})(window);

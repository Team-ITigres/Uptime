/* Uptime — page d'un cours : héros, tracé des chapitres (carte repensée), détail, missions, objectifs, cartes. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
const sel = {}; // chapitre sélectionné par cours (session)

function fmtMins(m) { const h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? ' ' + String(r).padStart(2, '0') : ''}` : `${r} min`; }

U.views.course = (main, r) => U.ui.withCourse(main, r.cid, reg => render(main, r.cid, reg));

function render(main, cid, reg) {
  const S = U.store, c = M.course(cid), d = M.dom(c.dom), meta = M.meta(cid), CH = reg.chapters;
  const f = M.courseFrac(cid), nd = M.chDoneCount(cid), next = M.nextChapter(cid);
  const curIdx = next ? CH.findIndex(x => x.id === next.id) : CH.length - 1;
  if (!sel[cid] || !CH.find(x => x.id === sel[cid])) sel[cid] = (next || CH[0]).id;
  const nextRec = next && S.chPeek(cid, next.id);
  const ctaLabel = !next ? 'Rejouer le cours' : nextRec && Object.keys(nextRec.done || {}).length ? 'Reprendre' : nd ? 'Continuer' : 'Commencer';
  const ctaTarget = next || CH[0];
  const activity = M.nextActivity();
  const lastLab = activity?.course.id === cid && activity.lab;
  const destination = lastLab ? activity.href : `#p-${cid}-${ctaTarget.id}`;
  const cards = meta.ch.flatMap(ch => ch.cards.map((k, i) => ({ id: `${cid}:${ch.id}:${i}`, q: k[0], ch })));
  const unl = cards.filter(k => S.P.cards[k.id]), due = unl.filter(k => S.P.cards[k.id].due <= Date.now());
  const boxes = [1, 2, 3, 4, 5, 6].map(b => unl.filter(k => S.P.cards[k.id].b === b).length);
  const games = CH.reduce((a, ch) => a + ch.scenes.filter(s => s.k === 'game' || s.k === 'explore').length, 0);

  main.innerHTML = `<div class="u-page u-course u-h" style="--h:${d.hue}">
  <nav class="u-crumb" aria-label="Fil d'Ariane"><a href="#roadmap">Parcours</a>${U.icon('right')}<span>${esc(M.phase(c.phase).name)}</span>${U.icon('right')}<span>${esc(d.short)}</span></nav>
  <header class="u-chero">
    <div class="u-chero-art" aria-hidden="true">${U.art.pattern(c.dom, cid)}</div>
    <div class="u-chero-t"><span class="u-cc-dom">${U.domIcon(c.dom)}<span>${esc(d.name)}</span></span><h1 class="u-h1">${esc(c.title)}</h1><p class="u-lead">${esc(c.sub)}</p>
      <div class="u-chero-meta"><span>${U.icon('layers')}<b>${CH.length}</b> chapitres</span><span>${U.icon('terminal')}<b>${reg.labs.length}</b> missions</span><span>${U.icon('game')}<b>${games}</b> jeux</span><span>${U.icon('clock')}<b>${fmtMins(M.courseMins(cid))}</b></span><span>${U.icon('memory')}<b>${cards.length}</b> cartes</span></div>
      <div class="u-chero-cta"><a class="btn big go" href="${destination}">${U.icon(lastLab ? 'terminal' : 'play')}${lastLab ? 'Reprendre la mission' : ctaLabel}</a>
        <span class="u-course-current">${esc(lastLab ? lastLab.title : ctaTarget.title)}</span></div></div>
    <div class="u-chero-r">${U.ring(f, 148, 9, 'u-chero-ring', `<span><b class="u-num">${Math.round(f * 100)}<small>%</small></b><em>${nd} / ${CH.length} chapitres</em></span>`)}
      ${U.ui.chapterTicks(cid, { h: 22 })}</div>
  </header>

  <nav class="u-jumps" aria-label="Dans ce cours">
    <button data-jump=".u-cmap">${U.icon('list')}Chapitres</button>
    <button data-jump=".u-labs">${U.icon('terminal')}Missions</button>
    <button data-jump=".u-learn.cols">${U.icon('target')}Objectifs</button>
    <button data-jump=".u-ccards">${U.icon('memory')}Cartes${due.length ? ' · ' + due.length + ' à revoir' : ''}</button>
  </nav>
  <div class="u-cmap">
    <section class="u-pathw" aria-label="Chapitres du cours"><div class="u-path" role="list"></div></section>
    <aside class="u-chdet u-card" tabindex="-1" aria-live="polite"></aside>
  </div>

  <section class="u-sec"><div class="u-sech"><h2>Missions</h2><span class="mut">${M.labsDone(cid)} / ${reg.labs.length} réussies</span></div>
    <div class="u-labs">${reg.labs.map(l => { const rec = S.labPeek(cid, l.id) || {}; const got = (rec.got || []).filter(Boolean).length; const st = rec.done ? 'y' : got || (rec.j || []).length || rec.snap ? 'p' : ''; const ch = CH.find(x => x.scenes.some(s => s.k === 'mission' && s.lab === l.id));
      const lk = st !== 'y' && M.labLock(cid, l.id); if (lk) return `<div class="u-lab lock" title="${esc(M.lockText(cid, lk))}"><span class="u-lab-n u-num">${l.n}</span><span class="u-lab-t"><b>${esc(l.title)}</b><small>Après la mission ${lk.lab.n} · ${esc(lk.lab.title)}</small></span><span class="u-lab-s">${U.icon('lock')}Verrouillée</span></div>`;
      return `<a class="u-lab ${st}" href="#m-${cid}-${l.id}"><span class="u-lab-n u-num">${l.n}</span><span class="u-lab-t"><b>${esc(l.title)}</b><small>${esc(l.level)} · ${l.mins} min${ch ? ` · ${esc(ch.name)}` : ''}</small></span><span class="u-lab-s">${st === 'y' ? `${U.icon('check')}Réussie` : st === 'p' ? `${got}/${(l.objectives || []).length}` : 'À faire'}</span></a>`; }).join('')}</div>
  </section>

  <section class="u-sec"><div class="u-sech"><h2>Ce que tu vas apprendre</h2><span class="mut">${CH.filter(ch => S.chDone(cid, ch.id)).reduce((a, ch) => a + (ch.learn || []).length, 0)} / ${CH.reduce((a, ch) => a + (ch.learn || []).length, 0)} acquis</span></div>
      <ul class="u-learn cols">${CH.flatMap(ch => (ch.learn || []).map(l => `<li class="${S.chDone(cid, ch.id) ? 'y' : ''}"><i>${U.icon('check')}</i><span>${esc(l)}</span></li>`)).join('')}</ul></section>
    <section class="u-sec"><div class="u-sech"><h2>Cartes de révision</h2><span class="mut">${unl.length} / ${cards.length} débloquées</span></div>
      <div class="u-card u-ccards"><div class="u-boxes">${boxes.map((n, i) => `<div><i style="height:${unl.length ? Math.max(4, n / Math.max(...boxes, 1) * 100) : 4}%"></i><b class="u-num">${n}</b><small>${[1, 2, 4, 8, 16, 32][i]} j</small></div>`).join('')}</div>
      <p class="mut">${unl.length ? `${due.length ? `${U.plural(due.length, 'carte due', 'cartes dues')} aujourd'hui. ` : 'Rien à réviser aujourd\'hui pour ce cours. '}<a class="lnk" href="#review-${cid}">Réviser ce cours</a>` : 'Termine un chapitre pour débloquer ses cartes : elles reviendront demain, puis à intervalles croissants.'}</p>
      <ul class="u-minicards">${cards.slice(0, 8).map(k => `<li class="${S.P.cards[k.id] ? '' : 'lock'}">${S.P.cards[k.id] ? '' : U.icon('lock')}<span>${esc(k.q)}</span></li>`).join('')}</ul>
      ${cards.length > 8 ? `<a class="lnk" href="#codex">Toutes les notions dans le Codex${U.icon('arrow')}</a>` : ''}</div></section>
  </div>`;

  const path = U.$('.u-path', main), det = U.$('.u-chdet', main);
  const drawPath = (anim) => {
    const W = path.clientWidth || 600, narrow = W < 520, A = narrow ? Math.min(46, W * .14) : Math.min(150, W * .26), STEP = narrow ? 96 : 112, cx = narrow ? 52 + A : W / 2;
    const pts = CH.map((ch, i) => [cx + A * Math.sin(i * 1.15), 52 + i * STEP]);
    const H = pts[pts.length - 1][1] + 70; path.style.height = H + 'px';
    // Catmull-Rom → Bézier
    const seg = (a, b, p0, p3) => { const c1 = [a[0] + (b[0] - p0[0]) / 6, a[1] + (b[1] - p0[1]) / 6], c2 = [b[0] - (p3[0] - a[0]) / 6, b[1] - (p3[1] - a[1]) / 6]; return `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`; };
    const dOf = upto => { let s = `M${pts[0][0].toFixed(1)},${pts[0][1]}`; for (let i = 1; i <= upto; i++) s += seg(pts[i - 1], pts[i], pts[i - 2] || pts[i - 1], pts[i + 1] || pts[i]); return s; };
    const litTo = Math.max(0, curIdx);
    const svg = `<svg class="u-path-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${dOf(CH.length - 1)}" class="u-path-bg"/>${litTo > 0 ? `<path d="${dOf(litTo)}" class="u-path-lit ${anim ? 'draw' : ''}" pathLength="1"/>` : ''}</svg>`;
    const nodes = CH.map((ch, i) => {
      const rec = S.chPeek(cid, ch.id), done = !!(rec && rec.fin), isCur = i === curIdx && !done, fr = M.chFrac(cid, { id: ch.id, ns: ch.scenes.length });
      const lockd = !done && !!M.chLock(cid, ch.id);
      const right = narrow || pts[i][0] <= cx; const nm = ch.scenes.filter(s => s.k === 'mission').length;
      return `<div class="u-pn ${done ? 'done' : ''} ${lockd ? 'lock' : ''} ${isCur ? 'cur' : ''} ${sel[cid] === ch.id ? 'sel' : ''} ${right ? 'r' : 'l'}" style="left:${pts[i][0].toFixed(1)}px;top:${pts[i][1]}px" role="listitem">
        <button type="button" class="u-pn-b" data-ch="${ch.id}" aria-label="${esc(ch.name)} : ${esc(ch.title)}${done ? ', terminé' : isCur ? ', en cours' : lockd ? ', verrouillé' : ''}" aria-pressed="${sel[cid] === ch.id}">${done ? U.icon('check') : lockd ? U.icon('lock') : `<span class="u-num">${i}</span>`}${isCur && fr > 0 ? `<svg class="u-pn-arc" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" pathLength="1" stroke-dasharray="${fr.toFixed(3)} 1"/></svg>` : ''}</button>
        <span class="u-pn-l" data-ch="${ch.id}"><small>${esc(ch.name)}${nm ? ` · ${U.plural(nm, 'mission')}` : ''}</small><b>${esc(ch.title)}</b></span></div>`;
    }).join('');
    path.innerHTML = svg + nodes;
  };
  const detail = () => {
    const ch = CH.find(x => x.id === sel[cid]), i = CH.indexOf(ch), rec = S.chPeek(cid, ch.id) || {}, done = !!rec.fin;
    const nScr = ch.scenes.length, ndone = Object.keys(rec.done || {}).length;
    const kinds = k => ch.scenes.filter(s => s.k === k).length;
    const labs = ch.scenes.filter(s => s.k === 'mission').map(s => reg.labs.find(l => l.id === s.lab)).filter(Boolean);
    const lockC = !done && M.chLock(cid, ch.id); const later = false;
    det.innerHTML = `<div class="u-chdet-h"><small>${esc(ch.name)}</small><h2>${esc(ch.title)}</h2></div><p class="u-chdet-p">${esc(ch.pitch || '')}</p>
      <div class="u-chdet-meta"><span><b class="u-num">${ch.mins || 8}</b>min</span><span><b class="u-num">${nScr}</b>écrans</span><span><b class="u-num">${kinds('game') + kinds('explore')}</b>jeux</span><span><b class="u-num">${kinds('mission')}</b>missions</span></div>
      ${ndone && !done ? `<div class="u-chdet-prog"><div class="u-bar"><i style="width:${ndone / nScr * 100}%"></i></div><small>${ndone} / ${nScr} écrans franchis</small></div>` : ''}
      ${(ch.learn || []).length ? `<h3>Tu vas apprendre</h3><ul class="u-learn sm">${ch.learn.map(l => `<li class="${done ? 'y' : ''}"><i>${U.icon('check')}</i><span>${esc(l)}</span></li>`).join('')}</ul>` : ''}
      ${later ? `<p class="u-note">${U.icon('compass')}<span>Conseillé après « ${esc(CH[curIdx].title)} ». Tu peux y aller, certaines notions n'auront pas encore été vues.</span></p>` : ''}
      ${lockC ? `<p class="u-note">${U.icon('lock')}<span>${esc(M.lockText(cid, lockC))}</span></p><a class="btn big ghost u-chdet-go" href="#p-${cid}-${next.id}">${U.icon('play')}Continuer · ${esc(next.name)}</a>` : `<a class="btn big go u-chdet-go" href="#p-${cid}-${ch.id}">${U.icon(done ? 'reset' : 'play')}${done ? 'Rejouer le chapitre' : ndone ? 'Reprendre' : 'Commencer'}</a>`}
      ${labs.length ? `<div class="u-chdet-labs">${labs.map(l => (!(S.labPeek(cid, l.id) || {}).done && M.labLock(cid, l.id)) ? `<span class="lock">${U.icon('lock')}<span><small>Mission ${l.n} · verrouillée</small>${esc(l.title)}</span></span>` : `<a href="#m-${cid}-${l.id}" class="${(S.labPeek(cid, l.id) || {}).done ? 'y' : ''}">${U.icon((S.labPeek(cid, l.id) || {}).done ? 'check' : 'terminal')}<span><small>Mission ${l.n} · ${esc(l.level)}</small>${esc(l.title)}</span></a>`).join('')}</div>` : ''}`;
  };
  U.listen(main, 'click', e => {
    if (e.target.closest('a[href="#codex"]')) U.codexCourse = cid;
  });
  const goTo = target => {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: U.reduced() ? 'auto' : 'smooth', block: 'start' });
  };
  U.listen(U.$('.u-jumps', main), 'click', e => {
    const b = e.target.closest('[data-jump]');
    if (!b) return;
    const target = U.$(b.dataset.jump, main);
    goTo(target.closest('.u-sec') || target);
  });
  const positionDetail = () => {
    const anchor = innerWidth <= 860 ? U.$('.u-pn.sel', path) : path.parentElement;
    if (det.previousElementSibling !== anchor) anchor.after(det);
  };
  drawPath(!U.reduced()); detail(); positionDetail();
  path.addEventListener('click', e => { const b = e.target.closest('[data-ch]'); if (!b) return; sel[cid] = b.dataset.ch; U.sfx.tap(); U.$$('.u-pn', path).forEach(n => { const on = U.$('[data-ch]', n).dataset.ch === sel[cid]; n.classList.toggle('sel', on); U.$('.u-pn-b', n).setAttribute('aria-pressed', on); }); detail(); positionDetail(); if (innerWidth <= 860) goTo(det); });
  let rw = path.clientWidth; const ro = () => { if (Math.abs(path.clientWidth - rw) > 20) { rw = path.clientWidth; drawPath(false); } positionDetail(); };
  U.listen(G, 'resize', ro);
}
})(window);

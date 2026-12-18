/* Uptime — Parcours : plan de métro des 5 phases (les cours sont des stations colorées par domaine,
   les certifications des gares terminus), état « tu es ici », filtre par domaine, puis le détail par phase.
   Large : ligne en serpentin horizontale (une rangée par phase). Étroit : ligne verticale, qui remplace le détail. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
let seen = false, returnPoint = null;

function nextLink() {
  const next = M.nextActivity();
  if (!next) return '';
  return `<a class="u-pl primary u-h u-road-next" style="--h:${M.hue(next.course.id)}" href="${next.href}">
    <span class="u-pl-ic">${U.icon(next.lab ? 'terminal' : 'play')}</span>
    <span class="u-pl-t"><b>${esc(next.course.title)}</b><small>${esc(next.label)} · ${esc(next.title)}</small></span>
    <span class="u-pl-cta">${next.action}${U.icon('arrow')}</span></a>`;
}

function stopsOf(CAT) {
  // Séquence complète des arrêts : badge de phase, cours, terminus de certification
  const seq = [];
  CAT.phases.forEach((p, k) => {
    seq.push({ t: 'ph', p, k });
    CAT.courses.filter(c => c.phase === p.id).forEach(c => seq.push({ t: 'c', c, k, p }));
    if (p.cert) seq.push({ t: 'cert', p, k });
  });
  return seq;
}
function stState(c) { const f = M.courseFrac(c.id); return c.status !== 'ready' ? 's' : f >= 1 ? 'y' : f > 0 ? 'p' : 'r'; }
function stSub(c, cur) {
  const st = stState(c), f = M.courseFrac(c.id);
  return st === 's' ? 'Bientôt' : st === 'y' ? 'Terminé' : st === 'p' ? `En cours · ${U.pct(f)}` : cur ? 'Prochain cours' : ''; // un cours ouvert et pas commencé n'affiche aucune mention
}

// Un cours visité hors ordre ne valide pas les tronçons qui le précèdent.
// Les stations en préparation n'ont pas encore de condition de validation.
function reached(seq) {
  const next = seq.findIndex(s => s.c?.status === 'ready' && !M.courseDone(s.c.id));
  return next < 0 ? seq.length - 1 : next;
}

// ------------------------------------------------------------ plan horizontal (SVG + étiquettes HTML)
function metroH(W, seq, curIdx, anim) {
  const CAT = U.catalog, rowH = W < 950 ? 246 : 220, r = 76, xa = r + 20, xb = W - xa, top = 126;
  const rows = CAT.phases.map((p, k) => seq.filter(s => s.k === k));
  rows.forEach((row, k) => { const dir = k % 2 ? -1 : 1, n = row.length, sp = (xb - xa) / Math.max(1, n - 1); row.forEach((s, j) => { s.x = dir > 0 ? xa + j * sp : xb - j * sp; s.y = top + k * rowH; s.j = j; s.sp = sp; }); });
  // Tracé : rangées reliées par des demi-cercles alternés
  const pathTo = (endIdx) => {
    const e = seq[endIdx]; let d = `M${f(seq[0].x)},${f(seq[0].y)}`;
    for (let k = 0; k <= e.k; k++) {
      const dir = k % 2 ? -1 : 1, y = top + k * rowH, last = k === e.k;
      const xEnd = last ? e.x : (dir > 0 ? xb : xa);
      d += `H${f(xEnd)}`;
      if (!last) d += `A${r},${rowH / 2} 0 0 ${dir > 0 ? 1 : 0} ${f(xEnd)},${f(y + rowH)}`;
    }
    return d;
  };
  const H = top + (CAT.phases.length - 1) * rowH + 118;
  const full = pathTo(seq.length - 1), lit = pathTo(reached(seq));
  let order = 0;
  const html = seq.map((s, i) => {
    const above = s.j % 2 === 0, lw = Math.min(176, s.sp * 2 - 10), lx = U.clamp(s.x - lw / 2, 4, W - lw - 4);
    const pos = `left:${f(s.x)}px;top:${f(s.y)}px`, lab = `left:${f(lx)}px;top:${f(above ? s.y - 30 : s.y + 28)}px;width:${f(lw)}px`, dl = anim ? `--d:${(.25 + (order++) * .035).toFixed(3)}s` : '';
    if (s.t === 'ph') return `<a class="u-ms-ph" href="#ph-${s.p.id}" data-ph="${s.p.id}" style="${pos};${dl}" aria-label="Phase ${s.p.n} : ${esc(s.p.name)}"><span class="u-num">${s.p.n}</span></a>
      <div class="u-ms-l ph ${above ? 'up' : 'dn'}" style="${lab};${dl}"><b>${esc(s.p.name)}</b><small>${esc(s.p.when)}</small></div>`;
    if (s.t === 'cert') { const fr = M.phaseFrac(s.p.id); return `<span class="u-ms-cert ${fr >= 1 ? 'y' : ''}" style="${pos};${dl}" title="${esc(s.p.cert.full)}">${U.icon('cert')}</span>
      <div class="u-ms-l cert ${above ? 'up' : 'dn'}" style="${lab};${dl}"><b>${esc(s.p.cert.name)}</b><small>Terminus · ${U.pct(fr)}</small></div>`; }
    const c = s.c, st = stState(c), d = M.dom(c.dom), here = i === curIdx, tag = st === 's' ? 'span' : 'a', href = st === 's' ? '' : `href="#c-${c.id}"`;
    return `<${tag} class="u-ms u-h ${st} ${here ? 'here' : ''}" ${href} data-dom="${c.dom}" style="--h:${d.hue};--f:${M.courseFrac(c.id).toFixed(3)};${pos};${dl}" aria-label="${esc(c.title)}${stSub(c, here) ? ' : ' + esc(stSub(c, here)) : ''}">${st === 'y' ? U.icon('check') : ''}</${tag}>
      <${tag} class="u-ms-l c u-h ${st} ${above ? 'up' : 'dn'} ${here ? 'here' : ''}" ${href} data-dom="${c.dom}" style="--h:${d.hue};${lab};${dl}" tabindex="-1" aria-hidden="true">${here ? '<em>Tu es ici</em>' : ''}<b>${esc(c.title)}</b>${st !== 'r' ? `<small>${esc(stSub(c, here))}</small>` : ''}</${tag}>`;
  }).join('');
  return `<div class="u-metro-h ${anim ? 'anim' : ''}" style="height:${H}px"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${full}" class="u-mt-track"/>${lit ? `<path d="${lit}" class="u-mt-lit" pathLength="1"/>` : ''}</svg>
    ${lit && !U.reduced() ? `<i class="u-mt-pulse" style="offset-path:path('${lit}')"></i>` : ''}${html}</div>`;
}
const f = v => (+v).toFixed(1);

// ------------------------------------------------------------ plan vertical (liste)
function metroV(seq, curIdx, filtered) {
  const end = filtered ? -1 : reached(seq);
  return `<ol class="u-metro-v">${seq.map((s, i) => {
    const lit = i < end ? 'lit' : i === end ? 'arrival' : '';
    if (s.t === 'ph') {
      const cs = seq.filter(x => x.c && x.p === s.p);
      const info = filtered ? cs.length + ' cours' : s.p.when + ' · ' + U.pct(M.phaseFrac(s.p.id));
      return `<li class="u-mv-ph ${lit}" id="mv-${s.p.id}"><span class="u-ms-ph u-num">${s.p.n}</span>
        <button type="button" class="u-line-toggle" aria-expanded="true"><span><b>${esc(s.p.name)}</b><small>${esc(info)}</small></span>${U.icon('right')}</button></li>`;
    }
    if (s.t === 'cert') { const fr = M.phaseFrac(s.p.id); return `<li class="u-mv-cert ${lit}"><span class="u-ms-cert ${fr >= 1 ? 'y' : ''}">${U.icon('cert')}</span><div><small>Terminus de la phase ${s.p.n}</small><b>${esc(s.p.cert.name)}</b><span>${esc(s.p.cert.full)} · ${U.pct(fr)}</span></div></li>`; }
    const c = s.c, st = stState(c), d = M.dom(c.dom), here = i === curIdx, tag = st === 's' ? 'div' : 'a';
    return `<li class="u-mv-st ${lit}" data-dom="${c.dom}"><${tag} class="u-mv-a u-h ${st} ${here ? 'here' : ''}" ${st === 's' ? '' : `href="#c-${c.id}"`} style="--h:${d.hue};--f:${M.courseFrac(c.id).toFixed(3)}"><span class="u-ms u-h ${st} ${here ? 'here' : ''}" style="--h:${d.hue}">${st === 'y' ? U.icon('check') : ''}</span>
      <span class="u-mv-t">${here ? '<em>Tu es ici</em>' : ''}<b>${esc(c.title)}</b><small>${esc(c.sub)}</small></span><span class="u-mv-s"><i class="u-dot"></i>${esc(d.short)}${stSub(c, here) ? ' · ' + esc(stSub(c, here)) : ''}</span></${tag}></li>`;
  }).join('')}</ol>`;
}

U.views.roadmap = main => {
  const CAT = U.catalog, ui = U.ui;
  const previous = U.roadmapFilter ? null : returnPoint;
  returnPoint = null;
  let filter = U.roadmapFilter || previous?.filter || 'all';
  U.roadmapFilter = null;
  const gf = M.globalFrac(), anim = !seen && !U.reduced(); seen = true;
  const phaseF = CAT.phases.map(p => M.phaseFrac(p.id));
  const seq = stopsOf(CAT), cur = M.currentCourse(), curIdx = Math.max(0, seq.findIndex(s => s.t === 'c' && s.c.id === cur));
  const certCard = p => p.cert ? `<div class="u-milestone ${phaseF[CAT.phases.indexOf(p)] >= 1 ? 'y' : ''}"><span class="u-ms-ic">${U.icon('cert')}</span><div><small>Jalon de fin de phase</small><b>${esc(p.cert.name)}</b><span>${esc(p.cert.full)}</span></div>${U.ring(phaseF[CAT.phases.indexOf(p)], 40, 4)}</div>` : '';

  main.innerHTML = `<div class="u-page u-road">
    <header class="u-road-h"><div><h1 class="u-h1">Le parcours</h1><p class="u-lead">${CAT.phases.length} phases · ${CAT.courses.length} cours · ${CAT.phases.filter(p => p.cert).length} certifications visées</p></div>
      <div class="u-road-tot">${U.ring(gf, 64, 5, '', `<b class="u-num">${U.pct(gf, gf > 0 && gf < .1 ? 1 : 0)}</b>`)}<span>${M.coursesDone()} / ${CAT.courses.length} cours<br>terminés</span></div></header>

    ${nextLink()}
    <div class="u-road-tools">
      <label class="u-road-search">${U.icon('search')}<input type="search" name="cours" autocomplete="off" aria-label="Rechercher un cours" placeholder="Rechercher un cours…" value="${esc(previous?.q || '')}"></label>
      <select aria-label="Aller à une phase"><option value="">Aller à une phase</option>${CAT.phases.map(p => `<option value="${p.id}">${p.n} · ${esc(p.name)}</option>`).join('')}</select>
      <select class="u-road-domain" aria-label="Filtrer par domaine"><option value="all">Tous les domaines</option>${CAT.domains.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select>
      <div class="u-road-mode" role="group" aria-label="Affichage du parcours">
        <button type="button" data-layout="h">${U.icon('route')}Circuit</button>
        <button type="button" data-layout="v">${U.icon('list')}Liste</button>
      </div>
    </div>
    <div class="u-filters" role="group" aria-label="Filtrer par domaine"><button type="button" data-f="all" aria-pressed="${filter === 'all'}">Tous<span>${CAT.courses.length}</span></button>${CAT.domains.map(d => `<button type="button" data-f="${d.id}" class="u-h" style="--h:${d.hue}" aria-pressed="${filter === d.id}"><i class="u-dot"></i>${esc(d.short)}<span>${CAT.courses.filter(c => c.dom === d.id).length}</span></button>`).join('')}</div>

    <div class="u-road-results" hidden><span role="status"></span> <button class="lnk" type="button">Effacer les filtres</button></div>
    <nav class="u-metro" aria-label="Plan du parcours"></nav>

    ${CAT.phases.map((p, i) => { const cs = CAT.courses.filter(c => c.phase === p.id); return `<section class="u-phase" id="ph-${p.id}" aria-labelledby="ph-${p.id}-h">
      <div class="u-ph-side"><span class="u-ph-n u-num">${p.n}</span><h2 id="ph-${p.id}-h">${esc(p.name)}</h2><span class="u-chip">${U.icon('calendar')}${esc(p.when)}</span><p>${esc(p.goal)}</p>
        <div class="u-ph-prog"><div class="u-bar"><i style="width:${(phaseF[i] * 100).toFixed(1)}%"></i></div><small>${U.pct(phaseF[i])} · ${cs.filter(c => c.status === 'ready').length} cours jouable${cs.filter(c => c.status === 'ready').length > 1 ? 's' : ''} sur ${cs.length}</small></div></div>
      <div class="u-ph-main"><div class="u-ccgrid">${cs.map(c => ui.courseCard(c)).join('')}</div><p class="u-ph-none mut" hidden>Aucun cours de ce domaine dans cette phase.</p>${certCard(p)}</div>
    </section>`; }).join('')}
  </div>`;

  const road = U.$('.u-road', main), box = U.$('.u-metro', main);
  const input = U.$('input[type=search]', road), phase = U.$('select', road);
  const results = U.$('.u-road-results', road), domain = U.$('.u-road-domain', road);
  let layout = previous?.layout || 'h';
  const folded = new Set(previous?.folded);
  function expand(button, open) {
    button.setAttribute('aria-expanded', String(open));
    let item = button.parentElement.nextElementSibling;
    while (item && !item.classList.contains('u-mv-ph')) {
      item.hidden = !open;
      item = item.nextElementSibling;
    }
  }
  let mode = '', bw = 0, first = anim;
  const draw = (force = false) => {
    const words = U.norm(input.value).trim().split(/\s+/).filter(Boolean);
    const filtered = filter !== 'all' || words.length > 0;
    const W = box.clientWidth || road.querySelector('.u-road-tools').clientWidth;
    const wide = !filtered && W >= 840;
    U.$('.u-road-mode', road).hidden = !wide;
    const m = wide ? layout : 'v';
    if (!force && m === mode && (m === 'v' || Math.abs(W - bw) < 16)) return;
    mode = m; bw = W;
    const courses = CAT.courses.filter(c => {
      const text = U.norm([c.title, c.id, c.sub, M.dom(c.dom).name].join(' '));
      return (filter === 'all' || c.dom === filter) && words.every(w => text.includes(w));
    });
    const stops = filtered ? stopsOf({ courses, phases: CAT.phases.filter(p => courses.some(c => c.phase === p.id)) })
      .filter(s => s.t !== 'cert') : seq;
    road.classList.toggle('metro-v', m === 'v');
    box.hidden = !courses.length;
    box.innerHTML = m === 'h' ? metroH(W, seq, curIdx, first) : metroV(stops, stops.findIndex(s => s.c?.id === cur), filtered);
    U.$$('[data-layout]', road).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layout === layout)));
    if (!filtered) U.$$('.u-line-toggle', box).forEach(b => expand(b, !folded.has(b.parentElement.id)));
    first = false;
    results.hidden = !filtered;
    U.$('span', results).textContent = courses.length ? courses.length + ' cours' : 'Aucun cours trouvé.';
    domain.value = filter;
    U.$$('.u-filters button', road).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === filter)));
  };
  const reset = () => { input.value = ''; filter = 'all'; draw(true); };
  function jump(id) {
    const target = U.$((mode === 'h' ? '#ph-' : '#mv-') + id, road);
    if (!target) return;
    if (mode === 'v') {
      folded.delete(target.id);
      expand(U.$('.u-line-toggle', target), true);
    }
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: U.reduced() ? 'auto' : 'smooth', block: 'start' });
  }
  U.listen(box, 'keydown', e => {
    if (mode !== 'h' || !['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const from = e.target.closest('a.u-ms, a.u-ms-ph');
    if (!from) return;
    const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
    const direction = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1;
    const candidates = U.$$('a.u-ms, a.u-ms-ph', box).filter(a => vertical
      ? (a.offsetTop - from.offsetTop) * direction > 0
      : a.offsetTop === from.offsetTop && (a.offsetLeft - from.offsetLeft) * direction > 0);
    const distance = a => Math.hypot(a.offsetTop - from.offsetTop, a.offsetLeft - from.offsetLeft);
    e.preventDefault();
    candidates.sort((a, b) => distance(a) - distance(b))[0]?.focus();
  });
  U.listen(input, 'input', () => draw(true));
  U.listen(domain, 'change', () => { filter = domain.value; draw(true); });
  U.listen(phase, 'change', () => { if (phase.value) { reset(); jump(phase.value); phase.value = ''; } });
  U.listen(U.$('button', results), 'click', () => { reset(); input.focus(); });
  U.listen(main, 'click', e => {
    const toggle = e.target.closest('.u-line-toggle');
    if (toggle) {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      expand(toggle, open);
      if (results.hidden) {
        if (open) folded.delete(toggle.parentElement.id); else folded.add(toggle.parentElement.id);
      }
      return;
    }
    const view = e.target.closest('[data-layout]');
    if (view) { layout = view.dataset.layout; draw(true); return; }
    const b = e.target.closest('[data-f]');
    if (b) { filter = b.dataset.f; U.sfx.tap(); draw(true); return; }
    const a = e.target.closest('[data-ph]');
    if (a) { e.preventDefault(); jump(a.dataset.ph); return; }
    const link = e.target.closest('.u-road a[href]');
    if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      returnPoint = { layout, folded, filter, q: input.value, href: link.hash, y: G.scrollY, card: link.classList.contains('u-cc') };
    }
  });
  draw();
  if (previous) requestAnimationFrame(() => {
    if (!road.isConnected) return;
    const links = U.$$('a[href]', road).filter(a => a.hash === previous.href && a.offsetWidth && a.tabIndex >= 0);
    const link = links.find(a => a.classList.contains('u-cc') === previous.card) || links[0];
    G.scrollTo(0, previous.y);
    if (link) {
      link.focus({ preventScroll: true });
      link.scrollIntoView({ block: 'nearest' });
    }
  });
  U.listen(G, 'resize', () => draw());
};
})(window);

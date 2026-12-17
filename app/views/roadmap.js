/* Uptime — Parcours : plan de métro des 5 phases (les cours sont des stations colorées par domaine,
   les certifications des gares terminus), état « tu es ici », filtre par domaine, puis le détail par phase.
   Large : ligne en serpentin horizontale (une rangée par phase). Étroit : ligne verticale, qui remplace le détail. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
let seen = false;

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

// ------------------------------------------------------------ plan horizontal (SVG + étiquettes HTML)
function metroH(W, seq, curIdx, litIdx, anim) {
  const CAT = U.catalog, rowH = 184, r = rowH / 2, xa = r + 18, xb = W - r - 18, top = 96;
  const rows = CAT.phases.map((p, k) => seq.filter(s => s.k === k));
  rows.forEach((row, k) => { const dir = k % 2 ? -1 : 1, n = row.length, sp = (xb - xa) / Math.max(1, n - 1); row.forEach((s, j) => { s.x = dir > 0 ? xa + j * sp : xb - j * sp; s.y = top + k * rowH; s.j = j; s.sp = sp; }); });
  // Tracé : rangées reliées par des demi-cercles alternés
  const pathTo = (endIdx) => {
    const e = seq[endIdx]; let d = `M${f(seq[0].x)},${f(seq[0].y)}`;
    for (let k = 0; k <= e.k; k++) {
      const dir = k % 2 ? -1 : 1, y = top + k * rowH, last = k === e.k;
      const xEnd = last ? e.x : (dir > 0 ? xb : xa);
      d += `H${f(xEnd)}`;
      if (!last) d += `A${r},${r} 0 0 ${dir > 0 ? 1 : 0} ${f(xEnd)},${f(y + rowH)}`;
    }
    return d;
  };
  const H = top + (CAT.phases.length - 1) * rowH + 96;
  const full = pathTo(seq.length - 1), lit = litIdx > 0 ? pathTo(litIdx) : '';
  let order = 0;
  const html = seq.map((s, i) => {
    const above = s.j % 2 === 0, lw = Math.min(176, Math.max(96, s.sp * 2 - 14)), lx = U.clamp(s.x - lw / 2, 4, W - lw - 4);
    const pos = `left:${f(s.x)}px;top:${f(s.y)}px`, lab = `left:${f(lx)}px;top:${f(above ? s.y - 30 : s.y + 28)}px;width:${f(lw)}px`, dl = anim ? `--d:${(.25 + (order++) * .035).toFixed(3)}s` : '';
    if (s.t === 'ph') return `<a class="u-ms-ph" href="#ph-${s.p.id}" data-ph="${s.p.id}" style="${pos};${dl}" aria-label="Phase ${s.p.n} : ${esc(s.p.name)}"><span class="u-num">${s.p.n}</span></a>
      <div class="u-ms-l ph ${above ? 'up' : 'dn'}" style="${lab};${dl}"><b>${esc(s.p.name)}</b><small>${esc(s.p.when)}</small></div>`;
    if (s.t === 'cert') { const fr = M.phaseFrac(s.p.id); return `<span class="u-ms-cert ${fr >= 1 ? 'y' : ''}" style="${pos};${dl}" title="${esc(s.p.cert.full)}">${U.icon('cert')}</span>
      <div class="u-ms-l cert ${above ? 'up' : 'dn'}" style="${lab};${dl}"><b>${esc(s.p.cert.name)}</b><small>Terminus · ${U.pct(fr)}</small></div>`; }
    const c = s.c, st = stState(c), d = M.dom(c.dom), here = i === curIdx, tag = st === 's' ? 'span' : 'a', href = st === 's' ? '' : `href="#c-${c.id}"`;
    return `<${tag} class="u-ms u-h ${st} ${here ? 'here' : ''}" ${href} data-dom="${c.dom}" style="--h:${d.hue};--f:${M.courseFrac(c.id).toFixed(3)};${pos};${dl}" aria-label="${esc(c.title)}${stSub(c, here) ? ' : ' + esc(stSub(c, here)) : ''}">${st === 'y' ? U.icon('check') : ''}</${tag}>
      <${tag} class="u-ms-l c u-h ${st} ${above ? 'up' : 'dn'} ${here ? 'here' : ''}" ${href} data-dom="${c.dom}" style="--h:${d.hue};${lab};${dl}" tabindex="-1" aria-hidden="true">${here ? '<em>Tu es ici</em>' : ''}<b>${esc(c.title)}</b>${st !== 's' && stSub(c, here) ? `<small><i class="u-dot"></i>${esc(stSub(c, here))}</small>` : ''}</${tag}>`;
  }).join('');
  return `<div class="u-metro-h ${anim ? 'anim' : ''}" style="height:${H}px"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${full}" class="u-mt-track"/>${lit ? `<path d="${lit}" class="u-mt-lit" pathLength="1"/>` : ''}</svg>
    ${lit && !U.reduced() ? `<i class="u-mt-pulse" style="offset-path:path('${lit}')"></i>` : ''}${html}</div>`;
}
const f = v => (+v).toFixed(1);

// ------------------------------------------------------------ plan vertical (liste)
function metroV(seq, curIdx, litIdx) {
  return `<ol class="u-metro-v">${seq.map((s, i) => {
    const lit = i < litIdx ? 'lit' : '';
    if (s.t === 'ph') { const fr = M.phaseFrac(s.p.id), cs = U.catalog.courses.filter(c => c.phase === s.p.id); return `<li class="u-mv-ph ${lit}" id="mv-${s.p.id}"><span class="u-ms-ph"><span class="u-num">${s.p.n}</span></span><div><b>${esc(s.p.name)}</b><small>${esc(s.p.when)} · ${cs.filter(c => c.status === 'ready').length}/${cs.length} jouable${cs.filter(c => c.status === 'ready').length > 1 ? 's' : ''} · ${U.pct(fr)}</small><p>${esc(s.p.goal)}</p></div></li>`; }
    if (s.t === 'cert') { const fr = M.phaseFrac(s.p.id); return `<li class="u-mv-cert ${lit}"><span class="u-ms-cert ${fr >= 1 ? 'y' : ''}">${U.icon('cert')}</span><div><small>Terminus de la phase ${s.p.n}</small><b>${esc(s.p.cert.name)}</b><span>${esc(s.p.cert.full)} · ${U.pct(fr)}</span></div></li>`; }
    const c = s.c, st = stState(c), d = M.dom(c.dom), here = i === curIdx, tag = st === 's' ? 'div' : 'a';
    return `<li class="u-mv-st ${lit}" data-dom="${c.dom}"><${tag} class="u-mv-a u-h ${st} ${here ? 'here' : ''}" ${st === 's' ? '' : `href="#c-${c.id}"`} style="--h:${d.hue};--f:${M.courseFrac(c.id).toFixed(3)}"><span class="u-ms u-h ${st} ${here ? 'here' : ''}" style="--h:${d.hue}">${st === 'y' ? U.icon('check') : ''}</span>
      <span class="u-mv-t">${here ? '<em>Tu es ici</em>' : ''}<b>${esc(c.title)}</b><small>${esc(c.sub)}</small></span><span class="u-mv-s"><i class="u-dot"></i>${esc(d.short)}${stSub(c, here) ? ' · ' + esc(stSub(c, here)) : ''}</span></${tag}></li>`;
  }).join('')}</ol>`;
}

U.views.roadmap = main => {
  const CAT = U.catalog, ui = U.ui;
  let filter = U.roadmapFilter || 'all'; U.roadmapFilter = null;
  const gf = M.globalFrac(), anim = !seen && !U.reduced(); seen = true;
  const phaseF = CAT.phases.map(p => M.phaseFrac(p.id));
  const seq = stopsOf(CAT), cur = M.currentCourse(), curIdx = Math.max(0, seq.findIndex(s => s.t === 'c' && s.c.id === cur));
  // La ligne verte n'avance d'une station à la suivante que lorsque le cours est terminé à 100 % :
  // elle s'arrête au premier cours jouable non terminé (les cours « bientôt » ne la bloquent pas).
  const firstOpen = seq.findIndex(s => s.t === 'c' && s.c.status === 'ready' && !M.courseDone(s.c.id));
  const litIdx = firstOpen < 0 ? seq.length - 1 : firstOpen;
  const certCard = p => p.cert ? `<div class="u-milestone ${phaseF[CAT.phases.indexOf(p)] >= 1 ? 'y' : ''}"><span class="u-ms-ic">${U.icon('cert')}</span><div><small>Jalon de fin de phase</small><b>${esc(p.cert.name)}</b><span>${esc(p.cert.full)}</span></div>${U.ring(phaseF[CAT.phases.indexOf(p)], 40, 4)}</div>` : '';

  main.innerHTML = `<div class="u-page u-road">
    <header class="u-road-h"><div><h1 class="u-h1">Le parcours</h1><p class="u-lead">${CAT.phases.length} lignes, ${CAT.courses.length} stations, ${CAT.phases.filter(p => p.cert).length} terminus de certification : du socle réseau au rôle de responsable d'infra. L'ordre est conseillé, du plus simple au plus avancé : chaque cours peut être commencé librement.</p></div>
      <div class="u-road-tot">${U.ring(gf, 64, 5, '', `<b class="u-num">${Math.round(gf * 100)}%</b>`)}<span>du parcours<br>parcouru</span></div></header>

    <div class="u-filters" role="group" aria-label="Filtrer par domaine"><button type="button" data-f="all" aria-pressed="${filter === 'all'}">Tous<span>${CAT.courses.length}</span></button>${CAT.domains.map(d => `<button type="button" data-f="${d.id}" class="u-h" style="--h:${d.hue}" aria-pressed="${filter === d.id}"><i class="u-dot"></i>${esc(d.short)}<span>${CAT.courses.filter(c => c.dom === d.id).length}</span></button>`).join('')}</div>

    <nav class="u-metro" aria-label="Plan du parcours"></nav>

    ${CAT.phases.map((p, i) => { const cs = CAT.courses.filter(c => c.phase === p.id); return `<section class="u-phase" id="ph-${p.id}" aria-labelledby="ph-${p.id}-h">
      <div class="u-ph-side"><span class="u-ph-n u-num">${p.n}</span><h2 id="ph-${p.id}-h">${esc(p.name)}</h2><span class="u-chip">${U.icon('calendar')}${esc(p.when)}</span><p>${esc(p.goal)}</p>
        <div class="u-ph-prog"><div class="u-bar"><i style="width:${(phaseF[i] * 100).toFixed(1)}%"></i></div><small>${U.pct(phaseF[i])} · ${cs.filter(c => c.status === 'ready').length} cours jouable${cs.filter(c => c.status === 'ready').length > 1 ? 's' : ''} sur ${cs.length}</small></div></div>
      <div class="u-ph-main"><div class="u-ccgrid">${cs.map(c => ui.courseCard(c)).join('')}</div><p class="u-ph-none mut" hidden>Aucun cours de ce domaine dans cette phase.</p>${certCard(p)}</div>
    </section>`; }).join('')}
  </div>`;

  const road = U.$('.u-road', main), box = U.$('.u-metro', main);
  let mode = '', bw = 0, first = anim;
  const draw = () => {
    const W = box.clientWidth; const m = W >= 800 ? 'h' : 'v';
    if (m === mode && (m === 'v' || Math.abs(W - bw) < 16)) return;
    mode = m; bw = W; road.classList.toggle('metro-v', m === 'v');
    box.innerHTML = m === 'h' ? metroH(W, seq, curIdx, litIdx, first) : metroV(seq, curIdx, litIdx);
    first = false; apply();
  };
  const apply = () => {
    U.$$('.u-filters button', main).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === filter)));
    U.$$('.u-cc', main).forEach(c => { c.hidden = filter !== 'all' && c.dataset.dom !== filter; });
    U.$$('.u-metro [data-dom]', main).forEach(c => c.classList.toggle('off', filter !== 'all' && c.dataset.dom !== filter));
    U.$$('.u-phase', main).forEach(s => { const any = U.$$('.u-cc', s).some(c => !c.hidden); U.$('.u-ph-none', s).hidden = any; });
  };
  U.listen(main, 'click', e => {
    const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; U.sfx.tap(); apply(); return; }
    const a = e.target.closest('[data-ph]'); if (a) { e.preventDefault(); const s = U.$('#ph-' + a.dataset.ph); if (s) s.scrollIntoView({ behavior: U.reduced() ? 'auto' : 'smooth', block: 'start' }); }
  });
  draw();
  U.listen(G, 'resize', draw);
};
})(window);

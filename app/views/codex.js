/* Uptime — Codex : toutes les notions (cartes) des cours commencés, cherchables, avec leur niveau de mémoire. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;

U.views.codex = main => {
  const S = U.store, P = S.P, CAT = U.catalog;
  const started = CAT.courses.filter(c => c.status === 'ready' && M.meta(c.id) && (c.id === U.codexCourse || M.courseStarted(c.id) || Object.keys(P.cards).some(k => k.startsWith(c.id + ':'))));
  let q = U.codexQuery || '', only = U.codexCourse || 'all'; U.codexQuery = null; U.codexCourse = null;
  const total = started.reduce((a, c) => a + M.courseCards(c.id), 0);
  const seen = started.reduce((a, c) => a + M.meta(c.id).ch.filter(ch => S.chDone(c.id, ch.id)).reduce((x, ch) => x + ch.cards.length, 0), 0);

  main.innerHTML = `<div class="u-page u-codex">
    <header><h1 class="u-h1">Codex</h1><p class="u-lead">Retrouve une notion ou révèle la réponse d’un chapitre en cours.</p></header>
    ${started.length ? `<div class="u-cdx-bar"><label class="u-cdx-search">${U.icon('search')}<input type="search" name="notion" autocomplete="off" placeholder="Chercher une notion…" value="${esc(q)}" aria-label="Chercher dans le Codex"></label>
      <div class="u-filters sm" role="group" aria-label="Filtrer par cours"><button type="button" data-c="all" aria-pressed="${only === 'all'}">Tous<span>${total}</span></button>${started.map(c => `<button type="button" data-c="${c.id}" class="u-h" style="--h:${M.hue(c.id)}" aria-pressed="${only === c.id}"><i class="u-dot"></i>${esc(c.title)}<span>${M.courseCards(c.id)}</span></button>`).join('')}</div>
      <p class="u-cdx-count mut" role="status"><b class="u-num">${seen}</b> notions acquises sur ${total}</p></div>
      <div class="u-cdx-list"></div>`
    : `<div class="u-empty"><h3>Ton Codex se remplit en jouant.</h3><p>Commence un cours : ses notions apparaîtront ici, prêtes à être retrouvées.</p><a class="btn go" href="#roadmap">${U.icon('route')}Choisir un cours</a></div>`}
  </div>`;
  if (!started.length) return;
  const list = U.$('.u-cdx-list', main), inp = U.$('input', main);
  const revealed = new Set();
  const draw = () => {
    const toks = U.norm(q).split(/\s+/).filter(Boolean);
    let n = 0;
    const html = started.filter(c => only === 'all' || c.id === only).map(c => {
      const chs = M.meta(c.id).ch.map(ch => {
        const items = ch.cards.map((k, i) => ({ id: `${c.id}:${ch.id}:${i}`, q: k[0], a: k[1] })).filter(k => !toks.length || toks.every(t => U.norm(k.q + ' ' + k.a + ' ' + ch.title).includes(t)));
        if (!items.length) return '';
        const done = S.chDone(c.id, ch.id); n += items.length;
        return `<section class="u-cdx-ch"><h3><span>${esc(ch.name)}</span>${esc(ch.title)}${done ? '' : `<small>${U.icon('lock')}pas encore terminé</small>`}</h3><dl>${items.map(k => { const m = P.cards[k.id]; const show = done || revealed.has(k.id) || toks.length;
          return `<div class="u-note-c ${show ? '' : 'hid'}" data-id="${k.id}"><dt>${hl(k.q, toks)}</dt><dd>${show ? hl(k.a, toks) : `<button type="button" class="lnk" data-rev="${k.id}">${U.icon('eye')}Révéler la réponse</button>`}</dd>${m ? `<span class="u-note-box" title="Boîte ${m.b} sur 6">${[1, 2, 3, 4, 5, 6].map(b => `<i class="${b <= m.b ? 'y' : ''}"></i>`).join('')}</span>` : ''}</div>`; }).join('')}</dl></section>`;
      }).join('');
      return chs ? `<div class="u-cdx-course u-h" style="--h:${M.hue(c.id)}"><h2><span class="u-dot"></span>${esc(c.title)}</h2>${chs}</div>` : '';
    }).join('');
    list.innerHTML = html || `<div class="u-empty"><h3>Aucune notion ne correspond à « ${esc(q)} ».</h3><p>Essaie un autre mot, ou un sigle (IKE, LSA, AS-path…).</p></div>`;
    U.$('.u-cdx-count', main).textContent = q || only !== 'all'
      ? U.plural(n, 'notion trouvée', 'notions trouvées')
      : `${seen} notions acquises sur ${total}`;
    U.typo(list);
  };
  const hl = (t, toks) => { let h = esc(t); if (!toks.length) return h; toks.forEach(tk => { const re = new RegExp('(' + tk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'); h = h.replace(re, '<mark>$1</mark>'); }); return h; };
  let t = 0; inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { q = inp.value; draw(); }, 120); });
  U.listen(main, 'click', e => {
    const b = e.target.closest('[data-c]'); if (b) { only = b.dataset.c; U.$$('[data-c]', main).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.c === only))); U.sfx.tap(); draw(); return; }
    const r = e.target.closest('[data-rev]'); if (r) { revealed.add(r.dataset.rev); U.sfx.flip(); draw();
      const card = U.$(`[data-id="${r.dataset.rev}"]`, list);
      card.tabIndex = -1; card.focus({ preventScroll: true }); }
  });
  draw();
  if (q) inp.focus();
};
})(window);

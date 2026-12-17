/* Uptime — recherche globale (Ctrl/Cmd+K) : cours, chapitres, notions, missions ; navigation au clavier. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
let open = false;

function index() {
  const out = [];
  for (const c of U.catalog.courses) {
    const d = M.dom(c.dom);
    out.push({ g: 'Cours', ic: c.status === 'ready' ? U.domIcon(c.dom) : U.icon('lock'), t: c.title, s: `${d.short} · ${c.status === 'ready' ? c.sub : 'bientôt'}`, hay: `${c.title} ${c.sub} ${d.name}`, href: c.status === 'ready' ? '#c-' + c.id : '#roadmap', hue: d.hue, w: 4 });
    const m = M.meta(c.id); if (!m) continue;
    for (const ch of m.ch) {
      const locked = !U.store.chDone(c.id, ch.id) && M.chLock(c.id, ch.id);
      out.push({ g: 'Chapitres', ic: U.icon(locked ? 'lock' : U.store.chDone(c.id, ch.id) ? 'check' : 'play'), t: ch.title, s: `${c.title} · ${ch.name}${locked ? ' · Verrouillé' : ''}`, hay: `${ch.title} ${ch.name} ${ch.pitch} ${(ch.learn || []).join(' ')}`, href: `#p-${c.id}-${ch.id}`, hue: d.hue, w: 3 });
      ch.cards.forEach(k => out.push({ g: 'Notions', ic: U.icon('memory'), t: k[0], s: `${c.title} · ${ch.title}`, hay: `${k[0]} ${k[1]}`, href: '#codex', q: k[0], cid: c.id, hue: d.hue, w: 1 }));
    }
    for (const l of m.labs) {
      const locked = !U.store.labPeek(c.id, l.id)?.done && M.labLock(c.id, l.id);
      out.push({ g: 'Missions', ic: U.icon(locked ? 'lock' : 'terminal'), t: l.title, s: `${c.title} · Mission ${l.n} · ${locked ? 'Verrouillée' : l.level}`, hay: `${l.title} mission ${l.n} ${l.level}`, href: `#m-${c.id}-${l.id}`, hue: d.hue, w: 2 });
    }
  }
  return out;
}
function search(all, q) {
  const toks = U.norm(q).split(/\s+/).filter(Boolean);
  if (!toks.length) return [];
  const res = [];
  for (const it of all) {
    const t = U.norm(it.t), h = U.norm(it.hay);
    if (!toks.every(x => h.includes(x) || t.includes(x))) continue;
    let sc = it.w; toks.forEach(x => { if (t.startsWith(x)) sc += 6; else if (t.includes(x)) sc += 3; });
    res.push([sc, it]);
  }
  res.sort((a, b) => b[0] - a[0]);
  const by = {}; const order = ['Cours', 'Chapitres', 'Missions', 'Notions'];
  res.forEach(([, it]) => { (by[it.g] ||= []).length < (it.g === 'Notions' ? 8 : 6) && by[it.g].push(it); });
  return order.filter(g => by[g]).flatMap(g => by[g]);
}

U.search = {
  open() {
    if (open) return; open = true;
    const all = index();
    const ov = document.createElement('div'); ov.className = 'u-modal u-srch'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Recherche');
    ov.innerHTML = `<div class="u-srch-c"><div class="u-srch-in">${U.icon('search')}<input type="search" placeholder="Cours, chapitre, notion, mission…" aria-label="Rechercher" aria-controls="u-srch-r" aria-autocomplete="list" autocomplete="off" spellcheck="false"><button class="u-iconbtn" type="button" aria-label="Fermer la recherche">${U.icon('close')}</button></div>
      <div class="u-srch-r" id="u-srch-r" role="listbox"></div><div class="u-srch-f"><span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span><span><kbd>Entrée</kbd> ouvrir</span></div></div>`;
    document.body.appendChild(ov);
    const inp = U.$('input', ov), exit = U.$('button', ov), box = U.$('.u-srch-r', ov);
    let res = [], sel = 0;
    const sugg = () => {
      const cid = M.currentCourse(), out = [], next = M.nextActivity();
      if (next) out.push({ g: 'Suggestions', ic: U.icon(next.lab ? 'terminal' : 'play'), t: `${next.action} · ${next.title}`, s: next.course.title, href: next.href, hue: M.hue(next.course.id) });
      out.push({ g: 'Suggestions', ic: U.icon('memory'), t: 'Réviser ma mémoire', s: `${U.plural(M.dueCount(), 'carte due', 'cartes dues')}`, href: '#review' }, { g: 'Suggestions', ic: U.icon('route'), t: 'Voir le parcours', s: `${U.catalog.phases.length} phases · ${U.catalog.courses.length} cours`, href: '#roadmap' });
      if (cid) out.push({ g: 'Suggestions', ic: U.domIcon(M.course(cid).dom), t: M.course(cid).title, s: M.courseStarted(cid) ? 'En cours' : 'Cours conseillé', href: '#c-' + cid, hue: M.hue(cid) }); return out; };
    const draw = () => {
      const q = inp.value.trim(); res = q ? search(all, q) : sugg(); sel = Math.min(sel, Math.max(0, res.length - 1));
      let g = null;
      box.innerHTML = res.length ? res.map((it, i) => { const head = it.g !== g ? `<div class="u-srch-g">${esc(it.g)}</div>` : ''; g = it.g;
        return `${head}<a href="${it.href}" class="u-srch-it ${i === sel ? 'on' : ''} ${it.hue != null ? 'u-h' : ''}" ${it.hue != null ? `style="--h:${it.hue}"` : ''} role="option" tabindex="-1" aria-selected="${i === sel}" data-i="${i}" id="sr-${i}"><span class="u-srch-ic">${it.ic}</span><span class="u-srch-t"><b>${esc(it.t)}</b><small>${esc(it.s)}</small></span>${U.icon('arrow', 'u-srch-go')}</a>`; }).join('')
        : `<div class="u-srch-empty">Aucun résultat pour « ${esc(q)} ». Essaie un sigle (OSPF, IKE, BGP…) ou un mot du cours.</div>`;
      inp.setAttribute('aria-activedescendant', res.length ? 'sr-' + sel : '');
    };
    const go = i => { const it = res[i]; if (!it) return; if (it.q) { U.codexQuery = it.q; U.codexCourse = it.cid; } close(); if (location.hash === it.href) U.route(); else location.hash = it.href; };
    const move = d => { if (!res.length) return; sel = (sel + d + res.length) % res.length; U.$$('.u-srch-it', box).forEach((a, i) => { a.classList.toggle('on', i === sel); a.setAttribute('aria-selected', String(i === sel)); }); const on = U.$('.u-srch-it.on', box); on && on.scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', 'sr-' + sel); };
    const prev = document.activeElement;
    function close() { if (!open) return; open = false; ov.classList.add('out'); document.removeEventListener('keydown', kh, true); setTimeout(() => ov.remove(), 160); if (prev && prev.focus && document.body.contains(prev)) prev.focus({ preventScroll: true }); }
    const kh = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === inp ? exit : inp).focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter' && document.activeElement === inp) { e.preventDefault(); go(sel); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); e.stopPropagation(); close(); }
    };
    document.addEventListener('keydown', kh, true);
    exit.addEventListener('click', close);
    inp.addEventListener('input', () => { sel = 0; draw(); });
    box.addEventListener('click', e => { const a = e.target.closest('.u-srch-it'); if (a) { e.preventDefault(); go(+a.dataset.i); } });
    box.addEventListener('mousemove', e => { const a = e.target.closest('.u-srch-it'); if (a && +a.dataset.i !== sel) { sel = +a.dataset.i; U.$$('.u-srch-it', box).forEach((x, i) => { x.classList.toggle('on', i === sel); x.setAttribute('aria-selected', String(i === sel)); }); inp.setAttribute('aria-activedescendant', 'sr-' + sel); } });
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    draw(); setTimeout(() => { if (open) inp.focus(); }, 20);
  },
};
})(window);

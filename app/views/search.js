/* Uptime — recherche globale (Ctrl/Cmd+K) : cours, chapitres, notions, missions ; navigation au clavier. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
const BTS = 'BTS SIO SISR'; // groupe à part : les cours du diplôme ne se mêlent pas à ceux du parcours
let open = false;

function index() {
  const out = [];
  for (const t of U.catalog.tracks || []) out.push(M.isDiploma(t) ? { g: BTS, ic: U.icon('school'), t: M.trackName(t), s: `${M.trackCourses(t.id).length} cours · ${t.domains.length} blocs, épreuves ${t.domains.map(d => d.exam).join(', ')}`, hay: `diplôme ${t.name} ${t.exam} ${t.desc} ${t.domains.map(d => `${d.n} ${d.name} épreuve ${d.exam}`).join(' ')}`, href: '#bts', hue: t.hue, w: 5 } : { g: 'Certifications', ic: U.icon('cert'), t: `${t.name} · ${t.exam}`, s: `${M.trackCourses(t.id).length} cours · ${t.domains.length} domaines`, hay: `certification ${t.vendor} ${t.name} ${t.exam} ${t.desc}`, href: '#cert-' + t.id, hue: t.hue, w: 4 });
  for (const c of U.catalog.courses) {
    const d = M.dom(c.dom), t = c.track && M.track(c.track), place = t ? M.trackName(t) : d.short;
    out.push({ g: M.isDiploma(t) ? BTS : 'Cours', ic: c.status === 'ready' ? U.domIcon(c.dom) : U.icon('lock'), t: c.title, s: `${place} · ${c.status === 'ready' ? c.sub : 'bientôt'}`, hay: `${c.title} ${c.sub} ${d.name} ${t ? `${t.name} ${t.exam}` : ''}`, href: c.status === 'ready' ? '#c-' + c.id : U.ui.upLink(c)[0], hue: d.hue, w: 4 });
    const m = M.meta(c.id); if (!m) continue;
    for (const ch of m.ch) {
      out.push({ g: 'Chapitres', ic: U.icon(U.store.chDone(c.id, ch.id) ? 'check' : 'play'), t: ch.title, s: `${c.title} · ${ch.name}`, hay: `${ch.title} ${ch.name} ${ch.pitch} ${(ch.learn || []).join(' ')}`, href: `#p-${c.id}-${ch.id}`, hue: d.hue, w: 3 });
      ch.cards.forEach(k => out.push({ g: 'Notions', ic: U.icon('memory'), t: k[0], s: `${c.title} · ${ch.title}`, hay: `${k[0]} ${k[1]}`, href: '#codex', q: k[0], cid: c.id, hue: d.hue, w: 1 }));
    }
    for (const l of m.labs) out.push({ g: 'Missions', ic: U.icon('terminal'), t: l.title, s: `${c.title} · Mission ${l.n} · ${l.level}`, hay: `${l.title} mission ${l.n} ${l.level}`, href: `#m-${c.id}-${l.id}`, hue: d.hue, w: 2 });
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
  const by = {}; const order = ['Certifications', 'Cours', BTS, 'Chapitres', 'Missions', 'Notions'];
  res.forEach(([, it]) => { (by[it.g] ||= []).length < (it.g === 'Notions' ? 8 : 6) && by[it.g].push(it); });
  return order.filter(g => by[g]).flatMap(g => by[g]);
}

U.search = {
  open() {
    if (open) return; open = true;
    const all = index();
    const ov = document.createElement('div'); ov.className = 'u-modal u-srch'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Recherche');
    ov.innerHTML = `<div class="u-srch-c"><label class="u-srch-in">${U.icon('search')}<input type="search" placeholder="Cours, chapitre, notion, mission…" aria-label="Rechercher" aria-controls="u-srch-r" aria-autocomplete="list" autocomplete="off" spellcheck="false"><kbd>Échap</kbd></label>
      <div class="u-srch-r" id="u-srch-r" role="listbox"></div><div class="u-srch-f"><span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span><span><kbd>Entrée</kbd> ouvrir</span></div></div>`;
    document.body.appendChild(ov);
    const inp = U.$('input', ov), box = U.$('.u-srch-r', ov);
    let res = [], sel = 0;
    const sugg = () => { const cid = M.currentCourse(M.section()); const out = []; const r = M.resume(); if (r && r.kind === 'p') out.push({ g: 'Suggestions', ic: U.icon('play'), t: `Reprendre : ${r.ch.title}`, s: M.course(r.cid).title, href: `#p-${r.cid}-${r.chid}`, hue: M.hue(r.cid) });
      out.push({ g: 'Suggestions', ic: U.icon('memory'), t: 'Réviser ma mémoire', s: `${U.plural(M.dueCount(), 'carte due', 'cartes dues')}`, href: '#review' }, { g: 'Suggestions', ic: U.icon('route'), t: 'Voir le parcours', s: `${U.catalog.phases.length} phases, ${M.infra().length} cours`, href: '#roadmap' });
      if (cid) out.push({ g: 'Suggestions', ic: U.domIcon(M.course(cid).dom), t: M.course(cid).title, s: 'Cours en cours', href: '#c-' + cid, hue: M.hue(cid) }); return out; };
    const draw = () => {
      const q = inp.value.trim(); res = q ? search(all, q) : sugg(); sel = Math.min(sel, Math.max(0, res.length - 1));
      let g = null;
      box.innerHTML = res.length ? res.map((it, i) => { const head = it.g !== g ? `<div class="u-srch-g">${esc(it.g)}</div>` : ''; g = it.g;
        return `${head}<a href="${it.href}" class="u-srch-it ${i === sel ? 'on' : ''} ${it.hue != null ? 'u-h' : ''}" ${it.hue != null ? `style="--h:${it.hue}"` : ''} role="option" aria-selected="${i === sel}" data-i="${i}" id="sr-${i}"><span class="u-srch-ic">${it.ic}</span><span class="u-srch-t"><b>${esc(it.t)}</b><small>${esc(it.s)}</small></span>${U.icon('arrow', 'u-srch-go')}</a>`; }).join('')
        : `<div class="u-srch-empty">Aucun résultat pour « ${esc(q)} ». Essaie un sigle (OSPF, IKE, BGP…) ou un mot du cours.</div>`;
      inp.setAttribute('aria-activedescendant', res.length ? 'sr-' + sel : '');
    };
    const go = i => { const it = res[i]; if (!it) return; if (it.q) { U.codexQuery = it.q; U.codexCourse = it.cid; } close(); if (location.hash === it.href) U.route(); else location.hash = it.href; };
    const move = d => { if (!res.length) return; sel = (sel + d + res.length) % res.length; U.$$('.u-srch-it', box).forEach((a, i) => { a.classList.toggle('on', i === sel); a.setAttribute('aria-selected', String(i === sel)); }); const on = U.$('.u-srch-it.on', box); on && on.scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', 'sr-' + sel); };
    const prev = document.activeElement;
    function close() { if (!open) return; open = false; ov.classList.add('out'); document.removeEventListener('keydown', kh, true); setTimeout(() => ov.remove(), 160); if (prev && prev.focus && document.body.contains(prev)) prev.focus({ preventScroll: true }); }
    const kh = e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter' && document.activeElement === inp) { e.preventDefault(); go(sel); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); e.stopPropagation(); close(); }
    };
    document.addEventListener('keydown', kh, true);
    inp.addEventListener('input', () => { sel = 0; draw(); });
    box.addEventListener('click', e => { const a = e.target.closest('.u-srch-it'); if (a) { e.preventDefault(); go(+a.dataset.i); } });
    box.addEventListener('mousemove', e => { const a = e.target.closest('.u-srch-it'); if (a && +a.dataset.i !== sel) { sel = +a.dataset.i; U.$$('.u-srch-it', box).forEach((x, i) => x.classList.toggle('on', i === sel)); } });
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    draw(); setTimeout(() => inp.focus(), 20);
  },
};
})(window);

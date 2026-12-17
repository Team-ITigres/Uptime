/* Uptime — gestionnaire de fenêtres (onglets, vue scindée) + cadre de navigateur simulé pour les consoles. */
(function (G) {
'use strict';
const U = G.Uptime, esc = U.esc;
const iconHTML = (ic, label) => !ic ? U.icon('browser') : String(ic).trim().startsWith('<') ? ic : /^[a-z]+$/.test(ic) ? U.icon(ic) : `<span class="u-bf-fav">${esc(String(ic || label || '?').slice(0, 2))}</span>`;
function urlHTML(u) {
  const m = /^(https?:\/\/)?([^/?#]+)(.*)$/.exec(String(u || '')); if (!m) return esc(u);
  return `<span class="u-url-p">${esc(m[1] || 'https://')}</span><b>${esc(m[2])}</b><span class="u-url-r">${esc(m[3] || '')}</span>`;
}

// ------------------------------------------------------------ cadre de navigateur simulé
// def = { id, label, url, icon?, mount(el, ctx) → { destroy?, go? } } ; o = { L, api, onChange, compact }
function browser(container, def, o) {
  const el = document.createElement('div'); el.className = 'u-bf' + (o.compact ? ' compact' : '');
  el.innerHTML = `<div class="u-bf-top"><div class="u-bf-dots" aria-hidden="true"><i></i><i></i><i></i></div><div class="u-bf-tab"><span class="u-bf-ic">${iconHTML(def.icon, def.label)}</span><span class="u-bf-tl">${esc(def.label || 'Console')}</span></div><span class="u-bf-sim" title="Console simulée : aucune donnée réelle, aucun identifiant">Simulation</span><button type="button" class="u-bf-b u-bf-max" data-a="max" aria-label="Grand écran" title="Grand écran">${U.icon('expand')}</button></div>
    <div class="u-bf-nav"><button type="button" class="u-bf-b" data-a="back" aria-label="Page précédente" disabled>${U.icon('back')}</button><button type="button" class="u-bf-b" data-a="fwd" aria-label="Page suivante" disabled>${U.icon('arrow')}</button><button type="button" class="u-bf-b" data-a="reload" aria-label="Recharger">${U.icon('reload')}</button>
      <div class="u-bf-url" role="textbox" aria-readonly="true" aria-label="Adresse">${U.icon('lock', 'u-bf-lock')}<span class="u-bf-u"></span></div></div>
    <div class="u-bf-view"></div>`;
  container.appendChild(el);
  const view = U.$('.u-bf-view', el), uEl = U.$('.u-bf-u', el), bBack = U.$('[data-a=back]', el), bFwd = U.$('[data-a=fwd]', el);
  let hist = [{ url: def.url || '', route: null }], pos = 0, nav = false, inst = null, alive = true;
  const paint = () => { uEl.innerHTML = urlHTML(hist[pos].url); bBack.disabled = pos === 0; bFwd.disabled = pos >= hist.length - 1; };
  const route = () => (o.L && o.L.ui && o.L.ui.route != null ? o.L.ui.route : null);
  const ctx = {
    L: o.L, api: o.api,
    setUrl(url) { if (!alive) return; if (nav) { hist[pos].url = url; paint(); return; } if (url === hist[pos].url) { hist[pos].route = route(); return; } hist = hist.slice(0, pos + 1); hist.push({ url, route: route() }); pos++; if (hist.length > 60) { hist.shift(); pos--; } paint(); },
    changed() { if (!alive) return; hist[pos].route = route(); o.onChange && o.onChange(); },
    toast(html) { U.toast(`<span class="u-toast-ic">${U.icon('browser')}</span><span class="u-tp">${html}</span>`, 'con', 3200); },
  };
  const mount = () => { view.innerHTML = ''; try { inst = def.mount(view, ctx) || {}; } catch (e) { console.error(e); view.innerHTML = '<div class="u-empty"><p>Cette console n\'a pas pu s\'afficher.</p></div>'; inst = {}; } hist[pos].route = route(); };
  const goto = p => { if (p < 0 || p >= hist.length) return; pos = p; nav = true; try { if (inst && inst.go && hist[pos].route != null) inst.go(hist[pos].route); } catch (e) { console.warn(e); } nav = false; paint(); o.onChange && o.onChange(); };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled || view.contains(b)) return; // les data-a de la console ne sont pas ceux du cadre
    if (b.dataset.a === 'back') goto(pos - 1); else if (b.dataset.a === 'fwd') goto(pos + 1);
    else if (b.dataset.a === 'reload') reload();
    else if (b.dataset.a === 'max') toggleMax();
  });
  function reload(hard) { el.classList.add('reloading'); setTimeout(() => el.classList.remove('reloading'), 400); if (!hard && inst && inst.go && route() != null) { nav = true; try { inst.go(route()); } catch (er) { /* rien */ } nav = false; } else { try { inst && inst.destroy && inst.destroy(); } catch (er) { /* rien */ } mount(); } o.onChange && o.onChange(); }
  let maxOn = false, maxFs = false;
  function setMaxBtn() { const b = U.$('.u-bf-max', el); b.innerHTML = U.icon(maxOn ? 'shrink' : 'expand'); b.setAttribute('aria-label', maxOn ? 'Quitter le grand écran' : 'Grand écran'); b.title = b.getAttribute('aria-label'); }
  function toggleMax(force) {
    const on = force != null ? force : !maxOn; if (on === maxOn) return; maxOn = on; setMaxBtn(); U.sfx.tap();
    if (o.onMax) { o.onMax(on); return; }
    el.classList.toggle('max', on);
    if (on && !U.fs.el()) U.fs.enter().then(() => { maxFs = true; }, () => {}); else if (!on && maxFs) { maxFs = false; U.fs.exit(); }
  }
  const onFsB = () => { if (maxFs && !U.fs.el() && maxOn) { maxFs = false; toggleMax(false); } };
  document.addEventListener('fullscreenchange', onFsB); document.addEventListener('webkitfullscreenchange', onFsB);
  paint(); mount();
  return { el, ctx, reload, setMax: v => toggleMax(v), syncMax(v) { maxOn = v; setMaxBtn(); }, get inst() { return inst; }, destroy() { alive = false; document.removeEventListener('fullscreenchange', onFsB); document.removeEventListener('webkitfullscreenchange', onFsB); if (maxFs && U.fs.el()) U.fs.exit(); try { inst && inst.destroy && inst.destroy(); } catch (e) { /* rien */ } el.remove(); } };
}

// ------------------------------------------------------------ gestionnaire de fenêtres
// wins = [{ id, label, icon, mount(el), show?(), hide?(), info?() → { dot, sub, unread } }]
function create(root, wins, opt = {}) {
  const holder = document.createElement('div'); holder.hidden = true; root.appendChild(holder);
  const W = {}; wins.forEach(w => { w.el = document.createElement('div'); w.el.className = 'u-win'; w.el.dataset.w = w.id; W[w.id] = w; holder.appendChild(w.el); });
  let panes = [{ win: (wins[0] || {}).id }], focusP = 0, orient = opt.orient || 'cols';
  if (opt.initial && opt.initial.length === 2 && W[opt.initial[0]] && W[opt.initial[1]]) { panes = [{ win: opt.initial[0] }, { win: opt.initial[1] }]; focusP = 1; }
  else if (opt.initial && W[opt.initial[0]]) panes = [{ win: opt.initial[0] }];
  const canSplit = () => wins.length > 1 && root.clientWidth >= 600 && (orient === 'rows' ? root.clientHeight >= 520 : root.clientWidth >= 860);
  const shell = document.createElement('div'); shell.className = 'u-wm'; root.insertBefore(shell, holder);
  const ensure = w => { if (!w.mounted) { w.mounted = true; try { w.mount(w.el); } catch (e) { console.error(e); w.el.innerHTML = '<div class="u-empty"><p>Cette fenêtre n\'a pas pu s\'ouvrir.</p></div>'; } } };
  const tabsHTML = p => wins.map(w => { const inf = (w.info && w.info()) || {}; const on = panes[p].win === w.id, other = panes.some((x, k) => k !== p && x.win === w.id);
    return `<button type="button" role="tab" class="u-wt ${w.id.startsWith('t:') ? 'term' : ''} ${on ? 'on' : ''} ${other ? 'other' : ''} ${inf.unread && !on && !other ? 'unread' : ''}" data-w="${w.id}" data-p="${p}" aria-selected="${on}">${U.icon(w.icon || 'browser')}<span>${esc(w.label)}</span>${inf.dot != null ? `<i class="u-wt-dot ${inf.dot ? 'up' : ''}"></i>` : ''}${inf.sub ? `<small>${esc(inf.sub)}</small>` : ''}</button>`; }).join('');
  function layout() {
    if (panes.length > 1 && !canSplit()) panes = [panes[focusP] || panes[0]];
    wins.forEach(w => { if (w.el.parentNode !== holder && !panes.some(p => p.win === w.id)) { w.hide && w.hide(); holder.appendChild(w.el); } });
    shell.className = 'u-wm' + (panes.length > 1 ? ' split ' + orient : '') + (wins.length === 1 ? ' single' : '');
    shell.innerHTML = panes.map((p, k) => `<section class="u-pane ${k === focusP ? 'focus' : ''}" data-p="${k}"><div class="u-wtabs"><div class="u-wtl" role="tablist">${tabsHTML(k)}<span class="u-wtabs-sp"></span></div>${k === panes.length - 1 && panes.length > 1 ? `<button type="button" class="u-wsplit" data-orient title="${orient === 'rows' ? 'Côte à côte' : 'L\'une au-dessus de l\'autre'}" aria-label="Changer la disposition">${U.icon(orient === 'rows' ? 'split' : 'layers')}</button>` : ''}${k === panes.length - 1 && wins.length > 1 ? `<button type="button" class="u-wsplit" data-split aria-pressed="${panes.length > 1}" title="${panes.length > 1 ? 'Revenir à une seule fenêtre' : 'Vue scindée : deux fenêtres côte à côte'}" aria-label="Vue scindée">${U.icon(panes.length > 1 ? 'close' : 'split')}</button>` : ''}</div><div class="u-pbody"></div></section>`).join('');
    panes.forEach((p, k) => { const w = W[p.win]; if (!w) return; ensure(w); U.$(`.u-pane[data-p="${k}"] .u-pbody`, shell).appendChild(w.el); w.show && w.show(); });
    U.$$('.u-wtl', shell).forEach(t => { t.addEventListener('scroll', () => edges(t), { passive: true }); reveal(t); });
  }
  // Barre d'onglets trop longue : l'onglet actif est ramené dans la vue, un dégradé signale ce qui dépasse de chaque côté
  function edges(t) { const max = t.scrollWidth - t.clientWidth; t.classList.toggle('ovl', max > 1 && t.scrollLeft > 1); t.classList.toggle('ovr', max > 1 && t.scrollLeft < max - 1); }
  function reveal(t) {
    const on = U.$('.u-wt.on', t);
    if (on && t.scrollWidth > t.clientWidth) { const a = t.getBoundingClientRect(), b = on.getBoundingClientRect(), pad = 36;
      if (b.left < a.left + pad) t.scrollLeft += b.left - a.left - pad; else if (b.right > a.right - pad) t.scrollLeft += b.right - a.right + pad; }
    edges(t);
  }
  shell.addEventListener('wheel', e => { const t = e.target.closest('.u-wtl'); if (!t || t.scrollWidth <= t.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; t.scrollLeft += e.deltaY; e.preventDefault(); }, { passive: false });
  // Rafraîchit les onglets (pastilles, non-lus) sans recréer les boutons si rien n'a changé (un tap en cours n'est pas perdu)
  function tabs() { panes.forEach((p, k) => { const t = U.$(`.u-pane[data-p="${k}"] .u-wtabs`, shell); if (!t) return; const h = tabsHTML(k); if (t._h === h) return; t._h = h; const sp = U.$('.u-wtabs-sp', t), l = sp.parentNode, sl = l.scrollLeft; U.$$('.u-wt', t).forEach(b => b.remove()); sp.insertAdjacentHTML('beforebegin', h); l.scrollLeft = sl; edges(l); }); }
  function show(id, p = focusP) {
    if (!W[id]) return; p = Math.min(p, panes.length - 1);
    const o = panes.findIndex(x => x.win === id);
    if (o >= 0 && o !== p) { panes[o].win = panes[p].win; }
    panes[p].win = id; focusP = p; layout();
    const w = W[id]; if (w.focus) setTimeout(() => w.focus(), 0);
    opt.onShow && opt.onShow(id);
  }
  shell.addEventListener('click', e => {
    if (e.target.closest('[data-orient]')) { orient = orient === 'rows' ? 'cols' : 'rows'; U.sfx.tap(); layout(); return; }
    const s = e.target.closest('[data-split]');
    if (s) { if (panes.length > 1) { panes = [panes[focusP]]; focusP = 0; } else if (canSplit()) { const other = wins.find(w => w.id !== panes[0].win); panes.push({ win: (opt.splitPrefer && opt.splitPrefer(panes[0].win)) || other.id }); focusP = 1; } U.sfx.tap(); layout(); return; }
    const t = e.target.closest('.u-wt'); if (t) { U.sfx.tap(); show(t.dataset.w, +t.dataset.p); return; }
    const pane = e.target.closest('.u-pane'); if (pane && +pane.dataset.p !== focusP) { focusP = +pane.dataset.p; U.$$('.u-pane', shell).forEach(x => x.classList.toggle('focus', +x.dataset.p === focusP)); }
  });
  shell.addEventListener('focusin', e => { const pane = e.target.closest('.u-pane'); if (pane && +pane.dataset.p !== focusP) { focusP = +pane.dataset.p; U.$$('.u-pane', shell).forEach(x => x.classList.toggle('focus', +x.dataset.p === focusP)); } });
  const onRs = () => { if (panes.length > 1 && !canSplit()) layout(); else U.$$('.u-wtl', shell).forEach(reveal); };
  G.addEventListener('resize', onRs);
  layout();
  return {
    show, tabs, layout, W,
    visible: id => panes.some(p => p.win === id),
    current: () => panes[focusP].win,
    split(on) { if (on && panes.length === 1 && canSplit()) { panes.push({ win: wins.find(w => w.id !== panes[0].win).id }); } else if (!on) panes = [panes[focusP]]; focusP = 0; layout(); },
    destroy() { G.removeEventListener('resize', onRs); wins.forEach(w => { try { w.destroy && w.destroy(); } catch (e) { /* rien */ } }); },
  };
}
U.wm = { browser, create };
})(window);

/* Uptime — espace de mission plein écran : brief, objectifs en direct, indices un par un, solution,
   gestionnaire de fenêtres (topologie, un terminal par routeur, consoles dans un navigateur simulé). */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
const XP_OBJ = 15, XP_DONE = 60;

U.views.mission = (main, r) => U.ui.withCourse(main, r.cid, reg => {
  const lab = (reg.labs || []).find(l => l.id === r.lid);
  if (!lab || !reg.engine) { main.innerHTML = `<div class="u-page"><div class="u-empty"><h3>Cette mission est introuvable.</h3><a class="btn" href="#c-${r.cid}">Retour au cours</a></div></div>`; return; }
  const lk = U.model.labLock(r.cid, lab.id); if (lk && !(U.store.labPeek(r.cid, lab.id) || {}).done) { U.ui.lockPage(main, r.cid, 'La mission « ' + lab.title + ' »', lk); return; }
  mission(main, r.cid, reg, lab);
});
// Lab blanc (app/views/lab.js) : la même mission, hors de la progression du cours. X = {
//   rec    enregistrement tenu par l'appelant (au lieu de P.labs), exam : mode lab (ni coches, ni indices, ni solution, rien n'est évalué),
//   back, backLabel, kicker, head (HTML ajouté à l'en-tête), reset() }. Jamais d'XP, de succès ni de félicitations.
U.missionLab = (main, cid, reg, lab, X) => mission(main, cid, reg, lab, X);

function mission(main, cid, reg, lab, X) {
  const S = U.store, P = S.P, E = reg.engine, c = M.course(cid), hue = M.hue(cid), CO = reg.course || {};
  const exam = !!(X && X.exam), rec = X ? X.rec : S.labRec(cid, lab.id); rec.got ||= []; rec.j ||= []; rec.xo ||= []; rec.hints ||= 0;
  const rns = Object.keys(lab.routers || {});
  const ret = !X && P.ret && P.ret.h && P.ret.h.startsWith(`p-${cid}-`) ? P.ret : null;
  const backHref = X ? X.back : ret ? '#' + ret.h : '#c-' + cid;
  const chap = reg.chapters.find(ch => ch.scenes.some(s => s.k === 'mission' && s.lab === lab.id));
  if (!X) P.last = { kind: 'm', cid, lid: lab.id, t: Date.now() }; rec.t0 = rec.t0 || Date.now(); S.save();
  const sessionT0 = Date.now(); let sessionXP = 0;

  // ---------------------------------------------------------- état du lab (snapshot ou journal rejoué)
  let L, restored = 'fresh';
  const build = () => {
    L = null; restored = 'fresh';
    if (rec.snap && E.snapshot && E.restore) { try { L = E.restore(lab, rec.snap); restored = 'snap'; } catch (e) { console.warn('[uptime] restore', e); L = null; } }
    if (!L) L = E.createLab(lab);
  };
  build();
  const L0 = exam ? E.createLab(lab) : null; // mode lab : le schéma montre l'état de départ, sinon ses couleurs vaudraient des coches en direct

  main.innerHTML = `<div class="u-mission u-h${exam ? ' lb-exam' : ''}" style="--h:${hue}">
    <header class="u-mhd">
      <a class="u-iconbtn" href="${backHref}" aria-label="${X ? X.backLabel : ret ? 'Revenir au chapitre' : 'Revenir au cours'}">${U.icon('back')}</a>
      <div class="u-mhd-t"><small>${X ? esc(X.kicker) : `${esc(c.title)} · Mission ${lab.n} · ${esc(lab.level)}`}</small><b>${esc(lab.title)}</b></div>
      <button type="button" class="u-mobj" aria-label="Objectifs"><span class="u-mobj-t"></span><span class="u-mobj-bar"></span></button>
      <span class="u-mhd-sp"></span>${X ? X.head : ''}
      <button type="button" class="btn ghost sm u-mzen" aria-label="Grand écran" title="La fenêtre de travail occupe tout l'écran ; les objectifs restent affichés dans une colonne à droite">${U.icon('expand')}<span>Grand écran</span></button>
      <button type="button" class="btn ghost sm u-mbrief" aria-label="${exam ? 'Brief et tâches' : 'Brief et indices'}">${U.icon('list')}<span>Brief</span></button>
      <button type="button" class="btn ghost sm u-mreset" aria-label="Réinitialiser la mission">${U.icon('reset')}<span>Réinitialiser</span></button>
    </header>
    <div class="u-mbody">
      <aside class="u-mside" aria-label="Brief de mission">
        <button type="button" class="u-iconbtn u-mside-x" aria-label="Fermer le brief">${U.icon('close')}</button>
        <section class="u-ms-sec"><h3>Briefing</h3><div class="u-brief prose">${lab.brief || ''}</div></section>
        <section class="u-ms-sec"><h3>${exam ? 'Tâches' : 'Objectifs'} <span class="u-ocount"></span></h3><ul class="u-obj"></ul><button type="button" class="btn go u-mside-go">${U.icon('play')}<span>Aller à l'espace de travail</span></button></section>
        <section class="u-ms-sec u-hintsec"><h3>Indices</h3><div class="u-hints"></div></section>
        <section class="u-ms-sec u-solsec"></section>
        <p class="u-ms-foot mut">${exam ? 'Rien n\'est évalué avant la remise. Ton travail est sauvegardé à chaque commande.' : restored === 'snap' ? 'État restauré depuis ta dernière session.' : rec.j.length ? `${U.plural(rec.j.length, 'commande rejouée', 'commandes rejouées')} depuis ta dernière session.` : 'Tout se passe dans le simulateur : rien ne touche un vrai équipement.'}</p>
      </aside>
      <div class="u-mwork"></div>
      <div class="u-zhud" hidden role="region" aria-label="Objectifs de la mission">
        <div class="u-zh-bar"><button type="button" class="u-zh-t" aria-expanded="true" aria-controls="u-zh-p" title="Replier ou déplier les objectifs">${U.icon('target')}<span class="u-zh-l">${exam ? 'Tâches' : 'Objectifs'}</span><b class="u-num"${exam ? ' data-lb-time' : ''}></b><span class="u-zh-mini" aria-hidden="true"></span><i class="u-zh-car">${U.icon('chevron')}</i></button>
          <button type="button" class="u-iconbtn u-zh-b" data-zh="brief" title="${exam ? 'Brief' : 'Brief et indices'}" aria-label="${exam ? 'Brief' : 'Brief et indices'}">${U.icon('list')}</button>
          <button type="button" class="u-iconbtn u-zh-b" data-zh="exit" title="Quitter le grand écran (Échap)" aria-label="Quitter le grand écran">${U.icon('shrink')}</button></div>
        <div class="u-zh-p" id="u-zh-p"><p class="u-zh-m">${esc(lab.title)}</p><ul class="u-zh-obj"></ul><button type="button" class="btn ghost sm u-zh-more" data-zh="brief">${U.icon(exam ? 'list' : 'bulb')}<span>${exam ? 'Brief' : 'Brief et indices'}</span></button></div>
      </div>
    </div>
    <div class="u-mscrim" hidden></div>
  </div>`;
  const $ = s => U.$(s, main);
  const side = $('.u-mside'), work = $('.u-mwork');
  U.typo(side); // espaces insécables avant : ; ? ! » (comme dans le lecteur)

  // ---------------------------------------------------------- fenêtres
  let wm = null; const terms = {}; const consoles = []; let selR = rns[0] || null; let svg = null;
  const banner = r => `${r} — ${CO.termBanner || 'Terminal simulé. Tape « ? » pour l\'aide, Tab pour compléter.'}`;
  const record = (r, l, sec) => { rec.j.push(sec ? { r, l, s: 1 } : { r, l }); if (rec.j.length > 1500) rec.j.splice(0, rec.j.length - 1500); rec.cmds = (rec.cmds || 0) + 1; snap(); };
  rns.forEach(r => { terms[r] = U.term.create({ cid, E, L, name: r, banner: banner(r), onCommand: (l, res, f) => { record(r, l, f && f.secret); after(); }, onActivity: () => wm && wm.tabs() }); });
  // Relecture du journal (moteurs sans snapshot)
  if (restored !== 'snap' && rec.j.length) {
    L.mute = true;
    for (const { r, l } of rec.j) { if (terms[r]) terms[r].run(l, { record: false, quiet: true }); }
    for (const r of rns) { if (L.R && L.R[r] && L.R[r].out) L.R[r].out.length = 0; }
    L.mute = false;
    rns.forEach(r => { const n = rec.j.filter(x => x.r === r).length; if (n) terms[r].push('sys', `— ${U.plural(n, 'commande rejouée', 'commandes rejouées')} depuis ta dernière session —`); terms[r].setHist(rec.j.filter(x => x.r === r && !x.s).map(x => x.l)); });
  } else if (restored === 'snap') rns.forEach(r => terms[r].setHist(rec.j.filter(x => x.r === r && !x.s).map(x => x.l)));

  const wins = [];
  if (E.drawTopo && rns.length) wins.push({ id: 'topo', label: 'Topologie', icon: 'topo',
    mount(el) { el.classList.add('u-topo'); el.innerHTML = `<div class="u-topo-c"><svg viewBox="0 0 760 300" class="tsvg" role="img" aria-label="Topologie de la mission"></svg></div>${E.legend ? `<div class="tleg">${E.legend}</div>` : ''}<p class="u-topo-h mut" hidden></p>`; svg = U.$('svg', el); svg.addEventListener('click', e => { const g = e.target.closest('[data-r]'); if (g && terms[g.dataset.r]) { selR = g.dataset.r; U.sfx.tap(); wm.show('t:' + selR, wm.visible('topo') && wm.current() === 'topo' && wm.W['t:' + selR] ? otherPane() : undefined); } }); drawTopo(); },
    show() { drawTopo(); } });
  rns.forEach(r => wins.push({ id: 't:' + r, label: r, icon: 'terminal',
    mount(el) { el.classList.add('u-twin'); el.appendChild(terms[r].el); },
    show() { terms[r].show(); selR = r; drawTopo(); }, hide() { terms[r].hide(); }, focus() { if (matchMedia('(pointer:fine)').matches) terms[r].focus(); },
    info() { let ti = null; if (!exam) try { ti = E.tabInfo ? E.tabInfo(L, r) : null; } catch (e) { ti = null; } return { dot: ti ? !!ti.ok : null, sub: ti ? ti.label : '', unread: terms[r].unread }; } }));
  let defs = []; try { defs = E.consoles ? (E.consoles(L) || []) : []; } catch (e) { console.error(e); }
  defs.forEach(d => wins.push({ id: 'c:' + d.id, label: d.label || 'Console', icon: 'browser',
    mount(el) { el.classList.add('u-cwin'); const bf = U.wm.browser(el, d, { L, api: E.api, onChange: () => { snap(); after(); }, onMax: on => zen(on) }); consoles.push(bf); this.bf = bf; },
    destroy() { this.bf && this.bf.destroy(); } }));
  const otherPane = () => 1;
  function drawTopo() { if (!svg || !svg.isConnected) return; try { E.drawTopo(svg, lab, L0 || L, selR, U.BASE.rt, esc); } catch (e) { console.warn('[uptime] drawTopo', e); } topoHint(); }
  // Aide sous le schéma : nomme les équipements réellement cliquables (routeur, poste, serveur…) ; rien si aucun ne l'est
  function topoHint() {
    const p = svg.closest('.u-topo').querySelector('.u-topo-h'), nodes = U.$$('[data-r]', svg).filter(g => terms[g.dataset.r]), names = [...new Set(nodes.map(g => g.dataset.r))];
    const named = names.length <= 3 && names.every(n => nodes.some(g => g.dataset.r === n && g.textContent.includes(n))); // le nom est écrit sur le schéma
    const what = !named ? 'un équipement du schéma' : names.length > 1 ? names.slice(0, -1).join(', ') + ' ou ' + names[names.length - 1] : names[0];
    const text = names.length ? `Clique sur ${what} pour ouvrir son terminal.${exam ? ' Ce schéma montre l\'état de départ : il ne suit pas tes changements.' : ''}` : '';
    p.hidden = !text; if (p.textContent !== text) p.textContent = text;
  }

  const wide = innerWidth >= 600 && innerHeight >= 760;
  let initial = null, orient = 'cols';
  if (wins.some(w => w.id === 'topo') && rns.length && wide) { initial = ['topo', 't:' + rns[0]]; orient = 'rows'; }
  else if (rns.length) initial = ['t:' + rns[0]];
  // lab.firstWindow : fenêtre ouverte par défaut ('c:<console>', 't:<terminal>', 'topo', ou l'id nu d'une console / d'un terminal)
  if (lab.firstWindow) {
    const fw = [lab.firstWindow, 'c:' + lab.firstWindow, 't:' + lab.firstWindow].find(id => wins.some(w => w.id === id));
    if (fw) { initial = [fw]; orient = 'cols'; if (fw.startsWith('t:')) selR = fw.slice(2); } else console.warn('[uptime] firstWindow inconnue :', lab.firstWindow);
  }
  wm = U.wm.create(work, wins, { initial, orient, splitPrefer: cur => cur === 'topo' ? 't:' + (selR || rns[0]) : (wins.find(w => w.id !== cur) || {}).id });
  U.onLeave(() => wm.destroy());

  // ---------------------------------------------------------- objectifs
  let wasAll = !!rec.done && false;
  // Mode lab : la liste des tâches et leurs points, une fois pour toutes ; l'état n'est évalué qu'à la remise (U.lab.check)
  function tasks() {
    const li = lab.objectives.map(o => `<li><b class="lb-pts u-num">${o.pts} pt${o.pts > 1 ? 's' : ''}</b><span>${esc(o.t)}${o.keep ? '<small>Compte seulement si une autre tâche est réussie.</small>' : ''}</span></li>`).join(''), tot = lab.objectives.reduce((a, o) => a + o.pts, 0);
    $('.u-obj').innerHTML = $('.u-zh-obj').innerHTML = li; $('.u-ocount').textContent = `${tot} points`; $('.u-mobj').setAttribute('aria-label', 'Tâches');
    $('.u-mobj-t').innerHTML = `${U.icon('target')}<span>Tâches</span>`; U.typo($('.u-obj')); U.typo($('.u-zh-obj'));
  }
  function check(quiet) {
    if (exam) return;
    const res = lab.objectives.map(o => { try { return !!o.c(L, E.api); } catch (e) { return false; } });
    const prev = U.$$('.u-obj li', main).map(li => li.classList.contains('y'));
    U.$('.u-obj', main).innerHTML = lab.objectives.map((o, k) => `<li class="${res[k] ? 'y' : ''} ${res[k] && prev.length && !prev[k] ? 'pop' : ''}"><i>${U.icon('check')}</i><span>${esc(o.t)}</span></li>`).join('');
    const n = res.filter(Boolean).length, tot = res.length;
    $('.u-ocount').textContent = `${n} / ${tot}`;
    const zo = $('.u-zh-obj'); if (zo) { zo.innerHTML = lab.objectives.map((o, k) => `<li class="${res[k] ? 'y' : ''}"><i>${U.icon('check')}</i><span>${esc(o.t)}</span></li>`).join(''); $('.u-zh-t b').textContent = `${n}/${tot}`; $('.u-zh-t').setAttribute('aria-label', `Objectifs : ${n} sur ${tot} validés`); $('.u-zh-mini').innerHTML = res.map(v => `<i class="${v ? 'y' : ''}"></i>`).join(''); $('.u-zhud').classList.toggle('all', n === tot && tot > 0); }
    $('.u-mobj-t').innerHTML = `${U.icon('target')}<b class="u-num">${n}</b>/${tot}`;
    $('.u-mobj-bar').innerHTML = res.map(v => `<i class="${v ? 'y' : ''}"></i>`).join('');
    let newly = false;
    res.forEach((v, k) => { if (v && !rec.xo[k]) { rec.xo[k] = 1; rec.got[k] = true; newly = true; if (!quiet && !X) { sessionXP += XP_OBJ; S.addXP(XP_OBJ, U.$$('.u-obj li', main)[k], 'objectif'); } } else if (v) rec.got[k] = true; });
    if (newly && !quiet) { U.sfx.obj(); const hd = $('.u-zhud'); if (hd && !hd.hidden) { hd.classList.remove('ping'); void hd.offsetWidth; hd.classList.add('ping'); } }
    if (n === tot && tot && !wasAll) { wasAll = true; if (!quiet || !rec.done) complete(quiet); }
    if (n < tot) wasAll = false;
    S.save();
  }
  function complete(quiet) {
    if (X) return;
    const first = !rec.xp; rec.done = true;
    if (first) { rec.xp = true; sessionXP += XP_DONE; S.addXP(XP_DONE, $('.u-mobj'), 'mission'); }
    S.unlock('mission1');
    const nDone = Object.values(P.labs).filter(x => x && x.done).length; if (nDone >= 10) S.unlock('mission10');
    if (!rec.hints && !rec.sol) S.unlock('nohint');
    const a = (CO.missionAch || {})[lab.id]; if (a) S.unlock(a);
    S.save(true);
    if (quiet) return;
    U.sfx.win(); setTimeout(() => U.confetti(30, hue), 300);
    const mins = Math.max(1, Math.round((Date.now() - sessionT0) / 60000));
    const ov = document.createElement('div'); ov.className = 'u-mdone'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Mission accomplie');
    ov.innerHTML = `<div class="u-mdone-c"><div class="u-vic-mon sm" aria-hidden="true"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="92" class="u-vic-bg"/><circle cx="110" cy="110" r="92" class="u-vic-ring" pathLength="1"/><path d="M70 112l26 26 54-58" class="u-vic-pulse" pathLength="1"/></svg></div>
      <p class="u-vic-k">Mission accomplie</p><h2>${esc(lab.title)}</h2><p class="mut">Tous les objectifs sont validés par le simulateur.</p>
      <div class="u-vic-stats"><div><b class="u-num">${lab.objectives.length}/${lab.objectives.length}</b><span>objectifs</span></div>${rns.length ? `<div><b class="u-num">${rec.cmds || 0}</b><span>commandes</span></div>` : `<div><b class="u-num">${rec.hints || 0}</b><span>indices utilisés</span></div>`}<div><b class="u-num">${mins} min</b><span>cette session</span></div><div><b class="u-num">+${sessionXP}</b><span>XP gagnés</span></div></div>
      <div class="u-vic-act"><button type="button" class="btn big ghost" data-stay>Rester dans la mission</button><a class="btn big go" href="${backHref}">${ret ? 'Continuer le chapitre' : 'Retour au cours'}${U.icon('arrow')}</a></div></div>`;
    main.appendChild(ov);
    ov.addEventListener('click', e => { if (e.target.closest('[data-stay]') || e.target === ov) { ov.remove(); } });
    setTimeout(() => { const b = U.$('.go', ov); b && b.focus(); }, 500);
  }
  let snapT = 0;
  // rec.t : dernière activité sur cette mission ; S.trimLabs() ne garde que les sauvegardes d'état les plus récentes.
  const keep = () => { rec.t = Date.now(); S.trimLabs(); };
  function snap() { if (!(E.snapshot && E.restore)) { keep(); S.save(); return; } clearTimeout(snapT); snapT = setTimeout(() => { try { rec.snap = E.snapshot(L); } catch (e) { console.warn('[uptime] snapshot', e); } keep(); S.save(); }, 250); }
  const flushSnap = () => { if (E.snapshot && E.restore) { clearTimeout(snapT); try { rec.snap = E.snapshot(L); } catch (e) { /* rien */ } } keep(); S.save(true); };
  U.onLeave(flushSnap);
  // Rechargement, fermeture ou onglet masqué juste après une commande : ne pas perdre le dernier état. En capture sur la fenêtre,
  // pour qu'il soit pris avant l'enregistrement de la progression, qui écoute les mêmes événements (app/account.js, app/store.js).
  U.listen(G, 'pagehide', flushSnap, true);
  U.listen(G, 'visibilitychange', () => { if (document.visibilityState === 'hidden') flushSnap(); }, true);
  function after() { Object.values(terms).forEach(t => t.flush()); drawTopo(); wm.tabs(); check(); }

  // ---------------------------------------------------------- indices et solution
  function hints() {
    const H = exam ? [] : lab.hints || [];
    $('.u-hintsec').hidden = !H.length;
    $('.u-hints').innerHTML = H.slice(0, rec.hints).map((h, k) => `<div class="u-hint"><small>Indice ${k + 1}</small><div>${h}</div></div>`).join('') + (rec.hints < H.length ? `<button type="button" class="btn ghost sm u-hintb">${U.icon('bulb')}${rec.hints ? 'Indice suivant' : 'Afficher un indice'}<span class="mut">${rec.hints + 1}/${H.length}</span></button>` : ''); U.typo($('.u-hints'));
  }
  function solution() {
    const sec = $('.u-solsec'); const hasT = lab.solution && Object.keys(lab.solution).length, hasS = (lab.solutionSteps || []).length;
    if (exam || (!hasT && !hasS)) { sec.hidden = true; return; }
    const order = lab.solOrder || (hasT ? Object.keys(lab.solution) : []);
    sec.innerHTML = `<details class="u-sol" ${rec.solOpen ? 'open' : ''}><summary>${U.icon('key')}<span>Solution complète</span></summary>
      ${hasS ? `<ol class="u-solsteps">${lab.solutionSteps.map(s => `<li>${s}</li>`).join('')}</ol>${lab.solve ? `<button type="button" class="btn sm u-apply">${U.icon('check')}Appliquer la solution</button>` : ''}` : ''}
      ${hasT ? `${order.map(r => `<div class="u-solr"><b>${esc(r)}</b><pre class="cfgx">${esc(lab.solution[r])}</pre></div>`).join('')}<button type="button" class="btn sm u-replay">${U.icon('play')}Rejouer la solution dans les terminaux</button>` : ''}</details>`;
    U.$('details', sec).addEventListener('toggle', e => { rec.solOpen = e.target.open; if (e.target.open) { rec.sol = true; } S.save(); });
  }
  let replaying = false;
  async function replay() {
    if (replaying) return; replaying = true; rec.sol = true; const btn = $('.u-replay'); if (btn) btn.disabled = true;
    const order = lab.solOrder || Object.keys(lab.solution);
    for (const r of order) {
      if (!terms[r] || !main.isConnected) continue;
      wm.show('t:' + r);
      for (const l of String(lab.solution[r]).split('\n')) {
        if (!main.isConnected) break;
        if (!U.reduced()) { terms[r].type(l); await new Promise(f => setTimeout(f, 70)); }
        terms[r].type(''); terms[r].run(l);
      }
    }
    replaying = false; if (btn) btn.disabled = false; after();
  }
  side.addEventListener('click', async e => {
    if (e.target.closest('.u-hintb')) { rec.hints++; S.save(); U.sfx.tap(); hints(); const hs = U.$$('.u-hint', side); hs[hs.length - 1].classList.add('new'); return; }
    if (e.target.closest('.u-replay')) { replay(); return; }
    if (e.target.closest('.u-apply')) { rec.sol = true; try { lab.solve(L, E.api); } catch (er) { console.error(er); } consoles.forEach(b => b.reload()); after(); snap(); U.sfx.ok(); return; }
  });

  // ---------------------------------------------------------- en-tête
  const openSide = v => { main.querySelector('.u-mission').classList.toggle('side-open', v); $('.u-mscrim').hidden = !v; };
  $('.u-mbrief').addEventListener('click', () => openSide(!main.querySelector('.u-mission').classList.contains('side-open')));
  $('.u-mobj').addEventListener('click', () => { if (innerWidth < 1000) openSide(true); else { const o = $('.u-obj'); o.scrollIntoView({ behavior: U.reduced() ? 'auto' : 'smooth', block: 'center' }); o.classList.remove('flash'); void o.offsetWidth; o.classList.add('flash'); } });
  $('.u-mscrim').addEventListener('click', () => openSide(false));
  side.addEventListener('click', e => { if (e.target.closest('.u-mside-x,.u-mside-go')) { openSide(false); const w = wm.W[wm.current()]; if (w && w.focus) setTimeout(() => w.focus(), 250); } });
  $('.u-mreset').addEventListener('click', async () => {
    const ok = await U.dialog({ title: X ? 'Réinitialiser la section ?' : 'Réinitialiser la mission ?', body: 'Les équipements reviennent à leur état de départ et ton journal de commandes est effacé.' + (exam ? ' Le chronomètre continue.' : X ? '' : ' Tes XP et la réussite déjà obtenue sont conservés.'), ok: 'Réinitialiser', danger: true });
    if (!ok) return;
    if (X) { X.reset(); U.route(); return; }
    const keep = { got: [], xo: rec.xo, done: rec.done, xp: rec.xp, hints: 0, j: [], snap: null, t0: Date.now() };
    P.labs[cid + ':' + lab.id] = keep; S.save(true); U.route();
  });
  U.listen(document, 'keydown', e => { if (e.key === 'Escape' && main.querySelector('.u-mission.side-open')) { openSide(false); e.preventDefault(); } });

  // ---------------------------------------------------------- grand écran (zen) : la fenêtre de travail prend tout l'écran
  // Panneau d'objectifs ancré à droite de la fenêtre de travail (jamais par-dessus) ; replié, il devient une colonne étroite avec le compteur
  const mroot = main.querySelector('.u-mission'), hud = $('.u-zhud'); let zenFs = false, hudMin = null;
  function setHudMin(m) { hud.classList.toggle('min', m); U.$('.u-zh-t', hud).setAttribute('aria-expanded', String(!m)); }
  function zen(on) {
    mroot.classList.toggle('zen', on); hud.hidden = !on; openSide(false);
    if (on) setHudMin(hudMin != null ? hudMin : innerWidth < 640); // petit écran : panneau replié au départ, il s'ouvre d'un tap
    consoles.forEach(b => b.syncMax && b.syncMax(on));
    $('.u-mzen').innerHTML = `${U.icon(on ? 'shrink' : 'expand')}<span>${on ? 'Quitter le grand écran' : 'Grand écran'}</span>`; $('.u-mzen').setAttribute('aria-label', on ? 'Quitter le grand écran' : 'Grand écran');
    if (on) { zenFs = false; if (!U.fs.el()) U.fs.enter().then(() => { zenFs = true; }, () => { /* repli : grand écran dans la page */ }); }
    else if (zenFs && U.fs.el()) { zenFs = false; U.fs.exit(); }
    try { wm.layout(); } catch (e) { /* rien */ }
    setTimeout(() => { const w = wm.W[wm.current()]; if (w && w.focus) w.focus(); }, 60);
  }
  $('.u-mzen').addEventListener('click', () => { U.sfx.tap(); zen(!mroot.classList.contains('zen')); });
  hud.addEventListener('click', e => {
    if (e.target.closest('.u-zh-t')) { hudMin = !hud.classList.contains('min'); setHudMin(hudMin); U.sfx.tap(); try { wm.layout(); } catch (er) { /* rien */ } return; }
    const b = e.target.closest('[data-zh]'); if (!b) return;
    if (b.dataset.zh === 'exit') zen(false); else { const o = !mroot.classList.contains('side-open'); openSide(o); if (o) setTimeout(() => { const x = $('.u-mside-x'); x && x.focus({ preventScroll: true }); }, 60); }
  });
  const onFs = () => { if (zenFs && !U.fs.el() && mroot.classList.contains('zen')) { zenFs = false; zen(false); } };
  U.listen(document, 'fullscreenchange', onFs); U.listen(document, 'webkitfullscreenchange', onFs);
  U.listen(document, 'keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && mroot.classList.contains('zen') && !e.target.closest('input,textarea,select,.u-term')) zen(false); });
  U.onLeave(() => { if (zenFs && U.fs.el()) U.fs.exit(); });

  hints(); solution(); if (exam) tasks();
  if (innerWidth < 1000 && !rec.seen) { rec.seen = 1; S.save(); setTimeout(() => openSide(true), 250); }
  wasAll = false; check(true);
  if (rec.done && !X) wasAll = lab.objectives.every(o => { try { return !!o.c(L, E.api); } catch (er) { return false; } });
  U.every(4000, () => { if (!main.isConnected) return; Object.values(terms).forEach(t => t.flush()); drawTopo(); wm.tabs(); check(); });
  // Hook optionnel ENGINE.tick(L, ms) : le temps simulé avance ; puis réévaluation des objectifs (et sauvegarde si l'état a changé)
  if (typeof E.tick === 'function') {
    let last = Date.now();
    U.every(1000, () => { if (!main.isConnected || document.hidden) { last = Date.now(); return; } const now = Date.now(), ms = Math.min(now - last, 5000); last = now; let r; try { r = E.tick(L, ms); } catch (e) { console.warn('[uptime] tick', e); return; } if (r === false) return; Object.values(terms).forEach(t => t.flush()); if (r === true) { drawTopo(); wm.tabs(); snap(); } check(); });
  }
  // focus initial sur le terminal visible
  setTimeout(() => { const cur = wm.current(); const w = wm.W[cur]; if (w && w.focus) w.focus(); }, 50);
}
})(window);

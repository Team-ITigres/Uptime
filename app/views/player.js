/* Uptime — lecteur de chapitre : une scène par écran (say, quiz, game, explore, mission, recap),
   navigation clavier, plan en tiroir, XP flottants, combos, écran de victoire. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
const XP = { say: 10, recap: 10, quiz: 15, try: 5, game: 20, explore: 20, chapter: 30 };

// Illustrations héritées de la V1 (scènes say avec art)
function starfield(n, w, h, seed = 7) { let s = seed, out = ''; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280; for (let i = 0; i < n; i++) out += `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(r() * 1.4 + .3).toFixed(2)}" class="star" style="animation-delay:${(r() * 6).toFixed(1)}s"/>`; return out; }
const ART = {
  dark: RT => `<svg viewBox="0 0 600 180" class="art" aria-hidden="true">${starfield(60, 600, 180, 3)}${[[80, 90], [200, 50], [210, 140], [340, 80], [450, 130], [530, 60]].map(([x, y], i) => `<g class="${i === 3 ? 'blink' : 'dimg'}">${RT(x, y, 16)}</g>`).join('')}</svg>`,
  table: () => `<div class="rtable"><div class="rth"><span>Destination</span><span>Prochain saut</span><span>Interface</span></div><div><span>10.1.0.0/24</span><span>connecté</span><span>Gi0/0</span></div><div><span>10.6.0.0/24</span><span>10.0.12.2</span><span>Gi0/1</span></div><div><span>0.0.0.0/0</span><span>10.0.13.3</span><span>Gi0/2</span></div></div>`,
};
U.ART = ART;

U.views.player = (main, r) => U.ui.withCourse(main, r.cid, reg => {
  const ch = reg.chapters.find(c => c.id === r.chid);
  if (!ch) { main.innerHTML = `<div class="u-page"><div class="u-empty"><h3>Ce chapitre est introuvable.</h3><a class="btn" href="#c-${r.cid}">Retour au cours</a></div></div>`; return; }
  const lk = U.model.chLock(r.cid, ch.id); if (lk && !U.store.chDone(r.cid, ch.id)) { U.ui.lockPage(main, r.cid, 'Le chapitre « ' + ch.title + ' »', lk); return; }
  play(main, r.cid, reg, ch);
});

function play(main, cid, reg, ch) {
  const S = U.store, P = S.P, c = M.course(cid), hue = M.hue(cid), CH = reg.chapters, idx = CH.indexOf(ch);
  const st = S.chRec(cid, ch.id); st.done ||= {};
  const N = ch.scenes.length;
  let i = st.fin && st.i >= N - 1 ? 0 : U.clamp(st.i || 0, 0, N - 1);
  const ret = P.ret; if (ret && ret.h === `p-${cid}-${ch.id}` && ret.i != null) { i = U.clamp(ret.i, 0, N - 1); P.ret = null; }
  const run = { xp: 0, ok: 0, tot: 0, combo: 0, best: 0, wrong: false, t0: Date.now() };
  let solved = false, dir = 1, sceneClean = [];
  const cleanScene = () => { sceneClean.forEach(f => { try { f(); } catch (e) { /* rien */ } }); sceneClean = []; };
  U.onLeave(cleanScene);

  main.innerHTML = `<div class="u-player u-h" style="--h:${hue}">
    <header class="u-phd">
      <a class="u-iconbtn" href="#c-${cid}" aria-label="Quitter le chapitre">${U.icon('close')}</a>
      <button type="button" class="u-iconbtn u-tocb" aria-label="Plan du chapitre" aria-expanded="false">${U.icon('list')}</button>
      <div class="u-phd-t"><small>${esc(c.title)} · ${esc(ch.name)}</small><b>${esc(ch.title)}</b></div>
      <div class="u-segs" role="group" aria-label="Écrans du chapitre"></div>
      <span class="u-combo" hidden aria-live="polite"></span>
      <span class="u-runxp" title="XP gagnés dans ce chapitre">${U.icon('bolt')}<b class="u-num">0</b></span>
      ${U.fsBtn()}
    </header>
    <div class="u-stage"><div class="u-scene"></div></div>
    <footer class="u-pfoot"><div class="u-pfb" aria-live="polite"></div><div class="u-pact">
      <button type="button" class="btn ghost icon u-prev" aria-label="Écran précédent">${U.icon('left')}</button>
      <button type="button" class="lnk u-skip" hidden>Passer pour l'instant</button>
      <button type="button" class="btn big go u-cont" disabled><span>Continuer</span><kbd>Entrée</kbd></button></div></footer>
    <div class="u-tocscrim" hidden></div><aside class="u-toc" aria-label="Plan du chapitre" hidden><div class="u-toc-h"><b>${esc(ch.title)}</b><button type="button" class="u-iconbtn u-tocx" aria-label="Fermer le plan">${U.icon('close')}</button></div><ol></ol></aside>
  </div>`;
  const $ = s => U.$(s, main);
  const stage = $('.u-stage'), scene = $('.u-scene'), cont = $('.u-cont'), pfb = $('.u-pfb'), skip = $('.u-skip'), prev = $('.u-prev'), toc = $('.u-toc');

  const title = s => s.k === 'quiz' ? U.strip(s.q) : s.k === 'recap' ? 'L\'essentiel' : U.strip(s.t || '');
  // Compte administrateur (U.dev) : tous les écrans du chapitre sont accessibles depuis la barre du haut et le sommaire,
  // même sans avoir répondu au quiz en cours.
  const reachable = k => U.dev || k <= (st.max || 0) || !!st.fin || !!st.done[k - 1];
  const segs = () => {
    $('.u-segs').innerHTML = ch.scenes.map((s, k) => `<button type="button" class="${st.done[k] ? 'd' : ''} ${k === i ? 'on' : ''} ${s.k === 'mission' || s.k === 'explore' ? 'm' : ''}" data-k="${k}" ${reachable(k) ? '' : 'disabled'} aria-label="Écran ${k + 1} : ${esc(title(s))}" ${k === i ? 'aria-current="step"' : ''}></button>`).join('');
    U.$('ol', toc).innerHTML = ch.scenes.map((s, k) => { const K = U.ui.SCENE[s.k] || ['Écran', 'say']; return `<li><button type="button" data-k="${k}" class="${k === i ? 'on' : ''} ${st.done[k] ? 'd' : ''}" ${reachable(k) ? '' : 'disabled'}><span class="u-toc-ic">${U.icon(st.done[k] ? 'check' : K[1])}</span><span><small>${K[0]}</small>${esc(title(s))}</span></button></li>`; }).join('');
    U.typo(toc);
  };
  const setSolved = (v = true) => { solved = v; cont.disabled = !v; cont.classList.toggle('ready', v); };
  const feedback = (ok, html) => { pfb.className = 'u-pfb show ' + (ok === true ? 'ok' : ok === false ? 'no' : ''); pfb.innerHTML = html ? `<span class="u-pfb-ic">${U.icon(ok === false ? 'close' : ok === true ? 'check' : 'bulb')}</span><div>${html}</div>` : ''; };
  const gain = (n, at, label) => { if (!n) return; run.xp += n; S.addXP(n, at || cont, label); const b = $('.u-runxp b'); b.textContent = run.xp; b.parentElement.classList.remove('bump'); void b.offsetWidth; b.parentElement.classList.add('bump'); };
  const comboShow = () => { const e = $('.u-combo'); if (run.combo >= 2) { e.hidden = false; e.innerHTML = `${U.icon('flame')}×${run.combo}`; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } else e.hidden = true; if (run.combo >= 5) S.unlock('combo5'); if (run.combo >= 10) S.unlock('combo10'); };
  const markLast = () => { P.last = { kind: 'p', cid, chid: ch.id, t: Date.now() }; };

  function show() {
    cleanScene();
    const s = ch.scenes[i]; st.i = i; st.max = Math.max(st.max || 0, i); markLast(); S.save();
    segs(); setSolved(false); feedback(null, ''); skip.hidden = true; prev.disabled = i === 0;
    U.$('span', cont).textContent = i === N - 1 ? 'Terminer le chapitre' : 'Continuer';
    stage.className = 'u-stage k-' + s.k;
    scene.className = 'u-scene ' + (U.reduced() ? '' : dir > 0 ? 'in-r' : 'in-l');
    stage.scrollTop = 0; G.scrollTo(0, 0);
    const R = SCENES[s.k] || SCENES.say;
    try { R(s); } catch (e) { console.error(e); scene.innerHTML = `<div class="u-empty"><h3>Cet écran n'a pas pu s'afficher.</h3><p>${esc(e.message)}</p></div>`; setSolved(); }
    const h = U.$('h2', scene); if (h) { h.setAttribute('tabindex', '-1'); }
    U.typo(scene);
  }
  const chip = (ic, t, cls = '') => `<span class="u-kind ${cls}">${U.icon(ic)}${t}</span>`;

  const SCENES = {
    say(s) {
      scene.innerHTML = `<h2>${s.t}</h2><div class="prose">${s.b || ''}</div>${s.art && ART[s.art] ? ART[s.art](U.BASE.rt) : ''}`;
      setSolved();
    },
    recap(s) {
      const cards = ch.cards || [];
      scene.innerHTML = `${chip('recap', 'Récap')}<h2>${esc(ch.title)} : l'essentiel</h2><ul class="u-recap">${(s.pts || []).map((p, k) => `<li style="--d:${k * 70}ms"><i>${U.icon('check')}</i><span>${p}</span></li>`).join('')}</ul>
        ${cards.length ? `<div class="u-newcards"><div><h3>${U.plural(cards.length, 'carte rejoint', 'cartes rejoignent')} ta mémoire</h3><p class="mut">Elles reviendront demain, puis après 2, 4, 8, 16 et 32 jours si tu les sais : la répétition espacée, juste avant l'oubli.</p></div><div class="u-mcs">${cards.slice(0, 6).map((k, n) => `<span style="--r:${(n % 2 ? 1.2 : -1) * (1 + n % 3 * .4)}deg">${esc(k[0])}</span>`).join('')}</div></div>` : ''}`;
      setSolved();
    },
    quiz(s) {
      const was = !!st.done[i];
      // Ordre d'affichage mélangé à chaque passage (la bonne réponse n'est plus à une place fixe) ; data-k garde
      // l'index d'origine. Pas de mélange si une proposition renvoie aux autres (« les deux », « aucune des… »).
      const ord = s.o.map((_, k) => k);
      if (!s.o.some(o => /toutes (les|ces) (réponses|propositions)|aucune des|les deux|les trois|ci-dessus|précédentes?/i.test(U.strip(o))))
        for (let n = ord.length - 1; n > 0; n--) { const r = Math.floor(Math.random() * (n + 1)); [ord[n], ord[r]] = [ord[r], ord[n]]; }
      scene.innerHTML = `${s.try ? chip('sparkle', 'Intuition · aucune pénalité, fais un pari', 'amb') : chip('quiz', 'Question')}<h2>${s.q}</h2><div class="u-opts" role="group">${ord.map((k, n) => `<button type="button" class="u-opt" data-k="${k}"><kbd>${n + 1}</kbd><span>${s.o[k]}</span><i class="u-opt-m"></i></button>`).join('')}</div>`;
      const pick = k => {
        if (solved) return; const ok = k === s.a;
        U.$$('.u-opt', scene).forEach(b => { const j = +b.dataset.k; b.disabled = true; if (j === s.a) b.classList.add('right'); else if (j === k) b.classList.add('wrong'); });
        if (!s.try) { run.tot++; P.stats.quizN++; if (ok) { run.ok++; P.stats.quizOk++; } else run.wrong = true; }
        if (ok) { run.combo++; run.best = Math.max(run.best, run.combo); run.combo >= 3 ? U.sfx.combo(run.combo) : U.sfx.ok(); } else { if (!s.try) run.combo = 0; U.sfx.no(); }
        comboShow();
        feedback(ok, `<b>${ok ? ['Exact.', 'Bien vu.', 'Parfait.', 'C\'est ça.'][run.ok % 4] : s.try ? 'Bon pari, mais non.' : 'Pas tout à fait.'}</b> ${s.e || ''}`);
        if (!was) { const x = ok ? (s.try ? XP.try + 5 : XP.quiz + Math.min(run.combo, 5) * 2) : s.try ? XP.try : 0; gain(x, U.$(`.u-opt[data-k="${k}"]`, scene)); st.done[i] = 1; S.save(); } // une seule fois, même en revenant en arrière
        setSolved(); cont.focus({ preventScroll: true });
      };
      // .u-scene est réutilisé d'un écran à l'autre : retirer l'écouteur en quittant l'écran (sinon le quiz suivant
      // serait aussi corrigé par celui-ci, avec la mauvaise réponse et la mauvaise explication)
      const oc = e => { const b = e.target.closest('.u-opt'); if (b && !b.disabled) pick(+b.dataset.k); };
      scene.addEventListener('click', oc); sceneClean.push(() => scene.removeEventListener('click', oc));
      const kh = e => { const n = U.digit(e); if (n && n <= s.o.length && !typing(e)) { e.preventDefault(); pick(ord[n - 1]); } };
      document.addEventListener('keydown', kh); sceneClean.push(() => document.removeEventListener('keydown', kh));
    },
    game(s) {
      const was = !!st.done[i]; let got = false;
      scene.innerHTML = `${chip('game', 'Mini-jeu')}<h2>${s.t}</h2>${s.b ? `<p class="u-intro">${s.b}</p>` : ''}<div class="gbox"></div>`;
      const box = U.$('.gbox', scene), fn = reg.games && reg.games[s.g];
      if (typeof fn !== 'function') { box.innerHTML = `<div class="u-empty"><p>Le jeu « ${esc(s.g)} » est introuvable.</p></div>`; setSolved(); return; }
      try {
        fn(box, s.opts || {}, () => { if (got || !box.isConnected) return; got = true; U.sfx.win(); feedback(true, '<b>Objectif atteint.</b> Continue quand tu veux, ou joue encore un peu.'); if (!was) { gain(XP.game, box); st.done[i] = 1; S.save(); } setSolved(); });
      } catch (e) { console.error(e); box.innerHTML = '<div class="u-empty"><p>Ce jeu n\'a pas pu se charger.</p></div>'; setSolved(); }
      if (was) setSolved();
    },
    explore(s) {
      const was = !!st.done[i]; let got = false;
      const lab = (reg.labs || []).find(l => l.id === s.lab), E = reg.engine;
      scene.innerHTML = `${chip('explore', 'Exploration')}<h2>${s.t}</h2>${s.b ? `<p class="u-intro">${s.b}</p>` : ''}
        <div class="u-goal" role="status"><span class="u-goal-ic">${U.icon('target')}</span><div><small>Ta consigne</small><b>${(s.goal && s.goal.t) || 'Explore la console.'}</b></div><span class="u-goal-st">À faire</span><button type="button" class="btn sm ghost u-goal-x">${U.icon('shrink')}<span>Quitter le grand écran</span></button></div><div class="u-exmount"></div>`;
      { const wrap = document.createElement('div'); wrap.className = 'u-exwrap'; const gEl = U.$('.u-goal', scene); gEl.parentNode.insertBefore(wrap, gEl); wrap.appendChild(gEl); wrap.appendChild(U.$('.u-exmount', scene)); }
      const mount = U.$('.u-exmount', scene);
      if (!lab || !E || typeof E.consoles !== 'function') { mount.innerHTML = '<div class="u-empty"><p>La console de cette exploration est indisponible.</p></div>'; setSolved(); return; }
      let L; try { L = E.createLab(lab); } catch (e) { console.error(e); mount.innerHTML = '<div class="u-empty"><p>La console n\'a pas pu démarrer.</p></div>'; setSolved(); return; }
      const defs = E.consoles(L) || []; const def = defs.find(d => d.id === s.console) || defs[0];
      if (!def) { mount.innerHTML = '<div class="u-empty"><p>Console introuvable.</p></div>'; setSolved(); return; }
      const check = () => {
        if (got) return; let ok = false; try { ok = !!(s.goal && s.goal.c && s.goal.c(L, E.api)); } catch (e) { ok = false; }
        if (ok) { got = true; U.sfx.obj(); const g = U.$('.u-goal', scene); g.classList.add('y'); U.$('.u-goal-st', g).innerHTML = `${U.icon('check')}Réussi`; feedback(true, '<b>Consigne remplie.</b> Tu peux continuer, ou explorer encore la console.'); if (!was) { gain(XP.explore, g); P.stats.explore++; S.unlock('explore'); st.done[i] = 1; S.save(); } setSolved(); }
      };
      let exFs = false; const wrap = U.$('.u-exwrap', scene);
      const exMax = on => { wrap.classList.toggle('max', on); bf.syncMax(on); if (on && !U.fs.el()) U.fs.enter().then(() => { exFs = true; }, () => {}); else if (!on && exFs) { exFs = false; U.fs.exit(); } };
      const bf = U.wm.browser(mount, def, { L, api: E.api, onChange: check, onMax: on => exMax(on) });
      U.$('.u-goal-x', scene).addEventListener('click', () => exMax(false));
      const exFsOff = () => { if (exFs && !U.fs.el() && wrap.classList.contains('max')) { exFs = false; exMax(false); } };
      const exEsc = e => { if (e.key === 'Escape' && wrap.classList.contains('max') && !U.fs.el()) exMax(false); };
      document.addEventListener('fullscreenchange', exFsOff); document.addEventListener('webkitfullscreenchange', exFsOff); document.addEventListener('keydown', exEsc);
      sceneClean.push(() => { document.removeEventListener('fullscreenchange', exFsOff); document.removeEventListener('webkitfullscreenchange', exFsOff); document.removeEventListener('keydown', exEsc); if (exFs && U.fs.el()) U.fs.exit(); });
      sceneClean.push(() => bf.destroy());
      if (typeof E.tick === 'function') { let last = Date.now(); const tk = setInterval(() => { if (!mount.isConnected || document.hidden) { last = Date.now(); return; } const now = Date.now(); let r; try { r = E.tick(L, Math.min(now - last, 5000)); } catch (e) { r = false; } last = now; if (r !== false) check(); }, 1000); sceneClean.push(() => clearInterval(tk)); }
      if (was) { setSolved(); }
      check();
    },
    mission(s) {
      const lab = (reg.labs || []).find(l => l.id === s.lab);
      if (!lab) { scene.innerHTML = `<h2>${s.t || 'Mission'}</h2><div class="u-empty"><p>Cette mission est introuvable.</p></div>`; setSolved(); return; }
      const rec = S.labPeek(cid, lab.id) || {}; const nObj = (lab.objectives || []).length, got = (rec.got || []).filter(Boolean).length;
      const kinds = [Object.keys(lab.routers || {}).length ? `${U.plural(Object.keys(lab.routers).length, 'terminal', 'terminaux')}` : '', reg.engine && reg.engine.consoles ? 'console' : ''].filter(Boolean);
      scene.innerHTML = `${chip('mission', `Mission ${lab.n} · ${esc(lab.level)} · ${lab.mins} min`, 'mis')}<h2>${s.t || esc(lab.title)}</h2>${s.b ? `<p class="u-intro">${s.b}</p>` : ''}
        <div class="u-mcard ${rec.done ? 'y' : ''}"><div class="u-mcard-l"><span class="u-mcard-ic">${U.icon(rec.done ? 'check' : 'terminal')}</span><div><b>${esc(lab.title)}</b><small>${nObj} objectifs${kinds.length ? ' · ' + kinds.join(', ') : ''}${got && !rec.done ? ` · ${got} déjà atteint${got > 1 ? 's' : ''}` : ''}</small></div></div>
          <ul class="u-mcard-obj">${(lab.objectives || []).map((o, k) => `<li class="${rec.got && rec.got[k] ? 'y' : ''}"><i>${U.icon('check')}</i>${esc(o.t)}</li>`).join('')}</ul>
          <button type="button" class="btn big ${rec.done ? 'ghost' : 'go'} u-mopen">${U.icon(rec.done ? 'reset' : 'play')}${rec.done ? 'Rouvrir la mission' : got || (rec.j || []).length ? 'Reprendre la mission' : 'Ouvrir la mission'}</button></div>`;
      const mlk = !rec.done && M.labLock(cid, lab.id);
      if (mlk) { const b = U.$('.u-mopen', scene); b.disabled = true; b.classList.remove('go'); b.classList.add('ghost'); b.innerHTML = `${U.icon('lock')}Verrouillée`; b.insertAdjacentHTML('afterend', `<p class="u-note">${U.icon('lock')}<span>${esc(M.lockText(cid, mlk))}</span></p>`); }
      U.$('.u-mopen', scene).addEventListener('click', () => { if (mlk) return; P.ret = { h: `p-${cid}-${ch.id}`, i }; S.save(true); U.sfx.next(); location.hash = `m-${cid}-${lab.id}`; });
      if (rec.done) { feedback(true, '<b>Mission réussie.</b> Tous les objectifs ont été validés par le simulateur.'); setSolved(); }
      else { skip.hidden = false; skip.onclick = () => { feedback(null, 'Mission mise de côté : tu la retrouveras sur la page du cours et dans ton plan du jour.'); skip.hidden = true; setSolved(); }; }
    },
  };

  const next = () => {
    if (!solved) return;
    const s = ch.scenes[i];
    if (!st.done[i]) { st.done[i] = 1; if (s.k === 'say' || s.k === 'recap') gain(XP[s.k], cont); }
    S.save();
    if (i < N - 1) { dir = 1; i++; U.sfx.next(); show(); }
    else finish();
  };
  const back = () => { if (i > 0) { dir = -1; i--; U.sfx.tap(); show(); } };
  cont.addEventListener('click', next);
  prev.addEventListener('click', back);
  const jump = k => { if (!reachable(k) || k === i) return; dir = k > i ? 1 : -1; i = k; closeToc(); show(); };
  $('.u-segs').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b && !b.disabled) jump(+b.dataset.k); });
  U.$('ol', toc).addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b && !b.disabled) jump(+b.dataset.k); });
  const scrim = $('.u-tocscrim'); scrim.addEventListener('click', () => closeToc());
  const openToc = () => { toc.hidden = false; scrim.hidden = false; requestAnimationFrame(() => toc.classList.add('open')); $('.u-tocb').setAttribute('aria-expanded', 'true'); const b = U.$('button.on', toc) || U.$('.u-tocx', toc); b.focus(); };
  const closeToc = () => { scrim.hidden = true; toc.classList.remove('open'); $('.u-tocb').setAttribute('aria-expanded', 'false'); setTimeout(() => { toc.hidden = true; }, U.reduced() ? 0 : 220); };
  $('.u-tocb').addEventListener('click', () => toc.hidden ? openToc() : closeToc());
  U.$('.u-tocx', toc).addEventListener('click', closeToc);

  const typing = e => !!e.target.closest('input,textarea,select,[contenteditable=true]');
  U.listen(document, 'keydown', e => {
    if (document.querySelector('.u-modal') || U.$('.u-victory', main)) return;
    if (e.key === 'Escape' && !toc.hidden) { closeToc(); return; }
    if (typing(e) || e.altKey || e.ctrlKey || e.metaKey) return;
    const inGame = e.target.closest('.gbox,.u-bf');
    if (e.key === 'Enter' && !cont.disabled && !inGame && !e.target.closest('button,a,[role=button],summary')) { e.preventDefault(); next(); }
    else if (e.key === 'ArrowRight' && !inGame && !cont.disabled) { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' && !inGame) { e.preventDefault(); back(); }
  });

  function finish() {
    cleanScene();
    const first = !st.fin; st.fin = st.fin || Date.now(); st.i = 0;
    S.unlockCards(cid, ch); U.emit('cards');
    if (first) gain(XP.chapter, null);
    P.last = null; const nx = CH[idx + 1]; if (nx) P.last = { kind: 'p', cid, chid: nx.id, t: Date.now() };
    S.save(true);
    S.unlock('first');
    if (run.tot && !run.wrong) S.unlock('perfect');
    const courseDone = M.courseDone(cid); if (courseDone) S.unlock('course1');
    if (U.catalog.courses.filter(x => x.phase === 'p0' && x.status === 'ready').every(x => M.courseDone(x.id))) S.unlock('phase0');
    U.sfx.win(); setTimeout(() => U.confetti(42, hue), 450);
    const acc = run.tot ? Math.round(run.ok / run.tot * 100) + ' %' : '—';
    main.innerHTML = `<div class="u-victory u-h" style="--h:${hue}">
      <div class="u-vic-mon" aria-hidden="true"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="92" class="u-vic-bg"/><circle cx="110" cy="110" r="92" class="u-vic-ring" pathLength="1"/><path d="M58 112h26l10-28 18 54 12-34h38" class="u-vic-pulse" pathLength="1"/></svg><span class="u-vic-st"><b>UP</b></span></div>
      <p class="u-vic-k">${courseDone && first ? 'Cours terminé' : 'Chapitre terminé'}</p><h1>${esc(ch.title)}</h1><p class="u-vic-sub">${esc(c.title)} · ${esc(ch.name)}</p>
      <div class="u-vic-tk">${U.ui.ticks(CH.map((x, k) => ({ c: (k === idx ? 'y new' : S.chDone(cid, x.id) ? 'y' : ''), t: x.title })), { h: 26, label: `${M.chDoneCount(cid)} chapitres terminés sur ${CH.length}` })}<small>${M.chDoneCount(cid)} / ${CH.length} chapitres UP</small></div>
      <div class="u-vic-stats"><div><b class="u-num">+${run.xp}</b><span>XP gagnés</span></div><div><b class="u-num">${acc}</b><span>réponses justes</span></div><div><b class="u-num">${(ch.cards || []).length}</b><span>cartes ajoutées</span></div><div><b class="u-num">×${run.best}</b><span>meilleur combo</span></div></div>
      <div class="u-vic-act"><a class="btn big ghost" href="#c-${cid}">Retour au cours</a>${nx ? `<a class="btn big go" href="#p-${cid}-${nx.id}">${esc(nx.name)} : ${esc(nx.title)}${U.icon('arrow')}</a>` : `<a class="btn big go" href="${U.ui.upLink(c)[0]}">${U.ui.upLink(c)[1]}${U.icon('arrow')}</a>`}</div>
      <p class="u-vic-hint mut">${(ch.cards || []).length ? 'Tes nouvelles cartes reviendront demain dans Mémoire.' : ''}</p></div>`;
    const go = U.$('.u-vic-act .go', main); if (go) setTimeout(() => go.focus({ preventScroll: true }), 600);
  }
  show();
}
})(window);

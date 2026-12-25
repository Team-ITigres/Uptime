/* Uptime — examen blanc : accueil (#exam-<id>), examen chronométré (-run), bilan (-bilan), entraînement (-<domaine>).
   Données et calculs : app/exam.js. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, EX = U.exam, esc = U.esc;

// Texte de la banque : simple, avec `code` ; tout le reste est échappé.
const fmt = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const codeBox = q => q.code ? `<div class="u-ex-code"><pre tabindex="0" aria-label="Sortie ou configuration">${esc(q.code.join('\n'))}</pre></div>` : '';
const NUM = ['', 'une', 'deux', 'trois'];
const pickChip = q => EX.need(q) > 1 ? `<span class="u-chip amb">Choisis-en ${NUM[EX.need(q)]}</span>` : '';
const clock = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = n => String(n).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(s % 60)}` : `${p(m)}:${p(s % 60)}`; };
const spent = s => s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
const typing = e => !!e.target.closest('input,textarea,select,[contenteditable=true]');
const domOf = (t, id) => t.domains.find(d => d.id === id);

// Cours à revoir : lien s'il est jouable
const seeHTML = cid => { const c = M.course(cid); if (!c) return ''; return c.status === 'ready' ? `<a class="btn sm soft" href="#c-${cid}">${U.icon('codex')}Revoir : ${esc(c.title)}</a>` : `<span class="u-chip">${U.icon('lock')}Cours bientôt disponible : ${esc(c.title)}</span>`; };
// Propositions corrigées, avec l'explication de chacune
const reviewHTML = (q, ans, ord) => `<ul class="u-opts u-ex-rev">${ord.map(k => { const o = q.o[k], mine = String(ans || '').includes(String(k));
  const tag = o.ok ? (mine ? 'Bonne réponse, choisie' : 'Bonne réponse') : mine ? 'Ta réponse' : '';
  return `<li class="u-opt ${o.ok ? 'right' : mine ? 'wrong' : ''}"><i class="u-ex-mk">${o.ok ? U.icon('check') : mine ? U.icon('close') : ''}</i><div>${tag ? `<small>${tag}</small>` : ''}<b>${fmt(o.t)}</b><p>${fmt(o.why)}</p></div></li>`; }).join('')}</ul>`;

// Repris par le lab blanc (app/views/lab.js)
U.examUI = { fmt, codeBox, pickChip, clock, spent, typing, seeHTML, reviewHTML, optsHTML: (...a) => optsHTML(...a), toggle: (...a) => toggle(...a), paintOpts: (...a) => paintOpts(...a), hint: (...a) => hint(...a), full: q => full(q) };

U.views.exam = (main, r) => {
  const t = M.track(r.tid);
  if (!t || !EX.has(r.tid)) { main.innerHTML = '<div class="u-page"><div class="u-empty"><h3>Cet examen blanc n\'existe pas.</h3><a class="btn" href="#certs">Voir les certifications</a></div></div>'; return; }
  const go = () => {
    if (U.currentRoute() !== r) return;
    if (r.sub === 'run') return run(main, t);
    if (r.sub === 'bilan') return report(main, t);
    if (r.sub && domOf(t, r.sub) && EX.size(t.id, r.sub)) return train(main, t, domOf(t, r.sub));
    home(main, t);
  };
  if (EX.loaded(t.id)) { go(); return; }
  main.innerHTML = `<div class="u-loading"><div>${U.ui.ticks([{}, {}, {}, {}, {}, {}])}<p>Chargement des questions…</p></div></div>`;
  EX.load(t.id).then(ok => {
    if (ok) { go(); return; }
    if (U.currentRoute() !== r) return;
    main.innerHTML = `<div class="u-page"><div class="u-empty"><h3>Les questions n'ont pas pu être chargées.</h3><p>Vérifie ta connexion, puis réessaie.</p><button type="button" class="btn go" data-again>Réessayer</button><a class="lnk" href="#cert-${t.id}">Retour à la certification</a></div></div>`;
    U.$('[data-again]', main).addEventListener('click', () => U.route());
  });
};
const crumb = (t, ...rest) => `<nav class="u-crumb" aria-label="Fil d'Ariane"><a href="#certs">Certifications</a>${U.icon('right')}<a href="#cert-${t.id}">${esc(M.trackName(t))}</a>${rest.map(x => U.icon('right') + x).join('')}</nav>`;
const leaveTo = h => location.replace('#' + h);

// ------------------------------------------------------------ accueil
function home(main, t) {
  EX.settle(t);
  const rec = EX.rec(t.id), run = rec.run, plan = EX.plan(t), left = () => clock((run.end - Date.now()) / 1000);
  const max = EX.max(t), later = t.domains.filter(d => !EX.size(t.id, d.id));
  const trow = d => {
    if (later.includes(d)) return `<li><div class="u-lab soon"><span class="u-lab-n u-num">${esc(d.n)}</span><span class="u-lab-t"><b>${esc(d.name)}</b><small>Questions à venir</small></span></div></li>`;
    const s = EX.trained(t.id, d.id);
    return `<li><a class="u-lab" href="#exam-${t.id}-${d.id}"><span class="u-lab-n u-num">${esc(d.n)}</span><span class="u-lab-t"><b>${esc(d.name)}</b><small>${U.plural(s.n, 'question')} · ${s.seen ? `${s.ok} réussie${s.ok > 1 ? 's' : ''}` : 'pas encore commencé'}</small><span class="u-bar"><i style="width:${(s.ok / s.n * 100).toFixed(1)}%"></i></span></span>${U.icon('arrow')}</a></li>`; };
  const hrow = h => `<li><div class="u-ex-hd"><b>${new Date(h.t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</b><small>${h.ok} / ${h.n} justes · ${h.x ? 'temps écoulé' : spent(h.sec)}</small></div><b class="u-ex-hn u-num">${U.pct(h.ok / h.n)}</b>
    <dl>${t.domains.map(d => { const x = h.d[d.id]; return `<div title="${esc(d.name)}"><dt>${esc(d.n)}</dt><dd class="u-num">${x ? U.pct(x[0] / x[1]) : '—'}</dd></div>`; }).join('')}</dl></li>`;
  main.innerHTML = `<div class="u-page u-road u-xcert u-exh u-h" style="--h:${t.hue}">
    ${crumb(t, '<span>Examen blanc</span>')}
    <header><h1 class="u-h1">Examen blanc ${esc(t.exam.split(' ')[0])}</h1><p class="u-lead">Mesure-toi en conditions d'examen, ou entraîne-toi domaine par domaine avec la correction tout de suite.</p></header>
    <section class="u-card u-ex-start" aria-labelledby="ex-h">
      <div class="u-ex-main"><h2 id="ex-h">${run ? 'Examen en cours' : 'Passer l\'examen blanc'}</h2>
        ${run ? `<p class="u-ex-left"><b class="u-num" data-left>${left()}</b> restantes · ${Object.keys(run.a).length} / ${run.q.length} questions répondues</p>
          <div class="u-ex-act"><a class="btn big go" href="#exam-${t.id}-run">${U.icon('play')}Reprendre l'examen</a><button type="button" class="btn big ghost" data-drop>Abandonner</button></div>`
      : `<div class="u-xfacts"><span class="u-chip">${U.icon('quiz')}${plan.n} questions</span><span class="u-chip">${U.icon('clock')}${plan.min} min</span></div>
          <ul class="u-ex-rules"><li>Aucune correction avant la fin.</li><li>Tu peux passer une question, y revenir et la marquer « à revoir ».</li><li>Le chronomètre continue si tu quittes la page. Tes réponses sont gardées.</li><li>Quand il faut plusieurs réponses, elles doivent toutes être justes.</li></ul>
          <div class="u-ex-act"><button type="button" class="btn big go" data-start>${U.icon('play')}Commencer</button>${rec.last ? `<a class="btn big ghost" href="#exam-${t.id}-bilan">Revoir le dernier bilan</a>` : ''}</div>`}</div>
      <div class="u-ex-split"><h3>Répartition des questions</h3><ul>${t.domains.map(d => `<li><span>${esc(d.name)}</span><b class="u-num">${plan.by[d.id] || 0}</b><span class="u-bar"><i style="width:${((plan.by[d.id] ? d.weight : 0) / Math.max(...t.domains.map(x => x.weight)) * 100).toFixed(1)}%"></i></span></li>`).join('')}</ul></div>
    </section>
    <p class="u-note">${U.icon('bulb')}<span>Questions originales, écrites pour Uptime à partir du programme officiel. Ce ne sont pas des questions du véritable examen.${t.id === 'cissp' ? ` Le vrai examen s'adapte à toi, s'arrête entre 100 et 150 questions et ne permet pas de revenir en arrière. Celui-ci pose toujours ${max} questions et te laisse revenir sur tes réponses.` : ''}${later.length ? ` Banque en cours d'écriture : ${U.plural(later.length, 'domaine n\'a', 'domaines n\'ont')} pas encore de questions, l'examen ne couvre pas tout le programme.` : ''}${plan.n < max ? ` La banque grandit : l'examen s'allongera avec elle, jusqu'à ${max} questions en ${t.minutes} minutes.` : ''}</span></p>
    <section class="u-sec" aria-labelledby="et-h"><div class="u-sech"><h2 id="et-h">Entraînement par domaine</h2><span class="mut">séries de ${EX.SERIES}, sans chronomètre</span></div>
      <ol class="u-labs u-xcourses u-ex-doms">${t.domains.map(trow).join('')}</ol></section>
    <section class="u-sec" aria-labelledby="eh-h"><div class="u-sech"><h2 id="eh-h">Tes examens</h2>${rec.hist.length ? `<span class="mut">${rec.hist.length > 1 ? `les ${rec.hist.length} derniers` : 'le dernier'}</span>` : ''}</div>
      ${rec.hist.length ? `<ol class="u-card u-ex-hist">${rec.hist.map(hrow).join('')}</ol>` : '<p class="mut">Tes notes apparaîtront ici après ton premier examen blanc.</p>'}</section>
  </div>`;
  U.typo(main);
  const on = (s, f) => { const b = U.$(s, main); if (b) b.addEventListener('click', f); };
  on('[data-start]', () => { EX.start(t); location.hash = `exam-${t.id}-run`; });
  on('[data-drop]', async () => { if (await U.dialog({ title: 'Abandonner cet examen ?', body: 'Tes réponses seront effacées et aucune note ne sera enregistrée.', ok: 'Abandonner', cancel: 'Garder', danger: true })) { EX.drop(t.id); U.refreshRoute(); } });
  if (run) U.every(1000, () => { if (Date.now() >= run.end) U.route(); else U.$('[data-left]', main).textContent = left(); });
}

// Coquille commune à l'examen et à l'entraînement
const shell = (t, title, extra, body, foot) => `<div class="u-player u-ex u-h" style="--h:${t.hue}">
  <header class="u-phd"><a class="u-iconbtn" href="#exam-${t.id}" aria-label="Quitter">${U.icon('close')}</a><div class="u-phd-t"><small>${esc(M.trackName(t))}</small><b>${esc(title)}</b></div><b class="u-ex-pos u-num"></b><div class="u-ex-bar u-bar" aria-hidden="true"><i></i></div>${extra}${U.fsBtn()}</header>
  <div class="u-ex-body"><div class="u-stage"><div class="u-scene"></div></div>${body}</div>
  <footer class="u-pfoot"><div class="u-pfb" aria-live="polite"></div><div class="u-pact">${foot}</div></footer></div>`;
const optsHTML = (q, ord, ans) => `<div class="u-opts" role="group" aria-label="Propositions">${ord.map((k, n) => { const on = String(ans || '').includes(String(k)); return `<button type="button" class="u-opt ${on ? 'on' : ''}" data-k="${k}" aria-pressed="${on}"><kbd>${n + 1}</kbd><span>${fmt(q.o[k].t)}</span></button>`; }).join('')}</div>`;
// Choix d'une proposition : remplace (une réponse) ou ajoute / retire (plusieurs) ; null si le compte est déjà atteint
const toggle = (q, ans, k) => { const a = String(ans || ''), c = String(k); if (EX.need(q) === 1) return c; if (a.includes(c)) return a.replace(c, ''); return a.length >= EX.need(q) ? null : a + c; };
const paintOpts = (root, ans) => U.$$('button.u-opt', root).forEach(b => { const on = String(ans || '').includes(b.dataset.k); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
const hint = (pfb, html) => { pfb.className = 'u-pfb' + (html ? ' show' : ''); pfb.innerHTML = html ? `<span class="u-pfb-ic">${U.icon('bulb')}</span><div>${html}</div>` : ''; U.typo(pfb); };
const full = q => `Tu as déjà choisi ${NUM[EX.need(q)]} réponses. Retires-en une pour changer.`;

// ------------------------------------------------------------ examen
function run(main, t) {
  if (EX.settle(t)) { leaveTo(`exam-${t.id}-bilan`); return; }
  // R est relu à chaque accès : une synchronisation du compte peut remplacer la progression
  const R = () => EX.rec(t.id).run; if (!R()) { leaveTo(`exam-${t.id}`); return; }
  const ids = R().q, N = ids.length, Q = i => EX.q(t.id, ids[i]);
  main.innerHTML = shell(t, 'Examen blanc', `<span class="u-ex-time" role="timer" aria-label="Temps restant">${U.icon('clock')}<b class="u-num"></b></span><button type="button" class="btn sm ghost u-ex-open" aria-expanded="false" aria-controls="ex-nav">${U.icon('list')}<span>Questions</span></button>`,
    `<div class="u-tocscrim u-ex-scrim" hidden></div><aside class="u-ex-nav" id="ex-nav" aria-label="Questions de l'examen"><div class="u-ex-nh"><b>Questions</b><span class="mut" data-count></span><button type="button" class="u-iconbtn u-ex-x" aria-label="Fermer la liste">${U.icon('close')}</button></div><div class="u-ex-grid"></div><ul class="u-ex-leg"><li><i class="d"></i>Répondue</li><li><i></i>Sans réponse</li><li><i class="m"></i>À revoir</li></ul><button type="button" class="btn ghost" data-end>Terminer l'examen</button></aside>`,
    `<button type="button" class="btn ghost icon u-prev" aria-label="Question précédente">${U.icon('left')}</button><button type="button" class="btn ghost u-ex-mark" aria-pressed="false">${U.icon('flag')}<span>À revoir</span></button><button type="button" class="btn big go u-cont"><span></span><kbd>Entrée</kbd></button>`);
  const $ = s => U.$(s, main), scene = $('.u-scene'), nav = $('.u-ex-nav'), scrim = $('.u-ex-scrim'), pfb = $('.u-pfb'), cont = $('.u-cont'), mark = $('.u-ex-mark');
  let i = U.clamp(R().i || 0, 0, N - 1), over = false;
  const done = k => String(R().a[k] || '').length === (Q(k) ? EX.need(Q(k)) : 0);
  const count = () => ids.filter((_, k) => done(k)).length;

  const grid = () => {
    $('.u-ex-grid').innerHTML = ids.map((_, k) => `<button type="button" data-q="${k}" class="${done(k) ? 'd' : ''} ${R().m[k] ? 'm' : ''} ${k === i ? 'on' : ''}" ${k === i ? 'aria-current="step"' : ''} aria-label="Question ${k + 1}, ${done(k) ? 'répondue' : 'sans réponse'}${R().m[k] ? ', à revoir' : ''}">${k + 1}</button>`).join('');
    $('[data-count]').textContent = `${count()} / ${N} répondues`;
    $('.u-ex-bar i').style.width = (count() / N * 100) + '%';
  };
  const paintMark = () => { const m = !!R().m[i]; mark.setAttribute('aria-pressed', String(m)); mark.classList.toggle('mk', m); };
  function show(focus) {
    const q = Q(i); R().i = i; hint(pfb, '');
    $('.u-ex-pos').textContent = `${i + 1} / ${N}`; $('.u-prev').disabled = i === 0; U.$('span', cont).textContent = i === N - 1 ? 'Terminer' : 'Suivante';
    scene.innerHTML = q ? `<div class="u-ex-k"><span class="u-chip">Question ${i + 1}</span>${pickChip(q)}</div><h2 tabindex="-1">${fmt(q.q)}</h2>${codeBox(q)}${optsHTML(q, EX.order(R().s, q), R().a[i])}`
      : '<div class="u-empty"><h3>Cette question a été retirée de la banque.</h3><p>Elle ne comptera pas dans ta note.</p></div>';
    U.typo(scene); grid(); paintMark(); G.scrollTo(0, 0); U.store.save();
    if (focus) U.$('h2', scene) && U.$('h2', scene).focus({ preventScroll: true });
  }
  const pick = k => {
    const q = Q(i), a = toggle(q, R().a[i], k); if (a === null) { hint(pfb, full(q)); return; }
    if (a) R().a[i] = a; else delete R().a[i];
    U.sfx.tap(); hint(pfb, ''); paintOpts(scene, a); grid(); U.store.save();
  };
  const move = k => { if (k < 0 || k >= N) return; i = k; sheet(false); show(true); };
  const next = () => i < N - 1 ? move(i + 1) : finish();
  const flip = () => { if (R().m[i]) delete R().m[i]; else R().m[i] = 1; paintMark(); grid(); U.store.save(); };
  const close = () => { over = true; EX.settle(t, true); leaveTo(`exam-${t.id}-bilan`); };
  async function finish() {
    const miss = N - count(), rev = Object.keys(R().m).length;
    const body = [miss ? `${U.plural(miss, 'question reste', 'questions restent')} sans réponse complète : ${miss > 1 ? 'elles compteront' : 'elle comptera'} comme fausse${miss > 1 ? 's' : ''}.` : 'Tu as répondu à toutes les questions.', rev ? `${U.plural(rev, 'question marquée', 'questions marquées')} « à revoir ».` : ''].filter(Boolean).join('<br>');
    if (await U.dialog({ title: 'Terminer l\'examen ?', body, ok: 'Terminer et voir le bilan', cancel: 'Continuer' }) && !over && R()) close();
  }
  // Liste des questions : colonne fixe sur grand écran, volet ailleurs
  const sheet = v => { const was = nav.classList.contains('open'); nav.classList.toggle('open', v); scrim.hidden = !v; $('.u-ex-open').setAttribute('aria-expanded', String(v)); if (v) { const b = U.$('.u-ex-grid .on', nav); if (b) b.focus(); } else if (was) $('.u-ex-open').focus({ preventScroll: true }); };
  $('.u-ex-open').addEventListener('click', () => sheet(!nav.classList.contains('open')));
  $('.u-ex-x').addEventListener('click', () => sheet(false)); scrim.addEventListener('click', () => sheet(false));
  $('.u-ex-grid').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) move(+b.dataset.q); });
  $('[data-end]').addEventListener('click', finish);
  scene.addEventListener('click', e => { const b = e.target.closest('button.u-opt'); if (b) pick(+b.dataset.k); });
  $('.u-prev').addEventListener('click', () => move(i - 1)); cont.addEventListener('click', next); mark.addEventListener('click', flip);
  U.listen(document, 'keydown', e => {
    if (document.querySelector('.u-modal') || typing(e) || e.altKey || e.ctrlKey || e.metaKey) return;
    if (nav.classList.contains('open')) { if (e.key === 'Escape') sheet(false); return; }
    const n = U.digit(e), o = e.target.closest('button.u-opt');
    if (n) { const b = U.$$('button.u-opt', scene)[n - 1]; if (b) { e.preventDefault(); pick(+b.dataset.k); } }
    // Entrée sur une proposition déjà choisie : question suivante, au lieu de la choisir encore
    else if (e.key === 'Enter' && !e.repeat && (o ? o.classList.contains('on') && done(i) : !e.target.closest('button,a,[role=button]'))) { e.preventDefault(); next(); }
    else if (e.key === 'ArrowRight' && !e.target.closest('pre')) { e.preventDefault(); move(i + 1); }
    else if (e.key === 'ArrowLeft' && !e.target.closest('pre')) { e.preventDefault(); move(i - 1); }
    else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); flip(); }
  });

  let warned = R().end - Date.now() < 300e3;
  const tick = () => {
    if (over || !R()) return; const left = (R().end - Date.now()) / 1000;
    if (left <= 0) { over = true; EX.settle(t); U.toast(`<span class="u-toast-ic gold">${U.icon('clock')}</span><span><b>Temps écoulé</b><em>Tes réponses ont été rendues.</em></span>`); U.$$('.u-modal [data-v="0"]').forEach(b => b.click()); leaveTo(`exam-${t.id}-bilan`); return; }
    U.$('.u-ex-time b', main).textContent = clock(left); $('.u-ex-time').classList.toggle('low', left < 300);
    if (left < 300 && !warned) { warned = true; U.toast(`<span class="u-toast-ic gold">${U.icon('clock')}</span><span><b>Plus que 5 minutes</b><em>Réponds aux questions restantes : une case vide compte comme fausse.</em></span>`); }
  };
  show(); tick(); U.every(500, tick);
}

// ------------------------------------------------------------ bilan
function report(main, t) {
  EX.settle(t);
  const rec = EX.rec(t.id), L = rec.last, h = rec.hist[0]; if (!L || !h) { leaveTo(`exam-${t.id}`); return; }
  const f = h.ok / h.n, over = f >= EX.MARK, frac = d => { const x = h.d[d.id]; return x && x[1] ? x[0] / x[1] : null; };
  const bad = L.q.map((id, i) => ({ q: EX.q(t.id, id), a: L.a[i] })).filter(x => x.q && !EX.right(x.q, x.a));
  const first = t.domains.filter(d => frac(d) !== null && frac(d) < 1).sort((a, b) => b.weight * (1 - frac(b)) - a.weight * (1 - frac(a)))[0];
  const row = d => { const x = h.d[d.id], v = frac(d); return `<li><span class="u-xd-n u-num">${esc(d.n)}</span><span class="u-xd-t"><b>${esc(d.name)}</b><small>${x ? `${x[0]} / ${x[1]} justes` : 'aucune question'}</small></span><span class="u-xd-w"><b class="u-num">${d.weight} %</b> de l'examen</span>
    <span class="u-xd-b"><span class="u-bar"><i style="width:${((v || 0) * 100).toFixed(1)}%"></i></span></span><span class="u-xd-p u-num">${v === null ? '—' : U.pct(v)}</span></li>`; };
  const item = x => `<details class="u-card u-ex-err"><summary><span class="u-chip">${esc(x.q.pt)}</span><span class="u-ex-et">${fmt(x.q.q)}</span>${x.a ? '' : '<span class="u-chip amb">Sans réponse</span>'}${U.icon('chevron')}</summary><div>${codeBox(x.q)}${pickChip(x.q)}${reviewHTML(x.q, x.a, EX.order(L.s, x.q))}<p class="u-ex-see">${seeHTML(x.q.see)}</p></div></details>`;
  main.innerHTML = `<div class="u-page u-road u-xcert u-exh u-h" style="--h:${t.hue}">
    ${crumb(t, `<a href="#exam-${t.id}">Examen blanc</a>`, '<span>Bilan</span>')}
    <header class="u-card u-ex-score">${U.ring(f, 132, 10, '', `<b class="u-num">${U.pct(f)}</b>`)}
      <div><h1 class="u-h1">Ton bilan</h1><p class="u-lead"><b>${h.ok} bonnes réponses sur ${h.n}</b>, ${h.x ? 'au bout du temps prévu' : `en ${spent(h.sec)}`}.</p>
        <p class="u-ex-rep"><b>${over ? 'Au-dessus' : 'En dessous'} du repère Uptime (${U.pct(EX.MARK)}).</b> Ce repère est le nôtre : ${t.id === 'cissp' ? 'ISC2 demande 700 points sur 1 000, un score pondéré qui n\'est pas un pourcentage de bonnes réponses.' : `${esc(t.vendor)} ne publie pas le score nécessaire pour réussir.`}</p>
        ${first ? `<p class="u-ex-rep">À travailler d'abord : <a href="#exam-${t.id}-${first.id}">${esc(first.name)}</a>, le domaine où tu perds le plus de points.</p>` : ''}</div></header>
    <section class="u-sec" aria-labelledby="eb-h"><div class="u-sech"><h2 id="eb-h">Par domaine</h2></div><ol class="u-card u-xdoms">${t.domains.map(row).join('')}</ol></section>
    <section class="u-sec" aria-labelledby="ee-h"><div class="u-sech"><h2 id="ee-h">${bad.length ? U.plural(bad.length, 'question à revoir', 'questions à revoir') : 'Aucune erreur'}</h2>${bad.length ? '<span class="mut">ouvre une question pour voir la correction</span>' : ''}</div>
      ${bad.length ? t.domains.map(d => { const l = bad.filter(x => x.q.dom === d.id); return l.length ? `<h3 class="u-ex-dh">${esc(d.n)} ${esc(d.name)}</h3><div class="u-ex-errs">${l.map(item).join('')}</div>` : ''; }).join('') : '<p class="mut">Toutes tes réponses sont justes.</p>'}</section>
    <div class="u-ex-act"><a class="btn big go" href="#exam-${t.id}">Retour à l'examen blanc</a></div>
  </div>`;
  U.typo(main);
}

// ------------------------------------------------------------ entraînement par domaine
function train(main, t, d) {
  const list = EX.series(t.id, d.id), N = list.length, seed = EX.seed(); let i = 0, ans = '', solved = false, ok = 0;
  main.innerHTML = shell(t, `Entraînement : ${d.name}`, '', '', '<button type="button" class="btn big go u-cont" disabled><span></span><kbd>Entrée</kbd></button>');
  const $ = s => U.$(s, main), scene = $('.u-scene'), cont = $('.u-cont'), pfb = $('.u-pfb');
  const label = s => { U.$('span', cont).textContent = s; };
  function show(focus) {
    const q = list[i]; ans = ''; solved = false; hint(pfb, ''); cont.disabled = true; label(EX.need(q) > 1 ? 'Valider' : 'Continuer');
    $('.u-ex-pos').textContent = `${i + 1} / ${N}`; $('.u-ex-bar i').style.width = (i / N * 100) + '%';
    scene.innerHTML = `<div class="u-ex-k"><span class="u-chip">Programme ${esc(q.pt)}</span>${pickChip(q)}</div><h2 tabindex="-1">${fmt(q.q)}</h2>${codeBox(q)}<div data-opts>${optsHTML(q, EX.order(seed, q), '')}</div>`;
    U.typo(scene); G.scrollTo(0, 0); if (focus) U.$('h2', scene).focus({ preventScroll: true });
  }
  function correct() {
    const q = list[i], good = EX.right(q, ans); solved = true; if (good) ok++;
    const first = EX.train(t.id, q, good); good ? U.sfx.ok() : U.sfx.no();
    U.$('[data-opts]', scene).innerHTML = reviewHTML(q, ans, EX.order(seed, q)) + `<p class="u-ex-see">${seeHTML(q.see)}</p>`; U.typo(scene);
    pfb.className = 'u-pfb show ' + (good ? 'ok' : 'no'); pfb.innerHTML = `<span class="u-pfb-ic">${U.icon(good ? 'check' : 'close')}</span><div><b>${good ? 'Exact.' : 'Pas tout à fait.'}</b> ${good ? '' : 'L\'explication est sous chaque proposition.'}</div>`;
    cont.disabled = false; label(i === N - 1 ? 'Voir le résultat' : 'Continuer'); cont.focus({ preventScroll: true });
    if (first) U.store.addXP(5, cont);
  }
  const pick = k => { if (solved) return; const q = list[i], a = toggle(q, ans, k); if (a === null) { hint(pfb, full(q)); return; } ans = a; hint(pfb, '');
    if (EX.need(q) === 1) { correct(); return; } U.sfx.tap(); paintOpts(scene, ans); cont.disabled = ans.length !== EX.need(q); };
  const next = () => { if (cont.disabled) return; if (!solved) correct(); else if (i < N - 1) { i++; show(true); } else end(); };
  function end() {
    U.leave(); const s = EX.trained(t.id, d.id);
    $('.u-ex-pos').textContent = ''; $('.u-ex-bar i').style.width = '100%'; $('.u-pfoot').remove();
    scene.innerHTML = `<div class="u-ex-end">${U.ring(ok / N, 120, 9, '', `<b class="u-num">${ok} / ${N}</b>`)}<h2 tabindex="-1">Série terminée</h2><p class="mut">${esc(d.name)} : ${s.ok} ${s.ok > 1 ? 'questions réussies' : 'question réussie'} sur ${s.n}. La prochaine série commence par celles que tu n'as pas vues, puis par celles que tu as ratées.</p><div class="u-ex-act"><button type="button" class="btn big go" data-new>Nouvelle série</button><a class="btn big ghost" href="#exam-${t.id}">Retour à l'examen blanc</a></div></div>`;
    U.typo(scene); G.scrollTo(0, 0); U.$('[data-new]', scene).addEventListener('click', () => U.route()); U.$('[data-new]', scene).focus({ preventScroll: true });
  }
  scene.addEventListener('click', e => { const b = e.target.closest('button.u-opt'); if (b) pick(+b.dataset.k); });
  cont.addEventListener('click', next);
  U.listen(document, 'keydown', e => {
    if (document.querySelector('.u-modal') || typing(e) || e.altKey || e.ctrlKey || e.metaKey) return;
    const n = U.digit(e), o = e.target.closest('button.u-opt');
    if (n && !solved) { const b = U.$$('button.u-opt', scene)[n - 1]; if (b) { e.preventDefault(); pick(+b.dataset.k); } }
    else if (e.key === 'Enter' && !e.repeat && !cont.disabled && (o ? o.classList.contains('on') : !e.target.closest('button,a,[role=button]'))) { e.preventDefault(); next(); }
    else if (e.key === 'ArrowRight' && solved && !e.target.closest('pre')) { e.preventDefault(); next(); }
  });
  show();
}
})(window);

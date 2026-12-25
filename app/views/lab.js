/* Uptime — lab blanc CCIE : accueil (#lab-ccie), module Design (-des), sections au clavier (-doo, -s-<section>), bilan (-bilan),
   correction rejouable (-sol-<section>). Données et calculs : app/lab.js. L'espace de travail d'une section est celui des missions
   (app/views/mission.js, U.missionLab). */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, LB = U.lab, EX = U.exam, X = U.examUI, esc = U.esc, fmt = X.fmt;
const track = () => M.track(LB.TID);
const leaveTo = h => location.replace('#' + h);
const dur = min => { const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h${m ? ' ' + String(m).padStart(2, '0') : ''}` : `${m} min`; };
const spent = s => s < 60 ? `${s} s` : dur(Math.round(s / 60));
const day = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const pts = n => U.plural(n, 'point');
const MODULE = { des: 'Module Design', doo: 'Module Deploy, Operate and Optimize' };
const crumb = last => `<nav class="u-crumb" aria-label="Fil d'Ariane"><a href="#certs">Certifications</a>${U.icon('right')}<a href="#cert-${LB.TID}">${esc(track().name)}</a>${U.icon('right')}${last ? `<a href="#lab-ccie">Lab blanc</a>${U.icon('right')}<span>${last}</span>` : '<span>Lab blanc</span>'}</nav>`;
const wait = (main, text) => { main.innerHTML = `<div class="u-loading"><div>${U.ui.ticks([{}, {}, {}, {}, {}, {}])}<p>${text}</p></div></div>`; };
const failed = (main, text) => { main.innerHTML = `<div class="u-page"><div class="u-empty"><h3>${text}</h3><p>Vérifie ta connexion, puis recharge la page. Rien n'est perdu.</p><button type="button" class="btn go" data-again>Recharger la page</button><a class="lnk" href="#lab-ccie">Retour au lab blanc</a></div></div>`; U.$('[data-again]', main).addEventListener('click', () => location.reload()); };
const timeHTML = () => `<span class="u-ex-time" role="timer" aria-label="Temps restant">${U.icon('clock')}<b class="u-num" data-lb-time></b></span>`;

U.views.lab = (main, r) => {
  const here = () => U.currentRoute() === r;
  const go = () => {
    if (!here()) return;
    LB.tick(); const run = LB.run(), sub = r.sub, m = /^(s|sol)-(.+)$/.exec(sub), id = m && 'doo-' + m[2];
    if (m && m[1] === 'sol') return LB.data(id) && !(run && run.doo.includes(id)) ? solution(main, id, here) : leaveTo('lab-ccie');
    if (/^bilan/.test(sub)) return report(main, sub.slice(6), here);
    if (!sub) return run && run.ph === 'end' ? leaveTo('lab-ccie-bilan') : home(main);
    if (!run) return leaveTo('lab-ccie');
    if (sub === 'des' && run.ph === 'des') return design(main);
    if (sub === 'doo' && run.full && run.ph === 'pause') return pause(main);
    if (sub === 'doo' && run.full && run.ph === 'doo') return hub(main);
    if (m && run.ph === 'doo' && run.doo.includes(id)) return section(main, id, here);
    leaveTo(LB.href());
  };
  wait(main, 'Chargement du lab blanc…');
  LB.load().then(ok => ok ? go() : here() && failed(main, 'Le lab blanc n\'a pas pu être chargé.'));
};

// ------------------------------------------------------------ chronomètre de la phase en cours ; à zéro, on passe à la suite
function watch(main) {
  let over = false, warned = LB.left() < 300;
  const toast = (t, s) => U.toast(`<span class="u-toast-ic gold">${U.icon('clock')}</span><span><b>${t}</b><em>${s}</em></span>`);
  const tick = () => {
    const run = LB.run(); if (over || !run) return;
    if (LB.tick()) { over = true; toast('Temps écoulé', run.ph === 'pause' ? 'Le module Design est rendu.' : 'Ton travail a été remis tel quel.'); U.$$('.u-modal [data-v="0"]').forEach(b => b.click()); leaveTo(LB.href()); return; }
    if (run.ph !== 'des' && run.ph !== 'doo') return; // remis à l'instant
    const left = LB.left(); U.$$('[data-lb-time]', main).forEach(b => { b.textContent = X.clock(left); }); U.$$('.u-ex-time', main).forEach(b => b.classList.toggle('low', left < 300));
    if (left < 300 && !warned) { warned = true; toast('Plus que 5 minutes', run.ph === 'des' ? 'Une question sans réponse compte comme fausse.' : 'Pense à enregistrer les configurations.'); }
  };
  tick(); U.every(500, tick);
}

// ------------------------------------------------------------ accueil
function home(main) {
  const t = track(), run = LB.run(), hist = LB.hist(), fulls = LB.fulls(), des = LB.list('des'), doo = LB.list('doo');
  const draft = id => LB.data(id).draft ? '<span class="u-chip amb">Amorce</span>' : '';
  const row = id => { const d = LB.data(id), dom = LB.dom(id);
    return `<li><button type="button" class="u-lab" data-one="${id}" ${run ? 'disabled' : ''}><span class="u-lab-n u-num">${dom ? esc(dom.n) : U.icon('list')}</span><span class="u-lab-t"><small>${dom ? esc(dom.name) : 'Scénario Design'}</small><b>${esc(d.title)}</b><small>${dur(LB.mins(id))} · ${dom ? pts(dom.weight) : U.plural(d.qs.length, 'question')}</small></span>${draft(id)}${U.icon('play')}</button></li>`; };
  const hrow = h => { const what = h.full ? `Lab complet n° ${esc(h.n)}` : LB.data(h.des || Object.keys(h.doo)[0]) ? esc(LB.data(h.des || Object.keys(h.doo)[0]).title) : h.des ? 'Scénario Design' : 'Section';
    return `<li><a href="#lab-ccie-bilan-${h.t.toString(36)}"><span class="u-ex-hd"><b>${what}</b><small>${day(h.t)} · ${h.x ? 'temps écoulé' : spent(h.sec)}</small></span><span class="lb-hm">${['des', 'doo'].filter(k => h.full && h.m[k]).map(k => `<small>${k === 'des' ? 'Design' : 'DOO'} <b class="u-num">${U.pct(LB.part(h, k))}</b></small>`).join('')}</span><b class="u-ex-hn u-num">${U.pct(LB.note(h))}</b></a></li>`; };
  const phase = run && (run.ph === 'pause' ? 'Le module Design est rendu. Le second module démarre quand tu le décides.' : `${MODULE[run.ph]} : <b class="u-num" data-lb-time>${X.clock(LB.left())}</b> restantes`);
  main.innerHTML = `<div class="u-page u-road u-xcert u-exh lb-home u-h" style="--h:${t.hue}">
    ${crumb()}
    <header><h1 class="u-h1">Lab blanc CCIE</h1><p class="u-lead">Format Uptime, deux fois plus court que l'examen de 8 heures : 4 heures, en deux modules. Tu conçois d'abord, puis tu passes au clavier.</p></header>
    ${run ? `<section class="u-card u-ex-start lb-one" aria-labelledby="lb-h"><div class="u-ex-main"><h2 id="lb-h">${run.full ? `Lab complet n° ${esc(run.n)}` : esc(LB.data(run.des || run.doo[0]).title)}</h2><p class="u-ex-left">${phase}</p>
        <div class="u-ex-act"><a class="btn big go" href="#${LB.href()}">${U.icon('play')}Reprendre</a><button type="button" class="btn big ghost" data-drop>Abandonner</button></div></div></section>`
    : fulls.length ? fulls.map(f => `<section class="u-card u-ex-start" aria-labelledby="lb-h${f.n}"><div class="u-ex-main"><h2 id="lb-h${f.n}">Lab complet n° ${esc(f.n)}</h2>
        <div class="u-xfacts"><span class="u-chip">${U.icon('clock')}${dur(LB.minsOf(f))}</span>${f.ok ? '' : '<span class="u-chip amb">Incomplet : amorce</span>'}</div>
        <ul class="u-ex-rules"><li>Rien n'est corrigé avant le bilan : ni réponse, ni coche.</li><li>Au module Design, une réponse validée ne se change plus.</li><li>Au second module, tu passes d'une section à l'autre comme tu veux.</li><li>Le chronomètre continue si tu quittes la page. Ton travail est gardé.</li></ul>
        <div class="u-ex-act"><button type="button" class="btn big go" data-full="${f.n}">${U.icon('play')}Commencer</button></div></div>
        <div class="u-ex-split"><h3>Déroulement</h3><ol class="lb-plan"><li><b>${MODULE.des}</b><span>${dur(LB.mins(f.des))} · ${U.plural(LB.data(f.des).qs.length, 'question')} sur un même scénario</span></li><li><b>${MODULE.doo}</b><span>${dur(LB.minsOf({ doo: f.doo }))} · ${U.plural(f.doo.length, 'section')}</span><ul>${f.doo.map(k => `<li><span>${esc(LB.dom(k).name)}</span><b class="u-num">${LB.dom(k).weight}</b></li>`).join('')}</ul></li></ol></div></section>`).join('')
    : `<section class="u-card u-ex-start lb-one"><div class="u-ex-main"><h2>${LB.open() ? 'Le lab complet arrive bientôt' : 'Lab blanc : bientôt'}</h2><p class="mut">${LB.open() ? 'En attendant, les parties déjà prêtes se lancent une par une.' : 'Ses scénarios et ses sections sont en cours d\'écriture.'}</p><div class="u-ex-act"><a class="btn ghost" href="#cert-${LB.TID}">Retour à la certification</a></div></div></section>`}
    <p class="u-note">${U.icon('bulb')}<span>Scénarios et réseaux originaux, écrits pour Uptime à partir du programme officiel. Ce ne sont pas des tâches du véritable examen, et Uptime n'est pas affilié à Cisco. Un simulateur ne remplace pas des heures sur une vraie maquette.</span></p>
    ${des.length + doo.length ? `<section class="u-sec" aria-labelledby="lp-h"><div class="u-sech"><h2 id="lp-h">Une partie à la fois</h2><span class="mut">${run ? 'termine d\'abord ce qui est en cours' : 'chacune avec sa propre durée'}</span></div>
      <ol class="u-labs u-xcourses u-ex-doms">${des.concat(doo).map(row).join('')}</ol></section>` : ''}
    <section class="u-sec" aria-labelledby="lr-h"><div class="u-sech"><h2 id="lr-h">Repères Uptime</h2></div>
      <p class="mut">${U.pct(LB.MARK)} au total et ${U.pct(LB.MIN)} dans chaque module. Ces repères sont les nôtres : ${esc(t.vendor)} ne publie aucun chiffre de réussite.</p></section>
    <section class="u-sec" aria-labelledby="lh-h"><div class="u-sech"><h2 id="lh-h">Tes labs</h2>${hist.length ? `<span class="mut">${hist.length > 1 ? `les ${hist.length} derniers` : 'le dernier'}</span>` : ''}</div>
      ${hist.length ? `<ol class="u-card u-ex-hist lb-hist">${hist.map(hrow).join('')}</ol>` : '<p class="mut">Tes notes apparaîtront ici après ton premier lab.</p>'}</section>
  </div>`;
  U.typo(main);
  const start = f => { LB.start(f); location.hash = LB.href(); };
  U.$$('[data-full]', main).forEach(b => b.addEventListener('click', () => { const f = fulls.find(x => x.n === b.dataset.full); start({ full: 1, n: f.n, des: f.des, doo: f.doo }); }));
  U.$$('[data-one]', main).forEach(b => b.addEventListener('click', async () => { const id = b.dataset.one, isDes = LB.kind(id) === 'des';
    if (await U.dialog({ title: esc(LB.data(id).title), body: `Le chronomètre part tout de suite : ${dur(LB.mins(id))}. ${isDes ? 'Une réponse validée ne se change plus.' : 'Rien n\'est évalué avant la remise.'}`, ok: 'Commencer' })) start({ n: id.split('-').pop(), des: isDes ? id : null, doo: isDes ? [] : [id] }); }));
  const drop = U.$('[data-drop]', main);
  if (drop) drop.addEventListener('click', async () => { if (await U.dialog({ title: 'Abandonner ce lab ?', body: 'Tes réponses et tes configurations seront effacées, et aucune note ne sera enregistrée.', ok: 'Abandonner', cancel: 'Garder', danger: true })) { LB.drop(); U.refreshRoute(); } });
  if (run && run.ph !== 'pause') watch(main);
}

// ------------------------------------------------------------ module Design
// Un document : { id, t, at, body: [ 'paragraphe', { meta }, { list }, { table }, { code }, { svg, alt } ] }
const blockHTML = b => typeof b === 'string' ? `<p>${fmt(b)}</p>`
  : b.meta ? `<dl class="lb-meta">${b.meta.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${fmt(v)}</dd></div>`).join('')}</dl>`
  : b.list ? `<ul>${b.list.map(x => `<li>${fmt(x)}</li>`).join('')}</ul>`
  : b.table ? `<div class="lb-tw" tabindex="0" role="region" aria-label="Tableau"><table><thead><tr>${b.table.head.map(x => `<th scope="col">${fmt(x)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map(r => `<tr>${r.map(x => `<td>${fmt(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : b.code ? X.codeBox(b) : `<figure class="lb-fig">${b.svg}<figcaption>${fmt(b.alt)}</figcaption></figure>`;
const docHTML = d => `<h3>${esc(d.t)}</h3>${d.body.map(blockHTML).join('')}`;
const optOrder = (s, q) => EX.order(s, { id: q.id, o: q.opts });
const PARTS = q => q.rows ? `<span class="u-chip amb">Associe chaque ligne</span>` : X.pickChip(q);
const matchHTML = (q, s, ans) => { const a = String(ans || '').split(',');
  return `<div class="lb-match">${q.rows.map((r, k) => `<label><span>${fmt(r.t)}</span><select data-row="${k}"><option value="">Choisir…</option>${optOrder(s, q).map(o => `<option value="${o}" ${a[k] === String(o) ? 'selected' : ''}>${esc(q.opts[o])}</option>`).join('')}</select></label>`).join('')}</div>`; };

function design(main) {
  const D = LB.data(LB.run().des), Q = D.qs, N = Q.length, R = LB.run, seen = new Set(); let i = U.clamp(R().i || 0, 0, N - 1), open = null;
  main.innerHTML = `<div class="u-player u-ex lb-des u-h" style="--h:${track().hue}">
    <header class="u-phd"><a class="u-iconbtn" href="#lab-ccie" aria-label="Quitter">${U.icon('close')}</a><div class="u-phd-t"><small>${MODULE.des}</small><b>${esc(D.title)}</b></div><b class="u-ex-pos u-num"></b><div class="u-ex-bar u-bar" aria-hidden="true"><i></i></div>${timeHTML()}${U.fsBtn()}</header>
    <div class="lb-body" data-side="q">
      <div class="lb-seg" role="group" aria-label="Affichage"><button type="button" data-side="d"></button><button type="button" data-side="q">Question</button></div>
      <aside class="lb-docs" aria-label="Documents du scénario"><div class="lb-dt" role="group" aria-label="Documents"></div><article class="lb-doc" tabindex="0"></article></aside>
      <div class="u-stage"><div class="u-scene"></div></div>
    </div>
    <footer class="u-pfoot"><div class="u-pfb" aria-live="polite"></div><div class="u-pact"><button type="button" class="btn big go u-cont" disabled><span></span><kbd>Entrée</kbd></button></div></footer></div>`;
  const $ = s => U.$(s, main), scene = $('.u-scene'), body = $('.lb-body'), cont = $('.u-cont'), pfb = $('.u-pfb'), doc = $('.lb-doc');
  const idx = id => Q.findIndex(q => q.id === id), docs = () => D.docs.filter(d => !d.at || idx(d.at) <= i), fresh = d => !!d.at && idx(d.at) === i && !seen.has(d.id);
  const ans = () => R().a[Q[i].id];
  const side = v => { body.dataset.side = v; U.$$('.lb-seg button', body).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === v))); };
  function tabs() {
    const L = docs(), n = L.filter(fresh).length;
    $('.lb-dt').innerHTML = L.map(d => `<button type="button" data-d="${d.id}" aria-pressed="${d.id === open}">${esc(d.t)}${fresh(d) ? '<i>Nouveau</i>' : ''}</button>`).join('');
    $('.lb-seg [data-side=d]').innerHTML = `Documents (${L.length})${n ? '<i>Nouveau</i>' : ''}`;
  }
  const show = id => { const d = D.docs.find(x => x.id === id); open = id; doc.innerHTML = docHTML(d); doc.setAttribute('aria-label', d.t); doc.scrollTop = 0; U.typo(doc); };
  const paint = () => { cont.disabled = !LB.full(Q[i], ans()); };
  function ask(focus) {
    const q = Q[i], news = docs().filter(d => d.at === q.id); R().i = i; U.store.save();
    $('.u-ex-pos').textContent = `${i + 1} / ${N}`; $('.u-ex-bar i').style.width = (i / N * 100) + '%'; U.$('span', cont).textContent = i === N - 1 ? 'Valider et finir le module' : 'Valider, sans retour';
    scene.innerHTML = `<div class="u-ex-k"><span class="u-chip">Question ${i + 1}</span>${PARTS(q)}</div><h2 tabindex="-1">${fmt(q.q)}</h2>${X.codeBox(q)}${q.rows ? matchHTML(q, R().s, ans()) : X.optsHTML(q, EX.order(R().s, q), ans())}`;
    U.typo(scene); side('q'); if (!open) show(docs()[0].id); tabs(); paint(); G.scrollTo(0, 0);
    X.hint(pfb, news.length ? `<b>${news.length > 1 ? 'De nouveaux documents viennent' : 'Un nouveau document vient'} d'arriver :</b> ${news.map(d => esc(d.t)).join(', ')}.` : i ? '' : 'Lis d\'abord les documents. D\'autres peuvent arriver en cours de route.');
    if (focus) U.$('h2', scene).focus({ preventScroll: true });
  }
  const pick = k => { const q = Q[i], a = X.toggle(q, ans(), k); if (a === null) { X.hint(pfb, X.full(q)); return; } if (a) R().a[q.id] = a; else delete R().a[q.id]; U.sfx.tap(); X.hint(pfb, ''); X.paintOpts(scene, a); paint(); U.store.save(); };
  const next = () => { if (cont.disabled) return; if (i < N - 1) { i++; ask(true); } else { LB.next(); leaveTo(LB.href()); } };
  scene.addEventListener('click', e => { const b = e.target.closest('button.u-opt'); if (b) pick(+b.dataset.k); });
  scene.addEventListener('change', e => { if (!e.target.matches('[data-row]')) return; R().a[Q[i].id] = U.$$('[data-row]', scene).map(s => s.value).join(','); paint(); U.store.save(); });
  $('.lb-seg').addEventListener('click', e => { const b = e.target.closest('[data-side]'); if (b) { side(b.dataset.side); G.scrollTo(0, 0); if (b.dataset.side === 'd') { const n = docs().find(fresh); if (n) { show(n.id); seen.add(n.id); tabs(); } } } });
  $('.lb-dt').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; const id = b.dataset.d; seen.add(id); show(id); tabs(); U.$(`[data-d="${id}"]`, main).focus({ preventScroll: true }); });
  cont.addEventListener('click', next);
  U.listen(document, 'keydown', e => {
    if (document.querySelector('.u-modal') || X.typing(e) || e.altKey || e.ctrlKey || e.metaKey) return;
    const n = U.digit(e), o = e.target.closest('button.u-opt');
    if (n) { const b = U.$$('button.u-opt', scene)[n - 1]; if (b) { e.preventDefault(); pick(+b.dataset.k); } }
    else if (e.key === 'Enter' && !e.repeat && !cont.disabled && (o ? o.classList.contains('on') : !e.target.closest('button,a,[role=button]'))) { e.preventDefault(); next(); }
  });
  ask(); watch(main);
}

// ------------------------------------------------------------ entre les deux modules, puis liste des sections
const frame = (title, inner) => `<div class="u-player u-ex lb-hub u-h" style="--h:${track().hue}"><header class="u-phd"><a class="u-iconbtn" href="#lab-ccie" aria-label="Quitter">${U.icon('close')}</a><div class="u-phd-t"><small>Lab blanc CCIE</small><b>${title}</b></div><span class="u-mhd-sp"></span>${LB.run().ph === 'doo' ? timeHTML() : ''}${U.fsBtn()}</header><div class="u-stage"><div class="u-scene">${inner}</div></div></div>`;
const ALONE = 'Les sections appartiennent à la même entreprise, mais leurs réseaux ne communiquent pas entre eux : chacune a son propre simulateur.';
function pause(main) {
  const run = LB.run(), min = LB.minsOf({ doo: run.doo });
  main.innerHTML = frame('Entre les deux modules', `<h2>Le module Design est rendu</h2><div class="prose"><p>Souffle, bois un verre d'eau. Cette pause n'est pas chronométrée, et la correction attend la fin du lab.</p><p>Le module Deploy, Operate and Optimize dure <b>${dur(min)}</b> pour ${U.plural(run.doo.length, 'section')}. ${ALONE}</p></div>
    <div class="u-ex-act"><button type="button" class="btn big go" data-go>${U.icon('play')}Commencer le second module</button></div>`);
  U.typo(main); U.$('[data-go]', main).addEventListener('click', () => { LB.go(); U.route(); });
}
async function handIn() {
  const run = LB.run(), no = run.doo.filter(id => !LB.touched(id)).length;
  const body = (run.full && no ? `${U.plural(no, 'section n\'a pas été ouverte', 'sections n\'ont pas été ouvertes')}.<br>` : '') + 'Tout est évalué maintenant, dans l\'état où tu l\'as laissé. Tu ne pourras plus rien changer.';
  if (await U.dialog({ title: run.full ? 'Remettre le lab ?' : 'Remettre la section ?', body, ok: 'Remettre et voir le bilan', cancel: 'Continuer' }) && LB.run() === run && run.ph === 'doo') { LB.next(); leaveTo(LB.href()); }
}
function hub(main) {
  const run = LB.run();
  main.innerHTML = frame(MODULE.doo, `<h2>${U.plural(run.doo.length, 'section')}, un seul chronomètre</h2><p class="mut">Ouvre-les dans l'ordre que tu veux et reviens-y librement. ${ALONE}</p>
    <ol class="u-labs lb-secs">${run.doo.map(id => { const d = LB.dom(id); return `<li><a class="u-lab" href="#lab-ccie-s-${id.slice(4)}"><span class="u-lab-n u-num">${esc(d.n)}</span><span class="u-lab-t"><small>${esc(d.name)}</small><b>${esc(LB.data(id).title)}</b><small>${pts(d.weight)} · ${LB.mins(id)} min conseillées</small></span><span class="u-lab-s">${LB.touched(id) ? 'Ouverte' : 'Pas encore ouverte'}</span>${U.icon('arrow')}</a></li>`; }).join('')}</ol>
    <div class="u-ex-act"><button type="button" class="btn big" data-hand>${U.icon('flag')}Remettre le lab</button></div>`);
  U.typo(main); U.$('[data-hand]', main).addEventListener('click', handIn); watch(main);
}

// ------------------------------------------------------------ une section : espace de mission en mode lab
async function engine(main, id, here) {
  const cid = LB.data(id).engine; if (!U.reg[cid]) wait(main, 'Mise sous tension du réseau…');
  const reg = await U.loader.load(cid); if (!here()) return null;
  if (!reg || !reg.engine) { failed(main, 'Cette section n\'a pas pu démarrer.'); return null; }
  U.loader.activate(cid); return reg; // feuille de style des consoles du cours
}
async function section(main, id, here) {
  const reg = await engine(main, id, here); if (!reg || !LB.run()) return;
  const run = LB.run(), d = LB.dom(id);
  U.missionLab(main, LB.data(id).engine, reg, LB.mission(id), { exam: true, rec: LB.state(id), back: run.full ? '#lab-ccie-doo' : '#lab-ccie', backLabel: run.full ? 'Revenir aux sections' : 'Quitter',
    kicker: `Lab blanc · ${d.n} ${d.name}`, head: timeHTML() + (run.full ? '' : `<button type="button" class="btn sm lb-hand" data-hand aria-label="Remettre">${U.icon('flag')}<span>Remettre</span></button>`), reset: () => LB.reset(id) });
  const b = U.$('[data-hand]', main); if (b) b.addEventListener('click', handIn);
  watch(main);
}
// Correction : la même section, sur un labo neuf, avec les coches et la solution à rejouer. Rien n'est enregistré.
async function solution(main, id, here) {
  const reg = await engine(main, id, here); if (!reg) return;
  U.missionLab(main, LB.data(id).engine, reg, LB.mission(id), { rec: { solOpen: true, seen: 1 }, back: '#lab-ccie-bilan', backLabel: 'Revenir au bilan', kicker: 'Lab blanc · Correction', head: '', reset: () => {} });
}

// ------------------------------------------------------------ bilan
const quote = (D, x) => { const [d, s] = x.ref, k = D.docs.find(z => z.id === d); return `<q>${fmt(s)}</q><cite>${esc(k ? k.t : '')}</cite>`; };
const whyHTML = (D, x) => `<p>${fmt(x.why)}</p><p class="lb-ref">${quote(D, x)}</p>`;
const mark = ok => `<i class="u-ex-mk">${U.icon(ok ? 'check' : 'close')}</i>`;
function qReview(D, q, a, s) {
  if (q.rows) { const g = String(a || '').split(',');
    return `<ul class="u-opts u-ex-rev">${q.rows.map((r, k) => { const ok = g[k] === String(r.a), mine = g[k] ? q.opts[+g[k]] : '';
      return `<li class="u-opt ${ok ? 'right' : 'wrong'}">${mark(ok)}<div><small>${ok ? 'Bien associé' : mine ? `Ta réponse : ${esc(mine)}` : 'Sans réponse'}</small><b>${fmt(r.t)} : ${esc(q.opts[r.a])}</b>${whyHTML(D, r)}</div></li>`; }).join('')}</ul>`; }
  return `<ul class="u-opts u-ex-rev">${EX.order(s, q).map(k => { const o = q.o[k], mine = String(a || '').includes(String(k)), tag = o.ok ? (mine ? 'Bonne réponse, choisie' : 'Bonne réponse') : mine ? 'Ta réponse' : '';
    return `<li class="u-opt ${o.ok ? 'right' : mine ? 'wrong' : ''}">${o.ok || mine ? mark(o.ok) : '<i class="u-ex-mk"></i>'}<div>${tag ? `<small>${tag}</small>` : ''}<b>${fmt(o.t)}</b>${whyHTML(D, o)}</div></li>`; }).join('')}</ul>`;
}
async function report(main, key, here) {
  if (LB.run() && LB.run().ph === 'end') { wait(main, 'Évaluation de ton travail…'); const ok = await LB.settle(); if (!here()) return; if (!ok) { failed(main, 'Ton lab est remis, mais son évaluation n\'a pas pu se terminer.'); return; } }
  const t = track(), H = LB.hist(), h = key ? H.find(x => x.t.toString(36) === key) : H[0]; if (!h) { leaveTo('lab-ccie'); return; }
  const f = LB.note(h), D = h.des && LB.data(h.des), secs = Object.keys(h.doo).filter(LB.data), over = LB.pass(h);
  const mods = ['des', 'doo'].filter(k => h.m[k]);
  const title = h.full ? `Lab complet n° ${esc(h.n)}` : esc((D || LB.data(secs[0]) || { title: 'Partie retirée' }).title);
  const drow = d => { const x = h.d[d.id], v = x && x[1] ? x[0] / x[1] : null; return `<li><span class="u-xd-n u-num">${esc(d.n)}</span><span class="u-xd-t"><b>${esc(d.name)}</b>${v === null ? '<small>pas évalué dans cette partie</small>' : ''}</span><span class="u-xd-w"><b class="u-num">${d.weight} %</b> de l'examen</span><span class="u-xd-b"><span class="u-bar"><i style="width:${((v || 0) * 100).toFixed(1)}%"></i></span></span><span class="u-xd-p u-num">${v === null ? '—' : U.pct(v)}</span></li>`; };
  const qItem = (q, k) => { const a = (h.a || {})[q.id], ok = LB.right(q, a); return `<details class="u-card u-ex-err lb-q ${ok ? 'right' : 'wrong'}"><summary>${mark(ok)}<span class="u-ex-et">${k + 1}. ${fmt(q.q)}</span>${a ? '' : '<span class="u-chip amb">Sans réponse</span>'}<span class="u-chip">${ok ? q.pts : 0} / ${pts(q.pts)}</span>${U.icon('chevron')}</summary><div>${X.codeBox(q)}${qReview(D, q, a, h.s)}<p class="u-ex-see">${ok ? '' : X.seeHTML(q.see)}</p></div></details>`; };
  main.innerHTML = `<div class="u-page u-road u-xcert u-exh lb-rep u-h" style="--h:${t.hue}">
    ${crumb('Bilan')}
    <header class="u-card u-ex-score">${U.ring(f, 132, 10, '', `<b class="u-num">${U.pct(f)}</b>`)}
      <div><h1 class="u-h1">Ton bilan</h1><p class="u-lead"><b>${title}</b>, ${h.x ? 'au bout du temps prévu' : `en ${spent(h.sec)}`}.</p>
        <ul class="lb-mods">${mods.map(k => `<li class="${LB.part(h, k) >= LB.MIN ? 'y' : ''}"><span>${MODULE[k]}</span><b class="u-num">${U.pct(LB.part(h, k))}</b><small>${h.m[k][0]} / ${pts(h.m[k][1])}</small></li>`).join('')}</ul>
        <p class="u-ex-rep"><b>${over ? 'Au-dessus' : 'En dessous'} des repères Uptime</b> : ${U.pct(LB.MARK)} au total et ${U.pct(LB.MIN)} dans chaque module. Ces repères sont les nôtres : ${esc(t.vendor)} ne publie aucun chiffre de réussite.${h.full ? ' Chaque module compte dans la note selon sa durée.' : ''}</p></div></header>
    <section class="u-sec" aria-labelledby="bd-h"><div class="u-sech"><h2 id="bd-h">Par domaine</h2></div><ol class="u-card u-xdoms">${t.domains.map(drow).join('')}</ol></section>
    ${D ? `<section class="u-sec" aria-labelledby="bq-h"><div class="u-sech"><h2 id="bq-h">${MODULE.des}</h2><span class="mut">chaque proposition est expliquée, avec la phrase qui tranche</span></div>
      <div class="u-ex-errs">${D.qs.map(qItem).join('')}</div>
      <h3 class="u-ex-dh">Documents du scénario</h3><div class="u-ex-errs">${D.docs.map(d => `<details class="u-card u-ex-err"><summary><span class="u-ex-et">${esc(d.t)}</span>${U.icon('chevron')}</summary><div class="lb-doc">${d.body.map(blockHTML).join('')}</div></details>`).join('')}</div></section>` : ''}
    ${secs.length ? `<section class="u-sec" aria-labelledby="bs-h"><div class="u-sech"><h2 id="bs-h">${MODULE.doo}</h2></div>${secs.map(id => `<section class="u-card lb-sec" data-sec="${id}"><header><div><small>${esc(LB.dom(id).n)} ${esc(LB.dom(id).name)}</small><h3>${esc(LB.data(id).title)}</h3></div><b class="u-num">${h.doo[id][1]} / ${pts(LB.dom(id).weight)}</b></header><div class="lb-sb"><p class="mut">Chargement de la correction…</p></div></section>`).join('')}</section>` : ''}
    <div class="u-ex-act"><a class="btn big go" href="#lab-ccie">Retour au lab blanc</a></div>
  </div>`;
  U.typo(main);
  // Les tâches et la solution d'une section viennent avec le moteur de son cours : les notes s'affichent d'abord, puis chaque correction
  for (const id of secs) {
    const reg = await U.loader.load(LB.data(id).engine); if (!here()) return;
    const box = U.$(`[data-sec="${id}"] .lb-sb`, main); if (!reg) { box.innerHTML = '<p class="mut">Correction indisponible : recharge la page pour réessayer.</p>'; continue; }
    const lab = LB.mission(id), bits = h.doo[id][0], ok = k => bits[k] === '1', order = lab.solOrder || Object.keys(lab.solution || {});
    box.innerHTML = `${bits ? '' : '<p class="mut">Section jamais ouverte.</p>'}<ul class="u-opts u-ex-rev lb-tasks">${lab.objectives.map((o, k) => `<li class="u-opt ${ok(k) ? 'right' : 'wrong'}">${mark(ok(k))}<div><small>${ok(k) ? 'Réussie' : 'Manquée'} · ${ok(k) ? o.pts : 0} / ${pts(o.pts)} · programme ${esc(o.pt)}</small><b>${esc(o.t)}</b><p>${fmt(o.why)}</p>${ok(k) ? '' : `<p class="u-ex-see">${X.seeHTML(o.see)}</p>`}</div></li>`).join('')}</ul>
      <details class="u-sol"><summary>${U.icon('key')}<span>Solution</span></summary>${(lab.solutionSteps || []).length ? `<ol class="u-solsteps">${lab.solutionSteps.map(s => `<li>${s}</li>`).join('')}</ol>` : ''}${order.map(r => `<div class="u-solr"><b>${esc(r)}</b><pre class="cfgx" tabindex="0">${esc(lab.solution[r])}</pre></div>`).join('')}</details>
      <a class="btn ghost" href="#lab-ccie-sol-${id.slice(4)}">${U.icon('play')}Rejouer la solution dans le simulateur</a>`;
    U.typo(box);
  }
}
})(window);

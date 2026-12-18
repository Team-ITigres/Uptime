/* Uptime — « Aujourd'hui » : plan du jour, disponibilité du parcours, domaines, jalon, activité. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc, ui = () => U.ui;
let seen = false; // l'animation d'arrivée ne joue qu'une fois par session

function planRows() {
  const S = U.store, rows = [];
  const due = M.dueCount(), unlocked = Object.keys(S.P.cards).length;
  rows.push(due
    ? { ic: 'memory', state: 'todo', t: 'Réviser ta mémoire', s: `${U.plural(due, 'carte due', 'cartes dues')} · environ ${Math.max(1, Math.round(due * .25))} min`, href: '#review', cta: 'Réviser', mins: Math.max(1, Math.round(due * .25)) }
    : { ic: 'memory', state: 'done', t: 'Mémoire à jour', s: unlocked ? (M.nextDue() ? `Prochaine carte ${relDay(M.nextDue())}` : 'Aucune carte en attente') : 'Chaque chapitre terminé y ajoute ses cartes', href: '#review' });
  const r = M.resume();
  if (r && r.kind === 'p') rows.push({ ic: 'play', state: 'todo', t: `Reprendre : ${r.ch.title}`, s: `${M.course(r.cid).title} · ${r.ch.name} · écran ${r.i + 1} sur ${r.ch.ns}`, href: `#p-${r.cid}-${r.chid}`, cta: 'Reprendre', hue: M.hue(r.cid), mins: Math.max(2, Math.round((r.ch.mins || 8) * (1 - r.i / Math.max(1, r.ch.ns)))) });
  else if (r && r.kind === 'm') rows.push({ ic: 'terminal', state: 'todo', t: `Reprendre la mission : ${r.lab.title}`, s: `${M.course(r.cid).title} · ${r.rec ? `${(r.rec.got || []).filter(Boolean).length} objectif(s) atteint(s)` : 'pas encore commencée'}`, href: `#m-${r.cid}-${r.lid}`, cta: 'Reprendre', hue: M.hue(r.cid), mins: r.lab.mins || 15 });
  else {
    const cid = M.currentCourse(); const ch = cid && M.nextChapter(cid);
    if (ch) rows.push({ ic: 'play', state: 'todo', t: `${M.courseStarted(cid) ? 'Continuer' : 'Commencer'} : ${ch.title}`, s: `${M.course(cid).title} · ${ch.name} · ${ch.mins} min`, href: `#p-${cid}-${ch.id}`, cta: M.courseStarted(cid) ? 'Continuer' : 'Commencer', hue: M.hue(cid), mins: ch.mins || 8 });
    else if (cid && !M.meta(cid)) rows.push({ ic: 'play', state: 'wait', t: 'Préparation des cours…', s: 'Le contenu se charge en arrière-plan.', href: '#roadmap' });
  }
  const nm = M.nextMission();
  if (nm && !(r && r.kind === 'm' && r.lid === nm.lab.id)) rows.push({ ic: 'mission', state: 'todo', t: `Mission : ${nm.lab.title}`, s: `${M.course(nm.cid).title} · ${nm.lab.level} · ${nm.lab.mins} min`, href: `#m-${nm.cid}-${nm.lab.id}`, cta: 'Lancer', hue: M.hue(nm.cid), mins: nm.lab.mins || 15 });
  // Objectif de rythme : si le plan est plus court que le temps choisi, proposer un chapitre de plus
  const goal = S.P.goal || 15; let tot = rows.filter(x => x.state === 'todo').reduce((a, x) => a + (x.mins || 0), 0);
  if (tot && tot < goal - 5) {
    const cur = M.currentCourse(), order = [cur].concat(U.catalog.courses.filter(c => c.status === 'ready' && c.id !== cur).map(c => c.id));
    outer: for (const cid of order) { const m = M.meta(cid); if (!m) continue; for (const ch of m.ch) { const href = `#p-${cid}-${ch.id}`; if (S.chDone(cid, ch.id) || rows.some(x => x.href === href)) continue; rows.push({ ic: 'bolt', state: 'todo', t: `Pour tes ${goal} min : ${ch.title}`, s: `${M.course(cid).title} · ${ch.name} · ${ch.mins || 8} min`, href, cta: 'Ouvrir', hue: M.hue(cid), mins: ch.mins || 8 }); tot += ch.mins || 8; break outer; } }
  }
  if (rows.length < 3) rows.push({ ic: 'route', state: 'todo', t: 'Explorer le parcours', s: `${U.catalog.phases.length} phases et ${U.catalog.courses.length} cours, du socle réseau au rôle de responsable`, href: '#roadmap', cta: 'Voir' });
  rows.sort((a, b) => (a.state === 'done') - (b.state === 'done'));
  const first = rows.find(x => x.state === 'todo'); if (first) first.primary = true;
  return rows;
}
function relDay(t) { const d = Math.round((new Date(U.dayKey(t)) - new Date(U.dayKey())) / U.DAY); return d <= 0 ? 'aujourd\'hui' : d === 1 ? 'demain' : `dans ${d} jours`; }

// Notion du jour : une carte débloquée (ou, à défaut, une carte du parcours), stable sur la journée
function notion() {
  let pool = M.unlockedCards();
  if (!pool.length) pool = U.catalog.courses.filter(c => M.meta(c.id)).flatMap(c => M.meta(c.id).ch.flatMap(ch => ch.cards.map((k, i) => ({ id: `${c.id}:${ch.id}:${i}`, cid: c.id, ch, q: k[0], a: k[1] }))));
  if (!pool.length) return null;
  const R = U.art.rng(U.dayKey()); return pool[Math.floor(R() * pool.length)];
}

// Tableau de disponibilité : une ligne par domaine, une barre par cours qui se remplit avec la progression
function board(anim) {
  const CAT = U.catalog, cols = Math.max(...CAT.domains.map(d => CAT.courses.filter(c => c.dom === d.id).length));
  let k = 0;
  return CAT.domains.map(d => {
    const cs = CAT.courses.filter(c => c.dom === d.id), f = M.domainFrac(d.id), rd = cs.filter(c => c.status === 'ready').length;
    const st = cs.some(c => M.courseDone(c.id)) ? ['up', 'Opérationnel'] : cs.some(c => M.courseStarted(c.id)) ? ['run', 'En montée'] : rd ? ['ready', 'Prêt'] : ['plan', 'Planifié'];
    const bars = cs.map(c => {
      const fr = M.courseFrac(c.id), soon = c.status !== 'ready', cls = soon ? 's' : fr >= 1 ? 'y' : fr > 0 ? 'p' : 'r', dl = anim ? `animation-delay:${(.15 + (k++) * .028).toFixed(3)}s;` : '';
      const tip = `${c.title} · ${soon ? 'bientôt' : fr >= 1 ? 'terminé' : fr > 0 ? U.pct(fr) : 'à commencer'}`;
      return soon ? `<span class="u-nb ${cls}" title="${esc(tip)}" style="${dl}"></span>` : `<a class="u-nb ${cls}" href="#c-${c.id}" title="${esc(tip)}" aria-label="${esc(tip)}" style="--f:${Math.max(fr, 0).toFixed(3)};${dl}"><i></i></a>`;
    }).join('') + '<span class="u-nb e" aria-hidden="true"></span>'.repeat(Math.max(0, cols - cs.length));
    return `<div class="u-nrow u-h" style="--h:${d.hue}"><a class="u-nrow-n" href="#roadmap" data-dom="${d.id}"><span class="u-nrow-ic">${U.domIcon(d.id)}</span><span><b>${esc(d.short)}</b><small>${rd}/${cs.length} jouable${rd > 1 ? 's' : ''}</small></span></a>
      <div class="u-nbars" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${bars}</div>
      <span class="u-nrow-p u-num">${U.pct(f, f > 0 && f < .1 ? 1 : 0)}</span><span class="u-nrow-s ${st[0]}"><i></i>${st[1]}</span></div>`;
  }).join('');
}

// « Prise de poste » : l'apprenant prend son poste dans la salle de supervision.
const CHEST_XP = 30;
// Rareté de la carte du jour : son niveau de maîtrise (boîte de Leitner) ; pas encore débloquée : à découvrir
function rarity(nt) {
  const m = U.store.P.cards[nt.id];
  if (!m) return ['new', 'À découvrir'];
  return m.b >= 5 ? ['epic', 'Épique'] : m.b >= 3 ? ['rare', 'Rare'] : ['common', 'Commune'];
}
function chestHTML(st) {
  const { claimed, ready, gx, tx, goal } = st;
  const state = claimed ? 'open' : ready ? 'ready' : '';
  const title = claimed ? 'Coffre du jour ouvert' : ready ? 'Coffre du jour prêt' : 'Coffre du jour';
  const sub = claimed ? `+${CHEST_XP} XP récupérés. Prochain coffre demain.` : ready ? 'Objectif atteint : ouvre-le pour récupérer ton bonus.' : `Encore <span class="u-num">${U.num(Math.max(0, gx - tx))}</span> XP pour l'ouvrir (objectif ${goal} min)`;
  const right = claimed ? '<span class="u-pp-rw ok">Récupéré</span>' : ready ? `<button type="button" class="u-pp-open" data-chest>Ouvrir<em>+${CHEST_XP} XP</em></button>` : `<span class="u-pp-rw bonus">+${CHEST_XP} XP</span>`;
  return `<div class="u-pp-chestrow ${state}">${CHEST}<span class="u-pp-burst" aria-hidden="true">${'<i></i>'.repeat(10)}</span>
    <div class="u-pp-chest-t"><b>${title}</b><small>${sub}</small><div class="u-pp-chestbar"><i style="width:${(Math.min(1, tx / gx) * 100).toFixed(1)}%"></i></div></div>${right}</div>`;
}
const CHEST = '<svg class="u-pp-chest" viewBox="0 0 48 40" aria-hidden="true"><path class="lid" d="M6 16c0-6.6 5.4-12 12-12h12c6.6 0 12 5.4 12 12v2H6z"/><rect class="box" x="4" y="18" width="40" height="19" rx="4"/><rect class="band" x="4" y="18" width="40" height="5"/><rect class="lock" x="20" y="16" width="8" height="11" rx="2.5"/><circle class="key" cx="24" cy="22.5" r="1.6"/></svg>';
U.views.home = main => {
  const S = U.store, P = S.P, CAT = U.catalog, r = S.rankInfo(), st = S.streakNow();
  const gf = M.globalFrac(), anim = !seen && !U.reduced(); seen = true;
  const courses = CAT.courses;
  const done = courses.filter(c => M.courseDone(c.id)).length, run = courses.filter(c => M.courseStarted(c.id) && !M.courseDone(c.id)).length, soon = courses.filter(c => c.status !== 'ready').length;
  const rows = planRows(), todo = rows.filter(x => x.state === 'todo'), first = todo[0];
  const cert = M.nextCert(), due = M.dueCount();
  const goal = P.goal || 15, gx = S.goalXP(), tx = S.todayXP(), gfrac = Math.min(1, tx / gx);
  const week = M.activity(7), act = M.activity(28), mx = Math.max(30, ...act.map(a => a.xp));
  const nt = notion(), name = P.name || 'Agent', ini = esc((P.name || 'A').trim().charAt(0).toUpperCase());
  const live = done ? ['up', `${done} service${done > 1 ? 's' : ''} UP`] : run ? ['run', 'En montée'] : ['ready', 'Prêt à démarrer'];
  const xpOf = x => x.state === 'done' || !x.mins ? 0 : Math.max(10, Math.round(x.mins * 8 / 10) * 10); // pas d'XP annoncé pour une simple navigation
  const nDone = rows.filter(x => x.state === 'done').length;
  // quête principale : cours de la phase visée
  const phCourses = cert ? courses.filter(c => c.phase === cert.phase.id) : [];
  const phDone = phCourses.filter(c => M.courseDone(c.id)).length;
  // trophées : derniers débloqués, sinon les prochains à viser
  const all = S.allAch(), got = all.filter(a => P.ach[a[0]]).sort((a, b) => P.ach[b[0]] - P.ach[a[0]]);
  const troph = (got.length ? got : all).slice(0, 4);
  const started = courses.filter(c => M.courseStarted(c.id) && !M.courseDone(c.id)).slice(0, 3);
  const day = U.dayKey(), chest = { claimed: !!P.chest[day], ready: gfrac >= 1, gx, tx, goal };
  const rar = nt ? rarity(nt) : null;

  main.innerHTML = `<div class="u-page u-home u-pp ${anim ? 'anim' : ''}">
  <header class="u-pp-head">
    <div><span class="u-pp-kick"><i class="u-pp-blink"></i>Prise de poste · ${esc(U.dateLong())}</span><h1 class="u-h1">${U.greet()}, ${esc(name)}.</h1>
      <p class="u-lead">${todo.length ? `${U.plural(todo.length, 'quête')} au programme aujourd'hui${due ? `, ${U.plural(due, 'alerte')} à acquitter` : ''}.` : 'Rien d\'urgent : tout le parc est au vert.'}</p></div>
    <div class="u-pp-uptime ${st ? '' : 'dead'}" title="Jours d'affilée avec au moins un écran">
      ${U.art.flame(!!st)}
      <div><b class="u-num">${st}<small> j</small></b><span>d'uptime sans interruption</span></div>
      <span class="u-week" aria-label="7 derniers jours">${week.map((w, i) => `<i class="${w.xp ? 'y' : ''} ${i === 6 ? 'now' : ''}"></i>`).join('')}</span>
    </div>
  </header>

  <section class="u-pp-hero ${anim ? 'anim' : ''}">
    <div class="u-card u-pp-agent">
      <div class="u-pp-av">${U.art.emblem(r.i)}<em>Niv. ${r.i + 1}</em></div>
      <div class="u-pp-agent-t"><small>Fiche d'agent</small><b>${esc(r.name)}</b><span>${esc(r.desc)}</span></div>
      <div class="u-pp-xp"><div class="u-pp-xpbar"><i style="width:${(r.frac * 100).toFixed(1)}%"></i></div>
        <div class="u-pp-xpl"><span class="u-num"><b data-xp>${U.num(P.xp)}</b>${r.next ? ` / ${U.num(r.nextAt)} XP` : ' XP'}</span><span>${r.next ? `prochain : ${esc(r.next)}` : 'rang maximal'}</span></div></div>
    </div>
    ${cert ? `<a href="#roadmap" class="u-card u-pp-main">
      <small class="u-pp-tag">${U.icon('flag')}Quête principale · Phase ${cert.phase.n}</small>
      <div class="u-pp-main-b">${U.ring(cert.frac, 76, 7, 'u-pp-ring', U.icon('cert'))}
        <div><b>${esc(cert.phase.cert.name)}</b><span>${esc(cert.phase.cert.full)}</span></div></div>
      <div class="u-pp-steps" aria-label="${phDone} cours terminés sur ${phCourses.length}">${phCourses.map(c => `<i class="${M.courseDone(c.id) ? 'y' : M.courseStarted(c.id) ? 'p' : ''}" title="${esc(c.title)}"></i>`).join('')}</div>
      <small class="u-pp-main-f">${phDone} / ${phCourses.length} cours · ${U.pct(cert.frac)} · ${esc(cert.phase.when)}</small>
    </a>` : ''}
    ${first ? `<a href="${first.href}" class="u-pp-cta ${first.hue != null ? 'u-h' : ''}" ${first.hue != null ? `style="--h:${first.hue}"` : ''}>
      <small>Action recommandée</small><b>${esc(first.t)}</b><span>${esc(first.s)}</span>
      <span class="u-pp-cta-go"><span>${esc(first.cta || 'Lancer')}</span>${U.icon('arrow')}${xpOf(first) ? `<em title="Estimation d'après la durée">≈ +${xpOf(first)} XP</em>` : ''}</span>
    </a>` : ''}
  </section>

  <div class="u-pp-grid u-sec">
    <section class="u-card u-pp-quests" aria-labelledby="pq-h">
      <div class="u-cardh"><h2 id="pq-h">Quêtes du jour</h2><span class="u-pp-count"><b class="u-num">${nDone}</b> / ${rows.length} accomplies</span></div>
      <ol class="u-pp-qlist">${rows.map((x, i) => `<li style="--i:${i}"><a href="${x.href}" class="u-pp-q ${x.state} ${x.primary ? 'primary' : ''} ${x.hue != null ? 'u-h' : ''}" ${x.hue != null ? `style="--h:${x.hue}"` : ''}>
        <span class="u-pp-qc">${x.state === 'done' ? U.icon('check') : ''}</span>
        <span class="u-pp-qi">${U.icon(x.ic)}</span>
        <span class="u-pp-qt"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span>
        ${x.state === 'done' ? '<span class="u-pp-rw ok">Validée</span>' : xpOf(x) ? `<span class="u-pp-rw" title="Estimation d'après la durée">≈ +${xpOf(x)} XP</span>` : ''}</a></li>`).join('')}</ol>
      ${chestHTML(chest)}
    </section>
    <div class="u-pp-side">
      <a href="#review" class="u-card u-pp-alerts ${due ? 'hot' : ''}">
        <div class="u-cardh"><h2>Alertes</h2><span class="u-pp-sev ${due ? 'warn' : 'ok'}"><i></i>${due ? 'À traiter' : 'Aucune'}</span></div>
        <div class="u-pp-al"><b class="u-num">${due}</b><span>${due ? `carte${due > 1 ? 's' : ''} de mémoire à acquitter avant qu'elle${due > 1 ? 's' : ''} ne passe${due > 1 ? 'nt' : ''} en incident` : 'Ta mémoire est à jour. Rien à acquitter.'}</span></div>
        ${due ? `<span class="u-pp-al-go">Acquitter · environ ${Math.max(1, Math.round(due * .25))} min ${U.icon('arrow')}</span>` : ''}
      </a>
      ${nt ? `<section class="u-notion u-pp-loot" data-rar="${rar[0]}" aria-labelledby="nt-h"><button type="button" class="u-nt-card" data-flip aria-pressed="false"><span class="u-nt-f"><span class="u-nt-k" id="nt-h">${U.icon('sparkle')}Carte du jour <em>${rar[1]}</em></span><b>${esc(nt.q)}</b><span class="u-nt-s">${esc((M.course(nt.cid) || {}).title || '')} · ${esc(nt.ch.name)}</span><span class="u-nt-go">Retourner la carte${U.icon('reload')}</span></span><span class="u-nt-b"><span class="u-nt-k">${U.icon('check')}Réponse</span><span class="u-nt-a">${esc(nt.a)}</span><span class="u-nt-go">Retourner${U.icon('reload')}</span></span></button></section>` : ''}
    </div>
  </div>

  <section class="u-noc u-sec ${anim ? 'anim' : ''}" aria-labelledby="noc-h">
    <div class="u-noc-bg" aria-hidden="true"></div>
    <div class="u-noc-h"><div><span class="u-live ${live[0]}"><i></i>${live[1]}</span><h2 id="noc-h">Salle de supervision</h2><p>Chaque barre est un service à remettre en ligne. Termine un cours : son service passe UP.</p></div>
      <div class="u-noc-big"><b class="u-num" data-count="${(gf * 100).toFixed(1)}">${U.pct(gf, gf ? 1 : 0)}</b><small>du parc remis en service</small></div></div>
    <div class="u-nrows">${board(anim)}</div>
    <div class="u-noc-f"><div class="u-noc-leg"><span><i class="y"></i>${done} UP</span><span><i class="p"></i>${run} en montée</span><span><i class="r"></i>${courses.length - done - run - soon} hors ligne</span><span><i class="s"></i>${soon} à venir</span></div></div>
  </section>

  <div class="u-pp-row3 u-sec">
    <section class="u-card u-pp-troph"><div class="u-cardh"><h2>Trophées</h2><a href="#profile" class="mut">${got.length} / ${all.length}</a></div>
      <div class="u-pp-tl">${troph.map(a => `<div class="u-pp-t ${P.ach[a[0]] ? 'y' : ''}" title="${esc(a[2])}"><span>${U.icon(P.ach[a[0]] ? (a[3] || 'star') : 'lock')}</span><b>${esc(a[1])}</b><small>${esc(a[2])}</small></div>`).join('')}</div>
    </section>
    <section class="u-card u-pp-act"><div class="u-cardh"><h2>Activité</h2><span class="mut">4 dernières semaines</span></div>
      <div class="u-ticks u-actt" style="--th:72px" role="img" aria-label="Activité des 28 derniers jours">${act.map(a => `<i class="${!a.xp ? '' : a.xp >= mx * .6 ? 'y' : a.xp >= mx * .25 ? 'y2' : 'y3'}" title="${new Date(a.t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} : ${a.xp} XP"></i>`).join('')}</div>
      <div class="u-pp-actf"><span><b class="u-num">${U.num(act.reduce((a, b) => a + b.xp, 0))}</b> XP</span><span><b class="u-num">${act.filter(a => a.xp).length}</b> jours actifs</span><span>record <b class="u-num">${P.streak.best || 0}</b> j</span></div>
    </section>
  </div>

  ${started.length ? `<section class="u-sec"><div class="u-sech"><h2>Services en cours de remise en ligne</h2><a href="#roadmap" class="mut">Tout le parcours</a></div>
    <div class="u-ccgrid">${started.map(c => ui().courseCard(c)).join('')}</div></section>` : ''}
  </div>`;
  U.typo(main);
  const big = U.$('[data-count]', main); if (anim && big && gf) ui().countUp(big, gf * 100, v => (Math.round(v * 10) / 10).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %', 1400);
  const xpEl = U.$('[data-xp]', main); if (anim && xpEl && P.xp) ui().countUp(xpEl, P.xp, v => U.num(Math.round(v)), 1200);
  U.listen(main, 'click', e => {
    const ch = e.target.closest('[data-chest]');
    if (ch && !P.chest[U.dayKey()]) {
      const d0 = U.dayKey(); P.chest[d0] = Date.now();
      for (const k of Object.keys(P.chest)) if (k < U.dayKey(Date.now() - 14 * U.DAY)) delete P.chest[k];
      const row = ch.closest('.u-pp-chestrow'); row.classList.add('opening');
      S.addXP(CHEST_XP, ch, 'Coffre du jour'); U.sfx.win();
      setTimeout(() => { const st2 = { claimed: true, ready: true, gx: S.goalXP(), tx: S.todayXP(), goal: P.goal || 15 }; row.outerHTML = chestHTML(st2); }, U.reduced() ? 0 : 1100);
      return;
    }
    const d = e.target.closest('[data-dom]'); if (d) { U.roadmapFilter = d.dataset.dom; }
    const fl = e.target.closest('[data-flip]'); if (fl) { const on = fl.getAttribute('aria-pressed') !== 'true'; fl.setAttribute('aria-pressed', String(on)); U.sfx.flip(); }
  });
};
})(window);

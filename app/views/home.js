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

// Minutes estimées d'une ligne du plan (pour le comparer à l'objectif de rythme)
function rowMins(x) { return x.mins || 0; }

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

U.views.home = main => {
  const S = U.store, P = S.P, CAT = U.catalog, r = S.rankInfo(), st = S.streakNow();
  const gf = M.globalFrac(), anim = !seen && !U.reduced(); seen = true;
  const name = P.name ? `, ${esc(P.name)}` : '';
  const courses = CAT.courses;
  const done = courses.filter(c => M.courseDone(c.id)).length, run = courses.filter(c => M.courseStarted(c.id) && !M.courseDone(c.id)).length, soon = courses.filter(c => c.status !== 'ready').length;
  const rows = planRows();
  const cert = M.nextCert();
  const act = M.activity(56); const mx = Math.max(30, ...act.map(a => a.xp));
  const ready = courses.filter(c => c.status === 'ready');
  const goal = P.goal || 15, gx = S.goalXP(), tx = S.todayXP(), gfrac = Math.min(1, tx / gx);
  const planMins = rows.filter(x => x.state === 'todo').reduce((a, x) => a + rowMins(x), 0);
  const week = M.activity(7);
  const nt = notion();
  const live = done ? ['up', `${done} cours UP`] : run ? ['run', 'En montée'] : ['ready', 'Prêt à démarrer'];

  main.innerHTML = `<div class="u-page u-home">
  <header class="u-hello">
    <div class="u-hello-t"><h1 class="u-h1">${U.greet()}${name}.</h1><p class="u-lead">${esc(U.dateLong())}. ${st ? `Série de ${U.plural(st, 'jour')} : garde le signal vert.` : 'Un écran aujourd\'hui suffit pour lancer ta série.'}</p></div>
    <div class="u-today">
      <div class="u-goal-r ${gfrac >= 1 ? 'full' : ''}" title="Objectif du jour : ${goal} min, environ ${gx} XP">${U.ring(gfrac, 64, 6, 'u-goal-ring', gfrac >= 1 ? U.icon('check') : `<b class="u-num">${Math.round(gfrac * 100)}<small>%</small></b>`)}<span class="u-today-l"><b>${gfrac >= 1 ? 'Objectif atteint' : 'Objectif du jour'}</b><small><span class="u-num">${U.num(tx)}</span> / ${gx} XP<span class="u-hide-s"> · ${goal} min</span></small></span></div>
      <div class="u-streak ${st ? '' : 'dead'}">${U.art.flame(!!st)}<span class="u-today-l"><b><span class="u-num">${st}</span> ${st > 1 ? 'jours' : 'jour'}</b><span class="u-week" aria-label="7 derniers jours">${week.map((w, i) => `<i class="${w.xp ? 'y' : ''} ${i === 6 ? 'now' : ''}" title="${new Date(w.t).toLocaleDateString('fr-FR', { weekday: 'long' })} : ${w.xp} XP"></i>`).join('')}</span></span></div>
    </div>
  </header>

  <section class="u-noc ${anim ? 'anim' : ''}" aria-labelledby="noc-h">
    <div class="u-noc-bg" aria-hidden="true"></div>
    <div class="u-noc-h"><div><span class="u-live ${live[0]}"><i></i>${live[1]}</span><h2 id="noc-h">Tableau de disponibilité</h2><p>Une barre par cours, rangée par domaine. Elle se remplit à mesure que tu progresses ; vert plein, le service est rétabli.</p></div>
      <div class="u-noc-big"><b class="u-num" data-count="${(gf * 100).toFixed(1)}">${U.pct(gf, gf ? 1 : 0)}</b><small>du parcours de responsable d'infra</small></div></div>
    <div class="u-nrows">${board(anim)}</div>
    <div class="u-noc-f"><div class="u-noc-leg"><span><i class="y"></i>${done} terminé${done > 1 ? 's' : ''}</span><span><i class="p"></i>${run} en cours</span><span><i class="r"></i>${courses.length - done - run - soon} à commencer</span><span><i class="s"></i>${soon} à venir</span></div>
      <div class="u-noc-rank"><span><small>Rang</small><b>${esc(r.name)}</b></span><div class="u-bar"><i style="width:${(r.frac * 100).toFixed(1)}%"></i></div><small>${U.num(P.xp)} XP${r.next ? ` · ${esc(r.next)} à ${U.num(r.nextAt)}` : ''}</small></div></div>
  </section>

  <div class="u-hgrid u-sec">
    <section class="u-plan u-card" aria-labelledby="plan-h"><div class="u-cardh"><h2 id="plan-h">Plan du jour</h2><span class="u-plan-b">${U.icon('clock')}<span>${planMins ? `environ ${planMins} min` : 'à jour'} · objectif ${goal} min</span></span></div>
      <ol class="u-planlist">${rows.map((x, i) => `<li style="--i:${i}"><a href="${x.href}" class="u-pl ${x.state} ${x.primary ? 'primary' : ''} ${x.hue != null ? 'u-h' : ''}" ${x.hue != null ? `style="--h:${x.hue}"` : ''}><span class="u-pl-ic">${U.icon(x.state === 'done' ? 'check' : x.ic)}</span><span class="u-pl-t"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span>${x.cta ? `<span class="u-pl-cta">${esc(x.cta)}${U.icon('arrow')}</span>` : ''}</a></li>`).join('')}</ol>
      <div class="u-plan-f"><div class="u-plan-fb"><i style="width:${Math.min(100, (tx + planMins * 8) / gx * 100).toFixed(1)}%"></i><i class="now" style="width:${(gfrac * 100).toFixed(1)}%"></i></div><small>${gfrac >= 1 ? `Objectif du jour atteint : ${U.num(tx)} XP. Tout le reste est du bonus.` : tx + planMins * 8 >= gx ? `Ce plan suffit pour atteindre ton objectif de ${goal} min.` : `Ce plan couvre environ ${planMins} min sur tes ${goal} min.`}</small></div>
    </section>
    <div class="u-side">
      ${nt ? `<section class="u-notion" aria-labelledby="nt-h"><button type="button" class="u-nt-card" data-flip aria-pressed="false"><span class="u-nt-f"><span class="u-nt-k" id="nt-h">${U.icon('bulb')}Notion du jour</span><b>${esc(nt.q)}</b><span class="u-nt-s">${esc((M.course(nt.cid) || {}).title || '')} · ${esc(nt.ch.name)}</span><span class="u-nt-go">Voir la réponse${U.icon('reload')}</span></span><span class="u-nt-b"><span class="u-nt-k">${U.icon('check')}Réponse</span><span class="u-nt-a">${esc(nt.a)}</span><span class="u-nt-go">Retourner${U.icon('reload')}</span></span></button></section>` : ''}
      <section class="u-cert u-card">${cert ? `<div class="u-cardh"><h2>Prochain jalon</h2><span class="mut">Phase ${cert.phase.n}</span></div>
        <div class="u-cert-b">${U.ring(cert.frac, 64, 6, 'u-cert-ring', U.icon('cert'))}<div><b class="u-cert-n">${esc(cert.phase.cert.name)}</b><span>${esc(cert.phase.cert.full)}</span><small>${esc(cert.phase.when)} · ${U.pct(cert.frac)}</small></div></div>` : `<div class="u-cardh"><h2>Jalons</h2></div><p>Toutes les phases sont terminées. Chapeau.</p>`}
      </section>
    </div>
  </div>

  <section class="u-act u-card u-sec"><div class="u-cardh"><h2>Activité</h2><span class="mut">8 dernières semaines</span></div>
    <div class="u-act-in"><div class="u-ticks u-actt" style="--th:64px" role="img" aria-label="Activité des 56 derniers jours">${act.map(a => `<i class="${!a.xp ? '' : a.xp >= mx * .6 ? 'y' : a.xp >= mx * .25 ? 'y2' : 'y3'}" title="${new Date(a.t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} : ${a.xp} XP"></i>`).join('')}</div>
    <div class="u-act-stats"><div><b class="u-num">${st}</b><small>série actuelle</small></div><div><b class="u-num">${P.streak.best || 0}</b><small>meilleure série</small></div><div><b class="u-num">${act.filter(a => a.xp).length}</b><small>jours actifs</small></div><div><b class="u-num">${U.num(act.reduce((a, b) => a + b.xp, 0))}</b><small>XP sur la période</small></div></div></div>
  </section>

  <section class="u-sec"><div class="u-sech"><h2>Tes cours jouables</h2><span class="mut">${ready.length} sur ${courses.length}</span></div>
    <div class="u-ccgrid">${ready.map(c => ui().courseCard(c)).join('')}</div>
  </section>
  </div>`;
  U.typo(main);
  const big = U.$('[data-count]', main); if (anim && big && gf) ui().countUp(big, gf * 100, v => (Math.round(v * 10) / 10).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %', 1400);
  U.listen(main, 'click', e => {
    const d = e.target.closest('[data-dom]'); if (d) { U.roadmapFilter = d.dataset.dom; }
    const fl = e.target.closest('[data-flip]'); if (fl) { const on = fl.getAttribute('aria-pressed') !== 'true'; fl.setAttribute('aria-pressed', String(on)); U.sfx.flip(); }
  });
};
})(window);

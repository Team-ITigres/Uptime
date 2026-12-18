/* Uptime — Profil : rang, XP, série, calendrier d'activité, radar des domaines, succès, certifications,
   réglages, export / import par copier-coller, reprise de progression V1, marquer un chapitre terminé. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;

function radar(doms) {
  const N = doms.length, R = 110, cx = 160, cy = 150;
  const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const ring = f => doms.map((_, i) => pt(i, R * f).map(v => v.toFixed(1)).join(',')).join(' ');
  // échelle racine : les petites progressions restent visibles sans mentir sur l'ordre
  const vals = doms.map(d => Math.sqrt(M.domainFrac(d.id)));
  const poly = doms.map((_, i) => pt(i, R * Math.max(.03, vals[i])).map(v => v.toFixed(1)).join(',')).join(' ');
  return `<svg viewBox="0 0 320 300" class="u-radar" role="img" aria-label="Progression par domaine">
    ${[.25, .5, .75, 1].map(f => `<polygon points="${ring(f)}" class="u-rd-grid"/>`).join('')}
    ${doms.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="u-rd-ax"/>`; }).join('')}
    <polygon points="${poly}" class="u-rd-val"/>
    ${doms.map((d, i) => { const [x, y] = pt(i, R * Math.max(.03, vals[i])); const [lx, ly] = pt(i, R + 26); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" class="u-rd-pt u-h" style="--h:${d.hue}"/><text x="${lx.toFixed(1)}" y="${(ly - 4).toFixed(1)}" class="u-rd-l">${esc(d.short)}</text><text x="${lx.toFixed(1)}" y="${(ly + 11).toFixed(1)}" class="u-rd-v">${U.pct(M.domainFrac(d.id))}</text>`; }).join('')}
  </svg>`;
}
function calendar() {
  const P = U.store.P, weeks = 26;
  const today = new Date(); const dow = (today.getDay() + 6) % 7; // lundi = 0
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - dow - (weeks - 1) * 7);
  const vals = Object.values(P.days); const mx = Math.max(30, ...vals);
  let cells = '', months = ''; let lastM = -1;
  for (let w = 0; w < weeks; w++) {
    const wd = new Date(start.getTime() + w * 7 * U.DAY);
    if (wd.getMonth() !== lastM) { months += `<span style="grid-column:${w + 1}">${wd.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')}</span>`; lastM = wd.getMonth(); }
    for (let d = 0; d < 7; d++) {
      const t = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d); const k = U.dayKey(t.getTime()); const xp = P.days[k] || 0; const fut = t > today;
      const lv = fut ? 'f' : !xp ? '' : xp >= mx * .66 ? 'l4' : xp >= mx * .33 ? 'l3' : xp >= mx * .12 ? 'l2' : 'l1';
      cells += `<i class="${lv}" style="grid-column:${w + 1};grid-row:${d + 1}" title="${t.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} : ${xp} XP"></i>`;
    }
  }
  return `<div class="u-cal"><div class="u-cal-m" style="grid-template-columns:repeat(${weeks},1fr)">${months}</div><div class="u-cal-g" style="grid-template-columns:repeat(${weeks},1fr)">${cells}</div><div class="u-cal-leg"><span>moins</span><i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>plus</span></div></div>`;
}

U.views.profile = main => {
  const S = U.store, P = S.P, CAT = U.catalog, r = S.rankInfo();
  const chDone = Object.values(P.courses).reduce((a, c) => a + Object.values(c.ch || {}).filter(x => x.fin).length, 0);
  const labsDone = Object.values(P.labs).filter(x => x && x.done).length;
  const acc = P.stats.quizN ? P.stats.quizOk / P.stats.quizN : 0;
  const ach = S.allAch(); const got = ach.filter(a => P.ach[a[0]]).length;
  const v1 = S.findV1();
  const ready = CAT.courses.filter(c => c.status === 'ready' && M.meta(c.id));

  main.innerHTML = `<div class="u-page u-prof">
  <div class="u-sech"><h1 class="u-h1">Profil</h1><button type="button" class="btn ghost" data-settings>Réglages ${U.icon('right')}</button></div>
  <header class="u-prof-h u-card">
    <div class="u-emblem">${U.ring(r.frac, 128, 8, '', `<span><b class="u-num">${r.i + 1}</b><small>/ ${S.RANKS.length}</small></span>`)}</div>
    <div class="u-prof-id"><small>${P.name ? esc(P.name) : 'Ton profil'}</small><h2 class="u-rank-title">${esc(r.name)}</h2><p class="mut">${esc(r.desc)}</p>
      <div class="u-prof-xp"><div class="u-bar"><i style="width:${(r.frac * 100).toFixed(1)}%"></i></div><span><b class="u-num">${U.num(P.xp)} XP</b>${r.next ? ` · encore ${U.num(r.nextAt - P.xp)} pour ${esc(r.next)}` : ' · rang maximal'}</span></div>
      <ol class="u-ranks">${S.RANKS.map((x, i) => `<li class="${i <= r.i ? 'y' : ''} ${i === r.i ? 'on' : ''}" title="${esc(x[0])} : ${U.num(x[1])} XP"><i></i><span>${esc(x[0])}</span></li>`).join('')}</ol></div>
  </header>
  ${U.account ? U.account.profileHTML() : ''}
  <div class="u-kpis">${[['flame', S.streakNow(), 'jours de série', `record : ${P.streak.best || 0}`], ['layers', chDone, 'chapitres terminés', ''], ['terminal', labsDone, 'missions réussies', `${P.stats.cmds} commandes tapées`], ['memory', P.stats.rev, 'cartes révisées', `${Object.keys(P.cards).length} en mémoire`], ['target', P.stats.quizN ? U.pct(acc) : '—', 'réponses justes', `${P.stats.quizN} questions`], ['star', `${got}/${ach.length}`, 'succès', '']].map(([ic, v, l, s]) => `<div class="u-kpi">${U.icon(ic)}<b class="u-num">${v}</b><span>${l}</span>${s ? `<small>${s}</small>` : ''}</div>`).join('')}</div>

  <div class="u-hgrid2 u-sec">
    <section class="u-card u-pad"><div class="u-cardh"><h2>Activité</h2><span class="mut">6 derniers mois</span></div>${calendar()}</section>
    <section class="u-card u-pad"><div class="u-cardh"><h2>Compétences</h2><span class="mut">par domaine</span></div>${radar(CAT.domains)}</section>
  </div>

  <div class="u-hgrid2 u-sec">
    <section class="u-card u-pad u-settings" tabindex="-1"><div class="u-cardh"><h2>Réglages</h2></div>
      <label class="u-switch-row"><b>Apparence</b><select class="u-theme" aria-label="Apparence">
        ${[['system','Système'],['light','Clair'],['dark','Sombre']].map(([value,label]) => `<option value="${value}" ${P.set.theme === value ? 'selected' : ''}>${label}</option>`).join('')}
      </select></label>
      <label class="u-field"><span>Ton prénom <small>affiché dans la salutation</small></span><input type="text" class="u-name" maxlength="30" value="${esc(P.name)}" placeholder="Facultatif" autocomplete="given-name"></label>
      <div class="u-switch-row"><div><b>Objectif quotidien</b><small>Règle le plan du jour et l'anneau de l'accueil (${S.goalXP()} XP par jour)</small></div><div class="u-goalseg" role="radiogroup" aria-label="Objectif quotidien">${[15, 30, 45].map(m => `<button type="button" role="radio" data-goalset="${m}" aria-checked="${(P.goal || 15) === m}">${m} min</button>`).join('')}</div></div>
      <div class="u-switch-row"><div><b>Apparence</b><small>Par défaut, Uptime suit le réglage de ton système</small></div><div class="u-seg" role="group" aria-label="Apparence">${[['', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, l]) => `<button type="button" data-theme-set="${k}" aria-pressed="${U.theme() === k}">${l}</button>`).join('')}</div></div>
      <div class="u-switch-row"><div><b>Sons</b><small>Petits signaux sonores synthétisés</small></div><button type="button" class="u-switch" role="switch" data-set="snd" aria-checked="${P.set.snd !== false}" aria-label="Sons"><i></i></button></div>
      <div class="u-switch-row"><div><b>Animations</b><small>Désactivées automatiquement si ton système réduit les mouvements</small></div><button type="button" class="u-switch" role="switch" data-set="anim" aria-checked="${P.set.anim !== false}" aria-label="Animations"><i></i></button></div>
      ${S.storageOK() ? '' : '<p class="u-note">' + U.icon('bulb') + '<span>Le stockage local est indisponible ici : ta progression sera perdue en fermant la page. Pense à l\'exporter.</span></p>'}
    </section>
    <section class="u-card u-pad"><div class="u-cardh"><h2>Tes données</h2></div>
      <p class="mut u-small">${(U.account && U.account.dataText()) || 'Ta progression reste dans ce navigateur. Pour la sauvegarder ou la transférer, copie l\'export puis colle-le ailleurs.'}</p>
      <div class="u-data-act"><button type="button" class="btn go" data-export>${U.icon('copy')}Copier l'export</button><button type="button" class="btn ghost" data-import>${U.icon('upload')}Importer</button></div>
      <div class="u-imp" hidden><textarea rows="5" placeholder="Colle ici un export Uptime, ou une sauvegarde V1. Tu peux aussi déposer un fichier .json." aria-label="Données à importer"></textarea>
        <div class="u-imp-v1" hidden><label>Cours de cette sauvegarde V1 <select>${['ospf', 'vpn', 'bgp', 'auto'].map(c => `<option value="${c}">${esc(M.course(c).title)}</option>`).join('')}</select></label></div>
        <div class="u-data-act"><button type="button" class="btn" data-doimport>Importer ces données</button><span class="u-imp-msg mut" role="status"></span></div></div>
      ${v1.length ? `<div class="u-v1"><b>Progression V1 détectée</b><p class="mut u-small">${v1.map(x => `${esc(M.course(x.cid).title)} (${Object.keys(x.o.ch || {}).length} chapitres)`).join(', ')}</p><button type="button" class="btn soft sm" data-v1>Reprendre cette progression</button></div>` : ''}
      <details class="u-mark"><summary>Marquer des chapitres comme terminés</summary><p class="mut u-small">Pour reprendre une progression faite ailleurs (V1). Les cartes du chapitre rejoignent ta mémoire.</p>
        <select class="u-mark-c" aria-label="Cours">${ready.map(c => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select><ul class="u-mark-l"></ul></details>
      <button type="button" class="lnk u-danger" data-reset>${U.icon('reset')}Tout remettre à zéro</button>
    </section>
  </div>

  <section class="u-sec"><div class="u-sech"><h2>Certifications visées</h2></div>
    <div class="u-certs">${CAT.phases.filter(p => p.cert).map(p => { const f = M.phaseFrac(p.id); return `<div class="u-certc ${f >= 1 ? 'y' : ''}">${U.ring(f, 52, 4.5, '', U.icon('cert'))}<div><b>${esc(p.cert.name)}</b><span>${esc(p.cert.full)}</span><small>Phase ${p.n} · ${esc(p.when)} · ${U.pct(f)}</small></div></div>`; }).join('')}</div></section>

  <section class="u-sec"><div class="u-sech"><h2>Succès</h2><span class="mut">${got} / ${ach.length}</span></div>
    <div class="u-achs">${ach.map(a => `<div class="u-ach ${P.ach[a[0]] ? 'y' : ''}" title="${P.ach[a[0]] ? 'Débloqué le ' + new Date(P.ach[a[0]]).toLocaleDateString('fr-FR') : 'À débloquer'}"><span class="u-ach-ic">${U.icon(P.ach[a[0]] ? (a[3] || 'star') : 'lock')}</span><b>${esc(a[1])}</b><small>${esc(a[2])}</small>${a[4] ? `<em>${esc(M.course(a[4]) ? M.course(a[4]).title : a[4])}</em>` : ''}</div>`).join('')}</div></section>

  </div>`;

  const $ = s => U.$(s, main);
  { const cal = $('.u-cal'); if (cal) cal.scrollLeft = cal.scrollWidth; } // sur mobile : montrer les semaines récentes
  // réglages
  $('[data-settings]').onclick = () => {
    $('.u-settings').focus({ preventScroll: true });
    $('.u-settings').scrollIntoView({ block: 'start', behavior: U.reduced() ? 'auto' : 'smooth' });
  };
  $('.u-theme').onchange = e => { P.set.theme = e.target.value; S.save(true); U.applySettings(); };
  $('.u-name').addEventListener('change', e => { P.name = e.target.value.trim().slice(0, 30); S.save(); U.toast(`<span class="u-toast-ic">${U.icon('check')}</span><span><b>Prénom enregistré</b></span>`, '', 2000); });
  U.listen(main, 'click', async e => {
    const gs = e.target.closest('[data-goalset]');
    if (gs) { P.goal = +gs.dataset.goalset; S.save(); U.$$('[data-goalset]', main).forEach(b => b.setAttribute('aria-checked', String(b === gs))); const sm = gs.closest('.u-switch-row').querySelector('small'); if (sm) sm.textContent = `Règle le plan du jour et l'anneau de l'accueil (${S.goalXP()} XP par jour)`; U.sfx.tap(); return; }
    const th = e.target.closest('[data-theme-set]');
    if (th) { U.theme(th.dataset.themeSet); U.$$('[data-theme-set]', main).forEach(b => b.setAttribute('aria-pressed', String(b === th))); return; }
    const sw = e.target.closest('[data-set]');
    if (sw) { const k = sw.dataset.set; P.set[k] = P.set[k] === false; sw.setAttribute('aria-checked', String(P.set[k])); S.save(); U.applySettings(); U.shell.refresh(); if (k === 'snd' && P.set.snd) U.sfx.ok(); return; }
    if (e.target.closest('[data-export]')) { const ok = await U.copy(S.exportJSON()); U.toast(`<span class="u-toast-ic">${U.icon(ok ? 'check' : 'close')}</span><span><b>${ok ? 'Export copié' : 'Copie impossible'}</b><em>${ok ? 'Colle-le où tu veux pour le garder.' : 'Ton navigateur bloque le presse-papiers.'}</em></span>`); if (!ok) { const box = $('.u-imp'); box.hidden = false; const ta = U.$('textarea', box); ta.value = S.exportJSON(); ta.select(); } return; }
    if (e.target.closest('[data-import]')) { const b = $('.u-imp'); b.hidden = !b.hidden; if (!b.hidden) U.$('textarea', b).focus(); return; }
    if (e.target.closest('[data-doimport]')) {
      const txt = U.$('.u-imp textarea', main).value; if (!txt.trim()) { $('.u-imp-msg').textContent = 'Colle d\'abord un export (ou dépose un fichier .json).'; return; }
      const v1c = !$('.u-imp-v1').hidden ? U.$('.u-imp-v1 select', main).value : null;
      let pre; try { pre = JSON.parse(txt); } catch (er) { pre = null; }
      if (pre && pre.v === 2) { const ok = await U.dialog({ title: 'Remplacer ta progression ?', body: U.account && U.account.mode === 'account' ? 'L\'import remplace toute la progression enregistrée sur ton compte par celle de l\'export.' : 'L\'import remplace toute ta progression actuelle par celle de l\'export.', ok: 'Remplacer', danger: true }); if (!ok) return; }
      const res = S.importJSON(txt, v1c);
      if (res.v1) { $('.u-imp-v1').hidden = false; $('.u-imp-msg').textContent = res.msg; return; }
      $('.u-imp-msg').textContent = res.msg;
      if (res.ok) { U.emit('cards'); U.toast(`<span class="u-toast-ic">${U.icon('check')}</span><span><b>${esc(res.msg)}</b></span>`); U.route(); }
      return;
    }
    if (e.target.closest('[data-v1]')) { let n = 0; v1.forEach(x => { const r2 = S.importV1(x.cid, x.o); if (r2.ok) n++; }); U.toast(`<span class="u-toast-ic">${U.icon('check')}</span><span><b>Progression V1 reprise</b><em>${U.plural(n, 'cours')} mis à jour.</em></span>`); U.route(); return; }
    if (e.target.closest('[data-reset]')) { const ok = await U.dialog({ title: 'Tout remettre à zéro ?', body: 'XP, série, chapitres, missions et cartes seront effacés. Copie ton export avant si tu veux pouvoir revenir en arrière.', ok: 'Tout effacer', danger: true }); if (ok) { S.reset(); U.toast(`<span class="u-toast-ic">${U.icon('reset')}</span><span><b>Progression remise à zéro</b></span>`); location.hash = 'home'; } return; }
    const mk = e.target.closest('[data-mark]');
    if (mk) {
      const [cid, chid] = mk.dataset.mark.split('|'); const ch = M.chapter(cid, chid); const rec = S.chRec(cid, chid);
      if (!rec.fin) { rec.fin = Date.now(); for (let i = 0; i < ch.ns; i++) rec.done[i] = 1; rec.max = ch.ns - 1; const full = (U.reg[cid] || {}).chapters; const fch = full && full.find(x => x.id === chid); S.unlockCards(cid, fch || { id: chid, cards: ch.cards }); if (!rec.mxp) { rec.mxp = 1; S.addXP(ch.ns * 10 + 30, mk, ''); } U.emit('cards'); }
      else { delete rec.fin; }
      S.save(); marks(); return;
    }
  });
  // import par glisser-déposer
  const ta = U.$('.u-imp textarea', main);
  ta.addEventListener('dragover', e => { e.preventDefault(); ta.classList.add('drag'); });
  ta.addEventListener('dragleave', () => ta.classList.remove('drag'));
  ta.addEventListener('drop', e => { e.preventDefault(); ta.classList.remove('drag'); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { ta.value = rd.result; }; rd.readAsText(f); });
  ta.addEventListener('input', () => { $('.u-imp-v1').hidden = true; $('.u-imp-msg').textContent = ''; });
  // marquer des chapitres
  const marks = () => { const cid = $('.u-mark-c').value; const m = M.meta(cid); if (!m) return; $('.u-mark-l').innerHTML = m.ch.map(ch => { const d = S.chDone(cid, ch.id); return `<li><span><small>${esc(ch.name)}</small>${esc(ch.title)}</span><button type="button" class="btn sm ${d ? 'on' : 'ghost'}" data-mark="${cid}|${ch.id}" aria-pressed="${d}">${d ? U.icon('check') + 'Terminé' : 'Marquer terminé'}</button></li>`; }).join(''); };
  const sel = $('.u-mark-c'); if (sel) { sel.addEventListener('change', marks); marks(); }
};
})(window);

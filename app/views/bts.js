/* Uptime — BTS SIO SISR (#bts) : préparation aux trois blocs professionnels du diplôme.
   Section à part du parcours « responsable d'infra » et des certifications. Données : catalog.tracks (kind: 'diplome',
   un domaine = un bloc) et les cours track 'sisr' (year, sem, xdom, comp). Référence : tools/bts/SISR.md. */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;
const TID = 'sisr';
let filter = 'all'; // bloc affiché, gardé pendant la visite

// Épreuve de chaque bloc : forme, puis ce que le bloc veut dire en mots simples
const EXAMS = {
  b1: ['Oral de 40 minutes', 'Aider les utilisateurs, gérer le matériel, mettre un service en route.'],
  b2: ['Pratique et oral de 40 minutes, après 1\u00a0h\u00a030 de préparation', 'Installer et faire tourner des serveurs et des réseaux.'],
  b3: ['Étude de cas écrite de 4 heures', 'Protéger les données, les comptes et les machines.'],
};
// Périodes (champ sem des cours)
const SEMS = [
  [1, 'Semestre 1', 'Les bases, en partant de zéro : l\'ordinateur, Windows, Linux, le réseau, les bons réflexes.'],
  [2, 'Semestre 2', 'Tes premiers services et tes premiers équipements réseau.'],
  [3, '', 'Concevoir, faire tourner et défendre une infrastructure complète.'],
];
const COMPS = U.btsMod.COMPS;

const STATE = { soon: ['', 'lock', 'Bientôt'], ready: ['', '', 'À faire'], run: ['p', '', 'En cours'], done: ['y', 'check', 'Terminé'] };

// Départ : premier cours prêt dans l'ordre du catalogue ; ensuite, le cours commencé ou le prochain à faire
function startCard(cs) {
  const ready = cs.filter(c => c.status === 'ready'), begun = ready.some(c => M.courseStarted(c.id));
  if (!ready.length) return `<div class="u-card u-bts-go"><div><h2>Les premiers cours arrivent bientôt</h2><p>Le premier sera « ${esc(cs[0].title)} ». En attendant, regarde le programme et les épreuves pour savoir où tu vas.</p></div><button type="button" class="btn big" data-prog>Voir le programme</button></div>`;
  const c = begun ? ready.find(x => M.courseStarted(x.id) && !M.courseDone(x.id)) || ready.find(x => !M.courseDone(x.id)) : ready[0];
  if (!c) return `<div class="u-card u-bts-go"><div><h2>Tous les cours prêts sont terminés</h2><p>${ready.length < cs.length ? 'La suite arrive bientôt. ' : ''}Garde tes acquis au chaud avec les cartes de révision.</p></div><a class="btn big go" href="#review">${U.icon('memory')}Réviser</a></div>`;
  return `<div class="u-card u-bts-go"><div><h2>${esc(c.title)}</h2><p>${esc(c.sub)}</p></div><a class="btn big go" href="#c-${c.id}">${U.icon('play')}${begun ? 'Continuer' : 'Commencer ici'}</a></div>`;
}

U.views.bts = main => {
  const t = M.track(TID), cs = M.trackCourses(TID);
  if (!t || !cs.length) { main.innerHTML = '<div class="u-page"><div class="u-empty"><h3>Cette préparation n\'est pas encore disponible.</h3><a class="btn" href="#home">Revenir à l\'accueil</a></div></div>'; return; }
  const seen = M.compsSeen(TID), f = M.trackFrac(t), doneOf = l => l.filter(c => M.courseDone(c.id)).length;
  const open = new Set(U.$$('.u-bts-comp[open]', main).map(d => d.dataset.k)); // garde les compétences dépliées si la page se redessine

  const blockCard = d => { const [form, plain] = EXAMS[d.id] || ['', ''], l = cs.filter(c => c.xdom === d.id), fr = M.xdomFrac(t, d.id);
    return `<li class="u-card u-bts-b"><div class="u-xcard-h"><div><small>${esc(d.n)}</small><h3>${esc(d.name)}</h3></div>${U.ring(fr, 56, 5, '', `<b class="u-num">${Math.round(fr * 100)}%</b>`)}</div>
      <p>${esc(plain)}</p><div class="u-bts-ex"><b>Épreuve ${esc(d.exam)}</b><span>${esc(form)}</span><span>Coefficient ${d.weight}</span></div>
      <span class="u-bts-n">${doneOf(l)} / ${l.length} cours terminés</span></li>`; };

  const row = c => { const st = U.ui.statusOf(c.id), [cls, ic, txt] = STATE[st], d = t.domains.find(x => x.id === c.xdom), tag = st === 'soon' ? 'div' : 'a';
    return `<li data-b="${esc(c.xdom)}"><${tag} class="u-lab ${cls} ${st === 'soon' ? 'soon' : ''}" ${st === 'soon' ? '' : `href="#c-${c.id}"`}><span class="u-lab-n u-num">${cs.indexOf(c) + 1}</span><span class="u-lab-t"><small class="u-xdom">${d ? esc(d.n) : ''}</small><b>${esc(c.title)}</b><small>${esc(c.sub)}</small></span><span class="u-lab-s">${ic ? U.icon(ic) : ''}${st === 'run' ? `En cours · ${U.pct(M.courseFrac(c.id))}` : txt}</span></${tag}></li>`; };
  const period = ([sem, name, goal]) => { const l = cs.filter(c => c.sem === sem); if (!l.length) return '';
    const y = (t.years || []).find(x => x.id === l[0].year), n = doneOf(l), p = l.reduce((a, c) => a + M.courseFrac(c.id), 0) / l.length;
    return `<section class="u-phase u-bts-sem" aria-labelledby="bs-${sem}"><div class="u-ph-side"><h3 id="bs-${sem}">${esc(y ? y.name : '')}${name ? `<span>${name}</span>` : ''}</h3><p>${goal}</p>
        <div class="u-ph-prog"><div class="u-bar"><i style="width:${(p * 100).toFixed(1)}%"></i></div><small>${n} / ${l.length} cours terminés</small></div></div>
      <div class="u-ph-main"><ol class="u-labs u-xcourses">${l.map(row).join('')}</ol><p class="u-ph-none mut" hidden>Aucun cours de ce bloc dans cette période.</p></div></section>`; };

  const comp = ([k, name, subs]) => { const codes = Object.keys(subs).map(x => `${k}.${x}`), n = codes.filter(x => seen.has(x)).length;
    return `<details class="u-bts-comp" data-k="${k}" ${open.has(k) ? 'open' : ''}><summary><span class="u-xd-n u-num">${k}</span><b>${esc(name)}</b><span class="u-bts-cn">${n} / ${codes.length} ${n > 1 ? 'vues' : 'vue'}</span>${U.icon('chevron')}</summary>
      <ul>${codes.map(x => { const y = seen.has(x), l = cs.filter(c => (c.comp || []).includes(x));
        return `<li class="${y ? 'y' : ''}"><i>${y ? U.icon('check') : ''}</i><span><b>${esc(subs[x.slice(-1)])}</b><small>${y ? 'Vue' : 'Pas encore vue'}${l.length ? ` · Cours : ${l.map(c => c.status === 'ready' ? `<a href="#c-${c.id}">${esc(c.title)}</a>` : esc(c.title)).join(' ; ')}` : ''}</small></span></li>`; }).join('')}</ul></details>`; };

  // Modules d'épreuve (app/views/bts-*.js) : « À venir » tant que leur contenu n'est pas prêt (champ ready)
  const moduleCard = d => { const p = U.btsMod.prog(d.id);
    return `<li><a class="${d.ready ? 'on' : ''}" href="#bts-${d.id}"><div class="u-bts-mh"><span class="u-bts-mi">${U.icon(d.icon)}</span>${d.ready ? `<span class="u-chip ${p.done ? 'sig' : ''}">${p.done ? U.pct(p.frac) : 'À faire'}</span>` : `<span class="u-chip">${U.icon('lock')}À venir</span>`}</div><small>${esc(d.kicker)}</small><h3>${esc(d.name)}</h3><p>${esc(d.text)}</p>${p.done ? `<div class="u-bar" role="img" aria-label="Avancement : ${U.pct(p.frac)}"><i style="width:${(p.frac * 100).toFixed(1)}%"></i></div>` : ''}</a></li>`; };

  main.innerHTML = `<div class="u-page u-road u-xcert u-bts u-h" style="--h:${t.hue}">
    <header class="u-road-h"><div><h1 class="u-h1">BTS SIO SISR</h1><p class="u-lead">Prépare chez toi, à ton rythme, la partie informatique du BTS Services informatiques aux organisations, option réseaux et systèmes. On part de zéro : aucune connaissance n'est demandée.</p></div>
      <div class="u-road-tot">${U.ring(f, 84, 7, '', `<b class="u-num">${Math.round(f * 100)}%</b>`)}<span><b>Préparation</b><br>moyenne des<br>trois blocs</span></div></header>
    ${startCard(cs)}
    <div class="u-note u-bts-real">${U.icon('server')}<div><b>Il te faudra aussi du vrai matériel</b><p>Le simulateur d'Uptime sert à t'entraîner. Les réalisations que tu présentes en E5 et en E6 doivent être faites sur de vrais équipements ou de vraies machines, y compris virtuelles : le règlement refuse une simple simulation (annexe II.E). Demande tôt à ton centre d'examen quel matériel sera disponible.</p></div></div>

    <section class="u-sec" aria-labelledby="bb-h"><div class="u-sech"><h2 id="bb-h">Trois blocs, trois épreuves</h2></div>
      <ul class="u-bts-bs">${t.domains.map(blockCard).join('')}</ul>
      <p class="mut u-bts-old">Dans les documents d'avant 2025, ces épreuves s'appellent E4, E5 et E6. Les matières générales (français, anglais, maths, économie et droit) ne sont pas traitées ici.</p></section>

    <section class="u-sec" id="bts-prog" aria-labelledby="bc-h" tabindex="-1"><div class="u-sech"><h2 id="bc-h">Programme</h2><span class="mut">${doneOf(cs)} / ${cs.length} cours terminés</span></div>
      <p class="mut u-xhint">L'ordre est conseillé, surtout si tu débutes. Chaque cours prêt s'ouvre librement.</p>
      <div class="u-filters" role="group" aria-label="Filtrer par bloc"><button type="button" data-f="all">Tous<span>${cs.length}</span></button>${t.domains.map(d => `<button type="button" data-f="${d.id}">${esc(d.n)}<span>${cs.filter(c => c.xdom === d.id).length}</span></button>`).join('')}</div>
      ${SEMS.map(period).join('')}</section>

    <section class="u-sec" aria-labelledby="bk-h"><div class="u-sech"><h2 id="bk-h">Compétences du diplôme</h2><span class="mut">${U.plural(seen.size, 'vue')} sur ${COMPS.reduce((a, c) => a + Object.keys(c[2]).length, 0)}</span></div>
      <p class="mut u-xhint">Une compétence est « vue » quand tu as terminé un cours qui la travaille. Seul le jury peut dire si tu la maîtrises.</p>
      <div class="u-bts-cs">${t.domains.map(d => `<div class="u-card"><h3>${esc(d.n)} : ${esc(d.name)}</h3>${COMPS.filter(c => c[0][1] === d.id[1]).map(comp).join('')}</div>`).join('')}</div></section>

    <section class="u-sec" aria-labelledby="bm-h"><div class="u-sech"><h2 id="bm-h">Se préparer aux épreuves</h2></div>
      <ul class="u-bts-ms">${U.btsMod.list().map(moduleCard).join('')}</ul></section>

    <p class="mut u-bts-legal">Préparation indépendante, écrite à partir du référentiel officiel. Uptime ne délivre pas le diplôme.</p>
  </div>`;
  U.typo(main);

  const apply = () => {
    U.$$('[data-f]', main).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === filter)));
    U.$$('.u-bts-sem', main).forEach(s => { const l = U.$$('[data-b]', s); l.forEach(x => { x.hidden = filter !== 'all' && x.dataset.b !== filter; }); U.$('.u-ph-none', s).hidden = l.some(x => !x.hidden); });
  };
  apply();
  U.listen(main, 'click', e => {
    const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; U.sfx.tap(); apply(); return; }
    if (e.target.closest('[data-prog]')) { const s = U.$('#bts-prog', main); s.scrollIntoView({ behavior: U.reduced() ? 'auto' : 'smooth', block: 'start' }); s.focus({ preventScroll: true }); }
  });
};
})(window);

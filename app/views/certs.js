/* Uptime — Certifications : liste des certifications préparées (#certs) et page d'une certification (#cert-<id>).
   Section à part du parcours « responsable d'infra » : ses cours ne comptent pas dans le parcours et se commencent
   dans n'importe quel ordre. Données : catalog.tracks (examen, domaines pondérés, prérequis). */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;

const STATE = { soon: ['', 'lock', 'Bientôt'], ready: ['', '', 'À faire'], run: ['p', '', 'En cours'], done: ['y', 'check', 'Terminé'] };
const stText = (cid, st) => st === 'run' ? `En cours · ${U.pct(M.courseFrac(cid))}` : STATE[st][2];
const facts = t => `<div class="u-xfacts"><span class="u-chip">${U.icon('cert')}Examen ${esc(t.exam)}</span><span class="u-chip">Version ${esc(t.version)}</span><span class="u-chip">${U.icon('clock')}${t.minutes > 300 ? `${Math.floor(t.minutes / 60)} h${t.minutes % 60 ? ' ' + String(t.minutes % 60).padStart(2, '0') : ''}` : `${t.minutes} min`}</span></div>`;
const prep = (t, size, sw) => { const f = M.trackFrac(t); return U.ring(f, size, sw, '', `<b class="u-num">${Math.round(f * 100)}%</b>`); };

// Accès au lab blanc du CCIE (app/lab.js), qui remplace l'examen blanc : un lab de 4 h, pas un QCM
const labCard = () => {
  if (!U.lab.open()) return `<div class="u-milestone u-xexam"><span class="u-ms-ic">${U.icon('clock')}</span><div><b>Lab blanc : bientôt</b><span>Un entraînement de 4 heures au format Uptime, deux fois plus court que l'examen : un module Design, puis un module au clavier.</span></div></div>`;
  const run = U.lab.run(), h = U.lab.hist()[0];
  return `<a class="u-milestone u-xexam" href="#lab-ccie"><span class="u-ms-ic">${U.icon('clock')}</span><div><b>${run ? 'Lab blanc en cours' : 'Lab blanc (4 h)'}</b><span>${run ? (run.ph === 'pause' ? 'Le module Deploy, Operate and Optimize t\'attend.' : run.ph === 'end' ? 'Ton bilan t\'attend.' : 'Le chronomètre tourne : reprends où tu en étais.') : 'Format Uptime, deux fois plus court que l\'examen : un module Design, puis un module au clavier. Chaque partie se lance aussi seule.'}${h && !run ? ` Dernière note : ${U.pct(U.lab.note(h))}.` : ''}</span></div>${U.icon('arrow')}</a>`;
};
// Accès à l'examen blanc (app/exam.js), s'il existe pour cette certification
const examCard = t => {
  if (t.id === U.lab.TID) return labCard();
  if (t.id === 'oscp') return `<div class="u-milestone u-xexam"><span class="u-ms-ic">${U.icon('clock')}</span><div><b>Examen blanc pratique : bientôt</b><span>Un entraînement au format Uptime, bien plus court que l'examen : 4 heures d'attaque sur des machines simulées, puis 1 h 30 pour rendre un rapport que l'on peut rejouer.</span></div></div>`;
  if (!U.exam.has(t.id)) return `<div class="u-milestone u-xexam"><span class="u-ms-ic">${U.icon('clock')}</span><div><b>Examen blanc : bientôt</b><span>Un entraînement de ${t.minutes} minutes, réparti entre les domaines comme l'examen.</span></div></div>`;
  const run = U.exam.running(t.id), h = U.exam.rec(t.id).hist[0];
  return `<a class="u-milestone u-xexam" href="#exam-${t.id}"><span class="u-ms-ic">${U.icon('clock')}</span><div><b>${run ? 'Examen blanc en cours' : 'Examen blanc'}</b><span>${run ? 'Le chronomètre tourne : reprends où tu en étais.' : 'Des questions réparties entre les domaines comme l\'examen, chronométrées, ou un entraînement par domaine.'}${h && !run ? ` Dernière note : ${U.pct(h.ok / h.n)}.` : ''}</span></div>${U.icon('arrow')}</a>`;
};

U.views.certs = main => {
  const T = (U.catalog.tracks || []).filter(t => !M.isDiploma(t)); // un diplôme a sa propre section (#bts)
  main.innerHTML = `<div class="u-page u-road u-xcert">
    <header><h1 class="u-h1">Certifications</h1><p class="u-lead">Des préparations à part du parcours responsable d'infra : leurs cours ne comptent pas dans ta progression du parcours et se suivent dans l'ordre que tu veux.</p></header>
    <div class="u-xlist">${T.map(t => { const cs = M.trackCourses(t.id), n = cs.filter(c => c.status === 'ready').length;
      return `<a class="u-card u-xcard u-h" style="--h:${t.hue}" href="#cert-${t.id}"><div class="u-xcard-h"><div><small>${esc(t.vendor)}</small><h2>${esc(t.name)}</h2></div>${prep(t, 56, 5)}</div>
        <p>${esc(t.desc)}</p>${facts(t)}<span class="u-xcard-f">${cs.length} cours, ${n ? `${n} jouable${n > 1 ? 's' : ''}` : 'bientôt jouables'} · ${t.domains.length} domaines${U.icon('arrow')}</span></a>`; }).join('')}</div>
  </div>`;
  U.typo(main);
};

U.views.cert = (main, r) => {
  const t = M.track(r.tid);
  if (!t) { main.innerHTML = '<div class="u-page"><div class="u-empty"><h3>Cette certification n\'existe pas.</h3><a class="btn" href="#certs">Voir les certifications</a></div></div>'; return; }
  const cs = M.trackCourses(t.id), done = cs.filter(c => M.courseDone(c.id)).length, mxw = Math.max(...t.domains.map(d => d.weight));
  const needs = t.needs.map(M.course).filter(Boolean), needsOk = needs.filter(c => M.courseDone(c.id)).length;

  const domRow = d => { const n = cs.filter(c => c.xdom === d.id).length, f = M.xdomFrac(t, d.id);
    return `<li><span class="u-xd-n u-num">${esc(d.n)}</span><span class="u-xd-t"><b>${esc(d.name)}</b><small>${n} cours</small></span><span class="u-xd-w"><b class="u-num">${d.weight} %</b> de l'examen</span>
      <span class="u-xd-b"><span class="u-bar" style="width:${(d.weight / mxw * 100).toFixed(1)}%"><i style="width:${(f * 100).toFixed(1)}%"></i></span></span><span class="u-xd-p u-num" aria-label="Avancement : ${U.pct(f)}">${U.pct(f)}</span></li>`; };
  const courseRow = (c, i) => { const st = U.ui.statusOf(c.id), [cls, ic] = STATE[st], d = t.domains.find(x => x.id === c.xdom), tag = st === 'soon' ? 'div' : 'a';
    return `<li><${tag} class="u-lab ${cls} ${st === 'soon' ? 'soon' : ''}" ${st === 'soon' ? '' : `href="#c-${c.id}"`}><span class="u-lab-n u-num">${i + 1}</span><span class="u-lab-t"><small class="u-xdom">${d ? `${esc(d.n)} ${esc(d.name)}` : ''}</small><b>${esc(c.title)}</b><small>${esc(c.sub)}</small></span><span class="u-lab-s">${ic ? U.icon(ic) : ''}${stText(c.id, st)}</span></${tag}></li>`; };
  const needRow = c => { const st = U.ui.statusOf(c.id);
    return `<a class="u-h" style="--h:${M.hue(c.id)}" href="${st === 'soon' ? '#roadmap' : '#c-' + c.id}"><span class="u-dot"></span><b>${esc(c.title)}</b><span class="u-chip ${st === 'done' || st === 'run' ? 'sig' : ''}">${st === 'done' ? U.icon('check') : ''}${stText(c.id, st)}</span></a>`; };

  main.innerHTML = `<div class="u-page u-road u-xcert u-h" style="--h:${t.hue}">
    <nav class="u-crumb" aria-label="Fil d'Ariane"><a href="#certs">Certifications</a>${U.icon('right')}<span>${esc(M.trackName(t))}</span></nav>
    <header class="u-road-h"><div><h1 class="u-h1">${esc(t.name)}</h1><p class="u-lead">${esc(t.desc)}</p>${facts(t)}</div>
      <div class="u-road-tot">${prep(t, 84, 7)}<span><b>Préparation</b><br>moyenne des domaines,<br>selon leur poids</span></div></header>
    <p class="u-note">${U.icon('bulb')}<span>${esc(t.note)}</span></p>

    <section class="u-sec" aria-labelledby="xd-h"><div class="u-sech"><h2 id="xd-h">Domaines de l'examen</h2><span class="mut">plus la barre est longue, plus le domaine pèse</span></div>
      <ol class="u-card u-xdoms">${t.domains.map(domRow).join('')}</ol></section>

    <section class="u-sec" aria-labelledby="xc-h"><div class="u-sech"><h2 id="xc-h">Cours</h2><span class="mut">${done} / ${cs.length} terminés</span></div>
      <p class="mut u-xhint">L'ordre est conseillé : chaque cours jouable s'ouvre librement.</p>
      <ol class="u-labs u-xcourses">${cs.map(courseRow).join('')}</ol>
      ${examCard(t)}</section>

    ${needs.length ? `<section class="u-sec" aria-labelledby="xn-h"><div class="u-sech"><h2 id="xn-h">Prérequis</h2><span class="mut">${needsOk} / ${needs.length} terminés</span></div>
      <p class="mut u-xhint">Les cours du parcours sur lesquels cette préparation s'appuie. Rien n'est bloqué si tu connais déjà ces sujets.</p>
      <div class="u-rev-courses">${needs.map(needRow).join('')}</div></section>` : ''}
  </div>`;
  U.typo(main);
};
})(window);

/* Uptime — module E6 « Épreuve pratique » (#bts-e6) : fiches de réalisation, dix épreuves au vrai rythme, version de 25 minutes,
   questions de jury, jour J. Données : bts/e6/ (un fichier par épreuve). Bibliothèque commune : app/bts-mod.js.
   L'application ne simule pas la réalisation : elle se fait dans le labo de l'apprenant (#bts-labo), qui coche ce qu'il a obtenu. */
(function (G) {
'use strict';
const U = G.Uptime, BM = U.btsMod, esc = U.esc, fmt = BM.fmt;
const MOD = 'e6';
BM.define({ id: MOD, ready: true, icon: 'terminal', kicker: 'Épreuve E6', name: 'Épreuve pratique', text: 'Décrire tes deux réalisations, puis t\'exercer au rythme de l\'épreuve, chronomètre en main.',
  full: sub => /^(ep-[a-z]+-[1-4]|ct-[a-z]+)$/.test(sub) });

const TABS = [['', 'Accueil'], ['fiches', 'Mes deux fiches'], ['epreuves', 'Épreuves complètes'], ['courtes', '25 minutes'], ['questions', 'Questions de jury'], ['jour-j', 'Le jour J']];
const PHASES = [
  { n: 1, name: 'Préparation 1', secs: 1800, time: '30 min', what: 'Étudie la demande sur papier, sans toucher aux machines.' },
  { n: 2, name: 'Entretien 1', secs: 1200, time: '20 min', what: 'Présente ton analyse et réponds, à voix haute.' },
  { n: 3, name: 'Réalisation', secs: 3600, time: '1 h', what: 'Construis la solution dans ton labo, seul.' },
  { n: 4, name: 'Entretien 2', secs: 1200, time: '20 min', what: 'Fais la recette, justifie, réponds aux questions.' },
];
const BLOC = BM.COMPS.filter(c => c[0].startsWith('B2.'));
const CODES = BM.comps(2);
const data = n => BM.data(MOD, n);
const annexe = () => (BM.data('labo', 'annexe') || []).flatMap(([, l]) => l);
const li = l => `<ul class="bx-list">${l.map(x => `<li>${fmt(x)}</li>`).join('')}</ul>`;
const paras = l => l.map(x => `<p>${fmt(x)}</p>`).join('');
const phaseIds = x => PHASES.map(p => `ep-${x.id}-${p.n}`);
const count = ids => `${ids.filter(i => BM.done(MOD, i)).length} / ${ids.length}`;
const counter = ids => `<span data-n="${ids.join(' ')}">${count(ids)}</span>`;
const det = (title, body, cls = 'bx-det') => `<details class="${cls}"><summary>${title}${U.icon('chevron')}</summary><div class="e6-in">${body}</div></details>`;
const code = c => `<div class="e6-code"><pre tabindex="0"><code>${esc(c)}</code></pre><button type="button" class="btn sm ghost" data-copy>${U.icon('copy')}Copier</button></div>`;

function allSteps() {
  return [...data('epreuves').flatMap(x => [...phaseIds(x), ...x.obj.map(o => o[0])]), ...data('epreuves').map(x => 'ct-' + x.id), ...data('fiche').checks.map(c => c[0]), ...data('jour').before.map(c => c[0])];
}

U.views['bts-e6'] = (main, r) => {
  const sub = r.sub, ep = /^ep-([a-z]+)(?:-([1-4]))?$/.exec(sub), ct = /^ct-([a-z]+)$/.exec(sub);
  const known = ['vlan', 'dhcp', 'annuaire', 'deploy', 'sauve', 'superv', 'ha', 'vpn', 'dmz', 'script'];
  const id = ep && known.includes(ep[1]) ? ep[1] : '', cid = ct && known.includes(ct[1]) ? ct[1] : '';
  const files = ['epreuves', 'fiche', 'jour', ...(id ? ['ep-' + id] : []), ...(cid || sub === 'courtes' ? ['courtes'] : []), ...(sub === 'questions' ? ['questions'] : [])];
  const draw = () => {
    BM.steps(MOD, allSteps());
    const E = data('epreuves'), x = E.find(e => e.id === (id || cid));
    const nf = /^fiche-([12])$/.exec(sub);
    const page = id ? (ep[2] ? phase(x, data('ep-' + id), PHASES[ep[2] - 1]) : epreuve(x, data('ep-' + id)))
      : cid ? courte(x, data('courtes').find(c => c.id === cid))
      : nf ? fiche(+nf[1]) : sub === 'fiches' ? fiches() : sub === 'epreuves' ? epreuves(E) : sub === 'courtes' ? courtes(E)
      : sub === 'questions' ? questions() : sub === 'jour-j' ? jour() : accueil(E);
    const tab = id ? 'epreuves' : cid ? 'courtes' : nf ? 'fiches' : TABS.some(t => t[0] === sub) ? sub : '';
    main.innerHTML = BM.page(MOD, { ...page, crumb: tab ? page.crumb || page.title : '', body: (page.bare ? '' : BM.tabs(MOD, tab, TABS)) + page.body });
    BM.bind(main, MOD, {
      onStep: () => U.$$('[data-n]', main).forEach(b => { b.textContent = count(b.dataset.n.split(' ')); }),
      onText: () => { if (page.onText) page.onText(main); }, onRate: () => { if (page.onRate) page.onRate(main); },
    });
    U.listen(main, 'click', e => { const b = e.target.closest('[data-copy]'); if (b) copy(b); });
    if (page.after) page.after(main);
    const on = U.$('.bx-tabs [aria-current],.e6-nav [aria-current]', main); if (on) { const bar = on.parentElement; bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 16; }
  };
  // Les listes du module labo (annexe II.E, réalisations types) sont utiles, pas indispensables : sans elles, la page s'affiche quand même.
  const extra = () => { if (BM.data('labo', 'annexe') && BM.data('labo', 'realisations')) { draw(); return; } BM.load('labo', ['annexe', 'realisations']).catch(() => {}).then(() => { if (U.currentRoute() === r) draw(); }); };
  BM.open(main, r, files, extra);
};
async function copy(b) {
  const pre = U.$('pre', b.parentElement); let ok = false;
  try { await navigator.clipboard.writeText(pre.textContent); ok = true; } catch (e) { const s = G.getSelection(), g = document.createRange(); g.selectNodeContents(pre); s.removeAllRanges(); s.addRange(g); }
  b.lastChild.textContent = ok ? 'Copié' : 'Sélectionné';
  setTimeout(() => { b.lastChild.textContent = 'Copier'; }, 1600);
}

// ------------------------------------------------------------ accueil
function accueil(E) {
  const go = (h, t, s, n) => `<li><a href="#bts-e6-${h}"><b>${t}</b><span>${s}</span>${n ? `<small>${n}</small>` : ''}</a></li>`;
  return { lead: 'Le jury part d\'une de tes deux réalisations et te demande de la faire évoluer. Tu analyses, tu construis, tu prouves. Ici, tu prépares tes fiches et tu t\'exerces au vrai rythme.', body: `
    ${BM.real('Pour la construire chez toi, pas à pas : [Monter son labo](#bts-labo).')}
    ${BM.sec('exam', 'L\'épreuve en quatre temps', `<ol class="e6-run">${PHASES.map(p => `<li><span class="u-num">${p.time}</span><b>${p.name}</b><p>${p.what}</p></li>`).join('')}</ol>
      <p class="mut bx-small">Durées des entretiens : 20 minutes au plus. Coefficient 4. Règles de la session 2026 : vérifie la circulaire de ta session.</p>`)}
    ${BM.sec('go', 'Par où commencer', `<ul class="e6-links">
      ${go('fiches', 'Remplir tes deux fiches', 'Rubrique par rubrique, avec la couverture du bloc 2 et la liste de l\'annexe II.E.', counter(data('fiche').checks.map(c => c[0])) + ' contrôles')}
      ${go('courtes', 'T\'exercer 25 minutes', 'Une situation, trois questions, tes tests. Sans matériel, aussi souvent que tu veux.', counter(E.map(x => 'ct-' + x.id)) + ' thèmes')}
      ${go('epreuves', 'Passer une épreuve complète', 'Dix sujets d\'entraînement au vrai rythme : 2 h 10 chacun, dans ton labo.', counter(E.flatMap(phaseIds)) + ' étapes')}
      ${go('questions', 'Répondre au jury', '63 questions sur le bloc 2, tirées au sort, avec ton bilan par compétence.')}
      ${go('jour-j', 'Préparer le jour J', 'Le déroulement, ce qui est permis, ton matériel, les pénalités.', counter(data('jour').before.map(c => c[0])) + ' préparatifs')}</ul>`)}
    ${BM.sec('plan', 'Un rythme qui marche', li(['**Dès maintenant** : choisis tes deux réalisations et remplis la première fiche au fur et à mesure du montage.', '**Chaque semaine** : une version de 25 minutes et cinq questions de jury, à voix haute.', '**Dans les deux derniers mois** : une épreuve complète par semaine, en commençant par les thèmes de tes réalisations.', '**La dernière semaine** : plus de nouveauté. Tu relis tes fiches et tu répètes tes démonstrations.']))}
    ${BM.panel()}` };
}

// ------------------------------------------------------------ fiches : textes et cases dans le navigateur seulement (BM.text)
const marks = (n, kind) => { const v = BM.text.get(MOD, `f${n}.${kind}`, []), ok = kind === 'comp' ? CODES : annexe().map(a => a.id); return Array.isArray(v) ? v.filter(x => typeof x === 'string' && (!ok.length || ok.includes(x))) : []; };
const val = (n, k) => { const v = BM.text.get(MOD, `f${n}.${k}`, ''); return typeof v === 'string' ? v : ''; };
const mark = (n, kind, id, label, hide = false) => `<label class="e6-mark"><input type="checkbox" data-mark="f${n}.${kind}" value="${esc(id)}" ${marks(n, kind).includes(id) ? 'checked' : ''}><span${hide ? ' class="e6-sr"' : ''}>${label}</span></label>`;
function onMarks(main, then) {
  U.listen(main, 'change', e => {
    const x = e.target.closest('[data-mark]'); if (!x) return;
    const [, n, kind] = /^f([12])\.(\w+)$/.exec(x.dataset.mark), set = new Set(marks(n, kind)); if (x.checked) set.add(x.value); else set.delete(x.value);
    if (!BM.text.set(MOD, x.dataset.mark, set.size ? [...set] : null)) warnFull(main); U.sfx.tap(); then(main);
  });
}
const warnFull = main => { const p = U.$('[data-full]', main); if (p) p.textContent = 'Non enregistré : le navigateur refuse. Exporte tes textes, puis libère de la place.'; };
function coverage() {
  const a = marks(1, 'comp'), b = marks(2, 'comp'), miss = CODES.filter(c => !a.includes(c) && !b.includes(c)), n = CODES.length - miss.length;
  return `<p class="e6-cov ${miss.length ? '' : 'ok'}"><b class="u-num">${n} / ${CODES.length}</b><span>${!n ? 'Rien de coché pour l\'instant. Commence par la fiche que tu connais le mieux.' : miss.length > 6 ? `Il manque encore ${miss.length} compétences : ${miss.join(', ')}.` : miss.length ? `Il manque : ${miss.map(c => `${esc(BM.compName(c))} <small>${c}</small>`).join(' ; ')}.` : 'Tes deux réalisations couvrent ensemble tout le bloc 2, d\'après tes cases. Prépare un exemple concret pour chacune.'}</span></p>`;
}
function annexeState() {
  const all = annexe(), a = marks(1, 'annexe'), b = marks(2, 'annexe'), n = all.filter(x => a.includes(x.id) || b.includes(x.id)).length;
  return all.length ? `<p class="e6-cov ${n === all.length ? 'ok' : ''}"><b class="u-num">${n} / ${all.length}</b><span>éléments présents dans l'environnement de tes réalisations, d'après tes cases.</span></p>` : '';
}
function matrix(kind, groups, cap) {
  return `<table class="e6-mat"><caption class="e6-sr">${cap}</caption><thead><tr><th scope="col">${kind === 'comp' ? 'Compétence du bloc 2' : 'Élément demandé'}</th><th scope="col">Fiche 1</th><th scope="col">Fiche 2</th></tr></thead>
    ${groups.map(([name, rows]) => `<tbody><tr class="e6-grp"><th colspan="3" scope="colgroup">${esc(name)}</th></tr>${rows.map(([id, t, more]) => `<tr><th scope="row">${t}${more ? `<small>${more}</small>` : ''}</th>${[1, 2].map(n => `<td>${mark(n, kind, id, `Fiche ${n} : ${t}`, true)}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')}</table>`;
}
const compRows = () => BLOC.map(([k, name, subs]) => [`${k} ${name}`, Object.entries(subs).map(([l, t]) => [`${k}.${l}`, esc(t), `${k}.${l}`])]);
function fiches() {
  const f = data('fiche'), R = BM.data('labo', 'realisations') || [];
  const card = n => { const done = f.fields.filter(x => val(n, x.key).trim()).length;
    return `<li><a class="u-card" href="#bts-e6-fiche-${n}"><small>Réalisation ${n}</small><h3>${val(n, 'titre').trim() ? esc(val(n, 'titre').trim().slice(0, 140)) : 'Sans intitulé pour l\'instant'}</h3><span>${done} rubriques remplies sur ${f.fields.length}</span></a></li>`; };
  const refresh = main => { U.$('[data-cov]', main).innerHTML = coverage(); const a = U.$('[data-ann]', main); if (a) a.innerHTML = annexeState(); U.typo(U.$('[data-cov]', main)); };
  return { title: 'Tes deux fiches de réalisation', crumb: 'Mes deux fiches', lead: 'Chaque fiche décrit une réalisation menée pour de vrai. Ensemble, elles doivent montrer toutes les compétences du bloc 2.', body: `
    <aside class="u-note e6-note">${U.icon('flag')}<div><b>Ce que tu rends est le modèle officiel de ta session.</b> Ces pages servent à écrire et à vérifier tes textes. Tu les recopies ensuite sur le document fourni par ton académie ou ton centre.</div></aside>
    <ul class="e6-two e6-cards">${[1, 2].map(card).join('')}</ul>
    <p data-full class="e6-warn" role="status"></p>
    ${BM.sec('cov', 'Couverture du bloc 2', `<p class="mut u-xhint">Coche une compétence quand tu peux répondre à : « Montrez-moi où vous l'avez fait. »</p><div data-cov role="status">${coverage()}</div>${matrix('comp', compRows(), 'Compétences du bloc 2 couvertes par chaque fiche')}`)}
    ${BM.sec('ann', 'Ton environnement et l\'annexe II.E', annexe().length ? `<p class="mut u-xhint">Coche ce qui existe vraiment dans l'environnement de chaque réalisation. Un environnement non conforme pouvait coûter jusqu'à 15 points à la session 2026.</p><div data-ann role="status">${annexeState()}</div>
      ${det('Ouvrir la liste de contrôle', matrix('annexe', BM.data('labo', 'annexe').map(([g, l]) => [g, l.map(x => [x.id, esc(x.need), BM.done('labo', x.id) ? 'Coché dans ton labo' : ''])]), 'Éléments de l\'annexe II.E présents dans chaque réalisation'))}
      <p class="mut bx-small">Comment monter chaque élément : [Annexe II.E du module labo](#bts-labo-annexe).</p>`.replace(/\[([^\]]+)\]\((#[a-z-]+)\)/, '<a href="$2">$1</a>') : '<p>La liste n\'a pas pu être chargée. Elle est aussi dans <a href="#bts-labo-annexe">le module labo</a>.</p>')}
    ${BM.sec('idees', 'Choisir tes réalisations', `<p>Six projets guidés t'attendent dans le module labo, avec le matériel, les étapes et les preuves à garder.</p>
      ${R.length ? `<ul class="e6-links">${R.map(x => `<li><a href="#bts-labo-r-${esc(x.id)}"><b>${esc(x.title)}</b><span>Dès le palier ${x.palier}, environ ${esc(x.time)}. ${x.comp.length} compétences sur ${CODES.length}.</span></a></li>`).join('')}</ul>` : '<p><a href="#bts-labo-realisations">Voir les six réalisations</a></p>'}
      <div class="e6-gap">${BM.editor(MOD, { key: 'idees', label: 'Mes deux réalisations possibles', hint: 'Pour chacune : le besoin de l\'organisation, ce que tu montes, le matériel.' })}</div>`)}
    ${BM.sec('ctl', 'Avant de rendre ton dossier', BM.checks(MOD, f.checks), counter(f.checks.map(c => c[0])))}
    ${BM.panel()}`, after: main => onMarks(main, refresh) };
}
function sheet(n) {
  const f = data('fiche'), comp = marks(n, 'comp'), ann = annexe().filter(a => marks(n, 'annexe').includes(a.id)), mode = f.modes.find(m => m[0] === val(n, 'mode'));
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v || '<i>À compléter</i>'}</dd></div>`, txt = k => esc(val(n, k).trim()), label = x => esc(x.label);
  const by = side => f.fields.filter(x => x.side === side);
  const [top, rest] = [by('recto').slice(0, 4), by('recto').slice(4)];
  return `<h2>Fiche de réalisation professionnelle ${n}</h2><p class="e6-draft">Brouillon de travail pour l'épreuve E6. Le document à rendre est le modèle officiel de la session.</p>
    <h3>Recto</h3><dl>${top.map(x => row(label(x), txt(x.key))).join('')}${row('Modalité', mode ? mode[1] : '')}
      ${row('Compétences travaillées', comp.length ? BLOC.map(([k, name]) => { const l = comp.filter(c => c.startsWith(k)); return l.length ? `<b>${esc(name)}</b><ul>${l.sort().map(c => `<li>${esc(BM.compName(c))}</li>`).join('')}</ul>` : ''; }).join('') : '')}
      ${rest.map(x => row(label(x), txt(x.key))).join('')}</dl>
    <h3 class="e6-verso">Verso</h3><dl>${by('verso').map(x => row(label(x), txt(x.key))).join('')}${ann.length ? row('Éléments de l\'annexe II.E présents', `<ul>${ann.map(a => `<li>${esc(a.need)}</li>`).join('')}</ul>`) : ''}</dl>`;
}
function fiche(n) {
  const f = data('fiche'), o = 3 - n, paint = main => { const s = U.$('#e6-sheet', main); s.innerHTML = sheet(n); U.typo(s); U.$('[data-cov]', main).innerHTML = coverage(); };
  const field = x => `<div class="e6-field">${BM.editor(MOD, { key: `f${n}.${x.key}`, label: x.label, hint: x.hint, rows: x.rows })}${det('Un exemple faible, un exemple solide', `<dl class="e6-ex"><div class="no"><dt>Faible</dt><dd>${fmt(x.weak)}</dd></div><div class="ok"><dt>Solide</dt><dd>${fmt(x.strong)}</dd></div></dl>`)}</div>`;
  const recto = f.fields.filter(x => x.side === 'recto'), verso = f.fields.filter(x => x.side === 'verso');
  return { title: `Fiche de la réalisation ${n}`, crumb: `Fiche ${n}`, lead: 'Écris court et vrai. Chaque phrase est une question que le jury peut te poser.', body: `
    <div data-bx-noprint>
    <aside class="u-note e6-note">${U.icon('flag')}<div>Ton nom et ton numéro de candidat vont seulement sur le <b>modèle officiel</b>. Ne les écris pas ici.</div></aside>
    <p data-full class="e6-warn" role="status"></p>
    ${BM.sec('recto', 'Recto : le cadre', recto.slice(0, 4).map(field).join('') + `<fieldset class="e6-mode"><legend>Réalisée seul ou en équipe ?</legend><div>${f.modes.map(([v, t]) => `<label><input type="radio" name="e6-mode" value="${v}" ${val(n, 'mode') === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div><p class="bx-hint">En équipe, précise dans le descriptif ce que tu as fait toi-même.</p></fieldset>`)}
    ${BM.sec('comp', 'Compétences travaillées', `<div data-cov role="status">${coverage()}</div>${BLOC.map(([k, name, subs]) => `<fieldset class="e6-comp"><legend>${esc(name)} <small>${k}</small></legend>${Object.entries(subs).map(([l, t]) => mark(n, 'comp', `${k}.${l}`, esc(t))).join('')}</fieldset>`).join('')}<p class="mut bx-small">Le compte du haut additionne tes deux fiches. Voir aussi <a href="#bts-e6-fiche-${o}">la fiche ${o}</a>.</p>`)}
    ${BM.sec('cond', 'Recto : les conditions', recto.slice(4).map(field).join(''))}
    ${BM.sec('verso', 'Verso : ce que tu as fait', verso.map(field).join(''))}
    </div>
    ${BM.sec('sheet', 'Aperçu', `<div class="u-card e6-sheet" id="e6-sheet">${sheet(n)}</div>`)}
    <div class="bx-act">${BM.printBtn('Imprimer cette fiche', '#e6-sheet')}<a class="btn" href="#bts-e6-fiches">Voir la couverture des deux fiches</a></div>
    ${BM.panel()}`,
    onText: paint, after: main => {
      onMarks(main, paint);
      U.listen(main, 'change', e => { if (e.target.name !== 'e6-mode') return; if (!BM.text.set(MOD, `f${n}.mode`, e.target.value)) warnFull(main); paint(main); });
    } };
}

// ------------------------------------------------------------ épreuves complètes
const mission = x => `<a href="#m-${x.warm[0].split('-')[0]}-${x.warm[0]}">${esc(x.warm[1])}</a>`;
function epreuves(E) {
  return { title: 'Dix épreuves au vrai rythme', crumb: 'Épreuves complètes', lead: 'Chaque sujet est inventé pour toi, dans l\'entreprise fictive Aurora. Compte 2 h 10, plus le temps de préparer ton labo la veille.', body: `
    <ul class="e6-list">${E.map(x => `<li><a class="u-card" href="#bts-e6-ep-${x.id}"><small>${x.n}. ${esc(x.theme)}</small><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p><span>Dès le palier ${x.palier} · ${counter(phaseIds(x))} étapes</span></a></li>`).join('')}</ul>
    ${BM.sec('how', 'Comment t\'en servir', li(['Commence par le thème le plus proche d\'une de tes réalisations. Le jour J, le jury partira de là.', 'Fais-la **seul**, d\'une traite, sans ouvrir le corrigé. Internet est permis, comme à l\'épreuve.', 'Parle à voix haute pendant les entretiens. Mieux : trouve quelqu\'un pour poser les questions, même un proche qui n\'y connaît rien.', 'Refais la même épreuve deux semaines plus tard. Le second essai apprend plus que le premier.']))}` };
}
function epreuve(x, d) {
  const R = (BM.data('labo', 'realisations') || []).find(a => a.id === x.from), ids = phaseIds(x), next = PHASES.find(p => !BM.done(MOD, ids[p.n - 1])) || PHASES[0];
  return { title: x.title, crumb: x.theme, lead: x.text, body: `
    ${BM.facts([['Durée', '2 h 10 : 30 min, 20 min, 1 h, 20 min'], ['Matériel', `[Palier ${x.palier}](#bts-labo-palier-${x.palier}) du labo, ou plus`], ...(R ? [['Réalisation de départ', `[${R.title}](#bts-labo-r-${R.id}) : le jury part d'une réalisation de ce type`]] : []), ['Cours utiles', x.see.map(c => `{${c}}`)]])}
    ${BM.sec('lab', 'La veille : prépare ton labo', `${li(d.lab.need)}<h3 class="e6-h3">L'état de départ</h3>${li(d.lab.start)}<p class="e6-adapt">${fmt(d.lab.adapt)}</p>`)}
    ${BM.sec('warm', 'Pour t\'échauffer', `<p>La mission la plus proche dans les cours Uptime : ${mission(x)}. Elle se fait au simulateur, avec des indices. L'épreuve, elle, se fait sur tes vraies machines.</p>`)}
    ${BM.sec('go', 'L\'épreuve', `<ol class="e6-phases">${PHASES.map(p => `<li><a class="u-card" href="#bts-e6-ep-${x.id}-${p.n}"><span class="u-num">${p.time}</span><div><h3>${p.name}</h3><p>${p.what}</p></div>${BM.done(MOD, ids[p.n - 1]) ? `<small>${U.icon('check')}Fait</small>` : U.icon('arrow')}</a></li>`).join('')}</ol>
      <p class="mut bx-small">Les questions et le corrigé sont dans les étapes. Ne les ouvre pas avant l'heure : tu n'auras qu'une première fois.</p>`)}
    <div class="bx-act"><a class="btn go" href="#bts-e6-ep-${x.id}-${next.n}">${next.n === 1 ? 'Commencer l\'épreuve' : `Continuer : ${next.name}`}${U.icon('arrow')}</a></div>` };
}
const need = d => `<div class="u-card e6-need"><h3>Contexte</h3>${paras(d.ctx)}<h3>L'existant</h3>${li(d.exist)}<h3>Le besoin</h3>${li(d.need)}<h3>Les contraintes</h3>${li(d.limits)}<h3>Pour l'entretien, prépare</h3>${li(d.out)}</div>`;
// Cahier de tests : six lignes, trois zones chacune, gardées dans le navigateur
function cahier(x) {
  const cell = (i, k, t) => { const key = `${x.id}.t${i}.${k}`, v = BM.text.get(MOD, key, ''); return `<label><span>${t}</span><textarea rows="2" data-bx-text="${key}" aria-label="Test ${i}, ${t.toLowerCase()}">${esc(typeof v === 'string' ? v : '')}</textarea></label>`; };
  return `<ol class="e6-cahier">${[1, 2, 3, 4, 5, 6].map(i => `<li>${cell(i, 'a', 'Ce que je fais')}${cell(i, 'e', 'Ce que j\'attends')}${cell(i, 'o', 'Ce que j\'obtiens')}</li>`).join('')}</ol>`;
}
const jury = l => l.map(q => BM.jury(MOD, q, { draft: true, rate: true })).join('');
function phase(x, d, p) {
  const id = `ep-${x.id}-${p.n}`, objs = x.obj.map(o => o[0]);
  const body = p.n === 1 ? `
      ${BM.sec('need', 'Expression de besoins', need(d))}
      ${BM.sec('draft', 'Ton brouillon', `<p class="mut u-xhint">Fais ton schéma sur papier. Note ici ce que tu diras.</p><div class="e6-stack">
        ${BM.editor(MOD, { key: `${x.id}.p1.analyse`, label: 'Le besoin avec mes mots, et ce que je demanderais', rows: 5 })}
        ${BM.editor(MOD, { key: `${x.id}.p1.choix`, label: 'Mes choix, et une solution écartée', rows: 5 })}
        ${BM.editor(MOD, { key: `${x.id}.p1.ordre`, label: 'Équipements touchés, ordre de travail, retour arrière', rows: 6 })}
        ${BM.editor(MOD, { key: `${x.id}.p1.tests`, label: 'Mes tests, dont au moins deux refus', rows: 5 })}</div>`)}`
    : p.n === 2 ? `
      ${BM.sec('talk', 'Présente d\'abord', `<p>Cinq minutes, debout, à voix haute : le besoin reformulé, ton schéma, tes choix, ton ordre de travail, tes tests. Ensuite seulement, passe aux questions.</p>${det('Relire l\'expression de besoins', need(d))}`)}
      ${BM.sec('q', 'Les questions du jury', `<p class="mut u-xhint">Réponds à voix haute, puis ouvre la correction. La dernière question change une contrainte : le jury peut faire ajuster ta démarche. Ne récite pas les réponses solides : remplace leurs faits par les tiens.</p>${jury(d.q1)}`)}`
    : p.n === 3 ? `
      ${BM.sec('do', 'À toi de jouer', `<p>Travaille dans ton labo. Uptime ne voit pas tes machines : coche toi-même un objectif quand tu l'as <b>vérifié</b>, pas quand tu l'as réglé.</p>${BM.checks(MOD, x.obj)}<div class="e6-under">${det('Relire l\'expression de besoins', need(d))}</div>`, counter(objs))}
      ${BM.sec('book', 'Ton cahier de tests', `<p class="mut u-xhint">Écris les deux premières colonnes avant de configurer, la troisième pendant tes essais.</p>${cahier(x)}`)}
      ${BM.sec('fix', 'Le corrigé', `<p class="mut u-xhint">À ouvrir une fois l'heure passée. Si tu bloques avant, regarde seulement les étapes.</p>
        ${det('Les étapes attendues, avec leur durée', `<ol class="e6-steps">${d.steps.map(([m, t]) => `<li><span class="u-num">${m} min</span><p>${fmt(t)}</p></li>`).join('')}</ol>`)}
        ${det('Les commandes et réglages de référence', `<p>Une solution possible, pas la seule. Commandes enseignées dans ${x.see.map(BM.course).join(', ')}. Adapte les noms, les adresses et les cartes réseau à ton labo.</p>${d.ref.map(s => `<h4>${esc(s.t)}</h4>${s.code ? code(s.code) : ''}${s.list ? li(s.list) : ''}${s.note ? `<p class="e6-refn">${fmt(s.note)}</p>` : ''}`).join('')}`)}
        ${det('Les pièges fréquents', li(d.traps))}`)}`
    : `
      ${BM.sec('book', 'La recette', `<p>Rejoue tes tests devant le jury, vrai ou imaginaire. Annonce le résultat attendu <b>avant</b> chaque essai.</p>${cahier(x)}
        ${det('Comparer avec un cahier de tests complet', `<table class="e6-tests"><thead><tr><th scope="col">Test</th><th scope="col">Résultat attendu</th><th scope="col">Preuve à garder</th></tr></thead><tbody>${d.tests.map(t => `<tr>${t.map((c, i) => `<td data-l="${['Test', 'Résultat attendu', 'Preuve à garder'][i]}"><div>${fmt(c)}</div></td>`).join('')}</tr>`).join('')}</tbody></table>`)}
        <p class="e6-objn">Objectifs vérifiés pendant la réalisation : ${counter(objs)}. <a href="#bts-e6-ep-${x.id}-3">Les revoir</a></p>`)}
      ${BM.sec('q', 'Les questions du jury', jury(d.q2))}
      ${BM.sec('self', 'Ton bilan', `<p class="mut u-xhint">Note-toi comme le ferait le jury, avec ses cinq niveaux. Sois juste : personne d'autre ne le verra.</p>${BM.grid(MOD, [[`bilan.${x.id}.1`, 'J\'ai analysé le besoin et prévu les effets de mon changement.'], [`bilan.${x.id}.2`, 'J\'ai justifié mes choix avec des faits.'], [`bilan.${x.id}.3`, 'J\'ai réalisé une solution qui répond à la demande, dans le temps.'], [`bilan.${x.id}.4`, 'J\'ai prouvé que la solution marche, refus compris.']])}
        <div class="e6-gap">${BM.editor(MOD, { key: `${x.id}.bilan`, label: 'Ce que je change la prochaine fois', rows: 3 })}</div>`)}`;
  const nxt = PHASES[p.n];
  return { bare: true, title: p.name, crumb: `${x.theme}, étape ${p.n} sur 4`, lead: `**${x.title}.** ${p.what}`, body: `
    <nav class="e6-nav" aria-label="Étapes de l'épreuve"><a href="#bts-e6-ep-${x.id}">${U.icon('list')}Présentation</a>${PHASES.map(q => `<a href="#bts-e6-ep-${x.id}-${q.n}" ${q === p ? 'aria-current="step"' : ''}><b>${q.n}</b><span>${q.name}</span></a>`).join('')}</nav>
    <div class="e6-clock" data-clock></div>${body}
    <div class="e6-end">${BM.check(MOD, id, `J'ai fini cette étape : ${p.name.toLowerCase()}.`)}<div class="bx-act">${nxt ? `<a class="btn go" href="#bts-e6-ep-${x.id}-${nxt.n}">Étape suivante : ${nxt.name}${U.icon('arrow')}</a>` : '<a class="btn go" href="#bts-e6-epreuves">Choisir une autre épreuve</a>'}${BM.printBtn('Imprimer cette étape')}</div></div>`,
    after: main => BM.timer(U.$('[data-clock]', main), { mod: MOD, id: `${x.id}-p${p.n}`, secs: p.secs, label: p.name, warn: p.secs > 1500 ? [600, 300, 60] : [300, 60] }) };
}

// ------------------------------------------------------------ version de 25 minutes
function courtes(E) {
  const C = data('courtes');
  return { title: 'Vingt-cinq minutes, sans matériel', crumb: '25 minutes', lead: 'Une demande courte, trois questions, tes tests et les commandes clés de mémoire. De quoi garder la main entre deux épreuves complètes.', body: `
    <ul class="e6-list">${E.map(x => { const c = C.find(k => k.id === x.id); return `<li><a class="u-card" href="#bts-e6-ct-${x.id}"><small>${esc(x.theme)}</small><h3>${esc(c.title)}</h3><span>${BM.done(MOD, 'ct-' + x.id) ? 'Fait. Tu peux recommencer.' : 'Pas encore fait'}</span></a></li>`; }).join('')}</ul>` };
}
function courte(x, c) {
  return { bare: true, title: c.title, crumb: `${x.theme}, 25 minutes`, lead: 'Papier, crayon, et ta voix. Va jusqu\'au bout avant d\'ouvrir la correction.', body: `
    <div class="e6-clock" data-clock></div>
    ${BM.sec('ask', 'La demande', `<div class="u-card e6-need"><p>${fmt(c.ask)}</p></div>`, '5 min')}
    ${BM.sec('re', 'Reformule', BM.editor(MOD, { key: `ct.${x.id}.re`, label: 'Le besoin en deux ou trois phrases, sans nom de logiciel', rows: 3 }) + det('Une reformulation possible', `<p>${fmt(c.re)}</p>`))}
    ${BM.sec('q', 'Réponds à voix haute', `<ol class="e6-q">${c.q.map(([q, a]) => `<li><h3>${fmt(q)}</h3>${det('Une bonne réponse', `<p>${fmt(a)}</p>`)}</li>`).join('')}</ol>`, '10 min')}
    ${BM.sec('do', 'Écris de mémoire', BM.editor(MOD, { key: `ct.${x.id}.cmd`, label: 'Les commandes ou réglages clés, puis quatre tests dont un refus', rows: 8 }) + det('Une solution possible', code(c.cmd) + `<p>Cours : ${x.see.map(BM.course).join(', ')}.</p>`) + det('Quatre tests utiles', li(c.tests)), '10 min')}
    <div class="e6-end">${BM.check(MOD, 'ct-' + x.id, 'J\'ai fait cet entraînement jusqu\'au bout.')}<div class="bx-act"><a class="btn go" href="#bts-e6-courtes">Un autre thème</a><a class="btn ghost" href="#bts-e6-ep-${x.id}">L'épreuve complète sur ce thème</a></div></div>`,
    after: main => BM.timer(U.$('[data-clock]', main), { mod: MOD, id: 'ct-' + x.id, secs: 1500, label: 'Entraînement court', warn: [1200, 600, 60] }) };
}

// ------------------------------------------------------------ questions de jury : tirage et bilan
let pick = null, filter = 'B2', size = 5; // gardés tant que l'application est ouverte
const level = q => BM.level(MOD, 'q.' + q.id);
function drawQuestions() {
  const pool = data('questions').filter(q => q.c.startsWith(filter));
  if (!size) return pool.map(q => q.id);
  // d'abord ce qui n'a jamais été vu ou reste fragile ; le hasard départage
  const w = q => { const l = level(q); return (l === null ? 3 : l <= 2 ? 3 : l === 3 ? 1 : .4) * Math.random(); };
  return pool.map(q => [w(q), q.id]).sort((a, b) => b[0] - a[0]).slice(0, size).map(a => a[1]);
}
function bilan() {
  const Q = data('questions');
  return `<ul class="e6-bil">${BLOC.map(([k, name, subs]) => {
    const l = Q.filter(q => q.c.startsWith(k)), seen = l.filter(q => level(q) !== null), good = seen.filter(q => level(q) >= 3).length;
    const weak = Object.keys(subs).map(s => `${k}.${s}`).filter(c => l.some(q => q.c === c && level(q) !== null && level(q) < 3));
    const see = [...new Set(weak.flatMap(c => U.catalog.courses.filter(o => o.track === 'sisr' && (o.comp || []).includes(c)).map(o => o.id)))].slice(0, 5);
    return `<li class="u-card"><h3>${esc(name)}</h3><p><b class="u-num">${good}</b> bonnes ou excellentes sur <b class="u-num">${seen.length}</b> évaluées. ${l.length} questions en tout.</p><div class="e6-bar" aria-hidden="true"><i style="width:${good / l.length * 100}%"></i><i class="e6-low" style="width:${(seen.length - good) / l.length * 100}%"></i></div>
      ${weak.length ? `<p>À retravailler : ${weak.map(c => `${esc(BM.compName(c))} <small>${c}</small>`).join(' ; ')}.</p>${see.length ? `<p>Cours : ${see.map(BM.course).join(', ')}.</p>` : ''}` : seen.length ? '<p>Rien de fragile parmi les questions évaluées.</p>' : '<p>Réponds à une question, puis note-toi : ton bilan apparaît ici.</p>'}</li>`; }).join('')}</ul>`;
}
function questions() {
  const Q = data('questions'), opt = (name, v, t, on) => `<label><input type="radio" name="${name}" value="${v}" ${on ? 'checked' : ''}><span>${t}</span></label>`;
  if (!pick || !pick.every(i => Q.some(q => q.id === i))) pick = drawQuestions();
  const cards = () => pick.map(i => { const q = Q.find(k => k.id === i); return `<div class="e6-card"><p class="e6-tag">${esc(BM.compName(q.c.slice(0, 4)))} <small>${q.c}</small></p>${BM.jury(MOD, q, { draft: true, rate: true })}</div>`; }).join('');
  return { title: 'Questions de jury', crumb: 'Questions de jury', lead: `${Q.length} questions originales sur le bloc 2, ${Q.length / 3} par compétence. Réponds à voix haute avant d'ouvrir la correction.`, body: `
    <form class="u-card e6-draw" data-draw><fieldset><legend>Compétence</legend><div>${opt('e6-f', 'B2', 'Tout le bloc 2', filter === 'B2')}${BLOC.map(([k, n]) => opt('e6-f', k, esc(n.split(' ')[0].replace(',', '')) + ` <small>${k}</small>`, filter === k)).join('')}</div></fieldset>
      <fieldset><legend>Nombre de questions</legend><div>${[[3, '3'], [5, '5'], [10, '10'], [0, 'Toutes']].map(([v, t]) => opt('e6-s', v, t, size === v)).join('')}</div></fieldset>
      <button class="btn go" type="submit">Tirer des questions</button></form>
    <div class="e6-clock" data-clock></div>
    ${BM.sec('draw', 'Ton tirage', `<p class="mut u-xhint">Les réponses solides montrent une façon de répondre. Garde la structure, remplace les faits par les tiens : un jury reconnaît tout de suite une réponse apprise.</p><div data-cards>${cards()}</div>`, '<span data-size></span>')}
    ${BM.sec('bil', 'Ton bilan par compétence', `<div data-bil>${bilan()}</div>`)}
    ${BM.panel()}`,
    onRate: main => { const b = U.$('[data-bil]', main); b.innerHTML = bilan(); U.typo(b); },
    after: main => {
      const say = () => { U.$('[data-size]', main).textContent = U.plural(pick.length, 'question'); }; say();
      BM.timer(U.$('[data-clock]', main), { mod: MOD, id: 'questions', secs: 1200, label: 'Entretien de 20 minutes', warn: [600, 300, 60] });
      U.listen(U.$('[data-draw]', main), 'submit', e => {
        e.preventDefault(); const f = e.currentTarget; filter = U.$('[name="e6-f"]:checked', f).value; size = +U.$('[name="e6-s"]:checked', f).value;
        pick = drawQuestions(); const c = U.$('[data-cards]', main); c.innerHTML = cards(); U.typo(c); say(); U.sfx.tap();
        const h = U.$('#bx-draw', main); h.tabIndex = -1; h.focus({ preventScroll: true }); h.scrollIntoView({ behavior: U.reduced() ? 'auto' : 'smooth', block: 'start' });
      });
    } };
}

// ------------------------------------------------------------ le jour J
function jour() {
  const j = data('jour');
  return { title: 'Le jour J', crumb: 'Le jour J', lead: 'Aucune surprise possible sur le déroulement : il est connu. Apprends-le, il te restera de la tête pour la technique.', body: `
    ${BM.sec('run', 'Le déroulement', `<ol class="e6-day">${j.run.map(([t, d, p, l]) => `<li><div><b>${esc(t)}</b><span class="u-num">${esc(d)}</span></div><div><p>${fmt(p)}</p>${li(l)}</div></li>`).join('')}</ol><p class="mut bx-small">Le découpage des minutes est un conseil d'Uptime. Seules les quatre durées viennent des textes.</p>`)}
    ${BM.sec('rules', 'Ce qui est permis', BM.facts(j.rules))}
    ${BM.sec('gear', 'Le matériel : celui du centre ou le tien', BM.facts(j.gear))}
    ${BM.real()}
    ${BM.sec('pen', 'Pénalités de la session 2026', `${BM.facts(j.penalties)}<aside class="u-note e6-note">${U.icon('flag')}<div>${fmt(j.invalid)}</div></aside><p class="mut bx-small">Ces chiffres viennent de la circulaire nationale de la session 2026. Ceux de ta session peuvent changer : lis la circulaire de ton année.</p>`)}
    ${BM.sec('before', 'Ta préparation', BM.checks(MOD, j.before), counter(j.before.map(c => c[0])))}
    <div class="bx-act">${BM.printBtn('Imprimer cette page')}</div>` };
}
})(window);

/* Uptime — module « Monter son labo chez soi » (#bts-labo) : paliers, annexe II.E, réalisations types, règles, lexique.
   Données : bts/labo/ (guide.js, annexe.js, realisations.js). Bibliothèque commune : app/bts-mod.js. */
(function (G) {
'use strict';
const U = G.Uptime, BM = U.btsMod, esc = U.esc, fmt = BM.fmt;
const MOD = 'labo';
BM.define({ id: MOD, ready: true, icon: 'server', kicker: 'Matériel réel', name: 'Monter son labo chez soi', text: 'Machines virtuelles, vieux PC, switch d\'occasion : de quoi faire tes réalisations pour de vrai.' });

const TABS = [['', 'Accueil'], ['palier-1', 'Palier 1'], ['palier-2', 'Palier 2'], ['palier-3', 'Palier 3'], ['annexe', 'Annexe II.E'], ['realisations', 'Réalisations'], ['regles', 'Règles'], ['mots', 'Lexique']];
const data = n => BM.data(MOD, n);
const needs = () => data('annexe').flatMap(([, l]) => l);
const euros = w => Math.round(w * 8.76 * data('guide').kwh); // 1 W allumé toute l'année = 8,76 kWh
const count = ids => { const n = ids.filter(x => BM.done(MOD, x)).length; return `${n} / ${ids.length}`; };
const see = l => l.map(BM.course).join(', ');
const ids = l => l.map(x => x[0]);

U.views['bts-labo'] = (main, r) => BM.open(main, r, ['guide', 'annexe', 'realisations'], () => {
  const g = data('guide'), R = data('realisations');
  BM.steps(MOD, [...g.paliers.flatMap(p => ids(p.steps)), ...needs().map(x => x.id), ...g.rules.flatMap(([, l]) => ids(l)), ...R.flatMap(x => ids(x.steps))]);
  const p = g.paliers.find(x => 'palier-' + x.id === r.sub), real = R.find(x => 'r-' + x.id === r.sub);
  const page = p ? palier(g, p) : real ? realisation(real) : r.sub === 'annexe' ? annexe(g) : r.sub === 'realisations' ? realisations(R) : r.sub === 'regles' ? regles(g) : r.sub === 'mots' ? mots(g) : accueil(g, R);
  const tab = real ? 'realisations' : TABS.some(t => t[0] === r.sub) ? r.sub : '';
  main.innerHTML = BM.page(MOD, { ...page, crumb: tab || real ? page.crumb || page.title : '', body: BM.tabs(MOD, tab, TABS) + page.body });
  BM.bind(main, MOD, { onStep: () => U.$$('[data-n]', main).forEach(b => { b.textContent = count(b.dataset.n.split(' ')); }) });
  const on = U.$('.bx-tabs [aria-current]', main); if (on) { const bar = on.parentElement; bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 16; }
});
const counter = l => `<span data-n="${l.join(' ')}">${count(l)}</span>`;

function accueil(g, R) {
  return { lead: 'Construis, avec peu ou pas d\'argent, l\'installation réelle dont tu as besoin pour E5 et E6. Aucun matériel professionnel n\'est nécessaire pour commencer.', body: `
    ${BM.real('Packet Tracer et GNS3 restent utiles pour réviser, pas comme seule preuve.')}
    ${BM.sec('why', 'Pourquoi se donner cette peine', `<ul class="bx-why">${g.why.map(([t, x]) => `<li><h3>${esc(t)}</h3><p>${fmt(x)}</p></li>`).join('')}</ul>`)}
    ${BM.sec('pal', 'Trois paliers', `<p class="mut u-xhint">Chaque palier complète le précédent. Commence par le premier, même si tu as déjà un vieux PC : tu apprendras plus vite.</p>
      <ol class="bx-pal">${g.paliers.map(p => `<li><a class="u-card" href="#bts-labo-palier-${p.id}"><span class="u-xd-n u-num">${p.id}</span><div><h3>${esc(p.name)}</h3><p>${esc(p.tag)}</p></div><small>${counter(ids(p.steps))} étapes</small>${U.icon('arrow')}</a></li>`).join('')}</ol>`)}
    ${BM.sec('next', 'Ensuite', `<ul class="bx-links">
      <li><a href="#bts-labo-annexe"><b>Vérifier l'annexe II.E</b><span>Les ${needs().length} éléments demandés, un par un.</span></a></li>
      <li><a href="#bts-labo-realisations"><b>Monter une réalisation</b><span>${R.length} projets guidés, avec les preuves à garder.</span></a></li>
      <li><a href="#bts-labo-regles"><b>Rester en sécurité</b><span>Licences, internet, données, sauvegarde.</span></a></li>
      <li><a href="#bts-labo-mots"><b>Comprendre un mot</b><span>Le lexique et les versions des logiciels.</span></a></li></ul>`)}
    ${BM.sec('day', 'Le jour de l\'E6', `<ul class="bx-list">${g.day.map(x => `<li>${fmt(x)}</li>`).join('')}</ul>`)}` };
}
function palier(g, p) {
  return { title: p.name, crumb: 'Palier ' + p.id, lead: p.intro, body: `
    ${BM.sec('need', 'Ce qu\'il te faut', BM.facts([...p.need, ['Prix indicatif', p.price], ['Consommation', p.watts + (p.w ? ` Une installation de ${p.w} W allumée toute l'année coûte environ ${euros(p.w)} € (tarif réglementé d'août 2026, ${String(g.kwh).replace('.', ',')} € le kWh).` : '')]]) + `<p class="mut bx-small">Prix et consommations : ordres de grandeur relevés ou estimés en ${g.checked}. Vérifie avant d'acheter.</p>`)}
    ${BM.sec('goal', 'Ce que tu auras à la fin', `<p>${fmt(p.build)}</p>${p.ram ? `<table class="bx-tab"><caption>Mémoire à donner à chaque machine</caption><tbody>${p.ram.map(([n, m]) => `<tr><th scope="row">${esc(n)}</th><td>${esc(m)}</td></tr>`).join('')}</tbody></table><p class="mut bx-small">${esc(p.ramNote)}</p>` : ''}`)}
    ${BM.sec('steps', 'Les étapes', BM.checks(MOD, p.steps), counter(ids(p.steps)))}
    <div class="bx-act">${p.id < 3 ? `<a class="btn" href="#bts-labo-palier-${+p.id + 1}">Palier suivant${U.icon('arrow')}</a>` : ''}<a class="btn ${p.id < 3 ? 'ghost' : ''}" href="#bts-labo-realisations">Choisir une réalisation</a>${BM.printBtn('Imprimer ce palier')}</div>` };
}
function annexe(g) {
  return { title: 'Ce que demande l\'annexe II.E', crumb: 'Annexe II.E', lead: 'Coche ce qui tourne vraiment dans ton labo. Vise un labo qui réunit tout, un élément à la fois : tu n\'as pas besoin de tout présenter au jury.', body: `
    ${BM.real()}
    ${data('annexe').map(([name, l], i) => BM.sec('a' + i, name, `<ul class="bx-need">${l.map(x => `<li>${BM.check(MOD, x.id, `**${x.need}**`)}<div><p>${fmt(x.how)}</p><p class="bx-small mut">Dès le palier ${x.from}. Cours : ${see(x.see)}</p></div></li>`).join('')}</ul>`, counter(l.map(x => x.id)))).join('')}
    <p class="mut bx-small">Les intitulés résument l'annexe II.E du <a href="https://referentiels-professionnels.eduscol.education.fr/referentiels_BTS/BTS_ServicesInformatiquesOrganisations.pdf" target="_blank" rel="noopener noreferrer">référentiel officiel</a> (pages 87 et 88). Les outils cités sont des exemples : aucun n'est imposé.</p>
    <div class="bx-act">${BM.printBtn('Imprimer la liste')}</div>` };
}
function realisations(R) {
  const all = BM.comps(2), miss = (a, b) => all.filter(c => !a.comp.includes(c) && !b.comp.includes(c));
  const pairs = R.flatMap((a, i) => R.slice(i + 1).map(b => [a, b, miss(a, b)])).sort((x, y) => x[2].length - y[2].length).slice(0, 3);
  return { title: 'Six réalisations à monter pour de vrai', crumb: 'Réalisations', lead: 'Des projets types pour des organisations inventées. Adapte-les : change le contexte, les choix, les noms. Le jury veut entendre tes décisions, pas une recette.', body: `
    <ul class="bx-real6">${R.map(x => `<li><a class="u-card" href="#bts-labo-r-${x.id}"><small>Dès le palier ${x.palier} · environ ${esc(x.time)}</small><h3>${esc(x.title)}</h3><p>${esc(x.need)}</p><span>${x.comp.length} compétences du bloc 2 sur ${all.length} · ${counter(ids(x.steps))} étapes</span></a></li>`).join('')}</ul>
    ${BM.sec('pair', 'Quelles deux réalisations pour l\'E6 ?', `<p>Tes deux réalisations doivent couvrir <b>ensemble</b> toutes les compétences du bloc 2. Voici les associations les plus complètes :</p>
      <ul class="bx-list">${pairs.map(([a, b, m]) => `<li><b>${esc(a.title)}</b> et <b>${esc(b.title)}</b> : ${m.length ? `il restera à ajouter ${m.map(c => `« ${esc(BM.compName(c))} » (${c})`).join(' et ')}.` : 'tout le bloc 2 est travaillé, si tu fais chaque étape.'}</li>`).join('')}</ul>
      <p class="mut bx-small">C'est une aide pour choisir. Seul le jury juge ce que tu maîtrises. Les durées sont des estimations pour un débutant qui a suivi les cours cités.</p>`)}` };
}
function realisation(x) {
  const li = l => `<ul class="bx-list">${l.map(t => `<li>${fmt(t)}</li>`).join('')}</ul>`, comps = l => `<ul class="bx-list">${l.map(c => `<li>${esc(BM.compName(c))} <small class="mut">${c}</small></li>`).join('')}</ul>`;
  return { title: x.title, crumb: 'Réalisation ' + x.n, lead: x.need, body: `
    ${BM.facts([['Matériel', `[Palier ${x.palier}](#bts-labo-palier-${x.palier}) ou plus`], ['Durée', `Environ ${x.time}, cours non compris`], ['Cours à suivre avant', x.see.map(c => `{${c}}`)]])}
    ${BM.sec('steps', 'Les étapes', BM.checks(MOD, x.steps), counter(ids(x.steps)))}
    ${BM.sec('tests', 'Ce que tu dois prouver', li(x.tests))}
    ${BM.sec('proof', 'Les preuves à garder', `<div class="bx-two"><div><h3>Pour E5</h3>${li(x.e5)}</div><div><h3>Pour E6</h3>${li(x.e6)}</div></div>`)}
    ${BM.sec('comp', 'Les compétences travaillées', `<details class="bx-det"><summary>Bloc 2, pour E6 : ${x.comp.length} compétences${U.icon('chevron')}</summary>${comps(x.comp)}</details><details class="bx-det"><summary>Bloc 1, à raconter en E5 : ${x.b1.length} compétences${U.icon('chevron')}</summary>${comps(x.b1)}</details>`)}
    ${BM.sec('log', 'Ton journal de montage', BM.editor(MOD, { key: 'journal.' + x.id, label: 'Ce que j\'ai fait, pourquoi, et comment je l\'ai vérifié', hint: 'Deux lignes par séance suffisent. Écris « je ». N\'y mets aucun mot de passe.', rows: 8 }))}
    <div class="bx-act">${BM.printBtn('Imprimer cette réalisation')}</div>
    ${BM.panel()}` };
}
function regles(g) {
  return { title: 'Sécurité et légalité', crumb: 'Règles', lead: 'Un labo mal protégé met en danger toute ta maison. Règle ces points avant de laisser une machine allumée.', body: `
    ${g.rules.map(([name, l], i) => BM.sec('s' + i, name, BM.checks(MOD, l), counter(ids(l)))).join('')}
    <div class="bx-act">${BM.printBtn('Imprimer les règles')}</div>` };
}
function mots(g) {
  return { title: 'Lexique et versions', crumb: 'Lexique', lead: 'Les mots du labo en une phrase, et le cours qui les explique vraiment.', body: `
    ${BM.sec('mots', 'Les mots', `<dl class="u-card bx-facts">${g.words.map(([w, d, c]) => `<div><dt>${esc(w)}</dt><dd>${fmt(d)} <span class="bx-small">Cours : ${BM.course(c)}</span></dd></div>`).join('')}</dl>`)}
    ${BM.sec('vers', 'Les versions', `<p class="mut u-xhint">Relevées en ${g.checked} sur les sites des éditeurs. Prends toujours la dernière version stable, et note celle que tu utilises.</p><table class="bx-tab"><tbody>${g.versions.map(([n, v, u]) => `<tr><th scope="row"><a href="${u}" target="_blank" rel="noopener noreferrer">${esc(n)}</a></th><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`)}` };
}
})(window);

/* Uptime — module E5 « Portfolio et oral » (#bts-e5) : tableau de synthèse, fiches, contrôle du dossier, oral, exemples, candidat individuel.
   Données : bts/e5/ (guide.js, questions.js, exemples.js). Bibliothèque commune : app/bts-mod.js. Contrat : tools/bts/MODULES.md.
   Textes saisis (BM.text, ce navigateur seulement) : realisations, brouillon, f.<réalisation>.<rubrique>, oral.<partie>, q.<question>,
   filtre, tirage, chronos, rectorat, idees. Rien de tout cela ne va dans U.store.P. */
(function (G) {
'use strict';
const U = G.Uptime, BM = U.btsMod, esc = U.esc, fmt = BM.fmt;
const MOD = 'e5';
BM.define({ id: MOD, ready: true, icon: 'say', kicker: 'Épreuve E5', name: 'Portfolio et oral', text: 'Préparer ton dossier en ligne, raconter ce que tu as fait et t\'entraîner aux questions du jury.' });

const TABS = [['', 'Accueil'], ['tableau', 'Tableau'], ['fiches', 'Fiches'], ['controle', 'Contrôle'], ['oral', 'Présentation'], ['questions', 'Questions'], ['bilan', 'Bilan'], ['exemples', 'Exemples'], ['individuel', 'Candidat individuel']];
const PER = 5; // questions évaluées par thème pour valider l'étape
const data = n => BM.data(MOD, n), guide = () => data('guide'), text = (k, d = '') => BM.text.get(MOD, k, d);
const str = (v, max = 4000) => typeof v === 'string' ? v.slice(0, max) : '';
const ids = l => l.map(x => x[0]);
const CODES = BM.comps(1), GROUPS = BM.COMPS.filter(c => c[0].startsWith('B1.'));
const url = s => `#bts-${MOD}${s ? '-' + s : ''}`;
const say = (main, sel, s) => { const p = U.$(sel, main); if (p) p.textContent = s; };
const REFUSED = 'Non enregistré : le navigateur refuse. Copie ton texte ailleurs.';
const mark = id => { if (!BM.done(MOD, id)) BM.step(MOD, id); };

// ------------------------------------------------------------ réalisations : relues à chaque fois, et remises en forme (elles peuvent venir d'un import)
function reals() {
  const l = text('realisations', []), seen = new Set();
  return (Array.isArray(l) ? l : []).filter(x => x && typeof x === 'object').map((x, i) => {
    let id = /^[a-z0-9]{1,24}$/.test(x.id) ? x.id : 'x' + i; while (seen.has(id)) id += 'b'; seen.add(id);
    return { id, titre: str(x.titre, 200) || 'Sans titre', periode: str(x.periode, 200), prod: str(x.prod), comp: CODES.filter(c => Array.isArray(x.comp) && x.comp.includes(c)) };
  });
}
const covered = l => new Set(l.flatMap(x => x.comp));
const saveReals = l => {
  const ok = BM.text.set(MOD, 'realisations', l.length ? l : null);
  if (l.length) mark('tableau-1');
  const full = covered(l).size === CODES.length; if (full !== BM.done(MOD, 'tableau-complet')) BM.step(MOD, 'tableau-complet', full);
  return ok;
};
const filled = id => guide().rubrics.filter(([k]) => str(text(`f.${id}.${k}`)).trim()).length;
const comps = l => l.map(c => `<li><b>${c}</b> ${esc(BM.compName(c))}</li>`).join('');

// ------------------------------------------------------------ « on » et « nous » : phrases où l'on ne sait pas qui agit
// Une phrase est signalée si elle contient « on » ou « nous » et si ni elle ni la suivante ne disent « je », « j' », « moi » ou « me ».
const WE = /(?:^|[^\p{L}\p{N}-])(?:(?:[lL]|[qQ]u|[lL]orsqu|[pP]uisqu)')?(?:[oO]n|[nN]ous)(?![\p{L}\p{N}-])|\p{L}-(?:t-)?on(?![\p{L}\p{N}-])/u;
const EN = /\b(?:power|turn|always|add|sign|log|hands|plug|bolt|snap)[ -]on\b|\bon[ -](?:off|premises?|line)\b/gi; // « on » anglais des noms d'outils
const ME = /(?:^|[^\p{L}\p{N}])(?:(?:je|moi|me)(?![\p{L}\p{N}])|[jm]')/iu;
function vague(t) {
  const l = t.replace(/[’ʼ]/g, '\'').replace(/([.!?…])\s+/g, '$1\n').split('\n').map(s => s.trim()).filter(Boolean);
  return l.filter((s, i) => WE.test(s.replace(EN, '')) && !ME.test(s) && !(l[i + 1] && ME.test(l[i + 1])));
}
function adviceHTML(key, t) {
  const l = vague(t), none = key === 'fait' && t.trim().split(/\s+/).length > 11 && !ME.test(t.replace(/[’ʼ]/g, '\''));
  if (!l.length && !none) return '';
  return `${none ? '<p><b>On ne voit pas encore ce que tu as fait, toi.</b> Ajoute au moins une phrase qui commence par « j\'ai ».</p>' : ''}${l.length ? `<p><b>${l.length > 1 ? `${l.length} phrases ne disent pas` : 'Une phrase ne dit pas'} qui a agi.</b> Garde ton « on » ou ton « nous » si tu veux, mais ajoute ta part juste après.</p><ul>${l.slice(0, 5).map(s => `<li>« ${esc(s.length > 140 ? s.slice(0, 140) + '…' : s)} »</li>`).join('')}</ul>` : ''}`;
}

// ------------------------------------------------------------ questions
const all = () => data('questions').flatMap(g => g.list.map(q => ({ ...q, g })));
const drawn = () => { const l = text('tirage', []), ok = new Set(all().map(q => q.id)); return [...new Set(Array.isArray(l) ? l : [])].filter(x => ok.has(x)); };
const rated = g => g.list.filter(q => BM.level(MOD, 'q.' + q.id) !== null);
const weakOf = g => rated(g).filter(q => BM.level(MOD, 'q.' + q.id) < 3);
const gname = g => (g.code ? g.code + ' ' : '') + g.name;
const jury = q => BM.jury(MOD, { ...q, seek: q.seek + (q.see ? ` À revoir : {${q.see}}.` : '') }, { draft: true, rate: true });
const onRate = key => { const g = data('questions').find(x => x.list.some(q => 'q.' + q.id === key)); if (g && rated(g).length >= PER) mark('q-' + g.id); };
// Tire dans le thème le moins vu : une séance balaie ainsi toutes les compétences. Jamais deux fois la même question.
function draw(filter) {
  const seen = drawn(), pool = data('questions').filter(g => filter === 'tout' || g.id === filter).map(g => ({ left: g.list.filter(q => !seen.includes(q.id)), used: g.list.filter(q => seen.includes(q.id)).length })).filter(g => g.left.length);
  if (!pool.length) return null;
  const min = Math.min(...pool.map(g => g.used)), pick = l => l[Math.floor(Math.random() * l.length)];
  const q = pick(pick(pool.filter(g => g.used === min)).left); BM.text.set(MOD, 'tirage', [...seen, q.id]); return q;
}

// ------------------------------------------------------------ pages : chacune rend { title, crumb, lead, body, tab, after(main), hooks }
U.views['bts-e5'] = (main, r) => BM.open(main, r, ['guide', 'questions', 'exemples'], () => {
  const g = guide(), steps = stepList(g); BM.steps(MOD, steps);
  const s = r.sub, pages = { tableau, fiches, controle, oral, questions, bilan, exemples, individuel };
  const R = reals(), of = p => s.startsWith(p) ? s.slice(p.length) : null, by = (p, l) => l.find(x => x.id === of(p));
  const page = s === 'saisie' ? saisie(null) : by('saisie-', R) ? saisie(by('saisie-', R)) : by('fiche-', R) ? fiche(by('fiche-', R)) : by('ex-', data('exemples')) ? exemple(by('ex-', data('exemples')))
    : by('q-', all()) ? question(by('q-', all())) : Object.prototype.hasOwnProperty.call(pages, s) ? pages[s]() : accueil();
  const tab = page.tab ?? (Object.prototype.hasOwnProperty.call(pages, s) ? s : '');
  main.innerHTML = BM.page(MOD, { ...page, crumb: page.crumb || (tab ? page.title : ''), body: BM.tabs(MOD, tab, TABS) + page.body });
  BM.bind(main, MOD, page.hooks);
  if (page.after) page.after(main);
  const on = U.$('.bx-tabs [aria-current]', main); if (on) { const bar = on.parentElement; bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 16; }
});
const stepList = g => ['tableau-1', 'tableau-complet', 'fiche-1', ...g.portfolio.flatMap(([, l]) => ids(l)), ...ids(g.dossier), 'oral-10', 'oral-30', ...data('questions').map(x => 'q-' + x.id)];
const count = l => `${l.filter(x => BM.done(MOD, x)).length} / ${l.length}`;

function accueil() {
  const g = guide(), R = reals(), n = covered(R).size, full = R.filter(x => filled(x.id) === g.rubrics.length).length, Q = data('questions');
  const checks = [...g.portfolio.flatMap(([, l]) => ids(l)), ...ids(g.dossier)], nr = Q.reduce((a, x) => a + rated(x).length, 0);
  const way = [
    ['tableau', 'Liste tes réalisations', 'Le tableau de synthèse montre les compétences qui te manquent.', R.length ? `${U.plural(R.length, 'réalisation')}, ${n} / ${CODES.length} compétences` : 'À commencer'],
    ['fiches', 'Raconte chacune d\'elles', 'Une fiche guidée : contexte, besoin, ta part, preuves.', R.length ? `${full} / ${R.length} ${full > 1 ? 'fiches complètes' : 'fiche complète'}` : 'Après l\'étape 1'],
    ['controle', 'Contrôle ton dossier', 'Accès, confidentialité, signatures, date de dépôt.', `${count(checks)} points`],
    ['oral', 'Répète tes 10 minutes', 'Un plan, tes notes et un chronomètre.', BM.done(MOD, 'oral-10') ? 'Déjà répété' : 'À répéter'],
    ['questions', 'Réponds au jury', `${all().length} questions, avec une réponse faible et une solide.`, `${nr} ${nr > 1 ? 'évaluées' : 'évaluée'}`],
  ];
  return { lead: 'L\'épreuve « Support et mise à disposition de services informatiques » : tu racontes ton parcours et tes réalisations, preuves en main.', body: `
    ${BM.sec('way', 'Ta préparation en cinq étapes', `<ol class="bx-way">${way.map(([s, t, d, st], i) => `<li><a class="u-card" href="${url(s)}"><span class="u-num">${i + 1}</span><div><h3>${t}</h3><p>${d}</p></div><small>${st}</small>${U.icon('arrow')}</a></li>`).join('')}</ol>
      <p class="mut u-xhint">Tu ne sais pas à quoi ressemble un dossier ? Lis d'abord <a href="${url('exemples')}">un exemple commenté</a>. Tu te présentes seul ? Vois <a href="${url('individuel')}">la page du candidat individuel</a>.</p>`)}
    ${BM.sec('exam', 'L\'épreuve', BM.facts([...g.exam, ['Pénalités de la session 2026', g.penalties.map(([a, b]) => `${a} : ${b[0].toLowerCase() + b.slice(1)}.`)]]) + '<p class="mut bx-small">Règles de la session 2026. Vérifie la circulaire de ta session auprès de ton académie.</p>')}
    ${BM.real('Pour la construire chez toi : [Monter son labo](#bts-labo).')}
    ${BM.sec('idees', 'Tes idées en vrac', BM.editor(MOD, { key: 'idees', label: 'Mes idées de réalisations', hint: 'Une ligne par idée : ce que tu as fait, pour qui, et la preuve que tu peux montrer. Un stage, un emploi ou un service rendu à une association peuvent servir de point de départ.' }))}
    ${BM.panel()}` };
}

// ------------------------------------------------------------ 1. tableau de synthèse
const officiel = '<aside class="u-note bx-off">' + U.icon('flag') + '<div><b>Ce tableau n\'est pas le document à rendre</b><p>Le document officiel est le modèle joint à la circulaire de ta session. Prépare ton contenu ici, puis recopie-le dans ce modèle.</p></div></aside>';
function table(rows, edit) {
  return `<table class="bx-syn"><caption class="u-sr">Réalisations et compétences du bloc 1</caption><thead><tr><th scope="col">Réalisation</th><th scope="col">Période</th><th scope="col">Productions associées</th><th scope="col">Compétences</th>${edit ? '<th scope="col" data-bx-noprint><span class="u-sr">Actions</span></th>' : ''}</tr></thead>
    <tbody>${rows.map(x => `<tr><th scope="row">${esc(x.titre)}</th><td data-l="Période">${esc(x.periode) || '<span class="mut">À préciser</span>'}</td><td data-l="Productions">${esc(x.prod).replace(/\n/g, '<br>') || '<span class="mut">À préciser</span>'}</td><td data-l="Compétences">${x.comp.length ? `<ul>${x.comp.map(c => `<li title="${esc(BM.compName(c))}">${c}</li>`).join('')}</ul>` : '<span class="mut">Aucune cochée</span>'}</td>
      ${edit ? `<td data-bx-noprint class="act"><a class="lnk" href="${url('saisie-' + x.id)}" aria-label="Modifier : ${esc(x.titre)}">Modifier</a><a class="lnk" href="${url('fiche-' + x.id)}" aria-label="Fiche : ${esc(x.titre)}">Fiche</a><button type="button" class="lnk u-danger" data-del="${x.id}" aria-label="Supprimer : ${esc(x.titre)}">Supprimer</button></td>` : ''}</tr>`).join('')}</tbody></table>`;
}
function coverage(rows) {
  const has = covered(rows), ideas = guide().ideas, miss = CODES.filter(c => !has.has(c));
  return `<p class="bx-cov-sum">${miss.length ? `<b>${has.size} compétences sur ${CODES.length} sont couvertes.</b> Il en reste ${miss.length} à travailler.` : `<b>Les ${CODES.length} compétences sont couvertes.</b> Vérifie que tu sais prouver chacune d'elles.`}</p>
    <ul class="bx-cov">${GROUPS.map(([k, name, subs]) => { const l = Object.keys(subs).map(x => `${k}.${x}`), m = l.filter(c => !has.has(c));
    return `<li class="${m.length ? '' : 'full'}"><h3>${U.icon(m.length ? 'target' : 'check')}<span><b>${k}</b> ${esc(name)}</span><small>${l.length - m.length} / ${l.length}</small></h3>${m.length ? `<ul>${m.map(c => `<li><b>${c} ${esc(BM.compName(c))}</b><span>Idée : ${esc(ideas[c][0])} Cours : ${BM.course(ideas[c][1])}</span></li>`).join('')}</ul>` : ''}</li>`; }).join('')}</ul>
    <p class="mut bx-small">Les lettres (B1.1.a…) sont un repère propre à Uptime. Dans ton dossier, écris l'intitulé de la compétence.</p>`;
}
function tableau() {
  const R = reals(), d = text('brouillon', null), open = d && typeof d === 'object' ? (R.some(x => x.id === d.id) ? 'saisie-' + d.id : 'saisie') : '';
  return { title: 'Tableau de synthèse', lead: 'La liste de tes réalisations, avec les compétences du bloc 1 que chacune mobilise. Toutes les compétences doivent apparaître au moins une fois.', body: `
    ${officiel}
    ${BM.sec('liste', 'Mes réalisations', `${R.length ? `<div id="e5-tab">${table(R, true)}</div>` : `<div class="bx-empty"><p><b>Aucune réalisation pour l'instant.</b></p><p>Commence par une chose simple que tu as déjà faite : une panne réglée, un inventaire, une page web. Le stage, l'emploi et l'atelier conviennent.</p></div>`}
      <div class="bx-act"><a class="btn" href="${url(open || 'saisie')}">${open ? 'Reprendre la saisie en cours' : 'Ajouter une réalisation'}</a>${R.length ? `<button type="button" class="btn ghost" data-csv>${U.icon('copy')}Exporter pour un tableur (CSV)</button>${BM.printBtn('Imprimer le tableau', '#e5-tab')}` : ''}</div><p class="bx-note" role="status"></p>`, R.length ? U.plural(R.length, 'réalisation') : '')}
    ${BM.sec('cov', 'Compétences couvertes', coverage(R))}
    ${BM.panel()}`,
  after(main) {
    U.listen(main, 'click', async e => {
      if (e.target.closest('[data-csv]')) { BM.download(`tableau-synthese-e5-${U.dayKey()}.csv`, csv(reals()), 'text/csv;charset=utf-8'); say(main, '.bx-note', 'Fichier créé. Il s\'ouvre avec LibreOffice Calc ou Excel.'); return; }
      const b = e.target.closest('[data-del]'); if (!b) return;
      const x = reals().find(y => y.id === b.dataset.del); if (!x) return;
      if (!(await U.dialog({ title: 'Supprimer cette réalisation ?', body: `« ${esc(x.titre)} » et sa fiche seront effacées de ce navigateur.`, ok: 'Supprimer', danger: true }))) return;
      saveReals(reals().filter(y => y.id !== x.id)); guide().rubrics.forEach(([k]) => BM.text.del(MOD, `f.${x.id}.${k}`));
      const dr = text('brouillon', null); if (dr && dr.id === x.id) BM.text.del(MOD, 'brouillon');
      U.refreshRoute(); say(main, '.bx-note', 'Réalisation supprimée.');
    });
  } };
}
// Point-virgule et BOM : un tableur réglé en français ouvre le fichier en colonnes, accents compris. L'apostrophe devant = + - @ empêche d'exécuter une formule.
function csv(rows) {
  const cell = v => { const s = String(v).replace(/\r?\n/g, ' ; ').trim(); return `"${(/^[=+\-@\t]/.test(s) ? '\'' + s : s).replace(/"/g, '""')}"`; };
  const head = ['Intitulé court', 'Période', 'Productions associées', ...GROUPS.map(([k, n]) => `${k} ${n}`), 'Compétences détaillées'];
  const body = rows.map(x => [x.titre, x.periode, x.prod, ...GROUPS.map(([k]) => x.comp.some(c => c.startsWith(k + '.')) ? 'x' : ''), x.comp.map(c => `${c} ${BM.compName(c)}`).join(' | ')]);
  return '﻿' + [head, ...body].map(l => l.map(cell).join(';')).join('\r\n') + '\r\n';
}
function saisie(x) {
  const d = text('brouillon', null), draft = d && typeof d === 'object' && (d.id || '') === (x ? x.id : '') ? d : null, v = draft || x || {}, has = Array.isArray(v.comp) ? v.comp : [];
  const field = (k, label, hint, html) => `<div class="bx-f"><label for="e5-${k}">${label}</label><p class="bx-hint" id="e5-${k}-h">${hint}</p>${html}</div>`;
  const inp = (k, ph) => `<input type="text" id="e5-${k}" name="${k}" maxlength="200" autocomplete="off" aria-describedby="e5-${k}-h" placeholder="${ph}" value="${esc(str(v[k], 200))}">`;
  return { tab: 'tableau', title: x ? 'Modifier la réalisation' : 'Ajouter une réalisation', crumb: x ? 'Modifier' : 'Ajouter', lead: 'Quatre informations suffisent. Tu raconteras les détails dans la fiche.', body: `
    ${draft ? '<p class="bx-note top">Ta saisie en cours a été reprise. Elle n\'est pas encore dans le tableau.</p>' : ''}
    <form class="bx-form" novalidate>
      ${field('titre', 'Intitulé court', 'Un verbe et un résultat, en moins de dix mots.', inp('titre', 'Remplacer les postes des guichets'))}<p class="bx-err" role="alert"></p>
      ${field('periode', 'Période', 'Des mois et une année, avec le lieu si tu en as plusieurs.', inp('periode', 'mars à avril 2026, stage'))}
      ${field('prod', 'Productions associées', 'Ce que tu peux montrer : une par ligne. N\'écris ni nom de personne, ni information confidentielle.', `<textarea id="e5-prod" name="prod" rows="4" aria-describedby="e5-prod-h" placeholder="Cahier de tests">${esc(str(v.prod))}</textarea>`)}
      <h2>Compétences du bloc 1 mobilisées</h2><p class="bx-hint">Coche seulement ce que tu pourras expliquer et prouver. Deux ou trois suffisent souvent.</p>
      <div class="bx-pick">${GROUPS.map(([k, name, subs]) => `<fieldset><legend><b>${k}</b> ${esc(name)}</legend>${Object.entries(subs).map(([a, t]) => `<label class="bx-chk"><input type="checkbox" name="comp" value="${k}.${a}" ${has.includes(`${k}.${a}`) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</fieldset>`).join('')}</div>
      <div class="bx-act"><button type="submit" class="btn">${x ? 'Enregistrer les changements' : 'Ajouter au tableau'}</button><button type="button" class="btn ghost" data-cancel>Annuler</button></div><p class="bx-note" role="status"></p>
    </form>`,
  after(main) {
    const f = U.$('.bx-form', main), read = () => ({ id: x ? x.id : '', titre: f.titre.value.trim(), periode: f.periode.value.trim(), prod: f.prod.value.trim(), comp: U.$$('[name=comp]:checked', f).map(i => i.value) });
    let t = 0, dirty = false; const flush = () => { clearTimeout(t); if (dirty) { dirty = false; if (!BM.text.set(MOD, 'brouillon', read())) say(main, '.bx-form>.bx-note', REFUSED); } };
    const quit = () => { dirty = false; clearTimeout(t); BM.text.del(MOD, 'brouillon'); U.go(url('tableau').slice(1)); };
    U.listen(f, 'input', () => { dirty = true; clearTimeout(t); t = setTimeout(flush, 300); if (f.titre.value.trim()) { say(main, '.bx-err', ''); f.titre.removeAttribute('aria-invalid'); } });
    U.onLeave(flush); U.listen(G, 'pagehide', flush);
    U.listen(U.$('[data-cancel]', f), 'click', async () => { if ((dirty || text('brouillon', null)) && !(await U.dialog({ title: 'Abandonner cette saisie ?', body: 'Ce que tu viens d\'écrire dans ce formulaire sera perdu.', ok: 'Abandonner', cancel: 'Continuer', danger: true }))) return; quit(); });
    U.listen(f, 'submit', e => {
      e.preventDefault(); const v2 = read();
      if (!v2.titre) { say(main, '.bx-err', 'Donne un intitulé à ta réalisation.'); f.titre.setAttribute('aria-invalid', 'true'); f.titre.focus(); return; }
      const l = reals(), i = l.findIndex(y => y.id === v2.id); if (i >= 0) l[i] = v2; else l.push({ ...v2, id: x ? x.id : 'r' + Date.now().toString(36) });
      if (!saveReals(l)) { say(main, '.bx-form>.bx-note', REFUSED); return; }
      quit(); U.toast(x ? 'Réalisation modifiée.' : 'Réalisation ajoutée au tableau.');
    });
  } };
}

// ------------------------------------------------------------ 2. fiches
function fiches() {
  const R = reals(), n = guide().rubrics.length;
  return { title: 'Fiches de réalisation', crumb: 'Fiches', lead: 'Une fiche par réalisation, toujours dans le même ordre. C\'est la matière de ton portfolio et de tes réponses au jury.', body: `
    ${BM.sec('l', 'Choisis une réalisation', R.length ? `<ul class="bx-flist">${R.map(x => { const k = filled(x.id); return `<li><a class="u-card" href="${url('fiche-' + x.id)}"><div><h3>${esc(x.titre)}</h3><p>${esc(x.periode) || 'Période à préciser'}</p></div><small>${k === n ? 'Complète' : k ? `${k} / ${n} rubriques` : 'À écrire'}</small>${U.icon('arrow')}</a></li>`; }).join('')}</ul>` : `<div class="bx-empty"><p><b>Il faut d'abord une réalisation.</b></p><p>Ajoute-la au tableau de synthèse, puis reviens ici pour la raconter.</p><a class="btn" href="${url('saisie')}">Ajouter une réalisation</a></div>`)}
    ${BM.sec('rub', 'Les six rubriques', BM.facts(guide().rubrics.map(([, t, h]) => [t, h])))}
    ${BM.sec('on', 'Le piège du « on »', `<p class="u-xhint">Le jury évalue ta contribution personnelle. La fiche te signale les phrases où l'on ne sait pas qui a agi. Elle ne bloque rien : tu restes libre de ton texte.</p>${rewrite()}`)}
    ${BM.panel()}` };
}
const rewrite = () => { const [a, b] = guide().rewrite; return `<dl class="bx-rw"><div><dt>Avant</dt><dd>« ${esc(a)} »</dd></div><div><dt>Après</dt><dd>« ${esc(b)} »</dd></div></dl>`; };
function fiche(x) {
  const g = guide(), key = k => `f.${x.id}.${k}`;
  const check = (main, k, t) => { const b = U.$(`[data-adv="${k}"]`, main); if (!b) return; const h = adviceHTML(k, t); if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; U.typo(b); } };
  return { tab: 'fiches', title: x.titre, crumb: 'Fiche', lead: x.periode ? esc2(x.periode) : 'Période à préciser', body: `
    ${BM.sec('comp', 'Compétences mobilisées', x.comp.length ? `<ul class="bx-list">${comps(x.comp)}</ul>` : `<p>Aucune compétence cochée. <a href="${url('saisie-' + x.id)}">Complète le tableau</a>.</p>`)}
    ${BM.sec('fiche', 'La fiche', `<p class="mut u-xhint" data-bx-noprint>Écris au brouillon, corrige ensuite. Chaque frappe est gardée sur cet appareil. N'écris ni nom de personne, ni mot de passe, ni information confidentielle.</p>
      <div class="bx-rub">${g.rubrics.map(([k, label, hint, rows, watch]) => `<div>${BM.editor(MOD, { key: key(k), label, hint, rows })}${watch ? `<div class="bx-adv" data-adv="${k}" role="status" data-bx-noprint></div>` : ''}</div>`).join('')}</div>`)}
    <div class="bx-act"><a class="btn" href="${url('questions')}">S'entraîner aux questions</a>${BM.printBtn('Imprimer la fiche')}<a class="btn ghost" href="${url('saisie-' + x.id)}">Modifier l'intitulé ou les compétences</a></div>
    ${BM.panel()}`,
  hooks: { onText(k, t) { const p = k.split('.'); if (p[0] !== 'f') return; check(U.$('#u-main'), p[2], t); if (filled(x.id) === g.rubrics.length && !BM.done(MOD, 'fiche-1')) { mark('fiche-1'); BM.refresh(U.$('#u-main'), MOD); } } },
  after(main) { g.rubrics.forEach(([k, , , , w]) => { if (w) check(main, k, str(text(key(k)), 1e5)); }); } };
}
const esc2 = s => s.replace(/[`*{}[\]]/g, ''); // un texte saisi passe par BM.fmt dans l'en-tête : on retire ses marques

// ------------------------------------------------------------ 3. contrôle du dossier
function controle() {
  const g = guide(), side = l => `<span data-n="${ids(l).join(' ')}">${count(ids(l))}</span>`;
  return { title: 'Contrôle du dossier', lead: 'Fais ce contrôle deux fois : un mois avant le dépôt, puis la veille. Coche seulement ce que tu viens de vérifier.', body: `
    ${BM.sec('pen', 'Ce qui coûte cher', `<table class="bx-pen"><caption>Règles et pénalités de la session 2026</caption><tbody>${g.penalties.map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table><p class="mut bx-small">Elles peuvent changer : relis la circulaire de ta session.</p>`)}
    <div id="e5-ctl"><h2 class="bx-h">Le portfolio</h2>${g.portfolio.map(([name, l], i) => `<section class="bx-ck" aria-labelledby="e5-p${i}"><div><h3 id="e5-p${i}">${esc(name)}</h3><span class="mut">${side(l)}</span></div>${BM.checks(MOD, l)}</section>`).join('')}
    ${BM.sec('dos', 'Le dossier', BM.checks(MOD, g.dossier), side(g.dossier))}</div>
    <div class="bx-act">${BM.printBtn('Imprimer la liste', '#e5-ctl')}</div>`,
  hooks: { onStep: () => U.$$('[data-n]', U.$('#u-main')).forEach(b => { b.textContent = count(b.dataset.n.split(' ')); }) } };
}

// ------------------------------------------------------------ 4. oral : les 10 minutes
const mmss = s => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')}`;
const chronos = () => { const l = text('chronos', []); return (Array.isArray(l) ? l : []).filter(x => x && typeof x.d === 'string' && Number.isFinite(x.s) && x.s >= 0 && x.s <= 600).slice(-5); };
const times = () => { const l = chronos(); return l.length ? `<h3>Tes derniers essais</h3><ul class="bx-list">${l.map(x => `<li>${esc(x.d.slice(0, 40))} : <b>${mmss(x.s)}</b></li>`).join('')}</ul>` : ''; };
function oral() {
  const g = guide();
  return { title: 'La présentation de 10 minutes', crumb: 'Présentation', lead: 'Prépare tes notes, puis lance le chronomètre et parle à voix haute. La partie en cours s\'affiche pendant que tu parles.', body: `
    ${BM.sec('chrono', 'Répéter', `<div id="e5-t10"></div><div class="bx-act tight"><button type="button" class="btn ghost" data-end>J'ai fini de parler</button></div><p class="bx-note" role="status"></p>
      <ol class="bx-plan">${g.plan.map(([k, t, a, b, d, ex]) => `<li data-from="${a}" data-to="${b}"><div class="bx-ph"><span class="u-num">${a} à ${b} min</span><h3>${esc(t)}</h3><em hidden>En cours</em></div><p>${esc(d)}</p><p class="ex">Exemple : ${esc(ex)}</p>${BM.editor(MOD, { key: 'oral.' + k, label: 'Mes mots-clés', rows: 3 })}</li>`).join('')}</ol><div data-times>${times()}</div>`)}
    ${BM.sec('tips', 'Cinq conseils', `<ul class="bx-list">${g.tips.map(x => `<li>${fmt(x)}</li>`).join('')}</ul>`)}
    ${BM.sec('auto', 'Après chaque essai, évalue-toi', `<p class="mut u-xhint">Les niveaux sont ceux de la grille du jury. Les critères ci-dessous sont les nôtres.</p>${BM.grid(MOD, g.crits)}`)}
    <div class="bx-act"><a class="btn" href="${url('questions')}">Passer aux questions du jury</a>${BM.printBtn('Imprimer mon plan')}</div>
    ${BM.panel()}`,
  after(main) {
    const li = U.$$('.bx-plan>li', main), at = (left, run) => { const m = (600 - left) / 60; li.forEach(x => { const on = run && m >= +x.dataset.from && m < +x.dataset.to; x.classList.toggle('on', on); U.$('em', x).hidden = !on; }); };
    const msg = m => say(main, '.bx-act.tight+.bx-note', m);
    const done = s => {
      BM.text.set(MOD, 'chronos', [...chronos(), { d: U.dateLong(), s: Math.round(s) }].slice(-5)); const b = U.$('[data-times]', main); b.innerHTML = times(); U.typo(b);
      if (s >= 360) { mark('oral-10'); BM.refresh(main, MOD); }
      msg(s >= 600 ? 'Les 10 minutes sont passées. Le jour de l\'oral, le jury t\'arrête ici : raccourcis une partie.' : s >= 480 ? `Tu as parlé ${mmss(s)}. C'est la bonne durée.` : `Tu as parlé ${mmss(s)}. C'est court : ajoute un exemple ou une preuve dans la partie « Une réalisation en détail ».`);
      at(600, false);
    };
    const t = BM.timer(U.$('#e5-t10', main), { mod: MOD, id: 'oral-10', secs: 600, label: 'Présentation, 10 minutes au plus', warn: [120, 30], onEnd: () => done(600), onTick: left => at(left, true) });
    at(t.left(), t.running());
    U.listen(U.$('[data-end]', main), 'click', () => { const s = 600 - t.left(); if (s < 5 || s >= 600) { msg('Démarre d\'abord le chronomètre.'); return; } t.reset(); done(s); });
  } };
}

// ------------------------------------------------------------ 4 bis. oral : les 30 minutes de questions
function questions() {
  const Q = data('questions'), f = Q.some(g => g.id === text('filtre')) ? text('filtre') : 'tout', seen = drawn(), A = all();
  const pool = f === 'tout' ? A : A.filter(q => q.g.id === f), left = pool.filter(q => !seen.includes(q.id)).length;
  const cur = [...seen].reverse().map(id => A.find(q => q.id === id)).find(q => f === 'tout' || q.g.id === f);
  const opt = (id, n) => `<option value="${id}" ${id === f ? 'selected' : ''}>${esc(n)}</option>`;
  return { title: 'Les questions du jury', crumb: 'Questions', lead: 'Lis la question, réponds à voix haute, et seulement ensuite ouvre la correction. Les questions sont des entraînements écrits pour Uptime, pas des sujets officiels.', body: `
    <div class="bx-draw"><div><label for="e5-filtre">Questions sur</label><select id="e5-filtre">${opt('tout', `Tous les thèmes (${A.length})`)}${Q.map(g => opt(g.id, `${gname(g)} (${g.list.length})`)).join('')}</select></div>
      ${left ? `<button type="button" class="btn go" data-draw>${cur ? 'Question suivante' : 'Tirer une question'}</button>` : ''}<p role="status">${left ? `${left} ${left > 1 ? 'questions jamais tirées' : 'question jamais tirée'} sur ${pool.length}` : `Tu as vu les ${pool.length} questions.`}</p></div>
    ${left ? '' : `<div class="bx-empty"><p><b>Tu as fait le tour.</b></p><p>Reprends d'abord tes questions fragiles dans le bilan. Tu peux aussi remettre ces questions dans le tirage. Tes réponses et tes évaluations sont gardées.</p><div class="bx-act tight"><a class="btn" href="${url('bilan')}">Voir mon bilan</a><button type="button" class="btn ghost" data-again>Remettre dans le tirage</button></div></div>`}
    ${cur ? `<div class="bx-cur"><p class="bx-k">${esc(gname(cur.g))}</p>${jury(cur)}</div>` : ''}
    ${BM.sec('t30', 'Simuler les 30 minutes', `<p class="mut u-xhint">Lance le chronomètre et enchaîne les questions sur tous les thèmes. Compte une à deux minutes par réponse, à voix haute, sans écrire.</p><div id="e5-t30"></div>`)}
    ${BM.sec('how', 'Bien répondre', `<ul class="bx-list">${guide().answer.map(x => `<li>${fmt(x)}</li>`).join('')}</ul><p class="mut bx-small">Les réponses solides se passent au club Aurora, qui est fictif. Garde leur structure et mets tes propres faits.</p>`)}
    <div class="bx-act"><a class="btn ghost" href="${url('bilan')}">Voir mon bilan et toutes les questions</a></div>
    ${BM.panel()}`,
  hooks: { onRate(k) { onRate(k); BM.refresh(U.$('#u-main'), MOD); } },
  after(main) {
    BM.timer(U.$('#e5-t30', main), { mod: MOD, id: 'oral-30', secs: 1800, label: 'Échange avec le jury', warn: [600, 60], onEnd() { mark('oral-30'); BM.refresh(main, MOD); } });
    const redo = sel => { U.refreshRoute(); const x = U.$(sel, main); if (x) { x.tabIndex = x.matches('select') ? 0 : -1; x.focus({ preventScroll: true }); x.scrollIntoView({ block: 'nearest' }); } };
    U.listen(U.$('#e5-filtre', main), 'change', e => { BM.text.set(MOD, 'filtre', e.target.value); redo('#e5-filtre'); });
    U.listen(main, 'click', e => {
      if (e.target.closest('[data-draw]')) { draw(f); redo('.bx-cur h3'); }
      if (e.target.closest('[data-again]')) { const out = new Set(pool.map(q => q.id)); BM.text.set(MOD, 'tirage', drawn().filter(id => !out.has(id))); redo('#e5-filtre'); }
    });
  } };
}
function question(q) {
  const l = q.g.list, i = l.findIndex(x => x.id === q.id), go = (x, t) => x ? `<a class="btn ghost" href="${url('q-' + x.id)}">${t}</a>` : '';
  return { tab: 'bilan', title: gname(q.g), crumb: `Question ${i + 1} sur ${l.length}`, body: `<div class="bx-cur">${jury(q)}</div>
    <div class="bx-act">${go(l[i - 1], 'Question précédente')}${go(l[i + 1], 'Question suivante')}<a class="btn ghost" href="${url('bilan')}">Retour au bilan</a></div>`, hooks: { onRate(k) { onRate(k); BM.refresh(U.$('#u-main'), MOD); } } };
}
function bilan() {
  const Q = data('questions'), n = Q.reduce((a, g) => a + rated(g).length, 0), low = Q.flatMap(weakOf), link = q => `<a href="${url('q-' + q.id)}">${esc(q.q)}</a>`;
  const lv = q => { const v = BM.level(MOD, 'q.' + q.id); return v === null ? 'Pas encore évaluée' : BM.LEVELS[v]; };
  return { title: 'Bilan par compétence', crumb: 'Bilan', lead: 'Ce bilan vient de tes propres évaluations. Il t\'aide à choisir quoi revoir. Il ne prédit pas ta note : seul le jury évalue.', body: `
    ${BM.sec('low', 'À reprendre en premier', low.length ? `<ul class="bx-list">${low.slice(0, 8).map(q => `<li>${link(q)} <small class="mut">${lv(q)}</small></li>`).join('')}</ul>${low.length > 8 ? `<p class="mut bx-small">Et ${U.plural(low.length - 8, 'autre')}, dans la liste ci-dessous.</p>` : ''}` : n ? '<p>Aucune question sous « bonne maîtrise ». Continue le tirage pour explorer les autres.</p>' : `<div class="bx-empty"><p><b>Rien à analyser pour l'instant.</b></p><p>Réponds à quelques questions et évalue-toi : ton bilan se remplira ici.</p><a class="btn" href="${url('questions')}">Tirer une question</a></div>`, n ? `${n} / ${all().length} évaluées` : '')}
    ${BM.sec('all', 'Par thème', `<p class="mut u-xhint">L'étape d'un thème est validée quand tu as évalué ${PER} questions. Ouvre un thème pour choisir une question.</p>${Q.map(g => { const r = rated(g).length, w = weakOf(g).length, see = [...new Set(g.list.map(q => q.see).filter(Boolean))];
      return `<details class="bx-det"><summary><span class="t">${esc(gname(g))}<small>${r} / ${g.list.length} évaluées${r ? `, dont ${r - w} en bonne ou excellente maîtrise` : ''}</small></span>${U.icon('chevron')}</summary>${see.length ? `<p class="bx-small">Cours : ${see.map(BM.course).join(', ')}</p>` : ''}<ul class="bx-qs">${g.list.map(q => `<li>${link(q)}<small>${lv(q)}</small></li>`).join('')}</ul></details>`; }).join('')}`)}
    <div class="bx-act"><a class="btn" href="${url('questions')}">Continuer le tirage</a>${BM.printBtn('Imprimer le bilan')}</div>
    ${BM.panel()}` };
}

// ------------------------------------------------------------ 5. exemples fictifs
const fictif = '<aside class="u-note bx-off">' + U.icon('eye') + '<div><b>Exemple fictif</b><p>La personne, les dates et les résultats sont inventés. Prends la méthode, pas le texte : le jury t\'interrogera sur ce que tu as vraiment fait.</p></div></aside>';
function exemples() {
  return { title: 'Trois portfolios commentés', crumb: 'Exemples', lead: 'Trois situations différentes, dans l\'univers d\'Aurora. Choisis la plus proche de la tienne, et regarde aussi ce qui reste à améliorer.', body: `${fictif}
    <ul class="bx-flist">${data('exemples').map(x => `<li><a class="u-card" href="${url('ex-' + x.id)}"><div><small class="k">${esc(x.kind)}</small><h3>${esc(x.name)}</h3><p>${esc(x.sum)}</p></div>${U.icon('arrow')}</a></li>`).join('')}</ul>` };
}
function exemple(x) {
  const lab = k => guide().rubrics.find(r => r[0] === k)[1], li = l => `<ul class="bx-list">${l.map(t => `<li>${fmt(t)}</li>`).join('')}</ul>`, i = data('exemples').indexOf(x), nx = data('exemples')[(i + 1) % data('exemples').length];
  return { tab: 'exemples', title: x.name, crumb: x.kind, lead: x.sum, body: `${fictif}
    ${BM.sec('who', 'La situation', BM.facts(x.who))}
    ${BM.sec('pages', 'Les pages du portfolio', BM.facts(x.pages))}
    ${BM.sec('tab', 'Le tableau de synthèse', table(x.rows.map(([titre, periode, prod, comp]) => ({ titre, periode, prod, comp })), false) + '<p class="mut bx-small">Ensemble, ces réalisations couvrent tout le bloc 1. Les codes sont ceux d\'Uptime : leur sens est donné dans l\'onglet « Tableau ».</p>')}
    ${BM.sec('fiche', `Une fiche : ${x.ficheTitle}`, `<ol class="bx-com">${x.fiche.map(([k, t, c]) => `<li><div><h3>${esc(lab(k))}</h3><p>${esc(t)}</p></div><aside><b>Commentaire</b><p>${esc(c)}</p></aside></li>`).join('')}</ol>`)}
    ${BM.sec('oral', 'Le plan de ses 10 minutes', BM.facts(x.oral))}
    ${BM.sec('avis', 'Notre avis', `<div class="bx-two"><div><h3>Ce qui fonctionne</h3>${li(x.good)}</div><div><h3>Ce qu'il faudrait améliorer</h3>${li(x.better)}</div></div>`)}
    <div class="bx-act"><a class="btn" href="${url('saisie')}">Ajouter ma réalisation</a><a class="btn ghost" href="${url('ex-' + nx.id)}">Exemple suivant</a></div>` };
}

// ------------------------------------------------------------ 6. candidat individuel
function individuel() {
  const s = guide().solo, li = l => `<ul class="bx-list">${l.map(t => `<li>${fmt(t)}</li>`).join('')}</ul>`;
  return { title: 'Candidat individuel', lead: 'Tu te présentes sans être inscrit dans un établissement ? L\'épreuve est la même. Ce qui change, c\'est tout ce que tu dois organiser et justifier toi-même.', body: `
    ${BM.sec('same', 'Ce qui ne change pas', li(s.same))}
    ${BM.sec('chg', 'Ce qui change pour toi', `<ul class="bx-solo">${s.change.map(([t, d]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p></li>`).join('')}</ul>`)}
    ${BM.sec('stage', 'La durée du stage', `<p class="bx-p">${fmt(s.known)}</p>`)}
    <div id="e5-ask">${BM.sec('ask', 'À vérifier auprès du rectorat', `<p class="u-xhint">Uptime n'a pas trouvé de réponse sûre à ces questions dans les documents consultés. Pose-les au service des examens de ton académie, le plus tôt possible.</p><ol class="bx-list">${s.ask.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
      <h3 class="bx-h3">Écrire ton message</h3>${li(s.mail)}<div class="bx-ans-ed">${BM.editor(MOD, { key: 'rectorat', label: 'Les réponses reçues', hint: 'Note la date, le service et la réponse. Garde aussi le mail d\'origine.', rows: 6 })}</div>`)}</div>
    <div class="bx-act"><a class="btn" href="${url('controle')}">Contrôler mon dossier</a><a class="btn ghost" href="${url('ex-reconversion')}">Voir un exemple de candidat individuel</a>${BM.printBtn('Imprimer les questions', '#e5-ask')}</div>
    ${BM.panel()}` };
}
})(window);

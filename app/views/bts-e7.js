/* Uptime — module E7 « Études de cas » (#bts-e7) : sujets de 4 heures, cas courts, correction, bilan du bloc 3, méthode.
   Données : bts/e7/index.js (la liste), un fichier par sujet ou cas, methode.js. Bibliothèque commune : app/bts-mod.js.
   Ce que l'apprenant saisit (réponses, points qu'il s'attribue, bilans) passe par BM.text : rien ne part sur le serveur. */
(function (G) {
'use strict';
const U = G.Uptime, BM = U.btsMod, esc = U.esc, fmt = BM.fmt;
const MOD = 'e7', B3 = BM.COMPS.filter(c => c[0].startsWith('B3.'));
const DEF = BM.define({ id: MOD, ready: true, icon: 'list', kicker: 'Épreuve E7', name: 'Études de cas', text: 'Lire un dossier, organiser tes 4 heures et rédiger des réponses, avec des corrigés.', full: sub => sub.startsWith('faire-') });

const TABS = [['', 'Accueil'], ['sujets', 'Sujets de 4 heures'], ['cas', 'Cas courts'], ['methode', 'Méthode'], ['bilan', 'Bilan']];
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const nb = n => String(Math.round(n * 100) / 100).replace('.', ',');
const pts = n => `${nb(n)} ${n >= 2 ? 'points' : 'point'}`;
const list = () => [...BM.data(MOD, 'index').sujets, ...BM.data(MOD, 'index').cas];
const txt = key => { const v = BM.text.get(MOD, key, ''); return typeof v === 'string' ? v : ''; };
const rec = key => { const v = BM.text.get(MOD, key); return isObj(v) ? v : {}; };
const missions = S => S.dossiers.flatMap(d => d.missions.map((m, i) => ({ ...m, d, n: i + 1, id: `${d.id}.${i + 1}` })));
const questions = S => missions(S).flatMap(m => m.qs);
const answered = (S, q) => [...(q.champs || []).map(c => `.${c.id}`), ...(q.grille ? [''] : [])].some(x => txt(`r.${S.id}.${q.id}${x}`).trim());

// ------------------------------------------------------------ réponses fermées : vérifiées avec tolérance de forme
const flat = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’‘]/g, '\'').replace(/[–—−]/g, '-').replace(/[«»"“”`]/g, '').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
const ANY = ['any', 'tout', 'toutes', 'tous', 'internet', '*', 'n\'importe laquelle', '0.0.0.0', '0.0.0.0/0'];
const ip = s => {
  s = flat(s); if (ANY.includes(s)) return 'any';
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\s*\/\s*(\d{1,2})|[\s/]+(\d{1,3}(?:\.\d{1,3}){3}))?$/.exec(s); if (!m) return null;
  const o = m.slice(1, 5).map(Number); if (o.some(x => x > 255)) return null;
  const int = a => a.reduce((x, y) => x * 256 + y, 0), len = m[5] ? +m[5] : m[6] ? (int(m[6].split('.').map(Number)).toString(2).match(/1/g) || []).length : 32; if (len > 32) return null;
  const size = 2 ** (32 - len); return `${Math.floor(int(o) / size) * size}/${len}`;
};
const PORTS = { https: 'tcp443', http: 'tcp80', ssh: 'tcp22', smtp: 'tcp25', rdp: 'tcp3389', dns: '53', telnet: 'tcp23', smb: 'tcp445', syslog: '514' };
const port = s => { s = flat(s); const n = (s.match(/\d+/) || [])[0] || (PORTS[s] || '').replace(/\D/g, ''), p = (s.match(/tcp|udp/) || (PORTS[s] || '').match(/tcp|udp/) || [''])[0]; return n ? { n: +n, p } : null; };
const num = s => { const m = /-?\d+(?:[.,]\d+)?/.exec(String(s).replace(/[\s  ]/g, '')); return m ? parseFloat(m[0].replace(',', '.')) : null; };
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const date = s => { s = flat(s); let m;
  if ((m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return [+m[3], +m[2], +m[1]];
  if ((m = /(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?/.exec(s))) return [+m[1], +m[2], m[3] ? +m[3] % 100 + 2000 : 0];
  if ((m = /(\d{1,2})(?:er)? ([a-z]+)(?: (\d{4}))?/.exec(s)) && MONTHS.includes(m[2])) return [+m[1], MONTHS.indexOf(m[2]) + 1, +(m[3] || 0)]; return null; };
const hour = s => { const m = (flat(s).match(/\d+/g) || []).map(Number); return m.length ? m : null; };
const items = s => [...new Set(flat(s).replace(/\b(lignes?|regles?|comptes?|documents?|et|n°|no)\b/g, ' ').split(/[\s,;/+]+/).map(x => x.replace(/^[lr]?0*(\d+)$/, '$1')).filter(Boolean))];
const same = {
  txt: (a, b) => flat(a) === flat(b), choix: (a, b) => a === b, ip: (a, b) => { const x = ip(a); return x !== null && x === ip(b); },
  port: (a, b) => { const x = port(a), y = port(b); return !!x && x.n === y.n && (!x.p || !y.p || x.p === y.p); },
  num: (a, b, c) => { const x = num(a); return x !== null && Math.abs(x - num(b)) <= (c.tol || 0); },
  date: (a, b) => { const x = date(a), y = date(b); return !!x && x[0] === y[0] && x[1] === y[1] && (!x[2] || x[2] === y[2]); },
  heure: (a, b) => { const x = hour(a), y = hour(b); return !!x && x[0] === y[0] && (x[1] || 0) === (y[1] || 0) && (x[2] === undefined || y[2] === undefined || x[2] === y[2]); },
};
// Part obtenue, de 0 à 1. Une liste donne une part des points ; chaque élément en trop en retire un.
function check(c, v) {
  if (!String(v || '').trim()) return 0;
  if (c.type === 'liste') { const got = items(v), want = items(c.ok.join(' ')), good = got.filter(x => want.includes(x)).length; return Math.max(0, good - (got.length - good)) / want.length; }
  return c.ok.some(o => same[c.type || 'txt'](v, o, c)) ? 1 : 0;
}
// Points d'une question : champs vérifiés + critères que l'apprenant s'attribue (0 non, 1 en partie, 2 oui)
const NOTES = ['Non', 'En partie', 'Oui'];
function mark(S, q, notes) {
  const n = Array.isArray(notes[q.id]) ? notes[q.id] : [], val = i => (n[i] === 0 || n[i] === 1 || n[i] === 2 ? n[i] : null);
  const auto = (q.champs || []).reduce((a, c) => a + Math.floor(c.pts * check(c, txt(`r.${S.id}.${q.id}.${c.id}`)) * 2) / 2, 0);
  const g = q.grille || []; return { got: auto + g.reduce((a, [p], i) => a + p * (val(i) || 0) / 2, 0), val, left: g.filter((_, i) => val(i) === null).length };
}
const qpts = q => (q.champs || []).reduce((a, c) => a + c.pts, 0) + (q.grille || []).reduce((a, g) => a + g[0], 0);
function result(S) {
  const notes = rec('note.' + S.id), c = {}; let got = 0, max = 0, left = 0;
  for (const q of questions(S)) { const k = q.comp.slice(0, 4), m = mark(S, q, notes), p = qpts(q); c[k] ||= [0, 0]; c[k][0] += m.got; c[k][1] += p; got += m.got; max += p; left += m.left; }
  return { got, max, left, c };
}
DEF.api = { check, qpts, questions, missions, result };

// ------------------------------------------------------------ documents : blocs de texte simple, jamais de HTML dans les données
function block(b) {
  if (typeof b === 'string') return `<p>${fmt(b)}</p>`;
  if (b.h) return `<h3>${esc(b.h)}</h3>`;
  if (b.ul || b.ol) { const t = b.ul ? 'ul' : 'ol'; return `<${t}>${(b.ul || b.ol).map(x => `<li>${fmt(x)}</li>`).join('')}</${t}>`; }
  if (b.pre) return `<pre class="e7-pre" tabindex="0">${esc(b.pre)}</pre>`;
  if (b.log) return `<div class="e7-log" tabindex="0" role="group" aria-label="Journal, lignes numérotées"><ol>${b.log.map((l, i) => `<li><span>${i + 1}</span><code>${esc(l)}</code></li>`).join('')}</ol></div>`;
  if (b.t) return `<div class="e7-tab" tabindex="0" role="group" aria-label="${esc(b.cap || 'Tableau')}"><table>${b.cap ? `<caption>${esc(b.cap)}</caption>` : ''}<thead><tr>${b.t.map(x => `<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${b.r.map(r => `<tr>${r.map((x, i) => i ? `<td>${fmt(x)}</td>` : `<th scope="row">${fmt(x)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  if (b.loi) return `<blockquote class="e7-loi">${b.loi.map(x => `<p>${fmt(x)}</p>`).join('')}</blockquote>`;
  if (b.svg) return schema(b);
  return '';
}
function schema({ svg: s, alt }) {
  const w = n => n.w || Math.max(96, Math.round(Math.max(n.t.length * 8, (n.s || '').length * 7.2) + 22)), at = Object.fromEntries(s.nodes.map(n => [n.id, n]));
  return `<figure class="e7-fig"><div tabindex="0" role="group" aria-label="Schéma, à faire défiler"><svg viewBox="0 0 ${s.w} ${s.h}" role="img" aria-label="${esc(alt)}">
    ${(s.zones || []).map(z => `<rect class="z" x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="10"/><text class="zt" x="${z.x + 12}" y="${z.y + 20}">${esc(z.t)}</text>`).join('')}
    ${s.links.map(([a, b]) => `<line x1="${at[a].x}" y1="${at[a].y}" x2="${at[b].x}" y2="${at[b].y}"/>`).join('')}
    ${s.nodes.map(n => `<rect class="n${n.k ? ' ' + n.k : ''}" x="${n.x - w(n) / 2}" y="${n.y - 22}" width="${w(n)}" height="44" rx="8"/><text x="${n.x}" y="${n.y + (n.s ? -3 : 5)}">${esc(n.t)}</text>${n.s ? `<text class="s" x="${n.x}" y="${n.y + 14}">${esc(n.s)}</text>` : ''}`).join('')}
    </svg></div><figcaption>${fmt(alt)}</figcaption></figure>`;
}
const source = d => d.src ? `<p class="e7-src">Source : <a href="${esc(d.src[1])}" target="_blank" rel="noopener noreferrer">${esc(d.src[0])}</a></p>` : '';

// ------------------------------------------------------------ pages
U.views['bts-e7'] = (main, r) => BM.open(main, r, ['index'], () => {
  const all = list(), m = /^(faire|corrige)-(.+)$/.exec(r.sub), x = m && all.find(s => s.id === m[2]);
  BM.steps(MOD, all.map(s => 'fait-' + s.id));
  if (x) { BM.open(main, r, [x.id], () => (m[1] === 'faire' ? work : correct)(main, BM.data(MOD, x.id))); return; }
  if (r.sub === 'methode') { BM.open(main, r, ['methode'], () => page(main, 'methode', methode(BM.data(MOD, 'methode')))); return; }
  const p = { sujets, cas, bilan }[r.sub]; page(main, p ? r.sub : '', (p || accueil)());
});
function page(main, tab, p, hooks) {
  main.innerHTML = BM.page(MOD, { ...p, crumb: tab ? p.crumb || p.title : '', body: BM.tabs(MOD, tab, TABS) + p.body });
  BM.bind(main, MOD, hooks);
  const on = U.$('.bx-tabs [aria-current]', main); if (on) { const bar = on.parentElement; bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 16; }
}
const started = id => Object.keys(BM.text.all(MOD)).some(k => k.startsWith(`r.${id}.`));
function card(x) {
  const res = rec('res.' + x.id), fini = BM.done(MOD, 'fait-' + x.id), on = started(x.id), ok = typeof res.got === 'number' && typeof res.max === 'number';
  return `<li class="u-card"><small>${esc(x.theme)}</small><h3>${esc(x.org)}</h3><p>${fmt(x.text)}</p>
    <p class="e7-meta">${x.minutes >= 120 ? x.minutes / 60 + ' heures' : x.minutes + ' minutes'} · ${x.points} points${ok ? ` · <b>${fini ? 'Corrigé' : 'Correction en cours'} : ${nb(res.got)} sur ${nb(res.max)}</b>` : on ? ' · <b>Commencé</b>' : ''}</p>
    <div class="bx-act"><a class="btn ${on ? 'ghost' : ''}" href="#bts-e7-faire-${x.id}">${on ? 'Reprendre' : 'Commencer'}<span class="e7-sr"> : ${esc(x.org)}</span></a>${on || fini ? `<a class="btn" href="#bts-e7-corrige-${x.id}">${fini ? 'Voir la correction' : 'Corriger'}<span class="e7-sr"> : ${esc(x.org)}</span></a>` : ''}</div></li>`;
}
const cards = l => `<ul class="e7-cards">${l.map(card).join('')}</ul>`;
function accueil() {
  const I = BM.data(MOD, 'index');
  return { lead: 'L\'épreuve « Cybersécurité des services informatiques » : une situation d\'entreprise, des documents, et des réponses à rédiger. Ici, tu t\'entraînes sur des organisations inventées.', body: `
    ${BM.sec('go', 'Par où commencer', `<ol class="e7-path">
      <li><a href="#bts-e7-methode"><b>Lis la méthode</b><span>Dix minutes : lire un dossier, tenir 4 heures, justifier.</span></a></li>
      <li><a href="#bts-e7-cas"><b>Fais un cas court</b><span>${I.cas.length} cas de 30 à 40 minutes, un thème chacun, toute l'année.</span></a></li>
      <li><a href="#bts-e7-sujets"><b>Passe à un sujet complet</b><span>${I.sujets.length} sujets de 4 heures sur 80 points, quand les cours du bloc 3 sont vus.</span></a></li>
      <li><a href="#bts-e7-bilan"><b>Regarde ton bilan</b><span>Tes points par compétence, et les cours à revoir.</span></a></li></ol>`)}
    ${BM.sec('exam', 'L\'épreuve', BM.facts([
      ['Forme', 'Étude de cas écrite de 4 heures'], ['Coefficient', '4'],
      ['Date', 'Le même jour pour tous. Pour la session 2026, c\'était le 21 mai 2026.'],
      ['Le sujet', 'Une situation construite à partir d\'un cas réel, découpée en plusieurs dossiers sur des missions différentes. Un dossier documentaire donne le contexte, l\'architecture, les moyens, le cadre juridique et les besoins.'],
      ['Dossier à rendre', 'Aucun avant l\'épreuve : tu rends ta copie.'],
      ['Observé en 2022 et 2023', 'Deux ou trois dossiers, 80 points au total, 18 à 19 pages dont 12 à 13 de documents. C\'est une observation, sans valeur de règle : ta session peut être différente.'],
    ]) + '<p class="mut bx-small">Vérifie la date et les consignes de ta session sur ta convocation. Les sujets proposés ici sont originaux : ce ne sont ni des sujets officiels ni des adaptations.</p>')}
    ${BM.panel()}` };
}
const sujets = () => ({ title: 'Sujets de 4 heures', lead: 'Chaque sujet couvre les cinq compétences du bloc 3. Bloque une vraie demi-journée : papier, stylo, téléphone éteint.', body: BM.sec('l', 'Choisis une organisation', cards(BM.data(MOD, 'index').sujets)) });
const cas = () => ({ title: 'Cas courts', lead: 'Un thème, trois ou quatre documents, quelques questions. Le rythme est celui de l\'épreuve : 3 minutes par point.', body: BM.sec('l', 'Choisis un thème', cards(BM.data(MOD, 'index').cas)) });
function methode(M) {
  return { title: 'Méthode', lead: M.lead, body: M.parties.map((p, i) => BM.sec('m' + i, p.t, `<div class="e7-txt">${p.b.map(block).join('')}</div>`)).join('') + `<div class="bx-act">${BM.printBtn('Imprimer la méthode')}<a class="btn" href="#bts-e7-cas">Faire un cas court${U.icon('arrow')}</a></div>` };
}
const coursesOf = k => U.catalog.courses.filter(c => c.track === 'sisr' && (c.comp || []).some(x => x.startsWith(k)));
const bars = (c, more = false) => `<ul class="e7-bars">${B3.filter(([k]) => c[k]).map(([k, name]) => { const [g, m] = c[k], f = m ? g / m : 0;
  return `<li><div><b>${k}</b> ${esc(name)}</div><p><span class="e7-bar" aria-hidden="true"><i style="width:${Math.round(f * 100)}%"></i></span><strong>${nb(g)} / ${nb(m)}</strong> <span>${f < .5 ? 'à reprendre' : f < .75 ? 'à consolider' : 'solide'}</span></p>${more || f < .75 ? `<p class="bx-small">Cours : ${coursesOf(k).map(x => BM.course(x.id)).join(', ')}</p>` : ''}</li>`; }).join('')}</ul>`;
const okRes = r => isObj(r.c) && typeof r.got === 'number' && typeof r.max === 'number';
function bilan() {
  const c = {}, done = list().map(x => [x, rec('res.' + x.id)]).filter(([, r]) => okRes(r));
  for (const [, r] of done) for (const [k] of B3) { const v = r.c[k]; if (!Array.isArray(v) || !v.every(Number.isFinite)) continue; c[k] ||= [0, 0]; c[k][0] += v[0]; c[k][1] += v[1]; }
  return { title: 'Bilan par compétence', crumb: 'Bilan', lead: 'Le cumul de tous les sujets et cas que tu as corrigés. Une partie des points vient de ton auto-évaluation : ce n\'est pas une note d\'examen.', body: `
    ${BM.sec('c', 'Tes points sur le bloc 3', done.length ? bars(c, true) : '<p>Rien à afficher pour l\'instant. Fais un cas court, puis corrige-le : tes points arriveront ici.</p><div class="bx-act"><a class="btn" href="#bts-e7-cas">Choisir un cas court</a></div>')}
    ${done.length ? BM.sec('s', 'Les entraînements comptés', `<ul class="bx-list">${done.map(([x, r]) => `<li><a href="#bts-e7-corrige-${x.id}">${esc(x.org)}</a> : ${nb(r.got)} sur ${nb(r.max)}${r.left ? `, ${U.plural(r.left, 'critère')} à évaluer` : ''}</li>`).join('')}</ul>`) : ''}
    ${BM.sec('point', 'Fais le point toi-même', `<p class="mut u-xhint">Où en es-tu aujourd'hui ? Sois honnête : personne d'autre ne voit tes réponses. Les cinq niveaux sont ceux des grilles d'oral du BTS.</p>${BM.grid(MOD, B3.map(([k, name]) => ['bilan.' + k, `${name} (${k})`]))}`)}
    <div class="bx-act">${BM.printBtn('Imprimer le bilan')}</div>
    ${BM.panel()}` };
}

// ------------------------------------------------------------ écran de travail : documents d'un côté, questions de l'autre
function field(S, q, c) {
  const key = `r.${S.id}.${q.id}.${c.id}`, id = 'e7-' + key.replace(/\W/g, '-'), v = txt(key);
  return `<div class="e7-f"><label for="${id}">${esc(c.label)}</label>${c.type === 'choix'
    ? `<select id="${id}" data-bx-text="${esc(key)}"><option value="">Choisir</option>${c.options.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
    : `<input type="text" id="${id}" data-bx-text="${esc(key)}" value="${esc(v)}" autocomplete="off" autocapitalize="off" spellcheck="false" ${c.ex ? `placeholder="${esc(c.ex)}"` : ''}>`}</div>`;
}
const ask = (S, q) => `<article class="e7-q" data-q="${q.id}"><h4><span class="e7-n">${q.id}</span> ${fmt(q.q)}</h4><p class="e7-meta">${pts(qpts(q))}</p>
  ${q.champs ? `<div class="e7-fs">${q.champs.map(c => field(S, q, c)).join('')}</div>` : ''}
  ${q.grille ? BM.editor(MOD, { key: `r.${S.id}.${q.id}`, label: q.champs ? 'Ta justification' : 'Ta réponse', rows: q.lignes || 6 }) : ''}</article>`;
function work(main, S) {
  const court = S.minutes < 120, back = court ? 'cas' : 'sujets', ms = missions(S), pos = rec('pos.' + S.id);
  const docs = [{ id: 'ctx', title: 'Présentation du contexte', body: [...S.contexte, ...(S.lexique ? [{ h: 'Lexique' }, { t: ['Mot', 'Sens'], r: S.lexique }] : [])] }, ...S.docs.map((d, i) => ({ ...d, n: i + 1 }))];
  const name = d => d.n ? `Document ${d.n} : ${d.title}` : d.title, num = Object.fromEntries(S.docs.map((d, i) => [d.id, i + 1]));
  let doc = docs.some(d => d.id === pos.d) ? pos.d : 'ctx', mi = Math.max(0, ms.findIndex(m => m.id === pos.m));
  main.innerHTML = `<div class="bxm bx-e7 u-h e7-full" style="--h:${U.model.track('sisr').hue}" data-side="docs">
    <header class="e7-top"><a class="lnk" href="#bts-e7-${back}">${U.icon('left')}Quitter</a><h1>${esc(S.org)}<small>${esc(S.title)}</small></h1><div class="e7-time"></div>
      <div class="e7-tools" data-bx-noprint>${BM.printBtn('Imprimer')}${U.fsBtn('btn ghost icon')}<button type="button" class="btn" data-end>Terminer</button></div></header>
    <div class="e7-switch" role="group" aria-label="Partie affichée" data-bx-noprint><button type="button" data-side="docs" aria-pressed="true">Documents</button><button type="button" data-side="qs" aria-pressed="false">Questions</button></div>
    <div class="e7-app">
      <section class="e7-pane e7-docs" aria-label="Dossier documentaire"><div class="e7-bar1" data-bx-noprint><label class="e7-sr" for="e7-doc">Document affiché</label><select id="e7-doc">${docs.map(d => `<option value="${d.id}">${esc(name(d))}</option>`).join('')}</select>
        <button type="button" class="btn ghost icon" data-dstep="-1" aria-label="Document précédent">${U.icon('left')}</button><button type="button" class="btn ghost icon" data-dstep="1" aria-label="Document suivant">${U.icon('right')}</button></div>
        <div class="e7-scroll" tabindex="-1">${docs.map(d => `<article data-doc="${d.id}" class="e7-doc e7-txt" hidden><h2>${esc(name(d))}</h2>${d.body.map(block).join('')}${source(d)}</article>`).join('')}</div></section>
      <section class="e7-pane e7-qs" aria-label="Questions"><div class="e7-bar1" data-bx-noprint><label class="e7-sr" for="e7-mis">Mission affichée</label><select id="e7-mis"></select>
        <button type="button" class="btn ghost icon" data-mstep="-1" aria-label="Mission précédente">${U.icon('left')}</button><button type="button" class="btn ghost icon" data-mstep="1" aria-label="Mission suivante">${U.icon('right')}</button></div>
        <div class="e7-scroll" tabindex="-1">${ms.map(m => `<div data-m="${m.id}" class="e7-m" hidden><header><p class="e7-dos">Dossier ${m.d.id} : ${esc(m.d.title)} (${pts(m.d.missions.flatMap(x => x.qs).reduce((a, q) => a + qpts(q), 0))})</p>${m.n === 1 && m.d.intro ? `<p>${fmt(m.d.intro)}</p>` : ''}<h2>Mission ${m.n} : ${esc(m.title)}</h2><p>${fmt(m.intro)}</p>
          <p class="e7-refs"><span>Documents utiles :</span> <span class="e7-po">${m.docs.map(d => num[d]).join(', ')}</span>${m.docs.map(d => `<button type="button" class="btn ghost sm" data-open="${d}">Document ${num[d]}</button>`).join(' ')}</p></header>${m.qs.map(q => ask(S, q)).join('')}
          <div class="bx-act">${m === ms[ms.length - 1] ? '<button type="button" class="btn go" data-end>Terminer et corriger</button>' : '<button type="button" class="btn" data-mstep="1">Mission suivante</button>'}</div></div>`).join('')}</div></section>
    </div></div>`;
  const root = U.$('.e7-full', main), dBox = U.$('.e7-docs .e7-scroll', main), qBox = U.$('.e7-qs .e7-scroll', main), tops = {};
  const keep = () => BM.text.set(MOD, 'pos.' + S.id, { d: doc, m: ms[mi].id });
  const side = s => { root.dataset.side = s; U.$$('.e7-switch button', main).forEach(b => b.setAttribute('aria-pressed', b.dataset.side === s)); };
  const count = () => { const v = U.$('#e7-mis', main); v.innerHTML = ms.map((m, i) => `<option value="${i}" ${i === mi ? 'selected' : ''}>${m.d.id}${m.n} · ${esc(m.title)} (${m.qs.filter(q => answered(S, q)).length}/${m.qs.length})</option>`).join(''); };
  const showDoc = id => { tops[doc] = dBox.scrollTop; doc = id; U.$$('[data-doc]', main).forEach(a => { a.hidden = a.dataset.doc !== id; }); U.$('#e7-doc', main).value = id; dBox.scrollTop = tops[id] || 0; const i = docs.findIndex(d => d.id === id); U.$('[data-dstep="-1"]', main).disabled = !i; U.$('[data-dstep="1"]', main).disabled = i === docs.length - 1; keep(); };
  const showM = i => { mi = i; U.$$('[data-m]', main).forEach(a => { a.hidden = a.dataset.m !== ms[i].id; }); qBox.scrollTop = 0; U.$('.e7-bar1 [data-mstep="-1"]', main).disabled = !i; U.$('.e7-bar1 [data-mstep="1"]', main).disabled = i === ms.length - 1; count(); keep(); };
  BM.bind(main, MOD, { onText: count });
  showDoc(doc); showM(mi);
  const t = BM.timer(U.$('.e7-time', main), { mod: MOD, id: 'faire-' + S.id, secs: S.minutes * 60, label: 'Temps restant', warn: court ? [300, 60] : [3600, 1800, 600] });
  U.listen(main, 'change', e => { if (e.target.id === 'e7-doc') showDoc(e.target.value); if (e.target.id === 'e7-mis') showM(+e.target.value); });
  U.listen(main, 'click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.side) side(d.side);
    if (d.dstep) showDoc(docs[docs.findIndex(x => x.id === doc) + +d.dstep].id);
    if (d.mstep) { showM(mi + +d.mstep); qBox.focus({ preventScroll: true }); }
    if (d.open) { showDoc(d.open); side('docs'); if (G.matchMedia('(max-width:900px)').matches) dBox.focus({ preventScroll: true }); }
    if (d.end !== undefined) {
      const n = questions(S).filter(q => !answered(S, q)).length;
      if (!(await U.dialog({ title: 'Terminer et passer à la correction ?', body: `${n ? `${U.plural(n, 'question')} sans réponse. ` : ''}Le chronomètre se met en pause et le corrigé s'affiche. Tes réponses sont gardées.`, ok: 'Voir la correction', cancel: 'Continuer le sujet' }))) return;
      t.pause(); if (U.fs.el()) U.fs.exit(); U.go('bts-e7-corrige-' + S.id);
    }
  });
}

// ------------------------------------------------------------ correction : réponses, barème, erreurs fréquentes, points par compétence
function correct(main, S) {
  const id = S.id, court = S.minutes < 120, store = () => { const r = result(S); if (started(id) || Object.keys(rec('note.' + id)).length) BM.text.set(MOD, 'res.' + id, { got: r.got, max: r.max, left: r.left, c: r.c }); return r; };
  const mine = (q, notes) => {
    const m = mark(S, q, notes), t = txt(`r.${id}.${q.id}`).trim();
    const f = (q.champs || []).map(c => { const v = txt(`r.${id}.${q.id}.${c.id}`).trim(), k = check(c, v); return `<tr class="${k === 1 ? 'ok' : 'no'}"><th scope="row">${esc(c.label)}</th><td>${v ? `<code>${esc(v)}</code>` : 'sans réponse'}</td><td>${k === 1 ? 'Juste' : k > 0 ? 'Incomplet' : 'À revoir'}</td><td><code>${esc(c.ok[0])}</code></td><td>${nb(Math.floor(c.pts * k * 2) / 2)} / ${nb(c.pts)}</td></tr>`; }).join('');
    return `<article class="u-card e7-c" data-c="${q.id}"><h3><span class="e7-n">${q.id}</span> ${fmt(q.q)}</h3><p class="e7-meta">${q.comp} · ${esc(BM.compName(q.comp))} · <b data-got>${nb(m.got)}</b> sur ${pts(qpts(q))}</p>
      ${f ? `<div class="e7-tab"><table><caption>Vérifié par l'application</caption><thead><tr><th scope="col">Élément</th><th scope="col">Ta réponse</th><th scope="col">Résultat</th><th scope="col">Attendu</th><th scope="col">Points</th></tr></thead><tbody>${f}</tbody></table></div>` : ''}
      ${q.grille ? `<h4>Ce que tu as écrit</h4><div class="e7-mine">${t ? esc(t) : '<span class="mut">Rien dans l\'application. Si tu as répondu sur papier, prends ta copie.</span>'}</div>` : ''}
      <h4>Réponse attendue</h4><div class="e7-txt">${[].concat(q.rep).map(block).join('')}</div>
      ${q.grille ? `<h4>Ton auto-évaluation</h4><div class="e7-g">${q.grille.map(([p, x], i) => `<fieldset data-g="${i}"><legend>${fmt(x)} <span class="mut">(${pts(p)})</span></legend><div>${NOTES.map((l, n) => `<label><input type="radio" name="e7-${q.id}-${i}" value="${n}" ${m.val(i) === n ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>`).join('')}</div>` : ''}
      <h4>Erreurs fréquentes</h4><ul class="bx-list">${q.err.map(x => `<li>${fmt(x)}</li>`).join('')}</ul>${q.voir ? `<p class="bx-small">À revoir : ${q.voir.map(BM.course).join(', ')}</p>` : ''}</article>`; };
  const sum = r => `<p class="e7-total"><b>${nb(r.got)}</b> sur ${nb(r.max)}${r.left ? '' : `, soit ${nb(Math.round(r.got / r.max * 200) / 10)} sur 20 à titre indicatif`}</p><p>${r.left ? `Il reste <b>${U.plural(r.left, 'critère')}</b> à évaluer.` : 'Tous les critères sont évalués.'}</p>${bars(r.c)}`;
  const notes = rec('note.' + id), first = store();
  main.innerHTML = BM.page(MOD, { title: `Correction : ${S.org}`, crumb: 'Correction', lead: S.title, body: `
    <p class="u-note">${U.icon('eye')}<span>L'application vérifie seulement les réponses fermées. Les réponses rédigées, c'est toi qui les évalues, critère par critère : elle ne sait pas les noter. Une autre formulation juste vaut les points. Dans le doute, choisis « En partie ».</span></p>
    ${BM.sec('sum', 'Tes points', `<div class="u-card e7-sum" data-sum aria-live="polite">${sum(first)}</div>`)}
    ${missions(S).map(m => BM.sec('m' + m.id.replace('.', '-'), `${court ? '' : `Dossier ${m.d.id}, `}Mission ${m.n} : ${m.title}`, m.qs.map(q => mine(q, notes)).join(''))).join('')}
    <div class="bx-act"><a class="btn" href="#bts-e7-bilan">Voir mon bilan</a><a class="btn ghost" href="#bts-e7-faire-${id}">Revenir au sujet</a>${BM.printBtn('Imprimer la correction')}<button type="button" class="lnk u-danger" data-reset>Recommencer à zéro</button></div>` });
  BM.bind(main, MOD);
  U.listen(main, 'change', e => {
    const f = e.target.closest('[data-g]'); if (!f) return; const box = f.closest('[data-c]'), q = questions(S).find(x => x.id === box.dataset.c), n = rec('note.' + id);
    const a = q.grille.map((_, i) => (Array.isArray(n[q.id]) && [0, 1, 2].includes(n[q.id][i]) ? n[q.id][i] : null)); a[+f.dataset.g] = +e.target.value; n[q.id] = a; BM.text.set(MOD, 'note.' + id, n);
    U.$('[data-got]', box).textContent = nb(mark(S, q, n).got); const r = store(); U.$('[data-sum]', main).innerHTML = sum(r);
    if (r.left || BM.done(MOD, 'fait-' + id)) return;
    if (started(id)) U.store.addXP(court ? 20 : 80, f); // une seule fois, et seulement si des réponses ont été saisies
    BM.step(MOD, 'fait-' + id); BM.refresh(main, MOD);
  });
  U.listen(main, 'click', async e => {
    if (!e.target.closest('[data-reset]') || !(await U.dialog({ title: 'Recommencer à zéro ?', body: 'Tes réponses, tes points et le chronomètre de cet entraînement seront effacés de ce navigateur.', ok: 'Tout effacer', danger: true }))) return;
    for (const k of Object.keys(BM.text.all(MOD))) if (k.startsWith(`r.${id}.`) || [`note.${id}`, `res.${id}`, `pos.${id}`].includes(k)) BM.text.del(MOD, k);
    BM.timer(document.createElement('div'), { mod: MOD, id: 'faire-' + id, secs: S.minutes * 60 }).reset(); U.go('bts-e7-faire-' + id);
  });
}
})(window);

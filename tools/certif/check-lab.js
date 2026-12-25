#!/usr/bin/env node
/* Valide un fichier du lab blanc CCIE (format : tools/certif/LAB.md). Sans dépendance.
   Usage : node tools/certif/check-lab.js certif/ccie/doo-net-1.js [autres fichiers…]
           node tools/certif/check-lab.js            tous les fichiers de certif/ccie/
   Section DOO : jouée dans le vrai moteur du cours. Au départ aucune tâche faite, sauf les « ne pas casser » ; toutes après la solution, puis
   après une sauvegarde et une reprise ; total des points égal au poids du domaine ; rien ne dépend d'un identifiant de mission.
   Scénario Design : structure, bonnes réponses, explication de chaque proposition avec un document déjà arrivé et une phrase qui s'y trouve.
   Affiche « LAB OK : <fichier> (…) » par fichier valide ; code de sortie 1 si l'un d'eux est en erreur. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// Même environnement que tools/validate.js : le noyau des cours, sans navigateur
function context() {
  const quiet = { log() {}, info() {}, warn() {}, error() {} };
  const ctx = { console: quiet, setTimeout, clearTimeout, setInterval, clearInterval, performance: { now: () => 0 }, matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0,
    document: { createElement: () => ({}), createElementNS: () => ({}), head: { appendChild() {} }, addEventListener() {} }, navigator: {}, localStorage: { getItem: () => null, setItem() {} } };
  ctx.window = ctx.globalThis = ctx.self = ctx; vm.createContext(ctx);
  for (const f of ['catalog.js', 'kit/widgets.js', 'kit/games.js', 'kit/vgames.js']) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}
const CAT = context().Uptime.catalog, TRACK = CAT.tracks.find(t => t.id === 'ccie'), COURSES = CAT.courses.filter(c => c.track === 'ccie');
// Points du programme, au niveau le plus fin, lus dans la table de CCIE.md : « 1.2.h », ou « 3.1 » quand le point n'est pas découpé
const POINTS = (() => {
  const all = new Set();
  for (const l of read('tools/certif/CCIE.md').split('\n')) { const m = /^\|\s*\d+ %\s*\|\s*([1-9])\.0 /.exec(l); if (m) for (const x of l.matchAll(/(?<![\d.v])([1-9])\.([1-9])(?:\.([a-z]))?(?![\w.])/g)) if (x[1] === m[1]) all.add(x[0]); }
  for (const p of [...all]) if (/[a-z]$/.test(p)) all.delete(p.slice(0, -2));
  return all;
})();
// État déclaré dans app/lab.js : ON (publié), DRAFT (amorce)
const declared = id => (new RegExp(`'${id}': (ON|DRAFT)`).exec(read('app/lab.js')) || [])[1];
const domOf = n => TRACK.domains.find(d => parseInt(d.n, 10) === n);

function check(file) {
  const err = [], warn = [], out = info => ({ err, warn, info }), id = path.basename(file, '.js'), m = /^(?:des-(\d+)|doo-([a-z]+)-(\d+))$/.exec(id);
  const dom = m && m[2] && TRACK.domains.find(d => d.id === m[2]);
  if (!m || (m[2] && !dom)) { err.push(`nom de fichier inattendu : attendu des-<n>.js ou doo-<${TRACK.domains.map(d => d.id).join('|')}>-<n>.js`); return out(); }
  const src = fs.readFileSync(file, 'utf8'), ctx = context(), E1 = f => { try { return f(); } catch (e) { err.push(e && e.message); return null; } };
  // Chargé avant tout moteur, comme sur l'accueil du lab : l'espace de noms du cours n'est utilisable que dans build()
  try { vm.runInContext(src, ctx, { filename: file, timeout: 5000 }); } catch (e) { err.push(`le fichier ne se charge pas seul : ${e.message} (l'espace de noms du moteur ne s'utilise que dans build)`); return out(); }
  const D = ((ctx.UPTIME_LAB || {}).ccie || {})[id];
  if (!D) { err.push(`UPTIME_LAB.ccie['${id}'] absent`); return out(); }
  if (Buffer.byteLength(src) > 200 * 1024) err.push('fichier de plus de 200 Ko');
  if (D.draft !== undefined && D.draft !== 1) err.push('draft vaut 1 (amorce) ou n\'est pas écrit');
  const st = declared(id);
  if (!st) warn.push(`pas encore déclaré dans FILES (app/lab.js) : ajouter '${id}': DRAFT ou ON`); else if (D.draft && st === 'ON') err.push('amorce (draft: 1) déclarée ON dans app/lab.js');
  const keys = (at, o, ok) => { for (const k of Object.keys(o)) if (!ok.includes(k)) err.push(`${at} : champ inconnu « ${k} »`); };
  const text = (at, s, min) => {
    if (typeof s !== 'string' || s.trim().length < min) { err.push(`${at} : texte absent ou trop court (${min} caractères au moins)`); return; }
    if ((s.match(/`/g) || []).length % 2) err.push(`${at} : accent grave non refermé`);
    if (/<\/?(b|i|em|strong|code|br|p|pre|ul|li|span|div)\b[^>]*>|&(nbsp|lt|gt|amp|quot);/i.test(s)) err.push(`${at} : HTML interdit ici (texte simple et \`code\` seulement)`);
  };
  const common = (at, x) => {
    if (!Number.isInteger(x.pts) || x.pts < 1) err.push(`${at} : pts, un entier positif attendu`);
    if (!POINTS.has(x.pt)) err.push(`${at} : point du programme « ${x.pt} » inconnu (niveau le plus fin, ex. 1.2.h)`);
    if (!COURSES.some(c => c.id === x.see)) err.push(`${at} : cours à revoir « ${x.see} » absent du parcours CCIE`);
  };
  text('titre (title)', D.title, 5);
  const o = { err, warn, D, id, dom, src, ctx, keys, text, common, E1 };
  return out(m[1] ? design(o) : section(o));
}

// ------------------------------------------------------------ scénario Design
function design({ err, warn, D, keys, text, common }) {
  keys('scénario', D, ['title', 'draft', 'docs', 'qs']);
  if (!Array.isArray(D.docs) || !D.docs.length || !Array.isArray(D.qs) || !D.qs.length) { err.push('docs et qs : deux tableaux non vides attendus'); return ''; }
  const norm = s => String(s).replace(/[`\s  ]+/g, ' ').trim(), qi = id => D.qs.findIndex(q => q.id === id), TXT = {}, FROM = {};
  D.docs.forEach((d, i) => {
    const at = `document ${d.id || i + 1}`, parts = []; keys(at, d, ['id', 't', 'at', 'body']); text(`${at}, titre (t)`, d.t, 3);
    if (!/^[a-z][a-z0-9-]*$/.test(d.id || '')) err.push(`${at} : id attendu en minuscules`); if (d.id in TXT) err.push(`${at} : id en double`);
    if (d.at !== undefined && qi(d.at) < 1) err.push(`${at} : at doit nommer une question du scénario, après la première`);
    for (const b of Array.isArray(d.body) ? d.body : []) {
      if (typeof b === 'string') { text(at, b, 5); parts.push(b); }
      else if (b.meta) b.meta.forEach(([k, v]) => parts.push(k + ' ' + v));
      else if (b.list) b.list.forEach(x => { text(at, x, 3); parts.push(x); });
      else if (b.table) { const n = (b.table.head || []).length; if (!n || !(b.table.rows || []).length || b.table.rows.some(r => r.length !== n)) err.push(`${at} : tableau sans en-tête, vide ou de largeur inégale`); else for (const r of b.table.rows) parts.push(...r); }
      else if (b.code) { if (!Array.isArray(b.code) || b.code.some(l => typeof l !== 'string' || /[\n\t]/.test(l))) err.push(`${at} : code doit être un tableau de lignes`); else parts.push(...b.code); }
      else if (b.svg) { if (!/^<svg [^>]*viewBox=/.test(b.svg)) err.push(`${at} : svg doit commencer par <svg … viewBox=…>`); if (/<script|<image|<foreignObject|\bon\w+=|https?:/i.test(b.svg)) err.push(`${at} : svg avec script, image ou lien externe`); text(`${at}, description du schéma (alt)`, b.alt, 20); parts.push(b.alt); }
      else err.push(`${at} : bloc inconnu (paragraphe, meta, list, table, code ou svg)`);
    }
    if (!parts.length) err.push(`${at} : body vide`);
    TXT[d.id] = parts.map(norm); FROM[d.id] = d.at ? qi(d.at) : 0;
  });
  if (D.docs[0].at) err.push('le premier document doit être présent dès la première question');
  const ids = new Set(), used = new Set(), pos = {}, seen = {}; let one = 0, longest = 0;
  D.qs.forEach((q, i) => {
    const at = q.id || `question ${i + 1}`; keys(at, q, ['id', 'pt', 'see', 'pts', 'q', 'code', 'pick', 'o', 'opts', 'rows']); common(at, q); text(`${at}, énoncé (q)`, q.q, 20);
    if (!/^q\d+$/.test(q.id || '')) err.push(`${at} : id attendu sous la forme q1`); if (ids.has(q.id)) err.push(`${at} : id en double`); ids.add(q.id);
    if (q.code !== undefined && (!Array.isArray(q.code) || q.code.some(l => typeof l !== 'string'))) err.push(`${at} : code doit être un tableau de lignes`);
    if (POINTS.has(q.pt)) seen[q.pt[0]] = 1;
    // Explication, document déjà arrivé, phrase présente mot pour mot
    const why = (a2, x) => {
      text(`${a2}, explication (why)`, x.why, 25);
      if (/\b(proposition|réponse|option) [A-F1-6]\b/i.test(x.why || '')) err.push(`${a2} : l'explication cite une position, or l'ordre est mélangé`);
      if (!Array.isArray(x.ref) || x.ref.length !== 2) { err.push(`${a2} : ref attendu, ['document', 'phrase qui tranche']`); return; }
      const [d, s] = x.ref; if (!TXT[d]) { err.push(`${a2} : document « ${d} » inexistant`); return; } used.add(d);
      if (FROM[d] > i) err.push(`${a2} : le document « ${d} » n'arrive qu'à ${D.qs[FROM[d]].id}`);
      if (norm(s).length < 8 || !TXT[d].some(p => p.includes(norm(s)))) err.push(`${a2} : la phrase « ${s} » n'est pas dans le document « ${d} »`);
    };
    if (q.rows) {
      if (q.o || q.pick) err.push(`${at} : une association a rows et opts, pas o ni pick`);
      if (!Array.isArray(q.opts) || q.opts.length < 3 || new Set(q.opts).size !== q.opts.length) { err.push(`${at} : opts, 3 propositions différentes au moins`); return; }
      if (q.rows.length < 3) err.push(`${at} : 3 lignes au moins`);
      q.opts.forEach((x, k) => { text(`${at}, opts ${k + 1}`, x, 2); if (/`/.test(x)) err.push(`${at} : pas de \`code\` dans opts (listes déroulantes)`); });
      q.rows.forEach((r, k) => { const a2 = `${at}, ligne ${k + 1}`; keys(a2, r, ['t', 'a', 'why', 'ref']); text(a2, r.t, 1); if (!Number.isInteger(r.a) || !q.opts[r.a]) err.push(`${a2} : a doit être le rang d'une proposition d'opts (0 pour la première)`); why(a2, r); });
      return;
    }
    if (!Array.isArray(q.o) || q.o.length < 4 || q.o.length > 6) { err.push(`${at} : 4 à 6 propositions attendues (o), ou une association (rows et opts)`); return; }
    const good = q.o.filter(x => x.ok).length;
    if (!good) err.push(`${at} : aucune bonne réponse (ok: 1)`);
    if (good === 1 ? q.pick !== undefined : q.pick !== good) err.push(`${at} : ${good} bonne(s) réponse(s), pick vaut ${q.pick}`);
    if (good > 3 || (good > 1 && q.o.length < good + 2)) err.push(`${at} : 3 bonnes réponses au plus, et 2 fausses au moins`);
    if (new Set(q.o.map(x => x.t)).size !== q.o.length) err.push(`${at} : propositions en double`);
    q.o.forEach((x, k) => { const a2 = `${at}, proposition ${k + 1}`; keys(a2, x, ['t', 'ok', 'why', 'ref']); if (x.ok !== undefined && x.ok !== 1) err.push(`${a2} : ok vaut 1 ou n'est pas écrit`); text(a2, x.t, 1); why(a2, x);
      if (/toutes (les|ces) (réponses|propositions)|aucune (des|de ces)|ci-dessus/i.test(x.t || '')) err.push(`${a2} : renvoie aux autres propositions, or l'ordre est mélangé`); });
    if (good === 1) { const k = q.o.findIndex(x => x.ok), len = q.o.map(x => String(x.t).length), mx = Math.max(...len); one++; pos[k] = (pos[k] || 0) + 1; if (len[k] === mx && len.filter(v => v === mx).length === 1) longest++; }
  });
  for (const d of D.docs) if (!used.has(d.id)) warn.push(`document « ${d.id} » cité par aucune explication`);
  if (one >= 8) { for (let k = 0; k < 4; k++) if ((pos[k] || 0) / one > .45) err.push(`bonne réponse en position ${k + 1} dans ${pos[k]} questions sur ${one} (45 % au plus)`); if (longest / one > .45) err.push(`la bonne réponse est la plus longue dans ${longest} questions sur ${one} (45 % au plus)`); }
  if (!D.draft) {
    if (D.qs.length < 16 || D.qs.length > 24) err.push(`${D.qs.length} questions : une vingtaine attendue (16 à 24)`);
    if (D.docs.filter(d => d.at).length < 2) err.push('au moins deux documents doivent arriver en cours de route (at)');
    if (!D.qs.some(q => q.rows) || !D.qs.some(q => q.pick)) err.push('les trois formes sont attendues : choix unique, choix multiple (pick) et association (rows)');
    const miss = TRACK.domains.filter(d => !seen[parseInt(d.n, 10)]); if (miss.length) warn.push(`domaines sans question : ${miss.map(d => d.n + ' ' + d.name).join(', ')}`);
  }
  return `${D.qs.length} questions, ${D.docs.length} documents, ${D.qs.reduce((a, q) => a + (q.pts || 0), 0)} points`;
}

// ------------------------------------------------------------ section Deploy, Operate and Optimize
function section({ err, warn, D, id, dom, src, ctx, keys, text, common, E1 }) {
  keys('section', D, ['title', 'draft', 'engine', 'build']);
  const c = COURSES.find(x => x.id === D.engine);
  if (!c || c.status !== 'ready') { err.push(`engine : « ${D.engine} » n'est pas un cours CCIE publié`); return ''; }
  if (c.xdom !== dom.id) err.push(`engine : ${D.engine} appartient au domaine ${c.xdom}, pas à ${dom.id}`);
  if (typeof D.build !== 'function') { err.push('build : une fonction qui renvoie la mission est attendue'); return ''; }
  if (/['"`](cci[a-z]+)-\d+['"`]/.test(src)) err.push('le fichier cite l\'identifiant d\'une mission de cours');
  ctx.GAMES = Object.create(ctx.GAMES);
  for (const f of c.files.filter(x => x.endsWith('.js'))) vm.runInContext(read(`courses/${c.id}/${f}`), ctx, { filename: `${c.id}/${f}` });
  const E = ctx.ENGINE, make = name => ({ ...D.build(), id: name, n: 0, title: D.title, level: 'Lab blanc' });
  const lab = E1(() => make(id)); if (!lab) return '';
  for (const k of ['id', 'n', 'title', 'level', 'mins', 'hints']) if (k in D.build()) err.push(`build : « ${k} » interdit dans une section de lab${k === 'hints' ? ' (aucun indice)' : ''}`);
  if (typeof lab.brief !== 'string' || lab.brief.length < 80) err.push('brief absent ou trop court');
  if (/data-|<script|\bon\w+=|https?:\/\//i.test(lab.brief || '')) warn.push('brief : HTML simple attendu (p, ul, li, b, code, blockquote, table)');
  const O = lab.objectives; if (!Array.isArray(O) || !O.length) { err.push('objectives absent'); return ''; }
  if (O.length > 8 || O.length < (D.draft ? 3 : 4)) err.push(`${O.length} tâches : 4 à 8 attendues`);
  O.forEach((o, k) => {
    const at = `tâche ${k + 1}`; keys(at, o, ['t', 'pts', 'pt', 'see', 'why', 'keep', 'c']); common(at, o); text(`${at}, énoncé (t)`, o.t, 20); text(`${at}, explication (why)`, o.why, 25);
    if (/`/.test(o.t || '')) err.push(`${at} : l'énoncé s'affiche tel quel, sans \`code\``);
    if (POINTS.has(o.pt) && domOf(+o.pt[0]) !== dom) err.push(`${at} : ${o.pt} n'est pas un point du domaine ${dom.n}`);
    if (o.keep !== undefined && o.keep !== 1) err.push(`${at} : keep vaut 1 ou n'est pas écrit`); if (typeof o.c !== 'function') err.push(`${at} : c, une fonction attendue`);
  });
  if (!O.some(o => o.keep)) err.push('aucune tâche « ne pas casser l\'existant » (keep: 1)');
  const tot = O.reduce((a, o) => a + (o.pts || 0), 0); if (tot !== dom.weight) err.push(`total de ${tot} points : ${dom.weight} attendus pour le domaine ${dom.n}`);
  if (err.length) return '';
  const steps = (lab.solutionSteps || []).length, terms = Object.keys(lab.solution || {}); let size = 0;
  if (!terms.length && !(steps && lab.solve)) { err.push('solution au terminal, ou solutionSteps avec solve, attendue'); return ''; }
  for (const r of [...terms, ...(lab.solOrder || [])]) if (!(lab.routers || {})[r]) err.push(`solution : « ${r} » n'a pas de terminal dans routers`);
  for (const r of terms) if (lab.solOrder && !lab.solOrder.includes(r)) err.push(`solution : « ${r} » absent de solOrder`);
  if (err.length) return '';

  // La section entière, sous deux identifiants : les résultats doivent être les mêmes
  const val = (L, l) => l.objectives.map((o, k) => { try { return !!o.c(L, E.api); } catch (e) { warn.push(`tâche ${k + 1} : l'objectif lève une exception (${e.message}), elle compte comme non faite`); return false; } });
  const bad = (v, l, want, when) => v.forEach((x, k) => { const w = want === 'start' ? !!l.objectives[k].keep : true; if (x !== w) err.push(`tâche ${k + 1} ${x ? 'déjà faite' : want === 'start' ? '« ne pas casser » fausse' : 'non faite'} ${when}`); });
  const again = (L, l) => { const s = JSON.stringify(E.snapshot(L)); size = Math.max(size, s.length); return E.restore(l, JSON.parse(s)); };
  for (const name of [id, 'autre-nom']) {
    const when = name === id ? '' : ' (avec un autre identifiant)', n0 = err.length, l = make(name), L = E1(() => E.createLab(l)); if (!L) return '';
    bad(val(L, l), l, 'start', 'au départ' + when); bad(val(again(L, l), l), l, 'start', 'au départ, après reprise' + when);
    if (terms.length) {
      const M = E.createLab(l);
      for (const r of l.solOrder || terms) { const S = E.session(M, r); for (const x of String(l.solution[r]).split('\n')) { const o = E.exec(S, x) || {}; if (name === id && /% ?(Invalid|Incomplete|Ambiguous|Unknown|Unrecognized)|command not found|simulateur/i.test(o.out || '')) warn.push(`solution, ${r} : « ${x.trim()} » donne « ${String(o.out).split('\n').find(z => /%|found|simulateur/i.test(z)).trim()} »`); } }
      bad(val(M, l), l, 'end', 'après la solution' + when); bad(val(again(M, l), l), l, 'end', 'après la solution et une reprise' + when);
    }
    if (l.solve) { const M = E.createLab(l); E1(() => l.solve(M, E.api)); bad(val(M, l), l, 'end', 'après solve' + when); bad(val(again(M, l), l), l, 'end', 'après solve et une reprise' + when); }
    if (err.length > n0) break;
  }
  if (size > 250 * 1024) err.push(`sauvegarde d'état de ${Math.round(size / 1024)} Ko : 250 Ko au plus`);
  return `${O.length} tâches, ${tot} points, moteur ${D.engine}, sauvegarde ${Math.round(size / 1024)} Ko`;
}

let files = process.argv.slice(2), bad = 0; const DIR = path.join(ROOT, 'certif', 'ccie');
if (!files.length) files = fs.readdirSync(DIR).filter(f => f.endsWith('.js')).sort().map(f => path.join(DIR, f));
for (const f of files) {
  const name = path.relative(process.cwd(), path.resolve(f)); let r;
  try { r = check(f); } catch (e) { r = { err: [e.stack.split('\n').slice(0, 2).join(' ')], warn: [] }; }
  [...new Set(r.warn)].forEach(m => console.log(`  avertissement : ${m}`));
  if (r.err.length) { bad++; [...new Set(r.err)].forEach(m => console.log(`  ERREUR : ${m}`)); console.log(`LAB EN ERREUR : ${name}`); }
  else console.log(`LAB OK : ${name} (${r.info})`);
}
process.exit(bad ? 1 : 0);

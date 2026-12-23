#!/usr/bin/env node
/* Valide un fichier de la banque de l'examen blanc (format : tools/certif/EXAMEN.md). Sans dépendance.
   Usage : node tools/certif/check-exam.js certif/encor/q-infra.js [autres fichiers…]   (sans argument : toute la banque)
   Affiche « EXAMEN OK : <fichier> (<n> questions) » par fichier valide ; code de sortie 1 à la première banque en erreur. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const DIGIT = { arch: 1, virt: 2, infra: 3, assur: 4, sec: 5, auto: 6 };

// Points du programme, lus dans ENCOR.md ; un point découpé en a, b, c… n'est accepté qu'avec sa lettre.
function programme() {
  const pts = new Set();
  for (const l of fs.readFileSync(path.join(__dirname, 'ENCOR.md'), 'utf8').split('\n')) {
    const m = /^\|\s*\d+ %\s*\|\s*([1-6])\.0 /.exec(l); if (!m) continue;
    for (const x of l.matchAll(/(?<![\d.v])([1-6])\.([1-9])(?:\.([a-z]))?(?![\w.])/g)) if (x[1] === m[1]) pts.add(x[0]);
  }
  for (const p of [...pts]) if (/[a-z]$/.test(p)) pts.delete(p.slice(0, -2));
  return pts;
}
function courses() {
  const w = {}; w.window = w; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'catalog.js'), 'utf8'), w);
  return new Set(w.Uptime.catalog.courses.filter(c => c.track === 'encor').map(c => c.id));
}

function check(file, PTS, CRS) {
  const err = [], warn = [];
  const dom = (/^q-([a-z]+)\.js$/.exec(path.basename(file)) || [])[1];
  if (!DIGIT[dom]) return { err: [`nom de fichier inattendu : attendu q-<${Object.keys(DIGIT).join('|')}>.js`], warn, n: 0 };
  const src = fs.readFileSync(file, 'utf8'), w = {}; w.window = w;
  try { vm.runInNewContext(src, w, { filename: file, timeout: 5000 }); } catch (e) { return { err: ['le fichier ne se charge pas : ' + e.message], warn, n: 0 }; }
  const Q = w.UPTIME_EXAM && w.UPTIME_EXAM.encor && w.UPTIME_EXAM.encor[dom];
  if (!Array.isArray(Q) || !Q.length) return { err: [`UPTIME_EXAM.encor.${dom} doit être un tableau non vide`], warn, n: 0 };

  const ids = new Set(), texts = new Map(), pos = {}, byPt = {}; let single = 0, longest = 0;
  const KEYS = ['id', 'pt', 'see', 'q', 'code', 'pick', 'o'];
  const text = (at, name, s, min) => {
    if (typeof s !== 'string' || s.trim().length < min) { err.push(`${at} : ${name} absent ou trop court (${min} caractères au moins)`); return; }
    if ((s.match(/`/g) || []).length % 2) err.push(`${at} : ${name}, accent grave non refermé`);
    if (/<\/?(b|i|em|strong|code|br|p|pre|ul|li|span)\b[^>]*>|&(nbsp|lt|gt|amp|quot);/i.test(s)) err.push(`${at} : ${name} contient du HTML (texte simple et \`code\` seulement)`);
  };
  Q.forEach((x, i) => {
    const at = (x && x.id) || `question n° ${i + 1}`;
    if (!x || typeof x !== 'object') { err.push(`${at} : objet attendu`); return; }
    for (const k of Object.keys(x)) if (!KEYS.includes(k)) err.push(`${at} : champ inconnu « ${k} »`);
    if (!new RegExp(`^${dom}-\\d{3}$`).test(x.id || '')) err.push(`${at} : id attendu sous la forme ${dom}-001`);
    if (ids.has(x.id)) err.push(`${at} : id en double`); ids.add(x.id);
    if (!PTS.has(x.pt) || +String(x.pt)[0] !== DIGIT[dom]) err.push(`${at} : point du programme « ${x.pt} » inconnu dans le domaine ${DIGIT[dom]}.0 (prendre le niveau le plus fin, ex. 3.1.b)`);
    else byPt[x.pt] = (byPt[x.pt] || 0) + 1;
    if (!CRS.has(x.see)) err.push(`${at} : cours à revoir « ${x.see} » absent du parcours ENCOR`);
    text(at, 'énoncé (q)', x.q, 20);
    const key = String(x.q).toLowerCase().replace(/\s+/g, ' ') + '|' + (x.code || []).join('\n');
    if (texts.has(key)) err.push(`${at} : même question que ${texts.get(key)}`); texts.set(key, x.id);
    if (x.code !== undefined) {
      if (!Array.isArray(x.code) || !x.code.length || x.code.some(l => typeof l !== 'string' || /[\n\t]/.test(l))) err.push(`${at} : code doit être un tableau de lignes (sans tabulation ni retour à la ligne)`);
      else if (x.code.length > 30) warn.push(`${at} : bloc de ${x.code.length} lignes, à raccourcir`);
    }
    const O = x.o;
    if (!Array.isArray(O) || O.length < 4 || O.length > 6) { err.push(`${at} : 4 à 6 propositions attendues`); return; }
    const good = O.filter(o => o && o.ok).length;
    if (good < 1) err.push(`${at} : aucune bonne réponse (ok: 1)`);
    if (good > 1 && x.pick !== good) err.push(`${at} : ${good} bonnes réponses, écrire pick: ${good}`);
    if (good === 1 && x.pick !== undefined && x.pick !== 1) err.push(`${at} : pick: ${x.pick} mais une seule bonne réponse`);
    if (good > 1 && (good > 3 || O.length < good + 3)) err.push(`${at} : 2 ou 3 bonnes réponses, et au moins 3 fausses`);
    const seen = new Set();
    O.forEach((o, k) => {
      const a2 = `${at}, proposition ${k + 1}`;
      if (!o || typeof o !== 'object') { err.push(`${a2} : objet attendu`); return; }
      for (const f of Object.keys(o)) if (!['t', 'ok', 'why'].includes(f)) err.push(`${a2} : champ inconnu « ${f} »`);
      if (o.ok !== undefined && o.ok !== 1) err.push(`${a2} : ok vaut 1 ou n'est pas écrit`);
      text(a2, 'texte (t)', o.t, 1); text(a2, 'explication (why)', o.why, 25);
      if (/toutes (les|ces) (réponses|propositions)|aucune (des|de ces)|ci-dessus|précédentes?\b/i.test(o.t || '')) err.push(`${a2} : renvoie aux autres propositions, or l'ordre est mélangé à l'affichage`);
      if (/\b(proposition|réponse|option) [A-F1-6]\b/i.test(o.why || '')) err.push(`${a2} : l'explication cite une position, or l'ordre est mélangé à l'affichage`);
      if (seen.has(o.t)) err.push(`${a2} : texte en double`); seen.add(o.t);
    });
    const len = O.map(o => String((o && o.t) || '').length), mx = Math.max(...len), mn = Math.min(...len);
    if (mx > 2.5 * mn && mx - mn > 35) warn.push(`${at} : longueurs très inégales (${mn} à ${mx} caractères)`);
    if (good === 1) { const k = O.findIndex(o => o && o.ok); single++; pos[k] = (pos[k] || 0) + 1; if (len[k] === mx && len.filter(v => v === mx).length === 1) longest++; }
  });
  // Répartition : sur les questions à une bonne réponse, chacune des positions 1 à 4 entre 10 % et 45 %
  if (single >= 8) {
    for (let k = 0; k < 4; k++) { const f = (pos[k] || 0) / single; if (f < .1 || f > .45) err.push(`bonne réponse en position ${k + 1} dans ${Math.round(f * 100)} % des questions (attendu : 10 à 45 %)`); }
    if (longest / single > .45) err.push(`la bonne réponse est la plus longue dans ${Math.round(longest / single * 100)} % des questions (45 % au plus)`);
  }
  const missing = [...PTS].filter(p => +p[0] === DIGIT[dom] && !byPt[p]);
  if (missing.length) warn.push(`points sans question : ${missing.join(', ')}`);
  return { err, warn, n: Q.length, info: `positions 1 à 4 : ${[0, 1, 2, 3].map(k => pos[k] || 0).join('/')} · plusieurs réponses : ${Q.length - single} · ${Object.keys(byPt).sort().map(p => `${p} ×${byPt[p]}`).join(', ')}` };
}

const dir = path.join(ROOT, 'certif', 'encor');
const files = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(DIGIT).map(d => path.join(dir, `q-${d}.js`));
const PTS = programme(), CRS = courses(); let bad = 0;
for (const f of files) {
  const name = path.relative(process.cwd(), path.resolve(f));
  let r; try { r = check(f, PTS, CRS); } catch (e) { r = { err: [e.message], warn: [], n: 0 }; }
  r.warn.forEach(m => console.log(`  avertissement : ${m}`));
  if (r.err.length) { bad++; r.err.forEach(m => console.log(`  ERREUR : ${m}`)); console.log(`EXAMEN EN ERREUR : ${name} (${r.err.length} erreur${r.err.length > 1 ? 's' : ''})`); }
  else { console.log(`  ${r.info}`); console.log(`EXAMEN OK : ${name} (${r.n} questions)`); }
}
process.exit(bad ? 1 : 0);

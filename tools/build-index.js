// Usage : node tools/build-index.js  — écrit index-meta.js (résumé de chaque cours « ready »).
// L'application affiche accueil, parcours, recherche, révision, codex et profil à partir de ce résumé,
// sans charger les cours ; elle ne charge les fichiers d'un cours qu'à son ouverture.
// Structure identique à metaOf() dans app/loader.js, plus les succès du cours (ach).
// « t » = date de modification la plus récente des fichiers du cours : un résumé recalculé
// au chargement d'un cours modifié après la génération de l'index reste prioritaire.
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function sandbox() {
  const ctx = { console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout, clearTimeout, setInterval, clearInterval,
    performance: { now: () => 0 }, matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0,
    document: { createElement: () => ({}), createElementNS: () => ({}), head: { appendChild() {} }, addEventListener() {} },
    navigator: {}, localStorage: { getItem: () => null, setItem() {} } };
  ctx.window = ctx.globalThis = ctx.self = ctx; vm.createContext(ctx);
  for (const f of ['catalog.js', 'kit/widgets.js', 'kit/games.js', 'kit/vgames.js']) vm.runInContext(rd(f), ctx, { filename: f });
  return ctx;
}

const courses = sandbox().Uptime.catalog.courses.filter(c => c.status === 'ready' && (c.files || []).length);
const out = {}, errs = [];
for (const c of courses) {
  try {
    const ctx = sandbox(), dir = c.dir || ('courses/' + c.id + '/');
    ctx.GAMES = Object.create(ctx.GAMES);
    let t = 0;
    for (const f of c.files) {
      t = Math.max(t, Math.floor(fs.statSync(path.join(ROOT, dir, f)).mtimeMs));
      if (f.endsWith('.js')) vm.runInContext(rd(dir + f), ctx, { filename: dir + f });
    }
    const CH = ctx.CHAPTERS, LABS = ctx.LABS || [], CO = ctx.COURSE || {};
    if (!Array.isArray(CH) || !CH.length) throw new Error('CHAPTERS absent');
    // Même forme que metaOf() (app/loader.js) : ne pas modifier l'une sans l'autre.
    out[c.id] = {
      t,
      ch: CH.map(h => ({ id: h.id, name: h.name, title: h.title, mins: h.mins || 8, ns: (h.scenes || []).length, pitch: h.pitch || '', learn: h.learn || [],
        labs: (h.scenes || []).filter(s => s.k === 'mission').map(s => s.lab), cards: h.cards || [] })),
      labs: LABS.map(l => ({ id: l.id, n: l.n, title: l.title, level: l.level, mins: l.mins })),
      ach: (CO.ach || []).map(a => [a[0], a[1], a[2]]),
    };
  } catch (e) { errs.push(c.id + ' : ' + e.message); }
}

// Une ligne par cours : un diff ne montre que les cours modifiés.
const body = Object.keys(out).map(k => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(out[k])).join(',\n');
const js = '/* Généré par tools/build-index.js — ne pas modifier à la main. Relancer : node tools/build-index.js */\n'
  + "(function (G) {\n'use strict';\nG.UPTIME_INDEX = {\n" + body + '\n};\n})(typeof window !== \'undefined\' ? window : globalThis);\n';
fs.writeFileSync(path.join(ROOT, 'index-meta.js'), js);
console.log(`index-meta.js : ${Object.keys(out).length} cours, ${(Buffer.byteLength(js) / 1024).toFixed(1)} Ko`);
if (errs.length) { console.error('Cours ignorés :\n - ' + errs.join('\n - ')); process.exit(1); }

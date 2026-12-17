// Usage: node tools/validate.js <courseId>  (voir STANDARD.md §5)
const fs = require("fs"), vm = require("vm"), path = require("path");
const cid = process.argv[2]; if (!cid) { console.error("Usage: node -e ... <courseId>"); process.exit(2); }
const errs = [], ok = (c, m) => { if (!c) errs.push(m); };
const STD = ["course.css", "sim.js", "console.js", "engine.js", "labs.js", "games.js", "story.js"];
// Liste réelle des fichiers : celle de catalog.js si elle contient les 7 noms standard (un cours peut découper un gros fichier
// en « <nom>-<partie>.js », ex. console-pages.js, ou ajouter des fichiers propres), sinon les 7 standard.
let files = STD;
try {
  const m = fs.readFileSync("catalog.js", "utf8").match(new RegExp("\\{ id: '" + cid + "',[^\\n]*files: \\[([^\\]]*)\\]"));
  const list = m ? m[1].split(",").map(x => x.trim().replace(/^'|'$/g, "")).filter(Boolean) : [];
  if (STD.every(f => list.includes(f))) files = list;
} catch (e) {}

let totalBytes = 0;
for (const f of files) {
  const p = path.join("courses", cid, f);
  ok(fs.existsSync(p), "Fichier manquant : " + p);
  if (fs.existsSync(p)) totalBytes += fs.statSync(p).size;
}
ok(totalBytes >= 370 * 1024, `Volume total insuffisant : ${(totalBytes / 1024).toFixed(1)} Ko < 370 Ko`);
const sz1 = f => { const p = path.join("courses", cid, f); return fs.existsSync(p) ? fs.statSync(p).size / 1024 : 0; };
// Taille d'un fichier standard = lui-même + ses parties « <nom>-<partie>.js »
const sz = f => { const stem = f.replace(/\.[a-z]+$/, "") + "-"; return files.filter(x => x === f || x.startsWith(stem)).reduce((a, x) => a + sz1(x), 0); };
if (sz("console.js") > 2) { ok(sz("console.js") >= 95, `console.js trop mince : ${sz("console.js").toFixed(1)} Ko < 95 Ko (console web réelle attendue)`); ok(sz("course.css") >= 25, `course.css trop mince : ${sz("course.css").toFixed(1)} Ko < 25 Ko`); }
ok(sz("story.js") >= 55 && sz("labs.js") >= 31 && sz("games.js") >= 11, "story.js < 55 Ko, labs.js < 31 Ko ou games.js < 11 Ko");
for (const f of files.filter(x => x.endsWith(".js"))) { const p = path.join("courses", cid, f); if (!fs.existsSync(p)) continue; const rows = fs.readFileSync(p, "utf8").split("\n").filter(l => /^\s*\[[^\[\]]*\],?\s*$/.test(l)).length; ok(rows <= 250, `${f} : ${rows} lignes de données tabulaires brutes (> 250) — le volume doit venir de la logique et du contenu, pas de jeux de données générés`); }

const ctx = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  performance: { now: () => 0 }, matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0,
  document: { createElement: () => ({}), createElementNS: () => ({}), head: { appendChild: () => {} }, addEventListener: () => {} },
  navigator: {}, localStorage: { getItem: () => null, setItem: () => {} }
};
ctx.window = ctx.globalThis = ctx.self = ctx;
vm.createContext(ctx);

for (const f of ["catalog.js", "kit/widgets.js", "kit/games.js", "kit/vgames.js"])
  vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });

const cat = ctx.Uptime.catalog.courses.find(c => c.id === cid);
if (!process.env.SKIP_CATALOG) ok(cat && cat.status === "ready", "catalog.js : status !== ready");
if (!process.env.SKIP_CATALOG) ok(cat && STD.every(f => cat.files.includes(f)), "catalog.js : tableau files non conforme (les 7 noms standard sont obligatoires)");

ctx.GAMES = Object.create(ctx.GAMES);
for (const f of files.filter(x => x.endsWith(".js")))
  vm.runInContext(fs.readFileSync(path.join("courses", cid, f), "utf8"), ctx, { filename: `${cid}/${f}` });

const { CHAPTERS: CH, LABS, ENGINE: E, COURSE: CO, GAMES } = ctx;
ok(Array.isArray(CH) && CH.length >= 12, `CHAPTERS < 12 (${CH && CH.length})`);
ok(Array.isArray(LABS) && LABS.length >= 8, `LABS < 8 (${LABS && LABS.length})`);
ok(E && typeof E.createLab === "function" && typeof E.snapshot === "function" && typeof E.restore === "function", "ENGINE incomplet");
ok(CO && Array.isArray(CO.ach) && CO.ach.length >= 8, "COURSE.ach < 8");
ok(Object.keys(GAMES || {}).length >= 4, `Mini-jeux propres < 4 (${Object.keys(GAMES || {}).length})`);

const scenes = (CH || []).flatMap(c => c.scenes || []);
const count = k => scenes.filter(s => s.k === k).length;
const cards = (CH || []).reduce((a, c) => a + (c.cards || []).length, 0);
const learn = (CH || []).reduce((a, c) => a + (c.learn || []).length, 0);
ok(scenes.length >= 91, `Scènes < 91 (${scenes.length})`);
ok(count("quiz") >= 13 && scenes.filter(s => s.k === "quiz" && s.try).length >= 2, "Quiz < 13 ou try:true < 2");
ok(count("game") >= 12 && count("game") + count("explore") >= 16, "Jeux/explorations insuffisants");
ok(count("mission") === (LABS || []).length, "Nombre de scènes mission !== LABS.length");
ok(cards >= 60 && learn >= 36, `Cartes (${cards} < 60) ou learn (${learn} < 36)`);

(CH || []).forEach(c => {
  ok((c.scenes || []).length >= 5, `${c.id} : < 5 scènes`);
  ok(c.scenes && c.scenes[c.scenes.length - 1].k === "recap", `${c.id} : ne finit pas par recap`);
  ok((c.cards || []).length >= 4 && (c.learn || []).length >= 3, `${c.id} : cards < 4 ou learn < 3`);
});
scenes.filter(s => s.k === "game").forEach(s => ok(typeof GAMES[s.g] === "function", `Jeu inconnu : ${s.g}`));
scenes.filter(s => s.k === "explore").forEach(s => {
  const lb = (LABS || []).find(l => l.id === s.lab); ok(lb, `Explore lab inconnu : ${s.lab}`);
  if (lb && E.consoles) ok(E.consoles(E.createLab(lb)).some(d => d.id === s.console), `Console ${s.console} absente (${s.lab})`);
});

for (const lab of (LABS || [])) {
  ok((lab.objectives || []).length >= 4 && (lab.hints || []).length >= 3, `${lab.id} : objectifs < 4 ou hints < 3`);
  const L = E.createLab(lab);
  ok(!lab.objectives.every(o => !!o.c(L, E.api)), `${lab.id} : déjà résolu à l initialisation`);
  if (lab.solve) lab.solve(L, E.api);
  else if (lab.solution) for (const r of (lab.solOrder || Object.keys(lab.solution))) {
    const S = E.session(L, r); for (const l of String(lab.solution[r]).split("\n")) E.exec(S, l);
  } else errs.push(`${lab.id} : aucune solution exécutable`);
  const ko = lab.objectives.map((o, i) => o.c(L, E.api) ? 0 : i + 1).filter(Boolean);
  ok(!ko.length, `${lab.id} : objectifs en échec après solution : [${ko}]`);
  const L2 = E.restore(lab, E.snapshot(L));
  ok(lab.objectives.every(o => !!o.c(L2, E.api)), `${lab.id} : échec après snapshot/restore`);
}

if (errs.length) { console.error("ÉCHEC :", errs); process.exit(1); }
console.log(`OK : ${cid} (${CH.length} ch, ${scenes.length} écrans, ${LABS.length} missions, ${cards} cartes, ${(totalBytes/1024).toFixed(1)} Ko)`);

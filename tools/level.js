// Usage: node tools/level.js <id>  — niveau d'exigence « OSPF » (pratique réelle au terminal)
const fs = require('fs'), vm = require('vm'), path = require('path');
const cid = process.argv[2];
const ctx = { console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout, setInterval, clearInterval,
  performance: { now: () => 0 }, matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0,
  document: { createElement: () => ({}), createElementNS: () => ({}), head: { appendChild() {} }, addEventListener() {} },
  navigator: {}, localStorage: { getItem: () => null, setItem() {} } };
ctx.window = ctx.globalThis = ctx.self = ctx; vm.createContext(ctx);
for (const f of ['catalog.js', 'kit/widgets.js', 'kit/games.js', 'kit/vgames.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
const files = ctx.Uptime.catalog.courses.find(c => c.id === cid).files
  || ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'];
ctx.GAMES = Object.create(ctx.GAMES);
for (const f of files.filter(f => f.endsWith('.js'))) vm.runInContext(fs.readFileSync(path.join('courses', cid, f), 'utf8'), ctx);

const CH = ctx.CHAPTERS, LABS = ctx.LABS, E = ctx.ENGINE, sc = CH.flatMap(c => c.scenes), errs = [];
const ok = (c, m) => { if (!c) errs.push(m); };
const qz = sc.filter(s => s.k === 'quiz');
ok(qz.length >= 18, `quiz ${qz.length} < 18 (OSPF : 22)`);
ok(qz.filter(s => s.try).length >= 2, 'quiz try:true < 2');
const obj = LABS.reduce((a, l) => a + l.objectives.length, 0);
ok(obj >= 40, `objectifs cumulés ${obj} < 40 (OSPF : 60)`);

// Outils réels dont le nom finit par ctl/check (ne comptent pas comme « maison »)
const REAL = /^(systemctl|journalctl|hostnamectl|timedatectl|loginctl|networkctl|resolvectl|kubectl|sysctl|apachectl|bluetoothctl|named-checkconf|named-checkzone|postfix|nginx|fsck|e2fsck)$/;
const isCustom = ln => {
  const t = ln.trim().split(/\s+/); const k = t[0] === 'sudo' ? (t[1] || '') : (t[0] || '');
  return /aurora/i.test(k) || (/(ctl|check)$/i.test(k) && !REAL.test(k));
};

const term = LABS.some(l => Object.keys(l.routers || {}).length);
if (term) {
  let lines = 0, custom = 0, cli = 0; const verbs = new Set();
  for (const l of LABS) {
    if (!l.solution) continue;
    for (const r in l.solution) for (const ln of String(l.solution[r]).split('\n')) {
      if (!ln.trim()) continue;
      lines++; verbs.add(ln.trim().split(/\s+/).slice(0, 2).join(' ')); if (isCustom(ln)) custom++;
    }
    // la mission est-elle faisable au seul terminal ? rejouer la solution sans solve()
    const L = E.createLab(l);
    for (const r of (l.solOrder || Object.keys(l.solution))) { const S = E.session(L, r); for (const ln of String(l.solution[r]).split('\n')) E.exec(S, ln); }
    if (l.objectives.every(o => { try { return !!o.c(L, E.api); } catch (e) { return false; } })) cli++;
  }
  ok(cli >= 4, `missions réalisables entièrement au terminal (solution CLI rejouée, sans solve) : ${cli} < 4`);
  ok(!lines || custom / lines <= 0.3, `${Math.round(100 * custom / (lines || 1))} % des lignes de solution utilisent des commandes maison (« Aurora* », outils *ctl/*check inventés ; max 30 %) : utiliser les vraies commandes de l'outil`);
  ok(lines >= 80, `lignes de solution terminal ${lines} < 80 (OSPF : 184)`);
  ok(verbs.size >= 20, `commandes distinctes dans les solutions ${verbs.size} < 20 (OSPF : 31)`);
}
if (errs.length) { console.log('NIVEAU OSPF NON ATTEINT (' + cid + ') :\n - ' + errs.join('\n - ')); process.exit(1); }
console.log('NIVEAU OSPF OK : ' + cid); process.exit(0);

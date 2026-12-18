// Contrôle de bout en bout DANS LE NAVIGATEUR, cours par cours : d'autres cours sont chargés avant et après (comme le fait
// l'application), puis chaque mission est créée, résolue (solution rejouée au terminal, sinon solve), ses objectifs évalués,
// son état sauvegardé puis restauré, et la taille de la sauvegarde mesurée.
//   node tools/e2e-browser.js [id ...]        (tous les cours sans argument, environ 15 minutes)
// Demande Chromium et le module playwright-core (npm i playwright-core, npx playwright install chromium) ;
// UPTIME_PLAYWRIGHT=/chemin/vers/playwright-core si le module est installé ailleurs. Complète tools/level.sh, qui ne
// voit pas les défauts propres au navigateur (variables globales remplacées par un autre cours, sauvegardes trop lourdes).
const { chromium } = require(process.env.UPTIME_PLAYWRIGHT || 'playwright-core');
const fs = require('fs');
const args = process.argv.slice(2);
const root = args[0] && args[0].startsWith('/') ? args.shift() : require('path').resolve(__dirname, '..');
const cat = fs.readFileSync(root + '/catalog.js', 'utf8');
const all = [...cat.matchAll(/\{ id: '([a-z0-9]+)', dom[^\n]*status: 'ready'/g)].map(m => m[1]);
const ids = args.length ? args : all;
(async () => {
  const b = await chromium.launch(); let bad = 0; const sizes = [];
  for (const id of ids) {
    const p = await b.newPage(); const errs = [];
    await p.addInitScript(() => { localStorage.setItem('uptime-v2', JSON.stringify({ v: 2, onboarded: true, name: 'Test' })); localStorage.setItem('uptime-dev', '1'); });
    p.on('pageerror', e => errs.push(e.message.slice(0, 120)));
    let r;
    try {
      await p.goto('file://' + root + '/index.html#home', { waitUntil: 'domcontentloaded', timeout: 20000 }); await p.waitForTimeout(1200);
      const k = all.indexOf(id), near = [all[(k + 1) % all.length], all[(k + 7) % all.length], all[(k + all.length - 1) % all.length], all[(k + 13) % all.length]];
      r = await p.evaluate(async ({ id, near }) => {
        const U = window.Uptime, out = { labs: [], load: '' };
        await U.loader.load(near[0]); await U.loader.load(near[1]);
        const reg = await U.loader.load(id); if (!reg) { out.load = 'chargement impossible'; return out; }
        await U.loader.load(near[2]); await U.loader.load(near[3]);     // les globales G.LABS, G.ENGINE… appartiennent maintenant à un autre cours
        const E = reg.engine, evalAll = (lab, L) => lab.objectives.map(o => { try { return !!o.c(L, E.api); } catch (e) { return false; } });
        const labs = reg.labs.slice().sort((a, c) => (a.n || 0) - (c.n || 0));
        for (const lab of labs) {
          const res = { id: lab.id, n: lab.objectives.length };
          try {
            let L = E.createLab(lab), mode = '';
            const before = evalAll(lab, L).filter(Boolean).length;
            if (lab.solution && Object.keys(lab.solution).length) {
              mode = 'terminal';
              for (const rt of (lab.solOrder || Object.keys(lab.solution))) { const S = E.session(L, rt); for (const ln of String(lab.solution[rt]).split('\n')) E.exec(S, ln); }
            }
            let got = evalAll(lab, L);
            if (!got.every(Boolean) && typeof lab.solve === 'function') { L = E.createLab(lab); lab.solve(L, E.api); got = evalAll(lab, L); mode = mode ? 'terminal incomplet, solve' : 'solve'; }
            res.mode = mode || 'aucune solution'; res.ok = got.filter(Boolean).length; res.before = before;
            res.miss = got.map((v, i) => v ? null : i + 1).filter(Boolean);
            if (E.snapshot && E.restore) {
              const snap = E.snapshot(L); res.snapKo = Math.round(JSON.stringify(snap).length / 1024);
              const L2 = E.restore(lab, JSON.parse(JSON.stringify(snap))); const g2 = evalAll(lab, L2);
              res.restoreOk = g2.filter(Boolean).length;
            }
          } catch (e) { res.err = String(e && e.message || e).slice(0, 140); }
          out.labs.push(res);
        }
        return out;
      }, { id, near });
    } catch (e) { r = { load: 'exception : ' + e.message.slice(0, 140), labs: [] }; }
    await p.close();
    const pb = [];
    if (r.load) pb.push(r.load);
    for (const l of r.labs) {
      if (l.err) pb.push(`${l.id} ERREUR ${l.err}`);
      else {
        if (l.ok < l.n) pb.push(`${l.id} ${l.ok}/${l.n} (${l.mode}, objectifs manquants ${l.miss.join(',')})`);
        if (l.restoreOk != null && l.restoreOk < l.ok) pb.push(`${l.id} restauration ${l.restoreOk}/${l.ok}`);
        if (l.before === l.n) pb.push(`${l.id} déjà réussie au départ`);
        if (l.snapKo != null) sizes.push([l.snapKo, l.id]);
      }
    }
    if (errs.length) pb.push('erreurs JS : ' + [...new Set(errs)].slice(0, 2).join(' | '));
    const tot = r.labs.reduce((a, l) => a + (l.snapKo || 0), 0);
    if (pb.length) bad++;
    console.log(id, pb.length ? 'KO  ' + pb.join(' ;; ') : 'ok', `| ${r.labs.length} missions, sauvegardes ${tot} Ko`);
  }
  sizes.sort((a, c) => c[0] - a[0]);
  console.log('--- cours en défaut :', bad, '/', ids.length, '| plus grosses sauvegardes de mission (Ko) :', sizes.slice(0, 8).map(s => s[1] + ' ' + s[0]).join(', '), '| total toutes missions :', sizes.reduce((a, s) => a + s[0], 0), 'Ko');
  await b.close();
})();

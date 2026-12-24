// Rechargement (F5) en pleine mission, dans le navigateur : on travaille par l'interface (commandes tapées au terminal,
// sinon bouton « Appliquer la solution »), on ouvre un indice, on recharge aussitôt, et la mission doit être retrouvée :
// même adresse, mêmes objectifs, même journal, même indice, mêmes XP, historique du terminal rappelé.
//   node tools/reload-browser.js [cours/mission ...]   (par défaut : terminal sans routeur, console seule, routeurs)
// Chaque mission passe sur les trois supports de progression : fichier local (file://), invité et compte (http, avec un
// vrai server/uptime_api.py sur une base temporaire ; demande python3).
// Demande Chromium et playwright-core, comme tools/e2e-browser.js (UPTIME_PLAYWRIGHT=/chemin/vers/playwright-core).
const { chromium } = require(process.env.UPTIME_PLAYWRIGHT || 'playwright-core');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const root = path.resolve(__dirname, '..'), args = process.argv.slice(2);
const missions = (args.length ? args : ['btslinux/btslinux-2', 'btsweb/btsweb-1', 'ospf/lab-1']).map(x => x.split('/'));
const WEB = 18790, API = 18791;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

// Site statique + relais de /api/ vers l'API des comptes (rôle de nginx en production)
const web = http.createServer((q, r) => {
  if (q.url.startsWith('/api/')) {
    const relay = () => {
      if (q.socket.destroyed) return; // envoi abandonné par le navigateur
      const up = http.request({ host: '127.0.0.1', port: API, path: q.url, method: q.method, headers: { ...q.headers, 'x-forwarded-for': '203.0.113.9' } }, a => { r.writeHead(a.statusCode, a.headers); a.pipe(r); });
      up.on('error', () => { if (!r.headersSent) r.writeHead(502); r.end(); }); q.on('error', () => up.destroy()); q.pipe(up);
    };
    setTimeout(relay, 150); // délai d'un vrai réseau : un envoi non terminé au rechargement est perdu
    return;
  }
  const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : d); });
});

// Ce que voit l'apprenant, et ce que contient sa progression
const read = (p, cid, lid) => p.evaluate(([cid, lid]) => {
  const P = window.Uptime.store.P, r = P.labs[cid + ':' + lid] || {};
  return { mode: window.Uptime.account.state ? window.Uptime.account.state().mode : window.Uptime.account.mode, hash: location.hash, obj: [...document.querySelectorAll('.u-obj li')].map(li => li.classList.contains('y')),
    hint: document.querySelectorAll('.u-hint').length, j: (r.j || []).map(x => x.r + '> ' + x.l), xp: P.xp, foot: (document.querySelector('.u-ms-foot') || {}).textContent };
}, [cid, lid]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let seq = 0;
async function run(b, support, cid, lid) {
  const pb = [], ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); let how = '', n = 0;
  p.on('pageerror', e => { if (!/sandboxed/.test(e.message)) pb.push('erreur JS : ' + e.message.slice(0, 120)); }); // l'aperçu isolé de btsweb n'a pas de stockage, c'est voulu
  const base = support === 'local' ? `file://${root}/index.html` : `http://127.0.0.1:${WEB}/`;
  const ready = () => p.waitForSelector('.u-obj li', { state: 'attached', timeout: 20000 });
  try {
    // Pas d'addInitScript : il fausse localStorage au rechargement d'une page file://
    await p.goto(base + '#home', { waitUntil: 'load' }); await p.waitForFunction(() => document.querySelector('.u-rail a'));
    if (support === 'compte') { const st = await p.evaluate(u => fetch('api/register', { method: 'POST', headers: { 'X-Uptime': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ pseudo: u, password: 'essai' }) }).then(r => r.status), `essai-${++seq}`); if (st !== 201) throw Error('création du compte : ' + st); await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => document.querySelector('.u-rail a')); }
    await p.evaluate(() => { localStorage.setItem('uptime-dev', '1'); const S = window.Uptime.store; S.P.onboarded = true; S.P.name = 'Test'; S.save(true); }); await p.waitForTimeout(400);
    await p.reload({ waitUntil: 'load' });
    await p.evaluate(h => { location.hash = h; }, `m-${cid}-${lid}`); await ready();
    const start = await read(p, cid, lid);
    if (start.mode !== { local: 'local', invité: 'guest', compte: 'account' }[support]) pb.push('support inattendu : ' + start.mode);
    // Commandes à taper : le début de la solution, jusqu'à la dernière commande du premier terminal qui change un objectif
    const sol = await p.evaluate(([cid, lid]) => {
      const { engine: E, labs } = window.Uptime.reg[cid], lab = labs.find(l => l.id === lid), r = (lab.solOrder || Object.keys(lab.solution || {}))[0]; if (!r) return null;
      const L = E.createLab(lab), S = E.session(L, r), lines = String(lab.solution[r]).split('\n').filter(l => l.trim());
      const val = () => lab.objectives.map(o => { try { return !!o.c(L, E.api); } catch (e) { return false; } }).join(); let old = val(), last = 0;
      lines.forEach((l, k) => { E.exec(S, l); const v = val(); if (v !== old) { old = v; last = k; } });
      return { r, lines: lines.slice(0, last + 1) };
    }, [cid, lid]);
    const inp = sol && p.locator(`.u-tin[aria-label="Commande sur ${sol.r}"]`);
    if (await p.$('.u-hintb')) await p.click('.u-hintb');
    if (sol) { how = 'terminal ' + sol.r; for (const [k, l] of sol.lines.entries()) { if (k === sol.lines.length - 1) await p.waitForTimeout(2500); await inp.fill(l); await inp.press('Enter'); } } // pause avant la dernière : l'état déjà enregistré ne doit pas faire oublier cette commande
    else { how = 'console'; await p.click('.u-sol summary'); await p.click('.u-apply'); }
    const before = await read(p, cid, lid); n = before.obj.filter(Boolean).length;
    if (same(start.obj, before.obj)) pb.push('aucun objectif atteint : test sans valeur');
    await p.reload({ waitUntil: 'load' }); // aussitôt, avant les sauvegardes différées
    await ready(); const after = await read(p, cid, lid);
    for (const k of ['mode', 'hash', 'obj', 'hint', 'j', 'xp']) if (!same(before[k], after[k])) pb.push(`${k} : ${JSON.stringify(before[k]).slice(-90)} avant, ${JSON.stringify(after[k]).slice(-90)} après`);
    if (!/depuis ta dernière session/.test(after.foot)) pb.push('reprise non annoncée');
    if (sol) { await inp.press('ArrowUp'); const v = await inp.inputValue(), last = sol.lines[sol.lines.length - 1]; if (v !== last) pb.push(`historique : « ${v} » au lieu de « ${last} »`); }
  } catch (e) { pb.push('exception : ' + e.message.slice(0, 200)); }
  await ctx.close();
  console.log(`${cid}/${lid}`, support, pb.length ? 'KO  ' + pb.join(' ;; ') : 'ok', `| ${how}, ${n} objectif(s) avant F5`);
  return !pb.length;
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uptime-f5-')); let b, bad = 0;
  const api = spawn('python3', [path.join(root, 'server/uptime_api.py'), 'serve'], { stdio: 'ignore', env: { ...process.env, UPTIME_DB: path.join(tmp, 't.db'), UPTIME_PORT: String(API), UPTIME_SECURE: '0', PYTHONDONTWRITEBYTECODE: '1' } });
  try {
    await new Promise((ok, ko) => web.once('error', ko).listen(WEB, '127.0.0.1', ok));
    b = await chromium.launch();
    for (const [cid, lid] of missions) for (const s of ['local', 'invité', 'compte']) if (!await run(b, s, cid, lid)) bad++;
  } finally { if (b) await b.close(); web.close(); web.closeAllConnections(); api.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }
  process.exitCode = bad ? 1 : 0;
})();

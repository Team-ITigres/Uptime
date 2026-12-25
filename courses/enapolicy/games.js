/* Uptime — cours ENARSI « BGP : politiques et choix du chemin » : mini-jeux propres au cours.
   Chaque verdict vient du modèle du simulateur (G.APOL : élection, route-maps, listes, agrégats), jamais d'une réponse figée,
   et les réponses se comparent par index ou identifiant, jamais par libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.APOL, E = G.ENGINE, LABS = G.LABS;
const { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
const tasksHtml = l => `<ol class="ap-tasks">${l.map((t, i) => `<li data-t="${i}"><span class="ap-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
// Mémorise les consignes remplies ; appelle solve() une seule fois, quand toutes le sont
const tracker = (el, n, solve, win) => { const done = Array(n).fill(false); let won = false; return l => { l.forEach((v, i) => { if (v && !done[i]) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, win); solve(); } return won; }; };

// ------------------------------------------------------------ apterm : de vrais routeurs dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [routeurs], tasks: [{ t, c(L, api, ran) }], win? } ; ran(regex, routeur?) : commande déjà tapée ?
W.apterm = (el, o = {}, solve = () => {}) => {
  const lab = LABS.find(l => l.id === o.lab), L = E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], T = {};
  if (o.solved) for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]);
  for (const [r, t] of o.prep || []) play(L, r, t);
  for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; }
  el.innerHTML = `<div class="game ap ap-term">${tasksHtml(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="ap-tabs" role="group" aria-label="Routeur">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="ap-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, o.tasks.length, solve, `<b>C'est fait.</b> ${o.win || ''}`), ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l));
  const canon = l => l.trim().toLowerCase().replace(/^do\s+/, '').replace(/^sh\w*\s/, 'show ').replace(/^show ip b\w*/, 'show ip bgp').replace(/\s+/g, ' ');
  const on = r => l => { log.push({ r, l: canon(typeof l === 'string' ? l : '') }); mark(o.tasks.map(t => { try { return !!t.c(L, E.api, ran); } catch (e) { return false; } })); };
  const mount = $(el, '.ap-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="ap-out"></pre><input class="ap-in" aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const tab = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab(b.dataset.tab); T[b.dataset.tab].focus(); } });
  tab(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
  el._ap = { L, exec: (r, t) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of t.split('\n')) { E.exec(S, l); on(r)(l); } } };
};

// ------------------------------------------------------------ apspot : trouver dans une sortie la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.apspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('ap');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="ap-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="ap-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l, y = A.includes(i); b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(y, r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ apdoor : à quelle porte la route s'est-elle arrêtée ?
// opts.rounds = [{ sym, out, a, w }]
const DOORS = ['Le voisin l\'envoie-t-il ?', 'Politique d\'entrée', 'Élection', 'Table de routage', 'Politique de sortie', 'Réception en face'];
W.apdoor = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  b.classList.add('ap'); b.innerHTML = `<p class="pickq">${r.sym}</p><pre class="cfgx ap-net">${esc(r.out)}</pre><p class="ap-q">À quelle porte la route est-elle bloquée ?</p><div class="ap-floors">${DOORS.map((f, i) => `<button type="button" data-n="${i}"><b>${i + 1}</b>${f}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-n]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const y = +t.dataset.n === r.a; b.querySelectorAll('[data-n]').forEach(x => { x.disabled = true; if (+x.dataset.n === r.a) x.classList.add('right'); else if (x === t) x.classList.add('ap-bad'); }); done(y, r.w); });
}, solve, o.intro || 'Six portes, toujours dans le même ordre. Clique celle que la sortie accuse.');

// ------------------------------------------------------------ apelect : élire le chemin, puis nommer le critère décisif
// opts.rounds = [{ p?, opt?, paths: [{ from, w, lp, as, o, med, k: 'e'|'i'|'l', igp, rid, seq, nh? }], w }]
const CRIT = [['weight', 'Weight'], ['lp', 'Local-preference'], ['local', 'Origine locale'], ['aspath', 'Longueur d\'AS_PATH'], ['origin', 'Origin'], ['med', 'MED'], ['ebgp', 'eBGP avant iBGP'], ['igp', 'Coût IGP du next-hop'], ['age', 'Ancienneté'], ['rid', 'Router-ID']];
const mkP = (p, i) => ({ w: 0, lp: 100, o: 'i', med: null, igp: 0, seq: 1, cl: [], valid: true, prid: p.rid || `9.9.9.${i + 1}`, ...p, kind: p.k || 'e', as: String(p.as || '').split(' ').filter(Boolean).map(x => x[0] === '{' ? x.slice(1, -1).split(',').map(Number) : +x) });
W.apelect = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const P = r.paths.map(mkP), ok = P.filter(p => p.valid), opt = r.opt || {}, win = NS.elect(ok, opt), wi = P.indexOf(win), cs = CRIT.map(c => c[0]);
  const key = ok.filter(p => p !== win).map(p => NS.better(win, p, opt)[1]).sort((x, y) => cs.indexOf(y) - cs.indexOf(x))[0], any = f => P.some(f);
  const cols = [['Reçu de', p => p.from], ['Weight', p => p.w], ['LocPrf', p => p.lp], ['Metric', p => p.med ?? ''], ['Path', (p, i) => (r.paths[i].as || '') + ' ' + p.o], ['Type', p => ({ e: 'external', i: 'internal', l: 'local' })[p.kind]], any(p => p.igp) && ['Coût IGP', p => p.igp || '0'], any(p => p.seq !== 1) && ['Depuis', p => ['', '9 jours', '2 heures', '1 minute'][p.seq]], any((p, i) => r.paths[P.indexOf(p)].rid) && ['Router-ID', p => p.prid], any(p => !p.valid) && ['Next-hop', p => p.valid ? 'joignable' : 'inaccessible']].filter(Boolean);
  b.classList.add('ap'); let good = true;
  b.innerHTML = `${r.p ? `<p class="pickq">${r.p}</p>` : ''}<div class="ap-scroll"><table class="ap-tbl"><thead><tr><th></th>${cols.map(c => `<th scope="col">${c[0]}</th>`).join('')}</tr></thead><tbody>${P.map((p, i) => `<tr data-row="${i}" class="${p.valid ? '' : 'ap-inv'}"><td><button type="button" class="btn ghost sm" data-w="${i}">${'ABCD'[i]}</button></td>${cols.map(c => `<td><code>${esc(c[1](p, i))}</code></td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="ap-q" aria-live="polite">Clique la lettre du chemin élu.</p><div class="ap-crit" hidden>${CRIT.map(c => `<button type="button" class="chip" data-c="${c[0]}">${c[1]}</button>`).join('')}</div>`;
  b.dataset.win = wi; b.dataset.key = key;
  b.addEventListener('click', e => {
    const w = e.target.closest('[data-w]'), c = e.target.closest('[data-c]');
    if (w && !b.dataset.s) { b.dataset.s = 1; good = +w.dataset.w === wi; b.querySelectorAll('[data-w]').forEach(x => { x.disabled = true; }); $(b, `[data-row="${wi}"]`).classList.add('ap-win'); if (!good) $(b, `[data-row="${w.dataset.w}"]`).classList.add('ap-lose'); $(b, '.ap-crit').hidden = false; $(b, '.ap-q').textContent = `${good ? 'Oui' : 'Non'}, c'est ${'ABCD'[wi]}. Quel critère a tranché en dernier ?`; return; }
    if (c && b.dataset.s === '1') { b.dataset.s = 2; const y = c.dataset.c === key; b.querySelectorAll('[data-c]').forEach(x => { x.disabled = true; if (x.dataset.c === key) x.classList.add('right'); else if (x === c) x.classList.add('ap-bad'); }); done(good && y, r.w); }
  });
}, solve, o.intro || 'Deux questions par manche : quel chemin gagne, et grâce à quel critère.');

// ------------------------------------------------------------ apflow : une route face à une route-map
// opts.rounds = [{ cfg, rm, route: { p, as, cm, lp }, w }] ; opts.cfg : configuration commune. Le verdict est calculé par le modèle
const flowR = cfg => E.createLab({ routers: { R: { ifs: { Lo0: { ip: '10.255.0.1/32' } }, cfg } } }).R.R;
const VERD = [['r', 'Refusée'], ['a', 'Acceptée, sans changement'], ['m', 'Acceptée et modifiée']];
W.apflow = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const cfg = r.cfg || o.cfg, R = flowR('ip bgp-community new-format\n' + cfg), rm = r.rm || o.rm, cm = (r.route.cm || '').split(' ').filter(Boolean).map(NS.parseComm), path = { p: r.route.p, as: (r.route.as || '').split(' ').filter(Boolean).map(Number), cs: [], cm, lp: r.route.lp || 100, nh: '192.0.2.1', med: null, kind: 'e' }, tr = [];
  const q = NS.applyRM(R, R, rm, path, tr), first = (tr.find(t => t[1] === 'permit' || t[1] === 'deny') || [0])[0], v = !q ? 'r' : JSON.stringify({ ...path }) === JSON.stringify({ ...q }) ? 'a' : 'm', seqs = Object.keys(R.rm[rm] || {}).map(Number).sort((x, y) => x - y); let good = true;
  const diff = q ? [q.lp !== path.lp && `local-preference ${q.lp}`, q.med != null && `metric ${q.med}`, q.w && `weight ${q.w}`, q.prep && `prepend ${q.prep.join(' ')}`, q.cm.join() !== path.cm.join() && `community ${q.cm.map(c => NS.commTxt(R, c)).join(' ') || '(aucune)'}`].filter(Boolean).join(', ') : '';
  b.classList.add('ap'); b.dataset.first = first; b.dataset.v = v;
  b.innerHTML = `<div class="ap-two"><pre class="cfgx ap-net">${esc(cfg)}</pre><div><div class="ap-route"><b>${r.route.p}</b><span>AS_PATH : ${r.route.as || '(vide)'}</span><span>Community : ${r.route.cm || '(aucune)'}</span></div><p class="ap-q" aria-live="polite">Quelle est la première séquence qui correspond ?</p><div class="ap-chips">${[...seqs, 0].map(s => `<button type="button" class="chip" data-s="${s}">${s ? 'séquence ' + s : 'aucune'}</button>`).join('')}</div><div class="ap-chips ap-v" hidden>${VERD.map(x => `<button type="button" class="chip" data-v="${x[0]}">${x[1]}</button>`).join('')}</div></div></div>`;
  b.addEventListener('click', e => {
    const s = e.target.closest('[data-s]'), t = e.target.closest('[data-v]');
    if (s && s !== b && !b.dataset.k && s.tagName === 'BUTTON') { b.dataset.k = 1; good = +s.dataset.s === first; b.querySelectorAll('button[data-s]').forEach(x => { x.disabled = true; if (+x.dataset.s === first) x.classList.add('right'); else if (x === s) x.classList.add('ap-bad'); }); $(b, '.ap-v').hidden = false; $(b, '.ap-q').textContent = 'Et à la sortie de la route-map, que devient-elle ?'; return; }
    if (t && t.tagName === 'BUTTON' && b.dataset.k === '1') { b.dataset.k = 2; const y = t.dataset.v === v; b.querySelectorAll('button[data-v]').forEach(x => { x.disabled = true; if (x.dataset.v === v) x.classList.add('right'); else if (x === t) x.classList.add('ap-bad'); }); done(good && y, `${diff ? `Résultat : <code>${esc(diff)}</code>. ` : ''}${r.w}`); }
  });
}, solve, o.intro || 'Deux questions par route : la première séquence qui correspond, puis le verdict final.');

// ------------------------------------------------------------ apprefix : l'atelier de la prefix-list
const PFG = [
  { t: 'Le bloc de Boréal, <b>seul</b> : 198.51.100.0/24, et aucun de ses morceaux.', ok: p => p === '198.51.100.0/24' },
  { t: 'Le bloc <b>et</b> tous ses morceaux, jusqu\'au /26 compris.', ok: p => NS.covers('198.51.100.0/24', p) && NS.plen(p) <= 26 },
  { t: 'Les morceaux <b>seulement</b>, du /25 au /27, sans le bloc.', ok: p => NS.covers('198.51.100.0/24', p) && NS.plen(p) >= 25 && NS.plen(p) <= 27 },
];
const PFS = ['198.51.0.0/16', '198.51.100.0/24', '198.51.100.0/25', '198.51.100.64/26', '198.51.100.32/27', '198.51.100.8/29', '198.51.101.0/24'];
W.apprefix = (el, o = {}, solve = () => {}) => {
  const st = { len: 16, ge: 0, le: 24 }; let step = 0;
  el.innerHTML = `<div class="game ap">${tasksHtml(PFG.map(g => g.t))}<div class="ap-two"><div class="ap-card"><h5>La ligne à régler</h5><pre class="ap-line"></pre>${[['len', 'longueur /', 8, 32], ['ge', 'ge', 0, 32], ['le', 'le', 0, 32]].map(([k, t, a, z]) => `<div class="ap-rng"><label for="ap-r-${k}">${t}</label><input type="range" id="ap-r-${k}" data-k="${k}" min="${a}" max="${z}" value="${st[k]}"><output data-o="${k}"></output></div>`).join('')}</div><div class="ap-scroll"><table class="ap-tbl"><thead><tr><th scope="col">Préfixe reçu</th><th scope="col">Voulu</th><th scope="col">Résultat</th></tr></thead><tbody></tbody></table></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, 3, solve, 'Sans mot-clé : ce préfixe exact. <code>le</code> seul : de la longueur écrite jusqu\'à cette valeur. <code>ge</code> seul : de cette valeur jusqu\'à /32. Les deux : l\'intervalle.');
  const draw = () => {
    const { len, ge, le } = st, bad = (ge && ge <= len) || (le && le <= len) || (ge && le && ge > le), txt = `ip prefix-list BOREAL permit ${NS.netPfx('198.51.100.0', len)}${ge ? ' ge ' + ge : ''}${le ? ' le ' + le : ''}`;
    const list = [{ seq: 5, act: 'permit', p: NS.netPfx('198.51.100.0', len), ge: ge || null, le: le || null }], g = PFG[Math.min(step, 2)], R = PFS.map(p => !bad && NS.plMatch(list, p));
    $(el, '.ap-line').textContent = txt + (bad ? '\n% Invalid prefix range: make sure len < ge-value <= le-value' : ''); for (const k in st) $(el, `[data-o="${k}"]`).textContent = st[k] || 'absent';
    $(el, 'tbody').innerHTML = PFS.map((p, i) => { const w = g.ok(p); return `<tr class="${w ? 'want' : 'nope'}"><td><code>${p}</code></td><td>${w ? 'oui' : 'non'}</td><td class="${R[i] === w ? 'y' : 'n'}">${R[i] ? 'acceptée' : 'refusée'}</td></tr>`; }).join('');
    if (step < 3 && !bad && PFS.every((p, i) => R[i] === g.ok(p))) { step++; const won = mark(PFG.map((_, i) => i < step)); if (!won) { fb(el, true, `Exact : <code>${esc(txt)}</code>. Passe à la consigne suivante, la colonne « Voulu » a changé.`); setTimeout(draw, 0); } }
    else if (step < 3) { const x = PFS.filter((p, i) => R[i] !== g.ok(p)).length; fb(el, false, bad ? 'IOS refuse cette ligne : il faut longueur &lt; ge ≤ le.' : `Encore ${x} préfixe${x > 1 ? 's' : ''} mal classé${x > 1 ? 's' : ''}.`); }
  };
  el.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; st[k] = +e.target.value; draw(); });
  draw();
};

// ------------------------------------------------------------ apregex : écrire l'expression, la voir agir
W.apregex = (el, o = {}, solve = () => {}) => {
  const T = o.tasks; let step = 0;
  el.innerHTML = `<div class="game ap">${tasksHtml(T.map(t => t.t))}<div class="ap-card"><form class="ap-rx"><label for="ap-rx-i">show ip bgp regexp</label><input id="ap-rx-i" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ton expression"><button class="btn sm" type="submit">Essayer</button></form></div><div class="ap-scroll"><table class="ap-tbl"><thead><tr><th scope="col">AS_PATH</th><th scope="col">D'où vient la route</th><th scope="col">Voulu</th><th scope="col">Résultat</th></tr></thead><tbody></tbody></table></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, T.length, solve, o.win || ''), inp = $(el, 'input');
  const draw = re => { const g = T[Math.min(step, T.length - 1)]; $(el, 'tbody').innerHTML = o.paths.map(([p, d], i) => { const w = g.a.includes(i), m = re == null ? null : NS.asplMatch([{ act: 'permit', re }], p); return `<tr class="${w ? 'want' : 'nope'}"><td><code>${p || '(vide)'}</code></td><td>${d}</td><td>${w ? 'oui' : 'non'}</td><td class="${m == null ? '' : m === w ? 'y' : 'n'}">${m == null ? '' : m ? 'trouvée' : 'ignorée'}</td></tr>`; }).join(''); };
  $(el, 'form').addEventListener('submit', e => {
    e.preventDefault(); const re = inp.value.trim(); if (!re || step >= T.length) return; try { NS.reOf(re); } catch (x) { fb(el, false, '<code>% Invalid regular expression</code>'); return; }
    draw(re); const bad = o.paths.filter(([p], i) => NS.asplMatch([{ act: 'permit', re }], p) !== T[step].a.includes(i)).length;
    if (bad) { fb(el, false, `${bad} ligne${bad > 1 ? 's' : ''} en rouge. ${T[step].h}`); return; }
    step++; if (!mark(T.map((_, i) => i < step))) { fb(el, true, `<code>${esc(re)}</code> : exactement ce qu'il fallait. Consigne suivante.`); inp.value = ''; draw(null); inp.focus(); }
  });
  draw(null); fb(el, true, 'La bande verte à gauche marque les chemins à trouver.');
};

// ------------------------------------------------------------ apagg : le banc du résumé
const AGO = [['as', 'as-set'], ['so', 'summary-only']], AGC = [['c', 'Le stade marque son /24 « no-export »'], ['d', 'Le /24 de la boutique a disparu']];
W.apagg = (el, o = {}, solve = () => {}) => {
  const st = { as: false, so: false, c: false, d: false }, GO = ['L\'opérateur reçoit <b>une seule</b> route, le résumé.', 'Le résumé montre l\'AS <b>65030</b> du stade dans son chemin.', 'Fais <b>disparaître</b> le résumé de chez l\'opérateur, alors que la commande est toujours en place.', 'Crée le <b>trou noir</b> : l\'opérateur garde le résumé, R1 jette les paquets de la boutique.'];
  el.innerHTML = `<div class="game ap">${tasksHtml(GO)}<div class="ap-two"><div class="ap-card"><h5>Sur R1</h5><pre class="ap-line"></pre><div class="ap-seg">${AGO.map(([k, t]) => `<button type="button" class="btn ghost sm" data-g="${k}" aria-pressed="false">${t}</button>`).join('')}</div><h5 style="margin-top:14px">Dans le réseau</h5><div class="ap-seg">${AGC.map(([k, t]) => `<button type="button" class="btn ghost sm" data-g="${k}" aria-pressed="false">${t}</button>`).join('')}</div></div><div><h5>Ce que l'opérateur reçoit</h5><div class="ap-scroll"><table class="ap-tbl"><thead><tr><th scope="col">Network</th><th scope="col">Path</th></tr></thead><tbody></tbody></table></div><p class="ap-q ap-bt" aria-live="polite"></p></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, 4, solve, 'Un résumé est une promesse : « tout ce bloc est chez moi ». <code>summary-only</code> la rend unique, <code>as-set</code> la rend honnête et fragile, et personne ne vérifie qu\'elle est tenue.');
  const draw = () => {
    const L = E.createLab({ routers: {
      STA: { ifs: { 'Gi0/0/0': { ip: '10.0.1.2/30' }, Lo1: { ip: '203.0.114.1/24' } }, cfg: `route-map N permit 10\n set community no-export\nrouter bgp 65030\n network 203.0.114.0\n neighbor 10.0.1.1 remote-as 65001\n neighbor 10.0.1.1 send-community${st.c ? '\n neighbor 10.0.1.1 route-map N out' : ''}` },
      R1: { ifs: { 'Gi0/0/0': { ip: '10.0.1.1/30' }, 'Gi0/0/1': { ip: '192.0.2.2/30' }, Lo2: { ip: '203.0.113.1/24' }, ...(st.d ? {} : { Lo3: { ip: '203.0.115.1/24' } }) }, cfg: `router bgp 65001\n network 203.0.113.0\n network 203.0.115.0\n aggregate-address 203.0.112.0 255.255.252.0${st.as ? ' as-set' : ''}${st.so ? ' summary-only' : ''}\n neighbor 10.0.1.2 remote-as 65030\n neighbor 192.0.2.1 remote-as 64500` },
      ISP: { ifs: { 'Gi0/0/0': { ip: '192.0.2.1/30' } }, cfg: 'router bgp 64500\n neighbor 192.0.2.2 remote-as 65001' } }, links: [['STA:Gi0/0/0', 'R1:Gi0/0/0'], ['R1:Gi0/0/1', 'ISP:Gi0/0/0']] });
    const T = Object.values(L.c.best['ISP/4'] || {}).sort((a, b) => NS.cmpP(a.p, b.p)), S = '203.0.112.0/22', agg = T.find(p => p.p === S), hole = !!agg && !E.api.ping(L, 'ISP', '203.0.115.1');
    el.querySelectorAll('[data-g]').forEach(b => { const y = st[b.dataset.g]; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    $(el, '.ap-line').textContent = `aggregate-address 203.0.112.0 255.255.252.0${st.as ? ' as-set' : ''}${st.so ? ' summary-only' : ''}`;
    $(el, 'tbody').innerHTML = T.map(p => `<tr><td><code>${p.p}</code></td><td><code>${esc(NS.pathTxt(L.R.ISP, p))}</code></td></tr>`).join('') || '<tr><td colspan="2">rien</td></tr>';
    $(el, '.ap-bt').textContent = !E.api.best(L, 'ISP', S) && !T.length ? 'Aurora est invisible.' : hole ? 'Un paquet pour 203.0.115.1 arrive sur R1… et finit dans Null0.' : E.api.ping(L, 'ISP', '203.0.115.1') ? 'La boutique 203.0.115.1 répond.' : 'La boutique ne répond pas : l\'opérateur n\'a pas de route.';
    if (!mark([T.length === 1 && !!agg, !!agg && agg.as.flat().includes(65030), !agg && st.as && st.c, hole])) fb(el, true, `L'opérateur a ${T.length} route${T.length > 1 ? 's' : ''}.`);
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; st[b.dataset.g] = !st[b.dataset.g]; draw(); });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

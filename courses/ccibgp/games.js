/* Uptime — cours CCIE « BGP expert : politiques, multihoming et échelle » : mini-jeux propres au cours.
   Chaque verdict vient du modèle du simulateur (G.CBGP : héritage des templates, élection, partage de charge, conditions, ORF),
   jamais d'une réponse figée, et les réponses se comparent par index ou identifiant, jamais par libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.CBGP, E = G.ENGINE, LABS = G.LABS;
const { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
const tasksHtml = l => `<ol class="cb-tasks">${l.map((t, i) => `<li data-t="${i}"><span class="cb-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
// Mémorise les consignes remplies ; appelle solve() une seule fois, quand toutes le sont
const tracker = (el, n, solve, win) => { const done = Array(n).fill(false); let won = false; return l => { l.forEach((v, i) => { if (v && !done[i]) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, win); solve(); } return won; }; };

// ------------------------------------------------------------ cbterm : de vrais routeurs dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [routeurs], tasks: [{ t, c(L, api, ran) }], win? } ; ran(regex, routeur?) : commande déjà tapée ?
W.cbterm = (el, o = {}, solve = () => {}) => {
  const lab = LABS.find(l => l.id === o.lab), L = E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], T = {};
  if (o.solved) for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]);
  for (const [r, t] of o.prep || []) play(L, r, t);
  for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; }
  el.innerHTML = `<div class="game cb cb-term">${tasksHtml(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="cb-tabs" role="group" aria-label="Routeur">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="cb-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, o.tasks.length, solve, `<b>C'est fait.</b> ${o.win || ''}`), ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l));
  const canon = l => l.trim().toLowerCase().replace(/^do\s+/, '').replace(/^sh\w*\s/, 'show ').replace(/^show ip b\w*/, 'show ip bgp').replace(/\s+/g, ' ');
  const on = r => l => { log.push({ r, l: canon(typeof l === 'string' ? l : '') }); mark(o.tasks.map(t => { try { return !!t.c(L, E.api, ran); } catch (e) { return false; } })); };
  const mount = $(el, '.cb-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="cb-out"></pre><input class="cb-in" aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const tab = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab(b.dataset.tab); T[b.dataset.tab].focus(); } });
  tab(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
  el._cb = { L, exec: (r, t) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of t.split('\n')) { E.exec(S, l); on(r)(l); } } };
};

// ------------------------------------------------------------ cbspot : trouver dans une sortie la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.cbspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('cb');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="cb-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="cb-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l, y = A.includes(i); b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(y, r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ cbelect : élire le chemin, puis nommer le critère décisif
// opts.rounds = [{ p?, opt?, paths: [{ from, w, lp, as, o, med, k: 'e'|'i'|'l', igp, rid, seq, nh? }], w }]
const CRIT = [['weight', 'Weight'], ['lp', 'Local-preference'], ['local', 'Origine locale'], ['aspath', 'Longueur d\'AS_PATH'], ['origin', 'Origin'], ['med', 'MED'], ['ebgp', 'eBGP avant iBGP'], ['igp', 'Coût IGP du next-hop'], ['age', 'Ancienneté'], ['rid', 'Router-ID']];
const mkP = (p, i) => ({ w: 0, lp: 100, o: 'i', med: null, igp: 0, seq: 1, cl: [], valid: true, prid: p.rid || `9.9.9.${i + 1}`, ...p, kind: p.k || 'e', as: String(p.as || '').split(' ').filter(Boolean).map(x => x[0] === '{' ? x.slice(1, -1).split(',').map(Number) : +x) });
W.cbelect = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const P = r.paths.map(mkP), ok = P.filter(p => p.valid), opt = r.opt || {}, win = NS.elect(ok, opt), wi = P.indexOf(win), cs = CRIT.map(c => c[0]);
  const key = ok.filter(p => p !== win).map(p => NS.better(win, p, opt)[1]).sort((x, y) => cs.indexOf(y) - cs.indexOf(x))[0], any = f => P.some(f);
  const cols = [['Reçu de', p => p.from], ['Weight', p => p.w], ['LocPrf', p => p.lp], ['Metric', p => p.med ?? ''], ['Path', (p, i) => (r.paths[i].as || '') + ' ' + p.o], ['Type', p => ({ e: 'external', i: 'internal', l: 'local' })[p.kind]], any(p => p.igp) && ['Coût IGP', p => p.igp || '0'], any(p => p.seq !== 1) && ['Depuis', p => ['', '9 jours', '2 heures', '1 minute'][p.seq]], any((p, i) => r.paths[P.indexOf(p)].rid) && ['Router-ID', p => p.prid], any(p => !p.valid) && ['Next-hop', p => p.valid ? 'joignable' : 'inaccessible']].filter(Boolean);
  b.classList.add('cb'); let good = true;
  b.innerHTML = `${r.p ? `<p class="pickq">${r.p}</p>` : ''}<div class="cb-scroll"><table class="cb-tbl"><thead><tr><th></th>${cols.map(c => `<th scope="col">${c[0]}</th>`).join('')}</tr></thead><tbody>${P.map((p, i) => `<tr data-row="${i}" class="${p.valid ? '' : 'cb-inv'}"><td><button type="button" class="btn ghost sm" data-w="${i}">${'ABCD'[i]}</button></td>${cols.map(c => `<td><code>${esc(c[1](p, i))}</code></td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="cb-q" aria-live="polite">Clique la lettre du chemin élu.</p><div class="cb-crit" hidden>${CRIT.map(c => `<button type="button" class="chip" data-c="${c[0]}">${c[1]}</button>`).join('')}</div>`;
  b.dataset.win = wi; b.dataset.key = key;
  b.addEventListener('click', e => {
    const w = e.target.closest('[data-w]'), c = e.target.closest('[data-c]');
    if (w && !b.dataset.s) { b.dataset.s = 1; good = +w.dataset.w === wi; b.querySelectorAll('[data-w]').forEach(x => { x.disabled = true; }); $(b, `[data-row="${wi}"]`).classList.add('cb-win'); if (!good) $(b, `[data-row="${w.dataset.w}"]`).classList.add('cb-lose'); $(b, '.cb-crit').hidden = false; $(b, '.cb-q').textContent = `${good ? 'Oui' : 'Non'}, c'est ${'ABCD'[wi]}. Quel critère a tranché en dernier ?`; return; }
    if (c && b.dataset.s === '1') { b.dataset.s = 2; const y = c.dataset.c === key; b.querySelectorAll('[data-c]').forEach(x => { x.disabled = true; if (x.dataset.c === key) x.classList.add('right'); else if (x === c) x.classList.add('cb-bad'); }); done(good && y, r.w); }
  });
}, solve, o.intro || 'Deux questions par manche : quel chemin gagne, et grâce à quel critère.');

// ------------------------------------------------------------ cbregex : écrire l'expression, la voir agir
W.cbregex = (el, o = {}, solve = () => {}) => {
  const T = o.tasks; let step = 0;
  el.innerHTML = `<div class="game cb">${tasksHtml(T.map(t => t.t))}<div class="cb-card"><form class="cb-rx"><label for="cb-rx-i">show ip bgp regexp</label><input id="cb-rx-i" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ton expression"><button class="btn sm" type="submit">Essayer</button></form></div><div class="cb-scroll"><table class="cb-tbl"><thead><tr><th scope="col">AS_PATH</th><th scope="col">D'où vient la route</th><th scope="col">Voulu</th><th scope="col">Résultat</th></tr></thead><tbody></tbody></table></div><div class="gfb" aria-live="polite"></div></div>`;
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

// ------------------------------------------------------------ outils des bancs : des interrupteurs, un vrai petit réseau, des consignes
// spec(st) construit le réseau, read(L, st) renvoie { html, goals: [bool] } ; tout est recalculé à chaque clic
const bench = (el, { goals, toggles, st, build, read, win, title }, solve) => {
  el.innerHTML = `<div class="game cb">${tasksHtml(goals)}<div class="cb-two"><div class="cb-card"><h5>${title}</h5><pre class="cb-line"></pre>${toggles.map(([h, l]) => `<h5 class="cb-h">${h}</h5><div class="cb-seg">${l.map(([k, v, t]) => `<button type="button" class="btn ghost sm" data-k="${k}" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div>`).join('')}</div><div class="cb-res" aria-live="polite"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, goals.length, solve, win);
  const draw = () => {
    const { spec, cfg } = build(st), L = E.createLab(spec), R = read(L, st);
    el.querySelectorAll('[data-k]').forEach(b => { const y = String(st[b.dataset.k]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    $(el, '.cb-line').textContent = cfg; $(el, '.cb-res').innerHTML = R.html; if (!mark(R.goals)) fb(el, true, R.say || 'Change un réglage et regarde le réseau répondre.');
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const { k, v } = b.dataset; st[k] = v === 'true' ? st[k] !== true : v; draw(); });
  draw();
};
const tbl = (h, rows) => `<div class="cb-scroll"><table class="cb-tbl"><thead><tr>${h.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => Array.isArray(c) ? `<td class="${c[1] ? 'y' : 'n'}">${c[0]}</td>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const g4 = (n, h) => ({ ip: `10.0.${n}.${h}/30` });

// ------------------------------------------------------------ cbtpl : qui gagne dans l'héritage ? opts.rounds = [{ cfg, key, o: [libellés], v: [valeurs], w }]
const eff = (cfg, key) => { const L = E.createLab({ routers: { R: { ifs: { 'Gi0/0/0': g4(1, 1) }, cfg } }, links: [] }), a = { ...E.api.nb(L, 'R', '10.0.1.2'), ...E.api.af(L, 'R', '10.0.1.2') }; return key === 'mx' ? a.mx && a.mx.n : a[key]; };
W.cbtpl = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const x = eff('ip prefix-list A seq 5 permit 10.0.0.0/8\nrouter bgp 65001\n' + r.cfg, r.key) ?? null, a = r.v.findIndex(v => v === x); b.classList.add('cb'); b.dataset.a = a;
  b.innerHTML = `<div class="cb-two"><pre class="cfgx cb-net">${esc(r.cfg)}</pre><div><p class="pickq">${r.p}</p><div class="cb-chips">${r.o.map((t, i) => `<button type="button" class="chip" data-i="${i}">${t}</button>`).join('')}</div></div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.e) return; b.dataset.e = 1; b.querySelectorAll('[data-i]').forEach(z => { z.disabled = true; if (+z.dataset.i === a) z.classList.add('right'); else if (z === t) z.classList.add('cb-bad'); }); done(+t.dataset.i === a, r.w); });
}, solve, o.intro || 'Lis les templates, et dis quelle valeur s\'applique vraiment au voisin 10.0.1.2.');

// ------------------------------------------------------------ cbcond : le banc de l'annonce conditionnelle
W.cbcond = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Sur R2', st: { kw: 'exist-map', as: false, isp: 'down' },
  goals: ['Fonctionnement normal : l\'Opérateur 1 vit, et l\'Opérateur 2 ne voit <b>pas</b> notre réseau, avec <code>non-exist-map</code>.', 'Coupe l\'Opérateur 1 <b>sans</b> <code>match as-path</code> : le secours <b>ne part pas</b>.', 'Ajoute <code>match as-path</code>, toujours coupé : le secours part.', 'Avec <code>exist-map</code>, fais annoncer notre réseau <b>pendant</b> que l\'Opérateur 1 vit : la facture.'],
  toggles: [['Mot-clé', [['kw', 'exist-map', 'exist-map'], ['kw', 'non-exist-map', 'non-exist-map']]], ['Dans la condition', [['as', 'true', 'match as-path ^64500_']]], ['Opérateur 1', [['isp', 'up', 'en service'], ['isp', 'down', 'coupé']]]],
  build: st => ({ cfg: `route-map TEMOIN permit 10\n match ip address prefix-list SENTINELLE${st.as ? '\n match as-path 20' : ''}\n!\nneighbor 198.51.100.1\n  advertise-map ANNONCE ${st.kw} TEMOIN`, spec: { routers: {
    R2: { ifs: { 'Gi0/0/0': { ip: '192.0.2.2/30', shut: st.isp === 'down' }, 'Gi0/0/1': { ip: '198.51.100.2/30' }, Lo1: { ip: '203.0.113.1/24' } }, cfg: `ip prefix-list S permit 198.18.0.0/24\nip prefix-list N permit 203.0.113.0/24\nip as-path access-list 20 permit ^64500_\nroute-map ANNONCE permit 10\n match ip address prefix-list N\nroute-map TEMOIN permit 10\n match ip address prefix-list S${st.as ? '\n match as-path 20' : ''}\nrouter bgp 65001\n network 203.0.113.0\n neighbor 192.0.2.1 remote-as 64500\n neighbor 198.51.100.1 remote-as 64510\n neighbor 198.51.100.1 prefix-list N out\n neighbor 198.51.100.1 advertise-map ANNONCE ${st.kw} TEMOIN` },
    I1: { ifs: { 'Gi0/0/0': { ip: '192.0.2.1/30' }, 'Gi0/0/1': { ip: '10.9.9.1/30' }, Lo1: { ip: '198.18.0.1/24' } }, cfg: 'router bgp 64500\n network 198.18.0.0\n neighbor 192.0.2.2 remote-as 65001\n neighbor 10.9.9.2 remote-as 64510' },
    I2: { ifs: { 'Gi0/0/0': { ip: '198.51.100.1/30' }, 'Gi0/0/1': { ip: '10.9.9.2/30' } }, cfg: 'router bgp 64510\n neighbor 198.51.100.2 remote-as 65001\n neighbor 10.9.9.1 remote-as 64500' } }, links: [['R2:Gi0/0/0', 'I1:Gi0/0/0'], ['R2:Gi0/0/1', 'I2:Gi0/0/0'], ['I1:Gi0/0/1', 'I2:Gi0/0/1']] } }),
  read: (L, st) => { const s = E.api.cond(L, 'R2', '198.51.100.1'), out = E.api.adv(L, 'R2', '198.51.100.1').length > 0, seen = E.api.paths(L, 'R2', '198.18.0.0/24'), non = st.kw === 'non-exist-map', up = st.isp === 'up'; return { html: `<h5>La sentinelle, chez R2</h5>${tbl(['Next Hop', 'Path'], seen.length ? seen.map(p => [`<code>${p.nh}</code>`, `<code>${p.as.join(' ')} i</code>`]) : [['aucune', '']])}<h5 class="cb-h">Vers l'Opérateur 2</h5>${tbl(['Condition', '203.0.113.0/24'], [[`<code>status: ${s}</code>`, [out ? 'annoncé' : 'retenu', out !== up]]])}`, goals: [non && up && !out, non && !up && !st.as && !out, non && !up && st.as && out, !non && up && out] }; },
  win: 'Le témoin doit disparaître <b>exactement</b> quand le lien principal est mort. S\'il peut revenir par ailleurs, il ment.',
}, solve);

// ------------------------------------------------------------ cbshare : le banc du partage de charge
W.cbshare = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Autour de CORE', st: { mp: false, med: false, igp: false, dmz: false, sc: false, bw: '200' },
  goals: ['Fais travailler les deux liens, à parts <b>égales</b>.', 'Obtiens <b>5 pour 1</b>.', 'Le contrat passe à 500 Mbit/s : obtiens <b>2 pour 1</b>.', 'Garde tous les réglages, et casse <b>seulement</b> le prorata en retirant la community étendue.'],
  toggles: [['Rendre les chemins égaux', [['med', 'true', 'MED remis à 0'], ['igp', 'true', 'même coût IGP']]], ['Partager', [['mp', 'true', 'maximum-paths ibgp 2'], ['dmz', 'true', 'bgp dmzlink-bw']]], ['Transporter le débit', [['sc', 'true', 'send-community both']]], ['Débit du lien de R2', [['bw', '200', '200 Mbit/s'], ['bw', '500', '500 Mbit/s']]]],
  build: st => { const edge = n => ({ ifs: { 'Gi0/0/0': g4(n, 1), 'Gi0/0/1': { ...g4(n + 10, 1), bw: n === 1 ? 1000000 : +st.bw * 1000 } }, cfg: `route-map M permit 10\n set metric 0\nrouter ospf 1\n network 10.0.${n}.0 0.0.0.3 area 0\nrouter bgp 65001\n bgp router-id 1.1.1.${n}\n bgp dmzlink-bw\n neighbor 10.0.${n}.2 remote-as 65001\n neighbor 10.0.${n}.2 next-hop-self\n${st.sc ? ` neighbor 10.0.${n}.2 send-community both\n` : ''} neighbor 10.0.${n + 10}.2 remote-as 64500\n neighbor 10.0.${n + 10}.2 dmzlink-bw${st.med ? `\n neighbor 10.0.${n + 10}.2 route-map M in` : ''}` }), isp = n => ({ ifs: { 'Gi0/0/0': g4(n + 10, 2), Lo1: { ip: '198.18.1.1/24' } }, cfg: `route-map M permit 10\n set metric ${n * 10}\nrouter bgp 64500\n bgp router-id 9.9.9.${n}\n network 198.18.1.0\n neighbor 10.0.${n + 10}.1 remote-as 65001\n neighbor 10.0.${n + 10}.1 route-map M out` });
    return { cfg: `! CORE\n${st.dmz ? 'bgp dmzlink-bw\n' : ''}${st.mp ? 'maximum-paths ibgp 2\n' : ''}! R1, R2\n${st.sc ? 'neighbor CORE send-community both\n' : ''}! R2, lien opérateur\nbandwidth ${st.bw}000`, spec: { routers: { CORE: { ifs: { 'Gi0/0/0': g4(1, 2), 'Gi0/0/1': g4(2, 2), Lo0: { ip: '1.1.1.9/32' } }, cfg: `router ospf 1\n network 10.0.0.0 0.0.255.255 area 0\n${st.igp ? '' : 'interface gi0/0/1\n ip ospf cost 10\n'}router bgp 65001\n${st.dmz ? ' bgp dmzlink-bw\n' : ''}${st.mp ? ' maximum-paths ibgp 2\n' : ''} neighbor 10.0.1.1 remote-as 65001\n neighbor 10.0.2.1 remote-as 65001` }, R1: edge(1), R2: edge(2), A: isp(1), B: isp(2) }, links: [['CORE:Gi0/0/0', 'R1:Gi0/0/0'], ['CORE:Gi0/0/1', 'R2:Gi0/0/0'], ['R1:Gi0/0/1', 'A:Gi0/0/0'], ['R2:Gi0/0/1', 'B:Gi0/0/0']] } }; },
  read: (L, st) => { const s = E.api.shares(L, 'CORE', '198.18.1.0/24'), a = s['10.0.1.1'] || 0, b = s['10.0.2.1'] || 0, l = E.api.paths(L, 'CORE', '198.18.1.0/24'), best = l.find(x => x.nh === '10.0.1.1'), oth = l.find(x => x !== best), gap = !b && oth ? NS.better(best, oth)[1] : '', t = a + b || 1, bar = (n, v) => `<div class="cb-bar"><span>${n}</span><i style="--w:${100 * v / t}%"></i><b>${v}</b></div>`; return { html: `<h5>Chez CORE, vers 198.18.1.0/24</h5>${bar('R1', a)}${bar('R2', b)}<p class="cb-q">${b ? 'Deux chemins en service.' : `Un seul chemin. ${gap === 'med' ? 'Ce qui les sépare d\'abord : le MED.' : gap === 'igp' ? 'Ce qui les sépare : le coût IGP du next-hop.' : 'Ils sont égaux, mais personne n\'a demandé de partager.'}`}</p>${tbl(['Chemin par', 'DMZ-Link Bw'], l.map(x => [x.nh === '10.0.1.1' ? 'R1' : 'R2', x.bw ? `<code>${x.bw} kbytes</code>` : 'inconnu']))}`, goals: [a === 1 && b === 1, a === 5 && b === 1, a === 2 && b === 1, a === 1 && b === 1 && st.dmz && st.med && st.igp && st.mp && !st.sc] }; },
  win: 'Trois conditions en chaîne : des chemins <b>égaux</b>, l\'ordre de <b>partager</b>, et un débit qui <b>arrive</b> jusqu\'à celui qui décide.',
}, solve);

// ------------------------------------------------------------ cborf : qui trie, et combien de routes voyagent pour rien ?
W.cborf = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'STADE et HUB', st: { s: false, r: false, add: false, push: false },
  goals: ['Négocie ORF : plus aucune route jetée par STADE.', 'Ajoute <b>198.18.9.0/24</b> à la liste <b>sans</b> la repousser : constate que la route manque.', 'Repousse la liste : la route arrive, et toujours rien de jeté.'],
  toggles: [['STADE', [['s', 'true', 'capability orf … send'], ['add', 'true', 'UTILE + 198.18.9.0/24']]], ['HUB', [['r', 'true', 'capability orf … receive']]], ['Après le changement de liste', [['push', 'true', 'clear … in prefix-filter']]]],
  build: st => ({ cfg: `! STADE\nip prefix-list UTILE permit 198.18.2.0/24${st.add ? '\nip prefix-list UTILE permit 198.18.9.0/24' : ''}\nneighbor HUB prefix-list UTILE in${st.s ? '\nneighbor HUB capability orf prefix-list send' : ''}\n! HUB${st.r ? '\nneighbor STADE capability orf prefix-list receive' : ''}`, spec: { routers: {
    STADE: { ifs: { 'Gi0/0/0': g4(1, 2) }, cfg: `ip prefix-list UTILE permit 198.18.2.0/24\nrouter bgp 65010\n neighbor 10.0.1.1 remote-as 65001\n neighbor 10.0.1.1 prefix-list UTILE in${st.s ? '\n neighbor 10.0.1.1 capability orf prefix-list send' : ''}` },
    HUB: { ifs: { 'Gi0/0/0': g4(1, 1) }, cfg: Array.from({ length: 12 }, (_, i) => `ip route 198.18.${i + 1}.0 255.255.255.0 null0\n`).join('') + `router bgp 65001\n redistribute static\n neighbor 10.0.1.2 remote-as 65010${st.r ? '\n neighbor 10.0.1.2 capability orf prefix-list receive' : ''}` } }, links: [['STADE:Gi0/0/0', 'HUB:Gi0/0/0']] } }),
  read: (L, st) => { if (st.add) play(L, 'STADE', `configure terminal\nip prefix-list UTILE permit 198.18.9.0/24\nend\nclear ip bgp 10.0.1.1 ${st.push ? 'in prefix-filter' : 'soft in'}`); const d = E.api.denied(L, 'STADE', '10.0.1.1'), sent = E.api.adv(L, 'HUB', '10.0.1.2').length, has = !!E.api.best(L, 'STADE', '198.18.9.0/24'), on = st.s && st.r; return { html: `${tbl(['Mesure', 'Valeur'], [['Routes envoyées par HUB', String(sent)], ['Jetées par STADE', [String(d), d === 0]], ['198.18.9.0/24 chez STADE', st.add ? [has ? 'présente' : 'absente', has] : 'non demandée'], ['ORF négocié', [on ? 'oui' : 'non', on]]])}<p class="cb-q">${st.s !== st.r ? 'Une seule moitié de la capacité est annoncée : rien ne change.' : on ? 'HUB filtre avec la liste que STADE lui a confiée.' : 'HUB envoie tout, STADE trie à l\'arrivée.'}</p>`, goals: [on && d === 0, on && st.add && !st.push && !has, on && st.add && st.push && has && d === 0] }; },
  win: 'Le filtre reste écrit chez celui qui en a besoin ; il s\'exécute chez celui qui envoie. Une liste changée se <b>repousse</b>.',
}, solve);

// ------------------------------------------------------------ cblocal : le banc du local-as
W.cblocal = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Sur B1 (AS 65001, ex-65020)', st: { m: 'none', np: false, ra: false, da: false, c: '65020' },
  goals: ['Le client attend toujours l\'AS 65020 : remonte la session.', 'Fais lire à l\'<b>opérateur</b> le chemin « 65001 65100 », sans 65020.', 'Cache 65001 au client : il ne doit voir que « 65020 » devant nos réseaux.', 'Le client passe enfin à 65001 : la session doit tenir <b>sans changer</b> ta configuration.'],
  toggles: [['local-as 65020', [['m', 'none', 'absent'], ['m', 'on', 'présent']]], ['Options, dans l\'ordre', [['np', 'true', 'no-prepend'], ['ra', 'true', 'replace-as'], ['da', 'true', 'dual-as']]], ['Le client attend l\'AS', [['c', '65020', '65020'], ['c', '65001', '65001']]]],
  build: st => { const on = st.m === 'on', x = on ? ` local-as 65020${st.np ? ' no-prepend' + (st.ra ? ' replace-as' + (st.da ? ' dual-as' : '') : '') : ''}` : ''; return { cfg: `router bgp 65001\n neighbor 10.0.1.2 remote-as 65100${x ? '\n neighbor 10.0.1.2' + x : ''}${(st.ra && !st.np) || (st.da && !st.ra) ? '\n! une option exige celle qui la précède' : ''}`, spec: { routers: {
    B1: { ifs: { 'Gi0/0/0': g4(1, 1), 'Gi0/0/1': g4(2, 1), Lo1: { ip: '203.0.113.1/24' } }, cfg: `router bgp 65001\n network 203.0.113.0\n neighbor 10.0.1.2 remote-as 65100\n${x ? ` neighbor 10.0.1.2${x}\n` : ''} neighbor 10.0.2.2 remote-as 64500` },
    CLI: { ifs: { 'Gi0/0/0': g4(1, 2), Lo1: { ip: '203.0.115.1/24' } }, cfg: `router bgp 65100\n network 203.0.115.0\n neighbor 10.0.1.1 remote-as ${st.c}` }, ISP: { ifs: { 'Gi0/0/0': g4(2, 2) }, cfg: 'router bgp 64500\n neighbor 10.0.2.1 remote-as 65001' } }, links: [['B1:Gi0/0/0', 'CLI:Gi0/0/0'], ['B1:Gi0/0/1', 'ISP:Gi0/0/0']] } }; },
  read: (L, st) => { const up = E.api.est(L, 'B1', 'CLI'), P = (r, p) => { const b = E.api.best(L, r, p); return b ? b.as.join(' ') : ''; }, i = P('ISP', '203.0.115.0/24'), c = P('CLI', '203.0.113.0/24'), s = E.api.sess(L, 'B1', '10.0.1.2') || {}; return { html: tbl(['Vu de', 'Résultat'], [['Session B1 – client', [up ? 'Established' : s.code ? `Idle, NOTIFICATION ${s.code}` : s.st, up]], ['L\'opérateur, vers le client', i ? `<code>${i} i</code>` : 'aucune route'], ['Le client, vers le datacenter', c ? `<code>${c} i</code>` : 'aucune route']]), goals: [up && st.c === '65020', i === '65001 65100' && st.c === '65020', c === '65020' && st.c === '65020', up && st.c === '65001' && st.m === 'on'] }; },
  win: '<code>no-prepend</code> nettoie ce qui <b>entre</b>, <code>replace-as</code> ce qui <b>sort</b> vers ce voisin, <code>dual-as</code> accepte les deux numéros le temps que chacun migre.',
}, solve);

// ------------------------------------------------------------ cbrr : deux reflectors, deux cluster-id ?
W.cbrr = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Deux reflectors, deux clients', st: { cl: 'same', s: 'one', cut: 'none' },
  goals: ['Même cluster-id, et C2 n\'a qu\'une session, vers RR2 : coupe la session entre <b>C1 et RR2</b>, et constate que C2 perd la route.', 'Même panne, cluster-ids <b>différents</b> : la route revient, par les deux reflectors.', 'Même cluster-id, C2 avec ses <b>deux</b> sessions : la panne ne se voit plus.', 'Compte les chemins de RR1 : trouve la configuration où il en garde <b>deux</b>.'],
  toggles: [['Cluster-id', [['cl', 'same', 'le même'], ['cl', 'diff', 'un chacun']]], ['Sessions de C2', [['s', 'one', 'vers RR2 seulement'], ['s', 'two', 'vers RR1 et RR2']]], ['Panne', [['cut', 'none', 'aucune'], ['cut', 'c1', 'session C1 – RR2 perdue']]]],
  build: st => { const nb = (ip, x = '') => ` neighbor ${ip} remote-as 65001\n${x ? ` neighbor ${ip} ${x}\n` : ''}`, C = 'route-reflector-client', two = st.s === 'two', ok = st.cut === 'none'; return { cfg: `! RR1\nbgp cluster-id 10.0.0.${st.cl === 'same' ? 100 : 1}\n! RR2\nbgp cluster-id 10.0.0.${st.cl === 'same' ? 100 : 2}`, spec: { routers: {
    RR1: { ifs: { 'Gi0/0/0': g4(1, 1), 'Gi0/0/1': g4(2, 1), 'Gi0/0/2': g4(3, 1) }, cfg: `router ospf 1\n network 10.0.0.0 0.0.255.255 area 0\nrouter bgp 65001\n bgp router-id 1.1.1.1\n bgp cluster-id 10.0.0.${st.cl === 'same' ? 100 : 1}\n${nb('10.0.1.2', C)}${two ? nb('10.0.2.2', C) : ''}${nb('10.0.3.2')}` },
    RR2: { ifs: { 'Gi0/0/0': g4(4, 1), 'Gi0/0/1': g4(5, 1), 'Gi0/0/2': g4(3, 2) }, cfg: `router ospf 1\n network 10.0.0.0 0.0.255.255 area 0\nrouter bgp 65001\n bgp router-id 1.1.1.2\n bgp cluster-id 10.0.0.${st.cl === 'same' ? 100 : 2}\n${ok ? nb('10.0.4.2', C) : ''}${nb('10.0.5.2', C)}${nb('10.0.3.1')}` },
    C1: { ifs: { 'Gi0/0/0': g4(1, 2), 'Gi0/0/1': g4(4, 2), Lo1: { ip: '203.0.113.1/24' } }, cfg: `router ospf 1\n network 10.0.0.0 0.0.255.255 area 0\nrouter bgp 65001\n bgp router-id 1.1.1.3\n network 203.0.113.0\n${nb('10.0.1.1')}${nb('10.0.4.1')}` },
    C2: { ifs: { 'Gi0/0/0': g4(2, 2), 'Gi0/0/1': g4(5, 2) }, cfg: `router ospf 1\n network 10.0.0.0 0.0.255.255 area 0\nrouter bgp 65001\n bgp router-id 1.1.1.4\n${nb('10.0.2.1')}${nb('10.0.5.1')}` } }, links: [['RR1:Gi0/0/0', 'C1:Gi0/0/0'], ['RR1:Gi0/0/1', 'C2:Gi0/0/0'], ['RR1:Gi0/0/2', 'RR2:Gi0/0/2'], ['RR2:Gi0/0/0', 'C1:Gi0/0/1'], ['RR2:Gi0/0/1', 'C2:Gi0/0/1']] } }; },
  read: (L, st) => { const P = '203.0.113.0/24', n = r => E.api.paths(L, r, P).length, b = E.api.best(L, 'C2', P), cut = st.cut === 'c1', same = st.cl === 'same'; return { html: `<h5>203.0.113.0/24, né chez C1</h5>${tbl(['Routeur', 'Chemins gardés'], [['RR1', String(n('RR1'))], ['RR2', String(n('RR2'))], ['C2', [b ? `${n('C2')}, joignable` : 'aucun', !!b]]])}<p class="cb-q">${b ? `Cluster list chez C2 : <code>${b.cl.join(', ')}</code>` : 'RR2 ne reçoit plus la route de C1, et refuse celle que RR1 lui réfléchit : même cluster-id.'}</p>`, goals: [cut && same && st.s === 'one' && !b, cut && !same && !!b && n('RR2') === 1, cut && same && st.s === 'two' && !!b, n('RR1') === 2] }; },
  win: 'Même cluster-id : moins de chemins en mémoire, mais <b>chaque client doit garder ses deux sessions</b>. Un cluster-id chacun : un chemin de plus à stocker, et une panne de plus supportée.',
}, solve);

// ------------------------------------------------------------ cbdesign : le bureau du concepteur
// opts = { docs: [{ t, b }], rounds: [{ q, o: [], a, w }] } ; les documents restent consultables, une décision validée ne se change plus
W.cbdesign = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, good = 0; el.innerHTML = `<div class="game cb"><div class="cb-desk"><div class="cb-docs"><div class="cb-tabs" role="group" aria-label="Documents">${o.docs.map((d, i) => `<button type="button" class="btn ghost sm" data-d="${i}" aria-pressed="false">${d.t}</button>`).join('')}</div><div class="cb-doc" tabindex="0"></div></div><div class="cb-dec"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const doc = i => { $(el, '.cb-doc').innerHTML = o.docs[i].b; el.querySelectorAll('[data-d]').forEach(b => { const y = +b.dataset.d === i; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  const ask = () => { const r = R[k]; $(el, '.cb-dec').innerHTML = `<p class="cb-n">Décision ${k + 1} sur ${R.length}</p><p class="pickq">${r.q}</p><div class="cb-floors">${r.o.map((t, i) => `<button type="button" data-i="${i}"><b>${'ABCD'[i]}</b><span>${t}</span></button>`).join('')}</div>`; $(el, '.cb-dec').dataset.a = r.a; fb(el, true, 'Relis les documents avant de trancher : une décision validée ne se change plus.'); };
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-d]'), t = e.target.closest('[data-i]'), n = e.target.closest('[data-next]'); if (d) return doc(+d.dataset.d); if (n) { k++; return ask(); } if (!t || t.disabled) return;
    const r = R[k], y = +t.dataset.i === r.a; if (y) good++; el.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === r.a) x.classList.add('right'); else if (x === t) x.classList.add('cb-bad'); });
    if (k + 1 < R.length) { fb(el, y, r.w); $(el, '.cb-dec').insertAdjacentHTML('beforeend', '<button type="button" class="btn" data-next>Décision suivante</button>'); } else { fb(el, y, `${r.w}<br><b>${good} décision${good > 1 ? 's' : ''} juste${good > 1 ? 's' : ''} sur ${R.length}.</b>`); solve(); }
  });
  doc(0); ask();
};
})(typeof window !== 'undefined' ? window : globalThis);

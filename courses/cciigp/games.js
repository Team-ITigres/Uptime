/* Uptime — cours CCIE IGP : mini-jeux propres au cours. Les verdicts viennent du simulateur (leak-map, throttling, GTSM) ou
   d'index, jamais d'une comparaison de libellés affichés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.CIG, { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
// verrouille une manche et rend le verdict
const lockAnd = (b, ok, why, done) => { b.dataset.lock = 1; $$(b, 'button,input,select').forEach(x => { x.disabled = true; }); done(ok, why); };
const press = (list, t) => list.forEach(x => { const on = x === t; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });

// ================================================================ 1. cgTerm : un vrai terminal de mission, dans la leçon
// opts = { lab, on, solved?: true (solution de la mission déjà appliquée), pre?: [[routeur, commandes]], steps: [{ t, c(L, api, dernier) }], win? } ; dernier = { line, out }
W.cgTerm = (el, o = {}, solve = () => {}) => {
  const spec = X.LABS.concat(X.BENCH).find(l => l.id === o.lab), L = X.createLab(spec); let sys = ''; // messages asynchrones de la dernière commande, avant que le terminal ne les vide
  const E = { ...X.engine, exec: (S, l) => { const r = X.engine.exec(S, l); sys = L.R[S.rn].out.join('\n'); return r; } }; let k = 0, last = { line: '', out: '' }, over = false;
  const sol = o.solved ? (spec.solOrder || Object.keys(spec.solution)).map(r => [r, spec.solution[r]]) : [];
  for (const [r, txt] of sol.concat(o.pre || [])) { const S = E.session(L, r); txt.split('\n').forEach(l => E.exec(S, l)); }
  for (const r of Object.values(L.R)) { r.out.length = 0; if (o.solved) r.log = r.log.filter(l => /ADJCHG|NBRCHANGE/.test(l)); } L.ev.length = 0;
  el.innerHTML = `<div class="game cg-g cg-term"><ol class="cg-steps">${o.steps.map((s, i) => `<li data-i="${i}">${s.t}</li>`).join('')}</ol><div class="cg-mount"></div><div class="gfb"></div></div>`;
  const paint = () => $$(el, '.cg-steps li').forEach((li, i) => { li.classList.toggle('y', i < k); li.classList.toggle('now', i === k); if (i === k) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  const check = () => {
    if (over) return; let moved = false;
    while (k < o.steps.length) { let v = false; try { v = !!o.steps[k].c(L, X.api, last); } catch (e) { v = false; } if (!v) break; k++; moved = true; last = { line: '', out: '' }; }
    if (!moved) return; paint();
    if (k === o.steps.length) { over = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } else fb(el, true, `Étape ${k} validée. Suivante : ${o.steps[k].t}`);
  };
  const mount = $(el, '.cg-mount'), T = G.Uptime && G.Uptime.term;
  if (T && T.create) {
    const t = T.create({ E, L, name: o.on, banner: `${o.on} : même simulateur que les missions. Tape « enable » pour commencer.`, onCommand: (line, res) => { last = { line: String(line).trim(), out: ((res && res.out) || '') + '\n' + sys }; check(); }, onActivity: () => {} });
    mount.appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  } else { // repli hors de l'application
    const S = E.session(L, o.on); mount.innerHTML = '<pre></pre><input aria-label="Commande">'; const inp = $(mount, 'input');
    inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const r = E.exec(S, inp.value); last = { line: inp.value.trim(), out: r.out || '' }; $(mount, 'pre').textContent += E.prompt(S) + inp.value + '\n' + last.out + '\n'; inp.value = ''; check(); });
  }
  paint(); fb(el, true, 'Les étapes se cochent toutes seules. « ? » et Tab fonctionnent comme sur un vrai routeur.');
};

// ================================================================ 2. cgRead : trouver la ligne qui trahit
// rounds: [{ p: question, cmd: commande, out: [lignes], a: index de la ligne (ou liste d'index), w: explication }]
W.cgRead = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a);
  b.innerHTML = `<div class="cg-g"><p>${r.p}</p><div class="cg-out" role="group" aria-label="Sortie de la commande"><div class="cg-cmd">${esc(r.cmd)}</div>${r.out.map((l, i) => `<button type="button" data-i="${i}">${esc(l) || ' '}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i, ok = A.includes(i); $$(b, '[data-i]').forEach((x, j) => { if (A.includes(j)) x.classList.add('right'); else if (j === i) x.classList.add('wrong'); }); lockAnd(b, ok, r.w, done); });
}, solve, o.intro || 'Clique sur la ligne qui répond à la question. Une seule te donne la preuve.');


// ================================================================ 3. cgLeak : qu'annonce le routeur qui résume ?
// Le verdict vient d'une vraie maquette (mission 2) : la configuration affichée est tapée dans le simulateur.
const LEAKS = ['10.41.0.0/20', '10.41.1.0/24', '10.41.2.0/24', '10.41.3.0/24', '10.41.4.0/24'], AFQ = 'router eigrp VALLON\n address-family ipv4 unicast autonomous-system 41\n';
const LEAK_R = [
  { cfg: 'ip prefix-list CAMERAS permit 10.41.2.0/24\nroute-map FUITE permit 10\n match ip address prefix-list CAMERAS\n' + AFQ + '  af-interface Gi2\n   summary-address 10.41.0.0 255.255.240.0 leak-map FUITE', w: 'Le cas d\'école : le bloc, plus le seul préfixe autorisé par la route-map. Les trois autres restent cachés.' },
  { cfg: 'ip prefix-list CAMERAS permit 10.41.2.0/24\nroute-map FUITE permit 10\n match ip address prefix-list CAMERAS\n' + AFQ + '  af-interface Gi2\n   summary-address 10.41.0.0 255.255.240.0 leak-map FUITES', w: 'Un « S » de trop : la leak-map cite une route-map qui n\'existe pas. IOS ne dit rien et se comporte comme sans leak-map. Seul le bloc passe.' },
  { cfg: 'route-map FUITE permit 10\n' + AFQ + '  af-interface Gi2\n   summary-address 10.41.0.0 255.255.240.0 leak-map FUITE', w: 'La route-map existe mais ne filtre rien : un permit sans match accepte tout. Le bloc part, et <b>tous</b> les détails avec lui. Le résumé ne résume plus.' },
  { cfg: 'ip prefix-list CAMERAS permit 10.41.2.0/24\nroute-map FUITE permit 10\n match ip address prefix-list CAMERAS\n' + AFQ + '  af-interface Gi2\n   summary-address 10.41.0.0 255.255.240.0 leak-map FUITE\n  exit-af-interface\n  eigrp stub connected', w: 'Le stub sans le mot <code>summary</code> interdit d\'annoncer le bloc. Le détail qui fuit est un réseau connecté : lui a le droit de sortir. Résultat paradoxal : l\'exception passe, la règle non.' },
];
W.cgLeak = (el, o = {}, solve = () => {}) => rounds(el, LEAK_R, (b, r, done) => {
  const L = X.createLab(X.LABS[1]), S = X.session(L, 'va-ouest'); S.mode = 'conf'; r.cfg.split('\n').forEach(l => X.exec(S, l));
  const truth = LEAKS.map(p => { const e = X.api.top(L, 'va-core2', p); return !!e && e.cands.some(c => c.nbr === 'va-ouest'); }), on = new Set();
  b.innerHTML = `<div class="cg-g"><p>va-ouest possède 10.41.1.0/24, .2, .3 et .4. Il reçoit cette configuration. <b>Que reçoit va-core2, au bout de Gi2 ?</b> Coche tous les préfixes qui arrivent.</p><pre class="cg-log">${esc(r.cfg)}</pre><div class="cg-seg" role="group" aria-label="Préfixes reçus">${LEAKS.map((p, i) => `<button type="button" data-i="${i}" aria-pressed="false">${p}</button>`).join('')}</div><button type="button" class="btn cg-ok">Valider</button></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('[data-i]'); if (t) { const i = +t.dataset.i, v = !on.has(i); if (v) on.add(i); else on.delete(i); t.classList.toggle('on', v); t.setAttribute('aria-pressed', v); return; }
    if (!e.target.closest('.cg-ok')) return; const ok = truth.every((v, i) => v === on.has(i)); $$(b, '[data-i]').forEach((x, i) => { if (truth[i]) x.classList.add('right'); else if (on.has(i)) x.classList.add('wrong'); }); lockAnd(b, ok, r.w, done);
  });
}, solve, 'Quatre configurations presque identiques. Un mot change, et le voisin reçoit autre chose.');

// ================================================================ 4. cgThrottle : régler les trois minuteurs, et voir
const TH = { start: [1, 50, 500, 5000], hold: [10, 200, 1000, 5000], max: [1000, 5000, 60000] };
W.cgThrottle = (el, o = {}, solve = () => {}) => rounds(el, [
  { n: 20, gap: 100, spf: 6, first: 100, last: 5000, w: 'Des coupures serrées tombent toutes dans l\'attente : elle double à chaque fois, et vingt événements ne coûtent que quelques calculs. Les défauts modernes, 50 200 5000, sont faits pour cela.' },
  { n: 30, gap: 800, spf: 9, first: 100, last: 5000, w: 'Avec une attente de 200 ms, chaque coupure arrive <b>après</b> la fin de l\'attente : le réseau se croit calme, et repart de zéro. Trente coupures, trente calculs. L\'attente doit dépasser l\'espacement des événements.' },
], (b, r, done) => {
  const v = { start: 5000, hold: 10, max: 1000 }, ev = Array.from({ length: r.n }, (_, i) => i * r.gap), NM = { start: 'Départ', hold: 'Attente', max: 'Maximum' };
  b.innerHTML = `<div class="cg-g"><p>Un lien bat <b>${r.n} fois</b>, toutes les <b>${r.gap} ms</b>. Trouve des minuteurs qui respectent les trois exigences.</p><div class="cg-box">${Object.keys(TH).map(k => `<div class="cg-row"><span>${NM[k]} (ms)</span><div class="cg-seg" role="group" aria-label="${NM[k]}">${TH[k].map(x => `<button type="button" data-k="${k}" data-v="${x}">${x}</button>`).join('')}</div></div>`).join('')}</div><div class="cg-map cg-time"></div><ul class="cg-goals" aria-live="polite"></ul><button type="button" class="btn cg-ok">Appliquer sur le routeur</button></div>`;
  const state = () => {
    const bad = v.start > v.hold || v.hold > v.max, out = bad ? [] : X.throttle(ev, [v.start, v.hold, v.max]), last = bad ? 0 : out[out.length - 1] - ev[ev.length - 1]; return { bad, out, g: [[!bad && out[0] <= r.first, `Première coupure traitée en ${bad ? '…' : out[0] + ' ms'} (au plus ${r.first} ms)`], [!bad && out.length <= r.spf, `${bad ? '…' : out.length} calculs SPF (au plus ${r.spf})`], [!bad && last <= r.last, `Dernière coupure prise en compte après ${bad ? '…' : Math.max(0, last) + ' ms'} (au plus ${r.last} ms)`]] };
  };
  const paint = () => {
    for (const k in TH) press($$(b, `[data-k="${k}"]`), $(b, `[data-k="${k}"][data-v="${v[k]}"]`)); const s = state(), T = Math.max(ev[ev.length - 1], s.out[s.out.length - 1] || 0) * 1.03 || 1, x = t => (92 + 648 * t / T).toFixed(1);
    $(b, '.cg-time').innerHTML = `<svg viewBox="0 0 760 104" role="img" aria-label="${ev.length} coupures, ${s.out.length} calculs"><text x="8" y="32" class="lab">coupures</text><text x="8" y="80" class="lab">SPF</text><path class="ln" d="M92,38H742M92,86H742"/>${ev.map(t => `<path class="ev" d="M${x(t)},38v-18"/>`).join('')}${s.out.map(t => `<path class="sp" d="M${x(t)},86v-24"/>`).join('')}<text x="742" y="101" class="lab end">${(T / 1000).toFixed(1)} s</text></svg>`;
    $(b, '.cg-goals').innerHTML = s.bad ? '<li class="n">Les trois valeurs doivent être croissantes : départ, attente, maximum.</li>' : s.g.map(([ok, t]) => `<li class="${ok ? 'y' : 'n'}">${t}</li>`).join('');
  };
  b.addEventListener('click', e => { if (b.dataset.lock) return; const t = e.target.closest('[data-k]'); if (t) { v[t.dataset.k] = +t.dataset.v; paint(); return; } if (!e.target.closest('.cg-ok')) return; const s = state(); if (s.g.every(g => g[0])) lockAnd(b, true, r.w, done); else fb(el, false, 'Une exigence au moins n\'est pas tenue. Regarde l\'échelle du temps : où les calculs se serrent-ils ?'); }); paint();
}, solve, 'La même mécanique sert deux fois dans OSPF : pour les calculs SPF, et pour l\'émission des LSA.');

// ================================================================ 5. cgTtl : passer deux routeurs en GTSM strict sans couper
const TV = [['off', 'aucun'], ['254', 'hops 254'], ['0', 'strict']], sends = m => m === 'off' ? 1 : 255, takes = (m, ttl) => m === 'off' || ttl >= 255 - +m;
W.cgTtl = (el, o = {}, solve = () => {}) => {
  const st = { a: 'off', b: 'off' }; let n = 0, over = false; const nm = { a: 'core1', b: 'rt-stade' };
  el.innerHTML = `<div class="game cg-g cg-ttl"><p>Les deux routeurs sont voisins. Amène-les en <b>GTSM strict des deux côtés</b>, un clic à la fois, <b>sans jamais perdre l'adjacence</b>.</p><div class="cg-box">${['a', 'b'].map(k => `<div class="cg-row"><span>${nm[k]}</span><div class="cg-seg" role="group" aria-label="${nm[k]}">${TV.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('')}</div><pre class="cg-log" aria-live="polite"></pre><div class="gfb"></div></div>`;
  const paint = () => {
    for (const k of ['a', 'b']) press($$(el, `[data-k="${k}"]`), $(el, `[data-k="${k}"][data-v="${st[k]}"]`)); const line = (x, y) => { const t = sends(st[y]), ok = takes(st[x], t); return `${nm[x].padEnd(9)} reçoit un Hello de ${nm[y]}, TTL ${String(t).padStart(3)} : ${ok ? 'accepté' : 'REFUSÉ'}`; }, up = takes(st.a, sends(st.b)) && takes(st.b, sends(st.a)), log = $(el, '.cg-log');
    log.className = 'cg-log ' + (up ? 'ok' : 'ko'); log.textContent = line('a', 'b') + '\n' + line('b', 'a') + '\nadjacence : ' + (up ? 'FULL' : 'PERDUE'); return up;
  };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-k]'); if (!t || over || st[t.dataset.k] === t.dataset.v) return; st[t.dataset.k] = t.dataset.v; n++;
    if (!paint()) { fb(el, false, 'Coupé. Un routeur strict n\'accepte que des paquets émis à 255, et un routeur sans GTSM émet à 1. On repart du début : cherche l\'étape intermédiaire.'); over = true; setTimeout(() => { st.a = st.b = 'off'; n = 0; over = false; paint(); }, K.reduce() ? 0 : 1400); return; }
    if (st.a === '0' && st.b === '0') { over = true; $$(el, '[data-k]').forEach(x => { x.disabled = true; }); fb(el, true, `Les deux côtés sont stricts, en ${n} commandes et sans coupure. <code>hops 254</code> change ce que le routeur <b>émet</b> (255) tout en acceptant encore presque tout : c'est l'étape de transition.`); solve(); } else fb(el, true, 'L\'adjacence tient. Continue.');
  });
  paint();
};

// ================================================================ 6. cgAsk : prédire la sortie de crise (qui est interrogé ?)
// Une carte de routeurs : clique ceux qui recevront une Query. Le verdict vient de spread(), sur la maquette de la mission 2.
const ASK = [
  { t: 'Rien n\'est configuré. <b>va-ouest</b> perd 10.41.1.0/24.', cfg: [], from: 'va-ouest', p: '10.41.1.0/24', w: 'Sans borne, la question atteint tout le domaine. va-ouest interroge les deux cœurs, qui interrogent à leur tour, jusqu\'à va-est.' },
  { t: 'va-ouest résume en 10.41.0.0/20 sur ses deux liens. Il perd 10.41.1.0/24.', cfg: [['va-ouest', AFQ + 'af-interface gi1\nsummary-address 10.41.0.0/20\nexit-af-interface\naf-interface gi2\nsummary-address 10.41.0.0/20']], from: 'va-ouest', p: '10.41.1.0/24', w: 'Les cœurs reçoivent la question, mais ne connaissent que le bloc. « 10.41.1.0/24 ? Jamais entendu parler. » Réponse immédiate, et la question s\'arrête là.' },
  { t: 'Le même résumé, avec une leak-map pour 10.41.2.0/24 vers va-core2. C\'est <b>10.41.2.0/24</b> qui tombe.', cfg: [['va-ouest', 'ip prefix-list C permit 10.41.2.0/24\nroute-map F permit 10\nmatch ip address prefix-list C\n' + AFQ + 'af-interface gi1\nsummary-address 10.41.0.0/20\nexit-af-interface\naf-interface gi2\nsummary-address 10.41.0.0/20 leak-map F']], from: 'va-ouest', p: '10.41.2.0/24', w: 'Un détail qui fuit est un détail connu. va-core2 l\'a dans sa topologie, donc il cherche, et interroge va-est. La leak-map ouvre un trou dans la borne, exactement de la taille du préfixe.' },
  { t: 'va-ouest est stub. Cette fois, c\'est <b>va-est</b> qui perd 10.41.64.0/24.', cfg: [['va-ouest', AFQ + 'eigrp stub connected summary']], from: 'va-est', p: '10.41.64.0/24', w: 'Les cœurs sont interrogés, puis s\'interrogent entre eux. va-ouest, stub, ne reçoit rien : ses voisins savent qu\'il n\'est pas un chemin.' },
];
W.cgAsk = (el, o = {}, solve = () => {}) => rounds(el, ASK, (b, r, done) => {
  const L = X.createLab(X.LABS[1]); for (const [n, t] of r.cfg) { const S = X.session(L, n); S.mode = 'conf'; t.split('\n').forEach(l => X.exec(S, l)); } const truth = new Set(X.api.scope(L, r.from, r.p)), on = new Set(), P = { 'va-ouest': [100, 100], 'va-core1': [380, 44], 'va-core2': [380, 156], 'va-est': [660, 100] };
  b.innerHTML = `<div class="cg-g"><p>${r.t} <b>Qui reçoit une Query ?</b></p><div class="cg-map"><svg viewBox="0 0 760 200" role="img" aria-label="Quatre routeurs en losange"><path class="ln" d="M100,100L380,44L660,100L380,156ZM380,44V156"/>${Object.entries(P).map(([n, [x, y]]) => `<rect class="nd ${n === r.from ? 'src' : ''}" data-m="${n}" x="${x - 62}" y="${y - 19}" width="124" height="38" rx="10"/><text x="${x}" y="${y + 5}">${n}</text>`).join('')}</svg></div><div class="cg-seg" role="group" aria-label="Routeurs interrogés">${Object.keys(P).filter(n => n !== r.from).map(n => `<button type="button" data-n="${n}" aria-pressed="false">${n}</button>`).join('')}</div><button type="button" class="btn cg-ok">Valider</button></div>`;
  b.addEventListener('click', e => { if (b.dataset.lock) return; const t = e.target.closest('[data-n]'); if (t) { const n = t.dataset.n, v = !on.has(n); if (v) on.add(n); else on.delete(n); t.classList.toggle('on', v); t.setAttribute('aria-pressed', v); $(b, `[data-m="${n}"]`).classList.toggle('sel', v); return; } if (!e.target.closest('.cg-ok')) return; const all = Object.keys(P).filter(n => n !== r.from), ok = all.every(n => truth.has(n) === on.has(n)); $$(b, '[data-n]').forEach(x => { if (truth.has(x.dataset.n)) x.classList.add('right'); else if (on.has(x.dataset.n)) x.classList.add('wrong'); }); lockAnd(b, ok, r.w, done); });
}, solve, 'Une Query avance tant qu\'on connaît le préfixe perdu et qu\'on n\'a pas de secours sûr.');

// ================================================================ 7. cgDesign : des documents, des décisions liées
// opts = { docs: [{ t, b }], rounds: [{ q, o: [...], a, w: [explication par proposition] }] }
W.cgDesign = (el, o = {}, solve = () => {}) => {
  el.innerHTML = `<div class="cg-g cg-des"><div class="cg-docs">${o.docs.map((d, i) => `<details ${i ? '' : 'open'}><summary>${d.t}</summary><div>${d.b}</div></details>`).join('')}</div><div class="cg-dec"></div></div>`;
  rounds($(el, '.cg-dec'), o.rounds, (b, r, done) => {
    b.innerHTML = `<div class="cg-g"><p><b>${r.q}</b></p><div class="cg-cand">${r.o.map((t, i) => `<button type="button" data-i="${i}"><b>${'ABCD'[i]}</b><span>${t}</span></button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i, ok = i === r.a; $$(b, '[data-i]').forEach((x, j) => { if (j === r.a) x.classList.add('right'); else if (j === i) x.classList.add('wrong'); }); lockAnd(b, ok, `<ul class="cg-why">${r.w.map((t, j) => `<li><b>${'ABCD'[j]}</b> ${t}</li>`).join('')}</ul>`, done); });
  }, solve, o.intro || 'Les quatre propositions fonctionnent. Une seule respecte tout ce que disent les documents.');
};
})(typeof window !== 'undefined' ? window : globalThis);

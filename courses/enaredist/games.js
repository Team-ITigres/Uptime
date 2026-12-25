/* Uptime — cours ENARSI redistribution : mini-jeux propres au cours. Les verdicts sont calculés par le simulateur (distances,
   route-maps, boucles, étiquettes, résumés) ; aucune vérification ne compare un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.NRD, { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const lockAnd = (b, ok, why, done) => { b.dataset.lock = 1; $$(b, 'button,input').forEach(x => { x.disabled = true; }); done(ok, why); };

// ================================================================ 1. rdTerm : un vrai terminal de mission, dans la leçon
// opts = { lab, on, solved?: true (solution déjà appliquée), pre?: [[routeur, commandes]], steps: [{ t, c(L, api, dernier) }], win? } ; dernier = { line, out }
W.rdTerm = (el, o = {}, solve = () => {}) => {
  const spec = X.LABS.find(l => l.id === o.lab), L = X.createLab(spec), E = X.engine; let k = 0, last = { line: '', out: '' }, over = false;
  const sol = o.solved ? (spec.solOrder || Object.keys(spec.solution)).map(r => [r, spec.solution[r]]) : [];
  for (const [r, txt] of sol.concat(o.pre || [])) { const S = E.session(L, r); txt.split('\n').forEach(l => E.exec(S, l)); }
  for (const r of Object.values(L.R)) r.out.length = 0; L.ev.length = 0;
  el.innerHTML = `<div class="game rd-g rd-term"><ol class="rd-steps">${o.steps.map((s, i) => `<li data-i="${i}">${s.t}</li>`).join('')}</ol><div class="rd-mount"></div><div class="gfb"></div></div>`;
  const paint = () => $$(el, '.rd-steps li').forEach((li, i) => { li.classList.toggle('y', i < k); li.classList.toggle('now', i === k); if (i === k) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  const check = () => {
    if (over) return; let moved = false;
    while (k < o.steps.length) { let v = false; try { v = !!o.steps[k].c(L, X.api, last); } catch (e) { v = false; } if (!v) break; k++; moved = true; last = { line: '', out: '' }; }
    if (!moved) return; paint();
    if (k === o.steps.length) { over = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } else fb(el, true, `Étape ${k} validée. Suivante : ${o.steps[k].t}`);
  };
  const mount = $(el, '.rd-mount'), T = G.Uptime && G.Uptime.term;
  if (T && T.create) {
    const t = T.create({ E, L, name: o.on, banner: `${o.on} : même simulateur que les missions. Tape « enable » pour commencer.`, onCommand: (line, res) => { last = { line: String(line).trim(), out: (res && res.out) || '' }; t.flush && t.flush(); check(); }, onActivity: () => {} });
    mount.appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  } else { // repli hors de l'application
    const S = E.session(L, o.on); mount.innerHTML = '<pre></pre><input aria-label="Commande">'; const inp = $(mount, 'input');
    inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const r = E.exec(S, inp.value); last = { line: inp.value.trim(), out: r.out || '' }; $(mount, 'pre').textContent += E.prompt(S) + inp.value + '\n' + last.out + '\n'; inp.value = ''; check(); });
  }
  paint(); fb(el, true, 'Les étapes se cochent toutes seules. « ? » et Tab fonctionnent comme sur un vrai routeur.');
};

// ================================================================ 2. rdLine : trouver, dans une vraie sortie, la ligne qui trahit
// opts.rounds = [{ q, cmd, out: 'texte', a: n° de ligne (0…) ou [n°, …], w }]
W.rdLine = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const lines = r.out.split('\n'), good = [].concat(r.a);
  b.innerHTML = `<div class="rd-g"><p>${r.q}</p><div class="rd-out" role="group" aria-label="Sortie de commande"><div class="rd-cmd">${esc(r.cmd)}</div>${lines.map((l, i) => l.trim() ? `<button type="button" data-i="${i}">${esc(l)}</button>` : '<span>&nbsp;</span>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i; $$(b, '[data-i]').forEach(x => { if (good.includes(+x.dataset.i)) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); lockAnd(b, good.includes(i), r.w, done); });
}, solve, 'Clique sur la ligne de la sortie qui répond à la question.');

// ================================================================ 3. rdDuel : qui entre dans la table de routage ?
// chaque candidate : [source affichée, détail, distance, métrique] ; la gagnante se calcule (distance, puis métrique)
const AD = { C: 0, S: 1, 'B ext': 20, D: 90, O: 110, 'D EX': 170, 'B int': 200 };
W.rdDuel = (el, o = {}, solve = () => {}) => rounds(el, [
  { p: '10.41.10.0/24', l: [['EIGRP interne', 'par va-core, métrique 3072', AD.D, 3072], ['OSPF, O E2', 'par si-stade, métrique 10', AD.O, 10], ['Statique', 'configurée avec 200 en fin de ligne', 200, 0]], w: 'EIGRP interne : 90. La métrique 10 d\'OSPF est plus petite que 3072, mais on ne compare jamais les métriques de deux protocoles : ce serait comparer des kilomètres et des euros.' },
  { p: '10.50.10.0/24', l: [['EIGRP externe', 'D EX, par va-core, à un saut', AD['D EX'], 26112], ['OSPF, O E2', 'par si-core, à trois sauts', AD.O, 20], ['iBGP', 'apprise de si-core', AD['B int'], 0]], w: 'Le piège du cours : une route <b>externe</b> d\'EIGRP vaut 170, pas 90. OSPF, à 110, passe devant, même quand son chemin fait le tour du quartier.' },
  { p: '198.51.100.0/24', l: [['eBGP', 'd\'Ondalis', AD['B ext'], 0], ['EIGRP interne', 'par va-core', AD.D, 3072], ['OSPF, O', 'intra-area, coût 2', AD.O, 2]], w: 'eBGP vaut 20, moins que tous les protocoles internes. C\'est voulu : la sortie directe vers un partenaire vaut mieux qu\'un détour interne.' },
  { p: '10.1.10.0/24', l: [['OSPF, O', 'par la fibre, coût 2', AD.O, 2], ['Statique « de secours »', 'par la radio, configurée avec 90', 90, 0], ['EIGRP externe', 'redistribuée', AD['D EX'], 3072]], w: 'Une statique à 90 bat OSPF : le secours est devenu titulaire. Une vraie flottante doit dépasser la distance de ce qu\'elle remplace, donc 111 ou plus ici.' },
  { p: '10.41.0.0/16', l: [['EIGRP, résumé local', 'la route Null0 du routeur qui résume', 5, 2816], ['EIGRP interne', 'le même /16, appris d\'un voisin', AD.D, 3072], ['OSPF, O E2', 'le même /16, revenu par le siège', AD.O, 20]], w: 'Le résumé que l\'on fabrique soi-même vaut 5 : il doit gagner chez soi, sinon sa route Null0 ne protégerait de rien. Chez les voisins, ce même résumé arrive en EIGRP interne, à 90.' },
], (b, r, done) => {
  const good = r.l.reduce((m, c, i) => c[2] < r.l[m][2] || (c[2] === r.l[m][2] && c[3] < r.l[m][3]) ? i : m, 0);
  b.innerHTML = `<div class="rd-g"><p class="rd-form">Trois sources proposent <b>${r.p}</b></p><div class="rd-duel">${r.l.map((c, i) => `<button type="button" class="rd-cand" data-i="${i}"><span>${c[0]}</span><small>${c[1]}</small><em>[${c[2]}/${c[3]}]</em></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i; $$(b, '[data-i]').forEach((x, j) => { if (j === good) x.classList.add('right'); else if (j === i) x.classList.add('wrong'); }); lockAnd(b, i === good, r.w, done); });
}, solve, 'Une seule entrera dans la table. Clique la gagnante ; les distances s\'affichent après ta réponse.');

// ================================================================ 4. rdPass : une route traverse une route-map
// tout est évalué par X.rmEval : { lists: { acl, pl }, rm, x: { p, l, tag, types } }
const E = s => X.ip4(s), acl = (...l) => l.map((t, i) => { const [act, ip, wc] = t.split(' '); return { seq: 10 * i + 10, act, ip: ip === 'any' ? 0 : E(ip), wc: ip === 'any' ? 0xFFFFFFFF : E(wc || '0.0.0.0') }; });
const pl = (...l) => l.map((t, i) => { const [act, q, ...r] = t.split(' '), z = X.parsePfx(q), g = w => { const j = r.indexOf(w); return j < 0 ? null : +r[j + 1]; }; return { seq: 5 * i + 5, act, p: z.p, l: z.l, ge: g('ge'), le: g('le') }; });
const seq = (act, m = {}, set = {}, txt = []) => ({ act, m, set, txt });
const ROUTES = o => ({ p: X.parsePfx(o.k).p, l: X.parsePfx(o.k).l, tag: o.tag || 0, types: [o.ty || 'internal'], metric: 0, src: 'eigrp 100' });
const PASS = [
  { k: '10.41.99.0/24', lists: 'ip prefix-list LABO permit 10.41.99.0/24', pl: { LABO: pl('permit 10.41.99.0/24') }, m: { 10: seq('deny', { pl: ['LABO'] }, {}, ['match ip address prefix-list LABO']), 20: seq('permit', {}, { metric: [200] }, ['set metric 200']) }, w: 'La liste dit « oui, ça correspond », la séquence dit <b>deny</b> : la route n\'est pas redistribuée. On s\'arrête à la première séquence qui correspond ; la 20 n\'est jamais lue.' },
  { k: '10.41.20.0/24', lists: 'access-list 10 deny 10.41.99.0 0.0.0.255\naccess-list 10 permit any', acl: { 10: acl('deny 10.41.99.0 0.0.0.255', 'permit any') }, m: { 10: seq('deny', { acl: ['10'] }, {}, ['match ip address 10']), 20: seq('permit', {}, {}, []) }, w: 'Le <i>permit any</i> de l\'ACL veut dire « correspond ». La séquence 10 attrape donc tout, sauf le labo, et <b>refuse</b>. Deux <i>deny</i> ne font pas un <i>permit</i> : la liste reconnaît, la séquence décide.' },
  { k: '10.41.20.0/24', lists: 'ip prefix-list SERVEUR permit 10.41.10.0/24', pl: { SERVEUR: pl('permit 10.41.10.0/24') }, m: { 10: seq('permit', { pl: ['SERVEUR'] }, { metric: [50] }, ['match ip address prefix-list SERVEUR', 'set metric 50']) }, w: 'Aucune séquence ne correspond : le <b>deny implicite</b> de la fin s\'applique. C\'est la faute la plus fréquente : on a traité le cas particulier, et oublié « tout le reste », <code>route-map … permit 20</code> vide.' },
  { k: '10.1.10.0/24', lists: 'ip prefix-list SIEGE permit 10.1.0.0/16', pl: { SIEGE: pl('permit 10.1.0.0/16') }, m: { 10: seq('permit', { pl: ['SIEGE'] }, {}, ['match ip address prefix-list SIEGE']), 20: seq('deny', {}, {}, []) }, w: 'Sans <code>ge</code> ni <code>le</code>, une prefix-list exige la longueur <b>exacte</b> : un /16. Le /24 tombe dans la séquence 20, qui refuse tout. Il fallait <code>10.1.0.0/16 le 24</code>.' },
  { k: '10.50.10.0/24', tag: 90, lists: 'ip prefix-list CLUB permit 10.50.0.0/16 le 24', pl: { CLUB: pl('permit 10.50.0.0/16 le 24') }, m: { 10: seq('deny', { pl: ['CLUB'], tag: [110] }, {}, ['match ip address prefix-list CLUB', 'match tag 110']), 20: seq('permit', {}, { tag: 110 }, ['set tag 110']) }, w: 'Deux lignes <code>match</code> de natures différentes : <b>ET</b>. Le préfixe correspond, le tag non (90, pas 110) : la séquence 10 passe son tour. La 20 accepte, et remplace l\'étiquette.' },
  { k: '10.50.10.0/24', tag: 110, lists: '(aucune liste)', m: { 10: seq('deny', { tag: [90, 110] }, {}, ['match tag 90 110']), 20: seq('permit', {}, {}, []) }, w: 'Plusieurs valeurs sur <b>une même</b> ligne : <b>OU</b>. 110 suffit, la séquence 10 correspond et refuse.' },
];
W.rdPass = (el, o = {}, solve = () => {}) => rounds(el, (o.only || PASS.map((_, i) => i)).map(i => PASS[i]), (b, r, done) => {
  const v = X.rmEval({ rm: { M: r.m }, acl: r.acl || {}, pl: r.pl || {} }, 'M', ROUTES(r)), good = v.seq ?? 0;
  b.innerHTML = `<div class="rd-g"><div class="rd-pass"><div class="rd-tick"><span>Route candidate</span><b>${r.k}</b><dl><dt>tag</dt><dd>${r.tag || 0}</dd><dt>source</dt><dd>EIGRP 100</dd></dl><pre>${esc(r.lists)}</pre></div><div class="rd-seqs" role="group" aria-label="Séquences de la route-map">${Object.entries(r.m).map(([s, e]) => `<button type="button" class="rd-seq" data-s="${s}">route-map M ${e.act} ${s}${e.txt.map(t => '\n ' + esc(t)).join('')}</button>`).join('')}<button type="button" class="rd-seq fin" data-s="0">Aucune : fin de la route-map</button></div></div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-s]'); if (!t || b.dataset.lock) return; const s = +t.dataset.s; $$(b, '[data-s]').forEach(x => { if (+x.dataset.s === good) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); lockAnd(b, s === good, `<b>${v.ok ? 'Redistribuée' : 'Non redistribuée'}.</b> ${r.w}`, done); });
}, solve, 'Quelle séquence décide du sort de cette route ? Lis de haut en bas, arrête-toi à la première qui correspond.');

// ================================================================ 5. rdLoop : la machine à boucles, sur le vrai simulateur
const TAGCMD = 'route-map VO deny 10\n match tag 110\nroute-map VO permit 20\n set tag 90\nroute-map VE deny 10\n match tag 90\nroute-map VE permit 20\n set tag 110\nrouter ospf 1\n redistribute eigrp 100 route-map VO\nrouter eigrp 100\n redistribute ospf 1 route-map VE';
function jonction(o) { // état du réseau de la mission 5 selon les réglages : { good: métrique de retour attirante, tags, alive }
  const spec = { ...X.LABS.find(l => l.id === 'enaredist-5'), after: null }, L = X.createLab(spec); L.quiet = true;
  const run = (rn, t) => { const S = X.session(L, rn); S.mode = 'conf'; t.split('\n').forEach(c => X.exec(S, c)); };
  if (!o.good) for (const b of ['bo-est', 'bo-ouest']) run(b, 'router eigrp 100\nredistribute ospf 1 metric 10000 1000 255 1 1500'); if (o.tags) for (const b of ['bo-est', 'bo-ouest']) run(b, TAGCMD); L.st.inj = {}; L.st.src = {}; X.compute(L);
  if (!o.alive) { L.R['va-club'].ifs['Gi0/0/1'].shut = true; X.compute(L); } return L;
}
const POS = { 'si-core': [90, 130, 'si-core'], 'bo-est': [270, 50, 'bo-est'], 'bo-ouest': [270, 210, 'bo-ouest'], 'va-core': [450, 130, 'va-core'], 'va-club': [610, 130, 'va-club'] };
const LNK = [['si-core', 'bo-est'], ['si-core', 'bo-ouest'], ['bo-est', 'va-core'], ['bo-ouest', 'va-core'], ['va-core', 'va-club']];
W.rdLoop = (el, o = {}, solve = () => {}) => {
  const s = { good: false, tags: false, alive: true }, seen = { loop: false, ghost: false, ok: false }; let timer = null, won = false;
  const sw = (k, a, b) => `<button type="button" class="rd-chip" data-k="${k}" data-a="${a}" data-b="${b}"></button>`;
  el.innerHTML = `<div class="game rd-g"><div class="rd-ctl">${sw('good', 'métrique vers EIGRP : attirante', 'métrique vers EIGRP : dissuasive')}${sw('tags', 'étiquettes : posées', 'étiquettes : aucune')}${sw('alive', 'réseau du club : branché', 'réseau du club : débranché')}</div><div class="rd-fig"><svg viewBox="0 0 680 262" role="img" aria-label="Trajet d'un paquet de si-core vers le club"></svg></div><p class="rd-form" aria-live="polite"></p><ul class="rd-goals"><li data-g="loop">Fabrique une boucle : le paquet ne sort plus du carré.</li><li data-g="ghost">Fabrique un fantôme : le club est débranché, et va-core garde sa route.</li><li data-g="ok">Débranche le club <b>sans</b> qu'aucune route ne lui survive, avec la même métrique attirante.</li></ul><div class="gfb"></div></div>`;
  const draw = () => {
    clearInterval(timer); $$(el, '[data-k]').forEach(b => { const v = s[b.dataset.k]; b.textContent = v ? b.dataset.a : b.dataset.b; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
    const L = jonction(s), A = X.api, w = X.walk(L, 'si-core', E('10.50.10.1'), null), path = ['si-core', ...w.hops.map(h => h.rn)], rt = A.route(L, 'va-core', '10.50.10.0/24'), hot = new Set(path.slice(1).map((n, i) => [path[i], n].sort().join()));
    $(el, 'svg').innerHTML = LNK.map(([a, b]) => { const on = hot.has([a, b].sort().join()); return `<path class="${on ? 'run' + (w.loop ? ' bad' : '') : 'ln'}${b === 'va-club' && !s.alive ? ' dead' : ''}" d="M${POS[a][0]} ${POS[a][1]}L${POS[b][0]} ${POS[b][1]}"/>`; }).join('') + Object.entries(POS).map(([k, [x, y, n]]) => { const e = A.route(L, k, '10.50.10.0/24'); return `<g class="rd-node"><rect x="${x - 56}" y="${y - 24}" width="112" height="48" rx="10"/><text x="${x}" y="${y - 2}">${n}</text><text x="${x}" y="${y + 15}" class="mo">${e ? e.code + (e.ad ? ` [${e.ad}]` : '') : 'pas de route'}</text></g>`; }).join('') + (path.length > 1 ? '<circle class="pk" r="8"/>' : '') + '<text x="90" y="248" class="sm">OSPF</text><text x="530" y="248" class="sm">EIGRP 100</text>';
    const c = $(el, '.pk'); if (c) { let i = 0; const go = () => { const [x, y] = POS[path[i % path.length]]; c.setAttribute('cx', x); c.setAttribute('cy', y - 30); i++; }; go(); if (!K.reduce()) timer = setInterval(() => { if (!el.isConnected) return clearInterval(timer); go(); }, 520); }
    $(el, '.rd-form').innerHTML = w.loop ? 'Trajet : <b>boucle</b>, abandonné après 30 sauts' : w.ok ? `Trajet : <b>${path.join(' → ')}</b>` : `si-core n'a <b>aucune route</b> vers le club${rt ? '' : ', va-core non plus'}`;
    if (w.loop && s.alive) seen.loop = true; if (!s.alive && rt && rt.code !== 'C') seen.ghost = true; if (!s.alive && s.good && s.tags && !rt) seen.ok = true; $$(el, '[data-g]').forEach(x => x.classList.toggle('y', seen[x.dataset.g]));
    if (seen.loop && seen.ghost && seen.ok && !won) { won = true; fb(el, true, '<b>Machine maîtrisée.</b> La boucle vient d\'une route qui rentre chez elle plus belle qu\'elle n\'en est sortie. Une fois la boucle fermée, elle se nourrit d\'elle-même : débrancher l\'origine ne suffit plus. L\'étiquette coupe le retour, donc les deux.'); solve(); }
    else if (!won) fb(el, true, w.loop ? 'Regarde les codes : qui croit que le club est du côté OSPF ?' : 'Entre crochets, la distance de la route retenue par chaque routeur.');
  };
  el.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t) return; s[t.dataset.k] = !s[t.dataset.k]; draw(); }); draw();
};

// ================================================================ 6. rdExt : E1 ou E2, quelle sortie ?
W.rdExt = (el, o = {}, solve = () => {}) => rounds(el, [
  { a: ['O E2', 20, 5], b: ['O E2', 20, 3], w: 'Deux E2 à 20 : égalité. Ce qui départage est le <i>forward metric</i>, le coût jusqu\'à l\'ASBR : 3 contre 5. La table, elle, affiche 20 dans les deux cas.' },
  { a: ['O E2', 20, 1], b: ['O E2', 10, 90], w: 'E2 : la métrique de départ d\'abord, et seulement elle. 10 bat 20, même si l\'ASBR est à 90. C\'est ainsi qu\'on impose une sortie… ou qu\'on la subit.' },
  { a: ['O E1', 100, 4], b: ['O E1', 90, 20], w: 'E1 additionne : 100 + 4 = 104 contre 90 + 20 = 110. Le chemin interne compte, chacun prend la sortie qui lui est la moins chère.' },
  { a: ['O E1', 500, 60], b: ['O E2', 1, 1], w: 'Le type passe avant la métrique : E1 est toujours préféré à E2, quels que soient les nombres. Deux jonctions qui n\'utilisent pas le même type n\'ont rien d\'un partage de charge.' },
], (b, r, done) => {
  const cost = x => x[0] === 'O E1' ? [1, x[1] + x[2], 0] : [2, x[1], x[2]], ca = cost(r.a), cb = cost(r.b), j = ca.findIndex((v, i) => v !== cb[i]), good = ca[j] < cb[j] ? 0 : 1, show = x => `[110/${cost(x)[1]}]`;
  b.innerHTML = `<div class="rd-g"><div class="rd-duel">${[r.a, r.b].map((x, i) => `<button type="button" class="rd-cand" data-i="${i}"><span><b>${['bo-est', 'bo-ouest'][i]}</b> annonce en <b>${x[0]}</b>, métrique de départ ${x[1]}</span><small>coût OSPF jusqu'à cette jonction : ${x[2]}</small><em>${show(x)}</em></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i; $$(b, '[data-i]').forEach((x, k) => { if (k === good) x.classList.add('right'); else if (k === i) x.classList.add('wrong'); }); lockAnd(b, i === good, r.w, done); });
}, solve, 'Un routeur du siège reçoit deux annonces du même réseau. Par quelle jonction sortira-t-il ?');

// ================================================================ 7. rdTag : poser les quatre étiquettes, puis allumer
const SL = [['o', 'eigrp → ospf', [['m', 'refuser le tag'], ['s', 'poser le tag']]], ['e', 'ospf → eigrp', [['m', 'refuser le tag'], ['s', 'poser le tag']]]];
W.rdTag = (el, o = {}, solve = () => {}) => {
  const v = { om: null, os: null, em: null, es: null }; let won = false;
  el.innerHTML = `<div class="game rd-g"><p>Convention à respecter : <b>90</b> marque une route née en EIGRP, <b>110</b> une route née en OSPF. Les deux jonctions recevront la même configuration.</p><div class="rd-slots">${SL.map(([k, t, l]) => `<div class="rd-slot"><h4>redistribute ${t}</h4>${l.map(([q, n]) => `<p><span>${n}</span><span class="rd-seg" role="group" aria-label="${t}, ${n}">${[90, 110].map(z => `<button type="button" data-v="${k + q}" data-z="${z}" aria-pressed="false">${z}</button>`).join('')}</span></p>`).join('')}</div>`).join('')}</div><button type="button" class="btn rd-go">Allumer les deux jonctions</button><div class="gfb"></div></div>`;
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-v]'); if (won) return; if (t) { v[t.dataset.v] = +t.dataset.z; $$(el, `[data-v="${t.dataset.v}"]`).forEach(x => { x.classList.toggle('on', x === t); x.setAttribute('aria-pressed', x === t); }); return; } if (!e.target.closest('.rd-go')) return;
    if (Object.values(v).includes(null)) { fb(el, false, 'Il reste un tag à choisir.'); return; }
    const spec = { ...X.LABS.find(l => l.id === 'enaredist-5'), after: null }, L = X.createLab(spec); L.quiet = true; for (const b of ['bo-est', 'bo-ouest']) { const S = X.session(L, b); S.mode = 'conf'; TAGCMD.replace(/VO deny 10\n match tag \d+/, `VO deny 10\n match tag ${v.om}`).replace(/VO permit 20\n set tag \d+/, `VO permit 20\n set tag ${v.os}`).replace(/VE deny 10\n match tag \d+/, `VE deny 10\n match tag ${v.em}`).replace(/VE permit 20\n set tag \d+/, `VE permit 20\n set tag ${v.es}`).split('\n').forEach(c => X.exec(S, c)); }
    L.st.inj = {}; L.st.src = {}; X.compute(L); const loop = X.walk(L, 'si-core', E('10.50.10.1'), null).loop, conv = v.os === 90 && v.es === 110;
    if (conv && v.om === 110 && v.em === 90) { won = true; fb(el, true, '<b>Plus rien ne revient.</b> À la sortie d\'EIGRP, on marque 90 ; à l\'entrée d\'EIGRP, on refuse 90. Et le miroir pour OSPF. Refuser et poser ne concernent jamais le même tag dans une même route-map.'); solve(); }
    else fb(el, false, loop ? '<b>Boucle vers le club.</b> Une route née en EIGRP est revenue en EIGRP. Quel tag portait-elle en sortant d\'OSPF, et l\'as-tu refusé ?' : !conv ? '<b>Convention non respectée.</b> 90 se pose sur ce qui <i>sort</i> d\'EIGRP, 110 sur ce qui <i>sort</i> d\'OSPF.' : '<b>Pas encore.</b> Une route-map refuse les routes nées dans son protocole d\'<b>arrivée</b> : ce sont elles qui rentrent chez elles.');
  }); fb(el, true, 'Quatre choix, puis allume : le simulateur configure les deux jonctions et envoie un paquet.');
};

// ================================================================ 8. rdMask : le résumé juste
W.rdMask = (el, o = {}, solve = () => {}) => rounds(el, [
  { n: [16, 17, 18, 19], w: '16 à 19 : quatre blocs alignés sur un multiple de 4, donc un <b>/22</b>. Aucun réseau inexistant n\'est promis.' },
  { n: [20, 21, 22, 24], w: '20 à 22, et 24 : le bloc commun commence à 16. Il faut un <b>/20</b>, qui promet aussi 16 à 19, 23 et 25 à 31. Un résumé, puis le 24 à part, serait plus honnête.' },
  { n: [8, 9, 10, 11, 12, 13], w: '8 à 13 tient dans 8 à 15 : un <b>/21</b>. Il promet 14 et 15, qui n\'existent pas : Null0 jettera ce qui les vise.' },
], (b, r, done) => {
  const need = l => { const b0 = r.n[0] >> (24 - l) << (24 - l); return r.n.every(x => x >= b0 && x < b0 + (1 << (24 - l))); }; let good = 24; while (!need(good)) good--;
  b.innerHTML = `<div class="rd-g"><p>Réseaux à résumer : <b>${r.n.map(x => `10.41.${x}.0/24`).join(', ')}</b></p><div class="rd-cells" aria-hidden="true">${Array.from({ length: 32 }, (_, i) => `<i data-c="${i}" class="${r.n.includes(i) ? 'net' : ''}">${i}</i>`).join('')}</div><div class="rd-key"><span>cadre bleu : réseau réel non couvert</span><span>vert : réel et couvert</span><span>ocre : promis, mais inexistant</span></div><label class="rd-rng">Masque <b class="rd-v"></b><input type="range" min="19" max="24" value="24" aria-label="Longueur du masque"></label><p class="rd-form" aria-live="polite"></p><button type="button" class="btn rd-ok">Résumer ainsi</button></div>`;
  const inp = $(b, 'input'), paint = () => { const l = +inp.value, sz = 1 << (24 - l), s0 = r.n[0] >> (24 - l) << (24 - l), cov = i => i >= s0 && i < s0 + sz; $(b, '.rd-v').textContent = '/' + l; $$(b, '[data-c]').forEach(c => c.classList.toggle('cov', cov(+c.dataset.c))); $(b, '.rd-form').innerHTML = `<b>10.41.${s0}.0 ${X.f4(X.l2m(l))}</b> · ${r.n.filter(cov).length} réseau(x) réels sur ${r.n.length}, ${sz - r.n.filter(cov).length} promis à tort`; };
  inp.addEventListener('input', paint); paint(); $(b, '.rd-ok').addEventListener('click', () => { if (b.dataset.lock) return; lockAnd(b, +inp.value === good, r.w, done); });
}, solve, 'Trouve le masque le plus long qui couvre tous les réseaux réels.');

// ================================================================ 9. rdCure : quel remède pour quelle maladie ?
const CURE = ['Étiquettes, dans les deux sens', 'distance ciblée sur l\'autre jonction', 'Métrique de départ, ou default-metric', 'Correction du résumé (Null0, étendue)'];
W.rdCure = (el, o = {}, solve = () => {}) => rounds(el, [
  { s: 'traceroute vers le club repasse sans fin par bo-est, va-core, bo-ouest et si-core.', a: 0, w: 'Quatre routeurs, deux protocoles : une route est revenue dans son protocole d\'origine. L\'étiquette la reconnaît et la refuse.' },
  { s: 'Tout répond, sans boucle, mais bo-ouest va au club par le siège alors que va-core est son voisin.', a: 1, w: 'Rien ne revient : c\'est le choix local de bo-ouest qui est mauvais, O E2 (110) contre D EX (170). Seule la distance change ce choix.' },
  { s: 'traceroute vers 10.41.77.1, une adresse inutilisée, alterne entre bo-est et va-core.', a: 3, w: 'Deux routeurs qui se renvoient une adresse <b>inexistante</b> : l\'un suit un résumé, l\'autre sa route par défaut. Il manque la route Null0.' },
  { s: 'Dans show ip eigrp topology de la jonction, aucune route venue d\'OSPF, alors que redistribute ospf 1 est bien là.', a: 2, w: 'EIGRP ne sait pas traduire un coût OSPF. Sans cinq valeurs de départ, il n\'injecte rien, et ne dit rien.' },
  { s: 'Un réseau démonté hier est encore dans toutes les tables, en D EX d\'un côté et en O E2 de l\'autre.', a: 0, w: 'Le fantôme : chaque jonction apprend la route de l\'autre. Coupe le retour, il s\'éteint en quelques secondes.' },
], (b, r, done) => {
  b.innerHTML = `<div class="rd-g"><p class="rd-form">${r.s}</p><div class="rd-opts">${CURE.map((t, j) => `<button type="button" class="opt" data-j="${j}">${t}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; const j = +t.dataset.j; $$(b, '[data-j]').forEach((x, i) => { if (i === r.a) x.classList.add('right'); else if (i === j) x.classList.add('wrong'); }); lockAnd(b, j === r.a, r.w, done); });
}, solve, 'Un symptôme, quatre remèdes. Lequel soigne la cause ?');
})(typeof window !== 'undefined' ? window : globalThis);

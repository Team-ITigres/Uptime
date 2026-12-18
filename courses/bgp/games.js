/* Uptime — cours BGP : mini-jeux propres au métier (path-vector, duel du meilleur chemin, prepending,
   ROA et maxLength, règles d'export valley-free). Chaque verdict est recalculé par une règle, jamais lu dans une liste figée. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT;
const { rounds, fb, shuffle, tween, esc } = K;
const $ = (r, s) => r.querySelector(s);

// ------------------------------------------------------------ islands : propage l'annonce d'AS en AS (path-vector)
W.islands = (el, o = {}, solve = () => {}) => {
  const N = { 65001: [90, 170, 'Aurora'], 64500: [240, 70, 'Opérateur 1'], 64510: [240, 270, 'Opérateur 2'], 64999: [420, 170, 'Transit'], 3215: [580, 70, 'Opérateur FR'], 15169: [580, 270, 'Cloud'] };
  const E = [[65001, 64500], [65001, 64510], [64500, 64999], [64510, 64999], [64999, 3215], [64999, 15169], [64500, 64510], [3215, 15169]];
  const got = { 65001: [] }; let loops = 0, sel = 65001, busy = false;
  el.innerHTML = `<div class="game isl"><svg viewBox="0 0 680 340" class="gsvg"></svg><div class="side"><h5>Annonce : 203.0.113.0/24</h5><p class="mut sm">Clique une île qui connaît la route, puis une île voisine pour lui transmettre l'annonce. Chaque AS ajoute <b>son numéro</b> devant l'AS_PATH.</p><ol class="tbl"></ol></div><div class="gfb"></div></div>`;
  const svg = $(el, 'svg');
  const nb = a => E.filter(e => e.includes(+a)).map(e => e[0] === +a ? e[1] : e[0]);
  const draw = () => {
    let s = '';
    // les liens s'arrêtent au bord des îles : le remplissage des ellipses est translucide
    const edge = (x, y, dx, dy) => { const k = 1 / Math.hypot(dx / 62, dy / 38); return [x + dx * k, y + dy * k]; };
    for (const [a, b] of E) { const [x1, y1] = N[a], [x2, y2] = N[b]; const [ax, ay] = edge(x1, y1, x2 - x1, y2 - y1), [bx, by] = edge(x2, y2, x1 - x2, y1 - y2); s += `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" class="e ${got[a] && got[b] ? 'used' : ''}"/>`; }
    for (const [a, [x, y, nm]] of Object.entries(N)) {
      const k = got[a], can = sel != null && nb(sel).includes(+a);
      s += `<g class="isle ${k ? 'on' : ''} ${+a === +sel ? 'cur' : ''} ${can ? 'can' : ''}" data-a="${a}" tabindex="0" role="button"><ellipse cx="${x}" cy="${y}" rx="62" ry="38"/><text x="${x}" y="${y - 6}" class="asn">AS ${a}</text><text x="${x}" y="${y + 10}" class="nm">${nm}</text>${k ? `<text x="${x}" y="${y + 56}" class="ap">${k.length ? k.join(' ') : '(origine)'}</text>` : ''}</g>`;
    }
    svg.innerHTML = s;
    $(el, '.tbl').innerHTML = Object.entries(got).filter(([a]) => +a !== 65001).map(([a, p]) => `<li><b>AS ${a}</b> : AS_PATH <code>${p.join(' ')}</code></li>`).join('') || '<li class="mut">Personne ne connaît encore Aurora.</li>';
  };
  svg.addEventListener('click', e => {
    const g = e.target.closest('.isle'); if (!g || busy) return; const a = +g.dataset.a;
    if (sel == null || !nb(sel).includes(a)) { if (got[a]) { sel = a; fb(el, true, `<b>AS ${a}</b> sélectionné. À qui transmet-il l'annonce ?`); } else fb(el, false, 'Cette île ne connaît pas encore la route : elle n\'a rien à transmettre.'); draw(); return; }
    const newPath = sel === 65001 ? [65001] : [sel, ...got[sel]];
    const [x1, y1] = N[sel], [x2, y2] = N[a]; busy = true;
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); dot.setAttribute('r', 9); dot.setAttribute('class', 'upd'); svg.appendChild(dot);
    tween(520, k => { dot.setAttribute('cx', x1 + (x2 - x1) * k); dot.setAttribute('cy', y1 + (y2 - y1) * k); }, () => {
      dot.remove(); busy = false;
      if (newPath.includes(a)) { loops++; fb(el, true, `<b>Boucle détectée !</b> AS ${a} trouve <b>son propre numéro</b> dans l'AS_PATH <code>${newPath.join(' ')}</code> : il rejette l'annonce. C'est ainsi que BGP évite les boucles entre AS.`); }
      else if (got[a] && got[a].length <= newPath.length) fb(el, true, `AS ${a} connaît déjà un chemin <b>plus court ou égal</b> (<code>${got[a].join(' ')}</code>) : il garde le sien.`);
      else { got[a] = newPath; fb(el, true, `AS ${a} apprend 203.0.113.0/24 avec l'AS_PATH <code>${newPath.join(' ')}</code>. Pour joindre Aurora, il passe par AS ${newPath[0]}.`); sel = a; }
      draw();
      if (Object.keys(got).length === Object.keys(N).length && loops) { fb(el, true, `<b>Tout Internet connaît Aurora</b>, et tu as vu une boucle rejetée. Remarque : chaque AS ne connaît que le <b>chemin d'AS</b>, jamais les routeurs à l'intérieur des autres AS.`); solve(); }
      else if (Object.keys(got).length === Object.keys(N).length) fb(el, true, 'Tout le monde connaît Aurora. Dernier défi : renvoie l\'annonce vers une île qui est <b>déjà dans</b> l\'AS_PATH, pour voir ce qui se passe.');
    });
  });
  draw(); fb(el, true, 'Aurora (AS 65001) est sélectionnée. Clique une île voisine.');
};

// ------------------------------------------------------------ duel : quel chemin gagne ?
const ROWS = [['w', 'Weight'], ['lp', 'Local-pref'], ['loc', 'Origine'], ['as', 'AS_PATH'], ['o', 'Origin'], ['med', 'MED'], ['t', 'Type'], ['rid', 'Router-ID voisin']];
W.duel = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const card = (p, j) => `<button type="button" class="dcard" data-j="${j}"><b class="dh">Chemin ${'AB'[j]}</b>${ROWS.filter(([k]) => p[k] != null || r.show?.includes(k)).map(([k, n]) => `<span class="drow ${k === r.k ? 'key' : ''}" data-k="${k}"><i>${n}</i><code>${esc(p[k] ?? '—')}</code></span>`).join('')}</button>`;
  b.innerHTML = `${r.p ? `<p class="pickq">${r.p}</p>` : ''}<div class="duel">${card(r.A, 0)}<span class="vs">VS</span>${card(r.B, 1)}</div>`;
  b.querySelectorAll('.drow.key').forEach(x => x.classList.remove('key'));
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); b.querySelectorAll(`.drow[data-k="${r.k}"]`).forEach(x => x.classList.add('key')); done(j === r.a, r.w); });
}, solve, o.intro || 'Quel chemin BGP choisit-il ? Clique le gagnant.');

// ------------------------------------------------------------ prepend : allonge le chemin jusqu'à faire basculer Internet
W.prepend = (el, o = {}, solve = () => {}) => {
  let n = 0;
  el.innerHTML = `<div class="game prep"><svg viewBox="0 0 680 270" class="gsvg"></svg><div class="side"><h5>Sur R2, vers l'Opérateur 2</h5><div class="pctl"><button type="button" class="btn ghost mn">−</button><b class="pn">0</b><button type="button" class="btn ghost pl">+</button></div><p class="mut sm">nombre de « 65001 » ajoutés</p><pre class="cfgx pc"></pre></div><div class="gfb"></div></div>`;
  const svg = $(el, 'svg');
  const draw = () => {
    const p1 = [64500, 65001], p2 = [64510, 65001, ...Array(n).fill(65001)];
    const win = p1.length < p2.length ? 1 : p1.length > p2.length ? 2 : 2; // égalité : départage par router-id → Opérateur 2
    const pth = (d, on) => `<path d="${d}" class="route ${on ? 'on' : ''}"/>`;
    svg.innerHTML = `${pth('M311,52 C220,60 150,110 132,184', win === 1)}${pth('M369,52 C460,60 530,110 548,184', win === 2)}
      <g class="node"><circle cx="340" cy="44" r="30"/><text x="340" y="49">Internet</text></g>
      <g class="node"><circle cx="130" cy="214" r="30"/><text x="130" y="219">Op. 1</text></g><g class="node"><circle cx="550" cy="214" r="30"/><text x="550" y="219">Op. 2</text></g>
      <text x="24" y="122" class="ap ${win === 1 ? 'win' : ''}">${p1.join(' ')}</text><text x="656" y="122" class="ap ${win === 2 ? 'win' : ''}" text-anchor="end">${p2.join(' ')}</text>
      <text x="340" y="262" class="lbl sm">Le trafic vers Aurora entre par l'Opérateur ${win}${p1.length === p2.length ? ' (égalité : départagé plus bas dans l\'algorithme)' : ''}</text>`;
    $(el, '.pn').textContent = n;
    $(el, '.pc').textContent = n ? `route-map TO-ISP2 permit 10\n set as-path prepend ${Array(n).fill(65001).join(' ')}` : '(aucun prepend)';
    if (win === 1 && n >= 1) { fb(el, true, n === 1 ? '<b>Basculé !</b> Un seul prepend suffit ici : 3 AS contre 2. En pratique on en met 2 ou 3, pour l\'emporter même sur des chemins un peu plus longs ailleurs sur Internet.' : `<b>Basculé.</b> ${n} prepends : ça marche, mais au-delà de 3 ça n'apporte plus grand-chose et ça pollue les tables.`); solve(); }
    else fb(el, true, 'Les deux chemins font la même longueur : c\'est un critère secondaire qui tranche, et il favorise l\'Opérateur 2. Allonge son chemin.');
  };
  $(el, '.pl').addEventListener('click', () => { if (n < 6) { n++; draw(); } });
  $(el, '.mn').addEventListener('click', () => { if (n > 0) { n--; draw(); } });
  draw();
};

// ------------------------------------------------------------ roa : publier le bon ROA (origine, maxLength) — RFC 6811, RFC 9319
// Le verdict de chaque annonce est recalculé par la règle de validation d'origine : couverte par le ROA, bonne origine, longueur ≤ maxLength.
const ROA_ANN = [
  { p: '203.0.113.0/24', o: 65001, path: '64500 65001', who: 'Aurora, annonce de tout le bloc', good: true },
  { p: '203.0.113.0/25', o: 65001, path: '64500 65001', who: 'Aurora, moitié basse (ingénierie de trafic vers l\'Opérateur 1)', good: true },
  { p: '203.0.113.128/25', o: 65001, path: '64510 65001', who: 'Aurora, moitié haute (vers l\'Opérateur 2)', good: true },
  { p: '203.0.113.128/26', o: 64666, path: '64999 64666', who: 'AS 64666 : détournement d\'un sous-préfixe', good: false },
  { p: '203.0.113.64/26', o: 65001, path: '64999 64666 65001', who: 'AS 64666 se fait passer pour Aurora (origine falsifiée)', good: false },
];
const roaState = (a, roa) => { const len = +a.p.split('/')[1]; return roa.as !== 0 && a.o === roa.as && len <= roa.max ? 'V' : 'I'; };
W.roa = (el, o = {}, solve = () => {}) => {
  const roa = { as: 64500, max: 24 }; let won = false;
  const ASS = [[65001, 'AS 65001 (Aurora)'], [64500, 'AS 64500 (Opérateur 1)'], [0, 'AS 0 (« ne jamais annoncer »)']];
  el.innerHTML = `<div class="game bg-roa"><div class="bg-roa-cfg"><h5>Ton ROA pour 203.0.113.0/24</h5>
    <div class="bg-roa-row"><span class="bg-lbl" id="bg-roa-as">AS d'origine autorisé</span><div class="bg-seg" role="group" aria-labelledby="bg-roa-as">${ASS.map(([v, t]) => `<button type="button" class="btn ghost sm" data-as="${v}" aria-pressed="false">${esc(t)}</button>`).join('')}</div></div>
    <div class="bg-roa-row"><span class="bg-lbl" id="bg-roa-ml">Longueur maximale (maxLength)</span><div class="bg-step" role="group" aria-labelledby="bg-roa-ml"><button type="button" class="btn ghost sm" data-ml="-1" aria-label="Diminuer maxLength">−</button><b class="bg-ml" aria-live="polite">/24</b><button type="button" class="btn ghost sm" data-ml="1" aria-label="Augmenter maxLength">+</button></div></div>
    <pre class="cfgx bg-roa-obj"></pre></div>
    <div class="bg-roa-ann"><h5>Ce que voient les opérateurs qui valident (ROV)</h5><table class="bg-tbl"><thead><tr><th scope="col">Préfixe</th><th scope="col">AS_PATH</th><th scope="col">Qui</th><th scope="col">État</th></tr></thead><tbody></tbody></table></div>
    <div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    el.querySelectorAll('[data-as]').forEach(b => { const on = +b.dataset.as === roa.as; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $(el, '.bg-ml').textContent = '/' + roa.max;
    $(el, '.bg-roa-obj').textContent = `Préfixe     203.0.113.0/24\nmaxLength   ${roa.max}\nOrigine     AS${roa.as}`;
    const st = ROA_ANN.map(a => roaState(a, roa));
    $(el, 'tbody').innerHTML = ROA_ANN.map((a, k) => { const ok = (st[k] === 'V') === a.good; return `<tr class="${ok ? 'bg-good' : 'bg-bad'}"><td><code>${a.p}</code></td><td><code>${a.path}</code></td><td>${esc(a.who)}</td><td><span class="bg-rv ${st[k]}">${st[k] === 'V' ? 'Valid' : 'Invalid'}</span></td></tr>`; }).join('');
    const legitKO = ROA_ANN.filter((a, k) => a.good && st[k] !== 'V'), badOK = ROA_ANN.filter((a, k) => !a.good && st[k] === 'V');
    if (!legitKO.length && !badOK.length) { fb(el, true, '<b>ROA minimal.</b> Les trois annonces d\'Aurora sont Valid, et les deux attaques Invalid, y compris la /26 dont l\'origine est falsifiée : elle dépasse le maxLength. C\'est la recommandation de la RFC 9319 : un maxLength égal aux longueurs réellement annoncées, ou un ROA par préfixe. Note qu\'une origine falsifiée sur une longueur autorisée resterait Valid : ROV ne vérifie que l\'origine, pas le chemin. C\'est le rôle d\'ASPA.'); if (!won) { won = true; solve(); } return; }
    if (roa.as === 0) fb(el, false, 'Un ROA pour l\'AS 0 dit « personne ne doit annoncer ce préfixe » : on le publie pour un bloc <b>non utilisé</b>. Ici, il rendrait Invalid toutes les annonces légitimes d\'Aurora.');
    else if (roa.as !== 65001) fb(el, false, `Le ROA autorise l'AS ${roa.as}, mais c'est Aurora (AS 65001) qui <b>origine</b> ses préfixes. L'opérateur qui transporte la route apparaît dans l'AS_PATH, pas en origine : les annonces d'Aurora deviennent Invalid.`);
    else if (legitKO.length) fb(el, false, `maxLength /${roa.max} : les /25 qu'Aurora annonce vraiment deviennent <b>Invalid</b>. Les opérateurs qui font du ROV les jetteront, et ton ingénierie de trafic tombe. Autorise au moins la longueur réellement annoncée.`);
    else fb(el, false, `maxLength /${roa.max} : la /26 « origine 65001 » injectée par le pirate est <b>Valid</b>, car l'origine affichée est la bonne et la longueur est autorisée. Plus le maxLength est large, plus un attaquant peut falsifier l'origine d'un sous-préfixe. N'autorise que ce que tu annonces.`);
  };
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-as]'), m = e.target.closest('[data-ml]');
    if (a) roa.as = +a.dataset.as; else if (m) roa.max = Math.min(28, Math.max(24, roa.max + +m.dataset.ml)); else return;
    draw();
  });
  draw();
};

// ------------------------------------------------------------ export : règles valley-free (Gao-Rexford), base des rôles BGP (RFC 9234) et d'ASPA
const REL = [['cli', 'un client', 'Billetterie du stade (AS 65010)'], ['pair', 'un pair', 'Cloud, en peering à l\'IXP (AS 64520)'], ['four', 'un fournisseur', 'Opérateur 1 ou 2 (transit)']];
const exportOK = (from, to) => from === 'cli' || to === 'cli';
const whyExport = (from, to) => from === 'cli' ? 'Une route de client se propage partout : le client paie pour être joint de tout Internet.'
  : to === 'cli' ? 'Tout ce que tu apprends se redonne à tes clients : ils paient pour joindre tout Internet à travers toi.'
  : from === 'four' && to === 'four' ? 'Relayer un fournisseur vers un autre fournisseur, c\'est offrir du transit gratuit entre deux opérateurs payants : la fuite de la mission 6 (RFC 7908, type 1).'
  : from === 'pair' && to === 'pair' ? 'Un pair échange ses propres routes et celles de ses clients, pas du transit vers un autre pair : sinon tu portes gratuitement le trafic entre deux tiers.'
  : 'Ni pair ni fournisseur ne paient pour passer par toi : leurs routes ne doivent aller qu\'à tes clients.';
W.export = (el, o = {}, solve = () => {}) => {
  const st = {}; REL.forEach(([f]) => REL.forEach(([t]) => { st[f + '|' + t] = false; })); let won = false, tries = 0;
  el.innerHTML = `<div class="game bg-exp"><p class="bg-exp-i">Pour chaque case, Aurora réannonce-t-elle une route <b>apprise de</b> (ligne) <b>vers</b> (colonne) ? Clique pour basculer, puis vérifie.</p>
    <div class="bg-exp-w"><table class="bg-tbl bg-mx"><thead><tr><th scope="col">Apprise de ↓ · annoncée à →</th>${REL.map(([, n, d]) => `<th scope="col">${esc(n)}<small>${esc(d)}</small></th>`).join('')}</tr></thead><tbody>${REL.map(([f, n, d]) => `<tr><th scope="row">${esc(n)}<small>${esc(d)}</small></th>${REL.map(([t]) => `<td><button type="button" class="bg-cell" data-k="${f}|${t}" aria-pressed="false"></button></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="bg-exp-a"><button type="button" class="btn go bg-chk">Vérifier la politique</button></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = (marks) => el.querySelectorAll('.bg-cell').forEach(b => { const k = b.dataset.k, on = st[k]; b.textContent = on ? 'annonce' : 'n\'annonce pas'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.classList.remove('ok', 'ko'); if (marks) b.classList.add(on === exportOK(...k.split('|')) ? 'ok' : 'ko'); });
  el.addEventListener('click', e => {
    const c = e.target.closest('.bg-cell');
    if (c) { st[c.dataset.k] = !st[c.dataset.k]; draw(false); return; }
    if (!e.target.closest('.bg-chk')) return;
    tries++; draw(true);
    const bad = Object.keys(st).filter(k => st[k] !== exportOK(...k.split('|')));
    if (!bad.length) { fb(el, true, '<b>Politique valley-free.</b> Les routes de clients vont partout ; celles des pairs et des fournisseurs ne vont qu\'aux clients. Un chemin d\'AS ne « remonte » donc jamais après être « descendu ». La RFC 9234 encode ces rôles dans l\'OPEN (customer, provider, peer…) et ajoute l\'attribut Only-to-Customer (OTC) pour bloquer les fuites automatiquement ; ASPA permet aux autres de vérifier ces relations.'); if (!won) { won = true; solve(); } return; }
    const k = bad[0], [f, t] = k.split('|'), nf = REL.find(x => x[0] === f)[1], nt = REL.find(x => x[0] === t)[1];
    fb(el, false, `${bad.length} case${bad.length > 1 ? 's' : ''} à revoir${tries > 1 ? '' : ' (en rouge)'}. Par exemple, route apprise d'${nf.replace(/^un /, 'un ')} vers ${nt} : <b>${exportOK(f, t) ? 'à annoncer' : 'à ne pas annoncer'}</b>. ${whyExport(f, t)}`);
  });
  draw(false);
};
// ------------------------------------------------------------ ibgp : maillage complet ou route reflector — qui apprend la route externe ?
// Propagation recalculée à chaque clic selon les règles de la RFC 4456 : appris en eBGP → tous les pairs iBGP ;
// appris en iBGP → personne, sauf sur un reflector (d'un client → tous ; d'un non-client → clients seulement).
const MESH = { R1: [120, 70], R2: [330, 40], R3: [520, 110], R4: [450, 250], R5: [190, 240] };
W.ibgp = (el, o = {}, solve = () => {}) => {
  const names = Object.keys(MESH); const sess = new Set(); const rr = new Set(); let sel = null, stage = 1, won = false;
  const key = (a, b) => [a, b].sort().join('|');
  el.innerHTML = `<div class="game bg-mesh"><svg viewBox="0 0 640 300" class="gsvg bg-mesh-svg" role="group" aria-label="Routeurs iBGP de l'AS 65001"></svg>
    <div class="bg-mesh-side"><h5 class="bg-mesh-t"></h5><p class="bg-mesh-i"></p><dl class="bg-mesh-k"><dt>Sessions iBGP</dt><dd class="bg-n">0</dd><dt>Connaissent la route de l'Opérateur 1</dt><dd class="bg-la">1 / 5</dd><dt>Connaissent la route de l'Opérateur 2</dt><dd class="bg-lb">1 / 5</dd></dl>
    <div class="bg-mesh-a"><button type="button" class="btn ghost sm bg-rr" disabled>Faire de ce routeur un reflector</button><button type="button" class="btn ghost sm bg-clr">Tout effacer</button></div></div>
    <div class="gfb" aria-live="polite"></div></div>`;
  const svg = $(el, 'svg');
  const learned = (src = 'R1') => {
    const got = new Map([[src, 'ebgp']]), q = [src];
    while (q.length) { const x = q.shift(), from = got.get(x);
      for (const y of names) { if (y === x || !sess.has(key(x, y)) || got.has(y)) continue;
        let ok = from === 'ebgp';
        if (!ok && rr.has(x)) { const fromClient = !rr.has(from); const toClient = !rr.has(y); ok = fromClient || toClient; }
        if (ok) { got.set(y, x); q.push(y); } } }
    return got;
  };
  const draw = () => {
    const gA = learned('R1'), gB = learned('R4'), got = new Map(names.filter(n => gA.has(n) && gB.has(n)).map(n => [n, 1])); let s = '';
    s += `<line x1="120" y1="70" x2="40" y2="20" class="bg-ext"/><text x="48" y="16" class="bg-mesh-lb">Opérateur 1</text><line x1="450" y1="250" x2="600" y2="286" class="bg-ext"/><text x="590" y="266" class="bg-mesh-lb">Opérateur 2</text>`;
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const a = names[i], b = names[j], on = sess.has(key(a, b)); if (!on) continue; const [x1, y1] = MESH[a], [x2, y2] = MESH[b]; const carry = [gA, gB].some(g => g.get(b) === a || g.get(a) === b); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="bg-ses ${carry ? 'carry' : ''}"/>`; }
    for (const n of names) { const [x, y] = MESH[n], k = got.has(n), half = !k && (gA.has(n) || gB.has(n)); s += `<g class="bg-node ${k ? 'on' : half ? 'half' : ''} ${sel === n ? 'sel' : ''} ${rr.has(n) ? 'rr' : ''}" data-n="${n}" tabindex="0" role="button" aria-pressed="${sel === n}" aria-label="${n}${rr.has(n) ? ', route reflector' : ''}${k ? ', connaît les deux routes' : half ? ', ne connaît qu\'une route' : ''}"><circle cx="${x}" cy="${y}" r="27"/><text x="${x}" y="${y + 5}">${n}</text>${rr.has(n) ? `<text x="${x}" y="${y + 44}" class="bg-mesh-lb">reflector</text>` : ''}</g>`; }
    svg.innerHTML = s;
    $(el, '.bg-n').textContent = sess.size; $(el, '.bg-la').textContent = `${gA.size} / ${names.length}`; $(el, '.bg-lb').textContent = `${gB.size} / ${names.length}`;
    const b = $(el, '.bg-rr'); b.disabled = !sel; b.textContent = sel && rr.has(sel) ? `${sel} redevient un routeur normal` : 'Faire de ce routeur un reflector';
    $(el, '.bg-mesh-t').textContent = stage === 1 ? 'Étape 1 : le maillage complet' : 'Étape 2 : quatre sessions seulement';
    $(el, '.bg-mesh-i').innerHTML = stage === 1 ? 'R1 et R4 ont chacun un opérateur. Clique deux routeurs pour créer ou supprimer une session iBGP, jusqu\'à ce que les cinq routeurs connaissent les deux routes externes.' : 'Même objectif avec <b>quatre sessions au plus</b>. Sélectionne un routeur, puis fais-en un route reflector.';
    return got;
  };
  const check = () => {
    const got = draw(), all = got.size === names.length, gA = learned('R1'), gB = learned('R4');
    if (stage === 1) {
      if (all && !rr.size) { stage = 2; fb(el, true, `Les cinq routeurs connaissent les deux routes avec ${sess.size} sessions : un maillage complet (5 × 4 / 2 = 10). Avec 50 routeurs, il en faudrait 1 225. Recommence avec quatre sessions.`); sess.clear(); sel = null; draw(); return; }
      if (!all && sess.size) { const miss = names.filter(n => !got.has(n)), w = gA.size < names.length ? 'R1' : 'R4'; fb(el, false, `${miss.join(', ')} ${miss.length > 1 ? 'n\'ont' : 'n\'a'} pas les deux routes : un routeur qui apprend une route en iBGP ne la relaie à aucun autre pair iBGP (split horizon). Sans reflector, chacun a besoin d'une session directe avec ${w}.`); }
      return;
    }
    if (all && sess.size <= 4) { fb(el, true, `<b>${sess.size} sessions suffisent.</b> Le reflector relaie à ses clients ce qu'il apprend, en ajoutant ORIGINATOR_ID et CLUSTER_LIST pour éviter les boucles. En production, on en met deux, pour qu'une panne ne coupe pas l'AS en deux.`); if (!won) { won = true; solve(); } return; }
    if (all) fb(el, false, `Tout le monde a la route, mais avec ${sess.size} sessions. Descends à quatre : une seule session par routeur, vers un reflector.`);
    else if (sess.size) fb(el, false, rr.size ? 'Un reflector ne relaie que les routes qu\'il reçoit lui-même : il lui faut une session avec R1 et une avec R4, les deux routeurs qui parlent aux opérateurs.' : 'Sans reflector, une route iBGP ne voyage qu\'un saut. Choisis un routeur et fais-en un reflector, relié à tous les autres.');
  };
  svg.addEventListener('click', e => {
    const g = e.target.closest('[data-n]'); if (!g) return; const n = g.dataset.n;
    if (!sel) { sel = n; draw(); return; }
    if (sel === n) { sel = null; draw(); return; }
    const k = key(sel, n); if (sess.has(k)) sess.delete(k); else sess.add(k); sel = null; check();
  });
  svg.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-n]')) { e.preventDefault(); e.target.closest('[data-n]').dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  $(el, '.bg-rr').addEventListener('click', () => { if (!sel) return; if (rr.has(sel)) rr.delete(sel); else rr.add(sel); check(); });
  $(el, '.bg-clr').addEventListener('click', () => { sess.clear(); rr.clear(); sel = null; fb(el, true, 'Table rase.'); draw(); });
  draw(); fb(el, true, 'R1 et R4 apprennent chacun des routes de leur opérateur. Les autres routeurs de l\'AS ne le savent pas encore.');
};

// ------------------------------------------------------------ aspath : écrire l'expression régulière d'AS_PATH (sémantique Cisco du « _ »)
const AP_ROWS = ['', '64500', '64500 64999', '64500 64999 3215', '64500 64999 15169', '64510', '64510 64999', '64510 64999 3215', '64510 65010', '64520', '64520 64999 15169', '64510 64510 64510 65020'];
const AP_ROUNDS = [
  { t: 'Les routes reçues <b>directement</b> de l\'Opérateur 1 (AS 64500), quelle que soit leur origine.', ref: '^64500_' },
  { t: 'Les routes <b>nées</b> dans l\'AS 64999, par quelque chemin que ce soit.', ref: '_64999$' },
  { t: 'Toutes les routes qui <b>traversent ou viennent de</b> l\'AS 64999.', ref: '_64999_' },
  { t: 'Les routes d\'<b>Aurora elle-même</b> (nées dans l\'AS local).', ref: '^$' },
  { t: 'Les routes de <b>clients directs</b> des voisins : exactement deux AS dans le chemin.', ref: '^[0-9]+_[0-9]+$' },
];
const apRe = s => new RegExp(s.replace(/_/g, '(?:^|$|[ ,{}()])'));
W.aspath = (el, o = {}, solve = () => {}) => {
  let k = 0, won = false;
  el.innerHTML = `<div class="game bg-ap"><p class="bg-ap-q" aria-live="polite"></p>
    <div class="bg-ap-in"><label for="bg-ap-re">ip as-path access-list 1 permit</label><input id="bg-ap-re" class="bg-ap-re" type="text" spellcheck="false" autocomplete="off" placeholder="expression régulière"><button type="button" class="btn go sm bg-ap-ok">Valider</button></div>
    <table class="bg-tbl bg-ap-t"><thead><tr><th scope="col">AS_PATH reçu sur R1</th><th scope="col">Correspond</th></tr></thead><tbody></tbody></table>
    <p class="bg-ap-help"><code>^</code> début, <code>$</code> fin, <code>_</code> séparateur (espace, début ou fin), <code>.</code> un caractère, <code>*</code> répétition, <code>[0-9]+</code> un nombre.</p><div class="gfb" aria-live="polite"></div></div>`;
  const inp = $(el, '.bg-ap-re');
  const cur = () => { try { return inp.value.trim() ? apRe(inp.value.trim()) : null; } catch (e) { return 'err'; } };
  const draw = () => {
    $(el, '.bg-ap-q').innerHTML = `Manche ${k + 1} / ${AP_ROUNDS.length} · ${AP_ROUNDS[k].t}`;
    const re = cur();
    $(el, 'tbody').innerHTML = AP_ROWS.map(p => { const m = re && re !== 'err' && re.test(p); return `<tr class="${m ? 'm' : ''}"><td><code>${p ? esc(p) : '(vide : route locale)'}</code></td><td>${m ? 'oui' : ''}</td></tr>`; }).join('');
    inp.classList.toggle('bad', re === 'err');
  };
  inp.addEventListener('input', draw);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $(el, '.bg-ap-ok').click(); } });
  $(el, '.bg-ap-ok').addEventListener('click', () => {
    const re = cur(); if (!re) { fb(el, false, 'Écris d\'abord une expression.'); return; } if (re === 'err') { fb(el, false, 'Expression invalide : vérifie les crochets et les parenthèses.'); return; }
    const ref = apRe(AP_ROUNDS[k].ref), extra = AP_ROWS.filter(p => re.test(p) && !ref.test(p)), miss = AP_ROWS.filter(p => !re.test(p) && ref.test(p));
    if (extra.length || miss.length) { fb(el, false, `${extra.length ? `En trop : <code>${esc(extra[0] || '(vide)')}</code>${extra.length > 1 ? ` et ${extra.length - 1} autre${extra.length > 2 ? 's' : ''}` : ''}. ` : ''}${miss.length ? `Manquant : <code>${esc(miss[0] || '(vide)')}</code>${miss.length > 1 ? ` et ${miss.length - 1} autre${miss.length > 2 ? 's' : ''}` : ''}.` : ''}`); return; }
    const sol = AP_ROUNDS[k].ref; k++;
    if (k < AP_ROUNDS.length) { fb(el, true, `Juste. Une réponse type : <code>${esc(sol)}</code>. Le même ensemble de routes peut s'écrire de plusieurs façons : c'est le résultat qui compte, vérifie-le avec <code>show ip bgp regexp</code>.`); inp.value = ''; draw(); inp.focus(); return; }
    fb(el, true, `<b>Cinq expressions justes.</b> Sur le routeur, teste toujours avant d'appliquer : <code>show ip bgp regexp ${esc(sol)}</code> montre exactement ce que la liste retiendra.`); inp.disabled = true; $(el, '.bg-ap-ok').disabled = true; if (!won) { won = true; solve(); }
  });
  draw();
};

// ------------------------------------------------------------ fsm : la machine à états d'une session (RFC 4271, § 8)
// L'état suivant est calculé par la table de transitions simplifiée, jamais lu dans une réponse figée.
const FSM_ST = ['Idle', 'Connect', 'Active', 'OpenSent', 'OpenConfirm', 'Established'];
const FSM_T = {
  Idle: { start: 'Connect' },
  Connect: { tcpOk: 'OpenSent', tcpFail: 'Active', notif: 'Idle' },
  Active: { tcpOk: 'OpenSent', retry: 'Connect', notif: 'Idle' },
  OpenSent: { openOk: 'OpenConfirm', openBad: 'Idle', hold: 'Idle', tcpFail: 'Active' },
  OpenConfirm: { ka: 'Established', notif: 'Idle', hold: 'Idle' },
  Established: { ka: 'Established', update: 'Established', hold: 'Idle', notif: 'Idle' },
};
const FSM_EV = { start: 'L\'administrateur configure le voisin (ManualStart)', tcpOk: 'La connexion TCP vers le port 179 aboutit', tcpFail: 'La connexion TCP échoue (pas de réponse, RST)', retry: 'Le temporisateur ConnectRetry expire', openOk: 'Un OPEN correct arrive : bon AS, router-id différent', openBad: 'Un OPEN arrive avec un mauvais AS : on envoie une NOTIFICATION 2/2', ka: 'Un KEEPALIVE arrive', update: 'Un UPDATE arrive avec trois routes', hold: 'Le hold time expire sans rien recevoir', notif: 'Une NOTIFICATION arrive du voisin' };
const FSM_SEQ = [
  ['start', 'tcpFail', 'retry', 'tcpOk', 'openOk', 'ka', 'update'],
  ['start', 'tcpOk', 'openBad', 'start', 'tcpOk', 'openOk', 'ka', 'hold'],
];
W.fsm = (el, o = {}, solve = () => {}) => {
  let sc = 0, i = 0, st = 'Idle', ok = 0, tot = 0, won = false;
  el.innerHTML = `<div class="game bg-fsm"><ol class="bg-fsm-st" aria-label="États de la session">${FSM_ST.map(s => `<li data-s="${s}">${s}</li>`).join('')}</ol>
    <div class="bg-fsm-ev"><p class="bg-fsm-n"></p><p class="bg-fsm-q" aria-live="polite"></p><div class="bg-fsm-b" role="group" aria-label="État suivant">${FSM_ST.map(s => `<button type="button" class="btn ghost sm" data-go="${s}">${s}</button>`).join('')}</div></div>
    <div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    el.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x.dataset.s === st));
    const ev = FSM_SEQ[sc][i];
    $(el, '.bg-fsm-n').textContent = `Scénario ${sc + 1} / ${FSM_SEQ.length} · événement ${i + 1} / ${FSM_SEQ[sc].length} · état actuel : ${st}`;
    $(el, '.bg-fsm-q').innerHTML = `<b>${esc(FSM_EV[ev])}.</b> Dans quel état passe la session ?`;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-go]'); if (!b || won) return;
    const ev = FSM_SEQ[sc][i], nx = FSM_T[st][ev] || st, good = b.dataset.go === nx; tot++; if (good) ok++;
    const why = ev === 'tcpFail' ? 'Pas de TCP : le routeur passe en Active et réessaie. « Active » signifie donc que la session N\'EST PAS montée.' : ev === 'retry' ? 'À l\'expiration de ConnectRetry, il retente une connexion : retour en Connect.' : ev === 'tcpOk' ? 'TCP établi : le routeur envoie son OPEN et attend celui du voisin, en OpenSent.' : ev === 'openOk' ? 'OPEN accepté : il répond par un KEEPALIVE et passe en OpenConfirm.' : ev === 'openBad' ? 'Erreur dans l\'OPEN : NOTIFICATION, fermeture, retour en Idle.' : ev === 'ka' && st === 'OpenConfirm' ? 'Le KEEPALIVE confirme l\'OPEN : Established, les UPDATE peuvent circuler.' : ev === 'ka' || ev === 'update' ? 'En Established, KEEPALIVE et UPDATE entretiennent la session sans changer d\'état.' : ev === 'hold' ? 'Hold time expiré : NOTIFICATION 4/0 envoyée, la session retombe en Idle.' : ev === 'notif' ? 'Toute NOTIFICATION ferme la session : Idle.' : 'L\'administrateur démarre la session : Connect.';
    fb(el, good, `${good ? 'Exact' : `Non : ${esc(nx)}`}. ${why}`);
    st = nx; i++;
    if (i >= FSM_SEQ[sc].length) { sc++; i = 0; st = 'Idle'; if (sc >= FSM_SEQ.length) { won = true; el.querySelectorAll('[data-go]').forEach(x => { x.disabled = true; }); fb(el, true, `<b>${ok} bonnes réponses sur ${tot}.</b> Retiens les deux pièges : « Active » veut dire « pas de TCP », et une session Established qui retombe en Idle a toujours une NOTIFICATION ou un hold time expiré dans le journal.`); solve(); return; } }
    draw();
  });
  draw();
};

})(typeof window !== 'undefined' ? window : globalThis);

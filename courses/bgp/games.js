/* Mini-jeux du parcours BGP */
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
})(window);

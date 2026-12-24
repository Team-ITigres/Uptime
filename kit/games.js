/* Mini-jeux des scènes. Chaque jeu : (el, opts, solve) ; solve() quand l'objectif est atteint. */
(function (G) {
'use strict';
const W = G.WIDGETS, RT = G.ROUTER_SVG;
const $ = (r, s) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const tween = (d, f, done) => { if (reduce()) { f(1); done && done(); return; } const t0 = performance.now(); const st = t => { const k = Math.min(1, (t - t0) / d); f(k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2); if (k < 1) requestAnimationFrame(st); else done && done(); }; requestAnimationFrame(st); };
const fb = (el, ok, html) => { const f = $(el, '.gfb'); if (!f) return; f.className = 'gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = html; };

// ------------------------------------------------------------------ hop
W.hop = (el, o = {}, solve = () => {}) => {
  const N = { R1: [110, 160], R2: [250, 70], R3: [250, 250], R4: [420, 70], R5: [420, 250], R6: [560, 160] };
  const E = [['R1', 'R2'], ['R1', 'R3'], ['R2', 'R3'], ['R2', 'R4'], ['R3', 'R5'], ['R4', 'R5'], ['R4', 'R6'], ['R5', 'R6']];
  const broken = o.broken ? o.broken.slice().sort().join() : null;
  const isB = (a, b) => broken && [a, b].sort().join() === broken;
  let cur = o.broken ? 'R3' : 'R1', path = [cur], moving = false, done = false;
  const nb = n => E.filter(e => e.includes(n)).map(e => e[0] === n ? e[1] : e[0]).filter(m => !isB(n, m));
  el.innerHTML = `<div class="game hop"><svg viewBox="0 0 680 320" class="gsvg"></svg><div class="side"><h5>Ta table de routage</h5><ol class="tbl"></ol></div><div class="gfb"></div></div>`;
  const svg = $(el, 'svg');
  const draw = () => {
    let s = `<g class="pc"><rect x="6" y="140" width="56" height="40" rx="8"/><text x="34" y="200">Alice</text></g><line x1="62" y1="160" x2="88" y2="160" class="e"/><g class="pc"><rect x="618" y="140" width="56" height="40" rx="8"/><text x="646" y="200">Serveur</text></g><line x1="582" y1="160" x2="618" y2="160" class="e"/>`;
    for (const [a, b] of E) { const [x1, y1] = N[a], [x2, y2] = N[b]; const inP = path.some((p, i) => i && [path[i - 1], p].sort().join() === [a, b].sort().join()); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="e ${isB(a, b) ? 'broken' : ''} ${inP ? 'used' : ''}"/>`; if (isB(a, b)) s += `<text x="${(x1 + x2) / 2 + 14}" y="${(y1 + y2) / 2}" class="bx">✕</text>`; }
    const can = done ? [] : nb(cur);
    for (const [n, [x, y]] of Object.entries(N)) s += `<g class="nd ${can.includes(n) ? 'can' : ''} ${n === cur ? 'cur' : ''}" data-n="${n}" ${can.includes(n) ? 'tabindex="0" role="button"' : ''}><circle cx="${x}" cy="${y}" r="38" class="halo"/>${RT(x, y, 24, n === cur ? 'dr' : '')}<text x="${x}" y="${y + 46}" class="lbl">${n}</text></g>`;
    const [px, py] = N[cur];
    s += `<g class="pkt2" transform="translate(${px},${py - 34})"><rect x="-26" y="-12" width="52" height="24" rx="12"/><text y="5">paquet</text></g>`;
    svg.innerHTML = s;
    $(el, '.tbl').innerHTML = path.slice(0, -1).map((p, i) => `<li><b>${p}</b> → 10.6.0.0/24 via <b>${path[i + 1]}</b></li>`).join('') || '<li class="mut">vide</li>';
  };
  const go = n => {
    if (moving || done || !nb(cur).includes(n)) return; moving = true;
    const [x1, y1] = N[cur], [x2, y2] = N[n]; const g = $(svg, '.pkt2');
    tween(600, k => g.setAttribute('transform', `translate(${x1 + (x2 - x1) * k},${y1 - 34 + (y2 - y1) * k})`), () => {
      cur = n; path.push(n); moving = false;
      if (n === 'R6') { done = true; const h = path.length - 1; fb(el, true, `<b>Livré !</b> ${h} saut${h > 1 ? 's' : ''}. ${o.broken ? 'Tu as contourné la panne — mais toi, tu as vu la carte. Un routeur avec des routes statiques, lui, est aveugle.' : (h === 3 ? 'Chemin optimal.' : 'Il existait un chemin en 3 sauts.')}`); solve(); }
      else fb(el, true, `Le paquet est sur <b>${n}</b>. Choisis le prochain saut.`);
      draw();
    });
  };
  svg.addEventListener('click', e => { const g = e.target.closest('.nd.can'); if (g) go(g.dataset.n); });
  svg.addEventListener('keydown', e => { const g = e.target.closest('.nd.can'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(g.dataset.n); } });
  draw(); fb(el, true, o.broken ? 'Le paquet est sur <b>R3</b> : sa route statique pointe vers R5, mais le lien est mort. Trouve un détour.' : 'Le paquet est sur <b>R1</b>. Les routeurs lumineux sont les voisins possibles.');
};

// ------------------------------------------------------------------ flood
W.flood = (el, o = {}, solve = () => {}) => {
  const N = { R1: [90, 90], R2: [260, 60], R3: [430, 90], R4: [110, 250], R5: [290, 230], R6: [460, 250] };
  const E = [['R1', 'R2'], ['R2', 'R3'], ['R1', 'R4'], ['R2', 'R5'], ['R4', 'R5'], ['R5', 'R6'], ['R3', 'R6']];
  const K = Object.keys(N); const COL = ['#e5484d', '#7c5cff', '#00a862', '#e09400', '#2f80ed', '#d6409f'];
  const has = Object.fromEntries(K.map(k => [k, new Set([k])])); const fl = new Set(); let busy = false;
  const nb = n => E.filter(e => e.includes(n)).map(e => e[0] === n ? e[1] : e[0]);
  el.innerHTML = `<div class="game flood"><svg viewBox="0 0 560 320" class="gsvg"></svg><div class="side"><div class="lsacard sm"></div><p class="cnt"></p></div><div class="gfb"></div></div>`;
  const svg = $(el, 'svg');
  const draw = (hot = new Set()) => {
    let s = E.map(([a, b]) => `<line x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[b][0]}" y2="${N[b][1]}" class="e ${hot.has([a, b].sort().join()) ? 'hot' : ''}"/>`).join('');
    for (const k of K) { const [x, y] = N[k]; s += `<g class="nd ${fl.has(k) ? 'done' : 'can'}" data-n="${k}" tabindex="0" role="button"><circle cx="${x}" cy="${y}" r="36" class="halo"/>${RT(x, y, 22)}<text x="${x}" y="${y + 40}" class="lbl">${k}</text>${K.map((q, i) => `<circle cx="${x - 25 + i * 10}" cy="${y + 54}" r="4" class="${has[k].has(q) ? '' : 'faint'}" fill="${has[k].has(q) ? COL[i] : 'currentColor'}"/>`).join('')}</g>`; }
    svg.innerHTML = s;
    const tot = K.reduce((a, k) => a + has[k].size, 0); $(el, '.cnt').innerHTML = `Fiches connues : <b>${tot} / 36</b><br><span class="mut">Chaque point coloré sous un routeur = une fiche dans sa LSDB.</span>`;
  };
  const card = k => { const i = K.indexOf(k); $(el, '.lsacard').innerHTML = `<b style="color:${COL[i]}">LSA de ${k}</b>${nb(k).map(n => `<span>Lien vers ${n} — coût ${1 + (k.charCodeAt(1) + n.charCodeAt(1)) % 3 * 4}</span>`).join('')}`; };
  const flood = k => {
    if (busy || fl.has(k)) return; busy = true; fl.add(k); card(k);
    let front = [k]; const seen = new Set([k]);
    const step = () => {
      const nxt = [], hot = new Set();
      for (const f of front) for (const n of nb(f)) if (!seen.has(n)) { seen.add(n); nxt.push(n); hot.add([f, n].sort().join()); has[n].add(k); }
      draw(hot);
      if (nxt.length) { front = nxt; setTimeout(step, reduce() ? 50 : 520); }
      else { busy = false; draw(); if (fl.size === K.length) { fb(el, true, '<b>Toutes les LSDB sont identiques.</b> Chaque routeur possède la carte complète : il peut maintenant calculer seul.'); solve(); } else fb(el, true, `Le LSA de ${k} a atteint tout le monde, de proche en proche. Encore ${K.length - fl.size} routeur(s).`); }
    };
    setTimeout(step, 150);
  };
  svg.addEventListener('click', e => { const g = e.target.closest('.nd'); if (g) flood(g.dataset.n); });
  svg.addEventListener('keydown', e => { const g = e.target.closest('.nd'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flood(g.dataset.n); } });
  draw(); card('R1'); fb(el, true, 'Au départ, chaque routeur ne connaît que sa propre fiche.');
};

// ------------------------------------------------------------------ rounds helper
function rounds(el, R, render, solve, intro) {
  let i = 0, score = 0;
  el.innerHTML = `<div class="game rounds"><div class="rhead"><span class="rn"></span><span class="rs"></span></div><div class="rbody"></div><div class="gfb"></div><div class="rnext"><button type="button" class="btn" hidden>Manche suivante</button></div></div>`;
  const nextB = $(el, '.rnext button');
  const show = () => { $(el, '.rn').textContent = `Manche ${i + 1} / ${R.length}`; $(el, '.rs').textContent = `${score} réussie${score > 1 ? 's' : ''}`; nextB.hidden = true; fb(el, true, intro || ''); const body = document.createElement('div'); body.className = 'rbody'; $(el, '.rbody').replaceWith(body); render(body, R[i], (ok, why) => { if (ok) score++; $(el, '.rs').textContent = `${score} réussie${score > 1 ? 's' : ''}`; fb(el, ok, (ok ? '<b>Exact.</b> ' : '<b>Non.</b> ') + why); if (i < R.length - 1) { nextB.hidden = false; nextB.focus({ preventScroll: true }); } else { fb(el, true, (ok ? '<b>Exact.</b> ' : '<b>Non.</b> ') + why + `<br><b>Score : ${score} / ${R.length}.</b>`); solve(score / R.length); } }); };
  nextB.addEventListener('click', () => { if (i >= R.length - 1) return; i++; show(); }); // clic en trop après la dernière manche : rien
  show();
}
W.rid = (el, o, solve) => rounds(el, [
  { n: 'R1', it: [['Gi0/0', '203.0.113.1'], ['Gi0/1', '192.168.1.1'], ['Lo0', '10.0.0.1']], a: 2, w: 'Une loopback active passe avant toute interface physique, même plus haute.' },
  { n: 'R2', it: [['Gi0/0', '10.1.1.1'], ['Gi0/1', '172.16.0.1'], ['Gi0/2', '172.16.0.9 (shutdown)']], a: 1, w: 'Pas de loopback : la plus haute interface <b>active</b>. Gi0/2 est éteinte, elle ne compte pas.' },
  { n: 'R3', it: [['router-id', '3.3.3.3'], ['Lo0', '10.255.255.1'], ['Gi0/0', '192.168.50.1']], a: 0, w: 'La commande router-id passe avant tout le reste.' },
  { n: 'R4', it: [['Lo0', '10.0.0.4'], ['Lo1', '10.0.0.40'], ['Gi0/0', '172.31.0.4']], a: 1, w: 'Entre deux loopbacks, la plus haute adresse : 10.0.0.40.' },
], (b, r, done) => {
  b.innerHTML = `<div class="rcard"><div class="rtitle"><b>${r.n}</b><span>Configuration</span></div>${r.it.map((x, j) => `<button type="button" class="opt mono" data-j="${j}"><span>${esc(x[0])}</span><b>${esc(x[1])}</b></button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.a, r.w); }, { once: false });
}, solve, 'Clique sur la valeur qui deviendra le router-ID.');

W.wild = (el, o, solve) => rounds(el, [
  { ip: '10.0.12.1', n: '10.0.12.0 0.0.0.255', a: 1, w: 'Wildcard 0.0.0.255 : les trois premiers octets doivent être égaux. 10.0.12 = 10.0.12.' },
  { ip: '10.0.13.1', n: '10.0.12.0 0.0.0.255', a: 0, w: 'Le troisième octet diffère : 13 contre 12.' },
  { ip: '1.1.1.1', n: '1.1.1.1 0.0.0.0', a: 1, w: 'Wildcard 0.0.0.0 : l\'adresse exacte. Parfait pour une loopback.' },
  { ip: '172.16.5.1', n: '172.16.0.0 0.0.255.255', a: 1, w: 'Seuls les deux premiers octets comptent : 172.16.' },
  { ip: '192.168.1.130', n: '192.168.1.0 0.0.0.127', a: 0, w: '0.0.0.127 = masque /25 : couvre .0 à .127. 130 est au-delà.' },
  { ip: '10.200.3.3', n: '10.0.0.0 0.255.255.255', a: 1, w: 'Seul le premier octet compte : 10.' },
], (b, r, done) => {
  b.innerHTML = `<div class="wildq"><div class="term-sm"><span class="pp">interface</span> Gi0/0<br>&nbsp;ip address <b>${r.ip}</b></div><div class="term-sm"><span class="pp">router ospf 1</span><br>&nbsp;network <b>${r.n}</b> area 0</div></div><div class="yn"><button type="button" class="opt" data-j="1">OSPF s'active</button><button type="button" class="opt" data-j="0">Pas activé</button></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; if (+x.dataset.j === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(j === r.a, r.w); });
}, solve);

W.mismatch = (el, o, solve) => rounds(el, [
  { f: [['Router-ID', '1.1.1.1', '2.2.2.2'], ['Adresse', '10.0.12.1/24', '10.0.12.2/24'], ['Area', '0', '0'], ['Hello / Dead', '10 / 40', '5 / 20'], ['Authentification', 'aucune', 'aucune']], a: 3, w: 'Les timers Hello et Dead doivent être identiques.' },
  { f: [['Router-ID', '1.1.1.1', '2.2.2.2'], ['Adresse', '10.0.12.1/24', '10.0.12.2/24'], ['Area', '0', '1'], ['Hello / Dead', '10 / 40', '10 / 40'], ['Authentification', 'aucune', 'aucune']], a: 2, w: 'Areas différentes sur le même lien : IOS journalise « mismatched area ID ».' },
  { f: [['Router-ID', '1.1.1.1', '2.2.2.2'], ['Adresse', '10.0.12.1/24', '10.0.12.2/25'], ['Area', '0', '0'], ['Hello / Dead', '10 / 40', '10 / 40'], ['Authentification', 'aucune', 'aucune']], a: 1, w: 'Même sous-réseau, mais masques différents (/24 et /25) : refusé sur Ethernet.' },
  { f: [['Router-ID', '1.1.1.1', '1.1.1.1'], ['Adresse', '10.0.12.1/24', '10.0.12.2/24'], ['Area', '0', '0'], ['Hello / Dead', '10 / 40', '10 / 40'], ['Authentification', 'MD5', 'MD5']], a: 0, w: 'Ici, c\'est l\'égalité le problème : deux router-ID identiques (DUP_RTRID).' },
], (b, r, done) => {
  b.innerHTML = `<div class="mm"><div class="mmh"><span></span><b>R1</b><b>R2</b></div>${r.f.map((x, j) => `<button type="button" class="mmr" data-j="${j}"><span>${x[0]}</span><code>${x[1]}</code><code>${x[2]}</code></button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.a, r.w); });
}, solve, 'Clique sur la ligne qui empêche le voisinage.');

// ------------------------------------------------------------------ dead timer
W.dead = (el, o = {}, solve = () => {}) => {
  el.innerHTML = `<div class="game dead"><svg viewBox="0 0 600 200" class="gsvg"><line x1="150" y1="90" x2="450" y2="90" class="e live"/>${RT(120, 90, 26)}${RT(480, 90, 26)}<text x="120" y="140" class="lbl">R1</text><text x="480" y="140" class="lbl">R2</text><circle r="9" class="hb" cx="450" cy="90" opacity="0"/><text x="300" y="60" class="hbt" opacity="0">Hello</text></svg>
  <div class="deadc"><div><span>Dead timer de R2, vu par R1</span><b class="dv">40 s</b><i class="dbar"><i></i></i></div><div><span>État du voisin</span><b class="st full">FULL</b></div><button type="button" class="btn cut">Couper le câble</button></div><pre class="dlog"></pre><div class="gfb"></div></div>`;
  let dead = 40, cut = false, last = performance.now(), sinceHello = 0, down = false;
  const hb = $(el, '.hb'), ht = $(el, '.hbt');
  const pulse = () => { if (reduce()) return; tween(700, k => { hb.setAttribute('cx', 450 - 300 * k); hb.setAttribute('opacity', 1 - k * .3); ht.setAttribute('opacity', 1 - k); }, () => hb.setAttribute('opacity', 0)); };
  const loop = (t) => {
    if (!el.isConnected) return;
    const dt = (t - last) / 1000 * 10; last = t; // 1 s réelle = 10 s simulées
    if (!down) {
      dead = Math.max(0, dead - dt); sinceHello += dt;
      if (!cut && sinceHello >= 10) { sinceHello = 0; dead = 40; pulse(); }
      if (dead <= 0) { down = true; $(el, '.st').textContent = 'DOWN'; $(el, '.st').className = 'st down'; $(el, '.e').classList.remove('live'); $(el, '.dlog').textContent = '%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on GigabitEthernet0/0 from FULL to DOWN,\n  Neighbor Down: Dead timer expired'; fb(el, true, '<b>40 secondes sans Hello : voisin déclaré mort.</b> R1 retire les routes apprises via R2 et relance son calcul.'); $(el, '.cut').textContent = 'Rebrancher'; solve(); }
    }
    $(el, '.dv').textContent = Math.ceil(dead) + ' s'; $(el, '.dbar i').style.width = (dead / 40 * 100) + '%';
    requestAnimationFrame(loop);
  };
  $(el, '.cut').addEventListener('click', e => {
    if (down || cut) { cut = false; down = false; dead = 40; sinceHello = 10; $(el, '.st').textContent = 'FULL'; $(el, '.st').className = 'st full'; $(el, '.e').classList.add('live'); $(el, '.dlog').textContent = '%OSPF-5-ADJCHG: Process 1, Nbr 2.2.2.2 on GigabitEthernet0/0 from LOADING to FULL, Loading Done'; e.target.textContent = 'Couper le câble'; fb(el, true, 'Câble rebranché : nouveaux Hello, nouvelle adjacence.'); return; }
    cut = true; $(el, '.e').classList.remove('live'); e.target.textContent = 'Câble coupé…'; fb(el, true, 'Plus aucun Hello n\'arrive. Le compteur descend…');
  });
  fb(el, true, 'Un Hello toutes les 10 s remet le compteur à 40 s. (Ici, le temps est accéléré ×10.)');
  requestAnimationFrame(loop);
};

// ------------------------------------------------------------------ mesh
W.mesh = (el, o = {}, solve = () => {}) => {
  let n = 4, dr = false, usedDr = false;
  el.innerHTML = `<div class="game mesh"><svg viewBox="0 0 420 340" class="gsvg"></svg><div class="side"><label class="wl">Routeurs sur le switch : <b class="nv">4</b><input type="range" min="2" max="12" value="4"></label><button type="button" class="btn ghost tog">Élire un DR et un BDR</button><div class="big"><b class="adj">6</b><span>adjacences FULL</span></div><p class="mut fx"></p></div><div class="gfb"></div></div>`;
  const draw = () => {
    const P = Array.from({ length: n }, (_, i) => [210 + 130 * Math.cos(i / n * 2 * Math.PI - Math.PI / 2), 170 + 130 * Math.sin(i / n * 2 * Math.PI - Math.PI / 2)]);
    let s = '', c = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const on = !dr || i < 2 || j < 2; if (!on) continue; c++; s += `<line x1="${P[i][0]}" y1="${P[i][1]}" x2="${P[j][0]}" y2="${P[j][1]}" class="e ${dr && (i < 2 || j < 2) ? 'hot' : ''}"/>`; }
    s += P.map(([x, y], i) => RT(x, y, 15, dr && i === 0 ? 'dr' : dr && i === 1 ? 'bdr' : '')).join('');
    if (dr) s += `<text x="${P[0][0]}" y="${P[0][1] - 22}" class="lbl sm">DR</text>${n > 1 ? `<text x="${P[1][0] + 4}" y="${P[1][1] - 22}" class="lbl sm">BDR</text>` : ''}`;
    $(el, 'svg').innerHTML = s;
    $(el, '.adj').textContent = c; $(el, '.nv').textContent = n;
    $(el, '.fx').innerHTML = dr ? `Avec DR/BDR : 2(n−2)+1 = <b>${c}</b>. Les autres paires restent en 2WAY.` : `Sans DR : n(n−1)/2 = <b>${c}</b> adjacences, chacune avec sa propre copie de chaque LSA.`;
    $(el, '.tog').textContent = dr ? 'Revenir au maillage complet' : 'Élire un DR et un BDR';
    if (n >= 6 && usedDr) { fb(el, true, `<b>${n * (n - 1) / 2} adjacences ramenées à ${2 * (n - 2) + 1}.</b> C'est tout l'intérêt du DR.`); solve(); }
  };
  $(el, 'input').addEventListener('input', e => { n = +e.target.value; draw(); });
  $(el, '.tog').addEventListener('click', () => { dr = !dr; usedDr = usedDr || dr; draw(); });
  fb(el, true, 'Monte à 6 routeurs ou plus, puis élis un DR.'); draw();
};

// ------------------------------------------------------------------ assemble
W.assemble = (el, o = {}, solve = () => {}) => {
  const N = { R1: [90, 80], R2: [330, 80], R3: [90, 250], R4: [330, 250] };
  const L = { R1: [['R2', 1], ['R3', 5]], R2: [['R1', 1], ['R4', 2]], R3: [['R1', 5], ['R4', 1]], R4: [['R2', 2], ['R3', 1]] };
  const got = new Set();
  el.innerHTML = `<div class="game asm"><div class="cards">${Object.entries(L).map(([r, ls]) => `<button type="button" class="lsacard btn-card" data-r="${r}"><b>LSA type 1 · ${r}</b>${ls.map(([n, c]) => `<span>→ ${n}, coût ${c}</span>`).join('')}</button>`).join('')}</div><svg viewBox="0 0 420 330" class="gsvg"></svg><div class="gfb"></div></div>`;
  const draw = () => {
    let s = '';
    const pairs = new Set(); for (const r of got) for (const [n, c] of L[r]) pairs.add([r, n].sort().join() + '|' + c);
    for (const p of pairs) { const [ab, c] = p.split('|'); const [a, b] = ab.split(','); const both = got.has(a) && got.has(b); const [x1, y1] = N[a], [x2, y2] = N[b]; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="e ${both ? 'hot' : 'ghost'}"/><text x="${(x1 + x2) / 2 + 10}" y="${(y1 + y2) / 2 - 6}" class="lbl sm">${both ? c : '?'}</text>`; }
    for (const [r, [x, y]] of Object.entries(N)) s += `<g class="${got.has(r) ? '' : 'dimg'}">${RT(x, y, 22)}<text x="${x}" y="${y + 42}" class="lbl">${r}</text></g>`;
    $(el, 'svg').innerHTML = s;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-r]'); if (!b || got.has(b.dataset.r)) return; got.add(b.dataset.r); b.classList.add('used'); b.disabled = true; draw();
    if (got.size === 4) { fb(el, true, '<b>Carte complète.</b> Chaque lien a été décrit par ses deux extrémités : SPF peut l\'utiliser.'); solve(); }
    else if (got.size === 1) fb(el, true, `Les liens de ${b.dataset.r} apparaissent en pointillés : tant que l'autre extrémité ne les a pas décrits, OSPF ne les utilise pas.`);
    else fb(el, true, 'Les liens décrits des deux côtés deviennent pleins.');
  });
  draw(); fb(el, true, 'Clique sur une fiche pour l\'ajouter à la LSDB.');
};

// ------------------------------------------------------------------ order
W.order = (el, o = {}, solve = () => {}) => {
  const items = o.items; let k = 0;
  el.innerHTML = `<div class="game ord"><div class="slots">${items.map((_, i) => `<span class="slot" data-i="${i}">${i + 1}</span>`).join('')}</div><div class="pool">${shuffle(items).map(x => `<button type="button" class="chip" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div><div class="gfb"></div></div>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b || b.disabled) return;
    if (b.dataset.v === items[k]) { const s = el.querySelectorAll('.slot')[k]; s.textContent = items[k]; s.classList.add('on'); b.disabled = true; b.classList.add('gone'); k++; if (k === items.length) { fb(el, true, '<b>Dans l\'ordre !</b>'); solve(); } else fb(el, true, 'Oui. Et ensuite ?'); }
    else { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); fb(el, false, k ? `Pas encore. Qu'est-ce qui vient juste après <b>${esc(items[k - 1])}</b> ?` : 'Ce n\'est pas le point de départ.'); }
  });
  fb(el, true, 'Clique les éléments dans l\'ordre.');
};

// ------------------------------------------------------------------ match
W.match = (el, o = {}, solve = () => {}) => {
  const P = o.pairs; let sel = null, ok = 0;
  el.innerHTML = `<div class="game mt"><div class="col l">${shuffle(P.map((p, i) => [p[0], i])).map(([t, i]) => `<button type="button" class="chip" data-i="${i}" data-s="l">${esc(t)}</button>`).join('')}</div><div class="col r">${shuffle(P.map((p, i) => [p[1], i])).map(([t, i]) => `<button type="button" class="chip wide" data-i="${i}" data-s="r">${esc(t)}</button>`).join('')}</div><div class="gfb"></div></div>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b || b.disabled) return;
    if (!sel || sel.dataset.s === b.dataset.s) { el.querySelectorAll('.chip.sel').forEach(x => x.classList.remove('sel')); sel = b; b.classList.add('sel'); return; }
    if (sel.dataset.i === b.dataset.i) { [sel, b].forEach(x => { x.disabled = true; x.classList.remove('sel'); x.classList.add('right', 'p' + ok % 4); }); ok++; sel = null; if (ok === P.length) { fb(el, true, '<b>Tout est associé.</b>'); solve(); } else fb(el, true, 'Bonne paire.'); }
    else { [sel, b].forEach(x => { x.classList.remove('shake'); void x.offsetWidth; x.classList.add('shake'); }); sel.classList.remove('sel'); sel = null; fb(el, false, 'Ces deux-là ne vont pas ensemble.'); }
  });
  fb(el, true, 'Choisis un terme à gauche, puis sa définition à droite.');
};

// ------------------------------------------------------------------ scale
W.scale = (el, o = {}, solve = () => {}) => {
  const steps = [20, 50, 100, 200, 500, 1000, 2000]; let si = 1, split = false;
  el.innerHTML = `<div class="game scale"><label class="wl">Taille du réseau : <b class="nv"></b> routeurs<input type="range" min="0" max="${steps.length - 1}" value="1"></label><button type="button" class="btn ghost tog">Découper en areas de 50 routeurs</button><div class="sbars"></div><div class="gfb"></div></div>`;
  const draw = () => {
    const n = steps[si]; const area = split ? Math.min(50, n) : n; const nAreas = Math.ceil(n / 50);
    const lsdb = split ? area * 2 + (n - area) / 4 + nAreas : n * 2;
    const spf = area; const hit = split ? area : n;
    const mx = 4000;
    const row = (t, v, u) => `<div class="sb"><span>${t}</span><i><i style="width:${Math.max(1.5, Math.min(100, v / (u || mx) * 100))}%"></i></i><b>${Math.round(v).toLocaleString('fr-FR')}</b></div>`;
    $(el, '.nv').textContent = n;
    $(el, '.sbars').innerHTML = row('LSA stockés par routeur', lsdb) + row('Nœuds dans chaque calcul SPF', spf, 2000) + row('Routeurs qui recalculent après une panne de lien', hit, 2000);
    $(el, '.tog').textContent = split ? 'Revenir à une seule area' : 'Découper en areas de 50 routeurs';
    if (split && n >= 500) { fb(el, true, `<b>Une panne ne touche plus que ${area} routeurs au lieu de ${n}.</b> Le reste ne voit qu'une liste de résumés.`); solve(); }
    else if (!split) fb(el, n >= 500 ? false : true, n >= 500 ? `Une seule area de ${n} routeurs : chaque battement de lien force <b>tous</b> les routeurs à recalculer. Découpe !` : 'Fais grandir le réseau.');
  };
  $(el, 'input').addEventListener('input', e => { si = +e.target.value; draw(); });
  $(el, '.tog').addEventListener('click', () => { split = !split; draw(); });
  draw();
};
G.GAMES = W; G.GAMEKIT = { rounds, fb, shuffle, tween, esc, reduce };
})(window);

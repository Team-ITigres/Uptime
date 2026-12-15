/* Mini-jeux du parcours VPN */
(function (G) {
'use strict';
const W = G.GAMES, RT = G.ROUTER_SVG, K = G.GAMEKIT;
const { rounds, fb, shuffle, tween, esc, reduce } = K;
const $ = (r, s) => r.querySelector(s);

// ------------------------------------------------------------ sniff : Internet est une carte postale
W.sniff = (el, o = {}, solve = () => {}) => {
  const MSG = ['login: alice / mdp: Soleil2026!', 'Virement 4 800 € vers FR76 3000 6000 0112 3456', 'Salaire_2026.xlsx — confidentiel RH', 'SELECT * FROM clients WHERE vip=1', 'Mot de passe Wi-Fi invités : Aurora#Guest'];
  const gib = () => Array.from({ length: 30 }, () => '0123456789abcdef'[Math.random() * 16 | 0]).join('').replace(/(.{4})/g, '$1 ');
  let enc = false, stolen = 0, sealedSeen = false, k = 0, alive = true;
  el.innerHTML = `<div class="game sniff"><svg viewBox="0 0 640 240" class="gsvg"><path id="sp" d="M70,140 C200,40 440,40 570,140" class="pipe"/><g class="pc"><rect x="20" y="118" width="56" height="42" rx="8"/><text x="48" y="182">Paris</text></g><g class="pc"><rect x="566" y="118" width="56" height="42" rx="8"/><text x="594" y="182">Lyon</text></g><text x="320" y="210" class="lbl sm">Internet : n'importe qui sur le chemin peut lire ce qui passe</text><g class="pk"></g></svg><div class="side"><div class="loot"><b class="lc">0</b><span>secrets interceptés</span></div><div class="peek mono">Clique sur un paquet en vol pour l'ouvrir.</div><button type="button" class="btn ghost tg">Activer le tunnel chiffré</button></div><div class="gfb"></div></div>`;
  const g = $(el, '.pk'), path = $(el, '#sp'), L = path.getTotalLength ? path.getTotalLength() : 600;
  const spawn = () => {
    if (!alive || !el.isConnected) { alive = false; return; }
    const id = k++, msg = MSG[id % MSG.length], sealed = enc;
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'g'); c.setAttribute('class', 'fly ' + (sealed ? 'sealed' : '')); c.dataset.m = sealed ? gib() : msg; c.dataset.s = sealed ? 1 : 0;
    c.innerHTML = `<circle r="16"/><text y="5">${sealed ? '🔒'.replace('🔒', '#') : '@'}</text>`;
    g.appendChild(c); const t0 = performance.now(), D = reduce() ? 0 : 5200;
    const step = t => { if (!c.isConnected) return; const kk = D ? Math.min(1, (t - t0) / D) : .5; const p = path.getPointAtLength ? path.getPointAtLength(kk * L) : { x: 320, y: 70 }; c.setAttribute('transform', `translate(${p.x},${p.y})`); if (kk < 1) requestAnimationFrame(step); else c.remove(); };
    requestAnimationFrame(step);
    setTimeout(spawn, 1300);
  };
  g.addEventListener('click', e => {
    const c = e.target.closest('.fly'); if (!c || c.classList.contains('got')) return; c.classList.add('got');
    if (c.dataset.s === '1') { sealedSeen = true; $(el, '.peek').innerHTML = `<span class="mut">Paquet chiffré (ESP) :</span><br>${esc(c.dataset.m)}`; if (enc) { fb(el, true, '<b>Illisible.</b> Le pirate voit passer des paquets entre deux adresses publiques, mais plus leur contenu : c\'est ça, un VPN.'); solve(); } }
    else { stolen++; $(el, '.lc').textContent = stolen; $(el, '.peek').innerHTML = `<span class="mut">Contenu lu en clair :</span><br><b>${esc(c.dataset.m)}</b>`; fb(el, false, stolen >= 3 ? '<b>Trois secrets volés.</b> Active maintenant le tunnel, puis essaie d\'ouvrir un nouveau paquet.' : 'Tout circule en clair. Continue…'); }
  });
  $(el, '.tg').addEventListener('click', e => { enc = !enc; e.target.textContent = enc ? 'Tunnel actif' : 'Activer le tunnel chiffré'; e.target.classList.toggle('on', enc); $(el, '.pipe').classList.toggle('enc', enc); fb(el, true, enc ? 'Les nouveaux paquets partent chiffrés. Attrape-en un.' : 'Tunnel coupé.'); });
  fb(el, true, 'Tu es un pirate sur le chemin. Attrape les paquets qui passent.');
  spawn();
};

// ------------------------------------------------------------ Diffie-Hellman : le mélange de couleurs
W.dh = (el, o = {}, solve = () => {}) => {
  const PUB = [250, 220, 70];
  const SECR = { 'Rouge': [230, 60, 70], 'Bleu': [50, 90, 230], 'Vert': [40, 170, 90], 'Violet': [150, 60, 190] };
  const mix = (a, b) => a.map((v, i) => Math.round((v + b[i]) / 2));
  const css = c => `rgb(${c.join(',')})`;
  let sa = null, sb = null;
  el.innerHTML = `<div class="game dh"><div class="dhg">
  <div class="dhp"><b>Paris</b><span class="mut">Couleur secrète</span><div class="pal" data-w="a">${Object.entries(SECR).map(([n, c]) => `<button type="button" data-c="${n}" style="--c:${css(c)}" aria-label="${n}"></button>`).join('')}</div></div>
  <div class="dhm"><span class="mut">Couleur publique (tout le monde la connaît)</span><i class="sw" style="background:${css(PUB)}"></i><div class="eve"><b>Ce que voit l'espion</b><div class="row"><i class="sw ea"></i><i class="sw eb"></i></div><span class="mut">deux mélanges, impossibles à « démélanger »</span></div></div>
  <div class="dhp"><b>Lyon</b><span class="mut">Couleur secrète</span><div class="pal" data-w="b">${Object.entries(SECR).map(([n, c]) => `<button type="button" data-c="${n}" style="--c:${css(c)}" aria-label="${n}"></button>`).join('')}</div></div></div>
  <div class="dhres"><div><span>Paris mélange ce qu'il reçoit avec son secret</span><i class="sw fa1"></i></div><div><span>Lyon fait de même</span><i class="sw fb1"></i></div></div><div class="gfb"></div></div>`;
  const draw = () => {
    const ma = sa ? mix(PUB, SECR[sa]) : null, mb = sb ? mix(PUB, SECR[sb]) : null;
    $(el, '.ea').style.background = ma ? css(ma) : 'transparent'; $(el, '.eb').style.background = mb ? css(mb) : 'transparent';
    if (sa && sb) { const fa = mix(mb, SECR[sa]), fbb = mix(ma, SECR[sb]); $(el, '.fa1').style.background = css(fa); $(el, '.fb1').style.background = css(fbb); fb(el, true, '<b>Même couleur des deux côtés</b>, sans jamais l\'avoir envoyée. C\'est Diffie-Hellman : chacun garde un secret, échange un « mélange » public, et obtient la même clé. Avec des nombres, le « démélange » (logarithme discret) est impossible en pratique.'); solve(); }
    else fb(el, true, 'Choisis une couleur secrète pour Paris et une pour Lyon.');
  };
  el.addEventListener('click', e => { const b = e.target.closest('.pal button'); if (!b) return; const w = b.parentElement.dataset.w; b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); if (w === 'a') sa = b.dataset.c; else sb = b.dataset.c; draw(); });
  draw();
};

// ------------------------------------------------------------ choix multiples en manches (données)
W.pick = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  b.innerHTML = `<div class="pickq">${r.p}</div><div class="pickopts ${r.o.length === 2 ? 'yn' : ''}">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.a, r.w); });
}, solve, o.intro || '');

// ------------------------------------------------------------ trouve le paramètre fautif (données)
W.diff = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  b.innerHTML = `${r.p ? `<p class="pickq">${r.p}</p>` : ''}<div class="mm"><div class="mmh"><span></span><b>${o.heads[0]}</b><b>${o.heads[1]}</b></div>${r.f.map((x, j) => `<button type="button" class="mmr" data-j="${j}"><span>${x[0]}</span><code>${esc(x[1])}</code><code>${esc(x[2])}</code></button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.a, r.w); });
}, solve, o.intro || 'Clique sur la ligne responsable.');

// ------------------------------------------------------------ tri en catégories
W.sort = (el, o = {}, solve = () => {}) => {
  const items = shuffle(o.items.map((x, i) => ({ t: x[0], c: x[1], w: x[2], i }))); let ok = 0;
  el.innerHTML = `<div class="game srt"><div class="items">${items.map(x => `<div class="srt-it" data-i="${x.i}"><span>${esc(x.t)}</span><div class="cb">${o.cats.map((c, k) => `<button type="button" class="chip" data-k="${k}">${esc(c)}</button>`).join('')}</div></div>`).join('')}</div><div class="gfb"></div></div>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('.cb .chip'); if (!b) return; const it = b.closest('.srt-it'); if (it.classList.contains('done')) return;
    const x = items.find(z => z.i === +it.dataset.i), k = +b.dataset.k;
    if (k === x.c) { it.classList.add('done'); b.classList.add('right', 'p' + (k % 4)); it.querySelectorAll('.chip').forEach(z => z.disabled = true); ok++; fb(el, true, x.w ? `<b>Oui.</b> ${x.w}` : '<b>Oui.</b>'); if (ok === items.length) { fb(el, true, '<b>Tout est trié.</b>' + (x.w ? ' ' + x.w : '')); solve(); } }
    else { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); fb(el, false, x.w ? `<b>Non.</b> ${x.w}` : 'Pas cette catégorie.'); }
  });
  fb(el, true, o.intro || 'Range chaque élément dans la bonne catégorie.');
};

// ------------------------------------------------------------ échange de messages pas à pas (IKE)
W.exchange = (el, o = {}, solve = () => {}) => {
  const S = o.steps, N = o.names || ['Paris', 'Lyon'];
  el.innerHTML = `<div class="game xch"><svg viewBox="0 0 640 200" class="gsvg"><line x1="120" y1="30" x2="120" y2="190" class="vl"/><line x1="520" y1="30" x2="520" y2="190" class="vl"/>${RT(120, 30, 22)}${RT(520, 30, 22)}<text x="120" y="72" class="lbl">${N[0]}</text><text x="520" y="72" class="lbl">${N[1]}</text><g class="arw"></g></svg><div class="xlist"></div><p class="ftxt"></p><div class="ctl"><button type="button" class="btn ghost" data-a="p">Précédent</button><span class="fcount"></span><button type="button" class="btn" data-a="n">Message suivant</button></div></div>`;
  let i = -1;
  const show = () => {
    const done = S.slice(0, i + 1);
    $(el, '.arw').innerHTML = done.map((s, k) => { const y = 100 + k * (80 / Math.max(1, S.length - 1)); const [x1, x2] = s.from === 0 ? [130, 510] : [510, 130]; return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="ma ${k === i ? 'cur' : ''}"/><path d="M${x2},${y} l${s.from === 0 ? -10 : 10},-6 v12z" class="mh ${k === i ? 'cur' : ''}"/>`; }).join('');
    $(el, '.xlist').innerHTML = S.map((s, k) => `<div class="xm ${k <= i ? 'on' : ''} ${k === i ? 'cur' : ''}"><b>${s.from === 0 ? N[0] + ' → ' + N[1] : N[1] + ' → ' + N[0]}</b><span>${s.label}</span><small>${s.detail}</small></div>`).join('');
    $(el, '.ftxt').innerHTML = i < 0 ? (o.intro || 'Clique sur « Message suivant ».') : S[i].text;
    $(el, '.fcount').textContent = `${Math.max(0, i + 1)} / ${S.length}`;
    if (i === S.length - 1) solve();
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; i = b.dataset.a === 'n' ? Math.min(S.length - 1, i + 1) : Math.max(-1, i - 1); show(); });
  show();
};

// ------------------------------------------------------------ maillage complet contre hub-and-spoke
W.hubspoke = (el, o = {}, solve = () => {}) => {
  let n = 5, hub = false, used = false;
  el.innerHTML = `<div class="game mesh"><svg viewBox="0 0 420 340" class="gsvg"></svg><div class="side"><label class="wl">Sites : <b class="nv">5</b><input type="range" min="2" max="20" value="5"></label><button type="button" class="btn ghost tog">Passer en hub-and-spoke</button><div class="big"><b class="adj"></b><span>tunnels à configurer et surveiller</span></div><p class="mut fx"></p></div><div class="gfb"></div></div>`;
  const draw = () => {
    const P = Array.from({ length: n }, (_, i) => [210 + 135 * Math.cos(i / n * 2 * Math.PI - Math.PI / 2), 170 + 135 * Math.sin(i / n * 2 * Math.PI - Math.PI / 2)]);
    let s = '', c = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { if (hub && i !== 0) continue; c++; s += `<line x1="${P[i][0]}" y1="${P[i][1]}" x2="${P[j][0]}" y2="${P[j][1]}" class="e ${hub ? 'hot' : ''}"/>`; }
    s += P.map(([x, y], i) => RT(x, y, n > 12 ? 11 : 15, hub && i === 0 ? 'dr' : '')).join('');
    $(el, 'svg').innerHTML = s; $(el, '.adj').textContent = c; $(el, '.nv').textContent = n;
    $(el, '.fx').innerHTML = hub ? `Hub-and-spoke : n − 1 = <b>${c}</b>. Les sites se parlent en passant par le hub (ou, avec DMVPN, montent un tunnel direct à la demande).` : `Maillage complet : n(n−1)/2 = <b>${c}</b> tunnels, chacun avec ses clés et son monitoring.`;
    $(el, '.tog').textContent = hub ? 'Revenir au maillage complet' : 'Passer en hub-and-spoke';
    if (n >= 10 && used) { fb(el, true, `<b>${n * (n - 1) / 2} tunnels ramenés à ${n - 1}.</b> C'est pour ça que les grands réseaux utilisent un hub, DMVPN ou du SD-WAN.`); solve(); } else fb(el, true, 'Monte à 10 sites ou plus et compare les deux architectures.');
  };
  $(el, 'input').addEventListener('input', e => { n = +e.target.value; draw(); });
  $(el, '.tog').addEventListener('click', () => { hub = !hub; used = true; draw(); });
  draw();
};
})(window);

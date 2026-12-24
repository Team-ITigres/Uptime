/* Uptime · L'ordinateur, de zéro — mini-jeux propres au cours (contrat (el, opts, solve)). Styles .po-g-* (course.css).
   Tous se jouent à la souris, au doigt et au clavier ; les réponses se comparent par index ou identifiant, jamais par texte. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.POSTE; const { fb, esc, shuffle } = K; const { num } = X.util;
const shell = (el, body) => { el.innerHTML = `<div class="game rounds"><div class="po-g">${body}</div><div class="gfb" aria-live="polite"></div></div>`; return el.querySelector('.po-g'); };
const keyClick = root => root.addEventListener('keydown', e => { const g = e.target.closest('g[role=button]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });

// ===================================================================== 1. Trouve la pièce dans le boîtier
// opts.n : monde de départ ; opts.id : machine ; opts.rounds = [{ q, a: [emplacements acceptés], w }]
W.poFind = (el, o = {}, solve = () => {}) => {
  const L = X.createLab({ n: o.n || 1 }), id = o.id || 'PC-ACC01';
  K.rounds(el, o.rounds || [], (b, r, done) => {
    b.innerHTML = `<div class="po-g"><p class="po-g-q">${r.q}</p><div class="po-g-part">${X.inside(L, id, { quiz: true })}</div></div>`; keyClick(b);
    b.addEventListener('click', e => { const g = e.target.closest('[data-s]'); if (!g || b.dataset.lock) return; b.dataset.lock = 1; const s = g.dataset.s, ok = r.a.includes(s); if (!ok) g.classList.add('bad'); r.a.forEach(x => { const n = b.querySelector(`[data-s="${x}"]`); if (n) n.classList.add('good'); });
      const L2 = s === 'board' ? 'la carte mère' : (X.KINDS[X.SLOT[s].kinds[0]].n || '').toLowerCase(); done(ok, `${ok ? '' : `Tu as cliqué sur : ${L2}. La bonne pièce est entourée en vert. `}${r.w}`); });
  }, solve, o.intro || 'Clique sur la pièce dans le dessin. Rien ne porte de nom : fie-toi à la forme et à la place.');
};

// ===================================================================== 2. Les huit interrupteurs
// opts.rounds = [{ goal, show?: texte de la cible, w }] ; hex: true affiche les deux paquets de quatre
W.poBits = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  let v = r.from || 0; const w8 = [128, 64, 32, 16, 8, 4, 2, 1];
  const draw = () => { const on = w8.filter(x => v & x); b.innerHTML = `<div class="po-g"><div class="po-g-box"><p class="po-g-q">${r.show || `Écris le nombre <b>${r.goal}</b>`}</p>${X.bitsUI(v)}<div class="po-tri"><div><small>Calcul</small><b>${on.length ? on.join(' + ') : '0'}</b></div><div><small>Décimal</small><b class="mono">${v}</b></div>${o.hex ? `<div><small>Hexadécimal</small><b class="mono">${(v >> 4).toString(16).toUpperCase()} ${(v & 15).toString(16).toUpperCase()}</b></div>` : `<div><small>Reste à trouver</small><b class="mono">${r.goal - v}</b></div>`}</div></div></div>`; };
  draw();
  b.addEventListener('click', e => { const t = e.target.closest('[data-a=bit]'); if (!t || b.dataset.lock) return; const i = +t.dataset.x; v ^= 128 >> i; draw(); const n = b.querySelectorAll('[data-a=bit]')[i]; if (n) n.focus({ preventScroll: true }); if (v === r.goal) { b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); done(true, r.w); } });
}, solve, o.intro || 'Clique sur les interrupteurs jusqu\'à obtenir le nombre demandé. Tu ne peux pas perdre : essaie !');

// ===================================================================== 3. L'étagère des tailles
// opts.shelves = ['Ko', …] ; opts.items = [[objet, index, explication]]
W.poShelf = (el, o = {}, solve = () => {}) => {
  const S = o.shelves || ['Ko', 'Mo', 'Go', 'To'], items = shuffle(o.items.map((x, i) => ({ t: x[0], a: x[1], w: x[2], i }))), put = S.map(() => []); let k = 0;
  const g = shell(el, '');
  const draw = () => { const it = items[k]; g.innerHTML = `<div class="po-g-box"><p class="po-g-q">${it ? `Où ranges-tu : <b>${esc(it.t)}</b> ?` : 'L\'étagère est rangée.'}</p><div class="po-g-scale">${S.map((s, i) => `<button type="button" class="po-g-sh" data-i="${i}" ${it ? '' : 'disabled'}><b>${s}</b><span>${put[i].map(t => `<em>${esc(t)}</em>`).join('')}</span></button>`).join('')}</div><p class="po-mut">${Math.min(k + 1, items.length)} / ${items.length}</p></div>`; };
  draw(); fb(el, true, o.intro || 'Un objet, une étagère. Chaque étage est mille fois plus grand que celui du dessus.');
  g.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || !items[k]) return; const it = items[k], i = +t.dataset.i; if (i === it.a) { put[i].push(it.t); k++; draw(); const n = g.querySelectorAll('.po-g-sh')[i]; if (n) n.focus({ preventScroll: true }); fb(el, true, `<b>Oui.</b> ${it.w}`); if (k === items.length) solve(); } else fb(el, false, `<b>${i < it.a ? 'Trop petit.' : 'Trop grand.'}</b> Pense à mille fois ${i < it.a ? 'plus' : 'moins'}.`); });
};

// ===================================================================== 4. Le bureau et l'armoire (mémoire vive et stockage)
W.poDesk = (el, o = {}, solve = () => {}) => {
  const APPS = [['Navigateur', 3], ['Messagerie', 1], ['Tableur', 2], ['Logiciel de devis', 3], ['Visioconférence', 2]]; let ram = 8, open = [], step = 0; const SYS = 3;
  const g = shell(el, '');
  const place = () => { let left = ram - SYS; return open.map(i => { const fits = APPS[i][1] <= left; if (fits) left -= APPS[i][1]; return [i, fits]; }); };
  const goals = ['Ouvre les cinq applications.', 'Trop de choses pour le bureau. Agrandis-le pour que plus rien ne déborde.', 'Maintenant, coupe le courant et regarde ce qui reste.', 'Rallume si tu veux recommencer.'];
  const draw = off => { const pl = place(), used = SYS + pl.filter(x => x[1]).reduce((a, x) => a + APPS[x[0]][1], 0), over = pl.filter(x => !x[1]);
    g.innerHTML = `<div class="po-g-box"><p class="po-g-q">${goals[step]}</p><div class="po-g-row">${[4, 8, 16].map(x => `<button type="button" class="po-g-b ${ram === x ? 'on' : ''}" data-r="${x}" aria-pressed="${ram === x}">Bureau de ${x} Go</button>`).join('')}<button type="button" class="po-g-b" data-off>${off ? 'Rallumer' : 'Couper le courant'}</button></div></div>
      <div class="po-g-desk"><div class="po-g-zone"><h4><span>Mémoire vive (le bureau)</span><span>${off ? 0 : used} / ${ram} Go</span></h4>${off ? '<p class="po-mut">Vide. Tout ce qui était posé a disparu.</p>' : `<div class="po-g-ap"><span>Windows</span><small>${SYS} Go</small></div>${pl.filter(x => x[1]).map(x => `<button type="button" class="po-g-ap" data-c="${x[0]}"><span>${APPS[x[0]][0]}</span><small>${APPS[x[0]][1]} Go · fermer</small></button>`).join('')}`}</div>
      <div class="po-g-zone"><h4><span>Stockage (l'armoire)</span><span>512 Go</span></h4>${off ? '' : over.map(x => `<button type="button" class="po-g-ap swap" data-c="${x[0]}"><span>${APPS[x[0]][0]}</span><small>déborde ici : très lent · fermer</small></button>`).join('')}${APPS.map((a, i) => open.includes(i) && !off ? '' : `<button type="button" class="po-g-ap" data-o="${i}" ${off ? 'disabled' : ''}><span>${a[0]}</span><small>${off ? 'toujours rangé' : 'ouvrir'}</small></button>`).join('')}</div></div>`; return over.length; };
  let off = false; draw(); fb(el, true, 'Ouvrir une application, c\'est la sortir de l\'armoire pour la poser sur le bureau.');
  g.addEventListener('click', e => { const t = e.target.closest('button'); if (!t || t.disabled) return; const d = t.dataset;
    if ('off' in d) { off = !off; if (off && step === 2) { step = 3; draw(true); open = []; fb(el, true, '<b>Le bureau est vide, l\'armoire est intacte.</b> Voilà pourquoi on enregistre son travail avant d\'éteindre.'); solve(); return; } if (off) { open = []; fb(el, true, 'Le bureau s\'est vidé. Rallume pour continuer.'); } else fb(el, true, 'C\'est reparti.'); draw(off); return; }
    if (off) return; if (d.r) ram = +d.r; if (d.o) open.push(+d.o); if (d.c) open = open.filter(x => x !== +d.c); if (open.length < 5 && step === 1) step = 0;
    const over = place().filter(x => !x[1]).length; let msg = [over === 0, over ? `<b>Ça déborde.</b> ${over} application${over > 1 ? 's' : ''} travaille${over > 1 ? 'nt' : ''} depuis l'armoire : l'utilisateur dit « mon PC rame ».` : `Il reste ${ram - SYS - open.reduce((a, i) => a + APPS[i][1], 0)} Go sur le bureau.`];
    if (step === 0 && open.length === 5) step = over ? 1 : 2; if (step === 1 && !over) { step = 2; msg = [true, '<b>Plus rien ne déborde.</b> Ajouter de la mémoire vive ne rend pas le processeur plus rapide : ça évite les allers-retours vers l\'armoire.']; } if (step === 2 && over) step = 1;
    draw(false); fb(el, ...msg); });
};

// ===================================================================== 5. La bonne prise
// opts.rounds = [{ q, l: [clés de X.PORTS], a: clé, w }]
W.poPorts = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="po-g"><p class="po-g-q">${r.q}</p><div class="po-g-ports">${shuffle(r.l).map(k => `<button type="button" class="po-g-port" data-k="${k}" aria-label="Prise à choisir">${X.portPic(k)}<small>&nbsp;</small></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; x.querySelector('small').textContent = X.PORTS[x.dataset.k].n; if (x.dataset.k === r.a) x.classList.add('right'); }); done(t.dataset.k === r.a, r.w); });
}, solve, o.intro || 'Clique sur la prise qui convient. Leur nom apparaît après ta réponse.');

// ===================================================================== 6. L'encoche (compatibilité d'une barrette)
// opts.rounds = [{ slot: 'DDR4' | 'DDR5', l: [références], a: index, w }]
const slotSvg = ddr => { const x = 11 + (ddr === 'DDR4' ? 13 : 11) * 5.8; return `<svg viewBox="0 0 160 46" class="po-g-slot" aria-hidden="true"><rect x="4" y="12" width="152" height="22" rx="3" fill="var(--o-slot)" stroke="var(--o-pcbl)" stroke-width="2"/><rect x="${x - 1}" y="12" width="6" height="22" fill="var(--o-wire)"/><text x="80" y="8" text-anchor="middle" font-size="8" fill="var(--o-ink2)">emplacement de la carte mère</text></svg>`; };
W.poNotch = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="po-g"><div class="po-g-box"><p class="po-g-q">Quelle barrette entre dans cet emplacement ?</p>${slotSvg(r.slot)}<p class="po-mut">${r.t || 'Le repère orange doit tomber en face de l\'encoche de la barrette.'}</p></div><div class="po-g-keys">${r.l.map((x, i) => `<button type="button" class="po-g-b" data-i="${i}">${X.pic(x)}<span>Barrette ${i + 1} : ${X.PARTS[x].go} Go</span></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-i]').forEach((x, i) => { x.disabled = true; if (i === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.i === r.a, r.w); });
}, solve, o.intro || 'Observe la place de l\'encoche, pas seulement l\'étiquette.');

// ===================================================================== 7. Où le démarrage s'arrête-t-il ?
// opts.rounds = [{ s: symptôme (HTML), a: index dans X.STEPS, w }]
W.poWhere = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="po-g"><div class="po-g-box"><p class="po-g-q">${r.s}</p><p class="po-mut">À quelle étape le PC s'est-il arrêté ?</p><div class="po-g-line">${X.STEPS.map((s, i) => `<button type="button" data-i="${i}">${i + 1}. ${s[0]}</button>`).join('')}</div></div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-i]').forEach((x, i) => { x.disabled = true; if (i === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.i === r.a, r.w); });
}, solve, o.intro || 'Tout ce qui précède l\'étape bloquée a forcément fonctionné : c\'est ce qui réduit la recherche.');

// ===================================================================== 8. La course des stockages
W.poRace = (el, o = {}, solve = () => {}) => {
  const T = [['Disque dur', 200, 'warn'], ['SSD SATA', 560, ''], ['SSD NVMe', 5000, 'ok']]; let v = 5, ok = false;
  const g = shell(el, `<div class="po-g-box"><p class="po-g-q">${o.q || 'Trouve une taille de fichier que le disque dur met plus de cinq minutes à lire.'}</p><label>Taille du fichier : <b class="v"></b><input type="range" min="1" max="100" value="5" aria-label="Taille du fichier en gigaoctets" style="width:100%;accent-color:var(--o-acc);min-height:32px"></label><div class="bars" style="display:grid;gap:10px"></div></div>`);
  const t = s => s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s` : `${num(s, s < 10 ? 1 : 0)} s`;
  const draw = () => { g.querySelector('.v').textContent = v + ' Go'; g.querySelector('.bars').innerHTML = T.map(x => { const s = v * 1000 / x[1]; return `<div><span class="po-two"><span>${x[0]} · ${num(x[1])} Mo/s</span><b>${t(s)}</b></span><span class="po-bar ${x[2]}"><i style="width:${Math.max(.6, s / 500 * 100)}%"></i></span></div>`; }).join('');
    if (v * 1000 / 200 > 300) { fb(el, true, `<b>Trouvé : ${v} Go.</b> Le disque dur met ${t(v * 5)}, le SSD NVMe ${t(v / 5)}. Même fichier, même PC : seule la pièce change.`); if (!ok) { ok = true; solve(); } } else fb(el, true, `Pour ${v} Go, le disque dur met ${t(v * 5)}. Continue vers la droite.`); };
  g.querySelector('input').addEventListener('input', e => { v = +e.target.value; draw(); }); draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

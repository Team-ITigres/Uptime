/* Uptime · Trouver les failles d'une architecture (certification CISSP) — mini-jeux propres au cours (contrat : (el, opts, solve)).
   Styles : .arv-g-*. Les réponses se comparent par index ou par calcul, jamais par le texte affiché : la typographie française
   modifie les libellés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, esc = K.esc;
const fb = (el, ok, h) => K.fb(el, ok, h);
const hit = (e, k) => e.target.closest(`[data-${k}]`);
const shell = (el, intro, body) => { el.innerHTML = `<div class="game arv-g"><p class="arv-g-in">${intro}</p>${body}<div class="gfb" aria-live="polite"></div></div>`; };
const refocus = (el, s) => { const n = el.querySelector(s); if (n && !n.disabled) n.focus({ preventScroll: true }); };

// ===================================================================== 1. Un maillot, deux acheteurs : la course entre le contrôle et l'usage
/* L'apprenant fait avancer deux programmes, pas à pas, dans l'ordre qu'il veut. Sans transaction, il peut vendre deux fois le même
   article ; avec, le second contrôle attend. Trois expériences : la vente normale, la double vente, l'échec de la double vente. */
W.arvRace = (el, o = {}, solve = () => {}) => {
  const STEP = ['lit le stock', 'paie', 'écrit le nouveau stock']; let tx = false, s, got = new Set(), over = false;
  const T = ['Vends le maillot à une seule personne, sans transaction', 'Vends le même maillot aux deux, sans transaction', 'Mets la transaction, et essaie encore de le vendre deux fois'];
  shell(el, o.intro || 'Il reste un maillot. Sarah et Paul cliquent presque en même temps. C\'est toi qui décides quel programme avance.', '<div class="arv-g-bar"><button type="button" class="cell" data-tx aria-pressed="false">Contrôle et réservation dans une même transaction</button></div><div class="arv-g-rc"></div><ul class="arv-g-tl"></ul><ol class="must"></ol>');
  const fresh = () => ({ stock: 1, p: [0, 0], saw: [null, null], sold: 0, lock: -1, log: [], end: [false, false] });
  const draw = () => {
    el.querySelector('.arv-g-rc').innerHTML = [0, 1].map(i => { const n = s.end[i] ? null : STEP[s.p[i]], wait = s.lock >= 0 && s.lock !== i; return `<section><h4>${i ? 'Paul' : 'Sarah'}</h4><span>${s.saw[i] == null ? 'N\'a rien lu' : `A lu : ${s.saw[i]} en stock`}</span><button type="button" class="cell" data-p="${i}" ${!n || wait ? 'disabled' : ''}>${n ? wait ? 'Attend son tour' : `Avancer : ${n}` : s.end[i] === 'ok' ? 'Commande validée' : 'Article épuisé'}</button></section>`; }).join('');
    el.querySelector('.arv-g-tl').innerHTML = s.log.map(([i, t]) => `<li class="${i ? 'b' : 'a'}"><b>${i ? 'P' : 'S'}</b><span>${t}</span></li>`).join('') || '<li><b></b><span>Rien ne s\'est encore passé. Stock réel : 1.</span></li>';
    el.querySelector('.must').innerHTML = T.map((t, i) => `<li>${got.has(i) ? '✓ ' : ''}${t}</li>`).join(''); const b = el.querySelector('[data-tx]'); b.setAttribute('aria-pressed', tx);
  };
  const reset = m => { s = fresh(); draw(); if (m) fb(el, true, m); };
  const close = () => {
    const both = s.sold === 2; if (!tx && !both) got.add(0); if (!tx && both) got.add(1); if (tx && got.has(1)) got.add(2); draw();
    if (got.size === 3 && !over) { over = true; fb(el, true, o.win || '<b>Compris.</b> Le défaut n\'est pas dans une ligne de code, mais dans l\'espace entre deux lignes. La transaction ferme cet espace.'); solve(); return; }
    fb(el, !both, both ? '<b>Deux ventes, un maillot.</b> Chacun a lu « 1 » avant que l\'autre n\'écrive. Aucun des deux programmes ne s\'est trompé.' : tx ? 'Une seule vente. Le second a attendu, puis il a lu la vérité.' : 'Une seule vente, parce que l\'un a fini avant que l\'autre ne commence. Un samedi, tu n\'auras pas ce luxe.');
    el.querySelector('.arv-g-rc').insertAdjacentHTML('beforeend', '<button type="button" class="btn sm" data-re>Remettre un maillot en rayon</button>');
  };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-re]')) { reset('Un maillot en rayon, deux acheteurs.'); return; }
    if (e.target.closest('[data-tx]')) { tx = !tx; reset(tx ? 'Le premier qui lit le stock le garde pour lui jusqu\'à la fin.' : 'Plus de transaction : chacun lit quand il veut.'); return; }
    const b = hit(e, 'p'); if (!b || b.disabled) return; const i = +b.dataset.p, n = i ? 'Paul' : 'Sarah';
    if (s.p[i] === 0) { s.saw[i] = s.stock; if (tx) s.lock = i; if (!s.stock) { s.end[i] = 'no'; s.lock = -1; s.log.push([i, `${n} lit : 0 en stock. Pas de paiement.`]); } else { s.log.push([i, `${n} lit : 1 en stock. C'est bon.`]); s.p[i] = 1; } }
    else if (s.p[i] === 1) { s.log.push([i, `${n} paie 84,90 €.`]); s.p[i] = 2; } else { s.stock = s.saw[i] - 1; s.sold++; s.end[i] = 'ok'; s.lock = -1; s.log.push([i, `Le programme écrit : ${s.stock} en stock.`]); }
    draw(); if (s.end[0] && s.end[1]) close(); refocus(el, `[data-p="${i}"]`);
  });
  s = fresh(); draw(); fb(el, true, 'Trois expériences à réussir.');
};

// ===================================================================== 2. L'écusson : ce que le mode ECB laisse voir
/* Une image de 12 × 8 blocs. En ECB, chaque bloc identique donne le même résultat ; dans l'autre mode, le numéro du bloc entre dans
   le calcul. Le « chiffrement » est un mélange de 32 bits, présenté comme une maquette : seule la répétition est l'objet du jeu. */
W.arvEcb = (el, o = {}, solve = () => {}) => {
  const NX = 12, NY = 8, mixb = (v, n) => { let x = (v * 2654435761 ^ n * 2246822519 ^ 0x5bd1e995) >>> 0; x ^= x >>> 15; x = Math.imul(x, 3266489917) >>> 0; return (x ^ x >>> 13) >>> 0; };
  const base = (o.art || ['000000000000', '000111111000', '000100001000', '000101101000', '000101101000', '000010010000', '000001100000', '000000000000']).join('').split('').map(Number); let img = base.slice(), ecb = true, over = false; const got = new Set();
  const T = ['En mode ECB, change l\'image et regarde le chiffré suivre', 'Passe au mode qui numérote les blocs', 'Dans ce mode, vide l\'image : le chiffré doit rester méconnaissable'];
  shell(el, 'À gauche, l\'écusson. À droite, le même, chiffré bloc par bloc. Clique sur un bloc de gauche pour le changer.', '<div class="arv-g-bar"><button type="button" class="cell" data-m="1">ECB : chaque bloc seul</button><button type="button" class="cell" data-m="0">Chaque bloc avec son numéro</button><button type="button" class="btn sm ghost" data-v>Vider l\'image</button><button type="button" class="btn sm ghost" data-r>Remettre l\'écusson</button></div><div class="arv-g-px"></div><div class="arv-g-st"></div><ol class="must"></ol>');
  const col = v => `hsl(${v % 360} ${45 + v % 30}% ${42 + (v >>> 9) % 26}%)`, enc = i => mixb(img[i] + 1, ecb ? 0 : i + 1);
  const pic = (f, tap) => `<svg viewBox="0 0 ${NX * 20} ${NY * 20}" role="${tap ? 'group' : 'img'}" aria-label="${tap ? 'Image d\'origine, blocs modifiables' : 'Image chiffrée'}">${img.map((v, i) => `<rect x="${i % NX * 20}" y="${Math.floor(i / NX) * 20}" width="20" height="20" fill="${f(i)}" ${tap ? `data-c="${i}" role="button" tabindex="0" aria-label="Bloc ${i + 1}, ${v ? 'plein' : 'vide'}" style="cursor:pointer"` : ''}/>`).join('')}</svg>`;
  const draw = () => {
    const kinds = new Set(img.map((v, i) => enc(i))).size; el.querySelector('.arv-g-px').innerHTML = `<figure>${pic(i => img[i] ? '#4b4aa8' : '#ececf4', true)}<figcaption>L'image en clair</figcaption></figure><figure>${pic(i => col(enc(i)))}<figcaption>Ce que voit celui qui vole le disque</figcaption></figure>`;
    el.querySelector('.arv-g-st').innerHTML = `<span>Blocs : <b>${NX * NY}</b></span><span>Résultats différents : <b>${kinds}</b></span>`; el.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', !!+b.dataset.m === ecb)); el.querySelector('.must').innerHTML = T.map((t, i) => `<li>${got.has(i) ? '✓ ' : ''}${t}</li>`).join('');
  };
  const end = (ok, m) => { draw(); if (got.size === 3 && !over) { over = true; fb(el, true, o.win || '<b>Voilà pourquoi le mode compte autant que l\'algorithme.</b> La clé n\'a jamais été devinée, et on reconnaissait pourtant l\'écusson.'); solve(); } else fb(el, ok, m); };
  const tap = i => { img[i] ^= 1; if (ecb) got.add(0); end(!ecb, ecb ? 'Le bloc chiffré prend la couleur de ses semblables : le dessin se lit sans la clé.' : 'Un seul bloc a changé, et rien ne dit à quoi il ressemble.'); refocus(el, `[data-c="${i}"]`); };
  el.addEventListener('click', e => {
    const c = hit(e, 'c'), m = hit(e, 'm'); if (c) return tap(+c.dataset.c); if (m) { ecb = !!+m.dataset.m; if (!ecb) got.add(1); return end(!ecb, ecb ? 'Deux résultats seulement : un pour le plein, un pour le vide.' : 'Chaque bloc a maintenant son propre résultat, même quand le contenu est identique.'); }
    if (e.target.closest('[data-r]')) { img = base.slice(); return end(true, 'L\'écusson est revenu.'); } if (e.target.closest('[data-v]')) { img = img.map(() => 0); if (!ecb) got.add(2); return end(!ecb, ecb ? 'Une seule couleur : on sait que l\'image est vide.' : 'L\'image est vide, et le chiffré ne le dit pas.'); }
  });
  el.addEventListener('keydown', e => { const c = hit(e, 'c'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(+c.dataset.c); } });
  draw(); fb(el, true, 'Maquette : le calcul est simplifié, la répétition est réelle.');
};

// ===================================================================== 3. Cinq nœuds et une coupure : qui a le droit de décider ?
/* opts : { win }. L'apprenant éteint des nœuds ou coupe le réseau en deux. Deux règles : la majorité, ou « chacun continue ». */
W.arvQuorum = (el, o = {}, solve = () => {}) => {
  const P = [[90, 60], [90, 170], [230, 115], [410, 60], [410, 170]], N = P.length; let off = new Set(), cut = false, maj = true, over = false; const got = new Set();
  const T = ['Avec la règle de majorité, coupe le réseau : un seul côté continue', 'Laisse chacun continuer, coupe le réseau, et obtiens deux vérités', 'Avec la majorité, éteins assez de nœuds pour que plus personne ne décide'];
  shell(el, 'Cinq serveurs gardent la même liste de billets vendus. Le réseau peut se couper au milieu, et un serveur peut s\'éteindre.', '<div class="arv-g-bar"><button type="button" class="cell" data-cut>Couper le réseau</button><button type="button" class="cell" data-r="1">Il faut une majorité</button><button type="button" class="cell" data-r="0">Chacun continue</button></div><div class="arv-g-net"></div><div class="arv-g-st"></div><ol class="must"></ol>');
  const parts = () => { const up = [0, 1, 2, 3, 4].filter(i => !off.has(i)); return cut ? [up.filter(i => i < 3), up.filter(i => i > 2)].filter(g => g.length) : up.length ? [up] : []; };
  const can = g => maj ? g.length > N / 2 : g.length > 0;
  const draw = () => {
    const gs = parts(), act = gs.filter(can), w = i => act.some(g => g.includes(i));
    el.querySelector('.arv-g-net').innerHTML = `<svg viewBox="0 0 500 230" role="group" aria-label="Cinq serveurs">${P.flatMap((a, i) => P.slice(i + 1).map((b, j) => { const k = i + 1 + j, x = off.has(i) || off.has(k) || (cut && i < 3 && k > 2); return `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="currentColor" stroke-width="2" opacity="${x ? .08 : .35}"/>`; })).join('')}${cut ? '<path d="M320 14V216" stroke="var(--a-ko)" stroke-width="4" stroke-dasharray="9 8"/>' : ''}${P.map(([x, y], i) => `<g data-n="${i}" role="button" tabindex="0" aria-pressed="${off.has(i)}" aria-label="Serveur ${i + 1}, ${off.has(i) ? 'éteint' : w(i) ? 'accepte les ventes' : 'refuse les ventes'}" style="cursor:pointer"><circle cx="${x}" cy="${y}" r="28" fill="${off.has(i) ? 'var(--a-line2)' : w(i) ? 'var(--a-okb)' : 'var(--a-kob)'}" stroke="${off.has(i) ? 'var(--a-line)' : w(i) ? 'var(--a-ok)' : 'var(--a-ko)'}" stroke-width="2.5"/><text x="${x}" y="${y + 5}" font-weight="700">${i + 1}</text></g>`).join('')}</svg>`;
    el.querySelector('.arv-g-st').innerHTML = `<span>Serveurs allumés : <b>${N - off.size}</b></span><span>Groupes qui vendent : <b>${act.length}</b></span>`; el.querySelector('[data-cut]').textContent = cut ? 'Rétablir le réseau' : 'Couper le réseau'; el.querySelectorAll('[data-r]').forEach(b => b.setAttribute('aria-pressed', !!+b.dataset.r === maj)); 
    if (maj && cut && act.length === 1) got.add(0); if (!maj && act.length === 2) got.add(1); if (maj && !act.length) got.add(2); el.querySelector('.must').innerHTML = T.map((t, i) => `<li>${got.has(i) ? '✓ ' : ''}${t}</li>`).join('');
    if (got.size === 3 && !over) { over = true; fb(el, true, o.win || '<b>Il faut choisir.</b> Refuser des ventes pendant la coupure, ou vendre deux fois le même siège. Ce n\'est pas une question technique : demande à la billetterie.'); solve(); return; }
    fb(el, act.length < 2, act.length === 2 ? 'Deux groupes vendent les mêmes places, chacun de son côté. Le réveil sera difficile.' : !act.length ? 'Plus personne ne décide. Les données sont justes, et le guichet est fermé.' : cut ? 'Le petit côté se tait. Le grand continue, avec une seule liste.' : 'Tout le monde partage la même liste.');
  };
  const tap = i => { if (off.has(i)) off.delete(i); else off.add(i); draw(); refocus(el, `[data-n="${i}"]`); };
  el.addEventListener('click', e => { const n = hit(e, 'n'), r = hit(e, 'r'); if (n) tap(+n.dataset.n); else if (r) { maj = !!+r.dataset.r; draw(); } else if (e.target.closest('[data-cut]')) { cut = !cut; draw(); } });
  el.addEventListener('keydown', e => { const n = hit(e, 'n'); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tap(+n.dataset.n); } });
  draw();
};

// ===================================================================== 4. La cloison : qu'est-ce qui sépare deux voisins ?
/* opts : { rounds: [{ q, o: [[couche, partagée ?], …], a: [index des couches partagées], w }] } — on désigne toutes les couches communes. */
W.arvCouches = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const on = new Set(); let end = false;
  const draw = () => { b.innerHTML = `<div class="arv-g"><p><b>${r.q}</b></p><div class="arv-g-ln">${r.o.map((t, i) => `<button type="button" class="cell ${end ? r.a.includes(i) ? 'ok' : on.has(i) ? 'ko' : '' : ''}" data-i="${i}" aria-pressed="${on.has(i)}" ${end ? 'disabled' : ''}>${esc(t)}${end && r.a.includes(i) ? ' : partagé' : ''}</button>`).join('')}</div>${end ? '' : `<div class="arv-g-bar"><button type="button" class="btn sm" data-v ${on.size ? '' : 'disabled'}>Voilà ce qu'ils partagent</button></div>`}</div>`; };
  b.addEventListener('click', e => { if (end) return; const c = hit(e, 'i'); if (c) { const i = +c.dataset.i; if (on.has(i)) on.delete(i); else on.add(i); draw(); refocus(b, `[data-i="${i}"]`); } else if (e.target.closest('[data-v]') && on.size) { end = true; draw(); done(on.size === r.a.length && r.a.every(i => on.has(i)), r.w); } });
  draw();
}, solve, 'Coche tout ce que les deux voisins ont en commun, puis valide.');

// ===================================================================== 5. Le bureau du décideur : une décision, puis la phrase qui la porte
/* opts : { doc: HTML où chaque phrase citable est notée [[n|texte]], rounds: [{ q, o: [propositions], a, m: [phrases acceptées], w }] } */
W.arvDecide = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let c = null, m = null, end = false; const ord = K.shuffle(r.o.map((_, i) => i)); const doc = o.doc.replace(/\[\[(\d+)\|([^\]]+)\]\]/g, (z, n, t) => `<mark role="button" tabindex="0" data-m="${n}" aria-pressed="false">${t}</mark>`);
  b.innerHTML = `<div class="arv-g"><div class="arv-g-dec"><div class="doc">${doc}</div><div class="opts"><b>${r.q}</b>${ord.map(i => `<button type="button" class="cell" data-c="${i}" aria-pressed="false">${esc(r.o[i])}</button>`).join('')}<button type="button" class="btn sm" data-v disabled>Décider, avec cette phrase</button></div></div></div>`;
  const paint = () => { b.querySelectorAll('[data-c]').forEach(n => { const i = +n.dataset.c; n.setAttribute('aria-pressed', i === c); if (end) { n.disabled = true; if (i === r.a) n.classList.add('ok'); else if (i === c) n.classList.add('ko'); } }); b.querySelectorAll('mark').forEach(n => { const on = end ? r.m.includes(+n.dataset.m) : +n.dataset.m === m; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on); }); const v = b.querySelector('[data-v]'); v.disabled = end || c == null || m == null; };
  const mark = n => { if (end) return; m = +n.dataset.m; paint(); };
  b.addEventListener('click', e => {
    const k = hit(e, 'm'), q = hit(e, 'c'); if (k) mark(k); else if (q && !end) { c = +q.dataset.c; paint(); }
    else if (e.target.closest('[data-v]') && c != null && m != null && !end) { end = true; const oc = c === r.a, om = r.m.includes(m); paint(); done(oc && om, `${oc && !om ? 'La décision est bonne, mais cette phrase ne la porte pas. ' : ''}${r.w}`); }
  });
  b.addEventListener('keydown', e => { const k = hit(e, 'm'); if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mark(k); } });
}, solve, 'Choisis une décision, puis clique sur la phrase du document qui la justifie.');
})(typeof window !== 'undefined' ? window : globalThis);

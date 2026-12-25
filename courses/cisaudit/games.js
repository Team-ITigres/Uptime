/* Uptime · Auditer et mesurer un programme de sécurité — mini-jeux propres au cours (contrat (el, opts, solve)). Styles .adt-g-* dans course.css.
   Aucune vérification ne compare un texte affiché : l'application y ajoute des espaces insécables. On compare des index. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, ADT = G.ADT; const { esc } = K, { rng } = ADT.util;
const lock = b => { b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); };
const refocus = (el, q) => { const x = el.querySelector(q); if (x) x.focus({ preventScroll: true }); };

// ===================================================================== 1. Qui peut évaluer ? cocher toutes les personnes acceptables
// opts.rounds = [{ t, p: [[nom, note]], ok: [index], w }]
W.adtInd = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const cur = new Set();
  const draw = () => { b.innerHTML = `<div class="adt-g"><div class="adt-g-case">${r.t}</div><div class="adt-g-list">${r.p.map((p, i) => `<button type="button" data-i="${i}" class="${cur.has(i) ? 'on' : ''}" aria-pressed="${cur.has(i)}"><i></i><span><b>${esc(p[0])}</b><small>${esc(p[1])}</small></span></button>`).join('')}</div><button type="button" class="adt-g-go" data-go ${cur.size ? '' : 'disabled'}>${cur.size > 1 ? 'Ces personnes peuvent évaluer' : 'Cette personne peut évaluer'}</button></div>`; };
  draw();
  b.addEventListener('click', e => { if (b.dataset.lock) return; const t = e.target.closest('[data-i]'); if (t) { const i = +t.dataset.i; if (cur.has(i)) cur.delete(i); else cur.add(i); draw(); refocus(b, `[data-i="${i}"]`); return; }
    if (!e.target.closest('[data-go]')) return; const ok = cur.size === r.ok.length && r.ok.every(i => cur.has(i)); lock(b); b.querySelectorAll('[data-i]').forEach(x => { const i = +x.dataset.i; if (r.ok.includes(i)) x.classList.add('right'); else if (cur.has(i)) x.classList.add('wrong'); }); done(ok, r.w); });
}, solve, o.intro || 'Coche toutes les personnes qui peuvent évaluer ce travail sans se juger elles-mêmes.');

// ===================================================================== 2. L'échelle des preuves : ranger du plus faible au plus solide
// opts = { t, items: [[texte, pourquoi]] dans le bon ordre, end }
W.adtRang = (el, o = {}, solve = () => {}) => {
  const n = o.items.length; let ord = K.shuffle(o.items.map((_, i) => i)), won = false, tries = 0, msg = ''; if (ord.every((x, i) => x === i)) ord = ord.reverse();
  const draw = () => { el.innerHTML = `<div class="game adt-gx"><div class="adt-g"><div class="adt-g-case">${o.t}</div><ol class="adt-g-rang">${ord.map((x, i) => `<li class="${won ? 'right' : ''}"><i>${i + 1}</i><span>${esc(o.items[x][0])}${won ? `<small>${esc(o.items[x][1])}</small>` : ''}</span>${won ? '' : `<button type="button" data-m="-1" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Monter dans la liste : ${esc(o.items[x][0])}">↑</button><button type="button" data-m="1" data-i="${i}" ${i < n - 1 ? '' : 'disabled'} aria-label="Descendre dans la liste : ${esc(o.items[x][0])}">↓</button>`}</li>`).join('')}</ol><div class="adt-g-out ${won ? 'ok' : ''}" aria-live="polite">${msg || 'La plus faible en haut, la plus solide en bas.'}</div>${won ? '' : '<button type="button" class="adt-g-go" data-go>Vérifier l\'ordre</button>'}</div></div>`; };
  el.addEventListener('click', e => { if (won) return; const m = e.target.closest('[data-m]'); if (m) { const i = +m.dataset.i, j = i + +m.dataset.m; [ord[i], ord[j]] = [ord[j], ord[i]]; msg = ''; draw(); refocus(el, `[data-i="${j}"][data-m="${m.dataset.m}"]:not(:disabled)`) ; return; }
    if (!e.target.closest('[data-go]')) return; tries++; const bad = ord.findIndex((x, i) => i && ord[i - 1] > x); if (bad < 0) { won = true; msg = `<b>${o.end}</b>`; draw(); solve(); return; }
    msg = `Compare les lignes ${bad} et ${bad + 1}. Laquelle a été obtenue par toi, sans dépendre de la bonne volonté de quelqu'un ?${tries > 2 ? ` Indice : « ${esc(o.items[ord[bad]][0])} » est moins solide que ce qui la précède.` : ''}`; draw(); refocus(el, '[data-go]'); });
  draw();
};

// ===================================================================== 3. Le tirage : deux défis sur soixante dossiers
W.adtTir = (el, o = {}, solve = () => {}) => {
  const N = 60, bad = new Set([31, 38, 42, 44, 47, 49, 51, 52, 54, 55, 57, 58]); let sel = [], log = [], won = false, seed = 3, got = false; const M = { tete: 'Les dix premiers', rand: 'Dix au hasard', last: 'Les dix derniers' };
  const take = m => { if (m === 'tete') return [...Array(10).keys()]; if (m === 'last') return [...Array(10).keys()].map(i => N - 1 - i); const r = rng(seed += 7), a = [...Array(N).keys()]; for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, 10); };
  const draw = () => {
    const rnd = log.filter(x => x[0] === 'rand'), avg = rnd.length ? rnd.reduce((s, x) => s + x[1], 0) / rnd.length * 10 : 0; const last = log[log.length - 1];
    el.innerHTML = `<div class="game adt-gx"><div class="adt-g"><div class="adt-g-case">Soixante départs, rangés par date. Un nouveau prestataire de paie est arrivé en milieu d'année : certains accès ne sont plus coupés.</div><div class="adt-g-dots" role="img" aria-label="Soixante dossiers, ${sel.length} tirés">${[...Array(N).keys()].map(i => `<i class="${sel.includes(i) ? (bad.has(i) ? 'ko' : 'ok') : won && bad.has(i) ? 'hid' : ''}"></i>`).join('')}</div>
      <div class="adt-g-btns">${Object.entries(M).map(([k, t]) => `<button type="button" data-m="${k}">${t}</button>`).join('')}</div><div class="adt-g-out ${won ? 'ok' : ''}" aria-live="polite">${last ? `<b>${last[1]} écart${last[1] > 1 ? 's' : ''} sur 10.</b> ` : ''}${!got ? '<b>Défi 1.</b> Trouve une méthode qui annonce « tout va bien ».' : !won ? `<b>Défi 1 réussi : le rapport serait parfait, et faux.</b> Tout ce qui a changé s'est passé après.<br><b>Défi 2.</b> Tire au hasard, au moins quatre fois. ${rnd.length ? `${rnd.length} tirage${rnd.length > 1 ? 's' : ''}, ${Math.round(avg)} % d'écarts en moyenne.` : ''}` : `<b>Quatre tirages, quatre résultats, et la même histoire.</b> En moyenne ${Math.round(avg)} % d'écarts. La vérité : 12 sur 60, soit 20 %. Un tirage au hasard se trompe un peu, sans tricher. Les derniers dossiers, eux, exagèrent.`}</div>${rnd.length ? `<p class="adt-g-note">Tirages au hasard : ${rnd.map(x => x[1]).join(', ')} écarts sur 10.</p>` : ''}</div></div>`;
  };
  el.addEventListener('click', e => { const t = e.target.closest('[data-m]'); if (!t) return; const m = t.dataset.m; sel = take(m); log.push([m, sel.filter(i => bad.has(i)).length]); if (log[log.length - 1][1] === 0) got = true; const w = got && log.filter(x => x[0] === 'rand').length >= 4; const first = w && !won; won = won || w; draw(); refocus(el, `[data-m="${m}"]`); if (first) solve(); });
  draw();
};

// ===================================================================== 4. Assembler un constat : quatre phrases, quatre places
// opts.rounds = [{ t, f: [critère, fait, cause, conséquence], x: [phrase en trop, pourquoi], w }]
W.adtConst = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const L = ['Critère', 'Fait', 'Cause', 'Conséquence'], all = K.shuffle(r.f.map((t, i) => [t, i]).concat([[r.x[0], 4]])); const put = [null, null, null, null]; let hand = null;
  const draw = () => { const used = put.filter(x => x != null); b.innerHTML = `<div class="adt-g"><div class="adt-g-case">${r.t}</div><div class="adt-g-frag">${all.map((x, i) => (used.includes(i) ? '' : `<button type="button" data-f="${i}" class="${hand === i ? 'on' : ''}" aria-pressed="${hand === i}">${esc(x[0])}</button>`)).join('')}</div><div class="adt-g-four">${L.map((t, i) => `<button type="button" data-s="${i}" class="${put[i] != null ? 'on' : hand != null ? 'hot' : ''}"><b>${t}</b><span>${put[i] != null ? esc(all[put[i]][0]) : hand != null ? 'Poser ici' : 'Choisis d\'abord une phrase'}</span></button>`).join('')}</div><button type="button" class="adt-g-go" data-go ${used.length === 4 ? '' : 'disabled'}>Relire le constat</button></div>`; };
  draw();
  b.addEventListener('click', e => { if (b.dataset.lock) return; const f = e.target.closest('[data-f]'), s = e.target.closest('[data-s]'); if (f) { hand = hand === +f.dataset.f ? null : +f.dataset.f; draw(); refocus(b, hand != null ? `[data-f="${hand}"]` : '[data-f]'); return; }
    if (s) { const i = +s.dataset.s; if (hand != null) { put[i] = hand; hand = null; } else put[i] = null; draw(); refocus(b, `[data-s="${i}"]`); return; }
    if (!e.target.closest('[data-go]')) return; const ok = put.every((x, i) => all[x][1] === i); lock(b); b.querySelectorAll('[data-s]').forEach(x => { const i = +x.dataset.s; x.classList.add(all[put[i]][1] === i ? 'right' : 'wrong'); }); done(ok, `${ok ? '' : `Dans l'ordre : ${r.f.map((t, i) => `<b>${L[i].toLowerCase()}</b>, « ${esc(t)} »`).join(' ; ')}. `}${r.w} En trop : « ${esc(r.x[0])} » ${r.x[1]}`); });
}, solve, o.intro || 'Prends une phrase, puis choisis sa place. Une phrase est en trop.');

// ===================================================================== 5. Couvrir la question : choisir le document dont la période et le sujet conviennent
// opts.rounds = [{ t, from, to (mois 0 à 23), d: [[nom, de, à, sujet]], a, w }]
W.adtCouv = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const pc = m => m / 24 * 100;
  b.innerHTML = `<div class="adt-g"><div class="adt-g-case">${r.t}</div><div class="adt-g-cov"><div class="ax"><span style="left:0">janvier 2026</span><span style="left:50%">janvier 2027</span></div><div class="need"><i style="left:${pc(r.from)}%;width:${pc(r.to - r.from)}%"></i><span>Période de la question</span></div>${r.d.map((d, i) => `<button type="button" data-i="${i}"><b>${esc(d[0])}</b><small>${esc(d[3])}</small><span class="tr"><i class="${d[1] === d[2] ? 'one' : ''}" style="left:${pc(d[1])}%;width:${d[1] === d[2] ? '' : pc(d[2] - d[1]) + '%'}"></i></span></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i; lock(b); b.querySelectorAll('[data-i]').forEach((x, k) => { if (k === r.a) x.classList.add('right'); else if (k === i) x.classList.add('wrong'); }); done(i === r.a, r.w); });
}, solve, o.intro || 'Clique sur le document qui répond à la question. La barre du haut montre la période demandée.');

// ===================================================================== 6. Le dénominateur : le même travail, trois pourcentages
W.adtDeno = (el, o = {}, solve = () => {}) => {
  const P = [['Salariés du siège', 60, 59], ['Boutique et guichet', 40, 34], ['Saisonniers', 45, 18], ['Prestataires', 35, 7]]; const on = new Set([1]); const got = [false, false]; let won = false;
  const draw = () => {
    const n = [...on].reduce((s, i) => s + P[i][1], 0), f = [...on].reduce((s, i) => s + P[i][2], 0), pc = n ? Math.round(f / n * 100) : 0; if (pc >= 95) got[0] = true; if (got[0] && on.size === 4) got[1] = true;
    el.innerHTML = `<div class="game adt-gx"><div class="adt-g"><div class="adt-g-case">« Quel pourcentage de personnes formées ? » demande Gérard. Choisis qui tu comptes.</div><div class="adt-g-list two">${P.map((p, i) => `<button type="button" data-i="${i}" class="${on.has(i) ? 'on' : ''}" aria-pressed="${on.has(i)}"><i></i><span><b>${p[0]}</b><small>${p[2]} formés sur ${p[1]}</small></span></button>`).join('')}</div><div class="adt-g-big" aria-live="polite"><b>${n ? pc + ' %' : '—'}</b><span>${f} formés sur ${n} comptés</span><div><i style="width:${pc}%"></i></div></div><div class="adt-g-out ${got[1] ? 'ok' : ''}">${!got[0] ? '<b>Défi 1.</b> Affiche au moins 95 %, sans former personne.' : !got[1] ? '<b>Défi 1 réussi.</b> Personne n\'a menti : 98 % des gens comptés sont formés. Les autres ont disparu du calcul.<br><b>Défi 2.</b> Affiche la vérité utile à Gérard.' : '<b>66 %, et c\'est le bon chiffre.</b> Il montre où agir : 62 personnes, presque toutes saisonnières ou prestataires. Un pourcentage se lit avec sa population, toujours.'}</div></div></div>`;
    if (got[1] && !won) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t) return; const i = +t.dataset.i; if (on.has(i)) on.delete(i); else on.add(i); draw(); refocus(el, `[data-i="${i}"]`); });
  draw();
};

// ===================================================================== 7. Le seuil : prévenir assez tôt, sans crier au loup
// opts.rounds = [{ t, u, v: [12 valeurs], max, calm, ev, lo, hi, w }]
W.adtSeuil = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const X = i => 26 + i * 48, k = 118 / r.max, Y = n => 128 - n * k; let th = r.max; const M = ADT.MONTH;
  b.innerHTML = `<div class="adt-g"><div class="adt-g-case">${r.t}</div><svg class="adt-g-svg" viewBox="0 0 580 152" role="img" aria-label="Valeurs mensuelles : ${r.v.join(', ')} ${r.u}. Incident en ${M[r.ev]}"><path class="g" d="M10 128H570"/>${r.v.map((n, i) => `<rect data-b="${i}" x="${X(i) - 14}" y="${Y(n)}" width="28" height="${n * k}" rx="3"/><text x="${X(i)}" y="145">${M[i]}</text>`).join('')}<path class="ev" d="M${X(r.ev)} 6V122"/><text class="e" x="${X(r.ev) - 6}" y="15" text-anchor="end">incident</text><path class="th" d="M10 0H570" transform="translate(0 ${Y(th)})"/></svg>
    <label class="adt-g-rng">Seuil d'alerte <input type="range" min="1" max="${r.max}" value="${th}" aria-label="Seuil d'alerte, en ${esc(r.u)}"><output>${th} ${esc(r.u)}</output></label><p class="adt-g-note" data-n aria-live="polite"></p><button type="button" class="adt-g-go" data-go>Garder ce seuil</button></div>`;
  const inp = b.querySelector('input'), out = b.querySelector('output'), nt = b.querySelector('[data-n]');
  const upd = () => { th = +inp.value; out.textContent = `${th} ${r.u}`; b.querySelector('.th').setAttribute('transform', `translate(0 ${Y(th)})`); const al = r.v.map((n, i) => (n >= th ? i : -1)).filter(i => i >= 0); b.querySelectorAll('[data-b]').forEach(x => x.classList.toggle('al', al.includes(+x.dataset.b))); const a = al.find(i => i > r.calm); nt.textContent = `${al.filter(i => i <= r.calm).length} alerte(s) pendant les mois calmes. ${a == null || a >= r.ev ? 'Aucun avertissement avant l\'incident.' : `Premier avertissement : ${M[a]}, ${r.ev - a} mois avant.`}`; };
  inp.addEventListener('input', upd); upd();
  b.querySelector('[data-go]').addEventListener('click', () => { if (b.dataset.lock) return; lock(b); inp.disabled = true; done(th >= r.lo && th <= r.hi, `${r.w} Bon réglage : ${r.lo === r.hi ? r.lo : `entre ${r.lo} et ${r.hi}`} ${r.u}.`); });
}, solve, o.intro || 'Déplace le seuil, à la souris ou avec les flèches. Il doit prévenir au moins un mois avant l\'incident, avec une fausse alerte au plus.');
})(typeof window !== 'undefined' ? window : globalThis);

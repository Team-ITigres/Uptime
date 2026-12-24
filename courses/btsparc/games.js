/* Uptime · Gérer le parc informatique (BTS SIO SISR) — mini-jeux propres au cours (contrat (el, opts, solve)). Styles .gp-g-* (course.css).
   Une réponse se compare toujours par son index, jamais par son texte affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.GP; const { esc } = K, { DT } = X.util, { ic } = X.ui.c;
const card = (t, body) => `<div class="gp-g-card">${t ? `<h4>${t}</h4>` : ''}${body}</div>`;
const mark = (b, a, j) => { b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; if (x.dataset.j === String(a)) x.classList.add('right'); else if (x.dataset.j === String(j)) x.classList.add('wrong'); }); };
// manche à choix unique : html contient des boutons data-j ; r.a est l'index juste
const choice = (b, r, done, html) => { b.innerHTML = `<div class="gp-g">${html}</div>`; b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; mark(b, r.a, t.dataset.j); done(t.dataset.j === String(r.a), r.w); }); };

// ===================================================================== 1. L'étiquette : quel code va dans quel champ ?
// opts.rounds = [{ label: { brand, lines, sticker }, ask, a: index de ligne ou 'st', w }]
W.gpLabel = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => choice(b, r, done,
  `<div class="gp-g-lab">${X.labelHTML(r.label, (h, i) => `<button type="button" data-j="${i}">${h}</button>`)}</div><p class="gp-g-ask">Clique sur ce que tu recopies dans le champ <b>${esc(r.ask)}</b>.</p>`), solve, o.intro || 'Une étiquette, plusieurs codes, un seul bon par champ.');

// ===================================================================== 2. Le tour de la boutique : rapprocher le terrain et la liste
// opts.things = [[étiquette ou '', x, y, icône, lieu]] ; opts.list = [noms présents dans l'outil]
W.gpTour = (el, o = {}, solve = () => {}) => {
  const T = o.things, seen = new Set(), found = new Set(); let msg = 'Clique sur chaque appareil du plan pour lire son étiquette.', ok = true;
  const ghosts = o.list.filter(n => !T.some(t => t[0] === n));
  const paint = () => {
    const all = seen.size === T.length;
    el.innerHTML = `<div class="gp-g"><div class="gp-g-tour"><svg viewBox="0 0 460 290" role="group" aria-label="Plan de la boutique"><rect class="wall" x="4" y="4" width="452" height="282" rx="10"/><path class="wall" d="M300 4v112M300 156v130M300 150h156"/><text x="18" y="26">Surface de vente</text><text x="314" y="26">Bureau</text><text x="314" y="172">Réserve</text>
      ${T.map((t, i) => { const s = seen.has(i), un = s && !o.list.includes(t[0]); return `<g class="dev ${s ? un ? 'un' : 'ok' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${s ? esc(t[0] || 'sans étiquette') : 'Appareil à identifier'}" transform="translate(${t[1]},${t[2]})"><rect x="-19" y="-19" width="38" height="38" rx="9"/><svg x="-11" y="-11" width="22" height="22" viewBox="0 0 24 24">${ic(t[3]).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg><text y="33" text-anchor="middle">${s ? esc(t[0] || 'sans étiquette') : '?'}</text></g>`; }).join('')}</svg>
      <div class="gp-g-list"><h5>Ce que dit l'outil</h5>${o.list.map((n, i) => { const v = T.some((t, k) => t[0] === n && seen.has(k)), g = found.has(n); return `<button type="button" data-n="${i}" class="${v ? 'ok' : g ? 'un' : ''}" ${v || g || !all ? 'disabled' : ''}>${ic(v ? 'ok' : g ? 'warn' : 'search', 'sm')}${esc(n)}</button>`; }).join('')}<p>${seen.size} appareil(s) vu(s) sur ${T.length}</p></div></div><div class="gfb ${ok ? 'ok' : 'no'}">${msg}</div></div>`;
  };
  const visit = i => {
    if (seen.has(i)) return; seen.add(i); const t = T[i]; ok = true;
    msg = !o.list.includes(t[0]) ? `<b>${esc(t[0] || 'Pas d\'étiquette')}</b> : cet appareil existe, mais l'outil l'ignore. Il faudra créer sa fiche.` : `<b>${esc(t[0])}</b> : vu sur place, présent dans l'outil. On pointe.`;
    if (seen.size === T.length) msg += ' <b>Tour terminé.</b> Dans la liste, clique maintenant sur les fiches qui ne correspondent à aucun appareil vu.';
    paint(); const n = el.querySelector(`[data-i="${i}"]`); if (n) n.focus({ preventScroll: true });
  };
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-i]'); if (d) return visit(+d.dataset.i);
    const l = e.target.closest('[data-n]'); if (!l || l.disabled) return; found.add(o.list[+l.dataset.n]); ok = true;
    const end = found.size === ghosts.length; msg = end ? `<b>Rapprochement terminé.</b> ${o.w}` : 'Une fiche sans appareil : elle passera en « À localiser ». Il en reste.'; paint(); if (end) solve();
  });
  el.addEventListener('keydown', e => { const d = e.target.closest('[data-i]'); if (d && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); visit(+d.dataset.i); } });
  paint();
};

// ===================================================================== 3. La vie d'un ordinateur : choisir le statut après chaque événement
// opts.rounds = [{ d: date, e: événement, from: statut actuel, a: index dans X.STATUSES, w }]
W.gpLife = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => choice(b, r, done,
  card(`${ic('pc')} ${esc(o.name || 'AUR-LT-0090')} <small>${esc(r.d)}</small>`, `<p>${r.e}</p><p class="gp-g-from">Statut actuel : <b>${esc(r.from)}</b></p>`) + `<div class="gp-g-ring">${X.STATUSES.map((s, j) => `<button type="button" data-j="${j}" class="${s === r.from ? 'cur' : ''}">${esc(s)}</button>`).join('')}</div>`), solve, o.intro || 'Il arrive quelque chose à cet ordinateur. Quel statut lui donnes-tu maintenant ?');

// ===================================================================== 4. Le préavis : placer la lettre sur la frise
// opts.rounds = [{ t, from, end (dernier jour du contrat), notice (mois), w }]
W.gpNotice = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const span = DT.diff(r.from, r.end), dead = DT.add(DT.addM(DT.add(r.end, 1), -r.notice), -1); let v = Math.round(span * .5);
  b.innerHTML = `<div class="gp-g">${card(esc(r.t), `<dl class="gp-g-kv"><dt>Fin de la période en cours</dt><dd>${DT.fr(r.end)}</dd><dt>Préavis</dt><dd>${r.notice} mois</dd></dl>
    <div class="gp-g-line"><div class="gp-g-bar"><i></i></div><span class="flag" aria-hidden="true">${ic('send', 'sm')}<b></b></span><em>${DT.fr(r.from)}</em><em class="r">${DT.fr(r.end)}</em></div>
    <div class="gp-g-slide"><button type="button" data-s="-1" aria-label="Un jour plus tôt">−1 j</button><input type="range" min="0" max="${span}" value="${v}" aria-label="Date de réception de la lettre"><button type="button" data-s="1" aria-label="Un jour plus tard">+1 j</button><button type="button" class="go">La lettre arrive ce jour-là</button></div>`)}</div>`;
  const range = b.querySelector('input'), flag = b.querySelector('.flag');
  const paint = () => { const d = DT.add(r.from, v); range.value = v; flag.style.left = `${100 * v / span}%`; flag.querySelector('b').textContent = DT.fr(d); range.setAttribute('aria-valuetext', DT.long(d)); b.querySelector('.gp-g-bar i').style.width = `${100 * v / span}%`; };
  range.addEventListener('input', () => { v = +range.value; paint(); });
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const s = e.target.closest('[data-s]'); if (s) { v = Math.max(0, Math.min(span, v + +s.dataset.s)); return paint(); }
    if (!e.target.closest('.go')) return; b.dataset.lock = 1; b.querySelectorAll('button,input').forEach(x => { x.disabled = true; });
    const left = DT.diff(DT.add(r.from, v), dead), ok = left >= 0 && left <= 45;
    done(ok, (left < 0 ? `<b>Trop tard de ${-left} jour${left < -1 ? 's' : ''}.</b> Le contrat repart pour une période. ` : left > 45 ? `<b>Valable, mais très en avance</b> (${left} jours) : tu te prives de temps pour négocier. ` : left === 0 ? '<b>Au jour près.</b> Dans la vraie vie, garde une marge. ' : `<b>À temps, avec ${left} jour${left > 1 ? 's' : ''} de marge.</b> `) + `Dernier jour : ${DT.fr(dead)}. ${r.w}`);
  });
  paint();
}, solve, o.intro || 'Fais glisser la lettre : elle doit arriver avant la date limite, sans partir six mois trop tôt.');

// ===================================================================== 5. Compter les licences : régler le bon nombre
// opts.rounds = [{ t, metric, people: [[prénom, nombre d'appareils, présent en même temps ?]], a, w }]
W.gpSeats = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  let n = 0;
  b.innerHTML = `<div class="gp-g">${card(esc(r.t), `<p>Règle écrite sur la facture : <b>${esc(r.metric)}</b></p><div class="gp-g-people">${r.people.map(([p, k, on]) => `<div class="${on === false ? 'off' : ''}">${ic('user')}<b>${esc(p)}</b><span>${ic('pc', 'sm').repeat(k)}</span>${on === false ? '<small>absent en même temps</small>' : ''}</div>`).join('')}</div>`)}
    <div class="gp-g-step"><span>Licences à acheter</span><button type="button" data-s="-1" aria-label="Une licence de moins">−</button><output aria-live="polite">0</output><button type="button" data-s="1" aria-label="Une licence de plus">+</button><button type="button" class="go">Valider</button></div></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const s = e.target.closest('[data-s]'); if (s) { n = Math.max(0, Math.min(30, n + +s.dataset.s)); b.querySelector('output').textContent = n; return; }
    if (!e.target.closest('.go')) return; b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); b.querySelector('output').classList.add(n === r.a ? 'right' : 'wrong');
    done(n === r.a, `${n === r.a ? '' : `Il en fallait <b>${r.a}</b>. `}${r.w}`);
  });
}, solve, o.intro || 'Même équipe, règles différentes. Règle le nombre de licences, puis valide.');

// ===================================================================== 6. Le constat : rayer ce qui n'est pas un fait
// opts.rounds = [{ t, frags: [[morceau de texte, à rayer ?]], w }]
W.gpFacts = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="gp-g">${card(esc(r.t), `<p class="gp-g-frags">${r.frags.map(([t], i) => `<button type="button" data-f="${i}" aria-pressed="false">${esc(t)}</button>`).join(' ')}</p>`)}<div class="gp-g-foot"><button type="button" class="go">Mon constat est prêt</button></div></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const f = e.target.closest('[data-f]'); if (f) { const on = f.classList.toggle('cut'); f.setAttribute('aria-pressed', on); return; }
    if (!e.target.closest('.go')) return; b.dataset.lock = 1; let ok = true;
    b.querySelectorAll('[data-f]').forEach(x => { x.disabled = true; const want = !!r.frags[+x.dataset.f][1], cut = x.classList.contains('cut'); if (want !== cut) ok = false; x.classList.add(want === cut ? 'right' : 'wrong'); }); b.querySelector('.go').disabled = true; done(ok, r.w);
  });
}, solve, o.intro || 'Clique sur chaque morceau à rayer : une opinion, une supposition, une donnée qui ne te regarde pas.');

// ===================================================================== 7. La trace pour le portfolio : trois lignes à composer
// opts.lines = [{ h, o: [propositions], a, w }]
W.gpTrace = (el, o = {}, solve = () => {}) => {
  const L = o.lines, got = L.map(() => false); let fb = ['ok', 'Choisis, pour chaque ligne, la phrase qu\'un jury pourrait vérifier.'], bad = {};
  const paint = () => { el.innerHTML = `<div class="gp-g gp-g-trace">${L.map((l, i) => `<section class="${got[i] ? 'done' : ''}"><h5>${esc(l.h)}</h5>${got[i] ? `<p>${esc(l.o[l.a])}</p>` : l.o.map((t, j) => `<button type="button" data-l="${i}" data-j="${j}" class="${bad[i + '.' + j] ? 'wrong' : ''}">${esc(t)}</button>`).join('')}</section>`).join('')}<div class="gfb ${fb[0]}">${fb[1]}</div></div>`; };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-l]'); if (!t) return; const i = +t.dataset.l, j = +t.dataset.j, good = j === L[i].a;
    if (good) got[i] = true; else bad[i + '.' + j] = 1; const end = got.every(Boolean);
    fb = [good ? 'ok' : 'no', end ? '<b>Ta trace est prête.</b> Recopie ces lignes dans ton carnet, avec tes mots et la date.' : `<b>${good ? 'Oui.' : 'Pas celle-là.'}</b> ${good ? L[i].w : 'Un jury demandera : quoi exactement, pourquoi, et qu\'est-ce qui le prouve ?'}`]; paint(); if (end) solve();
  });
  paint();
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Prouver qui l'on est (certification CISSP) — mini-jeux propres au cours (contrat : (el, opts, solve)). Styles : .cii-g-*.
   Les réponses se comparent par index ou par calcul (contrôles de fédération, taux d'erreur, horloge de session), jamais par le
   texte affiché : la typographie française modifie les libellés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.CIID; const esc = K.esc, { rate, clock } = X.util;
const fb = (el, ok, h) => K.fb(el, ok, h);
const hit = (e, k) => e.target.closest(`[data-${k}]`);
const shell = (el, intro, body) => { el.innerHTML = `<div class="game cii-g"><p class="cii-g-in">${intro}</p>${body}<div class="gfb" aria-live="polite"></div></div>`; };

// ===================================================================== 1. Le trousseau : deux preuves ne font pas toujours deux facteurs
// opts : { items: [[texte, famille 0 sais | 1 ai | 2 suis, note], …], need: nombre de couples valables, win }
const FAM = ['ce que je sais', 'ce que j\'ai', 'ce que je suis'];
W.ciiDuo = (el, o = {}, solve = () => {}) => {
  let pick = [], done = false; const got = [], bad = [];
  shell(el, 'Choisis deux preuves, puis présente-les ensemble. Il faut trouver trois couples qui font vraiment deux facteurs, et en essayer au moins un qui n\'en fait qu\'un.', '<div class="cii-g-tray"></div><div class="cii-g-bar"><button type="button" class="btn sm" data-go>Présenter ces deux preuves</button></div><ol class="cii-g-found"></ol>');
  const draw = () => {
    el.querySelector('.cii-g-tray').innerHTML = o.items.map((t, i) => `<button type="button" class="cell" data-i="${i}" aria-pressed="${pick.includes(i)}">${esc(t[0])}</button>`).join('');
    el.querySelector('[data-go]').disabled = pick.length !== 2; el.querySelector('.cii-g-found').innerHTML = [...got.map(g => [g, 1]), ...bad.map(g => [g, 0])].map(([g, k]) => `<li class="${k ? 'ok' : 'ko'}">${g.map(i => esc(o.items[i][0])).join(' et ')} : ${k ? 'deux facteurs' : 'un seul facteur'}</li>`).join('');
  };
  el.addEventListener('click', e => {
    const b = hit(e, 'i');
    if (b) { const i = +b.dataset.i, k = pick.indexOf(i); if (k >= 0) pick.splice(k, 1); else pick = pick.slice(-1).concat(i); draw(); const n = el.querySelector(`[data-i="${i}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if (!e.target.closest('[data-go]') || pick.length !== 2) return;
    const p = pick.slice().sort((x, y) => x - y), [a, c] = p.map(i => o.items[i]), two = a[1] !== c[1], L = two ? got : bad, id = p.join(); const old = L.some(g => g.join() === id); if (!old) L.push(p); pick = []; draw();
    const msg = old ? 'Tu as déjà présenté ce couple.' : two ? `Deux familles : ${FAM[a[1]]} et ${FAM[c[1]]}. Un voleur doit réussir deux vols différents. ${a[2] || c[2] || ''}` : `Deux fois ${FAM[a[1]]}. Le même vol emporte les deux.`;
    if (!done && got.length >= 3 && bad.length) { done = true; fb(el, true, `${msg} ${o.win}`); solve(); } else fb(el, two, msg);
  });
  draw(); fb(el, true, 'Quelles preuves un même voleur prendrait-il d\'un coup ?');
};

// ===================================================================== 2. Le seuil : régler une porte, une erreur contre l'autre
// opts.rounds : [{ t: porte, sen, mode, N, far, frr, start, w }] ; la réponse est une plage calculée, ou « aucun réglage »
W.ciiSeuil = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let t = r.start || 40, end = false; const ok = v => { const q = X.B.rates(r.sen, v, r.mode, r.N); return q.far <= r.far && q.frr <= r.frr; }; let any = false; for (let v = 15; v <= 95; v += 0.5) if (ok(v)) any = true;
  b.innerHTML = `<div class="cii-g"><p><b>${esc(r.t)}</b> ${r.mode === '1n' ? `La paume est cherchée parmi ${r.N} inscrits.` : 'La paume est comparée à une seule, celle du badge.'}</p><div class="cii-g-gauge"><div><span>Fausses acceptations</span><b data-far></b><small>au plus ${rate(r.far)}</small></div><div><span>Faux refus</span><b data-frr></b><small>au plus ${rate(r.frr)}</small></div></div><label class="cii-g-range"><span>Seuil <output></output></span><input type="range" min="15" max="95" step="0.5" value="${t}"></label><div class="cii-g-bar"><button type="button" class="btn sm" data-v>Garder ce seuil</button><button type="button" class="btn sm ghost" data-n>Aucun seuil ne convient</button></div></div>`;
  const draw = () => { const q = X.B.rates(r.sen, t, r.mode, r.N), f = b.querySelector('[data-far]'), g = b.querySelector('[data-frr]'); f.textContent = rate(q.far); g.textContent = rate(q.frr); f.className = q.far <= r.far ? 'y' : 'n'; g.className = q.frr <= r.frr ? 'y' : 'n'; b.querySelector('output').textContent = String(t).replace('.', ','); };
  b.addEventListener('input', e => { if (e.target.type === 'range' && !end) { t = +e.target.value; draw(); } });
  b.addEventListener('click', e => { const v = e.target.closest('[data-v]'), n = e.target.closest('[data-n]'); if (end || (!v && !n)) return; end = true; b.querySelectorAll('button, input').forEach(x => { x.disabled = true; }); const good = v ? ok(t) : !any; done(good, `${good ? '' : v ? 'À ce seuil, une des deux limites est dépassée. ' : 'Il existait pourtant une plage qui respecte les deux limites. '}${r.w}`); });
  draw();
}, solve, o.intro || 'Déplace le seuil. Regarde les deux chiffres, pas un seul.');

// ===================================================================== 3. La lettre : lire un message comme l'application devrait le lire
// opts.rounds : [{ k: 'saml' | 'oidc', id: 't1' (journal d'une mission) ou sc: situation du banc, w }]
W.ciiLettre = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const m = X.F.toyMsg(r.k, r.sc), a = m.bad || 'ok'; let end = false;
  // tous les contrôles, montrés après la réponse : on voit aussi ceux que le message passait
  const T = X.F.tests({ k: r.k, chk: {}, skew: 2, keys: ['k25'] }, m, r.sc === 'bis' ? [m.aid] : []);
  b.innerHTML = `<div class="cii-g"><p>Message reçu par <b>${X.F.SP[r.k].n}</b>, dont l'identifiant est <code>${esc(X.F.SP[r.k].id)}</code>. Il est ${clock(m.at)}.</p><div class="cii-g-letter">${X.F.fields(r.k, m).filter(f => f[2]).map(f => `<button type="button" class="cell" data-f="${f[2]}"><code>${esc(f[0])}</code><span>${esc(f[1])}</span></button>`).join('')}</div><div class="cii-g-bar"><button type="button" class="btn sm ghost" data-f="ok">Rien à reprocher</button></div></div>`;
  b.addEventListener('click', e => { const t = hit(e, 'f'); if (!t || end) return; end = true; const g = t.dataset.f === a; b.querySelectorAll('[data-f]').forEach(n => { n.disabled = true; if (n.dataset.f === a) n.classList.add('ok'); else if (n === t) n.classList.add('ko'); }); b.querySelector('.cii-g-letter').insertAdjacentHTML('afterend', `<ul class="cii-g-found">${T.map(t => `<li class="${t.ok ? 'ok' : 'ko'}">${esc(X.F.CHK[t.id][0])} : ${esc(t.t)}</li>`).join('')}</ul>`); done(g, r.w); });
}, solve, 'Clique sur la ligne qui doit faire refuser le message. S\'il n\'y en a pas, dis-le.');

// ===================================================================== 4. L'horloge : à quelle heure la session tombe-t-elle ?
// opts.rounds : [{ start (min), idle, abs (min), acts: [minutes], opts: [minutes], w }] ; la fin est calculée
const endOf = r => { let last = r.start; const cap = r.start + r.abs; for (const a of r.acts) { if (a >= cap) break; if (a - last >= r.idle) return last + r.idle; last = a; } return Math.min(cap, last + r.idle); };
X.endOf = endOf; const hh = m => X.util.hm(m);
W.ciiHorloge = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const fin = endOf(r); let end = false, choice = null; const t0 = r.start - 15, t1 = Math.max(...r.opts, ...r.acts) + 25, px = m => 14 + (m - t0) / (t1 - t0) * 612;
  const draw = () => { b.innerHTML = `<div class="cii-g"><p>Connexion à <b>${hh(r.start)}</b>. Sans activité : <b>${r.idle} minutes</b>. Au plus : <b>${r.abs % 60 ? hh(r.abs) : r.abs / 60 + ' heures'}</b>. Gestes : ${r.acts.map(hh).join(', ')}.</p><svg class="cii-g-day" viewBox="0 0 640 86" role="img" aria-label="Gestes à ${r.acts.map(hh).join(', ')}"><path d="M14 42h612"/>${end ? `<path class="y" d="M${px(r.start)} 42H${px(fin)}"/>` : ''}<circle class="s" cx="${px(r.start)}" cy="42" r="8"/>${r.acts.map(a => `<circle class="${end && a > fin ? 'off' : ''}" cx="${px(a)}" cy="42" r="6"/>`).join('')}<text x="4" y="22" style="text-anchor:start">connexion</text>${r.acts.map((a, i) => `<text class="t" x="${px(a)}" y="${i % 2 ? 80 : 66}">${hh(a)}</text>`).join('')}</svg><p>À quelle heure la session se ferme-t-elle ?</p><div class="cii-g-bar">${r.opts.map(m => `<button type="button" class="cell ${end ? m === fin ? 'ok' : m === choice ? 'ko' : '' : ''}" data-h="${m}" ${end ? 'disabled' : ''}>${hh(m)}</button>`).join('')}</div></div>`; };
  b.addEventListener('click', e => { const t = hit(e, 'h'); if (!t || end) return; end = true; choice = +t.dataset.h; draw(); done(choice === fin, r.w); });
  draw();
}, solve, 'Deux horloges tournent en même temps. La première arrivée l\'emporte.');

// ===================================================================== 5. Le bureau du décideur : une décision, puis la phrase qui la porte
/* opts : { doc: HTML où chaque phrase citable est notée [[n|texte]], rounds: [{ q, o: [propositions], a, m: [numéros de phrases acceptées], w }] }
   Il faut la bonne décision et une phrase qui la justifie : l'une sans l'autre ne compte pas. */
W.ciiDecide = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  let c = null, m = null, end = false; const ord = K.shuffle(r.o.map((_, i) => i)); const doc = o.doc.replace(/\[\[(\d+)\|([^\]]+)\]\]/g, (z, n, t) => `<mark role="button" tabindex="0" data-m="${n}" aria-pressed="false">${t}</mark>`);
  b.innerHTML = `<div class="cii-g"><div class="cii-g-dec"><div class="doc">${doc}</div><div class="opts"><b>${r.q}</b>${ord.map(i => `<button type="button" class="cell" data-c="${i}" aria-pressed="false">${esc(r.o[i])}</button>`).join('')}<button type="button" class="btn sm" data-v disabled>Décider, avec cette phrase</button></div></div></div>`;
  const paint = () => { b.querySelectorAll('[data-c]').forEach(n => { const i = +n.dataset.c; n.setAttribute('aria-pressed', i === c); if (end) { n.disabled = true; if (i === r.a) n.classList.add('ok'); else if (i === c) n.classList.add('ko'); } }); b.querySelectorAll('mark').forEach(n => { const on = end ? r.m.includes(+n.dataset.m) : +n.dataset.m === m; n.classList.toggle('on', on); n.setAttribute('aria-pressed', on); }); const v = b.querySelector('[data-v]'); v.disabled = end || c == null || m == null; };
  const mark = n => { if (end) return; m = +n.dataset.m; paint(); };
  b.addEventListener('click', e => {
    const k = hit(e, 'm'), q = hit(e, 'c'); if (k) mark(k); else if (q && !end) { c = +q.dataset.c; paint(); }
    else if (e.target.closest('[data-v]') && c != null && m != null && !end) { end = true; const oc = c === r.a, om = r.m.includes(m); paint(); done(oc && om, `${oc && !om ? 'La décision est bonne, mais cette phrase ne la porte pas. ' : ''}${r.w}`); }
  });
  b.addEventListener('keydown', e => { const k = hit(e, 'm'); if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mark(k); } });
}, solve, 'Choisis une décision, puis clique sur la phrase du document qui la justifie.');
})(typeof window !== 'undefined' ? window : globalThis);

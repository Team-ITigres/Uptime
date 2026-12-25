/* Uptime · Droit, vie privée et types d'enquête — mini-jeux propres au cours (contrat (el, opts, solve)). Styles .jx-g-* dans course.css.
   Les vérifications comparent des index ou des identifiants, jamais un texte affiché (l'application y ajoute des espaces insécables). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, DR = G.DRO; const { esc } = K;
const lock = b => { b.dataset.lock = 1; b.querySelectorAll('button,input').forEach(x => { x.disabled = true; }); };
const focus = (el, q) => { const f = el.querySelector(q); if (f) f.focus(); };

// ===================================================================== 1. Les calques : poser tous les droits applicables, rien de plus
// opts.rounds = [{ t, a: [identifiants de lois], w }] ; opts.laws = lois proposées
W.jxLaw = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const cur = new Set(), list = o.laws || Object.keys(DR.LAWS);
  const draw = () => { b.innerHTML = `<div class="jx-g"><div class="jx-g-case">${r.t}</div><div class="jx-g-row" role="group" aria-label="Droits applicables">${list.map(k => `<button type="button" data-l="${k}" class="l-${DR.LAWS[k].c} ${cur.has(k) ? 'on' : ''}" aria-pressed="${cur.has(k)}"><b>${DR.LAWS[k].n}</b><small>${esc(DR.LAWS[k].where)}</small></button>`).join('')}</div><button type="button" class="jx-g-go" data-go ${cur.size ? '' : 'disabled'}>${cur.size ? `Valider ${cur.size} calque${cur.size > 1 ? 's' : ''}` : 'Pose au moins un calque'}</button></div>`; };
  draw();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('[data-l]'); if (t) { const k = t.dataset.l; cur.has(k) ? cur.delete(k) : cur.add(k); draw(); focus(b, `[data-l="${k}"]`); return; }
    if (!e.target.closest('[data-go]') || !cur.size) return; lock(b); b.querySelectorAll('[data-l]').forEach(x => { const k = x.dataset.l, ok = r.a.includes(k); if (ok && cur.has(k)) x.classList.add('right'); else if (ok) x.classList.add('miss'); else if (cur.has(k)) x.classList.add('wrong'); });
    done(cur.size === r.a.length && r.a.every(k => cur.has(k)), r.w);
  });
}, solve, o.intro || 'Pose chaque calque qui s\'applique. Un calque oublié ou en trop fait échouer la manche.');

// ===================================================================== 2. Les horloges : un curseur, quatre délais partis à deux moments différents
// défis successifs : trouver une heure où l'état demandé est vrai
W.jxClock = (el, o = {}, solve = () => {}) => {
  const C = [['ct', 'Contrat : 24 h', 0, 24], ['eu', 'CNIL : 72 h', 5, 72], ['us', 'Californie : 30 jours', 5, 720]]; const left = (c, t) => c[2] + c[3] - t;
  const Q = [
    { q: 'Trouve une heure où le contrat court déjà, alors que la CNIL n\'attend encore rien.', f: t => t < 5, w: 'De 9 h à 14 h, Aurora a un soupçon. Le contrat le vise, la loi attend une certitude raisonnable.' },
    { q: 'Trouve une heure où le contrat est en retard, et la CNIL encore dans les temps.', f: t => t > 24 && t <= 77, w: 'C\'est là que se perdent les équipes qui ne connaissent que le délai de 72 heures.' },
    { q: 'Trouve la dernière heure possible pour notifier la CNIL.', f: t => t === 77, w: 'Cinq heures de vérification, puis 72 heures. Le vendredi 26 mars, à 14 heures.' },
  ];
  let t = 12, i = 0, won = false, msg = '';
  const lab = () => DR.util.stamp(t);
  el.innerHTML = `<div class="game jx-gx"><div class="jx-g"><div class="jx-g-case" data-q></div><label><span data-t></span><input type="range" min="0" max="110" step="1" value="${t}"></label><div class="jx-g-clk" data-c aria-hidden="true"></div><button type="button" class="jx-g-go" data-go>C'est cette heure-là</button><div class="jx-g-out" data-o aria-live="polite" hidden></div></div></div>`;
  const inp = el.querySelector('input'), $ = q => el.querySelector(q);
  const draw = () => {
    $('[data-q]').innerHTML = won ? '<b>Trois défis réussis.</b> Continue à bouger le curseur si tu veux.' : `<b>Défi ${i + 1} sur ${Q.length}.</b> ${Q[i].q}`; $('[data-t]').textContent = `${lab()}, ${t} h après le message`; inp.setAttribute('aria-valuetext', lab());
    $('[data-c]').innerHTML = C.map(c => { const l = left(c, t), on = t >= c[2]; return `<div class="l-${c[0]} ${l < 0 ? 'gone' : ''}"><b>${c[1]}</b><span><i style="width:${on ? Math.max(0, Math.min(100, l / c[3] * 100)) : 100}%;opacity:${on ? 1 : .3}"></i></span><small>${!on ? 'pas partie' : l < 0 ? 'dépassé' : l >= 72 ? Math.floor(l / 24) + ' j' : l + ' h'}</small></div>`; }).join('');
    const x = $('[data-o]'); x.hidden = !msg; x.innerHTML = msg;
  };
  inp.addEventListener('input', () => { t = +inp.value; msg = ''; $('[data-o]').className = 'jx-g-out'; draw(); });
  $('[data-go]').addEventListener('click', () => { if (won) return; const ok = Q[i].f(t); $('[data-o]').className = 'jx-g-out ' + (ok ? 'ok' : 'ko'); msg = ok ? Q[i].w : 'Pas à cette heure. Regarde quelle barre est vide, et laquelle n\'est pas encore partie.'; if (ok && ++i === Q.length) { won = true; $('[data-go]').disabled = true; } draw(); if (won) solve(); });
  draw();
};

// ===================================================================== 3. La balance : atteindre le niveau exigé sans pièce viciée ni doublon
// opts.rounds = [{ q, name, need, ev: [[texte, poids, défaut éventuel, source]] }]
W.jxScale = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const cur = new Set(); const calc = () => { const s = {}; let bad = null; cur.forEach(i => { const e = r.ev[i]; if (e[2]) bad = bad || e[2]; const k = e[3] || 's' + i; s[k] = Math.max(s[k] || 0, e[1]); }); return { w: Object.values(s).reduce((a, x) => a + x, 0), bad }; };
  const draw = () => { const c = calc(); b.innerHTML = `<div class="jx-g"><div class="jx-g-case">${r.q}<br><b>${esc(r.name)}</b></div><div class="jx-g-two">${DR.balance(c.w, r.need)}<div class="jx-g-col" role="group" aria-label="Pièces">${r.ev.map((e, i) => `<button type="button" data-i="${i}" class="${cur.has(i) ? 'on' : ''}" aria-pressed="${cur.has(i)}">${esc(e[0])}</button>`).join('')}</div></div><button type="button" class="jx-g-go" data-go ${cur.size ? '' : 'disabled'}>Présenter ce dossier</button></div>`; };
  draw();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('[data-i]'); if (t) { const i = +t.dataset.i; cur.has(i) ? cur.delete(i) : cur.add(i); draw(); focus(b, `[data-i="${i}"]`); return; }
    if (!e.target.closest('[data-go]') || !cur.size) return; const c = calc(); lock(b); b.querySelectorAll('[data-i]').forEach(x => { const i = +x.dataset.i; if (cur.has(i)) x.classList.add(r.ev[i][2] ? 'wrong' : 'right'); });
    done(!c.bad && c.w >= r.need, c.bad ? `Le dossier tombe : ${c.bad}` : c.w >= r.need ? r.w : `Le plateau s'arrête à ${c.w}, il fallait ${r.need}. ${r.low || 'Deux copies d\'une même source pèsent une seule fois.'}`);
  });
}, solve, o.intro || 'Ajoute des pièces sur le plateau. Les poids sont inventés pour l\'exercice.');

// ===================================================================== 4. La clause : cliquer les mots qui engagent, ou qui trompent
// opts = { intro, parts: [[texte, vrai ? , explication]], end }
W.jxClause = (el, o = {}, solve = () => {}) => {
  const hit = new Set(), no = new Set(), n = o.parts.filter(p => p[1]).length; let msg = o.intro, won = false;
  const draw = () => { el.innerHTML = `<div class="game jx-gx"><div class="jx-g"><p class="jx-g-text">${o.parts.map((p, i) => (p[2] ? `<button type="button" data-i="${i}" class="${hit.has(i) ? 'right' : no.has(i) ? 'wrong' : ''}">${esc(p[0])}</button>` : esc(p[0]))).join(' ')}</p><div class="jx-g-out ${won ? 'ok' : ''}" aria-live="polite">${msg}<br><small>${hit.size} trouvé${hit.size > 1 ? 's' : ''} sur ${n}</small></div></div></div>`; };
  el.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || won) return; const i = +t.dataset.i, p = o.parts[i]; (p[1] ? hit : no).add(i); msg = p[2]; if (hit.size === n) { won = true; msg += `<br><b>${o.end}</b>`; } draw(); focus(el, `[data-i="${i}"]`); if (won) solve(); });
  draw();
};

// ===================================================================== 5. Le poste-frontière : une donnée part, quelle porte prend-elle ?
// opts.rounds = [{ from, to, t, a, w }] ; portes fixes
const GATES = [['Libre passage', 'même espace juridique'], ['Pays reconnu', 'décision d\'adéquation'], ['Garantie écrite', 'clauses types et évaluation'], ['Porte fermée', 'l\'envoi n\'a pas lieu d\'être']];
W.jxGate = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  b.innerHTML = `<div class="jx-g"><div class="jx-g-case"><b>${esc(r.from)} vers ${esc(r.to)}</b><br>${r.t}</div><div class="jx-g-row">${GATES.map((g, i) => `<button type="button" data-i="${i}"><b>${g[0]}</b><small>${g[1]}</small></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i; lock(b); b.querySelectorAll('[data-i]').forEach((x, k) => { if (k === r.a) x.classList.add('right'); else if (k === i) x.classList.add('wrong'); }); done(i === r.a, r.w); });
}, solve, o.intro || 'Choisis la porte la plus simple qui soit permise.');

// ===================================================================== 6. Cinq enquêteurs à la porte : qui pose cette question ?
// opts.rounds = [{ q, a: index dans KINDS, w }]
const KINDS = [['adm', 'Administrative', 'l\'entreprise elle-même'], ['pen', 'Pénale', 'police et procureur'], ['civ', 'Civile', 'deux parties, un juge'], ['reg', 'Réglementaire', 'une autorité de contrôle'], ['ind', 'D\'un secteur', 'une profession']];
W.jxWho = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  b.innerHTML = `<div class="jx-g"><div class="jx-g-case">« ${r.q} »</div><div class="jx-g-row">${KINDS.map((k, i) => `<button type="button" data-i="${i}"><b>${k[1]}</b><small>${k[2]}</small></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i; lock(b); b.querySelectorAll('[data-i]').forEach((x, k) => { if (k === r.a) x.classList.add('right'); else if (k === i) x.classList.add('wrong'); }); done(i === r.a, r.w); });
}, solve, o.intro || 'Écoute la question : elle dit quel type d\'enquête vient d\'entrer.');

// ===================================================================== 7. Déposer ou montrer : deux dates à placer, un droit à ne pas perdre
W.jxNovel = (el, o = {}, solve = () => {}) => {
  const S = { dep: 9, sal: 5 }; const D = ['1er avril', '5 avril', '8 avril', '12 avril', '15 avril', '20 avril (salon)', '26 avril', '3 mai', '17 mai', '1er juin']; let bad = false, won = false;
  const line = (k, t) => `<label style="display:block;margin-bottom:14px">${t} : <b data-v="${k}"></b><input type="range" min="0" max="9" value="${S[k]}" data-k="${k}"></label>`;
  el.innerHTML = `<div class="game jx-gx"><div class="jx-g">${line('dep', 'Dépôt de la demande de brevet')}${line('sal', 'Première présentation publique')}<div class="jx-g-out" data-o aria-live="polite"></div><p class="jx-g-note" data-n></p></div></div>`;
  const draw = () => {
    const ok = S.dep < S.sal; if (!ok) bad = true; const first = ok && bad && !won; if (first) won = true;
    ['dep', 'sal'].forEach(k => { el.querySelector(`[data-v="${k}"]`).textContent = D[S[k]]; el.querySelector(`[data-k="${k}"]`).setAttribute('aria-valuetext', D[S[k]]); });
    const x = el.querySelector('[data-o]'); x.className = 'jx-g-out ' + (ok ? 'ok' : 'ko'); x.innerHTML = ok ? '<b>L\'invention est encore nouvelle au jour du dépôt.</b> Tu peux la montrer ensuite sans perdre ce droit.' : '<b>L\'invention a déjà été vue.</b> En Europe, elle n\'est plus nouvelle : la demande sera refusée. Certains pays, dont les États-Unis, laissent un délai de grâce. Ne compte pas dessus.';
    el.querySelector('[data-n]').textContent = won ? 'Tu as vu les deux situations. Le secret d\'affaires, lui, meurt le jour de la présentation, dépôt ou pas.' : 'Défi : déplace les curseurs jusqu\'à sauver l\'invention.';
    if (first) solve();
  };
  el.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; S[k] = +e.target.value; draw(); });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

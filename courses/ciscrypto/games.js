/* Uptime · Cryptographie (CISSP 3.6 et 3.7) — mini-jeux propres au cours.
   cryTerm : petit terminal guidé (le vrai moteur du cours) ; cryRoue : la roue de César ; cryChoix : le bon mécanisme pour un besoin ;
   cryIndice : nommer l'attaque avec le moins d'indices possible ; cryVie : faire passer une clé d'un état à l'autre ;
   cryPoids : à force égale, quelles tailles de clé ? ; cryDecide : décisions liées à des documents.
   Les réponses se comparent par index, jamais par texte affiché. */
(function (G) {
'use strict';
const X = G.CRY, E = G.ENGINE, K = G.GAMEKIT; const h = X.util.esc;
const q = (el, s) => el.querySelector(s), qa = (el, s) => [...el.querySelectorAll(s)];
const say = (el, k, t) => { const f = q(el, '.cry-g-fb'); if (f) { f.className = 'cry-g-fb ' + k; f.innerHTML = t; } };
const frame = (el, body, first = '') => { el.innerHTML = `<div class="cry-root cry-g">${body}<div class="cry-g-fb" role="status" aria-live="polite">${first}</div></div>`; return el.firstChild; };
const steps = (n, i) => `<div class="cry-g-st" aria-label="Manche ${Math.min(i + 1, n)} sur ${n}">${Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'ok' : k === i ? 'on' : ''}"></i>`).join('')}</div>`;
const bt = (t, a, c = '') => `<button type="button" class="cry-b ${c}" ${a}>${t}</button>`;
// bouton « suite » ajouté après une bonne réponse ; à la dernière manche, le jeu est gagné
const suite = (r, last, solve, next, label = 'Suite') => { if (last) { solve(); return; } const b = document.createElement('button'); b.type = 'button'; b.className = 'cry-b cry-b-pri'; b.dataset.next = '1'; b.textContent = label; b.onclick = next; const w = document.createElement('div'); w.className = 'cry-acts'; w.appendChild(b); r.appendChild(w); b.focus({ preventScroll: true }); };

// ------------------------------------------------------------------ petit terminal guidé
// opts : { pre?: ['exports'], run?: ['cd exports'], tasks: [{ t, cmd, c: (L, S, line, out) => bool, ok }] }
G.GAMES.cryTerm = (el, o = {}, solve = () => {}) => {
  const L = E.createLab({ setup: L0 => (o.pre || []).forEach(p => X.pre[p](L0)) }); const S = E.session(L, 'jeu'); (o.run || []).forEach(c => E.exec(S, c)); L.ev = [];
  let i = 0, ask = null, secret = false, done = false, hp = -1; const hist = [], T = o.tasks || [];
  const r = frame(el, `<ol class="cry-gt-l">${T.map(t => `<li><span>${t.t}</span></li>`).join('')}</ol><div class="cry-gt"><div class="cry-gt-s" role="log" tabindex="0" aria-label="Sortie du terminal"></div><form class="cry-gt-f"><label></label><input aria-label="Commande" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"></form></div><div class="cry-acts">${bt('Montre-moi la commande', 'data-show')}</div>`, 'Tape la commande, puis Entrée. Tu ne peux rien casser.');
  const scr = q(r, '.cry-gt-s'), inp = q(r, 'input'), lab = q(r, 'label');
  const out = (t, c) => { for (const l of String(t).split('\n')) { const d = document.createElement('div'); d.className = c || E.classify(l) || ''; d.textContent = l || ' '; scr.appendChild(d); } scr.scrollTop = scr.scrollHeight; };
  const paint = () => { lab.textContent = ask || E.prompt(S); inp.type = secret ? 'password' : 'text'; qa(r, '.cry-gt-l li').forEach((li, k) => { li.className = k < i ? 'ok' : k === i ? 'on' : ''; }); };
  q(r, 'form').addEventListener('submit', e => {
    e.preventDefault(); const line = inp.value; inp.value = ''; hp = -1; if (line && !secret) hist.push(line); out(lab.textContent + (secret ? '' : line), 'cmd'); const x = E.exec(S, line); if (x.clear) scr.innerHTML = ''; if (x.out) out(x.out); ask = x.ask || null; secret = !!(ask && x.secret);
    let moved = false; while (!done && T[i] && T[i].c(L, S, line.trim(), x.out || '')) { say(el, 'ok', T[i].ok || 'Exact.'); i++; moved = true; if (i >= T.length) { done = true; q(r, '[data-show]').hidden = true; solve(); } }
    if (!moved && !done && line.trim() && !ask) say(el, '', `Toujours à faire : ${T[i].t}`); paint();
  });
  inp.addEventListener('keydown', e => { if (e.key === 'Tab' && inp.value) { const c = E.complete(S, inp.value); if (c) { e.preventDefault(); inp.value = c; } } else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = hp < 0 ? hist.length - 1 : Math.max(0, hp - 1); inp.value = hist[hp]; } else if (e.key === 'ArrowDown' && hp >= 0) { e.preventDefault(); hp++; inp.value = hist[hp] || ''; if (hp >= hist.length) hp = -1; } });
  q(r, '[data-show]').addEventListener('click', () => { if (T[i]) { say(el, '', `Tape : <code>${h(T[i].cmd)}</code>`); inp.focus(); } }); scr.addEventListener('click', () => { if (!String(getSelection())) inp.focus({ preventScroll: true }); }); paint();
};

// ------------------------------------------------------------------ la roue de César : 25 essais, pas un de plus
G.GAMES.cryRoue = (el, o = {}, solve = () => {}) => {
  const clair = o.clair || 'LA REUNION EST A NEUF HEURES', k0 = o.k || 5, c = X.anc.shift(clair, k0); let k = 0, won = false;
  const r = frame(el, `<div class="cry-pre">${h(c)}</div><label class="cry-f"><span data-l>Recul : 0 rang</span><input type="range" min="0" max="25" value="0"></label><div class="cry-reveal"><small>Texte obtenu</small><b></b></div>`, 'Fais glisser jusqu’à lire du français.');
  const draw = () => { q(r, '[data-l]').textContent = `Recul : ${k} rang${k > 1 ? 's' : ''}`; q(r, '.cry-reveal b').textContent = X.anc.shift(c, -k); if (k === k0 && !won) { won = true; say(el, 'ok', '<b>Lu.</b> Il n’y avait que 25 clés utiles : tu les as presque toutes essayées, sans rien savoir du message. C’est une attaque par <b>force brute</b>.'); solve(); } };
  q(r, 'input').addEventListener('input', e => { k = +e.target.value; draw(); }); draw();
};

// ------------------------------------------------------------------ un besoin, un mécanisme
const OUTILS = ['AES-GCM', 'HMAC-SHA-256', 'Signature', 'Argon2id', 'SHA-256', 'Échange de clés hybride'];
G.GAMES.cryChoix = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0; const draw = () => { const c = R[i]; let bon = false; const r = frame(el, `${steps(R.length, i)}<p class="cry-g-q">${c.q}</p><div class="cry-gchoix">${OUTILS.map((t, k) => bt(t, `data-k="${k}"`)).join('')}</div>`, 'Quel mécanisme répond au besoin, sans en faire trop ?'); qa(r, '[data-k]').forEach(b => b.addEventListener('click', () => { if (bon) return; const k = +b.dataset.k; if (k === c.a) { bon = true; b.classList.add('ok'); say(el, 'ok', c.w); qa(r, '[data-k]').forEach(z => { z.disabled = true; }); suite(r, i === R.length - 1, solve, () => { i++; draw(); }, 'Besoin suivant'); } else { b.classList.add('no'); say(el, 'no', (c.n && c.n[k]) || 'Ce mécanisme ne couvre pas ce que la phrase demande. Relis-la.'); } })); }; draw();
};

// ------------------------------------------------------------------ nommer l'attaque avec le moins d'indices possible
// rounds : [{ a: 'mitm', i: [indice 1, indice 2, indice 3] }], opts proposées tirées des fiches
G.GAMES.cryIndice = (el, o = {}, solve = () => {}) => {
  const R = o.rounds, A = X.cel.ATT; let i = 0, vus = 1, pts = 0; const prop = c => { const P = c.o.slice(); if (!P.includes(c.a)) P.push(c.a); return Object.keys(A).filter(k => P.includes(k)); };
  const draw = () => { const c = R[i]; let bon = false; const r = frame(el, `${steps(R.length, i)}<ol class="cry-gt-l">${c.i.slice(0, vus).map((t, k) => `<li class="${k === vus - 1 ? 'on' : 'ok'}"><span>${t}</span></li>`).join('')}</ol><div class="cry-acts">${vus < c.i.length ? bt('Un indice de plus', 'data-plus') : ''}</div><div class="cry-gchoix">${prop(c).map(k => bt(A[k], `data-k="${k}"`)).join('')}</div>`, `Dossier ${i + 1}. ${vus === 1 ? 'Avec un seul indice, c’est un pari ; demande la suite si tu hésites.' : 'De quoi l’attaquant dispose-t-il ?'}`);
    const p = q(r, '[data-plus]'); if (p) p.addEventListener('click', () => { vus++; draw(); const z = q(el, '[data-plus]') || q(el, '[data-k]'); z.focus({ preventScroll: true }); });
    qa(r, '[data-k]').forEach(b => b.addEventListener('click', () => { if (bon) return; if (b.dataset.k === c.a) { bon = true; pts += 4 - vus; b.classList.add('ok'); qa(r, '[data-k]').forEach(z => { z.disabled = true; }); if (p) p.disabled = true; say(el, 'ok', `<b>${A[c.a]}</b>, ${X.FICHES[c.a].fr.toLowerCase()}. ${c.w} ${i === R.length - 1 ? `<br><b>${pts} points sur ${R.length * 3}.</b> Le détail de chaque fiche reste dans la Cellule.` : ''}`); suite(r, i === R.length - 1, solve, () => { i++; vus = 1; draw(); }, 'Dossier suivant'); } else { b.classList.add('no'); b.disabled = true; say(el, 'no', `Pour « ${A[b.dataset.k]} », l’attaquant disposerait de ceci : ${X.FICHES[b.dataset.k].a.toLowerCase()}. Est-ce le cas ici ?`); } })); };
  draw();
};

// ------------------------------------------------------------------ la vie d'une clé
const VIE = [
  { s: 'attente', q: 'La clé KEK-DOS-01 vient d’être créée dans le coffre. La mise en service est prévue lundi, et nous sommes lundi.', a: 'active', w: 'Elle peut désormais protéger de nouvelles clés de dossiers.' },
  { s: 'active', q: 'Une alerte signale un accès étrange au coffre. L’enquête prendra deux jours. Rien n’est encore établi.', a: 'suspendue', w: 'On arrête de l’employer le temps du doute, sans la condamner : la suspension se défait.' },
  { s: 'suspendue', q: 'Fausse alerte : c’était un test de Quentin, tracé et approuvé.', a: 'active', w: 'Le doute est levé, elle reprend son service.' },
  { s: 'active', q: 'Ses douze mois de service sont finis. KEK-DOS-02 prend la suite ce matin.', a: 'desactivee', w: 'Elle ne protège plus rien de neuf, mais ouvre encore ce qu’elle a enveloppé.' },
  { s: 'desactivee', q: 'On retrouve une copie de KEK-DOS-01 dans un vieux courriel.', a: 'compromise', w: 'Même hors service, elle ouvre encore d’anciennes données : son état doit le dire.' },
  { s: 'compromise', q: 'Toutes les données qu’elle protégeait ont été rechiffrées avec des clés neuves.', a: 'detruite', w: 'Plus rien n’en dépend. On détruit toutes ses copies, et on garde sa fiche pour l’audit.' },
];
G.GAMES.cryVie = (el, o = {}, solve = () => {}) => {
  const S = X.reg.ETATS, P = X.reg.PASSAGES; let i = 0; const draw = () => { const c = VIE[i]; let bon = false; const r = frame(el, `${steps(VIE.length, i)}<p class="cry-g-q">${c.q}</p><div class="cry-gkey"><div><small>État actuel</small><b>${S[c.s].n}</b><small>${S[c.s].d}</small></div></div><h4>Nouvel état</h4><div class="cry-gchoix">${Object.keys(S).filter(k => k !== c.s).map(k => bt(S[k].n, `data-k="${k}"`)).join('')}</div>`, 'Où cet événement conduit-il la clé ?'); qa(r, '[data-k]').forEach(b => b.addEventListener('click', () => { if (bon) return; const k = b.dataset.k; if (k === c.a) { bon = true; b.classList.add('ok'); qa(r, '[data-k]').forEach(z => { z.disabled = true; }); say(el, 'ok', c.w); suite(r, i === VIE.length - 1, solve, () => { i++; draw(); }, 'Événement suivant'); } else { b.classList.add('no'); say(el, 'no', !P[c.s].includes(k) ? `De « ${S[c.s].n} » à « ${S[k].n} », on ne passe pas directement pour une clé de ce type.` : `« ${S[k].n} » : ${S[k].d.charAt(0).toLowerCase() + S[k].d.slice(1)} Est-ce ce que demande la situation ?`); } })); }; draw();
};

// ------------------------------------------------------------------ à force égale : trois curseurs à aligner
const FORCE = { sym: [[80, '2TDEA'], [112, 'TDEA à 3 clés'], [128, 'AES-128'], [192, 'AES-192'], [256, 'AES-256']], rsa: [[80, 'RSA 1 024'], [112, 'RSA 2 048'], [128, 'RSA 3 072'], [192, 'RSA 7 680'], [256, 'RSA 15 360']], ec: [[80, '160 bits'], [112, 'P-224'], [128, 'P-256'], [192, 'P-384'], [256, 'P-521']] };
G.GAMES.cryPoids = (el, o = {}, solve = () => {}) => {
  const V = { sym: 4, rsa: 1, ec: 0 }, B = [128, 192]; let i = 0; const nom = { sym: 'Symétrique', rsa: 'RSA', ec: 'Courbe elliptique' };
  const r = frame(el, `${steps(2, 0)}<p class="cry-g-q"></p><div class="cry-poids">${Object.keys(V).map(k => `<label><span>${nom[k]}</span><output></output><input type="range" min="0" max="4" value="${V[k]}" data-k="${k}" aria-label="${nom[k]}"></label>`).join('')}</div><div class="cry-acts">${bt('Comparer', 'data-go', 'cry-b-pri')}</div>`, 'Règle les trois familles pour obtenir la même force.');
  const draw = () => { q(r, '.cry-g-q').innerHTML = `Vise <b>${B[i]} bits de force</b> partout : ${i ? 'un secret à garder très longtemps.' : 'le choix courant d’aujourd’hui.'}`; q(r, '.cry-g-st').outerHTML = steps(2, i); for (const k in V) q(r, `[data-k=${k}]`).parentNode.querySelector('output').textContent = FORCE[k][V[k]][1]; };
  qa(r, 'input').forEach(z => z.addEventListener('input', () => { V[z.dataset.k] = +z.value; draw(); }));
  q(r, '[data-go]').addEventListener('click', () => { const F = Object.keys(V).map(k => [k, FORCE[k][V[k]][0]]), min = Math.min(...F.map(f => f[1])); if (F.every(f => f[1] === B[i])) { if (i) { say(el, 'ok', 'RSA grossit vite : 7 680 bits pour égaler une courbe de 384. C’est pour cela que les protocoles récents ont choisi les courbes. Face à un ordinateur quantique, en revanche, aucune de ces deux colonnes ne tient.'); q(r, '[data-go]').disabled = true; solve(); } else { i = 1; draw(); say(el, 'ok', 'AES-128, RSA 3 072 et P-256 se valent. Deuxième palier.'); } } else say(el, 'no', `La chaîne vaut son maillon le plus faible : ${min} bits, à cause de : ${F.filter(f => f[1] === min).map(f => nom[f[0]]).join(', ')}.${F.some(f => f[1] > B[i]) ? ' Et une famille est réglée trop haut : du calcul dépensé sans gain.' : ''}`); }); draw();
};

// ------------------------------------------------------------------ côté décideur : des documents, puis des décisions liées
// opts : { docs: [{ t, l: ['ligne', …] }], rounds: [{ q, o: [[texte, pourquoi non]], a, k: 'doc-ligne', w }] } — la décision, puis la ligne qui l'impose
G.GAMES.cryDecide = (el, o = {}, solve = () => {}) => {
  const D = o.docs, R = o.rounds; let i = 0, ph = 0; const ord = R.map(c => K.shuffle(c.o.map((_, k) => k)));
  const draw = () => { const c = R[i]; const r = frame(el, `<div class="cry-docs2">${D.map((d, a) => `<section class="cry-doc"><h4>${d.t}</h4><p>${d.l.map((l, b) => ph === 1 ? `<button type="button" data-l="${a}-${b}">${l}</button>` : l).join(' ')}</p></section>`).join('')}</div>${steps(R.length, i)}<p class="cry-g-q">${ph === 1 ? 'Quelle phrase t’y oblige ? Clique-la dans les documents.' : c.q}</p>${ph === 0 ? `<div class="cry-gline">${ord[i].map(k => `<button type="button" data-k="${k}">${c.o[k][0]}</button>`).join('')}</div>` : ''}`, ph === 1 ? `<b>${c.o[c.a][0]}</b> : c’est la bonne décision. Reste à la justifier.` : `Décision ${i + 1} sur ${R.length}. Toutes se défendent ; une seule respecte tout.`);
    qa(r, '[data-k]').forEach(b => b.addEventListener('click', () => { const k = +b.dataset.k; if (k === c.a) { ph = 1; draw(); q(el, '.cry-g-q').scrollIntoView({ block: 'nearest' }); } else { b.classList.add('no'); b.disabled = true; say(el, 'no', c.o[k][1]); } }));
    qa(r, '[data-l]').forEach(b => b.addEventListener('click', () => { if (ph !== 1) return; if ([].concat(c.k).includes(b.dataset.l)) { ph = 2; b.classList.add('ok'); say(el, 'ok', c.w); suite(r, i === R.length - 1, solve, () => { i++; ph = 0; draw(); }, 'Décision suivante'); } else { b.classList.add('no'); say(el, 'no', 'Cette phrase est vraie, mais elle n’écarte pas les autres décisions.'); } })); };
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

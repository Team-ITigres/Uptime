/* Uptime · Du modèle OSI au réseau défendable — mini-jeux propres au cours.
   crxTerm : petit terminal guidé (le vrai moteur du cours) ; crxPile : monter une trame ; crxMenteur : trouver les annonces
   fausses ; crxTrajet : quel tronçon une protection couvre ; crxTuyau : la fenêtre juste ; crxSondes : deux sondes, quatre
   flux ; crxDecide : décisions liées à des documents. Les réponses se comparent par index, jamais par texte affiché. */
(function (G) {
'use strict';
const X = G.CRX, E = G.ENGINE, K = G.GAMEKIT; const h = X.esc;
const q = (el, s) => el.querySelector(s), qa = (el, s) => [...el.querySelectorAll(s)];
const say = (el, k, t) => { const f = q(el, '.crx-g-fb'); if (f) { f.className = 'crx-g-fb ' + k; f.innerHTML = t; } };
const frame = (el, body, first = '') => { el.innerHTML = `<div class="crx-root crx-g">${body}<div class="crx-g-fb" role="status" aria-live="polite">${first}</div></div>`; return el.firstChild; };
const steps = (n, i) => `<div class="crx-g-st" aria-label="Manche ${Math.min(i + 1, n)} sur ${n}">${Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'ok' : k === i ? 'on' : ''}"></i>`).join('')}</div>`;
const bt = (t, a, c = '') => `<button type="button" class="crx-b ${c}" ${a}>${t}</button>`;
// bouton « suite » ajouté après une bonne réponse ; à la dernière manche, le jeu est gagné
const suite = (r, last, solve, next, label = 'Suite') => { if (last) { solve(); return; } const b = document.createElement('button'); b.type = 'button'; b.className = 'crx-b crx-b-pri'; b.dataset.next = '1'; b.textContent = label; b.onclick = next; const w = document.createElement('div'); w.className = 'crx-acts'; w.appendChild(b); r.appendChild(w); b.focus({ preventScroll: true }); };

// ------------------------------------------------------------------ petit terminal guidé
// opts : { pre?: ['exports'], run?: ['cd exports'], tasks: [{ t, cmd, c: (L, S, line, out) => bool, ok }] }
G.GAMES.crxTerm = (el, o = {}, solve = () => {}) => {
  const L = E.createLab({ setup: L0 => { if (o.pre) X.pre[o.pre](L0); if (o.init) o.init(L0); } }); const S = E.session(L, o.host || 'adm-01'); (o.run || []).forEach(c => E.exec(S, c)); L.ev = [];
  let i = 0, ask = null, secret = false, done = false, hp = -1; const hist = [], T = o.tasks || [];
  const r = frame(el, `<ol class="crx-gt-l">${T.map(t => `<li><span>${t.t}</span></li>`).join('')}</ol><div class="crx-gt"><div class="crx-gt-s" role="log" tabindex="0" aria-label="Sortie du terminal"></div><form class="crx-gt-f"><label></label><input aria-label="Commande" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"></form></div><div class="crx-acts">${bt('Montre-moi la commande', 'data-show')}</div>`, 'Tape la commande, puis Entrée. Tu ne peux rien casser.');
  const scr = q(r, '.crx-gt-s'), inp = q(r, 'input'), lab = q(r, 'label');
  const out = (t, c) => { for (const l of String(t).split('\n')) { const d = document.createElement('div'); d.className = c || E.classify(l) || ''; d.textContent = l || ' '; scr.appendChild(d); } scr.scrollTop = scr.scrollHeight; };
  const paint = () => { lab.textContent = ask || E.prompt(S); inp.type = secret ? 'password' : 'text'; qa(r, '.crx-gt-l li').forEach((li, k) => { li.className = k < i ? 'ok' : k === i ? 'on' : ''; }); };
  q(r, 'form').addEventListener('submit', e => {
    e.preventDefault(); const line = inp.value; inp.value = ''; hp = -1; if (line && !secret) hist.push(line); out(lab.textContent + (secret ? '' : line), 'cmd'); const x = E.exec(S, line); if (x.clear) scr.innerHTML = ''; if (x.out) out(x.out); ask = x.ask || null; secret = !!(ask && x.secret);
    let moved = false; while (!done && T[i] && T[i].c(L, S, line.trim(), x.out || '')) { say(el, 'ok', T[i].ok || 'Exact.'); i++; moved = true; if (i >= T.length) { done = true; q(r, '[data-show]').hidden = true; solve(); } }
    if (!moved && !done && line.trim() && !ask) say(el, '', `Toujours à faire : ${T[i].t}`); paint();
  });
  inp.addEventListener('keydown', e => { if (e.key === 'Tab' && inp.value) { const c = E.complete(S, inp.value); if (c) { e.preventDefault(); inp.value = c; } } else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = hp < 0 ? hist.length - 1 : Math.max(0, hp - 1); inp.value = hist[hp]; } else if (e.key === 'ArrowDown' && hp >= 0) { e.preventDefault(); hp++; inp.value = hist[hp] || ''; if (hp >= hist.length) hp = -1; } });
  q(r, '[data-show]').addEventListener('click', () => { if (T[i]) { say(el, '', `Tape : <code>${h(T[i].cmd)}</code>`); inp.focus(); } }); scr.addEventListener('click', () => { if (!String(getSelection())) inp.focus({ preventScroll: true }); }); paint();
};

// ------------------------------------------------------------------ monter la trame : l'enveloppe suivante
// rounds : [{ d: donnée, o: ['TCP', …] dans l'ordre d'ajout, x: [intrus], w }]
G.GAMES.crxPile = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, k = 0; const mix = R.map(c => K.shuffle([...c.o.map((_, n) => n), ...c.x.map((_, n) => 100 + n)]));
  const draw = () => { const c = R[i], end = k >= c.o.length; const r = frame(el, `${steps(R.length, i)}<p class="crx-g-q">${c.q}</p><div class="crx-gpile">${c.o.slice(0, k).reverse().map(t => `<span>${t}</span>`).join('')}<span>${c.d}</span></div>${end ? '' : `<div class="crx-gchoix">${mix[i].filter(n => n >= 100 || n >= k).map(n => bt(n >= 100 ? c.x[n - 100][0] : c.o[n], `data-k="${n}"`)).join('')}</div>`}`, end ? '' : k ? 'Et autour ?' : 'Quelle enveloppe vient juste autour de la donnée ?');
    if (end) { say(el, 'ok', c.w); suite(r, i === R.length - 1, solve, () => { i++; k = 0; draw(); }, 'Trame suivante'); return; }
    qa(r, '[data-k]').forEach(b => b.addEventListener('click', () => { const n = +b.dataset.k; if (n === k) { k++; draw(); const z = q(el, '[data-k]'); if (z) z.focus({ preventScroll: true }); } else { b.classList.add('no'); say(el, 'no', n >= 100 ? c.x[n - 100][1] : 'Cette enveloppe viendra, mais plus à l’extérieur. Laquelle se pose directement autour de ce que tu as déjà ?'); } })); };
  draw();
};

// ------------------------------------------------------------------ qui ment ? des annonces, un inventaire
// opts : { inv: [[ip, mac, nom]], msgs: [{ t, bad, w }] } — repérer les mensonges, et eux seuls
G.GAMES.crxMenteur = (el, o = {}, solve = () => {}) => {
  const M = o.msgs, seen = new Set(); let left = M.filter(m => m.bad).length;
  const r = frame(el, `<div class="crx-tw"><table class="crx-t"><thead><tr><th>Adresse IP</th><th>Adresse MAC relevée</th><th>Machine</th></tr></thead><tbody>${o.inv.map(v => `<tr>${v.map((z, i) => `<td data-l="${['Adresse IP', 'Adresse MAC relevée', 'Machine'][i]}">${i < 2 ? `<code>${z}</code>` : z}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="crx-gmsg">${M.map((m, i) => `<button type="button" data-k="${i}">${m.t}</button>`).join('')}</div>`, `Trouve les ${left} annonces mensongères. Une annonce non demandée n’est pas forcément fausse.`);
  qa(r, '[data-k]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.k, m = M[i]; if (seen.has(i)) return; b.classList.add(m.bad ? 'ok' : 'no'); if (m.bad) { seen.add(i); left--; } say(el, m.bad ? 'ok' : 'no', m.w + (m.bad && left ? ` Encore ${left}.` : '')); if (!left) { qa(r, '[data-k]').forEach(z => { z.disabled = true; }); solve(); } }));
};

// ------------------------------------------------------------------ couvrir le trajet : une protection, des tronçons
const TR = ['Poste', 'Commutateur', 'Routeur du site', 'Opérateur', 'Routeur du siège', 'Serveur'];
const PRO = [['MACsec sur le lien du poste', [1, 0, 0, 0, 0]], ['IPsec, tunnel entre les deux routeurs', [0, 0, 1, 1, 0]], ['TLS, du poste au serveur', [1, 1, 1, 1, 1]], ['Wi-Fi WPA3 du poste à la borne', [1, 0, 0, 0, 0]]];
G.GAMES.crxTrajet = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0; const draw = () => { const c = R[i]; let bon = false; const lane = p => `<div class="crx-gvoie">${TR.slice(0, 5).map((t, n) => `<div class="${c.t[n] ? 'want' : ''} ${p && p[n] ? 'has' : ''}"><span>${t}</span><i></i></div>`).join('')}<div><span>${TR[5]}</span></div></div>`; const r = frame(el, `${steps(R.length, i)}<p class="crx-g-q">${c.q}</p><div data-lane>${lane()}</div><div class="crx-gline">${o.opts.map(k => `<button type="button" data-k="${k}">${PRO[k][0]}</button>`).join('')}</div>`, 'Les tronçons cerclés sont ceux qu’il faut protéger.');
    qa(r, '[data-k]').forEach(b => b.addEventListener('click', () => { if (bon) return; const k = +b.dataset.k; q(r, '[data-lane]').innerHTML = lane(PRO[k][1]); if (c.a === k) { bon = true; b.classList.add('ok'); say(el, 'ok', c.w); suite(r, i === R.length - 1, solve, () => { i++; draw(); }, 'Trajet suivant'); } else { b.classList.add('no'); say(el, 'no', c.n[k] || 'Regarde la couleur : un tronçon demandé reste à découvert.'); } })); }; draw();
};

// ------------------------------------------------------------------ remplir le tuyau : la fenêtre juste
G.GAMES.crxTuyau = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0; const draw = () => { const c = R[i], need = X.bdp(c.b, c.r) / 1024; let v = 64; const r = frame(el, `${steps(R.length, i)}<p class="crx-g-q">${c.q}</p><div class="crx-gtube" role="img" aria-label="Remplissage du lien"><i></i></div><label class="crx-f crx-rng"><span>Fenêtre<output></output></span><input type="range" min="4" max="13" step="1" value="6" aria-label="Fenêtre d’émission"></label><div class="crx-acts">${bt('Envoyer avec cette fenêtre', 'data-go', 'crx-b-pri')}</div>`, 'Fenêtre nécessaire = débit × aller-retour. Pense à diviser les bits par 8.');
    const inp = q(r, 'input'), pc = () => Math.min(100, v / need * 100), up = () => { v = 2 ** +inp.value; q(r, 'output').textContent = v < 1024 ? `${v} Kio` : `${v / 1024} Mio`; q(r, '.crx-gtube i').style.width = pc() + '%'; }; inp.addEventListener('input', up); up();
    q(r, '[data-go]').addEventListener('click', e => { if (v >= need * .97 && v < need * 2.2) { e.target.disabled = true; inp.disabled = true; say(el, 'ok', c.w); suite(r, i === R.length - 1, solve, () => { i++; draw(); }, 'Lien suivant'); } else say(el, 'no', v < need ? `Le tuyau n’est plein qu’à ${Math.round(pc())} %. L’émetteur attend, à l’arrêt, un accusé de réception.` : 'Le tuyau déborde : tout ce qui dépasse attend dans une file, et allonge le délai de tout le monde. Vise juste au-dessus du besoin.'); }); }; draw();
};

// ------------------------------------------------------------------ deux sondes, quatre flux
const LK = [['Lien vers Internet', 'M60 110H190'], ['Pare-feu vers cœur', 'M190 110H320'], ['Cœur vers serveurs', 'M320 110L450 50'], ['Cœur vers postes', 'M320 110L450 170'], ['Entre deux serveurs, dans la baie', 'M450 50H545']];
const FX = [['Un poste charge une page web', [0, 1, 3]], ['Un poste lit un fichier du serveur A', [2, 3]], ['Le serveur A copie le serveur B', [4]], ['Un poste piégé envoie des données vers Internet', [0, 1, 3]]];
G.GAMES.crxSondes = (el, o = {}, solve = () => {}) => {
  let P_ = [], won = false; const draw = () => { const seen = FX.map(f => f[1].some(l => P_.includes(l))); const r = frame(el, `<svg class="crx-map" viewBox="0 0 600 220" role="img" aria-label="${P_.length} sonde posée sur deux">${LK.map((l, i) => `<path class="${P_.includes(i) ? 'go' : 'w'}" d="${l[1]}"/>`).join('')}${[['Internet', 60, 110], ['pare-feu', 190, 110], ['cœur', 320, 110], ['serveur A', 450, 50], ['postes', 450, 170], ['serveur B', 545, 50]].map(([t, x, y]) => `<g transform="translate(${x} ${y})"><circle r="15"/><text y="32">${t}</text></g>`).join('')}</svg><div class="crx-gline">${LK.map((l, i) => `<button type="button" data-k="${i}" class="${P_.includes(i) ? 'ok' : ''}" aria-pressed="${P_.includes(i)}">${l[0]}</button>`).join('')}</div><ul class="crx-list">${FX.map((f, i) => `<li class="${seen[i] ? 'ok' : 'bad'}"><span>${f[0]}</span><span class="crx-tag crx-${seen[i] ? 'ok' : 'bad'}">${seen[i] ? 'Vu' : 'Invisible'}</span></li>`).join('')}</ul>`, 'Deux sondes, pas une de plus. Les quatre flux doivent être vus.');
    if (seen.every(Boolean) && P_.length <= 2 && !won) { won = true; say(el, 'ok', o.w); qa(r, '[data-k]').forEach(b => { b.disabled = true; }); solve(); } else if (P_.length === 2) say(el, 'no', 'Un flux échappe encore à tes deux sondes. Retires-en une et cherche le lien que plusieurs flux partagent.');
    qa(r, '[data-k]').forEach(b => b.addEventListener('click', () => { const k = +b.dataset.k; if (P_.includes(k)) P_ = P_.filter(x => x !== k); else if (P_.length < 2) P_.push(k); else { say(el, 'no', 'Tu n’as que deux sondes : retire-en une d’abord.'); return; } draw(); const z = q(el, `[data-k="${k}"]`); if (z) z.focus({ preventScroll: true }); })); }; draw();
};

// ------------------------------------------------------------------ côté décideur : des documents, puis des décisions liées
// opts : { docs: [{ t, l: ['ligne', …] }], rounds: [{ q, o: [[texte, pourquoi non]], a, k: 'doc-ligne', w }] } — la décision, puis la ligne qui l'impose
G.GAMES.crxDecide = (el, o = {}, solve = () => {}) => {
  const D = o.docs, R = o.rounds; let i = 0, ph = 0; const ord = R.map(c => K.shuffle(c.o.map((_, k) => k)));
  const draw = () => { const c = R[i]; const r = frame(el, `<div class="crx-docs2">${D.map((d, a) => `<section class="crx-doc"><h4>${d.t}</h4><p>${d.l.map((l, b) => ph === 1 ? `<button type="button" data-l="${a}-${b}">${l}</button>` : l).join(' ')}</p></section>`).join('')}</div>${steps(R.length, i)}<p class="crx-g-q">${ph === 1 ? 'Quelle phrase t’y oblige ? Clique-la dans les documents.' : c.q}</p>${ph === 0 ? `<div class="crx-gline">${ord[i].map(k => `<button type="button" data-k="${k}">${c.o[k][0]}</button>`).join('')}</div>` : ''}`, ph === 1 ? `<b>${c.o[c.a][0]}</b> : c’est la bonne décision. Reste à la justifier.` : `Décision ${i + 1} sur ${R.length}. Toutes se défendent ; une seule respecte tout.`);
    qa(r, '[data-k]').forEach(b => b.addEventListener('click', () => { const k = +b.dataset.k; if (k === c.a) { ph = 1; draw(); q(el, '.crx-g-q').scrollIntoView({ block: 'nearest' }); } else { b.classList.add('no'); b.disabled = true; say(el, 'no', c.o[k][1]); } }));
    qa(r, '[data-l]').forEach(b => b.addEventListener('click', () => { if (ph !== 1) return; if ([].concat(c.k).includes(b.dataset.l)) { ph = 2; b.classList.add('ok'); say(el, 'ok', c.w); suite(r, i === R.length - 1, solve, () => { i++; ph = 0; draw(); }, 'Décision suivante'); } else { b.classList.add('no'); say(el, 'no', 'Cette phrase est vraie, mais elle n’écarte pas les autres décisions.'); } })); };
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

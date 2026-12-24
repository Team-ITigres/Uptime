/* Uptime · Serveurs Linux en production — mini-jeux du cours, partie 1 : terminal guidé, lecture de ligne, tuyaux, trace.
   Contrat (el, opts, solve), styles .slx-g-* dans course.css. Les jeux propres aux serveurs sont dans games-serveur.js.
   Les réponses se comparent toujours par index, jamais par libellé (l'application retouche la typographie des textes affichés). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const { fb, esc } = K;
const X = G.SLX;
const $ = (r, s) => r.querySelector(s);
const head = (i, n, h) => `<b>${i + 1} / ${n}.</b> ${h}`;

// ===================================================================== 1. slterm : un vrai terminal dans la leçon, avec une consigne
// opts = { host?: 'srv-app01', srv?, key?, hard?, t0?, user?, cwd?, sudo?: true (mot de passe déjà donné), prep?, after?, goal: { t, c(L, api) }, steps?, tip?, win?, demo }
const mkTerm = o => { const L = X.createLab({ routers: { 'poste-adm': { host: o.host, user: o.user, cwd: o.cwd } }, srv: o.srv, key: o.key, hard: o.hard, t0: o.t0 || X.scene.day(5), prep: o.prep, after: o.after }); return L; };
X.mkTerm = mkTerm;
W.slterm = (el, o = {}, solve = () => {}) => {
  const L = mkTerm(o); let done = false; const pw = X.HOSTS[o.host || 'poste-adm'].pw, needs = !o.nopw && /sudo/.test((o.steps || []).concat(o.demo || []).join(' '));
  el.innerHTML = `<div class="game slx-g slx-g-term"><div class="slx-g-goal"><span class="slx-g-dot" aria-hidden="true"></span><div><small>À toi, sur ${esc(o.host || 'poste-adm')}</small><b>${o.goal.t}</b>${o.steps ? `<ol class="slx-g-steps">${o.steps.map(s => `<li><code>${esc(s)}</code></li>`).join('')}</ol>` : ''}${o.tip ? `<p>${o.tip}</p>` : ''}${needs ? `<p class="slx-g-pw">Mot de passe pour <code>sudo</code> : <code>${esc(pw)}</code></p>` : ''}</div></div><div class="slx-g-tmount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L, X.api); } catch (e) { v = false; } if (v) { done = true; $(el, '.slx-g-goal').classList.add('y'); fb(el, true, `<b>Réussi.</b> ${o.win || 'Tu peux continuer à essayer des commandes ici, sans risque.'}`); solve(); } };
  const t = G.Uptime.term.create({ E: X.engine, L, name: 'poste-adm', banner: o.banner || 'Terminal d\'entraînement. Il repart à neuf à chaque visite.', onCommand: check, onActivity: () => {} });
  $(el, '.slx-g-tmount').appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  fb(el, true, 'La consigne se coche toute seule quand c\'est bon.');
  el._slx = { L, t };
};

// ===================================================================== 2. slpart : lire une ligne et cliquer le bon morceau
// opts = { line: ['-', 'rw-', …] (morceaux), gaps?: [...], rounds: [{ q, a: index, w }] }
W.slpart = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, done = false; const ok = new Set();
  el.innerHTML = '<div class="game slx-g"><div class="slx-g-q"></div><div class="slx-g-line" role="group" aria-label="Morceaux de la ligne"></div><div class="gfb" aria-live="polite"></div></div>';
  const line = () => R[ri].line || o.line;
  const draw = () => { $(el, '.slx-g-q').innerHTML = head(ri, R.length, R[ri].q); $(el, '.slx-g-line').innerHTML = line().map((t, i) => `<button type="button" data-i="${i}" class="${done && i === R[ri].a ? 'y' : ''}" aria-label="Morceau ${i + 1} : ${esc(t)}">${esc(t)}</button>`).join(''); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b || done) return; const r = R[ri]; if (+b.dataset.i !== r.a) { fb(el, false, (r.no && r.no[b.dataset.i]) || 'Pas ce morceau. Relis la ligne de gauche à droite.'); return; }
    ok.add(ri); if (ri < R.length - 1) { ri++; draw(); fb(el, true, `<b>Oui.</b> ${r.w}`); } else { done = true; draw(); fb(el, true, `<b>Tu sais lire cette ligne.</b> ${r.w}`); solve(); } });
  draw(); fb(el, true, 'Clique le morceau qui répond à la question.');
};

// ===================================================================== 3. slpipe : brancher des commandes avec |, sur un vrai journal d'accès
// opts.rounds = [{ q, start, ref, pool: [], w }]
let pipeLab = null;
const pipeRun = cmd => { pipeLab = pipeLab || X.createLab({ routers: {}, srv: X.scene.full, after: X.scene.lundi }); return X.runAs(pipeLab, 'srv-app01', 'root', cmd, '/var/log/nginx').out; };
W.slpipe = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, ch = [], done = false, wait = false;
  el.innerHTML = '<div class="game slx-g"><div class="slx-g-q"></div><div class="slx-g-chain" aria-label="Ta ligne de commande"></div><div class="slx-g-pool"></div><div class="slx-g-res"><small>Ce qui s\'affiche</small><pre tabindex="0" aria-label="Sortie"></pre></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri]; $(el, '.slx-g-q').innerHTML = head(ri, R.length, r.q);
    $(el, '.slx-g-chain').innerHTML = `<code>${esc(r.start)}</code>` + ch.map((c, k) => `<span class="slx-g-bar">|</span><button type="button" data-k="${k}" aria-label="Retirer ${esc(r.pool[c])}">${esc(r.pool[c])} ×</button>`).join('');
    const out = pipeRun([r.start, ...ch.map(c => r.pool[c])].join(' | ')), n = out ? out.trimEnd().split('\n').length : 0; $(el, '.slx-g-res pre').textContent = n > 9 ? out.split('\n').slice(0, 8).join('\n') + `\n… (${n} lignes)` : out || '(rien)';
    const win = ch.length && out === pipeRun(r.ref); if (win) { if (ri < R.length - 1) wait = true; else done = true; }
    $(el, '.slx-g-pool').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Question suivante</button>' : done ? '' : r.pool.map((c, k) => `<button type="button" class="chip slx-g-pc" data-p="${k}">| ${esc(c)}</button>`).join('');
    if (win) { fb(el, true, `<b>C'est la réponse.</b> ${r.w}`); if (done) solve(); } else fb(el, true, ch.length ? 'Pas encore la réponse. Ajoute une étape, ou clique une étape pour la retirer.' : 'Clique une commande : elle se branche au bout de la ligne.'); };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; ch = []; wait = false; draw(); return; } if (done || wait) return; const p = e.target.closest('[data-p]'), k = e.target.closest('[data-k]'); if (p && ch.length < 4) { ch.push(+p.dataset.p); draw(); } else if (k) { ch.splice(+k.dataset.k, 1); draw(); } });
  draw();
};

// ===================================================================== 4. sltrace : la trace pour le portfolio (gardée dans ce navigateur seulement)
// opts = { id: 'btssrvlin-1', codes: 'B1.2.b', ex: ['fait', 'pourquoi', 'vérifié'] }
W.sltrace = (el, o = {}, solve = () => {}) => {
  const key = 'uptime-trace-' + o.id; let v = ['', '', ''], done = false; try { v = JSON.parse(localStorage.getItem(key)) || v; } catch (e) { /* stockage indisponible : la trace reste à l'écran */ }
  const F = ['Ce que j\'ai fait', 'Pourquoi', 'Comment je l\'ai vérifié']; const uid = 'slt' + Math.random().toString(36).slice(2, 7);
  el.innerHTML = `<div class="game slx-g slx-g-trace"><p class="slx-g-tnote">Compétence travaillée : <b>${o.codes}</b>. Écris une phrase par case, comme si tu l'expliquais à un jury.</p>${F.map((f, i) => `<label for="${uid}${i}"><b>${f}</b><textarea id="${uid}${i}" data-i="${i}" rows="2" maxlength="400">${esc(v[i])}</textarea></label>`).join('')}<div class="slx-g-act"><button type="button" class="btn ghost sm" data-ex>Voir un exemple</button><button type="button" class="btn ghost sm" data-copy>Copier</button><button type="button" class="btn sm" data-save>Garder ma trace</button></div><div class="slx-g-ex" hidden>${o.ex.map((x, i) => `<p><b>${F[i]}.</b> ${x}</p>`).join('')}</div><div class="gfb" aria-live="polite"></div></div>`;
  const read = () => [...el.querySelectorAll('textarea')].map(t => t.value.trim());
  el.addEventListener('click', e => { if (e.target.closest('[data-ex]')) { const x = $(el, '.slx-g-ex'); x.hidden = !x.hidden; return; } const t = read(); if (e.target.closest('[data-copy]')) { const s = F.map((f, i) => `${f} : ${t[i]}`).join('\n'); const p = navigator.clipboard && navigator.clipboard.writeText(s); if (p) p.then(() => fb(el, true, 'Trace copiée. Colle-la dans ton portfolio.'), () => fb(el, false, 'La copie est bloquée par le navigateur. Sélectionne le texte à la main.')); return; }
    if (!e.target.closest('[data-save]')) return; const k = t.findIndex(x => x.length < 15); if (k >= 0) { fb(el, false, `Il manque une vraie phrase dans « ${F[k]} ». L'exemple peut t'aider, mais écris avec tes mots.`); el.querySelector(`[data-i="${k}"]`).focus(); return; }
    let ok = true; try { localStorage.setItem(key, JSON.stringify(t)); } catch (er) { ok = false; } fb(el, true, ok ? '<b>Trace gardée dans ce navigateur.</b> Copie-la aussi dans ton portfolio : vider le navigateur l\'effacerait.' : '<b>Trace prête.</b> Ce navigateur refuse de la garder : copie-la dans ton portfolio.'); if (!done) { done = true; solve(); } });
  fb(el, true, 'Trois phrases suffisent. Pas de mot de passe ni de donnée personnelle dans une trace.');
};
})(typeof window !== 'undefined' ? window : globalThis);

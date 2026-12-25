/* Uptime — cours CCIE « Piloter par API » : mini-jeux propres au cours.
   Les verdicts viennent du simulateur (requêtes réellement envoyées, tâches jouées dans le temps) ou d'un index, jamais d'un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.CAPI, E = X.E, LABS = X.LABS, { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s);
const tracker = (el, n, solve, win) => { const done = Array(n).fill(false); let won = false; return (l, live) => { l.forEach((v, i) => { const y = v || (!live && done[i]); done[i] = !!y; el.querySelector(`[data-t="${i}"]`).classList.toggle('y', !!y); }); if (!won && done.every(Boolean)) { won = true; fb(el, true, win); solve(); } return won; }; };
const run = (L, r, text) => { const S = E.session(L, r); if (S.kind === 'ios') S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
const mkLab = o => { const lab = Object.assign({}, o.lab ? LABS.find(l => l.id === o.lab) : { id: 'cciapi-lecon', routers: Object.fromEntries((o.tabs || ['ctrl']).map(t => [t, {}])) }); lab.fs = Object.assign({}, X.T.FS0, lab.fs, o.fs || {}); if (o.init) { const f = lab.init; lab.init = (L, x) => { if (f) f(L, x); o.init(L, x); }; } return lab; };

// ------------------------------------------------------------ capterm : les vrais terminaux dans la leçon, avec des consignes vérifiées
// opts = { lab?, fs?, init?(L), pre?: { terminal: commandes déjà jouées }, tabs, tasks: [{ t, c(L, api, ran, out) }], win? }
W.capterm = (el, o = {}, solve = () => {}) => {
  const lab = mkLab(o), L = E.createLab(lab), log = [], tabs = o.tabs || ['ctrl'], T = {}; for (const [r, t] of Object.entries(o.pre || {})) run(L, r, t); for (const t of tabs) L.R[t] = L.R[t] || { out: [] }; for (const r of Object.values(L.R)) r.out.length = 0;
  el.innerHTML = `<div class="game cap-g"><ol class="cap-tasks">${o.tasks.map((t, i) => `<li data-t="${i}"><span class="cap-tdot" aria-hidden="true"></span><span>${t.t}</span></li>`).join('')}</ol>${tabs.length > 1 ? `<div class="cap-gt" role="group" aria-label="Terminal">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="cap-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, o.tasks.length, solve, `<b>C'est fait.</b> ${o.win || ''}`), ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l)), out = re => log.some(x => re.test(x.o)), canon = l => l.trim().replace(/^do\s+/, '').replace(/^sh(o|ow)?\s/, 'show ').replace(/\s+/g, ' ');
  const check = () => mark(o.tasks.map(t => { try { return !!t.c(L, E.api, ran, out); } catch (e) { return false; } })), on = r => (l, res) => { log.push({ r, l: canon(typeof l === 'string' ? l : ''), o: (res && res.out) || '' }); check(); };
  const box = $(el, '.cap-mount'), U = G.Uptime;
  for (const r of tabs) { if (U && U.term && U.term.create) { const S = E.session(L, r); if (S.kind === 'ios') S.mode = 'priv'; const t = U.term.create({ E, L, S, name: r, cid: 'cciapi', banner: S.kind === 'ios' ? `${r} : IOS XE simulé, déjà en mode privilégié. « ? » et Tab aident.` : `${r} : Linux simulé. « help » liste les commandes.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; box.appendChild(t.el); } else { const d = document.createElement('div'); T[r] = { el: d, show() {}, hide() {}, focus() {} }; box.appendChild(d); } }
  const tab = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab(b.dataset.tab); T[b.dataset.tab].focus(); } });
  let alive = false; const tick = setInterval(() => { if (!el.isConnected) { if (alive) clearInterval(tick); return; } alive = true; E.tick(L, 1000); for (const r of tabs) if (T[r].flush) T[r].flush(); check(); }, 1000);
  tab(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
  el._cap = { L, exec: (r, t) => { const S = E.session(L, r); if (S.kind === 'ios') S.mode = 'priv'; for (const l of t.split('\n')) on(r)(l, E.exec(S, l)); }, check };
};

// ------------------------------------------------------------ capspot : trouver dans une sortie la ligne qui répond
// opts.rounds = [{ p, out, a: index de ligne ou [index], w }]
W.capspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('cap-g'); b.innerHTML = `<p class="pickq">${r.p}</p><div class="cap-lines" role="group" aria-label="Texte à lire">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span>&nbsp;</span>').join('')}</div>`; b.dataset.good = A[0];
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || t.disabled) return; const ok = A.includes(+t.dataset.l); t.classList.add(ok ? 'good' : 'bad'); if (!ok) { t.disabled = true; done(false, r.no || 'Pas cette ligne. Relis la question, puis cherche la valeur qui y répond.'); return; } b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; }); done(true, r.w); });
}, solve, o.intro);

// ------------------------------------------------------------ cappipe : à quel maillon la chaîne casse-t-elle ?
// opts = { stages: [[nom, rôle]], rounds: [{ p, a: index, w }] }
W.cappipe = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  b.classList.add('cap-g'); b.innerHTML = `<p class="pickq">${r.p}</p>${r.out ? `<pre class="cap-out">${esc(r.out)}</pre>` : ''}<div class="cap-pipe" role="group" aria-label="Maillons de la chaîne">${o.stages.map(([n, d], i) => `<button type="button" data-l="${i}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>`; b.dataset.good = r.a;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || t.disabled) return; const ok = +t.dataset.l === r.a; t.classList.add(ok ? 'good' : 'bad'); if (!ok) { t.disabled = true; done(false, r.no || 'Ce maillon a une preuve qu\'il fonctionne, ou rien ne l\'accuse encore.'); return; } b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; }); done(true, r.w); });
}, solve, o.intro);

// ------------------------------------------------------------ capreq : composer une requête, puis l'envoyer pour de vrai au simulateur
// opts.rounds = [{ p, slots: [[libellé, [choix]]], req(V) : { h: 'vm' | 'dn', m, path, body?, hd?, noauth? }, ok(L, rép, api), wait?, w }] ; V : index choisis
W.capreq = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  b.classList.add('cap-g'); b.innerHTML = `<p class="pickq">${r.p}</p><div class="cap-build"><div class="cap-slots">${r.slots.map(([n, c], i) => `<label class="cap-slot"><span>${n}</span><select data-s="${i}"><option value="">choisir…</option>${c.map((x, j) => `<option value="${j}">${esc(x)}</option>`).join('')}</select></label>`).join('')}</div><div><button type="button" class="btn" data-send>Envoyer</button></div><pre class="cap-out" aria-live="polite" hidden></pre></div>`; const out = $(b, 'pre');
  b.addEventListener('click', e => {
    if (!e.target.closest('[data-send]')) return; const V = [...b.querySelectorAll('select')].map(s => s.value === '' ? null : +s.value); if (V.includes(null)) { done(false, 'Remplis chaque ligne avant d\'envoyer.'); return; }
    const L = E.createLab(mkLab({ init: r.init })), q = r.req(V, L), H = {}, vm = q.h === 'vm', host = 'https://' + (vm ? X.VM : X.DN), send = (m, p, h, body) => X.http(L, { m, url: host + p, h, body, ca: X.CA });
    if (!q.noauth) { if (vm) { const s = send('POST', '/j_security_check', { 'content-type': 'application/x-www-form-urlencoded' }, 'j_username=netops&j_password=' + X.PW); H.cookie = s.h['Set-Cookie']; const t = send('GET', '/dataservice/client/token', H).text; if (!q.nox) H['x-xsrf-token'] = t; } else H['x-auth-token'] = JSON.parse(send('POST', '/dna/system/api/v1/auth/token', { authorization: 'Basic ' + X.b64('netops:' + X.PW) }).text).Token; }
    Object.assign(H, q.hd || {}); if (q.body !== undefined && !H['content-type']) H['content-type'] = 'application/json'; const R = send(q.m, q.path, H, q.body !== undefined ? (typeof q.body === 'string' ? q.body : JSON.stringify(q.body)) : undefined); X.pass(L, r.wait || 0); let j = null; try { j = JSON.parse(R.text); } catch (x) { j = null; }
    out.hidden = false; out.textContent = `${q.m} ${q.path}\nHTTP ${R.status} ${R.reason}\n\n${R.text.slice(0, 700)}${R.text.length > 700 ? '\n…' : ''}`; let ok = false; try { ok = !!r.ok(L, R, j, E.api); } catch (x) { ok = false; } done(ok, ok ? r.w : (r.no || 'Lis la réponse du contrôleur : elle dit ce qui manque. Corrige, puis renvoie.'));
  });
  el._capreq = { pick: V => { b.querySelectorAll('select').forEach((s, i) => { s.value = String(V[i]); }); $(b, '[data-send]').click(); } };
}, solve, o.intro);

// ------------------------------------------------------------ cappoll : régler une boucle de suivi, puis la jouer contre des tâches de durées différentes
/* une question part toutes les i secondes, jusqu'à la fin de la tâche ou au délai maximal m ; objectifs : ne jamais abandonner une tâche qui finit,
   sortir vite, rester sobre */
const poll = (i, m, dur) => { let n = 0, t = 0; for (;;) { t += i; if (t > m) return { n, end: false, lag: 0, t: m }; n++; if (t >= dur) return { n, end: true, lag: t - dur, t }; } };
W.cappoll = (el, o = {}, solve = () => {}) => {
  const T = o.tasks || [['Réglage de site', 4], ['Provisioning', 10], ['Envoi vManage', 22], ['Retour arrière vManage', 320]], S = { i: 1, m: 60 }; let won = false;
  el.innerHTML = `<div class="game cap-g"><div class="cap-sim"><label><span>Une question toutes les <b data-i></b> s</span><input type="range" min="1" max="60" value="1" data-k="i" aria-label="Intervalle en secondes"></label><label><span>Abandon après <b data-m></b> s</span><input type="range" min="10" max="600" step="10" value="60" data-k="m" aria-label="Délai maximal en secondes"></label><svg class="cap-tl" viewBox="0 0 700 ${T.length * 34 + 24}" role="img" aria-label="Questions posées pendant chaque tâche"></svg><div class="cap-meters"><div data-a><b></b><span>questions au total</span></div><div data-b><b></b><span>retard maximal</span></div><div data-c><b></b><span>tâches suivies jusqu'au bout</span></div></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    $(el, '[data-i]').textContent = S.i; $(el, '[data-m]').textContent = S.m; const R = T.map(([n, d]) => Object.assign({ n0: n, d }, poll(S.i, S.m, d))), mx = Math.max(...T.map(t => t[1])) * 1.12, x = t => 150 + 540 * Math.sqrt(Math.min(t, mx) / mx);
    $(el, 'svg').innerHTML = R.map((r, k) => { const y = k * 34 + 8, q = []; for (let t = S.i, c = 0; t <= Math.min(S.m, r.end ? r.t : S.m) && c < 400; t += S.i, c++) q.push(t); return `<text x="0" y="${y + 16}">${esc(r.n0)}</text><rect x="150" y="${y}" width="${(x(r.d) - 150).toFixed(1)}" height="22" rx="4" class="${r.end ? 'done' : 'run'}"/>${q.map(t => `<circle cx="${x(t).toFixed(1)}" cy="${y + 11}" r="2.4" class="${r.end && t === r.t ? 'hit' : 'q'}"/>`).join('')}`; }).join('') + `<text x="150" y="${T.length * 34 + 20}">début</text><text x="690" y="${T.length * 34 + 20}" text-anchor="end">${Math.round(mx)} s, échelle resserrée</text>`;
    const n = R.reduce((a, r) => a + r.n, 0), lag = Math.max(...R.map(r => r.end ? r.lag : Infinity)), e = R.filter(r => r.end).length, set = (k, v, ok) => { const d = $(el, `[data-${k}]`); d.className = ok ? 'ok' : 'ko'; d.firstChild.textContent = v; }, a = n <= 100, l = lag <= 5, c = e === T.length; set('a', n, a); set('b', lag === Infinity ? 'jamais su' : lag + ' s', l); set('c', `${e}/${T.length}`, c);
    if (a && l && c && !won) { won = true; fb(el, true, '<b>Réglage tenable.</b> Cent questions au plus, cinq secondes de retard au plus, et surtout un délai maximal plus long que le retour arrière de vManage, qui en prend un peu plus de 300.'); solve(); } else if (!won) fb(el, false, !c ? 'Une tâche au moins est abandonnée avant sa fin : ton script annoncera un échec qui n\'en est pas un, ou ne saura rien.' : !a ? 'Tout est suivi, mais tu poses trop de questions pour quatre tâches.' : 'Tu apprends la fin trop tard.');
  };
  el.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { S[k] = +e.target.value; draw(); } }); draw(); el._cappoll = { set: (i, m) => { for (const [k, v] of [['i', i], ['m', m]]) { const r = $(el, `[data-k="${k}"]`); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } } };
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime, cours btsqos : mini-jeux propres au cours. Ils interrogent le simulateur du cours (G.BTQ), le même que dans les missions.
   btqTerm : terminal guidé · btqLire : trouver une ligne dans une vraie sortie · btqVoix : dégrader un appel et lire sa note ·
   btqFile : faire passer la voix devant · btqSip : dérouler un appel, message par message · btqCalc : dimensionner ·
   btqEtiq : étiqueter les flux et voir le résultat · btqMix : régler file et mise en forme · btqOffres : choisir une offre ·
   btqRapport : écrire pour un destinataire · btqTrace : trace pour le portfolio. */
(function (G) {
'use strict';
const Q = G.BTQ, E = Q.E, LK = Q.LK, K = G.GAMEKIT, esc = K.esc, J = G.GAMES;
const $ = (r, s) => r.querySelector(s), fr = (x, d = 0) => x.toFixed(d).replace('.', ',');
const fb = (el, ok, h) => { const f = $(el, '.gfb'); f.className = 'gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = h; };
const lock = (b, sel) => { b.dataset.lock = 1; b.querySelectorAll(sel).forEach(x => { x.disabled = true; }); };
const mk = net => E.createLab({ id: 'btsqos-lecon', net });
// sortie réelle d'une commande sur un réseau de leçon ; pre : commandes préparatoires sur la même machine
Q.sortie = (net, dev, cmd, pre = []) => { const L = mk(net), S = E.session(L, dev); if (S.kind === 'ios') E.exec(S, 'enable'); for (const c of pre) E.exec(S, c); return (E.exec(S, cmd).out || '').replace(/^\n+|\n+$/g, ''); };
// étape validée par la commande tapée, abréviations comprises, si l'outil ne l'a pas refusée
Q.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/i, '').replace(/\s+/g, ' '));

// ================================================================ 1. terminal guidé
/* opts = { net, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }], end? } ; last = { dev, cmd, out, ok } */
J.btqTerm = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net), devs = o.devs, T = {}; let cur = devs[0], k = 0, done = false;
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: L.D[n].kind === 'ios' ? `${n}, console simulée. « ? » montre la suite, Tab complète.\n` : `${n}, terminal Debian simulé. Tape help pour la liste des outils.\n`, h: [], p: -1 }; if (!o.zero && L.D[n].kind === 'ios') E.exec(T[n].S, 'enable'); });
  el.innerHTML = `<div class="btq-g"><p class="btq-task" aria-live="polite"></p>${devs.length > 1 ? `<div class="btq-tabs" role="tablist" aria-label="Machines">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="btq-term"><pre class="btq-scr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="btq-line"><span class="btq-pr"></span><input type="text" class="btq-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="btq-row"><button type="button" class="btn ghost sm btq-hint">Montre-moi la commande</button><button type="button" class="btn ghost sm btq-zero">Recommencer</button><span class="btq-steps"></span></div></div>`;
  const scr = $(el, '.btq-scr'), inp = $(el, '.btq-in'), pr = $(el, '.btq-pr');
  const paint = b => esc(b).split('\n').map(x => /^\[Aide\]/.test(x) ? `<span class="btq-aid">${x}</span>` : x).join('\n');
  const draw = () => {
    const t = T[cur]; scr.innerHTML = paint(t.buf); scr.scrollTop = scr.scrollHeight; pr.textContent = t.ask || E.prompt(t.S);
    el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.btq-steps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.btq-hint').hidden = done;
    $(el, '.btq-task').innerHTML = done ? `<b>Réussi.</b> ${o.end || 'Tu peux continuer à explorer ce terminal.'}` : `${o.steps[k].dev && devs.length > 1 ? `<b>${o.steps[k].dev}</b> : ` : ''}${o.steps[k].t}`;
  };
  const run = cmd => {
    const t = T[cur], p = t.ask || E.prompt(t.S); t.buf += p + cmd + '\n'; if (cmd.trim()) t.h.push(cmd); t.p = -1; const r = E.exec(t.S, cmd) || {}; t.ask = r.ask || null; if (r.clear) t.buf = ''; if (r.out) t.buf += r.out.replace(/\n+$/, '') + '\n';
    const log = (L.R[cur] && L.R[cur].out.splice(0)) || []; if (log.length) t.buf += log.join('\n') + '\n'; for (const n of devs) if (n !== cur && L.R[n]) { const x = L.R[n].out.splice(0); if (x.length) T[n].buf += x.join('\n') + '\n'; }
    const last = { dev: cur, cmd: cmd.trim(), out: r.out || '', ok: !/\[Aide\]|^% /m.test(r.out || '') };
    if (!done && k < o.steps.length) { const s = o.steps[k]; let y = false; if (!s.dev || s.dev === cur) try { y = !!s.c(L, E.api, last); } catch (e) { y = false; } if (y) { k++; const z = o.steps[k]; if (z && z.dev && z.dev !== cur) cur = z.dev; if (!z) { done = true; solve(); } } } draw();
  };
  inp.addEventListener('keydown', e => {
    const t = T[cur]; if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; run(v); } else if (e.key === 'Tab' && inp.value.trim()) { e.preventDefault(); const c = E.complete(t.S, inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && t.S.kind === 'ios') { e.preventDefault(); t.buf += E.prompt(t.S) + inp.value + '?\n' + E.help(t.S, inp.value) + '\n'; draw(); } else if (e.key === 'ArrowUp' && t.h.length) { e.preventDefault(); t.p = t.p < 0 ? t.h.length - 1 : Math.max(0, t.p - 1); inp.value = t.h[t.p]; }
  });
  $(el, '.btq-zero').addEventListener('click', () => J.btqTerm(el, o, solve));
  $(el, '.btq-hint').addEventListener('click', () => { const s = o.steps[k]; if (s.dev) cur = s.dev; draw(); inp.value = s.sol; inp.focus({ preventScroll: true }); });
  if (devs.length > 1) $(el, '.btq-tabs').addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el._btq = { run, sol: () => o.steps[k] && o.steps[k].sol, dev: d => { cur = d; draw(); }, step: () => o.steps[k] };
};

// ================================================================ 2. lire une vraie sortie : cliquer la bonne ligne
/* rounds = [{ p, cmd, out: texte ou () => texte, a: /ligne attendue/, w }] */
J.btqLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const ls = (typeof r.out === 'function' ? r.out() : r.out).split('\n'), good = ls.findIndex(x => r.a.test(x));
  b.innerHTML = `<div class="btq-g"><p>${r.p}</p><div class="btq-out" role="group" aria-label="Sortie de la commande"><div class="btq-cmd">${esc(r.cmd)}</div>${ls.map((x, i) => x.trim() ? `<button type="button" class="btq-ln" data-i="${i}">${esc(x)}</button>` : '<div class="btq-ln">&nbsp;</div>').join('')}</div></div>`; b.dataset.good = good;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; lock(b, '[data-i]'); const i = +t.dataset.i; $(b, `[data-i="${good}"]`).classList.add('btq-good'); if (r.a.test(ls[i])) t.classList.add('btq-good'); else t.classList.add('btq-picked'); done(i === good || r.a.test(ls[i]), r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');

// ================================================================ 3. dégrader un appel : attente, gigue, pertes
const PHRASE = 'Bon-jour I-nès, la li-vrai-son est ar-ri-vée au stade, porte nu-mé-ro sept, on t\'at-tend.'.split(/(?<=[-\s])/);
/* goals = [{ t, c(r, v), w }] ; r = note calculée, v = { q, j, p } */
J.btqVoix = (el, o = {}, solve = () => {}) => {
  const v = Object.assign({ q: 5, j: 2, p: 0 }, o.start), S = [['q', 'Attente dans les files', 0, 500, 10, 'ms'], ['j', 'Gigue', 0, 100, 2, 'ms'], ['p', 'Pertes', 0, 20, .5, '%']]; let k = 0;
  el.innerHTML = `<div class="btq-g"><p class="btq-task" aria-live="polite"></p><div class="btq-sls">${S.map(([n, t, a, b, s]) => `<label class="btq-sl"><span>${t}</span><input type="range" data-n="${n}" min="${a}" max="${b}" step="${s}" value="${v[n]}"><output></output></label>`).join('')}</div><div class="btq-oreille"><small>Ce qu'Agathe entend</small><p class="btq-mots"></p></div><div class="btq-duo"><div><small>Note de l'appel, MOS de 1 à 5</small><b class="btq-note"></b></div><div><small>Délai de bouche à oreille</small><b class="btq-del"></b></div><div><small>Verdict</small><b class="btq-ver"></b></div></div><div class="gfb"></div></div>`;
  const draw = () => {
    const r = Q.voiceScore('g711', v.q, v.j, v.p / 100); S.forEach(([n, , , , st, u]) => { $(el, `[data-n="${n}"]`).closest('label').querySelector('output').textContent = `${fr(v[n], st < 1 ? 1 : 0)} ${u}`; });
    $(el, '.btq-mots').innerHTML = PHRASE.map((w, i) => { const x = ((i * 37 + 11) % 100) / 100, lost = x < v.p / 100 * 2.6, late = !lost && x < v.p / 100 * 2.6 + r.late * 2.2; return `<span class="${lost ? 'perdu' : late ? 'tard' : ''}">${lost || late ? '…' : esc(w.replace(/-$/, ''))}</span>${/\s$/.test(w) ? ' ' : ''}`; }).join('');
    const n = $(el, '.btq-note'); n.textContent = fr(r.mos, 1); n.className = 'btq-note ' + Q.mosCl(r.mos); $(el, '.btq-del').textContent = r.d + ' ms'; $(el, '.btq-ver').textContent = r.mos >= 4 ? 'net' : r.mos >= 3.6 ? 'supportable' : r.mos >= 3.1 ? 'pénible' : 'inutilisable';
    $(el, '.btq-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Tous les défis sont relevés.</b> Continue à jouer, ou passe à la suite.'; return r;
  };
  const chk = () => { const r = draw(); if (k < o.goals.length && o.goals[k].c(r, v)) { fb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); draw(); } };
  el.addEventListener('input', e => { const n = e.target.dataset.n; if (!n) return; v[n] = +e.target.value; draw(); }); el.addEventListener('change', e => { if (e.target.dataset.n) chk(); });
  draw(); fb(el, true, o.intro || 'Déplace un curseur, puis relâche-le. Les points de suspension sont des syllabes que l\'oreille n\'a pas eues à temps.');
  el._btq = { set: x => { Object.assign(v, x); S.forEach(([n]) => { $(el, `[data-n="${n}"]`).value = v[n]; }); chk(); } };
};

// ================================================================ 4. une porte, une file : qui passe devant ?
/* Vrai calcul : liaison à 10 Mbit/s, paquets de copie de 1500 octets, paquets de voix de 218 octets, un toutes les 20 ms. */
J.btqFile = (el, o = {}, solve = () => {}) => {
  const st = { n: 0, mode: 'fifo' }; let k = 0; const TC = 1.2, TV = .174;
  const run = () => { // la rafale de copie arrive juste avant le premier paquet de voix
    const w = []; let q = []; for (let i = 0; i < st.n; i++) q.push({ c: 'b', t: 0 }); q.push({ c: 'v', t: 0 }, { c: 'v', t: 20 }); const out = []; let t = 0;
    if (st.mode === 'prio') { const b = q.filter(x => x.c === 'b'), v = q.filter(x => x.c === 'v'); while (b.length || v.length) { const pv = v.length && v[0].t <= t; const x = pv ? v.shift() : b.length ? b.shift() : v.shift(); t = Math.max(t, x.t); out.push(Object.assign({ s: t }, x)); if (x.c === 'v') w.push(t - x.t); t += x.c === 'v' ? TV : TC; } }
    else for (const x of q) { t = Math.max(t, x.t); out.push(Object.assign({ s: t }, x)); if (x.c === 'v') w.push(t - x.t); t += x.c === 'v' ? TV : TC; }
    return { out, w: Math.max(...w), gig: Math.abs(w[0] - w[1]) };
  };
  el.innerHTML = `<div class="btq-g"><p class="btq-task" aria-live="polite"></p><label class="btq-sl"><span>Paquets de copie arrivés juste avant la voix</span><input type="range" min="0" max="60" step="5" value="0" data-n><output></output></label><div class="btq-row" role="group" aria-label="Règle de la file">${[['fifo', 'Une seule file'], ['prio', 'La voix passe devant'], ['tout', 'Tout le monde passe devant']].map(([m, t]) => `<button type="button" class="btn ghost sm" data-m="${m}">${t}</button>`).join('')}</div><div class="btq-porte" aria-hidden="true"></div><p class="btq-leg"><i class="v"></i>voix <i class="b"></i>copie. La porte est à gauche : le plus à gauche sort en premier.</p><div class="btq-duo"><div><small>Attente du paquet de voix</small><b class="btq-note"></b></div><div><small>Écart entre deux paquets de voix</small><b class="btq-del"></b></div></div><div class="gfb"></div></div>`;
  const draw = () => { const r = run(); $(el, 'output').textContent = st.n; el.querySelectorAll('[data-m]').forEach(b => { const on = b.dataset.m === st.mode; b.classList.toggle('btq-on', on); b.setAttribute('aria-pressed', on); }); $(el, '.btq-porte').innerHTML = r.out.map(x => `<i class="${x.c}"></i>`).join(''); const n = $(el, '.btq-note'); n.textContent = fr(r.w, 1) + ' ms'; n.className = 'btq-note ' + (r.w < 5 ? 'ok' : r.w < 30 ? 'mid' : 'ko'); $(el, '.btq-del').textContent = fr(r.gig, 1) + ' ms'; $(el, '.btq-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Terminé.</b> Tu as vu tout ce qu\'une file sait faire.'; return r; };
  const chk = () => { const r = draw(); if (k < o.goals.length && o.goals[k].c(r, st)) { fb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); draw(); } };
  $(el, 'input').addEventListener('input', e => { st.n = +e.target.value; draw(); }); $(el, 'input').addEventListener('change', chk); el.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { st.mode = b.dataset.m; chk(); } });
  draw(); fb(el, true, 'La porte laisse sortir un paquet à la fois. Un gros paquet la bloque 1,2 ms à 10 Mbit/s.'); el._btq = { set: x => { Object.assign(st, x); $(el, 'input').value = st.n; chk(); } };
};

// ================================================================ 5. dérouler un appel SIP, message par message
/* names, steps = [{ f, t, m, why, alt: [2 mauvais], w }] : f et t = colonne de départ et d'arrivée */
J.btqSip = (el, o = {}, solve = () => {}) => {
  let k = 0, free = true; const N = o.names, H = 54 + o.steps.length * 34, X = i => 90 + i * (500 / (N.length - 1));
  el.innerHTML = `<div class="btq-g"><p class="btq-task" aria-live="polite"></p><svg class="btq-ech" viewBox="0 0 680 ${H}" role="img" aria-label="Échange de messages SIP"></svg><div class="btq-ch" role="group" aria-label="Message suivant"></div><div class="gfb"></div><div class="rnext"><button type="button" class="btn btq-go" hidden>Message suivant</button></div></div>`;
  const draw = () => {
    $(el, 'svg').innerHTML = N.map((n, i) => `<line x1="${X(i)}" y1="34" x2="${X(i)}" y2="${H - 8}" class="v"/><text x="${X(i)}" y="20">${n}</text>`).join('') + o.steps.slice(0, k + (free ? 0 : 1)).map((s, i) => { const y = 58 + i * 34, a = X(s.f), b = X(s.t), d = b > a ? -1 : 1; return `<g class="${s.voix ? 'rtp' : ''} ${i === k ? 'cur' : ''}"><line x1="${a}" y1="${y}" x2="${b + d * 8}" y2="${y}"/><path d="M${b} ${y}l${d * 10}-5v10z"/>${s.voix ? `<path d="M${a} ${y}l${-d * 10}-5v10z"/>` : ''}<text x="${(a + b) / 2}" y="${y - 7}">${esc(s.m)}</text></g>`; }).join('');
    const z = o.steps[k], c = $(el, '.btq-ch'); if (!z) { $(el, '.btq-task').innerHTML = `<b>Échange complet.</b> ${o.end || ''}`; c.innerHTML = ''; return; }
    $(el, '.btq-task').innerHTML = `<b>Message ${k + 1} sur ${o.steps.length}.</b> ${z.why}`; if (free) { delete c.dataset.lock; const l = K.shuffle([[z.m, 1], ...z.alt.map(x => [x, 0])]); c.innerHTML = l.map(([m, g]) => `<button type="button" class="btn btq-opt" data-g="${g}"><code>${esc(m)}</code></button>`).join(''); }
  };
  $(el, '.btq-ch').addEventListener('click', e => { const b = e.target.closest('[data-g]'), c = $(el, '.btq-ch'); if (!b || c.dataset.lock) return; const z = o.steps[k], y = b.dataset.g === '1'; lock(c, 'button'); $(c, '[data-g="1"]').classList.add('btq-good'); if (!y) b.classList.add('btq-picked'); free = false; draw(); fb(el, y, `<b>${y ? 'Oui.' : 'Non, c\'était ' + esc(z.m) + '.'}</b> ${z.w}`); if (k === o.steps.length - 1) { k++; free = true; draw(); solve(); } else { const g = $(el, '.btq-go'); g.hidden = false; g.focus({ preventScroll: true }); } });
  $(el, '.btq-go').addEventListener('click', () => { k++; free = true; $(el, '.btq-go').hidden = true; draw(); fb(el, true, 'Qui parle à qui, et pour dire quoi ?'); }); draw(); fb(el, true, o.intro || 'Choisis le message qui convient. Une erreur ne bloque pas, elle s\'explique.');
};

// ================================================================ 6. combien d'appels, combien de débit ?
J.btqCalc = (el, o = {}, solve = () => {}) => {
  const v = { n: 5, c: 'g711', l: 10 }; let k = 0; const LI = [2, 5, 10, 20, 50, 100];
  el.innerHTML = `<div class="btq-g"><p class="btq-task" aria-live="polite"></p><label class="btq-sl"><span>Appels en même temps</span><input type="range" data-n="n" min="1" max="60" value="5"><output></output></label><label class="btq-sl"><span>Débit de la liaison</span><input type="range" data-n="l" min="0" max="${LI.length - 1}" value="2"><output></output></label><div class="btq-row" role="group" aria-label="Codec">${[['g711', 'G.711, son de référence'], ['g729', 'G.729, son compressé']].map(([c, t]) => `<button type="button" class="btn ghost sm" data-c="${c}">${t}</button>`).join('')}</div><div class="btq-pile" aria-hidden="true"></div><p class="btq-leg"><i class="v"></i>la voix elle-même <i class="b"></i>les en-têtes de chaque paquet</p><div class="btq-duo"><div><small>Un appel, dans chaque sens</small><b class="u"></b></div><div><small>Tous les appels</small><b class="t"></b></div><div><small>Part de la liaison</small><b class="btq-note"></b></div></div><div class="gfb"></div></div>`;
  const calc = () => { const u = Q.callBw(v.c); return { u, tot: u * v.n, part: u * v.n / (v.l * 1000) }; };
  const draw = () => { const r = calc(), pay = Q.CODEC[v.c].kbps / r.u * 100; el.querySelector('[data-n="n"]').parentNode.querySelector('output').textContent = v.n; el.querySelector('[data-n="l"]').parentNode.querySelector('output').textContent = v.l + ' Mbit/s'; el.querySelectorAll('[data-c]').forEach(b => { const on = b.dataset.c === v.c; b.classList.toggle('btq-on', on); b.setAttribute('aria-pressed', on); }); $(el, '.btq-pile').innerHTML = `<i class="v" style="width:${pay}%"></i><i class="b" style="width:${100 - pay}%"></i>`; $(el, '.u').textContent = fr(r.u, 1) + ' kbit/s'; $(el, '.t').textContent = r.tot >= 1000 ? fr(r.tot / 1000, 2) + ' Mbit/s' : fr(r.tot) + ' kbit/s'; const n = $(el, '.btq-note'); n.textContent = fr(r.part * 100, r.part < .1 ? 1 : 0) + ' %'; n.className = 'btq-note ' + (r.part <= .333 ? 'ok' : r.part <= .6 ? 'mid' : 'ko'); $(el, '.btq-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Terminé.</b> Tu sais dimensionner la voix d\'une liaison.'; return r; };
  const chk = () => { const r = draw(); if (k < o.goals.length && o.goals[k].c(r, v)) { fb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); draw(); } }, put = e => { const n = e.target.dataset.n; if (n) { v[n] = n === 'l' ? LI[+e.target.value] : +e.target.value; draw(); } };
  el.addEventListener('input', put); el.addEventListener('change', e => { put(e); chk(); }); el.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { v.c = b.dataset.c; chk(); } }); draw(); fb(el, true, 'La règle du métier : la voix ne prend pas plus d\'un tiers de la liaison.'); el._btq = { set: x => { Object.assign(v, x); el.querySelector('[data-n="n"]').value = v.n; el.querySelector('[data-n="l"]').value = LI.indexOf(v.l); chk(); } };
};

// ================================================================ 7. poser les étiquettes et regarder le réseau réagir
const ETI = [['EF', 46], ['CS3', 24], ['AF21', 18], ['CS1', 8], ['aucune', 0]];
J.btqEtiq = (el, o = {}, solve = () => {}) => {
  const L = mk({ flows: LK.CHARGE, ios: { 'rt-siege': LK.SORTIE() + '\n' + LK.att(LK.W1, 'SORTIE-LIAISON') } }), F = ['V1', 'S1', 'M1', 'B1', 'N1'], want = { V1: 46, S1: 24, M1: 18, B1: 8, N1: 0 }, v = { V1: 0, S1: 0, M1: 0, B1: 0, N1: 0 }; let won = false; const uid = 'btqe' + Math.random().toString(36).slice(2, 7);
  el.innerHTML = `<div class="btq-g"><p>${o.intro}</p><div class="btq-imp">${F.map(f => `<div class="r" data-f="${f}"><label for="${uid}${f}"><b>${Q.FLOWS[f].n}</b><span class="et"></span></label><select id="${uid}${f}" data-s="${f}">${ETI.map(([t, n]) => `<option value="${n}"${n ? '' : ' selected'}>${t}</option>`).join('')}</select></div>`).join('')}</div><div class="btq-row"><button type="button" class="btn sm btq-ok">Vérifier mes étiquettes</button></div><div class="gfb"></div></div>`;
  const draw = () => { F.forEach(f => { L.F[f].force = v[f]; }); Q.compute(L); F.forEach(f => { const x = L.c.fl[f], b = f === 'V1' ? `file ${x.path}, note ${fr(x.mos, 1)}` : `file ${x.path}, ${x.thr >= 1000 ? fr(x.thr / 1000, 1) + ' Mbit/s' : x.thr + ' kbit/s'}`; $(el, `[data-f="${f}"] .et`).textContent = b; }); return L.c.fl; };
  el.addEventListener('change', e => { const f = e.target.dataset.s; if (!f) return; v[f] = +e.target.value; el.querySelectorAll('.r').forEach(r => r.classList.remove('y', 'n')); draw(); });
  $(el, '.btq-ok').addEventListener('click', () => { draw(); const bad = F.filter(f => v[f] !== want[f]); F.forEach(f => { const r = $(el, `[data-f="${f}"]`); r.classList.toggle('y', !bad.includes(f)); r.classList.toggle('n', bad.includes(f)); }); if (!bad.length) { fb(el, true, `<b>Bien rangé.</b> ${o.end}`); if (!won) { won = true; solve(); } return; } fb(el, false, v.B1 === 46 ? 'La copie dans la file de la voix : elle la remplit, et la voix paie. Regarde sa note.' : F.filter(f => v[f] === 46).length > 1 ? 'Plusieurs flux portent EF. Si tout le monde est prioritaire, plus personne ne l\'est.' : `${bad.length} étiquette${bad.length > 1 ? 's' : ''} à revoir. Relis la convention d'Aurora.`); });
  draw(); fb(el, true, 'Les files sont déjà en place sur rt-siege. Il ne manque que les étiquettes.'); el._btq = { solve: () => { F.forEach(f => { v[f] = want[f]; $(el, `[data-s="${f}"]`).value = want[f]; }); $(el, '.btq-ok').click(); } };
};

// ================================================================ 8. régler la file prioritaire et la mise en forme
/* contrat à 50 Mbit/s sur un port à 1 Gbit/s ; goals = [{ t, c(r, v), w }] */
J.btqMix = (el, o = {}, solve = () => {}) => {
  const v = Object.assign({ sh: 0, p: 1000, n: 5 }, o.start); let k = 0;
  const calc = () => { const cfg = LK.M1 + '\n' + LK.SORTIE(v.p) + (v.sh ? `\npolicy-map LIAISON-50M\nclass class-default\nshape average ${Math.round(v.sh * 1e6)}\nservice-policy SORTIE-LIAISON\n${LK.att(LK.W1, 'LIAISON-50M')}` : '\n' + LK.att(LK.W1, 'SORTIE-LIAISON')), L = mk({ flows: { V1: { calls: v.n }, S1: {}, M1: {}, N1: {}, B1: {} }, tpl: LK.TOS, ios: { 'rt-siege': cfg }, port: 1e6, wan: { cir: 5e7, buf: 220 } }); return { L, mos: L.c.fl.V1.mos, loss: L.c.fl.V1.loss, q: L.c.fl.V1.q, op: L.c.eg['rt-siege'].prov.bloat, cop: L.c.fl.B1.thr / 1000 }; };
  el.innerHTML = `<div class="btq-g"><p class="btq-task" aria-live="polite"></p><label class="btq-sl"><span>Mise en forme (shape)</span><input type="range" data-n="sh" min="0" max="60" step="2.5" value="${v.sh}"><output></output></label><label class="btq-sl"><span>Priorité de la voix</span><input type="range" data-n="p" min="200" max="2000" step="100" value="${v.p}"><output></output></label><label class="btq-sl"><span>Appels en cours</span><input type="range" data-n="n" min="1" max="15" value="${v.n}"><output></output></label><div class="btq-bouchon" aria-live="polite"><div class="a"><b>rt-siege</b><span></span></div><i aria-hidden="true"></i><div class="z"><b>opérateur</b><span></span></div></div><div class="btq-duo"><div><small>Note des appels</small><b class="btq-note"></b></div><div><small>Voix : attente et pertes</small><b class="d"></b></div><div><small>Copie de sauvegarde</small><b class="c"></b></div></div><div class="gfb"></div></div>`;
  const draw = () => { const r = calc(), out = (n, t) => { el.querySelector(`[data-n="${n}"]`).parentNode.querySelector('output').textContent = t; }; out('sh', v.sh ? fr(v.sh, 1) + ' Mbit/s' : 'aucune'); out('p', v.p + ' kbit/s'); out('n', v.n); const a = $(el, '.btq-bouchon .a'), z = $(el, '.btq-bouchon .z'), my = v.sh && !r.op; a.classList.toggle('on', !!my); z.classList.toggle('on', r.op); $(a, 'span').textContent = my ? 'La file est ici. Tes classes décident.' : 'Le port n\'est jamais plein, tes classes ne servent pas.'; $(z, 'span').textContent = r.op ? 'La file est ici. Personne ne lit les étiquettes.' : 'Tout passe sans attendre.'; const n = $(el, '.btq-note'); n.textContent = fr(r.mos, 1); n.className = 'btq-note ' + Q.mosCl(r.mos); $(el, '.d').textContent = `${fr(r.q)} ms, ${fr(r.loss * 100, 1)} %`; $(el, '.c').textContent = fr(r.cop, 1) + ' Mbit/s'; $(el, '.btq-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Tous les défis sont relevés.</b> Continue à chercher la limite, ou passe à la suite.'; return r; };
  const chk = () => { const r = draw(); if (k < o.goals.length && o.goals[k].c(r, v)) { fb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); draw(); } }; el.addEventListener('input', e => { if (e.target.dataset.n) { v[e.target.dataset.n] = +e.target.value; draw(); } }); el.addEventListener('change', e => { if (e.target.dataset.n) chk(); });
  draw(); fb(el, true, 'Contrat : 50 Mbit/s. Port du routeur : 1 Gbit/s. La copie tourne. Le calcul est celui de la mission.'); el._btq = { set: x => { Object.assign(v, x); ['sh', 'p', 'n'].forEach(n => { el.querySelector(`[data-n="${n}"]`).value = v[n]; }); chk(); } };
};

// ================================================================ 9. confronter des offres à des exigences, puis choisir
/* crit = [texte], offres = [{ n, l: [lignes], ok: [0|1 par critère], w: [explication par critère] }], a : offre à retenir */
J.btqOffres = (el, o = {}, solve = () => {}) => {
  const v = o.offres.map(() => o.crit.map(() => -1)); let won = false, ch = -1; el.innerHTML = `<div class="btq-g"><p>${o.intro}</p><div class="btq-off">${o.offres.map((f, i) => `<section data-o="${i}"><h5>${f.n}</h5><ul>${f.l.map(x => `<li>${x}</li>`).join('')}</ul><div class="cr">${o.crit.map((c, j) => `<div class="k" data-k="${i}-${j}"><span>${c}</span><span class="b" role="group" aria-label="${esc(c)}, ${esc(f.n)}"><button type="button" data-v="${i}-${j}-1">Tenu</button><button type="button" data-v="${i}-${j}-0">Non tenu</button></span><p class="w" hidden></p></div>`).join('')}</div><button type="button" class="btn ghost sm" data-c="${i}" aria-pressed="false">Je retiens cette offre</button></section>`).join('')}</div><div class="btq-row"><button type="button" class="btn sm btq-ok">Rendre l'analyse</button></div><div class="gfb"></div></div>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'), c = e.target.closest('[data-c]'); if (b) { const [i, j, x] = b.dataset.v.split('-').map(Number); v[i][j] = x; const r = $(el, `[data-k="${i}-${j}"]`); r.classList.remove('y', 'n'); $(r, '.w').hidden = true; r.querySelectorAll('button').forEach(z => { z.classList.toggle('on', z === b); z.setAttribute('aria-pressed', z === b); }); return; }
    if (c) { ch = +c.dataset.c; el.querySelectorAll('[data-c]').forEach(z => { const on = z === c; z.classList.toggle('btq-on', on); z.setAttribute('aria-pressed', on); }); return; } if (!e.target.closest('.btq-ok')) return;
    if (v.flat().includes(-1)) { fb(el, false, `Il reste ${v.flat().filter(x => x < 0).length} case(s) sans avis. Un dossier de choix ne laisse pas de blanc.`); return; } let bad = 0; o.offres.forEach((f, i) => f.ok.forEach((g, j) => { const y = v[i][j] === g, r = $(el, `[data-k="${i}-${j}"]`), w = $(r, '.w'); if (!y) bad++; r.classList.toggle('y', y); r.classList.toggle('n', !y); w.hidden = y; w.innerHTML = f.w[j]; }));
    if (bad) fb(el, false, `${bad} avis à revoir. Compare chaque chiffre de l'offre avec l'exigence.`); else if (ch !== o.a) fb(el, false, ch < 0 ? 'L\'analyse est juste. Il reste à retenir une offre.' : o.non); else { fb(el, true, `<b>Dossier accepté.</b> ${o.end}`); if (!won) { won = true; solve(); } }
  });
  fb(el, true, 'Pour chaque offre, dis si chaque exigence est tenue. Puis choisis.'); el._btq = { solve: () => { o.offres.forEach((f, i) => f.ok.forEach((g, j) => $(el, `[data-v="${i}-${j}-${g}"]`).click())); $(el, `[data-c="${o.a}"]`).click(); $(el, '.btq-ok').click(); } };
};

// ================================================================ 10. écrire pour un destinataire
/* parts = [{ n, o: [textes], a, w }] ; choisir une phrase par partie, relire, corriger */
J.btqRapport = (el, o = {}, solve = () => {}) => {
  const v = o.parts.map(() => -1), uid = 'btq' + Math.random().toString(36).slice(2, 8); let won = false;
  el.innerHTML = `<div class="btq-g"><div class="btq-mail"><p><small>À</small> <b>${o.to}</b></p><p><small>Objet</small> <b>${o.obj}</b></p></div>${o.parts.map((p, i) => `<fieldset class="btq-part" data-p="${i}"><legend>${p.n}</legend>${p.o.map((t, j) => `<label><input type="radio" name="${uid}${i}" value="${j}"><span>${t}</span></label>`).join('')}<p class="w" hidden></p></fieldset>`).join('')}<div class="btq-row"><button type="button" class="btn sm btq-ok">Envoyer</button></div><div class="gfb"></div></div>`;
  el.addEventListener('change', e => { if (e.target.type !== 'radio') return; const f = e.target.closest('[data-p]'); v[+f.dataset.p] = +e.target.value; f.classList.remove('y', 'n'); $(f, '.w').hidden = true; });
  $(el, '.btq-ok').addEventListener('click', () => { if (v.includes(-1)) { fb(el, false, 'Il manque une partie. Un compte rendu incomplet déclenche toujours un appel.'); return; } let bad = 0; o.parts.forEach((p, i) => { const y = v[i] === p.a, f = $(el, `[data-p="${i}"]`), w = $(f, '.w'); if (!y) bad++; f.classList.toggle('y', y); f.classList.toggle('n', !y); w.hidden = y; w.innerHTML = p.w; }); if (bad) fb(el, false, `Avant d'envoyer, relis : ${bad} partie${bad > 1 ? 's ne conviennent' : ' ne convient'} pas à ce lecteur.`); else { fb(el, true, `<b>Envoyé.</b> ${o.end || ''}`); if (!won) { won = true; solve(); } } });
  fb(el, true, o.intro || 'Une phrase par partie. Pense à la personne qui va lire.');
};

// ================================================================ 11. trace pour le portfolio, gardée dans ce navigateur seulement
const F3 = ['Ce que j\'ai fait', 'Pourquoi', 'Comment je l\'ai vérifié'];
J.btqTrace = (el, o = {}, solve = () => {}) => {
  const key = 'uptime-trace-' + o.id, uid = 'btqt' + Math.random().toString(36).slice(2, 7); let v = ['', '', ''], won = false; try { v = JSON.parse(localStorage.getItem(key)) || v; } catch (e) { /* stockage indisponible : la trace reste à l'écran */ }
  el.innerHTML = `<div class="btq-g"><p>Compétence travaillée : <b>${o.codes}</b>. Une phrase par case, comme si tu l'expliquais à un jury.</p>${F3.map((f, i) => `<label class="btq-ta" for="${uid}${i}"><b>${f}</b><textarea id="${uid}${i}" data-i="${i}" rows="2" maxlength="400">${esc(v[i])}</textarea></label>`).join('')}<div class="btq-row"><button type="button" class="btn sm" data-save>Garder ma trace</button><button type="button" class="btn ghost sm" data-copy>Copier</button><button type="button" class="btn ghost sm" data-ex aria-expanded="false">Voir un exemple</button></div><div class="btq-ex" hidden>${o.ex.map((x, i) => `<p><b>${F3[i]}.</b> ${x}</p>`).join('')}</div><div class="gfb"></div></div>`;
  el.addEventListener('click', e => {
    const x = e.target.closest('[data-ex]'); if (x) { const d = $(el, '.btq-ex'); d.hidden = !d.hidden; x.setAttribute('aria-expanded', !d.hidden); return; } const t = [...el.querySelectorAll('textarea')].map(a => a.value.trim());
    if (e.target.closest('[data-copy]')) { const no = () => fb(el, false, 'Le navigateur bloque la copie. Sélectionne le texte à la main.'), p = G.navigator && G.navigator.clipboard && G.navigator.clipboard.writeText(F3.map((f, i) => `${f} : ${t[i]}`).join('\n')); if (p) p.then(() => fb(el, true, 'Trace copiée. Colle-la dans ton portfolio.'), no); else no(); return; }
    if (!e.target.closest('[data-save]')) return; const k = t.findIndex(a => a.length < 15); if (k >= 0) { fb(el, false, `Il manque une vraie phrase dans « ${F3[k]} ». L'exemple peut t'aider, mais écris avec tes mots.`); $(el, `[data-i="${k}"]`).focus(); return; }
    let ok = true; try { localStorage.setItem(key, JSON.stringify(t)); } catch (er) { ok = false; } fb(el, true, ok ? '<b>Trace gardée dans ce navigateur.</b> Copie-la aussi dans ton portfolio : vider le navigateur l\'effacerait.' : '<b>Trace prête.</b> Ce navigateur refuse de la garder : copie-la dans ton portfolio.'); if (!won) { won = true; solve(); }
  });
  fb(el, true, 'Ni mot de passe, ni adresse publique réelle dans une trace : un portfolio se montre.');
};
})(typeof window !== 'undefined' ? window : globalThis);

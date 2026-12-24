/* Uptime · Le centre de services (BTS SIO SISR) — mini-jeux propres au cours (contrat (el, opts, solve)). Styles .csu-g-* (course.css).
   Une réponse se compare toujours par son index ou par un état, jamais par son texte affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.CSU, WP = X.win, T = X.time; const { esc, fb, shuffle } = K, { ic, pri } = X.ui.c;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const card = (t, body) => `<div class="csu-g-card">${t ? `<h4>${t}</h4>` : ''}${body}</div>`;
const nextBtn = t => ` <button type="button" class="btn sm csu-g-next">${t || 'Suite'}</button>`;
const frame = (el, html) => { el.innerHTML = `<div class="game csu-g">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };

// ===================================================================== 1. La grille : poser chaque demande au croisement urgence × impact
// opts.rounds = [{ who, p, u: [urgences acceptées], i: [impacts acceptés], hu, hi, w }]
W.csuMatrix = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, over = false; const g = frame(el, '<div class="csu-g-top"></div><div class="csu-g-mx" role="group" aria-label="Grille urgence et impact"></div>');
  const draw = pick => { const r = R[ri]; $(g, '.csu-g-top').innerHTML = card(`${ic('user')} ${esc(r.who)} <small>${ri + 1} / ${R.length}</small>`, `<p>« ${r.p} »</p>`);
    $(g, '.csu-g-mx').innerHTML = `<i></i>${[1, 2, 3, 4, 5].map(i => `<b>${X.IMP[i]}</b>`).join('')}${[5, 4, 3, 2, 1].map(u => `<b class="r">${X.URG[u]}</b>${[1, 2, 3, 4, 5].map(i => `<button type="button" data-u="${u}" data-i="${i}" class="p${X.MATRIX[u][i]} ${pick && pick[0] === u && pick[1] === i ? 'pick' : ''}" ${over ? 'disabled' : ''} aria-label="Urgence ${X.URG[u].toLowerCase()}, impact ${X.IMP[i].toLowerCase()}, priorité ${X.PRI[X.MATRIX[u][i]].toLowerCase()}">${X.PRI[X.MATRIX[u][i]]}</button>`).join('')}`).join('')}<span class="ax">Impact : combien de personnes, quelle activité ?</span>`; };
  g.addEventListener('click', e => {
    if (e.target.closest('.csu-g-next')) { ri++; over = false; draw(); fb(g, true, 'Compte les personnes, puis demande-toi combien de temps on peut attendre.'); return; }
    const b = e.target.closest('[data-u]'); if (!b || over) return; const r = R[ri], u = +b.dataset.u, i = +b.dataset.i, gu = r.u.includes(u), gi = r.i.includes(i);
    if (gu && gi) { over = true; draw([u, i]); const last = ri === R.length - 1; fb(g, true, `<b>Priorité ${X.PRI[X.MATRIX[u][i]].toLowerCase()}.</b> ${r.w}${last ? '' : nextBtn('Demande suivante')}`); if (last) solve(); }
    else fb(g, false, gu ? `L'urgence est juste. Revois l'impact : ${r.hi}` : gi ? `L'impact est juste. Revois l'urgence : ${r.hu}` : `Ni l'un ni l'autre. ${r.hi} ${r.hu}`);
  }); draw(); fb(g, true, 'Ligne : l\'urgence. Colonne : l\'impact. Clique sur la case qui convient.');
};

// ===================================================================== 2. Le tri des faits : rayer ce qui n'aide pas à dépanner
// opts.rounds = [{ t, frags: [[morceau, à rayer ?]], w }]
W.csuFacts = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="csu-g">${card(esc(r.t), `<p class="csu-g-frags">${r.frags.map(([t], i) => `<button type="button" data-f="${i}" aria-pressed="false">${esc(t)}</button>`).join(' ')}</p>`)}<div class="csu-g-foot"><button type="button" class="go">Ma description est prête</button></div></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const f = e.target.closest('[data-f]'); if (f) { const on = f.classList.toggle('cut'); f.setAttribute('aria-pressed', on); return; }
    if (!e.target.closest('.go')) return; b.dataset.lock = 1; let ok = true;
    $$(b, '[data-f]').forEach(x => { x.disabled = true; const want = !!r.frags[+x.dataset.f][1], cut = x.classList.contains('cut'); if (want !== cut) ok = false; x.classList.add(want === cut ? 'right' : 'wrong'); }); $(b, '.go').disabled = true; done(ok, r.w);
  });
}, solve, o.intro || 'Clique sur chaque morceau à rayer : opinion, supposition ou détail inutile. Garde les faits.');

// ===================================================================== 3. Le traducteur : remplacer le jargon, morceau par morceau
// opts.rounds = [{ to, parts: ['texte fixe' | { o: [propositions], a: index juste, n: { index: 'pourquoi pas' } }], w }]
W.csuPlain = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, v, over; const g = frame(el, '<div class="csu-g-top"></div>');
  const holes = () => R[ri].parts.map((p, i) => typeof p === 'string' ? -1 : i).filter(i => i >= 0);
  const draw = () => { const r = R[ri]; $(g, '.csu-g-top').innerHTML = card(`${ic('send')} Message à ${esc(r.to)} <small>${ri + 1} / ${R.length}</small>`, `<p class="csu-g-frags">${r.parts.map((p, i) => typeof p === 'string' ? esc(p) : `<button type="button" data-h="${i}" class="swap" ${over ? 'disabled' : ''}>${esc(p.o[v[i]])}</button>`).reduce((a, x) => a + (/^[.,;]/.test(x) ? '' : ' ') + x, '')}</p>`) + `<div class="csu-g-foot"><button type="button" class="go" ${over ? 'disabled' : ''}>Envoyer</button></div>`; };
  const start = () => { over = false; v = {}; holes().forEach(i => { v[i] = R[ri].parts[i].s || 0; }); draw(); fb(g, true, 'Clique sur un morceau en pointillés pour changer de formulation. Envoie quand tout est clair pour cette personne.'); };
  g.addEventListener('click', e => {
    if (e.target.closest('.csu-g-next')) { ri++; start(); return; } if (over) return;
    const h = e.target.closest('[data-h]'); if (h) { const i = +h.dataset.h; v[i] = (v[i] + 1) % R[ri].parts[i].o.length; draw(); const n = $(g, `[data-h="${i}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if (!e.target.closest('.go')) return; const bad = holes().find(i => v[i] !== R[ri].parts[i].a);
    if (bad != null) { const n = $(g, `[data-h="${bad}"]`); n.classList.add('wrong'); fb(g, false, `« ${esc(R[ri].parts[bad].o[v[bad]])} » : ${R[ri].parts[bad].n[v[bad]] || 'cette personne ne comprendra pas, ou mal.'}`); return; }
    over = true; draw(); $$(g, '[data-h]').forEach(x => x.classList.add('right')); const last = ri === R.length - 1; fb(g, true, `<b>Message envoyé.</b> ${R[ri].w}${last ? '' : nextBtn('Autre destinataire')}`); if (last) solve();
  }); start();
};

// ===================================================================== 4. L'escalier du réseau : tester de proche en proche, puis désigner l'étage en panne
// opts.rounds = [{ p, res: [[ok ? 1 : 0, 'résultat affiché'] × 5], a: index, w }]
const STEPS = [['Le câble', 'plug', 'Regarder le voyant'], ['L\'adresse', 'pc', 'ipconfig /all'], ['La passerelle', 'net', 'ping de la passerelle'], ['Le DNS', 'folder', 'nslookup intranet'], ['Le site', 'screen', 'ouvrir le site']];
W.csuSteps = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, seen = 0, over = false; const g = frame(el, '<div class="csu-g-top"></div><div class="csu-g-steps"></div>');
  const draw = () => { const r = R[ri]; $(g, '.csu-g-top').innerHTML = `<p><b>${ri + 1} / ${R.length}</b> ${r.p}</p>`; $(g, '.csu-g-steps').innerHTML = STEPS.map(([t, i, cmd], k) => { const s = k < seen, x = r.res[k]; return `<div class="${s ? x[0] ? 'ok' : 'ko' : ''}"><span class="ic">${ic(i)}</span><b>${t}</b>${s ? `<code>${esc(x[1])}</code><button type="button" data-a="${k}" ${over ? 'disabled' : ''}>La panne est ici</button>` : `<button type="button" class="test" data-t="${k}" ${k === seen ? '' : 'disabled'}>${esc(cmd)}</button>`}</div>`; }).join(''); };
  g.addEventListener('click', e => {
    if (e.target.closest('.csu-g-next')) { ri++; seen = 0; over = false; draw(); fb(g, true, 'Recommence par le bas de l\'escalier : le câble.'); return; } if (over) return;
    const t = e.target.closest('[data-t]'); if (t) { seen++; draw(); fb(g, true, seen < 5 ? 'Lis le résultat. Tout va bien à cet étage ? Alors passe au suivant. Sinon, désigne-le.' : 'Tu as tout testé : quel est le premier étage qui ne répond pas comme prévu ?'); const n = $(g, `[data-t="${seen}"]`); if (n) n.focus({ preventScroll: true }); return; }
    const a = e.target.closest('[data-a]'); if (!a) return; if (+a.dataset.a === R[ri].a) { over = true; draw(); const last = ri === R.length - 1; fb(g, true, `<b>Trouvé.</b> ${R[ri].w}${last ? '' : nextBtn('Panne suivante')}`); if (last) solve(); } else fb(g, false, R[ri].res[+a.dataset.a][0] ? 'Cet étage répond normalement. Continue à monter.' : 'Cet étage échoue, mais à cause d\'un étage plus bas. Cherche le premier qui échoue.');
  }); draw(); fb(g, true, 'Monte l\'escalier dans l\'ordre, une marche à la fois.');
};

// ===================================================================== 5. L'horloge des délais : poser l'échéance en heures d'ouverture
// opts.rounds = [{ t, open: ['AAAA-MM-JJ', 'HH:MM'], min, wait?: minutes, w }]
W.csuClock = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const open = T.n(...r.open), due = X.bizAdd(open, r.min + (r.wait || 0)), days = 3, d0 = Math.floor(open / 1440); let v = open;
  const pos = t => { const d = Math.floor(t / 1440) - d0, m = t % 1440; return (d + Math.max(0, Math.min(1, (m - 420) / 780))) / days * 100; };
  const dayBox = Array.from({ length: days }, (_, k) => { const s = T.day((d0 + k) * 1440), dim = X.util.DT.long(s).startsWith('dimanche'); return `<div class="${dim ? 'off' : ''}"><small>${X.util.DT.long(s).replace(/ \d{4}$/, '')}</small><i></i></div>`; }).join('');
  b.innerHTML = `<div class="csu-g">${card(esc(r.t), `<dl class="csu-g-kv"><dt>Ouvert le</dt><dd>${T.fr(open)}</dd><dt>Délai de résolution</dt><dd>${T.dur(r.min)} ouvrées</dd>${r.wait ? `<dt>Passé « En attente »</dt><dd>${T.dur(r.wait)} ouvrées</dd>` : ''}</dl><div class="csu-g-days">${dayBox}<span class="o" style="left:${pos(open)}%">ouvert</span><span class="d"><b></b></span></div><div class="csu-g-slide"><button type="button" data-s="-30" aria-label="Une demi-heure plus tôt">−30 min</button><button type="button" data-s="30" aria-label="Une demi-heure plus tard">+30 min</button><button type="button" data-s="120" aria-label="Deux heures plus tard">+2 h</button><button type="button" data-s="-120" aria-label="Deux heures plus tôt">−2 h</button><button type="button" class="go">C'est l'échéance</button></div><p class="csu-g-note">Ouvert ${X.HOURS.label}. Les boutons sautent la nuit et le dimanche.</p>`)}</div>`;
  const back = (t, m) => { while (m > 0) { t--; const q = ((t % 1440) + 1440) % 1440; if (X.bizNext(t) === t && q >= X.HOURS.from && q < X.HOURS.to) m--; if (t <= open) return open; } return t; };
  const paint = () => { const f = $(b, '.d'); f.style.left = pos(v) + '%'; $(f, 'b').textContent = `${T.fr(v).slice(0, 5)} à ${T.hm(v)}`; }; paint();
  b.addEventListener('click', e => { if (b.dataset.lock) return; const s = e.target.closest('[data-s]'); if (s) { const m = +s.dataset.s; v = m > 0 ? Math.min((d0 + days) * 1440 - 330, X.bizAdd(v, m)) : back(v, -m); return paint(); } if (!e.target.closest('.go')) return; b.dataset.lock = 1; $$(b, 'button').forEach(x => { x.disabled = true; }); const ok = Math.abs(v - due) < 15 || X.bizDiff(Math.min(v, due), Math.max(v, due)) < 15; done(ok, `${ok ? '' : `L'échéance tombait le ${T.fr(due)}. `}${r.w}`); });
}, solve, o.intro || 'Avance le repère jusqu\'à l\'heure limite. Attention à la fermeture du soir.');

// ===================================================================== 6. La note à composer : une rubrique à la fois
// opts.rounds = [{ p, name, slots: [{ k, o: [...], a, no: { index: 'pourquoi pas' } }], w }]
W.csuNote = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, si = 0; const g = frame(el, '<div class="csu-g-top"></div><div class="csu-g-nb"><div class="csu-g-paper"></div><div class="csu-g-pick"></div></div>'), START = 'Quelle phrase servira à quelqu\'un qui n\'était pas là ?';
  const draw = () => { const r = R[ri], s = r.slots[si]; $(g, '.csu-g-top').innerHTML = `<p><b>${ri + 1} / ${R.length}</b> ${r.p}</p>`; $(g, '.csu-g-paper').innerHTML = `<h5>${esc(r.name)}</h5>${r.slots.map((x, i) => `<p class="${i < si ? 'on' : i === si ? 'cur' : ''}"><b>${esc(x.k)} :</b> ${i < si ? esc(x.o[x.a]) : i === si ? 'à choisir' : ''}</p>`).join('')}`; $(g, '.csu-g-pick').innerHTML = s ? shuffle(s.o.map((_, i) => i)).map(i => `<button type="button" data-i="${i}">${esc(s.o[i])}</button>`).join('') : ''; };
  g.addEventListener('click', e => {
    if (e.target.closest('.csu-g-next')) { ri++; si = 0; draw(); fb(g, true, START); return; } const b = e.target.closest('[data-i]'); if (!b) return; const r = R[ri], s = r.slots[si], i = +b.dataset.i;
    if (i !== s.a) { b.disabled = true; b.classList.add('wrong'); fb(g, false, s.no[i]); return; } si++; draw(); if (si < r.slots.length) { fb(g, true, 'Oui : précis, court, vérifiable. Rubrique suivante.'); return; }
    const last = ri === R.length - 1; fb(g, true, `<b>Note complète.</b> ${r.w}${last ? '' : nextBtn('Autre note')}`); if (last) solve();
  }); draw(); fb(g, true, START);
};

// ===================================================================== 7. Le poste d'essai : invite de commandes ou bureau, avec une consigne
// opts = { pc: nom d'un PC de X.PCS, n: mission dont il a l'état, admin?, goal: { t, c(PC, WP) }, tip?, win?, setup?(PC) }
const goalBox = o => `<div class="csu-g-goal"><span></span><div><small>Consigne</small><b>${o.goal.t}</b>${o.tip ? `<p>${o.tip}</p>` : ''}</div></div>`;
// le terminal et le bureau restent hors de .csu-g : les styles des boutons du jeu ne doivent pas les atteindre
const embed = (el, o, cls) => { el.innerHTML = `<div class="game csu-w"><div class="csu-g">${goalBox(o)}</div><div class="${cls}"></div><div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };
const bench = o => { const w = X.PCS[o.pc].make({ n: o.n, flags: o.flags || {} }); w.ev = []; if (o.setup) o.setup(w, WP); return w; };
const watcher = (g, o, w, solve) => { let done = false; return () => { if (done) return; let v = false; try { v = !!o.goal.c(w, WP); } catch (e) { v = false; } if (v) { done = true; $(g, '.csu-g-goal').classList.add('y'); fb(g, true, `<b>Consigne remplie.</b> ${o.win || ''}`); solve(); } }; };
W.csuTerm = (el, o = {}, solve = () => {}) => {
  const name = o.admin ? 'Invite (administrateur)' : 'Invite', w = bench(o); w.terms = { [name]: { as: o.admin ? 'support' : w.user, el: !!o.admin } }; const g = embed(el, o, 'csu-g-tm'), check = watcher(g, o, w, solve);
  const t = G.Uptime.term.create({ E: WP.engine, L: w, name, banner: `${w.host}, invite de commandes simulée. Tu ne peux rien casser.`, onCommand: check, onActivity: () => {} }); $(g, '.csu-g-tm').appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  fb(g, true, 'Clique dans la zone noire, tape la commande, puis appuie sur Entrée.'); el._csu = { L: w, t };
};
W.csuDesk = (el, o = {}, solve = () => {}) => {
  const w = bench(o), g = embed(el, o, 'csu-g-dk'), check = watcher(g, o, w, solve);
  const d = WP.desktop($(g, '.csu-g-dk'), { L: w, setUrl: () => {}, changed: check, toast: h => fb(g, true, h) }); fb(g, true, 'Voici l\'écran du poste. Agis comme si tu étais assis devant.'); el._csu = { L: w, d };
};

// ===================================================================== 8. La trace pour le portfolio : trois lignes à composer
// opts.lines = [{ h, o: [propositions], a, w }]
W.csuTrace = (el, o = {}, solve = () => {}) => {
  const L = o.lines, got = L.map(() => false); let msg = ['ok', 'Choisis, pour chaque ligne, la phrase qu\'un jury pourrait vérifier.'], bad = {};
  const paint = () => { el.innerHTML = `<div class="csu-g csu-g-trace">${L.map((l, i) => `<section class="${got[i] ? 'done' : ''}"><h5>${esc(l.h)}</h5>${got[i] ? `<p>${esc(l.o[l.a])}</p>` : l.o.map((t, j) => `<button type="button" data-l="${i}" data-j="${j}" class="${bad[i + '.' + j] ? 'wrong' : ''}">${esc(t)}</button>`).join('')}</section>`).join('')}<div class="gfb ${msg[0]}">${msg[1]}</div></div>`; };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-l]'); if (!t) return; const i = +t.dataset.l, j = +t.dataset.j, good = j === L[i].a; if (good) got[i] = true; else bad[i + '.' + j] = 1; const end = got.every(Boolean);
    msg = [good ? 'ok' : 'no', end ? '<b>Ta trace est prête.</b> Recopie ces lignes dans ton carnet, avec tes mots et la date.' : `<b>${good ? 'Oui.' : 'Pas celle-là.'}</b> ${good ? L[i].w : 'Un jury demandera : quoi exactement, pourquoi, et qu\'est-ce qui le prouve ?'}`]; paint(); if (end) solve();
  }); paint();
};
})(typeof window !== 'undefined' ? window : globalThis);

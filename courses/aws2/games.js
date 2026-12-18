/* Uptime · AWS 2 — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .aw2-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const X = G.AWS2;
const { fb, esc, rounds } = K;
const $ = (r, s) => r.querySelector(s);

// ===================================================================== 1. Le verdict SCP : le moteur d'évaluation du cours juge chaque demande
// opts.rounds = [{ who, req: { action, region }, levels: [{ n: 'Root', docs: [doc] }, …], idp: [doc], w }]
const VERD = [['allow', 'Autorisé'], ['scp', 'Refusé par une SCP'], ['iam', 'Refusé par IAM']];
const verdict = r => {
  const ctx = { 'aws:RequestedRegion': r.req.region || 'eu-west-3', 'aws:PrincipalArn': r.arn || 'arn:aws:iam::418275930162:role/AWSReservedSSO_AuroraAdmin_0f1e2d3c4b5a6978' };
  for (const l of r.levels || []) { const d = X.evalDocs(l.docs, r.req.action, '*', ctx); if (d.d !== 'allow') return 'scp'; }
  return X.evalDocs(r.idp || [], r.req.action, '*', ctx).d === 'allow' ? 'allow' : 'iam';
};
W.aw2Scp = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || [], (b, r, done) => {
  const a = verdict(r);
  b.innerHTML = `<div class="aw2-g"><div class="aw2-g-req"><b>${esc(r.who)}</b> appelle <code>${esc(r.req.action)}</code> dans <code>${esc(r.req.region || 'eu-west-3')}</code></div>
    <ol class="aw2-g-path">${(r.levels || []).map(l => `<li><span>${esc(l.n)}</span>${l.docs.map(d => `<pre>${esc(JSON.stringify(d.Statement, null, 1).replace(/\n\s*/g, ' '))}</pre>`).join('') || '<em>aucune SCP</em>'}</li>`).join('')}<li class="idp"><span>Stratégie d'identité</span>${(r.idp || []).map(d => `<pre>${esc(JSON.stringify(d.Statement, null, 1).replace(/\n\s*/g, ' '))}</pre>`).join('') || '<em>aucune</em>'}</li></ol>
    <div class="aw2-g-opts">${VERD.map(([k, t]) => `<button type="button" class="opt" data-v="${k}">${t}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-v]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-v]').forEach(x => { x.disabled = true; if (x.dataset.v === a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(t.dataset.v === a, r.w); });
}, solve, o.intro || 'Lis le chemin de la racine jusqu\'au compte, puis la stratégie d\'identité. Chaque niveau doit autoriser ; un seul refus explicite suffit à bloquer.');

// ===================================================================== 2. Ranger l'organisation : chaque compte dans la bonne OU
// opts = { ous: ['Security', …], accts: [{ n, d, ou, why }] }
W.aw2Ou = (el, o = {}, solve = () => {}) => {
  const ous = o.ous || [], accts = (o.accts || []).map((a, i) => Object.assign({ i, v: '' }, a)); let won = false;
  el.innerHTML = `<div class="game aw2-g"><p class="aw2-g-q">${o.intro || 'Place chaque compte dans l\'unité d\'organisation qui porte les bons garde-fous.'}</p><div class="aw2-g-ous">${ous.map(n => `<span class="aw2-g-ou">${esc(n)}</span>`).join('')}</div><div class="aw2-g-rows">${accts.map(a => `<div class="aw2-g-row" data-i="${a.i}"><div><b>${esc(a.n)}</b><small>${esc(a.d)}</small></div><select aria-label="OU de ${esc(a.n)}"><option value="">OU…</option>${ous.map(n => `<option>${esc(n)}</option>`).join('')}</select><span class="st" aria-live="polite"></span></div>`).join('')}</div><div class="aw2-g-act"><button type="button" class="btn" data-check>Vérifier</button></div><div class="gfb"></div></div>`;
  el.querySelectorAll('select').forEach(s => s.addEventListener('change', () => { accts[+s.closest('[data-i]').dataset.i].v = s.value; }));
  $(el, '[data-check]').addEventListener('click', () => {
    if (won) return; let ok = 0; const why = [];
    accts.forEach(a => { const st = $(el, `[data-i="${a.i}"] .st`); const good = a.v === a.ou; st.className = 'st ' + (good ? 'aw2-g-ok' : 'aw2-g-ko'); st.textContent = good ? '✓' : a.v ? '✗' : '?'; if (good) ok++; else if (a.v) why.push(`<b>${esc(a.n)}</b> : ${a.why}`); });
    if (ok === accts.length) { won = true; fb(el, true, '<b>Organisation rangée.</b> Les OU regroupent des comptes qui partagent les <b>mêmes garde-fous</b>, pas le même service ni le même chef.'); solve(); }
    else fb(el, false, `${ok} / ${accts.length} bien placés.${why.length ? '<br>' + why.join('<br>') : ' Choisis une OU pour chaque compte.'}`);
  });
};

// ===================================================================== 3. Perdre une zone : dimensionner pour la stabilité statique
// opts.rounds = [{ need, azs, w }] — capacité minimale à garder si une zone tombe, nombre de zones disponibles
W.aw2Az = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || [{ need: 4, azs: 3 }]; let k = 0, n = [], score = 0;
  el.innerHTML = `<div class="game aw2-g"><p class="aw2-g-q"></p><div class="aw2-g-azs"></div><p class="aw2-g-tot"></p><div class="aw2-g-act"><button type="button" class="btn" data-kill>Simuler la perte de chaque zone</button></div><div class="gfb"></div></div>`;
  const draw = () => { const r = R[k]; $(el, '.aw2-g-q').innerHTML = `Manche ${k + 1} / ${R.length} · Le site doit garder <b>${r.need} instances</b> même si une zone entière disparaît. Répartis le <b>minimum</b> d'instances sur ${r.azs} zones.`; $(el, '.aw2-g-azs').innerHTML = n.map((v, i) => `<div class="aw2-g-az"><b>eu-west-3${'abc'[i]}</b><div class="aw2-g-srv">${Array.from({ length: v }, () => '<i></i>').join('') || '<em>vide</em>'}</div><div class="aw2-g-step"><button type="button" class="btn sm" data-d="${i}|-1" aria-label="Retirer une instance en zone ${'abc'[i]}">−</button><span>${v}</span><button type="button" class="btn sm" data-d="${i}|1" aria-label="Ajouter une instance en zone ${'abc'[i]}">+</button></div></div>`).join(''); $(el, '.aw2-g-tot').innerHTML = `Total : <b>${n.reduce((a, b) => a + b, 0)}</b> instances`; };
  const start = () => { n = Array(R[k].azs).fill(1); draw(); fb(el, true, 'Ajuste chaque zone, puis simule les pannes.'); };
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-d]'); if (d) { const [i, s] = d.dataset.d.split('|').map(Number); n[i] = Math.max(0, Math.min(9, n[i] + s)); draw(); return; }
    if (e.target.closest('[data-next]')) { k++; start(); return; }
    if (!e.target.closest('[data-kill]')) return;
    const r = R[k]; const tot = n.reduce((a, b) => a + b, 0); const worst = Math.min(...n.map((v, i) => tot - v)); const best = r.azs * Math.ceil(r.need / (r.azs - 1)); // formule du cours : Auto Scaling répartit à parts égales entre les zones
    const lines = n.map((v, i) => `Zone ${'abc'[i]} perdue : il reste <b>${tot - v}</b>`).join(' · ');
    if (worst < r.need) { fb(el, false, `${lines}.<br>Une panne laisse moins de ${r.need} instances : le site sature. Une zone ne doit jamais porter plus que ce que les autres peuvent absorber.`); return; }
    if (tot > best) { fb(el, false, `${lines}.<br>Tu tiens la charge, mais avec ${tot} instances : on peut faire avec ${best}. Équilibre la répartition.`); return; }
    score++; const last = k === R.length - 1;
    fb(el, true, `${lines}.<br><b>Stabilité statique atteinte avec ${tot} instances.</b> ${r.w || ''}${last ? '' : ' <button type="button" class="btn sm" data-next>Manche suivante</button>'}`);
    if (last) solve();
  });
  start();
};

// ===================================================================== 4. Stratégie de reprise : RTO, RPO et budget
W.aw2Dr = (el, o = {}, solve = () => {}) => {
  const S = [['br', 'Sauvegarde et restauration', 'Heures', 'Heures (dernière sauvegarde)', '€'], ['pl', 'Veilleuse (pilot light)', 'Dizaines de minutes', 'Minutes', '€€'], ['ws', 'Veille active (warm standby)', 'Minutes', 'Secondes à minutes', '€€€'], ['aa', 'Actif-actif multisite', 'Quasi nul', 'Quasi nul', '€€€€']];
  return rounds(el, o.rounds || [], (b, r, done) => {
    b.innerHTML = `<div class="aw2-g"><div class="aw2-g-req">${r.p}</div><div class="aw2-g-dr">${S.map(([k, n, rto, rpo, c]) => `<button type="button" class="opt aw2-g-drc" data-s="${k}"><b>${n}</b><small>RTO ${rto} · RPO ${rpo} · ${c}</small></button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('[data-s]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-s]').forEach(x => { x.disabled = true; if (x.dataset.s === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(t.dataset.s === r.a, r.w); });
  }, solve, o.intro || 'Choisis la stratégie la moins chère qui respecte les exigences. Plus cher que nécessaire, c\'est aussi une erreur.');
};

// ===================================================================== 5. Cibles non saines : du symptôme à la cause
// opts.rounds = [{ cfg: [[clé, valeur]], state, reason, o: [causes], a, w }]
W.aw2Health = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="aw2-g"><div class="aw2-g-th"><span class="aw2-g-pill ${r.state === 'healthy' ? 'ok' : r.state === 'unused' ? 'off' : 'ko'}">${esc(r.state)}</span><code>${esc(r.reason || '')}</code></div><table class="aw2-g-cfg">${r.cfg.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table><div class="aw2-g-opts col">${r.o.map((t, i) => `<button type="button" class="opt" data-c="${i}">${t}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-c]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-c]').forEach(x => { x.disabled = true; if (+x.dataset.c === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.c === r.a, r.w); });
}, solve, o.intro || 'Voici ce que renvoie describe-target-health et la configuration autour. Trouve la vraie cause.');

// ===================================================================== 6. L'enquête CloudTrail : retrouver l'événement qui répond à la question
// opts = { events: [[heure, utilisateur, événement, région, détail]], rounds: [{ q, a: index, w }] }
W.aw2Trail = (el, o = {}, solve = () => {}) => {
  const ev = o.events || []; const R = o.rounds || []; let k = 0, score = 0, lock = false;
  el.innerHTML = `<div class="game aw2-g"><p class="aw2-g-q"></p><div class="aw2-g-tw"><table class="aw2-g-ev"><thead><tr><th>Heure (UTC)</th><th>Utilisateur</th><th>Événement</th><th>Région</th><th>Détail</th></tr></thead><tbody>${ev.map((e, i) => `<tr><td>${esc(e[0])}</td><td>${esc(e[1])}</td><td><button type="button" class="aw2-g-evb" data-e="${i}">${esc(e[2])}</button></td><td>${esc(e[3])}</td><td>${esc(e[4] || '')}</td></tr>`).join('')}</tbody></table></div><div class="aw2-g-act"><button type="button" class="btn" data-next hidden>Question suivante</button></div><div class="gfb"></div></div>`;
  const ask = () => { lock = false; el.querySelectorAll('[data-e]').forEach(b => { b.classList.remove('right', 'wrong'); b.disabled = false; }); $(el, '.aw2-g-q').innerHTML = `Question ${k + 1} / ${R.length} · ${R[k].q}`; $(el, '[data-next]').hidden = true; fb(el, true, 'Clique sur l\'événement qui répond.'); };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-next]')) { k++; ask(); return; }
    const b = e.target.closest('[data-e]'); if (!b || lock) return; lock = true; const r = R[k]; const ok = +b.dataset.e === r.a; if (ok) score++;
    el.querySelectorAll('[data-e]').forEach(x => { x.disabled = true; if (+x.dataset.e === r.a) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); });
    if (k < R.length - 1) { fb(el, ok, (ok ? '<b>Exact.</b> ' : '<b>Non.</b> ') + r.w); $(el, '[data-next]').hidden = false; }
    else { fb(el, ok, (ok ? '<b>Exact.</b> ' : '<b>Non.</b> ') + r.w + `<br><b>Score : ${score} / ${R.length}.</b>`); solve(score / R.length); }
  });
  if (R.length) ask();
};
})(typeof window !== 'undefined' ? window : globalThis);

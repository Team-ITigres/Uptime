/* Uptime · Linux pour l'admin — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .lx-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const { fb, esc } = K;
const X = G.LXSIM;
const $ = (r, s) => r.querySelector(s);

// ===================================================================== 1. lxterm : un vrai terminal simulé dans la scène, avec une consigne
// opts = { host, via?, prep?, after?, goal: { t, c(L, api) }, tip?, banner? }
const ADAPT = { session: (L, n) => X.engine.session(L, n), exec: (S, l) => X.engine.exec(S, l), prompt: S => X.engine.prompt(S), complete: (S, l) => X.engine.complete(S, l), help: () => '', classify: l => X.engine.classify(l), noHelpKey: true };
W.lxterm = (el, o = {}, solve = () => {}) => {
  const host = o.host || 'web01';
  const L = X.createLab({ routers: { [host]: o.via ? { via: o.via } : {} }, prep: o.prep, after: o.after });
  let done = false;
  el.innerHTML = `<div class="game lx-g lx-g-term"><div class="lx-g-goal"><span class="lx-g-dot"></span><div><small>Consigne</small><b>${o.goal.t}</b>${o.tip ? `<p>${o.tip}</p>` : ''}</div></div><div class="lx-g-tmount"></div><div class="gfb"></div></div>`;
  const mount = $(el, '.lx-g-tmount');
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L, X.api); } catch (e) { v = false; } if (v) { done = true; el.querySelector('.lx-g-goal').classList.add('y'); fb(el, true, `<b>Consigne remplie.</b> ${o.win || 'Tu peux continuer à explorer ce serveur.'}`); solve(); } };
  const U = G.Uptime;
  if (U && U.term && U.term.create) {
    const t = U.term.create({ E: ADAPT, L, name: host, banner: `${host} : ${o.banner || 'terminal simulé, comme en mission.'}`, onCommand: () => check(), onActivity: () => {} });
    mount.appendChild(t.el); t.show(); if (o.autofocus !== false && matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  } else {
    // repli minimal (tests hors coquille)
    const S = X.engine.session(L, host); mount.innerHTML = `<pre class="lx-g-out"></pre><input class="lx-g-in" aria-label="Commande">`; const out = $(mount, 'pre'), inp = $(mount, 'input');
    inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = inp.value; inp.value = ''; const r = X.engine.exec(S, l); out.textContent += X.engine.prompt(S) + l + '\n' + (r.out ? r.out + '\n' : ''); check(); });
  }
  fb(el, true, 'Tape tes commandes : la consigne se coche toute seule quand c\'est bon.');
  el._lxLab = L;
};

// ===================================================================== 2. lxperm : la calculette des droits
// opts.rounds = [{ p: 'énoncé', want: 0o750, dir?: bool, special?: bool, w?: 'explication' }]
W.lxperm = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || []; let ri = 0, m = 0o644, done = false;
  el.innerHTML = `<div class="game lx-g lx-g-perm"><div class="lx-g-q"></div><div class="lx-g-pgrid" role="group" aria-label="Droits"></div><div class="lx-g-spec"></div><div class="lx-g-read"><div><small>ls -l</small><code class="lx-g-ls"></code></div><div><small>chmod numérique</small><code class="lx-g-oct"></code></div><div><small>chmod symbolique</small><code class="lx-g-sym"></code></div></div><div class="lx-g-act"><button type="button" class="btn sm lx-g-ok">Valider</button></div><div class="gfb"></div></div>`;
  const who = [['u', 'Propriétaire', 6], ['g', 'Groupe', 3], ['o', 'Autres', 0]], bits = [['r', 'lire', 4], ['w', 'écrire', 2], ['x', R[0] && R[0].dir ? 'traverser' : 'exécuter', 1]];
  const draw = () => {
    const r = R[ri]; const dir = !!r.dir;
    $(el, '.lx-g-q').innerHTML = `<b>${ri + 1} / ${R.length}.</b> ${r.p}`;
    $(el, '.lx-g-pgrid').innerHTML = `<span></span>${bits.map(b => `<span class="lx-g-h">${b[0]}<small>${b[2] === 1 && dir ? 'traverser' : b[1]}</small></span>`).join('')}` + who.map(([k, t, sh]) => `<span class="lx-g-w">${t}</span>` + bits.map(([bk, , v]) => { const on = m & (v << sh); return `<button type="button" class="lx-g-bit ${on ? 'on' : ''}" data-b="${v << sh}" aria-pressed="${!!on}" aria-label="${t} : ${bk}">${on ? bk : '-'}</button>`; }).join('')).join('');
    $(el, '.lx-g-spec').innerHTML = r.special ? [['setuid', 0o4000], ['setgid', 0o2000], ['sticky', 0o1000]].map(([t, v]) => `<button type="button" class="chip lx-g-sp ${m & v ? 'on' : ''}" data-b="${v}" aria-pressed="${!!(m & v)}">${t}</button>`).join('') : '';
    const n = { t: dir ? 'd' : 'f', m }; $(el, '.lx-g-ls').textContent = `${X.modeStr(n)} 1 root ${dir ? 'webcom' : 'root'} ${dir ? '4096' : '1834'} ${dir ? 'partage' : 'script.sh'}`;
    $(el, '.lx-g-oct').textContent = (r.special || m & 0o7000 ? m.toString(8).padStart(4, '0') : (m & 0o777).toString(8).padStart(3, '0'));
    const sym = who.map(([k, , sh]) => k + '=' + bits.filter(([, , v]) => m & (v << sh)).map(b => b[0]).join('') + ((k === 'u' && m & 0o4000) || (k === 'g' && m & 0o2000) ? 's' : '') + (k === 'o' && m & 0o1000 ? 't' : '')).join(',');
    $(el, '.lx-g-sym').textContent = sym;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-b]'); if (b && !done) { m ^= +b.dataset.b; draw(); return; }
    if (e.target.closest('.lx-g-ok') && !done) { const r = R[ri]; if (m === r.want) { if (ri < R.length - 1) { fb(el, true, `<b>Exact : ${(r.want & 0o7777).toString(8).padStart(r.special ? 4 : 3, '0')}.</b> ${r.w || ''}`); ri++; m = R[ri].start != null ? R[ri].start : 0o644; setTimeout(draw, 10); } else { done = true; fb(el, true, `<b>Toutes les manches sont justes.</b> ${r.w || ''}`); solve(); } } else { const diff = (m ^ r.want); const part = diff & 0o700 ? 'le propriétaire' : diff & 0o070 ? 'le groupe' : diff & 0o007 ? 'les autres' : 'les bits spéciaux'; fb(el, false, `Pas encore : regarde <b>${part}</b>.`); } }
  });
  if (R[0] && R[0].start != null) m = R[0].start; draw(); fb(el, true, 'Clique les cases pour allumer ou éteindre chaque droit.');
};

// ===================================================================== 3. lxpipe : construire un pipeline qui répond à la question
// opts.rounds = [{ q, file, ref: 'commande de référence', pool: ['étapes'], w? }]
let pipeLab = null;
const pipeRun = cmd => { pipeLab = pipeLab || X.createLab({ routers: {} }); const r = X.runAs(pipeLab, 'web01', 'quentin', cmd, '/var/log/nginx'); return r.out; };
W.lxpipe = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || []; let ri = 0, chain = [], done = false;
  el.innerHTML = `<div class="game lx-g lx-g-pipe"><div class="lx-g-q"></div><div class="lx-g-chain" aria-label="Ton pipeline"></div><div class="lx-g-pool"></div><div class="lx-g-res"><small>Sortie</small><pre></pre></div><div class="gfb"></div></div>`;
  const draw = () => {
    const r = R[ri];
    $(el, '.lx-g-q').innerHTML = `<b>${ri + 1} / ${R.length}.</b> ${r.q}`;
    $(el, '.lx-g-chain').innerHTML = `<code class="lx-g-pfile">${esc(r.start)}</code>` + chain.map((c, k) => `<span class="lx-g-bar">|</span><button type="button" class="lx-g-step" data-k="${k}" title="Retirer">${esc(c)}</button>`).join('') + (chain.length ? '' : '<span class="lx-g-hint">← commence par la gauche, ajoute des étapes</span>');
    $(el, '.lx-g-pool').innerHTML = r.pool.map((c, k) => `<button type="button" class="chip lx-g-pc" data-p="${k}">${esc(c)}</button>`).join('');
    const cmd = [r.start, ...chain].join(' | '); const out = pipeRun(cmd); const want = pipeRun(r.ref);
    $(el, '.lx-g-res pre').textContent = (out.length > 1600 ? out.slice(0, 1600) + '\n…' : out) || '(rien)';
    if (!done && chain.length && out === want) { if (ri < R.length - 1) { fb(el, true, `<b>Bonne réponse.</b> ${r.w || ''} <button type="button" class="btn sm lx-g-next">Question suivante</button>`); } else { done = true; fb(el, true, `<b>Toutes les questions sont résolues.</b> ${r.w || ''}`); solve(); } }
    else if (!done) fb(el, true, chain.length ? 'La sortie ne répond pas encore à la question.' : 'Clique les commandes à enchaîner : la sortie se recalcule en direct.');
  };
  el.addEventListener('click', e => {
    if (e.target.closest('.lx-g-next')) { ri++; chain = []; draw(); return; }
    const p = e.target.closest('[data-p]'); if (p && !done) { if (chain.length < 6) chain.push(R[ri].pool[+p.dataset.p]); draw(); return; }
    const s = e.target.closest('[data-k]'); if (s && !done) { chain.splice(+s.dataset.k, 1); draw(); }
  });
  draw();
};

// ===================================================================== 4. lxcron : écrire la bonne ligne de planification
// opts.rounds = [{ p, want: '30 2 * * *', w? }]
W.lxcron = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || []; let ri = 0, done = false; const F = ['minute', 'heure', 'jour du mois', 'mois', 'jour de semaine'];
  el.innerHTML = `<div class="game lx-g lx-g-cron"><div class="lx-g-q"></div><div class="lx-g-fields">${F.map((f, k) => `<label><input type="text" data-f="${k}" value="*" spellcheck="false" autocomplete="off" aria-label="${f}"><small>${f}</small></label>`).join('')}<span class="lx-g-cmd">/usr/local/sbin/backup-intranet.sh</span></div><div class="lx-g-next5"><small>Prochaines exécutions</small><ol></ol></div><div class="lx-g-act"><button type="button" class="btn sm lx-g-ok">Valider</button></div><div class="gfb"></div></div>`;
  const D = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const runs = expr => { const j = X.cron.cronLine(expr + ' /bin/true', false); if (j.err) return { err: j.err }; const out = []; let t = Math.floor(X.T0 / 60000) * 60000; for (let k = 0; k < 60 * 24 * 40 && out.length < 6; k++, t += 60000) if (X.cron.cronMatch(j, t)) out.push(t); return { out }; };
  const val = () => [...el.querySelectorAll('[data-f]')].map(i => i.value.trim() || '*').join(' ');
  const draw = () => { const r = runs(val()); $(el, '.lx-g-next5 ol').innerHTML = r.err ? `<li class="ko">crontab : « ${esc(r.err)} » : la ligne serait refusée</li>` : r.out.map(t => { const d = X.util.loc(t); return `<li>${D[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')} à ${X.util.fmt.hm(t)}</li>`; }).join('') || '<li>Jamais dans les 40 prochains jours</li>'; };
  const setRound = () => { $(el, '.lx-g-q').innerHTML = `<b>${ri + 1} / ${R.length}.</b> ${R[ri].p}`; el.querySelectorAll('[data-f]').forEach(i => { i.value = '*'; }); draw(); };
  el.addEventListener('input', draw);
  el.addEventListener('click', e => { if (!e.target.closest('.lx-g-ok') || done) return; const r = R[ri]; const a = runs(val()), b = runs(r.want); const same = !a.err && a.out.length === b.out.length && a.out.every((t, k) => t === b.out[k]);
    if (same) { if (ri < R.length - 1) { fb(el, true, `<b>Oui : <code>${esc(r.want)}</code>.</b> ${r.w || ''}`); ri++; setTimeout(setRound, 10); } else { done = true; fb(el, true, `<b>Planification parfaite.</b> ${r.w || ''}`); solve(); } }
    else fb(el, false, a.err ? 'Cette ligne serait refusée par crontab.' : 'Les prochaines exécutions ne correspondent pas à la demande.'); });
  setRound(); fb(el, true, 'Cinq champs, dans l\'ordre : minute, heure, jour du mois, mois, jour de la semaine.');
};

// ===================================================================== 5. lxfw : ordonner une chaîne nftables
// opts = { pool: ['règle', …], packets: [{ d, p: {src, proto, dport, state}, want: 'accept'|'drop' }] }
W.lxfw = (el, o = {}, solve = () => {}) => {
  const pool = o.pool || []; let chain = [], policy = 'accept', done = false;
  el.innerHTML = `<div class="game lx-g lx-g-fw"><div class="lx-g-fwc"><div class="lx-g-fwh"><code>chain input {</code><div class="lx-g-pol"><code>type filter hook input priority filter; policy</code> <button type="button" class="lx-g-polb"></button><code>;</code></div></div><ol class="lx-g-rules"></ol><code>}</code></div><div class="lx-g-pool"></div><table class="lx-g-pk"><thead><tr><th>Paquet entrant sur web01</th><th>Attendu</th><th>Résultat</th></tr></thead><tbody></tbody></table><div class="gfb"></div></div>`;
  const T = { ip: '10.20.10.21', nft: null, ufw: null };
  const evalAll = () => { T.nft = { tables: [{ fam: 'inet', name: 'filter', chains: [{ name: 'input', hook: 'input', policy, rules: chain.map(r => X.nft.nftRule(r)) }] }] }; return o.packets.map(pk => X.fwVerdict({}, T, Object.assign({ state: 'new' }, pk.p))); };
  const draw = () => {
    $(el, '.lx-g-polb').textContent = policy; $(el, '.lx-g-polb').className = 'lx-g-polb ' + policy;
    $(el, '.lx-g-rules').innerHTML = chain.map((r, k) => `<li><code>${esc(r)}</code><span><button type="button" class="lx-g-mv" data-up="${k}" aria-label="Monter" ${k ? '' : 'disabled'}>↑</button><button type="button" class="lx-g-mv" data-rm="${k}" aria-label="Retirer">✕</button></span></li>`).join('') || '<li class="lx-g-empty">(aucune règle : ajoute-en depuis la liste)</li>';
    $(el, '.lx-g-pool').innerHTML = pool.map((r, k) => chain.includes(r) ? '' : `<button type="button" class="chip lx-g-pc" data-add="${k}"><code>${esc(r)}</code></button>`).join('');
    const v = evalAll(); let good = 0;
    $(el, '.lx-g-pk tbody').innerHTML = o.packets.map((pk, k) => { const ok = (v[k] === 'accept') === (pk.want === 'accept'); if (ok) good++; return `<tr class="${ok ? 'ok' : 'ko'}"><td>${pk.d}</td><td>${pk.want === 'accept' ? 'accepté' : 'bloqué'}</td><td><b>${v[k] === 'accept' ? 'accepté' : v[k] === 'reject' ? 'rejeté' : 'jeté (drop)'}</b></td></tr>`; }).join('');
    if (!done && good === o.packets.length) { done = true; fb(el, true, `<b>Chaîne correcte.</b> ${o.win || ''}`); solve(); }
    else if (!done) fb(el, true, `${good} / ${o.packets.length} paquets ont le bon sort. ${policy === 'accept' ? 'Avec <code>policy accept</code>, tout ce qui n\'est pas explicitement bloqué passe.' : ''}`);
  };
  el.addEventListener('click', e => { if (done) return; const t = e.target.closest('button'); if (!t) return;
    if (t.classList.contains('lx-g-polb')) policy = policy === 'accept' ? 'drop' : 'accept';
    else if (t.dataset.add != null) chain.push(pool[+t.dataset.add]);
    else if (t.dataset.up != null) { const k = +t.dataset.up; [chain[k - 1], chain[k]] = [chain[k], chain[k - 1]]; }
    else if (t.dataset.rm != null) chain.splice(+t.dataset.rm, 1);
    draw(); });
  draw();
};
})(window);

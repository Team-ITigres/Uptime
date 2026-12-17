/* Uptime · Bases de données pour l'admin — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .db-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.DBX, EN = X.eng;
const { fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const $$ = (r, s) => [...r.querySelectorAll(s)];

// ===================================================================================== 1. dbterm : un vrai terminal dans la scène, avec une consigne vérifiée sur l'état
// opts = { setup: 'db-2', host: 'sql-bil01', goal: { t, c(L, api) }, tip?, win? }
const ADAPT = { session: (L, n) => EN.session(L, n), exec: (S, l) => EN.exec(S, l), prompt: S => EN.prompt(S), complete: (S, l) => EN.complete(S, l), help: () => '', classify: l => EN.classify(l), noHelpKey: true, writeText: (S, f, v) => EN.writeText(S, f, v) };
W.dbterm = (el, o = {}, solve = () => {}) => {
  const L = X.createLab({ id: o.setup || 'db-2' }); L.__typed = [];
  const host = o.host || Object.keys(L.H)[0]; let done = false;
  el.innerHTML = `<div class="game db-g db-g-term"><div class="db-g-goal"><span class="db-g-dot" aria-hidden="true"></span><div><small>Consigne</small><b>${o.goal.t}</b>${o.tip ? `<p>${o.tip}</p>` : ''}</div></div><div class="db-g-tmount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L, X.api); } catch (e) { v = false; } if (v) { done = true; $(el, '.db-g-goal').classList.add('y'); fb(el, true, `<b>Consigne remplie.</b> ${o.win || 'Tu peux continuer à explorer ce serveur.'}`); solve(); } };
  const onCmd = l => { if (typeof l === 'string' && l.trim()) L.__typed.push(l.trim()); check(); };
  const U = G.Uptime;
  if (U && U.term && U.term.create) {
    const t = U.term.create({ E: ADAPT, L, name: host, banner: `${host} : terminal simulé, comme en mission.`, onCommand: onCmd, onActivity: () => {} });
    $(el, '.db-g-tmount').appendChild(t.el); t.show(); if (o.autofocus !== false && matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  } else {
    const S = EN.session(L, host); $(el, '.db-g-tmount').innerHTML = `<pre class="db-g-out"></pre><input class="db-g-in" aria-label="Commande">`; const out = $(el, '.db-g-out'), inp = $(el, '.db-g-in');
    inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = inp.value; inp.value = ''; const p = EN.prompt(S); const r = EN.exec(S, l); out.textContent += p + l + '\n' + (r.out ? r.out + '\n' : ''); onCmd(l); });
  }
  fb(el, true, 'Tape tes commandes : la consigne se coche toute seule quand c\'est fait.');
  el._dbLab = L;
};

// ===================================================================================== 2. dbchain : choisir la chaîne de restauration minimale
// opts.rounds = [{ target, items: [[kind 'F'|'D'|'L', quand, libellé]], want: [index…] (ordre), w }]
W.dbchain = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || []; let ri = 0, pick = [], done = false;
  el.innerHTML = `<div class="game db-g db-g-chain"><div class="db-g-q"></div><div class="db-g-cat" role="group" aria-label="Sauvegardes disponibles"></div><div class="db-g-seq"><small>Ordre de restauration</small><ol></ol></div><div class="db-g-act"><button type="button" class="btn sm ghost db-g-reset">Recommencer</button><button type="button" class="btn sm db-g-ok">Lancer la restauration</button></div><div class="gfb" aria-live="polite"></div></div>`;
  const tag = k => ({ F: 'FULL', D: 'DIFF', L: 'LOG' })[k];
  const draw = () => {
    const r = R[ri];
    $(el, '.db-g-q').innerHTML = `<b>${ri + 1} / ${R.length}.</b> Revenir à <b>${esc(r.target)}</b>.`;
    $(el, '.db-g-cat').innerHTML = r.items.map(([k, when, lab], i) => `<button type="button" class="db-g-bk k${k} ${pick.includes(i) ? 'on' : ''}" data-i="${i}" aria-pressed="${pick.includes(i)}"><span class="db-g-kind">${tag(k)}</span><span class="db-g-when">${esc(when)}</span><small>${esc(lab)}</small></button>`).join('');
    $(el, '.db-g-seq ol').innerHTML = pick.length ? pick.map(i => `<li><span class="db-g-kind k${r.items[i][0]}">${tag(r.items[i][0])}</span> ${esc(r.items[i][1])}${i === r.want[r.want.length - 1] && pick[pick.length - 1] === i ? ' <i>STOPAT</i>' : ''}</li>`).join('') : '<li class="db-g-empty">Clique les sauvegardes dans l\'ordre où tu les restaures.</li>';
  };
  el.addEventListener('click', e => {
    if (done) return; const b = e.target.closest('[data-i]');
    if (b) { const i = +b.dataset.i; pick = pick.includes(i) ? pick.filter(x => x !== i) : pick.concat(i); draw(); return; }
    if (e.target.closest('.db-g-reset')) { pick = []; draw(); return; }
    if (e.target.closest('.db-g-ok')) {
      const r = R[ri]; const ok = pick.length === r.want.length && pick.every((x, k) => x === r.want[k]);
      if (!ok) { const first = r.items[pick[0]]; fb(el, false, !pick.length ? 'Aucune sauvegarde choisie.' : first && first[0] !== 'F' ? 'Une restauration commence toujours par une sauvegarde complète.' : pick.length > r.want.length ? 'Ta chaîne fonctionnerait peut-être, mais elle contient des étapes inutiles : vise la plus courte.' : 'Cette chaîne ne permet pas d\'atteindre la cible : regarde quelle différentielle sert de base et si les journaux se suivent sans trou.'); return; }
      if (ri < R.length - 1) { fb(el, true, `<b>Chaîne valide.</b> ${r.w || ''} <button type="button" class="btn sm db-g-next">Demande suivante</button>`); return; }
      done = true; fb(el, true, `<b>Toutes les chaînes sont justes.</b> ${r.w || ''}`); solve();
    }
  });
  el.addEventListener('click', e => { if (e.target.closest('.db-g-next')) { ri++; pick = []; draw(); fb(el, true, ''); } });
  draw(); fb(el, true, 'Clique les sauvegardes dans l\'ordre de restauration, puis lance la restauration.');
};

// ===================================================================================== 3. dbhba : ordonner pg_hba.conf
// opts.rounds = [{ lines: ['hostssl …'], tests: [[libellé, { user, db, ip, local, repl }, attendu 'scram-sha-256'|'reject'|'peer'|'aucune']], drop?: bool, w }]
W.dbhba = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || []; let ri = 0, lines = [], off = new Set(), done = false;
  el.innerHTML = `<div class="game db-g db-g-hba"><div class="db-g-q"></div><div class="db-g-file" role="list" aria-label="pg_hba.conf"></div><table class="db-g-tests"><thead><tr><th scope="col">Tentative de connexion</th><th scope="col">Attendu</th><th scope="col">Obtenu</th></tr></thead><tbody></tbody></table><div class="gfb" aria-live="polite"></div></div>`;
  const load = () => { lines = R[ri].lines.slice(); off = new Set(); };
  const evalAll = () => {
    const rules = X.parseHba(lines.filter((l, i) => !off.has(l)).join('\n'));
    return R[ri].tests.map(([lab, c, want]) => { const r = X.hbaMatch({ roles: {} }, rules, { local: !!c.local, ip: c.ip, ssl: true, db: c.db, user: c.user, repl: !!c.repl }); const got = r ? r.method : 'aucune'; return { lab, want, got, ok: got === want }; });
  };
  const draw = () => {
    const r = R[ri]; $(el, '.db-g-q').innerHTML = `<b>${ri + 1} / ${R.length}.</b> Ordonne les règles${r.drop ? ' et retire celle qui n\'a rien à faire là' : ''} : la première ligne qui correspond gagne.`;
    $(el, '.db-g-file').innerHTML = lines.map((l, i) => `<div class="db-g-line ${off.has(l) ? 'off' : ''}" role="listitem"><span class="db-g-ln">${i + 1}</span><code>${esc(l)}</code><span class="db-g-btns"><button type="button" class="db-g-mv" data-up="${i}" aria-label="Monter la ligne ${i + 1}" ${i === 0 ? 'disabled' : ''}>▲</button><button type="button" class="db-g-mv" data-down="${i}" aria-label="Descendre la ligne ${i + 1}" ${i === lines.length - 1 ? 'disabled' : ''}>▼</button>${r.drop ? `<button type="button" class="db-g-mv db-g-del" data-del="${i}" aria-pressed="${off.has(l)}" aria-label="${off.has(l) ? 'Remettre' : 'Retirer'} la ligne ${i + 1}">${off.has(l) ? '↺' : '✕'}</button>` : ''}</span></div>`).join('');
    const res = evalAll();
    $(el, '.db-g-tests tbody').innerHTML = res.map(x => `<tr class="${x.ok ? 'db-r-ok' : 'db-r-ko'}"><td>${esc(x.lab)}</td><td><code>${esc(x.want)}</code></td><td><code>${esc(x.got)}</code> ${x.ok ? '✓' : '✗'}</td></tr>`).join('');
    if (!done && res.every(x => x.ok) && (!r.drop || off.size > 0)) { if (ri < R.length - 1) fb(el, true, `<b>Toutes les tentatives obtiennent le bon résultat.</b> ${r.w || ''} <button type="button" class="btn sm db-g-next">Fichier suivant</button>`); else { done = true; fb(el, true, `<b>pg_hba.conf est juste.</b> ${r.w || ''}`); solve(); } }
    else if (!done) fb(el, true, `${res.filter(x => x.ok).length} / ${res.length} tentatives correctes.`);
  };
  el.addEventListener('click', e => {
    if (e.target.closest('.db-g-next')) { ri++; load(); draw(); return; }
    if (done) return;
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.up != null) { const i = +b.dataset.up; [lines[i - 1], lines[i]] = [lines[i], lines[i - 1]]; }
    else if (b.dataset.down != null) { const i = +b.dataset.down; [lines[i + 1], lines[i]] = [lines[i], lines[i + 1]]; }
    else if (b.dataset.del != null) { const l = lines[+b.dataset.del]; if (off.has(l)) off.delete(l); else off.add(l); }
    else return;
    draw();
  });
  load(); draw();
};

// ===================================================================================== 4. dbgrant : la matrice des droits strictement nécessaires
// opts.rounds = [{ p, objs: [], privs: [], want: { obj: [privs] }, w }]
W.dbgrant = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || []; let ri = 0, sel = {}, done = false;
  el.innerHTML = `<div class="game db-g db-g-grant"><div class="db-g-q"></div><div class="db-g-mwrap"><table class="db-g-matrix"></table></div><div class="db-g-sql"><small>Instructions correspondantes</small><pre></pre></div><div class="db-g-act"><button type="button" class="btn sm db-g-ok">Vérifier</button></div><div class="gfb" aria-live="polite"></div></div>`;
  const role = () => (/<b>([\w]+)<\/b>/.exec(R[ri].p) || [])[1] || 'rôle';
  const draw = () => {
    const r = R[ri];
    $(el, '.db-g-q').innerHTML = `<b>${ri + 1} / ${R.length}.</b> ${r.p}`;
    $(el, '.db-g-matrix').innerHTML = `<thead><tr><th scope="col">Objet</th>${r.privs.map(p => `<th scope="col">${p}</th>`).join('')}</tr></thead><tbody>${r.objs.map(ob => `<tr><th scope="row"><code>${esc(ob)}</code></th>${r.privs.map(p => { const on = (sel[ob] || []).includes(p); const na = /_seq$/.test(ob) ? !['SELECT', 'UPDATE', 'USAGE'].includes(p) : p === 'USAGE'; return `<td>${na ? '<span class="db-g-na" aria-label="sans objet">·</span>' : `<button type="button" class="db-g-cell ${on ? 'on' : ''}" data-o="${esc(ob)}" data-p="${p}" aria-pressed="${on}" aria-label="${p} sur ${esc(ob)}">${on ? '✓' : ''}</button>`}</td>`; }).join('')}</tr>`).join('')}</tbody>`;
    const lines = r.objs.filter(ob => (sel[ob] || []).length).map(ob => `GRANT ${sel[ob].join(', ')} ON ${/_seq$/.test(ob) ? 'SEQUENCE ' : ''}${ob} TO ${role()};`);
    $(el, '.db-g-sql pre').textContent = lines.join('\n') || '-- aucun droit';
  };
  el.addEventListener('click', e => {
    if (e.target.closest('.db-g-next')) { ri++; sel = {}; draw(); fb(el, true, 'Coche les droits, puis vérifie.'); return; }
    if (done) return;
    const c = e.target.closest('.db-g-cell'); if (c) { const ob = c.dataset.o, p = c.dataset.p; sel[ob] = sel[ob] || []; sel[ob] = sel[ob].includes(p) ? sel[ob].filter(x => x !== p) : sel[ob].concat(p); draw(); return; }
    if (e.target.closest('.db-g-ok')) {
      const r = R[ri]; let extra = [], miss = [];
      for (const ob of r.objs) { const want = r.want[ob] || [], got = sel[ob] || []; extra.push(...got.filter(p => !want.includes(p)).map(p => `${p} sur ${ob}`)); miss.push(...want.filter(p => !got.includes(p)).map(p => `${p} sur ${ob}`)); }
      if (extra.length || miss.length) { fb(el, false, extra.length ? `<b>Trop large :</b> ${esc(extra.join(', '))} n'est pas nécessaire.` : `<b>Il manque</b> ${esc(miss.join(', '))} : l'application échouerait.`); return; }
      if (ri < R.length - 1) fb(el, true, `<b>Juste nécessaire.</b> ${r.w || ''} <button type="button" class="btn sm db-g-next">Rôle suivant</button>`);
      else { done = true; fb(el, true, `<b>Moindre privilège respecté.</b> ${r.w || ''}`); solve(); }
    }
  });
  draw(); fb(el, true, 'Coche les droits, puis vérifie.');
};

// ===================================================================================== 5. dblock : trouver la session à l'origine du blocage
// opts.rounds = [{ rows: [[pid, usename, state, duree, bloque_par, requete]], a: pid, w }]
W.dblock = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || []; let ri = 0, done = false, tries = 0;
  el.innerHTML = `<div class="game db-g db-g-lock"><div class="db-g-q"></div><div class="db-g-mwrap"><table class="db-g-act-t"><thead><tr><th scope="col">pid</th><th scope="col">usename</th><th scope="col">state</th><th scope="col">depuis</th><th scope="col">bloque_par</th><th scope="col">query</th><th scope="col"><span class="db-sr">Action</span></th></tr></thead><tbody></tbody></table></div><svg class="db-g-tree" viewBox="0 0 640 120" aria-hidden="true"></svg><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const r = R[ri];
    $(el, '.db-g-q').innerHTML = `<b>${ri + 1} / ${R.length}.</b> Les ventes sont bloquées. Quelle session termines-tu avec <code>pg_terminate_backend</code> ?`;
    $(el, 'tbody').innerHTML = r.rows.map(([pid, u, st, d, bp, q]) => `<tr class="${/idle in/.test(st) ? 'idle' : bp !== '{}' ? 'wait' : ''}"><td>${pid}</td><td>${esc(u)}</td><td>${esc(st)}</td><td>${esc(d)}</td><td><code>${esc(bp)}</code></td><td class="db-g-qtxt">${esc(q)}</td><td><button type="button" class="btn sm ghost db-g-kill" data-pid="${pid}">Terminer</button></td></tr>`).join('');
    // arbre des attentes
    const nodes = r.rows.map(x => ({ pid: x[0], by: (/\{(\d+)\}/.exec(x[4]) || [])[1] })); const lvl = n => { let k = 0, cur = n; while (cur && cur.by && k < 5) { cur = nodes.find(m => String(m.pid) === cur.by); k++; } return k; };
    const cols = {}; const pos = {}; nodes.forEach(n => { const l = lvl(n); cols[l] = (cols[l] || 0) + 1; pos[n.pid] = [70 + l * 190, 24 + (cols[l] - 1) * 34]; });
    let s = ''; nodes.forEach(n => { if (n.by && pos[n.by]) { const [x1, y1] = pos[n.pid], [x2, y2] = pos[n.by]; s += `<path d="M${x1 - 34} ${y1} C ${x1 - 90} ${y1}, ${x2 + 90} ${y2}, ${x2 + 34} ${y2}" class="db-g-edge"/>`; } });
    nodes.forEach(n => { const [x, y] = pos[n.pid]; s += `<g class="db-g-node ${n.by ? 'w' : 'h'}"><rect x="${x - 34}" y="${y - 12}" width="68" height="24" rx="12"/><text x="${x}" y="${y + 4}">${n.pid}</text></g>`; });
    $(el, '.db-g-tree').innerHTML = s;
  };
  el.addEventListener('click', e => {
    if (e.target.closest('.db-g-next')) { ri++; tries = 0; draw(); fb(el, true, 'Lis la colonne bloque_par de bas en haut.'); return; }
    const b = e.target.closest('.db-g-kill'); if (!b || done) return;
    const r = R[ri], pid = +b.dataset.pid; tries++;
    if (pid !== r.a) { const row = r.rows.find(x => x[0] === pid); fb(el, false, row && row[4] !== '{}' ? `<b>${pid} est elle-même bloquée</b> par ${esc(row[4])} : la terminer soulagerait les suivantes sans traiter la cause.` : `<b>${pid} ne bloque personne.</b> Cherche la session que les autres attendent.`); return; }
    if (ri < R.length - 1) fb(el, true, `<b>C'est elle.</b> ${r.w || ''} <button type="button" class="btn sm db-g-next">Instantané suivant</button>`);
    else { done = true; fb(el, true, `<b>Billetterie débloquée.</b> ${r.w || ''}`); solve(); }
  });
  draw(); fb(el, true, 'Lis la colonne bloque_par de bas en haut.');
};
})(typeof window !== 'undefined' ? window : globalThis);

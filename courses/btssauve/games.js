/* Uptime · Sauvegarder, restaurer, reprendre — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .bsv-g-* dans course.css.
   Les réponses se comparent toujours par index, jamais par libellé (l'application retouche la typographie des textes affichés). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const { fb, esc } = K;
const X = G.BSV;
const $ = (r, s) => r.querySelector(s);
const step = (i, n, h) => `<b>${i + 1} / ${n}.</b> ${h}`;
const go1 = n => n.toLocaleString('fr-FR') + ' Go';

// ===================================================================== 1. bsvterm : un vrai terminal dans la leçon, avec une consigne
// opts = { host?: 'srv-docs'|'srv-sauve', prep?, after?, goal: { t, c(L, api) }, steps?: ['commande'], tip?, win?, demo: [...] }
W.bsvterm = (el, o = {}, solve = () => {}) => {
  const L = X.createLab({ t0: o.t0, routers: { [o.host || 'srv-docs']: {} }, prep: o.prep, after: o.after, story: o.story }); let done = false;
  el.innerHTML = `<div class="game bsv-g bsv-g-term"><div class="bsv-g-goal"><span class="bsv-g-dot" aria-hidden="true"></span><div><small>À toi</small><b>${o.goal.t}</b>${o.steps ? `<ol class="bsv-g-steps">${o.steps.map(s => `<li><code>${esc(s)}</code><kbd>Entrée</kbd></li>`).join('')}</ol>` : ''}${o.tip ? `<p>${o.tip}</p>` : ''}</div></div><div class="bsv-g-tmount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L, X.api); } catch (e) { v = false; } if (v) { done = true; $(el, '.bsv-g-goal').classList.add('y'); fb(el, true, `<b>Réussi.</b> ${o.win || 'Tu peux continuer à essayer des commandes ici, sans risque.'}`); solve(); } };
  const t = G.Uptime.term.create({ E: X.engine, L, name: o.host || 'srv-docs', banner: o.banner || 'Terminal d\'entraînement. Tu ne peux rien casser : il repart à neuf à chaque visite.', onCommand: check, onActivity: () => {} });
  $(el, '.bsv-g-tmount').appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  fb(el, true, 'La consigne se coche toute seule quand c\'est bon.');
  el._bsv = { L, t };
};

// ===================================================================== 2. bsvchain : quelles sauvegardes faut-il relire pour revenir à un jour donné ?
// opts.rounds = [{ q, days: [['Lun.', 'f'|'i'|'d', Go], …], to: index, bad?: index, w }] ; on coche les sauvegardes nécessaires
const TY = { f: 'Complète', i: 'Incrémentielle', d: 'Différentielle' };
const need = (D, to) => { if (D[to][1] === 'f') return [to]; let k = to; const o = []; for (;;) { o.unshift(k); if (D[k][1] === 'f') return o; if (D[k][1] === 'd') { do k--; while (D[k][1] !== 'f'); } else k--; } };
W.bsvchain = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, on = new Set(), wait = false, done = false;
  el.innerHTML = '<div class="game bsv-g"><div class="bsv-g-q"></div><div class="bsv-g-days" role="group" aria-label="Sauvegardes de la semaine"></div><p class="bsv-g-sum"></p><div class="bsv-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri], mx = Math.max(...r.days.map(d => d[2])); $(el, '.bsv-g-q').innerHTML = step(ri, R.length, r.q); $(el, '.bsv-g-days').innerHTML = r.days.map(([d, t, s], i) => `<button type="button" class="${t} ${on.has(i) ? 'on' : ''} ${i === r.to ? 'to' : ''}" data-i="${i}" aria-pressed="${on.has(i)}" aria-label="${d} ${TY[t]}, ${s} Go"><em>${go1(s)}</em><i style="height:${Math.round(16 + 84 * s / mx)}px"></i><b>${d}</b><small>${TY[t]}</small></button>`).join('');
    const t = [...on].reduce((s, i) => s + r.days[i][2], 0); $(el, '.bsv-g-sum').innerHTML = on.size ? `${on.size} sauvegarde${on.size > 1 ? 's' : ''} à relire, ${go1(t)}.` : 'Clique les sauvegardes dont tu as besoin.'; $(el, '.bsv-g-act').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Semaine suivante</button>' : done ? '' : `<button type="button" class="btn sm" data-ok ${on.size ? '' : 'disabled'}>Restaurer</button>`; };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; on = new Set(); wait = false; draw(); fb(el, true, 'Nouvelle semaine.'); return; } const r = R[ri], b = e.target.closest('[data-i]'); if (b && !wait && !done) { const i = +b.dataset.i; if (on.has(i)) on.delete(i); else on.add(i); draw(); return; } if (!e.target.closest('[data-ok]') || wait || done) return;
    const N = need(r.days, r.to), miss = N.filter(i => !on.has(i)), more = [...on].filter(i => !N.includes(i)); if (miss.length) { const m = miss[0]; fb(el, false, r.days[m][1] === 'f' ? 'Il manque la base : sans une complète, il n\'y a rien à compléter.' : m === r.to ? `Il manque la sauvegarde du jour demandé : ${r.days[m][0]}` : `Il manque ${r.days[m][0]} : une incrémentielle ne contient que les changements depuis la veille.`); return; }
    if (more.length) { fb(el, false, more.some(i => i > r.to) ? 'Trop tard dans la semaine : tu ramènerais des changements faits après le jour demandé.' : r.days[r.to][1] === 'f' ? 'Une complète se suffit à elle-même : inutile de relire autre chose.' : 'Trop de sauvegardes : une différentielle contient déjà tout depuis la complète.'); return; }
    if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Restauré.</b> ${r.w}`); if (done) solve(); });
  draw(); fb(el, true, 'Le jour à retrouver est encadré.');
};

// ===================================================================== 3. bsvraid : monter une grappe, puis débrancher des disques
// opts.rounds = [{ q, ok(state) , w }] ; state = { level, n, dead, cap, alive }
const LV = { 0: ['RAID 0', 2, 'répartit, sans copie'], 1: ['RAID 1', 2, 'tout en double'], 5: ['RAID 5', 3, 'un disque de calcul'], 6: ['RAID 6', 4, 'deux disques de calcul'], 10: ['RAID 10', 4, 'des paires en miroir'] };
const alive = (l, n, D) => { const k = D.size; if (l === 0) return !k; if (l === 1) return k < n; if (l === 5) return k <= 1; if (l === 6) return k <= 2; for (let i = 0; i < n; i += 2) if (D.has(i) && D.has(i + 1)) return false; return true; };
const cap = (l, n) => l === 0 ? n : l === 1 ? 1 : l === 5 ? n - 1 : l === 6 ? n - 2 : n / 2;
const cell = (l, n, d, r) => { if (l === 1) return ['A' + (r + 1), d ? 'm' : '']; if (l === 0) return ['A' + (r * n + d + 1), '']; if (l === 10) return ['A' + (r * n / 2 + (d >> 1) + 1), d % 2 ? 'm' : '']; const p = l === 5 ? 1 : 2, q = (n - 1 - r % n + n) % n, isP = d === q || (p === 2 && d === (q + 1) % n); if (isP) return [d === q ? 'P' : 'Q', 'p']; let k = 0; for (let i = 0; i < d; i++) if (!(i === q || (p === 2 && i === (q + 1) % n))) k++; return ['A' + (r * (n - p) + k + 1), '']; };
W.bsvraid = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, l = 1, n = 2, D = new Set(), done = false, wait = false; const T = 2;
  el.innerHTML = '<div class="game bsv-g"><div class="bsv-g-q"></div><div class="bsv-g-ctl"></div><div class="bsv-g-bay" role="group" aria-label="Disques"></div><div class="bsv-g-meter"></div><div class="bsv-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const st = () => ({ level: l, n, dead: D.size, cap: cap(l, n) * T, alive: alive(l, n, D) });
  const draw = () => { const s = st(); $(el, '.bsv-g-q').innerHTML = step(ri, R.length, R[ri].q);
    $(el, '.bsv-g-ctl').innerHTML = `<div role="radiogroup" aria-label="Niveau de RAID">${Object.keys(LV).filter(k => !o.levels || o.levels.includes(+k)).map(k => `<button type="button" role="radio" aria-checked="${+k === l}" class="chip ${+k === l ? 'sel' : ''}" data-l="${k}">${LV[k][0]}</button>`).join('')}</div><div class="bsv-g-n"><button type="button" class="btn ghost sm" data-n="-1" ${n <= LV[l][1] ? 'disabled' : ''} aria-label="Un disque de moins">−</button><b>${n} disques</b><button type="button" class="btn ghost sm" data-n="1" ${n >= 6 ? 'disabled' : ''} aria-label="Un disque de plus">+</button></div>`;
    $(el, '.bsv-g-bay').innerHTML = Array.from({ length: n }, (_, i) => `<button type="button" class="${D.has(i) ? 'dead' : ''}" data-d="${i}" aria-pressed="${D.has(i)}" aria-label="Disque ${i + 1}, ${D.has(i) ? 'en panne' : 'en service'}"><b>${i + 1}</b>${[0, 1, 2].map(r => { const [t, c] = cell(l, n, i, r); return `<span class="${c}">${t}</span>`; }).join('')}<small>${D.has(i) ? 'en panne' : T + ' To'}</small></button>`).join('');
    $(el, '.bsv-g-meter').innerHTML = `<div><small>Place utile</small><b>${s.cap} To</b><span>sur ${n * T} To achetés</span></div><div class="${s.alive ? 'y' : 'n'}"><small>Données</small><b>${s.alive ? 'accessibles' : 'perdues'}</b><span>${D.size ? `${D.size} disque${D.size > 1 ? 's' : ''} en panne` : LV[l][2]}</span></div>`;
    $(el, '.bsv-g-act').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Défi suivant</button>' : ''; };
  const check = () => { if (wait || done || !R[ri].ok(st())) return; if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Réussi.</b> ${R[ri].w}`); if (done) solve(); };
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.matches('[data-next]')) { ri++; wait = false; D = new Set(); draw(); fb(el, true, 'Nouveau défi.'); check(); return; } if (b.dataset.l) { l = +b.dataset.l; n = Math.max(n, LV[l][1]); if (l === 10 && n % 2) n++; D = new Set(); } else if (b.dataset.n) { n += +b.dataset.n * (l === 10 ? 2 : 1); n = Math.min(6, Math.max(LV[l][1], n)); D = new Set(); } else if (b.dataset.d) { const i = +b.dataset.d; if (D.has(i)) D.delete(i); else D.add(i); } else return; draw(); if (!wait && !done) { const s = st(); fb(el, s.alive, s.alive ? (D.size ? 'La grappe est dégradée, mais elle répond encore.' : `${LV[l][0]} : ${LV[l][2]}.`) : 'Trop de disques perdus : la grappe s\'arrête, les données avec elle.'); } check(); });
  draw(); fb(el, true, 'Choisis un niveau, ajoute des disques, puis clique un disque pour le mettre en panne.');
};

// ===================================================================== 4. bsvplace : ranger trois copies, puis subir les accidents
const PLC = [['prod', 'Le serveur srv-docs', 'La production. Elle est déjà là.', 'siege', 1], ['same', 'Un autre dossier de srv-docs', 'Même machine, mêmes disques.', 'siege', 1], ['nas', 'Le serveur srv-sauve', 'Autre machine, même salle.', 'siege', 1], ['usb', 'Un disque externe laissé branché', 'Autre support, connecté jour et nuit.', 'siege', 1], ['safe', 'Un disque débranché, au coffre de la mairie', 'Autre support, autre bâtiment, hors ligne.', 'mairie', 0], ['cloud', 'Le stockage d\'Ondalis, à Lyon', 'Autre bâtiment, en ligne, verrouillé 30 jours.', 'lyon', 0]];
const ACC = [['Un disque de srv-docs tombe en panne', p => !['prod', 'same'].includes(p)], ['Un employé supprime un dossier par erreur', p => p !== 'prod'], ['Un incendie détruit la salle du siège', p => ['safe', 'cloud'].includes(p)], ['Une attaque chiffre tout ce qui est connecté au réseau d\'Aurora', p => ['safe', 'cloud'].includes(p)]];
W.bsvplace = (el, o = {}, solve = () => {}) => {
  const on = new Set(['prod']); let res = null, done = false;
  el.innerHTML = '<div class="game bsv-g"><div class="bsv-g-q">Choisis <b>deux</b> endroits pour les sauvegardes, puis lance les accidents.</div><div class="bsv-g-plc" role="group" aria-label="Endroits"></div><div class="bsv-g-act"></div><ol class="bsv-g-acc" aria-live="polite"></ol><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { $(el, '.bsv-g-plc').innerHTML = PLC.map(([k, t, d, , net]) => `<button type="button" data-p="${k}" class="${on.has(k) ? 'on' : ''} ${k === 'prod' ? 'fix' : ''}" aria-pressed="${on.has(k)}" ${k === 'prod' || done ? 'disabled' : ''}><b>${t}</b><small>${d}</small><em>${on.has(k) ? (k === 'prod' ? 'production' : 'copie') : net ? '' : ''}</em></button>`).join(''); $(el, '.bsv-g-act').innerHTML = done ? '' : `<button type="button" class="btn sm" data-go ${on.size === 3 ? '' : 'disabled'}>Lancer les accidents</button>`; $(el, '.bsv-g-acc').innerHTML = res ? res.map(([t, l]) => `<li class="${l.length ? 'y' : 'n'}"><b>${t}</b><span>${l.length ? 'Il reste : ' + l.map(k => PLC.find(p => p[0] === k)[1]).join(', ') : 'Plus aucune copie. Aurora a tout perdu.'}</span></li>`).join('') : ''; };
  el.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b && !b.disabled) { const k = b.dataset.p; if (on.has(k)) on.delete(k); else if (on.size < 3) on.add(k); else { fb(el, false, 'Trois copies en tout : retire un endroit avant d\'en choisir un autre.'); return; } res = null; draw(); return; } if (!e.target.closest('[data-go]')) return; res = ACC.map(([t, f]) => [t, [...on].filter(f)]); const off = on.has('safe'), lost = res.some(r => !r[1].length), one = res.filter(r => r[1].length === 1).length;
    if (!lost && off) { done = true; draw(); fb(el, true, `<b>La règle 3-2-1 est tenue.</b> Trois copies, deux supports, une hors ligne.${on.has('nas') ? ' srv-sauve reste la plus rapide pour les petites erreurs du quotidien.' : ' Il te manque seulement une copie proche, pour réparer vite les petites erreurs.'}`); solve(); } else { draw(); fb(el, false, lost ? 'Un accident a tout emporté. Regarde lequel, et demande-toi ce que tes copies avaient en commun.' : `Aurora survit, mais aucune copie n'est vraiment hors ligne${one ? '. Tout repose alors sur Ondalis' : ''}. Cherche l'endroit qu'aucun câble n'atteint.`); } });
  draw(); fb(el, true, 'La production compte pour une copie.');
};

// ===================================================================== 5. bsvtime : la frise RPO et RTO, à régler avec deux curseurs
// opts.rounds = [{ who, rpo, rto, max?: coût maximal, w }] ; fréquence de sauvegarde et moyen de restauration
const FQ = [[24, 'chaque nuit', 1], [12, 'deux fois par jour', 2], [4, 'toutes les 4 heures', 3], [1, 'toutes les heures', 5]], WY = [[30, 'réinstaller, puis restaurer depuis Ondalis', 1], [8, 'restaurer la machine depuis Ondalis', 2], [3, 'restaurer la machine depuis srv-sauve', 3], [0.5, 'basculer sur une machine déjà prête', 7]];
const hr = h => h < 1 ? `${h * 60} min` : `${h} h`;
W.bsvtime = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, f = 0, w = 0, wait = false, done = false;
  el.innerHTML = '<div class="game bsv-g"><div class="bsv-g-q"></div><div class="bsv-g-tl"></div><label class="wl"></label><input type="range" min="0" max="3" step="1" data-r="f"><label class="wl"></label><input type="range" min="0" max="3" step="1" data-r="w"><div class="bsv-g-meter"></div><div class="bsv-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const [i1, i2] = el.querySelectorAll('input'), [l1, l2] = el.querySelectorAll('label'); i1.setAttribute('aria-label', 'Fréquence des sauvegardes'); i2.setAttribute('aria-label', 'Moyen de restauration');
  const draw = () => { const r = R[ri], a = FQ[f], b = WY[w], c = a[2] + b[2], px = h => Math.min(46, 6 + Math.log2(1 + h) * 8.2); $(el, '.bsv-g-q').innerHTML = step(ri, R.length, `${r.who} accepte de perdre <b>${hr(r.rpo)}</b> de travail, et d'attendre <b>${hr(r.rto)}</b>.`);
    $(el, '.bsv-g-tl').innerHTML = `<svg viewBox="0 0 100 34" role="img" aria-label="Perte possible ${hr(a[0])}, arrêt ${hr(b[0])}"><path class="ax" d="M2 20H98"/><rect class="p ${a[0] <= r.rpo ? 'y' : 'n'}" x="${50 - px(a[0])}" y="16.5" width="${px(a[0])}" height="7" rx="1.5"/><rect class="t ${b[0] <= r.rto ? 'y' : 'n'}" x="50" y="16.5" width="${px(b[0])}" height="7" rx="1.5"/><path class="now" d="M50 9V27"/><text x="50" y="6.5" text-anchor="middle">panne</text><text x="${50 - px(a[0]) / 2}" y="31.5" text-anchor="middle">perdu : ${hr(a[0])}</text><text x="${50 + px(b[0]) / 2}" y="31.5" text-anchor="middle">arrêt : ${hr(b[0])}</text></svg>`;
    l1.innerHTML = `Sauvegarder <b>${a[1]}</b>`; l2.innerHTML = `En cas de panne, <b>${b[1]}</b>`; $(el, '.bsv-g-meter').innerHTML = `<div class="${c <= r.max ? 'y' : 'n'}"><small>Budget</small><b>${'●'.repeat(c)}${'○'.repeat(Math.max(0, r.max - c))}</b><span>${c} sur ${r.max}</span></div>`; $(el, '.bsv-g-act').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Service suivant</button>' : done ? '' : '<button type="button" class="btn sm" data-ok>Proposer ce réglage</button>'; i1.disabled = i2.disabled = wait || done; };
  [i1, i2].forEach(i => i.addEventListener('input', () => { f = +i1.value; w = +i2.value; draw(); })); i1.value = i2.value = 0;
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; wait = false; f = w = 0; i1.value = i2.value = 0; draw(); fb(el, true, 'Autre service, autres besoins.'); return; } if (!e.target.closest('[data-ok]') || wait || done) return; const r = R[ri], a = FQ[f], b = WY[w];
    if (a[0] > r.rpo) { fb(el, false, `Entre deux sauvegardes, il peut s'écouler ${hr(a[0])}. C'est la perte possible, et elle dépasse ce qui est accepté.`); return; } if (b[0] > r.rto) { fb(el, false, `Ce moyen demande environ ${hr(b[0])}. Le service attendrait trop longtemps.`); return; } if (a[2] + b[2] > r.max) { fb(el, false, 'Le besoin est tenu, mais trop cher. Un des deux réglages est meilleur que nécessaire.'); return; }
    if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Accepté.</b> ${r.w}`); if (done) solve(); });
  draw(); fb(el, true, 'À gauche de la panne, ce qui est perdu. À droite, l\'attente.');
};

// ===================================================================== 6. bsvspot : relire un document et cliquer les lignes qui posent problème
// opts = { lines: [[texte, 0|1, explication]], n } ; toutes les lignes fautives doivent être trouvées
W.bsvspot = (el, o = {}, solve = () => {}) => {
  const L = o.lines, bad = L.filter(x => x[1]).length, ok = new Set(); el.innerHTML = `<div class="game bsv-g"><div class="bsv-g-q"></div><div class="bsv-g-docu">${o.title ? `<b>${o.title}</b>` : ''}${L.map(([t], i) => `<button type="button" data-i="${i}">${t}</button>`).join('')}</div><div class="gfb" aria-live="polite"></div></div>`; const q = () => { $(el, '.bsv-g-q').innerHTML = `Lignes trouvées : <b>${ok.size} / ${bad}</b>`; };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b || ok.has(+b.dataset.i)) return; const i = +b.dataset.i; if (!L[i][1]) { fb(el, false, L[i][2]); return; } ok.add(i); b.classList.add('y'); q(); fb(el, true, `<b>Bien vu.</b> ${L[i][2]}`); if (ok.size === bad) solve(); }); q(); fb(el, true, o.hint || 'Clique une ligne qui pose problème.');
};

// ===================================================================== 7. bsvtrace : trois phrases pour le portfolio, gardées dans le navigateur
W.bsvtrace = (el, o = {}, solve = () => {}) => {
  const key = 'uptime-trace-' + o.id; let v = ['', '', ''], done = false; try { v = JSON.parse(localStorage.getItem(key)) || v; } catch (e) { /* stockage indisponible : la trace reste à l'écran */ }
  const F = ['Ce que j\'ai fait', 'Pourquoi', 'Comment je l\'ai vérifié']; const uid = 'bsvt' + Math.random().toString(36).slice(2, 7);
  el.innerHTML = `<div class="game bsv-g bsv-g-trace"><p class="bsv-g-tnote">Compétence travaillée : <b>${o.codes}</b>. Écris une phrase par case, comme si tu l'expliquais à un jury.</p>${F.map((f, i) => `<label for="${uid}${i}"><b>${f}</b><textarea id="${uid}${i}" data-i="${i}" rows="2" maxlength="400">${esc(v[i])}</textarea></label>`).join('')}<div class="bsv-g-act"><button type="button" class="btn ghost sm" data-ex>Voir un exemple</button><button type="button" class="btn ghost sm" data-copy>Copier</button><button type="button" class="btn sm" data-save>Garder ma trace</button></div><div class="bsv-g-ex" hidden>${o.ex.map((x, i) => `<p><b>${F[i]}.</b> ${x}</p>`).join('')}</div><div class="gfb" aria-live="polite"></div></div>`;
  const read = () => [...el.querySelectorAll('textarea')].map(t => t.value.trim());
  el.addEventListener('click', e => { if (e.target.closest('[data-ex]')) { const x = $(el, '.bsv-g-ex'); x.hidden = !x.hidden; return; } const t = read(); if (e.target.closest('[data-copy]')) { const s = F.map((f, i) => `${f} : ${t[i]}`).join('\n'); const p = navigator.clipboard && navigator.clipboard.writeText(s); if (p) p.then(() => fb(el, true, 'Trace copiée. Colle-la dans ton portfolio.'), () => fb(el, false, 'La copie est bloquée par le navigateur. Sélectionne le texte à la main.')); return; }
    if (!e.target.closest('[data-save]')) return; const k = t.findIndex(x => x.length < 15); if (k >= 0) { fb(el, false, `Il manque une vraie phrase dans « ${F[k]} ». L'exemple peut t'aider, mais écris avec tes mots.`); el.querySelector(`[data-i="${k}"]`).focus(); return; }
    let ok = true; try { localStorage.setItem(key, JSON.stringify(t)); } catch (er) { ok = false; } fb(el, true, ok ? '<b>Trace gardée dans ce navigateur.</b> Copie-la aussi dans ton portfolio : vider le navigateur l\'effacerait.' : '<b>Trace prête.</b> Ce navigateur refuse de la garder : copie-la dans ton portfolio.'); if (!done) { done = true; solve(); } });
  fb(el, true, 'Trois phrases suffisent. Pas de mot de passe ni de donnée personnelle dans une trace.');
};
})(typeof window !== 'undefined' ? window : globalThis);

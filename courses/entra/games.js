/* Uptime · Entra ID — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .ent-g-* dans entra.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT;
const { fb, shuffle, tween, esc, reduce } = K;
const $ = (r, s) => r.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, reduce() ? 0 : ms));

// ===================================================================== 1. Constructeur de stratégie d'accès conditionnel
// opts.rounds = [{ goal, personas: [{ n, d, p: {admin, guest, bg, phish, mfa, abroad, legacy}, want: 'grant'|'mfa'|'phish'|'block' }] }]
const TOKENS = [
  { id: 'all', t: 'Tous les utilisateurs', s: 'who' }, { id: 'admins', t: 'GRP-Admins-IT', s: 'who' }, { id: 'guests', t: 'Invités', s: 'who' },
  { id: 'xbg', t: 'GRP-BreakGlass', s: 'exc' }, { id: 'xadmins', t: 'GRP-Admins-IT', s: 'exc' },
  { id: 'res', t: 'Toutes les ressources', s: 'what' }, { id: 'portals', t: 'Portails d\'administration', s: 'what' },
  { id: 'abroad', t: 'Hors pays autorisés', s: 'cond' }, { id: 'legacy', t: 'Authentification héritée', s: 'cond' },
  { id: 'block', t: 'Bloquer l\'accès', s: 'ctl' }, { id: 'mfa', t: 'Exiger la MFA', s: 'ctl' }, { id: 'phish', t: 'MFA résistante à l\'hameçonnage', s: 'ctl' },
];
const SLOTS = [['who', 'Utilisateurs · Inclure'], ['exc', 'Utilisateurs · Exclure'], ['what', 'Ressources cibles'], ['cond', 'Conditions'], ['ctl', 'Accorder']];
const RES = { grant: 'Accès accordé', mfa: 'MFA demandée', phish: 'Clé d\'accès demandée', block: 'Bloqué' };
W.caBuilder = (el, o = {}, solve = () => {}) => {
  const rounds = o.rounds || [];
  let ri = 0, placed = new Set(), state = 'reportOnly', done = false;
  el.innerHTML = `<div class="game ent-g ent-g-ca"><div class="ent-g-goal"></div><div class="ent-g-slots"></div><div class="ent-g-pool"></div><div class="ent-g-personas"></div><div class="gfb"></div></div>`;
  const R = () => rounds[ri];
  const evalP = (pp) => {
    const has = id => placed.has(id);
    const inc = (has('all') && !pp.svc) || (has('admins') && pp.admin) || (has('guests') && pp.guest) || (has('all') && pp.svc);
    const exc = (has('xbg') && pp.bg) || (has('xadmins') && pp.admin);
    if (!inc || exc) return 'grant';
    if (!has('res') && !(has('portals') && pp.portal)) return 'grant';
    if (has('abroad') && !pp.abroad) return 'grant';
    if (has('legacy') && !pp.legacy) return 'grant';
    if (has('block')) return 'block';
    if (has('phish')) return pp.phish ? 'phish' : 'block';
    if (has('mfa')) return pp.mfa || pp.phish ? (pp.legacy ? 'block' : 'mfa') : 'block';
    return 'grant';
  };
  const draw = () => {
    const r = R();
    $(el, '.ent-g-goal').innerHTML = `<b>Scénario ${ri + 1} / ${rounds.length}.</b> ${r.goal}`;
    $(el, '.ent-g-slots').innerHTML = SLOTS.map(([k, t]) => `<div class="ent-g-slot" data-slot="${k}"><h5><span>${t}</span></h5><div class="ent-g-chips">${TOKENS.filter(x => x.s === k && placed.has(x.id)).map(x => `<button type="button" class="ent-g-tok on ${k === 'exc' ? 'exc' : ''}" data-tok="${x.id}" aria-label="Retirer ${esc(x.t)}">${esc(x.t)} <i>✕</i></button>`).join('') || '<span style="color:var(--g-mute);font-size:13px">Glisse ou clique un élément</span>'}</div></div>`).join('') + `<div class="ent-g-slot" style="border-style:solid"><h5><span>Activer la stratégie</span></h5><div class="ent-g-state">${[['reportOnly', 'Rapport seul'], ['enabled', 'Activé']].map(([k, t]) => `<button type="button" data-state="${k}" class="${state === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
    $(el, '.ent-g-pool').innerHTML = `<h5>Éléments disponibles</h5>${SLOTS.map(([k, t]) => `<div class="grp"><b>${t}</b>${TOKENS.filter(x => x.s === k && !placed.has(x.id)).map(x => `<button type="button" class="ent-g-tok ${k === 'exc' ? 'exc' : ''}" data-tok="${x.id}">${esc(x.t)}</button>`).join('')}</div>`).join('')}`;
    const ok = [];
    $(el, '.ent-g-personas').innerHTML = r.personas.map((pp, i) => { const real = evalP(pp); const shown = state === 'reportOnly' && real !== 'grant' ? 'ro' : real; const good = real === pp.want; ok.push(good); return `<div class="ent-g-per ${state === 'enabled' ? (good ? 'ok' : 'ko') : ''}"><b>${esc(pp.n)}</b><small>${esc(pp.d)}</small><span class="ent-g-res ${shown === 'ro' ? 'ro' : real}">${shown === 'ro' ? 'Rapport seul : ' + RES[real].toLowerCase() : RES[real]}</span><span class="want">Attendu : ${RES[pp.want]}</span></div>`; }).join('');
    if (done) return;
    const all = ok.every(Boolean);
    if (state === 'reportOnly') fb(el, true, all ? '<b>Le rapport seul montre l\'effet attendu sur chaque persona.</b> Passe la stratégie sur « Activé ».' : 'En <b>rapport seul</b>, rien n\'est imposé : observe ce qui <i>se passerait</i> pour chaque persona.');
    else if (all) { if (ri < rounds.length - 1) { fb(el, true, `<b>Bonne stratégie.</b> ${r.why || ''} <button type="button" class="btn sm ent-g-next">Scénario suivant</button>`); } else { done = true; fb(el, true, `<b>Toutes les stratégies sont justes.</b> ${r.why || ''}`); solve(); } }
    else { const bad = r.personas.find((pp) => evalP(pp) !== pp.want); fb(el, false, `<b>${esc(bad.n)}</b> obtient « ${RES[evalP(bad)]} » au lieu de « ${RES[bad.want]} ». ${bad.hint || 'Ajuste les affectations ou le contrôle.'}`); }
  };
  const toggle = id => { if (done) return; if (placed.has(id)) placed.delete(id); else { const t = TOKENS.find(x => x.id === id); if (t.s === 'ctl') TOKENS.filter(x => x.s === 'ctl').forEach(x => placed.delete(x.id)); if (id === 'all') placed.delete('admins'); if (id === 'admins') placed.delete('all'); if (id === 'xadmins') placed.delete('admins'); placed.add(id); } draw(); };
  // glisser-déposer (pointeur) + clic
  let drag = null;
  el.addEventListener('pointerdown', e => { const b = e.target.closest('.ent-g-tok'); if (!b || done) return; drag = { id: b.dataset.tok, x: e.clientX, y: e.clientY, b, ghost: null, moved: false }; });
  window.addEventListener('pointermove', e => {
    if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 6) { drag.moved = true; drag.ghost = drag.b.cloneNode(true); Object.assign(drag.ghost.style, { position: 'fixed', zIndex: 9999, pointerEvents: 'none', left: '0', top: '0', boxShadow: '0 8px 24px rgba(0,0,0,.2)' }); document.body.appendChild(drag.ghost); drag.b.classList.add('drag'); }
    if (drag.moved) { drag.ghost.style.transform = `translate(${e.clientX - 20}px,${e.clientY - 16}px)`; el.querySelectorAll('.ent-g-slot').forEach(s => s.classList.remove('over')); const s = document.elementFromPoint(e.clientX, e.clientY)?.closest('.ent-g-slot[data-slot]'); if (s) s.classList.add('over'); }
  });
  window.addEventListener('pointerup', e => {
    if (!drag) return; const d = drag; drag = null;
    if (d.ghost) d.ghost.remove(); d.b.classList.remove('drag'); el.querySelectorAll('.ent-g-slot').forEach(s => s.classList.remove('over'));
    if (!d.moved) { toggle(d.id); return; }
    const s = document.elementFromPoint(e.clientX, e.clientY)?.closest('.ent-g-slot[data-slot]'); const t = TOKENS.find(x => x.id === d.id);
    if (s && s.dataset.slot === t.s && !placed.has(d.id)) toggle(d.id); else if (!s && placed.has(d.id)) toggle(d.id); else if (s && s.dataset.slot !== t.s) fb(el, false, `« ${esc(t.t)} » va dans <b>${SLOTS.find(x => x[0] === t.s)[1]}</b>.`);
  });
  el.addEventListener('keydown', e => { const b = e.target.closest('.ent-g-tok'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(b.dataset.tok); } });
  el.addEventListener('click', e => { const s = e.target.closest('[data-state]'); if (s && !done) { state = s.dataset.state; draw(); } if (e.target.closest('.ent-g-next')) { ri++; placed = new Set(); state = 'reportOnly'; draw(); } });
  draw();
};

// ===================================================================== 2. Simulateur de connexion animé : signaux → moteur → décision
// opts.rounds = [{ sig: {user, app, loc, dev, client}, pols: [{n, applies, why, ctl}], out: 'grant'|'mfa'|'block', w }]
W.signinFlow = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || []; let i = 0, score = 0, busy = false;
  el.innerHTML = `<div class="game ent-g ent-g-flow"><div class="rhead" style="display:flex;justify-content:space-between;font-size:13px;color:var(--g-mute)"><span class="rn"></span><span class="rs"></span></div><svg viewBox="0 0 760 300" role="img" aria-label="Évaluation d'une connexion par l'accès conditionnel"></svg><p class="ent-g-note"></p><div class="ent-g-preds"></div><div class="gfb"></div></div>`;
  const svg = $(el, 'svg');
  const SIG = [['user', 'Utilisateur'], ['app', 'Application'], ['loc', 'Emplacement'], ['dev', 'Appareil'], ['client', 'Client']];
  const draw = (st = {}) => {
    const r = R[i];
    let s = SIG.map(([k, t], j) => `<g class="sig" transform="translate(10,${18 + j * 54})"><rect width="196" height="44" rx="10"/><text x="12" y="17" class="k">${t.toUpperCase()}</text><text x="12" y="34">${esc(r.sig[k])}</text></g><path class="wire ${st.hot ? 'hot' : ''}" d="M206,${40 + j * 54} C250,${40 + j * 54} 250,150 292,150"/>`).join('');
    s += `<rect class="eng" x="292" y="70" width="150" height="160" rx="18"/><text class="engt" x="367" y="100">Accès</text><text class="engt" x="367" y="118">conditionnel</text>`;
    s += r.pols.map((p, j) => { const y = 132 + j * 30; const cls = st.pol && st.pol[j] != null ? (st.pol[j] ? 'app' : 'na') : ''; return `<g class="pol ${cls}" transform="translate(302,${y})"><rect width="130" height="24" rx="6"/><text x="8" y="16">${esc(p.n.length > 19 ? p.n.slice(0, 18) + '…' : p.n)}</text></g>`; }).join('');
    s += `<path class="wire ${st.out ? 'hot' : ''}" d="M442,150 L560,150"/><g class="dec ${st.out || ''}" transform="translate(640,150)"><circle r="62"/><text y="-4">${st.out ? { grant: 'Accordé', mfa: 'MFA', block: 'Bloqué' }[st.out] : '?'}</text><text y="16" style="font-weight:400;font-size:11px;fill:var(--g-mute)">${st.out ? { grant: 'sans contrôle', mfa: 'puis accordé', block: 'jeton refusé' }[st.out] : 'décision'}</text></g>`;
    svg.innerHTML = s;
    $(el, '.rn').textContent = `Connexion ${i + 1} / ${R.length}`; $(el, '.rs').textContent = `${score} bonne${score > 1 ? 's' : ''} prédiction${score > 1 ? 's' : ''}`;
  };
  const preds = () => { $(el, '.ent-g-preds').innerHTML = [['grant', 'Accès accordé'], ['mfa', 'MFA demandée'], ['block', 'Bloqué']].map(([k, t]) => `<button type="button" class="opt" data-p="${k}">${t}</button>`).join(''); };
  const round = () => { draw(); preds(); $(el, '.ent-g-note').innerHTML = 'Prédis la décision, puis regarde le moteur évaluer <b>toutes</b> les stratégies.'; fb(el, true, ''); };
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-p]'); const nx = e.target.closest('.ent-g-nx');
    if (nx) { i++; round(); return; }
    if (!b || busy) return; busy = true; const r = R[i]; const guess = b.dataset.p;
    el.querySelectorAll('[data-p]').forEach(x => { x.disabled = true; if (x === b) x.classList.add('sel'); });
    draw({ hot: true }); await sleep(700);
    const pol = {};
    for (let j = 0; j < r.pols.length; j++) { pol[j] = r.pols[j].applies; draw({ hot: true, pol }); $(el, '.ent-g-note').innerHTML = `<b>${esc(r.pols[j].n)}</b> : ${r.pols[j].applies ? 's\'applique → ' + esc(r.pols[j].ctl) : 'ne s\'applique pas (' + esc(r.pols[j].why) + ')'}`; await sleep(900); }
    draw({ pol, out: r.out }); const ok = guess === r.out; if (ok) score++;
    el.querySelectorAll('[data-p]').forEach(x => { if (x.dataset.p === r.out) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); });
    $(el, '.rs').textContent = `${score} bonne${score > 1 ? 's' : ''} prédiction${score > 1 ? 's' : ''}`;
    $(el, '.ent-g-note').innerHTML = r.w;
    if (i < R.length - 1) fb(el, ok, (ok ? '<b>Exact.</b> ' : '<b>Pas tout à fait.</b> ') + `<button type="button" class="btn sm ent-g-nx">Connexion suivante</button>`);
    else { fb(el, true, `<b>${score} / ${R.length}.</b> Retiens : toutes les stratégies qui s'appliquent sont cumulées, et un seul « Bloquer » l'emporte sur tout.`); solve(score / R.length); }
    busy = false;
  });
  round();
};

// ===================================================================== 3. Hameçonnage AiTM : quelle méthode résiste ?
// opts.rounds = [{ m: 'Méthode', d: 'détail', safe: bool, w: 'explication' }]
W.aitm = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || []; let i = 0, score = 0, busy = false;
  el.innerHTML = `<div class="game ent-g ent-g-aitm"><div class="rhead" style="display:flex;justify-content:space-between;font-size:13px;color:var(--g-mute)"><span class="rn"></span><span class="rs"></span></div><svg viewBox="0 0 720 230" role="img" aria-label="Attaque de l'homme du milieu"></svg><div class="ent-g-meth"></div><div class="ent-g-preds"><button type="button" class="opt" data-a="1">L'attaquant vole la session</button><button type="button" class="opt" data-a="0">L'attaque échoue</button></div><div class="gfb"></div></div>`;
  const svg = $(el, 'svg');
  const base = (st = {}) => `<g><rect class="box" x="10" y="70" width="150" height="90" rx="14"/><text x="85" y="108">Sarah</text><text x="85" y="128" class="url">téléphone / PC</text></g>
    <g><rect class="evil" x="285" y="60" width="150" height="110" rx="14"/><text x="360" y="96">Proxy de l'attaquant</text><text x="360" y="118" class="url bad">login.micros0ft-</text><text x="360" y="132" class="url bad">online.com</text></g>
    <g><rect class="box" x="560" y="70" width="150" height="90" rx="14"/><text x="635" y="104">Microsoft Entra</text><text x="635" y="124" class="url">login.microsoftonline.com</text></g>
    <path class="ln" d="M160,115 L285,115"/><path class="ln" d="M435,115 L560,115"/>
    ${st.tok ? `<circle class="tok ${st.safe ? 'safe' : ''}" cx="${st.tx}" cy="${st.ty}" r="10"/>` : ''}${st.x ? `<path class="x" d="M350,40 l20,20 M370,40 l-20,20"/>` : ''}${st.caption ? `<text x="360" y="215" style="font-size:12.5px">${esc(st.caption)}</text>` : ''}`;
  const show = () => { svg.innerHTML = base(); const r = R[i]; $(el, '.ent-g-meth').innerHTML = `<span>Méthode utilisée :</span> <b>${esc(r.m)}</b> <span style="color:var(--g-mute)">— ${esc(r.d)}</span>`; $(el, '.rn').textContent = `Méthode ${i + 1} / ${R.length}`; $(el, '.rs').textContent = `${score} réussie${score > 1 ? 's' : ''}`; el.querySelectorAll('[data-a]').forEach(x => { x.disabled = false; x.classList.remove('right', 'wrong'); }); fb(el, true, 'Sarah a cliqué sur un lien piégé. Le proxy relaie tout entre elle et le vrai site.'); };
  const move = (x1, x2, y, safe) => new Promise(res => tween(700, k => { svg.innerHTML = base({ tok: true, tx: x1 + (x2 - x1) * k, ty: y, safe }); }, res));
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'), nx = e.target.closest('.ent-g-nx');
    if (nx) { i++; show(); return; }
    if (!b || busy) return; busy = true; const r = R[i]; const guess = b.dataset.a === '0';
    el.querySelectorAll('[data-a]').forEach(x => { x.disabled = true; });
    await move(160, 285, 115, false); await move(435, 560, 115, false);
    if (r.safe) { svg.innerHTML = base({ x: true, caption: 'Signature liée à l\'origine : le domaine ne correspond pas, la clé refuse.' }); }
    else { await move(560, 435, 140, false); svg.innerHTML = base({ tok: true, tx: 360, ty: 150, caption: 'Le proxy récupère le cookie de session : l\'attaquant est connecté.' }); }
    const ok = guess === r.safe; if (ok) score++;
    el.querySelectorAll('[data-a]').forEach(x => { if ((x.dataset.a === '0') === r.safe) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); });
    $(el, '.rs').textContent = `${score} réussie${score > 1 ? 's' : ''}`;
    if (i < R.length - 1) fb(el, ok, (ok ? '<b>Exact.</b> ' : '<b>Non.</b> ') + r.w + ` <button type="button" class="btn sm ent-g-nx">Méthode suivante</button>`);
    else { fb(el, ok, (ok ? '<b>Exact.</b> ' : '<b>Non.</b> ') + r.w + `<br><b>Score : ${score} / ${R.length}.</b>`); solve(score / R.length); }
    busy = false;
  });
  show();
};

// ===================================================================== 4. Labo de règles d'appartenance dynamique
// opts.people = [{ n, department, city, jobTitle, userType, accountEnabled }] ; opts.rounds = [{ goal, want: [noms], start }]
W.ruleLab = (el, o = {}, solve = () => {}) => {
  const X = G.ENTRA; const P = o.people; const R = o.rounds; let i = 0;
  const obj = p => ({ displayName: p.n, department: p.department, city: p.city, jobTitle: p.jobTitle, userType: p.userType || 'Member', enabled: p.accountEnabled !== false, companyName: p.companyName || 'Aurora', upn: X.util.slug(p.n) + '@aurora-sport.fr', usageLocation: 'FR', country: 'France', source: 'cloud' });
  el.innerHTML = `<div class="game ent-g ent-g-rule"><div><p class="ent-g-note goal" style="color:var(--g-ink)"></p><textarea spellcheck="false" aria-label="Règle d'appartenance"></textarea><div class="err"></div><div class="helpers">${['user.department -eq ""', 'user.city -eq ""', 'user.jobTitle -startsWith ""', 'user.userType -eq "Guest"', 'user.accountEnabled -eq true', ' -and ', ' -or ', '-not ( )'].map(s => `<button type="button" data-ins="${esc(s)}">${esc(s.trim())}</button>`).join('')}</div></div><div><div class="ent-g-people"></div><div class="ent-g-legend"><span><i style="border:1px dashed #2f80ed"></i>À capturer</span><span><i style="background:rgba(0,168,98,.3)"></i>Capturé (juste)</span><span><i style="background:rgba(229,72,77,.3)"></i>Capturé à tort</span></div></div><div class="gfb" style="grid-column:1/-1"></div></div>`;
  const ta = $(el, 'textarea');
  const run = () => {
    const r = R[i]; let ast = null, err = '';
    const src = ta.value.trim();
    if (src) { try { ast = X.parseRule(src); if (ast.kind !== 'user') throw new Error('Utilise des propriétés user.'); } catch (e) { err = e.message; } }
    $(el, '.err').textContent = err;
    const hit = new Set(); if (ast && !err) P.forEach(p => { if (X.evalRule(ast, obj(p))) hit.add(p.n); });
    $(el, '.ent-g-people').innerHTML = P.map(p => `<div class="ent-g-pp ${r.want.includes(p.n) ? 'want' : ''} ${hit.has(p.n) ? 'in' : ''}"><b>${esc(p.n)}</b><small>${esc(p.department)} · ${esc(p.city)}</small><small>${esc(p.jobTitle)}${p.userType === 'Guest' ? ' · invité' : ''}${p.accountEnabled === false ? ' · désactivé' : ''}</small></div>`).join('');
    const exact = ast && !err && r.want.length === hit.size && r.want.every(n => hit.has(n));
    if (exact) { if (i < R.length - 1) fb(el, true, `<b>Exactement le bon groupe.</b> ${r.why || ''} <button type="button" class="btn sm ent-g-nx">Règle suivante</button>`); else { fb(el, true, `<b>Toutes les règles sont justes.</b> ${r.why || ''}`); solve(); } }
    else if (!err && src) { const miss = r.want.filter(n => !hit.has(n)).length, extra = [...hit].filter(n => !r.want.includes(n)).length; fb(el, false, `${miss ? `${miss} personne(s) manquante(s)` : ''}${miss && extra ? ', ' : ''}${extra ? `${extra} de trop` : ''}.`); }
    else if (!src) fb(el, true, 'Écris une règle : le panneau de droite se met à jour à chaque frappe.');
  };
  const round = () => { const r = R[i]; $(el, '.goal').innerHTML = `<b>Règle ${i + 1} / ${R.length}.</b> ${r.goal}`; ta.value = r.start || ''; run(); };
  ta.addEventListener('input', run);
  el.addEventListener('click', e => { const b = e.target.closest('[data-ins]'); if (b) { const s = b.dataset.ins; const p = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, p) + s + ta.value.slice(ta.selectionEnd ?? p); ta.focus(); const q = s.indexOf('""'); const pos = p + (q >= 0 ? q + 1 : s.length); ta.setSelectionRange(pos, pos); run(); } if (e.target.closest('.ent-g-nx')) { i++; round(); } });
  round();
};

// ===================================================================== 5. Où est vérifié le mot de passe ? (PHS, PTA, fédération)
W.hybridAuth = (el, o = {}, solve = () => {}) => {
  const MODES = { phs: ['Synchronisation du hachage (PHS)', 'Le hachage du hachage du mot de passe est copié dans Entra ID : Entra vérifie lui-même.'], pta: ['Authentification directe (PTA)', 'Entra ID transmet la vérification à un agent sur site, qui interroge l\'AD.'], fed: ['Fédération (AD FS)', 'Entra ID redirige l\'utilisateur vers un serveur de fédération sur site.'] };
  let mode = 'phs', down = false; const seen = new Set();
  el.innerHTML = `<div class="game ent-g ent-g-hyb"><div class="ent-g-tabs">${Object.entries(MODES).map(([k, v]) => `<button type="button" data-m="${k}">${v[0]}</button>`).join('')}<button type="button" data-down="1" style="margin-left:auto">Couper le site (AD indisponible)</button></div><svg viewBox="0 0 720 240" role="img" aria-label="Vérification du mot de passe"></svg><p class="ent-g-note"></p><div class="gfb"></div></div>`;
  const svg = $(el, 'svg');
  const draw = () => {
    const ok = mode === 'phs' || !down;
    const node = (x, y, t, s, cls = '') => `<g class="node ${cls}" transform="translate(${x},${y})"><rect width="130" height="54" rx="10"/><text x="65" y="24" class="lbl">${t}</text><text x="65" y="42">${s}</text></g>`;
    let s = `<rect class="zone" x="0" y="0" width="330" height="240" rx="16"/><text x="165" y="24" class="lbl">Sur site (Aurora)</text><rect class="zone" x="390" y="0" width="330" height="240" rx="16"/><text x="555" y="24" class="lbl">Cloud Microsoft</text>`;
    s += node(30, 50, 'Active Directory', 'aurora.local', down ? 'down' : '') + node(30, 150, mode === 'fed' ? 'AD FS' : mode === 'pta' ? 'Agent PTA' : 'Connect / Cloud Sync', mode === 'phs' ? 'toutes les 2 min' : mode === 'pta' ? 'connexion sortante' : 'publié sur Internet', down ? 'down' : '');
    s += node(450, 50, 'Microsoft Entra ID', mode === 'phs' ? 'hachages en copie' : 'pas de mot de passe', mode === 'phs' && ok ? 'hot' : '') + node(450, 150, 'Sarah', 'se connecte à Teams', ok ? 'hot' : 'down');
    s += `<path class="ln" d="M95,104 L95,150"/>${mode === 'phs' ? `<path class="ln ${down ? '' : 'hot'}" d="M160,177 C300,177 330,77 450,77"/>` : `<path class="ln ${ok ? 'hot' : ''}" d="M450,77 C330,77 300,177 160,177"/>`}<path class="ln hot" d="M515,150 L515,104"/>`;
    s += `<text x="360" y="225" style="font-size:13px;font-weight:600;fill:${ok ? 'var(--g-ok)' : 'var(--g-ko)'}">${ok ? '✓ Sarah est connectée' : '✕ Sarah ne peut pas se connecter'}</text>`;
    svg.innerHTML = s;
    el.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    $(el, '[data-down]').textContent = down ? 'Rétablir le site' : 'Couper le site (AD indisponible)';
    $(el, '.ent-g-note').innerHTML = `<b>${MODES[mode][0]}.</b> ${MODES[mode][1]} ${down ? (mode === 'phs' ? 'Site coupé : Entra continue d\'authentifier, la synchro reprendra au retour.' : 'Site coupé : plus personne ne peut se connecter au cloud.') : ''}`;
    if (down) seen.add(mode);
    if (seen.size === 3) { fb(el, true, '<b>Tu as vu les trois.</b> Seule la synchronisation du hachage survit à une panne du site : c\'est la méthode recommandée (et le filet de secours même si tu utilises PTA).'); solve(); }
    else fb(el, true, `Coupe le site dans chacun des trois modes (${seen.size} / 3).`);
  };
  el.addEventListener('click', e => { const m = e.target.closest('[data-m]'); if (m) { mode = m.dataset.m; draw(); } if (e.target.closest('[data-down]')) { down = !down; draw(); } });
  draw();
};
// ===================================================================== 6. Le ballet OAuth 2.0 / OpenID Connect, pas à pas, avec le consentement à décider
// opts.steps = [{ from, to, label, text, ask?: { q, o: [..], a, w } }] ; acteurs fixes : Sarah, l'intranet, Entra ID, Microsoft Graph
W.oauthFlow = (el, o = {}, solve = () => {}) => {
  const S = o.steps || []; const A = o.actors || ['Sarah (navigateur)', 'Intranet Aurora', 'Microsoft Entra ID', 'Microsoft Graph'];
  let i = 0, locked = false, finished = false; const answered = new Set();
  el.innerHTML = `<div class="game ent-g ent-g-oa"><div class="rhead" style="display:flex;justify-content:space-between;font-size:13px;color:var(--g-mute)"><span class="rn"></span><span class="rs"></span></div><svg viewBox="0 0 720 210" role="img" aria-label="Échanges entre Sarah, l'application, Entra ID et Microsoft Graph"></svg><div class="ent-g-oa-txt"></div><div class="ent-g-preds"></div><div class="gfb"></div></div>`;
  const svg = $(el, 'svg'); const X0 = [90, 270, 450, 630];
  const draw = () => {
    let s = A.map((t, k) => `<g class="act"><rect x="${X0[k] - 80}" y="8" width="160" height="34" rx="10"/><text x="${X0[k]}" y="30">${esc(t)}</text></g><line class="life" x1="${X0[k]}" y1="42" x2="${X0[k]}" y2="204"/>`).join('');
    S.slice(0, i + 1).forEach((st, k) => { const y = 62 + k * (140 / Math.max(1, S.length - 1)); const x1 = X0[st.from], x2 = X0[st.to], d = x2 > x1 ? -9 : 9; const cur = k === i; s += `<line class="msg ${cur ? 'cur' : ''}" x1="${x1}" y1="${y}" x2="${x2 + d}" y2="${y}"/><path class="hd ${cur ? 'cur' : ''}" d="M${x2},${y} l${d},-5 v10z"/><text class="ml ${cur ? 'cur' : ''}" x="${(x1 + x2) / 2}" y="${y - 5}">${esc(st.label)}</text>`; });
    svg.innerHTML = s;
    $(el, '.rn').textContent = `Étape ${i + 1} / ${S.length}`;
  };
  const show = () => {
    const st = S[i]; draw(); $(el, '.ent-g-oa-txt').innerHTML = st.text;
    const P = $(el, '.ent-g-preds');
    if (st.ask && !answered.has(i)) { locked = true; P.innerHTML = `<p class="ent-g-note" style="width:100%;color:var(--g-ink);min-height:0;margin:0 0 4px"><b>${st.ask.q}</b></p>` + st.ask.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join(''); fb(el, true, ''); }
    else { locked = false; P.innerHTML = i < S.length - 1 ? '<button type="button" class="btn sm ent-g-nx">Étape suivante</button>' : ''; if (i === S.length - 1 && !finished) { finished = true; fb(el, true, `<b>Tu as suivi un vol complet.</b> ${o.end || ''}`); solve(); } else if (!finished) fb(el, true, ''); }
  };
  el.addEventListener('click', e => {
    if (e.target.closest('.ent-g-nx')) { i = Math.min(S.length - 1, i + 1); show(); return; }
    const b = e.target.closest('[data-j]'); if (!b || !locked) return; const st = S[i]; const j = +b.dataset.j;
    if (j === st.ask.a) { answered.add(i); b.classList.add('right'); el.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; }); locked = false; fb(el, true, `<b>Exact.</b> ${st.ask.w}`); $(el, '.ent-g-preds').insertAdjacentHTML('beforeend', i < S.length - 1 ? '<button type="button" class="btn sm ent-g-nx">Étape suivante</button>' : ''); }
    else { b.classList.add('wrong'); b.disabled = true; fb(el, false, st.ask.no && st.ask.no[j] ? st.ask.no[j] : 'Pas celle-là. Relis la demande de l\'application.'); }
  });
  show();
};

// ===================================================================== 7. Lire un jeton décodé : retrouver la bonne revendication
// opts.claims = [[clé, valeur, commentaire]] ; opts.rounds = [{ q, a: [clés acceptées], w }]
W.jwtRead = (el, o = {}, solve = () => {}) => {
  const C = o.claims || [], R = o.rounds || []; let i = 0, done = false;
  el.innerHTML = `<div class="game ent-g ent-g-jwt"><p class="ent-g-note goal" style="color:var(--g-ink);min-height:0"></p><div class="ent-g-jwt-box" role="group" aria-label="Contenu du jeton décodé"><span class="br">{</span>${C.map(([k, v, c]) => `<button type="button" class="cl" data-k="${esc(k)}"><code><span class="k">"${esc(k)}"</span>: <span class="v">${esc(v)}</span></code>${c ? `<code class="c">// ${esc(c)}</code>` : ''}</button>`).join('')}<span class="br">}</span></div><div class="gfb"></div></div>`;
  const round = () => { $(el, '.goal').innerHTML = `<b>Question ${i + 1} / ${R.length}.</b> ${R[i].q} <span style="color:var(--g-mute)">Clique sur la ligne qui répond.</span>`; el.querySelectorAll('.cl').forEach(x => x.classList.remove('right', 'wrong')); };
  el.addEventListener('click', e => {
    if (e.target.closest('.ent-g-nx')) { i++; round(); fb(el, true, ''); return; }
    const b = e.target.closest('.cl'); if (!b || done) return; const r = R[i];
    if (r.a.includes(b.dataset.k)) { b.classList.add('right'); if (i < R.length - 1) fb(el, true, `<b>Oui.</b> ${r.w} <button type="button" class="btn sm ent-g-nx">Question suivante</button>`); else { done = true; fb(el, true, `<b>Tu sais lire un jeton.</b> ${r.w}`); solve(); } }
    else { b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 900); fb(el, false, r.no && r.no[b.dataset.k] ? r.no[b.dataset.k] : 'Ce n\'est pas cette revendication. Relis les commentaires à droite.'); }
  });
  round();
};
})(window);

/* Uptime · BTS SIO SISR — Protéger les données personnelles : mini-jeux propres au cours (contrat (el, opts, solve)).
   Styles : .vp-g-* dans course.css. Toutes les vérifications comparent des index, jamais un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, { fb, esc, shuffle } = K;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => Array.from(r.querySelectorAll(s));
const shellG = (el, cls, html) => { el.innerHTML = `<div class="game rounds vp-game vp-g ${cls}">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstChild; };

// ===================================================================== 1. Qui est-ce ? (identification indirecte)
// 400 salariés fictifs produits par une graine ; chaque indice révélé réduit le nombre de personnes possibles.
const SERV = ['Boutique', 'Billetterie', 'Sport', 'Sûreté', 'Technique', 'Bureaux'], VILLES = ['Rives', 'Montclair', 'Le Bourg', 'Saint-Aubin', 'Vernay'];
const people = (() => { let a = 20261214; const r = n => { a = (a * 1103515245 + 12345) % 2147483648; return Math.floor(a / 2147483648 * n); }; return Array.from({ length: 400 }, () => ({ serv: r(6), ville: r(5), an: 1962 + r(44), h: 6 + r(5), sexe: r(2) })); })();
const CIBLE = people.find(p => people.filter(q => q.serv === p.serv && q.ville === p.ville && q.an === p.an).length === 1 && p.serv === 2) || people[0];
const CLUES = [['serv', 'Service', () => SERV[CIBLE.serv], (p) => p.serv === CIBLE.serv], ['ville', 'Commune', () => VILLES[CIBLE.ville], p => p.ville === CIBLE.ville], ['an', 'Année de naissance', () => CIBLE.an, p => p.an === CIBLE.an], ['h', 'Heure d\'arrivée habituelle', () => `${CIBLE.h} h`, p => p.h === CIBLE.h]];
W.vpQui = (el, o = {}, solve = () => {}) => {
  const on = new Set(); let one = false, done = false, flou = false;
  const g = shellG(el, 'vp-g-qui', `<div class="vp-g-top"><div><strong class="vp-g-n">400</strong><span class="vp-g-nl">personnes possibles</span></div><p>Une ligne d'un fichier, sans nom. Révèle les indices un par un.</p></div><div class="vp-g-crowd" aria-hidden="true"></div><div class="vp-g-clues"></div><label class="vp-chk vp-g-flou" hidden><input type="checkbox"><span>Flouter : remplacer l'année par une tranche de dix ans, et retirer la commune</span></label>`);
  const match = () => people.filter(p => [...on].every(k => { if (flou && k === 'ville') return true; if (flou && k === 'an') return Math.floor(p.an / 10) === Math.floor(CIBLE.an / 10); return CLUES.find(c => c[0] === k)[3](p); }));
  const draw = () => {
    const m = new Set(match()), n = m.size;
    $(g, '.vp-g-n').textContent = n; $(g, '.vp-g-nl').textContent = n > 1 ? 'personnes possibles' : 'seule personne possible';
    $(g, '.vp-g-crowd').innerHTML = people.map(p => `<i class="${m.has(p) ? 'on' : ''}"></i>`).join('');
    $(g, '.vp-g-clues').innerHTML = CLUES.map(([k, l, v]) => `<button type="button" class="opt" data-k="${k}" aria-pressed="${on.has(k)}"><span>${l}</span><b>${on.has(k) ? (flou && k === 'ville' ? 'retirée' : flou && k === 'an' ? `${Math.floor(CIBLE.an / 10) * 10} à ${Math.floor(CIBLE.an / 10) * 10 + 9}` : v()) : 'Révéler'}</b></button>`).join('');
    if (n === 1 && !one) { one = true; $(g, '.vp-g-flou').hidden = false; }
    if (one && !flou) fb(g, false, n === 1 ? '<b>Une seule personne correspond.</b> Aucun nom affiché, et pourtant tu l\'as trouvée : cette ligne est une donnée personnelle. Maintenant, protège-la : coche « Flouter ».' : 'Avec moins d\'indices, le groupe grandit. Coche « Flouter » pour voir une autre façon de protéger.');
    else if (flou && n > 1) { fb(g, true, `<b>${n} personnes possibles.</b> Avec des valeurs plus larges, la ligne se fond dans un groupe. Attention, l'image s'arrête là : une vraie anonymisation demande de vérifier tous les recoupements.`); if (!done) { done = true; solve(); } }
    else fb(g, true, on.size ? `Encore ${n} personnes. Un indice de plus ?` : 'Combien d\'indices faut-il pour retrouver quelqu\'un ?');
  };
  g.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; if (on.has(k)) on.delete(k); else on.add(k); draw(); const nb = $(g, `[data-k="${k}"]`); if (nb) nb.focus({ preventScroll: true }); });
  $(g, '.vp-g-flou input').addEventListener('change', e => { flou = e.target.checked; draw(); });
  draw();
};

// ===================================================================== 2. Le juste nécessaire (minimisation)
// opts.cases = [{ but, champs: [[libellé, utile 0|1, pourquoi]] }]
W.vpMini = (el, o = {}, solve = () => {}) => {
  const C = o.cases || []; let i = 0;
  const g = shellG(el, 'vp-g-mini', '<div class="rhead"><span class="rn"></span></div><div class="vp-g-but"></div><div class="vp-g-tags"></div><div class="vp-g-meter"><div><span>Le service peut être rendu</span><i><i class="s"></i></i></div><div><span>Données exposées en cas de fuite</span><i><i class="x"></i></i></div></div><div class="vp-g-row"><button type="button" class="btn vp-g-ok">Vérifier</button><button type="button" class="btn vp-g-next" hidden>Cas suivant</button></div>');
  let keep;
  const draw = () => { const c = C[i], need = c.champs.filter(x => x[1]).length; const good = c.champs.filter((x, k) => x[1] && keep.has(k)).length;
    $(g, '.rn').textContent = `Cas ${i + 1} / ${C.length}`; $(g, '.vp-g-but').innerHTML = `<small>Le but</small><b>${esc(c.but)}</b>`;
    $(g, '.vp-g-tags').innerHTML = c.champs.map((x, k) => `<button type="button" class="chip ${keep.has(k) ? 'sel' : 'vp-g-off'}" data-k="${k}" aria-pressed="${keep.has(k)}">${esc(x[0])}</button>`).join('');
    $(g, '.s').style.width = good / need * 100 + '%'; $(g, '.x').style.width = keep.size / c.champs.length * 100 + '%'; };
  const show = () => { keep = new Set(C[i].champs.map((_, k) => k)); $(g, '.vp-g-ok').hidden = false; $(g, '.vp-g-next').hidden = true; draw(); fb(g, true, 'Tout est coché. Retire ce qui ne sert pas au but, garde le reste.'); };
  g.addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (b && !$(g, '.vp-g-ok').hidden) { const k = +b.dataset.k; if (keep.has(k)) keep.delete(k); else keep.add(k); draw(); $(g, `[data-k="${k}"]`).focus({ preventScroll: true }); return; }
    if (e.target.closest('.vp-g-ok')) { const bad = C[i].champs.findIndex((x, k) => !!x[1] !== keep.has(k)); if (bad >= 0) { const x = C[i].champs[bad]; fb(g, false, `<b>${esc(x[0])}</b> : ${x[2]}`); return; } $(g, '.vp-g-ok').hidden = true; if (i < C.length - 1) { fb(g, true, `<b>Juste ce qu'il faut.</b> ${C[i].w || ''}`); $(g, '.vp-g-next').hidden = false; $(g, '.vp-g-next').focus({ preventScroll: true }); } else { fb(g, true, `<b>Juste ce qu'il faut.</b> ${C[i].w || ''} Ce qu'on ne collecte pas ne se vole pas, ne s'égare pas et ne se corrige pas.`); solve(); } }
    if (e.target.closest('.vp-g-next')) { i++; show(); }
  });
  show();
};

// ===================================================================== 3. La frise des durées
// opts.cases = [{ t, unit: 'mois'|'ans', max, lo, hi, arch, w }] : régler le curseur dans l'intervalle [lo, hi]
W.vpFrise = (el, o = {}, solve = () => {}) => {
  const C = o.cases || []; let i = 0, ok = false;
  const g = shellG(el, 'vp-g-frise', '<div class="rhead"><span class="rn"></span></div><div class="vp-g-but"></div><div class="vp-g-line" aria-hidden="true"><i class="a"></i><i class="b"></i><i class="c"></i></div><label class="wl"><span class="vp-g-val"></span><input type="range" min="1" value="1"></label><div class="vp-g-row"><button type="button" class="btn vp-g-ok">Valider cette durée</button><button type="button" class="btn vp-g-next" hidden>Suivant</button></div>');
  const R = $(g, 'input');
  const lab = v => { const c = C[i]; return `${v} ${c.unit === 'ans' ? (v > 1 ? 'ans' : 'an') : 'mois'}`; };
  const draw = () => { const c = C[i], v = +R.value, p = v / c.max * 100, q = c.arch ? Math.max(0, Math.min(100, c.arch / c.max * 100) - p) : 0; $(g, '.a').style.width = p + '%'; $(g, '.b').style.width = q + '%'; $(g, '.c').style.width = Math.max(0, 100 - p - q) + '%'; $(g, '.vp-g-val').innerHTML = `Usage courant : <b>${lab(v)}</b>${c.arch ? `, puis archive jusqu'à <b>${lab(c.arch)}</b>` : ''}, puis suppression`; };
  const show = () => { const c = C[i]; ok = false; R.max = c.max; R.value = c.max; R.disabled = false; $(g, '.rn').textContent = `Données ${i + 1} / ${C.length}`; $(g, '.vp-g-but').innerHTML = `<small>${esc(c.who || 'Aurora')}</small><b>${esc(c.t)}</b>`; $(g, '.vp-g-ok').hidden = false; $(g, '.vp-g-next').hidden = true; draw(); fb(g, true, 'Le curseur est au maximum, comme dans beaucoup d\'entreprises. Ramène-le à une durée qui se justifie.'); };
  R.addEventListener('input', draw);
  g.addEventListener('click', e => {
    if (e.target.closest('.vp-g-ok')) { const c = C[i], v = +R.value; if (v > c.hi) return fb(g, false, c.long || 'Trop long : le but est atteint depuis longtemps, et chaque mois de plus allonge la liste des victimes possibles.'); if (v < c.lo) return fb(g, false, c.court || 'Trop court : le service aurait encore besoin de ces données.'); ok = true; R.disabled = true; $(g, '.vp-g-ok').hidden = true; fb(g, true, `<b>${lab(v)}, c'est défendable.</b> ${c.w}`); if (i < C.length - 1) { $(g, '.vp-g-next').hidden = false; $(g, '.vp-g-next').focus({ preventScroll: true }); } else solve(); }
    if (e.target.closest('.vp-g-next')) { i++; show(); }
  });
  show();
};

// ===================================================================== 4. 72 heures (course contre la montre)
// Chaque action coûte des heures. Il faut avoir fait l'essentiel et notifié avant la fin du délai.
const ACT = [
  ['stop', 'Couper l\'accès au fichier exposé', 1, 'La fuite s\'arrête. C\'est le premier geste.'],
  ['noter', 'Noter l\'heure, les faits, les données et le nombre de personnes', 2, 'Tu as de quoi remplir le registre interne et la notification.'],
  ['dpo', 'Prévenir la DPO et le DSI', 1, 'La décision de notifier se prend avec eux.'],
  ['reunion', 'Attendre la réunion de service de lundi', 62, 'Le week-end compte aussi : ce sont des heures, pas des jours ouvrés.'],
  ['rapport', 'Rédiger d\'abord un rapport technique complet de vingt pages', 30, 'Le rapport est utile, mais plus tard : une notification initiale accepte des informations incomplètes.'],
  ['coupable', 'Chercher qui a fait l\'erreur', 14, 'Cela n\'aide aucune des personnes concernées.'],
  ['notif', 'Déposer la notification initiale à la CNIL', 2, ''],
];
W.vp72 = (el, o = {}, solve = () => {}) => {
  let left, log, done, won = false;
  const g = shellG(el, 'vp-g-72', '<div class="vp-g-top"><div><strong class="vp-g-n"></strong><span>avant la limite</span></div><p>Vendredi, 17 h. Un client signale que le fichier des abonnés est en accès libre sur le site. Tu viens de vérifier : c\'est vrai.</p></div><div class="vp-g-line"><i class="a"></i></div><div class="vp-g-acts"></div><ol class="vp-g-log"></ol><div class="vp-g-row"><button type="button" class="btn ghost vp-g-re">Recommencer</button></div>');
  const draw = () => { $(g, '.vp-g-n').textContent = left > 0 ? `${left} h` : 'Trop tard'; $(g, '.a').style.width = Math.max(0, left / 72 * 100) + '%'; g.classList.toggle('vp-g-low', left < 24); $(g, '.vp-g-acts').innerHTML = ACT.map(([k, l, h]) => `<button type="button" class="opt" data-k="${k}" ${log.includes(k) || done ? 'disabled' : ''}><span>${l}</span><b>${h} h</b></button>`).join(''); $(g, '.vp-g-log').innerHTML = log.map(k => `<li>${ACT.find(a => a[0] === k)[1]}</li>`).join(''); };
  const reset = () => { left = 72; log = []; done = false; draw(); fb(g, true, 'Choisis tes actions dans l\'ordre. Chacune prend du temps.'); };
  g.addEventListener('click', e => {
    if (e.target.closest('.vp-g-re')) return reset();
    const b = e.target.closest('[data-k]'); if (!b || done) return; const a = ACT.find(x => x[0] === b.dataset.k);
    if (a[0] === 'notif') { const miss = ['stop', 'noter', 'dpo'].filter(k => !log.includes(k)); if (miss.length) return fb(g, false, `Pas encore : ${miss.includes('stop') ? 'le fichier est toujours en libre accès' : miss.includes('noter') ? 'tu n\'as rien noté, que mettrais-tu dans le formulaire ?' : 'la DPO n\'est pas au courant'}.`); }
    log.push(a[0]); left -= a[2];
    if (left <= 0) { done = true; draw(); return fb(g, false, `<b>Délai dépassé.</b> ${a[3]} Il faudrait notifier quand même, en expliquant le retard. Recommence.`); }
    if (a[0] === 'notif') { done = true; draw(); fb(g, true, `<b>Notifié avec ${left} heures d'avance.</b> ${log.some(k => ['reunion', 'rapport', 'coupable'].includes(k)) ? 'Tu as tout de même perdu du temps en route : l\'essentiel tenait en six heures.' : 'Arrêter, noter, alerter, notifier : six heures ont suffi. Le reste se complète ensuite.'}`); if (!won) { won = true; solve(); } return; }
    draw(); fb(g, ['stop', 'noter', 'dpo'].includes(a[0]), a[3]);
  });
  reset();
};

// ===================================================================== 5. Placer le risque (gravité × vraisemblance)
// opts.rounds = [{ t, g: [min, max], v: [min, max], w }]
const NV = ['Négligeable', 'Limitée', 'Importante', 'Maximale'];
W.vpRisque = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  b.innerHTML = `<div class="vp-game vp-g vp-g-risk"><div class="vp-g-but"><small>${esc(r.who || 'Situation')}</small><b>${esc(r.t)}</b></div><div class="vp-g-grid" role="group" aria-label="Gravité en lignes, vraisemblance en colonnes"><span></span>${NV.map(v => `<span>${v}</span>`).join('')}${[4, 3, 2, 1].map(g => `<span>${NV[g - 1]}</span>${[1, 2, 3, 4].map(v => `<button type="button" class="${g * v >= 9 ? 'vp-hi' : g * v >= 4 ? 'vp-mid' : 'vp-lo'}" data-g="${g}" data-v="${v}" aria-label="Gravité ${NV[g - 1].toLowerCase()}, vraisemblance ${NV[v - 1].toLowerCase()}"></button>`).join('')}`).join('')}</div><p class="vp-help">En lignes, la gravité pour la personne. En colonnes, la vraisemblance.</p></div>`;
  const ok = (g, v) => g >= r.g[0] && g <= r.g[1] && v >= r.v[0] && v <= r.v[1];
  b.addEventListener('click', e => { const t = e.target.closest('[data-g]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const g = +t.dataset.g, v = +t.dataset.v; $$(b, '[data-g]').forEach(x => { x.disabled = true; if (ok(+x.dataset.g, +x.dataset.v)) x.classList.add('right'); }); t.classList.add('me'); t.textContent = 'toi'; done(ok(g, v), r.w); });
}, solve, o.intro || 'Clique dans la grille. Plusieurs cases peuvent se défendre.');

// ===================================================================== 6. Le feutre noir (données d'un tiers à masquer)
// opts.docs = [{ t, ask, txt: 'texte avec [mots à masquer] et {pièges à garder}', w }]
W.vpFeutre = (el, o = {}, solve = () => {}) => {
  const D = o.docs || []; let i = 0, hid, parts;
  const g = shellG(el, 'vp-g-feu', '<div class="rhead"><span class="rn"></span></div><div class="vp-g-but"></div><p class="vp-g-doc"></p><div class="vp-g-row"><button type="button" class="btn vp-g-ok">Le document peut partir</button><button type="button" class="btn vp-g-next" hidden>Document suivant</button></div>');
  const parse = s => { const out = []; s.replace(/\[([^\]]+)\]|\{([^}]+)\}|([^[{]+)/g, (_, a, b, c) => { out.push(a ? [a, 1] : b ? [b, 0] : [c, null]); return ''; }); return out; };
  const draw = () => { $(g, '.vp-g-doc').innerHTML = parts.map(([t, k], n) => k == null ? esc(t) : `<button type="button" data-n="${n}" class="${hid.has(n) ? 'x' : ''}" aria-pressed="${hid.has(n)}">${esc(t)}</button>`).join(''); };
  const show = () => { hid = new Set(); parts = parse(D[i].txt); $(g, '.rn').textContent = `Document ${i + 1} / ${D.length}`; $(g, '.vp-g-but').innerHTML = `<small>${esc(D[i].t)}</small><b>${esc(D[i].ask)}</b>`; $(g, '.vp-g-ok').hidden = false; $(g, '.vp-g-next').hidden = true; draw(); fb(g, true, 'Clique sur les passages soulignés à noircir. Un deuxième clic les rend visibles.'); };
  g.addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (b && !$(g, '.vp-g-ok').hidden) { const n = +b.dataset.n; if (hid.has(n)) hid.delete(n); else hid.add(n); draw(); $(g, `[data-n="${n}"]`).focus({ preventScroll: true }); return; }
    if (e.target.closest('.vp-g-ok')) { const leak = parts.findIndex((p, n) => p[1] === 1 && !hid.has(n)), over = parts.findIndex((p, n) => p[1] === 0 && hid.has(n)); if (leak >= 0) return fb(g, false, `Une autre personne reste reconnaissable : « ${esc(parts[leak][0])} ».`); if (over >= 0) return fb(g, false, `« ${esc(parts[over][0])} » parle du demandeur : il a le droit de le lire, même si c'est gênant.`); $(g, '.vp-g-ok').hidden = true; fb(g, true, `<b>Bon pour l'envoi.</b> ${D[i].w}`); if (i < D.length - 1) { $(g, '.vp-g-next').hidden = false; $(g, '.vp-g-next').focus({ preventScroll: true }); } else solve(); }
    if (e.target.closest('.vp-g-next')) { i++; show(); }
  });
  show();
};

// ===================================================================== 7. À qui je parle ? (adapter un message)
// opts.rounds = [{ pub, brut, o: [3 formulations], a, w }]
W.vpMots = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || [], (b, r, done) => {
  const ord = shuffle(r.o.map((_, i) => i));
  b.innerHTML = `<div class="vp-game vp-g vp-g-mots"><div class="vp-g-but"><small>Pour : ${esc(r.pub)}</small><b>${esc(r.brut)}</b></div><div class="vp-g-posters">${ord.map(k => `<button type="button" data-k="${k}">${esc(r.o[k])}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const k = +t.dataset.k; $$(b, '[data-k]').forEach(x => { x.disabled = true; if (+x.dataset.k === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(k === r.a, r.w); });
}, solve, 'Quelle affiche sera comprise et suivie ?');
// ===================================================================== 8. La chasse dans le bureau (données cachées)
// Un bureau dessiné : sept objets portent des données personnelles, trois non. Tout trouver, sans tableur.
const OBJ = [
  ['imp', 1, 'Imprimante', 40, 214, 108, 84, '<rect class="m" x="50" y="236" width="88" height="46" rx="6"/><rect class="m" x="64" y="220" width="60" height="20"/><path class="t" d="M66 262h56"/>', 'Une liste d\'enfants attend dans le bac depuis vendredi.'],
  ['post', 1, 'Pense-bête', 300, 92, 62, 58, '<rect class="j" x="308" y="100" width="46" height="42"/><path class="t" d="M315 113h30M315 122h24M315 131h28"/>', '« Rappeler Mme Vasseur, 06… » : un nom et un numéro, visibles depuis le couloir.'],
  ['ecran', 1, 'Écran', 372, 100, 128, 104, '<rect class="m" x="380" y="108" width="112" height="72" rx="5"/><path class="t" d="M436 180v14M414 196h44M392 124h60M392 138h82M392 152h48"/>', 'Une fiche client est restée ouverte pendant la pause.'],
  ['class', 1, 'Classeurs', 560, 80, 128, 92, '<path class="m" d="M568 88h26v72h-26zM596 88h26v72h-26zM624 88h26v72h-26zM652 88h26v72h-26z"/><path class="t" d="M574 104h14M602 104h14M630 104h14M658 104h14"/>', 'Dossiers du personnel, dans une armoire sans clé.'],
  ['plante', 0, 'Plante', 704, 196, 72, 102, '<path class="m" d="M722 262h36l-6 34h-24z"/><path class="t" d="M740 262v-40M740 244c-16 0-20-12-20-20 12 0 20 8 20 20zM740 234c14 0 18-12 18-18-10 0-18 6-18 18z"/>', 'Elle a l\'air d\'avoir soif. À part cela, rien à déclarer.'],
  ['poub', 1, 'Corbeille', 250, 230, 74, 70, '<path class="m" d="M262 244h50l-6 50h-38z"/><path class="t" d="M272 240l10-12 12 10 10-8"/>', 'Un CV froissé. Jeter n\'est pas détruire : il faut un broyeur.'],
  ['tab', 1, 'Tableau blanc', 40, 40, 230, 116, '<rect class="m" x="48" y="48" width="214" height="98" rx="4"/><path class="t" d="M62 72h84M62 90h120M62 108h100M62 126h70"/>', '« Absents : Karim B., arrêt maladie. » Une donnée de santé, affichée à tous.'],
  ['badge', 1, 'Badge', 520, 216, 62, 74, '<path class="t" d="M551 218c-14 6-14 16 0 20"/><rect class="m" x="530" y="238" width="42" height="46" rx="5"/><circle class="t" cx="551" cy="254" r="7"/><path class="t" d="M540 274h22"/>', 'Photo, nom et numéro. Et avec lui, on ouvre la réserve.'],
  ['cal', 0, 'Affiche du match', 700, 60, 72, 98, '<rect class="m" x="708" y="68" width="56" height="82"/><circle class="t" cx="736" cy="98" r="14"/><path class="t" d="M718 126h36M722 138h28"/>', 'Une date et un lieu. Aucune personne.'],
  ['cafe', 0, 'Tasse', 602, 226, 66, 62, '<path class="m" d="M614 242h32v28a8 8 0 0 1-8 8h-16a8 8 0 0 1-8-8z"/><path class="t" d="M646 248c12 0 12 16 0 16M624 234c-4-4 4-6 0-10M636 234c-4-4 4-6 0-10"/>', 'Du café froid. Le RGPD n\'y peut rien.'],
];
W.vpBureau = (el, o = {}, solve = () => {}) => {
  const got = new Set(), N = OBJ.filter(x => x[1]).length; let won = false;
  const g = shellG(el, 'vp-g-bureau', `<div class="rhead"><span class="rn"></span><span class="rs"></span></div><svg viewBox="0 0 800 320" role="group" aria-label="Un bureau en désordre"><path class="mur" d="M0 300h800v20H0z"/><path class="m" d="M350 204h340v12H350zM366 216h10v82h-10zM676 216h10v82h-10z"/>${OBJ.map(([k, , l, x, y, w, h, d]) => `<g data-o="${k}" tabindex="0" role="button" aria-label="${l}">${d}<rect class="z" x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/></g>`).join('')}</svg>`);
  const head = () => { const n = OBJ.filter(x => x[1] && got.has(x[0])).length; $(g, '.rn').textContent = `Trouvées : ${n} / ${N}`; $(g, '.rs').textContent = `${got.size} objet${got.size > 1 ? 's' : ''} examiné${got.size > 1 ? 's' : ''}`; return n; };
  const look = t => { const x = OBJ.find(q => q[0] === t.dataset.o); got.add(x[0]); t.classList.add(x[1] ? 'ok' : 'no'); const n = head(); if (n === N && !won) { won = true; fb(g, true, `<b>${x[2]}.</b> ${x[8]}<br><b>Les ${N} sont trouvées, sans ouvrir un seul tableur.</b> Un recensement se fait aussi debout, en regardant autour de soi.`); solve(); } else fb(g, !!x[1], `<b>${x[2]}.</b> ${x[8]}`); };
  g.addEventListener('click', e => { const t = e.target.closest('[data-o]'); if (t) look(t); });
  g.addEventListener('keydown', e => { const t = e.target.closest('[data-o]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); look(t); } });
  head(); fb(g, true, 'Clique sur tout ce qui pourrait porter des données personnelles.');
};
})(typeof window !== 'undefined' ? window : globalThis);

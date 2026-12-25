/* Uptime — cours CCIE « Automatiser sur l'équipement » : mini-jeux propres au cours.
   Chaque verdict vient du simulateur (analyseurs JSON, XML et YAML, moteur Jinja, politiques EEM jouées dans le temps), jamais d'une réponse figée ;
   les réponses se comparent par index ou par valeur calculée, jamais par libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.CAUT, E = X.E, LABS = X.LABS;
const { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s);
const tasksHtml = l => `<ol class="cau-tasks">${l.map((t, i) => `<li data-t="${i}"><span class="cau-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
// mémorise les consignes remplies ; appelle solve() une seule fois, quand toutes le sont
const tracker = (el, n, solve, win) => { const done = Array(n).fill(false); let won = false; return (l, live) => { l.forEach((v, i) => { const y = v || (!live && done[i]); done[i] = !!y; el.querySelector(`[data-t="${i}"]`).classList.toggle('y', !!y); }); if (!won && done.every(Boolean)) { won = true; fb(el, true, win); solve(); } return won; }; };
const run = (L, r, text) => { const S = E.session(L, r); if (S.kind === 'ios') S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
const mkLab = o => { const lab = Object.assign({}, o.lab ? LABS.find(l => l.id === o.lab) : { id: 'cciauto-lecon', routers: Object.fromEntries((o.tabs || ['rt-nord']).map(t => [t, {}])) }); if (o.fs) lab.fs = Object.assign({}, lab.fs, o.fs); if (o.dirs) lab.dirs = o.dirs; if (o.init) { const f = lab.init; lab.init = (L, x) => { if (f) f(L, x); o.init(L, x); }; } return lab; };

// ------------------------------------------------------------ cauterm : les vrais terminaux dans la leçon, avec des consignes vérifiées
// opts = { lab?, solved?, fs?, init?(L), tabs: [terminaux], tasks: [{ t, c(L, api, ran, out) }], win? } ; ran(regex, terminal?) : commande déjà tapée ?
W.cauterm = (el, o = {}, solve = () => {}) => {
  const lab = mkLab(o), L = E.createLab(lab), log = [], tabs = o.tabs || Object.keys(lab.routers).slice(0, 1), T = {};
  if (o.solved) for (const r of lab.solOrder) run(L, r, lab.solution[r]); for (const t of tabs) L.R[t] = L.R[t] || { out: [] }; for (const r of Object.values(L.R)) r.out.length = 0;
  el.innerHTML = `<div class="game cau cau-term">${tasksHtml(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="cau-tabs" role="group" aria-label="Terminal">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="cau-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, o.tasks.length, solve, `<b>C'est fait.</b> ${o.win || ''}`), ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l)), out = re => log.some(x => re.test(x.o));
  const canon = l => l.trim().replace(/^do\s+/, '').replace(/^sh(o|ow)?\s/, 'show ').replace(/\s+/g, ' '), check = () => mark(o.tasks.map(t => { try { return !!t.c(L, E.api, ran, out); } catch (e) { return false; } }));
  const on = r => (l, res) => { log.push({ r, l: canon(typeof l === 'string' ? l : ''), o: (res && res.out) || '' }); check(); };
  const box = $(el, '.cau-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const S = E.session(L, r); if (S.kind === 'ios') S.mode = 'priv'; const t = U.term.create({ E, L, S, name: r, cid: 'cciauto', banner: L.D[r] ? `${r} : IOS XE simulé, déjà en mode privilégié. « ? » et Tab aident.` : 'ctrl : poste Linux simulé. « help » liste les commandes.', onCommand: on(r), onActivity: () => {} }); T[r] = t; box.appendChild(t.el); }
    else { const d = document.createElement('div'); T[r] = { el: d, show() {}, hide() {}, focus() {} }; box.appendChild(d); }
  }
  const tab = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab(b.dataset.tab); T[b.dataset.tab].focus(); } });
  // le temps passe aussi pendant la leçon : minuteurs, sondes et politiques vivent
  let alive = false; const tick = setInterval(() => { if (!el.isConnected) { if (alive) clearInterval(tick); return; } alive = true; E.tick(L, 1000); for (const r of tabs) if (T[r].flush) T[r].flush(); check(); }, 1000);
  tab(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
  el._cau = { L, exec: (r, t) => { const S = E.session(L, r); if (S.kind === 'ios') S.mode = 'priv'; for (const l of t.split('\n')) on(r)(l, E.exec(S, l)); }, check };
};

// ------------------------------------------------------------ causpot : trouver dans une sortie la ligne qui répond
// opts.rounds = [{ p, out: 'texte', a: index de ligne (à partir de 0) ou [index], w }]
W.causpot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('cau');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="cau-lines" role="group" aria-label="Texte à lire">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="cau-nl">&nbsp;</span>').join('')}</div>`; b.dataset.good = A[0];
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l, y = A.includes(i); b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(y, r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ cauform : réparer ou écrire un document, l'analyseur parle pendant la frappe
/* opts = { fmt: 'json'|'yaml'|'xml', start, goals: [{ t, c(valeur) }], sol, win } ; à droite, ce que Python reçoit vraiment, avec les types */
const typ = v => v == null ? 'None' : typeof v === 'boolean' ? 'bool' : typeof v === 'number' ? Number.isInteger(v) ? 'int' : 'float' : typeof v === 'string' ? 'str' : Array.isArray(v) ? 'list' : 'dict';
const show = v => typ(v) === 'dict' || typ(v) === 'list' ? '' : typeof v === 'string' ? `'${v}'` : v === true ? 'True' : v === false ? 'False' : v == null ? 'None' : String(v);
const tree = (v, d = 0, k = '') => { const kids = v instanceof Map ? [...v] : Array.isArray(v) ? v.map((x, i) => [`[${i}]`, x]) : v && typeof v === 'object' ? Object.entries(v) : []; return `<div class="cau-tr" style="--d:${d}"><code>${esc(k || 'document')}</code><i class="cau-ty ${typ(v)}">${typ(v)}</i><span>${esc(show(v))}</span></div>${kids.map(([a, b]) => tree(b, d + 1, typeof a === 'string' ? a : show(a))).join('')}`; };
const xtree = (o, d = 0) => `<div class="cau-tr" style="--d:${d}"><code>${esc(o.n)}</code>${o.ns ? `<i class="cau-ty ns">{${esc(o.ns.split(/[:/]/).pop())}}</i>` : ''}<span>${esc(o.t.trim() ? `'${o.t.trim()}'` : '')}</span></div>${o.c.map(c => xtree(c, d + 1)).join('')}`;
X.readDoc = (fmt, t) => { try { return { v: fmt === 'json' ? X.jparse(t) : fmt === 'xml' ? X.xparse(t) : X.yparse(t, {}, 'fichier.yml') }; } catch (e) { if (!e.json && !e.x && !e.y) throw e; return { err: e.x ? `${e.msg}: line ${e.ln}, column ${e.col}` : e.message }; } };
W.cauform = (el, o = {}, solve = () => {}) => {
  el.innerHTML = `<div class="game cau"><div class="cau-two"><div><label class="cau-lb" for="cau-ed">Fichier ${o.fmt.toUpperCase()}</label><textarea id="cau-ed" class="cau-ed" spellcheck="false" autocapitalize="off" autocomplete="off" rows="${Math.min(20, o.start.split('\n').length + 2)}">${esc(o.start)}</textarea></div><div><p class="cau-lb">Ce que Python reçoit</p><div class="cau-st" role="status"></div><div class="cau-tree"></div></div></div>${tasksHtml(o.goals.map(g => g.t))}<div class="cau-row"><button type="button" class="btn ghost sm" data-sol>Montre-moi une solution</button></div><div class="gfb" aria-live="polite"></div></div>`;
  const ta = $(el, 'textarea'), st = $(el, '.cau-st'), mark = tracker(el, o.goals.length, solve, `<b>Document juste.</b> ${o.win || ''}`);
  const chk = () => { const r = X.readDoc(o.fmt, ta.value); st.className = 'cau-st ' + (r.err ? 'ko' : 'ok'); st.textContent = r.err || 'Analyse réussie'; $(el, '.cau-tree').innerHTML = r.err ? '' : o.fmt === 'xml' ? xtree(r.v) : tree(r.v); mark(o.goals.map(g => { try { return !r.err && !!g.c(r.v); } catch (e) { return false; } }), true); };
  ta.addEventListener('input', chk); ta.addEventListener('keydown', e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); chk(); } }); $(el, '[data-sol]').addEventListener('click', () => { ta.value = o.sol; chk(); }); chk(); fb(el, true, o.intro || 'Modifie le fichier : l\'arbre de droite suit ta frappe.'); el._cau = { sol: () => { ta.value = o.sol; chk(); } };
};

// ------------------------------------------------------------ caujinja : écrire un template, voir le rendu et l'écart avec la cible
/* opts = { data (YAML) ou datas: [{ n, y }], start, want?: [textes], goals?: [{ t, c(rendus, modèle) }], sol, strict?, trim? (défaut vrai), win } */
W.caujinja = (el, o = {}, solve = () => {}) => {
  const D = o.datas || [{ n: 'données', y: o.data }], want = o.want || [], env = { trim: o.trim !== false, lstrip: o.trim !== false, strict: o.strict !== false }; let cur = 0;
  const goals = o.goals || D.map((d, i) => ({ t: `Le rendu de <code>${d.n}</code> est exactement celui qui est attendu`, c: R => R[i].out === want[i] }));
  el.innerHTML = `<div class="game cau"><div class="cau-two"><div><label class="cau-lb" for="cau-jt">Template</label><textarea id="cau-jt" class="cau-ed" spellcheck="false" autocapitalize="off" rows="${Math.min(20, o.start.split('\n').length + 3)}">${esc(o.start)}</textarea>${env.trim ? '' : '<p class="cau-note">Ici, <code>trim_blocks</code> et <code>lstrip_blocks</code> sont coupés, comme par défaut.</p>'}</div><div><div class="cau-tabs" role="group" aria-label="Données">${D.map((d, i) => `<button type="button" class="btn ghost sm" data-d="${i}" aria-pressed="false">${d.n}</button>`).join('')}</div><pre class="cau-out dat"></pre><p class="cau-lb">Rendu</p><div class="cau-out ren" aria-live="polite"></div></div></div>${tasksHtml(goals.map(g => g.t))}<div class="cau-row"><button type="button" class="btn ghost sm" data-sol>Montre-moi une solution</button></div><div class="gfb" aria-live="polite"></div></div>`;
  const ta = $(el, 'textarea'), mark = tracker(el, goals.length, solve, `<b>Template juste.</b> ${o.win || ''}`), V = D.map(d => X.yparse(d.y));
  const draw = () => { const R = V.map(v => X.jinja(null, ta.value, v, env)), r = R[cur], w = want[cur]; el.querySelectorAll('[data-d]').forEach(b => { const y = +b.dataset.d === cur; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); $(el, '.dat').textContent = D[cur].y.trim(); const box = $(el, '.ren'); if (r.err) box.innerHTML = `<div class="ko">${esc(r.err)}</div>`; else { const a = r.out.split('\n'), b = w != null ? w.split('\n') : a; box.innerHTML = a.map((l, i) => `<div class="${w == null ? '' : l === b[i] ? 'ok' : 'ko'}">${esc(l) || '&nbsp;'}</div>`).join('') + (b.length > a.length ? b.slice(a.length).map(l => `<div class="mi">manque : ${esc(l)}</div>`).join('') : ''); } mark(goals.map(g => { try { return !!g.c(R, ta.value); } catch (e) { return false; } }), true); };
  ta.addEventListener('input', draw); ta.addEventListener('keydown', e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); draw(); } }); el.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { cur = +b.dataset.d; draw(); } if (e.target.closest('[data-sol]')) { ta.value = o.sol; draw(); } }); draw(); fb(el, true, o.intro || 'Le rendu se recalcule à chaque frappe. En rouge, les lignes qui diffèrent de la cible.'); el._cau = { sol: () => { ta.value = o.sol; draw(); } };
};

// ------------------------------------------------------------ caubanc : régler une politique, rejouer le même incident, lire la frise
/* opts = { knobs: [{ id, t, min, max, step?, v, u }], cfg(k) (configuration de dev), dev, base (configuration fixe), script: [{ at, f(M, api) }], ms, step,
   lanes: [{ t, f(M, api) }], marks: regex des messages à montrer, stats(M, res) -> [[libellé, valeur, ok]], goal(res, M, k), win, tip } */
W.caubanc = (el, o = {}, solve = () => {}) => {
  const V = Object.fromEntries(o.knobs.map(k => [k.id, k.v])); let won = false;
  el.innerHTML = `<div class="game cau"><div class="cau-card">${o.knobs.map(k => k.o ? `<div class="cau-rng"><span class="cau-kl">${k.t}</span><div class="cau-seg" role="group" aria-label="${k.t}">${k.o.map((x, i) => `<button type="button" class="btn ghost sm" data-k="${k.id}" data-v="${i}" aria-pressed="false">${x}</button>`).join('')}</div></div>` : `<div class="cau-rng"><label class="cau-kl" for="cau-${k.id}">${k.t}</label><input type="range" id="cau-${k.id}" data-r="${k.id}" min="${k.min}" max="${k.max}" step="${k.step || 1}" value="${k.v}"><output>${k.v} ${k.u || ''}</output></div>`).join('')}</div><div class="cau-lanes"></div><div class="cau-stats"></div><div class="gfb" aria-live="polite"></div></div>`;
  const play = () => { const L = E.createLab({ id: 'cciauto-banc', routers: {}, init: M => X.T.cfg(M, o.dev || 'rt-nord', o.base + '\n' + o.cfg(V)) }), A = E.api, st = o.step || 2000, H = o.lanes.map(() => []), S = (o.script || []).slice(), M = [], d = L.D[o.dev || 'rt-nord']; for (let t = 0; t < o.ms; t += st) { while (S.length && S[0].at <= t) S.shift().f(L, A); if (L.t < t + st) A.advance(L, t + st - L.t); o.lanes.forEach((l, i) => H[i].push(!!l.f(L, A))); } for (const x of d.log) { const m = o.marks && o.marks.exec(x); if (m) M.push(x); } return { L, H, M, d, n: Math.ceil(o.ms / st) }; };
  const draw = () => {
    const r = play(), w = 640, n = r.n, pct = x => (x / n * w).toFixed(1); $(el, '.cau-lanes').innerHTML = `<svg viewBox="0 0 ${w + 130} ${o.lanes.length * 34 + 30}" role="img" aria-label="Frise : ${o.lanes.map((l, i) => `${l.t}, ${r.H[i].filter((v, j) => j && v !== r.H[i][j - 1]).length} changements`).join(' ; ')}">${o.lanes.map((l, i) => { let s = `<text x="0" y="${i * 34 + 21}" class="l">${l.t}</text>`, a = 0; const h = r.H[i]; for (let j = 1; j <= h.length; j++) if (j === h.length || h[j] !== h[a]) { s += `<rect x="${130 + +pct(a)}" y="${i * 34 + 6}" width="${Math.max(1, pct(j - a))}" height="22" rx="4" class="${h[a] ? l.c || 'on' : 'off'}"/>`; a = j; } return s; }).join('')}${Array.from({ length: Math.floor(o.ms / 60000) + 1 }, (_, m) => `<text x="${130 + +pct(m * 60000 / (o.step || 2000))}" y="${o.lanes.length * 34 + 22}" class="m">${m} min</text>`).join('')}</svg>`;
    $(el, '.cau-stats').innerHTML = o.stats(r).map(([t, v, ok]) => `<div class="${ok ? 'ok' : 'ko'}"><b>${v}</b><span>${t}</span></div>`).join(''); o.knobs.forEach(k => { if (k.o) el.querySelectorAll(`[data-k="${k.id}"]`).forEach(b => { const y = +b.dataset.v === V[k.id]; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); else $(el, `[data-r="${k.id}"]`).nextElementSibling.textContent = `${V[k.id]} ${k.u || ''}`; });
    const ok = o.stats(r).every(x => x[2]); if (ok && !won) { won = true; fb(el, true, `<b>Réglage trouvé.</b> ${o.win || ''}`); solve(); } else if (!won) fb(el, true, o.tip || 'Déplace un réglage : le même incident est rejoué.'); return ok;
  };
  el.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.r; if (k) { V[k] = +e.target.value; draw(); } }); el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { V[b.dataset.k] = +b.dataset.v; draw(); } }); draw(); el._cau = { set: v => { Object.assign(V, v); return draw(); } };
};

// ------------------------------------------------------------ caudesign : le bureau du concepteur
// opts = { docs: [{ t, b }], rounds: [{ q, o: [], a, w }] } ; les documents restent consultables, une décision validée ne se change plus
W.caudesign = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, good = 0; el.innerHTML = `<div class="game cau"><div class="cau-desk"><div class="cau-docs"><div class="cau-tabs" role="group" aria-label="Documents">${o.docs.map((d, i) => `<button type="button" class="btn ghost sm" data-d="${i}" aria-pressed="false">${d.t}</button>`).join('')}</div><div class="cau-doc" tabindex="0"></div></div><div class="cau-dec"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const doc = i => { $(el, '.cau-doc').innerHTML = o.docs[i].b; el.querySelectorAll('[data-d]').forEach(b => { const y = +b.dataset.d === i; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  const ask = () => { const r = R[k]; $(el, '.cau-dec').innerHTML = `<p class="cau-n">Décision ${k + 1} sur ${R.length}</p><p class="pickq">${r.q}</p><div class="cau-ops">${r.o.map((t, i) => `<button type="button" data-i="${i}"><b>${'ABCD'[i]}</b><span>${t}</span></button>`).join('')}</div>`; $(el, '.cau-dec').dataset.a = r.a; fb(el, true, 'Relis les documents avant de trancher : une décision validée ne se change plus.'); };
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-d]'), t = e.target.closest('[data-i]'), n = e.target.closest('[data-next]'); if (d) return doc(+d.dataset.d); if (n) { k++; return ask(); } if (!t || t.disabled) return;
    const r = R[k], y = +t.dataset.i === r.a; if (y) good++; el.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === r.a) x.classList.add('right'); else if (x === t) x.classList.add('bad'); });
    if (k + 1 < R.length) { fb(el, y, r.w); $(el, '.cau-dec').insertAdjacentHTML('beforeend', '<button type="button" class="btn" data-next>Décision suivante</button>'); } else { fb(el, y, `${r.w}<br><b>${good} décision${good > 1 ? 's' : ''} juste${good > 1 ? 's' : ''} sur ${R.length}.</b>`); solve(); }
  });
  doc(0); ask();
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours ENARSI « PBR, VRF-Lite et BFD » : mini-jeux propres au cours.
   Les verdicts des jeux réseau sont recalculés par le modèle du simulateur (G.XNVF) : décision de politique, table, détection BFD.
   Les réponses se comparent par index ou identifiant, jamais par libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.XNVF, E = G.ENGINE, LABS = G.LABS;
const { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const labOf = id => LABS.find(l => l.id === id);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
const solved = lab => { const L = E.createLab(lab); for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]); return L; };
const goals = T => `<ol class="nv-tasks">${T.map((t, i) => `<li data-t="${i}"><span class="nv-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
const tickG = (el, got) => got.forEach((g, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', !!g));
const seg = (id, lab, opts) => `<div class="nv-f"><span class="nv-l" id="nv-${id}">${lab}</span><div class="nv-seg" role="group" aria-labelledby="nv-${id}">${opts.map(([v, t]) => `<button type="button" class="btn ghost sm" data-f="${id}" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div></div>`;
const press = (el, st) => el.querySelectorAll('[data-f]').forEach(b => { const y = String(st[b.dataset.f]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });

// ------------------------------------------------------------ nvterm : de vrais terminaux dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [noms], tasks: [{ t, c(L, api, ran) }], win? }
W.nvterm = (el, o = {}, solve = () => {}) => {
  const lab = labOf(o.lab), L = o.solved ? solved(lab) : E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], done = o.tasks.map(() => false);
  for (const [r, t] of o.prep || []) play(L, r, t);
  for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; r.hits = {}; for (const a of Object.values(r.acl)) a.e.forEach(x => { x.hits = 0; }); }
  let won = false; const T = {};
  el.innerHTML = `<div class="game nv nv-term">${goals(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="nv-tabs" role="group" aria-label="Terminal">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="nv-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l));
  const check = () => { o.tasks.forEach((t, i) => { if (done[i]) return; let v = false; try { v = !!t.c(L, E.api, ran); } catch (e) { v = false; } if (v) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } };
  const canon = l => l.trim().toLowerCase().replace(/^do\s+/, '').replace(/^sh\w*\s/, 'show ').replace(/^show int\w*/, 'show interfaces').replace(/^show run\S*/, 'show run').replace(/\s+/g, ' ');
  const on = r => l => { log.push({ r, l: canon(typeof l === 'string' ? l : '') }); for (const k of tabs) if (T[k].flush) T[k].flush(); check(); };
  const mount = $(el, '.nv-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: L.R[r] ? `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.` : `${r} : poste de test. « help » liste les outils.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="nv-out"></pre><input aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const show = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); T[b.dataset.tab].focus(); } });
  show(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
};

// ------------------------------------------------------------ nvspot : trouver dans une sortie la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.nvspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('nv');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="nv-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="nv-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l; b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(A.includes(i), r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ nvflow : un paquet, une politique : quelle séquence décide, et par où sort-il ?
// opts = { lab, solved?, prep?, rounds: [{ r, ifn, src, dst, proto, dp, p?, w }] } — la réponse est calculée par le modèle
W.nvflow = (el, o = {}, solve = () => {}) => {
  const lab = labOf(o.lab), L = o.solved ? solved(lab) : E.createLab(lab); for (const [r, t] of o.prep || []) play(L, r, t);
  rounds(el, o.rounds, (b, r, done) => {
    const R = L.R[r.r], six = /:/.test(r.dst), N = x => six ? NS.p6(x) : NS.ip2n(x), i = r.ifn ? R.ifs[r.ifn] : null, v = i ? i.vrf : '', nm = i ? (six ? i.pol6 : i.pol) : R.lpol, p = { src: N(r.src), dst: N(r.dst), proto: r.proto || 'icmp', sp: 49152, dp: r.dp, len: 100 };
    const d = NS.pbrDecide(L, R, nm, p, v), g = d.act === 'pbr' && d.tab == null ? { ifn: d.ifn } : NS.nextHop(L, r.r, d.tab != null ? d.tab : v, p.dst), out = g ? g.ifn : '-', rm = Object.entries(R.rm[nm] || {}).sort((x, y) => x[0] - y[0]);
    const seqs = [...rm.map(([s]) => +s), 0], outs = [...Object.values(R.ifs).filter(x => (x.ip != null || x.ip6.length) && !NS.isLo(x.name)).sort((x, y) => NS.ifOrder(x.name, y.name)).map(x => x.name), '-'], as = d.seq || 0; let ok1 = null;
    const used = new Set(rm.flatMap(([, e]) => [six ? e.m6 : e.m4]).filter(Boolean)), acl = [...used].map(n => { const a = (six ? R.acl6 : R.acl)[n]; return a ? `${n}\n${a.e.map(x => '  ' + NS.aclText(x)).join('\n')}` : ''; }).join('\n');
    const rib = NS.ribOf(L, r.r, d.tab != null ? d.tab : v, six ? 6 : 4).filter(e => e.code !== 'L').map(e => `${NS.pad(e.code, 5)}${NS.pad(e.k, 19)} ${e.ifn}`).join('\n');
    b.classList.add('nv'); b.innerHTML = `<div class="nv-pkt"><b>${i ? `${r.r} reçoit un paquet sur ${NS.longIf(r.ifn)}${v ? `, VRF ${v}` : ''}` : `${r.r} fabrique lui-même un paquet`}</b><code>${r.src} → ${r.dst}${r.dp ? ` · ${r.proto} ${r.dp}` : ` · ${r.proto || 'icmp'}`}</code>${r.p ? `<span>${r.p}</span>` : ''}</div><div class="nv-tbs"><div class="nv-tb"><b>route-map ${esc(nm)}</b><pre>${rm.map(([s, e]) => esc([`${e.act} ${s}`, ...(six ? e.m6 : e.m4) ? ['  match ' + (six ? e.m6 : e.m4)] : [], ...NS.setText(e).map(x => '  ' + x)].join('\n'))).join('\n')}</pre></div><div class="nv-tb"><b>listes d'accès</b><pre>${esc(acl)}</pre></div><div class="nv-tb"><b>table ${v || 'globale'}${d.tab != null && d.tab !== v ? ', puis ' + (d.tab || 'globale') : ''}</b><pre>${esc(rib) || '(vide)'}</pre></div></div>
<p class="nv-q">Quelle séquence décide ?</p><div class="nv-row">${seqs.map((s, k) => `<button type="button" class="chip" data-n="${k}">${s ? 'séquence ' + s : 'aucune'}</button>`).join('')}</div><p class="nv-q">Et par où sort le paquet ?</p><div class="nv-row">${outs.map((n, k) => `<button type="button" class="chip" data-o="${k}" disabled>${n === '-' ? 'Il est jeté' : n}</button>`).join('')}</div>`;
    const mark = (sel, key, good, t) => b.querySelectorAll(sel).forEach(x => { x.disabled = true; if (+x.dataset[key] === good) x.classList.add('right'); else if (x === t) x.classList.add('nv-bad'); });
    b.addEventListener('click', e => { const n = e.target.closest('[data-n]'), x = e.target.closest('[data-o]'), gs = seqs.indexOf(as), go = outs.indexOf(out); if (n && ok1 == null) { ok1 = +n.dataset.n === gs; mark('[data-n]', 'n', gs, n); b.querySelectorAll('[data-o]').forEach(q => { q.disabled = false; }); return; } if (x && ok1 != null && !b.dataset.e) { b.dataset.e = 1; mark('[data-o]', 'o', go, x); done(ok1 && +x.dataset.o === go, r.w); } });
  }, solve, o.intro || 'D\'abord la séquence qui décide, ensuite la sortie.');
};

// ------------------------------------------------------------ nvcmd : assembler une commande, mot par mot, parmi des intrus
// opts.rounds = [{ p, pr: invite, ok: ['mot', …], no: ['intrus', …], w }]
W.nvcmd = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const all = [...r.ok.map((t, i) => ({ t, i })), ...(r.no || []).map(t => ({ t, i: -1 }))], bank = K.shuffle(all.slice()), put = []; b.classList.add('nv');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="nv-cmd" aria-live="polite"><span class="nv-pr">${esc(r.pr || 'SIEGE(config)#')}</span><span class="nv-slot"></span></div><div class="nv-row nv-bank" role="group" aria-label="Mots disponibles">${bank.map((x, k) => `<button type="button" class="chip" data-k="${k}"><code>${esc(x.t)}</code></button>`).join('')}</div><div class="nv-row"><button type="button" class="btn sm" data-go disabled>Entrée</button><button type="button" class="btn ghost sm" data-undo disabled>Effacer le dernier mot</button></div>`;
  const draw = () => { $(b, '.nv-slot').textContent = put.map(k => bank[k].t).join(' '); b.querySelectorAll('[data-k]').forEach(x => { x.disabled = put.includes(+x.dataset.k) || !!b.dataset.e; }); $(b, '[data-go]').disabled = !put.length || !!b.dataset.e; $(b, '[data-undo]').disabled = !put.length || !!b.dataset.e; };
  b.addEventListener('click', e => {
    if (b.dataset.e) return; const k = e.target.closest('[data-k]'); if (k) { put.push(+k.dataset.k); draw(); return; } if (e.target.closest('[data-undo]')) { put.pop(); draw(); return; } if (!e.target.closest('[data-go]')) return;
    const good = put.length === r.ok.length && put.every((x, i) => bank[x].t === r.ok[i]); b.dataset.e = 1; draw(); $(b, '.nv-cmd').classList.add(good ? 'ok' : 'ko'); done(good, `${good ? '' : `La bonne ligne : <code>${esc(r.ok.join(' '))}</code>. `}${r.w}`);
  }); draw();
}, solve, o.intro || 'Clique les mots dans l\'ordre. Certains n\'ont rien à faire là.');

// ------------------------------------------------------------ nvbfd : le banc des minuteurs (négociation, écho, temps de détection)
W.nvbfd = (el, o = {}, solve = () => {}) => {
  const st = { ta: 300, ra: 300, ma: 3, tb: 300, rb: 300, mb: 3, echo: 1, gap: 200 }, got = [false, false, false, false]; let won = false; const V = [50, 100, 300, 500, 750], M = [3, 4, 5];
  const T = ['Écho actif, règle les deux côtés pour que SIEGE détecte la panne en <b>900 ms</b> exactement.', 'Ralentis <b>STADE seul</b>, en réception (<code>min_rx</code>), et constate que SIEGE doit s\'aligner : c\'est le plus lent qui gagne.', 'Coupe l\'écho et trouve un réglage où les deux routeurs n\'ont <b>pas le même</b> temps de détection.', 'L\'opérateur commute parfois en <b>200 ms</b>. Trouve d\'abord un réglage qui provoque de fausses pannes, puis un réglage sûr sous la seconde.'];
  let bad = false;
  const side = (n, s) => `<div class="nv-card"><h5>${n}</h5>${seg('t' + s, 'bfd interval (ms)', V.map(x => [x, x]))}${seg('r' + s, 'min_rx (ms)', V.map(x => [x, x]))}${seg('m' + s, 'multiplier', M.map(x => [x, x]))}</div>`;
  el.innerHTML = `<div class="game nv nv-bfdg">${goals(T)}${seg('echo', 'Mode écho, des deux côtés', [[1, 'actif'], [0, 'no bfd echo']])}<div class="nv-bench">${side('SIEGE', 'a')}${side('STADE', 'b')}</div><div class="nv-res"></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const I = (t, r, m) => ({ bfd: [t, r, m], echo: true }), R = { echo: !!st.echo }, a = I(st.ta, st.ra, st.ma), b = I(st.tb, st.rb, st.mb), da = NS.detectOf(R, a, R, b), db = NS.detectOf(R, b, R, a), lo = Math.min(da.ms, db.ms), mx = Math.max(da.ms, db.ms, 1000); press(el, st);
    const bar = (n, d) => `<div class="nv-bar"><span>${n}</span><div class="nv-track"><i style="width:${Math.min(100, d.ms / mx * 100)}%" class="${d.ms <= st.gap ? 'ko' : d.ms < 1000 ? 'ok' : ''}"></i><u style="left:${st.gap / mx * 100}%"></u></div><b>${d.ms} ms</b></div>`;
    $(el, '.nv-res').innerHTML = `${bar('SIEGE détecte en', da)}${bar('STADE détecte en', db)}<p class="nv-cap">Repère vertical : micro-coupure de ${st.gap} ms. Rythme : ${st.echo ? `un écho toutes les ${da.every} ms côté SIEGE, ${db.every} ms côté STADE` : `STADE envoie toutes les ${da.every} ms, SIEGE toutes les ${db.every} ms`}.</p>`;
    if (st.echo && da.ms === 900) got[0] = true; if (st.rb > st.ta && [st.ta, st.ra].every(x => x < st.rb) && (st.echo ? da : db).every === st.rb) got[1] = true; if (!st.echo && da.ms !== db.ms) got[2] = true; if (lo <= st.gap) bad = true; if (bad && lo > st.gap && mx < 1001 && Math.max(da.ms, db.ms) < 1000) got[3] = true; tickG(el, got);
    fb(el, true, lo <= st.gap ? `<b>Fausse panne.</b> En ${lo} ms, le routeur conclut avant que l'opérateur ait fini de commuter : la session tombe et remonte, et tous ses clients avec elle.` : st.echo ? `Écho : SIEGE compte <b>ses</b> échos perdus, ${st.ma} × ${da.every} ms. L'intervalle est le plus grand entre ce que SIEGE veut envoyer et ce que STADE accepte de recevoir.` : `Sans écho, SIEGE attend les paquets de STADE : le multiplicateur de <b>STADE</b> (${st.mb}) × ${da.every} ms. Chacun utilise le multiplicateur de l'autre.`); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = +b.dataset.v; draw(); }); draw();
};

// ------------------------------------------------------------ nvrace : la fibre meurt en silence, qui s'en aperçoit, et quand ?
W.nvrace = (el, o = {}, solve = () => {}) => {
  const P = [['ospf', 'OSPF', 40000, 'dead interval : 4 Hello de 10 s'], ['eig', 'EIGRP', 15000, 'hold time : 3 Hello de 5 s'], ['bgp', 'BGP', 180000, 'hold time : 3 keepalives de 60 s'], ['st', 'Route statique', Infinity, 'l\'interface est up, la route reste']], st = { bfd: 0, mode: 'mute' }, seen = new Set(), got = [false, false, false]; let won = false, run = null;
  const T = ['Coupe le cœur de l\'opérateur, interfaces <b>up</b>, sans BFD. Classe mentalement les quatre protocoles, puis regarde.', 'Recommence avec BFD (300 ms × 3).', 'Débranche franchement le câble : l\'interface tombe. BFD apporte-t-il quelque chose ?'];
  el.innerHTML = `<div class="game nv nv-raceg">${goals(T)}${seg('mode', 'Type de panne', [['mute', 'Silencieuse : interfaces up'], ['cable', 'Franche : interface down']])}${seg('bfd', 'BFD, avec ces protocoles pour clients', [[0, 'non'], [1, 'oui, 300 ms × 3']])}<div class="nv-row"><button type="button" class="btn" data-cut>Couper la fibre</button></div><div class="nv-race">${P.map(([k, n, , d]) => `<div class="nv-lane" data-p="${k}"><div><b>${n}</b><span>${d}</span></div><div class="nv-track"><i></i></div><em>en attente</em></div>`).join('')}</div><div class="gfb" aria-live="polite"></div></div>`;
  const F = ms => ms === Infinity ? 'jamais' : ms < 1000 ? (ms < 100 ? 'aussitôt' : ms + ' ms') : ms / 1000 + ' s', time = p => st.mode === 'cable' ? 50 : st.bfd ? 900 : p[2];
  const reset = () => { if (run) cancelAnimationFrame(run); run = null; el.querySelectorAll('.nv-lane').forEach(l => { l.className = 'nv-lane'; $(l, 'i').style.width = '0'; $(l, 'em').textContent = 'en attente'; }); $(el, '[data-cut]').disabled = false; press(el, st); };
  const end = () => { P.forEach(p => { const l = $(el, `[data-p="${p[0]}"]`), t = time(p); l.className = 'nv-lane ' + (t === Infinity ? 'ko' : t < 1000 ? 'ok' : 'mid'); $(l, 'i').style.width = t === Infinity ? '100%' : Math.max(2, Math.min(100, Math.log10(t / 40) / Math.log10(180000 / 40) * 100)) + '%'; $(l, 'em').textContent = F(t); }); $(el, '[data-cut]').disabled = false; const k = st.mode + st.bfd; seen.add(k); if (k === 'mute0') got[0] = true; if (k === 'mute1') got[1] = true; if (st.mode === 'cable') got[2] = true; tickG(el, got);
    fb(el, true, k === 'mute0' ? 'Pendant tout ce temps, le trafic part dans le vide. Et la route statique n\'a <b>aucun</b> minuteur : elle envoie dans le trou jusqu\'à ce qu\'un humain s\'en aperçoive.' : k === 'mute1' ? 'Une seule sonde, quatre clients prévenus en même temps. La route statique gagne ce qu\'elle n\'a jamais eu : un moyen de savoir.' : 'L\'interface tombe : tous réagissent aussitôt, BFD ou pas. BFD ne sert qu\'aux pannes que le câble ne montre pas.'); if (!won && got.every(Boolean)) { won = true; solve(); } };
  el.addEventListener('click', e => {
    const f = e.target.closest('[data-f]'); if (f) { st[f.dataset.f] = f.dataset.f === 'bfd' ? +f.dataset.v : f.dataset.v; reset(); return; } if (!e.target.closest('[data-cut]')) return; reset(); $(el, '[data-cut]').disabled = true; if (K.reduce()) { end(); return; }
    const t0 = performance.now(), D = 2400, step = t => { const k = Math.min(1, (t - t0) / D), now = 40 * Math.pow(180000 / 40, k); P.forEach(p => { const l = $(el, `[data-p="${p[0]}"]`), z = time(p), on = now >= z; $(l, 'i').style.width = Math.min(k, z === Infinity ? 1 : Math.max(.02, Math.log10(z / 40) / Math.log10(180000 / 40))) * 100 + '%'; $(l, 'em').textContent = on ? F(z) : now < 1000 ? Math.round(now) + ' ms…' : Math.round(now / 1000) + ' s…'; l.className = 'nv-lane' + (on ? z < 1000 ? ' ok' : ' mid' : ''); }); if (k < 1 && el.isConnected) run = requestAnimationFrame(step); else end(); }; run = requestAnimationFrame(step);
  }); reset(); fb(el, true, 'Choisis une panne, puis coupe la fibre.');
};

// ------------------------------------------------------------ nvstack : quelle table répond ? politiques et VRF, à manipuler
// La même demande (postes de la boutique vers le web) avec quatre formes de « set » : le modèle rejoue le réseau de la mission 6
W.nvtab = (el, o = {}, solve = () => {}) => {
  const lab = labOf('enavrf-6'), base = solved(lab), st = { set: 'nh', nh: '10.0.9.2' }, got = [false, false, false, false]; let won = false;
  const T = ['Garde <code>set ip next-hop</code> vers EDGE et explique-toi pourquoi le paquet <b>n\'y va pas</b>.', 'Trouve le <code>set</code> qui cherche le next-hop dans la <b>table globale</b>.', 'Essaie <code>set vrf BILLET</code> : le paquet change de monde. Où finit-il ?', 'Essaie <code>set global</code> : la table globale décide seule. A-t-elle une route vers 192.0.2.80 ?'];
  const SET = { nh: 'set ip next-hop 10.0.9.2', gnh: 'set ip global next-hop 10.0.9.2', vnh: 'set ip vrf BUREAU next-hop 10.0.9.2', vrf: 'set vrf BILLET', glob: 'set global' };
  el.innerHTML = `<div class="game nv nv-tabg">${goals(T)}<div class="nv-pkt"><b>SIEGE reçoit un paquet sur GigabitEthernet0/0/0.10, VRF BUREAU</b><code>10.3.0.10 → 192.0.2.80 · tcp 443</code><span>EDGE (10.0.9.2) est voisin de SIEGE sur Gi0/0/1, dans la table globale.</span></div>${seg('set', 'Dans la séquence 10', Object.entries(SET).map(([k, v]) => [k, `<code>${v}</code>`]))}<div class="nv-tbs"></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    press(el, st); const L = NS.restore(lab, NS.snapshot(base)); L.mute = true; play(L, 'SIEGE', `configure terminal\nno route-map PBR-WEB\nroute-map PBR-WEB permit 10\nmatch ip address WEB\n${SET[st.set]}`); const R = L.R.SIEGE, p = { src: NS.ip2n('10.3.0.10'), dst: NS.ip2n('192.0.2.80'), proto: 'tcp', sp: 49152, dp: 443, len: 60 }, d = NS.pbrDecide(L, R, 'PBR-WEB', p, 'BUREAU'), f = NS.flow(L, 'PC-3', '192.0.2.80', { proto: 'tcp', dp: 443 }), tab = d.tab != null ? d.tab : d.act === 'pbr' ? (st.set === 'gnh' ? '' : 'BUREAU') : 'BUREAU';
    const box = (v, t) => `<div class="nv-tb ${tab === v ? 'hot' : ''}"><b>${t}</b><pre>${NS.ribOf(L, 'SIEGE', v).filter(e => e.code !== 'L').map(e => esc(`${NS.pad(e.code, 5)}${NS.pad(e.k, 15)} ${e.ifn}`)).join('\n')}</pre></div>`; $(el, '.nv-tbs').innerHTML = box('BUREAU', 'BUREAU (table de l\'interface d\'entrée)') + box('BILLET', 'BILLET') + box('', 'table globale');
    const W_ = { nh: ['Sur une interface de VRF, <code>set ip next-hop</code> <b>hérite de la VRF</b> : 10.0.9.2 est cherché parmi les réseaux connectés de BUREAU. Il n\'y est pas. La commande est ignorée, et BUREAU n\'a pas de route vers Internet : le paquet est jeté.', 0], gnh: ['<code>set ip global next-hop</code> nomme la table : 10.0.9.0/30 y est connecté par Gi0/0/1. Le paquet part vers EDGE.', 1], vnh: ['<code>set ip vrf BUREAU next-hop</code> dit tout haut ce que <code>set ip next-hop</code> faisait déjà tout bas. Même échec.', -1], vrf: ['Le paquet est routé dans BILLET, qui ne connaît pas 192.0.2.80 : jeté. Heureusement, car une étourderie de ce genre peut aussi <b>relier</b> deux mondes.', 2], glob: ['<code>set global</code> confie le paquet à la table globale. Elle n\'a pas de route par défaut : jeté. Nommer un next-hop précis était plus sûr.', 3] }[st.set];
    if (W_[1] >= 0) got[W_[1]] = true; tickG(el, got); fb(el, f.ok, `${f.ok ? '<b>PC-3 atteint le web.</b>' : '<b>PC-3 n\'atteint pas le web.</b>'} ${W_[0]}`); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); }); draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

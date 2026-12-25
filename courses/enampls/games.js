/* Uptime — cours ENARSI « MPLS et VPN de niveau 3 » : mini-jeux propres au cours.
   Les verdicts des jeux réseau sont recalculés par le modèle du simulateur (G.XMPL) : piles de labels, LFIB, pannes.
   Les réponses se comparent par index ou identifiant, jamais par libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.XMPL, E = G.ENGINE, LABS = G.LABS;
const { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const labOf = id => LABS.find(l => l.id === id);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
const solved = lab => { const L = E.createLab(lab); for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]); return L; };
const goals = G_ => `<ol class="mlb-tasks">${G_.map((t, i) => `<li data-t="${i}"><span class="mlb-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
const seg = (id, lab, opts) => `<div class="mlb-f"><span class="mlb-l" id="mlb-${id}">${lab}</span><div class="mlb-seg" role="group" aria-labelledby="mlb-${id}">${opts.map(([v, t]) => `<button type="button" class="btn ghost sm" data-f="${id}" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div></div>`;
const tick = (el, G_) => G_.forEach((g, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', g));
const press = (el, st) => el.querySelectorAll('[data-f]').forEach(b => { const y = String(st[b.dataset.f]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });

// ------------------------------------------------------------ mlbterm : de vrais routeurs dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [routeurs], tasks: [{ t, c(L, api, ran) }], win? }
W.mlbterm = (el, o = {}, solve = () => {}) => {
  const lab = labOf(o.lab), L = o.solved ? solved(lab) : E.createLab(lab), tabs = o.tabs || [Object.keys(lab.routers)[0]], done = o.tasks.map(() => false);
  for (const [r, t] of o.prep || []) play(L, r, t);
  L.st.cnt = {}; for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; r.ev = []; for (const a of Object.values(r.acl)) a.e.forEach(x => { x.hits = 0; }); }
  let won = false; const T = {};
  el.innerHTML = `<div class="game mlb mlb-term">${goals(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="mlb-tabs" role="group" aria-label="Routeur">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="mlb-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const check = () => { o.tasks.forEach((t, i) => { if (done[i]) return; let v = false; try { v = !!t.c(L, E.api); } catch (e) { v = false; } if (v) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } };
  const on = () => () => check();
  const mount = $(el, '.mlb-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="mlb-out"></pre><input aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const show = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); T[b.dataset.tab].focus(); } });
  show(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
};

// ------------------------------------------------------------ mlbspot : trouver dans une sortie réelle la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.mlbspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('mlb');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="mlb-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="mlb-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l; b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(A.includes(i), r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ mlbtrip : le voyage d'un paquet, saut par saut, avec sa pile (recalculé par le modèle)
// opts = { lab, from: [routeur, vrf, source, destination], notes: { routeur: texte }, prep? }
const stackT = l => l.length ? l.map((x, i) => `<span class="mlb-lb ${i === l.length - 1 && l.length > 1 ? 'v' : ''}">${x === 0 ? '0' : x}</span>`).join('') : '';
W.mlbtrip = (el, o = {}, solve = () => {}) => {
  const L = solved(labOf(o.lab)); for (const [r, t] of o.prep || []) play(L, r, t); const [r0, v, src, dst] = o.from, w = NS.walk(L, r0, v, { src: NS.ip2n(src), dst: NS.ip2n(dst) }), S = [{ r: r0, lab: [] }, ...w.hops], egress = S.findIndex(s => s.lab.length && ((L.c.lfib[s.r] || {})[s.lab[s.lab.length - 1]] || {}).k === 'v' && s.lab.length === 1); let k = 0, won = false;
  el.innerHTML = `<div class="game mlb mlb-tripg"><div class="mlb-line">${S.map((s, i) => `<div class="mlb-st" data-i="${i}"><b>${esc(s.r)}</b></div>`).join('')}</div><div class="mlb-env" aria-live="polite"></div><div class="mlb-row"><button type="button" class="btn ghost sm" data-go="-1">Saut précédent</button><button type="button" class="btn sm" data-go="1">Saut suivant</button></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const s = S[k], n = S[k + 1], A = s.lab.length, B = n ? n.lab.length : 0, act = !n ? 'Arrivé' : B > A ? `Il ajoute ${B - A > 1 ? 'deux étiquettes' : 'une étiquette'} (push)` : B < A ? 'Il retire l\'étiquette du dessus (pop)' : A ? `Il échange ${s.lab[0]} contre ${n.lab[0]} (swap)` : 'Il route en IP'; el.querySelectorAll('[data-i]').forEach(x => { x.classList.toggle('on', +x.dataset.i === k); x.classList.toggle('done', +x.dataset.i < k); });
    $(el, '.mlb-env').innerHTML = `<div class="mlb-pk"><span class="mlb-cap">Reçu par ${esc(s.r)}</span><div class="mlb-stack">${stackT(s.lab)}<span class="mlb-ipb">IP ${esc(src)} → ${esc(dst)}</span></div></div>${n ? `<div class="mlb-pk"><span class="mlb-cap">Envoyé vers ${esc(n.r)}</span><div class="mlb-stack">${stackT(n.lab)}<span class="mlb-ipb">IP ${esc(src)} → ${esc(dst)}</span></div></div>` : ''}`;
    el.querySelector('[data-go="-1"]').disabled = k === 0; el.querySelector('[data-go="1"]').disabled = k === S.length - 1; fb(el, true, `<b>${esc(s.r)}</b> : ${act}. ${(o.notes || {})[s.r] || (k === egress ? 'L\'étiquette du VPN désigne la VRF et la sortie.' : '')}`); if (!won && k === S.length - 1) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b || b.disabled) return; k = Math.max(0, Math.min(S.length - 1, k + +b.dataset.go)); draw(); }); draw();
};

// ------------------------------------------------------------ mlblsr : tu es le routeur. Quelle opération, quelle pile en sortie ?
// opts.rounds = [{ from: [routeur, vrf, source, destination], hop: n (0 = routeur de départ), p?, w }]
W.mlblsr = (el, o = {}, solve = () => {}) => {
  const L = solved(labOf(o.lab)); for (const [r, t] of o.prep || []) play(L, r, t);
  rounds(el, o.rounds, (b, r, done) => {
    const [r0, v, src, dst] = r.from, w = NS.walk(L, r0, v, { src: NS.ip2n(src), dst: NS.ip2n(dst) }), S = [{ r: r0, lab: [] }, ...w.hops], s = S[r.hop], n = S[r.hop + 1], A = s.lab, B = n.lab, act = B.length > A.length ? 0 : B.length < A.length ? 2 : 1, K1 = ['push : ajouter', 'swap : échanger', 'pop : retirer'];
    const S1 = E.session(L, s.r); S1.mode = 'priv'; const F = L.c.lfib[s.r] || {}, near = Object.keys(F).map(Number).sort((x, y) => x - y), at = near.indexOf(A[0]), out = A.length ? E.exec(S1, 'show mpls forwarding-table').out.split('\n').filter((l, i) => i < 2 || near.slice(Math.max(0, at - 1), at + 3).some(x => l.startsWith(x + ' '))).join('\n') : E.exec(S1, `show ip cef ${v ? `vrf ${v} ` : ''}${dst}`).out;
    const key = l => l.join('/'), alt = [B, A.length ? A : [B[0]], B.length > 1 ? [...B].reverse() : [...B, 3], B.length ? [] : [16], [at >= 0 && near[at + 1] ? near[at + 1] : near[0], ...B.slice(1)]], opts = []; for (const x of alt) if (opts.length < 4 && !opts.some(y => key(y) === key(x))) opts.push(x); const seed = NS.hash(s.r + key(B)) % opts.length; opts.push(...opts.splice(0, seed)); const good = opts.findIndex(x => key(x) === key(B)); let ok1 = null;
    b.classList.add('mlb'); b.innerHTML = `<div class="mlb-pkt"><b>Tu es ${esc(s.r)}</b><div class="mlb-stack">${stackT(A)}<span class="mlb-ipb">IP → ${esc(dst)}</span></div>${r.p ? `<span>${r.p}</span>` : ''}</div><pre class="cfgx mlb-tbl">${esc(out)}</pre><p class="mlb-q">Que fais-tu de la pile ?</p><div class="mlb-row">${K1.map((x, i) => `<button type="button" class="chip" data-n="${i}">${x}</button>`).join('')}</div><p class="mlb-q">Que contient le paquet que tu envoies ?</p><div class="mlb-row">${opts.map((x, i) => `<button type="button" class="chip mlb-opt" data-o="${i}" disabled aria-label="${x.length ? 'labels ' + key(x) : 'IP sans label'}">${x.length ? stackT(x) : ''}<span class="mlb-ipb">IP</span></button>`).join('')}</div>`;
    const mark = (sel, k, g, t) => b.querySelectorAll(sel).forEach(x => { x.disabled = true; if (+x.dataset[k] === g) x.classList.add('right'); else if (x === t) x.classList.add('mlb-bad'); });
    b.addEventListener('click', e => { const q = e.target.closest('[data-n]'), x = e.target.closest('[data-o]'); if (q && ok1 == null) { ok1 = +q.dataset.n === act; mark('[data-n]', 'n', act, q); b.querySelectorAll('[data-o]').forEach(z => { z.disabled = false; }); return; } if (x && ok1 != null && !b.dataset.e) { b.dataset.e = 1; mark('[data-o]', 'o', good, x); done(ok1 && +x.dataset.o === good, r.w); } });
  }, solve, o.intro || 'D\'abord l\'opération, puis la pile en sortie. La table du routeur dit tout.');
};

// ------------------------------------------------------------ mlbhead : les 32 bits d'une étiquette
W.mlbhead = (el, o = {}, solve = () => {}) => {
  const st = { lab: 1104, tc: 0, s: '0', ttl: 254 }, got = [false, false, false, false]; let won = false;
  const GOALS = ['Règle le label sur la <b>première valeur</b> qu\'un routeur Cisco peut attribuer à une destination.', 'Indique que cette étiquette est <b>la dernière</b> de la pile : sous elle, il n\'y a plus que l\'IP.', 'Donne au paquet la priorité <b>5</b>, celle de la voix.', 'Choisis la valeur réservée qui veut dire « <b>retire l\'étiquette avant de me l\'envoyer</b> » (<i>implicit null</i>).'];
  el.innerHTML = `<div class="game mlb mlb-headg">${goals(GOALS)}<div class="mlb-bench"><div><label class="mlb-f"><span class="mlb-l">Label, sur 20 bits</span><input type="number" min="0" max="1048575" value="${st.lab}" data-k="lab"></label><div class="mlb-row mlb-gap">${[3, 15, 16, 1104, 1048575].map(x => `<button type="button" class="btn ghost sm" data-lab="${x}">${x}</button>`).join('')}</div>${seg('s', 'S, sur 1 bit : dernière étiquette ?', [['0', '0 : non'], ['1', '1 : oui']])}<label class="mlb-f"><span class="mlb-l">TC, sur 3 bits (ancien nom : EXP) : <b data-v="tc">0</b></span><input type="range" min="0" max="7" value="0" data-k="tc"></label><label class="mlb-f"><span class="mlb-l">TTL, sur 8 bits : <b data-v="ttl">254</b></span><input type="range" min="0" max="255" value="254" data-k="ttl"></label></div><div><div class="mlb-bits" role="img" aria-label="Les 32 bits de l'étiquette"></div><p class="mlb-say" aria-live="polite"></p></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const RES = { 0: 'Réservé : <b>explicit null</b> IPv4. L\'étiquette reste, mais ne désigne rien : le routeur la retire et route en IP.', 1: 'Réservé : <b>router alert</b>.', 2: 'Réservé : explicit null pour IPv6.', 3: 'Réservé : <b>implicit null</b>. Cette valeur circule dans LDP, <b>jamais</b> sur un paquet : elle demande au voisin de retirer l\'étiquette.' };
  const draw = () => {
    const l = Math.max(0, Math.min(1048575, st.lab | 0)), B = (n, w) => n.toString(2).padStart(w, '0'); $(el, '.mlb-bits').innerHTML = [['label', B(l, 20), l], ['TC', B(st.tc, 3), st.tc], ['S', st.s, st.s], ['TTL', B(st.ttl, 8), st.ttl]].map(([n, x, d]) => `<div class="mlb-fld ${n.toLowerCase()}"><b>${n}</b><code>${x}</code><span>${d}</span></div>`).join('');
    $(el, '.mlb-say').innerHTML = RES[l] || (l < 16 ? 'Réservé : les labels 0 à 15 ont un usage spécial, ou sont gardés pour plus tard.' : 'Un label ordinaire. Il ne veut dire quelque chose que pour <b>le routeur qui l\'a attribué</b>.'); press(el, st); el.querySelector('[data-v="tc"]').textContent = st.tc; el.querySelector('[data-v="ttl"]').textContent = st.ttl;
    if (l === 16) got[0] = true; if (st.s === '1') got[1] = true; if (+st.tc === 5) got[2] = true; if (l === 3) got[3] = true; tick(el, got); fb(el, true, '20 + 3 + 1 + 8 = <b>32 bits</b>, soit 4 octets ajoutés par étiquette, entre l\'en-tête Ethernet et l\'en-tête IP.'); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; st[k] = +e.target.value; draw(); });
  el.addEventListener('click', e => { const b = e.target.closest('[data-lab]'), f = e.target.closest('[data-f]'); if (b) { st.lab = +b.dataset.lab; el.querySelector('[data-k="lab"]').value = st.lab; } else if (f) st.s = f.dataset.v; else return; draw(); }); draw();
};

// ------------------------------------------------------------ mlbrt : le tableau des route targets. Qui reçoit les routes de qui ?
// opts = { vrfs: [{ n, imp: [], exp: [], lock? }], rts: [...], goals: [{ t, c(see) }], win }
W.mlbrt = (el, o = {}, solve = () => {}) => {
  const V = o.vrfs.map(v => ({ ...v, imp: new Set(v.imp), exp: new Set(v.exp) })), see = (a, b) => { const x = V.find(z => z.n === a), y = V.find(z => z.n === b); return [...x.exp].some(t => y.imp.has(t)); }; let won = false, moved = false;
  const cell = (v, i, d) => o.rts.map(t => `<button type="button" class="mlb-rt" data-v="${i}" data-d="${d}" data-t="${t}" ${v.lock ? 'disabled' : ''} aria-pressed="false">${t}</button>`).join('');
  el.innerHTML = `<div class="game mlb mlb-rtg">${goals(o.goals.map(g => g.t))}<div class="mlb-scroll"><table class="mlb-plan"><thead><tr><th>VRF</th><th>exporte avec</th><th>importe</th></tr></thead><tbody>${V.map((v, i) => `<tr><th scope="row">${esc(v.n)}${v.lock ? '<span>imposée</span>' : ''}</th><td>${cell(v, i, 'exp')}</td><td>${cell(v, i, 'imp')}</td></tr>`).join('')}</tbody></table></div><div class="mlb-scroll mlb-mx"></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    el.querySelectorAll('.mlb-rt').forEach(b => { const y = V[b.dataset.v][b.dataset.d].has(b.dataset.t); b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    $(el, '.mlb-mx').innerHTML = `<table class="mlb-see"><caption>Qui reçoit les routes de qui ?</caption><thead><tr><th></th>${V.map(v => `<th>${esc(v.n)}</th>`).join('')}</tr></thead><tbody>${V.map(b => `<tr><th scope="row">${esc(b.n)} reçoit de</th>${V.map(a => a === b ? '<td class="me">·</td>' : `<td class="${see(a.n, b.n) ? 'y' : 'n'}">${see(a.n, b.n) ? 'oui' : 'non'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const G_ = o.goals.map(g => !!g.c(see)); tick(el, G_); if (moved && !won && G_.every(Boolean)) { won = true; fb(el, true, `<b>C'est le bon plan.</b> ${o.win || ''}`); solve(); } else if (!won) fb(el, true, o.intro || 'Une route entre si un route target de son export figure à l\'import. Clique pour ajouter ou retirer.');
  };
  el.addEventListener('click', e => { const b = e.target.closest('.mlb-rt'); if (!b || b.disabled) return; const s = V[b.dataset.v][b.dataset.d]; s.has(b.dataset.t) ? s.delete(b.dataset.t) : s.add(b.dataset.t); moved = true; draw(); }); draw();
};

// ------------------------------------------------------------ mlbcut : on casse une chose. Le ping entre PE survit-il ? Et le client ?
// opts.rounds = [{ p, lab, prep: [[routeur, commandes]], ip: [routeur, destination, source], vpn: [hôte, hôte], w }] : le modèle rejoue la panne
W.mlbcut = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = solved(labOf(r.lab)); for (const [n, t] of r.prep) play(L, n, 'configure terminal\n' + t); const A = [NS.api.ping(L, r.ip[0], '', r.ip[1], r.ip[2]) ? 0 : 1, NS.api.host(L, r.vpn[0], r.vpn[1]) ? 0 : 1], Q = [`Depuis ${r.ip[0]}, <code>ping ${r.ip[1]} source ${r.ip[2]}</code>`, `Le client : ${r.vpn[0]} appelle ${r.vpn[1]}`]; let s = 0, good = true; b.classList.add('mlb');
  b.innerHTML = `<p class="pickq">${r.p}</p><pre class="cfgx">${esc(r.prep.map(([n, t]) => t.split('\n').map(l => `${n}(config)# ${l.trim()}`).join('\n')).join('\n'))}</pre>${Q.map((q, k) => `<p class="mlb-q">${q}</p><div class="mlb-row">${['ça passe', 'ça ne passe plus'].map((x, i) => `<button type="button" class="chip" data-q="${k}" data-i="${i}" ${k ? 'disabled' : ''}>${x}</button>`).join('')}</div>`).join('')}`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-q]'); if (!t || +t.dataset.q !== s) return; const k = s++, y = +t.dataset.i === A[k]; good = good && y; b.querySelectorAll(`[data-q="${k}"]`).forEach(x => { x.disabled = true; if (+x.dataset.i === A[k]) x.classList.add('right'); else if (x === t) x.classList.add('mlb-bad'); }); if (!k) b.querySelectorAll('[data-q="1"]').forEach(x => { x.disabled = false; }); else done(good, r.w); });
}, solve, o.intro || 'Deux questions par panne : le réseau IP d\'Ondalis, puis le VPN du client.');
})(typeof window !== 'undefined' ? window : globalThis);
